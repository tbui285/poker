'use strict';
/* Thế giới bên ngoài ván bài: casino, người chơi đến/đi/nghỉ, giải đấu nhiều bàn. */

const NAMES = {
  kh: ['Sokha', 'Dara', 'Vannak', 'Rithy', 'Bopha', 'Pisey', 'Chanthou', 'Visal', 'Sopheak', 'Kosal', 'Sambath', 'Vuthy'],
  cn: ['Wei', 'Li Ming', 'Zhang Hao', 'Chen Jie', 'Wang Lei', 'Liu Yang', 'Huang Bo', 'Zhou Tao', 'Lin Feng', 'Xu Jun', 'Ah Seng', 'Kelvin', 'Vincent', 'Jason'],
  kr: ['Min-jun', 'Ji-hoon', 'Seo-yeon', 'Dong-hyun', 'Jae-won', 'Sung-min', 'Hyun-woo'],
  vn: ['Minh', 'Tuấn', 'Hùng', 'Long', 'Hải', 'Phong', 'Khoa', 'Duy', 'Quân', 'Thảo', 'Nam', 'Vy'],
  jp: ['Kenji', 'Takeshi', 'Yuki', 'Hiroshi', 'Daisuke', 'Ryo', 'Sho'],
  th: ['Somchai', 'Anan', 'Niran', 'Kittisak', 'Prasert', 'Chai'],
  my: ['Ah Kow', 'Darren', 'Wilson', 'Raymond', 'Eddie', 'Marcus'],
  west: ['Mike', 'Dave', 'Tom', 'Steve', 'Pierre', 'Hans', 'Lars', 'Oliver', 'Ben', 'Marco', 'Luca', 'Ivan', 'Rob', 'Sean'],
  ph: ['Paolo', 'Jun', 'Mark', 'Rico', 'Carlo', 'Jomar', 'Bong', 'Migs', 'Enzo', 'Joey', 'Ramon', 'Dindo', 'Jessa', 'Kat'],
  us: ['Mike', 'Chris', 'Tony', 'Dave', 'Bill', 'Ashley', 'Jamal', 'Brian', 'Kevin', 'Sarah', 'Ray', 'Hank', 'Tyler', 'Derek', 'Nicole', 'Gus', 'Danny', 'Wes'],
  latam: ['Carlos', 'Luis', 'Diego', 'Mateo', 'Javier', 'Ana'],
  au: ['Liam', 'Jack', 'Noah', 'Chloe', 'Mitch', 'Josh', 'Nathan', 'Sam', 'Ruby', 'Callum', 'Bazza', 'Tahlia', 'Hamish'],
  eu: ['Jan', 'Petr', 'Lukáš', 'Tomáš', 'Matěj', 'Klaus', 'Stefan', 'Dmitri', 'Sergei', 'Pavel', 'Jakub', 'Andreas', 'Florian', 'Bartek', 'Marek', 'Giulia', 'Anna']
};
const AVA = ['#b83227', '#2e86de', '#1e9e5a', '#8e44ad', '#d35400', '#138d7a', '#a87a12', '#40576d', '#c2367a', '#5f4bd8', '#0c8f7a', '#c4573a', '#6b4f3a', '#a1283b'];
const BREAKS = [
  { say: 'đứng dậy đi hút thuốc', tag: 'Đi hút thuốc', h: [3, 7] },
  { say: 'đi vệ sinh', tag: 'Đi vệ sinh', h: [2, 4] },
  { say: 'ra ngoài nghe điện thoại', tag: 'Nghe điện thoại', h: [1, 6] },
  { say: 'đi ăn tối, để chip lại trên bàn', tag: 'Đi ăn', h: [10, 20] },
  { say: 'ra quầy cage đổi tiền', tag: 'Ra cage', h: [3, 6] },
  { say: 'đi lấy nước uống', tag: 'Lấy nước', h: [1, 3] },
  { say: 'qua bàn baccarat đánh vài ván', tag: 'Chơi baccarat', h: [6, 15] },
  { say: 'ra ngoài hít thở cho tỉnh', tag: 'Ra ngoài', h: [2, 5] }
];
const TOUR_POOL = { tag: 30, nit: 20, lag: 14, fish: 20, station: 8, maniac: 4, whale: 4 };

function T4(a) { // 4 giải mẫu cho mỗi casino
  return [
    { id: 'daily', name: a[0], start: a[1], buy: a[2], fee: a[3], stack: 20000, lvl: 20, field: a[4], late: 6, str: 'std' },
    { id: 'turbo', name: a[5], start: a[6], buy: a[7], fee: a[8], stack: 10000, lvl: 10, field: a[9], late: 4, str: 'turbo' },
    { id: 'deep', name: a[10], start: a[11], buy: a[12], fee: a[13], stack: 30000, lvl: 30, field: a[14], late: 8, str: 'std' },
    { id: 'sng', name: 'Sit & Go 9 người', start: null, buy: a[15], fee: a[16], stack: 5000, lvl: 8, field: [9, 9], late: 0, str: 'sng', sng: true }
  ];
}
const CASINOS = [
  {
    id: 'naga', name: 'NagaWorld', city: 'Phnom Penh, Campuchia', straddle: true,
    names: ['kh', 'cn', 'cn', 'kr', 'vn', 'jp', 'th', 'west', 'my'],
    pool: { fish: 28, station: 16, whale: 9, tag: 20, lag: 11, nit: 10, maniac: 6 },
    dealers: ['Sophea', 'Dara', 'Chenda', 'Vibol', 'Sreymom', 'Rathana', 'Kanha', 'Piseth', 'Bopha'],
    note: 'Phòng poker đông khách châu Á. Nhiều người chơi giải trí, pot hay có nhiều người theo, straddle UTG rất thường gặp.',
    cash: [
      { sb: 1, bb: 3, min: 100, max: 500, rake: .05, cap: 5 },
      { sb: 2, bb: 5, min: 200, max: 1000, rake: .05, cap: 8 },
      { sb: 5, bb: 10, min: 500, max: 2000, rake: .05, cap: 10 },
      { sb: 10, bb: 20, min: 1000, max: 4000, rake: .05, cap: 15 }
    ],
    tours: T4(['Daily Deepstack', 14, 100, 10, [40, 75], 'Turbo buổi tối', 21, 55, 10, [25, 45], 'Weekend Deepstack', 12, 300, 30, [90, 160], 50, 5])
  },
  {
    id: 'okada', name: 'Okada Manila', city: 'Manila, Philippines', straddle: true,
    names: ['ph', 'ph', 'ph', 'cn', 'kr', 'jp', 'west'],
    pool: { fish: 25, station: 17, whale: 6, tag: 24, lag: 13, nit: 10, maniac: 5 },
    dealers: ['Joy', 'Kristine', 'Ailene', 'Rhea', 'Jerome', 'Lovely', 'Arnel'],
    note: 'Khách địa phương chơi khá hung, nhiều reg trẻ, buổi tối cuối tuần rất đông.',
    cash: [
      { sb: 1, bb: 2, min: 100, max: 400, rake: .05, cap: 6 },
      { sb: 2, bb: 5, min: 200, max: 1000, rake: .05, cap: 8 },
      { sb: 5, bb: 10, min: 500, max: 2000, rake: .05, cap: 10 }
    ],
    tours: T4(['Daily NLH', 13, 80, 10, [35, 70], 'Midnight Turbo', 22, 50, 8, [25, 40], 'Manila Deepstack', 12, 250, 30, [100, 180], 50, 5])
  },
  {
    id: 'aria', name: 'Aria', city: 'Las Vegas, Mỹ', straddle: false,
    names: ['us', 'us', 'us', 'latam', 'west', 'cn'],
    pool: { fish: 24, station: 14, whale: 3, tag: 28, lag: 12, nit: 16, maniac: 3 },
    dealers: ['Rosa', 'Kevin', 'Tamika', 'Joe', 'Linh', 'Marcus', 'Dana'],
    note: 'Pha trộn khách du lịch và reg địa phương. Nhiều người chơi chặt kiểu "nit Vegas", ít straddle.',
    cash: [
      { sb: 1, bb: 3, min: 100, max: 500, rake: .10, cap: 5 },
      { sb: 2, bb: 5, min: 200, max: 1000, rake: .10, cap: 5 },
      { sb: 5, bb: 10, min: 500, max: 3000, rake: .10, cap: 6 }
    ],
    tours: T4(['Daily 11AM', 11, 125, 15, [45, 90], 'Evening Turbo', 19, 80, 15, [30, 55], 'Sunday Deepstack', 12, 300, 40, [120, 200], 60, 10])
  },
  {
    id: 'crown', name: 'Crown', city: 'Melbourne, Úc', straddle: true,
    names: ['au', 'au', 'au', 'cn', 'vn', 'west'],
    pool: { fish: 23, station: 15, whale: 5, tag: 27, lag: 14, nit: 12, maniac: 4 },
    dealers: ['Emma', 'Tran', 'Josh', 'Mei', 'Harriet', 'Paul'],
    note: 'Phòng lớn, tốc độ ổn định, khách Úc thích chơi aggressive, cuối tuần có nhiều người Việt.',
    cash: [
      { sb: 1, bb: 3, min: 100, max: 500, rake: .05, cap: 6 },
      { sb: 2, bb: 5, min: 200, max: 1000, rake: .05, cap: 8 },
      { sb: 5, bb: 10, min: 500, max: 2500, rake: .05, cap: 10 }
    ],
    tours: T4(['Daily Deepstack', 13, 100, 15, [40, 80], 'Late Night Turbo', 22, 60, 10, [25, 45], 'Weekend Major', 12, 350, 40, [110, 190], 50, 8])
  },
  {
    id: 'kings', name: "King's Resort", city: 'Rozvadov, Séc', straddle: false,
    names: ['eu', 'eu', 'eu', 'west'],
    pool: { fish: 22, station: 12, whale: 3, tag: 30, lag: 14, nit: 14, maniac: 5 },
    dealers: ['Petra', 'Ondřej', 'Klára', 'Martin', 'Lenka', 'Radek'],
    note: 'Thánh địa giải đấu châu Âu. Cash game có nhiều reg kỹ thuật tốt, tournament field đông.',
    cash: [
      { sb: 1, bb: 2, min: 100, max: 400, rake: .05, cap: 8 },
      { sb: 2, bb: 5, min: 200, max: 1000, rake: .05, cap: 10 },
      { sb: 5, bb: 10, min: 500, max: 2000, rake: .05, cap: 12 }
    ],
    tours: T4(['Daily Deepstack', 18, 100, 10, [50, 100], 'Turbo', 21, 50, 10, [30, 60], 'Weekend Main', 13, 300, 30, [150, 260], 50, 5])
  }
];

const STD_LV = [[100, 200], [200, 300], [200, 400], [300, 500], [300, 600], [400, 800], [500, 1000], [600, 1200], [800, 1600], [1000, 2000], [1200, 2400], [1500, 3000], [2000, 4000], [2500, 5000], [3000, 6000], [4000, 8000], [5000, 10000], [6000, 12000], [8000, 16000], [10000, 20000], [12000, 24000], [15000, 30000], [20000, 40000], [25000, 50000], [30000, 60000], [40000, 80000], [50000, 100000], [60000, 120000], [80000, 160000], [100000, 200000], [150000, 300000], [200000, 400000], [300000, 600000], [400000, 800000]];
const SNG_LV = [[25, 50], [50, 100], [75, 150], [100, 200], [150, 300], [200, 400], [300, 600], [400, 800], [500, 1000], [600, 1200], [800, 1600], [1000, 2000], [1500, 3000], [2000, 4000], [3000, 6000], [4000, 8000], [5000, 10000], [6000, 12000], [8000, 16000], [10000, 20000]];
function makeLevels(def) {
  const base = def.str === 'sng' ? SNG_LV : STD_LV, k = def.str === 'turbo' ? 0.5 : 1;
  const r = x => Math.max(25, Math.round(x * k / 25) * 25);
  return base.map((l, i) => {
    const sb = r(l[0]), bb = r(l[1]);
    const ante = def.str === 'sng' ? (i >= 3 ? bb : 0) : (i >= 1 ? bb : 0);
    return { sb, bb, ante };
  });
}

const fmtUSD = n => (n < 0 ? '−$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const fmtChips = n => Math.round(n).toLocaleString('en-US');
function shuffleArr(a) { for (let i = a.length - 1; i > 0; i--) { const j = rint(i + 1); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function weighted(o) { let t = 0; for (const k in o) t += o[k]; let r = rnd() * t; for (const k in o) { r -= o[k]; if (r <= 0) return k; } return Object.keys(o)[0]; }
function poisson(l) { if (l <= 0) return 0; let L = Math.exp(-l), k = 0, p = 1; do { k++; p *= rnd(); } while (p > L && k < 50); return k - 1; }
let PID = 0;
function usedNames(T) {
  const u = new Set(T.seats.filter(Boolean).map(p => p.name));
  if (T.tour) T.tour.virtual.forEach(p => u.add(p.name));
  return u;
}
function newAI(T, pool) {
  const used = usedNames(T); let name = '';
  for (let t = 0; t < 60 && !name; t++) {
    const nm = pick(NAMES[pick(T.casino.names)]) + ' ' + String.fromCharCode(65 + rint(26)) + '.';
    if (!used.has(nm)) name = nm;
  }
  if (!name) name = 'Khách ' + (++PID);
  return {
    id: ++PID, name, style: weighted(pool), stack: 0, status: 'active', color: pick(AVA),
    hands: 0, vpipN: 0, pfrN: 0, buyin: 0, leaveAt: 0, breakRate: 0.004 + rnd() * 0.014,
    awayLeft: 0, awayHands: 0, awayReason: '', isHero: false
  };
}
function busyness(hour) { if (hour >= 20 || hour < 2) return 1; if (hour < 5) return .7; if (hour < 11) return .3; if (hour < 16) return .5; return .75; }
function cashUnit(st) { return st.bb <= 5 ? 1 : 5; }
function stackDraw(st) {
  const u = cashUnit(st), r = rnd(); let x;
  if (r < 0.2) x = st.min + (st.max - st.min) * rnd() * 0.5;
  else if (r < 0.75) x = st.max * (0.55 + rnd() * 0.65);
  else x = st.max * (1.2 + rnd() * 1.8); // người đã thắng từ trước
  return Math.max(st.min, Math.round(x / u) * u);
}
function buyinDraw(st) {
  const u = cashUnit(st), r = rnd();
  const x = r < 0.5 ? st.max : r < 0.8 ? st.min + (st.max - st.min) * (0.3 + rnd() * 0.6) : st.min;
  return Math.max(st.min, Math.round(x / u) * u);
}
function hhmm(min) { const m = ((Math.floor(min) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function stakeLabel(st) { return `$${st.sb}-${st.bb}`; }
const casinoById = id => CASINOS.find(c => c.id === id) || CASINOS[0];

/* ================= NGƯỜI CHƠI AI CỐ ĐỊNH, CÓ TRÍ NHỚ =================
   WORLD giữ mọi người chơi AI qua các lần chơi: tên, quốc tịch, lối chơi, bankroll riêng.
   Họ tích lũy kinh nghiệm (giỏi dần), ghi nhớ lối chơi của từng tài khoản người thật đã ngồi chung,
   và cũng "chơi" ngoài màn hình theo thời gian thật nên bankroll, trình độ thay đổi giữa các lần bạn ghé. */
let WORLD = null, ACC_ID = '', HUD = null;
const NAT = { kh: 'Campuchia', cn: 'Trung Quốc', kr: 'Hàn Quốc', vn: 'Việt Nam', jp: 'Nhật Bản', th: 'Thái Lan', my: 'Malaysia', west: 'châu Âu', ph: 'Philippines', us: 'Mỹ', latam: 'Mỹ Latinh', au: 'Úc', eu: 'châu Âu' };
// reg: chơi gần như mỗi ngày, rec: khách địa phương chơi giải trí, tour: hay đi nhiều casino
const MIX = { naga: { reg: 18, rec: 62, tour: 20 }, okada: { reg: 26, rec: 57, tour: 17 }, aria: { reg: 30, rec: 45, tour: 25 }, crown: { reg: 26, rec: 56, tour: 18 }, kings: { reg: 34, rec: 40, tour: 26 } };
const KIND_POOL = {
  reg: { tag: 40, lag: 22, nit: 28, maniac: 3, station: 3, fish: 4 },
  rec: { fish: 34, station: 22, whale: 9, maniac: 7, nit: 10, tag: 13, lag: 5 }
};
// Tiếng tăm ban đầu trong cộng đồng (VPIP, PFR, tần suất tấn công sau flop, tỷ lệ bỏ bài khi bị cược),
// lấy theo số đo từ 12.000 hand mô phỏng của từng kiểu người chơi
const OBS = { nit: [.10, .08, .48, .28], tag: [.16, .15, .56, .30], lag: [.22, .20, .60, .32], fish: [.33, .07, .36, .32], station: [.45, .03, .30, .32], maniac: [.43, .33, .57, .39], whale: [.33, .16, .44, .31] };
const TILT_SAY = ['đập tay xuống bàn, lẩm bẩm chửi dealer.', 'mặt đỏ gay sau ván thua, gọi thêm bia.', 'than "bad beat" cả phút với người ngồi cạnh.', 'ném bài về phía dealer hơi mạnh tay.', 'thở dài, ngồi ôm đầu một lúc.'];
const XP_SCALE = 20000;
function gauss() { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
// Trình độ = năng khiếu × độ chín kinh nghiệm. Người có năng khiếu cao càng chơi nhiều càng giỏi, người kém thì giỏi lên rất chậm
function skillOf(p) { return clamp(p.talent * (0.3 + 0.7 * (1 - Math.exp(-p.xp / XP_SCALE))), 0.05, 0.97); }
const blankRd = () => ({ h: 0, v: 0, p: 0, a: 0, c: 0, fb: 0, ff: 0, m: 0 });
function seedStats(style, n) {
  const o = OBS[style] || OBS.tag, m = n * 0.6, fb = n * 0.35, a = m * o[2], ff = fb * o[3];
  return { h: n, v: Math.round(n * o[0]), p: Math.round(n * o[1]), a: Math.round(a), c: Math.round(Math.max(0, m - a - ff)), fb: Math.round(fb), ff: Math.round(ff), m: 0 };
}
function genPlayer(W, cid, kind, used) {
  const c = casinoById(cid);
  kind = kind || weighted(MIX[cid] || MIX.naga);
  const nat = pick(kind === 'tour' && rnd() < 0.45 ? pick(CASINOS).names : c.names);
  used = used || new Set(Object.values(W.players).map(p => p.name));
  let name = '';
  for (let t = 0; t < 80 && !name; t++) { const nm = pick(NAMES[nat]) + ' ' + String.fromCharCode(65 + rint(26)) + '.'; if (!used.has(nm)) name = nm; }
  if (!name) name = pick(NAMES[nat]) + ' ' + (W.seq + 1);
  used.add(name);
  const style = kind === 'tour' ? weighted(c.pool) : weighted(KIND_POOL[kind]);
  let talent = kind === 'reg' ? 0.55 + rnd() * 0.42 : kind === 'rec' ? 0.15 + rnd() * 0.5 : 0.25 + rnd() * 0.65;
  if (style === 'fish' || style === 'station' || style === 'whale') talent = Math.min(talent, 0.2 + rnd() * 0.45);
  if (style === 'maniac') talent = Math.min(talent, 0.3 + rnd() * 0.45);
  const xp = Math.round(kind === 'reg' ? 30000 + rnd() * 350000 : kind === 'rec' ? 300 + rnd() * rnd() * 40000 : 2000 + rnd() * 150000);
  const lvl = Math.min(c.cash.length - 1, +weighted(kind === 'reg' ? { 0: 30, 1: 35, 2: 25, 3: 10 } : style === 'whale' ? { 1: 25, 2: 40, 3: 35 } : { 0: 58, 1: 28, 2: 10, 3: 4 }));
  const mx = c.cash[lvl].max;
  const id = 'p' + (++W.seq);
  const p = W.players[id] = {
    id, name, nat, home: cid, kind, style, talent: +talent.toFixed(3), xp, lvl,
    bank: Math.round(mx * (kind === 'reg' ? 15 + rnd() * 45 : style === 'whale' ? 20 + rnd() * 80 : kind === 'tour' ? 5 + rnd() * 35 : 2 + rnd() * 16)),
    vol: Math.round(kind === 'reg' ? 150 + rnd() * 250 : kind === 'rec' ? 5 + rnd() * 55 : 10 + rnd() * 110), // hand/ngày
    inc: Math.round(kind === 'reg' ? rnd() * 40 : style === 'whale' ? 300 + rnd() * 1500 : 20 + rnd() * 180), // thu nhập ngoài poker $/ngày
    h0: pick([12, 14, 16, 19, 20, 21, 22, 23, 0, 2]), // giờ hay có mặt
    tilt: +clamp(rnd() * 0.5 + (['maniac', 'whale', 'fish'].includes(style) ? 0.25 : 0) - talent * 0.3, 0.02, 0.9).toFixed(2),
    brk: +(0.004 + rnd() * 0.014).toFixed(4), color: pick(AVA),
    st: seedStats(style, kind === 'tour' ? 60 : 300), rd: {}, born: Date.now(), seen: 0, sess: 0, evo: ''
  };
  evolve(p);
  return p;
}
function createWorld() {
  const W = { ver: 1, seq: 0, last: Date.now(), players: {} }, used = new Set();
  for (const c of CASINOS) for (let i = 0; i < 70; i++) genPlayer(W, c.id, null, used);
  return W;
}
function evolve(p) {
  const L = casinoById(p.home).cash, sk = skillOf(p);
  p.lvl = Math.min(p.lvl, L.length - 1);
  // Reg giữ bankroll khoảng 8 đến 40 buy-in: thắng thì lên mức cao hơn, thua thì xuống
  if (p.kind === 'reg') {
    if (p.lvl < L.length - 1 && p.bank > L[p.lvl + 1].max * 40) p.lvl++;
    else if (p.lvl > 0 && p.bank < L[p.lvl].max * 8) p.lvl--;
  } else if (p.lvl > 0 && p.bank < L[p.lvl].min * 2) p.lvl--;
  // Chơi đủ lâu và có năng khiếu thì bỏ được thói quen xấu
  if ((p.style === 'fish' || p.style === 'station') && sk > 0.5) { p.evo = p.style; p.style = rnd() < 0.6 ? 'tag' : 'nit'; }
  else if (p.style === 'maniac' && sk > 0.55) { p.evo = p.style; p.style = 'lag'; }
}
// Thời gian ngoài đời trôi qua giữa các lần bạn chơi: AI vẫn chơi ở nơi khác, thắng thua theo trình độ, có thu nhập
function worldTick(W) {
  const now = Date.now(), days = clamp((now - (W.last || now)) / 864e5, 0, 60);
  W.last = now;
  if (days < 0.01) return;
  for (const id in W.players) {
    const p = W.players[id], L = casinoById(p.home).cash, st = L[Math.min(p.lvl, L.length - 1)];
    const n = p.vol * days * (0.4 + rnd() * 1.2);
    p.xp = Math.round(p.xp + n);
    const n100 = n / 100, wr = 25 * (skillOf(p) - 0.5) - 3; // bb/100 sau rake
    if (n100 > 0.05) p.bank += st.bb * (wr * n100 + 85 * Math.sqrt(n100) * gauss());
    p.bank = Math.max(0, Math.round(p.bank + p.inc * days));
    evolve(p);
  }
}
function hourFit(h0, hour) { const d = Math.min(Math.abs(h0 - hour), 24 - Math.abs(h0 - hour)); return d <= 3 ? 1 : d <= 6 ? 0.55 : 0.25; }
function busyPids(T) {
  const u = new Set(T.gone || []);
  T.seats.forEach(p => p && p.pid && u.add(p.pid));
  if (T.tour) T.tour.virtual.forEach(p => p.pid && u.add(p.pid));
  return u;
}
// Chọn người sẽ xuất hiện: khách quen của casino, đúng mức tiền họ hay chơi, đúng giờ họ hay đi, đủ tiền trong ví
function drawProfile(T, k, cost) {
  const W = WORLD; if (!W) return null;
  const cid = T.casino.id, L = T.casino.cash, hour = Math.floor(T.clock / 60) % 24, used = busyPids(T);
  const cand = [], wt = []; let tot = 0;
  for (const id in W.players) {
    const p = W.players[id]; if (used.has(id)) continue;
    let x = p.home === cid ? (p.kind === 'reg' ? 1 : p.kind === 'rec' ? 0.6 : 0.3) : (p.kind === 'tour' ? 0.05 : 0);
    if (!x) continue;
    if (k >= 0) {
      if (p.bank < L[k].min) continue;
      const d = Math.abs(Math.min(p.lvl, L.length - 1) - k);
      x *= d === 0 ? 1 : d === 1 ? 0.22 : 0.03;
    } else {
      if (p.bank < cost) continue;
      x *= p.kind === 'reg' ? 0.9 : 0.7;
    }
    x *= hourFit(p.h0, hour);
    cand.push(p); wt.push(x); tot += x;
  }
  if (!cand.length || rnd() < 0.04) return null;
  let r = rnd() * tot;
  for (let i = 0; i < cand.length; i++) { r -= wt[i]; if (r <= 0) return cand[i]; }
  return cand[cand.length - 1];
}
function pickProfile(T, k, cost) {
  if (!WORLD) return null;
  let p = drawProfile(T, k, cost);
  if (p) return p;
  const cid = T.casino.id; let n = 0;
  for (const id in WORLD.players) if (WORLD.players[id].home === cid) n++;
  if (n >= 320) return null;
  p = genPlayer(WORLD, cid, null); // gương mặt mới lần đầu tới casino
  if (k >= 0) { p.lvl = k; const st = T.casino.cash[k]; if (p.bank < st.max) p.bank = Math.round(st.max * (1.5 + rnd() * 6)); }
  else if (p.bank < cost * 3) p.bank = Math.round(cost * (3 + rnd() * 10));
  return p;
}
function seatOf(prof) {
  return {
    id: ++PID, pid: prof.id, name: prof.name, style: prof.style, sk: skillOf(prof), tiltP: prof.tilt, tilt: 0, kind: prof.kind,
    stack: 0, status: 'active', color: prof.color, hands: 0, vpipN: 0, pfrN: 0, buyin: 0, leaveAt: 0,
    breakRate: prof.brk, awayLeft: 0, awayHands: 0, awayReason: '', isHero: false
  };
}
const profOf = p => (WORLD && p && p.pid) ? WORLD.players[p.pid] || null : null;
function hudOf(prof) { return HUD[prof.id] || (HUD[prof.id] = Object.assign(blankRd(), { won: 0, last: 0 })); }
function rdOf(prof) { return prof.rd[ACC_ID] || (prof.rd[ACC_ID] = blankRd()); }
// Một lần ngồi chung bàn với bạn
function meet(p) {
  const prof = profOf(p); if (!prof) return;
  prof.seen = Date.now(); prof.sess++;
  if (ACC_ID) rdOf(prof).m++;
  if (HUD) { const d = hudOf(prof); d.m++; d.last = Date.now(); }
}
// AI đọc đối thủ: với bạn là những gì họ đã ghi nhớ qua các lần ngồi chung, với AI khác là tiếng tăm trong cộng đồng.
// Người giỏi dùng thông tin này nhiều, người kém gần như bỏ qua.
function makeReader(T) {
  return (s, o) => {
    const me = T.seats[s], q = T.seats[o];
    if (!WORLD || !me || !q || me.isHero) return null;
    const sk = skOf(me), mp = profOf(me); let d = null, w = 0;
    if (q.isHero) { d = mp && mp.rd[ACC_ID]; if (d && d.h) w = sk * d.h / (d.h + 60); }
    else { const qp = profOf(q); d = qp && qp.st; if (d && d.h) w = sk * (mp && mp.home === qp.home ? 1 : 0.55) * Math.min(1, d.h / 250); }
    if (!w) return null;
    const pa = d.a + d.c + d.ff;
    return {
      vpip: PRIOR.vpip + w * (d.v / d.h - PRIOR.vpip), pfr: PRIOR.pfr + w * (d.p / d.h - PRIOR.pfr),
      af: PRIOR.af + (pa ? w * (d.a / pa - PRIOR.af) : 0), ftb: PRIOR.ftb + (d.fb ? w * (d.ff / d.fb - PRIOR.ftb) : 0)
    };
  };
}
// Sau mỗi hand: AI tích kinh nghiệm, cộng đồng ghi nhận lối chơi, AI ghi nhớ lối chơi của bạn, bạn quan sát họ
function worldAfterHand(T, h) {
  const out = []; if (!WORLD) return out;
  const hs = T.heroSeat, hero = T.seats[hs];
  const heroIn = !!(hero && h.inHand[hs] && h.pid && h.pid[hs] === hero.id);
  const add = (d, s) => { d.h++; if (h.vpip[s]) d.v++; if (h.pfr[s]) d.p++; const q = h.ps[s]; d.a += q.a; d.c += q.c; d.fb += q.fb; d.ff += q.ff; };
  for (const s of h.dealt) {
    const p = T.seats[s]; if (!p || p.isHero || !h.pid || h.pid[s] !== p.id) continue;
    const prof = profOf(p); if (!prof) continue;
    prof.xp++; add(prof.st, s);
    if (HUD && hero && hero.status !== 'away') add(hudOf(prof), s);
    if (p.tilt > 0) p.tilt--;
    else if ((h.start[s] - p.stack) / h.bbAmt >= 35 && rnd() < (p.tiltP || 0.2)) {
      p.tilt = 6 + rint(18);
      if (rnd() < 0.7) out.push({ t: `${p.name} ${pick(TILT_SAY)}`, c: 'life' });
    }
  }
  if (heroIn && ACC_ID) for (let s = 0; s < 9; s++) {
    const p = T.seats[s]; if (!p || p.isHero || p.status === 'away') continue;
    const prof = profOf(p); if (prof) add(rdOf(prof), hs);
  }
  return out;
}
// AI rời bàn cash: chip về ví, bạn thấy họ thắng/thua bao nhiêu
function cashOut(T, p) {
  const prof = profOf(p); if (!prof) return;
  prof.bank += p.stack;
  if (HUD) hudOf(prof).won += p.stack - p.buyin;
  (T.gone || (T.gone = [])).push(p.pid);
  p.stack = 0; p.buyin = 0;
  evolve(prof);
}
function releaseCash(T) { T.seats.forEach(p => { if (p && !p.isHero) cashOut(T, p); }); }
function refundAIs(list) {
  (list || []).forEach(([pid, chips, buyin]) => {
    const prof = WORLD && WORLD.players[pid]; if (!prof) return;
    prof.bank += chips; if (HUD) hudOf(prof).won += chips - buyin;
  });
}
function bankCap(p, u) { const prof = profOf(p); return prof ? Math.floor(prof.bank / u) * u : Infinity; }
function joinCash(T, initial) {
  const st = T.stake, k = T.casino.cash.indexOf(st), u = T.unit;
  const prof = pickProfile(T, k, 0);
  const want = initial ? stackDraw(st) : buyinDraw(st);
  let p;
  if (!prof) { p = newAI(T, T.casino.pool); p.stack = want; p.buyin = Math.min(want, st.max); }
  else {
    p = seatOf(prof);
    const buy = Math.max(st.min, Math.min(want, st.max, Math.floor(prof.bank / u) * u));
    prof.bank -= buy; p.buyin = buy;
    p.stack = initial && want > st.max ? want : buy; // đã ngồi từ trước và đang thắng
  }
  p.leaveAt = T.clock + (p.kind === 'reg' ? 60 + rnd() * 420 : 15 + rnd() * 300);
  meet(p);
  return p;
}

/* ================= CASH GAME ================= */
function createCash(casino, stake, buyin, clock) {
  const T = {
    mode: 'cash', casino, stake, sbAmt: stake.sb, bbAmt: stake.bb, ante: 0, unit: cashUnit(stake),
    rakePct: stake.rake, rakeCap: stake.cap, straddleOK: !!casino.straddle, seats: Array(9).fill(null),
    button: -1, handNo: 0, clock, waitlist: 0, dealer: pick(casino.dealers), dealerSince: clock, rakeTotal: 0,
    tableNo: 1 + rint(14), fmt: fmtUSD, heroStraddle: false, heroShowAll: false
  };
  // Phòng poker chỉ mở bàn khi đủ khách, giờ vắng thì ít bàn chứ bàn đang chạy vẫn gần kín:
  // tối thường kín 9/9 và có danh sách chờ, buổi sáng hay trống 1–3 ghế
  const busy = busyness(Math.floor(clock / 60) % 24), tri = rnd() + rnd() - 1;
  // Giờ vắng, thỉnh thoảng được xếp vào bàn vừa mở: đầu ván chỉ 5–6 người rồi đông dần
  const fresh = busy < 0.7 && rnd() < 0.12;
  const others = fresh ? 4 + rint(2) : clamp(Math.round(6 + 2.2 * busy + tri * 1.6), 4, 8);
  if (busy >= 0.7) T.waitlist = rint(1 + Math.round(busy * 4));
  const idx = shuffleArr([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  for (let i = 0; i < others; i++) {
    const p = joinCash(T, true);
    p.leaveAt = clock + rnd() * (p.kind === 'reg' ? 400 : 300) + 15;
    if (rnd() < 0.12) { const b = pick(BREAKS); p.status = 'away'; p.awayLeft = 1 + rint(b.h[1]); p.awayReason = b.tag; }
    T.seats[idx[i]] = p;
  }
  const hs = idx[others];
  T.heroSeat = hs;
  T.seats[hs] = { id: 0, name: 'Bạn', isHero: true, style: 'tag', stack: buyin, status: 'waitBB', color: '#e0a526', hands: 0, vpipN: 0, pfrN: 0, buyin };
  return T;
}
function cashBetween(T) {
  const out = [], S = T.seats, st = T.stake, hour = Math.floor(T.clock / 60) % 24;
  const say = (t, c = 'life') => out.push({ t, c });
  for (let s = 0; s < 9; s++) {
    const p = S[s]; if (!p || p.isHero) continue;
    if (p.status === 'away') {
      p.awayLeft--; p.awayHands++;
      if (p.awayHands > 28) { say(`Floor nhặt chip của ${p.name} (ghế ${s + 1}) vì vắng quá lâu: ${T.fmt(p.stack)}.`, 'floor'); cashOut(T, p); S[s] = null; continue; }
      if (p.awayLeft <= 0) {
        p.status = rnd() < 0.4 ? 'post' : 'waitBB';
        say(`${p.name} quay lại ghế ${s + 1}` + (p.status === 'post' ? `, post ${T.fmt(T.bbAmt)} để vào luôn.` : ', chờ tới big blind.'));
      }
      continue;
    }
    if (T.clock >= p.leaveAt) {
      const d = p.stack - p.buyin;
      say(`${p.name} gom chip rời bàn (${d >= 0 ? '+' : '−'}${T.fmt(Math.abs(d))}).`); cashOut(T, p); S[s] = null; continue;
    }
    if (p.stack > p.buyin * 2.3 && (p.style === 'nit' || p.style === 'tag') && rnd() < 0.05) {
      say(`${p.name} thắng đậm, gom ${T.fmt(p.stack)} đứng dậy về.`); cashOut(T, p); S[s] = null; continue;
    }
    if (p.status === 'active' && rnd() < p.breakRate) {
      const b = pick(BREAKS);
      p.status = 'away'; p.awayLeft = b.h[0] + rint(b.h[1] - b.h[0] + 1); p.awayHands = 0; p.awayReason = b.tag;
      say(`${p.name} (ghế ${s + 1}) ${b.say}.`);
    }
  }
  const empty = []; for (let s = 0; s < 9; s++) if (!S[s]) empty.push(s);
  const rate = 0.06 + 0.2 * busyness(hour); // khả năng có khách vãng lai ngồi vào sau mỗi hand
  if (empty.length >= 4 && rnd() < 0.35) {
    // Bàn còn 5 người trở xuống: floor đóng một bàn vắng khác và chuyển người sang cho đủ
    const n = Math.min(empty.length - 1, 2 + rint(3));
    say(`Floor đóng một bàn vắng, chuyển ${n} người chơi sang bàn này.`, 'floor');
    for (let i = 0; i < n; i++) {
      const s = empty.splice(rint(empty.length), 1)[0];
      const p = joinCash(T, true);
      S[s] = p;
      say(`${p.name} chuyển từ bàn khác sang ghế ${s + 1}, mang theo ${T.fmt(p.stack)}.`);
    }
  } else if (empty.length) {
    let n = 0;
    if (T.waitlist > 0) { n = Math.min(T.waitlist, empty.length); T.waitlist -= n; }
    else if (rnd() < rate * Math.min(1.6, 0.6 + empty.length * 0.25)) n = 1;
    for (let i = 0; i < n; i++) {
      const s = empty.splice(rint(empty.length), 1)[0];
      const p = joinCash(T, false);
      p.status = rnd() < 0.35 ? 'post' : 'waitBB';
      S[s] = p;
      const hud = HUD && p.pid && HUD[p.pid], known = hud && hud.m > 1 ? 'Người quen' : 'Khách mới';
      say(`${known} ${p.name} ngồi ghế ${s + 1}, mua ${T.fmt(p.stack)}` + (p.status === 'post' ? `, post ${T.fmt(T.bbAmt)} để vào luôn.` : ', chờ big blind.'));
    }
  } else if (rnd() < rate * 0.4 && T.waitlist < 5) T.waitlist++;
  if (T.clock - T.dealerSince >= 30) {
    T.dealerSince = T.clock;
    T.dealer = pick(T.casino.dealers.filter(x => x !== T.dealer));
    say(`Đổi dealer: ${T.dealer} vào chia bài.`, 'floor');
  }
  return out;
}
function cashAfter(T) {
  const out = [], S = T.seats, st = T.stake;
  for (let s = 0; s < 9; s++) {
    const p = S[s]; if (!p || p.isHero) continue;
    const prof = profOf(p), cap = bankCap(p, T.unit);
    if (p.stack <= 0) {
      const a = Math.min(buyinDraw(st), cap);
      if (rnd() < styleOf(p).rebuy * (p.tilt > 0 ? 1.3 : 1) && T.clock < p.leaveAt && a >= st.min) {
        if (prof) prof.bank -= a;
        p.stack = a; p.buyin += a;
        out.push({ t: `${p.name} rút ví rebuy ${T.fmt(a)}.`, c: 'life' });
      } else {
        out.push({ t: a < st.min ? `${p.name} hết chip, ví cũng cạn, đứng dậy về.` : `${p.name} hết chip, đứng dậy rời bàn.`, c: 'life' });
        cashOut(T, p); S[s] = null;
      }
    } else if (p.stack < st.max * 0.35 && rnd() < ((p.style === 'fish' || p.style === 'whale') ? 0.15 : 0.05)) {
      const a = Math.min(Math.round((st.max - p.stack) / T.unit) * T.unit, cap);
      if (a > 0) { if (prof) prof.bank -= a; p.stack += a; p.buyin += a; out.push({ t: `${p.name} mua thêm ${T.fmt(a)} chip (top-up).`, c: 'life' }); }
    }
  }
  return out;
}

/* ================= TOURNAMENT ================= */
function computePayouts(tr) {
  const pool = tr.pool;
  if (tr.sng) { tr.paid = 3; tr.payouts = [.5, .3, .2].map(x => Math.round(pool * x)); return; }
  const paid = Math.max(2, Math.round(tr.entrants * 0.135));
  const w = []; let sum = 0;
  for (let i = 1; i <= paid; i++) { const x = 1 / i; w.push(x); sum += x; }
  const pay = w.map(x => Math.floor(pool * x / sum));
  pay[0] += pool - pay.reduce((a, b) => a + b, 0);
  tr.paid = paid; tr.payouts = pay;
}
function tourUnit(bb) { return bb <= 600 ? 25 : bb <= 3000 ? 100 : bb <= 16000 ? 500 : 1000; }
function createTour(casino, def, clock) {
  const sng = !!def.sng;
  const target = sng ? 9 : def.field[0] + rint(def.field[1] - def.field[0] + 1);
  const start = sng ? 9 : Math.max(12, Math.round(target * (0.55 + rnd() * 0.15)));
  const levels = makeLevels(def);
  const tr = {
    def, sng, target, entrants: start, levels, li: 0, levelStart: clock, startClock: clock, closed: sng || def.late === 0,
    virtual: [], paid: 0, payouts: [], pool: start * def.buy, tables: Math.ceil(start / 9), heroTable: 1,
    ft: false, itm: false, bubbleSaid: false, heroEntries: 1, busts: 0, reentries: 0
  };
  const T = {
    mode: 'tour', casino, tour: tr, sbAmt: levels[0].sb, bbAmt: levels[0].bb, ante: levels[0].ante, unit: tourUnit(levels[0].bb),
    seats: Array(9).fill(null), button: -1, handNo: 0, clock, dealer: pick(casino.dealers), dealerSince: clock,
    fmt: fmtChips, bubble: false, heroShowAll: false
  };
  tr.heroTable = 1 + rint(tr.tables); T.tableNo = tr.heroTable;
  const atHero = sng ? 9 : clamp(Math.round(start / tr.tables), 6, 9);
  const idx = shuffleArr([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  T.heroSeat = idx[0];
  T.seats[idx[0]] = { id: 0, name: 'Bạn', isHero: true, style: 'tag', stack: def.stack, status: 'active', color: '#e0a526', hands: 0, vpipN: 0, pfrN: 0 };
  for (let i = 1; i < atHero; i++) { const p = tourEntry(T); T.seats[idx[i]] = p; meet(p); }
  for (let i = atHero; i < start; i++) tr.virtual.push(tourEntry(T));
  if (tr.closed) computePayouts(tr);
  return T;
}
// Một AI đăng ký giải: trả buy-in từ ví của họ
function tourEntry(T) {
  const def = T.tour.def, cost = def.buy + def.fee, prof = pickProfile(T, -1, cost);
  const p = prof ? seatOf(prof) : newAI(T, TOUR_POOL);
  if (prof) prof.bank -= cost;
  p.stack = def.stack;
  return p;
}
function canReenter(T, p) {
  const prof = profOf(p), cost = T.tour.def.buy + T.tour.def.fee;
  if (rnd() >= 0.35 * (p.tilt > 0 ? 1.5 : 1)) return false;
  if (!prof) return true;
  if (prof.bank < cost) return false;
  prof.bank -= cost; return true;
}
function payAI(p, amt) { const prof = profOf(p); if (prof && amt > 0) prof.bank += amt; }
// Khi bạn rời giải: những người còn lại chia nốt thứ hạng (người nhiều chip có lợi thế), tiền thưởng về ví họ
function settleTour(T) {
  const tr = T.tour;
  if (!tr.closed) computePayouts(tr);
  const rest = T.seats.filter(p => p && !p.isHero && p.stack > 0).concat(tr.virtual.filter(p => p.stack > 0))
    .map(p => ({ p, k: p.stack * (0.5 + rnd()) })).sort((a, b) => b.k - a.k);
  rest.forEach((x, i) => { if (i < tr.paid) payAI(x.p, tr.payouts[i]); });
}
// Lưu trạng thái giải giữa hai hand để chơi tiếp nếu trang bị đóng
function snapTour(T) {
  const o = {}, tr = {};
  for (const k in T) { const v = T[k]; if (typeof v !== 'function' && k !== 'hand' && k !== 'casino' && k !== 'tour') o[k] = v; }
  for (const k in T.tour) if (k !== 'def' && k !== 'levels') tr[k] = T.tour[k];
  o.cid = T.casino.id; tr.defId = T.tour.def.id; o.tr = tr;
  return JSON.stringify(o);
}
function restoreTour(str) {
  const T = JSON.parse(str), c = casinoById(T.cid), tr = T.tr, def = c.tours.find(d => d.id === tr.defId);
  if (!def) return null;
  tr.def = def; tr.levels = makeLevels(def); delete tr.defId;
  delete T.cid; delete T.tr;
  T.casino = c; T.tour = tr; T.fmt = fmtChips; T.hand = null;
  T.seats.forEach(p => { if (p && p.id > PID) PID = p.id; });
  tr.virtual.forEach(p => { if (p.id > PID) PID = p.id; });
  return T;
}
function tourRemaining(T) { return T.seats.filter(p => p && p.stack > 0).length + T.tour.virtual.length; }
function emptySeats(T) { const e = []; for (let s = 0; s < 9; s++) if (!T.seats[s]) e.push(s); return e; }
function otherTable(T) { const n = Math.max(2, T.tour.tables); let t = 1 + rint(n); if (t === T.tour.heroTable) t = (t % n) + 1; return t; }
function seatAt(T, p, out, msg) {
  const e = emptySeats(T); if (!e.length) return false;
  const s = pick(e); p.status = 'active'; T.seats[s] = p; meet(p);
  out.push({ t: msg.replace('{s}', s + 1), c: 'floor' });
  return true;
}
function simVirtual(T, out) {
  const tr = T.tour, V = tr.virtual; if (!V.length) return;
  const sb = T.sbAmt, bb = T.bbAmt, ante = T.ante;
  const take = (p, a) => { const x = Math.min(p.stack, a); p.stack -= x; return x; };
  for (let g = 0; g < V.length; g += 9) {
    const grp = V.slice(g, g + 9).filter(p => p.stack > 0);
    const k = grp.length; if (k < 2) continue;
    const b0 = rint(k);
    let pot = take(grp[(b0 + 1) % k], sb) + take(grp[(b0 + 2) % k], bb + ante);
    let short = Infinity; for (const p of grp) short = Math.min(short, p.stack + 1);
    const M = short / (sb + bb + ante);
    const pAll = clamp(0.02 + 1.2 / (M + 3), 0.02, 0.45);
    const R = rnd();
    if (R < pAll) {
      const w = grp.map(p => 1 / Math.sqrt(p.stack + bb));
      let t = w.reduce((a, b) => a + b, 0) * rnd(), ai = 0;
      for (; ai < k - 1; ai++) { t -= w[ai]; if (t <= 0) break; }
      let bi = rint(k - 1); if (bi >= ai) bi++;
      const A = grp[ai], B = grp[bi], risk = Math.min(A.stack, B.stack);
      const win = rnd() < 0.5 ? A : B, lose = win === A ? B : A;
      lose.stack -= risk; win.stack += risk + pot;
    } else if (R < pAll + 0.4) {
      const ai = rint(k); let bi = rint(k - 1); if (bi >= ai) bi++;
      const A = grp[ai], B = grp[bi];
      const amt = Math.min(A.stack, B.stack, Math.round(bb * (2 + rnd() * 10)));
      const win = rnd() < 0.5 ? A : B, lose = win === A ? B : A;
      lose.stack -= amt; win.stack += amt + pot;
    } else pick(grp).stack += pot;
  }
  if (WORLD) for (const p of V) { const prof = profOf(p); if (prof) prof.xp++; }
  const busted = V.filter(p => p.stack <= 0);
  if (!busted.length) return;
  let R = tourRemaining(T);
  tr.virtual = V.filter(p => p.stack > 0);
  for (const p of busted) {
    tr.busts++;
    if (!tr.closed && canReenter(T, p)) {
      tr.entrants++; tr.pool += tr.def.buy; tr.reentries++;
      p.stack = tr.def.stack; tr.virtual.push(p);
      continue;
    }
    if (tr.closed && R <= tr.paid) payAI(p, tr.payouts[R - 1]);
    R--;
  }
}
function nextBBSeat(T) {
  const isA = s => T.seats[s] && T.seats[s].stack > 0;
  let x = T.button < 0 ? 0 : T.button;
  for (let i = 0; i < 3; i++) x = nextSeat(x, isA);
  for (let i = 0; i < 9; i++) { if (x >= 0 && T.seats[x] && !T.seats[x].isHero) return x; x = nextSeat(x, isA); }
  return -1;
}
function balance(T, out) {
  const tr = T.tour; if (tr.sng) return;
  const H = T.seats.filter(Boolean).length, V = tr.virtual.length, R = H + V;
  tr.tables = Math.ceil(R / 9);
  if (R <= 9) {
    while (tr.virtual.length && emptySeats(T).length) {
      const p = tr.virtual.shift();
      seatAt(T, p, out, `${p.name} vào bàn chung kết, ngồi ghế {s} (${fmtChips(p.stack)} chip).`);
    }
    return;
  }
  const avg = R / tr.tables;
  if (H < avg - 1.2 && V > 0) {
    let n = Math.min(4, Math.floor(avg - H), tr.virtual.length);
    while (n-- > 0 && emptySeats(T).length) {
      const p = tr.virtual.splice(rint(tr.virtual.length), 1)[0];
      seatAt(T, p, out, `Floor chuyển ${p.name} từ bàn ${otherTable(T)} sang ghế {s} (${fmtChips(p.stack)} chip).`);
    }
  } else if (H > avg + 1.2) {
    const s = nextBBSeat(T);
    if (s >= 0) {
      const p = T.seats[s]; T.seats[s] = null; tr.virtual.push(p);
      out.push({ t: `${p.name} (ghế ${s + 1}) được floor chuyển sang bàn ${otherTable(T)} để cân bàn.`, c: 'floor' });
    }
  }
}
function placeNewEntry(T, p, out) {
  const tr = T.tour, H = T.seats.filter(Boolean).length, R = H + tr.virtual.length + 1;
  const avg = R / Math.max(1, Math.ceil(R / 9));
  if (emptySeats(T).length && H < avg) seatAt(T, p, out, `${p.name} đăng ký muộn, floor xếp vào ghế {s}.`);
  else tr.virtual.push(p);
}
function tourBetween(T) {
  const tr = T.tour, out = [], lv = tr.levels;
  const say = (t, c = 'floor') => out.push({ t, c });
  while (T.clock >= tr.levelStart + tr.def.lvl) {
    tr.levelStart += tr.def.lvl;
    tr.li = Math.min(tr.li + 1, lv.length - 1);
    const L = lv[tr.li];
    say(`Lên level ${tr.li + 1}: blind ${fmtChips(L.sb)}/${fmtChips(L.bb)}${L.ante ? `, BB ante ${fmtChips(L.ante)}` : ''}.`, 'level');
    if (!tr.closed && tr.li >= tr.def.late) {
      tr.closed = true; computePayouts(tr);
      say(`Đóng đăng ký muộn: ${tr.entrants} entries, tổng giải ${fmtUSD(tr.pool)}, trả thưởng ${tr.paid} người. Giải nhất ${fmtUSD(tr.payouts[0])}.`, 'level');
    }
    const every = Math.max(3, Math.round(120 / tr.def.lvl));
    if (!tr.sng && tr.li % every === 0) {
      T.clock += 15; tr.levelStart += 15;
      say('Giải lao 15 phút. Mọi người đứng dậy hút thuốc, đi vệ sinh rồi quay lại bàn.', 'level');
    }
  }
  const L = lv[tr.li];
  T.sbAmt = L.sb; T.bbAmt = L.bb; T.ante = L.ante; T.unit = tourUnit(L.bb);
  for (let s = 0; s < 9; s++) {
    const p = T.seats[s]; if (!p || p.isHero) continue;
    if (p.status === 'away') { if (--p.awayLeft <= 0) { p.status = 'active'; say(`${p.name} quay lại ghế ${s + 1}.`, 'life'); } }
    else if (rnd() < 0.003) { p.status = 'away'; p.awayLeft = 2 + rint(3); p.awayReason = 'Đi vệ sinh'; say(`${p.name} (ghế ${s + 1}) chạy đi vệ sinh, bài vẫn bị chia và tự fold.`, 'life'); }
  }
  if (!tr.closed) {
    const minsLeft = tr.def.late * tr.def.lvl - (T.clock - tr.startClock);
    const lam = Math.max(0, tr.target - tr.entrants) / Math.max(1, minsLeft / 2.3);
    let k = poisson(lam);
    while (k-- > 0) {
      tr.entrants++; tr.pool += tr.def.buy;
      placeNewEntry(T, tourEntry(T), out);
    }
  }
  simVirtual(T, out);
  balance(T, out);
  const R = tourRemaining(T);
  T.bubble = tr.closed && R > tr.paid && R <= tr.paid + Math.max(2, Math.round(tr.paid * 0.15));
  if (tr.closed && !tr.bubbleSaid && R === tr.paid + 1) { tr.bubbleSaid = true; say(`Bubble! Còn ${R} người, chỉ ${tr.paid} người có thưởng. Người bị loại tiếp theo về tay trắng.`, 'level'); }
  if (tr.closed && !tr.itm && R <= tr.paid) { tr.itm = true; say(`Vỡ bubble, ${R} người còn lại đều đã có thưởng (ITM).`, 'level'); }
  if (!tr.ft && !tr.sng && R <= 9) { tr.ft = true; say('Bàn chung kết! Tất cả người còn lại về chung một bàn.', 'level'); }
  return out;
}
function tourAfter(T, h) {
  const tr = T.tour, out = [], res = { msgs: out, hero: null, champion: false };
  const busted = [];
  for (let s = 0; s < 9; s++) { const p = T.seats[s]; if (p && p.stack <= 0) busted.push(s); }
  busted.sort((a, b) => h.start[a] - h.start[b]);
  let R = tourRemaining(T) + busted.length;
  for (const s of busted) {
    const p = T.seats[s];
    const place = R; R--;
    if (p.isHero) {
      res.hero = { place, late: !tr.closed, payout: tr.closed && place <= tr.paid ? tr.payouts[place - 1] : 0 };
      continue;
    }
    tr.busts++;
    T.seats[s] = null;
    if (!tr.closed) {
      if (canReenter(T, p)) {
        tr.entrants++; tr.pool += tr.def.buy; tr.reentries++;
        p.stack = tr.def.stack; tr.virtual.push(p);
        out.push({ t: `${p.name} hết chip, ra quầy re-entry, sẽ được xếp bàn khác.`, c: 'life' });
      } else out.push({ t: `${p.name} hết chip, rời giải.`, c: 'life' });
    } else {
      const pay = place <= tr.paid ? tr.payouts[place - 1] : 0;
      payAI(p, pay);
      out.push({ t: `${p.name} bị loại ở hạng ${place}${pay ? `, nhận ${fmtUSD(pay)}` : ''}.`, c: pay ? 'win' : 'life' });
    }
  }
  if (!res.hero && tourRemaining(T) === 1) res.champion = true;
  return res;
}
function allStacks(T) {
  const a = T.seats.filter(p => p && p.stack > 0).map(p => ({ name: p.name, stack: p.stack, hero: !!p.isHero, here: true }));
  T.tour.virtual.forEach(p => a.push({ name: p.name, stack: p.stack, hero: false, here: false }));
  return a.sort((x, y) => y.stack - x.stack);
}
