import { P } from '../../../packages/circuit/parameters';
import { isLeak, isShortCircuit } from '../../../packages/circuit/protection';
import { solve } from '../../../packages/circuit/solver';
import type { Level, Miss, Part, Placed, Result, State } from './levels';

export const ready = (l: Level, placed: Placed) => l.holes.every((h) => Object.values(placed).includes(h.id));

/** Alternating voltages that are turned against each other: solved twice, once for each of the two directions they are drawn in. */
export function phasors(parts: Part[]) {
  const along = (f: (turn: number) => number) =>
    solve(
      parts.map(({ turn = 0, emf, ...b }) => (emf === undefined ? b : { ...b, emf: emf * f(turn) })),
      P.strayLeakageConductance,
    );
  const x = along(Math.cos),
    y = parts.some((b) => b.turn) ? along(Math.sin) : null;
  return {
    volt: (n: string) => [x.volts[n] ?? 0, y?.volts[n] ?? 0],
    amp: (id: string) => [x.amps[id] ?? 0, y?.amps[id] ?? 0],
  };
}
const long = ([x, y]: number[]) => Math.hypot(x, y),
  sum = (vs: number[][]) => vs.reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0]);
/** Resistance of a wire on its way, and of its two ends. */
const wireOhms = (metres: number, thin: boolean) =>
  P.contactResistance + (metres / 1000) * (thin ? P.wireResistancePerKm : P.thickWireResistancePerKm);

function measure(l: Level, placed: Placed, state: State) {
  const node = Object.fromEntries(l.holes.map((h) => [h.id, h.node])),
    used = l.plugs.filter((p) => placed[p.id]),
    net = l.net(state);
  const { volt, amp } = phasors([
    ...net,
    ...l.loads.map((m) => ({ id: m.id, a: m.a, b: m.b, ohms: m.volts ** 2 / m.watts })),
    ...used.map((p) => ({
      id: `wire ${p.id}`,
      a: p.from,
      b: node[placed[p.id]],
      ohms: wireOhms(p.metres ?? 0, p.size === 'thin'),
    })),
  ]);
  const between = (a: string, b: string) => {
      const [p, q] = [volt(a), volt(b)];
      return Math.hypot(p[0] - q[0], p[1] - q[1]);
    },
    wire = (id: string) => amp(`wire ${id}`),
    sources = net.filter((b) => b.emf).map((b) => amp(b.id)),
    grounded = net.some((b) => b.id === 'neutral');
  const shares = l.loads.map((m) => between(m.a, m.b) / m.volts);
  let backwards = false;
  if (l.motor) {
    const [u, v] = l.motor.map((n) => volt(n));
    backwards = u[0] * v[1] - u[1] * v[0] > 0; // the second phase must come after the first
  }
  return {
    short: sources.some((i) => isShortCircuit(long(i))),
    body: l.holes.some((h) => h.node === 'a.E') ? long(volt('a.E')) : 0,
    /** Whatever goes out and does not come back on black has found another way. */
    leak: grounded && isLeak(long(sum([...sources, amp('neutral')])), 0),
    guard: net.some((b) => b.id === 'guard L') && isLeak(long(sum([amp('guard L'), amp('guard N')])), 0),
    burn: used.some((p) => p.size === 'thin' && long(wire(p.id)) > P.thinWireAmps),
    /** Which breaker carries too much. */
    over: l.breakers.findIndex(
      (b) => (b.wires ? long(sum(b.wires.map(wire))) : Math.max(0, ...sources.map(long))) > b.amps * P.mcbThermalPickup,
    ),
    shares,
    works: shares.map((s) => s >= P.workingShare),
    /** Live even at the side that should be at rest. */
    swapped: l.loads.some((m) => m.rest && long(volt(m.rest)) > P.touchVoltageLimit),
    backwards,
    /** Current in each loose wire, positive from its fixed end to its plug. In three phases only its size is known. */
    wires: Object.fromEntries(
      used.map((p) => {
        const [x, y] = wire(p.id),
          size = Math.hypot(x, y);
        return [p.id, y ? (p.colour === 'N' ? -size : size) : x];
      }),
    ) as Record<string, number>,
    watts: l.loads.reduce((w, m, i) => w + shares[i] ** 2 * m.watts, 0),
  };
}
type Look = ReturnType<typeof measure>;
const fault = (s: Look): Miss | null =>
  s.short
    ? 'boom'
    : s.body > P.touchVoltageLimit
      ? 'zap'
      : s.leak || s.guard
        ? 'trip'
        : s.burn
          ? 'burn'
          : s.shares.some((v) => v >= P.lampBurnShare)
            ? 'pop'
            : s.over >= 0
              ? 'over'
              : null;

/** One moment after the power has come on. */
export interface Moment {
  /** The button that has to be pressed to get here. */ press?: string;
  state: State;
  /** Does everything run now? */ runs: boolean;
  /** What each machine gets, as a share of what it needs. */ shares: number[];
  /** Current in every wire, in amperes, from the fixed end to the plug. */ amps: Record<string, number>;
  watts: number;
  /** The breaker that fell because too much hangs on it. */ over: number;
  /** Only the last moment has one. */ result?: Result;
}
/**
 * What happens on this board from the moment the power comes on, until something goes wrong or everything is done.
 * The circuit decides; nothing here looks at the right answer.
 */
export function play(l: Level, placed: Placed): Moment[] {
  const out: Moment[] = [];
  let state: State = l.start?.find((s) => measure(l, placed, s).works.every(Boolean)) ?? l.start?.[0] ?? {},
    swapped = false;
  for (const step of l.steps) {
    state = step.to(state);
    let s = measure(l, placed, state);
    const opened = s.guard;
    let result: Miss | null = null;
    if (opened) {
      // the safety switch lets go; whatever still runs is not behind it
      state = { ...state, open: 1 };
      const wires = s.wires;
      s = { ...measure(l, placed, state), wires };
      if (!state.test) result = 'trip';
    }
    swapped ||= s.swapped;
    result ??= fault(s);
    if (!result) {
      if (!step.run) result = s.works.some(Boolean) ? step.miss : null;
      else if (!s.works.every(Boolean)) result = s.shares.every((v) => v >= P.weakShare) ? 'weak' : step.miss;
      else if (s.backwards) result = 'back';
    }
    const moment: Moment = {
      press: step.press,
      state,
      runs: s.works.every(Boolean),
      shares: s.shares,
      amps: s.wires,
      watts: s.watts,
      over: s.over,
    };
    out.push(moment);
    if (result) {
      moment.result = result;
      return out;
    }
  }
  out[out.length - 1].result = swapped ? 'swap' : 'win';
  return out;
}
export const judge = (l: Level, placed: Placed): Result => play(l, placed).at(-1)!.result!;

// ---------- what is right, worked out by trying ----------
/** Every way to fill all the terminals. Wires that are given stay where they are. */
export function* fills(l: Level, placed: Placed = l.given): Generator<Placed> {
  const h = l.holes.find((x) => !Object.values(placed).includes(x.id));
  if (!h) {
    yield placed;
    return;
  }
  for (const p of l.plugs) if (!placed[p.id]) yield* fills(l, { ...placed, [p.id]: h.id });
}
const known = new WeakMap<Level, Placed[]>();
/** All wirings that the circuit accepts. First those where every colour goes to its own colour. */
export function right(l: Level): Placed[] {
  let all = known.get(l);
  if (!all) {
    const colours = (placed: Placed) =>
      l.plugs.filter((p) => placed[p.id] && l.holes.find((h) => h.id === placed[p.id])!.want === p.colour).length;
    all = [...fills(l)].filter((p) => judge(l, p) === 'win').sort((a, b) => colours(b) - colours(a));
    known.set(l, all);
  }
  return all;
}
const off = (placed: Placed, goal: Placed) => Object.keys(placed).filter((id) => placed[id] !== goal[id]);
/** The right wiring that is nearest to this one. */
export const nearest = (l: Level, placed: Placed) =>
  right(l).reduce((a, b) => (off(placed, b).length < off(placed, a).length ? b : a));
/** Only for help after a mistake: the plugs that have to move. */
export const wrong = (l: Level, placed: Placed) => off(placed, nearest(l, placed));

// ---------- something to remember ----------
export interface Fact {
  volts: number;
  amps: number;
  watts: number;
  /** Three-phase: this much in each of three wires. */ phases: number;
}
/** What flows when everything runs, for the little sum on the last screen. */
export function fact(l: Level): Fact {
  const m = play(l, right(l)[0]).at(-1)!,
    phases = l.box === 'three' ? 3 : 1,
    volts = l.box === 'battery' ? 2 * P.batteryVoltage : P.supplyVoltage;
  const watts = l.loads.reduce((w, x) => w + x.watts, 0);
  return { volts, watts, phases, amps: m ? watts / volts / phases : 0 };
}
