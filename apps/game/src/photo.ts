import * as T from 'three';
import type { Room, Slot } from './labs';
import { Card } from './layer';
import type { Place } from './levels';
import info from './photos/info.json';

/** The photographs: every place without power and with power, made by render/all.py. */
export type Shot = Place | 'home' | Room;
const ROOMS: Shot[] = ['lab', 'through', 'broken', 'birds', 'meter', 'crank', 'yard', 'danger'];
/** The practice board and the scrap yard look the same with and without power. */
const ONCE: Shot[] = ['lab', 'yard'];
type P2 = number[];
/** Where things are in the pictures of the experiments, written by render/pack.py. */
export const SPOTS = info as unknown as {
  things: Record<string, { half?: [number, number]; hub?: [number, number]; metres?: [number, number] }>;
  patches: { cols: number; rows: number; names: string[]; boxes: Record<Slot, [number, number, number, number]> };
  birds: { wires: P2[][]; pole: P2[]; metre: number };
  meter: { machines: Record<string, P2>; dial: P2; spout: P2 };
  crank: { lamps: P2[]; hub: P2; way: number };
  yard: { floor: P2; bin: P2[] };
  danger: Record<string, [number, number, number, number]>;
};
const FILES = import.meta.glob<string>('./photos/*.webp', { eager: true, query: '?inline', import: 'default' });
/** Half the width of the tall and the wide picture, when half the height is 1. */
export const TALL = 1000 / 1728;
const WIDE = 1600 / 720;
type Move = { box: number[]; n: number; cols: number; rows: number };
const MOVES = info.moves as unknown as Record<string, Move>;
/** How much light each place adds to the board when its power comes on. */
export const FILL = info.fill as unknown as Partial<Record<Shot, number[]>>;
/** Pictures in a second. */
const PACE: Partial<Record<Shot, number>> = { pump: 13, wash: 11, farm: 13, bath: 14, factory: 15, mill: 19 },
  HEAVY: Shot[] = ['factory', 'mill'];
export const WHEEL = info.wheel as { hub: number[]; r: number; spokes: number; span: number };

/** The part of the picture on the screen: `e` is half the height, `x` and `y` the middle, `asp` width over height. */
export interface View {
  e: number;
  x: number;
  y: number;
  asp: number;
}

const FRAGMENT = `varying vec2 p;uniform sampler2D offC,onC,offW,onW,rowOff,rowOn,moveA,moveB;uniform float lit,night,home,grain,flash,partA,partB,sides;uniform vec4 row,box,gridA,gridB;uniform vec2 flashAt;uniform vec3 cone[12];uniform float beat;uniform vec2 bulb[10];uniform float glow[10];uniform sampler2D parts;uniform vec4 place[5],show[5],spot[6],shine[5];uniform vec2 grid;uniform float bench,ink[6];
const float TW=${TALL.toFixed(5)},WW=${WIDE.toFixed(5)};
vec3 pic(sampler2D tall,sampler2D wide,vec2 q){float s=sides*smoothstep(.925,.985,abs(q.x)/TW);vec3 a=texture2D(tall,.5+.5*q/vec2(TW,1.)).rgb;return s>0.?mix(a,texture2D(wide,.5+.5*q/vec2(WW,1.)).rgb,s):a;}
float inside(vec2 t,vec4 b,out vec2 l){l=(t-b.xy)/(b.zw-b.xy);vec2 m=smoothstep(vec2(0.),vec2(.03),l)*smoothstep(vec2(0.),vec2(.03),1.-l);return m.x*m.y;}
vec3 cell(sampler2D s,vec4 g,vec2 l){l=clamp(l,.004,.996);vec2 c=vec2(mod(g.z,g.x),floor(g.z/g.x));vec2 u=(c+l)/g.xy;return texture2D(s,vec2(u.x,1.-u.y)).rgb;}
float soft(vec2 t,vec4 b,float f,out vec2 l){l=(t-b.xy)/(b.zw-b.xy);vec2 m=smoothstep(vec2(0.),vec2(f),l)*smoothstep(vec2(0.),vec2(f),1.-l);return m.x*m.y;}
float hash(vec2 v){return fract(sin(dot(v,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 q=p;if(beat>0.&&(p.y>.3||abs(p.x)>.46))for(int i=0;i<12;i++){vec2 d=p-cone[i].xy;float r=length(d)/cone[i].z;if(r<1.)q=cone[i].xy+d*(1.-.075*beat*(1.-r*r));}
vec3 off=pic(offC,offW,q),on=pic(onC,onW,q);vec2 t=vec2(.5+.5*q.x/TW,.5-.5*q.y),l;
if(night>.5){float w=inside(t,row,l);l.y=1.-l.y;off=mix(off,texture2D(rowOff,l).rgb,w);on=mix(on,texture2D(rowOn,l).rgb,w);}
if(partA+partB>0.){float w=inside(t,box,l);if(w>0.){vec3 a=cell(moveA,gridA,l);if(partB>0.)a=mix(a,cell(moveB,gridB,l),partB);on=mix(on,a,w);}}
float k=lit;if(home>.5){float s=0.,g=0.;for(int i=0;i<10;i++){vec2 d=p-bulb[i];float w=1./pow(dot(d,d)+.0006,1.35);s+=w;g+=w*glow[i];}k=g/s;}
vec3 c=off+(on-off)*k;
if(bench>.5){for(int i=0;i<6;i++)if(ink[i]>0.)c=mix(c,on,soft(t,spot[i],.09,l)*ink[i]);
for(int i=0;i<5;i++)if(show[i].w>0.){float w=soft(t,place[i],.045,l);if(w>0.){vec3 a=cell(parts,vec4(grid,show[i].x,0.),l);if(show[i].z>0.)a=mix(a,cell(parts,vec4(grid,show[i].y,0.),l),show[i].z);c=mix(c,a,w);}}
for(int i=0;i<5;i++)if(shine[i].z>0.){vec2 d=p-shine[i].xy;c*=1.+shine[i].z*vec3(1.,.74,.42)*exp(-dot(d,d)*shine[i].w)*(1.-smoothstep(.35,.9,c.r));}}
c+=flash*vec3(1.,.84,.6)*(.1+1.6*exp(-4.5*distance(p,flashAt)));
c*=1.-.16*smoothstep(.55,1.5,length(vec2(p.x*.7,p.y)));c=max(c+(hash(gl_FragCoord.xy+grain)-.5)*.014*(.3+sqrt(max(c.g,0.))),0.);gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`;

/** Draws the photograph behind everything, and moves what has power: fan, television, drum, water. */
export class Photo {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  /** The giant wheel is turned by the game. Three pictures lie on each other: wheel, cabins, front legs. */
  readonly wheel = new T.Group();
  private box = new Map<string, Promise<T.Texture>>();
  private u: Record<string, T.IUniform>;
  private shot: Shot = 'home';
  private angle = 0;
  private speed = 0;
  private spin: { m: T.ShaderMaterial; hang: boolean; i: number }[] = [];
  /** The pictures of moving parts that belong to this place, and which of them runs now. */ private parts: string[] = [];
  private films: T.Texture[] = [];
  /** Too little voltage: the lamp glows a little and the pump stands still. */ weak = false;
  /** The motor turns the wrong way. */ back = false;
  env: { off: T.DataTexture | null; on: T.DataTexture | null } = { off: null, on: null };

  constructor(private dark: T.Texture) {
    const tex = () => ({ value: dark as T.Texture }),
      v4 = (a: number[]) => ({ value: new T.Vector4(...(a as [number, number, number, number])) });
    this.u = {
      offC: tex(),
      onC: tex(),
      offW: tex(),
      onW: tex(),
      rowOff: tex(),
      rowOn: tex(),
      moveA: tex(),
      moveB: tex(),
      lit: { value: 0 },
      night: { value: 0 },
      home: { value: 1 },
      grain: { value: 0 },
      flash: { value: 0 },
      flashAt: { value: new T.Vector2() },
      partA: { value: 0 },
      partB: { value: 0 },
      sides: { value: 0 },
      beat: { value: 0 },
      row: v4(info.row),
      box: v4([0, 0, 1, 1]),
      gridA: v4([1, 1, 0, 0]),
      gridB: v4([1, 1, 0, 0]),
      view: { value: new T.Vector4(1, 0, 1, 0) },
      bulb: { value: info.bulbs.map(([x, y]) => new T.Vector2(x, y)) },
      parts: tex(),
      grid: { value: new T.Vector2(1, 1) },
      bench: { value: 0 },
      place: { value: Array.from({ length: 5 }, () => new T.Vector4(0, 0, 1, 1)) },
      /** Two pictures, how much of the second one, and whether it is there. */
      show: { value: Array.from({ length: 5 }, () => new T.Vector4()) },
      /** Regions where the picture with power is shown. */
      spot: { value: Array.from({ length: 6 }, () => new T.Vector4(0, 0, 1, 1)) },
      ink: { value: new Array(6).fill(0) },
      /** Light of a small lamp on everything round it: place, strength, how narrow. */
      shine: { value: Array.from({ length: 5 }, () => new T.Vector4()) },
      glow: { value: new Array(10).fill(0) },
      cone: { value: info.cones.map(([x, y, r]) => new T.Vector3(x, y, r)) },
    };
    this.mesh = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: this.u,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        vertexShader:
          'varying vec2 p;uniform vec4 view;void main(){p=vec2(position.x*view.x*view.z+view.w,position.y*view.x+view.y);gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: FRAGMENT,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }
  private get(name: string) {
    const src = FILES[`./photos/${name}.webp`];
    if (!src) return Promise.resolve(this.dark);
    let t = this.box.get(name);
    if (!t) {
      t = new T.TextureLoader()
        .loadAsync(src)
        .then((x) => {
          x.colorSpace = T.SRGBColorSpace;
          const atlas = !/center|wide|row|wheel$|^it-/.test(name);
          x.generateMipmaps = !atlas;
          x.minFilter = atlas ? T.LinearFilter : T.LinearMipmapLinearFilter;
          x.anisotropy = 1;
          return x;
        })
        .catch(() => this.dark);
      this.box.set(name, t);
    }
    return t;
  }
  private names(shot: Shot, night: number, wide: boolean) {
    const parts =
      ({ fan: ['fan', 'blur'], farm: ['farm', 'weak'] } as Partial<Record<Shot, string[]>>)[shot] ?? (MOVES[shot] ? [shot] : []);
    return {
      all: [
        'off-center',
        ...(ONCE.includes(shot) ? [] : ['on-center']),
        ...(wide ? ['off-wide', ...(ONCE.includes(shot) ? [] : ['on-wide'])] : []),
        ...(night ? ['off-row', 'on-row'] : []),
        ...parts,
        ...(shot === 'wheel' ? ['off-wheel', 'on-wheel', 'off-cars', 'on-cars', 'off-front', 'on-front'] : []),
      ]
        .map((n) => `${shot}-${n}`)
        .concat(shot === 'lab' ? ['patches'] : []),
      parts,
    };
  }
  /** Get the pictures of a place ready before they are needed. */
  ready(shot: Shot, night: number, wide: boolean) {
    return Promise.all(this.names(shot, night, wide).all.map((n) => this.get(n)));
  }
  async show(shot: Shot, night: number, wide: boolean) {
    const { all, parts } = this.names(shot, night, wide);
    await this.ready(shot, night, wide);
    const [ea, eb] =
      shot === 'home'
        ? [null, null]
        : await Promise.all(['off', 'on'].map((s) => this.surround(ROOMS.includes(shot) ? 'lab-off-env' : `${shot}-${s}-env`)));
    const at = async (n: string) => await this.get(`${shot}-${n}`),
      u = this.u,
      other = ONCE.includes(shot) ? 'off' : 'on';
    [u.offC.value, u.onC.value] = [await at('off-center'), await at(`${other}-center`)];
    if (wide) [u.offW.value, u.onW.value] = [await at('off-wide'), await at(`${other}-wide`)];
    u.bench.value = +ROOMS.includes(shot);
    u.ink.value.fill(0);
    for (const v of [...u.show.value, ...u.shine.value]) (v as T.Vector4).set(0, 0, 0, 0);
    if (shot === 'lab') {
      u.parts.value = await this.get('patches');
      const { cols, rows } = SPOTS.patches;
      u.grid.value.set(cols, rows);
    }
    // three lamps of the dynamo, or the ten of the first screen: each one lights what is near it
    const lamps = shot === 'crank' ? SPOTS.crank.lamps : info.bulbs;
    (u.bulb.value as T.Vector2[]).forEach((v, i) => (lamps[i] ? v.set(lamps[i][0], lamps[i][1]) : v.set(1e3, 1e3)));
    u.sides.value = +wide;
    if (night) [u.rowOff.value, u.rowOn.value] = [await at('off-row'), await at('on-row')];
    u.night.value = +!!night;
    u.home.value = +(shot === 'home' || shot === 'crank');
    this.parts = parts;
    this.films = await Promise.all(parts.map(at));
    this.weak = this.back = false;
    this.film(0);
    u.moveB.value = this.films[1] ?? this.dark;
    if (MOVES[parts[1]]) u.gridB.value.set(MOVES[parts[1]].cols, MOVES[parts[1]].rows, 0, 0);
    this.shot = shot;
    this.angle = this.speed = 0;
    this.env = { off: ea, on: eb };
    this.wheel.clear();
    this.spin = [];
    if (shot === 'wheel')
      this.build(await Promise.all(['off-wheel', 'on-wheel', 'off-cars', 'on-cars', 'off-front', 'on-front'].map(at)));
    for (const [k, t] of this.box)
      if (!all.includes(k) && this.box.size > 26) {
        this.box.delete(k);
        void t.then((x) => x !== this.dark && x.dispose());
      }
  }
  /** What the board sees round it, for the shine on wires and copper. */
  private async surround(name: string) {
    const pic = await this.get(name),
      img = pic.image as HTMLImageElement;
    if (pic === this.dark || !img?.width) return null;
    const c = document.createElement('canvas'),
      w = (c.width = img.width),
      h = (c.height = img.height),
      g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, w, h).data,
      out = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        for (let k = 0; k < 4; k++)
          out[((h - 1 - y) * w + x) * 4 + k] = k === 3 ? 1 : (px[(y * w + x) * 4 + k] / 255) ** 2 * info.envTop;
    const t = new T.DataTexture(out, w, h, T.RGBAFormat, T.FloatType);
    t.mapping = T.EquirectangularReflectionMapping;
    t.magFilter = t.minFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
  private build([w0, w1, c0, c1, f0, f1]: T.Texture[]) {
    const { hub, spokes, span } = WHEEL,
      k = hub[2],
      tilt = 1.03;
    const piece = (a: T.Texture, b: T.Texture, w: number, h: number, cut: number[], order: number, hang = false, i = 0) => {
      const m = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        uniforms: {
          a: { value: a },
          b: { value: b },
          lit: this.u.lit,
          view: this.u.view,
          at: { value: new T.Vector2(hub[0], hub[1]) },
          turn: { value: 0 },
          size: { value: new T.Vector2(w, h) },
          cut: { value: new T.Vector4(...(cut as [number, number, number, number])) },
        },
        vertexShader: `varying vec2 t;uniform vec4 view;uniform vec2 at,size;uniform float turn;uniform vec4 cut;void main(){t=mix(cut.xy,cut.zw,uv);vec2 q=position.xy*size*2.;float c=cos(turn),s=sin(turn);q=vec2(c*q.x-s*q.y,(s*q.x+c*q.y)*${tilt})+at;gl_Position=vec4((q.x-view.w)/(view.x*view.z),(q.y-view.y)/view.x,.9999,1.);}`,
        fragmentShader:
          'varying vec2 t;uniform sampler2D a,b;uniform float lit;vec4 get(sampler2D s){vec2 q=clamp(t,.003,.997);return vec4(texture2D(s,vec2(q.x,.5+.5*q.y)).rgb,texture2D(s,vec2(q.x,.5*q.y)).g);}void main(){gl_FragColor=mix(get(a),get(b),clamp(lit,0.,1.));\n#include <colorspace_fragment>\n}',
      });
      const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), m);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      this.wheel.add(mesh);
      this.spin.push({ m, hang, i });
      return m;
    };
    piece(w0, w1, span * k, span * k, [0, 0, 1, 1], 1);
    for (let i = 0; i < spokes; i++) {
      const c = i % 5;
      piece(c0, c1, 0.9 * k, 0.9 * k, [c / 5, 0, (c + 1) / 5, 1], 2, true, i);
    }
    const [x0, y0, x1, y1] = MOVES.front.box,
      legs = piece(f0, f1, (x1 - x0) * TALL, (y1 - y0) / tilt, [0, 0, 1, 1], 3);
    legs.uniforms.at.value.set((x0 + x1 - 1) * TALL, 1 - y0 - y1);
    this.spin.pop();
  }
  private film(i: number) {
    const m = MOVES[this.parts[i]],
      u = this.u;
    u.moveA.value = this.films[i] ?? this.dark;
    if (!m) return;
    u.box.value.set(...m.box);
    u.gridA.value.set(m.cols, m.rows, 0, 0);
  }
  view(v: View) {
    this.u.view.value.set(v.e, v.y, v.asp, v.x);
  }
  bulbs(k: number[]) {
    this.u.glow.value = k;
  }
  /** Stand a part on the practice board. `mix`: how much of the second picture is seen. */
  part(i: number, slot: Slot, a: string, b = a, mix = 0, shift = 0) {
    const { names, boxes } = SPOTS.patches,
      n = (s: string) => Math.max(0, names.indexOf(`${s}@${slot}`));
    const [x0, y0, x1, y1] = boxes[slot];
    (this.u.place.value[i] as T.Vector4).set(x0 + shift, y0, x1 + shift, y1);
    (this.u.show.value[i] as T.Vector4).set(n(a), n(b), mix, a ? 1 : 0);
  }
  /** Show a piece of the picture with power: left, top, right, bottom, from 0 to 1. */
  reveal(i: number, box: readonly number[], k: number) {
    (this.u.spot.value[i] as T.Vector4).set(box[0], box[1], box[2], box[3]);
    this.u.ink.value[i] = k;
  }
  shine(i: number, x: number, y: number, k: number, narrow = 5) {
    (this.u.shine.value[i] as T.Vector4).set(x, y, k, narrow);
  }
  /** One loose thing, ready to be moved. */
  async card(name: string, half?: [number, number], order?: number) {
    const map = await this.get(`it-${name}`),
      s = SPOTS.things[name];
    return new Card(map, half ?? s?.half ?? [0.1, 0.1], this.u.view, order).hub(...(s?.hub ?? [0, 0]));
  }
  texture(name: string) {
    return this.get(name);
  }
  get eye() {
    return this.u.view;
  }
  blast(amount: number, x: number, y: number) {
    this.u.flash.value = amount;
    this.u.flashAt.value.set(x, y);
  }
  /** `on`: seconds since the power came, or -1. */
  tick(t: number, dt: number, lit: number, on: number, beat: number, calm: boolean) {
    const u = this.u,
      has = on >= 0;
    u.lit.value = lit;
    u.grain.value = calm ? 0 : ((t * 60) | 0) % 97;
    u.beat.value = beat;
    if (this.shot === 'farm' && u.moveA.value !== this.films[+this.weak]) this.film(+this.weak);
    const m = MOVES[this.parts[+(this.weak && this.shot === 'farm')]];
    u.partA.value = +(!!m && has);
    u.partB.value = 0;
    if (m && has) {
      const n = u.gridA.value as T.Vector4;
      if (calm) n.z = 0;
      else if (this.shot === 'fan') {
        this.speed = Math.min(1, this.speed + dt * 0.55);
        this.angle += dt * 60 * this.speed ** 2;
        n.z = Math.floor(this.angle) % 8;
        u.partB.value = T.MathUtils.smoothstep(this.speed, 0.5, 0.75);
        (u.gridB.value as T.Vector4).z = Math.floor(t * 26) % 4;
      } else {
        // heavy things need a moment to come up to speed
        const f = Math.floor((PACE[this.shot] ?? 9) * (HEAVY.includes(this.shot) ? on - 0.9 * (1 - Math.exp(-on / 0.9)) : on));
        n.z = this.shot === 'tv' ? Math.min(7, Math.floor((on % 2.4) * 6)) : this.back ? m.n - 1 - (f % m.n) : f % m.n;
      }
    }
    if (this.shot === 'wheel') {
      this.speed = calm ? 0 : T.MathUtils.lerp(this.speed, has ? 0.22 : 0, Math.min(1, dt * 0.8));
      this.angle += this.speed * dt;
      const { hub, r, spokes } = WHEEL;
      for (const s of this.spin) {
        if (!s.hang) {
          s.m.uniforms.turn.value = -this.angle;
          continue;
        }
        const a = (s.i / spokes) * Math.PI * 2 - this.angle;
        s.m.uniforms.at.value.set(hub[0] + r * Math.cos(a) * hub[2], hub[1] + (r * Math.sin(a) * 1.03 - 0.7) * hub[2]);
        s.m.uniforms.turn.value = Math.sin(t * 1.3 + s.i) * 0.05 * this.speed * 4;
      }
    }
  }
}
