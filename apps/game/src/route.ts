import * as T from 'three';

/** Finding a tidy way for a wire over the practice board: round the parts, not through them. Pure geometry, in board units. */
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export type Way = [number, number][];
const STEP = 0.125,
  X0 = -3,
  Y0 = -0.35,
  W = 49,
  H = 59;
const at = (c: number): [number, number] => [X0 + (c % W) * STEP, Y0 + Math.floor(c / W) * STEP],
  cell = (x: number, y: number) =>
    T.MathUtils.clamp(Math.round((x - X0) / STEP), 0, W - 1) + W * T.MathUtils.clamp(Math.round((y - Y0) / STEP), 0, H - 1);
const inside = (r: Rect, x: number, y: number, more: number) =>
  x > r.x0 - more && x < r.x1 + more && y > r.y0 - more && y < r.y1 + more;
export const toSegment = (x: number, y: number, [ax, ay]: number[], [bx, by]: number[]) => {
  const ex = bx - ax,
    ey = by - ay,
    u = T.MathUtils.clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1);
  return Math.hypot(ax + ex * u - x, ay + ey * u - y);
};
export const toWay = (x: number, y: number, way: Way) => {
  let d = 99;
  for (let i = 1; i < way.length; i++) d = Math.min(d, toSegment(x, y, way[i - 1], way[i]));
  return d;
};
export interface Ground {
  /** Never through these. */ walls: Rect[];
  /** Only if there is no better way. */ slow: Rect[];
  /** Round things: x, y, radius. */ knobs: [number, number, number][];
  /** Wires that lie there already. */ wires: Way[];
}
const ROOM = 0.13; // half a wire and a little air

/** The way from one post to another, as `n` + 1 points at equal distances. */
export function route(from: readonly number[], to: readonly number[], g: Ground, n: number): Way {
  const start = cell(from[0], from[1]),
    goal = cell(to[0], to[1]),
    near = (x: number, y: number, p: readonly number[]) => Math.hypot(x - p[0], y - p[1]) < 0.4;
  const closed = (x: number, y: number) =>
    !near(x, y, from) &&
    !near(x, y, to) &&
    (g.walls.some((r) => inside(r, x, y, ROOM)) || g.knobs.some(([a, b, r]) => Math.hypot(a - x, b - y) < r + ROOM));
  const cost = new Float32Array(W * H);
  for (let c = 0; c < W * H; c++) {
    const [x, y] = at(c);
    if (closed(x, y)) cost[c] = 1e6;
    else {
      cost[c] = 1;
      if (g.slow.some((r) => inside(r, x, y, 0))) cost[c] += 0.9;
      if (g.walls.some((r) => inside(r, x, y, ROOM + 0.1))) cost[c] += 0.35;
      if (g.wires.some((w) => toWay(x, y, w) < 0.23)) cost[c] += 1.3;
    }
  }
  // the cheapest way over the grid
  const best = new Float32Array(W * H).fill(1e9),
    came = new Int32Array(W * H).fill(-1),
    heap: [number, number][] = [[0, start]];
  best[start] = 0;
  const push = (v: [number, number]) => {
    let i = heap.push(v) - 1;
    while (i) {
      const up = (i - 1) >> 1;
      if (heap[up][0] <= heap[i][0]) break;
      [heap[up], heap[i]] = [heap[i], heap[up]];
      i = up;
    }
  };
  const pop = () => {
    const top = heap[0],
      end = heap.pop()!;
    if (heap.length) {
      heap[0] = end;
      for (let i = 0; ;) {
        let k = i;
        for (const j of [2 * i + 1, 2 * i + 2]) if (j < heap.length && heap[j][0] < heap[k][0]) k = j;
        if (k === i) break;
        [heap[k], heap[i]] = [heap[i], heap[k]];
        i = k;
      }
    }
    return top;
  };
  const [gx, gy] = at(goal);
  while (heap.length) {
    const [, c] = pop();
    if (c === goal) break;
    const cx = c % W,
      cy = Math.floor(c / W);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const x = cx + dx,
          y = cy + dy;
        if ((!dx && !dy) || x < 0 || y < 0 || x >= W || y >= H) continue;
        const d = x + y * W,
          v = best[c] + STEP * Math.hypot(dx, dy) * (cost[c] + cost[d]) * 0.5;
        if (v < best[d] - 1e-6) {
          best[d] = v;
          came[d] = c;
          const [px, py] = at(d);
          push([v + Math.hypot(px - gx, py - gy), d]);
        }
      }
  }
  let way: Way = [];
  for (let c = goal; c >= 0; c = came[c]) way.unshift(at(c));
  way[0] = [from[0], from[1]];
  way[way.length - 1] = [to[0], to[1]];
  // pull it soft: every point moves between its neighbours as long as nothing is in the way
  way = even(way, n);
  for (let k = 0; k < 60; k++)
    for (let i = 1; i < n; i++) {
      const x = way[i][0] * 0.3 + (way[i - 1][0] + way[i + 1][0]) * 0.35,
        y = way[i][1] * 0.3 + (way[i - 1][1] + way[i + 1][1]) * 0.35;
      if (!closed(x, y)) way[i] = [x, y];
    }
  return even(way, n);
}
/** The same line with `n` + 1 points at equal distances. */
export function even(way: Way, n: number): Way {
  const long = [0];
  for (let i = 1; i < way.length; i++) long.push(long[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
  const total = long[long.length - 1] || 1;
  let k = 0;
  return Array.from({ length: n + 1 }, (_, i): [number, number] => {
    const s = (i / n) * total;
    while (k < way.length - 2 && long[k + 1] < s) k++;
    const u = T.MathUtils.clamp((s - long[k]) / (long[k + 1] - long[k] || 1), 0, 1);
    return [T.MathUtils.lerp(way[k][0], way[k + 1][0], u), T.MathUtils.lerp(way[k][1], way[k + 1][1], u)];
  });
}
