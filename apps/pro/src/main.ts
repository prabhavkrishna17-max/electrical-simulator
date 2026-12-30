import './ui/style.css';
import { diagnose, guideMm, jointWatts, looseScrews, level as lampLevel, nextHint, problems, run, usedMm, volts, type Hint } from './game/engine';
import { makeCall, type Call } from './game/calls';
import { LEVELS } from './game/levels';
import { deviceOf, dialsOf, STEPS, switchesOf, terminalsOf, type ApplianceId, type Colour, type Device, type Level, type Setup } from './game/types';
import { World } from './scene/world';
import { openPlan } from './plan/plan';
import { P } from '../../../packages/circuit/parameters';
import { heat, overloadSeconds, warm } from '../../../packages/circuit/protection';
import { hush, play, setHum, setWind, sound, speak, unlock } from './ui/sound';
import { NAMES, WORDS, type Key, type Lang } from './ui/text';

const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const ui = $('#ui'), spots = $('#spots');
const world = new World($('#world'));

// ---------- saved on this phone only ----------
const store = {
  /** The app was called GharSim before; plans and prices saved then must still open. */
  get<V>(k: string, d: V): V { try { return JSON.parse(localStorage.getItem('minnal.' + k) ?? localStorage.getItem('gharsim.' + k) ?? '') as V; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem('minnal.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
let lang: Lang = store.get('lang', 'en');
let calls: number = store.get('calls', 0);
const stars: Record<string, boolean[]> = store.get('stars', {});
const t = (k: Key, v: Record<string, string | number> = {}) => WORDS[lang][k].replace(/\{(\w)\}/g, (_, x: string) => String(v[x]));

const ICON = {
  back: 'M15 5l-7 7 7 7', speak: 'M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 010 7M19 6a9 9 0 010 12', mute: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6',
  power: 'M12 3v9M6.5 7a8 8 0 1011 0', tester: 'M4 20l3-3M7 17l8-8M13 5l6 6M15 9l5-5M9 13l2 2', undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 010 8h-2',
  phone: 'M5 3h4l2 5-2.500 1.600a11 11 0 005.900 5.900L16 13l5 2v4a2 2 0 01-2 2A16 16 0 013 5a2 2 0 012-2z', world: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  iron: 'M3 18h18c0-5-3-8-8-8H8M8 6h9l1.500 5M3 18c0-3 2-5 5-5h9', kettle: 'M7 9h10l1.500 11h-13zM9 9a3 3 0 016 0M17 11c4-1 4 5 .8 5M7 12L3 9', crack: 'M7 9h10l1.500 11h-13zM9 9a3 3 0 016 0M17 11c4-1 4 5 .8 5M13 10l-3 4h4l-3 5', none: 'M8 3v5M16 3v5M6 8h12v3a6 6 0 01-12 0zM12 17v4', tick: 'M4 12.500l5.500 5.500L20 6', dash: 'M6 12h12',
  driver: 'M14 4l6 6-5 5-6-6zM11.500 12.500L4 20', help: 'M9 9a3 3 0 116 0c0 2-3 2.500-3 5M12 18v.01', info: 'M12 11v6M12 7v.01M12 21a9 9 0 100-18 9 9 0 000 18',
};
const icon = (n: keyof typeof ICON) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
const SKULL = '<svg class="skull" viewBox="0 0 108 100" aria-hidden="true"><path fill-rule="evenodd" d="M54 4c21 0 35 14 35 32 0 10-4 17-10 22l-2 11c-1 4-4 5-8 5H39c-4 0-7-1-8-5l-2-11c-6-5-10-12-10-22C19 18 33 4 54 4zM40 31a9 10 0 100 20 9 10 0 000-20zm28 0a9 10 0 100 20 9 10 0 000-20zM54 50l-5 10h10zM44 65v8h3v-8zm8.500 0v8h3v-8zm8.500 0v8h3v-8z"/><path d="M12 73c4-4 10-2 10 3l32 7 32-7c0-5 6-7 10-3 3 3 1 7-2 8 3 2 4 6 1 9-4 3-9 1-10-3l-31-1-31 1c-1 4-6 6-10 3-3-3-2-7 1-9-3-1-5-5-2-8z"/></svg>';
const mcb = (on: boolean) => `<span class="mcb ${on ? 'on' : ''}"></span>`;

// ---------- play state ----------
type Mood = '' | 'good' | 'bad';
let lv: Level | null = null, call: Call | null = null;
let s: Setup = { wires: [], switches: {}, plugged: {}, power: false };
let history: Setup['wires'][] = [];
let hand: string | null = null, colour: Colour | null = null, testing = false, hint: Hint = null;
let tripped = false, heated = 0, liveFor = 0, judged = '', nextId = 1, busy = false;
/** Help during a call first says how to test; asked again, it points at the fault. */
let asked = false;
let message = '', mood: Mood = '';

/** The screw being tightened now, and what happens afterwards. */
let fix: { id: string; k: number; held: boolean; then: () => void } | null = null, click = 0, taught = 0;
let joints: Record<string, { degC: number; burn: number }> = {}, shake = 1, shakeIn = 1;

const say = (text: string, m: Mood = '', aloud = true) => { message = text; mood = m; if (aloud) speak(text, WORDS[lang].voice); draw(); };
const dev = (id: string): Device => lv!.devices.find((d) => d.id === id)!;
function deviceName(d: Device) {
  const same = lv!.devices.filter((x) => x.type === d.type);
  return t(d.type) + (same.length > 1 ? ` ${same.indexOf(d) + 1}` : '');
}
const switchName = (way: string) => { const all = switchesOf(lv!.devices); return t('switch') + (all.length > 1 ? ` ${all.indexOf(way) + 1}` : ''); };
function terminalName(id: string) {
  const [d, x] = id.split('.'), board = dev(d);
  if (board.type === 'board') {
    const way = x.slice(0, -1), end = x.slice(-1);
    return `${board.kinds?.[way] === 'regulator' ? t('regulator') : switchName(way)}, ${t(end === 'i' || end === '2' ? 'in' : end === 'c' ? 'middle' : 'out')}`;
  }
  return board.type === 'lamp' || (board.type === 'fan' && x !== 'E') ? t(x === 'a' ? 'side1' : board.type === 'fan' ? 'middle' : 'side2') : t(x as 'L' | 'N' | 'E');
}
/** Red for phase, black for neutral, green for earth, unless the player picks a coil. */
function guessColour(a: string, b: string): Colour {
  const ends = [a, b].map((x) => x.split('.')[1]);
  return ends.includes('E') ? 'green' : ends.includes('N') ? 'black' : 'red';
}

/** What this job asks for: the task, or the customer's own words. */
const task = () => t(call ? `c_${call.symptom}` : lv!.goals.length ? `${lv!.id}.do` as Key : 'freeText');
function start(l: Level, c: Call | null = null) {
  lv = l; call = c; nextId = 1; history = []; hand = colour = null; testing = tripped = false; heated = 0; judged = '';
  s = { wires: l.prewired.map(([a, b, c]) => ({ id: nextId++, a, b, colour: c })), switches: {}, plugged: { ...l.plugged }, power: false, tight: { ...l.tight } };
  s.dial = Object.fromEntries(dialsOf(l.devices).map((w) => [w, 3]));
  if (c) { const dial = s.dial; s = structuredClone(c.setup); s.dial = dial; nextId = 200; }
  fix = null; shake = 1; joints = {}; asked = false;
  for (const x of looseScrews(s)) joints[x] = { degC: P.roomTemperature, burn: x.startsWith('socket') ? 0.55 : 0 }; // it has been hot before
  world.load(l.devices); world.setWires(s.wires); world.setSwitches({}); world.setDials(s.dial); world.setHeat(joints);
  for (const [x, k] of Object.entries(s.tight!)) world.setTight(x, k);
  for (const [x, a] of Object.entries(s.plugged)) world.setAppliance(x, a);
  refresh();
  hint = l.showHints ? nextHint(l, s) : null;
  say(task());
}

/** Solve the circuit and show the result. */
function refresh() {
  const r = run(lv!.devices, s, shake);
  for (const d of lv!.devices) if (d.type === 'lamp') world.setLamp(d.id, s.power ? lampLevel(r, d.id) : 0);
  for (const d of lv!.devices) if (d.type === 'fan') { const k = s.power && !r.tripped ? lampLevel(r, d.id) : 0; world.setFan(k < 0.2 ? 0 : k); setWind(k); }
  world.setCurrents(s.power && !r.tripped ? r.amps : {});
  setHum(s.power && !r.tripped && r.live > 0.02);
  return r;
}

function setPower(on: boolean) {
  play('breaker'); s.power = on; liveFor = 0; heated = 0; judged = ''; hand = null; shake = 1; world.stub(null); testing = on && testing;
  world.room(); world.setPower(on); hint = !on && lv!.showHints ? nextHint(lv!, s) : null;
  const r = refresh();
  if (on && r.tripped) return trip(r.tripped, r.live);
  if (!on) return say(t('tapPart'));
  message = ''; mood = ''; draw();
}
/** A loose joint got hotter than its insulation can bear. */
function burnt(degC: number) {
  const bad = Object.keys(joints).find((x) => joints[x].degC >= degC)!;
  tripped = true; play('crackle'); world.spark(deviceOf(bad)); hint = { kind: 'tighten', a: bad };
  s.power = false; testing = false; world.setPower(false); refresh(); draw();
  card(t('burnTitle'), t('burn', { a: Math.round(degC) }), 'bad', [[t('close'), () => say(t('hintTighten'))]]);
}
/** Loose joints chatter, heat up and scorch. Returns the hottest temperature among joints that are still loose. */
function workmanship(dt: number): number {
  const loose = s.power ? looseScrews(s) : [], r = s.power ? run(lv!.devices, s, shake) : null; let top = 0;
  const busyJoint = !!r && loose.some((x) => jointWatts(s, r, x) > 0.01);
  if (busyJoint && !world.calm && (shakeIn -= dt) < 0) { shake = shake === 1 ? P.looseJointChatter : 1; shakeIn = shake > 1 ? 0.12 : 0.7 + Math.random() * 1.1; if (shake > 1) play('crackle'); refresh(); }
  for (const x of new Set([...loose, ...Object.keys(joints)])) {
    const j = (joints[x] ??= { degC: P.roomTemperature, burn: 0 });
    j.degC = warm(j.degC, r && loose.includes(x) ? jointWatts(s, r, x) : 0, dt * P.thermalTimeScale);
    j.burn = Math.max(j.burn, Math.min(1, (j.degC - P.insulationLimit) / (P.insulationFailure - P.insulationLimit))); if (loose.includes(x)) top = Math.max(top, j.degC);
  }
  world.setHeat(joints); return top;
}
/** Tighten a screw by holding a button. Short taps add up too, for anyone who cannot hold. */
function tighten(id: string, then: () => void) {
  fix = { id, k: 0, held: false, then }; s.tight![id] = 0; world.setTight(id, 0); world.zoom(id.split('.')[0], true); world.driveTo(id);
  say(t('tighten'), '', taught++ < 2);
}
function finishFix() { const f = fix!; fix = null; s.tight![f.id] = f.k; world.setTight(f.id, f.k); world.driveTo(null); refresh(); f.then(); }
function turn(dt: number) {
  if (!fix?.held) return;
  fix.k = Math.min(1, fix.k + dt / 1.1); s.tight![fix.id] = fix.k; world.setTight(fix.id, fix.k);
  if ((click -= dt) < 0) { play('turn'); click = 0.09; }
  document.querySelector<HTMLElement>('#hold')?.style.setProperty('--k', `${fix.k * 100}%`);
  if (fix.k >= 1) { play('tight'); finishFix(); }
}
function trip(why: 'short' | 'leak' | 'over', amps: number) {
  tripped = true; play('trip'); world.spark();
  const real = overloadSeconds(amps);
  s.power = false; testing = false; world.setPower(false); refresh(); draw();
  const text = t(why, { a: amps < 20 ? amps.toFixed(1) : Math.round(amps), r: P.mcbRating, s: Math.round(real) });
  card(`${t(why === 'short' ? 'shortTitle' : why === 'leak' ? 'leakTitle' : 'overTitle')}`, text, 'bad', [...(why === 'leak' && Object.values(s.plugged).includes('badKettle') ? [[t('unplug'), () => { for (const x in s.plugged) if (s.plugged[x] === 'badKettle') { s.plugged[x] = null; world.setAppliance(x, null); } refresh(); say(t('tapPart')); }, icon('none')] as Choice] : []), [t('close'), () => say(t('tapPart'))]]);
}

world.onFrame = (dt) => {
  if (lv) placeSpots();
  if (lv && !busy) turn(dt);
  if (!lv || busy) return;
  const hot = workmanship(dt);
  if (!s.power) return;
  liveFor += dt;
  const r = run(lv.devices, s);
  heated = heat(heated, r.live, dt * P.thermalTimeScale);
  const meter = document.querySelector<HTMLElement>('.meter');
  if (meter) {
    const over = overloadSeconds(r.live) < Infinity;
    meter.textContent = over ? t('heating') : `${r.live.toFixed(2)} ${t('amps')}`; meter.classList.toggle('hot', over || hot > P.insulationLimit);
    if (hot > P.insulationLimit) meter.textContent = `${t('joint')}: ${Math.round(hot)} °C`;
  }
  if (hot >= P.insulationFailure) return burnt(hot);
  if (hot > P.insulationLimit && judged !== 'hot') { judged = 'hot'; return say(t('jointHot'), 'bad'); }
  if (heated >= 1) return trip('over', r.live);
  if (liveFor > 1.1 && !testing && judged !== 'hot') judge();
};

/** Look at the solved circuit and tell the player what is happening. */
function judge() {
  const key = JSON.stringify([s.switches, s.plugged, s.dial]);
  if (judged === key) return; judged = key;
  const leaky = lv!.devices.find((d) => d.type === 'socket' && s.plugged[d.id] === 'badKettle');
  if (leaky && volts(run(lv!.devices, s), `${leaky.id}.E`) > P.touchVoltageLimit) return say(t('bodyLive'), 'bad');
  if (!lv!.goals.length) return;
  const d = diagnose(lv!, s);
  if (d !== 'working') return say(t(d), d === 'flipSwitch' || d === 'plugIn' ? '' : 'bad');
  const bad = problems(lv!, s)[0];
  if (bad) return say(call ? `${t('still')} ${task()}` : t(`p_${bad}`), 'bad');
  say(t('working'), 'good'); busy = true; play('win');
  setTimeout(() => { busy = false; if (lv && s.power) win(); }, 2600);
}
/** Repaired: say what was wrong. The marks reward finding the fault, not rewiring the whole house. */
function repaired() {
  const c = call!, kept = c.setup.wires.filter((w) => s.wires.some((x) => x.id === w.id)).length, need = { broken: 1, loose: 0, neutralSwitched: 3, swapped: 2, noEarth: 0, short: 1, crossed: 2, bypass: 1, strapper: 2, shortcut: 6 }[c.fault];
  calls = Math.max(calls, c.n + 1); store.set('calls', calls);
  const tidy = c.setup.wires.length - kept <= need;
  card(t('fixed'), `${t('found')}: ${t(`f_${c.fault}`)}`, '', [[t('next2'), ring], [t('home'), jobs]], marks([[true, t('starDone')], [tidy, t('onlyBad')]]));
}
const marks = (m: [boolean, string][]) => `<div class="got">${m.map(([g, n]) => `<div class="${g ? 'on' : ''}">${icon(g ? 'tick' : 'dash')}${n}</div>`).join('')}</div>`;
function win() {
  if (call) return repaired();
  const l = lv!, used = usedMm(l.devices, s.wires);
  const got = [true, !tripped, used <= guideMm(l) * 1.1];
  stars[l.id] = got.map((g, i) => g || !!stars[l.id]?.[i]); store.set('stars', stars);
  const names = [t('starDone'), t('starSafe'), t('starWire')];
  const next = LEVELS[LEVELS.indexOf(l) + 1];
  card(t('done'), t(`${l.id}.learn` as Key), '', [[t('next'), () => start(next)], [t('again'), () => start(l)], [t('home'), jobs]].slice(next ? 0 : 1) as Choice[],
    marks(got.map((g, i) => [g, names[i] + (i === 2 ? `: ${(used / 1000).toFixed(1)} ${t('metres')}` : '')])));
}

// ---------- tapping parts ----------
function tapDevice(id: string) {
  unlock(); play('tap');
  const d = dev(id);
  if (s.power && !testing) {
    if (d.type === 'board' && switchesOf([d]).length === 1) return flip(d.ways[0]);
    if (d.type === 'socket') return plugCard(id);
    return card(t('stopTitle'), t('stop'), 'bad', [[t('close'), () => {}]]);
  }
  world.zoom(id, true); say(t(testing ? 'testerHint' : hand ? 'pickEnd' : 'pickTerminal'));
}
function tapTerminal(id: string) {
  unlock();
  if (testing) {
    const v = volts(run(lv!.devices, s), id), live = v >= P.testerGlowVoltage; play('tap'); world.probe(id, live);
    return say(`${terminalName(id)}: ${t(live ? 'isLive' : 'isDead')} ${Math.round(v)} ${t('volts')}`, live ? 'bad' : 'good');
  }
  if (hand === id) return dropWire();
  if (hand) {
    const a = hand; hand = null; world.stub(null);
    if (s.wires.some((w) => [w.a, w.b].includes(a) && [w.a, w.b].includes(id))) { world.room(); return say(t('tapPart')); }
    changeWires([...s.wires, { id: nextId++, a, b: id, colour: colour ?? guessColour(a, id) }], true); play('screw');
    return tighten(id, afterWire);
  }
  const here = s.wires.filter((w) => w.a === id || w.b === id);
  const take = () => { colour = null; play('screw'); world.stub(id, guessColour(id, id)); tighten(id, () => { hand = id; world.room(); say(t('wireInHand')); }); };
  if (!here.length) return take();
  const again: Choice = [t('tightenThis'), () => tighten(id, afterWire), icon('driver')], loose = looseScrews(s).includes(id);
  card(`${deviceName(dev(deviceOf(id)))}: ${terminalName(id)}`, loose ? t('isLoose') : '', loose ? 'bad' : '', [...(loose ? [again] : []), [t('newWire'), take, `<span class="stub ${guessColour(id, id)}"></span>`], ...here.map((w): Choice => {
    const other = w.a === id ? w.b : w.a;
    return [`${t('removeWire')}: ${t(w.colour)} ${t('to')} ${deviceName(dev(deviceOf(other)))}`, () => { changeWires(s.wires.filter((x) => x !== w)); play('screw'); if (w.broken) say(t('wasBroken')); }, `<span class="stub ${w.colour}"></span>`];
  }), ...(loose ? [] : [again]), [t('back'), () => {}, icon('back')]]);
}
function changeWires(wires: Setup['wires'], more = false) {
  history.push(s.wires); s.wires = wires; world.setWires(wires); refresh();
  if (!more) afterWire();
}
function afterWire() {
  world.room();
  const showed = hint; hint = lv!.showHints ? nextHint(lv!, s) : null;
  say(t(lv!.showHints ? (hint ? 'tapHint' : 'ready') : showed || s.wires.length ? 'ready' : 'tapPart'));
}
function dropWire() { hand = null; world.stub(null); world.room(); say(t('tapPart')); }
function dial(way: string) { play('turn'); s.dial![way] = (s.dial![way] % STEPS) + 1; world.setDials(s.dial!); settle(); }
function flip(way: string) { play('switch'); s.switches[way] = !s.switches[way]; world.setSwitches(s.switches); settle(); }
/** After any change with the power on: solve again and trip at once if needed. */
function settle() {
  liveFor = 0; message = ''; mood = ''; const r = refresh();
  if (s.power && r.tripped) trip(r.tripped, r.live); else draw();
}
function plugCard(id: string) {
  const list: ApplianceId[] = ['iron', 'kettle', 'badKettle'];
  const put = (a: ApplianceId | null) => () => { s.plugged[id] = a; world.setAppliance(id, a); play('switch'); settle(); };
  card(t('plugTitle'), '', '', [...list.map((a): Choice => [t(a), put(a), icon(a === 'badKettle' ? 'crack' : a)]), [t('nothing'), put(null), icon('none')]]);
}
function showHelp() {
  hint = nextHint(lv!, s);
  if (call && !asked) { asked = true; hint = null; return say(`${task()} ${t('callHint')}`); }
  if (!lv!.goals.length) return say(t('freeText'));
  say(!hint ? t('noHint') : hint.kind === 'remove' ? t('hintRemove') : hint.kind === 'tighten' ? t('hintTighten') : call ? t('hintAdd') : `${t('hintAdd')} ${task()}`);
}
/** Which part or screw should glow now? */
function hinted(): string | null {
  if (!hint || s.power) return null;
  if (hint.kind === 'remove') { const id = hint.id, w = s.wires.find((x) => x.id === id); return w?.a ?? null; }
  if (hint.kind === 'tighten') return hint.a;
  return hand === hint.a ? hint.b : hand === hint.b || !hand ? hint.a : null;
}

// ---------- drawing ----------
type Choice = [label: string, action: () => void, picture?: string];
function card(title: string, text: string, kind: Mood, choices: Choice[], html = '') {
  busy = true; speak(`${title} ${text}`, WORDS[lang].voice);
  const v = document.createElement('div'); v.className = 'veil';
  v.innerHTML = `<div class="card ${kind}" role="dialog" aria-modal="true" aria-label="${title}">${kind === 'bad' ? SKULL : ''}<h2>${title}</h2>${text ? `<p>${text}</p>` : ''}${html}</div>`;
  choices.forEach(([label, action, picture], i) => {
    const b = document.createElement('button'); b.innerHTML = `${picture ?? ''}<span>${label}</span>`; if (!i && !picture) b.className = 'main';
    b.onclick = () => { unlock(); play('tap'); hush(); v.remove(); busy = false; action(); }; v.firstElementChild!.append(b);
  });
  document.body.append(v); v.querySelector('button')!.focus({ preventScroll: true });
}
const on = (sel: string, f: (el: HTMLElement) => void) => ui.querySelectorAll<HTMLElement>(sel).forEach((b) => { b.onclick = () => f(b); });

function draw() {
  if (!lv) return;
  document.body.className = 'playing';
  const zoomed = world.zoomed, ways = switchesOf(lv.devices), dials = dialsOf(lv.devices);
  const text = message || (call ? task() : t(lv.id as Key)), ready = !!lv.showHints && !s.power && !hint;
  ui.innerHTML = `<div class="top ${mood}"><div class="say"><button class="icon" id="back" aria-label="${t(zoomed ? 'back' : 'home')}">${icon('back')}</button>
        <p aria-live="polite"${text.length > 95 ? ' class="long"' : ''}>${text}</p>
        <button class="icon" id="speak" aria-label="${t('speak')}">${icon('speak')}</button></div>
      ${s.power ? `<div class="meter">${run(lv.devices, s).live.toFixed(2)} ${t('amps')}</div>` : ''}</div>
    <div class="bottom">${fix ? `<button class="power hold" id="hold" style="--k:${fix.k * 100}%">${icon('driver')}<span>${t('hold')}</span></button><div class="row"><button id="loose">${t('leaveLoose')}</button></div>`
      : hand ? `<div class="row coils">${(['red', 'black', 'green'] as Colour[]).map((c) => `<button data-c="${c}" aria-pressed="${colour === c}"><span class="c ${c}"></span>${t(c)}</button>`).join('')}</div><div class="row"><button id="drop">${t('cancel')}</button></div>`
      : zoomed ? '' : `${s.power && ways.length ? `<div class="gang">${ways.map((w, i) => `<button class="rocker" data-w="${w}" aria-pressed="${!!s.switches[w]}"><b></b>${t('switch')} ${ways.length > 1 ? i + 1 : ''}</button>`).join('')}${dials.map((w) => `<button class="rocker dial" data-d="${w}" aria-label="${t('regulator')} ${s.dial![w]}"><b style="--a:${(s.dial![w] - 3) * 54}deg"></b>${t('regulator')} ${s.dial![w]}</button>`).join('')}</div>` : ''}
      <button class="power ${s.power ? 'on' : ''} ${ready ? 'hint' : ''}" id="power"><span class="lever"></span>${t(s.power ? 'powerOff' : 'powerOn')}</button>
      <div class="row"><button id="tester" aria-pressed="${testing}">${icon('tester')}${t('tester')}</button>
        <button id="undo" ${s.power || !history.length ? 'disabled' : ''}>${icon('undo')}${t('undo')}</button>
        <button id="help" ${s.power ? 'disabled' : ''}>${icon('help')}${t('help')}</button></div>`}</div>`;
  const b = ui.querySelector<HTMLElement>('#hold');
  if (b) {
    const press = (down: boolean) => (e: Event) => { if (!fix || (e instanceof KeyboardEvent && (e.repeat || ![' ', 'Enter'].includes(e.key)))) return; e.preventDefault(); unlock(); fix.held = down; if (down) { fix.k = Math.min(1, fix.k + 0.12); world.wake(); } };
    b.onpointerdown = press(true); b.onpointerup = b.onpointercancel = b.onpointerleave = press(false); b.onkeydown = press(true); b.onkeyup = b.onblur = press(false); b.oncontextmenu = (e) => e.preventDefault();
  }
  on('#loose', finishFix);
  on('#back', () => { if (fix) return finishFix(); if (world.zoomed) { world.room(); say(t(hand ? 'wireInHand' : testing ? 'testerHint' : 'tapPart')); } else jobs(); });
  on('#speak', () => { unlock(); speak(message || (call ? task() : t(lv!.id as Key)), WORDS[lang].voice); });
  on('#power', () => { unlock(); setPower(!s.power); });
  on('#tester', () => { unlock(); testing = !testing; judged = ''; liveFor = 0; say(t(testing ? 'testerHint' : 'tapPart')); });
  on('#undo', () => { s.wires = history.pop()!; world.setWires(s.wires); hint = lv!.showHints ? nextHint(lv!, s) : null; refresh(); play('screw'); draw(); });
  on('#help', showHelp); on('#drop', dropWire);
  on('[data-c]', (b) => { colour = b.dataset.c as Colour; draw(); });
  on('[data-d]', (b) => { unlock(); dial(b.dataset.d!); });
  on('[data-w]', (b) => { unlock(); flip(b.dataset.w!); });
  drawSpots();
}
/** On screen the position is plain to see: name the switch when there are several, otherwise the screw. */
function shortName(id: string) { const d = dev(deviceOf(id)), parts = terminalName(id).split(', '); return d.type === 'board' ? parts[d.ways.length > 1 ? 0 : 1] : parts[0]; }
function drawSpots() {
  const z = world.zoomed, glow = hinted();
  const make = (id: string, name: string, glowing: boolean, n: number, up: boolean, short = name) =>
    `<button class="spot ${glowing ? 'hint' : ''} ${hand === id ? 'held' : ''} ${up ? 'up' : ''}" data-id="${id}" aria-label="${name}"><span>${short}</span>${n ? `<i>${n}</i>` : ''}</button>`;
  spots.innerHTML = !lv || fix ? '' : z
    ? terminalsOf(dev(z)).map((x) => make(x, terminalName(x), glow === x, s.wires.filter((w) => w.a === x || w.b === x).length, /[o1]$|\.E$/.test(x) && dev(z).type !== 'db', shortName(x))).join('')
    : lv.devices.map((d) => make(d.id, deviceName(d), !!glow && deviceOf(glow) === d.id, 0, d.type === 'socket')).join('');
  spots.querySelectorAll<HTMLElement>('button').forEach((b) => { b.onclick = () => (z ? tapTerminal : tapDevice)(b.dataset.id!); });
  placeSpots();
}
function placeSpots() {
  const z = world.zoomed, show = !z || world.settled;
  spots.querySelectorAll<HTMLElement>('button').forEach((b) => {
    const p = z ? world.terminalPoint(b.dataset.id!) : world.devicePoint(b.dataset.id!);
    b.style.left = `${p.x}px`; b.style.top = `${p.y}px`; b.style.visibility = show ? '' : 'hidden';
    const tag = b.firstElementChild as HTMLElement, half = tag.offsetWidth / 2 + 6; // keep the label on screen
    tag.style.marginLeft = `${Math.max(0, half - p.x) - Math.max(0, p.x + half - spots.clientWidth)}px`;
  });
}

// ---------- pages ----------
function leave() { lv = null; call = null; ui.className = ''; fix = null; document.body.className = ''; hush(); setHum(false); setWind(0); spots.innerHTML = ''; document.querySelectorAll('.veil').forEach((v) => v.remove()); busy = false; }
/** A lit, finished room behind the menus. */
function backdrop(lit: boolean) {
  const l = LEVELS[1]; world.load(l.devices); world.setWires(l.guide.map(([a, b], id) => ({ id, a, b, colour: guessColour(a, b) })));
  world.setSwitches({ s1: lit }); world.setPower(lit); world.setLamp('lamp2', lit ? 1 : 0);
}
/** The first thing anyone does here is press a switch, and the room lights up. */
function language() {
  leave(); backdrop(false);
  ui.innerHTML = `<div class="page first"><h1>Minnal</h1><div class="gang langs">${(Object.keys(NAMES) as Lang[]).map((l) => `<button class="rocker" data-l="${l}" lang="${l}"><b></b>${NAMES[l]}</button>`).join('')}</div></div>`;
  on('[data-l]', (b) => {
    if (ui.querySelector('[aria-pressed=true]')) return;
    unlock(); lang = b.dataset.l as Lang; document.documentElement.lang = lang; store.set('lang', lang);
    play('switch'); b.setAttribute('aria-pressed', 'true'); backdrop(true);
    setTimeout(() => card(t('safetyTitle'), t('safety'), 'bad', [[t('play'), home]]), world.calm ? 0 : 1100);
  });
}
const PLAN = `<svg viewBox="0 0 390 420" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><g stroke="#15201f" stroke-width="7" stroke-linecap="butt" stroke-linejoin="miter"><path d="M-10 26H60M106 26H262M312 26H400M196 26V96M196 138V224M-10 168H88M130 168H282M326 168H400M196 224H400M72 168V268"/></g><g stroke="#15201f" stroke-width="1.300"><path d="M60 26a46 46 0 0046 46V26M196 96a42 42 0 0142 42h-42M88 168a42 42 0 0142 42v-42M282 168a44 44 0 0044 44v-44M262 22h50M262 30h50"/></g><g stroke="#cc1d25" stroke-width="2.400"><path d="M20 60v36h76M96 96h200M296 96v90H246"/></g><g fill="#fff" stroke="#cc1d25" stroke-width="2.400"><circle cx="96" cy="96" r="11"/><path d="M88 88l16 16M104 88l-16 16"/><circle cx="296" cy="96" r="11"/><path d="M288 88l16 16M304 88l-16 16"/><rect x="8" y="42" width="24" height="18"/><circle cx="246" cy="186" r="8"/></g></svg>`;
function home() {
  leave(); backdrop(true);
  ui.innerHTML = `<div class="page home"><button class="toplan" id="plan">${PLAN}<div><h1>${t('planName')}</h1>${t('planSub')}</div></button>
    <button class="toplay" id="play"><div><h1>${t('playName')}</h1>${t('playSub')}</div></button></div>
    <div class="corner"><button class="icon" id="mute" aria-label="${t('mute')}" aria-pressed="${!sound.on}">${icon(sound.on ? 'speak' : 'mute')}</button><button class="icon" id="lang" aria-label="${Object.values(NAMES).join(', ')}">${icon('world')}</button></div>`;
  on('#play', () => { unlock(); play('tap'); jobs(); });
  on('#plan', () => { unlock(); play('tap'); leave(); openPlan({ ui, lang, store, speak: (x) => speak(x, WORDS[lang].voice), back: home }); });
  on('#lang', language);
  on('#mute', () => { sound.on = !sound.on; hush(); home(); });
}
function jobs() {
  leave(); backdrop(true);
  const next = LEVELS.find((l) => l.goals.length && !stars[l.id]);
  ui.innerHTML = `<div class="page board"><div class="head"><button class="icon" id="home" aria-label="${t('back')}">${icon('back')}</button><h2>${t('jobs')}</h2><button class="icon" id="real" aria-label="${t('real')}">${icon('info')}</button></div>
    <div class="rail"><button class="phone" id="call">${icon('phone')}<div><h2>${t('calls')}</h2>${calls ? t('callsDone', { n: calls }) : t('callsSub')}</div></button>
    ${LEVELS.map((l, i) => { const done = !!stars[l.id]; return `<button class="job ${l === next ? 'nextup' : ''} ${done || l === next ? 'fed' : ''}" data-j="${i}">${mcb(done)}${t(l.id as Key)}<span class="ticks">${done ? [0, 1, 2].map((k) => `<i class="${stars[l.id][k] ? 'on' : ''}"></i>`).join('') : ''}</span></button>`; }).join('')}</div></div>`;
  on('[data-j]', (b) => { unlock(); play('breaker'); start(LEVELS[+b.dataset.j!]); });
  on('#home', home);
  on('#call', () => { unlock(); ring(); });
  on('#real', () => card(t('real'), '', '', [[t('close'), () => {}]], `<ul>${t('realList').split('|').map((x) => `<li>${x}</li>`).join('')}</ul>`));
}
function ring() {
  leave(); backdrop(false); const c = makeCall(calls); play('ring'); speak(t('ringing'), WORDS[lang].voice);
  ui.innerHTML = `<div class="page ring">${icon('phone')}<h1>${t('ringing')}</h1><div><button id="refuse"><span>${icon('phone')}</span>${t('refuse')}</button><button id="answer"><span>${icon('phone')}</span>${t('answer')}</button></div></div>`;
  on('#answer', () => { unlock(); play('tap'); start(c, c); });
  on('#refuse', jobs);
}
language();
