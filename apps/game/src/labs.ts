import { P } from '../../../packages/circuit/parameters';
import { solve, type Branch } from '../../../packages/circuit/solver';
import { phasors } from './circuit';
import machines from './machines.json';

/** The experiments: what is on the practice board and in the seven other places, and what the circuit makes of it. No pictures here. */
export const LABS = [
  'glow',
  'through',
  'bell',
  'birds',
  'danger',
  'two',
  'fuse',
  'hungry',
  'break',
  'dynamo',
  'magnet',
  'hands',
  'winch',
] as const;
export type Lab = (typeof LABS)[number];
/** The photograph an experiment happens in; all others are done on the practice board. */
export type Room = 'lab' | 'through' | 'broken' | 'birds' | 'meter' | 'crank' | 'yard' | 'danger';
const ROOMS: Partial<Record<Lab, Room>> = {
  through: 'through',
  break: 'broken',
  birds: 'birds',
  hungry: 'meter',
  dynamo: 'crank',
  magnet: 'yard',
  danger: 'danger',
};
export const roomOf = (l: Lab): Room => ROOMS[l] ?? 'lab';

// ---------- the practice board ----------
export const KINDS = ['bulb', 'button', 'switch', 'bell', 'motor', 'fuse', 'led'] as const;
export type Kind = (typeof KINDS)[number];
export const SLOTS = ['a', 'b', 'c', 'd', 'm'] as const;
export type Slot = (typeof SLOTS)[number];
/** A brass post: `+` and `-` belong to the battery, `a0` is the left and `a1` the right post of the part at place a. */
export type Post = '+' | '-' | `${Slot}${0 | 1}`;
export type Wire = readonly [Post, Post];
export interface Bench {
  parts: Partial<Record<Slot, Kind>>;
  wires: Wire[];
  /** A pressed button, a closed switch, a lamp taken out, a melted fuse. */ acted: Partial<Record<Slot, boolean>>;
}
export interface Reading {
  /** Voltage on each part as a share of 6 volts. Negative: the power runs from its right post to its left one. */
  share: Partial<Record<Slot, number>>;
  /** Current in each wire, from its first post to its second. */ amps: number[];
  /** What the battery gives, in amperes. */ battery: number;
}
export const FULL = 4 * P.cellVoltage;
const AMPS: Partial<Record<Kind, number>> = {
  bulb: P.benchLampAmps,
  motor: P.benchMotorAmps,
  bell: P.benchBellAmps,
  led: P.benchLedAmps,
};
/** Every part that is not a button, switch or fuse does something when it has power. */
export const works = (k: Kind) => k in AMPS;
const slots = (b: Bench) => SLOTS.filter((s) => b.parts[s]);

/** What flows on the board as it is now. */
export function read(b: Bench): Reading {
  const leds = new Map(
    slots(b)
      .filter((s) => b.parts[s] === 'led')
      .map((s) => [s, true]),
  );
  for (let round = 0; ; round++) {
    const net: Branch[] = [
      { id: 'battery', a: '-', b: '+', ohms: 4 * P.cellResistance, emf: FULL },
      ...b.wires.map(([a, c], i) => ({ id: `wire ${i}`, a, b: c, ohms: P.benchWireResistance })),
    ];
    for (const s of slots(b)) {
      const k = b.parts[s]!,
        acted = !!b.acted[s],
        add = (ohms: number) => net.push({ id: s, a: `${s}0`, b: `${s}1`, ohms });
      if (k === 'button' || k === 'switch') {
        if (acted) add(P.contactResistance);
      } else if (k === 'fuse') {
        if (!acted) add(P.benchFuseResistance);
      } else if (k === 'led') {
        if (leds.get(s)) add(FULL / AMPS.led!);
      } else if (!(k === 'bulb' && acted)) add(FULL / AMPS[k]!);
    }
    const { volts, amps } = solve(net, P.strayLeakageConductance),
      over = (s: Slot) => (volts[`${s}0`] ?? 0) - (volts[`${s}1`] ?? 0);
    // an LED lets the power through from left to right only: try until every one of them agrees with its voltage
    const wrong = [...leds].filter(([s, open]) => (open ? over(s) < -1e-6 : over(s) > 1e-3));
    if (wrong.length && round < 12) {
      for (const [s, open] of wrong) leds.set(s, !open);
      continue;
    }
    return {
      share: Object.fromEntries(slots(b).map((s) => [s, id(amps, s) ? over(s) / FULL : 0])),
      amps: b.wires.map((_, i) => amps[`wire ${i}`]),
      battery: Math.abs(amps.battery),
    };
  }
}
const id = (amps: Record<string, number>, s: string) => Math.abs(amps[s] ?? 0) > 1e-6;
/** The same board after the fuses that carry too much have melted. */
export function melt(b: Bench): Slot[] {
  const r = read(b);
  return slots(b).filter(
    (s) => b.parts[s] === 'fuse' && !b.acted[s] && Math.abs((r.share[s] ?? 0) * FULL) / P.benchFuseResistance > P.benchFuseAmps,
  );
}
export const isShort = (r: Reading) => r.battery >= P.benchShortAmps;
/** Does this part do something? 0 is nothing, 1 is weak, 2 is full power. */
export const alive = (r: Reading, s: Slot) => {
  const v = Math.abs(r.share[s] ?? 0);
  return v >= P.workingShare ? 2 : v >= P.benchGlowShare ? 1 : 0;
};
const withActed = (b: Bench, acted: Bench['acted']): Bench => ({ ...b, acted: { ...b.acted, ...acted } });
const runs = (b: Bench, s: Slot) => alive(read(b), s) > 0;
/** Which posts are joined by wires: the same number means the same piece of metal. */
export function nets(wires: readonly Wire[]) {
  const of = new Map<string, number>();
  let next = 0;
  for (const [a, b] of wires) {
    const x = of.get(a) ?? next++,
      y = of.get(b) ?? x;
    of.set(a, x);
    for (const [p, n] of of) if (n === y) of.set(p, x);
    of.set(b, x);
  }
  return (p: string) => of.get(p) ?? -1 - [...'+-abcdm01'].reduce((n, c) => (p.includes(c) ? n * 9 + c.charCodeAt(0) : n), 1);
}
export const joined = (wires: readonly Wire[], a: Post, b: Post) => a === b || nets(wires)(a) === nets(wires)(b);

/** What the player should do next, for the hand that shows the way. */
export type Goal = { wire: Wire } | { cut: Wire } | { tap: Slot };
export interface Stepped {
  done: (b: Bench, r: Reading, lift: number) => boolean;
  /** One way to get there. */ goal: Wire[] | { tap: Slot } | { cut: true };
}
export interface Quest {
  parts: Bench['parts'];
  steps: Stepped[];
}
/** The motor pulls the bucket up when the power enters at its left post. */
export const QUESTS: Partial<Record<Lab, Quest>> = {
  glow: {
    parts: { m: 'bulb' },
    steps: [
      {
        done: (_, r) => alive(r, 'm') > 0,
        goal: [
          ['+', 'm1'],
          ['-', 'm0'],
        ],
      },
      { done: (_, r) => !alive(r, 'm'), goal: { cut: true } },
      {
        done: (_, r) => alive(r, 'm') > 0,
        goal: [
          ['+', 'm1'],
          ['-', 'm0'],
        ],
      },
    ],
  },
  bell: {
    parts: { a: 'bell', b: 'button' },
    steps: [
      {
        done: (b) => !runs(withActed(b, { b: false }), 'a') && runs(withActed(b, { b: true }), 'a'),
        goal: [
          ['+', 'b1'],
          ['b0', 'a1'],
          ['-', 'a0'],
        ],
      },
      { done: (_, r) => alive(r, 'a') > 0, goal: { tap: 'b' } },
    ],
  },
  two: {
    parts: { a: 'bulb', b: 'bulb' },
    steps: [
      {
        done: (_, r) => !!alive(r, 'a') && !!alive(r, 'b'),
        goal: [
          ['+', 'b1'],
          ['b0', 'a1'],
          ['-', 'a0'],
        ],
      },
      {
        done: (_, r) => alive(r, 'a') === 2 && alive(r, 'b') === 2,
        goal: [
          ['+', 'b1'],
          ['b1', 'a1'],
          ['a0', 'b0'],
          ['-', 'a0'],
        ],
      },
      { done: (b, r) => !!b.acted.a !== !!b.acted.b && !!(alive(r, 'a') + alive(r, 'b')), goal: { tap: 'a' } },
    ],
  },
  fuse: {
    parts: { a: 'fuse', b: 'bulb' },
    steps: [
      {
        done: (b, r) => alive(r, 'b') > 0 && !runs(withActed(b, { a: true }), 'b'),
        goal: [
          ['+', 'b1'],
          ['b0', 'a1'],
          ['-', 'a0'],
        ],
      },
      { done: (b) => !!b.acted.a, goal: [['b0', 'b1']] },
      { done: (b) => !melt(withActed(b, { a: false })).length, goal: { cut: true } },
      { done: (b, r) => !b.acted.a && alive(r, 'b') > 0, goal: { tap: 'a' } },
    ],
  },
  hands: {
    parts: { m: 'motor', c: 'button', d: 'button' },
    steps: [
      {
        done: (b) => {
          const on = (c: boolean, d: boolean) => runs(withActed(b, { c, d }), 'm');
          return on(true, true) && !on(true, false) && !on(false, true) && !on(false, false);
        },
        goal: [
          ['+', 'd1'],
          ['d0', 'c1'],
          ['c0', 'm0'],
          ['-', 'm1'],
        ],
      },
      { done: (_, r) => alive(r, 'm') > 0, goal: { tap: 'c' } },
    ],
  },
  winch: {
    parts: { m: 'motor' },
    steps: [
      {
        done: (_, __, lift) => lift >= 1,
        goal: [
          ['+', 'm0'],
          ['-', 'm1'],
        ],
      },
      {
        done: (_, __, lift) => lift <= 0,
        goal: [
          ['+', 'm1'],
          ['-', 'm0'],
        ],
      },
    ],
  },
};
/** The next wire, tap or cut on the way to the goal. */
export function advise(b: Bench, step: Stepped): Goal | null {
  const { goal } = step;
  if ('tap' in goal) return { tap: goal.tap };
  if ('cut' in goal) return b.wires.length ? { cut: b.wires[b.wires.length - 1] } : null;
  const want = nets(goal),
    odd = b.wires.find(([x, y]) => want(x) !== want(y));
  if (odd && !(goal.length === 1)) return { cut: odd };
  const missing = goal.find(([x, y]) => !joined(b.wires, x, y));
  return missing ? { wire: missing } : null;
}

// ---------- your own practice board: things to discover ----------
export const SECRETS = [
  'light',
  'dim',
  'bright',
  'switched',
  'ring',
  'oneway',
  'blocked',
  'turn',
  'back',
  'pop',
  'both',
  'either',
] as const;
export type Secret = (typeof SECRETS)[number];
/** What this board shows right now. `turned`: a motor ran in this direction before. */
export function found(b: Bench, r: Reading, turned: number): Secret[] {
  const out: Secret[] = [],
    all = slots(b),
    of = (k: Kind) => all.filter((s) => b.parts[s] === k),
    bulbs = of('bulb').filter((s) => !b.acted[s]),
    keys = [...of('switch'), ...of('button')],
    busy = all.filter((s) => works(b.parts[s]!) && alive(r, s));
  if (bulbs.some((s) => alive(r, s) === 2)) out.push('light');
  if (bulbs.filter((s) => alive(r, s) === 1).length > 1) out.push('dim');
  if (bulbs.filter((s) => alive(r, s) === 2).length > 1) out.push('bright');
  if (of('led').some((s) => alive(r, s))) out.push('oneway');
  // the LED sits the wrong way round: turned over, it would light
  if (of('led').some((s) => !alive(r, s) && alive(read(flip(b, s)), s))) out.push('blocked');
  if (of('motor').some((s) => alive(r, s))) out.push('turn');
  if (of('motor').some((s) => alive(r, s) && turned && Math.sign(r.share[s]!) !== turned)) out.push('back');
  if (of('fuse').some((s) => b.acted[s])) out.push('pop');
  const without = (s: Slot, machine: Slot) => runs(withActed(b, { [s]: false }), machine);
  if (of('switch').some((s) => b.acted[s] && busy.some((m) => !without(s, m)))) out.push('switched');
  if (of('button').some((s) => b.acted[s] && busy.some((m) => b.parts[m] === 'bell' && !without(s, m)))) out.push('ring');
  for (let i = 0; i < keys.length; i++)
    for (let j = i + 1; j < keys.length; j++)
      for (const m of busy) {
        const on = (x: boolean, y: boolean) => runs(withActed(b, { [keys[i]]: x, [keys[j]]: y }), m);
        if (!on(true, true) || on(false, false)) continue;
        if (!on(true, false) && !on(false, true)) out.push('both');
        if (on(true, false) && on(false, true)) out.push('either');
      }
  return [...new Set(out)];
}
const flip = (b: Bench, s: Slot): Bench => {
  const turn = (p: Post) => (p === `${s}0` ? (`${s}1` as Post) : p === `${s}1` ? (`${s}0` as Post) : p);
  return { ...b, wires: b.wires.map(([x, y]) => [turn(x), turn(y)] as const) };
};

// ---------- what lets the power through? ----------
export const THINGS = ['spoon', 'comb', 'bangle', 'stick', 'key', 'glass', 'pin', 'eraser'] as const;
export type Thing = (typeof THINGS)[number];
const METAL: Thing[] = ['spoon', 'key', 'bangle', 'pin'];
/** The lamp with this thing between the two clips, as a share of its full voltage. */
export function through(t: Thing | null): number {
  const net: Branch[] = [
    { id: 'battery', a: '-', b: '+', ohms: 4 * P.cellResistance, emf: FULL },
    { id: 'lamp', a: '+', b: 'x', ohms: FULL / P.benchLampAmps },
  ];
  if (t) net.push({ id: 'thing', a: 'x', b: '-', ohms: METAL.includes(t) ? P.metalPieceResistance : P.insulatorResistance });
  return (Math.abs(solve(net, P.strayLeakageConductance).amps.lamp) * (FULL / P.benchLampAmps)) / FULL;
}

// ---------- the hidden break ----------
/** Nine posts one after another, from plus to the lamp. Piece i lies between post i and post i + 1. */
export const PIECES = 8;
/** What the tester shows at a post when piece `broken` is cut inside: the share of the battery's voltage. */
export function probe(post: number, broken: number): number {
  const net: Branch[] = [
    { id: 'battery', a: '-', b: 'p0', ohms: 4 * P.cellResistance, emf: FULL },
    { id: 'lamp', a: `p${PIECES}`, b: '-', ohms: FULL / P.benchLampAmps },
    { id: 'tester', a: `p${post}`, b: '-', ohms: P.testerResistance },
  ];
  for (let i = 0; i < PIECES; i++)
    if (i !== broken) net.push({ id: `piece ${i}`, a: `p${i}`, b: `p${i + 1}`, ohms: P.benchWireResistance });
  return (Math.abs(solve(net, P.strayLeakageConductance).amps.tester) * P.testerResistance) / FULL;
}

// ---------- birds on the wires ----------
/** What a bird touches: one of the three live wires, or the iron pole, which stands in the earth. */
export type Touch = 0 | 1 | 2 | 'pole';
/** Voltage between the two places a bird touches. */
export function across(a: Touch, b: Touch): number {
  const node = (t: Touch) => (t === 'pole' ? 'pole' : `wire ${t}`),
    { volt } = phasors([
      ...[0, 1, 2].map((i) => ({
        id: `street ${i}`,
        a: '0',
        b: `wire ${i}`,
        ohms: P.supplyPhaseResistance,
        emf: P.supplyVoltage,
        turn: (-i * 2 * Math.PI) / 3,
      })),
      { id: 'iron', a: 'pole', b: '0', ohms: P.earthElectrodeResistance },
    ]),
    [p, q] = [volt(node(a)), volt(node(b))];
  return Math.hypot(p[0] - q[0], p[1] - q[1]);
}
export const struck = (a: Touch, b: Touch) => across(a, b) > P.touchVoltageLimit;

// ---------- hungry machines ----------
export const HUNGRY = ['led', 'fan', 'tv', 'mixer', 'iron', 'kettle'] as const;
export type Machine = (typeof HUNGRY)[number];
export const watts = (m: Machine) => machines.watts[m];
/** One unit is 1000 watts for one hour. So long does it last. */
export const hoursPerUnit = (w: number) => 1000 / w;

// ---------- the hand dynamo ----------
export interface Crank {
  /** Turns a second. */ speed: number;
  /** How bright each lamp is, as a share of its full voltage. */ share: number;
}
/** Voltage on each of `lamps` lamps side by side, as a share of what they need. */
export function dynamo(speed: number, lamps: number): number {
  const lamp = FULL / P.dynamoLampAmps;
  if (!lamps || speed < 1e-6) return 0;
  const { volts } = solve(
    [
      { id: 'dynamo', a: '0', b: 'x', ohms: P.dynamoResistance, emf: P.dynamoVoltsPerTurn * speed },
      ...Array.from({ length: lamps }, (_, i) => ({ id: `lamp ${i}`, a: 'x', b: '0', ohms: lamp })),
    ],
    P.strayLeakageConductance,
  );
  return volts.x / FULL;
}
/** One moment of the wheel. `finger`: how fast the finger goes round, or null when it has let go. More lamps take more work out of the wheel. */
export function spin(c: Crank, finger: number | null, lamps: number, dt: number): Crank {
  const lamp = FULL / P.dynamoLampAmps,
    emf = P.dynamoVoltsPerTurn * c.speed,
    power = lamps ? emf ** 2 / (P.dynamoResistance + lamp / lamps) : 0,
    pull = finger === null ? 0 : P.dynamoGrip * (finger - c.speed),
    // work per second = inertia x speed x change of speed, so everything is divided by the speed
    brake = c.speed > 0.01 ? power / c.speed : 0,
    speed = Math.max(0, c.speed + ((pull - brake - P.dynamoFriction * c.speed) / P.dynamoInertia) * dt);
  return { speed, share: dynamo(speed, lamps) };
}

// ---------- the magnet ----------
export const IRON = ['nut', 'can', 'gear', 'spanner'] as const;
export const OTHER = ['copper', 'tap', 'bottle'] as const;
export type Scrap = (typeof IRON)[number] | (typeof OTHER)[number];
export const sticks = (s: Scrap) => (IRON as readonly string[]).includes(s);

// ---------- five dangers in a room ----------
export const DANGERS = ['socket', 'shirt', 'plugs', 'rod', 'joint'] as const;
export type Danger = (typeof DANGERS)[number];
