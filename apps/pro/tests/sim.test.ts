import { makeCall, solvable, symptomOf } from '../src/game/calls';
import { describe, expect, it } from 'vitest';
import params from '../../../packages/circuit/parameters.json';
import { P } from '../../../packages/circuit/parameters';
import { heat, overloadSeconds, warm } from '../../../packages/circuit/protection';
import { EARTH, solve } from '../../../packages/circuit/solver';
import { diagnose, jointWatts, level, nextHint, problems, run, volts } from '../src/game/engine';
import { LEVELS } from '../src/game/levels';
import { wireMm } from '../src/game/routing';
import type { ApplianceId, Level, Setup } from '../src/game/types';

const lv = (id: string) => LEVELS.find((l) => l.id === id)!;
const setup = (pairs: [string, string][], o: Partial<Setup> = {}): Setup => ({
  wires: pairs.map(([a, b], id) => ({ id, a, b, colour: 'red' })), switches: {}, plugged: {}, power: true, ...o,
});
const on = { s1: true, s2: true };

describe('solver against hand calculations', () => {
  it('Ohm: 230 V across 10 + 13 ohm gives 10 A and 130 V in the middle', () => {
    const r = solve([{ id: 's', a: EARTH, b: 'x', ohms: 10, emf: 230 }, { id: 'l', a: 'x', b: EARTH, ohms: 13 }], 1e-12);
    expect(r.amps.l).toBeCloseTo(10, 6);
    expect(r.volts.x).toBeCloseTo(130, 6);
  });
  it('current is conserved at a junction', () => {
    const r = solve([{ id: 's', a: EARTH, b: 'x', ohms: 1, emf: 230 }, { id: 'p', a: 'x', b: EARTH, ohms: 20 }, { id: 'q', a: 'x', b: EARTH, ohms: 30 }], 1e-12);
    expect(r.amps.s).toBeCloseTo(r.amps.p + r.amps.q, 6);
    expect(r.amps.s).toBeCloseTo(230 / 13, 6); // 20 || 30 = 12, plus 1
  });
  it('refuses a zero-ohm branch', () => {
    expect(() => solve([{ id: 'bad', a: 'x', b: EARTH, ohms: 0 }], 1e-9)).toThrow();
  });
});

describe('wire length', () => {
  it('board to lamp: 900 up + 1180 across + 450 down + 300 tails', () => {
    expect(wireMm(lv('first-light').devices, 'db.L', 'lamp2.a')).toBe(2830);
  });
});

describe('what the player sees', () => {
  const L1 = lv('first-light');
  it('a 60 W lamp draws 0.26 A and nothing trips', () => {
    const r = run(L1.devices, setup(L1.guide));
    expect(r.live).toBeCloseTo(60 / 230, 2);
    expect(r.tripped).toBeNull();
    expect(level(r, 'lamp2')).toBeGreaterThan(0.99);
  });
  it('one wire only: no light, but the holder is live', () => {
    const r = run(L1.devices, setup([['db.L', 'lamp2.a']]));
    expect(level(r, 'lamp2')).toBeLessThan(0.01);
    expect(volts(r, 'lamp2.b')).toBeGreaterThan(200);
  });
  it('phase to neutral is a short: hundreds of amps, MCB trips', () => {
    const r = run(L1.devices, setup([['db.L', 'lamp2.a'], ['lamp2.a', 'db.N']]));
    // 230 / (0.24 + 0.16 + 2 x 0.01 + 5.66 m x 0.0121) = 470.8 A
    expect(r.live).toBeCloseTo(470.8, 0);
    expect(r.tripped).toBe('short');
  });
  it('returning through earth trips the RCCB, not the MCB', () => {
    expect(run(L1.devices, setup([['db.L', 'lamp2.a'], ['lamp2.b', 'db.E']])).tripped).toBe('leak');
  });
  it('phase straight to earth trips the RCCB', () => {
    expect(run(L1.devices, setup([['db.L', 'lamp2.a'], ['lamp2.a', 'db.E']])).tripped).toBe('leak');
  });
  it('with power off every house terminal is dead', () => {
    const r = run(L1.devices, setup(L1.guide, { power: false }));
    for (const t of ['db.L', 'lamp2.a', 'lamp2.b', 'db.N']) expect(volts(r, t)).toBeLessThan(1);
  });
  it('two lamps in series share the voltage', () => {
    const l = lv('two-lights');
    const s = setup([['db.L', 'lamp1.a'], ['lamp1.b', 'lamp2.a'], ['lamp2.b', 'db.N']], { switches: on });
    expect(level(run(l.devices, s), 'lamp1')).toBeCloseTo(0.5, 2);
    expect(diagnose(l, s)).toBe('dim');
  });
});

describe('protection', () => {
  const free = lv('free');
  const sockets: [string, string][] = [1, 2].flatMap((n) => ['L', 'N', 'E'].map((t) => [`db.${t}`, `socket${n}.${t}`] as [string, string]));
  const plug = (a: ApplianceId | null, b: ApplianceId | null) => setup(sockets, { plugged: { socket1: a, socket2: b } });
  it('trip time: holds at 1.13x, about 20 s at 2.55x', () => {
    expect(overloadSeconds(1.13 * P.mcbRating)).toBe(Infinity);
    expect(overloadSeconds(2.55 * P.mcbRating)).toBeGreaterThan(1);
    expect(overloadSeconds(2.55 * P.mcbRating)).toBeLessThan(60);
    expect(overloadSeconds(1.45 * P.mcbRating)).toBeLessThan(3600);
  });
  it('stepping the heat model agrees with the formula', () => {
    let h = 0, t = 0;
    while (h < 1) { h = heat(h, 12, 0.01); t += 0.01; }
    expect(t).toBeCloseTo(overloadSeconds(12), 1);
  });
  it('one iron runs; iron + kettle is a slow overload', () => {
    const one = run(free.devices, plug('iron', null)), two = run(free.devices, plug('iron', 'kettle'));
    expect(one.live).toBeCloseTo(4.3, 1);
    expect(overloadSeconds(one.live)).toBe(Infinity);
    expect(two.tripped).toBeNull();
    expect(two.live).toBeCloseTo(9.4, 0);
    expect(overloadSeconds(two.live)).toBeLessThan(200);
  });
  it('a leaking kettle trips the RCCB only when earthed; otherwise its body is live', () => {
    expect(run(free.devices, plug('badKettle', null)).tripped).toBe('leak');
    const noEarth = run(free.devices, setup(sockets.filter(([a]) => a !== 'db.E'), { plugged: { socket1: 'badKettle' } }));
    expect(noEarth.tripped).toBeNull();
    expect(volts(noEarth, 'socket1.E')).toBeGreaterThan(200);
  });
});

describe('levels', () => {
  const jobs = LEVELS.filter((l) => l.goals.length);
  it.each(jobs.map((l) => [l.id, l] as [string, Level]))('%s: guide solves it, empty does not', (_, l) => {
    expect(problems(l, setup(l.guide))).toEqual([]);
    expect(problems(l, setup([])).length).toBeGreaterThan(0);
    expect(nextHint(l, setup(l.guide))).toBeNull();
  });
  it('accepts a different correct wiring', () => {
    const s = setup([['db.L', 'board.s2o'], ['board.s2o', 'board.s1o'], ['board.s1i', 'lamp1.b'], ['board.s2i', 'lamp2.b'], ['db.N', 'lamp2.a'], ['db.N', 'lamp1.a']]);
    expect(problems(lv('two-lights'), s)).toEqual([]);
  });
  it('hidden danger: the lamp works but the holder stays live', () => {
    const l = lv('hidden-danger');
    const s = setup(l.prewired.map(([a, b]) => [a, b]), { switches: on });
    expect(level(run(l.devices, s), 'lamp2')).toBeGreaterThan(0.99);
    expect(problems(l, s)).toEqual(['liveWhenOff']);
    expect(nextHint(l, s)?.kind).toBe('remove');
  });
  it('socket faults are named', () => {
    const l = lv('safe-socket');
    expect(problems(l, setup([['db.L', 'socket1.N'], ['db.N', 'socket1.L'], ['db.E', 'socket1.E']]))).toEqual(['swapped']);
    expect(problems(l, setup([['db.L', 'socket1.L'], ['db.N', 'socket1.N']]))).toEqual(['noEarth']);
    expect(problems(l, setup([['db.L', 'socket1.L'], ['db.N', 'socket1.N'], ['db.N', 'socket1.E']]))).not.toEqual([]);
  });
  it('explains a dark lamp', () => {
    const l = lv('add-switch');
    expect(diagnose(l, setup(l.guide))).toBe('flipSwitch');
    expect(diagnose(l, setup([['db.N', 'lamp2.b']]))).toBe('noPhase');
    expect(diagnose(l, setup(l.guide.slice(0, 2)))).toBe('noNeutral');
  });
});

describe('fan with regulator', () => {
  const l = lv('fan-speed'), at = (k: number, o: Partial<Setup> = {}) => setup(l.guide, { switches: { s1: true }, dial: { r1: k }, ...o });
  it('by hand: 75 W fan is 705.3 ohm; slowest step adds 900 ohm, so 230 / 1605.8 = 0.143 A and 44% voltage', () => {
    const r = run(l.devices, at(1)); expect(r.live).toBeCloseTo(0.1432, 3); expect(level(r, 'fan')).toBeCloseTo(0.439, 2);
    expect(level(run(l.devices, at(3)), 'fan')).toBeCloseTo(705.3 / 1155.8, 2); expect(level(run(l.devices, at(5)), 'fan')).toBeGreaterThan(0.99);
  });
  it('the good wiring passes, and so does the regulator before the switch', () => {
    expect(problems(l, at(2))).toEqual([]);
    expect(problems(l, setup([['db.L', 'board.r1i'], ['board.r1o', 'board.s1i'], ['board.s1o', 'fan.b'], ['db.N', 'fan.a'], ['db.E', 'fan.E']]))).toEqual([]);
  });
  it('each mistake is named', () => {
    const no = (a: string) => l.guide.filter(([x, y]) => x !== a && y !== a);
    expect(problems(l, setup(no('fan.E')))).toEqual(['fanNoEarth']);
    expect(problems(l, setup([...no('board.r1i').filter(([x]) => x !== 'board.r1o'), ['board.s1o', 'fan.a']]))).toEqual(['noSpeed']);
    expect(problems(l, setup([...l.guide, ['db.L', 'fan.a']]))).toEqual(['fanNoControl']);
    expect(problems(l, setup([['db.L', 'fan.a'], ['fan.b', 'board.r1i'], ['board.r1o', 'board.s1i'], ['board.s1o', 'db.N'], ['db.E', 'fan.E']]))).toEqual(['fanLive']);
    expect(problems(l, setup([...l.guide, ['board.r1o', 'db.N']]))).toEqual(['trips']);
    expect(diagnose(l, setup(no('fan.b'), { switches: { s1: true } }))).toBe('fanNoNeutral'); expect(diagnose(l, setup(no('fan.a')))).toBe('fanNoPhase'); expect(diagnose(l, at(3, { switches: {} }))).toBe('flipSwitch');
  });
});

describe('one light, two switches', () => {
  const l = lv('two-way'), all: Record<string, boolean>[] = [{}, { s1: true }, { s2: true }, { s1: true, s2: true }], lit = (g: [string, string][]) => all.map((switches) => level(run(l.devices, setup(g, { switches })), 'lamp2') > 0.9);
  const N: [string, string] = ['db.N', 'lamp2.b'];
  it('lit when both rockers agree; crossing the two joining wires turns that round, and both are fine', () => {
    expect(lit(l.guide)).toEqual([true, false, false, true]); expect(problems(l, setup(l.guide))).toEqual([]);
    const crossed: [string, string][] = [['db.L', 'boardA.s1c'], ['boardA.s11', 'boardB.s22'], ['boardA.s12', 'boardB.s21'], ['boardB.s2c', 'lamp2.a'], N];
    expect(lit(crossed)).toEqual([false, true, true, false]); expect(problems(l, setup(crossed))).toEqual([]);
  });
  it('phase may start at either switch, and the hints follow', () => {
    const other: [string, string][] = [['db.L', 'boardB.s2c'], ['boardA.s11', 'boardB.s21'], ['boardA.s12', 'boardB.s22'], ['boardA.s1c', 'lamp2.a'], N];
    expect(problems(l, setup(other))).toEqual([]); expect(nextHint(l, setup(other))).toBeNull(); expect(nextHint(l, setup(other.slice(0, 1)))?.kind).toBe('add');
  });
  it('the shortcut with phase and neutral at both switches works, but leaves the dark holder live', () => {
    const g: [string, string][] = [['db.L', 'boardA.s11'], ['db.N', 'boardA.s12'], ['db.L', 'boardB.s21'], ['db.N', 'boardB.s22'], ['boardA.s1c', 'lamp2.a'], ['boardB.s2c', 'lamp2.b']];
    expect(lit(g)).toEqual([false, true, true, false]); expect(problems(l, setup(g))).toEqual(['liveWhenOff']);
  });
  it('mixing the middle and an outer screw gives a light that works in one position only', () => {
    const g: [string, string][] = [['db.L', 'boardA.s1c'], ['boardA.s11', 'boardB.s2c'], ['boardA.s12', 'boardB.s22'], ['boardB.s21', 'lamp2.a'], N];
    expect(lit(g)).toEqual([false, false, false, true]); expect(problems(l, setup(g))).toEqual(['notBoth']);
  });
});

it('every parameter states its source and status', () => {
  for (const p of Object.values(params)) { expect(p.source.length).toBeGreaterThan(10); expect(p.verification).toBeTruthy(); }
});

describe('loose joints', () => {
  const l = lv('burning-smell'), wires = l.guide.map(([a, b], id) => ({ id, a, b, colour: 'red' as const }));
  const s: Setup = { wires, switches: {}, plugged: { socket1: 'iron' }, power: true, tight: { 'socket1.L': 0 } };
  it('by hand: iron 52.9 ohm + 1.5 joint + 0.4 supply + 0.02 breakers + 0.11 wire = 54.9 ohm, 4.19 A, 26.3 W', () => {
    const r = run(l.devices, s);
    expect(r.live).toBeCloseTo(4.19, 1);
    expect(jointWatts(s, r, 'socket1.L')).toBeCloseTo(26.3, 0);
    expect(r.tripped).toBeNull(); // the breaker cannot feel it
    expect(overloadSeconds(r.live)).toBe(Infinity);
  });
  it('26.3 W at 8 K/W settles at 30 + 210 = 240 degC, and gets 63% of the way in one time constant', () => {
    expect(warm(30, 26.3, 1e6)).toBeCloseTo(240.4, 1);
    expect(warm(30, 26.3, 60)).toBeCloseTo(30 + 210.4 * 0.632, 0);
  });
  it('a 60 W lamp through the same joint stays cool', () => {
    const f = lv('first-light'), x: Setup = { wires: [{ id: 0, a: 'db.L', b: 'lamp2.a', colour: 'red' }, { id: 1, a: 'db.N', b: 'lamp2.b', colour: 'black' }], switches: {}, plugged: {}, power: true, tight: { 'lamp2.a': 0 } };
    expect(warm(30, jointWatts(x, run(f.devices, x), 'lamp2.a'), 1e6)).toBeLessThan(P.insulationLimit);
    expect(problems(f, x)).toEqual(['looseScrew']);
  });
  it('tightening it finishes the job', () => {
    expect(problems(l, s)).toContain('looseScrew'); expect(nextHint(l, s)).toEqual({ kind: 'tighten', a: 'socket1.L' });
    expect(problems(l, { ...s, tight: { 'socket1.L': 1 } })).toEqual([]); expect(jointWatts({ ...s, tight: {} }, run(l.devices, { ...s, tight: {} }), 'socket1.L')).toBe(0);
  });
});

describe('service calls', () => {
  const calls = Array.from({ length: 200 }, (_, n) => makeCall(n));
  it('the same number is always the same call', () => expect(makeCall(17)).toEqual(makeCall(17)));
  it('every call has something to notice, is not already fixed, and the hints repair it', () => {
    for (const c of calls) {
      expect(symptomOf(c, c.setup), `call ${c.n}`).toBe(c.symptom);
      expect(problems(c, c.setup).length, `call ${c.n}`).toBeGreaterThan(0);
      expect(solvable(c, c.setup), `call ${c.n}`).toBe(true);
    }
  });
  it('each fault shows itself the way it does in a house', () => {
    const seen = new Map<string, Set<string>>();
    for (const c of calls) seen.set(c.fault, (seen.get(c.fault) ?? new Set()).add(c.symptom));
    const got = Object.fromEntries([...seen].map(([k, v]) => [k, [...v].sort()]));
    expect(got).toEqual({
      broken: ['fanDead', 'lampDead', 'oneSwitch', 'socketDead'], loose: ['flicker', 'smell'], neutralSwitched: ['shockBulb'], swapped: ['socketSwapped'],
      noEarth: ['tingle'], short: ['tripsOnSwitch'], crossed: ['wrongSwitch'], bypass: ['fanFast'], strapper: ['oneSwitch'], shortcut: ['shockBulb'],
    });
  });
  it('a broken wire is live at one end and dead at the other', () => {
    const c = calls.find((x) => x.fault === 'broken' && x.setup.wires.some((w) => w.broken && w.a === 'db.L'))!;
    const w = c.setup.wires.find((x) => x.broken)!, r = run(c.devices, { ...c.setup, power: true });
    expect(volts(r, w.a)).toBeGreaterThan(200); expect(volts(r, w.b)).toBeLessThan(P.testerGlowVoltage);
  });
});
