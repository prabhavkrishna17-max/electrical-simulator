import * as T from 'three';
import { BOARD, type Level, type Placed } from './circuit';

/** How wires lie on the board: a wire laid later rests on the ones below it, and none passes through a wire or a part. Pure geometry, in board units. */
export const N = 40,
  TIP = 3,
  DEEP = { row: 0.44, small: 0.37 };
const { box: BOX, switch: SW } = BOARD,
  { clamp, lerp, smoothstep } = T.MathUtils;
export const ground = (r: number) => r * 1.25 + 0.03;
/** Something on the board that stands up to the height `top`. `hole` is the terminal a wire may enter there. */
export interface Block {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  top: number;
  hole?: string;
}
export interface Lying {
  id: string;
  r: number;
  down: boolean;
  base: T.Vector3;
  /** 0 for the first wire hanging from above, 1 for the second: their loops hang at different depths. */ loop: number;
  end: T.Vector3;
  lean: number;
  sway: number;
  hole: string;
  free: boolean;
  /** The rope, then the bare copper. */ pts: T.Vector3[];
  z: Float64Array;
}

export function blocks(lv: Level): Block[] {
  const out: Block[] = [
    { x0: BOX.at[0] - BOX.w / 2, x1: BOX.at[0] + BOX.w / 2, y0: BOX.at[1] - BOX.h / 2, y1: BOX.at[1] + BOX.h / 2 - 0.02, top: 1 },
  ];
  const mouth = (x: number, y: number, small: boolean, hole: string) => {
    const [w, h, d, up] = small ? [0.66, 0.62, 0.5, 0.21] : [0.95, 1.36, 0.62, 0.35];
    out.push({ x0: x - w / 2, x1: x + w / 2, y0: y + up, y1: y + h, top: d, hole });
  };
  for (const h of lv.holes) mouth(h.at[0], h.at[1], h.id === 's.in', h.id);
  if (lv.switched) {
    mouth(SW.out[0], SW.out[1], true, 's.out');
    out.push({ x0: SW.at[0] - 0.8, x1: SW.at[0] + 0.8, y0: SW.at[1] - 0.74, y1: SW.at[1] + 0.74, top: 0.42 });
  }
  return out;
}
export function makeLying(lv: Level): Lying[] {
  const heavy = lv.plugs.some((p) => p.thin);
  let loops = 0;
  return lv.plugs.map((p) => {
    const up = p.from.startsWith('src'),
      r = p.thin ? 0.05 : heavy && p.colour === 'L' && up ? 0.165 : 0.112,
      z = p.from === 's.out' ? DEEP.small : up ? 0.34 : ground(r);
    return {
      id: p.id,
      r,
      down: !up,
      base: new T.Vector3(p.base[0], p.base[1] - (up ? 0.12 : p.from === 's.out' ? 0.04 : 0), z),
      loop: p.from.startsWith('b.') ? ++loops : 0,
      end: new T.Vector3(p.rest[0], p.rest[1], ground(r)),
      lean: 0,
      sway: 0,
      hole: '',
      free: true,
      pts: Array.from({ length: N + 1 + TIP }, () => new T.Vector3()),
      z: new Float64Array(N + 1 + TIP),
    };
  });
}
/** Where each plug of this wiring sits, without any movement. Used by tests and by people who asked for less motion. */
export function putAll(lv: Level, ws: Lying[], placed: Placed, tilt = 0) {
  for (const w of ws) {
    const h = lv.holes.find((x) => x.id === placed[w.id]),
      p = lv.plugs.find((x) => x.id === w.id)!;
    w.hole = h?.id ?? '';
    w.free = !h;
    w.lean = h ? 0 : tilt;
    if (h) w.end.set(h.at[0], h.at[1], h.id === 's.in' ? DEEP.small : DEEP.row);
    else w.end.set(p.rest[0], p.rest[1], ground(w.r));
  }
}

const curve = new T.CubicBezierCurve3(new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3());
/** The line a wire would take if it were alone. */
function alone(w: Lying) {
  const { v0, v1, v2, v3 } = curve,
    s = Math.sin(w.lean),
    k = Math.cos(w.lean),
    low = ground(w.r);
  v0.copy(w.base);
  v3.set(w.end.x + s * 0.1, w.end.y - k * 0.1, w.end.z);
  const d = clamp(v0.distanceTo(v3) * 0.5, w.down ? 1.3 : 0.45, 2.2);
  if (w.loop) {
    const deep = Math.min(v3.y, 5) - 1.5 - w.loop * 0.55;
    v1.set(v0.x - w.sway * 0.02, deep, low);
    v2.set(v3.x + s * d * 0.8 - w.sway * 0.03, deep, Math.max(low, lerp(w.end.z, low, 0.35)));
  } else {
    v1.set(
      v0.x - w.sway * 0.02,
      w.down ? Math.min(v0.y - 0.9, w.end.y - 1.5) : v0.y + d,
      w.down ? Math.max(low, v0.z) : v0.z - 0.1,
    );
    v2.set(v3.x + s * d * 0.8 - w.sway * 0.03, v3.y - k * d * 0.85, Math.max(low, lerp(w.end.z, low, 0.35)));
  }
  for (let i = 0; i <= N; i++) {
    const p = curve.getPoint(i / N, w.pts[i]);
    if (p.y > BOX.at[1] + BOX.h / 2 + 0.25 && p.z < low) p.z = low;
  }
  for (let i = 1; i <= TIP; i++)
    w.pts[N + i].set(w.end.x + s * ((i / TIP) * 0.54 - 0.1), w.end.y + k * ((i / TIP) * 0.54 - 0.1), w.end.z);
}
const S = new Float64Array(N + 1 + TIP),
  H = new Float64Array(N + 1 + TIP);
/** Lay the wires down one after another, the first at the bottom. */
export function settle(ws: Lying[], bs: Block[]) {
  ws.forEach((w, n) => {
    alone(w);
    const P = w.pts,
      last = N + TIP;
    S[0] = 0;
    for (let i = 1; i <= last; i++) S[i] = S[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y);
    for (let i = 0; i <= last; i++) {
      const p = P[i];
      let h = -1;
      for (const b of bs)
        if (b.hole !== w.hole && (b.hole || S[i] > 0.6)) {
          const dx = Math.max(b.x0 - p.x, 0, p.x - b.x1),
            dy = Math.max(b.y0 - p.y, 0, p.y - b.y1),
            d = Math.hypot(dx, dy);
          if (d < w.r) h = Math.max(h, b.top + Math.sqrt(w.r * w.r - d * d) + 0.01);
        }
      for (let j = 0; j < n; j++) {
        const o = ws[j],
          Q = o.pts,
          R = (w.r + o.r) * 1.05 + 0.006;
        if (Math.abs(p.x - o.base.x) > 7) continue;
        for (let k = 0; k < last; k++) {
          const a = Q[k],
            b = Q[k + 1];
          if (
            p.x < Math.min(a.x, b.x) - R ||
            p.x > Math.max(a.x, b.x) + R ||
            p.y < Math.min(a.y, b.y) - R ||
            p.y > Math.max(a.y, b.y) + R
          )
            continue;
          const ex = b.x - a.x,
            ey = b.y - a.y,
            u = clamp(((p.x - a.x) * ex + (p.y - a.y) * ey) / (ex * ex + ey * ey || 1), 0, 1),
            d = Math.hypot(a.x + ex * u - p.x, a.y + ey * u - p.y);
          if (d < R) h = Math.max(h, lerp(a.z, b.z, u) + Math.sqrt(R * R - d * d));
        }
      }
      H[i] = h;
    }
    // A wire is stiff: it rises to a crossing and falls after it in a soft curve.
    const total = S[last];
    for (let i = 0; i <= last; i++) {
      let z = P[i].z;
      for (let m = 0; m <= last; m++) if (H[m] > 0) z = Math.max(z, H[m] - 0.9 * (S[i] - S[m]) ** 2);
      const ends = smoothstep(S[i], 0, 0.4) * (w.hole ? smoothstep(total - 0.44 - S[i], 0, 0.3) : 1);
      w.z[i] = lerp(P[i].z, z, ends);
    }
    for (let i = 0; i <= last; i++) P[i].z = w.z[i];
  });
}
/** The smallest gap between two wires as a share of what they need: 1 is touching, less is inside. */
export function gap(a: Lying, b: Lying) {
  let best = 9,
    at = new T.Vector3();
  const R = a.r + b.r,
    q = new T.Vector3(),
    l = new T.Line3();
  for (const p of a.pts)
    for (let k = 0; k < b.pts.length - 1; k++) {
      l.set(b.pts[k], b.pts[k + 1]).closestPointToPoint(p, true, q);
      const d = p.distanceTo(q) / R;
      if (d < best) {
        best = d;
        at = p.clone();
      }
    }
  return { best, at };
}
