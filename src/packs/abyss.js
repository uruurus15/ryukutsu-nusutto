// 拡張「奈落の最下層」: 地図「奈落の大竜窟」（ランダム）を選ぶと必ず入る。ダンジョンの山札は基本の山札のまま（addDeck）。
// 地図の仕掛け（mapgen_ex.js の generateAbyss）:
//   最下層   : 深層のさらに下の4段（abyss）。霧に包まれていて、近づくまで見えない（地下墓地の霧）。倒れると深層と同じく得点なし
//   秘宝     : 30点より低い秘宝はない。深層に 30・35・40、最下層に 50・55・65・75（2026.12.16 から4つ）
//   市場     : 上層の市場はなく、深層のランダムな部屋に1つ。その部屋か、通路1本で行ける隣の部屋から使える（rules.marketReach）
//              市場では「札の処分」（金貨4で山札・手札・捨て札から1枚除外）もできる
//   奈落の商人: 最下層のいちばん奥の部屋。強い品（shop: 'abyss'）を売る。その部屋にいるときだけ
//   剣の祭壇・剣の門（拡張「剣と牙の坑道」の仕掛け）。最下層にも祭壇が1つ
// 最下層でだけ戦える怪物・手に入る札は常設（roomOnly: 'abyss'）で、数に限りがある（早い者勝ち）。
// この地図専用のもの（mapOnly: 'abyss'）は、ほかの地図には出ない。
// 入口（2026.12.16）: 地図の入口は2つか3つ。開始ボーナスのあと、スタートプレイヤーから順に、どの入口から潜るかを選ぶ（同じ入口でもよい）。
//   地上へ出られるのは入口の1つ「出口」だけ（出口の下に関所）。3・4番手の開始ボーナスに「解錠針」を足す（この地図だけ。地図の rules.startBonus）
// 最下層（2026.12.16）: 秘宝は4つ（50・55・65・75）。最下層は網の目で、秘宝どうしの近道を錠・剣の門・一方通行でふさぐ（鍵・剣なしでは2つ目が遠い）
// 最初のデッキ: 忍び足1枚が「命綱」になる（この地図だけ。2026.12.16 ユーザーの希望「基本デッキを少し強く」。
//   CPU 同士3人で: 脱出 43→57%・深層で0点 22→15%・最下層に入った人 73→86%・1試合が約1.5ラウンド短くなる）
const A = 'abyss';
export default {
  id: 'abyss',
  name: '拡張「奈落の最下層」',
  desc: '【テスト中】深層のさらに下に霧の最下層がある長い地図。入口は2つか3つで、どこから潜るかを順に選ぶ。地上へ出られるのはそのうち1つの出口だけで、出口の下には関所（下りの一方通行・錠の近道・険しい登り道）がある。秘宝は30点以上だけで、最下層には50〜75点の秘宝が4つ（最下層は網の目で、秘宝どうしの近道は錠・剣の門・一方通行でふさがれている）。最初のデッキの忍び足1枚が命綱になる。市場は深層に1つ（隣の部屋からも使え、札の処分もできる）。最下層の怪物・札・秘密と、いちばん奥の奈落の商人。剣の祭壇と剣の門もある。',
  addDeck: true,
  starterSwap: [['shinobi', 'nk_inochizuna', 1, A]],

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
    { id: 'nk_bag', name: '奈落の背負い袋', count: 2, price: 12, shop: A, /* 2026.12.16 金貨7 → 5 → 12（ユーザーの希望。2つ目の秘宝を持つのは高くつく） */ as: 'bag', mapOnly: A, desc: '秘宝をもう1つ持てる' },
    { id: 'nk_yaku', name: '竜血の秘薬', count: 3, price: 5, shop: A, onBuy: [{ heal: 3 }, { bagBack: 2 }], mapOnly: A, desc: '買ったとき体力3回復・竜の袋から自分の玉を2つ取り除く' },
    // 2026.12.16 帰り道の巻物（金貨6・買った手番に足+3と通路の牙を無視）は廃止。代わりに、ずっと効く持ち物を2つ（人数分・1人1つまで。両方買うのはよい）
    { id: 'nk_kyakko', name: '深淵の脚甲', perPlayer: true, onePer: true, price: 8, shop: A, perTurn: [{ bt: 1 }], mapOnly: A, desc: '次の手番から、手番ごとに足+1（買った手番には効かない）。1人1つまで' },
    { id: 'nk_kote', name: '竜骨の籠手', perPlayer: true, onePer: true, price: 8, shop: A, perTurn: [{ sw: 2 }], mapOnly: A, desc: '次の手番から、手番ごとに剣+2（買った手番には効かない）。1人1つまで' },
    { id: 'nk_kanmuri', name: '奈落の宝冠', count: 2, price: 10, shop: A, vp: 15, mapOnly: A, desc: '持っていると15点' },
  ],
  secrets: {
    small: [
      { id: 'medal', name: '剣聖の勲章', count: 0, vp: 5, bonusOnly: true },
      { id: 'nk_trophy', name: '影騎士の兜', count: 0, vp: 6, bonusOnly: true },
      { id: 'nk_kubikazari', name: '奈落の主の牙飾り', count: 0, vp: 15, bonusOnly: true },
      // 開始ボーナスだけ（3・4番手）: 錠の通路を1本開けられる（開いた錠は以後だれでも通れる）
      { id: 'pick1', name: '解錠針', count: 0, use: [{ pick: 1 }], bonusOnly: true, img: 't_pick' },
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
    // 最初のデッキ（この地図だけ、忍び足1枚と入れ替え）。行きは技、秘宝を取った後は登るための足になる
    nk_inochizuna: { name: '命綱', type: 'card', cost: 0, starter: true, play: [{ bt: 1 }, { if: 'artifact', then: [{ bt: 1 }], else: [{ sk: 1 }] }] },
    // 最下層でだけ戦える怪物（常設・数に限りあり）
    nk_mukade: { name: '奈落の大百足', type: 'monster', sw: 4, reserve: true, limited: true, roomOnly: A, reward: [{ gd: 6 }, { heal: 2 }] }, // 2026.12.16 金貨4・回復1 → 金貨6・回復2（上層でも戦える剣4の怪物と同じ報酬だった）
    nk_kage: { name: '深淵の影騎士', type: 'monster', sw: 6, reserve: true, limited: true, roomOnly: A, reward: [{ gd: 5 }, { tok: 'nk_trophy' }] },
    nk_nushi: { name: '奈落の主', type: 'monster', sw: 9, reserve: true, limited: true, roomOnly: A, reward: [{ gd: 6 }, { tok: 'nk_kubikazari' }] },
    // 最下層でだけ手に入る札（常設・数に限りあり）
    nk_tomoshibi: { name: '深淵の灯火', type: 'card', cost: 5, reserve: true, roomOnly: A, vp: 2, play: [{ sk: 3 }, { draw: 1 }] }, // 2026.12.16 2点を付けた
    nk_hiken: { name: '奈落の秘剣', type: 'card', cost: 6, reserve: true, roomOnly: A, tags: ['weapon'], vp: 3, play: [{ sw: 4 }, { sk: 2 }, { cl: -1 }] }, // 2026.12.16 3点を付けた
    nk_ryuseki: { name: '竜晶石', type: 'card', cost: 8, reserve: true, roomOnly: A, tags: ['gem'], vp: 8, play: [{ sk: 2 }, { bt: 1 }] },
  },
};
