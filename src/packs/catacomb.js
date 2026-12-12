// 拡張「亡者の地下墓地」
// 地図「地下墓地（ランダム）」で遊ぶときは必ずこの拡張が入り、ダンジョンの山札（100枚）が丸ごとこの拡張の札になる。
// ふつうの地図で拡張にチェックを入れたときは基本の山札に混ぜ、地下墓地の仕掛け（祠・霊・錠前の部屋・見通し）
// を使う札（cata: true）は抜く。
//
// 地下墓地の仕掛け（地図とエンジンが扱う）
//   霧        : まだ誰も近くに来ていない部屋は見えない。部屋に入ると、そこから通路でつながる部屋が見える
//   呪われた部屋: 初めて見えたとき竜の袋に「霊の玉」が1つ入る（最大4）。襲撃で霊の玉を引くと、ダンジョンにいる全員が1ダメージ（玉は袋に戻る）
//   灯籠の祠  : 入ると自分の印を置き、金貨（その時点で自分が印を置いた祠の数）をもらう。1つの祠に印は1人1回
//   錠前の部屋: 解錠針を1本使って開ける（1部屋1回だけ）。宝箱=大きな秘密、書庫=「禁書の写本」を捨て札に、牢=囚人2人
//   癒しの泉  : 入るたびに体力1回復（1手番1回）
//   蛙の祭壇  : 入ると「黄金の蛙」（5点）を1つもらう（1手番1回・全部で3つ）
//   転移門    : 離れた2部屋を結ぶ通路。足1で通れて、印はない
//   解錠針    : 各自2本から始める。錠の通路も1本使えば開く（以後は誰でも通れる）
export default {
  id: 'catacomb',
  name: '拡張「亡者の地下墓地」',
  desc: 'ダンジョン内は霧でおおわれており、1マス先までしか見えない。その他拡張要素として秘密のバリエーションを追加。',
  rules: { picksStart: 1, ghostMax: 4, ghostGold: 2, idols: 3, idolVp: 5, tomes: 8 },
  secrets: {
    // 蛙の祭壇でもらう得点トークン（部屋には置かない）
    small: [{ id: 'idol', name: '黄金の蛙', count: 0, vp: 5, bonusOnly: true }],
    // 牢から助け出す囚人（2人ずつ）
    prisoner: [
      { id: 'pr_scout', name: '囚われの斥候', count: 2, use: [{ bt: 2 }], keep: true },
      { id: 'pr_monk', name: '囚われの修道士', count: 2, use: [{ heal: 2 }], keep: true },
      { id: 'pr_merchant', name: '囚われの商人', count: 2, use: [{ gd: 3 }] },
      { id: 'pr_noble', name: '囚われの貴族', count: 2, vp: 4 },
      { id: 'pr_adventurer', name: '囚われの冒険者', count: 2, vp: 3, rage: 1 },
      { id: 'pr_locksmith', name: '囚われの錠前師', count: 2, use: [{ pick: 2 }] },
    ],
  },
  cards: {
    // 書庫で手に入る（山札・常設には入らない）
    kinsho: { name: '禁書の写本', type: 'card', cost: 0, tome: true, vp: 1, play: [{ sk: 1 }, { draw: 1 }] },

    // ---- 普通の札（74枚） ----
    kantera: { name: '墓守のカンテラ', type: 'card', cost: 2, count: 3, cata: true, play: [{ sk: 1 }, { reveal: 2 }] },
    harigane: { name: '針金細工', type: 'card', cost: 3, count: 3, cata: true, play: [{ sk: 1 }, { pick: 1 }] },
    kagishi: { name: '鍵師の弟子', type: 'card', cost: 4, count: 2, cata: true, tags: ['companion'], play: [{ bt: 1 }, { sk: 1 }, { pick: 1 }, { if: 'companion', then: [{ sk: 1 }] }] },
    chinkon: { name: '鎮魂の鈴', type: 'card', cost: 4, count: 2, cata: true, play: [{ sk: 1 }, { ghostOut: 1 }, { cl: -1 }] },
    junrei: { name: '巡礼の杖', type: 'card', cost: 3, count: 3, cata: true, play: [{ bt: 1 }, { if: 'shrines', then: [{ gd: 2 }], else: [{ sk: 1 }] }] },
    bochizu: { name: '墓所の見取り図', type: 'card', cost: 4, count: 2, cata: true, play: [{ bt: 2 }, { reveal: 3 }] },
    honefue: { name: '骨の笛', type: 'card', cost: 3, count: 2, fire: true, play: [{ sk: 3 }, { cl: 3 }] },
    shishakin: { name: '死者の金貨', type: 'card', cost: 3, count: 3, play: [{ gd: 2 }, { cl: 1 }] },
    kannofuta: { name: '棺の蓋', type: 'card', cost: 3, count: 3, tags: ['weapon'], play: [{ sw: 1 }, { cl: -2 }] },
    tsuruhashi: { name: '墓荒らしのつるはし', type: 'card', cost: 4, count: 2, tags: ['weapon'], play: [{ sw: 2 }, { if: 'deep', then: [{ sw: 1 }, { gd: 1 }] }] },
    haraishi: { name: '祓い師', type: 'card', cost: 5, count: 2, cata: true, tags: ['companion'], play: [{ sw: 2 }, { ghostOut: 1 }, { if: 'companion', then: [{ sk: 1 }] }] },
    annaineko: { name: '墓地の案内猫', type: 'card', cost: 3, count: 2, tags: ['companion'], play: [{ bt: 1 }, { if: 'companion', then: [{ bt: 1 }] }] },
    shajiso: { name: '写字僧', type: 'card', cost: 4, count: 2, tags: ['companion'], play: [{ sk: 3 }, { if: 'companion', then: [{ draw: 1 }] }] },
    sasayaki: { name: '亡霊の囁き', type: 'card', cost: 2, count: 2, play: [{ draw: 1 }, { cl: 1 }] },
    yome: { name: '夜目', type: 'card', cost: 3, count: 2, cata: true, acquire: [{ topDeck: 1 }], play: [{ sk: 1 }, { bt: 1 }, { reveal: 1 }] },
    nukemichi: { name: '抜け道掘り', type: 'card', cost: 5, count: 1, play: [{ bt: 2 }, { ignoreCrystal: 1 }, { cl: -1 }] },
    shokudai: { name: '霊廟の燭台', type: 'card', cost: 4, count: 2, cata: true, play: [{ sk: 2 }, { reveal: 2 }] },
    kumotsu: { name: '供物の皿', type: 'card', cost: 3, count: 3, play: [{ gd: 1 }, { heal: 1 }] },
    seisui: { name: '聖水', type: 'card', cost: 4, count: 2, cata: true, play: [{ heal: 1 }, { ghostOut: 1 }, { sk: 1 }] },
    shiryo: { name: '死霊術の書', type: 'card', cost: 6, count: 1, fire: true, cata: true, arrive: [{ addGhost: 1 }], play: [{ sk: 3 }, { draw: 1 }, { cl: 2 }] },
    techo: { name: '墓泥棒の手帳', type: 'card', cost: 5, count: 1, cata: true, play: [{ sk: 2 }, { pick: 1 }, { draw: 1 }] },
    shoro: { name: '鐘楼守', type: 'card', cost: 5, count: 1, fire: true, tags: ['companion'], play: [{ sk: 3 }, { othersCl: 2 }, { if: 'companion', then: [{ cl: -2 }] }] },
    torokami: { name: '灯籠守り', type: 'card', cost: 4, count: 2, cata: true, tags: ['companion'], play: [{ gd: 1 }, { sk: 1 }, { if: 'shrines', then: [{ gd: 1 }] }] },
    sabiyari: { name: '錆びた槍', type: 'card', cost: 2, count: 2, tags: ['weapon'], play: [{ sw: 1 }, { bt: 1 }, { cl: 2 }] },
    kubinashi: { name: '首なし騎士の剣', type: 'card', cost: 6, count: 1, fire: true, tags: ['weapon'], play: [{ sw: 3 }, { bt: 1 }, { if: 'weapon', then: [{ draw: 1 }] }] },
    maisonin: { name: '埋葬人', type: 'card', cost: 3, count: 2, tags: ['companion'], play: [{ sw: 2 }, { sk: 1 }, { if: 'companion', then: [{ sw: 1 }] }] },
    kosen: { name: '古銭の山', type: 'card', cost: 5, count: 1, play: [{ gd: 3 }, { cl: 2 }] },
    kaidan: { name: '隠し階段', type: 'card', cost: 3, count: 2, play: [{ bt: 1 }, { if: 'deep', then: [{ bt: 1 }], else: [{ sk: 1 }] }] },
    mayoke: { name: '魔除けの札', type: 'card', cost: 2, count: 3, play: [{ sw: 1 }, { sk: 1 }, { cl: 1 }] },
    hakamori: { name: '墓守の老人', type: 'card', cost: 4, count: 2, cata: true, tags: ['companion'], play: [{ heal: 1 }, { bt: 1 }, { sk: 1 }, { if: 'companion', then: [{ pick: 1 }] }] },
    gakushi: { name: '葬列の楽師', type: 'card', cost: 5, count: 1, tags: ['companion'], play: [{ sk: 4 }, { cl: 1 }, { if: 'companion', then: [{ cl: -2 }] }] },
    nukegara: { name: '抜け殻の外套', type: 'card', cost: 4, count: 2, cata: true, play: [{ sk: 2 }, { cl: -1 }, { if: 'ghost', then: [{ sk: 1 }] }] },
    // 宝石（10枚）
    kuroshinju: { name: '黒真珠', type: 'card', cost: 5, count: 2, fire: true, cata: true, tags: ['gem'], vp: 3, play: [{ sk: 1 }, { if: 'ghost', then: [{ sk: 1 }] }] },
    honeyubiwa: { name: '骨の指輪', type: 'card', cost: 3, count: 3, tags: ['gem'], vp: 2, play: [{ bt: 1 }, { cl: 2 }] },
    konseki: { name: '魂石', type: 'card', cost: 6, count: 2, fire: true, cata: true, tags: ['gem'], vp: 4, play: [{ sk: 1 }, { ghostOut: 1 }] },
    kongoseki: { name: '冥府の金剛石', type: 'card', cost: 7, count: 1, fire: true, deepOnly: true, cata: true, tags: ['gem'], vp: 7, play: [{ sk: 2 }, { reveal: 2 }] },
    namidaishi: { name: '涙の石', type: 'card', cost: 5, count: 2, tags: ['gem'], vp: 3, play: [{ heal: 1 }] },

    // ---- 怪物（19枚） ----
    gaikotsu: { name: '彷徨う骸骨', type: 'monster', sw: 2, count: 3, reward: [{ gd: 1 }, { sk: 1 }, { cl: -1 }] },
    karasu: { name: '屍喰い鴉', type: 'monster', sw: 1, count: 2, reward: [{ gd: 1 }, { cl: -1 }] },
    jibakurei: { name: '地縛霊', type: 'monster', sw: 3, count: 2, fire: true, cata: true, arrive: [{ addGhost: 1 }], reward: [{ gd: 3 }, { ghostOut: 1 }] },
    banken: { name: '墓守の番犬', type: 'monster', sw: 3, count: 2, fire: true, reward: [{ gd: 4 }] },
    shikabane: { name: '生ける屍', type: 'monster', sw: 4, count: 2, fire: true, reward: [{ gd: 4 }, { sk: 1 }] },
    honekishi: { name: '骨の騎士', type: 'monster', sw: 5, count: 1, fire: true, cata: true, reward: [{ gd: 6 }, { pick: 1 }] },
    kyuketsu: { name: '吸血蝙蝠', type: 'monster', sw: 2, count: 2, fire: true, danger: 1, reward: [{ gd: 1 }, { heal: 1 }] },
    shugozo: { name: '霊廟の守護像', type: 'monster', sw: 4, count: 1, deepOnly: true, reward: [{ gd: 6 }] },
    daija: { name: '墓穴の大蛇', type: 'monster', sw: 5, count: 1, fire: true, deepOnly: true, reward: [{ gd: 6 }, { heal: 2 }] },
    mojya: { name: '亡者の群れ', type: 'monster', sw: 3, count: 2, reward: [{ gd: 3 }, { cl: -1 }] },
    kagirei: { name: '鍵を守る霊', type: 'monster', sw: 2, count: 1, danger: 1, cata: true, reward: [{ pick: 1 }, { gd: 1 }] },

    // ---- 装置（7枚） ----
    bohi: { name: '忘れられた墓碑', type: 'device', cost: 3, count: 2, cata: true, reward: [{ ghostOut: 1 }, { cl: -2 }] },
    kakushibako: { name: '鍵束の隠し箱', type: 'device', cost: 2, count: 2, cata: true, reward: [{ pick: 2 }] },
    seisen: { name: '聖なる泉', type: 'device', cost: 5, count: 1, reward: [{ heal: 3 }] },
    kuzure: { name: '崩れた階段', type: 'device', cost: 2, count: 1, fire: true, reward: [{ tele: 1 }, { cl: 1 }] },
    kane: { name: '鎮魂の鐘', type: 'device', cost: 6, count: 1, fire: true, cata: true, reward: [{ rage: -1 }, { ghostOut: 2 }] },
  },
};
