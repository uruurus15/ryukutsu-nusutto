// 効果 DSL → 表示用の文（HTML）
const ic = (k, t) => `<i class="ic ic-${k}">${t}</i>`;
export const IC = { sk: ic('sk', '技'), sw: ic('sw', '剣'), bt: ic('bt', '足'), cl: ic('cl', '音'), gd: ic('gd', '金'), vp: ic('vp', '点'), fire: ic('fire', '竜') };
const COND = {
  companion: 'ほかの仲間が場にいれば', artifact: '秘宝を持っていれば', deep: '深層にいれば', gem: 'ほかの宝石が場にあれば',
  key: '合鍵を持っていれば', crown: '冠を持っていれば', escaped: '脱出していれば',
  shrines: '灯籠の祠に2つ以上印を置いていれば', flooded: '水没した部屋にいれば', cursed: '呪いを1つ以上持っていれば', vein: '鉱脈を1つ以上掘っていれば', parts3: 'からくり部品を3つ以上持っていれば', nocurse: '呪いを持っていなければ', ghost: '竜の袋に霊の玉があれば', weapon: 'ほかの武器が場にあれば', abyss: '最下層にいれば',
};
// 条件の表示名。'item:bag' / 'secret:egg' のような形にも対応（nm は ID→名前）
export function condText(c, nm = x => x) {
  if (COND[c]) return COND[c];
  if (c.startsWith('item:')) return `「${nm('item:' + c.slice(5))}」を持っていれば`;
  if (c.startsWith('secret:')) return `「${nm('secret:' + c.slice(7))}」を持っていれば`;
  return c;
}

export function opsText(ops, nm = x => x) {
  const out = [];
  for (let o of ops || []) {
    // 別名
    if (o.trashBurgle) o = { trashCard: 'shinobi' };
    if (o.skPerClank2) o = { skPerClank: 2 };
    if (o.buyTomes) o = { buyCard: { id: 'seiten', price: o.buyTomes[0], n: o.buyTomes[1] } };
    const sign = n => (n > 0 ? '+' : '−') + Math.abs(n);
    if (o.sk) out.push(`${IC.sk}${sign(o.sk)}`);
    if (o.sw) out.push(`${IC.sw}${sign(o.sw)}`);
    if (o.bt) out.push(`${IC.bt}${sign(o.bt)}`);
    if (o.gd) out.push(`${IC.gd}${sign(o.gd)}`);
    if (o.cl) out.push(`${IC.cl}${sign(o.cl)}`);
    if (o.draw) out.push(`${o.draw}枚引く`);
    if (o.heal) out.push(`回復${o.heal}`);
    if (o.dmg) out.push(`自分に${o.dmg}ダメージ`);
    if (o.rage) out.push(o.rage < 0 ? `竜の怒り−${-o.rage}` : `竜の怒り+${o.rage}`);
    if (o.allCl) out.push(`全員 ${IC.cl}+${o.allCl}`);
    if (o.othersCl) out.push(`自分以外の全員 ${IC.cl}+${o.othersCl}`);
    if (o.passCl) out.push(`自分の物音を、ダンジョンにいるほかの全員に${o.passCl}つずつ移す`);
    if (o.lockPass) out.push('この手番は、錠のかかった通路も通れる');
    if (o.dragonAttack) out.push('<b>竜が襲ってくる</b>');
    if (o.dragonCubesBack) out.push(`竜の袋に黒玉を${o.dragonCubesBack}個戻す`);
    if (o.tele) out.push('隣の部屋へ瞬間移動');
    if (o.trash) out.push('手札か捨て札から1枚除外してよい');
    if (o.trashCard) out.push(`場か捨て札の「${nm(o.trashCard)}」を1枚除外`);
    if (o.topDeck) out.push('この札を山札の一番上に置く（次の手札に来る）');
    if (o.cycle) out.push('手札を好きな枚数捨て、同じ枚数を引く');
    if (o.give) out.push('自分の捨て札の札を1枚、近くの人の山札に混ぜる');
    if (o.aside) out.push('手札か捨て札の札を1枚、終わりまで除外してよい（点数には数える）');
    if (o.anyMarket) out.push('この手番、市場にいなくても市場で買える');
    if (o.takeRow) out.push(o.free ? '列の札（怪物・仕掛けを除く）を1枚タダで手に入れる（深層などの条件も無視）' : '列の札（怪物・仕掛けを除く）を1枚タダで手に入れる');
    if (o.extraTurn) out.push('<b>この手番のあと、もう一度自分の手番</b>（追加の手番の中では無効）');
    if (o.othersDmg) out.push(`<span class="bad">ダンジョンにいるほかの全員に${o.othersDmg}ダメージ</span>`);
    if (o.discardDraw) out.push(`手札を1枚捨ててよい。捨てたら${o.discardDraw}枚引く`);
    if (o.replaceRow) out.push('列の札を1枚入れ替えてよい');
    if (o.takeAdjacentSecret) out.push('隣の部屋の秘密を1つ取る');
    if (o.buyCard) out.push(`金貨${o.buyCard.price}を払って「${nm(o.buyCard.id)}」を${o.buyCard.n || 1}枚取ってよい`);
    if (o.ignoreCrystal) out.push('この手番は水晶洞で止まらない');
    if (o.swim) out.push('泳ぐ（この手番、水路を足1で通れる）');
    if (o.curse) out.push(`<span class="bad">自分に呪い${o.curse}</span>`);
    if (o.othersCurse) out.push(`<span class="bad">ダンジョンにいるほかの全員に呪い${o.othersCurse}</span>`);
    if (o.uncurse) out.push(`呪いを${o.uncurse}つ解く`);
    if (o.uncurseHalf) out.push('呪いを半分（切り上げ）解く');
    if (o.gainPart) out.push(`からくり部品を${o.gainPart}つ引く`);
    if (o.freeRotate) out.push('近くの歯車の部屋を1つ好きな向きに回してよい');
    if (o.guardPart) out.push('石の番兵の部品を1つ選んでもらう（全部で3つ）');
    if (o.bagBack) out.push(`竜の袋から自分の玉を${o.bagBack}つ取り除く`);
    if (o.ignoreWeb) out.push('この手番、蜘蛛の巣をタダで払える');
    if (o.gainCard) out.push(`常設の「${nm(o.gainCard)}」を1枚もらう`);
    if (o.wander) out.push('<b>墓守の王が動く</b>（移った区画にいる全員に呪い1）');
    if (o.ignoreTunnelMonsters) out.push('この手番は通路の牙を無視');
    if (o.gemDiscount) out.push(`この手番、宝石の費用−${o.gemDiscount}`);
    if (o.goldBonus) out.push(`この手番、金貨を得るたび${IC.gd}+${o.goldBonus}`);
    if (o.skPerClank) out.push(`この手番、自分の${IC.cl}${o.skPerClank}つにつき${IC.sk}+1`);
    if (o.pick) out.push(`解錠針+${o.pick}`);
    if (o.reveal) out.push(`${o.reveal}部屋先まで見通す`);
    if (o.ghostOut) out.push(`霊の玉を${o.ghostOut}つ祓う（1つにつき金貨+2）`);
    if (o.addGhost) out.push(`竜の袋に霊の玉+${o.addGhost}`);
    if (o.per) out.push(`<span class="cond">場のほかの${{ weapon: '武器', companion: '仲間', gem: '宝石' }[o.per.tag] || o.per.tag}1枚につき: ${opsText(o.per.ops, nm)}</span>`);
    if (o.othersDraw) out.push(`<span class="bad">ほかの全員が${o.othersDraw}枚引く</span>`);
    if (o.endFire) out.push(`<b class="bad">手番の終わりに竜が火を吐く</b>`);
    if (o.medal) out.push('「剣聖の勲章」');
    if (o.wound) out.push(`<span class="kw" title="竜に傷: 全員の傷の合計3つごとに、竜の攻撃回数が1減る。終わりに傷のいちばん多い人に6点、次に多い人に3点">竜に傷</span>を${o.wound}つ付ける`);
    if (o.scale) out.push(`<span class="kw" title="竜鱗: 持ち越せる資源。自分の手番中いつでも1枚を技・剣・足のどれか1に替えられる（技・剣・足の横のボタン）。残せば終わりに1枚1点">竜鱗</span>+${o.scale}<small>（技・剣・足に替えられる／残せば1点）</small>`);
    if (o.glory) out.push('「英雄の凱旋」（5点）');
    if (o.tok === 'horn') out.push('「凱旋の響き」（3点）');
    if (o.skPerScale) out.push(`持っている竜鱗${o.skPerScale > 1 ? o.skPerScale + '枚' : '1枚'}につき${IC.sk}+1`);
    if (o.steal) out.push(`近くの人から金貨を最大${o.steal}盗む`);
    if (o.mark) out.push('秘宝の部屋に予告状を置く');
    if (o.hold) out.push('列の札を1枚取り置く');
    if (o.scry) out.push(`自分の山札の上${o.scry}枚を見て、好きな札を捨て札にする`);
    if (o.deckGain) out.push(`ダンジョンの山札の上${o.deckGain}枚を見て、${o.gainMax != null ? 'コスト' + o.gainMax + '以下の' : ''}札を1枚手に入れる`);
    if (o.rainbow) out.push('次の自分の手番まで、自分のコマが七色にまぶしく光る');
    if (o.autopilot) out.push('<b class="bad">この手番の残りはCPUが勝手に操作して、手番を終える</b>');
    if (o.reverse) out.push('<b>手番の順が逆回りになる</b>（もう一度出ると元に戻る）');
    if (o.swapRand) out.push('ダンジョンにいるほかのだれか（くじ）と、いる部屋を入れ替える');
    if (o.roulette) out.push(`ルーレットを回す: ${['技+4', '剣+4', '足+3', '金+6', '3枚引く', '<span class="bad">物音+3</span>', '<span class="bad">だれか（くじ・自分も）に5ダメージ</span>'].join('／')} のどれか`);
    if (o.flip) out.push('次の自分の手番まで、みんなの盤面が上下逆さになる');
    if (o.mimic) out.push('ほかの人が最後に出した札の効果をまねる（なければ技+1）');
    if (o.randCl) out.push(`ダンジョンにいるだれか（くじ）の${IC.cl}+${o.randCl}`);
    if (o.foresee) out.push(`ダンジョンの山札の上${o.foresee}枚を見て、好きな札を底へ送る`);
    if (o.echo) out.push('<b>号令</b>: 次に出す仲間の効果をもう一度');
    if (o.payday) out.push('次のシャッフルの給金を払わない');
    if (o.collapse) out.push('いる部屋の通路を1本ふさぐ（2点）');
    if (o.dig) out.push('壁ひとつ向こうの部屋へ抜け穴を掘る');
    if (o.shift) out.push('2歩以内の秘宝を選び、隣の空いた部屋へ転がす');
    if (o.collapseRand) out.push(`ダンジョンのどこかの通路が${o.collapseRand}本ふさがる（くじ・1本2点）`);
    if (o.digRand) out.push('ダンジョンのどこかにくじで抜け穴が掘られる');
    if (o.choose) out.push('どれか1つ: ' + o.choose.map(x => x.length ? opsText(x, nm) : 'なにもしない').join(' ／ '));
    if (o.if) out.push(`<span class="cond">${condText(o.if, nm)}: ${opsText(o.then, nm)}${o.else ? `／でなければ ${opsText(o.else, nm)}` : ''}</span>`);
  }
  return out.join(' ');
}

export function vpRuleText(r, nm = x => x) {
  if (!r) return '';
  if (r.when) { const { when, ...rest } = r; return `${condText(when, nm).replace(/ば$/, 'ば')}、${vpRuleText(rest, nm)}`; }
  if (r.per) {
    const what = r.per === 'gold' ? '金貨' : r.per === 'artifact' ? '秘宝' : r.per === 'secret' ? '秘密トークン'
      : r.per.startsWith('card:') ? `「${nm(r.per.slice(5))}」` : r.per.startsWith('tag:') ? (TAG_NAME[r.per.slice(4)] || r.per.slice(4)) + 'の札' : r.per;
    return `${what}${(r.every || 1) > 1 ? r.every + 'つ' : '1つ'}につき${r.vp}点`;
  }
  if (r.if) return `${condText(r.if, nm).replace(/ば$/, 'ば')} ${r.vp}点`;
  if (r.set) return `${r.set.map(id => `「${nm('secret:' + id)}」`).join('・')}のうち${r.need}つ持っていれば${r.vp}点`;
  return '';
}

export function cardText(c, nm = x => x) {
  const parts = [];
  const lim = [c.deepOnly ? '深層でのみ' : '', c.crystalOnly ? '水晶洞でのみ' : '', c.roomOnly === 'flooded' ? '水没した部屋でのみ' : '', c.roomOnly === 'wander' ? '墓守の王と同じ区画にいるときだけ' : '', c.roomOnly === 'abyss' ? '最下層でのみ' : ''].filter(Boolean).join('・');
  if (lim) parts.push(`<div class="limit">${lim}${c.type === 'monster' ? '戦える' : '手に入る'}</div>`);
  if (c.bottom) parts.push('<div class="limit">山札の底に沈む。山札から手番中いつでも出せる</div>');
  if (c.danger) parts.push(`<div class="danger">危険${c.danger}: 列にある間、竜の攻撃回数+${c.danger}</div>`);
  if (c.rowTick) parts.push(`<div class="danger">列にいるあいだ、手番が終わるたびに: ${opsText(c.rowTick, nm)}</div>`);
  if (c.arrive) parts.push(`<div class="arrive">登場時: ${opsText(c.arrive, nm)}</div>`);
  if (c.hire) parts.push(`<div class="limit">雇える: 金貨${c.hire.gold}を払うと「${nm(c.hire.as)}」が仲間になる（剣は要らない・報酬はなし）</div>`);
  if (c.hired) parts.push('<div class="limit">雇われ面（怪物を雇ったときだけ手に入る）</div>');
  if (c.upkeep) parts.push(`<div class="danger">給金${c.upkeep}: 山札をシャッフルするたび${IC.gd}${c.upkeep}を払う（払えなければ手放す）</div>`);
  if (c.vote) parts.push(`<div class="arrive vote">分かれ道（現れたとき全員が選ぶ）: ${c.vote.map(o => o.length ? opsText(o, nm) : 'なにもしない').join(' ／ ')}</div>`);
  if (c.react) parts.push(`<div class="react">かけつけ（${c.react.on === 'attack' ? 'ほかの人の手番の竜の襲撃' : 'ほかの人が秘宝を取ったとき'}、手札にあれば自動で出る）: ${opsText(c.react.ops, nm)}</div>`);
  const acq = c.acquire || c.onBuy;
  if (acq) parts.push(`<div class="acq">手に入れたとき: ${opsText(acq, nm)}</div>`);
  if (c.type === 'monster') parts.push(`<div>倒すと: ${opsText(c.reward, nm)}</div>`);
  else if (c.type === 'device') parts.push(`<div>使うと: ${opsText(c.reward, nm)}</div>`);
  else if (c.play?.length) parts.push(`<div>${opsText(c.play, nm)}</div>`);
  if (c.migrate) parts.push('<div class="arrive">出した手番の終わりに、この札は次の人の捨て札へ飛んでいく（この手番に出したほかの札も1枚、くじで連れていく）</div>');
  if (c.disguise) parts.push('<div class="arrive">列・山札・捨て札では別の札に化けている（手札に来ると正体を現す）</div>');
  if (c.delay) parts.push(`<div class="arrive">遅れて効く（出した手番は何も起きず、次の自分の手番の始めに）: ${opsText(c.delay, nm)}</div>`);
  if (c.onEscape) parts.push(`<div class="acq">脱出に成功したら（デッキにあれば）: ${opsText(c.onEscape, nm)}</div>`);
  if (c.stash) parts.push(`<div class="vprule">隠し金庫: 出す代わりに伏せて残すと終わりに${c.stash}点</div>`);
  if (c.vpRule) parts.push(`<div class="vprule">${IC.vp} ${vpRuleText(c.vpRule, nm)}</div>`);
  return parts.join('');
}
export const TYPE_NAME = { card: '', monster: '怪物', device: '仕掛け' };
export const TAG_NAME = { companion: '仲間', gem: '宝石', weapon: '武器' };
