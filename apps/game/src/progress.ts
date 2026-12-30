import { LEVELS } from './circuit';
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
/** Stars by level number, starting at 0. Until version 1.0 they were kept under the name of the place: those are moved to their level. */
function readStars(done: number): Record<number, number> {
  try {
    const all = JSON.parse(store.get('stars') ?? '{}') as object;
    const mine: Record<number, number> = {};
    for (const [key, v] of Object.entries(all)) {
      const n = /^\d+$/.test(key) ? Number(key) : oldLevel(key, done);
      if (n >= 0 && n < done && (v === 1 || v === 2 || v === 3)) mine[n] = Math.max(mine[n] ?? 0, v);
    }
    return mine;
  } catch {
    return {};
  }
}

function oldLevel(key: string, done: number) {
  const fixed = key.startsWith('fix.');
  const place = LEVELS.findIndex((l) => l.id === key.replace('fix.', ''));
  if (place < 0 || !fixed) return place;
  let n = place + LEVELS.length; // the last repair finished at this place
  while (n + LEVELS.length < done) n += LEVELS.length;
  return n;
}

const done = whole(store.get('done'));
export const progress = {
  lang: known(store.get('lang')) ?? LANGS.find((l) => globalThis.navigator?.language?.startsWith(l)) ?? 'en',
  /** How many jobs are finished, over all nights. */
  done,
  /** The last night's party has not been left yet. */
  party: store.get('party') === '1',
  sound: store.get('mute') !== '1',
  voice: store.get('voice') !== '0',
  /** Best result of each finished level: 3 stars for no mistakes. */
  stars: readStars(done),
  save() {
    store.set('lang', this.lang);
    store.set('done', this.done);
    store.set('party', this.party ? 1 : 0);
    store.set('mute', this.sound ? 0 : 1);
    store.set('voice', this.voice ? 1 : 0);
    store.set('stars', JSON.stringify(this.stars));
  },
  /** Keep the better result. */
  earn(n: number, stars: number) {
    this.stars[n] = Math.max(this.stars[n] ?? 0, stars);
    this.save();
  },
  total() {
    return Object.values(this.stars).reduce((a, b) => a + b, 0);
  },
  /** True if this level was finished for the first time. */
  finish(n: number) {
    if (n !== this.done) return false;
    this.done++;
    this.party = this.done % LEVELS.length === 0;
    this.save();
    return true;
  },
  restart() {
    this.done = 0;
    this.party = false;
    this.stars = {};
    this.save();
  },
};
/** Three stars for a clean job, one less for each mistake, but never none. */
export const starsFor = (mistakes: number) => Math.max(1, 3 - mistakes);
