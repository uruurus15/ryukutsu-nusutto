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
console.log(`${n - fails}/${n} OK`);
process.exit(fails ? 1 : 0);
