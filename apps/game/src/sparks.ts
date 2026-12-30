import * as T from 'three';

const MAX = 240;
interface Bit {
  p: T.Vector3;
  v: T.Vector3;
  life: number;
  full: number;
  size: number;
  smoke: boolean;
  fall: number;
  heat: number;
  floor: number;
}
/** Sparks and smoke. Sparks are thin bright streaks that cool from white to red; smoke rises and spreads. */
export class Sparks {
  readonly mesh: T.Mesh;
  private bits: Bit[] = Array.from({ length: MAX }, () => ({
    p: new T.Vector3(),
    v: new T.Vector3(),
    life: 0,
    full: 1,
    size: 1,
    smoke: false,
    fall: 0,
    heat: 1,
    floor: -9,
  }));
  private next = 0;
  private a: Record<'at' | 'dir' | 'look' | 'tint', T.InstancedBufferAttribute>;
  constructor() {
    const g = new T.InstancedBufferGeometry(),
      q = new T.PlaneGeometry(1, 1);
    g.index = q.index;
    g.setAttribute('position', q.attributes.position);
    g.setAttribute('uv', q.attributes.uv);
    g.instanceCount = MAX;
    const make = (n: number) => new T.InstancedBufferAttribute(new Float32Array(MAX * n), n);
    this.a = { at: make(3), dir: make(3), look: make(3), tint: make(4) };
    for (const [k, v] of Object.entries(this.a)) g.setAttribute(k, v);
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        vertexShader: `attribute vec3 at,dir,look;attribute vec4 tint;varying vec2 q;varying vec4 c;varying float s;void main(){q=uv*2.-1.;c=tint;s=look.z;vec4 m=modelViewMatrix*vec4(at,1.);vec3 d=mat3(modelViewMatrix)*dir;float l=length(d.xy);vec2 x=l>1e-4?d.xy/l:vec2(1.,0.),y=vec2(-x.y,x.x);m.xy+=x*position.x*look.x+y*position.y*look.y;gl_Position=projectionMatrix*m;}`,
        fragmentShader: `varying vec2 q;varying vec4 c;varying float s;float h(vec2 v){return fract(sin(dot(v,vec2(41.3,289.1)))*43758.5);}float n(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){if(s<.5){float a=max(0.,1.-abs(q.y))*max(0.,1.-abs(q.x));a=a*a*(2.+6.*smoothstep(.55,1.,1.-abs(q.y)));gl_FragColor=vec4(c.rgb*a*c.a,0.);}
else{float r=length(q),k=n(q*1.6+s)*.6+n(q*3.7-s)*.3+n(q*8.+s)*.1;float a=smoothstep(1.,.15,r+(.5-k)*.9)*c.a;gl_FragColor=vec4(c.rgb*(.55+.6*k)*a,a);}}`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
  }
  spray(
    at: T.Vector3,
    n: number,
    o: { speed: number; life?: number; size?: number; up?: number; heat?: number; floor?: number },
  ) {
    for (let i = 0; i < n; i++) {
      const b = this.take(),
        a = Math.random() * 6.283,
        e = Math.random() ** 0.6;
      b.p.copy(at);
      b.v
        .set(Math.cos(a) * e, Math.sin(a) * e + (o.up ?? 0.2), Math.random() * 0.9)
        .multiplyScalar(o.speed * (0.35 + Math.random()));
      Object.assign(b, {
        full: (o.life ?? 0.7) * (0.4 + Math.random()),
        size: (o.size ?? 1) * (0.6 + Math.random() * 0.8),
        smoke: false,
        fall: 16,
        heat: o.heat ?? 1,
        floor: o.floor ?? 0.02,
      });
      b.life = b.full;
    }
  }
  smoke(at: T.Vector3, n: number, o: { size: number; life: number; rise: number; dark?: number; spread?: number }) {
    for (let i = 0; i < n; i++) {
      const b = this.take(),
        s = o.spread ?? 0.4;
      b.p.copy(at);
      b.p.x += (Math.random() - 0.5) * s;
      b.p.y += (Math.random() - 0.5) * s;
      b.v.set((Math.random() - 0.5) * 0.7, o.rise * (0.6 + Math.random() * 0.8), 0.3 + Math.random() * 0.3);
      Object.assign(b, {
        full: o.life * (0.7 + Math.random() * 0.6),
        size: o.size * (0.7 + Math.random() * 0.6),
        smoke: true,
        fall: 0,
        heat: o.dark ?? 0.3,
        floor: -9,
      });
      b.life = b.full;
    }
  }
  private take() {
    const b = this.bits[this.next];
    this.next = (this.next + 1) % MAX;
    return b;
  }
  get busy() {
    return this.mesh.visible;
  }
  clear() {
    for (const b of this.bits) b.life = 0;
  }
  tick(dt: number) {
    const { at, dir, look, tint } = this.a;
    let any = false;
    this.bits.forEach((b, i) => {
      if (b.life <= 0) {
        look.setXYZ(i, 0, 0, 0);
        return;
      }
      any = true;
      b.life -= dt;
      const k = Math.max(0, b.life / b.full);
      if (b.smoke) {
        b.v.multiplyScalar(Math.exp(-0.5 * dt));
        b.v.x += Math.sin(b.life * 2.3 + i) * dt * 0.5;
        b.p.addScaledVector(b.v, dt);
        const s = b.size * (0.5 + (1 - k) * 1.9),
          a = Math.min(1, (1 - k) * 7) * k ** 1.3 * 0.62;
        dir.setXYZ(i, Math.cos(i), Math.sin(i + (1 - k) * 0.6), 0);
        look.setXYZ(i, s, s, 1 + ((i * 7.13) % 50));
        tint.setXYZW(i, b.heat, b.heat * 0.98, b.heat * 0.95, a);
      } else {
        b.v.y -= b.fall * dt;
        b.v.multiplyScalar(Math.exp(-0.9 * dt));
        b.p.addScaledVector(b.v, dt);
        if (b.p.z < b.floor) {
          b.p.z = b.floor;
          b.v.z = Math.abs(b.v.z) * 0.4;
        }
        dir.setXYZ(i, b.v.x, b.v.y, b.v.z);
        look.setXYZ(i, 0.1 + b.v.length() * 0.028 * b.size, 0.055 * b.size, 0);
        const q = k * b.heat;
        tint.setXYZW(i, 1, 0.22 + 0.7 * q, 0.03 + 0.75 * q * q, Math.min(1, k * 2.5) * 1.7);
      }
      at.setXYZ(i, b.p.x, b.p.y, b.p.z);
    });
    this.mesh.visible = any;
    if (any) at.needsUpdate = dir.needsUpdate = look.needsUpdate = tint.needsUpdate = true;
  }
}
