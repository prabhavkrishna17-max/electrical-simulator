let ctx: AudioContext | null = null;
let hum: { gain: GainNode } | null = null;
export const sound = { on: true };

/** Browsers allow audio only after a tap. */
export function unlock() { try { ctx ??= new AudioContext(); void ctx.resume(); } catch { ctx = null; } }
function noise(at: number, length: number, freq: number, vol: number, type: BiquadFilterType = 'bandpass') {
  if (!ctx) return;
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = b; f.type = type; f.frequency.value = freq; g.gain.value = vol;
  s.connect(f).connect(g).connect(ctx.destination); s.start(ctx.currentTime + at);
}
function tone(at: number, freq: number, length: number, vol: number) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.frequency.value = freq; o.type = 'triangle'; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + length);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + length);
}
export function play(name: 'tap' | 'screw' | 'switch' | 'breaker' | 'trip' | 'win' | 'turn' | 'tight' | 'crackle' | 'ring') {
  if (!sound.on || !ctx) return;
  if (name === 'tap') noise(0, 0.03, 2200, 0.25);
  if (name === 'screw') for (let i = 0; i < 4; i++) noise(i * 0.06, 0.04, 3200 + i * 200, 0.3);
  if (name === 'turn') noise(0, 0.025, 2400 + Math.random() * 1200, 0.22);
  if (name === 'tight') { noise(0, 0.05, 1500, 1.1); noise(0.05, 0.04, 700, 1); navigator.vibrate?.(35); }
  if (name === 'crackle') for (let i = 0; i < 5; i++) noise(Math.random() * 0.13, 0.012, 4200 + Math.random() * 2500, 0.5, 'highpass');
  if (name === 'switch') { noise(0, 0.02, 2600, 0.8); noise(0.025, 0.03, 1300, 0.5); }
  if (name === 'breaker') { noise(0, 0.05, 900, 1.2); noise(0.04, 0.06, 400, 1); }
  if (name === 'trip') { noise(0, 0.28, 3500, 1.1, 'highpass'); noise(0.05, 0.12, 500, 2); navigator.vibrate?.([60, 40, 160]); }
  if (name === 'ring') for (let i = 0; i < 2; i++) for (let k = 0; k < 9; k++) tone(i * 1.1 + k * 0.05, k % 2 ? 1320 : 1047, 0.06, 0.12);
  if (name === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(i * 0.11, f, 0.45, 0.16));
}
/** Faint 50 Hz mains hum while current flows. */
export function setHum(on: boolean) {
  if (!ctx) return;
  if (!hum) {
    const gain = ctx.createGain(); gain.gain.value = 0;
    for (const [f, v] of [[100, 1], [200, 0.4], [50, 0.6]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = v; o.connect(g).connect(gain); o.start(); }
    gain.connect(ctx.destination); hum = { gain };
  }
  hum.gain.gain.setTargetAtTime(on && sound.on ? 0.012 : 0, ctx.currentTime, 0.1);
}
let wind: { gain: GainNode; tone: BiquadFilterNode } | null = null;
/** Air pushed by the fan: louder and brighter as it speeds up. */
export function setWind(share: number) {
  if (!ctx) return;
  if (!wind) {
    if (!share) return;
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; s.loop = true; f.type = 'lowpass'; g.gain.value = 0; s.connect(f).connect(g).connect(ctx.destination); s.start(); wind = { gain: g, tone: f };
  }
  wind.gain.gain.setTargetAtTime(sound.on ? share ** 2 * 0.07 : 0, ctx.currentTime, 0.9); wind.tone.frequency.setTargetAtTime(160 + share * 520, ctx.currentTime, 0.9);
}
/** Read text aloud with the phone's own voice, if it has one for the language. */
export function speak(text: string, lang: string) {
  const s = globalThis.speechSynthesis; if (!s) return;
  s.cancel(); if (!sound.on || !text) return;
  const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = 0.92;
  const v = s.getVoices().find((x) => x.lang.replace('_', '-').startsWith(lang.slice(0, 2)) && (lang !== 'en-IN' || x.lang.includes('IN')));
  if (v) u.voice = v;
  s.speak(u);
}
export function hush() { globalThis.speechSynthesis?.cancel(); }
