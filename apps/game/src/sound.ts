import type { Place } from './circuit';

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
  'tap' | 'pick' | 'drop' | 'snap' | 'power' | 'switch' | 'win' | 'star' | 'boom' | 'zap' | 'burn' | 'trip' | 'dark',
  (at: number) => void
> = {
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
  dark: () => {
    hiss(0, 0.03, 1900, 0.6);
    hiss(0.4, 0.03, 1900, 0.4);
    note(0.75, 196, 160, 0.5, 0.18);
  },
};
export function play(name: keyof typeof FX, at = 0) {
  if (sound.on && ctx) FX[name](at);
}
export const bad = (r: string) => play((r in FX ? r : 'dark') as keyof typeof FX);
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
