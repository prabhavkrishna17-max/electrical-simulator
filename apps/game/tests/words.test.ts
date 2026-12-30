import { expect, it } from 'vitest';
import letters from '../src/fonts/letters.txt?raw';
import { WORDS } from '../src/words';

const texts = (o: unknown): string[] => (typeof o === 'string' ? [o] : Object.values(o as object).flatMap(texts));
it('every letter on the screen is in the fonts inside the game', () => {
  const have = new Set(letters);
  const missing = [...new Set(texts(WORDS).join(''))].filter((c) => c > ' ' && !have.has(c));
  expect(missing, 'run tools/fonts.py').toEqual([]);
});
it('all three languages say the same things', () => {
  const keys = (o: object, at = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? keys(v, `${at}${k}.`) : [at + k]));
  expect(keys(WORDS.ta).sort()).toEqual(keys(WORDS.en).sort());
  expect(keys(WORDS.hi).sort()).toEqual(keys(WORDS.en).sort());
  for (const w of Object.values(WORDS)) for (const t of texts(w)) expect(t.trim().length).toBeGreaterThan(0);
});
