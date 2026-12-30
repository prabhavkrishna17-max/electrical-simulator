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

it('remembers finished steps and keeps the better stars', async () => {
  const { progress, starsFor } = await load();
  expect(progress.next).toBe('lab.glow');
  progress.finish('lab.glow', starsFor(1));
  progress.finish('lab.glow', starsFor(4));
  const again = (await load()).progress;
  expect(again.stars).toEqual({ 'lab.glow': 2 });
  expect(again.next).toBe('wire.bulb');
  expect([again.open('wire.bulb'), again.open('guess.0')]).toEqual([true, false]);
});
it('the fourth step of an idea lights a lamp, and starting again forgets everything', async () => {
  const { progress, lamps } = await load(),
    { ALL } = await import('../src/path');
  expect(ALL.slice(0, 4).map((s) => progress.finish(s, 3))).toEqual([false, false, false, true]);
  expect([progress.party, lamps()]).toEqual([true, 1]);
  expect(progress.finish(ALL[0], 3)).toBe(false); // playing it again is no second party
  ALL.forEach((s) => progress.finish(s, 3));
  expect([lamps(), progress.allDone]).toEqual([10, true]);
  progress.discover('light');
  progress.restart();
  const again = (await load()).progress;
  expect(again).toMatchObject({ calls: 0, guesses: 0, extra: 0, party: false, stars: {} });
  expect(again.secrets.size).toBe(0);
});
it('repairs and guesses count once each, and add their stars', async () => {
  const { progress } = await load();
  expect(progress.callsOpen).toBe(false);
  for (const s of ['wire.bulb', 'wire.fan', 'wire.tv'] as const) progress.finish(s, 3);
  expect(progress.callsOpen).toBe(true);
  progress.repaired(0, 2);
  progress.repaired(0, 3); // the same call again
  progress.guessed(0, 1);
  expect(progress.discover('dim')).toBe(true);
  expect(progress.discover('dim')).toBe(false);
  const again = (await load()).progress;
  expect(again).toMatchObject({ calls: 1, guesses: 1, extra: 3 });
  expect(again.total()).toBe(12);
  expect([...again.secrets]).toEqual(['dim']);
});
it('broken or missing memory never stops the game', async () => {
  for (const [k, v] of [
    ['done', 'abc'],
    ['stars', '{"fan":99,"tv":3'],
    ['lang', 'xx'],
    ['secrets', 'light,,gold'],
    ['version', '3'],
  ])
    memory.set(`current.${k}`, v);
  const { progress } = await load();
  expect(progress).toMatchObject({ stars: {} });
  expect([...progress.secrets]).toEqual(['light']);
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
  other.finish('lab.glow', 3);
  expect(other.finished('lab.glow')).toBe(true);
});
it('version 2: finished places keep their stars, and nothing the player had open is closed', async () => {
  memory.set('current.version', '2');
  memory.set('current.done', '12');
  memory.set('current.calls', '4');
  memory.set('current.extra', '9');
  memory.set('current.stars', JSON.stringify({ 0: 3, 4: 2, 11: 1 }));
  const { progress } = await load();
  expect(progress.places).toHaveLength(12);
  expect(progress).toMatchObject({
    calls: 4,
    extra: 9,
    stars: { 'wire.bulb': 3, 'wire.wash': 2, 'wire.farm': 1, 'wire.fan': 0 },
  });
  expect(progress.total()).toBe(15);
  expect(progress.next).toBe('lab.glow');
  expect(progress.open('wire.farm')).toBe(true);
  expect(progress.open('lab.break')).toBe(true); // before a finished place
  expect(progress.open('lab.dynamo')).toBe(false);
  progress.finish('lab.glow', 3);
  expect((await load()).progress).toMatchObject({ calls: 4, extra: 9, stars: { 'lab.glow': 3, 'wire.farm': 1 } }); // converted once, not again
});
it('later nights of the first game become repair calls, and no star is lost', async () => {
  memory.set('current.done', '23');
  memory.set('current.stars', JSON.stringify({ 0: 3, 9: 2, 10: 3, 22: 1 }));
  const { progress } = await load();
  expect(progress.places).toHaveLength(10);
  expect(progress).toMatchObject({ calls: 13, stars: { 'wire.bulb': 3, 'wire.wheel': 2 }, extra: 4 });
  expect(progress.total()).toBe(9);
});
it('stars from the very first version, kept under the name of the place', async () => {
  memory.set('current.done', '23');
  memory.set('current.stars', JSON.stringify({ bulb: 3, fan: 1, 'fix.bulb': 2, 'fix.wheel': 3, nonsense: 3 }));
  const { progress } = await load();
  expect(progress).toMatchObject({ calls: 13, stars: { 'wire.bulb': 3, 'wire.fan': 1 }, extra: 5 });
});
