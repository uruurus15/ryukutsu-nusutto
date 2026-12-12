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
const ops = ['sk', 'sw', 'bt', 'cl', 'gd', 'draw', 'heal', 'tele', 'trash', 'choose', 'if', 'then', 'else', 'allCl', 'rage', 'dmg',
  'othersCl', 'dragonAttack', 'dragonCubesBack', 'trashCard', 'trashBurgle', 'discardDraw', 'replaceRow', 'takeAdjacentSecret', 'buyCard', 'buyTomes',
  'ignoreCrystal', 'ignoreTunnelMonsters', 'gemDiscount', 'goldBonus', 'skPerClank', 'skPerClank2', 'pick', 'reveal', 'ghostOut', 'addGhost', 'per', 'othersDraw', 'endFire', 'medal', 'altarUse', 'extraTurn', 'cycle', 'takeRow', 'othersDmg', 'topDeck'];
const conds = ['companion', 'artifact', 'deep', 'gem', 'key', 'crown', 'escaped', 'shrines', 'ghost', 'weapon'];
const fields = ['name', 'type', 'cost', 'sw', 'count', 'fire', 'tags', 'vp', 'vpRule', 'play', 'reward', 'arrive', 'acquire', 'onBuy', 'starter', 'reserve', 'art', 'deepOnly', 'crystalOnly', 'danger', 'desc', 'cata', 'tome', 'mapOnly', 'noStart', 'bottom'];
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
  const m = maskFor(s, 0); if (m.players[1]?.hand.length) bad('mask');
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
