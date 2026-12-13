// 小拡張「星詠みの塔」（20枚）: 先を読む。
// 星読み（scry: 自分の山札の上を見て、好きな札を捨て札にする。見た札は本人にだけ）、
// 塔の番人（deckGain: ダンジョンの山札の上を見て、コスト以下の札を1枚手に入れる）、星喰らい（takeRow free: 列の札を条件を無視してタダで）、
// 遅れて効く札（delay: 出した手番は何も起きず、次の自分の手番の始めに大きくなって効く）、
// 取り置き（hold: 列の札に印を置く。次の自分の手番の終わりまで、ほかの人は買えず、自分は1安く買える）。
const cards = {
  seizu: { name: '星図', type: 'card', cost: 1, count: 2, play: [{ sk: 1 }, { cl: 1 }, { scry: 3 }] },
  hoshiakari: { name: '星明かりの灯', type: 'card', cost: 3, count: 2, play: [{ sk: 1 }, { bt: 1 }, { scry: 2 }] },
  hoshimiko: { name: '星詠みの巫女', type: 'card', cost: 4, count: 1, vp: -1, tags: ['companion'], play: [{ sk: 2 }, { scry: 3 }, { draw: 1 }] },
  yogensuisho: { name: '予言の水晶球', type: 'device', cost: 3, count: 1, reward: [{ scry: 5 }, { draw: 2 }] },
  osozaki: { name: '遅咲きの種', type: 'card', cost: 3, count: 2, delay: [{ sk: 3 }, { bt: 1 }] },
  hoshimeguri: { name: '星の巡り', type: 'card', cost: 4, count: 1, vp: -1, delay: [{ sk: 3 }, { sw: 2 }, { bt: 1 }] },
  tokisuna: { name: '時の砂袋', type: 'card', cost: 3, count: 1, vp: -1, fire: true, delay: [{ draw: 3 }] },
  torioki: { name: '取り置きの札', type: 'card', cost: 1, count: 2, play: [{ sk: 1 }, { cl: 1 }, { hold: 1 }] },
  yoyakushonin: { name: '予約の商人', type: 'card', cost: 3, count: 1, tags: ['companion'], play: [{ sk: 2 }, { gd: 1 }, { cl: 1 }, { hold: 1 }] },
  boenkyo: { name: '塔の望遠鏡', type: 'card', cost: 3, count: 1, play: [{ bt: 1 }, { scry: 4 }, { hold: 1 }] },
  hoshifuri: { name: '星降りの夜', type: 'card', cost: 6, count: 1, vp: -2, delay: [{ sk: 4 }, { sw: 2 }, { bt: 2 }, { draw: 1 }] },
  senseitsue: { name: '占星術師の杖', type: 'card', cost: 3, count: 1, tags: ['weapon'], play: [{ sw: 2 }, { cl: 1 }, { scry: 2 }] },
  nagareboshi: { name: '流れ星のかけら', type: 'card', cost: 4, count: 2, fire: true, tags: ['gem'], vp: 4, play: [{ sk: 1 }] },
  tonoban: { name: '塔の番人', type: 'monster', sw: 4, count: 1, reward: [{ gd: 3 }, { deckGain: 5, gainMax: 5 }] },
  hoshikurai: { name: '星喰らい', type: 'monster', sw: 6, count: 1, fire: true, reward: [{ gd: 5 }, { takeRow: 1, free: 1 }] },
};
for (const c of Object.values(cards)) c.noStart = true;

export default {
  id: 'hoshiyomi',
  name: '拡張「星詠みの塔」',
  desc: '【テスト中】20枚の小拡張。自分の山札の上を見て捨て札にする星読み、次の手番に大きく効く札、列の札の取り置き。',
  cards,
};
