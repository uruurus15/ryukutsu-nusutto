// 拡張「古猿の神殿」: 2つの地図「古猿の密林」「古猿の神殿」と、ダンジョンの山札に足す25枚。
// からくり部品（歯車・ばね・油壺の3種類）:
//   密林 … 通路に置かれた部品を歩いて拾う。常設の「石の番兵」（剣3）を倒すと番兵の部品を1つ選んでもらう。
//          ゲームの終わりに、種類ごとに 数×数 点（1つ1点・2つ4点・3つ9点…）。つたの通路（物音）。
//   神殿 … 最初に部品を3つ配る（中身は自分だけ見える・点にならない）。歯車の部屋は向きでつながる通路が変わる。
//          部品を1つ使うと、同じ印の歯車の部屋（自分のいる部屋か隣）を好きな向きに回せる。竜の襲撃のたびに神殿が回る。
// 両方の地図: 市場に「時戻しの砂時計」（金貨5。買うと竜の袋から自分の玉を3つ戻す・8点）。
export default {
  id: 'ape',
  name: '拡張「古猿の神殿」',
  desc: '【テスト中】地図が2つ。古猿の密林（通路のからくり部品・石の番兵・部品の組の点）と、古猿の神殿（回る歯車の部屋）。',
  addDeck: true,

  reserveAdd: [{ card: 'banpei', count: 3, mapOnly: 'jungle' }],
  // 2026.12.16 金貨6・5点 → 金貨5・8点（金貨は1枚1点なので、買うと点が減っていた）
  marketAdd: [{ id: 'tokimodoshi', name: '時戻しの砂時計', count: 2, price: 5, vp: 8, onBuy: [{ bagBack: 3 }], mapOnly: ['jungle', 'temple'], desc: '買ったとき、竜の袋から自分の玉を3つ取り除く。持っていると8点' }],

  cards: {
    banpei: { name: '石の番兵', type: 'monster', sw: 3, reserve: true, guard: true, reward: [{ guardPart: 1 }] },

    // 普通の札（11枚）
    tsuta: { name: 'つたの綱', type: 'card', cost: 3, count: 2, mapOnly: ['jungle', 'temple'], play: [{ bt: 2 }, { cl: 1 }, { gainPart: 1 }] },
    kikaikougu: { name: 'からくり職人の工具', type: 'card', cost: 4, count: 2, mapOnly: 'temple', play: [{ sk: 2 }, { freeRotate: 1 }] },
    yubibue: { name: '盗み猿の指笛', type: 'card', cost: 3, count: 1, mapOnly: ['jungle', 'temple'], play: [{ sk: 1 }, { cl: -1 }, { gainPart: 1 }] },
    seidotate: { name: '青銅の盾', type: 'card', cost: 4, count: 1, tags: ['weapon'], play: [{ sw: 2 }, { heal: 1 }] }, // 2026.12.16 物音+1 を削除（同じ費用の基本の武器より弱かった）
    yamagatana: { name: '密林の山刀', type: 'card', cost: 3, count: 1, tags: ['weapon'], play: [{ sw: 2 }, { bt: 1 }, { cl: 1 }] },
    sekkeizu: { name: '古代の設計図', type: 'card', cost: 5, count: 1, fire: true, mapOnly: 'temple', play: [{ sk: 2 }, { draw: 1 }, { freeRotate: 1 }] },
    nemurinomi: { name: '眠り木の実', type: 'card', cost: 3, count: 1, play: [{ cl: -3 }, { sk: 1 }] },
    jukunomi: { name: '熟れた木の実', type: 'card', cost: 2, count: 2, play: [{ heal: 1 }, { cl: -2 }] }, // 2026.12.16 物音−1 → −2
    // 仲間（5枚）
    kozaru: { name: '子猿の相棒', type: 'card', cost: 2, count: 2, mapOnly: ['jungle', 'temple'], tags: ['companion'], play: [{ sk: 1 }, { bt: 1 }, { cl: 1 }, { if: 'companion', then: [{ gainPart: 1 }] }] },
    tankenka: { name: '密林の探検家', type: 'card', cost: 4, count: 1, tags: ['companion'], play: [{ bt: 2 }, { sk: 1 }, { if: 'companion', then: [{ draw: 1 }] }] },
    kikaishi: { name: '神殿の機械師', type: 'card', cost: 5, count: 1, fire: true, mapOnly: 'temple', tags: ['companion'], play: [{ sk: 3 }, { freeRotate: 1 }, { if: 'companion', then: [{ gd: 2 }] }] },
    sarutsukai: { name: '猿使いの少年', type: 'card', cost: 3, count: 1, mapOnly: ['jungle', 'temple'], tags: ['companion'], play: [{ sk: 2 }, { if: 'companion', then: [{ gainPart: 1 }] }] },
    // 宝石（3枚）
    sarugou: { name: '黄金の猿像', type: 'card', cost: 6, count: 1, fire: true, mapOnly: 'jungle', tags: ['gem'], vp: 4, play: [{ sk: 1 }, { if: 'parts3', then: [{ sk: 2 }] }] },
    hisuihaguruma: { name: '翡翠の歯車', type: 'card', cost: 4, count: 1, mapOnly: ['jungle', 'temple'], tags: ['gem'], vp: 2, play: [{ sk: 1 }, { gainPart: 1 }] },
    taiyoseki: { name: '太陽石', type: 'card', cost: 5, count: 1, fire: true, tags: ['gem'], vp: 3, play: [{ bt: 1 }] },

    // 怪物（5枚）
    oozaru: { name: '暴れ大猿', type: 'monster', sw: 3, count: 1, mapOnly: ['jungle', 'temple'], reward: [{ gd: 2 }, { gainPart: 1 }] },
    mitsurinhebi: { name: '密林の大蛇', type: 'monster', sw: 4, count: 1, fire: true, reward: [{ gd: 4 }, { heal: 1 }] },
    guntaiari: { name: '軍隊蟻', type: 'monster', sw: 2, count: 1, danger: 1, reward: [{ gd: 2 }] },
    ugokusekizo: { name: '動く石像', type: 'monster', sw: 5, count: 1, fire: true, deepOnly: true, reward: [{ gd: 8 }, { draw: 1 }] }, // 2026.12.16 金貨6 → 8（基本の剣4・深層のみの怪物より報酬が少なかった）
    yamaneko: { name: '山猫', type: 'monster', sw: 2, count: 1, reward: [{ gd: 2 }, { cl: -1 }] },

    // 仕掛け（2枚）
    otoshiana: { name: '落とし穴の見張り', type: 'device', cost: 3, count: 1, reward: [{ cl: -2 }, { gd: 1 }] },
    takarakago: { name: '猿の宝の籠', type: 'device', cost: 5, count: 1, mapOnly: ['jungle', 'temple'], fire: true, reward: [{ gd: 4 }, { gainPart: 1 }] },
  },
};
