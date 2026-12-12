// 盤面（SVG）とカードの描画
import { defs, card, exits, canMove, moveCost, secretDef } from './engine.js';
import { cardText, opsText, TYPE_NAME, TAG_NAME, IC } from './text.js';

export const COLORS = ['#e8484f', '#3d8bff', '#2fbf71', '#f2b01e'];
export const COLOR_NAMES = ['赤', '青', '緑', '黄'];
export const img = n => `assets/img/${n}.webp`;
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export { esc };

// 効果文で使う ID → 名前（カード／'secret:ID'／'item:ID'）
export function nameOf(s) {
  return x => {
    if (x.startsWith('secret:')) return secretDef(s, x.slice(7))?.name || x.slice(7);
    if (x.startsWith('item:')) return defs(s).market.find(m => m.id === x.slice(5))?.name || x.slice(5);
    return card(s, x)?.name || x;
  };
}
export function cardArt(c) { return img('c_' + (c.art || c.id)); }

export function cardHTML(s, id, opts = {}) {
  const c = card(s, id);
  if (!c) return '';
  const cls = ['card', 't-' + c.type, ...(c.tags || []).map(t => 'tag-' + t), c.fire ? 'fire' : '', opts.cls || ''].join(' ');
  const corner = c.type === 'monster' ? `<div class="cost sw">${c.sw}</div>` : `<div class="cost">${c.cost}</div>`;
  const tags = [TYPE_NAME[c.type], ...(c.tags || []).map(t => TAG_NAME[t])].filter(Boolean).join('・');
  return `<div class="${cls}" ${opts.attrs || ''}>
    <div class="art" style="background-image:url(${cardArt(c)})"></div>
    ${corner}${c.fire ? '<div class="dmark" title="竜の紋章: 列に出ると竜が襲ってくる">🐉</div>' : ''}
    ${c.vp ? `<div class="vp">${c.vp}</div>` : ''}
    <div class="cbody"><div class="cname">${esc(c.name)}</div>${tags ? `<div class="ctag">${tags}</div>` : ''}<div class="ctext">${cardText(c, nameOf(s))}</div></div>
  </div>`;
}

// 場に出したカードなどの1行表示（絵・名前・効果）
export function cardLine(s, id) {
  const c = card(s, id);
  if (!c) return '';
  return `<div class="cline t-${c.type}"><div class="clart" style="background-image:url(${cardArt(c)})"></div><div class="cltx"><b>${esc(c.name)}</b> ${cardText(c, nameOf(s))}</div></div>`;
}

// ---------------- 盤面 ----------------
// 地下墓地の部屋の仕掛け（左上に印、呪いは右上）
export const FEAT = {
  altar: ['⚔', '剣の祭壇', 'この手番の剣が2あれば、払って「剣聖の勲章」5点／金貨3と回復1／物音−3と足+1 から1つ選べる（1人1回）'],
  shrine: ['🏮', '灯籠の祠', '入ると印を置き、金貨（自分が印を置いた祠の数）をもらう。1つの祠に1人1回'],
  chest: ['💎', '宝箱（錠前の部屋）', '解錠針を1本使って開けると大きな秘密を1つ。開けられるのは1回だけ'],
  library: ['📖', '書庫（錠前の部屋）', '解錠針を1本使って開けると「禁書の写本」を捨て札に。開けられるのは1回だけ'],
  cell: ['⛓', '牢（錠前の部屋）', '解錠針を1本使って開けると囚人を2人助け出す。開けられるのは1回だけ'],
  spring: ['💧', '癒しの泉', '入るたびに体力1回復（1手番1回）'],
  idol: ['🐸', '蛙の祭壇', '入ると「黄金の蛙」（5点）を1つもらう（1手番1回・全部で3つ）'],
  haunted: ['👻', '呪われた部屋', '初めて見えたとき、竜の袋に霊の玉が1つ入る。襲撃で霊の玉を引くと全員1ダメージ'],
};
function featHTML(r) {
  const k = r.shrine ? 'shrine' : r.vault || (r.spring ? 'spring' : r.idol ? 'idol' : r.altar ? 'altar' : null);
  let h = '';
  if (k) { const [e, n, d] = FEAT[k]; h += `<g class="feat f-${k}" transform="translate(-42,-40)"><title>${n}: ${d}</title><circle r="30"/><text y="12">${e}</text>${r.vault ? '<text class="flock" x="20" y="26">🔒</text>' : ''}</g>`; }
  if (r.haunted) { const [e, n, d] = FEAT.haunted; h += `<g class="feat f-haunted" transform="translate(42,-40)"><title>${n}: ${d}</title><circle r="27"/><text y="11">${e}</text></g>`; }
  if (r.portal) h += `<g class="feat f-portal" transform="translate(42,36)"><title>転移門: つながった部屋へ足1で行ける</title><circle r="25"/><text y="10">🌀</text></g>`;
  if (r.shrine) h += '<g class="smarks" transform="translate(-42,-2)"></g>';
  return h;
}
const SECRET_IMG = id => img('t_' + id);
// 通路の印（盤面のSVG座標で半径22くらい）
const TUN_ICON = {
  // 足跡: 足+（この通路は足が余分に要る）
  foot: '<circle class="bg" r="22"/><g fill="#fff"><ellipse cx="-1" cy="6" rx="7" ry="10"/><circle cx="-9" cy="-9" r="3"/><circle cx="-3" cy="-12" r="3.2"/><circle cx="4" cy="-11" r="3"/><circle cx="9" cy="-6" r="2.6"/></g>',
  // 牙: 怪物（剣で払うか、ダメージ）
  mon: '<circle class="bg" r="22"/><path fill="#fff" d="M-15,-9 Q0,-15 15,-9 L15,-5 L9,-5 L5,13 L1,-5 L-1,-5 L-5,13 L-9,-5 L-15,-5 Z"/>',
  // 錠前: 合鍵が要る
  lock: '<rect class="bg" x="-21" y="-21" width="42" height="42" rx="9"/><path fill="none" stroke="#fff" stroke-width="4" d="M-7,-2 V-8 A7,7 0 0 1 7,-8 V-2"/><rect fill="#fff" x="-11" y="-3" width="22" height="16" rx="3"/><circle fill="#445" cx="0" cy="5" r="2.6"/>',
};
export const TUN_SVG = TUN_ICON;
TUN_ICON.blade = '<rect class="bg" x="-21" y="-21" width="42" height="42" rx="21"/><g stroke="#fff" stroke-width="3.5" stroke-linecap="round"><path d="M-11,11 L10,-10"/><path d="M11,11 L-10,-10"/><path d="M-13,5 L-5,13"/><path d="M13,5 L5,13"/></g>';
const TUN_TIP = { foot: '足+: この通路は足が余分に1つ要る', mon: '牙（怪物）: 1つにつき剣1で払う。足りないと1ダメージ', lock: '錠: 合鍵を持っていないと通れない', blade: '剣の門: この手番の剣が3ないと通れない（剣は減らない）' };
export class Board {
  constructor(el, onRoom) {
    this.el = el; this.onRoom = onRoom; this.built = null;
  }
  build(s) {
    const M = defs(s).map;
    this.built = M.id;
    const R = new Map(M.rooms.map(r => [r.id, r]));
    const ex = M.exit;
    let t = '';
    // 深層の境目
    t += `<rect x="0" y="${M.depthY}" width="${M.w}" height="${M.h - M.depthY}" fill="url(#deepg)"/>`;
    t += `<line x1="0" y1="${M.depthY}" x2="${M.w}" y2="${M.depthY}" class="depthline"/>`;
    // 通路
    const tunnels = M.tunnels.map((tn, i) => ({ ...tn, i, A: R.get(tn.a), B: R.get(tn.b) }));
    tunnels.push({ a: M.start, b: 0, i: -1, A: R.get(M.start), B: { x: ex.x, y: ex.y } });
    const tpath = tn => { if (!tn.portal) return `M${tn.A.x},${tn.A.y} L${tn.B.x},${tn.B.y}`; const mx = (tn.A.x + tn.B.x) / 2, my = (tn.A.y + tn.B.y) / 2, dx = tn.B.x - tn.A.x, dy = tn.B.y - tn.A.y; return `M${tn.A.x},${tn.A.y} Q${mx - dy * 0.25},${my + dx * 0.25} ${tn.B.x},${tn.B.y}`; };
    for (const tn of tunnels) t += `<path d="${tpath(tn)}" class="tun-under ${tn.portal ? 'portal' : ''}" data-ta="${tn.a}" data-tb="${tn.b}"/>`;
    for (const tn of tunnels) t += `<path d="${tpath(tn)}" class="tun ${tn.lock ? 'lock' : ''} ${tn.portal ? 'portal' : ''}" data-tun="${tn.i}" data-ta="${tn.a}" data-tb="${tn.b}">${tn.portal ? '<title>転移門: 離れた部屋どうしを足1で行き来できる</title>' : ''}</path>`;
    let marks = '';
    for (const tn of tunnels) {
      const mx = (tn.A.x + tn.B.x) / 2, my = (tn.A.y + tn.B.y) / 2;
      const ang = Math.atan2(tn.B.y - tn.A.y, tn.B.x - tn.A.x);
      // 同じ種類はまとめて1つの印＋数（×2）にする
      const icons = [];
      if (tn.foot) icons.push(['foot', tn.foot]);
      if (tn.mon) icons.push(['mon', tn.mon]);
      if (tn.lock) icons.push(['lock', 1]);
      if (tn.blade) icons.push(['blade', tn.blade]);
      const nx = Math.cos(ang), ny = Math.sin(ang);
      icons.forEach(([k, n], j) => {
        const off = (j - (icons.length - 1) / 2) * 62;
        const x = mx + nx * off, y = my + ny * off;
        marks += `<g class="ti ${k}" transform="translate(${x},${y}) scale(1.35)" data-ta="${tn.a}" data-tb="${tn.b}" data-ti="${tn.i}" ${k === 'mon' ? `data-mon="${tn.i}"` : ''}><title>${TUN_TIP[k]}</title>${TUN_ICON[k]}${n > 1 ? `<g class="tnum" transform="translate(17,-17)"><circle r="11"/><text y="5">${n}</text></g>` : ''}</g>`;
      });
      if (tn.oneway) {
        const ax = tn.A.x + (tn.B.x - tn.A.x) * 0.7, ay = tn.A.y + (tn.B.y - tn.A.y) * 0.7;
        marks += `<g class="ti oneway" data-ta="${tn.a}" data-tb="${tn.b}" transform="translate(${ax},${ay}) rotate(${ang * 180 / Math.PI}) scale(1.3)"><title>一方通行（矢印の向きにしか進めない）</title><path d="M-18,-17 L16,0 L-18,17 L-9,0 Z"/></g>`;
      }
    }
    // 地上
    t += `<g class="exit" transform="translate(${ex.x},${ex.y})" data-room="0"><rect x="-80" y="-26" width="160" height="44" rx="22"/><text y="5">☀ 地上へ脱出</text></g>`;
    // 部屋
    for (const r of M.rooms) {
      const cls = ['room', r.deep ? 'deep' : '', r.crystal ? 'crystal' : '', r.market ? 'market' : '', r.entrance ? 'entrance' : ''].join(' ');
      t += `<g class="${cls}" data-room="${r.id}" transform="translate(${r.x},${r.y})">
        <circle class="halo" r="50"/>
        ${r.crystal ? '<polygon class="crys" points="0,-46 40,-20 40,22 0,46 -40,22 -40,-20"/>' : ''}
        <circle class="rbg" r="36"/>
        <g class="rc"></g>
        ${featHTML(r)}
        ${r.name ? `<text class="rname" y="58">${r.name}</text>` : ''}
        ${r.crystal ? '<text class="rname crysname" y="58">水晶洞</text>' : ''}
      </g>`;
    }
    t += marks;
    t += `<g id="pawns"></g><g id="fxlayer"></g>`;
    this.el.innerHTML = `<svg viewBox="0 0 ${M.w} ${M.h}" class="boardsvg" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="deepg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a0d10" stop-opacity="0.15"/><stop offset="1" stop-color="#6a1208" stop-opacity="0.45"/></linearGradient>
        <radialGradient id="glow"><stop offset="0" stop-color="#ffe9a0" stop-opacity="1"/><stop offset="1" stop-color="#ffb000" stop-opacity="0"/></radialGradient>
      </defs>
      <image href="${img('board')}" x="0" y="0" width="${M.w}" height="${M.h}" preserveAspectRatio="none" opacity="0.85"/>
      ${t}</svg>`;
    this.svg = this.el.querySelector('svg');
    this.el.querySelectorAll('[data-room]').forEach(g => g.addEventListener('click', () => this.onRoom?.(+g.dataset.room)));
  }
  pos(s, roomId) {
    const M = defs(s).map;
    if (roomId === 0) return M.exit;
    return M.rooms.find(r => r.id === roomId);
  }
  render(s, me, hl = {}) {
    if (this.built !== s.mapId) this.build(s);
    const M = defs(s).map;
    for (const r of M.rooms) {
      const g = this.svg.querySelector(`.room[data-room="${r.id}"]`);
      const st = s.rooms[r.id];
      let inner = '';
      if (st.artifact) inner += `<image href="${img('art_' + st.artifact)}" x="-30" y="-34" width="60" height="60"/><text class="aval" y="30">${st.artifact}</text>`;
      else if (r.artifact) inner += `<text class="aval gone" y="6">空</text>`;
      if (r.secret) {
        const n = st.secrets.length;
        // 秘密トークン: 中身は見せず「？」の丸（小=紫、大=金で少し大きい）
        for (let k = 0; k < n; k++) { const R = r.secret === 'big' ? 19 : 16; inner += `<g class="sec ${r.secret}" transform="translate(${(k - (n - 1) / 2) * (2 * R + 4)},${st.artifact ? -40 : 0})"><circle r="${R}"/><text y="${R * 0.36}" style="font-size:${R * 1.25}px">?</text></g>`; }
        if (!n) inner += `<text class="aval gone" y="6">—</text>`;
      }
      if (r.market) inner += `<text class="mk" y="9">市</text>`;
      if (r.entrance) inner += `<text class="mk" y="9">入</text>`;
      g.querySelector('.rc').innerHTML = inner;
      g.classList.toggle('fog', !!s.revealed && !s.revealed[r.id]);
      if (r.vault) g.querySelector('.f-' + r.vault)?.classList.toggle('opened', !!st.opened);
      if (r.idol) g.querySelector('.f-idol')?.classList.toggle('opened', !(s.idols > 0));
      if (r.shrine) g.querySelector('.smarks').innerHTML = s.players.map((q, i) => q.shrines?.includes(r.id) ? i : -1).filter(i => i >= 0).map((i, j) => `<circle cx="${j * 17 - 8}" cy="0" r="8" fill="${COLORS[i]}" stroke="#fff" stroke-width="2"/>`).join('');
      g.classList.toggle('reach', !!hl.rooms?.has(r.id));
      g.classList.toggle('teleto', !!hl.tele?.has(r.id));
    }
    this.svg.querySelector('.exit').classList.toggle('reach', !!hl.rooms?.has(0));
    // 霧: 両端が見えている通路だけ描く。片方だけなら先の見えない点線（印は隠す）
    if (s.revealed || this.fogged) {
      this.fogged = !!s.revealed;
      const seen = x => !s.revealed || +x === 0 || !!s.revealed[x];
      this.svg.querySelectorAll('[data-ta]').forEach(el => {
        const a = seen(el.dataset.ta), b = seen(el.dataset.tb);
        el.classList.toggle('fog', !a && !b); el.classList.toggle('stub', a !== b);
      });
    }
    // 解錠針で開いた錠
    for (const k of Object.keys(s.openLocks || {})) this.svg.querySelectorAll(`.ti.lock[data-ti="${k}"]`).forEach(el => el.classList.add('opened'));
    // コマ
    const pw = this.svg.querySelector('#pawns');
    const byRoom = new Map();
    s.players.forEach((p, i) => { if (p.status === 'out') return; const k = p.status === 'escaped' ? 0 : p.room; (byRoom.get(k) || byRoom.set(k, []).get(k)).push(i); });
    let ph = '';
    for (const [rid, list] of byRoom) {
      const r = this.pos(s, rid);
      list.forEach((i, j) => {
        const ang = (j / Math.max(1, list.length)) * Math.PI * 2 - Math.PI / 2;
        const rad = list.length > 1 ? 30 : 0;
        let x = r.x + Math.cos(ang) * rad, y = r.y - 18 + Math.sin(ang) * rad * 0.6;
        if (rid === 0) { x = r.x + (j - (list.length - 1) / 2) * 40; y = r.y - 6; }
        ph += `<g class="pawn ${i === s.turn ? 'cur' : ''}" data-p="${i}" style="transform:translate(${x}px,${y}px)"><ellipse rx="18" ry="6" cy="30" class="pshadow"/><image href="${img('p' + i)}" x="-24" y="-32" width="48" height="64"/><circle r="7" cx="16" cy="-24" fill="${COLORS[i]}" stroke="#fff" stroke-width="2"/></g>`;
      });
    }
    // 位置だけ変える（CSS の transition で動く）
    const old = new Map([...pw.querySelectorAll('.pawn')].map(g => [g.dataset.p, g]));
    const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'g'); tmp.innerHTML = ph;
    const seen = new Set();
    for (const g of [...tmp.children]) {
      const o = old.get(g.dataset.p); seen.add(g.dataset.p);
      if (o) { o.setAttribute('style', g.getAttribute('style')); o.setAttribute('class', g.getAttribute('class')); }
      else pw.appendChild(g);
    }
    for (const [k, g] of old) if (!seen.has(k)) g.remove();
  }
  // 画面座標（演出用）
  screenPos(s, roomId) {
    const r = this.pos(s, roomId);
    const pt = this.svg.createSVGPoint(); pt.x = r.x; pt.y = r.y;
    const m = this.svg.getScreenCTM(); const q = pt.matrixTransform(m);
    return { x: q.x, y: q.y };
  }
  tunnelPos(s, ti) {
    const M = defs(s).map; const tn = ti < 0 ? { a: M.start, b: 0 } : M.tunnels[ti];
    const A = this.pos(s, tn.a), B = this.pos(s, tn.b);
    const pt = this.svg.createSVGPoint(); pt.x = (A.x + B.x) / 2; pt.y = (A.y + B.y) / 2;
    const q = pt.matrixTransform(this.svg.getScreenCTM()); return { x: q.x, y: q.y };
  }
}

// 自分が今動ける通路・部屋
export function reachable(s, me) {
  const p = s.players[me], set = new Set(), byRoom = new Map();
  if (s.turn !== me || s.pend || p.status !== 'in') return { rooms: set, byRoom };
  for (const e of exits(s, p.room)) {
    if (!canMove(s, me, e).ok) continue;
    const cur = byRoom.get(e.to);
    const cost = moveCost(e.t) + (e.t.mon || 0) * 0.5;
    if (!cur || cost < cur.cost) byRoom.set(e.to, { tunnel: e.i, cost });
    set.add(e.to);
  }
  return { rooms: set, byRoom };
}
export function secretName(s, id) { return secretDef(s, id)?.name || id; }
// 秘密トークンの効果の説明（HTML）。d は秘密の定義
export function secretDesc(d) {
  const out = [];
  if (d.use) out.push(d.keep ? `取っておき、好きな手番に使う: ${opsText(d.use)}` : `見つけたらすぐ: ${opsText(d.use)}`);
  if (d.vp) out.push(`持っていると${d.vp}点`);
  if (d.rage) out.push(`見つけると竜の怒り+${d.rage}`);
  return out.join('。');
}
// 持ち物のチップ一覧（秘宝・市場の品・得点になる秘密・取っておいた秘密）。同じものは ×n にまとめる
export function invHTML(s, q, hide = false) {
  const D = defs(s), chips = [];
  const chip = (im, label, tip, cls = '') => chips.push(`<span class="inv ${cls}" title="${esc(tip)}"><img src="${img(im)}">${label}</span>`);
  if (s.revealed) {
    chip('t_pick', `解錠針 <b>${q.picks || 0}</b>`, '解錠針: 錠前の部屋（宝箱・書庫・牢）に入ると1本使って開ける。錠の通路も1本で開く', 'pick');
    if (q.shrines?.length) chips.push(`<span class="inv shrine" title="印を置いた灯籠の祠の数（次の祠で金貨${q.shrines.length + 1}）">🏮 祠 <b>${q.shrines.length}</b></span>`);
  }
  for (const v of q.artifacts) chip('art_' + v, `<b>${v}</b>点`, `秘宝 ${v}点（持って脱出すれば得点）`, 'art');
  for (const m of D.market) {
    if (m.id === 'crown') continue;
    const n = q.items[m.id] ? (q.items[m.id] === true ? 1 : q.items[m.id]) : 0;
    if (n) chip('t_' + m.id, esc(m.name) + (n > 1 ? ` ×${n}` : ''), `${m.name}: ${m.desc}`);
  }
  for (const v of q.crowns) chip('t_crown', `冠 <b>${v}</b>点`, `竜王の冠 ${v}点`);
  const group = ids => ids.reduce((m, id) => m.set(id, (m.get(id) || 0) + 1), new Map());
  if (hide) { // ほかの人の秘密は数だけ（中身も得点も伏せる）。蛙はみんなの前で取るので見せる
    const pub = t => t.id === 'idol' || t.id === 'medal';
    const nh = q.vpTokens.filter(t => !pub(t)).length + q.secrets.length, ni = q.vpTokens.filter(t => t.id === 'idol').length;
    if (ni) chip('t_idol', `黄金の蛙${ni > 1 ? ' ×' + ni : ''}`, '黄金の蛙');
    const nm = q.vpTokens.filter(t => t.id === 'medal').length;
    if (nm) chip('t_medal', `剣聖の勲章${nm > 1 ? ' ×' + nm : ''}`, '剣聖の勲章（剣の祭壇で手に入れた点）');
    if (nh) chips.push(`<span class="inv keep" title="ほかの人の秘密は中身が見えない">🔒 秘密 ×${nh}</span>`);
    return chips.join('');
  }
  for (const [id, n] of group(q.vpTokens.map(t => t.id))) { const d = secretDef(s, id); chip('t_' + id, `${esc(d.name)}${n > 1 ? ' ×' + n : ''}（<b>${d.vp * n}</b>点）`, `${d.name}: ${secretDesc(d).replace(/<[^>]+>/g, '')}`); }
  for (const [id, n] of group(q.secrets)) { const d = secretDef(s, id); chip('t_' + id, `${esc(d.name)}${n > 1 ? ' ×' + n : ''}`, `${d.name}（未使用）: ${secretDesc(d).replace(/<[^>]+>/g, '')}`, 'keep'); }
  return chips.join('');
}
