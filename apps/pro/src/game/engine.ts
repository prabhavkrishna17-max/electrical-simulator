import { isLeak, isShortCircuit } from '../../../../packages/circuit/protection';
import { P } from '../../../../packages/circuit/parameters';
import { EARTH, solve, type Branch, type Solution } from '../../../../packages/circuit/solver';
import APPLIANCES from './appliances.json';
import { wireMm } from './routing';
import { boardOf, STEPS, switchesOf, type Device, type Goal, type Level, type Setup } from './types';

const V = P.supplyVoltage;
/** Shares of full voltage: lit or running fully, not at all, and still counted as slowed down. */
const BRIGHT = 0.9, DARK = 0.05, SLOW = 0.7, TURNING = 0.25;

export interface Reading extends Solution {
  live: number; neutral: number;
  tripped: 'short' | 'leak' | null;
}

/** Extra resistance where a wire sits under a screw that is not tight. */
export const jointOhms = (s: Setup, terminal: string) => P.looseJointResistance * (1 - Math.min(1, s.tight?.[terminal] ?? 1));

/** Turn what the player built into branches and solve it. No outcome is scripted. `shake` multiplies loose-joint resistance. */
export function run(devices: Device[], s: Setup, shake = 1): Reading {
  const br: Branch[] = [
    { id: 'phase', a: EARTH, b: 'street.L', ohms: P.supplyPhaseResistance, emf: V },
    { id: 'return', a: 'street.N', b: EARTH, ohms: P.supplyNeutralResistance },
    { id: 'electrode', a: 'db.E', b: EARTH, ohms: P.earthElectrodeResistance },
  ];
  if (s.power) br.push(
    { id: 'live', a: 'street.L', b: 'db.L', ohms: P.contactResistance },
    { id: 'neutral', a: 'db.N', b: 'street.N', ohms: P.contactResistance },
  );
  for (const w of s.wires)
    if (!w.broken) br.push({ id: `w${w.id}`, a: w.a, b: w.b, ohms: (wireMm(devices, w.a, w.b) / 1e6) * P.wireResistancePerKm + (jointOhms(s, w.a) + jointOhms(s, w.b)) * shake });
  for (const d of devices) {
    if (d.type === 'board')
      for (const w of d.ways)
        if (d.kinds?.[w] === 'twoWay') br.push({ id: w, a: `${d.id}.${w}c`, b: `${d.id}.${w}${s.switches[w] ? 1 : 2}`, ohms: P.contactResistance });
        else if (d.kinds?.[w] === 'regulator') br.push({ id: w, a: `${d.id}.${w}i`, b: `${d.id}.${w}o`, ohms: P.contactResistance + P.regulatorMaxResistance * (STEPS - (s.dial?.[w] ?? STEPS)) / (STEPS - 1) });
        else if (s.switches[w]) br.push({ id: w, a: `${d.id}.${w}i`, b: `${d.id}.${w}o`, ohms: P.contactResistance });
    if (d.type === 'lamp' || d.type === 'fan') br.push({ id: d.id, a: `${d.id}.a`, b: `${d.id}.b`, ohms: V ** 2 / d.watts });
    if (s.leaky === d.id) br.push({ id: `${d.id}.leak`, a: `${d.id}.a`, b: `${d.id}.E`, ohms: APPLIANCES.badKettle.leakOhms }, { id: `${d.id}.leak2`, a: `${d.id}.b`, b: `${d.id}.E`, ohms: APPLIANCES.badKettle.leakOhms });
    const plug = d.type === 'socket' && s.plugged[d.id];
    if (plug) {
      const { watts, leakOhms } = APPLIANCES[plug];
      br.push({ id: d.id, a: `${d.id}.L`, b: `${d.id}.N`, ohms: V ** 2 / watts });
      if (leakOhms) br.push({ id: `${d.id}.leak`, a: `${d.id}.L`, b: `${d.id}.E`, ohms: leakOhms });
    }
  }
  const sol = solve(br, P.strayLeakageConductance);
  const live = Math.abs(sol.amps.live ?? 0), neutral = Math.abs(sol.amps.neutral ?? 0);
  const tripped = isShortCircuit(live) ? 'short' : isLeak(live, neutral) ? 'leak' : null;
  return { ...sol, live, neutral, tripped };
}

/** Screws that hold a wire but are not tight. */
export const looseScrews = (s: Setup) => [...new Set(s.wires.flatMap((w) => [w.a, w.b]))].filter((t) => jointOhms(s, t) > 0);
/** Heat made in a joint: current squared times resistance, for every wire under the screw. */
export const jointWatts = (s: Setup, r: Reading, terminal: string, shake = 1) =>
  s.wires.reduce((sum, w) => sum + (!w.broken && (w.a === terminal || w.b === terminal) ? r.amps[`w${w.id}`] ** 2 * jointOhms(s, terminal) * shake : 0), 0);

export const volts = (r: Reading, terminal: string) => Math.abs(r.volts[terminal] ?? 0);
/** Voltage across a lamp or appliance as a share of the supply. */
export function level(r: Reading, id: string, a = 'a', b = 'b'): number {
  return Math.abs((r.volts[`${id}.${a}`] ?? 0) - (r.volts[`${id}.${b}`] ?? 0)) / V;
}

/** Every on/off combination of the switches. */
function* switchStates(ways: string[]) {
  for (let i = 0; i < 1 << ways.length; i++)
    yield Object.fromEntries(ways.map((w, k) => [w, !!((i >> k) & 1)]));
}

export type Problem = 'trips' | 'notLit' | 'noControl' | 'liveWhenOff' | 'socketDead' | 'swapped' | 'noEarth' | 'looseScrew' | 'notBoth' | 'fanSlow' | 'noSpeed' | 'fanNoControl' | 'fanLive' | 'fanNoEarth';

function checkGoal(devices: Device[], s: Setup, g: Goal): Problem | null {
  if (g.kind === 'socket') {
    const id = g.socket;
    const r = run(devices, { ...s, power: true, plugged: {} });
    if (r.tripped) return 'trips';
    if (level(r, id, 'L', 'N') < BRIGHT) return 'socketDead';
    if (volts(r, `${id}.N`) > P.touchVoltageLimit) return 'swapped';
    // Prove the earth by plugging in a leaking appliance: the RCCB must act.
    return run(devices, { ...s, power: true, plugged: { [id]: 'badKettle' } }).tripped ? null : 'noEarth';
  }
  const states = [...switchStates(switchesOf(devices))], hot = (r: Reading, id: string) => Math.max(volts(r, `${id}.a`), volts(r, `${id}.b`)) > P.touchVoltageLimit;
  if (g.kind === 'fan') {
    let bad: Problem | null = null;
    for (const switches of states) {
      const [slow, full] = [1, STEPS].map((k) => run(devices, { ...s, power: true, switches, dial: { ...s.dial, [g.dial]: k } }));
      if (slow.tripped || full.tripped) return 'trips';
      if (!switches[g.by]) { if (level(full, g.fan) > DARK) return 'fanNoControl'; if (hot(full, g.fan)) bad ??= 'fanLive'; continue; }
      if (level(full, g.fan) < BRIGHT) return 'fanSlow';
      if (level(slow, g.fan) > SLOW) bad ??= 'noSpeed';
      // Prove the earth: a fan with failed insulation must trip the RCCB.
      if (!run(devices, { ...s, power: true, switches, leaky: g.fan }).tripped) bad ??= 'fanNoEarth';
    }
    return bad;
  }
  if (g.kind === 'twoWay') {
    // Pressing either switch, from any position, must change the light.
    const read = states.map((switches) => ({ odd: !!switches[g.by[0]] !== !!switches[g.by[1]], r: run(devices, { ...s, power: true, switches }) }));
    if (read.some((x) => x.r.tripped)) return 'trips';
    const lit = read.map((x) => level(x.r, g.lamp)), first = read[0].odd === (lit[0] >= BRIGHT);
    if (!lit.some((x) => x >= BRIGHT)) return 'notLit';
    if (read.some((x, i) => (x.odd === first ? lit[i] < BRIGHT : lit[i] > DARK))) return 'notBoth';
    return read.some((x, i) => lit[i] <= DARK && hot(x.r, g.lamp)) ? 'liveWhenOff' : null;
  }
  let problem: Problem | null = null;
  for (const switches of states) {
    const r = run(devices, { ...s, power: true, switches });
    if (r.tripped) return 'trips';
    const bright = level(r, g.lamp);
    if (g.kind === 'lampOn') { if (bright < BRIGHT) return 'notLit'; continue; }
    if (switches[g.by] ? bright < BRIGHT : bright > DARK) problem = 'noControl';
    else if (!switches[g.by] && Math.max(volts(r, `${g.lamp}.a`), volts(r, `${g.lamp}.b`)) > P.touchVoltageLimit)
      problem ??= 'liveWhenOff';
  }
  return problem;
}
export function problems(l: Level, s: Setup): Problem[] {
  const found = l.goals.map((g) => checkGoal(l.devices, s, g)).filter((p) => p !== null);
  return looseScrews(s).length ? [...found, 'looseScrew'] : found;
}

export type Diagnosis = 'working' | 'flipSwitch' | 'dim' | 'noPhase' | 'noNeutral' | 'plugIn' | 'socketDead' | 'fanNoPhase' | 'fanNoNeutral';
/** Why is nothing happening? Worked out from the solved voltages. */
export function diagnose(l: Level, s: Setup): Diagnosis {
  const now = run(l.devices, s);
  const states = [...switchStates(switchesOf(l.devices))].map((switches) => run(l.devices, { ...s, switches, dial: {} }));
  let waiting = false;
  for (const g of l.goals) {
    if (g.kind === 'socket') {
      if (level(now, g.socket, 'L', 'N') < BRIGHT) return 'socketDead';
      if (!s.plugged[g.socket]) return 'plugIn';
      continue;
    }
    const id = g.kind === 'fan' ? g.fan : g.lamp;
    if (level(now, id) >= (g.kind === 'fan' ? TURNING : BRIGHT)) continue;
    const best = Math.max(...states.map((r) => level(r, id)));
    if (best >= BRIGHT) { waiting = true; continue; }
    if (best > DARK) return 'dim';
    const live = states.some((r) => Math.max(volts(r, `${id}.a`), volts(r, `${id}.b`)) > P.touchVoltageLimit);
    return g.kind === 'fan' ? (live ? 'fanNoNeutral' : 'fanNoPhase') : live ? 'noNeutral' : 'noPhase';
  }
  return waiting ? 'flipSwitch' : 'working';
}

export const usedMm = (devices: Device[], wires: { a: string; b: string }[]) =>
  wires.reduce((sum, w) => sum + wireMm(devices, w.a, w.b), 0);
export const guideMm = (l: Level) => usedMm(l.devices, l.guide.map(([a, b]) => ({ a, b })));

const key = (a: string, b: string) => [a, b].sort().join('|');
export type Hint = { kind: 'add'; a: string; b: string } | { kind: 'remove'; id: number } | { kind: 'tighten'; a: string } | null;
/** Next step towards the guide. Lamp and switch terminals may be used either way round, and so may a pair of two-way switches. */
export function nextHint(l: Level, s: Setup): Hint {
  const pairs = l.devices.flatMap((d) => (d.type === 'lamp' || d.type === 'fan' ? [[`${d.id}.a`, `${d.id}.b`]]
    : d.type === 'board' ? d.ways.map((w) => (d.kinds?.[w] === 'twoWay' ? [`${d.id}.${w}1`, `${d.id}.${w}2`] : [`${d.id}.${w}i`, `${d.id}.${w}o`])) : []));
  const have = new Set(s.wires.map((w) => key(w.a, w.b)));
  const two = l.goals.find((g) => g.kind === 'twoWay'), [p, q] = two ? two.by.map((w) => `${boardOf(l.devices, w)}.${w}`) : ['', ''];
  const mirror = (t: string) => (two && t.startsWith(p) ? q + t.slice(p.length) : two && t.startsWith(q) ? p + t.slice(q.length) : t);
  const guides = two ? [l.guide, l.guide.map(([a, b]) => [mirror(a), mirror(b)] as [string, string])] : [l.guide];
  let best = l.guide, bestHits = -1;
  for (const guide of guides) for (let i = 0; i < 1 << pairs.length; i++) {
    const swap = new Map(pairs.flatMap(([a, b], k) => ((i >> k) & 1 ? [[a, b], [b, a]] as const : [])));
    const g = guide.map(([a, b]) => [swap.get(a) ?? a, swap.get(b) ?? b] as [string, string]);
    const hits = g.filter(([a, b]) => have.has(key(a, b))).length;
    if (hits > bestHits) [best, bestHits] = [g, hits];
  }
  const want = new Set(best.map(([a, b]) => key(a, b)));
  const extra = s.wires.find((w) => w.broken || !want.has(key(w.a, w.b)));
  if (extra) return { kind: 'remove', id: extra.id };
  const miss = best.find(([a, b]) => !have.has(key(a, b)));
  if (miss) return { kind: 'add', a: miss[0], b: miss[1] };
  const loose = looseScrews(s)[0];
  return loose ? { kind: 'tighten', a: loose } : null;
}
