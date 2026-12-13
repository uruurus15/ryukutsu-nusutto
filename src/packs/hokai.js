// 小拡張「崩れゆく竜窟」（20枚）: 地図を変える。
// 崩落（collapse: いる部屋の通路を1本ふさぐ。どの部屋も行き来できるままの通路だけ。ふさいだ人に2点）、
// 抜け穴（dig: いる部屋から壁（通路で囲まれた面）ひとつ向こうの部屋へ新しい通路を掘る。以後みんなが足1で通れる）、
// 秘宝が転がる（shift: 2歩以内の取られていない秘宝を選び、隣の空いた部屋のうち選んだ部屋へ動かす）。
// ランダムの崩落（collapseRand: ダンジョンのどこかの通路をくじでふさぐ。ふさいだ人に1本2点）・ランダムの抜け穴（digRand）。
const cards = {
  kuzushiyaku: { name: '崩しの火薬', type: 'card', cost: 3, count: 2, play: [{ sk: 1 }, { cl: 1 }, { collapse: 1 }] },
  hokaishirase: { name: '崩落の知らせ', type: 'device', cost: 3, count: 1, fire: true, reward: [{ bt: 2 }, { collapseRand: 1 }] },
  anahori: { name: '穴掘りのつるはし', type: 'card', cost: 4, count: 2, tags: ['weapon'], play: [{ sw: 1 }, { dig: 1 }] },
  horishi: { name: '地底の掘り師', type: 'card', cost: 5, count: 1, tags: ['companion'], play: [{ sk: 2 }, { bt: 1 }, { dig: 1 }] },
  korogaru: { name: '転がる秘宝', type: 'card', cost: 3, count: 2, play: [{ bt: 1 }, { shift: 1 }] },
  jinari: { name: '竜窟の地鳴り', type: 'device', cost: 4, count: 1, reward: [{ bt: 2 }, { shift: 1 }, { collapseRand: 1 }] },
  rakubansei: { name: '落盤の生き残り', type: 'card', cost: 4, count: 2, tags: ['companion'], play: [{ heal: 1 }, { bt: 1 }, { sk: 1 }] },
  nukeanachizu: { name: '抜け穴の地図', type: 'card', cost: 4, count: 1, vp: -1, play: [{ bt: 2 }, { dig: 1 }] },
  kuzuretenjo: { name: '崩れた天井', type: 'card', cost: 1, count: 2, play: [{ cl: -2 }, { sk: 1 }] },
  iwahakobi: { name: '岩運び', type: 'card', cost: 3, count: 2, tags: ['companion'], play: [{ sw: 1 }, { bt: 1 }, { sk: 1 }] },
  daihokai: { name: '大崩落', type: 'device', cost: 5, count: 1, fire: true, reward: [{ bt: 3 }, { sk: 2 }, { collapseRand: 2 }] },
  iwakurai: { name: '岩喰らいの虫', type: 'monster', sw: 3, count: 2, reward: [{ gd: 2 }, { digRand: 1 }] },
  kuzurenonushi: { name: '崩れの主', type: 'monster', sw: 5, count: 1, fire: true, reward: [{ gd: 4 }, { shift: 1 }, { collapse: 1 }] },
};
for (const c of Object.values(cards)) c.noStart = true;

export default {
  id: 'hokai',
  name: '拡張「崩れゆく竜窟」',
  desc: '20枚の小拡張。通路をふさぐ崩落（ふさいだ人に2点）、壁ひとつ向こうの部屋へ新しい通路を掘る抜け穴、秘宝を隣の部屋へ転がす札。',
  secrets: { small: [{ id: 'rubble', name: '崩落の手柄', count: 0, vp: 2, bonusOnly: true }] },
  cards,
};
