import { BenchToy } from './bench';
import G from './bench.json';
import { found, SLOTS, type Kind, type Lab, type Slot } from './labs';
import { progress } from './progress';
import * as screens from './screens';
import { keep, play, silence } from './sound';
import type { Stage } from './stage';
import type { Finger, Host, Kit, Toy } from './toy';
import { Birds, Break, Dangers, Dynamo, Hungry, Magnet, Through } from './toys';
import { canvas, hand, move, on, points, say, show, ui } from './shell';

/** One visit to an experiment, or to the own practice board: its words, its buttons and its fingers. */
interface Visit {
  /** Its picture is there. Before that nothing can be touched, or the touch would be lost. */ here: boolean;
  lab: Lab | null;
  toy: Toy;
  label: string;
  step: number;
  slips: number;
  idle: number;
  /** How long the player may think before the hand shows the way. */ patience: number;
  note: string;
  over: boolean;
  back: () => void;
  done: (slips: number) => void;
}
let now: Visit | null = null,
  stage: Stage,
  fade = 0,
  known = '',
  count = 0;

function toyFor(lab: Lab | null, kit: Kit, host: Host): Toy {
  const w = screens.words;
  switch (lab) {
    case 'through':
      return new Through(kit, host, w);
    case 'break':
      return new Break(kit, host, w);
    case 'birds':
      return new Birds(kit, host, w);
    case 'danger':
      return new Dangers(kit, host, w);
    case 'hungry':
      return new Hungry(kit, host, w);
    case 'dynamo':
      return new Dynamo(kit, host, w);
    case 'magnet':
      return new Magnet(kit, host, w);
    default:
      return new BenchToy(kit, host, lab, w, lab ? undefined : discover);
  }
}
const own = () => (now && !now.lab ? (now.toy as BenchToy) : null);
const discover: NonNullable<ConstructorParameters<typeof BenchToy>[4]> = (b, r, turned) => {
  const fresh = found(b, r, turned).filter((s) => progress.discover(s));
  if (!fresh.length) return;
  const w = screens.words();
  play('star', 0.1);
  host.note(`${w.found} ${w.secrets[fresh[0]]}`);
  const chip = ui.querySelector('#secrets b');
  if (chip) chip.textContent = `${progress.secrets.size}`;
};
const host: Host = {
  step(n) {
    if (!now) return;
    now.step = n;
    now.idle = 0;
    now.note = '';
    clearTimeout(fade);
    line();
    say(tip());
  },
  note(text) {
    if (!now) return;
    now.note = text;
    line();
    say(text);
    clearTimeout(fade);
    fade = window.setTimeout(() => {
      if (now) now.note = '';
      line();
    }, 5200);
  },
  slip() {
    if (now) now.slips++;
  },
  done() {
    if (!now || now.over) return;
    now.over = true;
    clearTimeout(fade);
    points.innerHTML = known = '';
    silence();
    now.done(now.slips);
  },
  refresh,
  play,
  hum(name, k) {
    keep(name, now?.over ? 0 : k);
  },
};
const tip = () => {
  const w = screens.words();
  return now?.lab ? w.labs[now.lab].tips[now.step] : w.explore;
};

export function visit(
  on_: Stage,
  lab: Lab | null,
  label: string,
  opts: { patience: number; back: () => void; done: (slips: number) => void },
) {
  stage = on_;
  let toy!: Toy;
  const shown = stage.lab((kit) => (toy = toyFor(lab, kit, host)));
  const mine: Visit = { here: false, lab, toy, label, step: 0, slips: 0, idle: 0, note: '', over: false, ...opts };
  now = mine;
  known = '';
  render();
  void shown.then(() => {
    mine.here = true;
    if (now === mine) refresh();
  });
}
/** Forget the experiment; the stage clears its table by itself. */
export function leave() {
  now = null;
  clearTimeout(fade);
  silence();
}
/** The words and buttons of this experiment. */
export function render() {
  if (!now) return;
  show(`level lab ${now.lab ?? 'own'}`, screens.lab(now.lab, now.label, now.step, tip()));
  on('#back', now.back);
  on('#say', () => say(tip()));
  on('#secrets', list);
  on('#clear', () => {
    play('drop');
    own()?.clear();
    refresh();
  });
  ui.querySelectorAll<HTMLElement>('[data-add]').forEach((b) =>
    b.addEventListener('click', () => {
      if (now) now.idle = 0;
      void own()
        ?.add(b.dataset.add as Kind)
        .then(refresh);
      stage.wake();
    }),
  );
  known = '';
  refresh();
  line();
}
/** All discoveries on the own board: found ones by name, the others still hidden. */
function list() {
  play('tap');
  silence();
  points.innerHTML = '';
  show('sheet secrets', screens.secrets());
  on('#back', () => {
    play('tap');
    render();
  });
}
export const listing = () => !!now && ui.classList.contains('secrets');
/** The line under the name: what to do now, or for a moment a hint. */
function line() {
  const p = ui.querySelector('.lab .job p, .job p');
  if (!now || !p || now.over) return;
  p.textContent = now.note || tip();
  p.classList.toggle('note', !!now.note);
  ui.querySelectorAll('.dots i').forEach((d, i) => {
    d.className = i < now!.step ? 'done' : i === now!.step ? 'on' : '';
  });
}
/** Buttons and numbers change in place, so that nothing disappears under a finger. */
function refresh() {
  if (!now || now.over || listing()) return;
  const foot = ui.querySelector('#panel');
  if (foot) {
    const next = document.createElement('div');
    next.innerHTML = now.toy.panel();
    const same = [...foot.children].map((c) => c.tagName).join() === [...next.children].map((c) => c.tagName).join();
    if (same)
      [...foot.children].forEach((c, i) => {
        const n = next.children[i];
        if (c.className !== n.className) c.className = n.className;
        if (c.innerHTML !== n.innerHTML) c.innerHTML = n.innerHTML;
        if (n.hasAttribute('aria-pressed')) c.setAttribute('aria-pressed', n.getAttribute('aria-pressed')!);
      });
    else {
      foot.replaceChildren(...next.children);
      foot.querySelectorAll<HTMLElement>('[data-do]').forEach((b) =>
        b.addEventListener('click', () => {
          if (!now || now.over) return;
          now.idle = 0;
          now.toy.act(b.dataset.do!);
          stage.wake();
        }),
      );
      screens.shrink(ui);
    }
  }
  marks();
}
/** The phone was turned: everything has a new place at once. */
export const turned = () => marks();
/** Invisible buttons over everything that can be used, for keyboards and screen readers, and the small tags one can see. */
function marks() {
  if (!now?.here || now.over || listing()) return;
  const all = now.toy.marks(),
    tags = now.toy.tags?.() ?? [],
    parts = own()?.parts ?? {},
    out = SLOTS.filter((s) => parts[s]),
    key = JSON.stringify([all.map((m) => [m.id, m.label]), tags.map((t) => [t.text, t.kind]), out]);
  if (key !== known) {
    known = key;
    const focus = (document.activeElement as HTMLElement | null)?.dataset.mark;
    points.innerHTML = screens.marks(all, tags, out);
    points.querySelectorAll<HTMLElement>('[data-mark]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!now) return;
        now.idle = 0;
        now.toy
          .marks()
          .find((m) => m.id === b.dataset.mark)
          ?.press();
        stage.wake();
        refresh();
      });
      if (b.dataset.mark === focus) b.focus({ preventScroll: true });
    });
    points.querySelectorAll<HTMLElement>('[data-out]').forEach((b) =>
      b.addEventListener('click', () => {
        own()?.remove(b.dataset.out as Slot);
        stage.wake();
        refresh();
      }),
    );
  }
  points.querySelectorAll<HTMLElement>('[data-mark]').forEach((b, i) => move(b, all[i].at));
  points.querySelectorAll<HTMLElement>('.tag').forEach((b, i) => move(b, tags[i].at));
  points.querySelectorAll<HTMLElement>('[data-out]').forEach((b) => {
    const [x, y] = G.slots[b.dataset.out as Slot];
    move(b, stage.screen(x + 1.08, y + 0.86, 0.25));
  });
}

// ---------- every frame, and fingers ----------
export function overlay(t: number, dt: number) {
  if (!now?.here || now.over || listing()) return;
  now.idle += dt;
  if (++count % 6 === 0) marks();
  hand(t, now.lab && !now.note && now.idle > now.patience ? now.toy.hint() : null);
}
const finger = (e: PointerEvent): Finger => ({ id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' });
export const active = () => !!now && !now.over && !listing();
export function down(e: PointerEvent) {
  if (!now?.here) return;
  now.idle = 0;
  if (!now.toy.down(finger(e))) return;
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    /* the finger is gone already */
  }
  stage.wake();
}
export function moved(e: PointerEvent) {
  if (!now) return;
  now.toy.move(finger(e));
  if (e.buttons) now.idle = 0;
  stage.wake();
}
export function up(e: PointerEvent, gone: boolean) {
  now?.toy.up(finger(e), gone);
  stage.wake();
}
/** For the tests: what the experiment knows. */
export const peek = () => (now ? (now.toy as { state?: unknown }).state : null);
