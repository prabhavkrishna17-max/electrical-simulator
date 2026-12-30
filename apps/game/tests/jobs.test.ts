import { expect, it } from 'vitest';
import { judge, nearest } from '../src/circuit';
import { call, CALLS_FROM, job, mistakes, placeNumbers } from '../src/jobs';
import { LEVELS } from '../src/levels';
import { ALL, PATH, placesBefore, split } from '../src/path';

const first = (n: number) => Array.from({ length: n }, (_, i) => i);

it('a level starts with nothing but its given wires', () => {
  LEVELS.forEach((l, n) => expect(job(n)).toMatchObject({ kind: 'wire', start: l.given, symptom: null }));
});
it('every repair call really has the fault it names, and can be repaired', () => {
  const kinds = new Set<string>();
  for (let n = 0; n < 80; n++) {
    const j = call(n, first(20));
    expect(j).toMatchObject({ n, kind: 'repair' });
    expect(judge(j.level, j.start)).toBe(j.symptom);
    kinds.add(j.symptom!);
    expect(call(n, first(20))).toEqual(j);
    expect(judge(j.level, nearest(j.level, j.start))).toBe('win');
    expect(Object.keys(j.start).length).toBeGreaterThanOrEqual(j.level.holes.length - 1);
  }
  expect([...kinds].sort()).toEqual([
    'back',
    'boom',
    'burn',
    'cut',
    'dark',
    'guard',
    'half',
    'nostop',
    'over',
    'pop',
    'stuck',
    'swap',
    'trip',
    'weak',
    'zap',
  ]);
});
it('people call only from places the player knows, and never from the same place twice running', () => {
  for (let done = CALLS_FROM; done <= LEVELS.length; done++) {
    const places = Array.from({ length: done * 3 }, (_, n) => LEVELS.findIndex((l) => l.id === call(n, first(done)).level.id));
    expect(Math.max(...places)).toBeLessThan(done);
    expect(new Set(places.slice(0, done)).size).toBe(done); // each place once in a round
    places.forEach((p, i) => i && expect(p, `call ${i} of ${done}`).not.toBe(places[i - 1]));
  }
});
it('one round of repairs shows many kinds of mistakes', () => {
  for (const round of [0, 1, 2]) {
    const kinds = LEVELS.map((_, i) => call(round * 20 + i, first(20)).symptom);
    expect(new Set(kinds).size).toBeGreaterThanOrEqual(12);
    for (const k of new Set(kinds)) expect(kinds.filter((x) => x === k).length, `${k} in round ${round}`).toBeLessThanOrEqual(4);
  }
});
it('a washing machine without its green wire works, so it is never offered as a fault you could see', () => {
  const l = LEVELS.find((x) => x.id === 'wash')!;
  expect(judge(l, { red: 'a.L', black: 'a.N' })).toBe('win');
  expect(mistakes(l).every((m) => m.placed.green)).toBe(true);
});
it('a call comes only from the places it is given, however few', () => {
  const pool = placeNumbers(['wash', 'bulb', 'stairs']);
  expect(pool).toEqual([0, 4, 12]);
  for (let n = 0; n < 12; n++) expect(pool).toContain(LEVELS.findIndex((l) => l.id === call(n, pool).level.id));
});
it('the path: ten ideas, forty steps, every place and experiment once, and never the same kind of play twice running', () => {
  expect(PATH).toHaveLength(10);
  expect(PATH.every((c) => c.steps.length === 4)).toBe(true);
  expect(new Set(ALL).size).toBe(40);
  expect(ALL.filter((s) => s.startsWith('wire.')).length).toBe(LEVELS.length);
  ALL.forEach((s, i) => i && expect(split(s).kind, s).not.toBe(split(ALL[i - 1]).kind));
  expect(placesBefore('repair.0')).toEqual(['bulb', 'fan', 'tv', 'street', 'wash', 'pump', 'lights', 'temple', 'sound']);
});
