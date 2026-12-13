// 小拡張「星詠みの塔」（20枚）: 先を読む。
// 星読み（foresee: ダンジョンの山札の上を見て、好きな札を山札の底へ送る。見た札は本人にだけ）、
// 遅れて効く札（delay: 出した手番は何も起きず、次の自分の手番の始めに大きくなって効く）、
// 取り置き（hold: 列の札に印を置く。次の自分の手番の終わりまで、ほかの人は買えず、自分は1安く買える）。
const cards = {
  seizu: { name: '星図', type: 'card', cost: 2, count: 2, play: [{ sk: 1 }, { foresee: 3 }] },
  hoshiakari: { name: '星明かりの灯', type: 'card', cost: 3, count: 2, play: [{ sk: 1 }, { bt: 1 }, { foresee: 2 }] },
  hoshimiko: { name: '星詠みの巫女', type: 'card', cost: 5, count: 1, tags: ['companion'], play: [{ sk: 2 }, { draw: 1 }, { foresee: 3 }] },
  yogensuisho: { name: '予言の水晶球', type: 'card', cost: 6, count: 1, vp: -1, play: [{ draw: 2 }, { foresee: 5 }] },
  osozaki: { name: '遅咲きの種', type: 'card', cost: 3, count: 2, delay: [{ sk: 3 }, { bt: 1 }] },
  hoshimeguri: { name: '星の巡り', type: 'card', cost: 5, count: 1, delay: [{ sk: 3 }, { sw: 2 }, { bt: 1 }] },
  tokisuna: { name: '時の砂袋', type: 'card', cost: 4, count: 1, fire: true, delay: [{ draw: 3 }] },
  torioki: { name: '取り置きの札', type: 'card', cost: 2, count: 2, play: [{ sk: 1 }, { hold: 1 }] },
  yoyakushonin: { name: '予約の商人', type: 'card', cost: 4, count: 1, tags: ['companion'], play: [{ sk: 2 }, { gd: 1 }, { hold: 1 }] },
  boenkyo: { name: '塔の望遠鏡', type: 'card', cost: 3, count: 1, play: [{ bt: 1 }, { foresee: 4 }, { hold: 1 }] },
  hoshifuri: { name: '星降りの夜', type: 'card', cost: 7, count: 1, vp: -2, delay: [{ sk: 4 }, { sw: 2 }, { bt: 2 }, { draw: 1 }] },
  senseitsue: { name: '占星術師の杖', type: 'card', cost: 4, count: 1, tags: ['weapon'], play: [{ sw: 2 }, { foresee: 2 }] },
  nagareboshi: { name: '流れ星のかけら', type: 'card', cost: 5, count: 2, fire: true, tags: ['gem'], vp: 4, play: [{ sk: 1 }] },
  tonoban: { name: '塔の番人', type: 'monster', sw: 4, count: 1, reward: [{ gd: 3 }, { foresee: 5 }] },
  hoshikurai: { name: '星喰らい', type: 'monster', sw: 6, count: 1, fire: true, reward: [{ gd: 5 }, { hold: 1 }, { draw: 1 }] },
};
for (const c of Object.values(cards)) c.noStart = true;

export default {
  id: 'hoshiyomi',
  name: '拡張「星詠みの塔」',
  desc: '【テスト中】20枚の小拡張。ダンジョンの山札の上を見て底へ送る星読み、次の手番に大きく効く札、列の札の取り置き。',
  cards,
};
