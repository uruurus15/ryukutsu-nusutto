// WebAudio の効果音（BGMなし）
// 2026.12.16n で作り直し: 電子音（矩形波・のこぎり波・音程が滑る「ピュン」という音）をやめ、
//   紙がすべる音・金物がぶつかる音・足音・硬貨・剣・鐘などを、
//   「雑音を濾した音」と「だんだん消える正弦波の重ね（金物・木・鐘が響く仕組みの模型）」「はじいた弦の模型（Karplus-Strong）」で
//   前もって波形に計算しておく。同じ音も数種類つくって鳴らすたびに選ぶ（毎回まったく同じ音にならないように）。
//   竜の咆哮と炎（roar / fire）は 2026.12.16 まで元の作り（発振器でその場で鳴らす）だった。2026.12.17 に竜の襲撃の音
//   （咆哮・炎・直撃 hit）を作り直し、ほかと同じく前もって波形を計算する。前の音は聞き比べ用に _old・hit_old として残す。
// 同じ音が一度にいくつも来たとき（全部出す・金貨がいくつも）は少しずつずらして鳴らし、遅れすぎる分は捨てる。
// 手番の知らせの鐘（bell）は効果音のオン・オフとは別に S.turn で切り替える（効果音を切っていても鳴らせる）。
// 画面が裏に回っている（別のタブを見ている）ときは効果音を鳴らさず、手番の知らせの鐘だけ鳴らす。
let ctx = null, master = null, SR = 48000;
const S = { on: true, vol: 0.5, turn: true };
try { Object.assign(S, JSON.parse(localStorage.getItem('ryukutsu.audio') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('ryukutsu.audio', JSON.stringify(S)); } catch {} };

function ac() {
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); SR = ctx.sampleRate; master = ctx.createGain(); master.gain.value = S.vol; master.connect(ctx.destination); }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// ---------------- 前の竜の咆哮・炎（2026.12.16 まで。いまは試聴ページの聞き比べだけ） ----------------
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
const hidden = () => typeof document !== 'undefined' && document.hidden;
const go = f => { if (!S.on || hidden()) return; try { f(ac().currentTime); } catch {} };

// ---------------- 波形を計算する部品 ----------------
const TAU = Math.PI * 2, R = (a, b) => a + Math.random() * (b - a);
const mk = d => new Float32Array(Math.max(1, Math.ceil(d * SR)));
function mix(dst, src, at = 0, g = 1) {
  const o = Math.round(at * SR);
  for (let i = 0; i < src.length; i++) { const j = o + i; if (j >= 0 && j < dst.length) dst[j] += src[i] * g; }
  return dst;
}
function white(d) { const x = mk(d); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1; return x; }
// 二次のフィルタ（lp 低い音だけ / hp 高い音だけ / bp 帯域）。周波数は数か、秒→Hz の関数
function filt(x, type, f, q = 0.707) {
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const F = typeof f === 'function' ? f : () => f;
  for (let i = 0; i < x.length; i++) {
    if ((i & 31) === 0) {
      const w = TAU * Math.min(Math.max(F(i / SR), 20), SR * 0.45) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
      if (type === 'lp') { b0 = (1 - c) / 2 / a0; b1 = (1 - c) / a0; b2 = b0; }
      else if (type === 'hp') { b0 = (1 + c) / 2 / a0; b1 = -(1 + c) / a0; b2 = b0; }
      else { b0 = al / a0; b1 = 0; b2 = -al / a0; }
      a1 = -2 * c / a0; a2 = (1 - al) / a0;
    }
    const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y;
  }
  return x;
}
// 終わりの部分（長さの frac、3ms以上）をなめらかに絞る。響きの途中で切れて「ぷつっ」と鳴らないように
function taper(x, frac = 0.2) { const n = Math.min(x.length, Math.max(Math.round(0.003 * SR), Math.round(x.length * frac))); for (let i = 0; i < n; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / n); return x; }
// 立ち上がり a 秒、そのあと時定数 d 秒で消える
function env(x, a, d) { for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] *= t < a ? t / a : Math.exp(-(t - a) / d); } return x; }
// 雑音の一打ち
const burst = (d, type, f, q, a, dec) => taper(env(filt(white(d), type, f, q), a, dec));
// 響き: 周波数の比・強さ・消える速さ（秒）を並べた、だんだん消える正弦波の重ね（金物・木・鐘）
function ring(d, f0, ratios, amps, decs, a = 0.0015) {
  const x = mk(d);
  ratios.forEach((r, k) => {
    const f = f0 * r; if (f >= SR * 0.45) return;
    const w = TAU * f / SR, ph = Math.random() * TAU, A = amps[k], D = decs[k];
    for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] += A * Math.sin(w * i + ph) * Math.exp(-t / D) * (t < a ? t / a : 1); }
  });
  return taper(x);
}
// どすっ: 低い胴の響き（打った瞬間だけ少し高く、すぐ落ち着く。太鼓と同じ仕組み）
function thump(d, f0, dec, drop = 1.6) {
  const x = mk(d); let ph = 0;
  for (let i = 0; i < x.length; i++) { const t = i / SR; ph += TAU * f0 * (1 + (drop - 1) * Math.exp(-t / 0.012)) / SR; x[i] = Math.sin(ph) * Math.exp(-t / dec) * (t < 0.002 ? t / 0.002 : 1); }
  return taper(x);
}
// 空気を切る・紙がすべる音: 帯域の中心が f1→f2→f3 と動く雑音を、山なりの大きさで
function swish(d, f1, f2, f3, q = 0.9) {
  const h = d / 2, x = filt(white(d), 'bp', t => t < h ? f1 * (f2 / f1) ** (t / h) : f2 * (f3 / f2) ** ((t - h) / h), q);
  for (let i = 0; i < x.length; i++) x[i] *= Math.sin(Math.PI * i / x.length) ** 2;
  return x;
}
// はじいた弦（Karplus-Strong）
function pluck(d, f, damp = 0.996, soft = 0.45) {
  const x = mk(d), N = Math.max(2, Math.round(SR / f)), b = new Float32Array(N);
  let l = 0; for (let i = 0; i < N; i++) { l += soft * ((Math.random() * 2 - 1) - l); b[i] = l; }
  for (let i = 0, p = 0; i < x.length; i++) { const q = p + 1 === N ? 0 : p + 1; x[i] = b[p]; b[p] = damp * 0.5 * (b[p] + b[q]); p = q; }
  return taper(x, 0.3);
}
// 砂利・小石のぱちぱち
function grit(x, at, span, n, f = 3500, g = 0.25) { for (let k = 0; k < n; k++) mix(x, burst(0.006, 'hp', f, 0.7, 0, 0.0012), at + Math.random() * span, g * R(0.4, 1)); return x; }
// いちばん大きいところを peak にそろえ、終わりを少しだけ絞る（ぷつっと切れないように）
function norm(x, peak) {
  let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  const k = m ? peak / m : 0, fade = Math.min(x.length, Math.round(0.006 * SR));
  for (let i = 0; i < x.length; i++) x[i] *= k * (i >= x.length - fade ? (x.length - i) / fade : 1);
  return x;
}

// 音色
const glock = (d, f) => ring(d, f, [1, 2.76, 5.4, 8.93], [1, 0.32, 0.1, 0.04], [0.9, 0.22, 0.07, 0.035]); // 鉄琴（棒の響きの比）
const vibe = (d, f) => ring(d, f, [1, 3.99, 9.9], [1, 0.22, 0.05], [1.3, 0.25, 0.06], 0.003); // やわらかい鐘（鍵盤打楽器）
// 前の硬貨1枚（2026.12.17 まで。試聴ページの聞き比べ用）
const coin1Old = () => mix(ring(0.45, R(2500, 3500), [1, 1.58, 2.33, 2.98, 3.91], [1, 0.7, 0.55, 0.35, 0.22], [0.28, 0.18, 0.13, 0.09, 0.06]), burst(0.01, 'hp', 5000, 0.7, 0, 0.0015), 0, 0.6); // 硬貨1枚（円板の響きの比）
const metal = (f0, d = 0.5) => ring(d, f0, [1, 1.47, 2.09, 2.56, 3.39, 4.21, 5.43, 6.8], [1, 0.8, 0.7, 0.55, 0.45, 0.35, 0.25, 0.18], [0.3, 0.24, 0.19, 0.15, 0.11, 0.09, 0.07, 0.05]); // 鍋・鎧などの金物
const wood = (f0, d = 0.12, k = 1) => ring(d, f0, [1, 2.61, 4.3, 6.1], [1, 0.45, 0.25, 0.12], [0.035 * k, 0.02 * k, 0.012 * k, 0.008 * k]); // 木を打つ音

const MAKE = {
  // 小さな木の音（いまは未使用）
  click: () => norm(wood(R(900, 1100), 0.06, 0.5), 0.2),
  // 札を出す: 紙がすべる「さっ」＋置く「とん」
  card: () => { const x = mk(0.2); mix(x, swish(R(0.07, 0.1), R(1800, 2400), R(4200, 5200), R(2600, 3300), 0.8)); mix(x, burst(0.04, 'lp', R(1500, 2100), 0.7, 0.001, 0.007), R(0.065, 0.085), 0.45); return norm(x, 0.3); },
  // 札を手に入れる: 長めにすべらせて、山に重ねる
  buy: () => { const x = mk(0.32), t = R(0.15, 0.17); mix(x, swish(R(0.14, 0.18), R(1200, 1600), R(3800, 4600), R(1800, 2400), 0.7)); mix(x, burst(0.05, 'lp', 900, 0.7, 0.001, 0.012), t, 0.6); mix(x, wood(R(190, 230), 0.1), t, 0.35); return norm(x, 0.34); },
  // 金貨: n 枚がちゃりんと重なる
  // 金貨（2026.12.17 ユーザーが選んだ「候補B1」）: ゲームのコイン取得風「チャリーン」。硬貨の響き（倍音が整数倍でない）で
  //   2つの音を上がりに鳴らす（B5→E6）。枚数に関係なく1回（市場・採掘の音の中の金貨も同じ）
  coin: () => { const x = mk(0.61); const note = f => mix(ring(0.45, f, [1, 2.09, 3.36], [1, 0.25, 0.08], [0.22, 0.08, 0.04], 0.0006), burst(0.006, 'hp', 3500, 0.7, 0, 0.0009), 0, 0.3); mix(x, note(987.8)); mix(x, note(1318.5), 0.075); return norm(filt(x, 'lp', 6000, 0.7), 0.28); },
  coin_old: n => { const x = mk(0.5 + n * 0.1); let t = 0; for (let k = 0; k < n; k++) { mix(x, coin1Old(), t, k ? R(0.45, 0.75) : 1); t += R(0.045, 0.095); } return norm(filt(x, 'lp', 9000), 0.3); },
  // 物音: 金物がぶつかって転がる「がしゃん」（物音が多いほど長い）。最後にふたがかたかた揺れる
  // 物音（2026.12.17）: 金物がぶつかる音は前と同じ並びで、「ちゃりっ」と刺さる高い成分を弱め（帯域を下げ・小さく）、
  //   最後のじゃらじゃらを短く、底の「どす」を少し太く。全体を 5000Hz より上で丸める
  clank: n => {
    const x = mk(0.7); let t = 0, g = 1;
    for (let k = 0, hits = 2 + Math.min(n, 3); k < hits; k++) { mix(x, metal(R(280, 620), 0.38), t, g); mix(x, burst(0.025, 'bp', R(1600, 2600), 0.7, 0.0005, 0.008), t, 0.28 * g); t += R(0.05, 0.12); g *= R(0.6, 0.78); }
    for (let k = 0; k < 3; k++) { mix(x, metal(R(450, 750), 0.1), t, g * 0.4); t += 0.03 - k * 0.004; g *= 0.55; }
    mix(x, thump(0.14, R(75, 100), 0.04), 0, 0.75);
    return norm(filt(x, 'lp', 5000, 0.7), 0.4);
  },
  // 前の物音（2026.12.17 まで）
  clank_old: n => {
    const x = mk(0.85); let t = 0, g = 1;
    for (let k = 0, hits = 2 + Math.min(n, 3); k < hits; k++) { mix(x, metal(R(320, 720), 0.45), t, g); mix(x, burst(0.03, 'bp', R(2500, 4500), 0.7, 0.0005, 0.01), t, 0.5 * g); t += R(0.05, 0.13); g *= R(0.6, 0.8); }
    for (let k = 0; k < 4; k++) { mix(x, metal(R(500, 900), 0.15), t, g * 0.5); t += 0.03 - k * 0.004; g *= 0.6; }
    mix(x, thump(0.12, R(80, 110), 0.03), 0, 0.5);
    return norm(filt(x, 'lp', 7500), 0.42);
  },
  // 足音: 石の床を2歩（低い響き＋こすれ＋砂利）
  step: () => { const x = mk(0.32); [0, R(0.16, 0.2)].forEach((t, k) => { const g = k ? 0.8 : 1; mix(x, thump(0.08, R(70, 95), 0.022, 1.3), t, 0.7 * g); mix(x, burst(0.06, 'bp', R(1800, 3000), 0.9, 0.002, 0.018), t, 0.3 * g); grit(x, t, 0.04, 6, 3500, 0.2 * g); }); return norm(x, 0.26); },
  // 戦う: 剣を振る風の音 → 斬る「ざくっ」＋手応え
  slash: () => { const x = mk(0.45), t = 0.13; mix(x, swish(0.16, R(450, 600), R(2300, 2900), R(1000, 1400), 1.1)); mix(x, burst(0.08, 'bp', R(1800, 2600), 0.8, 0.001, 0.022), t, 0.8); mix(x, thump(0.15, R(75, 95), 0.05), t, 0.9); mix(x, ring(0.3, R(2800, 3400), [1, 2.32, 3.7], [1, 0.5, 0.3], [0.12, 0.08, 0.05]), t, 0.12); return norm(x, 0.5); },
  // 傷を負う: 鈍い「どすっ」
  hurt: () => { const x = mk(0.3); mix(x, thump(0.28, R(58, 70), 0.07, 1.8)); mix(x, burst(0.15, 'lp', 600, 0.7, 0.002, 0.045), 0, 0.6); mix(x, burst(0.05, 'bp', 1200, 1, 0.001, 0.012), 0, 0.3); return norm(x, 0.48); },
  // 竜の襲撃で玉が当たる（直撃・2026.12.17）: 「ばしっ」と当たって「どん」と響き、炎が「ぼっ」と噴く。少しつぶして重さを出す
  hit: () => {
    const x = mk(0.6);
    mix(x, burst(0.02, 'hp', R(2000, 2600), 0.7, 0, 0.004), 0, 0.6);
    mix(x, thump(0.45, R(50, 60), 0.14, 2.3), 0, 1.2);
    mix(x, burst(0.14, 'bp', R(650, 900), 1.2, 0.001, 0.035), 0.003, 0.55);
    mix(x, taper(env(filt(white(0.5), 'lp', t => 350 + 4500 * Math.exp(-t / 0.07), 0.8), 0.004, 0.11)), 0.012, 0.8);
    norm(x, 0.9); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 1.6);
    return norm(x, 0.5); // 玉ごとに続けて鳴るので、つぶして濃くなった分だけ少し小さく
  },
  // 前の直撃（2026.12.16 まで）
  hit_old: () => { const x = mk(0.7); mix(x, taper(env(filt(white(0.7), 'lp', t => 300 + 3000 * Math.exp(-t / 0.12), 0.8), 0.006, 0.18))); mix(x, thump(0.35, 55, 0.1, 1.6), 0, 0.8); return norm(x, 0.55); },
  // 竜の襲撃の空振り（2026.12.17）: 小さく丸い「ぽふっ」。高い成分（かちっ・ことっ）を入れず、玉がいくつ続いても耳に障らないように
  thud: () => { const x = mk(0.24), f = R(380, 480); mix(x, taper(env(filt(white(0.24), 'bp', t => f * (1 - 0.35 * Math.min(1, t / 0.12)), 0.9), 0.014, 0.055)), 0, 1); mix(x, thump(0.16, R(100, 125), 0.035, 1.1), 0.004, 0.35); return norm(filt(x, 'lp', 1400, 0.7), 0.2); },
  // 前の空振り（2026.12.17 まで）: 木の机に玉が落ちる「ことっ」
  thud_old: () => { const x = mk(0.14); mix(x, wood(R(480, 560), 0.14)); mix(x, burst(0.01, 'bp', 3000, 1, 0, 0.002), 0, 0.35); return norm(x, 0.42); },
  // できない操作: 低い木の音を2回「こつこつ」
  bad: () => { const x = mk(0.24); [0, 0.11].forEach(t => mix(x, wood(R(300, 330), 0.1, 0.9), t)); return norm(x, 0.3); },
  // 仕掛けを使う: からくりの「かちっ・がちゃん」
  device: () => { const x = mk(0.3), t = R(0.085, 0.1); mix(x, ring(0.05, R(2600, 3200), [1, 1.9, 3.1], [1, 0.6, 0.3], [0.012, 0.008, 0.006])); mix(x, burst(0.01, 'hp', 4000, 0.7, 0, 0.002), 0, 0.4); mix(x, ring(0.18, R(1200, 1500), [1, 1.7, 2.6, 3.9], [1, 0.7, 0.5, 0.3], [0.06, 0.045, 0.03, 0.02]), t, 0.8); mix(x, thump(0.08, 120, 0.02), t, 0.3); return norm(x, 0.36); },
  // 市場で買う: 金貨を払って品物を受け取る
  market: () => { const x = mk(0.7), t = R(0.2, 0.24); mix(x, MAKE.coin(2)); mix(x, wood(R(200, 240), 0.12), t, 0.5); mix(x, burst(0.05, 'lp', 800, 0.7, 0.001, 0.015), t, 0.4); return norm(x, 0.34); },
  // 秘宝: 鉄琴の分散和音＋下の鐘＋きらきら
  treasure: () => { const x = mk(1.9); [1046.5, 1318.5, 1568, 2093].forEach((f, k) => mix(x, glock(1.4, f), k * 0.09, [1, 0.9, 0.85, 0.9][k])); mix(x, ring(1.6, 523.25, [1, 2, 3, 4.2], [1, 0.35, 0.15, 0.06], [1.0, 0.6, 0.35, 0.2], 0.01), 0.27, 0.45); for (let k = 0; k < 10; k++) mix(x, ring(0.2, R(3000, 6000), [1], [1], [0.06]), R(0.3, 1.0), R(0.03, 0.08)); return norm(x, 0.45); },
  // 秘密・ちょっとした良いこと: 鉄琴を2つ
  secret: () => { const x = mk(1.1); mix(x, glock(0.9, 1568)); mix(x, glock(1.0, 2093), 0.1, 0.9); return norm(x, 0.3); },
  // 自分の番: やわらかい鐘の「ぴん・ぽーん」
  bell: () => { const x = mk(2.2); mix(x, vibe(1.6, 987.77)); mix(x, vibe(1.9, 783.99), 0.32); return norm(x, 0.55); },
  // 地上へ脱出: 竪琴をかき鳴らす（上がっていく）＋鉄琴
  escape: () => { const x = mk(2.2); [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5, 1568].forEach((f, k) => mix(x, pluck(1.4, f, 0.997), k * 0.045, 0.7)); mix(x, glock(1.4, 2093), 0.45, 0.35); mix(x, glock(1.4, 1568), 0.45, 0.3); return norm(x, 0.45); },
  // 力尽きる: 低い鐘の「ごーん」
  ko: () => { const x = mk(2.6); mix(x, ring(2.6, 233.08, [0.5, 1, 1.2, 1.5, 2, 2.5, 2.67, 4], [0.5, 0.6, 0.45, 0.25, 1, 0.3, 0.2, 0.15], [2.2, 1.6, 1.2, 0.9, 1.1, 0.5, 0.45, 0.3], 0.002)); mix(x, burst(0.03, 'bp', 2000, 0.8, 0, 0.008), 0, 0.3); return norm(x, 0.45); },
  // 竜の怒りが上がる: 遠くでうなる低い声（ごろごろ震える）
  rage: () => { const d = 1.1, x = filt(white(d), 'lp', 260, 0.7); for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = (x[i] * (0.55 + 0.45 * Math.sin(TAU * 27 * t + 0.6 * Math.sin(TAU * 3 * t))) + 0.25 * Math.sin(TAU * 48 * t)) * Math.sin(Math.PI * t / d) ** 1.5; } return norm(x, 0.45); },
  // 霊の玉: すきま風の「ひゅうう」
  ghost: () => { const d = 1.4, x = filt(white(d), 'bp', t => 800 + 250 * Math.sin(TAU * 0.9 * t) + 150 * Math.sin(TAU * 2.3 * t), 5); mix(x, filt(white(d), 'bp', t => 1250 + 300 * Math.sin(TAU * 1.3 * t), 6), 0, 0.6); for (let i = 0; i < x.length; i++) x[i] *= Math.sin(Math.PI * i / x.length) ** 2; return norm(x, 0.3); },
  // 通路が崩れる: 地鳴り＋岩が落ちる＋小石
  rocks: () => { const x = mk(1.6); let t = 0; mix(x, taper(env(filt(white(1.6), 'lp', 140, 0.7), 0.05, 0.45))); for (let k = 0; k < 8; k++) { mix(x, ring(0.15, R(180, 420), [1, 2.3, 3.9, 5.1], [1, 0.6, 0.4, 0.2], [0.05, 0.035, 0.02, 0.012]), t, R(0.4, 1)); mix(x, burst(0.02, 'bp', R(1500, 3000), 0.8, 0, 0.005), t, 0.4); t += R(0.04, 0.12); } grit(x, 0.2, 1.0, 16, 3000, 0.25); return norm(x, 0.55); },
  // 掘る: つるはしで岩を2回「かーん」
  dig: () => { const x = mk(0.7); [0, R(0.22, 0.26)].forEach(t => { mix(x, ring(0.25, R(1700, 2300), [1, 2.41, 3.83, 5.2], [1, 0.6, 0.35, 0.2], [0.09, 0.06, 0.04, 0.025]), t, 0.6); mix(x, burst(0.05, 'bp', 2500, 0.8, 0.0005, 0.02), t, 0.7); mix(x, thump(0.1, R(90, 120), 0.03), t, 0.4); grit(x, t + 0.01, 0.12, 6, 3000, 0.2); }); return norm(x, 0.42); },
  // 鉱脈を掘って金貨: つるはし＋金貨
  mine: () => { const x = mk(1.1); mix(x, MAKE.dig()); mix(x, MAKE.coin(3), 0.35, 0.8); return norm(x, 0.42); },
  // 竜の咆哮（2026.12.17 二度目）: 声帯が1回ずつ開いて閉じる「打ち」を並べた声（間隔のゆらぎ・強さのゆらぎ、ひとつおきに弱い打ちで
  //   しゃがれ）に、息の雑音をのせ、口と喉の響き（大きな生き物の低い母音。口が開いて閉じる）に通す。のこぎり波とつぶしは使わない（戦闘機のようになるため）
  roar: () => {
    const d = R(1.8, 2.0), n = Math.ceil(d * SR), flow = mk(d), top = R(92, 108), low = R(46, 56);
    const f0 = t => (t < 0.4 ? 58 + (top - 58) * Math.sin(Math.PI / 2 * t / 0.4) : top * (low / top) ** ((t - 0.4) / (d - 0.4))) * (1 + 0.035 * Math.sin(TAU * 5.3 * t + 1.5 * Math.sin(TAU * 1.7 * t)));
    for (let t = 0, k = 0; t < d; k++) {
      const T = (1 / f0(t)) * (1 + (Math.random() * 2 - 1) * 0.08), A = (k % 2 ? R(0.45, 0.8) : 1) * R(0.8, 1.15);
      const i0 = Math.round(t * SR), L = Math.round(T * SR), Lo = Math.round(L * R(0.6, 0.7));
      for (let j = 0; j < Lo && i0 + j < n; j++) flow[i0 + j] += A * Math.sin(Math.PI * j / Lo) * (j / Lo); // ゆっくり開いて急に閉じる
      t += T;
    }
    const src = mk(d), breath = white(d);
    for (let i = 1; i < n; i++) { src[i] = (flow[i] - flow[i - 1]) * 40; breath[i] *= 0.25 + 0.75 * Math.min(1, flow[i]); } // 声＝流れの変わり目、息は声帯が開いているときに強い
    filt(breath, 'hp', 300, 0.7);
    const open = t => Math.sin(Math.PI * Math.min(1, t / (d * 0.75))), x = mk(d);
    // 響き [中心の高さ, 鋭さ, 声の強さ, 息の強さ]
    [[t => 190 + 250 * open(t), 4, 1, 0.5], [t => 540 + 260 * open(t), 5, 0.75, 0.45], [t => 1400 + 250 * open(t), 7, 0.35, 0.3], [() => 2350, 8, 0.12, 0.15]].forEach(([f, q, gv, gb]) => {
      mix(x, filt(src.slice(), 'bp', f, q), 0, gv); mix(x, filt(breath.slice(), 'bp', f, q * 0.6), 0, gb * 0.4);
    });
    mix(x, filt(src.slice(), 'lp', 170, 0.9), 0, 0.5); // 胸の低い響き
    for (let i = 0; i < n; i++) { const t = i / SR; x[i] *= (t < 0.3 ? (t / 0.3) ** 1.5 : 1) * (t > d - 0.7 ? Math.max(0, (d - t) / 0.7) ** 1.3 : 1); }
    return norm(taper(x, 0.1), 0.62);
  },
  // 炎を吐く（2026.12.17）: 「ごぉっ」と噴き出す雑音（明るさが一気に上がってからだんだん暗く）と低いうなり、
  //   炎のゆらぎ（12Hz 前後）、ぱちぱちはぜる音
  fire: () => {
    const d = 1.6, n = Math.ceil(d * SR), x = mk(d), fl = R(10, 14);
    mix(x, filt(white(d), 'lp', t => t < 0.12 ? 600 + 3000 * t / 0.12 : 3600 * 0.22 ** ((t - 0.12) / (d - 0.12)), 0.9), 0, 1);
    mix(x, filt(white(d), 'lp', 170, 0.8), 0, 1.8);
    for (let i = 0; i < n; i++) { const t = i / SR; x[i] *= (t < 0.05 ? t / 0.05 : t < 0.45 ? 1 : Math.exp(-(t - 0.45) / 0.38)) * (0.78 + 0.22 * Math.sin(TAU * fl * t + 3 * Math.sin(TAU * 3.1 * t))); }
    grit(x, 0.12, 1.1, 45, 2600, 0.22);
    return norm(taper(x, 0.15), 0.55);
  },
};
// 同じ音を続けて鳴らすときの間隔（秒）。これより詰まると、ずらして鳴らす
const GAP = { roar: 0.6, fire: 0.6, card: 0.07, buy: 0.12, coin: 0.1, clank: 0.2, step: 0.2, slash: 0.15, hurt: 0.12, secret: 0.2, device: 0.12, market: 0.15, thud: 0.05, hit: 0.05, bad: 0.25, dig: 0.3, mine: 0.3, rocks: 0.5, ghost: 0.5, rage: 0.4, treasure: 0.5, escape: 0.6, ko: 0.6, bell: 1.0 };
const cache = {}, last = {};
function buffer(key, make) {
  const list = cache[key] ||= [];
  if (list.length < 3) { const x = make(), b = ctx.createBuffer(1, x.length, SR); b.getChannelData(0).set(x); list.push(b); return b; }
  return list[Math.floor(Math.random() * list.length)];
}
function play(name, arg, force = false) {
  if (!force && (!S.on || hidden())) return;
  try {
    const c = ac(), key = arg == null ? name : name + arg;
    const b = buffer(key, () => MAKE[name](arg)); // 先に波形を用意してから時刻を決める（初回の計算で遅れないように）
    const now = c.currentTime, t = Math.max(now + 0.01, (last[key] || 0) + (GAP[name] || 0.08));
    if (t - now > 0.6) return; // 溜まりすぎた同じ音は捨てる
    last[key] = t;
    const src = c.createBufferSource(); src.buffer = b;
    src.connect(master); src.start(t);
  } catch {}
}
const clampN = n => Math.max(1, Math.min(4, Math.abs(Math.round(n || 1))));

export const sfx = {
  click: () => play('click'),
  card: () => play('card'),
  buy: () => play('buy'),
  coin: () => play('coin'), // 枚数に関係なく同じ1回（2026.12.17）
  clank: (n = 1) => play('clank', clampN(n)),
  step: () => play('step'),
  slash: () => play('slash'),
  hurt: () => play('hurt'),
  roar: () => play('roar'),
  fire: () => play('fire'),
  hit: () => play('hit'),
  thud: () => play('thud'),
  treasure: () => play('treasure'),
  secret: () => play('secret'),
  escape: () => play('escape'),
  ko: () => play('ko'),
  bad: () => play('bad'),
  rage: () => play('rage'),
  device: () => play('device'),
  market: () => play('market'),
  ghost: () => play('ghost'),
  rocks: () => play('rocks'),
  dig: () => play('dig'),
  mine: () => play('mine'),
};
// 前の竜の咆哮・炎（試聴ページの聞き比べ用。force なら効果音オフでも鳴らす）
const goF = f => { try { f(ac().currentTime); } catch {} };
export const _old = {
  roar: (force) => (force ? goF : go)(t => { noise(t, 1.4, 0.5, 200, 70, 'lowpass'); tone(90, t, 1.3, 'sawtooth', 0.18, 45); tone(135, t + 0.1, 1.1, 'sawtooth', 0.1, 60); }),
  fire: (force) => (force ? goF : go)(t => noise(t, 1.4, 0.4, 900, 300)),
};
export const audio = {
  get on() { return S.on; },
  get turn() { return S.turn; },
  toggle() { S.on = !S.on; save(); return S.on; },
  toggleTurn() { S.turn = !S.turn; save(); return S.turn; },
  // 自分の番の知らせの鐘（効果音のオン・オフ、画面が裏にあるかに関係なく、S.turn だけで決まる）
  bell() { if (S.turn) play('bell', null, true); },
  unlock() {
    try {
      ac();
      // 初めて鳴らすときに計算で引っかからないよう、少しずつ前もって作っておく
      const keys = Object.keys(GAP); let k = 0;
      const step = () => { if (k >= keys.length) return; const n = keys[k++]; try { buffer(n === 'clank' ? n + 1 : n, () => MAKE[n](1)); } catch {} setTimeout(step, 40); };
      if (!cache.bell) setTimeout(step, 300);
    } catch {}
  },
};
// 確かめる用: 波形をそのまま返す（node でも動く）
export function _synth(name, arg, sr = 48000) { SR = sr; return MAKE[name](arg); }
export const _names = Object.keys(MAKE);
