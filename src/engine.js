// ゲームエンジン（DOM非依存）。状態 s は JSON にできる純データ。
// dispatch(s, pid, action) で進める。入力待ちは s.pend、演出イベントは s.fx。
import { compose, mapPack, MAP_GEN } from './packs/index.js';

const cache = new Map();
export function defs(s) {
  // genMap: ホストが作った地図（状態に入れて全員に配る）。以前は並べ替えの実装の違いでブラウザごとに地図がずれていた
  // （2026.12.16 に直した）。版の違う相手とも同じ地図で遊べるように、今も配る
  const k = s.packs.join(',') + '|' + s.mapId + (s.genMap ? '|g' : '');
  if (!cache.has(k)) { if (cache.size > 30) cache.clear(); cache.set(k, compose(s.packs, s.mapId, s.genMap)); }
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
// ダンジョンの山札: 札のプール（基本＋拡張）から100枚を選ぶ。プールが100枚以下ならそのまま全部。
// 竜の紋章の札は基本の山札（100枚中22枚）の±2枚に収め、竜の襲撃の多さが変わらないようにする
export const DECK_SIZE = 100, FIRE_TARGET = 22, FIRE_TOL = 2;
export function fireRange(pool, isFire) {
  const f = pool.filter(isFire).length, o = pool.length - f;
  return [Math.max(FIRE_TARGET - FIRE_TOL, DECK_SIZE - o, 0), Math.min(FIRE_TARGET + FIRE_TOL, f, DECK_SIZE)];
}
function buildDeck(s, pool) {
  if (pool.length <= DECK_SIZE) return shuffle(s, pool.slice());
  // 小拡張「道化のいたずら箱」を入れたときは、竜の紋章の比率を気にせずプールからそのまま100枚（2026.12.17 ユーザーの指定）
  if (s.packs?.includes('joke')) return shuffle(s, pool.slice()).slice(0, DECK_SIZE);
  const isF = id => !!card(s, id).fire;
  const F = shuffle(s, pool.filter(isF)), O = shuffle(s, pool.filter(id => !isF(id)));
  // ふつうに100枚引いたときの紋章の数を、許される範囲に寄せる
  const nat = shuffle(s, pool.slice()).slice(0, DECK_SIZE).filter(isF).length;
  const [lo, hi] = fireRange(pool, isF), f = lo <= hi ? Math.min(hi, Math.max(lo, nat)) : nat;
  return shuffle(s, [...F.slice(0, f), ...O.slice(0, DECK_SIZE - f)]);
}
function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// 地図の入口（奈落の大竜窟は2つか3つ。ほかの地図は1つ）
export const entrancesOf = M => M.entrances || [M.start];
// 地上へ出られる部屋（奈落の大竜窟は入口の1つ「出口」だけ。ほかの地図は入口すべて）
export const exitRoomsOf = M => M.exitAt ? [M.exitAt] : entrancesOf(M);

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
  if (String(M.id).includes(':')) s.genMap = JSON.parse(JSON.stringify(M));
  const multi = entrancesOf(M).length > 1;
  s.players = players.map((p, i) => ({
    name: p.name, color: i, cpu: !!p.cpu, room: M.start, ...(multi ? { atGate: true } : {}), // atGate: まだ入口を選んでいない（地上で待つ）
    deck: [], hand: [], discard: [], play: [], trashed: [],
    dmg: 0, bag: 0, clank: 0, artifacts: [], items: { key: 0, bag: 0 }, crowns: [], gold: 0,
    secrets: [], vpTokens: [], took: {}, status: 'in', deep: false, order: 0,
    picks: M.catacomb ? (R.picksStart || 0) : 0, shrines: [], curses: 0, parts: { gear: 0, spring: 0, oil: 0 }, wounds: 0, scales: 0, stashed: [], delayed: [],
  }));
  // 地下墓地の仕掛け
  s.ghosts = 0; s.openLocks = {};
  if (M.catacomb) { s.idols = R.idols || 0; s.tomes = R.tomes || 0; s.prisoners = []; s.revealed = {}; }
  // 奈落の大竜窟: 最下層だけが霧（ほかの部屋は最初から見えている）
  if (M.fog === 'abyss') { s.revealed = {}; for (const r of M.rooms) if (!r.abyss) s.revealed[r.id] = 1; }
  // 呪われた王墓: 墓守の王がいる区画（0 = 上層、1〜3 = 深層の左・中・右）。最初は深層のどこか
  if (M.tomb) { s.wander = 1 + Math.floor(rnd(s) * (ZONE_NAME.length - 1)); s.maskTaken = false; }
  // 黄金と絹: 鉱脈（部屋 id → 掘った人）、巣（通路 → 払った人）と巣の点（隠れている）、繭（部屋 → 開いた）
  if (M.mine) s.veins = {};
  // 古猿の神殿: 密林は通路の部品（通路番号 → 種類）と番兵の部品。神殿は歯車の部屋の向きと、最初に配る部品3つ
  if (M.jungle) {
    const pool = shuffle(s, PART_KINDS.flatMap(k => [k, k, k, k, k]));
    s.tparts = {}; M.tunnels.forEach((t, i) => { if (t.part && pool.length) s.tparts[i] = pool.pop(); });
    s.guard = PART_KINDS.slice();
  }
  if (M.temple) {
    s.gears = {}; for (const r of M.rooms) if (r.gear) s.gears[r.id] = Math.floor(rnd(s) * r.gear.ts.length);
    const pool = shuffle(s, PART_KINDS.flatMap(k => [k, k, k, k, k, k]));
    s.players.forEach(p => { for (let k = 0; k < 3; k++) p.parts[pool.pop()]++; });
  }
  if (M.lair) {
    s.webs = {}; s.webVals = {}; s.cocoonOpen = {};
    const ws = M.tunnels.filter(t => t.web), vals = shuffle(s, (R.webVals || [1, 1, 2, 2, 2, 3, 3, 3, 4, 4]).slice());
    ws.forEach((t, k) => s.webVals[webKey(t)] = vals[k % vals.length]);
  }
  // 手番の順: 開始時にシャッフルして、ゲーム中は変えない（s.turn はプレイヤー番号のまま）
  s.order = s.players.map((_, i) => i);
  if (shuffleOrder) shuffle(s, s.order);
  s.players.forEach(p => {
    for (const [cid, n] of D.starter) for (let i = 0; i < n; i++) p.deck.push(cid);
    shuffle(s, p.deck);
  });
  // ダンジョン
  s.deck = buildDeck(s, D.deck);
  if (D.cards.jk_monomane) { // ものまねの鏡が化ける札: 竜の紋章つきのふつうの札（鏡も紋章つき。費用2〜5・条件や特別な働きのないもの）
    const NG = ['deepOnly', 'crystalOnly', 'roomOnly', 'starter', 'vote', 'react', 'arrive', 'acquire', 'onBuy', 'upkeep', 'hire', 'hired', 'bottom', 'stash', 'delay', 'guard', 'danger', 'tome', 'migrate', 'talk', 'disguise'];
    const ok = (id, fire) => { const c = D.cards[id]; return c && c.type === 'card' && (!fire || c.fire) && c.cost >= 2 && c.cost <= 5 && !NG.some(k => c[k]) && !id.startsWith('jk_'); };
    // 山札の中から。いたずら箱だけの山札などで見つからなければ、このゲームの札全部（基本の札も）から（2026.12.17 化けずに出ていた）
    let cand = [...new Set(D.deck)].filter(id => ok(id, true)).sort();
    const all = Object.keys(D.cards).filter(id => !D.cards[id].mapOnly); // 地図専用の札はこの地図の山札にあるときだけ
    if (!cand.length) cand = all.filter(id => ok(id, true)).sort();
    if (!cand.length) cand = all.filter(id => ok(id, false)).sort();
    if (cand.length) s.mirror = { as: cand[Math.floor(rnd(s) * cand.length)], shown: false };
  }
  s.ddiscard = [];
  s.row = Array(R.rowSize).fill(null);
  s.reserve = Object.fromEntries(D.reserve.map(r => [r.card, r.count]));
  s.market = Object.fromEntries(D.market.map(m => [m.id, m.perPlayer ? s.players.length : m.count])); // perPlayer: 人数分
  s.dragon = R.dragonCubes;            // 袋の中の竜の黒玉
  s.dragonOut = 0;
  s.rage = R.rageStart[players.length] ?? 0;
  s.countdown = null;                  // { by, step }
  // 部屋
  const pool = { small: [], big: [], abyss: [] };
  for (const k of ['small', 'big', 'abyss']) for (const t of D.secrets[k] || []) for (let i = 0; i < t.count; i++) pool[k].push(t.id);
  shuffle(s, pool.small); shuffle(s, pool.big); shuffle(s, pool.abyss);
  if (M.catacomb) { for (const t of D.secrets.prisoner || []) for (let i = 0; i < t.count; i++) s.prisoners.push(t.id); shuffle(s, s.prisoners); }
  s.rooms = {};
  const per = 1; // 秘密は1部屋に1個（早い者勝ち）
  for (const r of M.rooms) {
    const o = { artifact: r.artifact || null, secrets: [] };
    if (r.secret) for (let i = 0; i < per && pool[r.secret].length; i++) o.secrets.push(pool[r.secret].pop());
    s.rooms[r.id] = o;
  }
  if (M.catacomb) s.bigPool = pool.big; // 宝箱から出る大きな秘密
  for (const e of entrancesOf(M)) revealAround(s, e, 1);
  // 最初の列（初回は竜の紋章があっても襲わない・登場効果なし）
  const aside = [];
  // 最初の列に並べない札（noStart）は脇へ。深層でしか戦えない・買えない札（水晶洞でのみ含む）は1枚まで
  const deepLim = id => { const c = card(s, id); return !!(c.deepOnly || c.crystalOnly); };
  let nDeep = 0;
  for (let i = 0; i < R.rowSize; i++) { let c = drawDungeon(s); while (c && (card(s, c).noStart || (deepLim(c) && nDeep >= 1))) { aside.push(c); c = drawDungeon(s); } if (c && deepLim(c)) nDeep++; s.row[i] = c; }
  // 山札が脇へよけた札しか残っていなければ、空いた所はそれで埋める（列を空けたままにしない）
  for (let i = 0; i < R.rowSize; i++) if (!s.row[i] && aside.length) s.row[i] = aside.shift();
  if (aside.length) { s.deck.push(...aside); shuffle(s, s.deck); }
  s.players.forEach(p => drawCards(s, p, R.handSize));
  s.turn = s.order[0];
  startTurn(s);
  // 3・4番手のボーナス: 4番手から順に、開始ボーナスの秘密を1つずつ選ぶ（選ばれたものは残りから消える）
  const pickers = s.order.slice(2).reverse();
  if ((R.startBonus || []).length && pickers.length) {
    s.pend = { pid: pickers[0], kind: 'bonus', opts: R.startBonus.slice(), next: pickers.slice(1) };
    log(s, `${s.players[pickers[0]].name}（${s.order.length}番手）が開始ボーナスを選んでいます`);
  } else beginEntrance(s);
  return s;
}
// 入口が複数の地図: 開始ボーナスのあと、スタートプレイヤーから順に、どの入口から潜るかを選ぶ（同じ入口を選んでもよい）
function beginEntrance(s) {
  const E = entrancesOf(defs(s).map);
  if (E.length < 2) return;
  const first = s.order.find(i => s.players[i].atGate);
  if (first == null) return;
  s.pend = { pid: first, kind: 'entrance', opts: E.slice(), next: s.order.filter(i => i !== first && s.players[i].atGate) };
  log(s, `${s.players[first].name}（${s.order.indexOf(first) + 1}番手）がどの入口から潜るかを選んでいます`);
}

function drawDungeon(s) {
  if (!s.deck.length) { if (!s.ddiscard.length) return null; s.deck = shuffle(s, s.ddiscard); s.ddiscard = []; }
  return s.deck.pop();
}
function toBottom(s, a) { const b = a.filter(id => card(s, id)?.bottom); return b.length ? [...b, ...a.filter(id => !card(s, id)?.bottom)] : a; }
function drawCards(s, p, n) {
  let got = 0;
  for (let i = 0; i < n; i++) {
    if (!p.deck.length) { if (!p.discard.length) break; p.deck = toBottom(s, shuffle(s, p.discard)); p.discard = []; payUpkeep(s, p); if (!p.deck.length) break; }
    p.hand.push(p.deck.pop()); got++;
    if (s.mirror && !s.mirror.shown && card(s, p.hand[p.hand.length - 1])?.disguise) revealMirror(s, s.players.indexOf(p));
  }
  return got;
}

// 小拡張「傭兵団の契約」の給金: 山札を作り直すたび、給金のある札ごとに金貨を払う。払えない札は除外
function payUpkeep(s, p) {
  const pid = s.players.indexOf(p);
  if (p.noUpkeep) { p.noUpkeep = 0; if (p.deck.some(id => card(s, id)?.upkeep)) log(s, `${p.name} は給料日なので、今回の給金を払わない`); return; }
  const due = p.deck.filter(id => card(s, id)?.upkeep), total = due.reduce((a, id) => a + card(s, id).upkeep, 0);
  if (!total) return;
  if (p.gold >= total) { p.gold -= total; fx(s, { k: 'gold', pid, n: -total }); log(s, `${p.name} は給金に金貨${total}を払った`); return; }
  // 足りないときは、給金のある札をいったん山札から外し、どれに払うかを本人が選ぶ（dispatch の終わりで askUpkeep が聞く）
  p.deck = p.deck.filter(id => !card(s, id)?.upkeep); (p.unpaid ||= []).push(...due);
  log(s, `${p.name} は給金（金貨${total}）が足りない。払う札を選ぶ`);
}
// 給金の足りない人に、払う札を選ばせる（選ばなかった札は除外）
function askUpkeep(s) {
  for (let j = 0; j < s.players.length; j++) {
    const q = s.players[j]; if (!q.unpaid?.length) continue;
    if (q.status !== 'in') { q.deck.push(...q.unpaid); q.unpaid = []; continue; }
    s.pend = { pid: j, kind: 'upkeep', cards: q.unpaid.slice(), rest: [], src: null }; return;
  }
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
export function secretKind(s, id) { const D = defs(s); return (D.secrets.abyss || []).some(x => x.id === id) ? '奈落の秘密' : D.secrets.big.some(x => x.id === id) ? '大きな秘密' : (D.secrets.prisoner || []).some(x => x.id === id) ? '囚人' : '小さな秘密'; }
function fx(s, e) { s.fx.push(e); }
const pn = (s, i) => s.players[i].name;
export function isDeep(s, roomId) { return !!room(s, roomId)?.deep; }

// 部屋からの通路一覧（通れるかどうかは別）
export function exits(s, roomId) {
  const M = defs(s).map, out = [];
  M.tunnels.forEach((t, i) => {
    if (s.gears && !tunnelOpen(s, i)) return;
    if (s.blocked?.[i]) return;
    if (t.a === roomId) out.push({ i, to: t.b, t });
    else if (t.b === roomId && !t.oneway) out.push({ i, to: t.a, t });
  });
  if (s.dug) s.dug.forEach((d, k) => { const t = { a: d.a, b: d.b, dug: true }; if (d.a === roomId) out.push({ i: 1000 + k, to: d.b, t }); else if (d.b === roomId) out.push({ i: 1000 + k, to: d.a, t }); });
  if (exitRoomsOf(M).includes(roomId)) out.push({ i: -1, to: 0, t: { a: roomId, b: 0 } }); // 地上へ（入口が複数なら、どの入口からも。出口が決まっている地図はそこだけ）
  return out;
}
// 古猿の神殿: 歯車の部屋の通路は、部屋の向きで開いているものだけ通れる（瞬間移動は関係ない）
export const PART_KINDS = ['gear', 'spring', 'oil'];
export const PART_NAME = { gear: '歯車', spring: 'ばね', oil: '油壺' };
function gearOfTunnel(M) { if (!M._gt) { M._gt = {}; for (const r of M.rooms) if (r.gear) r.gear.ts.forEach(i => M._gt[i] = r.id); } return M._gt; }
export function tunnelOpen(s, i) {
  if (!s.gears) return true;
  const M = defs(s).map, g = gearOfTunnel(M)[i]; if (g == null) return true;
  const G = room(s, g).gear, n = G.ts.length, k = G.ts.indexOf(i);
  return (((k - (s.gears[g] || 0)) % n) + n) % n < G.open;
}
// 向き r のときに開く通路の行き先
export function gearOpenTo(s, gid, r) { const G = room(s, gid).gear, n = G.ts.length, M = defs(s).map; return G.ts.filter((i, k) => (((k - r) % n) + n) % n < G.open).map(i => M.tunnels[i].a === gid ? M.tunnels[i].b : M.tunnels[i].a); }
const DIRS = ['右', '右下', '下', '左下', '左', '左上', '上', '右上'];
export function dirWord(s, from, to) { const a = room(s, from), b = room(s, to); const ang = Math.atan2(b.y - a.y, b.x - a.x); return DIRS[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8]; }
// 回せる歯車の部屋と向き（usePart なら同じ印の部品を持っている部屋だけ）
export function rotateChoices(s, pid, usePart) {
  const p = s.players[pid], opts = [], labels = [];
  if (!s.gears) return { opts, labels };
  const near = [p.room, ...adjacent(s, p.room)].filter(id => room(s, id)?.gear);
  for (const g of near) {
    const G = room(s, g).gear; if (usePart && !(p.parts[G.sym] > 0)) continue;
    for (let r = 0; r < G.ts.length; r++) {
      if (r === s.gears[g]) continue;
      opts.push([...(usePart ? [{ usePart: G.sym }] : []), { setGear: { room: g, r } }]);
      labels.push(`${room(s, g).name || '歯車の部屋'}（${PART_NAME[G.sym]}）を回す → 開く向き: ${gearOpenTo(s, g, r).map(to => dirWord(s, g, to)).join('・')}`);
    }
  }
  return { opts, labels };
}
function rotatePend(s, pid, usePart, rest = []) {
  const { opts, labels } = rotateChoices(s, pid, usePart);
  if (!opts.length) { log(s, '回せる歯車の部屋が近くにない'); return false; }
  s.pend = { pid, kind: 'choose', title: usePart ? '部品を1つ使って歯車の部屋を回す' : '歯車の部屋を1つ回してよい', opts: [...opts, []], labels: [...labels, 'やめる'], rest };
  return true;
}
function gainPart(s, pid, kind) { const p = s.players[pid]; p.parts[kind] = (p.parts[kind] || 0) + 1; fx(s, { k: 'part', pid, kind }); plog(s, pid, `${p.name} はからくり部品「${PART_NAME[kind]}」を手に入れた`, s.gears ? `${p.name} はからくり部品を手に入れた` : `${p.name} はからくり部品「${PART_NAME[kind]}」を手に入れた`); }
export function partsScore(s, p) { if (!defs(s).map.jungle) return 0; return PART_KINDS.reduce((a, k) => a + (p.parts?.[k] || 0) ** 2, 0); }
// 近くの人のいる部屋（影の盗賊ギルド）: 同じ部屋と、通路1本で行ける隣の部屋。
// ふさがった通路・鍵（合鍵がなく開いてもいない）・水路や水没した部屋（潜水具がない）・昇降機・ワープ・歯車の通路の先、水晶洞の部屋は除く。自分が水晶洞にいれば同じ部屋だけ
export function nearRooms(s, pid) {
  const p = s.players[pid], M = defs(s).map, out = new Set([p.room]);
  if (room(s, p.room)?.crystal) return out;
  const diving = !!p.items?.diving, gt = s.gears ? gearOfTunnel(M) : {};
  const edges = [...M.tunnels.map((t, j) => ({ t, j })), ...(s.dug || []).map(d => ({ t: { a: d.a, b: d.b }, j: -1 }))];
  for (const { t, j } of edges) {
    if (t.a !== p.room && t.b !== p.room) continue;
    const o = t.a === p.room ? t.b : t.a;
    if (o === 0 || (j >= 0 && (s.blocked?.[j] || gt[j] != null))) continue;
    if (t.lock && !p.items?.key && !s.openLocks?.[j]) continue;
    if (t.lift || t.portal) continue;
    if ((t.water || room(s, o)?.flooded) && !diving) continue;
    if (room(s, o)?.crystal) continue;
    out.add(o);
  }
  return out;
}
export function nearPlayers(s, pid) { const near = nearRooms(s, pid); return s.players.map((q, j) => j).filter(j => j !== pid && s.players[j].status === 'in' && near.has(s.players[j].room)); }
export function adjacent(s, roomId) { // 瞬間移動の候補（向き・鍵は無視、地上は除く）
  const M = defs(s).map, set = new Set();
  for (const t of M.tunnels) { if (t.a === roomId) set.add(t.b); if (t.b === roomId) set.add(t.a); }
  for (const d of s.dug || []) { if (d.a === roomId) set.add(d.b); if (d.b === roomId) set.add(d.a); }
  return [...set];
}
// 足の数。水路（water）は潜水具か「泳ぐ」効果がなければ足+1
export function moveCost(t, s, pid) { return 1 + (t.foot || 0) + (t.water && !(s && canSwim(s, pid)) ? 1 : 0) + (s && webBlocks(s, t) && !(s.turn === pid && (s.ts?.ignoreWeb || s.ts?.sw >= 1)) ? 1 : 0); }
// 巣（蜘蛛の巣の通路）: まだだれも払っていなければ、剣1か足+1（剣があれば剣で払う）
export const webKey = t => t.a + '-' + t.b;
export function webBlocks(s, t) { return !!(t.web && s.webs && s.webs[webKey(t)] == null); }
export function canSwim(s, pid) { return !!(s.players[pid]?.items?.diving || (s.turn === pid && s.ts?.swim)); }
export const ROOM_ONLY = { flooded: '水没した部屋', wander: '墓守の王と同じ区画（王の区画）', abyss: '最下層' };
// 使える店: market = 市場（その部屋か、marketReach なら通路1本で行ける隣の部屋。闇市の帳簿ならどこでも）、abyss = 奈落の商人（その部屋だけ）
export function shopAt(s, pid) {
  const p = s.players[pid], R = defs(s).rules;
  if (!p || p.status !== 'in') return { market: false, abyss: false };
  const near = R.marketReach ? [...nearRooms(s, pid)] : [p.room];
  return { market: near.some(id => room(s, id)?.market) || (s.turn === pid && !!s.ts?.anyMarket), abyss: !!room(s, p.room)?.abyssShop };
}
export const shopOk = (sh, m) => m.shop === 'abyss' ? sh.abyss : sh.market;
export const itemPrice = (s, m) => m.price ?? defs(s).rules.marketPrice;
export function roomHas(s, id, key) { const r = room(s, id); if (!r) return false; return key === 'wander' ? s.wander != null && r.zone === s.wander : !!r[key]; }
export function canMove(s, pid, e) {
  const p = s.players[pid], ts = s.ts;
  if (ts.crystal) return { ok: false, why: '水晶洞で足止め中' };
  if (ts.mined) return { ok: false, why: '鉱脈を掘った手番はもう歩けない（瞬間移動はできる）' };
  if (e.t.lift && p.gold < 1) return { ok: false, why: '昇降機には金貨1が要る' };
  if (e.t.lock && !p.items.key && !s.openLocks?.[e.i] && !(s.turn === pid && ts.lockPass) && !(p.picks > 0)) return { ok: false, why: defs(s).map.catacomb || defs(s).map.abyssMap ? '合鍵か解錠針が必要' : '合鍵が必要' };
  if (e.t.blade && ts.sw < e.t.blade) return { ok: false, why: `剣が${e.t.blade}ないと通れない（剣は減らない）` };
  if (e.to === 0 && !p.artifacts.length) return { ok: false, why: '秘宝がないと地上に戻れない' };
  if (ts.bt < moveCost(e.t, s, pid)) return { ok: false, why: `足が${moveCost(e.t, s, pid)}必要` };
  return { ok: true };
}

// ---------------- 手番 ----------------
function startTurn(s) {
  const R = defs(s).rules;
  for (let guard = 0; guard < 10; guard++) {
    if (s.over) return;
    const p = s.players[s.turn];
    // いたずら箱: 七色の光・天地逆さは、出した人の次の手番まで
    if (p.rainbow) { delete p.rainbow; fx(s, { k: 'rainbow', pid: s.turn, on: false }); }
    if (s.flip?.by === s.turn) { delete s.flip; fx(s, { k: 'flip', on: false }); }
    s.ts = { rowStart: s.row.slice(), sk: 0, sw: 0, bt: 0, neg: 0, crystal: false, bought: 0, clankMade: 0, skPer: 0, skPerGiven: 0, goldBonus: 0, gemDiscount: 0, ignoreCrystal: false, ignoreMon: false };
    if (p.status === 'in') {
      // 水没した部屋で手番を始めたら、この手番のうちに乾いた部屋へ出ないと1ダメージ
      if (room(s, p.room)?.flooded && !p.items.diving) s.ts.wet = true;
      fx(s, { k: 'turn', pid: s.turn });
      if (p.delayed?.length) { const d = p.delayed; p.delayed = []; log(s, `${p.name} の遅れて効く札が効いた`); fx(s, { k: 'delayed', pid: s.turn }); run(s, s.turn, d.flat()); }
      // ずっと効く持ち物（奈落の商人の脚甲・籠手）: 手番ごとに
      for (const m of defs(s).market) if (m.perTurn && p.items[m.id]) run(s, s.turn, m.perTurn);
      return;
    }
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
  s.turn = order[(order.indexOf(s.turn) + (s.rev ? n - 1 : 1)) % n]; // 逆回りの砂時計で逆回り
  if (s.turn === order[0]) s.round++;
}

// ---- 小拡張「道化のいたずら箱」の補助 ----
export const ROULETTE = [[{ sk: 4 }], [{ sw: 4 }], [{ bt: 3 }], [{ gd: 6 }], [{ draw: 3 }], [{ cl: 3 }], [{ randDmg: 5 }]];
export const ROULETTE_NAME = ['技+4', '剣+4', '足+3', '金貨+6', '3枚引く', '物音+3', 'だれかに5ダメージ'];
// ものまねの鏡の化けの皮: 正体を現すまでは、列・山札・捨て札で化けた札として見え、費用も化けた札のまま
export function seenId(s, id) { return s.mirror && !s.mirror.shown && !s.over && card(s, id)?.disguise ? s.mirror.as : id; }
function revealMirror(s, pid) {
  if (!s.mirror || s.mirror.shown) return; s.mirror.shown = true;
  const as = card(s, s.mirror.as).name, me = card(s, 'jk_monomane').name;
  fx(s, { k: 'mirror', pid, as: s.mirror.as }); log(s, `${s.players[pid].name} の手札の「${as}」の正体は「${me}」だった！`);
}
const TALK_PLAY = ['……。', '（じっとこちらを見ている）', 'ぼく、何もしないよ？', 'しーっ。', 'やあ。……それだけ。', '出してくれてありがとう！'];
const TALK_ROW = ['ねえ、買わないの？ ……じゃあ、買われたことにするね！', 'だれも買わないなら、勝手について行きまーす！', 'もう待てない！ きみに決めた！'];
// 手番の向きに次の、ダンジョンにいるほかの人（いなければ null）
function nextInDungeon(s, pid) {
  const order = s.order || s.players.map((_, i) => i), n = order.length, k = order.indexOf(pid);
  for (let d = 1; d < n; d++) { const j = order[(k + (s.rev ? n - d : d)) % n]; if (s.players[j].status === 'in' && !s.players[j].atGate) return j; }
  return null;
}
// 席替えの笛: ダンジョンにいるほかのだれか（くじ）と、いる部屋を入れ替える。自分は入れ替わった部屋に瞬間移動で入る（秘密・秘宝も取れる）
function swapRand(s, pid) {
  const p = s.players[pid]; if (p.atGate) return;
  const cand = s.players.map((q, j) => j).filter(j => j !== pid && s.players[j].status === 'in' && !s.players[j].atGate && s.players[j].room !== p.room);
  if (!cand.length) { log(s, `${p.name} は笛を吹いたが、入れ替わる相手がいなかった`); return; }
  const j = cand[Math.floor(rnd(s) * cand.length)], q = s.players[j], mine = p.room, theirs = q.room;
  fx(s, { k: 'swap', pid, with: j });
  log(s, `${p.name} の笛で、${p.name} と ${q.name} の居場所が入れ替わった！`);
  q.room = mine; fx(s, { k: 'move', pid: j, from: theirs, to: mine, how: 'tele' }); revealAround(s, mine, 1);
  enterRoom(s, pid, theirs, 'tele');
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
  p.clank = 0; p.delayed = [];
  log(s, `${p.name} は力尽きた${p.deep ? '（深層のため得点なし）' : '（浅い層なので村人に救出された）'}`);
  fx(s, { k: 'ko', pid, deep: p.deep });
  if (!s.countdown) s.countdown = { by: pid, step: 0 };
  if (s.pend?.pid === pid) s.pend = null;
}
// 採掘の順位ボーナス: 掘った鉱脈の数で 1位15・2位8・3位4（1つ以上掘った人だけ。同じ数なら深い鉱脈を掘った人が上）
export function mineBonus(s, i) {
  if (!s.veins) return 0;
  const pts = defs(s).rules.mineBonus || [15, 8, 4];
  const rk = s.players.map((q, j) => ({ j, n: q.veins || 0, d: q.veinDeep || 0 })).filter(x => x.n > 0).sort((a, b) => b.n - a.n || b.d - a.d || a.j - b.j);
  const k = rk.findIndex(x => x.j === i);
  return k >= 0 ? pts[k] || 0 : 0;
}
// 呪い（1つにつき−2点）。地図「呪われた王墓」
function addCurse(s, pid, n) { const p = s.players[pid]; if (p.status !== 'in' || n <= 0) return; p.curses = (p.curses || 0) + n; fx(s, { k: 'curse', pid, n }); log(s, `${p.name} は呪われた（呪い ${p.curses}）`); }
function removeCurse(s, pid, n) { const p = s.players[pid]; const k = Math.min(n, p.curses || 0); if (!k) return; p.curses -= k; fx(s, { k: 'uncurse', pid, n: k }); log(s, `${p.name} の呪いが${k}つ解けた（呪い ${p.curses}）`); }
// 墓守の王が動く: 3つの区画からくじで選ぶ。ほかの区画へ移ったら、その区画の部屋にいる全員に呪い1
function moveWander(s) {
  if (s.wander == null) return;
  const to = Math.floor(rnd(s) * ZONE_NAME.length);
  if (to === s.wander) { fx(s, { k: 'wander', from: to, to }); log(s, '墓守の王は動かなかった'); return; }
  const from = s.wander; s.wander = to;
  fx(s, { k: 'wander', from, to });
  log(s, `墓守の王が${ZONE_NAME[to]}へ移った`);
  s.players.forEach((q, j) => { if (q.status === 'in' && room(s, q.room)?.zone === to) addCurse(s, j, 1); });
}
export const ZONE_NAME = ['上層', '深層の西', '深層の東'];
function heal(s, pid, n) { const p = s.players[pid]; const h = Math.min(n, p.dmg); p.dmg -= h; if (h) fx(s, { k: 'heal', pid, n: h }); }
function rage(s, n) {
  const R = defs(s).rules;
  s.rage = Math.max(0, Math.min(R.rageTrack.length - 1, s.rage + n));
  fx(s, { k: 'rage', v: s.rage, d: n });
}

// 竜の襲撃
export function dragonAttack(s, extra = 0) {
  const R = defs(s).rules;
  // 古猿の神殿: 竜が暴れると歯車の部屋が回る（くじ: 歯車／ばね／油壺の印の部屋がひとつ回る・全部回る・回らない）
  if (s.gears) {
    const k = Math.floor(rnd(s) * 5), sym = PART_KINDS[k];
    const rooms = defs(s).map.rooms.filter(r => r.gear && (k === 3 || r.gear.sym === sym));
    if (k < 4) for (const r of rooms) s.gears[r.id] = (s.gears[r.id] + 1) % r.gear.ts.length;
    fx(s, { k: 'gears', sym: k === 3 ? 'all' : k === 4 ? null : sym });
    log(s, k === 4 ? '竜の咆哮が響いたが、神殿は動かなかった' : `竜の咆哮で神殿が揺れ、${k === 3 ? 'すべての' : '「' + PART_NAME[sym] + '」の印の'}歯車の部屋が回った`);
  }
  // 物音エリアの玉を袋へ
  s.players.forEach(p => { p.bag += p.clank; p.clank = 0; });
  reactAll(s, 'attack');
  const danger = dangerCount(s);
  const base = R.rageTrack[s.rage] + extra + danger, cut = Math.floor(s.players.reduce((a, q) => a + (q.wounds || 0), 0) / 3);
  const n = base > 0 ? Math.max(1, base - cut) : base;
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
  if (cut && base > 0) log(s, `竜の傷で、竜の攻撃回数が${base - n}減った`);
  log(s, `竜の襲撃！ ${n}個引いた → ${draws.map(d => d === -1 ? '黒' : d === -2 ? '霊' : pn(s, d)).join('・') || 'なし'}`);
  for (const d of draws) {
    if (d >= 0) { if (s.players[d].status === 'in') damage(s, d, 1, 'dragon'); }
    else if (d === -2) s.players.forEach((q, j) => { if (q.status === 'in') damage(s, j, 1, 'ghost'); });
  }
}

// 列にある「危険」札の合計（竜の攻撃回数が増える）
export function dangerCount(s) { return s.row.reduce((a, id) => a + (id ? card(s, id).danger || 0 : 0), 0); }

// ---------------- 購入の条件・費用 ----------------
// 小拡張「星詠みの塔」の取り置き: 列の位置の印（札が入れ替わったら無効）
export function holdOf(s, row) { const h = (s.holds || []).find(x => x.row === row); return h && s.row[row] === h.id ? h : null; }
export function costOf(s, pid, id, row) {
  const c = card(s, seenId(s, id)), ts = s.ts;
  let cost = c.cost || 0;
  if (row != null && holdOf(s, row)?.pid === pid) cost = Math.max(0, cost - 1);
  if (s.turn === pid && ts?.gemDiscount && c.tags?.includes('gem')) cost = Math.max(0, cost - ts.gemDiscount);
  return cost;
}
// 列からタダで取れる札（普通の札・仲間・宝石。深層・水晶洞の条件は満たす必要あり）
// free: 深層・水晶洞・部屋の条件を無視する（星喰らい）。ほかの人の取り置きは守る
export function rowTakeable(s, pid, free) {
  const p = s.players[pid], out = [];
  s.row.forEach((id, i) => { if (!id) return; const c = card(s, id); if (c.type !== 'card') return; if (holdOf(s, i) && holdOf(s, i).pid !== pid) return; if (free) { out.push(i); return; } if (c.deepOnly && !isDeep(s, p.room)) return; if (c.roomOnly && !roomHas(s, p.room, c.roomOnly)) return; if (c.crystalOnly && !room(s, p.room)?.crystal) return; out.push(i); });
  return out;
}
export function canBuy(s, pid, id, row) {
  const c = card(s, seenId(s, id)), p = s.players[pid], ts = s.ts;
  if (row != null) { const h = holdOf(s, row); if (h && h.pid !== pid) return { ok: false, why: `${s.players[h.pid].name} が取り置き中` }; }
  if (c.deepOnly && !isDeep(s, p.room)) return { ok: false, why: '深層にいるときだけ' + (c.type === 'monster' ? '戦える' : '手に入る') };
  if (c.crystalOnly && !room(s, p.room)?.crystal) return { ok: false, why: '水晶洞にいるときだけ' + (c.type === 'monster' ? '戦える' : '手に入る') };
  if (c.roomOnly && !roomHas(s, p.room, c.roomOnly)) return { ok: false, why: (ROOM_ONLY[c.roomOnly] || c.roomOnly) + 'にいるときだけ' + (c.type === 'monster' ? '戦える' : '手に入る') };
  if (c.guard && !(s.guard?.length)) return { ok: false, why: '番兵の部品はもう残っていない' };
  if (c.type === 'monster') return ts.sw >= c.sw ? { ok: true } : { ok: false, why: `剣が${c.sw}必要` };
  const cost = costOf(s, pid, id, row);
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
    case 'flooded': return !!room(s, p.room)?.flooded;
    case 'cursed': return (p.curses || 0) > 0;
    case 'vein': return (p.veins || 0) > 0;
    case 'parts3': return PART_KINDS.reduce((a, k) => a + (p.parts?.[k] || 0), 0) >= 3;
    case 'nocurse': return !(p.curses > 0);
    case 'escaped': return p.status === 'escaped';
    case 'companion': { let n = 0; for (const id of p.play) if (card(s, id).tags?.includes('companion')) n++; return n >= 2 || (n >= 1 && !card(s, self)?.tags?.includes('companion')); }
    case 'weapon': { let n = 0; for (const id of p.play) if (card(s, id).tags?.includes('weapon')) n++; return n >= 2 || (n >= 1 && !card(s, self)?.tags?.includes('weapon')); }
    case 'gem': { let n = 0; for (const id of p.play) if (card(s, id).tags?.includes('gem')) n++; return n >= 2; }
    case 'artifact': return p.artifacts.length > 0;
    case 'deep': return isDeep(s, p.room);
    case 'abyss': return !!room(s, p.room)?.abyss; // 最下層にいれば（奈落の大竜窟）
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
    if (o.swim && s.turn === pid) ts.swim = true;
    if (o.curse) addCurse(s, pid, o.curse);
    if (o.othersCurse) s.players.forEach((q, j) => { if (j !== pid && q.status === 'in') addCurse(s, j, o.othersCurse); });
    if (o.uncurse) removeCurse(s, pid, o.uncurse);
    if (o.uncurseHalf) removeCurse(s, pid, Math.ceil((p.curses || 0) / 2));
    if (o.wander) moveWander(s);
    if (o.ignoreWeb && s.turn === pid) ts.ignoreWeb = true;
    if (o.gainPart) for (let k = 0; k < o.gainPart; k++) gainPart(s, pid, PART_KINDS[Math.floor(rnd(s) * 3)]);
    if (o.takeGuard) { const j = (s.guard || []).indexOf(o.takeGuard); if (j >= 0) { s.guard.splice(j, 1); gainPart(s, pid, o.takeGuard); } }
    if (o.usePart) { p.parts[o.usePart]--; fx(s, { k: 'part', pid, kind: o.usePart, n: -1 }); }
    if (o.setGear) { s.gears[o.setGear.room] = o.setGear.r; fx(s, { k: 'gears', room: o.setGear.room }); log(s, `${p.name} は歯車の部屋を回した`); }
    if (o.bagBack) { const k = Math.min(o.bagBack, p.bag); p.bag -= k; if (k) { fx(s, { k: 'bagBack', pid, n: k }); log(s, `${p.name} は竜の袋から自分の玉を${k}つ取り除いた`); } }
    if (o.guardPart) { if (s.guard?.length) { s.pend = { pid, kind: 'choose', title: '石の番兵の部品を1つもらう', opts: s.guard.map(k => [{ takeGuard: k }]), labels: s.guard.map(k => PART_NAME[k]), rest: ops.slice(i + 1), src }; return; } }
    if (o.freeRotate) { if (rotatePend(s, pid, false, ops.slice(i + 1))) { s.pend.src = src; return; } }
    if (o.gainCard) { if (s.reserve[o.gainCard] > 0) { s.reserve[o.gainCard]--; p.discard.push(o.gainCard); fx(s, { k: 'buy', pid, card: o.gainCard, res: o.gainCard }); log(s, `${p.name} は「${card(s, o.gainCard).name}」をもらった`); } }
    if (o.cocoonCut) {
      const to = o.cocoonCut, r = room(s, to), st = s.rooms[to]; s.cocoonOpen[to] = 1; fx(s, { k: 'cocoon', pid, room: to });
      log(s, `${p.name} は絹の繭を切り開いた`);
      if (r.cocoonGold) { p.gold += r.cocoonGold; fx(s, { k: 'gold', pid, n: r.cocoonGold }); }
      if (st.secrets.length && !p.took[to]) { p.took[to] = 1; takeSecret(s, pid, st.secrets.pop()); }
    }
    if (o.ignoreTunnelMonsters) ts.ignoreMon = true;
    if (o.skPerClank) { ts.skPer = o.skPerClank; perClankSkill(s); }
    if (o.wound) { p.wounds = (p.wounds || 0) + o.wound; fx(s, { k: 'wound', pid, n: o.wound }); log(s, `${p.name} は竜に傷を${o.wound}つ付けた（竜の傷 合計${s.players.reduce((a, q) => a + (q.wounds || 0), 0)}）`); }
    if (o.scale) { p.scales = (p.scales || 0) + o.scale; fx(s, { k: 'scale', pid, n: o.scale }); log(s, `${p.name} は竜鱗を${o.scale}枚手に入れた`); }
    if (o.tok) { const d = secretDef(s, o.tok); p.vpTokens.push({ id: o.tok, vp: d?.vp || 0 }); fx(s, { k: 'glory', pid }); log(s, `${p.name} は「${d?.name || o.tok}」（${d?.vp || 0}点）を手に入れた`); }
    if (o.skPerScale) { const k = Math.floor((p.scales || 0) / o.skPerScale); if (k) { ts.sk += k; log(s, `${p.name} は竜鱗の数だけ技+${k}`); } }
    if (o.glory) { for (let k = 0; k < o.glory; k++) p.vpTokens.push({ id: 'glory', vp: 5 }); fx(s, { k: 'glory', pid }); log(s, `${p.name} は「英雄の凱旋」（5点）を手に入れた`); }
    if (o.stealFrom) { const q = s.players[o.stealFrom.j], k = Math.min(o.stealFrom.n, q.gold); if (k > 0) { q.gold -= k; p.gold += k; fx(s, { k: 'steal', pid, from: o.stealFrom.j, n: k }); log(s, `${p.name} は ${q.name} から金貨${k}を盗んだ`); } }
    if (o.setMark != null) { (s.marks ||= {})[pid] = o.setMark; fx(s, { k: 'mark', pid, room: o.setMark }); log(s, `${p.name} は秘宝の部屋に予告状を置いた`); }
    if (o.holdRow != null) { s.holds = (s.holds || []).filter(h => h.pid !== pid && h.row !== o.holdRow); s.holds.push({ pid, row: o.holdRow, id: s.row[o.holdRow], left: 2 }); fx(s, { k: 'hold', pid, row: o.holdRow }); log(s, `${p.name} は列の「${card(s, s.row[o.holdRow]).name}」を取り置いた`); }
    if (o.echo && s.turn === pid) { ts.echo = (ts.echo || 0) + o.echo; log(s, '号令: 次に出す仲間の効果が2回起きる'); }
    // ---- 小拡張「道化のいたずら箱」 ----
    if (o.rainbow) { p.rainbow = 1; fx(s, { k: 'rainbow', pid, on: true }); log(s, `${p.name} が七色にまぶしく光りはじめた！（次の手番まで）`); }
    if (o.autopilot && s.turn === pid && !ts.autopilot) { ts.autopilot = true; fx(s, { k: 'autopilot', pid }); log(s, `${p.name} の兜が勝手に動きだした！ この手番の残りはCPUが操作する`); }
    if (o.reverse) { s.rev = !s.rev; fx(s, { k: 'reverse', rev: s.rev }); log(s, s.rev ? '砂時計がひっくり返った！ 手番の順が逆回りになった' : '砂時計が戻った。手番の順が元の向きに戻った'); }
    if (o.swapRand) swapRand(s, pid);
    if (o.roulette) { const k = Math.floor(rnd(s) * ROULETTE.length); fx(s, { k: 'roulette', pid, i: k }); log(s, `${p.name} の運命のルーレット: ${ROULETTE_NAME[k]}！`); run(s, pid, ROULETTE[k], src); }
    if (o.flip) { s.flip = { by: pid }; fx(s, { k: 'flip', on: true, pid }); log(s, `${p.name} が地図をひっくり返した！ 盤面が上下逆さになった（${p.name} の次の手番まで）`); }
    if (o.mimic) {
      const last = [...(s.recent || [])].reverse().find(x => x.pid !== pid && !card(s, x.id)?.play?.some(q => q.mimic));
      const d = last && card(s, last.id);
      fx(s, { k: 'mimic', pid, card: last?.id || null });
      if (d) { log(s, `${p.name} の鏡が「${d.name}」をまねた`); run(s, pid, d.play?.length ? d.play : d.delay || [], src); } else { log(s, `${p.name} の鏡には何も映らなかった（技+1）`); ts.sk += 1; }
    }
    if (o.randDmg) { const ins = s.players.map((q, j) => j).filter(j => s.players[j].status === 'in' && !s.players[j].atGate); if (ins.length) { const j = ins[Math.floor(rnd(s) * ins.length)]; log(s, `ルーレットの矢が ${s.players[j].name} に飛んでいった（${o.randDmg}ダメージ）`); damage(s, j, o.randDmg, 'roulette'); } }
    if (o.randCl) { const ins = s.players.map((q, j) => j).filter(j => s.players[j].status === 'in' && !s.players[j].atGate); if (ins.length) { const j = ins[Math.floor(rnd(s) * ins.length)]; fx(s, { k: 'imp', pid: j }); log(s, `物音まきの小鬼が ${s.players[j].name} のそばで騒いだ（物音+${o.randCl}）`); addClank(s, j, o.randCl); } }
    if (o.payday) { p.noUpkeep = 1; log(s, `${p.name} は次のシャッフルの給金を払わなくてよい`); }
    if (o.blockTunnel != null) { (s.blocked ||= {})[o.blockTunnel] = pid + 1; p.vpTokens.push({ id: 'rubble', vp: 2 }); fx(s, { k: 'collapse', pid, tunnel: o.blockTunnel }); log(s, `${p.name} は通路を崩してふさいだ（2点）`); }
    // ランダムの崩落: ダンジョンのどこかの通路（ふさいでも全部の部屋が入口と行き来できるもの）をくじでふさぐ
    if (o.collapseRand) for (let k = 0; k < o.collapseRand; k++) {
      const M = defs(s).map, c = M.tunnels.map((t, j) => j).filter(j => !s.blocked?.[j] && !(s.gears && gearOfTunnel(M)[j] != null) && safeToBlock(s, j));
      if (!c.length) { log(s, 'ふさげる通路がない'); break; }
      const j = c[Math.floor(rnd(s) * c.length)]; (s.blocked ||= {})[j] = pid + 1; p.vpTokens.push({ id: 'rubble', vp: 2 }); fx(s, { k: 'collapse', pid, tunnel: j }); log(s, `竜窟が崩れて、どこかの通路がふさがった（${p.name} に2点）`);
    }
    // ランダムの抜け穴: どこかの部屋から壁ひとつ向こうへ、くじで抜け穴が掘られる
    if (o.digRand) for (let k = 0; k < o.digRand; k++) {
      const pairs = []; for (const r of defs(s).map.rooms) for (const b of wallDests(s, r.id)) if (b > r.id) pairs.push([r.id, b]);
      if (!pairs.length) break;
      const [a, b] = pairs[Math.floor(rnd(s) * pairs.length)]; (s.dug ||= []).push({ a, b }); fx(s, { k: 'dig', pid, from: a, to: b }); log(s, '岩喰らいの虫が、どこかに抜け穴を掘っていた');
    }
    if (o.digTo != null) { (s.dug ||= []).push({ a: p.room, b: o.digTo }); fx(s, { k: 'dig', pid, from: p.room, to: o.digTo }); log(s, `${p.name} は新しい抜け穴を掘った`); }
    if (o.shiftTo) { const { from, to } = o.shiftTo, v = s.rooms[from].artifact; if (v && !s.rooms[to].artifact) { s.rooms[to].artifact = v; s.rooms[from].artifact = null; if (s.marks) for (const j of Object.keys(s.marks)) if (s.marks[j] === from) s.marks[j] = to; fx(s, { k: 'shift', pid, from, to, v }); log(s, `秘宝（${v}点）が隣の部屋へ転がった`); } }
    if (o.cl) addClank(s, pid, o.cl);
    if (o.allCl) s.players.forEach((q, j) => { if (q.status === 'in') addClank(s, j, o.allCl); });
    if (o.anyMarket) { ts.anyMarket = 1; log(s, `${p.name} はこの手番、どこからでも市場で買える`); }
    if (o.lockPass) { ts.lockPass = 1; log(s, `${p.name} はこの手番、錠のかかった通路も通れる`); } // 盗っ人の鍵束（錠は開かない。解錠針も使わない）
    if (o.giveTo) { const { j, id } = o.giveTo, q = s.players[j], k = p.discard.lastIndexOf(id); if (k >= 0) { p.discard.splice(k, 1); q.deck.splice(Math.floor(rnd(s) * (q.deck.length + 1)), 0, id); fx(s, { k: 'give', pid, to: j, card: id }); log(s, `${p.name} は「${card(s, id).name}」を ${q.name} の山札に混ぜた`); } }
    if (o.othersCl) s.players.forEach((q, j) => { if (j !== pid && q.status === 'in') addClank(s, j, o.othersCl); });
    // 自分の物音（場にある分）を、ダンジョンにいるほかの全員に passCl 個ずつ移す。次の席から順に。
    // 物音が足りなければそこまで。相手の立方体が尽きていれば、その人には移さない（自分に残る）
    if (o.passCl) {
      const got = [];
      for (let k = 1; k < s.players.length && p.clank > 0; k++) {
        const j = (pid + k) % s.players.length, q = s.players[j];
        if (q.status !== 'in') continue;
        const n = Math.min(o.passCl, p.clank, supply(s, q));
        if (n <= 0) continue;
        p.clank -= n; fx(s, { k: 'clank', pid, n: -n });
        addClank(s, j, n); got.push(q.name);
      }
      if (got.length) log(s, `${p.name} は物音を ${got.join('・')} に${o.passCl}つずつ移した`);
    }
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
    if (o.choose) { s.pend = { pid, kind: 'choose', opts: o.choose, labels: o.choose.map(x => x.length ? null : 'なにもしない'), rest, src }; return; }
    if (o.steal) {
      const js = nearPlayers(s, pid).filter(j => s.players[j].gold > 0).sort((a, b) => s.players[b].gold - s.players[a].gold);
      if (js.length) { s.pend = { pid, kind: 'choose', title: `金貨を最大${o.steal}盗む相手を選ぶ`, opts: js.map(j => [{ stealFrom: { j, n: o.steal } }]), labels: js.map(j => `${s.players[j].name}（金貨${s.players[j].gold}）`), rest, src }; return; }
      const rich = s.players.map((q, j) => j).filter(j => j !== pid && s.players[j].gold > 0).sort((a, b) => s.players[b].gold - s.players[a].gold)[0];
      if (rich != null && o.steal > 1) run(s, pid, [{ stealFrom: { j: rich, n: o.steal - 1 } }]); else log(s, '近くに盗める相手がいない');
    }
    if (o.give) {
      const js = nearPlayers(s, pid);
      if (js.length && p.discard.length) { s.pend = { pid, kind: 'give', js, rest, src }; return; }
      log(s, js.length ? '捨て札がない' : '近くに札を押しつける相手がいない');
    }
    if (o.aside) {
      if (p.hand.length || p.discard.length) { s.pend = { pid, kind: 'aside', rest, src }; return; }
    }
    if (o.mark) {
      const dist = stepDist(s, p.room), taken = new Set(Object.entries(s.marks || {}).filter(([j]) => +j !== pid).map(([, r]) => r));
      const rs = Object.keys(s.rooms).map(Number).filter(r => s.rooms[r].artifact && !taken.has(r) && r !== p.room).sort((a, b) => (dist.get(a) ?? 99) - (dist.get(b) ?? 99));
      if (rs.length) { s.pend = { pid, kind: 'choose', title: '予告状を置く秘宝の部屋を選ぶ（自分で取れば+7点。ほかの人が入ると物音+2）', opts: rs.map(r => [{ setMark: r }]), labels: rs.map(r => `${s.rooms[r].artifact}点の秘宝（${dist.get(r) ?? '?'}部屋先・${dirWord(s, p.room, r)}）${s.marks?.[pid] === r ? ' ※いまの予告状' : ''}`), rest, src }; return; }
      log(s, '予告状を置ける秘宝がない');
    }
    if (o.hold) {
      const is = s.row.map((id, i) => i).filter(i => s.row[i] && !(holdOf(s, i) && holdOf(s, i).pid !== pid));
      if (is.length) { s.pend = { pid, kind: 'choose', title: '取り置く列の札を選ぶ（次の自分の手番の終わりまで、ほかの人は買えない。自分は1安い）', opts: [...is.map(i => [{ holdRow: i }]), []], labels: [...is.map(i => `列${i + 1}「${card(s, s.row[i]).name}」`), '取り置かない'], rest, src }; return; }
    }
    // 星読み: 自分の山札の上を見て、好きな札を捨て札にする（足りなければ捨て札を切り直して下に足す）
    if (o.scry) {
      if (p.deck.length < o.scry && p.discard.length) { const old = p.deck; p.deck = toBottom(s, shuffle(s, p.discard)); p.discard = []; payUpkeep(s, p); p.deck = [...p.deck, ...old]; }
      const k = Math.min(o.scry, p.deck.length);
      if (k > 0) { s.peek = (s.peek || 0) + 1; s.pend = { pid, kind: 'scry', cards: p.deck.slice(-k).reverse(), rest, src }; return; }
    }
    // 塔の番人: ダンジョンの山札の上を見て、コスト以下の札を1枚手に入れる
    if (o.deckGain) {
      const k = Math.min(o.deckGain, s.deck.length), cards = s.deck.slice(-k).reverse();
      const ok = cards.map((id, i) => i).filter(i => { const c = card(s, cards[i]); return c.type === 'card' && (c.cost || 0) <= (o.gainMax ?? 99); });
      if (k > 0) { s.peek = (s.peek || 0) + 1; s.pend = { pid, kind: 'deckGain', cards, ok, max: o.gainMax ?? 99, rest, src }; return; }
    }
    if (o.foresee) {
      const k = Math.min(o.foresee, s.deck.length);
      if (k > 0) { s.peek = (s.peek || 0) + 1; s.pend = { pid, kind: 'foresee', cards: s.deck.slice(-k).reverse(), rest, src }; return; }
    }
    if (o.collapse) {
      const ts2 = defs(s).map.tunnels.map((t, j) => j).filter(j => { const t = defs(s).map.tunnels[j]; return (t.a === p.room || t.b === p.room) && !s.blocked?.[j] && !(s.gears && gearOfTunnel(defs(s).map)[j] != null) && safeToBlock(s, j); });
      if (ts2.length) { const M = defs(s).map; s.pend = { pid, kind: 'choose', title: '崩してふさぐ通路を選ぶ（ふさぐと2点。どの部屋も行き来できる通路だけ）', opts: [...ts2.map(j => [{ blockTunnel: j }]), []], labels: [...ts2.map(j => { const t = M.tunnels[j], to = t.a === p.room ? t.b : t.a; return `${dirWord(s, p.room, to)}の部屋への通路`; }), 'ふさがない'], rest, src }; return; }
      log(s, 'ふさげる通路がない');
    }
    if (o.dig) {
      const to = wallDests(s, p.room);
      if (to.length) { s.pend = { pid, kind: 'roompick', op: 'digTo', title: '抜け穴を掘る先の部屋（壁ひとつ向こう）をクリック', to, rest, src }; return; }
    }
    if (o.shift) {
      const d = stepDist(s, p.room), to = [...d].filter(([r, k]) => k <= 2 && r !== 0 && s.rooms[r]?.artifact && shiftDests(s, r).length).map(([r]) => r);
      if (to.length) { s.pend = { pid, kind: 'roompick', op: 'shiftFrom', title: '動かす秘宝の部屋（2部屋以内）をクリック', to, rest, src }; return; }
      log(s, '動かせる秘宝が近くにない');
    }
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
      const rows = rowTakeable(s, pid, o.free);
      if (rows.length) { s.pend = { pid, kind: 'takeRow', rows, free: !!o.free, rest, src }; return; }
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
  if (to === 0) { p.exitVia = from; escape(s, pid); return; }
  const r = room(s, to), st = s.rooms[to];
  if (r.crystal && how === 'walk' && !s.ts.ignoreCrystal) s.ts.crystal = true;
  revealAround(s, to, 1);
  if (s.marks) for (const [j, rm] of Object.entries(s.marks)) if (+j !== pid && rm === to) { log(s, `${p.name} は ${s.players[j].name} の予告状の部屋に入った（警報で物音+2）`); addClank(s, pid, 2); }
  if (s.turn === pid && s.ts?.wet && !r.flooded) s.ts.wet = false;
  // 王の仮面: 最初に入った人だけ（10点）
  if (r.mask && !s.maskTaken) { s.maskTaken = true; p.vpTokens.push({ id: 'mask', vp: defs(s).rules.maskVp || 10 }); fx(s, { k: 'mask', pid }); log(s, `${p.name} は「黄金の王の仮面」を手に入れた（${defs(s).rules.maskVp || 10}点）`); }
  // 金貨の部屋: 人ごとに初めて入ったときだけ
  if (r.coin && !(p.coinTook ||= {})[to]) { p.coinTook[to] = 1; p.gold += r.coin; fx(s, { k: 'gold', pid, n: r.coin }); log(s, `${p.name} は${r.name || '部屋'}で金貨${r.coin}枚を拾った`); }
  catacombRoom(s, pid, to);
  if (p.status !== 'in') return;
  altarRoom(s, pid, to);
  // 秘密
  // 繭の部屋（蜘蛛の巣）: 剣1で切り開くまで中身を取れない
  if (r.cocoon && !s.cocoonOpen?.[to]) { cocoonRoom(s, pid, to); return; }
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
function cocoonRoom(s, pid, to) {
  if (s.turn !== pid || s.pend) return;
  if (!(s.ts.sw >= 1)) { fx(s, { k: 'cocoonNo', pid, room: to }); return; }
  const r = room(s, to);
  s.pend = { pid, kind: 'choose', title: '絹の繭（剣1で切り開くと中身が取れる。開いた繭はだれでも取れる）', opts: [[{ sw: -1 }, { cocoonCut: to }], []], labels: [`剣1を払って切り開く（${r.cocoonGold ? '金貨' + r.cocoonGold : r.secret === 'big' ? '大きな秘密' : '小さな秘密'}）`, 'やめる'], rest: [] };
}
function secretDef(s, id) { const D = defs(s); return [...D.secrets.small, ...D.secrets.big, ...(D.secrets.prisoner || []), ...(D.secrets.abyss || [])].find(x => x.id === id); }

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
  if (d.wander) moveWander(s);
  if (d.keep) p.secrets.push(id);
  else if (d.use) run(s, pid, d.use);
}
function escape(s, pid) {
  const p = s.players[pid];
  const oe = [...p.deck, ...p.hand, ...p.discard, ...p.play].map(id => card(s, id)?.onEscape).filter(Boolean);
  // 竜の襲撃は脱出したあとに起こす（脱出した本人は傷つかない）
  const ops = oe.flat(), atk = ops.filter(o => o.dragonAttack).length;
  if (oe.length) { log(s, `${p.name} の帰還の札が効いた`); fx(s, { k: 'onEscape', pid }); run(s, pid, ops.filter(o => !o.dragonAttack)); }
  p.status = 'escaped'; p.delayed = [];
  p.order = s.players.filter(q => q.status === 'escaped').length;
  p.clank = 0;
  log(s, `${p.name} が秘宝を抱えて地上へ脱出した！`);
  fx(s, { k: 'escape', pid });
  if (!s.countdown) s.countdown = { by: pid, step: 0 };
  for (let k = 0; k < atk; k++) { log(s, '角笛の音で竜が目を覚ました'); dragonAttack(s, 0); }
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
  if (!s.over && !s.pend) askUpkeep(s);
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
        else beginEntrance(s);
        return;
      }
      case 'entrance': { // どの入口から潜るか（スタートプレイヤーから順に）
        if (a.t != null) return { err: 'どの入口から潜るかを先に選んでください' };
        const e = pd.opts[a.i]; if (e == null) return { err: '選択肢がない' };
        s.pend = null; p.room = e; delete p.atGate;
        fx(s, { k: 'entrance', pid, room: e });
        log(s, `${p.name} は「${room(s, e)?.name || '入口'}」から潜る`);
        const nx = pd.next.filter(i => s.players[i].atGate);
        if (nx.length) { s.pend = { pid: nx[0], kind: 'entrance', opts: pd.opts, next: nx.slice(1) }; log(s, `${s.players[nx[0]].name}（${s.order.indexOf(nx[0]) + 1}番手）がどの入口から潜るかを選んでいます`); }
        return;
      }
      case 'choose': {
        const o = pd.opts[a.i]; if (!o) return { err: '選択肢がない' };
        s.pend = null; run(s, pid, [...o, ...pd.rest], pd.src);
        if (pd.vq) nextVote(s, pd.vq);
        return;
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
        // 札の処分（市場）: 山札からも選べる（山札は札の名前 a.id で選ぶ）。選んだら金貨を払う
        if (pd.price && p.gold < pd.price) return { err: `金貨が${pd.price}必要` };
        let c;
        if (a.zone === 'deck' && pd.deck) { const j = p.deck.lastIndexOf(a.id); if (j < 0) return { err: 'カードがない' }; [c] = p.deck.splice(j, 1); }
        else { const zone = a.zone === 'hand' ? p.hand : p.discard; if (a.i == null || zone[a.i] == null) return { err: 'カードがない' }; [c] = zone.splice(a.i, 1); }
        p.trashed.push(c);
        if (pd.price) { p.gold -= pd.price; fx(s, { k: 'gold', pid, n: -pd.price }); }
        fx(s, { k: 'trash', pid, card: c }); log(s, `${p.name} は${pd.price ? `金貨${pd.price}で` : ''}「${card(s, c).name}」を除外した`);
        s.pend = null; continueRest(s, pd); return;
      }
      case 'cycle': {
        const is = [...new Set(a.is || [])].filter(i => p.hand[i] != null).sort((x, y) => y - x);
        for (const i of is) { const [c] = p.hand.splice(i, 1); p.discard.push(c); }
        if (is.length) { const k = drawCards(s, p, is.length); log(s, `${p.name} は手札を${is.length}枚捨てて${k}枚引いた`); }
        s.pend = null; continueRest(s, pd); return;
      }
      case 'give': { // 捨て札の札を1枚選ぶ → 相手が1人ならその人、2人以上なら選ぶ
        if (a.skip) { s.pend = null; continueRest(s, pd); return; }
        if (a.i == null || p.discard[a.i] == null) return { err: 'カードがない' };
        const id = p.discard[a.i];
        if (pd.js.length === 1) { s.pend = null; run(s, pid, [{ giveTo: { j: pd.js[0], id } }, ...pd.rest], pd.src); return; }
        s.pend = { pid, kind: 'choose', title: `「${card(s, id).name}」を混ぜる相手を選ぶ`, opts: pd.js.map(j => [{ giveTo: { j, id } }]), labels: pd.js.map(j => s.players[j].name), rest: pd.rest, src: pd.src }; return;
      }
      case 'aside': { // 手札か捨て札の札を、ゲームの終わりまで除外（点数には数える）
        if (a.skip) { s.pend = null; continueRest(s, pd); return; }
        const zone = a.zone === 'hand' ? p.hand : p.discard;
        if (a.i == null || zone[a.i] == null) return { err: 'カードがない' };
        const [c] = zone.splice(a.i, 1); (p.aside ||= []).push(c); fx(s, { k: 'trash', pid, card: c });
        log(s, `${p.name} は「${card(s, c).name}」をギルドの隠し部屋にしまった（終わりまで除外・点数には数える）`);
        s.pend = null; continueRest(s, pd); return;
      }
      case 'upkeep': { // 給金を払う札を選ぶ（keep: pd.cards の番号）。選ばなかった札は除外
        const keep = [...new Set(a.keep || [])].filter(i => pd.cards[i] != null), cost = keep.reduce((t, i) => t + card(s, pd.cards[i]).upkeep, 0);
        if (cost > p.gold) return { err: `金貨が足りない（${cost}必要）` };
        p.gold -= cost; if (cost) { fx(s, { k: 'gold', pid, n: -cost }); log(s, `${p.name} は給金に金貨${cost}を払った`); }
        pd.cards.forEach((id, i) => {
          if (keep.includes(i)) p.deck.splice(Math.floor(rnd(s) * (p.deck.length + 1)), 0, id);
          else { p.trashed.push(id); fx(s, { k: 'trash', pid, card: id }); log(s, `${p.name} は「${card(s, id).name}」に給金を払えず、手放した`); }
        });
        p.unpaid = []; s.pend = null; return;
      }
      case 'takeRow': {
        if (a.skip) { s.pend = null; continueRest(s, pd); return; }
        if (!pd.rows.includes(a.row) || !s.row[a.row] || !rowTakeable(s, pid, pd.free).includes(a.row)) return { err: '選べない札' };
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
      case 'scry': { // 自分の山札の上の札から、捨て札にするものを選ぶ（is: pd.cards の番号）
        const is = new Set((a.is || []).filter(i => pd.cards[i] != null));
        const k = pd.cards.length, top = p.deck.slice(-k).reverse();
        if (top.join() !== pd.cards.join()) { s.pend = null; continueRest(s, pd); return; }
        const keep = pd.cards.filter((_, i) => !is.has(i)), dis = pd.cards.filter((_, i) => is.has(i));
        p.deck = [...p.deck.slice(0, p.deck.length - k), ...keep.slice().reverse()]; p.discard.push(...dis);
        log(s, `${p.name} は自分の山札の上${k}枚を見て、${dis.length}枚を捨て札にした`);
        s.pend = null; continueRest(s, pd); return;
      }
      case 'deckGain': { // ダンジョンの山札の上から1枚手に入れる（i: pd.cards の番号）
        if (a.skip || !pd.ok.length) { s.pend = null; continueRest(s, pd); return; }
        if (!pd.ok.includes(a.i)) return { err: '選べない札' };
        const id = pd.cards[a.i], j = s.deck.lastIndexOf(id);
        s.pend = null;
        if (j >= 0) {
          s.deck.splice(j, 1); p.discard.push(id); fx(s, { k: 'buy', pid, card: id });
          log(s, `${p.name} はダンジョンの山札から「${card(s, id).name}」を手に入れた`);
          const acq = card(s, id).acquire || card(s, id).onBuy; if (acq) run(s, pid, acq, id);
        }
        if (!s.pend) continueRest(s, pd); return;
      }
      case 'foresee': { // 山札の上の札から、底へ送るものを選ぶ（is: pd.cards の番号）
        const is = new Set((a.is || []).filter(i => pd.cards[i] != null));
        const k = pd.cards.length, top = s.deck.slice(-k).reverse();
        if (top.join() !== pd.cards.join()) { s.pend = null; continueRest(s, pd); return; }
        const keep = pd.cards.filter((_, i) => !is.has(i)), bot = pd.cards.filter((_, i) => is.has(i));
        s.deck = [...bot, ...s.deck.slice(0, s.deck.length - k), ...keep.slice().reverse()];
        plog(s, pid, `${p.name} は山札の上を見て、${bot.length}枚を底へ送った`, `${p.name} は山札の上を見て、${bot.length}枚を底へ送った`);
        s.pend = null; continueRest(s, pd); return;
      }
      case 'roompick': {
        if (a.skip) { s.pend = null; continueRest(s, pd); return; }
        if (!pd.to.includes(a.room)) return { err: '選べない部屋' };
        if (pd.op === 'shiftFrom') { const to = shiftDests(s, a.room); s.pend = { ...pd, op: 'shiftTo', from: a.room, to, title: '秘宝を転がす先（隣の空いた部屋）をクリック' }; return; }
        s.pend = null; run(s, pid, [{ [pd.op]: pd.op === 'shiftTo' ? { from: pd.from, to: a.room } : a.room }, ...pd.rest], pd.src); return;
      }
      case 'artifact': {
        s.pend = null;
        if (a.take) {
          const st = s.rooms[pd.room];
          p.artifacts.push(st.artifact); st.artifact = null;
          if (s.marks) for (const j of Object.keys(s.marks)) if (s.marks[j] === pd.room) { if (+j === pid) { p.vpTokens.push({ id: 'yokoku', vp: 7 }); fx(s, { k: 'yokoku', pid }); log(s, `${p.name} は予告どおりに秘宝を盗んだ（+7点）`); } delete s.marks[j]; }
          log(s, `${p.name} は秘宝（${pd.v}点）を手に入れた！ 竜の怒りが高まる`);
          fx(s, { k: 'artifact', pid, room: pd.room, v: pd.v });
          rage(s, 1);
          reactAll(s, 'artifact');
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
      playCard(s, pid, c);
      return;
    }
    case 'playDeck': { // 山札にある「底へ行く札」を出す
      const j = p.deck.findIndex(id => id === a.id && card(s, id).bottom);
      if (j < 0) return { err: '山札にない' };
      const [c] = p.deck.splice(j, 1);
      log(s, `${p.name} は山札から「${card(s, c).name}」を出した`);
      playCard(s, pid, c);
      return;
    }
    case 'playAll': {
      while (p.hand.length && !s.pend && p.status === 'in') { const c = p.hand.shift(); playCard(s, pid, c); }
      return;
    }
    case 'buy': { // 列（a.row）か常設（a.res）
      const id = a.row != null ? s.row[a.row] : a.res;
      if (!id) return { err: 'カードがない' };
      if (a.res && !(s.reserve[id] > 0)) return { err: '売り切れ' };
      const c = card(s, id);
      const can = canBuy(s, pid, id, a.row); if (!can.ok) return { err: can.why };
      if (c.type === 'monster') {
        ts.sw -= c.sw;
        if (a.row != null) { s.row[a.row] = null; s.ddiscard.push(id); }
        else if (c.limited) s.reserve[id]--; // 数に限りのある常設の怪物（最下層）
        fx(s, { k: 'fight', pid, card: id, row: a.row, res: a.res });
        (p.kills ||= {})[id] = (p.kills[id] || 0) + 1; // 倒した怪物の記録（終了後のデッキ一覧で見せる）
        log(s, `${p.name} は「${c.name}」を倒した`);
        run(s, pid, c.reward || [], id);
        return;
      }
      ts.sk -= can.cost;
      if (a.row != null) s.row[a.row] = null; else s.reserve[id]--;
      if (c.type === 'device') {
        if (a.row != null) s.ddiscard.push(id);
        fx(s, { k: 'device', pid, card: id, row: a.row });
        log(s, `${p.name} は「${c.name}」を使った`);
        run(s, pid, c.reward || [], id);
      } else {
        p.discard.push(id); ts.bought++;
        fx(s, { k: 'buy', pid, card: id, row: a.row, res: a.res });
        log(s, `${p.name} は「${card(s, seenId(s, id)).name}」を手に入れた`);
        const acq = c.acquire || c.onBuy; // 買った瞬間の効果
        if (acq) run(s, pid, acq, id);
      }
      return;
    }
    case 'spendScale': { // 竜鱗を1枚、技・剣・足のどれか1に替える
      if (!(p.scales > 0)) return { err: '竜鱗がない' };
      if (!['sk', 'sw', 'bt'].includes(a.as)) return { err: '替え先がない' };
      p.scales--; ts[a.as] += 1; fx(s, { k: 'scale', pid, n: -1 });
      log(s, `${p.name} は竜鱗を${{ sk: '技', sw: '剣', bt: '足' }[a.as]}1に替えた`);
      return;
    }
    case 'stash': { // 手札の札を隠し金庫へ伏せる
      const id = p.hand[a.i]; if (id == null) return { err: 'カードがない' };
      if (!card(s, id).stash) return { err: 'この札は金庫に入れられない' };
      p.hand.splice(a.i, 1); p.stashed.push(id); fx(s, { k: 'stash', pid });
      log(s, `${p.name} は札を1枚、隠し金庫に伏せた`);
      return;
    }
    case 'hire': { // 列の怪物を金貨で雇う
      const id = s.row[a.row]; if (!id) return { err: 'カードがない' };
      const c = card(s, id); if (!c.hire) return { err: '雇えない' };
      const can = canBuy(s, pid, id, a.row); if (!can.ok && !/^剣が/.test(can.why)) return { err: can.why };
      if (p.gold < c.hire.gold) return { err: `金貨が${c.hire.gold}必要` };
      p.gold -= c.hire.gold; fx(s, { k: 'gold', pid, n: -c.hire.gold });
      s.row[a.row] = null; s.ddiscard.push(id); p.discard.push(c.hire.as);
      fx(s, { k: 'buy', pid, card: c.hire.as, row: a.row });
      log(s, `${p.name} は金貨${c.hire.gold}で「${c.name}」を雇い、「${card(s, c.hire.as).name}」が仲間になった`);
      return;
    }
    case 'rotate': { // 部品を1つ使って歯車の部屋を回す（地図「古猿の神殿」）
      if (!s.gears) return { err: 'この地図に歯車の部屋はない' };
      if (!rotatePend(s, pid, true)) return { err: '回せる歯車の部屋が近くにない（同じ印の部品が要る）' };
      return;
    }
    case 'mine': { // 鉱脈を掘る（地図「ドワーフの鉱山」）
      const r = room(s, p.room), v = r?.vein;
      if (!v || !s.veins) return { err: 'ここに鉱脈はない' };
      if (s.veins[p.room] != null) return { err: 'もう掘られている' };
      if (ts.sk < v.cost) return { err: `技が${v.cost}必要` };
      ts.sk -= v.cost; p.gold += v.gold; s.veins[p.room] = pid; p.veins = (p.veins || 0) + 1; p.veinDeep = Math.max(p.veinDeep || 0, r.y); ts.mined = true;
      fx(s, { k: 'mine', pid, room: p.room, gold: v.gold }); fx(s, { k: 'gold', pid, n: v.gold });
      log(s, `${p.name} は鉱脈を掘った（金貨+${v.gold}。この手番はもう歩けない）`);
      return;
    }
    case 'move': {
      const e = exits(s, p.room).find(x => x.i === a.tunnel);
      if (!e) return { err: 'その通路はない' };
      const ok = canMove(s, pid, e); if (!ok.ok) return { err: ok.why };
      ts.bt -= moveCost(e.t, s, pid);
      if (s.tparts && s.tparts[a.tunnel]) { const k = s.tparts[a.tunnel]; delete s.tparts[a.tunnel]; gainPart(s, pid, k); }
      if (e.t.lift) { p.gold -= 1; fx(s, { k: 'gold', pid, n: -1 }); log(s, `${p.name} は昇降機を使った（金貨−1）`); }
      if (webBlocks(s, e.t)) {
        const k = webKey(e.t), v = s.webVals[k] || 1;
        if (!ts.ignoreWeb && ts.sw >= 1) ts.sw -= 1;
        s.webs[k] = pid; p.vpTokens.push({ id: 'web', vp: v });
        fx(s, { k: 'web', pid, tunnel: a.tunnel });
        plog(s, pid, `${p.name} は蜘蛛の巣を払った（巣の点 ${v}）`, `${p.name} は蜘蛛の巣を払った`);
      }
      if (e.t.curse) { log(s, `${p.name} は呪いの通路を通った`); addCurse(s, pid, e.t.curse); }
      if (e.t.noise) { addClank(s, pid, e.t.noise); log(s, `${p.name} は物音の通路を通った（物音+${e.t.noise}）`); }
      if (e.t.lock && !p.items.key && !(s.openLocks ||= {})[e.i]) {
        if (ts.lockPass) log(s, `${p.name} は鍵束で錠を開けて通った（錠はかかったまま）`);
        else { p.picks--; s.openLocks[e.i] = 1; fx(s, { k: 'pick', pid, n: -1 }); log(s, `${p.name} は解錠針で錠を開けた（以後は誰でも通れる）`); }
      }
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
      const m = D.market.find(x => x.id === a.item);
      if (!m) return { err: '売り切れ' };
      if (!shopOk(shopAt(s, pid), m)) return { err: m.shop === 'abyss' ? '奈落の商人の部屋にいるときだけ買える' : 'ここに市場はない' };
      if (!(s.market[m.id] > 0)) return { err: '売り切れ' };
      if (m.onePer && p.items[m.id]) return { err: `「${m.name}」は1人1つまで` };
      const price = itemPrice(s, m);
      if (p.gold < price) return { err: `金貨が${price}必要` };
      // 札の処分: 選んでから払う（やめてもよい）
      if (m.service === 'purge') { if (!(p.hand.length + p.discard.length + p.deck.length)) return { err: '除外できる札がない' }; s.pend = { pid, kind: 'trash', deck: true, price, rest: [], src: null, optional: true }; return; }
      p.gold -= price; s.market[m.id]--;
      if (m.id === 'crown') { const k = m.count - s.market[m.id] - 1; p.crowns.push(m.vp[k] ?? m.vp[m.vp.length - 1]); }
      else p.items[m.as || m.id] = (p.items[m.as || m.id] || 0) + 1;
      fx(s, { k: 'market', pid, item: m.id });
      if (m.onBuy) run(s, pid, m.onBuy);
      log(s, `${p.name} は${m.shop === 'abyss' ? '奈落の商人' : '市場'}で「${m.name}」を買った`);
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
  if (s.holds) { s.holds = s.holds.filter(h => s.row[h.row] === h.id && (h.pid !== pid || --h.left > 0)); if (!s.holds.length) delete s.holds; }
  // いたずら箱: 列にいるあいだの効果（物音まきの小鬼）と、1手番買われなかった無口な札
  for (let i = 0; i < s.row.length && !s.over; i++) {
    const id = s.row[i]; if (!id) continue; const c = card(s, id);
    if (c.rowTick) run(s, pid, c.rowTick, id);
    if (c.talk && s.ts?.rowStart?.[i] === id) {
      s.row[i] = null; p.discard.push(id); s.talkN = (s.talkN || 0) + 1;
      const text = TALK_ROW[s.talkN % TALK_ROW.length];
      fx(s, { k: 'talk', card: id, pid, row: i, text }); fx(s, { k: 'buy', pid, card: id, row: i });
      log(s, `「${c.name}」がしゃべった「${text}」→ ${p.name} が買ったことになった`);
    }
  }
  // 列の補充
  const fresh = [];
  for (let i = 0; i < s.row.length; i++) if (s.row[i] == null) { const c = drawDungeon(s); s.row[i] = c; if (c) fresh.push({ i, c }); }
  if (fresh.length) fx(s, { k: 'refill', cards: fresh });
  for (const f of fresh) {
    const c = card(s, f.c);
    if (c.arrive) { fx(s, { k: 'arrive', card: f.c, i: f.i }); log(s, `「${c.name}」が現れた！`); run(s, pid, c.arrive, f.c); }
    if (c.vote) (s.votes ||= []).push(f.c);
  }
  if (s.ts?.wet && p.status === 'in' && room(s, p.room)?.flooded && !p.items.diving) { log(s, `${p.name} は水の中で息が続かなかった（1ダメージ）`); damage(s, pid, 1, 'water'); }
  if (fresh.some(f => card(s, f.c).fire) && !s.over) dragonAttack(s, 0);
  for (let k = 0; k < (s.ts?.endFire || 0) && !s.over; k++) { log(s, `${p.name} の札の代償: 竜が火を吐く！`); dragonAttack(s, 0); }
  // 渡り鳥の札: 場から、次の人（手番の向きに、ダンジョンにいる人）の捨て札へ飛んでいく
  for (const id of p.play.filter(x => card(s, x)?.migrate)) {
    const j = nextInDungeon(s, pid); if (j == null) break;
    p.play.splice(p.play.indexOf(id), 1); s.players[j].discard.push(id);
    const others = p.play.filter(x => !card(s, x)?.migrate), w = others.length ? others[Math.floor(rnd(s) * others.length)] : null;
    if (w) { p.play.splice(p.play.indexOf(w), 1); s.players[j].discard.push(w); }
    fx(s, { k: 'migrate', pid, to: j, card: id, with: w }); log(s, `「${card(s, id).name}」が${w ? `「${card(s, w).name}」をくわえて` : ''} ${s.players[j].name} の捨て札へ飛んでいった`);
  }
  // 片付け
  if (p.status === 'in') {
    p.discard.push(...p.play, ...p.hand); p.play = []; p.hand = [];
    drawCards(s, p, R.handSize);
  } else { p.discard.push(...p.play, ...p.hand); p.play = []; p.hand = []; }
  s.pend = null;
  if (s.over) return;
  if (s.ts?.extraTurn && p.status === 'in') { s.inExtra = true; fx(s, { k: 'extraTurn', pid }); log(s, `${p.name} の追加の手番`); startTurn(s); nextVote(s); return; }
  s.inExtra = false;
  nextPlayer(s);
  startTurn(s);
  nextVote(s);
}
// 拡張「旅の仲間たち」の分かれ道: 現れた札ごとに、ダンジョンにいる全員が（いまの手番の人から順に）1つずつ選ぶ
function nextVote(s, vq) {
  if (s.over || s.pend) return;
  while (true) {
    if (!vq) { if (!s.votes?.length) { delete s.votes; return; } const id = s.votes.shift(); const order = s.order || s.players.map((_, i) => i); const k = order.indexOf(s.turn); vq = { card: id, queue: [...order.slice(k), ...order.slice(0, k)].filter(j => s.players[j].status === 'in') }; }
    if (!vq.queue.length) { vq = null; continue; }
    const pid = vq.queue[0], c = card(s, vq.card);
    s.pend = { pid, kind: 'choose', title: `「${c.name}」が現れた！ 1つ選ぶ（全員が選ぶ）`, opts: c.vote, labels: c.vote.map(o => o.length ? null : 'なにもしない'), rest: [], vq: { card: vq.card, queue: vq.queue.slice(1) }, src: vq.card };
    return;
  }
}
// かけつけ: ほかの人の手番に、手札にあれば自動で出る
function reactAll(s, on) {
  s.players.forEach((q, j) => {
    if (j === s.turn || q.status !== 'in') return;
    for (const id of [...q.hand]) {
      const c = card(s, id); if (c.react?.on !== on) continue;
      if (on === 'attack' && c.react.ops.every(o => o.bagBack) && !q.bag) continue; // 袋に自分の玉がなければ出さない
      q.hand.splice(q.hand.indexOf(id), 1); q.discard.push(id);
      fx(s, { k: 'react', pid: j, card: id }); log(s, `${q.name} の「${c.name}」がかけつけた！`);
      run(s, j, c.react.ops, id);
    }
  });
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
  const cards = [...p.deck, ...p.hand, ...p.discard, ...p.play, ...(p.aside || []), ...(p.unpaid || [])];
  const b = {
    artifacts: p.artifacts.reduce((a, v) => a + v, 0),
    cards: cards.reduce((a, id) => a + (card(s, id).vp || 0) + vpRule(s, i, card(s, id).vpRule, cards), 0),
    gold: p.gold * R.goldVp,
    tokens: p.vpTokens.reduce((a, t) => a + t.vp, 0),
    crowns: p.crowns.reduce((a, v) => a + v, 0) + D.market.reduce((a, m) => a + (typeof m.vp === 'number' ? (p.items[m.id] || 0) * m.vp : 0), 0),
    escape: p.status === 'escaped' ? R.escapeBonus : 0,
    curses: -(p.curses || 0) * (R.curseVp || 2),
    mine: mineBonus(s, i),
    parts: partsScore(s, p),
    wound: woundBonus(s, i),
    scales: p.scales || 0,
    stash: (p.stashed || []).reduce((a, id) => a + (card(s, id)?.stash || 0), 0),
  };
  let total = Object.values(b).reduce((a, v) => a + v, 0);
  if (p.status === 'out' && p.deep) total = 0;
  return { ...b, total, zero: p.status === 'out' && p.deep };
}
// 竜の傷の順位点: いちばん多い人（同じ数なら全員）に6点、その次に多い人に3点（1つ以上付けた人だけ）
export function woundBonus(s, i) {
  const w = s.players.map(q => q.wounds || 0); if (!(w[i] > 0)) return 0;
  const vals = [...new Set(w.filter(x => x > 0))].sort((a, b) => b - a);
  return w[i] === vals[0] ? 6 : w[i] === vals[1] ? 3 : 0;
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
  // 自分が脱出・気絶して手番がもう来ない人には、ほかの人の点（秘密・隠し金庫の中身）も見せる
  const doneFor = s.players[pid] && s.players[pid].status !== 'in';
  o.players.forEach((p, i) => {
    // ゲームが終わったら全員の札を見せる（山札は順番を伏せて並べ替え）
    p.deckN = p.deck.length; p.deck = i === pid || s.over ? p.deck.slice().sort() : [];
    if (i !== pid && !s.over) { p.handN = p.hand.length; p.hand = []; }
    if (i !== pid && !s.over && !doneFor) { p.secrets = p.secrets.map(() => '?'); p.vpTokens = p.vpTokens.map(t => PUBLIC_TOKENS.includes(t.id) ? t : { id: '?', vp: 0 }); p.stashed = (p.stashed || []).map(() => '?'); }
  });
  o.deckN = o.deck.length; o.deck = [];
  if (['foresee', 'scry', 'deckGain'].includes(o.pend?.kind) && o.pend.pid !== pid) o.pend.cards = o.pend.cards.map(() => '?');
  if (o.webVals && !s.over) o.webVals = {};
  if (o.gears && !s.over) o.players.forEach((p, i) => { if (i !== pid) { const n = PART_KINDS.reduce((a, k) => a + (p.parts?.[k] || 0), 0); p.parts = { hidden: n }; } });
  o.rng = 0;
  o.log = o.log.map(t => logText(t, pid));
  for (const r of Object.values(o.rooms)) { r.secretN = r.secrets.length; r.secrets = r.secrets.map(() => '?'); }
  if (o.prisoners) o.prisoners = o.prisoners.map(() => '?');
  if (o.bigPool) o.bigPool = o.bigPool.map(() => '?');
  return o;
}

// みんなの前で手に入れる点（伏せない）
export const PUBLIC_TOKENS = ['idol', 'medal', 'mask', 'glory', 'horn', 'yokoku', 'rubble', 'nk_trophy', 'nk_kubikazari'];
// 部屋からの歩数（向き・錠は無視。掘った通路は含む）
// 壁ひとつ向こうの部屋: いる部屋に接する「壁」（通路で囲まれた面）のふちにある部屋のうち、まだつながっていない部屋。
// 掘る抜け穴はまっすぐで、ほかの通路と交差せず、ほかの部屋の上も通らない（＝その壁の中だけを通る）
export function wallDests(s, from) {
  const M = defs(s).map, pt = new Map(M.rooms.map(r => [r.id, r])); pt.set(0, M.exit);
  const edges = M.tunnels.map(t => [t.a, t.b]); for (const d of s.dug || []) edges.push([d.a, d.b]);
  if (M.entrances) M.entrances.forEach((e, k) => { if (M.exitAt && e !== M.exitAt) return; pt.set(-1 - k, M.exits?.[k] || { x: room(s, e).x, y: 40 }); edges.push([e, -1 - k]); }); else edges.push([M.start, 0]);
  const nb = new Map(); const add = (a, b) => { if (!nb.has(a)) nb.set(a, []); if (!nb.get(a).includes(b)) nb.get(a).push(b); };
  for (const [a, b] of edges) { add(a, b); add(b, a); }
  const ang = (a, b) => Math.atan2(pt.get(b).y - pt.get(a).y, pt.get(b).x - pt.get(a).x);
  for (const [v, l] of nb) l.sort((x, y) => ang(v, x) - ang(v, y));
  // 面をたどる（u→v の次は、v のまわりで u のひとつ手前の隣へ）
  const seen = new Set(), faces = [];
  for (const [u, l] of nb) for (const v of l) {
    if (seen.has(u + '>' + v)) continue;
    const f = []; let a = u, b = v, g = 0;
    while (!seen.has(a + '>' + b) && g++ < 10000) { seen.add(a + '>' + b); f.push(a); const L = nb.get(b), c = L[(L.indexOf(a) - 1 + L.length) % L.length]; a = b; b = c; }
    faces.push(f);
  }
  const area = f => Math.abs(f.reduce((acc, id, i) => { const p = pt.get(id), q = pt.get(f[(i + 1) % f.length]); return acc + p.x * q.y - q.x * p.y; }, 0));
  const outer = faces.reduce((m, f) => (area(f) > area(m) ? f : m), faces[0]); // 地図の外側の面は壁ではない
  const cross = (p, q, r, t) => { const d = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); return d(p, q, r) * d(p, q, t) < 0 && d(r, t, p) * d(r, t, q) < 0; };
  const near = (p, q, r) => { const dx = q.x - p.x, dy = q.y - p.y, L = dx * dx + dy * dy, k = Math.max(0, Math.min(1, ((r.x - p.x) * dx + (r.y - p.y) * dy) / L)); return Math.hypot(p.x + k * dx - r.x, p.y + k * dy - r.y) < 40; };
  const A = pt.get(from), out = new Set();
  for (const f of faces) {
    if (f === outer || !f.includes(from)) continue;
    for (const b of f) {
      if (b === from || b <= 0 || out.has(b) || nb.get(from)?.includes(b)) continue;
      const B = pt.get(b);
      if (edges.some(([c, d]) => c !== from && d !== from && c !== b && d !== b && cross(A, B, pt.get(c), pt.get(d)))) continue;
      if (M.rooms.some(r => r.id !== from && r.id !== b && near(A, B, r))) continue;
      out.add(b);
    }
  }
  return [...out];
}
function stepDist(s, from) {
  const d = new Map([[from, 0]]); let edge = [from];
  while (edge.length) { const nx = []; for (const x of edge) for (const y of adjacent(s, x)) if (!d.has(y)) { d.set(y, d.get(x) + 1); nx.push(y); } edge = nx; }
  return d;
}
// 秘宝を転がせる先: 隣の、秘宝のない部屋（地上・入口は除く）
function shiftDests(s, from) { return adjacent(s, from).filter(r => r !== 0 && !s.rooms[r]?.artifact && !room(s, r)?.entrance); }
// 通路 j をふさいでも、入口から行ける部屋・入口へ戻れる部屋が減らないか（一方通行を守る。歯車の部屋の通路は閉じているものとして調べる）
// strict: 鍵の要る通路（開いていない錠）・昇降機は通れないものとして調べる
function reachSet(s, extra, strict) {
  const M = defs(s).map, gt = s.gears ? gearOfTunnel(M) : {}, fw = new Map(), bw = new Map();
  const add = (m, a, b) => (m.get(a) || m.set(a, []).get(a)).push(b);
  M.tunnels.forEach((t, j) => { if (j === extra || s.blocked?.[j] || gt[j] != null) return; if (strict && ((t.lock && !s.openLocks?.[j]) || t.lift)) return; add(fw, t.a, t.b); add(bw, t.b, t.a); if (!t.oneway) { add(fw, t.b, t.a); add(bw, t.a, t.b); } });
  for (const d of s.dug || []) { add(fw, d.a, d.b); add(fw, d.b, d.a); add(bw, d.a, d.b); add(bw, d.b, d.a); }
  const walk = m => { const E = entrancesOf(M), seen = new Set(E), q = E.slice(); while (q.length) { const x = q.pop(); for (const y of m.get(x) || []) if (!seen.has(y)) { seen.add(y); q.push(y); } } return seen; };
  const f = walk(fw), b = walk(bw); return [...f].filter(x => b.has(x));
}
// 通路をふさいでも、入口と行き来できる部屋が減らない（鍵なし・昇降機なしの道でも減らない）ときだけふさげる
function safeToBlock(s, j) {
  for (const strict of [false, true]) { const before = reachSet(s, -1, strict), after = new Set(reachSet(s, j, strict)); if (!before.every(x => after.has(x))) return false; }
  return true;
}
// 札を出す（遅れて効く札は次の手番へ、号令が残っていれば仲間の効果を2回）
function playCard(s, pid, c) {
  const p = s.players[pid], d = card(s, c);
  p.play.push(c); fx(s, { k: 'play', pid, card: c });
  (s.recent ||= []).push({ pid, id: c }); if (s.recent.length > 8) s.recent.shift();
  if (d.talk) { s.talkN = (s.talkN || 0) + 1; fx(s, { k: 'talk', card: c, pid, text: TALK_PLAY[s.talkN % TALK_PLAY.length] }); }
  if (d.delay) { p.delayed.push(d.delay); log(s, `「${d.name}」は次の手番の始めに効く`); return; }
  let ops = d.play || [];
  if (s.ts?.echo > 0 && d.tags?.includes('companion')) { s.ts.echo--; ops = [...ops, ...ops]; log(s, `号令で「${d.name}」の効果が2回起きる`); }
  run(s, pid, ops, c);
}

// 秘密の種類（大／小）を返す（UI用）
export { secretDef };
