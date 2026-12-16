// 拡張「奈落の最下層」: 地図「奈落の大竜窟」（ランダム）を選ぶと必ず入る。ダンジョンの山札は奈落専用の100枚（全部1枚ずつ・基本より一回り強い）に
// そっくり入れ替わる（2026.12.16。それまでは基本の山札のまま）。奈落の札はこの地図だけ（mapOnly）で、ほかの地図には混ざらない。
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
  desc: '【テスト中】深層のさらに下に霧の最下層がある長い地図。入口は2つか3つで、どこから潜るかを順に選ぶ。地上へ出られるのはそのうち1つの出口だけで、出口の下には関所（下りの一方通行・錠の近道・険しい登り道）がある。秘宝は30点以上だけで、最下層には50〜75点の秘宝が4つ（最下層は網の目で、秘宝どうしの近道は錠・剣の門・一方通行でふさがれている）。ダンジョンの山札は奈落専用の100枚（全部1枚ずつ・基本より一回り強い）。最初のデッキの忍び足1枚が命綱に、抜き足1枚が短刀（剣1）になる。市場は深層に1つ（隣の部屋からも使え、札の処分もできる）。最下層の怪物・札・秘密と、いちばん奥の奈落の商人。剣の祭壇と剣の門もある。',
  // 2026.12.16v 抜き足1枚 → 短刀（ユーザーの指定。剣と牙の坑道の短刀と同じ働き。id は別にして、両方入れても重ならない）
  starterSwap: [['shinobi', 'nk_inochizuna', 1, A], ['nukiashi', 'nk_tanto', 1, A]],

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
      // 影騎士の兜・奈落の主の牙飾りは 2026.12.16w から出ない（金貨に置き換え）。前の版の保存データのために定義だけ残す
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
    // ==== 奈落の山札（100枚・全部1枚ずつ。この地図だけ。2026.12.16 基本の山札と入れ替え。基本より一回り強い） ====
    // ---- 金貨1でも常設なみに働く ----
    nr_hikarigoke: { name: '拾った光苔', type: 'card', cost: 1, count: 1, mapOnly: A, play: [{ sk: 2 }, { bt: 1 }, { cl: 2 }] },
    nr_sabiken: { name: '錆びた奈落の剣', type: 'card', cost: 1, count: 1, mapOnly: A, tags: ['weapon'], play: [{ sw: 2 }, { cl: 1 }] },
    nr_nawabashigo: { name: '切れかけの縄ばしご', type: 'card', cost: 1, count: 1, mapOnly: A, play: [{ bt: 2 }, { cl: 2 }, { dmg: 1 }] },
    nr_techo: { name: '先人の手帳', type: 'card', cost: 1, count: 1, mapOnly: A, play: [{ sk: 2 }] },
    nr_tatemochi: { name: '盾持ちの少年', type: 'card', cost: 1, count: 1, mapOnly: A, tags: ['companion'], play: [{ sw: 2 }] },
    nr_akarimushi: { name: '灯り虫の小瓶', type: 'card', cost: 1, count: 1, mapOnly: A, play: [{ sk: 1 }, { bt: 1 }, { cl: -1 }] },
    // ---- 点がマイナスだが強い ----
    nr_keiyaku: { name: '血塗られた契約書', type: 'card', cost: 3, count: 1, mapOnly: A, vp: -3, play: [{ sk: 4 }, { bt: 2 }, { draw: 1 }] },
    nr_ookama: { name: '竜骨の大鎌', type: 'card', cost: 4, count: 1, mapOnly: A, vp: -2, fire: true, tags: ['weapon'], play: [{ sw: 6 }, { cl: 1 }] },
    nr_kinjizu: { name: '禁じられた抜け道図', type: 'card', cost: 3, count: 1, mapOnly: A, vp: -2, play: [{ bt: 3 }] },
    nr_mojanohi: { name: '亡者の灯', type: 'card', cost: 2, count: 1, mapOnly: A, vp: -2, play: [{ sk: 3 }, { bt: 1 }] },
    nr_kuroitorihiki: { name: '黒い取引', type: 'card', cost: 2, count: 1, mapOnly: A, vp: -3, play: [{ gd: 5 }] },
    nr_tamashiinouta: { name: '魂を削る歌い手', type: 'card', cost: 4, count: 1, mapOnly: A, vp: -2, tags: ['companion'], play: [{ sk: 5 }, { draw: 1 }, { cl: 1 }, { if: 'companion', then: [{ sk: 2 }] }] },
    nr_naraku_chikai: { name: '奈落の誓い', type: 'card', cost: 5, count: 1, mapOnly: A, vp: -7, play: [{ sk: 3 }, { sw: 3 }, { bt: 3 }] },
    // ---- それだけでは何も起きないが、そろうと金貨3つ上の札くらい働く ----
    nr_murenoaizu: { name: '群れの合図', type: 'card', cost: 3, count: 1, mapOnly: A, tags: ['companion'], play: [{ if: 'companion', then: [{ sk: 5 }, { bt: 1 }] }] },
    nr_soken: { name: '双剣の型', type: 'card', cost: 3, count: 1, mapOnly: A, tags: ['weapon'], play: [{ if: 'weapon', then: [{ sw: 5 }, { cl: -1 }] }] },
    nr_kyomei: { name: '宝石の共鳴', type: 'card', cost: 3, count: 1, mapOnly: A, vp: 2, tags: ['gem'], play: [{ if: 'gem', then: [{ sk: 4 }, { draw: 1 }] }] },
    nr_michibiki: { name: '秘宝の導き', type: 'card', cost: 3, count: 1, mapOnly: A, play: [{ if: 'artifact', then: [{ bt: 3 }, { sk: 2 }] }] },
    nr_yobigoe: { name: '奈落の呼び声', type: 'card', cost: 2, count: 1, mapOnly: A, play: [{ if: 'abyss', then: [{ sk: 4 }, { bt: 2 }] }] },
    nr_fukaminome: { name: '深みの眼', type: 'card', cost: 3, count: 1, mapOnly: A, play: [{ if: 'deep', then: [{ sk: 4 }, { bt: 1 }] }] },
    nr_bukikurui: { name: '武器狂いの鍛冶師', type: 'card', cost: 4, count: 1, mapOnly: A, tags: ['companion'], play: [{ sw: 2 }, { per: { tag: 'weapon', ops: [{ sw: 3 }] } }] },
    nr_kansei: { name: '仲間の歓声', type: 'card', cost: 3, count: 1, mapOnly: A, play: [{ per: { tag: 'companion', ops: [{ sk: 3 }] } }] },
    // ---- 仲間 ----
    nr_annainin: { name: '奈落の案内人', type: 'card', cost: 3, count: 1, mapOnly: A, tags: ['companion'], acquire: [{ topDeck: 1 }], play: [{ bt: 1 }, { sk: 1 }, { cl: -1 }, { if: 'companion', then: [{ bt: 1 }] }] },
    nr_nawazukai: { name: '縄使いの斥候', type: 'card', cost: 4, count: 1, mapOnly: A, tags: ['companion'], play: [{ bt: 2 }, { sk: 1 }, { if: 'companion', then: [{ draw: 1 }] }] },
    nr_hakamori: { name: '元騎士の墓守', type: 'card', cost: 6, count: 1, mapOnly: A, fire: true, tags: ['companion', 'weapon'], play: [{ sw: 4 }, { sk: 2 }] },
    nr_ginyushijin: { name: '囚われの吟遊詩人', type: 'card', cost: 5, count: 1, mapOnly: A, tags: ['companion'], play: [{ sk: 4 }, { cl: -1 }, { if: 'companion', then: [{ sk: 2 }] }] },
    nr_yakusou: { name: '薬草摘みの娘', type: 'card', cost: 4, count: 1, mapOnly: A, tags: ['companion'], play: [{ heal: 1 }, { sk: 2 }, { draw: 1 }] },
    nr_roken: { name: '宝探しの老犬', type: 'card', cost: 3, count: 1, mapOnly: A, vp: 1, tags: ['companion'], play: [{ gd: 1 }, { bt: 1 }] },
    nr_kageyohei: { name: '影の傭兵', type: 'card', cost: 5, count: 1, mapOnly: A, fire: true, tags: ['companion', 'weapon'], play: [{ sw: 3 }, { cl: -1 }, { if: 'companion', then: [{ sw: 2 }, { bt: 1 }] }] },
    nr_kofu: { name: '地底の鉱夫', type: 'card', cost: 4, count: 1, mapOnly: A, tags: ['companion'], play: [{ sw: 1 }, { sk: 2 }, { gd: 1 }, { if: 'companion', then: [{ draw: 1 }] }] },
    nr_kataribe: { name: '洞窟の語り部', type: 'card', cost: 5, count: 1, mapOnly: A, tags: ['companion'], play: [{ sk: 3 }, { draw: 1 }, { if: 'companion', then: [{ sk: 1 }, { bt: 1 }] }] },
    nr_mekuradori: { name: '目のない導き鳥', type: 'card', cost: 3, count: 1, mapOnly: A, vp: 1, tags: ['companion'], play: [{ sk: 1 }, { bt: 1 }, { cl: -1 }] },
    // ---- 武器 ----
    nr_nageyari: { name: '投げ槍', type: 'card', cost: 3, count: 1, mapOnly: A, tags: ['weapon'], play: [{ sw: 2 }, { bt: 1 }, { cl: -1 }] },
    nr_kusarifundo: { name: '鎖分銅', type: 'card', cost: 3, count: 1, mapOnly: A, tags: ['weapon'], play: [{ sw: 2 }, { sk: 1 }, { if: 'weapon', then: [{ sw: 1 }] }] },
    nr_ryugatanto: { name: '竜牙の短剣', type: 'card', cost: 4, count: 1, mapOnly: A, tags: ['weapon'], play: [{ sw: 3 }, { sk: 1 }, { cl: -1 }] },
    nr_taimatsuken: { name: '燃える松明剣', type: 'card', cost: 5, count: 1, mapOnly: A, fire: true, tags: ['weapon'], play: [{ sw: 4 }, { bt: 1 }, { cl: 2 }] },
    nr_senpu: { name: '奈落の戦斧', type: 'card', cost: 6, count: 1, mapOnly: A, fire: true, tags: ['weapon'], play: [{ sw: 6 }, { cl: 2 }] },
    nr_kariyumi: { name: '狩人の弓', type: 'card', cost: 4, count: 1, mapOnly: A, tags: ['weapon'], play: [{ sw: 2 }, { draw: 1 }, { if: 'weapon', then: [{ sw: 1 }] }] },
    // ---- 宝石（得点） ----
    nr_murasaki: { name: '闇の紫水晶', type: 'card', cost: 3, count: 1, mapOnly: A, vp: 2, tags: ['gem'], play: [{ sk: 1 }, { cl: -1 }] },
    nr_aodama: { name: '地底の青玉', type: 'card', cost: 3, count: 1, mapOnly: A, vp: 2, tags: ['gem'], play: [{ bt: 1 }] },
    nr_chizakuro: { name: '血の柘榴石', type: 'card', cost: 4, count: 1, mapOnly: A, vp: 3, fire: true, tags: ['gem'], acquire: [{ cl: 3 }], play: [{ sw: 1 }, { sk: 1 }] },
    nr_shinju: { name: '奈落の真珠', type: 'card', cost: 5, count: 1, mapOnly: A, vp: 4, fire: true, tags: ['gem'], play: [{ sk: 2 }] },
    nr_hoshikuzu: { name: '星屑の欠片', type: 'card', cost: 5, count: 1, mapOnly: A, vp: 3, tags: ['gem'], play: [{ sk: 1 }, { if: 'gem', then: [{ sk: 2 }, { bt: 1 }] }] },
    nr_ryunonamida: { name: '竜の涙', type: 'card', cost: 6, count: 1, mapOnly: A, vp: 5, tags: ['gem'], play: [{ sk: 1 }, { bt: 1 }, { if: 'gem', then: [{ draw: 1 }] }] },
    nr_kongoseki: { name: '深淵の金剛石', type: 'card', cost: 7, count: 1, mapOnly: A, vp: 8, fire: true, deepOnly: true, tags: ['gem'], play: [{ sk: 2 }, { draw: 1 }] },
    nr_kuroniji: { name: '黒い虹石', type: 'card', cost: 6, count: 1, mapOnly: A, vp: 5, fire: true, tags: ['gem'], play: [{ sk: 2 }, { bt: 1 }] },
    nr_gekkoseki: { name: '冷たい月光石', type: 'card', cost: 4, count: 1, mapOnly: A, vp: 3, fire: true, tags: ['gem'], acquire: [{ cl: 4 }], play: [{ sk: 1 }, { bt: 1 }] },
    // ---- 普通の札 ----
    nr_monokage: { name: '物陰の一息', type: 'card', cost: 2, count: 1, mapOnly: A, play: [{ sk: 2 }, { cl: -2 }] },
    nr_nisutete: { name: '投げ捨てた荷', type: 'card', cost: 2, count: 1, mapOnly: A, play: [{ sk: 1 }, { bt: 1 }, { trash: 1 }] },
    nr_fucho: { name: '闇商人の符丁', type: 'card', cost: 2, count: 1, mapOnly: A, play: [{ discardDraw: 2 }, { gd: 1 }] },
    nr_oboegaki: { name: 'すすけた覚え書き', type: 'card', cost: 2, count: 1, mapOnly: A, play: [{ sk: 1 }, { draw: 1 }, { cl: 1 }] },
    nr_chizuhen: { name: '奈落の地図の切れ端', type: 'card', cost: 3, count: 1, mapOnly: A, acquire: [{ topDeck: 1 }], play: [{ sk: 2 }, { bt: 1 }] },
    nr_otokeshi: { name: '音消しの粉', type: 'card', cost: 3, count: 1, mapOnly: A, play: [{ sk: 1 }, { bt: 1 }, { cl: -3 }] },
    nr_anakehai: { name: '抜け穴の気配', type: 'card', cost: 3, count: 1, mapOnly: A, play: [{ sk: 1 }, { bt: 1 }, { draw: 1 }] },
    nr_yome: { name: '夜目の訓練', type: 'card', cost: 3, count: 1, mapOnly: A, play: [{ sk: 2 }, { draw: 1 }, { cl: 1 }] },
    nr_hiroikin: { name: '拾い集めた金貨', type: 'card', cost: 3, count: 1, mapOnly: A, play: [{ gd: 3 }, { cl: -1 }] },
    nr_kagefumi: { name: '影踏み', type: 'card', cost: 3, count: 1, mapOnly: A, play: [{ bt: 2 }, { sk: 1 }, { cl: 1 }] },
    nr_tsugeguchigarasu: { name: '告げ口の鴉', type: 'card', cost: 3, count: 1, mapOnly: A, play: [{ sk: 2 }, { bt: 1 }, { othersCl: 2 }] },
    nr_nanatsumichi: { name: '七つの抜け道', type: 'card', cost: 3, count: 1, mapOnly: A, play: [{ choose: [[{ sk: 3 }], [{ sw: 3 }], [{ bt: 2 }]] }] },
    nr_kirigaito: { name: '霧の外套', type: 'card', cost: 4, count: 1, mapOnly: A, play: [{ bt: 2 }, { sk: 1 }, { cl: -2 }] },
    nr_gokui: { name: '盗賊の極意', type: 'card', cost: 4, count: 1, mapOnly: A, play: [{ sk: 3 }, { bt: 1 }, { cl: -1 }] },
    nr_zatsunou: { name: '奈落の雑嚢', type: 'card', cost: 4, count: 1, mapOnly: A, play: [{ sk: 1 }, { choose: [[{ gd: 4 }], [{ heal: 2 }], [{ draw: 2 }]] }] },
    nr_harigane: { name: '錠前破りの針', type: 'card', cost: 4, count: 1, mapOnly: A, play: [{ sk: 2 }, { bt: 1 }, { pick: 1 }] },
    nr_sasayakigoe: { name: '深層の囁き声', type: 'card', cost: 4, count: 1, mapOnly: A, play: [{ sk: 2 }, { if: 'deep', then: [{ sk: 2 }, { bt: 1 }] }] },
    nr_kinnobourei: { name: '金の亡霊', type: 'card', cost: 4, count: 1, mapOnly: A, play: [{ bt: 1 }, { gd: 2 }, { goldBonus: 1 }] },
    nr_daisha: { name: '荷車の抜け道', type: 'card', cost: 4, count: 1, mapOnly: A, play: [{ bt: 2 }, { ignoreTunnelMonsters: 1 }, { cl: 1 }] },
    nr_rashinban: { name: '水晶の羅針盤', type: 'card', cost: 4, count: 1, mapOnly: A, play: [{ sk: 1 }, { bt: 2 }, { ignoreCrystal: 1 }] },
    nr_gusoku: { name: '早駆けの具足', type: 'card', cost: 5, count: 1, mapOnly: A, play: [{ bt: 3 }, { sk: 1 }] },
    nr_ikkakunoyume: { name: '一攫の夢', type: 'card', cost: 5, count: 1, mapOnly: A, fire: true, play: [{ gd: 4 }, { draw: 1 }] },
    nr_yamiwatari: { name: '闇渡りの術', type: 'card', cost: 5, count: 1, mapOnly: A, play: [{ tele: 1 }, { sk: 2 }, { cl: -2 }] },
    nr_mubo: { name: '無謀な突進', type: 'card', cost: 5, count: 1, mapOnly: A, fire: true, play: [{ sk: 3 }, { bt: 2 }, { cl: 3 }] },
    nr_nusuttonokan: { name: '盗っ人の勘', type: 'card', cost: 5, count: 1, mapOnly: A, play: [{ sk: 3 }, { draw: 1 }, { cl: -1 }] },
    nr_neiki: { name: '竜の寝息を聞く', type: 'card', cost: 6, count: 1, mapOnly: A, fire: true, play: [{ draw: 2 }, { sk: 2 }, { cl: -2 }] },
    nr_nukemichi: { name: '奈落への近道', type: 'card', cost: 6, count: 1, mapOnly: A, play: [{ bt: 3 }, { sk: 2 }] },
    nr_hozoko: { name: '竜の宝物庫の鍵', type: 'card', cost: 7, count: 1, mapOnly: A, fire: true, play: [{ takeRow: 1 }, { sk: 2 }] },
    // ---- 怪物（倒すと金貨だけでなく技・足も。選べるものもある） ----
    nr_m_komori: { name: '奈落のコウモリ', type: 'monster', sw: 1, count: 1, mapOnly: A, reward: [{ choose: [[{ gd: 2 }], [{ sk: 2 }], [{ bt: 1 }]] }] },
    nr_m_kurage: { name: '洞窟クラゲ', type: 'monster', sw: 1, count: 1, mapOnly: A, reward: [{ sk: 2 }, { cl: -1 }] },
    nr_m_mogura: { name: '盲目のモグラ', type: 'monster', sw: 1, count: 1, mapOnly: A, reward: [{ bt: 1 }, { gd: 1 }] },
    nr_m_honenezumi: { name: '骨ネズミの群れ', type: 'monster', sw: 2, count: 1, mapOnly: A, reward: [{ gd: 2 }, { sk: 1 }, { cl: -1 }] },
    nr_m_kagetokage: { name: '影トカゲ', type: 'monster', sw: 2, count: 1, mapOnly: A, reward: [{ bt: 2 }] },
    nr_m_dokugiri: { name: '毒霧の茸', type: 'monster', sw: 2, count: 1, mapOnly: A, arrive: [{ allCl: 2 }], reward: [{ sk: 2 }, { draw: 1 }] },
    nr_m_mayoibi: { name: '迷い火', type: 'monster', sw: 2, count: 1, mapOnly: A, fire: true, reward: [{ cl: -2 }, { gd: 1 }, { choose: [[{ sk: 2 }], [{ bt: 1 }]] }] },
    nr_m_gaikotsu: { name: 'さまよう骸骨', type: 'monster', sw: 2, count: 1, mapOnly: A, fire: true, reward: [{ gd: 2 }, { bt: 1 }] },
    nr_m_chiro: { name: '吠える地狼', type: 'monster', sw: 2, count: 1, mapOnly: A, fire: true, danger: 1, reward: [{ gd: 2 }, { sk: 1 }] },
    nr_m_haizuri: { name: '這いずる亡者', type: 'monster', sw: 2, count: 1, mapOnly: A, reward: [{ heal: 1 }, { sk: 2 }] },
    nr_m_yoroimukade: { name: '鎧ムカデ', type: 'monster', sw: 3, count: 1, mapOnly: A, reward: [{ gd: 3 }, { bt: 1 }] },
    nr_m_ishikui: { name: '石喰いの蟲', type: 'monster', sw: 3, count: 1, mapOnly: A, reward: [{ sk: 3 }, { gd: 1 }] },
    nr_m_oihagi: { name: '小鬼の追い剥ぎ', type: 'monster', sw: 3, count: 1, mapOnly: A, reward: [{ choose: [[{ gd: 4 }], [{ sk: 2 }, { bt: 1 }]] }] },
    nr_m_sekizo: { name: '見張りの石像', type: 'monster', sw: 3, count: 1, mapOnly: A, fire: true, danger: 1, reward: [{ gd: 3 }, { sk: 1 }, { othersCl: 2 }] },
    nr_m_ogumo: { name: '奈落の大蜘蛛', type: 'monster', sw: 3, count: 1, mapOnly: A, reward: [{ draw: 1 }, { sk: 2 }] },
    nr_m_takarabako: { name: '宝箱の主', type: 'monster', sw: 4, count: 1, mapOnly: A, reward: [{ gd: 6 }, { sk: 1 }] },
    nr_m_daija: { name: '深淵の大蛇', type: 'monster', sw: 4, count: 1, mapOnly: A, fire: true, deepOnly: true, reward: [{ gd: 4 }, { bt: 2 }, { heal: 1 }] },
    nr_m_ryunoko: { name: '黒鱗の竜の子', type: 'monster', sw: 5, count: 1, mapOnly: A, fire: true, danger: 1, reward: [{ gd: 5 }, { choose: [[{ sk: 3 }], [{ bt: 2 }]] }] },
    nr_m_kyojin: { name: '岩の巨人', type: 'monster', sw: 5, count: 1, mapOnly: A, fire: true, reward: [{ gd: 7 }, { heal: 1 }] },
    // ---- 仕掛け（技で使う） ----
    nr_d_sekihi: { name: '祈りの石碑', type: 'device', cost: 4, count: 1, mapOnly: A, reward: [{ heal: 2 }, { cl: -1 }] },
    nr_d_kakushito: { name: '崩れた隠し扉', type: 'device', cost: 3, count: 1, mapOnly: A, reward: [{ tele: 1 }, { sk: 1 }, { cl: -1 }] },
    nr_d_shokoki: { name: '古い昇降籠', type: 'device', cost: 3, count: 1, mapOnly: A, reward: [{ bt: 2 }, { gd: 1 }] },
    nr_d_shoro: { name: '鐘楼の綱', type: 'device', cost: 2, count: 1, mapOnly: A, reward: [{ cl: -3 }, { sk: 1 }] },
    nr_d_gofudai: { name: '竜除けの護符台', type: 'device', cost: 6, count: 1, mapOnly: A, reward: [{ rage: -1 }, { draw: 1 }, { cl: -1 }, { heal: 1 }] },
    nr_d_ogonnoizumi: { name: '黄金の泉', type: 'device', cost: 5, count: 1, mapOnly: A, fire: true, reward: [{ gd: 5 }, { cl: 2 }] },
    nr_d_ido: { name: '奈落の井戸', type: 'device', cost: 4, count: 1, mapOnly: A, reward: [{ takeAdjacentSecret: 1 }, { bt: 1 }] },
    // 最初のデッキ（この地図だけ、忍び足1枚と入れ替え）。行きは技、秘宝を取った後は登るための足になる
    nk_tanto: { name: '短刀', type: 'card', cost: 0, starter: true, tags: ['weapon'], art: 'tanto', play: [{ sw: 1 }] },
    nk_inochizuna: { name: '命綱', type: 'card', cost: 0, starter: true, play: [{ bt: 1 }, { if: 'artifact', then: [{ bt: 1 }], else: [{ sk: 1 }] }] },
    // 最下層でだけ戦える怪物（常設・数に限りあり）
    nk_mukade: { name: '奈落の大百足', type: 'monster', sw: 4, reserve: true, limited: true, roomOnly: A, reward: [{ gd: 6 }, { heal: 2 }] }, // 2026.12.16 金貨4・回復1 → 金貨6・回復2（上層でも戦える剣4の怪物と同じ報酬だった）
    nk_kage: { name: '深淵の影騎士', type: 'monster', sw: 6, reserve: true, limited: true, roomOnly: A, reward: [{ gd: 10 }] }, // 2026.12.16w 金貨5＋影騎士の兜（6点）→ 金貨10（札の面に点が出ていなかったので金貨にまとめた）
    nk_nushi: { name: '奈落の主', type: 'monster', sw: 9, reserve: true, limited: true, roomOnly: A, reward: [{ gd: 20 }] }, // 2026.12.16w 金貨6＋奈落の主の牙飾り（15点）→ 金貨20
    // 最下層でだけ手に入る札（常設・数に限りあり）
    nk_tomoshibi: { name: '深淵の灯火', type: 'card', cost: 5, reserve: true, roomOnly: A, vp: 2, play: [{ sk: 3 }, { draw: 1 }] }, // 2026.12.16 2点を付けた
    nk_hiken: { name: '奈落の秘剣', type: 'card', cost: 6, reserve: true, roomOnly: A, tags: ['weapon'], vp: 3, play: [{ sw: 4 }, { sk: 2 }, { cl: -1 }] }, // 2026.12.16 3点を付けた
    nk_ryuseki: { name: '竜晶石', type: 'card', cost: 8, reserve: true, roomOnly: A, tags: ['gem'], vp: 8, play: [{ sk: 2 }, { bt: 1 }] },
  },
};
