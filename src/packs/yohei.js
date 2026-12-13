// 小拡張「傭兵団の契約」（20枚）: 雇って率いる。
// 雇う（hire: 列の怪物を剣で倒す代わりに金貨を払い、その「雇われ面」の仲間を捨て札に入れる）、
// 給金（upkeep: 自分の山札をシャッフルするたび、この札ごとに金貨を払う。足りなければ、払う札を本人が選び、残りは除外）、
// 号令（echo: この手番で次に出す仲間の効果をもう一度起こす）。
const cards = {
  yoheikenshi: { name: '傭兵の剣士', type: 'card', cost: 3, count: 2, upkeep: 1, tags: ['companion'], play: [{ sw: 2 }, { sk: 2 }] },
  jusoyohei: { name: '重装の傭兵', type: 'card', cost: 5, count: 1, upkeep: 1, tags: ['companion'], play: [{ sw: 3 }, { heal: 1 }] },
  yoheitaicho: { name: '傭兵団の団長', type: 'card', cost: 6, count: 1, upkeep: 2, tags: ['companion'], play: [{ sk: 2 }, { sw: 2 }, { echo: 1 }] },
  shingundaiko: { name: '進軍の太鼓', type: 'card', cost: 3, count: 2, tags: ['weapon'], play: [{ bt: 1 }, { cl: 1 }, { echo: 1 }] },
  gunki: { name: '傭兵団の軍旗', type: 'card', cost: 3, count: 1, play: [{ sk: 2 }, { cl: 1 }, { echo: 1 }] },
  keiyakutaba: { name: '契約書の束', type: 'card', cost: 4, count: 1, vp: -1, play: [{ gd: 3 }] },
  sekkoyohei: { name: '斥候の傭兵', type: 'card', cost: 3, count: 2, upkeep: 1, tags: ['companion'], play: [{ bt: 2 }, { sk: 1 }, { cl: -1 }] },
  maekin: { name: '前金の袋', type: 'card', cost: 2, count: 2, play: [{ gd: 2 }] },
  taimai: { name: '大枚の約束', type: 'card', cost: 6, count: 2, fire: true, play: [{ gd: 4 }, { sk: 2 }] },
  yoheisakaba: { name: '傭兵の酒場', type: 'card', cost: 4, count: 1, upkeep: 1, play: [{ sk: 2 }, { draw: 1 }, { gd: 1 }] },
  kyuryobi: { name: '給料日', type: 'card', cost: 3, count: 2, play: [{ gd: 1 }, { sk: 2 }, { payday: 1 }] },
  sanzoku: { name: '山賊の群れ', type: 'monster', sw: 3, count: 1, hire: { gold: 2, as: 'sanzokuagari' }, reward: [{ gd: 3 }] },
  haguretoroll: { name: 'はぐれトロル', type: 'monster', sw: 5, count: 1, fire: true, hire: { gold: 5, as: 'yojintoroll' }, reward: [{ gd: 5 }] },
  tozokuyumi: { name: '盗賊の弓手', type: 'monster', sw: 2, count: 1, hire: { gold: 1, as: 'yatoiyumite' }, reward: [{ gd: 2 }] },
  // 雇われ面（山札には入らない。雇ったときだけ手に入る）
  sanzokuagari: { name: '山賊上がり', type: 'card', cost: 4, hired: true, upkeep: 1, tags: ['companion'], play: [{ sw: 2 }, { bt: 1 }] },
  yojintoroll: { name: '用心棒トロル', type: 'card', cost: 6, hired: true, upkeep: 2, tags: ['companion'], play: [{ sw: 4 }, { cl: 1 }] },
  yatoiyumite: { name: '雇われ弓手', type: 'card', cost: 3, hired: true, tags: ['companion'], play: [{ sw: 1 }, { sk: 1 }] },
};
for (const c of Object.values(cards)) c.noStart = true;

export default {
  id: 'yohei',
  name: '拡張「傭兵団の契約」',
  desc: '【テスト中】20枚の小拡張。列の怪物を金貨で雇って仲間にする、シャッフルのたびに払う給金、次の仲間の効果を2回にする号令。',
  cards,
};
