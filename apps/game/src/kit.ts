import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** Flat, three-step light and a thick ink line: a printed comic, not a plastic render. White line = you can touch it. */
const steps = new T.DataTexture(new Uint8Array([120, 120, 120, 255, 205, 205, 205, 255, 255, 255, 255, 255]), 3, 1); steps.needsUpdate = true;
export const INK = 0x0a1452;
const mats = new Map<string, T.MeshToonMaterial>(), inks = new Map<string, T.ShaderMaterial>();
export function paint(color: number, glow = 0) {
  const k = `${color}/${glow}`; let m = mats.get(k);
  if (!m) mats.set(k, m = new T.MeshToonMaterial({ color, gradientMap: steps, emissive: color, emissiveIntensity: glow }));
  return m;
}
/** A material of its own, for parts that change. */
export const own = (color: number, glow = 0) => new T.MeshToonMaterial({ color, gradientMap: steps, emissive: color, emissiveIntensity: glow });
function ink(color: number, width: number) {
  const k = `${color}/${width}`; let m = inks.get(k);
  if (!m) inks.set(k, m = new T.ShaderMaterial({
    side: T.BackSide, uniforms: { c: { value: new T.Color(color) }, w: { value: width } },
    vertexShader: 'uniform float w;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vec3 n=normalize(normalMatrix*normal);p.xyz+=n*w;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}',
  }));
  return m;
}
export type V = [number, number, number];
export interface Opt { at?: V; turn?: V; scale?: V | number; line?: number; edge?: number; glow?: number; mat?: T.Material; flat?: boolean }
export function mesh(geo: T.BufferGeometry, color: number, o: Opt = {}) {
  const m = new T.Mesh(geo, o.mat ?? paint(color, o.glow));
  if (o.at) m.position.set(...o.at); if (o.turn) m.rotation.set(...o.turn);
  if (o.scale) typeof o.scale === 'number' ? m.scale.setScalar(o.scale) : m.scale.set(...o.scale);
  m.castShadow = !o.flat; m.receiveShadow = true;
  const w = o.line ?? 0.05; if (w) m.add(new T.Mesh(geo, ink(o.edge ?? INK, w)));
  return m;
}
const cache = new Map<string, T.BufferGeometry>();
const geo = (k: string, f: () => T.BufferGeometry) => cache.get(k) ?? (cache.set(k, f()), cache.get(k)!);
export const box = (w: number, h: number, d: number, color: number, o: Opt & { r?: number } = {}) => mesh(geo(`b${w},${h},${d},${o.r}`, () => new RoundedBoxGeometry(w, h, d, 2, o.r ?? Math.min(w, h, d) * 0.22)), color, o);
/** A shape turned on a lathe from [radius, height] points, with soft corners. */
export function turned(points: [number, number][], color: number, o: Opt = {}) {
  return mesh(geo(`l${points}`, () => {
    const v = points.map(([x, y]) => new T.Vector2(x, y)), out: T.Vector2[] = [];
    v.forEach((p, i) => {
      if (!i || i === v.length - 1) { out.push(p); return; }
      const a = v[i - 1], b = v[i + 1], r = Math.min(0.09, p.distanceTo(a) / 2.2, p.distanceTo(b) / 2.2);
      const s = p.clone().lerp(a, r / p.distanceTo(a)), e = p.clone().lerp(b, r / p.distanceTo(b));
      for (let k = 0; k <= 2; k++) { const t = k / 2; out.push(s.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(e, t * t)); }
    });
    const g = new T.LatheGeometry(out, 22); g.computeVertexNormals(); return g;
  }), color, o);
}
/** An upright disc or drum. */
export const puck = (r: number, h: number, color: number, o: Opt = {}) => turned([[0, -h / 2], [r, -h / 2], [r, h / 2], [0, h / 2]], color, o);
export const cone = (r0: number, r1: number, h: number, color: number, o: Opt = {}) => turned([[0, -h / 2], [r0, -h / 2], [r1, h / 2], [0, h / 2]], color, o);
export const ball = (r: number, color: number, o: Opt = {}) => mesh(geo(`s${r}`, () => new T.SphereGeometry(r, r > 0.3 ? 24 : 14, r > 0.3 ? 16 : 10)), color, o);
export const pill = (r: number, h: number, color: number, o: Opt = {}) => mesh(geo(`c${r},${h}`, () => new T.CapsuleGeometry(r, h, r > 0.3 ? 6 : 4, r > 0.3 ? 18 : 12)), color, o);
export const ring = (r: number, t: number, color: number, o: Opt = {}) => mesh(geo(`t${r},${t}`, () => new T.TorusGeometry(r, t, 8, 32)), color, o);
export function rope(points: V[], r: number, color: number, o: Opt = {}) {
  return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))), 24, r, 10), color, o);
}
export function group(...parts: T.Object3D[]) { const g = new T.Group(); g.add(...parts); return g; }
export function put<O extends T.Object3D>(o: O, x: number, y: number, z = 0) { o.position.set(x, y, z); return o; }
/** A small drawing on a flat square: checks, faces of plugs, screens. */
export function drawn(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d')!, size);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const icons = new Map<string, T.Texture>();
/** Bolt = power, ring = return, bars = earth. Shapes as well as colours, so colour-blind players can play. */
export function mark(kind: 'L' | 'N' | 'E', color: string) {
  const k = kind + color; if (icons.has(k)) return icons.get(k)!;
  const t = drawn(128, (c) => {
    c.strokeStyle = c.fillStyle = color; c.lineWidth = 15; c.lineCap = c.lineJoin = 'round';
    if (kind === 'L') { c.beginPath(); [[74, 14], [30, 70], [60, 70], [52, 114], [98, 54], [68, 54]].forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); c.lineWidth = 7; c.stroke(); }
    if (kind === 'N') { c.beginPath(); c.arc(64, 64, 33, 0, 7); c.stroke(); }
    if (kind === 'E') { c.beginPath(); for (const [a, b, d, e] of [[64, 18, 64, 58], [24, 62, 104, 62], [38, 84, 90, 84], [54, 106, 74, 106]]) { c.moveTo(a, b); c.lineTo(d, e); } c.stroke(); }
  });
  icons.set(k, t); return t;
}
export const decal = (map: T.Texture, w: number, h: number, at: V, glow = false) => {
  const m = new T.Mesh(new T.PlaneGeometry(w, h), glow ? new T.MeshBasicMaterial({ map, transparent: true }) : new T.MeshToonMaterial({ map, transparent: true, gradientMap: steps }));
  m.position.set(...at); return m;
};
export const lerp = T.MathUtils.lerp, clamp = T.MathUtils.clamp;
