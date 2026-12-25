'use strict';
/* Phân tích lối chơi của bạn: sau mỗi hand ghi lại các tình huống (có cơ hội làm gì, đã làm gì),
   cộng dồn theo từng người chơi, rồi so với mức tham khảo của cash live bàn 9 người để gợi ý cải thiện. */
const POS_GROUPS = [
  ['EP', 'Vị trí đầu (UTG)', ['UTG', 'UTG+1', 'UTG+2']],
  ['MP', 'Vị trí giữa (LJ, HJ)', ['LJ', 'HJ', 'MP']],
  ['CO', 'Cutoff (CO)', ['CO']],
  ['BTN', 'Button', ['BTN', 'BTN/SB']],
  ['SB', 'Small blind', ['SB']],
  ['BB', 'Big blind', ['BB']]
];
function posGroup(p) { for (const g of POS_GROUPS) if (g[2].includes(p)) return g[0]; return 'MP'; }
function blankAna() {
  return {
    n: 0, vpip: 0, pfr: 0, limpO: 0, limp: 0, stO: 0, st: 0, tbO: 0, tb: 0, f3O: 0, f3: 0, bbO: 0, bbF: 0,
    agg: 0, call: 0, chk: 0, pfold: 0, cbO: 0, cb: 0, fcbO: 0, fcb: 0, flop: 0, sd: 0, sdW: 0, rvO: 0, rvW: 0,
    bb: 0, tiltLeft: 0, tiltN: 0, tiltV: 0, pos: {}, worst: []
  };
}
function lineText(my, fmt) {
  const N = ['Preflop', 'Flop', 'Turn', 'River'], by = [[], [], [], []];
  for (const x of my) {
    const w = x.t === 'call' ? 'call ' + fmt(x.amt) : x.t === 'raise' ? (x.st > 0 && x.rc === 0 ? 'bet ' : 'raise ') + fmt(x.amt) : x.t;
    by[x.st].push(w + (x.allin ? ' (all-in)' : ''));
  }
  return by.map((l, i) => l.length ? N[i] + ': ' + l.join(', ') : '').filter(Boolean).join(' · ');
}
// Ghi một hand của bạn vào số liệu phân tích của người chơi acc
function coachRecord(acc, T, h, res, where) {
  const hs = T.heroSeat, a = acc.ana || (acc.ana = blankAna());
  const bbAmt = h.bbAmt || T.bbAmt, net = T.seats[hs].stack - h.start[hs], nb = net / bbAmt;
  const pos = h.pos[hs] || '', g = posGroup(pos), acts = h.acts || [], my = acts.filter(x => x.s === hs);
  a.n++; a.bb += nb;
  if (h.vpip[hs]) a.vpip++;
  if (h.pfr[hs]) a.pfr++;
  const P = a.pos[g] || (a.pos[g] = { n: 0, v: 0, bb: 0 });
  P.n++; P.bb += nb; if (h.vpip[hs]) P.v++;
  // Trước flop
  const pre = my.filter(x => x.st === 0), f = pre[0], isBB = pos === 'BB';
  if (f) {
    if (f.rc === 0 && !isBB && h.straddle !== hs) { a.limpO++; if (f.t === 'call') a.limp++; }
    if (f.rc === 0 && f.lim === 0 && ['CO', 'BTN', 'SB', 'BTN/SB'].includes(pos)) { a.stO++; if (f.t === 'raise') a.st++; }
    if (f.rc === 1) { a.tbO++; if (f.t === 'raise') a.tb++; if (isBB) { a.bbO++; if (f.t === 'fold') a.bbF++; } }
  }
  const op = pre.findIndex(x => x.t === 'raise' && x.rc === 0);
  if (op >= 0) { const nx = pre.slice(op + 1).find(x => x.facing && x.rc >= 2); if (nx) { a.f3O++; if (nx.t === 'fold') a.f3++; } }
  // Sau flop
  for (const x of my) if (x.st > 0) {
    if (x.t === 'raise') a.agg++; else if (x.t === 'call') a.call++; else if (x.t === 'check') a.chk++; else if (x.t === 'fold') a.pfold++;
  }
  const sawFlop = h.board.length >= 3 && (h.heroFold === undefined || h.heroFold >= 1);
  if (sawFlop) {
    a.flop++;
    const f1 = my.find(x => x.st === 1), last = acts.filter(x => x.st === 0 && x.t === 'raise').pop(), pfa = last ? last.s : -1;
    if (f1 && pfa === hs && !f1.facing) { a.cbO++; if (f1.t === 'raise') a.cb++; }
    if (f1 && pfa >= 0 && pfa !== hs && f1.facing && f1.lag === pfa && f1.las === 1 && f1.rc === 1) { a.fcbO++; if (f1.t === 'fold') a.fcb++; }
    if (h.sc && h.sc[hs] >= 0) { a.sd++; if (h.won[hs] > 0) a.sdW++; }
    if (my.some(x => x.st === 3 && x.t === 'call')) { a.rvO++; if (h.won[hs] > 0) a.rvW++; }
  }
  // Chơi lỏng hơn sau một pot thua lớn (dấu hiệu "tilt")
  if (a.tiltLeft > 0) { a.tiltLeft--; a.tiltN++; if (h.vpip[hs]) a.tiltV++; }
  if (nb <= -40) a.tiltLeft = 12;
  if (nb <= -20) {
    a.worst.push({ no: h.no, at: Date.now(), cards: h.hole[hs].slice(), board: h.board.slice(), pos, bb: Math.round(nb * 10) / 10, line: lineText(my, T.fmt), res, where });
    a.worst.sort((x, y) => (x.bb - y.bb) || (y.at - x.at)); // thua bằng nhau thì giữ hand gần đây hơn
    if (a.worst.length > 6) a.worst.length = 6;
  }
}

/* ---------- Đánh giá ---------- */
const cPct = (x, y) => y ? Math.round(x / y * 100) : null;
function coachMetrics(a) {
  const vp = cPct(a.vpip, a.n), pf = cPct(a.pfr, a.n);
  return [
    { k: 'vpip', w: 3, name: 'VPIP', v: vp, n: a.n, min: 30, lo: 18, hi: 28,
      what: 'Tỷ lệ hand bạn tự bỏ tiền vào pot trước flop (call hoặc raise, không tính blind bắt buộc). Ví dụ 25% là cứ 100 hand thì chơi 25 hand.',
      low: 'Bạn bỏ bài quá nhiều nên dễ bị đoán: hễ bạn vào pot là ai cũng biết bạn có bài to và bỏ bài. Hãy chơi thêm ở CO và Button các đôi nhỏ, A-x đồng chất, hai lá liền nhau đồng chất.',
      high: 'Bạn vào pot quá nhiều hand. Ở bàn 9 người, các bài như K-x, Q-x khác chất hay hai lá rời rạc thường thua về lâu dài. Ở UTG chỉ nên chơi khoảng 12–15% bài mạnh nhất, nới dần khi càng gần Button.' },
    { k: 'pfr', w: 2, name: 'PFR', v: pf, n: a.n, min: 30, lo: 14, hi: 22,
      what: 'Tỷ lệ hand bạn raise trước flop.',
      low: 'Bạn ít chủ động raise. Raise trước flop giúp thắng pot ngay khi người khác bỏ bài và giữ thế chủ động ở flop.',
      high: 'Bạn raise rất nhiều. Ở live người ta hay call theo, nên raise với bài yếu thường phải trả giá ở các vòng sau.' },
    { k: 'gap', w: 2, name: 'Chênh VPIP và PFR', v: vp !== null && pf !== null ? vp - pf : null, n: a.n, min: 30, lo: 0, hi: 8, unit: ' điểm',
      what: 'VPIP trừ PFR. Chênh càng lớn thì bạn vào pot bằng call càng nhiều, raise càng ít.',
      high: 'Bạn hay call trước flop thay vì raise. Khi là người vào pot đầu tiên, tập thói quen "raise hoặc bỏ", đừng chỉ theo.' },
    { k: 'limp', w: 2, name: 'Limp', v: cPct(a.limp, a.limpO), n: a.limpO, min: 15, lo: 0, hi: 12,
      what: 'Khi chưa ai raise, bạn chỉ bỏ đúng 1 BB để theo (limp) thay vì raise.',
      high: 'Bạn limp nhiều. Limp để người sau raise ép bạn bỏ bài và khó thắng pot. Bài đủ tốt để chơi thì raise khoảng 3–4 BB, cộng thêm 1 BB cho mỗi người đã limp trước.' },
    { k: 'steal', w: 1.5, name: 'Raise ở vị trí muộn', v: cPct(a.st, a.stO), n: a.stO, min: 12, lo: 30, hi: 55,
      what: 'Khi mọi người đã bỏ bài tới bạn ở CO, Button hoặc SB, bạn raise bao nhiêu phần trăm (để cướp blind).',
      low: 'Bạn bỏ lỡ cơ hội ở vị trí muộn. Ở Button có thể raise khoảng 40–50% hand khi mọi người đã bỏ, vì bạn được hành động sau cùng ở mọi vòng.',
      high: 'Bạn raise ở vị trí muộn rất nhiều. Nếu người ở blind hay đánh trả thì bớt các bài yếu nhất.' },
    { k: 'tb', w: 1.5, name: '3-bet', v: cPct(a.tb, a.tbO), n: a.tbO, min: 20, lo: 4, hi: 11,
      what: 'Khi có đúng một người raise trước bạn, bạn re-raise (gọi là 3-bet) bao nhiêu phần trăm.',
      low: 'Bị raise thì bạn gần như chỉ call hoặc bỏ. Hãy 3-bet bài mạnh (QQ trở lên, AK) để lấy thêm tiền, thỉnh thoảng 3-bet A-x đồng chất để đối thủ khó đọc.',
      high: 'Bạn 3-bet nhiều. Ở live, 3-bet quá rộng hay bị call và phải chơi pot lớn với bài trung bình.' },
    { k: 'f3', w: 1, name: 'Bỏ bài khi bị 3-bet', v: cPct(a.f3, a.f3O), n: a.f3O, min: 8, lo: 35, hi: 65,
      what: 'Sau khi bạn raise và bị người khác re-raise, bạn bỏ bài bao nhiêu phần trăm.',
      low: 'Bạn hiếm khi bỏ bài khi bị 3-bet. Ở live, 3-bet thường là bài mạnh, nên bỏ các bài yếu bạn đã raise rộng.',
      high: 'Bạn bỏ bài quá dễ khi bị 3-bet, người khác có thể re-raise để ép bạn. Với JJ, TT, AQ hãy cân nhắc call hoặc raise lại.' },
    { k: 'bbf', w: 1, name: 'Bỏ BB khi bị raise', v: cPct(a.bbF, a.bbO), n: a.bbO, min: 12, lo: 45, hi: 72,
      what: 'Khi bạn ở big blind và có người raise, bạn bỏ bài bao nhiêu phần trăm.',
      low: 'Bạn giữ big blind quá rộng. Call bài yếu ở BB rồi phải hành động trước suốt cả hand thường thua.',
      high: 'Bạn bỏ big blind quá nhiều. Bạn đã có sẵn 1 BB trong pot nên call được giá rẻ, nhất là khi người raise ngồi ở vị trí muộn.' },
    { k: 'af', w: 2, name: 'Độ chủ động sau flop (AF)', v: a.call ? Math.round(a.agg / a.call * 10) / 10 : (a.agg ? 9.9 : null), n: a.agg + a.call, min: 25, lo: 1.5, hi: 3.5, unit: '', max: 6,
      what: 'Số lần bet hoặc raise chia cho số lần call sau flop. Trên 1 là chủ động, dưới 1 là thụ động.',
      low: 'Sau flop bạn call nhiều hơn tố. Chơi thụ động thì chỉ thắng khi có bài, không thắng được nhờ đối thủ bỏ bài. Có bài tốt thì bet để lấy giá trị, đừng chỉ check rồi call.',
      high: 'Bạn tố rất nhiều sau flop. Ở live nhiều người hay call, nên bluff ít lại và bet với bài thật.' },
    { k: 'cb', w: 1.5, name: 'C-bet', v: cPct(a.cb, a.cbO), n: a.cbO, min: 12, lo: 50, hi: 78,
      what: 'Khi bạn là người raise trước flop, bạn bet tiếp ở flop (continuation bet) bao nhiêu phần trăm.',
      low: 'Bạn bỏ lỡ nhiều c-bet. Là người raise trước flop, bạn được coi là cầm bài mạnh hơn, một c-bet khoảng 1/3 đến 1/2 pot ở flop rời rạc (như K-7-2) thường đủ làm đối thủ bỏ bài.',
      high: 'Bạn c-bet gần như mọi flop, đối thủ quen sẽ đánh lại. Khi trượt bài, check bớt ở flop liền nhau hoặc nhiều lá cùng chất.' },
    { k: 'fcb', w: 1.5, name: 'Bỏ bài trước c-bet', v: cPct(a.fcb, a.fcbO), n: a.fcbO, min: 12, lo: 35, hi: 60,
      what: 'Khi đối thủ raise trước flop rồi bet tiếp ở flop, bạn bỏ bài bao nhiêu phần trăm.',
      low: 'Bạn ít khi bỏ bài trước c-bet nên dễ bị kéo vào pot lớn với bài yếu. Bỏ các bài không có đôi, không có cửa thùng hay cửa sảnh.',
      high: 'Bạn bỏ bài quá dễ trước c-bet. Người raise trước flop trượt flop khoảng 2/3 số lần, nên khi có đôi, cửa thùng hoặc cửa sảnh hãy call hoặc raise thường hơn.' },
    { k: 'wtsd', w: 2, name: 'Đi đến lật bài (WTSD)', v: cPct(a.sd, a.flop), n: a.flop, min: 25, lo: 22, hi: 33,
      what: 'Trong các hand bạn thấy flop, bao nhiêu phần trăm bạn theo đến lúc lật bài cuối.',
      low: 'Bạn bỏ cuộc sớm, đối thủ dễ bluff bạn ở turn và river.',
      high: 'Bạn theo đến cuối quá nhiều, hay gặp khi tiếc tiền đã bỏ vào pot. Từ turn trở đi, nếu đối thủ bet lớn mà bạn chỉ có một đôi yếu thì bỏ bài thường đúng hơn.' },
    { k: 'wsd', w: 2, name: 'Thắng khi lật bài (W$SD)', v: cPct(a.sdW, a.sd), n: a.sd, min: 15, lo: 50, hi: 100,
      what: 'Trong các lần theo đến lật bài, bạn thắng bao nhiêu phần trăm.',
      low: 'Bạn thua nhiều khi lật bài, dấu hiệu theo đến cuối với bài chưa đủ mạnh. Đọc cùng chỉ số WTSD: theo nhiều mà thắng ít là đang call quá tay.' },
    { k: 'rv', w: 1.5, name: 'Call ở river và thắng', v: cPct(a.rvW, a.rvO), n: a.rvO, min: 10, lo: 40, hi: 100,
      what: 'Khi bạn call cược ở river, bao nhiêu phần trăm bạn thắng pot.',
      low: 'Call ở river của bạn thường thua. Cược ở river của người chơi live thường là bài thật, nhất là từ người chơi chặt. Chỉ call khi bài bạn thắng được cả những bài đối thủ có thể đang bluff.' }
  ].map(m => {
    m.state = m.v === null || m.n < m.min ? 'few' : m.v < m.lo ? 'low' : m.v > m.hi ? 'high' : 'ok';
    const span = Math.max(1, m.hi - m.lo);
    m.sev = m.state === 'low' ? m.w * (m.lo - m.v) / Math.min(span, 15) : m.state === 'high' ? m.w * (m.v - m.hi) / Math.min(span, 15) : 0;
    return m;
  });
}
function coachExtra(a) {
  const out = [], P = a.pos;
  const vr = a.n ? a.vpip / a.n : 0;
  if (a.tiltN >= 12) {
    const tv = a.tiltV / a.tiltN;
    if (tv - vr >= 0.08) out.push({ sev: 2.5 * (tv - vr) * 10, name: 'Chơi lỏng hơn sau pot thua lớn',
      txt: `Trong 12 hand ngay sau một pot thua từ 40 BB trở lên, bạn vào pot ${Math.round(tv * 100)}% so với ${Math.round(vr * 100)}% bình thường. Đây là dấu hiệu "tilt" (cay cú muốn gỡ). Sau pot thua lớn, hãy đứng dậy nghỉ vài hand hoặc chỉ chơi bài thật mạnh.` });
  }
  const ep = P.EP;
  if (ep && ep.n >= 20 && ep.v / ep.n > 0.2) out.push({ sev: (ep.v / ep.n - 0.2) * 20, name: 'Chơi nhiều ở vị trí đầu',
    txt: `Ở UTG bạn vào pot ${Math.round(ep.v / ep.n * 100)}% số hand. Còn 8 người hành động sau bạn nên bài phải mạnh hơn, thường chỉ khoảng 12–15%: đôi từ 77, AK, AQ, AJ đồng chất, KQ đồng chất.` });
  const bt = P.BTN;
  if (bt && bt.n >= 25 && bt.bb < 0) out.push({ sev: 1.5, name: 'Button đang lỗ',
    txt: `Button là vị trí có lợi nhất vì bạn hành động sau cùng ở mọi vòng, nhưng bạn đang lỗ ${Math.abs(Math.round(bt.bb / bt.n * 100))} BB/100 hand ở đây. Hãy raise nhiều hơn khi mọi người đã bỏ bài, và bet khi đối thủ check cho bạn.` });
  return out;
}

/* ---------- Giao diện ---------- */
function coachEsc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function coachHTML(a, who) {
  a = a || blankAna();
  const M = coachMetrics(a), X = coachExtra(a), bb100 = a.n ? a.bb / a.n * 100 : 0;
  const u = m => m.unit === undefined ? '%' : m.unit;
  const leaks = M.filter(m => m.sev > 0).map(m => ({ sev: m.sev, name: m.name, txt: m.state === 'low' ? m.low : m.high, num: `Bạn: ${m.v}${u(m)} · tham khảo ${m.lo}–${m.hi === 100 ? 'trở lên' : m.hi + u(m)}` }))
    .concat(X).sort((x, y) => y.sev - x.sev);
  const goods = M.filter(m => m.state === 'ok');
  const sg = v => (v > 0 ? '+' : '') + v.toFixed(1), cl = v => v >= 0 ? 'pos-n' : 'neg-n';
  let html = `<div class="coach"><div class="ch-top"><div><b>${a.n.toLocaleString('en-US')}</b><span>hand đã phân tích${who ? ' của ' + coachEsc(who) : ''}</span></div>`
    + `<div><b class="${a.n ? cl(a.bb) : ''}">${a.n ? sg(a.bb) : '–'}</b><span>BB thắng/thua tổng cộng</span></div>`
    + `<div><b class="${a.n >= 100 ? cl(bb100) : 'muted'}">${a.n >= 100 ? sg(bb100) : '–'}</b><span>${a.n >= 100 ? 'BB mỗi 100 hand' : 'BB mỗi 100 hand (cần 100 hand)'}</span></div></div>`;
  if (a.n < 30) html += `<p class="ch-note">Cần ít nhất 30 hand để bắt đầu có nhận xét, càng nhiều hand càng đúng. Hiện mới có ${a.n} hand. Cứ chơi tiếp, phần này tự cập nhật sau mỗi hand.</p>`;
  html += `<h3>Nên sửa trước</h3>` + (leaks.length ? `<ol class="leaks">${leaks.slice(0, 4).map(l => `<li><b>${coachEsc(l.name)}</b>${l.num ? `<span>${coachEsc(l.num)}</span>` : ''}<p>${coachEsc(l.txt)}</p></li>`).join('')}</ol>`
    : `<p class="muted">${a.n < 30 ? 'Chưa đủ số liệu.' : 'Chưa thấy điểm nào lệch rõ so với mức tham khảo.'}</p>`);
  if (goods.length) html += `<h3>Đang làm tốt</h3><p class="goods">${goods.map(m => `<span>${coachEsc(m.name)} ${m.v}${u(m)}</span>`).join('')}</p>`;
  html += `<h3>Chỉ số chi tiết</h3><div class="mgrid">${M.map(m => {
    const mx = m.max || 100, L = m.lo / mx * 100, W = (Math.min(m.hi, mx) - m.lo) / mx * 100, V = m.v === null ? null : Math.min(100, Math.max(0, m.v / mx * 100));
    const tag = { ok: 'Ổn', low: 'Thấp', high: 'Cao', few: 'Chưa đủ mẫu' }[m.state];
    return `<div class="m ${m.state}"><span>${coachEsc(m.name)}</span><b>${m.v === null ? '–' : m.v + u(m)}</b><i>${tag} · tham khảo ${m.lo}–${m.hi === 100 ? '100' : m.hi}${u(m)} · ${m.n} lần</i><div class="gauge"><em style="left:${L}%;width:${W}%"></em>${V === null ? '' : `<s style="left:${V}%"></s>`}</div></div>`;
  }).join('')}</div>`;
  const rows = POS_GROUPS.map(([k, nm]) => ({ k, nm, p: a.pos[k] })).filter(r => r.p && r.p.n);
  if (rows.length) {
    const POS_MIN = 15, big = rows.filter(r => r.p.n >= POS_MIN);
    const mx = Math.max(10, ...big.map(r => Math.abs(r.p.bb / r.p.n * 100)));
    html += `<h3>Theo vị trí</h3><div class="posrows">${rows.map(r => {
      const v = r.p.bb / r.p.n * 100, w = Math.abs(v) / mx * 50, few = r.p.n < POS_MIN;
      return `<div${few ? ' class="few"' : ''}><span>${coachEsc(r.nm)}<i>${r.p.n} hand · vào pot ${Math.round(r.p.v / r.p.n * 100)}%</i></span><div class="pbar">${few ? '' : `<em class="${v >= 0 ? 'up' : 'dn'}" style="${v >= 0 ? 'left:50%' : 'right:50%'};width:${w}%"></em>`}</div><b class="${few ? 'muted' : v >= 0 ? 'pos-n' : 'neg-n'}">${few ? '–' : (v > 0 ? '+' : '') + v.toFixed(0)}</b></div>`;
    }).join('')}</div><p class="fine">Số bên phải là BB thắng hoặc thua mỗi 100 hand ở vị trí đó, hiện khi đã có từ ${POS_MIN} hand. Big blind và small blind lỗ là bình thường vì phải bỏ tiền bắt buộc.</p>`;
  }
  if (a.worst.length) html += `<h3>Hand nên xem lại</h3><div class="worst">${a.worst.map(w => `<div><b class="neg-n">${w.bb} BB</b><span>Hand #${w.no} · ${new Date(w.at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })} · ${coachEsc(w.where || '')} · ${coachEsc(w.pos)} · ${w.cards.map(cardText).join(' ')}${w.board.length ? ' · bàn ' + w.board.map(cardText).join(' ') : ''}</span><span>${coachEsc(w.line)}</span><span class="muted">${coachEsc(w.res || '')}</span></div>`).join('')}</div><p class="fine">Các pot thua từ 20 BB trở lên. Tự hỏi: lúc đó đối thủ có thể cầm những bài nào, và bài của mình thắng được bao nhiêu trong số đó.</p>`;
  html += `<details class="gloss"><summary>Giải thích các chỉ số</summary>${M.map(m => `<p><b>${coachEsc(m.name)}:</b> ${coachEsc(m.what)}</p>`).join('')}<p><b>BB/100:</b> số big blind thắng hoặc thua trung bình mỗi 100 hand, dùng để so sánh giữa các mức cược khác nhau.</p><p class="muted">Mức tham khảo là con số phổ biến của người chơi thắng ở cash live bàn 9 người, chỉ để định hướng, không phải luật cứng. Số liệu gộp cả cash game và giải đấu của người chơi này.</p></details></div>`;
  return html;
}
