import { expect, it } from 'vitest';
import { LEVELS } from '../src/game/levels';
import { PLAN_WORDS } from '../src/plan/words';
import { WORDS } from '../src/ui/text';

const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
it('every language has every message with the same blanks and list length', () => {
  for (const all of [WORDS, PLAN_WORDS]) for (const [lang, w] of Object.entries(all)) for (const [k, v] of Object.entries(all.en)) {
    const x = (w as Record<string, string>)[k];
    expect(x, `${lang}.${k}`).toBeTruthy();
    expect(slots(x), `${lang}.${k}`).toBe(slots(v));
    expect(x.split('|').length, `${lang}.${k}`).toBe(v.split('|').length);
  }
});
it('every job has a title, a task and a lesson', () => {
  for (const l of LEVELS.filter((x) => x.goals.length)) for (const s of ['', '.do', '.learn']) expect(WORDS.en).toHaveProperty([l.id + s]);
});
/** Read from the Python source, so a new engine warning cannot reach the screen untranslated or with an empty blank. */
const RULES = import.meta.glob<string>('../../../packages/core/gharsim_core/*.py', { query: '?raw', import: 'default', eager: true });
it('every warning the engine can give has words, using only values the engine sends', () => {
  let n = 0;
  for (const [file, code] of Object.entries(RULES)) if (/validation|rules/.test(file)) for (const [, key, message] of code.matchAll(/^ {4}"([a-z_]+)": \("[A-Z][^"]*", \w+,\s*"([^"]*)"\)/gm)) {
    const words = (PLAN_WORDS.en as Record<string, string>)[`w_${key}`]; n++; expect(words, key).toBeTruthy();
    for (const s of words.match(/\{\w+\}/g) ?? []) expect(message, `${key} ${s}`).toContain(s);
  }
  expect(n).toBeGreaterThan(45);
});
