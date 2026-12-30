import { fills, judge, wrong } from './circuit';
import { LEVELS, ORDERS, remix, type Level, type Miss, type Place, type Placed } from './levels';

export interface Job {
  /** Number of the level, or of the repair call. Both start at 0. */ n: number;
  level: Level;
  /** Which of the photographed terminal orders. */ order: number;
  kind: 'wire' | 'repair';
  /** How the board looks when the player arrives. */ start: Placed;
  /** Plugs that cannot be moved. */ fixed: string[];
  symptom: Miss | null;
}
/** Level number n: nothing is connected yet. */
export function job(n: number): Job {
  const level = LEVELS[n];
  return { n, level, order: 0, kind: 'wire', start: { ...level.given }, fixed: Object.keys(level.given), symptom: null };
}

// ---------- repair calls: somebody was there before and made a mistake ----------
export interface Mistake {
  placed: Placed;
  result: Miss;
  moves: number;
}
/** Every way a careless electrician could have left this board: one or two plugs wrong, or one plug left loose. The circuit names the result. */
export function mistakes(l: Level): Mistake[] {
  const out: Mistake[] = [],
    add = (placed: Placed, moves: number) => {
      const result = judge(l, placed);
      if (result !== 'win') out.push({ placed, result, moves });
    };
  for (const placed of fills(l)) {
    const moves = wrong(l, placed).length;
    if (moves) add(placed, moves);
    else
      for (const id of Object.keys(placed)) {
        if (l.given[id]) continue;
        const { [id]: _, ...rest } = placed;
        add(rest, 1);
      }
  }
  return out.filter((m) => m.moves <= 2);
}
/** From this many finished places on, people start to call. */
export const CALLS_FROM = 3;
/** The same small number for the same question, so a call can be opened again. */
export const pick = (n: number, of: number) => (Math.imul(n + 7, 2654435761) >>> 8) % of;
/** Calls come in rounds: each known place once, in a new order every time. */
function places(round: number, pool: number[]): number[] {
  const left = [...pool],
    order: number[] = [];
  while (left.length) order.push(...left.splice(pick(round * 31 + left.length, left.length), 1));
  if (round && pool.length > 1 && order[0] === places(round - 1, pool).at(-1)) order.push(order.shift()!); // never the same place twice running
  return order;
}
const plans = new Map<string, Job[]>();
/** One round of calls. Every kind of mistake gets its turn before one comes back. */
function plan(round: number, pool: number[]): Job[] {
  const key = `${round}/${pool}`,
    known = plans.get(key);
  if (known) return known;
  const used: Partial<Record<Miss, number>> = {};
  const jobs = places(round, pool).map((place, i): Job => {
    // on a call every wire can be moved, also the one that was given in the first level
    const base = place ? LEVELS[place] : { ...LEVELS[0], given: {} },
      order = round % ORDERS(base.id),
      level = remix(base, order),
      all = mistakes(level),
      kinds = [...new Set(all.map((m) => m.result))].sort(),
      turn = kinds.map((_, k) => kinds[(k + i + round) % kinds.length]),
      kind = turn.reduce((a, b) => ((used[b] ?? 0) < (used[a] ?? 0) ? b : a));
    used[kind] = (used[kind] ?? 0) + 1;
    const same = all.filter((m) => m.result === kind),
      // in the first round there is one mistake at a time where that is possible, later there may be two
      fewest = Math.min(...same.map((m) => m.moves)),
      from = round ? same : same.filter((m) => m.moves === fewest),
      { placed, result } = from[pick(round * LEVELS.length + place, from.length)];
    return {
      n: round * pool.length + i,
      level,
      order,
      kind: 'repair',
      start: { ...placed },
      fixed: Object.keys(level.given),
      symptom: result,
    };
  });
  plans.set(key, jobs);
  return jobs;
}
/** Repair call number n, from one of these places. */
export function call(n: number, pool: number[]): Job {
  return { ...plan(Math.floor(n / pool.length), pool)[n % pool.length], n };
}
export const placeNumbers = (ids: Place[]) => ids.map((id) => LEVELS.findIndex((l) => l.id === id)).sort((a, b) => a - b);
