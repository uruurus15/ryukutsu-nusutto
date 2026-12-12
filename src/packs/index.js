// パックの登録所。拡張パックはここに import を1行足すだけで遊べる。
import base from './base.js';
import frost from './frost.js';
import catacomb from './catacomb.js';
import { generateMap, generateCatacomb } from '../mapgen.js';

export const PACKS = [base, frost, catacomb];
// 地図「地下墓地」を選ぶと必ず入る拡張
export const MAP_PACK = { catacomb: 'catacomb' };
export function mapPack(mapId) { return String(mapId).startsWith('catacomb') ? 'catacomb' : null; }
export const PACK_BY_ID = Object.fromEntries(PACKS.map(p => [p.id, p]));
// テストなどで後からパックを足す
export function registerPack(p) { PACKS.push(p); PACK_BY_ID[p.id] = p; }

// 選んだパックを1つにまとめる（後のパックが前のパックを上書き）
export function compose(packIds, mapId) {
  const ids = ['base', ...packIds.filter(x => x !== 'base')];
  const out = { cards: {}, rules: {}, reserve: [], market: [], secrets: { small: [], big: [], prisoner: [] }, starter: null, maps: {}, deck: [] };
  for (const id of ids) {
    const p = PACK_BY_ID[id];
    if (!p) continue;
    Object.assign(out.rules, p.rules || {});
    for (const [cid, c] of Object.entries(p.cards || {})) out.cards[cid] = { id: cid, pack: id, ...c };
    if (p.starter) out.starter = p.starter;
    if (p.reserve) out.reserve = p.reserve;
    if (p.market) out.market = p.market;
    for (const k of ['small', 'big', 'prisoner']) if (p.secrets?.[k]) out.secrets[k] = mergeById(out.secrets[k], p.secrets[k]);
    for (const m of p.maps || []) out.maps[m.id] = { pack: id, ...m };
    for (const cid of p.removeCards || []) delete out.cards[cid];
  }
  // 'random:種' はその種から地図を作る（同じ種なら誰の手元でも同じ地図）
  const map = String(mapId).startsWith('random:') ? generateMap(+mapId.slice(7))
    : String(mapId).startsWith('catacomb:') ? generateCatacomb(+mapId.slice(9))
    : out.maps[mapId] || Object.values(out.maps)[0];
  Object.assign(out.rules, map.rules || {});
  out.map = map;
  // 山札: 地下墓地の地図では基本の山札を使わず拡張の100枚に入れ替える。ふつうの地図では地下墓地の仕掛けを使う札（cata）を抜く
  for (const c of Object.values(out.cards)) {
    if (c.starter || c.reserve || c.tome) continue;
    if (map.catacomb ? c.pack === 'base' : c.cata) continue;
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
  const ids = ['base', ...packIds.filter(x => x !== 'base')];
  const r = [{ id: 'random', name: 'ランダム（毎回変わる）', pack: 'base' }, { id: 'catacomb', name: '地下墓地（ランダム・拡張「亡者の地下墓地」）', pack: 'catacomb' }];
  for (const id of ids) for (const m of PACK_BY_ID[id]?.maps || []) r.push({ id: m.id, name: m.name, pack: id });
  return r;
}
