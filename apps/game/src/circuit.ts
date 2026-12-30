import { P } from '../../../packages/circuit/parameters';
import { isLeak, isShortCircuit } from '../../../packages/circuit/protection';
import { EARTH, solve, type Branch } from '../../../packages/circuit/solver';
import machines from './machines.json';

/** Red carries power, black takes it back, green is earth. */
export type Colour = 'L' | 'N' | 'E';
export type Place = keyof typeof machines.watts;
type XY = [number, number];
export interface Hole {
  id: string;
  node: string;
  want: Colour;
  at: XY;
}
/** A wire that is already fixed at one end. The player only ever moves the loose plug. */
export interface Plug {
  id: string;
  colour: Colour;
  from: string;
  base: XY;
  rest: XY;
  thin?: boolean;
  goal?: string;
}
export interface Level {
  id: Place;
  machines: string[];
  earth: boolean;
  switched: boolean;
  holes: Hole[];
  plugs: Plug[];
}
/** Which hole each plug is in. */
export type Placed = Record<string, string>;
export type Result = 'win' | 'dark' | 'boom' | 'trip' | 'zap' | 'burn' | 'swap' | 'stuck';

/** The board, in units of 27.7 mm: supply box at the bottom, the machine's terminals at the top, a switch on the left. render/board.py builds the same board. */
export const BOARD = {
  box: { at: [0, 0.75], w: 3, h: 1.5 },
  row: 4.8,
  switch: { at: [-1.9, 3.75], in: [-2.35, 2.55], out: [-1.45, 2.55] },
} as const;
const ROW = BOARD.row,
  SW = BOARD.switch;
const spread = (n: number, gap: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap);

function make(id: Place, o: { order: Colour[]; sw?: boolean; heavy?: boolean; two?: boolean; fixed?: boolean }): Level {
  const { order, sw = false, heavy = false, two = false } = o;
  const xs = spread(order.length, two ? 1.3 : sw && order.length > 2 ? 1.4 : 1.55).map((x) => x + (sw ? 0.85 : 0)),
    seen: Record<string, number> = {};
  const holes: Hole[] = order.map((c, i) => {
    const k = (seen[c] = (seen[c] ?? 0) + 1);
    return { id: `a.${c}${k > 1 ? k : ''}`, node: `a.${c}`, want: c, at: [xs[i], ROW] };
  });
  if (sw) holes.push({ id: 's.in', node: 's.in', want: 'L', at: [...SW.in] });
  const plugs: Plug[] = [];
  const add = (p: Omit<Plug, 'base' | 'rest'> & { base?: XY; rest?: XY }) => plugs.push({ base: [0, 0], rest: [0, 0], ...p });
  add({ id: 'red', colour: 'L', from: 'src.L', goal: sw ? 's.in' : 'a.L' });
  if (heavy) add({ id: 'thin', colour: 'L', from: 'src.L', thin: true });
  if (!o.fixed) add({ id: 'black', colour: 'N', from: 'src.N', goal: 'a.N' });
  if (order.includes('E')) add({ id: 'green', colour: 'E', from: 'src.E', goal: 'a.E' });
  // the wires that come up out of the supply box
  const up = plugs.length,
    bx = spread(up, 0.5),
    rests: XY[] = sw
      ? ([
          [
            [0.1, 2.75],
            [1.6, 2.75],
          ],
          [
            [-0.1, 2.6],
            [1.15, 3.1],
            [2.35, 2.7],
          ],
          [
            [-0.35, 2.5],
            [0.75, 3.1],
            [1.8, 2.6],
            [2.7, 3.25],
          ],
        ][up - 2] as XY[])
      : up > 3
        ? [
            [-2.2, 3],
            [-0.75, 2.6],
            [0.75, 2.6],
            [2.2, 3],
          ]
        : spread(up, up > 2 ? 1.6 : 1.5).map((x) => [x, 2.9] as XY);
  plugs.forEach((p, i) => {
    p.base = [bx[i], 1.5];
    p.rest = rests[i];
  });
  if (sw) add({ id: 'loop', colour: 'L', from: 's.out', goal: 'a.L', base: [...SW.out], rest: [-0.5, 3.7] });
  if (two) {
    add({ id: 'red2', colour: 'L', from: 'b.L', goal: 'a.L', base: [-2.85, 6.6], rest: [-2.3, 3.3] });
    add({ id: 'black2', colour: 'N', from: 'b.N', goal: 'a.N', base: [2.85, 6.6], rest: [2.3, 3.3] });
  }
  return { id, machines: two ? ['a', 'b'] : ['a'], earth: order.includes('E'), switched: sw, holes, plugs };
}

export const LEVELS: Level[] = [
  { ...make('bulb', { order: ['L', 'N'], fixed: true }) },
  make('fan', { order: ['L', 'N'] }),
  make('tv', { order: ['N', 'L'] }),
  make('street', { order: ['N', 'L'], sw: true }),
  make('wash', { order: ['E', 'L', 'N'] }),
  make('lights', { order: ['L', 'N', 'L', 'N'], two: true }),
  make('sound', { order: ['N', 'L'], heavy: true }),
  make('pump', { order: ['L', 'E', 'N'], sw: true }),
  make('cooler', { order: ['N', 'E', 'L'], heavy: true }),
  make('wheel', { order: ['E', 'N', 'L'], sw: true, heavy: true }),
];
/** The first level has its black wire connected already, so there is one thing to do. */
export const GIVEN: Partial<Record<Place, Placed>> = { bulb: { black: 'a.N' } };
LEVELS[0].plugs.push({ id: 'black', colour: 'N', from: 'src.N', base: [0.25, 1.5], rest: [1, 2.9], goal: 'a.N' });
LEVELS[0].plugs[0].base = [-0.25, 1.5];
LEVELS[0].plugs[0].rest = [-0.9, 2.9];

export const ready = (l: Level, placed: Placed) => l.holes.every((h) => Object.values(placed).includes(h.id));

function measure(l: Level, placed: Placed, closed: boolean) {
  const node = Object.fromEntries(l.holes.map((h) => [h.id, h.node])),
    ohms = P.supplyVoltage ** 2 / machines.watts[l.id];
  const b: Branch[] = [
    { id: 'live', a: EARTH, b: 'src.L', ohms: P.supplyPhaseResistance, emf: P.supplyVoltage },
    { id: 'neutral', a: EARTH, b: 'src.N', ohms: P.supplyNeutralResistance },
    { id: 'earth', a: EARTH, b: 'src.E', ohms: P.earthElectrodeResistance },
  ];
  for (const m of l.machines) b.push({ id: m, a: `${m}.L`, b: `${m}.N`, ohms });
  if (l.switched && closed) b.push({ id: 'switch', a: 's.in', b: 's.out', ohms: P.contactResistance });
  for (const p of l.plugs)
    if (placed[p.id]) b.push({ id: `wire ${p.id}`, a: p.from, b: node[placed[p.id]], ohms: P.contactResistance });
  const { volts, amps } = solve(b, P.strayLeakageConductance),
    v = (n: string) => volts[n] ?? 0;
  return {
    live: amps.live,
    neutral: -amps.neutral,
    body: l.earth ? Math.abs(v('a.E')) : 0,
    works: l.machines.map((m) => Math.abs(v(`${m}.L`) - v(`${m}.N`)) >= P.supplyVoltage * P.workingShare),
    /** Live even at the side that should be at rest. */
    swapped: l.machines.some((m) => Math.abs(v(`${m}.N`)) > P.touchVoltageLimit),
    /** Current in each loose wire, positive from its fixed end to its plug. */
    wires: Object.fromEntries(l.plugs.filter((p) => placed[p.id]).map((p) => [p.id, amps[`wire ${p.id}`] ?? 0])) as Record<
      string,
      number
    >,
    thin: Math.max(0, ...l.plugs.filter((p) => p.thin && placed[p.id]).map((p) => Math.abs(amps[`wire ${p.id}`]))),
  };
}
type Fault = Exclude<Result, 'win'> | null;
const fault = (s: ReturnType<typeof measure>): Fault =>
  isShortCircuit(Math.abs(s.live))
    ? 'boom'
    : s.body > P.touchVoltageLimit
      ? 'zap'
      : isLeak(s.live, s.neutral)
        ? 'trip'
        : s.thin > P.thinWireAmps
          ? 'burn'
          : null;
/** What happens the moment the power comes on, before anyone presses the switch. */
export function atPowerOn(l: Level, placed: Placed): Fault {
  const s = measure(l, placed, false);
  return fault(s) ?? (s.works.some(Boolean) ? 'stuck' : null);
}
/** Power on, and the switch pressed if there is one. The circuit decides; nothing here looks at the right answer. */
export function judge(l: Level, placed: Placed): Result {
  const early = l.switched ? atPowerOn(l, placed) : null;
  if (early) return early;
  const on = measure(l, placed, true),
    bad = fault(on);
  if (bad) return bad;
  if (!on.works.every(Boolean)) return 'dark';
  return on.swapped || (l.switched && measure(l, placed, false).swapped) ? 'swap' : 'win';
}
/** The same job with the holes and plugs in other places, for the next night. */
export function remix(l: Level, night: number): Level {
  night %= 2; // each board was photographed with its terminals in two orders
  const row = l.holes.filter((h) => h.id !== 's.in'),
    up = l.plugs.filter((p) => p.from.startsWith('src'));
  const moved = <O>(xs: O[], x: O, by: number) => xs[(xs.indexOf(x) + by) % xs.length];
  return {
    ...l,
    holes: l.holes.map((h) => (row.includes(h) ? { ...h, at: moved(row, h, night).at } : h)),
    plugs: l.plugs.map((p) => (up.includes(p) ? { ...p, rest: moved(up, p, night).rest } : p)),
  };
}
/** Only for help after a mistake: the plugs that sit in a wrong hole. */
export const wrong = (l: Level, placed: Placed) =>
  l.plugs.filter((p) => placed[p.id] && l.holes.find((h) => h.id === placed[p.id])!.node !== p.goal).map((p) => p.id);

/** The current in every wire, in amperes, from the fixed end to the plug. `closed`: the wall switch is pressed. */
export const currents = (l: Level, placed: Placed, closed: boolean) => measure(l, placed, closed).wires;

// ---------- jobs ----------
export interface Job {
  n: number;
  level: Level;
  /** Which of the two photographed terminal orders. */ order: number;
  kind: 'wire' | 'repair';
  /** How the board looks when the player arrives. */ start: Placed;
  /** Plugs that cannot be moved. */ fixed: string[];
  symptom: Exclude<Result, 'win'> | null;
}
export interface Mistake {
  placed: Placed;
  result: Exclude<Result, 'win'>;
  moves: number;
}

/** Every way a careless electrician could have left this board: one or two plugs wrong, or one plug left loose. The circuit names the result. */
export function mistakes(l: Level): Mistake[] {
  const out: Mistake[] = [],
    add = (placed: Placed, moves: number) => {
      const result = judge(l, placed);
      if (result !== 'win') out.push({ placed, result, moves });
    };
  const fill = (i: number, placed: Placed) => {
    if (i === l.holes.length) {
      const moves = wrong(l, placed).length;
      if (moves) add({ ...placed }, moves);
      else
        for (const id of Object.keys(placed)) {
          const { [id]: _, ...rest } = placed;
          add(rest, 1);
        }
      return;
    }
    for (const p of l.plugs) if (!placed[p.id]) fill(i + 1, { ...placed, [p.id]: l.holes[i].id });
  };
  fill(0, {});
  return out.filter((m) => m.moves <= 2);
}
/** The same small number for the same job, so a job can be opened again. */
const pick = (n: number, of: number) => (Math.imul(n + 7, 2654435761) >>> 8) % of;
const plans = new Map<number, Mistake[]>();
/** The mistakes of one night, one for each place. Every kind of mistake gets its turn before one comes back. */
function plan(night: number): Mistake[] {
  const known = plans.get(night);
  if (known) return known;
  const used: Record<string, number> = {};
  const chosen = LEVELS.map((base, i) => {
    const all = mistakes(remix(base, night));
    const kinds = [...new Set(all.map((m) => m.result))].sort();
    const order = kinds.map((_, k) => kinds[(k + i + night) % kinds.length]);
    const kind = order.reduce((a, b) => ((used[b] ?? 0) < (used[a] ?? 0) ? b : a));
    used[kind] = (used[kind] ?? 0) + 1;
    const same = all.filter((m) => m.result === kind);
    // the first repair night has one mistake at a time where that is possible, later nights may have two
    const fewest = Math.min(...same.map((m) => m.moves));
    const pool = night === 1 ? same.filter((m) => m.moves === fewest) : same;
    return pool[pick(night * LEVELS.length + i, pool.length)];
  });
  plans.set(night, chosen);
  return chosen;
}
/** Job number n. The first night is wiring; from the second night on, somebody was there before and made a mistake. */
export function job(n: number): Job {
  const night = Math.floor(n / LEVELS.length);
  const base = LEVELS[n % LEVELS.length];
  const order = night % 2;
  const level = remix(base, order);
  if (!night) {
    const start = { ...GIVEN[level.id] };
    return { n, level, order, kind: 'wire', start, fixed: Object.keys(start), symptom: null };
  }
  const { placed, result } = plan(night)[n % LEVELS.length];
  return { n, level, order, kind: 'repair', start: { ...placed }, fixed: [], symptom: result };
}
