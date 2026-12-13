// パックの登録所。拡張パックはここに import を1行足すだけで遊べる。
import base from './base.js';
import catacomb from './catacomb.js';
import blade from './blade.js';
import veteran from './veteran.js';
import tide from './tide.js';
import tomb from './tomb.js';
import goldsilk from './goldsilk.js';
import ape from './ape.js';
import party from './party.js';
import ryugari from './ryugari.js';
import tozoku from './tozoku.js';
import hoshiyomi from './hoshiyomi.js';
import yohei from './yohei.js';
import hokai from './hokai.js';
import abyss from './abyss.js';
import { generateMap, generateCatacomb, generateBlade } from '../mapgen.js';
import { generateTide, generateTomb, generateMine, generateLair, generateJungle, generateTemple, generateAbyss } from '../mapgen_ex.js';
// 設定（パックの一覧に 'opt:…' として混ぜて運ぶ。compose が読む）
//   opt:basepool   拡張の地図でも基本の山札を混ぜる
//   opt:oldreserve 常設を従来のセット（抜け道の地図＋盗賊の手ほどき）にする
//   opt:nobase     基本の山札を外し、拡張の札だけで遊ぶ（拡張の札が1枚もなければ効かない）
export const OPTIONS = [
  { id: 'opt:oldreserve', name: '従来の常設セット', desc: '強すぎて消えた「抜け道の地図」が存在したころの常設の山で遊ぶルール。' },
  { id: 'opt:basepool', name: '基本の山札も混ぜる', desc: '拡張の地図（地下墓地など）でも、基本の100枚を札のプールに加えて、200枚から山札100枚を選ぶ。', mapOnly: true },
  { id: 'opt:nobase', name: '基本の山札を外す', desc: '基本の100枚を札のプールから外し、選んだ拡張の札だけでダンジョンの山札を作る（100枚に満たなければ全部）。', addOnly: true },
];
export const isOpt = id => String(id).startsWith('opt:');

export const PACKS = [base, catacomb, blade, tide, tomb, goldsilk, ape, abyss, party, veteran, ryugari, tozoku, hoshiyomi, yohei, hokai];
// 種から作る地図（'名前:種'）。pack はその地図を選ぶと必ず入る拡張
export const GEN_MAPS = [
  { id: 'random', name: '基本マップ（ランダム・毎回変わる）', gen: generateMap },
  { id: 'catacomb', name: '地下墓地（ランダム・拡張「亡者の地下墓地」）', gen: generateCatacomb, pack: 'catacomb' },
  { id: 'blade', name: '牙の坑道（ランダム・拡張「剣と牙の坑道」）', gen: generateBlade, pack: 'blade' },
  { id: 'tide', name: '潮騒の洞窟（ランダム・拡張「潮騒の洞窟」）', gen: generateTide, pack: 'tide' },
  { id: 'tomb', name: '呪われた王墓（ランダム・拡張「呪われた王墓」）', gen: generateTomb, pack: 'tomb' },
  { id: 'mine', name: 'ドワーフの鉱山（ランダム・拡張「黄金と絹の探検」）', gen: generateMine, pack: 'goldsilk' },
  { id: 'lair', name: '蜘蛛の巣（ランダム・拡張「黄金と絹の探検」）', gen: generateLair, pack: 'goldsilk' },
  { id: 'jungle', name: '古猿の密林（ランダム・拡張「古猿の神殿」）', gen: generateJungle, pack: 'ape' },
  { id: 'temple', name: '古猿の神殿（ランダム・拡張「古猿の神殿」）', gen: generateTemple, pack: 'ape' },
  { id: 'abyss', name: '奈落の大竜窟（ランダム・拡張「奈落の最下層」）', gen: generateAbyss, pack: 'abyss' },
];
export const MAP_GEN = Object.fromEntries(GEN_MAPS.map(m => [m.id, m.gen]));
export const MAP_PACK = Object.fromEntries(GEN_MAPS.filter(m => m.pack).map(m => [m.id, m.pack]));
// mapOnly は地図の種類1つか、その配列
export const mapOk = (only, kind) => !only || (Array.isArray(only) ? only.includes(kind) : only === kind);
// ロビーでの区分け: 地図つきの拡張・札の拡張（小拡張もここ）
export const SMALL_PACKS = ['ryugari', 'tozoku', 'hoshiyomi', 'yohei', 'hokai'];
export function packGroup(id) { return Object.values(MAP_PACK).includes(id) ? 'map' : 'cards'; }
export function packMaps(id) { return GEN_MAPS.filter(m => m.pack === id).map(m => m.name.replace(/（.*$/, '')); }
export function mapKind(mapId) { return String(mapId).split(':')[0]; }
export function mapPack(mapId) { return MAP_PACK[mapKind(mapId)] || null; }
export const PACK_BY_ID = Object.fromEntries(PACKS.map(p => [p.id, p]));
// テストなどで後からパックを足す
export function registerPack(p) { PACKS.push(p); PACK_BY_ID[p.id] = p; }

// 選んだパックを1つにまとめる（後のパックが前のパックを上書き）
export function compose(packIds, mapId, fixedMap) {
  const opts = new Set(packIds.filter(isOpt));
  const ids = ['base', ...packIds.filter(x => x !== 'base' && !isOpt(x))];
  const kind = mapKind(mapId);
  const out = { cards: {}, rules: {}, reserve: [], market: [], secrets: { small: [], big: [], prisoner: [], abyss: [] }, starter: null, maps: {}, deck: [] };
  for (const id of ids) {
    const p = PACK_BY_ID[id];
    if (!p) continue;
    Object.assign(out.rules, p.rules || {});
    for (const [cid, c] of Object.entries(p.cards || {})) out.cards[cid] = { id: cid, pack: id, ...c };
    if (p.starter) out.starter = p.starter;
    if (p.reserve) out.reserve = opts.has('opt:oldreserve') && p.reserveClassic ? p.reserveClassic : p.reserve;
    if (p.reserveAdd) out.reserve = [...out.reserve, ...p.reserveAdd.filter(r => mapOk(r.mapOnly, kind))];
    // 初期デッキの入れ替え [[元, 新, 枚数]]
    for (const [from, to, n] of p.starterSwap || []) out.starter = out.starter.map(([c, k]) => c === from ? [c, k - n] : [c, k]).filter(([, k]) => k > 0).concat([[to, n]]);
    if (p.market) out.market = p.market;
    if (p.marketAdd) out.market = [...out.market, ...p.marketAdd.filter(m => mapOk(m.mapOnly, kind))];
    for (const k of ['small', 'big', 'prisoner', 'abyss']) if (p.secrets?.[k]) out.secrets[k] = mergeById(out.secrets[k], p.secrets[k]);
    for (const m of p.maps || []) out.maps[m.id] = { pack: id, ...m };
    for (const cid of p.removeCards || []) delete out.cards[cid];
  }
  // 'random:種' はその種から地図を作る（同じ種なら誰の手元でも同じ地図）
  const gen = String(mapId).includes(':') && MAP_GEN[kind];
  const map = fixedMap || (gen ? gen(+String(mapId).split(':')[1]) : out.maps[mapId] || Object.values(out.maps)[0]);
  // この地図を持つ拡張。山札を入れ替える拡張（addDeck でないもの）なら基本の山札を抜く
  const owner = gen && MAP_PACK[kind] && !PACK_BY_ID[MAP_PACK[kind]]?.addDeck ? MAP_PACK[kind] : null;
  Object.assign(out.rules, map.rules || {});
  out.map = map;
  // 山札: 拡張の地図では基本の山札を使わず拡張の100枚に入れ替える（設定「基本の山札も混ぜる」なら残す）。
  // 地図専用の札（cata = 地下墓地、mapOnly = その地図）は、その地図でだけ入れる
  const dropBase = opts.has('opt:nobase') && Object.values(out.cards).some(c => c.pack !== 'base' && !c.starter && !c.reserve && !c.tome && !c.hired && mapOk(c.cata ? 'catacomb' : c.mapOnly, kind));
  for (const c of Object.values(out.cards)) {
    if (c.starter || c.reserve || c.tome || c.hired) continue;
    if (owner && c.pack === 'base' && !opts.has('opt:basepool')) continue;
    if (dropBase && c.pack === 'base') continue;
    const only = c.cata ? 'catacomb' : c.mapOnly; if (!mapOk(only, kind)) continue;
    for (let i = 0; i < (c.count || 1); i++) out.deck.push(c.id);
  }
  return out;
}
// 基本の山札（100枚・紋章22枚）とくらべて、遊び方が大きく変わりそうな点を挙げる
export function deckWarnings(packIds, mapId) {
  // 札のプールが100枚より多ければ100枚を選び、竜の紋章は20〜24枚に収める（engine の buildDeck）。収められないときだけ警告
  const D = compose(packIds, mapId), pool = D.deck, isF = id => !!D.cards[id].fire;
  if (pool.length > 100) {
    const f = pool.filter(isF).length, lo = Math.max(20, 100 - (pool.length - f)), hi = Math.min(24, f);
    const out = []; if (lo > hi) out.push(`竜の紋章の札が${f < 20 ? '足りず' : '多すぎて'}、山札100枚の紋章を20〜24枚に収められない（${f < 20 ? f : lo}枚になる）。`);
    if (pool.every(id => D.cards[id].noStart)) out.push('どの札も強めの小拡張の札で、最初の列から強い札が並ぶ。');
    return { n: 100, pool: pool.length, fire: Math.min(Math.max(20, Math.round(f * 100 / pool.length)), 24), warnings: out };
  }
  const n = pool.length, fire = pool.filter(isF).length, rate = n ? fire / n : 0;
  const out = [];
  if (n < 30) out.push(`ダンジョンの山札が${n}枚しかない（基本は100枚）。途中で山札が尽きて、ダンジョンの列が補充されなくなることがある。`);
  if (rate < 0.16) out.push(`竜の紋章の札が${fire}枚（${Math.round(rate * 100)}%）と少ない（基本は22%）。列に紋章が出にくく、竜の襲撃が起きにくい。`);
  if (rate > 0.3) out.push(`竜の紋章の札が${fire}枚（${Math.round(rate * 100)}%）と多い（基本は22%）。竜の襲撃が起きやすい。`);
  if (n && D.deck.every(id => D.cards[id].noStart)) out.push('どの札も強めの小拡張の札で、最初の列から強い札が並ぶ。');
  return { n, pool: n, fire, warnings: out };
}
function mergeById(a, b) {
  const m = new Map(a.map(x => [x.id, x]));
  for (const x of b) m.set(x.id, x);
  return [...m.values()];
}
export function allMaps(packIds = []) {
  const ids = ['base', ...packIds.filter(x => x !== 'base' && !isOpt(x))];
  const r = GEN_MAPS.map(m => ({ id: m.id, name: m.name, pack: m.pack || 'base' }));
  for (const id of ids) for (const m of PACK_BY_ID[id]?.maps || []) r.push({ id: m.id, name: m.name, pack: id });
  return r;
}
