// 地図の指紋: 同じ種からどの環境でも同じ地図ができるかを確かめる（2026.12.16）。
// 以前は並べ替え（sort）の比べ方の中でくじを引いていたため、Node とブラウザで、
// 同じブラウザでも最適化の前後で、同じ種から違う地図ができていた。
//   Node:     tests/test.js が checkMapPrints() を呼ぶ。
//   ブラウザ: 開発用サーバーで開いたページのコンソールで
//             (await import('/tests/mapprint.js')).checkMapPrints()
// 地図の作り方をわざと変えたときは、Node で mapPrints().all を出して EXPECTED を書き換える。
import { MAP_GEN } from '../src/packs/index.js';

export const EXPECTED = 4199039443; // 2026.12.17 奈落の大竜窟の崩落までのカウントダウンをほかの地図と同じに（rules.countdown を外した）。その前: 2026.12.16 奈落の大竜窟: 最下層を網の目＋錠・剣の門・一方通行（入口2〜3・秘宝4つ・2つ目の秘宝は寄り道足4）、地上へは出口1つだけ＋出口の関所。ほかの地図は120個ずつ同じと確かめた
const SEEDS = [1, 12345, 4173424048];
const hash = s => { let x = 0; for (let i = 0; i < s.length; i++) x = (Math.imul(x, 31) + s.charCodeAt(i)) >>> 0; return x; };

// 種類ごと・種ごとの地図の指紋と、全部をまとめた指紋
export function mapPrints() {
  const each = [];
  for (const k of Object.keys(MAP_GEN)) for (const seed of SEEDS) each.push(k + ':' + seed + ' ' + hash(JSON.stringify(MAP_GEN[k](seed))));
  return { all: hash(each.join('|')), each };
}

// 並べ替えを別の安定な方法（挿入ソート）に差し替えても同じ地図ができるか。
// 比べ方の中でくじを引いていると、比べる回数と順番が変わって地図がずれるので見つかる
function insertionSort(cmp) {
  const c = cmp ?? ((x, y) => { const a = String(x), b = String(y); return a < b ? -1 : a > b ? 1 : 0; });
  for (let i = 1; i < this.length; i++) {
    const v = this[i]; let j = i - 1;
    while (j >= 0 && c(this[j], v) > 0) { this[j + 1] = this[j]; j--; }
    this[j + 1] = v;
  }
  return this;
}
export function sortIndependent() {
  const native = mapPrints().each, orig = Array.prototype.sort;
  let other;
  try { Array.prototype.sort = insertionSort; other = mapPrints().each; } finally { Array.prototype.sort = orig; }
  return native.filter((x, i) => x !== other[i]);
}

// 指紋が EXPECTED と同じか・並べ替えの方法に左右されないか・続けて作っても同じか
export function checkMapPrints() {
  const { all } = mapPrints();
  const sortDiff = sortIndependent();
  const rep = new Set(); for (let i = 0; i < 20; i++) rep.add(hash(JSON.stringify(MAP_GEN.random(12345))));
  const problems = [];
  if (all !== EXPECTED) problems.push(`指紋が違う（${all}、期待 ${EXPECTED}）`);
  if (sortDiff.length) problems.push('並べ替えの方法で地図が変わる: ' + sortDiff.slice(0, 3).join(' / '));
  if (rep.size !== 1) problems.push(`同じ種で続けて作ると地図が変わる（${rep.size}通り）`);
  return { ok: !problems.length, all, problems };
}
