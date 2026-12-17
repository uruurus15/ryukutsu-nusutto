// 小拡張「道化のいたずら箱」（10枚・どれも1枚ずつ）: いままでの札にない、ふざけた効果の札（2026.12.17 ユーザーの希望）。
//   七色の秘薬   … 次の自分の手番まで、自分のコマが盤面が見づらくなるほど七色に光る（rainbow）
//   自動操縦の兜 … とても強いが、出すとこの手番の残りは CPU が勝手に操作して手番を終える（autopilot）
//   物音まきの小鬼 … 列にいるあいだ、手番が終わるたびにくじでだれかの物音+1（rowTick）
//   無口な札     … 0コストで文がなく何も起きない。列で1手番買われないと、しゃべりだして手番の人の捨て札へ入る（talk）
//   渡り鳥の札   … 出した手番の終わりに、次の人の捨て札へ飛んでいく（migrate）。その手番に出したほかの札も1枚（くじ）連れていく
//   逆回りの砂時計 … 手番の順が逆回りになる（reverse・もう一度で元に戻る）
//   席替えの笛   … ダンジョンにいるほかのだれか（くじ）と、いる部屋を入れ替える（swapRand）
//   運命のルーレット … 7つのうちくじで1つ（roulette。7つ目は「だれか（くじ・自分も）に5ダメージ」）
//   天地逆さの地図 … 次の自分の手番まで、みんなの盤面が上下逆さになる（flip）
//   ものまねの鏡 … ほかの人が最後に出した札の効果をまねる（mimic）。列・山札・捨て札では別の札に化けている（disguise・s.mirror）。
//                  費用も化けた札のまま。手札に来ると正体を現す
const cards = {
  jk_niji: { name: '七色に光る秘薬', type: 'card', cost: 3, count: 1, play: [{ sk: 2 }, { bt: 1 }, { rainbow: 1 }] },
  jk_jidou: { name: '自動操縦の兜', type: 'card', cost: 4, count: 1, play: [{ sk: 3 }, { sw: 3 }, { bt: 3 }, { draw: 1 }, { autopilot: 1 }] },
  jk_kozou: { name: '物音まきの小鬼', type: 'monster', sw: 3, count: 1, rowTick: [{ randCl: 1 }], reward: [{ gd: 3 }, { cl: -1 }] },
  jk_mukuchi: { name: '無口な札', type: 'card', cost: 0, count: 1, talk: true, play: [] },
  jk_wataridori: { name: '渡り鳥の札', type: 'card', cost: 2, count: 1, migrate: true, play: [{ sk: 2 }, { bt: 1 }] },
  jk_sakasa: { name: '逆回りの砂時計', type: 'card', cost: 3, count: 1, play: [{ sk: 2 }, { draw: 1 }, { reverse: 1 }] },
  jk_sekigae: { name: '席替えの笛', type: 'card', cost: 3, count: 1, play: [{ sk: 1 }, { bt: 1 }, { swapRand: 1 }] },
  jk_roulette: { name: '運命のルーレット', type: 'card', cost: 3, count: 1, play: [{ roulette: 1 }] },
  jk_tenchi: { name: '天地逆さの地図', type: 'card', cost: 3, count: 1, play: [{ bt: 2 }, { sk: 1 }, { flip: 1 }] },
  jk_monomane: { name: 'ものまねの鏡', type: 'card', cost: 3, count: 1, disguise: true, play: [{ mimic: 1 }] },
};
// どれも竜の紋章つき（列に出ると竜が襲ってくる）。この拡張を入れると、山札は紋章の比率を気にせず組む（engine buildDeck）
for (const c of Object.values(cards)) { c.noStart = true; c.fire = true; }

export default {
  id: 'joke',
  name: '拡張「道化のいたずら箱」',
  desc: '10枚の小拡張（どれも1枚ずつ・全部に竜の紋章）。七色に光る、CPUに操られる、盤面が逆さになる、しゃべりだすなど、ふざけた札ばかり。',
  cards,
};
