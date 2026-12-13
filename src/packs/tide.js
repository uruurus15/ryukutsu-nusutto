// 拡張「潮騒の洞窟」: 地図「潮騒の洞窟」と、ダンジョンの山札に足す36枚。
// 地図の仕掛け: 水没した部屋（そこで手番を始めたら、その手番のうちに乾いた部屋へ出ないと1ダメージ）、
//   水路（水没した部屋どうしの通路。足が1つ余分に要る）、物音の通路（通ると物音+n）、金貨の部屋（初めて入ると金貨）。
// 市場に「潜水具」（水路を足1で通れ、水没した部屋でもダメージなし。5点）。常設に水没した部屋でだけ戦える「金鱗の大ナマズ」。
// 水にかかわる札（mapOnly: 'tide'）は、この地図でだけ山札に入る。
export default {
  id: 'tide',
  name: '拡張「潮騒の洞窟」',
  desc: '洞窟の半分が水に沈んでいる。水路と物音の通路、金貨の部屋、潜水具。',
  addDeck: true, // 基本の山札はそのままで、この拡張の札を足す

  reserveAdd: [{ card: 'namazu', count: 99, mapOnly: 'tide' }],
  marketAdd: [{ id: 'diving', name: '潜水具', count: 2, perPlayer: true, onePer: true, vp: 5, desc: '水路を足1で通れる。水没した部屋で手番を始めてもダメージを受けない。持っていると5点。人数分あり、1人1つまで' }],
  secrets: {
    small: [
      { id: 'goriki', name: '剛力の薬', count: 2, use: [{ sw: 2 }], keep: true },
      { id: 'kokyu', name: '深呼吸の泡', count: 2, use: [{ bt: 1 }, { swim: 1 }], keep: true },
    ],
    big: [{ id: 'eiyu', name: '英雄の霊薬', count: 1, use: [{ bt: 1 }, { sw: 1 }, { heal: 1 }], keep: true }],
  },

  cards: {
    namazu: { name: '金鱗の大ナマズ', type: 'monster', sw: 2, reserve: true, roomOnly: 'flooded', reward: [{ gd: 2 }] },

    // 普通の札（23枚）
    ashihire: { name: '浅瀬の足ひれ', type: 'card', cost: 2, count: 2, mapOnly: 'tide', play: [{ bt: 1 }, { swim: 1 }] },
    ami: { name: '潮だまりの網', type: 'card', cost: 3, count: 2, mapOnly: 'tide', play: [{ sk: 2 }, { cl: -1 }, { if: 'flooded', then: [{ gd: 1 }] }] },
    mori: { name: '漁師の銛', type: 'card', cost: 3, count: 2, mapOnly: 'tide', tags: ['weapon'], play: [{ sw: 1 }, { sk: 1 }, { if: 'flooded', then: [{ sw: 2 }] }] },
    kochizu: { name: '海賊の古地図', type: 'card', cost: 4, count: 2, mapOnly: 'tide', play: [{ bt: 2 }, { swim: 1 }, { sk: 1 }] },
    jikoku: { name: '引き潮の時刻表', type: 'card', cost: 5, count: 1, mapOnly: 'tide', play: [{ bt: 1 }, { sk: 1 }, { swim: 1 }, { draw: 1 }] },
    uzushio: { name: '渦潮の呪文', type: 'card', cost: 4, count: 1, fire: true, play: [{ sk: 2 }, { tele: 1 }] },
    hoshiniku: { name: '塩漬けの干し肉', type: 'card', cost: 3, count: 2, play: [{ heal: 1 }, { bt: 1 }] },
    ikari: { name: '錨の鎖', type: 'card', cost: 5, count: 1, fire: true, mapOnly: 'tide', tags: ['weapon'], play: [{ sw: 3 }, { cl: -1 }, { if: 'flooded', then: [{ sw: 2 }] }] },
    awa: { name: '波間の泡', type: 'card', cost: 2, count: 1, mapOnly: 'tide', play: [{ draw: 1 }, { swim: 1 }] },
    kirehashi: { name: '宝の地図の切れ端', type: 'card', cost: 4, count: 1, play: [{ sk: 1 }, { takeAdjacentSecret: 1 }] },
    rashinban: { name: '難破船の羅針盤', type: 'card', cost: 6, count: 1, fire: true, mapOnly: 'tide', play: [{ bt: 3 }, { sk: 1 }, { swim: 1 }] },
    shiomizu: { name: '潮水の気付け薬', type: 'card', cost: 4, count: 2, mapOnly: 'tide', play: [{ heal: 1 }, { sk: 2 }, { if: 'flooded', then: [{ heal: 1 }] }] },
    // 仲間（7枚）
    todai: { name: '灯台守', type: 'card', cost: 4, count: 2, tags: ['companion'], play: [{ bt: 1 }, { sk: 2 }, { if: 'companion', then: [{ draw: 1 }] }] },
    shinjutori: { name: '真珠採り', type: 'card', cost: 3, count: 2, mapOnly: 'tide', tags: ['companion'], play: [{ sk: 1 }, { gd: 1 }, { if: 'flooded', then: [{ gd: 2 }] }] },
    suifu: { name: '陽気な水夫', type: 'card', cost: 2, count: 2, tags: ['companion'], play: [{ sw: 1 }, { sk: 1 }, { cl: 1 }, { if: 'companion', then: [{ cl: -2 }] }] },
    sensuifu: { name: '潜水夫', type: 'card', cost: 5, count: 1, mapOnly: 'tide', tags: ['companion'], play: [{ bt: 2 }, { sk: 1 }, { swim: 1 }, { if: 'flooded', then: [{ draw: 1 }] }] },
    // 宝石（4枚）
    uminonamida: { name: '海の涙', type: 'card', cost: 5, count: 1, mapOnly: 'tide', fire: true, tags: ['gem'], vp: 3, play: [{ cl: -1 }, { if: 'flooded', then: [{ gd: 2 }] }] },
    sango: { name: '珊瑚の冠', type: 'card', cost: 6, count: 1, fire: true, tags: ['gem'], vp: 4, play: [{ sk: 2 }] },
    yakogai: { name: '夜光貝', type: 'card', cost: 3, count: 2, tags: ['gem'], vp: 2, play: [{ bt: 1 }, { cl: 1 }] },

    // 怪物（6枚）
    okani: { name: '岩場の大蟹', type: 'monster', sw: 2, count: 2, reward: [{ gd: 2 }, { cl: -1 }] },
    unagi: { name: '人喰い鰻', type: 'monster', sw: 3, count: 1, danger: 1, reward: [{ gd: 3 }, { bt: 1 }] },
    otako: { name: '深淵の大蛸', type: 'monster', sw: 5, count: 1, fire: true, deepOnly: true, reward: [{ gd: 7 }] },
    oboreta: { name: '溺れた水夫の霊', type: 'monster', sw: 3, count: 1, fire: true, reward: [{ gd: 3 }, { heal: 1 }] },
    umihebi: { name: '海蛇', type: 'monster', sw: 4, count: 1, fire: true, reward: [{ gd: 4 }, { sk: 1 }] },

    // 仕掛け（3枚）
    hikiage: { name: '宝箱の引き上げ', type: 'device', cost: 5, count: 1, fire: true, reward: [{ gd: 4 }] },
    taru2: { name: '沈没船の樽', type: 'device', cost: 3, count: 1, reward: [{ heal: 2 }] },
    kiho: { name: '気泡の罠', type: 'device', cost: 2, count: 1, reward: [{ cl: -3 }] },
  },
};
