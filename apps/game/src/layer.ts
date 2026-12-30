import * as T from 'three';

/** A point of the photograph: 0 is the middle, 1 is half its height. */
export interface Spot {
  x: number;
  y: number;
}
/**
 * A picture of one thing that the game moves over the photograph.
 * Its file has the colours in the upper half and the mask in the lower half.
 */
export class Card {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  private u: Record<string, T.IUniform>;
  /** Half the width and half the height, as in the photograph. */
  constructor(
    map: T.Texture,
    public half: [number, number],
    view: T.IUniform,
    order = 20,
  ) {
    this.u = {
      map: { value: map },
      view,
      at: { value: new T.Vector2() },
      mid: { value: new T.Vector2() },
      size: { value: new T.Vector2(...half) },
      turn: { value: 0 },
      flip: { value: 1 },
      alpha: { value: 1 },
      gain: { value: 1 },
      disc: { value: 0 },
    };
    this.mesh = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: this.u,
        side: T.DoubleSide, // a mirrored picture shows its back
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        // `mid` is the point of the picture that sits at `at` and that everything turns round
        vertexShader:
          'varying vec2 t,o;uniform vec4 view;uniform vec2 at,size,mid;uniform float turn,flip;void main(){t=uv;vec2 q=position.xy*size-mid;o=q;q.x*=flip;float c=cos(turn),s=sin(turn);q=vec2(c*q.x-s*q.y,s*q.x+c*q.y)+at;gl_Position=vec4((q.x-view.w)/(view.x*view.z),(q.y-view.y)/view.x,0.,1.);}',
        fragmentShader:
          'varying vec2 t,o;uniform sampler2D map;uniform float alpha,gain,disc;void main(){vec2 q=clamp(t,.004,.996);vec4 c=vec4(texture2D(map,vec2(q.x,.5+.5*q.y)).rgb*gain,texture2D(map,vec2(q.x,.5*q.y)).g);float k=alpha;if(disc>0.)k*=1.-smoothstep(disc*.985,disc*1.01,length(o));gl_FragColor=c*k;\n#include <colorspace_fragment>\n}',
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }
  at(x: number, y: number) {
    this.u.at.value.set(x, y);
    return this;
  }
  get spot(): Spot {
    const { x, y } = this.u.at.value as T.Vector2;
    return { x, y };
  }
  /** The point of the picture that `at` means, measured from its middle. */
  hub(x: number, y: number) {
    this.u.mid.value.set(x, y);
    return this;
  }
  scale(k: number) {
    this.u.size.value.set(this.half[0] * k, this.half[1] * k);
    return this;
  }
  turn(a: number) {
    this.u.turn.value = a;
    return this;
  }
  flip(on: boolean) {
    this.u.flip.value = on ? -1 : 1;
    return this;
  }
  alpha(k: number) {
    this.u.alpha.value = k;
    this.mesh.visible = k > 0.002;
    return this;
  }
  /** Brighter or darker than photographed. */
  gain(k: number) {
    this.u.gain.value = k;
    return this;
  }
  /** Show only a round piece of the picture, so that its shadow does not turn with it. */
  disc(r: number) {
    this.u.disc.value = r;
    return this;
  }
  map(t: T.Texture) {
    this.u.map.value = t;
    return this;
  }
  order(n: number) {
    this.mesh.renderOrder = n;
    return this;
  }
}

/** A flat piece in photograph coordinates with its own small shader: `q` runs from -1 to 1 over it, `p` is the point of the photograph. */
export class Flat {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  constructor(view: T.IUniform, shader: string, more: Record<string, T.IUniform>, order: number) {
    this.mesh = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: { view, at: { value: new T.Vector2() }, size: { value: new T.Vector2(1, 1) }, turn: { value: 0 }, ...more },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        vertexShader:
          'varying vec2 q,p;uniform vec4 view;uniform vec2 at,size;uniform float turn;void main(){q=position.xy;vec2 r=q*size;float c=cos(turn),s=sin(turn);p=vec2(c*r.x-s*r.y,s*r.x+c*r.y)+at;gl_Position=vec4((p.x-view.w)/(view.x*view.z),(p.y-view.y)/view.x,0.,1.);}',
        fragmentShader: `varying vec2 q,p;${shader}`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }
  box(x: number, y: number, w: number, h: number, turn = 0) {
    const u = this.mesh.material.uniforms;
    u.at.value.set(x, y);
    u.size.value.set(w, h);
    u.turn.value = turn;
    return this;
  }
  set(name: string, v: number) {
    this.mesh.material.uniforms[name].value = v;
    return this;
  }
}
