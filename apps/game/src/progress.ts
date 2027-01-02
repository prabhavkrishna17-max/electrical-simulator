import { CALLS_FROM } from './jobs';
import { SECRETS, type Secret } from './labs';
import { LEVELS, type Place } from './levels';
import { ALL, chapterOf, PATH, type Step } from './path';
import type { Lang } from './words';

/** Everything the phone remembers. A private window may refuse to remember; the game works anyway. */
const store = {
  get(key: string) {
    try {
      return localStorage.getItem(`current.${key}`);
    } catch {
      return null;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(`current.${key}`, String(value));
    } catch {
      /* not remembered */
    }
  },
};
export const LANGS: Lang[] = ['ta', 'hi', 'en'];
const whole = (x: string | null) => {
  const n = Math.floor(Number(x));
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const known = (x: string | null) => LANGS.find((l) => l === x);
type Stars = Partial<Record<Step, number>>;

/**
 * Version 1 had ten places, played again every "night" with a mistake in them: those nights are repair calls now.
 * Version 2 had twenty places one after another. Version 3 has a path of forty steps and remembers each step by its name.
 * Nobody loses a finished job or a star.
 */
const TEN = 10;
function remembered() {
  const version = whole(store.get('version')) || 1,
    stars: Stars = {};
  let extra = version > 1 ? whole(store.get('extra')) : 0;
  let kept: [string, unknown][] = [];
  try {
    kept = Object.entries(JSON.parse(store.get('stars') ?? '{}') as object);
  } catch {
    /* unreadable: start without stars */
  }
  if (version >= 3) {
    for (const [key, v] of kept)
      if (ALL.includes(key as Step) && [0, 1, 2, 3].includes(v as number)) stars[key as Step] = v as number;
    return { stars, extra, calls: whole(store.get('calls')) };
  }
  const old = version === 1,
    all = whole(store.get('done')),
    done = Math.min(old ? TEN : LEVELS.length, all),
    name = (n: number): Step => `wire.${LEVELS[n].id}`;
  for (let n = 0; n < done; n++) stars[name(n)] = 0;
  for (const [key, v] of kept) {
    if (v !== 1 && v !== 2 && v !== 3) continue;
    const n = /^\d+$/.test(key) ? Number(key) : LEVELS.findIndex((l) => l.id === key); // before version 1.0 stars had the name of their place
    if (key.startsWith('fix.') || (old && n >= TEN)) extra += v;
    else if (n >= 0 && n < done) stars[name(n)] = Math.max(stars[name(n)] ?? 0, v);
  }
  return { stars, extra, calls: old ? Math.max(0, all - TEN) : whole(store.get('calls')) };
}
const list = (x: string | null) => (x ?? '').split(',').filter(Boolean);

/** Houses lit in all nights together, for each title. */
export const RANKS = [0, 40, 150, 400, 900, 2000];
export const rankOf = (lights: number) => RANKS.filter((r) => lights >= r).length - 1;

const past = remembered();
export const progress = {
  /** Best result of each finished step: 3 stars for no mistakes. A step that is not in here is not finished. */
  stars: past.stars,
  /** How many repair calls are finished. */
  calls: past.calls,
  /** How many rounds of guessing are finished, after the path. */
  guesses: whole(store.get('guesses')),
  /** Stars from repairs and guessing after the path, all together. */
  extra: past.extra,
  /** What the player has found on the own practice board. */
  secrets: new Set(list(store.get('secrets')).filter((s): s is Secret => (SECRETS as readonly string[]).includes(s))),
  /** The night game: best score, the furthest night, all houses ever lit, and how often it was played. */
  night: {
    best: whole(store.get('night.best')),
    far: whole(store.get('night.far')),
    lights: whole(store.get('night.lights')),
    plays: whole(store.get('night.plays')),
  },
  /** The party for a finished idea has not been left yet. */
  party: store.get('party') === '1',
  lang: known(store.get('lang')) ?? LANGS.find((l) => globalThis.navigator?.language?.startsWith(l)) ?? 'en',
  sound: store.get('mute') !== '1',
  voice: store.get('voice') !== '0',
  save() {
    store.set('version', 3);
    store.set('lang', this.lang);
    store.set('stars', JSON.stringify(this.stars));
    store.set('calls', this.calls);
    store.set('guesses', this.guesses);
    store.set('extra', this.extra);
    store.set('secrets', [...this.secrets].join());
    for (const [k, v] of Object.entries(this.night)) store.set(`night.${k}`, v);
    store.set('party', this.party ? 1 : 0);
    store.set('mute', this.sound ? 0 : 1);
    store.set('voice', this.voice ? 1 : 0);
  },
  total() {
    return this.extra + Object.values(this.stars).reduce<number>((a, b) => a + (b ?? 0), 0);
  },
  finished(s: Step) {
    return s in this.stars;
  },
  /** The step the big button starts, or nothing when all are finished. */
  get next(): Step | undefined {
    return ALL.find((s) => !this.finished(s));
  },
  /** A step can be opened if it is finished, if it comes next, or if a later one is finished already. */
  open(s: Step) {
    const n = ALL.indexOf(s),
      next = this.next;
    return this.finished(s) || s === next || ALL.slice(n + 1).some((x) => this.finished(x));
  },
  /** A step is done: keep the better result. True if this was the last missing one of its idea. */
  finish(s: Step, stars: number) {
    const chapter = PATH[chapterOf(s)].steps,
      before = chapter.every((x) => this.finished(x));
    this.stars[s] = Math.max(this.stars[s] ?? 0, stars);
    const lit = !before && chapter.every((x) => this.finished(x));
    if (lit) this.party = true;
    this.save();
    return lit;
  },
  /** A repair call after the path, or from the list, is done. */
  repaired(n: number, stars: number) {
    if (n !== this.calls) return;
    this.calls++;
    this.extra += stars;
    this.save();
  },
  /** A round of guessing after the path is done. */
  guessed(n: number, stars: number) {
    if (n !== this.guesses) return;
    this.guesses++;
    this.extra += stars;
    this.save();
  },
  /** A game of nights is over. True if it was the best one, and not the first. */
  played(score: number, far: number, lights: number) {
    const n = this.night,
      best = score > n.best && n.best > 0;
    n.best = Math.max(n.best, score);
    n.far = Math.max(n.far, far);
    n.lights += lights;
    n.plays++;
    this.save();
    return best;
  },
  /** Something new on the own practice board. */
  discover(s: Secret) {
    if (this.secrets.has(s)) return false;
    this.secrets.add(s);
    this.save();
    return true;
  },
  /** The places this player has wired. */
  get places(): Place[] {
    return LEVELS.map((l) => l.id).filter((id) => this.finished(`wire.${id}`));
  },
  /** People call for repairs once a few places are wired. */
  get callsOpen() {
    return this.places.length >= CALLS_FROM;
  },
  /** The own practice board opens after the first experiment. */
  get benchOpen() {
    return Object.keys(this.stars).some((s) => s.startsWith('lab.')) || this.places.length > 0;
  },
  get allDone() {
    return !this.next;
  },
  restart() {
    this.calls = this.guesses = this.extra = 0;
    this.party = false;
    this.stars = {};
    this.night = { best: 0, far: 0, lights: 0, plays: 0 };
    this.secrets.clear();
    this.save();
  },
};
/** Three stars for a clean job, one less for each mistake, but never none. */
export const starsFor = (mistakes: number) => Math.max(1, 3 - mistakes);
/** Lamps on the first screen: one for each finished idea. */
export const lamps = () => PATH.filter((c) => c.steps.every((s) => progress.finished(s))).length;
