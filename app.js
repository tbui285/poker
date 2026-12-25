'use strict';
/* Giao diện: sảnh casino, bàn chơi, thanh hành động, nhật ký, thống kê. */
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'poker-sim-v2', KEY_OLD = 'poker-sim-v1', KEY_W = 'poker-sim-world-v1';
const SPEED = { real: 1, normal: 0.55, fast: 0.25, turbo: 0.06 };
const money = fmtUSD;
// Mỗi người chơi (tài khoản) có bankroll riêng, chỉ nạp một lần lúc tạo. Bể bankroll là khoá luôn.
const S = { cur: '', accounts: [], gone: {}, rev: 0, set: { speed: 'normal', ff: true, casino: 'naga', mode: 'cash', music: true, sfx: true, mvol: 0.5, svol: 0.7 } };
let A = null, G = null, modalOpen = false;
const MIN_ENTRY = Math.min(...CASINOS.map(c => Math.min(...c.cash.map(s => s.min), ...c.tours.map(t => t.buy + t.fee))));
const blankStats = () => ({ hands: 0, net: 0, sessions: 0, tours: 0, cashes: 0, tourNet: 0, best: '', bestP: 0 });
const fmtDate = t => new Date(t).toLocaleDateString('vi-VN');

function writeLocal() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
function writeLocalW() { try { if (WORLD) localStorage.setItem(KEY_W, JSON.stringify(WORLD)); } catch (e) { } }
// Mỗi lần dữ liệu thật sự đổi: ghi vào máy ngay, gửi lên tài khoản Claude sau vài giây
function save() { S.rev = Date.now(); if (A) A.rev = S.rev; writeLocal(); syncLater('s', 8000); }
function saveWorld() { if (!WORLD) return; WORLD.rev = Date.now(); writeLocalW(); syncLater('w', 40000); }

/* ---------- Lưu lên tài khoản Claude ----------
   Ngoài bộ nhớ trình duyệt, dữ liệu còn được giữ trong kho riêng của người xem trên Claude (data/users/<id>),
   nên Safari có dọn bộ nhớ cũng không mất bankroll, và mở trên máy khác vẫn thấy đúng người chơi.
   Mỗi loại dữ liệu (s: người chơi, w: dàn AI) gồm một tài liệu meta {rev, slot, n} và n mảnh JSON,
   ghi luân phiên vào bộ a hoặc b rồi mới đổi meta, để không bao giờ đọc phải bản ghi dở. */
const KEY_BASE = 'poker-sim-sync-v1', CHUNK = 60000, KINDS = ['s', 'w']; // 60k ký tự ≤ 180 KB, dưới trần 256 KB một tài liệu
const SY = { db: null, uid: '', on: false, remote: {}, meta: {}, slot: {}, pushing: {}, base: { s: 0, w: 0 }, timer: { s: 0, w: 0 }, seen: {}, q: Promise.resolve(), deferred: false, readyRes: null, state: 'local' };
try { Object.assign(SY.base, JSON.parse(localStorage.getItem(KEY_BASE) || '{}')); } catch (e) { }
function saveBase() { try { localStorage.setItem(KEY_BASE, JSON.stringify(SY.base)); } catch (e) { } }
const objOf = k => k === 's' ? S : WORLD;
const revOf = k => { const o = objOf(k); return (o && o.rev) || 0; };
const docOf = (k, x) => SY.db.doc(`data/users/${SY.uid}/${k}${x}`);
const hasLocal = k => k === 's' ? S.accounts.length > 0 : !!(WORLD && WORLD.players);
// Có thay đổi trên máy này mà tài khoản chưa biết (dữ liệu cũ chưa từng đồng bộ cũng tính)
const localChanged = k => hasLocal(k) && (revOf(k) !== SY.base[k] || !SY.base[k]);
function setSyncNote(st) {
  SY.state = st;
  const t = st === 'ok' ? 'Dữ liệu được lưu vào tài khoản Claude của bạn: mở trên máy tính hay iPhone đều thấy cùng người chơi, cùng bankroll.'
    : st === 'off' ? 'Không kết nối được kho dữ liệu trên Claude, tạm thời chỉ lưu trên trình duyệt này.'
    : 'Dữ liệu chỉ lưu trên trình duyệt này.';
  document.querySelectorAll('.syncnote').forEach(e => { e.textContent = t; });
}
function syncLater(k, ms) {
  if (!SY.on || SY.timer[k]) return;
  SY.timer[k] = setTimeout(() => { SY.timer[k] = 0; pushQ(k); }, ms);
}
function pushQ(k) { SY.q = SY.q.then(() => push(k)).catch(() => { }); }
function flushSync() { if (!SY.on) return; for (const k of KINDS) { if (SY.timer[k]) { clearTimeout(SY.timer[k]); SY.timer[k] = 0; } pushQ(k); } }
async function push(k) {
  if (!SY.on) return;
  const rev = revOf(k);
  if (!rev || rev === SY.base[k]) return;          // không có gì mới
  if (SY.remote[k] !== SY.base[k]) return;          // máy khác vừa ghi: hợp nhất xong mới gửi
  const str = JSON.stringify(objOf(k)), slot = SY.slot[k] === 'a' ? 'b' : 'a', n = Math.max(1, Math.ceil(str.length / CHUNK));
  SY.pushing[k] = rev;
  try {
    for (let i = 0; i < n; i++) await docOf(k, `_${slot}${i}`).set({ rev, i, s: str.slice(i * CHUNK, (i + 1) * CHUNK) });
    await docOf(k, 'meta').set({ rev, slot, n, at: Date.now() });
    SY.remote[k] = rev; SY.slot[k] = slot; SY.base[k] = rev; saveBase();
    if (SY.state !== 'ok') setSyncNote('ok');
  } catch (e) {
    const c = e && e.code;
    if (c === 'unavailable' || c === 'resource_exhausted') setTimeout(() => syncLater(k, 1000), c === 'unavailable' ? 15000 : 60000);
    else { SY.on = false; setSyncNote('off'); }
  } finally { SY.pushing[k] = 0; }
}
async function pull(k, m) {
  try {
    let str = '';
    for (let i = 0; i < m.n; i++) {
      const sn = await docOf(k, `_${m.slot}${i}`).get(), d = sn.exists ? sn.data() : null;
      if (!d || d.rev !== m.rev || typeof d.s !== 'string') return null;
      str += d.s;
    }
    return JSON.parse(str);
  } catch (e) { return null; }
}
// Hai thế giới AI khác gốc (mỗi máy tự tạo): giữ cái có trước. Cùng gốc: mỗi AI giữ bản đã chơi nhiều hơn
const lineOf = W => { const p = W && W.players && W.players.p1; return p ? p.name + '|' + p.born : ''; };
function mergeWorld(L, R) {
  if (!L || !L.players) return R;
  if (lineOf(L) !== lineOf(R)) return (L.players.p1 ? L.players.p1.born : Infinity) <= (R.players.p1 ? R.players.p1.born : Infinity) ? L : R;
  const P = Object.assign({}, R.players);
  for (const id in L.players) if (!P[id] || (L.players[id].xp || 0) >= (P[id].xp || 0)) P[id] = L.players[id];
  return Object.assign({}, R, L, { players: P, seq: Math.max(L.seq || 0, R.seq || 0), last: Math.max(L.last || 0, R.last || 0) });
}
// Người chơi: gộp theo id, mỗi người giữ bản đổi sau cùng; người đã xoá ở máy nào thì xoá luôn
function mergeAccounts(R) {
  const gone = Object.assign({}, R.gone || {}, S.gone || {}), m = new Map();
  for (const a of R.accounts || []) m.set(a.id, a);
  for (const a of S.accounts) { const b = m.get(a.id); if (!b || (a.rev || 0) >= (b.rev || 0)) m.set(a.id, a); }
  S.accounts = [...m.values()].filter(a => !(gone[a.id] >= (a.rev || 0)));
  S.gone = gone;
}
function adoptState(R) {
  S.accounts = Array.isArray(R.accounts) ? R.accounts : []; S.gone = R.gone || {}; S.rev = R.rev || 0;
  S.accounts.forEach(a => { a.stats = Object.assign(blankStats(), a.stats || {}); a.hud = a.hud || {}; });
}
function relinkAccount() {
  if (!S.accounts.some(a => a.id === S.cur)) S.cur = '';
  if (A) { A = S.accounts.find(a => a.id === A.id) || null; ACC_ID = A ? A.id : ''; HUD = A ? A.hud : null; }
}
async function reconcile(k, m) {
  const rr = m ? m.rev || 0 : 0;
  if (m) SY.slot[k] = m.slot || '';
  if (m && rr === SY.pushing[k]) return;                       // bản mình vừa gửi
  SY.remote[k] = rr;
  if (!m) {                                                    // tài khoản chưa có gì: gửi dữ liệu của máy này lên
    SY.base[k] = 0; saveBase();
    if (hasLocal(k)) { const o = objOf(k); if (!o.rev) o.rev = Date.now(); syncLater(k, 300); }
    return;
  }
  if (rr === SY.base[k] && SY.base[k]) { if (revOf(k) !== rr) syncLater(k, 300); return; }
  if (rr === revOf(k)) { SY.base[k] = rr; saveBase(); return; }
  if (G) { SY.deferred = true; return; }                       // đang ở bàn: hợp nhất khi về sảnh
  const R = await pull(k, m); if (!R) return;
  const mine = localChanged(k);
  if (k === 's') { if (mine) mergeAccounts(R); else adoptState(R); relinkAccount(); }
  else { WORLD = mine ? mergeWorld(WORLD, R) : R; worldTick(WORLD); }
  SY.base[k] = rr; saveBase();
  const o = objOf(k);
  if (mine && o !== R) { o.rev = Date.now(); syncLater(k, 300); } else o.rev = rr;
  if (k === 's') writeLocal(); else writeLocalW();
  refreshView();
}
function refreshView() {
  if (G) return;
  if (!$('lobby').classList.contains('hidden')) { if (A) renderLobby(); else showAccounts(); }
  else if (!$('accounts').classList.contains('hidden')) renderAccounts();
}
function afterSession() { // về sảnh: hợp nhất phần máy khác đã ghi trong lúc mình đang chơi, rồi gửi ngay
  if (!SY.on) return;
  if (SY.deferred) { SY.deferred = false; for (const k of KINDS) { const m = SY.meta[k]; SY.q = SY.q.then(() => reconcile(k, m)).catch(() => { }); } }
  flushSync();
}
function startSync(db, uid) {
  SY.db = db; SY.uid = uid; SY.on = true; setSyncNote('ok');
  for (const k of KINDS) {
    docOf(k, 'meta').onSnapshot(sn => {
      if (sn.metadata.fromCache || sn.metadata.hasPendingWrites) return;
      const m = sn.exists ? sn.data() : null;
      SY.meta[k] = m;
      SY.q = SY.q.then(() => reconcile(k, m)).catch(() => { }).then(() => {
        SY.seen[k] = true;
        if (SY.seen.s && SY.seen.w && SY.readyRes) { SY.readyRes(); SY.readyRes = null; }
      });
    }, () => { SY.on = false; setSyncNote('off'); if (SY.readyRes) { SY.readyRes(); SY.readyRes = null; } });
  }
}
async function initSync() {
  const c = window.claude;
  if (!c || typeof c.use !== 'function') return;
  let db = null, user = null, uid = null;
  try { [db, user] = await Promise.all([c.use('db'), c.use('user')]); } catch (e) { }
  if (!db || !user) return;
  try { uid = await user.id(); } catch (e) { }
  if (!uid) return;
  await new Promise(res => { SY.readyRes = res; startSync(db, uid); });
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { writeLocal(); writeLocalW(); flushSync(); } });
window.addEventListener('pagehide', () => { writeLocal(); writeLocalW(); flushSync(); });
// Ghi lại chip đang ở trên bàn: nếu trang bị đóng giữa chừng, chip cash được đổi về bankroll, còn giải thì chơi tiếp được
function setLive() {
  if (!G || !A) return;
  const T = G.T, hero = T.seats[T.heroSeat], h = T.hand;
  G.liveStack = hero.stack;
  if (T.mode === 'cash') {
    A.live = {
      type: 'cash', chips: hero.stack + ((G.req && G.req.topUp) || 0), buyin: G.sess.buyin, where: `${T.casino.name} ${stakeLabel(T.stake)}`,
      ais: T.seats.map((p, s) => p && !p.isHero && p.pid ? [p.pid, p.stack + (h && !h.done ? h.total[s] : 0), p.buyin] : null).filter(Boolean)
    };
  } else {
    const mid = h && !h.done && h.inHand[T.heroSeat] && h.pid && h.pid[T.heroSeat] === hero.id ? { no: h.no, behind: hero.stack } : null;
    A.live = { type: 'tour', snap: G.snap, sess: G.sess, mid, where: `${T.tour.def.name} · ${T.casino.name}` };
  }
  save();
}
function newAccount(name, bank) {
  return { id: 'a' + Date.now().toString(36) + rint(1296).toString(36), name, start: bank, bank, peak: bank, created: Date.now(), last: Date.now(), busted: false, bustAt: 0, stats: blankStats(), hud: {}, live: null };
}
function loadAll(d) {
  let x = null, w = null;
  try { x = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { }
  try { w = JSON.parse(localStorage.getItem(KEY_W) || 'null'); } catch (e) { }
  if (!x && d && Array.isArray(d.accounts)) x = d;
  if (!w && d && d.world && d.world.players) w = d.world;
  if (x && Array.isArray(x.accounts)) { S.accounts = x.accounts; S.cur = x.cur || ''; S.gone = x.gone || {}; S.rev = x.rev || 0; Object.assign(S.set, x.set || {}); }
  else {
    let o = null; try { o = JSON.parse(localStorage.getItem(KEY_OLD) || 'null'); } catch (e) { }
    if (!(o && typeof o.bank === 'number') && d && typeof d.bank === 'number') o = d;
    if (o && typeof o.bank === 'number') { // dữ liệu bản trước: chuyển thành một người chơi
      const a = newAccount('Người chơi 1', 10000);
      a.bank = o.bank + (o.live ? (o.live.type === 'cash' ? o.live.chips || 0 : o.live.cost || 0) : 0);
      Object.assign(a.stats, o.stats || {}); a.peak = Math.max(a.bank, a.start);
      S.accounts.push(a); S.cur = a.id; Object.assign(S.set, o.set || {});
    }
  }
  S.accounts.forEach(a => { a.stats = Object.assign(blankStats(), a.stats || {}); a.hud = a.hud || {}; });
  WORLD = w && w.players ? w : createWorld();
  worldTick(WORLD);
  writeLocalW(); writeLocal(); // chỉ ghi vào máy: mở trang không tính là thay đổi dữ liệu
}
// Chọn người chơi chỉ là việc của máy này, không đổi dữ liệu nên không gửi lên tài khoản
function useAccount(a) { A = a || null; S.cur = a ? a.id : ''; ACC_ID = S.cur; HUD = a ? a.hud : null; writeLocal(); }
function show(v) { $('loading').classList.add('hidden'); ['accounts', 'lobby', 'game'].forEach(x => $(x).classList.toggle('hidden', x !== v)); window.scrollTo(0, 0); }
function nowMin() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
function initials(n) { return n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase(); }
function cardHTML(c, cls) { const s = c & 3; return `<div class="card${s === 1 || s === 2 ? ' red' : ''}${cls ? ' ' + cls : ''}"><b>${RNAME[c >> 2]}</b><i>${SUITS[s]}</i></div>`; }
const BACK = '<div class="card back"></div>';
const pc = (a, b) => b ? Math.round(100 * (a || 0) / b) + '%' : '–';
const signed = (n, f) => (n > 0 ? '+' : '') + f(n);
const dur = m => { m = Math.max(0, Math.round(m)); return (m >= 60 ? Math.floor(m / 60) + ' giờ ' : '') + (m % 60) + ' phút'; };

/* ---------- Modal ---------- */
function modal(title, body, btns, wide) {
  return new Promise(res => {
    modalOpen = true;
    $('modal').querySelector('.mbox').classList.toggle('wide', !!wide);
    $('mTitle').textContent = title; $('mBody').innerHTML = body;
    const bx = $('mBtns'); bx.innerHTML = '';
    btns.forEach(b => {
      const e = document.createElement('button');
      e.textContent = b.label; if (b.cls) e.className = b.cls; if (b.disabled) e.disabled = true;
      e.addEventListener('click', () => { const v = b.read ? b.read() : b.value; $('modal').classList.add('hidden'); modalOpen = false; res(v); });
      bx.appendChild(e);
    });
    $('modal').classList.remove('hidden');
    const f = [...bx.querySelectorAll('button:not(:disabled)')].pop(); if (f) f.focus({ preventScroll: true });
    $('modal').querySelector('.mbox').scrollTop = 0;
  });
}
function buyRow(min, max, step, val) {
  return `<div class="buyrow"><input type="range" id="buyR" min="${min}" max="${max}" step="${step}" value="${val}" aria-label="Số tiền"><input type="number" id="buyN" min="${min}" max="${max}" step="${step}" value="${val}" aria-label="Số tiền"></div>`;
}
function bindBuy() {
  const r = $('buyR'), n = $('buyN'); if (!r) return;
  r.oninput = () => { n.value = r.value; };
  n.oninput = () => { r.value = n.value; };
}
const readBuy = (min, max, u) => () => clamp(Math.round((+$('buyN').value || min) / u) * u, min, max);

/* ---------- Người chơi (tài khoản) ---------- */
function renderAccounts() {
  const L = S.accounts.slice().sort((a, b) => (a.busted - b.busted) || (b.last || b.created) - (a.last || a.created));
  $('accList').innerHTML = L.length ? L.map(a => {
    const net = a.bank - a.start;
    return `<div class="acc${a.busted ? ' bust' : ''}"><div><b>${esc(a.name)}</b><div class="d">Bankroll <span class="g">${money(a.bank)}</span> · khởi điểm ${money(a.start)} · <span class="${net >= 0 ? 'pos-n' : 'neg-n'}">${signed(net, money)}</span></div><div class="d">${a.stats.hands.toLocaleString('en-US')} hand cash · ${a.stats.tours} giải · tạo ngày ${fmtDate(a.created)}${a.busted ? ` · <b class="neg-n">Bể bankroll ngày ${fmtDate(a.bustAt)}</b>` : ''}</div></div><div class="abtn">${a.busted ? '' : `<button class="go" data-play="${a.id}">Chơi</button>`}<button class="ghost" data-del="${a.id}">Xoá</button></div></div>`;
  }).join('') : '<p class="muted">Chưa có người chơi nào. Tạo người chơi mới ở bên cạnh.</p>';
  markPreset();
}
function showAccounts() { G = null; useAccount(null); renderAccounts(); show('accounts'); }
function showLobby() { renderLobby(); show('lobby'); }
function markPreset() { const v = +$('naBank').value; document.querySelectorAll('#naPresets button').forEach(b => { const on = +b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
$('naPresets').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; $('naBank').value = b.dataset.v; markPreset(); });
$('naBank').addEventListener('input', markPreset);
$('naCreate').addEventListener('click', () => {
  const name = $('naName').value.trim().replace(/\s+/g, ' '), bank = Math.round(+$('naBank').value);
  let err = '';
  if (!name) err = 'Nhập tên người chơi.';
  else if (S.accounts.some(a => a.name.toLowerCase() === name.toLowerCase())) err = 'Tên này đã có, chọn tên khác.';
  else if (!(bank >= 100 && bank <= 1000000)) err = 'Bankroll khởi điểm từ $100 đến $1,000,000.';
  $('naErr').textContent = err;
  if (err) return;
  const a = newAccount(name, bank);
  S.accounts.push(a); useAccount(a); save();
  $('naName').value = '';
  showLobby();
});
$('accList').addEventListener('click', async e => {
  const p = e.target.closest('[data-play]'), d = e.target.closest('[data-del]');
  if (p) { const a = S.accounts.find(x => x.id === p.dataset.play); if (a && !a.busted) { a.last = Date.now(); useAccount(a); showLobby(); } return; }
  if (!d) return;
  const a = S.accounts.find(x => x.id === d.dataset.del); if (!a) return;
  const v = await modal('Xoá người chơi?', `<p>Xoá <b>${esc(a.name)}</b> cùng bankroll ${money(a.bank)} và toàn bộ thống kê. Không khôi phục được.</p>`, [{ label: 'Huỷ', value: 0 }, { label: 'Xoá', value: 1, cls: 'go' }]);
  if (!v) return;
  S.accounts = S.accounts.filter(x => x !== a); S.gone[a.id] = Date.now(); save();
  if (WORLD) { for (const id in WORLD.players) delete WORLD.players[id].rd[a.id]; saveWorld(); }
  renderAccounts();
});
$('switchAcc').addEventListener('click', showAccounts);
async function checkBust() {
  if (!A || A.busted || A.live || A.bank >= MIN_ENTRY) return false;
  A.busted = true; A.bustAt = Date.now(); save();
  await modal('Bể bankroll', `<p><b>${esc(A.name)}</b> chỉ còn ${money(A.bank)}, không đủ vào bàn hay giải rẻ nhất (${money(MIN_ENTRY)}).</p><p>Người chơi này đã bể bankroll và bị khoá, không nạp thêm tiền được. Bạn có thể tạo người chơi mới.</p>`, [{ label: 'Về danh sách người chơi', value: 1, cls: 'go' }]);
  showAccounts();
  return true;
}

/* ---------- Hồ sơ đối thủ ---------- */
function readLabel(d) {
  if (!d || d.h < 25) return 'Chưa đủ hand để nhận xét.';
  const v = d.v / d.h, p = d.p / d.h, ftb = d.fb ? d.ff / d.fb : 0;
  let s;
  if (v >= 0.4 && p < v * 0.35) s = 'Chơi rất lỏng và thụ động, vào nhiều pot, hay theo tới cùng.';
  else if (v >= 0.36 && p >= 0.25) s = 'Rất hung hăng, vào nhiều pot và tố liên tục.';
  else if (v <= 0.15) s = 'Rất chặt, chỉ chơi bài mạnh. Khi họ cược lớn thường là có bài thật.';
  else if (v <= 0.28 && p >= v * 0.7) s = 'Chặt và chủ động, lối chơi bài bản kiểu reg.';
  else if (v <= 0.38 && p >= 0.19) s = 'Lỏng nhưng chủ động, khó chơi khi họ ngồi sau bạn.';
  else if (p < v * 0.4) s = 'Hay limp và call, ít khi tự tố trước flop.';
  else s = 'Lối chơi trung bình, chưa thấy điểm gì đặc biệt.';
  if (d.fb >= 15) s += ftb >= 0.55 ? ' Hay bỏ bài khi bị cược.' : ftb <= 0.3 ? ' Rất ít khi bỏ bài khi bị cược.' : '';
  return s;
}
function showProfile(pid, seat) {
  const p = WORLD && pid ? WORLD.players[pid] : null;
  if (!p) {
    if (seat) modal(seat.name, `<p>Khách vãng lai, chưa có hồ sơ.</p>` + kv([['Hand quan sát hôm nay', seat.hands || 0], ['VPIP / PFR', `${pc(seat.vpipN, seat.hands)} / ${pc(seat.pfrN, seat.hands)}`]]), [{ label: 'Đóng', value: 1, cls: 'go' }]);
    return;
  }
  const d = (HUD && HUD[pid]) || Object.assign(blankRd(), { won: 0, last: 0 }), pa = d.a + d.c + d.ff, home = casinoById(p.home).name;
  const kind = p.kind === 'reg' ? `reg quen mặt ở ${home}, gần như ngày nào cũng có mặt` : p.kind === 'rec' ? `khách địa phương ở ${home}, chơi giải trí` : `hay đi chơi ở nhiều casino, thường thấy ở ${home}`;
  const age = p.xp < 5000 ? 'mới chơi poker được ít lâu' : p.xp < 30000 ? 'đã chơi được một thời gian' : p.xp < 120000 ? 'chơi lâu năm' : 'dân chơi kỳ cựu';
  modal(p.name, `<p class="muted">Người ${esc(NAT[p.nat] || '')}, ${esc(kind)}, ${age}.</p>` + kv([
    ['Số lần ngồi chung', d.m || 0], ['Hand đã quan sát', d.h.toLocaleString('en-US')],
    ['VPIP / PFR', `${pc(d.v, d.h)} / ${pc(d.p, d.h)}`], ['Tấn công sau flop', pa ? pc(d.a, pa) : '–'],
    ['Bỏ bài khi bị cược', d.fb ? pc(d.ff, d.fb) : '–'],
    ['Kết quả các lần rời bàn cash', d.won ? `<span class="${d.won >= 0 ? 'pos-n' : 'neg-n'}">${signed(d.won, money)}</span>` : '–'],
    ['Lần gặp gần nhất', d.last ? fmtDate(d.last) : '–']
  ]) + `<p><b>Nhận xét:</b> ${esc(readLabel(d))}</p><p class="muted">Số liệu là những gì bạn tự quan sát qua các lần ngồi chung. Người này cũng đang ghi nhớ lối chơi của bạn.</p>`, [{ label: 'Đóng', value: 1, cls: 'go' }]);
}
function renderRegs() {
  const L = Object.keys(HUD || {}).map(pid => ({ pid, d: HUD[pid], p: WORLD && WORLD.players[pid] })).filter(x => x.p && x.d.h > 0).sort((a, b) => b.d.h - a.d.h).slice(0, 8);
  $('regs').innerHTML = L.length ? L.map(x => `<button data-pid="${x.pid}"><span class="ava" style="background:${x.p.color}">${esc(initials(x.p.name))}</span><span><b>${esc(x.p.name)}</b><span class="muted"> · ${esc(casinoById(x.p.home).name)} · ${x.d.h.toLocaleString('en-US')} hand · VPIP ${pc(x.d.v, x.d.h)} · PFR ${pc(x.d.p, x.d.h)}</span></span></button>`).join('')
    : '<p class="muted">Chưa ngồi chung với ai. Người bạn gặp sẽ được ghi lại ở đây, lần sau gặp lại vẫn là họ với lối chơi quen thuộc.</p>';
}
$('regs').addEventListener('click', e => { const b = e.target.closest('[data-pid]'); if (b) showProfile(b.dataset.pid); });

/* ---------- Sảnh ---------- */
function renderLobby() {
  $('accName').textContent = A.name;
  $('bankroll').textContent = money(A.bank);
  const c = casinoById(S.set.casino);
  $('casinoList').innerHTML = CASINOS.map(x => `<button class="cas${x.id === c.id ? ' on' : ''}" data-c="${x.id}"><b>${esc(x.name)}</b><span>${esc(x.city)}</span></button>`).join('');
  $('modeCash').classList.toggle('on', S.set.mode === 'cash');
  $('modeTour').classList.toggle('on', S.set.mode === 'tour');
  const busy = busyness(Math.floor(nowMin() / 60));
  if (S.set.mode === 'cash') {
    $('gameList').innerHTML = c.cash.map((st, i) => {
      const tables = Math.max(1, Math.round(busy * (6 - i * 1.5)) + (c.id.length + i) % 2);
      return `<div class="game"><div><b>NLH ${stakeLabel(st)}</b><div class="d"><span>Buy-in ${money(st.min)}–${money(st.max)}</span> · <span>Rake ${Math.round(st.rake * 100)}%, tối đa ${money(st.cap)}</span>${c.straddle ? ' · <span>Cho straddle UTG</span>' : ''}</div><div class="d">${tables} bàn đang chạy</div></div><button class="go" data-stake="${i}">Ngồi vào bàn</button></div>`;
    }).join('');
  } else {
    $('gameList').innerHTML = c.tours.map((t, i) => `<div class="game"><div><b>${esc(t.name)}</b><div class="d"><span>Buy-in ${money(t.buy)} + ${money(t.fee)}</span> · <span>Stack ${fmtChips(t.stack)}</span> · <span>Level ${t.lvl} phút</span></div><div class="d">${t.sng ? 'Đủ 9 người là chạy, trả thưởng 3 người (50/30/20%)' : `Dự kiến ${t.field[0]}–${t.field[1]} entries · đăng ký muộn đến hết level ${t.late} · bắt đầu ${String(t.start).padStart(2, '0')}:00`}</div></div><button class="go" data-tour="${i}">Đăng ký</button></div>`).join('');
  }
  $('pvName').textContent = c.name; $('pvCity').textContent = c.city; $('pvNote').textContent = c.note;
  $('pvCards').innerHTML = cardHTML(48) + cardHTML(45);
  $('pvSel').innerHTML = S.set.mode === 'cash'
    ? 'Cash game: mua chip, ngồi bao lâu tùy thích, rời bàn là đổi chip ra tiền. Người chơi đến và đi liên tục.'
    : 'Tournament: trả buy-in một lần, chơi đến khi hết chip hoặc thắng. Blind tăng theo giờ, nhiều bàn chạy song song, top khoảng 13% có thưởng.';
  const st = A.stats;
  $('lstats').innerHTML = [
    [money(A.start), 'bankroll khởi điểm'], [money(Math.max(A.peak || 0, A.bank)), 'bankroll cao nhất'],
    [st.hands.toLocaleString('en-US'), 'hand cash đã chơi'], [signed(st.net, money), 'lãi/lỗ cash game'],
    [st.tours, 'giải đã chơi'], [st.cashes, 'lần vào tiền'], [signed(st.tourNet, money), 'lãi/lỗ giải đấu'], [st.best || '–', 'thành tích giải tốt nhất']
  ].map(([a, b]) => `<div><b>${esc(String(a))}</b><span>${b}</span></div>`).join('');
  const an = A.ana ? A.ana.n : 0;
  $('btnAna').innerHTML = `<b>Phân tích lối chơi của bạn</b><span>${an ? an.toLocaleString('en-US') + ' hand đã ghi nhận' : 'Chưa có hand nào'}</span>`;
  renderRegs();
}
$('casinoList').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; S.set.casino = b.dataset.c; save(); renderLobby(); });
$('modeCash').addEventListener('click', () => { S.set.mode = 'cash'; save(); renderLobby(); });
$('modeTour').addEventListener('click', () => { S.set.mode = 'tour'; save(); renderLobby(); });
$('gameList').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const c = casinoById(S.set.casino);
  if (b.dataset.stake !== undefined) askBuyin(c, c.cash[+b.dataset.stake]);
  else if (b.dataset.tour !== undefined) askTour(c, c.tours[+b.dataset.tour]);
});
async function askBuyin(c, st) {
  const u = cashUnit(st), max = Math.min(st.max, Math.floor(A.bank / u) * u);
  if (max < st.min) { await modal('Không đủ bankroll', `<p>Bàn ${stakeLabel(st)} cần tối thiểu ${money(st.min)}. Bankroll hiện có ${money(A.bank)}.</p>`, [{ label: 'Đóng', value: 0 }]); return; }
  const def = Math.min(max, Math.max(st.min, st.bb * 100));
  const p = modal('Mua chip vào bàn', `<p><b>${esc(c.name)}</b> · NLH ${stakeLabel(st)} · bàn 9 người</p><p class="muted">Buy-in từ ${money(st.min)} đến ${money(st.max)}. Bankroll ${money(A.bank)}.</p>${buyRow(st.min, max, u, def)}`,
    [{ label: 'Huỷ', value: 0 }, { label: 'Ngồi vào bàn', cls: 'go', read: readBuy(st.min, max, u) }]);
  bindBuy();
  const v = await p;
  if (v) startCash(c, st, v);
}
async function askTour(c, t) {
  const cost = t.buy + t.fee;
  if (A.bank < cost) { await modal('Không đủ bankroll', `<p>Giải cần ${money(cost)}. Bankroll hiện có ${money(A.bank)}.</p>`, [{ label: 'Đóng', value: 0 }]); return; }
  const lv = makeLevels(t).slice(0, 5).map((l, i) => `${i + 1}: ${fmtChips(l.sb)}/${fmtChips(l.bb)}${l.ante ? ' (' + fmtChips(l.ante) + ')' : ''}`).join(' · ');
  const v = await modal('Đăng ký giải', `<p><b>${esc(t.name)}</b> · ${esc(c.name)}</p><div class="kv"><span>Buy-in</span><b>${money(t.buy)} + ${money(t.fee)} phí</b><span>Stack khởi điểm</span><b>${fmtChips(t.stack)}</b><span>Thời gian mỗi level</span><b>${t.lvl} phút</b><span>Số người</span><b>${t.sng ? '9' : t.field[0] + '–' + t.field[1] + ' (dự kiến)'}</b><span>Re-entry</span><b>${t.late ? 'Có, đến hết level ' + t.late : 'Không'}</b></div><p class="muted">Blind: ${lv} …</p>`,
    [{ label: 'Huỷ', value: 0 }, { label: `Trả ${money(cost)} và vào giải`, value: 1, cls: 'go' }]);
  if (v) startTour(c, t);
}

/* ---------- Bắt đầu / kết thúc ---------- */
function beginGame(T, sess) {
  G = { T, token: {}, paused: false, pending: null, preCF: false, leave: false, req: null, barKey: '', boardN: 0,
    sess: Object.assign({ hands: 0, vpip: 0, pfr: 0, start: T.clock, big: 0, buyin: 0, cost: 0 }, sess), hist: [] };
  T.emit = onEmit; T.wait = ms => sleep(ms); T.heroDecide = heroDecide; T.read = makeReader(T);
  show('game');
  $('log').innerHTML = ''; $('hist').innerHTML = '';
  $('gName').textContent = T.casino.name;
  $('gSub').textContent = T.mode === 'cash' ? `NLH ${stakeLabel(T.stake)} · 9-max · ${T.casino.city}` : `${T.tour.def.name} · ${money(T.tour.def.buy)}+${money(T.tour.def.fee)}`;
  $('btnLeave').textContent = T.mode === 'cash' ? 'Rời bàn' : 'Bỏ giải';
  $('speed').value = S.set.speed; $('ffFold').checked = S.set.ff; $('btnPause').textContent = 'Tạm dừng';
  showTab('log'); renderHist(); render(); renderBar(true); renderInfo();
  window.scrollTo(0, 0);
}
function startCash(c, st, amt) {
  A.bank -= amt; A.last = Date.now(); save();
  const T = createCash(c, st, amt, nowMin());
  beginGame(T, { buyin: amt });
  setLive(); saveWorld();
  const n = T.seats.filter(p => p && !p.isHero).length;
  addLog(`${hhmm(T.clock)} · Floor xếp bạn vào ghế ${T.heroSeat + 1}, bàn ${T.tableNo} (NLH ${stakeLabel(st)}). Trên bàn đang có ${n} người.`, 'floor');
  addLog(`Bạn mua ${money(amt)} chip. Bạn sẽ được chia bài khi tới lượt big blind, hoặc bấm "Post BB" để vào ngay.`, 'floor');
  loop();
}
function startTour(c, t) {
  A.bank -= t.buy + t.fee; A.stats.tours++; A.last = Date.now(); save();
  const T = createTour(c, t, t.sng ? nowMin() : t.start * 60);
  beginGame(T, { cost: t.buy + t.fee });
  G.snap = snapTour(T); setLive(); saveWorld();
  const tr = T.tour;
  addLog(t.sng ? `${hhmm(T.clock)} · Sit & Go đủ 9 người, bắt đầu ngay. Bạn ngồi ghế ${T.heroSeat + 1}.`
    : `${hhmm(T.clock)} · ${t.name} bắt đầu với ${tr.entrants} người ở ${tr.tables} bàn, còn mở đăng ký muộn. Bạn ngồi bàn ${T.tableNo}, ghế ${T.heroSeat + 1}.`, 'level');
  addLog(`Stack khởi điểm ${fmtChips(t.stack)}, blind ${fmtChips(T.sbAmt)}/${fmtChips(T.bbAmt)}, level ${t.lvl} phút.`, 'floor');
  loop();
}
async function toLobby() {
  G = null;
  A.peak = Math.max(A.peak || 0, A.bank); save(); saveWorld();
  showLobby();
  afterSession();
  await checkBust();
}
async function leaveNow() {
  const T = G.T, hero = T.seats[T.heroSeat], sess = G.sess;
  G.token = {};
  releaseCash(T); // mọi người trên bàn đổi chip về ví của họ
  const chips = hero.stack + ((G.req && G.req.topUp) || 0), net = chips - sess.buyin;
  A.live = null; A.bank += chips; A.stats.net += net; A.stats.sessions++; save(); saveWorld();
  await modal('Kết thúc phiên', `<p class="big ${net >= 0 ? 'pos-n' : 'neg-n'}">${signed(net, money)}</p><div class="kv"><span>Thời gian ngồi bàn</span><b>${dur(T.clock - sess.start)}</b><span>Số hand được chia</span><b>${sess.hands}</b><span>VPIP / PFR</span><b>${pc(sess.vpip, sess.hands)} / ${pc(sess.pfr, sess.hands)}</b><span>Tổng tiền mua chip</span><b>${money(sess.buyin)}</b><span>Chip đổi ra khi về</span><b>${money(chips)}</b><span>Rake cả bàn đã thu</span><b>${money(T.rakeTotal || 0)}</b><span>Bankroll hiện tại</span><b>${money(A.bank)}</b></div>`,
    [{ label: 'Về sảnh', value: 1, cls: 'go' }]);
  toLobby();
}
async function endTour(msg, payout, place) {
  const T = G.T, tr = T.tour, sess = G.sess;
  G.token = {};
  settleTour(T); // những người còn lại chia nốt giải thưởng
  A.bank += payout; const net = payout - sess.cost;
  A.stats.tourNet += net; if (payout > 0) A.stats.cashes++;
  if (place && payout > 0 && (!A.stats.bestP || place < A.stats.bestP)) { A.stats.bestP = place; A.stats.best = `Hạng ${place}/${tr.entrants}`; }
  A.live = null; save(); saveWorld();
  await modal(place === 1 ? 'Vô địch!' : payout > 0 ? 'Bạn đã vào tiền' : 'Kết thúc giải',
    `<p>${esc(msg)}</p>${payout > 0 ? `<p class="big pos-n">+${money(payout)}</p>` : ''}<div class="kv"><span>Chi phí buy-in${tr.heroEntries > 1 ? ' và re-entry' : ''}</span><b>${money(sess.cost)}</b><span>Lãi/lỗ</span><b class="${net >= 0 ? 'pos-n' : 'neg-n'}">${signed(net, money)}</b><span>Số hand bạn được chia</span><b>${sess.hands}</b><span>Thời gian trong giải</span><b>${dur(T.clock - sess.start)}</b><span>Tổng entries</span><b>${tr.entrants}</b><span>Tổng giải thưởng</span><b>${money(tr.pool)}</b></div>`,
    [{ label: 'Về sảnh', value: 1, cls: 'go' }]);
  toLobby();
}

/* ---------- Vòng lặp mô phỏng ---------- */
function heroIdle() {
  if (!G) return true;
  const T = G.T, h = T.hand, hs = T.heroSeat, p = T.seats[hs];
  if (!p || p.status === 'away') return true;
  if (!h || h.done) return false;
  return !h.inHand[hs] || h.folded[hs] || !h.pid || h.pid[hs] !== p.id;
}
function sleep(ms) {
  const tok = G && G.token;
  return new Promise((res, rej) => {
    let f = SPEED[S.set.speed] || 0.55;
    if (S.set.ff && heroIdle()) f *= 0.3;
    setTimeout(async () => {
      while (G && G.token === tok && G.paused) await new Promise(r => setTimeout(r, 200));
      if (!G || G.token !== tok) rej('abort'); else res();
    }, Math.max(0, ms * f));
  });
}
function applyReq(T) {
  const hero = T.seats[T.heroSeat], r = G.req; if (!r) return; G.req = null;
  if (r.sit) { hero.status = 'away'; hero.awayReason = 'Bạn đang nghỉ'; addLog(T.mode === 'cash' ? 'Bạn đứng dậy nghỉ, chip để lại trên bàn.' : 'Bạn rời ghế, vẫn bị thu blind và bài sẽ tự fold.', 'hero'); }
  if (r.back) {
    hero.awayReason = '';
    if (T.mode === 'tour') { hero.status = 'active'; addLog('Bạn quay lại ghế.', 'hero'); }
    else { hero.status = r.back; addLog(r.back === 'post' ? `Bạn quay lại và post ${money(T.bbAmt)} để vào bài.` : 'Bạn quay lại, chờ tới big blind.', 'hero'); }
  }
  if (r.post && hero.status === 'waitBB') { hero.status = 'post'; addLog(`Bạn post ${money(T.bbAmt)} để vào bài ngay hand tới.`, 'hero'); }
  if (r.topUp) { hero.stack += r.topUp; addLog(`Bạn mua thêm ${money(r.topUp)} chip.`, 'hero'); }
}
async function loop() {
  const tok = G.token, T = G.T;
  try {
    while (G && G.token === tok) {
      applyReq(T);
      (T.mode === 'cash' ? cashBetween(T) : tourBetween(T)).forEach(m => addLog(m.t, m.c));
      render(); renderBar();
      const h = await playHand(T);
      if (!h) { addLog('Bàn chưa đủ người để chia bài, đang chờ thêm khách...', 'floor'); T.clock += 2; render(); await sleep(2200); continue; }
      afterHand(h);
      worldAfterHand(T, h).forEach(m => addLog(m.t, m.c));
      setLive();
      if (T.mode === 'cash') {
        cashAfter(T).forEach(m => addLog(m.t, m.c));
        if (T.seats[T.heroSeat].stack <= 0 && !(await heroBustCash())) return;
      } else {
        const r = tourAfter(T, h);
        r.msgs.forEach(m => addLog(m.t, m.c));
        if (r.hero) { if (!(await heroBustTour(r.hero))) return; }
        else if (r.champion) { if (!T.tour.closed) computePayouts(T.tour); await endTour(`Bạn vô địch ${T.tour.def.name}, vượt qua ${T.tour.entrants - 1} entries khác.`, T.tour.payouts[0], 1); return; }
        G.snap = snapTour(T);
      }
      renderInfo(); setLive(); saveWorld();
      if (G.leave) { await leaveNow(); return; }
      render(); renderBar();
      await sleep(900);
    }
  } catch (e) {
    if (e !== 'abort') { console.error(e); addLog('Lỗi mô phỏng: ' + ((e && e.message) || e), 'err'); }
  }
}
async function heroBustCash() {
  const T = G.T, st = T.stake, hero = T.seats[T.heroSeat], u = T.unit;
  const max = Math.min(st.max, Math.floor(A.bank / u) * u);
  if (max < st.min) {
    await modal('Bạn hết chip', `<p>Bankroll còn ${money(A.bank)}, không đủ mức buy-in tối thiểu ${money(st.min)}.</p>`, [{ label: 'Rời bàn', value: 1, cls: 'go' }]);
    await leaveNow(); return false;
  }
  const p = modal('Bạn hết chip', `<p>Rebuy để ngồi tiếp, hay đứng dậy rời bàn?</p><p class="muted">Bankroll ${money(A.bank)}.</p>${buyRow(st.min, max, u, max)}`,
    [{ label: 'Rời bàn', value: -1 }, { label: 'Rebuy', cls: 'go', read: readBuy(st.min, max, u) }]);
  bindBuy();
  const v = await p;
  if (v === -1) { await leaveNow(); return false; }
  hero.stack = v; G.sess.buyin += v; A.bank -= v; setLive();
  addLog(`Bạn rebuy ${money(v)}.`, 'hero');
  return true;
}
async function heroBustTour(info) {
  const T = G.T, tr = T.tour, def = tr.def, hero = T.seats[T.heroSeat];
  if (info.late) {
    const cost = def.buy + def.fee;
    const v = await modal('Bạn hết chip', `<p>Giải vẫn mở đăng ký muộn đến hết level ${def.late}. Re-entry ${money(cost)} để nhận lại ${fmtChips(def.stack)} chip?</p><p class="muted">Bankroll ${money(A.bank)}.</p>`,
      [{ label: 'Rời giải', value: 0 }, { label: 'Re-entry', value: 1, cls: 'go', disabled: A.bank < cost }]);
    if (v) {
      A.bank -= cost; tr.entrants++; tr.pool += def.buy; tr.heroEntries++; G.sess.cost += cost;
      hero.stack = def.stack; hero.status = 'active';
      addLog(`Bạn re-entry lần ${tr.heroEntries - 1}, nhận ${fmtChips(def.stack)} chip.`, 'hero');
      renderInfo(); setLive(); return true;
    }
    await endTour('Bạn rời giải trong thời gian đăng ký muộn.', 0, 0); return false;
  }
  await endTour(`Bạn bị loại ở hạng ${info.place}/${tr.entrants}.`, info.payout, info.place);
  return false;
}
function heroDecide(L) {
  return new Promise(res => {
    if (G.leave) { res({ type: L.canCheck ? 'check' : 'fold' }); return; }
    if (G.preCF) { G.preCF = false; res({ type: L.canCheck ? 'check' : 'fold' }); return; }
    G.pending = { L, res };
    renderBar(true); render();
  });
}
function heroAct(a) { const p = G && G.pending; if (!p) return; G.pending = null; p.res(a); renderBar(true); }
function onEmit(kind, text, cls) {
  if (!G) return;
  const T = G.T, h = T.hand;
  if (kind === 'start') {
    h.pid = T.seats.map(p => p ? p.id : null); G.preCF = false;
    addLog(`${hhmm(T.clock)} · ${text}`, 'hand'); h.lines.push(text);
  } else if (text) { addLog(text, cls || kind); if (h) h.lines.push(text); }
  if (kind === 'deal' && h.inHand[T.heroSeat]) {
    const t = `Bạn nhận ${h.hole[T.heroSeat].map(cardText).join(' ')} · vị trí ${h.pos[T.heroSeat]}`;
    addLog(t, 'hero'); h.lines.push(t);
  }
  render();
  if (kind === 'turn' || kind === 'end' || kind === 'start' || kind === 'deal' || kind === 'act') renderBar();
  const hero = T.seats[T.heroSeat];
  if (hero && hero.stack !== G.liveStack) setLive(); // chip của bạn vừa đổi: ghi lại ngay
  try { sfxFor(kind, T, h); } catch (e) { }
}
// Tiếng cho từng việc trên bàn. Khi đang tua rất nhanh chỉ giữ tiếng của bạn và tiếng thắng pot cho đỡ ồn
function sfxFor(kind, T, h) {
  if (!h) return;
  const hs = T.heroSeat, mine = !!(h.inHand[hs] && h.pid && T.seats[hs] && h.pid[hs] === T.seats[hs].id);
  const fast = (SPEED[S.set.speed] || 0.55) * (S.set.ff && heroIdle() ? 0.3 : 1) < 0.1;
  if (kind === 'turn') { if (mine && h.toAct === hs && !G.preCF && !G.leave) SND.play('turn'); return; }
  if (kind === 'win') { SND.play(mine && h.won && h.won[hs] > 0 ? 'heroWin' : 'win'); return; }
  if (kind === 'act') {
    const x = h.acts && h.acts[h.acts.length - 1];
    if (!x || (fast && x.s !== hs)) return;
    SND.play(x.allin ? 'allin' : x.t === 'raise' ? 'bet' : x.t);
    return;
  }
  if (fast) return;
  if (kind === 'start') SND.play('shuffle');
  else if (kind === 'deal') SND.play('deal', (h.dealt ? h.dealt.length : 6) * 2);
  else if (kind === 'street') SND.play('flip', h.street === 1 ? 3 : 1);
  else if (kind === 'post') SND.play('post');
  else if (kind === 'collect') SND.play('collect');
}
function afterHand(h) {
  const T = G.T, hs = T.heroSeat, hero = T.seats[hs];
  if (!(h.inHand[hs] && h.pid && hero && h.pid[hs] === hero.id)) return;
  const net = hero.stack - h.start[hs], s = G.sess;
  s.hands++; if (h.vpip[hs]) s.vpip++; if (h.pfr[hs]) s.pfr++;
  if (net > s.big) s.big = net;
  if (T.mode === 'cash') A.stats.hands++;
  let res;
  if (h.heroFold !== undefined) res = 'Fold ' + ['preflop', 'ở flop', 'ở turn', 'ở river'][h.heroFold];
  else if (h.sc && h.sc[hs] >= 0) res = (h.won[hs] > 0 ? 'Thắng' : 'Thua') + ' khi lật bài · ' + handName(h.sc[hs]);
  else res = h.won[hs] > 0 ? 'Thắng, đối thủ bỏ bài' : 'Thua';
  try { coachRecord(A, T, h, res, T.mode === 'cash' ? `${T.casino.name} ${stakeLabel(T.stake)}` : T.tour.def.name); } catch (e) { console.error(e); }
  save(); renderAna();
  G.hist.unshift({ no: h.no, pos: h.pos[hs], cards: h.hole[hs].slice(), board: h.board.slice(), net, res, lines: h.lines.slice() });
  if (G.hist.length > 150) G.hist.pop();
  renderHist();
}

/* ---------- Vẽ bàn ---------- */
// Số liệu bạn đã quan sát về một người, cộng dồn qua mọi lần ngồi chung
function hudText(p) {
  const d = HUD && p.pid ? HUD[p.pid] : null;
  return d && d.h ? `${d.h.toLocaleString('en-US')} hand qua ${d.m} lần gặp · VPIP ${pc(d.v, d.h)} · PFR ${pc(d.p, d.h)}` : `${p.hands || 0} hand · VPIP ${pc(p.vpipN, p.hands)} · PFR ${pc(p.pfrN, p.hands)}`;
}
$('seats').addEventListener('click', e => {
  const el = e.target.closest('[data-s]'); if (!el || !G || modalOpen) return;
  const p = G.T.seats[+el.dataset.s]; if (p && !p.isHero) showProfile(p.pid, p);
});
function slotXY(k, tall, kind) {
  const a = (90 + k * 40) * Math.PI / 180 + (kind === 'btn' ? 0.3 : 0);
  const R = { seat: tall ? [40, 42] : [45, 41], bet: tall ? [24, 25] : [29, 24], btn: tall ? [30, 31] : [34, 30] }[kind];
  const ry = kind === 'bet' && k === 0 ? R[1] * 0.5 : R[1];
  return [50 + R[0] * Math.cos(a), 50 + ry * Math.sin(a)];
}
function seatHTML(T, h, s, k, tall) {
  const [x, y] = slotXY(k, tall, 'seat'), top = y < 46, p = T.seats[s];
  const pos = `left:${x.toFixed(2)}%;top:${y.toFixed(2)}%`;
  if (!p) return `<div class="seat empty${top ? ' top' : ''}" style="${pos}"><div class="hole"></div><div class="plate"><span class="nm">Ghế ${s + 1}</span><span class="stk muted">trống</span></div><div class="note"></div></div>`;
  const inH = !!(h && h.inHand[s] && h.pid && h.pid[s] === p.id);
  const fold = inH && h.folded[s], act = inH && h.toAct === s && !h.done;
  let cards = '';
  if (inH && h.hole[s]) {
    if (p.isHero) cards = h.hole[s].map(c => cardHTML(c, fold ? 'dim' : '')).join('');
    else if (h.shown[s]) cards = h.hole[s].map(c => cardHTML(c)).join('');
    else if (!fold && !h.mucked[s]) cards = BACK + BACK;
  }
  let note = '';
  if (p.status === 'away') note = p.awayReason || 'Vắng mặt';
  else if (!inH && p.status === 'waitBB') note = 'Chờ big blind';
  else if (!inH && p.status === 'post') note = 'Sẽ post vào bài';
  else if (inH && h.last[s]) note = h.last[s];
  if (inH && h.allIn[s] && !fold && !h.done) note = 'All-in';
  const eq = inH && h.eqs && h.eqs[s] !== undefined && !fold ? `<span class="eq">${Math.round(h.eqs[s] * 100)}%</span>` : '';
  const won = inH && h.done && h.won && h.won[s] > 0 ? `<span class="won">+${T.fmt(h.won[s])}</span>` : '';
  const ps = inH && h.pos[s] && !h.done ? `<span class="pos">${h.pos[s]}</span>` : '';
  const tip = p.isHero ? 'Bạn' : `${p.name} · ${hudText(p)} · bấm để xem hồ sơ`;
  const cl = ['seat', p.isHero && 'hero', top && 'top', fold && 'fold', act && 'act', p.status === 'away' && 'away', h && !h.done && !inH && 'out', won && 'winner'].filter(Boolean).join(' ');
  return `<div class="${cl}" style="${pos}" title="${esc(tip)}"${p.isHero ? '' : ` data-s="${s}"`}><div class="hole">${cards}</div><div class="plate"><span class="ava" style="background:${p.color}">${esc(initials(p.name))}</span><span class="nm">${esc(p.name)}</span><span class="stk">${T.fmt(p.stack)}</span>${ps}</div><div class="note">${esc(note)}${eq}${won}</div></div>`;
}
function render() {
  if (!G) return;
  const tb = $('table'), T = G.T, h = T.hand, tall = tb.clientHeight > tb.clientWidth * 0.8; // bàn dựng đứng (điện thoại) hay nằm ngang
  let html = '';
  for (let s = 0; s < 9; s++) html += seatHTML(T, h, s, (s - T.heroSeat + 9) % 9, tall);
  if (h && !h.done) for (let s = 0; s < 9; s++) if (h.bet[s] > 0 && T.seats[s]) {
    const [x, y] = slotXY((s - T.heroSeat + 9) % 9, tall, 'bet'), r = h.bet[s] / h.bbAmt;
    html += `<div class="betchip${r >= 20 ? ' c4' : r >= 8 ? ' c3' : r >= 3 ? ' c2' : ''}" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%"><i></i>${T.fmt(h.bet[s])}</div>`;
  }
  if (T.button >= 0) { const [x, y] = slotXY((T.button - T.heroSeat + 9) % 9, tall, 'btn'); html += `<div class="dbtn" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%">D</div>`; }
  $('seats').innerHTML = html;
  const b = h ? h.board : [], prev = G.boardN;
  $('board').innerHTML = [0, 1, 2, 3, 4].map(i => b[i] !== undefined ? cardHTML(b[i], i >= prev ? 'new' : '') : '<div class="card slot"></div>').join('');
  G.boardN = b.length;
  let pot = '';
  if (h) {
    if (h.done && h.pots && h.pots.filter(p => p.amt > 0).length > 1) pot = h.pots.filter(p => p.amt > 0).map((p, i) => (i ? 'Side ' : 'Main ') + T.fmt(p.amt)).join(' · ');
    else pot = 'Pot ' + T.fmt(potTotal(h));
  }
  $('pot').textContent = pot;
  $('feltText').textContent = `${T.casino.name} · ${T.mode === 'cash' ? 'NLH ' + stakeLabel(T.stake) : T.tour.def.name} · Dealer ${T.dealer}`;
  renderHead();
}
function renderHead() {
  const T = G.T, hero = T.seats[T.heroSeat], P = [];
  P.push(hhmm(T.clock));
  if (T.mode === 'cash') {
    const occ = T.seats.filter(Boolean).length, net = hero.stack - G.sess.buyin;
    P.push(`Bàn ${T.tableNo}`, `Hand #${T.handNo}`, `${occ}/9 ghế`);
    if (T.waitlist) P.push(`Danh sách chờ: ${T.waitlist}`);
    P.push(`Stack <b>${money(hero.stack)}</b>`, `Phiên <b class="${net >= 0 ? 'pos-n' : 'neg-n'}">${signed(net, money)}</b>`);
  } else {
    const tr = T.tour, L = tr.levels[tr.li], R = tourRemaining(T), all = allStacks(T);
    const tot = all.reduce((a, x) => a + x.stack, 0), rank = all.findIndex(x => x.hero) + 1;
    const left = Math.max(0, Math.ceil(tr.levelStart + tr.def.lvl - T.clock));
    P.push(`Level ${tr.li + 1}: <b>${fmtChips(L.sb)}/${fmtChips(L.bb)}</b>${L.ante ? ' ante ' + fmtChips(L.ante) : ''}`, `Lên level sau ${left} phút`, `Còn <b>${R}</b>/${tr.entrants}`, `TB ${fmtChips(R ? tot / R : 0)}`);
    if (rank) P.push(`Hạng <b>${rank}</b>`);
    P.push(tr.sng ? 'Sit & Go' : `Bàn ${T.tableNo}`, tr.closed ? `Trả thưởng ${tr.paid} người` : 'Đang mở đăng ký muộn');
  }
  $('gInfo').innerHTML = P.map(x => `<span class="pill">${x}</span>`).join('');
}

/* ---------- Thanh hành động ---------- */
function raiseLabel(T, L, v) { return v >= L.maxTo ? `All-in ${T.fmt(L.maxTo)}` : `${L.cur === 0 ? 'Bet' : 'Raise lên'} ${T.fmt(v)}`; }
function raisePresets(T, L) {
  const h = T.hand, out = [];
  const add = (n, v) => { v = clamp(roundAmt(T, v), L.minTo, L.maxTo); if (!out.some(o => o[1] === v)) out.push([n, v]); };
  add('Min', L.minTo);
  if (h.street === 0 && h.raiseCount === 0) { const b = h.preBB; add('3 BB', b * 3 + h.limpers * b); add('4 BB', b * 4 + h.limpers * b); add('5 BB', b * 5 + h.limpers * b); }
  else if (h.street === 0) { add('3x', L.cur * 3); add('4x', L.cur * 4); }
  else { const p = L.pot + L.toCall; add('½ pot', L.cur + p * 0.5); add('¾ pot', L.cur + p * 0.75); add('Pot', L.cur + p); }
  add('All-in', L.maxTo);
  return out;
}
function defaultRaise(T, L) {
  const h = T.hand;
  const v = h.street === 0 ? (h.raiseCount === 0 ? h.preBB * 3 + h.limpers * h.preBB : L.cur * 3) : L.cur + (L.pot + L.toCall) * 0.6;
  return clamp(roundAmt(T, v), L.minTo, L.maxTo);
}
function renderBar(force) {
  if (!G) return;
  const T = G.T, h = T.hand, hs = T.heroSeat, hero = T.seats[hs], bar = $('actionBar');
  const inHand = h && !h.done && h.inHand[hs] && h.pid && h.pid[hs] === hero.id && !h.folded[hs];
  let key;
  if (G.pending) key = 'P' + h.no + '-' + h.actions;
  else if (inHand && !h.allIn[hs]) key = 'W' + h.toAct + G.preCF + (G.leave ? 1 : 0) + (h.hole[hs] ? 'c' : '');
  else key = 'I' + hero.status + T.heroStraddle + JSON.stringify(G.req) + (G.leave ? 1 : 0) + (inHand ? 'a' : '') + (h && !h.done ? 'h' : '') + Math.floor(hero.stack / 50);
  if (!force && key === G.barKey) return;
  G.barKey = key;
  if (G.pending) { bar.innerHTML = pendingHTML(); bindPending(); return; }
  const f = T.fmt;
  if (key[0] === 'W') {
    bar.innerHTML = `<div class="abtns"><span class="ainfo">Bạn${h.hole[hs] ? ': <b>' + h.hole[hs].map(cardText).join(' ') + '</b>' : ''} · ${h.pos[hs]} · đang chờ <b>${h.toAct >= 0 ? esc(T.seats[h.toAct].name) : '...'}</b>${G.leave ? ' · sẽ rời bàn sau hand này' : ''}</span><label class="chk"><input type="checkbox" id="preCF"${G.preCF ? ' checked' : ''}> Check/Fold khi tới lượt</label></div>`;
    $('preCF').onchange = e => { G.preCF = e.target.checked; };
    return;
  }
  const r = G.req || {}, B = [];
  let msg;
  if (inHand && h.allIn[hs]) msg = 'Bạn đã all-in, chờ chia nốt bài.';
  else if (hero.status === 'away') msg = T.mode === 'cash' ? 'Bạn đang nghỉ. Ghế vẫn giữ, bạn không được chia bài.' : 'Bạn đang rời ghế: vẫn bị thu blind và bài tự fold.';
  else if (hero.status === 'waitBB') msg = 'Bạn đang chờ tới lượt big blind để được chia bài.';
  else if (hero.status === 'post') msg = `Bạn sẽ post ${f(T.bbAmt)} và vào bài ở hand tới.`;
  else if (h && !h.done && h.inHand[hs]) msg = 'Bạn đã bỏ bài. Hand vẫn tiếp tục giữa những người còn lại.';
  else msg = 'Chờ hand mới.';
  if (G.leave) msg += ' Bạn sẽ rời bàn khi hand này kết thúc.';
  if (r.sit) { msg += ' Bạn sẽ đứng dậy nghỉ từ hand tới.'; B.push(`<button data-do="unsit">Huỷ nghỉ</button>`); }
  else if (r.back) msg += ' Bạn sẽ quay lại từ hand tới.';
  else if (hero.status === 'away') {
    if (T.mode === 'cash') B.push(`<button data-do="backWait">Quay lại, chờ BB</button>`, `<button data-do="backPost" class="go">Quay lại và post ${f(T.bbAmt)}</button>`);
    else B.push(`<button data-do="back" class="go">Quay lại bàn</button>`);
  } else {
    if (T.mode === 'cash' && hero.status === 'waitBB' && !r.post) B.push(`<button data-do="post" class="go">Post BB ${f(T.bbAmt)} vào ngay</button>`);
    B.push(`<button data-do="sit">${T.mode === 'cash' ? 'Đứng dậy nghỉ' : 'Rời ghế một lúc'}</button>`);
  }
  if (T.mode === 'cash') {
    if (hero.stack + (r.topUp || 0) < T.stake.max) B.push(`<button data-do="topup">Mua thêm chip</button>`);
    if (T.straddleOK) B.push(`<label class="chk"><input type="checkbox" id="optStr"${T.heroStraddle ? ' checked' : ''}> Straddle ${f(T.bbAmt * 2)} khi ở UTG</label>`);
  }
  B.push(`<label class="chk"><input type="checkbox" id="optShow"${T.heroShowAll ? ' checked' : ''}> Luôn lật bài khi showdown</label>`);
  bar.innerHTML = `<div class="ainfo">${msg}</div><div class="abtns">${B.join('')}</div>`;
  const os = $('optStr'); if (os) os.onchange = e => { T.heroStraddle = e.target.checked; };
  $('optShow').onchange = e => { T.heroShowAll = e.target.checked; };
}
function pendingHTML() {
  const T = G.T, h = T.hand, L = G.pending.L, hs = T.heroSeat, hero = T.seats[hs], f = T.fmt;
  const callLbl = L.toCall === 0 ? 'Check' : (L.toCall >= hero.stack ? `Call all-in ${f(L.toCall)}` : `Call ${f(L.toCall)}`);
  const info = L.toCall > 0
    ? `Cần <b>${f(L.toCall)}</b> để theo · pot <b>${f(L.pot)}</b> · pot odds <b>${Math.round(100 * L.toCall / (L.pot + L.toCall))}%</b>`
    : `Pot <b>${f(L.pot)}</b> · bạn được check`;
  let raise = '';
  if (L.canRaise) {
    const def = defaultRaise(T, L);
    raise = `<div class="rbox"><div class="presets">${raisePresets(T, L).map(p => `<button data-amt="${p[1]}" aria-pressed="false">${p[0]}</button>`).join('')}</div><div class="rrow"><input type="range" id="rR" min="${L.minTo}" max="${L.maxTo}" step="${T.unit}" value="${def}" aria-label="Mức raise"><input type="number" id="rN" min="${L.minTo}" max="${L.maxTo}" step="${T.unit}" value="${def}" aria-label="Raise lên"></div><button class="raise" id="aRaise">${raiseLabel(T, L, def)}</button></div>`;
  }
  return `<div class="ainfo">Tới lượt bạn · <b>${h.hole[hs].map(cardText).join(' ')}</b> · ${h.pos[hs]} · stack ${f(hero.stack)}<br>${info}</div><div class="abtns pend"><button class="fold" id="aFold">Fold</button><button class="call" id="aCall">${callLbl}</button>${raise}</div><div class="keys">Phím tắt: F fold · C check/call · R hoặc Enter raise</div>`;
}
function bindPending() {
  const L = G.pending.L, T = G.T;
  $('aFold').onclick = () => heroAct({ type: 'fold' });
  $('aCall').onclick = () => heroAct({ type: L.toCall === 0 ? 'check' : 'call' });
  if (!L.canRaise) return;
  const r = $('rR'), n = $('rN'), b = $('aRaise');
  const P = [...document.querySelectorAll('#actionBar .presets button')];
  let picked = null; // nút raise nhanh đang chọn, bỏ chọn khi kéo thanh trượt hoặc gõ số khác
  const mark = x => { picked = x; P.forEach(p => { const on = p === x; p.classList.toggle('on', on); p.setAttribute('aria-pressed', on); }); };
  const upd = v => {
    b.textContent = raiseLabel(T, L, clamp(v || L.minTo, L.minTo, L.maxTo));
    if (picked && +picked.dataset.amt !== v) mark(null);
  };
  r.oninput = () => { n.value = r.value; upd(+r.value); };
  n.oninput = () => { r.value = n.value; upd(+n.value); };
  P.forEach(x => x.onclick = () => { r.value = n.value = x.dataset.amt; mark(x); upd(+x.dataset.amt); });
  b.onclick = () => heroAct({ type: 'raise', to: clamp(Math.round(+n.value || L.minTo), L.minTo, L.maxTo) });
}
$('actionBar').addEventListener('click', async e => {
  const b = e.target.closest('[data-do]'); if (!b || !G) return;
  const T = G.T, d = b.dataset.do;
  const req = o => { G.req = Object.assign(G.req || {}, o); renderBar(true); };
  if (d === 'sit') req({ sit: true, back: null });
  else if (d === 'unsit') { if (G.req) delete G.req.sit; renderBar(true); }
  else if (d === 'backWait') req({ back: 'waitBB', sit: false });
  else if (d === 'backPost') req({ back: 'post', sit: false });
  else if (d === 'back') req({ back: 'active', sit: false });
  else if (d === 'post') req({ post: true });
  else if (d === 'topup') {
    const hero = T.seats[T.heroSeat], st = T.stake, u = T.unit;
    const room = st.max - hero.stack - ((G.req && G.req.topUp) || 0);
    const max = Math.min(room, Math.floor(A.bank / u) * u);
    if (max < u) { await modal('Không mua thêm được', `<p>Stack đã gần mức tối đa ${money(st.max)} hoặc bankroll không đủ.</p>`, [{ label: 'Đóng', value: 0 }]); return; }
    const p = modal('Mua thêm chip', `<p>Chip được thêm vào trước hand kế tiếp. Tối đa trên bàn ${money(st.max)}.</p><p class="muted">Bankroll ${money(A.bank)}.</p>${buyRow(u, max, u, max)}`, [{ label: 'Huỷ', value: 0 }, { label: 'Mua', cls: 'go', read: readBuy(u, max, u) }]);
    bindBuy();
    const v = await p;
    if (v && G) { A.bank -= v; G.sess.buyin += v; req({ topUp: ((G.req && G.req.topUp) || 0) + v }); setLive(); }
  }
});
document.addEventListener('keydown', e => {
  if (!G || !G.pending || modalOpen) return;
  const t = e.target;
  if (t && t.tagName === 'INPUT' && t.type === 'number' && e.key !== 'Enter') return;
  const k = e.key.toLowerCase();
  if (k === 'f') { e.preventDefault(); $('aFold').click(); }
  else if (k === 'c') { e.preventDefault(); $('aCall').click(); }
  else if (k === 'r' || e.key === 'Enter') { const b = $('aRaise'); if (b) { e.preventDefault(); b.click(); } }
});

/* ---------- Nhật ký, lịch sử, thông tin ---------- */
function addLog(t, c) {
  const L = $('log'), box = L.parentElement;
  const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 40;
  const d = document.createElement('div'); d.className = c || ''; d.textContent = t;
  L.appendChild(d);
  while (L.childNodes.length > 600) L.removeChild(L.firstChild);
  if (atBottom) box.scrollTop = box.scrollHeight;
}
function renderHist() {
  if (!G) return;
  const T = G.T;
  $('hist').innerHTML = G.hist.length ? G.hist.map((r, i) => `<div class="hrow"><button data-h="${i}" aria-expanded="false"><span>#${r.no} · ${esc(r.pos || '')} <span class="mc">${r.cards.map(c => cardHTML(c)).join('')}</span> ${r.board.length ? '<span class="muted">' + r.board.map(cardText).join(' ') + '</span>' : ''}<br><span class="muted">${esc(r.res)}</span></span><span class="net ${r.net > 0 ? 'pos-n' : r.net < 0 ? 'neg-n' : ''}">${signed(r.net, T.fmt)}</span></button><div class="hdet hidden">${r.lines.map(l => `<div>${esc(l)}</div>`).join('')}</div></div>`).join('')
    : '<p class="muted">Chưa có hand nào được chia cho bạn.</p>';
}
$('hist').addEventListener('click', e => {
  const b = e.target.closest('[data-h]'); if (!b) return;
  const d = b.nextElementSibling; d.classList.toggle('hidden');
  b.setAttribute('aria-expanded', String(!d.classList.contains('hidden')));
});
function kv(rows) { return `<div class="kv">${rows.map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join('')}</div>`; }
function renderInfo() {
  if (!G || $('tab-info').classList.contains('hidden')) return;
  const T = G.T, hero = T.seats[T.heroSeat], s = G.sess;
  let html = '';
  if (T.mode === 'cash') {
    const net = hero.stack - s.buyin, bb100 = s.hands ? (net / T.bbAmt) / s.hands * 100 : 0;
    html += `<h3>Phiên của bạn</h3>` + kv([
      ['Thời gian ngồi', dur(T.clock - s.start)], ['Hand được chia', s.hands], ['VPIP / PFR', `${pc(s.vpip, s.hands)} / ${pc(s.pfr, s.hands)}`],
      ['Tổng mua chip', money(s.buyin)], ['Lãi/lỗ', `<span class="${net >= 0 ? 'pos-n' : 'neg-n'}">${signed(net, money)}</span>`],
      ['BB/100 hand', s.hands ? bb100.toFixed(1) : '–'], ['Pot thắng lớn nhất', s.big > 0 ? money(s.big) : '–']]);
    html += `<h3>Bàn ${T.tableNo}</h3>` + kv([
      ['Blind', stakeLabel(T.stake)], ['Buy-in', `${money(T.stake.min)}–${money(T.stake.max)}`],
      ['Rake', `${Math.round(T.rakePct * 100)}%, tối đa ${money(T.rakeCap)}, không flop không thu`], ['Straddle', T.straddleOK ? `UTG ${money(T.bbAmt * 2)}` : 'Không'],
      ['Rake đã thu từ bàn', money(T.rakeTotal || 0)], ['Dealer', esc(T.dealer)]]);
  } else {
    const tr = T.tour, R = tourRemaining(T), all = allStacks(T), tot = all.reduce((a, x) => a + x.stack, 0), L = tr.levels[tr.li];
    html += `<h3>${esc(tr.def.name)}</h3>` + kv([
      ['Entries', `${tr.entrants}${tr.reentries + tr.heroEntries - 1 ? ` (gồm ${tr.reentries + tr.heroEntries - 1} re-entry)` : ''}`], ['Còn lại', R],
      ['Tổng giải thưởng', money(tr.pool)], ['Số người có thưởng', tr.closed ? tr.paid : 'chốt khi đóng đăng ký'],
      ['Blind hiện tại', `${fmtChips(L.sb)}/${fmtChips(L.bb)}${L.ante ? ', ante ' + fmtChips(L.ante) : ''}`], ['Stack trung bình', fmtChips(R ? tot / R : 0)],
      ['Hand bạn đã chơi', s.hands], ['VPIP / PFR', `${pc(s.vpip, s.hands)} / ${pc(s.pfr, s.hands)}`]]);
    if (tr.closed) html += `<h3>Giải thưởng</h3><div class="rows">${tr.payouts.map((p, i) => `<div class="${R <= i + 1 ? '' : ''}"><span>${i + 1}</span><span>${i === 0 ? 'Vô địch' : 'Hạng ' + (i + 1)}</span><b>${money(p)}</b></div>`).join('')}</div>`;
    const rank = all.findIndex(x => x.hero);
    html += `<h3>Bảng chip</h3><div class="rows">${all.slice(0, 10).map((x, i) => `<div class="${x.hero ? 'me' : ''}"><span>${i + 1}</span><span>${esc(x.name)}${x.here && !x.hero ? ' · bàn bạn' : ''}</span><b>${fmtChips(x.stack)}</b></div>`).join('')}${rank >= 10 ? `<div class="me"><span>${rank + 1}</span><span>Bạn</span><b>${fmtChips(all[rank].stack)}</b></div>` : ''}</div>`;
    html += `<h3>Cấu trúc blind</h3><div class="rows">${tr.levels.slice(Math.max(0, tr.li - 1), tr.li + 6).map((l, j) => { const i = Math.max(0, tr.li - 1) + j; return `<div class="${i === tr.li ? 'cur' : ''}"><span>${i + 1}</span><span>${fmtChips(l.sb)}/${fmtChips(l.bb)}${l.ante ? ' · ante ' + fmtChips(l.ante) : ''}</span><b>${tr.def.lvl}'</b></div>`; }).join('')}</div>`;
  }
  html += `<h3>Người trên bàn</h3><div class="rows">${T.seats.map((p, i) => p ? `<div class="${p.isHero ? 'me' : ''}"><span>Ghế ${i + 1}</span><span>${esc(p.name)}${p.isHero ? '' : ` · ${hudText(p)}`}</span><b>${T.fmt(p.stack)}</b></div>` : '').join('')}</div><p class="muted">VPIP: tỷ lệ hand tự nguyện bỏ tiền vào pot. PFR: tỷ lệ raise trước flop. Số liệu cộng dồn qua mọi lần bạn ngồi chung với người đó. Bấm vào ghế của ai để xem hồ sơ người đó.</p>`;
  $('info').innerHTML = html;
}
function showTab(t) {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  ['log', 'hist', 'info', 'ana'].forEach(x => $('tab-' + x).classList.toggle('hidden', x !== t));
  if (t === 'info') renderInfo();
  if (t === 'ana') renderAna();
  if (t === 'log') { const box = $('tab-log'); box.scrollTop = box.scrollHeight; }
}
document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });
// Tab Phân tích: vẽ lại sau mỗi hand, giữ nguyên phần giải thích đang mở
function renderAna() {
  if (!G || !A || $('tab-ana').classList.contains('hidden')) return;
  const g = $('ana').querySelector('details'), open = !!(g && g.open);
  $('ana').innerHTML = coachHTML(A.ana, null);
  if (open) $('ana').querySelector('details').open = true;
}
$('btnAna').addEventListener('click', () => { if (A) modal('Phân tích lối chơi', coachHTML(A.ana, A.name), [{ label: 'Đóng', value: 1, cls: 'go' }], true); });

/* ---------- Âm thanh ---------- */
function applySnd() {
  SND.set({ music: S.set.music, sfx: S.set.sfx, mvol: S.set.mvol, svol: S.set.svol });
  const off = !S.set.music && !S.set.sfx;
  document.querySelectorAll('.snd').forEach(b => { b.classList.toggle('off', off); b.setAttribute('aria-label', off ? 'Âm thanh đang tắt' : 'Âm thanh'); });
}
// Trình duyệt chỉ cho phát tiếng sau khi bạn chạm hoặc bấm vào trang
['pointerdown', 'touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, () => SND.unlock(), { capture: true, passive: true }));
async function soundDialog() {
  if (!SND.supported) { await modal('Âm thanh', '<p>Trình duyệt này không phát được âm thanh của game.</p>', [{ label: 'Đóng', value: 1, cls: 'go' }]); return; }
  const v = S.set, p = modal('Âm thanh', `<div class="sndset">
    <label class="chk"><input type="checkbox" id="sMusic"${v.music ? ' checked' : ''}> Nhạc nền</label>
    <input type="range" id="sMVol" min="0" max="1" step="0.05" value="${v.mvol}" aria-label="Âm lượng nhạc nền">
    <label class="chk"><input type="checkbox" id="sSfx"${v.sfx ? ' checked' : ''}> Tiếng chia bài, cược, thắng pot</label>
    <input type="range" id="sSVol" min="0" max="1" step="0.05" value="${v.svol}" aria-label="Âm lượng tiếng trên bàn">
    <p class="fine">Nhạc và tiếng đều do game tự tạo, không cần mạng. Trên iPhone, nếu đang gạt nút im lặng thì sẽ không nghe tiếng.</p></div>`,
    [{ label: 'Xong', value: 1, cls: 'go' }]);
  const upd = () => { if (!$('sMusic')) return; v.music = $('sMusic').checked; v.sfx = $('sSfx').checked; v.mvol = +$('sMVol').value; v.svol = +$('sSVol').value; applySnd(); };
  ['sMusic', 'sSfx', 'sMVol', 'sSVol'].forEach(id => { $(id).addEventListener('input', upd); $(id).addEventListener('change', upd); });
  $('sSVol').addEventListener('change', () => SND.play('call'));
  await p; save();
}
document.querySelectorAll('.snd').forEach(b => b.addEventListener('click', soundDialog));

/* ---------- Điều khiển đầu trang ---------- */
$('speed').addEventListener('change', e => { S.set.speed = e.target.value; save(); });
$('ffFold').addEventListener('change', e => { S.set.ff = e.target.checked; save(); });
$('btnPause').addEventListener('click', () => { if (!G) return; G.paused = !G.paused; $('btnPause').textContent = G.paused ? 'Tiếp tục' : 'Tạm dừng'; });
$('btnLeave').addEventListener('click', async () => {
  if (!G) return;
  const T = G.T;
  if (T.mode === 'cash') {
    if (!heroIdle() && T.hand && !T.hand.done) {
      const v = await modal('Rời bàn?', '<p>Bạn đang trong hand. Bạn sẽ bỏ bài khi tới lượt và rời bàn ngay khi hand kết thúc.</p>', [{ label: 'Ở lại', value: 0 }, { label: 'Rời sau hand này', value: 1, cls: 'go' }]);
      if (v && G) { G.leave = true; if (G.pending) heroAct({ type: G.pending.L.canCheck ? 'check' : 'fold' }); renderBar(true); }
      return;
    }
    await leaveNow();
  } else {
    const v = await modal('Bỏ giải?', '<p>Nếu rời bây giờ, bạn bỏ cuộc, chip bị loại khỏi giải và không nhận thưởng.</p>', [{ label: 'Tiếp tục chơi', value: 0 }, { label: 'Bỏ giải', value: 1, cls: 'go' }]);
    if (v && G) { G.token = {}; await endTour(`Bạn bỏ giải khi còn ${tourRemaining(T)} người.`, 0, 0); }
  }
});
const tableObserver = new ResizeObserver(() => { if (G) render(); });
tableObserver.observe($('table'));

/* ---------- Khởi động ---------- */
// Quay lại giải đang chơi dở: khôi phục trạng thái sau hand cuối cùng đã xong
async function resumeTour(L) {
  let T = null;
  try { T = restoreTour(L.snap); } catch (e) { }
  if (!T) {
    const cost = (L.sess && L.sess.cost) || 0;
    A.bank += cost; A.live = null; save();
    await modal('Không mở lại được giải', `<p>Dữ liệu giải bị lỗi nên không chơi tiếp được. Buy-in ${money(cost)} được hoàn lại.</p>`, [{ label: 'Đóng', value: 1, cls: 'go' }]);
    showLobby(); return;
  }
  const hs = T.heroSeat, hero = T.seats[hs];
  beginGame(T, L.sess || {});
  G.snap = L.snap;
  addLog(`${hhmm(T.clock)} · Bạn quay lại ${T.tour.def.name}, bàn ${T.tableNo}, ghế ${hs + 1}.`, 'level');
  if (L.mid && L.mid.no === T.handNo + 1 && hero.stack > L.mid.behind) {
    const lost = hero.stack - L.mid.behind, opp = [];
    for (let s = 0; s < 9; s++) if (s !== hs && T.seats[s] && T.seats[s].stack > 0) opp.push(s);
    hero.stack = L.mid.behind;
    if (opp.length) { const w = pick(opp); T.seats[w].stack += lost; addLog(`Hand bạn bỏ dở được tính là bỏ bài: ${fmtChips(lost)} chip bạn đã bỏ vào pot thuộc về ${T.seats[w].name}.`, 'floor'); }
    G.snap = snapTour(T);
  }
  setLive(); render(); renderBar(true); renderInfo();
  if (hero.stack <= 0) {
    const tr = T.tour;
    if (!tr.closed) { await endTour('Bạn hết chip và rời giải trong thời gian đăng ký muộn.', 0, 0); return; }
    const place = tourRemaining(T) + 1, payout = place <= tr.paid ? tr.payouts[place - 1] : 0;
    await endTour(`Bạn bị loại ở hạng ${place}/${tr.entrants}.`, payout, place); return;
  }
  loop();
}
async function boot(d) {
  loadAll(d || {});
  applySnd();
  setSyncNote('local');
  // Chờ dữ liệu trên tài khoản Claude (tối đa 9 giây) để không chơi nhầm bản cũ của máy này
  await Promise.race([initSync(), new Promise(r => setTimeout(r, 9000))]);
  const a = S.accounts.find(x => x.id === S.cur && !x.busted);
  if (!a) { showAccounts(); return; }
  useAccount(a);
  const L = a.live;
  if (!L) { showLobby(); checkBust(); return; }
  showLobby();
  if (L.type === 'tour' && L.snap) {
    await modal('Giải đang chơi dở', `<p>Lần trước bạn rời đi khi đang chơi ${esc(L.where || '')}. Giải vẫn chạy và ghế của bạn vẫn giữ.</p>${L.mid ? '<p class="muted">Hand đang chơi dở lúc đó được tính là bạn bỏ bài: chip đã bỏ vào pot thuộc về người khác.</p>' : ''}`, [{ label: 'Quay lại giải', value: 1, cls: 'go' }]);
    resumeTour(L); return;
  }
  const chips = L.chips || 0;
  a.bank += chips; a.stats.net += chips - (L.buyin || chips); a.stats.sessions++;
  refundAIs(L.ais); a.live = null; save(); saveWorld();
  renderLobby();
  await modal('Phiên trước bị ngắt', `<p>Trang bị đóng khi bạn đang chơi ${esc(L.where || '')}. Chip còn trên bàn ${money(chips)} đã được đổi về bankroll.</p><p class="muted">Nếu lúc đó bạn đang trong hand, chip đã bỏ vào pot coi như mất, giống rời bàn giữa chừng.</p>`, [{ label: 'Đã hiểu', value: 1, cls: 'go' }]);
  checkBust();
}
if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => Object.assign({}, S, { world: WORLD }));
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(boot);
else boot((window.claude && window.claude.hot && window.claude.hot.data) || {});
}
