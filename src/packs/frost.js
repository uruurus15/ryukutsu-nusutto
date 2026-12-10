// 見本の拡張パック「氷の回廊」
// 拡張の作り方の見本。cards を足すとダンジョンの山札に混ざる。maps を足すとロビーで選べる。
// rules を書くと基本の数値を上書きする（ここでは書かない）。新しい効果は DSL の組み合わせで作る。
export default {
  id: 'frost',
  name: '見本拡張「氷の回廊」',
  desc: '凍える深層の札を4種追加。拡張パックの作り方の見本です。',
  cards: {
    korinoya: { name: '氷の矢', type: 'card', cost: 4, count: 2, art: 'korinoya', tags: ['weapon'], play: [{ sw: 2 }, { cl: -1 }] },
    yukiotoko: { name: '雪男の子ども', type: 'monster', sw: 3, count: 2, fire: true, art: 'yukiotoko', reward: [{ gd: 2 }, { heal: 1 }] },
    hyoketsu: { name: '氷結の砂時計', type: 'device', cost: 5, count: 1, art: 'hyoketsu', reward: [{ rage: -1 }, { cl: -2 }] },
    shirokitsune: { name: '白狐の案内', type: 'card', cost: 5, count: 1, art: 'shirokitsune', tags: ['companion'], play: [{ bt: 2 }, { if: 'companion', then: [{ sk: 1 }] }] },
  },
};
