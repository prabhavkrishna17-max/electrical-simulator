/** The house drawing as data, and every change a user can make to it. Whole millimetres only. No screen code here. */
export type Use = 'bedroom' | 'hall' | 'kitchen' | 'bath' | 'passage' | 'other';
export type Kind = 'db' | 'switchboard' | 'light' | 'fan' | 'exhaust' | 'tv' | 'socket6' | 'socket16' | 'ac' | 'geyser' | 'fridge' | 'washing_machine' | 'microwave' | 'oven' | 'induction' | 'pump'
  | 'wc' | 'basin' | 'shower' | 'kitchen_sink' | 'tap' | 'tank' | 'stack';
export type Trade = 'wiring' | 'water';
export interface Room { id: string; use: Use; name: string; x: number; y: number; w: number; d: number }
export interface Item { id: string; type: Kind; floor: string; room: string; x: number; y: number; board?: string; watts?: number; heightMm?: number; circuit?: string; /** Geysers only: a pressure-relief valve is planned. */ reliefValve?: boolean }
export interface Design {
  schemaVersion: 1; supply: { voltage: number; phases: number };
  floors: { id: string; name: string; ceilingMm: number; rooms: Room[] }[];
  components: Item[]; twoWay?: { point: string; boardA: string; boardB: string }[];
  /** Household facts for the water tank. */
  water?: { people: number; daysBetweenSupply: number };
}
/** One drawing holds both trades. A geyser, a washing machine and the water pump belong to both. */
const WATER_ONLY: Kind[] = ['wc', 'basin', 'shower', 'kitchen_sink', 'tap', 'tank', 'stack'];
const BOTH: Kind[] = ['geyser', 'washing_machine', 'pump'];
/** A house has one of each, so placing another moves it. */
const ONE: Kind[] = ['db', 'tank', 'pump'];
export const inTrade = (k: Kind, t: Trade) => BOTH.includes(k) || WATER_ONLY.includes(k) === (t === 'water');
/** The part of the drawing that one trade's calculation needs. */
export function forTrade(d: Design, t: Trade): object {
  const { water, ...house } = d, pump = d.components.find((c) => c.type === 'pump');
  const mine = d.components.filter((c) => inTrade(c.type, t) && (t === 'wiring' || c.type !== 'pump' || c === pump)).map(({ reliefValve, board, circuit, watts, ...c }) => (t === 'water' ? { ...c, ...(c.type === 'pump' ? { type: 'sump_pump' } : {}), ...(c.type === 'geyser' ? { reliefValve: !!reliefValve } : {}) } : { ...c, ...(board ? { board } : {}), ...(circuit ? { circuit } : {}), ...(watts ? { watts } : {}) }));
  return t === 'wiring' ? { ...house, components: mine } : { ...house, components: [], twoWay: [], plumbing: { items: mine, ...water } };
}
export const SWITCHED: Kind[] = ['light', 'fan', 'exhaust', 'tv', 'socket6'];
const CEILING: Kind[] = ['light', 'fan', 'tank'];
const GRID = 50, MIN = 900, MAX = 12000;
const snap = (v: number, g = GRID) => Math.round(v / g) * g;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const copy = (d: Design): Design => structuredClone(d);
const fresh = (d: Design, stem: string) => { const used = new Set([...rooms(d).map((r) => r.id), ...d.components.map((c) => c.id)]); let n = 1; while (used.has(`${stem}_${n}`)) n++; return `${stem}_${n}`; };

export const empty = (): Design => ({ schemaVersion: 1, supply: { voltage: 230, phases: 1 }, floors: [{ id: 'g', name: 'Ground floor', ceilingMm: 3000, rooms: [] }], components: [] });
export const rooms = (d: Design) => d.floors[0].rooms;
export const room = (d: Design, id: string) => rooms(d).find((r) => r.id === id);
export const item = (d: Design, id: string) => d.components.find((c) => c.id === id);
export const roomAt = (d: Design, x: number, y: number) => [...rooms(d)].reverse().find((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.d);
export function bounds(d: Design) {
  const rs = rooms(d); if (!rs.length) return { x: 0, y: 0, w: 8000, d: 8000 };
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, d: Math.max(...rs.map((r) => r.y + r.d)) - y };
}

/** Where an item may stand: ceiling items anywhere in the room, everything else on the nearest wall. */
export function settle(r: Room, type: Kind, x: number, y: number) {
  x = clamp(snap(x), r.x, r.x + r.w); y = clamp(snap(y), r.y, r.y + r.d);
  if (CEILING.includes(type)) return { x, y };
  const gap = [x - r.x, r.x + r.w - x, y - r.y, r.y + r.d - y], k = gap.indexOf(Math.min(...gap));
  return { x: k === 0 ? r.x : k === 1 ? r.x + r.w : x, y: k === 2 ? r.y : k === 3 ? r.y + r.d : y };
}
/** The switchboard that would switch this point: one in the same room, otherwise the closest. */
function nearestBoard(d: Design, c: Item) {
  const far = (b: Item) => Math.abs(b.x - c.x) + Math.abs(b.y - c.y) + (b.room === c.room ? 0 : 1e6);
  return d.components.filter((b) => b.type === 'switchboard').sort((a, b) => far(a) - far(b))[0]?.id;
}
function rewire(d: Design, only?: (c: Item) => boolean) {
  const boards = new Set(d.components.filter((c) => c.type === 'switchboard').map((c) => c.id));
  d.twoWay = d.twoWay?.filter((t) => boards.has(t.boardA) && boards.has(t.boardB) && item(d, t.point));
  for (const c of d.components) if (SWITCHED.includes(c.type) && (!c.board || !boards.has(c.board) || (only?.(c) && !d.twoWay?.some((t) => t.point === c.id)))) {
    const b = nearestBoard(d, c); if (b) c.board = b; else delete c.board;
  }
}

export function addItem(src: Design, type: Kind, x: number, y: number): { d: Design; id: string } | null {
  const d = copy(src), r = roomAt(d, x, y) ?? closest(d, x, y);
  if (!r) return null;
  if (ONE.includes(type)) { const old = d.components.find((c) => c.type === type); if (old) return { d: moveItem(d, old.id, x, y), id: old.id }; }
  const id = type === 'db' ? 'db' : fresh(d, type), c: Item = { id, type, floor: d.floors[0].id, room: r.id, ...settle(r, type, x, y) };
  d.components.push(c); rewire(d, (o) => o.id === id || (type === 'switchboard' && o.room === r.id));
  return { d, id };
}
const closest = (d: Design, x: number, y: number) => {
  const far = (r: Room) => Math.max(r.x - x, 0, x - r.x - r.w) + Math.max(r.y - y, 0, y - r.y - r.d);
  return [...rooms(d)].sort((a, b) => far(a) - far(b))[0];
};
export function moveItem(src: Design, id: string, x: number, y: number): Design {
  const d = copy(src), c = item(d, id)!, r = roomAt(d, x, y) ?? closest(d, x, y), was = c.room;
  Object.assign(c, settle(r, c.type, x, y)); c.room = r.id;
  if (was !== r.id) rewire(d, (o) => o.id === id || (c.type === 'switchboard' && (o.room === r.id || o.board === id)));
  return d;
}
export function remove(src: Design, id: string): Design {
  const d = copy(src), f = d.floors[0];
  f.rooms = f.rooms.filter((r) => r.id !== id); d.components = d.components.filter((c) => c.id !== id && c.room !== id); rewire(d);
  return d;
}

const SIZE: Record<Use, [number, number]> = { hall: [4500, 4500], bedroom: [3600, 3600], kitchen: [3000, 3000], bath: [1800, 2400], passage: [3000, 1200], other: [3000, 3000] };
/** A new room appears to the right of the house, or below it when the house is already wide. */
export function addRoom(src: Design, use: Use): { d: Design; id: string } {
  const d = copy(src), b = bounds(d), some = rooms(d).length > 0, wide = some && b.w > b.d, [w, h] = SIZE[use], id = fresh(d, use);
  rooms(d).push({ id, use, name: id, w, d: h, x: some ? (wide ? b.x : b.x + b.w) : 0, y: some && wide ? b.y + b.d : some ? b.y : 0 });
  return { d, id };
}
/** Move with the fittings inside. Edges jump to the walls of other rooms so no gap is left between them. */
export function moveRoom(src: Design, id: string, x: number, y: number, pull = 250): Design {
  const d = copy(src), r = room(d, id)!, others = rooms(d).filter((o) => o !== r);
  const stick = (v: number, size: number, edges: number[]) => {
    const best = edges.flatMap((e) => [e, e - size]).sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0];
    return best !== undefined && Math.abs(best - v) <= pull ? best : snap(v);
  };
  const nx = stick(x, r.w, others.flatMap((o) => [o.x, o.x + o.w])), ny = stick(y, r.d, others.flatMap((o) => [o.y, o.y + o.d])), dx = nx - r.x, dy = ny - r.y;
  r.x = nx; r.y = ny; for (const c of d.components) if (c.room === id) { c.x += dx; c.y += dy; }
  return d;
}
/** Items on the right or bottom wall stay on that wall when it moves. */
export function sizeRoom(src: Design, id: string, w: number, h: number): Design {
  const d = copy(src), r = room(d, id)!, right = r.x + r.w, bottom = r.y + r.d;
  r.w = clamp(Math.round(w), MIN, MAX); r.d = clamp(Math.round(h), MIN, MAX);
  for (const c of d.components) if (c.room === id) {
    c.x = c.x === right ? r.x + r.w : Math.min(c.x, r.x + r.w); c.y = c.y === bottom ? r.y + r.d : Math.min(c.y, r.y + r.d);
  }
  return d;
}
/** One step in the unit the user reads: 6 inches or 100 mm. */
export const stepSize = (mm: number, dir: 1 | -1, feet: boolean) => { const s = feet ? 152.4 : 100; return Math.round((dir > 0 ? Math.floor(mm / s + 0.02) + 1 : Math.ceil(mm / s - 0.02) - 1) * s); };
export function sizeText(mm: number, feet: boolean): string {
  if (!feet) return `${(mm / 1000).toFixed(2).replace(/0$/, '')} m`;
  const inches = Math.round(mm / 25.4); return `${Math.floor(inches / 12)}′ ${inches % 12}″`;
}

/** A usual set of points for a room, as a starting point to edit. Positions are shares of the room. */
const USUAL: Record<Use, [Kind, number, number][]> = {
  bedroom: [['switchboard', 0.15, 0], ['light', 0.5, 0.2], ['fan', 0.5, 0.5], ['socket6', 0, 0.6], ['ac', 1, 0.3]],
  hall: [['switchboard', 0.15, 0], ['light', 0.5, 0.18], ['light', 0.5, 0.82], ['fan', 0.5, 0.5], ['tv', 1, 0.5], ['socket6', 1, 0.7]],
  kitchen: [['switchboard', 0.2, 0], ['light', 0.5, 0.5], ['exhaust', 1, 0.3], ['fridge', 0, 0.7], ['socket16', 0.6, 1], ['kitchen_sink', 0.25, 1]],
  bath: [['light', 0.5, 0.5], ['exhaust', 0.7, 1], ['geyser', 1, 0.5], ['wc', 1, 0.85], ['basin', 0, 0.75], ['shower', 1, 0.2]],
  passage: [['switchboard', 0.2, 0], ['light', 0.5, 0.5]], other: [['switchboard', 0.2, 0], ['light', 0.5, 0.5]],
};
export function fillRoom(src: Design, id: string): Design {
  let d = copy(src); const r = room(d, id)!; d.components = d.components.filter((c) => c.room !== id || ONE.includes(c.type) || c.type === 'stack');
  if (!d.components.some((c) => c.type === 'db') && r.use !== 'bath') d = addItem(d, 'db', r.x + r.w * 0.45, r.y)!.d;
  // Water needs a tank above and a pipe going down. The first wet room gets both.
  if (r.use === 'bath' || r.use === 'kitchen') {
    if (!d.components.some((c) => c.type === 'tank')) d = addItem(d, 'tank', r.x + r.w * 0.5, r.y + r.d * 0.5)!.d;
    if (!d.components.some((c) => c.type === 'stack')) d = addItem(d, 'stack', r.x + r.w, r.y + r.d * 0.65)!.d;
  }
  for (const [k, x, y] of USUAL[r.use]) {
    const made = addItem(d, k, r.x + r.w * x, r.y + r.d * y)!; d = made.d;
    const c = item(d, made.id)!; if (c.room !== id) { c.room = id; Object.assign(c, settle(r, k, r.x + r.w * x, r.y + r.d * y)); rewire(d, (o) => o.id === c.id); }
  }
  rewire(d); return d;
}
/** One tap for the pump and the tank in the ground: on the outside wall nearest to the roof tank, clear of other fittings. */
export function addPump(src: Design): Design {
  const b = bounds(src), tank = src.components.find((c) => c.type === 'tank') ?? { x: b.x + b.w / 2, y: b.y + b.d / 2 }, far = (p: { x: number; y: number }) => Math.abs(p.x - tank.x) + Math.abs(p.y - tank.y);
  const along = (from: number, size: number) => Array.from({ length: Math.max(1, Math.floor(size / 300) - 1) }, (_, i) => from + 300 * (i + 1));
  const spots = rooms(src).filter((r) => r.use !== 'bath').flatMap((r) => [
    ...[r.x, r.x + r.w].filter((x) => x === b.x || x === b.x + b.w).flatMap((x) => along(r.y, r.d).map((y) => ({ x, y }))),
    ...[r.y, r.y + r.d].filter((y) => y === b.y || y === b.y + b.d).flatMap((y) => along(r.x, r.w).map((x) => ({ x, y })))]);
  const clear = spots.filter((p) => src.components.every((c) => c.type === 'pump' || Math.abs(c.x - p.x) + Math.abs(c.y - p.y) >= 400));
  const at = (clear.length ? clear : spots.length ? spots : [{ x: b.x, y: b.y }]).sort((p, q) => far(p) - far(q))[0];
  return addItem(src, 'pump', at.x, at.y)?.d ?? src;
}
/** Names come from the use, numbered when there are several, in the user's language. */
export function nameRooms(src: Design, word: (u: Use) => string): Design {
  const d = copy(src);
  for (const r of rooms(d)) { const same = rooms(d).filter((o) => o.use === r.use); r.name = word(r.use) + (same.length > 1 ? ` ${same.indexOf(r) + 1}` : ''); }
  return d;
}
