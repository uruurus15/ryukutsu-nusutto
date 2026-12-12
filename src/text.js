// 効果 DSL → 表示用の文（HTML）
const ic = (k, t) => `<i class="ic ic-${k}">${t}</i>`;
export const IC = { sk: ic('sk', '技'), sw: ic('sw', '剣'), bt: ic('bt', '足'), cl: ic('cl', '音'), gd: ic('gd', '金'), vp: ic('vp', '点'), fire: ic('fire', '竜') };
const COND = {
  companion: 'ほかの仲間が場にいれば', artifact: '秘宝を持っていれば', deep: '深層にいれば', gem: 'ほかの宝石が場にあれば',
  key: '合鍵を持っていれば', crown: '冠を持っていれば', escaped: '脱出していれば',
  shrines: '灯籠の祠に2つ以上印を置いていれば', ghost: '竜の袋に霊の玉があれば', weapon: 'ほかの武器が場にあれば',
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
    if (o.dragonAttack) out.push('<b>竜が襲ってくる</b>');
    if (o.dragonCubesBack) out.push(`竜の袋に黒玉を${o.dragonCubesBack}個戻す`);
    if (o.tele) out.push('隣の部屋へ瞬間移動');
    if (o.trash) out.push('手札か捨て札から1枚除外してよい');
    if (o.trashCard) out.push(`場か捨て札の「${nm(o.trashCard)}」を1枚除外`);
    if (o.topDeck) out.push('この札を山札の一番上に置く（次の手札に来る）');
    if (o.cycle) out.push('手札を好きな枚数捨て、同じ枚数を引く');
    if (o.takeRow) out.push('列の札（怪物・仕掛けを除く）を1枚タダで手に入れる');
    if (o.extraTurn) out.push('<b>この手番のあと、もう一度自分の手番</b>（追加の手番の中では無効）');
    if (o.othersDmg) out.push(`<span class="bad">ダンジョンにいるほかの全員に${o.othersDmg}ダメージ</span>`);
    if (o.discardDraw) out.push(`手札を1枚捨ててよい。捨てたら${o.discardDraw}枚引く`);
    if (o.replaceRow) out.push('列の札を1枚入れ替えてよい');
    if (o.takeAdjacentSecret) out.push('隣の部屋の秘密を1つ取る');
    if (o.buyCard) out.push(`金貨${o.buyCard.price}を払って「${nm(o.buyCard.id)}」を${o.buyCard.n || 1}枚取ってよい`);
    if (o.ignoreCrystal) out.push('この手番は水晶洞で止まらない');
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
    if (o.choose) out.push('どれか1つ: ' + o.choose.map(x => opsText(x, nm)).join(' ／ '));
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
  const lim = [c.deepOnly ? '深層でのみ' : '', c.crystalOnly ? '水晶洞でのみ' : ''].filter(Boolean).join('・');
  if (lim) parts.push(`<div class="limit">${lim}${c.type === 'monster' ? '戦える' : '手に入る'}</div>`);
  if (c.bottom) parts.push('<div class="limit">シャッフルすると必ず山札の底へ。山札にある間、手番中にいつでも山札から出せる</div>');
  if (c.danger) parts.push(`<div class="danger">危険${c.danger}: 列にある間、襲撃の玉+${c.danger}</div>`);
  if (c.arrive) parts.push(`<div class="arrive">登場時: ${opsText(c.arrive, nm)}</div>`);
  const acq = c.acquire || c.onBuy;
  if (acq) parts.push(`<div class="acq">手に入れたとき: ${opsText(acq, nm)}</div>`);
  if (c.type === 'monster') parts.push(`<div>倒すと: ${opsText(c.reward, nm)}</div>`);
  else if (c.type === 'device') parts.push(`<div>使うと: ${opsText(c.reward, nm)}</div>`);
  else if (c.play?.length) parts.push(`<div>${opsText(c.play, nm)}</div>`);
  if (c.vpRule) parts.push(`<div class="vprule">${IC.vp} ${vpRuleText(c.vpRule, nm)}</div>`);
  return parts.join('');
}
export const TYPE_NAME = { card: '', monster: '怪物', device: '仕掛け' };
export const TAG_NAME = { companion: '仲間', gem: '宝石', weapon: '武器' };
