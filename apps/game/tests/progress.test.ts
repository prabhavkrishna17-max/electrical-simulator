import { beforeEach, expect, it, vi } from 'vitest';

const memory = new Map<string, string>();
const load = async () => {
  vi.resetModules();
  return import('../src/progress');
};
beforeEach(() => {
  memory.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, v),
  });
});

it('remembers finished levels and keeps the better stars', async () => {
  const { progress, starsFor } = await load();
  expect(progress.done).toBe(0);
  expect(progress.finish(0, starsFor(1))).toBe(true);
  expect(progress.finish(0, starsFor(4))).toBe(false);
  const again = (await load()).progress;
  expect(again.done).toBe(1); // finishing the same level twice counts once
  expect(again.stars).toEqual({ 0: 2 });
});
it('ten levels end with a party, and starting again forgets everything', async () => {
  const { progress, lamps } = await load();
  for (let n = 0; n < 10; n++) progress.finish(n, 3);
  expect(progress.party).toBe(true);
  expect(lamps()).toBe(10);
  progress.party = false;
  progress.finish(10, 3);
  expect(lamps()).toBe(1);
  progress.restart();
  expect((await load()).progress).toMatchObject({ done: 0, calls: 0, extra: 0, party: false, stars: {} });
});
it('repair calls open after three levels, count once each, and add their stars', async () => {
  const { progress } = await load();
  expect(progress.callsOpen).toBe(false);
  for (let n = 0; n < 3; n++) progress.finish(n, 3);
  expect(progress.callsOpen).toBe(true);
  progress.repaired(0, 2);
  progress.repaired(0, 3); // the same call again
  progress.repaired(1, 1);
  const again = (await load()).progress;
  expect(again).toMatchObject({ done: 3, calls: 2, extra: 3 });
  expect(again.total()).toBe(12);
});
it('broken or missing memory never stops the game', async () => {
  for (const [k, v] of [
    ['done', 'abc'],
    ['stars', '{"fan":99,"tv":3'],
    ['lang', 'xx'],
  ])
    memory.set(`current.${k}`, v);
  const { progress } = await load();
  expect(progress).toMatchObject({ done: 0, stars: {} });
  expect(['ta', 'hi', 'en']).toContain(progress.lang);
  vi.stubGlobal('localStorage', {
    getItem: () => {
      throw new Error('private window');
    },
    setItem: () => {
      throw new Error('private window');
    },
  });
  const other = (await load()).progress;
  other.finish(0, 3);
  expect(other.done).toBe(1);
});
it('later nights of the older game become repair calls, and no star is lost', async () => {
  memory.set('current.done', '23');
  memory.set('current.stars', JSON.stringify({ 0: 3, 9: 2, 10: 3, 22: 1 }));
  const { progress } = await load();
  expect(progress).toMatchObject({ done: 10, calls: 13, stars: { 0: 3, 9: 2 }, extra: 4 });
  expect(progress.total()).toBe(9);
  progress.finish(10, 3);
  expect((await load()).progress).toMatchObject({ done: 11, calls: 13, extra: 4 }); // converted once, not again
});
it('stars from the very first version, kept under the name of the place', async () => {
  memory.set('current.done', '23');
  memory.set('current.stars', JSON.stringify({ bulb: 3, fan: 1, 'fix.bulb': 2, 'fix.wheel': 3, nonsense: 3 }));
  const { progress } = await load();
  expect(progress).toMatchObject({ done: 10, calls: 13, stars: { 0: 3, 1: 1 }, extra: 5 });
});
