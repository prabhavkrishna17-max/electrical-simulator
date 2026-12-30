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
function readStars(): Record<string, number> {
  try {
    const all: unknown = JSON.parse(store.get('stars') ?? '{}');
    return Object.fromEntries(Object.entries(all as object).filter(([, v]) => v === 1 || v === 2 || v === 3));
  } catch {
    return {};
  }
}

export const progress = {
  lang: known(store.get('lang')) ?? LANGS.find((l) => globalThis.navigator?.language?.startsWith(l)) ?? 'en',
  /** How many jobs are finished, over all nights. */
  done: whole(store.get('done')),
  /** The last night's party has not been left yet. */
  party: store.get('party') === '1',
  sound: store.get('mute') !== '1',
  voice: store.get('voice') !== '0',
  /** Best result for each place: 3 stars for no mistakes. Repair jobs are kept under `fix.<place>`. */
  stars: readStars(),
  save() {
    store.set('lang', this.lang);
    store.set('done', this.done);
    store.set('party', this.party ? 1 : 0);
    store.set('mute', this.sound ? 0 : 1);
    store.set('voice', this.voice ? 1 : 0);
    store.set('stars', JSON.stringify(this.stars));
  },
  /** Keep the better result. */
  earn(key: string, stars: number) {
    this.stars[key] = Math.max(this.stars[key] ?? 0, stars);
    this.save();
  },
  finish(n: number) {
    if (n !== this.done) return;
    this.done++;
    this.party = this.done % LEVELS.length === 0;
    this.save();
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
