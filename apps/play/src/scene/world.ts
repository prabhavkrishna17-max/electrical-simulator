import * as T from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TRUNK_Y } from '../game/routing';
import { deviceOf, type ApplianceId, type Colour, type Device, type Wire } from '../game/types';
import { calendarTexture, floorTexture, wallTexture, woodTexture } from './textures';

const M = 1 / 1000;
const TRUNK = TRUNK_Y * M;
const WIRE_R = 0.0055;
const INSULATION: Record<Colour, number> = { red: 0xc8161d, black: 0x17171a, green: 0x118a3e };
const std = (color: number, roughness = 0.6, metalness = 0, extra: T.MeshStandardMaterialParameters = {}) =>
  new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });

const MAT = {
  plastic: std(0xf3efe4, 0.35), plasticDark: std(0x2b2d30, 0.4), inside: std(0xb9b5aa, 0.8),
  brass: std(0xd9a441, 0.25, 1), steel: std(0xc9ccd0, 0.3, 0.9), paintedSteel: std(0xd4d6d2, 0.45, 0.2),
  hole: std(0x111111, 0.9), red: std(0xc0261f, 0.4), blue: std(0x2459a8, 0.4),
};
function mesh(g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0, shadow = true): T.Mesh {
  const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = shadow; return o;
}
const box = (w: number, h: number, d: number, m: T.Material, x = 0, y = 0, z = 0, r = 0) =>
  mesh(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new T.BoxGeometry(w, h, d), m, x, y, z);
const cyl = (r: number, h: number, m: T.Material, x = 0, y = 0, z = 0, r2 = r) => {
  const c = mesh(new T.CylinderGeometry(r2, r, h, 28), m, x, y, z); c.rotation.x = Math.PI / 2; return c;
};

interface Body {
  device: Device;
  root: T.Group; cover: T.Group; open: number; openTo: number; swing: (k: number) => void;
  /** Terminal positions inside the box, relative to the root. */
  terminals: Record<string, T.Vector3>;
  top: number;
  /** Width and height to frame when zoomed. */
  frame: [number, number];
  rockers: Record<string, T.Object3D>;
  bulb?: { glass: T.MeshStandardMaterial; filament: T.MeshBasicMaterial; light: T.PointLight; now: number };
  levers?: T.Object3D[];
  appliances?: T.Group;
}

function screw(x: number, y: number, z: number): T.Group {
  const g = new T.Group();
  g.add(box(0.017, 0.02, 0.014, MAT.brass, 0, 0, 0, 0.002), cyl(0.0058, 0.006, MAT.steel, 0, 0, 0.009));
  g.add(box(0.009, 0.0014, 0.001, MAT.hole, 0, 0, 0.0125));
  g.position.set(x, y, z); return g;
}

function buildBody(d: Device): Body {
  const root = new T.Group(), cover = new T.Group();
  root.position.set(d.x * M, d.y * M, 0);
  const b: Body = { device: d, root, cover, open: 0, openTo: 0, swing: () => {}, terminals: {}, top: 0.05, frame: [0.2, 0.2], rockers: {} };
  const term = (id: string, x: number, y: number, z = 0.02) => {
    root.add(screw(x, y, z)); b.terminals[`${d.id}.${id}`] = new T.Vector3(x, y, z + 0.012);
  };
  const tray = (w: number, h: number, depth: number, m: T.Material) => {
    root.add(box(w, h, 0.006, MAT.inside, 0, 0, 0.003));
    for (const s of [-1, 1]) root.add(box(0.005, h, depth, m, s * w / 2, 0, depth / 2), box(w, 0.005, depth, m, 0, s * h / 2, depth / 2));
  };
  const hinge = (w: number, z: number) => {
    cover.position.set(-w / 2, 0, z); b.swing = (k) => { cover.rotation.y = -k * 2.05; };
  };

  if (d.type === 'db') {
    const w = 0.32, h = 0.26; b.top = h / 2; b.frame = [0.42, 0.36];
    tray(w, h, 0.07, MAT.paintedSteel);
    root.add(box(0.26, 0.008, 0.008, MAT.steel, 0, 0.045, 0.012));
    b.levers = [];
    const module = (x: number, width: number, stripe: T.Material) => {
      root.add(box(width, 0.082, 0.045, MAT.plastic, x, 0.045, 0.035, 0.003), box(width * 0.9, 0.006, 0.001, stripe, x, 0.07, 0.058));
      const lever = new T.Group(); lever.position.set(x, 0.045, 0.058);
      lever.add(box(width * 0.62, 0.012, 0.016, MAT.plasticDark, 0, 0, 0.008, 0.002)); root.add(lever); b.levers!.push(lever);
    };
    module(-0.055, 0.05, MAT.blue); module(0.03, 0.026, MAT.red);
    root.add(cyl(0.004, 0.003, MAT.blue, -0.075, 0.018, 0.059));
    for (const [id, x] of [['L', -0.09], ['N', 0], ['E', 0.09]] as const) {
      root.add(box(0.06, 0.012, 0.01, MAT.brass, x, -0.065, 0.014)); term(id, x, -0.065, 0.024);
    }
    hinge(w, 0.074);
    cover.add(box(w, h, 0.005, MAT.paintedSteel, w / 2, 0, 0, 0.002));
    cover.add(box(0.15, 0.05, 0.002, std(0x35434d, 0.15, 0.1), w / 2 - 0.015, 0.045, 0.0035));
    cover.add(cyl(0.007, 0.006, MAT.steel, w - 0.02, 0, 0.005));
  }
  if (d.type === 'board') {
    const n = d.ways.length, w = n * 0.08 + 0.03, h = 0.14; b.top = h / 2; b.frame = [w + 0.1, 0.22];
    tray(w, h, 0.04, MAT.paintedSteel);
    hinge(w, 0.044);
    cover.add(box(w + 0.012, h + 0.012, 0.007, MAT.plastic, w / 2, 0, 0, 0.003));
    d.ways.forEach((way, i) => {
      const x = (i - (n - 1) / 2) * 0.08;
      root.add(box(0.03, 0.05, 0.02, MAT.plastic, x, 0, 0.012, 0.002));
      term(way + 'o', x, 0.04); term(way + 'i', x, -0.04);
      cover.add(box(0.036, 0.062, 0.004, MAT.inside, w / 2 + x, 0, 0.004));
      const r = new T.Group(); r.position.set(w / 2 + x, 0, 0.007);
      r.add(box(0.03, 0.054, 0.01, std(0xfffdf6, 0.25), 0, 0, 0, 0.003), box(0.003, 0.01, 0.0006, MAT.red, 0, 0.016, 0.0053));
      b.rockers[way] = r; cover.add(r);
    });
  }
  if (d.type === 'lamp') {
    b.top = 0.05; b.frame = [0.17, 0.2];
    root.add(cyl(0.055, 0.012, std(0x7a4a26, 0.5), 0, 0, 0.006));
    term('a', -0.024, 0, 0.016); term('b', 0.024, 0, 0.016);
    const glass = std(0xffffff, 0.08, 0, { transparent: true, opacity: 0.45, emissive: 0xffb24d, emissiveIntensity: 0 });
    const filament = new T.MeshBasicMaterial({ color: 0x4a3a2c });
    const lampBody = new T.Group();
    lampBody.add(cyl(0.05, 0.02, MAT.plasticDark, 0, 0, 0.022));
    const arm = new T.Group(); arm.position.z = 0.03; arm.rotation.x = 1; arm.scale.setScalar(1.45); // slightly large, to be seen on a phone
    const neck = cyl(0.021, 0.05, MAT.plasticDark, 0, 0, 0.022), cap = cyl(0.0135, 0.02, MAT.brass, 0, 0, 0.055);
    const profile = [[0.0135, 0], [0.015, 0.012], [0.024, 0.035], [0.031, 0.058], [0.03, 0.075], [0.02, 0.091], [0, 0.097]].map(([x, y]) => new T.Vector2(x, y));
    const bulb = mesh(new T.LatheGeometry(new T.SplineCurve(profile).getPoints(24), 32), glass, 0, 0, 0.062, false); bulb.rotation.x = Math.PI / 2;
    const coil = mesh(new T.TorusGeometry(0.009, 0.0011, 6, 20, Math.PI), filament, 0, 0, 0.115, false);
    arm.add(neck, cap, bulb, coil); lampBody.add(arm); cover.add(lampBody);
    b.swing = (k) => { cover.position.set(0, -k * 0.105, k * 0.05); cover.rotation.x = k * 0.35; };
    const light = new T.PointLight(0xffc078, 0, 9, 1.6); light.position.set(0, -0.12, 0.42);
    root.add(light); b.bulb = { glass, filament, light, now: 0 };
  }
  if (d.type === 'socket') {
    const w = 0.11, h = 0.12; b.top = h / 2; b.frame = [0.19, 0.2];
    tray(w, h, 0.04, MAT.paintedSteel);
    term('E', 0, 0.034); term('N', -0.03, -0.026); term('L', 0.03, -0.026);
    hinge(w, 0.044);
    cover.add(box(w + 0.012, h + 0.012, 0.007, MAT.plastic, w / 2, 0, 0, 0.003));
    cover.add(cyl(0.032, 0.004, std(0xfffdf6, 0.3), w / 2, 0, 0.0045));
    for (const [x, y, r] of [[0, 0.016, 0.005], [-0.012, -0.01, 0.0035], [0.012, -0.01, 0.0035]]) cover.add(cyl(r, 0.002, MAT.hole, w / 2 + x, y, 0.0072));
    b.appliances = new T.Group(); root.add(b.appliances);
  }
  root.add(cover);
  return b;
}

function buildAppliance(id: ApplianceId, tableTop: number): T.Group {
  const g = new T.Group();
  const lead = new T.CatmullRomCurve3([[0, 0, 0.075], [0.03, -0.05, 0.12], [0.06, tableTop + 0.02, 0.12], [0.02, tableTop + 0.06, 0.2]].map((p) => new T.Vector3(...p)));
  g.add(cyl(0.024, 0.03, MAT.plasticDark, 0, 0, 0.066), mesh(new T.TubeGeometry(lead, 30, 0.004, 8), MAT.plasticDark));
  const a = new T.Group(); a.position.set(0, tableTop, 0.26); g.add(a);
  if (id === 'iron') {
    const s = new T.Shape(); s.moveTo(-0.045, -0.09); s.lineTo(0.045, -0.09); s.quadraticCurveTo(0.055, 0.03, 0, 0.12); s.quadraticCurveTo(-0.055, 0.03, -0.045, -0.09);
    const sole = mesh(new T.ExtrudeGeometry(s, { depth: 0.012, bevelSize: 0.003, bevelThickness: 0.003, steps: 1 }), MAT.steel, 0, 0.015, 0); sole.rotation.x = -Math.PI / 2;
    const top = mesh(new T.ExtrudeGeometry(s, { depth: 0.03, bevelSize: 0.002, bevelThickness: 0.01 }), MAT.blue, 0, 0.03, 0); top.rotation.x = -Math.PI / 2; top.scale.set(0.85, 0.85, 1);
    a.add(sole, top, box(0.022, 0.018, 0.13, MAT.plasticDark, 0, 0.11, 0.01, 0.006), box(0.02, 0.05, 0.02, MAT.plasticDark, 0, 0.085, 0.06), box(0.02, 0.05, 0.02, MAT.plasticDark, 0, 0.085, -0.045));
    a.rotation.y = -0.7;
  } else {
    const p = [[0, 0], [0.07, 0], [0.074, 0.02], [0.066, 0.11], [0.05, 0.15], [0.016, 0.165], [0, 0.166]].map(([x, y]) => new T.Vector2(x, y));
    const metal = id === 'badKettle' ? std(0xa08d78, 0.5, 0.85) : MAT.steel;
    a.add(mesh(new T.LatheGeometry(p, 36), metal, 0, 0.012), box(0.15, 0.014, 0.15, MAT.plasticDark, 0, 0.007, 0, 0.005));
    const handle = mesh(new T.TorusGeometry(0.05, 0.008, 10, 24, Math.PI), MAT.plasticDark, 0.062, 0.1); handle.rotation.z = -Math.PI / 2; a.add(handle);
    const knob = mesh(new T.SphereGeometry(0.012, 16, 12), MAT.plasticDark, 0, 0.187); a.add(knob);
  }
  return g;
}

interface Run { wire: Wire; curve: T.CatmullRomCurve3; tube: T.Mesh; length: number; dots: T.InstancedMesh; offset: number; amps: number }

/** The room, the parts and the wires. Knows nothing about rules or scoring. */
export class World {
  private renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(42, 1, 0.05, 30);
  private bodies = new Map<string, Body>();
  private runs: Run[] = [];
  private stage = new T.Group();
  private chase = new T.Group();
  private chaseMat = std(0x8e887d, 1);
  private look = new T.Vector3(0, 1.5, 0);
  private to = { pos: new T.Vector3(0, 1.5, 5), look: new T.Vector3(0, 1.5, 0) };
  private torch: T.SpotLight;
  private ambient: T.HemisphereLight;
  private flash = new T.PointLight(0xbfe0ff, 0, 4, 1.5);
  private last = 0; private busyUntil = 0; private focus: string | null = null; private torchOn = true;
  private levers = 0; private leversTo = 0;
  onFrame: (dt: number) => void = () => {};
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(private host: HTMLElement) {
    this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    host.append(this.renderer.domElement);
    const pm = new T.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.18;
    this.scene.background = new T.Color(0x0b1220);
    this.ambient = new T.HemisphereLight(0x9db7e8, 0x3a2c22, 0.5);
    this.torch = new T.SpotLight(0xfff0d8, 30, 12, 0.7, 0.7, 1.4);
    this.torch.castShadow = true; this.torch.shadow.mapSize.set(1024, 1024); this.torch.shadow.bias = -0.0006; this.torch.shadow.normalBias = 0.004;
    this.scene.add(this.ambient, this.torch, this.torch.target, this.flash, this.stage, this.chase);
    this.buildRoom();
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    requestAnimationFrame((t) => this.tick(t));
  }

  private buildRoom() {
    const W = 3.6, H = 3, D = 6, room = new T.Group();
    const wall = wallTexture(), floor = floorTexture(); floor.repeat.set(3, 5);
    const wallMat = new T.MeshStandardMaterial({ map: wall, roughness: 0.93, bumpMap: wall, bumpScale: 0.4 });
    const plane = (w: number, h: number, m: T.Material) => { const p = new T.Mesh(new T.PlaneGeometry(w, h), m); p.receiveShadow = true; room.add(p); return p; };
    plane(W, H, wallMat).position.set(0, H / 2, 0);
    for (const s of [-1, 1]) { const p = plane(D, H, wallMat); p.position.set(s * W / 2, H / 2, D / 2); p.rotation.y = -s * Math.PI / 2; }
    const f = plane(W, D, new T.MeshStandardMaterial({ map: floor, roughness: 0.35 })); f.rotation.x = -Math.PI / 2; f.position.z = D / 2;
    const c = plane(W, D, std(0xe6e0d0, 1)); c.rotation.x = Math.PI / 2; c.position.set(0, H, D / 2);
    room.add(box(W, 0.1, 0.012, std(0x5a2a1c, 0.5), 0, 0.05, 0.006));
    const wood = new T.MeshStandardMaterial({ map: woodTexture(), roughness: 0.5 });
    // Table under the sockets
    const table = new T.Group(); table.position.set(0.62, 0, 0.3);
    table.add(box(0.95, 0.035, 0.46, wood, 0, 0.72, 0, 0.006));
    for (const x of [-0.42, 0.42]) for (const z of [-0.18, 0.18]) table.add(box(0.045, 0.7, 0.045, wood, x, 0.35, z));
    // Bed on the left
    const bed = new T.Group(); bed.position.set(-1.05, 0, 1.15);
    bed.add(box(1.1, 0.28, 1.9, wood, 0, 0.2, 0, 0.01), box(1.04, 0.14, 1.84, std(0xb5563f, 0.95), 0, 0.4, 0, 0.05), box(1.1, 0.62, 0.05, wood, 0, 0.42, -0.95, 0.01));
    bed.add(box(0.62, 0.11, 0.34, std(0xf0e6d2, 0.95), 0, 0.51, -0.68, 0.05), box(1.06, 0.03, 0.7, std(0x2f5e8f, 0.95), 0, 0.475, 0.5, 0.012));
    // Window with grille on the right wall
    const win = new T.Group(); win.position.set(W / 2 - 0.01, 1.6, 1.3); win.rotation.y = -Math.PI / 2;
    const sky = new T.Mesh(new T.PlaneGeometry(0.9, 1.05), new T.MeshBasicMaterial({ color: 0x2c4a86 })); win.add(sky);
    for (const s of [-1, 1]) win.add(box(0.06, 1.17, 0.05, wood, s * 0.48, 0, 0.02), box(1.02, 0.06, 0.05, wood, 0, s * 0.555, 0.02));
    for (let i = -4; i <= 4; i++) win.add(mesh(new T.CylinderGeometry(0.006, 0.006, 1.05, 8), MAT.plasticDark, i * 0.1, 0, 0.03));
    const cal = new T.Mesh(new T.PlaneGeometry(0.24, 0.36), new T.MeshStandardMaterial({ map: calendarTexture(), roughness: 0.9 })); cal.position.set(0.61, 1.62, 0.004);
    const moon = new T.PointLight(0x5f8be0, 1.6, 6, 1.4); moon.position.set(1.5, 1.8, 1.3);
    room.add(table, bed, win, cal, moon);
    this.scene.add(room);
  }

  load(devices: Device[]) {
    this.stage.clear(); this.bodies.clear(); this.setWires([]);
    for (const d of devices) { const b = buildBody(d); this.bodies.set(d.id, b); this.stage.add(b.root); }
    this.levers = this.leversTo = 0; this.torchOn = true; this.room();
  }

  // ---------- wires ----------
  private path(w: Wire, lane: number): T.Vector3[] {
    const [A, B] = [w.a, w.b].map((t) => this.bodies.get(deviceOf(t))!);
    const at = (b: Body, t: string) => b.terminals[t].clone().add(b.root.position);
    const pa = at(A, w.a), pb = at(B, w.b), off = ((lane % 7) - 3) * 0.0125;
    if (A === B) { const mid = pa.clone().lerp(pb, 0.5); mid.z += 0.006; mid.y -= 0.012; return [pa, mid, pb]; }
    const pts = [pa, new T.Vector3(A.root.position.x + off, A.root.position.y + A.top - 0.012, 0.03), new T.Vector3(A.root.position.x + off, A.root.position.y + A.top + 0.04, 0.009),
      new T.Vector3(A.root.position.x + off, TRUNK + off, 0.009), new T.Vector3(B.root.position.x + off, TRUNK + off, 0.009),
      new T.Vector3(B.root.position.x + off, B.root.position.y + B.top + 0.04, 0.009), new T.Vector3(B.root.position.x + off, B.root.position.y + B.top - 0.012, 0.03), pb];
    // Round the corners the way a wire bends.
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i], a = pts[i - 1], c = pts[i + 1], r = Math.min(0.035, a.distanceTo(p) / 2.2, c.distanceTo(p) / 2.2);
      const s = p.clone().add(a.clone().sub(p).setLength(r)), e = p.clone().add(c.clone().sub(p).setLength(r));
      for (let k = 0; k <= 4; k++) out.push(new T.QuadraticBezierCurve3(s, p, e).getPoint(k / 4));
    }
    out.push(pts[pts.length - 1]);
    return out.filter((p, i) => !i || p.distanceTo(out[i - 1]) > 1e-4);
  }
  setWires(wires: Wire[]) {
    for (const r of this.runs) { this.scene.remove(r.tube, r.dots); r.tube.geometry.dispose(); (r.tube.material as T.Material).dispose(); r.dots.dispose(); }
    this.chase.clear();
    this.runs = wires.map((wire, i) => {
      const curve = new T.CatmullRomCurve3(this.path(wire, i), false, 'centripetal'), length = curve.getLength();
      const tube = mesh(new T.TubeGeometry(curve, Math.ceil(length * 60) + 20, WIRE_R, 8), std(INSULATION[wire.colour], 0.38));
      const dots = new T.InstancedMesh(new T.SphereGeometry(0.0095, 8, 6), new T.MeshBasicMaterial({ color: 0xffe27a, toneMapped: false }), Math.max(3, Math.round(length / 0.13)));
      dots.visible = false; dots.frustumCulled = false; this.scene.add(tube, dots);
      this.cutChase(wire);
      return { wire, curve, tube, length, dots, offset: 0, amps: 0 };
    });
    this.wake();
  }
  /** Open channel in the plaster, as seen before the wall is finished. */
  private cutChase(w: Wire) {
    const [a, b] = [w.a, w.b].map((t) => this.bodies.get(deviceOf(t))!); if (a === b) return;
    const strip = (x: number, y: number, sx: number, sy: number) => { const p = new T.Mesh(new T.PlaneGeometry(sx, sy), this.chaseMat); p.position.set(x, y, 0.0025); p.receiveShadow = true; this.chase.add(p); };
    const [xa, xb] = [a.root.position.x, b.root.position.x], G = 0.11;
    for (const d of [a, b]) strip(d.root.position.x, (d.root.position.y + TRUNK) / 2, G, TRUNK - d.root.position.y);
    strip((xa + xb) / 2, TRUNK, Math.abs(xa - xb) + G, G);
  }
  setCurrents(amps: Record<string, number>) {
    for (const r of this.runs) { r.amps = amps[`w${r.wire.id}`] ?? 0; r.dots.visible = Math.abs(r.amps) > 0.005; }
    this.wake();
  }

  // ---------- state ----------
  setPower(on: boolean) { this.leversTo = on ? 1 : 0; this.torchOn = !on; this.updateCovers(); this.wake(900); }
  setSwitches(s: Record<string, boolean>) { for (const b of this.bodies.values()) for (const w in b.rockers) b.rockers[w].rotation.x = s[w] ? 0.17 : -0.17; this.wake(); }
  setLamp(id: string, share: number) { const l = this.bodies.get(id)?.bulb; if (l) { l.now = share; this.wake(); } }
  setAppliance(id: string, a: ApplianceId | null) {
    const b = this.bodies.get(id); if (!b?.appliances) return;
    b.appliances.clear(); if (a) b.appliances.add(buildAppliance(a, 0.738 - b.root.position.y)); this.wake();
  }
  spark(id?: string) { const p = this.bodies.get(id ?? 'db')!.root.position; this.flash.position.set(p.x, p.y, 0.25); this.flash.intensity = this.calm ? 0 : 14; this.wake(700); }

  // ---------- camera ----------
  private coversOpen = false;
  room() { this.focus = null; this.updateCovers(); this.aim(); }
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
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); this.renderer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.aim();
    this.camera.position.copy(this.to.pos); this.look.copy(this.to.look);
  }
  wake(ms = 400) { this.busyUntil = Math.max(this.busyUntil, performance.now() + ms); }

  private tick(now: number) {
    requestAnimationFrame((t) => this.tick(t));
    const real = this.last ? (now - this.last) / 1000 : 0, dt = Math.min(real, 0.1); this.last = now;
    this.onFrame(Math.min(real, 1)); // true time, so breakers trip on time on slow phones too
    const flowing = this.runs.some((r) => r.dots.visible);
    if (!flowing && now > this.busyUntil) return; // save battery when nothing moves
    const ease = 1 - Math.exp(-dt * 7);
    this.camera.position.lerp(this.to.pos, ease); this.look.lerp(this.to.look, ease); this.camera.lookAt(this.look);
    let glow = 0;
    for (const b of this.bodies.values()) {
      b.open += (b.openTo - b.open) * (this.calm ? 1 : ease); b.swing(b.open);
      if (b.bulb) {
        const l = b.bulb, k = Math.min(l.now, 1.1) ** 3.4; glow = Math.max(glow, k); // light output rises steeply with voltage
        l.light.intensity += (k * 5.5 - l.light.intensity) * ease * 1.6;
        const s = Math.min(1, l.light.intensity / 5.5);
        l.glass.emissiveIntensity = s * 2.6; l.glass.opacity = 0.45 + s * 0.5;
        l.filament.color.setRGB(0.29 + s * 3, 0.22 + s * 1.9, 0.17 + s * 0.8);
      }
    }
    this.levers += (this.leversTo - this.levers) * Math.min(1, ease * 2.5);
    for (const l of this.bodies.get('db')?.levers ?? []) { l.position.y = 0.045 + (this.levers - 0.5) * 0.02; l.rotation.x = (0.5 - this.levers) * 0.9; }
    // The electrician's torch is bright while working and drops back when the house has light.
    this.torch.position.set(this.camera.position.x * 0.6 + 0.35, this.camera.position.y + 0.35, Math.max(this.camera.position.z * 0.8, 0.7));
    this.torch.target.position.copy(this.look);
    const want = (this.focus ? 3.2 : 30) * (this.torchOn || this.focus ? 1 : 0.42 - glow * 0.3);
    this.torch.intensity += (want - this.torch.intensity) * ease;
    this.ambient.intensity += ((this.torchOn ? 0.75 : 0.5) - this.ambient.intensity) * ease;
    this.flash.intensity *= Math.exp(-dt * 9);
    const m = new T.Matrix4();
    for (const r of this.runs) {
      if (!r.dots.visible) continue;
      const n = r.dots.count, speed = 0.1 + 0.14 * Math.log10(1 + Math.abs(r.amps) * 20);
      if (!this.calm) r.offset = (r.offset + Math.sign(r.amps) * speed * dt / r.length + 1) % 1;
      for (let i = 0; i < n; i++) { const p = r.curve.getPointAt((i / n + r.offset) % 1); p.z += 0.007; r.dots.setMatrixAt(i, m.setPosition(p)); }
      r.dots.instanceMatrix.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }
}
