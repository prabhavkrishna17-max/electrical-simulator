import * as T from 'three';
import type { Place } from './circuit';
import { ball, box, cone, decal, drawn, group, lerp, own, pill, puck, put, ring, rope, turned } from './kit';

/** One machine. `k` is how awake it is: 0 dead, 1 running. Drawn about 3 units tall around its own centre. */
export interface Prop { root: T.Group; tick(t: number, k: number, dt: number): void }
const PI = Math.PI, HALF = PI / 2, OFF = new T.Color(0x3a4a8c);
/** A lamp surface: dull blue when dead, bright when fed. */
function lampMat(color: number) { const m = own(color), lit = new T.Color(color); return { m, set(k: number) { m.color.copy(OFF).lerp(lit, k); m.emissive.copy(lit); m.emissiveIntensity = k * 0.9; } }; }
function halo(r: number, color: string) {
  const s = new T.Sprite(new T.SpriteMaterial({ map: drawn(128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, color); g.addColorStop(0.35, color + '88'); g.addColorStop(1, color + '00'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }), blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(r); return s;
}
const lying = { turn: [HALF, 0, 0] as [number, number, number] };

const bulb = (): Prop => {
  const glass = lampMat(0xffe94a), g = halo(8, '#ffd23a');
  const b = turned([[0, -1.25], [0.55, -1.12], [0.98, -0.62], [1.02, -0.1], [0.72, 0.45], [0.42, 0.85], [0.4, 1.05], [0, 1.05]], 0, { mat: glass.m, line: 0.07 });
  const wire = rope([[-0.24, 0.7, 1.02], [-0.3, -0.05, 1.12], [-0.1, 0.18, 1.14], [0, -0.12, 1.15], [0.1, 0.18, 1.14], [0.3, -0.05, 1.12], [0.24, 0.7, 1.02]], 0.05, 0xff5a1f, { line: 0 });
  const root = new T.Group(), up = group(b, wire, puck(0.5, 0.2, 0xb8c4e8, { at: [0, 1.12, 0] }), puck(0.46, 0.2, 0x8d9cd0, { at: [0, 1.32, 0] }), puck(0.5, 0.22, 0xb8c4e8, { at: [0, 1.52, 0] }), put(g, 0, -0.2, 0.4));
  up.rotation.z = PI; up.position.y = 0.12; root.add(up);
  return { root, tick(t, k) { glass.set(k); g.material.opacity = k * (0.8 + Math.sin(t * 3) * 0.06); up.scale.setScalar(1 + Math.sin(t * 6) * 0.015 * k); } };
};
const fan = (): Prop => {
  const blades = new T.Group(); let a = 0;
  for (let i = 0; i < 3; i++) { const b = group(pill(0.5, 0.6, [0xff2d6b, 0xffd60a, 0x22d3ff][i], { at: [0, 0.78, 0], scale: [0.8, 0.85, 0.2] })); b.rotation.z = i * PI * 2 / 3; blades.add(b); }
  const cage = group(ring(1.5, 0.07, 0xffffff), ...[0, 1, 2, 3].map((i) => pill(0.025, 2.9, 0xffffff, { turn: [0, 0, i * PI / 4], line: 0.02 })));
  const root = group(puck(0.42, 0.7, 0x1f6bff, { ...lying, at: [0, 0, -0.5] }), put(blades, 0, 0, -0.05), put(cage, 0, 0, 0.28), puck(0.36, 0.16, 0xff5a1f, { ...lying, at: [0, 0, 0.36] }));
  const puffs = [0, 1, 2, 3].map((i) => { const p = pill(0.05, 0.5, 0xffffff, { turn: [0, 0, HALF], line: 0, flat: true }); p.userData.y = (i - 1.5) * 0.8; root.add(p); return p; });
  return { root, tick(t, k, dt) { a -= dt * k * 17; blades.rotation.z = a; root.rotation.y = Math.sin(t * 0.9) * 0.4 * k; puffs.forEach((p, i) => { const u = (t * 1.4 + i * 0.37) % 1; p.visible = k > 0.5; p.position.set(lerp(1.2, 3.4, u) * (i % 2 ? 1 : -1), p.userData.y, 1); p.scale.setScalar(Math.sin(u * PI)); }); } };
};
const tv = (): Prop => {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 160;
  const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace; let last = -1;
  const c = canvas.getContext('2d')!;
  // a batsman hits the ball for six, over and over
  const draw = (u: number, on: boolean) => {
    if (!on) { c.fillStyle = '#16226e'; c.fillRect(0, 0, 256, 160); c.fillStyle = '#2a3aa0'; c.beginPath(); c.moveTo(30, 160); c.lineTo(110, 0); c.lineTo(150, 0); c.lineTo(70, 160); c.fill(); return; }
    c.fillStyle = '#2bb6ff'; c.fillRect(0, 0, 256, 160); c.fillStyle = '#ff5a1f'; for (let i = 0; i < 26; i++) c.fillRect(i * 10, 52 + (i * 7 % 5), 7, 14); c.fillStyle = '#ffe31a'; for (let i = 0; i < 26; i++) c.fillRect(i * 10 + 4, 66 + (i * 5 % 4), 7, 12);
    c.fillStyle = '#18b84a'; c.fillRect(0, 80, 256, 80); c.fillStyle = '#e9c98a'; c.beginPath(); c.moveTo(20, 160); c.lineTo(90, 96); c.lineTo(150, 96); c.lineTo(170, 160); c.fill();
    const hit = u > 0.35, sw = Math.min(1, Math.max(0, (u - 0.25) / 0.15));
    c.strokeStyle = '#0a1452'; c.lineCap = 'round'; c.lineWidth = 15; c.beginPath(); c.moveTo(66, 142); c.lineTo(74, 112); c.moveTo(92, 142); c.lineTo(80, 112); c.stroke();
    c.strokeStyle = '#1f6bff'; c.lineWidth = 24; c.beginPath(); c.moveTo(77, 110); c.lineTo(79, 82); c.stroke(); c.fillStyle = '#ffd60a'; c.beginPath(); c.arc(82, 58, 14, 0, 7); c.fill();
    c.save(); c.translate(88, 88); c.rotate(lerp(1.2, -1.5, sw)); c.fillStyle = '#fff'; c.strokeStyle = '#0a1452'; c.lineWidth = 4; c.beginPath(); c.roundRect(10, -7, 54, 14, 5); c.fill(); c.stroke(); c.restore();
    const b = hit ? [lerp(130, 250, (u - 0.35) / 0.4), lerp(100, -20, (u - 0.35) / 0.4)] : [lerp(260, 130, u / 0.35), lerp(80, 106, u / 0.35)]; c.fillStyle = '#ff2030'; c.beginPath(); c.arc(b[0], b[1], 7, 0, 7); c.fill();
    if (u > 0.55) { c.fillStyle = '#ffe31a'; c.strokeStyle = '#0a1452'; c.lineWidth = 12; c.lineJoin = 'round'; c.font = '900 96px sans-serif'; c.strokeText('6', 178, 116); c.fillText('6', 178, 116); }
  };
  draw(0, false);
  const root = group(box(4.3, 2.8, 0.7, 0xff5a1f, { r: 0.28, line: 0.07 }), box(3.6, 2.2, 0.2, 0x0a1452, { at: [-0.2, 0, 0.3], r: 0.1, line: 0 }), decal(map, 3.4, 2.02, [-0.2, 0, 0.42], true), puck(0.13, 0.12, 0xffffff, { ...lying, at: [1.86, 0.7, 0.4] }), puck(0.13, 0.12, 0xffd60a, { ...lying, at: [1.86, 0.3, 0.4] }), rope([[-0.2, 1.3, 0], [-0.7, 1.75, 0], [-1.1, 2.15, 0]], 0.04, 0xffffff), rope([[0, 1.3, 0], [0.5, 1.75, 0], [0.9, 2.2, 0]], 0.04, 0xffffff));
  return { root, tick(t, k) { const f = k > 0.5 ? Math.floor(t * 12) : -2; if (f === last) return; last = f; draw((t * 0.45) % 1, k > 0.5); map.needsUpdate = true; } };
};
const street = (): Prop => {
  const lamp = lampMat(0xfff27a), g = halo(6, '#ffe04a');
  const beam = new T.Mesh(new T.CylinderGeometry(0.75, 2.5, 7.4, 28, 1, true), new T.MeshBasicMaterial({ color: 0xffe04a, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
  const root = group(rope([[2.6, -8.4, -1.2], [2.6, -1, -1.2], [2.5, 0.8, -1.2], [1.8, 1.3, -0.9], [0.7, 1.05, 0]], 0.15, 0x22d3ff, { line: 0.06 }), turned([[0, -0.3], [1.35, -0.3], [1.2, 0.1], [0.5, 0.5], [0, 0.5]], 0x1f6bff, { at: [0, 0.75, 0], line: 0.07 }), ball(0.75, 0, { mat: lamp.m, at: [0, 0.35, 0], scale: [1.2, 0.6, 1.2] }), put(g, 0, 0.1, 0.8), put(beam, 0, -3.6, 1.9));
  return { root, tick(t, k) { lamp.set(k); g.material.opacity = k; beam.material.opacity = k * (0.2 + Math.sin(t * 5) * 0.015); } };
};
const wash = (): Prop => {
  const drum = new T.Group(), light = lampMat(0x35ff7a);
  for (const [i, c] of [0xff2d6b, 0xffd60a, 0x18b86b, 0xff5a1f].entries()) drum.add(pill(0.24, 0.42, c, { at: [Math.cos(i * HALF) * 0.42, Math.sin(i * HALF) * 0.42, 0], turn: [0, 0, i * 1.9] }));
  const foam = [0, 1, 2, 3, 4, 5, 6].map((i) => ball(0.2 + (i % 3) * 0.05, 0xffffff, { at: [(i - 3) * 0.24, -0.5 + Math.abs(i - 3) * 0.05, 0.2], line: 0 }));
  const root = group(box(2.9, 3, 1.8, 0xffffff, { r: 0.24, line: 0.07, at: [0, 0, -0.4] }), box(2.6, 0.5, 0.1, 0x22d3ff, { at: [0, 1.12, 0.5], r: 0.05 }), puck(0.2, 0.2, 0xffd60a, { ...lying, at: [0.85, 1.12, 0.6] }), ball(0.1, 0, { mat: light.m, at: [-0.9, 1.12, 0.58] }), puck(1.02, 0.14, 0x12a5e8, { ...lying, at: [0, -0.25, 0.5] }), put(drum, 0, -0.25, 0.62), ...foam, ring(1.02, 0.15, 0x1f6bff, { at: [0, -0.25, 0.62], line: 0.06 }));
  foam.forEach((f) => { f.position.y -= 0.25; f.position.z = 0.72; });
  return { root, tick(t, k, dt) { light.set(k); drum.rotation.z -= dt * k * 7; root.rotation.z = Math.sin(t * 34) * 0.018 * k; root.position.x = Math.sin(t * 29) * 0.03 * k; foam.forEach((f, i) => f.scale.setScalar(k * (0.8 + Math.sin(t * 6 + i * 2) * 0.25) + 0.001)); } };
};
const lights = (): Prop => {
  const colors = [0xff2d6b, 0xffd60a, 0x35ff7a, 0x22d3ff, 0xff7a1a], all = [] as { set(k: number): void; i: number }[], root = new T.Group();
  // two big festival stars, and a string of bulbs between them
  const star = (x: number, c: number) => {
    const s = new T.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.52 : 1.12, a = i * PI / 5 + HALF; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } s.closePath();
    const m = lampMat(c), g = new T.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.14, bevelSegments: 3 }), body = new T.Mesh(g, m.m), edge = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0x0a1452, side: T.BackSide })); edge.scale.setScalar(1.09); edge.position.z = -0.02;
    const h = halo(5, c === 0xffd60a ? '#ffd23a' : '#ff5a9a'); root.add(put(group(body, edge, put(h, 0, 0, 0.7)), x, -0.15)); all.push({ set: (k) => { m.set(k); h.material.opacity = k * 0.8; }, i: x < 0 ? 0 : 3 });
  };
  star(-1.65, 0xffd60a); star(1.65, 0xff2d6b);
  const y = (x: number) => 1.45 - Math.cos(x * 0.8) * 0.5;
  root.add(rope([-3, -2, -1, 0, 1, 2, 3].map((x) => [x, y(x) + 0.12, 0]), 0.05, 0x0a1452, { line: 0 }));
  for (let i = 0; i < 9; i++) { const x = -2.8 + i * 0.7, m = lampMat(colors[i % 5]); root.add(ball(0.19, 0, { mat: m.m, at: [x, y(x) - 0.12, 0], scale: [1, 1.25, 1] })); all.push({ set: m.set, i }); }
  return { root, tick(t, k) { all.forEach((l) => l.set(k * (Math.sin(t * 7 + l.i * 2.1) > -0.35 ? 1 : 0.35))); } };
};
const sound = (): Prop => {
  const cones: T.Object3D[] = [], rings: T.Mesh[] = [], root = new T.Group();
  for (const s of [-1, 1]) {
    const cab = group(box(1.9, 3.1, 1.3, s < 0 ? 0xff2d6b : 0x1f6bff, { r: 0.18, line: 0.07 }));
    for (const [y, r] of [[-0.62, 0.72], [0.78, 0.46]]) { const c = group(turned([[0, -0.1], [r * 0.3, -0.08], [r, 0.16], [r, 0.05], [0, -0.2]].reverse() as [number, number][], 0x0a1452, { ...lying, line: 0 }), ball(r * 0.34, 0xffe31a, { at: [0, 0, 0.02], line: 0.03 })); cones.push(c); cab.add(ring(r, 0.1, 0xffffff, { at: [0, y, 0.66] }), put(c, 0, y, 0.68)); }
    cab.position.x = s * 1.05; cab.rotation.y = -s * 0.12; root.add(cab);
  }
  for (let i = 0; i < 3; i++) { const r = new T.Mesh(new T.RingGeometry(0.92, 1, 40), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); r.position.z = 1.2; rings.push(r); root.add(r); }
  return { root, tick(t, k) { const b = Math.abs(Math.sin(t * PI * 1.9)) ** 6 * k; cones.forEach((c, i) => { c.scale.setScalar(1 + b * (i % 2 ? 0.12 : 0.22)); }); root.scale.set(1 + b * 0.03, 1 - b * 0.03, 1); rings.forEach((r, i) => { const u = (t * 0.95 + i / 3) % 1; r.scale.setScalar(1 + u * 3); (r.material as T.MeshBasicMaterial).opacity = (1 - u) * 0.7 * k; }); } };
};
const pump = (): Prop => {
  const drops = Array.from({ length: 26 }, (_, i) => ball(0.13 + (i % 3) * 0.04, i % 3 ? 0x2bc4ff : 0xffffff, { line: 0.02, flat: true })), wheel = group(puck(0.44, 0.14, 0xffd60a, lying), ...[0, 1, 2].map((i) => pill(0.07, 0.6, 0xff5a1f, { turn: [0, 0, i * PI / 3], at: [0, 0, 0.1], line: 0.02 })));
  const water = puck(1.15, 0.12, 0x2bc4ff, { at: [1.3, -0.62, 0.1], line: 0 });
  const root = group(pill(0.62, 0.9, 0x18b86b, { at: [-1.25, -0.72, 0], turn: [0, 0, HALF], line: 0.07 }), ...[0, 1, 2, 3].map((i) => ring(0.63, 0.05, 0x0e8a4e, { at: [-1.6 + i * 0.24, -0.72, 0], turn: [0, HALF, 0], line: 0 })), put(wheel, -2.42, -0.72, 0.05), box(1.8, 0.2, 0.9, 0x1f6bff, { at: [-1.3, -1.42, 0] }),
    rope([[-0.7, -0.3, 0], [-0.7, 0.9, 0], [-0.45, 1.32, 0], [0.5, 1.36, 0], [0.9, 1.1, 0]], 0.22, 0xff5a1f, { line: 0.06 }), puck(0.3, 0.2, 0xff5a1f, { at: [0.98, 0.95, 0], turn: [0, 0, 0.35] }),
    turned([[0, -0.85], [1.2, -0.85], [1.4, 0.45], [1.25, 0.45], [1.15, -0.6], [0, -0.6]], 0xffd60a, { at: [1.3, -0.72, 0.1], line: 0.07 }), water, ...drops);
  wheel.rotation.y = -HALF * 0.5;
  return { root, tick(t, k, dt) { wheel.children.slice(1).forEach((c) => { c.rotation.z += dt * 14 * k; }); water.position.y = lerp(-1.4, -0.45 + Math.sin(t * 4) * 0.04, k); drops.forEach((d, i) => { const u = (t * 1.5 + i / drops.length) % 1; d.visible = k > 0.4; d.position.set(1.02 + u * 0.3 + Math.sin(i * 9) * 0.09, 0.85 - u * u * 1.5, 0.1 + Math.cos(i * 7) * 0.09); if (i % 5 === 0) { const s = (u * 1.6) % 1; d.position.set(1.3 + Math.sin(i) * s * 1.2, -0.35 + Math.sin(s * PI) * 0.8, 0.4); } }); } };
};
const cooler = (): Prop => {
  const led = lampMat(0x35ff7a), flap = box(3.6, 0.12, 0.5, 0xffffff, { at: [0, -0.32, 0.6] });
  const flakes = Array.from({ length: 22 }, (_, i) => { const f = group(...[0, 1, 2].map((j) => pill(0.03, 0.3, 0xffffff, { turn: [0, 0, j * PI / 3], line: 0, flat: true }))); f.userData.s = i * 0.618 % 1; return f; });
  const ice = [-1.6, -1.1, -0.5, 0.1, 0.7, 1.2, 1.7].map((x, i) => cone(0.001, 0.14, 0.5 + (i % 3) * 0.25, 0xbdf3ff, { at: [x, -0.66 - (i % 3) * 0.12, 0.36], line: 0.03 }));
  const root = group(box(4.6, 1.6, 1.1, 0xffffff, { r: 0.3, line: 0.07, at: [0, 0.45, 0] }), box(4.62, 0.34, 1.12, 0x22d3ff, { r: 0.12, line: 0, at: [0, 0.86, 0] }), box(3.8, 0.36, 0.1, 0x0a1452, { at: [0, -0.06, 0.52], line: 0 }), flap, ball(0.1, 0, { mat: led.m, at: [1.95, 0.42, 0.56] }), ...ice, ...flakes);
  return { root, tick(t, k) { led.set(k); flap.rotation.x = lerp(1.2, 0.2 + Math.sin(t * 2) * 0.25, k); ice.forEach((c) => { c.scale.y = k + 0.001; c.visible = k > 0.02; }); flakes.forEach((f) => { const u = (t * 0.32 + f.userData.s) % 1; f.visible = k > 0.3; f.position.set((f.userData.s - 0.5) * 5 + Math.sin(t * 2 + f.userData.s * 20) * 0.3, -0.5 - u * 6.5, 0.9 + u * 1.2); f.rotation.z = t * 2 + f.userData.s * 9; }); } };
};
const wheel = (): Prop => {
  const spin = new T.Group(), cars: T.Group[] = [], colors = [0xff2d6b, 0xffd60a, 0x18b86b, 0x22d3ff, 0xff5a1f, 0xffffff], bulbs = [] as { set(k: number): void }[];
  spin.add(ring(1.72, 0.09, 0xffffff), ring(0.95, 0.06, 0xffd60a));
  for (let i = 0; i < 6; i++) spin.add(pill(0.05, 3.4, 0xffd60a, { turn: [0, 0, i * PI / 6], line: 0.03 }));
  for (let i = 0; i < 12; i++) { const m = lampMat(i % 2 ? 0xffe94a : 0xff5aa8), a = i * PI / 6 + PI / 12; spin.add(ball(0.13, 0, { mat: m.m, at: [Math.cos(a) * 1.72, Math.sin(a) * 1.72, 0.12] })); bulbs.push(m); }
  for (let i = 0; i < 6; i++) { const a = i * PI / 3, c = put(group(turned([[0, -0.5], [0.24, -0.46], [0.32, -0.12], [0, -0.12]], colors[i]), cone(0.36, 0.02, 0.2, colors[(i + 2) % 6], { at: [0, 0.14, 0] })), Math.cos(a) * 1.72, Math.sin(a) * 1.72, 0.3); cars.push(c); spin.add(c); }
  const hub = lampMat(0xffe94a), g = halo(7, '#ffd23a');
  const root = group(rope([[0, 0, -0.35], [-1.25, -1.9, -0.45]], 0.13, 0x1f6bff), rope([[0, 0, -0.35], [1.25, -1.9, -0.45]], 0.13, 0x1f6bff), spin, puck(0.34, 0.24, 0, { ...lying, mat: hub.m, at: [0, 0, 0.2] }), put(g, 0, 0, -0.6));
  return { root, tick(t, k, dt) { spin.rotation.z -= dt * k * 1.5; cars.forEach((c, i) => { c.rotation.z = -spin.rotation.z + Math.sin(t * 2 + i) * 0.12; }); hub.set(k); g.material.opacity = k * 0.7; bulbs.forEach((b, i) => b.set(k * (Math.sin(t * 8 + i * HALF) > -0.2 ? 1 : 0.3))); } };
};
export const PROPS: Record<Place, () => Prop> = { bulb, fan, tv, street, wash, lights, sound, pump, cooler, wheel };
