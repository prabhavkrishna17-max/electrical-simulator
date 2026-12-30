import { P } from '../../../../packages/circuit/parameters';
import { level, looseScrews, nextHint, problems, run, volts } from './engine';
import { LEVELS } from './levels';
import { STEPS, switchesOf, type Level, type Setup } from './types';

/**
 * Service calls. A fault is put into a healthy circuit, then the solver decides what the customer would notice.
 * The complaint is never chosen by hand, and every call is proved solvable before it is offered.
 */
export type Fault = 'broken' | 'loose' | 'neutralSwitched' | 'swapped' | 'noEarth' | 'short' | 'crossed' | 'bypass' | 'strapper' | 'shortcut';
export type Symptom = 'tripsAlways' | 'tripsOnSwitch' | 'smell' | 'flicker' | 'socketDead' | 'socketSwapped' | 'tingle' | 'wrongSwitch' | 'lampDead' | 'shockBulb' | 'fanDead' | 'fanFast' | 'oneSwitch';
export interface Call extends Level { n: number; fault: Fault; symptom: Symptom; setup: Setup }

const by = (id: string) => LEVELS.find((l) => l.id === id)!;
const join = (id: string, ...ls: Level[]): Level => ({
  id, prewired: [], devices: [...new Map(ls.flatMap((l) => l.devices).map((d) => [d.id, d])).values()],
  goals: ls.flatMap((l) => l.goals), guide: ls.flatMap((l) => l.guide),
});
const HOUSES = [by('add-switch'), by('safe-socket'), by('two-lights'), join('room', by('two-lights'), by('safe-socket')), by('fan-speed'), by('two-way')];
const FAULTS: Fault[] = ['broken', 'loose', 'neutralSwitched', 'noEarth', 'short', 'swapped', 'crossed', 'bypass', 'strapper', 'shortcut'];

/** Same call number, same call: easy to test and to talk about. */
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function healthy(l: Level): Setup {
  const wires = l.guide.map(([a, b], i) => ({ id: i + 1, a, b, colour: /\.E$/.test(a) ? 'green' as const : /db\.N|lamp\d\.b/.test(a) ? 'black' as const : 'red' as const }));
  return { wires, switches: {}, plugged: {}, power: false, tight: {} };
}

/** Put one fault in, or return null when this house has no place for it. */
function spoil(l: Level, fault: Fault, pick: <T>(x: T[]) => T): Setup | null {
  const s = healthy(l), socket = l.devices.find((d) => d.type === 'socket'), lamps = l.goals.flatMap((g) => (g.kind === 'switched' ? [g] : []));
  const move = (from: [string, string], a: string, b: string) => {
    const w = s.wires.find((x) => x.a === from[0] && x.b === from[1])!; w.a = a; w.b = b;
  };
  if (fault === 'broken') { pick(s.wires.filter((w) => w.colour !== 'green')).broken = true; return s; }
  if (fault === 'bypass') {
    if (l.id !== 'fan-speed') return null;
    s.wires = s.wires.filter((w) => w.b !== 'board.r1i'); move(['board.r1o', 'fan.a'], 'board.s1o', 'fan.a'); return s;
  }
  if (fault === 'strapper') { // the middle screw and an outer screw were mixed up
    if (l.id !== 'two-way') return null;
    move(['boardA.s11', 'boardB.s21'], 'boardA.s11', 'boardB.s2c'); move(['boardB.s2c', 'lamp2.a'], 'boardB.s21', 'lamp2.a'); return s;
  }
  if (fault === 'shortcut') { // saves a wire: each switch picks phase or neutral, so the dark lamp can be live
    if (l.id !== 'two-way') return null;
    s.wires = ([['db.L', 'boardA.s11'], ['db.N', 'boardA.s12'], ['db.L', 'boardB.s21'], ['db.N', 'boardB.s22'], ['boardA.s1c', 'lamp2.a'], ['boardB.s2c', 'lamp2.b']] as const).map(([a, b], i) => ({ id: i + 1, a, b, colour: a === 'db.N' ? 'black' : 'red' })); return s;
  }
  if (fault === 'loose') {
    if (!lamps.length && !socket) return null;
    if (socket && (!lamps.length || pick([true, false]))) { s.plugged[socket.id] = 'iron'; s.tight![pick([`${socket.id}.L`, `${socket.id}.N`])] = 0.1; }
    else { const g = pick(lamps); s.tight![pick([`${g.lamp}.a`, `${g.lamp}.b`, `board.${g.by}o`])] = 0.1; }
    return s;
  }
  if (fault === 'neutralSwitched') {
    if (lamps.length !== 1) return null;
    const { lamp, by: w } = lamps[0];
    move(['db.L', `board.${w}i`], 'db.L', `${lamp}.a`); move([`board.${w}o`, `${lamp}.a`], `${lamp}.b`, `board.${w}i`); move(['db.N', `${lamp}.b`], `board.${w}o`, 'db.N');
    s.wires.find((x) => x.b === `board.${w}i`)!.colour = 'black';
    return s;
  }
  if (fault === 'short') {
    if (!lamps.length) return null;
    const g = pick(lamps); s.wires.push({ id: 90, a: `board.${g.by}o`, b: `${g.lamp}.b`, colour: 'red' }); return s;
  }
  if (fault === 'crossed') {
    if (lamps.length < 2) return null;
    const [a, b] = lamps; move([`board.${a.by}o`, `${a.lamp}.a`], `board.${a.by}o`, `${b.lamp}.a`); move([`board.${b.by}o`, `${b.lamp}.a`], `board.${b.by}o`, `${a.lamp}.a`); return s;
  }
  if (!socket) return null;
  if (fault === 'noEarth') { s.wires = s.wires.filter((w) => w.colour !== 'green'); s.plugged[socket.id] = 'badKettle'; return s; }
  move(['db.L', `${socket.id}.L`], 'db.L', `${socket.id}.N`); move(['db.N', `${socket.id}.N`], 'db.N', `${socket.id}.L`);
  return s;
}

/** What would the people living here notice? Read from the solved circuit. */
export function symptomOf(l: Level, s: Setup): Symptom | null {
  const on = (switches: Setup['switches'], k = STEPS) => run(l.devices, { ...s, power: true, switches, dial: { r1: k } });
  if (on({}).tripped) return 'tripsAlways';
  const ways = switchesOf(l.devices);
  if (ways.some((w) => on({ [w]: true }).tripped)) return 'tripsOnSwitch';
  const all = Object.fromEntries(ways.map((w) => [w, true]));
  for (const g of l.goals) {
    if (g.kind === 'socket') {
      const r = on(all), v = level(r, g.socket, 'L', 'N');
      if (v < 0.9 && !looseScrews(s).length) return 'socketDead';
      if (s.plugged[g.socket] === 'badKettle' && volts(r, `${g.socket}.E`) > P.touchVoltageLimit) return 'tingle';
      if (volts(r, `${g.socket}.N`) > P.touchVoltageLimit) return 'socketSwapped';
    } else if (g.kind === 'fan') {
      if (level(on(all), g.fan) < 0.5) return 'fanDead';
      if (level(on(all, 1), g.fan) > 0.9) return 'fanFast';
    } else if (g.kind === 'twoWay') {
      const [a, b] = g.by, r = [on({}), on({ [a]: true }), on({ [b]: true }), on({ [a]: true, [b]: true })], lit = r.map((x) => level(x, g.lamp) > 0.5);
      if (!lit.includes(true)) return 'lampDead';
      if (lit[0] !== lit[3] || lit[1] !== lit[2] || lit[0] === lit[1]) return 'oneSwitch';
      if (r.some((x, i) => !lit[i] && Math.max(volts(x, `${g.lamp}.a`), volts(x, `${g.lamp}.b`)) > P.touchVoltageLimit)) return 'shockBulb';
    } else if (g.kind === 'switched') {
      const other = ways.filter((w) => w !== g.by).some((w) => level(on({ [w]: true }), g.lamp) > 0.9);
      if (level(on({ [g.by]: true }), g.lamp) < 0.5) return other ? 'wrongSwitch' : 'lampDead';
      const off = on({});
      if (Math.max(volts(off, `${g.lamp}.a`), volts(off, `${g.lamp}.b`)) > P.touchVoltageLimit) return 'shockBulb';
    }
  }
  const loose = looseScrews(s)[0];
  return loose ? (loose.startsWith('socket') ? 'smell' : 'flicker') : null;
}

/** Follow the hints to the end. True when they repair the house. */
export function solvable(l: Level, start: Setup): boolean {
  let s: Setup = structuredClone(start), id = 1000;
  for (let i = 0; i < 40; i++) {
    const h = nextHint(l, s);
    if (!h) return !problems(l, s).length;
    if (h.kind === 'remove') s = { ...s, wires: s.wires.filter((w) => w.id !== h.id) };
    else if (h.kind === 'add') s = { ...s, wires: [...s.wires, { id: id++, a: h.a, b: h.b, colour: 'red' }] };
    else s = { ...s, tight: { ...s.tight, [h.a]: 1 } };
  }
  return false;
}

/** Early calls use small circuits. From the fifth call any house can ring. */
export function makeCall(n: number): Call {
  const r = rng(n * 7919 + 13), pick = <T,>(x: T[]): T => x[Math.floor(r() * x.length)];
  for (let i = 0; i < 200; i++) {
    const house = n < 4 ? HOUSES[n % 2] : pick(HOUSES), fault = n < 3 ? FAULTS[n] : pick(FAULTS);
    const setup = spoil(n === 2 ? HOUSES[0] : house, fault, pick), l = n === 2 ? HOUSES[0] : house;
    const symptom = setup && symptomOf(l, setup);
    if (setup && symptom && problems(l, setup).length && solvable(l, setup))
      return { ...l, id: 'call', n, fault, symptom, setup };
  }
  throw new Error(`No solvable call for ${n}`);
}
