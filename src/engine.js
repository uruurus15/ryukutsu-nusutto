// ゲームエンジン（DOM非依存）。状態 s は JSON にできる純データ。
// dispatch(s, pid, action) で進める。入力待ちは s.pend、演出イベントは s.fx。
import { compose, mapPack, MAP_GEN } from './packs/index.js';

const cache = new Map();
export function defs(s) {
  const k = s.packs.join(',') + '|' + s.mapId;
  if (!cache.has(k)) { if (cache.size > 30) cache.clear(); cache.set(k, compose(s.packs, s.mapId)); }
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
export function newGame({ players, packs = [], mapId = 'random', seed = Date.now(), shuffleOrder = true }) {
  if (MAP_GEN[mapId]) mapId = mapId + ':' + ((Math.imul(seed >>> 0, 2654435761) ^ 0x5bd1e995) >>> 0);
  // 地図が決める拡張（地下墓地なら「亡者の地下墓地」）は必ず入れる
  const mp = mapPack(mapId); if (mp && !packs.includes(mp)) packs = [...packs, mp];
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
    picks: M.catacomb ? (R.picksStart || 0) : 0, shrines: [],
  }));
  // 地下墓地の仕掛け
  s.ghosts = 0; s.openLocks = {};
  if (M.catacomb) { s.idols = R.idols || 0; s.tomes = R.tomes || 0; s.prisoners = []; s.revealed = {}; }
  // 手番の順: 開始時にシャッフルして、ゲーム中は変えない（s.turn はプレイヤー番号のまま）
  s.order = s.players.map((_, i) => i);
  if (shuffleOrder) shuffle(s, s.order);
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
  if (M.catacomb) { for (const t of D.secrets.prisoner || []) for (let i = 0; i < t.count; i++) s.prisoners.push(t.id); shuffle(s, s.prisoners); }
  s.rooms = {};
  const per = 1; // 秘密は1部屋に1個（早い者勝ち）
  for (const r of M.rooms) {
    const o = { artifact: r.artifact || null, secrets: [] };
    if (r.secret) for (let i = 0; i < per && pool[r.secret].length; i++) o.secrets.push(pool[r.secret].pop());
    s.rooms[r.id] = o;
  }
  if (M.catacomb) s.bigPool = pool.big; // 宝箱から出る大きな秘密
  revealAround(s, M.start, 1);
  // 最初の列（初回は竜の紋章があっても襲わない・登場効果なし）
  const aside = [];
  for (let i = 0; i < R.rowSize; i++) { let c = drawDungeon(s); while (c && card(s, c).noStart) { aside.push(c); c = drawDungeon(s); } s.row[i] = c; }
  if (aside.length) { s.deck.push(...aside); shuffle(s, s.deck); }
  s.players.forEach(p => drawCards(s, p, R.handSize));
  s.turn = s.order[0];
  startTurn(s);
  // 3・4番手のボーナス: 4番手から順に、開始ボーナスの秘密を1つずつ選ぶ（選ばれたものは残りから消える）
  const pickers = s.order.slice(2).reverse();
  if ((R.startBonus || []).length && pickers.length) {
    s.pend = { pid: pickers[0], kind: 'bonus', opts: R.startBonus.slice(), next: pickers.slice(1) };
    log(s, `${s.players[pickers[0]].name}（${s.order.length}番手）が開始ボーナスを選んでいます`);
  }
  return s;
}

function drawDungeon(s) {
  if (!s.deck.length) { if (!s.ddiscard.length) return null; s.deck = shuffle(s, s.ddiscard); s.ddiscard = []; }
  return s.deck.pop();
}
function toBottom(s, a) { const b = a.filter(id => card(s, id)?.bottom); return b.length ? [...b, ...a.filter(id => !card(s, id)?.bottom)] : a; }
function drawCards(s, p, n) {
  let got = 0;
  for (let i = 0; i < n; i++) {
    if (!p.deck.length) { if (!p.discard.length) break; p.deck = toBottom(s, shuffle(s, p.discard)); p.discard = []; }
    p.hand.push(p.deck.pop()); got++;
  }
  return got;
}

// ---------------- 便利関数 ----------------
export const room = (s, id) => defs(s).map.rooms.find(r => r.id === id);
export function supply(s, p) { return defs(s).rules.cubesPerPlayer - p.dmg - p.clank - p.bag; }
export function capacity(p) { return 1 + p.items.bag; }
function log(s, t) { s.log.push(t); if (s.log.length > 80) s.log.shift(); }
// 本人にだけ中身を見せる記録: 「\u0001pid\u0001本人向け\u0001ほかの人向け」。maskFor と画面で logText を通す
function plog(s, pid, own, pub) { log(s, `\u0001${pid}\u0001${own}\u0001${pub}`); }
export function logText(t, me) { if (typeof t !== 'string' || t[0] !== '\u0001') return t; const [, pid, own, pub] = t.split('\u0001'); return +pid === me ? own : pub; }
// 秘密の種類（伏せたときの呼び名）
export function secretKind(s, id) { const D = defs(s); return D.secrets.big.some(x => x.id === id) ? '大きな秘密' : (D.secrets.prisoner || []).some(x => x.id === id) ? '囚人' : '小さな秘密'; }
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
  if (e.t.lock && !p.items.key && !s.openLocks?.[e.i] && !(p.picks > 0)) return { ok: false, why: s.revealed ? '合鍵か解錠針が必要' : '合鍵が必要' };
  if (e.t.blade && ts.sw < e.t.blade) return { ok: false, why: `剣が${e.t.blade}ないと通れない（剣は減らない）` };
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
    s.ts = { sk: 0, sw: 0, bt: 0, neg: 0, crystal: false, bought: 0, clankMade: 0, skPer: 0, skPerGiven: 0, goldBonus: 0, gemDiscount: 0, ignoreCrystal: false, ignoreMon: false };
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
  const order = s.order || s.players.map((_, i) => i);
  s.turn = order[(order.indexOf(s.turn) + 1) % n];
  if (s.turn === order[0]) s.round++;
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
  if (ts) { ts.clankMade += n; perClankSkill(s); }
}
// 「物音 n つにつき技+1」（skPerClank）: 物音が増えるたびに差分の技を足す
function perClankSkill(s) {
  const ts = s.ts; if (!ts.skPer) return;
  const want = Math.floor(ts.clankMade / ts.skPer);
  if (want > ts.skPerGiven) { ts.sk += want - ts.skPerGiven; ts.skPerGiven = want; }
}
function damage(s, pid, n, why) {
  const p = s.players[pid];
  if (p.status !== 'in') return;
  n = Math.min(n, Math.max(0, supply(s, p)), defs(s).rules.health - p.dmg);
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
  const danger = dangerCount(s);
  const n = R.rageTrack[s.rage] + extra + danger;
  const draws = [];
  for (let i = 0; i < n; i++) {
    const tot = s.dragon + (s.ghosts || 0) + s.players.reduce((a, p) => a + p.bag, 0);
    if (!tot) break;
    let r = Math.floor(rnd(s) * tot);
    if (r < s.dragon) { s.dragon--; s.dragonOut++; draws.push(-1); continue; }
    r -= s.dragon;
    if (r < (s.ghosts || 0)) { draws.push(-2); continue; } // 霊の玉は袋に戻る
    r -= s.ghosts || 0;
    for (let j = 0; j < s.players.length; j++) {
      const p = s.players[j];
      if (r < p.bag) { p.bag--; draws.push(j); break; }
      r -= p.bag;
    }
  }
  fx(s, { k: 'dragon', n, draws, danger });
  log(s, `竜の襲撃！ ${n}個引いた → ${draws.map(d => d === -1 ? '黒' : d === -2 ? '霊' : pn(s, d)).join('・') || 'なし'}`);
  for (const d of draws) {
    if (d >= 0) { if (s.players[d].status === 'in') damage(s, d, 1, 'dragon'); }
    else if (d === -2) s.players.forEach((q, j) => { if (q.status === 'in') damage(s, j, 1, 'ghost'); });
  }
}

// 列にある「危険」札の合計（竜の襲撃で引く玉が増える）
export function dangerCount(s) { return s.row.reduce((a, id) => a + (id ? card(s, id).danger || 0 : 0), 0); }

// ---------------- 購入の条件・費用 ----------------
export function costOf(s, pid, id) {
  const c = card(s, id), ts = s.ts;
  let cost = c.cost || 0;
  if (s.turn === pid && ts?.gemDiscount && c.tags?.includes('gem')) cost = Math.max(0, cost - ts.gemDiscount);
  return cost;
}
// 列からタダで取れる札（普通の札・仲間・宝石。深層・水晶洞の条件は満たす必要あり）
export function rowTakeable(s, pid) {
  const p = s.players[pid], out = [];
  s.row.forEach((id, i) => { if (!id) return; const c = card(s, id); if (c.type !== 'card') return; if (c.deepOnly && !isDeep(s, p.room)) return; if (c.crystalOnly && !room(s, p.room)?.crystal) return; out.push(i); });
  return out;
}
export function canBuy(s, pid, id) {
  const c = card(s, id), p = s.players[pid], ts = s.ts;
  if (c.deepOnly && !isDeep(s, p.room)) return { ok: false, why: '深層にいるときだけ' + (c.type === 'monster' ? '戦える' : '手に入る') };
  if (c.crystalOnly && !room(s, p.room)?.crystal) return { ok: false, why: '水晶洞にいるときだけ' + (c.type === 'monster' ? '戦える' : '手に入る') };
  if (c.type === 'monster') return ts.sw >= c.sw ? { ok: true } : { ok: false, why: `剣が${c.sw}必要` };
  const cost = costOf(s, pid, id);
  return ts.sk >= cost ? { ok: true, cost } : { ok: false, why: `技が${cost}必要` };
}

// ---------------- 効果の実行 ----------------
// 書きやすい別名 → 正式な効果名
function normalize(o) {
  if (o.trashBurgle) return { ...o, trashBurgle: undefined, trashCard: 'shinobi' };
  if (o.skPerClank2) return { ...o, skPerClank2: undefined, skPerClank: 2 };
  if (o.buyTomes) return { ...o, buyTomes: undefined, buyCard: { id: 'seiten', price: o.buyTomes[0], n: o.buyTomes[1] } };
  return o;
}
function cond(s, pid, c, self) {
  const p = s.players[pid];
  if (c.startsWith('item:')) return (p.items[c.slice(5)] || 0) > 0;
  if (c.startsWith('secret:')) { const id = c.slice(7); return p.secrets.includes(id) || p.vpTokens.some(t => t.id === id); }
  switch (c) {
    case 'crown': return p.crowns.length > 0;
    case 'escaped': return p.status === 'escaped';
    case 'companion': { let n = 0; for (const id of p.play) if (card(s, id).tags?.includes('companion')) n++; return n >= 2 || (n >= 1 && !card(s, self)?.tags?.includes('companion')); }
    case 'weapon': { let n = 0; for (const id of p.play) if (card(s, id).tags?.includes('weapon')) n++; return n >= 2 || (n >= 1 && !card(s, self)?.tags?.includes('weapon')); }
    case 'gem': { let n = 0; for (const id of p.play) if (card(s, id).tags?.includes('gem')) n++; return n >= 2; }
    case 'artifact': return p.artifacts.length > 0;
    case 'deep': return isDeep(s, p.room);
    case 'key': return p.items.key > 0;
    case 'shrines': return (p.shrines?.length || 0) >= 2;
    case 'ghost': return (s.ghosts || 0) > 0;
  }
  return false;
}
// ops を順に実行。選択が必要になったら s.pend を作り、残りを pend.rest に預ける
function run(s, pid, ops, src) {
  const p = s.players[pid], ts = s.ts;
  for (let i = 0; i < ops.length; i++) {
    const o = normalize(ops[i]);
    if (p.status !== 'in') return;
    if (o.sk) ts.sk += o.sk;
    if (o.sw) ts.sw += o.sw;
    if (o.bt) ts.bt += o.bt;
    if (o.gd) { const g = o.gd + (o.gd > 0 && s.turn === pid ? ts.goldBonus : 0); p.gold += g; fx(s, { k: 'gold', pid, n: g }); }
    if (o.goldBonus) ts.goldBonus += o.goldBonus;
    if (o.gemDiscount) ts.gemDiscount += o.gemDiscount;
    if (o.ignoreCrystal) { ts.ignoreCrystal = true; ts.crystal = false; }
    if (o.ignoreTunnelMonsters) ts.ignoreMon = true;
    if (o.skPerClank) { ts.skPer = o.skPerClank; perClankSkill(s); }
    if (o.cl) addClank(s, pid, o.cl);
    if (o.allCl) s.players.forEach((q, j) => { if (q.status === 'in') addClank(s, j, o.allCl); });
    if (o.othersCl) s.players.forEach((q, j) => { if (j !== pid && q.status === 'in') addClank(s, j, o.othersCl); });
    if (o.dragonCubesBack) { const k = Math.min(o.dragonCubesBack, s.dragonOut); s.dragon += k; s.dragonOut -= k; if (k) log(s, `竜の袋に黒玉が${k}個戻った`); }
    if (o.trashCard) {
      for (const zone of [p.play, p.discard]) {
        const j = zone.lastIndexOf(o.trashCard);
        if (j >= 0) { zone.splice(j, 1); p.trashed.push(o.trashCard); fx(s, { k: 'trash', pid, card: o.trashCard }); break; }
      }
    }
    if (o.buyCard) {
      const b = o.buyCard;
      if (p.gold >= b.price && s.reserve[b.id] > 0) {
        p.gold -= b.price;
        const n = Math.min(b.n || 1, s.reserve[b.id]);
        for (let k = 0; k < n; k++) { s.reserve[b.id]--; p.discard.push(b.id); }
        fx(s, { k: 'buy', pid, card: b.id, res: b.id });
        log(s, `${p.name} は金貨${b.price}で「${card(s, b.id).name}」を${n}枚手に入れた`);
      }
    }
    if (o.dragonAttack) { dragonAttack(s, 0); if (p.status !== 'in') return; }
    if (o.heal) heal(s, pid, o.heal);
    if (o.dmg) damage(s, pid, o.dmg, 'card');
    if (o.rage) rage(s, o.rage);
    if (o.draw) drawCards(s, p, o.draw);
    if (o.topDeck && src) { const j = p.discard.lastIndexOf(src); if (j >= 0) { p.discard.splice(j, 1); p.deck.push(src); log(s, `「${card(s, src).name}」を山札の一番上に置いた`); } }
    if (o.othersDmg) s.players.forEach((q, j) => { if (j !== pid && q.status === 'in') { log(s, `${q.name} は亡霊の呪いで傷ついた`); damage(s, j, o.othersDmg, 'ghost'); } });
    if (o.extraTurn) { if (s.inExtra) log(s, '追加の手番の中では、追加の手番は取れない'); else { ts.extraTurn = 1; fx(s, { k: 'extraNote', pid }); log(s, `${p.name} はこの手番のあと、もう一度手番を行う`); } }
    if (o.othersDraw) s.players.forEach((q, j) => { if (j !== pid && q.status === 'in') { const k = drawCards(s, q, o.othersDraw); if (k) fx(s, { k: 'othersDraw', pid: j, n: k }); } });
    if (o.endFire) { ts.endFire = (ts.endFire || 0) + o.endFire; fx(s, { k: 'endFire', pid, n: ts.endFire }); log(s, `この手番の終わりに竜が火を吐く（${ts.endFire}回）`); }
    if (o.medal) { for (let k = 0; k < o.medal; k++) p.vpTokens.push({ id: 'medal', vp: defs(s).rules.medalVp || 5 }); fx(s, { k: 'medal', pid }); log(s, `${p.name} は「剣聖の勲章」を手に入れた`); }
    if (o.altarUse) { const st = s.rooms[o.altarUse]; (st.altar ||= {})[pid] = 1; }
    if (o.pick) { p.picks = (p.picks || 0) + o.pick; fx(s, { k: 'pick', pid, n: o.pick }); }
    if (o.ghostOut) ghostOut(s, pid, o.ghostOut);
    if (o.addGhost) addGhost(s, o.addGhost);
    if (o.reveal) revealAround(s, p.room, o.reveal);
    if (o.if) { const r = cond(s, pid, o.if, src) ? o.then : (o.else || []); ops = [...ops.slice(0, i + 1), ...r, ...ops.slice(i + 1)]; }
    if (o.per) { const n = perCount(s, pid, o.per.tag, src); const r = []; for (let k = 0; k < n; k++) r.push(...o.per.ops); ops = [...ops.slice(0, i + 1), ...r, ...ops.slice(i + 1)]; }
    const rest = ops.slice(i + 1);
    if (o.choose) { s.pend = { pid, kind: 'choose', opts: o.choose, rest, src }; return; }
    if (o.tele) {
      const to = adjacent(s, p.room);
      if (to.length) { s.pend = { pid, kind: 'tele', to, rest, src }; return; }
    }
    if (o.trash) {
      if (p.hand.length + p.discard.length) { s.pend = { pid, kind: 'trash', rest, src, optional: true }; return; }
    }
    if (o.cycle) {
      if (p.hand.length) { s.pend = { pid, kind: 'cycle', rest, src }; return; }
    }
    if (o.takeRow) {
      const rows = rowTakeable(s, pid);
      if (rows.length) { s.pend = { pid, kind: 'takeRow', rows, rest, src }; return; }
      log(s, '列にタダで取れる札がない');
    }
    if (o.discardDraw) {
      if (p.hand.length) { s.pend = { pid, kind: 'discardDraw', n: o.discardDraw, rest, src }; return; }
    }
    if (o.replaceRow) {
      if (s.row.some(Boolean) && (s.deck.length || s.ddiscard.length)) { s.pend = { pid, kind: 'replaceRow', rest, src }; return; }
    }
    if (o.takeAdjacentSecret) {
      const to = adjacent(s, p.room).filter(r => s.rooms[r].secrets.length && !p.took[r]);
      if (to.length) { s.pend = { pid, kind: 'adjSecret', to, rest, src }; return; }
    }
  }
}
// 場にある tag の札の数（この札自身は数えない）
export function perCount(s, pid, tag, self) {
  const p = s.players[pid]; let n = 0;
  for (const id of p.play) if (card(s, id)?.tags?.includes(tag)) n++;
  if (self && card(s, self)?.tags?.includes(tag) && p.play.includes(self)) n--;
  return Math.max(0, n);
}
function continueRest(s, pend) { if (pend.rest?.length) run(s, pend.pid, pend.rest, pend.src); }

// ---------------- 部屋に入る ----------------
function enterRoom(s, pid, to, how) {
  const p = s.players[pid], from = p.room;
  p.room = to;
  fx(s, { k: 'move', pid, from, to, how });
  if (to === 0) { escape(s, pid); return; }
  const r = room(s, to), st = s.rooms[to];
  if (r.crystal && how === 'walk' && !s.ts.ignoreCrystal) s.ts.crystal = true;
  revealAround(s, to, 1);
  catacombRoom(s, pid, to);
  if (p.status !== 'in') return;
  altarRoom(s, pid, to);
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
function secretDef(s, id) { const D = defs(s); return [...D.secrets.small, ...D.secrets.big, ...(D.secrets.prisoner || [])].find(x => x.id === id); }

// ---------------- 地下墓地 ----------------
// 霧: 部屋 id から dist 歩以内（通路の向き・錠は無視）の部屋を見えるようにする。呪われた部屋が初めて見えたら霊の玉+1
function revealAround(s, id, dist) {
  if (!s.revealed) return;
  const seen = new Set([id]); let edge = [id];
  for (let k = 0; k < dist; k++) { const nx = []; for (const x of edge) for (const y of adjacent(s, x)) if (!seen.has(y)) { seen.add(y); nx.push(y); } edge = nx; }
  const fresh = [...seen].filter(x => !s.revealed[x]);
  if (!fresh.length) return;
  for (const x of fresh) s.revealed[x] = 1;
  fx(s, { k: 'reveal', rooms: fresh });
  for (const x of fresh) if (room(s, x)?.haunted) { log(s, `呪われた部屋（${room(s, x).name || x}）が見つかった`); addGhost(s, 1); }
}
function addGhost(s, n) {
  const max = defs(s).rules.ghostMax || 4, k = Math.max(0, Math.min(n, max - (s.ghosts || 0)));
  if (!k) return;
  s.ghosts = (s.ghosts || 0) + k;
  fx(s, { k: 'ghost', n: k, total: s.ghosts });
  log(s, `竜の袋に霊の玉が入った（${s.ghosts}つ）`);
}
function ghostOut(s, pid, n) {
  const k = Math.min(n, s.ghosts || 0); if (!k) return;
  s.ghosts -= k;
  fx(s, { k: 'ghost', n: -k, total: s.ghosts });
  const g = k * (defs(s).rules.ghostGold || 0);
  log(s, `${s.players[pid].name} は霊の玉を${k}つ祓った（残り${s.ghosts}）${g ? '・供養の金貨+' + g : ''}`);
  if (g) run(s, pid, [{ gd: g }]);
}
// 剣の祭壇: 剣を払える（この手番の剣が足りる）なら、3つから1つ選ぶ（やめてもよい。選んだら1人1部屋1回）
function altarRoom(s, pid, to) {
  const r = room(s, to), st = s.rooms[to], R = defs(s).rules, need = R.altarSw || 2;
  if (!r.altar || st.altar?.[pid] || s.turn !== pid || s.pend) return;
  if (s.ts.sw < need) { if (s.players[pid]) fx(s, { k: 'altarNo', pid, room: to, need }); return; }
  const pay = [{ sw: -need }, { altarUse: to }];
  s.pend = { pid, kind: 'choose', title: `剣の祭壇（剣${need}を払って1つ選ぶ）`, opts: [[...pay, { medal: 1 }], [...pay, { gd: 3 }, { heal: 1 }], [...pay, { cl: -3 }, { bt: 1 }], []], labels: [`「剣聖の勲章」${R.medalVp || 5}点`, '金貨3と体力1回復', '物音−3と足+1', 'やめる'], rest: [] };
}
// 部屋の仕掛け（祠・泉・祭壇・錠前の部屋）
function catacombRoom(s, pid, to) {
  const p = s.players[pid], r = room(s, to), st = s.rooms[to], ts = s.ts, R = defs(s).rules;
  if (!r) return;
  if (r.shrine && !p.shrines.includes(to)) {
    p.shrines.push(to);
    const g = p.shrines.length;
    p.gold += g;
    fx(s, { k: 'shrine', pid, room: to, n: g }); fx(s, { k: 'gold', pid, n: g });
    log(s, `${p.name} は灯籠の祠に印を置いた（${g}つ目・金貨+${g}）`);
  }
  if (r.spring && ts && !(ts.spring ||= {})[to] && p.dmg > 0) { ts.spring[to] = 1; heal(s, pid, 1); log(s, `${p.name} は癒しの泉で回復した`); }
  if (r.idol && ts && !ts.idol && s.idols > 0) {
    ts.idol = 1; s.idols--;
    p.vpTokens.push({ id: 'idol', vp: R.idolVp || 5 });
    fx(s, { k: 'idol', pid });
    log(s, `${p.name} は「黄金の蛙」を手に入れた（残り${s.idols}）`);
  }
  if (r.vault && !st.opened && (p.picks || 0) > 0) {
    p.picks--; st.opened = pid + 1;
    fx(s, { k: 'vault', pid, room: to, vault: r.vault });
    if (r.vault === 'chest') {
      log(s, `${p.name} は解錠針で宝箱を開けた`);
      const id = s.bigPool?.pop();
      if (id) takeSecret(s, pid, id); else run(s, pid, [{ gd: 5 }]);
    } else if (r.vault === 'library') {
      log(s, `${p.name} は解錠針で書庫を開け、「禁書の写本」を手に入れた`);
      if (s.tomes > 0) { s.tomes--; p.discard.push('kinsho'); fx(s, { k: 'buy', pid, card: 'kinsho', res: 'kinsho' }); }
    } else if (r.vault === 'cell') {
      log(s, `${p.name} は解錠針で牢を開け、囚人を助け出した`);
      for (let k = 0; k < 2 && s.prisoners?.length; k++) { takeSecret(s, pid, s.prisoners.pop()); if (p.status !== 'in') return; }
    }
  }
}
function takeSecret(s, pid, id) {
  const p = s.players[pid], d = secretDef(s, id);
  fx(s, { k: 'secret', pid, id, name: d.name });
  plog(s, pid, `${p.name} は「${d.name}」を見つけた`, `${p.name} は${secretKind(s, id)}を見つけた`);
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
      case 'bonus': { // 開始ボーナスの秘密を選ぶ
        const id = pd.opts[a.i]; if (!id) return { err: '選択肢がない' };
        const d = secretDef(s, id);
        s.pend = null;
        plog(s, pid, `${p.name} は開始ボーナスに「${d.name}」を選んだ`, `${p.name} は開始ボーナスの秘密を選んだ`);
        fx(s, { k: 'bonus', pid, id, name: d.name });
        if (d.keep) p.secrets.push(id); else if (d.use) run(s, pid, d.use);
        const rest = pd.opts.filter((_, i) => i !== a.i);
        if (pd.next.length) s.pend = { pid: pd.next[0], kind: 'bonus', opts: rest, next: pd.next.slice(1) };
        return;
      }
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
      case 'cycle': {
        const is = [...new Set(a.is || [])].filter(i => p.hand[i] != null).sort((x, y) => y - x);
        for (const i of is) { const [c] = p.hand.splice(i, 1); p.discard.push(c); }
        if (is.length) { const k = drawCards(s, p, is.length); log(s, `${p.name} は手札を${is.length}枚捨てて${k}枚引いた`); }
        s.pend = null; continueRest(s, pd); return;
      }
      case 'takeRow': {
        if (a.skip) { s.pend = null; continueRest(s, pd); return; }
        if (!pd.rows.includes(a.row) || !s.row[a.row] || !rowTakeable(s, pid).includes(a.row)) return { err: '選べない札' };
        const id = s.row[a.row]; s.row[a.row] = null; p.discard.push(id);
        fx(s, { k: 'buy', pid, card: id, row: a.row });
        log(s, `${p.name} は列の「${card(s, id).name}」をタダで手に入れた`);
        s.pend = null;
        const acq = card(s, id).acquire || card(s, id).onBuy;
        if (acq) run(s, pid, acq, id);
        if (!s.pend) continueRest(s, pd); return;
      }
      case 'discardDraw': {
        if (a.skip) { s.pend = null; continueRest(s, pd); return; }
        if (a.i == null || p.hand[a.i] == null) return { err: 'カードがない' };
        const [c] = p.hand.splice(a.i, 1); p.discard.push(c);
        log(s, `${p.name} は「${card(s, c).name}」を捨てて${pd.n}枚引いた`);
        drawCards(s, p, pd.n);
        s.pend = null; continueRest(s, pd); return;
      }
      case 'replaceRow': {
        if (a.skip) { s.pend = null; continueRest(s, pd); return; }
        if (a.row == null || !s.row[a.row]) return { err: 'カードがない' };
        const old = s.row[a.row]; s.ddiscard.push(old);
        s.row[a.row] = null;
        const c = drawDungeon(s); s.row[a.row] = c; // 入れ替えで出た札の竜の紋章・登場時効果は起きない
        fx(s, { k: 'replace', row: a.row, old, card: c });
        log(s, `${p.name} は列の「${card(s, old).name}」を入れ替えた`);
        s.pend = null; continueRest(s, pd); return;
      }
      case 'adjSecret': {
        if (a.skip) { s.pend = null; continueRest(s, pd); return; }
        if (!pd.to.includes(a.room)) return { err: '選べない部屋' };
        p.took[a.room] = 1;
        takeSecret(s, pid, s.rooms[a.room].secrets.pop());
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
    case 'playDeck': { // 山札にある「底へ行く札」を出す
      const j = p.deck.findIndex(id => id === a.id && card(s, id).bottom);
      if (j < 0) return { err: '山札にない' };
      const [c] = p.deck.splice(j, 1);
      p.play.push(c);
      fx(s, { k: 'play', pid, card: c });
      log(s, `${p.name} は山札から「${card(s, c).name}」を出した`);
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
      const can = canBuy(s, pid, id); if (!can.ok) return { err: can.why };
      if (c.type === 'monster') {
        ts.sw -= c.sw;
        if (a.row != null) { s.row[a.row] = null; s.ddiscard.push(id); }
        fx(s, { k: 'fight', pid, card: id, row: a.row, res: a.res });
        log(s, `${p.name} は「${c.name}」を倒した`);
        run(s, pid, c.reward || [], id);
        return;
      }
      ts.sk -= can.cost;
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
        const acq = c.acquire || c.onBuy; // 買った瞬間の効果
        if (acq) run(s, pid, acq, id);
      }
      return;
    }
    case 'move': {
      const e = exits(s, p.room).find(x => x.i === a.tunnel);
      if (!e) return { err: 'その通路はない' };
      const ok = canMove(s, pid, e); if (!ok.ok) return { err: ok.why };
      ts.bt -= moveCost(e.t);
      if (e.t.lock && !p.items.key && !(s.openLocks ||= {})[e.i]) { p.picks--; s.openLocks[e.i] = 1; fx(s, { k: 'pick', pid, n: -1 }); log(s, `${p.name} は解錠針で錠を開けた（以後は誰でも通れる）`); }
      if (e.t.mon && !ts.ignoreMon) {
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
  for (let k = 0; k < (s.ts?.endFire || 0) && !s.over; k++) { log(s, `${p.name} の札の代償: 竜が火を吐く！`); dragonAttack(s, 0); }
  // 片付け
  if (p.status === 'in') {
    p.discard.push(...p.play, ...p.hand); p.play = []; p.hand = [];
    drawCards(s, p, R.handSize);
  } else { p.discard.push(...p.play, ...p.hand); p.play = []; p.hand = []; }
  s.pend = null;
  if (s.over) return;
  if (s.ts?.extraTurn && p.status === 'in') { s.inExtra = true; fx(s, { k: 'extraTurn', pid }); log(s, `${p.name} の追加の手番`); startTurn(s); return; }
  s.inExtra = false;
  nextPlayer(s);
  startTurn(s);
}

// ---------------- 終了・得点 ----------------
// 条件付き得点（カードの vpRule）
//   { per: 'gold' | 'card:ID' | 'tag:TAG' | 'artifact' | 'secret', every: n, vp: m }  … n個につき m点
//   { if: '条件', vp: m }                                                           … 条件を満たせば m点
//   { set: ['秘密ID', ...], need: k, vp: m }                                          … 挙げた秘密のうち k種類持っていれば m点
export function vpRule(s, i, r, cards) {
  if (!r) return 0;
  const p = s.players[i];
  if (r.when && !cond(s, i, r.when)) return 0;
  if (r.per) {
    let n = 0;
    if (r.per === 'gold') n = p.gold;
    else if (r.per === 'artifact') n = p.artifacts.length;
    else if (r.per === 'secret') n = p.vpTokens.length + p.secrets.length;
    else if (r.per.startsWith('card:')) n = cards.filter(id => id === r.per.slice(5)).length;
    else if (r.per.startsWith('tag:')) n = cards.filter(id => card(s, id).tags?.includes(r.per.slice(4))).length;
    return Math.floor(n / (r.every || 1)) * r.vp;
  }
  if (r.if) return cond(s, i, r.if) ? r.vp : 0;
  if (r.set) {
    const have = r.set.filter(id => p.secrets.includes(id) || p.vpTokens.some(t => t.id === id)).length;
    return have >= r.need ? r.vp : 0;
  }
  return 0;
}
export function score(s, i) {
  const p = s.players[i], D = defs(s), R = D.rules;
  const cards = [...p.deck, ...p.hand, ...p.discard, ...p.play];
  const b = {
    artifacts: p.artifacts.reduce((a, v) => a + v, 0),
    cards: cards.reduce((a, id) => a + (card(s, id).vp || 0) + vpRule(s, i, card(s, id).vpRule, cards), 0),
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
    if (i !== pid && !s.over) { p.secrets = p.secrets.map(() => '?'); p.vpTokens = p.vpTokens.map(t => t.id === 'idol' || t.id === 'medal' ? t : { id: '?', vp: 0 }); }
  });
  o.deckN = o.deck.length; o.deck = [];
  o.rng = 0;
  o.log = o.log.map(t => logText(t, pid));
  for (const r of Object.values(o.rooms)) { r.secretN = r.secrets.length; r.secrets = r.secrets.map(() => '?'); }
  if (o.prisoners) o.prisoners = o.prisoners.map(() => '?');
  if (o.bigPool) o.bigPool = o.bigPool.map(() => '?');
  return o;
}

// 秘密の種類（大／小）を返す（UI用）
export { secretDef };
