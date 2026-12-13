// 拡張「旅の仲間たち」（35枚）: ダンジョンの山札に足す拡張。地図なし（どの地図でも遊べる）。
// 新しい仕組み:
//   分かれ道 … 手に入れたとき（怪物は倒したとき）、手に入れた人が選択肢を1つ選ぶ（acquire / reward の choose）。
//   にぎやかな札 … 物音が大きい代わりに、値段のわりに強い札。
//   react … ほかの人の手番に、手札にあれば自動で出る札（出たら捨て札へ。次の手番の手札が1枚減る）。
//            on: 'attack' … 竜の襲撃の直前（物音が袋に入った後）／ on: 'artifact' … ほかの人が秘宝を取ったとき
export default {
  id: 'party',
  name: '拡張「旅の仲間たち」',
  desc: '【テスト中】35枚（どれも1枚ずつ）。手に入れたときに選ぶ「分かれ道」、ほかの人の手番に手札から飛び出す「かけつけ」、物音は大きいが強い「にぎやかな札」。',
  cards: {
    // ---- かけつけ（竜の襲撃） ----
    migawari: { name: '身代わりの藁人形', type: 'card', cost: 2, count: 1, play: [{ sk: 1 }], react: { on: 'attack', ops: [{ bagBack: 2 }] } },
    yomihari: { name: '夜の見張り役', type: 'card', cost: 3, count: 1, tags: ['companion'], play: [{ sw: 1 }, { sk: 1 }], react: { on: 'attack', ops: [{ bagBack: 1 }, { heal: 1 }] } },
    kabau: { name: 'かばう大盾', type: 'card', cost: 4, count: 1, tags: ['weapon'], play: [{ sw: 2 }, { cl: -1 }], react: { on: 'attack', ops: [{ bagBack: 2 }] } },
    moriuta: { name: '旅の守り歌', type: 'card', cost: 3, count: 1, play: [{ sk: 1 }, { cl: -2 }], react: { on: 'attack', ops: [{ bagBack: 1 }] } },
    kenkyaku: { name: '流れの剣客', type: 'card', cost: 4, count: 1, tags: ['companion'], play: [{ sw: 2 }, { sk: 1 }], react: { on: 'attack', ops: [{ heal: 1 }] } },
    // ---- かけつけ（ほかの人が秘宝を取った） ----
    tsuiseki: { name: '抜け目ない追跡者', type: 'card', cost: 4, count: 1, tags: ['companion'], play: [{ bt: 1 }, { sk: 1 }], react: { on: 'artifact', ops: [{ gd: 2 }, { draw: 1 }] } },
    hachimaki: { name: '負けん気の鉢巻', type: 'card', cost: 3, count: 1, play: [{ sk: 1 }, { bt: 1 }], react: { on: 'artifact', ops: [{ draw: 2 }] } },
    // ---- 分かれ道（手に入れたとき・倒したときに選ぶ） ----
    dohyo: { name: '分かれ道の道標', type: 'card', cost: 3, count: 1, play: [{ sk: 1 }, { bt: 1 }, { gd: 1 }], acquire: [{ choose: [[{ gd: 2 }], [{ heal: 1 }]] }] },
    gyosho: { name: '旅の行商人', type: 'card', cost: 4, count: 1, tags: ['companion'], play: [{ sk: 2 }, { gd: 1 }], acquire: [{ choose: [[{ gd: 1 }], [{ draw: 1 }]] }] },
    kagaribi: { name: '篝火の宴', type: 'card', cost: 5, count: 1, play: [{ sk: 2 }, { heal: 1 }, { cl: -1 }], acquire: [{ choose: [[{ heal: 1 }], [{ cl: -2 }]] }] },
    yokiginyu: { name: '陽気な吟遊詩人', type: 'card', cost: 3, count: 1, tags: ['companion'], play: [{ sk: 1 }, { draw: 1 }], acquire: [{ choose: [[{ cl: -1 }], [{ gd: 1 }]] }] },
    kiri: { name: '迷いの霧', type: 'card', cost: 4, count: 1, fire: true, play: [{ bt: 2 }, { cl: -1 }], acquire: [{ choose: [[{ cl: 1 }, { gd: 3 }], []] }] },
    sekihi: { name: '予言の石碑', type: 'card', cost: 6, count: 1, tags: ['gem'], vp: 4, play: [{ sk: 2 }], acquire: [{ choose: [[{ gd: 2 }], [{ bagBack: 2 }]] }] },
    oogarasu: { name: '大鴉の群れ', type: 'monster', sw: 2, count: 1, reward: [{ gd: 2 }, { cl: -1 }, { othersCl: 2 }] },
    doukutsuguma: { name: '洞窟の大熊', type: 'monster', sw: 4, count: 1, fire: true, reward: [{ gd: 4 }, { heal: 1 }, { choose: [[{ heal: 1 }], [{ gd: 1 }]] }] },
    // ---- 仲間 ----
    ikkotaicho: { name: '一行の隊長', type: 'card', cost: 6, count: 1, tags: ['companion'], play: [{ sk: 2 }, { sw: 1 }, { bt: 1 }], vpRule: { per: 'tag:companion', every: 1, vp: 1 } },
    ryoshi: { name: '腕利きの猟師', type: 'card', cost: 5, count: 1, tags: ['companion'], play: [{ sw: 2 }, { bt: 1 }, { sk: 1 }] },
    kizuna: { name: '絆の首飾り', type: 'card', cost: 4, count: 1, tags: ['gem'], vp: 2, play: [{ heal: 1 }, { cl: -1 }] },
    // ---- そのほか ----
    tegami: { name: '仲間からの手紙', type: 'card', cost: 3, count: 1, play: [{ draw: 1 }, { sk: 1 }] },
    hiroiya: { name: '目ざとい拾い屋', type: 'card', cost: 2, count: 1, play: [{ sk: 1 }, { gd: 1 }] },
    yato: { name: '夜盗の一団', type: 'monster', sw: 3, count: 1, reward: [{ gd: 3 }, { cl: -1 }] },
    // ---- にぎやかな札（物音は大きいが、値段のわりに強い） ----
    taikomochi: { name: '太鼓持ちの道化', type: 'card', cost: 2, count: 1, tags: ['companion'], play: [{ sk: 2 }, { cl: 2 }] },
    bakuchiku: { name: '爆竹の束', type: 'card', cost: 2, count: 1, play: [{ sw: 2 }, { bt: 1 }, { cl: 2 }] },
    kajiminarai: { name: '騒がしい鍛冶見習い', type: 'card', cost: 3, count: 1, tags: ['companion'], play: [{ sw: 2 }, { sk: 2 }, { cl: 2 }] },
    oogoe: { name: '大声の道案内', type: 'card', cost: 3, count: 1, tags: ['companion'], play: [{ bt: 2 }, { sk: 2 }, { cl: 2 }] },
    hoeruken: { name: '吠える猟犬', type: 'card', cost: 3, count: 1, tags: ['companion'], play: [{ sw: 1 }, { bt: 1 }, { draw: 1 }, { cl: 2 }] },
    rappa: { name: 'ラッパ吹きの斥候', type: 'card', cost: 3, count: 1, tags: ['companion'], play: [{ bt: 2 }, { draw: 1 }, { cl: 2 }] },
    yoidore: { name: '酔いどれの用心棒', type: 'card', cost: 4, count: 1, tags: ['companion'], play: [{ sw: 3 }, { sk: 2 }, { cl: 3 }] },
    oonabe: { name: '宴会の大鍋', type: 'card', cost: 4, count: 1, play: [{ heal: 2 }, { gd: 2 }, { sk: 1 }, { cl: 3 }] },
    dora: { name: '打ち鳴らす銅鑼', type: 'card', cost: 4, count: 1, play: [{ draw: 2 }, { sk: 1 }, { cl: 3 }] },
    nimotsu: { name: '力自慢の荷運び', type: 'card', cost: 5, count: 1, tags: ['companion'], play: [{ sk: 3 }, { sw: 2 }, { bt: 1 }, { cl: 3 }] },
    koshin: { name: '鳴り物入りの行進', type: 'card', cost: 5, count: 1, play: [{ bt: 3 }, { sk: 3 }, { cl: 3 }] },
    hanabi: { name: '祝いの花火', type: 'card', cost: 5, count: 1, fire: true, play: [{ gd: 4 }, { sk: 2 }, { cl: 3 }] },
    onoya: { name: '豪快な斧使い', type: 'card', cost: 6, count: 1, tags: ['companion', 'weapon'], play: [{ sw: 4 }, { sk: 2 }, { bt: 1 }, { cl: 3 }] },
    ichiza: { name: '歌って踊る一座', type: 'card', cost: 6, count: 1, fire: true, tags: ['companion'], play: [{ sk: 4 }, { gd: 2 }, { draw: 1 }, { cl: 4 }] },
  },
};
