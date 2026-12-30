import { P } from '../../../packages/circuit/parameters';
import { isLeak, isShortCircuit } from '../../../packages/circuit/protection';
import { EARTH, solve, type Branch } from '../../../packages/circuit/solver';
import machines from './machines.json';

/** Red carries power, black takes it back, green is earth. */
export type Colour = 'L' | 'N' | 'E';
export type Place = keyof typeof machines.watts;
type XY = [number, number];
export interface Hole { id: string; node: string; want: Colour; at: XY }
/** A wire that is already fixed at one end. The player only ever moves the loose plug. */
export interface Plug { id: string; colour: Colour; from: string; base: XY; rest: XY; thin?: boolean; goal?: string }
export interface Level { id: Place; machines: string[]; earth: boolean; switched: boolean; holes: Hole[]; plugs: Plug[] }
/** Which hole each plug is in. */
export type Placed = Record<string, string>;
export type Result = 'win' | 'dark' | 'boom' | 'trip' | 'zap' | 'burn' | 'swap' | 'stuck';

const BOX = 1.75, ROW = 6.3;
const spread = (n: number, gap: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap);

function make(id: Place, o: { order: Colour[]; sw?: boolean; heavy?: boolean; two?: boolean; fixed?: boolean }): Level {
  const { order, sw = false, heavy = false, two = false } = o;
  const xs = spread(order.length, two ? 1.4 : 1.6), seen: Record<string, number> = {};
  const holes: Hole[] = order.map((c, i) => { const k = seen[c] = (seen[c] ?? 0) + 1; return { id: `a.${c}${k > 1 ? k : ''}`, node: `a.${c}`, want: c, at: [xs[i], ROW] }; });
  if (sw) holes.push({ id: 's.in', node: 's.in', want: 'L', at: [-2.1, 4.35] });
  const plugs: Plug[] = [];
  const add = (p: Omit<Plug, 'base' | 'rest'> & { base?: XY; rest?: XY }) => plugs.push({ base: [0, 0], rest: [0, 0], ...p });
  add({ id: 'red', colour: 'L', from: 'src.L', goal: sw ? 's.in' : 'a.L' });
  if (heavy) add({ id: 'thin', colour: 'L', from: 'src.L', thin: true });
  if (!o.fixed) add({ id: 'black', colour: 'N', from: 'src.N', goal: 'a.N' });
  if (order.includes('E')) add({ id: 'green', colour: 'E', from: 'src.E', goal: 'a.E' });
  // the wires that come up out of the power box
  const up = plugs.length, bx = spread(up, 0.52), rx = spread(up, 1.5);
  plugs.forEach((p, i) => { p.base = [BOX + bx[i], 2.1]; p.rest = up > 3 ? ([[-0.15, 3.75], [0.95, 3.25], [1.9, 3.85], [2.72, 3.1]] as XY[])[i] : [rx[i] + (sw ? 0.95 : up > 2 ? 0.45 : 0), (sw ? 3.35 : 3.7) - (up > 2 && i % 2 ? 0.5 : 0)]; });
  if (sw) add({ id: 'loop', colour: 'L', from: 's.out', goal: 'a.L', base: [-1.15, 3.6], rest: [0.75, 5] });
  if (two) {
    add({ id: 'red2', colour: 'L', from: 'b.L', goal: 'a.L', base: [-2.75, 7.6], rest: [-1.25, 5] });
    add({ id: 'black2', colour: 'N', from: 'b.N', goal: 'a.N', base: [2.75, 7.6], rest: [1.25, 5] });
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
LEVELS[0].plugs.push({ id: 'black', colour: 'N', from: 'src.N', base: [BOX + 0.35, 2.1], rest: [1, 3.7], goal: 'a.N' });
LEVELS[0].plugs[0].base = [BOX - 0.35, 2.1]; LEVELS[0].plugs[0].rest = [-0.4, 3.6];

export const ready = (l: Level, placed: Placed) => l.holes.every((h) => Object.values(placed).includes(h.id));

function measure(l: Level, placed: Placed, closed: boolean) {
  const node = Object.fromEntries(l.holes.map((h) => [h.id, h.node])), ohms = P.supplyVoltage ** 2 / machines.watts[l.id];
  const b: Branch[] = [
    { id: 'live', a: EARTH, b: 'src.L', ohms: P.supplyPhaseResistance, emf: P.supplyVoltage },
    { id: 'neutral', a: EARTH, b: 'src.N', ohms: P.supplyNeutralResistance },
    { id: 'earth', a: EARTH, b: 'src.E', ohms: P.earthElectrodeResistance },
  ];
  for (const m of l.machines) b.push({ id: m, a: `${m}.L`, b: `${m}.N`, ohms });
  if (l.switched && closed) b.push({ id: 'switch', a: 's.in', b: 's.out', ohms: P.contactResistance });
  for (const p of l.plugs) if (placed[p.id]) b.push({ id: `wire ${p.id}`, a: p.from, b: node[placed[p.id]], ohms: P.contactResistance });
  const { volts, amps } = solve(b, P.strayLeakageConductance), v = (n: string) => volts[n] ?? 0;
  return {
    live: amps.live, neutral: -amps.neutral, body: l.earth ? Math.abs(v('a.E')) : 0,
    works: l.machines.map((m) => Math.abs(v(`${m}.L`) - v(`${m}.N`)) >= P.supplyVoltage * P.workingShare),
    /** Live even at the side that should be at rest. */
    swapped: l.machines.some((m) => Math.abs(v(`${m}.N`)) > P.touchVoltageLimit),
    thin: Math.max(0, ...l.plugs.filter((p) => p.thin && placed[p.id]).map((p) => Math.abs(amps[`wire ${p.id}`]))),
  };
}
type Fault = Exclude<Result, 'win'> | null;
const fault = (s: ReturnType<typeof measure>): Fault => isShortCircuit(Math.abs(s.live)) ? 'boom' : s.body > P.touchVoltageLimit ? 'zap' : isLeak(s.live, s.neutral) ? 'trip' : s.thin > P.thinWireAmps ? 'burn' : null;
/** What happens the moment the power comes on, before anyone presses the switch. */
export function atPowerOn(l: Level, placed: Placed): Fault {
  const s = measure(l, placed, false); return fault(s) ?? (s.works.some(Boolean) ? 'stuck' : null);
}
/** Power on, and the switch pressed if there is one. The circuit decides; nothing here looks at the right answer. */
export function judge(l: Level, placed: Placed): Result {
  const early = l.switched ? atPowerOn(l, placed) : null; if (early) return early;
  const on = measure(l, placed, true), bad = fault(on); if (bad) return bad;
  if (!on.works.every(Boolean)) return 'dark';
  return on.swapped || (l.switched && measure(l, placed, false).swapped) ? 'swap' : 'win';
}
/** The same job with the holes and plugs in other places, for the next night. */
export function remix(l: Level, night: number): Level {
  const row = l.holes.filter((h) => h.id !== 's.in'), up = l.plugs.filter((p) => p.from.startsWith('src'));
  const moved = <O,>(xs: O[], x: O, by: number) => xs[(xs.indexOf(x) + by) % xs.length];
  return { ...l, holes: l.holes.map((h) => row.includes(h) ? { ...h, at: moved(row, h, night).at } : h), plugs: l.plugs.map((p) => up.includes(p) ? { ...p, rest: moved(up, p, night).rest } : p) };
}
/** Only for help after a mistake: the plugs that sit in a wrong hole. */
export const wrong = (l: Level, placed: Placed) => l.plugs.filter((p) => placed[p.id] && l.holes.find((h) => h.id === placed[p.id])!.node !== p.goal).map((p) => p.id);
