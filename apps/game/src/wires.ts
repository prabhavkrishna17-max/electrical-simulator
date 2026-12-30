import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Colour } from './levels';

/** PVC insulation, as in render/board.py. */
export const PVC: Record<Colour, number> = { L: 0xb51219, N: 0x151518, E: 0x0b7236, R: 0xb51219, Y: 0xe0a80c, B: 0x1450b4 };
export const pvc = (c: number) =>
  new T.MeshPhysicalMaterial({ color: c, roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.18 });

/** A round flexible wire. Its shape is changed in place, so nothing is thrown away while a finger moves. */
export class Rope {
  readonly mesh: T.Mesh;
  readonly points: T.Vector3[];
  private pos: Float32Array;
  private nor: Float32Array;
  private uv: Float32Array;
  constructor(
    mat: T.Material,
    private n = 36,
    private m = 12,
  ) {
    const g = new T.BufferGeometry(),
      count = (n + 1) * (m + 1),
      idx: number[] = [],
      uv = (this.uv = new Float32Array(count * 2));
    this.pos = new Float32Array(count * 3);
    this.nor = new Float32Array(count * 3);
    this.points = Array.from({ length: n + 1 }, () => new T.Vector3());
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= m; j++) {
        const k = i * (m + 1) + j;
        uv[k * 2] = i / n;
        uv[k * 2 + 1] = j / m;
        if (i < n && j < m) idx.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1);
      }
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new T.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }
  along(c: T.Curve<T.Vector3>) {
    for (let i = 0; i <= this.n; i++) c.getPoint(i / this.n, this.points[i]);
    return this;
  }
  build(r: number) {
    const P = this.points,
      w = this.m + 1;
    let long = 0;
    A.set(0, 0, 1);
    for (let i = 0; i <= this.n; i++) {
      if (i) long += P[i].distanceTo(P[i - 1]);
      for (let j = 0; j < w; j++) this.uv[(i * w + j) * 2] = long;
      B.subVectors(P[Math.min(this.n, i + 1)], P[Math.max(0, i - 1)]).normalize();
      A.addScaledVector(B, -A.dot(B));
      if (A.lengthSq() < 1e-6) A.set(1, 0, 0).addScaledVector(B, -B.x);
      A.normalize();
      C.crossVectors(B, A);
      for (let j = 0; j < w; j++) {
        const a = (j / this.m) * Math.PI * 2,
          c = Math.cos(a),
          s = Math.sin(a),
          k = (i * w + j) * 3,
          x = A.x * c + C.x * s,
          y = A.y * c + C.y * s,
          z = A.z * c + C.z * s;
        this.nor[k] = x;
        this.nor[k + 1] = y;
        this.nor[k + 2] = z;
        this.pos[k] = P[i].x + x * r;
        this.pos[k + 1] = P[i].y + y * r;
        this.pos[k + 2] = P[i].z + z * r;
      }
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.uv.needsUpdate = true;
  }
}
const A = new T.Vector3(),
  B = new T.Vector3(),
  C = new T.Vector3();

export const copper = new T.MeshStandardMaterial({ color: 0xf0a878, metalness: 1, roughness: 0.32 });
/** Twisted copper strands, from `from` to `to` along y. */
export function strands(r: number, from: number, to: number, mat: T.Material = copper) {
  const one = r * 0.36,
    parts: T.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const a0 = (i * Math.PI) / 3,
      q = i === 6 ? 0 : r * 0.62,
      pts = Array.from({ length: 15 }, (_, k) => {
        const u = k / 14,
          a = a0 + ((u * (to - from)) / r) * 0.42;
        return new T.Vector3(q * Math.cos(a), from + (to - from) * u, q * Math.sin(a));
      });
    parts.push(
      new T.TubeGeometry(new T.CatmullRomCurve3(pts), 20, one, 7),
      new T.SphereGeometry(one, 7, 4).translate(pts[14].x, pts[14].y, pts[14].z),
    );
  }
  const m = new T.Mesh(mergeGeometries(parts), mat);
  m.castShadow = true;
  return m;
}
/** The insulating cap over the bare end of a wire that is left over while the power is on. */
export function cap(r: number) {
  const pts = [
      [1.32, -0.13],
      [1.4, -0.11],
      [1.4, -0.05],
      [1.24, -0.03],
      [1.18, 0.36],
      [1.02, 0.45],
      [0.62, 0.5],
      [0, 0.51],
    ].map(([x, y]) => new T.Vector2(x * r, y)),
    m = new T.Mesh(new T.LatheGeometry(pts, 24), nylon);
  m.castShadow = true;
  m.visible = false;
  return m;
}
const nylon = new T.MeshStandardMaterial({ color: 0xe9e4d4, roughness: 0.42, side: T.DoubleSide });
const letters = new Map<string, T.Texture>();
/** The white marker sleeve near the end of a wire, printed with a letter: colour is never the only sign. */
export function sleeve(c: string, r: number) {
  let t = letters.get(c);
  if (!t) {
    const e = document.createElement('canvas'),
      g = e.getContext('2d')!;
    e.width = 384;
    e.height = 128;
    g.fillStyle = '#f3f1ea';
    g.fillRect(0, 0, 384, 128);
    g.fillStyle = '#16161a';
    g.font = '700 92px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) g.fillText(c, 48 + i * 96, 68);
    t = new T.CanvasTexture(e);
    t.colorSpace = T.SRGBColorSpace;
    t.wrapS = T.RepeatWrapping;
    t.anisotropy = 4;
    letters.set(c, t);
  }
  const h = Math.max(0.34, r * 3),
    pts = [
      [0.98, -h / 2],
      [1.16, -h / 2 + 0.015],
      [1.2, -h / 2 + 0.04],
      [1.2, h / 2 - 0.04],
      [1.16, h / 2 - 0.015],
      [0.98, h / 2],
    ].map(([x, y]) => new T.Vector2(x * r, y));
  const g = new T.LatheGeometry(pts, 28),
    m = new T.Mesh(g, new T.MeshStandardMaterial({ map: t, roughness: 0.55 })),
    uv = g.attributes.uv,
    p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + 0.625, (p.getY(i) + h / 2) / h);
  m.castShadow = true;
  return m;
}

/** A soft glint that runs along a wire while current flows in it. `uv.x` is the length along the wire. Between two glints the wire keeps its own colour. */
export const flowing = () =>
  new T.ShaderMaterial({
    uniforms: { at: { value: 0 }, k: { value: 0 }, tint: { value: new T.Color().setRGB(1, 0.8, 0.46, T.LinearSRGBColorSpace) } },
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: T.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader:
      'varying float x;varying vec3 n,e;void main(){x=uv.x;vec4 q=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-q.xyz;gl_Position=projectionMatrix*q;}',
    fragmentShader:
      'varying float x;varying vec3 n,e;uniform float at,k;uniform vec3 tint;void main(){float f=fract((x-at)/1.25)-.5,c=max(dot(normalize(n),normalize(e)),0.);gl_FragColor=vec4(tint*k*(.62*pow(c,3.)+.1*c)*exp(-f*f*52.),1.);}',
  });
