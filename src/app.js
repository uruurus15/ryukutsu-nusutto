// 竜窟のぬすっと — 画面・進行・通信
import * as E from './engine.js';
import { botAction } from './bot.js';
import { PACKS, allMaps } from './packs/index.js';
import { Board, TUN_SVG, cardHTML, cardLine, invHTML, secretDesc, nameOf, reachable, COLORS, COLOR_NAMES, img, esc, secretName } from './view.js';
import { IC, opsText } from './text.js';
import * as FX from './fx.js';
import { sfx, audio } from './audio.js';
import { Host, Guest, makeCode, netConfig, saveNetConfig, probeTurn, testTurn, hasTurn } from './net.js';
import { VERSION } from './version.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const LS = {
  get(k, d) { try { const v = localStorage.getItem('ryukutsu.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ryukutsu.' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem('ryukutsu.' + k); } catch {} },
};
const CPU_NAMES = ['ガルド', 'ミラ', 'トビ', 'ネル'];

const app = {
  mode: null, me: 0, lobby: null, s: null, view: null,
  queue: [], busy: false, host: null, guest: null, code: null,
  token: sessionStorage.getItem('ryukutsu.tok') || Math.random().toString(36).slice(2) + Date.now().toString(36),
  botTimer: null, auto: false, offSince: {},
};
sessionStorage.setItem('ryukutsu.tok', app.token);
const prof = LS.get('profile', { name: '' });
let board;

// ---------------- 汎用 ----------------
function show(id) { $$('.screen').forEach(e => e.classList.toggle('active', e.id === id)); }
function toast(t, ms = 2000) { const el = $('#toast'); el.innerHTML = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), ms); }
function modal(html, opts = {}) {
  const m = $('#modal'), b = $('#modal-box');
  b.className = 'modal-box ' + (opts.cls || ''); b.innerHTML = html; m.hidden = false; setTimeout(fitCardText, 0);
  const close = () => { m.hidden = true; opts.onClose?.(); };
  m.onclick = e => { if (e.target === m && !opts.sticky) close(); };
  $$('[data-close]', b).forEach(x => x.addEventListener('click', close));
  return { close, box: b };
}

// ---------------- タイトル ----------------
function initTitle() {
  $('#ver').textContent = VERSION;
  $('#in-name').value = prof.name || '';
  $('#in-name').addEventListener('input', e => { prof.name = e.target.value.trim(); LS.set('profile', prof); });
  $('#btn-solo').onclick = () => { audio.unlock(); startLobby('solo'); };
  $('#btn-host').onclick = () => { audio.unlock(); startHost(); };
  $('#btn-join').onclick = () => { audio.unlock(); joinRoom($('#in-code').value); };
  $('#btn-rules').onclick = showRules;
  $('#lnk-net').onclick = e => { e.preventDefault(); netSettings(); };
  if (LS.get('hostsave')) { $('#btn-resume').hidden = false; $('#btn-resume').onclick = () => resumeHost(); }
  const q = new URLSearchParams(location.search);
  // 招待URLに通信設定が付いていれば保存（自分で設定済みなら上書きしない）
  if (q.get('turn') && !hasTurn()) { try { const [a2, ...k] = atob(q.get('turn')).split(':'); if (a2 && k.length) saveNetConfig({ meteredApp: a2, meteredKey: k.join(':') }); } catch {} }
  if (q.get('turnu') && !hasTurn()) { try { const [u, ...k] = atob(q.get('turnu')).split(':'); if (u && k.length) saveNetConfig({ turnUser: u, turnPass: k.join(':') }); } catch {} }
  if (q.get('room')) { $('#in-code').value = q.get('room'); $('#btn-join').classList.add('primary'); if (sessionStorage.getItem('ryukutsu.joined') === q.get('room').toUpperCase()) setTimeout(() => joinRoom(q.get('room')), 300); }
}
const myName = () => (prof.name || 'ぬすっと').slice(0, 8);

// ---------------- ロビー ----------------
function startLobby(mode) {
  app.mode = mode; app.me = 0;
  app.lobby = { mapId: 'random', packs: [], seats: [{ kind: 'human', name: myName(), token: app.token, online: true }] };
  if (mode === 'solo') { app.lobby.seats.push({ kind: 'cpu', name: CPU_NAMES[0] }, { kind: 'cpu', name: CPU_NAMES[1] }); }
  renderLobby(); show('scr-lobby');
}
async function startHost() {
  startLobby('host');
  app.code = makeCode();
  renderLobby();
  try {
    await openHost();
  } catch (e) { console.warn(e); toast('部屋をつくれませんでした（通信エラー）'); }
}
async function openHost() {
  app.host = new Host(app.code, { data: onHostData, close: onHostClose, error: e => console.warn(e) });
  $('#lobby-status').textContent = '部屋を準備中…';
  await app.host.open();
  $('#lobby-status').innerHTML = `友だちを待っています。コードか招待URLを送ってください。<br><span id="turn-st">${hasTurn() ? 'TURN 確認中…' : 'TURN 未設定（家が違う友だちとつながらないときは、タイトルの「通信の設定」へ）'}</span>`;
  if (hasTurn()) testTurn().then(r => { const el = $('#turn-st'); if (el) el.innerHTML = r.ok ? '<b class="good">TURN OK</b>（家が違う友だちともつながりやすい）' : `<b class="warn">TURN NG: ${esc(r.err)}</b>`; });
}
function inviteURL() {
  const u = new URL(location.href); u.search = ''; u.hash = '';
  u.searchParams.set('room', app.code);
  const c = netConfig();
  // ホストの通信設定を招待URLに含め、友だちは開くだけで同じTURNを使えるようにする
  if (c.meteredApp && c.meteredKey) u.searchParams.set('turn', btoa(c.meteredApp + ':' + c.meteredKey));
  else if (c.turnUser && c.turnPass) u.searchParams.set('turnu', btoa(c.turnUser + ':' + c.turnPass));
  return u.toString();
}
function renderLobby() {
  const L = app.lobby, host = app.mode !== 'guest';
  $('#lobby-code').innerHTML = app.mode === 'solo' ? 'ひとりで遊ぶ（CPUと対戦）' : `部屋コード <b>${app.code || '…'}</b> <button class="btn small" id="btn-copy">招待URLをコピー</button>`;
  $('#btn-copy') && ($('#btn-copy').onclick = () => { const url = inviteURL(); navigator.clipboard.writeText(url).then(() => toast('招待URLをコピーしました' + (hasTurn() ? '（通信設定つき）' : '')), () => toast(url, 5000)); });
  $('#seats').innerHTML = L.seats.map((s, i) => `<div class="seat" style="--c:${COLORS[i]}">
      <img src="${img('p' + i)}"><div class="sname">${esc(s.name)}${s.kind === 'cpu' ? ' <small>CPU</small>' : ''}${s.kind === 'human' && !s.online ? ' <small>切断</small>' : ''}${i === app.me ? ' <small>あなた</small>' : ''}</div>
      ${host && i > 0 ? `<button class="btn small ghost" data-kick="${i}">外す</button>` : ''}</div>`).join('')
    + (host && L.seats.length < 4 ? `<button class="btn" id="btn-addcpu">＋ CPUを入れる</button>` : '');
  $$('[data-kick]').forEach(b => b.onclick = () => { const i = +b.dataset.kick; const s = L.seats[i]; if (s.kind === 'human') { const c = [...app.host.conns.values()].find(c => c._tok === s.token); c && app.host.send(c, { t: 'kicked' }); } L.seats.splice(i, 1); lobbyChanged(); });
  $('#btn-addcpu') && ($('#btn-addcpu').onclick = () => { L.seats.push({ kind: 'cpu', name: CPU_NAMES[L.seats.length - 1] || 'CPU' }); lobbyChanged(); });
  const maps = allMaps(L.packs);
  $('#lobby-map').innerHTML = maps.map(m => `<option value="${m.id}" ${m.id === L.mapId ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
  $('#lobby-map').disabled = !host;
  $('#lobby-map').onchange = e => { L.mapId = e.target.value; lobbyChanged(); };
  $('#lobby-packs').innerHTML = PACKS.filter(p => p.id !== 'base').map(p => `<label class="pack"><input type="checkbox" data-pack="${p.id}" ${L.packs.includes(p.id) ? 'checked' : ''} ${host ? '' : 'disabled'}> <b>${esc(p.name)}</b><small>${esc(p.desc || '')}</small></label>`).join('') || '<small>拡張パックなし</small>';
  $$('[data-pack]').forEach(c => c.onchange = () => { L.packs = $$('[data-pack]').filter(x => x.checked).map(x => x.dataset.pack); lobbyChanged(); });
  $('#btn-start').hidden = !host;
  $('#btn-start').disabled = L.seats.length < 2;
  $('#btn-start').onclick = startGame;
  $('#lobby-status').hidden = app.mode === 'solo';
  $('#btn-leave').onclick = () => location.href = location.pathname;
}
function lobbyChanged() { renderLobby(); if (app.mode === 'host') app.host.broadcast({ t: 'lobby', lobby: app.lobby, v: VERSION }); }

// ---------------- 通信（ホスト） ----------------
function onHostData(conn, d) {
  const L = app.lobby;
  if (d.t === 'hello') {
    conn._tok = d.token;
    if (d.v && d.v !== VERSION) { app.host.send(conn, { t: 'version', v: VERSION }); }
    let i = L.seats.findIndex(s => s.token === d.token);
    if (i < 0 && app.s) i = L.seats.findIndex(s => s.kind === 'human' && !s.online && s.name === d.name);
    if (i < 0) {
      if (app.s) return app.host.send(conn, { t: 'full', why: 'ゲームはもう始まっています' });
      if (L.seats.length >= 4) return app.host.send(conn, { t: 'full', why: '満員です' });
      L.seats.push({ kind: 'human', name: (d.name || 'ゲスト').slice(0, 8), token: d.token, online: true });
      i = L.seats.length - 1;
    }
    const seat = L.seats[i]; seat.online = true; seat.token = d.token; conn._seat = i;
    app.host.send(conn, { t: 'welcome', me: i, lobby: L });
    if (app.s) { app.s.players[i].offline = false; sendState(conn, i, []); }
    lobbyChanged();
    toast(`${esc(seat.name)} が入りました`);
    return;
  }
  if (d.t === 'act' && app.s && conn._seat != null) doAction(conn._seat, d.a);
  if (d.t === 'chat') { app.host.broadcast({ t: 'chat', name: L.seats[conn._seat]?.name, text: d.text }); showChat(L.seats[conn._seat]?.name, d.text); }
}
function onHostClose(conn) {
  const i = conn._seat; if (i == null) return;
  const s = app.lobby.seats[i]; if (!s || s.token !== conn._tok) return;
  s.online = false; app.offSince[i] = Date.now();
  if (app.s) app.s.players[i].offline = true;
  toast(`${esc(s.name)} の通信が切れました`);
  lobbyChanged(); kickBot();
}
function sendState(conn, i, fx) { app.host.send(conn, { t: 'state', s: E.maskFor(app.s, i), fx, me: i }); }
function broadcastState(fx) {
  if (app.mode !== 'host') return;
  for (const c of app.host.conns.values()) if (c._seat != null) sendState(c, c._seat, fx);
}

// ---------------- 通信（ゲスト） ----------------
async function joinRoom(code) {
  code = (code || '').trim().toUpperCase();
  if (code.length !== 5) return toast('部屋コードは5文字です');
  app.mode = 'guest'; app.code = code;
  toast('接続中…', 8000);
  app.guest = new Guest(code, {
    data: onGuestData,
    close: () => { toast('ホストとの通信が切れました。再接続します…', 4000); setTimeout(() => reconnect(), 2500); },
  });
  try { await app.guest.open(); app.guest.send({ t: 'hello', name: myName(), token: app.token, v: VERSION }); sessionStorage.setItem('ryukutsu.joined', code); }
  catch (e) { console.warn(e); toast('部屋に入れませんでした。コード違い・ホスト不在のほか、回線の相性の場合はタイトルの「通信の設定」でTURNを設定すると改善します', 6000); app.mode = null; }
}
async function reconnect() {
  try { app.guest.close(); } catch {}
  app.guest = new Guest(app.code, { data: onGuestData, close: () => setTimeout(() => reconnect(), 3000) });
  try { await app.guest.open(); app.guest.send({ t: 'hello', name: myName(), token: app.token, v: VERSION }); toast('再接続しました'); }
  catch { setTimeout(() => reconnect(), 4000); }
}
function onGuestData(d) {
  if (d.t === 'welcome') { app.me = d.me; app.lobby = d.lobby; if (!app.s) { renderLobby(); show('scr-lobby'); } }
  if (d.t === 'lobby') { app.lobby = d.lobby; if (!app.s) renderLobby(); }
  if (d.t === 'full') { toast(d.why, 4000); }
  if (d.t === 'kicked') { toast('部屋から外されました', 4000); setTimeout(() => location.href = location.pathname, 1500); }
  if (d.t === 'version') toast(`ホストと版が違います（${d.v}）。再読み込みしてください`, 6000);
  if (d.t === 'state') { app.me = d.me; enqueue(d.s, d.fx); }
  if (d.t === 'chat') showChat(d.name, d.text);
}

// ---------------- ゲーム開始・進行（ホスト／ソロ） ----------------
function startGame() {
  const L = app.lobby;
  app.s = E.newGame({ players: L.seats.map(s => ({ name: s.name, cpu: s.kind === 'cpu' })), packs: L.packs, mapId: L.mapId, seed: (Math.random() * 2 ** 32) >>> 0 });
  enterGame();
  const fx = app.s.fx.slice();
  broadcastState(fx);
  enqueue(app.s, fx);
  saveHost();
}
function enterGame() { show('scr-game'); if (!board) board = new Board($('#board'), onRoomClick); }
function saveHost() { if (app.mode === 'host') LS.set('hostsave', { s: app.s, lobby: app.lobby, code: app.code }); }
async function resumeHost() {
  const sv = LS.get('hostsave'); if (!sv) return;
  app.mode = 'host'; app.me = 0; app.lobby = sv.lobby; app.code = sv.code; app.s = sv.s;
  app.lobby.seats.forEach((s, i) => { if (i > 0 && s.kind === 'human') { s.online = false; app.s.players[i].offline = true; app.offSince[i] = Date.now(); } });
  app.lobby.seats[0].token = app.token;
  enterGame(); enqueue(app.s, []);
  try { await openHost(); toast(`部屋 ${app.code} を再開しました。友だちは同じURLで戻れます`, 4000); } catch { toast('通信を開けませんでした'); }
}

function doAction(pid, a) {
  if (!app.s || !a) return;
  const r = E.dispatch(app.s, pid, a);
  if (r.err) { if (pid === app.me) { toast(r.err); sfx.bad(); } else if (app.mode === 'host') { const c = [...app.host.conns.values()].find(c => c._seat === pid); c && app.host.send(c, { t: 'err', err: r.err }); } return; }
  const fx = app.s.fx.slice();
  broadcastState(fx);
  enqueue(app.s, fx);
  saveHost();
  if (app.s.over && app.mode === 'host') LS.del('hostsave');
}
function act(a) {
  if (app.mode === 'guest') { app.guest.send({ t: 'act', a }); return; }
  doAction(app.me, a);
}
// CPU（と切断中の人）を動かす
function actor(s) { return s.pend ? s.pend.pid : s.turn; }
function isBot(i) {
  const seat = app.lobby.seats[i];
  if (!seat) return true;
  if (seat.kind === 'cpu') return true;
  if (i === app.me && app.auto) return true;
  if (seat.kind === 'human' && !seat.online && i !== app.me && Date.now() - (app.offSince[i] || 0) > 20000) return true;
  return false;
}
function kickBot() {
  // ゲストの自動操作（__ryu.setAuto(true)。検証用・離席時用）: 受け取った状態から自分の手を決めて送る
  if (app.mode === 'guest') {
    clearTimeout(app.botTimer);
    const v = app.view;
    if (!app.auto || !v || v.over || actor(v) !== app.me || app.busy || app.queue.length) return;
    app.botTimer = setTimeout(() => {
      const w = app.view; if (!w || w.over || actor(w) !== app.me || app.busy) return;
      const a = botAction(w, app.me); if (a) act(a);
      app.botTimer = setTimeout(kickBot, 3000); // 応答が来なければ再試行
    }, 450 / FX.speed);
    return;
  }
  if (!app.s || app.s.over) return;
  clearTimeout(app.botTimer);
  const who = actor(app.s);
  const seat = app.lobby.seats[who];
  const offline = seat?.kind === 'human' && !seat.online && who !== app.me;
  if (!isBot(who)) { if (offline) app.botTimer = setTimeout(kickBot, 2000); return; }
  if (app.busy || app.queue.length) { app.botTimer = setTimeout(kickBot, 200); return; }
  app.botTimer = setTimeout(() => {
    if (app.busy || app.queue.length) return kickBot();
    const a = botAction(app.s, who);
    if (a) doAction(who, a);
  }, (app.s.pend ? 500 : 420) / FX.speed);
}

// ---------------- 描画キュー ----------------
function enqueue(s, fx) { app.queue.push({ s: JSON.parse(JSON.stringify(s)), fx }); if (!app.busy) drain(); }
async function drain() {
  app.busy = true;
  if ($('#scr-game').classList.contains('active') === false) enterGame();
  while (app.queue.length) {
    const { s, fx } = app.queue.shift();
    try { await playFx(s, fx); } catch (e) { console.error(e); }
    app.view = s; render();
  }
  app.busy = false;
  kickBot();
}

async function playFx(s, fx) {
  const prev = app.view;
  const big = fx.some(e => ['dragon', 'ko', 'end', 'escape', 'countdown'].includes(e.k));
  if (!big || !prev) { app.view = s; render(); }
  const names = s.players.map(p => p.name);
  for (const e of fx) {
    switch (e.k) {
      case 'turn': if (e.pid === app.me) { sfx.turn(); FX.banner('あなたの番', 'mine', 800); } break;
      case 'play': sfx.card(); break;
      case 'buy': case 'device': {
        sfx.buy();
        const from = slotPos(e.row, e.res), to = playerPos(e.pid);
        if (from && to) FX.flyCard(cardHTML(s, e.card), from, to);
        if (e.k === 'device') FX.sparkle(from?.x || 0, from?.y || 0, 30, 190);
        break;
      }
      case 'fight': {
        sfx.slash();
        const p = slotPos(e.row, e.res);
        if (p) { const ghost = document.createElement('div'); ghost.className = 'ghostcard'; ghost.innerHTML = cardHTML(s, e.card); ghost.style.left = p.x + 'px'; ghost.style.top = p.y + 'px'; $('#fx').appendChild(ghost); FX.slash(p.x, p.y, true); setTimeout(() => ghost.remove(), 900); }
        await FX.wait(350 / FX.speed);
        break;
      }
      case 'tunnelMon': {
        const p = board.tunnelPos(s, e.tunnel); sfx.slash(); FX.slash(p.x, p.y);
        if (e.pay) FX.popText(p.x, p.y - 30, `剣で撃退 ×${e.pay}`, 'good');
        await FX.wait(300 / FX.speed);
        break;
      }
      case 'dmg': {
        sfx.hurt();
        const p = s.players[e.pid].status === 'in' ? board.screenPos(s, s.players[e.pid].room) : playerPos(e.pid);
        if (e.why !== 'dragon' && p) { FX.flameBurst(p.x, p.y, 16, 0); FX.popText(p.x, p.y - 40, `−${e.n} 体力`, 'bad'); }
        break;
      }
      case 'heal': { const p = playerPos(e.pid); p && FX.popText(p.x, p.y, `+${e.n} 回復`, 'good'); FX.sparkle(p?.x || 0, p?.y || 0, 16, 120); break; }
      case 'clank': {
        const from = board.screenPos(s, s.players[e.pid].room), to = clankPos(e.pid);
        if (e.n > 0) { sfx.clank(); for (let k = 0; k < Math.min(e.n, 4); k++) setTimeout(() => FX.cube(from, to, COLORS[e.pid]), k * 90); FX.popText(from.x, from.y - 50, `ガチャン！ 物音+${e.n}`, 'clank'); }
        else FX.popText(to.x, to.y, `物音${e.n}`, 'good');
        break;
      }
      case 'gold': { const p = playerPos(e.pid); sfx.coin(); p && FX.popText(p.x, p.y, `+${e.n} 金貨`, 'gold'); break; }
      case 'move': sfx.step(); break;
      case 'artifact': {
        sfx.treasure(); const p = board.screenPos(s, e.room); FX.sparkle(p.x, p.y, 60); FX.flameBurst(p.x, p.y, 20, 48);
        await FX.banner(`${esc(names[e.pid])} が秘宝（${e.v}点）を手に入れた！`, 'gold', 1100);
        break;
      }
      case 'secret': { sfx.secret(); const p = board.screenPos(s, s.players[e.pid].room); FX.sparkle(p.x, p.y, 24, 280); FX.popText(p.x, p.y - 60, esc(e.name), 'secret'); if (e.pid === app.me) { const d = E.secretDef(s, e.id); d && toast(`「${esc(d.name)}」を見つけた — ${secretDesc(d)}`, 4500); } break; }
      case 'bonus': { sfx.secret(); const pp = playerPos(e.pid); pp && FX.popText(pp.x, pp.y, `開始ボーナス「${esc(e.name)}」`, 'secret'); break; }
      case 'rage': { sfx.rage(); const r = $('#rage'); r.classList.remove('pulse'); void r.offsetWidth; r.classList.add('pulse'); if (e.d > 0) FX.popText(r.getBoundingClientRect().left + 60, r.getBoundingClientRect().bottom + 10, '竜の怒りが高まった', 'bad'); break; }
      case 'arrive': { const p = slotPos(e.i); p && FX.popText(p.x, p.y, '登場！', 'clank'); break; }
      case 'dragon': {
        if (prev) { app.view = prev; }
        await FX.dragonShow({
          draws: e.draws, n: e.n, colors: COLORS, names, sfx,
          onHit: d => {
            const ps = s.players[d];
            if (ps.status !== 'escaped') { const p = board.screenPos(s, ps.room === 0 ? 1 : ps.room); FX.flameBurst(p.x, p.y, 30); }
            const pp = playerPos(d); pp && FX.popText(pp.x, pp.y, '−1 体力', 'bad');
          },
        });
        app.view = s; render();
        break;
      }
      case 'ko': sfx.ko(); app.view = s; render(); await FX.banner(`${esc(names[e.pid])} は力尽きた…${e.deep ? '<small>深層なので得点なし</small>' : '<small>村人に救出された</small>'}`, 'bad', 1400); break;
      case 'escape': sfx.escape(); app.view = s; render(); { const p = board.screenPos(s, 0); FX.sparkle(p.x, p.y, 80); } await FX.banner(`${esc(names[e.pid])} が地上へ脱出！<small>カウントダウン開始</small>`, 'gold', 1500); break;
      case 'countdown': await FX.banner(e.extra == null ? '竜窟が崩れる！ 時間切れ' : `カウントダウン ${e.step}<small>竜が荒れ狂う（+${e.extra}）</small>`, 'bad', 1100); break;
      case 'end': app.view = s; render(); showResult(s); break;
      case 'trash': FX.popText(innerWidth / 2, innerHeight - 200, `「${esc(E.card(s, e.card).name)}」を除外`); break;
      case 'market': sfx.buy(); break;
      case 'replace': { sfx.card(); const p = slotPos(e.row); p && FX.popText(p.x, p.y, '入れ替え', 'secret'); break; }
    }
  }
}
function slotPos(row, res) {
  const el = row != null ? $(`#row [data-row="${row}"]`) : res ? $(`#reserve [data-res="${res}"]`) : null;
  if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
function playerPos(i) { const el = $(`#players [data-p="${i}"]`); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
function clankPos(i) { const el = $(`#clank [data-c="${i}"]`) || $('#clank'); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }

// ---------------- 描画 ----------------
function render() {
  const s = app.view; if (!s) return;
  const me = app.me, p = s.players[me], D = E.defs(s), R = D.rules;
  const myTurn = s.turn === me && !s.over && p.status === 'in';
  const ts = s.ts || { sk: 0, sw: 0, bt: 0 };
  // 上の帯
  const cur = s.players[s.turn];
  $('#turninfo').innerHTML = s.over ? 'ゲーム終了' : `第${s.round}ラウンド　<b style="color:${COLORS[s.turn]}">${esc(cur.name)}</b> の番` + (s.log.length ? `<div class="ticker">${esc(s.log[s.log.length - 1])}</div>` : '');
  $('#rage').innerHTML = '<span class="lbl">竜の怒り</span>' + R.rageTrack.map((v, i) => `<span class="rg ${i === s.rage ? 'on' : ''} ${i < s.rage ? 'past' : ''}">${v}</span>`).join('')
    + (E.dangerCount(s) ? `<span class="dangerbadge" title="列の危険札で、襲撃の玉が増える">危険+${E.dangerCount(s)}</span>` : '');
  const inBag = s.players.map(q => q.bag);
  $('#bag').innerHTML = `<span class="lbl">竜の袋</span><span class="bc black">${s.dragon}</span>` + inBag.map((n, i) => n ? `<span class="bc" style="background:${COLORS[i]}">${n}</span>` : '').join('');
  $('#clank').innerHTML = '<span class="lbl">物音</span>' + s.players.map((q, i) => `<span class="cl" data-c="${i}" style="--c:${COLORS[i]}">${'<i></i>'.repeat(Math.min(q.clank, 12))}${q.clank > 12 ? '+' + (q.clank - 12) : ''}${q.clank ? '' : '<em>0</em>'}</span>`).join('');
  $('#countdown').innerHTML = s.countdown ? `<span class="lbl">崩落まで</span>` + R.countdown.map((v, i) => `<span class="cd ${i < s.countdown.step ? 'done' : ''}">${v == null ? '☠' : '+' + v}</span>`).join('') : '';
  // 盤面
  const reach = reachable(s, me);
  const hl = { rooms: reach.rooms, tele: ['tele', 'adjSecret'].includes(s.pend?.kind) && s.pend.pid === me ? new Set(s.pend.to) : null };
  board.render(s, me, hl);
  app.reach = reach;
  // 列
  $('#row').innerHTML = s.row.map((id, i) => `<div class="slot" data-row="${i}">${id ? cardHTML(s, id, { cls: affordCls(s, id, ts, myTurn) }) : '<div class="empty">補充待ち</div>'}</div>`).join('');
  if (s.pend?.kind === 'replaceRow' && s.pend.pid === me) $$('#row .slot').forEach(el => el.classList.add('replacing'));
  $$('#row .slot').forEach(el => el.onclick = () => { const i = +el.dataset.row; if (!s.row[i]) return; if (s.pend?.kind === 'replaceRow' && s.pend.pid === app.me) return act({ row: i }); tryBuy({ t: 'buy', row: i }, s.row[i]); });
  $('#deckn').textContent = `山札 ${s.deckN ?? s.deck.length}`;
  $('#reserve').innerHTML = Object.entries(s.reserve).map(([id, n]) => `<div class="slot res" data-res="${id}">${cardHTML(s, id, { cls: affordCls(s, id, ts, myTurn) + (n > 0 ? '' : ' soldout') })}<span class="left">${E.card(s, id).type === 'monster' ? '∞' : '残' + n}</span></div>`).join('');
  $$('#reserve .slot').forEach(el => el.onclick = () => tryBuy({ t: 'buy', res: el.dataset.res }, el.dataset.res));
  // 市場
  const inMarket = !!E.room(s, p.room)?.market && p.status === 'in';
  $('#market').innerHTML = `<div class="mh">市場 <small>${inMarket ? '金貨' + R.marketPrice + 'で購入' : '（市の部屋にいるときだけ買える）'}</small></div>` + D.market.map(m => `<button class="mitem ${inMarket && myTurn && p.gold >= R.marketPrice && s.market[m.id] > 0 ? 'ok' : ''}" data-m="${m.id}" title="${esc(m.desc)}"><img src="${img('t_' + m.id)}"><span>${esc(m.name)}<em>${esc(m.desc)}</em></span><small>${m.id === 'crown' && s.market.crown > 0 ? (m.vp[m.count - s.market.crown] ?? '') + '点・' : ''}残${s.market[m.id]}</small></button>`).join('');
  $$('#market .mitem').forEach(b => b.onclick = () => { if (!myTurn) return; act({ t: 'market', item: b.dataset.m }); });
  // プレイヤー
  const order = s.order || s.players.map((_, i) => i);
  $('#players').innerHTML = order.map(i => {
    const q = s.players[i], sc = E.score(s, i);
    const st = q.status === 'escaped' ? '<b class="st esc">脱出</b>' : q.status === 'out' ? `<b class="st ko">気絶${q.deep ? '（0点）' : ''}</b>` : '';
    return `<div class="pl ${i === s.turn ? 'cur' : ''} ${i === me ? 'mine' : ''}" data-p="${i}" style="--c:${COLORS[i]}">
      <img class="pav" src="${img('p' + i)}">
      <div class="pinfo"><div class="pname"><span class="ord">${order.indexOf(i) + 1}番手</span>${esc(q.name)} ${q.cpu ? '<small>CPU</small>' : ''}${q.offline ? '<small>切断</small>' : ''} ${st}</div>
      <div class="hp">${Array.from({ length: R.health }, (_, k) => `<i class="${k < q.dmg ? 'hurt' : ''}"></i>`).join('')}</div>
      <div class="pstats"><span>${IC.gd}${q.gold}</span><span class="cap" title="持てる秘宝の数">秘宝 ${q.artifacts.length}/${E.capacity(q)}</span><span class="sc">${sc.total}点</span></div>
      <div class="invs">${invHTML(s, q) || '<span class="none">持ち物なし</span>'}</div>
      <div class="pdeck">山${q.deckN ?? q.deck.length} 手${q.handN ?? q.hand.length} 捨${q.discard.length}</div></div></div>`;
  }).join('');
  // 自分
  $('#res').innerHTML = `<div class="rs sk">${IC.sk}<b>${ts.sk}</b></div><div class="rs sw">${IC.sw}<b>${ts.sw}</b></div><div class="rs bt">${IC.bt}<b>${ts.bt}</b></div>${ts.neg ? `<div class="rs neg">${IC.cl}<b>−${ts.neg}</b></div>` : ''}`;
  $('#hand').innerHTML = (p.hand || []).map((id, i) => `<div class="slot h" data-h="${i}">${cardHTML(s, id, { cls: myTurn && !s.pend ? 'playable' : '' })}</div>`).join('') || `<div class="emptyhand">${p.status !== 'in' ? (p.status === 'escaped' ? '脱出済み' : '気絶中') : myTurn ? '手札なし' : ''}</div>`;
  $$('#hand .slot').forEach(el => el.onclick = () => { if (!myTurn || s.pend) return; act({ t: 'play', i: +el.dataset.h }); });
  const curp = s.players[s.turn];
  $('#played').innerHTML = (curp.play || []).slice().reverse().map(id => cardLine(s, id)).join('');
  $('#playedlbl').textContent = s.turn === me ? '場に出したカード' : `${curp.name} が出したカード`;
  // 取っておいた秘密: 同じものはまとめて、効果を書いたボタンに
  const sg = new Map(); for (const id of p.secrets || []) sg.set(id, (sg.get(id) || 0) + 1);
  $('#secrets').innerHTML = [...sg].map(([id, n]) => { const d = E.secretDef(s, id); return `<button class="btn small sec" data-s="${id}" ${myTurn && !s.pend ? '' : 'disabled'} title="クリックで使う"><img src="${img('t_' + id)}"><span><b>${esc(d.name)}${n > 1 ? ' ×' + n : ''}</b><br>使う: ${opsText(d.use)}</span></button>`; }).join('');
  $$('#secrets .sec').forEach(b => b.onclick = () => myTurn && act({ t: 'secret', id: b.dataset.s }));
  $('#btn-all').disabled = !myTurn || !p.hand.length || !!s.pend;
  $('#btn-end').disabled = !myTurn || !!s.pend;
  $('#btn-end').classList.toggle('primary', myTurn && !p.hand.length && !s.pend);
  $('#hint').innerHTML = hint(s, me, myTurn);
  renderPend(s);
  $('#log').innerHTML = s.log.slice(-40).reverse().map(t => `<div>${esc(t)}</div>`).join('');
  $('#sidelog').innerHTML = s.log.slice(-30).reverse().map(t => `<div>${esc(t)}</div>`).join('');
  fitLayout(s);
}
// 盤面は高さいっぱい（地図の縦横比のまま）、残りの幅にカードを最大の大きさで並べる
function fitLayout(s = app.view) {
  if (!s || !$('#scr-game').classList.contains('active')) return;
  const M = E.defs(s).map, gm = $('.gm'), side = $('.side');
  const narrow = innerWidth <= 1100;
  const H = gm.clientHeight - 12;
  // 盤面: 左の縦いっぱい（地図の縦横比のまま）。ただし画面幅の6割まで
  const bw = narrow ? Math.min(gm.clientWidth - 12, 0.75 * innerHeight * M.w / M.h) : Math.round(Math.min(H * M.w / M.h, gm.clientWidth * 0.6));
  $('#board').style.width = bw + 'px';
  $('#board').style.height = narrow ? '' : H + 'px';
  // カード: 右側の残りに、列6枚・常設4枚＋市場が2段で収まる最大の大きさ
  const W = (narrow ? gm.clientWidth - 12 : side.clientWidth) - (narrow ? 0 : 250 + 10) - 8;
  const gap = 6, head = 2 * 24 + 2 * gap;
  const rn = Object.keys(s.reserve).length; // 常設の枚数＋市場（1.5枚分）
  let cw = Math.min((W - 5 * gap) / 6, (W - rn * gap) / (rn + 1.5));
  if (!narrow) cw = Math.min(cw, (side.clientHeight - head) / 2 / 1.4);
  side.style.setProperty('--cw', Math.max(80, Math.floor(cw)) + 'px');
  fitCardText();
}
// 効果文が枠に収まらないカードは、収まるまで文字を小さくする（どの場所のカードも全部読めるように）
function fitCardText() {
  for (const el of document.querySelectorAll('#scr-game .card, #modal .card')) {
    const b = el.querySelector('.cbody'); if (!b) continue;
    let k = 1; el.style.setProperty('--k', 1);
    while (b.scrollHeight > b.clientHeight + 1 && k > 0.55) { k -= 0.05; el.style.setProperty('--k', k.toFixed(2)); }
  }
}
addEventListener('resize', () => fitLayout());
function affordCls(s, id, ts, myTurn) {
  if (!myTurn) return '';
  return E.canBuy(s, app.me, id).ok ? 'afford' : '';
}
function hint(s, me, myTurn) {
  const p = s.players[me];
  if (s.over) return '';
  if (!myTurn) return p.status === 'in' ? `${esc(s.players[s.turn].name)} の番です` : '';
  if (s.pend) return '';
  if (p.hand.length) return 'カードをクリックして出す（全部出すまで手番は終われない）';
  const n = app.reach.rooms.size;
  return `光っている部屋をクリックで移動${n ? '' : '（足が足りない）'}・光る札を買う／倒す・終わったら「手番終了」`;
}
const TOUCH = matchMedia('(hover: none)').matches;
function confirmBox(html, yesLabel, yes) {
  const m = modal(`<div class="cf">${html}</div><div class="pbtns"><button class="btn primary" id="cf-y">${yesLabel}</button><button class="btn" data-close>やめる</button></div>`);
  $('#cf-y').onclick = () => { m.close(); yes(); };
}
function tryBuy(a, id) {
  const s = app.view; if (!s) return;
  const mine = s.turn === app.me && !s.pend && !s.over;
  // タッチ端末: 1回目のタップは拡大表示、ボタンで確定
  if (TOUCH) {
    const c = E.card(s, id), verb = c.type === 'monster' ? '倒す' : c.type === 'device' ? '使う' : '買う';
    const m = modal(`<div class="zoomcard">${cardHTML(s, id)}</div><div class="pbtns">${mine ? `<button class="btn primary" id="zb">${verb}</button>` : ''}<button class="btn" data-close>閉じる</button></div>`);
    if (mine) $('#zb').onclick = () => { m.close(); act(a); };
    return;
  }
  if (!mine) return;
  act(a);
}
function onRoomClick(rid) {
  const s = app.view; if (!s) return;
  if (['tele', 'adjSecret'].includes(s.pend?.kind) && s.pend.pid === app.me) { if (s.pend.to.includes(rid)) act({ room: rid }); return; }
  const r = app.reach?.byRoom.get(rid);
  if (r) {
    const p = s.players[app.me], R = E.defs(s).rules;
    const e = E.exits(s, p.room).find(x => x.i === r.tunnel);
    const hurt = Math.max(0, (e.t.mon || 0) - s.ts.sw);
    const room = E.room(s, rid);
    const go = () => act({ t: 'move', tunnel: r.tunnel });
    if (hurt) {
      const ko = p.dmg + hurt >= R.health;
      const deep = room?.deep || E.isDeep(s, p.room);
      return confirmBox(`<p>この通路には牙（怪物）が${e.t.mon}匹。剣が${hurt}足りないので <b>${hurt}ダメージ</b> を受けます。</p>${ko ? `<p class="warn">体力が尽きて気絶します${deep ? '（深層なので0点！）' : ''}</p>` : ''}`, '進む', go);
    }
    if (room?.crystal && rid !== p.room) return confirmBox('<p>水晶洞に入ると、この手番はもう歩けません。</p>', '進む', go);
    go();
  }
  else if (s.turn === app.me && rid !== s.players[app.me].room) {
    const e = E.exits(s, s.players[app.me].room).find(x => x.to === rid);
    toast(e ? E.canMove(s, app.me, e).why || '移動できません' : 'となりの部屋ではありません');
  }
}

// 入力待ちパネル
function renderPend(s) {
  const el = $('#pend'), pd = s.pend;
  if (!pd) { el.hidden = true; return; }
  el.hidden = false;
  if (pd.pid !== app.me) { el.innerHTML = `<div class="pwait">${esc(s.players[pd.pid].name)} が選んでいます…</div>`; return; }
  const src = pd.src ? `<div class="psrc">「${esc(E.card(s, pd.src)?.name || '')}」</div>` : '';
  if (pd.kind === 'bonus') {
    el.innerHTML = `<div class="pq">開始ボーナス（${(s.order || []).indexOf(app.me) + 1}番手）<small>後の手番の埋め合わせに、秘密を1つ選んで持って始める</small></div><div class="bonusopts">${pd.opts.map((id, i) => { const d = E.secretDef(s, id); return `<button class="btn bonus" data-i="${i}"><img src="${img('t_' + id)}"><b>${esc(d.name)}</b><span>${secretDesc(d)}</span></button>`; }).join('')}</div>`;
    $$('[data-i]', el).forEach(b => b.onclick = () => act({ i: +b.dataset.i }));
  } else if (pd.kind === 'choose') {
    el.innerHTML = `${src}<div class="pq">どれか1つを選ぶ</div><div class="pbtns">${pd.opts.map((o, i) => `<button class="btn big" data-i="${i}">${opsText(o, nameOf(s))}</button>`).join('')}</div>`;
    $$('[data-i]', el).forEach(b => b.onclick = () => act({ i: +b.dataset.i }));
  } else if (pd.kind === 'tele') {
    el.innerHTML = `${src}<div class="pq">瞬間移動: 盤面の紫に光る部屋をクリック</div><div class="pbtns"><button class="btn" id="pskip">使わない</button></div>`;
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'trash') {
    const p = s.players[app.me];
    el.innerHTML = `${src}<div class="pq">除外するカードを1枚選ぶ（デッキから永久に取り除く）</div>
      <div class="tr">${p.hand.map((id, i) => `<div class="pickc" data-z="hand" data-i="${i}">${cardHTML(s, id)}<small>手札</small></div>`).join('')}${p.discard.map((id, i) => `<div class="pickc" data-z="discard" data-i="${i}">${cardHTML(s, id)}<small>捨て札</small></div>`).join('')}</div>
      <div class="pbtns"><button class="btn" id="pskip">除外しない</button></div>`;
    $$('.pickc', el).forEach(b => b.onclick = () => act({ zone: b.dataset.z, i: +b.dataset.i }));
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'discardDraw') {
    const p = s.players[app.me];
    el.innerHTML = `${src}<div class="pq">捨てる手札を1枚選ぶ（捨てたら${pd.n}枚引く）</div>
      <div class="tr">${p.hand.map((id, i) => `<div class="pickc" data-i="${i}">${cardHTML(s, id)}</div>`).join('')}</div>
      <div class="pbtns"><button class="btn" id="pskip">捨てない</button></div>`;
    $$('.pickc', el).forEach(b => b.onclick = () => act({ i: +b.dataset.i }));
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'replaceRow') {
    el.innerHTML = `${src}<div class="pq">入れ替える列の札をクリック</div><div class="pbtns"><button class="btn" id="pskip">入れ替えない</button></div>`;
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'adjSecret') {
    el.innerHTML = `${src}<div class="pq">秘密を取る部屋: 盤面の紫に光る部屋をクリック</div><div class="pbtns"><button class="btn" id="pskip">取らない</button></div>`;
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'artifact') {
    el.innerHTML = `<div class="pq"><img class="bigart" src="${img('art_' + pd.v)}">秘宝（${pd.v}点）を持ち帰る？<small>取ると竜の怒りが1段上がる。持てるのは${E.capacity(s.players[app.me])}個まで</small></div><div class="pbtns"><button class="btn big primary" id="ptake">手に入れる</button><button class="btn" id="pskip">置いていく</button></div>`;
    $('#ptake').onclick = () => act({ take: true });
    $('#pskip').onclick = () => act({ take: false });
  }
}

function showDeck() {
  const s = app.view; if (!s) return;
  const p = s.players[app.me];
  const zone = (title, list) => {
    const cnt = {}; for (const id of list) cnt[id] = (cnt[id] || 0) + 1;
    const items = Object.entries(cnt).map(([id, n]) => `<div class="slot">${cardHTML(s, id)}<span class="left">×${n}</span></div>`).join('');
    return `<h3>${title}（${list.length}枚）</h3><div class="deckgrid">${items || '<small>なし</small>'}</div>`;
  };
  modal(`<h2>自分のカード</h2><p class="small">山札は順番を伏せて種類だけ表示</p>${zone('山札', p.deck.slice().sort())}${zone('捨て札', p.discard)}${zone('除外', p.trashed)}<div class="pbtns"><button class="btn" data-close>閉じる</button></div>`, { cls: 'wide' });
}

// ---------------- 結果 ----------------
function showResult(s) {
  const L = ['秘宝', 'カード', '金貨', '秘密', '冠', '脱出'];
  const rows = s.result.rank.map((i, k) => {
    const sc = s.result.scores.find(x => x.i === i), p = s.players[i];
    return `<tr style="--c:${COLORS[i]}"><td class="rk">${k + 1}</td><td><img src="${img('p' + i)}" class="rav">${esc(p.name)}<br><small>${p.status === 'escaped' ? '脱出' : p.deep ? '深層で気絶（0点）' : '救出'}</small></td>
      ${[sc.artifacts, sc.cards, sc.gold, sc.tokens, sc.crowns, sc.escape].map(v => `<td>${v}</td>`).join('')}<td class="tot">${sc.total}</td></tr>`;
  }).join('');
  modal(`<h2>結果発表</h2><table class="restab"><tr><th></th><th></th>${L.map(l => `<th>${l}</th>`).join('')}<th>合計</th></tr>${rows}</table>
    <div class="pbtns"><button class="btn primary" id="btn-again">${app.mode === 'guest' ? 'タイトルへ' : 'もう一度（同じメンバー）'}</button><button class="btn" data-close>盤面を見る</button></div>`, { cls: 'wide' });
  $('#btn-again').onclick = () => { if (app.mode === 'guest') location.href = location.pathname; else { $('#modal').hidden = true; app.s = null; app.view = null; renderLobby(); show('scr-lobby'); lobbyChanged(); } };
}

// ---------------- あそびかた ----------------
// 秘密トークンと市場の品の一覧（今の試合の定義、なければ基本セット）
function itemsRules() {
  const D = app.view ? E.defs(app.view) : E.defs({ packs: [], mapId: 'ryukutsu' });
  const row = (im, name, desc) => `<div><img src="${img(im)}"><span><b>${esc(name)}</b> ${desc}</span></div>`;
  return `<p class="small">部屋の<span style="color:#b48aff">紫の「？」</span>は小さな秘密、<span style="color:#f0b030">金の「？」</span>は大きな秘密（深層のみ）。1部屋に1個だけで、先に入った人が拾える（早い者勝ち）。何が出るかは拾うまでわからない。</p>
  <div class="legend items">${D.secrets.small.filter(d => !d.bonusOnly).map(d => row('t_' + d.id, d.name + '（小）', secretDesc(d))).join('')}${D.secrets.big.map(d => row('t_' + d.id, d.name + '（大）', secretDesc(d))).join('')}</div>
  <p class="small">市場の部屋にいるとき、金貨${D.rules.marketPrice}枚で買える。</p>
  <div class="legend items">${D.market.map(m => row('t_' + m.id, m.name, esc(m.desc))).join('')}</div>
  <p class="small">持ち物はプレイヤー欄に絵つきで出る（マウスを乗せると説明）。取っておいた秘密は画面右下のボタンで使う。</p>`;
}
function showRules() {
  modal(`<h2>あそびかた</h2><div class="rules">
  <p>竜が眠る洞窟に忍びこみ、<b>秘宝を持って地上へ戻る</b>ぬすっとのゲーム。物音を立てると竜が目を覚まして襲ってくる。</p>
  <h3>手番の順と開始ボーナス</h3><ul>
  <li>手番の順はゲーム開始時にくじで決まり、ゲーム中は変わらない（プレイヤー欄の「○番手」）。</li>
  <li>3番手・4番手は不利なので、開始時に秘密を1つ選んで持って始める。4番手が先に選び、残りから3番手が選ぶ。
  選べるのは「風の羽根（${IC.bt}+1）」「忍びの心得（${IC.sk}+1）」「砥石（${IC.sw}+1）」「金貨袋（すぐ${IC.gd}+2）」。金貨袋以外は取っておいて好きな手番に使う。</li></ul>
  <h3>手番</h3><ul>
  <li>手札5枚を<b>すべて</b>出す。カードから ${IC.sk} 技・${IC.sw} 剣・${IC.bt} 足・${IC.cl} 物音・${IC.gd} 金貨 が得られる。</li>
  <li>${IC.sk} 技で列や常設のカードを買う（捨て札に入り、次からデッキで使える）。仕掛けは買うとすぐ効果。</li>
  <li>${IC.sw} 剣で怪物を倒すと報酬。通路の「牙」は1つにつき剣1で払う（足りないと1ダメージ）。</li>
  <li>${IC.bt} 足1で通路を1本進む。<b>水晶洞</b>に入るとその手番はもう歩けない。</li>
  <li>手番の終わりに列が補充される。新しい札に <b>🐉竜の紋章</b> があると<b>竜の襲撃</b>。</li></ul>
  <h3>通路の印</h3>
  <div class="legend">
    <div><svg viewBox="-24 -24 48 48"><g class="ti foot">${TUN_SVG.foot}</g></svg><span><b>足+</b> この通路は足が1つ余分に要る（数字があればその数）</span></div>
    <div><svg viewBox="-24 -24 48 48"><g class="ti mon">${TUN_SVG.mon}</g></svg><span><b>牙（怪物）</b> 1つにつき${IC.sw}剣1で払う。足りない分は1ダメージ</span></div>
    <div><svg viewBox="-24 -24 48 48"><g class="ti lock">${TUN_SVG.lock}</g></svg><span><b>錠</b> 市場で買える合鍵がないと通れない</span></div>
    <div><svg viewBox="-24 -24 48 48"><g class="ti oneway"><path d="M-18,-17 L16,0 L-18,17 L-9,0 Z"/></g></svg><span><b>一方通行</b> 矢印の向きにしか進めない</span></div>
  </div>
  <h3>深層</h3><ul>
  <li>盤面の赤い点線より下が<b>深層</b>。深いところほど秘宝の点が高い（ランダム地図では秘宝はすべて深層）。</li>
  <li>深層にいるときに気絶すると<b>0点</b>（秘宝もカードの点もなし）。浅い層なら村人に救出されて得点できる。</li>
  <li>ランダム地図では、深層の最上段に市場がひとつある。<b>40点の秘宝</b>は最下段にあり、入るには必ず水晶洞を通る（錠の近道か、帰りの一方通行があることも）。</li></ul>
  <h3>持ち物（秘密トークンと市場）</h3>
  ${itemsRules()}
  <h3>物音と竜</h3><ul>
  <li>物音を立てると自分の色の玉が物音エリアに置かれる。襲撃のとき物音エリアの玉は全部袋に入り、竜の怒りの数だけ袋から引く。</li>
  <li>自分の色が出るたび1ダメージ。体力が尽きると気絶。黒玉は空振り。</li>
  <li>秘宝を取ったり竜の卵を見つけると竜の怒りが上がる。</li></ul>
  <h3>秘宝と脱出</h3><ul>
  <li>秘宝は1つまで（市場の大きな袋で+1）。秘宝を持って入口から地上へ出ると脱出（+20点）。</li>
  <li>だれかが脱出／気絶すると<b>カウントダウン</b>開始。その人の手番ごとに竜が荒れ狂い、最後は全員気絶。</li>
  <li>気絶したとき<b>深層</b>にいると0点。浅い層なら救出されて得点できる（脱出ボーナスなし）。</li></ul>
  <h3>得点</h3><p>秘宝＋カードの点＋金貨＋秘密トークン＋冠＋脱出ボーナス。</p>
  <p class="small">このゲームはデッキ構築ダンジョン探索というジャンルに着想を得たオリジナル作品です。カード・地図・数値はすべて独自のものです。</p>
  </div><div class="pbtns"><button class="btn" data-close>閉じる</button></div>`, { cls: 'wide' });
}

// ---------------- 通信の設定 ----------------
function netSettings() {
  const c = netConfig();
  modal(`<h2>通信の設定（TURNサーバー）</h2>
    <p class="small">家が違う友だちとつながるために、Metered の TURN サーバーを使います。どちらか一方を入れてください。ここで入れた値はこのブラウザにだけ保存され、ロビーの「招待URLをコピー」で作るURLにも含まれます（開いた友だちは設定不要）。</p>
    <p class="small"><b>A) アプリ名とAPIキー</b>（xxx.metered.live の xxx と、TURN Credential の API キー）</p>
    <label class="fld">アプリ名 <input id="nc-app" value="${esc(c.meteredApp || '')}"></label>
    <label class="fld">APIキー <input id="nc-key" value="${esc(c.meteredKey || '')}"></label>
    <p class="small"><b>B) Username と Credential</b>（ダッシュボードの ICE サーバー設定にある固定の資格情報）</p>
    <label class="fld">Username <input id="nc-user" value="${esc(c.turnUser || '')}"></label>
    <label class="fld">Credential <input id="nc-pass" value="${esc(c.turnPass || '')}"></label>
    <p class="small" id="nc-st">状態: ${hasTurn() ? 'TURN 設定あり（確認中…）' : 'STUN のみ'}</p>
    <div class="pbtns"><button class="btn primary" id="nc-save">保存して確認</button><button class="btn" id="nc-probe">TURN接続テスト</button><button class="btn" data-close>閉じる</button></div>
    <p class="small">「TURN接続テスト」は、TURNサーバー経由だけで通信路を作れるかを実際に試します（約6秒）。成功すれば、家が違う友だちともつながります。</p>`);
  $('#nc-probe').onclick = async () => {
    $('#nc-st').textContent = 'TURN接続テスト中…（約6秒）';
    const r = await probeTurn();
    if ($('#nc-st')) $('#nc-st').innerHTML = r.ok ? `<b class="good">TURN接続テスト成功（中継候補 ${r.n}件）</b>` : `<b class="warn">TURN接続テスト失敗: ${esc(r.err)}</b>`;
  };
  const check = async () => {
    const r = await testTurn();
    const st = $('#nc-st'); if (!st) return;
    st.innerHTML = r.ok ? `<b class="good">TURN 資格情報を取得できました（${r.n}件）</b>` : (hasTurn() ? `<b class="warn">TURN を取得できません: ${esc(r.err)}</b>` : '状態: STUN のみ');
  };
  if (hasTurn()) check();
  $('#nc-save').onclick = () => { saveNetConfig({ meteredApp: $('#nc-app').value.trim(), meteredKey: $('#nc-key').value.trim(), turnUser: $('#nc-user').value.trim(), turnPass: $('#nc-pass').value.trim() }); $('#nc-st').textContent = '確認中…'; check(); };
}

// ---------------- チャット ----------------
function showChat(name, text) {
  const d = document.createElement('div'); d.className = 'chatmsg'; d.innerHTML = `<b>${esc(name || '')}</b> ${esc(text)}`;
  $('#chatlog').appendChild(d); setTimeout(() => d.remove(), 9000);
}
function sendChat(text) {
  text = text.trim().slice(0, 60); if (!text) return;
  if (app.mode === 'guest') app.guest.send({ t: 'chat', text });
  else { const n = app.lobby.seats[app.me].name; if (app.mode === 'host') app.host.broadcast({ t: 'chat', name: n, text }); showChat(n, text); }
}

// ---------------- 起動 ----------------
function init() {
  FX.initFx();
  initTitle();
  $('#btn-all').onclick = () => act({ t: 'playAll' });
  $('#btn-end').onclick = () => {
    const s = app.view, p = s.players[app.me];
    if (p.hand.length) return toast('手札を全部出してから終了');
    const left = (s.ts.sk >= 2 ? `技${s.ts.sk} ` : '') + (s.ts.bt >= 1 && app.reach.rooms.size ? `足${s.ts.bt} ` : '');
    if (left && !confirm(`${left}が残っています。手番を終えますか？`)) return;
    act({ t: 'end' });
  };
  $('#btn-sound').onclick = () => { const on = audio.toggle(); $('#btn-sound').textContent = on ? '🔊' : '🔇'; };
  $('#btn-sound').textContent = audio.on ? '🔊' : '🔇';
  $('#btn-fast').onclick = () => { FX.setSpeed(FX.speed === 1 ? 2 : 1); $('#btn-fast').classList.toggle('on', FX.speed > 1); };
  $('#btn-log').onclick = () => $('#logwrap').classList.toggle('open');
  $('#btn-help').onclick = showRules;
  $("#btn-deck").onclick = showDeck;
  $('#chatin').addEventListener('keydown', e => { if (e.key === 'Enter') { sendChat(e.target.value); e.target.value = ''; } });
  window.__ryu = { app, E, setAuto(v) { app.auto = v; kickBot(); }, render, enqueue, testDragon() { const s = app.s; s.fx = []; s.players.forEach(p => p.clank += 2); E.dragonAttack(s, 2); enqueue(s, s.fx.slice()); } };
}
init();
