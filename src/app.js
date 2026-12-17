// 竜窟のぬすっと — 画面・進行・通信
import * as E from './engine.js';
import { botAction } from './bot.js';
import { botAction as oldBotAction } from './bot_old.js'; // 自動操縦の兜だけが使う、2026.12.16s の改良より前の弱いCPU
import { PACKS, PACK_BY_ID, allMaps, mapPack, OPTIONS, isOpt, deckWarnings, packGroup, packMaps, packCardList } from './packs/index.js';
import { Board, TUN_SVG, cardHTML, cardLine, invHTML, secretDesc, nameOf, reachable, COLORS, COLOR_NAMES, img, esc, secretName } from './view.js';
import { IC, opsText } from './text.js';
import * as FX from './fx.js';
import { sfx, audio } from './audio.js';
import { Host, Guest, makeCode } from './net.js';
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
  undo: [], lastHost: 0, reconnecting: false,
};
sessionStorage.setItem('ryukutsu.tok', app.token);
const prof = LS.get('profile', { name: '' });
let board;

// ---------------- 汎用 ----------------
function show(id) { $$('.screen').forEach(e => e.classList.toggle('active', e.id === id)); if (id !== 'scr-game') setWaiting(false); }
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
  if (LS.get('hostsave')) { $('#btn-resume').hidden = false; $('#btn-resume').onclick = () => resumeHost(); }
  const q = new URLSearchParams(location.search);
  // 招待URLに通信設定が付いていれば保存（自分で設定済みなら上書きしない）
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
  app.host?.close();
  app.host = new Host(app.code, { data: onHostData, close: onHostClose, error: e => console.warn(e), status: (k, n) => {
    if (k === 'reopen') toast('通信が切れたので、部屋を開き直しています…', 4000);
    if (k === 'open') toast(`部屋 ${app.code} を開き直しました。友だちは自動で戻ってきます`, 4000);
    if (k === 'wait' && n % 5 === 4) toast('部屋を開き直しています（前の接続が残っているので空くのを待っています）…', 3500);
  } });
  $('#lobby-status').textContent = '部屋を準備中…';
  await app.host.open();
  hostHeartbeat();
  $('#lobby-status').innerHTML = '友だちを待っています。コードか招待URLを送ってください。';
}
function inviteURL() {
  const u = new URL(location.href); u.search = ''; u.hash = '';
  u.searchParams.set('room', app.code);
  return u.toString();
}
function renderLobby() {
  const L = app.lobby, host = app.mode !== 'guest';
  $('#lobby-code').innerHTML = app.mode === 'solo' ? 'ひとりで遊ぶ（CPUと対戦）' : `部屋コード <b>${app.code || '…'}</b> <button class="btn small" id="btn-copy">招待URLをコピー</button>`;
  $('#btn-copy') && ($('#btn-copy').onclick = () => { const url = inviteURL(); navigator.clipboard.writeText(url).then(() => toast('招待URLをコピーしました'), () => toast(url, 5000)); });
  $('#seats').innerHTML = L.seats.map((s, i) => `<div class="seat" style="--c:${COLORS[i]}">
      <img src="${img('p' + i)}"><div class="sname">${esc(s.name)}${s.kind === 'cpu' ? ' <small>CPU</small>' : ''}${s.kind === 'human' && !s.online ? ' <small>切断</small>' : ''}${i === app.me ? ' <small>あなた</small>' : ''}</div>
      ${host && i > 0 ? `<button class="btn small ghost" data-kick="${i}">外す</button>` : ''}</div>`).join('')
    + (host && L.seats.length < 4 ? `<button class="btn" id="btn-addcpu">＋ CPUを入れる</button>` : '');
  $$('[data-kick]').forEach(b => b.onclick = () => { const i = +b.dataset.kick; const s = L.seats[i]; if (s.kind === 'human') { const c = [...app.host.conns.values()].find(c => c._tok === s.token); c && app.host.send(c, { t: 'kicked' }); } L.seats.splice(i, 1); lobbyChanged(); });
  $('#btn-addcpu') && ($('#btn-addcpu').onclick = () => { L.seats.push({ kind: 'cpu', name: CPU_NAMES[L.seats.length - 1] || 'CPU' }); lobbyChanged(); });
  const maps = allMaps(L.packs);
  $('#lobby-map').innerHTML = maps.map(m => `<option value="${m.id}" ${m.id === L.mapId ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
  $('#lobby-map').disabled = !host;
  $('#lobby-map').onchange = e => { L.mapId = e.target.value; const mp = mapPack(L.mapId); if (mp && !L.packs.includes(mp)) L.packs = [...L.packs, mp]; lobbyChanged(); };
  const PKG = [['map', '🗺 地図つきの拡張', 'その地図を選ぶと必ず入る。ほかの地図でも札だけ混ぜられる'], ['cards', '🃏 札の拡張', 'どの地図でも遊べる（小拡張の札は最初の列には並ばない）']];
  $('#lobby-packs').innerHTML = `<div class="pkgrp pkgrp-base"><button class="btn small ghost pkcards" data-cards="base">カード一覧</button><b>📜 基本</b><small>どの地図でも使う札（ダンジョンの山札100枚・常設・最初のデッキ）</small></div>` + PKG.map(([g, title, note]) => { const list = PACKS.filter(p => p.id !== 'base' && packGroup(p.id) === g); return list.length ? `<div class="pkgrp pkgrp-${g}"><b>${title}</b><small>${note}</small></div>` + list.map(p => packHTML(p, g)).join('') : ''; }).join('') || '<small>拡張パックなし</small>';
  function packHTML(p, g) { return `<label class="pack pk-${g}"><input type="checkbox" data-pack="${p.id}" ${L.packs.includes(p.id) || mapPack(L.mapId) === p.id ? 'checked' : ''} ${host && mapPack(L.mapId) !== p.id ? '' : 'disabled'}> <b>${esc(p.name)}</b><small>${esc(p.desc || '')}</small>${g === 'map' ? `<em class="pkmap">地図: ${packMaps(p.id).map(esc).join('・')}</em>` : ''}<span class="pkcards-row"><button class="btn small ghost pkcards" data-cards="${p.id}">カード一覧</button></span></label>`; }
  $$('[data-cards]').forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); showPackCards(b.dataset.cards); }); // 見るだけ（ゲストも押せる）
  $$('[data-pack]').forEach(c => c.onchange = () => { L.packs = [...$$('[data-pack]').filter(x => x.checked).map(x => x.dataset.pack), ...L.packs.filter(isOpt)]; lobbyChanged(); });
  // 設定（L.packs に 'opt:…' で入れる）
  $('#lobby-opts').innerHTML = OPTIONS.filter(o => (!o.mapOnly || (mapPack(L.mapId) && !PACK_BY_ID[mapPack(L.mapId)]?.addDeck)) && (!o.addOnly || hasAddCards(L))).map(o => `<label class="pack"><input type="checkbox" data-opt="${o.id}" ${L.packs.includes(o.id) ? 'checked' : ''} ${host ? '' : 'disabled'}> <b>${esc(o.name)}</b><small>${esc(o.desc)}</small></label>`).join('');
  $$('[data-opt]').forEach(c => c.onchange = () => { L.packs = c.checked ? [...L.packs, c.dataset.opt] : L.packs.filter(x => x !== c.dataset.opt); lobbyChanged(); });
  const mpk = mapPack(L.mapId); $('#lobby-maphint') && ($('#lobby-maphint').textContent = mpk ? `この地図では拡張「${PACKS.find(p => p.id === mpk)?.name.replace(/^拡張「|」$/g, '')}」が必ず入り、${PACK_BY_ID[mpk]?.addDeck ? '拡張の札が札のプールに加わり、その中から山札100枚を選びます（竜の紋章は基本と同じくらい）' : L.packs.includes('opt:basepool') ? '拡張の100枚と基本の100枚、200枚のプールから山札100枚を選びます' : '山札が拡張の100枚に入れ替わります'}` : '');
  { const w = lobbyWarnings(L); $('#lobby-warn').innerHTML = w.length ? '<b>⚠ 遊び方が大きく変わります</b><ul>' + w.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : ''; }
  $('#btn-start').hidden = !host;
  $('#btn-start').disabled = L.seats.length < 2;
  $('#btn-start').onclick = startGame;
  $('#lobby-status').hidden = app.mode === 'solo';
  $('#btn-leave').onclick = () => location.href = location.pathname;
}
// ロビーのカード一覧（基本の山札と各拡張）。分け方は packCardList。札の面は、その拡張だけを入れた仮の状態で作る
function showPackCards(pid) {
  const L = packCardList(pid); if (!L) return;
  const fake = { packs: pid === 'base' ? [] : [pid], mapId: 'ryukutsu' };
  const grid = items => `<div class="deckgrid">${items.map(([id, n, note]) => `<div class="slot"><div class="pkc">${cardHTML(fake, id)}${n > 1 ? `<span class="left">${n >= 99 ? '∞' : '×' + n}</span>` : ''}</div>${note ? `<small class="pknote">${esc(note)}</small>` : ''}</div>`).join('')}</div>`;
  modal(`<h2>${esc(L.name)}のカード一覧</h2>${L.intro ? `<p class="pkhint">${esc(L.intro)}</p>` : ''}`
    + L.sections.map(x => `<h3>${esc(x.title)}</h3>${x.note ? `<p class="pkhint">${esc(x.note)}</p>` : ''}${grid(x.items)}`).join('')
    + '<div class="pbtns"><button class="btn" data-close>閉じる</button></div>', { cls: 'pkcardlist' });
}
// 基本の山札に札を足す拡張（または地図）が入っているか（「基本の山札を外す」を出すかどうか）
function hasAddCards(L) {
  const mp = mapPack(L.mapId); if (mp && !PACK_BY_ID[mp]?.addDeck) return false; // 山札を入れ替える地図では意味がない
  return [...L.packs.filter(x => !isOpt(x)), mp].some(id => id && PACK_BY_ID[id] && Object.values(PACK_BY_ID[id].cards || {}).some(c => !c.reserve && !c.starter && !c.tome && !c.hired));
}
function lobbyWarnings(L) { return deckWarnings([...lobbyPacks(L), mapPack(L.mapId)].filter(Boolean), String(L.mapId).includes(':') ? L.mapId : L.mapId + ':1').warnings; }
function lobbyPacks(L) { return L.packs.filter(x => !OPTIONS.find(o => o.id === x)?.mapOnly || mapPack(L.mapId)).filter(x => x !== 'opt:nobase' || hasAddCards(L)); }
function lobbyChanged() { renderLobby(); if (app.mode === 'host') app.host.broadcast({ t: 'lobby', lobby: app.lobby, v: VERSION }); }

// ---------------- 通信（ホスト） ----------------
function onHostData(conn, d) {
  const L = app.lobby;
  conn._last = Date.now();
  if (d.t === 'pong') return;
  if (d.t === 'hello') {
    conn._tok = d.token;
    if (d.v && d.v !== VERSION) { app.host.send(conn, { t: 'version', v: VERSION }); }
    let i = L.seats.findIndex((s, k) => k > 0 && s.token === d.token);
    // ゲーム中: 同じ名前の席に戻す（タブを閉じて開き直した人）。なければ席を選んでもらう
    if (i < 0 && app.s) i = L.seats.findIndex((s, k) => k > 0 && s.kind === 'human' && s.name === d.name);
    if (i < 0) {
      if (app.s) {
        const seats = L.seats.map((s, k) => ({ i: k, name: s.name, online: !!s.online })).filter(x => x.i > 0 && L.seats[x.i].kind === 'human');
        if (!seats.length) return app.host.send(conn, { t: 'full', why: 'ゲームはもう始まっています' });
        return app.host.send(conn, { t: 'pick', seats });
      }
      if (L.seats.length >= 4) return app.host.send(conn, { t: 'full', why: '満員です' });
      L.seats.push({ kind: 'human', name: (d.name || 'ゲスト').slice(0, 8), token: d.token, online: true });
      i = L.seats.length - 1;
    }
    seatConn(conn, i, d.token);
    return;
  }
  if (d.t === 'claim' && app.s) { // 席を選んで戻る
    const s = L.seats[d.i];
    if (!s || d.i === 0 || s.kind !== 'human') return app.host.send(conn, { t: 'full', why: 'その席には戻れません' });
    conn._tok = d.token; seatConn(conn, d.i, d.token);
    return;
  }
  if (d.t === 'undo' && conn._seat != null) return doUndo(conn._seat);
  if (d.t === 'act' && app.s && conn._seat != null) doAction(conn._seat, d.a);
  if (d.t === 'chat') { app.host.broadcast({ t: 'chat', name: L.seats[conn._seat]?.name, text: d.text }); showChat(L.seats[conn._seat]?.name, d.text); }
}
// 席に接続を結びつける（前の接続が残っていれば切る）
function seatConn(conn, i, token) {
  const L = app.lobby, seat = L.seats[i];
  for (const c of app.host.conns.values()) if (c !== conn && c._seat === i) { c._seat = null; try { c.close(); } catch {} }
  seat.online = true; seat.token = token; conn._seat = i; conn._last = Date.now();
  app.host.send(conn, { t: 'welcome', me: i, lobby: L });
  if (app.s) { app.s.players[i].offline = false; sendState(conn, i, []); }
  lobbyChanged();
  toast(`${esc(seat.name)} が${app.s ? '戻りました' : '入りました'}`);
}
// 生存確認: 黙って消えた接続（タブを閉じた等）を切断として扱う
function hostHeartbeat() {
  clearInterval(app.hb);
  app.hb = setInterval(() => {
    if (app.mode !== 'host' || !app.host) return;
    for (const c of [...app.host.conns.values()]) {
      if (c._seat == null) continue;
      if (Date.now() - (c._last || Date.now()) > 15000) { app.host.conns.delete(c.peer); try { c.close(); } catch {} onHostClose(c); c._seat = null; continue; }
      app.host.send(c, { t: 'ping' });
    }
  }, 4000);
}
function onHostClose(conn) {
  const i = conn._seat; if (i == null) return;
  const s = app.lobby.seats[i]; if (!s || s.token !== conn._tok) return;
  s.online = false; app.offSince[i] = Date.now();
  if (app.s) app.s.players[i].offline = true;
  toast(`${esc(s.name)} の通信が切れました`);
  lobbyChanged(); kickBot();
}
// ほかの人が見つけた秘密の中身は演出にも載せない
const maskFx = (fx, i) => fx.map(e => (e.k === 'secret' || e.k === 'bonus') && e.pid !== i ? { ...e, id: null, name: null } : e);
function sendState(conn, i, fx) { app.host.send(conn, { t: 'state', s: E.maskFor(app.s, i), fx: maskFx(fx, i), me: i }); }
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
  const g = app.guest = new Guest(code, {
    data: onGuestData,
    close: () => { if (g !== app.guest) return; toast('ホストとの通信が切れました。再接続します…', 4000); retryLater(2500); },
  });
  try { await app.guest.open(); app.lastHost = Date.now(); app.guest.send({ t: 'hello', name: myName(), token: app.token, v: VERSION }); sessionStorage.setItem('ryukutsu.joined', code); }
  catch (e) { console.warn(e); toast('部屋に入れませんでした。部屋コードが合っているか、ホストが部屋を開いたままかを確かめてください', 6000); app.mode = null; }
}
// 再接続の予約は1つだけ（古い接続の切断の知らせで、つながったばかりの接続を切らない）
function retryLater(ms) { clearTimeout(app.reTimer); app.reTimer = setTimeout(() => reconnect(), ms); }
async function reconnect() {
  if (app.reconnecting || app.mode !== 'guest') return;
  app.reconnecting = true; clearTimeout(app.reTimer);
  try { app.guest?.close(); } catch {}
  const g = app.guest = new Guest(app.code, { data: onGuestData, close: () => { if (g === app.guest) retryLater(3000); } });
  try { await g.open(); if (g !== app.guest) return; app.lastHost = Date.now(); g.send({ t: 'hello', name: myName(), token: app.token, v: VERSION }); toast('再接続しました'); }
  catch { if (g === app.guest) retryLater(4000); }
  finally { app.reconnecting = false; }
}
// 画面に戻ってきたとき（スマホで別のアプリから戻った等）は、切れていればすぐつなぎ直す
document.addEventListener('visibilitychange', () => { if (!document.hidden && app.mode === 'guest' && app.guest && !app.guest.conn?.open && !app.reconnecting) reconnect(); });
// ホストから15秒なにも来なければ切れたとみなして再接続
setInterval(() => { if (app.mode === 'guest' && app.guest && app.lastHost && Date.now() - app.lastHost > 15000 && !app.reconnecting) { toast('ホストとの通信が途切れました。再接続します…', 3000); app.lastHost = Date.now(); reconnect(); } }, 5000);
function pickSeat(seats) {
  modal(`<h2>どの席に戻りますか？</h2><p>ゲームはもう始まっています。自分の席を選ぶと、続きから遊べます。</p>
    <div class="pbtns">${seats.map(x => `<button class="btn big" data-seat="${x.i}">${esc(x.name)}${x.online ? '<small>接続中</small>' : '<small>切断中</small>'}</button>`).join('')}</div>`);
  $$('[data-seat]').forEach(b => b.onclick = () => { $('#modal').hidden = true; app.guest.send({ t: 'claim', i: +b.dataset.seat, token: app.token }); });
}
function onGuestData(d) {
  app.lastHost = Date.now();
  if (d.t === 'ping') return app.guest.send({ t: 'pong' });
  if (d.t === 'pick') return pickSeat(d.seats);
  if (d.t === 'err') { toast(esc(d.err)); sfx.bad(); }
  if (d.t === 'tolobby') { app.queue = []; app.view = null; $('#modal').hidden = true; renderLobby(); show('scr-lobby'); toast('ホストが次のゲームの準備を始めました'); return; }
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
  const w = lobbyWarnings(L); if (w.length && !confirm('この組み合わせでは遊び方が大きく変わります。\n\n・' + w.join('\n・') + '\n\nこのまま始めますか？')) return;
  app.s = E.newGame({ players: L.seats.map(s => ({ name: s.name, cpu: s.kind === 'cpu' })), packs: lobbyPacks(L), mapId: L.mapId, seed: (Math.random() * 2 ** 32) >>> 0 });
  app.undo = []; markUndo();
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
  app.mode = 'host'; app.me = 0; app.lobby = sv.lobby; app.code = sv.code; app.s = sv.s; app.undo = []; markUndo();
  app.lobby.seats.forEach((s, i) => { if (i > 0 && s.kind === 'human') { s.online = false; app.s.players[i].offline = true; app.offSince[i] = Date.now(); } });
  app.lobby.seats[0].token = app.token;
  enterGame(); enqueue(app.s, []);
  try { await openHost(); toast(`部屋 ${app.code} を再開しました。友だちは同じURLで戻れます`, 4000); } catch { toast('部屋をまだ開けません。開けるまで自動で試し続けます', 5000); }
}

// ---------------- 一手戻す（ホスト／ソロが管理） ----------------
// 戻せるのは手番の人の「カードを出す」「秘密を使う」と、その後の選択（選ぶ・除外）だけ。
// 乱数を使った・山札を引いた・霧が晴れた・歩いた・買った・戦った・手番を終えた、のどれかが起きたら戻せない（履歴を消す）
const UNDO_ACTS = new Set(['play', 'playAll', 'secret', 'spendScale', 'stash', 'hire']);
const UNDO_PEND = new Set(['choose', 'trash']);
function undoMark(s) { return JSON.stringify([s.peek || 0, s.rng, s.turn, s.round, s.deck.length, s.ddiscard.length, s.dragon, Object.keys(s.revealed || {}).length, s.players.map(p => [p.deck.length, p.room, p.status])]); }
function markUndo() { if (app.s) app.s.undoBy = app.undo.length ? app.undo[app.undo.length - 1].pid : -1; }
function doUndo(pid) {
  const top = app.undo[app.undo.length - 1];
  const err = t => { if (pid === app.me) { toast(t); sfx.bad(); } else { const c = [...app.host.conns.values()].find(c => c._seat === pid); c && app.host.send(c, { t: 'err', err: t }); } };
  if (!app.s || app.s.over || !top || top.pid !== pid) return err('戻せる操作がありません');
  app.undo.pop();
  const seq = app.s.seq;
  app.s = JSON.parse(top.snap);
  app.s.seq = seq + 1; app.s.fx = [{ k: 'undo', pid }];
  app.s.log.push(`${app.s.players[pid].name} は一手戻した`);
  markUndo();
  const fx = app.s.fx.slice();
  broadcastState(fx); enqueue(app.s, fx); saveHost();
}
function doAction(pid, a, byBot) {
  if (!app.s || !a) return;
  if (!byBot && app.s.ts?.autopilot && pid === app.s.turn && !app.s.over && (!app.s.pend || app.s.pend.pid === pid)) {
    if (pid === app.me) { toast('🤖 自動操縦中: この手番の残りはCPUが操作します'); sfx.bad(); } else { const c = [...app.host.conns.values()].find(c => c._seat === pid); c && app.host.send(c, { t: 'err', err: '🤖 自動操縦中: この手番の残りはCPUが操作します' }); }
    return;
  }
  const pend = app.s.pend, snap = JSON.stringify(app.s), m0 = undoMark(app.s);
  const r = E.dispatch(app.s, pid, a);
  if (!r.err) {
    const ok = !app.s.over && pid === app.s.turn && !isBot(pid) && undoMark(app.s) === m0
      && (pend ? pend.pid === pid && UNDO_PEND.has(pend.kind) : UNDO_ACTS.has(a.t));
    if (ok) { app.undo.push({ pid, snap }); if (app.undo.length > 40) app.undo.shift(); } else app.undo = [];
    markUndo();
  }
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
function undo() {
  if (!app.view || app.view.undoBy !== app.me || app.busy) return;
  if (app.mode === 'guest') app.guest.send({ t: 'undo' }); else doUndo(app.me);
}
// CPU（と切断中の人）を動かす
function actor(s) { return s.pend ? s.pend.pid : s.turn; }
function isBot(i) {
  const seat = app.lobby.seats[i];
  if (!seat) return true;
  if (seat.kind === 'cpu') return true;
  if (app.s?.ts?.autopilot && i === app.s.turn && !app.s.over && (!app.s.pend || app.s.pend.pid === i)) return true; // 自動操縦の兜
  if (i === app.me && app.auto) return true;
  if (seat.kind === 'human' && !seat.online && i !== app.me && Date.now() - (app.offSince[i] || 0) > 20000) return true;
  return false;
}
// 自動操縦の兜: 前の弱いCPU（bot_old.js）で動かす。前のCPUが知らない新しい場面で、出した手が通らない（エラー・例外）ときや、
// 同じ手番で手数が多すぎるときは、今のCPUの手にする（止まらないように）
function autopilotAction(s, who) {
  const n = s.ts.autoSteps = (s.ts.autoSteps || 0) + 1;
  if (n <= 80) try {
    const a = oldBotAction(s, who);
    if (a && !E.dispatch(JSON.parse(JSON.stringify(s)), who, a).err) return a;
  } catch (e) { console.warn('自動操縦（前のCPU）', e); }
  return botAction(s, who);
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
    const a = app.s.ts?.autopilot && who === app.s.turn && app.lobby.seats[who]?.kind !== 'cpu' ? autopilotAction(app.s, who) : botAction(app.s, who);
    if (a) doAction(who, a, true);
  }, (app.s.pend ? 500 : 420) / FX.speed);
}

// ---------------- 自分の番の知らせ ----------------
// 自分の番（または、ほかの人の番に自分が選ぶ番）になったら: 大きな表示と画面のふちの光・鐘の音（🔔 で切り替え。効果音のオン・オフとは別）。
// そのあいだは手札の欄を光らせ、タブの題名にも出す（別のタブを見ていても分かるように）。
const TITLE = document.title;
function waitingOnMe(s) {
  if (!s || s.over || app.me == null) return false;
  const p = s.players[app.me]; if (!p) return false;
  return s.pend ? s.pend.pid === app.me : s.turn === app.me && p.status === 'in';
}
function setWaiting(on, s) {
  const was = app.waiting; app.waiting = on;
  document.body.classList.toggle('myturn', on);
  document.title = on ? `▶あなたの番｜${TITLE}` : TITLE;
  if (on && !was) {
    audio.bell();
    if (document.hidden) app.turnUnseen = true; else turnBanner(s);
  }
  if (!on) app.turnUnseen = false;
}
function turnBanner(s) {
  FX.turnFlash();
  FX.banner(s?.pend && s.turn !== app.me ? 'あなたが選ぶ番です' : 'あなたの番です', 'myturn', 1400);
}
// 裏のタブで番が来ていたら、戻ってきたときに表示だけ出す
document.addEventListener('visibilitychange', () => { if (!document.hidden && app.turnUnseen && app.waiting) { app.turnUnseen = false; turnBanner(app.view); } });
// 招待のURLや再読み込みで入ったときも、どこかを一度押せば音が出せるように（ブラウザは押す前の音を止める）
addEventListener('pointerdown', () => audio.unlock(), { once: true });

// ---------------- 描画キュー ----------------
function enqueue(s, fx) { app.queue.push({ s: JSON.parse(JSON.stringify(s)), fx }); if (!app.busy) drain(); }
async function drain() {
  app.busy = true;
  // 描画で例外が出ても、待ち行列を止めない（止まると以後の操作がすべて効かなくなる）
  try {
    if ($('#scr-game').classList.contains('active') === false) enterGame();
    while (app.queue.length) {
      const { s, fx } = app.queue.shift();
      try { await playFx(s, fx); } catch (e) { console.error(e); }
      app.view = s; try { render(); } catch (e) { console.error(e); }
      setWaiting(waitingOnMe(s), s);
    }
  } finally { app.busy = false; }
  kickBot();
}

async function playFx(s, fx) {
  const prev = app.view;
  const big = fx.some(e => ['dragon', 'ko', 'end', 'escape', 'countdown'].includes(e.k));
  if (!big || !prev) { app.view = s; render(); }
  const names = s.players.map(p => p.name);
  for (const e of fx) {
    switch (e.k) {
      case 'turn': break; // 自分の番の知らせは drain の setWaiting で出す（ほかの人の番に自分が選ぶときも）
      case 'play': sfx.card(); break;
      case 'buy': case 'device': {
        e.k === 'device' ? sfx.device() : sfx.buy();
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
        if (e.n > 0) { sfx.clank(e.n); for (let k = 0; k < Math.min(e.n, 4); k++) setTimeout(() => FX.cube(from, to, COLORS[e.pid]), k * 90); FX.popText(from.x, from.y - 50, `ガチャン！ 物音+${e.n}`, 'clank'); }
        else FX.popText(to.x, to.y, `物音${e.n}`, 'good');
        break;
      }
      case 'gold': { const p = playerPos(e.pid); sfx.coin(Math.abs(e.n)); p && FX.popText(p.x, p.y, `${e.n > 0 ? '+' : ''}${e.n} 金貨`, e.n > 0 ? 'gold' : 'bad'); break; }
      case 'move': sfx.step(); break;
      case 'entrance': sfx.step(); break;
      case 'artifact': {
        sfx.treasure(); const p = board.screenPos(s, e.room); FX.sparkle(p.x, p.y, 60); FX.flameBurst(p.x, p.y, 20, 48);
        await FX.banner(`${esc(names[e.pid])} が秘宝（${e.v}点）を手に入れた！`, 'gold', 1100);
        break;
      }
      case 'secret': { sfx.secret(); const p = board.screenPos(s, s.players[e.pid].room); FX.sparkle(p.x, p.y, 24, 280); FX.popText(p.x, p.y - 60, e.pid === app.me && e.name ? esc(e.name) : '秘密', 'secret'); if (e.pid === app.me) { const d = E.secretDef(s, e.id); d && toast(`「${esc(d.name)}」を見つけた — ${secretDesc(d)}`, 4500); } break; }
      case 'ghost': { if (e.n > 0) { sfx.ghost(); toast(`👻 竜の袋に霊の玉が入った（${e.total}つ）`); } else toast(`霊の玉を祓った（残り${e.total}）`); break; }
      case 'shrine': { const pp = board.screenPos(s, e.room); FX.popText(pp.x, pp.y - 50, `🏮 祠 ${e.n}つ目`, 'secret'); break; }
      case 'vault': { sfx.secret(); const pp = board.screenPos(s, e.room); FX.sparkle(pp.x, pp.y, 20, 260); FX.popText(pp.x, pp.y - 60, { chest: '💎 宝箱を開けた', library: '📖 書庫を開けた', cell: '⛓ 牢を開けた' }[e.vault], 'secret'); break; }
      case 'medal': { sfx.secret(); const pp = board.screenPos(s, s.players[e.pid].room); FX.popText(pp.x, pp.y - 60, '⚔ 剣聖の勲章', 'secret'); break; }
      case 'endFire': { if (e.pid === app.me) toast(`この手番の終わりに竜が火を吐く（${e.n}回）`); break; }
      case 'othersDraw': { if (e.pid === app.me) toast(`ほかの人の札で、カードを${e.n}枚引いた`); break; }
      case 'altarNo': { if (e.pid === app.me) toast(`剣の祭壇: 剣が${e.need}あれば、払って褒美を選べる`); break; }
      case 'extraTurn': { if (e.pid === app.me) toast('追加の手番！ もう一度あなたの番'); break; }
      case 'curse': { const pp = board.screenPos(s, s.players[e.pid].room); FX.popText(pp.x, pp.y - 60, `💀 呪い+${e.n}`, 'dmg'); break; }
      case 'uncurse': { const pp = board.screenPos(s, s.players[e.pid].room); FX.popText(pp.x, pp.y - 60, `呪い−${e.n}`, 'heal'); break; }
      case 'wander': { if (e.from !== e.to) toast(`💀 墓守の王が${E.ZONE_NAME[e.to]}へ移った`, 2500); break; }
      case 'react': { toast(`🛡 ${s.players[e.pid].name} の「${E.card(s, e.card).name}」がかけつけた！`, 2200); break; }
      case 'gears': { if (e.room == null) toast(e.sym ? `⚙ 竜の咆哮で神殿が回った（${e.sym === 'all' ? 'すべて' : E.PART_NAME[e.sym] + 'の印'}）` : '竜の咆哮…神殿は動かなかった', 2500); break; }
      case 'part': { if (e.n !== -1) { const pp = board.screenPos(s, s.players[e.pid].room); FX.popText(pp.x, pp.y - 60, e.pid === app.me || !s.gears ? `${E.PART_NAME[e.kind]}+1` : '部品+1', 'secret'); } break; }
      case 'mine': { sfx.mine(); const pp = board.screenPos(s, e.room); FX.popText(pp.x, pp.y - 60, `⛏ 金貨+${e.gold}`, 'secret'); break; }
      case 'web': { if (e.pid === app.me) toast('蜘蛛の巣を払った（巣の点は自分にだけ見える）', 2500); break; }
      case 'cocoonNo': { if (e.pid === app.me) toast('絹の繭は剣1がないと切り開けない', 2500); break; }
      case 'mask': { sfx.secret(); const pp = board.screenPos(s, s.players[e.pid].room); FX.popText(pp.x, pp.y - 60, '👑 黄金の王の仮面（10点）', 'secret'); break; }
      case 'idol': { sfx.secret(); const pp = board.screenPos(s, s.players[e.pid].room); FX.popText(pp.x, pp.y - 60, '🐸 黄金の蛙（5点）', 'secret'); break; }
      case 'undo': { toast(`${esc(names[e.pid])} が一手戻しました`); break; }
      case 'bonus': { sfx.secret(); const pp = playerPos(e.pid); pp && FX.popText(pp.x, pp.y, e.pid === app.me && e.name ? `開始ボーナス「${esc(e.name)}」` : '開始ボーナス', 'secret'); break; }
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
      case 'escape': sfx.escape(); app.view = s; render(); { const p = board.screenPos(s, 0, s.players[e.pid]?.exitVia); FX.sparkle(p.x, p.y, 80); } await FX.banner(`${esc(names[e.pid])} が地上へ脱出！<small>カウントダウン開始</small>`, 'gold', 1500); break;
      case 'countdown': await FX.banner(e.extra == null ? '竜窟が崩れる！ 時間切れ' : `カウントダウン ${e.step}<small>竜が荒れ狂う（+${e.extra}）</small>`, 'bad', 1100); break;
      case 'end': app.view = s; render(); showResult(s); break;
      case 'trash': FX.popText(innerWidth / 2, innerHeight - 200, `「${esc(E.card(s, e.card).name)}」を除外`); break;
      case 'market': sfx.market(); break;
      case 'wound': { const pp = board.screenPos(s, s.players[e.pid].room); FX.popText(pp.x, pp.y - 60, `🗡 竜に傷+${e.n}`, 'secret'); break; }
      case 'scale': { if (e.n > 0) { const pp = board.screenPos(s, s.players[e.pid].room); FX.popText(pp.x, pp.y - 60, `<img src="${img('t_scale')}" alt="">竜鱗+${e.n}`, 'gold'); } break; }
      case 'glory': { sfx.secret(); toast(`🏆 ${esc(s.players[e.pid].name)} は「英雄の凱旋」（5点）を手に入れた`, 2500); break; }
      case 'onEscape': { toast(`🎺 ${esc(s.players[e.pid].name)} の帰還の札が効いた`, 2200); break; }
      case 'steal': { sfx.coin(2); toast(`💰 ${esc(s.players[e.pid].name)} が ${esc(s.players[e.from].name)} から金貨${e.n}を盗んだ`, 2500); break; }
      case 'mark': { const pp = board.screenPos(s, e.room); FX.popText(pp.x, pp.y - 60, '✉ 予告状', 'secret'); break; }
      case 'yokoku': { sfx.secret(); toast(`✉ ${esc(s.players[e.pid].name)} は予告どおりに秘宝を盗んだ（+7点）`, 2800); break; }
      case 'stash': { toast(`🗝 ${esc(s.players[e.pid].name)} は札を隠し金庫に伏せた`, 1800); break; }
      case 'hold': { const p = slotPos(e.row); p && FX.popText(p.x, p.y, '取り置き', 'secret'); break; }
      case 'delayed': { if (e.pid === app.me) toast('⏳ 遅れて効く札が効いた', 1800); break; }
      case 'collapse': { sfx.rocks(); toast(`🪨 ${esc(s.players[e.pid].name)} が通路を崩してふさいだ`, 2500); break; }
      case 'dig': { sfx.dig(); toast(`⛏ ${esc(s.players[e.pid].name)} が新しい抜け穴を掘った`, 2500); break; }
      case 'shift': { const pp = board.screenPos(s, e.to); FX.popText(pp.x, pp.y - 60, `秘宝（${e.v}点）が転がった`, 'secret'); break; }
      case 'rainbow': { if (e.on) { sfx.secret(); toast(`🌈 ${esc(names[e.pid])} が七色にまぶしく光りはじめた！`, 2500); } break; }
      case 'autopilot': await FX.banner(`🤖 ${esc(names[e.pid])} の兜が勝手に動きだした！<small>この手番の残りはCPUが操作して、手番を終える</small>`, 'mine', 1500); break;
      case 'reverse': toast(e.rev ? '⏳ 手番の順が逆回りになった！' : '⏳ 手番の順が元の向きに戻った', 2800); break;
      case 'swap': { sfx.device(); toast(`🎵 ${esc(names[e.pid])} と ${esc(names[e.with])} の居場所が入れ替わった！`, 2800); break; }
      case 'roulette': { sfx.device(); await FX.roulette(E.ROULETTE_NAME, e.i, `${esc(names[e.pid])} の運命のルーレット`); break; }
      case 'flip': toast(e.on ? '🙃 盤面が上下逆さになった！' : '盤面が元の向きに戻った', 2500); break;
      case 'mimic': toast(e.card ? `🪞 ものまねの鏡が「${esc(E.card(s, e.card).name)}」をまねた` : '🪞 鏡には何も映らなかった（技+1）', 2500); break;
      case 'imp': { sfx.clank(1); const pp = playerPos(e.pid); pp && FX.popText(pp.x, pp.y - 40, '👹 小鬼が騒いだ！', 'clank'); break; }
      case 'talk': { const p = e.row != null ? slotPos(e.row) : { x: innerWidth / 2, y: innerHeight - 260 }; p && FX.speech(p.x, p.y - 40, `「${esc(E.card(s, e.card).name)}」<br>${esc(e.text)}`); await new Promise(r => setTimeout(r, (e.row != null ? 1300 : 300) / FX.speed)); break; }
      case 'migrate': { const a = playerPos(e.pid), b = playerPos(e.to); if (a && b) { FX.flyCard(cardHTML(s, e.card), a, b, 900); if (e.with) setTimeout(() => FX.flyCard(cardHTML(s, e.with), a, b, 900), 150); } toast(`🐦 渡り鳥の札が${e.with ? `「${esc(E.card(s, e.with).name)}」をくわえて` : ''} ${esc(names[e.to])} の捨て札へ飛んでいった`, 2600); break; }
      case 'mirror': { sfx.secret(); await FX.banner(`🪞 ${esc(names[e.pid])} の「${esc(E.card(s, e.as).name)}」の正体は…<small>ものまねの鏡だった！</small>`, 'gold', 1500); break; }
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
  const wm = waitingOnMe(s);
  $('#turninfo').innerHTML = s.over ? 'ゲーム終了' : `第${s.round}ラウンド　` + (s.rev ? '<span class="revmark" title="逆回りの砂時計: 手番の順が逆回り">⟲ 逆回り</span> ' : '') + (s.ts?.autopilot ? '<span class="autopilot">🤖 自動操縦中</span> ' : '') + (wm && s.turn === me ? '<span class="youturn">あなたの番</span>' : `<b style="color:${COLORS[s.turn]}">${esc(cur.name)}</b> の番` + (wm ? ' <span class="youturn">あなたが選ぶ番</span>' : '')) + (s.log.length ? `<div class="ticker">${esc(E.logText(s.log[s.log.length - 1], me))}</div>` : '');
  $('#rage').innerHTML = '<span class="lbl">竜の怒り</span>' + R.rageTrack.map((v, i) => `<span class="rg ${i === s.rage ? 'on' : ''} ${i < s.rage ? 'past' : ''}">${v}</span>`).join('')
    + (E.dangerCount(s) ? `<span class="dangerbadge" title="列の危険札で、竜の攻撃回数が増える">危険+${E.dangerCount(s)}</span>` : '');
  const inBag = s.players.map(q => q.bag);
  $('#bag').innerHTML = `<span class="lbl">竜の袋</span><span class="bc black">${s.dragon}</span>` + (s.ghosts ? `<span class="bc ghost" title="霊の玉: 襲撃で引くとダンジョンにいる全員が1ダメージ（袋に戻る）">👻${s.ghosts}</span>` : '') + inBag.map((n, i) => n ? `<span class="bc" style="background:${COLORS[i]}">${n}</span>` : '').join('');
  $('#clank').innerHTML = '<span class="lbl">物音</span>' + s.players.map((q, i) => `<span class="cl" data-c="${i}" style="--c:${COLORS[i]}">${'<i></i>'.repeat(Math.min(q.clank, 12))}${q.clank > 12 ? '+' + (q.clank - 12) : ''}${q.clank ? '' : '<em>0</em>'}</span>`).join('');
  $('#countdown').innerHTML = s.countdown ? `<span class="lbl">崩落まで</span>` + R.countdown.map((v, i) => `<span class="cd ${i < s.countdown.step ? 'done' : ''}">${v == null ? '☠' : '+' + v}</span>`).join('') : '';
  // 盤面
  const reach = reachable(s, me);
  const hl = { rooms: reach.rooms, tele: ['tele', 'adjSecret', 'roompick'].includes(s.pend?.kind) && s.pend.pid === me ? new Set(s.pend.to) : null,
    entrance: s.pend?.kind === 'entrance' && s.pend.pid === me ? new Set(s.pend.opts) : null };
  board.render(s, me, hl);
  app.reach = reach;
  // 列
  $('#row').innerHTML = s.row.map((id, i) => { const h = E.holdOf(s, i); return `<div class="slot ${h ? 'held' : ''}" data-row="${i}" ${h ? `style="--c:${COLORS[h.pid]}"` : ''}>${id ? cardHTML(s, id, { cls: affordCls(s, id, ts, myTurn, i) }) : '<div class="empty">補充待ち</div>'}${h ? `<small class="holdtag">${esc(s.players[h.pid].name)} の取り置き${h.pid === me ? '（1安い）' : ''}</small>` : ''}</div>`; }).join('');
  if (s.pend?.kind === 'replaceRow' && s.pend.pid === me) $$('#row .slot').forEach(el => el.classList.add('replacing'));
  $$('#row .slot').forEach(el => el.onclick = () => { const i = +el.dataset.row; if (!s.row[i]) return; if (s.pend?.kind === 'replaceRow' && s.pend.pid === app.me) return act({ row: i }); tryBuy({ t: 'buy', row: i }, s.row[i]); });
  $('#deckn').textContent = `山札 ${s.deckN ?? s.deck.length}`;
  const keepScroll = [$('#reserve').scrollLeft, $('#market').scrollTop]; // 描き直しても常設・市場のスクロール位置を保つ
  $('#reserve').innerHTML = Object.entries(s.reserve).map(([id, n]) => `<div class="slot res" data-res="${id}">${cardHTML(s, id, { cls: affordCls(s, id, ts, myTurn) + (n > 0 ? '' : ' soldout') })}<span class="left">${E.card(s, id).type === 'monster' && !E.card(s, id).limited ? '∞' : '残' + n}</span></div>`).join('');
  $$('#reserve .slot').forEach(el => el.onclick = () => tryBuy({ t: 'buy', res: el.dataset.res }, el.dataset.res));
  // 市場
  // 使える店（市場は marketReach なら隣の部屋からも。奈落の商人はその部屋だけ）
  const shop = E.shopAt(s, me), inMarket = shop.market, mItem = m => `<button class="mitem ${E.shopOk(shop, m) && myTurn && !s.pend && p.gold >= E.itemPrice(s, m) && s.market[m.id] > 0 && !(m.onePer && p.items?.[m.id]) ? 'ok' : ''}" data-m="${m.id}" title="${esc(m.desc)}"><img src="${img('t_' + m.id)}"><span>${esc(m.name)}<em>${esc(m.desc)}</em></span><small>${m.price != null ? '金貨' + m.price + (m.service ? '' : '・') : ''}${m.service ? '' : (m.id === 'crown' && s.market.crown > 0 ? (m.vp[m.count - s.market.crown] ?? '') + '点・' : '') + '残' + s.market[m.id]}</small></button>`;
  const mkt = D.market.filter(m => !m.shop), ab = D.market.filter(m => m.shop === 'abyss');
  $('#market').innerHTML = `<div class="mh">市場 <small>${inMarket ? '金貨' + R.marketPrice + 'で購入' : R.marketReach ? '（市の部屋か、隣の部屋＝金の点線の輪と小さな「市」が付いた部屋にいるときだけ買える）' : '（市の部屋にいるときだけ買える）'}</small></div>` + mkt.map(mItem).join('')
    + (ab.length ? `<div class="mh">奈落の商人 <small>${shop.abyss ? '品ごとの金貨で購入' : '（最下層のいちばん奥の部屋にいるときだけ買える）'}</small></div>` + ab.map(mItem).join('') : '');
  // 歯車の部屋（地図「古猿の神殿」）: 近くに回せる部屋があれば
  if (s.gears && p.status === 'in' && E.rotateChoices(s, me, true).opts.length) { $('#market').insertAdjacentHTML('beforeend', `<button class="mitem gearbtn ${myTurn ? 'ok' : ''}" id="btn-rotate"><span>⚙ 部品を使って歯車の部屋を回す<em>同じ印の部品を1つ使い、いる部屋か隣の歯車の部屋を好きな向きに</em></span></button>`); $('#btn-rotate').onclick = () => { if (myTurn) act({ t: 'rotate' }); }; }
  // 竜鱗（小拡張「竜狩りの誓い」）: 技・剣・足のどれかに替える
  // 竜鱗（小拡張「竜狩りの誓い」）のボタンは、下の技・剣・足の欄に出す（#res）
  // 雇う（小拡張「傭兵団の契約」）: 列の雇える怪物
  s.row.forEach((id, i) => { const c = id && E.card(s, id); if (!c?.hire || p.status !== 'in') return; const ok = myTurn && !s.pend && p.gold >= c.hire.gold; $('#market').insertAdjacentHTML('beforeend', `<button class="mitem hirebtn ${ok ? 'ok' : ''}" data-hire="${i}" title="金貨${c.hire.gold}を払って「${esc(E.card(s, c.hire.as).name)}」を仲間に（剣は要らない・報酬なし）"><span>🤝 「${esc(c.name)}」を雇う（金貨${c.hire.gold}）<em>「${esc(E.card(s, c.hire.as).name)}」が捨て札に入る</em></span></button>`); });
  $$('[data-hire]').forEach(b => b.onclick = () => { if (myTurn && !s.pend) act({ t: 'hire', row: +b.dataset.hire }); });
  // 鉱脈（地図「ドワーフの鉱山」）: 鉱脈の部屋にいれば掘るボタン
  { const rv = E.room(s, p.room)?.vein; if (rv && s.veins && p.status === 'in') { const done = s.veins[p.room] != null; $('#market').insertAdjacentHTML('beforeend', `<button class="mitem mine ${!done && myTurn && ts.sk >= rv.cost ? 'ok' : ''}" id="btn-mine" title="技${rv.cost}を払って金貨${rv.gold}。掘った手番はもう歩けない"><span>⛏ ${done ? 'この鉱脈は掘られている' : `鉱脈を掘る（技${rv.cost} → 金貨${rv.gold}）`}<em>掘った手番はもう歩けない（瞬間移動はできる）</em></span></button>`); $('#btn-mine').onclick = () => { if (myTurn && !done) act({ t: 'mine' }); }; } }
  // 品の多い地図でも見えるように: 部品・竜鱗・雇う・鉱脈のボタンは市場の品より上へ。説明はマウスを乗せると出る
  { const mk = $('#market'); [...mk.querySelectorAll('.mitem:not([data-m])')].reverse().forEach(b => mk.prepend(b)); $('#reserve').scrollLeft = keepScroll[0]; mk.scrollTop = keepScroll[1]; $$('#market .mitem').forEach(b => { if (!b.title) b.title = b.querySelector('em')?.textContent || ''; }); }
  $$('#market .mitem[data-m]').forEach(b => b.onclick = () => { if (!myTurn) return; act({ t: 'market', item: b.dataset.m }); });
  // プレイヤー
  const order = s.order || s.players.map((_, i) => i);
  $('#players').innerHTML = order.map(i => {
    const q = s.players[i], sc = E.score(s, i), hide = i !== me && !s.over && s.players[me]?.status === 'in';
    const st = q.status === 'escaped' ? '<b class="st esc">脱出</b>' : q.status === 'out' ? `<b class="st ko">気絶${q.deep ? '（0点）' : ''}</b>` : '';
    return `<div class="pl ${i === s.turn ? 'cur' : ''} ${i === me ? 'mine' : ''}" data-p="${i}" style="--c:${COLORS[i]}">
      <img class="pav" src="${img('p' + i)}">
      <div class="pinfo"><div class="pname"><span class="ord">${order.indexOf(i) + 1}番手</span>${esc(q.name)} ${q.cpu ? '<small>CPU</small>' : ''}${q.offline ? '<small>切断</small>' : ''} ${st}</div>
      <div class="hp">${Array.from({ length: R.health }, (_, k) => `<i class="${k < q.dmg ? 'hurt' : ''}"></i>`).join('')}</div>
      <div class="pstats"><span>${IC.gd}${q.gold}</span><span class="cap" title="持てる秘宝の数">秘宝 ${q.artifacts.length}/${E.capacity(q)}</span>${hide ? '<span class="sc hid" title="ほかの人の点数は終わるまで見えない">？点</span>' : `<span class="sc">${sc.total}点</span>`}</div>
      <div class="invs">${invHTML(s, q, hide) || '<span class="none">持ち物なし</span>'}</div>
      <div class="pdeck">山${q.deckN ?? q.deck.length} 手${q.handN ?? q.hand.length} 捨${q.discard.length}</div></div></div>`;
  }).join('');
  // 自分
  // 竜鱗があれば、技・剣・足の横に「竜鱗1枚を替える」ボタン
  const scl = p.scales > 0 && p.status === 'in', sclOk = scl && myTurn && !s.pend;
  $('#res').innerHTML = (scl ? `<div class="rs-scl" title="竜鱗: 手番中いつでも1枚を技・剣・足のどれか1に替えられる（残せば終わりに1枚1点）"><img src="${img('t_scale')}" alt="">竜鱗 <b>${p.scales}</b>枚</div>` : '') + [['sk', ts.sk], ['sw', ts.sw], ['bt', ts.bt]].map(([k, v]) => `<div class="rs ${k}">${IC[k]}<b>${v}</b>${scl ? `<button class="sclbtn" data-scale="${k}" ${sclOk ? '' : 'disabled'} title="竜鱗1枚を${{ sk: '技', sw: '剣', bt: '足' }[k]}+1に替える"><img src="${img('t_scale')}" alt="竜鱗">+1</button>` : ''}</div>`).join('') + (ts.neg ? `<div class="rs neg">${IC.cl}<b>−${ts.neg}</b></div>` : '');
  $$('#res [data-scale]').forEach(b => b.onclick = () => act({ t: 'spendScale', as: b.dataset.scale }));
  $('#hand').innerHTML = (p.hand || []).map((id, i) => `<div class="slot h" data-h="${i}">${cardHTML(s, id, { cls: myTurn && !s.pend ? 'playable' : '' })}</div>`).join('') || `<div class="emptyhand">${p.status !== 'in' ? (p.status === 'escaped' ? '脱出済み' : '気絶中') : myTurn ? '手札なし' : ''}</div>`;
  $$('#hand .slot').forEach(el => el.onclick = () => { if (!myTurn || s.pend) return; act({ t: 'play', i: +el.dataset.h }); });
  // 隠し金庫に入れられる札
  if (myTurn && !s.pend) $$('#hand .slot[data-h]').forEach(el => { const id = p.hand[+el.dataset.h]; if (!E.card(s, id)?.stash) return; el.insertAdjacentHTML('beforeend', `<button class="btn small stashbtn" title="出す代わりに隠し金庫へ伏せる（終わりに${E.card(s, id).stash}点）">🗝 金庫へ</button>`); el.querySelector('.stashbtn').onclick = e => { e.stopPropagation(); act({ t: 'stash', i: +el.dataset.h }); }; });
  // 山札から出せる札（シャッフルで底に行く札）
  if (myTurn && !s.pend && p.status === 'in') {
    const bot = [...new Set((p.deck || []).filter(id => E.card(s, id)?.bottom))];
    if (bot.length) {
      $('#hand').insertAdjacentHTML('beforeend', bot.map(id => `<div class="slot h fromdeck" data-deck="${id}" title="山札から出す">${cardHTML(s, id, { cls: 'playable' })}<small class="fdl">山札から出す</small></div>`).join(''));
      $$('#hand .fromdeck').forEach(el => el.onclick = () => act({ t: 'playDeck', id: el.dataset.deck }));
    }
  }
  const curp = s.players[s.turn];
  $('#played').innerHTML = (curp.play || []).slice().reverse().map(id => cardLine(s, id)).join('');
  $('#playedlbl').textContent = s.turn === me ? '場に出したカード' : `${curp.name} が出したカード`;
  // 取っておいた秘密: 同じものはまとめて、効果を書いたボタンに
  const sg = new Map(); for (const id of p.secrets || []) sg.set(id, (sg.get(id) || 0) + 1);
  $('#secrets').innerHTML = [...sg].map(([id, n]) => { const d = E.secretDef(s, id) || { name: id }; return `<button class="btn small sec" data-s="${id}" ${myTurn && !s.pend ? '' : 'disabled'} title="クリックで使う"><img src="${img('t_' + id)}"><span><b>${esc(d.name)}${n > 1 ? ' ×' + n : ''}</b><br>使う: ${opsText(d.use)}</span></button>`; }).join('');
  $$('#secrets .sec').forEach(b => b.onclick = () => myTurn && act({ t: 'secret', id: b.dataset.s }));
  $('#btn-all').disabled = !myTurn || !p.hand.length || !!s.pend;
  $('#btn-end').disabled = !myTurn || !!s.pend;
  $('#btn-undo').disabled = !(s.undoBy === me && !s.over);
  $('#overbtns').hidden = !s.over;
  $('#btn-again2').textContent = app.mode === 'guest' ? '次のゲームを待つ' : '次のゲームへ';
  $('#btn-again2').disabled = app.mode === 'guest';
  $('#btn-end').classList.toggle('primary', myTurn && !p.hand.length && !s.pend);
  $('#hint').innerHTML = hint(s, me, myTurn);
  renderPend(s);
  $('#log').innerHTML = s.log.slice(-40).reverse().map(t => `<div>${esc(E.logText(t, me))}</div>`).join('');
  $('#sidelog').innerHTML = s.log.slice(-30).reverse().map(t => `<div>${esc(E.logText(t, me))}</div>`).join('');
  fitLayout(s);
}
// 盤面は高さいっぱい（地図の縦横比のまま）、残りの幅にカードを最大の大きさで並べる
function fitLayout(s = app.view) {
  if (!s || !$('#scr-game').classList.contains('active')) return;
  const M = E.defs(s).map, gm = $('.gm'), side = $('.side');
  // 縦に並べる境目（style.css の @media と同じ）。これより広ければ、盤面の右に列6枚と各プレイヤーの欄が入る
  const narrow = innerWidth <= 1230;
  const H = gm.clientHeight - 12;
  // 盤面: 左の縦いっぱい（地図の縦横比のまま）。ただし画面幅の6割まで
  // 右の欄には、列6枚（1枚80px以上）と各プレイヤーの欄（250px）が必ず入る幅を残す（1366px以下の画面で、列が各プレイヤーの欄の下に隠れ、手札がつぶれていた）
  const SIDE_MIN = 6 * 80 + 5 * 6 + 8 + 250 + 10 + 4;
  const bw = narrow ? Math.min(gm.clientWidth - 12, 0.75 * innerHeight * M.w / M.h) : Math.round(Math.min(H * M.w / M.h, gm.clientWidth * 0.6, gm.clientWidth - 12 - 10 - SIDE_MIN));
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
function affordCls(s, id, ts, myTurn, row) {
  if (!myTurn) return '';
  return E.canBuy(s, app.me, id, row).ok ? 'afford' : '';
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
function onRoomClick(rid, via) {
  const s = app.view; if (!s) return;
  if (rid === 0 && via != null && via !== s.players[app.me]?.room) { toast('この「地上へ」は別の入口の上にあります（地上へは、いまいる入口の上から出る）'); return; }
  if (['tele', 'adjSecret', 'roompick'].includes(s.pend?.kind) && s.pend.pid === app.me) { if (s.pend.to.includes(rid)) act({ room: rid }); return; }
  if (s.pend?.kind === 'entrance' && s.pend.pid === app.me) { const i = s.pend.opts.indexOf(rid); if (i >= 0) act({ i }); return; } // 入口選び: 光っている入口をクリック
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
// 同じカードは1枚にまとめて ×n を出す（選ぶのはそのうち最初の1枚）
function pickGroup(s, ids, zone, label) {
  const first = new Map();
  ids.forEach((id, i) => { const g = first.get(id); g ? g.n++ : first.set(id, { i, n: 1 }); });
  return [...first].map(([id, g]) => `<div class="pickc" data-z="${zone}" data-i="${g.i}">${cardHTML(s, id)}${g.n > 1 ? `<b class="pickn">×${g.n}</b>` : ''}${label ? `<small>${label}</small>` : ''}</div>`).join('');
}
function renderPend(s) {
  const el = $('#pend'), pd = s.pend;
  if (!pd) { el.hidden = true; return; }
  el.hidden = false;
  if (pd.pid !== app.me) { el.innerHTML = `<div class="pwait">${esc(s.players[pd.pid].name)} が選んでいます…</div>`; return; }
  const src = pd.src ? `<div class="psrc">「${esc(E.card(s, pd.src)?.name || '')}」</div>` : '';
  if (pd.kind === 'bonus') {
    el.innerHTML = `<div class="pq">開始ボーナス（${(s.order || []).indexOf(app.me) + 1}番手）<small>後の手番の埋め合わせに、秘密を1つ選んで持って始める</small></div><div class="bonusopts">${pd.opts.map((id, i) => { const d = E.secretDef(s, id); return `<button class="btn bonus" data-i="${i}"><img src="${img(d.img || 't_' + id)}"><b>${esc(d.name)}</b><span>${secretDesc(d)}</span></button>`; }).join('')}</div>`;
    $$('[data-i]', el).forEach(b => b.onclick = () => act({ i: +b.dataset.i }));
  } else if (pd.kind === 'entrance') {
    // どの入口から潜るか（スタートプレイヤーから順に）。同じ入口を選んでもよい
    const who = e => s.players.filter(q => !q.atGate && q.room === e).map(q => esc(q.name)).join('・');
    el.innerHTML = `<div class="pq">どの入口から潜りますか？（${(s.order || []).indexOf(app.me) + 1}番手）<small>盤面の光っている入口をクリックしても選べます。同じ入口を選んでもよい${E.defs(s).map.exitAt ? `。地上へ出られるのは出口の「${esc(E.room(s, E.defs(s).map.exitAt)?.name || '')}」だけで、ほかの入口は入るだけです` : '。帰りはどの入口からでも地上へ出られます'}</small></div><div class="pbtns">${pd.opts.map((e, i) => `<button class="btn big" data-i="${i}">${esc(E.room(s, e)?.name || '入口')}${E.defs(s).map.exitAt === e ? '（出口）' : ''}${who(e) ? `<small>（${who(e)}）</small>` : ''}</button>`).join('')}</div>`;
    $$('[data-i]', el).forEach(b => b.onclick = () => act({ i: +b.dataset.i }));
  } else if (pd.kind === 'choose') {
    el.innerHTML = `${src}<div class="pq">${esc(pd.title || 'どれか1つを選ぶ')}</div><div class="pbtns">${pd.opts.map((o, i) => `<button class="btn big" data-i="${i}">${pd.labels?.[i] ? esc(pd.labels[i]) : opsText(o, nameOf(s))}</button>`).join('')}</div>`;
    $$('[data-i]', el).forEach(b => b.onclick = () => act({ i: +b.dataset.i }));
  } else if (pd.kind === 'tele') {
    el.innerHTML = `${src}<div class="pq">瞬間移動: 盤面の紫に光る部屋をクリック</div><div class="pbtns"><button class="btn" id="pskip">使わない</button></div>`;
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'upkeep') {
    const p = s.players[app.me], sel = new Set(); const up = i => E.card(s, pd.cards[i]).upkeep;
    { let g = p.gold; pd.cards.forEach((id, i) => { if (up(i) <= g) { g -= up(i); sel.add(i); } }); }
    const cost = () => [...sel].reduce((t, i) => t + up(i), 0);
    el.innerHTML = `<div class="pq">給金が足りない（金貨${p.gold}）。給金を払って残す札を選ぶ<small>選ばなかった札は手放す（除外）</small></div>
      <div class="tr">${pd.cards.map((id, i) => `<div class="pickc ${sel.has(i) ? 'sel' : ''}" data-i="${i}">${cardHTML(s, id)}<small>給金${up(i)}</small></div>`).join('')}</div>
      <div class="pbtns"><button class="btn big" id="pok"></button></div>`;
    const upd = () => { const c = cost(); $('#pok').textContent = `払う（金貨${c}・${sel.size}枚残す）`; $('#pok').disabled = c > p.gold; };
    $$('.pickc', el).forEach(b => b.onclick = () => { const i = +b.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i); b.classList.toggle('sel', sel.has(i)); upd(); });
    upd(); $('#pok').onclick = () => act({ keep: [...sel] });
  } else if (pd.kind === 'give') {
    const p = s.players[app.me];
    el.innerHTML = `${src}<div class="pq">近くの人（${pd.js.map(j => esc(s.players[j].name)).join('・')}）の山札に混ぜる札を1枚選ぶ</div>
      <div class="tr">${pickGroup(s, p.discard, 'discard', '捨て札')}</div>
      <div class="pbtns"><button class="btn" id="pskip">混ぜない</button></div>`;
    $$('.pickc', el).forEach(b => b.onclick = () => act({ i: +b.dataset.i }));
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'aside') {
    const p = s.players[app.me];
    el.innerHTML = `${src}<div class="pq">ゲームの終わりまで除外する札を1枚選ぶ（点数には数える）</div>
      <div class="tr">${pickGroup(s, p.hand, 'hand', '手札')}${pickGroup(s, p.discard, 'discard', '捨て札')}</div>
      <div class="pbtns"><button class="btn" id="pskip">除外しない</button></div>`;
    $$('.pickc', el).forEach(b => b.onclick = () => act({ zone: b.dataset.z, i: +b.dataset.i }));
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'trash') {
    const p = s.players[app.me];
    el.innerHTML = `${src}<div class="pq">${pd.price ? `札の処分（金貨${pd.price}）: 山札・手札・捨て札から除外する札を1枚選ぶ` : '除外するカードを1枚選ぶ（デッキから永久に取り除く）'}</div>
      <div class="tr">${pickGroup(s, p.hand, 'hand', '手札')}${pickGroup(s, p.discard, 'discard', '捨て札')}${pd.deck ? pickGroup(s, p.deck, 'deck', '山札') : ''}</div>
      <div class="pbtns"><button class="btn" id="pskip">${pd.price ? 'やめる（払わない）' : '除外しない'}</button></div>`;
    $$('.pickc', el).forEach(b => b.onclick = () => act(b.dataset.z === 'deck' ? { zone: 'deck', id: p.deck[+b.dataset.i] } : { zone: b.dataset.z, i: +b.dataset.i }));
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'cycle') {
    const p = s.players[app.me], sel = new Set();
    el.innerHTML = `${src}<div class="pq">捨てる手札を選ぶ（何枚でも。捨てた数だけ引く）</div>
      <div class="tr">${p.hand.map((id, i) => `<div class="pickc" data-i="${i}">${cardHTML(s, id)}</div>`).join('')}</div>
      <div class="pbtns"><button class="btn big" id="pok">捨てて引く（0枚）</button></div>`;
    $$('.pickc', el).forEach(b => b.onclick = () => { const i = +b.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i); b.classList.toggle('sel', sel.has(i)); $('#pok').textContent = `捨てて引く（${sel.size}枚）`; });
    $('#pok').onclick = () => act({ is: [...sel] });
  } else if (pd.kind === 'takeRow') {
    el.innerHTML = `${src}<div class="pq">列の札を1枚タダで手に入れる${pd.free ? '（深層などの条件も無視）' : ''}</div>
      <div class="tr">${pd.rows.map(i => `<div class="pickc" data-i="${i}">${cardHTML(s, s.row[i])}</div>`).join('')}</div>
      <div class="pbtns"><button class="btn" id="pskip">取らない</button></div>`;
    $$('.pickc', el).forEach(b => b.onclick = () => act({ row: +b.dataset.i }));
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'discardDraw') {
    const p = s.players[app.me];
    el.innerHTML = `${src}<div class="pq">捨てる手札を1枚選ぶ（捨てたら${pd.n}枚引く）</div>
      <div class="tr">${pickGroup(s, p.hand, 'hand', '')}</div>
      <div class="pbtns"><button class="btn" id="pskip">捨てない</button></div>`;
    $$('.pickc', el).forEach(b => b.onclick = () => act({ i: +b.dataset.i }));
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'replaceRow') {
    el.innerHTML = `${src}<div class="pq">入れ替える列の札をクリック</div><div class="pbtns"><button class="btn" id="pskip">入れ替えない</button></div>`;
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'adjSecret') {
    el.innerHTML = `${src}<div class="pq">秘密を取る部屋: 盤面の紫に光る部屋をクリック</div><div class="pbtns"><button class="btn" id="pskip">取らない</button></div>`;
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'scry') {
    const sel = new Set();
    el.innerHTML = `${src}<div class="pq">自分の山札の上${pd.cards.length}枚（左が一番上）。捨て札にする札を選ぶ（何枚でも）</div>
      <div class="tr">${pd.cards.map((id, i) => `<div class="pickc" data-i="${i}">${cardHTML(s, id)}<small>${i + 1}枚目</small></div>`).join('')}</div>
      <div class="pbtns"><button class="btn big" id="pok">決める（捨て札へ0枚）</button></div>`;
    $$('.pickc', el).forEach(b => b.onclick = () => { const i = +b.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i); b.classList.toggle('sel', sel.has(i)); $('#pok').textContent = `決める（捨て札へ${sel.size}枚）`; });
    $('#pok').onclick = () => act({ is: [...sel] });
  } else if (pd.kind === 'deckGain') {
    el.innerHTML = `${src}<div class="pq">ダンジョンの山札の上${pd.cards.length}枚（左が一番上）。${pd.ok.length ? `コスト${pd.max}以下の札を1枚手に入れる` : '手に入れられる札がない'}</div>
      <div class="tr">${pd.cards.map((id, i) => `<div class="pickc ${pd.ok.includes(i) ? '' : 'dim'}" data-i="${i}">${cardHTML(s, id)}<small>${i + 1}枚目</small></div>`).join('')}</div>
      <div class="pbtns"><button class="btn" id="pskip">${pd.ok.length ? '取らない' : 'OK'}</button></div>`;
    $$('.pickc', el).forEach(b => { if (pd.ok.includes(+b.dataset.i)) b.onclick = () => act({ i: +b.dataset.i }); });
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'foresee') {
    const sel = new Set();
    el.innerHTML = `${src}<div class="pq">ダンジョンの山札の上${pd.cards.length}枚（左が一番上）。底へ送る札を選ぶ（何枚でも）</div>
      <div class="tr">${pd.cards.map((id, i) => `<div class="pickc" data-i="${i}">${cardHTML(s, id)}<small>${i + 1}枚目</small></div>`).join('')}</div>
      <div class="pbtns"><button class="btn big" id="pok">決める（底へ0枚）</button></div>`;
    $$('.pickc', el).forEach(b => b.onclick = () => { const i = +b.dataset.i; sel.has(i) ? sel.delete(i) : sel.add(i); b.classList.toggle('sel', sel.has(i)); $('#pok').textContent = `決める（底へ${sel.size}枚）`; });
    $('#pok').onclick = () => act({ is: [...sel] });
  } else if (pd.kind === 'roompick') {
    el.innerHTML = `${src}<div class="pq">${esc(pd.title)}: 盤面の紫に光る部屋をクリック</div><div class="pbtns"><button class="btn" id="pskip">やめる</button></div>`;
    $('#pskip').onclick = () => act({ skip: true });
  } else if (pd.kind === 'artifact') {
    el.innerHTML = `<div class="pq"><img class="bigart" src="${img('art_' + pd.v)}">秘宝（${pd.v}点）を持ち帰る？<small>取ると竜の怒りが1段上がる。持てるのは${E.capacity(s.players[app.me])}個まで</small></div><div class="pbtns"><button class="btn big primary" id="ptake">手に入れる</button><button class="btn" id="pskip">置いていく</button></div>`;
    $('#ptake').onclick = () => act({ take: true });
    $('#pskip').onclick = () => act({ take: false });
  }
}

function showDeck(who) {
  const s = app.view; if (!s) return;
  const pid = s.over && who != null ? who : app.me, p = s.players[pid];
  const zone = (title, list, unit = '枚') => {
    const cnt = {}; for (const id of list) cnt[id] = (cnt[id] || 0) + 1;
    const items = Object.entries(cnt).map(([id, n]) => `<div class="slot">${cardHTML(s, id)}<span class="left">×${n}</span></div>`).join('');
    return `<h3>${title}（${list.length}${unit}）</h3><div class="deckgrid">${items || '<small>なし</small>'}</div>`;
  };
  if (s.over) { // 終了後: だれのデッキでも見られる（全部の札をまとめて表示）
    const all = [...p.deck, ...p.hand, ...p.discard, ...(p.play || []), ...(p.aside || [])].sort();
    const tabs = s.players.map((q, i) => `<button class="btn small dtab ${i === pid ? 'primary' : ''}" data-dp="${i}" style="border-color:${COLORS[i]}">${esc(q.name)}${i === app.me ? '（あなた）' : ''}</button>`).join('');
    const stash = (p.stashed || []).filter(x => x !== '?');
    modal(`<h2>${esc(p.name)} のデッキ</h2><div class="dtabs">${tabs}</div>${zone('デッキ', all)}${stash.length ? zone('隠し金庫', stash) : ''}${zone('倒した怪物', Object.entries(p.kills || {}).flatMap(([id, n]) => Array(n).fill(id)), '体')}${zone('除外', p.trashed)}<div class="pbtns">${s.result ? '<button class="btn" id="btn-backres">結果へ戻る</button>' : ''}<button class="btn" data-close>閉じる</button></div>`, { cls: 'wide' });
    $$('#modal [data-dp]').forEach(b => b.onclick = () => showDeck(+b.dataset.dp));
    const br = $('#btn-backres'); if (br) br.onclick = () => showResult(s);
    return;
  }
  modal(`<h2>自分のカード</h2><p class="small">山札は順番を伏せて種類だけ表示</p>${zone('山札', p.deck.slice().sort())}${zone('捨て札', p.discard)}${zone('除外', p.trashed)}<div class="pbtns"><button class="btn" data-close>閉じる</button></div>`, { cls: 'wide' });
}

// ---------------- 結果 ----------------
function showResult(s) {
  const L = ['秘宝', 'カード', '金貨', '秘密', '冠', '脱出', 'その他'];
  const rows = s.result.rank.map((i, k) => {
    const sc = s.result.scores.find(x => x.i === i), p = s.players[i];
    return `<tr style="--c:${COLORS[i]}"><td class="rk">${k + 1}</td><td><img src="${img('p' + i)}" class="rav">${esc(p.name)}<br><small>${p.status === 'escaped' ? '脱出' : p.deep ? '深層で気絶（0点）' : '救出'}</small></td>
      ${[sc.artifacts, sc.cards, sc.gold, sc.tokens, sc.crowns, sc.escape, sc.total - (sc.zero ? 0 : sc.artifacts + sc.cards + sc.gold + sc.tokens + sc.crowns + sc.escape)].map(v => `<td>${v}</td>`).join('')}<td class="tot">${sc.total}</td><td><button class="btn small" data-rdeck="${i}">デッキ</button></td></tr>`;
  }).join('');
  modal(`<h2>結果発表</h2><table class="restab"><tr><th></th><th></th>${L.map(l => `<th>${l}</th>`).join('')}<th>合計</th><th></th></tr>${rows}</table>
    <div class="pbtns"><button class="btn primary" id="btn-again">${app.mode === 'guest' ? 'タイトルへ' : 'もう一度（同じメンバー）'}</button><button class="btn" data-close>盤面を見る</button></div>`, { cls: 'wide' });
  $('#btn-again').onclick = () => { $('#modal').hidden = true; if (app.mode === 'guest') toTitle(); else nextGame(); };
  $$('#modal [data-rdeck]').forEach(b => b.onclick = () => showDeck(+b.dataset.rdeck));
}
// 同じメンバーで次のゲームへ（ホスト／ソロ）。ゲストもロビーへ連れていく
function nextGame() {
  $('#modal').hidden = true; app.s = null; app.view = null; app.queue = []; app.undo = [];
  renderLobby(); show('scr-lobby'); lobbyChanged();
  if (app.mode === 'host') app.host.broadcast({ t: 'tolobby' });
}
function toTitle() {
  if (app.mode === 'host' && app.s && !app.s.over && !confirm('ゲームの途中です。タイトルへ戻りますか？（部屋は閉じます）')) return;
  location.href = location.pathname;
}

// ---------------- あそびかた ----------------
// 秘密トークンと市場の品の一覧（今の試合の定義、なければ基本セット）
function itemsRules() {
  const D = app.view ? E.defs(app.view) : E.defs({ packs: ['catacomb'], mapId: 'ryukutsu' });
  const row = (im, name, desc) => `<div><img src="${img(im)}"><span><b>${esc(name)}</b> ${desc}</span></div>`;
  return `<p class="small">部屋の<span style="color:#b48aff">紫の「？」</span>は小さな秘密、<span style="color:#f0b030">金の「？」</span>は大きな秘密（深層のみ）。1部屋に1個だけで、先に入った人が拾える（早い者勝ち）。何が出るかは拾うまでわからない。ほかの人が拾った秘密の中身と、ほかの人の点数はゲームが終わるまで見えない。</p>
  <div class="legend items">${D.secrets.small.filter(d => !d.bonusOnly).map(d => row('t_' + d.id, d.name + '（小）', secretDesc(d))).join('')}${D.secrets.big.map(d => row('t_' + d.id, d.name + '（大）', secretDesc(d))).join('')}${(D.secrets.abyss || []).map(d => row('t_' + d.id, d.name + '（奈落）', secretDesc(d))).join('')}</div>
  <p class="small">市場の部屋にいるとき、金貨${D.rules.marketPrice}枚で買える。</p>
  <div class="legend items">${D.market.map(m => row('t_' + m.id, m.name, (m.price != null ? `（${m.shop === 'abyss' ? '奈落の商人・' : ''}金貨${m.price}）` : '') + esc(m.desc))).join('')}</div>
  <p class="small">持ち物はプレイヤー欄に絵つきで出る（マウスを乗せると説明）。取っておいた秘密は画面右下のボタンで使う。</p>
  ${(D.secrets.prisoner || []).length ? `<p class="small">地図「地下墓地」の⛓牢から助け出せる囚人（2人ずつ）:</p><div class="legend items">${D.secrets.prisoner.map(d => row('t_' + d.id, d.name, secretDesc(d))).join('')}</div>` : ''}`;
}
function activePacks() {
  if (app.view?.packs) return app.view.packs.filter(x => x !== 'base' && !isOpt(x));
  if (app.lobby && document.querySelector('#scr-lobby.active')) return [...(app.lobby.packs || []), mapPack(app.lobby.mapId)].filter(x => x && !isOpt(x));
  return [];
}
function showRules() {
  modal(`<h2>あそびかた</h2><div class="rules">
  <p>竜が眠る洞窟に忍びこみ、<b>秘宝を持って地上へ戻る</b>ダンジョンローグ。物音を立てると竜が目を覚まして襲ってくる。命あるうちに地上へ脱出せよ。</p>
  <h3>手番の順と開始ボーナス</h3><ul>
  <li>手番の順はゲーム開始時にくじで決まり、ゲーム中は変わらない（プレイヤー欄の「○番手」）。</li>
  <li>3番手・4番手は不利なので、開始時に秘密を1つ選んで持って始める。4番手が先に選び、残りから3番手が選ぶ。
  選べるのは「風の羽根（${IC.bt}+1）」「忍びの心得（${IC.sk}+1）」「砥石（${IC.sw}+1）」「金貨袋（すぐ${IC.gd}+2）」。金貨袋以外は取っておいて好きな手番に使う。</li></ul>
  <h3>手番</h3><ul>
  <li>「↶ 一手戻す」（Ctrl+Z）で、カードを出す・秘密を使う操作を手番の中で取り消せる。歩く・買う・戦う・カードを引く・竜の襲撃など乱数が入ったあとは戻せない。</li>
  <li>手札5枚を<b>すべて</b>出す。カードから ${IC.sk} 技・${IC.sw} 剣・${IC.bt} 足・${IC.cl} 物音・${IC.gd} 金貨 が得られる。</li>
  <li>${IC.sk} 技で列や常設のカードを買う（捨て札に入り、次からデッキで使える）。仕掛けは買うとすぐ効果。</li>
  <li>${IC.sw} 剣で怪物を倒すと報酬。通路の「牙」は1つにつき剣1で払う（足りないと1ダメージ）。</li>
  <li>${IC.bt} 足1で通路を1本進む。<b>水晶洞</b>に入るとその手番はもう歩けない。</li>
  <li>手番の終わりに列が補充される。新しい札に <b><img class="dmarki" src="assets/img/dmark.webp" alt="">竜の紋章</b> があると<b>竜の襲撃</b>。</li></ul>
  <h3>通路の印</h3>
  <div class="legend">
    <div><svg viewBox="-24 -24 48 48"><g class="ti foot">${TUN_SVG.foot}</g></svg><span><b>足+</b> この通路は足が1つ余分に要る（数字があればその数）</span></div>
    <div><svg viewBox="-24 -24 48 48"><g class="ti mon">${TUN_SVG.mon}</g></svg><span><b>牙（怪物）</b> 1つにつき${IC.sw}剣1で払う。足りない分は1ダメージ</span></div>
    <div><svg viewBox="-24 -24 48 48"><g class="ti lock">${TUN_SVG.lock}</g></svg><span><b>錠</b> 合鍵（市場で買える）か、解錠針（地図「地下墓地」）がないと通れない。盗っ人の鍵束を出した手番も通れる（錠が金色になる）</span></div>
    <div><svg viewBox="-24 -24 48 48"><g class="ti blade">${TUN_SVG.blade}</g></svg><span><b>剣の門</b>（地図「牙の坑道」） この手番の${IC.sw}剣が3ないと通れない。剣は減らない</span></div>
    <div><svg viewBox="-24 -24 48 48"><g class="ti water">${TUN_SVG.water}</g></svg><span><b>水路</b>（地図「潮騒の洞窟」） 足が1つ余分に要る。潜水具か「泳ぐ」効果があれば要らない</span></div>
    <div><svg viewBox="-24 -24 48 48"><g class="ti noise">${TUN_SVG.noise}</g></svg><span><b>物音の通路</b>（地図「潮騒の洞窟」） 歩いて通ると物音+1（数字があればその数）</span></div>
    <div><svg viewBox="-24 -24 48 48"><g class="ti curse">${TUN_SVG.curse}</g></svg><span><b>呪いの通路</b>（地図「呪われた王墓」） 歩いて通ると呪い1（1つにつき−2点）</span></div>
    <div><svg viewBox="-24 -24 48 48"><g class="ti web">${TUN_SVG.web}</g></svg><span><b>蜘蛛の巣</b>（地図「蜘蛛の巣」） 剣1（なければ足+1）で払う。払った人は隠れた点。以後はふつうに通れる</span></div>
    <div><svg viewBox="-24 -24 48 48"><g class="ti lift">${TUN_SVG.lift}</g></svg><span><b>昇降機</b>（地図「ドワーフの鉱山」） 通るとき金貨1</span></div>
    <div><svg viewBox="-24 -24 48 48"><g class="tpart"><circle r="19" class="p-gear"/><text y="7">⚙</text></g></svg><span><b>からくり部品</b>（地図「古猿の密林」） 歩いて通るとその部品をもらう</span></div>
    <div><svg viewBox="-24 -24 48 48"><g class="ti oneway"><path d="M-18,-17 L16,0 L-18,17 L-9,0 Z"/></g></svg><span><b>一方通行</b> 矢印の向きにしか進めない</span></div>
  </div>
  <h3>深層</h3><ul>
  <li>盤面の赤い点線より下が<b>深層</b>。深いところほど秘宝の点が高い（ランダム地図では秘宝はすべて深層）。</li>
  <li>深層にいるときに気絶すると<b>0点</b>（秘宝もカードの点もなし）。浅い層なら救出され生存できるが脱出ボーナスはなくなる。</li>
  <li>ランダム地図では、深層の最上段に市場がひとつある。<b>40点の秘宝</b>は最下段にあり、入るには必ず水晶洞を通る（錠の近道か、帰りの一方通行があることも）。</li></ul>
  <h3>持ち物（秘密トークンと市場）</h3>
  ${itemsRules()}
  <h3>物音と竜</h3><ul>
  <li>物音を立てると自分の色の玉が物音エリアに置かれる。襲撃のとき物音エリアの玉は全部袋に入り、竜の怒りの数だけ袋から引く。</li>
  <li>自分の色が出るたび1ダメージ。体力が尽きると気絶。黒玉は空振り（地図「地下墓地」の霊の玉はダンジョンにいる全員に1ダメージ）。</li>
  <li>秘宝を取ったり竜の卵を見つけると竜の怒りが上がる。</li></ul>
  <h3>秘宝と脱出</h3><ul>
  <li>秘宝は1つまで（市場の大きな袋で+1）。秘宝を持って入口から地上へ出ると脱出（+20点）。</li>
  <li>だれかが脱出／気絶すると<b>カウントダウン</b>開始。その人の手番ごとに竜が荒れ狂い、最後は全員気絶。</li>
  <li>気絶したとき<b>深層</b>にいると0点。浅い層なら救出され生存できるが脱出ボーナスはなくなる。</li></ul>
  <h3>得点</h3><p>秘宝＋カードの点＋金貨＋秘密トークン＋冠＋脱出ボーナス。</p>
  <p class="rsecnote rsec" data-pk="catacomb blade tide tomb goldsilk ape abyss">地図つきの拡張は、その地図を選ぶと必ず入る。</p>
  <div class="rsec" data-pk="catacomb"><h3>地図「地下墓地」（拡張「亡者の地下墓地」・山札は拡張の100枚）</h3><ul>
  <li><b>霧</b>: まだ見えていない部屋は描かれない。部屋に入ると、通路でつながる部屋が見える。</li>
  <li><b>👻 呪われた部屋</b>: 初めて見えたとき竜の袋に<b>霊の玉</b>が1つ入る（最大4つ）。襲撃で霊の玉を引くと、ダンジョンにいる<b>全員</b>が1ダメージ。祓った人は1つにつき金貨2。</li>
  <li><b>🏮 灯籠の祠</b>: 入ると印を置き、自分が印を置いた祠の数だけ金貨をもらう（1つ目1枚、2つ目2枚…）。</li>
  <li><b>関所</b>: 入口のすぐ下の通路は下りの一方通行が多い。上りは<b>錠の近道</b>（合鍵か解錠針）か<b>険しい登り道</b>（足+2）。</li>
  <li><b>🗝 解錠針</b>: 各自1本。<b>錠前の部屋</b>（💎宝箱・📖書庫・⛓牢）や錠の通路を1本で開ける。開いた錠はだれでも通れる。</li>
  <li><b>💧 癒しの泉</b>は入るたびに回復1、<b>🐸 蛙の祭壇</b>は「黄金の蛙」（5点）。<b>🌀 転移門</b>（紫の点線）は足1で行き来できる。</li></ul></div>
  <div class="rsec" data-pk="blade"><h3>地図「牙の坑道」（拡張「剣と牙の坑道」・山札は拡張の100枚）</h3><ul>
  <li><b>⚔ 剣の祭壇</b>: 入ったとき剣2を払って、「剣聖の勲章」（5点）／金貨3と回復1／物音−3と足+1 から1つ（1人1部屋1回）。</li>
  <li><b>剣の門</b>（✕の通路）: この手番の剣が3ないと通れない（剣は減らない）。</li>
  <li>どの地図でも、常設に<b>深層の岩喰い鬼</b>が加わり、最初のデッキの忍び足1枚が<b>短刀</b>になる。</li></ul></div>
  <div class="rsec" data-pk="tide"><h3>地図「潮騒の洞窟」（拡張「潮騒の洞窟」）</h3><ul>
  <li><b>🌊 水没した部屋</b>（青い部屋）: ここで手番を始めたら、その手番のうちに出ないと1ダメージ。</li>
  <li><b>水路</b>（波の印）は足が1つ余分に要る。<b>物音の通路</b>（音の印）は歩いて通ると物音+1。<b>金貨の部屋</b>（金の数字）は初めて入るとその数の金貨。</li>
  <li>市場の<b>潜水具</b>（1人1つ）があれば、水路は足1で、水没した部屋でもダメージなし。「泳ぐ」札はその手番だけ同じ。</li></ul></div>
  <div class="rsec" data-pk="tomb"><h3>地図「呪われた王墓」（拡張「呪われた王墓」）</h3><ul>
  <li><b>💀 呪い</b>: 終わりに1つ<b>−2点</b>。<b>呪いの通路</b>（髑髏の印）は歩いて通ると呪い1。</li>
  <li><b>墓守の王</b>は3つの区画（上層・深層の西／東）のどれかにいる。<b>近衛兵</b>（常設）は王と同じ区画でだけ戦え、倒すと王が動く。</li>
  <li><b>墓守の王が動く</b>と、くじで区画を移る。移った先の区画にいる全員が呪い1。</li>
  <li><b>👑 黄金の王の仮面</b>: 深層のひと部屋。最初に入った人が10点。</li></ul></div>
  <div class="rsec" data-pk="goldsilk"><h3>地図「ドワーフの鉱山」「蜘蛛の巣」（拡張「黄金と絹の探検」）</h3><ul>
  <li><b>⛏ 鉱脈</b>（鉱山）: その部屋で技を払って金貨をもらう（市場の欄）。<b>掘った手番はもう歩けない</b>。終わりに掘った数の多い順に<b>15／8／4点</b>。<b>昇降機</b>は通るとき金貨1。</li>
  <li><b>蜘蛛の巣</b>（巣の通路）: 最初に通る人が剣1（なければ足+1）で払い、<b>巣の点</b>（1〜4・自分にだけ見える）をもらう。</li>
  <li><b>🕸 絹の繭</b>: 剣1で切り開くまで中身が取れない。<b>女王蜘蛛の蓄え</b>（常設）は技8で使う。</li></ul></div>
  <div class="rsec" data-pk="ape"><h3>地図「古猿の密林」「古猿の神殿」（拡張「古猿の神殿」）</h3><ul>
  <li><b>からくり部品</b>: 歯車⚙・ばね🌀・油壺🏺の3種類。</li>
  <li><b>密林</b>: 部品は通路にあり、歩いて通ると拾う。終わりに<b>種類ごとに 数×数 点</b>。<b>石の番兵</b>（常設）を倒すと部品を1つ選べる。</li>
  <li><b>神殿</b>: 最初に部品を3つ配る（点にならない）。<b>歯車の部屋</b>は向きで通れる通路が変わる。同じ印の部品を1つ使うと、いる部屋か隣の歯車の部屋を回せる。竜の襲撃のたびに、くじで回る。</li></ul></div>
  <div class="rsec" data-pk="abyss"><h3>地図「奈落の大竜窟」（拡張「奈落の最下層」・山札は奈落専用の100枚）</h3><ul>
  <li><b>入口は2〜3つ</b>。最初の手札を見てから、手番の順にどこから潜るか選ぶ。地上へ出られるのは「☀ 地上へ」の<b>出口だけ</b>で、その下は関所（錠の近道か険しい登り道でしか上れない）。</li>
  <li><b>最下層</b>（紫の帯）は霧の中。50〜75点の秘宝が4つあり、奥ほど高い。秘宝どうしの近道は錠・剣の門・一方通行でふさがれている。最下層で倒れると0点。</li>
  <li><b>市場</b>は深層に1つだけ。隣の部屋（<b>金の点線の輪と「市」</b>の付いた部屋）からも使え、札の処分もできる。</li>
  <li><b>奈落の商人</b>（最下層のいちばん奥）、<b>最下層でだけ</b>戦える怪物と手に入る札、<b>奈落の秘密</b>（青い「？」）がある。</li>
  <li>この地図だけ: 最初のデッキの忍び足1枚が<b>命綱</b>、抜き足1枚が<b>短刀</b>になる。3・4番手のボーナスに<b>解錠針</b>。剣の祭壇と剣の門もある。</li></ul></div>
  <div class="rsec" data-pk="party"><h3>拡張「旅の仲間たち」（35枚・札のプールに加える・どの地図でも）</h3><ul>
  <li>札はどれも1枚ずつ。<b>分かれ道</b>: この札を手に入れたとき（怪物は倒したとき）、手に入れた人が選択肢を1つ選ぶ。<b>にぎやかな札</b>は物音が大きい代わりに、値段のわりに強い。</li>
  <li><b>かけつけ</b>: ほかの人の手番に竜の襲撃が起きたとき（物音が袋に入った後・玉を引く前）、またはほかの人が秘宝を取ったとき、この札が手札にあれば自動で出て効果が起きる。出た札は捨て札になる（次の手番の手札が1枚減る）。竜の袋に自分の玉がないときは「玉を戻す」だけの札は出ない。</li></ul></div>
  <div class="rsec" data-pk="veteran"><h3>拡張「歴戦の冒険者」（20枚・札のプールに加える）</h3><ul>
  <li>この拡張の札は最初の列には並ばない。その分効果は強力なものが多い。</li>
  <li><b>追加の手番</b>: 手番の終わりに、もう一度自分の手番を行う（列の補充・竜の襲撃はふつうどおり）。追加の手番の中では、追加の手番は取れない。</li>
  <li><b>デッキ内にあればいつでも使える札</b>（履き慣れた長靴・古びた砥石）: シャッフルすると必ず山札の底に入り、山札にある間は手番中にいつでも「山札から出す」で使える。</li>
  <li><b>亡霊</b>: 倒すと、ダンジョンにいるほかの全員に1ダメージ。</li></ul></div>
  <div class="rsec" data-pk="ryugari tozoku hoshiyomi yohei hokai joke"><h3>小拡張（札のプールに加える・最初の列には並ばない）</h3><ul>
  <li data-pk="ryugari"><b>竜狩りの誓い</b>: <b>竜に傷</b>を付けると、全員の傷の合計3つごとに竜の攻撃回数が1減る（1回より少なくはならない）。終わりに傷のいちばん多い人に6点、次に多い人に3点。<b>竜鱗</b>は手番中いつでも1枚を技・剣・足のどれか1に替えられ（市場の欄のボタン）、残せば終わりに1枚1点。<b>脱出に成功したら</b>の効果は、デッキ（山札・手札・捨て札・場）にあるその札の数だけ起きる（角笛の竜の襲撃は脱出したあと。本人は傷つかない）。</li>
  <li data-pk="tozoku"><b>影の盗賊ギルド</b>: <b>近くの人</b>は同じ部屋か、通路1本で行ける隣の部屋（通れない錠・水路・昇降機やワープの先・水晶洞は除く）。<b>盗む</b>は近くの人を選んで金貨を奪う（だれもいなければ、金貨のいちばん多い人から1つ少なく）。<b>予告状</b>は自分のいない部屋の、取られていない秘宝に置く（1人1枚・置き直せる・ほかの人が先に置いた部屋には置けない）。自分でその秘宝を取ると+7点、ほかの人がその部屋に入るとその人の物音+2。<b>盗品の金杯</b>は捨て札の札を近くの人の山札に混ぜる。<b>ギルドの隠し部屋</b>は手札か捨て札の札を終わりまで除外できる（点数には数える）。<b>闇市の帳簿</b>を出した手番は、どこからでも市場で買える。</li>
  <li data-pk="hoshiyomi"><b>星詠みの塔</b>: <b>星読み</b>は自分の山札の上を見て、好きな札を捨て札にする（中身は本人にだけ見える）。<b>塔の番人</b>はダンジョンの山札の上5枚からコスト5以下の札を1枚、<b>星喰らい</b>は列の札を条件を無視して1枚、タダで手に入れる。<b>遅れて効く札</b>は出した手番には何も起きず、次の自分の手番の始めに効く（脱出・気絶したら消える）。<b>取り置き</b>は列の札1枚に印を置き、次の自分の手番の終わりまで、ほかの人はその札を買えず（怪物は倒せず）、自分は費用1安く買える。</li>
  <li data-pk="yohei"><b>傭兵団の契約</b>: <b>雇える怪物</b>は、剣で倒す代わりに金貨を払うと（市場の欄のボタン）「雇われ面」の仲間が捨て札に入る（報酬はなし）。<b>給金</b>のある札は、自分の山札をシャッフルするたびに自動で金貨を払う。全部は払えないときは、払って残す札を自分で選び、残りは除外される。<b>号令</b>は、この手番で次に出す仲間の効果をもう一度起こす。</li>
  <li data-pk="hokai"><b>崩れゆく竜窟</b>: <b>崩落</b>はいる部屋の通路を1本ふさぎ、ふさいだ人に2点（どの部屋も入口と行き来できるままの通路だけ選べる）。仕掛けの崩落（崩落の知らせ・竜窟の地鳴り・大崩落）は、ダンジョンのどこかの通路がくじでふさがる。岩喰らいの虫を倒すと、どこかにくじで抜け穴が掘られる。<b>抜け穴</b>はいる部屋から「壁ひとつ向こう」（通路で囲まれたすき間の向こう側）の部屋へ、ほかの通路と交差しない新しい通路を掘る（以後みんなが足1で通れる）。<b>秘宝が転がる</b>は2歩以内の取られていない秘宝を選び、隣の秘宝のない部屋のうち選んだ部屋へ動かす（予告状もついていく）。</li>
  <li data-pk="joke"><b>道化のいたずら箱</b>（10枚・どれも1枚ずつ）: ふざけた札の詰め合わせで、<b>全部に竜の紋章</b>が付いている（この拡張を入れると、山札は竜の紋章の数をそろえずに組む）。<b>自動操縦の兜</b>を出すと、その手番の残りはCPUが操作する（あなたは見ているだけ。動かすのは、ふつうのCPUより少し弱い、前のCPU）。<b>逆回りの砂時計</b>で手番の順が逆になると、上に「⟲ 逆回り」が出る。説明の書いていない札や、ほかの札に化けている札もある。</li></ul>
</div>
    </div><div class="pbtns"><button class="btn" id="btn-rall">すべての拡張の説明</button><button class="btn" data-close>閉じる</button></div>`, { cls: 'wide' });
  const act = new Set(activePacks()), only = act.size ? '今入っている拡張の説明だけ出しています。' : '拡張の説明は、ロビーで拡張か地図を選ぶと出ます。';
  const filt = all => {
    $$('#modal .rsec').forEach(el => { const pks = el.dataset.pk.split(' '); el.hidden = !all && !pks.some(k => act.has(k)); });
    $$('#modal .rsec li[data-pk]').forEach(el => { el.hidden = !all && !act.has(el.dataset.pk); });
    $('#rnote').textContent = (all ? 'すべての拡張の説明を出しています。' : only) + '札の一覧は、ロビーの「基本」と各拡張の「カード一覧」で見られます。'; $('#btn-rall').textContent = all ? '入っている拡張だけ' : 'すべての拡張の説明';
  };
  let showAll = false; $('#modal .rules').insertAdjacentHTML('afterbegin', '<p class="small" id="rnote"></p>'); filt(false);
  $('#btn-rall').onclick = () => { showAll = !showAll; filt(showAll); };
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
  $('#btn-undo').onclick = undo;
  $('#btn-result').onclick = () => app.view?.over && app.view.result && showResult(app.view);
  $('#btn-again2').onclick = () => { if (app.mode !== 'guest') nextGame(); };
  $('#btn-title').onclick = toTitle;
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) { e.preventDefault(); undo(); } });
  $('#btn-end').onclick = () => {
    const s = app.view, p = s.players[app.me];
    if (p.hand.length) return toast('手札を全部出してから終了');
    const left = (s.ts.sk >= 2 ? `技${s.ts.sk} ` : '') + (s.ts.bt >= 1 && app.reach.rooms.size ? `足${s.ts.bt} ` : '');
    if (left && !confirm(`${left}が残っています。手番を終えますか？`)) return;
    act({ t: 'end' });
  };
  const soundLbl = () => { $('#btn-sound').textContent = audio.on ? '🔊' : '🔇'; $('#btn-sound').title = `効果音: ${audio.on ? 'オン' : 'オフ'}（押して切り替え）`; };
  const bellLbl = () => { $('#btn-bell').textContent = audio.turn ? '🔔' : '🔕'; $('#btn-bell').title = `自分の番の知らせの音: ${audio.turn ? 'オン' : 'オフ'}（押して切り替え。効果音とは別）`; };
  $('#btn-sound').onclick = () => { const on = audio.toggle(); soundLbl(); toast(on ? '🔊 効果音: オン' : '🔇 効果音: オフ（自分の番の知らせの音は 🔔 で別に切り替え）', 2600); };
  $('#btn-bell').onclick = () => { const on = audio.toggleTurn(); bellLbl(); toast(on ? '🔔 自分の番の知らせの音: オン' : '🔕 自分の番の知らせの音: オフ', 2200); if (on) audio.bell(); };
  soundLbl(); bellLbl();
  $('#btn-fast').onclick = () => { FX.setSpeed(FX.speed === 1 ? 2 : 1); $('#btn-fast').classList.toggle('on', FX.speed > 1); };
  $('#btn-log').onclick = () => $('#logwrap').classList.toggle('open');
  $('#btn-help').onclick = showRules;
  $("#btn-deck").onclick = () => showDeck();
  $('#chatin').addEventListener('keydown', e => { if (e.key === 'Enter') { sendChat(e.target.value); e.target.value = ''; } });
  window.__ryu = { app, E, sfx, audio, setAuto(v) { app.auto = v; kickBot(); }, render, enqueue, testDragon() { const s = app.s; s.fx = []; s.players.forEach(p => p.clank += 2); E.dragonAttack(s, 2); enqueue(s, s.fx.slice()); } };
}
init();
