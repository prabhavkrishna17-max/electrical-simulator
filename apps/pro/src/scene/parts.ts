import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { P } from '../../../../packages/circuit/parameters';
import { STEPS, type ApplianceId, type Device } from '../game/types';

const M = 1 / 1000;
export const std = (color: number, roughness = 0.6, metalness = 0, extra: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const gloss = (color: number, roughness: number, extra: T.MeshPhysicalMaterialParameters = {}) => new T.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.5, clearcoatRoughness: 0.22, ...extra });

/** Fine scratches and dust, so nothing looks factory new. */
function wear(base: number, spread: number, scratches: number): T.CanvasTexture {
  const el = document.createElement('canvas'); el.width = el.height = 256; const c = el.getContext('2d')!;
  c.fillStyle = `rgb(${base},${base},${base})`; c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const v = base + (Math.random() - 0.5) * spread; c.fillStyle = `rgba(${v},${v},${v},.5)`; const r = Math.random() * 3; c.fillRect(Math.random() * 256, Math.random() * 256, r, r); }
  for (let i = 0; i < scratches; i++) { const x = Math.random() * 256, y = Math.random() * 256, a = Math.random() * 6.3, l = Math.random() * 60, v = base + spread; c.strokeStyle = `rgba(${v},${v},${v},${Math.random() * 0.5})`; c.lineWidth = Math.random(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
  const t = new T.CanvasTexture(el); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
const worn = wear(150, 90, 70), brushed = wear(150, 110, 160);
export const MAT = {
  plastic: gloss(0xe9e4d6, 0.6, { roughnessMap: worn }), white: gloss(0xf3f1ea, 0.5, { roughnessMap: worn }), bakelite: gloss(0x17120f, 0.42, { roughnessMap: worn }), dark: gloss(0x202226, 0.6, { roughnessMap: worn }),
  inside: std(0x9c988d, 0.9), brass: std(0xc99a4a, 0.5, 1, { roughnessMap: brushed }), copper: std(0xd07a4a, 0.42, 1, { roughnessMap: brushed }), steel: std(0xc4c6c8, 0.45, 1, { roughnessMap: brushed }),
  zinc: std(0xa9acad, 0.7, 0.9, { roughnessMap: brushed }), painted: gloss(0xc9ccc6, 0.65, { roughnessMap: worn }), hole: std(0x050505, 1), red: gloss(0xa81712, 0.5), blue: gloss(0x173f86, 0.5), green: std(0x118a3e, 0.4),
  smoked: new T.MeshPhysicalMaterial({ color: 0x1b2226, roughness: 0.08, transparent: true, opacity: 0.55 }),
  wood: std(0x6b3b1e, 0.55, 0, { roughnessMap: worn }), amber: new T.MeshPhysicalMaterial({ color: 0xffb347, roughness: 0.15, transparent: true, opacity: 0.55, clearcoat: 1 }),
};
export function mesh(g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0, shadow = true): T.Mesh { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = shadow; return o; }
export const box = (w: number, h: number, d: number, m: T.Material, x = 0, y = 0, z = 0, r = 0) => mesh(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new T.BoxGeometry(w, h, d), m, x, y, z);
export const cyl = (r: number, h: number, m: T.Material, x = 0, y = 0, z = 0, r2 = r, seg = 40) => { const c = mesh(new T.CylinderGeometry(r2, r, h, seg), m, x, y, z); c.rotation.x = Math.PI / 2; return c; };
const lathe = (list: number[][], m: T.Material, smooth = false) => { const pts = list[0][1] > list[list.length - 1][1] ? [...list].reverse() : list, v = pts.map(([x, y]) => new T.Vector2(x, y)); return mesh(new T.LatheGeometry(smooth ? new T.SplineCurve(v).getPoints(pts.length * 5) : v, 56), m); };

/** Printed label, as moulded or stuck on real parts. */
export function print(w: number, h: number, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void): T.Mesh {
  const el = document.createElement('canvas'), k = 9000; el.width = Math.round(w * k); el.height = Math.round(h * k); const c = el.getContext('2d')!; c.textAlign = 'center'; c.textBaseline = 'middle'; draw(c, el.width, el.height);
  const t = new T.CanvasTexture(el); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  const o = mesh(new T.PlaneGeometry(w, h), std(0xffffff, 0.55, 0, { map: t, transparent: true })); o.castShadow = false; return o;
}
const words = (lines: [string, number, number, string?][]) => (c: CanvasRenderingContext2D, W: number, H: number) => { for (const [s, y, size, col] of lines) { c.fillStyle = col ?? '#23262b'; c.font = `700 ${size * H}px Arial, sans-serif`; c.fillText(s, W / 2, y * H, W * 0.96); } };

/** Turn of the regulator knob for each step, clockwise from slow to full. */
export const dialAngle = (step: number) => ((STEPS + 1) / 2 - step) * 0.95;

export interface Body {
  device: Device; root: T.Group; cover: T.Group; open: number; openTo: number; swing: (k: number) => void;
  /** Terminal positions inside the box, relative to the root. */
  terminals: Record<string, T.Vector3>; top: number;
  /** Where wires enter the box, and the way round the parts inside it to each terminal. */
  entry: number; via: Record<string, [number, number]>;
  /** Width and height to frame when zoomed, and the size of the hole in the wall. */
  frame: [number, number]; hole?: [number, number];
  rockers: Record<string, T.Object3D>; dials: Record<string, T.Object3D>;
  /** Screw heads that turn, and the burn marks behind them. */
  screws: Record<string, T.Group>; marks: Record<string, T.MeshBasicMaterial>; stain?: T.MeshBasicMaterial;
  bulb?: { glass: T.MeshPhysicalMaterial; filament: T.MeshBasicMaterial; halo: T.SpriteMaterial; light: T.PointLight; now: number; shown: number };
  levers?: T.Object3D[]; appliances?: T.Group;
}

/** Brass terminal with a slotted screw, turned by hand to a random angle. */
function screw(x: number, y: number, z: number): [T.Group, T.Group] {
  const g = new T.Group(), head = new T.Group(); head.position.z = 0.0072; head.rotation.z = Math.random() * 3;
  g.add(box(0.0165, 0.02, 0.013, MAT.brass, 0, 0, 0, 0.0016), cyl(0.0068, 0.0009, MAT.zinc, 0, 0, 0.0069));
  const cap = lathe([[0, 0.0032], [0.003, 0.0031], [0.0048, 0.0022], [0.0055, 0.0008], [0.0055, 0]], MAT.steel); cap.rotation.x = Math.PI / 2;
  head.add(cap, box(0.0098, 0.0013, 0.0018, MAT.hole, 0, 0, 0.0026)); g.add(head);
  g.position.set(x, y, z); return [g, head];
}
const sootTexture = (() => { const el = document.createElement('canvas'); el.width = el.height = 128; const c = el.getContext('2d')!; for (let i = 0; i < 90; i++) { const a = Math.random() * 6.3, d = Math.random() ** 1.6 * 34, x = 64 + Math.cos(a) * d, y = 58 + Math.sin(a) * d - d * 0.25, r = 8 + Math.random() * 16, g = c.createRadialGradient(x, y, 0, x, y, r), k = d < 16 ? '10,7,5' : '48,27,12'; g.addColorStop(0, `rgba(${k},.42)`); g.addColorStop(1, `rgba(${k},0)`); c.fillStyle = g; c.fillRect(0, 0, 128, 128); } const t = new T.CanvasTexture(el); t.colorSpace = T.SRGBColorSpace; return t; })();
/** Burn mark that darkens as a joint overheats. */
function soot(size: number, x: number, y: number, z: number): [T.Mesh, T.MeshBasicMaterial] { const m = new T.MeshBasicMaterial({ map: sootTexture, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), o = mesh(new T.PlaneGeometry(size, size), m, x, y, z, false); return [o, m]; }
const glowTexture = (() => { const el = document.createElement('canvas'); el.width = el.height = 128; const c = el.getContext('2d')!, g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,240,215,.55)'); g.addColorStop(0.35, 'rgba(255,215,160,.14)'); g.addColorStop(1, 'rgba(255,190,120,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); return new T.CanvasTexture(el); })();

export function buildBody(d: Device): Body {
  const root = new T.Group(), cover = new T.Group(); root.position.set(d.x * M, d.y * M, 0);
  const b: Body = { device: d, root, cover, open: 0, openTo: 0, swing: () => {}, terminals: {}, entry: 0, via: {}, top: 0.05, frame: [0.2, 0.2], rockers: {}, dials: {}, screws: {}, marks: {} };
  const term = (id: string, x: number, y: number, z = 0.02) => { const key = `${d.id}.${id}`, [body, head] = screw(x, y, z), [mark, m] = soot(0.06, x, y, z + 0.0068); root.add(body, mark); b.screws[key] = head; b.marks[key] = m; b.terminals[key] = new T.Vector3(x, y, z + 0.0085); };
  const tray = (w: number, h: number, depth: number, m: T.Material) => {
    b.hole = [w, h]; root.add(box(w, h, 0.004, m, 0, 0, 0.002));
    for (const s of [-1, 1]) root.add(box(0.0022, h, depth, m, s * w / 2, 0, depth / 2), box(w, 0.0022, depth, m, 0, s * h / 2, depth / 2));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) root.add(cyl(0.004, 0.003, MAT.steel, sx * (w / 2 - 0.012), sy * (h / 2 - 0.012), 0.005)); // fixing screws
    for (const s of [-1, 0, 1]) if (w > 0.2 || !s) root.add(cyl(0.0105, 0.0008, std(0x6d6f6d, 0.8, 0.6), s * w * 0.3, -h / 2 + 0.024, 0.0042)); // knock-outs
  };
  const hinge = (w: number, z: number) => { cover.position.set(-w / 2, 0, z); b.swing = (k) => { cover.rotation.y = -k * 2.05; }; };
  const plate = (w: number, h: number) => {
    cover.add(box(w + 0.014, h + 0.014, 0.008, MAT.white, w / 2, 0, 0, 0.0035), box(w - 0.004, h - 0.004, 0.0012, MAT.inside, w / 2, 0, -0.0045));
  };

  if (d.type === 'db') {
    const w = 0.32, h = 0.26; b.top = h / 2; b.entry = -0.112; b.frame = [0.42, 0.36];
    tray(w, h, 0.07, MAT.painted);
    root.add(box(0.27, 0.035, 0.002, MAT.zinc, 0, 0.045, 0.012), box(0.27, 0.003, 0.007, MAT.zinc, 0, 0.0625, 0.0145), box(0.27, 0.003, 0.007, MAT.zinc, 0, 0.0275, 0.0145));
    b.levers = [];
    const module = (x: number, width: number, stripe: T.Material, label: T.Mesh) => {
      root.add(box(width - 0.0006, 0.085, 0.044, MAT.white, x, 0.045, 0.036, 0.0018), box(width - 0.0006, 0.045, 0.012, MAT.white, x, 0.045, 0.063, 0.0018));
      root.add(box(width * 0.7, 0.0025, 0.0004, stripe, x, 0.0565, 0.0691), box(width * 0.66, 0.021, 0.0012, MAT.hole, x, 0.0445, 0.0688));
      for (const s of [-1, 1]) for (let i = 0; i < Math.round(width / 0.018); i++) { const sx = x + (i - (Math.round(width / 0.018) - 1) / 2) * 0.0178; root.add(cyl(0.0042, 0.001, MAT.hole, sx, 0.045 + s * 0.0325, 0.058), cyl(0.0034, 0.0012, MAT.zinc, sx, 0.045 + s * 0.0325, 0.0581)); }
      label.position.set(x, 0.0295, 0.0693); root.add(label);
      const lever = new T.Group(); lever.position.set(x, 0.045, 0.066); lever.add(box(width * 0.56, 0.0085, 0.015, MAT.bakelite, 0, 0, 0.007, 0.0018), box(width * 0.4, 0.0012, 0.0003, MAT.white, 0, 0, 0.01455)); root.add(lever); b.levers!.push(lever);
    };
    module(-0.05, 0.036, MAT.blue, print(0.032, 0.0105, words([['RCCB', 0.27, 0.42], [`${P.rccbSensitivity * 1000} mA`, 0.72, 0.4]])));
    module(0.005, 0.018, MAT.red, print(0.0165, 0.0105, words([[`C${P.mcbRating}`, 0.35, 0.62], [`${P.supplyVoltage} V~`, 0.82, 0.28]])));
    root.add(box(0.005, 0.005, 0.003, MAT.blue, -0.037, 0.0655, 0.0692, 0.0008));
    for (const x of [0.0145, 0.0325, 0.0505, 0.0685, 0.0865]) root.add(box(0.0174, 0.078, 0.003, MAT.plastic, x + 0.009, 0.045, 0.056, 0.001)); // blanking pieces
    for (const [id, x, col] of [['L', -0.09, '#b3140f'], ['N', 0, '#17171a'], ['E', 0.09, '#0c7a35']] as const) {
      root.add(box(0.066, 0.007, 0.012, MAT.bakelite, x, -0.065, 0.008, 0.001), box(0.066, 0.0105, 0.0075, MAT.brass, x, -0.065, 0.0165, 0.0008));
      for (const s of [-0.024, 0.024]) root.add(cyl(0.0034, 0.002, MAT.steel, x + s, -0.065, 0.0212)); term(id, x, -0.065, 0.024); b.via[`${d.id}.${id}`] = [b.entry, -0.022];
      const l = print(0.018, 0.013, words([[id, 0.55, 0.95, col]])); l.position.set(x, -0.0415, 0.0048); root.add(l);
    }
    hinge(w, 0.074);
    cover.add(box(w + 0.004, h + 0.004, 0.0035, MAT.painted, w / 2, 0, 0, 0.0015), box(0.2, 0.066, 0.002, MAT.smoked, w / 2, 0.045, 0.0022, 0.0009));
    cover.add(box(0.204, 0.07, 0.0012, MAT.painted, w / 2, 0.045, 0.0014, 0.0005), cyl(0.0075, 0.005, MAT.steel, w - 0.02, -0.01, 0.004), box(0.002, 0.007, 0.001, MAT.hole, w - 0.02, -0.01, 0.0067));
    const warn = print(0.036, 0.032, (c, W, H) => { c.fillStyle = '#f3c300'; c.strokeStyle = '#111'; c.lineWidth = W * 0.05; c.lineJoin = 'round'; c.beginPath(); c.moveTo(W / 2, H * 0.08); c.lineTo(W * 0.94, H * 0.92); c.lineTo(W * 0.06, H * 0.92); c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#111'; c.beginPath(); for (const [i, [x, y]] of [[0.54, 0.3], [0.4, 0.62], [0.5, 0.6], [0.45, 0.85], [0.61, 0.53], [0.51, 0.55]].entries()) i ? c.lineTo(x * W, y * H) : c.moveTo(x * W, y * H); c.fill(); });
    warn.position.set(w / 2, -0.065, 0.0021); cover.add(warn);
  }
  if (d.type === 'board') {
    const n = d.ways.length, w = n * 0.08 + 0.03, h = 0.14; b.top = h / 2; b.frame = [w + 0.1, 0.22];
    tray(w, h, 0.04, MAT.zinc); hinge(w, 0.044); plate(w, h);
    d.ways.forEach((way, i) => {
      const x = (i - (n - 1) / 2) * 0.08, kind = d.kinds?.[way];
      root.add(box(0.034, 0.052, 0.024, MAT.white, x, 0, 0.014, 0.002), box(0.024, 0.036, 0.002, MAT.bakelite, x, 0, 0.0265, 0.0008)); 
      if (kind === 'twoWay') { term(way + '1', x, 0.04); term(way + '2', x, -0.04); term(way + 'c', x + 0.031, 0); b.via[`${d.id}.${way}2`] = [x - 0.03, 0.006]; b.via[`${d.id}.${way}c`] = [x + 0.034, 0.03]; }
      else { term(way + 'o', x, 0.04); term(way + 'i', x, -0.04); b.via[`${d.id}.${way}i`] = [x - 0.03, 0.006]; }
      const l = print(0.02, 0.008, words([[`${P.mcbRating} A  ${P.supplyVoltage} V~`, 0.5, 0.6, '#d8d4c8']])); l.position.set(x, 0, 0.0277); root.add(l);
      cover.add(box(0.037, 0.063, 0.0016, MAT.inside, w / 2 + x, 0, 0.0039, 0.0007));
      if (kind === 'regulator') {
        const k = new T.Group(); k.position.set(w / 2 + x, 0, 0.0045); const grip = lathe([[0, 0.013], [0.012, 0.013], [0.0138, 0.0115], [0.0148, 0.003], [0.0148, 0]], MAT.white); grip.rotation.x = Math.PI / 2;
        k.add(grip, box(0.0042, 0.026, 0.004, MAT.white, 0, 0, 0.0145, 0.0015), box(0.0016, 0.008, 0.0004, MAT.red, 0, 0.0085, 0.0167)); cover.add(box(0.0345, 0.0605, 0.002, MAT.white, w / 2 + x, 0, 0.0042, 0.0009), k); b.dials[way] = k;
        const ring = print(0.034, 0.034, (c, W, H) => { c.fillStyle = '#3a4042'; c.font = `700 ${H * 0.15}px Arial, sans-serif`; for (let j = 1; j <= STEPS; j++) { const a = dialAngle(j); c.fillText(String(j), W / 2 - Math.sin(a) * W * 0.44 * 0.97, H / 2 - Math.cos(a) * H * 0.44); } });
        ring.position.set(w / 2 + x, 0, 0.0054); cover.add(ring); return;
      }
      const r = new T.Group(); r.position.set(w / 2 + x, 0, 0.0055); r.add(box(0.0325, 0.0585, 0.0085, MAT.white, 0, 0, 0, 0.0032), box(0.0022, 0.0085, 0.0004, MAT.red, 0, 0.018, 0.0043)); b.rockers[way] = r; cover.add(r);
    });
    for (const s of [-1, 1]) cover.add(cyl(0.0032, 0.0012, MAT.steel, w / 2, s * (h / 2 - 0.006), 0.0043));
  }
  if (d.type === 'fan') {
    // The fan's connection box, with a surface pipe to the ceiling hook. The fan itself hangs in the room.
    const w = 0.13, h = 0.11; b.top = h / 2; b.frame = [0.2, 0.19]; tray(w, h, 0.04, MAT.zinc);
    root.add(box(0.1, 0.026, 0.01, MAT.bakelite, 0, 0.004, 0.009, 0.0015));
    for (const [id, x, name, col] of [['a', -0.034, '1', '#23262b'], ['b', 0, '2', '#23262b'], ['E', 0.034, 'E', '#0c7a35']] as const) { term(id, x, 0.004); const l = print(0.012, 0.01, words([[name, 0.55, 0.9, col]])); l.position.set(x, -0.021, 0.0046); root.add(l); }
    const pipe = (g: T.BufferGeometry, x: number, y: number, z: number) => root.add(mesh(g, MAT.plastic, x, y, z)), up = 2.985 - d.y * M;
    pipe(new T.CylinderGeometry(0.0125, 0.0125, up - h / 2, 20), 0.045, (up + h / 2) / 2, 0.024); pipe(new T.SphereGeometry(0.0145, 20, 14), 0.045, up, 0.024);
    pipe(new T.CylinderGeometry(0.0125, 0.0125, 2.05, 20).rotateX(Math.PI / 2), 0.045, up, 1.05);
    for (const s of [0.3, 0.72]) root.add(box(0.036, 0.012, 0.028, MAT.zinc, 0.045, h / 2 + (up - h / 2) * s, 0.014, 0.002));
    hinge(w, 0.044); plate(w, h); for (const s of [-1, 1]) cover.add(cyl(0.0032, 0.0012, MAT.steel, w / 2 + s * 0.05, 0, 0.0043));
  }
  if (d.type === 'lamp') {
    b.top = 0.05; b.frame = [0.2, 0.33];
    const base = lathe([[0, 0], [0.058, 0], [0.0585, 0.002], [0.057, 0.009], [0.053, 0.0125], [0, 0.0125]], MAT.wood); base.rotation.x = Math.PI / 2; root.add(base);
    root.add(box(0.07, 0.03, 0.003, MAT.bakelite, 0, 0, 0.0135, 0.001)); term('a', -0.024, 0, 0.016); term('b', 0.024, 0, 0.016);
    const glass = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.2, emissive: 0xffa64a, emissiveIntensity: 0, clearcoat: 1, clearcoatRoughness: 0.03, side: T.DoubleSide, depthWrite: false });
    const filament = new T.MeshBasicMaterial({ color: 0x3a3632, toneMapped: true }), halo = new T.SpriteMaterial({ map: glowTexture, color: 0xffc98a, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
    const holder = new T.Group(), rose = lathe([[0, 0.034], [0.024, 0.034], [0.03, 0.03], [0.034, 0.02], [0.05, 0.013], [0.054, 0.006], [0.054, 0.0015], [0.05, 0]], MAT.bakelite); rose.rotation.x = Math.PI / 2; rose.position.z = 0.013; holder.add(rose);
    const arm = new T.Group(); arm.position.z = 0.03; arm.rotation.x = 1; arm.scale.setScalar(1.45); // slightly large, to be seen on a phone
    const neck = lathe([[0.017, -0.012], [0.019, 0], [0.019, 0.018], [0.0205, 0.02], [0.0205, 0.024], [0.0185, 0.026], [0.0185, 0.046], [0.02, 0.048], [0.02, 0.053], [0.0175, 0.055], [0.0165, 0.048]], MAT.bakelite);
    const ring = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2, o = box(0.0012, 0.0035, 0.0012, MAT.bakelite, Math.cos(a) * 0.0206, 0.022, Math.sin(a) * 0.0206); o.rotation.y = -a; return o; });
    const cap = lathe([[0.0115, 0.044], [0.0118, 0.066], [0.0128, 0.067], [0.0128, 0.0695], [0.0122, 0.07]], MAT.brass);
    const shell = lathe([[0.0122, 0.069], [0.0135, 0.08], [0.02, 0.095], [0.0285, 0.112], [0.0303, 0.126], [0.026, 0.142], [0.014, 0.152], [0.0001, 0.1545]], glass, true); shell.castShadow = false;
    const clear = std(0xdfe6e6, 0.05, 0, { transparent: true, opacity: 0.35 }), stem = lathe([[0.0001, 0.107], [0.0028, 0.105], [0.0022, 0.095], [0.0045, 0.085], [0.0085, 0.072]], clear), lead: T.Mesh[] = [];
    for (const s of [-1, 1]) lead.push(mesh(new T.TubeGeometry(new T.CatmullRomCurve3([[s * 0.002, 0.098, 0], [s * 0.005, 0.108, 0], [s * 0.0125, 0.124, 0]].map((q) => new T.Vector3(...q))), 10, 0.00035, 6), MAT.steel));
    const coil = mesh(new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 241 }, (_, i) => { const u = i / 240, a = u * Math.PI * 60, s = u * 2 - 1; return new T.Vector3(s * 0.0125, 0.124 - (1 - s * s) * 0.004 + Math.sin(a) * 0.0007, (1 - s * s) * 0.004 + Math.cos(a) * 0.0007); })), 480, 0.00022, 5), filament, 0, 0, 0, false);
    const glow = new T.Sprite(halo); glow.scale.setScalar(0.55); glow.position.y = 0.122;
    const up = new T.Group(); up.rotation.x = Math.PI / 2; up.add(neck, ...ring, cap, shell, stem, ...lead, coil, glow); arm.add(up); holder.add(arm); cover.add(holder);
    b.swing = (k) => { cover.position.set(0, -k * 0.105, k * 0.05); cover.rotation.x = k * 0.35; };
    const light = new T.PointLight(new T.Color(1, 0.577, 0.254), 0, 0, 2); light.position.set(0, -0.134, 0.117); root.add(light);
    b.bulb = { glass, filament, halo, light, now: 0, shown: 0 };
  }
  if (d.type === 'socket') {
    const w = 0.11, h = 0.12; b.top = h / 2; b.frame = [0.19, 0.2];
    tray(w, h, 0.04, MAT.zinc); root.add(box(0.044, 0.044, 0.022, MAT.white, 0, 0, 0.014, 0.003), box(0.03, 0.03, 0.002, MAT.bakelite, 0, 0, 0.0255, 0.0008));
    for (const [id, x, y, col] of [['E', 0, 0.034, '#0c7a35'], ['N', -0.03, -0.026, '#17171a'], ['L', 0.03, -0.026, '#b3140f']] as const) { term(id, x, y); if (id !== 'E') b.via[`${d.id}.${id}`] = [x * 1.27, 0.012]; const l = print(0.012, 0.01, words([[id, 0.55, 0.9, col]])); l.position.set(x + (id === 'E' ? 0.018 : 0), y + (id === 'E' ? 0.004 : -0.018), 0.0046); root.add(l); }
    hinge(w, 0.044); plate(w, h);
    const face = lathe([[0, 0.0045], [0.029, 0.0045], [0.0315, 0.0052], [0.033, 0.0048], [0.0345, 0.002]], MAT.white); face.rotation.x = Math.PI / 2; face.position.set(w / 2, 0, 0.003); cover.add(face);
    for (const [x, y, r] of [[0, 0.0145, 0.0043], [-0.0095, -0.0075, 0.0031], [0.0095, -0.0075, 0.0031]]) { const rim = mesh(new T.TorusGeometry(r, 0.0006, 8, 28), MAT.plastic, w / 2 + x, y, 0.0077); cover.add(cyl(r, 0.0006, MAT.hole, w / 2 + x, y, 0.0074), rim); }
    for (const s of [-1, 1]) cover.add(cyl(0.0032, 0.0012, MAT.steel, w / 2, s * (h / 2 - 0.007), 0.0043));
    const [stain, sm] = soot(0.1, w / 2 + 0.012, -0.004, 0.0088); cover.add(stain); b.stain = sm;
    b.appliances = new T.Group(); root.add(b.appliances);
  }
  root.add(cover); return b;
}

export function buildAppliance(id: ApplianceId, tableTop: number): T.Group {
  const g = new T.Group(), plug = lathe([[0, 0.034], [0.012, 0.034], [0.017, 0.031], [0.0215, 0.02], [0.0235, 0.008], [0.0235, 0.001], [0.022, 0]], MAT.dark); plug.rotation.x = Math.PI / 2; plug.position.z = 0.051;
  const lead = new T.CatmullRomCurve3([[0, -0.012, 0.07], [0.004, -0.045, 0.078], [0.03, -0.12, 0.1], [0.07, tableTop + 0.006, 0.13], [0.09, tableTop + 0.0045, 0.21], [0.05, tableTop + 0.01, 0.25]].map((p) => new T.Vector3(...p)));
  const cord = new T.Group(); cord.name = 'cord'; cord.add(plug, mesh(new T.TubeGeometry(lead, 60, 0.0036, 12), MAT.dark)); g.add(cord);
  const a = new T.Group(); a.position.set(0, tableTop, 0.27); g.add(a);
  if (id === 'iron') {
    const shape = (k: number) => { const s = new T.Shape(); s.moveTo(-0.046 * k, -0.09 * k); s.bezierCurveTo(-0.02 * k, -0.1 * k, 0.02 * k, -0.1 * k, 0.046 * k, -0.09 * k); s.bezierCurveTo(0.06 * k, -0.02 * k, 0.035 * k, 0.07 * k, 0, 0.122 * k); s.bezierCurveTo(-0.035 * k, 0.07 * k, -0.06 * k, -0.02 * k, -0.046 * k, -0.09 * k); return s; };
    const slab = (k: number, depth: number, bevel: number, m: T.Material, y: number) => { const o = mesh(new T.ExtrudeGeometry(shape(k), { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 6, curveSegments: 28, steps: 1 }), m, 0, y, 0); o.rotation.x = -Math.PI / 2; a.add(o); };
    slab(1, 0.007, 0.002, MAT.steel, 0.004); slab(0.95, 0.006, 0.003, MAT.dark, 0.016); slab(0.86, 0.016, 0.012, MAT.blue, 0.033); slab(0.55, 0.004, 0.008, MAT.white, 0.062);
    const grip = new T.CatmullRomCurve3([[0, 0.06, -0.055], [0, 0.092, -0.045], [0, 0.112, -0.01], [0, 0.115, 0.04], [0, 0.098, 0.07], [0, 0.06, 0.075]].map((p) => new T.Vector3(...p)));
    a.add(mesh(new T.TubeGeometry(grip, 48, 0.0115, 18), MAT.dark)); const dial = cyl(0.019, 0.008, MAT.dark, 0, 0.076, 0); dial.rotation.x = 0; a.add(dial, mesh(new T.SphereGeometry(0.003, 14, 10), std(0xff5a1e, 0.2, 0, { emissive: 0xff3a00, emissiveIntensity: 1.6 }), 0, 0.074, -0.034));
    a.rotation.y = -0.7;
  } else {
    const bad = id === 'badKettle', metal = bad ? std(0x9a8570, 0.75, 0.9, { roughnessMap: brushed }) : std(0xc9cbcd, 0.3, 1, { roughnessMap: brushed });
    const base = lathe([[0, 0], [0.078, 0], [0.08, 0.004], [0.078, 0.016], [0.07, 0.02], [0, 0.02]], MAT.dark), pot = lathe([[0.068, 0.021], [0.074, 0.03], [0.0735, 0.06], [0.068, 0.1], [0.06, 0.135], [0.055, 0.15]], metal, true);
    const lid = lathe([[0.0555, 0.15], [0.056, 0.154], [0.045, 0.162], [0.02, 0.167], [0.0001, 0.168]], MAT.dark, true), knob = lathe([[0.006, 0.166], [0.006, 0.172], [0.0125, 0.178], [0.0125, 0.184], [0.008, 0.188], [0, 0.189]], MAT.dark);
    const grip = new T.CatmullRomCurve3([[0.055, 0.15, 0], [0.09, 0.156, 0], [0.116, 0.135, 0], [0.114, 0.08, 0], [0.098, 0.05, 0], [0.074, 0.045, 0]].map((p) => new T.Vector3(...p)));
    const spout = mesh(new T.CylinderGeometry(0.02, 0.006, 0.05, 24, 1, true), metal, -0.063, 0.128, 0); (spout.material as T.Material).side = T.DoubleSide; spout.rotation.z = 0.7; spout.scale.z = 0.8;
    a.add(base, pot, lid, knob, mesh(new T.TubeGeometry(grip, 44, 0.0095, 16), MAT.dark), spout); if (bad) { const tape = mesh(new T.CylinderGeometry(0.0745, 0.0752, 0.016, 48, 1, true, 0.4, 1.4), std(0x111111, 0.7), 0, 0.058, 0); a.add(tape); }
    a.rotation.y = -0.5;
  }
  return g;
}

/** Screwdriver with a ribbed acetate handle. The tip is at the origin. */
export function buildDriver(): { root: T.Group; spin: T.Group } {
  const root = new T.Group(), spin = new T.Group(), yellow = new T.MeshPhysicalMaterial({ color: 0xe8a312, roughness: 0.18, transparent: true, opacity: 0.92, clearcoat: 1 });
  spin.add(box(0.0085, 0.0012, 0.006, MAT.steel, 0, 0, 0.003), cyl(0.0029, 0.075, MAT.steel, 0, 0, 0.043)); const grip = lathe([[0, 0.08], [0.0075, 0.08], [0.0095, 0.084], [0.0085, 0.09], [0.0125, 0.102], [0.0135, 0.125], [0.012, 0.15], [0.006, 0.156], [0, 0.157]], yellow); grip.rotation.x = Math.PI / 2; spin.add(grip);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; spin.add(cyl(0.0022, 0.042, MAT.red, Math.cos(a) * 0.0125, Math.sin(a) * 0.0125, 0.125)); }
  root.add(spin); root.rotation.set(0.5, 0.42, 0); root.visible = false; return { root, spin };
}
export const smokeTexture = () => { const el = document.createElement('canvas'); el.width = el.height = 64; const c = el.getContext('2d')!, g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(38,35,33,.85)'); g.addColorStop(0.5, 'rgba(46,43,41,.4)'); g.addColorStop(1, 'rgba(50,47,45,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(el); t.colorSpace = T.SRGBColorSpace; return t; };

/** Neon screwdriver tester. The tip is at the origin and the handle points at the viewer. */
export function buildTester(): { root: T.Group; neon: T.MeshStandardMaterial; light: T.PointLight } {
  const root = new T.Group(), add = (o: T.Object3D) => { root.add(o); return o; }, neon = std(0x5a3a2a, 0.3, 0, { emissive: 0xff5a1c, emissiveIntensity: 0 });
  add(box(0.0052, 0.0009, 0.008, MAT.steel, 0, 0, 0.004)); add(cyl(0.0019, 0.034, MAT.steel, 0, 0, 0.024)); add(cyl(0.0028, 0.03, MAT.red, 0, 0, 0.034));
  add(cyl(0.0058, 0.062, MAT.amber, 0, 0, 0.08)).castShadow = false; add(cyl(0.0024, 0.013, neon, 0, 0, 0.067)); add(cyl(0.0022, 0.02, std(0x8a5a30, 0.6), 0, 0, 0.087)); add(cyl(0.0064, 0.008, MAT.dark, 0, 0, 0.053)); add(cyl(0.0052, 0.006, MAT.steel, 0, 0, 0.114));
  const light = new T.PointLight(0xff6a2a, 0, 0.3, 2); light.position.set(0, 0.012, 0.067); root.add(light);
  root.rotation.set(0.62, 0.5, 0); root.visible = false; return { root, neon, light };
}
