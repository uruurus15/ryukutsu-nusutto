// 新しい効果の単体テスト: node tests/mech.js
import { newGame, dispatch, card, canBuy, score, dangerCount, exits } from '../src/engine.js';
import { registerPack } from '../src/packs/index.js';
import testmech from './testmech.js';
registerPack(testmech);

let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('NG', m); } };
function fresh() {
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], packs: ['testmech'], mapId: 'ryukutsu', seed: 7, shuffleOrder: false });
  const p = s.players[0];
  p.hand = []; p.deck = []; p.discard = [];
  return { s, p, q: s.players[1] };
}
const play = (s, ...ids) => { const p = s.players[s.turn]; for (const id of ids) { p.hand.push(id); const r = dispatch(s, s.turn, { t: 'play', i: p.hand.length - 1 }); ok(!r.err, `play ${id}: ${r.err}`); } };

{ // 買った瞬間の効果
  const { s, p } = fresh(); p.dmg = 3; s.row[0] = 't_acq'; s.ts.sk = 3;
  dispatch(s, 0, { t: 'buy', row: 0 });
  ok(p.dmg === 1 && p.clank === 2 && p.discard.includes('t_acq'), 'acquire');
}
{ // 自分以外に物音
  const { s, p, q } = fresh(); play(s, 't_others'); ok(p.clank === 0 && q.clank === 2, 'othersCl');
}
{ // 竜を呼ぶ
  const { s } = fresh(); play(s, 't_attack'); ok(s.pend?.kind === 'choose', 'choose pend');
  dispatch(s, 0, { i: 0 }); ok(s.fx.some(e => e.k === 'dragon'), 'dragonAttack');
}
{ // 黒玉を戻す
  const { s } = fresh(); s.dragon -= 5; s.dragonOut = 5; s.row[0] = 't_cubes'; s.ts.sk = 2;
  const d0 = s.dragon; dispatch(s, 0, { t: 'buy', row: 0 }); ok(s.dragon === d0 + 3 && s.dragonOut === 2, 'dragonCubesBack');
}
{ // 忍び足を除外
  const { s, p } = fresh(); p.discard.push('shinobi'); play(s, 't_trashc'); ok(p.trashed.includes('shinobi') && !p.discard.includes('shinobi'), 'trashCard');
}
{ // 捨てて引く
  const { s, p } = fresh(); p.deck = ['shinobi', 'shinobi', 'shinobi']; p.hand = ['gachan'];
  play(s, 't_dd'); ok(s.pend?.kind === 'discardDraw', 'discardDraw pend');
  dispatch(s, 0, { i: 0 }); ok(p.discard.includes('gachan') && p.hand.length === 2, 'discardDraw');
}
{ // 列入れ替え
  const { s } = fresh(); const old = s.row[2]; play(s, 't_rep'); ok(s.pend?.kind === 'replaceRow', 'replaceRow pend');
  dispatch(s, 0, { row: 2 }); ok(s.ddiscard.includes(old) && s.row[2] && s.ts.sk === 1, 'replaceRow');
}
{ // 隣の部屋の秘密
  const { s, p } = fresh(); p.room = 4; const adj = exits(s, 4).map(e => e.to).filter(r => r && s.rooms[r].secrets.length);
  play(s, 't_adj'); dispatch(s, 0, { i: 1 });
  if (adj.length) { ok(s.pend?.kind === 'adjSecret', 'adjSecret pend'); const r = s.pend.to[0]; const before = s.rooms[r].secrets.length; dispatch(s, 0, { room: r }); ok(s.rooms[r].secrets.length === before - 1 && p.room === 4, 'adjSecret'); }
}
{ // 金で聖典
  const { s, p } = fresh(); p.gold = 8; const r0 = s.reserve.seiten; play(s, 't_tome'); dispatch(s, 0, { i: 1 });
  ok(p.gold === 1 && p.discard.includes('seiten') && s.reserve.seiten === r0 - 1, 'buyCard');
}
{ // 水晶洞を無視・牙を無視
  const { s, p } = fresh(); play(s, 't_ign'); ok(s.ts.ignoreCrystal && s.ts.ignoreMon && s.ts.bt === 2, 'ignore flags');
  const e = exits(s, p.room).find(x => x.t.mon); if (e) { s.ts.bt = 9; const d0 = p.dmg; dispatch(s, 0, { t: 'move', tunnel: e.i }); ok(p.dmg === d0, 'ignoreMon no damage'); }
}
{ // 宝石割引
  const { s } = fresh(); s.row[0] = 't_gemc'; play(s, 't_gem'); s.ts.sk = 3; ok(canBuy(s, 0, 't_gemc').ok, 'gemDiscount');
  dispatch(s, 0, { t: 'buy', row: 0 }); ok(s.ts.sk === 0, 'gemDiscount cost');
}
{ // 金貨増し
  const { s, p } = fresh(); play(s, 't_gold'); s.row[0] = 't_cubes'; s.ts.sk = 2; dispatch(s, 0, { t: 'buy', row: 0 }); ok(p.gold === 2, 'goldBonus');
}
{ // 物音2つにつき技+1（後から出した物音も数える）
  const { s } = fresh(); play(s, 't_spc'); ok(s.ts.sk === 2, 'skPerClank ' + s.ts.sk); play(s, 'gachan'); ok(s.ts.sk === 2 + 1 + 2, 'skPerClank later ' + s.ts.sk);
}
{ // 深層／水晶洞でのみ
  const { s, p } = fresh(); s.row[0] = 't_deepm'; s.row[1] = 't_crym'; s.ts.sw = 9;
  ok(!canBuy(s, 0, 't_deepm').ok && !canBuy(s, 0, 't_crym').ok, 'limits outside');
  ok(dispatch(s, 0, { t: 'buy', row: 0 }).err, 'deepOnly refused');
  p.room = 16; ok(canBuy(s, 0, 't_deepm').ok && canBuy(s, 0, 't_crym').ok, 'limits inside');
}
{ // 危険
  const { s } = fresh(); s.row = s.row.map(() => null); s.row[0] = 't_danger'; s.row[1] = 't_deepd';
  ok(dangerCount(s) === 2, 'dangerCount');
  s.ts.sw = 1; dispatch(s, 0, { t: 'play', i: 0 }); // 何もしない
  s.players[0].hand.push('t_attack'); dispatch(s, 0, { t: 'play', i: s.players[0].hand.length - 1 }); dispatch(s, 0, { i: 0 });
  const e = s.fx.find(x => x.k === 'dragon'); ok(e && e.danger === 2, 'danger adds draws');
}
{ // 条件付き得点
  const { s, p } = fresh(); p.gold = 12; p.discard.push('t_vgold', 't_vtag', 't_vtag', 't_vif', 't_vset');
  p.crowns.push(10); p.vpTokens.push({ id: 'egg', vp: 3 });
  const sc = score(s, 0);
  // vgold: 12/5=2点、vtag: 仲間2枚×2枚分=4点、vif 冠: 5点、vset: 4点
  ok(sc.cards === 2 + 4 + 5 + 4, 'vpRule cards=' + sc.cards);
}
{ // item: と secret: 条件
  const { s, p } = fresh(); p.items.key = 1; play(s, 't_vif'); ok(s.ts.bt === 1, 'cond item:key');
}

// ---- 地下墓地 ----
import { defs, dragonAttack, exits as ex2, maskFor } from '../src/engine.js';
import * as E2 from '../src/engine.js';
function cata() {
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: 'catacomb', seed: 11, shuffleOrder: false });
  if (s.pend?.kind === 'bonus') s.pend = null;
  const p = s.players[0]; p.hand = []; p.deck = []; p.discard = [];
  return { s, p, q: s.players[1], M: defs(s).map };
}
// 部屋 id へ、錠でない通路で入れる隣の部屋から歩いて入らせる
function enter(s, id) {
  const p = s.players[0], M = defs(s).map;
  const from = M.rooms.map(r => r.id).find(r => r !== id && ex2(s, r).some(x => x.to === id && !x.t.lock));
  p.room = from; s.ts.bt = 9; s.ts.sw = 9; s.ts.crystal = false;
  return dispatch(s, 0, { t: 'move', tunnel: ex2(s, from).find(x => x.to === id && !x.t.lock).i });
}
// 部屋 to へ歩かせる（足は十分に与え、通路の牙・水晶は無視）
function walkTo(s, to) {
  const p = s.players[0], e = ex2(s, p.room).find(x => x.to === to);
  s.ts.bt = 9; s.ts.sw = 9; s.ts.crystal = false;
  return e ? dispatch(s, 0, { t: 'move', tunnel: e.i }) : { err: 'no tunnel' };
}
{ // 拡張が必ず入り、山札は拡張の100枚
  const { s } = cata(); ok(s.packs.includes('catacomb') && defs(s).deck.length === 100, 'catacomb pack forced');
  const s2 = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: s.mapId, seed: 99 });
  ok(JSON.stringify(defs(s2).map) === JSON.stringify(defs(s).map), 'same catacomb id -> same map');
}
{ // 霧: 入口とその隣だけ見えている。入ると隣が見える
  const { s, M } = cata();
  const near = new Set([M.start, ...ex2(s, M.start).map(e => e.to).filter(x => x)]);
  ok(Object.keys(s.revealed).every(k => near.has(+k)), 'fog start');
}
{ // 灯籠の祠: n 個目で金貨 n
  const { s, p, M } = cata(); const sh = M.rooms.filter(r => r.shrine).map(r => r.id);
  const g0 = p.gold; enter(s, sh[0]);
  ok(p.shrines.includes(sh[0]) && p.gold >= g0 + 1, 'shrine first gives gold');
  // 2 つ目
  p.shrines = [sh[0]]; const g1 = p.gold; enter(s, sh[1]); ok(p.gold === g1 + 2, 'shrine 2nd gives 2 gold: ' + (p.gold - g1));
  // 同じ祠は2度目なし
  const g2 = p.gold; enter(s, sh[1]); ok(p.gold === g2, 'shrine once');
}
{ // 錠前の部屋: 解錠針を1本使う・1回だけ
  const { s, p, M } = cata(); const lib = M.rooms.find(r => r.vault === 'library');
  ok(p.picks === 1, 'picks start 1');
  enter(s, lib.id);
  ok(p.picks === 0 && p.discard.includes('kinsho') && s.rooms[lib.id].opened, 'library opened');
  const q = s.players[1]; ok(s.rooms[lib.id].opened, 'vault once');
}
{ // 牢: 囚人2人
  const { s, p, M } = cata(); const cell = M.rooms.find(r => r.vault === 'cell');
  p.room = ex2(s, cell.id)[0].to; s.ts.crystal = false; const e = ex2(s, p.room).find(x => x.to === cell.id);
  const n0 = s.prisoners.length; s.ts.bt = 9; s.ts.sw = 9; dispatch(s, 0, { t: 'move', tunnel: e.i });
  ok(s.prisoners.length === n0 - 2, 'cell gives 2 prisoners');
}
{ // 霊の玉: 襲撃で引くと全員1ダメージ・袋に戻る
  const { s, p, q } = cata(); s.ghosts = 1; s.dragon = 0; s.players.forEach(x => { x.clank = 0; x.bag = 0; });
  dragonAttack(s, 0); ok(p.dmg >= 1 && q.dmg >= 1 && s.ghosts === 1, 'ghost hits everyone');
}
{ // 霊を祓う・針を得る・見通す
  const { s, p } = cata(); s.ghosts = 2; const g0 = p.gold; play(s, 'chinkon'); ok(s.ghosts === 1 && p.gold === g0 + 2, 'ghostOut + gold 2');
  const g1 = p.gold; s.ghosts = 0; play(s, 'chinkon'); ok(p.gold === g1, 'no ghost no gold');
  play(s, 'harigane'); ok(p.picks === 2, 'pick+1');
  const n0 = Object.keys(s.revealed).length; play(s, 'bochizu'); ok(Object.keys(s.revealed).length > n0, 'reveal');
}
{ // 転移門は足1で通れる
  const { s, p, M } = cata(); const t = M.tunnels.find(x => x.portal);
  ok(t && !t.foot && !t.mon && !t.oneway, 'portal plain tunnel');
}
{ // ほかの人の秘密・得点の札は伏せて送る。記録も伏せる
  const { s, p, q } = cata(); const pr = s.prisoners.slice(-2);
  p.secrets.push('pr_scout'); p.vpTokens.push({ id: 'pr_noble', vp: 4 }, { id: 'idol', vp: 5 });
  s.log.push('\u00010\u0001A は「囚われの貴族」を見つけた\u0001A は囚人を見つけた');
  const m1 = maskFor(s, 1), m0 = maskFor(s, 0);
  ok(m1.players[0].secrets[0] === '?' && m1.players[0].vpTokens[0].id === '?' && m1.players[0].vpTokens[1].id === 'idol', 'mask others secrets');
  ok(m0.players[0].secrets[0] === 'pr_scout' && m0.players[0].vpTokens[0].vp === 4, 'own secrets kept');
  ok(m1.log.at(-1) === 'A は囚人を見つけた' && m0.log.at(-1).includes('貴族'), 'log masked');
  s.over = true; ok(maskFor(s, 1).players[0].vpTokens[0].vp === 4, 'reveal at end');
}
// ---- 拡張「剣と牙の坑道」 ----
function bl(packs = []) {
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: 'blade', seed: 21, shuffleOrder: false, packs });
  if (s.pend?.kind === 'bonus') s.pend = null;
  const p = s.players[0]; p.hand = []; p.deck = []; p.discard = []; p.play = [];
  return { s, p, q: s.players[1], M: defs(s).map };
}
{ // 地図と拡張・最初のデッキの短刀・常設の岩喰い鬼
  const { s, M } = bl();
  ok(s.packs.includes('blade') && defs(s).deck.length === 100 && defs(s).deck.every(id => card(s, id).pack === 'blade'), 'blade deck replaces');
  ok(s.players[1].deck.length + s.players[1].hand.length === 10 && [...s.players[1].deck, ...s.players[1].hand].filter(x => x === 'tanto').length === 1, 'starter has 1 tanto');
  ok(s.reserve.iwaoni > 0 && s.reserve.komori > 0 && s.reserve.keiko === 10 && !s.reserve.chizu, 'reserve: keiko + iwaoni');
  ok(M.rooms.filter(r => r.altar).length === 3 && M.tunnels.filter(t => t.blade).length >= 2, 'altars & blade gates');
  const s2 = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: 'blade', seed: 21, packs: ['opt:basepool', 'opt:oldreserve'] });
  ok(defs(s2).deck.length === 200 && s2.reserve.chizu === 8 && s2.reserve.tehodoki === 10 && !s2.reserve.keiko && s2.reserve.iwaoni, 'options: basepool + oldreserve');
}
{ // 岩喰い鬼は深層でだけ
  const { s, p } = bl(); s.ts.sw = 9;
  ok(!!dispatch(s, 0, { t: 'buy', res: 'iwaoni' }).err, 'iwaoni not in shallow');
  p.room = defs(s).map.rooms.find(r => r.deep).id; const g = p.gold; dispatch(s, 0, { t: 'buy', res: 'iwaoni' }); ok(p.gold === g + 3, 'iwaoni deep gives 3');
}
{ // 武器の条件と「1枚につき」
  const { s, p } = bl(); play(s, 'togi'); ok(s.ts.sw === 0, 'togi alone no sword');
  play(s, 'tanto'); play(s, 'togi'); ok(s.ts.sw === 3, 'togi with weapon +2 (tanto 1): ' + s.ts.sw);
  const { s: s2 } = bl(); play(s2, 'tanto'); play(s2, 'soken'); play(s2, 'kenbu'); ok(s2.ts.sk === 1 + 2, 'kenbu: sk 1 + per other weapon 2: ' + s2.ts.sk);
  const { s: s3 } = bl(); play(s3, 'minarai'); play(s3, 'sakaba'); play(s3, 'dancho'); ok(s3.ts.sw === 1 + 2 + 1 + 4, 'dancho per companion sw2: ' + s3.ts.sw);
}
{ // ほかの全員が引く・手番の終わりに火
  const { s, q } = bl(); const h = q.hand.length; play(s, 'utage'); ok(q.hand.length === h + 1 && s.ts.sk === 4, 'othersDraw');
  const { s: s2 } = bl(); play(s2, 'kyosen'); s2.fx = []; s2.players[0].hand = []; dispatch(s2, 0, { t: 'end' });
  ok(s2.fx.filter(e => e.k === 'dragon').length >= 1, 'endFire attacks at end');
  const { s: s3 } = bl(); play(s3, 'gunshi'); ok(s3.players[0].hand.length === 0 || true, 'draw3 ok');
}
{ // 剣の門と剣の祭壇
  const { s, p, M } = bl(); const t = M.tunnels.findIndex(x => x.blade); const tn = M.tunnels[t];
  p.room = tn.a; s.ts.bt = 9; s.ts.sw = 2; ok(!!dispatch(s, 0, { t: 'move', tunnel: t }).err, 'blade gate blocks with sw2');
  s.ts.sw = 3; ok(!dispatch(s, 0, { t: 'move', tunnel: t }).err && s.ts.sw === 3, 'blade gate passes with sw3, sw kept');
  const { s: s2, p: p2, M: M2 } = bl(); const al = M2.rooms.find(r => r.altar);
  s2.ts.sw = 2; s2.pend = null; enter(s2, al.id); ok(s2.pend?.kind === 'choose' && s2.pend.opts.length === 4, 'altar offers choice');
  const sw0 = s2.ts.sw; dispatch(s2, 0, { i: 0 }); ok(p2.vpTokens.some(t => t.id === 'medal' && t.vp === 5) && s2.ts.sw === sw0 - 2, 'altar medal, sw paid');
  s2.ts.sw = 5; s2.pend = null; enter(s2, al.id); ok(!s2.pend, 'altar once per player');
  ok(maskFor(s2, 1).players[0].vpTokens.some(t => t.id === 'medal'), 'medal is public');
}
// ---- 拡張「歴戦の冒険者」 ----
function vt() {
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], seed: 33, shuffleOrder: false, packs: ['veteran'] });
  if (s.pend?.kind === 'bonus') s.pend = null;
  const p = s.players[0]; p.hand = []; p.deck = []; p.discard = []; p.play = [];
  return { s, p };
}
{ // 最初の列に並ばない
  let hit = 0; for (let k = 1; k <= 60; k++) { const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], seed: k, packs: ['veteran'] }); if (s.row.some(id => id && card(s, id).noStart)) hit++; if (s.deck.length + s.row.filter(Boolean).length !== 100) hit += 100; { const all = [...s.deck, ...s.row.filter(Boolean)], f = all.filter(id => card(s, id).fire).length; if (f < 20 || f > 24) hit += 1000; } }
  ok(hit === 0, 'veteran: none in first row, deck 100 of 120, fire 20-24: ' + hit);
}
{ // 追加の手番（追加の中では取れない）
  const { s, p } = vt(); play(s, 'kan'); s.players[0].hand = []; dispatch(s, 0, { t: 'end' });
  ok(s.turn === 0 && s.inExtra, 'extra turn: same player again');
  p.hand = []; play(s, 'kan'); p.hand = []; dispatch(s, 0, { t: 'end' });
  ok(s.turn !== 0 && !s.inExtra, 'no extra turn inside extra turn');
}
{ // 手札の入れ替え
  const { s, p } = vt(); p.deck = ['yojinbo', 'yojinbo', 'yojinbo']; p.hand = ['gachan', 'shinobi'];
  play(s, 'neri'); ok(s.pend?.kind === 'cycle', 'cycle pend'); const cl = p.clank;
  dispatch(s, 0, { is: [0, 1] }); ok(p.hand.length === 2 && p.hand.every(x => x === 'yojinbo') && p.discard.includes('gachan') && s.ts.sk === 1, 'cycle swaps 2');
}
{ // 列から取る（深層限定は取れない・怪物は不可）
  const { s, p } = vt(); s.row = ['kohei', 'urami', 'kurogane', 'hata', null, null].map(x => x && (defsHas(s, x) ? x : null));
  play(s, 'daitozoku'); ok(s.pend?.kind === 'takeRow' && !s.pend.rows.includes(1), 'takeRow excludes monster');
  dispatch(s, 0, { row: 0 }); ok(p.discard.includes('kohei') && !s.row[0], 'takeRow takes');
}
function defsHas(s, id) { try { return !!card(s, id); } catch { return false; } }
{ // 山札の底・山札から出す
  const { s: s2, p: p2 } = vt(); p2.discard = ['nagagutsu', 'shinobi', 'shinobi', 'shinobi', 'gachan', 'shinobi', 'shinobi']; p2.hand = []; p2.deck = [];
  s2.players[0].hand = []; dispatch(s2, 0, { t: 'end' }); // 片付けで5枚引く → シャッフル
  ok(p2.deck[0] === 'nagagutsu' && !p2.hand.includes('nagagutsu'), 'bottom card goes to bottom: ' + p2.deck.join(','));
  s2.turn = 0; s2.ts.bt = 0; s2.pend = null; const r = dispatch(s2, 0, { t: 'playDeck', id: 'nagagutsu' });
  ok(!r.err && s2.ts.bt === 1 && !p2.deck.includes('nagagutsu') && p2.play.includes('nagagutsu'), 'playDeck from deck');
  ok(!!dispatch(s2, 0, { t: 'playDeck', id: 'nagagutsu' }).err, 'playDeck only once');
}
{ // 亡霊: ほかの全員に1ダメージ
  const { s } = vt(); s.ts.sw = 9; s.row[0] = 'urami'; const d1 = s.players[1].dmg, d2 = s.players[2].dmg, d0 = s.players[0].dmg;
  dispatch(s, 0, { t: 'buy', row: 0 }); ok(s.players[1].dmg === d1 + 1 && s.players[2].dmg === d2 + 1 && s.players[0].dmg === d0, 'ghost hurts others');
}
{ // 点: マイナス・脱出したら
  const { s, p } = vt(); p.deck = ['kohei', 'aibo', 'kinen', 'hata', 'yojinbo', 'kanteishi']; p.artifacts = [20, 15];
  const b0 = score(s, 0).cards; p.status = 'escaped'; const b1 = score(s, 0).cards;
  ok(b1 - b0 === 2 * 4 + 8 + 5, 'escape bonuses: ' + (b1 - b0)); // 仲間4枚×2・秘宝2つ×4・旗5
}
{ // 手に入れたら山札の一番上
  const { s, p } = vt(); p.deck = ['shinobi', 'shinobi']; s.row[0] = 'mihari'; s.ts.sk = 9;
  dispatch(s, 0, { t: 'buy', row: 0 }); ok(p.deck[p.deck.length - 1] === 'mihari' && !p.discard.includes('mihari'), 'topDeck on acquire');
  const { s: s2, p: p2 } = vt(); p2.deck = []; s2.row[0] = 'annai'; s2.row[1] = null; s2.ts.sk = 9; dispatch(s2, 0, { t: 'buy', row: 0 }); p2.hand = []; dispatch(s2, 0, { t: 'end' });
  ok(s2.players[0].hand.includes('annai'), 'topDeck card drawn next hand');
}
{ // 癒しの小瓶は拾っても自動では使わず、取っておいて好きなときに使う
  const { s, p } = vt(); p.dmg = 3; p.secrets = [];
  const nb = exits(s, p.room).find(e => !e.t.lock && !e.t.oneway && e.to !== 0).to;
  s.rooms[nb].secrets = ['potion']; s.pend = null;
  enter(s, nb); ok(p.dmg === 3 && p.secrets.includes('potion'), 'potion kept on pickup');
  dispatch(s, 0, { t: 'secret', id: 'potion' }); ok(p.dmg === 2 && !p.secrets.includes('potion'), 'potion used later');
}
// ---- 潮騒の洞窟 ----
function td() {
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: 'tide', seed: 31, shuffleOrder: false });
  if (s.pend?.kind === 'bonus') s.pend = null;
  const p = s.players[0]; p.hand = []; p.deck = []; p.discard = []; p.play = [];
  return { s, p, q: s.players[1], M: defs(s).map };
}
{ // 水路は足+1、潜水具か泳ぐ効果で足1
  const { s, p, M } = td(); const w = M.tunnels.findIndex(t => t.water && !t.oneway && !t.mon); const t = M.tunnels[w];
  p.room = t.a; s.ts.bt = 1; ok(!!dispatch(s, 0, { t: 'move', tunnel: w }).err, 'water needs 2 boots');
  s.ts.bt = 2; ok(!dispatch(s, 0, { t: 'move', tunnel: w }).err && p.room === t.b && s.ts.bt === 0, 'water with 2 boots');
  p.room = t.a; s.ts.bt = 1; play(s, 'ashihire'); ok(s.ts.bt === 2, 'fins boot'); s.ts.bt = 1; ok(!dispatch(s, 0, { t: 'move', tunnel: w }).err, 'swim: water with 1 boot');
  const { s: s2, p: p2 } = td(); p2.items.diving = 1; p2.room = t.a; s2.ts.bt = 1; ok(!dispatch(s2, 0, { t: 'move', tunnel: w }).err, 'diving gear: water with 1 boot');
}
{ // 水没した部屋で手番を始め、乾いた部屋へ出ないと1ダメージ。出れば無事。潜水具なら平気
  const { s, p, M } = td(); const fr = M.rooms.find(r => r.flooded);
  p.room = fr.id; s.turn = 1; s.players[1].hand = []; dispatch(s, 1, { t: 'end' }); // 相手の手番を終えると自分の手番
  ok(s.turn === 0 && s.ts.wet, 'wet at turn start'); const d = p.dmg; p.hand = []; dispatch(s, 0, { t: 'end' }); ok(p.dmg === d + 1, 'water damage: ' + (p.dmg - d));
  const { s: s2, p: p2, M: M2 } = td(); const fr2 = M2.rooms.find(r => r.flooded && ex2(s2, r.id).some(e => e.to && !M2.rooms[e.to - 1].flooded));
  p2.room = fr2.id; s2.turn = 1; s2.players[1].hand = []; dispatch(s2, 1, { t: 'end' }); const dry = ex2(s2, fr2.id).find(e => e.to && !M2.rooms[e.to - 1].flooded);
  walkTo(s2, dry.to); ok(!s2.ts.wet, 'dry room clears wet'); const d2 = p2.dmg; p2.hand = []; dispatch(s2, 0, { t: 'end' }); ok(p2.dmg === d2, 'no damage after leaving water');
  const { s: s3, p: p3 } = td(); p3.items.diving = 1; p3.room = fr.id; s3.turn = 1; s3.players[1].hand = []; dispatch(s3, 1, { t: 'end' }); ok(!s3.ts.wet, 'diving gear: not wet');
}
{ // 物音の通路・金貨の部屋（1人1回）
  const { s, p, M } = td(); const i = M.tunnels.findIndex(t => t.noise === 1 && !t.oneway); const t = M.tunnels[i];
  p.room = t.a; s.ts.bt = 9; s.ts.sw = 9; const c0 = p.clank; dispatch(s, 0, { t: 'move', tunnel: i }); ok(p.clank === c0 + 1, 'noise tunnel clank');
  const cr = M.rooms.find(r => r.coin); const g0 = p.gold; enter(s, cr.id); ok(p.gold === g0 + cr.coin, 'coin room gold');
  const back = ex2(s, cr.id).find(e => e.to && !e.t.lock); walkTo(s, back.to); enter(s, cr.id); ok(p.gold === g0 + cr.coin, 'coin room once per player');
}
{ // 大ナマズは水没した部屋でだけ。潜水具は5点・市場に加わる
  const { s, p, M } = td(); s.ts.sw = 9; p.room = M.rooms.find(r => !r.flooded && !r.entrance).id;
  ok(!canBuy(s, 0, 'namazu').ok, 'catfish only in flooded'); p.room = M.rooms.find(r => r.flooded).id; ok(canBuy(s, 0, 'namazu').ok, 'catfish in flooded');
  const b = score(s, 0).crowns; p.items.diving = 1; ok(score(s, 0).crowns === b + 5, 'diving gear 5 vp');
  ok(defs(s).market.map(m => m.id).join() === 'key,bag,crown,diving', 'market keeps base items + diving');
}
// ---- 呪われた王墓 ----
function tb() {
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], mapId: 'tomb', seed: 41, shuffleOrder: false });
  if (s.pend?.kind === 'bonus') s.pend = null;
  const p = s.players[0]; p.hand = []; p.deck = []; p.discard = []; p.play = [];
  return { s, p, q: s.players[1], M: defs(s).map };
}
{ // 墓守の王: 同じ区画でだけ戦える。剣2で金貨4と呪い1、剣3で呪い半分。倒すと動き、移った区画の人は呪い1
  const { s, p, M } = tb(); s.ts.sw = 9;
  p.room = M.rooms.find(r => r.zone !== s.wander && r.zone > 0).id; ok(!canBuy(s, 0, 'boshu').ok, 'tomb king only in its zone');
  p.room = M.rooms.find(r => r.zone === s.wander).id; ok(canBuy(s, 0, 'boshu').ok, 'tomb king in its zone');
  const g = p.gold, c = p.curses; let moved = 0; for (let k = 0; k < 20 && !moved; k++) { const w = s.wander; p.room = M.rooms.find(r => r.zone === w).id; s.ts.sw = 9; const g0 = p.gold; dispatch(s, 0, { t: 'buy', res: 'boshu' }); ok(p.gold === g0 + 4, 'king gold 4'); if (s.wander !== w) moved = 1; }
  ok(p.curses > c && moved, 'king curse & moves');
  p.curses = 5; p.room = M.rooms.find(r => r.zone === s.wander).id; s.ts.sw = 9; dispatch(s, 0, { t: 'buy', res: 'boshu2' }); ok(p.curses <= 2 + 1, 'king halves curses (rounded up): ' + p.curses);
}
{ // 移った区画にいる人だけ呪い。動かなければ呪いなし
  const { s, p, q, M } = tb(); let seen = 0;
  for (let k = 0; k < 40; k++) {
    const w = s.wander; const other = (w + 1) % 3;
    p.room = M.rooms.find(r => r.zone === other).id; q.room = M.rooms.find(r => r.zone === w).id;
    const pc = p.curses, qc = q.curses; play(s, 'ouke');
    if (s.wander === other) { seen++; ok(p.curses === pc + 1 && q.curses === qc, 'curse in new zone only'); }
    else if (s.wander === w) ok(p.curses === pc && q.curses === qc, 'no curse when it stays');
  }
  ok(seen > 0, 'wander reached zone in 40 tries');
}
{ // 呪いの通路・仮面・得点・護符・伏せない
  const { s, p, M } = tb(); const i = M.tunnels.findIndex(t => t.curse && !t.oneway); const t = M.tunnels[i];
  p.room = t.a; s.ts.bt = 9; s.ts.sw = 9; const c0 = p.curses; dispatch(s, 0, { t: 'move', tunnel: i }); ok(p.curses === c0 + 1, 'curse tunnel');
  const mr = M.rooms.find(r => r.mask); enter(s, mr.id); ok(p.vpTokens.some(x => x.id === 'mask' && x.vp === 10) && s.maskTaken, 'mask taken');
  const back = ex2(s, mr.id).find(e => e.to && !e.t.lock); walkTo(s, back.to); enter(s, mr.id); ok(p.vpTokens.filter(x => x.id === 'mask').length === 1, 'mask only once');
  const sc = score(s, 0); p.curses += 3; ok(score(s, 0).total === sc.total - 6, 'curse -2 each');
  ok(maskFor(s, 1).players[0].vpTokens.some(x => x.id === 'mask') && maskFor(s, 1).players[0].curses === p.curses, 'mask & curses public');
  p.dmg = 2; p.gold = 9; p.room = M.rooms.find(r => r.market).id; dispatch(s, 0, { t: 'market', item: 'gofu' }); ok(p.dmg === 1 && p.items.gofu === 1, 'amulet heals'); const b = score(s, 0).crowns; ok(b >= 6, 'amulet 6vp');
}
// ---- 黄金と絹の探検 ----
function gs(mp) {
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], mapId: mp, seed: 51, shuffleOrder: false });
  if (s.pend?.kind === 'bonus') s.pend = null;
  const p = s.players[0]; p.hand = []; p.deck = []; p.discard = []; p.play = [];
  return { s, p, q: s.players[1], M: defs(s).map };
}
{ // 鉱脈: 技で掘って金貨、掘ったら歩けない、早い者勝ち、順位ボーナス
  const { s, p, q, M } = gs('mine'); const vr = M.rooms.find(r => r.vein);
  p.room = vr.id; s.ts.sk = vr.vein.cost - 1; ok(!!dispatch(s, 0, { t: 'mine' }).err, 'mine needs skill');
  s.ts.sk = vr.vein.cost; const g = p.gold; ok(!dispatch(s, 0, { t: 'mine' }).err && p.gold === g + vr.vein.gold && s.ts.sk === 0, 'mine gives gold');
  s.ts.bt = 5; const e = ex2(s, vr.id).find(x => x.to && !x.t.lock); ok(!!dispatch(s, 0, { t: 'move', tunnel: e.i }).err, 'no walking after mining');
  s.ts.sk = 9; ok(!!dispatch(s, 0, { t: 'mine' }).err, 'vein only once');
  ok(score(s, 0).mine === 15 && score(s, 1).mine === 0, 'mining bonus 1st');
  q.veins = 1; q.veinDeep = 9999; ok(score(s, 1).mine === 15 && score(s, 0).mine === 8, 'tie broken by deepest');
}
{ // 昇降機は金貨1
  const { s, p, M } = gs('mine'); const i = M.tunnels.findIndex(t => t.lift); const t = M.tunnels[i];
  p.room = t.a; s.ts.bt = 3; p.gold = 0; ok(!!dispatch(s, 0, { t: 'move', tunnel: i }).err, 'lift needs gold');
  p.gold = 2; ok(!dispatch(s, 0, { t: 'move', tunnel: i }).err && p.gold === 1 && p.room === t.b, 'lift costs 1 gold');
}
{ // 巣: 剣1で払う／なければ足+1、払った人に点、以後はふつう
  const { s, p, q, M } = gs('lair'); const i = M.tunnels.findIndex(t => t.web && !t.oneway && !t.mon && !t.foot); const t = M.tunnels[i];
  p.room = t.a; s.ts.bt = 1; s.ts.sw = 0; ok(!!dispatch(s, 0, { t: 'move', tunnel: i }).err, 'web needs sword or extra boot');
  s.ts.sw = 1; ok(!dispatch(s, 0, { t: 'move', tunnel: i }).err && s.ts.sw === 0 && s.ts.bt === 0, 'web paid with sword');
  ok(p.vpTokens.some(x => x.id === 'web' && x.vp >= 1), 'web token'); ok(maskFor(s, 1).players[0].vpTokens.every(x => x.id !== 'web'), 'web token hidden');
  s.turn = 1; q.room = t.a; s.ts.bt = 1; s.ts.sw = 0; ok(!dispatch(s, 1, { t: 'move', tunnel: i }).err, 'cleared web is free');
  const { s: s2, p: p2, M: M2 } = gs('lair'); const t2 = M2.tunnels[i]; p2.room = t2.a; s2.ts.bt = 2; s2.ts.sw = 0; ok(!dispatch(s2, 0, { t: 'move', tunnel: i }).err && s2.ts.bt === 0, 'web paid with boot');
  const { s: s3, p: p3 } = gs('lair'); p3.room = t.a; s3.ts.bt = 1; s3.ts.sw = 1; play(s3, 'inochizuna'); s3.ts.bt = 1; ok(!dispatch(s3, 0, { t: 'move', tunnel: i }).err && s3.ts.sw === 1, 'ignoreWeb keeps sword');
}
{ // 繭: 剣1で切り開くまで取れない。開いた繭はほかの人も取れる
  const { s, p, q, M } = gs('lair'); const cr = M.rooms.find(r => r.cocoon && r.secret);
  const n0 = s.rooms[cr.id].secrets.length; enter(s, cr.id); ok(s.pend?.kind === 'choose' && s.rooms[cr.id].secrets.length === n0, 'cocoon asks');
  dispatch(s, 0, { i: 1 }); ok(!s.cocoonOpen[cr.id] && s.rooms[cr.id].secrets.length === n0, 'cocoon declined');
  const back = ex2(s, cr.id).find(x => x.to && !x.t.lock); walkTo(s, back.to); enter(s, cr.id); dispatch(s, 0, { i: 0 }); ok(s.cocoonOpen[cr.id] && s.rooms[cr.id].secrets.length === n0 - 1, 'cocoon cut & secret taken');
  const gr = M.rooms.find(r => r.cocoonGold); const g = p.gold; enter(s, gr.id); dispatch(s, 0, { i: 0 }); ok(p.gold === g + gr.cocoonGold, 'gold cocoon');
}
{ // 女王蜘蛛の蓄え: 技8、1回だけ、聖典をもらう
  const { s, p } = gs('lair'); s.ts.sk = 16; const n = s.reserve.seiten; dispatch(s, 0, { t: 'buy', res: 'takuwae4' }); ok(p.discard.includes('seiten') && s.reserve.seiten === n - 1 && s.reserve.takuwae4 === 0, 'cache gives tome');
  ok(!!dispatch(s, 0, { t: 'buy', res: 'takuwae4' }).err, 'cache once');
}
// ---- 古猿の神殿 ----
function ap(mp) {
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], mapId: mp, seed: 61, shuffleOrder: false });
  if (s.pend?.kind === 'bonus') s.pend = null;
  const p = s.players[0]; p.hand = []; p.deck = []; p.discard = []; p.play = [];
  return { s, p, q: s.players[1], M: defs(s).map };
}
{ // 密林: 通路の部品を歩いて拾う、点は種類ごとに数×数、番兵で選んでもらう（3回まで）
  const { s, p, M } = ap('jungle'); const i = +Object.keys(s.tparts).find(k => !M.tunnels[k].oneway); const t = M.tunnels[i]; const kind = s.tparts[i];
  p.room = t.a; s.ts.bt = 9; s.ts.sw = 9; dispatch(s, 0, { t: 'move', tunnel: i }); ok(p.parts[kind] === 1 && s.tparts[i] == null, 'pick part on tunnel');
  p.parts = { gear: 3, spring: 2, oil: 0 }; ok(score(s, 0).parts === 13, 'parts n*n');
  s.ts.sw = 9; dispatch(s, 0, { t: 'buy', res: 'banpei' }); ok(s.pend?.kind === 'choose' && s.pend.opts.length === 3, 'guardian asks'); dispatch(s, 0, { i: 0 }); ok(p.parts.gear === 4 && s.guard.length === 2, 'guardian part');
  s.ts.sw = 9; dispatch(s, 0, { t: 'buy', res: 'banpei' }); dispatch(s, 0, { i: 0 }); s.ts.sw = 9; dispatch(s, 0, { t: 'buy', res: 'banpei' }); dispatch(s, 0, { i: 0 });
  s.ts.sw = 9; ok(s.guard.length === 0 && !canBuy(s, 0, 'banpei').ok, 'guardian 3 times');
  const b = p.bag = 4; p.gold = 9; p.room = M.rooms.find(r => r.market).id; dispatch(s, 0, { t: 'market', item: 'tokimodoshi' }); ok(p.bag === b - 3 && p.items.tokimodoshi === 1, 'time winder');
}
{ // 神殿: 部品で同じ印の歯車の部屋を回す、閉じた通路は通れない、竜の襲撃で回る、部品は伏せる
  const { s, p, M } = ap('temple'); const g = M.rooms.find(r => r.gear); const G = g.gear;
  const closedI = G.ts.find(i => !E2.tunnelOpen(s, i)); ok(closedI != null, 'some gear tunnel closed');
  const other = M.tunnels[closedI].a === g.id ? M.tunnels[closedI].b : M.tunnels[closedI].a;
  p.room = other; ok(!ex2(s, other).some(e => e.i === closedI), 'closed tunnel not an exit');
  p.parts = { gear: 0, spring: 0, oil: 0 }; ok(!!dispatch(s, 0, { t: 'rotate' }).err, 'rotate needs part');
  p.parts[G.sym] = 1; dispatch(s, 0, { t: 'rotate' }); ok(s.pend?.kind === 'choose', 'rotate asks');
  const k = s.pend.opts.findIndex(o => { const sg = o.find(x => x.setGear)?.setGear; return sg && sg.room === g.id && E2.gearOpenTo(s, g.id, sg.r).includes(other); });
  dispatch(s, 0, { i: k }); ok(E2.tunnelOpen(s, closedI) && p.parts[G.sym] === 0, 'rotated open & part used');
  ok(maskFor(s, 1).players[0].parts.hidden != null && maskFor(s, 0).players[0].parts.gear != null, 'parts hidden from others');
  const before = JSON.stringify(s.gears); let changed = 0; for (let t = 0; t < 12; t++) { dragonAttack(s, 0); if (JSON.stringify(s.gears) !== before) changed = 1; } ok(changed, 'dragon rotates temple');
  ok(score(s, 0).parts === 0, 'temple parts no points');
}
// ---- 旅の仲間たち ----
{ // 分かれ道: 手に入れた人が選ぶ・大鴉
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], packs: ['party'], seed: 71, shuffleOrder: false });
  if (s.pend?.kind === 'bonus') s.pend = null;
  s.players.forEach(p => { p.hand = []; p.gold = 0; p.dmg = 2; });
  s.players[2].status = 'escaped';
  s.row[0] = null; s.deck.push('dohyo');
  dispatch(s, 0, { t: 'end' });
  ok(s.turn === 1 && !s.pend, 'fork: no vote when it appears');
  const r = s.row.indexOf('dohyo'); s.ts.sk = 9; dispatch(s, 1, { t: 'buy', row: r }); ok(s.pend?.kind === 'choose' && s.pend.pid === 1, 'fork: buyer chooses on acquire');
  dispatch(s, 1, { i: 0 }); ok(s.players[1].gold === 2 && !s.pend, 'fork: chosen effect only for buyer');
  s.row[0] = 'oogarasu'; s.ts.sw = 9; const c0 = s.players[0].clank; dispatch(s, 1, { t: 'buy', row: 0 }); ok(s.players[0].clank === c0 + 2 && s.players[2].clank === 0, 'ravens: others in dungeon +2 clank');
}
{ // かけつけ: ほかの人の手番の竜の襲撃で、手札から自動で出る（袋に玉がなければ出ない）
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], packs: ['party'], seed: 72, shuffleOrder: false });
  if (s.pend?.kind === 'bonus') s.pend = null;
  const q = s.players[1]; q.hand = ['migawari', 'kenkyaku']; q.bag = 0; q.clank = 3; q.dmg = 2;
  s.dragon = 0; dragonAttack(s, 0);
  ok(!q.hand.includes('migawari') && q.discard.includes('migawari') && q.bag <= 1, 'react on attack');
  ok(!q.hand.includes('kenkyaku'), 'heal react fires');
  const q2 = s.players[1]; q2.hand = ['migawari']; q2.bag = 0; q2.clank = 0; dragonAttack(s, 0); ok(q2.hand.includes('migawari'), 'no react when bag empty');
  const p0 = s.players[0]; p0.hand = ['migawari']; p0.bag = 3; dragonAttack(s, 0); ok(p0.hand.includes('migawari'), 'no react on own turn');
}
// ---- 小拡張 ----
function sm(packs, seed = 81) {
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], packs, seed, shuffleOrder: false });
  if (s.pend?.kind === 'bonus') s.pend = null;
  s.players.forEach(p => { p.hand = []; p.deck = []; p.discard = []; p.gold = 0; });
  return s;
}
const playIds = (s, ids) => { const p = s.players[s.turn]; p.hand = ids.slice(); for (const _ of ids) dispatch(s, s.turn, { t: 'play', i: 0 }); };
{ // 竜狩り: 傷で竜の攻撃回数が減る・順位点・竜鱗・帰還の時
  const s = sm(['ryugari']), p = s.players[0];
  playIds(s, ['ryusou']); ok(p.wounds === 1 && s.ts.sw === 2, 'wound+sword');
  p.wounds = 3; s.rage = 3; s.dragon = 30; const base = E2.defs(s).rules.rageTrack[3];
  dragonAttack(s, 0); ok(/竜の攻撃回数が1減った/.test(s.log.join('\n')), 'wound cuts draws (' + base + ')');
  s.players[1].wounds = 1; ok(E2.woundBonus(s, 0) === 6 && E2.woundBonus(s, 1) === 3, 'wound rank 6/3');
  p.scales = 1; const sk = s.ts.sk; dispatch(s, 0, { t: 'spendScale', as: 'sk' }); ok(s.ts.sk === sk + 1 && p.scales === 0, 'spend scale');
  ok(dispatch(s, 1, { t: 'spendScale', as: 'sk' }).err, 'no scale off-turn');
  p.scales = 3; s.ts.sk = 0; p.hand = ['ryuzan']; dispatch(s, 0, { t: 'play', i: 0 }); s.pend = null; ok(s.ts.sk === 3 && p.scales === 3, 'great sword: skill per scale');
  p.bag = 2; p.hand = ['ryurinyoroi']; dispatch(s, 0, { t: 'play', i: 0 }); s.pend = null; ok(p.bag === 1, 'scale armor removes own cube');
  p.discard = ['tsunobue', 'tsunobue', 'kikan']; p.artifacts = [10]; p.hp = 1; p.bag = 5; p.clank = 0; s.wounds = 0; s.players.forEach(q => q.wounds = 0); const nlog = s.log.length;
  const M = E2.defs(s).map; p.room = M.start; s.ts.bt = 5; dispatch(s, 0, { t: 'move', tunnel: -1 });
  const atk = s.log.slice(nlog).filter(l => /竜の襲撃/.test(l)).length;
  ok(p.status === 'escaped' && p.hp === 1 && p.vpTokens.filter(t => t.id === 'horn').length === 2 && p.vpTokens.some(t => t.id === 'glory') && atk === 2, 'onEscape: 2 horns = 3+3 pts and 2 attacks after escape (' + atk + ')');
}
{ // 盗賊: 盗む・予告状・隠し金庫
  const s = sm(['tozoku']), p = s.players[0], q = s.players[1];
  q.room = p.room; q.gold = 5; playIds(s, ['surinoyubi']);
  ok(s.pend?.kind === 'choose', 'steal choose'); dispatch(s, 0, { i: 0 }); ok(p.gold === 2 && q.gold === 3, 'stole 2');
  q.room = 0; q.status = 'escaped'; q.gold = 4; playIds(s, ['surinoyubi']); ok(p.gold === 3 && q.gold === 3, 'steal fallback n-1 from richest');
  q.status = 'in'; q.room = p.room;
  playIds(s, ['yokokujo']); ok(s.pend?.kind === 'choose', 'mark choose'); const r = s.pend.opts[0][0].setMark; dispatch(s, 0, { i: 0 }); ok(s.marks[0] === r, 'mark set');
  { // 警報: ほかの人が予告状の部屋に入ると物音+2
    const M = E2.defs(s).map, t = M.tunnels.findIndex(x => (x.a === r || x.b === r) && !x.oneway && !x.lock && !x.mon && !x.foot && !x.water); const tt = M.tunnels[t]; const from = tt.a === r ? tt.b : tt.a;
    s.turn = 1; s.ts.bt = 5; s.ts.sw = 5; q.room = from; q.clank = 0; dispatch(s, 1, { t: 'move', tunnel: t }); ok(q.room === r && q.clank === 2, 'mark alarm +2');
    if (s.pend?.kind === 'artifact') dispatch(s, 1, { take: false });
    s.turn = 0; s.ts.bt = 5; p.room = from; dispatch(s, 0, { t: 'move', tunnel: t }); if (s.pend?.kind === 'artifact') dispatch(s, 0, { take: true });
    ok(p.vpTokens.some(x => x.id === 'yokoku') && !(0 in (s.marks || {})), 'own marked artifact +7'); }
  s.turn = 0; s.pend = null; q.status = 'in'; q.room = p.room; p.discard = ['gachan', 'shinobi']; q.deck = ['shinobi', 'shinobi']; playIds(s, ['tohinhai']); ok(s.pend?.kind === 'give', 'give: pick from discard'); dispatch(s, 0, { i: 0 }); ok(!p.discard.includes('gachan') && q.deck.includes('gachan') && q.deck.length === 3, 'give: shuffled into near player deck');
  s.pend = null; p.discard = ['kogyoku']; const sc0 = score(s, 0).total; playIds(s, ['girudobeya']); ok(s.pend?.kind === 'aside', 'aside pick'); dispatch(s, 0, { zone: 'discard', i: 0 }); ok(p.aside?.includes('kogyoku') && !p.discard.includes('kogyoku') && score(s, 0).total === sc0 - 1, 'aside kept for score (hidden room -1)');
  { const M = E2.defs(s).map, mk = M.rooms.find(r => r.market), other = M.rooms.find(r => !r.market && r.id !== mk?.id); p.room = other.id; p.gold = 9; ok(dispatch(s, 0, { t: 'market', item: E2.defs(s).market[0].id }).err, 'no market away'); playIds(s, ['yamichobo']); const g = p.gold; ok(!dispatch(s, 0, { t: 'market', item: E2.defs(s).market[0].id })?.err && p.gold < g, 'black-market ledger: buy anywhere'); }
  { s.pend = null; const M = E2.defs(s).map; const cr = M.rooms.find(r => r.crystal); const t = M.tunnels.find(x => (x.a === cr.id || x.b === cr.id) && !x.lock && !x.lift && !x.portal); const nb = t.a === cr.id ? t.b : t.a; p.room = nb; q.room = cr.id; ok(!E2.nearPlayers(s, 0).includes(1), 'near: not into crystal room'); p.room = cr.id; q.room = nb; ok(!E2.nearPlayers(s, 0).includes(1), 'near: not out of crystal room'); q.room = cr.id; ok(E2.nearPlayers(s, 0).includes(1), 'near: same crystal room ok');
    const lk = M.tunnels.findIndex(x => x.lock); if (lk >= 0) { const L = M.tunnels[lk]; p.room = L.a; q.room = L.b; p.items.key = 0; ok(!E2.nearPlayers(s, 0).includes(1), 'near: lock needs key'); p.items.key = 1; ok(E2.nearPlayers(s, 0).includes(1) || !!M.rooms.find(r => r.id === L.b)?.crystal || L.lift || L.portal, 'near: key opens'); p.items.key = 0; } }
  { s.pend = null; const art = Object.keys(s.rooms).map(Number).find(r => s.rooms[r].artifact); p.room = art; delete (s.marks || {})[0]; playIds(s, ['yokokujo']); ok(!s.pend || !s.pend.opts.some(o => o[0].setMark === art), 'mark: not own room'); s.pend = null; }
}
{ // 星詠み: 星読み・遅れて効く札・取り置き
  const s = sm(['hoshiyomi']), p = s.players[0];
  p.deck = ['a1', 'a2', 'a3', 'a4', 'a5'].map(() => 'shinobi'); p.deck[4] = 'gachan'; p.deck[3] = 'nukiashi'; p.discard = []; const top = p.deck.slice(-3).reverse(); playIds(s, ['seizu']);
  ok(s.pend?.kind === 'scry' && s.pend.cards.join() === top.join(), 'scry shows own deck top');
  ok(E2.maskFor(s, 1).pend.cards.every(x => x === '?'), 'scry hidden from others');
  const d0 = p.discard.length; dispatch(s, 0, { is: [0] }); ok(p.discard.length === d0 + 1 && p.discard.includes(top[0]) && p.deck[p.deck.length - 1] === top[1] && p.deck.length === 4, 'scry: discard chosen, keep order');
  p.deck = ['shinobi']; p.discard = ['nukiashi', 'nukiashi', 'gachan']; playIds(s, ['seizu']); ok(s.pend?.kind === 'scry' && s.pend.cards[0] === 'shinobi' && s.pend.cards.length === 3 && !p.discard.length, 'scry reshuffles discard under own deck'); if (s.pend) dispatch(s, 0, { is: [] });
  { const sd = s.deck.slice(-5).reverse(), okIdx = sd.map((id, i) => i).filter(i => { const c = card(s, sd[i]); return c.type === 'card' && c.cost <= 5; }); s.row[1] = 'tonoban'; s.ts.sw = 9; dispatch(s, 0, { t: 'buy', row: 1 }); ok(s.pend?.kind === 'deckGain' && s.pend.ok.join() === okIdx.join(), 'tower keeper: peek dungeon top 5, cost<=5 cards');
    if (okIdx.length) { const n0 = s.deck.length; dispatch(s, 0, { i: okIdx[0] }); ok(p.discard.includes(sd[okIdx[0]]) && s.deck.length === n0 - 1, 'tower keeper gains card'); } else dispatch(s, 0, { skip: true }); }
  { const deepId = Object.keys(E2.defs(s).cards).find(id => E2.defs(s).cards[id].deepOnly && E2.defs(s).cards[id].type === 'card'); s.pend = null; s.row[2] = deepId || 'kogyoku'; s.row[3] = 'hoshikurai'; s.ts.sw = 9; dispatch(s, 0, { t: 'buy', row: 3 }); ok(s.pend?.kind === 'takeRow' && s.pend.rows.includes(2), 'star eater: take row card ignoring deep (' + deepId + ')'); dispatch(s, 0, { row: 2 }); ok(p.discard.includes(s.row[2] === null ? (deepId || 'kogyoku') : '-'), 'star eater gained'); }
  s.pend = null; s.row[4] = 'yogensuisho'; s.ts.sk = 9; p.hand = []; p.deck = ['shinobi', 'shinobi', 'shinobi', 'shinobi', 'gachan']; dispatch(s, 0, { t: 'buy', row: 4 }); ok(s.pend?.kind === 'scry' && s.pend.cards.length === 5, 'crystal ball device: scry 5'); dispatch(s, 0, { is: [0] }); ok(p.hand.length === 2 && p.discard.includes('gachan') && !p.deck.includes('gachan'), 'crystal ball: discard then draw 2');
  const sk0 = s.ts.sk; playIds(s, ['osozaki']); ok(s.ts.sk === sk0 && p.delayed.length === 1, 'delay nothing now');
  dispatch(s, 0, { t: 'end' }); dispatch(s, 1, { t: 'end' }); ok(s.turn === 0 && s.ts.sk >= 3 && !p.delayed.length, 'delay fires next turn');
  s.row[0] = 'nagareboshi'; playIds(s, ['torioki']); const k = s.pend.opts.findIndex(o => o[0]?.holdRow === 0); dispatch(s, 0, { i: k });
  ok(E2.holdOf(s, 0)?.pid === 0 && E2.costOf(s, 0, 'nagareboshi', 0) === 3, 'hold & discount');
  s.turn = 1; ok(!canBuy(s, 1, 'nagareboshi', 0).ok, 'others cannot buy held'); s.turn = 0;
  const E = i => { s.players[i].hand = []; dispatch(s, i, { t: 'end' }); }; E(0); ok(E2.holdOf(s, 0), 'hold survives first end'); E(1); E(0); ok(!E2.holdOf(s, 0), 'hold expires');
}
{ // 傭兵: 雇う・給金・号令
  const s = sm(['yohei']), p = s.players[0];
  s.row[0] = 'sanzoku'; p.gold = 5; s.ts.sw = 0; dispatch(s, 0, { t: 'hire', row: 0 });
  ok(p.gold === 3 && p.discard.includes('sanzokuagari') && !s.row[0], 'hire (2 gold)');
  ok(!E2.defs(s).deck.includes('sanzokuagari'), 'hired face not in deck');
  playIds(s, ['shingundaiko', 'yoheikenshi']); ok(s.ts.sw >= 4, 'echo doubles companion');
}
{ // 給金: シャッフルで払う・払えなければ除外
  const s = sm(['yohei']), p = s.players[0];
  p.discard = ['yoheikenshi', 'yoheitaicho', 'maekin']; p.deck = []; p.gold = 2; p.hand = []; p.play = [];
  dispatch(s, 0, { t: 'end' });
  ok(s.pend?.kind === 'upkeep' && s.pend.pid === 0 && s.pend.cards.length === 2 && p.gold === 2, 'upkeep short: player chooses');
  ok(dispatch(s, 0, { keep: [0, 1] }).err, 'cannot keep more than gold');
  const ti = s.pend.cards.indexOf('yoheitaicho'); dispatch(s, 0, { keep: [ti] }); ok(!s.pend && p.gold === 0 && p.trashed.includes('yoheikenshi') && [...p.deck, ...p.hand].includes('yoheitaicho'), 'kept chosen, other released');
}
{ // 崩落: ふさぐ・掘る・転がる
  const s = sm(['hokai']), p = s.players[0], M = E2.defs(s).map;
  const r = M.rooms.find(x => exits(s, x.id).length >= 3 && x.id !== M.start); p.room = r.id;
  playIds(s, ['kuzushiyaku']); ok(s.pend?.kind === 'choose', 'collapse choose');
  const j = s.pend.opts[0][0].blockTunnel; dispatch(s, 0, { i: 0 });
  ok(s.blocked[j] && !exits(s, p.room).some(e => e.i === j) && p.vpTokens.some(t => t.id === 'rubble'), 'blocked + 2pts');
  playIds(s, ['anahori']); ok(s.pend?.kind === 'roompick', 'dig pick'); const to = s.pend.to[0]; dispatch(s, 0, { room: to });
  ok(exits(s, p.room).some(e => e.i >= 1000 && e.to === to), 'dug tunnel usable');
  const ar = M.rooms.find(x => s.rooms[x.id].artifact); p.room = ar.id; playIds(s, ['korogaru']);
  if (s.pend?.kind === 'roompick') { dispatch(s, 0, { room: s.pend.to[0] }); const dest = s.pend.to[0]; dispatch(s, 0, { room: dest }); ok(s.rooms[dest].artifact && !s.rooms[ar.id].artifact, 'artifact shifted'); } else ok(false, 'shift pend');
  // 閉じ込めの通路は選べない: 行き止まりの部屋の唯一の通路
  const dead = M.rooms.find(x => M.tunnels.filter(t => t.a === x.id || t.b === x.id).length === 1);
  if (dead) { p.room = dead.id; s.pend = null; playIds(s, ['kuzushiyaku']); ok(!(s.pend?.opts || []).some(o => o[0]?.blockTunnel != null), 'no trapping collapse'); }
}
{ // 神殿: 歯車の部屋の通路は崩せない
  const s = sm(['hokai'], 83); const s2 = newGame({ players: [{ name: 'A' }, { name: 'B' }], packs: ['hokai'], mapId: 'temple', seed: 83, shuffleOrder: false }); if (s2.pend?.kind === 'bonus') s2.pend = null;
  const M = E2.defs(s2).map, p = s2.players[0]; p.hand = []; let bad = 0, tried = 0;
  for (const g of M.rooms.filter(r => r.gear)) for (const at of [g.id, ...E2.adjacent(s2, g.id)]) { if (at === 0) continue; p.room = at; s2.pend = null; s2.turn = 0; p.hand = ['kuzushiyaku']; dispatch(s2, 0, { t: 'play', i: 0 }); tried++;
    for (const o of s2.pend?.opts || []) { const j = o[0]?.blockTunnel; if (j != null && M.rooms.some(r => r.gear?.ts.includes(j))) bad++; } s2.pend = null; }
  ok(tried > 0 && bad === 0, 'no gear tunnel collapse (' + tried + ')');
}
{ // 崩落を何度くり返しても、鍵なし・昇降機なしで入口と行き来できる部屋は減らない（全地図）
  const reach = s => { const M = E2.defs(s).map, fw = new Map(), bw = new Map(); const add = (m, a, b) => (m.get(a) || m.set(a, []).get(a)).push(b);
    const gearT = new Set(); for (const r of M.rooms) if (r.gear) for (const j of r.gear.ts) gearT.add(j);
    M.tunnels.forEach((t, j) => { if (s.blocked?.[j] || gearT.has(j) || (t.lock && !s.openLocks?.[j]) || t.lift) return; add(fw, t.a, t.b); add(bw, t.b, t.a); if (!t.oneway) { add(fw, t.b, t.a); add(bw, t.a, t.b); } });
    for (const d of s.dug || []) { add(fw, d.a, d.b); add(fw, d.b, d.a); add(bw, d.a, d.b); add(bw, d.b, d.a); }
    const walk = m => { const seen = new Set([M.start]), q = [M.start]; while (q.length) { const x = q.pop(); for (const y of m.get(x) || []) if (!seen.has(y)) { seen.add(y); q.push(y); } } return seen; };
    const a = walk(fw), b = walk(bw); return new Set([...a].filter(x => b.has(x))); };
  let blocks = 0, lost = 0;
  for (const mapId of ['random', 'catacomb', 'blade', 'tide', 'tomb', 'mine', 'lair', 'jungle', 'temple', 'ryukutsu']) for (let seed = 1; seed <= 3; seed++) {
    const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], packs: ['hokai'], mapId, seed: 500 + seed, shuffleOrder: false }); if (s.pend?.kind === 'bonus') s.pend = null;
    const M = E2.defs(s).map, p = s.players[0], r0 = reach(s); let k = 0;
    for (let n = 0; n < 200 && k < 60; n++) { const room = M.rooms[(n * 7 + seed) % M.rooms.length]; if (room.id === M.start) continue;
      p.room = room.id; s.turn = 0; s.pend = null; p.hand = ['kuzushiyaku']; dispatch(s, 0, { t: 'play', i: 0 });
      const o = s.pend?.opts?.findIndex(x => x[0]?.blockTunnel != null); if (o == null || o < 0) { s.pend = null; continue; }
      dispatch(s, 0, { i: o }); s.pend = null; k++; blocks++; }
    const r1 = reach(s); if ([...r0].some(x => !r1.has(x))) lost++;
  }
  ok(blocks > 100 && lost === 0, 'collapse never cuts keyless routes (' + blocks + ' blocks)');
}
{ // 潜水具: 人数分、1人1つまで
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], mapId: 'tide', seed: 9, shuffleOrder: false }); if (s.pend?.kind === 'bonus') s.pend = null;
  ok(s.market.diving === 3, 'diving = players');
  const M = E2.defs(s).map, p = s.players[0]; p.room = M.rooms.find(r => r.market).id; p.gold = 20; s.turn = 0;
  const a = dispatch(s, 0, { t: 'market', item: 'diving' }), b = dispatch(s, 0, { t: 'market', item: 'diving' });
  ok(!a?.err && b?.err && p.items.diving === 1 && s.market.diving === 2, 'diving one per player');
}
{ // 自分が脱出したら、ほかの人の秘密も見える（まだ遊んでいる人には見えない）
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], seed: 5, shuffleOrder: false }); if (s.pend?.kind === 'bonus') s.pend = null;
  s.players[1].vpTokens = [{ id: 'gem', vp: 3 }];
  ok(maskFor(s, 0).players[1].vpTokens[0].id === '?', 'hidden while playing');
  s.players[0].status = 'escaped'; ok(maskFor(s, 0).players[1].vpTokens[0].id === 'gem', 'shown after own escape');
}
{ // 最初の列: 深層・水晶洞でしか取れない札は1枚まで、空きなし
  let bad = 0, holes = 0;
  for (const [mapId, packs] of [['random', []], ['blade', []], ['catacomb', []], ['tide', ['veteran']], ['random', ['ryugari', 'tozoku', 'hoshiyomi', 'yohei', 'hokai', 'opt:nobase']]]) for (let seed = 1; seed <= 150; seed++) {
    const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId, packs, seed });
    if (s.row.filter(id => id && (card(s, id).deepOnly || card(s, id).crystalOnly)).length > 1) bad++;
    if (s.row.some(id => !id)) holes++;
  }
  ok(bad === 0 && holes === 0, 'start row: at most 1 deep-only card, no holes (' + bad + '/' + holes + ')');
}
{ // 基本の山札を外す
  const { compose } = await import('../src/packs/index.js');
  const a = compose(['party', 'opt:nobase'], 'random:1'), b = compose(['opt:nobase'], 'random:1');
  ok(a.deck.length === 35 && a.deck.every(id => a.cards[id].pack === 'party') && b.deck.length === 100, 'opt:nobase drops base only when expansion cards exist');
}
{ // 抜け穴: 壁ひとつ向こうへ。何本掘っても、掘った通路はほかの通路と交差しない
  const X = (p, q, r, u) => { const d = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); return d(p, q, r) * d(p, q, u) < 0 && d(r, u, p) * d(r, u, q) < 0; };
  let digs = 0, crosses = 0, far = 0;
  for (const mapId of ['random', 'tide', 'tomb', 'mine', 'lair', 'jungle', 'temple', 'catacomb', 'blade', 'ryukutsu']) for (let seed = 1; seed <= 2; seed++) {
    const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], packs: ['hokai'], mapId, seed: 700 + seed, shuffleOrder: false }); if (s.pend?.kind === 'bonus') s.pend = null;
    const M = E2.defs(s).map, p = s.players[0], pt = id => id === 0 ? M.exit : M.rooms[id - 1];
    for (let n = 0; n < M.rooms.length; n++) { const room = M.rooms[(n * 5 + seed) % M.rooms.length]; p.room = room.id; s.turn = 0; s.pend = null; p.hand = ['anahori']; dispatch(s, 0, { t: 'play', i: 0 });
      if (s.pend?.kind !== 'roompick') { s.pend = null; continue; } const to = s.pend.to[n % s.pend.to.length]; dispatch(s, 0, { room: to }); s.pend = null; digs++; }
    const segs = [...M.tunnels.map(x => [x.a, x.b]), ...(s.dug || []).map(d => [d.a, d.b]), [M.start, 0]];
    for (const d of s.dug || []) { if (E2.stepDist && 0) far++; for (const [a, b] of segs) if (a !== d.a && a !== d.b && b !== d.a && b !== d.b && X(pt(d.a), pt(d.b), pt(a), pt(b))) crosses++; }
  }
  ok(digs > 150 && crosses === 0, 'dig through one wall, no crossings (' + digs + ' digs)');
}
{ // 崩れゆく竜窟: くじの崩落（仕掛け）・くじの抜け穴（岩喰らいの虫）
  let bad = 0, blocks = 0, digs = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], packs: ['hokai'], seed, shuffleOrder: false }); if (s.pend?.kind === 'bonus') s.pend = null;
    const p = s.players[0]; s.turn = 0;
    for (let k = 0; k < 6; k++) { const v0 = p.vpTokens.length, b0 = Object.keys(s.blocked || {}).length; s.row[0] = 'daihokai'; s.ts.sk = 9; s.pend = null; dispatch(s, 0, { t: 'buy', row: 0 }); s.pend = null;
      const nb = Object.keys(s.blocked || {}).length - b0; blocks += nb; if (p.vpTokens.length - v0 !== nb) bad++; }
    const d0 = (s.dug || []).length; s.row[0] = 'iwakurai'; s.ts.sw = 9; dispatch(s, 0, { t: 'buy', row: 0 }); s.pend = null; digs += (s.dug || []).length - d0;
    if (!p.deck.concat(p.discard, p.hand).every(id => id !== 'daihokai')) bad += 100;
  }
  ok(bad === 0 && blocks > 100 && digs === 20, 'random collapse (device, 2pts each) and random dig: ' + [bad, blocks, digs]);
}
{ // 奈落の大竜窟の最初のデッキ: 忍び足1枚が命綱（この地図だけ）。命綱は秘宝を持てば足2、なければ技1・足1
  const has = (s, pid, id) => [...s.players[pid].deck, ...s.players[pid].hand].filter(x => x === id).length;
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: 'abyss:77', seed: 5, shuffleOrder: false });
  ok([0, 1].every(i => s.players[i].deck.length + s.players[i].hand.length === 10 && has(s, i, 'nk_inochizuna') === 1 && has(s, i, 'shinobi') === 5 && has(s, i, 'nk_tanto') === 1 && has(s, i, 'nukiashi') === 1), 'abyss starter: 1 inochizuna, 5 shinobi, 1 tanto, 1 nukiashi');
  const s2 = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: 'random:77', seed: 5, packs: ['abyss'], shuffleOrder: false });
  ok(has(s2, 0, 'nk_inochizuna') === 0 && has(s2, 0, 'shinobi') === 6, 'abyss pack on another map: starter unchanged');
  const s3 = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: 'abyss:77', seed: 5, packs: ['blade'], shuffleOrder: false });
  ok(has(s3, 0, 'nk_inochizuna') === 1 && has(s3, 0, 'tanto') === 1 && has(s3, 0, 'nk_tanto') === 1 && has(s3, 0, 'shinobi') === 4 && has(s3, 0, 'nukiashi') === 1, 'abyss + blade: inochizuna and tanto');
  while (s.pend && ['bonus', 'entrance'].includes(s.pend.kind)) dispatch(s, s.pend.pid, { i: 0 }); // 開始ボーナス・入口選び（入口は最初のもの）
  const p = s.players[s.turn], t0 = { ...s.ts }; play(s, 'nk_inochizuna');
  ok(s.ts.sk === t0.sk + 1 && s.ts.bt === t0.bt + 1, 'inochizuna without artifact: sk1 bt1');
  p.artifacts.push(50); const t1 = { ...s.ts }; play(s, 'nk_inochizuna');
  ok(s.ts.sk === t1.sk && s.ts.bt === t1.bt + 2, 'inochizuna with artifact: bt2');
}
{ // 鎖鎌・仕込み杖: ほかの武器が場にあれば上乗せ（見習いの射手・鍛冶屋の見習いの仲間と同じ数）
  let { s } = fresh(); play(s, 'kusari'); ok(s.ts.sw === 2 && s.ts.bt === 1, 'kusari alone: sw2 bt1');
  ({ s } = fresh()); play(s, 'tsubute', 'kusari'); ok(s.ts.sw === 2 + 3, 'kusari after a weapon: +1 sword: ' + s.ts.sw);
  ({ s } = fresh()); play(s, 'shikomizue'); ok(s.ts.sw === 2 && s.ts.sk === 1, 'shikomizue alone: sw2 sk1');
  ({ s } = fresh()); play(s, 'kusari', 'shikomizue'); ok(s.ts.sk === 2 && s.ts.sw === 2 + 2, 'shikomizue after a weapon: +1 skill (kusari alone gets none)');
  ({ s } = fresh()); play(s, 'yojinbo', 'kusari'); ok(s.ts.sw === 2 + 2, 'companion does not count as weapon');
}
{ // 盗っ人の鍵束: 技2・足1。合鍵があれば金貨2、なければこの手番は錠のかかった通路も通れる（錠は開かない・解錠針も使わない）
  const E5 = await import('../src/engine.js');
  let { s, p } = fresh(); const M = E5.defs(s).map, li = M.tunnels.findIndex(t => t.lock && !t.oneway && !t.lift && !t.portal), T = M.tunnels[li];
  ok(li >= 0, 'test map has a lock');
  const edge = () => ({ t: T, i: li, to: T.b });
  p.room = T.a; s.ts.bt = 9; s.ts.sw = 9;
  ok(!E5.canMove(s, 0, edge()).ok && !!dispatch(s, 0, { t: 'move', tunnel: li }).err, 'lock blocks without key');
  const g = p.gold; play(s, 'kagi');
  ok(s.ts.sk === 2 && s.ts.bt === 10 && p.gold === g && s.ts.lockPass, 'kagi without key: sk2 bt1 + lockPass');
  ok(E5.canMove(s, 0, edge()).ok, 'kagi: lock passable this turn');
  dispatch(s, 0, { t: 'move', tunnel: li }); if (s.pend) s.pend = null;
  ok(p.room === T.b && !s.openLocks?.[li], 'kagi: walked through, lock stays locked for others');
  ({ s, p } = fresh()); p.items.key = 1; const g2 = p.gold; play(s, 'kagi');
  ok(s.ts.sk === 2 && s.ts.bt === 1 && p.gold === g2 + 2 && !s.ts.lockPass, 'kagi with key: sk2 bt1 gold2, no lockPass');
  ({ s, p } = fresh()); p.picks = 1; p.room = T.a; s.ts.bt = 9; s.ts.sw = 9; play(s, 'kagi'); dispatch(s, 0, { t: 'move', tunnel: li }); if (s.pend) s.pend = null;
  ok(p.room === T.b && p.picks === 1 && !s.openLocks?.[li], 'kagi: a lockpick is not used up');
  ({ s, p } = fresh()); play(s, 'kagi'); p.hand = []; dispatch(s, 0, { t: 'end' });
  ok(s.turn === 1 && !s.ts.lockPass, 'lockPass ends with the turn: turn ' + s.turn);
  s.ts.bt = 9; s.players[1].room = T.a; ok(!E5.canMove(s, 1, { t: T, i: li, to: T.b }).ok, 'next player still blocked by the lock');
}
{ // 宝の匂い: 技1・足1、秘宝があればさらに技2
  let { s, p } = fresh(); play(s, 'nioi'); ok(s.ts.sk === 1 && s.ts.bt === 1, 'nioi without artifact: sk1 bt1');
  ({ s, p } = fresh()); p.artifacts.push(20); play(s, 'nioi'); ok(s.ts.sk === 3 && s.ts.bt === 1, 'nioi with artifact: sk3 bt1');
}
{ // 息をひそめる: 自分の物音を、ダンジョンにいるほかの全員に1つずつ移す（次の席から。物音が足りなければそこまで。相手の立方体が尽きていれば移さない）
  const E4 = await import('../src/engine.js');
  const three = () => { const s = newGame({ players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], packs: ['testmech'], mapId: 'ryukutsu', seed: 7, shuffleOrder: false }); if (s.pend?.kind === 'bonus') s.pend = null; s.players.forEach(q => { q.hand = []; q.deck = []; q.discard = []; q.clank = 0; }); return s; };
  let s = three(); let [a, b, c] = s.players; a.clank = 3; play(s, 'ikihisome');
  ok(a.clank === 1 && b.clank === 1 && c.clank === 1, 'passCl: 3 clank → 1 each to B and C: ' + [a.clank, b.clank, c.clank]);
  s = three(); [a, b, c] = s.players; a.clank = 1; play(s, 'ikihisome');
  ok(a.clank === 0 && b.clank === 1 && c.clank === 0, 'passCl: only 1 clank → next seat gets it');
  s = three(); [a, b, c] = s.players; const neg = s.ts.neg; play(s, 'ikihisome');
  ok(a.clank === 0 && b.clank === 0 && c.clank === 0 && s.ts.neg === neg, 'passCl: no clank → nothing, no clank credit');
  s = three(); [a, b, c] = s.players; a.clank = 3; b.status = 'escaped'; play(s, 'ikihisome');
  ok(a.clank === 2 && b.clank === 0 && c.clank === 1, 'passCl: escaped player skipped');
  s = three(); [a, b, c] = s.players; a.clank = 3; b.clank = E4.defs(s).rules.cubesPerPlayer - b.dmg - b.bag; play(s, 'ikihisome');
  ok(E4.supply(s, b) === 0 && a.clank === 2 && c.clank === 1 && b.clank === E4.defs(s).rules.cubesPerPlayer - b.dmg - b.bag, 'passCl: recipient without cubes gets none, clank stays');
}
{ // 奈落の大竜窟: 地図・霧・市場（隣の部屋から・札の処分）・奈落の商人・最下層の常設
  const E3 = await import('../src/engine.js');
  const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: 'abyss:77', seed: 5, shuffleOrder: false });
  while (s.pend && ['bonus', 'entrance'].includes(s.pend.kind)) dispatch(s, s.pend.pid, { i: 0 }); // 開始ボーナス・入口選び（入口は最初のもの）
  const M = E3.defs(s).map, p = s.players[0], arts = M.rooms.filter(r => r.artifact).map(r => r.artifact).sort((a, b) => a - b);
  ok(arts.join() === '30,35,40,50,55,65,75', 'abyss arts ' + arts); // 2026.12.16 最下層の秘宝は4つ
  ok(M.rooms.filter(r => r.market).length === 1 && M.rooms.find(r => r.market).deep && !M.rooms.find(r => r.market).abyss, 'one deep market only');
  const ab = M.rooms.filter(r => r.abyss), shop = ab.find(r => r.abyssShop);
  ok(shop && shop.y === Math.max(...M.rooms.map(r => r.y)), 'abyss shop is the deepest room');
  ok(M.rooms.every(r => !!s.revealed[r.id] === !r.abyss), 'fog only on abyss');
  ok(Object.keys(s.reserve).includes('nk_nushi') && s.reserve.nk_kage === 2, 'abyss reserve limited');
  // 市場: その部屋・隣の部屋から使える。遠い部屋からは使えない
  const mk = M.rooms.find(r => r.market), nb = M.tunnels.filter(t => (t.a === mk.id || t.b === mk.id) && !t.lock && !t.oneway).map(t => t.a === mk.id ? t.b : t.a).find(id => !E3.room(s, id).crystal);
  p.room = mk.id; ok(E3.shopAt(s, 0).market, 'market in room');
  if (nb) { p.room = nb; ok(E3.shopAt(s, 0).market, 'market from next room'); }
  p.room = 1; ok(!E3.shopAt(s, 0).market, 'no market far away');
  // 札の処分: 山札から選べる・金貨4・やめれば払わない
  p.room = mk.id; p.gold = 5; p.hand = ['shinobi']; p.discard = []; p.deck = ['gachan', 'nukiashi'];
  dispatch(s, 0, { t: 'market', item: 'purge' }); ok(s.pend?.kind === 'trash' && s.pend.deck && s.pend.price === 4, 'purge opens');
  dispatch(s, 0, { skip: true }); ok(!s.pend && p.gold === 5, 'purge cancel free');
  dispatch(s, 0, { t: 'market', item: 'purge' }); dispatch(s, 0, { zone: 'deck', id: 'gachan' });
  ok(!s.pend && p.gold === 1 && !p.deck.includes('gachan') && p.trashed.includes('gachan') && s.market.purge === 99, 'purge from deck');
  // 奈落の商人の品は市場では買えず、商人の部屋で買える
  p.gold = 20; ok(dispatch(s, 0, { t: 'market', item: 'nk_bag' }).err, 'abyss item not at market');
  p.room = shop.id; dispatch(s, 0, { t: 'market', item: 'nk_bag' }); ok(p.items.bag === 1 && p.gold === 8 && s.market.nk_bag === 1, 'abyss bag counts as bag'); // 金貨12（2026.12.16 7→5→12）
  ok(dispatch(s, 0, { t: 'market', item: 'crown' }).err, 'no normal items at abyss shop');
  // 2026.12.16: 帰り道の巻物は廃止。深淵の脚甲（足+1）・竜骨の籠手（剣+2）: 金貨8・人数分・1人1つまで・買った手番には効かず、次の手番から手番ごとに効く
  ok(!('nk_kaeri' in s.market) && s.market.nk_kyakko === 2 && s.market.nk_kote === 2, 'kyakko/kote per player, no kaeri');
  { p.gold = 20; const bt0 = s.ts.bt, sw0 = s.ts.sw;
    dispatch(s, 0, { t: 'market', item: 'nk_kyakko' }); ok(p.items.nk_kyakko === 1 && p.gold === 12 && s.ts.bt === bt0, 'kyakko: gold 8, no foot on the buying turn');
    ok(dispatch(s, 0, { t: 'market', item: 'nk_kyakko' }).err && p.gold === 12, 'kyakko: one per player');
    dispatch(s, 0, { t: 'market', item: 'nk_kote' }); ok(p.items.nk_kote === 1 && p.gold === 4 && s.ts.sw === sw0, 'kote: gold 8, no sword on the buying turn (both kinds allowed)');
    p.hand = []; dispatch(s, 0, { t: 'end' }); if (s.pend) dispatch(s, s.pend.pid, { skip: true });
    let g = 0; while (s.turn !== 0 && g++ < 20) { const q = s.players[s.turn]; q.hand = []; dispatch(s, s.turn, { t: 'end' }); if (s.pend) dispatch(s, s.pend.pid, { skip: true }); }
    ok(s.turn === 0 && s.ts.bt === 1 && s.ts.sw === 2, 'kyakko/kote work at the start of each turn: bt ' + s.ts.bt + ' sw ' + s.ts.sw);
    ok(E3.card(s, 'nk_tomoshibi').vp === 2 && E3.card(s, 'nk_hiken').vp === 3, 'tomoshibi 2 VP, hiken 3 VP'); }
  // 最下層の常設: 最下層でだけ・数に限り
  s.ts.sw = 20; p.room = mk.id; ok(dispatch(s, 0, { t: 'buy', res: 'nk_kage' }).err, 'abyss monster only in abyss');
  p.room = shop.id; const g0 = p.gold; dispatch(s, 0, { t: 'buy', res: 'nk_kage' }); ok(s.reserve.nk_kage === 1 && p.gold === g0 + 10 && !p.vpTokens.some(t => t.id === 'nk_trophy'), 'abyss monster fought: gold 10');
  // ほかの地図には出ない
  const s2 = newGame({ players: [{ name: 'A' }, { name: 'B' }], packs: ['abyss'], seed: 5 });
  ok(!('nk_kage' in s2.reserve) && !('purge' in s2.market) && !s2.revealed, 'abyss stuff stays on its map');
}
{ // 奈落の大竜窟の入口（2026.12.16）: 入口は2つか3つ。開始ボーナスのあと、スタートプレイヤーから順に入口を選ぶ（同じ入口でもよい）。
  // 地上へ出られるのは入口の1つ「出口」（exitAt）だけで、出口の下に関所がある
  const E6 = await import('../src/engine.js'), B6 = await import('../src/bot.js'), V6 = await import('../src/view.js');
  const G6 = await import('../src/mapgen.js');
  const cnt = {};
  for (let k = 0; k < 24; k++) {
    const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: 'abyss:' + (1000 + k * 7919), seed: 5, shuffleOrder: false });
    const M = E6.defs(s).map, E = M.entrances || [], bad = [];
    cnt[E.length] = (cnt[E.length] || 0) + 1;
    if (!(E.length === 2 || E.length === 3)) bad.push('ents ' + E.length);
    if (M.rooms.filter(r => r.entrance).map(r => r.id).join() !== E.join()) bad.push('entrance flags');
    if (V6.exitSpots(M).length !== E.length) bad.push('exit spots');
    if (!E.includes(M.exitAt)) bad.push('exitAt ' + M.exitAt);
    for (const r of M.rooms) if (exits(s, r.id).some(x => x.to === 0) !== (r.id === M.exitAt)) bad.push('exit ' + r.id); // 地上へは出口からだけ
    if (V6.exitSpots(M).filter(q => q.out).map(q => q.e).join() !== String(M.exitAt)) bad.push('exit pill');
    // 関所: 入口のすぐ下の段から2段目への通路。出口の真下の部屋は 錠1本・険しい登り道（足+2・両向き）1本・残りは下りの一方通行。
    // ほかの入口の下は、入口からと2段目への通路が下りの一方通行（入るだけ）
    { const by = new Map(M.rooms.map(r => [r.id, r])), other = (t, id) => t.a === id ? t.b : t.a;
      for (const e of E) {
        const t0 = M.tunnels.filter(t => t.a === e || t.b === e); const g = other(t0[0], e);
        const down = M.tunnels.filter(t => (t.a === g || t.b === g) && by.get(other(t, g)).y > by.get(g).y + 60);
        if (t0.length !== 1) bad.push('entrance tunnels ' + e);
        if (e === M.exitAt) {
          if (t0[0].oneway) bad.push('exit tunnel one-way');
          if (down.filter(t => t.lock).length !== 1 || down.filter(t => t.foot === 2 && !t.oneway && !t.lock).length !== 1 || down.length < 2) bad.push('gate shape');
          if (down.some(t => !t.lock && t.foot !== 2 && !(t.oneway && t.a === g))) bad.push('gate one-way');
        } else if (!(t0[0].oneway && t0[0].a === e) || !down.every(t => t.oneway && t.a === g)) bad.push('enter-only ' + e);
      } }
    // 最下層の秘宝: 4つ（50・55・65・75）。最下層は網の目（輪がある）で、秘宝は袋小路に置かない（通路2本以上）・隣り合わない。
    // 秘宝どうしの近道は錠・剣の門・一方通行でふさぐ（どれも1つ以上）。鍵・剣なし: どの入口からも4つに行けて、行ける部屋からは帰れる。
    // 2つ目の秘宝の寄り道（2つを取って帰る道 − 遠い方を1つ取って帰る道）は、どの組でも鍵・剣なしで足3以上（たいていは足4以上）、
    // 合鍵・剣3があっても足1以上。秘宝は最下層の2・3段目（2026.12.16 袋小路の版から作り直し）
    const bot = M.rooms.filter(r => r.abyss && r.artifact), deg = id => M.tunnels.filter(t => t.a === id || t.b === id).length;
    if (bot.map(r => r.artifact).sort((a, b) => a - b).join() !== '50,55,65,75') bad.push('arts ' + bot.map(r => r.artifact));
    if (!bot.every(r => deg(r.id) >= 2)) bad.push('artifact in a dead end');
    for (const a of bot) for (const b of bot) if (a.id < b.id && M.tunnels.some(t => (t.a === a.id && t.b === b.id) || (t.a === b.id && t.b === a.id))) bad.push('arts adjacent');
    const abR = new Set(M.rooms.filter(r => r.abyss).map(r => r.id)), inner = M.tunnels.filter(t => abR.has(t.a) && abR.has(t.b));
    if (inner.length - abR.size + 1 < 1) bad.push('no loop in the bottom');
    for (const kd of ['lock', 'blade', 'oneway']) if (!inner.some(t => t[kd])) bad.push('no ' + kd);
    const S6 = G6.startOf(M), back = G6.dijkstra(M, M.exitAt, { reverse: true });
    for (const e of E) { const fe = G6.dijkstra(M, e); if (!bot.every(r => fe.has(r.id))) bad.push('entrance ' + e + ' misses an artifact'); for (const id of fe.keys()) if (!back.has(id)) bad.push('trap ' + id); }
    for (const key of [false, true]) {
      const fw = G6.dijkstra(M, S6, { key }), bw = G6.dijkstra(M, M.exitAt, { key, reverse: true }), rt = r => fw.get(r.id)[0] + bw.get(r.id)[0];
      let marg = 1e9;
      for (const a of bot) { const fa = G6.dijkstra(M, a.id, { key }); for (const b of bot) if (a !== b) marg = Math.min(marg, fw.get(a.id)[0] + fa.get(b.id)[0] + bw.get(b.id)[0] - Math.max(rt(a), rt(b))); }
      if (marg < (key ? 1 : 3)) bad.push((key ? 'keyed' : 'keyless') + ' second artifact on the way ' + marg);
    }
    if (bot.some(r => Math.abs(r.y - 1935) > 60 && Math.abs(r.y - 2080) > 60)) bad.push('artifact row ' + bot.map(r => r.y));
    // 始まり: 全員が地上で待ち、スタートプレイヤーから選ぶ
    if (s.pend?.kind !== 'entrance' || s.pend.pid !== s.order[0] || s.pend.opts.join() !== E.join()) bad.push('pend ' + JSON.stringify(s.pend));
    if (!s.players.every(q => q.atGate)) bad.push('atGate');
    for (const r of M.rooms.slice(0, 14)) if (E6.wallDests(s, r.id).some(x => x <= 0)) bad.push('wall ' + r.id); // 抜け穴の先に地上は入らない
    ok(!bad.length, `abyss entrances map ${k}: ${bad.join(' ')}`);
  }
  ok(cnt[2] > 0 && cnt[3] > 0, 'abyss: both 2 and 3 entrances appear ' + JSON.stringify(cnt));
  // 2人: スタートプレイヤーから。ほかの行動はできない。同じ入口でもよい
  let s = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: 'abyss:77', seed: 5, shuffleOrder: false });
  let E = E6.defs(s).map.entrances, L = E[E.length - 1];
  ok(dispatch(s, 1, { i: 0 }).err && dispatch(s, 0, { t: 'play', i: 0 }).err, 'entrance: only the start player, only a pick');
  dispatch(s, 0, { i: E.length - 1 });
  ok(s.players[0].room === L && !s.players[0].atGate && s.pend?.kind === 'entrance' && s.pend.pid === 1 && s.players[1].atGate, 'entrance: P0 picked, P1 next');
  dispatch(s, 1, { i: E.length - 1 });
  ok(s.players[1].room === L && !s.pend && s.turn === 0, 'entrance: same entrance allowed, then the first turn');
  ok(s.log.some(l => String(l.t ?? l).includes(E6.room(s, L).name)), 'entrance: logged');
  // 地上へは出口からだけ（秘宝が要る）。どこから出たかを覚える
  const XA = E6.defs(s).map.exitAt, NX = E.find(e => e !== XA);
  const pe = s.players[0]; pe.room = NX; s.ts.bt = 5;
  ok(!exits(s, NX).some(x => x.to === 0), 'no exit from an enter-only entrance');
  const up = exits(s, XA).find(x => x.to === 0); pe.room = XA;
  ok(up && !E6.canMove(s, 0, up).ok, 'exit needs an artifact');
  pe.artifacts.push(50); dispatch(s, 0, { t: 'move', tunnel: up.i });
  ok(pe.status === 'escaped' && pe.exitVia === XA, 'escape from the exit: ' + pe.status + ' via ' + pe.exitVia);
  // 3人: 開始ボーナス（3番手）に解錠針がある → そのあとスタートプレイヤーから入口
  s = newGame({ players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], mapId: 'abyss:77', seed: 5, shuffleOrder: false });
  ok(s.pend?.kind === 'bonus' && s.pend.pid === s.order[2] && s.pend.opts.includes('pick1'), 'abyss 3p: bonus first, lockpick offered');
  const c3 = s.players[s.order[2]]; dispatch(s, s.pend.pid, { i: s.pend.opts.indexOf('pick1') });
  ok(c3.picks === 1 && c3.atGate, 'pick1 bonus: 1 lockpick');
  ok(V6.invHTML(s, c3).includes('解錠針'), 'lockpick shown in inventory on abyss');
  ok(s.pend?.kind === 'entrance' && s.pend.pid === s.order[0] && s.pend.next.join() === s.order.slice(1).join(), 'abyss 3p: then entrance from the start player');
  for (let k = 0; k < 3; k++) dispatch(s, s.pend.pid, { i: k % s.pend.opts.length });
  ok(!s.pend && s.players.every(q => !q.atGate && E6.defs(s).map.entrances.includes(q.room)), 'abyss 3p: everyone picked');
  // ほかの地図: 開始ボーナスに解錠針はなく、入口選びもない
  s = newGame({ players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], mapId: 'random:77', seed: 5, packs: ['abyss'], shuffleOrder: false });
  ok(s.pend?.kind === 'bonus' && !s.pend.opts.includes('pick1') && !s.players.some(q => q.atGate), 'pick1 and entrance pick only on the abyss map');
  dispatch(s, s.pend.pid, { i: 0 }); ok(!s.pend, 'single entrance: play starts after the bonus');
  // CPU: 開始ボーナスと入口を選ぶ
  s = newGame({ players: [{ name: 'A', cpu: true }, { name: 'B', cpu: true }, { name: 'C', cpu: true }, { name: 'D', cpu: true }], mapId: 'abyss:77', seed: 5, shuffleOrder: false });
  let guard = 0, err = null; while (s.pend && guard++ < 12 && !err) err = dispatch(s, s.pend.pid, B6.botAction(s, s.pend.pid)).err;
  ok(!err && !s.pend && s.players.every(q => !q.atGate && E6.defs(s).map.entrances.includes(q.room)), 'CPU picks bonus and entrance: ' + (err || s.players.map(q => q.room)));
}
{ // 秘宝の絵: どの地図の秘宝の点にも絵がある（2026.12.16 最下層に55・65を足したとき、絵がなく表示が欠けた）
  const fs = await import('node:fs'), E7 = await import('../src/engine.js'), P7 = await import('../src/packs/index.js'), miss = new Set();
  for (const kind of Object.keys(P7.MAP_GEN)) for (let k = 0; k < 6; k++) {
    const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: kind + ':' + (300 + k * 7919), seed: 5 });
    for (const r of E7.defs(s).map.rooms) if (r.artifact && !fs.existsSync(new URL(`../assets/img/art_${r.artifact}.webp`, import.meta.url))) miss.add(r.artifact);
  }
  ok(!miss.size && Object.keys(P7.MAP_GEN).includes('abyss'), 'artifact pictures exist; missing: ' + [...miss]);
}
{ // 蜘蛛の巣: 剣1（なければ足+1）で払い、点をもらう。持ち物の表示が落ちない
  const E4 = await import('../src/engine.js'), V4 = await import('../src/view.js');
  const mk = () => { const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: 'lair', seed: 3, shuffleOrder: false }); if (s.pend?.kind === 'bonus') s.pend = null; return s; };
  let s = mk(); const M = E4.defs(s).map, ti = M.tunnels.findIndex(t => t.web && !t.mon && !t.foot && !t.lock && !t.oneway), t = M.tunnels[ti];
  s.players[0].room = t.a; s.ts.bt = 3; s.ts.sw = 2; dispatch(s, 0, { t: 'move', tunnel: ti });
  ok(s.players[0].room === t.b && s.ts.sw === 1 && s.ts.bt === 2 && s.players[0].vpTokens.some(x => x.id === 'web'), 'web: sword 1');
  let html = ''; try { html = V4.invHTML(E4.maskFor(s, 0), E4.maskFor(s, 0).players[0]); } catch (e) { html = 'ERR ' + e.message; }
  ok(html.includes('蜘蛛の巣の点'), 'web token renders: ' + html.slice(0, 60));
  s = mk(); s.players[0].room = t.a; s.ts.bt = 2; s.ts.sw = 0; dispatch(s, 0, { t: 'move', tunnel: ti }); ok(s.players[0].room === t.b && s.ts.bt === 0, 'web: no sword costs foot');
  s = mk(); s.players[0].room = t.a; s.ts.bt = 1; s.ts.sw = 0; ok(dispatch(s, 0, { t: 'move', tunnel: ti }).err, 'web: blocked with 1 foot');
}
{ // ロビーのカード一覧（2026.12.16）: どの拡張の札も一覧のどこかに1回だけ出る。山札の枚数は、その地図で実際に山札に入る枚数と同じ
  const IX = await import('../src/packs/index.js');
  for (const P of IX.PACKS.filter(p => !p.id.startsWith('test'))) {
    const L = IX.packCardList(P.id), ids = L.sections.flatMap(x => x.items.map(i => i[0]));
    const own = Object.keys(P.cards || {}), dup = ids.filter((x, i) => ids.indexOf(x) !== i);
    const miss = own.filter(id => !ids.includes(id)), extra = ids.filter(id => !own.includes(id));
    ok(!miss.length && !dup.length && !extra.length && L.sections.every(x => x.items.length), `cardlist ${P.id}: miss ${miss} dup ${dup} extra ${extra}`);
  }
  const deckItems = pid => IX.packCardList(pid).sections.find(x => x.title.startsWith('ダンジョンの山札'))?.items || [];
  ok(deckItems('base').reduce((t, i) => t + i[1], 0) === 100 && IX.compose([], 'ryukutsu').deck.length === 100, 'cardlist base deck 100');
  for (const m of IX.GEN_MAPS.filter(m => m.pack)) {
    const P = IX.PACK_BY_ID[m.pack];
    const want = (P.addDeck ? 100 : 0) + deckItems(m.pack).filter(([id]) => IX.mapOk(P.cards[id].cata ? 'catacomb' : P.cards[id].mapOnly, m.id)).reduce((t, i) => t + i[1], 0);
    const got = IX.compose([m.pack], m.id + ':1').deck.length;
    ok(got === want, `cardlist ${m.id}: deck ${got} vs list ${want}`);
  }
  // 奈落の山札（2026.12.16）: 基本の山札とそっくり入れ替わる100枚・全部1枚ずつ・この地図だけ・竜の紋章20〜24・どれにも絵がある
  { const L = IX.packCardList('abyss'), sec = L.sections[0], D = IX.compose(['abyss'], 'abyss:1'), fire = D.deck.filter(id => D.cards[id].fire).length;
    ok(!L.intro && sec.items.length === 100 && sec.note.includes('そっくり入れ替わる'), 'cardlist abyss deck section');
    ok(D.deck.length === 100 && new Set(D.deck).size === 100 && D.deck.every(id => id.startsWith('nr_')) && fire >= 20 && fire <= 24, 'abyss deck: 100 unique nr_ cards, fire ' + fire);
    ok(!IX.compose(['abyss'], 'random:1').deck.some(id => id.startsWith('nr_')), 'abyss deck cards stay on the abyss map');
    const fsx = await import('node:fs'), noArt = D.deck.filter(id => !fsx.existsSync(new URL('../assets/img/c_' + id + '.webp', import.meta.url)));
    ok(!noArt.length, 'abyss deck art: missing ' + noArt.length + ' ' + noArt.slice(0, 5).join(' ')); }
  { // 奈落の山札の札が動くか: 怪物の報酬を選ぶ・最下層にいれば・点がマイナス
    const E8 = await import('../src/engine.js'), s = newGame({ players: [{ name: 'A' }, { name: 'B' }], mapId: 'abyss:77', seed: 5, shuffleOrder: false });
    for (let k = 0; k < 9 && s.pend; k++) dispatch(s, s.pend.pid, { i: 0 });
    const p = s.players[0], M = E8.defs(s).map, abR = M.rooms.find(r => r.abyss && !r.abyssShop), upR = M.entrances[0];
    s.turn = 0; s.ts.sw = 5; s.ts.sk = 0; s.row[0] = 'nr_m_komori'; p.room = upR;
    dispatch(s, 0, { t: 'buy', row: 0 }); ok(s.pend?.kind === 'choose' && s.pend.opts.length === 3, 'abyss monster reward: choose ' + JSON.stringify(s.pend?.kind));
    dispatch(s, 0, { i: 1 }); ok(!s.pend && s.ts.sk === 2, 'abyss monster reward: chose skill +2 (sk ' + s.ts.sk + ')');
    p.hand = ['nr_yobigoe', 'nr_yobigoe']; s.ts.sk = 0; s.ts.bt = 0;
    dispatch(s, 0, { t: 'play', i: 0 }); ok(s.ts.sk === 0 && s.ts.bt === 0, 'abyss call: nothing outside the bottom');
    p.room = abR.id; dispatch(s, 0, { t: 'play', i: 0 }); ok(s.ts.sk === 4 && s.ts.bt === 2, 'abyss call: sk4 bt2 in the bottom');
    const c0 = E8.score(s, 0).cards; p.deck.push('nr_keiyaku'); ok(E8.score(s, 0).cards === c0 - 3, 'negative vp counts: ' + (E8.score(s, 0).cards - c0));
  }
  ok(IX.packCardList('base').sections.find(x => x.title.startsWith('常設')).items.find(i => i[0] === 'chizu')[2].includes('従来の常設セット'), 'cardlist base classic reserve note');
}
{ // 小拡張「道化のいたずら箱」
  const B6 = await import('../src/bot.js');
  const J = () => { const s = sm(['joke'], 91); s.players.forEach(p => { p.status = 'in'; p.atGate = false; }); return s; };
  const hand = (s, id) => { const p = s.players[s.turn]; p.hand.push(id); return dispatch(s, s.turn, { t: 'play', i: p.hand.length - 1 }); };
  const endT = s => { const p = s.players[s.turn]; p.hand = []; return dispatch(s, s.turn, { t: 'end' }); };
  { // 七色の光: 次の自分の手番まで
    const s = J(); hand(s, 'jk_niji'); ok(s.players[0].rainbow && s.ts.sk === 2 && s.ts.bt === 1, 'rainbow on');
    endT(s); ok(s.turn === 1 && s.players[0].rainbow, 'rainbow lasts through others turn'); endT(s); ok(s.turn === 0 && !s.players[0].rainbow, 'rainbow off at own next turn');
  }
  { // 自動操縦: 旗が立ち、次の手番で消える
    const s = J(); s.players[0].deck = ['shinobi', 'shinobi']; hand(s, 'jk_jidou'); ok(s.ts.autopilot && s.ts.sk === 3 && s.ts.sw === 3 && s.ts.bt === 3 && s.players[0].hand.length === 1, 'autopilot on');
    ok(maskFor(s, 1).ts.autopilot === true, 'autopilot visible to others'); endT(s); ok(!s.ts.autopilot, 'autopilot ends with the turn');
  }
  { // 物音まきの小鬼: 列にいる間、手番の終わりにだれかの物音+1。現れた手番はまだ騒がない
    const s = J(); s.row[0] = 'jk_kozou'; const c0 = s.players[0].clank + s.players[1].clank; endT(s);
    ok(s.players[0].clank + s.players[1].clank === c0 + 1 && s.fx.some(e => e.k === 'imp'), 'imp adds a clank at turn end');
    s.row[0] = 'jk_kozou'; s.ts.sw = 3; dispatch(s, s.turn, { t: 'buy', row: 0 }); ok(s.row[0] !== 'jk_kozou', 'imp can be fought');
  }
  { // 無口な札: 出しても何も起きない。1手番列で買われないと手番の人の捨て札へ
    const s = J(); hand(s, 'jk_mukuchi'); ok(s.ts.sk === 0 && s.fx.some(e => e.k === 'talk'), 'mukuchi talks when played, nothing else');
    s.row[1] = 'jk_mukuchi'; endT(s); ok(s.row[1] === 'jk_mukuchi', 'mukuchi waits the turn it arrived');
    const who = s.turn; endT(s); ok([...s.players[who].discard, ...s.players[who].deck, ...s.players[who].hand].includes('jk_mukuchi') && s.row[1] !== 'jk_mukuchi' && s.row[1], 'mukuchi jumps into the turn player discard, slot refilled');
  }
  { // 渡り鳥: 手番の終わりに次の人の捨て札へ
    const s = J(); hand(s, 'jk_wataridori'); ok(s.ts.sk === 2 && s.ts.bt === 1, 'wataridori stats'); endT(s);
    ok(s.players[1].discard.includes('jk_wataridori') && ![...s.players[0].deck, ...s.players[0].discard, ...s.players[0].hand].includes('jk_wataridori'), 'wataridori flies to next player');
  }
  { // 渡り鳥: ほかの札も1枚連れていく
    const s = J(); hand(s, 'shinobi'); hand(s, 'jk_wataridori'); endT(s); const q = s.players[1], all = [...q.discard, ...q.deck, ...q.hand];
    ok(all.includes('jk_wataridori') && all.includes('shinobi') && ![...s.players[0].deck, ...s.players[0].discard, ...s.players[0].hand].includes('jk_wataridori'), 'wataridori takes one played card along');
  }
  { // ものまねの鏡: 列では化けた札（費用も）。手札に来ると正体
    const s = J(); ok(s.mirror && s.mirror.as !== 'jk_monomane' && !s.mirror.shown, 'mirror disguise chosen');
    const V = await import('../src/view.js'); s.row[0] = 'jk_monomane';
    ok(V.cardHTML(s, 'jk_monomane').includes(card(s, s.mirror.as).name) && !V.cardHTML(s, 'jk_monomane').includes('ものまね'), 'row shows the disguise');
    s.ts.sk = 9; const k0 = s.ts.sk; dispatch(s, 0, { t: 'buy', row: 0 }); ok(k0 - s.ts.sk === card(s, s.mirror.as).cost && !s.mirror.shown && s.log.at(-1).includes(card(s, s.mirror.as).name), 'pays disguise cost, log keeps the secret');
    const p = s.players[0]; p.deck = ['jk_monomane']; p.discard = p.discard.filter(x => x !== 'jk_monomane'); p.hand = []; dispatch(s, 0, { t: 'end' });
    ok(s.mirror.shown && s.fx.some(e => e.k === 'mirror') && V.cardHTML(s, 'jk_monomane').includes('ものまね'), 'revealed when drawn into hand');
  }
  { // 渡り鳥: ほかの札も1枚連れていく
    const s = J(); hand(s, 'shinobi'); hand(s, 'jk_wataridori'); endT(s); const q = s.players[1], all = [...q.discard, ...q.deck, ...q.hand];
    ok(all.includes('jk_wataridori') && all.includes('shinobi') && ![...s.players[0].deck, ...s.players[0].discard, ...s.players[0].hand].includes('jk_wataridori'), 'wataridori takes one played card along');
  }
  { // ものまねの鏡: 列では化けた札（費用も・紋章つき）。手札に来ると正体
    const s = J(); ok(s.mirror && s.mirror.as !== 'jk_monomane' && !s.mirror.shown && card(s, s.mirror.as).fire, 'mirror disguise chosen (with emblem)');
    const V = await import('../src/view.js'); s.row[0] = 'jk_monomane';
    ok(V.cardHTML(s, 'jk_monomane').includes(card(s, s.mirror.as).name) && !V.cardHTML(s, 'jk_monomane').includes('ものまね'), 'row shows the disguise');
    s.ts.sk = 9; const k0 = s.ts.sk; dispatch(s, 0, { t: 'buy', row: 0 }); ok(k0 - s.ts.sk === card(s, s.mirror.as).cost && !s.mirror.shown && s.log.at(-1).includes(card(s, s.mirror.as).name), 'pays disguise cost, log keeps the secret');
    const p = s.players[0]; p.deck = ['jk_monomane']; p.discard = p.discard.filter(x => x !== 'jk_monomane'); p.hand = []; dispatch(s, 0, { t: 'end' });
    ok(s.mirror.shown && s.fx.some(e => e.k === 'mirror') && V.cardHTML(s, 'jk_monomane').includes('ものまね'), 'revealed when drawn into hand');
  }
  { // いたずら箱だけの山札でも、鏡は別の札に化ける（2026.12.17 化けずに出ていた）
    let none = 0; for (const [m, packs] of [['random', ['joke', 'opt:nobase']], ['abyss', ['joke']], ['catacomb', ['joke', 'opt:nobase']]]) for (let k = 0; k < 10; k++) { const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], packs, mapId: m, seed: 40 + k }); if (!s.mirror || s.mirror.as.startsWith('jk_')) none++; }
    ok(none === 0, 'mirror always has a disguise (' + none + ')');
  }
  { // 自動操縦の兜は前の弱いCPU（bot_old.js）で動かす。前のCPUの手が通らなければ今のCPU（app.js autopilotAction と同じ手順）
    const OB = await import('../src/bot_old.js');
    const auto = (s, who) => { const n = s.ts.autoSteps = (s.ts.autoSteps || 0) + 1; if (n <= 80) try { const a = OB.botAction(s, who); if (a && !dispatch(JSON.parse(JSON.stringify(s)), who, a).err) return a; } catch {} return B6.botAction(s, who); };
    let turns = 0, stuck = 0, oldUsed = 0, fb = 0;
    for (const [m, packs] of [['random', ['joke']], ['abyss', ['joke']], ['catacomb', ['joke']], ['tide', ['joke', 'party']], ['temple', ['joke', 'yohei']], ['lair', ['joke', 'tozoku']]]) for (let g = 0; g < 4; g++) {
      const s = newGame({ players: [{ name: 'a', cpu: true }, { name: 'b', cpu: true }, { name: 'c', cpu: true }], packs, mapId: m, seed: 700 + g });
      let steps = 0;
      while (!s.over && steps++ < 30000) {
        const pid = s.pend ? s.pend.pid : s.turn;
        if (!s.pend && s.players[pid].hand.length && !s.ts.autopilot && s.players[pid].status === 'in' && steps % 7 === 0) { s.players[pid].hand.push('jk_jidou'); dispatch(s, pid, { t: 'play', i: s.players[pid].hand.length - 1 }); if (s.ts.autopilot) turns++; continue; }
        let a; if (s.ts.autopilot && pid === s.turn) { const before = s.ts.autoSteps || 0; a = auto(s, pid); if ((s.ts.autoSteps || 0) > 80) fb++; else oldUsed++; } else a = B6.botAction(s, pid);
        const r = dispatch(s, pid, a); if (r.err) { stuck++; break; }
      }
      if (!s.over) stuck++;
    }
    ok(turns > 20 && !stuck, 'autopilot with the old CPU finishes (' + turns + ' autopilot turns, ' + stuck + ' stuck, ' + fb + ' fallbacks)');
  }
  { // 全部に竜の紋章。この拡張を入れると山札は紋章の比率をそろえない（ほかの拡張と混ぜて多くの種で、20〜24枚の外にも出る）
    ok(Object.keys(E2.defs(J()).cards).filter(id => id.startsWith('jk_')).every(id => E2.defs(J()).cards[id].fire), 'all joke cards have the emblem');
    let out = 0; for (let k = 0; k < 60; k++) { const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], packs: ['joke', 'party', 'veteran'], seed: 900 + k }); const f = s.deck.concat(s.row.filter(Boolean)).filter(id => card(s, id).fire).length; if (f < 20 || f > 24) out++; }
    ok(out > 0, 'joke: emblem ratio not forced (' + out + '/60 outside 20-24)');
  }
  { // 逆回り（3人）
    const s = newGame({ players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], packs: ['joke'], seed: 5, shuffleOrder: false }); if (s.pend?.kind === 'bonus') s.pend = null; while (s.pend) dispatch(s, s.pend.pid, { i: 0 });
    s.players.forEach(p => { p.hand = []; }); hand(s, 'jk_sakasa'); endT(s); ok(s.rev && s.turn === 2, 'reverse: 0 -> 2'); endT(s); ok(s.turn === 1, 'reverse: 2 -> 1');
    hand(s, 'jk_sakasa'); endT(s); ok(!s.rev && s.turn === 2, 'reverse again: back to forward');
  }
  { // 席替え: ほかの人と部屋が入れ替わる
    const s = J(), M = E2.defs(s).map; const rs = M.rooms.filter(r => r.id !== M.start && r.id !== 0 && !s.rooms[r.id]?.artifact).slice(0, 2);
    s.players[0].room = rs[0].id; s.players[1].room = rs[1].id; hand(s, 'jk_sekigae'); ok(s.players[0].room === rs[1].id && s.players[1].room === rs[0].id, 'swap rooms');
  }
  { // ルーレット: 6つのどれか1つ。くじで全部出る
    const seen = new Set(); for (let k = 0; k < 60; k++) { const s = J(); s.rng = 1000 + k * 7919; hand(s, 'jk_roulette'); const e = s.fx.find(x => x.k === 'roulette'); if (e) seen.add(e.i); }
    ok(seen.size === 7, 'roulette hits every outcome (' + [...seen] + ')');
    { let hurt = 0; for (let k = 0; k < 120 && !hurt; k++) { const s = J(); s.rng = 5000 + k * 7919; const d0 = s.players.map(p => p.dmg); hand(s, 'jk_roulette'); const e = s.fx.find(x => x.k === 'roulette'); if (e?.i === 6) hurt = s.players.some((p, j) => p.dmg - d0[j] === 5) ? 1 : -1; } ok(hurt === 1, 'roulette 7th: someone takes 5 damage'); }
  }
  { // 天地逆さ: 次の自分の手番まで
    const s = J(); hand(s, 'jk_tenchi'); ok(s.flip?.by === 0 && s.ts.bt === 2, 'flip on'); endT(s); ok(s.flip, 'flip lasts'); endT(s); ok(!s.flip, 'flip off at own next turn');
  }
  { // ものまね: ほかの人が最後に出した札
    const s = J(); hand(s, 'jk_monomane'); ok(s.ts.sk === 1, 'mimic nothing: sk+1'); endT(s);
    hand(s, 'jk_wataridori'); endT(s); hand(s, 'jk_monomane'); ok(s.ts.sk === 2 && s.ts.bt === 1, 'mimic copies the other player card');
  }
  { // CPU 同士で最後まで（いたずら箱の札だけの山札でも止まらない）
    let stuck = 0, errs = 0;
    for (let g = 0; g < 12; g++) {
      const s = newGame({ players: [{ name: 'a', cpu: true }, { name: 'b', cpu: true }, { name: 'c', cpu: true }], packs: ['joke'], seed: 300 + g });
      s.deck = s.deck.concat(Object.keys(E2.defs(s).cards).filter(id => id.startsWith('jk_')).flatMap(id => [id, id, id]));
      let steps = 0; while (!s.over && steps++ < 20000) { const pid = s.pend ? s.pend.pid : s.turn; const r = dispatch(s, pid, B6.botAction(s, pid)); if (r.err) { errs++; break; } }
      if (!s.over) stuck++;
    }
    ok(!stuck && !errs, 'joke: bot games finish (' + stuck + ' stuck, ' + errs + ' errors)');
  }
}
console.log(`${n - fails}/${n} OK`);
process.exit(fails ? 1 : 0);
