import * as T from 'three';
import { LEVELS, type Colour, type Level, type Placed, type Result } from './circuit';
import { makeHero } from './hero';
import { ball, box, clamp, decal, group, lerp, mark, mesh, own, paint, pill, puck, put, ring, rope } from './kit';
import { PROPS, type Prop } from './props';

const GAP = 12, ROOF = 7.2, WHITE = 0xffffff, FOV = 30;
const WIRE: Record<Colour, number> = { L: 0xff1f3a, N: 0x1b1a33, E: 0x12c45c };
const CSS: Record<Colour, string> = { L: '#ff1f3a', N: '#1b1a33', E: '#12a850' };
const WALLS = [0xff8a3c, 0x2f8bff, 0xff5a8a, 0x19b8a6, 0xffc02e, 0x3f6bff, 0xff6a3c, 0x2bb673, 0x36b7ff, 0xffb01f];

const SKY = `varying vec2 u;uniform float lit,t,asp,calm;uniform vec2 c;
void main(){vec2 p=vec2((u.x-c.x)*asp,u.y-c.y);float r=length(p);
vec3 night=mix(vec3(.13,.47,1.),vec3(.03,.10,.62),smoothstep(.15,.95,u.y));
vec2 q=gl_FragCoord.xy/PX;q=mat2(.8,-.6,.6,.8)*q;float d=length(fract(q/13.)-.5);
night+=vec3(.05,.12,.12)*smoothstep(.04,-.04,d-.42*(1.-smoothstep(.2,.8,u.y)));
float a=atan(p.y,p.x)+t*.12*(1.-calm);float ray=smoothstep(-.06,.06,sin(a*11.));
vec3 day=mix(vec3(1.,.72,.02),vec3(1.,.88,.12),ray);day=mix(day,vec3(1.,.38,.08),smoothstep(.25,1.05,r));day=mix(vec3(1.,.97,.62),day,smoothstep(.0,.3,r));
day-=vec3(.0,.12,.05)*smoothstep(.04,-.04,d-.46*smoothstep(.35,1.1,r));
float w=lit*2.2;float m=smoothstep(w,w-.12,r);gl_FragColor=vec4(mix(night,day,m*step(.001,lit)),1.);}`;

interface Cable { id: string; colour: Colour; base: T.Vector3; dir: number; pos: T.Vector3; vel: T.Vector3; aim: T.Vector3; plug: T.Group; tube: T.Mesh; r: number; mat: T.MeshToonMaterial; phase: number; curve: T.CubicBezierCurve3; free: boolean }
interface Stop { root: T.Group; prop: Prop; k: number; lit: boolean; glass: T.MeshToonMaterial }

export function makeStage(canvas: HTMLCanvasElement, calm: boolean) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(FOV, 1, 1, 200);
  const sky = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { lit: { value: 0 }, t: { value: 0 }, asp: { value: 1 }, calm: { value: +calm }, c: { value: new T.Vector2(0.5, 0.7) } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: SKY.replace('PX', String(Math.min(devicePixelRatio, 2).toFixed(1))) }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  const hemi = new T.HemisphereLight(0x7fa2ff, 0x2440c8, 1.5), key = new T.DirectionalLight(0xffffff, 1.5), rim = new T.DirectionalLight(0x35c8ff, 1.4);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -7, right: 7, top: 11, bottom: -3, near: 1, far: 50 }); key.shadow.bias = -0.002; key.shadow.normalBias = 0.06;
  scene.add(hemi, key, key.target, rim, rim.target);

  // ---------- the street ----------
  const W = GAP * LEVELS.length;
  scene.add(box(W + 60, 1, 5.2, 0x5f86ff, { at: [W / 2, -0.5, 0.4], r: 0.12 }), box(W + 60, 1, 14, 0x2647cf, { at: [W / 2, -0.95, 8.6], r: 0.05, line: 0 }));
  for (let i = -3; i < LEVELS.length * 3 + 4; i++) scene.add(box(1.9, 0.06, 0.3, 0xffd60a, { at: [i * 4, -0.44, 8], r: 0.02, line: 0 }));
  const town = own(0x2a56e8), town2 = own(0x2148d4);
  for (const m of [town, town2]) m.userData.c = m.color.clone();
  for (let i = -4; i < LEVELS.length * 2 + 5; i++) { // the town behind, in two blues
    const h = 6 + ((i * 37) % 7 + 7) % 7; scene.add(box(5.4, h, 2, 0, { mat: i % 2 ? town : town2, at: [i * 6 + 3, h / 2 - 1, -9 - (i % 3)], line: 0, r: 0.15, flat: true }));
  }
  const palm = (x: number) => { const g = put(new T.Group(), x, 0, -1.6); g.add(rope([[0, 0, 0], [0.25, 2.6, 0], [0.1, 5.4, 0]], 0.2, 0xb5763f)); for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7, l = pill(0.36, 1.7, i % 2 ? 0x18b86b : 0x0fa35a, { at: [0, 0.85, 0], scale: [0.8, 1, 0.22] }), s = put(group(l), 0.1, 5.4); s.rotation.set(0, a, 0); l.position.set(1.05, -0.12, 0); l.rotation.z = Math.PI / 2 + 0.5; g.add(s); } g.add(ball(0.2, 0xffa62b, { at: [0.35, 5.15, 0.2] }), ball(0.2, 0xffa62b, { at: [-0.1, 5.1, 0.3] })); return g; };
  const stops: Stop[] = LEVELS.map((l, i) => {
    const root = put(new T.Group(), i * GAP, 0), wall = WALLS[i], glass = own(0x1a2f9a), prop = PROPS[l.id]();
    root.add(box(7.6, ROOF, 2.6, wall, { at: [0, ROOF / 2, -2.4], r: 0.16, line: 0.08 }), box(8.1, 0.45, 3.1, WHITE, { at: [0, ROOF - 0.1, -2.4], r: 0.14, line: 0.07 }));
    root.add(box(3, 2.5, 0.2, 0xe8eeff, { at: [-1.75, 1.25, -1.06], r: 0.06 })); for (let k = 0; k < 5; k++) root.add(box(2.86, 0.07, 0.1, 0x9fb2ef, { at: [-1.75, 0.35 + k * 0.45, -0.95], r: 0.03, line: 0 }));
    for (const x of [-2.1, 2.1]) root.add(box(1.7, 1.5, 0.2, WHITE, { at: [x, 4.4, -1.08], r: 0.08 }), mesh(new T.PlaneGeometry(1.36, 1.16), 0, { mat: glass, at: [x, 4.4, -0.96], line: 0 }));
    root.add(put(prop.root, 0, ROOF + 1.55, -1.3)); scene.add(root, palm(i * GAP + GAP / 2)); return { root, prop, k: 0, lit: false, glass };
  });
  scene.add(palm(-GAP / 2));

  // ---------- the bench: power box, plate, switch, wires ----------
  const bench = new T.Group(); scene.add(bench);
  const lever = box(0.42, 0.62, 0.42, 0xff1f3a, { at: [0, 0, 0.2] }), led = own(0x5a0f20);
  const source = put(group(box(2.7, 2.1, 1.1, 0xffd60a, { r: 0.2, line: 0.08, glow: 0.3 }), box(1, 1.2, 0.2, WHITE, { at: [-0.62, -0.05, 0.52], r: 0.08 }), put(lever, -0.62, -0.25, 0.62), decal(mark('L', '#0a1452'), 1, 1, [0.6, 0, 0.57]), ball(0.1, 0, { mat: led, at: [1.12, 0.78, 0.52] })), 1.75, 1.05, 0);
  scene.add(source);
  const rocker = box(0.66, 1, 0.3, WHITE, { r: 0.12 }), pip = own(0xff1f3a);
  let cables: Cable[] = [], holes = new Map<string, { at: T.Vector3; ring: T.Object3D }>(), lv: Level = LEVELS[0], n = -1, placed: Placed = {}, held = '', over = '';
  let power = false, lit = 0, wantLit = 0, sky2 = 0, shake = 0, mode: 'lobby' | 'level' = 'lobby', pulse = -1, switched = false, burning = '';

  const hero = makeHero(); scene.add(hero.root); hero.root.position.set(0, 0, 9);
  const heroFrom = new T.Vector3(0, 0, 9), heroTo = new T.Vector3(0, 0, 9); let hop = 1, runs = 1;
  const eye = new T.Vector3(0, 2.4, 22), look = new T.Vector3(0, 3.4, 0), eyeTo = eye.clone(), lookTo = look.clone();

  // ---------- bits that fly ----------
  const MAX = 140, bits = new T.InstancedMesh(new T.IcosahedronGeometry(0.16, 1), new T.MeshToonMaterial({ gradientMap: paint(0).gradientMap }), MAX); bits.frustumCulled = false; bits.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3); scene.add(bits);
  const bit = Array.from({ length: MAX }, () => ({ p: new T.Vector3(), v: new T.Vector3(), life: 0, full: 1, s: 1, fall: 0 })); let nextBit = 0; const M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), C = new T.Color();
  function throwBits(at: T.Vector3, count: number, colors: number[], o: { speed: number; fall: number; life: number; size: number; up?: number }) {
    if (calm) count = Math.min(count, 8);
    for (let i = 0; i < count; i++) { const b = bit[nextBit], a = Math.random() * 6.3, e = Math.random(); b.p.copy(at); b.v.set(Math.cos(a) * e, Math.sin(a) * e + (o.up ?? 0.3), Math.random() * 0.6).multiplyScalar(o.speed); b.full = b.life = o.life * (0.6 + Math.random() * 0.6); b.s = o.size * (0.6 + Math.random() * 0.8); b.fall = o.fall; bits.setColorAt(nextBit, C.set(colors[i % colors.length])); nextBit = (nextBit + 1) % MAX; }
    bits.instanceColor!.needsUpdate = true;
  }

  const world = (x: number, y: number, z = 0) => new T.Vector3(n * GAP + x, y, z);
  function socket(h: { want: Colour; at: [number, number] }) {
    const c = h.want === 'N' ? 0x2b2a4a : WIRE[h.want], r = ring(0.55, 0.12, c, { line: 0.05, glow: 0.25 });
    const g = put(group(puck(0.52, 0.1, h.want === 'N' ? 0xcfd8f5 : h.want === 'L' ? 0xffc9d0 : 0xbff5d3, { turn: [Math.PI / 2, 0, 0], line: 0, glow: 0.2 }), r, decal(mark(h.want, CSS[h.want]), 0.7, 0.7, [0, 0, 0.09], true)), h.at[0], h.at[1], -0.28); return { g, r };
  }
  function setBench() {
    cables.forEach((c) => c.tube.geometry.dispose()); bench.clear(); cables = []; holes = new Map(); bench.position.x = n * GAP; source.position.x = n * GAP + 1.75;
    const row = lv.holes.filter((h) => h.id !== 's.in'), xs = row.map((h) => h.at[0]), y = row[0].at[1];
    bench.add(box(Math.max(...xs) - Math.min(...xs) + 1.55, 1.6, 0.5, WHITE, { at: [0, y, -0.62], r: 0.2, line: 0.08, glow: 0.12 }));
    if (lv.switched) { bench.add(box(2.15, 1.6, 0.5, WHITE, { at: [-1.62, 4.35, -0.62], r: 0.2, line: 0.08, glow: 0.12 }), put(rocker, -1.12, 4.35, -0.3), ball(0.08, 0, { mat: pip, at: [-1.12, 4.7, -0.1], line: 0 })); }
    for (const h of lv.holes) { const { g, r } = socket(h); bench.add(g); holes.set(h.id, { at: new T.Vector3(h.at[0], h.at[1], 0.1), ring: r }); }
    const heavy = lv.plugs.some((p) => p.thin);
    lv.plugs.forEach((p, i) => {
      const mat = own(WIRE[p.colour], p.colour === 'N' ? 0.05 : 0.3), r = p.thin ? 0.065 : heavy && p.colour === 'L' && p.from === 'src.L' ? 0.2 : 0.125, k = p.thin ? 0.8 : 1;
      const plug = group(puck(0.47 * k, 0.34, 0, { mat, turn: [Math.PI / 2, 0, 0], edge: WHITE, line: 0.085 }), decal(mark(p.colour, '#ffffff'), 0.62 * k, 0.62 * k, [0, 0, 0.19], true), pill(r + 0.05, 0.14, 0, { mat, at: [0, -0.5 * k, 0], edge: WHITE, line: 0.07 }));
      const tube = mesh(new T.BufferGeometry(), 0, { mat, edge: WHITE, line: 0.055 }); tube.frustumCulled = false; tube.children[0].frustumCulled = false; bench.add(plug, tube, puck(0.21, 0.3, 0, { mat, at: [p.base[0], p.base[1], p.from.startsWith('src') ? 0 : -0.3] }));
      const at = new T.Vector3(...p.rest, 0.4);
      cables.push({ id: p.id, colour: p.colour, base: new T.Vector3(...p.base, p.from.startsWith('src') ? 0 : -0.3), dir: p.from.startsWith('src') ? 1 : -1, pos: at.clone().setY(at.y - 1.6), vel: new T.Vector3(), aim: at, plug, tube, r, mat, phase: i * 1.7, curve: new T.CubicBezierCurve3(new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()), free: true });
    });
  }
  function bend(c: Cable, t: number) {
    const e = c.curve, end = c.plug.position, d = clamp(c.base.distanceTo(end) * 0.5, c.dir < 0 ? 1.5 : 0.5, 2.2), sway = c.free && !calm ? Math.sin(t * 1.7 + c.phase) * 0.12 : 0;
    e.v0.copy(c.base); e.v1.copy(c.base); e.v1.y = c.dir > 0 ? c.base.y + d : Math.min(c.base.y - 0.9, end.y - 1.7); e.v1.x += sway - c.vel.x * 0.03; e.v3.copy(end); e.v3.y -= 0.5; e.v2.copy(e.v3); e.v2.y -= d * (c.dir < 0 ? 0.9 : 0.8); e.v2.x -= c.vel.x * 0.05;
    c.tube.geometry.dispose(); const g = new T.TubeGeometry(e, 26, c.r, 9); c.tube.geometry = g; (c.tube.children[0] as T.Mesh).geometry = g;
  }
  /** On a slow phone the picture gets a little softer, and then loses its shadows, before it ever stutters. */
  let ease = 0, slow = 0, frames = 0;
  const ratio = () => Math.min(devicePixelRatio, [2, 1.4, 1][ease]);
  function pace(dt: number) { slow += dt; if (++frames < 50) return; const ms = slow * 20; slow = frames = 0; if (ms > 30 && ease < 2) { ease++; gl.setPixelRatio(ratio()); if (ease === 2) key.castShadow = false; } }
  let size = { w: 1, h: 1 }, focusX = 0;
  function frame() {
    const tan = Math.tan(FOV * Math.PI / 360), asp = size.w / size.h, x = n * GAP;
    const low = asp > 1.3 && size.h < 520, share = (px: number) => px / size.h; // a phone held sideways: words and button move to the sides
    if (mode === 'level') { const foot = low ? 0.05 : share(128), H = Math.max(10.3 / (1 - foot - (low ? 0.03 : share(108))), 6.5 / asp), d = H / 2 / tan, y = H * (0.5 - foot); lookTo.set(x, y, 0); eyeTo.set(x, y + 0.7, d); }
    else { const wide = asp > 1, foot = wide ? 0.13 : share(228), H = wide ? 6.6 : Math.max(3.3 / (1 - foot - 0.31), 3.5 / asp), d = H / 2 / tan, side = wide ? -Math.min(2.6, H * asp * 0.2) : 0; lookTo.set(x + side, H * (0.5 - foot) - 0.44, 9); eyeTo.set(x + side, 0.8, d + 9); }
  }
  function go(x: number, z: number, far = false) { heroFrom.copy(hero.root.position); heroTo.set(x, 0, z); hop = calm ? 1 : 0; runs = far ? 4 : 1; }
  const V3 = new T.Vector3();

  return {
    hero, calm,
    get level() { return lv; },
    resize(w: number, h: number) { size = { w, h }; gl.setPixelRatio(ratio()); gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); sky.material.uniforms.asp.value = w / h; frame(); eye.copy(eyeTo); look.copy(lookTo); },
    load(i: number, level: Level, view: 'lobby' | 'level', done: number) {
      const far = n >= 0 && n !== i, first = n < 0; n = i; lv = level; mode = view; placed = {}; power = false; wantLit = 0; pulse = -1; burning = ''; switched = false; held = over = '';
      stops.forEach((s, k) => { s.lit = k < done && (view === 'lobby' || k !== i); if (first) s.k = +s.lit; });
      setBench(); bench.visible = source.visible = view === 'level'; frame(); if (first) { eye.copy(eyeTo); look.copy(lookTo); hero.root.position.set(i * GAP, 0, 9); }
      if (first) { hop = 1; heroTo.copy(hero.root.position); heroFrom.copy(heroTo); } else view === 'lobby' ? go(i * GAP, 9, far) : go(i * GAP - 1.75, 0.75, far);
      hero.be('idle');
    },
    place(p: Placed) { placed = { ...p }; cables.forEach((c) => { c.free = !placed[c.id]; }); },
    hold(id: string, x?: number, y?: number) { held = id; if (id && x !== undefined) { const c = cables.find((q) => q.id === id)!; c.aim.set(x, y!, 1); } },
    lift: (id: string) => { held = id; const c = cables.find((q) => q.id === id); if (c) c.aim.set(c.pos.x, c.pos.y + 0.25, 1); },
    hover(id: string) { over = id; },
    /** Pointer position on the bench. */
    point(px: number, py: number) { V3.set(px / size.w * 2 - 1, 1 - py / size.h * 2, 0.5).unproject(cam).sub(cam.position); const k = -cam.position.z / V3.z; return { x: cam.position.x + V3.x * k - n * GAP, y: cam.position.y + V3.y * k }; },
    screen(x: number, y: number) { V3.set(n * GAP + x, y, 0).project(cam); return { x: (V3.x + 1) / 2 * size.w, y: (1 - V3.y) / 2 * size.h }; },
    heroScreen() { V3.copy(hero.root.position).setY(1.9).project(cam); return { x: (V3.x + 1) / 2 * size.w, y: (1 - V3.y) / 2 * size.h }; },
    plugAt: (id: string) => cables.find((c) => c.id === id)!.pos,
    power(on: boolean) { power = on; if (on) pulse = 0; },
    press(on: boolean) { switched = on; },
    outcome(r: Result) {
      const s = stops[n], top = world(0, ROOF + 1.6, 0.6), mid = world(0, 6.2, 0.8);
      if (r === 'win') { s.lit = true; wantLit = 1; hero.be('dance'); throwBits(top, 70, [0xffe31a, 0xff2d6b, WHITE, 0x22d3ff, 0x35ff7a], { speed: 9, fall: 11, life: 1.7, size: 1.2, up: 0.7 }); }
      if (r === 'swap' || r === 'stuck') { s.lit = true; hero.be('shrug'); }
      if (r === 'dark') hero.be('shrug');
      if (r === 'boom') { hero.be('soot'); shake = 1; throwBits(mid, 34, [0xff5a1f, 0xffe31a, WHITE], { speed: 11, fall: 8, life: 0.7, size: 1.5 }); throwBits(mid, 26, [0x2a2f66, 0x454c94], { speed: 3.4, fall: -1.5, life: 1.9, size: 3.4 }); }
      if (r === 'trip') { hero.be('shrug'); shake = 0.3; throwBits(world(1.2, 1.5, 0.9), 14, [0xffe31a, WHITE], { speed: 6, fall: 9, life: 0.6, size: 0.8 }); }
      if (r === 'zap') { hero.be('zap'); shake = 0.35; throwBits(V3.copy(hero.root.position).setY(2).clone(), 26, [0xffe31a, WHITE, 0x22d3ff], { speed: 7, fall: 3, life: 0.8, size: 0.8 }); }
      if (r === 'burn') { hero.be('soot'); burning = 'thin'; shake = 0.4; }
      power = r === 'win' || r === 'swap' || r === 'stuck';
    },
    calmDown() { stops[n].lit = false; power = false; switched = false; pulse = -1; burning = ''; cables.forEach((c) => c.mat.color.set(WIRE[c.colour])); },
    /** One picture. */
    tick(t: number, dt: number) {
      pace(dt);
      lit = lerp(lit, wantLit, clamp(dt * 7, 0, 1)); sky2 = calm ? wantLit : clamp(sky2 + (wantLit ? dt * 1.5 : -dt * 3), 0, 1);
      const u = sky.material.uniforms; u.t.value = t; u.lit.value = sky2; V3.set(n * GAP, ROOF + 1.5, -1).project(cam); u.c.value.set((V3.x + 1) / 2, (V3.y + 1) / 2);
      hemi.intensity = lerp(1.75, 2.3, lit); hemi.color.set(0xc3d2ff).lerp(C.set(0xfff1d6), lit); hemi.groundColor.set(0x6f86ff).lerp(C.set(0xffa860), lit); key.intensity = lerp(1.5, 2.6, lit); key.color.set(0xe4eaff).lerp(C.set(0xfff0cf), lit); rim.color.set(0x35c8ff).lerp(C.set(0xff7a3c), lit);
      stops.forEach((s, i) => { s.root.visible = Math.abs(i * GAP - look.x) < GAP * 2.4; const want = s.lit ? 1 : 0; s.k = calm ? want : lerp(s.k, want, clamp(dt * 5, 0, 1)); if (!s.root.visible) return; s.prop.tick(t, s.k, dt); s.glass.color.set(0x1a2f9a).lerp(C.set(0xffdf5a), s.k); s.glass.emissive.set(0xffc93a); s.glass.emissiveIntensity = s.k * 0.7; });
      town.color.copy(town.userData.c).lerp(C.set(0xffa51f), lit); town2.color.copy(town2.userData.c).lerp(C.set(0xff9412), lit); town.emissive.copy(town.color); town2.emissive.copy(town2.color); town.emissiveIntensity = town2.emissiveIntensity = lit * 0.35;
      const q = calm ? 1 : clamp(dt * 4.2, 0, 1); eye.lerp(eyeTo, q); look.lerp(lookTo, q); shake = Math.max(0, shake - dt * 1.7); const sh = calm ? 0 : shake * shake * 0.5;
      cam.position.set(eye.x + (Math.random() - 0.5) * sh, eye.y + (Math.random() - 0.5) * sh, eye.z); cam.lookAt(look); focusX = look.x;
      key.position.set(focusX - 4, 13, 17); key.target.position.set(focusX, 4, 0); rim.position.set(focusX + 7, 9, -8); rim.target.position.set(focusX, 3, 0);
      hop = Math.min(1, hop + dt * (runs > 1 ? 1.25 : 2.2)); hero.root.position.lerpVectors(heroFrom, heroTo, T.MathUtils.smoothstep(hop, 0, 1)); hero.root.position.y = hop < 1 ? Math.abs(Math.sin(hop * Math.PI * runs)) * (runs > 1 ? 0.7 : 1.1) : 0; hero.root.position.y -= 0.44 * clamp((hero.root.position.z - 2.6) / 1.4, 0, 1); hero.root.rotation.y = lerp(hero.root.rotation.y, hop < 1 && runs > 1 ? 1.1 : mode === 'level' ? 0.12 : 0, clamp(dt * 8, 0, 1));
      hero.tick(t, dt, calm);
      lever.position.y = lerp(lever.position.y, power ? 0.18 : -0.28, clamp(dt * 18, 0, 1)); led.color.set(power ? 0x35ff7a : 0x5a0f20); led.emissive.set(power ? 0x35ff7a : 0); led.emissiveIntensity = 1;
      rocker.rotation.x = lerp(rocker.rotation.x, switched ? 0.28 : -0.28, clamp(dt * 18, 0, 1)); pip.color.set(switched ? 0x12c45c : 0xff1f3a);
      if (pulse >= 0) pulse += dt * 2.6;
      for (const c of cables) {
        const h = placed[c.id] && c.id !== held ? holes.get(placed[c.id])! : null, aim = V3; if (h) aim.copy(h.at); else if (c.id === held) aim.copy(c.aim); else { const r = lv.plugs.find((p) => p.id === c.id)!.rest; aim.set(r[0], r[1] + (calm ? 0 : Math.sin(t * 2.1 + c.phase) * 0.09), 0.4); c.aim.copy(aim); }
        if (c.id === held || calm) { c.vel.copy(aim).sub(c.pos).divideScalar(Math.max(dt, 0.008)).clampLength(0, 26); c.pos.copy(aim); }
        else { const st = h ? 420 : 130, dm = h ? 30 : 12, s = Math.min(dt, 0.032); c.vel.addScaledVector(aim.sub(c.pos), st * s).multiplyScalar(Math.exp(-dm * s)); c.pos.addScaledVector(c.vel, s); }
        c.plug.position.copy(c.pos); c.plug.scale.setScalar(lerp(c.plug.scale.x, c.id === held ? 1.22 : 1, clamp(dt * 14, 0, 1))); c.plug.rotation.z = clamp(-c.vel.x * 0.02, -0.5, 0.5);
        const flow = power && pulse >= 0 && c.colour === 'L' && placed[c.id]; c.mat.emissive.set(flow ? 0xffd000 : WIRE[c.colour]); c.mat.emissiveIntensity = flow ? 0.08 + 0.3 * Math.max(0, Math.sin(t * 14 - c.phase)) : c.colour === 'N' ? 0.05 : 0.3;
        if (burning === c.id) { c.mat.color.lerp(C.set(0x2a1410), dt * 1.4); c.mat.emissive.set(0xff5a00); c.mat.emissiveIntensity = Math.max(0, 1 - pulse * 0.14); if (Math.random() < dt * 26) { c.curve.getPoint(Math.random(), V3); V3.x += n * GAP; throwBits(V3, 1, [0x2a2f66, 0x454c94, 0xff5a1f], { speed: 1.2, fall: -2.5, life: 1.3, size: 1.9, up: 0.9 }); } }
        if (c.free || c.id === held || c.vel.lengthSq() > 1e-4 || !c.tube.geometry.index) bend(c, t);
      }
      holes.forEach((h, id) => { const s = over === id ? 1.28 : held && !Object.values(placed).includes(id) ? 1.06 + Math.sin(t * 7) * 0.05 : 1; h.ring.scale.setScalar(lerp(h.ring.scale.x, s, clamp(dt * 16, 0, 1))); });
      bit.forEach((b, i) => { b.life -= dt; if (b.life > 0) { b.v.y -= b.fall * dt; b.p.addScaledVector(b.v, dt); } const k = b.life > 0 ? b.s * Math.min(1, b.life / b.full * 2.2) : 0; bits.setMatrixAt(i, M.compose(b.p, Q.setFromAxisAngle(V3.set(1, 1, 0).normalize(), b.life * 6), S.setScalar(k))); }); bits.instanceMatrix.needsUpdate = true;
      gl.render(scene, cam);
    },
  };
}
export type Stage = ReturnType<typeof makeStage>;
