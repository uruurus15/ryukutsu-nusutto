// 小拡張「竜狩りの誓い」（20枚）: 竜そのものと戦う。
// 竜に傷を付ける（wound: 襲撃で引く玉が全員ぶん減り、終わりに傷の多い順に点）、
// 竜鱗（scale: 手番中いつでも技・剣・足のどれか1に替えられる持ち越しの資源。終わりに1枚1点）、
// 帰還の時（onEscape: 脱出に成功した瞬間、デッキにあるこの札の効果が1回ずつ起きる。竜の襲撃は脱出したあとに起きる）。
const cards = {
  ryusou: { name: '竜狩りの槍', type: 'card', cost: 3, count: 2, tags: ['weapon'], play: [{ sw: 2 }, { wound: 1 }] },
  ryuzan: { name: '竜斬りの大剣', type: 'card', cost: 6, count: 1, fire: true, tags: ['weapon'], play: [{ sw: 3 }, { wound: 2 }, { skPerScale: 1 }] },
  urokohagi: { name: '鱗はがしの小刀', type: 'card', cost: 2, count: 2, tags: ['weapon'], play: [{ sw: 1 }, { scale: 1 }] },
  ryurinyoroi: { name: '竜鱗の鎧', type: 'card', cost: 5, count: 1, vp: -1, play: [{ heal: 1 }, { scale: 2 }, { cl: -1 }, { bagBack: 1 }] },
  chikaisho: { name: '竜狩りの誓約書', type: 'card', cost: 3, count: 1, vp: -2, play: [{ sk: 2 }, { wound: 1 }] },
  ryoryushi: { name: '猟竜師', type: 'card', cost: 4, count: 2, tags: ['companion'], play: [{ sk: 2 }, { sw: 1 }, { scale: 1 }] },
  sumitorizu: { name: '竜の巣の見取り図', type: 'card', cost: 3, count: 1, play: [{ bt: 2 }, { sk: 1 }, { endFire: 1 }] },
  tsunobue: { name: '凱旋の角笛', type: 'card', cost: 3, count: 2, play: [{ sk: 2 }], onEscape: [{ tok: 'horn' }, { dragonAttack: 1 }] },
  kikan: { name: '英雄の帰還', type: 'card', cost: 6, count: 1, bottom: true, play: [{ sk: 2 }, { bt: 1 }], onEscape: [{ glory: 1 }] },
  ikinobi: { name: '生き延びた証', type: 'card', cost: 2, count: 1, vp: -3, play: [{ bt: 1 }, { scale: 2 }] },
  urokoshonin: { name: '竜鱗の取引人', type: 'card', cost: 3, count: 1, tags: ['companion'], play: [{ sk: 1 }, { gd: 2 }, { scale: 1 }] },
  kesshiichigeki: { name: '決死の一撃', type: 'card', cost: 5, count: 1, vp: -1, fire: true, play: [{ sw: 4 }, { wound: 1 }] },
  okimiyage: { name: '置き土産の罠', type: 'card', cost: 3, count: 1, play: [{ sk: 2 }], onEscape: [{ othersDmg: 1 }] },
  yotai: { name: '竜の幼体', type: 'monster', sw: 3, count: 2, reward: [{ rage: 1 }, { gd: 2 }, { scale: 1 }] },
  ryukage: { name: '竜の影', type: 'monster', sw: 5, count: 1, fire: true, reward: [{ wound: 2 }, { scale: 2 }] },
};
for (const c of Object.values(cards)) c.noStart = true;

export default {
  id: 'ryugari',
  name: '拡張「竜狩りの誓い」',
  desc: '20枚の小拡張。竜に傷を付けて襲撃を弱める（傷の多い順に点）、技・剣・足に化ける竜鱗、脱出に成功したときに効く札。',
  secrets: { small: [{ id: 'glory', name: '英雄の凱旋', count: 0, vp: 5, bonusOnly: true }, { id: 'horn', name: '凱旋の響き', count: 0, vp: 3, bonusOnly: true }] },
  cards,
};
