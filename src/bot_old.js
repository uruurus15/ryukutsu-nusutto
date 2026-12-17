// CPU。dispatch に渡す行動を1つ返す。
import { defs, card, exits, canMove, moveCost, capacity, adjacent, isDeep, supply, room, canBuy, secretDef, rotateChoices, PART_KINDS, shopAt, itemPrice } from './engine.js';
const purgeTried = new WeakMap(); // 手番ごとに札の処分をした（しようとした）か
const rotTried = new WeakMap(); // 手番ごとに歯車を回そうとした回数（s.ts をキーに）

// 体力の上限（判断のしきい値はこれに対する割合で決める）
const hpMax = s => defs(s).rules.health;

export function cardValue(s, id, p) {
  const c = card(s, id);
  if (!c) return 0;
  let v = 0;
  // 列に強い怪物がいるほど剣の価値が上がる
  const swW = 0.8 + 0.15 * s.row.filter(id => id && card(s, id).type === 'monster' && card(s, id).sw >= 3).length;
  // デッキの武器の割合が高いほど「ほかの武器が場にあれば」が当たりやすい
  const mine = p ? [...p.deck, ...p.hand, ...p.discard, ...p.play] : [];
  const weaponOdds = Math.min(0.9, 0.25 + 1.2 * mine.filter(x => card(s, x)?.tags?.includes('weapon')).length / Math.max(1, mine.length));
  const walk = ops => {
    for (const o of ops || []) {
      v += (o.sk || 0) * 1 + (o.sw || 0) * swW + (o.bt || 0) * 1.3 + (o.gd || 0) * 0.9 + (o.draw || 0) * 1.4 + (o.heal || 0) * (p.dmg > hpMax(s) * 0.35 ? 1.5 : 0.6);
      v -= (o.cl || 0) * 0.45;
      if (o.tele) v += 1.5;
      if (o.trash) v += 0.6;
      if (o.choose) v += 1.6;
      v += (o.othersCl || 0) * 0.3 + (o.goldBonus || 0) * 0.8 + (o.gemDiscount || 0) * 0.3 + (o.discardDraw ? 0.8 : 0) + (o.replaceRow ? 0.4 : 0)
        + (o.takeAdjacentSecret ? 1.2 : 0) + (o.ignoreCrystal ? 0.4 : 0) + (o.ignoreTunnelMonsters ? 0.5 : 0) + (o.skPerClank || o.skPerClank2 ? 1 : 0)
        + (o.dragonCubesBack || 0) * 0.2 + (o.trashCard || o.trashBurgle ? 0.6 : 0) - (o.dragonAttack ? 2 : 0) - (o.allCl || 0) * 0.2
        + (o.topDeck ? 2.5 : 0) + (o.extraTurn ? 6 : 0) + (o.cycle ? 1.2 : 0) + (o.takeRow ? 4 : 0) + (o.othersDmg || 0) * 0.8
        - (o.othersDraw || 0) * 0.9 - (o.endFire || 0) * 2.2 + (o.medal || 0) * 4
        - (o.curse || 0) * 1.8 + (o.othersCurse || 0) * 0.5 * (s.players.length - 1) + Math.min(o.uncurse || 0, (p?.curses || 0) + 0.3) * 1.7 + (o.uncurseHalf ? Math.ceil((p?.curses || 0) / 2) * 1.7 : 0)
        + (o.gainPart || 0) * (defs(s).map.jungle ? 1.3 : defs(s).map.temple ? 0.7 : 0) + (o.freeRotate && s.gears ? 0.8 : 0)
        + (o.ignoreWeb ? (defs(s).map.lair ? 0.6 : 0) : 0) + (o.gainCard ? 4 : 0) + (o.bagBack || 0) * 0.45 - (o.dmg || 0) * 1.2
        + (o.swim ? (defs(s).map.tide && !p?.items?.diving ? 0.8 : 0) : 0)
        + (o.wound || 0) * 1.6 + (o.scale || 0) * 1.1 + (o.glory || 0) * 3 + (o.steal || 0) * 0.8 + (o.mark ? 1.5 : 0) + (o.hold ? 0.7 : 0) + (o.foresee || 0) * 0.15 + (o.scry || 0) * 0.3 + (o.deckGain ? 2.5 : 0)
        + (o.echo ? 0.4 + 1.2 * Math.min(1, mine.filter(x => card(s, x)?.tags?.includes('companion')).length / Math.max(1, mine.length) * 4) : 0) + (o.payday ? 0.4 : 0) + (o.collapse ? 0.7 : 0) + (o.dig ? 1 : 0) + (o.shift ? 0.8 : 0)
        + (o.pick || 0) * (s.revealed ? 0.9 : 0.2) + (o.ghostOut || 0) * ((s.ghosts || 0) > 0 ? 1.3 : 0.3) + (o.reveal ? 0.2 : 0) - (o.addGhost || 0) * 0.3;
      if (o.then) { const b = v; walk(o.then); v = b + (v - b) * (o.if === 'weapon' ? weaponOdds : o.if === 'flooded' ? 0.35 : o.if === 'cursed' ? ((p?.curses || 0) > 0 ? 0.8 : 0.3) : o.if === 'nocurse' ? ((p?.curses || 0) > 0 ? 0.2 : 0.7) : o.if === 'vein' ? ((p?.veins || 0) > 0 ? 0.95 : 0.4) : o.if === 'parts3' ? (PART_KINDS.reduce((a, k) => a + (p?.parts?.[k] || 0), 0) >= 3 ? 0.95 : 0.4) : 0.55); }
      if (o.per) { const b = v; walk(o.per.ops); v = b + (v - b) * (o.per.tag === 'weapon' ? weaponOdds * 1.5 : 0.8); }
    }
  };
  walk(c.play);
  if (c.delay) { const b = v; walk(c.delay); v = b + (v - b) * 0.85; }
  if (c.onEscape) { const b = v; walk(c.onEscape); v = b + (v - b) * 0.55; }
  if (c.stash) v += c.stash * 0.45;
  if (c.upkeep) v -= c.upkeep * (p && p.gold < 3 ? 1.4 : 0.8);
  const acq = c.acquire || c.onBuy; if (acq) { const b = v; walk(acq); v = b + (v - b) * 0.4; }
  if (c.react) { const b = v; walk(c.react.ops); v = b + (v - b) * (c.react.on === 'attack' ? 0.45 : 0.25) - 0.3; } // かけつけ: 出たら次の手札が1枚減る
  v += (c.vp || 0) * 0.55 + (c.vpRule ? 1.5 : 0);
  return v;
}

// 最短経路（足の数＋怪物の重み）
function plan(s, pid) {
  const p = s.players[pid], M = defs(s).map;
  const dist = new Map([[p.room, 0]]), prev = new Map();
  const q = [p.room];
  const weight = e => moveCost(e.t, s, pid) + (e.t.mon || 0) * (p.dmg >= hpMax(s) * 0.55 ? 2.5 : 0.9) + (e.t.noise || 0) * 0.4 + (room(s, e.to)?.flooded && !p.items.diving ? 0.5 : 0) + (e.t.curse || 0) * 2.2 + (e.t.web && s.webs?.[e.t.a + '-' + e.t.b] == null && !(s.turn === pid && s.ts?.sw >= 1) ? 0.5 : 0) + (e.t.lift ? 0.6 : 0) - (s.tparts?.[e.i] ? 0.4 : 0);
  while (q.length) {
    q.sort((a, b) => dist.get(a) - dist.get(b));
    const u = q.shift();
    if (u === 0) continue;
    for (const e of exits(s, u)) {
      if (e.t.lock && !p.items.key && !s.openLocks?.[e.i] && !(p.picks > 0)) continue;
      if (e.t.blade && !(s.turn === pid && (s.ts?.sw || 0) >= e.t.blade)) continue;
      if (e.to === 0 && !p.artifacts.length) continue;
      if (e.t.lift && p.gold < 1) continue;
      const d = dist.get(u) + weight(e) + (room(s, e.to)?.crystal ? 0.5 : 0);
      if (!dist.has(e.to) || d < dist.get(e.to)) { dist.set(e.to, d); prev.set(e.to, { from: u, e }); q.push(e.to); }
    }
  }
  return { dist, prev };
}
function firstStep(pl, target, start) {
  let cur = target, step = null;
  while (cur !== start) { const pv = pl.prev.get(cur); if (!pv) return null; step = pv.e; cur = pv.from; }
  return step;
}

function chooseTarget(s, pid) {
  const p = s.players[pid], R = defs(s).rules;
  const pl = plan(s, pid);
  const hp = R.health - p.dmg;
  const danger = (R.rageTrack[s.rage] + (s.countdown ? 2 : 0)) * (p.clank + p.bag + 1) / (s.dragon + 4 + s.players.reduce((a, q) => a + q.bag + q.clank, 0));
  const wantOut = p.artifacts.length && (p.artifacts.length >= capacity(p) || hp <= hpMax(s) * 0.45 || s.countdown || s.round > 14 || Math.max(...p.artifacts) >= 20);
  // 地下墓地: 2歩以内の仕掛け（祠・錠前の部屋・蛙の祭壇・泉）には寄り道する
  if (s.revealed && !(wantOut && s.countdown)) {
    let fb = null, fd = wantOut ? 1.5 : 2.5;
    for (const [rid, d] of pl.dist) {
      if (rid === 0 || rid === p.room || d > fd) continue;
      const rr = room(s, rid), st = s.rooms[rid];
      const f = (rr.shrine && !p.shrines.includes(rid)) || (rr.vault && !st.opened && p.picks > 0) || (rr.idol && s.idols > 0 && !s.ts?.idol) || (rr.spring && p.dmg >= 3 && !p.artifacts.length && !s.countdown) || (rr.altar && !st.altar?.[pid] && (s.ts?.sw || 0) >= (R.altarSw || 2));
      if (f) { fb = rid; fd = d; }
    }
    if (fb != null) return { target: fb, pl };
  }
  if (wantOut) return { target: 0, pl };
  let best = null, bv = -1e9;
  for (const [rid, d] of pl.dist) {
    if (rid === 0) continue;
    const st = s.rooms[rid];
    let v = 0;
    if (st.artifact && p.artifacts.length < capacity(p)) {
      const deep = isDeep(s, rid);
      v += st.artifact * (hp >= hpMax(s) * 0.65 || !deep ? 1 : 0.4) + (p.artifacts.length ? -Math.max(...p.artifacts) * 0.8 : 0);
    }
    if (st.secrets.length && !p.took[rid]) v += 3;
    if (room(s, rid).market && p.gold >= R.marketPrice) v += 6;
    if (room(s, rid).abyssShop && p.gold >= 7 && !p.artifacts.length) v += 6;
    // 地下墓地の仕掛け
    const rr = room(s, rid);
    if (rr.shrine && !p.shrines?.includes(rid)) v += (p.shrines.length + 1) * 2 + 4;
    if (rr.vault && !st.opened && p.picks > 0) v += rr.vault === 'chest' ? 11 : rr.vault === 'cell' ? 10 : 8;
    if (rr.spring && p.dmg >= 3 && !p.artifacts.length && !s.countdown) v += 5;
    if (rr.altar && !st.altar?.[pid] && (s.ts?.sw || 0) >= (R.altarSw || 2)) v += 7;
    if (rr.idol && s.idols > 0) v += 10;
    if (rr.vein && s.veins?.[rid] == null && s.turn === pid && (s.ts?.sk || 0) >= rr.vein.cost) v += rr.vein.gold + ((p.veins || 0) < 3 ? 9 : 3);
    if (rr.cocoon && !s.cocoonOpen?.[rid] && s.turn === pid && (s.ts?.sw || 0) >= 1) v += rr.cocoonGold || (rr.secret === 'big' ? 6 : 3);
    if (v <= 0) continue;
    const sc = v - d * 2.2;
    if (sc > bv) { bv = sc; best = rid; }
  }
  if (best == null) return { target: p.artifacts.length ? 0 : null, pl };
  return { target: best, pl };
}

export function botAction(s, pid) {
  const p = s.players[pid], D = defs(s), R = D.rules, ts = s.ts;
  const pd = s.pend;
  if (pd && pd.pid === pid) {
    switch (pd.kind) {
      case 'bonus': { // 足 > 剣 > 金 > 技 の順に好む
        const pref = ['boots', 'toishi', 'coin2', 'kotsu'];
        let bi = 0; pd.opts.forEach((id, i) => { if (pref.indexOf(id) >= 0 && (pref.indexOf(id) < pref.indexOf(pd.opts[bi]) || pref.indexOf(pd.opts[bi]) < 0)) bi = i; });
        return { i: bi };
      }
      case 'choose': {
        if (pd.opts.some(o => o.some(x => x.setGear))) { const k = bestGear(s, pid, pd.opts); return { i: k >= 0 ? k : pd.opts.length - 1 }; }
        if (pd.opts.some(o => o.some(x => x.holdRow != null))) { let bi = pd.opts.length - 1, bv = 2; pd.opts.forEach((o, i) => { const r = o[0]?.holdRow; if (r == null) return; const v = cardValue(s, s.row[r], p) + (card(s, s.row[r]).cost || 0) * 0.3 - (card(s, s.row[r]).type === 'monster' ? 1 : 0); if (v > bv) { bv = v; bi = i; } }); return { i: bi }; }
        if (pd.opts.some(o => o.some(x => x.takeGuard))) { let bi = 0; pd.opts.forEach((o, i) => { if ((p.parts[o[0].takeGuard] || 0) > (p.parts[pd.opts[bi][0].takeGuard] || 0)) bi = i; }); return { i: bi }; }
        { const k = pd.opts.findIndex(o => o.some(x => x.cocoonCut)); if (k >= 0) return { i: k }; }
        let bi = 0, bv = -1;
        pd.opts.forEach((o, i) => { const v = o.reduce((a, x) => a + (x.sk || 0) + (x.sw || 0) * (ts.sw < 3 ? 1 : 0.5) + (x.bt || 0) * 1.3 + (x.gd || 0) * 0.9 + (x.heal || 0) * (p.dmg > hpMax(s) * 0.35 ? 1.5 : 0.5) + (x.draw || 0) * 1.4 - (x.cl || 0) * 0.5 - (x.dragonAttack ? 4 : 0) + (x.tele || x.takeAdjacentSecret ? 1.2 : 0) + (x.trash ? 0.5 : 0) + (x.medal ? 4.5 : 0) + (x.bagBack || 0) * Math.min(1, (p.bag || 0) / 2) * 0.6 - (x.dmg || 0) * (p.dmg >= hpMax(s) - 3 ? 4 : 1.2), 0); if (v > bv) { bv = v; bi = i; } });
        return { i: bi };
      }
      case 'tele': {
        const { target, pl } = chooseTarget(s, pid);
        let best = pd.to[0], bd = 1e9;
        for (const r of pd.to) { const d = target == null ? 0 : distFrom(s, pid, r, target); if (d < bd) { bd = d; best = r; } }
        return { room: best };
      }
      case 'upkeep': { // 給金の高い札から、払える分だけ残す
        const ord = pd.cards.map((id, i) => i).sort((x, y) => cardValue(s, pd.cards[y], p) - cardValue(s, pd.cards[x], p)); let g = p.gold; const keep = [];
        for (const i of ord) { const n = card(s, pd.cards[i]).upkeep; if (n <= g) { g -= n; keep.push(i); } }
        return { keep };
      }
      case 'give': { // ガチャン・マイナス点の札を押しつける
        const i = p.discard.findIndex(id => { const c = card(s, id); return id === 'gachan' || (c.vp || 0) < 0; });
        return i >= 0 ? { i } : { skip: true };
      }
      case 'aside': { // ガチャンをしまう（点はそのまま）
        let i = p.hand.findIndex(c => c === 'gachan'); if (i >= 0) return { zone: 'hand', i };
        i = p.discard.findIndex(c => c === 'gachan'); if (i >= 0) return { zone: 'discard', i };
        return { skip: true };
      }
      case 'trash': {
        let i = p.hand.findIndex(c => c === 'gachan');
        if (i >= 0) return { zone: 'hand', i };
        i = p.discard.findIndex(c => c === 'gachan');
        if (i >= 0) return { zone: 'discard', i };
        i = p.discard.findIndex(c => c === 'shinobi');
        if (i >= 0) return { zone: 'discard', i };
        if (pd.deck) { if (p.deck.includes('gachan')) return { zone: 'deck', id: 'gachan' }; if (p.deck.includes('shinobi')) return { zone: 'deck', id: 'shinobi' }; i = p.hand.findIndex(c => c === 'shinobi'); if (i >= 0) return { zone: 'hand', i }; }
        return { skip: true };
      }
      case 'cycle': { // 音（ガチャン）と弱い札を捨てる
        const is = []; p.hand.forEach((c, j) => { if (c === 'gachan' || cardValue(s, c, p) < 1.2) is.push(j); });
        return { is };
      }
      case 'takeRow': {
        let bi = pd.rows[0], bv = -1e9;
        for (const i of pd.rows) { const id = s.row[i], v = cardValue(s, id, p) + card(s, id).cost * 0.3; if (v > bv) { bv = v; bi = i; } }
        return { row: bi };
      }
      case 'discardDraw': {
        let i = p.hand.findIndex(c => c === 'gachan');
        if (i < 0) { let lo = 1e9; p.hand.forEach((c, j) => { const v = cardValue(s, c, p); if (v < lo) { lo = v; i = j; } }); if (lo > 1.5) i = -1; }
        return i >= 0 ? { i } : { skip: true };
      }
      case 'replaceRow': {
        // 危険札か、竜の紋章付きの手の届かない札を入れ替える
        const i = s.row.findIndex(id => id && (card(s, id).danger || (card(s, id).type === 'monster' && card(s, id).sw > ts.sw + 2)));
        return i >= 0 ? { row: i } : { skip: true };
      }
      case 'adjSecret': return { room: pd.to[0] };
      case 'scry': { // 物音の札・マイナス点の札を捨て札へ
        const is = []; pd.cards.forEach((id, i) => { const c = card(s, id); if (c && ((c.play || []).some(o => o.cl > 0) || (c.vp || 0) < 0)) is.push(i); });
        return { is };
      }
      case 'deckGain': {
        let bi = null, bv = -1e9; for (const i of pd.ok) { const v = cardValue(s, pd.cards[i], p) + (card(s, pd.cards[i]).cost || 0) * 0.3; if (v > bv) { bv = v; bi = i; } }
        return bi == null ? { skip: true } : { i: bi };
      }
      case 'foresee': { // 竜の紋章・危険・手の届かない怪物を底へ
        const is = []; pd.cards.forEach((id, i) => { const c = card(s, id); if (c && (c.fire || c.danger || (c.type === 'monster' && c.sw >= 5))) is.push(i); });
        return { is };
      }
      case 'roompick': {
        if (pd.op === 'shiftFrom') return { room: pd.to[0] };
        if (pd.op === 'shiftTo') { const pl = plan(s, pid); let b = pd.to[0], bd = 1e9; for (const r of pd.to) { const d = pl.dist.get(r) ?? 1e9; if (d < bd) { bd = d; b = r; } } return { room: b }; }
        const { target } = chooseTarget(s, pid); if (target == null) return { room: pd.to[0] };
        let b = pd.to[0], bd = 1e9; for (const r of pd.to) { const d = distFrom(s, pid, r, target); if (d < bd) { bd = d; b = r; } } return { room: b };
      }
      case 'artifact': {
        const hp = R.health - p.dmg;
        return { take: pd.v >= 10 || hp >= 4 || s.round > 6 || true };
      }
    }
  }
  if (s.turn !== pid) return null;
  // 隠し金庫: 終盤（カウントダウン中・秘宝を持っている・12ラウンド目以降）なら伏せる
  { const k = p.hand.findIndex(id => card(s, id)?.stash); if (k >= 0 && (s.countdown || p.artifacts.length || s.round >= 12)) return { t: 'stash', i: k }; }
  if (p.hand.length) return { t: 'play', i: 0 };
  { const id = p.deck.find(x => card(s, x).bottom); if (id) return { t: 'playDeck', id }; }
  // 取っておいた秘密を使う
  for (const id of p.secrets) {
    if (id === 'hush' && p.clank >= 2) return { t: 'secret', id };
    if (id === 'focus' || id === 'focus2') return { t: 'secret', id };
    if (id === 'boots' || id === 'kokyu') return { t: 'secret', id };
    if (id === 'goriki' && s.row.some(x => x && card(s, x).type === 'monster' && card(s, x).sw > ts.sw && card(s, x).sw <= ts.sw + 2)) return { t: 'secret', id };
    { const h = (secretDef(s, id)?.use || []).reduce((t, o) => t + (o.heal || 0), 0); if (h && p.dmg >= h) return { t: 'secret', id }; }
  }
  // 奈落の商人（最下層のいちばん奥）
  const sh = shopAt(s, pid), can = id => { const m = D.market.find(x => x.id === id); return m && s.market[id] > 0 && p.gold >= itemPrice(s, m); };
  if (sh.abyss) {
    if (can('nk_bag') && !p.items.bag && !s.countdown) return { t: 'market', item: 'nk_bag' };
    if (can('nk_kaeri') && p.artifacts.length) return { t: 'market', item: 'nk_kaeri' };
    if (can('nk_yaku') && (p.dmg >= 3 || p.bag >= 4)) return { t: 'market', item: 'nk_yaku' };
    if (can('nk_kanmuri')) return { t: 'market', item: 'nk_kanmuri' };
  }
  // 札の処分（奈落の大竜窟の市場）: 弱い最初の札を1手番1枚
  if (sh.market && can('purge') && !purgeTried.get(ts) && !s.countdown && [...p.hand, ...p.discard, ...p.deck].some(x => x === 'gachan' || x === 'shinobi')) { purgeTried.set(ts, 1); return { t: 'market', item: 'purge' }; }
  // 市場
  if (sh.market && p.gold >= R.marketPrice) {
    if (!p.items.bag && s.market.bag > 0 && p.artifacts.length >= 1 && !s.countdown) return { t: 'market', item: 'bag' };
    if (s.market.diving > 0 && !p.items.diving && !p.artifacts.length && !s.countdown) return { t: 'market', item: 'diving' };
    if (s.market.crown > 0) return { t: 'market', item: 'crown' };
    if (s.market.tokimodoshi > 0 && p.bag >= 3) return { t: 'market', item: 'tokimodoshi' };
    if (s.market.gofu > 0 && (p.dmg >= 1 || p.gold >= R.marketPrice + 3)) return { t: 'market', item: 'gofu' };
    if (!p.items.key && s.market.key > 0) return { t: 'market', item: 'key' };
  }
  // 歯車の部屋: 部品を使って回すと目的地へ近くなるなら回す（1手番2回まで）
  if (s.gears && (rotTried.get(ts) || 0) < 2) { const { opts } = rotateChoices(s, pid, true); if (opts.length && bestGear(s, pid, opts) >= 0) { rotTried.set(ts, (rotTried.get(ts) || 0) + 1); return { t: 'rotate' }; } }
  // 移動（足を先に使い切る）
  const { target, pl } = chooseTarget(s, pid);
  if (target != null && target !== p.room) {
    const e = firstStep(pl, target, p.room);
    if (e && canMove(s, pid, e).ok) {
      const hurt = Math.max(0, (e.t.mon || 0) - ts.sw);
      if (!(hurt && R.health - p.dmg <= hurt + 1)) return { t: 'move', tunnel: e.i };
    }
  }
  // 鉱脈を掘る（掘るとその手番は歩けないので、動き終わってから）
  { const rr = room(s, p.room); if (rr?.vein && s.veins?.[p.room] == null && ts.sk >= rr.vein.cost) return { t: 'mine' }; }
  // 雇う: 剣が足りないが金貨があるなら
  for (let i = 0; i < s.row.length; i++) { const id = s.row[i]; if (!id) continue; const c = card(s, id); if (c.hire && ts.sw < c.sw && p.gold >= c.hire.gold && !s.countdown) { const can = canBuy(s, pid, id, i); if (can.ok || /^剣が/.test(can.why)) return { t: 'hire', row: i }; } }
  // 竜鱗: あと1つで倒せる怪物・買える札があれば替える
  if (p.scales > 0) {
    for (let i = 0; i < s.row.length; i++) { const id = s.row[i]; if (!id) continue; const c = card(s, id);
      if (c.type === 'monster' && c.sw === ts.sw + 1) { ts.sw++; const ok = canBuy(s, pid, id, i).ok; ts.sw--; if (ok) return { t: 'spendScale', as: 'sw' }; }
      if (c.type === 'card' && cardValue(s, id, p) >= 2.2) { ts.sk++; const ok = canBuy(s, pid, id, i).ok; ts.sk--; if (ok && !canBuy(s, pid, id, i).ok) return { t: 'spendScale', as: 'sk' }; } }
  }
  // 怪物退治
  let bm = null, bmv = 0;
  s.row.forEach((id, i) => { if (!id) return; const c = card(s, id); if (c.type === 'monster' && canBuy(s, pid, id, i).ok) { const v = c.sw + 1 + (c.danger || 0) * 2; if (v > bmv) { bmv = v; bm = { t: 'buy', row: i }; } } });
  if (bm) return bm;
  // 購入
  let best = null, bv = 0.8;
  s.row.forEach((id, i) => {
    if (!id) return; const c = card(s, id);
    if (c.type === 'monster' || !canBuy(s, pid, id, i).ok) return;
    let v = c.type === 'device' ? deviceValue(s, pid, c) : cardValue(s, id, p) + c.cost * 0.25;
    if (v > bv) { bv = v; best = { t: 'buy', row: i }; }
  });
  for (const [id, n] of Object.entries(s.reserve)) {
    if (!(n > 0)) continue; const c = card(s, id);
    if (c.type === 'monster') continue;
    if (!canBuy(s, pid, id).ok) continue;
    const v = (c.type === 'device' ? deviceValue(s, pid, c) : cardValue(s, id, p)) + c.cost * 0.2 - 0.3;
    if (v > bv) { bv = v; best = { t: 'buy', res: id }; }
  }
  // 常設の怪物: 倒せるなかで金貨の多いもの（深層の岩喰い鬼など）。報酬が金貨3以上なら買い物より先に
  const gdOf = id => (card(s, id).reward || []).reduce((a, o) => a + (o.gd || 0), 0);
  // 石の番兵（古猿の密林）
  if (s.guard?.length && s.reserve.banpei > 0 && canBuy(s, pid, 'banpei').ok) return { t: 'buy', res: 'banpei' };
  // 墓守の王: 呪いが2つ以上あれば剣3で解く
  if ((p.curses || 0) >= 2 && s.reserve.boshu2 > 0 && canBuy(s, pid, 'boshu2').ok) return { t: 'buy', res: 'boshu2' };
  const mons = Object.keys(s.reserve).filter(id => card(s, id).type === 'monster' && s.reserve[id] > 0 && canBuy(s, pid, id).ok).sort((a, b) => gdOf(b) - gdOf(a));
  if (mons.length && (gdOf(mons[0]) >= 3 || !best)) return { t: 'buy', res: mons[0] };
  if (best) return best;
  // 水没した部屋で手番を始めたら、終わる前に乾いた部屋へ出る（潮騒の洞窟）
  if (ts.wet && room(s, p.room)?.flooded) {
    const e = exits(s, p.room).filter(x => x.to !== 0 && !room(s, x.to)?.flooded && canMove(s, pid, x).ok && !((x.t.mon || 0) > ts.sw))[0];
    if (e) return { t: 'move', tunnel: e.i };
  }
  return { t: 'end' };
}
function deviceValue(s, pid, c) {
  const p = s.players[pid];
  let v = 0;
  for (const o of c.reward || []) {
    if (o.heal) v += Math.min(o.heal, p.dmg) * 2;
    if (o.cl) v += o.cl < 0 ? Math.min(-o.cl, p.clank) * 0.8 : -o.cl * 0.3;
    if (o.gd) v += o.gd * 0.9;
    if (o.rage) v += 1.5;
    if (o.tele) v += 1;
    if (o.draw) v += 1.2;
    if (o.bt) v += o.bt * 1.1;
    if (o.sk) v += o.sk * 0.8;
    if (o.choose || o.trash || o.replaceRow || o.takeAdjacentSecret) v += 0.8;
    if (o.dragonCubesBack) v += o.dragonCubesBack * 0.2;
    if (o.pick) v += o.pick * 0.9;
    if (o.sw) v += o.sw * (s.row.some(id => id && card(s, id).type === 'monster') || Object.keys(s.reserve).some(id => card(s, id).type === 'monster' && card(s, id).deepOnly && isDeep(s, p.room)) ? 0.9 : 0.3);
    if (o.ghostOut) v += Math.min(o.ghostOut, s.ghosts || 0) * 2.2;
    if (o.curse) v -= o.curse * 1.8;
    if (o.uncurse) v += Math.min(o.uncurse, p.curses || 0) * 1.8;
    if (o.gainCard) v += 5;
  }
  return v;
}
// 歯車の向きを試して、目的地までの道がいちばん縮むもの（足1.5以上縮まなければ -1）
function bestGear(s, pid, opts) {
  const { target } = chooseTarget(s, pid); if (target == null) return -1;
  const base = plan(s, pid).dist.get(target) ?? 1e9;
  let bi = -1, bd = base - 1.5;
  opts.forEach((o, i) => { const sg = o.find(x => x.setGear)?.setGear; if (!sg) return; const old = s.gears[sg.room]; s.gears[sg.room] = sg.r; const d = plan(s, pid).dist.get(target) ?? 1e9; s.gears[sg.room] = old; if (d < bd) { bd = d; bi = i; } });
  return bi;
}
function distFrom(s, pid, from, target) {
  const p = s.players[pid];
  const save = p.room; p.room = from;
  const pl = plan(s, pid);
  p.room = save;
  return pl.dist.get(target) ?? 1e9;
}
