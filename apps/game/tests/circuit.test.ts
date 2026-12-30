import { describe, expect, it } from 'vitest';
import { P } from '../../../packages/circuit/parameters';
import { fact, fills, judge, nearest, play, ready, right, wrong } from '../src/circuit';
import { LEVELS, ORDERS, PLACES, remix, type Level, type Place, type Result } from '../src/levels';

const level = (id: Place): Level => LEVELS.find((l) => l.id === id)!;
const seen = new Set<Result>();
for (const l of LEVELS)
  it(`${l.id}: the circuit accepts some wirings and refuses the others`, () => {
    let wins = 0,
      n = 0;
    // the first level gives one wire; here it is loose too, as on a repair call
    for (const placed of fills(l, l.id === 'bulb' ? {} : l.given)) {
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
  expect([...seen].sort()).toEqual([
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
    'win',
    'zap',
  ]));
it('no place comes twice', () => {
  expect(LEVELS.map((l) => l.id)).toEqual([...PLACES]);
  expect(new Set(PLACES).size).toBe(20);
});
it('the first level needs one move', () => {
  const l = LEVELS[0];
  expect(ready(l, l.given)).toBe(false);
  expect(judge(l, { ...l.given, red: 'a.L' })).toBe('win');
});
it('nothing overlaps: holes and loose plugs have room for a thumb', () => {
  for (const l of LEVELS) {
    const pts = [...l.holes.map((h) => h.at), ...l.plugs.filter((p) => !l.given[p.id]).map((p) => p.rest)];
    pts.forEach((a, i) =>
      pts
        .slice(i + 1)
        .forEach((b) =>
          expect(Math.hypot(a[0] - b[0], a[1] - b[1]), `${l.id} ${a} ${b}`).toBeGreaterThan(l.box === 'one' ? 0.79 : 1.05),
        ),
    );
  }
});
it('repair calls move the holes but keep the job', () => {
  for (const l of LEVELS)
    for (let order = 0; order < ORDERS(l.id); order++) {
      const m = remix(l, order);
      expect(judge(m, right(m)[0]), l.id).toBe('win');
      expect(new Set(m.holes.map((h) => String(h.at))).size).toBe(m.holes.length);
    }
});

describe('worked by hand', () => {
  it('washing machine with red in the earth hole: the body is live', () => {
    // black in L, green in N: red is alone on the metal body, so the body sits at the full 230 V
    expect(judge(level('wash'), { red: 'a.E', black: 'a.L', green: 'a.N' })).toBe('zap');
  });
  it('sound system on thin wire: 2000 W / 230 V = 8.7 A, over the 6 A of the thin wire', () => {
    expect(judge(level('sound'), { thin: 'a.L', black: 'a.N' })).toBe('burn');
    expect(fact(level('sound')).amps).toBeCloseTo(8.7, 1);
  });
  it('temple: two rows for 115 V, one after the other, share 230 V', () => {
    // each row is 115² / 60 = 220 ohm, so 230 / 441 = 0.52 A flows and each row has its 115 V
    const l = level('temple'),
      m = play(l, { red: 'a.1', link: 'b.1', black: 'b.2' }).at(-1)!;
    expect(m.result).toBe('win');
    expect(m.shares[0]).toBeCloseTo(1, 2);
    expect(m.shares[1]).toBeCloseTo(1, 2);
    expect(m.amps.red).toBeCloseTo(0.52, 2);
    // red straight on the second row: that row alone has twice its voltage
    const one = play(l, { link: 'a.1', red: 'b.1', black: 'b.2' }).at(-1)!;
    expect(one.shares[1]).toBeCloseTo(2, 1);
    expect(one.result).toBe('pop');
  });
  it('farm: 300 m there and 300 m back', () => {
    // the pump is 230² / 1500 = 35.27 ohm. Two thin wires are 2 × 0.3 km × 12.1 = 7.26 ohm, two thick ones 2 × 0.3 × 1.83 = 1.10 ohm.
    // With 0.4 ohm of the street the pump keeps 35.27 / 42.9 = 82 % on thin wire and 35.27 / 36.8 = 96 % on thick wire.
    const l = level('farm'),
      share = (placed: Record<string, string>) => play(l, placed).at(-1)!.shares[0];
    expect(share({ thin: 'a.L', thinBlack: 'a.N' })).toBeCloseTo(0.82, 2);
    expect(share({ red: 'a.L', black: 'a.N' })).toBeCloseTo(0.96, 2);
    expect(judge(l, { thin: 'a.L', thinBlack: 'a.N' })).toBe('weak');
    expect(judge(l, { red: 'a.L', black: 'a.N' })).toBe('win');
    // one thin wire is enough to spoil it: 35.27 / 39.9 = 88 %
    expect(share({ thin: 'a.L', black: 'a.N' })).toBeCloseTo(0.88, 2);
    expect(judge(l, { thin: 'a.L', black: 'a.N' })).toBe('weak');
  });
  it('stairs: both switches work from every position', () => {
    const l = level('stairs'),
      film = play(l, right(l)[0]);
    expect(film.map((m) => m.runs)).toEqual([true, false, true]);
    expect(film.map((m) => m.press)).toEqual([undefined, 's1', 's2']);
  });
  it('tea shop: watts add up on one breaker', () => {
    // kettle and oven: 3800 W / 230 V = 16.5 A, more than 1.3 × 10 A. Kettle and mixer: 2500 W = 10.9 A, less.
    // All four together are 230² / 4500 = 11.8 ohm behind 0.4 ohm of street, so 222 V are left and 222 / 13.9 ohm = 16.0 A flow.
    const l = level('tea'),
      both = play(l, { a1: 'kettle.L', a2: 'oven.L', b1: 'mixer.L', b2: 'fridge.L' }).at(-1)!;
    expect(both.result).toBe('over');
    expect(both.over).toBe(0);
    expect(both.amps.a1 + both.amps.a2).toBeCloseTo(16.0, 1);
    expect(judge(l, { a1: 'kettle.L', a2: 'mixer.L', b1: 'oven.L', b2: 'fridge.L' })).toBe('win');
    expect(judge(l, { b1: 'mixer.L', a2: 'kettle.L', a1: 'fridge.L', b2: 'oven.L' })).toBe('win');
  });
  it('lorry: 12 and 12 volts are 24, or nothing, or a bang', () => {
    const l = level('lorry'),
      result = (black: string, link: string, red: string) => judge(l, { black, link, red });
    expect(result('a.N', 'y-', 'a.L')).toBe('win');
    // both pluses on the two sides of the lamps: 12 against 12, nothing flows
    expect(result('y-', 'a.N', 'a.L')).toBe('dark');
    // a battery with its own plus on its own minus: 12 V / 0.03 ohm = 400 A
    expect(result('a.N', 'a.L', 'y-')).toBe('boom');
    expect(fact(l)).toMatchObject({ volts: 24, watts: 140 });
  });
  it('hot water: TEST lets 230 V / 2700 ohm = 85 mA go another way, and the safety switch opens at 30 mA', () => {
    expect(230 / P.guardTestResistance).toBeGreaterThan(P.rccbSensitivity);
    const l = level('bath'),
      film = play(l, right(l)[0]);
    expect(film.map((m) => m.runs)).toEqual([true, false, true]);
    expect(film[1].state.open).toBe(1);
    // straight from the box: it heats, but TEST cannot stop it
    expect(judge(l, { ...l.given, red: 'a.L', black: 'a.N' })).toBe('guard');
    // out through the switch and back past it: 8.7 A go missing
    expect(judge(l, { ...l.given, safeRed: 'a.L', black: 'a.N' })).toBe('trip');
  });
  it('clinic: the street goes off and the generator takes over', () => {
    const l = level('clinic'),
      film = play(l, right(l)[0]);
    expect(film.map((m) => m.runs)).toEqual([true, false, true]);
    expect(film[1].state.cut).toBe(1);
    expect(film[2].press).toBe('turn');
  });
  it('biscuit factory: every red button stops the belt', () => {
    const l = level('factory');
    expect(play(l, right(l)[0]).map((m) => m.runs)).toEqual([true, false, true, false, true]);
    expect(judge(l, { ...l.given, red: 'a.L', loop1: 'q.in', loop2: 'p.in' })).toBe('nostop');
  });
  it('rice mill: the order of the three live wires decides the direction', () => {
    const l = level('mill'),
      way = (U: string, V: string, W_: string) => judge(l, { ...l.given, [U]: 'm.U', [V]: 'm.V', [W_]: 'm.W' });
    // red, yellow, blue in this order, wherever it starts
    expect([way('red', 'yellow', 'blue'), way('yellow', 'blue', 'red'), way('blue', 'red', 'yellow')]).toEqual([
      'win',
      'win',
      'win',
    ]);
    expect([way('yellow', 'red', 'blue'), way('red', 'blue', 'yellow'), way('blue', 'yellow', 'red')]).toEqual([
      'back',
      'back',
      'back',
    ]);
    // 3600 W on three wires: 3600 / 3 / 230 = 5.2 A in each
    expect(fact(l)).toMatchObject({ phases: 3, watts: 3600 });
    expect(fact(l).amps).toBeCloseTo(5.2, 1);
    expect(Math.abs(play(l, right(l)[0])[0].amps.red)).toBeCloseTo(5.2, 1);
  });
  it('stadium: 230 V to black, 230 × √3 = 398 V between two live wires', () => {
    const l = level('stadium');
    const good = play(l, right(l)[0]).at(-1)!;
    for (const s of good.shares) expect(s).toBeCloseTo(1, 1);
    // red on the middle point: the lamps on yellow and blue have 398 V instead of 230 V, 1.73 times too much
    const bad = play(l, { red: 'star', yellow: 'f.1', blue: 'f.2', black: 'f.3' }).at(-1)!;
    expect(bad.result).toBe('pop');
    expect(Math.max(...bad.shares)).toBeCloseTo(1.73, 1);
  });
});
it('the current goes out on red and comes back on black', () => {
  const a = play(level('fan'), { red: 'a.L', black: 'a.N' })[0].amps;
  expect(a.red).toBeGreaterThan(0);
  expect(a.black).toBeCloseTo(-a.red, 2);
  const t = play(level('wash'), { red: 'a.L', green: 'a.N', black: 'a.E' })[0].amps;
  expect(t.red).toBeGreaterThan(0);
  expect(t.green).toBeLessThan(0);
  expect(Math.abs(t.black)).toBeLessThan(0.01); // it comes back through the green wire
});
it('the hand leads to the nearest right wiring', () => {
  const tea = level('tea'),
    half = { b1: 'kettle.L', b2: 'mixer.L' };
  expect(nearest(tea, half)).toMatchObject(half); // nothing that is fine has to move
  expect(wrong(level('farm'), { thin: 'a.L', black: 'a.N' })).toEqual(['thin']);
});
