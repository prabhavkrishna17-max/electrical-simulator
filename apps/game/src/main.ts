import './style.css';
import { atPowerOn, GIVEN, judge, LEVELS, ready, remix, wrong, type Level, type Placed, type Result } from './circuit';
import { LOOK_COUNT } from './hero';
import { bad, hush, play, sound, speak, unlock } from './sound';
import { makeStage } from './stage';
import { WORDS, type Lang } from './words';

const $ = <E extends HTMLElement>(s: string) => document.querySelector<E>(s)!;
const store = { get(k: string) { try { return localStorage.getItem(`current.${k}`); } catch { return null; } }, set(k: string, v: unknown) { try { localStorage.setItem(`current.${k}`, String(v)); } catch { /* private window */ } } };
const ui = $('#ui'), points = $('#points'), canvas = $<HTMLCanvasElement>('#world');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, stage = makeStage(canvas, calm);
const LANGS: Lang[] = ['ta', 'hi', 'en'];
let lang = (store.get('lang') ?? LANGS.find((l) => navigator.language.startsWith(l)) ?? 'en') as Lang, done = Math.max(0, Number(store.get('done')) || 0), look = Number(store.get('look')) || 0, warned = false;
sound.on = store.get('mute') !== '1';
const w = () => WORDS[lang], say = (x: string) => speak(x, w().voice);
/** Every second win brings a new lungi and helmet. */
const looks = () => Math.min(LOOK_COUNT, 1 + Math.floor(done / 2));

type State = 'lobby' | 'wire' | 'live' | 'switch' | 'end';
let state: State = 'lobby', lv: Level = LEVELS[0], placed: Placed = {}, held = '', drag: { id: string; x: number; y: number; moved: boolean } | null = null, idle = 0, help = false, timer = 0;
const free = () => lv.plugs.filter((p) => !GIVEN[lv.id]?.[p.id]);
const later = (ms: number, f: () => void) => { clearTimeout(timer); timer = window.setTimeout(f, ms); };
const ICON = { say: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.500 8.500a5 5 0 010 7M19 6a8.500 8.500 0 010 12" fill="none"/>', mute: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9.500l5 5M22 9.500l-5 5" fill="none"/>', back: '<path d="M15 5l-7 7 7 7" fill="none"/>', bolt: '<path d="M14 2L4 14h6l-1.500 8L19 9.500h-6z"/>' };
const icon = (k: keyof typeof ICON) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
/** Big words, sized by how many letters they have, so they always fit on one line. */
const slam = (x: string) => `<h1 class="slam" style="--n:${[...new Intl.Segmenter(lang, { granularity: 'grapheme' }).segment(x)].length}">${x}</h1>`;
const on = (s: string, f: () => void) => ui.querySelector(s)?.addEventListener('click', () => { unlock(); f(); });

// ---------- lobby ----------
function lobby() {
  clearTimeout(timer); hush(); state = 'lobby'; points.innerHTML = ''; document.documentElement.lang = lang;
  const all = done > 0 && done % LEVELS.length === 0 && store.get('party') === String(done), i = all ? LEVELS.length - 1 : done % LEVELS.length, lit = all ? LEVELS.length : i;
  stage.load(i, remix(LEVELS[i], Math.floor(done / LEVELS.length)), 'lobby', lit); stage.hero.wear(look);
  if (all) stage.hero.be('dance');
  ui.className = 'lobby'; ui.innerHTML = `<div class="corner"><button class="chip" id="lang" aria-label="தமிழ், हिन्दी, English">${LANGS.map((l) => `<b lang="${l}" class="${l === lang ? 'on' : ''}">${WORDS[l].name}</b>`).join('')}</button><button class="chip round" id="mute" aria-label="${w().mute}" aria-pressed="${sound.on}">${icon(sound.on ? 'say' : 'mute')}</button></div>
    <h1 class="logo">${w().title}</h1><button id="hero" aria-label="${w().look}"></button>
    <div class="foot">${all ? `<p class="shout">${w().all}</p>` : ''}<div class="pips" role="img" aria-label="${lit} / ${LEVELS.length}">${LEVELS.map((_, k) => `<i class="${k < lit ? 'on' : k === i ? 'now' : ''}">${icon('bolt')}</i>`).join('')}</div>
    <button class="go" id="play"><span>${all ? w().again : w().play}</span></button><p class="safe">${w().safety}</p></div>`;
  on('#play', () => { play('tap'); store.set('party', ''); start(); });
  on('#lang', () => { lang = LANGS[(LANGS.indexOf(lang) + 1) % 3]; store.set('lang', lang); play('tap'); lobby(); say(w().title); });
  on('#mute', () => { sound.on = !sound.on; store.set('mute', sound.on ? 0 : 1); lobby(); play('tap'); });
  on('#hero', () => { look = (look + 1) % looks(); store.set('look', look); stage.hero.wear(look); stage.hero.be('dance'); play('pick'); later(2600, () => stage.hero.be('idle')); });
}

// ---------- a level ----------
function start() {
  const i = done % LEVELS.length; lv = remix(LEVELS[i], Math.floor(done / LEVELS.length)); placed = { ...GIVEN[lv.id] }; held = ''; drag = null; idle = 0; help = done < 2;
  stage.load(i, lv, 'level', i); stage.place(placed); state = 'wire';
  points.innerHTML = [...free().map((p) => `<button data-p="${p.id}" aria-label="${p.thin ? w().thin : w()[p.colour === 'L' ? 'red' : p.colour === 'N' ? 'black' : 'green']}"></button>`), ...lv.holes.map((h) => `<button data-h="${h.id}" aria-label="${w()[h.want === 'L' ? 'red' : h.want === 'N' ? 'black' : 'green'].split(' ')[0]} ${w().hole}"></button>`)].join('');
  points.querySelectorAll<HTMLElement>('button').forEach((b) => b.addEventListener('click', () => { if (state !== 'wire') return; unlock(); if (b.dataset.p) take(b.dataset.p); else if (held) put(held, b.dataset.h!); }));
  hud(); say(`${warned ? '' : `${w().safety} `}${w().places[lv.id]}. ${w().jobs[lv.id]}`); warned = true;
}
function hud() {
  const full = state === 'wire' && ready(lv, placed);
  ui.className = `level ${state}`; ui.innerHTML = `<div class="corner"><button class="chip round" id="back" aria-label="${w().back}">${icon('back')}</button><button class="chip round" id="say" aria-label="${w().say}">${icon('say')}</button></div>
    <div class="job"><h2>${w().places[lv.id]}</h2><p>${state === 'switch' ? w().press : w().jobs[lv.id]}</p></div>
    ${full ? `<div class="foot"><button class="go" id="power"><span>${icon('bolt')}${w().power}</span></button></div>` : ''}${state === 'switch' ? `<button id="press" aria-label="${w().switch}"><i></i></button>` : ''}<div id="hand" hidden><svg viewBox="0 0 64 72"><path d="M24 6a7 7 0 0114 0v24l3-1a6 6 0 018 4 6 6 0 018 5v14c0 12-8 18-19 18-10 0-15-4-20-13L8 40c-3-6 4-11 9-6l7 7z" fill="#fff" stroke="#0a1452" stroke-width="4" stroke-linejoin="round"/></svg></div>`;
  on('#back', lobby); on('#say', () => say(state === 'switch' ? w().press : w().jobs[lv.id])); on('#power', power); on('#press', press);
}
function take(id: string) { play('pick'); held = id; delete placed[id]; stage.place(placed); stage.lift(id); idle = 0; if (ui.querySelector('#power')) hud(); }
function put(id: string, hole: string) {
  for (const [k, v] of Object.entries(placed)) if (v === hole) { if (GIVEN[lv.id]?.[k]) { drop(); return; } delete placed[k]; }
  placed[id] = hole; held = ''; drag = null; idle = 0; stage.hold(''); stage.hover(''); stage.place(placed); play('snap'); hud();
}
function drop() { held = ''; drag = null; stage.hold(''); stage.hover(''); play('drop'); }
function power() {
  if (state !== 'wire' || !ready(lv, placed)) return;
  if (held) drop(); state = 'live'; stage.power(true); play('power'); hud();
  later(calm ? 100 : 620, () => { const r = lv.switched ? atPowerOn(lv, placed) : judge(lv, placed); if (r) end(r); else { state = 'switch'; hud(); say(w().press); } });
}
function press() { if (state !== 'switch') return; play('switch'); stage.press(true); state = 'live'; hud(); later(calm ? 50 : 160, () => end(judge(lv, placed))); }
function end(r: Result) {
  state = 'end'; stage.outcome(r);
  if (r === 'win') {
    const before = looks(); done++; store.set('done', done); if (done % LEVELS.length === 0) store.set('party', done);
    const fresh = looks() > before; if (fresh) { look = looks() - 1; store.set('look', look); stage.hero.wear(look); }
    play('win'); say(w().title);
    ui.className = 'level won'; ui.innerHTML = `<div class="msg">${slam(w().title)}${fresh ? `<p class="shout">${w().look}</p>` : ''}</div><div class="foot"><button class="go" id="next"><span>${w().next}</span></button></div>`;
    on('#next', () => { play('tap'); if (done % LEVELS.length === 0) lobby(); else start(); });
  } else {
    const [a, b] = w().bad[r]; bad(r); later(calm ? 0 : 500, () => say(`${a} ${b}`));
    ui.className = `level lost ${r}`; ui.innerHTML = `<div class="msg">${slam(a)}<p class="why">${b}</p></div><div class="foot"><button class="go" id="retry"><span>${w().retry}</span></button></div>`;
    // The power goes off first. Then only the plugs that were wrong come out.
    on('#retry', () => { clearTimeout(timer); play('tap'); const out = wrong(lv, placed); stage.calmDown(); out.forEach((id) => delete placed[id]); stage.place(placed); stage.hero.be('idle'); state = 'wire'; help = true; idle = 0; hud(); });
  }
  ui.querySelector<HTMLElement>('.go')?.focus({ preventScroll: true });
}

// ---------- fingers ----------
const near = <O,>(xs: O[], at: (o: O) => { x: number; y: number }, p: { x: number; y: number }, r: number) => xs.map((o) => ({ o, d: Math.hypot(at(o).x - p.x, at(o).y - p.y) })).filter((q) => q.d < r).sort((a, b) => a.d - b.d)[0]?.o;
const hole = (p: { x: number; y: number }, r: number) => near(lv.holes, (h) => ({ x: h.at[0], y: h.at[1] }), p, r);
canvas.addEventListener('pointerdown', (e) => {
  if (state !== 'wire') return; unlock(); const p = stage.point(e.clientX, e.clientY);
  if (held && !drag) { const h = hole(p, 1); if (h) { put(held, h.id); return; } drop(); }
  const plug = near(free(), (q) => stage.plugAt(q.id), p, 1.05); if (!plug) return;
  canvas.setPointerCapture(e.pointerId); take(plug.id); drag = { id: plug.id, ...p, moved: false };
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return; const p = stage.point(e.clientX, e.clientY); if (Math.hypot(p.x - drag.x, p.y - drag.y) > 0.22) drag.moved = true; if (!drag.moved) return;
  const y = p.y + (e.pointerType === 'touch' ? 0.6 : 0); stage.hold(drag.id, p.x, y); stage.hover(hole({ x: p.x, y }, 1.1)?.id ?? '');
});
canvas.addEventListener('pointerup', (e) => {
  if (!drag) return; const { id, moved } = drag; drag = null; if (!moved) return; // a tap: the plug stays in hand, the next tap chooses the hole
  const p = stage.point(e.clientX, e.clientY), h = hole({ x: p.x, y: p.y + (e.pointerType === 'touch' ? 0.6 : 0) }, 1.1); if (h) put(id, h.id); else drop();
});
canvas.addEventListener('pointercancel', () => { if (drag) drop(); });

// ---------- every frame ----------
function overlay(t: number) {
  const place = (el: HTMLElement, p: { x: number; y: number }) => { el.style.transform = `translate(${p.x}px,${p.y}px)`; };
  points.querySelectorAll<HTMLElement>('button').forEach((b) => { const h = b.dataset.h && lv.holes.find((x) => x.id === b.dataset.h), a = h ? { x: h.at[0], y: h.at[1] } : stage.plugAt(b.dataset.p!); place(b, stage.screen(a.x, a.y)); });
  const pr = ui.querySelector<HTMLElement>('#press'); if (pr) place(pr, stage.screen(-1.12, 4.35));
  const he = ui.querySelector<HTMLElement>('#hero'); if (he) place(he, stage.heroScreen());
  const hand = ui.querySelector<HTMLElement>('#hand'); if (!hand) return;
  const plug = state === 'wire' && !drag && (help || idle > 7) ? free().find((p) => p.goal && !placed[p.id]) : undefined, goal = plug && lv.holes.find((h) => h.node === plug.goal && !Object.values(placed).includes(h.id));
  hand.hidden = !goal || idle < 0.9; if (!goal) return;
  const u = calm ? 0.5 : (t % 2.1) / 2.1, k = Math.min(1, Math.max(0, (u - 0.18) / 0.5)), s = k * k * (3 - 2 * k), a = stage.screen(plug!.rest[0], plug!.rest[1]), b = stage.screen(goal.at[0], goal.at[1]);
  place(hand, { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s }); hand.style.opacity = u > 0.86 ? '0' : '1';
}
let was = 0;
function loop(ms: number) { const t = ms / 1000, dt = Math.min(0.05, t - was); was = t; idle += dt; stage.tick(t, dt); overlay(t); requestAnimationFrame(loop); }
const fit = () => stage.resize(innerWidth, innerHeight);
lobby(); fit(); addEventListener('resize', fit); requestAnimationFrame(loop);
