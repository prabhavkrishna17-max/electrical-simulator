import './style.css';
import { atPowerOn, BOARD, currents, job, judge, ready, wrong, type Job, type Placed, type Result } from './circuit';
import { LANGS, progress, starsFor } from './progress';
import * as screens from './screens';
import { bad, hush, play, quiet, rest, run, sound, speak, unlock, wake } from './sound';
import { makeStage, type Stage } from './stage';

type Point = { x: number; y: number };
type State = 'lobby' | 'levels' | 'settings' | 'wire' | 'live' | 'switch' | 'end';
const find = <E extends HTMLElement>(s: string) => document.querySelector<E>(s)!;
const ui = find('#ui'),
  points = find('#points'),
  canvas = find<HTMLCanvasElement>('#world');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FINGER = 0.6; // a held plug sits this far above a finger, so the finger does not hide it

let stage: Stage;
let state: State = 'lobby',
  now: Job = job(0),
  placed: Placed = {};
/** `listed`: this level was opened from the list of levels, so Back returns there. `touched`: something on a repair board was changed. */
let listed = false,
  touched = false,
  slips = 0,
  fresh = false,
  warned = false,
  asking = false;
let held = '',
  drag: (Point & { id: string; moved: boolean }) | null = null,
  idle = 0,
  help = false,
  timer = 0;

const say = (text: string) => {
  if (progress.voice) speak(text, screens.words().voice);
};
const later = (ms: number, then: () => void) => {
  clearTimeout(timer);
  timer = window.setTimeout(then, ms);
};
const on = (selector: string, then: () => void) =>
  ui.querySelector(selector)?.addEventListener('click', () => {
    unlock();
    then();
  });
function show(name: string, html: string) {
  ui.className = name;
  ui.innerHTML = html;
  screens.shrink(ui);
}
const free = () => now.level.plugs.filter((p) => !now.fixed.includes(p.id));

// ---------- the back button of the phone goes one screen back, not out of the game ----------
// One extra step in the browser's history stands for "inside". Our own back button leaves it there:
// going back in history takes a slow phone so long that the player is already somewhere else.
type Step = { deep?: boolean } | null;
let deep = false;
try {
  deep = !!(history.state as Step)?.deep;
} catch {
  /* no history here */
}
function enter() {
  if (deep) return;
  try {
    history.pushState({ deep: true }, '');
    deep = true;
  } catch {
    /* no history here */
  }
}
addEventListener('popstate', (e) => {
  deep = !!(e.state as Step)?.deep;
  if (deep) return;
  if (state === 'lobby')
    history.back(); // on the first screen, back means out
  else lobby();
});

// ---------- first screen, levels, settings ----------
function lobby() {
  clearTimeout(timer);
  hush();
  quiet();
  state = 'lobby';
  asking = false;
  held = '';
  drag = null;
  points.innerHTML = '';
  document.documentElement.lang = progress.lang;
  sound.on = progress.sound;
  const lit = screens.lamps(),
    next = job(progress.done);
  stage.lobby(lit, fresh);
  fresh = false;
  stage.soon(next.level.id, next.order);
  show('lobby', screens.lobby(lit, progress.party));
  on('#play', () => {
    play('tap');
    progress.party = false;
    progress.save();
    begin(job(progress.done));
  });
  on('#map', () => {
    play('tap');
    levels();
  });
  on('#settings', () => {
    play('tap');
    settings();
  });
  on('#lang', () => {
    nextLanguage();
    lobby();
    say(screens.words().title);
  });
  on('#mute', () => {
    progress.sound = !progress.sound;
    progress.save();
    lobby();
    play('tap');
  });
}
function nextLanguage() {
  progress.lang = LANGS[(LANGS.indexOf(progress.lang) + 1) % LANGS.length];
  progress.save();
  play('tap');
}
function levels() {
  clearTimeout(timer);
  hush();
  quiet();
  enter();
  points.innerHTML = '';
  if (state !== 'lobby') {
    const lit = screens.lamps();
    stage.lobby(lit, false);
  }
  state = 'levels';
  show('sheet levels', screens.levels());
  // the night's own title first, then as far as needed to see the level
  const tile = ui.querySelector(`[data-level="${listed ? now.n : progress.done}"]`);
  tile?.closest('section')?.scrollIntoView();
  tile?.scrollIntoView({ block: 'nearest' });
  listed = false;
  on('#back', lobby);
  ui.querySelectorAll<HTMLElement>('[data-level]').forEach((tile) =>
    tile.addEventListener('click', () => {
      unlock();
      play('tap');
      begin(job(Number(tile.dataset.level)), true);
    }),
  );
}
function settings() {
  enter();
  state = 'settings';
  document.documentElement.lang = progress.lang;
  show('sheet settings', screens.settings(asking));
  const change = (then: () => void) => () => {
    then();
    progress.save();
    sound.on = progress.sound;
    settings();
    play('tap');
  };
  on('#back', lobby);
  on(
    '#sound',
    change(() => {
      progress.sound = !progress.sound;
    }),
  );
  on(
    '#voice',
    change(() => {
      progress.voice = !progress.voice;
      if (!progress.voice) hush();
    }),
  );
  on('#lang', () => {
    nextLanguage();
    settings();
    say(screens.words().language);
  });
  on(
    '#restart',
    change(() => {
      asking = true;
    }),
  );
  on(
    '#no',
    change(() => {
      asking = false;
    }),
  );
  on('#yes', () => {
    progress.restart();
    play('tap');
    lobby();
  });
}

// ---------- a job ----------
function begin(next: Job, fromList = false) {
  enter();
  clearTimeout(timer);
  quiet();
  now = next;
  listed = fromList;
  placed = { ...now.start };
  held = '';
  drag = null;
  idle = 0;
  slips = 0;
  touched = false;
  help = now.n < 2 && now.n === progress.done;
  stage.load(now.level, now.order);
  stage.settled(placed);
  state = 'wire';
  const after = job(now.n + 1);
  stage.soon(after.level.id, after.order);
  points.innerHTML = screens.targets(now);
  points.querySelectorAll<HTMLElement>('button').forEach((b) =>
    b.addEventListener('click', () => {
      if (state !== 'wire') return;
      unlock();
      if (b.dataset.p) take(b.dataset.p);
      else if (held) put(held, b.dataset.h!);
    }),
  );
  board();
  const w = screens.words();
  say(`${warned ? '' : `${w.safety} `}${w.places[now.level.id]}. ${screens.task(now, false)}`);
  warned = true;
}
/** Power is offered when every terminal has a wire. On a repair job something must have been changed first. */
const canPower = () => state === 'wire' && ready(now.level, placed) && (now.kind === 'wire' || touched);
function board() {
  show(`level ${state}`, screens.board(now, state, canPower()));
  on('#back', () => {
    if (listed) levels();
    else lobby();
  });
  on('#say', () => say(screens.task(now, state === 'switch')));
  on('#power', power);
  on('#press', press);
}
function take(id: string) {
  play('pick');
  held = id;
  touched = true;
  delete placed[id];
  stage.place(placed);
  stage.lift(id);
  idle = 0;
  if (ui.querySelector('#power')) board();
}
function put(id: string, hole: string) {
  for (const [other, h] of Object.entries(placed))
    if (h === hole) {
      if (now.fixed.includes(other)) {
        drop();
        return;
      }
      delete placed[other];
    }
  placed[id] = hole;
  held = '';
  drag = null;
  idle = 0;
  stage.hold('');
  stage.hover('');
  stage.place(placed);
  play('snap');
  board();
}
function drop() {
  held = '';
  drag = null;
  stage.hold('');
  stage.hover('');
  play('drop');
}
function power() {
  if (!canPower()) return;
  if (held) drop();
  const { level } = now;
  state = 'live';
  stage.power(true);
  stage.current(currents(level, placed, !level.switched));
  play('power');
  board();
  later(calm ? 100 : 620, () => {
    const early = level.switched ? atPowerOn(level, placed) : judge(level, placed);
    if (early) end(early);
    else {
      state = 'switch';
      board();
      say(screens.words().press);
    }
  });
}
function press() {
  if (state !== 'switch') return;
  play('switch');
  stage.press(true);
  stage.current(currents(now.level, placed, true));
  state = 'live';
  board();
  later(calm ? 50 : 160, () => end(judge(now.level, placed)));
}
function end(result: Result) {
  const { level } = now,
    w = screens.words();
  state = 'end';
  stage.outcome(result);
  hush();
  if (result === 'win') {
    const stars = starsFor(slips);
    progress.earn(now.n, stars);
    fresh = progress.finish(now.n);
    play('win');
    for (let i = 0; i < stars; i++) play('star', 0.55 + i * 0.22);
    later(300, () => run(level.id));
    say(`${w.title} ${w.learnt[level.id]}`);
    show('level won', screens.won(now, stars));
    on('#next', () => {
      play('tap');
      if (fresh && progress.party) lobby();
      else begin(job(now.n + 1), listed);
    });
    on('#map', () => {
      play('tap');
      listed = true;
      levels();
    });
  } else {
    const [title, why] = w.bad[result];
    slips++;
    bad(result);
    if (result === 'swap' || result === 'stuck') run(level.id);
    later(calm ? 0 : 500, () => say(`${title} ${why}`));
    show(`level lost ${result}`, screens.lost(title, why));
    on('#retry', retry);
  }
  ui.querySelector<HTMLElement>('.go')?.focus({ preventScroll: true });
}
/** The power goes off first. Then only the plugs that were wrong come out. */
function retry() {
  clearTimeout(timer);
  quiet();
  hush();
  play('tap');
  const out = wrong(now.level, placed);
  stage.calmDown();
  out.forEach((id) => delete placed[id]);
  stage.place(placed);
  state = 'wire';
  help = true;
  idle = 0;
  board();
}

// ---------- fingers ----------
function nearest<O>(all: O[], at: (o: O) => Point, p: Point, reach: number): O | undefined {
  return all
    .map((o) => ({ o, d: Math.hypot(at(o).x - p.x, at(o).y - p.y) }))
    .filter((q) => q.d < reach)
    .sort((a, b) => a.d - b.d)[0]?.o;
}
const holeAt = (p: Point, reach: number) => nearest(now.level.holes, (h) => ({ x: h.at[0], y: h.at[1] }), p, reach);
canvas.addEventListener('pointerdown', (e) => {
  if (state !== 'wire' || drag || !e.isPrimary) return;
  unlock();
  const p = stage.point(e.clientX, e.clientY),
    [bx, by] = BOARD.box.at;
  if (!held && Math.abs(p.x - bx) < BOARD.box.w / 2 && Math.abs(p.y - by) < BOARD.box.h / 2) {
    power();
    return;
  } // the real lever works too
  if (held) {
    const h = holeAt(p, 1);
    if (h) {
      put(held, h.id);
      return;
    }
    drop();
  }
  const plug = nearest(free(), (q) => stage.plugAt(q.id), p, 1.05);
  if (!plug) return;
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    /* the finger is gone already */
  }
  take(plug.id);
  drag = { id: plug.id, ...p, moved: false };
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || !e.isPrimary) return;
  const p = stage.point(e.clientX, e.clientY);
  if (Math.hypot(p.x - drag.x, p.y - drag.y) > 0.22) drag.moved = true;
  if (!drag.moved) return;
  const y = p.y + (e.pointerType === 'touch' ? FINGER : 0);
  stage.hold(drag.id, p.x, y);
  stage.hover(holeAt({ x: p.x, y }, 1.1)?.id ?? '');
});
canvas.addEventListener('pointerup', (e) => {
  if (!drag || !e.isPrimary) return;
  const { id, moved } = drag;
  drag = null;
  if (!moved) return; // a tap: the plug stays in hand, the next tap chooses the hole
  const p = stage.point(e.clientX, e.clientY),
    h = holeAt({ x: p.x, y: p.y + (e.pointerType === 'touch' ? FINGER : 0) }, 1.1);
  if (h) put(id, h.id);
  else drop();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault()); // a long press is only a slow finger
canvas.addEventListener('pointercancel', () => {
  if (drag) drop();
});

// ---------- every frame ----------
const move = (el: HTMLElement, p: Point) => {
  el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
};
/** The plug to move next, and where to: a loose one first, then one that sits in a wrong terminal. */
function advice() {
  const rest = free().filter((p) => p.goal),
    at = (id: string) => now.level.holes.find((h) => h.id === placed[id]);
  const right = (id: string, goal?: string) => at(id)?.node === goal,
    taken = rest.filter((p) => right(p.id, p.goal)).map((p) => placed[p.id]);
  const plug = rest.find((p) => !placed[p.id]) ?? rest.find((p) => !right(p.id, p.goal));
  if (!plug) return null;
  const goal = now.level.holes.find((h) => h.node === plug.goal && !taken.includes(h.id));
  return goal ? { plug, goal } : null;
}
function overlay(t: number) {
  points.querySelectorAll<HTMLElement>('button').forEach((b) => {
    const h = b.dataset.h && now.level.holes.find((x) => x.id === b.dataset.h),
      a = h ? { x: h.at[0], y: h.at[1] } : stage.plugAt(b.dataset.p!);
    move(b, stage.screen(a.x, a.y));
  });
  const button = ui.querySelector<HTMLElement>('#press');
  if (button) move(button, stage.screen(...BOARD.switch.at, 0.6));
  const hand = ui.querySelector<HTMLElement>('#hand');
  if (!hand) return;
  const show = state === 'wire' && !drag && !held && (help || idle > (now.kind === 'repair' ? 14 : 7)) && idle > 0.9,
    tip = show ? advice() : null;
  hand.hidden = !tip;
  if (!tip) return;
  const u = calm ? 0.5 : (t % 2.1) / 2.1,
    k = Math.min(1, Math.max(0, (u - 0.18) / 0.5)),
    s = k * k * (3 - 2 * k),
    from = stage.plugAt(tip.plug.id),
    a = stage.screen(from.x, from.y),
    b = stage.screen(tip.goal.at[0], tip.goal.at[1]);
  move(hand, { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s });
  hand.style.opacity = u > 0.86 ? '0' : '1';
}
let was = 0,
  frame = 0;
function loop(ms: number) {
  const t = ms / 1000,
    dt = Math.min(0.05, Math.max(0, t - was));
  was = t;
  idle += dt;
  stage.tick(t, dt);
  overlay(t);
  frame = requestAnimationFrame(loop);
}
const fit = () => {
  stage.resize(innerWidth, innerHeight);
  screens.shrink(ui);
};

try {
  stage = makeStage(canvas, calm);
  lobby();
  fit();
  addEventListener('resize', fit);
  frame = requestAnimationFrame(loop);
  void document.fonts.ready.then(() => screens.shrink(ui));
  // In the background: no sound, no drawing.
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(frame);
    if (document.hidden) {
      hush();
      rest();
      if (drag) drop();
    } else {
      wake();
      stage.wake();
      frame = requestAnimationFrame(loop);
    }
  });
} catch (e) {
  console.error(e);
  show('lobby', screens.sorry());
}
find('#start')?.remove();
