// 拡張「歴戦の冒険者」（20枚）: ダンジョンの山札に混ぜる小さな拡張。
// 点が減る代わりに割安な札、追加の手番、手札の入れ替え、点のボーナスつきの札、列から好きな札を取る札、
// シャッフルで必ず山札の底に行き山札から出せる札、倒すとほかの全員が傷つく亡霊。
// この拡張の札は強いので、最初の列には並ばない（noStart）。
const cards = {
  // 点が減る代わりに割安
  kohei: { name: '傷だらけの古兵', type: 'card', cost: 3, count: 2, vp: -2, tags: ['companion'], play: [{ sw: 2 }, { sk: 2 }] },
  saifu: { name: '呪われた財布', type: 'card', cost: 2, count: 2, vp: -2, play: [{ sk: 3 }, { bt: 1 }] },
  seiyaku: { name: '血の誓約', type: 'card', cost: 4, count: 1, vp: -3, fire: true, play: [{ sk: 3 }, { sw: 2 }, { bt: 1 }] },
  kabuto: { name: '豪傑の兜', type: 'card', cost: 5, count: 1, vp: -2, tags: ['weapon'], play: [{ sw: 3 }, { bt: 1 }, { cl: -1 }] },
  // 追加の手番
  kan: { name: '歴戦の勘', type: 'card', cost: 8, count: 1, fire: true, play: [{ sk: 1 }, { extraTurn: 1 }] },
  // 手札の入れ替え
  neri: { name: '作戦の練り直し', type: 'card', cost: 3, count: 2, play: [{ sk: 1 }, { cl: 1 }, { cycle: 1 }] },
  // 点のボーナス
  aibo: { name: '古参の相棒', type: 'card', cost: 5, count: 1, tags: ['companion'], play: [{ sk: 2 }, { sw: 1 }], vpRule: { per: 'tag:companion', vp: 2, when: 'escaped' } },
  kanteishi: { name: '宝の鑑定士', type: 'card', cost: 5, count: 1, tags: ['companion'], play: [{ sk: 2 }], vpRule: { per: 'tag:gem', vp: 1 } },
  kinen: { name: '記念の短剣', type: 'card', cost: 4, count: 1, tags: ['weapon'], play: [{ sw: 2 }], vpRule: { per: 'artifact', vp: 4, when: 'escaped' } },
  hata: { name: '名声の旗', type: 'card', cost: 4, count: 1, play: [{ sk: 2 }], vpRule: { if: 'escaped', vp: 5 } },
  // 列から好きな札を取る
  daitozoku: { name: '引退した大盗賊', type: 'card', cost: 7, count: 1, tags: ['companion'], play: [{ takeRow: 1 }] },
  // 山札の底に行き、山札から出せる
  nagagutsu: { name: '履き慣れた長靴', type: 'card', cost: 3, count: 2, bottom: true, play: [{ bt: 1 }] },
  furutoishi: { name: '古びた砥石', type: 'card', cost: 3, count: 1, bottom: true, play: [{ sw: 2 }, { cl: 1 }] },
  // 倒すとほかの全員が傷つく亡霊
  urami: { name: '怨みの亡霊', type: 'monster', sw: 3, count: 2, reward: [{ gd: 3 }, { othersDmg: 1 }] },
  boreikishi: { name: '亡霊騎士', type: 'monster', sw: 5, count: 1, fire: true, reward: [{ gd: 5 }, { sk: 1 }, { bt: 1 }, { othersDmg: 1 }] },
};
for (const c of Object.values(cards)) c.noStart = true;

export default {
  id: 'veteran',
  name: '拡張「歴戦の冒険者」',
  desc: '点が減るが強い札、追加の手番、山札の底から出せる札、倒すとほかの全員が傷つく亡霊など20枚',
  cards,
};
