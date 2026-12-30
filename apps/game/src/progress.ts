import { LEVELS } from './levels';
import { CALLS_FROM } from './jobs';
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
type Stars = Record<number, number>;

/**
 * Until version 1.1 there were ten levels, played again every "night" with a mistake in them.
 * Those later nights are repair calls now, so nobody loses a finished job or a star.
 */
const TEN = 10;
function remembered() {
  const old = store.get('version') === null,
    all = whole(store.get('done')),
    done = old ? Math.min(TEN, all) : Math.min(LEVELS.length, all);
  const stars: Stars = {};
  let extra = old ? 0 : whole(store.get('extra'));
  try {
    for (const [key, v] of Object.entries(JSON.parse(store.get('stars') ?? '{}') as object)) {
      if (v !== 1 && v !== 2 && v !== 3) continue;
      const fixed = key.startsWith('fix.'),
        n = /^\d+$/.test(key) ? Number(key) : LEVELS.findIndex((l) => l.id === key); // before version 1.0 stars had the name of their place
      if (fixed || (old && n >= TEN)) extra += v;
      else if (n >= 0 && n < done) stars[n] = Math.max(stars[n] ?? 0, v);
    }
  } catch {
    /* unreadable: start without stars */
  }
  return { done, stars, extra, calls: old ? Math.max(0, all - TEN) : whole(store.get('calls')) };
}

const past = remembered();
export const progress = {
  lang: known(store.get('lang')) ?? LANGS.find((l) => globalThis.navigator?.language?.startsWith(l)) ?? 'en',
  /** How many levels are finished. */
  done: past.done,
  /** How many repair calls are finished. */
  calls: past.calls,
  /** The party for ten finished levels has not been left yet. */
  party: store.get('party') === '1',
  sound: store.get('mute') !== '1',
  voice: store.get('voice') !== '0',
  /** Best result of each finished level: 3 stars for no mistakes. */
  stars: past.stars,
  /** Stars from repair calls, all together. */
  extra: past.extra,
  save() {
    store.set('version', 2);
    store.set('lang', this.lang);
    store.set('done', this.done);
    store.set('calls', this.calls);
    store.set('party', this.party ? 1 : 0);
    store.set('mute', this.sound ? 0 : 1);
    store.set('voice', this.voice ? 1 : 0);
    store.set('stars', JSON.stringify(this.stars));
    store.set('extra', this.extra);
  },
  total() {
    return this.extra + Object.values(this.stars).reduce((a, b) => a + b, 0);
  },
  /** Level n is done: keep the better result. True if it was finished for the first time. */
  finish(n: number, stars: number) {
    this.stars[n] = Math.max(this.stars[n] ?? 0, stars);
    const first = n === this.done;
    if (first) {
      this.done++;
      this.party = this.done % TEN === 0;
    }
    this.save();
    return first;
  },
  /** A repair call is done. */
  repaired(n: number, stars: number) {
    if (n !== this.calls) return;
    this.calls++;
    this.extra += stars;
    this.save();
  },
  /** People call for repairs once a few levels are finished. */
  get callsOpen() {
    return this.done >= CALLS_FROM;
  },
  get allDone() {
    return this.done >= LEVELS.length;
  },
  restart() {
    this.done = this.calls = this.extra = 0;
    this.party = false;
    this.stars = {};
    this.save();
  },
};
/** Three stars for a clean job, one less for each mistake, but never none. */
export const starsFor = (mistakes: number) => Math.max(1, 3 - mistakes);
/** Lamps on the first screen: one for each finished level of these ten. */
export const lamps = () => (progress.party || progress.allDone ? TEN : progress.done % TEN);
