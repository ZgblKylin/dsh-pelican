/**
 * 蒸汽波（19，113–119s）：“放慢的 80 年代商场磁带”。
 *
 * 制作流程（实时与离线完全一致）：
 *  1) renderVaporwaveSource() 用 OfflineAudioContext 以 151.2 BPM、E 大调（主调 +4 半音）
 *     合成 4 小节原创 smooth jazz / mall BGM 素材：FM 电钢琴大七/小九和弦、无品贝斯、
 *     FM 萨克斯主旋律变奏、轻柔门限混响鼓、暖 pad。返回 AudioBuffer。
 *  2) scheduleVaporwave() 把素材当作磁带播放：playbackRate=2^(-4/12)=0.7937005
 *     （151.2×0.7937≈120 BPM，降 4 半音回到 C 大调）；约 4000Hz 低通、3.8s 高湿卷积混响、
 *     0.5Hz（±6.5 cents）+ 2.3Hz 的 detune LFO、很轻的磁带底噪。
 *  3) 进入 113.0 速度由 1.0 指数滑落到 0.7937（0.6s）；119.0 在强拍指数加速回 1.0（0.35s）并淡出。
 *  4) 115.0–116.0 把第 2 小节开头半拍（0.25s 磁带时间）循环 4 次，116.0 跳回正常位置继续。
 */
import { MELODY, CHORDS, PROGRESSION, BEAT } from './score.js';
import { makeReverbIR, mulberry32, midiToFreq } from './dsp.js';
import { scheduleInstrument } from './instruments.js';

export const VAPOR = Object.freeze({
  start: 113.0,
  loopStart: 115.0,
  loopEnd: 116.0,
  end: 119.0,
  fadeEnd: 119.6,
  sourceBpm: 151.2,
  keyShift: 4,
  rate: Math.pow(2, -4 / 12), // 0.7937005259840998
  rampIn: 0.6,
  rampOut: 0.35,
  loopLen: 0.25,
  loopCount: 4,
  outputGain: 0.195, // 磁带总输出电平（与全片各时代 RMS 对齐；经 WAV 实测迭代）
  sourceBeat: 60 / 151.2,
  get sourceBar() { return this.sourceBeat * 4; },
});

/** 指数速度曲线的积分：r(t)=r0*exp(k t)。u 为从 ramp 开始经过的时间（秒）。 */
export function rampIntegral(r0, r1, T, u) {
  if (u <= 0) return r0 * u;
  const k = Math.log(r1 / r0) / T;
  if (u < T) return r0 * (Math.exp(k * u) - 1) / k;
  return (r1 - r0) / k + r1 * (u - T);
}
export function rateAtRamp(r0, r1, T, u) {
  if (u <= 0) return r0;
  if (u >= T) return r1;
  return r0 * Math.exp((Math.log(r1 / r0) / T) * u);
}

const RATE = VAPOR.rate;
/** 113.0 起播放的磁带位置；在 115.0 正好到达源素材第 1 小节起点 s1。 */
export const VAPOR_S1 = rampIntegral(1.0, RATE, VAPOR.rampIn, VAPOR.rampIn) + RATE * (2.0 - VAPOR.rampIn);
export const VAPOR_BAR0 = VAPOR_S1 - VAPOR.sourceBar;
export const VAPOR_SOURCE_SECONDS = Math.ceil((VAPOR_S1 + 3 * VAPOR.sourceBar + 1.25) * 100) / 100;

const _irCache = new WeakMap();
function tapeIR(ctx) {
  let c = _irCache.get(ctx); if (!c) { c = {}; _irCache.set(ctx, c); }
  if (!c.tape) c.tape = makeReverbIR(ctx, { seconds: 3.8, decay: 1.15, predelay: 0.032, seed: 190, color: 0.42 });
  return c.tape;
}
const _hissCache = new WeakMap();
function hissBuffer(ctx) {
  if (_hissCache.has(ctx)) return _hissCache.get(ctx);
  const sr = ctx.sampleRate; const len = Math.ceil(sr * 3.0);
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch); const rnd = mulberry32(311 + ch * 97); let lp = 0;
    for (let i = 0; i < len; i++) { const x = rnd() * 2 - 1; lp += 0.28 * (x - lp); d[i] = (x * 0.35 + lp * 0.65); }
  }
  _hissCache.set(ctx, buf); return buf;
}

/**
 * 调度磁带阶段（实时/离线同一函数）。fromFilm ∈ [113.0, 119.6) 可以是任意 seek 进入点。
 * filmToCtx(globalFilmTime) 把全片时间换算为 AudioContext 绝对时间。
 * track(src) 在实时引擎中登记可停止的 AudioScheduledSourceNode；离线传空函数。
 */
export function scheduleVaporwave(ctx, filmPre, { fromFilm = VAPOR.start, filmToCtx, sourceBuffer, sampleRate, track = () => {} }) {
  if (!sourceBuffer) throw new Error('scheduleVaporwave requires prerendered sourceBuffer');
  let f0 = Math.max(VAPOR.start, fromFilm);
  if (f0 >= VAPOR.fadeEnd) return null;
  const startCtx = filmToCtx(f0);
  const endCtx = filmToCtx(VAPOR.fadeEnd);

  // ── 磁带机信号链：in → 4k 低通 → [干 0.6 | 3.8s 卷积湿 1.15] → tanh 饱和 → 磁带总闸 → filmPre
  const tapeIn = ctx.createGain(); tapeIn.gain.value = 1;
  const lowpass = ctx.createBiquadFilter(); lowpass.type = 'lowpass'; lowpass.frequency.value = 4000; lowpass.Q.value = 0.55;
  const dry = ctx.createGain(); dry.gain.value = 0.6;
  const wet = ctx.createGain(); wet.gain.value = 1.12;
  const conv = ctx.createConvolver(); conv.buffer = tapeIR(ctx);
  const post = ctx.createGain(); post.gain.value = 1;
  const shaper = ctx.createWaveShaper();
  { const curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 2.5; curve[i] = Math.tanh(1.15 * x) / Math.tanh(1.15); } shaper.curve = curve; shaper.oversample = '2x'; }
  const tapeMaster = ctx.createGain(); tapeMaster.gain.value = 0;
  const tapeTrim = ctx.createGain(); tapeTrim.gain.value = VAPOR.outputGain;
  tapeIn.connect(lowpass);
  lowpass.connect(dry); dry.connect(post);
  lowpass.connect(conv); conv.connect(wet); wet.connect(post);
  post.connect(shaper); shaper.connect(tapeMaster); tapeMaster.connect(tapeTrim); tapeTrim.connect(filmPre);

  // 磁带总闸包络
  const fadeInEnd = VAPOR.start + 0.02;
  const gainAt = (t) => {
    const a = t <= VAPOR.start ? 0 : t >= fadeInEnd ? 1 : (t - VAPOR.start) / 0.02;
    const b = t <= VAPOR.end ? 1 : t >= VAPOR.fadeEnd ? 0 : 1 - (t - VAPOR.end) / (VAPOR.fadeEnd - VAPOR.end);
    return Math.max(0, Math.min(a, b));
  };
  const gm = tapeMaster.gain;
  gm.setValueAtTime(gainAt(f0), startCtx);
  if (f0 < fadeInEnd) gm.linearRampToValueAtTime(1, Math.max(startCtx + 0.002, filmToCtx(fadeInEnd)));
  if (f0 < VAPOR.end) gm.setValueAtTime(1, Math.max(startCtx, filmToCtx(VAPOR.end)));
  gm.linearRampToValueAtTime(0, Math.max(startCtx + 0.004, endCtx));

  // ── 0.5Hz ±6.5 cents 主摇晃 + 2.3Hz ±1.5 cents 抖晃
  const wow = ctx.createOscillator(); wow.type = 'sine'; wow.frequency.value = 0.5;
  const wowG = ctx.createGain(); wowG.gain.value = 6.5; wow.connect(wowG);
  const flutter = ctx.createOscillator(); flutter.type = 'sine'; flutter.frequency.value = 2.3;
  const flutG = ctx.createGain(); flutG.gain.value = 1.5; flutter.connect(flutG);
  for (const l of [wow, flutter]) { l.start(startCtx); l.stop(endCtx + 0.05); track(l); }

  // ── 很轻的磁带底噪（嘶声随磁带总闸淡出）
  {
    const src = ctx.createBufferSource(); src.buffer = hissBuffer(ctx); src.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1400; hp.Q.value = 0.5;
    const hg = ctx.createGain(); hg.gain.value = 0.0075;
    src.connect(hp); hp.connect(hg); hg.connect(tapeIn);
    src.start(startCtx, 0.13); src.stop(endCtx + 0.03); track(src);
  }

  // ── 磁带片段
  const barLen = VAPOR.sourceBar;
  const s1 = VAPOR_S1;
  const segs = [];
  // A：113.0 → 115.0（减速滑入）
  if (f0 < VAPOR.loopStart) {
    const s = f0, e = VAPOR.loopStart;
    const u = s - VAPOR.start;
    segs.push({ s, e, offset: rampIntegral(1.0, RATE, VAPOR.rampIn, u), rateIn: u < VAPOR.rampIn ? rateAtRamp(1.0, RATE, VAPOR.rampIn, u) : RATE, rateRampTo: u < VAPOR.rampIn ? { atFilm: VAPOR.start + VAPOR.rampIn, rate: RATE } : null, fi: s <= VAPOR.start + 0.001 ? 0.004 : 0.002, fo: 0.003 });
  }
  // B：115.0–116.0 半拍循环 4 次（跳针）
  for (let i = 0; i < VAPOR.loopCount; i++) {
    const s = VAPOR.loopStart + i * VAPOR.loopLen, e = s + VAPOR.loopLen;
    if (e <= f0) continue;
    const st = Math.max(s, f0);
    segs.push({ s: st, e, offset: s1 + (st - s) * RATE, rateIn: RATE, rateRampTo: null, fi: 0.003, fo: 0.004 });
  }
  // C：116.0 → 117.0（从正常位置继续：第 2 小节第 2 拍起）
  if (f0 < VAPOR.loopEnd + 1.0) {
    const s = Math.max(VAPOR.loopEnd, f0), e = VAPOR.loopEnd + 1.0;
    if (e > s) segs.push({ s, e, offset: s1 + RATE * (1.0 + (s - VAPOR.loopEnd)), rateIn: RATE, rateRampTo: null, fi: s > VAPOR.loopEnd ? 0.002 : 0.003, fo: 0.003 });
  }
  // D：117.0 → 119.0（第 3 小节主体）
  if (f0 < VAPOR.end) {
    const s = Math.max(VAPOR.loopEnd + 1.0, f0), e = VAPOR.end;
    if (e > s) segs.push({ s, e, offset: s1 + RATE * (2.0 + (s - (VAPOR.loopEnd + 1.0))), rateIn: RATE, rateRampTo: null, fi: s > VAPOR.loopEnd + 1.0 ? 0.002 : 0.003, fo: 0.003 });
  }
  // E：119.0 → 119.6（强拍加速回原速并淡出）
  if (f0 < VAPOR.fadeEnd) {
    const s = Math.max(VAPOR.end, f0), e = VAPOR.fadeEnd;
    if (e > s) {
      const u = s - VAPOR.end;
      segs.push({ s, e, offset: s1 + RATE * 4.0 + rampIntegral(RATE, 1.0, VAPOR.rampOut, u), rateIn: u < VAPOR.rampOut ? rateAtRamp(RATE, 1.0, VAPOR.rampOut, u) : 1.0, rateRampTo: u < VAPOR.rampOut ? { atFilm: VAPOR.end + VAPOR.rampOut, rate: 1.0 } : null, fi: s > VAPOR.end ? 0.002 : 0.003, fo: 0.012 });
    }
  }

  for (const sg of segs) {
    const when = filmToCtx(sg.s);
    const dur = sg.e - sg.s;
    const src = ctx.createBufferSource(); src.buffer = sourceBuffer;
    src.playbackRate.setValueAtTime(sg.rateIn, when);
    if (sg.rateRampTo) {
      const rt = Math.max(when + 0.002, filmToCtx(sg.rateRampTo.atFilm));
      src.playbackRate.exponentialRampToValueAtTime(sg.rateRampTo.rate, rt);
    }
    wowG.connect(src.detune); flutG.connect(src.detune);
    const ce = ctx.createGain();
    const fi = Math.min(sg.fi, dur * 0.4), fo = Math.min(sg.fo, dur * 0.4);
    ce.gain.setValueAtTime(0, when);
    ce.gain.linearRampToValueAtTime(1, when + fi);
    ce.gain.setValueAtTime(1, Math.max(when + fi, when + dur - fo));
    ce.gain.linearRampToValueAtTime(0, when + dur + 0.004);
    src.connect(ce); ce.connect(tapeIn);
    src.start(when, sg.offset);
    src.stop(when + dur + 0.02);
    track(src);
  }
  return { tapeMaster, tapeIn, lowpass, dry, wet, conv, post, shaper, wowG, flutG };
}

// ───────────────────────────── 离线源素材（151.2 BPM / E 大调） ─────────────────────────────

function voicingFor(chord, shift) { return CHORDS[chord].ep.map((m) => m + shift); }
function bassRootFor(chord, shift) { return CHORDS[chord].bass + shift; }

/**
 * 原创 80 年代 smooth jazz 源素材：用 OfflineAudioContext 离线渲染。
 * 返回的 AudioBuffer 采样率与传入 sampleRate 一致。
 */
export async function renderVaporwaveSource({ sampleRate = 48000 } = {}) {
  const sr = Math.max(8000, Math.round(sampleRate));
  const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!OAC) throw new Error('当前环境不支持 OfflineAudioContext');
  const len = Math.ceil(VAPOR_SOURCE_SECONDS * sr);
  const ctx = new OAC(2, len, sr);
  const R = { track() {}, sr };

  // 母线：压缩 + 输出
  const mixIn = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 2.6; comp.attack.value = 0.008; comp.release.value = 0.22;
  const master = ctx.createGain(); master.gain.value = 0.86;
  mixIn.connect(comp); comp.connect(master); master.connect(ctx.destination);

  const dryBus = ctx.createGain(); dryBus.connect(mixIn);
  // 源素材自己的柔和厅堂混响（磁带层还有 3.8s 高湿混响，叠出“湿”感）
  const hallIn = ctx.createGain();
  const hallConv = ctx.createConvolver(); hallConv.buffer = makeReverbIR(ctx, { seconds: 1.9, decay: 2.3, predelay: 0.018, seed: 77, color: 0.36 });
  const hallReturn = ctx.createGain(); hallReturn.gain.value = 0.55;
  hallIn.connect(hallConv); hallConv.connect(hallReturn); hallReturn.connect(mixIn);
  // 门限混响军鼓总线
  const snareIn = ctx.createGain();
  const snareConv = ctx.createConvolver(); snareConv.buffer = makeReverbIR(ctx, { seconds: 0.8, decay: 4.2, predelay: 0.006, seed: 44, color: 0.5 });
  const snareGate = ctx.createGain(); snareGate.gain.value = 0;
  const snareReturn = ctx.createGain(); snareReturn.gain.value = 0.8;
  snareIn.connect(snareConv); snareConv.connect(snareGate); snareGate.connect(snareReturn); snareReturn.connect(mixIn);

  const SB = VAPOR.sourceBeat, SBAR = VAPOR.sourceBar;
  const bar0 = VAPOR_BAR0;
  const barStart = [bar0, bar0 + SBAR, bar0 + 2 * SBAR, bar0 + 3 * SBAR];
  const shift = VAPOR.keyShift;
  const events = [];
  const push = (t, inst, o) => events.push({ t, inst, ...o });

  // 和弦槽：bar 0–2 用 PROGRESSION 的 6 个半小节和弦；bar 3 用 E → B7 回转
  const slots = [];
  for (let k = 0; k < 3; k++) {
    for (let h = 0; h < 2; h++) slots.push({ t: barStart[k] + h * SBAR / 2, dur: SBAR / 2, chord: PROGRESSION[k * 2 + h].chord, bar: k });
  }
  slots.push({ t: barStart[3], dur: SBAR / 2, chord: 'C', bar: 3 });
  slots.push({ t: barStart[3] + SBAR / 2, dur: SBAR / 2, chord: 'G7', bar: 3 });

  // 1) FM 电钢琴：大七/小九和弦（轻微滚奏），每半小节再补一次切分轻击
  for (let si = 0; si < slots.length; si++) {
    const sl = slots[si]; const v = voicingFor(sl.chord, shift);
    v.forEach((m, i) => {
      push(sl.t + i * 0.011, 'fmEPiano', { midi: m, dur: sl.dur * 0.88, vel: 0.56, pan: 0.26 - i * 0.1, room: 0.14, index: 2.2, r: 0.32 });
    });
    const top = v.slice(-3);
    top.forEach((m, i) => {
      push(sl.t + 1.5 * SB, 'fmEPiano', { midi: m + (i === 2 ? 12 : 0), dur: 0.2, vel: 0.3, pan: 0.2 - i * 0.16, room: 0.18, index: 1.8, r: 0.22, s: 0.25 });
    });
    // 暖 pad（80 年代合成弦乐铺底，低音量）
    v.slice(-3).forEach((m, i) => push(sl.t, 'warmPad', { midi: m, dur: sl.dur * 0.97, vel: 0.32, pan: -0.3 + i * 0.3, room: 0.25 }));
  }

  // 2) 无品贝斯：切分与八度跳进，小节末半音/级进接近下一根音
  for (let k = 0; k < 4; k++) {
    const c0 = slots[k * 2].chord, c1 = slots[k * 2 + 1].chord;
    const r0 = bassRootFor(c0, shift), r1 = bassRootFor(c1, shift);
    const nextChord = k < 3 ? slots[(k + 1) * 2].chord : 'C';
    const nr = bassRootFor(nextChord, shift);
    const approach = nr + (nr > r1 ? -1 : 1);
    const notes = [
      [0, r0, 0.6, 0.68], [0.75, r0 + 12, 0.24, 0.46], [1.5, r0 + 7, 0.3, 0.52],
      [2.0, r1, 0.6, 0.66], [2.75, r1 + 12, 0.24, 0.46], [3.3, r1 + 7, 0.28, 0.5], [3.75, approach, 0.22, 0.48],
    ];
    for (const [b, m, d, v] of notes) push(barStart[k] + b * SB, 'fretlessBass', { midi: m, dur: d * SB, vel: v, pan: 0, room: 0.04, fromMidi: b === 3.75 ? r1 : undefined });
  }

  // 3) FM 萨克斯主旋律变奏：主旋律 +4 半音，含倚音/回转装饰
  for (let k = 0; k < 3; k++) {
    for (const n of MELODY) {
      if (Math.floor(n.b / 4) !== k) continue;
      let dur = n.d * SB * 0.92;
      if (n.b === 11) dur = n.d * SB * 0.72; // 留空间给回转音
      push(barStart[k] + n.b * SB, 'fmSax', { midi: n.m + shift, dur, vel: 0.74, pan: 0.04, room: 0.34 });
    }
  }
  // 乐句前的两个短倚音（下方邻音）：第 2、3 小节第一拍前半拍
  push(barStart[1] + 3.8 * SB, 'fmSax', { midi: 71, dur: 0.11, vel: 0.4, pan: -0.05, room: 0.3 }); // B4 → C#5
  push(barStart[2] + 3.8 * SB, 'fmSax', { midi: 78, dur: 0.11, vel: 0.4, pan: -0.05, room: 0.3 }); // F#5 → G#5
  // 第 3 小节长音上的回转：E5 保持 → F#5 → E5
  push(barStart[2] + 11.45 * SB, 'fmSax', { midi: 82, dur: 0.18 * SB, vel: 0.5, pan: 0.08, room: 0.34 });
  push(barStart[2] + 11.75 * SB, 'fmSax', { midi: 80, dur: 0.24 * SB, vel: 0.55, pan: 0.08, room: 0.34 });
  // 第 4 小节 turnaround：sax 即兴小句（E 大调内）
  for (const [b, m, d, v] of [[0, 80, 0.5, 0.62], [0.5, 83, 0.5, 0.62], [1.0, 85, 0.65, 0.68], [1.75, 83, 0.25, 0.52], [2.0, 80, 0.5, 0.6], [2.5, 78, 0.5, 0.58], [3.0, 76, 0.9, 0.62]]) {
    push(barStart[3] + b * SB, 'fmSax', { midi: m, dur: d * SB * 0.92, vel: v, pan: 0.04, room: 0.34 });
  }

  // 4) 轻柔的门限混响鼓：kick / gated snare / hat / shaker + 小节末轻 tom fill
  const snareTimes = [];
  for (let k = 0; k < 4; k++) {
    const b = barStart[k];
    push(b + 0 * SB, 'vaporKick', { vel: 0.78 });
    push(b + 2 * SB, 'vaporKick', { vel: 0.7 });
    push(b + 2.5 * SB, 'vaporKick', { vel: 0.36 });
    for (const [beat, v] of [[1, 0.62], [3, 0.68]]) {
      push(b + beat * SB, 'vaporSnare', { vel: v, gate: true, room: 0 });
      snareTimes.push(b + beat * SB);
    }
    for (let i = 0; i < 8; i++) push(b + i * 0.5 * SB, 'vaporHat', { vel: i % 2 ? 0.36 : 0.52, open: false });
    push(b + 3.5 * SB, 'vaporHat', { vel: 0.42, open: true });
    for (let i = 0; i < 16; i++) push(b + (i + 0.25) * 0.25 * SB, 'vaporShaker', { vel: 0.3 + (i % 4 === 1 ? 0.12 : 0) });
    // 第 4 拍后半拍的轻 tom 过门（用低噪军鼓/三角模拟，不抢旋律）
    if (k % 2 === 1) {
      push(b + 3.75 * SB, 'vaporSnare', { vel: 0.28, gate: false, room: 0.15 });
    }
  }
  // 门限：每个军鼓开启 0.22s 后骤然关闭（轻柔 gate，非重金属）
  snareGate.gain.setValueAtTime(0, 0);
  for (const ts of snareTimes) {
    snareGate.gain.setValueAtTime(0, ts);
    snareGate.gain.linearRampToValueAtTime(1, ts + 0.005);
    snareGate.gain.setValueAtTime(1, ts + 0.215);
    snareGate.gain.linearRampToValueAtTime(0, ts + 0.26);
  }

  // 5) 商场风铃 / 闪光点缀（fmBell，很轻）
  for (let k = 0; k < 4; k++) {
    push(barStart[k] + 0.0 * SB, 'fmBell', { midi: 88 + (k % 2 ? 3 : 0), dur: 0.2, vel: 0.25, pan: k % 2 ? 0.45 : -0.45, room: 0.35, decay: 0.7, ratio: 2.4, index: 1.2 });
    push(barStart[k] + 2.5 * SB, 'fmBell', { midi: 92, dur: 0.15, vel: 0.18, pan: 0.3, room: 0.35, decay: 0.5, ratio: 2.4, index: 1.0 });
  }

  events.sort((a, b) => a.t - b.t);

  // 路由并调度源素材事件
  for (const ev of events) {
    const out = ctx.createGain(); out.connect(dryBus);
    if (ev.gate) out.connect(snareIn);
    if (ev.room) { const sg = ctx.createGain(); sg.gain.value = ev.room; out.connect(sg); sg.connect(hallIn); }
    let dest = out;
    if (ev.pan) { const p = ctx.createStereoPanner(); p.pan.value = ev.pan; p.connect(out); dest = p; }
    scheduleInstrument(ctx, dest, ev.t, ev, R);
  }

  return await ctx.startRendering();
}
