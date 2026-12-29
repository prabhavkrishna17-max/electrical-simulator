/**
 * Works out how light spreads through the room and stores it.
 * For each point it follows random light paths off up to three surfaces.
 * Run after changing src/scene/room.ts:  npm run bake
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import sharp from 'sharp';
import { ALBEDO, LIGHTMAP, LIGHTS, ROOM, WALL_BAND, roomParts } from '../src/scene/room';
import { MAX_LIGHT } from '../src/scene/baked/format';

const Q = Number(process.env.QUALITY ?? 1), DIRECT = Math.round(36 * Q), PATHS = Math.round(220 * Q), BOUNCES = 3, COARSE = 4;
const parts = roomParts(), NAMES = ['window', 'lamp1', 'lamp2', 'work'] as const;

interface Point { p: T.Vector3; n: T.Vector3 }
/** Every place light is stored: map pixels first, then prop vertices. */
function points() {
  const fine: Point[] = [], coarse: Point[] = [], verts: Point[] = [];
  for (const part of parts) {
    const g = part.geometry, pos = g.attributes.position, nor = g.attributes.normal, at = (i: number) => new T.Vector3().fromBufferAttribute(pos, i);
    if (part.chart) {
      const [a, b, c] = [at(2), at(3), at(0)], n = new T.Vector3().fromBufferAttribute(nor, 0), [, , w, h] = part.chart; // corners: 0,0  1,0  0,1
      const grid = (nx: number, ny: number, to: Point[]) => { for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) to.push({ p: a.clone().addScaledVector(b.clone().sub(a), x / (nx - 1) * 0.998 + 0.001).addScaledVector(c.clone().sub(a), y / (ny - 1) * 0.998 + 0.001).addScaledVector(n, 0.002), n }); };
      grid(w, h, fine); grid(Math.ceil(w / COARSE), Math.ceil(h / COARSE), coarse);
    } else for (let i = 0; i < pos.count; i++) { const n = new T.Vector3().fromBufferAttribute(nor, i).normalize(); verts.push({ p: at(i).addScaledVector(n, 0.003), n }); }
  }
  return { fine, coarse, verts };
}

if (isMainThread) {
  const { fine, coarse, verts } = points(), t0 = Date.now(), n = cpus().length;
  const jobs = [{ set: 'fine', count: fine.length }, { set: 'coarse', count: coarse.length }, { set: 'verts', count: verts.length }];
  const res = Object.fromEntries(jobs.map((j) => [j.set, new Float32Array(new SharedArrayBuffer(j.count * 12 * 4))]));
  await Promise.all(Array.from({ length: n }, (_, k) => new Promise<void>((ok, bad) => { const w = new Worker(process.argv[1], { workerData: { k, n, res } }); w.on('message', () => ok()); w.on('error', bad); })));
  // Assemble the light map: four tiles, one per source, stored as a square root for detail in the dark.
  const { w: W, h: H } = LIGHTMAP, img = Buffer.alloc(W * H * 4 * 3), enc = (v: number) => Math.round(Math.sqrt(Math.min(1, Math.max(0, v) / MAX_LIGHT)) * 255);
  let f0 = 0, c0 = 0;
  for (const part of parts) {
    if (!part.chart) continue;
    const [cx, cy, w, h] = part.chart, cw = Math.ceil(w / COARSE), chh = Math.ceil(h / COARSE);
    for (let s = 0; s < 4; s++) for (let ch = 0; ch < 3; ch++) {
      let g = Float32Array.from({ length: cw * chh }, (_, i) => res.coarse[(c0 + i) * 12 + s * 3 + ch]);
      for (let pass = 0; pass < 2; pass++) g = g.map((_, i) => { const x = i % cw, y = (i / cw) | 0; let a = 0, k = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v; if (X >= 0 && Y >= 0 && X < cw && Y < chh) { const m = (2 - Math.abs(u)) * (2 - Math.abs(v)); a += g[Y * cw + X] * m; k += m; } } return a / k; });
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = x / (w - 1) * (cw - 1), v = y / (h - 1) * (chh - 1), i = Math.min(cw - 2, u | 0), j = Math.min(chh - 2, v | 0), a = u - i, b = v - j;
        const soft = (g[j * cw + i] * (1 - a) + g[j * cw + i + 1] * a) * (1 - b) + (g[(j + 1) * cw + i] * (1 - a) + g[(j + 1) * cw + i + 1] * a) * b;
        const X = cx + x + (s % 2) * W, Y = cy + y + (s >> 1) * H;
        img[((2 * H - 1 - Y) * 2 * W + X) * 3 + ch] = enc(res.fine[(f0 + y * w + x) * 12 + s * 3 + ch] + soft);
      }
    }
    f0 += w * h; c0 += cw * chh;
  }
  await sharp(img, { raw: { width: 2 * W, height: 2 * H, channels: 3 } }).webp({ quality: 88, smartSubsample: true }).toFile('src/scene/baked/light.webp');
  const bytes = Buffer.alloc(verts.length * 12); for (let i = 0; i < bytes.length; i++) bytes[i] = enc(res.verts[i]);
  writeFileSync('src/scene/baked/vertices.json', JSON.stringify({ count: verts.length, data: bytes.toString('base64') }));
  console.log(`${fine.length} map points, ${coarse.length} bounce points, ${verts.length} vertices in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
} else {
  const { k, n, res } = workerData as { k: number; n: number; res: Record<string, Float32Array> };
  const pos: number[] = [], alb: [number, number, number][] = [];
  for (const { geometry: g, look } of parts) { const p = g.attributes.position, ix = g.index; for (let i = 0; i < (ix ?? p).count; i++) { const v = ix ? ix.getX(i) : i; pos.push(p.getX(v), p.getY(v), p.getZ(v)); if (i % 3 === 0) alb.push(ALBEDO[look]); } }
  const geo = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)), skyAt = LIGHTS.window.at[0];
  const bvh = new MeshBVH(geo, { indirect: true }), ray = new T.Ray(), F = T.DoubleSide, rand = Math.random;
  const v = () => new T.Vector3(), tmp = v(), L = v(), to = v(), workN = v().fromArray(LIGHTS.work.look).sub(v().fromArray(LIGHTS.work.at)).normalize(), workU = v().crossVectors(workN, v().set(0, 1, 0)).normalize(), workV = v().crossVectors(workU, workN);
  const blocked = (p: T.Vector3, dir: T.Vector3, far: number) => { ray.origin.copy(p); ray.direction.copy(dir); return !!bvh.raycastFirst(ray, F, 0.0005, far); };
  /** Light arriving straight from source s at p, divided by pi is left to the shader. */
  const direct = (s: number, p: T.Vector3, nn: T.Vector3, u1: number, u2: number, out: Float64Array, o: number, gain: number, albedo?: number[]) => {
    let e: number, c: readonly number[];
    if (s === 0) { const w = LIGHTS.window; to.set(skyAt - 0.005, w.at[1] + (u1 - 0.5) * w.size[1], w.at[2] + (u2 - 0.5) * w.size[0]); L.copy(to).sub(p); const d2 = L.lengthSq(); L.normalize(); const cl = L.x; if (cl <= 0) return; e = cl * w.size[0] * w.size[1] / Math.max(d2, 0.02); c = w.color; }
    else if (s < 3) { const w = s === 1 ? LIGHTS.lamp1 : LIGHTS.lamp2, z = 2 * u1 - 1, a = 6.2832 * u2, q = Math.sqrt(1 - z * z); to.set(w.at[0] + 0.036 * q * Math.cos(a), w.at[1] + 0.036 * z, w.at[2] + 0.036 * q * Math.sin(a)); L.copy(to).sub(p); const d2 = L.lengthSq(); L.normalize(); e = 1 / Math.max(d2, albedo ? 0.09 : 0.006); c = w.color; }
    else { const w = LIGHTS.work; to.fromArray(w.at).addScaledVector(workU, (u1 - 0.5) * w.size[0]).addScaledVector(workV, (u2 - 0.5) * w.size[1]); L.copy(to).sub(p); const d2 = L.lengthSq(); L.normalize(); const cl = -L.dot(workN); if (cl <= 0) return; e = cl ** 1.5 / d2; c = w.color; }
    const cos = L.dot(nn); if (cos <= 0) return;
    if (blocked(p, L, to.distanceTo(p) - 0.004)) return;
    for (let i = 0; i < 3; i++) out[o + i] += e * cos * c[i] * gain * (albedo ? albedo[i] : 1);
  };
  const reflect = (p: T.Vector3, nn: T.Vector3, u1: number, u2: number) => { const r = Math.sqrt(u1), a = 6.2832 * u2, up = Math.abs(nn.y) < 0.9 ? tmp.set(0, 1, 0) : tmp.set(1, 0, 0), t = v().crossVectors(up, nn).normalize(), b = v().crossVectors(nn, t); return t.multiplyScalar(r * Math.cos(a)).addScaledVector(b, r * Math.sin(a)).addScaledVector(nn, Math.sqrt(1 - u1)).normalize(); };
  const gather = (P: Point, out: Float64Array) => {
    const side = Math.ceil(Math.sqrt(PATHS));
    for (let i = 0; i < side * side; i++) {
      let p = P.p, nn = P.n; const w = [1, 1, 1];
      for (let b = 0; b < BOUNCES; b++) {
        const d = reflect(p, nn, b ? rand() : ((i % side) + rand()) / side, b ? rand() : (Math.floor(i / side) + rand()) / side);
        ray.origin.copy(p); ray.direction.copy(d); const hit = bvh.raycastFirst(ray, F, 0.0005, 20); if (!hit) break;
        const q = hit.point.clone(), m = hit.face!.normal.clone(); if (m.dot(d) > 0) m.negate(); q.addScaledVector(m, 0.002);
        const a = Math.abs(q.x) > ROOM.w / 2 - 0.01 || q.z < 0.01 ? (alb[hit.faceIndex!] === ALBEDO.wall && q.y < WALL_BAND.y ? WALL_BAND.lower : alb[hit.faceIndex!]) : alb[hit.faceIndex!];
        for (let c = 0; c < 3; c++) w[c] *= a[c];
        // Radiance leaving q is albedo * E / pi; cosine sampling multiplies by pi again.
        for (let s = 0; s < 4; s++) direct(s, q, m, rand(), rand(), out, s * 3, 1 / (side * side), w);
        p = q; nn = m;
      }
    }
  };
  const all = points();
  for (const [name, pts] of Object.entries(all)) for (let i = k; i < pts.length; i += n) {
    const out = new Float64Array(12), P = pts[i];
    if (name !== 'coarse') { const side = Math.ceil(Math.sqrt(DIRECT)); for (let s = 0; s < 4; s++) for (let j = 0; j < side * side; j++) direct(s, P.p, P.n, ((j % side) + rand()) / side, (Math.floor(j / side) + rand()) / side, out, s * 3, 1 / (side * side)); }
    if (name !== 'fine') gather(P, out);
    res[name].set(out, i * 12);
  }
  parentPort!.postMessage(NAMES.length);
}
