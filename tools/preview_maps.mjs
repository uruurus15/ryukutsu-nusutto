// ランダム地図の見本を HTML に描く（目で異常を探す用）
// 使い方: node tools/preview_maps.mjs [枚数=10] [最初の種=1]  → map_preview.html
import fs from 'fs';
import { generateMap, analyze, problems } from '../src/mapgen.js';
import base from '../src/packs/base.js';

const N = +(process.argv[2] || 10), S0 = +(process.argv[3] || 1);

function svg(m) {
  const R = new Map(m.rooms.map(r => [r.id, r]));
  let t = `<svg viewBox="0 0 1000 ${m.h || 1400}" xmlns="http://www.w3.org/2000/svg">`;
  t += `<rect width="1000" height="${m.h || 1400}" fill="#1d1a24"/><rect y="${m.depthY}" width="1000" height="${(m.h || 1400) - m.depthY}" fill="#3a1414"/>`;
  t += `<line x1="0" x2="1000" y1="${m.depthY}" y2="${m.depthY}" stroke="#c44" stroke-dasharray="12 8" stroke-width="3"/>`;
  t += `<text x="20" y="${m.depthY - 12}" fill="#c66" font-size="28">↓深層</text>`;
  const st = R.get(m.start);
  t += `<line x1="${st.x}" y1="${st.y}" x2="${m.exit.x}" y2="${m.exit.y}" stroke="#7c7" stroke-width="8"/><text x="${m.exit.x}" y="${m.exit.y}" fill="#7c7" font-size="30" text-anchor="middle">地上</text>`;
  for (const tn of m.tunnels) {
    const a = R.get(tn.a), b = R.get(tn.b);
    t += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${tn.lock ? '#d9a400' : '#9a8f80'}" stroke-width="${tn.lock ? 10 : 7}" ${tn.lock ? 'stroke-dasharray="18 10"' : ''}/>`;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const marks = [];
    if (tn.foot) marks.push(`<tspan fill="#6cf">足${tn.foot > 1 ? tn.foot : ''}</tspan>`);
    if (tn.mon) marks.push(`<tspan fill="#f66">牙${tn.mon > 1 ? tn.mon : ''}</tspan>`);
    if (tn.lock) marks.push(`<tspan fill="#fc3">錠</tspan>`);
    if (tn.oneway) {
      const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      t += `<polygon points="-22,-16 22,0 -22,16" fill="#fff" transform="translate(${mx},${my}) rotate(${ang})"/>`;
    }
    if (marks.length) t += `<text x="${mx}" y="${my + (tn.oneway ? 40 : 10)}" font-size="30" font-weight="bold" text-anchor="middle" stroke="#000" stroke-width="6" paint-order="stroke">${marks.join(' ')}</text>`;
  }
  for (const r of m.rooms) {
    const fill = r.entrance ? '#3a6' : r.market ? '#b80' : r.crystal ? '#2aa' : '#444';
    t += `<circle cx="${r.x}" cy="${r.y}" r="36" fill="${fill}" stroke="${r.artifact ? '#fd4' : '#ccc'}" stroke-width="${r.artifact ? 7 : 3}"/>`;
    const lab = r.artifact ? r.artifact : r.market ? '市' : r.entrance ? '入' : r.crystal ? '晶' : '';
    if (lab !== '') t += `<text x="${r.x}" y="${r.y + 11}" fill="#fff" font-size="32" font-weight="bold" text-anchor="middle">${lab}</text>`;
    if (r.secret) t += `<circle cx="${r.x + 30}" cy="${r.y - 30}" r="${r.secret === 'big' ? 14 : 9}" fill="${r.secret === 'big' ? '#c6f' : '#a8f'}"/>`;
    if (r.crystal && (r.artifact || r.market)) t += `<text x="${r.x - 34}" y="${r.y - 26}" fill="#4ee" font-size="24">晶</text>`;
  }
  return t + '</svg>';
}
const fmt = a => `部屋${a.rooms} 最初の秘宝${a.firstArt}足 / 深層の秘宝${a.firstDeepArt}足 / 30点${a.bestArt}足 / 牙計${a.monTotal} 足+計${a.footTotal} / 深層往復${a.deepTrip.toFixed(1)}足・牙${a.deepTripMon.toFixed(1)} / 左右${a.sideBalance.toFixed(2)}`;

const items = [{ title: '標準地図「竜窟」（比較用）', m: base.maps[0] }];
for (let k = 0; k < N; k++) items.push({ title: `ランダム #${k + 1}（種 ${S0 + k}）`, m: generateMap(S0 + k) });
const html = `<!DOCTYPE html><meta charset="utf-8"><title>ランダム地図の見本</title>
<style>body{background:#111;color:#ddd;font-family:sans-serif;margin:16px}h1{font-size:20px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:14px}
.m{background:#222;padding:8px;border-radius:8px}.m h2{font-size:15px;margin:2px 0 4px}.m p{font-size:12px;margin:4px 0;color:#aaa}.ng{color:#f77}svg{width:100%;height:auto;display:block}</style>
<h1>ランダム地図の見本（${N}枚）</h1>
<p>丸=部屋（緑=入口、橙=市場、青緑=水晶洞、数字=秘宝の点、紫の点=秘密 小/大）。線=通路（金の点線=錠、白い三角=一方通行の向き）。<span style="color:#6cf">足</span>=追加の足、<span style="color:#f66">牙</span>=怪物。</p>
<div class="grid">${items.map(({ title, m }) => { const a = analyze(m), p = problems(a); return `<div class="m"><h2>${title}</h2>${svg(m)}<p>${fmt(a)}</p>${p.length ? `<p class="ng">基準外: ${p.join(', ')}</p>` : ''}</div>`; }).join('')}</div>`;
fs.writeFileSync(new URL('../map_preview.html', import.meta.url), html);
console.log('map_preview.html に', items.length, '枚');
