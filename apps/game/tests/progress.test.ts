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

it('remembers finished jobs and keeps the better stars', async () => {
  const { progress, starsFor } = await load();
  expect(progress.done).toBe(0);
  progress.earn(0, starsFor(1));
  progress.earn(0, starsFor(4));
  progress.finish(0);
  progress.finish(0);
  const again = (await load()).progress;
  expect(again.done).toBe(1);
  expect(again.stars).toEqual({ 0: 2 }); // finishing the same job twice counts once
});
it('a night of ten jobs ends with a party, and starting again forgets everything', async () => {
  const { progress } = await load();
  for (let n = 0; n < 10; n++) progress.finish(n);
  expect(progress.party).toBe(true);
  progress.restart();
  expect((await load()).progress).toMatchObject({ done: 0, party: false, stars: {} });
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
  other.finish(0);
  expect(other.done).toBe(1);
});
it('stars from the first version move to their level', async () => {
  // before, stars were kept under the name of the place, and under fix.<place> for repairs
  memory.set('current.done', '23');
  memory.set('current.stars', JSON.stringify({ bulb: 3, fan: 1, 'fix.bulb': 2, 'fix.wheel': 3, nonsense: 3 }));
  const { progress } = await load();
  expect(progress.stars).toEqual({ 0: 3, 1: 1, 20: 2, 19: 3 });
  expect(progress.total()).toBe(9);
});
