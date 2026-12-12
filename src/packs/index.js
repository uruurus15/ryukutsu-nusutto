// パックの登録所。拡張パックはここに import を1行足すだけで遊べる。
import base from './base.js';
import frost from './frost.js';
import catacomb from './catacomb.js';
import blade from './blade.js';
import veteran from './veteran.js';
import { generateMap, generateCatacomb, generateBlade } from '../mapgen.js';
// 設定（パックの一覧に 'opt:…' として混ぜて運ぶ。compose が読む）
//   opt:basepool   拡張の地図でも基本の山札を混ぜる
//   opt:oldreserve 常設を従来のセット（抜け道の地図＋盗賊の手ほどき）にする
export const OPTIONS = [
  { id: 'opt:oldreserve', name: '従来の常設セット', desc: '常設を「抜け道の地図（足2・物音+1）」＋「盗賊の手ほどき（技2）」にする（既定は「抜き足の稽古（技2・足1）」10枚）' },
  { id: 'opt:basepool', name: '基本の山札も混ぜる', desc: '拡張の地図（地下墓地など）でも、基本の山札100枚を拡張の山札に混ぜる', mapOnly: true },
];
export const isOpt = id => String(id).startsWith('opt:');

export const PACKS = [base, frost, catacomb, blade, veteran];
// 種から作る地図（'名前:種'）と、その地図を選ぶと必ず入る拡張
export const MAP_GEN = { random: generateMap, catacomb: generateCatacomb, blade: generateBlade };
export const MAP_PACK = { catacomb: 'catacomb', blade: 'blade' };
export function mapKind(mapId) { return String(mapId).split(':')[0]; }
export function mapPack(mapId) { return MAP_PACK[mapKind(mapId)] || null; }
export const PACK_BY_ID = Object.fromEntries(PACKS.map(p => [p.id, p]));
// テストなどで後からパックを足す
export function registerPack(p) { PACKS.push(p); PACK_BY_ID[p.id] = p; }

// 選んだパックを1つにまとめる（後のパックが前のパックを上書き）
export function compose(packIds, mapId) {
  const opts = new Set(packIds.filter(isOpt));
  const ids = ['base', ...packIds.filter(x => x !== 'base' && !isOpt(x))];
  const out = { cards: {}, rules: {}, reserve: [], market: [], secrets: { small: [], big: [], prisoner: [] }, starter: null, maps: {}, deck: [] };
  for (const id of ids) {
    const p = PACK_BY_ID[id];
    if (!p) continue;
    Object.assign(out.rules, p.rules || {});
    for (const [cid, c] of Object.entries(p.cards || {})) out.cards[cid] = { id: cid, pack: id, ...c };
    if (p.starter) out.starter = p.starter;
    if (p.reserve) out.reserve = opts.has('opt:oldreserve') && p.reserveClassic ? p.reserveClassic : p.reserve;
    if (p.reserveAdd) out.reserve = [...out.reserve, ...p.reserveAdd];
    // 初期デッキの入れ替え [[元, 新, 枚数]]
    for (const [from, to, n] of p.starterSwap || []) out.starter = out.starter.map(([c, k]) => c === from ? [c, k - n] : [c, k]).filter(([, k]) => k > 0).concat([[to, n]]);
    if (p.market) out.market = p.market;
    for (const k of ['small', 'big', 'prisoner']) if (p.secrets?.[k]) out.secrets[k] = mergeById(out.secrets[k], p.secrets[k]);
    for (const m of p.maps || []) out.maps[m.id] = { pack: id, ...m };
    for (const cid of p.removeCards || []) delete out.cards[cid];
  }
  // 'random:種' はその種から地図を作る（同じ種なら誰の手元でも同じ地図）
  const kind = mapKind(mapId), gen = String(mapId).includes(':') && MAP_GEN[kind];
  const map = gen ? gen(+String(mapId).split(':')[1]) : out.maps[mapId] || Object.values(out.maps)[0];
  const owner = gen ? MAP_PACK[kind] : null; // この地図を持つ拡張（山札を入れ替える）
  Object.assign(out.rules, map.rules || {});
  out.map = map;
  // 山札: 拡張の地図では基本の山札を使わず拡張の100枚に入れ替える（設定「基本の山札も混ぜる」なら残す）。
  // 地図専用の札（cata = 地下墓地、mapOnly = その地図）は、その地図でだけ入れる
  for (const c of Object.values(out.cards)) {
    if (c.starter || c.reserve || c.tome) continue;
    if (owner && c.pack === 'base' && !opts.has('opt:basepool')) continue;
    const only = c.cata ? 'catacomb' : c.mapOnly; if (only && only !== kind) continue;
    for (let i = 0; i < (c.count || 1); i++) out.deck.push(c.id);
  }
  return out;
}
function mergeById(a, b) {
  const m = new Map(a.map(x => [x.id, x]));
  for (const x of b) m.set(x.id, x);
  return [...m.values()];
}
export function allMaps(packIds = []) {
  const ids = ['base', ...packIds.filter(x => x !== 'base' && !isOpt(x))];
  const r = [{ id: 'random', name: 'ランダム（毎回変わる）', pack: 'base' }, { id: 'catacomb', name: '地下墓地（ランダム・拡張「亡者の地下墓地」）', pack: 'catacomb' }, { id: 'blade', name: '牙の坑道（ランダム・拡張「剣と牙の坑道」）', pack: 'blade' }];
  for (const id of ids) for (const m of PACK_BY_ID[id]?.maps || []) r.push({ id: m.id, name: m.name, pack: id });
  return r;
}
