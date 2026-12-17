// CPU。dispatch に渡す行動を1つ返す。
import { defs, card, exits, canMove, moveCost, capacity, adjacent, isDeep, supply, room, canBuy, secretDef, rotateChoices, PART_KINDS, shopAt, itemPrice, dangerCount, vpRule, score } from './engine.js';
const purgeTried = new WeakMap(); // 手番ごとに札の処分をした（しようとした）か
const rotTried = new WeakMap(); // 手番ごとに歯車を回そうとした回数（s.ts をキーに）

// 体力の上限（判断のしきい値はこれに対する割合で決める）
const hpMax = s => defs(s).rules.health;
// 秘宝の値打ち（2026.12.16 ユーザーの希望）: 深い所の高い秘宝ほど上乗せして、CPUもできるだけ深く潜る。
// 点どおりに比べると、近くの安い秘宝を拾ってすぐ帰るのが得になり、カウントダウンも早く始まって、最下層へ潜りたい人の遊びが損なわれる。
// 上乗せ = その地図でいちばん安い秘宝との差（基本の地図: 40点 → 65、奈落の大竜窟: 75点 → 120）
const artMin = new WeakMap();
function artU(s, v) {
  const M = defs(s).map; let lo = artMin.get(M);
  if (lo == null) { lo = Math.min(...M.rooms.filter(r => r.artifact).map(r => r.artifact)); artMin.set(M, lo); }
  return v + Math.max(0, v - lo);
}

export function cardValue(s, id, p) {
  if (s.mirror && !s.mirror.shown && card(s, id)?.disguise) return cardValue(s, s.mirror.as, p); // 化けた鏡は化けた札として見る
  const c = card(s, id);
  if (!c) return 0;
  let v = 0;
  // 足は1.3 → 2.5（2026.12.16。手番に1〜2歩しか動けず、足がいちばん足りない。対戦で確かめた）
  // 列に強い怪物がいるほど剣の価値が上がる
  const swW = 0.8 + 0.15 * s.row.filter(id => id && card(s, id).type === 'monster' && card(s, id).sw >= 3).length;
  // デッキの武器の割合が高いほど「ほかの武器が場にあれば」が当たりやすい
  const mine = p ? [...p.deck, ...p.hand, ...p.discard, ...p.play] : [];
  const weaponOdds = Math.min(0.9, 0.25 + 1.2 * mine.filter(x => card(s, x)?.tags?.includes('weapon')).length / Math.max(1, mine.length));
  const walk = ops => {
    for (const o of ops || []) {
      v += (o.sk || 0) * 1 + (o.sw || 0) * swW + (o.bt || 0) * 2.5 + (o.gd || 0) * 0.9 + (o.draw || 0) * 1.4 + (o.heal || 0) * (p.dmg > hpMax(s) * 0.35 ? 1.5 : 0.6);
      v -= (o.cl || 0) * 0.45;
      if (o.tele) v += 1.5;
      if (o.trash) v += 0.6;
      // どれか1つ: いちばんよい選択肢の値（2026.12.16 まで一律1.6。奈落の山札の選べる札・怪物を安く見ていた）
      if (o.choose) { const b = v; let best = 0; for (const opt of o.choose) { const b2 = v; walk(opt); best = Math.max(best, v - b2); v = b2; } v = b + best; }
      // 捨てて引く: 差し引き n−1 枚多く引ける（1枚 1.4）＋いちばん弱い札（ガチャン！など）を捨てられる分。2026.12.16 まで一律 0.8 で安すぎた
      // 物音を移す: 1つ移すごとに 自分の物音−1（0.45）＋相手の物音+1（0.3）。物音が場にないと移せないので少し割り引く
      v += (o.othersCl || 0) * 0.3 + (o.goldBonus || 0) * 0.8 + (o.gemDiscount || 0) * 0.3 + (o.discardDraw ? 1.4 * (o.discardDraw - 1) + 0.8 : 0) + (o.replaceRow ? 0.4 : 0)
        + (o.passCl || 0) * Math.max(1, s.players.filter(q => q.status === 'in').length - 1) * 0.75 * 0.75
        // 錠を通れる（鍵束）: 錠は2歩以上の近道。合鍵がなく、まだ開いていない錠があるときだけ。CPU が実際に錠を通るのは出した手番の5〜11%
        + (o.lockPass && !p?.items?.key && defs(s).map.tunnels.some((t, j) => t.lock && !s.openLocks?.[j]) ? 0.5 : 0)
        + (o.takeAdjacentSecret ? 1.2 : 0) + (o.ignoreCrystal ? 0.4 : 0) + (o.ignoreTunnelMonsters ? 0.5 : 0) + (o.skPerClank || o.skPerClank2 ? 1 : 0)
        + (o.dragonCubesBack || 0) * 0.2 + (o.trashCard || o.trashBurgle ? 0.6 : 0) - (o.dragonAttack ? 2 : 0) - (o.allCl || 0) * 0.2
        + (o.topDeck ? 2.5 : 0) + (o.extraTurn ? 6 : 0) + (o.cycle ? 1.2 : 0) + (o.takeRow ? 4 : 0) + (o.othersDmg || 0) * 0.8
        - (o.othersDraw || 0) * 0.9 - (o.endFire || 0) * 2.2 + (o.medal || 0) * 4
        // 道化のいたずら箱
        + (o.roulette ? 2.6 : 0) + (o.mimic ? 2.4 : 0) + (o.swapRand ? 0.3 : 0) - (o.autopilot ? 0.5 : 0)
        - (o.curse || 0) * 1.8 + (o.othersCurse || 0) * 0.5 * (s.players.length - 1) + Math.min(o.uncurse || 0, (p?.curses || 0) + 0.3) * 1.7 + (o.uncurseHalf ? Math.ceil((p?.curses || 0) / 2) * 1.7 : 0)
        + (o.gainPart || 0) * (defs(s).map.jungle ? 1.3 : defs(s).map.temple ? 0.7 : 0) + (o.freeRotate && s.gears ? 0.8 : 0)
        + (o.ignoreWeb ? (defs(s).map.lair ? 0.6 : 0) : 0) + (o.gainCard ? 4 : 0) + (o.bagBack || 0) * 0.45 - (o.dmg || 0) * 1.2
        + (o.swim ? (defs(s).map.tide && !p?.items?.diving ? 0.8 : 0) : 0)
        + (o.wound || 0) * 1.6 + (o.scale || 0) * 1.1 + (o.glory || 0) * 3 + (o.steal || 0) * 0.8 + (o.mark ? 1.5 : 0) + (o.hold ? 0.7 : 0) + (o.foresee || 0) * 0.15 + (o.scry || 0) * 0.3 + (o.deckGain ? 2.5 : 0)
        + (o.echo ? 0.4 + 1.2 * Math.min(1, mine.filter(x => card(s, x)?.tags?.includes('companion')).length / Math.max(1, mine.length) * 4) : 0) + (o.payday ? 0.4 : 0) + (o.collapse ? 0.7 : 0) + (o.dig ? 1 : 0) + (o.shift ? 0.8 : 0)
        + (o.pick || 0) * (s.revealed ? 0.9 : 0.2) + (o.ghostOut || 0) * ((s.ghosts || 0) > 0 ? 1.3 : 0.3) + (o.reveal ? 0.2 : 0) - (o.addGhost || 0) * 0.3;
      // 条件つき: 当たる見込みで then を、外れる見込みで else を数える（2026.12.16 まで else を数えておらず、宝の匂いなどを安く見ていた）
      if (o.then || o.else) {
        const odds = o.if === 'weapon' ? weaponOdds : o.if === 'flooded' ? 0.35 : o.if === 'cursed' ? ((p?.curses || 0) > 0 ? 0.8 : 0.3) : o.if === 'nocurse' ? ((p?.curses || 0) > 0 ? 0.2 : 0.7) : o.if === 'vein' ? ((p?.veins || 0) > 0 ? 0.95 : 0.4) : o.if === 'parts3' ? (PART_KINDS.reduce((a, k) => a + (p?.parts?.[k] || 0), 0) >= 3 ? 0.95 : 0.4)
          : o.if === 'abyss' ? (p && room(s, p.room)?.abyss ? 0.85 : 0.3) : o.if === 'artifact' ? (p?.artifacts?.length ? 0.95 : 0.35) : o.if === 'key' ? (p?.items?.key ? 0.95 : 0.1) : 0.55;
        if (o.then) { const b = v; walk(o.then); v = b + (v - b) * odds; }
        if (o.else) { const b = v; walk(o.else); v = b + (v - b) * (1 - odds); }
      }
      if (o.per) { const b = v; walk(o.per.ops); v = b + (v - b) * (o.per.tag === 'weapon' ? weaponOdds * 1.5 : 0.8); }
    }
  };
  walk(c.play);
  if (c.migrate) v *= 0.45; // 渡り鳥の札: 1回出すと次の人へ飛んでいく
  if (c.delay) { const b = v; walk(c.delay); v = b + (v - b) * 0.85; }
  if (c.onEscape) { const b = v; walk(c.onEscape); v = b + (v - b) * 0.55; }
  if (c.stash) v += c.stash * 0.45;
  if (c.upkeep) v -= c.upkeep * (p && p.gold < 3 ? 1.4 : 0.8);
  const acq = c.acquire || c.onBuy; if (acq) { const b = v; walk(acq); v = b + (v - b) * 0.4; }
  if (c.react) { const b = v; walk(c.react.ops); v = b + (v - b) * (c.react.on === 'attack' ? 0.45 : 0.25) - 0.3; } // かけつけ: 出たら次の手札が1枚減る
  v += (c.vp || 0) * 0.55 + (c.vpRule ? 1.5 : 0);
  return v;
}

// 最短経路（足の数＋怪物の重み）
function plan(s, pid) {
  const p = s.players[pid], M = defs(s).map;
  const dist = new Map([[p.room, 0]]), prev = new Map(), raw = new Map([[p.room, 0]]);
  const q = [p.room];
  const bpt = bootsPerTurn(s, p), cur = s.turn === pid ? (s.ts?.bt || 0) : 0;
  const weight = e => moveCost(e.t, s, pid) + (e.t.mon || 0) * (p.dmg >= hpMax(s) * 0.55 ? 2.5 : 0.9) + (e.t.noise || 0) * 0.4 + (room(s, e.to)?.flooded && !p.items.diving ? 0.5 : 0) + (e.t.curse || 0) * 2.2 + (e.t.web && s.webs?.[e.t.a + '-' + e.t.b] == null && !(s.turn === pid && s.ts?.sw >= 1) ? 0.5 : 0) + (e.t.lift ? 0.6 : 0) - (s.tparts?.[e.i] ? 0.4 : 0);
  while (q.length) {
    q.sort((a, b) => dist.get(a) - dist.get(b));
    const u = q.shift();
    if (u === 0) continue;
    for (const e of exits(s, u)) {
      // 錠: 合鍵・開いた錠・解錠針のほか、鍵束を出した手番なら、この手番の足で届く範囲だけ通れる
      if (e.t.lock && !p.items.key && !s.openLocks?.[e.i] && !(p.picks > 0) && !(s.turn === pid && s.ts?.lockPass && raw.get(u) + moveCost(e.t, s, pid) <= cur)) continue;
      if (e.t.blade && !(s.turn === pid && (s.ts?.sw || 0) >= e.t.blade)) continue;
      if (e.to === 0 && !p.artifacts.length) continue;
      if (e.t.lift && p.gold < 1) continue;
      const c = moveCost(e.t, s, pid), r0 = raw.get(u), d = dist.get(u) + weight(e) + (room(s, e.to)?.crystal ? 0.5 : 0) + (r0 + c <= cur ? 0 : waitPen(c, bpt));
      if (!dist.has(e.to) || d < dist.get(e.to)) { dist.set(e.to, d); raw.set(e.to, room(s, e.to)?.crystal ? 1e9 : r0 + c); prev.set(e.to, { from: u, e }); q.push(e.to); }
    }
  }
  return { dist, prev };
}
function firstStep(pl, target, start) {
  let cur = target, step = null;
  while (cur !== start) { const pv = pl.prev.get(cur); if (!pv) return null; step = pv.e; cur = pv.from; }
  return step;
}

// ---- 時間と体力の見積もり（2026.12.16）----
// 深層で力尽きる・時間切れになると0点なのに、以前のCPUは「あと何手番あるか」「1手番に何歩動けるか」を見ていなかった。
// 1手番に出せる足の見込み: デッキ全体の平均（条件つきの効果は半分、選ぶ効果は8割、引く札の分を足す）
function bootsPerTurn(s, p) {
  const all = [...p.deck, ...p.hand, ...p.discard, ...p.play];
  let b = 0, d = 0;
  const walk = (ops, w) => { for (const o of ops || []) {
    b += (o.bt || 0) * w; d += ((o.draw || 0) + (o.discardDraw ? o.discardDraw - 1 : 0)) * w;
    if (o.then) walk(o.then, w * 0.5); if (o.else) walk(o.else, w * 0.5);
    if (o.choose) b += Math.max(0, ...o.choose.map(c => c.reduce((a, x) => a + (x.bt || 0), 0))) * w * 0.8;
  } };
  for (const id of all) walk(card(s, id)?.play, 1);
  const n = Math.max(1, all.length);
  return Math.max(0.6, b / n * defs(s).rules.handSize * (1 + d / n));
}
// 通れる通路か（plan と同じ扱い: 鍵・剣の門・昇降機）。lp: 鍵束の「この手番は錠を通れる」を数えるか（この手番の足で届く通路だけ真にする）
function passable(s, pid, e, lp = true) {
  const p = s.players[pid];
  if (e.t.lock && !p.items.key && !s.openLocks?.[e.i] && !(p.picks > 0) && !(lp && s.turn === pid && s.ts?.lockPass)) return false;
  if (e.t.blade && !(s.turn === pid && (s.ts?.sw || 0) >= e.t.blade)) return false;
  if (e.t.lift && p.gold < 1) return false;
  return true;
}
const stepCost = (s, pid, e, bpt = 9) => { const c = moveCost(e.t, s, pid); return c + (room(s, e.to)?.crystal ? 1 : 0) + waitPen(c, bpt); }; // 水晶洞は入ると止まるので足1つ分の損と見る
// 1手番に出せる足より高い通路は、足がそろう手番を待つことになる（2026.12.16 足跡の通路の前で何手番も立ち止まっていた）
function waitPen(c, bpt) { const g = c - Math.max(1, bpt); return g > 0 ? g * 2.5 : 0; }
// 各部屋から goal（関数）までの足の数（通路を逆向きにたどる）
function distTo(s, pid, isGoal, bpt = bootsPerTurn(s, s.players[pid])) {
  const M = defs(s).map, rev = new Map(), d = new Map(), q = [];
  for (const r of M.rooms) for (const e of exits(s, r.id)) { if (!passable(s, pid, e, false)) continue; let a = rev.get(e.to); if (!a) rev.set(e.to, a = []); a.push({ from: r.id, w: stepCost(s, pid, e, bpt) }); }
  for (const id of [0, ...M.rooms.map(r => r.id)]) if (isGoal(id)) { d.set(id, 0); q.push(id); }
  while (q.length) { q.sort((a, b) => d.get(a) - d.get(b)); const v = q.shift(); for (const { from, w } of rev.get(v) || []) { const nd = d.get(v) + w; if (!d.has(from) || nd < d.get(from)) { d.set(from, nd); q.push(from); } } }
  return d;
}
// 部屋 start から各部屋までの足の見込み（入口選び用。この手番の足は数えず、地上へは出ない）
function costFrom(s, pid, start, bpt = bootsPerTurn(s, s.players[pid])) {
  const d = new Map([[start, 0]]), q = [start];
  while (q.length) { q.sort((a, b) => d.get(a) - d.get(b)); const u = q.shift();
    for (const e of exits(s, u)) { if (e.to === 0 || !passable(s, pid, e, false)) continue; const nd = d.get(u) + stepCost(s, pid, e, bpt); if (!d.has(e.to) || nd < d.get(e.to)) { d.set(e.to, nd); q.push(e.to); } } }
  return d;
}
// いまの部屋から各部屋までの足の数
function distFromHere(s, pid, bpt = bootsPerTurn(s, s.players[pid])) {
  const p = s.players[pid], d = new Map([[p.room, 0]]), q = [p.room], raw = new Map([[p.room, 0]]), cur = s.turn === pid ? (s.ts?.bt || 0) : 0;
  while (q.length) { q.sort((a, b) => d.get(a) - d.get(b)); const u = q.shift(); if (u === 0) continue;
    for (const e of exits(s, u)) { const c = moveCost(e.t, s, pid), r0 = raw.get(u); if (!passable(s, pid, e, r0 + c <= cur) || (e.to === 0 && !p.artifacts.length)) continue; const nd = d.get(u) + (r0 + c <= cur ? stepCost(s, pid, e) : stepCost(s, pid, e, bpt)); if (!d.has(e.to) || nd < d.get(e.to)) { d.set(e.to, nd); raw.set(e.to, room(s, e.to)?.crystal ? 1e9 : r0 + c); q.push(e.to); } } }
  return d;
}
// 竜の襲撃1回で自分が受けるダメージの見込み（霊の玉は全員に当たる）
function hitPerAttack(s, pid, extra = 0) {
  const R = defs(s).rules, p = s.players[pid];
  const n = R.rageTrack[s.rage] + extra + dangerCount(s);
  const tot = s.dragon + (s.ghosts || 0) + s.players.reduce((a, q) => a + q.bag + q.clank, 0);
  return tot ? n * (p.bag + p.clank + (s.ghosts || 0)) / tot : 0;
}
// 残りの手番（いまの手番を含む）。カウントダウン中は確定。まだなら、秘宝を持つほかの人がいちばん早く出口に着く見込み＋カウントダウン
function timing(s, pid) {
  const p = s.players[pid], R = defs(s).rules, L = R.countdown.length;
  const bpt = bootsPerTurn(s, p), mine = s.turn === pid, cur = mine ? (s.ts?.bt || 0) : 0;
  const toExit = distTo(s, pid, id => id === 0, bpt), toSafe = distTo(s, pid, id => id === 0 || !isDeep(s, id), bpt), fwd = distFromHere(s, pid, bpt);
  let left = Infinity, cdIn = 0; // cdIn: カウントダウンが始まるまでの手番の見込み
  if (s.countdown) left = L - s.countdown.step;
  else { cdIn = Infinity; s.players.forEach((q, j) => { if (j === pid || q.status !== 'in' || !q.artifacts.length) return; const d = toExit.get(q.room); if (d != null) cdIn = Math.min(cdIn, Math.ceil(d / Math.max(1, bootsPerTurn(s, q)) * 1)); }); left = cdIn + L - 1; }
  const avail = left === Infinity ? Infinity : cur + Math.max(0, left - (mine ? 1 : 0)) * bpt;
  // 1手番あたりの竜のダメージの見込み: カウントダウン前は襲撃0.6回、カウントダウン中は1.3回（追加の玉つき）。
  // 道のりの途中でカウントダウンが始まりそうなら、その先は激しいほうで数える
  const calm = 0.6 * hitPerAttack(s, pid), storm = 1.3 * hitPerAttack(s, pid, s.countdown ? R.countdown[s.countdown.step] ?? 2 : 2);
  const riskTurns = k => Math.min(k, cdIn) * calm + Math.max(0, k - cdIn) * storm;
  // そこへ行ってから浅い層へ戻るまでに受けそうなダメージ（ばらつきの分を足す）
  const riskRaw = rid => { if (!isDeep(s, rid) && !isDeep(s, p.room)) return 0; const k = Math.max(0, Math.ceil(((fwd.get(rid) ?? 99) + (toSafe.get(rid) ?? 99) - cur) / bpt)) + 1; return riskTurns(k); };
  const riskVia = rid => { const D = riskRaw(rid); return D + 1.3 * Math.sqrt(D); };
  const perTurn = s.countdown ? storm : calm;
  return { toExit, toSafe, fwd, bpt, left, cur, avail, perTurn, riskVia, riskRaw, deep: isDeep(s, p.room), exitD: p.artifacts.length ? toExit.get(p.room) ?? 1e9 : 1e9, safeD: toSafe.get(p.room) ?? 1e9 };
}
// 近い浅い層の部屋（足の数、同じなら plan の重みで）
function nearestSafe(s, T, pl) {
  let b = null, bd = 1e9;
  for (const [rid, d] of T.fwd) { if (rid === 0 || isDeep(s, rid)) continue; const v = d * 10 + (pl.dist.get(rid) ?? 99) * 0.01; if (v < bd) { bd = v; b = rid; } }
  return b;
}

function chooseTarget(s, pid) {
  const p = s.players[pid], R = defs(s).rules;
  const pl = plan(s, pid);
  const hp = R.health - p.dmg;
  const T = timing(s, pid);
  // 深層にいて、時間（あと1手番の余裕もない）か体力（浅い層に着くまでに尽きそう）が危ない → 浅い層へ。秘宝を持っていて出口に間に合うなら出口へ
  if (T.deep && (T.avail - T.safeD < T.bpt * 1.2 || hp - T.riskVia(p.room) <= 2)) {
    if (p.artifacts.length && T.exitD <= T.avail) return { target: 0, pl, T };
    const sr = nearestSafe(s, T, pl); if (sr != null) return { target: sr, pl, T };
  }
  // 寄り道してよいか: そこへ行ってから浅い層へ戻れる・秘宝があるなら出口に間に合う・体力が持つ
  const okVia = rid => { const th = T.fwd.get(rid) ?? 1e9;
    if (th + (T.toSafe.get(rid) ?? 1e9) > T.avail) return false;
    if (p.artifacts.length && T.exitD <= T.avail && th + (T.toExit.get(rid) ?? 1e9) > T.avail) return false;
    return hp - T.riskVia(rid) > 2; };
  const danger = (R.rageTrack[s.rage] + (s.countdown ? 2 : 0)) * (p.clank + p.bag + 1) / (s.dragon + 4 + s.players.reduce((a, q) => a + q.bag + q.clank, 0));
  // 背負い袋があって、まだ持てるなら2つ目の秘宝も探す（2026.12.16 以前は20点以上を持つとすぐ帰り、買った袋が無駄になっていた）
  const wantOut = p.artifacts.length && (p.artifacts.length >= capacity(p) || hp <= hpMax(s) * 0.45 || s.countdown || s.round > 14 || T.avail - T.exitD < T.bpt * 1.5);
  // 地下墓地: 2歩以内の仕掛け（祠・錠前の部屋・蛙の祭壇・泉）には寄り道する
  if (s.revealed && !(wantOut && s.countdown)) {
    let fb = null, fd = wantOut ? 1.5 : 2.5;
    for (const [rid, d] of pl.dist) {
      if (rid === 0 || rid === p.room || d > fd || !okVia(rid)) continue;
      const rr = room(s, rid), st = s.rooms[rid];
      const f = (rr.shrine && !p.shrines.includes(rid)) || (rr.vault && !st.opened && p.picks > 0) || (rr.idol && s.idols > 0 && !s.ts?.idol) || (rr.spring && p.dmg >= 3 && !p.artifacts.length && !s.countdown) || (rr.altar && !st.altar?.[pid] && (s.ts?.sw || 0) >= (R.altarSw || 2));
      if (f) { fb = rid; fd = d; }
    }
    if (fb != null) return { target: fb, pl, T };
  }
  if (wantOut) return { target: 0, pl, T };
  // 寄り道の危なさ（2026.12.16）: 「足が間に合う見込み×体力が持つ見込み」が半分未満なら行かない。それ以外は「深層で倒れたら失う点×しくじる見込み」を値打ちから引く
  const Phi = z => 1 / (1 + Math.exp(-1.702 * z)), kFut = Math.max(0, T.left - (s.turn === pid ? 1 : 0));
  const pBoots = need => T.left === Infinity ? 1 : need >= 1e8 ? 0 : Phi((T.cur + kFut * T.bpt - need + 0.5) / (Math.sqrt(kFut * T.bpt * 0.6) + 0.35));
  const atRisk = Math.max(0, score(s, pid).total);
  const evP = rid => { const th = T.fwd.get(rid) ?? 1e9, pS = pBoots(th + (T.toSafe.get(rid) ?? 1e9)), D = T.riskRaw(rid); return pS * Phi((hp - D - 0.5) / Math.sqrt(D + 0.3)); };
  const evPen = (rid, v) => { const th = T.fwd.get(rid) ?? 1e9, pS = pBoots(th + (T.toSafe.get(rid) ?? 1e9));
    return (1 - evP(rid)) * (atRisk + Math.max(0, v)) + (p.artifacts.length && T.exitD <= T.avail ? (1 - pBoots(th + (T.toExit.get(rid) ?? 1e9))) * R.escapeBonus * pS : 0); };
  let best = null, bv = -1e9;
  for (const [rid, d] of pl.dist) {
    if (rid === 0 || evP(rid) < 0.5) continue;
    const st = s.rooms[rid];
    let v = 0;
    if (st.artifact && p.artifacts.length < capacity(p)) {
      const deep = isDeep(s, rid);
      v += artU(s, st.artifact) * (hp >= hpMax(s) * 0.65 || !deep ? 1 : 0.4);
    }
    if (st.secrets.length && !p.took[rid]) v += 3;
    if (room(s, rid).market && p.gold >= R.marketPrice) v += 6;
    if (room(s, rid).abyssShop) { // 奈落の商人: 背負い袋（金貨12）・宝冠（金貨10で15点）・深淵の脚甲／竜骨の籠手（金貨8、手番ごとに足+1／剣+2）
      const m = s.market;
      if (p.gold >= 12 && !p.artifacts.length && !p.items.bag && m.nk_bag > 0) v += 6;
      if (p.gold >= 10 && m.nk_kanmuri > 0) v += 5;
      if (p.gold >= 8 && ((m.nk_kyakko > 0 && !p.items.nk_kyakko) || (m.nk_kote > 0 && !p.items.nk_kote))) v += 4;
    }
    // 地下墓地の仕掛け
    const rr = room(s, rid);
    if (rr.shrine && !p.shrines?.includes(rid)) v += (p.shrines.length + 1) * 2 + 4;
    if (rr.vault && !st.opened && p.picks > 0) v += rr.vault === 'chest' ? 11 : rr.vault === 'cell' ? 10 : 8;
    if (rr.spring && p.dmg >= 3 && !p.artifacts.length && !s.countdown) v += 5;
    if (rr.altar && !st.altar?.[pid] && (s.ts?.sw || 0) >= (R.altarSw || 2)) v += 7;
    if (rr.idol && s.idols > 0) v += 10;
    if (rr.vein && s.veins?.[rid] == null && s.turn === pid && (s.ts?.sk || 0) >= rr.vein.cost) v += rr.vein.gold + ((p.veins || 0) < 3 ? 9 : 3);
    if (rr.cocoon && !s.cocoonOpen?.[rid] && s.turn === pid && (s.ts?.sw || 0) >= 1) v += rr.cocoonGold || (rr.secret === 'big' ? 6 : 3);
    if (v <= 0) continue;
    const sc = v - d * 2.2 - evPen(rid, v);
    if (sc > bv) { bv = sc; best = rid; }
  }
  if (best == null) return { target: p.artifacts.length ? 0 : null, pl, T };
  return { target: best, pl, T };
}

export function botAction(s, pid) {
  const p = s.players[pid], D = defs(s), R = D.rules, ts = s.ts;
  const pd = s.pend;
  if (pd && pd.pid === pid) {
    switch (pd.kind) {
      case 'bonus': { // 足 > 剣 > 金 > 技 の順に好む。解錠針は、開いていない錠がある地図なら剣の次
        const lockMap = D.map.tunnels.some((t, j) => t.lock && !s.openLocks?.[j]);
        const pref = lockMap ? ['boots', 'toishi', 'pick1', 'coin2', 'kotsu'] : ['boots', 'toishi', 'coin2', 'kotsu', 'pick1'];
        let bi = 0; pd.opts.forEach((id, i) => { if (pref.indexOf(id) >= 0 && (pref.indexOf(id) < pref.indexOf(pd.opts[bi]) || pref.indexOf(pd.opts[bi]) < 0)) bi = i; });
        return { i: bi };
      }
      case 'entrance': { // どの入口から潜るか: 近くの秘密（先に選んだ人のほうが近い・同じなら先に動くので取られやすい）と、秘宝までの遠さ・混み具合
        const bpt = bootsPerTurn(s, p), placed = s.players.map((q, j) => (j !== pid && !q.atGate && q.status === 'in' ? j : -1)).filter(j => j >= 0);
        const dP = placed.map(j => costFrom(s, pid, s.players[j].room, bpt));
        const secs = D.map.rooms.filter(r => !r.deep && (s.rooms[r.id]?.secrets || []).length), arts = D.map.rooms.filter(r => s.rooms[r.id]?.artifact);
        let bi = 0, bv = -Infinity;
        pd.opts.forEach((e, i) => {
          const d = costFrom(s, pid, e, bpt); let v = 0;
          for (const r of secs) { const x = d.get(r.id); if (x == null) continue; let w = 1 / (1 + Math.max(0, x - 2) * 0.6); if (dP.some(dp => (dp.get(r.id) ?? 99) <= x)) w *= 0.25; v += w; }
          v -= Math.min(99, ...arts.map(r => d.get(r.id) ?? 99)) * 0.05;
          v -= placed.filter(j => s.players[j].room === e).length * 0.3;
          if (v > bv) { bv = v; bi = i; }
        });
        return { i: bi };
      }
      case 'choose': {
        if (pd.opts.some(o => o.some(x => x.setGear))) { const k = bestGear(s, pid, pd.opts); return { i: k >= 0 ? k : pd.opts.length - 1 }; }
        if (pd.opts.some(o => o.some(x => x.holdRow != null))) { let bi = pd.opts.length - 1, bv = 2; pd.opts.forEach((o, i) => { const r = o[0]?.holdRow; if (r == null) return; const v = cardValue(s, s.row[r], p) + (card(s, s.row[r]).cost || 0) * 0.3 - (card(s, s.row[r]).type === 'monster' ? 1 : 0); if (v > bv) { bv = v; bi = i; } }); return { i: bi }; }
        if (pd.opts.some(o => o.some(x => x.takeGuard))) { let bi = 0; pd.opts.forEach((o, i) => { if ((p.parts[o[0].takeGuard] || 0) > (p.parts[pd.opts[bi][0].takeGuard] || 0)) bi = i; }); return { i: bi }; }
        { const k = pd.opts.findIndex(o => o.some(x => x.cocoonCut)); if (k >= 0) return { i: k }; }
        let bi = 0, bv = -1;
        pd.opts.forEach((o, i) => { const v = o.reduce((a, x) => a + (x.sk || 0) + (x.sw || 0) * (ts.sw < 3 ? 1 : 0.5) + (x.bt || 0) * 1.3 + (x.gd || 0) * 0.9 + (x.heal || 0) * (p.dmg > hpMax(s) * 0.35 ? 1.5 : 0.5) + (x.draw || 0) * 1.4 - (x.cl || 0) * 0.5 - (x.dragonAttack ? 4 : 0) + (x.tele || x.takeAdjacentSecret ? 1.2 : 0) + (x.trash ? 0.5 : 0) + (x.medal ? 4.5 : 0) + (x.bagBack || 0) * Math.min(1, (p.bag || 0) / 2) * 0.6 - (x.dmg || 0) * (p.dmg >= hpMax(s) - 3 ? 4 : 1.2), 0); if (v > bv) { bv = v; bi = i; } });
        return { i: bi };
      }
      case 'tele': {
        const { target, pl } = chooseTarget(s, pid);
        let best = pd.to[0], bd = 1e9;
        for (const r of pd.to) { const d = target == null ? 0 : distFrom(s, pid, r, target); if (d < bd) { bd = d; best = r; } }
        return { room: best };
      }
      case 'upkeep': { // 給金の高い札から、払える分だけ残す
        const ord = pd.cards.map((id, i) => i).sort((x, y) => cardValue(s, pd.cards[y], p) - cardValue(s, pd.cards[x], p)); let g = p.gold; const keep = [];
        for (const i of ord) { const n = card(s, pd.cards[i]).upkeep; if (n <= g) { g -= n; keep.push(i); } }
        return { keep };
      }
      case 'give': { // ガチャン・マイナス点の札を押しつける
        const i = p.discard.findIndex(id => { const c = card(s, id); return id === 'gachan' || (c.vp || 0) < 0; });
        return i >= 0 ? { i } : { skip: true };
      }
      case 'aside': { // ガチャンをしまう（点はそのまま）
        let i = p.hand.findIndex(c => c === 'gachan'); if (i >= 0) return { zone: 'hand', i };
        i = p.discard.findIndex(c => c === 'gachan'); if (i >= 0) return { zone: 'discard', i };
        return { skip: true };
      }
      case 'trash': {
        let i = p.hand.findIndex(c => c === 'gachan');
        if (i >= 0) return { zone: 'hand', i };
        i = p.discard.findIndex(c => c === 'gachan');
        if (i >= 0) return { zone: 'discard', i };
        // 金貨を払う処分（札の処分）: 山札のガチャン！を先に。ガチャン！がもうなければやめる（忍び足に金貨4は損）
        if (pd.price) return pd.deck && p.deck.includes('gachan') ? { zone: 'deck', id: 'gachan' } : { skip: true };
        i = p.discard.findIndex(c => c === 'shinobi');
        if (i >= 0) return { zone: 'discard', i };
        if (pd.deck) { if (p.deck.includes('gachan')) return { zone: 'deck', id: 'gachan' }; if (p.deck.includes('shinobi')) return { zone: 'deck', id: 'shinobi' }; i = p.hand.findIndex(c => c === 'shinobi'); if (i >= 0) return { zone: 'hand', i }; }
        return { skip: true };
      }
      case 'cycle': { // 音（ガチャン）と弱い札を捨てる
        const is = []; p.hand.forEach((c, j) => { if (c === 'gachan' || cardValue(s, c, p) < 1.2) is.push(j); });
        return { is };
      }
      case 'takeRow': {
        let bi = pd.rows[0], bv = -1e9;
        for (const i of pd.rows) { const id = s.row[i], v = cardValue(s, id, p) + card(s, id).cost * 0.3; if (v > bv) { bv = v; bi = i; } }
        return { row: bi };
      }
      case 'discardDraw': {
        let i = p.hand.findIndex(c => c === 'gachan');
        if (i < 0) { let lo = 1e9; p.hand.forEach((c, j) => { const v = cardValue(s, c, p); if (v < lo) { lo = v; i = j; } }); if (lo > 1.5) i = -1; }
        return i >= 0 ? { i } : { skip: true };
      }
      case 'replaceRow': {
        // 危険札か、竜の紋章付きの手の届かない札を入れ替える
        const i = s.row.findIndex(id => id && (card(s, id).danger || (card(s, id).type === 'monster' && card(s, id).sw > ts.sw + 2)));
        return i >= 0 ? { row: i } : { skip: true };
      }
      case 'adjSecret': return { room: pd.to[0] };
      case 'scry': { // 物音の札・マイナス点の札を捨て札へ
        const is = []; pd.cards.forEach((id, i) => { const c = card(s, id); if (c && ((c.play || []).some(o => o.cl > 0) || (c.vp || 0) < 0)) is.push(i); });
        return { is };
      }
      case 'deckGain': {
        let bi = null, bv = -1e9; for (const i of pd.ok) { const v = cardValue(s, pd.cards[i], p) + (card(s, pd.cards[i]).cost || 0) * 0.3; if (v > bv) { bv = v; bi = i; } }
        return bi == null ? { skip: true } : { i: bi };
      }
      case 'foresee': { // 竜の紋章・危険・手の届かない怪物を底へ
        const is = []; pd.cards.forEach((id, i) => { const c = card(s, id); if (c && (c.fire || c.danger || (c.type === 'monster' && c.sw >= 5))) is.push(i); });
        return { is };
      }
      case 'roompick': {
        if (pd.op === 'shiftFrom') return { room: pd.to[0] };
        if (pd.op === 'shiftTo') { const pl = plan(s, pid); let b = pd.to[0], bd = 1e9; for (const r of pd.to) { const d = pl.dist.get(r) ?? 1e9; if (d < bd) { bd = d; b = r; } } return { room: b }; }
        const { target } = chooseTarget(s, pid); if (target == null) return { room: pd.to[0] };
        let b = pd.to[0], bd = 1e9; for (const r of pd.to) { const d = distFrom(s, pid, r, target); if (d < bd) { bd = d; b = r; } } return { room: b };
      }
      case 'artifact': {
        // 通りがかりの秘宝（2026.12.16）: 取ると持てる数がいっぱいになるのに、もっと高い秘宝を目指しているなら取らない。
        // 以前は深い秘宝へ向かう途中の部屋の安い秘宝を拾って、そのまま帰っていた
        if (p.artifacts.length + 1 >= capacity(p)) {
          const { target } = chooseTarget(s, pid);
          const a = target != null && target !== p.room && target !== 0 ? s.rooms[target]?.artifact : null;
          if (a && a > pd.v) return { take: false };
        }
        return { take: true };
      }
    }
  }
  if (s.turn !== pid) return null;
  // 隠し金庫: 終盤（カウントダウン中・秘宝を持っている・12ラウンド目以降）なら伏せる
  { const k = p.hand.findIndex(id => card(s, id)?.stash); if (k >= 0 && (s.countdown || p.artifacts.length || s.round >= 12)) return { t: 'stash', i: k }; }
  // 出す順（2026.12.16）: 「ほかの武器・仲間・宝石が場にあれば」の札は、ほかの札を出してから。引く札は先に（引いた札も同じ順で出せる）
  // 捨てて引く札（手形）も先に（手札が空だと何も起きず、ガチャン！を先に出すと捨てる札がなくなる）。物音を移す札は最後に（ほかの札の物音も移せる）
  if (p.hand.length) {
    const needsTag = ops => (ops || []).some(o => (o.if && ['weapon', 'companion', 'gem'].includes(o.if)) || o.per || needsTag(o.then));
    let bi = 0, bs = -1e9;
    p.hand.forEach((id, i) => { const c = card(s, id), ops = c?.play || [], sc = ops.some(o => o.passCl) ? -1 : (needsTag(ops) ? 0 : 4) + (ops.some(o => o.draw || o.discardDraw) ? 2 : 0) + (c?.tags?.length ? 1 : 0); if (sc > bs) { bs = sc; bi = i; } });
    return { t: 'play', i: bi };
  }
  { const id = p.deck.find(x => card(s, x).bottom); if (id) return { t: 'playDeck', id }; }
  // 取っておいた秘密を使う
  for (const id of p.secrets) {
    if (id === 'hush' && p.clank >= 2) return { t: 'secret', id };
    if (id === 'focus' || id === 'focus2') return { t: 'secret', id };
    if (id === 'boots' || id === 'kokyu') return { t: 'secret', id };
    if (id === 'goriki' && s.row.some(x => x && card(s, x).type === 'monster' && card(s, x).sw > ts.sw && card(s, x).sw <= ts.sw + 2)) return { t: 'secret', id };
    { const h = (secretDef(s, id)?.use || []).reduce((t, o) => t + (o.heal || 0), 0); if (h && p.dmg >= h) return { t: 'secret', id }; }
  }
  // 奈落の商人（最下層のいちばん奥）
  const sh = shopAt(s, pid), can = id => { const m = D.market.find(x => x.id === id); return m && s.market[id] > 0 && p.gold >= itemPrice(s, m); };
  if (sh.abyss) {
    if (can('nk_bag') && !p.items.bag && !s.countdown) return { t: 'market', item: 'nk_bag' };
    if (can('nk_kyakko') && !p.items.nk_kyakko) return { t: 'market', item: 'nk_kyakko' };
    if (can('nk_yaku') && (p.dmg >= 3 || p.bag >= 4)) return { t: 'market', item: 'nk_yaku' };
    if (can('nk_kanmuri')) return { t: 'market', item: 'nk_kanmuri' };
    if (can('nk_kote') && !p.items.nk_kote) return { t: 'market', item: 'nk_kote' };
  }
  // 札の処分（奈落の大竜窟の市場）: ガチャン！を1手番1枚、8ラウンドまで（2026.12.16 金貨は点なので、忍び足や終盤の処分は損だった）
  if (sh.market && can('purge') && !purgeTried.get(ts) && !s.countdown && s.round <= 8 && [...p.hand, ...p.discard, ...p.deck].includes('gachan')) { purgeTried.set(ts, 1); return { t: 'market', item: 'purge' }; }
  // 市場
  // 時戻しの砂時計（金貨5で8点・自分の玉を3つ戻す）: 袋に自分の玉が2つ以上あれば冠より先に（冠は金貨6なので、この門の外で見る）
  if (sh.market && can('tokimodoshi') && p.bag >= 2 && !s.countdown) return { t: 'market', item: 'tokimodoshi' };
  if (sh.market && p.gold >= R.marketPrice) {
    if (!p.items.bag && s.market.bag > 0 && p.artifacts.length >= 1 && !s.countdown) return { t: 'market', item: 'bag' };
    if (s.market.diving > 0 && !p.items.diving && !p.artifacts.length && !s.countdown) return { t: 'market', item: 'diving' };
    if (s.market.crown > 0) return { t: 'market', item: 'crown' };
    if (can('tokimodoshi') && (p.bag >= 2 || !(s.market.crown > 0))) return { t: 'market', item: 'tokimodoshi' }; // 金貨5で8点（冠の次に得）
    if (s.market.gofu > 0 && (p.dmg >= 1 || p.gold >= R.marketPrice + 3)) return { t: 'market', item: 'gofu' };
    if (!p.items.key && s.market.key > 0) return { t: 'market', item: 'key' };
  }
  // 歯車の部屋: 部品を使って回すと目的地へ近くなるなら回す（1手番2回まで）
  if (s.gears && (rotTried.get(ts) || 0) < 2) { const { opts } = rotateChoices(s, pid, true); if (opts.length && bestGear(s, pid, opts) >= 0) { rotTried.set(ts, (rotTried.get(ts) || 0) + 1); return { t: 'rotate' }; } }
  // 移動（足を先に使い切る）
  const { target, pl, T } = chooseTarget(s, pid);
  if (target != null && target !== p.room) {
    const e = firstStep(pl, target, p.room);
    if (e && canMove(s, pid, e).ok) {
      // 脱出すると、その手番の残りの技・剣はもう使えない → 先に点になる札・怪物を取る（2026.12.16。以前は平均で技4.8を捨てていた）
      if (e.to === 0) { const b = shopping(s, pid, 0); if (b) return b; }
      const hurt = Math.max(0, (e.t.mon || 0) - ts.sw);
      if (!(hurt && R.health - p.dmg <= hurt + 1)) return { t: 'move', tunnel: e.i };
    }
    // その一歩は足りない・危ない → 払える別の一歩で目的地に近づけるなら、そちらへ（2026.12.16）
    if (e) {
      const dT = distTo(s, pid, id => id === target, T.bpt), here = dT.get(p.room) ?? 1e9;
      let bx = null, bd = here;
      for (const x of exits(s, p.room)) {
        if (x.i === e.i || !passable(s, pid, x) || !canMove(s, pid, x).ok || (x.to === 0 && !p.artifacts.length)) continue;
        const hx = Math.max(0, (x.t.mon || 0) - ts.sw); if (hx && R.health - p.dmg <= hx + 1) continue;
        const v = dT.get(x.to) ?? 1e9; if (v < bd) { bd = v; bx = x; }
      }
      if (bx) return { t: 'move', tunnel: bx.i };
    }
  }
  // 鉱脈を掘る（掘るとその手番は歩けないので、動き終わってから）
  { const rr = room(s, p.room); if (rr?.vein && s.veins?.[p.room] == null && ts.sk >= rr.vein.cost) return { t: 'mine' }; }
  // 雇う: 剣が足りないが金貨があるなら
  for (let i = 0; i < s.row.length; i++) { const id = s.row[i]; if (!id) continue; const c = card(s, id); if (c.hire && ts.sw < c.sw && p.gold >= c.hire.gold && !s.countdown) { const can = canBuy(s, pid, id, i); if (can.ok || /^剣が/.test(can.why)) return { t: 'hire', row: i }; } }
  // 竜鱗: あと1つで倒せる怪物・買える札があれば替える
  if (p.scales > 0) {
    for (let i = 0; i < s.row.length; i++) { const id = s.row[i]; if (!id) continue; const c = card(s, id);
      if (c.type === 'monster' && c.sw === ts.sw + 1) { ts.sw++; const ok = canBuy(s, pid, id, i).ok; ts.sw--; if (ok) return { t: 'spendScale', as: 'sw' }; }
      if (c.type === 'card' && cardValue(s, id, p) >= 2.2) { ts.sk++; const ok = canBuy(s, pid, id, i).ok; ts.sk--; if (ok && !canBuy(s, pid, id, i).ok) return { t: 'spendScale', as: 'sk' }; } }
  }
  // 怪物退治・購入。終盤（残りの手番で、買った札があまり出せない）は効果を軽く、点を重く見る
  { const b = shopping(s, pid, lateFactor(s, pid, T)); if (b) return b; }
  // 水没した部屋で手番を始めたら、終わる前に乾いた部屋へ出る（潮騒の洞窟）
  if (ts.wet && room(s, p.room)?.flooded) {
    const e = exits(s, p.room).filter(x => x.to !== 0 && !room(s, x.to)?.flooded && canMove(s, pid, x).ok && !((x.t.mon || 0) > ts.sw))[0];
    if (e) return { t: 'move', tunnel: e.i };
  }
  return { t: 'end' };
}
// 怪物退治と購入。lf: 買った札がこのあと出せる見込み（1=ふだん、0=もう出せない＝脱出の直前・最後の手番）
function shopping(s, pid, lf) {
  const p = s.players[pid], D = defs(s), R = D.rules, ts = s.ts;
  const all = [...p.deck, ...p.hand, ...p.discard, ...p.play];
  // 終盤の値打ち: 効果は lf の分だけ、点（vp・数える点）は満額、買ったときの金貨も点
  const late = (id, c, v) => {
    if (lf >= 1) return v;
    const vp = (c.vp || 0) + (c.vpRule ? vpRule(s, pid, c.vpRule, [...all, id]) : 0);
    const gold = [...(c.acquire || c.onBuy || []), ...(c.type === 'device' ? c.reward || [] : [])].reduce((a, o) => a + (o.gd || 0), 0);
    return v * lf + (vp + gold) * (1 - lf);
  };
  // 怪物退治
  let bm = null, bmv = 0;
  s.row.forEach((id, i) => { if (!id) return; const c = card(s, id); if (c.type === 'monster' && canBuy(s, pid, id, i).ok) { const v = c.sw + 1 + (c.danger || 0) * 2; if (v > bmv) { bmv = v; bm = { t: 'buy', row: i }; } } });
  if (bm) return bm;
  // 購入
  let best = null, bv = 0.8 * lf + 0.5 * (1 - lf);
  s.row.forEach((id, i) => {
    if (!id) return; const c = card(s, id);
    if (c.type === 'monster' || !canBuy(s, pid, id, i).ok) return;
    let v = late(id, c, (c.type === 'device' ? deviceValue(s, pid, c) : cardValue(s, id, p)) + c.cost * 0.25);
    if (v > bv) { bv = v; best = { t: 'buy', row: i }; }
  });
  for (const [id, n] of Object.entries(s.reserve)) {
    if (!(n > 0)) continue; const c = card(s, id);
    if (c.type === 'monster') continue;
    if (!canBuy(s, pid, id).ok) continue;
    const v = late(id, c, (c.type === 'device' ? deviceValue(s, pid, c) : cardValue(s, id, p)) + c.cost * 0.2 - 0.3);
    if (v > bv) { bv = v; best = { t: 'buy', res: id }; }
  }
  // 常設の怪物: 倒せるなかで金貨の多いもの（深層の岩喰い鬼など）。報酬が金貨3以上なら買い物より先に
  // 常設の怪物の値打ち: 金貨＋点の札（2026.12.16w から影騎士・奈落の主は金貨だけ）＋回復−呪い（2026.12.16 以前は金貨だけで比べていて、点の札を見ていなかった）
  const gdOf = id => (card(s, id).reward || []).reduce((a, o) => a + (o.gd || 0) + (o.tok ? secretDef(s, o.tok)?.vp || 0 : 0) + (o.heal ? Math.min(o.heal, p.dmg) * 0.8 : 0) - (o.curse || 0) * (R.curseVp || 2), 0);
  // 石の番兵（古猿の密林）
  if (s.guard?.length && s.reserve.banpei > 0 && canBuy(s, pid, 'banpei').ok) return { t: 'buy', res: 'banpei' };
  // 墓守の王: 呪いが2つ以上あれば剣3で解く
  if ((p.curses || 0) >= 2 && s.reserve.boshu2 > 0 && canBuy(s, pid, 'boshu2').ok) return { t: 'buy', res: 'boshu2' };
  const mons = Object.keys(s.reserve).filter(id => card(s, id).type === 'monster' && s.reserve[id] > 0 && canBuy(s, pid, id).ok).sort((a, b) => gdOf(b) - gdOf(a));
  if (mons.length && (gdOf(mons[0]) >= 3 || !best)) return { t: 'buy', res: mons[0] };
  if (best) return best;
  return null;
}
// 買った札が残りの手番で出せる見込み（0〜1）。残りが分からないときは1
function lateFactor(s, pid, T) {
  if (!T || T.left === Infinity) return 1;
  const p = s.players[pid], n = p.deck.length + p.hand.length + p.discard.length + p.play.length + 1;
  return Math.max(0, Math.min(1, (T.left - 1) * defs(s).rules.handSize / n));
}

function deviceValue(s, pid, c) {
  const p = s.players[pid];
  let v = 0;
  for (const o of c.reward || []) {
    if (o.heal) v += Math.min(o.heal, p.dmg) * 2;
    if (o.cl) v += o.cl < 0 ? Math.min(-o.cl, p.clank) * 0.8 : -o.cl * 0.3;
    if (o.gd) v += o.gd * 0.9;
    if (o.rage) v += 1.5;
    if (o.tele) v += 1;
    if (o.draw) v += 1.2;
    if (o.bt) v += o.bt * 1.1;
    if (o.sk) v += o.sk * 0.8;
    if (o.choose || o.trash || o.replaceRow || o.takeAdjacentSecret) v += 0.8;
    if (o.dragonCubesBack) v += o.dragonCubesBack * 0.2;
    if (o.pick) v += o.pick * 0.9;
    if (o.sw) v += o.sw * (s.row.some(id => id && card(s, id).type === 'monster') || Object.keys(s.reserve).some(id => card(s, id).type === 'monster' && card(s, id).deepOnly && isDeep(s, p.room)) ? 0.9 : 0.3);
    if (o.ghostOut) v += Math.min(o.ghostOut, s.ghosts || 0) * 2.2;
    if (o.curse) v -= o.curse * 1.8;
    if (o.uncurse) v += Math.min(o.uncurse, p.curses || 0) * 1.8;
    if (o.gainCard) v += 5;
  }
  return v;
}
// 歯車の向きを試して、目的地までの道がいちばん縮むもの（足1.5以上縮まなければ -1）
function bestGear(s, pid, opts) {
  const { target } = chooseTarget(s, pid); if (target == null) return -1;
  const base = plan(s, pid).dist.get(target) ?? 1e9;
  let bi = -1, bd = base - 1.5;
  opts.forEach((o, i) => { const sg = o.find(x => x.setGear)?.setGear; if (!sg) return; const old = s.gears[sg.room]; s.gears[sg.room] = sg.r; const d = plan(s, pid).dist.get(target) ?? 1e9; s.gears[sg.room] = old; if (d < bd) { bd = d; bi = i; } });
  return bi;
}
function distFrom(s, pid, from, target) {
  const p = s.players[pid];
  const save = p.room; p.room = from;
  const pl = plan(s, pid);
  p.room = save;
  return pl.dist.get(target) ?? 1e9;
}
