import * as T from 'three';
import { forget, makeGear, type Gear } from './gear';
import { BOARD, type Level, type Placed, type Place, type Result, type State } from './levels';
import type { Room } from './labs';
import { blocks, ground, makeLying, mouth, mouths, N, seat, settle, TIP, type Block, type Lying } from './lay';
import { FILL, Photo, TALL, type Shot, type View } from './photo';
import { cap, flowing, pvc, PVC, Rope, sleeve, strands } from './wires';
import { DRUM, STEP } from './sound';
import { Sparks } from './sparks';
import { Town } from './town';
import type { Kit, Point, Toy } from './toy';

// The camera, seen from the board, in board units. render/board.py took the photographs with the same numbers.
const AIM = 4.83,
  FAR = 0.36 / 0.0277,
  LEAN = (12 * Math.PI) / 180,
  HALF = Math.tan((28 * Math.PI) / 180),
  NEAR = 1,
  END = 80;
const { box: BOX, row: ROW, side: SIDE } = BOARD,
  { clamp, lerp, smoothstep } = T.MathUtils;
/** How each machine wakes up: 0 is dark, 1 is full light, by seconds since the power came. */
const tube = (t: number) =>
    t < 0.07 ? 0.6 : t < 0.22 ? 0.02 : t < 0.3 ? 0.45 : t < 0.52 ? 0.05 : t < 0.6 ? 0.85 : t < 0.68 ? 0.3 : 1,
  soft = (s: number) => (t: number) => 1 - Math.exp(-t / s);
const CLOSE: Partial<Record<Room, [number, number]>> = {
  lab: [0.68, -0.26],
  through: [0.68, -0.26],
  broken: [0.68, -0.26],
  birds: [0.76, 0.24],
  crank: [0.84, -0.07],
  yard: [0.66, 0.12],
};
const WAKE: Record<Place, (t: number) => number> = {
  bulb: soft(0.07),
  fan: tube,
  tv: (t) => (t < 0.5 ? 0.15 * soft(0.2)(t) : 0.15 + 0.85 * soft(0.18)(t - 0.5)),
  street: (t) => (t < 0.9 ? tube(t) * 0.45 : 0.45 + 0.55 * soft(0.5)(t - 0.9)),
  wash: tube,
  lights: soft(0.1),
  sound: (t) => (t < 0.25 ? 0.4 : t < 0.5 ? 0.75 : 1),
  pump: soft(0.09),
  cooler: tube,
  wheel: (t) => Math.min(1, Math.floor(t * 9) / 7),
  temple: soft(0.1),
  farm: soft(0.25),
  stairs: soft(0.07),
  tea: tube,
  lorry: soft(0.09),
  bath: tube,
  clinic: tube,
  factory: soft(0.3),
  mill: soft(0.1),
  // the big lamps need a moment
  stadium: (t) => 0.25 * soft(0.1)(t) + 0.75 * soft(0.55)(Math.max(0, t - 0.25)),
};
/** The speakers shake with the drum that sound.ts plays. */
const thump = (t: number) => {
  const k = (t / STEP) % 16;
  let last = 99;
  for (const h of DRUM) {
    const d = (k - h + 16) % 16;
    if (d < last) last = d;
  }
  return Math.exp(-last * STEP * 11);
};

interface Cable {
  id: string;
  r: number;
  lie: Lying;
  rest: T.Vector3;
  pos: T.Vector3;
  vel: T.Vector3;
  aim: T.Vector3;
  tip: T.Group;
  cap: T.Mesh;
  mark: T.Mesh;
  rope: Rope;
  glow: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  mat: T.MeshPhysicalMaterial;
  tilt: number;
  lean: number;
  /** How far each point is lifted by what lies under it. */ lift: Float64Array;
  amps: number;
}

export function makeStage(canvas: HTMLCanvasElement, calm: boolean) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFShadowMap;
  gl.toneMapping = T.AgXToneMapping;
  gl.info.autoReset = true;
  const black = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  black.needsUpdate = true;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(),
    photo = new Photo(black),
    sparks = new Sparks(),
    town = new Town(photo, calm),
    pm = new T.PMREMGenerator(gl);
  cam.position.set(0, AIM - FAR * Math.sin(LEAN), FAR * Math.cos(LEAN));
  cam.rotation.x = LEAN;
  cam.updateMatrixWorld();
  cam.matrixAutoUpdate = false;
  scene.add(photo.mesh, photo.wheel, sparks.mesh);
  const torch = new T.SpotLight(0xfff0d6, 1100, 0, 0.6, 0.35, 2);
  torch.position.set(-7.5, 13.5, 14);
  torch.target.position.set(0.2, 3.4, 0);
  torch.castShadow = true;
  torch.shadow.mapSize.set(2048, 2048);
  torch.shadow.camera.near = 8;
  torch.shadow.camera.far = 34;
  torch.shadow.bias = -0.0006;
  torch.shadow.normalBias = 0.02;
  torch.shadow.radius = 3;
  const room = new T.HemisphereLight(0xffffff, 0x8a6a48, 0),
    spark = new T.PointLight(0xffc890, 0, 14, 2);
  scene.add(torch, torch.target, room, spark);

  // ---------- what is already in the photograph, so that wires can go behind it and throw shadows on it ----------
  const board = new T.Group();
  scene.add(board);
  const hidden = new T.MeshBasicMaterial({ colorWrite: false }),
    shade = new T.ShadowMaterial({ color: 0x0c0603, opacity: 0.6 });
  const solid = (w: number, h: number, d: number, x: number, y: number, z = d / 2) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), hidden);
    m.position.set(x, y, z);
    m.renderOrder = -5;
    board.add(m);
    return m;
  };
  const catcher = new T.Mesh(new T.PlaneGeometry(6.16, 7.35), shade);
  catcher.position.set(0, 3.325, 0.012);
  catcher.receiveShadow = true;
  catcher.renderOrder = 5;
  scene.add(catcher);
  const haze = (c: number, size: number) => {
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: glowTexture(),
        color: c,
        blending: T.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        transparent: true,
        toneMapped: false,
        opacity: 0,
      }),
    );
    s.scale.setScalar(size);
    s.renderOrder = 15;
    return s;
  };
  const soot = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: sootTexture(), transparent: true, depthWrite: false, opacity: 0, toneMapped: false }),
  );
  soot.position.z = 0.02;
  soot.renderOrder = 6;
  scene.add(soot);
  const halo = haze(0xffe2a8, 2.3),
    open = [0, 1, 2, 3, 4].map(() => haze(0xffe2a8, 1.7));
  scene.add(halo, ...open);
  const arcMat = new T.MeshBasicMaterial({
      color: new T.Color(3.2, 3.8, 6),
      toneMapped: false,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
    arcs = [0, 1, 2].map(() => {
      const r = new Rope(arcMat, 14, 5);
      r.mesh.castShadow = false;
      r.mesh.visible = false;
      scene.add(r.mesh);
      return r;
    });

  let cables: Cable[] = [],
    /** From the bottom wire to the top one. */ pile: Cable[] = [],
    parts: Block[] = [],
    still = false,
    awake = 60,
    flow = 0,
    wantFlow = 0,
    run = 0,
    fade = 0,
    busy = true,
    fixed: T.Object3D[] = [],
    lv: Level,
    mode: 'home' | 'wire' | 'lab' | 'town' = 'home',
    toy: Toy | null = null,
    /** The experiment has all its pictures. */ set = false,
    bench = new T.Group(),
    placed: Placed = {},
    held = '',
    over = '',
    gear: Gear | null = null,
    power = false,
    /** How the switches and buttons stand. */ state: State = {},
    /** The breaker that fell because too much hangs on it. */ fell = -1,
    /** Light when the voltage is too low. */ faint = 1,
    live = -1,
    lit = 0,
    wantLit = false,
    dead = 0,
    shake = 0,
    flash = 0,
    burning = -1,
    arcing = 0,
    poke = 0,
    bulbs: number[] = new Array(10).fill(0),
    bulbGoal = 0;
  let size = { w: 1, h: 1 },
    night = 0,
    zoom = 0,
    wantZoom = 0,
    turn = 0,
    envs: { off: T.Texture | null; on: T.Texture | null } = { off: null, on: null };
  const view: View = { e: 1, x: 0, y: 0, asp: 1 },
    V = new T.Vector3(),
    Q = new T.Vector3(),
    wide = () => size.w / size.h > 0.56;

  function setWires() {
    cables.forEach((c) => {
      c.rope.mesh.geometry.dispose();
      scene.remove(c.rope.mesh, c.glow, c.tip, c.mark);
    });
    fixed.forEach((o) => scene.remove(o));
    board.clear();
    cables = [];
    fixed = [];
    parts = blocks(lv);
    still = false;
    const lying = makeLying(lv);
    solid(6.16, 7.35, 0.02, 0, 3.325, -0.02);
    if (lv.box === 'battery') {
      for (const x of [-0.775, 0.775]) solid(1.44, 1.24, 1.02, x, 0.62);
      solid(0.98, 1.12, 0.4, -2.35, 0.7);
    } else solid(BOX.w - 0.06, BOX.h, 0.97, BOX.at[0], BOX.at[1]);
    if (lv.side) solid(SIDE.w, SIDE.h, 0.79, lv.side[0], lv.side[1]);
    for (const p of lv.plates) solid(1.6, 1.48, 0.4, p.at[0], p.at[1]);
    for (const m of mouths(lv)) {
      const [w, h, d, up] = mouth(m.small);
      solid(w, h - up, d, m.at[0], m.at[1] + up + (h - up) / 2);
    }
    // the machine's cable goes over the top of the board
    const row = lv.holes.filter((h) => !h.small).map((h) => h.at[0]),
      over_ = (xs: number[]) => solid(0.44, 0.5, 0.5, xs.reduce((a, b) => a + b, 0) / xs.length, 6.88);
    if (lv.id === 'temple') {
      over_([-2.1, -0.7]);
      over_([0.7, 2.1]);
    } else if (lv.id === 'farm') over_([...row, 1.4]);
    else if (lv.id !== 'tea') over_(lv.id === 'lights' ? [...row].sort((a, b) => a - b).slice(0, 2) : row);
    if (gear) {
      scene.remove(gear.group);
      forget(gear);
    }
    gear = makeGear(lv, haze);
    scene.add(gear.group);
    lv.plugs.forEach((p, i) => {
      const lie = lying[i],
        r = lie.r,
        z = lie.base.z,
        mat = pvc(PVC[p.colour]);
      const cu = strands(r * 0.62, -0.12, 0.44),
        mk = sleeve(p.mark ?? p.colour, r),
        end = new T.Mesh(new T.CylinderGeometry(r * 0.97, r, 0.05, 14), mat);
      end.position.y = -0.1;
      end.castShadow = true;
      const cover = cap(r),
        tip = new T.Group().add(cu, end, cover),
        rope = new Rope(mat, N),
        rest = lie.end.clone(),
        glow = new T.Mesh(rope.mesh.geometry, flowing());
      glow.frustumCulled = false;
      glow.renderOrder = 4;
      // the paper sleeve is drawn after the light, so the light passes under it
      mk.renderOrder = 5;
      mk.traverse((o) => {
        if (o instanceof T.Mesh) for (const m of [o.material].flat() as T.Material[]) m.transparent = true;
      });
      const c: Cable = {
        id: p.id,
        r,
        lie,
        rest,
        pos: rest.clone(),
        vel: new T.Vector3(),
        aim: rest.clone(),
        tip,
        cap: cover,
        mark: mk,
        rope,
        glow,
        mat,
        tilt: (i % 2 ? -1 : 1) * (0.1 + ((i * 0.37) % 1) * 0.16),
        lean: 0,
        lift: new Float64Array(N + 1 + TIP).fill(-1),
        amps: 0,
      };
      if (p.exit === 'small' || p.exit === 'row') {
        const s = strands(r * 0.62, -0.06, 0.24);
        s.position.set(p.base[0], p.base[1], z);
        fixed.push(s);
      }
      if (p.exit === 'above') {
        const [x, y] = p.base,
          s = new Rope(mat, 18).along(
            new T.CatmullRomCurve3(
              [
                [x, y + 0.02, z],
                [x, y + 0.3, z + 0.02],
                [x, 7.0, z + 0.05],
                [x, 7.12, 0],
                [x * 0.98, 7.0, -0.5],
              ].map((q) => new T.Vector3(...(q as [number, number, number]))),
            ),
          );
        s.build(r);
        fixed.push(s.mesh);
      }
      cables.push(c);
      scene.add(rope.mesh, glow, tip, mk);
    });
    pile = [...cables];
    if (fixed.length) scene.add(...fixed);
  }
  /** All wires together: each one rests on the wires under it. */
  function drape(dt: number) {
    for (const c of cables) {
      const w = c.lie;
      w.end.copy(c.pos);
      w.lean = c.lean;
      w.sway = calm ? 0 : c.vel.x;
      w.hole = c.id === held ? '' : (placed[c.id] ?? '');
      w.free = !w.hole && c.id !== held;
      if (w.free) w.end.z = Math.max(w.end.z, ground(c.r));
    }
    settle(
      pile.map((c) => c.lie),
      parts,
    );
    let moving = false;
    const k = calm ? 1 : Math.min(1, dt * 16);
    for (const c of cables) {
      const { pts, z } = c.lie,
        P = c.rope.points,
        L = c.lift,
        last = N + TIP;
      for (let i = 0; i <= last; i++) {
        const want = z[i];
        if (L[i] < 0) L[i] = want;
        const d = (want - L[i]) * k;
        if (Math.abs(want - L[i]) > 0.002) moving = true;
        L[i] += d;
        pts[i].z += L[i] - want;
        if (i <= N) P[i].copy(pts[i]);
      }
      c.rope.build(c.r);
      const a = pts[N],
        b = pts[last];
      c.tip.position.lerpVectors(a, b, 0.1 / 0.54);
      c.tip.quaternion.setFromUnitVectors(UP, V.subVectors(b, a).normalize());
      let i = N,
        far = 0;
      while (i > 1 && far < 0.45) {
        far += P[i].distanceTo(P[i - 1]);
        i--;
      }
      c.mark.position.copy(P[i]);
      c.mark.quaternion.setFromUnitVectors(UP, V.subVectors(P[i + 1], P[i - 1]).normalize()); // the sleeve sits on the wire, however it bends
    }
    return moving;
  }

  // ---------- what the screen shows ----------
  /** When nothing moves, nothing is drawn: that saves the battery. */
  const wake = () => {
    awake = 45;
  };
  let ease = 0,
    slow = 0,
    frames = 0;
  const ratio = () => Math.min(devicePixelRatio, [2, 1.5, 1][ease]);
  /** On a slow phone the picture gets a little softer before it ever stutters. */
  function pace(dt: number) {
    slow += dt;
    if (++frames < 50) return;
    const ms = slow * 20;
    slow = frames = 0;
    if (ms > 30 && ease < 2) {
      ease++;
      gl.setPixelRatio(ratio());
      if (ease === 2) {
        torch.shadow.mapSize.set(1024, 1024);
        torch.shadow.map?.dispose();
        torch.shadow.map = null;
      }
    }
  }
  function look() {
    const asp = size.w / size.h,
      low = asp > 1.2 && size.h < 560;
    // half the height that is seen, and its middle. A phone held sideways comes closer to what matters
    const [half, mid] =
      mode === 'home' || mode === 'town'
        ? asp > 1
          ? [0.86, 0.08]
          : [1, 0]
        : !low
          ? [1, 0]
          : mode === 'wire'
            ? [0.8, 0.09]
            : (CLOSE[toy!.room] ?? [1, 0]);
    view.asp = asp;
    view.e = Math.min(half, 2.2 / asp);
    view.y = mid;
    const z = smoothstep(zoom, 0, 1),
      e = view.e * (1 - 0.2 * z),
      y = Math.min(1 - e, view.y + 0.2 * z);
    view.e = e;
    view.y = y;
    view.x = mode === 'wire' && (lv?.id === 'pump' || lv?.id === 'bath') ? z * clamp(TALL - e * asp, 0, 0.16) : 0;
    photo.view(view); // the water falls at the right edge of the picture
    const q = NEAR * HALF;
    cam.projectionMatrix.makePerspective(q * (view.x - e * asp), q * (view.x + e * asp), q * (y + e), q * (y - e), NEAR, END);
    if (shake > 0 && !calm) {
      cam.projectionMatrix.elements[8] += (Math.random() - 0.5) * 0.02 * shake;
      cam.projectionMatrix.elements[9] += (Math.random() - 0.5) * 0.02 * shake;
    }
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  const where = (x: number, y: number, z = 0.44) => {
    V.set(x, y, z).project(cam);
    return { x: ((V.x + 1) / 2) * size.w, y: ((1 - V.y) / 2) * size.h };
  };
  /** The point of the board under a point of the screen. */
  const point = (px: number, py: number, z = 0.44): Point => {
    V.set((px / size.w) * 2 - 1, 1 - (py / size.h) * 2, 0.5)
      .unproject(cam)
      .sub(cam.position);
    const k = (z - cam.position.z) / V.z;
    return { x: cam.position.x + V.x * k, y: cam.position.y + V.y * k };
  };
  const holeAt = (id: string) => lv.holes.find((h) => h.id === id)!;
  function blast(x: number, y: number, z: number, k: number) {
    V.set(x, y, z).project(cam);
    flash = k;
    photo.blast(k, V.x * view.e * view.asp + view.x, V.y * view.e + view.y);
    spark.position.set(x, y, z + 1);
  }
  const shot = (): Shot => (mode === 'home' || mode === 'town' ? 'home' : mode === 'lab' ? toy!.room : lv.id);
  /** What an experiment may use of the stage. */
  function kit(group: T.Group): Kit {
    const add = <O extends T.Object3D>(o: O, x = 0, y = 0, z = 0) => {
      o.position.set(x, y, z);
      group.add(o);
      return o;
    };
    return {
      calm,
      photo,
      group,
      sparks,
      haze: (c, d) => add(haze(c, d)),
      hide(g, x, y, z) {
        const m = add(new T.Mesh(g, hidden), x, y, z);
        m.renderOrder = -5;
        return m;
      },
      shade(w, h, x, y, z) {
        const m = add(new T.Mesh(new T.PlaneGeometry(w, h), shade), x, y, z);
        m.receiveShadow = true;
        m.renderOrder = 5;
      },
      // the photographs were taken with the camera that stands here
      onPhoto(x, y, z = 0) {
        V.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
        return { x: V.x / -V.z / HALF, y: V.y / -V.z / HALF };
      },
      where,
      point,
      screen: (s) => ({
        x: ((s.x - view.x) / (view.e * view.asp) + 1) * 0.5 * size.w,
        y: (1 - (s.y - view.y) / view.e) * 0.5 * size.h,
      }),
      spot: (px, py) => ({
        x: ((px / size.w) * 2 - 1) * view.e * view.asp + view.x,
        y: (1 - (py / size.h) * 2) * view.e + view.y,
      }),
      async card(name, half, order) {
        const c = await photo.card(name, half, order);
        group.add(c.mesh);
        return c;
      },
      blast,
      shake(k) {
        shake = Math.max(shake, k);
      },
    };
  }
  function putAway() {
    toy = null;
    set = false;
    bench.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as T.Material[]) if (m !== hidden && m !== shade) m.dispose();
    });
    scene.remove(bench);
    bench = new T.Group();
  }
  async function pictures(more?: () => Promise<void>) {
    const my = ++turn;
    canvas.style.transition = 'none';
    canvas.style.opacity = '0';
    try {
      await photo.show(shot(), mode === 'wire' ? night : 0, wide());
      if (my === turn) await more?.();
    } catch (e) {
      console.error(e);
    }
    if (my !== turn) return; // even without a picture the wires must be seen
    for (const k of ['off', 'on'] as const) {
      envs[k]?.dispose();
      envs[k] = photo.env[k] ? pm.fromEquirectangular(photo.env[k]!).texture : null;
    }
    scene.environment = envs.off;
    wake();
    frames = slow = 0;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        canvas.style.transition = calm ? 'none' : 'opacity .45s';
        canvas.style.opacity = '1';
      }),
    );
  }

  // Android may take the graphics memory away while the game is in the background.
  canvas.addEventListener('webglcontextrestored', () => {
    still = false;
    torch.shadow.map?.dispose();
    torch.shadow.map = null;
    if (mode === 'town') wake();
    else void pictures();
  });

  return {
    calm,
    resize(w: number, h: number) {
      wake();
      const was = wide();
      size = { w, h };
      gl.setPixelRatio(ratio());
      gl.setSize(w, h, false);
      town.resize(w, h);
      look();
      if (mode !== 'town' && was !== wide() && turn) void pictures();
    },
    /** The first screen: a house in the evening, with one bulb burning for every finished place. */
    lobby(done: number, fresh: boolean) {
      putAway();
      mode = 'home';
      wantFlow = flow = 0;
      wake();
      night = 0;
      live = -1;
      lit = zoom = wantZoom = 0;
      wantLit = power = false;
      sparks.clear();
      bulbGoal = done;
      bulbs = bulbs.map((_, i) => (i < done - (fresh ? 1 : 0) ? 1 : 0));
      dead = 0;
      look();
      void pictures();
    },
    /** The street of the night game. It is drawn by town.ts. */
    town,
    async street() {
      if (mode === 'town') return;
      putAway();
      mode = 'town';
      wantLit = power = false;
      live = burning = fell = -1;
      lit = flash = shake = arcing = 0;
      sparks.clear();
      const my = ++turn;
      canvas.style.transition = 'none';
      canvas.style.opacity = '0';
      try {
        await town.load();
      } catch (e) {
        console.error(e);
      }
      if (my !== turn) return;
      wake();
      frames = slow = 0;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          canvas.style.transition = calm ? 'none' : 'opacity .45s';
          canvas.style.opacity = '1';
        }),
      );
    },
    load(level: Level, order: number) {
      wantFlow = flow = fade = 0;
      wake();
      putAway();
      mode = 'wire';
      lv = level;
      night = order;
      placed = {};
      held = over = '';
      power = wantLit = false;
      state = {};
      faint = 1;
      live = burning = fell = -1;
      lit = flash = arcing = zoom = wantZoom = 0;
      sparks.clear();
      (soot.material as T.MeshBasicMaterial).opacity = 0;
      setWires();
      look();
      void pictures();
    },
    /** An experiment: its own picture, and everything it moves. */
    async lab(make: (k: Kit) => Toy) {
      putAway();
      mode = 'lab';
      wantLit = power = false;
      wantFlow = flow = night = 0;
      live = burning = fell = -1;
      lit = flash = shake = arcing = zoom = wantZoom = 0;
      sparks.clear();
      scene.add(bench);
      const mine = (toy = make(kit(bench)));
      look();
      wake();
      await pictures(async () => {
        await mine.load();
        if (toy === mine) set = true;
      });
      // the phone was turned while the picture was on its way
      if (toy === mine && !set)
        try {
          await mine.load();
          if (toy === mine) set = true;
          wake();
        } catch (e) {
          console.error(e);
        }
    },
    /** Fetch the next place while the player is busy with this one. */
    soon(id: Shot, order: number) {
      void photo.ready(id, order, wide());
    },
    place(p: Placed) {
      placed = { ...p };
      still = false;
      wake();
    },
    /** Put the plugs where they are at once, as somebody left them. */
    settled(p: Placed) {
      placed = { ...p };
      still = false;
      wake();
      for (const c of cables) {
        c.pos.copy(p[c.id] ? seat(holeAt(p[c.id])) : c.rest);
        c.vel.set(0, 0, 0);
        c.lift.fill(-1);
      }
    },
    /** How the switches stand now, and the current in each wire: light runs along the ones that carry it. */
    now(to: State, amps: Record<string, number>) {
      state = to;
      for (const c of cables) c.amps = amps[c.id] ?? 0;
      wantFlow = 1;
      fade = to.open ? 0.35 : 0;
      run = 0;
      wake();
    },
    /** The machine starts, or stops. */
    machine(on: boolean) {
      if (on && !wantLit) live = 0;
      if (!on) live = -1;
      wantLit = on;
      wake();
    },
    hold(id: string, x?: number, y?: number) {
      held = id;
      still = false;
      wake();
      if (id && x !== undefined) cables.find((q) => q.id === id)!.aim.set(x, y!, 1.15);
    },
    lift(id: string) {
      held = id;
      still = false;
      wake();
      pile.sort((a, b) => +(a.id === id) - +(b.id === id));
      const c = cables.find((q) => q.id === id);
      if (c) c.aim.set(c.pos.x, c.pos.y, 1.15);
    },
    hover(id: string) {
      over = id;
    },
    /** Pointer position on the board. */
    point,
    screen: where,
    plugAt: (id: string) => cables.find((c) => c.id === id)!.pos,
    power(on: boolean) {
      power = on;
      for (const c of cables) c.cap.visible = on && !placed[c.id]; // no bare end is left hanging on a live board
      wake();
    },
    /** Draw again even if nothing seems to move. */
    wake,
    /** What the player sees at the end. `runs`: the machine is running now. `breaker`: the one that carries too much. */
    outcome(r: Result, runs: boolean, breaker = -1) {
      const cell = lv.box === 'battery',
        top = Q.set(cell ? 0 : lv.holes[0].at[0] * 0.5, cell ? 1.5 : ROW + 0.1, cell ? 0.9 : 0.7),
        guard = lv.plates.find((p) => p.kind === 'guard');
      photo.back = r === 'back';
      photo.weak = r === 'weak';
      faint = r === 'weak' ? 0.5 : 1;
      if (runs || r === 'weak') {
        if (!wantLit) live = 0;
        wantLit = true;
        wantZoom = r === 'win' && !calm ? 1 : 0;
      } else if (r !== 'pop') {
        wantLit = false;
        live = -1;
      }
      if (r === 'boom') {
        shake = 1;
        blast(top.x, top.y, top.z, 1.6);
        sparks.spray(top, calm ? 12 : 90, { speed: 9, life: 0.8, size: 1.5, up: -0.1 });
        sparks.smoke(top, 16, { size: 2.2, life: 2.6, rise: 1.3, dark: 0.2, spread: 0.9 });
        soot.position.set(top.x, top.y - 0.3, 0.02);
        soot.scale.setScalar(4.2);
        (soot.material as T.MeshBasicMaterial).opacity = 0.92;
      }
      if (r === 'trip') {
        shake = 0.25;
        const [x, y, z] = guard ? [guard.at[0] - 0.4, guard.at[1], 0.6] : [BOX.at[0], BOX.at[1], 1.1];
        blast(x, y, z, 0.35);
        sparks.spray(Q.set(x, y, z + 0.1), 16, { speed: 5, life: 0.4, size: 0.8 });
      }
      if (r === 'zap') {
        shake = 0.8;
        arcing = calm ? 0.2 : 1.5;
        blast(top.x, ROW + 1, 0.8, 0.8);
      }
      if (r === 'burn') {
        burning = 0;
        shake = 0.15;
      }
      if (r === 'pop') {
        // one bright moment, then the lamps are gone
        wantLit = false;
        lit = 1.35;
        live = -1;
        shake = 0.3;
        flash = 0.7;
        photo.blast(flash, 0, 0.6);
      }
      if (r === 'over') {
        fell = breaker;
        shake = 0.12;
      }
      power = runs || r === 'weak' || r === 'over' || r === 'pop' || r === 'cut' || !!(guard && r === 'trip');
      dead = 0;
      still = false;
      wake();
      if (!runs && r !== 'weak') fade = r === 'over' || r === 'pop' ? 0.3 : 1.5;
    },
    calmDown() {
      wantFlow = 0;
      still = false;
      wake();
      wantLit = power = false;
      state = {};
      faint = 1;
      live = burning = fell = -1;
      arcing = 0;
      wantZoom = 0;
      (soot.material as T.MeshBasicMaterial).opacity *= 0.55;
      for (const c of cables) {
        c.cap.visible = false;
        c.mat.emissiveIntensity = 0;
        c.mat.color.set(PVC[lv.plugs.find((p) => p.id === c.id)!.colour]);
      }
    },
    /** One picture. */
    tick(t: number, dt: number) {
      if (mode === 'town') {
        town.tick(t, dt);
        pace(dt);
        gl.render(town.scene, town.cam);
        return;
      }
      busy =
        shake > 0 ||
        flash > 0 ||
        Math.abs(wantZoom - zoom) > 0.002 ||
        live >= 0 ||
        burning >= 0 ||
        arcing > 0 ||
        !!held ||
        sparks.busy ||
        (mode === 'home' && bulbs.some((b, i) => b !== +(i < bulbGoal))) ||
        (mode !== 'lab' && lit > 0 && !wantLit);
      if (fade > 0 && (fade -= dt) <= 0) wantFlow = 0;
      shake = Math.max(0, shake - dt * 1.9);
      flash = Math.max(0, flash * Math.exp(-dt * 9) - dt * 0.05);
      zoom = clamp(zoom + (wantZoom - zoom) * Math.min(1, dt * 1.6), 0, 1);
      look();
      if (set && toy) {
        if (toy.tick(t, dt)) busy = true;
        lit = toy?.lit ?? 0;
      }
      if (live >= 0) live += dt;
      const goal = wantLit ? faint * (calm ? 1 : WAKE[lv.id](live)) : 0;
      if (mode !== 'lab') lit = wantLit ? lerp(lit, goal, Math.min(1, dt * 40)) : Math.max(0, lit - dt * 5);
      const wiring = mode === 'wire',
        beat = lv && wiring && lv.id === 'sound' && live > 0 && !calm ? thump(live) : 0;
      if (mode === 'home') {
        dead += dt;
        bulbs = bulbs.map((b, i) =>
          i < bulbGoal
            ? calm
              ? 1
              : i === bulbGoal - 1 && b < 1
                ? dead < 0.9
                  ? 0
                  : dead > 1.7
                    ? 1
                    : tube(dead - 0.9) * 0.98
                : 1
            : 0,
        );
        photo.bulbs(bulbs);
      }
      photo.blast(flash, photo.mesh.material.uniforms.flashAt.value.x, photo.mesh.material.uniforms.flashAt.value.y);
      spark.intensity = flash * 260;
      photo.tick(t, dt, beat ? lit * (0.8 + 0.2 * beat) : lit, wantLit ? live : -1, beat, calm);
      torch.visible = room.visible = wiring || toy?.room === 'lab';
      for (const o of [
        board,
        catcher,
        ...(gear ? [gear.group] : []),
        soot,
        halo,
        ...open,
        ...fixed,
        ...cables.flatMap((c) => [c.rope.mesh, c.tip, c.mark]),
      ])
        o.visible = wiring;
      if (!wiring) for (const c of cables) c.glow.visible = false;
      photo.wheel.visible = wiring && lv.id === 'wheel';
      if (mode === 'lab') {
        if (scene.environment !== envs.off) scene.environment = envs.off;
        shade.opacity = 0.6;
        room.intensity = 0;
      }
      if (wiring) {
        const fill = FILL[lv.id] ?? [0, 0, 0];
        room.color.setRGB(...(fill as [number, number, number]));
        room.intensity = lit * 3.2;
        const on = lit > 0.5 && envs.on;
        if (scene.environment !== (on ? envs.on : envs.off)) scene.environment = on ? envs.on : envs.off;
        shade.opacity = 0.66 - 0.22 * lit;
        const l = Math.min(1, dt * 26);
        for (const h of gear!.handles) {
          const lever = /^power (\d)/.exec(h.id);
          h.now = lerp(h.now, lever ? +(power && fell !== +lever[1]) : (state[h.id] ?? 0), l);
          h.set(h.now);
        }
        for (const n of gear!.lamps) {
          n.now = lerp(n.now, +(power && !!state.cut === n.side), l);
          n.set(n.now);
        }
        let moving = false;
        for (const c of cables) if (step(c, dt)) moving = true;
        if (moving || !still) {
          still = !drape(dt) && !moving;
          busy = true;
        }
        run += dt;
        flow += (wantFlow - flow) * Math.min(1, dt * (wantFlow ? 7 : 3));
        for (const c of cables) {
          const u = c.glow.material.uniforms,
            k = Math.abs(c.amps) > 0.02 ? flow : 0;
          c.glow.visible = k > 0.01;
          u.k.value = calm ? k * 0.6 : k;
          u.at.value = calm ? 0 : run * 3.4 * Math.sign(c.amps);
          if (c.glow.visible) busy = true;
        }
        hints(t, dt);
        trouble(t, dt);
      }
      sparks.tick(dt);
      if (busy) awake = Math.max(awake, 6);
      if (awake <= 0) return;
      awake--;
      pace(dt);
      gl.render(scene, cam);
    },
  };
  function step(c: Cable, dt: number) {
    const hole = c.id !== held && placed[c.id] ? holeAt(placed[c.id]) : null;
    if (hole) V.copy(seat(hole));
    else if (c.id === held) V.copy(c.aim);
    else V.copy(c.rest);
    const free = !hole && c.id !== held;
    if (calm) {
      c.vel.set(0, 0, 0);
      c.pos.copy(V);
    } else if (c.id === held) {
      Q.copy(c.pos);
      c.pos.lerp(V, Math.min(1, dt * 34));
      c.vel.lerp(Q.subVectors(c.pos, Q).divideScalar(Math.max(dt, 0.008)), 0.4).clampLength(0, 30);
    } else {
      const s = Math.min(dt, 0.032);
      c.vel.addScaledVector(Q.subVectors(V, c.pos), (hole ? 420 : 150) * s).multiplyScalar(Math.exp(-(hole ? 34 : 17) * s));
      c.pos.addScaledVector(c.vel, s);
      if (c.pos.z < ground(c.r)) {
        c.pos.z = ground(c.r);
        c.vel.z *= -0.2;
      }
    }
    c.lean = lerp(c.lean, free ? c.tilt : clamp(-c.vel.x * 0.018, -0.45, 0.45), calm ? 1 : Math.min(1, dt * 14));
    return (
      c.id === held ||
      c.vel.lengthSq() > 1e-4 ||
      c.pos.distanceToSquared(V) > 1e-5 ||
      Math.abs(c.lean - (free ? c.tilt : 0)) > 2e-3
    );
  }
  /** Soft light on the terminals that are still free while a wire is in the hand. */
  function hints(t: number, dt: number) {
    const free = held ? lv.holes.filter((h) => !Object.values(placed).includes(h.id)) : [],
      k = Math.min(1, dt * 12),
      set = (s: T.Sprite, v: number) => {
        const m = s.material as T.SpriteMaterial;
        m.opacity = lerp(m.opacity, v, k);
      };
    open.forEach((s, i) => {
      const h = free[i];
      if (h) s.position.set(h.at[0], h.at[1] + 0.1, 0.8);
      set(s, h && h.id !== over ? 0.2 + (calm ? 0 : 0.07 * Math.sin(t * 5)) : 0);
    });
    const h = over && lv.holes.find((x) => x.id === over);
    if (h) halo.position.set(h.at[0], h.at[1] + 0.1, 0.8);
    set(halo, h ? 0.62 : 0);
  }
  function trouble(t: number, dt: number) {
    if (burning >= 0) {
      // the thin wire glows, blackens and smokes
      burning += dt;
      const c = cables.find((x) => x.id === 'thin')!,
        heat = smoothstep(burning, 0, 0.7) * (1 - smoothstep(burning, 2.6, 4.2));
      c.mat.color.set(PVC.L).lerp(COAL, smoothstep(burning, 0.2, 1.3));
      c.mat.emissive.set(0xff3200);
      c.mat.emissiveIntensity = heat * (calm ? 1.7 : 1.7 + Math.sin(t * 23) * 0.25);
      poke -= dt;
      if (poke < 0 && burning < 4.5) {
        poke = 0.05;
        const p = c.rope.points[4 + Math.floor(Math.random() * 30)];
        sparks.smoke(p, 1, { size: 1.1, life: 2.6, rise: 1.9, dark: 0.42, spread: 0.12 });
        if (Math.random() < 0.3) sparks.spray(p, 2, { speed: 1.6, life: 0.5, size: 0.6 });
      }
    }
    const zap = arcing > 0;
    if (zap) {
      // the metal body is live: sparks jump over it
      arcing -= dt;
      poke -= dt;
      if (poke < 0) {
        poke = 0.045;
        const e = lv.holes.find((h) => h.want === 'E') ?? lv.holes[0];
        const metal = [
          [-2.78, 6.68],
          [2.78, 6.68],
          [-2.78, -0.05],
          [2.78, -0.05],
          ...lv.holes.filter((h) => h !== e && !h.small).map((h) => [h.at[0], ROW + 0.7]),
        ];
        arcs.forEach((r, i) => {
          const [x1, y1] = metal[Math.floor(Math.random() * metal.length)],
            x0 = e.at[0],
            y0 = ROW + 0.7,
            far = Math.hypot(x1 - x0, y1 - y0);
          let jx = 0,
            jy = 0;
          r.points.forEach((p, k) => {
            const u = k / 14,
              j = Math.sin(u * Math.PI) * far;
            jx += (Math.random() - 0.5) * 0.07;
            jy += (Math.random() - 0.5) * 0.07;
            p.set(lerp(x0, x1, u) + jx * j, lerp(y0, y1, u) + jy * j, 0.65 + 0.25 * Math.sin(u * Math.PI));
          });
          r.build(0.012 + Math.random() * 0.014);
          r.mesh.visible = Math.random() < (i ? 0.45 : 0.9);
        });
        blast(e.at[0], ROW + 1, 0.8, 0.22 + Math.random() * 0.35);
        shake = Math.max(shake, 0.4);
        if (Math.random() < 0.4) sparks.spray(Q.set(e.at[0], ROW + 1, 0.8), 5, { speed: 5, life: 0.4, size: 0.8 });
      }
    } else
      arcs.forEach((r) => {
        r.mesh.visible = false;
      });
  }
}
export type Stage = ReturnType<typeof makeStage>;
const UP = new T.Vector3(0, 1, 0),
  COAL = new T.Color(0x0d0908);

function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
let glowMap: T.Texture | null = null;
const glowTexture = () =>
  (glowMap ??= paint(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      r.addColorStop(u, `rgba(255,255,255,${(1 - u) ** 2.6})`);
    }
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  }));
const sootTexture = () =>
  paint(256, 256, (g) => {
    let s = 5;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) {
      const a = rnd() * 6.283,
        q = rnd() ** 1.6 * 78,
        x = 128 + Math.cos(a) * q,
        y = 128 + Math.sin(a) * q * 1.1,
        r = 14 + rnd() * 34,
        f = g.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, `rgba(12,8,6,${0.24 * (1 - q / 95)})`);
      f.addColorStop(1, 'rgba(12,8,6,0)');
      g.fillStyle = f;
      g.fillRect(0, 0, 256, 256);
    }
  });
