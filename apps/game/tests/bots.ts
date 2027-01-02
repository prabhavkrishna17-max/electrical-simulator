import { HOUSES, Night, POLES, WAYS, type Event, type Gift, type Wire } from '../src/night';

/** Robot players, to see whether the night game is fair: a beginner, a careless one, a tidy one and a clever one. */
export type Bot = 'beginner' | 'careless' | 'tidy' | 'clever';
/** Seconds between two moves. */
const PACE: Record<Bot, number> = { beginner: 2.8, careless: 1.8, tidy: 1.3, clever: 0.9 };
const next = POLES.map((_, p) => WAYS.flatMap(([a, b], way) => (a === p ? [{ way, to: b }] : b === p ? [{ way, to: a }] : [])));
/** The cheapest way from the supply to `to`. */
function path(g: Night, to: number, cost: (w: Wire | undefined) => number, not = -1) {
  const best = new Map<number, { c: number; from: number }>(g.sources.map((s) => [s, { c: 0, from: -1 }])),
    open = new Set(g.sources);
  while (open.size) {
    const p = [...open].sort((a, b) => best.get(a)!.c - best.get(b)!.c)[0];
    open.delete(p);
    if (p === to) break;
    for (const { way, to: q } of next[p]) {
      if (way === not) continue;
      const c = best.get(p)!.c + cost(g.wire(way));
      if (c < (best.get(q)?.c ?? 1e9)) {
        best.set(q, { c, from: p });
        open.add(q);
      }
    }
  }
  const out: number[] = [];
  for (let p = to; p >= 0 && best.has(p); p = best.get(p)!.from) out.unshift(p);
  return out;
}
const fresh = (g: Night, p: number[]) =>
  p.slice(1).filter((q, i) => !g.wires.some((w) => WAYS[w.way].includes(q) && WAYS[w.way].includes(p[i]))).length;

function move(g: Night, bot: Bot, rand: () => number) {
  for (const w of g.wires) if (w.off && w.heat < 0.6) g.tap(w.way);
  const dark = HOUSES.filter((i) => g.houses[i].awake && !g.houses[i].gone && !g.houses[i].lit).sort(
    (a, b) => g.houses[b].wait - g.houses[a].wait,
  );
  if (bot === 'beginner') {
    // takes any dark house, and sometimes only looks
    const to = dark[Math.floor(rand() * dark.length)];
    if (to !== undefined && rand() < 0.85) g.lay(path(g, to, (w) => (w ? 0.2 : 0.5 + rand())));
    return;
  }
  if (bot === 'careless') {
    const to = dark[0];
    if (to !== undefined) g.lay(path(g, to, (w) => (w ? 0 : 0.5 + rand())));
    return;
  }
  const hot = (bot === 'clever' ? g.wires.filter((w) => w.heat > 0.75 || w.amps > g.most) : []).sort(
    (a, b) => b.heat - a.heat,
  )[0];
  const load = (w: Wire | undefined) => (w ? (bot === 'tidy' ? 0.05 : 0.05 + 3 * (w.amps / g.most) ** 2) : 1);
  if (hot && !(dark.length && g.houses[dark[0]].wait > 0.6)) {
    const end = WAYS[hot.way];
    for (const to of end) {
      const p = path(g, to, load, hot.way),
        n = fresh(g, p);
      if (n && n <= g.left) return void g.lay(p);
    }
    if (hot.heat > 1.1) {
      // no wire left: take away a useless one
      const idle = g.wires.filter((w) => !w.wait && g.behind(w.way) === 0).sort((a, b) => a.amps - b.amps)[0];
      if (idle && idle.amps < 3) return void g.tap(idle.way);
    }
  }
  for (const to of dark) {
    const p = path(g, to, load);
    if (fresh(g, p) <= g.left) return void g.lay(p);
  }
}
export function playOn(seed: number, bot: Bot, pick?: (o: Gift[]) => Gift, see?: (e: Event) => void) {
  const g = new Night(seed),
    dt = 1 / 15,
    log: { n: number; burns: number; saved: number; hot: number; lost: number; score: number; busy: number }[] = [];
  let clock = 0,
    wait = 0,
    r = seed;
  const rand = () => (r = (r * 16807 + 11) % 2147483647) / 2147483647;
  const one = () => ({ n: g.n, burns: 0, saved: 0, hot: 0, lost: 0, score: 0, busy: 0 });
  let now = one();
  while (g.state !== 'over' && g.n < 25) {
    if (g.state === 'dawn') {
      log.push(now);
      const o = g.offers();
      g.next(pick ? pick(o) : bot === 'careless' || bot === 'beginner' ? o[0] : (o.find((x) => x !== 'battery') ?? o[0]));
      now = one();
    }
    if ((wait -= dt) <= 0) {
      const before = g.wires.length;
      move(g, bot, rand);
      if (g.wires.length !== before) now.busy++;
      wait = PACE[bot] * (0.7 + 0.6 * rand());
    }
    g.step(dt);
    clock += dt;
    for (const e of g.events.splice(0)) {
      see?.(e);
      if (e.type === 'burn' || e.type === 'trip') now.burns++;
      if (e.type === 'saved') now.saved++;
      if (e.type === 'hot') now.hot++;
      if (e.type === 'heart') now.lost++;
    }
    now.score = g.score;
  }
  log.push(now);
  return { g, clock, log };
}
