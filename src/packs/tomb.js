// 拡張「呪われた王墓」: 地図「呪われた王墓」と、ダンジョンの山札に足す40枚。
// 地図の仕掛け: 区画（上層・深層の西／中央／東）を移る「墓守の王」、呪い（1つにつき−2点）、呪いの通路、黄金の王の仮面（10点）。
// 墓守の王は常設（同じ区画にいるときだけ戦える）。剣2で金貨4と呪い1、剣3で呪いを半分（切り上げ）解く。倒すと動く。
// 呪いにかかわる札（mapOnly: 'tomb'）は、この地図でだけ山札に入る。
export default {
  id: 'tomb',
  name: '拡張「呪われた王墓」',
  desc: '【テスト中】区画を移る墓守の王と、1つ−2点の呪い。呪いの通路、黄金の王の仮面、生命の護符。',
  addDeck: true,

  rules: { curseVp: 2, maskVp: 10 },
  reserveAdd: [{ card: 'boshu', count: 99, mapOnly: 'tomb' }, { card: 'boshu2', count: 99, mapOnly: 'tomb' }],
  marketAdd: [{ id: 'gofu', name: '生命の護符', count: 2, vp: 6, onBuy: [{ heal: 1 }], mapOnly: 'tomb', desc: '買ったとき体力1回復。持っていると6点' }],
  secrets: {
    small: [{ id: 'kogane', name: '黄金の甲虫', count: 2, vp: 3, wander: 1 }],
    big: [
      { id: 'ouhi', name: '王妃の宝石箱', count: 1, use: [{ gd: 5 }], wander: 1 },
      { id: 'ouhai', name: '王の黄金杯', count: 1, vp: 7, wander: 1 },
    ],
  },

  cards: {
    // 墓守の王の近衛兵（王がいる区画でだけ戦える。倒すと王が動く）
    boshu: { name: '宝物庫の近衛兵', type: 'monster', sw: 2, reserve: true, roomOnly: 'wander', reward: [{ gd: 4 }, { curse: 1 }, { wander: 1 }] },
    boshu2: { name: '呪い喰いの近衛兵', type: 'monster', sw: 3, reserve: true, roomOnly: 'wander', reward: [{ uncurseHalf: 1 }, { wander: 1 }] },

    // 普通の札（18枚）
    seiyu: { name: '聖油の小瓶', type: 'card', cost: 2, count: 2, mapOnly: 'tomb', play: [{ sk: 1 }, { uncurse: 1 }] },
    hakaarashi: { name: '墓荒らしのつるはし', type: 'card', cost: 3, count: 2, mapOnly: 'tomb', tags: ['weapon'], play: [{ sw: 1 }, { sk: 1 }, { if: 'cursed', then: [{ sw: 1 }, { gd: 1 }] }] },
    makinuno: { name: '巻き布の包帯', type: 'card', cost: 3, count: 2, play: [{ heal: 1 }, { sk: 1 }, { cl: -1 }] },
    fuuin: { name: '封印の札', type: 'card', cost: 3, count: 2, mapOnly: 'tomb', play: [{ uncurse: 2 }, { cl: -1 }] },
    sunadokei: { name: '砂時計', type: 'card', cost: 4, count: 2, play: [{ sk: 2 }, { draw: 1 }] },
    ouke: { name: '王家の古地図', type: 'card', cost: 4, count: 2, mapOnly: 'tomb', play: [{ bt: 2 }, { sk: 1 }, { wander: 1 }] },
    noroigaeshi: { name: '呪い返し', type: 'card', cost: 5, count: 1, fire: true, mapOnly: 'tomb', play: [{ sk: 2 }, { uncurse: 1 }, { othersCurse: 1 }] },
    saishi: { name: '祭司の杖', type: 'card', cost: 5, count: 1, mapOnly: 'tomb', tags: ['weapon'], play: [{ sw: 2 }, { bt: 1 }, { if: 'nocurse', then: [{ draw: 1 }] }] },
    sunayoke: { name: '流砂よけの杖', type: 'card', cost: 2, count: 1, play: [{ bt: 1 }, { cl: 1 }, { sk: 1 }] },
    shisha: { name: '死者の書の写し', type: 'card', cost: 6, count: 1, fire: true, play: [{ sk: 3 }, { draw: 1 }] },
    ouken: { name: '王の剣', type: 'card', cost: 6, count: 1, fire: true, mapOnly: 'tomb', tags: ['weapon'], play: [{ sw: 3 }, { bt: 1 }, { if: 'nocurse', then: [{ sw: 1 }] }] },
    tomoshibi: { name: '祭壇の灯', type: 'card', cost: 4, count: 1, play: [{ sk: 2 }, { cl: -2 }] },
    // 仲間（7枚）
    rouhakamori: { name: '墓守の老人', type: 'card', cost: 3, count: 2, mapOnly: 'tomb', tags: ['companion'], play: [{ sk: 2 }, { if: 'companion', then: [{ uncurse: 1 }] }] },
    koukogaku: { name: '考古学者', type: 'card', cost: 4, count: 2, tags: ['companion'], play: [{ sk: 2 }, { bt: 1 }, { if: 'companion', then: [{ gd: 2 }] }] },
    tokutsu: { name: '盗掘人', type: 'card', cost: 2, count: 2, tags: ['companion'], play: [{ sw: 1 }, { gd: 1 }, { cl: 1 }, { if: 'companion', then: [{ cl: -2 }] }] },
    jujutsu: { name: '呪術師', type: 'card', cost: 5, count: 1, fire: true, mapOnly: 'tomb', tags: ['companion'], play: [{ sk: 2 }, { othersCurse: 1 }, { if: 'companion', then: [{ draw: 1 }] }] },
    // 宝石（4枚）
    kouchu: { name: '甲虫の護符', type: 'card', cost: 4, count: 2, mapOnly: 'tomb', tags: ['gem'], vp: 2, play: [{ sk: 1 }, { uncurse: 1 }] },
    ouhikazari: { name: '王妃の首飾り', type: 'card', cost: 6, count: 1, fire: true, tags: ['gem'], vp: 4, play: [{ sk: 1 }, { bt: 1 }] },
    ruri: { name: '瑠璃の聖印', type: 'card', cost: 5, count: 1, fire: true, mapOnly: 'tomb', tags: ['gem'], vp: 3, play: [{ cl: -1 }, { if: 'nocurse', then: [{ sk: 2 }] }] },

    // 怪物（7枚）
    houtaimojya: { name: '包帯の亡者', type: 'monster', sw: 2, count: 2, reward: [{ gd: 2 }, { cl: -1 }] },
    kochugun: { name: '人喰い甲虫の群れ', type: 'monster', sw: 2, count: 1, danger: 1, reward: [{ gd: 2 }, { heal: 1 }] },
    yamainu: { name: '墓所の山犬', type: 'monster', sw: 3, count: 1, reward: [{ gd: 3 }, { cl: -1 }] },
    konoe: { name: '呪われた近衛兵', type: 'monster', sw: 4, count: 1, mapOnly: 'tomb', fire: true, reward: [{ gd: 4 }, { uncurse: 1 }] },
    shishizo: { name: '謎かけの獅子像', type: 'monster', sw: 5, count: 1, fire: true, deepOnly: true, reward: [{ gd: 5 }, { draw: 1 }] },
    mezame: { name: '目覚めた墓守', type: 'monster', sw: 3, count: 1, fire: true, mapOnly: 'tomb', arrive: [{ wander: 1 }], reward: [{ gd: 3 }, { uncurse: 1 }] },

    // 仕掛け（4枚）
    sekkan: { name: '開かずの石棺', type: 'device', cost: 4, count: 1, fire: true, mapOnly: 'tomb', reward: [{ gd: 6 }, { curse: 1 }] },
    kuyo: { name: '供養の灯明', type: 'device', cost: 3, count: 2, mapOnly: 'tomb', reward: [{ uncurse: 2 }] },
    hekiga: { name: '壁画の謎解き', type: 'device', cost: 3, count: 1, reward: [{ gd: 2 }, { cl: -2 }] },
  },
};
