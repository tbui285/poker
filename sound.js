'use strict';
/* Âm thanh tự tổng hợp bằng Web Audio, không dùng file âm thanh nào:
   - Nhạc nền kiểu lounge jazz chơi ngẫu nhiên (piano điện, bass đi bộ, chổi trống, vài nốt vibraphone).
   - Tiếng cho từng việc trên bàn: chia bài, lật bài, fold, check, call, raise, all-in, gom pot, thắng pot, tới lượt bạn.
   Trình duyệt chỉ cho phát tiếng sau lần chạm hoặc bấm đầu tiên, nên SND.unlock() được gọi trong sự kiện chạm. */
const SND = (() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, out, musicBus, sfxBus, wet, noise, timer = 0, nextT = 0, step = 0, bar = 0;
  const on = { music: true, sfx: true }, vol = { music: 0.5, sfx: 0.7 };
  const last = {};
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const R = () => Math.random();

  function init() {
    if (ctx || !AC) return ctx;
    try { ctx = new AC(); } catch (e) { ctx = null; return null; }
    out = ctx.createDynamicsCompressor();
    out.threshold.value = -14; out.ratio.value = 3; out.connect(ctx.destination);
    musicBus = ctx.createGain(); sfxBus = ctx.createGain();
    musicBus.connect(out); sfxBus.connect(out);
    // Tiếng vang phòng: xung nhiễu tắt dần 2 giây
    const len = ctx.sampleRate * 2, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (R() * 2 - 1) * Math.pow(1 - i / len, 3); }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    wet = ctx.createGain(); wet.gain.value = 0.22; wet.connect(conv); conv.connect(out);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = R() * 2 - 1;
    applyVol();
    return ctx;
  }
  function applyVol() {
    if (!ctx) return;
    musicBus.gain.setTargetAtTime(on.music ? 0.75 * vol.music : 0, ctx.currentTime, 0.2);
    sfxBus.gain.setTargetAtTime(on.sfx ? 1.5 * vol.sfx : 0, ctx.currentTime, 0.05);
  }
  function unlock() {
    const c = init(); if (!c) return;
    if (c.state !== 'running') c.resume().catch(() => { });
    // iOS cũ cần phát một âm câm ngay trong lần chạm
    try { const b = c.createBufferSource(); b.buffer = c.createBuffer(1, 1, 22050); b.connect(c.destination); b.start(0); } catch (e) { }
    if (on.music) startMusic();
  }
  const ready = () => ctx && ctx.state === 'running';

  /* ---------- Khối âm cơ bản ---------- */
  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(bus, t, f, type, peak, a, d, send) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f; o.connect(g); g.connect(bus);
    if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(wet); }
    env(g, t, a, peak, d); o.start(t); o.stop(t + a + d + 0.05);
    return o;
  }
  function burst(bus, t, dur, ftype, f, q, peak, send) {
    const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; fl.type = ftype; fl.frequency.value = f; fl.Q.value = q;
    src.connect(fl); fl.connect(g); g.connect(bus);
    if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(wet); }
    env(g, t, 0.004, peak, dur);
    src.start(t, R() * 0.5); src.stop(t + dur + 0.05);
    return fl;
  }

  /* ---------- Nhạc nền ---------- */
  // 16 ô nhịp: hợp âm (nốt bass, các nốt bấm của piano), giọng C trưởng kiểu lounge
  const PROG = [
    [38, [53, 57, 60, 64]], [43, [53, 57, 59, 64]], [36, [52, 55, 59, 62]], [45, [55, 58, 61, 65]],
    [38, [53, 57, 60, 64]], [43, [53, 57, 59, 64]], [40, [55, 59, 62, 66]], [45, [55, 58, 61, 66]],
    [41, [52, 55, 57, 60]], [46, [56, 60, 62, 65]], [40, [55, 59, 62, 64]], [45, [55, 59, 61, 65]],
    [38, [53, 57, 60, 64]], [43, [53, 57, 59, 64]], [36, [52, 55, 59, 62]], [37, [53, 56, 59, 63]]
  ];
  const COMP = [[0, 3], [1, 4, 6], [0, 5], [2, 5], [0, 3, 6], [1, 5], [3, 6], [0, 4]];
  const BPM = 80, BEAT = 60 / BPM, EIGHTH = BEAT / 2, SWING = BEAT / 6;
  let comp = COMP[0], melody = null;

  function epiano(t, m, v, dur) {
    const f = mtof(m), c = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    c.type = 'sine'; c.frequency.value = f; mod.type = 'sine'; mod.frequency.value = f;
    mg.gain.setValueAtTime(f * 1.3, t); mg.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.35);
    mod.connect(mg); mg.connect(c.frequency); c.connect(g); g.connect(musicBus);
    const s = ctx.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(wet);
    env(g, t, 0.006, 0.05 * v, dur + 0.8);
    c.start(t); mod.start(t); c.stop(t + dur + 1); mod.stop(t + dur + 1);
  }
  function bass(t, m) {
    const f = mtof(m), o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 700;
    o.connect(lp); lp.connect(g); g.connect(musicBus);
    env(g, t, 0.008, 0.22, BEAT * 0.9);
    o.start(t); o.stop(t + BEAT + 0.1);
    tone(musicBus, t, f / 2, 'sine', 0.08, 0.01, BEAT * 0.6);
  }
  function vibe(t, m) {
    const f = mtof(m);
    tone(musicBus, t, f, 'sine', 0.045, 0.004, 1.4, 0.8);
    tone(musicBus, t, f * 4, 'sine', 0.006, 0.002, 0.3, 0.5);
  }
  function walk(cur, nxt, beat) {
    const r = cur[0], ch = cur[1];
    if (beat === 0) return r;
    if (beat === 3) return nxt[0] + (R() < 0.5 ? 1 : -1);
    const tones = [r + 12, ch[0] - 12, ch[1] - 12, r + 7];
    let n = tones[Math.floor(R() * tones.length)];
    while (n > 50) n -= 12; while (n < 33) n += 12;
    return n;
  }
  function schedule(t, i) {
    const b = Math.floor(i / 8) % PROG.length, e = i % 8, cur = PROG[b], nxt = PROG[(b + 1) % PROG.length];
    const tt = t + (e % 2 ? SWING : 0);
    if (e === 0) {
      comp = COMP[Math.floor(R() * COMP.length)];
      melody = R() < 0.4 ? { at: 1 + Math.floor(R() * 4), n: 2 + Math.floor(R() * 4) } : null;
    }
    if (comp.includes(e)) {
      const v = 0.7 + R() * 0.4, d = EIGHTH * (1 + Math.floor(R() * 3));
      cur[1].forEach((m, k) => epiano(tt + k * 0.008, m, v, d));
    }
    if (e % 2 === 0) bass(tt, walk(cur, nxt, e / 2));
    // Chổi trống: ride đều, "swish" nhẹ ở phách 2 và 4
    if (e % 2 === 0 || e === 3 || e === 7) burst(musicBus, tt, 0.05, 'highpass', 6500, 0.7, e % 2 ? 0.02 : 0.035);
    if (e === 2 || e === 6) burst(musicBus, tt, 0.22, 'bandpass', 3000, 0.6, 0.025);
    if (melody && e >= melody.at && e < melody.at + melody.n) {
      const pool = cur[1].map(m => m + 12).concat([cur[0] + 26, cur[1][3] + 14]);
      vibe(tt, pool[Math.floor(R() * pool.length)]);
    }
  }
  function tick() {
    if (!ready() || !on.music) return;
    if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.05;
    while (nextT < ctx.currentTime + 0.3) { schedule(nextT, step); step++; nextT += EIGHTH; }
  }
  function startMusic() {
    if (!ctx || timer) return;
    nextT = ctx.currentTime + 0.1; step = 0;
    timer = setInterval(tick, 60);
  }
  function stopMusic() { if (timer) { clearInterval(timer); timer = 0; } }

  /* ---------- Tiếng trên bàn ---------- */
  function clink(t, k) {
    const f = 2300 + R() * 1400, p = 0.05 * k;
    tone(sfxBus, t, f, 'sine', p, 0.001, 0.07 + R() * 0.05, 0.15);
    tone(sfxBus, t, f * 1.47, 'sine', p * 0.6, 0.001, 0.05, 0.1);
    tone(sfxBus, t, f * 2.09, 'sine', p * 0.4, 0.001, 0.035);
    burst(sfxBus, t, 0.012, 'highpass', 5000, 0.7, p * 0.8);
  }
  function chips(t, n, k) { for (let i = 0; i < n; i++) clink(t + i * (0.03 + R() * 0.045), k * (0.7 + R() * 0.5)); }
  function card(t, k) { const fl = burst(sfxBus, t, 0.05 + R() * 0.03, 'bandpass', 2600 + R() * 1400, 0.9, 0.4 * k); fl.frequency.exponentialRampToValueAtTime(1500, t + 0.06); }
  function knock(t) {
    const o = tone(sfxBus, t, 170, 'sine', 0.35, 0.002, 0.08); o.frequency.exponentialRampToValueAtTime(80, t + 0.07);
    burst(sfxBus, t, 0.02, 'lowpass', 1200, 0.7, 0.12);
  }
  function swish(t, dur, k) { const fl = burst(sfxBus, t, dur, 'bandpass', 3500, 0.5, 0.22 * k); fl.frequency.exponentialRampToValueAtTime(900, t + dur); }
  function bell(t, m, k) { const f = mtof(m); tone(sfxBus, t, f, 'sine', 0.1 * k, 0.003, 0.9, 0.6); tone(sfxBus, t, f * 2.76, 'sine', 0.025 * k, 0.002, 0.3, 0.4); }

  const FX = {
    shuffle: t => { for (let i = 0; i < 10; i++) card(t + i * 0.028, 0.5); },
    deal: (t, n) => { for (let i = 0; i < Math.min(n || 6, 10); i++) card(t + i * 0.07, 0.6); },
    flip: (t, n) => { for (let i = 0; i < (n || 1); i++) { card(t + i * 0.12, 0.9); burst(sfxBus, t + i * 0.12 + 0.03, 0.02, 'highpass', 4000, 0.7, 0.08); } },
    fold: t => swish(t, 0.16, 0.8),
    check: t => { knock(t); knock(t + 0.12); },
    post: t => chips(t, 1, 0.6),
    call: t => chips(t, 2 + Math.floor(R() * 2), 1),
    bet: t => { chips(t, 4 + Math.floor(R() * 3), 1); burst(sfxBus, t, 0.05, 'lowpass', 500, 0.7, 0.12); },
    allin: t => {
      const fl = burst(sfxBus, t, 0.35, 'lowpass', 2500, 0.6, 0.25); fl.frequency.exponentialRampToValueAtTime(400, t + 0.35);
      chips(t + 0.05, 8, 1.1);
      const o = tone(sfxBus, t, 90, 'sine', 0.3, 0.01, 0.4); o.frequency.exponentialRampToValueAtTime(50, t + 0.4);
    },
    collect: t => { swish(t, 0.25, 0.6); chips(t + 0.08, 3, 0.7); },
    win: t => { swish(t, 0.3, 0.7); chips(t + 0.1, 6, 1); },
    heroWin: t => { FX.win(t); [72, 76, 79, 84].forEach((m, i) => bell(t + 0.25 + i * 0.09, m, 1)); },
    turn: t => { bell(t, 76, 0.9); bell(t + 0.13, 81, 0.9); }
  };
  function play(name, n) {
    if (!on.sfx || !ready() || !FX[name]) return;
    const now = ctx.currentTime;
    if (last[name] && now - last[name] < 0.04) return;
    last[name] = now;
    try { FX[name](now + 0.01, n); } catch (e) { }
  }

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.visibilityState === 'hidden') ctx.suspend().catch(() => { });
    else ctx.resume().catch(() => { });
  });

  return {
    unlock, play, supported: !!AC, state: () => (ctx ? ctx.state : 'none') + (timer ? ' · nhạc đang chạy' : ''),
    get: () => ({ music: on.music, sfx: on.sfx, mvol: vol.music, svol: vol.sfx }),
    // Đo mức tiếng đang phát ra (để kiểm tra), trả về đỉnh tính bằng dB trong khoảng ms mili giây
    level(ms) {
      if (!ctx) return Promise.resolve(null);
      if (!this._an) { this._an = ctx.createAnalyser(); this._an.fftSize = 2048; out.connect(this._an); }
      const an = this._an, buf = new Float32Array(an.fftSize);
      return new Promise(res => {
        let peak = 0, sum = 0, n = 0;
        const t = setInterval(() => { an.getFloatTimeDomainData(buf); for (const v of buf) { peak = Math.max(peak, Math.abs(v)); sum += v * v; n++; } }, 20);
        setTimeout(() => { clearInterval(t); res({ peakDb: +(20 * Math.log10(peak || 1e-9)).toFixed(1), rmsDb: +(10 * Math.log10(sum / Math.max(1, n) || 1e-12)).toFixed(1) }); }, ms || 2000);
      });
    },
    set(o) {
      if ('music' in o) on.music = !!o.music;
      if ('sfx' in o) on.sfx = !!o.sfx;
      if ('mvol' in o) vol.music = +o.mvol;
      if ('svol' in o) vol.sfx = +o.svol;
      applyVol();
      if (ctx) { if (on.music) startMusic(); else stopMusic(); }
    }
  };
})();
