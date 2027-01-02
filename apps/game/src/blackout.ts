import { P } from '../../../packages/circuit/parameters';
import * as hud from './hud';
import { HOUSES, long, Night, POLES, RULES, SECOND, SOURCE, WAYS, wayOf, type Event, type Gift, type Story } from './night';
import { progress, rankOf } from './progress';
import { words } from './screens';
import { calm, find, hand, later, move, notYet, on, points, say, show, ui } from './shell';
import { keep, music, play, street } from './sound';
import type { Stage } from './stage';
import { along, doorAt, headAt, type Town } from './town';
import type { Point } from './toy';

/**
 * POWER CUT!: one night after the other until three houses have given up.
 * The rules are in night.ts and the pictures in town.ts; here the finger, the sounds and the words come together.
 */
type Phase = 'away' | 'show' | 'bang' | 'night' | 'dawn' | 'over';
let stage: Stage,
  town: Town,
  phase: Phase = 'away',
  g: Night,
  leave = () => {};
/** The line that is being drawn: the poles in order. */
let path: number[] = [],
  finger: (Point & { id: number; x0: number; y0: number; t: number; moved: boolean }) | null = null,
  clock = 0,
  slow = 0,
  shownScore = 0,
  party = 1,
  praised = false,
  record = false,
  before = 0,
  tips = new Set<string>(),
  tipAt = 0,
  picked = -1,
  offers: Gift[] = [];
const el = (s: string) => ui.querySelector<HTMLElement>(s);
const FIRE: [number, number, number][] = [
  [1, 0.35, 0.1],
  [1, 0.8, 0.15],
  [0.25, 1, 0.45],
  [0.3, 0.6, 1],
  [1, 0.3, 0.75],
];
const any = <X>(a: X[]) => a[Math.floor(Math.random() * a.length)];

// ---------- the first screen: the street on a good evening ----------
/** A tree of wires that reaches everybody, only to look at. */
const TREE = [0, 1, 2, 3, 6, 7, 11, 13, 15, 16, 18, 20, 23, 25, 27];
export function welcome(s: Stage) {
  stage = s;
  town = s.town;
  phase = 'show';
  points.innerHTML = '';
  town.clear();
  town.rain = town.sun = 0;
  POLES.forEach((_, i) => {
    town.wait(i, null);
    town.mark(i, 0, false);
    town.light(String(i), i === SECOND ? 0 : 1);
  });
  town.light('10w', 1);
  town.settle();
  void stage.street();
}
/** Leave the street, wherever the game is. What was lit counts. */
export function quit() {
  if (phase === 'night' || phase === 'bang' || phase === 'dawn') count();
  phase = 'away';
  finger = null;
  path = [];
  town?.loose(null);
  keep('heat', 0);
  music(-1);
}
function count() {
  before = progress.night.lights;
  return progress.played(Math.round(g.score), g.n + 1, g.lights);
}

// ---------- a new game ----------
export function begin(s: Stage, out: () => void) {
  stage = s;
  town = s.town;
  leave = out;
  g = new Night(Math.floor(Math.random() * 2 ** 31));
  g.still = !progress.night.plays;
  shownScore = 0;
  record = false;
  town.rain = town.sun = 0;
  void stage.street();
  bang();
}
/** All lamps go out at once. */
function bang() {
  notYet();
  phase = 'bang';
  clock = 0;
  path = [];
  finger = null;
  party = 1;
  praised = false;
  g.events.length = 0;
  points.innerHTML = hud.places();
  points.querySelectorAll<HTMLElement>('.spot button').forEach((b, i) => b.addEventListener('click', () => step(i)));
  show('town', hud.street(g));
  on('#back', () => {
    play('tap');
    leave();
  });
  town.clear();
  POLES.forEach((_, i) => town.light(String(i), i === SOURCE || (i === SECOND && g.has('second')) ? 0.9 : 0));
  town.light('10w', 0);
  town.flash({ x: 0, y: 0.1 }, 0.9, [0.8, 0.88, 1]);
  town.shake(1);
  play('boom');
  play('dead', 0.1);
  street.groan(1);
  const w = words().night;
  slam(w.cut, `${w.night} ${g.n + 1}`, 1500);
  say(w.cut);
  let tries = 0;
  const begins = () => {
    // on a slow phone the first picture may still be on its way, and nobody should lose a second in the dark
    if (!town.ready && ++tries < 100) return later(100, begins);
    phase = 'night';
    for (const i of HOUSES) if (g.houses[i].awake) play('pick');
    if (g.still) tip('swipe');
    music(0);
  };
  later(calm ? 500 : 950, begins);
}
function slam(text: string, small = '', ms = 1100, kind = '') {
  const box = el('#shout');
  if (!box) return;
  box.innerHTML = `<h1 class="slam ${kind}" style="--for:${ms}ms">${text}${small ? `<small>${small}</small>` : ''}</h1>`;
  // long words get smaller, so that they fit
  const h = box.firstElementChild as HTMLElement,
    room = innerWidth * 0.86;
  if (h.scrollWidth > room) h.style.fontSize = `${(parseFloat(getComputedStyle(h).fontSize) * room) / h.scrollWidth}px`;
}
/** A line at the top, spoken. */
let newsFor = 0;
function news(text: string, seconds: number, aloud = true) {
  const box = el('#news');
  if (!box) return;
  box.textContent = text;
  box.hidden = false;
  newsFor = seconds;
  if (aloud) say(text);
}
/** Help that comes once in a game, and only to people who are new here. */
function tip(name: 'swipe' | 'more' | 'hot' | 'take' | 'breaker') {
  if (tips.has(name) || (name !== 'breaker' && progress.night.plays > 2)) return;
  tips.add(name);
  tipAt = clock;
  news(words().night.tips[name], name === 'swipe' ? 99 : 4);
}
/** A number or a word that rises from a place on the street. */
function rise(at: Point, text: string, kind = '') {
  const s = document.createElement('span');
  s.className = `plus ${kind}`;
  s.innerHTML = `<b>${text}</b>`;
  // not half outside of a narrow phone
  const { x, y } = town.screen(at);
  move(s, { x: Math.max(34, Math.min(innerWidth - 34, x)), y });
  s.firstElementChild!.addEventListener('animationend', () => s.remove());
  points.append(s);
}

// ---------- the finger ----------
const reach = () => Math.max(36, Math.min(64, innerHeight * 0.062));
/** How far a point of the screen is from a house: its pole, from top to foot, or its door. */
function away(p: Point, pole: number) {
  const a = town.screen(headAt(pole)),
    d = town.screen(doorAt(pole)),
    b = { x: a.x, y: a.y + (d.y - a.y) * 0.9 };
  const k = Math.max(0, Math.min(1, (p.y - a.y) / Math.max(1, b.y - a.y)));
  return Math.min(Math.hypot(p.x - a.x, p.y - a.y - (b.y - a.y) * k), Math.hypot(p.x - d.x, p.y - d.y) * 1.1);
}
function poleAt(p: Point, r = reach()) {
  let best = -1,
    far = r;
  POLES.forEach((_, i) => {
    const d = away(p, i);
    if (d < far) {
      far = d;
      best = i;
    }
  });
  return best;
}
/** The shortest way over other poles, for a finger that was too fast. */
function shortcut(a: number, b: number): number[] {
  const far = new Map([[a, 0]]),
    prev = new Map<number, number>(),
    open = new Set([a]);
  while (open.size) {
    const p = [...open].reduce((x, y) => (far.get(x)! <= far.get(y)! ? x : y));
    open.delete(p);
    if (p === b) break;
    WAYS.forEach(([x, y], w) => {
      const q = x === p ? y : y === p ? x : -1;
      if (q < 0) return;
      const d = far.get(p)! + long(w);
      if (d < (far.get(q) ?? 1e9)) {
        far.set(q, d);
        prev.set(q, p);
        open.add(q);
      }
    });
  }
  const way = [b];
  while (way[0] !== a && way.length < 9) way.unshift(prev.get(way[0])!);
  return way.slice(1);
}
/** Wires of the line in the hand that are not there yet. */
const fresh = () => {
  const ways = new Set<number>();
  for (let i = 1; i < path.length; i++) {
    const w = wayOf(path[i - 1], path[i]);
    if (!g.wire(w)) ways.add(w);
  }
  return ways;
};
function extend(to: number) {
  const last = path[path.length - 1];
  if (to === last) return;
  if (to === path[path.length - 2]) {
    path.pop();
    street.tick(path.length);
    return;
  }
  for (const next of wayOf(last, to) >= 0 ? [to] : shortcut(last, to)) {
    const way = wayOf(path[path.length - 1], next);
    if (!g.wire(way) && !fresh().has(way) && fresh().size >= g.left) {
      const coil = el('#coil');
      if (coil && !coil.classList.contains('none')) {
        coil.classList.add('none');
        play('wrong');
        tip('take');
        setTimeout(() => coil.classList.remove('none'), 500);
      }
      return;
    }
    path.push(next);
    street.tick(path.length);
  }
}
export function down(e: PointerEvent) {
  if (phase !== 'night' || finger || !e.isPrimary) return;
  const p = { x: e.clientX, y: e.clientY },
    pole = poleAt(p, reach() * 1.35);
  finger = { ...p, id: e.pointerId, x0: p.x, y0: p.y, t: clock, moved: false };
  path = pole < 0 ? [] : [pole];
  if (pole >= 0) street.tick(0);
}
export function moved(e: PointerEvent) {
  if (!finger || e.pointerId !== finger.id || phase !== 'night') return;
  // a fast finger jumps: look at the points between, too
  const all = e.getCoalescedEvents?.() ?? [];
  for (const q of all.length ? all : [e]) {
    const dx = q.clientX - finger.x,
      dy = q.clientY - finger.y,
      n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 24)),
      x = finger.x,
      y = finger.y;
    for (let i = 1; i <= n; i++) {
      finger.x = x + (dx * i) / n;
      finger.y = y + (dy * i) / n;
      if (Math.hypot(finger.x - finger.x0, finger.y - finger.y0) > 14) finger.moved = true;
      if (!finger.moved) continue;
      const pole = poleAt(finger);
      if (pole < 0) continue;
      if (path.length) extend(pole);
      else {
        path = [pole];
        street.tick(0);
      }
    }
  }
}
export function up(e: PointerEvent, gone: boolean) {
  if (!finger || e.pointerId !== finger.id) return;
  const f = finger;
  finger = null;
  if (phase === 'night' && !gone) {
    if (path.length > 1) lay(path);
    else if (!f.moved) touch(f);
  }
  path = [];
}
function lay(line: number[]) {
  if (!g.lay(line)) return;
  play('snap');
  if (tipAt === 0 || tips.has('swipe')) {
    const box = el('#news');
    if (box && newsFor > 50) box.hidden = true;
  }
}
/** A short touch on a wire takes it back, or switches its breaker on again. */
function touch(p: Point) {
  let best = -1,
    far = 30;
  for (const w of g.wires)
    for (let i = 2; i <= 8; i++) {
      const s = town.screen(along(w.way, i / 10)),
        d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < far) {
        far = d;
        best = w.way;
      }
    }
  if (best >= 0) take(best);
}
function take(way: number) {
  const off = g.wire(way)?.off;
  if (!g.tap(way)) return;
  play('switch');
  if (!off) rise(along(way, 0.5), '+1', 'back');
}
/** Keyboards and screen readers go from pole to pole. */
function step(pole: number) {
  if (phase !== 'night') return;
  if (picked >= 0 && picked !== pole) {
    path = [picked];
    extend(pole);
    if (path.length > 1) lay(path);
    path = [];
  }
  picked = pole;
  street.tick(0);
}

// ---------- what happens on the street ----------
function happened(e: Event) {
  const w = words().night;
  if (e.type === 'lit') {
    const at = doorAt(e.pole);
    street.lit(e.chain - 1, e.chain > 2 ? e.chain : 0);
    rise({ x: at.x, y: at.y + 0.06 }, `+${e.points}`, e.chain > 3 ? 'great' : '');
  } else if (e.type === 'dark') play('dead');
  else if (e.type === 'wake') play('pop');
  else if (e.type === 'heart') {
    play('spark');
    play('dead');
    street.groan(0.8);
    town.shake(0.7);
    town.flash(doorAt(e.pole), 0.35, [1, 0.1, 0.05]);
    ui.querySelectorAll('.hearts i').forEach((i, n) => i.classList.toggle('out', n >= g.hearts));
    find('#app').classList.remove('hurt');
    void find('#app').offsetWidth;
    find('#app').classList.add('hurt');
  } else if (e.type === 'burn') {
    const at = along(e.way, 0.5);
    town.snap(e.way);
    for (let i = 1; i < 6; i++) town.sparks(along(e.way, i / 6), 14, 0.45);
    town.smoke(at, 8);
    town.flash(at, 0.8);
    town.shake(0.8);
    play('boom');
    play('burn');
    if (e.houses) street.groan(0.5);
    slam(w.burnt, `${hud.number(e.watts)} W`, 1100, 'bad');
  } else if (e.type === 'storm') {
    const at = along(e.way, 0.5);
    town.snap(e.way);
    town.flash({ x: at.x, y: 1 }, 1, [0.75, 0.85, 1]);
    town.sparks(at, 30, 0.5);
    town.shake(0.6);
    street.thunder();
    if (e.houses) street.groan(0.4);
  } else if (e.type === 'trip') {
    play('trip');
    if (e.houses) street.groan(0.3);
    tip('breaker');
  } else if (e.type === 'hot') {
    play('weak');
    if (!tips.has('hot') && progress.night.plays < 3) slow = 1.6;
    tip('hot');
  } else if (e.type === 'saved') {
    rise(along(e.way, 0.5), `${w.saved} +${RULES.points.saved}`, 'great');
    play('find');
  } else if (e.type === 'on') {
    play('pop');
    const box = points.querySelector(`[data-pole="${e.pole}"] .things`);
    box?.insertAdjacentHTML('beforeend', hud.device(e.what));
  } else if (e.type === 'twist') {
    news(w.twists[e.twist][e.part === 1 && e.twist === 'cricket' ? 1 : 0], 3.6, !(e.part && e.twist !== 'cricket'));
    if (e.twist === 'rain') town.rain = 1;
    if (e.twist === 'cricket') street.cheer(0.9);
    if (e.twist === 'wedding') street.gift();
  } else if (e.type === 'full') {
    street.cheer(0.6);
    if (!praised) {
      praised = true;
      slam(w.all, '', 1000, 'good');
      fire(3);
    }
  } else if (e.type === 'dawn') morning();
  else if (e.type === 'over') end();
}
function fire(n: number) {
  for (let i = 0; i < n; i++)
    setTimeout(
      () => {
        if (phase !== 'night' && phase !== 'dawn') return;
        town.burst({ x: (Math.random() - 0.5) * 0.7, y: 0.25 + Math.random() * 0.6 }, any(FIRE));
      },
      i * 260 + 380,
    );
  for (let i = 0; i < n; i++) street.rocket(i * 0.26);
}
function morning() {
  phase = 'dawn';
  finger = null;
  path = [];
  town.loose(null);
  town.sun = 1;
  town.rain = 0;
  keep('heat', 0);
  music(-1);
  street.rise();
  street.cheer(0.8);
  offers = g.offers();
  later(calm ? 300 : 1000, () => {
    const w = words().night;
    points.innerHTML = '';
    show('town morning', hud.gifts(g, offers));
    say(`${w.morning} ${w.choose}. ${offers.map((x) => w.gifts[x][0]).join('. ')}.`);
    ui.querySelectorAll<HTMLElement>('[data-gift]').forEach((b) =>
      b.addEventListener('click', () => {
        if (phase !== 'dawn' || b.classList.contains('mine')) return;
        ui.querySelectorAll('[data-gift]').forEach((x) => x.classList.add(x === b ? 'mine' : 'other'));
        street.gift();
        const gift = b.dataset.gift as Gift;
        say(`${w.gifts[gift][0]}. ${w.gifts[gift][1]}`);
        later(calm ? 400 : 900, () => evening(gift));
      }),
    );
  });
}
/** The sun goes down, all lamps burn for a moment, and then it happens again. */
function evening(gift: Gift) {
  g.next(gift);
  phase = 'bang';
  show('town', '');
  town.clear();
  town.sun = 0;
  POLES.forEach((_, i) => {
    town.wait(i, null);
    town.light(String(i), i === SECOND && !g.has('second') ? 0 : 1);
  });
  later(calm ? 300 : 1000, bang);
}
function end() {
  phase = 'over';
  finger = null;
  path = [];
  town.loose(null);
  keep('heat', 0);
  music(-1);
  play('dead');
  street.groan(1);
  POLES.forEach((_, i) => i !== SOURCE && town.light(String(i), 0));
  town.light('10w', 0);
  town.rain = 0;
  const best = count();
  later(calm ? 300 : 1100, () => {
    const w = words().night,
      why = reason(g.story);
    points.innerHTML = '';
    POLES.forEach((_, i) => town.wait(i, null));
    show(`town over ${best ? 'best' : ''}`, hud.over(g, why, best, before));
    if (best) {
      street.rise();
      street.cheer(1);
    } else if (rankOf(progress.night.lights) > rankOf(before)) street.rise();
    say(`${best ? w.best : w.out} ${why}`);
    on('#again', () => {
      play('tap');
      begin(stage, leave);
    });
    on('#home', () => {
      play('tap');
      leave();
    });
    el('#again')?.focus({ preventScroll: true });
  });
}
const reason = (s: Story | null) => {
  const w = words().night.why;
  return w[s?.why ?? 'slow'].replace('{w}', hud.number(s?.watts ?? 0)).replace('{h}', String(s?.houses ?? 1));
};

// ---------- every frame ----------
/** How bright the lamps are: an old lamp loses light much faster than the voltage falls. */
const glow = (share: number) => Math.min(1, share) ** 3.4;
export function tick(t: number, dt: number) {
  if (phase === 'away') return;
  clock += dt;
  if (phase === 'show') return display(t, dt);
  if (phase === 'night') run(t, dt);
  if (phase === 'night' || phase === 'bang') draw(t, dt);
  else {
    // the lines of the last night fade away
    for (const w of g.wires)
      town.line(
        w.way,
        phase === 'dawn' ? { live: 0.3, heat: 0, amps: w.amps * w.dir, plan: 0 } : { live: 0, heat: 0, amps: 0, plan: 0 },
        dt,
      );
    POLES.forEach((_, i) => {
      town.wait(i, null);
      town.mark(i, 0, false);
    });
  }
}
function display(_: number, dt: number) {
  for (const w of TREE) town.line(w, { live: 1, heat: 0.3, amps: 2.5, plan: 0 }, dt);
  POLES.forEach((_, i) => {
    town.wait(i, null);
    town.mark(i, 0, false);
  });
  town.sun = 0;
}
let beatAt = 0;
function run(t: number, dt: number) {
  // the last candle is nearly gone: time runs slower, and the heart is heard
  const close =
    g.hearts === 1 && HOUSES.some((i) => g.houses[i].awake && !g.houses[i].gone && !g.houses[i].lit && g.houses[i].wait > 0.8);
  slow = Math.max(0, slow - dt);
  if (close && t > beatAt) {
    beatAt = t + 0.5;
    play('drop');
  }
  g.step(dt * (slow > 0 ? 0.3 : close && !calm ? 0.65 : 1));
  for (const e of g.events.splice(0)) happened(e);
  if ((phase as Phase) !== 'night') return;
  const people = HOUSES.filter((i) => g.houses[i].awake && !g.houses[i].gone),
    lit = people.filter((i) => g.houses[i].lit).length;
  if (g.party > party) {
    fire(g.party);
    street.cheer(0.4 + g.party * 0.12);
  }
  party = g.party;
  music(lit ? (lit === people.length ? party : 1) : 0);
  // help for beginners
  if (clock - tipAt > 4.5 && !g.still && lit < people.length && !finger) {
    if (g.left) tip('more');
    else tip('take');
  }
  const heat = Math.max(0, ...g.wires.map((w) => w.heat));
  keep('heat', heat > 0.85 ? Math.min(1, (heat - 0.8) * 1.6) : 0);
  if (newsFor > 0 && (newsFor -= dt) <= 0) {
    const box = el('#news');
    if (box) box.hidden = true;
  }
}
function draw(t: number, dt: number) {
  const mine = fresh(),
    last = path[path.length - 1];
  WAYS.forEach((_, i) => {
    const w = g.wire(i);
    if (w)
      town.line(
        i,
        {
          live: w.wait || w.off || w.amps < 0.05 ? 0 : 1,
          heat: w.heat,
          amps: w.amps * w.dir,
          plan: w.wait ? 0.35 : w.off ? 0.15 : 0,
        },
        dt,
      );
    else if (mine.has(i)) town.line(i, { live: 0, heat: 0, amps: 0, plan: 0.9 }, dt);
    else town.line(i, null, dt);
    if (w && w.heat > 1 && Math.random() < dt * 9 * w.heat) town.smoke(along(i, 0.2 + Math.random() * 0.6));
  });
  if (finger && path.length) town.loose(headAt(last), town.spot(finger.x, finger.y));
  else town.loose(null);
  POLES.forEach((p, i) => {
    const h = g.houses[i],
      dark = h.awake && !h.gone && !h.lit;
    if (p.kind === 'source' || p.kind === 'second') town.light(String(i), p.kind === 'source' || g.has('second') ? 0.9 : 0);
    else {
      town.light(String(i), h.lit ? glow(h.share) * (1 + h.on.length * 0.08) : 0);
      if (i === 10) town.light('10w', h.lit && h.wedding ? glow(h.share) : 0);
    }
    town.wait(i, dark && phase === 'night' ? 1 - h.wait : null);
    // where the line can go next, or where it can begin
    const next = path.length ? wayOf(last, i) >= 0 && !path.includes(i) : false,
      start = !path.length && i === SOURCE && g.still;
    town.mark(i, path.includes(i) ? 1 : next ? 0.5 : start ? 1 : 0, path.includes(i) || start);
  });
  // over the picture
  points.querySelectorAll<HTMLElement>('.spot').forEach((s, i) => {
    const d = town.screen(doorAt(i)),
      h = town.screen(headAt(i));
    move(s, { x: d.x, y: d.y - 6 });
    // the machines of a house at the edge stay on the screen
    const half = 20 * s.querySelectorAll('.on').length + 4;
    s.style.setProperty('--in', `${Math.max(half - d.x, Math.min(0, innerWidth - half - d.x)).toFixed(0)}px`);
    s.style.setProperty('--up', `${(h.y - d.y).toFixed(0)}px`);
    const q = g.houses[i],
      is = !q.awake ? 'asleep' : q.gone ? 'gone' : q.lit ? 'lit' : 'dark';
    if (s.dataset.is !== is) s.dataset.is = is;
    s.querySelectorAll<HTMLElement>('.on').forEach((x) => {
      if (!g.houses[i].on.some((q) => q.what === x.dataset.on)) x.remove();
    });
  });
  const hot = g.wires.filter((w) => w.amps > 0.05 && w.heat > 0.6).sort((a, b) => b.heat - a.heat);
  points.querySelectorAll<HTMLElement>('.load').forEach((s, i) => {
    const w = hot[i];
    s.hidden = !w;
    if (!w) return;
    move(s, town.screen(along(w.way, 0.5)));
    s.textContent = `${hud.number(Math.round((w.amps * P.supplyVoltage) / 10) * 10)} W`;
    s.className = `load ${w.heat > 1 ? 'red' : ''}`;
  });
  const g_ = points.querySelectorAll<HTMLElement>('.reset'),
    off = g.wires.filter((w) => w.off);
  if (g_.length !== off.length) {
    g_.forEach((x) => x.remove());
    for (const w of off) {
      const b = document.createElement('button');
      b.className = 'reset';
      b.setAttribute('aria-label', words().switch);
      b.innerHTML = hud.thing('breaker');
      b.addEventListener('click', () => take(w.way));
      points.append(b);
      move(b, town.screen(along(w.way, 0.5)));
    }
  }
  // the numbers
  shownScore = calm ? g.score : Math.min(g.score, shownScore + Math.max(1, (g.score - shownScore) * 9) * dt + dt * 60);
  const put = (s: string, text: string) => {
    const e = el(s);
    if (e && e.textContent !== text) e.textContent = text;
  };
  put('#score', hud.number(shownScore));
  put('#times', g.party > 1 ? `×${g.party}` : '');
  put('#left', String(g.left - mine.size));
  el('#coil')?.setAttribute('aria-label', `${g.left}`);
  const sky = el('#sky');
  if (sky) sky.style.width = `${Math.min(100, (g.time / g.plan.length) * 100).toFixed(1)}%`;
  if (!record && progress.night.best > 0 && g.score > progress.night.best) {
    record = true;
    slam(words().night.best, '', 1100, 'good');
    street.rise();
  }
  guide(t);
}
/** The very first line: the hand shows it, and nobody is in a hurry. */
const FIRST = [0, 4, 3, 6];
function guide(t: number) {
  if (!g.still || phase !== 'night' || finger) return hand(t, null);
  const u = calm ? 0.5 : Math.min(1, Math.max(0, (((t - 0.2) % 2.9) - 0.35) / 1.9)),
    k = Math.min(FIRST.length - 1.0001, u * (FIRST.length - 1)),
    i = Math.floor(k),
    a = town.screen(headAt(FIRST[i])),
    b = town.screen(headAt(FIRST[i + 1])),
    p = { x: a.x + (b.x - a.x) * (k - i), y: a.y + (b.y - a.y) * (k - i) };
  hand(0, { from: p, to: p });
  for (let n = 0; n < i; n++) town.line(wayOf(FIRST[n], FIRST[n + 1]), { live: 0, heat: 0, amps: 0, plan: 0.6 }, 0);
  town.loose(headAt(FIRST[i]), town.spot(p.x, p.y));
}
export const playing = () => phase !== 'away' && phase !== 'show';
