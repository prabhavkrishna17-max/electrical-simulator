import { describe, expect, test } from 'vitest';
import { P } from '../../../packages/circuit/parameters';
import machines from '../src/machines.json';
import { DEVICES, GIFTS, HOUSES, long, Night, POLES, RULES, SECOND, SOURCE, TWISTS, WAYS, wayOf, type Gift } from '../src/night';
import { playOn, type Bot } from './bots';

const house = P.houseLamps * machines.watts.bulb + machines.watts.fan;
/** A night in which only these houses are at home, and nobody switches anything on. */
function quiet(poles: number[], wires = 20) {
  const g = new Night(1);
  for (const i of HOUSES) g.houses[i].awake = poles.includes(i);
  g.plan = { ...g.plan, hunger: 0, twists: [], length: 1e6, patience: 1e6 };
  g.left = wires;
  return g;
}
const run = (g: Night, seconds: number, dt = 0.02) => {
  for (let t = 0; t < seconds; t += dt) g.step(dt);
};

describe('the street', () => {
  test('no two wires cross, so a finger always knows which one is meant', () => {
    const at = (p: number) => POLES[p].at,
      side = (a: number[], b: number[], c: number[]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    for (const [i, [a, b]] of WAYS.entries())
      for (const [c, d] of WAYS.slice(i + 1)) {
        if ([a, b].includes(c) || [a, b].includes(d)) continue;
        const cross =
          side(at(a), at(b), at(c)) * side(at(a), at(b), at(d)) < 0 && side(at(c), at(d), at(a)) * side(at(c), at(d), at(b)) < 0;
        expect(cross, `${a}-${b} and ${c}-${d}`).toBe(false);
      }
  });
  test('every pole can be reached in two ways', () => {
    for (const i of POLES.keys()) expect(WAYS.filter((w) => w.includes(i)).length, POLES[i].id).toBeGreaterThan(1);
    expect(POLES[SOURCE].kind).toBe('source');
    expect(SECOND).toBeGreaterThan(0);
  });
});

describe('the circuit', () => {
  test('worked by hand: two houses, one behind the other', () => {
    // A house: 4 lamps of 60 W and a fan of 75 W are 315 W. At 230 V that is 230² / 315 = 167.94 ohms.
    expect(house).toBe(315);
    const g = quiet([4, 7]);
    g.lay([SOURCE, 4, 7]);
    run(g, 1);
    const load = P.supplyVoltage ** 2 / 315,
      source = P.supplyPhaseResistance / 4,
      // pole 0 at (-0.5, 0), pole 4 at (-1, 13.5): 13.51 m. Pole 7 at (0.6, 27.5): 14.09 m. There and back
      first = (2 * Math.hypot(0.5, 13.5) * P.wireResistancePerKm) / 1000,
      second = (2 * Math.hypot(1.6, 14) * P.wireResistancePerKm) / 1000;
    expect(long(wayOf(SOURCE, 4))).toBeCloseTo(13.509, 3);
    expect(long(wayOf(4, 7))).toBeCloseTo(14.091, 3);
    // a ladder, from the far end to the supply
    const behind = (load * (second + load)) / (load + second + load),
      total = P.supplyVoltage / (source + first + behind);
    expect(g.wire(wayOf(SOURCE, 4))!.amps).toBeCloseTo(total, 3);
    expect(g.wire(wayOf(4, 7))!.amps).toBeCloseTo((total * behind) / (second + load), 3);
    expect(g.houses[7].share).toBeLessThan(g.houses[4].share);
    expect(g.houses[7].lit).toBe(true);
  });
  test('two ways share the current', () => {
    const g = quiet([3, 4]);
    g.lay([SOURCE, 4, 3]);
    run(g, 1);
    const alone = g.wire(wayOf(SOURCE, 4))!.amps;
    g.lay([SOURCE, 3]);
    run(g, 1);
    const a = g.wire(wayOf(SOURCE, 4))!.amps,
      b = g.wire(wayOf(SOURCE, 3))!.amps;
    expect(a).toBeLessThan(alone * 0.75);
    expect(a + b).toBeCloseTo(alone, 1);
  });
  test('a wire burns only above its limit, and as fast as the formula says', () => {
    // heat goes to (I / limit)² with the time constant T; it burns at B. So it takes T · ln(q / (q - B)) with q = (I / limit)²
    const burns = (amps: number) => {
      const g = quiet([4]);
      g.lay([SOURCE, 4]);
      run(g, 0.3);
      const watts = amps * P.supplyVoltage;
      g.need = () => 0;
      g.need = (i) => (i === 4 ? watts : 0);
      let t = 0;
      g.wire(wayOf(SOURCE, 4))!.heat = 0;
      for (; t < 40 && g.wires.length; t += 0.01) g.step(0.01);
      return g.wires.length ? null : t;
    };
    expect(burns(P.streetWireAmps * 1.1)).toBeNull();
    const q = 1.5 ** 2;
    expect(burns(P.streetWireAmps * 1.5)!).toBeCloseTo(P.streetWireHeatTime * Math.log(q / (q - P.streetWireBurnHeat)), 0);
  });
  test('LED lamps need less, a thick wire carries more', () => {
    const g = quiet([4]);
    expect(g.need(4)).toBe(315);
    g.gifts = ['led', 'thick'];
    expect(g.need(4)).toBe(P.houseLamps * machines.watts.led + machines.watts.fan);
    expect(g.most).toBe(P.streetThickWireAmps);
  });
  test('with a breaker the wire is switched off and can be used again', () => {
    const g = quiet([4]);
    g.gifts = ['breaker'];
    g.lay([SOURCE, 4]);
    run(g, 0.3);
    const need = g.need;
    g.need = () => 5000;
    run(g, 6);
    const w = g.wire(wayOf(SOURCE, 4))!;
    expect(w.off).toBe(true);
    expect(g.houses[4].lit).toBe(false);
    g.need = need;
    g.tap(w.way);
    run(g, 0.3);
    expect(g.houses[4].lit).toBe(true);
  });
});

describe('the rules', () => {
  test('a line is laid dead; its switches close one after the other when the finger has let go', () => {
    const g = quiet([4, 7]);
    g.lay([SOURCE, 4, 7]);
    expect(g.wires.every((w) => w.wait > 0 && w.amps === 0)).toBe(true);
    expect(g.houses[4].lit || g.houses[7].lit).toBe(false);
    run(g, RULES.run * 1.5);
    expect([g.houses[4].lit, g.houses[7].lit]).toEqual([true, false]);
    run(g, RULES.run);
    expect(g.houses[7].lit).toBe(true);
  });
  test('a longer chain gives more for every house', () => {
    const g = quiet([4, 7, 10]);
    g.lay([SOURCE, 4, 7, 10]);
    run(g, 1);
    expect(g.events.filter((e) => e.type === 'lit').map((e) => (e as { points: number }).points)).toEqual([100, 200, 300]);
  });
  test('no wire, no line; and a wire that is taken back can be used again', () => {
    const g = quiet([4, 7], 1);
    expect(g.lay([SOURCE, 4, 7])).toBe(1);
    expect(g.lay([4, 7])).toBe(0);
    g.tap(wayOf(SOURCE, 4));
    expect(g.left).toBe(1);
    expect(g.wires).toHaveLength(0);
  });
  test('a beginner has all the time in the world, but who does nothing loses in the first night', () => {
    const g = new Night(3);
    g.still = true;
    run(g, 60, 0.1);
    expect([g.time, g.hearts]).toEqual([0, 3]);
    g.still = false;
    run(g, 60, 0.1);
    expect(g.state).toBe('over');
    expect(g.n).toBe(0);
    expect(g.score).toBe(0);
    expect(g.story!.why).toBe('slow');
  });
  test('a storm cannot take the light from a house with two ways', () => {
    const g = quiet([3, 4]);
    g.lay([SOURCE, 4, 3]);
    run(g, 1);
    expect(g.behind(wayOf(SOURCE, 4))).toBe(2);
    g.lay([SOURCE, 3]);
    run(g, 1);
    for (const w of g.wires) expect(g.behind(w.way)).toBe(0);
  });
  test('gifts: always two different ones, and nothing that is already there', () => {
    for (let seed = 1; seed < 60; seed++) {
      const g = new Night(seed);
      g.n = seed % 9;
      g.gifts = GIFTS.filter((_, i) => (seed >> i) & 1) as Gift[];
      const two = g.offers();
      expect(new Set(two).size).toBe(two.length);
      expect(two.length).toBeGreaterThan(0);
      for (const x of two) expect(x === 'wires' || !g.gifts.includes(x)).toBe(true);
    }
  });
  test('the same number gives the same night', () => {
    const [a, b] = [playOn(9, 'tidy'), playOn(9, 'tidy')];
    expect([a.g.score, a.g.n, a.clock]).toEqual([b.g.score, b.g.n, b.clock]);
  });
  test('everything that can happen does happen', () => {
    const seen = new Set<string>(),
      all = [1, 2, 3, 4, 5, 6].map((s) =>
        playOn(s, 'careless', undefined, (e) => seen.add(e.type === 'twist' ? e.twist : e.type === 'on' ? e.what : e.type)),
      );
    expect(all.length).toBe(6);
    for (const x of [
      'cut',
      'lit',
      'dark',
      'wake',
      'heart',
      'burn',
      'hot',
      'saved',
      'storm',
      'full',
      'dawn',
      'over',
      ...TWISTS,
      ...DEVICES,
    ])
      expect(seen, x).toContain(x);
  });
});

/** Robots play the whole game. It is a game of skill if the better player always comes further. */
test('who plays better comes further, and nobody plays for ever', () => {
  const middle = (b: Bot) => {
    const all = Array.from({ length: 21 }, (_, i) => playOn(i * 77 + 5, b)),
      mid = (x: number[]) => x.sort((p, q) => p - q)[10];
    return {
      score: mid(all.map((a) => a.g.score)),
      night: mid(all.map((a) => a.g.n + 1)),
      seconds: mid(all.map((a) => a.clock)),
    };
  };
  const beginner = middle('beginner'),
    careless = middle('careless'),
    clever = middle('clever');
  expect(beginner.night).toBeGreaterThanOrEqual(3);
  expect(beginner.seconds).toBeGreaterThan(40);
  expect(beginner.seconds).toBeLessThan(150);
  expect(careless.score).toBeGreaterThan(beginner.score * 2);
  expect(clever.score).toBeGreaterThan(careless.score * 1.4);
  expect(clever.seconds).toBeLessThan(600);
}, 60000);
