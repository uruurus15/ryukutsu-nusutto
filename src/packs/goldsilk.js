// 拡張「黄金と絹の探検」: 2つの地図「ドワーフの鉱山」「蜘蛛の巣」と、ダンジョンの山札に足す24枚。
// 鉱山: 鉱脈を技で掘って金貨（掘った手番は歩けない）、掘った数の順位ボーナス（15／8／4点）、昇降機（金貨1）。
// 巣: 巣の通路（剣1か足+1。払った人は隠れた点）、絹の繭の部屋（剣1で切り開く）、常設に「女王蜘蛛の蓄え」（技8・各1回）。
// どちらかの地図にかかわる札（mapOnly: 'mine' / 'lair'）は、その地図でだけ山札に入る。
export default {
  id: 'goldsilk',
  name: '拡張「黄金と絹の探検」',
  // 蜘蛛の巣を払うともらう点（1つずつ点が違う。点は払った本人にだけ見える）
  secrets: { small: [{ id: 'web', name: '蜘蛛の巣の点', count: 0, vp: 0, bonusOnly: true }] },
  desc: '【テスト中】地図が2つ。ドワーフの鉱山（鉱脈を掘る・昇降機・採掘の順位ボーナス）と、蜘蛛の巣（巣の通路・絹の繭・女王蜘蛛の蓄え）。',
  addDeck: true,

  rules: { mineBonus: [15, 8, 4] },
  reserveAdd: [
    { card: 'takuwae1', count: 1, mapOnly: 'lair' }, { card: 'takuwae2', count: 1, mapOnly: 'lair' },
    { card: 'takuwae3', count: 1, mapOnly: 'lair' }, { card: 'takuwae4', count: 1, mapOnly: 'lair' },
  ],

  cards: {
    // 女王蜘蛛の蓄え（蜘蛛の巣の常設・技8・各1回）
    takuwae1: { name: '女王蜘蛛の蓄え・金貨', type: 'device', cost: 8, reserve: true, reward: [{ gd: 7 }] },
    takuwae2: { name: '女王蜘蛛の蓄え・秘薬', type: 'device', cost: 8, reserve: true, reward: [{ heal: 2 }, { gainCard: 'seiten' }] },
    takuwae3: { name: '女王蜘蛛の蓄え・武具', type: 'device', cost: 8, reserve: true, reward: [{ bt: 3 }, { sw: 3 }, { gd: 4 }] }, // 2026.12.16 足2剣2金貨2 → 足3剣3金貨4（4枚の中でいちばん弱く、CPUも買わなかった）
    takuwae4: { name: '女王蜘蛛の蓄え・静寂', type: 'device', cost: 8, reserve: true, reward: [{ cl: -4 }, { gainCard: 'seiten' }] },

    // 普通の札（11枚）
    dwarfpick: { name: 'ドワーフのつるはし', type: 'card', cost: 3, count: 2, mapOnly: 'mine', tags: ['weapon'], play: [{ sw: 1 }, { sk: 1 }, { if: 'vein', then: [{ gd: 2 }] }] },
    koufukantera: { name: '坑夫のカンテラ', type: 'card', cost: 2, count: 2, play: [{ bt: 1 }, { sk: 1 }, { cl: 1 }] },
    kosekicart: { name: '鉱石のトロッコ', type: 'card', cost: 4, count: 1, play: [{ bt: 2 }, { gd: 1 }] },
    bakuyaku: { name: '発破の火薬', type: 'card', cost: 5, count: 1, fire: true, mapOnly: 'mine', play: [{ sk: 5 }, { cl: 2 }] },
    inochizuna: { name: '絹の命綱', type: 'card', cost: 3, count: 2, mapOnly: 'lair', play: [{ bt: 1 }, { sk: 1 }, { ignoreWeb: 1 }] },
    nata: { name: '蜘蛛払いの鉈', type: 'card', cost: 4, count: 1, mapOnly: 'lair', tags: ['weapon'], play: [{ sw: 2 }, { bt: 1 }, { ignoreWeb: 1 }] },
    mayubukuro: { name: '絹の繭袋', type: 'card', cost: 5, count: 1, fire: true, play: [{ gd: 2 }, { sk: 2 }] },
    kodomap: { name: '坑道の測量図', type: 'card', cost: 4, count: 1, play: [{ bt: 1 }, { sk: 1 }, { draw: 1 }] },
    // 仲間（6枚）
    dwarf: { name: 'ドワーフの坑夫', type: 'card', cost: 3, count: 2, tags: ['companion'], play: [{ sk: 2 }, { if: 'companion', then: [{ gd: 1 }] }] },
    dwarfoyakata: { name: 'ドワーフの親方', type: 'card', cost: 5, count: 1, fire: true, tags: ['companion'], play: [{ sk: 3 }, { if: 'companion', then: [{ draw: 1 }] }] },
    kumozukai: { name: '蜘蛛使いの娘', type: 'card', cost: 4, count: 1, mapOnly: 'lair', tags: ['companion'], play: [{ sk: 2 }, { ignoreWeb: 1 }, { if: 'companion', then: [{ gd: 2 }] }] },
    saikushi: { name: '宝石細工師', type: 'card', cost: 4, count: 1, tags: ['companion'], play: [{ sk: 1 }, { gd: 2 }, { if: 'companion', then: [{ sk: 1 }] }] },
    yamashi: { name: '山師', type: 'card', cost: 2, count: 1, mapOnly: 'mine', tags: ['companion'], play: [{ sk: 1 }, { gd: 1 }, { if: 'vein', then: [{ sk: 1 }] }] },
    // 宝石（3枚）
    kinkai: { name: '金塊', type: 'card', cost: 5, count: 1, fire: true, tags: ['gem'], vp: 3, play: [{ gd: 1 }] },
    kinuito: { name: '黄金の絹糸', type: 'card', cost: 3, count: 1, tags: ['gem'], vp: 2, play: [{ gd: 2 }] }, // 2026.12.16 金貨1・物音+1 → 金貨2（同じ費用の基本の宝石より弱かった）
    hikariishi: { name: '光る鉱石', type: 'card', cost: 6, count: 1, fire: true, mapOnly: 'mine', tags: ['gem'], vp: 4, play: [{ sk: 1 }, { if: 'vein', then: [{ sk: 2 }] }] },

    // 怪物（5枚）
    dokugumo: { name: '毒蜘蛛', type: 'monster', sw: 2, count: 2, reward: [{ gd: 2 }] },
    iwamushi: { name: '岩喰い虫', type: 'monster', sw: 3, count: 1, reward: [{ gd: 3 }, { sk: 1 }] },
    joroumo: { name: '大女郎蜘蛛', type: 'monster', sw: 5, count: 1, fire: true, deepOnly: true, reward: [{ gd: 8 }, { heal: 2 }] }, // 2026.12.16 金貨6・回復1 → 金貨8・回復2（基本の剣4・深層のみの怪物より報酬が少なかった）
    kobito: { name: '坑道の小鬼', type: 'monster', sw: 2, count: 1, danger: 1, reward: [{ gd: 2 }, { bt: 1 }] },

    // 仕掛け（2枚）
    shichu: { name: '支柱の補強', type: 'device', cost: 3, count: 1, reward: [{ cl: -3 }] },
    kinko: { name: '隠し金庫', type: 'device', cost: 5, count: 1, fire: true, reward: [{ gd: 5 }] },
  },
};
