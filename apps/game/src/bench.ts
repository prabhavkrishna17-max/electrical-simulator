import * as T from 'three';
import G from './bench.json';
import {
  advise,
  alive,
  FULL,
  isShort,
  joined,
  melt,
  nets,
  QUESTS,
  read,
  SLOTS,
  works,
  type Bench,
  type Kind,
  type Lab,
  type Post,
  type Quest,
  type Reading,
  type Slot,
  type Wire,
} from './labs';
import { bow, heights, lengths, type Block } from './lay';
import type { Card } from './layer';
import { route, toWay, type Rect, type Way } from './route';
import type { Finger, Host, Kit, Mark, Toy } from './toy';
import type { Words } from './words';
import { flowing, PVC, pvc, Rope } from './wires';

const N = 46,
  R = 0.1,
  SEAT = 0.385, // height of a wire under its nut
  KNOB = 0.25,
  HELD = 1.05,
  [BW, BH] = G.base,
  { clamp, lerp, smoothstep } = T.MathUtils,
  PLAIN = [0xe0a80c, 0x1450b4, 0xd8d5cc, 0x7a4a9a];
type XY = [number, number];
const slotAt = (s: Slot) => G.slots[s] as XY;
const spare = ['a', 'b', 'c', 'd'] as const;
/** Buttons spring back, so a short tap still closes them for a moment. */
const TAP = 1.2;

interface Lead {
  wire: Wire;
  way: Way;
  rope: Rope;
  glow: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  mat: T.MeshPhysicalMaterial;
  /** Height at each point, moving to where it belongs. */ z: Float64Array;
  pts: T.Vector3[];
  /** Where the points came from when the wire was let go, and how far they have moved. */ from: T.Vector3[] | null;
  age: number;
  /** Seconds until a wire that is too hot comes off. */ hot: number;
  plain: number;
}
const S = new Float64Array(N + 1),
  H = new Float64Array(N + 1);

/** The practice board: a battery, brass posts, and wires that the player draws. It reacts at once, because it is only six volts. */
export class BenchToy implements Toy {
  readonly room = 'lab';
  lit = 0;
  private bench: Bench;
  private reading: Reading;
  private leads: Lead[] = [];
  private step = 0;
  private over = false;
  private wait = 0;
  private drag: { id: number; from: Post; x: number; y: number; moved: boolean; rope: Rope; under?: Lead } | null = null;
  private cut: { id: number; lead: Lead; x: number; y: number } | null = null;
  private armed: Post | '' = '';
  private hover: Post | '' = '';
  /** Fingers on buttons, and buttons that a short tap keeps down. */
  private pressed = new Map<number, Slot>();
  private hold: Partial<Record<Slot, number>> = {};
  private mix: Partial<Record<Slot, number>> = {};
  private still = false;
  private run = 0;
  private colours = 0;
  private halos: T.Sprite[] = [];
  private pulleys = new Map<Slot, { card: Card; angle: number; speed: number }>();
  private pail: Card | null = null;
  private cord: Rope | null = null;
  private lift = 0;
  private wrongFor = 0;
  private turned = 0;
  private solids: T.Object3D[] = [];
  private said = '';
  readonly quest: Quest | null;

  constructor(
    private kit: Kit,
    private host: Host,
    readonly lab: Lab | null,
    private words: () => Words,
    /** On the own board: called when the circuit changes. */ private seen?: (b: Bench, r: Reading, turned: number) => void,
  ) {
    this.quest = lab ? QUESTS[lab]! : null;
    this.bench = { parts: { ...this.quest?.parts }, wires: [], acted: {} };
    this.reading = read(this.bench);
  }
  async load() {
    const { kit } = this;
    // the board, the battery with its cells, and the plate its posts stand on
    kit.hide(new T.BoxGeometry(6.16, 7.35, 0.02), 0, 3.325, -0.02);
    kit.shade(6.16, 7.35, 0, 3.325, 0.012);
    const [bx, by] = G.battery.at;
    kit.hide(new T.BoxGeometry(3.5, 0.86, 0.25), bx, G.battery.posts[0][1], 0.125);
    kit.shade(3.5, 0.86, bx, G.battery.posts[0][1], 0.256);
    kit.hide(new T.BoxGeometry(2.36, 2.06, 0.3), bx, by, 0.15);
    kit.hide(new T.BoxGeometry(2.26, 1.86, 0.78), bx, by, 0.39);
    for (const p of ['+', '-'] as Post[]) this.knob(p);
    for (let i = 0; i < 2; i++) {
      const s = kit.haze(0xffe2a8, 1.5);
      s.position.z = 0.8;
      this.halos.push(s);
    }
    if (this.lab === 'winch') {
      const k = this.size(0.1, 3.4);
      this.pail = await kit.card('bucket', undefined, 22);
      this.pail.scale(k);
      this.cord = new Rope(new T.MeshStandardMaterial({ color: 0xcdb98c, roughness: 0.9 }), 8, 8);
      kit.group.add(this.cord.mesh);
    }
    for (const s of SLOTS) if (this.bench.parts[s]) await this.stand(s);
    this.paint(0);
  }
  /** The loose things were photographed at the middle of the board; further up they look a little smaller. */
  private size(x: number, y: number, z = 0.12) {
    const wide = (a: number, b: number, c: number) => this.kit.onPhoto(a + 0.5, b, c).x - this.kit.onPhoto(a - 0.5, b, c).x;
    return wide(x, y, z) / wide(0, 3, z);
  }
  private knob(p: Post) {
    const [x, y] = this.at(p),
      m = this.kit.hide(new T.CylinderGeometry(KNOB, KNOB, 0.3, 24), x, y, 0.6);
    m.rotation.x = Math.PI / 2;
    return m;
  }
  /** What a part hides, and the wheel of a motor. */
  private async stand(s: Slot) {
    const { kit } = this,
      [x, y] = slotAt(s),
      k = this.bench.parts[s]!,
      put = (g: T.BufferGeometry, dx: number, dy: number, z: number) => {
        const m = kit.hide(g, x + dx, y + dy, z);
        m.userData.slot = s;
        this.solids.push(m);
        return m;
      };
    put(new T.BoxGeometry(BW, BH, 0.25), 0, 0, 0.125);
    if (!spare.includes(s as 'a') || !this.shaded.has(s)) kit.shade(BW, BH, x, y, 0.256);
    this.shaded.add(s);
    for (const i of [0, 1] as const) {
      const m = this.knob(`${s}${i}`);
      m.userData.slot = s;
      this.solids.push(m);
    }
    const round = (r: number, h: number, dx: number, dy: number, z = 0.25) => {
      put(new T.CylinderGeometry(r, r, h, 40), dx, dy, z + h / 2).rotation.x = Math.PI / 2;
    };
    if (k === 'bulb') put(new T.BoxGeometry(0.74, 0.5, 0.62), 0, -0.3, 0.55);
    if (k === 'button') round(0.72, 0.2, 0, 0.1);
    if (k === 'bell') round(0.6, 0.45, -0.3, 0.14, 0.4);
    if (k === 'motor') round(0.6, 0.62, 0, 0.14);
    if (k === 'fuse') put(new T.BoxGeometry(1.5, 0.4, 0.5), 0, 0.16, 0.5);
    if (k === 'led') round(0.5, 0.2, 0, 0.24);
    if (k === 'motor') {
      const card = await kit.card('pulley', undefined, 23),
        z = 1.05,
        q = kit.onPhoto(x, y + 0.14, z);
      if (this.bench.parts[s] !== 'motor') return kit.group.remove(card.mesh);
      card
        .scale(this.size(x, y + 0.14, z))
        .at(q.x, q.y)
        .disc((kit.onPhoto(0.655, 3, z).x - kit.onPhoto(0, 3, z).x) * this.size(x, y + 0.14, z));
      this.pulleys.set(s, { card, angle: 0, speed: 0 });
    }
  }
  private shaded = new Set<Slot>();

  // ---------- places on the board ----------
  private at(p: Post): XY {
    if (p === '-' || p === '+') return G.battery.posts[+(p === '+')] as XY;
    const [x, y] = slotAt(p[0] as Slot),
      [dx, dy] = G.posts[Number(p[1])];
    return [x + dx, y + dy];
  }
  private posts(): Post[] {
    return ['-', '+', ...SLOTS.filter((s) => this.bench.parts[s]).flatMap((s) => [`${s}0`, `${s}1`] as Post[])];
  }
  private ground(skip: Post[]) {
    const [bx, by] = G.battery.at,
      walls: Rect[] = [{ x0: bx - 1.18, x1: bx + 1.18, y0: by - 1.03, y1: by + 1.03 }],
      slow: Rect[] = [];
    for (const s of SLOTS)
      if (this.bench.parts[s]) {
        const [x, y] = slotAt(s);
        walls.push(
          { x0: x - 1.08, x1: x + 1.08, y0: y - 0.16, y1: y + 0.98 },
          { x0: x - 0.56, x1: x + 0.56, y0: y - 0.62, y1: y - 0.1 },
        );
        slow.push({ x0: x - BW / 2, x1: x + BW / 2, y0: y - BH / 2, y1: y + BH / 2 });
      }
    for (const x of [-1.4, 1.4]) slow.push({ x0: x - 0.3, x1: x + 0.3, y0: 0.75, y1: 1.3 });
    return {
      walls,
      slow,
      knobs: this.posts()
        .filter((p) => !skip.includes(p))
        .map((p): [number, number, number] => [...this.at(p), KNOB]),
      wires: this.leads.map((l) => l.way),
    };
  }
  private blocks(): Block[] {
    const box = (x: number, y: number, w: number, h: number, top: number): Block => ({
      x0: x - w / 2,
      x1: x + w / 2,
      y0: y - h / 2,
      y1: y + h / 2,
      top,
    });
    return [
      box(0, G.battery.posts[0][1], 3.5, 0.86, 0.25),
      ...SLOTS.filter((s) => this.bench.parts[s]).flatMap((s) => {
        const [x, y] = slotAt(s);
        return [box(x, y, BW, BH, 0.25), box(x - 0.62, y - 0.46, 0.5, 0.12, 0.38), box(x + 0.62, y - 0.46, 0.5, 0.12, 0.38)];
      }),
    ];
  }

  // ---------- wires ----------
  private lead(wire: Wire, from: T.Vector3[] | null) {
    const way = route(this.at(wire[0]), this.at(wire[1]), this.ground([...wire]), N),
      mat = pvc(PLAIN[0]),
      rope = new Rope(mat, N),
      glow = new T.Mesh(rope.mesh.geometry, flowing());
    glow.frustumCulled = false;
    glow.renderOrder = 4;
    glow.visible = false;
    this.kit.group.add(rope.mesh, glow);
    const l: Lead = {
      wire,
      way,
      rope,
      glow,
      mat,
      z: new Float64Array(N + 1).fill(from ? 0.8 : -1),
      pts: way.map(([x, y]) => new T.Vector3(x, y, 0)),
      from,
      age: 0,
      hot: 0,
      plain: PLAIN[this.colours++ % PLAIN.length],
    };
    this.leads.push(l);
    return l;
  }
  private drop(l: Lead) {
    this.leads = this.leads.filter((x) => x !== l);
    this.kit.group.remove(l.rope.mesh, l.glow);
    l.rope.mesh.geometry.dispose();
    l.mat.dispose();
    this.changed();
  }
  private connect(a: Post, b: Post, from: T.Vector3[] | null) {
    const same = this.leads.find(({ wire: [x, y] }) => (x === a && y === b) || (x === b && y === a));
    if (a === b || same || this.leads.length >= 14) {
      this.host.play('drop');
      return;
    }
    this.host.play('snap');
    const l = this.lead([a, b], from);
    this.changed();
    // a wire across the battery gets hot at once and comes off again; a fuse in the way melts first
    if (isShort(this.reading)) {
      l.hot = 0.7;
      const [x, y] = this.at(b);
      this.kit.sparks.spray(new T.Vector3(x, y, 0.7), this.kit.calm ? 8 : 40, { speed: 5, life: 0.5, size: 0.8 });
      this.kit.blast(x, y, 0.7, 0.5);
      this.kit.shake(0.2);
      this.host.play('spark');
      this.host.slip();
    }
  }
  /** The circuit is different now: read it, melt what must melt, and see whether a step is done. */
  private changed() {
    this.bench.wires = this.leads.map((l) => l.wire);
    for (let k = 0; k < 4; k++) {
      const gone = melt(this.bench);
      for (const s of gone) {
        this.bench.acted[s] = true;
        const [x, y] = slotAt(s);
        this.kit.blast(x, y + 0.16, 0.9, 0.6);
        this.kit.sparks.spray(new T.Vector3(x, y + 0.16, 0.8), this.kit.calm ? 6 : 26, { speed: 3.4, life: 0.5, size: 0.7 });
        this.kit.sparks.smoke(new T.Vector3(x, y + 0.2, 0.9), 5, { size: 0.9, life: 1.6, rise: 1, dark: 0.3, spread: 0.25 });
        this.host.play('pop');
      }
      if (!gone.length) break;
    }
    this.reading = read(this.bench);
    const net = nets(this.bench.wires);
    for (const l of this.leads) {
      const n = net(l.wire[0]),
        c = n === net('+') ? PVC.L : n === net('-') ? PVC.N : l.plain;
      l.mat.color.set(c);
    }
    this.still = false;
    this.check();
    this.host.refresh();
    if (this.seen && !this.leads.some((l) => l.hot)) {
      this.seen(this.bench, this.reading, this.turned);
      for (const s of SLOTS)
        if (this.bench.parts[s] === 'motor' && alive(this.reading, s)) this.turned = Math.sign(this.reading.share[s]!);
    }
  }
  private check() {
    const { quest } = this;
    if (!quest || this.over || this.leads.some((l) => l.hot)) return;
    const was = this.step;
    while (this.step < quest.steps.length && quest.steps[this.step].done(this.bench, this.reading, this.lift)) this.step++;
    if (this.step >= quest.steps.length) {
      this.over = true;
      this.wait = this.kit.calm ? 0.3 : 1.3;
      this.host.play('find');
      return;
    }
    if (this.step !== was) {
      this.host.play('find');
      this.said = '';
      this.host.step(this.step);
      return;
    }
    this.advice();
  }
  /** One line about the most common mistake of this experiment, once each time it appears. */
  private advice() {
    const { notes } = this.words(),
      on = (acted: Bench['acted'], s: Slot) => alive(read({ ...this.bench, acted: { ...this.bench.acted, ...acted } }), s) > 0;
    let say = '';
    if (this.lab === 'bell' && !this.step && on({ b: false }, 'a')) say = notes.always;
    if (this.lab === 'hands' && !this.step && (on({ c: true, d: false }, 'm') || on({ c: false, d: true }, 'm')))
      say = on({ c: true, d: true }, 'm') ? notes.single : '';
    if (say && say !== this.said) this.host.note(say);
    this.said = say;
  }

  // ---------- parts ----------
  private use(s: Slot, finger?: number) {
    const k = this.bench.parts[s],
      { acted } = this.bench;
    if (this.over && k !== 'button') return;
    if (k === 'button') {
      if (finger !== undefined) this.pressed.set(finger, s);
      if (!acted[s]) this.host.play('switch');
      acted[s] = true;
      this.hold[s] = TAP;
    } else if (k === 'switch') {
      acted[s] = !acted[s];
      this.host.play('switch');
    } else if (k === 'bulb') {
      acted[s] = !acted[s];
      this.host.play(acted[s] ? 'pick' : 'snap');
    } else if (k === 'fuse' && acted[s]) {
      acted[s] = false;
      this.host.play('snap');
    } else return;
    this.changed();
  }
  /** The own board: put a part on the next free place. */
  async add(k: Kind) {
    const s = spare.find((x) => !this.bench.parts[x]);
    if (!s) {
      this.host.play('wrong');
      this.host.note(this.words().notes.full);
      return;
    }
    this.host.play('snap');
    this.bench.parts[s] = k;
    this.bench.acted[s] = false;
    this.mix[s] = 0;
    await this.stand(s);
    // wires that lie across this place find a new way
    for (const l of this.leads) this.reroute(l);
    this.changed();
  }
  private reroute(l: Lead) {
    const others = this.leads;
    this.leads = others.filter((x) => x !== l);
    l.from = l.pts.map((p) => p.clone());
    l.age = 0;
    l.way = route(this.at(l.wire[0]), this.at(l.wire[1]), this.ground([...l.wire]), N);
    this.leads = others;
  }
  remove(s: Slot) {
    delete this.bench.parts[s];
    this.bench.acted[s] = false;
    for (const l of this.leads.filter((x) => x.wire.some((p) => p[0] === s))) this.drop(l);
    for (const m of this.solids.filter((x) => x.userData.slot === s)) m.removeFromParent();
    this.solids = this.solids.filter((x) => x.userData.slot !== s);
    const p = this.pulleys.get(s);
    if (p) this.kit.group.remove(p.card.mesh);
    this.pulleys.delete(s);
    this.host.play('pick');
    this.changed();
  }
  clear() {
    for (const l of [...this.leads]) this.drop(l);
    for (const s of spare) if (this.bench.parts[s]) this.remove(s);
  }
  get parts() {
    return this.bench.parts;
  }

  // ---------- fingers ----------
  private postAt(x: number, y: number, reach: number): Post | '' {
    let best: Post | '' = '',
      d = reach;
    for (const p of this.posts()) {
      const [a, b] = this.at(p),
        e = Math.hypot(a - x, b - y);
      if (e < d) [best, d] = [p, e];
    }
    return best;
  }
  private partAt(x: number, y: number): Slot | undefined {
    return SLOTS.find((s) => {
      if (!this.bench.parts[s]) return false;
      const [a, b] = slotAt(s);
      return Math.abs(x - a) < BW / 2 && y > b - BH / 2 && y < b + 1.1;
    });
  }
  down(f: Finger) {
    const p = this.kit.point(f.x, f.y, 0.5),
      post = this.postAt(p.x, p.y, 0.62);
    if (post && !this.drag && !this.over) {
      if (this.armed && this.armed !== post) {
        const from = this.armed;
        this.armed = '';
        this.connect(from, post, null);
        return true;
      }
      const rope = new Rope(pvc(this.colourFrom(post)), N);
      rope.mesh.visible = false;
      this.kit.group.add(rope.mesh);
      const [a, b] = this.at(post),
        // between two posts that stand close together, a tap means the short wire there and not a post
        under = Math.hypot(p.x - a, p.y - b) > 0.34 ? this.leadAt(p.x, p.y, 0.25) : undefined;
      this.drag = { id: f.id, from: post, x: p.x, y: p.y, moved: false, rope, under };
      this.host.play('pick');
      return true;
    }
    this.armed = '';
    const part = this.partAt(p.x, p.y),
      // a wire that runs over the foot of a part is still a wire, but on the part itself the part is meant
      lead = this.leadAt(p.x, p.y, part ? 0.17 : 0.34);
    if (lead && !this.over) {
      this.cut = { id: f.id, lead, x: f.x, y: f.y };
      return true;
    }
    if (part) {
      this.use(part, f.id);
      return true;
    }
    return false;
  }
  private leadAt(x: number, y: number, reach: number): Lead | undefined {
    return this.leads
      .map((l) => ({ l, d: toWay(x, y, l.way) }))
      .filter((q) => q.d < reach && !q.l.hot)
      .sort((a, b) => a.d - b.d)[0]?.l;
  }
  private colourFrom(p: Post) {
    return joined(this.bench.wires, p, '+')
      ? PVC.L
      : joined(this.bench.wires, p, '-')
        ? PVC.N
        : PLAIN[this.colours % PLAIN.length];
  }
  move(f: Finger) {
    const d = this.drag;
    if (!d || d.id !== f.id) return;
    const p = this.kit.point(f.x, f.y, 0.5);
    if (Math.hypot(p.x - d.x, p.y - d.y) > 0.25) d.moved = true;
    if (!d.moved) return;
    const to = this.postAt(p.x, p.y, 0.8);
    this.hover = to && to !== d.from ? to : '';
    [d.x, d.y] = [p.x, p.y];
    this.held(d.rope, d.from, this.hover ? this.at(this.hover) : [p.x, p.y], !!this.hover);
  }
  /** The wire in the hand: from its post up to the finger. */
  private held(rope: Rope, from: Post, [x, y]: XY, down: boolean) {
    const [a, b] = this.at(from),
      far = Math.hypot(x - a, y - b),
      sag = clamp(far * 0.16, 0.05, 0.6);
    rope.points.forEach((q, i) => {
      const u = i / N,
        up = Math.sin(u * Math.PI);
      q.set(lerp(a, x, u), lerp(b, y, u) - sag * up, lerp(SEAT, down ? SEAT + 0.12 : HELD, u) + up * 0.75);
    });
    rope.build(R);
    rope.mesh.visible = far > 0.3;
  }
  up(f: Finger, gone: boolean) {
    const s = this.pressed.get(f.id);
    if (s) {
      this.pressed.delete(f.id);
      return;
    }
    if (this.cut?.id === f.id) {
      const { lead, x, y } = this.cut;
      this.cut = null;
      if (!gone && Math.hypot(f.x - x, f.y - y) < 24 && this.leads.includes(lead)) {
        this.host.play('pick');
        this.drop(lead);
      }
      return;
    }
    const d = this.drag;
    if (!d || d.id !== f.id) return;
    this.drag = null;
    this.kit.group.remove(d.rope.mesh);
    const to = this.hover;
    this.hover = '';
    if (gone) return;
    if (!d.moved && d.under && this.leads.includes(d.under)) {
      this.host.play('pick');
      this.drop(d.under);
    } else if (!d.moved) this.armed = d.from;
    else if (to)
      this.connect(
        d.from,
        to,
        d.rope.points.map((p) => p.clone()),
      );
    else this.host.play('drop');
  }

  // ---------- every moment ----------
  private lay(dt: number) {
    const parts = this.blocks(),
      k = this.kit.calm ? 1 : Math.min(1, dt * 14);
    let moving = false;
    this.leads.forEach((l, n) => {
      l.way.forEach(([x, y], i) => l.pts[i].set(x, y, R + 0.03));
      if (l.from) {
        l.age += dt;
        const u = this.kit.calm ? 1 : smoothstep(l.age, 0, 0.26);
        l.pts.forEach((p, i) => {
          p.x = lerp(l.from![i].x, p.x, u);
          p.y = lerp(l.from![i].y, p.y, u);
        });
        if (u >= 1) l.from = null;
        moving = true;
      }
      lengths(l.pts, S);
      heights(
        l.pts,
        R,
        parts,
        this.leads.slice(0, n).map((o) => ({ pts: o.pts, r: R })),
        () => true,
        H,
      );
      const total = S[N];
      for (let i = 0; i <= N; i++) {
        const end = smoothstep(Math.min(S[i], total - S[i]), 0.18, 0.62),
          want = lerp(SEAT, bow(l.pts[i].z, i, S, H, N), end);
        if (l.z[i] < 0) l.z[i] = want;
        if (Math.abs(want - l.z[i]) > 0.002) moving = true;
        l.z[i] += (want - l.z[i]) * k;
        l.pts[i].z = l.z[i];
        l.rope.points[i].copy(l.pts[i]);
      }
      l.rope.build(R);
    });
    return moving;
  }
  tick(t: number, dt: number) {
    let busy = !!this.drag || !!this.armed || this.pressed.size > 0;
    if (!this.still) {
      this.still = !this.lay(dt);
      busy = true;
    }
    this.run += dt;
    this.leads.forEach((l, i) => {
      const u = l.glow.material.uniforms,
        amps = this.reading.amps[i] ?? 0,
        on = Math.abs(amps) > 0.004 && !l.hot;
      l.glow.visible = on;
      u.k.value = lerp(u.k.value, on ? (this.kit.calm ? 0.6 : 1) : 0, Math.min(1, dt * 8));
      u.at.value = this.kit.calm ? 0 : this.run * 3 * Math.sign(amps);
      if (on) busy = true;
      if (l.hot) {
        busy = true;
        l.hot -= dt;
        l.mat.emissive.set(0xff3a00);
        l.mat.emissiveIntensity = 1.6 * smoothstep(0.7 - l.hot, 0, 0.3);
        if (Math.random() < 0.5)
          this.kit.sparks.smoke(l.pts[Math.floor(Math.random() * N)], 1, {
            size: 0.8,
            life: 1.4,
            rise: 1.4,
            dark: 0.35,
            spread: 0.1,
          });
        if (l.hot <= 0) {
          this.drop(l);
          const { notes } = this.words();
          this.host.note(this.lab === 'fuse' && this.step === 1 ? notes.bypass : notes.short);
        }
      }
    });
    // buttons spring back
    for (const s of SLOTS)
      if (this.bench.parts[s] === 'button' && this.bench.acted[s]) {
        busy = true;
        this.hold[s] = (this.hold[s] ?? 0) - dt;
        if (this.hold[s]! <= 0 && ![...this.pressed.values()].includes(s) && !this.over) {
          this.bench.acted[s] = false;
          this.changed();
        }
      }
    if (this.paint(dt, t)) busy = true;
    if (this.winch(dt)) busy = true;
    this.mood(t, dt);
    if (this.wait > 0) {
      busy = true;
      this.wait -= dt;
      if (this.wait <= 0) this.host.done();
    }
    return busy;
  }
  /** Lamps, buttons and wheels as the circuit has them now. */
  private paint(dt: number, t = 0) {
    const { photo, calm } = this.kit;
    let busy = false,
      bell = 0,
      motor = 0;
    SLOTS.forEach((s, i) => {
      const k = this.bench.parts[s],
        share = Math.abs(this.reading.share[s] ?? 0),
        acted = !!this.bench.acted[s];
      if (!k) {
        photo.part(i, s, '');
        photo.shine(i, 0, 0, 0);
        return;
      }
      const lamp = k === 'bulb' || k === 'led',
        goal = lamp ? (acted ? 0 : Math.min(1, share ** 1.7 * 1.06)) : +acted,
        now = (this.mix[s] = calm || !dt ? goal : lerp(this.mix[s] ?? 0, goal, Math.min(1, dt * (lamp ? 14 : 30))));
      if (Math.abs(now - goal) > 0.004) busy = true;
      const [x, y] = slotAt(s);
      let shine = 0;
      if (k === 'bulb') {
        photo.part(i, s, acted ? 'bulb:out' : 'bulb:off', 'bulb:on', acted ? 0 : now);
        shine = now * 0.95;
      } else if (k === 'led') {
        photo.part(i, s, 'led:off', 'led:on', now);
        shine = now * 0.25;
      } else if (k === 'button') photo.part(i, s, 'button:up', 'button:down', now);
      else if (k === 'switch') photo.part(i, s, 'switch:open', 'switch:closed', now);
      else if (k === 'fuse') photo.part(i, s, 'fuse:ok', 'fuse:blown', now);
      else {
        const rings = k === 'bell' && share > 0.2;
        photo.part(i, s, `${k}:still`, undefined, 0, rings && !calm ? Math.sin(t * 190) * 0.0011 * share : 0);
        if (rings) {
          bell = Math.max(bell, share);
          busy = true;
        }
      }
      const q = this.kit.onPhoto(x, y + 0.5, 0.7);
      photo.shine(i, q.x, q.y, shine, 7);
      const p = this.pulleys.get(s);
      if (p) {
        const v = this.reading.share[s] ?? 0,
          // the winch stops when the bucket is all the way up or down
          held = this.lab === 'winch' && ((v > 0 && this.lift >= 1) || (v < 0 && this.lift <= 0));
        const want = Math.abs(v) > 0.2 && !held ? v : 0;
        p.speed = lerp(p.speed, want, Math.min(1, dt * 5));
        p.angle -= p.speed * dt * (this.lab === 'winch' ? 3 : 7);
        p.card.turn(calm ? 0 : p.angle);
        if (Math.abs(p.speed) > 0.01) busy = true;
        motor = Math.max(motor, Math.abs(p.speed));
      }
    });
    this.host.hum('bell', bell);
    this.host.hum('motor', motor > 0.05 ? motor : 0);
    return busy;
  }
  /** The bucket on the motor's wheel. */
  private winch(dt: number) {
    if (this.lab !== 'winch' || !this.pail || !this.cord) return false;
    const v = this.pulleys.get('m')?.speed ?? 0,
      was = this.lift;
    this.lift = clamp(this.lift + v * dt * (this.kit.calm ? 2 : 0.42), 0, 1);
    const [x, y] = slotAt('m'),
      side = x + 0.6,
      top = y + 0.14,
      low = lerp(2.55, 4.35, this.lift),
      swing = this.kit.calm ? 0 : Math.sin(this.run * 3.1) * 0.02 * (this.lift !== was ? 1 : 0.25);
    const q = this.kit.onPhoto(side + swing, low, 0.55);
    this.pail.at(q.x, q.y);
    this.cord.points.forEach((p, i) =>
      p.set(lerp(side, side + swing, i / 8), lerp(top, low + 0.66, i / 8), lerp(1.03, 0.58, i / 8)),
    );
    this.cord.build(0.028);
    if (this.lift !== was) this.check();
    // turning the wrong way with the bucket already on the ground
    const share = this.reading.share.m ?? 0;
    this.wrongFor = this.step === 0 && this.lift <= 0 && share < -0.2 ? this.wrongFor + dt : 0;
    if (this.wrongFor > 0.7 && this.said !== 'wrong') {
      this.said = 'wrong';
      this.host.note(this.words().notes.wrongway);
    }
    if (share >= 0 && !this.step) this.said = '';
    return this.lift !== was || this.wrongFor > 0;
  }
  /** Soft light on the post in the hand and on the one that would be joined. */
  private mood(t: number, dt: number) {
    const from = this.drag?.from ?? this.armed;
    [from, this.hover].forEach((p, i) => {
      const m = this.halos[i].material as T.SpriteMaterial;
      if (p) {
        const [x, y] = this.at(p);
        this.halos[i].position.set(x, y, 0.8);
      }
      m.opacity = lerp(m.opacity, p ? (i ? 0.75 : 0.45 + (this.kit.calm ? 0 : 0.12 * Math.sin(t * 6))) : 0, Math.min(1, dt * 14));
    });
  }

  // ---------- help ----------
  private middle(l: Lead) {
    const p = l.pts[Math.round(N / 2)];
    return this.kit.where(p.x, p.y, p.z);
  }
  hint() {
    if (!this.quest || this.over || this.drag || this.leads.some((l) => l.hot)) return null;
    const g = advise(this.bench, this.quest.steps[this.step]);
    if (!g) return null;
    if ('wire' in g) {
      const [a, b] = g.wire.map((p) => this.kit.where(...this.at(p), 0.5));
      return { from: a, to: b };
    }
    if ('cut' in g) {
      const l = this.leads.find((x) => x.wire === g.cut);
      return l ? { from: this.middle(l) } : null;
    }
    const [x, y] = slotAt(g.tap);
    return { from: this.kit.where(x, y + 0.15, 0.6) };
  }
  marks(): Mark[] {
    const w = this.words(),
      name = (p: Post) =>
        p === '+' || p === '-' ? p : `${w.kinds[this.bench.parts[p[0] as Slot]!]} ${p[0].toUpperCase()}${Number(p[1]) + 1}`;
    return [
      ...this.posts().map((p): Mark => ({
        id: `post ${p}`,
        label: `${w.post} ${name(p)}`,
        at: this.kit.where(...this.at(p), 0.5),
        press: () => {
          if (this.over) return;
          const from = this.armed;
          this.armed = from ? '' : p;
          if (from && from !== p) this.connect(from, p, null);
          else this.host.play('pick');
        },
      })),
      ...SLOTS.filter((s) => this.bench.parts[s] && !['bell', 'motor', 'led'].includes(this.bench.parts[s]!)).map((s): Mark => {
        const [x, y] = slotAt(s);
        return {
          id: `part ${s}`,
          label: `${w.kinds[this.bench.parts[s]!]} ${s.toUpperCase()}`,
          at: this.kit.where(x, y + 0.2, 0.5),
          press: () => this.use(s),
        };
      }),
      ...this.leads.map((l, i): Mark => ({
        id: `wire ${i}`,
        label: `${w.takeOut}: ${w.wire} ${name(l.wire[0])}, ${name(l.wire[1])}`,
        at: this.middle(l),
        press: () => {
          this.host.play('pick');
          this.drop(l);
        },
      })),
    ];
  }
  panel() {
    return '';
  }
  act() {}
  /** For the tests: what is lit, turning or ringing now. */
  get state() {
    return {
      step: this.step,
      over: this.over,
      wires: this.bench.wires.map((w) => w.join(' ')),
      alive: SLOTS.filter((s) => this.bench.parts[s] && works(this.bench.parts[s]!) && alive(this.reading, s)),
      volts: FULL,
      lift: this.lift,
    };
  }
}
