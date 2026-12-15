// 拡張の地図（ふつうのランダム地図を作ってから、拡張の仕掛けを置く。同じ種なら誰の手元でも同じ）
import { generateMap, generateBlade, rng, dijkstra, startOf, ROW_Y, DEPTH_Y, W, H } from './mapgen.js';

const rowOfY = y => ROW_Y.reduce((bi, v, i) => Math.abs(v - y) < Math.abs(ROW_Y[bi] - y) ? i : bi, 0);
function copyBase(seed, salt) {
  const base = generateMap(seed);
  const R = rng((seed ^ salt) >>> 0);
  const rooms = base.rooms.map(r => ({ ...r })), tunnels = base.tunnels.map(t => ({ ...t }));
  const byId = new Map(rooms.map(r => [r.id, r]));
  const nbs = r => tunnels.filter(t => t.a === r.id || t.b === r.id).map(t => byId.get(t.a === r.id ? t.b : t.a));
  const level = t => Math.max(byId.get(t.a).y, byId.get(t.b).y);
  return { base, R, rooms, tunnels, byId, nbs, level, rowOf: r => rowOfY(r.y) };
}

// ---------------- 潮騒の洞窟（拡張「潮騒の洞窟」） ----------------
// 水没した部屋 約10（深層の入り口から広がる。入口と市場は乾いたまま）。
// 上層から深層へ降りる通路の深層側は、市場でなければ必ず水没している（深層へは水の中か市場を通って入る）。
// 水没した部屋どうしの通路は「水路」（足+1。潜水具か泳ぐ効果で打ち消す。足+の印は外す）。
// 物音の通路 5（通ると物音+1、うち1本は+2）。金貨の部屋 4（上層2＝金貨2、深層2＝金貨3。人ごとに初めて入ったとき）。
export function generateTide(seed) {
  const { base, R, rooms, tunnels, nbs, level, rowOf } = copyBase(seed, 0x71DE5EA);
  const dryOnly = r => r.entrance || r.market || rowOf(r) < 2;
  const flooded = new Set();
  // 深層へ降りる通路の深層側の部屋（市場を除く）を必ず水没させる
  const seeds = [...new Set(tunnels.filter(t => rooms[t.a - 1].deep !== rooms[t.b - 1].deep).map(t => rooms[t.a - 1].deep ? rooms[t.a - 1] : rooms[t.b - 1]))].filter(r => !r.market);
  let frontier = seeds.slice(); seeds.forEach(r => flooded.add(r));
  while (flooded.size < 10 && frontier.length) {
    const r = frontier.splice(Math.floor(R() * frontier.length), 1)[0];
    for (const q of R.shuffle(nbs(r))) { if (flooded.size >= 10) break; if (!flooded.has(q) && !dryOnly(q) && R() < 0.75) { flooded.add(q); frontier.push(q); } }
    if (frontier.length === 0 && flooded.size < 10) frontier = [...flooded];
  }
  for (const r of flooded) r.flooded = true;
  for (const t of tunnels) if (rooms[t.a - 1].flooded && rooms[t.b - 1].flooded && !t.lock && !t.blade) { t.water = true; delete t.foot; }
  // 物音の通路: 水路・錠・入口・特別な道以外から
  const plain = t => t.a !== 1 && t.b !== 1 && !t.lock && !t.water && !t.special && !t.oneway;
  R.shuffle(tunnels.filter(plain)).slice(0, 5).forEach((t, k) => { t.noise = k === 0 ? 2 : 1; delete t.foot; });
  // 金貨の部屋
  const free = r => !r.entrance && !r.market && !r.artifact && !r.secret && !r.crystal;
  R.shuffle(rooms.filter(r => free(r) && !r.deep && rowOf(r) >= 1)).slice(0, 2).forEach(r => r.coin = 2);
  R.shuffle(rooms.filter(r => free(r) && r.deep)).slice(0, 2).forEach(r => r.coin = 3);
  void level; void DEPTH_Y; void dijkstra;
  return { ...base, id: 'tide:' + (seed >>> 0), name: '潮騒の洞窟', tide: true, rooms, tunnels };
}

// ---------------- 呪われた王墓（拡張「呪われた王墓」） ----------------
// 区画: 上層＝0、深層は横に2つ（西1・東2）。墓守の王はこの区画のどれかにいて、くじで動く。
// 呪いの通路 5（通ると呪い1。深層に多め、足+の印は外す）。黄金の王の仮面の間 1（深層の下のほう。最初に入った人が10点）。
export function generateTomb(seed) {
  const { base, R, rooms, tunnels, level, rowOf } = copyBase(seed, 0x70B3C0D);
  for (const r of rooms) r.zone = r.deep ? (r.x < W / 2 ? 1 : 2) : 0;
  const plain = t => t.a !== 1 && t.b !== 1 && !t.lock && !t.special && !t.oneway;
  const deepT = R.shuffle(tunnels.filter(t => plain(t) && level(t) > DEPTH_Y)), upT = R.shuffle(tunnels.filter(t => plain(t) && level(t) <= DEPTH_Y && level(t) > 300));
  [...deepT.slice(0, 4), ...upT.slice(0, 1)].forEach(t => { t.curse = 1; delete t.foot; });
  const free = r => !r.entrance && !r.market && !r.artifact && !r.crystal;
  const mk = R.shuffle(rooms.filter(r => free(r) && r.deep && rowOf(r) >= 8))[0] || R.shuffle(rooms.filter(r => free(r) && r.deep))[0];
  mk.mask = true; delete mk.secret;
  // 区画の名札の位置
  const zx = z => { const xs = rooms.filter(r => r.zone === z).map(r => r.x); return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : W / 2; };
  const zones = [{ x: 120, y: DEPTH_Y - 24 }, { x: W / 4, y: H - 36 }, { x: (3 * W) / 4, y: H - 36 }];
  void zx;
  return { ...base, id: 'tomb:' + (seed >>> 0), name: '呪われた王墓', tomb: true, zones, zoneX: [W / 2], rooms, tunnels };
}

// ---------------- 黄金と絹の探検（拡張「黄金と絹の探検」）: ドワーフの鉱山 ----------------
// 鉱脈 8（上層3＝技3で金貨4、深層の上のほう3＝技4で金貨6、深層の下のほう2＝技5で金貨8）。掘った手番はもう歩けない。
// 昇降機 2本（左右の端で、上層の部屋と深層の部屋を結ぶ。通ると金貨1）。
export function generateMine(seed) {
  const { base, R, rooms, tunnels, rowOf } = copyBase(seed, 0x6D1E0A7);
  const free = r => !r.entrance && !r.market && !r.artifact && !r.crystal;
  const pick = (list, n, v) => R.shuffle(list.filter(r => free(r) && !r.vein)).slice(0, n).forEach(r => r.vein = { ...v });
  pick(rooms.filter(r => !r.deep && rowOf(r) >= 1), 3, { cost: 3, gold: 4 });
  pick(rooms.filter(r => r.deep && rowOf(r) <= 7), 3, { cost: 4, gold: 6 });
  pick(rooms.filter(r => r.deep && rowOf(r) >= 8), 2, { cost: 5, gold: 8 });
  if (rooms.filter(r => r.vein).length < 8) pick(rooms.filter(r => r.deep), 8 - rooms.filter(r => r.vein).length, { cost: 4, gold: 6 });
  const linked = (a, b) => tunnels.some(t => (t.a === a.id && t.b === b.id) || (t.a === b.id && t.b === a.id));
  for (const side of [0, 1]) {
    const edge = r => side ? r.x > W * 0.62 : r.x < W * 0.38;
    const ups = R.shuffle(rooms.filter(r => !r.deep && rowOf(r) >= 2 && rowOf(r) <= 4 && edge(r) && !r.entrance));
    const downs = R.shuffle(rooms.filter(r => r.deep && rowOf(r) >= 6 && rowOf(r) <= 8 && edge(r)));
    let done = false;
    for (const u of ups) { for (const d of downs) { if (!linked(u, d) && Math.abs(u.x - d.x) < 380) { tunnels.push({ a: u.id, b: d.id, lift: true }); done = true; break; } } if (done) break; }
  }
  return { ...base, id: 'mine:' + (seed >>> 0), name: 'ドワーフの鉱山', mine: true, rooms, tunnels };
}

// ---------------- 黄金と絹の探検: 蜘蛛の巣 ----------------
// 巣の通路 10（剣1か足+1で払う。払った人は隠れた点 1〜4 をもらい、以後はだれでもふつうに通れる）。
// 絹の繭の部屋 6（小さな秘密3・大きな秘密1・金貨5が2。剣1で切り開くまで取れない。開いたらだれでも）。
export function generateLair(seed) {
  const { base, R, rooms, tunnels, level } = copyBase(seed, 0x5B1D3E2);
  const plain = t => t.a !== 1 && t.b !== 1 && !t.lock && !t.special;
  R.shuffle(tunnels.filter(t => plain(t) && level(t) > 300)).slice(0, 10).forEach(t => { t.web = true; delete t.foot; });
  const noArt = r => !r.entrance && !r.market && !r.artifact;
  const small = R.shuffle(rooms.filter(r => noArt(r) && r.secret === 'small')).slice(0, 3);
  const big = R.shuffle(rooms.filter(r => noArt(r) && r.secret === 'big')).slice(0, 1);
  const gold = R.shuffle(rooms.filter(r => noArt(r) && !r.secret && !r.crystal && r.id !== 1)).slice(0, 2);
  [...small, ...big].forEach(r => r.cocoon = true);
  gold.forEach(r => { r.cocoon = true; r.cocoonGold = 5; });
  return { ...base, id: 'lair:' + (seed >>> 0), name: '蜘蛛の巣', lair: true, rooms, tunnels };
}

// ---------------- 古猿の神殿（拡張「古猿の神殿」）: 古猿の密林 ----------------
// つたの通路 6（通ると物音+1）、部品の通路 15（歩いて通ると置かれた部品を拾う。種類はゲーム開始時のくじ）。
export function generateJungle(seed) {
  const { base, R, rooms, tunnels, level } = copyBase(seed, 0x4A9E1E5);
  const plain = t => t.a !== 1 && t.b !== 1 && !t.lock && !t.special;
  R.shuffle(tunnels.filter(t => plain(t) && !t.oneway && level(t) > 300)).slice(0, 6).forEach(t => { t.noise = 1; delete t.foot; });
  R.shuffle(tunnels.filter(t => plain(t) && !t.noise)).slice(0, 15).forEach(t => t.part = true);
  void rooms;
  return { ...base, id: 'jungle:' + (seed >>> 0), name: '古猿の密林', jungle: true, rooms, tunnels };
}

// ---------------- 古猿の神殿: 古猿の神殿（歯車の部屋） ----------------
// 歯車の部屋 6（上層2・深層4、印は歯車・ばね・油壺が2つずつ）。部屋の通路を時計回りに並べ、向き r のとき r 番目から open 本だけ開く。
// どの向きでも閉じ込めが起きないように: 歯車の部屋どうしは隣り合わず、通路はふつうの通路だけ。
// 歯車の部屋の通路を全部閉じても、ほかの部屋は入口から行き来できる（＝歯車の部屋は近道や寄り道になる）。
export function generateTemple(seed) {
  const { base, R, rooms, tunnels, rowOf } = copyBase(seed, 0x7E3B1E0);
  const m = { rooms, tunnels, start: 1 };
  const inc = r => tunnels.map((t, i) => [t, i]).filter(([t]) => t.a === r.id || t.b === r.id);
  const plainT = t => !t.lock && !t.oneway && !t.special && !t.blade && t.a !== 1 && t.b !== 1;
  const reach = closed => { const mm = { ...m, tunnels: tunnels.filter((t, i) => !closed.has(i)) }; const f = dijkstra(mm, 1), b = dijkstra(mm, 1, { reverse: true }); return new Set(rooms.filter(r => f.has(r.id) && b.has(r.id)).map(r => r.id)); };
  const all = reach(new Set());
  const gears = [], closed = new Set();
  const ok = r => !r.entrance && !r.market && !r.artifact && !r.crystal && r.id !== 1 && all.has(r.id) && inc(r).length >= 2 && inc(r).length <= 5 && inc(r).every(([t]) => plainT(t)) && !gears.some(g => inc(g).some(([t]) => t.a === r.id || t.b === r.id));
  for (const [zone, n] of [[r => !r.deep && rowOf(r) >= 1, 2], [r => r.deep, 4], [r => true, 6]]) {
    let got = 0;
    for (const r of R.shuffle(rooms.filter(r => zone(r) && ok(r)))) {
      if (got >= n || gears.length >= 6) break;
      if (!ok(r)) continue; // 同じ回で先に選んだ歯車の部屋と隣り合わない
      const add = new Set([...closed, ...inc(r).map(([, i]) => i)]);
      const rs = reach(add);
      if (rooms.some(q => all.has(q.id) && q !== r && !gears.includes(q) && !rs.has(q.id))) continue;
      gears.push(r); inc(r).forEach(([, i]) => closed.add(i)); got++;
    }
  }
  const syms = ['gear', 'spring', 'oil'];
  gears.forEach((r, k) => {
    const ts = inc(r).map(([t, i]) => { const o = rooms[(t.a === r.id ? t.b : t.a) - 1]; return [Math.atan2(o.y - r.y, o.x - r.x), i]; }).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
    r.gear = { sym: syms[k % 3], ts, open: ts.length >= 5 ? 3 : ts.length === 2 ? 1 : 2 };
    for (const i of ts) delete tunnels[i].mon, delete tunnels[i].foot;
    r.name = r.name || '歯車の間';
  });
  return { ...base, id: 'temple:' + (seed >>> 0), name: '古猿の神殿', temple: true, rooms, tunnels };
}

// ---------------- 奈落の大竜窟（拡張「奈落の最下層」） ----------------
// 入口は2つか3つ（種で決まる）。3・4番手の開始ボーナスのあと、スタートプレイヤーから順に、どの入口から潜るかを選ぶ。
//   秘密の数や近さは入口ごとに違ってよい（それを見て、どの入口から潜るかを選ぶ）。
//   地上へ出られるのは入口の1つ「出口」（exitAt・種で決まる）だけ。出口の下には関所がある（abyssGate）。
// 牙の坑道（剣の祭壇・剣の門つき）を、その入口の数で作ってから:
//   市場をすべて撤去し、深層のランダムな部屋に市場を1つ（1部屋となりからも使える: rules.marketReach）。
//   30点より低い秘宝を除き、深層に35点を1つ足す（深層は 30・35・40）。
//   深層の下に最下層（abyss: 霧に包まれている）を4段足す（上から 4〜5・4〜5・3〜4 部屋、いちばん下は奈落の商人）。
//     段と段はジグザグに交差なしでつなぎ、同じ段の隣どうしも4割つなぐ（2026.12.15 公開の地図と同じ網の目。段を1部屋ずつ広げた）。
//     秘宝は4つ（50・55・65・75。入口から遠い（鍵・剣なしの往復が長い）ほど高い）。隣り合わず、どれも通路2本以上（袋小路に置かない）。
//     秘宝どうしの近道には錠・剣の門・一方通行（下りだけ通れる）を置く（どれも1つ以上）。2つ目の秘宝の「寄り道」
//     （2つを取って帰る道 − 2つのうち遠い方を1つ取って帰る道）は、どの組でも鍵・剣なしで足 AB_MARG 以上（袋小路の版と同じ）。
//     合鍵・解錠針・鍵束・剣3があれば近道できる（それでも寄り道は足 AB_MARG_KEY 以上）。
//     下りる通路が2本以上なら、半分の地図で1本が「飛び降り」（下りだけ）。
//     錠・剣の門はどれも、ないと遠回りになる「近道」で、鍵・剣がなくてもどの入口からも4つの秘宝に行って帰れる（閉じ込めなし）。
//   最下層には奈落の秘密（5部屋）、剣の祭壇1、水晶洞1。通路の牙・足+は多め（錠・剣の門の通路には牙を置かない）。
// （2026.12.16 いったん「通り道＋袋小路4つ」にしたが、ルートが独立していて選べない・つながりがないので、網の目に戻した）
const ABYSS_Y = 1680, AB_ROW = [1790, 1935, 2080, 2230], AB_N = [[4, 5], [4, 5], [3, 4], [1, 1]];
const ABYSS_ART = [50, 55, 65, 75], AB_MARG = 4, AB_MARG_KEY = 1, AB_MAXOBS = 10;
const DEEP_MARKET = ['奈落前の闇市', '地底の露店', '骨董屋の穴', '盗品市'];
// 出口の関所（2026.12.16、地下墓地の関所にならう）: 地上へ出られるのは入口の1つ（出口）だけ。
//   上層1段目（入口のすぐ下）と2段目の間の通路は、ほとんど下りの一方通行。上れるのは出口の真下の部屋へ入る2本だけで、
//   片方の端が錠の近道（合鍵・解錠針・鍵束）、もう片方の端が険しい登り道（足+2）。ほかの入口へは戻れない（入るだけ）。
//   出口の真下の部屋から2段目への通路は3本以上にする（足りなければ交差しない通路を足す）。閉じ込めができる土台は使わない
const AB_GATE_FOOT = 2;
function abyssGate(base, R) {
  const rooms = base.rooms.map(r => ({ ...r })), tunnels = base.tunnels.map(t => ({ ...t }));
  const byId = new Map(rooms.map(r => [r.id, r])), E = base.entrances, row = r => rowOfY(r.y);
  const X = E[Math.floor(R() * E.length)];
  const up = t => t.a === X || t.b === X ? null : t;
  const G = byId.get(tunnels.filter(t => t.a === X || t.b === X).map(t => t.a === X ? t.b : t.a)[0]);
  if (!G || row(G) !== 1) return null;
  const isDown = (t, r) => (t.a === r.id || t.b === r.id) && row(byId.get(t.a === r.id ? t.b : t.a)) >= 2;
  // 出口の真下の部屋から2段目への通路を3本以上に（ほかの通路と交差せず、ほかの部屋の近くを通らない）
  const segX = (p, q, r, s) => { const o = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)); return o(p, q, r) * o(p, q, s) < 0 && o(r, s, p) * o(r, s, q) < 0; };
  const near = (a, b, c) => { const dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / (dx * dx + dy * dy))); return Math.hypot(a.x + dx * k - c.x, a.y + dy * k - c.y) < 60; };
  const linked = q => tunnels.some(t => (t.a === G.id && t.b === q.id) || (t.b === G.id && t.a === q.id));
  for (const q of rooms.filter(r => row(r) === 2 && !linked(r)).sort((p, q) => Math.hypot(p.x - G.x, p.y - G.y) - Math.hypot(q.x - G.x, q.y - G.y))) {
    if (tunnels.filter(t => isDown(t, G)).length >= 3) break;
    if (Math.hypot(q.x - G.x, q.y - G.y) > 440) break;
    if (tunnels.some(t => t.a !== G.id && t.b !== G.id && t.a !== q.id && t.b !== q.id && segX(G, q, byId.get(t.a), byId.get(t.b)))) continue;
    if (rooms.some(r => r !== G && r !== q && near(G, q, r))) continue;
    tunnels.push({ a: G.id, b: q.id });
  }
  const gd = tunnels.filter(t => isDown(t, G));
  if (gd.length < 2) return null;
  // 関所: 出口の真下の部屋の通路は、片方の端が錠、もう片方の端が険しい登り道、あいだは下りの一方通行
  const mid = t => (byId.get(t.a).x + byId.get(t.b).x) / 2;
  gd.sort((p, q) => mid(p) - mid(q)); if (R() < 0.5) gd.reverse();
  const clear = t => { for (const k of ['foot', 'mon', 'lock', 'blade', 'oneway']) delete t[k]; t.gate = true; };
  const downward = (t, top) => { if (t.a !== top.id) [t.a, t.b] = [t.b, t.a]; t.oneway = true; };
  gd.forEach((t, i) => { clear(t); if (i === 0) t.lock = true; else if (i === gd.length - 1) t.foot = AB_GATE_FOOT; else downward(t, G); });
  // ほかの入口の下: 入口→1段目、1段目→2段目は下りの一方通行（入るだけ）
  for (const e of E) {
    if (e === X) continue;
    const t0 = tunnels.find(t => t.a === e || t.b === e); const g = byId.get(t0.a === e ? t0.b : t0.a);
    clear(t0); downward(t0, byId.get(e));
    for (const t of tunnels.filter(t => isDown(t, g))) { clear(t); downward(t, g); }
  }
  // 閉じ込めの確認: 鍵・剣なしで入れる部屋は鍵・剣なしで出口へ戻れる（鍵・剣があるときも同じ）
  const m = { rooms, tunnels, start: 1, entrances: E };
  for (const key of [false, true]) { const f = dijkstra(m, E, { key }), b = dijkstra(m, X, { key, reverse: true }); for (const id of f.keys()) if (!b.has(id)) return null; }
  return { ...base, rooms, tunnels, exitAt: X };
}
export function generateAbyss(seed, tries = 0) {
  const ents = rng((seed ^ 0xE7A9C3) >>> 0)() < 0.5 ? 2 : 3; // 入口の数は種で決まる（作り直しても変えない）
  const base = abyssGate(generateBlade((seed + tries) >>> 0, { ents }), rng(((seed + tries) ^ 0x6A7E5) >>> 0));
  if (!base) { if (tries < 20) return generateAbyss(seed, tries + 1); throw new Error('奈落の地図を作れなかった seed=' + seed); }
  for (let k = 0; k < 60; k++) {
    // 作れないときは少しずつ条件をゆるめる（30回目から: 40点の手前の水晶洞・深層の下3段からも下りる、50回目から: 下りる通路1本でもよい）
    const m = abyssAttempt(base, rng(((seed + tries) ^ 0xAB1550 ^ Math.imul(k + 1, 0x9E3779B1)) >>> 0), k >= 30 ? (k >= 50 ? 2 : 1) : 0);
    if (m) return { ...base, id: 'abyss:' + (seed >>> 0), name: '奈落の大竜窟', abyssMap: true, fog: 'abyss', h: AB_ROW[3] + 110, abyssY: ABYSS_Y, ...m,
      // 3・4番手の開始ボーナスに「解錠針」を足す（この地図だけ。どの入口から潜るかの選び方が広がる）
      rules: { marketReach: 1, countdown: [1, 1, 2, 2, 3, 3, null], startBonus: ['boots', 'kotsu', 'toishi', 'coin2', 'pick1'] } };
  }
  // それでも作れなければ、隣の種の土台で作る（地図の id は元の種のまま）
  if (tries < 20) return generateAbyss(seed, tries + 1);
  throw new Error('奈落の地図を作れなかった seed=' + seed);
}
function abyssAttempt(base, R, relax) {
  const rooms = base.rooms.map(r => ({ ...r })), tunnels = base.tunnels.map(t => ({ ...t }));
  const byId = new Map(rooms.map(r => [r.id, r]));
  const nbs = r => tunnels.filter(t => t.a === r.id || t.b === r.id).map(t => byId.get(t.a === r.id ? t.b : t.a));
  const key = (a, b) => Math.min(a.id, b.id) + '-' + Math.max(a.id, b.id);
  const has = new Set(tunnels.map(t => key(byId.get(t.a), byId.get(t.b))));
  const link = (a, b, o = {}) => { if (has.has(key(a, b))) return null; has.add(key(a, b)); const t = { a: a.id, b: b.id, ...o }; tunnels.push(t); return t; };
  const free = r => !r.entrance && !r.market && !r.crystal && !r.artifact && !r.feat && !r.altar && !r.abyssShop;
  // 市場を撤去し、30点より低い秘宝を除く
  for (const r of rooms) { if (r.market) { delete r.market; delete r.name; } if (r.artifact && r.artifact < 30) delete r.artifact; }
  const deep = rooms.filter(r => r.deep), r40 = rooms.find(r => r.artifact === 40);
  { const c = R.shuffle(deep.filter(r => free(r) && rowOfY(r.y) >= 7)); const r = c.find(x => !nbs(x).some(q => q.artifact)) || c[0]; if (!r) return null; r.artifact = 35; delete r.secret; }
  { const r = R.shuffle(deep.filter(free))[0]; if (!r) return null; r.market = true; r.name = R.pick(DEEP_MARKET); delete r.secret; }
  // 最下層の部屋（4段）
  let id = rooms.length + 1; const rows = [];
  AB_ROW.forEach((y, ri) => {
    const n = R.int(...AB_N[ri]), span = (W - 160) / n, row = [];
    for (let k = 0; k < n; k++) {
      const x = n === 1 ? W / 2 + Math.round((R() - 0.5) * 200) : Math.round(80 + span * (k + 0.5) + (R() - 0.5) * span * 0.4);
      const r = { id: id++, x: Math.max(70, Math.min(W - 70, x)), y: Math.round(y + (R() - 0.5) * 30), deep: true, abyss: true };
      rooms.push(r); byId.set(r.id, r); row.push(r);
    }
    rows.push(row);
  });
  const ab = rows.flat(), shop = rows[3][0], abSet = new Set(ab.map(r => r.id));
  shop.abyssShop = true; shop.name = '奈落の商人';
  // 部屋どうしが近すぎない（印が重ならない）
  for (const r of ab) for (const q of rooms) if (q !== r && Math.hypot(q.x - r.x, q.y - r.y) < 125) return null;
  // 段と段を交差なしでつなぐ・同じ段の隣どうし
  for (let ri = 0; ri + 1 < rows.length; ri++) {
    const A = rows[ri], B = rows[ri + 1]; let i = 0, j = 0; link(A[0], B[0]);
    while (i < A.length - 1 || j < B.length - 1) {
      if (i === A.length - 1) j++; else if (j === B.length - 1) i++; else if (R() < 0.22) { i++; j++; } else if (A[i + 1].x < B[j + 1].x) i++; else j++;
      link(A[i], B[j]);
    }
  }
  rows.slice(0, 3).forEach(row => { for (let k = 0; k + 1 < row.length; k++) if (R() < 0.4) link(row[k], row[k + 1]); });
  // 深層の最下部から最下層へ下りる通路（2〜3本）。40点の部屋とその手前の水晶洞からは下りない
  const segX = (p, q, r, s) => { const o = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)); return o(p, q, r) * o(p, q, s) < 0 && o(r, s, p) * o(r, s, q) < 0; };
  const nearSeg = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy; const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)); return Math.sqrt((p.x - a.x - k * dx) ** 2 + (p.y - a.y - k * dy) ** 2); };
  const clear = (a, b) => !has.has(key(a, b))
    && tunnels.every(x => x.a === a.id || x.b === a.id || x.a === b.id || x.b === b.id || !segX(a, b, byId.get(x.a), byId.get(x.b)))
    && rooms.every(r => r === a || r === b || nearSeg(r, a, b) > 60);
  const ban = new Set(r40 ? [r40.id, ...(relax ? [] : nbs(r40).map(q => q.id))] : []);
  const tops = rooms.filter(r => !r.abyss && r.deep && rowOfY(r.y) >= (relax ? 8 : 9) && !ban.has(r.id));
  const pairs = []; for (const a of tops) for (const b of rows[0]) if (Math.abs(a.x - b.x) < (relax ? 800 : 460)) pairs.push([a, b]);
  let got = 0; const usedA = new Set(), usedB = new Set(), descents = [];
  for (const [a, b] of R.shuffle(pairs)) {
    if (got >= 3) break;
    if (usedA.has(a.id) || usedB.has(b.id) || !clear(a, b)) continue;
    descents.push(link(a, b)); usedA.add(a.id); usedB.add(b.id); got++;
  }
  if (got < (relax === 2 ? 1 : 2)) return null;
  // 最下層の通路は険しい: 下りる通路は足+1、ほかは牙・足+をばらまく（通路が前の地図より多いので、牙は少し控えめ）
  for (const t of descents) { t.foot = 1; if (R() < 0.5) t.mon = 1; }
  for (const t of tunnels) {
    if (!abSet.has(t.a) || !abSet.has(t.b)) continue;
    if (R() < 0.5) t.mon = R() < 0.3 ? 2 : 1;
    if (R() < 0.3) t.foot = 1;
  }
  // 秘宝の部屋: 2・3段目から、左右に4つに分けた帯に1つずつ（ほかの秘宝の帰り道の上に重ならない）。隣り合わない・通路2本以上
  //   置き方を12通りまで作り、障害を置く前の「2つ目の寄り道」がいちばん大きいものを選ぶ（下の measure）
  const cand = [...rows[1], ...rows[2]].filter(r => nbs(r).length >= 2), band = r => Math.min(3, Math.floor(r.x / (W / 4)));
  const picks = [];
  for (let k = 0; k < 12; k++) {
    const pick = [];
    for (let q = 0; q < 4; q++) {
      const c = R.shuffle(cand.filter(r => band(r) === q && !pick.some(p => nbs(p).includes(r))));
      if (!c.length) break; pick.push(c[0]);
    }
    if (pick.length === 4 && !picks.some(p => p.every(r => pick.includes(r)))) picks.push(pick);
  }
  if (!picks.length) return null;
  let arts = picks[0];
  const MARG = relax ? AB_MARG - 1 : AB_MARG; // 作り直しが30回を超えた地図は足3でよい
  // ---- 錠・剣の門・一方通行で、秘宝どうしの近道をふさぐ ----
  const m = { rooms, tunnels, start: 1, ...(base.entrances ? { entrances: base.entrances } : {}) }, S = startOf(m), XS = base.exitAt ? [base.exitAt] : S; // XS: 地上へ出られる部屋
  const E = m.entrances || [m.start];
  // 速い Dijkstra（足だけ・二分ヒープ）。地図を作る途中の測りに使う（距離の値と行ける部屋は mapgen の dijkstra と同じ）
  const dj = (from, key = false, reverse = false) => {
    const adj = new Map(), add = (a, b, c) => { let l = adj.get(a); if (!l) adj.set(a, l = []); l.push(b, c); };
    for (const t of tunnels) {
      if ((t.lock || t.blade) && !key) continue;
      const c = 1 + (t.foot || 0), a = reverse ? t.b : t.a, b = reverse ? t.a : t.b;
      add(a, b, c); if (!t.oneway) add(b, a, c);
    }
    const dist = new Map(), hd = [], hv = [];
    const push = (d, v) => { let i = hd.length; hd.push(d); hv.push(v); while (i > 0) { const p = (i - 1) >> 1; if (hd[p] <= d) break; hd[i] = hd[p]; hv[i] = hv[p]; i = p; } hd[i] = d; hv[i] = v; };
    const pop = () => {
      const d0 = hd[0], v0 = hv[0], d = hd.pop(), v = hv.pop(), n = hd.length;
      if (n) { let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let s = i, sd = d; if (l < n && hd[l] < sd) { s = l; sd = hd[l]; } if (r < n && hd[r] < sd) s = r; if (s === i) break; hd[i] = hd[s]; hv[i] = hv[s]; i = s; } hd[i] = d; hv[i] = v; }
      return [d0, v0];
    };
    for (const x of [].concat(from)) { dist.set(x, 0); push(0, x); }
    while (hd.length) {
      const [d, u] = pop(); if (d > dist.get(u)) continue;
      const l = adj.get(u); if (!l) continue;
      for (let i = 0; i < l.length; i += 2) { const v = l[i], nd = d + l[i + 1], od = dist.get(v); if (od === undefined || nd < od) { dist.set(v, nd); push(nd, v); } }
    }
    return dist;
  };
  // 鍵・剣なしで、どの入口からも4つの秘宝に行けて、行ける部屋からはどれも出口へ戻れる。鍵・剣があれば最下層のどの部屋にも行けて戻れる
  const safe = () => {
    const f0 = dj(S), b0 = dj(XS, false, true);
    if (arts.some(r => !f0.has(r.id))) return false;
    for (const id of f0.keys()) if (!b0.has(id)) return false;
    const f = dj(S, true), b = dj(XS, true, true);
    if (!ab.every(r => f.has(r.id) && b.has(r.id))) return false;
    if (m.entrances) {
      const need = rooms.filter(r => f0.has(r.id) && (r.artifact || r.abyss)).map(r => r.id);
      for (const e of m.entrances) { const fe = dj(e); if (need.some(x => !fe.has(x))) return false; }
    }
    return true;
  };
  // 2つ目の秘宝の寄り道（組ごと）= 2つを取って帰る道 − 2つのうち遠い方を1つ取って帰る道。いちばん安い組（first→second の順）を返す
  const measure = (key = false) => {
    const fw = dj(S, key), bw = dj(XS, key, true), D = new Map(arts.map(a => [a.id, dj(a.id, key)]));
    if (arts.some(r => !fw.has(r.id) || !bw.has(r.id))) return { min: -99, at: 99, worst: null };
    const rt = r => fw.get(r.id) + bw.get(r.id);
    let min = Infinity, at = 0, worst = null;
    for (const a of arts) for (const b of arts) {
      if (a.id >= b.id) continue;
      const ab = fw.get(a.id) + (D.get(a.id).get(b.id) ?? 99) + bw.get(b.id), ba = fw.get(b.id) + (D.get(b.id).get(a.id) ?? 99) + bw.get(a.id);
      const mg = Math.min(ab, ba) - Math.max(rt(a), rt(b));
      if (mg < min) { min = mg; at = 1; worst = ab <= ba ? { first: a, second: b } : { first: b, second: a }; } else if (mg === min) at++;
    }
    return { min, at, worst };
  };
  // from から to（部屋 id か、その集まり）への鍵・剣なしのいちばん安い道（通る通路と向き）
  const path = (from, to) => {
    const goal = to instanceof Set ? to : new Set([to]);
    const adj = new Map(rooms.map(r => [r.id, []]));
    for (const t of tunnels) { if (t.lock || t.blade) continue; const c = 1 + (t.foot || 0); adj.get(t.a).push([t.b, c, t]); if (!t.oneway) adj.get(t.b).push([t.a, c, t]); }
    const d = new Map([[from, 0]]), prev = new Map(), done = new Set();
    let end = null;
    for (;;) {
      let u = null; for (const [k, v] of d) if (!done.has(k) && (u == null || v < d.get(u))) u = k;
      if (u == null) break; if (goal.has(u)) { end = u; break; } done.add(u);
      for (const [v, c, t] of adj.get(u)) { const nd = d.get(u) + c; if (!d.has(v) || nd < d.get(v)) { d.set(v, nd); prev.set(v, [u, t]); } }
    }
    const out = []; let v = end; while (v != null && prev.has(v)) { const [u, t] = prev.get(v); out.push({ t, from: u, to: v }); v = u; }
    return out.reverse();
  };
  const exitSet = new Set(XS);
  const plain = t => abSet.has(t.a) && abSet.has(t.b) && t.a !== shop.id && t.b !== shop.id && !t.lock && !t.blade && !t.oneway;
  const count = k => tunnels.filter(t => abSet.has(t.a) && abSet.has(t.b) && t[k]).length;
  const better = (M2, M) => M2.min > M.min || (M2.min === M.min && M2.at < M.at);
  const done = M => M.min >= MARG && count('lock') && count('blade') && count('oneway');
  // e の向き（from→to）を通れなくする。一方通行は下り（または横）だけ通れる向きにする
  const block = (e, kind) => {
    const t = e.t, keep = { ...t };
    if (kind === 'oneway') { if (byId.get(e.to).y > byId.get(e.from).y + 60) return null; t.oneway = true; t.a = e.to; t.b = e.from; }
    else { if (kind === 'lock') t.lock = true; else t.blade = 3; delete t.mon; }
    return () => { for (const k of Object.keys(t)) delete t[k]; Object.assign(t, keep); };
  };
  let M = null;
  for (const p of picks) { arts = p; const M0 = measure(); if (!M || better(M0, M)) { M = M0; var bestPick = p; } }
  arts = bestPick; M = measure();
  if (!safe()) return null;
  for (let it = 0; !done(M); it++) {
    if (it >= AB_MAXOBS) return null;
    // ふさぐ道: 寄り道がいちばん安い組の、1つ目→2つ目と、2つ目→地上（最下層の中の通路だけ）
    const { first, second } = M.worst;
    const steps = [...path(first.id, second.id), ...path(second.id, exitSet)].filter((e, i, L) => plain(e.t) && L.findIndex(x => x.t === e.t) === i);
    // 種類: まだない種類から。そろっていればくじ（一方通行を少し多めに）
    const need = ['lock', 'blade', 'oneway'].filter(k => !count(k));
    const kinds = need.length ? [...need, ...R.shuffle(['lock', 'blade', 'oneway'].filter(k => !need.includes(k)))] : R.shuffle(['lock', 'blade', 'oneway', 'oneway']);
    let ok = false;
    for (const kind of [...new Set(kinds)]) {
      for (const e of R.shuffle(steps.slice())) {
        const undo = block(e, kind); if (!undo) continue;
        const M2 = measure();
        if ((better(M2, M) || (M.min >= MARG && M2.min >= MARG && need.includes(kind))) && safe()) { M = M2; ok = true; break; }
        undo();
      }
      if (ok) break;
    }
    if (!ok) return null;
  }
  // 下りる通路が2本以上なら、半分の地図で1本を「飛び降り」（下りだけ通れる一方通行）にする（ほかの通路から登って帰れて、上の基準を保つときだけ）
  if (descents.length >= 2 && R() < 0.5) {
    const d = R.pick(descents); d.oneway = true; // link(深層, 最下層) なので a→b が下り
    if (!safe() || !done(measure())) delete d.oneway;
  }
  // 合鍵・剣3があっても、2つ目の秘宝は足 AB_MARG_KEY 以上の寄り道
  if (measure(true).min < AB_MARG_KEY) return null;
  // 秘宝: 鍵・剣なしで入口から行って出口へ帰る道が長いほど高い点（同じ長さはくじ）。並べ替えの比べ方の中ではくじを引かない
  { const fw = dijkstra(m, S), bw = dijkstra(m, XS, { reverse: true });
    arts.map(r => [r, fw.get(r.id)[0] + bw.get(r.id)[0], R()]).sort((x, y) => x[1] - y[1] || x[2] - y[2]).forEach(([r], i) => { r.artifact = ABYSS_ART[i]; delete r.secret; }); }
  // 最下層の中身: 水晶洞1（2段目）、剣の祭壇1、奈落の秘密5
  { const r = R.shuffle(rows[1].filter(free))[0]; if (r) r.crystal = true; }
  { const r = R.shuffle(ab.filter(free))[0]; if (r) { r.feat = 'altar'; r.altar = true; } }
  R.shuffle(ab.filter(r => !r.artifact && !r.abyssShop && !r.altar)).slice(0, 5).forEach(r => r.secret = 'abyss');
  if (!safe()) return null;
  return { rooms, tunnels };
}
