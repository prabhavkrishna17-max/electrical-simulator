import { describe, expect, it } from 'vitest';
import {
  across,
  advise,
  alive,
  dynamo,
  found,
  hoursPerUnit,
  isShort,
  joined,
  LABS,
  melt,
  probe,
  QUESTS,
  read,
  spin,
  struck,
  THINGS,
  through,
  watts,
  type Bench,
  type Wire,
} from '../src/labs';
const bench = (parts: Bench['parts'], wires: Wire[], acted: Bench['acted'] = {}): Bench => ({ parts, wires, acted });

describe('the practice board', () => {
  it('one lamp: 6 V over 24 + 0.8 + 0.04 ohm', () => {
    const r = read(
      bench({ m: 'bulb' }, [
        ['+', 'm1'],
        ['-', 'm0'],
      ]),
    );
    // 6 / 24.84 = 0.24155 A; on the lamp 0.24155 x 24 = 5.797 V = 0.966 of 6 V
    expect(r.battery).toBeCloseTo(0.24155, 4);
    expect(r.share.m).toBeCloseTo(-0.9662, 3);
    expect(alive(r, 'm')).toBe(2);
  });
  it('one wire alone gives nothing', () => expect(alive(read(bench({ m: 'bulb' }, [['+', 'm1']])), 'm')).toBe(0));
  it('two lamps one after the other share the voltage; side by side both get all of it', () => {
    const row = read(
      bench({ a: 'bulb', b: 'bulb' }, [
        ['+', 'b1'],
        ['b0', 'a1'],
        ['a0', '-'],
      ]),
    );
    // 6 / (48 + 0.8 + 0.06) = 0.1228 A, 2.947 V each = 0.491
    expect(Math.abs(row.share.a!)).toBeCloseTo(0.4912, 3);
    expect([alive(row, 'a'), alive(row, 'b')]).toEqual([1, 1]);
    const side = read(
      bench({ a: 'bulb', b: 'bulb' }, [
        ['+', 'b1'],
        ['b1', 'a1'],
        ['a0', 'b0'],
        ['-', 'a0'],
      ]),
    );
    expect([alive(side, 'a'), alive(side, 'b')]).toEqual([2, 2]);
  });
  it('a wire from plus to minus is a short circuit: 6 / 0.82 = 7.3 A', () => {
    const r = read(bench({ m: 'bulb' }, [['+', '-']]));
    expect(r.battery).toBeCloseTo(7.317, 2);
    expect(isShort(r)).toBe(true);
  });
  it('the fuse melts only when it carries the short', () => {
    const wires: Wire[] = [
      ['+', 'b1'],
      ['b0', 'a1'],
      ['-', 'a0'],
    ];
    expect(melt(bench({ a: 'fuse', b: 'bulb' }, wires))).toEqual([]);
    expect(melt(bench({ a: 'fuse', b: 'bulb' }, [...wires, ['b0', 'b1']]))).toEqual(['a']);
    expect(melt(bench({ a: 'fuse', b: 'bulb' }, [...wires, ['+', '-']]))).toEqual([]);
  });
  it('an LED works in one direction only', () => {
    expect(
      alive(
        read(
          bench({ a: 'led' }, [
            ['+', 'a0'],
            ['-', 'a1'],
          ]),
        ),
        'a',
      ),
    ).toBe(2);
    expect(
      alive(
        read(
          bench({ a: 'led' }, [
            ['+', 'a1'],
            ['-', 'a0'],
          ]),
        ),
        'a',
      ),
    ).toBe(0);
  });
  it('a motor turns the other way when its wires are changed', () => {
    const s = (w: Wire[]) => Math.sign(read(bench({ m: 'motor' }, w)).share.m!);
    expect(
      s([
        ['+', 'm0'],
        ['-', 'm1'],
      ]),
    ).toBe(1);
    expect(
      s([
        ['+', 'm1'],
        ['-', 'm0'],
      ]),
    ).toBe(-1);
  });
  it('knows which posts are joined', () => {
    const w: Wire[] = [
      ['+', 'a0'],
      ['a1', 'b0'],
      ['b0', '-'],
    ];
    expect(joined(w, 'a1', '-')).toBe(true);
    expect(joined(w, '+', '-')).toBe(false);
    expect(joined(w, 'c0', 'd1')).toBe(false);
  });
});

describe('experiments', () => {
  const acted = (b: Bench, s: keyof Bench['acted'], v = true): Bench => ({ ...b, acted: { ...b.acted, [s]: v } });
  it.each(LABS.filter((l) => QUESTS[l]))('%s: following the hand finishes every step', (lab) => {
    const { parts, steps } = QUESTS[lab]!;
    let b = bench(parts, []),
      lift = 0;
    steps.forEach((step, n) => {
      expect(step.done(b, read(b), lift), `${lab} ${n} is not finished at the start`).toBe(false);
      for (let i = 0; i < 12 && !step.done(b, read(b), lift); i++) {
        const g = advise(b, step);
        if (g && 'wire' in g) b = { ...b, wires: [...b.wires, g.wire] };
        else if (g && 'cut' in g) b = { ...b, wires: b.wires.filter((w) => w !== g.cut) };
        else if (g) {
          const k = b.parts[g.tap];
          b = acted(b, g.tap, k === 'fuse' ? false : k === 'button' ? true : !b.acted[g.tap]);
          if (lab === 'hands') b = acted(b, 'd');
        }
        for (const s of melt(b)) b = acted(b, s);
        expect(isShort(read(b))).toBe(false);
        const turn = read(b).share.m ?? 0;
        if (lab === 'winch') lift = turn > 0.2 ? 1 : turn < -0.2 ? 0 : lift;
      }
      expect(step.done(b, read(b), lift), `${lab} step ${n}`).toBe(true);
    });
  });
  it('a bell that always rings is not finished', () => {
    const b = bench({ a: 'bell', b: 'button' }, [
      ['+', 'a1'],
      ['-', 'a0'],
    ]);
    expect(QUESTS.bell!.steps[0].done(b, read(b), 0)).toBe(false);
  });
  it('finds what a board shows', () => {
    const see = (b: Bench, turned = 0) => found(b, read(b), turned).sort();
    expect(
      see(
        bench({ a: 'bulb' }, [
          ['+', 'a1'],
          ['-', 'a0'],
        ]),
      ),
    ).toEqual(['light']);
    expect(
      see(
        bench({ a: 'bulb', b: 'bulb' }, [
          ['+', 'b1'],
          ['b0', 'a1'],
          ['a0', '-'],
        ]),
      ),
    ).toEqual(['dim']);
    expect(
      see(
        bench({ a: 'led' }, [
          ['+', 'a1'],
          ['-', 'a0'],
        ]),
      ),
    ).toEqual(['blocked']);
    expect(
      see(
        bench({ a: 'motor' }, [
          ['+', 'a1'],
          ['-', 'a0'],
        ]),
        1,
      ),
    ).toEqual(['back', 'turn']);
    const keys = bench(
      { a: 'bell', c: 'button', d: 'button' },
      [
        ['+', 'c0'],
        ['c1', 'd0'],
        ['d1', 'a0'],
        ['a1', '-'],
      ],
      { c: true, d: true },
    );
    expect(see(keys)).toEqual(['both', 'ring']);
    const side = bench(
      { a: 'bulb', c: 'switch', d: 'switch' },
      [
        ['+', 'c0'],
        ['+', 'd0'],
        ['c1', 'd1'],
        ['d1', 'a0'],
        ['a1', '-'],
      ],
      { c: true },
    );
    expect(see(side)).toEqual(['either', 'light', 'switched']);
  });
});

describe('the other experiments', () => {
  it('only metal lets the power through', () => {
    expect(THINGS.filter((t) => through(t) > 0.9).sort()).toEqual(['bangle', 'key', 'pin', 'spoon']);
    expect(THINGS.filter((t) => through(t) < 0.01)).toHaveLength(4);
    expect(through(null)).toBeLessThan(0.01);
  });
  it('the tester lights as far as the wire is whole', () => {
    for (let broken = 0; broken < 8; broken++)
      for (let post = 1; post < 9; post++) expect(probe(post, broken) > 0.5, `${post} ${broken}`).toBe(post <= broken);
  });
  it('a bird on one wire is not hurt; between two wires it gets 398 V, to the pole 230 V', () => {
    expect(across(0, 0)).toBe(0);
    expect(across(0, 1)).toBeCloseTo(230 * Math.sqrt(3), 1);
    expect(across(2, 'pole')).toBeCloseTo(230, 1);
    expect([struck(1, 1), struck(0, 1), struck(1, 'pole')]).toEqual([false, true, true]);
  });
  it('one unit runs a 9 W lamp for 111 hours and a 2000 W kettle for half an hour', () => {
    expect(hoursPerUnit(watts('led'))).toBeCloseTo(111.1, 1);
    expect(hoursPerUnit(watts('kettle'))).toBe(0.5);
  });
  it('dynamo: 6 V at one turn a second, 12 ohm lamp, 2 ohm winding: 6 x 12 / 14 = 5.14 V', () => {
    expect(dynamo(1, 1)).toBeCloseTo(5.1429 / 6, 3);
    // three lamps are 4 ohm together: 6 x 4 / 6 = 4 V
    expect(dynamo(1, 3)).toBeCloseTo(4 / 6, 3);
    expect(dynamo(0, 1)).toBe(0);
  });
  it('three lamps make the wheel heavier than one', () => {
    const after = (lamps: number) => {
      let c = { speed: 0, share: 0 };
      for (let i = 0; i < 400; i++) c = spin(c, 1.6, lamps, 0.016);
      return c;
    };
    expect(after(1).speed).toBeGreaterThan(after(3).speed * 1.12);
    expect(after(1).share).toBeGreaterThan(0.75);
    let c = after(3);
    for (let i = 0; i < 600; i++) c = spin(c, null, 3, 0.016);
    expect(c.speed).toBeLessThan(0.05);
  });
});
