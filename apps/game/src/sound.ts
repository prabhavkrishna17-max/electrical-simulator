let ctx: AudioContext | null = null, out: GainNode;
export const sound = { on: true };
/** Browsers allow audio only after a tap. */
export function unlock() { try { if (!ctx) { ctx = new AudioContext(); const c = ctx.createDynamicsCompressor(); out = ctx.createGain(); out.gain.value = 0.7; out.connect(c).connect(ctx.destination); } void ctx.resume(); } catch { ctx = null; } }
function env(at: number, len: number, vol: number) { const g = ctx!.createGain(), t = ctx!.currentTime + at; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + len); g.connect(out); return g; }
function note(at: number, from: number, to: number, len: number, vol: number, type: OscillatorType = 'triangle') { const o = ctx!.createOscillator(), t = ctx!.currentTime + at; o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len); o.connect(env(at, len, vol)); o.start(t); o.stop(t + len); }
function hiss(at: number, len: number, freq: number, vol: number, type: BiquadFilterType = 'bandpass') { const b = ctx!.createBuffer(1, Math.ceil(ctx!.sampleRate * len), ctx!.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(); s.buffer = b; f.type = type; f.frequency.value = freq; s.connect(f).connect(env(at, len, vol)); s.start(ctx!.currentTime + at); }
/** A street-drum beat at the hero's dancing speed, with a brass tune over it. */
function beat() {
  const step = 1 / 1.9 / 4;
  for (let i = 0; i < 48; i++) { const t = i * step, k = i % 16; if ([0, 3, 6, 8, 11, 12, 14].includes(k)) note(t, 170, 55, 0.2, k % 8 ? 0.55 : 0.95, 'sine'); if ([2, 5, 7, 10, 13, 15].includes(k)) hiss(t, 0.06, 2300, 0.4); if (k % 4 === 0) hiss(t, 0.12, 900, 0.4); }
  [[0, 392], [2, 392], [3, 523], [6, 587], [8, 659], [11, 587], [12, 523], [16, 659], [18, 659], [19, 784], [22, 659], [24, 587], [28, 523]].forEach(([i, f]) => { note(i * step, f, f, 0.24, 0.16, 'sawtooth'); note(i * step, f / 2, f / 2, 0.24, 0.12, 'square'); });
}
const FX = {
  tap: () => note(0, 420, 640, 0.07, 0.3), pick: () => note(0, 260, 560, 0.1, 0.35), drop: () => note(0, 380, 200, 0.12, 0.25),
  snap: () => { hiss(0, 0.05, 1800, 0.9); note(0, 220, 90, 0.12, 0.7, 'sine'); note(0.05, 660, 880, 0.1, 0.25); navigator.vibrate?.(25); },
  power: () => { hiss(0, 0.05, 700, 1); note(0, 70, 520, 0.6, 0.35, 'sawtooth'); note(0, 140, 1040, 0.6, 0.12, 'square'); },
  switch: () => { hiss(0, 0.03, 2400, 0.9); hiss(0.03, 0.04, 1100, 0.7); },
  win: () => { note(0, 90, 40, 0.5, 0.9, 'sine'); beat(); navigator.vibrate?.([40, 40, 40]); },
  boom: () => { note(0, 130, 28, 0.9, 1, 'sine'); hiss(0, 0.9, 500, 1.3, 'lowpass'); hiss(0, 0.15, 3000, 0.9); navigator.vibrate?.([80, 40, 160]); },
  zap: () => { for (let i = 0; i < 12; i++) note(i * 0.11, 110 + Math.random() * 50, 95, 0.09, 0.4, 'sawtooth'); hiss(0, 1.3, 5000, 0.3, 'highpass'); navigator.vibrate?.([200, 50, 200]); },
  burn: () => hiss(0, 1.8, 3200, 0.4, 'highpass'), trip: () => { hiss(0, 0.06, 900, 1.2); note(0.03, 300, 80, 0.3, 0.5, 'square'); },
  dark: () => [330, 294, 262, 196].forEach((f, i) => note(i * 0.19, f, f * (i === 3 ? 0.85 : 0.99), i === 3 ? 0.6 : 0.2, 0.25, 'sawtooth')),
};
export function play(name: keyof typeof FX) { if (sound.on && ctx) FX[name](); }
export const bad = (r: string) => play((r in FX ? r : 'dark') as keyof typeof FX);
/** The phone's own voice, if it has one for the language. */
export function speak(text: string, lang: string) {
  const s = globalThis.speechSynthesis; if (!s) return; s.cancel(); if (!sound.on || !text) return;
  const u = new SpeechSynthesisUtterance(text), v = s.getVoices().find((x) => x.lang.replace('_', '-').startsWith(lang.slice(0, 2)) && (lang !== 'en-IN' || x.lang.includes('IN')));
  u.lang = lang; u.rate = 0.95; if (v) u.voice = v; s.speak(u);
}
export const hush = () => { globalThis.speechSynthesis?.cancel(); };
