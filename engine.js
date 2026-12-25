'use strict';
/* Poker engine: bộ bài, đánh giá tay, luật cược No-Limit Hold'em, AI đối thủ.
   Không phụ thuộc DOM: giao diện nối vào qua T.emit, T.wait, T.heroDecide, T.fmt. */

const RANKS = '23456789TJQKA';
const RNAME = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const SUITS = ['♠','♥','♦','♣'];
const C20 = 1048576;
const rnd = () => Math.random();
const rint = n => Math.floor(Math.random() * n);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const pick = a => a[Math.floor(Math.random() * a.length)];

/* ---------- Bộ bài: xáo bằng crypto, không thiên vị người chơi nào ---------- */
function cryptoInt(n) {
  try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; }
  catch (e) { return rint(n); }
}
function shuffledDeck() {
  const d = [];
  for (let i = 0; i < 52; i++) d.push(i);
  for (let i = 51; i > 0; i--) { const j = cryptoInt(i + 1); const t = d[i]; d[i] = d[j]; d[j] = t; }
  return d;
}
function cardText(c) { return RNAME[c >> 2] + SUITS[c & 3]; }

/* ---------- Đánh giá tay 5-7 lá ---------- */
const _rc = new Int8Array(13), _sc = new Int8Array(4), _sm = new Int32Array(4);
function straightHigh(m) {
  for (let r = 12; r >= 4; r--) if (((m >> (r - 4)) & 31) === 31) return r;
  if ((m & 0x100F) === 0x100F) return 3; // A-2-3-4-5
  return -1;
}
function evalHand(cs) {
  _rc.fill(0); _sc.fill(0); _sm.fill(0); let mask = 0;
  for (let i = 0; i < cs.length; i++) { const c = cs[i], r = c >> 2, s = c & 3; _rc[r]++; _sc[s]++; _sm[s] |= 1 << r; mask |= 1 << r; }
  let fs = -1; for (let s = 0; s < 4; s++) if (_sc[s] >= 5) fs = s;
  if (fs >= 0) { const sf = straightHigh(_sm[fs]); if (sf >= 0) return 8 * C20 + sf * 65536; }
  let q = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
  for (let r = 12; r >= 0; r--) {
    const n = _rc[r];
    if (n === 4) q = r;
    else if (n === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
    else if (n === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
  }
  if (q >= 0) { let k = 0; for (let r = 12; r >= 0; r--) if (r !== q && _rc[r]) { k = r; break; } return 7 * C20 + q * 65536 + k * 4096; }
  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return 6 * C20 + t1 * 65536 + Math.max(t2, p1) * 4096;
  if (fs >= 0) { let v = 0, n = 0; for (let r = 12; r >= 0 && n < 5; r--) if (_sm[fs] & (1 << r)) { v = v * 16 + r; n++; } return 5 * C20 + v; }
  const st = straightHigh(mask); if (st >= 0) return 4 * C20 + st * 65536;
  if (t1 >= 0) { let v = t1, n = 0; for (let r = 12; r >= 0 && n < 2; r--) if (r !== t1 && _rc[r]) { v = v * 16 + r; n++; } return 3 * C20 + v * 256; }
  if (p2 >= 0) { let k = 0; for (let r = 12; r >= 0; r--) if (r !== p1 && r !== p2 && _rc[r]) { k = r; break; } return 2 * C20 + p1 * 65536 + p2 * 4096 + k * 256; }
  if (p1 >= 0) { let v = p1, n = 0; for (let r = 12; r >= 0 && n < 3; r--) if (r !== p1 && _rc[r]) { v = v * 16 + r; n++; } return C20 + v * 16; }
  let v = 0, n = 0; for (let r = 12; r >= 0 && n < 5; r--) if (_rc[r]) { v = v * 16 + r; n++; }
  return v;
}
function handName(sc) {
  const cat = Math.floor(sc / C20), k0 = (sc >> 16) & 15, k1 = (sc >> 12) & 15;
  switch (cat) {
    case 8: return k0 === 12 ? 'Thùng phá sảnh hoàng gia' : 'Thùng phá sảnh tới ' + RNAME[k0];
    case 7: return 'Tứ quý ' + RNAME[k0];
    case 6: return 'Cù lũ ba ' + RNAME[k0] + ' đôi ' + RNAME[k1];
    case 5: return 'Thùng ' + RNAME[k0];
    case 4: return 'Sảnh tới ' + RNAME[k0];
    case 3: return 'Sám cô ' + RNAME[k0];
    case 2: return 'Hai đôi ' + RNAME[k0] + ' và ' + RNAME[k1];
    case 1: return 'Đôi ' + RNAME[k0];
    default: return 'Mậu thầu ' + RNAME[k0];
  }
}

/* ---------- Equity Monte Carlo (AI dùng để ra quyết định sau flop) ---------- */
function equity(hole, board, nOpp, iters) {
  if (nOpp < 1) return 1;
  const used = new Uint8Array(52);
  for (const c of hole) used[c] = 1;
  for (const c of board) used[c] = 1;
  const deck = []; for (let c = 0; c < 52; c++) if (!used[c]) deck.push(c);
  const need = 5 - board.length, draw = need + 2 * nOpp, L = deck.length, B = board.length;
  const mine = new Array(7), opp = new Array(7);
  mine[0] = hole[0]; mine[1] = hole[1];
  for (let i = 0; i < B; i++) mine[2 + i] = board[i];
  let win = 0;
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < draw; i++) { const j = i + Math.floor(Math.random() * (L - i)); const t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
    for (let i = 0; i < need; i++) mine[2 + B + i] = deck[i];
    const my = evalHand(mine);
    let tie = 0, lost = false;
    for (let o = 0; o < nOpp; o++) {
      opp[0] = deck[need + 2 * o]; opp[1] = deck[need + 2 * o + 1];
      for (let i = 2; i < 7; i++) opp[i] = mine[i];
      const s = evalHand(opp);
      if (s > my) { lost = true; break; }
      if (s === my) tie++;
    }
    if (!lost) win += 1 / (tie + 1);
  }
  return win / iters;
}
/* Equity khi đối thủ có range: tops[o] = phần trăm tay mạnh nhất (tính theo bài hiện tại) mà đối thủ o có thể cầm.
   Người vừa tố được coi là cầm tay khá hơn ngẫu nhiên, nên AI không gọi theo mọi thứ. */
function equityR(hole, board, tops, iters) {
  const nOpp = tops.length; if (!nOpp) return 1;
  const used = new Uint8Array(52);
  for (const c of hole) used[c] = 1;
  for (const c of board) used[c] = 1;
  const deck = []; for (let c = 0; c < 52; c++) if (!used[c]) deck.push(c);
  const L = deck.length, B = board.length, need = 5 - B;
  let thr = null;
  if (B >= 3 && tops.some(t => t < 0.99)) {
    const sc = [], tmp = [0, 0].concat(board);
    for (let k = 0; k < 220; k++) {
      const i = rint(L); let j = rint(L - 1); if (j >= i) j++;
      tmp[0] = deck[i]; tmp[1] = deck[j]; sc.push(evalHand(tmp));
    }
    sc.sort((x, y) => y - x);
    thr = tops.map(t => t >= 0.99 ? -1 : sc[Math.min(sc.length - 1, Math.floor(t * sc.length))]);
  }
  const mine = new Array(7), opp = new Array(7), chk = [0, 0].concat(board), oh = [];
  mine[0] = hole[0]; mine[1] = hole[1];
  for (let i = 0; i < B; i++) mine[2 + i] = board[i];
  let win = 0;
  for (let it = 0; it < iters; it++) {
    let pos = 0;
    const take = () => { const j = pos + Math.floor(Math.random() * (L - pos)); const t = deck[pos]; deck[pos] = deck[j]; deck[j] = t; return deck[pos++]; };
    for (let o = 0; o < nOpp; o++) {
      let a = take(), b = take();
      if (thr && thr[o] >= 0) {
        for (let tr = 0; tr < 14; tr++) {
          chk[0] = a; chk[1] = b;
          if (evalHand(chk) >= thr[o]) break;
          pos -= 2; a = take(); b = take();
        }
      }
      oh[2 * o] = a; oh[2 * o + 1] = b;
    }
    for (let i = 0; i < need; i++) mine[2 + B + i] = take();
    const my = evalHand(mine);
    let tie = 0, lost = false;
    for (let o = 0; o < nOpp; o++) {
      opp[0] = oh[2 * o]; opp[1] = oh[2 * o + 1];
      for (let i = 2; i < 7; i++) opp[i] = mine[i];
      const s = evalHand(opp);
      if (s > my) { lost = true; break; }
      if (s === my) tie++;
    }
    if (!lost) win += 1 / (tie + 1);
  }
  return win / iters;
}
/* Tỷ lệ thắng khi đã lật bài all-in (bài mọi người đã biết) */
function runoutEquity(h) {
  const live = notFolded(h), res = {};
  live.forEach(s => res[s] = 0);
  const used = new Uint8Array(52);
  live.forEach(s => h.hole[s].forEach(c => used[c] = 1));
  h.board.forEach(c => used[c] = 1);
  const deck = []; for (let c = 0; c < 52; c++) if (!used[c]) deck.push(c);
  const need = 5 - h.board.length;
  if (need <= 0) return null;
  const score = b => {
    let best = -1, ws = [];
    for (const s of live) { const v = evalHand(h.hole[s].concat(b)); if (v > best) { best = v; ws = [s]; } else if (v === best) ws.push(s); }
    ws.forEach(s => res[s] += 1 / ws.length);
  };
  let n = 0;
  if (need === 1) { for (const c of deck) { score(h.board.concat([c])); n++; } }
  else {
    const it = 1500;
    for (let k = 0; k < it; k++) {
      for (let i = 0; i < need; i++) { const j = i + Math.floor(Math.random() * (deck.length - i)); const t = deck[i]; deck[i] = deck[j]; deck[j] = t; }
      score(h.board.concat(deck.slice(0, need))); n++;
    }
  }
  live.forEach(s => res[s] /= n);
  return res;
}

/* ---------- Xếp hạng 169 tay preflop (theo điểm Chen, quy ra % top) ---------- */
function chen(h, l, s) {
  const val = r => r === 12 ? 10 : r === 11 ? 8 : r === 10 ? 7 : r === 9 ? 6 : (r + 2) / 2;
  let x = val(h);
  if (h === l) return Math.max(5, x * 2);
  if (s) x += 2;
  const g = h - l - 1;
  x -= g === 0 ? 0 : g === 1 ? 1 : g === 2 ? 2 : g === 3 ? 4 : 5;
  if (g <= 1 && h < 10) x += 1;
  return Math.ceil(x);
}
const PRE = (() => {
  const L = [];
  for (let h = 12; h >= 0; h--) for (let l = h; l >= 0; l--) {
    if (h === l) L.push({ h, l, s: 0, c: 6 });
    else { L.push({ h, l, s: 1, c: 4 }); L.push({ h, l, s: 0, c: 12 }); }
  }
  for (const x of L) x.v = chen(x.h, x.l, x.s) + x.h * 0.03 + x.l * 0.01 + (x.h === x.l ? 0.4 : 0);
  L.sort((a, b) => b.v - a.v);
  const m = new Float32Array(13 * 13 * 2); let cum = 0;
  for (const x of L) { m[(x.h * 13 + x.l) * 2 + x.s] = (cum + x.c / 2) / 1326; cum += x.c; }
  return m;
})();
function holePct(c) {
  const a = c[0] >> 2, b = c[1] >> 2, h = Math.max(a, b), l = Math.min(a, b);
  const s = (h !== l && (c[0] & 3) === (c[1] & 3)) ? 1 : 0;
  return PRE[(h * 13 + l) * 2 + s];
}

/* ---------- Kiểu người chơi ---------- */
const STYLES = {
  nit:     { vpip: .13, pfr: .10, tb: .035, agg: .35, bluff: .03, cd: .30, limp: .15, open: 3.0, rebuy: .30, straddle: 0 },
  tag:     { vpip: .22, pfr: .18, tb: .07,  agg: .62, bluff: .10, cd: .45, limp: .05, open: 3.0, rebuy: .60, straddle: .05 },
  lag:     { vpip: .32, pfr: .25, tb: .11,  agg: .75, bluff: .17, cd: .50, limp: .05, open: 3.3, rebuy: .70, straddle: .25 },
  fish:    { vpip: .42, pfr: .09, tb: .025, agg: .30, bluff: .06, cd: .75, limp: .75, open: 4.0, rebuy: .60, straddle: .25 },
  station: { vpip: .55, pfr: .05, tb: .015, agg: .15, bluff: .02, cd: .95, limp: .90, open: 4.0, rebuy: .70, straddle: .15 },
  maniac:  { vpip: .62, pfr: .38, tb: .20,  agg: .90, bluff: .30, cd: .60, limp: .25, open: 5.0, rebuy: .90, straddle: .70 },
  whale:   { vpip: .50, pfr: .20, tb: .08,  agg: .55, bluff: .15, cd: .70, limp: .40, open: 5.0, rebuy: .95, straddle: .60 }
};
// Hệ số nới range theo số người còn phải nói phía sau (0 = BB ... 8 = UTG bàn 9 người)
const POSM = [1.0, 1.2, 1.9, 1.45, 1.2, 1.0, 0.85, 0.75, 0.7];
const MID = { 0: [], 1: ['UTG'], 2: ['UTG', 'CO'], 3: ['UTG', 'HJ', 'CO'], 4: ['UTG', 'LJ', 'HJ', 'CO'], 5: ['UTG', 'UTG+1', 'LJ', 'HJ', 'CO'], 6: ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO'] };
// Khi đang cay cú (tilt) sau một pot thua lớn: vào nhiều pot hơn, tố và bluff nhiều hơn, khó bỏ bài hơn
const TILTED = {};
function styleOf(p) {
  const st = STYLES[p.style] || STYLES.tag;
  if (!(p.tilt > 0)) return st;
  return TILTED[p.style] || (TILTED[p.style] = Object.assign({}, st, {
    vpip: Math.min(0.8, st.vpip * 1.5), pfr: Math.min(0.5, st.pfr * 1.5), tb: st.tb * 1.6,
    agg: Math.min(0.95, st.agg + 0.15), bluff: Math.min(0.4, st.bluff * 1.8), cd: Math.min(0.98, st.cd + 0.1)
  }));
}
// Trình độ 0..1: người giỏi ước lượng bài chính xác, để ý vị trí, đọc được đối thủ
const skOf = p => (p && typeof p.sk === 'number') ? p.sk : 0.6;
// Thông tin về lối chơi đối thủ (VPIP, PFR, tần suất tấn công sau flop, tỷ lệ bỏ bài khi bị cược).
// PRIOR là mức trung bình của cả bàn: khi chưa biết gì về ai thì coi như người đó chơi kiểu trung bình
const PRIOR = { vpip: 0.25, pfr: 0.12, af: 0.48, ftb: 0.31 };
function readOpp(T, s, o) {
  const r = T.read ? T.read(s, o) : null;
  if (r) return r;
  const q = T.seats[o], n = (q && q.hands) || 0;
  if (n < 1) return PRIOR;
  const w = n / (n + 30);
  return { vpip: PRIOR.vpip + w * (q.vpipN / n - PRIOR.vpip), pfr: PRIOR.pfr + w * (q.pfrN / n - PRIOR.pfr), af: PRIOR.af, ftb: PRIOR.ftb };
}

/* ---------- Tiện ích trạng thái hand ---------- */
function nextIn(h, s) { for (let i = 1; i <= 9; i++) { const x = (s + i) % 9; if (h.inHand[x]) return x; } return -1; }
function nextSeat(from, pred) { for (let i = 1; i <= 9; i++) { const x = (from + i + 9) % 9; if (pred(x)) return x; } return -1; }
function notFolded(h) { const a = []; for (let i = 0; i < 9; i++) if (h.inHand[i] && !h.folded[i]) a.push(i); return a; }
function canActList(h) { const a = []; for (let i = 0; i < 9; i++) if (h.inHand[i] && !h.folded[i] && !h.allIn[i]) a.push(i); return a; }
function potTotal(h) { let t = h.pot; for (let i = 0; i < 9; i++) t += h.bet[i]; return t; }
function roundAmt(T, x) { const u = T.unit || 1; return Math.max(u, Math.round(x / u) * u); }
function who(T, s) { const p = T.seats[s], ps = T.hand && T.hand.pos[s]; return p.name + (ps ? ' (' + ps + ')' : ''); }
function effStack(T, s) {
  const h = T.hand, S = T.seats; const mine = S[s].stack + h.bet[s]; let o = 0;
  for (const x of notFolded(h)) if (x !== s) o = Math.max(o, S[x].stack + h.bet[x]);
  return Math.min(mine, o);
}
function isIP(h, s, o) { return h.postOrder.indexOf(s) > h.postOrder.indexOf(o); }
function lastToAct(h, s) {
  const i = h.postOrder.indexOf(s);
  for (let j = i + 1; j < h.postOrder.length; j++) if (!h.folded[h.postOrder[j]]) return false;
  return true;
}
function computePos(h) {
  const pos = {}; const n = h.dealt.length;
  if (n === 2) { pos[h.btn] = 'BTN/SB'; pos[h.bb] = 'BB'; return pos; }
  pos[h.btn] = 'BTN'; pos[h.sb] = 'SB'; pos[h.bb] = 'BB';
  const rest = []; let x = h.bb;
  for (let i = 0; i < 9; i++) { x = nextIn(h, x); if (x === h.btn || x < 0) break; rest.push(x); }
  const nm = MID[rest.length] || MID[6];
  rest.forEach((s, i) => pos[s] = nm[i] || 'MP');
  return pos;
}

/* ---------- Luật cược ---------- */
function legal(T, s) {
  const h = T.hand, p = T.seats[s];
  const toCall = Math.min(Math.max(0, h.currentBet - h.bet[s]), p.stack);
  const maxTo = h.bet[s] + p.stack;
  const others = canActList(h).filter(x => x !== s).length;
  const canRaise = !h.locked[s] && maxTo > h.currentBet && others > 0;
  const minTo = Math.min(h.currentBet + h.minRaise, maxTo);
  return { toCall, canCheck: h.currentBet <= h.bet[s], minTo, maxTo, canRaise, pot: potTotal(h), cur: h.currentBet, myBet: h.bet[s] };
}
function normalize(a, L) {
  if (!a) a = { type: L.canCheck ? 'check' : 'fold' };
  if (a.type === 'raise') {
    if (!L.canRaise) a = { type: L.toCall > 0 ? 'call' : 'check' };
    else {
      let to = Math.round(a.to);
      if (to > L.maxTo) to = L.maxTo;
      if (to < L.minTo) to = L.minTo;
      a = to <= L.cur ? { type: L.toCall > 0 ? 'call' : 'check' } : { type: 'raise', to };
    }
  }
  if (a.type === 'check' && !L.canCheck) a = { type: 'fold' };
  if (a.type === 'call' && L.toCall === 0) a = { type: 'check' };
  return a;
}
function move(T, s, amt) {
  const h = T.hand, p = T.seats[s];
  amt = Math.max(0, Math.min(amt, p.stack));
  p.stack -= amt; h.bet[s] += amt; h.total[s] += amt;
  if (p.stack === 0) h.allIn[s] = true;
  return amt;
}
function postChips(T, s, amt, label) {
  const h = T.hand, a = move(T, s, amt);
  h.last[s] = label + ' ' + T.fmt(a);
  T.emit('post', `${who(T, s)} ${label} ${T.fmt(a)}${h.allIn[s] ? ' (all-in)' : ''}`, 'post');
}
function postAnte(T, s, amt) {
  const h = T.hand, p = T.seats[s];
  const a = Math.min(amt, p.stack);
  if (a <= 0) return;
  p.stack -= a; h.dead += a; h.pot += a;
  if (p.stack === 0) h.allIn[s] = true;
  T.emit('post', `${who(T, s)} đặt BB ante ${T.fmt(a)}`, 'post');
}
function applyAction(T, s, a) {
  const h = T.hand, p = T.seats[s]; h.actions++;
  const pre = h.street === 0, cls = p.isHero ? 'hero' : 'act';
  // Ghi lại bối cảnh từng hành động (trước khi đổi trạng thái) để phân tích lối chơi và phát âm thanh
  (h.acts || (h.acts = [])).push({
    s, st: h.street, t: a.type, rc: h.raiseCount, lim: h.limpers, facing: h.currentBet > h.bet[s],
    pfa: h.pfAgg, lag: h.lastAgg, las: h.lastAggStreet,
    amt: a.type === 'call' ? Math.min(h.currentBet - h.bet[s], p.stack) : a.type === 'raise' ? a.to : 0,
    allin: a.type === 'raise' ? a.to >= h.bet[s] + p.stack : a.type === 'call' ? h.currentBet - h.bet[s] >= p.stack : false
  });
  if (!pre && h.ps) { // thống kê sau flop để người khác quan sát
    const q = h.ps[s], facing = h.currentBet > h.bet[s];
    if (facing) q.fb++;
    if (a.type === 'fold') { if (facing) q.ff++; }
    else if (a.type === 'call') q.c++;
    else if (a.type === 'raise') q.a++;
  }
  if (a.type === 'fold') {
    h.folded[s] = true; h.last[s] = 'Fold';
    if (p.isHero) h.heroFold = h.street;
    T.emit('act', `${who(T, s)} fold`, cls); return;
  }
  if (a.type === 'check') { h.acted[s] = true; h.last[s] = 'Check'; T.emit('act', `${who(T, s)} check`, cls); return; }
  if (a.type === 'call') {
    const limp = pre && h.raiseCount === 0;
    const amt = move(T, s, h.currentBet - h.bet[s]); h.acted[s] = true;
    if (pre) { h.vpip[s] = true; if (limp) h.limpers++; else h.callers++; }
    h.last[s] = (h.allIn[s] ? 'All-in ' : 'Call ') + T.fmt(h.bet[s]);
    T.emit('act', `${who(T, s)} ${limp ? 'limp' : 'call'} ${T.fmt(amt)}${h.allIn[s] ? ' (all-in)' : ''}`, cls); return;
  }
  const wasBet = h.currentBet === 0, inc = a.to - h.currentBet;
  move(T, s, a.to - h.bet[s]);
  const full = inc >= h.minRaise;
  if (full) {
    h.minRaise = inc; h.raiseCount++;
    for (let i = 0; i < 9; i++) if (i !== s) { h.acted[i] = false; h.locked[i] = false; }
    if (pre) h.callers = 0;
  } else {
    for (let i = 0; i < 9; i++) if (i !== s && h.acted[i]) h.locked[i] = true; // all-in thiếu: không mở lại quyền raise
  }
  h.currentBet = Math.max(h.currentBet, h.bet[s]);
  h.acted[s] = true; h.locked[s] = false; h.lastAgg = s; h.lastAggStreet = h.street;
  if (pre) { h.vpip[s] = true; h.pfr[s] = true; h.pfAgg = s; }
  const verb = wasBet ? 'bet' : (pre && h.raiseCount >= 2 && full ? (h.raiseCount + 1) + '-bet lên' : 'raise lên');
  h.last[s] = (h.allIn[s] ? 'All-in ' : (wasBet ? 'Bet ' : 'Raise ')) + T.fmt(h.bet[s]);
  T.emit('act', `${who(T, s)} ${verb} ${T.fmt(h.bet[s])}${h.allIn[s] ? ' (all-in)' : ''}`, cls);
}
function findActor(h, start) {
  const ca = canActList(h);
  for (let i = 0; i < 9; i++) {
    const x = (start + i) % 9;
    if (!h.inHand[x] || h.folded[x] || h.allIn[x]) continue;
    if (h.acted[x] && h.bet[x] >= h.currentBet) continue;
    if (ca.length === 1 && h.bet[x] >= h.currentBet) return -1; // chỉ còn 1 người chưa all-in, không cần nói
    return x;
  }
  return -1;
}
function thinkTime(T, a, L) {
  const h = T.hand; let t;
  if (a.type === 'fold') t = h.street === 0 ? 350 + rnd() * 700 : 600 + rnd() * 1400;
  else if (a.type === 'check') t = 450 + rnd() * 900;
  else if (a.type === 'call') t = 700 + rnd() * 1500;
  else t = 900 + rnd() * 1800;
  if (L.toCall > L.pot * 0.5) t += 600 + rnd() * 2200;
  if (a.type === 'raise' && a.to === L.maxTo) t += 800 + rnd() * 1500;
  return t;
}
async function decide(T, s) {
  const p = T.seats[s], h = T.hand, L = legal(T, s);
  let a;
  if (p.status === 'away') { await T.wait(300); a = { type: 'fold' }; }
  else if (p.isHero && !T.autoHero) a = await T.heroDecide(L);
  else {
    a = normalize(h.street === 0 ? aiPre(T, s, L) : aiPost(T, s, L), L);
    await T.wait(thinkTime(T, a, L));
  }
  return normalize(a, L);
}
async function bettingRound(T, after) {
  const h = T.hand; let s = (after + 1) % 9;
  for (let g = 0; g < 400; g++) {
    if (notFolded(h).length <= 1) return;
    const a = findActor(h, s);
    if (a < 0) return;
    h.toAct = a; T.emit('turn');
    const act = await decide(T, a);
    applyAction(T, a, act);
    h.toAct = -1;
    s = (a + 1) % 9;
  }
}

/* ---------- AI preflop ---------- */
function aiPre(T, s, L) {
  const h = T.hand, p = T.seats[s], st = styleOf(p), sk = skOf(p), bb = T.bbAmt, base = h.preBB;
  // Người kém đánh giá sức mạnh bài sai nhiều hơn và ít để ý vị trí
  let pct = clamp(holePct(h.hole[s]) * (1 + (rnd() - 0.5) * (0.2 + 0.5 * (1 - sk))), 0, 1);
  const n = h.dealt.length;
  const behind = h.preOrder.length - 1 - h.preOrder.indexOf(s);
  let mult = n === 2 ? 2.4 : POSM[Math.min(behind, 8)];
  if (n <= 4) mult *= 1.25; else if (n <= 6) mult *= 1.1;
  mult = 1 + (mult - 1) * (0.45 + 0.7 * sk);
  const eff = effStack(T, s) / bb, tour = T.mode === 'tour', tight = T.bubble ? 0.75 : 1;
  const rc = h.raiseCount, toCall = L.toCall, R = rnd();
  const isBB = s === h.bb, isSB = s === h.sb;
  const raise = to => ({ type: 'raise', to: roundAmt(T, to) });
  const jam = { type: 'raise', to: L.maxTo };
  const odds = toCall / ((L.pot + toCall) || 1);

  if (eff <= 13 && (tour || eff <= 8)) { // stack ngắn: push hoặc fold
    if (rc === 0) {
      const shove = Math.min(0.75, (0.05 + 1.4 / Math.max(eff, 1)) * mult * (0.75 + st.agg * 0.5)) * tight;
      if (pct < shove && L.canRaise) return jam;
      if (L.canCheck) return { type: 'check' };
      if (st.limp > 0.5 && pct < st.vpip * mult * 0.5 && toCall <= base) return { type: 'call' };
      return { type: 'fold' };
    }
    let callR = (0.05 + Math.max(0, 0.55 - odds) * 0.45) * (0.6 + st.cd * 0.6) * tight;
    if (toCall <= p.stack * 0.25) callR *= 1.6;
    if (pct < callR * 0.55 && L.canRaise) return jam;
    if (pct < callR) return { type: 'call' };
    return L.canCheck ? { type: 'check' } : { type: 'fold' };
  }
  if (rc === 0) {
    const limpers = h.limpers;
    const openTo = base * (tour ? 2.2 + rnd() * 0.4 : st.open * (0.85 + rnd() * 0.3)) + limpers * base;
    if (L.canCheck) { // BB/straddle được option
      if (L.canRaise && pct < st.pfr * 0.55 * (limpers ? 1 : 1.3) * tight) return raise(openTo);
      return { type: 'check' };
    }
    const openR = clamp(st.pfr * mult * (limpers ? 0.8 : 1), 0, 0.85) * tight;
    if (pct < openR && L.canRaise) return raise(openTo);
    const vR = clamp(st.vpip * mult * (limpers ? 1.15 : 1) * (isSB ? 1.15 : 1), 0, 0.95) * tight;
    if (pct < vR) {
      if (R < st.limp + (limpers ? 0.25 : 0) + (isSB ? 0.15 : 0)) return { type: 'call' };
      if (pct < openR * 1.5 && L.canRaise) return raise(openTo);
    }
    return { type: 'fold' };
  }
  const raiseBB = h.currentBet / base;
  const rLoose = h.lastAgg >= 0 ? clamp(Math.sqrt(readOpp(T, s, h.lastAgg).pfr / PRIOR.pfr), 0.8, 1.7) : 1;
  if (rc === 1) {
    let f = clamp(3.4 / raiseBB, 0.55 + st.cd * 0.3, 1.25);
    f = 1 + (f - 1) * (0.45 + 0.55 * sk); // người kém ít để ý cỡ raise, vẫn theo khi bị raise to
    const ip = isIP(h, s, h.lastAgg);
    const tb = st.tb * f * rLoose * (ip ? 1.15 : 0.95) * (n <= 6 ? 1.25 : 1) * tight;
    let callR = (st.vpip - st.pfr * 0.45) * 0.6 * f * rLoose * (isBB ? 1.4 : 1) * (h.callers ? 1.15 : 1) * (0.75 + st.cd * 0.45) * tight;
    if (toCall <= base && L.pot > toCall * 4) callR *= 1.5;
    if (toCall > p.stack * 0.35) callR = Math.min(callR, tb * 1.6);
    if (pct < tb && L.canRaise) {
      let to = h.currentBet * (tour ? (ip ? 2.6 : 3.1) : (ip ? 3 : 3.6)) + h.callers * h.currentBet;
      if (to >= L.maxTo * 0.45) return jam;
      return raise(to);
    }
    if (pct < callR) return { type: 'call' };
    return { type: 'fold' };
  }
  const f2 = clamp(st.agg + 0.45, 0.5, 1.4);
  const jr = 0.022 * f2 * rLoose * (rc >= 3 ? 0.55 : 1) * tight;
  let cr = (0.06 + 0.03 * st.cd) * rLoose * (rc >= 3 ? 0.6 : 1) * tight;
  if (toCall < p.stack * 0.15) cr *= 1.4;
  if (pct < jr && L.canRaise) { const to = h.currentBet * 2.3; if (to >= L.maxTo * 0.4) return jam; return raise(to); }
  if (pct < cr || (toCall >= p.stack && pct < jr * 1.6)) return { type: 'call' };
  return { type: 'fold' };
}

/* ---------- AI sau flop ---------- */
function aiPost(T, s, L) {
  const h = T.hand, p = T.seats[s], st = styleOf(p), sk = skOf(p);
  const live = notFolded(h), opp = live.length - 1;
  const pot = L.pot, toCall = L.toCall, R = rnd();
  // Người giỏi tận dụng điều đã quan sát: đối thủ hay bỏ bài thì bluff nhiều hơn, hay theo thì value bet mỏng hơn
  let oFtb = 0, oLoose = 0, no = 0;
  for (const o of live) if (o !== s) { const q = readOpp(T, s, o); oFtb += q.ftb; oLoose += q.vpip; no++; }
  if (no) { oFtb /= no; oLoose /= no; } else { oFtb = PRIOR.ftb; oLoose = PRIOR.vpip; }
  const bluffAdj = clamp(1 + sk * (oFtb - PRIOR.ftb) * 3, 0.35, 2);
  const valueAdj = clamp(1 + sk * (oLoose - PRIOR.vpip) * 1.5, 0.75, 1.5);
  const sticky = sk * clamp((PRIOR.ftb - oFtb) / 0.2, 0, 1); // đối thủ ít bỏ bài: cược giá trị mỏng hơn, to hơn
  const thin = 1.15 - 0.1 * sticky;
  let e;
  if (toCall > 0) {
    // Ước range: người tố cầm top X% tay theo bài hiện tại, càng tố to/càng về sau càng chặt
    const frac = toCall / Math.max(1, pot - toCall);
    const tops = [];
    for (const o of live) {
      if (o === s) continue;
      if (tops.length >= 4) break;
      if (o === h.lastAgg) {
        const rd = readOpp(T, s, o);
        let t = 0.72 - 0.18 * Math.min(frac, 1.5) - 0.05 * (h.street - 1) + (rd.vpip - PRIOR.vpip) * 0.5 + (rd.pfr - PRIOR.pfr) * 0.8 + (rd.af - PRIOR.af) * 0.4;
        if (h.raiseCount >= 2) t *= 0.6;
        if (h.raiseCount >= 3) t *= 0.55;
        t += (1 - t) * (1 - sk) * (0.15 - 0.1 * st.cd); // người kém không đọc được range, hay nghĩ đối thủ đang bluff
        tops.push(clamp(t, 0.08, 0.85));
      } else tops.push(h.bet[o] >= h.currentBet && h.acted[o] ? 0.65 : 1);
    }
    e = equityR(h.hole[s], h.board, tops, opp === 1 ? 260 : opp === 2 ? 200 : 150);
    if (opp > 4) e *= Math.pow(0.85, opp - 4);
  } else {
    e = equity(h.hole[s], h.board, Math.min(opp, 4), opp === 1 ? 300 : opp === 2 ? 240 : 180);
    if (opp > 4) e *= Math.pow(0.82, opp - 4);
  }
  e = clamp(e + (rnd() - 0.5) * 0.16 * (1 - sk), 0, 1); // đánh giá bài sai nhiều hay ít tùy trình độ
  const r = e * (opp + 1);
  const spr = p.stack / Math.max(1, pot);
  const ip = lastToAct(h, s);
  const agg = h.lastAgg === s || (h.street === 1 && h.pfAgg === s);
  if (L.canCheck) {
    let bp = 0, fr = 0.55;
    const checkedTo = h.currentBet === 0 && ip;
    if (r > 1.5) { bp = 0.5 + 0.45 * st.agg; fr = (0.55 + rnd() * 0.4) * (1 + 0.4 * sticky); }
    else if (r > thin) { bp = (0.22 + 0.5 * st.agg) * valueAdj; fr = (0.35 + rnd() * 0.3) * (1 + 0.4 * sticky); }
    else if (agg && opp <= 2 && h.street <= 2) { bp = (0.3 + 0.5 * st.agg) * (h.street === 1 ? 1 : 0.6) * bluffAdj; fr = 0.3 + rnd() * 0.3; }
    else if (checkedTo && opp <= 2 && h.street <= 2) { bp = (0.12 + 0.35 * st.agg) * bluffAdj; fr = 0.33 + rnd() * 0.25; }
    else if (r < 0.8) { bp = st.bluff * (opp === 1 ? 1 : 0.35) * (ip ? 1.4 : 0.8) * (h.street === 3 ? 0.8 : 1) * bluffAdj; fr = 0.4 + rnd() * 0.4; }
    if ((p.style === 'fish' || p.style === 'station') && rnd() < 0.25) fr = 0.25 + rnd() * 0.2;
    if (sk < 0.4 && rnd() < 0.4 - sk) fr = 0.2 + rnd(); // người mới cược tùy hứng, không theo kích thước pot
    if (L.canRaise && R < bp) {
      if (spr < 1.2 && r > 1.2) return { type: 'raise', to: L.maxTo };
      let to = Math.max(L.minTo, roundAmt(T, fr * pot));
      if (to >= L.maxTo * 0.8) to = L.maxTo;
      return { type: 'raise', to };
    }
    return { type: 'check' };
  }
  const odds = toCall / (pot + toCall);
  let need = odds * (h.street < 3 ? 0.85 : 1) * (1.12 - 0.3 * st.cd);
  if (T.bubble) need *= 1.15;
  if (L.canRaise && r > 1.65 && R < 0.3 + 0.5 * st.agg) {
    let to = Math.max(L.minTo, roundAmt(T, h.currentBet * 3));
    if (spr < 2.5 || to >= L.maxTo * 0.6) to = L.maxTo;
    return { type: 'raise', to };
  }
  if (e >= need) return { type: 'call' };
  if (L.canRaise && opp === 1 && h.street < 3 && R < st.bluff * 0.12 * bluffAdj) {
    let to = Math.max(L.minTo, roundAmt(T, h.currentBet * 2.8));
    if (to >= L.maxTo * 0.6) to = L.maxTo;
    return { type: 'raise', to };
  }
  return { type: 'fold' };
}

/* ---------- Xác định ai được chia bài, vị trí Button/SB/BB ---------- */
function setupCash(T) {
  const S = T.seats;
  const isA = s => S[s] && S[s].stack > 0 && (S[s].status === 'active' || S[s].status === 'post');
  const isW = s => S[s] && S[s].stack > 0 && S[s].status === 'waitBB';
  let act = []; for (let i = 0; i < 9; i++) if (isA(i)) act.push(i);
  const wait = []; for (let i = 0; i < 9; i++) if (isW(i)) wait.push(i);
  if (act.length + wait.length < 2) return null;
  if (act.length <= 2 && wait.length) { // bàn quá vắng: cho người chờ vào luôn, không cần post
    wait.forEach(s => S[s].status = 'active');
    act.forEach(s => { if (S[s].status === 'post') S[s].status = 'active'; });
    act = []; for (let i = 0; i < 9; i++) if (isA(i)) act.push(i);
  }
  // Nút dealer luôn đi đúng 1 bước theo chiều kim đồng hồ tới người kế tiếp đang chơi
  const btn = T.button < 0 ? act[rint(act.length)] : nextSeat(T.button, isA);
  let sb, bb;
  if (act.length === 2) { sb = btn; bb = nextSeat(btn, isA); }
  else {
    sb = nextSeat(btn, isA);
    bb = nextSeat(sb, s => isA(s) || isW(s));
    if (isW(bb)) S[bb].status = 'active';
  }
  const dealt = []; for (let i = 0; i < 9; i++) if (isA(i)) dealt.push(i);
  return { btn, sb, bb, dealt };
}
function setupTour(T) {
  const S = T.seats;
  const isA = s => S[s] && S[s].stack > 0;
  const act = []; for (let i = 0; i < 9; i++) if (isA(i)) act.push(i);
  if (act.length < 2) return null;
  const btn = T.button < 0 ? act[rint(act.length)] : nextSeat(T.button, isA);
  let sb, bb;
  if (act.length === 2) { sb = btn; bb = nextSeat(btn, isA); }
  else { sb = nextSeat(btn, isA); bb = nextSeat(sb, isA); }
  return { btn, sb, bb, dealt: act };
}

/* ---------- Chơi một hand ---------- */
function collect(T) {
  const h = T.hand; let t = 0;
  for (let i = 0; i < 9; i++) { t += h.bet[i]; h.bet[i] = 0; }
  h.pot += t;
  if (t) T.emit('collect');
}
function revealAll(T) {
  const h = T.hand; h.revealed = true;
  const live = notFolded(h);
  live.forEach(s => h.shown[s] = true);
  T.emit('reveal', 'Hết người hành động, lật bài: ' + live.map(s => `${T.seats[s].name} ${h.hole[s].map(cardText).join(' ')}`).join(' · '), 'show');
}
function buildPots(h) {
  const c = h.total.slice(), pots = [];
  for (let guard = 0; guard < 12; guard++) {
    const live = []; for (let i = 0; i < 9; i++) if (h.inHand[i] && !h.folded[i] && c[i] > 0) live.push(i);
    if (!live.length) {
      let left = 0; for (let i = 0; i < 9; i++) { left += c[i]; c[i] = 0; }
      if (left > 0) { if (pots.length) pots[pots.length - 1].amt += left; else pots.push({ amt: left, elig: notFolded(h) }); }
      break;
    }
    const lvl = Math.min(...live.map(i => c[i]));
    let amt = 0;
    for (let i = 0; i < 9; i++) { const t = Math.min(c[i], lvl); amt += t; c[i] -= t; }
    const prev = pots[pots.length - 1];
    if (prev && prev.elig.length === live.length) prev.amt += amt; // gộp pot cùng người đủ quyền
    else pots.push({ amt, elig: live.slice() });
  }
  if (!pots.length) pots.push({ amt: 0, elig: notFolded(h) });
  return pots;
}
async function finishHand(T) {
  const h = T.hand, S = T.seats;
  collect(T);
  let top = -1; for (let i = 0; i < 9; i++) if (h.inHand[i] && (top < 0 || h.total[i] > h.total[top])) top = i;
  let sec = 0; for (let i = 0; i < 9; i++) if (h.inHand[i] && i !== top) sec = Math.max(sec, h.total[i]);
  const ex = h.total[top] - sec;
  if (ex > 0) {
    h.total[top] -= ex; h.pot -= ex; S[top].stack += ex;
    if (S[top].stack > 0) h.allIn[top] = false;
    T.emit('ret', `Trả lại ${T.fmt(ex)} không ai theo cho ${S[top].name}`, 'post');
  }
  const live = notFolded(h), total = h.pot;
  let rake = 0;
  if (T.mode === 'cash' && h.board.length >= 3 && T.rakePct > 0) rake = Math.min(T.rakeCap, Math.floor(total * T.rakePct));
  h.rake = rake; T.rakeTotal = (T.rakeTotal || 0) + rake;
  h.won = Array(9).fill(0);
  if (live.length === 1) {
    const w = live[0], amt = total - rake;
    S[w].stack += amt; h.won[w] = amt;
    if (!S[w].isHero && h.board.length >= 3 && rnd() < 0.07) {
      h.shown[w] = true;
      T.emit('show', `${who(T, w)} lật bài cho cả bàn xem: ${h.hole[w].map(cardText).join(' ')}`, 'show');
    }
    T.emit('win', `${S[w].name} thắng ${T.fmt(amt)}${rake ? ` (rake ${T.fmt(rake)})` : ''}`, 'win');
  } else {
    const pots = buildPots(h);
    pots[0].amt += h.dead;
    let r = rake;
    for (const pt of pots) { const t = Math.min(pt.amt, r); pt.amt -= t; r -= t; if (!r) break; }
    const sc = Array(9).fill(-1);
    for (const s of live) sc[s] = evalHand(h.hole[s].concat(h.board));
    for (const pt of pots) {
      let best = -1; for (const s of pt.elig) best = Math.max(best, sc[s]);
      const ws = h.postOrder.filter(s => pt.elig.includes(s) && sc[s] === best);
      const share = Math.floor(pt.amt / ws.length), rem = pt.amt - share * ws.length;
      ws.forEach((w, i) => { h.won[w] += share + (i === 0 ? rem : 0); });
      pt.ws = ws; pt.best = best;
    }
    // Thứ tự lật bài: người tố cuối ở river lật trước, nếu check hết thì người bên trái nút
    const start = (h.lastAggStreet === 3 && live.includes(h.lastAgg)) ? h.lastAgg : h.postOrder.find(s => live.includes(s));
    const idx = h.postOrder.indexOf(start), order = [];
    for (let i = 0; i < h.postOrder.length; i++) { const s = h.postOrder[(idx + i) % h.postOrder.length]; if (live.includes(s)) order.push(s); }
    let bestShown = -1;
    for (const s of order) {
      const p = S[s];
      const must = h.won[s] > 0 || sc[s] >= bestShown || h.shown[s];
      const showIt = must || (!p.isHero && rnd() < 0.2) || (p.isHero && T.heroShowAll);
      if (showIt) {
        h.shown[s] = true; bestShown = Math.max(bestShown, sc[s]);
        T.emit('show', `${who(T, s)} lật ${h.hole[s].map(cardText).join(' ')} — ${handName(sc[s])}`, 'show');
      } else { h.mucked[s] = true; T.emit('show', `${who(T, s)} úp bài`, 'show'); }
      await T.wait(500);
    }
    pots.forEach((pt, i) => {
      if (pt.amt <= 0) return;
      const nm = pots.length > 1 ? (i === 0 ? 'main pot' : 'side pot ' + i) : 'pot';
      T.emit('win', pt.ws.length > 1
        ? `${pt.ws.map(w => S[w].name).join(' và ')} chia ${nm} ${T.fmt(pt.amt)} (${handName(pt.best)})`
        : `${S[pt.ws[0]].name} thắng ${nm} ${T.fmt(pt.amt)} với ${handName(pt.best)}`, 'win');
    });
    if (rake) T.emit('rake', `Rake nhà cái: ${T.fmt(rake)}`, 'post');
    for (let i = 0; i < 9; i++) if (h.won[i]) S[i].stack += h.won[i];
    h.pots = pots; h.sc = sc;
  }
  for (const s of h.dealt) {
    const p = S[s]; if (!p) continue;
    p.hands = (p.hands || 0) + 1;
    if (h.vpip[s]) p.vpipN = (p.vpipN || 0) + 1;
    if (h.pfr[s]) p.pfrN = (p.pfrN || 0) + 1;
    const q = h.ps[s];
    p.aN = (p.aN || 0) + q.a; p.cN = (p.cN || 0) + q.c; p.fbN = (p.fbN || 0) + q.fb; p.ffN = (p.ffN || 0) + q.ff;
    if (p.status === 'post') p.status = 'active';
  }
  h.done = true; h.toAct = -1;
  T.emit('end');
  await T.wait(live.length > 1 ? 3400 : 1700);
  T.clock += (38 + 6 * h.actions + (live.length > 1 ? 22 : 0) + rint(25)) / 60; // phút trôi qua ngoài đời
}

async function playHand(T) {
  const su = T.mode === 'tour' ? setupTour(T) : setupCash(T);
  if (!su) return null;
  const S = T.seats, { btn, sb, bb, dealt } = su;
  T.button = btn;
  const A = v => Array(9).fill(v);
  const h = T.hand = {
    no: ++T.handNo, btn, sb, bb, dealt, inHand: A(false), folded: A(false), allIn: A(false), bet: A(0), total: A(0),
    acted: A(false), locked: A(false), hole: A(null), shown: A(false), mucked: A(false), last: A(''), vpip: A(false), pfr: A(false),
    board: [], pot: 0, dead: 0, street: 0, currentBet: 0, minRaise: T.bbAmt, raiseCount: 0, lastAgg: -1, lastAggStreet: -1, pfAgg: -1,
    straddle: -1, preBB: T.bbAmt, limpers: 0, callers: 0, actions: 0, lines: [], start: S.map(p => p ? p.stack : 0),
    pos: {}, revealed: false, done: false, toAct: -1, eqs: null, sbAmt: T.sbAmt, bbAmt: T.bbAmt, ante: T.ante,
    ps: S.map(() => ({ a: 0, c: 0, fb: 0, ff: 0 }))
  };
  dealt.forEach(s => h.inHand[s] = true);
  h.pos = computePos(h);
  T.emit('start', `Hand #${h.no} · ${dealt.length} người · Button: ${S[btn].name} (ghế ${btn + 1})`);
  postChips(T, sb, T.sbAmt, 'post SB');
  postChips(T, bb, T.bbAmt, 'post BB');
  if (T.ante > 0) postAnte(T, bb, T.ante);
  h.currentBet = T.bbAmt;
  if (T.mode === 'cash') {
    for (const s of dealt) if (S[s].status === 'post' && s !== sb && s !== bb) postChips(T, s, T.bbAmt, 'post');
    if (T.straddleOK && dealt.length >= 4) {
      const u = nextIn(h, bb), p = S[u];
      if (p.status !== 'post' && h.bet[u] === 0 && p.stack > T.bbAmt * 8) {
        const want = p.isHero ? !!T.heroStraddle : rnd() < (STYLES[p.style] || STYLES.tag).straddle;
        if (want) {
          postChips(T, u, T.bbAmt * 2, 'straddle');
          h.straddle = u; h.currentBet = T.bbAmt * 2; h.minRaise = T.bbAmt * 2; h.preBB = T.bbAmt * 2;
        }
      }
    }
  }
  const first = h.straddle >= 0 ? h.straddle : bb;
  h.preOrder = []; let x = first;
  for (let i = 0; i < dealt.length; i++) { x = nextIn(h, x); h.preOrder.push(x); }
  h.postOrder = []; x = btn;
  for (let i = 0; i < dealt.length; i++) { x = nextIn(h, x); h.postOrder.push(x); }
  await T.wait(600);
  // Chia bài: bắt đầu từ người bên trái nút, mỗi người 1 lá, 2 vòng
  h.deck = shuffledDeck(); let di = 0;
  h.postOrder.forEach(s => h.hole[s] = []);
  for (let r = 0; r < 2; r++) for (const s of h.postOrder) h.hole[s].push(h.deck[di++]);
  h.di = di;
  T.emit('deal');
  await T.wait(800);
  await bettingRound(T, first);
  for (let st = 1; st <= 3; st++) {
    if (notFolded(h).length <= 1) break;
    collect(T);
    if (!h.revealed && canActList(h).length <= 1) { revealAll(T); h.eqs = runoutEquity(h); T.emit('eq'); await T.wait(1600); }
    h.di++; // đốt 1 lá
    if (st === 1) h.board.push(h.deck[h.di++], h.deck[h.di++], h.deck[h.di++]);
    else h.board.push(h.deck[h.di++]);
    h.street = st; h.currentBet = 0; h.minRaise = T.bbAmt; h.raiseCount = 0;
    h.acted.fill(false); h.locked.fill(false);
    for (let i = 0; i < 9; i++) if (!h.folded[i] && !h.allIn[i]) h.last[i] = '';
    if (h.revealed) h.eqs = runoutEquity(h);
    T.emit('street', `${['', 'Flop', 'Turn', 'River'][st]}: ${h.board.map(cardText).join(' ')}  · pot ${T.fmt(h.pot)}`, 'street');
    await T.wait(h.revealed ? 1700 : 900);
    await bettingRound(T, btn);
  }
  h.eqs = null;
  await finishHand(T);
  return h;
}
