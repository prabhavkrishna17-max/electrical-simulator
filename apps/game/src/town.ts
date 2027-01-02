import * as T from 'three';
import { POLES, WAYS } from './night';
import type { Photo } from './photo';
import info from './photos/town.json';

/**
 * The street of the night game, seen from above. The picture without lamps and the light of each house are separate,
 * and they are added up as light, not as colours: so each house can glow, flicker and go out by itself.
 */
type Spot = { x: number; y: number };
const lights = info.lights as unknown as Record<string, { box: number[]; cell: number[] }>;
const NAMES = Object.keys(lights),
  N = NAMES.length,
  HEADS = info.poles as [number, number][],
  DOORS = info.doors as [number, number][];
const TALL = 1000 / 1728,
  WIDE = 1600 / 720;
export const headAt = (pole: number): Spot => ({ x: HEADS[pole][0], y: HEADS[pole][1] });
export const doorAt = (pole: number): Spot => ({ x: DOORS[pole][0], y: DOORS[pole][1] });
/** A wire hangs a little between two poles. `u` from 0 to 1. */
const SAG = 0.075;
export function along(way: number, u: number): Spot {
  const [a, b] = WAYS[way].map(headAt);
  const far = Math.hypot(b.x - a.x, b.y - a.y);
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u - far * SAG * 4 * u * (1 - u) };
}

const SKY = `varying vec2 p;uniform sampler2D base,wide,dawn,dawnWide,lamps;uniform vec4 box[${N}],cell[${N}];uniform float k[${N}],sun,sides,t,dim,flash,rain;uniform vec2 flashAt;uniform vec3 flashColor;uniform vec3 candle[${POLES.length}];
const float TW=${TALL.toFixed(5)},WW=${WIDE.toFixed(5)},TOP=${info.top.toFixed(1)},NIGHT=${info.night.toFixed(2)},DAWN=${info.dawn.toFixed(2)};
vec3 raw(vec3 c){return c*c;}
vec3 pic(sampler2D a,sampler2D b,vec2 q){float s=sides*smoothstep(.93,.99,abs(q.x)/TW);vec3 c=s<1.?texture2D(a,.5+.5*q/vec2(TW,1.)).rgb:vec3(0.);return raw(s>0.?mix(c,texture2D(b,.5+.5*q/vec2(WW,1.)).rgb,s):c);}
float hash(vec2 v){return fract(sin(dot(v,vec2(12.9898,78.233)))*43758.5453);}
vec3 film(vec3 c){const mat3 R=mat3(.6274,.0691,.0164,.3293,.9195,.0880,.0433,.0113,.8956),B=mat3(1.6605,-.1246,-.0182,-.5876,1.1329,-.1006,-.0728,-.0083,1.1187);
const mat3 I=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859),O=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405);
c=I*(R*c);c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.);vec3 a=c*c,b=a*a;c=15.5*b*a-40.14*b*c+31.96*b-6.868*a*c+.4298*a+.1191*c-.00232;c=pow(max(O*c,0.),vec3(2.2));return clamp(B*c,0.,1.);}
void main(){vec2 q=p;vec3 c=pic(base,wide,q)*NIGHT*dim;if(sun>0.)c=mix(c,pic(dawn,dawnWide,q)*DAWN*2.3,sun);
for(int i=0;i<${N};i++){if(k[i]<=0.)continue;vec2 l=(q-box[i].xy)/(box[i].zw-box[i].xy);if(l.x<0.||l.y<0.||l.x>1.||l.y>1.)continue;vec2 m=smoothstep(vec2(0.),vec2(.05),l)*smoothstep(vec2(0.),vec2(.05),1.-l);c+=raw(textureLod(lamps,mix(cell[i].xy,cell[i].zw,l),0.).rgb)*TOP*k[i]*m.x*m.y*(1.-sun*.9);}
for(int i=0;i<${POLES.length};i++)if(candle[i].z>0.){vec2 d=q-candle[i].xy;float r=dot(d,d),f=.75+.25*sin(t*11.+float(i)*2.)*sin(t*7.3+float(i));c+=vec3(1.,.42,.1)*candle[i].z*f*(.5*exp(-r*900.)+2.6*exp(-r*26000.));}
if(flash>0.)c+=flashColor*flash*(.05+1.2*exp(-5.*dot(q-flashAt,q-flashAt)));
if(rain>0.){vec2 r=vec2(q.x*46.+q.y*5.,q.y*2.6+t*5.5);vec2 i=floor(r);float h=hash(i),s=smoothstep(.5,.0,abs(fract(r.x)-.5)*9.)*smoothstep(.0,.3,fract(r.y))*smoothstep(.75,.3,fract(r.y));c=c*(1.-.16*rain)+vec3(.35,.42,.55)*rain*step(.72,h)*s*(.06+.5*min(1.,dot(c,vec3(.4))));}
c=film(c);float g=dot(c,vec3(.2126,.7152,.0722));c=clamp(g+(c-g)*1.3,0.,1.);c*=1.-.3*smoothstep(.75,1.6,length(vec2(q.x*.8,q.y)));
c=max(c+(hash(gl_FragCoord.xy+fract(t))-.5)*.012*(.3+sqrt(max(c.g,0.))),0.);gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`;

/** `u`: how far along, 0 to 1; `v`: across, -1 to 1. The cable itself is thin, the rest is its glow. */
const CABLE = `varying vec2 q;uniform float live,heat,flow,t,size,dash,gone,near;
float hash(float v){return fract(sin(v*91.3)*43758.5);}
void main(){float v=abs(q.y),x=q.x*size;if(gone>0.&&abs(q.x-.5)<gone*.62)discard;
float core=smoothstep(.3,.2,v),edge=smoothstep(.1,.0,abs(q.y-.1));
vec3 cold=vec3(.03,.032,.04)+vec3(.5,.56,.7)*edge*.55,amber=vec3(1.,.55,.12),red=vec3(1.,.13,.02),white=vec3(1.,.78,.5);
float h=clamp(heat,0.,1.5),warm=smoothstep(.55,1.,h),burn=smoothstep(.85,1.2,h);
vec3 tint=mix(mix(amber,vec3(1.,.3,.04),warm),red,burn);
float beat=fract(x*3.2-flow),puls=exp(-pow((beat-.5)*5.,2.));
float shake=1.+burn*.35*sin(t*31.+x*20.);
vec3 c=cold;float a=core;
c=mix(c,tint*(.5+1.5*puls)+white*burn*.9*shake,live*.92*core);
float glow=exp(-v*v*7.)*(.16+.3*puls+.6*warm+1.5*burn*shake)*live;
if(dash>0.){float d=step(.35,fract(x*16.-t*1.6));c=mix(c,vec3(1.,.95,.8)*(.55+.45*d),core*dash);glow=max(glow,exp(-v*v*7.)*.25*dash);}
if(near>0.){c=mix(c,vec3(1.),core*near*.5);}
gl_FragColor=vec4(c*a+tint*glow*(1.-a*.5),a+glow*.12);
#include <colorspace_fragment>
}`;
const CANDLE = `varying vec2 q;uniform float left,show,t;
void main(){float r=length(q),a=fract(atan(q.x,q.y)/6.28318+1.);
float ring=smoothstep(.07,.03,abs(r-.86)),on=step(a,left),late=1.-smoothstep(.2,.45,left);
vec3 c=mix(mix(vec3(1.,.55,.05),vec3(1.,.95,.82),smoothstep(.45,.75,left)),vec3(1.,.1,.03),late);
float top=-.5+.55*left,wax=step(abs(q.x),.15)*step(-.58,q.y)*step(q.y,top);
float y=(q.y-top-.02)/.56,w=.27*pow(clamp(y,0.,1.),.5)*pow(clamp(1.-y,0.,1.),.85)*1.55,sway=.07*y*sin(t*9.+left*40.);
float d=abs(q.x-sway),flame=step(0.,y)*step(y,1.)*smoothstep(w,w*.6,d);
vec3 k=mix(vec3(1.,.42,.03),vec3(1.,.95,.62),smoothstep(w*.9,0.,d)*smoothstep(1.1,.2,y));
vec4 o=vec4(vec3(.012,.01,.012)*.78+late*vec3(.25,.01,0.)*(.5+.5*sin(t*13.)),.8)*smoothstep(1.,.95,r);
o=mix(o,vec4(vec3(.2),1.),ring*.6);o=mix(o,vec4(c,1.),ring*on);
o.rgb+=vec3(1.,.5,.1)*.22*exp(-dot(vec2(q.x,q.y-top-.2),vec2(q.x,q.y-top-.2))*9.)*step(r,.84);
o=mix(o,vec4(mix(vec3(.9,.86,.74),vec3(.55,.45,.34),smoothstep(.05,.15,abs(q.x))),1.),wax*step(r,.8));o=mix(o,vec4(k,1.),flame);
gl_FragColor=o*show;
#include <colorspace_fragment>
}`;
const VERTEX = 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const over = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false } as const;
const premultiplied = { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor } as const;

interface Line {
  mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  flow: number;
  gone: number;
}
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  full: number;
  size: number;
  color: [number, number, number];
  fall: number;
  drag: number;
  smoke: boolean;
}
const BITS = 420;

/** Half the size of a candle. */
const EYE = 0.06;
/** What a wire looks like now. */
export interface Look {
  live: number;
  heat: number;
  amps: number;
  /** A line that is being drawn or laid and has no power yet. */ plan: number;
}

export class Town {
  readonly scene = new T.Scene();
  readonly cam = new T.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  private u: Record<string, T.IUniform>;
  private lines: Line[];
  private waits: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>[];
  private rings: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>[];
  private free: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  private bits: Bit[] = [];
  private cloud: T.InstancedMesh<T.PlaneGeometry, T.ShaderMaterial>;
  private tints: T.InstancedBufferAttribute;
  /** How bright each light is, and where it wants to be. */
  private glow = new Float32Array(N);
  private goal = new Float32Array(N);
  private since = new Float32Array(N).fill(99);
  private e = 1;
  private x = 0;
  private y = 0;
  private asp = 1;
  private w = 1;
  private h = 1;
  private shaking = 0;
  /** 0 is night, 1 is morning. */ sun = 0;
  private sunNow = 0;
  rain = 0;
  ready = false;

  constructor(
    private photo: Photo,
    private calm: boolean,
  ) {
    const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    blank.needsUpdate = true;
    const tex = () => ({ value: blank as T.Texture }),
      four = (a: number[]) => new T.Vector4(a[0], a[1], a[2], a[3]);
    this.u = {
      base: tex(),
      wide: tex(),
      dawn: tex(),
      dawnWide: tex(),
      lamps: tex(),
      box: { value: NAMES.map((n) => four(lights[n].box)) },
      cell: { value: NAMES.map((n) => four(lights[n].cell)) },
      k: { value: new Array(N).fill(0) },
      sun: { value: 0 },
      sides: { value: 0 },
      t: { value: 0 },
      dim: { value: 1 },
      flash: { value: 0 },
      flashAt: { value: new T.Vector2() },
      flashColor: { value: new T.Vector3(1, 1, 1) },
      rain: { value: 0 },
      candle: { value: POLES.map((_, i) => new T.Vector3(DOORS[i][0], DOORS[i][1] - 0.005, 0)) },
    };
    const sky = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: { ...this.u, view: { value: new T.Vector4(1, 0, 0, 1) } },
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        vertexShader:
          'varying vec2 p;uniform vec4 view;void main(){p=vec2(position.x*view.x*view.w+view.y,position.y*view.x+view.z);gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: SKY,
      }),
    );
    this.u.view = sky.material.uniforms.view;
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    this.scene.add(sky);
    this.lines = WAYS.map((_, i) => {
      const mesh = new T.Mesh(
        new T.BufferGeometry(),
        new T.ShaderMaterial({
          ...over,
          ...premultiplied,
          side: T.DoubleSide,
          uniforms: {
            live: { value: 0 },
            heat: { value: 0 },
            flow: { value: 0 },
            size: { value: 1 },
            dash: { value: 0 },
            gone: { value: 0 },
            near: { value: 0 },
            t: this.u.t,
          },
          vertexShader: VERTEX,
          fragmentShader: CABLE,
        }),
      );
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.renderOrder = 1;
      this.shape(mesh, i);
      this.scene.add(mesh);
      return { mesh, flow: 0, gone: 0 };
    });
    this.free = this.lines[0].mesh.clone();
    this.free.geometry = new T.PlaneGeometry(1, 2);
    this.free.material = this.lines[0].mesh.material.clone();
    const ends = this.free.geometry.attributes;
    for (let i = 0; i < 4; i++) ends.uv.setXY(i, ends.position.getX(i) + 0.5, ends.position.getY(i));
    this.free.renderOrder = 2;
    this.scene.add(this.free);
    const disc = (r: number, order: number, shader: string, more: Record<string, T.IUniform>) => {
      const m = new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          ...over,
          ...premultiplied,
          uniforms: { t: this.u.t, show: { value: 0 }, ...more },
          vertexShader: VERTEX.replace('q=uv', 'q=uv*2.-1.'),
          fragmentShader: shader,
        }),
      );
      m.scale.setScalar(r);
      m.renderOrder = order;
      m.visible = false;
      m.frustumCulled = false;
      this.scene.add(m);
      return m;
    };
    this.waits = POLES.map((_, i) => {
      const m = disc(EYE, 4, CANDLE, { left: { value: 1 } });
      m.position.set(DOORS[i][0], DOORS[i][1] + 0.09, 0);
      return m;
    });
    this.rings = POLES.map((_, i) => {
      const m = disc(
        0.05,
        3,
        `varying vec2 q;uniform float show,t,on;void main(){float r=length(q),p=.5+.5*sin(t*6.);float a=smoothstep(.1,.02,abs(r-.62-.06*p))*.9+smoothstep(.34,.24,r);vec3 c=mix(vec3(1.,.92,.7),vec3(1.,.8,.1),on);gl_FragColor=vec4(c*a+c*.25*exp(-r*r*3.)*on,a)*show;\n#include <colorspace_fragment>\n}`,
        { on: { value: 0 } },
      );
      m.position.set(HEADS[i][0], HEADS[i][1], 0);
      return m;
    });
    const g = new T.PlaneGeometry(1, 1);
    this.tints = new T.InstancedBufferAttribute(new Float32Array(BITS * 4), 4);
    g.setAttribute('tint', this.tints);
    this.cloud = new T.InstancedMesh(
      g,
      new T.ShaderMaterial({
        ...over,
        ...premultiplied,
        vertexShader:
          'attribute vec4 tint;varying vec2 q;varying vec4 c;void main(){q=uv*2.-1.;c=tint;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec2 q;varying vec4 c;void main(){float r=length(q),a=max(0.,1.-r);if(c.a<0.){float s=a*a*-c.a;gl_FragColor=vec4(c.rgb*s,s);}else gl_FragColor=vec4((c.rgb*a*a*a*3.+vec3(1.)*pow(a,9.)*2.)*c.a,0.);\n#include <colorspace_fragment>\n}',
      }),
      BITS,
    );
    this.cloud.frustumCulled = false;
    this.cloud.renderOrder = 6;
    this.cloud.count = 0;
    this.scene.add(this.cloud);
  }
  private shape(mesh: T.Mesh, way: number) {
    const n = 18,
      w = 0.021,
      pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [];
    let far = 0;
    for (let i = 0; i <= n; i++) {
      const p = along(way, i / n),
        a = along(way, Math.max(0, i / n - 0.02)),
        b = along(way, Math.min(1, i / n + 0.02)),
        l = Math.hypot(b.x - a.x, b.y - a.y),
        nx = (-(b.y - a.y) / l) * w,
        ny = ((b.x - a.x) / l) * w;
      if (i) far += Math.hypot(p.x - along(way, (i - 1) / n).x, p.y - along(way, (i - 1) / n).y);
      pos.push(p.x + nx, p.y + ny, 0, p.x - nx, p.y - ny, 0);
      uv.push(i / n, 1, i / n, -1);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    mesh.geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    mesh.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    mesh.geometry.setIndex(idx);
    (mesh.material as T.ShaderMaterial).uniforms.size.value = far;
  }
  /** Fetch the pictures. The wide ones only for a screen that shows more than the street. */
  async load() {
    const wide = this.w / this.h > TALL / this.e,
      names = ['town-base', 'town-lights', 'town-dawn', ...(wide ? ['town-wide', 'town-dawn-wide'] : [])],
      got = await Promise.all(names.map((n) => this.photo.texture(n)));
    for (const t of got) {
      // the numbers are light, not screen colours
      if (t.colorSpace === T.NoColorSpace) continue;
      t.colorSpace = T.NoColorSpace;
      t.generateMipmaps = false;
      t.minFilter = T.LinearFilter;
      t.needsUpdate = true;
    }
    [this.u.base.value, this.u.lamps.value, this.u.dawn.value] = got;
    if (wide) [this.u.wide.value, this.u.dawnWide.value] = [got[3], got[4]];
    this.u.sides.value = +wide;
    this.ready = true;
  }
  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.asp = w / h;
    // the whole street must be seen: on a very narrow screen step back a little
    this.e = this.asp > 1 ? 0.92 : Math.max(1, 0.455 / this.asp);
    this.y = this.asp > 1 ? -0.03 : 0;
    this.look(0, 0);
    if (this.ready && this.asp > TALL / this.e && !this.u.sides.value) void this.load();
  }
  private look(dx: number, dy: number) {
    const { e, asp } = this,
      x = this.x + dx,
      y = this.y + dy;
    this.cam.left = x - e * asp;
    this.cam.right = x + e * asp;
    this.cam.top = y + e;
    this.cam.bottom = y - e;
    this.cam.updateProjectionMatrix();
    (this.u.view.value as T.Vector4).set(e, x, y, asp);
  }
  screen(s: Spot): Spot {
    return {
      x: (0.5 + (s.x - this.x) / (2 * this.e * this.asp)) * this.w,
      y: (0.5 - (s.y - this.y) / (2 * this.e)) * this.h,
    };
  }
  spot(px: number, py: number): Spot {
    return { x: ((px / this.w) * 2 - 1) * this.e * this.asp + this.x, y: (1 - (py / this.h) * 2) * this.e + this.y };
  }
  /** Brightness of a light from 0 to 1 and a little more. `name` is the number of the pole, or `10w` for the wedding. */
  light(name: string, k: number) {
    const i = NAMES.indexOf(name);
    if (i < 0) return;
    if (k > 0 && this.goal[i] <= 0) this.since[i] = 0;
    this.goal[i] = k;
  }
  /** All lamps as they should be, at once. */
  settle() {
    this.glow.set(this.goal);
    this.since.fill(99);
    this.sunNow = this.sun;
  }
  /** The candle of somebody who waits: `left` is the patience that is left, or nothing. */
  wait(pole: number, left: number | null) {
    const m = this.waits[pole],
      u = m.material.uniforms,
      want = left === null ? 0 : 1;
    u.show.value += (want - u.show.value) * 0.2;
    if (left !== null) u.left.value = left;
    m.visible = u.show.value > 0.02;
    const nervous = left !== null && left < 0.3 && !this.calm ? 1 + 0.12 * Math.abs(Math.sin(this.u.t.value * 9)) : 1;
    m.scale.setScalar(EYE * nervous * (0.6 + 0.4 * u.show.value));
    (this.u.candle.value as T.Vector3[])[pole].z = left === null ? 0 : 0.5;
  }
  /** Poles that can be reached now. */
  mark(pole: number, k: number, on: boolean) {
    const u = this.rings[pole].material.uniforms;
    u.show.value += (k - u.show.value) * 0.3;
    u.on.value = +on;
    this.rings[pole].visible = u.show.value > 0.02;
  }
  line(way: number, look: Look | null, dt: number) {
    const l = this.lines[way],
      u = l.mesh.material.uniforms;
    if (!look) {
      if (l.gone <= 0) l.mesh.visible = false;
      return;
    }
    l.gone = 0;
    u.gone.value = 0;
    l.mesh.visible = true;
    u.live.value += (look.live - u.live.value) * Math.min(1, dt * 16);
    u.heat.value += (look.heat - u.heat.value) * Math.min(1, dt * 8);
    u.dash.value = look.plan;
    l.flow += dt * Math.sign(look.amps) * (0.5 + Math.abs(look.amps) * 0.28);
    u.flow.value = l.flow;
  }
  /** The end of the line that the finger holds. */
  loose(from: Spot | null, to?: Spot) {
    this.free.visible = !!from;
    if (!from || !to) return;
    const dx = to.x - from.x,
      dy = to.y - from.y,
      far = Math.hypot(dx, dy),
      u = this.free.material.uniforms;
    this.free.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, 0);
    this.free.rotation.z = Math.atan2(dy, dx);
    this.free.scale.set(Math.max(1e-4, far), 0.021, 1);
    u.size.value = far;
    u.dash.value = 0.85;
    u.t.value = this.u.t.value;
  }
  /** A wire has burned through: it falls apart from the middle. */
  snap(way: number) {
    const l = this.lines[way];
    l.gone = 0.001;
    l.mesh.visible = true;
    l.mesh.material.uniforms.dash.value = 0;
  }
  flash(at: Spot, k: number, color: [number, number, number] = [1, 0.75, 0.45]) {
    if (this.calm) k *= 0.25;
    this.u.flash.value = k;
    this.u.flashAt.value.set(at.x, at.y);
    this.u.flashColor.value.set(...color);
  }
  shake(k: number) {
    if (!this.calm) this.shaking = Math.max(this.shaking, k);
  }
  private bit(b: Bit) {
    if (this.bits.length < BITS) this.bits.push(b);
  }
  sparks(at: Spot, n: number, speed = 0.5) {
    for (let i = 0; i < (this.calm ? n / 4 : n); i++) {
      const a = Math.random() * 6.283,
        v = speed * (0.2 + Math.random());
      const life = 0.35 + Math.random() * 0.6;
      this.bit({
        ...at,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v + speed * 0.35,
        life,
        full: life,
        size: 0.012 + Math.random() * 0.012,
        color: [1, 0.55, 0.15],
        fall: 1.1,
        drag: 1.2,
        smoke: false,
      });
    }
  }
  smoke(at: Spot, n = 1) {
    for (let i = 0; i < n; i++) {
      const life = 1 + Math.random();
      this.bit({
        x: at.x + (Math.random() - 0.5) * 0.02,
        y: at.y,
        vx: (Math.random() - 0.5) * 0.04,
        vy: 0.07 + Math.random() * 0.06,
        life,
        full: life,
        size: 0.04 + Math.random() * 0.04,
        color: [0.16, 0.15, 0.15],
        fall: -0.02,
        drag: 0.4,
        smoke: true,
      });
    }
  }
  /** Firecrackers over the roofs. */
  burst(at: Spot, color: [number, number, number], r = 0.5) {
    const n = this.calm ? 10 : 46;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283,
        v = r * (0.55 + 0.45 * Math.random()),
        life = 0.8 + Math.random() * 0.6;
      this.bit({
        ...at,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life,
        full: life,
        size: 0.02,
        color,
        fall: 0.28,
        drag: 2.4,
        smoke: false,
      });
    }
    this.flash(at, 0.25, color);
  }
  clear() {
    this.bits = [];
    this.loose(null);
    for (const l of this.lines) {
      l.gone = 0;
      l.mesh.visible = false;
      l.mesh.material.uniforms.live.value = l.mesh.material.uniforms.heat.value = 0;
    }
  }
  tick(t: number, dt: number) {
    const u = this.u;
    u.t.value = this.calm ? 0 : t % 1000;
    u.rain.value += ((this.calm ? this.rain * 0.4 : this.rain) - u.rain.value) * Math.min(1, dt * 1.5);
    this.sunNow += (this.sun - this.sunNow) * Math.min(1, dt * (this.sun ? 1.1 : 6));
    u.sun.value = this.sunNow < 0.004 ? 0 : this.sunNow;
    u.flash.value = Math.max(0, u.flash.value * Math.exp(-dt * 7) - dt * 0.02);
    for (let i = 0; i < N; i++) {
      this.since[i] += dt;
      const s = this.since[i],
        // an old tube light needs two tries
        wake = this.calm ? 1 : s < 0.05 ? 0.9 : s < 0.1 ? 0.15 : s < 0.16 ? 1.5 : s < 0.5 ? 1.45 - (s - 0.16) * 1.3 : 1,
        goal = this.goal[i] * wake;
      this.glow[i] += (goal - this.glow[i]) * Math.min(1, dt * (goal > this.glow[i] ? 40 : 14));
      u.k.value[i] = this.glow[i] < 0.004 ? 0 : this.glow[i];
    }
    for (const l of this.lines)
      if (l.gone > 0) {
        l.gone += dt * 1.5;
        l.mesh.material.uniforms.gone.value = Math.min(1, l.gone);
        l.mesh.material.uniforms.live.value *= Math.exp(-dt * 3);
        if (l.gone > 0.85) {
          l.gone = 0;
          l.mesh.visible = false;
        }
      }
    this.shaking = Math.max(0, this.shaking - dt * 1.8);
    const s = this.shaking ** 2 * 0.03;
    this.look(s * Math.sin(t * 71), s * Math.cos(t * 59));
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
    this.bits.forEach((b, i) => {
      const d = Math.exp(-dt * b.drag);
      b.vx *= d;
      b.vy = b.vy * d - b.fall * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const k = b.life / b.full,
        size = b.size * (b.smoke ? 2 - k : 0.5 + k);
      M.makeScale(size, size, 1).setPosition(b.x, b.y, 0);
      this.cloud.setMatrixAt(i, M);
      this.tints.setXYZW(i, b.color[0], b.color[1], b.color[2], b.smoke ? -0.5 * k : k);
    });
    this.cloud.count = this.bits.length;
    this.cloud.instanceMatrix.needsUpdate = this.tints.needsUpdate = true;
  }
}
const M = new T.Matrix4();
