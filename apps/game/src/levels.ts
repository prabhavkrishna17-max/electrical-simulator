import { P } from '../../../packages/circuit/parameters';
import { EARTH, type Branch } from '../../../packages/circuit/solver';
import machines from './machines.json';

/** Red carries power, black takes it back, green is earth. Factories get three reds: red, yellow and blue. */
export type Colour = 'L' | 'N' | 'E' | 'R' | 'Y' | 'B';
/** The places, in the order they are played. */
export const PLACES = [
  'bulb',
  'fan',
  'tv',
  'street',
  'wash',
  'lights',
  'sound',
  'pump',
  'cooler',
  'wheel',
  'temple',
  'farm',
  'stairs',
  'tea',
  'lorry',
  'bath',
  'clinic',
  'factory',
  'mill',
  'stadium',
] as const;
export type Place = (typeof PLACES)[number];
export type XY = [number, number];
/** A terminal the player can put a wire into. */
export interface Hole {
  id: string;
  node: string;
  /** The colour of the terminal; X is grey, for any colour. */ want: Colour | 'X';
  at: XY;
  /** One of the little terminals under a switch. */ small?: boolean;
  /** Printed on the terminal instead of the colour's letter. */ label?: string;
}
/** A wire that is already fixed at one end. The player only ever moves the loose plug. */
export interface Plug {
  id: string;
  colour: Colour;
  /** Printed on the sleeve instead of the colour's letter. */ mark?: string;
  from: string;
  /** Where it is fixed: it comes up out of a box, down out of a small or a big terminal, or from above over the board. */
  exit: 'box' | 'small' | 'row' | 'above';
  base: XY;
  rest: XY;
  size?: 'thin' | 'thick';
  /** Length of the way it stands for, when that matters. */ metres?: number;
}
/** Which hole each plug is in. */
export type Placed = Record<string, string>;
export type Result =
  | 'win'
  | 'dark'
  | 'boom'
  | 'trip'
  | 'zap'
  | 'burn'
  | 'swap'
  | 'stuck'
  | 'pop'
  | 'weak'
  | 'half'
  | 'over'
  | 'guard'
  | 'cut'
  | 'nostop'
  | 'back';
export type Miss = Exclude<Result, 'win'>;
/** Which way each switch stands. A word that is missing counts as 0. */
export type State = Record<string, number>;
/** A voltage source may be turned against the others, as the three phases are. */
export interface Part extends Branch {
  turn?: number;
}
/** What happens after the power comes on, one thing after another. The circuit says whether the machine runs then. */
export interface Step {
  /** The button the player presses for it. Without one it happens by itself. */ press?: string;
  to: (s: State) => State;
  /** Must the machines run now? */ run: boolean;
  /** What went wrong if they do not. */ miss: Miss;
}
export interface Load {
  id: string;
  a: string;
  b: string;
  watts: number;
  volts: number;
  /** The side that must be without voltage when it is wired right. */ rest?: string;
}
/** Something the player presses, on a plate in the middle of the board. */
export interface Plate {
  id: string;
  kind: 'rocker' | 'stop' | 'guard' | 'change';
  at: XY;
}
export interface Level {
  id: Place;
  holes: Hole[];
  plugs: Plug[];
  /** Wires that are connected already. */ given: Placed;
  plates: Plate[];
  box: 'one' | 'pair' | 'three' | 'battery';
  /** Where the box of the generator stands. */ side?: XY;
  loads: Load[];
  /** Everything except the loose wires. */ net: (s: State) => Part[];
  /** The machine is a motor on these three points. It turns the right way when they come one after the other. */ motor?: string[];
  /** Wires that share one breaker. */ breakers: { wires?: string[]; amps: number }[];
  /** Ways the switches may stand when the power comes on. */ start?: State[];
  steps: Step[];
}

/** The board, in units of 27.7 mm: supply box at the bottom, the machine's terminals at the top, a switch on the left. render/board.py builds the same board. */
export const BOARD = {
  box: { at: [0, 0.75], w: 3, h: 1.5 },
  row: 4.8,
  switch: { at: [-1.9, 3.75], in: [-2.35, 2.55], out: [-1.45, 2.55] },
  small: 2.55,
  side: { w: 1.36, h: 1.2 },
} as const;
const ROW = BOARD.row,
  LOW = BOARD.small,
  SW = BOARD.switch,
  W = machines.watts,
  V = P.supplyVoltage,
  THIRD = (2 * Math.PI) / 3;
const spread = (n: number, gap: number) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap);

// ---------- pieces of circuits ----------
const live: Part = { id: 'live', a: EARTH, b: 'src.L', ohms: P.supplyPhaseResistance, emf: V },
  neutral: Part = { id: 'neutral', a: EARTH, b: 'src.N', ohms: P.supplyNeutralResistance },
  earth: Part = { id: 'earth', a: EARTH, b: 'src.E', ohms: P.earthElectrodeResistance },
  STREET = [live, neutral, earth];
const shut = (id: string, a: string, b: string): Part => ({ id, a, b, ohms: P.contactResistance });
const PHASES: Part[] = (['R', 'Y', 'B'] as const).map((c, i) => ({
  ...live,
  id: `live ${c}`,
  b: `src.${c}`,
  turn: [0, -THIRD, THIRD][i],
}));
const same = (s: State) => s;
/** Power on, and the machine runs. */
const ON: Step = { to: same, run: true, miss: 'dark' };
const machine = (watts: number, id = 'a'): Load => ({ id, a: `${id}.L`, b: `${id}.N`, watts, volts: V, rest: `${id}.N` });
const main = { amps: P.boxBreakerAmps };

// ---------- levels 1 to 10 ----------
type Simple = 'bulb' | 'fan' | 'tv' | 'street' | 'wash' | 'lights' | 'sound' | 'pump' | 'cooler' | 'wheel';
function make(id: Simple, o: { order: ('L' | 'N' | 'E')[]; sw?: boolean; heavy?: boolean; two?: boolean }): Level {
  const { order, sw = false, heavy = false, two = false } = o;
  const xs = spread(order.length, two ? 1.3 : sw && order.length > 2 ? 1.4 : 1.55).map((x) => x + (sw ? 0.85 : 0)),
    seen: Record<string, number> = {};
  const holes: Hole[] = order.map((c, i) => {
    const k = (seen[c] = (seen[c] ?? 0) + 1);
    return { id: `a.${c}${k > 1 ? k : ''}`, node: `a.${c}`, want: c, at: [xs[i], ROW] };
  });
  if (sw) holes.push({ id: 's.in', node: 's.in', want: 'L', at: [...SW.in], small: true });
  const plugs: Plug[] = [];
  const add = (p: Omit<Plug, 'base' | 'rest' | 'exit'> & Partial<Plug>) =>
    plugs.push({ base: [0, 0], rest: [0, 0], exit: 'box', ...p });
  add({ id: 'red', colour: 'L', from: 'src.L', size: heavy ? 'thick' : undefined });
  if (heavy) add({ id: 'thin', colour: 'L', from: 'src.L', size: 'thin' });
  add({ id: 'black', colour: 'N', from: 'src.N' });
  if (order.includes('E')) add({ id: 'green', colour: 'E', from: 'src.E' });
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
        ? FOUR
        : spread(up, up > 2 ? 1.6 : 1.5).map((x) => [x, 2.9] as XY);
  plugs.forEach((p, i) => {
    p.base = [bx[i], 1.5];
    p.rest = rests[i];
  });
  if (sw) add({ id: 'loop', colour: 'L', from: 's.out', exit: 'small', base: [...SW.out], rest: [-0.5, 3.7] });
  if (two) {
    add({ id: 'red2', colour: 'L', from: 'b.L', exit: 'above', base: [-2.85, 6.6], rest: [-2.3, 3.3] });
    add({ id: 'black2', colour: 'N', from: 'b.N', exit: 'above', base: [2.85, 6.6], rest: [2.3, 3.3] });
  }
  return {
    id,
    holes,
    plugs,
    given: {},
    plates: sw ? [{ id: 's', kind: 'rocker', at: [...SW.at] }] : [],
    box: 'one',
    loads: two ? [machine(W[id]), machine(W[id], 'b')] : [machine(W[id])],
    net: (s) => (sw && s.s ? [...STREET, shut('switch', 's.in', 's.out')] : STREET),
    breakers: [main],
    steps: sw
      ? [
          { to: same, run: false, miss: 'stuck' },
          { ...ON, press: 's', to: () => ({ s: 1 }) },
        ]
      : [ON],
  };
}
/** Where four loose wires out of the box rest. */
const FOUR: XY[] = [
  [-2.2, 3],
  [-0.75, 2.6],
  [0.75, 2.6],
  [2.2, 3],
];

// ---------- levels 11 to 20: every place has its own idea and its own board ----------
type Extra = Omit<Level, 'given' | 'plates' | 'box' | 'breakers' | 'steps'> & Partial<Level>;
const extra = (l: Extra): Level => ({ given: {}, plates: [], box: 'one', breakers: [main], steps: [ON], ...l });
const box = (id: string, colour: Colour, x: number, rest: XY, more: Partial<Plug> = {}): Plug => ({
  id,
  colour,
  from: `src.${colour}`,
  exit: 'box',
  base: [x, 1.5],
  rest,
  ...more,
});
const small = (id: string, x: number, more: Partial<Hole> = {}): Hole => ({
  id,
  node: id,
  want: 'L',
  at: [x, LOW],
  small: true,
  ...more,
});
const out = (id: string, from: string, x: number, rest: XY, colour: Colour = 'L'): Plug => ({
  id,
  colour,
  from,
  exit: 'small',
  base: [x, LOW],
  rest,
});
const big = (id: string, x: number, want: Hole['want'], label?: string): Hole => ({ id, node: id, want, at: [x, ROW], label });
const flip = (id: string) => (s: State) => ({ ...s, [id]: 1 - (s[id] ?? 0) });

/** Lamps one after another share the voltage. */
const temple = extra({
  id: 'temple',
  holes: [big('a.1', -2.1, 'L', '1'), big('b.1', 0.7, 'X', '2'), big('b.2', 2.1, 'N', '2')],
  plugs: [
    box('red', 'L', -0.25, [-1.75, 2.9]),
    box('black', 'N', 0.25, [1.65, 2.9]),
    { id: 'link', colour: 'L', from: 'a.2', exit: 'row', base: [-0.7, ROW], rest: [0, 3.4] },
  ],
  loads: ['a', 'b'].map((c) => ({ id: c, a: `${c}.1`, b: `${c}.2`, watts: W.temple, volts: P.chainVoltage })),
  net: () => STREET,
});
/** A long thin wire eats the voltage, on the way there and on the way back. */
const farm = extra({
  id: 'farm',
  holes: [big('a.L', -1.4, 'L'), big('a.N', 0, 'N')],
  plugs: [
    box('red', 'L', -0.75, FOUR[0], { size: 'thick', metres: P.farWireMetres }),
    box('thin', 'L', -0.25, FOUR[1], { size: 'thin', metres: P.farWireMetres }),
    box('thinBlack', 'N', 0.25, FOUR[2], { size: 'thin', metres: P.farWireMetres }),
    box('black', 'N', 0.75, FOUR[3], { size: 'thick', metres: P.farWireMetres }),
  ],
  loads: [machine(W.farm)],
  net: () => STREET,
});
/** Two switches, one lamp. */
const stairs = extra({
  id: 'stairs',
  holes: [small('t.1', 0.95), small('t.2', 1.75), big('a.L', 0.65, 'L'), { ...big('a.N', -0.65, 'N') }, small('s1.c', -2.55)],
  plugs: [
    box('red', 'L', -0.25, [0, 0]),
    box('black', 'N', 0.25, [0, 0]),
    out('one', 's1.1', -1.75, [0, 2.7]),
    out('two', 's1.2', -0.95, [-0.75, 3.6]),
    out('loop', 's2.c', 2.55, [0.75, 3.7]),
  ],
  given: { red: 's1.c', black: 'a.N' },
  plates: [
    { id: 's1', kind: 'rocker', at: [-1.75, 3.75] },
    { id: 's2', kind: 'rocker', at: [1.75, 3.75] },
  ],
  loads: [machine(W.stairs)],
  net: (s) => [...STREET, shut('low', 's1.c', s.s1 ? 's1.2' : 's1.1'), shut('high', s.s2 ? 't.2' : 't.1', 's2.c')],
  // the light is burning when you come: put it out from below, light it from above
  start: [
    { s1: 0, s2: 0 },
    { s1: 0, s2: 1 },
    { s1: 1, s2: 0 },
    { s1: 1, s2: 1 },
  ],
  steps: [
    ON,
    { press: 's1', to: flip('s1'), run: false, miss: 'half' },
    { press: 's2', to: flip('s2'), run: true, miss: 'half' },
  ],
});
/** Watts add up on one breaker. */
const HUNGRY = ['kettle', 'oven', 'mixer', 'fridge'] as const;
const tea = extra({
  id: 'tea',
  box: 'pair',
  holes: HUNGRY.map((m, i) => big(`${m}.L`, spread(4, 1.4)[i], 'L', `${W[m]} W`)),
  plugs: ['a1', 'a2', 'b1', 'b2'].map((id, i) =>
    box(id, 'L', spread(4, 0.5)[i], FOUR[i], { from: `src.${id[0]}`, mark: i < 2 ? '1' : '2' }),
  ),
  loads: HUNGRY.map((m) => ({ id: m, a: `${m}.L`, b: 'src.N', watts: W[m], volts: V })),
  net: () => [...STREET, shut('breaker 1', 'src.L', 'src.a'), shut('breaker 2', 'src.L', 'src.b')],
  breakers: [
    { wires: ['a1', 'a2'], amps: P.smallBreakerAmps },
    { wires: ['b1', 'b2'], amps: P.smallBreakerAmps },
  ],
});
/** Two batteries of 12 volts one after another make 24. */
const battery = (id: string): Part => ({
  id: `battery ${id}`,
  a: `${id}-`,
  b: `${id}+`,
  ohms: P.batteryResistance,
  emf: P.batteryVoltage,
});
const lorry = extra({
  id: 'lorry',
  box: 'battery',
  holes: [big('a.N', -0.775, 'N', '−'), big('a.L', 0.775, 'L', '+'), small('y-', 2.35, { want: 'N' })],
  plugs: [
    box('black', 'N', -1.2, [-1.9, 2.9], { from: 'x-', mark: '−' }),
    box('link', 'L', -0.4, [-0.35, 3.1], { from: 'x+', mark: '+' }),
    box('red', 'L', 0.4, [1.1, 2.9], { from: 'y+', mark: '+' }),
  ],
  loads: [{ id: 'a', a: 'a.L', b: 'a.N', watts: W.lorry, volts: 2 * P.batteryVoltage }],
  net: () => [battery('x'), battery('y')],
  breakers: [],
});
/** The safety switch watches only what goes through it. */
const bath = extra({
  id: 'bath',
  holes: [big('a.E', -0.55, 'E'), big('a.L', 0.85, 'L'), big('a.N', 2.25, 'N')],
  plugs: [
    box('red', 'L', 0, [0.1, 2.45]),
    box('black', 'N', 0.5, [1.8, 2.8]),
    box('green', 'E', -0.5, [0, 0]),
    out('safeRed', 'g.L', -2.3, [0.65, 3.55]),
    out('safeBlack', 'g.N', -1.5, [-0.45, 3.55], 'N'),
  ],
  given: { green: 'a.E' },
  plates: [{ id: 'test', kind: 'guard', at: [-1.9, 3.75] }],
  loads: [machine(W.bath)],
  net: (s) => [
    ...STREET,
    ...(s.open ? [] : [shut('guard L', 'src.L', 'g.L'), shut('guard N', 'src.N', 'g.N')]),
    ...(s.test ? [{ id: 'test', a: 'g.L', b: 'src.N', ohms: P.guardTestResistance }] : []),
  ],
  steps: [ON, { press: 'test', to: (s) => ({ ...s, test: 1 }), run: false, miss: 'guard' }, { ...ON, to: () => ({}) }],
});
/** Street or generator, never both. */
const clinic = extra({
  id: 'clinic',
  side: [2.3, 0.6],
  holes: [small('c.1', -2.55), small('c.2', -0.95), big('a.L', 0.075, 'L'), big('a.N', 1.625, 'N')],
  plugs: [
    box('red', 'L', -0.25, [0, 2.7]),
    box('black', 'N', 0.25, [0, 0]),
    box('engine', 'L', 2.3, [2.15, 2.95], { from: 'gen', base: [2.3, BOARD.side.h], mark: 'G' }),
    out('loop', 'c.c', -1.75, [-0.5, 3.7]),
  ],
  given: { black: 'a.N' },
  plates: [{ id: 'turn', kind: 'change', at: [-1.75, 3.75] }],
  loads: [machine(W.clinic)],
  net: (s) => [
    ...(s.cut ? [neutral, earth] : STREET),
    ...(s.turn ? [{ id: 'live G', a: EARTH, b: 'gen', ohms: P.generatorResistance, emf: V }] : []),
    shut('change', s.turn ? 'c.2' : 'c.1', 'c.c'),
  ],
  steps: [
    ON,
    { to: () => ({ cut: 1 }), run: false, miss: 'dark' },
    { press: 'turn', to: () => ({ cut: 1, turn: 1 }), run: true, miss: 'cut' },
  ],
});
/** Each red button alone must stop the machine. */
const factory = extra({
  id: 'factory',
  holes: [small('p.in', -2.3), small('q.in', 1.5), big('a.E', -1.3, 'E'), big('a.N', 0, 'N'), big('a.L', 1.3, 'L')],
  plugs: [
    box('red', 'L', -0.5, [-0.45, 2.55]),
    box('black', 'N', 0, [0, 0]),
    box('green', 'E', 0.5, [0, 0]),
    out('loop1', 'p.out', -1.5, [-0.3, 3.7]),
    out('loop2', 'q.out', 2.3, [0.8, 3.65]),
  ],
  given: { black: 'a.N', green: 'a.E' },
  plates: [
    { id: 'p', kind: 'stop', at: [-1.9, 3.75] },
    { id: 'q', kind: 'stop', at: [1.9, 3.75] },
  ],
  loads: [machine(W.factory)],
  net: (s) => [...STREET, ...(s.p ? [] : [shut('stop 1', 'p.in', 'p.out')]), ...(s.q ? [] : [shut('stop 2', 'q.in', 'q.out')])],
  steps: [
    ON,
    { press: 'p', to: () => ({ p: 1 }), run: false, miss: 'nostop' },
    { ...ON, to: () => ({}) },
    { press: 'q', to: () => ({ q: 1 }), run: false, miss: 'nostop' },
    { ...ON, to: () => ({}) },
  ],
});
/** Three live wires take turns; their order decides which way the motor turns. */
const COILS = ['U', 'V', 'W'];
const mill = extra({
  id: 'mill',
  box: 'three',
  holes: [...['U', 'W', 'V'].map((c, i) => big(`m.${c}`, spread(4, 1.4)[i], 'X', c)), big('a.E', 2.1, 'E')],
  plugs: [
    box('red', 'R', -0.75, [-2, 2.95]),
    box('yellow', 'Y', -0.25, [-0.6, 2.65]),
    box('blue', 'B', 0.25, [0.75, 2.9]),
    box('green', 'E', 0.75, [0, 0]),
  ],
  given: { green: 'a.E' },
  loads: COILS.map((c) => ({ id: c, a: `m.${c}`, b: 'm.star', watts: W.mill / 3, volts: V })),
  motor: COILS.map((c) => `m.${c}`),
  net: () => [...PHASES, neutral, earth],
});
/** From any live wire to black 230 volts, between two live wires 400. */
const GROUPS = ['1', '2', '3'];
const stadium = extra({
  id: 'stadium',
  box: 'three',
  holes: [big('f.1', -2.1, 'X', '1'), big('f.2', -0.7, 'X', '2'), big('star', 0.7, 'N'), big('f.3', 2.1, 'X', '3')],
  plugs: [
    box('red', 'R', -0.75, FOUR[0]),
    box('yellow', 'Y', -0.25, FOUR[1]),
    box('blue', 'B', 0.25, FOUR[2]),
    box('black', 'N', 0.75, FOUR[3]),
  ],
  loads: GROUPS.map((c) => ({ id: c, a: `f.${c}`, b: 'star', watts: W.stadium / 3, volts: V })),
  net: () => [...PHASES, neutral, earth],
});

export const LEVELS: Level[] = [
  // the first level has its black wire connected already, so there is one thing to do
  { ...make('bulb', { order: ['L', 'N'] }), given: { black: 'a.N' } },
  make('fan', { order: ['L', 'N'] }),
  make('tv', { order: ['N', 'L'] }),
  make('street', { order: ['N', 'L'], sw: true }),
  make('wash', { order: ['E', 'L', 'N'] }),
  make('lights', { order: ['L', 'N', 'L', 'N'], two: true }),
  make('sound', { order: ['N', 'L'], heavy: true }),
  make('pump', { order: ['L', 'E', 'N'], sw: true }),
  make('cooler', { order: ['N', 'E', 'L'], heavy: true }),
  make('wheel', { order: ['E', 'N', 'L'], sw: true, heavy: true }),
  temple,
  farm,
  stairs,
  tea,
  lorry,
  bath,
  clinic,
  factory,
  mill,
  stadium,
];
/** The first ten boards were photographed with their terminals in two orders. */
export const ORDERS = (id: Place) => (PLACES.indexOf(id) < 10 ? 2 : 1);
/** The same board with the holes and plugs in other places, for the repair calls. */
export function remix(l: Level, order: number): Level {
  order %= ORDERS(l.id);
  if (!order) return l;
  const row = l.holes.filter((h) => !h.small),
    up = l.plugs.filter((p) => p.exit === 'box');
  const moved = <O>(xs: O[], x: O) => xs[(xs.indexOf(x) + 1) % xs.length];
  return {
    ...l,
    holes: l.holes.map((h) => (row.includes(h) ? { ...h, at: moved(row, h).at } : h)),
    plugs: l.plugs.map((p) => (up.includes(p) ? { ...p, rest: moved(up, p).rest } : p)),
  };
}
