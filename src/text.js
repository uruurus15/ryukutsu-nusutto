// 効果 DSL → 表示用の文（HTML）
const ic = (k, t) => `<i class="ic ic-${k}">${t}</i>`;
export const IC = { sk: ic('sk', '技'), sw: ic('sw', '剣'), bt: ic('bt', '足'), cl: ic('cl', '音'), gd: ic('gd', '金'), vp: ic('vp', '点'), fire: ic('fire', '竜') };
const COND = { companion: 'ほかの仲間が場にいれば', artifact: '秘宝を持っていれば', deep: '深層にいれば', gem: 'ほかの宝石が場にあれば', key: '合鍵を持っていれば' };

export function opsText(ops) {
  const out = [];
  for (const o of ops || []) {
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
    if (o.tele) out.push('隣の部屋へ瞬間移動');
    if (o.trash) out.push('手札か捨て札から1枚除外してよい');
    if (o.choose) out.push('どれか1つ: ' + o.choose.map(x => opsText(x)).join(' ／ '));
    if (o.if) out.push(`<span class="cond">${COND[o.if] || o.if}: ${opsText(o.then)}${o.else ? `／でなければ ${opsText(o.else)}` : ''}</span>`);
  }
  return out.join(' ');
}

export function cardText(c) {
  const parts = [];
  if (c.arrive) parts.push(`<div class="arrive">登場時: ${opsText(c.arrive)}</div>`);
  if (c.type === 'monster') parts.push(`<div>倒すと: ${opsText(c.reward)}</div>`);
  else if (c.type === 'device') parts.push(`<div>使うと: ${opsText(c.reward)}</div>`);
  else if (c.play?.length) parts.push(`<div>${opsText(c.play)}</div>`);
  return parts.join('');
}
export const TYPE_NAME = { card: '', monster: '怪物', device: '仕掛け' };
export const TAG_NAME = { companion: '仲間', gem: '宝石', weapon: '武器' };
