import * as T from 'three';
import G from './bench.json';
import {
  DANGERS,
  dynamo,
  FULL,
  HUNGRY,
  IRON,
  OTHER,
  PIECES,
  probe,
  spin,
  sticks,
  struck,
  THINGS,
  through,
  watts,
  type Crank,
  type Danger,
  type Machine,
  type Scrap,
  type Thing,
  type Touch,
} from './labs';
import { Flat, type Card, type Spot } from './layer';
import { SPOTS, TALL } from './photo';
import type { Finger, Host, Kit, Mark, Point, Tag, Toy } from './toy';
import { toSegment } from './route';
import type { Words } from './words';

const { clamp, lerp, smoothstep } = T.MathUtils,
  dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** What all experiments without wires have in common. */
abstract class Base {
  lit = 0;
  protected over = false;
  private wait = 0;
  constructor(
    protected kit: Kit,
    protected host: Host,
    protected words: () => Words,
  ) {}
  protected finish(after = 1.2) {
    if (this.over) return;
    this.over = true;
    this.wait = this.kit.calm ? 0.3 : after;
    this.host.play('find');
  }
  /** True while the end is near. */
  protected ending(dt: number) {
    if (this.wait <= 0) return false;
    this.wait -= dt;
    if (this.wait <= 0) this.host.done();
    return true;
  }
  protected ease(from: number, to: number, dt: number, speed: number) {
    const v = this.kit.calm ? to : lerp(from, to, Math.min(1, dt * speed));
    return Math.abs(v - to) < 0.002 ? to : v;
  }
  /** A point of the photograph as a point in front of the board, for sparks. */
  protected solid(s: Spot) {
    const q = this.kit.screen(s),
      p = this.kit.point(q.x, q.y, 0.5);
    return new T.Vector3(p.x, p.y, 0.5);
  }
  move(_: Finger) {}
  up(_: Finger, __: boolean) {}
  panel() {
    return '';
  }
  act(_: string) {}
}

// ---------- which things let the power through? ----------
interface Loose {
  id: Thing;
  card: Card;
  home: [number, number];
  x: number;
  y: number;
  k: number;
  result: boolean | null;
}
export class Through extends Base implements Toy {
  readonly room = 'through';
  private all: Loose[] = [];
  private held: { id: number; t: Loose; dx: number; dy: number } | null = null;
  private inside: Loose | null = null;
  private since = 0;
  private glow: T.Sprite[] = [];
  private armed: Loose | null = null;
  async load() {
    const place = G.through.tray as [number, number][];
    this.all = await Promise.all(
      THINGS.map(async (id, i) => {
        const [x, y] = place[i];
        return { id, card: await this.kit.card(id, undefined, 20), home: place[i], x, y, k: 0.52, result: null };
      }),
    );
    this.glow = this.all.map((t) => {
      const s = this.kit.haze(0xffd98a, 1.7);
      s.position.set(t.home[0], t.home[1], 0.1);
      s.renderOrder = 18;
      return s;
    });
  }
  private goal(t: Loose): [number, number, number] {
    if (this.held?.t === t) return [t.x, t.y, 1.06];
    return t === this.inside ? [0, G.through.clips[0][1], 1] : [...t.home, 0.52];
  }
  tick(_: number, dt: number) {
    let busy = !!this.held || !!this.armed;
    for (const [i, t] of this.all.entries()) {
      const [x, y, k] = this.goal(t),
        s = this.held?.t === t ? 30 : 13;
      if (this.held?.t !== t) {
        t.x = this.ease(t.x, x, dt, s);
        t.y = this.ease(t.y, y, dt, s);
      }
      t.k = this.ease(t.k, k, dt, 14);
      if (t.x !== x || t.y !== y || t.k !== k) busy = true;
      const p = this.kit.onPhoto(t.x, t.y, 0.12);
      t.card
        .at(p.x, p.y)
        .scale(t.k * (this.armed === t ? 1.12 : 1))
        .order(this.held?.t === t ? 24 : t === this.inside ? 22 : 20)
        .gain(t.result === false && t !== this.inside && this.held?.t !== t ? 0.42 : 1);
      const m = this.glow[i].material as T.SpriteMaterial,
        shine = t.result && t !== this.inside && this.held?.t !== t ? 0.42 : 0;
      m.opacity = this.ease(m.opacity, shine, dt, 8);
      if (m.opacity !== shine) busy = true;
    }
    const inside = this.inside && Math.abs(this.inside.x) < 0.06 && this.inside.k > 0.97 ? this.inside : null,
      goal = inside ? through(inside.id) : 0;
    this.lit = this.ease(this.lit, goal, dt, 16);
    if (this.lit !== goal) busy = true;
    if (inside) {
      busy = true;
      this.since += dt;
      if (this.since > (this.kit.calm ? 0.1 : 0.45) && inside.result === null) {
        inside.result = goal > 0.5;
        this.host.play(goal > 0.5 ? 'find' : 'wrong');
        this.host.refresh();
        if (this.all.every((t) => t.result !== null)) this.finish(1.6);
      }
    } else this.since = 0;
    return this.ending(dt) || busy;
  }
  private put(t: Loose) {
    this.inside = t;
    this.since = 0;
    this.host.play('snap');
    this.host.refresh();
  }
  down(f: Finger) {
    if (this.held || this.over) return false;
    const p = this.kit.point(f.x, f.y, 0.12);
    if (this.armed && Math.hypot(p.x, p.y - G.through.clips[0][1]) < 1.3) {
      this.put(this.armed);
      this.armed = null;
      return true;
    }
    this.armed = null;
    const t = this.all
      .map((t) => ({ t, d: Math.hypot(t.x - p.x, t.y - p.y) }))
      .filter((q) => q.d < (q.t === this.inside ? 1.2 : 0.82))
      .sort((a, b) => a.d - b.d)[0]?.t;
    if (!t) return false;
    this.held = { id: f.id, t, dx: t.x - p.x, dy: t.y - p.y + (f.touch ? 0.35 : 0) };
    if (t === this.inside) this.inside = null;
    this.host.play('pick');
    return true;
  }
  move(f: Finger) {
    const h = this.held;
    if (h?.id !== f.id) return;
    const p = this.kit.point(f.x, f.y, 0.12);
    [h.t.x, h.t.y] = [p.x + h.dx, p.y + h.dy];
  }
  up(f: Finger, gone: boolean) {
    const h = this.held;
    if (h?.id !== f.id) return;
    this.held = null;
    const [x, y] = h.t.home;
    if (!gone && Math.hypot(h.t.x, h.t.y - G.through.clips[0][1]) < 1.35) this.put(h.t);
    else if (Math.hypot(h.t.x - x, h.t.y - y) < 0.4) this.armed = h.t;
    else this.host.play('drop');
  }
  private next() {
    return this.all.find((t) => t.result === null && t !== this.inside);
  }
  hint() {
    const t = this.next();
    if (!t || this.over || this.held) return null;
    return { from: this.kit.where(...t.home, 0.1), to: this.kit.where(0, G.through.clips[0][1], 0.3) };
  }
  marks(): Mark[] {
    return this.all.map((t) => ({
      id: `thing ${t.id}`,
      label: this.words().things[t.id],
      at: this.kit.where(...t.home, 0.1),
      press: () => !this.over && this.put(t),
    }));
  }
  panel() {
    const t = this.inside;
    return `<p class="count">${t ? `<b>${this.words().things[t.id]}</b>` : ''}<i>${this.all.filter((x) => x.result !== null).length} / ${this.all.length}</i></p>`;
  }
  get state() {
    return { over: this.over, results: Object.fromEntries(this.all.map((t) => [t.id, t.result])) };
  }
}

// ---------- the break inside a wire ----------
export class Break extends Base implements Toy {
  readonly room = 'broken';
  private broken = 1 + Math.floor(Math.random() * (PIECES - 2));
  private known = new Map<number, boolean>();
  private on = -1;
  private pen: Card | null = null;
  private maps: T.Texture[] = [];
  private tape: Card | null = null;
  private x = G.break.rest[0];
  private y = G.break.rest[1];
  private lean = -0.04;
  private step = 0;
  private touches = 0;
  private posts = G.break.posts as [number, number][];
  async load() {
    this.pen = await this.kit.card('probe', undefined, 24);
    this.maps = await Promise.all(['it-probe', 'it-probelit'].map((n) => this.kit.photo.texture(n)));
    this.tape = await this.kit.card('tape', undefined, 20);
    this.tape.alpha(0);
  }
  tick(_: number, dt: number) {
    const [gx, gy] = this.on < 0 || this.over ? G.break.rest : this.posts[this.on],
      lean = this.over || this.on < 0 ? -0.04 : gx > 1.6 ? 0.6 : -0.6;
    let busy = false;
    const was = [this.x, this.y, this.lean, this.lit].join();
    this.x = this.ease(this.x, gx, dt, 13);
    this.y = this.ease(this.y, gy, dt, 13);
    this.lean = this.ease(this.lean, lean, dt, 10);
    this.lit = this.ease(this.lit, +this.over, dt, 9);
    if (was !== [this.x, this.y, this.lean, this.lit].join()) busy = true;
    const there = this.on >= 0 && !this.over && Math.hypot(this.x - gx, this.y - gy) < 0.08,
      live = there && probe(this.on, this.broken) > 0.5,
      p = this.kit.onPhoto(this.x, this.y, 0.72);
    this.pen!.map(this.maps[+live]).at(p.x, p.y).turn(this.lean);
    if (there && !this.known.has(this.on)) {
      this.known.set(this.on, live);
      this.host.play(live ? 'find' : 'dark');
      this.look();
      this.host.refresh();
    }
    return this.ending(dt) || busy;
  }
  /** Light at one post and dark at the next: now one knows enough. */
  private look() {
    const found = [...this.known].some(([i, v]) => v && this.known.get(i + 1) === false) || this.known.get(1) === false;
    if (found && !this.step) this.host.step((this.step = 1));
  }
  private touch(i: number) {
    if (this.over || this.on === i) return;
    if (!this.known.has(i)) this.touches++;
    this.on = i;
    this.host.play('tap');
  }
  private mend(i: number) {
    if (this.over) return;
    if (i !== this.broken) {
      this.host.play('wrong');
      this.host.slip();
      return;
    }
    const [a, b] = [this.posts[i], this.posts[i + 1]],
      p = this.kit.onPhoto((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - (Math.abs(a[1] - b[1]) < 0.1 ? 0.07 : 0), 0.12);
    this.tape!.at(p.x, p.y)
      .turn(Math.atan2(b[1] - a[1], b[0] - a[0]))
      .alpha(1);
    this.host.play('snap');
    // three touches in the middle are enough for eight pieces
    for (let extra = this.touches - 4; extra > 0; extra -= 2) this.host.slip();
    this.finish();
  }
  private middle(i: number) {
    const [a, b] = [this.posts[i], this.posts[i + 1]];
    return this.kit.where((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.12);
  }
  down(f: Finger) {
    const p = this.kit.point(f.x, f.y, 0.4),
      near = this.posts.map(([x, y], i) => ({ i, d: Math.hypot(x - p.x, y - p.y) })).sort((a, b) => a.d - b.d)[0];
    if (near.d < 0.52) {
      this.touch(near.i);
      return true;
    }
    const piece = Array.from({ length: PIECES }, (_, i) => ({
      i,
      d: toSegment(p.x, p.y, this.posts[i], this.posts[i + 1]),
    })).sort((a, b) => a.d - b.d)[0];
    if (piece.d > 0.55) return false;
    if (this.known.size) this.mend(piece.i);
    return true;
  }
  hint() {
    if (this.over) return null;
    let low = 0,
      high: number = PIECES + 1;
    for (const [i, v] of this.known)
      if (v) low = Math.max(low, i);
      else high = Math.min(high, i);
    if (high - low === 1) return { from: this.middle(low) };
    return { from: this.kit.where(...this.posts[Math.round((low + high) / 2)], 0.5) };
  }
  marks(): Mark[] {
    const w = this.words();
    return [
      ...this.posts.map((q, i) => ({
        id: `post ${i}`,
        label: `${w.post} ${i + 1}`,
        at: this.kit.where(...q, 0.5),
        press: () => this.touch(i),
      })),
      ...Array.from({ length: PIECES }, (_, i) => ({
        id: `piece ${i}`,
        label: `${w.wire} ${i + 1}`,
        at: this.middle(i),
        press: () => this.mend(i),
      })),
    ];
  }
  tags(): Tag[] {
    if (this.over) return [];
    return [...this.known].map(([i, v]) => {
      const q = this.kit.where(this.posts[i][0], this.posts[i][1] + 0.5, 0.4);
      return { text: '', at: q, kind: v ? 'on' : 'off' };
    });
  }
  get state() {
    return { over: this.over, broken: this.broken, step: this.step };
  }
}

// ---------- birds on the wire ----------
interface Bird {
  kind: 'crow' | 'bat' | 'stork';
  pose: string;
  touches: [Touch, Touch];
  card: Card;
  at: Spot;
  /** Middle of its body, for fingers. */ body: Spot;
  gone: number;
  flip: boolean;
  hurt: boolean;
}
/** Which bird sits where: wire, place along it from 0 to 1, and what else it touches. */
const FLOCK: { kind: Bird['kind']; pose: string; wire: 0 | 1 | 2; along: number; also?: Touch; flip?: boolean }[] = [
  { kind: 'crow', pose: 'peck', wire: 0, along: 0.2 },
  { kind: 'bat', pose: 'hang', wire: 0, along: 0.74, also: 1 },
  { kind: 'crow', pose: 'peck', wire: 1, along: 0.44, flip: true },
  { kind: 'crow', pose: 'peck', wire: 2, along: 0, also: 'pole' },
  { kind: 'stork', pose: 'sit', wire: 2, along: 0.84, also: 1, flip: true },
  { kind: 'crow', pose: 'sit', wire: 2, along: 0.42 },
];
export class Birds extends Base implements Toy {
  readonly room = 'birds';
  private flock: Bird[] = [];
  private wings = new Map<string, T.Texture>();
  private power = false;
  private since = 0;
  private queue: Bird[] = [];
  async load() {
    const { wires, pole, metre } = SPOTS.birds;
    for (const kind of ['crow', 'bat', 'stork'])
      for (const pose of ['up', 'down']) this.wings.set(`${kind}-${pose}`, await this.kit.photo.texture(`it-${kind}-${pose}`));
    this.flock = await Promise.all(
      FLOCK.map(async ({ kind, pose, wire, along, also, flip = false }) => {
        const [half, up] = SPOTS.things[`${kind}-${pose}`].metres!,
          k = kind === 'crow' ? 1.12 : 1,
          size = half * metre * k,
          [a, b] = wires[wire],
          at =
            also === 'pole'
              ? { x: pole[wire][0] + 0.2 * metre, y: pole[wire][1] }
              : { x: lerp(a[0], b[0], along), y: lerp(a[1], b[1], along) },
          card = await this.kit.card(`${kind}-${pose}`, [size, size], 20);
        // the foot of the bird is the point that sits on the wire
        card
          .hub(0, -up * metre * k)
          .at(at.x, at.y)
          .flip(flip);
        return {
          kind,
          pose,
          touches: [wire, also ?? wire],
          card,
          at,
          body: { x: at.x, y: at.y + (up + (pose === 'hang' ? 0 : -0.06)) * metre * k * 0.75 },
          gone: 0,
          flip,
          hurt: false,
        } as Bird;
      }),
    );
  }
  private fly(b: Bird, hurt = false) {
    if (b.gone) return;
    b.gone = 0.001;
    b.hurt = hurt;
    const half = SPOTS.things[`${b.kind}-up`].metres![0] * SPOTS.birds.metre;
    b.card.half = [half, half];
    b.card.scale(1).hub(0, 0);
    this.host.play('flap');
    this.host.refresh();
  }
  private chase(b: Bird) {
    if (this.power || b.gone) return;
    if (!struck(...b.touches)) {
      this.host.slip();
      this.host.note(this.words().notes.safe);
    }
    this.fly(b);
  }
  act(name: string) {
    if (name !== 'power' || this.power) return;
    this.power = true;
    this.host.play('power');
    this.queue = this.flock.filter((b) => !b.gone && struck(...b.touches));
    this.since = 0;
    this.host.refresh();
  }
  tick(t: number, dt: number) {
    let busy = this.power;
    this.lit = this.ease(this.lit, +this.power, dt, 6);
    for (const b of this.flock) {
      if (!b.gone) {
        // now and then a bird looks round
        const nod = this.kit.calm || b.kind === 'bat' ? 0 : Math.max(0, Math.sin(t * 0.7 + b.at.x * 40) - 0.965) * 1.6;
        b.card.turn(nod);
        if (nod) busy = true;
        continue;
      }
      if (b.gone > 3) continue;
      busy = true;
      b.gone += dt;
      const s = b.flip ? 1 : -1,
        g = b.gone,
        fall = b.hurt ? Math.max(0, 0.35 - g) * 0 - smoothstep(g, 0, 0.35) * 0.05 : 0;
      b.card
        .map(this.wings.get(`${b.kind}-${this.kit.calm || Math.floor(g * 9) % 2 ? 'up' : 'down'}`)!)
        .at(b.body.x + s * (0.1 * g + 0.3 * g * g), b.body.y + fall + 0.16 * g + 0.22 * g * g)
        .turn(s * -0.12)
        .alpha(this.kit.calm ? 0 : 1 - smoothstep(g, 1.5, 2.4));
      if (g > 2.4) b.gone = 4;
    }
    if (this.power && !this.over) {
      this.since += dt;
      if (this.since > (this.kit.calm ? 0.3 : 0.9)) {
        this.since = 0;
        const b = this.queue.shift();
        if (!b) this.finish(1);
        else {
          const p = this.solid(b.body);
          this.kit.blast(p.x, p.y, p.z, 0.7);
          this.kit.sparks.spray(p, this.kit.calm ? 8 : 44, { speed: 4.5, life: 0.6, size: 0.9 });
          this.kit.sparks.smoke(p, 6, { size: 0.9, life: 1.5, rise: 1, dark: 0.25, spread: 0.3 });
          this.kit.shake(0.3);
          this.host.play('zap');
          this.host.slip();
          const { notes } = this.words();
          this.host.note(b.touches[1] === 'pole' ? notes.pole : notes.wires);
          this.since = this.kit.calm ? 0 : -1.4;
          this.fly(b, true);
        }
      }
    }
    return this.ending(dt) || busy;
  }
  down(f: Finger) {
    const p = this.kit.spot(f.x, f.y),
      b = this.flock
        .filter((b) => !b.gone)
        .map((b) => ({ b, d: dist(b.body, p) }))
        .filter((q) => q.d < 0.13)
        .sort((a, c) => a.d - c.d)[0]?.b;
    if (b) this.chase(b);
    return !!b;
  }
  hint() {
    if (this.power) return null;
    const b = this.flock.find((b) => !b.gone && struck(...b.touches));
    return b ? { from: this.kit.screen(b.body) } : null;
  }
  marks(): Mark[] {
    const w = this.words();
    return this.power
      ? []
      : this.flock
          .filter((b) => !b.gone)
          .map((b, i) => ({
            id: `bird ${this.flock.indexOf(b)}`,
            label: `${i + 1}. ${w.wire}: ${b.touches[0] === b.touches[1] ? 1 : 2}`,
            at: this.kit.screen(b.body),
            press: () => this.chase(b),
          }));
  }
  panel() {
    return this.power ? '' : `<button class="go" data-do="power"><span>${this.words().power}</span></button>`;
  }
  get state() {
    return {
      over: this.over,
      danger: this.flock.map((b, i) => (!b.gone && struck(...b.touches) ? i : -1)).filter((i) => i >= 0),
    };
  }
}

// ---------- five dangers ----------
export class Dangers extends Base implements Toy {
  readonly room = 'danger';
  private found = new Map<Danger, number>();
  private misses = 0;
  private box = (d: Danger) => SPOTS.danger[d];
  private mid(d: Danger): Point {
    const [x0, y0, x1, y1] = this.box(d);
    return this.kit.screen({ x: (x0 + x1 - 1) * TALL, y: 1 - y0 - y1 });
  }
  async load() {}
  tick(_: number, dt: number) {
    let busy = false;
    DANGERS.forEach((d, i) => {
      const k = this.found.get(d);
      if (k === undefined) return;
      const now = this.ease(k, 1, dt, 5);
      if (now !== k) busy = true;
      this.found.set(d, now);
      this.kit.photo.reveal(i, this.box(d), now);
    });
    return this.ending(dt) || busy;
  }
  private find(d: Danger) {
    if (this.found.has(d) || this.over) return;
    this.found.set(d, 0);
    this.host.play('find');
    this.host.note(this.words().dangers[d]);
    this.host.refresh();
    if (this.found.size === DANGERS.length) this.finish(4.2);
  }
  down(f: Finger) {
    if (this.over) return false;
    const s = this.kit.spot(f.x, f.y),
      x = 0.5 + (0.5 * s.x) / TALL,
      y = 0.5 - 0.5 * s.y,
      hit = DANGERS.filter((d) => {
        const [x0, y0, x1, y1] = this.box(d);
        return x > x0 - 0.02 && x < x1 + 0.02 && y > y0 - 0.01 && y < y1 + 0.01;
      }).sort((a, b) => dist(this.mid(a), f) - dist(this.mid(b), f))[0];
    if (hit) this.find(hit);
    else {
      this.host.play('wrong');
      if (++this.misses % 3 === 0) this.host.slip();
    }
    return true;
  }
  hint() {
    const d = DANGERS.find((x) => !this.found.has(x));
    return d && !this.over ? { from: this.mid(d) } : null;
  }
  marks(): Mark[] {
    return DANGERS.filter((d) => !this.found.has(d)).map((d, i) => ({
      id: `danger ${d}`,
      label: String(i + 1),
      at: this.mid(d),
      press: () => this.find(d),
    }));
  }
  panel() {
    return `<p class="count"><i>${this.found.size} / ${DANGERS.length}</i></p>`;
  }
  get state() {
    return { over: this.over, left: DANGERS.filter((d) => !this.found.has(d)) };
  }
}

// ---------- who eats the most? ----------
export class Hungry extends Base implements Toy {
  readonly room = 'meter';
  private on = new Set<Machine>();
  private tried = new Set<Machine>();
  private glow = new Map<Machine, number>();
  private disc: Flat | null = null;
  private angle = 0;
  private speed = 0;
  private step = 0;
  private last: Machine | '' = '';
  private spotOf = (m: Machine): Spot => ({ x: SPOTS.meter.machines[m][0], y: SPOTS.meter.machines[m][1] });
  get total() {
    return [...this.on].reduce((n, m) => n + watts(m), 0);
  }
  async load() {
    const [x, y, k] = SPOTS.meter.dial;
    // the edge of a metal disc that turns behind the glass: marks run past, and one of them is red
    this.disc = new Flat(
      this.kit.photo.eye,
      'uniform float angle,lit;void main(){float x=clamp(q.x,-.999,.999),a=asin(x);float e=smoothstep(.0,.12,1.-abs(q.y))*smoothstep(0.,.1,1.-abs(q.x));float t=a+angle;float m=smoothstep(.62,.8,abs(fract(t*6.3662)-.5)*2.);vec3 c=vec3(.52,.53,.55)*(.35+.65*cos(a))*(.8+.2*q.y);c=mix(c,c*.35,m*.8);float r=mod(t,6.28318);float d=min(abs(r-3.14159),6.28318-abs(r-3.14159));c=mix(c,vec3(.62,.015,.01),1.-smoothstep(.16,.2,d));gl_FragColor=vec4(c*lit,e*.96);\n#include <colorspace_fragment>\n}',
      { angle: { value: 0 }, lit: { value: 0.75 } },
      18,
    ).box(x, y, 0.108 * k, 0.026 * k);
    this.kit.group.add(this.disc.mesh);
  }
  tick(_: number, dt: number) {
    let busy = false;
    HUNGRY.forEach((m, i) => {
      const was = this.glow.get(m) ?? 0,
        now = this.ease(was, +this.on.has(m), dt, 12),
        s = this.spotOf(m),
        w = 0.235,
        [up, low] = i < 2 ? [0.19, 0.14] : [0.17, 0.155];
      if (now !== was) busy = true;
      this.glow.set(m, now);
      this.kit.photo.reveal(
        i,
        [0.5 + (s.x - w) / 2 / TALL, 0.5 - (s.y + up) / 2, 0.5 + (s.x + w) / 2 / TALL, 0.5 - (s.y - low) / 2],
        now,
      );
    });
    // twice the watts, twice the speed: that is all a meter does
    this.speed = this.ease(this.speed, this.total / 1000, dt, 4);
    this.angle += this.speed * dt * 3.4;
    this.disc!.set('angle', this.kit.calm ? 0 : this.angle);
    if (this.speed) busy = true;
    this.host.hum('motor', this.speed > 0.05 ? Math.min(0.6, 0.12 + this.speed * 0.12) : 0);
    return this.ending(dt) || busy;
  }
  private toggle(m: Machine) {
    if (this.over) return;
    if (this.on.has(m)) this.on.delete(m);
    else {
      this.on.add(m);
      this.tried.add(m);
      this.last = m;
    }
    this.host.play('switch');
    if (!this.step && this.tried.size === HUNGRY.length) this.host.step((this.step = 1));
    const most = [...HUNGRY].sort((a, b) => watts(b) - watts(a))[0];
    if (this.step && this.on.size === 1) {
      if (this.on.has(most)) this.finish(1.6);
      else this.host.slip();
    }
    this.host.refresh();
  }
  down(f: Finger) {
    const p = this.kit.spot(f.x, f.y),
      m = [...HUNGRY].map((m) => ({ m, d: dist(this.spotOf(m), p) })).sort((a, b) => a.d - b.d)[0];
    if (m.d > 0.21) return false;
    this.toggle(m.m);
    return true;
  }
  hint() {
    if (this.over) return null;
    const most = [...HUNGRY].sort((a, b) => watts(b) - watts(a))[0],
      m = this.step ? (HUNGRY.find((x) => x !== most && this.on.has(x)) ?? most) : HUNGRY.find((x) => !this.tried.has(x))!;
    return { from: this.kit.screen(this.spotOf(m)) };
  }
  marks(): Mark[] {
    return HUNGRY.map((m) => ({
      id: `machine ${m}`,
      label: `${this.words().machines[m]}, ${watts(m)} W`,
      at: this.kit.screen(this.spotOf(m)),
      press: () => this.toggle(m),
    }));
  }
  tags(): Tag[] {
    return HUNGRY.filter((m) => this.tried.has(m)).map((m) => {
      const s = this.spotOf(m);
      return { text: `${watts(m)} W`, at: this.kit.screen({ x: s.x, y: s.y - 0.115 }), kind: this.on.has(m) ? 'on' : 'off' };
    });
  }
  panel() {
    return `<p class="count big"><b>${this.last ? this.words().machines[this.last] : ''}</b><i>${this.total} W</i></p>`;
  }
  get state() {
    return { over: this.over, step: this.step, on: [...this.on] };
  }
}

// ---------- the hand dynamo ----------
export class Dynamo extends Base implements Toy {
  readonly room = 'crank';
  private wheel: Card | null = null;
  private c: Crank = { speed: 0, share: 0 };
  private angle = -0.4;
  private way = 1;
  private finger: { id: number; a: number; speed: number; still: number } | null = null;
  private push = 0;
  private step = 0;
  private good = 0;
  private shown = '';
  private bright: number[] = [0, 0, 0];
  private hub = SPOTS.crank.hub;
  async load() {
    const [x, y, k] = this.hub,
      half = SPOTS.things.wheel.metres![0] * k;
    this.wheel = await this.kit.card('wheel', [half, half], 20);
    this.wheel.at(x, y);
  }
  private get lamps() {
    return this.step ? 3 : 1;
  }
  tick(_: number, dt: number) {
    const f = this.finger;
    // a slow phone reports the finger only a few times a second: that is not yet a finger that rests
    if (f && (f.still += dt) > 0.35) f.speed *= Math.exp(-dt * 12);
    if (this.push > 0) this.push -= dt;
    // at the end somebody else goes on turning, so that the lamps stay bright
    const want = this.over ? 1.3 : f ? Math.abs(f.speed) : this.push > 0 ? 1.7 : null;
    // small steps, so that the wheel behaves the same on every phone
    for (let left = Math.min(dt, 0.05); left > 1e-6; left -= 0.008)
      this.c = spin(this.c, want, this.lamps, Math.min(left, 0.008));
    if (!this.over || !this.kit.calm) this.angle += this.way * this.c.speed * Math.PI * 2 * dt;
    this.c.share = dynamo(this.c.speed, this.lamps);
    const k = clamp(this.c.share, 0, 1.15) ** 1.7;
    this.bright = this.bright.map((_, i) => (this.lamps === 3 || i === 1 ? k : 0));
    this.kit.photo.bulbs([...this.bright, 0, 0, 0, 0, 0, 0, 0]);
    this.wheel!.turn(-this.angle).gain(0.8 + 0.2 * Math.min(1, k) * (this.lamps === 3 ? 1.3 : 0.7));
    this.host.hum('crank', this.c.speed > 0.05 ? Math.min(1, this.c.speed * 0.7) : 0);
    this.good = this.c.share >= (this.step ? 0.6 : 0.72) ? this.good + dt : 0;
    if (this.good > (this.kit.calm ? 0.3 : 1.3) && !this.over) {
      this.good = 0;
      if (this.step) this.finish(1);
      else {
        this.host.play('find');
        this.host.step((this.step = 1));
      }
    }
    const text = (this.c.share * FULL).toFixed(1);
    if (text !== this.shown) {
      this.shown = text;
      this.host.refresh();
    }
    return this.ending(dt) || (this.over && this.kit.calm ? this.c.speed < 1 : this.c.speed > 0.002) || !!f;
  }
  private angleOf(f: Finger) {
    const p = this.kit.spot(f.x, f.y);
    return { a: Math.atan2(p.x - this.hub[0], p.y - this.hub[1]), r: Math.hypot(p.x - this.hub[0], p.y - this.hub[1]) };
  }
  private time = 0;
  down(f: Finger) {
    const { a, r } = this.angleOf(f);
    if (r > 0.5 || this.finger) return false;
    this.finger = { id: f.id, a, speed: this.c.speed * this.way, still: 0 };
    this.time = performance.now();
    return true;
  }
  move(f: Finger) {
    const g = this.finger;
    if (g?.id !== f.id) return;
    const { a, r } = this.angleOf(f),
      now = performance.now(),
      dt = Math.max(0.004, (now - this.time) / 1000);
    if (r < 0.03) return;
    let d = a - g.a;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    g.a = a;
    this.time = now;
    const v = clamp(d / (2 * Math.PI) / dt, -3, 3);
    g.speed = lerp(g.speed, v, Math.min(1, dt * 14));
    g.still = 0;
    if (Math.abs(g.speed) > 0.15 && this.c.speed < 0.25) this.way = Math.sign(g.speed);
    if (Math.sign(g.speed) !== this.way) g.speed *= 0.5;
  }
  up(f: Finger) {
    if (this.finger?.id === f.id) this.finger = null;
  }
  hint() {
    if (this.finger || this.over || this.c.speed > 0.1) return null;
    const [x, y, k] = this.hub,
      r = SPOTS.crank.way * k;
    return { from: this.kit.screen({ x, y }), to: this.kit.screen({ x, y: y + r }), round: true };
  }
  marks(): Mark[] {
    return [
      {
        id: 'turn',
        label: this.words().labs.dynamo.tips[0],
        at: this.kit.screen({ x: this.hub[0], y: this.hub[1] }),
        press: () => {
          this.push = 1.2;
        },
      },
    ];
  }
  panel() {
    return `<p class="count big"><i>${(this.c.share * FULL).toFixed(1)} V</i></p>`;
  }
  get state() {
    return { over: this.over, step: this.step, speed: this.c.speed, share: this.c.share };
  }
}

// ---------- the magnet ----------
interface Piece {
  id: Scrap;
  card: Card;
  half: number;
  /** Where its foot stands. */ x: number;
  y: number;
  fall: number;
  floor: number;
  stuck: boolean;
  dx: number;
  inBin: boolean;
  told: boolean;
}
/** Two rows on the table: x, and how far up in the picture. */
const TABLE: Record<Scrap, [number, number]> = {
  can: [-0.36, 0.062],
  tap: [-0.21, 0.062],
  spanner: [-0.03, 0.062],
  copper: [-0.38, -0.045],
  gear: [-0.235, -0.05],
  bottle: [-0.09, -0.05],
  nut: [0.065, -0.045],
};
export class Magnet extends Base implements Toy {
  readonly room = 'yard';
  private magnet: Card | null = null;
  private cord: Flat | null = null;
  private pieces: Piece[] = [];
  private x = -0.05;
  private y = 0.55;
  private gx = -0.05;
  private gy = 0.55;
  private held: { id: number; dx: number; dy: number } | null = null;
  private on = false;
  private low = 0;
  private long = 0;
  private readonly k = SPOTS.yard.floor[2];
  private readonly floor = SPOTS.yard.floor[1];
  private readonly bin = SPOTS.yard.bin;
  async load() {
    const { k } = this,
      [half, up] = SPOTS.things.magnet.metres!;
    this.long = 0.29 * k; // from its hook to its face
    this.magnet = await this.kit.card('magnet', [half * k, half * k], 26);
    this.magnet.hub(0, -up * k);
    this.cord = new Flat(
      this.kit.photo.eye,
      'void main(){gl_FragColor=vec4(vec3(.055,.05,.05)*(1.-.55*q.x*q.x),1.-smoothstep(.8,1.,abs(q.x)));\n#include <colorspace_fragment>\n}',
      {},
      25,
    );
    this.kit.group.add(this.cord.mesh);
    const front = await this.kit.photo.texture('yard-off-center'),
      [[x0, y0], [x1, y1]] = this.bin,
      // the front of the box once more, so that things fall in behind it
      board = new Flat(
        this.kit.photo.eye,
        `uniform sampler2D map;void main(){gl_FragColor=vec4(texture2D(map,.5+.5*p/vec2(${TALL.toFixed(5)},1.)).rgb,1.);\n#include <colorspace_fragment>\n}`,
        { map: { value: front } },
        24,
      ).box((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y0 - y1) / 2);
    this.kit.group.add(board.mesh);
    this.pieces = await Promise.all(
      [...IRON, ...OTHER].map(async (id): Promise<Piece> => {
        const [h, u] = SPOTS.things[id].metres!,
          [x, dy] = TABLE[id],
          card = await this.kit.card(id, [h * k, h * k], dy > 0.05 ? 19 : 20);
        card.hub(0, -u * k);
        const y = this.floor + dy;
        return { id, card, half: h * k, x, y, fall: 0, floor: y, stuck: false, dx: 0, inBin: false, told: false };
      }),
    );
  }
  private tall(p: Piece) {
    return p.half * (p.id === 'spanner' ? 0.52 : p.id === 'bottle' ? 0.62 : p.id === 'copper' || p.id === 'nut' ? 1.62 : 1.85);
  }
  tick(_: number, dt: number) {
    let busy = !!this.held;
    const was = [this.x, this.y].join();
    this.x = this.ease(this.x, this.gx, dt, 11);
    this.y = this.ease(this.y, this.gy, dt, 11);
    if (was !== [this.x, this.y].join()) busy = true;
    const face = this.y - this.long,
      sway = this.kit.calm ? 0 : clamp((this.x - this.gx) * 0.9, -0.22, 0.22);
    this.magnet!.at(this.x, this.y).turn(sway);
    this.cord!.box(this.x, this.y + 0.6, 0.0065, 0.6);
    this.low = 0;
    for (const p of this.pieces) {
      const h = this.tall(p);
      if (!p.stuck && !p.inBin && this.on && Math.abs(p.x - this.x) < 0.115 && face < p.y + h + 0.05 && face > p.y - 0.02) {
        if (sticks(p.id)) {
          p.stuck = true;
          p.fall = 0;
          p.dx = clamp(p.x - this.x, -0.05, 0.05);
          this.host.play('clank');
        } else if (!p.told) {
          p.told = true;
          this.host.play('wrong');
          this.host.note(this.words().notes.notiron);
        }
      }
      if (p.stuck && !this.on) p.stuck = false;
      if (p.stuck) {
        p.x = this.x + p.dx;
        p.y = face - h + 0.012;
        this.low = Math.max(this.low, h);
        busy = true;
      } else {
        const [[x0, y0], [x1]] = this.bin,
          over = p.x > x0 + 0.01 && p.x < x1 - 0.01;
        if (!p.inBin && over && p.y > y0 - 0.06) {
          p.inBin = true;
          const n = this.pieces.filter((q) => q.inBin).length;
          p.floor = y0 - 0.115 + 0.028 * (n % 3);
          p.card.order(21);
        }
        const floor = p.inBin ? p.floor : this.floor + TABLE[p.id][1];
        if (p.y > floor + 0.0005) {
          p.fall += dt * 3.4;
          p.y = this.kit.calm ? floor : Math.max(floor, p.y - p.fall * dt);
          busy = true;
          if (p.y <= floor) {
            this.host.play(sticks(p.id) ? 'clank' : 'drop');
            p.fall = 0;
            this.host.refresh();
          }
        } else p.y = floor;
      }
      p.card.at(p.x, p.y);
    }
    if (!this.over && this.pieces.every((p) => !sticks(p.id) || (p.inBin && !p.fall))) this.finish();
    this.host.hum('magnet', this.on ? 0.8 : 0);
    return this.ending(dt) || busy;
  }
  act(name: string) {
    if (name !== 'magnet') return;
    this.on = !this.on;
    this.host.play('switch');
    this.host.refresh();
  }
  private aim(x: number, y: number) {
    // it cannot go through the table, nor through the front of the box while something hangs on it
    const [[x0, y0], [x1]] = this.bin,
      over = x > x0 - 0.1 && x < x1 + 0.1;
    this.gx = clamp(x, -0.42, 0.42);
    this.gy = clamp(y, (over ? y0 + 0.015 : this.floor + 0.02) + this.long + this.low * (over ? 0.6 : 0.9), 0.62);
  }
  down(f: Finger) {
    if (this.held) return false;
    const p = this.kit.spot(f.x, f.y),
      mid = { x: this.x, y: this.y - this.long / 2 };
    // on the magnet it is taken; anywhere else it comes there
    const near = dist(p, mid) < 0.2;
    this.held = { id: f.id, dx: near ? this.x - p.x : 0, dy: near ? this.y - p.y : this.long + 0.03 };
    if (!near) this.aim(p.x, p.y + this.held.dy);
    return true;
  }
  move(f: Finger) {
    if (this.held?.id !== f.id) return;
    const p = this.kit.spot(f.x, f.y);
    this.aim(p.x + this.held.dx, p.y + this.held.dy);
  }
  up(f: Finger) {
    if (this.held?.id === f.id) this.held = null;
  }
  hint() {
    if (this.over || this.held) return null;
    const button = document.querySelector('[data-do="magnet"]')?.getBoundingClientRect(),
      press = button && { from: { x: button.x + button.width / 2, y: button.y + button.height / 2 } },
      carried = this.pieces.some((p) => p.stuck),
      [[x0, y0], [x1]] = this.bin,
      from = this.kit.screen({ x: this.x, y: this.y - this.long / 2 });
    if (!this.on && press) return press;
    if (carried) {
      if (this.x > x0 && this.x < x1) return press ?? null;
      return { from, to: this.kit.screen({ x: (x0 + x1) / 2, y: y0 + 0.2 }) };
    }
    const p = this.pieces.find((q) => sticks(q.id) && !q.inBin);
    return p ? { from, to: this.kit.screen({ x: p.x, y: p.y + this.tall(p) + this.long / 2 }) } : null;
  }
  marks(): Mark[] {
    const go = (id: string, x: number, y: number): Mark => ({
      id,
      label: id,
      at: this.kit.screen({ x, y }),
      press: () => this.aim(x, y + this.long),
    });
    const [[x0, y0], [x1]] = this.bin;
    return [
      ...this.pieces.filter((p) => !p.inBin && !p.stuck).map((p) => go(`scrap ${p.id}`, p.x, p.y + this.tall(p))),
      go('box', (x0 + x1) / 2, y0 + 0.2),
    ];
  }
  panel() {
    const left = this.pieces.filter((p) => sticks(p.id)),
      inside = left.filter((p) => p.inBin).length;
    return `<p class="count"><i>${inside} / ${IRON.length}</i></p><button class="go hold ${this.on ? 'on' : ''}" data-do="magnet" aria-pressed="${this.on}"><span>${this.words().magnet}</span></button>`;
  }
  get state() {
    return {
      over: this.over,
      on: this.on,
      inside: this.pieces.filter((p) => p.inBin).map((p) => p.id),
      left: this.pieces.filter((p) => !p.inBin).map((p) => p.id),
    };
  }
}
