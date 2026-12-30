import { expect, it } from 'vitest';
import {
  currents,
  GIVEN,
  job,
  judge,
  LEVELS,
  mistakes,
  ready,
  remix,
  wrong,
  type Level,
  type Placed,
  type Result,
} from '../src/circuit';

/** Every way to fill all the holes. */
function* fills(l: Level, given: Placed = {}, i = 0): Generator<Placed> {
  if (i === l.holes.length) {
    yield given;
    return;
  }
  for (const p of l.plugs) if (!given[p.id]) yield* fills(l, { ...given, [p.id]: l.holes[i].id }, i + 1);
}
const seen = new Set<Result>();
for (const l of LEVELS)
  it(`${l.id}: the circuit accepts the right wiring and nothing else`, () => {
    let wins = 0,
      n = 0;
    for (const placed of fills(l)) {
      const r = judge(l, placed);
      seen.add(r);
      n++;
      expect(ready(l, placed)).toBe(true);
      expect(r === 'win', `${JSON.stringify(placed)} ${r}`).toBe(wrong(l, placed).length === 0);
      wins += +(r === 'win');
    }
    expect(wins).toBeGreaterThan(0);
    expect(n).toBeGreaterThan(wins);
  });
it('every kind of mistake can really happen', () =>
  expect([...seen].sort()).toEqual(['boom', 'burn', 'dark', 'stuck', 'swap', 'trip', 'win', 'zap']));
it('the first level needs one move', () => {
  const l = LEVELS[0];
  expect(ready(l, GIVEN.bulb!)).toBe(false);
  expect(judge(l, { ...GIVEN.bulb, red: 'a.L' })).toBe('win');
});
it('washing machine with red in the earth hole makes the body live, worked by hand', () => {
  // black in L, green in N: red is alone on the metal body, so the body sits at the full 230 V.
  expect(judge(LEVELS[4], { red: 'a.E', black: 'a.L', green: 'a.N' })).toBe('zap');
});
it('sound system on thin wire, worked by hand: 2000 W / 230 V = 8.7 A, over the 6 A of the thin wire', () => {
  expect(judge(LEVELS[6], { thin: 'a.L', black: 'a.N' })).toBe('burn');
});
it('nothing overlaps: holes and loose plugs have room for a thumb', () => {
  for (const l of LEVELS) {
    const pts = [...l.holes.map((h) => h.at), ...l.plugs.filter((p) => !GIVEN[l.id]?.[p.id]).map((p) => p.rest)];
    pts.forEach((a, i) =>
      pts.slice(i + 1).forEach((b) => expect(Math.hypot(a[0] - b[0], a[1] - b[1]), `${l.id} ${a} ${b}`).toBeGreaterThan(1.05)),
    );
  }
});
it('later nights move the holes but keep the job', () => {
  for (const l of LEVELS)
    for (const night of [1, 2, 3]) {
      const m = remix(l, night),
        right = { ...GIVEN[l.id] } as Placed,
        used = new Set(Object.values(right));
      for (const p of m.plugs)
        if (p.goal && !right[p.id]) {
          const h = m.holes.find((x) => x.node === p.goal && !used.has(x.id))!;
          right[p.id] = h.id;
          used.add(h.id);
        }
      expect(judge(m, right), l.id).toBe('win');
      expect(new Set(m.holes.map((h) => String(h.at))).size).toBe(m.holes.length);
    }
});

it('every repair job really has the fault it names, and can be repaired', () => {
  const kinds = new Set<string>();
  for (let n = 0; n < 80; n++) {
    const j = job(n);
    if (n < 10) {
      expect(j.kind).toBe('wire');
      expect(j.start).toEqual(GIVEN[j.level.id] ?? {});
      continue;
    }
    expect(j.kind).toBe('repair');
    expect(judge(j.level, j.start)).toBe(j.symptom);
    kinds.add(j.symptom!);
    expect(job(n)).toEqual(j);
    const right: Placed = {};
    for (const h of j.level.holes) right[j.level.plugs.find((p) => p.goal === h.node && !right[p.id])!.id] = h.id;
    expect(judge(j.level, right)).toBe('win');
    expect(Object.keys(j.start).length).toBeGreaterThanOrEqual(j.level.holes.length - 1);
  }
  expect([...kinds].sort()).toEqual(['boom', 'burn', 'dark', 'stuck', 'swap', 'trip', 'zap']);
});
it('a washing machine without its green wire works, so it is never offered as a fault you could see', () => {
  const l = LEVELS.find((x) => x.id === 'wash')!;
  expect(judge(l, { red: 'a.L', black: 'a.N' })).toBe('win');
  expect(mistakes(l).every((m) => m.placed.green)).toBe(true);
});
it('the current goes out on red and comes back on black', () => {
  const fan = LEVELS.find((x) => x.id === 'fan')!,
    a = currents(fan, { red: 'a.L', black: 'a.N' }, true);
  expect(a.red).toBeGreaterThan(0);
  expect(a.black).toBeCloseTo(-a.red, 2);
  const wash = LEVELS.find((x) => x.id === 'wash')!,
    t = currents(wash, { red: 'a.L', green: 'a.N', black: 'a.E' }, true);
  expect(t.red).toBeGreaterThan(0);
  expect(t.green).toBeLessThan(0);
  expect(Math.abs(t.black)).toBeLessThan(0.01); // it comes back through the green wire
});

it('one night of repairs shows many kinds of mistakes', () => {
  for (const night of [1, 2, 3, 4]) {
    const kinds = LEVELS.map((_, i) => job(night * 10 + i).symptom);
    expect(new Set(kinds).size).toBeGreaterThanOrEqual(6);
    for (const k of new Set(kinds)) expect(kinds.filter((x) => x === k).length, `${k} in night ${night}`).toBeLessThanOrEqual(3);
  }
});
