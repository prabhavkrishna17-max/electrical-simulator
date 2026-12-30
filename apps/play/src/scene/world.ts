import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TRUNK_Y } from '../game/routing';
import { deviceOf, type ApplianceId, type Colour, type Device, type Wire } from '../game/types';
import { buildAppliance, buildBody, dialAngle, buildDriver, buildTester, MAT, smokeTexture, mesh, std, type Body } from './parts';
import { FAN, LIGHTS, roomParts, type Look } from './room';
import { cutWall, look, mix, propLight, ready } from './surfaces';
import { calendarTexture } from './textures';

const TRUNK = TRUNK_Y / 1000;
const WIRE_R = 0.0042;
const INSULATION: Record<Colour, number> = { red: 0xb01016, black: 0x141416, green: 0x0c7a35 };

interface Run { wire: Wire; curve: T.CatmullRomCurve3; tube: T.Group; length: number; dots: T.InstancedMesh; offset: number; amps: number }

/** The room, the parts and the wires. Knows nothing about rules or scoring. */
export class World {
  private renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(42, 1, 0.05, 30);
  private bodies = new Map<string, Body>();
  private runs: Run[] = [];
  private stage = new T.Group();
  private look = new T.Vector3(0, 1.5, 0);
  private to = { pos: new T.Vector3(0, 1.5, 5), look: new T.Vector3(0, 1.5, 0) };
  private work: T.SpotLight;
  private flash = new T.PointLight(0xbfe0ff, 0, 4, 1.5);
  private tester = buildTester(); private touching: T.Vector3 | null = null; private glowing = false;
  private views: { dark: T.Texture; lit: T.Texture } | null = null; private started = false;
  private last = 0; private busyUntil = 0; private focus: string | null = null; private wiring = true;
  private levers = 0; private leversTo = 0;
  onFrame: (dt: number) => void = () => {};
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private host: HTMLElement) {
    this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.toneMapping = T.AgXToneMapping; this.renderer.toneMappingExposure = 1.9;
    host.append(this.renderer.domElement);
    this.scene.background = new T.Color(0x05070c);
    // The electrician's work light. Its light on the room is baked; this one lights the parts and casts their shadows.
    const w = LIGHTS.work, k = Math.max(...w.color);
    this.work = new T.SpotLight(new T.Color(w.color[0] / k, w.color[1] / k, w.color[2] / k), k, 0, 0.42, 0.5, 2); this.work.position.set(...w.at);
    this.work.castShadow = true; this.work.shadow.mapSize.set(2048, 2048); this.work.shadow.bias = -0.0002; this.work.shadow.normalBias = 0.0006; this.work.shadow.radius = 2.5; this.work.shadow.camera.near = 2; this.work.shadow.camera.far = 6;
    this.scene.add(this.work, this.work.target, this.flash, this.stage, this.tester.root, this.driver.root, this.stubWire, ...this.smoke.map((s) => s.sprite));
    this.buildRoom();
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    void ready().then(() => { this.capture(); this.started = true; this.wake(1500); });
    requestAnimationFrame((t) => this.tick(t));
  }

  /** Photograph the room from its middle, dark and lit, so shiny things reflect it. */
  private capture() {
    const pm = new T.PMREMGenerator(this.renderer), size = 128, position = new T.Vector3(0, 1.5, 2.6), was = mix.value.clone();
    const shot = (scene: T.Scene) => pm.fromScene(scene, 0, 0.05, 20, { size, position }).texture;
    this.scene.environment = shot(new T.Scene());
    this.stage.visible = false;
    mix.value.set(1, 0, 0, 1); const dark = shot(this.scene); mix.value.set(1, 0.6, 0.6, 0.12); const lit = shot(this.scene);
    this.stage.visible = true; mix.value.copy(was); this.views = { dark, lit }; this.scene.environment = dark;
  }

  private buildRoom() {
    const light = propLight(), groups = new Map<Look, T.BufferGeometry[]>(), blades: T.BufferGeometry[] = []; let first = true;
    for (const { look: l, geometry, chart, blade } of roomParts()) {
      if (chart) { const m = new T.Mesh(geometry, look(l, true, first)); first = false; m.receiveShadow = true; this.scene.add(m); continue; }
      const g = geometry.index ? geometry.toNonIndexed() : geometry, n = geometry.attributes.position.count, raw = light.take(n), ix = geometry.index;
      const total = g.attributes.position.count;
      for (let s = 0; s < 4; s++) { const c = new Uint8Array(total * 3); for (let i = 0; i < total; i++) { const v = ix ? ix.getX(i) : i; for (let k = 0; k < 3; k++) c[i * 3 + k] = raw[v * 12 + s * 3 + k]; } g.setAttribute(`l${s}`, new T.BufferAttribute(c, 3, true)); }
      if (blade) { blades.push(g.translate(-FAN[0], -FAN[1], -FAN[2])); continue; }
      groups.set(l, [...(groups.get(l) ?? []), g]);
    }
    for (const [l, list] of groups) { const m = new T.Mesh(mergeGeometries(list), look(l, false)); m.receiveShadow = true; this.scene.add(m); }
    this.fan.position.set(...FAN); this.fan.add(new T.Mesh(mergeGeometries(blades), look('fan', false)), this.blur); this.blur.rotation.x = Math.PI / 2; this.scene.add(this.fan);
    const cal = new T.Mesh(new T.PlaneGeometry(0.24, 0.36), std(0xffffff, 0.75, 0, { map: calendarTexture() })); cal.position.set(0.61, 1.62, 0.003); cal.castShadow = cal.receiveShadow = true;
    this.scene.add(cal, mesh(new T.CylinderGeometry(0.002, 0.002, 0.012, 10).rotateX(Math.PI / 2), MAT.steel, 0.61, 1.788, 0.006));
  }

  // ---------- the ceiling fan ----------
  private fan = new T.Group(); private fanTo = 0; private turns = 0;
  private blur = new T.Mesh(new T.RingGeometry(0.12, 0.58, 48), new T.MeshBasicMaterial({ color: 0x3a372f, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false }));
  /** Share of full speed. A real fan needs some seconds to speed up and slow down. */
  setFan(share: number) { this.fanTo = share; this.wake(); }
  setDials(s: Record<string, number>) { for (const b of this.bodies.values()) for (const w in b.dials) b.dials[w].rotation.z = dialAngle(s[w] ?? 5); this.wake(); }

  load(devices: Device[]) {
    this.stage.clear(); this.fanTo = this.turns = 0; this.bodies.clear(); this.setWires([]); this.stub(null); this.driveTo(null); this.setHeat({});
    for (const d of devices) { const b = buildBody(d); this.bodies.set(d.id, b); this.stage.add(b.root); }
    this.levers = this.leversTo = 0; this.wiring = true; this.room();
  }

  // ---------- wires ----------
  private path(w: Wire, lane: number): T.Vector3[] {
    const [A, B] = [w.a, w.b].map((t) => this.bodies.get(deviceOf(t))!);
    const at = (b: Body, t: string) => b.terminals[t].clone().add(b.root.position);
    const pa = at(A, w.a), pb = at(B, w.b), off = ((lane % 7) - 3) * 0.0098;
    if (A === B) { const mid = pa.clone().lerp(pb, 0.5); mid.z += 0.006; mid.y -= 0.012; return [pa, mid, pb]; }
    const [xa, xb] = [A, B].map((b) => b.root.position.x + b.entry + off), V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
    /** From a screw, round the parts in the box, and out through its top edge. */
    const leave = (b: Body, t: string, p: T.Vector3, x: number) => { const r = b.root.position, v = b.via[t]; return [p, ...(v ? [V(r.x + v[0] + (b.entry ? off * 0.6 : 0), r.y + v[1] + (b.entry ? off * 0.8 : 0), 0.026)] : []), V(x, r.y + b.top - 0.012, 0.028), V(x, r.y + b.top + 0.04, 0.009)]; };
    const pts = [...leave(A, w.a, pa, xa), V(xa, TRUNK + off, 0.009), V(xb, TRUNK + off, 0.009), ...leave(B, w.b, pb, xb).reverse()];
    // Round the corners the way a wire bends.
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i], a = pts[i - 1], c = pts[i + 1], r = Math.min(0.035, a.distanceTo(p) / 2.2, c.distanceTo(p) / 2.2);
      const s = p.clone().add(a.clone().sub(p).setLength(r)), e = p.clone().add(c.clone().sub(p).setLength(r));
      for (let k = 0; k <= 4; k++) out.push(new T.QuadraticBezierCurve3(s, p, e).getPoint(k / 4));
    }
    out.push(pts[pts.length - 1]);
    const n = out.length; // small bends: no hand-laid wire is perfectly straight
    for (let i = 6; i < n - 6; i++) { out[i].x += Math.sin(i * 1.9 + lane * 2.3) * 0.0011; out[i].y += Math.sin(i * 2.7 + lane) * 0.0011; }
    return out.filter((p, i) => !i || p.distanceTo(out[i - 1]) > 1e-4);
  }
  setWires(wires: Wire[]) {
    for (const r of this.runs) { this.scene.remove(r.tube, r.dots); r.tube.traverse((o) => { if (o instanceof T.Mesh) o.geometry.dispose(); }); r.dots.dispose(); }
    this.runs = wires.map((wire, i) => {
      const curve = new T.CatmullRomCurve3(this.path(wire, i), false, 'centripetal'), length = curve.getLength(), strip = Math.min(0.011 / length, 0.2);
      const part = (from: number, to: number, r: number, m: T.Material) => { const n = Math.ceil((to - from) * length * 90) + 6, pts = Array.from({ length: n + 1 }, (_, k) => curve.getPointAt(from + (to - from) * (k / n))); return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), n, r, 12), m); };
      const tube = new T.Group(); tube.add(part(strip, 1 - strip, WIRE_R, this.pvc[wire.colour]), part(0, strip * 1.15, WIRE_R * 0.42, MAT.copper), part(1 - strip * 1.15, 1, WIRE_R * 0.42, MAT.copper));
      const dots = new T.InstancedMesh(new T.SphereGeometry(0.0075, 10, 8), new T.MeshBasicMaterial({ color: 0xffe27a, toneMapped: false }), Math.max(3, Math.round(length / 0.13)));
      dots.visible = false; dots.frustumCulled = false; this.scene.add(tube, dots);
      return { wire, curve, tube, length, dots, offset: 0, amps: 0 };
    });
    // Open channel in the plaster, as seen before the wall is finished.
    const lines: [number, number, number, number][] = [], at = (t: string) => this.bodies.get(deviceOf(t))!;
    for (const w of wires) { const a = at(w.a), b = at(w.b), x = a.root.position.x + a.entry, z = b.root.position.x + b.entry; if (a !== b) lines.push([x, a.root.position.y, x, TRUNK], [z, b.root.position.y, z, TRUNK], [x, TRUNK, z, TRUNK]); }
    cutWall(lines, [...this.bodies.values()].filter((b) => b.hole).map((b) => [b.root.position.x, b.root.position.y, b.hole![0] + 0.004, b.hole![1] + 0.004]));
    this.wake();
  }
  private pvc = Object.fromEntries(Object.entries(INSULATION).map(([k, c]) => [k, std(c, 0.42)])) as Record<Colour, T.MeshStandardMaterial>;
  setCurrents(amps: Record<string, number>) {
    for (const r of this.runs) { r.amps = amps[`w${r.wire.id}`] ?? 0; r.dots.visible = Math.abs(r.amps) > 0.005; }
    this.wake();
  }

  // ---------- state ----------
  setPower(on: boolean) { this.leversTo = on ? 1 : 0; this.wiring = !on; this.updateCovers(); this.wake(900); }
  setSwitches(s: Record<string, boolean>) { for (const b of this.bodies.values()) for (const w in b.rockers) b.rockers[w].rotation.x = s[w] ? 0.17 : -0.17; this.wake(); }
  setLamp(id: string, share: number) { const l = this.bodies.get(id)?.bulb; if (l) { l.now = share; this.wake(); } }
  setAppliance(id: string, a: ApplianceId | null) {
    const b = this.bodies.get(id); if (!b?.appliances) return;
    b.appliances.clear(); if (a) b.appliances.add(buildAppliance(a, 0.738 - b.root.position.y)); this.wake();
  }
  spark(id?: string) { const p = this.bodies.get(id ?? 'db')!.root.position; this.flash.position.set(p.x, p.y, 0.25); this.flash.intensity = this.calm ? 0 : 14; this.wake(700); }

  // ---------- workmanship ----------
  private driver = buildDriver(); private turning: string | null = null; private stubWire = new T.Group();
  private smoke = Array.from({ length: 16 }, () => ({ life: 1, x: 0, sprite: new T.Sprite(new T.SpriteMaterial({ map: this.puff, transparent: true, opacity: 0, depthWrite: false })) }));
  private get puff() { return (this.puffMap ??= smokeTexture()); } private declare puffMap?: T.Texture;
  private hottest: { id: string; degC: number } | null = null; private nextPuff = 0;
  /** Show how tight a screw is: loose ones stand out and sit crooked. */
  setTight(terminal: string, k: number) {
    const h = this.bodies.get(deviceOf(terminal))!.screws[terminal]; h.position.z = 0.0072 + (1 - k) * 0.0042; h.rotation.set((1 - k) * 0.16, (1 - k) * 0.12, 1.2 - k * 9); this.wake();
  }
  /** Bring the screwdriver to a screw, or put it away. */
  driveTo(terminal: string | null) { this.turning = terminal; this.wake(1500); }
  /** The bare wire end pushed under the first screw, before the other end is connected. */
  stub(terminal: string | null, colour: Colour = 'red') {
    this.stubWire.traverse((o) => { if (o instanceof T.Mesh) o.geometry.dispose(); }); this.stubWire.clear(); this.wake(); if (!terminal) return;
    const b = this.bodies.get(deviceOf(terminal))!, p = b.terminals[terminal].clone().add(b.root.position), V = (x: number, y: number, z: number) => p.clone().add(new T.Vector3(x, y, z)), q = V(0.004, 0.012, 0.004);
    this.stubWire.add(mesh(new T.TubeGeometry(new T.CatmullRomCurve3([p, V(0.002, 0.006, 0.002), q]), 8, WIRE_R * 0.42, 10), MAT.copper), mesh(new T.TubeGeometry(new T.CatmullRomCurve3([q, V(0.012, 0.035, 0.02), V(0.03, 0.062, 0.05), V(0.05, 0.05, 0.09)]), 30, WIRE_R, 12), this.pvc[colour]));
  }
  /** Temperature and burn marks, from the solved circuit. `burn` runs from 0 to 1. */
  setHeat(joints: Record<string, { degC: number; burn: number }>) {
    this.hottest = null; const worst: Record<string, number> = {};
    for (const [t, { degC, burn }] of Object.entries(joints)) {
      const id = deviceOf(t), b = this.bodies.get(id); if (!b) continue;
      b.marks[t].opacity = burn; worst[id] = Math.max(worst[id] ?? 0, burn); if (b.stain) b.stain.opacity = worst[id] * 0.8;
      if (degC > (this.hottest as { degC: number } | null ?? { degC: 0 }).degC) this.hottest = { id, degC };
    }
  }
  private handwork(dt: number, ease: number) {
    const d = this.driver.root; d.visible = !!this.turning;
    if (this.turning) {
      const b = this.bodies.get(deviceOf(this.turning))!, h = b.screws[this.turning], at = b.terminals[this.turning].clone().add(b.root.position); at.z += h.position.z - 0.0072 + 0.002;
      if (d.position.distanceTo(at) > 0.4) d.position.copy(at).add(new T.Vector3(0.06, -0.06, 0.12)); d.position.lerp(at, this.calm ? 1 : ease); this.driver.spin.rotation.z = h.rotation.z;
    }
    if (this.hottest && this.hottest.degC > 75 && (this.nextPuff -= dt) < 0) {
      const s = this.smoke.find((x) => x.life >= 1), b = this.bodies.get(this.hottest.id)!; this.nextPuff = 0.2 - Math.min(0.12, (this.hottest.degC - 75) / 500);
      if (s) { s.life = 0; s.x = Math.random() * 6; s.sprite.position.set(b.root.position.x + 0.01 + Math.random() * 0.03, b.root.position.y + 0.01, 0.07); }
    }
    for (const s of this.smoke) { if (s.life >= 1) { s.sprite.visible = false; continue; } s.life += dt / 2.4; s.sprite.visible = true; s.sprite.position.y += dt * 0.2; s.sprite.position.x += Math.sin(s.life * 5 + s.x) * dt * 0.03; s.sprite.scale.setScalar(0.05 + s.life * 0.26); s.sprite.material.opacity = Math.sin(Math.min(1, s.life) * Math.PI) * 0.95; this.wake(); }
  }

  /** Touch a screw with the neon tester, or put the tester away. */
  probe(terminal: string | null, live = false) {
    const b = terminal && this.bodies.get(deviceOf(terminal)); this.touching = b ? b.terminals[terminal].clone().add(b.root.position) : null; this.glowing = live && !!b;
    if (this.touching && !this.tester.root.visible) this.tester.root.position.copy(this.touching).add(new T.Vector3(0.05, -0.05, 0.12)); this.wake(1200);
  }

  // ---------- camera ----------
  private coversOpen = false;
  room() { this.focus = null; this.probe(null); this.updateCovers(); this.aim(); }
  zoom(id: string, open: boolean) { this.focus = id; this.coversOpen = open; this.updateCovers(); this.aim(); }
  get zoomed() { return this.focus; }
  private updateCovers() { for (const b of this.bodies.values()) b.openTo = this.focus === b.device.id && this.coversOpen ? 1 : 0; }
  private aim() {
    const { aspect, fov } = this.camera, half = Math.tan(T.MathUtils.degToRad(fov / 2));
    const fit = (w: number, h: number) => Math.max(w / 2 / half / aspect, h / 2 / half);
    const b = this.focus && this.bodies.get(this.focus);
    if (b) {
      const z = fit(b.frame[0], b.frame[1] * 1.9), p = b.root.position;
      this.to.look.set(p.x, p.y - b.frame[1] * 0.12, 0); this.to.pos.set(p.x, p.y + 0.02, z + 0.05);
    } else {
      const z = Math.min(fit(2.3, 2.75), 6.6);
      this.to.look.set(0, 1.45, 0); this.to.pos.set(0, 1.6, z + 0.1);
    }
    if (this.calm) { this.camera.position.copy(this.to.pos); this.look.copy(this.to.look); }
    this.wake(1500);
  }
  /** Screen position in CSS pixels. */
  private project(v: T.Vector3) {
    const p = v.clone().project(this.camera), { clientWidth: w, clientHeight: h } = this.host;
    return { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h };
  }
  devicePoint(id: string) {
    const b = this.bodies.get(id)!, v = b.root.position.clone(); v.z = 0.05; if (b.bulb) v.y -= 0.03; return this.project(v);
  }
  terminalPoint(t: string) { const b = this.bodies.get(deviceOf(t))!; return this.project(b.terminals[t].clone().add(b.root.position)); }
  get settled() { return this.camera.position.distanceTo(this.to.pos) < 0.015; }

  private resize() {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * this.sharp); this.renderer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.aim();
    this.camera.position.copy(this.to.pos); this.look.copy(this.to.look);
  }
  /** Slow phones draw fewer pixels instead of stuttering. */
  private sharp = 1; private slow = 0;
  private keepSmooth(dt: number) {
    if (dt > 0.5 || location.search === '?sharp') return;
    this.slow = Math.max(0, this.slow + (dt > 0.036 ? 1 : -0.5));
    if (this.slow > 12 && this.sharp > 0.4) { this.sharp *= 0.8; this.slow = 0; const { clientWidth: w, clientHeight: h } = this.host; this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * this.sharp); this.renderer.setSize(w, h); }
  }
  wake(ms = 400) { this.busyUntil = Math.max(this.busyUntil, performance.now() + ms); }

  private tick(now: number) {
    requestAnimationFrame((t) => this.tick(t));
    const real = this.last ? (now - this.last) / 1000 : 0, dt = Math.min(real, 0.1); this.last = now;
    this.onFrame(Math.min(real, 1)); // true time, so breakers trip on time on slow phones too
    if (!this.started) return;
    const flowing = this.runs.some((r) => r.dots.visible) || this.fanTo > 0 || this.turns > 0.01;
    if (!flowing && now > this.busyUntil) return; // save battery when nothing moves
    this.keepSmooth(real);
    const ease = 1 - Math.exp(-dt * 7);
    this.camera.position.lerp(this.to.pos, ease); this.look.lerp(this.to.look, ease); this.camera.lookAt(this.look);
    let glow = 0; const lamps = [0, 0];
    for (const b of this.bodies.values()) {
      b.open += (b.openTo - b.open) * (this.calm ? 1 : ease); b.swing(b.open);
      const cord = b.appliances?.getObjectByName('cord'); if (cord) cord.visible = b.open < 0.04; // nobody opens a socket with the plug in
      if (b.bulb) {
        const l = b.bulb, k = Math.min(l.now, 1.1) ** 3.4; // light output rises steeply with voltage
        l.shown += (k - l.shown) * Math.min(1, dt * 9); const s = l.shown; glow = Math.max(glow, s); // a filament takes a moment to heat and cool
        lamps[b.root.position.x < 0 ? 0 : 1] = s; l.light.intensity = s * LIGHTS.lamp1.color[0];
        l.glass.emissiveIntensity = s * 1.5; l.glass.opacity = 0.2 + s * 0.5; l.halo.opacity = Math.min(1, s * 0.85);
        const h = s ** 0.4; l.filament.color.setRGB(0.04 + h * 14, 0.036 + s * 8, 0.032 + s * 3.4);
      }
    }
    this.turns += (this.fanTo - this.turns) * (1 - Math.exp(-dt * (this.fanTo > this.turns ? 1.1 : 0.5)));
    this.fan.rotation.y -= dt * this.turns * (this.calm ? 1.2 : 19); (this.blur.material as T.MeshBasicMaterial).opacity = this.calm ? 0 : this.turns ** 2 * 0.2; // seen from below it turns anticlockwise
    this.levers += (this.leversTo - this.levers) * Math.min(1, ease * 2.5);
    for (const l of this.bodies.get('db')?.levers ?? []) { l.position.y = 0.045 + (this.levers - 0.5) * 0.02; l.rotation.x = (0.5 - this.levers) * 0.9; }
    // The work light is full while wiring and turned down once the house has light.
    const want = this.wiring ? 1 : this.focus ? 0.7 : 0.42 - glow * 0.34, bright = mix.value.w + (want - mix.value.w) * ease;
    mix.value.set(1, lamps[0], lamps[1], bright); this.work.intensity = Math.max(...LIGHTS.work.color) * bright;
    const b0 = this.focus && this.bodies.get(this.focus), cone = b0 ? 0.12 : 0.42;
    if (this.work.angle !== cone) { this.work.angle = cone; this.work.target.position.set(b0 ? b0.root.position.x : 0, b0 ? b0.root.position.y : 1.5, 0); }
    if (this.views) this.scene.environment = glow > 0.35 ? this.views.lit : this.views.dark;
    this.renderer.toneMappingExposure += ((this.wiring ? 1.9 : 1.9 + (1 - bright) * 0.5) - this.renderer.toneMappingExposure) * ease;
    this.handwork(dt, ease);
    const tr = this.tester.root; tr.visible = !!this.touching;
    if (this.touching) { tr.position.lerp(this.touching, this.calm ? 1 : ease); const lit = this.glowing && tr.position.distanceTo(this.touching) < 0.004 ? 1 : 0; this.tester.neon.emissiveIntensity = lit * 5; this.tester.light.intensity = lit * 0.004; }
    this.flash.intensity *= Math.exp(-dt * 9);
    const m = new T.Matrix4();
    for (const r of this.runs) {
      if (!r.dots.visible) continue;
      const n = r.dots.count, speed = 0.1 + 0.14 * Math.log10(1 + Math.abs(r.amps) * 20);
      if (!this.calm) r.offset = (r.offset + Math.sign(r.amps) * speed * dt / r.length + 1) % 1;
      for (let i = 0; i < n; i++) { const p = r.curve.getPointAt((i / n + r.offset) % 1); p.z += 0.005; r.dots.setMatrixAt(i, m.setPosition(p)); }
      r.dots.instanceMatrix.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
