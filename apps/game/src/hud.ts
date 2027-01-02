import { GIFTS, POLES, type Device, type Gift, type Night } from './night';
import machines from './machines.json';
import { progress, RANKS, rankOf } from './progress';
import { icon, words } from './screens';
import things from './photos/town-things.webp?inline';
import sheet from './photos/town-things.json';

/** What the night game shows over the street. No rules here: each function only returns HTML. */
export const number = (x: number) => Math.round(x).toLocaleString('en-IN');
/** A small picture, cut out of one sheet. */
const ORDER = sheet.names as string[];
export const thing = (name: Device | Gift) => {
  const i = ORDER.indexOf(name),
    n = ORDER.length;
  return `<i class="thing" style="background-image:url(${things});background-size:${n * 100}% 100%;background-position:${(i * 100) / (n - 1)}% 0"></i>`;
};
const BULB =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="glass" d="M12 2.500a6.800 6.800 0 00-3.900 12.400c.700.600 1.200 1.400 1.200 2.300h5.400c0-.900.500-1.700 1.200-2.300A6.800 6.800 0 0012 2.500z"/><path d="M9.600 19.200h4.800M10.400 21.500h3.200" fill="none"/><path class="crack" d="M8 7l3 2.500-1.500 2.500 3.500 2.500" fill="none"/></svg>';
const moon =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.500 15.500A8.500 8.500 0 018.500 4.500a8.500 8.500 0 1011 11z"/></svg>',
  sun =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.500"/><path d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.700 1.700M17.300 17.300L19 19M19 5l-1.700 1.700M6.700 17.300L5 19" fill="none"/></svg>';
const HAND =
  '<div id="hand" hidden><svg viewBox="0 0 64 72"><path d="M24 6a7 7 0 0114 0v24l3-1a6 6 0 018 4 6 6 0 018 5v14c0 12-8 18-19 18-10 0-15-4-20-13L8 40c-3-6 4-11 9-6l7 7z"/></svg></div>';

/** While the night runs. */
export function street(g: Night) {
  const w = words();
  return `<div class="corner"><button class="chip round" id="back" aria-label="${w.back}">${icon('back')}</button>
      <p class="hearts" role="img" aria-label="${g.hearts}">${[0, 1, 2].map((i) => `<i class="${i < g.hearts ? '' : 'out'}">${BULB}</i>`).join('')}</p></div>
    <div class="top"><p class="score"><b id="score">${number(g.score)}</b><em id="times"></em></p>
      <p class="night"><i>${moon}</i><span><i id="sky"></i></span><i>${sun}</i></p></div>
    <p id="news" class="news" aria-live="polite" hidden></p><div id="shout" aria-live="polite"></div>
    <p class="coil" id="coil" role="img">${thing('wires')}<b id="left">${g.left}</b></p>${HAND}`;
}
/** Empty places over the houses, and the numbers on hot wires. They are moved with the picture. */
export const places = () =>
  POLES.map(
    (p, i) =>
      `<div class="spot" data-pole="${i}"><button aria-label="${words().night.places[p.kind]} ${i}"></button><span class="things"></span></div>`,
  ).join('') + '<span class="load" data-load="0" hidden></span><span class="load" data-load="1" hidden></span>';
export const device = (d: Device) => `<span class="on" data-on="${d}">${thing(d)}<b>${number(machines.watts[d])} W</b></span>`;

/** Two gifts in the morning. */
export function gifts(g: Night, two: Gift[]) {
  const w = words().night;
  return `<div class="msg gifts"><h1 class="slam">${w.morning}</h1><p class="shout">${w.choose}</p></div>
    <div class="foot"><div class="choice">${two.map((x) => `<button data-gift="${x}">${thing(x)}<strong>${w.gifts[x][0]}</strong><small>${w.gifts[x][1]}</small></button>`).join('')}</div><p class="bag">${GIFTS.filter(
      (x) => g.has(x),
    )
      .map(thing)
      .join('')}</p></div>`;
}
/** The end: how far it went, why it ended, and one button to go again. */
export function over(g: Night, why: string, best: boolean, before: number) {
  const w = words().night,
    at = rankOf(progress.night.lights),
    next = RANKS[at + 1],
    from = RANKS[at],
    part = next ? (progress.night.lights - from) / (next - from) : 1,
    was = next ? Math.max(0, (before - from) / (next - from)) : 1;
  return `<div class="msg end"><h1 class="slam">${best ? w.best : w.out}</h1>
      <p class="sum"><b>${number(g.score)}</b></p><p class="of">${w.night} ${g.n + 1}${best ? '' : ` &nbsp; ${w.top} ${number(progress.night.best)}`}</p>
      <div class="why"><p>${why}</p></div>
      <div class="rank"><p><strong>${w.ranks[at]}</strong>${next ? `<small>${w.ranks[at + 1]}</small>` : ''}</p><div class="bar"><i style="--was:${(was * 100).toFixed(1)}%;width:${(part * 100).toFixed(1)}%"></i></div></div></div>
    <div class="foot"><div class="pair"><button class="side" id="home" aria-label="${words().back}">${icon('back')}</button><button class="go" id="again"><span>${w.again}</span></button></div></div>`;
}
