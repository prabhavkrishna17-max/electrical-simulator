import { LEVELS, type Job } from './circuit';
import { LANGS, progress } from './progress';
import { WORDS } from './words';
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
  fix: '<path d="M20.500 6.500a5 5 0 01-6.700 5.600L7 19a2.300 2.300 0 01-3.200-3.200l6.900-6.800a5 5 0 015.700-6.600L13.300 5.500l.700 3.300 3.300.700z"/>',
};
export const icon = (name: keyof typeof ICONS) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
const round = (id: string, name: keyof typeof ICONS, label: string, more = '') =>
  `<button class="chip round" id="${id}" aria-label="${label}" ${more}>${icon(name)}</button>`;
const big = (id: string, text: string, name?: keyof typeof ICONS) =>
  `<button class="go" id="${id}"><span>${name ? icon(name) : ''}${text}</span></button>`;
const starRow = (n: number, label = words().stars) =>
  `<p class="stars" role="img" aria-label="${n} ${label}">${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">${icon('star')}</i>`).join('')}</p>`;
const shout = (text: string) => `<h1 class="slam">${text}</h1>`;
const languages = () =>
  LANGS.map((l) => `<b lang="${l}" class="${l === progress.lang ? 'on' : ''}">${WORDS[l].name}</b>`).join('');

export function lobby(lit: number, allDone: boolean) {
  const w = words();
  return `<div class="corner"><button class="chip" id="lang" aria-label="தமிழ், हिन्दी, English">${languages()}</button><span>${round('mute', progress.sound ? 'say' : 'mute', w.mute, `aria-pressed="${progress.sound}"`)}${round('settings', 'gear', w.settings)}</span></div>
    <h1 class="logo"><span>${w.title}</span></h1>
    <div class="foot">${allDone ? `<p class="shout">${w.all}</p>` : ''}<p id="lamps" class="unseen" role="img" data-lit="${lit}" aria-label="${lit} / ${LEVELS.length}"></p>
      <div class="pair">${progress.done ? `<button class="go side" id="map" aria-label="${w.map}"><span>${icon('map')}</span></button>` : ''}${big('play', allDone ? w.again : w.play)}</div><p class="safe">${w.safety}</p></div>`;
}

/** All ten places. A finished place is lit and shows its stars; a place not reached yet is dark and locked. */
export function places() {
  const w = words(),
    open = Math.min(LEVELS.length - 1, progress.done);
  const tile = (i: number) => {
    const id = LEVELS[i].id,
      stars = progress.stars[id] ?? 0,
      lit = i < progress.done,
      locked = i > open,
      fixed = progress.stars[`fix.${id}`];
    return `<button class="tile ${lit ? 'lit' : ''} ${locked ? 'locked' : ''}" data-place="${i}" ${locked ? 'disabled' : ''} aria-label="${w.places[id]}${locked ? `. ${w.locked}` : `. ${stars} ${w.stars}`}">
      <span class="pic" style="background-image:url(${lit ? smallOn : smallOff});background-position:${(i % 5) * 25}% ${Math.floor(i / 5) * 100}%"></span>
      ${locked ? `<i class="lock">${icon('lock')}</i>` : lit ? starRow(stars) : ''}${fixed ? `<i class="fixed">${icon('fix')}</i>` : ''}<strong>${w.places[id]}</strong></button>`;
  };
  return `<header>${round('back', 'back', w.back)}<h2>${w.map}</h2></header><div class="tiles">${LEVELS.map((_, i) => tile(i)).join('')}</div>`;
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

/** The task in one sentence: what to join, or what the customer complains about. */
export const task = (job: Job, pressing: boolean) => {
  const w = words();
  return pressing ? w.press : job.symptom ? w.fix[job.symptom] : w.jobs[job.level.id];
};
export function board(job: Job, state: string, canPower: boolean) {
  const w = words();
  return `<div class="corner">${round('back', 'back', w.back)}${round('say', 'say', w.say)}</div>
    <div class="job"><h2>${job.symptom ? icon('fix') : ''}${w.places[job.level.id]}</h2><p>${task(job, state === 'switch')}</p></div>
    ${canPower ? `<div class="foot">${big('power', w.power, 'bolt')}</div>` : ''}${state === 'switch' ? `<button id="press" aria-label="${w.switch}"><i></i></button>` : ''}
    <div id="hand" hidden><svg viewBox="0 0 64 72"><path d="M24 6a7 7 0 0114 0v24l3-1a6 6 0 018 4 6 6 0 018 5v14c0 12-8 18-19 18-10 0-15-4-20-13L8 40c-3-6 4-11 9-6l7 7z"/></svg></div>`;
}
/** Invisible buttons over the plugs and terminals, for keyboards and screen readers. */
export function targets(job: Job) {
  const w = words(),
    name = { L: w.red, N: w.black, E: w.green };
  return [
    ...job.level.plugs
      .filter((p) => !job.fixed.includes(p.id))
      .map((p) => `<button data-p="${p.id}" aria-label="${p.thin ? w.thin : name[p.colour]}"></button>`),
    ...job.level.holes.map((h) => `<button data-h="${h.id}" aria-label="${name[h.want].split(' ')[0]} ${w.hole}"></button>`),
  ].join('');
}
export const won = (job: Job, stars: number) => {
  const w = words();
  return `<div class="msg">${shout(w.title)}${starRow(stars)}<p class="why">${w.learnt[job.level.id]}</p></div><div class="foot">${big('next', w.next)}</div>`;
};
export const lost = (title: string, why: string) =>
  `<div class="msg">${shout(title)}<p class="why">${why}</p></div><div class="foot">${big('retry', words().retry)}</div>`;
export const sorry = () => `<div class="sorry">${LANGS.map((l) => `<p lang="${l}">${WORDS[l].sorry}</p>`).join('')}</div>`;

/** Lamps on the first screen: one for each finished place of this night. */
export const lamps = () => (progress.party ? LEVELS.length : progress.done % LEVELS.length);

/** Big words shrink until they fit. Measured again after each step: phones set to large text enlarge every size we ask for. */
export function shrink(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('.slam, .logo span, .go span, .job h2').forEach((h) => {
    h.style.fontSize = '';
    let size = parseFloat(getComputedStyle(h).fontSize);
    const box = h.parentElement!,
      inside = document.createRange();
    inside.selectNodeContents(h);
    for (let i = 0; i < 5; i++) {
      const r = inside.getBoundingClientRect();
      const room = box.matches('.go')
        ? Math.min((box.clientWidth - 28) / r.width, (box.clientHeight - 10) / (r.height * 0.7))
        : h.tagName === 'H2'
          ? box.clientWidth / r.width
          : box.clientWidth / (h.offsetWidth + h.offsetHeight * 0.25);
      if (room >= 1 || !r.width) break;
      size *= room;
      h.style.fontSize = `${size}px`;
    }
  });
}
