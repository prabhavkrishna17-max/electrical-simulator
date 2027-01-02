import './style.css';
import { nearest as rightOne, play as watch, ready, wrong, type Moment } from './circuit';
import * as blackout from './blackout';
import * as experiment from './experiment';
import { GUESSABLE, guesses, SETS, type Guess } from './guess';
import { KEY, pressAt } from './gear';
import { call, job, placeNumbers, type Job } from './jobs';
import { roomOf, type Lab } from './labs';
import { BOARD, LEVELS, type Placed, type Place, type Result } from './levels';
import { ALL, chapterOf, PATH, placesBefore, split } from './path';
import type { Shot } from './photo';
import { lamps, LANGS, progress, starsFor } from './progress';
import * as screens from './screens';
import type { Target } from './screens';
import { calm, canvas, find, hand, later, move, notYet, on, points, say, show, ui } from './shell';
import { bad, hush, play, quiet, rest, run, sound, unlock, wake } from './sound';
import { makeStage, type Stage } from './stage';
import type { Point } from './toy';

type State = 'night' | 'lobby' | 'levels' | 'settings' | 'lab' | 'guess' | 'wire' | 'live' | 'switch' | 'end';
const FINGER = 0.6; // a held plug sits this far above a finger, so the finger does not hide it

let stage: Stage;
let state: State = 'lobby',
  target: Target | 'bench' = { step: ALL[0] },
  now: Job = job(0),
  placed: Placed = {};
/** `from`: where Back leads to, and whether one repair follows the other. `touched`: something on a repair board was changed. */
let from: 'path' | 'list' | 'calls' = 'path',
  touched = false,
  slips = 0,
  /** The idea that was finished just now. */ fresh = -1,
  warned = false,
  asking = false;
/** Guessing: three boards, which one it is, what the player chose, and how many were right. */
let quiz: { all: Guess[]; at: number; chosen: string; right: number } | null = null;
/** What the circuit does with this wiring, and how far we have seen it. */
let film: Moment[] = [],
  at = 0;
let held = '',
  drag: (Point & { id: string; moved: boolean }) | null = null,
  idle = 0,
  help = false;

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
  notYet();
  hush();
  quiet();
  experiment.leave();
  blackout.quit();
  quiz = null;
  state = 'lobby';
  asking = false;
  held = '';
  drag = null;
  points.innerHTML = '';
  document.documentElement.lang = progress.lang;
  sound.on = progress.sound;
  const lit = lamps(),
    next = screens.upNext(),
    // after the game was closed in the middle of a party, it was for the idea before the next one
    last = PATH.map((c) => c.steps.every((s) => progress.finished(s))).lastIndexOf(true);
  // the party for a finished idea has its own picture; on every other evening one sees the street
  const party = progress.party;
  if (party) {
    stage.lobby(lit, fresh >= 0);
    stage.soon(...scene(next));
  } else blackout.welcome(stage);
  show('lobby', screens.lobby(lit, party ? (fresh >= 0 ? fresh : last) : -1));
  fresh = -1;
  on('#play', () => {
    play('tap');
    if (!party) return night();
    progress.party = false;
    progress.save();
    go(next);
  });
  on('#map', () => {
    play('tap');
    levels();
  });
  on('#bench', () => {
    play('tap');
    go('bench');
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
/** The big button: POWER CUT! */
function night() {
  enter();
  notYet();
  state = 'night';
  blackout.begin(stage, lobby);
}
/** The picture a target needs, to fetch it early. */
function scene(t: Target): [Shot, number] {
  const j = jobOf(t);
  return j ? [j.level.id, j.order] : 'step' in t ? [roomOf(split(t.step).id as Lab), 0] : ['bulb', 0];
}
/** The board of a target, if it has one; for guessing it is the first of three. */
function jobOf(t: Target): Job | null {
  if ('call' in t) return call(t.call, placeNumbers(progress.places));
  if ('round' in t) return quizOf(t)[0].job;
  const { kind, id } = split(t.step);
  if (kind === 'wire') return job(LEVELS.findIndex((l) => l.id === (id as Place)));
  if (kind === 'repair') return call(Number(id), placeNumbers(placesBefore(t.step)));
  return kind === 'guess' ? quizOf(t)[0].job : null;
}
const quizOf = (t: Target) =>
  'round' in t
    ? guesses(SETS.length + t.round, GUESSABLE)
    : guesses(Number(split((t as { step: 'guess.0' }).step).id), SETS[Number(split((t as { step: 'guess.0' }).step).id)]);
/** What follows on this one: the next step of the path, or the next call for somebody who came for the calls. */
function following(): Target {
  if (target === 'bench') return screens.upNext();
  if ('step' in target) {
    const s = ALL[ALL.indexOf(target.step) + 1];
    return s && progress.open(s) ? { step: s } : screens.upNext();
  }
  return from === 'calls' ? { call: progress.calls } : screens.upNext();
}
/** Three stars for a clean job. True if a lamp of the first screen has to be lit now. */
function reward(stars: number) {
  if (target === 'bench') return;
  if ('call' in target) progress.repaired(target.call, stars);
  else if ('round' in target) progress.guessed(target.round, stars);
  else if (progress.finish(target.step, stars)) fresh = chapterOf(target.step);
  play('win');
  for (let i = 0; i < stars; i++) play('star', 0.55 + i * 0.22);
}
function onward(then: Target) {
  on('#next', () => {
    play('tap');
    if (fresh >= 0) lobby();
    else go(then, from);
  });
  on('#map', () => {
    play('tap');
    from = 'list';
    levels();
  });
}
function nextLanguage() {
  progress.lang = LANGS[(LANGS.indexOf(progress.lang) + 1) % LANGS.length];
  progress.save();
  play('tap');
}
function levels() {
  notYet();
  hush();
  quiet();
  experiment.leave();
  blackout.quit();
  quiz = null;
  enter();
  points.innerHTML = '';
  stage.lobby(lamps(), false);
  stage.soon(...scene(screens.upNext()));
  state = 'levels';
  show('sheet levels', screens.levels());
  // the title of its part first, then as far as needed to see the level
  const here = from === 'list' && target !== 'bench' && 'step' in target ? target.step : (progress.next ?? ALL[ALL.length - 1]),
    tile = ui.querySelector(`[data-step="${here}"]`);
  tile?.closest('section')?.scrollIntoView();
  tile?.scrollIntoView({ block: 'nearest' });
  from = 'path';
  on('#back', lobby);
  on('#learn', () => {
    play('tap');
    go(screens.upNext(), 'list');
  });
  on('#calls', () => {
    play('tap');
    go({ call: progress.calls }, 'calls');
  });
  ui.querySelectorAll<HTMLElement>('[data-step]').forEach((tile) =>
    tile.addEventListener('click', () => {
      unlock();
      play('tap');
      go({ step: tile.dataset.step as (typeof ALL)[number] }, 'list');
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

// ---------- what to play ----------
const back = () => {
  play('tap');
  if (from === 'path') lobby();
  else levels();
};
const label = () => (target === 'bench' ? '' : screens.numbered(target));
/** The warning comes once, before anything else is said. */
function announce(text: string) {
  say(`${warned ? '' : `${screens.words().safety} `}${text}`);
  warned = true;
}
function go(next: Target | 'bench', way: typeof from = 'path') {
  enter();
  notYet();
  quiet();
  experiment.leave();
  blackout.quit();
  target = next;
  from = way;
  held = '';
  drag = null;
  quiz = null;
  running = false;
  idle = slips = 0;
  if (next === 'bench') return tryOut(null);
  const kind = 'step' in next ? split(next.step).kind : 'call' in next ? 'repair' : 'guess';
  if (kind === 'lab') return tryOut(split((next as { step: 'lab.glow' }).step).id as Lab);
  if (kind === 'guess') {
    quiz = { all: quizOf(next), at: 0, chosen: '', right: 0 };
    return ask();
  }
  begin(jobOf(next)!);
}
/** An experiment, or the own practice board. */
function tryOut(lab: Lab | null) {
  state = 'lab';
  points.innerHTML = '';
  const w = screens.words(),
    first = target !== 'bench' && 'step' in target && ALL.indexOf(target.step) < 1;
  experiment.visit(stage, lab, label(), {
    patience: first ? 0.9 : 9,
    back,
    done(mistakes) {
      state = 'end';
      const stars = starsFor(mistakes),
        { name, learnt, home } = w.labs[lab!];
      reward(stars);
      const then = following();
      stage.soon(...scene(then));
      say(`${w.title} ${name}. ${learnt} ${w.inLife}: ${home}`);
      show('level won lab', screens.learnt(lab!, stars, then));
      onward(then);
      ui.querySelector<HTMLElement>('.go')?.focus({ preventScroll: true });
    },
  });
  announce(lab ? `${w.labs[lab].name}. ${w.labs[lab].tips[0]}` : `${w.bench}. ${w.explore}`);
}

// ---------- guessing: somebody else did the wiring ----------
function ask() {
  const g = quiz!.all[quiz!.at];
  quiz!.chosen = '';
  now = g.job;
  placed = { ...now.start };
  film = [];
  state = 'guess';
  points.innerHTML = '';
  stage.load(now.level, now.order);
  stage.settled(placed);
  const next = quiz!.all[quiz!.at + 1];
  if (next) stage.soon(next.job.level.id, next.job.order);
  cards();
  const w = screens.words();
  announce(`${w.places[now.level.id]}. ${w.ask} ${g.choices.map((c) => w.ends[c as keyof typeof w.ends]).join('. ')}.`);
}
function cards() {
  const { all, at, chosen } = quiz!;
  show('level guess', screens.guess(all[at], label(), at, all.length, chosen));
  on('#back', back);
  on('#say', () => say(screens.words().ask));
  ui.querySelectorAll<HTMLElement>('[data-guess]').forEach((b) =>
    b.addEventListener('click', () => {
      if (state !== 'guess') return;
      unlock();
      quiz!.chosen = b.dataset.guess!;
      play('tap');
      hush();
      start(900);
    }),
  );
}
/** The circuit has given the answer. */
function answered(result: Result, runs: boolean) {
  const q = quiz!,
    g = q.all[q.at],
    w = screens.words(),
    right = q.chosen === result,
    why = result === 'win' ? w.learnt[now.level.id] : screens.reason(now, result)[1];
  if (right) q.right++;
  const last = q.at === q.all.length - 1,
    stars = Math.max(1, q.right);
  if (result === 'win') later(300, () => machine(true));
  else if (runs) machine(true);
  if (last) reward(stars);
  else play(right ? 'find' : 'wrong', result === 'win' ? 0 : 0.5);
  const then = last ? following() : null;
  if (then) stage.soon(...scene(then));
  say(`${right ? w.right : w.surprise} ${w.ends[result as keyof typeof w.ends]}. ${why}`);
  show(`level guess ${right ? 'won' : 'lost'} told`, screens.truth(g, right, last ? stars : q.right, why, then));
  if (then) onward(then);
  else
    on('#next', () => {
      play('tap');
      notYet();
      quiet();
      hush();
      running = false;
      q.at++;
      ask();
    });
}

// ---------- a job: wiring, or a repair ----------
function begin(next: Job) {
  now = next;
  placed = { ...now.start };
  touched = false;
  film = [];
  help = now.kind === 'wire' && now.n < 2 && target !== 'bench' && 'step' in target && !progress.finished(target.step);
  stage.load(now.level, now.order);
  stage.settled(placed);
  state = 'wire';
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
  announce(`${screens.words().places[now.level.id]}. ${screens.task(now)}`);
}
/** Power is offered when every terminal has a wire. On a repair job something must have been changed first. */
const canPower = () => state === 'wire' && ready(now.level, placed) && (now.kind === 'wire' || touched);
/** The button the player has to press now. */
const waiting = () => (state === 'switch' ? film[at].press : undefined);
function board() {
  if (quiz) return cards();
  show(`level ${state}`, screens.board(now, label(), canPower(), waiting()));
  on('#back', back);
  on('#say', () => say(screens.task(now, waiting())));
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
  start(620);
}
function start(wait: number) {
  film = watch(now.level, placed);
  at = 0;
  stage.power(true);
  play('power');
  roll(wait);
}
/** Show what the circuit does now, and after a moment what comes of it. */
function roll(wait: number) {
  const m = film[at];
  state = 'live';
  board();
  stage.now(m.state, m.amps);
  if (!m.runs && at) machine(false);
  later(calm ? Math.min(wait, 100) : wait, () => {
    if (m.result === 'over') {
      // everything runs for a moment, then the breaker has had enough
      machine(true);
      later(calm ? 300 : 1500, () => end('over'));
    } else if (m.result) end(m.result);
    else {
      machine(m.runs);
      later(m.runs ? (calm ? 500 : 1500) : at ? 800 : 0, next);
    }
  });
}
let running = false;
function machine(on: boolean) {
  stage.machine(on);
  if (on && !running) run(now.level.id);
  if (!on && running) quiet();
  running = on;
}
/** The next thing happens by itself, or the player presses for it. */
function next() {
  at++;
  if (film[at].press) {
    state = 'switch';
    board();
    say(screens.task(now, waiting()));
    return;
  }
  play(film[at].state.cut ? 'dead' : 'switch');
  roll(film[at].state.cut ? 60 : 250);
}
function press() {
  if (state !== 'switch') return;
  play('switch');
  roll(160);
}
function end(result: Result) {
  const { level } = now,
    w = screens.words(),
    m = film[at],
    runs = m.runs && result !== 'over' && result !== 'pop';
  state = 'end';
  stage.outcome(result, runs, m.over);
  hush();
  if (!runs && running) machine(false);
  if (quiz) {
    if (result !== 'win') bad(result);
    answered(result, runs);
  } else if (result === 'win') {
    const stars = starsFor(slips);
    reward(stars);
    const then = following();
    stage.soon(...scene(then));
    later(300, () => machine(true));
    say(`${w.title} ${w.topics[level.id]}. ${w.learnt[level.id]}`);
    show('level won', screens.won(now, stars, then));
    onward(then);
  } else {
    const [title, why] = screens.reason(now, result);
    slips++;
    bad(result);
    if (runs) machine(true);
    later(calm ? 0 : 500, () => say(`${title} ${why}`));
    show(`level lost ${result}`, screens.lost(title, why));
    on('#retry', retry);
  }
  ui.querySelector<HTMLElement>('.go')?.focus({ preventScroll: true });
}
/** The power goes off first. Then only the plugs that were wrong come out. */
function retry() {
  notYet();
  quiet();
  hush();
  play('tap');
  const out = wrong(now.level, placed);
  running = false;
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
  if (state === 'night') {
    unlock();
    return blackout.down(e);
  }
  if (state === 'lab') {
    unlock();
    experiment.down(e);
    return;
  }
  if (state !== 'wire' || drag || !e.isPrimary) return;
  unlock();
  const p = stage.point(e.clientX, e.clientY),
    [bx, by] = BOARD.box.at;
  const key = now.level.box === 'battery' && Math.hypot(p.x - KEY[0], p.y - KEY[1]) < 0.6;
  if (!held && (key || (Math.abs(p.x - bx) < BOARD.box.w / 2 && Math.abs(p.y - by) < BOARD.box.h / 2))) {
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
  if (state === 'night') return blackout.moved(e);
  if (state === 'lab') return experiment.moved(e);
  if (!drag || !e.isPrimary) return;
  const p = stage.point(e.clientX, e.clientY);
  if (Math.hypot(p.x - drag.x, p.y - drag.y) > 0.22) drag.moved = true;
  if (!drag.moved) return;
  const y = p.y + (e.pointerType === 'touch' ? FINGER : 0);
  stage.hold(drag.id, p.x, y);
  stage.hover(holeAt({ x: p.x, y }, 1.1)?.id ?? '');
});
canvas.addEventListener('pointerup', (e) => {
  if (state === 'night') return blackout.up(e, false);
  if (state === 'lab') return experiment.up(e, false);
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
canvas.addEventListener('pointercancel', (e) => {
  if (state === 'night') return blackout.up(e, true);
  if (state === 'lab') return experiment.up(e, true);
  if (drag) drop();
});

// ---------- every frame ----------
/** The plug to move next, and where to: a loose one first, then one that sits in a wrong terminal. */
function advice() {
  const goal = rightOne(now.level, placed),
    out = free().filter((p) => goal[p.id] && goal[p.id] !== placed[p.id]),
    plug = out.find((p) => !placed[p.id]) ?? out[0];
  return plug ? { plug, goal: now.level.holes.find((h) => h.id === goal[plug.id])! } : null;
}
/** Seconds until the hand shows the way. The later levels leave more time to think. */
const patience = () => (now.kind === 'repair' ? 14 : now.n < 10 ? 7 : 11);
function overlay(t: number, dt: number) {
  blackout.tick(t, dt);
  if (state === 'lab') return experiment.overlay(t, dt);
  if (state !== 'wire' && state !== 'switch' && state !== 'live') return;
  points.querySelectorAll<HTMLElement>('button').forEach((b) => {
    const h = b.dataset.h && now.level.holes.find((x) => x.id === b.dataset.h),
      a = h ? { x: h.at[0], y: h.at[1] } : stage.plugAt(b.dataset.p!);
    move(b, stage.screen(a.x, a.y));
  });
  const button = ui.querySelector<HTMLElement>('#press');
  if (button) {
    const id = waiting(),
      plate = now.level.plates.find((p) => p.id === id) ?? now.level.plates[0];
    move(button, stage.screen(...pressAt(plate)));
  }
  const tip = state === 'wire' && !drag && !held && (help || idle > patience()) && idle > 0.9 ? advice() : null;
  if (!tip) return hand(t, null);
  const from = stage.plugAt(tip.plug.id);
  hand(t, { from: stage.screen(from.x, from.y), to: stage.screen(tip.goal.at[0], tip.goal.at[1]) });
}
let was = 0,
  frame = 0;
function loop(ms: number) {
  const t = ms / 1000,
    dt = Math.min(0.05, Math.max(0, t - was));
  was = t;
  idle += dt;
  stage.tick(t, dt);
  overlay(t, dt);
  frame = requestAnimationFrame(loop);
}
const fit = () => {
  stage.resize(innerWidth, innerHeight);
  screens.shrink(ui);
  if (state === 'lab') experiment.turned();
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
