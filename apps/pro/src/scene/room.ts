import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * The still parts of the room. Shared by the game and by tools/bake.ts, which
 * works out how light bounces between them, so both must build the same thing.
 * No browser features here.
 */
export const ROOM = { w: 3.6, h: 3, d: 6 };
export type Look = 'wall' | 'ceiling' | 'floor' | 'wood' | 'door' | 'skirting' | 'sheet' | 'blanket' | 'pillow' | 'curtain'
  | 'steel' | 'alu' | 'dark' | 'fan' | 'red' | 'black' | 'green' | 'toolbox' | 'rubble' | 'clay' | 'sky';
/** Average reflectance (linear RGB), used when light bounces. */
export const ALBEDO: Record<Look, [number, number, number]> = {
  wall: [0.66, 0.6, 0.46], ceiling: [0.76, 0.74, 0.69], floor: [0.36, 0.17, 0.11], wood: [0.2, 0.09, 0.04], door: [0.2, 0.1, 0.05], skirting: [0.2, 0.05, 0.03],
  sheet: [0.6, 0.5, 0.36], blanket: [0.36, 0.05, 0.04], pillow: [0.72, 0.68, 0.58], curtain: [0.5, 0.27, 0.06], steel: [0.6, 0.6, 0.6], alu: [0.6, 0.61, 0.63], dark: [0.03, 0.03, 0.035],
  fan: [0.5, 0.46, 0.38], red: [0.5, 0.02, 0.02], black: [0.02, 0.02, 0.022], green: [0.02, 0.28, 0.07], toolbox: [0.45, 0.06, 0.02], rubble: [0.5, 0.45, 0.38], clay: [0.4, 0.15, 0.07], sky: [0, 0, 0],
};
export const WALL_BAND = { y: 0.95, lower: [0.09, 0.32, 0.31] as [number, number, number] };

export interface Part { look: Look; geometry: T.BufferGeometry; /** Pixel box in the light map; without it light is stored per vertex. */ chart?: [number, number, number, number]; /** Turns with the fan. */ blade?: boolean }
export const LIGHTMAP = { w: 1024, h: 768 };
/** The four light sources that are baked separately and mixed while playing. */
export const LIGHTS = {
  window: { at: [1.79, 1.6, 1.3], size: [0.86, 1.0], color: [0.5, 0.78, 1.7] },
  lamp1: { at: [-0.38, 2.016, 0.117], color: [2.6, 1.5, 0.66] },
  lamp2: { at: [0.38, 2.016, 0.117], color: [2.6, 1.5, 0.66] },
  work: { at: [-1.25, 2.35, 4.4], look: [0.1, 1.3, 0], size: [0.34, 0.24], color: [26, 24, 20.5] },
} as const;

/** Repeatable pseudo-random numbers, so the baker and the game agree. */
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
function place(g: T.BufferGeometry, p: [number, number, number], r: [number, number, number] = [0, 0, 0]) {
  return g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...r)).setPosition(...p));
}
/** Box with texture coordinates in metres and enough points to hold soft shadows. */
function block(w: number, h: number, d: number, step = 0.06, along: 'x' | 'y' = 'x') {
  const n = (x: number) => Math.max(1, Math.min(40, Math.ceil(x / step)));
  const g = new T.BoxGeometry(w, h, d, n(w), n(h), n(d)), p = g.attributes.position, m = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], ax = Math.abs(m.getX(i)), ay = Math.abs(m.getY(i));
    const [a, b] = ax > 0.5 ? [z, y] : ay > 0.5 ? [x, z] : [x, y];
    if (along === 'x') uv.setXY(i, a, b); else uv.setXY(i, b, a);
  }
  return g;
}
/** Texture coordinates in metres, taken from the side each point faces. */
function metric<G extends T.BufferGeometry>(g: G): G {
  const p = g.attributes.position, m = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(m.getX(i)), ay = Math.abs(m.getY(i)), az = Math.abs(m.getZ(i)); if (ax > ay && ax > az) uv.setXY(i, p.getZ(i), p.getY(i)); else if (ay > az) uv.setXY(i, p.getX(i), p.getZ(i)); else uv.setXY(i, p.getX(i), p.getY(i)); }
  return g;
}
const rounded = (w: number, h: number, d: number, r: number) => metric(new RoundedBoxGeometry(w, h, d, 2, r));
/** Cloth and cushions: a fine box pushed about by smooth waves. */
function soft(w: number, h: number, d: number, bulge: number, wrinkle: number, seed: number) {
  const g = new T.BoxGeometry(w, h, d, 44, 6, 44), p = g.attributes.position, uv = g.attributes.uv, r = rng(seed), waves = Array.from({ length: 9 }, () => [r() * 18 - 9, r() * 18 - 9, r() * 6.3, 0.4 + r()]);
  for (let i = 0; i < p.count; i++) {
    let [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]; const u = (2 * x) / w, v = (2 * z) / d, e = (1 - u ** 4) * (1 - v ** 4);
    const f = waves.reduce((s, [a, b, c, k]) => s + Math.sin(a * x * 1.6 + b * z * 1.6 + c) * k, 0) / 9;
    y = y * (0.45 + 0.55 * Math.sqrt(Math.max(e, 0))) + (y > 0 ? bulge * e + wrinkle * f * Math.min(1, e * 4) : 0);
    x *= 1 - 0.05 * v * v * bulge * 8; z *= 1 - 0.05 * u * u * bulge * 8;
    p.setXYZ(i, x, y, z); uv.setXY(i, x, z);
  }
  g.computeVertexNormals(); return g;
}
function curtain(w: number, h: number, seed: number) {
  const g = new T.PlaneGeometry(w, h, 60, 14), p = g.attributes.position, uv = g.attributes.uv, k = rng(seed)() * 6;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * 58 + k + Math.sin(y * 2) * 0.5) * 0.02 * (0.7 - y / h * 0.5) + Math.sin(x * 23 + k) * 0.008); uv.setXY(i, x * 1.6, y); }
  g.computeVertexNormals(); return g;
}

/** Middle of the ceiling fan. Its blades are separate so that they can turn. */
export const FAN: [number, number, number] = [0.15, 2.62, 2.1];

export function roomParts(): Part[] {
  const { w: W, h: H, d: D } = ROOM, out: Part[] = [], add = (look: Look, geometry: T.BufferGeometry) => { out.push({ look, geometry }); };
  /** Flat surface with its own area of the light map; u, v run in metres. */
  const flat = (look: Look, w: number, h: number, chart: Part['chart'], p: [number, number, number], r: [number, number, number]) => {
    const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv, [cx, cy, cw, ch] = chart!, light = new Float32Array(8);
    for (let i = 0; i < 4; i++) { const u = uv.getX(i), v = uv.getY(i); light.set([(cx + 0.5 + u * (cw - 1)) / LIGHTMAP.w, (cy + 0.5 + v * (ch - 1)) / LIGHTMAP.h], i * 2); uv.setXY(i, u * w, v * h); }
    g.setAttribute('lightUv', new T.BufferAttribute(light, 2)); out.push({ look, geometry: place(g, p, r), chart });
  };
  const q = Math.PI / 2;
  flat('wall', W, H, [0, 0, 504, 420], [0, H / 2, 0], [0, 0, 0]);
  flat('floor', W, D, [508, 0, 306, 510], [0, 0, D / 2], [-q, 0, 0]);
  flat('ceiling', W, D, [818, 0, 162, 270], [0, H, D / 2], [q, 0, 0]);
  flat('wall', D, H, [0, 514, 420, 210], [-W / 2, H / 2, D / 2], [0, q, 0]);
  flat('wall', D, H, [424, 514, 420, 210], [W / 2, H / 2, D / 2], [0, -q, 0]);

  add('skirting', place(block(W, 0.1, 0.014, 0.12), [0, 0.05, 0.007]));
  for (const s of [-1, 1]) add('skirting', place(block(0.014, 0.1, D, 0.15), [s * (W / 2 - 0.007), 0.05, D / 2]));

  // Table with a steel tumbler
  const T0: [number, number, number] = [0.62, 0, 0.3], at = (x: number, y: number, z: number): [number, number, number] => [T0[0] + x, T0[1] + y, T0[2] + z];
  add('wood', place(block(0.95, 0.032, 0.46, 0.03), at(0, 0.722, 0)));
  for (const s of [-1, 1]) add('wood', place(block(0.86, 0.075, 0.02, 0.05), at(0, 0.665, s * 0.19)));
  for (const x of [-0.42, 0.42]) { add('wood', place(block(0.02, 0.075, 0.36, 0.05), at(x, 0.665, 0))); for (const z of [-0.19, 0.19]) add('wood', place(block(0.045, 0.7, 0.045, 0.04, 'y'), at(x, 0.35, z))); }
  add('steel', place(new T.LatheGeometry([[0, 0.002], [0.026, 0.002], [0.028, 0.006], [0.034, 0.088], [0.0355, 0.09], [0.0335, 0.088], [0.027, 0.008], [0, 0.006]].map(([x, y]) => new T.Vector2(x, y)), 40), at(-0.36, 0.738, 0.1)));

  // Bed
  const B = (x: number, y: number, z: number): [number, number, number] => [-1.18 + x, y, 1.2 + z];
  add('wood', place(block(1.06, 0.6, 0.04, 0.05), B(0, 0.5, -0.98))); add('wood', place(rounded(1.12, 0.05, 0.07, 0.02), B(0, 0.82, -0.98)));
  for (const s of [-1, 1]) { add('wood', place(block(0.04, 0.2, 1.92, 0.07), B(s * 0.51, 0.3, 0))); add('wood', place(block(0.07, 0.84, 0.07, 0.05, 'y'), B(s * 0.52, 0.42, -0.98))); add('wood', place(block(0.07, 0.46, 0.07, 0.05, 'y'), B(s * 0.52, 0.23, 0.96))); }
  add('wood', place(block(1.0, 0.22, 0.04, 0.05), B(0, 0.3, 0.96)));
  add('sheet', place(soft(1.0, 0.16, 1.88, 0.015, 0.012, 4), B(0, 0.46, 0))); add('pillow', place(soft(0.6, 0.12, 0.36, 0.05, 0.02, 9), B(0.02, 0.6, -0.7), [0.12, 0.06, 0]));
  add('blanket', place(soft(0.84, 0.09, 0.44, 0.03, 0.03, 21), B(0.03, 0.585, 0.62), [0, 0.12, 0]));

  // Window with grille and curtains, on the right wall
  const N = (x: number, y: number, off: number): [number, number, number] => [W / 2 - off, 1.6 + y, 1.3 + x];
  add('sky', place(new T.PlaneGeometry(0.9, 1.05), N(0, 0, 0.004), [0, -q, 0]));
  for (const s of [-1, 1]) { add('wood', place(block(0.055, 1.17, 0.06, 0.05, 'y'), N(s * 0.48, 0, 0.03))); add('wood', place(block(0.055, 0.06, 1.02, 0.05), N(0, s * 0.555, 0.03))); }
  add('wood', place(block(0.03, 1.05, 0.035, 0.05, 'y'), N(0, 0, 0.02)));
  for (let i = -4; i <= 4; i++) if (i) add('dark', place(new T.CylinderGeometry(0.0055, 0.0055, 1.05, 8, 12), N(i * 0.1, 0, 0.035)));
  add('alu', place(new T.CylinderGeometry(0.009, 0.009, 1.5, 12, 4), N(0, 0.68, 0.09), [q, 0, 0]));
  for (const s of [-1, 1]) add('curtain', place(curtain(0.34, 1.42, 5 + s), N(s * 0.55, -0.04, 0.09), [0, -q, 0]));

  // Door on the left wall
  add('door', place(block(0.035, 2.05, 0.86, 0.08, 'y'), [-W / 2 + 0.02, 1.025, 3.05]));
  for (const y of [0.55, 1.5]) for (const z of [-0.2, 0.2]) add('door', place(rounded(0.02, y < 1 ? 0.75 : 0.85, 0.3, 0.008), [-W / 2 + 0.042, y, 3.05 + z]));
  for (const s of [-1, 1]) add('wood', place(block(0.05, 2.12, 0.07, 0.08, 'y'), [-W / 2 + 0.025, 1.06, 3.05 + s * 0.465])); add('wood', place(block(0.05, 0.07, 1.0, 0.08), [-W / 2 + 0.025, 2.1, 3.05]));
  add('steel', place(new T.CylinderGeometry(0.009, 0.009, 0.12, 16), [-W / 2 + 0.075, 1.03, 2.7]));

  // Ceiling fan, switched off
  const F = FAN;
  add('fan', place(new T.CylinderGeometry(0.012, 0.012, 0.3, 12, 4), [F[0], 2.84, F[2]])); add('fan', place(new T.CylinderGeometry(0.02, 0.065, 0.06, 28, 2), [F[0], 2.965, F[2]]));
  add('fan', place(new T.LatheGeometry([[0, -0.055], [0.05, -0.052], [0.09, -0.03], [0.105, 0], [0.09, 0.03], [0.04, 0.05], [0, 0.055]].map(([x, y]) => new T.Vector2(x, y)), 44), F));
  for (let i = 0; i < 3; i++) { const g = place(rounded(0.46, 0.006, 0.125, 0.003), [0.35, 0, 0], [0.16, 0, 0]); out.push({ look: 'fan', geometry: place(g, F, [0, 1.4 + (i * 2 * Math.PI) / 3, 0]), blade: true }); }

  // Aluminium ladder against the right wall
  const lad = new T.Matrix4().makeRotationFromEuler(new T.Euler(0, 0, -0.17)).setPosition(1.42, 1.03, 2.35), up = (g: T.BufferGeometry) => add('alu', g.applyMatrix4(lad));
  for (const s of [-1, 1]) up(place(block(0.022, 2.08, 0.055, 0.08, 'y'), [0, 0, s * 0.19]));
  for (let i = 0; i < 7; i++) up(place(new T.CylinderGeometry(0.013, 0.013, 0.36, 14, 3), [0, -0.88 + i * 0.29, 0], [q, 0, 0]));

  // Wire coils, tool box and bits of broken plaster
  const r = rng(77);
  (['red', 'black', 'green'] as const).forEach((c, i) => { for (let k = 0; k < 8; k++) add(c, place(new T.TorusGeometry(0.075 + (k % 3) * 0.008, 0.0065, 8, 44), [-0.16 + i * 0.235 + (r() - 0.5) * 0.007, 0.008 + k * 0.0088, 1.35 + (i % 2) * 0.13 + (r() - 0.5) * 0.007], [q + (r() - 0.5) * 0.05, (r() - 0.5) * 0.05, 0])); });
  const X: [number, number, number] = [0.98, 0, 1.25];
  add('toolbox', place(rounded(0.42, 0.17, 0.2, 0.012), [X[0], 0.086, X[2]], [0, -0.35, 0])); add('dark', place(rounded(0.43, 0.035, 0.21, 0.01), [X[0], 0.185, X[2]], [0, -0.35, 0]));
  { const g = new T.TorusGeometry(0.075, 0.011, 10, 26, Math.PI); g.scale(1.1, 0.75, 1); add('dark', place(g, [X[0], 0.2, X[2]], [0, -0.35, 0])); }
  for (let i = 0; i < 46; i++) {
    const s = 0.006 + r() ** 3 * 0.03, g = new T.IcosahedronGeometry(s, 1), p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const [x, y, z] = [p.getX(k), p.getY(k), p.getZ(k)], j = 0.9 + 0.28 * Math.sin((x * 3.1 + y * 5.3 + z * 4.1) / s + i) * Math.sin((y * 2.7 - z * 3.9) / s + i * 2); p.setXYZ(k, x * j, y * j * 0.7, z * j); }
    g.computeVertexNormals(); add(r() < 0.3 ? 'clay' : 'rubble', place(g, [-1.0 + r() * 1.7 - (r() < 0.3 ? 0.1 : 0), s * 0.45, 0.04 + r() ** 2 * 0.5], [r() * 3, r() * 3, r() * 3]));
  }
  return out;
}
