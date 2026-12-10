// ゲームエンジン（DOM非依存）。状態 s は JSON にできる純データ。
// dispatch(s, pid, action) で進める。入力待ちは s.pend、演出イベントは s.fx。
import { compose } from './packs/index.js';

const cache = new Map();
export function defs(s) {
  const k = s.packs.join(',') + '|' + s.mapId;
  if (!cache.has(k)) cache.set(k, compose(s.packs, s.mapId));
  return cache.get(k);
}
export const card = (s, id) => defs(s).cards[id];

// ---------------- 乱数（状態に保存） ----------------
function rnd(s) {
  let t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---------------- 準備 ----------------
export function newGame({ players, packs = [], mapId = 'ryukutsu', seed = Date.now() }) {
  const s = {
    v: 1, packs: ['base', ...packs.filter(p => p !== 'base')], mapId, rng: seed >>> 0,
    players: [], turn: 0, round: 1, pend: null, fx: [], log: [], over: false, result: null, seq: 0,
  };
  const D = defs(s), R = D.rules, M = D.map;
  s.mapId = M.id;
  s.players = players.map((p, i) => ({
    name: p.name, color: i, cpu: !!p.cpu, room: M.start,
    deck: [], hand: [], discard: [], play: [], trashed: [],
    dmg: 0, bag: 0, clank: 0, artifacts: [], items: { key: 0, bag: 0 }, crowns: [], gold: 0,
    secrets: [], vpTokens: [], took: {}, status: 'in', deep: false, order: 0,
  }));
  s.players.forEach(p => {
    for (const [cid, n] of D.starter) for (let i = 0; i < n; i++) p.deck.push(cid);
    shuffle(s, p.deck);
  });
  // ダンジョン
  s.deck = shuffle(s, D.deck.slice());
  s.ddiscard = [];
  s.row = Array(R.rowSize).fill(null);
  s.reserve = Object.fromEntries(D.reserve.map(r => [r.card, r.count]));
  s.market = Object.fromEntries(D.market.map(m => [m.id, m.count]));
  s.dragon = R.dragonCubes;            // 袋の中の竜の黒玉
  s.dragonOut = 0;
  s.rage = R.rageStart[players.length] ?? 0;
  s.countdown = null;                  // { by, step }
  // 部屋
  const pool = { small: [], big: [] };
  for (const k of ['small', 'big']) for (const t of D.secrets[k]) for (let i = 0; i < t.count; i++) pool[k].push(t.id);
  shuffle(s, pool.small); shuffle(s, pool.big);
  s.rooms = {};
  const per = Math.max(2, Math.min(players.length, 3));
  for (const r of M.rooms) {
    const o = { artifact: r.artifact || null, secrets: [] };
    if (r.secret) for (let i = 0; i < per && pool[r.secret].length; i++) o.secrets.push(pool[r.secret].pop());
    s.rooms[r.id] = o;
  }
  // 最初の列（初回は竜の紋章があっても襲わない・登場効果なし）
  for (let i = 0; i < R.rowSize; i++) s.row[i] = drawDungeon(s);
  s.players.forEach(p => drawCards(s, p, R.handSize));
  s.turn = 0;
  startTurn(s);
  return s;
}

function drawDungeon(s) {
  if (!s.deck.length) { if (!s.ddiscard.length) return null; s.deck = shuffle(s, s.ddiscard); s.ddiscard = []; }
  return s.deck.pop();
}
function drawCards(s, p, n) {
  let got = 0;
  for (let i = 0; i < n; i++) {
    if (!p.deck.length) { if (!p.discard.length) break; p.deck = shuffle(s, p.discard); p.discard = []; }
    p.hand.push(p.deck.pop()); got++;
  }
  return got;
}

// ---------------- 便利関数 ----------------
export const room = (s, id) => defs(s).map.rooms.find(r => r.id === id);
export function supply(s, p) { return defs(s).rules.cubesPerPlayer - p.dmg - p.clank - p.bag; }
export function capacity(p) { return 1 + p.items.bag; }
function log(s, t) { s.log.push(t); if (s.log.length > 80) s.log.shift(); }
function fx(s, e) { s.fx.push(e); }
const pn = (s, i) => s.players[i].name;
export function isDeep(s, roomId) { return !!room(s, roomId)?.deep; }

// 部屋からの通路一覧（通れるかどうかは別）
export function exits(s, roomId) {
  const M = defs(s).map, out = [];
  M.tunnels.forEach((t, i) => {
    if (t.a === roomId) out.push({ i, to: t.b, t });
    else if (t.b === roomId && !t.oneway) out.push({ i, to: t.a, t });
  });
  if (roomId === M.start) out.push({ i: -1, to: 0, t: { a: M.start, b: 0 } }); // 地上へ
  return out;
}
export function adjacent(s, roomId) { // 瞬間移動の候補（向き・鍵は無視、地上は除く）
  const M = defs(s).map, set = new Set();
  for (const t of M.tunnels) { if (t.a === roomId) set.add(t.b); if (t.b === roomId) set.add(t.a); }
  return [...set];
}
export function moveCost(t) { return 1 + (t.foot || 0); }
export function canMove(s, pid, e) {
  const p = s.players[pid], ts = s.ts;
  if (ts.crystal) return { ok: false, why: '水晶洞で足止め中' };
  if (e.t.lock && !p.items.key) return { ok: false, why: '合鍵が必要' };
  if (e.to === 0 && !p.artifacts.length) return { ok: false, why: '秘宝がないと地上に戻れない' };
  if (ts.bt < moveCost(e.t)) return { ok: false, why: `足が${moveCost(e.t)}必要` };
  return { ok: true };
}

// ---------------- 手番 ----------------
function startTurn(s) {
  const R = defs(s).rules;
  for (let guard = 0; guard < 10; guard++) {
    if (s.over) return;
    const p = s.players[s.turn];
    s.ts = { sk: 0, sw: 0, bt: 0, neg: 0, crystal: false, bought: 0 };
    if (p.status === 'in') { fx(s, { k: 'turn', pid: s.turn }); return; }
    // ダンジョンにいない人の手番: カウントダウンを進める
    if (s.countdown && s.countdown.by === s.turn) {
      const extra = R.countdown[s.countdown.step];
      s.countdown.step++;
      fx(s, { k: 'countdown', step: s.countdown.step, extra });
      if (extra == null) { log(s, '時間切れ！ 竜が目を覚まし、竜窟が崩れはじめた'); return endGame(s, true); }
      log(s, `カウントダウン ${s.countdown.step}: 竜が荒れ狂う（+${extra}）`);
      dragonAttack(s, extra);
      if (s.over) return;
    }
    nextPlayer(s);
  }
}
function nextPlayer(s) {
  const n = s.players.length;
  if (s.players.every(p => p.status !== 'in')) return endGame(s, false);
  s.turn = (s.turn + 1) % n;
  if (s.turn === 0) s.round++;
}

// 物音
function addClank(s, pid, n) {
  const p = s.players[pid], ts = s.turn === pid ? s.ts : null;
  if (n < 0) {
    let k = -n;
    const take = Math.min(k, p.clank); p.clank -= take; k -= take;
    if (k > 0 && ts) ts.neg += k;
    if (take) fx(s, { k: 'clank', pid, n: -take });
    return;
  }
  if (ts && ts.neg > 0) { const c = Math.min(ts.neg, n); ts.neg -= c; n -= c; }
  n = Math.min(n, supply(s, p));
  if (n <= 0) return;
  p.clank += n;
  fx(s, { k: 'clank', pid, n });
}
function damage(s, pid, n, why) {
  const p = s.players[pid];
  if (p.status !== 'in') return;
  n = Math.min(n, Math.max(0, supply(s, p)));
  p.dmg += n;
  fx(s, { k: 'dmg', pid, n, why });
  if (p.dmg >= defs(s).rules.health) knockout(s, pid);
}
function knockout(s, pid) {
  const p = s.players[pid];
  p.status = 'out'; p.deep = isDeep(s, p.room);
  p.clank = 0;
  log(s, `${p.name} は力尽きた${p.deep ? '（深層のため得点なし）' : '（浅い層なので村人に救出された）'}`);
  fx(s, { k: 'ko', pid, deep: p.deep });
  if (!s.countdown) s.countdown = { by: pid, step: 0 };
  if (s.pend?.pid === pid) s.pend = null;
}
function heal(s, pid, n) { const p = s.players[pid]; const h = Math.min(n, p.dmg); p.dmg -= h; if (h) fx(s, { k: 'heal', pid, n: h }); }
function rage(s, n) {
  const R = defs(s).rules;
  s.rage = Math.max(0, Math.min(R.rageTrack.length - 1, s.rage + n));
  fx(s, { k: 'rage', v: s.rage, d: n });
}

// 竜の襲撃
export function dragonAttack(s, extra = 0) {
  const R = defs(s).rules;
  // 物音エリアの玉を袋へ
  s.players.forEach(p => { p.bag += p.clank; p.clank = 0; });
  const n = R.rageTrack[s.rage] + extra;
  const draws = [];
  for (let i = 0; i < n; i++) {
    const tot = s.dragon + s.players.reduce((a, p) => a + p.bag, 0);
    if (!tot) break;
    let r = Math.floor(rnd(s) * tot);
    if (r < s.dragon) { s.dragon--; s.dragonOut++; draws.push(-1); continue; }
    r -= s.dragon;
    for (let j = 0; j < s.players.length; j++) {
      const p = s.players[j];
      if (r < p.bag) { p.bag--; draws.push(j); break; }
      r -= p.bag;
    }
  }
  fx(s, { k: 'dragon', n, draws });
  log(s, `竜の襲撃！ ${n}個引いた → ${draws.map(d => d < 0 ? '黒' : pn(s, d)).join('・') || 'なし'}`);
  for (const d of draws) if (d >= 0) { if (s.players[d].status === 'in') damage(s, d, 1, 'dragon'); }
}

// ---------------- 効果の実行 ----------------
function cond(s, pid, c, self) {
  const p = s.players[pid];
  switch (c) {
    case 'companion': { let n = 0; for (const id of p.play) if (card(s, id).tags?.includes('companion')) n++; return n >= 2 || (n >= 1 && !card(s, self)?.tags?.includes('companion')); }
    case 'gem': { let n = 0; for (const id of p.play) if (card(s, id).tags?.includes('gem')) n++; return n >= 2; }
    case 'artifact': return p.artifacts.length > 0;
    case 'deep': return isDeep(s, p.room);
    case 'key': return p.items.key > 0;
  }
  return false;
}
// ops を順に実行。選択が必要になったら s.pend を作り、残りを pend.rest に預ける
function run(s, pid, ops, src) {
  const p = s.players[pid], ts = s.ts;
  for (let i = 0; i < ops.length; i++) {
    const o = ops[i];
    if (p.status !== 'in') return;
    if (o.sk) ts.sk += o.sk;
    if (o.sw) ts.sw += o.sw;
    if (o.bt) ts.bt += o.bt;
    if (o.gd) { p.gold += o.gd; fx(s, { k: 'gold', pid, n: o.gd }); }
    if (o.cl) addClank(s, pid, o.cl);
    if (o.allCl) s.players.forEach((q, j) => { if (q.status === 'in') addClank(s, j, o.allCl); });
    if (o.heal) heal(s, pid, o.heal);
    if (o.dmg) damage(s, pid, o.dmg, 'card');
    if (o.rage) rage(s, o.rage);
    if (o.draw) drawCards(s, p, o.draw);
    if (o.if) { const r = cond(s, pid, o.if, src) ? o.then : (o.else || []); ops = [...ops.slice(0, i + 1), ...r, ...ops.slice(i + 1)]; }
    const rest = ops.slice(i + 1);
    if (o.choose) { s.pend = { pid, kind: 'choose', opts: o.choose, rest, src }; return; }
    if (o.tele) {
      const to = adjacent(s, p.room);
      if (to.length) { s.pend = { pid, kind: 'tele', to, rest, src }; return; }
    }
    if (o.trash) {
      if (p.hand.length + p.discard.length) { s.pend = { pid, kind: 'trash', rest, src, optional: true }; return; }
    }
  }
}
function continueRest(s, pend) { if (pend.rest?.length) run(s, pend.pid, pend.rest, pend.src); }

// ---------------- 部屋に入る ----------------
function enterRoom(s, pid, to, how) {
  const p = s.players[pid], from = p.room;
  p.room = to;
  fx(s, { k: 'move', pid, from, to, how });
  if (to === 0) { escape(s, pid); return; }
  const r = room(s, to), st = s.rooms[to];
  if (r.crystal && how === 'walk') s.ts.crystal = true;
  // 秘密
  if (st.secrets.length && !p.took[to]) {
    p.took[to] = 1;
    const id = st.secrets.pop();
    takeSecret(s, pid, id);
  }
  // 秘宝
  if (st.artifact && p.artifacts.length < capacity(p)) {
    s.pend = { pid, kind: 'artifact', room: to, v: st.artifact };
  }
}
function secretDef(s, id) { const D = defs(s); return [...D.secrets.small, ...D.secrets.big].find(x => x.id === id); }
function takeSecret(s, pid, id) {
  const p = s.players[pid], d = secretDef(s, id);
  fx(s, { k: 'secret', pid, id, name: d.name });
  log(s, `${p.name} は「${d.name}」を見つけた`);
  if (d.vp) p.vpTokens.push({ id, vp: d.vp });
  if (d.rage) rage(s, d.rage);
  if (d.keep) p.secrets.push(id);
  else if (d.use) run(s, pid, d.use);
}
function escape(s, pid) {
  const p = s.players[pid];
  p.status = 'escaped';
  p.order = s.players.filter(q => q.status === 'escaped').length;
  p.clank = 0;
  log(s, `${p.name} が秘宝を抱えて地上へ脱出した！`);
  fx(s, { k: 'escape', pid });
  if (!s.countdown) s.countdown = { by: pid, step: 0 };
}

// ---------------- 行動 ----------------
export function legalEnd(s, pid) { return !s.pend && s.turn === pid && s.players[pid].hand.length === 0; }

export function dispatch(s, pid, a) {
  s.fx = [];
  if (s.over) return { err: '終了しています' };
  const r = act(s, pid, a);
  if (r?.err) return r;
  // 手番中に力尽きた／脱出したら、その場で手番を終える
  const cur = s.players[s.turn];
  if (!s.over && cur.status !== 'in' && (!s.pend || s.pend.pid !== s.turn)) { s.pend = null; endTurn(s); }
  s.seq++;
  return { ok: true };
}

function act(s, pid, a) {
  const p = s.players[pid], D = defs(s), R = D.rules, ts = s.ts;
  // 入力待ちの解決
  if (s.pend) {
    const pd = s.pend;
    if (pd.pid !== pid) return { err: 'あなたの番ではありません' };
    switch (pd.kind) {
      case 'choose': {
        const o = pd.opts[a.i]; if (!o) return { err: '選択肢がない' };
        s.pend = null; run(s, pid, [...o, ...pd.rest], pd.src); return;
      }
      case 'tele': {
        if (a.skip) { s.pend = null; continueRest(s, pd); return; }
        if (!pd.to.includes(a.room)) return { err: '行けない部屋' };
        s.pend = null; enterRoom(s, pid, a.room, 'tele');
        if (!s.pend) continueRest(s, pd); else s.pend.after = pd.rest;
        return;
      }
      case 'trash': {
        if (a.skip) { s.pend = null; continueRest(s, pd); return; }
        const zone = a.zone === 'hand' ? p.hand : p.discard;
        if (a.i == null || zone[a.i] == null) return { err: 'カードがない' };
        const [c] = zone.splice(a.i, 1); p.trashed.push(c);
        fx(s, { k: 'trash', pid, card: c }); log(s, `${p.name} は「${card(s, c).name}」を除外した`);
        s.pend = null; continueRest(s, pd); return;
      }
      case 'artifact': {
        s.pend = null;
        if (a.take) {
          const st = s.rooms[pd.room];
          p.artifacts.push(st.artifact); st.artifact = null;
          log(s, `${p.name} は秘宝（${pd.v}点）を手に入れた！ 竜の怒りが高まる`);
          fx(s, { k: 'artifact', pid, room: pd.room, v: pd.v });
          rage(s, 1);
        }
        if (pd.after?.length) run(s, pid, pd.after);
        return;
      }
    }
    return { err: '不明な入力' };
  }
  if (s.turn !== pid) return { err: 'あなたの番ではありません' };
  if (p.status !== 'in') return { err: 'ダンジョンにいません' };

  switch (a.t) {
    case 'play': {
      const i = a.i ?? 0;
      if (p.hand[i] == null) return { err: 'カードがない' };
      const [c] = p.hand.splice(i, 1);
      p.play.push(c);
      fx(s, { k: 'play', pid, card: c });
      run(s, pid, card(s, c).play || [], c);
      return;
    }
    case 'playAll': {
      while (p.hand.length && !s.pend && p.status === 'in') { const c = p.hand.shift(); p.play.push(c); fx(s, { k: 'play', pid, card: c }); run(s, pid, card(s, c).play || [], c); }
      return;
    }
    case 'buy': { // 列（a.row）か常設（a.res）
      const id = a.row != null ? s.row[a.row] : a.res;
      if (!id) return { err: 'カードがない' };
      if (a.res && !(s.reserve[id] > 0)) return { err: '売り切れ' };
      const c = card(s, id);
      if (c.type === 'monster') {
        if (ts.sw < c.sw) return { err: `剣が${c.sw}必要` };
        ts.sw -= c.sw;
        if (a.row != null) { s.row[a.row] = null; s.ddiscard.push(id); }
        fx(s, { k: 'fight', pid, card: id, row: a.row, res: a.res });
        log(s, `${p.name} は「${c.name}」を倒した`);
        run(s, pid, c.reward || [], id);
        return;
      }
      if (ts.sk < c.cost) return { err: `技が${c.cost}必要` };
      ts.sk -= c.cost;
      if (a.row != null) s.row[a.row] = null; else s.reserve[id]--;
      if (c.type === 'device') {
        s.ddiscard.push(id);
        fx(s, { k: 'device', pid, card: id, row: a.row });
        log(s, `${p.name} は「${c.name}」を使った`);
        run(s, pid, c.reward || [], id);
      } else {
        p.discard.push(id); ts.bought++;
        fx(s, { k: 'buy', pid, card: id, row: a.row, res: a.res });
        log(s, `${p.name} は「${c.name}」を手に入れた`);
        if (c.onBuy) run(s, pid, c.onBuy, id);
      }
      return;
    }
    case 'move': {
      const e = exits(s, p.room).find(x => x.i === a.tunnel);
      if (!e) return { err: 'その通路はない' };
      const ok = canMove(s, pid, e); if (!ok.ok) return { err: ok.why };
      ts.bt -= moveCost(e.t);
      if (e.t.mon) {
        const pay = Math.min(ts.sw, e.t.mon), hurt = e.t.mon - pay;
        ts.sw -= pay;
        fx(s, { k: 'tunnelMon', pid, tunnel: a.tunnel, pay, hurt });
        if (hurt) damage(s, pid, hurt, 'monster');
        if (p.status !== 'in') return;
      }
      enterRoom(s, pid, e.to, 'walk');
      return;
    }
    case 'market': {
      if (!room(s, p.room)?.market) return { err: 'ここに市場はない' };
      const m = D.market.find(x => x.id === a.item);
      if (!m || !(s.market[m.id] > 0)) return { err: '売り切れ' };
      if (p.gold < R.marketPrice) return { err: `金貨が${R.marketPrice}必要` };
      p.gold -= R.marketPrice; s.market[m.id]--;
      if (m.id === 'crown') { const k = m.count - s.market[m.id] - 1; p.crowns.push(m.vp[k] ?? m.vp[m.vp.length - 1]); }
      else p.items[m.id] = (p.items[m.id] || 0) + 1;
      fx(s, { k: 'market', pid, item: m.id });
      log(s, `${p.name} は市場で「${m.name}」を買った`);
      return;
    }
    case 'secret': { // 取っておいた秘密を使う
      const j = p.secrets.indexOf(a.id); if (j < 0) return { err: 'もっていない' };
      p.secrets.splice(j, 1);
      const d = secretDef(s, a.id);
      fx(s, { k: 'useSecret', pid, id: a.id });
      run(s, pid, d.use || []);
      return;
    }
    case 'end': {
      if (p.hand.length) return { err: '手札を全部出してから終了' };
      endTurn(s);
      return;
    }
  }
  return { err: '不明な行動' };
}

function endTurn(s) {
  const D = defs(s), R = D.rules, pid = s.turn, p = s.players[pid];
  // 列の補充
  const fresh = [];
  for (let i = 0; i < s.row.length; i++) if (s.row[i] == null) { const c = drawDungeon(s); s.row[i] = c; if (c) fresh.push({ i, c }); }
  if (fresh.length) fx(s, { k: 'refill', cards: fresh });
  for (const f of fresh) {
    const c = card(s, f.c);
    if (c.arrive) { fx(s, { k: 'arrive', card: f.c, i: f.i }); log(s, `「${c.name}」が現れた！`); run(s, pid, c.arrive, f.c); }
  }
  if (fresh.some(f => card(s, f.c).fire) && !s.over) dragonAttack(s, 0);
  // 片付け
  if (p.status === 'in') {
    p.discard.push(...p.play, ...p.hand); p.play = []; p.hand = [];
    drawCards(s, p, R.handSize);
  } else { p.discard.push(...p.play, ...p.hand); p.play = []; p.hand = []; }
  s.pend = null;
  if (s.over) return;
  nextPlayer(s);
  startTurn(s);
}

// ---------------- 終了・得点 ----------------
export function score(s, i) {
  const p = s.players[i], D = defs(s), R = D.rules;
  const cards = [...p.deck, ...p.hand, ...p.discard, ...p.play];
  const b = {
    artifacts: p.artifacts.reduce((a, v) => a + v, 0),
    cards: cards.reduce((a, id) => a + (card(s, id).vp || 0), 0),
    gold: p.gold * R.goldVp,
    tokens: p.vpTokens.reduce((a, t) => a + t.vp, 0),
    crowns: p.crowns.reduce((a, v) => a + v, 0),
    escape: p.status === 'escaped' ? R.escapeBonus : 0,
  };
  let total = Object.values(b).reduce((a, v) => a + v, 0);
  if (p.status === 'out' && p.deep) total = 0;
  return { ...b, total, zero: p.status === 'out' && p.deep };
}
function endGame(s, timeUp) {
  if (timeUp) s.players.forEach((p, i) => { if (p.status === 'in') { p.status = 'out'; p.deep = isDeep(s, p.room); fx(s, { k: 'ko', pid: i, deep: p.deep }); } });
  s.over = true; s.pend = null;
  const sc = s.players.map((p, i) => ({ i, ...score(s, i) }));
  const rank = sc.slice().sort((a, b) => b.total - a.total || b.artifacts - a.artifacts);
  s.result = { scores: sc, rank: rank.map(r => r.i) };
  fx(s, { k: 'end' });
  log(s, `ゲーム終了！ 1位は ${s.players[rank[0].i].name}（${rank[0].total}点）`);
}

// ---------------- 送信用に伏せる ----------------
export function maskFor(s, pid) {
  const o = JSON.parse(JSON.stringify(s));
  o.players.forEach((p, i) => {
    p.deckN = p.deck.length; p.deck = i === pid ? p.deck.slice().sort() : [];
    if (i !== pid) { p.handN = p.hand.length; p.hand = []; }
  });
  o.deckN = o.deck.length; o.deck = [];
  o.rng = 0;
  for (const r of Object.values(o.rooms)) { r.secretN = r.secrets.length; r.secrets = r.secrets.map(() => '?'); }
  return o;
}

// 秘密の種類（大／小）を返す（UI用）
export { secretDef };
