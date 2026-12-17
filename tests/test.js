// node tests/test.js [試合数] [人数] [パック,...]
import { newGame, dispatch, defs, supply, card, maskFor } from '../src/engine.js';
import { botAction } from '../src/bot.js';
import { PACKS, registerPack } from '../src/packs/index.js';
import testmech from './testmech.js';
registerPack(testmech); // 新しい効果の動作確認用（ゲームには出ない）

const N = +(process.argv[2] || 40);
const NP = process.argv[3] ? [+process.argv[3]] : [2, 3, 4];
const EXTRA = (process.argv[4] || '').split(',').filter(Boolean);
let fails = 0;
const bad = (m) => { fails++; if (fails < 15) console.log('NG', m); };

// ---- データの検査 ----
const ops = ['rainbow', 'autopilot', 'reverse', 'swapRand', 'roulette', 'flip', 'mimic', 'randCl', 'randDmg', 'sk', 'sw', 'bt', 'cl', 'gd', 'draw', 'heal', 'tele', 'trash', 'choose', 'if', 'then', 'else', 'allCl', 'rage', 'dmg',
  'othersCl', 'passCl', 'lockPass', 'dragonAttack', 'dragonCubesBack', 'trashCard', 'trashBurgle', 'discardDraw', 'replaceRow', 'takeAdjacentSecret', 'buyCard', 'buyTomes',
  'ignoreCrystal', 'ignoreTunnelMonsters', 'gemDiscount', 'goldBonus', 'skPerClank', 'skPerClank2', 'skPerScale', 'tok', 'collapseRand', 'digRand', 'scry', 'deckGain', 'gainMax', 'free', 'give', 'aside', 'anyMarket', 'pick', 'reveal', 'ghostOut', 'addGhost', 'per', 'othersDraw', 'endFire', 'medal', 'altarUse', 'extraTurn', 'cycle', 'takeRow', 'othersDmg', 'topDeck', 'swim', 'curse', 'othersCurse', 'uncurse', 'uncurseHalf', 'wander', 'ignoreWeb', 'gainCard', 'cocoonCut', 'gainPart', 'freeRotate', 'guardPart', 'takeGuard', 'usePart', 'setGear', 'bagBack', 'wound', 'scale', 'glory', 'steal', 'stealFrom', 'mark', 'setMark', 'hold', 'holdRow', 'foresee', 'echo', 'payday', 'collapse', 'blockTunnel', 'dig', 'digTo', 'shift', 'shiftTo'];
const conds = ['companion', 'artifact', 'deep', 'gem', 'key', 'crown', 'escaped', 'shrines', 'ghost', 'weapon', 'flooded', 'cursed', 'nocurse', 'vein', 'parts3', 'abyss'];
const fields = ['name', 'type', 'limited', 'cost', 'sw', 'count', 'fire', 'tags', 'vp', 'vote', 'react', 'vpRule', 'play', 'reward', 'arrive', 'acquire', 'onBuy', 'starter', 'reserve', 'art', 'deepOnly', 'crystalOnly', 'danger', 'desc', 'cata', 'tome', 'mapOnly', 'noStart', 'roomOnly', 'guard', 'bottom', 'onEscape', 'stash', 'delay', 'upkeep', 'hire', 'hired', 'rowTick', 'talk', 'migrate', 'disguise'];
const isCond = c => conds.includes(c) || /^(item|secret):\w+$/.test(c);
function checkOps(where, list) {
  for (const o of list || []) {
    for (const k of Object.keys(o)) if (!ops.includes(k)) bad(`${where}: 不明な効果 ${k}`);
    if (o.if && !isCond(o.if)) bad(`${where}: 不明な条件 ${o.if}`);
    if (o.then) checkOps(where, o.then); if (o.else) checkOps(where, o.else);
    if (o.choose) o.choose.forEach(x => checkOps(where, x));
    if (o.per) { if (!['weapon', 'companion', 'gem'].includes(o.per.tag)) bad(`${where}: per の tag`); checkOps(where, o.per.ops); }
  }
}
{ // 札の id はパックをまたいで重ならない（後のパックが前の札を上書きしてしまう）
  const seenId = new Map();
  for (const pk of PACKS) for (const id of Object.keys(pk.cards || {})) { if (seenId.has(id)) bad(`札の id が重複: ${id}（${seenId.get(id)} と ${pk.id}）`); seenId.set(id, pk.id); }
}
for (const pk of PACKS) {
  for (const [id, c] of Object.entries(pk.cards || {})) {
    if (!['card', 'monster', 'device'].includes(c.type)) bad(`${id}: type`);
    if (c.type === 'monster' && !(c.sw > 0)) bad(`${id}: sw`);
    if (c.type !== 'monster' && c.cost == null) bad(`${id}: cost`);
    checkOps(id, c.play); checkOps(id, c.reward); checkOps(id, c.arrive); checkOps(id, c.acquire);
    // 分かれ道・かけつけはほかの人の手番に効くので、その人だけに効く効果に限る
    const own = ['gd', 'heal', 'cl', 'draw', 'dmg', 'bagBack'];
    for (const o of [...(c.vote || []).flat(), ...(c.react?.ops || [])]) for (const k of Object.keys(o)) if (!own.includes(k)) bad(`${id}: 分かれ道・かけつけに使えない効果 ${k}`);
    if (c.vote && (c.vote.length < 2 || !Array.isArray(c.vote[0]))) bad(`${id}: vote の形`);
    if (c.react && !['attack', 'artifact'].includes(c.react.on)) bad(`${id}: react.on`);
    for (const k of Object.keys(c)) if (!fields.includes(k)) bad(`${id}: 不明な項目 ${k}`);
    if (c.vpRule && !(c.vpRule.per || c.vpRule.set || (c.vpRule.if && isCond(c.vpRule.if)))) bad(`${id}: vpRule の形が不明`);
  }
  for (const m of pk.maps || []) {
    const ids = new Set(m.rooms.map(r => r.id));
    for (const t of m.tunnels) if (!ids.has(t.a) || !ids.has(t.b)) bad(`${m.id}: 通路 ${t.a}-${t.b}`);
    // 全部屋に入口から行けて、入口に戻れる（鍵あり想定）
    const adj = new Map(), radj = new Map();
    for (const t of m.tunnels) { (adj.get(t.a) || adj.set(t.a, []).get(t.a)).push(t.b); (radj.get(t.b) || radj.set(t.b, []).get(t.b)).push(t.a); if (!t.oneway) { (adj.get(t.b) || adj.set(t.b, []).get(t.b)).push(t.a); (radj.get(t.a) || radj.set(t.a, []).get(t.a)).push(t.b); } }
    const reach = (g) => { const seen = new Set([m.start]), q = [m.start]; while (q.length) { const u = q.pop(); for (const v of g.get(u) || []) if (!seen.has(v)) { seen.add(v); q.push(v); } } return seen; };
    const f = reach(adj), b = reach(radj);
    for (const r of m.rooms) { if (!f.has(r.id)) bad(`${m.id}: 部屋${r.id}に行けない`); if (!b.has(r.id)) bad(`${m.id}: 部屋${r.id}から戻れない`); }
  }
}

// ---- ランダム地図の検査 ----
{
  const G = await import('../src/mapgen.js');
  const GX = await import('../src/mapgen_ex.js');
  // 手作りの地図: 合鍵なしで閉じ込められる部屋がないこと・錠が1本以上あること
  for (const pk of PACKS) for (const m of pk.maps || []) { const an = G.analyze(m); if (an.traps) bad(`${m.id}: 合鍵なしで閉じ込められる部屋 ${an.traps}`); if (!an.locks) bad(`${m.id}: 錠がない`); if (an.lockSave < 2) bad(`${m.id}: 近道にならない錠がある`); if (an.lockExtra) bad(`${m.id}: 錠に足+・牙が付いている`); }
  let ng = 0;
  for (let k = 1; k <= 100; k++) {
    const m = G.generateMap(k * 104729);
    const p = G.problems(G.analyze(m));
    if (p.length) { ng++; if (ng < 4) bad(`ランダム地図 seed${k}: ${p.join(',')}`); }
    if (JSON.stringify(G.generateMap(k * 104729)) !== JSON.stringify(m)) bad('ランダム地図が同じ種で変わる');
  }
  if (ng) console.log(`ランダム地図 基準外 ${ng}/100`);
  // どの環境でも同じ地図になるか（指紋・並べ替えの方法に左右されないか。ブラウザでも同じものを確かめられる: tests/mapprint.js）
  { const r = (await import('./mapprint.js')).checkMapPrints(); for (const p of r.problems) bad('地図の指紋: ' + p); }
  // 地下墓地: 仕掛けの数・同じ種で同じ地図・山札が拡張の100枚に入れ替わる
  for (let k = 1; k <= 60; k++) {
    const m = G.generateCatacomb(k * 7919);
    const c = key => m.rooms.filter(r => r[key]).length;
    if (c('shrine') !== 5 || c('haunted') !== 4 || m.rooms.filter(r => r.vault).length !== 6 || c('spring') !== 2 || c('idol') !== 1 || m.tunnels.filter(t => t.portal).length !== 1) bad(`地下墓地 seed${k}: 仕掛けの数`);
    if (JSON.stringify(G.generateCatacomb(k * 7919)) !== JSON.stringify(m)) bad('地下墓地が同じ種で変わる');
    // 関所: 錠1本と足+2の帰り道があり、一方通行は下り。鍵なしで入れる部屋は鍵なしで戻れる
    const gt = m.tunnels.filter(t => t.gate), yOf = id => m.rooms.find(r => r.id === id).y;
    if (gt.filter(t => t.lock).length !== 1 || !gt.some(t => !t.lock && !t.oneway && t.foot === 2)) bad(`地下墓地 seed${k}: 関所の形`);
    if (gt.some(t => t.oneway && yOf(t.a) > yOf(t.b))) bad(`地下墓地 seed${k}: 関所の一方通行が上り`);
    { const f = G._dij(m, 1), b = G._dij(m, 1, { reverse: true }); if (m.rooms.some(r => f.has(r.id) && !b.has(r.id))) bad(`地下墓地 seed${k}: 閉じ込め`); }
  }
  for (let k = 1; k <= 60; k++) { // 牙の坑道: 祭壇3・剣の門3、同じ種で同じ、閉じ込めなし
    const m = G.generateBlade(k * 7919);
    if (m.rooms.filter(r => r.altar).length !== 3 || m.tunnels.filter(t => t.blade).length !== 3) bad(`牙の坑道 seed${k}: 仕掛けの数`);
    if (JSON.stringify(G.generateBlade(k * 7919)) !== JSON.stringify(m)) bad('牙の坑道が同じ種で変わる');
    const f = G._dij(m, 1), b = G._dij(m, 1, { reverse: true }); if (m.rooms.some(r => f.has(r.id) && !b.has(r.id))) bad(`牙の坑道 seed${k}: 閉じ込め`);
  }
  for (let k = 1; k <= 20; k++) { // 潮騒の洞窟: 水没10・物音の通路5・金貨の部屋、入口と市場は乾いている、水路は水没どうし
    const m = GX.generateTide(k * 7919);
    const fl = m.rooms.filter(r => r.flooded);
    if (fl.length !== 10 || m.tunnels.filter(t => t.noise).length !== 5 || m.rooms.filter(r => r.coin).length < 2) bad(`潮騒の洞窟 seed${k}: 仕掛けの数`);
    if (fl.some(r => r.entrance || r.market)) bad(`潮騒の洞窟 seed${k}: 入口か市場が水没`);
    { // 深層へは水没した部屋か市場を通らないと入れない
      const seen = new Set([1]), q = [1]; while (q.length) { const u = q.shift(); for (const t of m.tunnels) { const v = t.a === u ? t.b : t.b === u ? t.a : 0; const r = m.rooms[v - 1]; if (v && !seen.has(v) && !r.flooded && !r.market) { seen.add(v); q.push(v); } } }
      if (m.rooms.some(r => r.deep && seen.has(r.id))) bad(`潮騒の洞窟 seed${k}: 乾いた道で深層へ入れる`); }
    if (m.tunnels.some(t => t.water && !(m.rooms[t.a - 1].flooded && m.rooms[t.b - 1].flooded))) bad(`潮騒の洞窟 seed${k}: 水路の両端`);
    if (JSON.stringify(GX.generateTide(k * 7919)) !== JSON.stringify(m)) bad('潮騒の洞窟が同じ種で変わる');
  }
  for (let k = 1; k <= 20; k++) { // 呪われた王墓: 区画・呪いの通路5・仮面1
    const m = GX.generateTomb(k * 7919);
    if (m.tunnels.filter(t => t.curse).length !== 5 || m.rooms.filter(r => r.mask).length !== 1 || [0, 1, 2].some(z => !m.rooms.some(r => r.zone === z)) || m.rooms.some(r => r.zone > 2)) bad(`呪われた王墓 seed${k}: 仕掛けの数`);
    if (m.rooms.some(r => (r.zone === 0) !== !r.deep)) bad(`呪われた王墓 seed${k}: 区画と深層`);
    if (JSON.stringify(GX.generateTomb(k * 7919)) !== JSON.stringify(m)) bad('呪われた王墓が同じ種で変わる');
  }
  { const s3 = newGame({ players: [{ name: 'a' }, { name: 'b' }], mapId: 'tomb', seed: 3 }); const D = defs(s3);
    if (D.deck.filter(id => card(s3, id).pack === 'tomb').length !== 40 || D.deck.length !== 140) bad('呪われた王墓の山札: ' + D.deck.length);
    if (!(s3.wander >= 1 && s3.wander <= 2) || !D.reserve.some(r => r.card === 'boshu') || !D.market.some(m => m.id === 'gofu')) bad('呪われた王墓の準備'); }
  { const s4 = newGame({ players: [{ name: 'a' }, { name: 'b' }], packs: ['tomb'], mapId: 'random', seed: 3 }); const D = defs(s4);
    if (D.deck.length !== 118 || D.reserve.some(r => r.card === 'boshu') || D.market.some(m => m.id === 'gofu') || s4.wander != null) bad('ふつうの地図に王墓専用のものが混ざる: ' + D.deck.length); }
  for (let k = 1; k <= 20; k++) { // 鉱山: 鉱脈8・昇降機2 / 巣: 巣10・繭6（繭に秘宝なし）
    const m = GX.generateMine(k * 7919), l = GX.generateLair(k * 7919);
    if (m.rooms.filter(r => r.vein).length !== 8 || m.tunnels.filter(t => t.lift).length !== 2) bad(`鉱山 seed${k}: 仕掛けの数`);
    if (l.tunnels.filter(t => t.web).length !== 10 || l.rooms.filter(r => r.cocoon).length !== 6 || l.rooms.some(r => r.cocoon && r.artifact)) bad(`巣 seed${k}: 仕掛けの数`);
    if (JSON.stringify(GX.generateMine(k * 7919)) !== JSON.stringify(m) || JSON.stringify(GX.generateLair(k * 7919)) !== JSON.stringify(l)) bad('鉱山／巣が同じ種で変わる');
  }
  for (const [mp, n] of [['mine', 123], ['lair', 122]]) { const s5 = newGame({ players: [{ name: 'a' }, { name: 'b' }], mapId: mp, seed: 3 }); const D = defs(s5);
    if (!s5.packs.includes('goldsilk') || D.deck.length !== n) bad(`${mp} の山札: ${D.deck.length}`);
    if ((mp === 'lair') !== D.reserve.some(r => r.card === 'takuwae1')) bad(`${mp} の常設`); }
  { // 古猿の神殿: 歯車の部屋4つ以上、どの向きの組み合わせでも閉じ込めなし（くじで200通り試す）
    const E = await import('../src/engine.js');
    for (let k = 1; k <= 12; k++) {
      const m = GX.generateTemple(k * 7919); const gs = m.rooms.filter(r => r.gear);
      if (gs.length < 4 || gs.some(r => r.gear.ts.length < 2)) bad(`神殿 seed${k}: 歯車の部屋の数`);
      const s6 = newGame({ players: [{ name: 'a' }, { name: 'b' }], mapId: m.id, seed: k });
      for (let t = 0; t < 200; t++) {
        for (const r of gs) s6.gears[r.id] = Math.floor(Math.random() * r.gear.ts.length);
        const seen = new Set([1]), q = [1]; while (q.length) { const u = q.shift(); for (const e of E.exits(s6, u)) if (e.to && !seen.has(e.to) && !e.t.lock) { seen.add(e.to); q.push(e.to); } }
        const back = new Set([1]), q2 = [1]; while (q2.length) { const u = q2.shift(); for (const r of m.rooms) if (!back.has(r.id) && E.exits(s6, r.id).some(e => e.to === u && !e.t.lock)) { back.add(r.id); q2.push(r.id); } }
        const all = m.rooms.filter(r => !r.gear).map(r => r.id);
        if ([...seen].some(id => !back.has(id))) { bad(`神殿 seed${k}: 閉じ込め`); break; }
        if (gs.some(g => !seen.has(g.id))) { bad(`神殿 seed${k}: 歯車の部屋に入れない向き`); break; }
        void all;
      }
    }
    for (let k = 1; k <= 12; k++) { const m = GX.generateJungle(k * 7919); if (m.tunnels.filter(t => t.part).length !== 15 || m.tunnels.filter(t => t.noise).length !== 6) bad(`密林 seed${k}: 仕掛けの数`); }
    for (const [mp, n] of [['jungle', 122], ['temple', 125]]) { const s7 = newGame({ players: [{ name: 'a' }, { name: 'b' }], mapId: mp, seed: 3 }); const D = defs(s7);
      if (D.deck.length !== n || !D.market.some(x => x.id === 'tokimodoshi')) bad(`${mp} の山札・市場: ${D.deck.length}`);
      if (mp === 'temple' && s7.players.some(p => p.parts.gear + p.parts.spring + p.parts.oil !== 3)) bad('神殿の部品3つ');
      if (mp === 'jungle' && (Object.keys(s7.tparts).length !== 15 || !D.reserve.some(r => r.card === 'banpei'))) bad('密林の部品・番兵'); }
  }
  const ts0 = newGame({ players: [{ name: 'a' }, { name: 'b' }], mapId: 'tide', seed: 3 });
  { const D = defs(ts0); if (!ts0.packs.includes('tide')) bad('潮騒の洞窟で拡張が入らない');
    if (D.deck.filter(id => card(ts0, id).pack === 'base').length !== 100 || D.deck.filter(id => card(ts0, id).pack === 'tide').length !== 38) bad('潮騒の洞窟の山札が基本100＋拡張38でない: ' + D.deck.length);
    if (!D.market.some(m => m.id === 'diving') || !D.market.some(m => m.id === 'crown')) bad('潮騒の洞窟の市場');
    if (!D.reserve.some(r => r.card === 'namazu')) bad('潮騒の洞窟の常設に大ナマズがない'); }
  { const s2 = newGame({ players: [{ name: 'a' }, { name: 'b' }], packs: ['tide'], mapId: 'random', seed: 3 }); const D = defs(s2);
    if (D.deck.some(id => card(s2, id).mapOnly === 'tide') || D.reserve.some(r => r.card === 'namazu') || D.deck.length !== 120) bad('ふつうの地図に潮騒の洞窟専用の札が混ざる: ' + D.deck.length); }
  { const s5 = newGame({ players: [{ name: 'a' }, { name: 'b' }], packs: ['ape'], mapId: 'random', seed: 3 }); const D = defs(s5);
    if (D.deck.some(id => card(s5, id).mapOnly)) bad('ふつうの地図に古猿専用の札が混ざる'); }
  const cs = newGame({ players: [{ name: 'a' }, { name: 'b' }], mapId: 'catacomb', seed: 3 });
  if (!cs.packs.includes('catacomb')) bad('地下墓地で拡張が入らない');
  const dk = defs(cs).deck; if (dk.length !== 100 || dk.some(id => card(cs, id).pack !== 'catacomb')) bad('地下墓地の山札が拡張の100枚でない');
  const ns = newGame({ players: [{ name: 'a' }, { name: 'b' }], packs: ['catacomb'], mapId: 'random', seed: 3 });
  if (defs(ns).deck.some(id => card(ns, id).cata)) bad('ふつうの地図に地下墓地専用の札が混ざる');
}
const MAP = process.argv[5] || 'random';

// ---- 自動対戦 ----
const stat = { rounds: [], escaped: 0, koDeep: 0, koShallow: 0, players: 0, timeUp: 0, win: [], top: [], fires: 0, seen: new Set() };
function invariants(s, tag) {
  const D = defs(s), R = D.rules;
  s.players.forEach((p, i) => {
    if (supply(s, p) < 0) bad(`${tag}: P${i} キューブが負`);
    if (p.dmg > R.health) bad(`${tag}: P${i} dmg>health`);
    const nCards = p.deck.length + p.hand.length + p.discard.length + p.play.length + p.trashed.length;
    if (nCards < 10) bad(`${tag}: P${i} カード消失 ${nCards}`);
  });
  const rowN = s.row.filter(Boolean).length;
  if (s.dragon < 0) bad(`${tag}: dragon<0`);
  const m = maskFor(s, 0); if (!s.over && m.players[1]?.hand.length) bad('mask'); // 終わったあとは全員の札を見せる（仕様）
}
for (let g = 0; g < N; g++) {
  const np = NP[g % NP.length];
  const s = newGame({ players: Array.from({ length: np }, (_, i) => ({ name: 'CPU' + i, cpu: true })), packs: EXTRA, mapId: MAP, seed: 1000 + g });
  let steps = 0;
  while (!s.over && steps < 20000) {
    const pid = s.pend ? s.pend.pid : s.turn;
    const a = botAction(s, pid);
    const r = dispatch(s, pid, a);
    if (r.err) { bad(`g${g}: ${JSON.stringify(a)} → ${r.err}`); break; }
    for (const e of s.fx) { if (e.k === 'dragon') { stat.fires++; stat.dhit = (stat.dhit || 0) + e.draws.filter(d => d >= 0).length; stat.ddraw = (stat.ddraw || 0) + e.draws.length; } if (e.k === 'dmg') stat.dmg = (stat.dmg || 0) + e.n; if (e.k === 'buy' || e.k === 'fight' || e.k === 'device') stat.seen.add(e.card); }
    steps++;
    if (steps % 50 === 0) invariants(s, 'g' + g);
  }
  if (!s.over) { bad(`g${g}: 終わらない round=${s.round}`); continue; }
  stat.rounds.push(s.round);
  (stat.esc ||= []).push(s.players.filter(p => p.status === 'escaped').length / np);
  stat.players += np;
  s.players.forEach(p => { if (p.status === 'escaped') stat.escaped++; else if (p.deep) stat.koDeep++; else stat.koShallow++; });
  if (s.countdown?.step >= defs(s).rules.countdown.length) stat.timeUp++;
  stat.win.push(s.result.scores[s.result.rank[0]].total);
}
const avg = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
console.log(`試合 ${stat.rounds.length}/${N}  平均ラウンド ${avg(stat.rounds)} (最小${Math.min(...stat.rounds)} 最大${Math.max(...stat.rounds)})`);
console.log(`脱出 ${(stat.escaped / stat.players * 100).toFixed(0)}%  深層で気絶 ${(stat.koDeep / stat.players * 100).toFixed(0)}%  浅層で気絶 ${(stat.koShallow / stat.players * 100).toFixed(0)}%  時間切れ終了 ${stat.timeUp}`);
console.log(`竜ダメージ/人 ${(stat.dhit / stat.players).toFixed(2)}  総ダメージ/人 ${(stat.dmg / stat.players).toFixed(2)}  命中率 ${(stat.dhit / stat.ddraw * 100).toFixed(0)}%`);
{ const e = stat.esc, m = e.reduce((a, b) => a + b, 0) / e.length; console.log(`試合ごとの脱出率のばらつき（標準偏差） ${(Math.sqrt(e.reduce((a, b) => a + (b - m) ** 2, 0) / e.length) * 100).toFixed(0)}%`); }
console.log(`1位の平均点 ${avg(stat.win)}  竜の襲撃/試合 ${(stat.fires / stat.rounds.length).toFixed(1)}`);
{ const D0 = (await import('../src/packs/index.js')).compose(EXTRA, 'ryukutsu'); const never = [...new Set(D0.deck)].filter(id => !stat.seen.has(id)); if (never.length) console.log('一度も買われ／倒されなかった札:', never.join(' ')); }
if (EXTRA.length) { const ex = PACKS.filter(p => EXTRA.includes(p.id)).flatMap(p => Object.keys(p.cards)); console.log('拡張カードの登場:', ex.map(id => `${id}:${stat.seen.has(id) ? 'あり' : 'なし'}`).join(' ')); }
console.log(fails ? `NG ${fails}件` : 'OK');
process.exit(fails ? 1 : 0);
