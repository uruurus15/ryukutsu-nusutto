// 演出: 竜の炎（canvas パーティクル）、斬撃、ポップアップ、バナー、カードの移動
// 画面が裏に回っている（別のタブを見ている）ときは待たない。裏のタブはタイマーが大きく遅らされ、自分の番の知らせまで遅れるため
const wait = ms => typeof document !== 'undefined' && document.hidden ? Promise.resolve() : new Promise(r => setTimeout(r, ms));
export { wait };
let layer, cv, ctx, parts = [], running = false;
export let speed = 1;
export function setSpeed(v) { speed = v; }
const W = ms => wait(ms / speed);

export function initFx() {
  layer = document.getElementById('fx');
  cv = document.getElementById('fxcanvas');
  ctx = cv.getContext('2d');
  const rs = () => { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; };
  addEventListener('resize', rs); rs();
}
function loop() {
  if (!parts.length) { running = false; ctx.clearRect(0, 0, cv.width, cv.height); return; }
  running = true;
  const d = devicePixelRatio;
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.globalCompositeOperation = 'lighter';
  for (const p of parts) {
    p.x += p.vx; p.y += p.vy; p.vx *= p.drag; p.vy = p.vy * p.drag + p.g; p.life--;
    const t = p.life / p.max;
    const r = p.r * (p.grow ? (1.6 - t) : t + 0.2);
    const g = ctx.createRadialGradient(p.x * d, p.y * d, 0, p.x * d, p.y * d, r * d);
    const [h, s, l] = p.hsl;
    g.addColorStop(0, `hsla(${h + (1 - t) * p.shift},${s}%,${Math.min(95, l + 25)}%,${t * p.a})`);
    g.addColorStop(1, `hsla(${h + (1 - t) * p.shift},${s}%,${l}%,0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x * d, p.y * d, r * d, 0, 7); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  parts = parts.filter(p => p.life > 0);
  setTimeout(loop, 16);
}
function emit(p) { parts.push({ drag: 0.98, g: 0, grow: false, shift: -40, a: 1, ...p, max: p.life }); if (!running) setTimeout(loop, 16); }

// 炎の吐息（x0,y0 から角度 ang 方向へ）
export function fireBreath(x0, y0, ang, ms = 1100, spread = 0.28, power = 1) {
  const end = performance.now() + ms / speed;
  const tick = () => {
    for (let k = 0; k < 9 * power; k++) {
      const a = ang + (Math.random() - 0.5) * spread, v = (9 + Math.random() * 9) * power;
      emit({ x: x0, y: y0, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 14 + Math.random() * 26, life: 38 + Math.random() * 18, hsl: [40, 100, 55], shift: -45, grow: true, drag: 0.965, g: -0.05 });
    }
    if (performance.now() < end) setTimeout(tick, 16);
  };
  tick();
}
export function flameBurst(x, y, n = 40, hue = 30) {
  for (let k = 0; k < n; k++) {
    const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 5;
    emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, r: 8 + Math.random() * 16, life: 30 + Math.random() * 25, hsl: [hue, 100, 55], grow: true, g: -0.08 });
  }
}
export function sparkle(x, y, n = 30, hue = 48) {
  for (let k = 0; k < n; k++) {
    const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 6;
    emit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 3 + Math.random() * 6, life: 30 + Math.random() * 30, hsl: [hue, 100, 60], shift: 0, drag: 0.94, g: 0.08 });
  }
}

function el(html, cls, x, y) {
  const d = document.createElement('div');
  d.className = cls; d.innerHTML = html;
  if (x != null) { d.style.left = x + 'px'; d.style.top = y + 'px'; }
  layer.appendChild(d);
  return d;
}
export function popText(x, y, text, cls = '') {
  const d = el(text, 'pop ' + cls, x, y);
  setTimeout(() => d.remove(), 1400 / speed);
}
export async function banner(text, cls = '', ms = 1300) {
  const d = el(`<div class="bn-in">${text}</div>`, 'banner ' + cls);
  await W(ms); d.classList.add('out'); await W(300); d.remove();
}
// 自分の番になったとき、画面のふちを金色に光らせる
export function turnFlash() { const d = el('', 'turnflash'); setTimeout(() => d.remove(), 1700); }
export function slash(x, y, big = false) {
  const d = el('<i></i><i></i><i></i>', 'slash' + (big ? ' big' : ''), x, y);
  sparkle(x, y, 18, 200);
  setTimeout(() => d.remove(), 700);
}
export function shake(ms = 500) {
  const a = document.getElementById('app');
  a.classList.remove('shake'); void a.offsetWidth; a.classList.add('shake');
  setTimeout(() => a.classList.remove('shake'), ms);
}
export function flyCard(html, from, to, ms = 600) {
  const d = el(html, 'flycard', from.x, from.y);
  d.style.transition = `transform ${ms / speed}ms cubic-bezier(.5,0,.3,1), opacity ${ms / speed}ms`;
  setTimeout(() => { d.style.transform = `translate(${to.x - from.x}px,${to.y - from.y}px) scale(.35) rotate(8deg)`; d.style.opacity = '0.3'; }, 30);
  setTimeout(() => d.remove(), ms / speed + 50);
}
export function cube(from, to, color, ms = 500) {
  const d = el('', 'cube', from.x, from.y); d.style.background = color;
  d.style.transition = `transform ${ms / speed}ms cubic-bezier(.4,-0.3,.5,1.2)`;
  setTimeout(() => { d.style.transform = `translate(${to.x - from.x}px,${to.y - from.y}px) rotate(200deg)`; }, 30);
  setTimeout(() => d.remove(), ms / speed + 80);
}

// 運命のルーレット: 6つの枠を光が回って、k 番目で止まる
export async function roulette(labels, k, title = '運命のルーレット') {
  const ov = el(`<div class="rl-in"><div class="rl-t">${title}</div><div class="rl-row">${labels.map(l => `<div class="rl-c">${l}</div>`).join('')}</div></div>`, 'roulette');
  const cs = [...ov.querySelectorAll('.rl-c')], n = cs.length, steps = n * 3 + k;
  for (let i = 0; i <= steps; i++) {
    cs.forEach((c, j) => c.classList.toggle('on', j === i % n));
    await W(40 + Math.pow(i / steps, 3) * 260);
  }
  cs[k].classList.add('hit');
  await W(900); ov.classList.add('out'); await W(300); ov.remove();
}
// しゃべる札の吹き出し
export function speech(x, y, text, ms = 2600) {
  const d = el(`<div class="sp-in">${text}</div>`, 'speech', x, y);
  setTimeout(() => d.remove(), ms / speed);
}

// 竜の襲撃の大演出
export async function dragonShow({ draws, n, colors, names, onHit, sfx }) {
  const ov = el(`<div class="dvig"></div><img class="dragonimg" src="assets/img/dragon.webp"><div class="dtitle">竜の襲撃！<small>袋から ${n} 個</small></div><div class="dbag"><div class="bagimg">袋</div><div class="drow"></div></div>`, 'dragonov');
  sfx?.roar();
  await W(760);
  // 口の位置から炎
  const im = ov.querySelector('.dragonimg').getBoundingClientRect();
  const mx = im.left + im.width * 0.24, my = im.top + im.height * 0.44;
  fireBreath(mx, my, Math.PI * 0.82, 1300, 0.35, 1.3);
  sfx?.fire();
  shake(900);
  await W(900);
  const row = ov.querySelector('.drow');
  if (!draws.length) row.innerHTML = '<span class="dnone">袋は空っぽだ…</span>';
  for (const d of draws) {
    const c = document.createElement('div');
    c.className = 'dcube ' + (d === -1 ? 'black' : 'hit');
    c.style.background = d === -1 ? '#111' : d === -2 ? '#e8f1ff' : colors[d];
    c.innerHTML = d === -1 ? '<span>空振り</span>' : d === -2 ? '<span style="color:#1b2233">👻全員</span>' : `<span>${names[d]}</span>`;
    row.appendChild(c);
    if (d === -2) { const r = c.getBoundingClientRect(); flameBurst(r.left + r.width / 2, r.top + r.height / 2, 28); sfx?.hit(); names.forEach((_, j) => onHit?.(j)); }
    else if (d >= 0) { const r = c.getBoundingClientRect(); flameBurst(r.left + r.width / 2, r.top + r.height / 2, 28); sfx?.hit(); onHit?.(d); }
    else sfx?.thud();
    await W(380);
  }
  await W(900);
  ov.classList.add('out'); await W(400); ov.remove();
}
