import { expect, it } from 'vitest';
import { answer, GUESSABLE, guesses, SETS } from '../src/guess';
import { WORDS, type End } from '../src/words';

const all = [...SETS.map((s, n) => guesses(n, s)), ...Array.from({ length: 60 }, (_, n) => guesses(n, GUESSABLE))];
it('the circuit gives the answer, and it is one of three different choices', () => {
  for (const g of all.flat()) {
    expect(answer(g)).toBe(g.truth);
    expect(g.choices).toContain(g.truth);
    expect(g.choices).toContain('win');
    expect(new Set(g.choices).size).toBe(3);
  }
});
it('one of the three boards works, the others fail in different ways', () => {
  for (const set of all) {
    expect(set.filter((g) => g.truth === 'win')).toHaveLength(1);
    expect(new Set(set.map((g) => g.truth)).size).toBe(3);
  }
});
it('the right card is not always at the same place', () => {
  const at = [0, 1, 2].map((i) => all.flat().filter((g) => g.choices[i] === g.truth).length);
  expect(Math.min(...at)).toBeGreaterThan(all.length / 2);
});
it('there are words for everything that can happen', () => {
  for (const g of all.flat())
    for (const c of g.choices) for (const w of Object.values(WORDS)) expect(w.ends[c as End], c).toBeTruthy();
});
