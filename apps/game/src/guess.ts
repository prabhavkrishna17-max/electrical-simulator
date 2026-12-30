import { judge, right } from './circuit';
import { mistakes, pick, type Job } from './jobs';
import { LEVELS, ORDERS, remix, type Level, type Place, type Placed, type Result } from './levels';

/** A board that somebody has wired already. What will happen when the power comes on? */
export interface Guess {
  /** The board, with every wire where it stays. */ job: Job;
  /** Three things that could happen; one of them is true. */ choices: Result[];
  truth: Result;
}
/** Only boards where everything happens by itself after the power comes on. */
export const GUESSABLE = LEVELS.filter((l) => l.steps.every((s) => !s.press)).map((l) => l.id);
/** What people could also expect. Only results that need no button. */
const OTHERS: Result[] = ['dark', 'boom', 'trip', 'zap', 'burn', 'pop', 'weak', 'swap'];
export const ROUNDS = 3;

const seen = new Map<Level, { placed: Placed; result: Result; moves: number }[]>();
/** The wirings of one board that are worth guessing: the right one, mistakes with all terminals filled, and a loose wire that leaves everything dark. */
function boards(l: Level) {
  let all = seen.get(l);
  if (!all) {
    const full = mistakes(l).filter((m) => m.result === 'dark' || l.holes.every((h) => Object.values(m.placed).includes(h.id)));
    all = [{ placed: right(l)[0], result: 'win', moves: 0 }, ...full];
    seen.set(l, all);
  }
  return all;
}
const mistakesOf = (l: Level) => [...new Set(boards(l).map((b) => b.result))].filter((r) => r !== 'win').sort();
/** One set of three. The right wiring comes once, at a different place each time, and no result comes twice. */
export function guesses(n: number, places: Place[]): Guess[] {
  const pool = places.filter((p) => GUESSABLE.includes(p)),
    winner = pick(n * 5 + 1, ROUNDS),
    levels = Array.from({ length: ROUNDS }, (_, i) => {
      const number = LEVELS.findIndex((l) => l.id === pool[(n + i) % pool.length]),
        base = number ? LEVELS[number] : { ...LEVELS[0], given: {} },
        order = Math.floor(n / 5 + i) % ORDERS(base.id);
      return { number, order, level: remix(base, order) };
    });
  // the two boards with a mistake fail in two different ways
  const [p, q] = [0, 1, 2].filter((i) => i !== winner),
    pairs = mistakesOf(levels[p].level).flatMap((a) =>
      mistakesOf(levels[q].level)
        .filter((b) => b !== a)
        .map((b) => [a, b]),
    ),
    [first, second] = pairs[pick(n * 7, pairs.length)];
  return levels.map(({ number, order, level }, i) => {
    const truth: Result = i === winner ? 'win' : i === p ? first : second,
      kinds = mistakesOf(level),
      same = boards(level).filter((b) => b.result === truth),
      { placed } = same[pick(n * 11 + i, same.length)],
      // the other cards: that it works, and things this board could really do
      more = [...new Set([...kinds, ...OTHERS])].filter((r) => r !== truth),
      near = Math.max(1, kinds.length - +(truth !== 'win')),
      other = more[pick(n * 13 + i, near)],
      choices = [truth, other, truth === 'win' ? more.find((r) => r !== other)! : 'win'],
      turn = pick(n * 17 + i * 5, 3);
    return {
      job: { n: number, level, order, kind: 'wire', start: { ...placed }, fixed: level.plugs.map((x) => x.id), symptom: null },
      choices: choices.map((_, k) => choices[(k + turn) % 3]),
      truth,
    };
  });
}
/** The circuit's answer, for tests and for the end of a round. */
export const answer = (g: Guess) => judge(g.job.level, g.job.start);
/** The boards of the five rounds on the path. */
export const SETS: Place[][] = [
  ['bulb', 'fan', 'tv'],
  ['lights', 'wash', 'fan'],
  ['sound', 'tea', 'cooler'],
  ['temple', 'lorry', 'farm'],
  ['mill', 'farm', 'lorry'],
];
