import './ui/style.css';
import { diagnose, guideMm, jointWatts, looseScrews, level as lampLevel, nextHint, problems, run, usedMm, volts, type Hint } from './game/engine';
import { LEVELS } from './game/levels';
import { deviceOf, terminalsOf, type ApplianceId, type Colour, type Device, type Level, type Setup } from './game/types';
import { World } from './scene/world';
import { P } from './sim/parameters';
import { heat, overloadSeconds, warm } from './sim/protection';
import { hush, play, setHum, sound, speak, unlock } from './ui/sound';
import { NAMES, WORDS, type Key, type Lang } from './ui/text';

const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const ui = $('#ui'), spots = $('#spots');
const world = new World($('#world'));

// ---------- saved on this phone only ----------
const store = {
  get<V>(k: string, d: V): V { try { return JSON.parse(localStorage.getItem('gharsim.' + k) ?? '') as V; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem('gharsim.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
let lang: Lang = store.get('lang', 'en');
const stars: Record<string, boolean[]> = store.get('stars', {});
const t = (k: Key, v: Record<string, string | number> = {}) => WORDS[lang][k].replace(/\{(\w)\}/g, (_, x: string) => String(v[x]));

const ICON = {
  back: 'M15 5l-7 7 7 7', speak: 'M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 010 7M19 6a9 9 0 010 12', mute: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6',
  power: 'M12 3v9M6.5 7a8 8 0 1011 0', tester: 'M4 20l3-3M7 17l8-8M13 5l6 6M15 9l5-5M9 13l2 2', undo: 'M9 7L4 12l5 5M4 12h10a6 6 0 010 8h-2',
  driver: 'M14 4l6 6-5 5-6-6zM11.500 12.500L4 20', help: 'M9 9a3 3 0 116 0c0 2-3 2.500-3 5M12 18v.01', info: 'M12 11v6M12 7v.01M12 21a9 9 0 100-18 9 9 0 000 18',
};
const icon = (n: keyof typeof ICON) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
const star = (on: boolean) => `<svg viewBox="0 0 24 24" class="${on ? 'on' : ''}" aria-hidden="true"><path d="M12 2l3 6.700 7.300.8-5.400 5 1.500 7.200L12 18l-6.400 3.700 1.500-7.200-5.400-5L9 8.700z"/></svg>`;

// ---------- play state ----------
type Mood = '' | 'good' | 'bad';
let lv: Level | null = null;
let s: Setup = { wires: [], switches: {}, plugged: {}, power: false };
let history: Setup['wires'][] = [];
let hand: string | null = null, colour: Colour | null = null, testing = false, hint: Hint = null;
let tripped = false, heated = 0, liveFor = 0, judged = '', nextId = 1, busy = false;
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
function terminalName(id: string) {
  const [d, x] = id.split('.'), board = dev(d);
  if (board.type === 'board') return `${t('switch')} ${board.ways.indexOf(x.slice(0, -1)) + 1} · ${t(x.endsWith('i') ? 'in' : 'out')}`;
  return board.type === 'lamp' ? t(x === 'a' ? 'side1' : 'side2') : t(x as 'L' | 'N' | 'E');
}
/** Red for phase, black for neutral, green for earth, unless the player picks a coil. */
function guessColour(a: string, b: string): Colour {
  const ends = [a, b].map((x) => x.split('.')[1]);
  return ends.includes('E') ? 'green' : ends.includes('N') ? 'black' : 'red';
}

function start(l: Level) {
  lv = l; nextId = 1; history = []; hand = colour = null; testing = tripped = false; heated = 0; judged = '';
  s = { wires: l.prewired.map(([a, b, c]) => ({ id: nextId++, a, b, colour: c })), switches: {}, plugged: { ...l.plugged }, power: false, tight: { ...l.tight } };
  fix = null; shake = 1; joints = {};
  for (const x of looseScrews(s)) joints[x] = { degC: P.roomTemperature, burn: 0.55 }; // it has been hot before
  world.load(l.devices); world.setWires(s.wires); world.setSwitches({}); world.setHeat(joints);
  for (const [x, k] of Object.entries(s.tight!)) world.setTight(x, k);
  for (const [x, a] of Object.entries(s.plugged)) world.setAppliance(x, a);
  refresh();
  hint = l.showHints ? nextHint(l, s) : null;
  say(l.goals.length ? t(`${l.id}.do` as Key) : t('freeText'));
}

/** Solve the circuit and show the result. */
function refresh() {
  const r = run(lv!.devices, s, shake);
  for (const d of lv!.devices) if (d.type === 'lamp') world.setLamp(d.id, s.power ? lampLevel(r, d.id) : 0);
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
  card(`${t(why === 'short' ? 'shortTitle' : why === 'leak' ? 'leakTitle' : 'overTitle')}`, text, 'bad', [[t('close'), () => say(t('tapPart'))]]);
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
  const key = JSON.stringify([s.switches, s.plugged]);
  if (judged === key) return; judged = key;
  const leaky = lv!.devices.find((d) => d.type === 'socket' && s.plugged[d.id] === 'badKettle');
  if (leaky && volts(run(lv!.devices, s), `${leaky.id}.E`) > P.touchVoltageLimit) return say(t('bodyLive'), 'bad');
  if (!lv!.goals.length) return;
  const d = diagnose(lv!, s);
  if (d !== 'working') return say(t(d), d === 'flipSwitch' || d === 'plugIn' ? '' : 'bad');
  const bad = problems(lv!, s)[0];
  if (bad) return say(t(`p_${bad}`), 'bad');
  say(t('working'), 'good'); busy = true; play('win');
  setTimeout(() => { busy = false; if (lv && s.power) win(); }, 2600);
}
function win() {
  const l = lv!, used = usedMm(l.devices, s.wires);
  const got = [true, !tripped, used <= guideMm(l) * 1.1];
  stars[l.id] = got.map((g, i) => g || !!stars[l.id]?.[i]); store.set('stars', stars);
  const names = [t('starDone'), t('starSafe'), t('starWire')];
  const next = LEVELS[LEVELS.indexOf(l) + 1];
  card(t('done'), t(`${l.id}.learn` as Key), '', [[t('next'), () => start(next)], [t('again'), () => start(l)], [t('home'), jobs]].slice(next ? 0 : 1) as Choice[],
    `<div class="score">${got.map((g, i) => `<div class="${g ? 'on' : ''}">${star(g)}${names[i]}</div>`).join('')}</div><p>${t('wireUsed')}: <b>${(used / 1000).toFixed(1)} ${t('metres')}</b></p>`);
}

// ---------- tapping parts ----------
function tapDevice(id: string) {
  unlock(); play('tap');
  const d = dev(id);
  if (s.power && !testing) {
    if (d.type === 'board' && d.ways.length === 1) return flip(d.ways[0]);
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
  const again: Choice = [t('tightenThis'), () => tighten(id, afterWire)], loose = looseScrews(s).includes(id);
  card(`${deviceName(dev(deviceOf(id)))} · ${terminalName(id)}`, loose ? t('isLoose') : '', loose ? 'bad' : '', [...(loose ? [again] : []), [t('newWire'), take], ...here.map((w): [string, () => void, string?] => {
    const other = w.a === id ? w.b : w.a;
    return [`${t('removeWire')}: ${t(w.colour)} ${t('to')} ${deviceName(dev(deviceOf(other)))}`, () => { changeWires(s.wires.filter((x) => x !== w)); play('screw'); }];
  }), ...(loose ? [] : [again]), [t('back'), () => {}]]);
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
function flip(way: string) { play('switch'); s.switches[way] = !s.switches[way]; world.setSwitches(s.switches); settle(); }
/** After any change with the power on: solve again and trip at once if needed. */
function settle() {
  liveFor = 0; message = ''; mood = ''; const r = refresh();
  if (s.power && r.tripped) trip(r.tripped, r.live); else draw();
}
function plugCard(id: string) {
  const list: ApplianceId[] = ['iron', 'kettle', 'badKettle'];
  const put = (a: ApplianceId | null) => () => { s.plugged[id] = a; world.setAppliance(id, a); play('switch'); settle(); };
  card(t('plugTitle'), '', '', [...list.map((a): [string, () => void] => [t(a), put(a)]), [t('nothing'), put(null)]]);
}
function showHelp() {
  hint = nextHint(lv!, s);
  if (!lv!.goals.length) return say(t('freeText'));
  say(!hint ? t('noHint') : hint.kind === 'remove' ? t('hintRemove') : hint.kind === 'tighten' ? t('hintTighten') : `${t('hintAdd')} ${t(`${lv!.id}.do` as Key)}`);
}
/** Which part or screw should glow now? */
function hinted(): string | null {
  if (!hint || s.power) return null;
  if (hint.kind === 'remove') { const id = hint.id, w = s.wires.find((x) => x.id === id); return w?.a ?? null; }
  if (hint.kind === 'tighten') return hint.a;
  return hand === hint.a ? hint.b : hand === hint.b || !hand ? hint.a : null;
}

// ---------- drawing ----------
type Choice = [label: string, action: () => void, extra?: string];
function card(title: string, text: string, kind: Mood, choices: Choice[], html = '') {
  busy = true; speak(`${title} ${text}`, WORDS[lang].voice);
  const v = document.createElement('div'); v.className = 'veil';
  v.innerHTML = `<div class="card ${kind}" role="dialog" aria-modal="true" aria-label="${title}"><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}${html}</div>`;
  choices.forEach(([label, action], i) => {
    const b = document.createElement('button'); b.textContent = label; if (!i) b.className = 'main';
    b.onclick = () => { unlock(); play('tap'); hush(); v.remove(); busy = false; action(); }; v.firstElementChild!.append(b);
  });
  document.body.append(v); v.querySelector('button')!.focus({ preventScroll: true });
}
const on = (sel: string, f: (el: HTMLElement) => void) => ui.querySelectorAll<HTMLElement>(sel).forEach((b) => { b.onclick = () => f(b); });

function draw() {
  if (!lv) return;
  document.body.className = 'playing';
  const zoomed = world.zoomed, ways = lv.devices.flatMap((d) => (d.type === 'board' ? d.ways : []));
  const ready = !!lv.showHints && !s.power && !hint;
  ui.innerHTML = `<div class="top">
      <div class="say ${mood}"><button class="icon" id="back" aria-label="${t(zoomed ? 'back' : 'home')}">${icon('back')}</button>
        <p aria-live="polite">${message || t(lv.id as Key)}</p>
        <button class="icon" id="speak" aria-label="${t('speak')}">${icon('speak')}</button></div>
      ${s.power ? `<div class="meter">${run(lv.devices, s).live.toFixed(2)} ${t('amps')}</div>` : ''}
    </div>
    <div class="bottom">
      ${fix ? `<button class="power hold" id="hold" style="--k:${fix.k * 100}%">${icon('driver')}<span>${t('hold')}</span></button><div class="row"><button id="loose">${t('leaveLoose')}</button></div>` : hand ? `<div class="coils">${(['red', 'black', 'green'] as Colour[]).map((c) => `<button data-c="${c}" aria-pressed="${colour === c}"><span class="c ${c}"></span>${t(c)}</button>`).join('')}</div><div class="row"><button id="drop">${t('cancel')}</button></div>` : zoomed ? '' : `
      ${s.power && ways.length ? `<div class="switches">${ways.map((w, i) => `<button class="rocker" data-w="${w}" aria-pressed="${!!s.switches[w]}">${t('switch')} ${i + 1}<b></b></button>`).join('')}</div>` : ''}
      <button class="power ${s.power ? 'on' : ''} ${ready ? 'hint' : ''}" id="power">${icon('power')}${t(s.power ? 'powerOff' : 'powerOn')}</button>
      <div class="row"><button id="tester" aria-pressed="${testing}">${icon('tester')}${t('tester')}</button>
        <button id="undo" ${s.power || !history.length ? 'disabled' : ''}>${icon('undo')}${t('undo')}</button>
        <button id="help" ${s.power ? 'disabled' : ''}>${icon('help')}${t('help')}</button></div>`}
    </div>`;
  const b = ui.querySelector<HTMLElement>('#hold');
  if (b) {
    const press = (down: boolean) => (e: Event) => { if (!fix || (e instanceof KeyboardEvent && (e.repeat || ![' ', 'Enter'].includes(e.key)))) return; e.preventDefault(); unlock(); fix.held = down; if (down) { fix.k = Math.min(1, fix.k + 0.12); world.wake(); } };
    b.onpointerdown = press(true); b.onpointerup = b.onpointercancel = b.onpointerleave = press(false); b.onkeydown = press(true); b.onkeyup = b.onblur = press(false); b.oncontextmenu = (e) => e.preventDefault();
  }
  on('#loose', finishFix);
  on('#back', () => { if (fix) return finishFix(); if (world.zoomed) { world.room(); say(t(hand ? 'wireInHand' : testing ? 'testerHint' : 'tapPart')); } else jobs(); });
  on('#speak', () => { unlock(); speak(message || t(lv!.id as Key), WORDS[lang].voice); });
  on('#power', () => { unlock(); setPower(!s.power); });
  on('#tester', () => { unlock(); testing = !testing; judged = ''; liveFor = 0; say(t(testing ? 'testerHint' : 'tapPart')); });
  on('#undo', () => { s.wires = history.pop()!; world.setWires(s.wires); hint = lv!.showHints ? nextHint(lv!, s) : null; refresh(); play('screw'); draw(); });
  on('#help', showHelp); on('#drop', dropWire);
  on('[data-c]', (b) => { colour = b.dataset.c as Colour; draw(); });
  on('[data-w]', (b) => { unlock(); flip(b.dataset.w!); });
  drawSpots();
}
function drawSpots() {
  const z = world.zoomed, glow = hinted();
  const make = (id: string, name: string, glowing: boolean, n: number, up: boolean) =>
    `<button class="spot ${glowing ? 'hint' : ''} ${hand === id ? 'held' : ''} ${up ? 'up' : ''}" data-id="${id}" aria-label="${name}"><span>${name}</span>${n ? `<i>${n}</i>` : ''}</button>`;
  spots.innerHTML = !lv || fix ? '' : z
    ? terminalsOf(dev(z)).map((x) => make(x, terminalName(x), glow === x, s.wires.filter((w) => w.a === x || w.b === x).length, /o$|\.E$/.test(x) && dev(z).type !== 'db')).join('')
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
function leave() { lv = null; fix = null; document.body.className = ''; hush(); setHum(false); spots.innerHTML = ''; document.querySelectorAll('.veil').forEach((v) => v.remove()); busy = false; }
/** A lit, finished room behind the menus. */
function backdrop(lit: boolean) {
  const l = LEVELS[1]; world.load(l.devices); world.setWires(l.guide.map(([a, b], id) => ({ id, a, b, colour: guessColour(a, b) })));
  world.setSwitches({ s1: lit }); world.setPower(lit); world.setLamp('lamp2', lit ? 1 : 0);
}
function language() {
  leave(); backdrop(true);
  ui.innerHTML = `<div class="page"><h1>GharSim</h1><div class="langs">${(Object.keys(NAMES) as Lang[]).map((l) => `<button data-l="${l}" lang="${l}">${NAMES[l]}</button>`).join('')}</div></div>`;
  on('[data-l]', (b) => {
    unlock(); lang = b.dataset.l as Lang; document.documentElement.lang = lang; store.set('lang', lang); play('tap');
    card(t('safetyTitle'), t('safety'), 'bad', [[t('play'), jobs]]);
  });
}
function jobs() {
  leave(); backdrop(true);
  const next = LEVELS.find((l) => l.goals.length && !stars[l.id]);
  ui.innerHTML = `<div class="page jobs"><div class="head"><button class="icon" id="lang" aria-label="${Object.values(NAMES).join(', ')}">${icon('back')}</button><h2>${t('jobs')}</h2>
      <button class="icon" id="mute" aria-label="${t('mute')}" aria-pressed="${!sound.on}">${icon(sound.on ? 'speak' : 'mute')}</button><button class="icon" id="real" aria-label="${t('real')}">${icon('info')}</button></div>
    <div class="list">${LEVELS.map((l, i) => `<button class="job ${l === next ? 'nextup' : ''}" data-j="${i}"><b>${l.goals.length ? i + 1 : '∞'}</b>${t(l.id as Key)}<span class="stars">${l.goals.length ? [0, 1, 2].map((k) => star(!!stars[l.id]?.[k])).join('') : ''}</span></button>`).join('')}</div></div>`;
  on('[data-j]', (b) => { unlock(); play('tap'); start(LEVELS[+b.dataset.j!]); });
  on('#lang', language);
  on('#mute', () => { sound.on = !sound.on; hush(); jobs(); });
  on('#real', () => card(t('real'), '', '', [[t('close'), () => {}]], `<ul>${t('realList').split('|').map((x) => `<li>${x}</li>`).join('')}</ul>`));
}
language();
