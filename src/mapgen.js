// ランダム地図の生成と検査。同じ種（seed）からは必ず同じ地図ができる（通信相手も同じ地図を作れる）。
// そのため、並べ替え（sort）の比べ方の中でくじ（R()）を引かないこと。比べる回数は JS の実装ごとに違う。
// どの環境でも同じかは tests/mapprint.js で確かめる（Node は tests/test.js、ブラウザはコンソールから）。
//
// 形の決め方:
//   入口（1部屋）→ 上層 4 段 → 深層 6 段。各段 2〜4 部屋を左右にばらして置く。
//   隣り合う段どうしは交差しないようにつなぎ、同じ段の隣どうしも時々つなぐ。
//   通路に「足+1」「牙（怪物）」「錠」「一方通行」を振り、部屋に市場・水晶洞・秘宝・秘密を置く。
// 偏りの防ぎ方:
//   作った地図を analyze() で測り、TARGET の範囲から外れたら作り直す（最大 MAX_TRY 回）。
//   上層まわりの範囲は手作りの標準地図「竜窟」を基準にし、深層を2段深くしてからは
//   生成した地図の分布の両端（およそ5%ずつ）を切るように決めている。

export const TARGET = {
  rooms: [31, 36],          // 部屋の数（入口を含む）
  firstArt: [6, 7],         // 入口から一番近い秘宝までの足
  firstDeepArt: [6, 7],     // 入口から一番近い深層の秘宝までの足
  bestArt: [10, 12],         // 入口から最高点の秘宝までの足
  deepSwords: [0, 2],       // 一番近い深層の秘宝へ、足が最小の道で出会う牙の数（最小）
  monTotal: [11, 15],        // 地図全体の牙の合計
  footTotal: [8, 11],       // 地図全体の「足+」の合計
  deepTrip: [15, 20],     // 深層の秘宝までの往復の足（平均）
  deepTripMon: [0, 1.3],    // その往復で出会う牙（平均）。多いと深層で倒れやすい
  marketDetour: [0, 1.5],   // 深層の秘宝へ向かう途中で市場に寄る回り道の足（平均、近い方の市場）
  minDist: 125,             // 部屋どうしの最小の間隔（以上）。狭いと通路の印が重なる
  drops: 1,                 // 2段以上落ちる一方通行の数（以上）
  gap30: 2,                 // 30点の秘宝は15点より足いくつ以上遠いか
  gap40: 2,                 // 40点の秘宝は30点より足いくつ以上遠いか
  locks: 1,                 // 錠の通路の数（以上）
  lockSave: 2,              // どの錠も、使えば秘宝か出口までの道が足いくつ以上短くなるか
  noKeyArts: 7,             // 合鍵なしで取りに行って戻れる秘宝の数（以上）
  sideBalance: 0.45,        // 左右の秘宝点の比（小さい方÷大きい方、以上）
  descents: 3,              // 上層→深層の通路の数（以上）
  maxDegree: 5,             // 1部屋の通路数（以下）
  leaves: 3,                // 行き止まりの部屋の数（以下）
};
export let MAX_TRY = 300;
const W = 1500, H = 1700, DEPTH_Y = 745;
const ROW_Y = [150, 262, 392, 522, 652, 838, 978, 1118, 1258, 1398, 1568];
const ROW_N = [[1, 1], [2, 3], [3, 4], [3, 4], [3, 4], [3, 4], [3, 4], [3, 4], [3, 4], [3, 4], [2, 3]];
const DEEP_ART = [15, 20, 20, 25, 25, 30, 40];
const MARKET_NAMES = ['地下の闇市', '鼠の商会', '影の露店', '骨董屋の穴', '盗品市'];

export function rng(seed) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
  f.pick = a2 => a2[Math.floor(f() * a2.length)];
  f.shuffle = a2 => { for (let i = a2.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a2[i], a2[j]] = [a2[j], a2[i]]; } return a2; };
  return f;
}

// ---------------- 測る ----------------
// 足が最小の道（Dijkstra）。cost = 1+foot、同点なら牙が少ない方。key=false なら錠は通れない。
// crystal: 水晶洞に歩いて入るときに足すコスト（足止めの重さ。0 なら数えない）
function dijkstra(m, from, { key = false, reverse = false, crystal = 0 } = {}) {
  const adj = new Map(m.rooms.map(r => [r.id, []]));
  const cr = new Set(crystal ? m.rooms.filter(r => r.crystal).map(r => r.id) : []);
  for (const t of m.tunnels) {
    if ((t.lock || t.blade) && !key) continue; // 剣の門も「鍵なし」の道からは外す（剣がなくても帰れることを確かめるため）
    const c = 1 + (t.foot || 0), mon = t.mon || 0;
    const [a, b] = reverse ? [t.b, t.a] : [t.a, t.b];
    // reverse のときは「b→a を逆向きにたどる」ので、実際に入る部屋は a（= 本来の行き先は辺の元の向き）
    adj.get(a).push({ to: b, c: c + (cr.has(reverse ? a : b) ? crystal : 0), mon });
    if (!t.oneway) adj.get(b).push({ to: a, c: c + (cr.has(reverse ? b : a) ? crystal : 0), mon });
  }
  const dist = new Map((Array.isArray(from) ? from : [from]).map(f => [f, [0, 0]])), done = new Set(); // from は部屋 id か、その配列（入口が複数の地図）
  for (;;) {
    let u = null, du = null;
    for (const [k, d] of dist) if (!done.has(k) && (!du || d[0] < du[0] || (d[0] === du[0] && d[1] < du[1]))) { u = k; du = d; }
    if (u == null) break;
    done.add(u);
    for (const e of adj.get(u)) {
      const nd = [du[0] + e.c, du[1] + e.mon], od = dist.get(e.to);
      if (!od || nd[0] < od[0] || (nd[0] === od[0] && nd[1] < od[1])) dist.set(e.to, nd);
    }
  }
  return dist; // id → [足, 牙]
}
// 地図の入口（入口が複数の地図は entrances、ふつうは start）。距離はいちばん近い入口から測る
export const startOf = m => m.entrances || m.start;
// 足+を無視した最短の部屋数
function dijkstraHops(m, to) { const z = { ...m, tunnels: m.tunnels.map(t => ({ ...t, foot: 0, mon: 0 })) }; return dijkstra(z, startOf(m), { key: true }).get(to)[0]; }
// 錠の通路を使うと、秘宝へ行く道か秘宝から出口へ戻る道が足いくつ短くなるか（いちばん縮むもの）。
// その錠がないと行けない部屋は「近道」ではないので数えない。
// 水晶洞の足止めは足2相当として数える（錠で水晶洞を避けられるなら近道）。
export function lockSaving(m, lock) {
  const o = { key: true, crystal: 2 };
  const f = dijkstra(m, startOf(m), o), b = dijkstra(m, startOf(m), { ...o, reverse: true });
  const m2 = { ...m, tunnels: m.tunnels.filter(x => x !== lock) };
  const f2 = dijkstra(m2, startOf(m), o), b2 = dijkstra(m2, startOf(m), { ...o, reverse: true });
  let best = 0;
  for (const r of m.rooms.filter(x => x.artifact)) {
    if (f2.has(r.id)) best = Math.max(best, f2.get(r.id)[0] - f.get(r.id)[0]);
    if (b2.has(r.id)) best = Math.max(best, b2.get(r.id)[0] - b.get(r.id)[0]);
  }
  return best;
}
const avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
export const _dij = (...a) => dijkstra(...a);
export function analyze(m) {
  const S = startOf(m), ents = new Set(m.entrances || []);
  const fwd = dijkstra(m, S), back = dijkstra(m, S, { reverse: true });
  const fwdK = dijkstra(m, S, { key: true }), backK = dijkstra(m, S, { key: true, reverse: true });
  const arts = m.rooms.filter(r => r.artifact);
  const deepArts = arts.filter(r => r.deep);
  const d = r => fwd.get(r.id) || fwdK.get(r.id) || [99, 99];
  const near = list => list.reduce((b, r) => (!b || d(r)[0] < d(b)[0] || (d(r)[0] === d(b)[0] && d(r)[1] < d(b)[1]) ? r : b), null);
  const best = arts.reduce((b, r) => (!b || r.artifact > b.artifact ? r : b), null);
  const deg = new Map(m.rooms.map(r => [r.id, 0]));
  for (const t of m.tunnels) { deg.set(t.a, deg.get(t.a) + 1); deg.set(t.b, deg.get(t.b) + 1); }
  const side = [0, 0];
  for (const r of arts) side[r.x < W / 2 ? 0 : 1] += r.artifact;
  const deepIds = new Set(m.rooms.filter(r => r.deep).map(r => r.id));
  return {
    rooms: m.rooms.length - Math.max(0, ents.size - 1), // 入口が複数でも、ふえた入口は数えない
    firstArt: d(near(arts))[0],
    firstDeepArt: d(near(deepArts))[0],
    bestArt: d(best)[0],
    deepSwords: d(near(deepArts))[1],
    monTotal: m.tunnels.reduce((a, t) => a + (t.mon || 0), 0),
    footTotal: m.tunnels.reduce((a, t) => a + (t.foot || 0), 0),
    deepTrip: avg(deepArts.map(r => (fwd.get(r.id)?.[0] ?? 30) + (back.get(r.id)?.[0] ?? 30))),
    deepTripMon: avg(deepArts.map(r => (fwd.get(r.id)?.[1] ?? 5) + (back.get(r.id)?.[1] ?? 5))),
    marketDetour: avg(deepArts.map(r => Math.min(...m.rooms.filter(x => x.market).map(x => {
      const a = fwdK.get(x.id)?.[0] ?? 30, b = dijkstra(m, x.id, { key: true }).get(r.id)?.[0] ?? 30;
      return a + b - (fwdK.get(r.id)?.[0] ?? 30);
    })))),
    minDist: Math.round(Math.min(...m.rooms.flatMap((r, i) => m.rooms.slice(i + 1).map(q => Math.sqrt((r.x - q.x) ** 2 + (r.y - q.y) ** 2))))),
    // 合鍵なしで入れるのに、合鍵なしでは戻れない部屋（閉じ込め）。0 でなければだめ
    traps: m.rooms.filter(r => fwd.has(r.id) && !back.has(r.id)).length,
    locks: m.tunnels.filter(t => t.lock).length,
    // 40点の秘宝: 合鍵なしでは水晶洞を通らずに入れないか（一方通行を守って）。40点がない地図では null
    gate40: (() => { const r = m.rooms.find(x => x.artifact === 40); if (!r) return null;
      const z = { ...m, tunnels: m.tunnels.filter(t => { const A = m.rooms.find(x => x.id === t.a), B = m.rooms.find(x => x.id === t.b); return !((A.crystal && A !== r) || (B.crystal && B !== r)); }) };
      return !dijkstra(z, S).has(r.id); })(),
    // 最下段で 40点の部屋と通路でつながっていない部屋（行っても何もない部屋）。0 でなければだめ
    deadBottom: (() => { const r = m.rooms.find(x => x.artifact === 40); if (!r) return 0; const maxY = Math.max(...m.rooms.map(x => x.y));
      return m.rooms.filter(x => x !== r && x.y > maxY - 80 && !m.tunnels.some(t => (t.a === x.id && t.b === r.id) || (t.b === x.id && t.a === r.id))).length; })(),
    // 40点への特別な道（40点からの一方通行・40点への錠）の数
    special40: (() => { const r = m.rooms.find(x => x.artifact === 40); if (!r) return null;
      return m.tunnels.filter(t => (t.a === r.id || t.b === r.id) && (t.lock || t.oneway)).length; })(),
    drops: m.tunnels.filter(t => t.oneway && Math.abs(m.rooms.find(x => x.id === t.a).y - m.rooms.find(x => x.id === t.b).y) > 220).length,
    // 上層→深層の通路でつながる深層の部屋（深層に入った瞬間の部屋）にある秘宝の数。0 でなければだめ
    artAtDeepTop: (() => { const ids = new Set(m.rooms.filter(r => r.deep).map(r => r.id)); const top = new Set();
      for (const t of m.tunnels) { if (ids.has(t.a) !== ids.has(t.b)) top.add(ids.has(t.a) ? t.a : t.b); }
      return m.rooms.filter(r => top.has(r.id) && r.artifact).length; })(),
    gap30: (() => { const a = m.rooms.find(x => x.artifact === 30), b = m.rooms.find(x => x.artifact === 15); return a && b ? (fwdK.get(a.id)?.[0] ?? 99) - (fwdK.get(b.id)?.[0] ?? 99) : null; })(),
    gap40: (() => { const a = m.rooms.find(x => x.artifact === 40), b = m.rooms.find(x => x.artifact === 30); return a && b ? (fwdK.get(a.id)?.[0] ?? 99) - (fwdK.get(b.id)?.[0] ?? 99) : null; })(),
    lockSave: Math.min(...m.tunnels.filter(t => t.lock).map(t => lockSaving(m, t)), 99),
    lockExtra: m.tunnels.filter(t => t.lock && (t.foot || t.mon)).length,
    noKeyArts: arts.filter(r => fwd.has(r.id) && back.has(r.id)).length,
    allReachable: m.rooms.every(r => fwdK.has(r.id) && backK.has(r.id)),
    sideBalance: Math.min(...side) / Math.max(...side, 1),
    descents: m.tunnels.filter(t => deepIds.has(t.a) !== deepIds.has(t.b)).length,
    maxDegree: Math.max(...deg.values()),
    leaves: [...deg].filter(([id, v]) => v <= 1 && !ents.has(id)).length, // 入口が複数の地図の入口は行き止まりに数えない
  };
}
// TARGET から外れた項目の一覧（空なら合格）
export function problems(a) {
  const out = [];
  const range = k => { const [lo, hi] = TARGET[k]; if (a[k] < lo || a[k] > hi) out.push(`${k}=${a[k]}`); };
  ['rooms', 'firstArt', 'firstDeepArt', 'bestArt', 'deepSwords', 'monTotal', 'footTotal', 'deepTrip', 'deepTripMon', 'marketDetour'].forEach(range);
  if (!a.allReachable) out.push('unreachable');
  if (a.traps) out.push(`traps=${a.traps}`);
  if (a.gate40 === false) out.push('gate40');
  if (a.drops < TARGET.drops) out.push('drops=0');
  if (a.deadBottom) out.push(`deadBottom=${a.deadBottom}`);
  if (a.special40 != null && a.special40 < 1) out.push('special40=0');
  if (a.artAtDeepTop) out.push(`artAtDeepTop=${a.artAtDeepTop}`);
  if (a.gap30 != null && a.gap30 < TARGET.gap30) out.push(`gap30=${a.gap30}`);
  if (a.gap40 != null && a.gap40 < TARGET.gap40) out.push(`gap40=${a.gap40}`);
  if (a.locks < TARGET.locks) out.push(`locks=${a.locks}`);
  if (a.lockSave < TARGET.lockSave) out.push(`lockSave=${a.lockSave}`);
  if (a.lockExtra) out.push(`lockExtra=${a.lockExtra}`);
  if (a.noKeyArts < TARGET.noKeyArts) out.push(`noKeyArts=${a.noKeyArts}`);
  if (a.sideBalance < TARGET.sideBalance) out.push(`sideBalance=${a.sideBalance.toFixed(2)}`);
  if (a.minDist < TARGET.minDist) out.push(`minDist=${a.minDist}`);
  if (a.descents < TARGET.descents) out.push(`descents=${a.descents}`);
  if (a.maxDegree > TARGET.maxDegree) out.push(`maxDegree=${a.maxDegree}`);
  if (a.leaves > TARGET.leaves) out.push(`leaves=${a.leaves}`);
  return out;
}

// ---------------- 作る ----------------
// opts.ents: 入口の数（省略なら1）。2・3 のときは 0段目に入口を左から並べ、1段目に入口ごとの部屋を1つずつ置く
// （入口どうしは1段目では横につながない）。ents = 1 のときは、くじの引き方も含めて今までとまったく同じ地図になる
const ENT_X = { 2: [0.28, 0.72], 3: [0.17, 0.5, 0.83] };
export const ENT_NAMES = { 2: ['左の入口', '右の入口'], 3: ['左の入口', 'まん中の入口', '右の入口'] };
export function attempt(R, opts = {}) {
  const NE = opts.ents > 1 ? opts.ents : 1, isEnt = id => id <= NE, ENTS = Array.from({ length: NE }, (_, k) => k + 1);
  const mk = () => (NE > 1 ? { rooms, tunnels, start: 1, entrances: ENTS } : { rooms, tunnels, start: 1 });
  let rooms = [], rows = [], id = 1;
  for (let tries = 0; tries < 60; tries++) {
  rooms = []; rows = []; id = 1;
  ROW_Y.forEach((y, ri) => {
    const row = [];
    if (NE > 1 && ri <= 1) {
      // 入口（0段目）と、その下の入口ごとの部屋（1段目。入口の少し左か右）
      for (let k = 0; k < NE; k++) row.push(ri === 0 ? Math.round(W * ENT_X[NE][k] + (R() - 0.5) * 80) : Math.round(rows[0][k].x + (R() < 0.5 ? -1 : 1) * (90 + R() * 50)));
    }
    else { const n = R.int(...ROW_N[ri]);
    if (n === 1) row.push(W / 2);
    else {
      const span = (W - 160) / n;
      for (let k = 0; k < n; k++) row.push(Math.round(80 + span * (k + 0.5) + (R() - 0.5) * span * 0.4));
    } }
    rows.push(row.map(x => {
      const r = { id: id++, x: Math.max(70, Math.min(W - 70, x)), y: Math.round(y + (ri ? (R() - 0.5) * 30 : 0)) };
      if (y > DEPTH_Y) r.deep = true;
      rooms.push(r);
      return r;
    }));
  });
  // 部屋が近すぎる配置は置き直す
  let ok = true;
  for (let i = 0; i < rooms.length && ok; i++) for (let j = i + 1; j < rooms.length; j++) if (Math.sqrt((rooms[i].x - rooms[j].x) ** 2 + (rooms[i].y - rooms[j].y) ** 2) < TARGET.minDist) { ok = false; break; }
  if (ok) break;
  if (tries === 59) return null;
  }
  const tunnels = [], has = new Set();
  const link = (a, b, o = {}) => { const k = Math.min(a.id, b.id) + '-' + Math.max(a.id, b.id); if (has.has(k)) return; has.add(k); tunnels.push({ a: a.id, b: b.id, ...o }); };
  // 段と段を交差なしでつなぐ
  for (let ri = 0; ri + 1 < rows.length; ri++) {
    const A = rows[ri], B = rows[ri + 1];
    if (NE > 1 && ri === 0) { for (let k = 0; k < NE; k++) link(A[k], B[k]); continue; }
    let i = 0, j = 0; link(A[0], B[0]);
    while (i < A.length - 1 || j < B.length - 1) {
      if (i === A.length - 1) j++;
      else if (j === B.length - 1) i++;
      else if (R() < 0.22) { i++; j++; }
      else if (A[i + 1].x < B[j + 1].x) i++;
      else j++;
      link(A[i], B[j]);
    }
  }
  // 同じ段の隣どうし
  const deg = r => tunnels.filter(t => t.a === r.id || t.b === r.id).length;
  rows.forEach((row, ri) => { if (ri && !(NE > 1 && ri === 1)) for (let k = 0; k + 1 < row.length; k++) if (R() < (ri < 5 ? 0.3 : 0.4) && deg(row[k]) < 4 && deg(row[k + 1]) < 4) link(row[k], row[k + 1]); });
  const level = t => Math.max(rooms[t.a - 1].y, rooms[t.b - 1].y);
  // 新しい通路を引けるか: ほかの通路と交差せず、ほかの部屋の近くを通らない
  const segX = (p, q, r, s) => { const o = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)); return o(p, q, r) * o(p, q, s) < 0 && o(r, s, p) * o(r, s, q) < 0; };
  const nearSeg = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy; const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)); return Math.sqrt((p.x - a.x - k * dx) ** 2 + (p.y - a.y - k * dy) ** 2); };
  const clear = (a, b) => !has.has(Math.min(a.id, b.id) + '-' + Math.max(a.id, b.id))
    && tunnels.every(x => x.a === a.id || x.b === a.id || x.a === b.id || x.b === b.id || !segX(a, b, rooms[x.a - 1], rooms[x.b - 1]))
    && rooms.every(r => r === a || r === b || nearSeg(r, a, b) > 60);
  // 2段以上落ちる一方通行（下りのみ）: 1〜2本
  {
    const want = R.int(1, 2); let got = 0;
    const cands = [];
    for (let ri = 2; ri < rows.length - 2; ri++) for (const a of rows[ri]) for (const dr of [2, 3]) for (const b of rows[ri + dr] || []) if (ri + dr < rows.length - 1 && Math.abs(a.x - b.x) < 420) cands.push([a, b]);
    for (const [a, b] of R.shuffle(cands)) { if (got >= want) break; if (deg(a) >= 4 || deg(b) >= 4 || !clear(a, b)) continue; link(a, b, { oneway: true }); got++; }
  }
  // 部屋の種類
  const free = r => !r.entrance && !r.market && !r.crystal && !r.artifact;
  if (NE > 1) ENTS.forEach((e, k) => { rooms[e - 1].entrance = true; rooms[e - 1].name = ENT_NAMES[NE][k]; });
  else { rooms[0].entrance = true; rooms[0].name = '入口の広間'; }
  const upper = rooms.filter(r => !r.deep && !isEnt(r.id)), deepRooms = rooms.filter(r => r.deep);
  const rowOf = r => ROW_Y.findIndex(y => Math.abs(y - r.y) < 60);
  // 市場 2: 上層の中ほどに1つ、深層の最上段に1つ。深層へ向かう最短の道の上にある部屋ほど選ばれやすい
  const hop = new Map(rooms.map(r => [r.id, new Map()]));
  { const adj0 = new Map(rooms.map(r => [r.id, []])); for (const t2 of tunnels) { adj0.get(t2.a).push(t2.b); adj0.get(t2.b).push(t2.a); }
    for (const r of rooms) { const d = hop.get(r.id); d.set(r.id, 0); const q = [r.id]; while (q.length) { const u = q.shift(); for (const v of adj0.get(u)) if (!d.has(v)) { d.set(v, d.get(u) + 1); q.push(v); } } } }
  const h0 = x => Math.min(...ENTS.map(e => hop.get(e).get(x)));
  const onWay = r => deepRooms.filter(d => h0(r.id) + hop.get(r.id).get(d.id) === h0(d.id)).length;
  const mNames = R.shuffle(MARKET_NAMES.slice());
  for (const cands of [upper.filter(r => rowOf(r) >= 2 && rowOf(r) <= 4), deepRooms.filter(r => rowOf(r) === 5)]) {
    // 部屋ごとに「道の上にある度合い＋くじ」を先に決めて、いちばん大きい部屋を選ぶ。
    // 並べ替え（sort）の比べ方の中でくじを引いてはいけない: 比べる回数と順番は JS の実装ごと
    // （Node とブラウザ、同じブラウザでも最適化の前後）に違うので、くじの減り方がずれて地図が変わってしまう（2026.12.16 に直した）
    const r = R.shuffle(cands.slice()).map(x => [x, onWay(x) + R() * 4]).reduce((b, x) => (x[1] > b[1] ? x : b))[0];
    r.market = true; r.name = mNames.pop();
  }
  // 40点（ロマン枠）: 必ず最下段。つながる部屋（2つまで）をすべて水晶洞にして、必ず水晶洞を通って入るようにする
  const nb = r => tunnels.filter(x => x.a === r.id || x.b === r.id).map(x => rooms[(x.a === r.id ? x.b : x.a) - 1]);
  const others40 = r => rows[rows.length - 1].filter(x => x !== r && !nb(r).includes(x));
  const r40 = R.shuffle(rows[rows.length - 1].slice()).find(r => !r.market && nb(r).length <= 2 && nb(r).every(q => !q.market) && others40(r).every(x => clear(r, x)));
  if (!r40) return null;
  r40.artifact = 40;
  for (const q of nb(r40)) q.crystal = true;
  // 40点への特別な道: 最下段のほかの部屋は、40点からの一方通行（帰り道）か、40点への錠（合鍵で水晶洞を避ける近道）で必ず40点とつなぐ。
  // 最下段に相手がいなければ、ひとつ上の段から選ぶ。少なくとも1本は作る。
  {
    const m0 = mk();
    const bottom = others40(r40);
    const pool = bottom.length ? bottom : R.shuffle(rows[rows.length - 2].filter(r => !nb(r40).includes(r) && !r.market));
    let made = 0;
    for (const x of pool) {
      if (!bottom.length && made) break;
      if (!clear(r40, x)) { if (bottom.length) return null; continue; }
      // 合鍵で 40点へ直行する錠（水晶洞を避ける近道になるときだけ）か、40点 → x の一方通行（帰り道）
      let lk = null;
      if (R() < 0.5) { link(x, r40, { lock: true, special: true }); lk = tunnels[tunnels.length - 1]; if (lockSaving(m0, lk) < 2) { tunnels.pop(); has.delete(Math.min(x.id, r40.id) + '-' + Math.max(x.id, r40.id)); lk = null; } }
      if (!lk) link(r40, x, { oneway: true, special: true });
      made++;
    }
    if (!made) return null;
  }
  // 水晶洞: 上層1、深層は40点の手前を含めて3
  R.shuffle(upper.filter(r => rowOf(r) >= 2 && free(r))).slice(0, 1).forEach(r => r.crystal = true);
  R.shuffle(deepRooms.filter(free)).slice(0, Math.max(0, 3 - deepRooms.filter(r => r.crystal).length)).forEach(r => r.crystal = true);

  const m = mk();
  // 一方通行: 1〜2本（下り向き）
  const plain = t => !isEnt(t.a) && !isEnt(t.b) && !t.lock && !t.oneway && !t.special;
  const ow = R.int(1, 2);
  for (const t of R.shuffle(tunnels.filter(t => plain(t) && rooms[t.a - 1].y !== rooms[t.b - 1].y))) {
    if (tunnels.filter(x => x.oneway).length >= ow) break;
    if (rooms[t.a - 1].y > rooms[t.b - 1].y) [t.a, t.b] = [t.b, t.a]; // 上→下
    t.oneway = true;
    const f = dijkstra(m, ENTS, { key: true }), b = dijkstra(m, ENTS, { key: true, reverse: true });
    const f0 = dijkstra(m, ENTS), b0 = dijkstra(m, ENTS, { reverse: true });
    if (!rooms.every(r => f.has(r.id) && b.has(r.id)) || rooms.some(r => f0.has(r.id) && !b0.has(r.id))) delete t.oneway;
  }

  // 秘宝: 点が高いほど深い段に置き、なるべく互いに隣り合わないようにする。
  const dist = dijkstra(m, ENTS, { key: true });
  const adj = new Map(rooms.map(r => [r.id, new Set()]));
  for (const t of tunnels) { adj.get(t.a).add(t.b); adj.get(t.b).add(t.a); }
  // 秘宝は深層の2段目から下（深層に入って1歩は歩かないと取れない）。40点以外は40点より足2以上近い部屋に
  const d40 = dist.get(r40.id)[0];
  // 点が高いほど深い段に置く: 15 は深層2段目、20 は2〜3段目、25 は3〜4段目、30 は4〜5段目（40 は最下段）
  const TIER = { 15: [6, 6], 20: [6, 7], 25: [7, 8], 30: [8, 9] };
  const artCand = r => !r.market && !r.artifact && r !== r40 && dist.get(r.id)[0] <= d40 - 2;
  for (const v of [30, 25, 25, 20, 20, 15]) {
    const [lo, hi] = TIER[v];
    const cs = R.shuffle(deepRooms.filter(r => artCand(r) && rowOf(r) >= lo && rowOf(r) <= hi));
    const r = cs.find(r => ![...adj.get(r.id)].some(id => rooms[id - 1].artifact)) || cs[0];
    if (!r) return null;
    r.artifact = v;
  }
  // 錠: 上層1・深層1を目安に。使うと秘宝か出口までの道が足2以上短くなる通路だけ（足+・牙は付けない）
  for (const zone of [t2 => level(t2) < DEPTH_Y && level(t2) > 300, t2 => level(t2) > DEPTH_Y]) {
    for (const t2 of R.shuffle(tunnels.filter(x => plain(x) && zone(x)))) {
      if (lockSaving(m, t2) < 2) continue;
      const pre = dijkstra(m, ENTS);
      t2.lock = true;
      const f0 = dijkstra(m, ENTS), b0 = dijkstra(m, ENTS, { reverse: true });
      if (rooms.some(r => f0.has(r.id) && !b0.has(r.id))) { delete t2.lock; continue; } // 閉じ込めになるなら置かない
      // 錠でしか入れない部屋を作らない（2026.12.16 盗っ人の鍵束は錠を開けずに通るので、そこで足が尽きると出られなくなる）
      if (rooms.some(r => pre.has(r.id) && !f0.has(r.id))) { delete t2.lock; continue; }
      break;
    }
  }
  if (!tunnels.some(x => x.lock)) return null;
  // 秘密: 小 = 上層・深層の空き部屋に 10、大 = 深層の空き部屋に 3
  R.shuffle(deepRooms.filter(r => free(r) || (r.crystal && !r.artifact))).slice(0, 4).forEach(r => r.secret = 'big');
  R.shuffle(rooms.filter(r => !r.entrance && !r.market && !r.secret && !r.artifact)).slice(0, 12).forEach(r => r.secret = 'small');

  // 通路の「足+」「牙」: 形はそのままで、基準に収まるまで振り直す
  const open = tunnels.filter(t => !isEnt(t.a) && !isEnt(t.b) && !t.lock); // 入口の通路と錠の通路はまっさら
  const weighted = () => { const w = open.map(t => (level(t) > DEPTH_Y ? 1.6 : 1)); let x = R() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < open.length; i++) { x -= w[i]; if (x <= 0) return open[i]; } return open[open.length - 1]; };
  for (let k = 0; k < 40; k++) {
    for (const t2 of open) { delete t2.foot; delete t2.mon; }
    for (let n = R.int(8, 11) - open.filter(x => x.foot).length; n > 0;) { const t2 = weighted(); if ((t2.foot || 0) >= 2) continue; t2.foot = (t2.foot || 0) + 1; n--; }
    for (let n = R.int(11, 15) - open.filter(x => x.mon).length; n > 0;) { const t2 = weighted(); if ((t2.mon || 0) >= (level(t2) > DEPTH_Y ? 2 : 1)) continue; t2.mon = (t2.mon || 0) + 1; n--; }
    if (!problems(analyze(m)).length) break;
  }
  return m;
}

export function generateMap(seed, opts = {}) {
  const R = rng(seed);
  let best = null, bestN = 1e9;
  for (let k = 0; k < MAX_TRY; k++) {
    const m = attempt(R, opts);
    if (!m) continue;
    const p = problems(analyze(m));
    if (p.length < bestN) { best = m; bestN = p.length; }
    if (!p.length) break;
  }
  if (!best) throw new Error('地図を作れなかった seed=' + seed);
  return {
    id: 'random:' + (seed >>> 0), name: 'ランダム', w: W, h: H, depthY: DEPTH_Y, exit: { x: W / 2, y: 40 }, start: 1,
    rooms: best.rooms, tunnels: best.tunnels,
    // 入口が複数: entrances = 入口の部屋（左から）、exits = それぞれの「地上へ」の位置
    ...(best.entrances ? { entrances: best.entrances, exits: best.entrances.map(e => ({ x: best.rooms[e - 1].x, y: 40 })) } : {}),
  };
}

// ---------------- 地下墓地（拡張「亡者の地下墓地」用） ----------------
// ふつうのランダム地図を作ってから、地下墓地の仕掛けを部屋に置く（同じ種なら誰の手元でも同じ）。
//   灯籠の祠 5（上層2・深層3）、呪われた部屋 4（深層）、錠前の部屋 6（宝箱 深層2／書庫 上下1ずつ／牢 上下1ずつ）、
//   癒しの泉 2（上下1ずつ）、蛙の祭壇 1（深層）、転移門 1組（上層の中ほど ↔ 深層の中ほど）
// 関所: 上層1段目と2段目の間の通路を「下りの一方通行」にし、真ん中の1本を錠（合鍵か解錠針で開く近道）、
// 端の1本だけを両向きの帰り道にする。秘宝を取って早く帰る人は、鍵を使うか端へ回り道しないと戻れない。
// 帰り道の端は左右どちらか（種で決まる）。閉じ込め（鍵なしで入れて戻れない部屋）ができたら、次の通路を両向きに戻す。
const GATE_FOOT = 2; // 端の帰り道は険しい登り道（足+2）
function gate(rooms, tunnels, rowOf, R) {
  const byId = new Map(rooms.map(r => [r.id, r]));
  const cross = tunnels.filter(t => !t.portal && [rowOf(byId.get(t.a)), rowOf(byId.get(t.b))].sort().join() === '1,2');
  if (cross.length < 2) return;
  const mid = t => (byId.get(t.a).x + byId.get(t.b).x) / 2;
  const side = R() < 0.5 ? 1 : -1; // 帰り道を置く側（1 = 右）
  cross.sort((p, q) => side * (mid(q) - mid(p))); // 帰り道の側の端から順に
  const back = [cross[0]];
  const rest = cross.slice(1);
  const lock = rest.slice().sort((p, q) => Math.abs(mid(p) - W / 2) - Math.abs(mid(q) - W / 2))[0];
  for (const t of rest) {
    for (const k of ['foot', 'mon', 'lock', 'oneway']) delete t[k];
    if (t === lock) { t.lock = true; t.gate = true; continue; }
    if (rowOf(byId.get(t.a)) === 2) [t.a, t.b] = [t.b, t.a]; // 上（1段目）→ 下（2段目）
    t.oneway = true; t.gate = true;
  }
  for (const t of back) { delete t.oneway; delete t.lock; delete t.mon; t.foot = GATE_FOOT; t.gate = true; }
  // 閉じ込めの確認（鍵なしで入れる部屋は、鍵なしで入口へ戻れること）
  const m = { rooms, tunnels, start: 1 };
  for (const t of rest) {
    const f0 = dijkstra(m, 1), b0 = dijkstra(m, 1, { reverse: true });
    if (!rooms.some(r => f0.has(r.id) && !b0.has(r.id))) break;
    if (t.oneway) delete t.oneway;
  }
}
export function generateCatacomb(seed) {
  const base = generateMap(seed);
  const R = rng((seed ^ 0x5CA7AC0B) >>> 0);
  const rooms = base.rooms.map(r => ({ ...r })), tunnels = base.tunnels.map(t => ({ ...t }));
  const rowOf = r => ROW_Y.reduce((bi, y, i) => Math.abs(y - r.y) < Math.abs(ROW_Y[bi] - r.y) ? i : bi, 0);
  const free = r => !r.entrance && !r.market && !r.crystal && !r.artifact && !r.feat;
  const upper = rooms.filter(r => !r.deep && !r.entrance), deep = rooms.filter(r => r.deep);
  const place = (list, n, feat, set) => {
    const c = R.shuffle(list.filter(free));
    // なるべく同じ仕掛けが隣り合わないように
    const out = [];
    for (const r of c) {
      if (out.length >= n) break;
      if (out.some(o => tunnels.some(t => (t.a === o.id && t.b === r.id) || (t.b === o.id && t.a === r.id)))) continue;
      out.push(r);
    }
    for (const r of c) { if (out.length >= n) break; if (!out.includes(r)) out.push(r); }
    // 足りなければ地図のどこか空いている部屋に
    if (out.length < n) for (const r of R.shuffle(rooms.filter(free))) { if (out.length >= n) break; if (!out.includes(r)) out.push(r); }
    out.forEach(r => { r.feat = feat; set(r); delete r.secret; });
  };
  place(deep.filter(r => rowOf(r) >= 6 && rowOf(r) <= 9), 1, 'idol', r => r.idol = true);
  place(upper.filter(r => rowOf(r) >= 2), 2, 'shrine', r => r.shrine = true);
  place(deep, 3, 'shrine', r => r.shrine = true);
  place(deep.filter(r => rowOf(r) >= 6), 2, 'vault', r => r.vault = 'chest');
  place(upper.filter(r => rowOf(r) >= 2), 1, 'vault', r => r.vault = 'library');
  place(deep, 1, 'vault', r => r.vault = 'library');
  place(upper.filter(r => rowOf(r) >= 2), 1, 'vault', r => r.vault = 'cell');
  place(deep, 1, 'vault', r => r.vault = 'cell');
  place(upper, 1, 'spring', r => r.spring = true);
  place(deep, 1, 'spring', r => r.spring = true);
  // 呪われた部屋は他の仕掛けと重なってもよい（秘宝の部屋も可。40点の部屋は除く）
  R.shuffle(deep.filter(r => r.artifact !== 40)).slice(0, 4).forEach(r => r.haunted = true);
  // 転移門: 上層 2〜3 段目と深層 7〜8 段目で、左右が逆の部屋どうし
  const ua = R.shuffle(upper.filter(r => rowOf(r) >= 2 && rowOf(r) <= 3));
  const da = R.shuffle(deep.filter(r => rowOf(r) >= 6 && rowOf(r) <= 7 && r.artifact !== 40));
  outer: for (const a of ua) for (const b of da) {
    if ((a.x - W / 2) * (b.x - W / 2) > 0) continue;
    if (tunnels.some(t => (t.a === a.id && t.b === b.id) || (t.a === b.id && t.b === a.id))) continue;
    tunnels.push({ a: a.id, b: b.id, portal: true }); a.portal = b.id; b.portal = a.id; break outer;
  }
  gate(rooms, tunnels, rowOf, R);
  return { ...base, id: 'catacomb:' + (seed >>> 0), name: '地下墓地', catacomb: true, fog: true, rooms, tunnels };
}

// ---------------- 牙の坑道（拡張「剣と牙の坑道」用） ----------------
// ふつうのランダム地図に、剣の祭壇 3（上層1・深層2）と剣の門 3（上層1・深層2）を置く。
//   剣の祭壇: 剣2を払って3つから1つ選ぶ（1人1部屋1回）。剣の門: 剣3がないと通れない（剣は減らない）。
//   剣の門は錠と同じく、使うと秘宝か出口までの道が足2以上短くなる通路だけに置き、剣がなくても帰れる（閉じ込めなし）ようにする。
export function generateBlade(seed, opts = {}) {
  const base = generateMap(seed, opts);
  const R = rng((seed ^ 0x8B1ADE5) >>> 0);
  const rooms = base.rooms.map(r => ({ ...r })), tunnels = base.tunnels.map(t => ({ ...t }));
  const rowOf = r => ROW_Y.reduce((bi, y, i) => Math.abs(y - r.y) < Math.abs(ROW_Y[bi] - r.y) ? i : bi, 0);
  const free = r => !r.entrance && !r.market && !r.crystal && !r.artifact && !r.feat;
  const nb = (a, b) => tunnels.some(t => (t.a === a.id && t.b === b.id) || (t.a === b.id && t.b === a.id));
  const putAltar = (list, n) => {
    const out = [];
    for (const r of R.shuffle(list.filter(free))) { if (out.length >= n) break; if (!out.some(o => nb(o, r))) out.push(r); }
    for (const r of R.shuffle(rooms.filter(free))) { if (out.length >= n) break; if (!out.includes(r)) out.push(r); }
    out.forEach(r => { r.feat = 'altar'; r.altar = true; delete r.secret; });
  };
  putAltar(rooms.filter(r => !r.deep && rowOf(r) >= 2), 1);
  putAltar(rooms.filter(r => r.deep && r.artifact !== 40), 2);
  const m = { rooms, tunnels, start: 1, ...(base.entrances ? { entrances: base.entrances } : {}) }, S = startOf(m);
  const plain = t => !rooms[t.a - 1].entrance && !rooms[t.b - 1].entrance && !t.lock && !t.oneway && !t.special && !t.portal && !t.blade;
  const level = t => Math.max(rooms[t.a - 1].y, rooms[t.b - 1].y);
  const arts0 = () => { const f0 = dijkstra(m, S); return rooms.filter(r => r.artifact && f0.has(r.id)).length; };
  const before = arts0();
  const tryGate = t => {
    t.blade = 3; const keepMon = t.mon; delete t.mon;
    const f0 = dijkstra(m, S), b0 = dijkstra(m, S, { reverse: true });
    if (rooms.some(r => f0.has(r.id) && !b0.has(r.id)) || arts0() < before) { delete t.blade; if (keepMon) t.mon = keepMon; return false; }
    return true;
  };
  // 上層1・深層2を目安に、近道になる（足2以上縮む）通路から。足りなければ足1縮む通路・反対の層からも
  let got = 0;
  for (const [zone, n, min] of [[t => level(t) < DEPTH_Y && level(t) > 300, 1, 2], [t => level(t) > DEPTH_Y, 3, 2], [t => level(t) > 300, 3, 1]]) {
    for (const t of R.shuffle(tunnels.filter(x => plain(x) && zone(x)))) {
      if (got >= n) break;
      if (lockSaving(m, t) < min) continue;
      if (tryGate(t)) got++;
    }
  }
  return { ...base, id: 'blade:' + (seed >>> 0), name: '牙の坑道', blade: true, rooms, tunnels };
}
export { dijkstra, ROW_Y, DEPTH_Y, W, H };
