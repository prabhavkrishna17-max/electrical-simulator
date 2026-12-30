import * as T from 'three';
import { ball, box, clamp, decal, drawn, lerp, mesh, own, paint, pill, put, ring, rope, turned } from './kit';

/** Helmet and lungi colours, earned as the street lights up. */
const LOOKS = [[0xffd60a, '#1f6bff', '#ffffff'], [0xff3b30, '#18b86b', '#fff3b0'], [0xffffff, '#ff4fa0', '#ffe31a'], [0x22d3ff, '#ff7a1a', '#ffffff'], [0xffd60a, '#e01b3c', '#111a5e'], [0xff4fa0, '#ffd000', '#d61b2f']] as const;
export const LOOK_COUNT = LOOKS.length;
type Mood = 'idle' | 'dance' | 'zap' | 'soot' | 'shrug' | 'point';

/** The street's electrician: helmet, moustache, rubber gloves, folded lungi, gumboots. About 3.2 units tall. */
export function makeHero() {
  const skin = 0xb56d3e, vest = 0xf4f7ff, glove = 0xff5a1f, boot = 0x14205f;
  const helmet = own(LOOKS[0][0], 0.22), cloth = new T.MeshToonMaterial({ gradientMap: paint(0xffffff).gradientMap });
  const root = new T.Group(), hip = put(new T.Group(), 0, 1.02), chest = put(new T.Group(), 0, 0.28), head = put(new T.Group(), 0, 1.06, 0.04);
  root.add(hip); hip.add(chest); chest.add(head);
  // legs
  const leg = (s: number) => { const g = put(new T.Group(), s * 0.24, -0.05); g.add(pill(0.13, 0.42, skin, { at: [0, -0.36, 0] }), turned([[0, -0.36], [0.19, -0.36], [0.2, 0.1], [0.24, 0.13], [0, 0.13]], boot, { at: [0, -0.64, 0] }), pill(0.17, 0.2, boot, { at: [0, -0.88, 0.14], turn: [Math.PI / 2, 0, 0], scale: [1, 1, 0.75] }), pill(0.045, 0.24, 0xffd60a, { at: [0, -0.985, 0.14], turn: [Math.PI / 2, 0, 0], scale: [4, 1.3, 1], line: 0 })); hip.add(g); return g; };
  const legs = [leg(-1), leg(1)];
  // folded lungi, belly, vest
  const lungi = turned([[0, -0.46], [0.53, -0.46], [0.56, -0.38], [0.45, 0.2], [0, 0.2]], 0xffffff, { mat: cloth, scale: [1, 1, 0.86] });
  hip.add(lungi, box(0.34, 0.44, 0.1, 0xffffff, { mat: cloth, at: [0.12, -0.06, 0.42], turn: [-0.12, 0, 0.12] }));
  chest.add(ball(0.52, vest, { at: [0, 0.16, 0.05], scale: [1, 0.92, 0.95] }), pill(0.42, 0.28, vest, { at: [0, 0.5, 0], scale: [1.08, 1, 0.8] }), ring(0.485, 0.07, 0x7a3d12, { at: [0, -0.16, 0.03], turn: [Math.PI / 2, 0, 0], scale: [1, 0.92, 1] }));
  chest.add(box(0.22, 0.34, 0.16, 0x7a3d12, { at: [-0.42, -0.26, 0.24], turn: [0, -0.7, 0] }), pill(0.04, 0.24, 0xff2d3d, { at: [-0.46, 0.02, 0.27], turn: [0, 0, 0.2] }), pill(0.035, 0.18, 0xffd60a, { at: [-0.36, 0, 0.32] }));
  // towel over the shoulder
  chest.add(rope([[0.34, 0.02, 0.44], [0.33, 0.5, 0.42], [0.3, 0.84, 0.05], [0.3, 0.5, -0.36]], 0.12, 0xff2d6b));
  // arms with big rubber gloves
  const arm = (s: number) => {
    const g = put(new T.Group(), s * 0.47, 0.66), fore = put(new T.Group(), 0, -0.42);
    g.add(pill(0.125, 0.32, skin, { at: [0, -0.2, 0] }), fore);
    fore.add(pill(0.115, 0.16, skin, { at: [0, -0.1, 0] }), turned([[0, -0.2], [0.17, -0.2], [0.22, 0.1], [0, 0.1]], glove, { at: [0, -0.26, 0] }), ball(0.23, glove, { at: [0, -0.54, 0], scale: [1, 1.05, 0.8] }), pill(0.075, 0.12, glove, { at: [-s * 0.19, -0.47, 0.06], turn: [0, 0, s * 0.8] }));
    chest.add(g); return { g, fore };
  };
  const arms = [arm(-1), arm(1)];
  // head
  const eyes: T.Object3D[] = [];
  head.add(pill(0.17, 0.16, skin, { at: [0, -0.06, -0.02] }), ball(0.45, skin, { at: [0, 0.32, 0], scale: [1, 1.02, 0.94] }), ball(0.13, 0xb56a3e, { at: [0, 0.26, 0.45], scale: [1.05, 0.9, 0.9] }), ball(0.11, skin, { at: [-0.45, 0.3, 0] }), ball(0.11, skin, { at: [0.45, 0.3, 0] }));
  for (const s of [-1, 1]) {
    const e = put(new T.Group(), s * 0.17, 0.43, 0.37);
    e.add(ball(0.115, 0xffffff, { scale: [1, 1.15, 0.6], line: 0.03, flat: true }), ball(0.055, 0x0a1452, { at: [-s * 0.02, 0, 0.055], scale: [1, 1.2, 0.6], line: 0, flat: true })); head.add(e); eyes.push(e);
    head.add(pill(0.042, 0.15, 0x151334, { at: [s * 0.19, 0.6, 0.39], turn: [0, 0, Math.PI / 2 + s * 0.2], line: 0 }));
    // the moustache is the logo
    head.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3([[0, 0.14, 0.47], [s * 0.15, 0.12, 0.47], [s * 0.32, 0.1, 0.38], [s * 0.44, 0.24, 0.3]].map((p) => new T.Vector3(...p as [number, number, number]))), 14, 0.075, 10), 0x151334, { line: 0.02 }), ball(0.06, 0x151334, { at: [s * 0.44, 0.24, 0.3], line: 0.02 }));
  }
  const mouth = ball(0.09, 0x7a0f22, { at: [0, 0.02, 0.4], scale: [1.4, 0.6, 0.5], line: 0.02 }); head.add(mouth);
  const hat = put(new T.Group(), 0, 0.56, -0.02); head.add(hat);
  hat.add(turned([[0, 0.44], [0.26, 0.4], [0.44, 0.22], [0.49, -0.02], [0, -0.02]].reverse() as [number, number][], 0, { mat: helmet }), turned([[0, -0.05], [0.56, -0.05], [0.56, 0.02], [0, 0.02]], 0, { mat: helmet, at: [0, 0, 0.05], scale: [1, 1, 1.12] }), box(0.16, 0.12, 0.86, 0, { mat: helmet, at: [0, 0.39, 0], r: 0.05 }));
  const badge = decal(drawn(64, (c) => { c.fillStyle = '#0a1452'; c.beginPath(); [[38, 4], [12, 36], [30, 36], [24, 60], [52, 26], [34, 26]].forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.fill(); }), 0.26, 0.26, [0, 0.2, 0.485]); badge.rotation.x = -0.42; hat.add(badge);

  const shown = new Map<T.Mesh, T.Material | T.Material[]>(), zapped = new T.MeshBasicMaterial({ color: 0xfff27a }), bones = new T.MeshBasicMaterial({ color: 0x0a1452 }), soot = own(0x4b4a74);
  root.traverse((m) => { if (m instanceof T.Mesh && !(m.material instanceof T.ShaderMaterial)) shown.set(m, m.material); });
  const dress = (f: ((m: T.Mesh) => T.Material) | null) => shown.forEach((mat, m) => { m.material = f ? f(m) : mat; });
  const white = new Set(eyes.flatMap((e) => e.children));
  let mood: Mood = 'idle', since = 0, step = 0, skinState = '';
  const pose = { aL: 0, aR: 0, fL: 0, fR: 0, lL: 0, lR: 0, y: 0, tilt: 0, turn: 0, head: 0, nod: 0 };
  const p = { ...pose };

  return {
    root,
    wear(i: number) {
      const [h, a, b] = LOOKS[i % LOOKS.length]; helmet.color.set(h); helmet.emissive.set(h); cloth.map?.dispose();
      cloth.map = drawn(128, (c, s) => { c.fillStyle = a; c.fillRect(0, 0, s, s); c.fillStyle = b; c.globalAlpha = 0.85; c.fillRect(0, 0, s, 14); c.fillRect(0, 0, 14, s); c.globalAlpha = 0.45; c.fillRect(0, 60, s, 8); c.fillRect(60, 0, 8, s); });
      cloth.map.wrapS = cloth.map.wrapT = T.RepeatWrapping; cloth.map.repeat.set(7, 2); cloth.needsUpdate = true;
    },
    be(m: Mood) { mood = m; since = 0; if (m === 'dance') step++; },
    tick(t: number, dt: number, calm: boolean) {
      since += dt; Object.assign(p, pose);
      const s = Math.sin, beat = t * Math.PI * 2 * 1.9;
      if (mood === 'idle' || calm) { p.aL = -0.28 + s(t * 2) * 0.04; p.aR = 0.28 - s(t * 2) * 0.04; p.fL = 0.25; p.fR = -0.25; p.y = s(t * 2.2) * 0.025; p.turn = s(t * 0.7) * 0.12; p.head = s(t * 0.9) * 0.14; }
      if (mood === 'point') { p.aL = -0.4; p.fL = 0.6; p.aR = 2.5 + s(t * 7) * 0.1; p.turn = 0.25; p.y = Math.abs(s(t * 4)) * 0.05; }
      if (mood === 'shrug') { p.aL = -0.9; p.aR = 0.9; p.fL = -0.9 + s(t * 5) * 0.15; p.fR = 0.9 - s(t * 5) * 0.15; p.head = 0.3; p.tilt = 0.06; }
      if (mood === 'dance' && !calm) {
        const k = step % 3, b = s(beat), h = s(beat / 2);
        p.y = Math.abs(b) * 0.2;
        if (k === 0) { p.aL = -2.7 + b * 0.35; p.aR = 2.7 + b * 0.35; p.fL = -0.5 * b; p.fR = -0.5 * b; p.lL = Math.max(0, h) * 1.1; p.lR = Math.max(0, -h) * 1.1; p.tilt = h * 0.2; p.turn = h * 0.4; }
        if (k === 1) { p.aL = h > 0 ? -2.6 : -0.7; p.aR = h > 0 ? 0.7 : 2.6; p.fL = h > 0 ? 0 : 1.6; p.fR = h > 0 ? -1.6 : 0; p.tilt = h * 0.3; p.lL = Math.max(0, -h) * 0.8; p.lR = Math.max(0, h) * 0.8; p.head = -h * 0.35; }
        if (k === 2) { p.aL = -1.5 + b * 0.5; p.aR = 1.5 + b * 0.5; p.fL = -1.4 * b; p.fR = -1.4 * b; p.turn = (since * 5) % (Math.PI * 2); p.lL = Math.max(0, b) * 0.7; p.lR = Math.max(0, -b) * 0.7; }
      }
      const shaking = mood === 'zap' && since < 1.5;
      if (mood === 'zap') { p.aL = -1.9; p.aR = 1.9; p.fL = -0.9; p.fR = 0.9; if (since > 1.5) { p.aL = -0.5; p.aR = 0.5; p.fL = p.fR = 0; p.head = s(t * 3) * 0.35; } }
      if (mood === 'soot') { p.aL = -0.45; p.aR = 0.45; p.head = s(t * 2.4) * 0.1; }
      const want = shaking ? (Math.floor(t * 14) % 2 && !calm ? 'bones' : 'zap') : mood === 'soot' || (mood === 'zap' && since > 1.5) ? 'soot' : '';
      if (want !== skinState) { skinState = want; dress(want === '' ? null : (m) => white.has(m) || (want === 'soot' && shown.get(m) === helmet) ? shown.get(m) as T.Material : want === 'soot' ? soot : want === 'zap' ? zapped : bones); }
      const q = shaking || mood === 'dance' ? 1 : clamp(dt * 9, 0, 1), jit = shaking && !calm ? (Math.random() - 0.5) * 0.12 : 0;
      arms[0].g.rotation.z = lerp(arms[0].g.rotation.z, p.aL, q); arms[1].g.rotation.z = lerp(arms[1].g.rotation.z, p.aR, q);
      arms[0].fore.rotation.z = lerp(arms[0].fore.rotation.z, p.fL, q); arms[1].fore.rotation.z = lerp(arms[1].fore.rotation.z, p.fR, q);
      legs[0].rotation.x = -p.lL; legs[1].rotation.x = -p.lR;
      hip.position.y = 1.02 + p.y; hip.position.x = jit; hip.rotation.z = lerp(hip.rotation.z, p.tilt, q); hip.rotation.y = p.turn;
      head.rotation.z = lerp(head.rotation.z, p.head, q); hat.position.y = lerp(hat.position.y, shaking ? 0.95 : 0.56, 0.3);
      mouth.scale.y = mood === 'dance' || shaking ? 1.1 : 0.45;
      const blink = (t % 3.7) < 0.12 && !shaking ? 0.12 : 1; eyes.forEach((e) => { e.scale.y = blink * (shaking ? 1.5 : 1); });
    },
  };
}
export type Hero = ReturnType<typeof makeHero>;
