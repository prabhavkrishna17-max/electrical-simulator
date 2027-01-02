import type { Place } from './levels';

/** When the festival drum is hit, in steps of `STEP` seconds, sixteen to a round. */
export const DRUM = [0, 3, 6, 8, 11, 12, 14],
  STEP = 1 / 1.9 / 4;
let ctx: AudioContext | null = null,
  out: GainNode;
export const sound = { on: true };
/** Browsers allow audio only after a tap. */
export function unlock() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      const c = ctx.createDynamicsCompressor();
      out = ctx.createGain();
      out.gain.value = 0.7;
      out.connect(c).connect(ctx.destination);
    }
    void ctx.resume();
  } catch {
    ctx = null;
  }
}
function env(at: number, len: number, vol: number, to: AudioNode = out) {
  const g = ctx!.createGain(),
    t = ctx!.currentTime + at;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  g.connect(to);
  return g;
}
function note(
  at: number,
  from: number,
  end: number,
  len: number,
  vol: number,
  type: OscillatorType = 'triangle',
  to: AudioNode = out,
) {
  const o = ctx!.createOscillator(),
    t = ctx!.currentTime + at;
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(end, t + len);
  o.connect(env(at, len, vol, to));
  o.start(t);
  o.stop(t + len);
}
function hiss(at: number, len: number, freq: number, vol: number, type: BiquadFilterType = 'bandpass', to: AudioNode = out) {
  const b = ctx!.createBuffer(1, Math.ceil(ctx!.sampleRate * len), ctx!.sampleRate),
    d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx!.createBufferSource(),
    f = ctx!.createBiquadFilter();
  s.buffer = b;
  f.type = type;
  f.frequency.value = freq;
  s.connect(f).connect(env(at, len, vol, to));
  s.start(ctx!.currentTime + at);
}
// ---------- what each machine sounds like while it runs ----------
let bed: GainNode | null = null;
/** A sound that stays, until quiet(). It comes up slowly and goes away by itself after a while. */
function layer(vol: number, up: number, long: number) {
  const g = ctx!.createGain(),
    t = ctx!.currentTime;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + up);
  g.gain.setValueAtTime(vol, t + long - 1.2);
  g.gain.linearRampToValueAtTime(0.0001, t + long);
  g.connect(bed!);
  return g;
}
let grain: AudioBuffer | null = null;
function air(o: {
  freq: number;
  q?: number;
  vol: number;
  up?: number;
  long?: number;
  type?: BiquadFilterType;
  wave?: number;
  depth?: number;
  to?: number;
}) {
  const c = ctx!,
    long = o.long ?? 9,
    t = c.currentTime;
  if (!grain) {
    grain = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = grain.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = c.createBufferSource(),
    f = c.createBiquadFilter(),
    g = layer(o.vol, o.up ?? 0.5, long);
  s.buffer = grain;
  s.loop = true;
  f.type = o.type ?? 'bandpass';
  f.frequency.setValueAtTime(o.freq, t);
  if (o.to) f.frequency.linearRampToValueAtTime(o.to, t + (o.up ?? 0.5) * 1.5);
  f.Q.value = o.q ?? 0.7;
  s.connect(f).connect(g);
  s.start();
  s.stop(t + long);
  if (o.wave) {
    const l = c.createOscillator(),
      a = c.createGain();
    l.frequency.setValueAtTime(o.wave * 0.2, t);
    l.frequency.linearRampToValueAtTime(o.wave, t + (o.up ?? 0.5) * 1.4);
    a.gain.value = (o.depth ?? 0.5) * o.vol;
    l.connect(a).connect(g.gain);
    l.start();
    l.stop(t + long - 1.3);
  }
}
function hum(freq: number, vol: number, o: { type?: OscillatorType; up?: number; long?: number; cut?: number } = {}) {
  const c = ctx!,
    long = o.long ?? 9,
    t = c.currentTime,
    x = c.createOscillator(),
    f = c.createBiquadFilter();
  x.type = o.type ?? 'sawtooth';
  x.frequency.setValueAtTime(freq * 0.4, t);
  x.frequency.exponentialRampToValueAtTime(freq, t + (o.up ?? 0.4));
  f.type = 'lowpass';
  f.frequency.value = o.cut ?? 420;
  x.connect(f).connect(layer(vol, o.up ?? 0.4, long));
  x.start();
  x.stop(t + long);
}
/** The festival drum. stage.ts shakes the speakers with the same beat. */
function beat(loud: number, tune: boolean) {
  for (let i = 0; i < 64; i++) {
    const t = i * STEP,
      k = i % 16;
    if (DRUM.includes(k)) note(t, 170, 55, 0.2, (k % 8 ? 0.55 : 0.95) * loud, 'sine', bed!);
    if ([2, 5, 7, 10, 13, 15].includes(k)) hiss(t, 0.06, 2300, 0.4 * loud, 'bandpass', bed!);
    if (k % 4 === 0) hiss(t, 0.12, 900, 0.4 * loud, 'bandpass', bed!);
  }
  if (tune)
    [
      [0, 392],
      [2, 392],
      [3, 523],
      [6, 587],
      [8, 659],
      [11, 587],
      [12, 523],
      [16, 659],
      [18, 659],
      [19, 784],
      [22, 659],
      [24, 587],
      [28, 523],
      [32, 392],
      [34, 392],
      [35, 523],
      [38, 587],
      [40, 659],
      [43, 784],
      [44, 880],
      [48, 784],
      [51, 659],
      [54, 587],
      [56, 523],
    ].forEach(([i, f]) => {
      note(i * STEP, f, f, 0.24, 0.13 * loud, 'sawtooth', bed!);
      note(i * STEP, f / 2, f / 2, 0.24, 0.1 * loud, 'square', bed!);
    });
}
const crickets = (vol: number) => {
  for (let i = 0; i < 16; i++) for (let k = 0; k < 3; k++) note(0.6 + i * 0.55 + k * 0.05, 4300, 4350, 0.035, vol, 'sine', bed!);
};
const RUN: Record<Place, () => void> = {
  bulb: () => {
    crickets(0.03);
    [523, 659, 784].forEach((f, i) => note(i * 0.12, f, f, 0.5, 0.12, 'triangle', bed!));
  },
  fan: () => {
    air({ freq: 180, to: 520, vol: 0.5, up: 2.2, wave: 7, depth: 0.55 });
    hum(100, 0.05, { up: 1.5 });
  },
  tv: () => {
    hiss(0.5, 0.05, 1900, 0.5, 'bandpass', bed!);
    hiss(1.0, 0.05, 1500, 1.1, 'bandpass', bed!);
    air({ freq: 900, vol: 0.16, up: 0.4 });
    air({ freq: 1250, q: 1.6, vol: 0.5, up: 1.9, long: 6 });
    for (const f of [2900, 3050]) note(1.5, f, f, 0.5, 0.05, 'sine', bed!);
  },
  street: () => {
    hum(100, 0.1, { cut: 900, up: 0.1 });
    crickets(0.05);
  },
  wash: () => {
    [1318, 1568, 2093].forEach((f, i) => note(i * 0.13, f, f, 0.16, 0.12, 'sine', bed!));
    air({ freq: 160, vol: 0.8, up: 1.4, wave: 0.9, depth: 0.6 });
    air({ freq: 1100, vol: 0.12, up: 1.4, wave: 0.9, depth: 0.9 });
    hum(50, 0.12, { cut: 160, up: 1.2 });
  },
  lights: () => {
    [
      [0, 1568],
      [0.18, 1318],
      [0.36, 1568],
      [0.54, 2093],
      [0.9, 1760],
      [1.08, 1568],
      [1.5, 2093],
    ].forEach(([t, f]) => {
      note(t, f, f, 1.3, 0.13, 'sine', bed!);
      note(t, f * 2.76, f * 2.76, 0.6, 0.04, 'sine', bed!);
    });
    crickets(0.03);
  },
  sound: () => beat(1, true),
  pump: () => {
    hum(97, 0.22, { cut: 520, up: 0.8 });
    air({ freq: 1500, vol: 0.3, up: 1.2 });
    air({ freq: 420, vol: 0.35, up: 1.2, wave: 5, depth: 0.4 });
  },
  cooler: () => {
    note(0, 2093, 2093, 0.16, 0.16, 'sine', bed!);
    note(0.2, 2637, 2637, 0.24, 0.16, 'sine', bed!);
    air({ freq: 300, to: 760, vol: 0.4, up: 2 });
    hum(50, 0.05, { up: 1.5 });
  },
  wheel: () => {
    beat(0.55, true);
    air({ freq: 1000, vol: 0.1, up: 1.5 });
    hum(60, 0.08, { up: 1.5, cut: 200 });
  },
  temple: () => {
    // two bronze bells, one after the other
    for (let i = 0; i < 6; i++)
      for (const [k, v] of [
        [1, 0.16],
        [2.01, 0.09],
        [2.74, 0.06],
        [4.1, 0.03],
      ])
        note(i * 1.1, (i % 2 ? 520 : 440) * k, (i % 2 ? 520 : 440) * k, 2.4 / k ** 0.4, v, 'sine', bed!);
    crickets(0.02);
  },
  farm: () => {
    air({ freq: 700, vol: 0.6, up: 0.9, wave: 6, depth: 0.25 });
    air({ freq: 2100, vol: 0.22, up: 0.9 });
    hum(97, 0.1, { cut: 400, up: 0.6 });
    crickets(0.04);
  },
  stairs: () => {
    crickets(0.02);
    [659, 880].forEach((f, i) => note(i * 0.12, f, f, 0.45, 0.1, 'triangle', bed!));
  },
  tea: () => {
    air({ freq: 3000, vol: 0.12, up: 1.2 }); // the boiler sings
    air({ freq: 420, vol: 0.3, up: 0.3, long: 2.6, wave: 31, depth: 0.5 }); // the mixer
    [0.5, 1.3, 1.45, 3.1, 3.9].forEach((t) => note(t, 3100, 3000, 0.16, 0.06, 'sine', bed!)); // glasses
    hum(50, 0.04, { up: 0.5 });
  },
  lorry: () => {
    // a horn that knows a tune
    [
      [0, 392, 0.22],
      [0.24, 494, 0.22],
      [0.48, 587, 0.22],
      [0.72, 784, 0.5],
      [1.3, 587, 0.22],
      [1.54, 784, 0.7],
    ].forEach(([t, f, d]) => {
      note(t, f, f, d, 0.12, 'sawtooth', bed!);
      note(t, f * 1.26, f * 1.26, d, 0.07, 'sawtooth', bed!);
    });
    hum(41, 0.25, { cut: 150, up: 0.6 });
  },
  bath: () => {
    air({ freq: 5200, vol: 0.28, up: 0.6 });
    air({ freq: 1700, vol: 0.3, up: 0.6, wave: 3, depth: 0.15 });
    hum(50, 0.03, { up: 0.6 });
  },
  clinic: () => {
    hum(50, 0.1, { cut: 220, up: 0.6 });
    air({ freq: 240, vol: 0.18, up: 0.8 });
    [0.2, 0.42].forEach((t) => note(t, 1760, 1760, 0.12, 0.1, 'sine', bed!));
  },
  factory: () => {
    hum(74, 0.14, { cut: 420, up: 1.2 });
    air({ freq: 600, vol: 0.2, up: 1.2 });
    for (let i = 0; i < 20; i++) {
      hiss(0.7 + i * 0.42, 0.05, 1900, 0.32, 'bandpass', bed!);
      note(0.72 + i * 0.42, 130, 90, 0.09, 0.22, 'sine', bed!);
    }
  },
  mill: () => {
    hum(98, 0.18, { cut: 460, up: 1.4 });
    air({ freq: 900, vol: 0.4, up: 1.6, wave: 4, depth: 0.5 });
    for (let i = 0; i < 24; i++) note(1 + i * 0.33, 95, 60, 0.12, 0.3, 'sine', bed!);
  },
  stadium: () => {
    // the crowd sees the pitch again
    air({ freq: 850, vol: 0.9, up: 1.4, long: 8, wave: 0.35, depth: 0.25 });
    air({ freq: 1500, q: 1.3, vol: 0.5, up: 1.8, long: 7 });
    for (const t of [0.4, 0.75]) for (const f of [2750, 2900]) note(t, f, f, 0.26, 0.06, 'sine', bed!);
    hum(100, 0.05, { cut: 700, up: 0.2 });
  },
};
export function run(p: Place) {
  if (!sound.on || !ctx) return;
  quiet();
  bed = ctx.createGain();
  bed.connect(out);
  RUN[p]();
}
export function quiet() {
  if (!ctx || !bed) return;
  const b = bed;
  bed = null;
  b.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
  setTimeout(() => b.disconnect(), 600);
}
const FX: Record<
  | 'tap'
  | 'pick'
  | 'drop'
  | 'snap'
  | 'power'
  | 'switch'
  | 'win'
  | 'star'
  | 'boom'
  | 'zap'
  | 'burn'
  | 'trip'
  | 'dark'
  | 'dead'
  | 'pop'
  | 'weak'
  | 'flap'
  | 'clank'
  | 'find'
  | 'spark'
  | 'wrong',
  (at: number) => void
> = {
  /** Wings. */
  flap: () => {
    for (let i = 0; i < 5; i++) hiss(i * 0.085, 0.07, 620 - i * 40, 0.55 - i * 0.08);
  },
  /** Iron falls on iron. */
  clank: () => {
    for (const [f, v] of [
      [523, 0.3],
      [1290, 0.18],
      [2210, 0.1],
    ])
      note(0, f, f * 0.985, 0.35, v, 'triangle');
    hiss(0, 0.04, 2300, 0.9);
  },
  find: () => {
    note(0, 660, 660, 0.22, 0.2, 'sine');
    note(0.1, 990, 990, 0.4, 0.2, 'sine');
  },
  spark: () => {
    hiss(0, 0.22, 4200, 0.9, 'highpass');
    note(0, 180, 60, 0.12, 0.5, 'sawtooth');
    navigator.vibrate?.(60);
  },
  wrong: () => {
    note(0, 220, 190, 0.16, 0.28, 'triangle');
    note(0.14, 175, 150, 0.26, 0.28, 'triangle');
  },
  star: (at) => {
    const f = 880 * 2 ** (Math.round(at / 0.22) / 6);
    note(at, f, f, 0.5, 0.2, 'sine');
    note(at, f * 2.76, f * 2.76, 0.25, 0.05, 'sine');
  },
  tap: () => hiss(0, 0.025, 1700, 0.7),
  pick: () => hiss(0, 0.07, 1100, 0.35),
  drop: () => {
    hiss(0, 0.04, 700, 0.7);
    note(0, 140, 80, 0.06, 0.4, 'sine');
  },
  snap: () => {
    hiss(0, 0.03, 2600, 0.9);
    hiss(0.05, 0.03, 1500, 0.5);
    note(0, 190, 80, 0.08, 0.5, 'sine');
    navigator.vibrate?.(25);
  },
  power: () => {
    hiss(0, 0.03, 1900, 1.2);
    hiss(0.02, 0.05, 700, 1);
    note(0, 150, 60, 0.08, 0.8, 'sine');
  },
  switch: () => {
    hiss(0, 0.03, 2400, 0.9);
    hiss(0.03, 0.04, 1100, 0.7);
  },
  win: () => {
    note(0, 90, 40, 0.5, 0.9, 'sine');
    navigator.vibrate?.([40, 40, 40]);
  },
  boom: () => {
    note(0, 130, 28, 0.9, 1, 'sine');
    hiss(0, 0.9, 500, 1.3, 'lowpass');
    hiss(0, 0.15, 3000, 0.9);
    navigator.vibrate?.([80, 40, 160]);
  },
  zap: () => {
    for (let i = 0; i < 12; i++) note(i * 0.11, 110 + Math.random() * 50, 95, 0.09, 0.4, 'sawtooth');
    hiss(0, 1.3, 5000, 0.3, 'highpass');
    navigator.vibrate?.([200, 50, 200]);
  },
  burn: () => hiss(0, 1.8, 3200, 0.4, 'highpass'),
  trip: () => {
    hiss(0, 0.06, 900, 1.2);
    note(0.03, 300, 80, 0.3, 0.5, 'square');
  },
  /** The street has no power any more: everything runs down. */
  dead: () => {
    note(0, 240, 45, 0.7, 0.35, 'sine');
    hiss(0, 0.05, 700, 0.5);
  },
  pop: () => {
    for (let i = 0; i < 7; i++) {
      const f = 2400 + Math.random() * 2600;
      note(0.03 + i * 0.05 * Math.random() * 2, f, f * 0.96, 0.14, 0.1, 'sine');
    }
    hiss(0, 0.12, 4200, 1.1, 'highpass');
    note(0, 220, 60, 0.12, 0.7, 'sine');
    navigator.vibrate?.(70);
  },
  /** The motor hums but cannot turn. */
  weak: () => {
    note(0, 98, 96, 2.4, 0.3, 'sawtooth');
    note(0, 49, 48, 2.4, 0.4, 'sine');
  },
  dark: () => {
    hiss(0, 0.03, 1900, 0.6);
    hiss(0.4, 0.03, 1900, 0.4);
    note(0.75, 196, 160, 0.5, 0.18);
  },
};
export type FxName = keyof typeof FX;
const LIKE: Record<string, keyof typeof FX> = { over: 'trip' };
export function play(name: keyof typeof FX, at = 0) {
  if (sound.on && ctx) FX[name](at);
}
// ---------- sounds that last as long as something runs ----------
type Hum = 'bell' | 'motor' | 'magnet' | 'crank' | 'heat';
const hums = new Map<Hum, { gain: GainNode; pitch: AudioParam[]; stop: () => void }>();
/** `k` is how strong it is; 0 is silent. */
export function keep(name: Hum, k: number) {
  const now = hums.get(name);
  if (!ctx || !sound.on || k <= 0) {
    if (now) {
      hums.delete(name);
      now.gain.gain.setTargetAtTime(0, ctx?.currentTime ?? 0, 0.04);
      setTimeout(now.stop, 400);
    }
    return;
  }
  const at = ctx.currentTime;
  if (now) {
    now.gain.gain.setTargetAtTime(k * LOUD[name], at, 0.05);
    now.pitch.forEach((p, i) => p.setTargetAtTime(TONES[name][i] * (name === 'bell' ? 1 : 0.6 + 0.4 * k), at, 0.08));
    return;
  }
  const gain = ctx.createGain(),
    all: AudioScheduledSourceNode[] = [],
    pitch: AudioParam[] = [];
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(k * LOUD[name], at, 0.03);
  gain.connect(out);
  // a bell is struck many times a second, so its tones are chopped
  const chop = ctx.createGain();
  chop.connect(gain);
  if (name === 'bell') {
    const beat = ctx.createOscillator(),
      deep = ctx.createGain();
    beat.type = 'sawtooth';
    beat.frequency.value = 21;
    deep.gain.value = -0.45;
    chop.gain.value = 0.55;
    beat.connect(deep).connect(chop.gain);
    beat.start();
    all.push(beat);
  }
  TONES[name].forEach((f, i) => {
    const o = ctx!.createOscillator(),
      v = ctx!.createGain();
    o.type = name === 'bell' ? 'sine' : i ? 'sawtooth' : 'triangle';
    o.frequency.value = f;
    v.gain.value = 1 / (i + 1);
    o.connect(v).connect(chop);
    o.start();
    all.push(o);
    pitch.push(o.frequency);
  });
  hums.set(name, {
    gain,
    pitch,
    stop: () => {
      all.forEach((o) => o.stop());
      gain.disconnect();
    },
  });
}
const TONES: Record<Hum, number[]> = {
    bell: [2093, 4310, 5870],
    motor: [92, 184, 371],
    magnet: [100, 200],
    crank: [58, 117, 236],
    heat: [100, 203, 611],
  },
  LOUD: Record<Hum, number> = { bell: 0.12, motor: 0.09, magnet: 0.05, crank: 0.1, heat: 0.07 };
export const silence = () => hums.forEach((_, n) => keep(n, 0));
export const bad = (r: string) => play(LIKE[r] ?? ((r in FX ? r : 'dark') as keyof typeof FX));
// ---------- the night game: voices of the street, and a tune that grows ----------
/** The five notes of Mohanam, a raga that always sounds glad. */
const SCALE = [0, 2, 4, 7, 9],
  SA = 293.66;
const swara = (n: number) => SA * 2 ** (Math.floor(n / 5) + SCALE[((n % 5) + 5) % 5] / 12);
/** Many throats at once. `glad`: a cheer that goes up; otherwise a groan that sinks. */
function crowd(at: number, many: number, loud: number, glad: boolean) {
  const c = ctx!;
  for (let i = 0; i < many; i++) {
    const t = c.currentTime + at + Math.random() * 0.16,
      long = glad ? 0.55 + Math.random() * 0.5 : 0.9 + Math.random() * 0.5,
      f = glad ? 270 + Math.random() * 260 : 130 + Math.random() * 170,
      voice = c.createOscillator(),
      g = c.createGain();
    voice.type = 'sawtooth';
    const way = glad ? [0.82, 1.16, 1.02] : [1.08, 0.94, 0.72];
    voice.frequency.setValueAtTime(f * way[0], t);
    voice.frequency.linearRampToValueAtTime(f * way[1], t + long * 0.3);
    voice.frequency.linearRampToValueAtTime(f * way[2], t + long);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime((loud * 1.6) / Math.sqrt(many), t + 0.05 + Math.random() * 0.05);
    g.gain.setValueAtTime((loud * 1.6) / Math.sqrt(many), t + long * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0008, t + long);
    // the mouth: "ey" turns into "ee", or "aa" turns into "oh"
    for (const [from, to, v] of glad
      ? [
          [560, 380, 1],
          [1900, 2350, 0.7],
          [2900, 3000, 0.25],
        ]
      : [
          [720, 480, 1],
          [1150, 820, 0.6],
        ]) {
      const m = c.createBiquadFilter(),
        k = c.createGain();
      m.type = 'bandpass';
      m.Q.value = 7;
      m.frequency.setValueAtTime(from, t);
      m.frequency.linearRampToValueAtTime(to, t + long * 0.5);
      k.gain.value = v;
      voice.connect(m).connect(k).connect(g);
    }
    g.connect(out);
    voice.start(t);
    voice.stop(t + long);
  }
}
export const street = {
  /** The finger has reached the next pole. */
  tick(n: number) {
    if (!sound.on || !ctx) return;
    hiss(0, 0.025, 2200 + n * 160, 0.5);
    note(0, swara(n) * 2, swara(n) * 2, 0.07, 0.07, 'sine');
    navigator.vibrate?.(8);
  },
  /** A house has light again: one note higher each time, and its people are glad. */
  lit(n: number, many: number) {
    if (!sound.on || !ctx) return;
    const f = swara(Math.min(n, 17) + 2);
    note(0, f, f, 0.5, 0.26, 'triangle');
    note(0, f * 2, f * 2, 0.3, 0.1, 'sine');
    note(0.02, f * 3, f * 3, 0.16, 0.04, 'sine');
    hiss(0, 0.03, 2600, 0.7);
    if (many) crowd(0.04, Math.min(9, 2 + many), 0.2 + Math.min(0.25, n * 0.025), true);
    navigator.vibrate?.(18);
  },
  cheer(k: number) {
    if (sound.on && ctx) crowd(0, 7 + Math.round(5 * k), 0.34 + 0.2 * k, true);
  },
  groan(k: number) {
    if (sound.on && ctx) crowd(0.08, 5 + Math.round(5 * k), 0.34 + 0.2 * k, false);
  },
  /** A firework over the roofs. */
  rocket(at: number) {
    if (!sound.on || !ctx) return;
    note(at, 500, 1500, 0.3, 0.05, 'sine');
    hiss(at + 0.34, 0.5, 900, 0.8, 'lowpass');
    for (let i = 0; i < 6; i++) hiss(at + 0.5 + i * 0.06, 0.04, 3500 + 400 * i, 0.3);
  },
  thunder() {
    if (!sound.on || !ctx) return;
    hiss(0, 0.2, 2600, 0.7);
    hiss(0.05, 1.8, 180, 2.2, 'lowpass');
    note(0.05, 70, 32, 1.4, 0.7, 'sine');
  },
  gift() {
    if (sound.on && ctx) [0, 2, 4, 7].forEach((n, i) => note(i * 0.07, swara(n + 3), swara(n + 3), 0.4, 0.18, 'triangle'));
  },
  rise() {
    if (!sound.on || !ctx) return;
    [0, 1, 2, 3, 4, 5, 7].forEach((n, i) => {
      note(i * 0.11, swara(n), swara(n), 0.9, 0.15, 'triangle');
      note(i * 0.11, swara(n) * 2, swara(n) * 2, 0.7, 0.05, 'sine');
    });
  },
};
/** A drum tune in layers. Level 0 is only the night, 5 is the whole party. */
let band: { gain: GainNode; at: number; step: number; level: number; timer: number } | null = null;
const TUNE = [5, -1, 7, -1, 8, -1, 7, 5, 4, -1, 5, -1, 7, -1, -1, -1, 5, -1, 7, 8, 10, -1, 8, 7, 5, -1, 4, 2, 5, -1, -1, -1];
function hit(g: GainNode, t: number, i: number, level: number) {
  const k = i % 16,
    at = t - ctx!.currentTime;
  if (k % 4 === 2 && level < 2) note(at, 4300, 4350, 0.03, 0.02, 'sine', g);
  if (level < 1) return;
  if (DRUM.includes(k)) note(at, 150, 52, 0.2, (k % 8 ? 0.34 : 0.6) * (0.7 + level * 0.08), 'sine', g);
  if (k % 8 === 0) note(at, SA / 4, SA / 4, 0.55, 0.16, 'triangle', g);
  if (level > 1 && [2, 5, 7, 10, 13, 15].includes(k)) hiss(at, 0.05, 2300, 0.22, 'bandpass', g);
  if (level > 1 && k % 8 === 4) hiss(at, 0.09, 1100, 0.34, 'bandpass', g);
  const n = TUNE[i % 32];
  if (level > 2 && n >= 0) {
    note(at, swara(n), swara(n), 0.2, 0.08, 'sawtooth', g);
    if (level > 3) note(at, swara(n + 5), swara(n + 5), 0.2, 0.05, 'square', g);
  }
  if (level > 4 && k % 2 === 1) note(at, swara(10 + ((i * 3) % 5)), swara(10 + ((i * 3) % 5)), 0.1, 0.045, 'sine', g);
}
export function music(level: number) {
  if (!ctx || !sound.on || level < 0) {
    if (band) {
      clearInterval(band.timer);
      const g = band.gain;
      if (ctx) g.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
      setTimeout(() => g.disconnect(), 900);
      band = null;
    }
    return;
  }
  if (band) {
    band.level = level;
    return;
  }
  const gain = ctx.createGain();
  gain.gain.value = 0.75;
  gain.connect(out);
  const b = (band = { gain, at: ctx.currentTime + 0.08, step: 0, level, timer: 0 });
  b.timer = window.setInterval(() => {
    if (!ctx || ctx.state !== 'running') return;
    if (b.at < ctx.currentTime - 0.2) b.at = ctx.currentTime + 0.05; // the phone was asleep
    for (; b.at < ctx.currentTime + 0.25; b.at += STEP) hit(b.gain, b.at, b.step++, b.level);
  }, 90);
}
/** The phone's own voice. If the phone has voices but none for this language, it stays silent: a wrong voice reads nonsense. */
export function speak(text: string, lang: string) {
  const s = globalThis.speechSynthesis;
  if (!s) return;
  s.cancel();
  if (!sound.on || !text) return;
  const all = s.getVoices(),
    mine = all.filter((v) => v.lang.replace('_', '-').startsWith(lang.slice(0, 2))),
    voice = mine.find((v) => v.lang.includes('IN')) ?? mine[0];
  if (all.length && !voice) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = 0.95;
  if (voice) u.voice = voice;
  s.speak(u);
}
export const hush = () => {
  globalThis.speechSynthesis?.cancel();
};
/** The phone was locked or another app is in front. */
export const rest = () => {
  void ctx?.suspend().catch(() => {});
};
export const wake = () => {
  void ctx?.resume().catch(() => {});
};
