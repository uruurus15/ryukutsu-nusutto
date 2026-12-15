// 基本パック「竜窟のぬすっと」
// ジャンル(デッキ構築ダンジョン探索)に着想を得たオリジナル設計。カード・マップ・数値はすべて自作。
//
// 効果の書き方（DSL）: 配列の各要素を順に実行する
//   {sk:n} 技 / {sw:n} 剣 / {bt:n} 足 / {cl:n} 物音(マイナスで消す) / {gd:n} 金貨 / {draw:n} 引く
//   {heal:n} 回復 / {tele:1} 隣の部屋へ瞬間移動 / {trash:1} 手札か捨て札から1枚除外(任意)
//   {choose:[[...],[...]]} どちらか選ぶ / {if:'条件', then:[...], else:[...]}
//   {allCl:n} 全員に物音（登場時） / {rage:n} 竜の怒り / {dmg:n} 自分にダメージ
//   条件: 'companion'(ほかの仲間が場にある) 'artifact'(秘宝を持っている) 'deep'(深層にいる)
//         'gem'(ほかの宝石が場にある) 'key'(合鍵を持っている)
// 種類: card(デッキに入る) / monster(剣で倒す→reward) / device(技で使う→reward、デッキに入らない)
// fire:true は竜の紋章（場に出たとき竜が襲ってくる）。tags: companion / gem / weapon
// arrive: 列に出たときの効果（全員対象は allCl など）

export default {
  id: 'base',
  name: '基本パック',
  desc: '基本の札と地図。いつも入る。',

  rules: {
    handSize: 5,
    startBonus: ['boots', 'kotsu', 'toishi', 'coin2'], // 3・4番手が開始時に選べる秘密（4番手から）
    health: 16,               // 体力（ダメージキューブがこの数で気絶）
    cubesPerPlayer: 60,      // 各自のキューブ総数（物音＋ダメージで使う）
    dragonCubes: 44,         // 袋に最初から入っている竜の黒玉
    rageTrack: [4, 4, 6, 6, 8, 8, 10], // 竜の怒り（襲撃時に引く数）
    rageStart: { 1: 2, 2: 1, 3: 0, 4: 0 }, // 人数ごとの初期位置
    rowSize: 6,
    marketPrice: 6,
    escapeBonus: 20,         // 秘宝を持って脱出したボーナス
    countdown: [1, 2, 3, null], // 脱出者が出た後: 各段で追加の玉数、null で終了
    goldVp: 1,               // 金貨1枚=1点
    secretPerRoomPerPlayer: 1,
  },

  // 最初のデッキ（各自）
  starter: [
    ['shinobi', 6], ['nukiashi', 2], ['gachan', 2],
  ],

  // いつでも買える／戦える常設（既定: 抜き足の稽古。設定「従来の常設セット」で抜け道の地図＋盗賊の手ほどき）
  reserve: [
    { card: 'yojinbo', count: 12 },
    { card: 'keiko', count: 10 },
    { card: 'seiten', count: 10 },
    { card: 'komori', count: 99 },
  ],
  reserveClassic: [
    { card: 'yojinbo', count: 12 },
    { card: 'chizu', count: 8 },
    { card: 'tehodoki', count: 10 },
    { card: 'seiten', count: 10 },
    { card: 'komori', count: 99 },
  ],

  market: [
    { id: 'key', name: '合鍵', count: 2, desc: '鍵のかかった通路を通れる' },
    { id: 'bag', name: '大きな袋', count: 2, desc: '秘宝をもう1つ持てる' },
    { id: 'crown', name: '竜王の冠', count: 3, vp: [10, 9, 8], desc: '買った順に 10/9/8 点' },
  ],

  // 秘密トークン（部屋に伏せて置く）
  secrets: {
    small: [
      { id: 'potion', name: '癒しの小瓶', count: 4, use: [{ heal: 1 }], keep: true },
      { id: 'coin2', name: '金貨袋', count: 4, use: [{ gd: 2 }] },
      { id: 'egg', name: '竜の卵', count: 3, vp: 3, rage: 1 },
      { id: 'hush', name: '静寂の粉', count: 3, use: [{ cl: -2 }], keep: true },
      { id: 'focus', name: '集中の香', count: 3, use: [{ sk: 2 }], keep: true },
      { id: 'boots', name: '風の羽根', count: 3, use: [{ bt: 1 }], keep: true },
      // 開始ボーナス専用（部屋には置かない）
      { id: 'kotsu', name: '忍びの心得', count: 0, use: [{ sk: 1 }], keep: true, bonusOnly: true },
      { id: 'toishi', name: '砥石', count: 0, use: [{ sw: 1 }], keep: true, bonusOnly: true },
    ],
    big: [
      { id: 'potion2', name: '癒しの大瓶', count: 2, use: [{ heal: 2 }], keep: true },
      { id: 'coin5', name: '金貨の壺', count: 3, use: [{ gd: 5 }] },
      { id: 'chalice', name: '月の杯', count: 3, vp: 5 },
      { id: 'focus2', name: '賢者の香', count: 2, use: [{ sk: 4 }], keep: true },
    ],
  },

  cards: {
    // ---- 最初のデッキ ----
    shinobi: { name: '忍び足', type: 'card', cost: 0, starter: true, play: [{ sk: 1 }] },
    nukiashi: { name: '抜き足', type: 'card', cost: 0, starter: true, play: [{ bt: 1 }] },
    gachan: { name: 'ガチャン！', type: 'card', cost: 0, starter: true, play: [{ sk: 1 }, { cl: 4 }] },

    // ---- 常設 ----
    yojinbo: { name: '用心棒', type: 'card', cost: 2, reserve: true, tags: ['companion'], play: [{ sw: 2 }] },
    chizu: { name: '抜け道の地図', type: 'card', cost: 3, reserve: true, play: [{ bt: 2 }] },
    keiko: { name: '抜き足の稽古', type: 'card', cost: 3, reserve: true, play: [{ sk: 2 }, { bt: 1 }] },
    tehodoki: { name: '盗賊の手ほどき', type: 'card', cost: 3, reserve: true, play: [{ sk: 2 }] },
    seiten: { name: '黄金の聖典', type: 'card', cost: 7, reserve: true, vp: 6, play: [{ gd: 1 }] },
    komori: { name: 'コウモリの群れ', type: 'monster', sw: 2, reserve: true, reward: [{ gd: 1 }, { cl: -1 }] },

    // ---- ダンジョンの山札 ----
    // 普通のカード
    mihari: { name: '見張りの交代', type: 'card', cost: 3, count: 1, acquire: [{ topDeck: 1 }], play: [{ sk: 2 }, { cl: -1 }] },
    yoban: { name: '夜番の合図', type: 'card', cost: 3, count: 1, acquire: [{ topDeck: 1 }], play: [{ sk: 1 }, { bt: 1 }, { othersCl: 2 }] }, // 2026.12.16 物音−1 → ほかの全員に物音+2（洞窟の案内人・坑道の道案内と同じ値段・同じ効果で、仲間の上乗せがないだけの下位互換だった）
    taimatsu: { name: '物見の松明', type: 'card', cost: 3, count: 1, acquire: [{ topDeck: 1 }], play: [{ sk: 2 }, { gd: 1 }] },
    nageknife: { name: '投げナイフ', type: 'card', cost: 3, count: 1, tags: ['weapon'], play: [{ sw: 1 }, { bt: 1 }, { cl: -1 }] },
    fukiya: { name: '吹き矢', type: 'card', cost: 3, count: 1, tags: ['weapon'], play: [{ sw: 1 }, { sk: 1 }, { cl: -1 }] },
    tsubute: { name: 'つぶて袋', type: 'card', cost: 3, count: 1, tags: ['weapon'], play: [{ sw: 2 }, { cl: -1 }] }, // 2026.12.16 物音+1 → −1（小石を投げて気をそらす。常設の用心棒（金貨2・剣2）より高くて物音が出る下位互換だった。−2 だと地下墓地の棺の蓋が下位互換になる）
    kemuri: { name: '煙玉', type: 'card', cost: 4, count: 1, play: [{ bt: 1 }, { sk: 1 }, { cl: -2 }] },
    kirikobin: { name: '霧の小瓶', type: 'card', cost: 4, count: 1, play: [{ bt: 2 }, { cl: -2 }] },
    uwasa: { name: '抜け穴の噂', type: 'card', cost: 3, count: 1, play: [{ bt: 1 }, { draw: 1 }] },
    rakugaki: { name: '古い落書き', type: 'card', cost: 3, count: 1, play: [{ sk: 1 }, { draw: 1 }] },
    mimisumasu: { name: '耳をすます', type: 'card', cost: 3, count: 1, play: [{ draw: 1 }, { cl: -2 }] },
    suzu: { name: '鈴つきの外套', type: 'card', cost: 2, count: 1, play: [{ sk: 2 }, { bt: 1 }, { cl: 3 }] }, // 2026.12.16 技2・物音+2 → 技2・足1・物音+3（常設の抜き足の稽古より1安いかわりにうるさい札に。技2だけでは弱く、ほとんど買われなかった。物音+2 のままだと旅の仲間の太鼓持ちの道化が下位互換になる）
    ogoe: { name: '大声の喧嘩', type: 'card', cost: 2, count: 1, play: [{ sw: 2 }, { sk: 1 }, { cl: 2 }] }, // 2026.12.16 技+1（常設の用心棒と同じ値段・同じ剣で物音が出るだけの下位互換だった。剣3 だと剣と牙の鬨の声が下位互換になる）
    ashioto: { name: '足音の鳴る長靴', type: 'card', cost: 2, count: 1, play: [{ bt: 2 }, { dmg: 1 }] }, // 2026.12.16u 物音+2 → 自分に1ダメージ
    tebukuro: { name: '盗賊の手袋', type: 'card', cost: 4, count: 1, play: [{ sk: 1 }, { gd: 2 }, { cl: -1 }] },
    nukitori: { name: '抜き取り名人', type: 'card', cost: 4, count: 1, play: [{ bt: 1 }, { gd: 2 }, { cl: -1 }] },
    tate: { name: '竜鱗の盾', type: 'card', cost: 5, count: 1, fire: true, tags: ['weapon'], play: [{ sw: 2 }, { heal: 1 }] },
    nioi: { name: '宝の匂い', type: 'card', cost: 3, count: 1, play: [{ sk: 1 }, { bt: 1 }, { if: 'artifact', then: [{ sk: 2 }] }] }, // 2026.12.16 秘宝あり技3（足なし）/なし技1・足1 → 技1・足1、秘宝があればさらに技+2（ユーザーの指定: 足を減らさない）
    kehai: { name: '宝の気配', type: 'card', cost: 3, count: 1, play: [{ if: 'artifact', then: [{ bt: 2 }, { sk: 1 }], else: [{ sk: 1 }, { bt: 1 }] }] },
    kagewatari: { name: '影渡り', type: 'card', cost: 6, count: 1, play: [{ tele: 1 }, { sk: 1 }, { cl: -2 }] },
    nanatsu: { name: '七つ道具', type: 'card', cost: 4, count: 1, play: [{ choose: [[{ sk: 2 }], [{ sw: 2 }], [{ bt: 2 }]] }, { cl: -1 }] },
    zatsunou: { name: '旅の雑嚢', type: 'card', cost: 4, count: 1, play: [{ choose: [[{ gd: 2 }], [{ heal: 1 }], [{ draw: 1 }]] }, { cl: -1 }] },
    sokonuke: { name: '底抜けの勇気', type: 'card', cost: 5, count: 1, fire: true, tags: ['weapon'], play: [{ sw: 5 }, { cl: 3 }] }, // 2026.12.16 剣4 → 5（捨て身の突撃を剣4にしたので、高いぶん剣の多い札に）
    muteppo: { name: '無鉄砲の突撃', type: 'card', cost: 5, count: 1, fire: true, tags: ['weapon'], play: [{ sw: 3 }, { sk: 2 }, { cl: 3 }] },
    yomigaeri: { name: '捨て身の覚悟', type: 'card', cost: 2, count: 1, play: [{ sk: 1 }, { trash: 1 }] },
    nisuteru: { name: '荷を捨てる', type: 'card', cost: 2, count: 1, play: [{ bt: 1 }, { trash: 1 }] },
    shinkai: { name: '深層の囁き', type: 'card', cost: 4, count: 1, play: [{ sk: 1 }, { if: 'deep', then: [{ sk: 2 }, { bt: 1 }] }] },
    fukamikan: { name: '深みの勘', type: 'card', cost: 4, count: 1, play: [{ sk: 1 }, { if: 'deep', then: [{ bt: 2 }, { cl: -1 }] }] },
    // 2026.12.16 鎖鎌・仕込み杖に「ほかの武器が場にあれば」を付けた（見習いの射手・鍛冶屋の見習いの「ほかの仲間が場にあれば」と同じ数。武器の印しか違わない下位互換だった）
    kusari: { name: '鎖鎌', type: 'card', cost: 4, count: 1, tags: ['weapon'], play: [{ sw: 2 }, { bt: 1 }, { if: 'weapon', then: [{ sw: 1 }] }] },
    shikomizue: { name: '仕込み杖', type: 'card', cost: 4, count: 1, tags: ['weapon'], play: [{ sw: 2 }, { sk: 1 }, { if: 'weapon', then: [{ sk: 1 }] }] },
    oneten: { name: '一攫千金', type: 'card', cost: 6, count: 1, fire: true, play: [{ gd: 3 }, { draw: 1 }] },
    hayagake: { name: '早駆けの靴', type: 'card', cost: 5, count: 1, play: [{ bt: 3 }] },
    yokaze: { name: '夜風のマント', type: 'card', cost: 5, count: 1, play: [{ bt: 2 }, { sk: 1 }, { cl: -2 }] }, // 2026.12.16 技+1（霧の小瓶と同じ効果なのに金貨1高い下位互換だった）
    shinmai: { name: '慎重な一歩', type: 'card', cost: 2, count: 1, play: [{ sk: 1 }, { cl: -2 }] },
    ikihisome: { name: '息をひそめる', type: 'card', cost: 2, count: 1, play: [{ passCl: 1 }] }, // 2026.12.16 物音−3 → 自分の物音を、ダンジョンにいるほかの全員に1つずつ移す（ユーザーの指定。物音を消すだけで動けず、手札で余りやすかった）
    ookami: { name: '狼煙', type: 'card', cost: 3, count: 1, fire: true, arrive: [{ allCl: 2 }], play: [{ sk: 3 }, { cl: 2 }] },
    kagi: { name: '盗っ人の鍵束', type: 'card', cost: 4, count: 1, play: [{ sk: 2 }, { bt: 1 }, { if: 'key', then: [{ gd: 2 }], else: [{ lockPass: 1 }] }] }, // 2026.12.16 技1・（合鍵があれば金貨2、なければ足1）→ 技2・足1、合鍵があれば金貨+2、なければこの手番は錠のかかった通路も通れる（錠はかかったまま）。合鍵がないと常設の抜き足の稽古より弱かった。足2 はユーザーの方針で不可（基本で危険なしの4金に足2は強すぎる）。錠を通れる案はユーザーが選んだ
    // 普通のカード（追加分: 体力20・物音2倍の数値）
    suishowatari: { name: '水晶渡り', type: 'card', cost: 4, count: 1, play: [{ bt: 2 }, { cl: 2 }, { ignoreCrystal: 1 }] },
    tegata: { name: '盗賊ギルドの手形', type: 'card', cost: 2, count: 1, play: [{ discardDraw: 2 }] },
    warifu: { name: '闇市の割符', type: 'card', cost: 2, count: 1, play: [{ discardDraw: 1 }, { gd: 1 }] },
    tsugeguchi: { name: '告げ口', type: 'card', cost: 3, count: 1, play: [{ sk: 2 }, { othersCl: 4 }] },
    mekiki: { name: '宝石商の目利き', type: 'card', cost: 3, count: 1, play: [{ sk: 2 }, { gemDiscount: 2 }] },
    mouja: { name: '金の亡者', type: 'card', cost: 4, count: 1, play: [{ bt: 1 }, { gd: 1 }, { goldBonus: 1 }] },
    atoshimatsu: { name: '物音の後始末', type: 'card', cost: 3, count: 1, play: [{ sk: 1 }, { cl: -2 }, { trashCard: 'gachan' }] },
    hirakinaori: { name: '開き直り', type: 'card', cost: 3, count: 1, play: [{ sw: 1 }, { skPerClank: 4 }] },
    nusumigiki: { name: '盗み聞きの管', type: 'card', cost: 4, count: 1, play: [{ bt: 1 }, { takeAdjacentSecret: 1 }] },
    kagenui: { name: '影縫いの歩法', type: 'card', cost: 5, count: 1, play: [{ bt: 2 }, { ignoreTunnelMonsters: 1 }, { cl: 2 }] },
    irekawari: { name: 'すり替えの札', type: 'card', cost: 2, count: 1, play: [{ sk: 1 }, { replaceRow: 1 }] },
    shahon: { name: '写本師の筆', type: 'card', cost: 2, count: 1, play: [{ choose: [[{ gd: 2 }], [{ buyCard: { id: 'seiten', price: 9, n: 2 } }]] }] }, // 2026.12.16u 金貨6で1枚 → 金貨9で2枚
    totsugeki: { name: '捨て身の突撃', type: 'card', cost: 3, count: 1, tags: ['weapon'], play: [{ sw: 4 }, { dmg: 1 }] }, // 2026.12.16 剣3・自分に2ダメージ → 剣4・1ダメージ（使うたびに体力の1/8を失うわりに剣が少なく、列に出ても15%しか買われなかった）
    // 仲間
    chizushi: { name: 'ほら吹き地図師', type: 'card', cost: 4, count: 1, tags: ['companion'], play: [{ bt: 1 }, { sk: 2 }, { if: 'companion', then: [{ draw: 1 }] }] },
    monoshiri: { name: '物知りの坑夫', type: 'card', cost: 4, count: 1, tags: ['companion'], play: [{ sw: 1 }, { sk: 2 }, { if: 'companion', then: [{ draw: 1 }] }] },
    kaji: { name: '鍛冶屋の見習い', type: 'card', cost: 4, count: 1, tags: ['companion'], play: [{ sw: 2 }, { sk: 1 }, { if: 'companion', then: [{ sk: 1 }] }] },
    minaraiite: { name: '見習いの射手', type: 'card', cost: 4, count: 1, tags: ['companion'], play: [{ sw: 2 }, { bt: 1 }, { if: 'companion', then: [{ sw: 1 }] }] },
    ginyu: { name: '吟遊詩人', type: 'card', cost: 5, count: 1, tags: ['companion'], play: [{ sk: 4 }, { cl: 1 }, { if: 'companion', then: [{ sk: 2 }] }] },
    tabigeinin: { name: '旅芸人の一座', type: 'card', cost: 5, count: 1, tags: ['companion'], play: [{ sk: 3 }, { gd: 1 }, { cl: 1 }, { if: 'companion', then: [{ sk: 2 }] }] },
    neko: { name: '盗み猫', type: 'card', cost: 3, count: 1, tags: ['companion'], vp: 1, play: [{ gd: 1 }, { cl: -1 }] },
    mayoigarasu: { name: '迷いガラス', type: 'card', cost: 3, count: 1, tags: ['companion'], vp: 1, play: [{ gd: 1 }, { sk: 1 }] },
    kishi: { name: '落ちぶれ騎士', type: 'card', cost: 6, count: 1, fire: true, tags: ['companion', 'weapon'], play: [{ sw: 3 }, { sk: 2 }] },
    yakushi: { name: '旅の薬師', type: 'card', cost: 5, count: 1, tags: ['companion'], play: [{ heal: 1 }, { sk: 1 }, { draw: 1 }] },
    annai: { name: '洞窟の案内人', type: 'card', cost: 3, count: 1, tags: ['companion'], acquire: [{ topDeck: 1 }], play: [{ bt: 1 }, { sk: 1 }, { cl: -1 }, { if: 'companion', then: [{ cl: -2 }] }] },
    michiannai: { name: '坑道の道案内', type: 'card', cost: 3, count: 1, tags: ['companion'], acquire: [{ topDeck: 1 }], play: [{ bt: 1 }, { sk: 1 }, { cl: -1 }, { if: 'companion', then: [{ bt: 1 }] }] },
    taicho: { name: '傭兵隊長', type: 'card', cost: 5, count: 1, fire: true, tags: ['companion', 'weapon'], play: [{ sw: 3 }, { cl: -1 }, { if: 'companion', then: [{ sw: 2 }] }] },
    shushu: { name: '宝石狂いの老人', type: 'card', cost: 5, count: 1, tags: ['companion'], vpRule: { per: 'tag:gem', every: 1, vp: 1 }, play: [{ sk: 2 }] },
    // 宝石（得点）
    kogyoku: { name: '紅玉', type: 'card', cost: 5, count: 1, fire: true, tags: ['gem'], vp: 3, play: [{ sk: 1 }] },
    hidama: { name: '火蛋白石', type: 'card', cost: 5, count: 1, fire: true, tags: ['gem'], vp: 3, play: [{ bt: 1 }] },
    suigyoku: { name: '翠玉', type: 'card', cost: 6, count: 1, tags: ['gem'], vp: 5, play: [{ sk: 1 }, { if: 'gem', then: [{ sk: 1 }] }] },
    seigyoku: { name: '青玉', type: 'card', cost: 6, count: 1, tags: ['gem'], vp: 5, play: [{ sk: 1 }, { if: 'gem', then: [{ bt: 1 }] }] },
    hoshi: { name: '星のかけら', type: 'card', cost: 7, count: 1, fire: true, tags: ['gem'], vp: 7, play: [{ sk: 2 }] },
    kohaku: { name: '琥珀の虫入り', type: 'card', cost: 3, count: 1, tags: ['gem'], vp: 2, play: [{ sk: 1 }] },
    zakuro: { name: '柘榴石', type: 'card', cost: 3, count: 1, tags: ['gem'], vp: 2, play: [{ bt: 1 }] },
    getcho: { name: '月長石', type: 'card', cost: 4, count: 1, fire: true, tags: ['gem'], vp: 3, acquire: [{ cl: 4 }], play: [{ sk: 1 }] },
    kokuyokake: { name: '黒曜石の欠片', type: 'card', cost: 4, count: 1, fire: true, tags: ['gem'], vp: 3, acquire: [{ cl: 3 }], play: [{ sw: 1 }] },
    kokuyo: { name: '深淵の黒曜', type: 'card', cost: 7, count: 1, fire: true, deepOnly: true, tags: ['gem'], vp: 7, play: [{ sk: 1 }, { draw: 1 }] },

    // 怪物（剣で倒す）
    nezumi: { name: '洞窟ネズミ', type: 'monster', sw: 1, count: 1, reward: [{ gd: 1 }, { cl: -1 }] },
    mogura: { name: '穴ぐらのモグラ', type: 'monster', sw: 1, count: 1, reward: [{ bt: 1 }] },
    itachi: { name: '穴イタチ', type: 'monster', sw: 1, count: 1, reward: [{ sk: 1 }] },
    hone: { name: '骨の番兵', type: 'monster', sw: 3, count: 1, reward: [{ gd: 3 }, { sk: 1 }] },
    sabiyoroi: { name: '錆びた鎧の亡者', type: 'monster', sw: 3, count: 1, reward: [{ gd: 2 }, { heal: 1 }] },
    kumo: { name: '毒グモ', type: 'monster', sw: 2, count: 1, arrive: [{ allCl: 2 }], reward: [{ draw: 1 }, { gd: 1 }] },
    sasori: { name: '洞窟サソリ', type: 'monster', sw: 2, count: 1, arrive: [{ allCl: 2 }], reward: [{ sk: 1 }, { gd: 1 }] },
    ogre: { name: 'オーガの料理番', type: 'monster', sw: 5, count: 1, fire: true, reward: [{ gd: 7 }] },
    tokage: { name: '石化トカゲ', type: 'monster', sw: 4, count: 1, fire: true, reward: [{ gd: 4 }, { heal: 1 }] },
    mimic: { name: '宝箱もどき', type: 'monster', sw: 4, count: 1, reward: [{ gd: 6 }] },
    yurei: { name: '迷い幽霊', type: 'monster', sw: 2, count: 1, fire: true, reward: [{ cl: -2 }, { sk: 1 }, { gd: 1 }] },
    samayobi: { name: 'さまよう灯火', type: 'monster', sw: 2, count: 1, fire: true, reward: [{ cl: -2 }, { bt: 1 }, { gd: 1 }] },
    goblin: { name: '小鬼の盗賊団', type: 'monster', sw: 3, count: 1, reward: [{ gd: 3 }, { bt: 1 }] },
    ishikui: { name: '石食いトカゲ', type: 'monster', sw: 3, count: 1, reward: [{ gd: 2 }, { sk: 2 }] },
    worm: { name: '岩喰いワーム', type: 'monster', sw: 4, count: 1, fire: true, deepOnly: true, reward: [{ gd: 6 }, { heal: 2 }] },
    mukade: { name: '水晶ムカデ', type: 'monster', sw: 2, count: 1, crystalOnly: true, reward: [{ draw: 1 }, { cl: -2 }, { gd: 1 }] },
    gargoyle: { name: '物見のガーゴイル', type: 'monster', sw: 3, count: 1, fire: true, danger: 1, reward: [{ gd: 3 }, { othersCl: 2 }] },
    hyena: { name: '吠えるハイエナ', type: 'monster', sw: 2, count: 1, fire: true, danger: 1, reward: [{ gd: 2 }] },
    ueinu: { name: '飢えた洞窟犬', type: 'monster', sw: 2, count: 1, fire: true, danger: 1, reward: [{ gd: 1 }, { sk: 1 }] },

    // 仕掛け（技で使う）
    saidan: { name: '忘れられた祭壇', type: 'device', cost: 4, count: 1, reward: [{ heal: 2 }] },
    kakushi: { name: '隠し扉', type: 'device', cost: 3, count: 1, reward: [{ tele: 1 }, { cl: -1 }] },
    suberidai: { name: '忘れられた抜け穴', type: 'device', cost: 3, count: 1, reward: [{ tele: 1 }, { gd: 1 }] },
    lever: { name: '吊り橋のレバー', type: 'device', cost: 2, count: 1, reward: [{ cl: -3 }] },
    tsubo: { name: '欲張りの壺', type: 'device', cost: 5, count: 1, fire: true, reward: [{ gd: 4 }, { cl: 2 }] },
    shrine: { name: '竜除けの祠', type: 'device', cost: 6, count: 1, reward: [{ rage: -1 }, { draw: 1 }] },
    torokko: { name: '古いトロッコ', type: 'device', cost: 3, count: 1, reward: [{ bt: 2 }] },
  },

  maps: [
    {
      id: 'ryukutsu',
      name: '竜窟（基本の固定マップ）',
      w: 1000, h: 1400,
      depthY: 745,           // この y より下が深層（描画用）
      exit: { x: 500, y: 40 }, // 地上の出口
      start: 1,
      rooms: [
        // id, x, y, 種類
        { id: 1, x: 500, y: 150, name: '入口の広間', entrance: true },
        { id: 2, x: 290, y: 240, secret: 'small' },
        { id: 3, x: 710, y: 240 },
        { id: 4, x: 130, y: 370, market: true, name: '地下の闇市' },
        { id: 5, x: 410, y: 370, secret: 'small' },
        { id: 6, x: 610, y: 380 },
        { id: 7, x: 870, y: 360, artifact: 5 },
        { id: 8, x: 260, y: 520, crystal: true },
        { id: 9, x: 500, y: 540, market: true, name: '鼠の商会' },
        { id: 10, x: 760, y: 510, secret: 'small' },
        { id: 11, x: 90, y: 640, artifact: 10 },
        { id: 12, x: 350, y: 670 },
        { id: 13, x: 640, y: 670, secret: 'small' },
        { id: 14, x: 910, y: 650, artifact: 10 },
        // ---- 深層 ----
        { id: 15, x: 190, y: 830, deep: true, secret: 'small' },
        { id: 16, x: 480, y: 830, deep: true, crystal: true, artifact: 15 },
        { id: 17, x: 780, y: 830, deep: true, secret: 'big' },
        { id: 18, x: 80, y: 980, deep: true, artifact: 20 },
        { id: 19, x: 330, y: 990, deep: true, secret: 'big' },
        { id: 20, x: 620, y: 990, deep: true, secret: 'small' },
        { id: 21, x: 910, y: 980, deep: true, artifact: 20 },
        { id: 22, x: 200, y: 1130, deep: true, crystal: true },
        { id: 23, x: 470, y: 1150, deep: true, artifact: 25 },
        { id: 24, x: 760, y: 1130, deep: true, secret: 'big' },
        { id: 25, x: 340, y: 1290, deep: true, artifact: 30 },
        { id: 26, x: 640, y: 1290, deep: true, artifact: 25 },
        { id: 27, x: 910, y: 1270, deep: true, secret: 'small' },
      ],
      // a,b: 部屋 / foot: 追加の足 / mon: 怪物の数（剣で払うか1つにつき1ダメージ） / lock: 合鍵が必要 / oneway: a→b のみ
      tunnels: [
        { a: 1, b: 2 }, { a: 1, b: 3 },
        { a: 2, b: 4, mon: 1 }, { a: 2, b: 5 }, { a: 3, b: 6 }, { a: 3, b: 7, foot: 1 },
        { a: 4, b: 8 }, { a: 5, b: 8 }, { a: 5, b: 9 }, { a: 6, b: 9 }, { a: 6, b: 10 }, { a: 7, b: 10, mon: 1 },
        { a: 4, b: 11, lock: true }, { a: 8, b: 12 }, { a: 9, b: 12 }, { a: 9, b: 13 }, { a: 10, b: 13 }, { a: 10, b: 14, mon: 2 },
        { a: 11, b: 12, oneway: true }, { a: 7, b: 14, foot: 2 },
        { a: 12, b: 15 }, { a: 12, b: 16, mon: 1 }, { a: 13, b: 16 }, { a: 13, b: 17, foot: 1 }, { a: 14, b: 17 },
        { a: 15, b: 18, lock: true }, { a: 15, b: 19 }, { a: 16, b: 19 }, { a: 16, b: 20 }, { a: 17, b: 20, mon: 1 }, { a: 17, b: 21 },
        { a: 18, b: 22 }, { a: 19, b: 22 }, { a: 19, b: 23, mon: 1, foot: 1 }, { a: 20, b: 23 }, { a: 20, b: 24 }, { a: 21, b: 24 },
        { a: 22, b: 25, mon: 2 }, { a: 23, b: 25 }, { a: 23, b: 26 }, { a: 24, b: 26, foot: 1 }, { a: 24, b: 27 }, { a: 21, b: 27, mon: 1 },
        { a: 26, b: 20, oneway: true },
      ],
    },
  ],
};
