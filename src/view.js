// 盤面（SVG）とカードの描画
import { defs, card, exits, canMove, moveCost, secretDef } from './engine.js';
import { cardText, TYPE_NAME, TAG_NAME, IC } from './text.js';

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

// ---------------- 盤面 ----------------
const SECRET_IMG = id => img('t_' + id);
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
    t += `<text x="20" y="${M.depthY + 30}" class="depthlabel">ここから深層 — 力尽きると得点なし</text>`;
    // 通路
    const tunnels = M.tunnels.map((tn, i) => ({ ...tn, i, A: R.get(tn.a), B: R.get(tn.b) }));
    tunnels.push({ a: M.start, b: 0, i: -1, A: R.get(M.start), B: { x: ex.x, y: ex.y } });
    for (const tn of tunnels) t += `<path d="M${tn.A.x},${tn.A.y} L${tn.B.x},${tn.B.y}" class="tun-under" />`;
    for (const tn of tunnels) t += `<path d="M${tn.A.x},${tn.A.y} L${tn.B.x},${tn.B.y}" class="tun ${tn.lock ? 'lock' : ''}" data-tun="${tn.i}"/>`;
    for (const tn of tunnels) {
      const mx = (tn.A.x + tn.B.x) / 2, my = (tn.A.y + tn.B.y) / 2;
      const ang = Math.atan2(tn.B.y - tn.A.y, tn.B.x - tn.A.x);
      const icons = [];
      for (let k = 0; k < (tn.foot || 0); k++) icons.push('foot');
      for (let k = 0; k < (tn.mon || 0); k++) icons.push('mon');
      if (tn.lock) icons.push('lock');
      const nx = Math.cos(ang), ny = Math.sin(ang);
      icons.forEach((k, j) => {
        const off = (j - (icons.length - 1) / 2) * 30;
        const x = mx + nx * off, y = my + ny * off;
        if (k === 'foot') t += `<g class="ti foot" transform="translate(${x},${y})"><circle r="13"/><text y="5">足</text></g>`;
        if (k === 'mon') t += `<g class="ti mon" transform="translate(${x},${y})" data-mon="${tn.i}"><circle r="13"/><text y="5">牙</text></g>`;
        if (k === 'lock') t += `<g class="ti lock" transform="translate(${x},${y})"><rect x="-12" y="-11" width="24" height="22" rx="4"/><text y="6">錠</text></g>`;
      });
      if (tn.oneway) {
        const ax = tn.A.x + (tn.B.x - tn.A.x) * 0.72, ay = tn.A.y + (tn.B.y - tn.A.y) * 0.72;
        t += `<g class="ti oneway" transform="translate(${ax},${ay}) rotate(${ang * 180 / Math.PI})"><path d="M-12,-10 L10,0 L-12,10 Z"/></g>`;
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
        ${r.name ? `<text class="rname" y="58">${r.name}</text>` : ''}
        ${r.crystal ? '<text class="rname crysname" y="58">水晶洞</text>' : ''}
      </g>`;
    }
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
        for (let k = 0; k < n; k++) inner += `<circle class="sec ${r.secret}" cx="${(k - (n - 1) / 2) * 18}" cy="${st.artifact ? -38 : 0}" r="10"/>`;
        if (!n) inner += `<text class="aval gone" y="6">—</text>`;
      }
      if (r.market) inner += `<text class="mk" y="9">市</text>`;
      if (r.entrance) inner += `<text class="mk" y="9">入</text>`;
      g.querySelector('.rc').innerHTML = inner;
      g.classList.toggle('reach', !!hl.rooms?.has(r.id));
      g.classList.toggle('teleto', !!hl.tele?.has(r.id));
    }
    this.svg.querySelector('.exit').classList.toggle('reach', !!hl.rooms?.has(0));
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
