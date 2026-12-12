// 拡張「剣と牙の坑道」: 剣を重視した拡張。地図「牙の坑道」を選ぶと必ず入り、ダンジョンの山札（100枚）がこの拡張の100枚に入れ替わる。
// 山札の内訳は基本と同じ: 普通の札74（宝石10・仲間16）、怪物19、装置7。竜の紋章22枚・危険3枚・深層だけ3枚。
// ねらい: 武器（tags: weapon）と仲間（companion）のつながりでコンボを組む。強いが代償のある札（ほかの人が1枚引く・手番の終わりに竜が火を吐く）。
// 地図「牙の坑道」の仕掛け: 剣の祭壇（剣2を払って3つから1つ選ぶ）、剣の門（剣3がないと通れない。剣は減らない）。
// どの地図でも: 常設に「深層の岩喰い鬼」（深層でだけ戦える、剣3で金貨3）、最初のデッキの忍び足1枚が短刀（剣1）になる。
export default {
  id: 'blade',
  name: '拡張「剣と牙の坑道」',
  desc: '基本マップよりも戦闘力が求められる。',

  rules: { altarSw: 2, medalVp: 5, bladeGate: 3 },

  // 常設に足す（基本の常設はそのまま）
  reserveAdd: [{ card: 'iwaoni', count: 99 }],
  // 最初のデッキ: 忍び足1枚 → 短刀
  starterSwap: [['shinobi', 'tanto', 1]],

  secrets: {
    small: [{ id: 'medal', name: '剣聖の勲章', count: 0, vp: 5, bonusOnly: true }],
  },

  cards: {
    tanto: { name: '短刀', type: 'card', cost: 0, starter: true, tags: ['weapon'], play: [{ sw: 1 }] },
    iwaoni: { name: '深層の岩喰い鬼', type: 'monster', sw: 3, reserve: true, deepOnly: true, reward: [{ gd: 3 }] },

    // ---- 普通の札（48枚） ----
    togi: { name: '研ぎ石', type: 'card', cost: 2, count: 3, play: [{ sk: 2 }, { cl: 2 }, { if: 'weapon', then: [{ sw: 2 }] }] },
    tekko: { name: '鉄の手甲', type: 'card', cost: 3, count: 3, tags: ['weapon'], play: [{ sw: 2 }, { cl: -1 }, { if: 'weapon', then: [{ sk: 1 }] }] },
    soken: { name: '双剣', type: 'card', cost: 4, count: 3, tags: ['weapon'], play: [{ sw: 3 }, { if: 'weapon', then: [{ sw: 1 }] }] },
    nageono: { name: '投げ斧', type: 'card', cost: 3, count: 3, tags: ['weapon'], play: [{ sw: 1 }, { bt: 1 }, { sk: 1 }, { if: 'weapon', then: [{ cl: -2 }] }] },
    katabira: { name: '鎖帷子', type: 'card', cost: 4, count: 2, play: [{ heal: 1 }, { sk: 2 }, { per: { tag: 'weapon', ops: [{ cl: -1 }] } }] },
    kenbu: { name: '剣舞', type: 'card', cost: 5, count: 2, play: [{ sw: 2 }, { sk: 1 }, { per: { tag: 'weapon', ops: [{ sk: 1 }] } }] },
    taiko: { name: '戦太鼓', type: 'card', cost: 4, count: 2, fire: true, play: [{ sw: 1 }, { sk: 1 }, { per: { tag: 'companion', ops: [{ sw: 1 }, { sk: 1 }] } }] },
    ro: { name: '鍛冶場の炉', type: 'card', cost: 5, count: 1, play: [{ sk: 2 }, { sw: 1 }, { per: { tag: 'weapon', ops: [{ gd: 1 }] } }] },
    ikki: { name: '一騎当千', type: 'card', cost: 6, count: 1, fire: true, tags: ['weapon'], play: [{ sw: 4 }, { cl: -1 }, { if: 'weapon', then: [{ sw: 2 }] }] },
    ryugoroshi: { name: '竜殺しの大剣', type: 'card', cost: 6, count: 1, fire: true, tags: ['weapon'], play: [{ sw: 6 }, { bt: 1 }, { endFire: 1 }] },
    kyosen: { name: '狂戦士の秘薬', type: 'card', cost: 4, count: 2, play: [{ sw: 3 }, { bt: 2 }, { sk: 1 }, { endFire: 1 }] },
    gunshi: { name: '軍師の書', type: 'card', cost: 7, count: 1, play: [{ draw: 3 }] },
    utage: { name: '大盤振る舞いの宴', type: 'card', cost: 4, count: 2, play: [{ sk: 4 }, { bt: 1 }, { othersDraw: 1 }] },
    iwaizake: { name: '祝い酒', type: 'card', cost: 3, count: 2, play: [{ sw: 2 }, { sk: 2 }, { othersDraw: 1 }] },
    kenjutsu: { name: '剣術指南書', type: 'card', cost: 5, count: 1, play: [{ draw: 2 }, { cl: -1 }, { if: 'weapon', then: [{ sw: 2 }] }] },
    hanomichi: { name: '刃の抜け道', type: 'card', cost: 4, count: 2, play: [{ bt: 2 }, { sk: 1 }, { cl: 1 }, { if: 'weapon', then: [{ cl: -2 }] }] },
    kakushizaya: { name: '隠し鞘', type: 'card', cost: 2, count: 2, play: [{ cl: -2 }, { bt: 1 }, { if: 'weapon', then: [{ sk: 2 }] }] },
    tsuchi: { name: '骨砕きの槌', type: 'card', cost: 5, count: 2, fire: true, tags: ['weapon'], play: [{ sw: 3 }, { cl: -1 }, { if: 'companion', then: [{ sw: 1 }, { sk: 1 }] }] },
    senri: { name: '戦利品袋', type: 'card', cost: 4, count: 2, play: [{ gd: 2 }, { sk: 1 }, { per: { tag: 'weapon', ops: [{ gd: 1 }] } }] },
    tanso: { name: '斥候の短槍', type: 'card', cost: 3, count: 2, tags: ['weapon'], play: [{ sw: 1 }, { bt: 1 }, { sk: 1 }, { if: 'companion', then: [{ sk: 1 }, { cl: -1 }] }] },
    ketto: { name: '決闘の作法', type: 'card', cost: 3, count: 2, play: [{ sw: 2 }, { sk: 1 }, { if: 'weapon', then: [{ draw: 1 }] }] },
    hoko: { name: '鬨の声', type: 'card', cost: 2, count: 1, play: [{ sw: 3 }, { cl: 3 }] },
    kesshi: { name: '決死の突撃', type: 'card', cost: 4, count: 1, tags: ['weapon'], play: [{ sw: 4 }, { bt: 1 }, { dmg: 1 }] },
    maken: { name: '魔剣', type: 'card', cost: 7, count: 1, fire: true, tags: ['weapon'], play: [{ sw: 3 }, { sk: 3 }, { draw: 1 }, { endFire: 1 }] },
    takibi: { name: '野営の焚き火', type: 'card', cost: 3, count: 2, play: [{ heal: 1 }, { sk: 1 }, { cl: -1 }] },
    teitetsu: { name: '早馬の蹄鉄', type: 'card', cost: 4, count: 2, play: [{ bt: 2 }, { sk: 1 }] },

    // ---- 仲間（16枚） ----
    kenshi: { name: '流れの剣士', type: 'card', cost: 4, count: 2, tags: ['companion', 'weapon'], play: [{ sw: 2 }, { sk: 1 }, { if: 'companion', then: [{ sw: 1 }, { cl: -1 }] }] },
    oyakata: { name: '鍛冶屋の親方', type: 'card', cost: 5, count: 2, tags: ['companion'], play: [{ sk: 3 }, { per: { tag: 'weapon', ops: [{ sw: 1 }] } }] },
    sakaba: { name: '酒場の用心棒', type: 'card', cost: 3, count: 2, tags: ['companion'], play: [{ sw: 2 }, { sk: 1 }, { if: 'companion', then: [{ cl: -2 }] }] },
    gakudan: { name: '旅の楽団', type: 'card', cost: 5, count: 2, tags: ['companion'], play: [{ sk: 3 }, { per: { tag: 'companion', ops: [{ sk: 1 }] } }] },
    tatemochi: { name: '盾持ちの従者', type: 'card', cost: 3, count: 2, tags: ['companion'], play: [{ heal: 1 }, { sw: 1 }, { sk: 1 }, { if: 'weapon', then: [{ sk: 1 }] }] },
    kentoshi: { name: '剣闘士', type: 'card', cost: 6, count: 1, fire: true, tags: ['companion', 'weapon'], play: [{ sw: 3 }, { bt: 1 }, { if: 'companion', then: [{ draw: 1 }] }] },
    sekko: { name: '老練の斥候', type: 'card', cost: 4, count: 2, tags: ['companion'], play: [{ bt: 2 }, { cl: -1 }, { if: 'companion', then: [{ sk: 1 }] }] },
    dancho: { name: '傭兵団長', type: 'card', cost: 6, count: 1, fire: true, tags: ['companion'], play: [{ sk: 2 }, { sw: 1 }, { cl: -1 }, { per: { tag: 'companion', ops: [{ sw: 2 }] } }] },
    minarai: { name: '見習い騎士', type: 'card', cost: 1, count: 2, tags: ['companion'], play: [{ sw: 1 }, { if: 'companion', then: [{ sw: 1 }] }] },

    // ---- 宝石（10枚） ----
    chikogyoku: { name: '血の紅玉', type: 'card', cost: 5, count: 2, fire: true, tags: ['gem'], vp: 2, play: [{ sk: 1 }, { sw: 2 }] },
    tsukaishi: { name: '柄飾りの宝石', type: 'card', cost: 4, count: 2, tags: ['gem'], vp: 2, play: [{ sk: 2 }, { if: 'weapon', then: [{ sw: 1 }] }] },
    kinhai: { name: '闘士の金杯', type: 'card', cost: 6, count: 2, fire: true, tags: ['gem'], vp: 4, play: [{ sk: 1 }, { gd: 1 }] },
    kubikazari: { name: '竜鱗の首飾り', type: 'card', cost: 7, count: 1, fire: true, tags: ['gem'], vp: 5, play: [{ sk: 2 }, { if: 'weapon', then: [{ sw: 2 }] }] },
    kurogane: { name: '黒鉄の王冠', type: 'card', cost: 8, count: 1, fire: true, deepOnly: true, tags: ['gem'], vp: 7, play: [{ sk: 2 }, { sw: 2 }] },
    tessho: { name: '鉄晶石', type: 'card', cost: 3, count: 2, tags: ['gem'], vp: 2, play: [{ sw: 1 }, { cl: 1 }] },

    // ---- 怪物（19枚） ----
    nezumigun: { name: '坑道ネズミの群れ', type: 'monster', sw: 1, count: 3, reward: [{ gd: 1 }, { cl: -1 }] },
    ari: { name: '鉄喰い蟻', type: 'monster', sw: 2, count: 2, reward: [{ gd: 2 }] },
    kibaokami: { name: '牙の狼', type: 'monster', sw: 2, count: 2, danger: 1, reward: [{ gd: 2 }, { bt: 1 }] },
    kenrei: { name: '剣の亡霊', type: 'monster', sw: 3, count: 2, reward: [{ gd: 3 }, { sk: 1 }] },
    yoroi: { name: '鎧の番人', type: 'monster', sw: 4, count: 2, fire: true, reward: [{ gd: 4 }, { sk: 1 }] },
    soto: { name: '双頭の大蛇', type: 'monster', sw: 5, count: 1, fire: true, deepOnly: true, reward: [{ gd: 7 }, { heal: 1 }] },
    kyojin: { name: '坑道の巨人', type: 'monster', sw: 6, count: 1, fire: true, reward: [{ gd: 8 }] },
    hitokage: { name: '火吹きトカゲ', type: 'monster', sw: 3, count: 1, fire: true, danger: 1, reward: [{ gd: 3 }, { cl: -2 }] },
    kenkurai: { name: '剣喰らい', type: 'monster', sw: 4, count: 1, reward: [{ gd: 4 }, { trash: 1 }] },
    tozokugari: { name: '盗賊狩り', type: 'monster', sw: 3, count: 2, reward: [{ gd: 3 }, { othersCl: 2 }] },
    kuma: { name: '洞窟熊', type: 'monster', sw: 5, count: 1, fire: true, reward: [{ gd: 5 }, { heal: 2 }] },
    hosekikui: { name: '宝石喰い', type: 'monster', sw: 4, count: 1, deepOnly: true, reward: [{ gd: 6 }] },

    // ---- 装置（7枚） ----
    bukidana: { name: '武器棚', type: 'device', cost: 3, count: 2, reward: [{ sw: 3 }] },
    toshokane: { name: '闘技場の鐘', type: 'device', cost: 5, count: 1, fire: true, reward: [{ rage: -1 }, { gd: 2 }] },
    toishiguruma: { name: '古い砥石車', type: 'device', cost: 2, count: 2, reward: [{ trash: 1 }] },
    kassha: { name: '坑道の滑車', type: 'device', cost: 4, count: 1, reward: [{ tele: 1 }, { cl: -1 }] },
    taru: { name: '傷薬の樽', type: 'device', cost: 4, count: 1, reward: [{ heal: 3 }] },
  },
};
