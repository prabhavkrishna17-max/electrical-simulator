import * as T from 'three';
import lightUrl from './baked/light.webp';
import baked from './baked/vertices.json';
import { MAX_LIGHT } from './baked/format';
import means from './photos/means.json';
import { ALBEDO, LIGHTMAP, LIGHTS, WALL_BAND, type Look } from './room';

/** Photographed surfaces: colour (`x.webp`) and bumps (`x_n.webp`). */
const FILES = import.meta.glob('./photos/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const loader = new T.TextureLoader(), waiting: Promise<unknown>[] = [];
function load(url: string, colour: boolean): T.Texture {
  let done!: () => void; waiting.push(new Promise<void>((r) => { done = r; }));
  const t = loader.load(url, () => done(), undefined, () => done());
  t.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
}
const cache = new Map<string, T.Texture>();
export function photo(name: string, colour = true): T.Texture { if (!cache.has(name)) cache.set(name, load(FILES[`./photos/${name}.webp`], colour)); return cache.get(name)!; }
export const ready = () => Promise.all(waiting);

const lightMap = load(lightUrl, false); lightMap.generateMipmaps = false; lightMap.minFilter = T.LinearFilter; lightMap.wrapS = lightMap.wrapT = T.ClampToEdgeWrapping;
/** How strongly each baked light shines now: window, lamp 1, lamp 2, work light. */
export const mix = { value: new T.Vector4(1, 0, 0, 1) };
/** Where the main wall is cut open: brighter means nearer the middle of the cut. */
const cutEl = document.createElement('canvas'); cutEl.width = 900; cutEl.height = 750;
const cutMap = new T.CanvasTexture(cutEl); cutMap.generateMipmaps = false; cutMap.minFilter = T.LinearFilter;
const WALL = { w: 3.6, h: 3 };
export function cutWall(lines: [number, number, number, number][], boxes: [number, number, number, number][]) {
  const c = cutEl.getContext('2d')!, k = cutEl.width / WALL.w, X = (x: number) => (x + WALL.w / 2) * k, Y = (y: number) => (WALL.h - y) * k;
  c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, cutEl.width, cutEl.height);
  c.lineCap = c.lineJoin = 'round'; c.globalCompositeOperation = 'lighten';
  for (let i = 0; i <= 20; i++) { // nested strokes build a slope that the shader can roughen
    const v = Math.round((i / 20) * 255), grow = (1 - i / 20) * 0.1;
    c.strokeStyle = c.fillStyle = `rgb(${v},${v},${v})`; c.lineWidth = (0.045 + grow) * k;
    for (const [a, b, d, e] of lines) { c.beginPath(); c.moveTo(X(a), Y(b)); c.lineTo(X(d), Y(e)); c.stroke(); }
    for (const [x, y, w, h] of boxes) c.fillRect(X(x - w / 2 - grow / 2 + 0.02), Y(y + h / 2 + grow / 2 - 0.02), (w + grow - 0.04) * k, (h + grow - 0.04) * k);
  }
  cutMap.needsUpdate = true;
}

const glsl = (v: readonly number[]) => `vec3(${v.map((x) => x.toFixed(4)).join(',')})`;
/** Reflections come from a picture of this room, corrected for where the surface is. */
T.ShaderChunk.envmap_physical_pars_fragment = T.ShaderChunk.envmap_physical_pars_fragment.replace(
  'vec4 envMapColor = textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) );',
  `vec3 atW = ( ( vec4( - vViewPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
   vec3 far1 = ( vec3( 1.8, 3.0, 6.0 ) - atW ) / reflectVec, far0 = ( vec3( - 1.8, 0.0, 0.0 ) - atW ) / reflectVec, farM = max( far1, far0 );
   vec3 boxed = atW + reflectVec * max( min( min( farM.x, farM.y ), farM.z ), 0.0 ) - vec3( 0.0, 1.5, 2.6 );
   vec4 envMapColor = textureLod( envMap, normalize( mix( boxed, reflectVec, roughness * roughness ) ), roughnessToMip( roughness ) );`);

/** Replace live diffuse light with the baked light, keeping live highlights and moving shadows. */
function useBaked(m: T.MeshStandardMaterial, chart: boolean, wall: boolean) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uMix: mix, uBaked: { value: lightMap }, uCut: { value: cutMap }, uBrick: { value: photo('brick') }, uBrickN: { value: photo('brick_n', false) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform vec4 uMix; varying vec3 vRest; varying vec3 vWork; varying vec2 vL; varying vec3 vWp;
      ${chart ? 'attribute vec2 lightUv;' : 'attribute vec3 l0; attribute vec3 l1; attribute vec3 l2; attribute vec3 l3;'}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvWp = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
      ${chart ? 'vL = lightUv;' : `vRest = ( l0 * l0 * uMix.x + l1 * l1 * uMix.y + l2 * l2 * uMix.z ) * ${MAX_LIGHT.toFixed(1)}; vWork = l3 * l3 * uMix.w * ${MAX_LIGHT.toFixed(1)};`}`);
    const maps = T.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', `
      vec3 wN = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ), wG = normalize( ( vec4( nonPerturbedNormal, 0.0 ) * viewMatrix ).xyz );
      ${chart ? 'vec3 e0 = tile( vec2( 0.0, 0.0 ) ), e1 = tile( vec2( 1.0, 0.0 ) ), e2 = tile( vec2( 0.0, 1.0 ) ), e3 = tile( vec2( 1.0, 1.0 ) );' : 'vec3 e0 = vRest, e1 = vec3( 0.0 ), e2 = vec3( 0.0 ), e3 = vWork;'}
      vec3 rest = e0 ${chart ? `* uMix.x + e1 * uMix.y * lean( wN, wG, ${glsl(LIGHTS.lamp1.at)} ) + e2 * uMix.z * lean( wN, wG, ${glsl(LIGHTS.lamp2.at)} )` : ''};
      vec3 work = e3 ${chart ? '* uMix.w' : ''} * lean( wN, wG, ${glsl(LIGHTS.work.at)} );
      #if NUM_SPOT_LIGHT_SHADOWS > 0
        work *= mix( 0.3, 1.0, receiveShadow ? getShadow( spotShadowMap[ 0 ], spotLightShadows[ 0 ].shadowMapSize, 1.0, spotLightShadows[ 0 ].shadowBias, 3.0, vSpotLightCoord[ 0 ] ) : 1.0 );
      #endif
      vec3 bakedE = ( rest + work ) * cavity; irradiance += bakedE;`)
      .replace('radiance += iblRadiance;', 'radiance += iblRadiance * min( 1.0, dot( bakedE, vec3( 0.45 ) ) * 1.6 + 0.12 );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec4 uMix; uniform sampler2D uBaked, uCut, uBrick, uBrickN; varying vec3 vRest; varying vec3 vWork; varying vec2 vL; varying vec3 vWp;
      vec3 tile( vec2 t ) { vec3 c = texture2D( uBaked, ( vL + t ) * 0.5 ).rgb; return c * c * ${MAX_LIGHT.toFixed(1)}; }
      /** Bumps facing the light catch more of it. */
      float lean( vec3 n, vec3 g, vec3 at ) { vec3 l = normalize( at - vWp ); return mix( 1.0, clamp( max( dot( n, l ), 0.0 ) / max( dot( g, l ), 0.08 ), 0.0, 2.2 ), 0.75 ); }
      float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
      float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h21( i ), h21( i + vec2( 1, 0 ) ), f.x ), mix( h21( i + vec2( 0, 1 ) ), h21( i + 1.0 ), f.x ), f.y ); }
      float fbm( vec2 p ) { return vn( p ) * 0.5 + vn( p * 2.3 ) * 0.27 + vn( p * 5.1 ) * 0.15 + vn( p * 11.7 ) * 0.08; }
      float cutAt( vec2 p ) { return texture2D( uCut, vec2( p.x / 3.6 + 0.5, p.y / 3.0 ) ).r + ( fbm( p * 34.0 ) - 0.5 ) * 0.42; }
      float cavity = 1.0;`)
      .replace('#include <map_fragment>', `#include <map_fragment>${wall ? `
        float band = smoothstep( -0.0012, 0.0012, vWp.y - ${WALL_BAND.y.toFixed(3)} + ( vn( vWp.xz * 22.0 ) - 0.5 ) * 0.003 );
        float stripe = band * ( 1.0 - smoothstep( 0.0, 0.002, vWp.y - ${(WALL_BAND.y + 0.028).toFixed(3)} ) );
        vec2 flatP = vec2( vWp.x + vWp.z, vWp.y );
        vec3 paint = mix( mix( ${glsl(WALL_BAND.lower)}, ${glsl(ALBEDO.wall)}, band ), vec3( 0.2, 0.05, 0.03 ), stripe );
        float worn = smoothstep( 0.79, 0.84, fbm( flatP * 5.0 ) + fbm( flatP * 40.0 ) * 0.12 - smoothstep( 0.0, 0.5, vWp.y ) * 0.03 );
        float grime = fbm( flatP * 1.7 ) * 0.22 + smoothstep( 0.45, 0.1, vWp.y ) * 0.2 * fbm( flatP * 7.0 );
        diffuseColor.rgb = diffuseColor.rgb / ${glsl(ALBEDO.wall)} * mix( paint, vec3( 0.55, 0.5, 0.42 ), worn * 0.55 ) * ( 1.06 - grime );` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${wall ? `
        #ifdef MAIN_WALL
        { vec2 p = vWp.xy; float c = cutAt( p ), rim = smoothstep( 0.3, 0.36, c ), inside = smoothstep( 0.49, 0.53, c );
          if ( rim > 0.0 ) {
            vec2 b = p / vec2( 0.92, 0.92 );
            vec3 brick = texture2D( uBrick, b ).rgb, bn = texture2D( uBrickN, b ).xyz * 2.0 - 1.0;
            float e = 0.004; vec2 slope = vec2( cutAt( p + vec2( e, 0 ) ) - cutAt( p - vec2( e, 0 ) ), cutAt( p + vec2( 0, e ) ) - cutAt( p - vec2( 0, e ) ) );
            float grit = fbm( p * 260.0 );
            vec3 plaster = mix( vec3( 0.42, 0.39, 0.34 ), vec3( 0.62, 0.59, 0.53 ), grit ), dusty = mix( brick, vec3( 0.5, 0.42, 0.34 ), 0.12 + 0.35 * smoothstep( 0.5, 0.75, fbm( p * 21.0 ) ) );
            diffuseColor.rgb = mix( diffuseColor.rgb, mix( plaster, dusty, inside ), rim );
            vec3 n = mix( normalize( vec3( slope * 2.6 + ( grit - 0.5 ) * 0.5, 1.0 ) ), normalize( vec3( bn.xy * 1.3, 1.0 ) ), inside );
            normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( n, 0.0 ) ).xyz ), rim ) );
            // The cut is about 2 cm deep: its upper left edge throws a shadow into it.
            vec2 toL = normalize( vec2( ${LIGHTS.work.at[0]} - p.x, ${LIGHTS.work.at[1]} - p.y ) + 1e-4 );
            float hidden = 1.0 - smoothstep( 0.44, 0.56, min( cutAt( p + toL * 0.007 ), cutAt( p + toL * 0.013 ) ) );
            cavity = mix( 1.0, mix( 0.5, 1.0, smoothstep( 0.5, 0.95, c ) ) * ( 1.0 - 0.45 * hidden ), inside );
            roughnessFactor = mix( roughnessFactor, 1.0, rim );
          }
        }
        #endif` : ''}`)
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\nreflectedLight.directDiffuse = vec3( 0.0 );')
      .replace('#include <lights_fragment_maps>', maps);
  };
  m.customProgramCacheKey = () => `baked${chart}${wall}`;
  return m;
}

/** Photo name, size it covers in metres, shine and bump strength for each look. */
const RECIPE: Partial<Record<Look, [string, number, number, number]>> = {
  wall: ['plaster', 1.7, 0.72, 1], ceiling: ['plaster', 2, 0.95, 0.7], floor: ['floor', 2.08, 0.3, 0.8], wood: ['wood', 0.7, 0.42, 0.8], door: ['wood', 0.9, 0.5, 0.8],
  sheet: ['cloth', 0.27, 0.95, 1], pillow: ['cloth', 0.27, 0.95, 1], blanket: ['cloth', 0.45, 1, 1.8], curtain: ['cloth', 0.27, 0.95, 1], rubble: ['plaster', 0.2, 1, 1.5], clay: ['brick', 0.5, 1, 1],
};
export function look(l: Look, chart: boolean, main = false): T.Material {
  if (l === 'sky') return new T.MeshBasicMaterial({ color: new T.Color(0.03, 0.05, 0.12) });
  const a = ALBEDO[l], r = RECIPE[l], metal = l === 'steel' || l === 'alu';
  const m = new T.MeshStandardMaterial({ roughness: { steel: 0.22, alu: 0.42, fan: 0.38, red: 0.4, black: 0.4, green: 0.4, dark: 0.5, toolbox: 0.38, skirting: 0.45 }[l as string] ?? r?.[2] ?? 0.7, metalness: metal ? 0.95 : 0, side: l === 'curtain' ? T.DoubleSide : T.FrontSide });
  if (r) {
    const [name, size, , bump] = r, mean = (means as Record<string, number[]>)[name];
    const set = (t: T.Texture) => { const c = t.clone(); c.repeat.set(1 / size, 1 / size); waiting.push(ready0(t).then(() => { c.needsUpdate = true; })); return c; };
    m.map = set(photo(name)); m.normalMap = set(photo(`${name}_n`, false)); m.normalScale.setScalar(bump);
    m.color.setRGB(a[0] / mean[0], a[1] / mean[1], a[2] / mean[2]);
  } else m.color.setRGB(...a);
  if (main) m.defines = { ...m.defines, MAIN_WALL: '' };
  return useBaked(m, chart, l === 'wall');
}
const ready0 = (t: T.Texture) => new Promise<void>((ok) => { const w = () => ((t.image as HTMLImageElement | undefined)?.width ? ok() : setTimeout(w, 20)); w(); });

/** Baked light for the props, four colours per point. */
export function propLight(): { take: (n: number) => Uint8Array } {
  const raw = Uint8Array.from(atob(baked.data), (c) => c.charCodeAt(0)); let at = 0;
  return { take: (n) => raw.subarray(at * 12, (at += n) * 12) };
}
export { LIGHTMAP };
