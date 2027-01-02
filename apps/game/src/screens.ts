import { fact } from './circuit';
import { SETS, type Guess } from './guess';
import { call, placeNumbers, type Job } from './jobs';
import { KINDS, LABS, SECRETS, type Kind, type Lab, type Slot } from './labs';
import { LEVELS, type Miss, type Place } from './levels';
import { ALL, PATH, placesBefore, split, type Step } from './path';
import { SPOTS } from './photo';
import { LANGS, progress } from './progress';
import type { Mark, Tag } from './toy';
import { WORDS, type End } from './words';
import patches from './photos/patches.webp?inline';
import smallLabsOff from './photos/small-labs-off.webp?inline';
import smallLabsOn from './photos/small-labs-on.webp?inline';
import smallOff from './photos/small-off.webp?inline';
import smallOn from './photos/small-on.webp?inline';

/** The words and buttons of every screen. No game rules here: each function only returns HTML. */
export const words = () => WORDS[progress.lang];

const ICONS = {
  say: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.500 8.500a5 5 0 010 7M19 6a8.500 8.500 0 010 12" fill="none"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9.500l5 5M22 9.500l-5 5" fill="none"/>',
  back: '<path d="M15 5l-7 7 7 7" fill="none"/>',
  bolt: '<path d="M14 2L4 14h6l-1.500 8L19 9.500h-6z"/>',
  star: '<path d="M12 2.500l2.900 6.100 6.700.800-4.900 4.600 1.300 6.600-6-3.300-6 3.300 1.300-6.600L2.400 9.400l6.700-.800z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3" fill="none"/>',
  map: '<rect x="3" y="3" width="8" height="8" rx="1.500"/><rect x="13" y="3" width="8" height="8" rx="1.500"/><rect x="3" y="13" width="8" height="8" rx="1.500"/><rect x="13" y="13" width="8" height="8" rx="1.500"/>',
  gear: '<path fill-rule="evenodd" stroke-width="1.2" d="M10.1 5.0L10.3 1.9L13.7 1.9L13.9 5.0L15.6 5.6L17.9 3.7L20.3 6.1L18.4 8.4L19.0 10.1L22.1 10.3L22.1 13.7L19.0 13.9L18.4 15.6L20.3 17.9L17.9 20.3L15.6 18.4L13.9 19.0L13.7 22.1L10.3 22.1L10.1 19.0L8.4 18.4L6.1 20.3L3.7 17.9L5.6 15.6L5.0 13.9L1.9 13.7L1.9 10.3L5.0 10.1L5.6 8.4L3.7 6.1L6.1 3.7L8.4 5.6zM12 8.6a3.4 3.4 0 100 6.8 3.4 3.4 0 000-6.8z"/>',
  bulb: '<path d="M12 3a6.500 6.500 0 00-3.700 11.800c.700.600 1.200 1.400 1.200 2.200h5c0-.800.500-1.600 1.200-2.200A6.500 6.500 0 0012 3z"/><path d="M10 20.500h4" fill="none"/>',
  ask: '<path d="M8 8.500a4 4 0 118 0c0 3-4 3-4 6.500M12 20v.1" fill="none" stroke-width="3"/>',
  bench:
    '<path d="M2.500 9h19M5.500 9v11.500M18.500 9v11.500M5.500 15h13" fill="none" stroke-width="2.200"/><rect x="8" y="2.500" width="8" height="6"/>',
  clear: '<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13" fill="none"/>',
  out: '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke-width="3.400"/>',
  fix: '<path d="M20.500 6.500a5 5 0 01-6.700 5.600L7 19a2.300 2.300 0 01-3.200-3.200l6.900-6.800a5 5 0 015.700-6.600L13.300 5.500l.700 3.300 3.300.700z"/>',
};
/** What could happen, as a little sign: for people who do not read much. */
const SIGNS: Record<End, string> = {
  win: '<path d="M12 6a5 5 0 00-2.900 9.100c.500.400.900 1.100.900 1.900h4c0-.800.400-1.500.900-1.900A5 5 0 0012 6z"/><path d="M10.300 20.500h3.400M12 1.500v1.300M4 4.500l1 1M20 4.500l-1 1M1.800 11.500h1.400M20.800 11.500h1.400" fill="none"/>',
  dark: '<path d="M12 6a5 5 0 00-2.900 9.100c.500.400.900 1.100.900 1.900h4c0-.800.400-1.500.900-1.900A5 5 0 0012 6zM10.300 20.500h3.400" fill="none"/>',
  boom: '<path d="M12 1.500l2.300 5.700 5.700-2.700-2.600 5.600 5.600 1.900-5.600 2.300 2.600 5.200-5.600-2.500L12 22.500l-2.400-5.500L4 19.500l2.500-5.200L1 12l5.500-1.900L4 4.500l5.700 2.700z" stroke-width="1"/>',
  trip: '<rect x="5.500" y="2" width="13" height="20" rx="2" fill="none"/><path d="M12 6v3" fill="none"/><rect x="9" y="11.500" width="6" height="7.500" rx="1" stroke-width="1"/>',
  zap: '<circle cx="7.500" cy="5" r="2.600" stroke-width="1"/><path d="M7.500 10v6M7.500 11l5-1M5 21.500l2.500-5.500 2.500 5.500" fill="none"/><path d="M19 3l-4.500 7h3.300L16 16.500l5.500-8.300h-3.200z" stroke-width="1"/>',
  burn: '<path d="M12.500 1.500c.500 4.500 6 6.500 6 12.300a6.500 6.500 0 01-13 0c0-2.600 1.500-4 2.800-5.500.200 1.800.900 2.600 1.900 2.700.700-3 .300-6.500 2.300-9.500z" stroke-width="1"/>',
  swap: '<path d="M3.500 8h15l-4-4.500M20.500 16h-15l4 4.500" fill="none"/>',
  pop: '<path d="M8.500 7.500a5 5 0 00.600 7.600c.500.400.900 1.100.900 1.900h4c0-.800.400-1.500.900-1.900a5 5 0 00.600-7.600M10.300 20.500h3.400M8.500 7.500l2.200 2 1.500-3 1.800 3 1.500-2M12 1.500v1.800M5.500 2.500l1.200 1.600M18.500 2.500l-1.200 1.600" fill="none"/>',
  weak: '<rect x="2" y="7" width="17" height="10" rx="2" fill="none"/><path d="M22.300 10.500v3" fill="none"/><rect x="4.700" y="9.700" width="3" height="4.600" stroke-width="1"/>',
  over: '<path d="M4 21h16M6 16.500h12M8 12h8" fill="none" stroke-width="3"/><path d="M12 8V1.800M12 1.800L9.300 4.500M12 1.800l2.700 2.700" fill="none"/>',
  back: '<path d="M5.200 13a7 7 0 107-7H6.500M9.500 2.500L6 6l3.500 3.500" fill="none"/>',
};
const sign = (e: End) => `<svg viewBox="0 0 24 24" aria-hidden="true">${SIGNS[e]}</svg>`;
export const icon = (name: keyof typeof ICONS) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
const round = (id: string, name: keyof typeof ICONS, label: string, more = '') =>
  `<button class="chip round" id="${id}" aria-label="${label}" ${more}>${icon(name)}</button>`;
const big = (id: string, text: string, name?: keyof typeof ICONS, small = '') =>
  `<button class="go ${small ? 'two' : ''}" id="${id}"><span>${name ? icon(name) : ''}${text}</span>${small ? `<small>${small}</small>` : ''}</button>`;
/** What the big button can start: a step of the path, and after the path repairs and guessing in turn. */
export type Target = { step: Step } | { call: number } | { round: number };
/** People count from one, the program from zero. */
export const numbered = (t: Target) => {
  const w = words();
  return 'step' in t
    ? `${w.level} ${ALL.indexOf(t.step) + 1}`
    : 'call' in t
      ? `${w.call} ${t.call + 1}`
      : `${w.guess} ${t.round + 1}`;
};
export const upNext = (): Target => {
  const { next, calls, guesses } = progress;
  return next ? { step: next } : calls <= guesses ? { call: calls } : { round: guesses };
};
const starRow = (n: number, label = words().stars) =>
  `<p class="stars" role="img" aria-label="${n} ${label}">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">${icon('star')}</i>`).join('')}</p>`;
const shout = (text: string) => `<h1 class="slam">${text}</h1>`;
const languages = () =>
  LANGS.map((l) => `<b lang="${l}" class="${l === progress.lang ? 'on' : ''}">${WORDS[l].name}</b>`).join('');

/** The first screen. `party`: this idea was finished just now, and its lamp comes on. */
export function lobby(lit: number, party: number) {
  const w = words(),
    done = ALL.filter((x) => progress.finished(x)).length;
  return `<div class="corner"><button class="chip" id="lang" aria-label="தமிழ், हिन्दी, English">${languages()}</button><span>${round('settings', 'gear', w.settings)}${round('mute', progress.sound ? 'say' : 'mute', w.mute, `aria-pressed="${progress.sound}"`)}</span></div>
    <h1 class="logo"><span>${w.title}</span></h1>
    <div class="foot">${party >= 0 ? `<p class="shout">${progress.allDone ? w.finished : lit === PATH.length ? w.all : `${icon('bulb')} ${w.ideas[PATH[party].id]}`}</p>` : ''}<p id="lamps" class="unseen" role="img" data-lit="${lit}" aria-label="${done} / ${ALL.length}"></p>
      ${big('play', w.play, undefined, party >= 0 ? numbered(upNext()) : progress.night.best ? `${w.night.top} ${progress.night.best.toLocaleString('en-IN')}` : '')}
      <div class="duo"><button class="side" id="map">${icon('map')}<span>${w.map}</span></button>${progress.benchOpen ? `<button class="side" id="bench">${icon('bench')}<span>${w.bench}</span></button>` : ''}</div>
      <p class="safe">${w.safety}</p></div>`;
}

const at = (url: string, i: number, cols: number, rows: number, name = 'pic') =>
  `<span class="${name}" style="background-image:url(${url});background-size:${cols * 100}% ${rows * 100}%;background-position:${((i % cols) * 100) / (cols - 1)}% ${(Math.floor(i / cols) * 100) / (rows - 1)}%"></span>`;
/** The small picture of a place or an experiment, without or with power. */
const small = (p: Place, lit: boolean) =>
    at(
      lit ? smallOn : smallOff,
      LEVELS.findIndex((l) => l.id === p),
      5,
      4,
    ),
  smallLab = (l: Lab, lit: boolean) => at(lit ? smallLabsOn : smallLabsOff, LABS.indexOf(l), 5, 3);
/** What stands on the card of a step: its picture, its name, and what it is about. */
function face(s: Step, lit: boolean): { pic: string; name: string; about: string; sign?: keyof typeof ICONS } {
  const w = words(),
    { kind, id } = split(s);
  if (kind === 'lab') return { pic: smallLab(id as Lab, lit), name: w.labs[id as Lab].name, about: w.experiment };
  if (kind === 'wire') return { pic: small(id as Place, lit), name: w.places[id as Place], about: w.topics[id as Place] };
  if (kind === 'guess') return { pic: small(SETS[Number(id)][0], lit), name: w.guess, about: w.wonder, sign: 'ask' };
  const { level } = call(Number(id), placeNumbers(placesBefore(s)));
  return { pic: small(level.id, lit), name: w.call, about: w.finding, sign: 'fix' };
}
/** All steps, idea by idea. Finished ones are lit and show their stars. Then the repair calls; the button starts the next step. */
export function levels() {
  const w = words();
  const tile = (s: Step) => {
    const stars = progress.stars[s] ?? 0,
      lit = progress.finished(s),
      locked = !progress.open(s),
      { pic, name, about, sign } = face(s, lit);
    return `<button class="tile ${sign ? 'thought' : ''} ${lit ? 'lit' : locked ? 'locked' : 'now'}" data-step="${s}" ${locked ? 'disabled' : ''} aria-label="${numbered({ step: s })}. ${name}. ${about}. ${locked ? w.locked : `${stars} ${w.stars}`}">
      ${pic}<b>${ALL.indexOf(s) + 1}</b>${locked ? `<i class="lock">${icon('lock')}</i>` : `${sign ? `<i class="lock">${icon(sign)}</i>` : ''}${lit ? starRow(stars) : ''}`}<strong>${name}</strong><em>${about}</em></button>`;
  };
  const parts = PATH.map(({ id, steps }) => {
    const finished = steps.filter((x) => progress.finished(x)).length;
    return `<section class="${finished === steps.length ? 'whole' : ''}"><h3>${icon('bulb')}${w.ideas[id]}<em>${finished}/${steps.length}</em></h3><div class="bar"><i style="width:${(finished / steps.length) * 100}%"></i></div>
      <div class="tiles">${steps.map(tile).join('')}</div></section>`;
  });
  const open = progress.callsOpen,
    place = open ? call(progress.calls, placeNumbers(progress.places)).level.id : 'bulb';
  const calls = `<button class="calls" id="calls" ${open ? '' : 'disabled'}>${small(place, false)}<i class="lock">${icon(open ? 'fix' : 'lock')}</i>
      <span><strong>${w.calls}</strong><small>${open ? w.finding : w.opens}</small></span>${progress.calls ? `<b>${progress.calls}</b>` : ''}</button>`;
  return `<header>${round('back', 'back', w.back)}<h2>${w.map}</h2><p class="total" role="img" aria-label="${progress.total()} ${w.stars}">${icon('star')}${progress.total()}</p></header>
    <div class="nights">${parts.join('')}${calls}</div><div class="below">${big('learn', w.play, undefined, numbered(upNext()))}</div>`;
}

export function settings(asking: boolean) {
  const w = words(),
    toggle = (id: string, text: string, on: boolean) =>
      `<button class="row" id="${id}" role="switch" aria-checked="${on}"><span>${text}</span><i class="knob"></i></button>`;
  return `<header>${round('back', 'back', w.back)}<h2>${w.settings}</h2></header><div class="rows">
    ${toggle('sound', w.mute, progress.sound)}${toggle('voice', w.voices, progress.voice)}
    <button class="row" id="lang" aria-label="${w.language}: தமிழ், हिन्दी, English"><span>${w.language}</span><span class="chip">${languages()}</span></button>
    ${asking ? `<div class="row ask"><span>${w.sure}</span><div><button id="yes">${w.yes}</button><button id="no">${w.no}</button></div></div>` : `<button class="row" id="restart"><span>${w.restart}</span></button>`}
    <p class="safe">${w.safety}</p><p class="credits">${w.credits}<br>${__VERSION__}</p></div>`;
}

/** The task in one sentence: what to join, what the customer complains about, or what to press now. */
export const task = (job: Job, press?: string) => {
  const w = words(),
    plate = press && job.level.plates.find((p) => p.id === press || (p.kind === 'guard' && press === 'test'));
  return plate ? w.press[plate.kind] : job.symptom ? w.fix[job.symptom] : w.jobs[job.level.id];
};
const HAND =
  '<div id="hand" hidden><svg viewBox="0 0 64 72"><path d="M24 6a7 7 0 0114 0v24l3-1a6 6 0 018 4 6 6 0 018 5v14c0 12-8 18-19 18-10 0-15-4-20-13L8 40c-3-6 4-11 9-6l7 7z"/></svg></div>';
export function board(job: Job, label: string, canPower: boolean, press?: string) {
  const w = words();
  return `<div class="corner">${round('back', 'back', w.back)}${round('say', 'say', w.say)}</div>
    <div class="job"><small>${label}</small><h2>${job.symptom ? icon('fix') : ''}${w.places[job.level.id]}</h2><p>${task(job, press)}</p></div>
    ${canPower ? `<div class="foot">${big('power', w.power, 'bolt')}</div>` : ''}${press ? `<button id="press" aria-label="${w.switch}"><i></i></button>` : ''}${HAND}`;
}
/** Invisible buttons over the plugs and terminals, for keyboards and screen readers. */
export function targets(job: Job) {
  const w = words(),
    { plugs, holes } = job.level;
  return [
    ...plugs
      .filter((p) => !job.fixed.includes(p.id))
      .map(
        (p) =>
          `<button data-p="${p.id}" aria-label="${p.size === 'thin' ? `${w.thin} ` : ''}${w.colours[p.colour]} ${w.wire}${p.mark ? ` ${p.mark}` : ''}"></button>`,
      ),
    ...holes.map(
      (h) => `<button data-h="${h.id}" aria-label="${w.colours[h.want]} ${w.hole}${h.label ? ` ${h.label}` : ''}"></button>`,
    ),
  ].join('');
}
/** 8.7, but 0.26 for a small machine. */
const digits = (x: number) => (x < 1 ? x.toFixed(2) : x.toFixed(1));
/** The little sum everybody in the trade needs: volts times amperes is watts. */
function sum(job: Job) {
  const { volts, amps, watts, phases } = fact(job.level),
    n = (x: string | number, unit: string) => `<span><b>${x}</b> ${unit}</span>`;
  return `<p class="sum">${phases > 1 ? `<span><b>${phases}</b> ×</span>` : ''}${n(volts, 'V')}<i>×</i>${n(digits(amps), 'A')}<i>=</i>${n(watts, 'W')}</p>`;
}
const onward = (next: Target) => {
  const w = words();
  return `<div class="foot"><div class="pair"><button class="side" id="map" aria-label="${w.map}">${icon('map')}</button>${big('next', w.next, undefined, numbered(next))}</div></div>`;
};
export const won = (job: Job, stars: number, next: Target) => {
  const w = words(),
    { id } = job.level;
  return `<div class="msg">${shout(w.title)}${starRow(stars)}<div class="why"><strong>${w.topics[id]}</strong><p>${w.learnt[id]}</p>${sum(job)}</div></div>${onward(next)}`;
};

// ---------- experiments ----------
/** A part of the practice board, cut out of its sheet of pictures. */
const PART: Record<Kind, string> = {
  bulb: 'bulb:off@a',
  button: 'button:up@a',
  switch: 'switch:open@a',
  bell: 'bell:still@a',
  motor: 'motor:still@a',
  fuse: 'fuse:ok@a',
  led: 'led:off@a',
};
const part = (k: Kind) => {
  const { names, cols, rows } = SPOTS.patches;
  return at(patches, Math.max(0, names.indexOf(PART[k])), cols, rows, 'part');
};
/** `lab`: null is the own board. */
export function lab(lab: Lab | null, label: string, step: number, line: string) {
  const w = words(),
    tips = lab ? w.labs[lab].tips : [];
  const dots =
    tips.length > 1
      ? `<span class="dots" aria-hidden="true">${tips.map((_, i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</span>`
      : '';
  const strip = `<div class="strip" role="group">${KINDS.map((k) => `<button data-add="${k}" aria-label="${w.kinds[k]}">${part(k)}<small>${w.kinds[k]}</small></button>`).join('')}</div>`;
  const more = `<button class="chip count" id="secrets" aria-label="${w.found} ${progress.secrets.size} / ${SECRETS.length}">${icon('star')}<b>${progress.secrets.size}</b></button>${round('clear', 'clear', w.empty)}`;
  return `<div class="corner">${round('back', 'back', w.back)}<span>${lab ? '' : more}${round('say', 'say', w.say)}</span></div>
    <div class="job"><small>${label}${dots}</small><h2>${lab ? w.labs[lab].name : w.bench}</h2><p aria-live="polite">${line}</p></div>
    <div class="foot" ${lab ? 'id="panel"' : ''}>${lab ? '' : strip}</div>${HAND}`;
}
/** Buttons over the picture. The marks cannot be seen; the tags and the small crosses can. */
export const marks = (all: Mark[], tags: Tag[], out: Slot[]) =>
  all.map((m) => `<button data-mark="${m.id}" aria-label="${m.label}"></button>`).join('') +
  tags
    .map(
      (t) =>
        `<span class="tag ${t.kind ?? ''} ${t.text ? '' : 'dot'}">${t.text || t.kind === 'on' ? t.text : icon('out')}</span>`,
    )
    .join('') +
  out
    .map((s) => `<button class="out" data-out="${s}" aria-label="${words().takeOut} ${s.toUpperCase()}">${icon('out')}</button>`)
    .join('');
export const learnt = (lab: Lab, stars: number, next: Target) => {
  const w = words(),
    { name, learnt, home } = w.labs[lab];
  return `<div class="msg">${shout(w.title)}${starRow(stars)}<div class="why"><strong>${name}</strong><p>${learnt}</p><p class="home"><b>${w.inLife}</b>${home}</p></div></div>${onward(next)}`;
};
export function secrets() {
  const w = words();
  return `<header>${round('back', 'back', w.back)}<h2>${w.bench}</h2><p class="total" role="img" aria-label="${progress.secrets.size} / ${SECRETS.length}">${icon('star')}${progress.secrets.size}/${SECRETS.length}</p></header>
    <div class="rows finds">${SECRETS.map((s) => {
      const got = progress.secrets.has(s);
      return `<p class="row ${got ? 'got' : 'not'}">${icon('star')}<span>${w.secrets[s]}</span>${got ? '' : `<i class="unseen">${w.hidden}</i>`}</p>`;
    }).join('')}</div>`;
}

// ---------- guessing ----------
/** `chosen`: the card the player took; `right`: how many were right so far; `at`: which of the three boards this is. */
export function guess(g: Guess, label: string, at_: number, of: number, chosen: string) {
  const w = words();
  return `<div class="corner">${round('back', 'back', w.back)}${round('say', 'say', w.say)}</div>
    <div class="job"><small>${label}<span class="dots" aria-hidden="true">${Array.from({ length: of }, (_, i) => `<i class="${i < at_ ? 'done' : i === at_ ? 'on' : ''}"></i>`).join('')}</span></small><h2>${w.places[g.job.level.id]}</h2><p>${w.ask}</p></div>
    <div class="foot"><div class="cards">${g.choices.map((c) => `<button data-guess="${c}" class="${chosen === c ? 'mine' : chosen ? 'other' : ''}" ${chosen ? 'disabled' : ''}>${sign(c as End)}<span>${w.ends[c as End]}</span></button>`).join('')}</div></div>`;
}
/** What really happened, and why. */
export function truth(g: Guess, right: boolean, score: number, why: string, next: Target | null) {
  const w = words();
  return `<div class="msg">${shout(right ? w.right : w.surprise)}${starRow(score)}<div class="why"><strong>${sign(g.truth as End)}${w.ends[g.truth as End]}</strong><p>${why}</p></div></div>
    ${next ? onward(next) : `<div class="foot">${big('next', w.next)}</div>`}`;
}
/** What went wrong. The same trip has another reason when only half of the power goes through the safety switch. */
export const reason = (job: Job, miss: Miss) =>
  words().bad[miss === 'trip' && job.level.plates.some((p) => p.kind === 'guard') ? 'bypass' : miss];
export const lost = (title: string, why: string) =>
  `<div class="msg">${shout(title)}<p class="why">${why}</p></div><div class="foot">${big('retry', words().retry)}</div>`;
export const sorry = () => `<div class="sorry">${LANGS.map((l) => `<p lang="${l}">${WORDS[l].sorry}</p>`).join('')}</div>`;

/** Big words shrink until they fit. Measured again after each step: phones set to large text enlarge every size we ask for. */
export function shrink(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('.slam, .end .sum, .logo span, .go span, .side span, .job h2, header h2').forEach((h) => {
    h.style.fontSize = '';
    let size = parseFloat(getComputedStyle(h).fontSize);
    const box = h.parentElement!,
      inside = document.createRange();
    inside.selectNodeContents(h);
    for (let i = 0; i < 5; i++) {
      const r = inside.getBoundingClientRect();
      let room: number;
      if (box.classList.contains('go'))
        room = Math.min((box.clientWidth - 28) / r.width, (box.clientHeight - 10) / (r.height * 0.7));
      else if (box.classList.contains('side'))
        room = (box.clientWidth - 58) / r.width; // the icon takes the rest
      else if (h.tagName === 'H2') room = (box.tagName === 'HEADER' ? h.clientWidth : box.clientWidth) / r.width;
      else {
        // at the end of a night on a wide phone, title and score have the left half
        const half = getComputedStyle(box).display === 'grid' ? 2 : 1;
        room = box.clientWidth / half / (h.offsetWidth + h.offsetHeight * 0.25);
      }
      if (room >= 1 || !r.width) break;
      size *= room;
      h.style.fontSize = `${size}px`;
    }
  });
  // cards beside each other have one size of letters, and no word is broken in two
  for (const group of ['.cards span', '.choice strong', '.choice small']) {
    const cards = [...root.querySelectorAll<HTMLElement>(group)];
    cards.forEach((c) => (c.style.fontSize = ''));
    if (!cards.length) continue;
    let size = parseFloat(getComputedStyle(cards[0]).fontSize);
    for (let i = 0; i < 6; i++) {
      const room = Math.min(...cards.map((c) => c.clientWidth / Math.max(1, c.scrollWidth)));
      if (room >= 1) break;
      size *= room * 0.99;
      cards.forEach((c) => (c.style.fontSize = `${size}px`));
    }
  }
  // a long lesson in large letters, on a phone held sideways. Measured without the title's jump, which reaches further for a moment
  const msg = root.querySelector<HTMLElement>('.msg'),
    why = msg?.querySelector<HTMLElement>('.why');
  if (!msg || !why) return;
  const last = msg.lastElementChild as HTMLElement;
  why.style.fontSize = '';
  let size = parseFloat(getComputedStyle(why).fontSize);
  for (let i = 0; i < 12 && last.offsetTop + last.offsetHeight > msg.clientHeight + 1; i++) {
    size *= 0.95;
    why.style.fontSize = `${size}px`;
  }
}
