import { progress } from './progress';
import * as screens from './screens';
import { speak, unlock } from './sound';
import type { Point } from './toy';

/** The page itself: the picture, the buttons over it, the voice, and one clock for what comes next. */
export const find = <E extends HTMLElement>(s: string) => document.querySelector<E>(s)!;
export const ui = find('#ui'),
  points = find('#points'),
  canvas = find<HTMLCanvasElement>('#world');
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const say = (text: string) => {
  if (progress.voice) speak(text, screens.words().voice);
};
let timer = 0;
export const later = (ms: number, then: () => void) => {
  clearTimeout(timer);
  timer = window.setTimeout(then, ms);
};
export const notYet = () => clearTimeout(timer);
export const on = (selector: string, then: () => void) =>
  ui.querySelector(selector)?.addEventListener('click', () => {
    unlock();
    then();
  });
export function show(name: string, html: string) {
  ui.className = name;
  ui.innerHTML = html;
  screens.shrink(ui);
}
export const move = (el: HTMLElement, p: Point) => {
  el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
};
/** The hand that shows the way: from one place to another, round and round, or tapping on one place. */
export function hand(t: number, way: { from: Point; to?: Point; round?: boolean } | null) {
  const el = ui.querySelector<HTMLElement>('#hand');
  if (!el) return;
  el.hidden = !way;
  if (!way) return;
  const { from: a, to: b, round } = way;
  if (round && b) {
    const r = Math.hypot(b.x - a.x, b.y - a.y),
      turn = calm ? 0 : t * 3.4;
    move(el, { x: a.x + r * Math.sin(turn), y: a.y - r * Math.cos(turn) });
    el.style.opacity = '1';
    return;
  }
  const u = calm ? 0.5 : (t % 2.1) / 2.1;
  if (!b) {
    // two short taps
    move(el, { x: a.x, y: a.y + (calm ? 0 : 9 * Math.abs(Math.cos(u * 2 * Math.PI))) });
    el.style.opacity = '1';
    return;
  }
  const k = Math.min(1, Math.max(0, (u - 0.18) / 0.5)),
    s = k * k * (3 - 2 * k);
  move(el, { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s });
  el.style.opacity = u > 0.86 ? '0' : '1';
}
