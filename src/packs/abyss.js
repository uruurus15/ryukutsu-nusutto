// 拡張「奈落の最下層」: 地図「奈落の大竜窟」（ランダム）を選ぶと必ず入る。ダンジョンの山札は基本の山札のまま（addDeck）。
// 地図の仕掛け（mapgen_ex.js の generateAbyss）:
//   最下層   : 深層のさらに下の4段（abyss）。霧に包まれていて、近づくまで見えない（地下墓地の霧）。倒れると深層と同じく得点なし
//   秘宝     : 30点より低い秘宝はない。深層に 30・35・40、最下層に 50・60・75
//   市場     : 上層の市場はなく、深層のランダムな部屋に1つ。その部屋か、通路1本で行ける隣の部屋から使える（rules.marketReach）
//              市場では「札の処分」（金貨4で山札・手札・捨て札から1枚除外）もできる
//   奈落の商人: 最下層のいちばん奥の部屋。強い品（shop: 'abyss'）を売る。その部屋にいるときだけ
//   剣の祭壇・剣の門（拡張「剣と牙の坑道」の仕掛け）。最下層にも祭壇が1つ
// 最下層でだけ戦える怪物・手に入る札は常設（roomOnly: 'abyss'）で、数に限りがある（早い者勝ち）。
// この地図専用のもの（mapOnly: 'abyss'）は、ほかの地図には出ない。
const A = 'abyss';
export default {
  id: 'abyss',
  name: '拡張「奈落の最下層」',
  desc: '【テスト中】深層のさらに下に霧の最下層がある長い地図。秘宝は30点以上だけで、最下層には50〜75点。市場は深層に1つ（隣の部屋からも使え、札の処分もできる）。最下層の怪物・札・秘密と、いちばん奥の奈落の商人。剣の祭壇と剣の門もある。',
  addDeck: true,

  rules: { altarSw: 2, medalVp: 5, bladeGate: 3 },
  reserveAdd: [
    { card: 'nk_mukade', count: 4, mapOnly: A },
    { card: 'nk_kage', count: 2, mapOnly: A },
    { card: 'nk_nushi', count: 1, mapOnly: A },
    { card: 'nk_tomoshibi', count: 3, mapOnly: A },
    { card: 'nk_hiken', count: 2, mapOnly: A },
    { card: 'nk_ryuseki', count: 2, mapOnly: A },
  ],
  marketAdd: [
    { id: 'purge', name: '札の処分', count: 99, price: 4, service: 'purge', mapOnly: A, desc: '山札・手札・捨て札から1枚を除外する（何度でも）' },
    { id: 'nk_bag', name: '奈落の背負い袋', count: 2, price: 5, shop: A, /* 2026.12.16 金貨7 → 5（深層の市場の大きな袋は6で、高くて行きにくいだけだった） */ as: 'bag', mapOnly: A, desc: '秘宝をもう1つ持てる' },
    { id: 'nk_yaku', name: '竜血の秘薬', count: 3, price: 5, shop: A, onBuy: [{ heal: 3 }, { bagBack: 2 }], mapOnly: A, desc: '買ったとき体力3回復・竜の袋から自分の玉を2つ取り除く' },
    { id: 'nk_kaeri', name: '帰り道の巻物', count: 2, price: 6, shop: A, onBuy: [{ bt: 3 }, { ignoreTunnelMonsters: 1 }], mapOnly: A, desc: '買った手番、足+3・通路の牙を無視する' },
    { id: 'nk_kanmuri', name: '奈落の宝冠', count: 2, price: 10, shop: A, vp: 15, mapOnly: A, desc: '持っていると15点' },
  ],
  secrets: {
    small: [
      { id: 'medal', name: '剣聖の勲章', count: 0, vp: 5, bonusOnly: true },
      { id: 'nk_trophy', name: '影騎士の兜', count: 0, vp: 6, bonusOnly: true },
      { id: 'nk_kubikazari', name: '奈落の主の牙飾り', count: 0, vp: 15, bonusOnly: true },
    ],
    // 最下層の部屋に伏せて置く（5部屋）
    abyss: [
      { id: 'nk_kinkai', name: '奈落の金塊', count: 2, use: [{ gd: 7 }] },
      { id: 'nk_uroko', name: '古竜の鱗', count: 2, vp: 8 },
      { id: 'nk_reiyaku', name: '深淵の霊薬', count: 1, use: [{ heal: 3 }], keep: true },
      { id: 'nk_hane', name: '帰還の羽根', count: 1, use: [{ bt: 3 }], keep: true },
      { id: 'nk_negoto', name: '竜の寝床の宝', count: 1, vp: 12, rage: 1 },
    ],
  },

  cards: {
    // 最下層でだけ戦える怪物（常設・数に限りあり）
    nk_mukade: { name: '奈落の大百足', type: 'monster', sw: 4, reserve: true, limited: true, roomOnly: A, reward: [{ gd: 6 }, { heal: 2 }] }, // 2026.12.16 金貨4・回復1 → 金貨6・回復2（上層でも戦える剣4の怪物と同じ報酬だった）
    nk_kage: { name: '深淵の影騎士', type: 'monster', sw: 6, reserve: true, limited: true, roomOnly: A, reward: [{ gd: 5 }, { tok: 'nk_trophy' }] },
    nk_nushi: { name: '奈落の主', type: 'monster', sw: 9, reserve: true, limited: true, roomOnly: A, reward: [{ gd: 6 }, { tok: 'nk_kubikazari' }] },
    // 最下層でだけ手に入る札（常設・数に限りあり）
    nk_tomoshibi: { name: '深淵の灯火', type: 'card', cost: 5, reserve: true, roomOnly: A, play: [{ sk: 3 }, { draw: 1 }] },
    nk_hiken: { name: '奈落の秘剣', type: 'card', cost: 6, reserve: true, roomOnly: A, tags: ['weapon'], play: [{ sw: 4 }, { sk: 2 }, { cl: -1 }] },
    nk_ryuseki: { name: '竜晶石', type: 'card', cost: 8, reserve: true, roomOnly: A, tags: ['gem'], vp: 8, play: [{ sk: 2 }, { bt: 1 }] },
  },
};
