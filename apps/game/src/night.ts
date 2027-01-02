import { EARTH, solve, type Branch } from '../../../packages/circuit/solver';
import { P } from '../../../packages/circuit/parameters';
import machines from './machines.json';
import town from './town.json';

/**
 * The night game: the power is gone, and the player brings it back, house by house. No pictures here.
 * The street is a real circuit, solved at every step: nothing that burns or glows weakly is written in a script.
 * The player never works on a live wire: a line is laid dead, and the far switch closes only when the finger has let go.
 */
export type Kind = 'source' | 'second' | 'house' | 'tea' | 'temple' | 'hall';
export const POLES = town.poles as { id: string; kind: Kind; at: [number, number] }[];
export const WAYS = town.ways as [number, number][];
export const SOURCE = 0,
  SECOND = POLES.findIndex((p) => p.kind === 'second'),
  HOUSES = POLES.map((_, i) => i).filter((i) => i !== SOURCE && i !== SECOND);
export const long = (w: number) => Math.hypot(...([0, 1] as const).map((k) => POLES[WAYS[w][0]].at[k] - POLES[WAYS[w][1]].at[k]));
export const wayOf = (a: number, b: number) => WAYS.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));

export const DEVICES = ['tv', 'mixer', 'iron', 'kettle', 'cooler'] as const;
export type Device = (typeof DEVICES)[number];
export const TWISTS = ['cricket', 'rain', 'hot', 'wedding'] as const;
export type Twist = (typeof TWISTS)[number];
export const GIFTS = ['wires', 'thick', 'led', 'battery', 'breaker', 'second'] as const;
export type Gift = (typeof GIFTS)[number];
/** Gifts that help again when they are taken again. */
const AGAIN: Gift[] = ['wires'];

// ---------- how the game feels. These are rules of a game, not of electricity ----------
export const RULES = {
  hearts: 3,
  /** Seconds between two houses when the power runs along a new line. */ run: 0.11,
  /** Seconds without a dark house until the party gets one step louder. */ party: 5,
  partyTop: 5,
  /** A new line may begin this soon after the last one and still count as the same chain. */ chain: 1.1,
  /** While everybody has light and no wire is hot, the night flies. */ rush: 2.2,
  /** Points: for a house, for each happy house and second, and for a hot wire that was saved. */
  points: { lit: 100, glad: 10, saved: 250 },
  /** A house with weak light is only half as patient as one with good light is happy. */ weak: 0.5,
  /** How long each machine runs, in seconds. */
  runs: { tv: 14, mixer: 5, iron: 9, kettle: 7, cooler: 13 } as Record<Device, number>,
};
export interface Plan {
  houses: number;
  /** Seconds until the sun rises. */ length: number;
  /** Seconds a dark house waits. */ patience: number;
  /** How many machines are switched on in the street per house and second. */ hunger: number;
  /** What people own by now. */ own: Device[];
  twists: Twist[];
  wires: number;
}
/** Night `n` counts from 0. Every night brings one new thing, and nothing else new. */
export function plan(n: number, rand: () => number): Plan {
  const houses = [3, 5, 7, 8, 9, 10, 11, 12][n] ?? HOUSES.length,
    late = Math.max(0, n - 7);
  const any = () => TWISTS[Math.floor(rand() * TWISTS.length)];
  const twists: Twist[] = ([[], [], ['cricket'], ['rain'], ['hot'], ['wedding']] as Twist[][])[n] ?? [
    ...new Set([any(), ...(n > 7 ? [any()] : []), ...(n > 10 ? [any()] : [])]),
  ];
  return {
    houses,
    length: [16, 22, 26, 28][n] ?? 30,
    patience: Math.max(5.5, [14, 13, 12, 11, 10, 9.5][n] ?? 9.5 - 0.4 * (n - 5)),
    hunger: [0, 0.05, 0.06, 0.07, 0.075, 0.08, 0.085, 0.09][n] ?? 0.09 + 0.012 * late,
    own: ([[], ['tv', 'mixer'], ['tv', 'mixer', 'iron']] as Device[][])[n] ?? ['tv', 'mixer', 'iron', 'iron', 'kettle'],
    twists,
    wires: houses + [1, 1, 2, 2, 2, 3][Math.min(n, 5)],
  };
}

export interface House {
  /** Somebody is at home. */ awake: boolean;
  /** From 0 to 1: at 1 the patience is over. */ wait: number;
  lit: boolean;
  /** Share of the full voltage. */ share: number;
  /** What runs in this house, and for how many more seconds. */ on: { what: Device; left: number }[];
  /** They have given up for this night. */ gone: boolean;
  /** Why it is dark now. */ why: Why;
  wedding: boolean;
}
export type Why = 'slow' | 'burn' | 'storm' | 'taken' | 'weak';
export interface Wire {
  way: number;
  /** Seconds until its switch closes; 0 when it is closed. */ wait: number;
  /** 1 is the heat of a wire at full load. */ heat: number;
  amps: number;
  /** 1 or -1: from the first pole of the way to the second, or back. */ dir: number;
  /** The breaker has switched it off. */ off: boolean;
  /** It was close to burning. */ hot: boolean;
}
export type Event =
  | { type: 'cut' | 'full' | 'dawn' | 'over' }
  | { type: 'lit'; pole: number; chain: number; points: number }
  | { type: 'dark' | 'wake' | 'heart'; pole: number }
  | { type: 'burn' | 'trip' | 'storm' | 'hot' | 'saved'; way: number; watts: number; houses: number }
  | { type: 'on'; pole: number; what: Device }
  | { type: 'twist'; twist: Twist; part: number };
export interface Story {
  why: Why;
  watts: number;
  houses: number;
}

/** Small and the same on every phone, so that a night can be played again in a test. */
export function dice(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Night {
  n = 0;
  hearts = RULES.hearts;
  score = 0;
  /** Houses lit, over all nights. */ lights = 0;
  gifts: Gift[] = [];
  houses: House[] = [];
  wires: Wire[] = [];
  /** Wires left to lay. */ left = 0;
  plan!: Plan;
  time = 0;
  /** From 1 to 5: how loud the party is. */ party = 1;
  state: 'night' | 'dawn' | 'over' = 'night';
  /** What went wrong last, for the line at the end. */ story: Story | null = null;
  /** Set while the first line is not laid: a beginner has all the time in the world. */ still = false;
  private mishap: Story | null = null;
  private happy = 0;
  private chain = 0;
  private since = 99;
  private full = false;
  private told = new Set<string>();
  private rand: () => number;
  readonly events: Event[] = [];

  constructor(seed: number) {
    this.rand = dice(seed);
    this.start();
  }
  has = (g: Gift) => this.gifts.includes(g);
  get most() {
    return this.has('thick') ? P.streetThickWireAmps : P.streetWireAmps;
  }
  /** A new night: the power is gone, and the street is dark. */
  start() {
    this.plan = plan(this.n, this.rand);
    this.time = 0;
    this.party = 1;
    this.happy = 0;
    this.full = false;
    this.told.clear();
    this.mishap = null;
    this.wires = [];
    this.left = this.plan.wires + 2 * this.gifts.filter((g) => g === 'wires').length;
    this.houses = POLES.map(() => ({
      awake: false,
      wait: 0,
      lit: false,
      share: 0,
      on: [],
      gone: false,
      why: 'slow' as Why,
      wedding: false,
    }));
    // the first night is the same for everybody: the nearest houses
    const all = this.n ? this.shuffle(HOUSES.slice(0, Math.max(6, this.plan.houses + 1))).slice(0, this.plan.houses) : [3, 4, 6],
      now = Math.max(3, Math.ceil(all.length * 0.65));
    this.order = all.map((pole, i) => ({
      pole,
      at: i < now ? 0 : 3 + ((i - now + this.rand()) / (all.length - now)) * this.plan.length * 0.5,
    }));
    for (const o of this.order) if (!o.at) this.wake(o.pole, false);
    if (this.plan.twists.includes('wedding')) {
      const hall = POLES.findIndex((p) => p.kind === 'hall');
      if (!this.order.some((o) => o.pole === hall)) this.order.push({ pole: hall, at: 6 });
      this.houses[hall].wedding = true;
    }
    this.state = 'night';
    this.events.push({ type: 'cut' });
  }
  private order: { pole: number; at: number }[] = [];
  private shuffle<X>(all: X[]) {
    const a = [...all];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  private wake(pole: number, tell = true) {
    const h = this.houses[pole];
    if (h.awake || h.gone) return;
    h.awake = true;
    if (tell) this.events.push({ type: 'wake', pole });
  }
  wire(way: number) {
    return this.wires.find((w) => w.way === way);
  }
  /** Lay a line from pole to pole. It is dead while it is laid; then its switches close one after the other. Returns how many wires were used. */
  lay(path: number[]) {
    let used = 0;
    for (let i = 1; i < path.length; i++) {
      const way = wayOf(path[i - 1], path[i]);
      if (way < 0 || this.wire(way) || !this.left || this.state !== 'night') continue;
      this.left--;
      this.wires.push({ way, wait: RULES.run * ++used, heat: 0, amps: 0, dir: 1, off: false, hot: false });
    }
    if (used) {
      this.still = false;
      if (this.since > RULES.chain) this.chain = 0;
    }
    return used;
  }
  /** Take a wire back, or switch its breaker on again. */
  tap(way: number) {
    const w = this.wire(way);
    if (!w || this.state !== 'night') return false;
    if (w.off) {
      w.off = false;
      w.heat = 0;
      w.wait = 0.01;
      return true;
    }
    this.drop(w, 'taken');
    this.left++;
    return true;
  }
  private drop(w: Wire, why: Why) {
    const was = this.houses.map((h) => h.lit);
    this.wires = this.wires.filter((x) => x !== w);
    this.settle(why, was);
  }
  /** Watts of everything that runs in a house now. */
  need(pole: number) {
    const h = this.houses[pole],
      w = machines.watts;
    if (!h.awake || h.gone) return 0;
    let sum = P.houseLamps * (this.has('led') ? w.led : w.bulb) + w.fan;
    for (const d of h.on) sum += w[d.what];
    if (h.wedding) sum += w.lights * 6 + w.sound;
    return sum;
  }
  get sources() {
    return this.has('second') ? [SOURCE, SECOND] : [SOURCE];
  }
  /** Solve the street and see who has light. */
  private settle(why: Why, was = this.houses.map((h) => h.lit)) {
    const all: Branch[] = [],
      perKm = this.has('thick') ? P.thickWireResistancePerKm : P.wireResistancePerKm;
    for (const s of this.sources)
      all.push({ id: `s${s}`, a: EARTH, b: `p${s}`, ohms: P.supplyPhaseResistance / 4, emf: P.supplyVoltage });
    for (const w of this.wires)
      if (!w.wait && !w.off)
        // there and back
        all.push({
          id: `w${w.way}`,
          a: `p${WAYS[w.way][0]}`,
          b: `p${WAYS[w.way][1]}`,
          ohms: (2 * long(w.way) * perKm) / 1000,
        });
    for (const i of HOUSES) {
      const n = this.need(i);
      if (n) all.push({ id: `h${i}`, a: `p${i}`, b: EARTH, ohms: P.supplyVoltage ** 2 / n });
    }
    const { volts, amps } = solve(all, P.strayLeakageConductance);
    for (const w of this.wires) {
      const now = amps[`w${w.way}`] ?? 0;
      w.amps = Math.abs(now);
      if (w.amps > 0.05) w.dir = Math.sign(now);
    }
    for (const i of HOUSES) {
      const h = this.houses[i],
        share = (volts[`p${i}`] ?? 0) / P.supplyVoltage;
      h.share = h.awake && !h.gone ? share : 0;
      h.lit = h.share >= P.weakShare;
      if (h.lit && !was[i]) this.light(i);
      if (!h.lit && was[i] && !h.gone) {
        h.why = why;
        h.on = [];
        this.events.push({ type: 'dark', pole: i });
        if (why !== 'taken') this.calm();
      }
    }
  }
  /** The party is over for the moment. */
  private calm() {
    this.party = 1;
    this.happy = 0;
    this.full = false;
  }
  private light(pole: number) {
    this.chain++;
    this.since = 0;
    this.lights++;
    const points = RULES.points.lit * this.chain;
    this.score += points;
    this.events.push({ type: 'lit', pole, chain: this.chain, points });
  }
  /** Houses that have light only through this wire, for the story at the end. */
  behind(way: number) {
    const reach = (skip: number) => {
        const seen = new Set(this.sources),
          list = [...seen];
        for (let p = list.pop(); p !== undefined; p = list.pop())
          for (const w of this.wires) {
            if (w.way === skip || w.wait || w.off) continue;
            const [a, b] = WAYS[w.way],
              q = a === p ? b : b === p ? a : -1;
            if (q >= 0 && !seen.has(q)) {
              seen.add(q);
              list.push(q);
            }
          }
        return seen;
      },
      with_ = reach(-1),
      without = reach(way);
    return [...with_].filter((p) => !without.has(p) && this.houses[p].awake && !this.houses[p].gone).length;
  }
  private switchOn(pole: number, what: Device) {
    const h = this.houses[pole];
    if (!h.lit || h.on.some((d) => d.what === what)) return;
    h.on.push({ what, left: RULES.runs[what] * (0.8 + 0.4 * this.rand()) });
    this.events.push({ type: 'on', pole, what });
  }
  private twist(twist: Twist, part: number, from: number, then: () => void) {
    const key = `${twist}${part}`;
    if (!this.plan.twists.includes(twist) || this.told.has(key) || this.time < from * this.plan.length) return;
    this.told.add(key);
    this.events.push({ type: 'twist', twist, part });
    then();
  }
  private twists() {
    const lit = () => HOUSES.filter((i) => this.houses[i].lit);
    // the match begins: every television. Six runs on the last ball: everybody makes tea
    this.twist('cricket', 0, 0.25, () => lit().forEach((i) => this.switchOn(i, 'tv')));
    this.twist('cricket', 1, 0.62, () =>
      this.shuffle(lit())
        .slice(0, Math.ceil(lit().length * 0.5))
        .forEach((i) => this.switchOn(i, 'kettle')),
    );
    for (const [part, at] of [0.3, 0.6].entries())
      this.twist('rain', part, at, () => {
        const w = this.shuffle(this.wires.filter((x) => !x.wait && !x.off && x.amps > 0.1))[0];
        if (!w) return;
        const houses = this.behind(w.way),
          watts = w.amps * P.supplyVoltage;
        this.events.push({ type: 'storm', way: w.way, watts, houses });
        this.mishap ??= houses ? { why: 'storm', watts, houses } : null;
        this.left++; // the wire is only torn off, it can be used again
        this.drop(w, 'storm');
      });
    for (const [part, at] of [0.2, 0.5].entries())
      this.twist('hot', part, at, () =>
        this.shuffle(lit())
          .slice(0, 2 + part)
          .forEach((i) => this.switchOn(i, 'cooler')),
      );
    this.twist('wedding', 0, 0.05, () => {});
  }
  step(dt: number) {
    if (this.state !== 'night' || this.still) return;
    const pace = this.full && this.wires.every((w) => w.heat < 0.8) ? RULES.rush : 1;
    this.time += dt * pace;
    this.since += dt;
    for (const o of this.order) if (o.at && this.time >= o.at) this.wake(o.pole);
    this.twists();
    for (const i of HOUSES) {
      const h = this.houses[i];
      for (const d of h.on) d.left -= dt;
      h.on = h.on.filter((d) => d.left > 0);
      if (h.lit && !h.on.length && this.rand() < this.plan.hunger * dt) {
        const { own } = this.plan;
        this.switchOn(i, own[Math.floor(this.rand() * own.length)]);
      }
    }
    for (const w of this.wires) w.wait = Math.max(0, w.wait - dt);
    this.settle('slow');
    this.heat(dt);
    this.patience(dt);
    const awake = HOUSES.filter((i) => this.houses[i].awake && !this.houses[i].gone),
      good = awake.filter((i) => this.houses[i].lit && this.houses[i].share >= P.workingShare);
    this.score += RULES.points.glad * good.length * this.party * dt * pace;
    if (awake.length && good.length === awake.length) {
      if (!this.full) this.events.push({ type: 'full' });
      this.full = true;
      this.happy += dt;
      this.party = Math.min(RULES.partyTop, 1 + Math.floor(this.happy / RULES.party));
    } else this.full = false;
    if (this.time >= this.plan.length && this.hearts > 0) {
      this.state = 'dawn';
      this.events.push({ type: 'dawn' });
    }
  }
  private heat(dt: number) {
    for (const w of [...this.wires]) {
      const load = w.amps / this.most;
      w.heat += ((load * load - w.heat) * dt) / P.streetWireHeatTime;
      const watts = w.amps * P.supplyVoltage;
      if (!w.hot && w.heat > 1) {
        w.hot = true;
        this.events.push({ type: 'hot', way: w.way, watts, houses: this.behind(w.way) });
      } else if (w.hot && w.heat < 0.9 && load < 1) {
        w.hot = false;
        this.score += RULES.points.saved;
        this.events.push({ type: 'saved', way: w.way, watts, houses: 0 });
      }
      if (w.heat < P.streetWireBurnHeat) continue;
      const houses = this.behind(w.way);
      if (houses && (this.mishap?.why !== 'burn' || watts > this.mishap.watts)) this.mishap = { why: 'burn', watts, houses };
      if (this.has('breaker')) {
        const was = this.houses.map((h) => h.lit);
        w.off = true;
        w.hot = false;
        this.events.push({ type: 'trip', way: w.way, watts, houses });
        this.settle('burn', was);
      } else {
        this.events.push({ type: 'burn', way: w.way, watts, houses });
        this.drop(w, 'burn');
      }
    }
  }
  private patience(dt: number) {
    const k = this.has('battery') ? 0.6 : 1;
    for (const i of HOUSES) {
      const h = this.houses[i];
      if (!h.awake || h.gone) continue;
      if (h.lit && h.share >= P.workingShare) {
        h.wait = Math.max(0, h.wait - dt * 0.5);
        continue;
      }
      if (h.lit) h.why = 'weak';
      h.wait += (dt / this.plan.patience) * k * (h.lit ? RULES.weak : 1);
      if (h.wait < 1) continue;
      h.gone = true;
      h.lit = false;
      h.on = [];
      this.hearts--;
      this.calm();
      this.events.push({ type: 'heart', pole: i });
      this.story = this.mishap ?? { why: h.why, watts: 0, houses: 1 };
      if (this.hearts <= 0) {
        this.state = 'over';
        this.events.push({ type: 'over' });
        return;
      }
    }
  }
  /** What can be chosen in the morning: two different gifts, and never one that is of no more use. */
  offers(): Gift[] {
    const open = GIFTS.filter((g) => AGAIN.includes(g) || !this.has(g)),
      late = this.n < 2 ? open.filter((g) => g !== 'second' && g !== 'breaker') : open;
    return this.shuffle(late).slice(0, 2);
  }
  next(g: Gift) {
    if (this.state !== 'dawn') return;
    this.gifts.push(g);
    this.n++;
    this.start();
  }
}
