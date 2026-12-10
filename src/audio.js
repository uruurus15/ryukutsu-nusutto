// WebAudio で合成する効果音（BGMなし）
let ctx = null, master = null;
const S = { on: true, vol: 0.5 };
try { Object.assign(S, JSON.parse(localStorage.getItem('ryukutsu.audio') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('ryukutsu.audio', JSON.stringify(S)); } catch {} };

function ac() {
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = S.vol; master.connect(ctx.destination); }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, t0, dur, type = 'sine', vol = 0.3, slideTo) {
  const c = ac(), o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise(t0, dur, vol = 0.2, f1 = 1000, f2, type = 'bandpass') {
  const c = ac(), n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1);
  const s = c.createBufferSource(); s.buffer = b;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f1, t0); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t0 + dur); f.Q.value = 0.8;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t0); s.stop(t0 + dur);
}
const N = n => 440 * Math.pow(2, (n - 69) / 12);
const go = f => { if (!S.on) return; try { f(ac().currentTime); } catch {} };

export const sfx = {
  click: () => go(t => tone(900, t, 0.05, 'triangle', 0.12)),
  card: () => go(t => noise(t, 0.12, 0.25, 3000, 1500)),
  buy: () => go(t => [72, 79, 84].forEach((n, i) => tone(N(n), t + i * 0.06, 0.18, 'triangle', 0.15))),
  coin: () => go(t => { tone(N(88), t, 0.08, 'square', 0.08); tone(N(93), t + 0.07, 0.22, 'square', 0.08); }),
  clank: () => go(t => { tone(1800, t, 0.25, 'square', 0.05, 1200); tone(2400, t + 0.03, 0.3, 'square', 0.04, 1700); noise(t, 0.15, 0.2, 4000); }),
  step: () => go(t => noise(t, 0.08, 0.3, 300)),
  slash: () => go(t => { noise(t, 0.18, 0.45, 6000, 800, 'highpass'); tone(300, t + 0.05, 0.2, 'sawtooth', 0.08, 80); }),
  hurt: () => go(t => tone(220, t, 0.35, 'sawtooth', 0.12, 70)),
  roar: () => go(t => { noise(t, 1.4, 0.5, 200, 70, 'lowpass'); tone(90, t, 1.3, 'sawtooth', 0.18, 45); tone(135, t + 0.1, 1.1, 'sawtooth', 0.1, 60); }),
  fire: () => go(t => noise(t, 1.4, 0.4, 900, 300)),
  hit: () => go(t => { noise(t, 0.25, 0.35, 500, 150); tone(160, t, 0.25, 'square', 0.1, 60); }),
  thud: () => go(t => tone(110, t, 0.15, 'sine', 0.25, 60)),
  treasure: () => go(t => [72, 76, 79, 84, 88].forEach((n, i) => tone(N(n), t + i * 0.08, 0.35, 'triangle', 0.14))),
  secret: () => go(t => [79, 84].forEach((n, i) => tone(N(n), t + i * 0.08, 0.25, 'sine', 0.18))),
  turn: () => go(t => { tone(N(67), t, 0.15, 'triangle', 0.15); tone(N(74), t + 0.1, 0.25, 'triangle', 0.15); }),
  escape: () => go(t => [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(N(n), t + i * 0.09, 0.4, 'square', 0.08))),
  ko: () => go(t => [67, 63, 60, 55].forEach((n, i) => tone(N(n), t + i * 0.16, 0.35, 'sawtooth', 0.08))),
  bad: () => go(t => tone(200, t, 0.15, 'square', 0.08)),
  rage: () => go(t => { tone(80, t, 0.6, 'sawtooth', 0.15, 160); noise(t, 0.6, 0.2, 300, 1200); }),
};
export const audio = {
  get on() { return S.on; },
  toggle() { S.on = !S.on; save(); return S.on; },
  unlock() { try { ac(); } catch {} },
};
