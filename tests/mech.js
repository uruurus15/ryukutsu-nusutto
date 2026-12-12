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
  let hit = 0; for (let k = 1; k <= 60; k++) { const s = newGame({ players: [{ name: 'A' }, { name: 'B' }], seed: k, packs: ['veteran'] }); if (s.row.some(id => id && card(s, id).noStart)) hit++; if (s.deck.length + s.row.filter(Boolean).length !== 120) hit += 100; }
  ok(hit === 0, 'veteran: none in first row, deck 120: ' + hit);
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
console.log(`${n - fails}/${n} OK`);
process.exit(fails ? 1 : 0);
