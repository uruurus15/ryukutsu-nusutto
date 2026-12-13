// 小拡張「影の盗賊ギルド」（20枚）: 人から盗む。
// 金を盗む（steal: 同じ部屋か隣の部屋の人から。いなければ金のいちばん多い人から1つ少なく）、
// 予告状（mark: 秘宝の部屋に自分の予告状を置く。自分で取れば+7点、ほかの人が入ると物音+2）、
// 隠し金庫（stash: 手札のこの札を出す代わりに伏せて残し、終わりに点）。
const cards = {
  surinoyubi: { name: 'すりの指先', type: 'card', cost: 3, count: 2, play: [{ sk: 1 }, { steal: 2 }] },
  kagegashira: { name: '影の頭目', type: 'card', cost: 6, count: 1, vp: -2, tags: ['companion'], play: [{ sk: 2 }, { bt: 1 }, { steal: 3 }] },
  yokokujo: { name: '予告状', type: 'card', cost: 2, count: 2, play: [{ bt: 1 }, { mark: 1 }] },
  kaitokamen: { name: '怪盗の仮面', type: 'card', cost: 5, count: 1, fire: true, play: [{ bt: 2 }, { sk: 1 }, { mark: 1 }] },
  tohinhai: { name: '盗品の金杯', type: 'card', cost: 4, count: 2, stash: 4, play: [{ sk: 2 }] },
  girudobeya: { name: 'ギルドの隠し部屋', type: 'card', cost: 6, count: 1, vp: -1, stash: 7, play: [{ sk: 3 }] },
  yamichobo: { name: '闇市の帳簿', type: 'card', cost: 3, count: 2, play: [{ gd: 2 }, { sk: 1 }] },
  yatomi: { name: '夜盗の見張り', type: 'card', cost: 4, count: 1, tags: ['companion'], play: [{ sw: 1 }, { bt: 1 }, { steal: 1 }] },
  kagegaito: { name: '影渡りの外套', type: 'card', cost: 4, count: 1, play: [{ bt: 2 }, { cl: -2 }] },
  enmaku: { name: '煙幕の小袋', type: 'card', cost: 2, count: 2, play: [{ cl: -2 }, { steal: 1 }] },
  monsho: { name: '盗賊ギルドの紋章', type: 'card', cost: 7, count: 1, vp: -2, play: [{ sk: 2 }, { steal: 2 }, { mark: 1 }] },
  kuchifuji: { name: '口封じの短剣', type: 'card', cost: 4, count: 1, tags: ['weapon'], play: [{ sw: 2 }, { steal: 1 }] },
  shokinkubi: { name: '賞金首の盗賊', type: 'monster', sw: 3, count: 2, reward: [{ gd: 4 }] },
  girudoyojin: { name: 'ギルドの用心棒', type: 'monster', sw: 4, count: 1, fire: true, reward: [{ gd: 3 }, { steal: 2 }] },
};
for (const c of Object.values(cards)) c.noStart = true;

export default {
  id: 'tozoku',
  name: '拡張「影の盗賊ギルド」',
  desc: '【テスト中】20枚の小拡張。ほかの人から金を盗む、秘宝の部屋に置く予告状（自分で取れば+7点）、手札の札を伏せて点にする隠し金庫。',
  secrets: { small: [{ id: 'yokoku', name: '予告どおりの盗み', count: 0, vp: 7, bonusOnly: true }] },
  cards,
};
