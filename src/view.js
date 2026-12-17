// 盤面（SVG）とカードの描画
import { defs, card, exits, canMove, moveCost, secretDef, ZONE_NAME, tunnelOpen, PART_KINDS, PART_NAME, PUBLIC_TOKENS, seenId } from './engine.js';
export const PART_ICON = { gear: '⚙', spring: '🌀', oil: '🏺' };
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
// 七色の光の帯（14本）
const RAYS = (() => { const C = ['#ff3b3b', '#ff9f1a', '#ffe23b', '#3bdc5a', '#3bb4ff', '#5a5aff', '#c03bff'], n = 14, r = 420; let h = '';
  for (let k = 0; k < n; k++) { const a1 = (k / n) * Math.PI * 2, a2 = ((k + 1) / n) * Math.PI * 2; h += `<path d="M0 0L${(r * Math.cos(a1)).toFixed(1)} ${(r * Math.sin(a1)).toFixed(1)}A${r} ${r} 0 0 1 ${(r * Math.cos(a2)).toFixed(1)} ${(r * Math.sin(a2)).toFixed(1)}Z" fill="${C[k % 7]}"/>`; }
  return h; })();
export function cardArt(c) { return img('c_' + (c.art || c.id)); }

export function cardHTML(s, id, opts = {}) {
  if (!opts.real) id = seenId(s, id); // ものまねの鏡は正体を現すまで化けた札
  const c = card(s, id);
  if (!c) return '';
  const cls = ['card', 't-' + c.type, ...(c.tags || []).map(t => 'tag-' + t), c.fire ? 'fire' : '', opts.cls || ''].join(' ');
  const corner = c.type === 'monster' ? `<div class="cost sw">${c.sw}</div>` : `<div class="cost">${c.cost}</div>`;
  const tags = [TYPE_NAME[c.type], ...(c.tags || []).map(t => TAG_NAME[t])].filter(Boolean).join('・');
  return `<div class="${cls}" ${opts.attrs || ''}>
    <div class="art" style="background-image:url(${cardArt(c)})"></div>
    ${corner}${c.fire ? `<div class="dmark" title="竜の紋章: 列に出ると竜が襲ってくる"><img src="${img('dmark')}" alt="竜の紋章"></div>` : ''}
    ${c.vp ? `<div class="vp">${c.vp}</div>` : ''}
    <div class="cbody"><div class="cname">${esc(c.name)}</div>${tags ? `<div class="ctag">${tags}</div>` : ''}<div class="ctext">${cardText(c, nameOf(s))}</div></div>
  </div>`;
}

// 場に出したカードなどの1行表示（絵・名前・効果）
export function cardLine(s, id) {
  id = seenId(s, id);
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
  if (r.gear) h += `<g class="feat f-gearroom g-${r.gear.sym}" transform="translate(-42,-40)"><title>歯車の部屋（${PART_NAME[r.gear.sym]}の印）: 向きで通れる通路が変わる。「${PART_NAME[r.gear.sym]}」の部品を1つ使うと、この部屋にいるか隣にいるとき好きな向きに回せる。竜の襲撃でも回る</title><circle r="28"/><text y="10">${PART_ICON[r.gear.sym]}</text></g>`;
  if (r.vein) h += `<g class="feat f-vein" transform="translate(-42,-40)"><title>鉱脈: 技${r.vein.cost}を払って掘ると金貨${r.vein.gold}（早い者勝ち。掘った手番はもう歩けない）</title><circle r="28"/><text y="-2">⛏</text><text class="vc" y="20">${r.vein.cost}→${r.vein.gold}</text></g>`;
  if (r.cocoon) h += `<g class="feat f-cocoon" transform="translate(42,-38)"><title>絹の繭: 剣1で切り開くまで中身（${r.cocoonGold ? '金貨' + r.cocoonGold : r.secret === 'big' ? '大きな秘密' : '小さな秘密'}）が取れない。開いた繭はだれでも取れる</title><circle r="24"/><text y="9">🕸</text></g>`;
  if (r.mask) h += `<g class="feat f-mask" transform="translate(-42,-40)"><title>黄金の王の仮面: 最初に入った人が10点</title><circle r="28"/><text y="10">👑</text></g>`;
  if (r.coin) h += `<g class="feat f-coin" transform="translate(-42,-40)"><title>金貨の部屋: 初めて入ったとき金貨${r.coin}枚（1人1回）</title><circle r="27"/><text y="10">${r.coin}</text></g>`;
  if (r.flooded) h += `<g class="feat f-water" transform="translate(40,-38)"><title>水没した部屋: ここで手番を始めたら、その手番のうちに乾いた部屋へ出ないと1ダメージ（潜水具があれば平気）</title><circle r="22"/><text y="8">🌊</text></g>`;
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
TUN_ICON.water = '<circle class="bg" r="22"/><path fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" d="M-14,-5 q3.5,-5 7,0 t7,0 t7,0 t7,0 M-14,6 q3.5,-5 7,0 t7,0 t7,0 t7,0"/>';
TUN_ICON.curse = '<circle class="bg" r="22"/><g fill="#fff"><path d="M-11,-4 A11,11 0 1 1 11,-4 L8,6 L-8,6 Z"/><rect x="-7" y="6" width="14" height="7" rx="2"/></g><g fill="#5a2a6a"><circle cx="-5" cy="-3" r="3.4"/><circle cx="5" cy="-3" r="3.4"/></g>';
TUN_ICON.web = '<circle class="bg" r="22"/><g fill="none" stroke="#fff" stroke-width="2.2"><path d="M0,-17 V17 M-17,0 H17 M-12,-12 L12,12 M12,-12 L-12,12"/><path d="M0,-6 L6,0 L0,6 L-6,0 Z M0,-12 L12,0 L0,12 L-12,0 Z"/></g>';
TUN_ICON.lift = '<rect class="bg" x="-20" y="-20" width="40" height="40" rx="6"/><g fill="#fff"><path d="M-7,-4 L0,-13 L7,-4 Z"/><path d="M-7,4 L0,13 L7,4 Z"/></g>';
TUN_ICON.noise = '<circle class="bg" r="22"/><g fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"><path d="M-12,-5 L-6,-5 L1,-12 L1,12 L-6,5 L-12,5 Z" fill="#fff" stroke-width="1.5"/><path d="M6,-7 Q11,0 6,7"/><path d="M11,-12 Q19,0 11,12"/></g>';
const TUN_TIP = { web: '蜘蛛の巣: 通るとき剣1（なければ足+1）で払う。払った人は隠れた点（1〜4）をもらい、以後はだれでもふつうに通れる', lift: '昇降機: 通るとき金貨1を払う', curse: '呪いの通路: 歩いて通ると呪い1（1つにつき−2点）。瞬間移動なら呪われない', water: '水路: 足が余分に1つ要る（潜水具か「泳ぐ」効果があれば要らない）', noise: '物音の通路: 通ると物音+（数）。瞬間移動なら鳴らない', foot: '足+: この通路は足が余分に1つ要る', mon: '牙（怪物）: 1つにつき剣1で払う。足りないと1ダメージ', lock: '錠: 合鍵を持っていないと通れない（地下墓地・奈落の大竜窟では解錠針でも開けられ、開いた錠は以後だれでも通れる。鍵束を使った手番も通れる）', blade: '剣の門: この手番の剣が3ないと通れない（剣は減らない）' };
export class Board {
  constructor(el, onRoom) {
    this.el = el; this.onRoom = onRoom; this.built = null;
  }
  build(s) {
    const M = defs(s).map;
    this.built = M.id + '|' + (s.dug?.length || 0);
    const R = new Map(M.rooms.map(r => [r.id, r]));
    const ex = M.exit;
    let t = '';
    // 深層の境目
    t += `<rect x="0" y="${M.depthY}" width="${M.w}" height="${M.h - M.depthY}" fill="url(#deepg)"/>`;
    t += `<line x1="0" y1="${M.depthY}" x2="${M.w}" y2="${M.depthY}" class="depthline"/>`;
    // 最下層（奈落の大竜窟）
    if (M.abyssY) t += `<rect x="0" y="${M.abyssY}" width="${M.w}" height="${M.h - M.abyssY}" fill="url(#abyssg)"/><line x1="0" y1="${M.abyssY}" x2="${M.w}" y2="${M.abyssY}" class="depthline abyssline"/><text class="abysstag" x="24" y="${M.abyssY + 40}">最下層（霧）</text>`;
    if (M.zones) {
      // 墓守の王がいる区画の背景に、王の姿をうっすら映す（区画の外にはみ出さないよう切り抜く）
      const xs = [0, ...M.zoneX, M.w], zr = [[0, 0, M.w, M.depthY], ...xs.slice(0, -1).map((x, i) => [x, M.depthY, xs[i + 1] - x, M.h - M.depthY])];
      zr.forEach(([x, y, w, h], i) => { const sz = Math.min(w, h) * 1.05;
        t += `<clipPath id="zclip${i}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath><image class="zoneking" data-zone="${i}" href="${img('z_hakaou')}" x="${x + (w - sz) / 2}" y="${y + (h - sz) / 2}" width="${sz}" height="${sz}" clip-path="url(#zclip${i})" preserveAspectRatio="xMidYMid slice"/>`; });
      for (const x of M.zoneX) t += `<line x1="${x}" y1="${M.depthY}" x2="${x}" y2="${M.h}" class="zoneline"/>`;
      M.zones.forEach((z, i) => { t += `<g class="zonetag" data-zone="${i}" transform="translate(${z.x},${z.y})"><title>区画「${ZONE_NAME[i]}」: 墓守の王がここに移ると、この区画の部屋にいる全員が呪い1</title><rect x="-110" y="-26" width="220" height="44" rx="12"/><text class="zn" y="6">${ZONE_NAME[i]}</text><text class="zk" x="82" y="9">💀</text></g>`; });
    }
    // 通路
    const tunnels = M.tunnels.map((tn, i) => ({ ...tn, i, A: R.get(tn.a), B: R.get(tn.b) }));
    const EXS = exitSpots(M);
    EXS.forEach(({ e, x, y, out }) => { if (out) tunnels.push({ a: e, b: 0, i: -1, A: R.get(e), B: { x, y } }); else t += `<path d="M${x},${y} L${R.get(e).x},${R.get(e).y}" class="entline"/>`; });
    (s.dug || []).forEach((d, k) => tunnels.push({ a: d.a, b: d.b, i: 1000 + k, A: R.get(d.a), B: R.get(d.b), dug: true }));
    const tpath = tn => { if (!tn.portal && !tn.lift) return `M${tn.A.x},${tn.A.y} L${tn.B.x},${tn.B.y}`; const mx = (tn.A.x + tn.B.x) / 2, my = (tn.A.y + tn.B.y) / 2, dx = tn.B.x - tn.A.x, dy = tn.B.y - tn.A.y; return `M${tn.A.x},${tn.A.y} Q${mx - dy * 0.25},${my + dx * 0.25} ${tn.B.x},${tn.B.y}`; };
    for (const tn of tunnels) t += `<path d="${tpath(tn)}" class="tun-under ${tn.portal ? 'portal' : ''}" data-tun="${tn.i}" data-ta="${tn.a}" data-tb="${tn.b}"/>`;
    for (const tn of tunnels) t += `<path d="${tpath(tn)}" class="tun ${tn.dug ? 'dug' : ''} ${tn.lift ? 'lift' : ''} ${tn.water ? 'water' : ''} ${tn.lock ? 'lock' : ''} ${tn.portal ? 'portal' : ''}" data-tun="${tn.i}" data-ta="${tn.a}" data-tb="${tn.b}">${tn.portal ? '<title>転移門: 離れた部屋どうしを足1で行き来できる</title>' : tn.dug ? '<title>抜け穴: だれでも足1で通れる</title>' : ''}</path>`;
    let marks = '';
    // 通路に置かれたからくり部品（古猿の密林）
    for (const tn of tunnels) if (tn.part) { const x = tn.A.x + (tn.B.x - tn.A.x) * 0.3, y = tn.A.y + (tn.B.y - tn.A.y) * 0.3; t += `<g class="tpart" data-tp="${tn.i}" transform="translate(${x},${y})"><circle r="19"/><text y="7"></text></g>`; }
    for (const tn of tunnels) {
      const mx = (tn.A.x + tn.B.x) / 2, my = (tn.A.y + tn.B.y) / 2;
      const ang = Math.atan2(tn.B.y - tn.A.y, tn.B.x - tn.A.x);
      // 同じ種類はまとめて1つの印＋数（×2）にする
      const icons = [];
      if (tn.foot) icons.push(['foot', tn.foot]);
      if (tn.mon) icons.push(['mon', tn.mon]);
      if (tn.lock) icons.push(['lock', 1]);
      if (tn.blade) icons.push(['blade', tn.blade]);
      if (tn.water) icons.push(['water', 1]);
      if (tn.noise) icons.push(['noise', tn.noise]);
      if (tn.curse) icons.push(['curse', tn.curse]);
      if (tn.web) icons.push(['web', 1]);
      if (tn.lift) icons.push(['lift', 1]);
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
    if (M.entrances) for (const { e, x, y, out } of EXS) t += out
      ? `<g class="exit" transform="translate(${x},${y})" data-room="0" data-ent="${e}"><title>${M.exitAt ? '出口: 地上へ出られるのはこの入口だけ' : 'この入口から地上へ（どの入口からでも出られる）'}</title><rect x="-62" y="-26" width="124" height="44" rx="22"/><text y="5">☀ 地上へ</text></g>`
      : `<g class="exit noexit" transform="translate(${x},${y})"><title>入るだけの入口: ここから潜れるが、地上へは出られない（出られるのは「☀ 地上へ」の出口だけ）</title><rect x="-62" y="-26" width="124" height="44" rx="22"/><text y="5">⬇ 入るだけ</text></g>`;
    else t += `<g class="exit" transform="translate(${ex.x},${ex.y})" data-room="0"><rect x="-80" y="-26" width="160" height="44" rx="22"/><text y="5">☀ 地上へ脱出</text></g>`;
    // 市場の隣の部屋（rules.marketReach の地図）: 通路1本で市場へ行ける部屋。ここからも市場を使える。
    // 盤面では、いつでも通れる通路の先だけ印を付ける（錠・水路・昇降機・ワープの先と水晶洞は、持ち物しだい・使えないので付けない）
    const mReach = new Set();
    if (defs(s).rules.marketReach) for (const mr of M.rooms.filter(r => r.market)) {
      for (const t of [...M.tunnels, ...(s.dug || [])]) {
        if (t.a !== mr.id && t.b !== mr.id) continue;
        const o = t.a === mr.id ? t.b : t.a, ro = M.rooms.find(r => r.id === o);
        if (!ro || ro.market || ro.crystal || ro.flooded || t.lock || t.lift || t.portal || t.water || t.gear) continue;
        mReach.add(o);
      }
    }
    // 部屋
    for (const r of M.rooms) {
      const cls = ['room', mReach.has(r.id) ? 'mreach' : '', r.deep ? 'deep' : '', r.abyss ? 'abyss' : '', r.flooded ? 'flooded' : '', r.crystal ? 'crystal' : '', r.market || r.abyssShop ? 'market' : '', r.entrance ? 'entrance' : ''].join(' ');
      t += `<g class="${cls}" data-room="${r.id}" transform="translate(${r.x},${r.y})">
        <circle class="halo" r="50"/>
        ${mReach.has(r.id) ? '<circle class="mring" r="43"/>' : ''}
        ${r.crystal ? '<polygon class="crys" points="0,-46 40,-20 40,22 0,46 -40,22 -40,-20"/>' : ''}
        <circle class="rbg" r="36"/>
        <g class="rc"></g>
        ${featHTML(r)}
        ${mReach.has(r.id) ? '<g class="mrchip" transform="translate(36,30)"><title>市場の隣: この部屋からも市場を使える</title><circle r="15"/><text y="6">市</text></g>' : ''}
        ${r.name ? `<text class="rname" y="58">${r.name}</text>` : ''}
        ${r.crystal ? '<text class="rname crysname" y="58">水晶洞</text>' : ''}
      </g>`;
    }
    t += marks;
    t += `<g id="pawns"></g><g id="glows"></g><g id="fxlayer"></g>`;
    this.el.innerHTML = `<svg viewBox="0 0 ${M.w} ${M.h}" class="boardsvg" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="abyssg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0630" stop-opacity="0.55"/><stop offset="1" stop-color="#05010c" stop-opacity="0.85"/></linearGradient>
        <linearGradient id="deepg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a0d10" stop-opacity="0.15"/><stop offset="1" stop-color="#6a1208" stop-opacity="0.45"/></linearGradient>
        <radialGradient id="glow"><stop offset="0" stop-color="#ffe9a0" stop-opacity="1"/><stop offset="1" stop-color="#ffb000" stop-opacity="0"/></radialGradient>
      </defs>
      <image href="${img('board')}" x="0" y="0" width="${M.w}" height="${M.h}" preserveAspectRatio="none" opacity="0.85"/>
      ${t}</svg>`;
    this.svg = this.el.querySelector('svg');
    this.el.querySelectorAll('[data-room]').forEach(g => g.addEventListener('click', () => this.onRoom?.(+g.dataset.room, g.dataset.ent ? +g.dataset.ent : undefined)));
  }
  // via: 地上なら、どの入口の「地上へ」か（入口が複数の地図。なければ、入口を選ぶ前に待つ場所＝左の2つの「地上へ」のあいだ）
  pos(s, roomId, via) {
    const M = defs(s).map;
    if (roomId === 0 && M.entrances) { const sp = exitSpots(M), o = via && sp.find(q => q.e === via); return o || { x: (sp[0].x + sp[1].x) / 2, y: sp[0].y }; }
    if (roomId === 0) return M.exit;
    return M.rooms.find(r => r.id === roomId);
  }
  render(s, me, hl = {}) {
    if (this.built !== s.mapId + '|' + (s.dug?.length || 0)) this.build(s);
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
        for (let k = 0; k < n; k++) { const R = r.secret === 'small' ? 16 : 19; inner += `<g class="sec ${r.secret}" transform="translate(${(k - (n - 1) / 2) * (2 * R + 4)},${st.artifact ? -40 : 0})"><circle r="${R}"/><text y="${R * 0.36}" style="font-size:${R * 1.25}px">?</text></g>`; }
        if (!n) inner += `<text class="aval gone" y="6">—</text>`;
      }
      if (r.market) inner += `<text class="mk" y="9">市</text>`;
      if (r.abyssShop) inner += `<text class="mk" y="9">商</text>`;
      if (r.entrance) inner += `<text class="mk" y="9">入</text>`;
      if (s.marks) Object.entries(s.marks).filter(([, rm]) => rm === r.id).forEach(([j], k) => { inner += `<g class="markf" transform="translate(${30 + k * 22},-30)"><title>${esc(s.players[j].name)} の予告状（本人が取れば+7点・ほかの人が入ると物音+2）</title><circle r="13" fill="${COLORS[j]}"/><text y="6">✉</text></g>`; });
      g.querySelector('.rc').innerHTML = inner;
      g.classList.toggle('fog', !!s.revealed && !s.revealed[r.id]);
      if (r.vault) g.querySelector('.f-' + r.vault)?.classList.toggle('opened', !!st.opened);
      if (r.idol) g.querySelector('.f-idol')?.classList.toggle('opened', !(s.idols > 0));
      if (r.shrine) g.querySelector('.smarks').innerHTML = s.players.map((q, i) => q.shrines?.includes(r.id) ? i : -1).filter(i => i >= 0).map((i, j) => `<circle cx="${j * 17 - 8}" cy="0" r="8" fill="${COLORS[i]}" stroke="#fff" stroke-width="2"/>`).join('');
      g.classList.toggle('reach', !!hl.rooms?.has(r.id));
      g.classList.toggle('teleto', !!hl.tele?.has(r.id));
    }
    this.svg.querySelectorAll('.exit').forEach(el => el.classList.toggle('reach', !!hl.rooms?.has(0) && (!el.dataset.ent || +el.dataset.ent === s.players[me]?.room)));
    // 入口選び: 選べる入口を光らせる
    this.svg.querySelectorAll('.room.entrance').forEach(g => g.classList.toggle('pickme', !!hl.entrance?.has(+g.dataset.room)));
    // 霧: 両端が見えている通路だけ描く。片方だけなら先の見えない点線（印は隠す）
    if (s.revealed || this.fogged) {
      this.fogged = !!s.revealed;
      const seen = x => !s.revealed || +x === 0 || !!s.revealed[x];
      this.svg.querySelectorAll('[data-ta]').forEach(el => {
        const a = seen(el.dataset.ta), b = seen(el.dataset.tb);
        el.classList.toggle('fog', !a && !b); el.classList.toggle('stub', a !== b);
      });
    }
    // 墓守の王の区画（名札を光らせ、その区画の部屋に印）
    if (M.zones) {
      this.svg.querySelectorAll('.zonetag, .zoneking').forEach(el => el.classList.toggle('here', +el.dataset.zone === s.wander));
      for (const r of M.rooms) this.svg.querySelector(`.room[data-room="${r.id}"]`)?.classList.toggle('wander', r.zone === s.wander);
      for (const r of M.rooms) if (r.mask) this.svg.querySelector(`.room[data-room="${r.id}"] .f-mask`)?.classList.toggle('opened', !!s.maskTaken);
    }
    // 歯車の部屋で閉じている通路・通路の部品
    if (s.gears) M.tunnels.forEach((t, i) => { const c = !tunnelOpen(s, i); this.svg.querySelectorAll(`[data-tun="${i}"]`).forEach(el => el.classList.toggle('closed', c)); });
    if (s.tparts) this.svg.querySelectorAll('.tpart').forEach(el => { const k = s.tparts[el.dataset.tp]; el.classList.toggle('gone', !k); el.querySelector('text').textContent = k ? PART_ICON[k] : ''; el.querySelector('circle').setAttribute('class', k ? 'p-' + k : ''); });
    // 掘られた鉱脈・払われた巣・開いた繭
    if (s.veins) for (const r of M.rooms) if (r.vein) { const el = this.svg.querySelector(`.room[data-room="${r.id}"] .f-vein`); if (el) { el.classList.toggle('opened', s.veins[r.id] != null); const c = s.veins[r.id] != null ? COLORS[s.veins[r.id]] : ''; el.querySelector('circle').style.stroke = c; } }
    if (s.webs) M.tunnels.forEach((t, i) => { if (t.web) this.svg.querySelectorAll(`.ti.web[data-ti="${i}"]`).forEach(el => el.classList.toggle('opened', s.webs[t.a + '-' + t.b] != null)); });
    // 金貨の部屋: 自分が取った部屋は暗く✓、取った人の色の点を並べる
    for (const r of M.rooms) if (r.coin) { const el = this.svg.querySelector(`.room[data-room="${r.id}"] .f-coin`); if (!el) continue;
      const who = s.players.map((q, j) => q.coinTook?.[r.id] ? j : -1).filter(j => j >= 0); el.classList.toggle('used', who.includes(me));
      el.querySelector('.cdots')?.remove(); el.querySelector('.cchk')?.remove();
      el.insertAdjacentHTML('beforeend', (who.includes(me) ? '<g class="cchk" transform="translate(20,-20)"><circle r="13" style="fill:#1f8a3a;stroke:#fff;stroke-width:2.5"/><text y="6" style="fill:#fff;font-size:18px">✓</text></g>' : '') + `<g class="cdots">${who.map((j, k) => `<circle r="8" cx="${-(who.length - 1) * 9 + k * 18}" cy="34" style="fill:${COLORS[j]};stroke:#fff;stroke-width:2"/>`).join('')}</g>`);
      el.querySelector('title').textContent = `金貨の部屋: 初めて入ったとき金貨${r.coin}枚（1人1回）${who.length ? '。取った人: ' + who.map(j => s.players[j].name).join('・') : ''}${who.includes(me) ? '（あなたは取得済み）' : ''}`; }
    if (s.cocoonOpen) for (const r of M.rooms) if (r.cocoon) this.svg.querySelector(`.room[data-room="${r.id}"] .f-cocoon`)?.classList.toggle('opened', !!s.cocoonOpen[r.id]);
    // 崩落でふさがれた通路
    this.svg.querySelectorAll('.blocked').forEach(el => el.classList.remove('blocked'));
    for (const k of Object.keys(s.blocked || {})) this.svg.querySelectorAll(`[data-tun="${k}"]`).forEach(el => el.classList.add('blocked'));
    // 解錠針で開いた錠
    for (const k of Object.keys(s.openLocks || {})) this.svg.querySelectorAll(`.ti.lock[data-ti="${k}"]`).forEach(el => el.classList.add('opened'));
    // 盗っ人の鍵束を出した手番: 自分の画面でだけ、錠を金色にして「いまは通れる」と見せる
    this.svg.querySelectorAll('.ti.lock').forEach(el => el.classList.toggle('keyring', !!(s.turn === me && s.ts?.lockPass)));
    // コマ
    const pw = this.svg.querySelector('#pawns');
    const byRoom = new Map();
    const MM = defs(s).map, spots = MM.entrances ? exitSpots(MM) : null;
    s.players.forEach((p, i) => { if (p.status === 'out') return; const k = p.status === 'escaped' ? (spots && p.exitVia ? 'x' + p.exitVia : 0) : p.atGate ? 0 : p.room; (byRoom.get(k) || byRoom.set(k, []).get(k)).push(i); });
    let ph = '', gh = '';
    for (const [rid, list] of byRoom) {
      const r = typeof rid === 'string' ? spots.find(o => 'x' + o.e === rid) : this.pos(s, rid);
      list.forEach((i, j) => {
        const ang = (j / Math.max(1, list.length)) * Math.PI * 2 - Math.PI / 2;
        const rad = list.length > 1 ? 30 : 0;
        let x = r.x + Math.cos(ang) * rad, y = r.y - 18 + Math.sin(ang) * rad * 0.6;
        if (rid === 0 || typeof rid === 'string') { x = r.x + (j - (list.length - 1) / 2) * 40; y = r.y - 6; }
        // 七色に光る秘薬: 盤面が見づらくなるほどの光（ゆっくり色が回る。点滅はしない）
        if (s.players[i].rainbow) gh += `<g class="rainbow" data-p="${i}" style="transform:translate(${x}px,${y}px)"><g class="rbspin">${RAYS}</g><circle r="120" class="rbcore"/></g>`;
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
    // 光は続けて回るように、ある光は位置だけ変える
    const gl = this.svg.querySelector('#glows'), gold = new Map([...gl.querySelectorAll('.rainbow')].map(g => [g.dataset.p, g]));
    const gtmp = document.createElementNS('http://www.w3.org/2000/svg', 'g'); gtmp.innerHTML = gh;
    const gseen = new Set();
    for (const g of [...gtmp.children]) { const o = gold.get(g.dataset.p); gseen.add(g.dataset.p); if (o) o.setAttribute('style', g.getAttribute('style')); else gl.appendChild(g); }
    for (const [k, g] of gold) if (!gseen.has(k)) g.remove();
    // 天地逆さの地図
    this.svg.classList.toggle('flipped', !!s.flip);
  }
  // 画面座標（演出用）
  screenPos(s, roomId, via) {
    const r = this.pos(s, roomId, via);
    const pt = this.svg.createSVGPoint(); pt.x = r.x; pt.y = r.y;
    const m = this.svg.getScreenCTM(); const q = pt.matrixTransform(m);
    return { x: q.x, y: q.y };
  }
  tunnelPos(s, ti) {
    const M = defs(s).map; const tn = ti < 0 ? { a: M.start, b: 0 } : ti >= 1000 ? s.dug[ti - 1000] : M.tunnels[ti];
    const A = this.pos(s, tn.a), B = this.pos(s, tn.b, tn.a);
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
    const cost = moveCost(e.t, s, me) + (e.t.mon || 0) * 0.5 + (e.t.noise || 0) * 0.3;
    if (!cur || cost < cur.cost) byRoom.set(e.to, { tunnel: e.i, cost });
    set.add(e.to);
  }
  return { rooms: set, byRoom };
}
// 定義のない点のトークン（地図の仕掛けでもらうもの）の名前
const TOKEN_NAME = { mask: '黄金の王の仮面', idol: '黄金の蛙', medal: '剣聖の勲章', web: '蜘蛛の巣の点' };
export function secretName(s, id) { return secretDef(s, id)?.name || TOKEN_NAME[id] || id; }
// 秘密トークンの効果の説明（HTML）。d は秘密の定義
// 入口ごとの「地上へ」の位置（入口が1つなら地図の exit）
export function exitSpots(M) {
  if (!M.entrances) return [{ e: M.start, x: M.exit.x, y: M.exit.y }];
  return M.entrances.map((e, k) => ({ e, x: M.exits?.[k]?.x ?? M.rooms.find(r => r.id === e).x, y: M.exits?.[k]?.y ?? 40, out: !M.exitAt || M.exitAt === e }));
}
export function secretDesc(d) {
  const out = [];
  if (d.use) out.push(d.keep ? `取っておき、好きな手番に使う: ${opsText(d.use)}` : `見つけたらすぐ: ${opsText(d.use)}`);
  if (d.vp) out.push(`持っていると${d.vp}点`);
  if (d.rage) out.push(`見つけると竜の怒り+${d.rage}`);
  if (d.wander) out.push('見つけると墓守の王が動く');
  if (d.onBuy) out.push(`買ったとき: ${opsText(d.onBuy)}`);
  return out.join('。');
}
// 持ち物のチップ一覧（秘宝・市場の品・得点になる秘密・取っておいた秘密）。同じものは ×n にまとめる
export function invHTML(s, q, hide = false) {
  const D = defs(s), chips = [];
  const chip = (im, label, tip, cls = '') => chips.push(`<span class="inv ${cls}" title="${esc(tip)}"><img src="${img(im)}">${label}</span>`);
  if (!D.map.catacomb && q.picks > 0) chip('t_pick', `解錠針 <b>${q.picks}</b>`, '解錠針: 錠の通路を1本使って開ける（開いた錠は、以後だれでも通れる）', 'pick');
  if (D.map.catacomb) {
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
  if (q.parts) { const hn = q.parts.hidden ?? (hide && s.gears && !s.over ? PART_KINDS.reduce((a, k) => a + (q.parts[k] || 0), 0) : null); if (hn != null) { if (hn) chips.push(`<span class="inv part" title="からくり部品（中身は本人にだけ見える）">⚙ 部品 ×${hn}</span>`); } else for (const k of PART_KINDS) if (q.parts[k]) chips.push(`<span class="inv part" title="からくり部品「${PART_NAME[k]}」${D.map.jungle ? `（種類ごとに 数×数 点）` : '（同じ印の歯車の部屋を回すのに使う）'}">${PART_ICON[k]} ${PART_NAME[k]} <b>${q.parts[k]}</b></span>`); }
  if (q.veins) chips.push(`<span class="inv vein" title="掘った鉱脈の数（多い順に15／8／4点）">⛏ 鉱脈 <b>${q.veins}</b></span>`);
  if (q.wounds) chips.push(`<span class="inv wound" title="竜に付けた傷（全員の合計3つごとに竜の攻撃回数−1。終わりに多い順に6／3点）">🗡 竜の傷 <b>${q.wounds}</b></span>`);
  if (q.scales) chip('t_scale', `竜鱗 <b>${q.scales}</b>`, '竜鱗: 手番中いつでも1枚を技・剣・足のどれか1に替えられる。終わりに1枚1点', 'scale');
  if (q.stashed?.length) chips.push(`<span class="inv stash" title="隠し金庫に伏せた札（終わりに点）">🗝 金庫 ×${q.stashed.length}${hide ? '' : `（<b>${q.stashed.reduce((a, id) => a + (card(s, id)?.stash || 0), 0)}</b>点）`}</span>`);
  if (q.delayed?.length) chips.push(`<span class="inv delay" title="次の手番の始めに効く札">⏳ 次の手番に ×${q.delayed.length}</span>`);
  if (q.curses) chips.push(`<span class="inv curse" title="呪い: 1つにつき−${D.rules.curseVp || 2}点">💀 呪い <b>${q.curses}</b></span>`);
  const group = ids => ids.reduce((m, id) => m.set(id, (m.get(id) || 0) + 1), new Map());
  if (hide) { // ほかの人の秘密は数だけ（中身も得点も伏せる）。蛙はみんなの前で取るので見せる
    const pub = t => PUBLIC_TOKENS.includes(t.id);
    if (q.vpTokens.some(t => t.id === 'mask')) chip('t_mask', '黄金の王の仮面', '黄金の王の仮面（10点）');
    const nh = q.vpTokens.filter(t => !pub(t)).length + q.secrets.length, ni = q.vpTokens.filter(t => t.id === 'idol').length;
    if (ni) chip('t_idol', `黄金の蛙${ni > 1 ? ' ×' + ni : ''}`, '黄金の蛙');
    const nm = q.vpTokens.filter(t => t.id === 'medal').length;
    if (nm) chip('t_medal', `剣聖の勲章${nm > 1 ? ' ×' + nm : ''}`, '剣聖の勲章（剣の祭壇で手に入れた点）');
    for (const id of ['glory', 'horn', 'yokoku', 'rubble', 'nk_trophy', 'nk_kubikazari']) { const n = q.vpTokens.filter(t => t.id === id).length; if (n) { const d = secretDef(s, id); chip('t_' + id, `${esc(secretName(s, id))}${n > 1 ? ' ×' + n : ''}`, `${secretName(s, id)}（${d?.vp || 0}点）`); } }
    if (nh) chips.push(`<span class="inv keep" title="ほかの人の秘密は中身が見えない">🔒 秘密 ×${nh}</span>`);
    return chips.join('');
  }
  // 点のトークン（点はトークンごとに持つ: 蜘蛛の巣の点のように1つずつ違うものがある）。定義がなくても落ちないように
  for (const [id, n] of group(q.vpTokens.map(t => t.id))) { const d = secretDef(s, id), nm = secretName(s, id), vp = q.vpTokens.filter(t => t.id === id).reduce((a, t) => a + (t.vp || 0), 0); chip('t_' + id, `${esc(nm)}${n > 1 ? ' ×' + n : ''}（<b>${vp}</b>点）`, d && !d.bonusOnly ? `${nm}: ${secretDesc(d).replace(/<[^>]+>/g, '')}` : `${nm}（${vp}点）`); }
  for (const [id, n] of group(q.secrets)) { const d = secretDef(s, id), nm = secretName(s, id); chip('t_' + id, `${esc(nm)}${n > 1 ? ' ×' + n : ''}`, d ? `${nm}（未使用）: ${secretDesc(d).replace(/<[^>]+>/g, '')}` : nm, 'keep'); }
  return chips.join('');
}
