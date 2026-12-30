import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BOARD, type Level, type Plate } from './levels';

/** The parts of a board that move: levers, switches, buttons, handles and little lamps. Everything else is in the photograph (render/board.py). */
export interface Handle {
  /** `power 0`, `power 1`: the levers of the breakers. Otherwise a word from the state of the board. */ id: string;
  /** Where it is, from 0 to 1. */ now: number;
  set(v: number): void;
}
export interface Lamp {
  /** On the street's side or on the generator's. */ side: boolean;
  now: number;
  set(k: number): void;
}
export interface Gear {
  group: T.Group;
  handles: Handle[];
  lamps: Lamp[];
}

const { lerp } = T.MathUtils,
  { box: BOX } = BOARD;
/** Breakers of each box: middle and width of the lever. The same numbers as in render/board.py. */
const LEVERS: Record<Level['box'], [number, number][]> = {
  one: [[0, 0.52]],
  pair: [
    [-0.72, 0.52],
    [0.38, 0.52],
  ],
  three: [[-0.17, 1.5]],
  battery: [],
};
const NEONS: Record<Level['box'], [number, number, number, number][]> = {
  one: [[1.06, 0.87, 0.1, 0xff3a10]],
  pair: [[1.2, 0.87, 0.1, 0xff3a10]],
  three: [
    [1.2, 1.08, 0.08, 0xff2a10],
    [1.2, 0.75, 0.08, 0xffc21a],
    [1.2, 0.42, 0.08, 0x2a62ff],
  ],
  battery: [],
};
/** The key beside the lorry's batteries, and the place on the plate a finger has to press. */
export const KEY = [-2.35, 0.66] as const;
export const pressAt = ({ kind, at: [x, y] }: Plate): [number, number, number] =>
  kind === 'guard' ? [x + 0.42, y - 0.06, 0.45] : kind === 'change' ? [x, y - 0.12, 0.6] : [x, y, 0.6];

export function makeGear(lv: Level, haze: (colour: number, size: number) => T.Sprite): Gear {
  const group = new T.Group(),
    handles: Handle[] = [],
    lamps: Lamp[] = [];
  const paint = (color: number, roughness = 0.4) =>
    new T.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  const dark = paint(0x33363c, 0.38),
    pale = new T.MeshPhysicalMaterial({ color: 0xdde0e4, roughness: 0.4, clearcoat: 0.2, clearcoatRoughness: 0.2 }),
    white = new T.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.6 });
  const mesh = (g: T.BufferGeometry, m: T.Material) => {
    const o = new T.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    return o;
  };
  const block = (w: number, h: number, d: number, m: T.Material, r = 0.06) => mesh(new RoundedBoxGeometry(w, h, d, 4, r), m);
  const add = (id: string, o: T.Object3D, set: (v: number) => void) => {
    group.add(o);
    handles.push({ id, now: 0, set });
    set(0);
  };
  /** A breaker's lever: down is off, up is on. */
  const lever = (id: string, x: number, y: number, z: number, wide: number, from = 0.62) => {
    const g = new T.Group(),
      knob = block(wide, 0.2, 0.42, dark),
      line = new T.Mesh(new T.BoxGeometry(wide * 0.65, 0.03, 0.01), white);
    knob.position.z = 0.17;
    line.position.set(0, 0, 0.381);
    g.add(knob, line);
    for (const y of [-1, 0, 1])
      for (const side of [-1, 1]) {
        const rib = new T.Mesh(new RoundedBoxGeometry(wide * 0.77, 0.03, 0.03, 2, 0.012), dark);
        rib.position.set(0, side * 0.1, 0.24 + y * 0.055);
        g.add(rib);
      }
    g.position.set(x, y, z);
    add(id, g, (v) => {
      g.rotation.x = lerp(from, -from, v);
    });
  };
  /** A handle that turns between two marks, seen from the front. */
  const turning = (id: string, x: number, y: number, z: number, long: number, half: number, colour: number) => {
    const g = new T.Group(),
      m = paint(colour),
      bar = block(long * 0.27, long, 0.26, m, 0.07),
      hub = mesh(new T.CylinderGeometry(long * 0.24, long * 0.27, 0.16, 40), m),
      line = new T.Mesh(new T.BoxGeometry(0.045, long * 0.3, 0.01), white);
    hub.rotation.x = Math.PI / 2;
    bar.position.z = 0.12;
    line.position.set(0, long * 0.3, 0.252);
    g.add(hub, bar, line);
    g.position.set(x, y, z);
    add(id, g, (v) => {
      g.rotation.z = lerp(half, -half, v);
    });
  };

  LEVERS[lv.box].forEach(([x, wide], i) => lever(`power ${i}`, BOX.at[0] + x, BOX.at[1] - 0.02, 0.86, wide));
  if (lv.box === 'battery') turning('power 0', KEY[0], KEY[1], 0.5, 0.62, 0.69, 0xb3161c);
  for (const p of lv.plates) {
    const [x, y] = p.at;
    if (p.kind === 'rocker') {
      const r = mesh(rockerShape(), pale);
      if (lv.plates.length < 2) {
        // only a one-way switch has a red line: it shows when the power is on
        const red = new T.Mesh(new T.PlaneGeometry(0.42, 0.05), new T.MeshStandardMaterial({ color: 0xb8261c, roughness: 0.5 }));
        red.position.set(0, 0.42, 0.176);
        r.add(red);
      }
      r.position.set(x, y, 0.3);
      add(p.id, r, (v) => {
        r.rotation.x = lerp(-0.17, 0.17, v);
      });
    } else if (p.kind === 'stop') {
      const head = mesh(
        new T.LatheGeometry(
          [
            [0.24, -0.16],
            [0.24, 0],
            [0.42, 0.02],
            [0.47, 0.07],
            [0.475, 0.13],
            [0.44, 0.21],
            [0.34, 0.27],
            [0.18, 0.305],
            [0, 0.315],
          ].map(([a, b]) => new T.Vector2(a, b)),
          56,
        ),
        new T.MeshPhysicalMaterial({ color: 0xc2121a, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
      );
      head.rotation.x = Math.PI / 2;
      add(p.id, head, (v) => head.position.set(x, y, lerp(0.68, 0.56, v)));
    } else if (p.kind === 'guard') {
      lever('open', x - 0.4, y - 0.06, 0.24, 0.46, -0.62); // it stands up as long as nothing has leaked
      const b = block(0.37, 0.37, 0.22, paint(0x1d58b0), 0.05);
      add('test', b, (v) => b.position.set(x + 0.42, y - 0.06, lerp(0.4, 0.32, v)));
    } else turning(p.id, x, y - 0.12, 0.49, 0.92, 0.735, 0x1c1d20);
  }
  const neon = (x: number, y: number, z: number, r: number, colour: number, side: boolean) => {
    const c = new T.Color(colour),
      m = new T.MeshPhysicalMaterial({
        color: c.clone().multiplyScalar(0.3),
        roughness: 0.2,
        clearcoat: 1,
        emissive: c,
        emissiveIntensity: 0,
      }),
      o = new T.Mesh(new T.SphereGeometry(r, 20, 12), m),
      glow = haze(colour, r * 11);
    o.scale.z = 0.6;
    o.position.set(x, y, z);
    glow.position.set(x, y, z + 0.08);
    group.add(o, glow);
    lamps.push({
      side,
      now: 0,
      set(k) {
        m.emissiveIntensity = k * 5;
        glow.material.opacity = k * 0.55;
      },
    });
  };
  for (const [x, y, r, colour] of NEONS[lv.box]) neon(x, y, 1.02, r, colour, false);
  if (lv.side) neon(lv.side[0], lv.side[1] + 0.27, 0.82, 0.1, 0x37e06a, true);
  return { group, handles, lamps };
}
export const forget = (g: Gear) =>
  g.group.traverse((o) => {
    if (o instanceof T.Mesh) {
      (o.geometry as T.BufferGeometry).dispose();
      for (const m of [o.material].flat() as T.Material[]) m.dispose();
    }
    if (o instanceof T.Sprite) o.material.dispose();
  });

/** A rocker is hollow in the middle: its two halves lean a little. Its edges are round, so they catch the light. */
function rockerShape() {
  const g = new RoundedBoxGeometry(0.67, 0.94, 0.3, 6, 0.05),
    p = g.attributes.position,
    n = g.attributes.normal,
    v = new T.Vector3();
  for (let i = 0; i < p.count; i++)
    if (p.getZ(i) > 0.08) {
      const y = p.getY(i) / 0.47;
      p.setZ(i, p.getZ(i) + 0.05 * y * y);
      v.fromBufferAttribute(n, i);
      v.y -= 0.213 * y * v.z;
      v.normalize();
      n.setXYZ(i, v.x, v.y, v.z);
    }
  return g;
}
