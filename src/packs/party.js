// 拡張「旅の仲間たち」（35枚）: ダンジョンの山札に足す拡張。地図なし（どの地図でも遊べる）。
// 新しい仕組みは2つ:
//   vote  … 札が列に現れたとき、ダンジョンにいる全員が（いまの手番の人から順に）選択肢を1つずつ選ぶ。
//            選択肢はその人だけに効く（金・回復・物音・手札を引く・竜の袋の玉を戻す・ダメージ）。
//   react … ほかの人の手番に、手札にあれば自動で出る札（出たら捨て札へ。次の手番の手札が1枚減る）。
//            on: 'attack' … 竜の襲撃の直前（物音が袋に入った後）／ on: 'artifact' … ほかの人が秘宝を取ったとき
export default {
  id: 'party',
  name: '拡張「旅の仲間たち」',
  desc: '【テスト中】35枚。札が現れると全員が選ぶ「分かれ道」と、ほかの人の手番に手札から飛び出す「かけつけ」の札。',
  cards: {
    // ---- かけつけ（竜の襲撃） ----
    migawari: { name: '身代わりの藁人形', type: 'card', cost: 2, count: 3, play: [{ sk: 1 }], react: { on: 'attack', ops: [{ bagBack: 2 }] } },
    yomihari: { name: '夜の見張り役', type: 'card', cost: 3, count: 2, tags: ['companion'], play: [{ sw: 1 }, { sk: 1 }], react: { on: 'attack', ops: [{ bagBack: 1 }, { heal: 1 }] } },
    kabau: { name: 'かばう大盾', type: 'card', cost: 4, count: 1, tags: ['weapon'], play: [{ sw: 2 }, { cl: -1 }], react: { on: 'attack', ops: [{ bagBack: 2 }] } },
    moriuta: { name: '旅の守り歌', type: 'card', cost: 3, count: 2, play: [{ sk: 1 }, { cl: -2 }], react: { on: 'attack', ops: [{ bagBack: 1 }] } },
    kenkyaku: { name: '流れの剣客', type: 'card', cost: 4, count: 2, tags: ['companion'], play: [{ sw: 2 }, { sk: 1 }], react: { on: 'attack', ops: [{ heal: 1 }] } },
    // ---- かけつけ（ほかの人が秘宝を取った） ----
    tsuiseki: { name: '抜け目ない追跡者', type: 'card', cost: 4, count: 2, tags: ['companion'], play: [{ bt: 1 }, { sk: 1 }], react: { on: 'artifact', ops: [{ gd: 2 }, { draw: 1 }] } },
    hachimaki: { name: '負けん気の鉢巻', type: 'card', cost: 3, count: 2, play: [{ sk: 1 }, { bt: 1 }], react: { on: 'artifact', ops: [{ draw: 1 }] } },
    // ---- 分かれ道（現れたとき全員が選ぶ） ----
    dohyo: { name: '分かれ道の道標', type: 'card', cost: 3, count: 2, play: [{ sk: 1 }, { bt: 1 }, { gd: 1 }], vote: [[{ gd: 2 }], [{ heal: 1 }]] },
    gyosho: { name: '旅の行商人', type: 'card', cost: 4, count: 2, tags: ['companion'], play: [{ sk: 2 }, { gd: 1 }], vote: [[{ gd: 1 }], [{ draw: 1 }]] },
    kagaribi: { name: '篝火の宴', type: 'card', cost: 5, count: 1, play: [{ sk: 2 }, { heal: 1 }, { cl: -1 }], vote: [[{ heal: 1 }], [{ cl: -2 }]] },
    yokiginyu: { name: '陽気な吟遊詩人', type: 'card', cost: 3, count: 2, tags: ['companion'], play: [{ sk: 1 }, { draw: 1 }], vote: [[{ cl: -1 }], [{ gd: 1 }]] },
    kiri: { name: '迷いの霧', type: 'card', cost: 4, count: 1, fire: true, play: [{ bt: 2 }, { cl: -1 }], vote: [[{ cl: 1 }, { gd: 3 }], []] },
    sekihi: { name: '予言の石碑', type: 'card', cost: 6, count: 1, tags: ['gem'], vp: 4, play: [{ sk: 2 }], vote: [[{ gd: 2 }], [{ bagBack: 2 }]] },
    oogarasu: { name: '大鴉の群れ', type: 'monster', sw: 2, count: 2, reward: [{ gd: 2 }, { cl: -1 }], vote: [[{ cl: 2 }], [{ dmg: 1 }]] },
    doukutsuguma: { name: '洞窟の大熊', type: 'monster', sw: 4, count: 1, fire: true, reward: [{ gd: 4 }, { heal: 1 }], vote: [[{ heal: 1 }], [{ gd: 1 }]] },
    // ---- 仲間 ----
    ikkotaicho: { name: '一行の隊長', type: 'card', cost: 6, count: 1, tags: ['companion'], play: [{ sk: 2 }, { sw: 1 }, { bt: 1 }], vpRule: { per: 'tag:companion', every: 1, vp: 1 } },
    ryoshi: { name: '腕利きの猟師', type: 'card', cost: 5, count: 1, tags: ['companion'], play: [{ sw: 2 }, { bt: 1 }, { sk: 1 }] },
    kizuna: { name: '絆の首飾り', type: 'card', cost: 4, count: 1, tags: ['gem'], vp: 2, play: [{ heal: 1 }, { cl: -1 }] },
    // ---- そのほか ----
    tegami: { name: '仲間からの手紙', type: 'card', cost: 3, count: 2, play: [{ draw: 1 }, { sk: 1 }] },
    hiroiya: { name: '目ざとい拾い屋', type: 'card', cost: 2, count: 2, play: [{ sk: 1 }, { gd: 1 }] },
    yato: { name: '夜盗の一団', type: 'monster', sw: 3, count: 2, reward: [{ gd: 3 }, { cl: -1 }] },
  },
};
