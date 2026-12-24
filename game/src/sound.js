// sound.js — tiny synthesized paper-and-post sounds, no audio files.
let ctx = null, muted = false;
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator(), g = a.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function rustle(dur = 0.55) { // paper fold: filtered noise sweep
  if (muted) return;
  const a = ac(); if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len);
  const src = a.createBufferSource(); src.buffer = buf;
  const filter = a.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(500, a.currentTime);
  filter.frequency.exponentialRampToValueAtTime(2600, a.currentTime + dur * 0.6);
  filter.frequency.exponentialRampToValueAtTime(700, a.currentTime + dur);
  const g = a.createGain(); g.gain.value = 0.22;
  src.connect(filter).connect(g).connect(a.destination);
  src.start();
}
export const sfx = {
  fold() { rustle(0.7); tone(196, 0.5, 'triangle', 0.08, 392, 0.25); },
  unfold() { rustle(0.45); tone(392, 0.4, 'triangle', 0.07, 196, 0.1); },
  pickup() { tone(659, 0.12, 'triangle', 0.14); tone(880, 0.18, 'triangle', 0.14, null, 0.1); },
  delivered() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.15, null, i * 0.11)); },
  denied() { tone(160, 0.2, 'square', 0.06, 120); },
  truck() { tone(110, 0.35, 'sawtooth', 0.07, 220); },
  rest() { tone(440, 0.3, 'sine', 0.1); tone(660, 0.4, 'sine', 0.1, null, 0.15); },
  combo(n = 2) { [523, 659, 784, 1047, 1319].slice(0, Math.min(5, n + 1)).forEach((f, i) => tone(f, 0.18, 'triangle', 0.14, null, i * 0.07)); },
  weather() { tone(880, 0.15, 'sine', 0.05, 1175); },
};
export function toggleMute() { muted = !muted; return muted; }
