/**
 * 全片时代乐器音色库——全部由 Web Audio 节点与 JS 逐样本合成的 AudioBuffer 程序化生成。
 * 每个乐器函数签名：(ctx, out, when, ev, R)
 *   ctx  AudioContext / OfflineAudioContext
 *   out  该事件的输出节点（已接好声像、干声与混响送出）
 *   when AudioContext 绝对时间（秒）
 *   ev   { midi, dur(秒), vel, ...乐器专属参数 }
 *   R    { track(src), sr }  —— realtime 时登记可停止的 source，offline 时是空操作
 * 不使用任何外部音频文件，也不使用 Math.random / Date.now。
 */
import {
  midiToFreq, getWhiteBuffer, getLofiNoiseBuffer, getPulseWave, getKSRing,
  adsr, perc, noiseBurst, hash01, clamp, mulberry32,
} from './dsp.js';

export const INSTRUMENTS = Object.create(null);
const val = (ev, d = 0.7) => ev.vel ?? d;

// ───────────────────────────── 基础合成器 ─────────────────────────────

/** 弓弦乐（低弦 / 大提琴 / 小提琴 / 弦乐琶音 / 震音弦乐 / 暖 pad）。 */
function bowed(ctx, out, when, ev, R, o = {}) {
  const v = val(ev);
  const freq = midiToFreq(ev.midi) * Math.pow(2, (ev.cents ?? 0) / 1200);
  const dur = Math.max(0.04, ev.dur ?? 0.5);
  const r = o.r ?? 0.2;
  const end = when + Math.max(dur, 0.02) + r + 0.06;
  const peak = v * (o.peak ?? 0.1) * (ev.gainMul ?? 1);
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass'; filt.frequency.value = o.cutoff ?? 1500; filt.Q.value = o.q ?? 0.7;
  const amp = ctx.createGain();
  adsr(amp.gain, when, dur, { a: o.a ?? 0.08, d: o.d ?? 0.2, s: o.s ?? 0.82, r, peak });
  let tail = amp;
  if (o.tremRate) {
    const depth = o.tremDepth ?? 0.4;
    const trem = ctx.createGain(); trem.gain.value = 1 - depth * 0.5;
    const tl = ctx.createOscillator(); tl.type = 'sine'; tl.frequency.value = o.tremRate;
    const tg = ctx.createGain(); tg.gain.value = depth * 0.5;
    tl.connect(tg); tg.connect(trem.gain); tl.start(when); tl.stop(end); R.track(tl);
    filt.connect(amp); amp.connect(trem); tail = trem;
  } else {
    filt.connect(amp);
  }
  tail.connect(out);
  const n = o.voices ?? 2;
  const dt = o.detune ?? 7;
  const dets = n <= 1 ? [0] : n === 2 ? [-dt, dt] : [-dt, 0, dt];
  const oscs = [];
  for (const d of dets) {
    const osc = ctx.createOscillator(); osc.type = o.type ?? 'sawtooth';
    osc.frequency.value = freq; osc.detune.value = d;
    osc.connect(filt); osc.start(when); osc.stop(end); R.track(osc); oscs.push(osc);
  }
  if (o.vibCents) {
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = o.vibRate ?? 5.2;
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, when);
    lg.gain.linearRampToValueAtTime(o.vibCents, when + (o.vibDelay ?? 0.12));
    lfo.connect(lg); for (const osc of oscs) lg.connect(osc.detune);
    lfo.start(when); lfo.stop(end); R.track(lfo);
  }
  return end;
}

function instLowStrings(ctx, out, when, ev, R) {
  return bowed(ctx, out, when, ev, R, { type: 'sawtooth', voices: 2, detune: 5, cutoff: 560, q: 0.8, a: 0.26, d: 0.5, s: 0.86, r: 0.5, peak: 0.11, vibCents: 4, vibRate: 4.6, vibDelay: 0.4 });
}
function instCello(ctx, out, when, ev, R) {
  return bowed(ctx, out, when, ev, R, { type: 'sawtooth', voices: 2, detune: 6, cutoff: 980, q: 0.7, a: 0.08, d: 0.25, s: 0.82, r: 0.24, peak: 0.18, vibCents: 6, vibRate: 5.0, vibDelay: 0.16 });
}
function instViolinLead(ctx, out, when, ev, R) {
  return bowed(ctx, out, when, ev, R, { type: 'sawtooth', voices: 3, detune: 8, cutoff: 2400, q: 0.6, a: 0.06, d: 0.18, s: 0.86, r: 0.24, peak: 0.15, vibCents: 8, vibRate: 5.2, vibDelay: 0.12 });
}
function instStringArp(ctx, out, when, ev, R) {
  return bowed(ctx, out, when, ev, R, { type: 'sawtooth', voices: 2, detune: 7, cutoff: 1900, q: 0.6, a: 0.014, d: 0.2, s: 0.22, r: 0.2, peak: 0.15 });
}
function instTremoloStrings(ctx, out, when, ev, R) {
  return bowed(ctx, out, when, ev, R, { type: 'sawtooth', voices: 3, detune: 10, cutoff: 2500, q: 0.8, a: 0.03, d: 0.08, s: 0.9, r: 0.09, peak: 0.16, vibCents: 6, vibRate: 5.8, vibDelay: 0.04, tremRate: 11.5, tremDepth: 0.56 });
}
function instTremoloLow(ctx, out, when, ev, R) {
  return bowed(ctx, out, when, ev, R, { type: 'sawtooth', voices: 2, detune: 8, cutoff: 720, q: 0.8, a: 0.16, d: 0.2, s: 0.9, r: 0.16, peak: 0.11, vibCents: 3, vibRate: 4.4, vibDelay: 0.1, tremRate: 8.2, tremDepth: 0.4 });
}
function instWarmPad(ctx, out, when, ev, R) {
  return bowed(ctx, out, when, ev, R, { type: 'sawtooth', voices: 2, detune: 6, cutoff: 1100, q: 0.6, a: 0.22, d: 0.3, s: 0.9, r: 0.5, peak: 0.055, vibCents: 2.5, vibRate: 4.2, vibDelay: 0.3 });
}

/** 吹管：骨笛 / 竹笛 / 箫 / 玛雅陶笛。气声 + 正弦基音 + 附加泛音 + 延迟颤音。 */
function flute(ctx, out, when, ev, R, o = {}) {
  const v = val(ev);
  const f = ev.freq ?? midiToFreq(ev.midi) * Math.pow(2, (ev.cents ?? 0) / 1200);
  const dur = Math.max(0.05, ev.dur ?? 0.4);
  const r = o.r ?? 0.1;
  const end = when + dur + r + 0.06;
  const amp = ctx.createGain();
  adsr(amp.gain, when, dur, { a: o.a ?? 0.03, d: o.d ?? 0.06, s: o.s ?? 0.82, r, peak: v * (o.peak ?? 0.2) * (ev.gainMul ?? 1) });
  amp.connect(out);
  const oscs = [];
  const main = ctx.createOscillator(); main.type = o.type ?? 'sine';
  if (ev.fromMidi != null) {
    main.frequency.setValueAtTime(midiToFreq(ev.fromMidi), when);
    main.frequency.exponentialRampToValueAtTime(f, when + 0.09);
  } else if (o.scoop) {
    main.frequency.setValueAtTime(f * 0.95, when);
    main.frequency.exponentialRampToValueAtTime(f, when + (o.scoopT ?? 0.07));
  } else main.frequency.value = f;
  if (ev.endCents) main.detune.linearRampToValueAtTime(ev.endCents, when + dur);
  main.connect(amp); main.start(when); main.stop(end); R.track(main); oscs.push(main);
  for (const p of o.partials ?? []) {
    const h = ctx.createOscillator(); h.type = 'sine'; h.frequency.value = f * p.ratio; h.detune.value = p.detune ?? 0;
    const hg = ctx.createGain(); hg.gain.value = p.amp;
    h.connect(hg); hg.connect(amp); h.start(when); h.stop(end); R.track(h); oscs.push(h);
  }
  const vibCents = ev.vibCents ?? o.vibCents;
  if (vibCents) {
    const lfo = ctx.createOscillator(); lfo.frequency.value = o.vibRate ?? 5.0;
    const lg = ctx.createGain(); lg.gain.setValueAtTime(0, when);
    lg.gain.linearRampToValueAtTime(vibCents, when + (o.vibDelay ?? 0.15));
    lfo.connect(lg); for (const osc of oscs) lg.connect(osc.detune);
    lfo.start(when); lfo.stop(end); R.track(lfo);
  }
  if (o.breath) {
    const src = ctx.createBufferSource(); src.buffer = getWhiteBuffer(ctx, 4, 2); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = o.breathFreq ?? 1800; bp.Q.value = o.breathQ ?? 0.7;
    const bg = ctx.createGain();
    adsr(bg.gain, when, dur, { a: (o.a ?? 0.03), d: 0.08, s: 0.62, r, peak: v * o.breath * (ev.gainMul ?? 1) });
    src.connect(bp); bp.connect(bg); bg.connect(out);
    src.start(when, hash01(Math.round(when * 1000), 5, 9) * 2.5); src.stop(end); R.track(src);
  }
  return end;
}
function instBoneFlute(ctx, out, when, ev, R) {
  return flute(ctx, out, when, ev, R, { type: 'sine', peak: 0.26, a: 0.035, d: 0.06, s: 0.82, r: 0.11, partials: [{ ratio: 2, amp: 0.2 }, { ratio: 3, amp: 0.055 }], breath: 0.17, breathFreq: 1900, breathQ: 0.7, scoop: true, scoopT: 0.085, vibRate: 4.4, vibCents: 7, vibDelay: 0.2 });
}
function instDizi(ctx, out, when, ev, R) {
  return flute(ctx, out, when, ev, R, { type: 'sine', peak: 0.2, a: 0.014, d: 0.05, s: 0.82, r: 0.075, partials: [{ ratio: 2, amp: 0.32 }, { ratio: 3, amp: 0.14 }, { ratio: 4, amp: 0.05 }], breath: 0.14, breathFreq: 3300, breathQ: 0.6, scoop: false, vibRate: 5.7, vibCents: 10, vibDelay: 0.12 });
}
function instXiao(ctx, out, when, ev, R) {
  return flute(ctx, out, when, ev, R, { type: 'sine', peak: 0.28, a: 0.055, d: 0.08, s: 0.85, r: 0.17, partials: [{ ratio: 2, amp: 0.14 }, { ratio: 3, amp: 0.035 }], breath: 0.2, breathFreq: 1400, breathQ: 0.8, scoop: true, scoopT: 0.06, vibRate: 4.6, vibCents: 12, vibDelay: 0.18 });
}
function instMayaOcarina(ctx, out, when, ev, R) {
  return flute(ctx, out, when, ev, R, { type: 'sine', peak: 0.25, a: 0.04, d: 0.07, s: 0.82, r: 0.13, partials: [{ ratio: 2, amp: 0.12 }, { ratio: 3, amp: 0.04 }], breath: 0.22, breathFreq: 1200, breathQ: 0.9, scoop: true, scoopT: 0.05, vibRate: 5.0, vibCents: 8, vibDelay: 0.16 });
}

/** 正弦蜂鸣：示波器版块的主角，纯净正弦 + 极轻二次谐波。 */
function instSineBeep(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi);
  const dur = Math.max(0.04, ev.dur ?? 0.2);
  const end = when + dur + 0.06;
  const g = ctx.createGain(); adsr(g.gain, when, dur, { a: 0.005, d: 0.02, s: 0.88, r: 0.035, peak: v * 0.2 * (ev.gainMul ?? 1) });
  g.connect(out);
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(g); o.start(when); o.stop(end); R.track(o);
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2; const g2 = ctx.createGain(); g2.gain.value = 0.035;
  o2.connect(g2); g2.connect(g); o2.start(when); o2.stop(end); R.track(o2);
  if (ev.bendCents) { o.detune.setValueAtTime(0, when); o.detune.linearRampToValueAtTime(ev.bendCents, when + dur); o2.detune.setValueAtTime(0, when); o2.detune.linearRampToValueAtTime(ev.bendCents, when + dur); }
  return end;
}

/** 旋钮拧错：频率、调制深度随李萨如曲线扭曲的示波器音。 */
function instScopeWarp(ctx, out, when, ev, R) {
  const v = val(ev); const f0 = midiToFreq(ev.midi); const dur = Math.max(0.12, ev.dur ?? 0.25);
  const end = when + dur + 0.08;
  const amp = ctx.createGain(); adsr(amp.gain, when, dur, { a: 0.004, d: 0.03, s: 0.82, r: 0.03, peak: v * 0.18 });
  amp.connect(out);
  const car = ctx.createOscillator(); car.type = 'sine';
  const p = car.frequency;
  p.setValueAtTime(f0, when);
  p.exponentialRampToValueAtTime(f0 * 1.9, when + dur * 0.22);
  p.exponentialRampToValueAtTime(f0 * 0.62, when + dur * 0.5);
  p.exponentialRampToValueAtTime(f0 * 1.35, when + dur * 0.78);
  p.exponentialRampToValueAtTime(f0, when + dur);
  const mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = f0 * 2.414;
  const mg = ctx.createGain();
  mg.gain.setValueAtTime(f0 * 1.2, when);
  mg.gain.linearRampToValueAtTime(f0 * 3.0, when + dur * 0.3);
  mg.gain.linearRampToValueAtTime(f0 * 0.35, when + dur * 0.75);
  mg.gain.linearRampToValueAtTime(f0 * 0.08, when + dur);
  mod.connect(mg); mg.connect(car.frequency);
  const wob = ctx.createOscillator(); wob.type = 'sine';
  wob.frequency.value = 23; const wg = ctx.createGain(); wg.gain.value = f0 * 0.16; wob.connect(wg); wg.connect(car.frequency);
  car.connect(amp);
  car.start(when); car.stop(end + 0.02); R.track(car);
  mod.start(when); mod.stop(end + 0.02); R.track(mod);
  wob.start(when); wob.stop(end + 0.02); R.track(wob);
  // 失控的次谐波锯齿低鸣
  const sub = ctx.createOscillator(); sub.type = 'triangle'; sub.frequency.setValueAtTime(f0 * 0.25, when); sub.frequency.exponentialRampToValueAtTime(f0 * 0.16, when + dur);
  const sg = ctx.createGain(); adsr(sg.gain, when, dur, { a: 0.01, d: 0.02, s: 0.7, r: 0.04, peak: v * 0.035 });
  sub.connect(sg); sg.connect(out); sub.start(when); sub.stop(end); R.track(sub);
  return end;
}

/** 电子管低频嗡声（55Hz + 谐波 + 缓慢摆动）。短块重叠调度，任意 seek 后都能听到。 */
function instTubeHum(ctx, out, when, ev, R) {
  const v = val(ev); const dur = Math.max(0.1, ev.dur ?? 0.5);
  const end = when + dur + 0.12;
  const amp = ctx.createGain(); adsr(amp.gain, when, dur, { a: 0.045, d: 0.08, s: 0.9, r: 0.1, peak: v });
  amp.connect(out);
  const parts = [[55, 1], [110, 0.45], [165, 0.24], [220, 0.11], [330, 0.05]];
  const oscs = [];
  for (const [fr, a] of parts) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fr;
    const g = ctx.createGain(); g.gain.value = a; o.connect(g); g.connect(amp);
    o.start(when); o.stop(end); R.track(o); oscs.push(o);
  }
  const o5 = ctx.createOscillator(); o5.type = 'sine'; o5.frequency.value = 15700; const g5 = ctx.createGain(); g5.gain.value = 0.003;
  o5.connect(g5); g5.connect(amp); o5.start(when); o5.stop(end); R.track(o5);
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.63; const lg = ctx.createGain(); lg.gain.value = 2.5;
  lfo.connect(lg); for (const o of oscs) lg.connect(o.detune); lfo.start(when); lfo.stop(end); R.track(lfo);
  return end;
}

/** FM 电钢琴：1:1 调制 + 高频 tine 短音，80 年代商场 BGM 的和弦铺底。 */
function instFmEPiano(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi) * Math.pow(2, (ev.cents ?? 0) / 1200);
  const dur = Math.max(0.1, ev.dur ?? 1.0);
  const r = ev.r ?? 0.3, end = when + dur + r + 0.06;
  const amp = ctx.createGain();
  adsr(amp.gain, when, dur, { a: ev.a ?? 0.006, d: ev.d ?? 0.45, s: ev.s ?? 0.5, r, peak: v * (ev.peak ?? 0.13) * (ev.gainMul ?? 1) });
  amp.connect(out);
  const car = ctx.createOscillator(); car.type = 'sine'; car.frequency.value = f;
  const mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = f * (ev.ratio ?? 1);
  const mg = ctx.createGain(); const idx = (ev.index ?? 2.3) * f;
  mg.gain.setValueAtTime(idx, when);
  mg.gain.exponentialRampToValueAtTime(Math.max(1, idx * 0.1), when + Math.min(0.42, dur));
  mod.connect(mg); mg.connect(car.frequency); car.connect(amp);
  const tine = ctx.createOscillator(); tine.type = 'sine'; tine.frequency.value = f * 4.0;
  const tg = ctx.createGain(); perc(tg.gain, when, { a: 0.002, d: 0.14, peak: v * (ev.tine ?? 0.03) });
  tine.connect(tg); tg.connect(amp);
  for (const o of [car, mod, tine]) { o.start(when); o.stop(end); R.track(o); }
  return end;
}

/** FM 萨克斯：1:1 FM 铜管感 + 锯齿簧片声 + 气噪 + 延迟颤音/滑音。 */
function instFmSax(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi);
  const dur = Math.max(0.12, ev.dur ?? 0.5);
  const end = when + dur + 0.2;
  const amp = ctx.createGain(); adsr(amp.gain, when, dur, { a: 0.028, d: 0.1, s: 0.82, r: 0.14, peak: v * 0.18 * (ev.gainMul ?? 1) });
  amp.connect(out);
  const car = ctx.createOscillator(); car.type = 'sine';
  const saw = ctx.createOscillator(); saw.type = 'sawtooth';
  if (ev.fromMidi != null) {
    const pf = midiToFreq(ev.fromMidi);
    for (const o of [car, saw]) { o.frequency.setValueAtTime(pf, when); o.frequency.exponentialRampToValueAtTime(f, when + 0.09); }
  } else {
    for (const o of [car, saw]) { o.frequency.setValueAtTime(f * 0.985, when); o.frequency.exponentialRampToValueAtTime(f, when + 0.06); }
  }
  const mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = f;
  const mg = ctx.createGain(); const ib = f * (ev.index ?? 2.0);
  mg.gain.setValueAtTime(ib * 2.0, when);
  mg.gain.exponentialRampToValueAtTime(Math.max(0.01, ib * 0.5), when + 0.28);
  mod.connect(mg); mg.connect(car.frequency);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; lp.Q.value = 0.8;
  const sg = ctx.createGain(); sg.gain.value = 0.25;
  saw.connect(lp); lp.connect(sg); sg.connect(amp); car.connect(amp);
  const oscs = [car, mod, saw];
  const lfo = ctx.createOscillator(); lfo.frequency.value = 5.3;
  const lg = ctx.createGain(); lg.gain.setValueAtTime(0, when); lg.gain.linearRampToValueAtTime(ev.vibrato ?? 9, when + 0.2);
  lfo.connect(lg); for (const o of oscs) lg.connect(o.detune);
  for (const o of [...oscs, lfo]) { o.start(when); o.stop(end); R.track(o); }
  // 气声
  const src = ctx.createBufferSource(); src.buffer = getWhiteBuffer(ctx, 4, 2); src.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.7;
  const bg = ctx.createGain(); adsr(bg.gain, when, dur, { a: 0.03, d: 0.08, s: 0.55, r: 0.12, peak: v * 0.035 });
  src.connect(bp); bp.connect(bg); bg.connect(out); src.start(when, hash01(Math.round(when * 1000), 2, 5) * 2.5); src.stop(end); R.track(src);
  return end;
}

/** 无品贝斯：滑音、圆润的三角+正弦低频。 */
function instFretlessBass(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi);
  const dur = Math.max(0.1, ev.dur ?? 0.4);
  const end = when + dur + 0.14;
  const amp = ctx.createGain(); adsr(amp.gain, when, dur, { a: 0.014, d: 0.12, s: 0.72, r: 0.1, peak: v * 0.22 * (ev.gainMul ?? 1) });
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.9;
  lp.connect(amp); amp.connect(out);
  for (const [type, g, oct] of [['sawtooth', 0.5, 1], ['triangle', 0.6, 1], ['sine', 0.7, 1]]) {
    const o = ctx.createOscillator(); o.type = type;
    const startF = ev.fromMidi != null ? midiToFreq(ev.fromMidi) : f * 0.955;
    o.frequency.setValueAtTime(startF, when);
    o.frequency.exponentialRampToValueAtTime(f, when + (ev.fromMidi != null ? 0.11 : 0.065));
    const og = ctx.createGain(); og.gain.value = g; o.connect(og); og.connect(lp);
    o.start(when); o.stop(end); R.track(o);
  }
  return end;
}

/** 原始人声吟唱：锯齿声源 + 三个元音共振峰带通 + 气声 + 颤音。 */
const VOWELS = {
  o: [[450, 1, 6], [800, 0.45, 8], [2830, 0.1, 9]],
  a: [[800, 1, 7], [1150, 0.5, 8], [2900, 0.13, 9]],
  u: [[350, 1, 6], [600, 0.4, 8], [2700, 0.08, 9]],
  e: [[500, 1, 7], [1800, 0.35, 9], [2500, 0.1, 9]],
};
function instChant(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi);
  const dur = Math.max(0.15, ev.dur ?? 0.8);
  const end = when + dur + 0.3;
  const vowel = VOWELS[ev.vowel ?? 'o'] ?? VOWELS.o;
  const amp = ctx.createGain(); adsr(amp.gain, when, dur, { a: ev.a ?? 0.11, d: 0.16, s: 0.8, r: 0.18, peak: v * 0.24 * (ev.gainMul ?? 1) });
  amp.connect(out);
  const dry = ctx.createGain(); dry.gain.value = 0.25; dry.connect(amp);
  const voice = ctx.createOscillator(); voice.type = 'sawtooth';
  voice.frequency.setValueAtTime(f * 0.97, when); voice.frequency.exponentialRampToValueAtTime(f, when + 0.1);
  voice.connect(dry);
  const voice2 = ctx.createOscillator(); voice2.type = 'sawtooth'; voice2.frequency.value = f; voice2.detune.value = 9; voice2.connect(dry);
  for (const [ff, a, q] of vowel) {
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q;
    const g = ctx.createGain(); g.gain.value = a * 0.9;
    voice.connect(bp); voice2.connect(bp); bp.connect(g); g.connect(amp);
  }
  const lfo = ctx.createOscillator(); lfo.frequency.value = ev.vibRate ?? 4.6;
  const lg = ctx.createGain(); lg.gain.setValueAtTime(0, when); lg.gain.linearRampToValueAtTime(ev.vib ?? 10, when + 0.25);
  lfo.connect(lg); lg.connect(voice.detune); lg.connect(voice2.detune);
  for (const o of [voice, voice2, lfo]) { o.start(when); o.stop(end); R.track(o); }
  const src = ctx.createBufferSource(); src.buffer = getWhiteBuffer(ctx, 4, 2); src.loop = true;
  const bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 1500; bp2.Q.value = 0.6;
  const bg = ctx.createGain(); adsr(bg.gain, when, dur, { a: 0.12, d: 0.1, s: 0.5, r: 0.2, peak: v * 0.04 });
  src.connect(bp2); bp2.connect(bg); bg.connect(amp); src.start(when, hash01(Math.round(when * 1000), 8, 1) * 2.5); src.stop(end); R.track(src);
  return end;
}

/** 蒸汽波母带源专用的 80 年代门限混响鼓组（与全片其它鼓组区分）。 */
function instVaporKick(ctx, out, when, ev, R) {
  return membrane(ctx, out, when, ev, R, { f0: 118, f1: 46, sweep: 0.09, dur: 0.22, tone: 0.55, noise: 0.05, noiseFreq: 1400, noiseType: 'highpass', noiseDur: 0.012 });
}
function instVaporSnare(ctx, out, when, ev, R) {
  const v = val(ev);
  noiseBurst(ctx, out, R, when, { dur: 0.17, type: 'bandpass', freq: 1650, q: 0.7, gain: v * 0.2, attack: 0.002, seed: 31 });
  noiseBurst(ctx, out, R, when, { dur: 0.05, type: 'highpass', freq: 4200, q: 0.7, gain: v * 0.05, attack: 0.002, seed: 32 });
  return membrane(ctx, out, when, ev, R, { type: 'triangle', f0: 205, f1: 168, sweep: 0.05, dur: 0.1, tone: 0.15, noise: 0 });
}
function instVaporHat(ctx, out, when, ev, R) {
  return noiseBurst(ctx, out, R, when, { dur: ev.open ? 0.14 : 0.035, type: 'highpass', freq: 8000, q: 0.7, gain: val(ev) * 0.08, attack: 0.001, seed: 41 });
}
function instVaporShaker(ctx, out, when, ev, R) {
  return noiseBurst(ctx, out, R, when, { dur: 0.075, type: 'bandpass', freq: 5200, q: 0.9, gain: val(ev) * 0.05, attack: 0.018, seed: 42 });
}

/** FM 铃声（早期 MIDI 铃声 / 商场风铃 / 和声琶音）。 */
function instFmBell(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi);
  const dur = Math.max(0.06, ev.dur ?? 0.3);
  const decayN = ev.decay ?? 0.42;
  const end = when + Math.max(dur, 0.1) + decayN + 0.05;
  const amp = ctx.createGain(); perc(amp.gain, when, { a: 0.002, d: Math.max(dur, 0.08) + decayN, peak: v * (ev.peak ?? 0.075) * (ev.gainMul ?? 1) });
  amp.connect(out);
  const car = ctx.createOscillator(); car.type = 'sine'; car.frequency.value = f;
  const mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = f * (ev.ratio ?? 3.5);
  const mg = ctx.createGain(); mg.gain.setValueAtTime(f * (ev.index ?? 2.2), when); mg.gain.exponentialRampToValueAtTime(Math.max(0.5, f * 0.08), when + Math.min(0.25, decayN));
  mod.connect(mg); mg.connect(car.frequency); car.connect(amp);
  for (const o of [car, mod]) { o.start(when); o.stop(end); R.track(o); }
  return end;
}

/** 加法钟体：非谐分音 + 拍频 + 敲击噪声。返回最大结束时间。 */
function additive(ctx, out, when, R, o) {
  const f = o.freq ?? midiToFreq(o.midi);
  let maxEnd = when;
  const dscale = o.decayScale ?? 1;
  for (const p of o.parts) {
    const pf = f * p.r;
    if (pf > ctx.sampleRate * 0.46) continue;
    const dets = p.detunes ?? [0];
    for (const dc of dets) {
      const osc = ctx.createOscillator(); osc.type = 'sine';
      const freq = pf * Math.pow(2, dc / 1200);
      if (p.glide) { osc.frequency.setValueAtTime(freq * p.glide[0], when); osc.frequency.exponentialRampToValueAtTime(freq * p.glide[1], when + p.glide[2]); }
      else osc.frequency.value = freq;
      const g = ctx.createGain();
      const d = Math.max(0.02, p.d * dscale);
      const end = perc(g.gain, when + (p.delay ?? 0), { a: o.attack ?? 0.002, d, peak: (o.vel ?? 0.7) * (o.peak ?? 0.08) * (p.a ?? 1) / dets.length });
      osc.connect(g); g.connect(out); osc.start(when + (p.delay ?? 0)); osc.stop(end + 0.03); R.track(osc);
      if (end > maxEnd) maxEnd = end;
    }
  }
  if (o.strike) {
    const e2 = noiseBurst(ctx, out, R, when, { dur: o.strike.dur ?? 0.035, type: o.strike.type ?? 'bandpass', freq: o.strike.freq ?? 2000, q: o.strike.q ?? 1.2, gain: (o.vel ?? 0.7) * (o.strike.gain ?? 0.06), attack: 0.001, seed: o.strike.seed ?? 3 });
    if (e2 > maxEnd) maxEnd = e2;
  }
  return maxEnd;
}

/** 曾侯乙式编钟：青铜合瓦钟体的非谐分音。 */
function instBianzhong(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi);
  const scale = clamp(1.45 - f / 1600, 0.6, 1.3) * (ev.ring ?? 1);
  const end = additive(ctx, out, when, R, {
    freq: f, vel: v, peak: 0.082, decayScale: scale * 1.15,
    parts: [
      { r: 1, a: 1, d: 1.95, detunes: [-2, 2] },
      { r: 2.0, a: 0.42, d: 1.35, detunes: [-1.2, 1.2] },
      { r: 2.76, a: 0.24, d: 0.8 },
      { r: 4.08, a: 0.12, d: 0.4 },
      { r: 5.45, a: 0.06, d: 0.24 },
    ],
    strike: { freq: 2100, q: 1.7, dur: 0.035, gain: 0.04, seed: 11 },
  });
  return end;
}

/** 中国小锣（带音高上滑的金属声）。 */
function instSmallGong(ctx, out, when, ev, R) {
  const v = val(ev); const f = ev.midi ? midiToFreq(ev.midi) : (ev.freq ?? 440);
  return additive(ctx, out, when, R, {
    freq: f, vel: v, peak: 0.08,
    parts: [
      { r: 1, a: 1, d: 0.55, glide: [0.955, 1.0, 0.06] },
      { r: 1.48, a: 0.58, d: 0.38, glide: [0.955, 1.0, 0.06] },
      { r: 2.03, a: 0.34, d: 0.26 },
      { r: 2.74, a: 0.2, d: 0.17 },
      { r: 3.76, a: 0.1, d: 0.1 },
    ],
    strike: { freq: 2800, q: 0.9, dur: 0.08, gain: 0.08, seed: 21 },
  });
}

/** 膜鸣/木质打击乐通用：音高下滑的正弦/三角波 + 噪声敲击。 */
function membrane(ctx, out, when, ev, R, o = {}) {
  const v = val(ev);
  const osc = ctx.createOscillator(); osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f0, when);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), when + (o.sweep ?? 0.08));
  let node = osc;
  if (o.lp) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.lp; lp.Q.value = 0.7; osc.connect(lp); node = lp; }
  const g = ctx.createGain();
  const end = perc(g.gain, when, { a: o.a ?? 0.002, d: o.dur, peak: v * (o.tone ?? 0.3) * (ev.gainMul ?? 1) });
  node.connect(g); g.connect(out); osc.start(when); osc.stop(end + 0.03); R.track(osc);
  let last = end;
  if (o.noise) {
    last = Math.max(last, noiseBurst(ctx, out, R, when, { dur: o.noiseDur ?? 0.08, type: o.noiseType ?? 'bandpass', freq: o.noiseFreq ?? 1200, q: o.noiseQ ?? 0.8, gain: v * o.noise * (ev.gainMul ?? 1), attack: 0.001, seed: Math.round(o.f0) }));
  }
  return last;
}

/** Karplus-Strong 拨弦播放：缓存拨弦缓冲，可选从 fromMidi 滑到目标音高。 */
function ksPlay(ctx, out, when, ev, R, o = {}) {
  const v = val(ev);
  const midi = ev.midi;
  const f = midiToFreq(midi);
  const genDur = Math.max(0.12, Math.min(3.2, (ev.dur ?? 0.3) + (o.tail ?? 0.3)));
  const qdur = Math.ceil(genDur * 20) / 20;
  const key = [o.key ?? 'ks', midi, qdur.toFixed(2), o.bright ?? 0.5, o.t60 ?? 1, o.damp ?? 0.5, o.seed ?? 1].join(':');
  const ring = getKSRing(ctx, key, { freq: f, dur: qdur, bright: o.bright ?? 0.5, t60: o.t60 ?? 1, damp: o.damp ?? 0.5, seed: o.seed ?? 1 });
  const src = ctx.createBufferSource(); src.buffer = ring.buffer;
  const rate = ring.rate;
  if (ev.fromMidi != null) {
    src.playbackRate.setValueAtTime(rate * Math.pow(2, (ev.fromMidi - midi) / 12), when);
    src.playbackRate.exponentialRampToValueAtTime(rate, when + (o.glide ?? 0.09));
  } else src.playbackRate.value = rate;
  let node = src;
  if (o.lp) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = o.lp; lp.Q.value = 0.6; src.connect(lp); node = lp; }
  const g = ctx.createGain(); g.gain.value = v * (o.gain ?? 1) * (ev.gainMul ?? 1);
  node.connect(g); g.connect(out);
  const stopAt = when + qdur / rate + 0.04;
  src.start(when); src.stop(stopAt); R.track(src);
  if (o.pick) noiseBurst(ctx, out, R, when, { dur: 0.02, type: 'bandpass', freq: o.pickFreq ?? 3000, q: 0.8, gain: v * o.pick * (ev.gainMul ?? 1), attack: 0.0008, seed: midi });
  return when + qdur / rate;
}

/** 拨弦乐器家族。 */
function instPipa(ctx, out, when, ev, R) {
  return ksPlay(ctx, out, when, ev, R, { key: 'pipa', bright: 0.84, t60: 0.82, damp: 0.53, gain: 0.95, tail: 0.28, pick: 0.1, pickFreq: 3400 });
}
function instEgyptHarp(ctx, out, when, ev, R) {
  return ksPlay(ctx, out, when, ev, R, { key: 'egyptHarp', bright: 0.72, t60: 1.5, damp: 0.46, gain: 0.95, tail: 0.8, pick: 0.05, pickFreq: 3300 });
}
function instGuqin(ctx, out, when, ev, R) {
  return ksPlay(ctx, out, when, ev, R, { key: 'guqin', bright: 0.35, t60: 2.4, damp: 0.42, gain: 0.95, tail: 0.7, pick: 0.03, pickFreq: 2200 });
}
function instTanpura(ctx, out, when, ev, R) {
  return ksPlay(ctx, out, when, ev, R, { key: 'tanpura', bright: 0.3, t60: 3.0, damp: 0.4, gain: 0.55, tail: 1.1, pick: 0.012, pickFreq: 2000 });
}
function instShamisen(ctx, out, when, ev, R) {
  return ksPlay(ctx, out, when, ev, R, { key: 'shamisen', bright: 0.82, t60: 0.5, damp: 0.56, gain: 0.98, tail: 0.18, pick: 0.12, pickFreq: 2800 });
}
function instJazzBass(ctx, out, when, ev, R) {
  const v = val(ev);
  const end = ksPlay(ctx, out, when, ev, R, { key: 'jbass', bright: 0.32, t60: 0.7, damp: 0.42, gain: 0.85, tail: 0.16, pick: 0.035, pickFreq: 1500 });
  // 低音正弦垫一层，让爵士贝斯更有木质箱体感
  const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = midiToFreq(ev.midi);
  const g = ctx.createGain(); adsr(g.gain, when, Math.min(0.34, ev.dur ?? 0.3), { a: 0.008, d: 0.08, s: 0.45, r: 0.06, peak: v * 0.09 });
  o.connect(g); g.connect(out); o.start(when); o.stop(when + 0.5); R.track(o);
  return end;
}
function instGuqinHarm(ctx, out, when, ev, R) {
  return additive(ctx, out, when, R, {
    freq: midiToFreq(ev.midi), vel: val(ev), peak: 0.095,
    parts: [{ r: 1, a: 1, d: 1.35 }, { r: 2, a: 0.28, d: 0.7 }, { r: 3, a: 0.09, d: 0.4 }, { r: 4.02, a: 0.04, d: 0.25 }],
    strike: { freq: 3200, q: 1.5, dur: 0.012, gain: 0.015, seed: 6 },
  });
}
function instSitar(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi);
  const genDur = Math.min(3.0, Math.max(0.5, (ev.dur ?? 0.5) + 0.9));
  const qdur = Math.ceil(genDur * 20) / 20;
  const ring = getKSRing(ctx, 'sitar:' + ev.midi + ':' + qdur.toFixed(2), { freq: f, dur: qdur, bright: 0.85, t60: 2.3, damp: 0.5, seed: 4 });
  let end = when;
  for (const [mult, gain, det] of [[1, 0.62, 0], [1.006, 0.2, 0], [0.5, 0.16, 0]]) {
    const src = ctx.createBufferSource(); src.buffer = ring.buffer;
    const rate = ring.rate * mult;
    if (ev.fromMidi != null && mult === 1) {
      src.playbackRate.setValueAtTime(rate * Math.pow(2, (ev.fromMidi - ev.midi) / 12), when);
      src.playbackRate.exponentialRampToValueAtTime(rate, when + 0.12);
    } else src.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = v * gain * (ev.gainMul ?? 1);
    src.connect(g); g.connect(out); src.start(when); src.stop(when + qdur / rate + 0.05); R.track(src);
    end = Math.max(end, when + qdur / rate);
  }
  // jawari 琴桥的金属“嗡嗡”瞬态
  noiseBurst(ctx, out, R, when, { dur: 0.055, type: 'bandpass', freq: 2300, q: 1.4, gain: v * 0.035, attack: 0.001, seed: 17 });
  return end;
}

/** 钢琴类加法合成：迅捷击弦 + 指数衰减的多个谐波分音；Modern 用双弦微失谐。 */
function pianoTone(ctx, out, when, ev, R, o = {}) {
  const v = val(ev); const f = midiToFreq(ev.midi);
  const dur = Math.max(0.08, ev.dur ?? 0.4);
  const ring = Math.max(o.minRing ?? 0.5, dur + (o.extra ?? 0.3));
  let maxEnd = when;
  for (const [r, a, dm] of o.partials) {
    const dets = o.detunes ?? [0];
    for (const dc of dets) {
      const osc = ctx.createOscillator(); osc.type = 'sine';
      const pf = f * r * (1 + (o.inharm ?? 0.0004) * r * r);
      osc.frequency.value = pf; osc.detune.value = dc + (o.baseDetune ?? 0);
      const g = ctx.createGain();
      const end = perc(g.gain, when, { a: o.attack ?? 0.003, d: Math.max(0.06, ring * dm), peak: v * o.peak * a / dets.length });
      osc.connect(g); g.connect(out); osc.start(when); osc.stop(end + 0.03); R.track(osc);
      if (end > maxEnd) maxEnd = end;
    }
  }
  if (o.hammer) noiseBurst(ctx, out, R, when, { dur: 0.018, type: 'lowpass', freq: o.hammerFreq ?? 1400, q: 0.7, gain: v * o.hammer, attack: 0.0005, seed: ev.midi });
  return maxEnd;
}
function instTackPiano(ctx, out, when, ev, R) {
  return pianoTone(ctx, out, when, ev, R, {
    peak: 0.15, ring: ev.ring ?? Math.max(0.32, (ev.dur ?? 0.3) + 0.22), baseDetune: 7, extra: 0.14,
    partials: [[1, 1, 1], [2, 0.42, 0.72], [3, 0.22, 0.52], [4, 0.12, 0.38], [5, 0.07, 0.28], [6, 0.04, 0.2]],
    hammer: 0.035, hammerFreq: 1600,
  });
}
function instModernPiano(ctx, out, when, ev, R) {
  return pianoTone(ctx, out, when, ev, R, {
    peak: 0.155, ring: ev.ring ?? Math.max(0.8, (ev.dur ?? 0.4) + 0.45), detunes: [-1.3, 1.3], extra: 0.45,
    partials: [[1, 1, 1], [2, 0.42, 0.68], [3, 0.19, 0.48], [4, 0.09, 0.35], [5, 0.045, 0.27], [6, 0.022, 0.21], [8, 0.01, 0.15]],
    hammer: 0.018, hammerFreq: 2000,
  });
}

/** 教堂管风琴：加法拉杆（1,2,3,4,6,8 次谐波）+ 轻微失谐合唱。 */
function instChurchOrgan(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi);
  const dur = Math.max(0.15, ev.dur ?? 0.8);
  const r = ev.r ?? 0.16, end = when + dur + r + 0.06;
  const pedal = ev.kind === 'pedal';
  const amp = ctx.createGain();
  adsr(amp.gain, when, dur, { a: ev.a ?? 0.07, d: 0.16, s: 0.9, r, peak: v * (pedal ? 0.14 : 0.05) * (ev.gainMul ?? 1) });
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = pedal ? 680 : 2100; lp.Q.value = 0.5;
  lp.connect(amp); amp.connect(out);
  const bars = pedal ? [[1, 1], [2, 0.55], [3, 0.27], [4, 0.12]] : [[1, 1], [2, 0.62], [3, 0.4], [4, 0.28], [6, 0.16], [8, 0.08]];
  bars.forEach(([r, a], i) => {
    for (const [det, ga] of [[-2.5, 0.65], [2.5, 0.65]]) {
      if (f * r > ctx.sampleRate * 0.45) continue;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * r; o.detune.value = det + (i % 2 ? 1.5 : 0);
      const g = ctx.createGain(); g.gain.value = a * ga;
      o.connect(g); g.connect(lp); o.start(when); o.stop(end); R.track(o);
    }
  });
  return end;
}

/** 打击乐群：手鼓、木鼓、神庙鼓、定音鼓、中国鼓、木框鼓。 */
function instHandDrum(ctx, out, when, ev, R) {
  const kind = ev.kind ?? 'low';
  if (kind === 'low') return membrane(ctx, out, when, ev, R, { f0: 104, f1: 54, sweep: 0.09, dur: 0.3, tone: 0.5, noise: 0.18, noiseType: 'lowpass', noiseFreq: 420, noiseDur: 0.12, noiseQ: 0.7 });
  if (kind === 'mid') return membrane(ctx, out, when, ev, R, { f0: 168, f1: 96, sweep: 0.06, dur: 0.2, tone: 0.38, noise: 0.22, noiseFreq: 900, noiseQ: 1.0, noiseDur: 0.07 });
  return membrane(ctx, out, when, ev, R, { f0: 330, f1: 245, sweep: 0.03, dur: 0.09, tone: 0.2, noise: 0.28, noiseFreq: 2500, noiseQ: 1.2, noiseDur: 0.06 });
}
function instLogDrum(ctx, out, when, ev, R) {
  const kind = ev.kind ?? 'low';
  if (kind === 'low') return membrane(ctx, out, when, ev, R, { f0: 212, f1: 148, sweep: 0.05, dur: 0.17, tone: 0.44, noise: 0.12, noiseFreq: 750, noiseType: 'bandpass', noiseQ: 2.1, noiseDur: 0.035 });
  return membrane(ctx, out, when, ev, R, { f0: 392, f1: 300, sweep: 0.035, dur: 0.1, tone: 0.32, noise: 0.14, noiseFreq: 1200, noiseType: 'bandpass', noiseQ: 2.2, noiseDur: 0.03 });
}
function instTempleDrum(ctx, out, when, ev, R) {
  return membrane(ctx, out, when, ev, R, { f0: 78, f1: 46, sweep: 0.12, dur: 0.5, tone: 0.55, noise: 0.15, noiseFreq: 260, noiseType: 'lowpass', noiseDur: 0.14, type: 'triangle' });
}
function instTimpani(ctx, out, when, ev, R) {
  return membrane(ctx, out, when, ev, R, { f0: 96, f1: 61, sweep: 0.1, dur: 0.95, tone: 0.52, noise: 0.1, noiseFreq: 190, noiseType: 'lowpass', noiseDur: 0.05 });
}
function instChineseDrum(ctx, out, when, ev, R) {
  const kind = ev.kind ?? 'dagu';
  if (kind === 'dagu') return membrane(ctx, out, when, ev, R, { type: 'triangle', f0: 152, f1: 82, sweep: 0.06, dur: 0.3, tone: 0.45, noise: 0.28, noiseFreq: 720, noiseQ: 0.8, noiseDur: 0.08 });
  return membrane(ctx, out, when, ev, R, { f0: 262, f1: 168, sweep: 0.04, dur: 0.14, tone: 0.32, noise: 0.32, noiseFreq: 1400, noiseQ: 1.0, noiseDur: 0.06 });
}
function instFrameDrum(ctx, out, when, ev, R) {
  return membrane(ctx, out, when, ev, R, { f0: 132, f1: 78, sweep: 0.07, dur: 0.26, tone: 0.38, noise: 0.15, noiseFreq: 560, noiseQ: 1.1, noiseDur: 0.06 });
}

/** 金属/木制打击乐。 */
function instChineseCymbal(ctx, out, when, ev, R) {
  const v = val(ev); let end = when;
  end = Math.max(end, noiseBurst(ctx, out, R, when, { dur: 0.26, type: 'highpass', freq: 3600, q: 0.7, gain: v * 0.15, attack: 0.002, seed: 61 }));
  end = Math.max(end, noiseBurst(ctx, out, R, when, { dur: 0.18, type: 'bandpass', freq: 6200, q: 0.6, gain: v * 0.1, attack: 0.002, seed: 62 }));
  return end;
}
function instSistrum(ctx, out, when, ev, R) {
  const v = val(ev); let end = when;
  for (let i = 0; i < 4; i++) {
    end = Math.max(end, noiseBurst(ctx, out, R, when + i * 0.018, { dur: 0.05, type: 'bandpass', freq: 7200 + i * 300, q: 2.5, gain: v * (0.075 - i * 0.012), attack: 0.001, seed: 70 + i }));
  }
  return end;
}
function instHyoshigi(ctx, out, when, ev, R) {
  const v = val(ev);
  const end = additive(ctx, out, when, R, { freq: 1080, vel: v, peak: 0.16, parts: [{ r: 1, a: 1, d: 0.03 }, { r: 1.63, a: 0.4, d: 0.022 }], strike: { freq: 1500, q: 3.2, dur: 0.028, gain: 0.2, seed: 51 } });
  return end;
}
function instRideCymbal(ctx, out, when, ev, R) {
  const v = val(ev);
  const e1 = noiseBurst(ctx, out, R, when, { dur: 0.28, type: 'highpass', freq: 6500, q: 0.7, gain: v * 0.035, attack: 0.002, seed: 52 });
  const e2 = additive(ctx, out, when, R, { freq: 5200, vel: v, peak: 0.016, parts: [{ r: 1, a: 1, d: 0.22 }, { r: 1.36, a: 0.5, d: 0.15 }] });
  return Math.max(e1, e2);
}
function instXylophone(ctx, out, when, ev, R) {
  const f = midiToFreq(ev.midi);
  const scale = clamp(520 / f, 0.35, 1.2);
  return additive(ctx, out, when, R, {
    freq: f, vel: val(ev), peak: 0.115, decayScale: scale,
    parts: [{ r: 1, a: 1, d: 0.27 }, { r: 3.0, a: 0.26, d: 0.085 }, { r: 6.2, a: 0.09, d: 0.036 }],
    strike: { freq: 4300, q: 1.2, dur: 0.012, gain: 0.07, seed: 12 },
  });
}

/** 爪哇甘美兰：青铜片琴（saron / peking / bonang）与铜锣家族（gong / kempul / kenong）。 */
function instGamelanBar(ctx, out, when, ev, R) {
  const f = midiToFreq(ev.midi); const v = val(ev); const kind = ev.kind ?? 'saron';
  if (kind === 'peking') {
    return additive(ctx, out, when, R, { freq: f, vel: v, peak: 0.075, parts: [{ r: 1, a: 1, d: 0.5, detunes: [-4, 4] }, { r: 2.76, a: 0.3, d: 0.17 }, { r: 5.4, a: 0.1, d: 0.08 }], strike: { freq: 4800, q: 1.2, dur: 0.01, gain: 0.05, seed: 22 } });
  }
  if (kind === 'bonang') {
    return additive(ctx, out, when, R, { freq: f, vel: v, peak: 0.075, parts: [{ r: 1, a: 1, d: 0.7, detunes: [-5, 5] }, { r: 2.0, a: 0.28, d: 0.42 }, { r: 2.76, a: 0.14, d: 0.22 }, { r: 5.4, a: 0.05, d: 0.1 }], strike: { freq: 3600, q: 1.4, dur: 0.014, gain: 0.035, seed: 23 } });
  }
  return additive(ctx, out, when, R, { freq: f, vel: v, peak: 0.09, parts: [{ r: 1, a: 1, d: 0.55, detunes: [-5, 5] }, { r: 2.76, a: 0.32, d: 0.2 }, { r: 5.4, a: 0.11, d: 0.085 }, { r: 8.9, a: 0.035, d: 0.045 }], strike: { freq: 3300, q: 1.1, dur: 0.013, gain: 0.045, seed: 24 } });
}
function instGamelanGong(ctx, out, when, ev, R) {
  const f = midiToFreq(ev.midi); const v = val(ev); const kind = ev.kind ?? 'gong';
  const ds = kind === 'gong' ? 1 : kind === 'kempul' ? 0.62 : 0.45;
  return additive(ctx, out, when, R, {
    freq: f, vel: v, peak: kind === 'gong' ? 0.085 : 0.06, decayScale: ds,
    parts: [
      { r: 1, a: 1, d: 2.6, detunes: [-6, 6] }, { r: 1.51, a: 0.55, d: 1.9, detunes: [-5, 5] },
      { r: 2.0, a: 0.4, d: 1.5 }, { r: 2.52, a: 0.26, d: 1.1 }, { r: 3.01, a: 0.16, d: 0.8, detunes: [-4, 4] },
      { r: 3.63, a: 0.09, d: 0.55 }, { r: 4.7, a: 0.045, d: 0.34 },
    ],
    strike: { freq: 950, q: 0.8, dur: 0.07, gain: 0.055, seed: 25 },
  });
}

/** 塔布拉鼓：dha=ge+na，tin 有共鸣，na 短促，ge 低音下滑。 */
function instTabla(ctx, out, when, ev, R) {
  const v = val(ev); const kind = ev.kind ?? 'na';
  if (kind === 'dha') {
    const a = instTabla(ctx, out, when, { ...ev, kind: 'ge', vel: v * 0.92 }, R);
    const b = instTabla(ctx, out, when, { ...ev, kind: 'na', vel: v * 0.8 }, R);
    return Math.max(a, b);
  }
  if (kind === 'ge') return membrane(ctx, out, when, ev, R, { type: 'triangle', f0: 108, f1: 62, sweep: 0.1, dur: 0.34, tone: 0.5, noise: 0.06, noiseFreq: 320, noiseType: 'lowpass', noiseDur: 0.04 });
  const tune = midiToFreq(ev.midi ?? 62);
  if (kind === 'tin') {
    const e1 = membrane(ctx, out, when, ev, R, { f0: tune, f1: tune * 0.975, sweep: 0.16, dur: 0.4, tone: 0.23, noise: 0.05, noiseFreq: 2600, noiseType: 'bandpass', noiseQ: 1.6, noiseDur: 0.022 });
    const e2 = additive(ctx, out, when, R, { freq: tune * 2.01, vel: v, peak: 0.025, parts: [{ r: 1, a: 1, d: 0.22 }] });
    return Math.max(e1, e2);
  }
  return membrane(ctx, out, when, ev, R, { f0: tune * 1.56, f1: tune * 1.36, sweep: 0.03, dur: 0.11, tone: 0.28, noise: 0.2, noiseFreq: 1600, noiseQ: 0.9, noiseDur: 0.045 });
}

/** 诺斯费拉图→示波器的通电：升频锯齿扫频 + 电容啸叫 + 电弧噼啪 + 电源低鸣。 */
function instElectrify(ctx, out, when, ev, R) {
  const v = val(ev); const dur = Math.max(0.25, ev.dur ?? 1.0); const end = when + dur + 0.15;
  const osc = ctx.createOscillator(); osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(65, when); osc.frequency.exponentialRampToValueAtTime(210, when + dur * 0.35); osc.frequency.exponentialRampToValueAtTime(980, when + dur * 0.8); osc.frequency.exponentialRampToValueAtTime(240, when + dur);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.2;
  bp.frequency.setValueAtTime(350, when); bp.frequency.exponentialRampToValueAtTime(5000, when + dur * 0.75); bp.frequency.exponentialRampToValueAtTime(600, when + dur);
  const eg = ctx.createGain(); adsr(eg.gain, when, dur, { a: 0.02, d: 0.1, s: 0.78, r: 0.12, peak: v * 0.075 });
  osc.connect(bp); bp.connect(eg); eg.connect(out); osc.start(when); osc.stop(end); R.track(osc);
  const w = ctx.createOscillator(); w.type = 'sine';
  w.frequency.setValueAtTime(420, when); w.frequency.exponentialRampToValueAtTime(2700, when + dur * 0.7); w.frequency.exponentialRampToValueAtTime(900, when + dur);
  const wg = ctx.createGain(); adsr(wg.gain, when, dur, { a: 0.02, d: 0.05, s: 0.65, r: 0.1, peak: v * 0.03 });
  w.connect(wg); wg.connect(out); w.start(when); w.stop(end); R.track(w);
  for (const [fr, a] of [[55, 0.07], [110, 0.035], [165, 0.018]]) {
    const h = ctx.createOscillator(); h.type = 'sine'; h.frequency.value = fr;
    const hg = ctx.createGain(); adsr(hg.gain, when, dur, { a: 0.03, d: 0.08, s: 0.85, r: 0.12, peak: v * a });
    h.connect(hg); hg.connect(out); h.start(when); h.stop(end); R.track(h);
  }
  noiseBurst(ctx, out, R, when + dur * 0.05, { dur: dur * 0.85, type: 'highpass', freq: 1500, q: 0.6, gain: v * 0.05, attack: 0.05, seed: 93 });
  noiseBurst(ctx, out, R, when + dur * 0.55, { dur: 0.12, type: 'bandpass', freq: 3200, q: 1.0, gain: v * 0.08, attack: 0.002, seed: 94 });
  return end;
}

/** 蒙克《呐喊》走调尖叫：5 个高音锯齿声部滑上滑下 + 颤音 + 嘶哑气噪 + 27Hz 抖动。 */
function instScreamCluster(ctx, out, when, ev, R) {
  const v = val(ev); const dur = Math.max(0.4, ev.dur ?? 1.1);
  const master = ctx.createGain(); master.connect(out);
  master.gain.setValueAtTime(0, when);
  master.gain.linearRampToValueAtTime(v * 0.55, when + 0.045);
  master.gain.linearRampToValueAtTime(v * 1.0, when + dur * 0.35);
  master.gain.exponentialRampToValueAtTime(v * 0.55, when + dur * 0.82);
  master.gain.linearRampToValueAtTime(0, when + dur + 0.05);
  const midis = ev.midis ?? [84, 85, 90, 93, 96];
  midis.forEach((m, i) => {
    const f = midiToFreq(m);
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f * 0.86, when);
    o.frequency.exponentialRampToValueAtTime(f * 1.55, when + dur * 0.3);
    o.frequency.exponentialRampToValueAtTime(f * 1.92, when + dur * 0.58);
    o.frequency.exponentialRampToValueAtTime(f * 1.32, when + dur * 0.82);
    o.frequency.exponentialRampToValueAtTime(f * 1.08, when + dur);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.2 + i * 0.4;
    bp.frequency.setValueAtTime(f * 1.3, when); bp.frequency.exponentialRampToValueAtTime(f * 2.5, when + dur * 0.55); bp.frequency.exponentialRampToValueAtTime(f * 1.5, when + dur);
    const g = ctx.createGain(); g.gain.value = (ev.voiceGain ?? 0.055) * (i === 0 ? 1.15 : 1);
    o.connect(bp); bp.connect(g); g.connect(master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 6.5 + i * 0.73;
    const lg = ctx.createGain(); lg.gain.value = 55 + i * 14; lfo.connect(lg); lg.connect(o.detune);
    o.start(when); o.stop(when + dur + 0.08); R.track(o);
    lfo.start(when); lfo.stop(when + dur + 0.08); R.track(lfo);
  });
  noiseBurst(ctx, out, R, when + dur * 0.08, { dur: dur * 0.82, type: 'bandpass', freq: 2800, q: 0.9, gain: v * 0.13, attack: 0.05, seed: 77 });
  const fl = ctx.createOscillator(); fl.frequency.value = 27; const fg = ctx.createGain(); fg.gain.value = v * 0.06;
  fl.connect(fg); fg.connect(master.gain); fl.start(when); fl.stop(when + dur + 0.06); R.track(fl);
  return when + dur + 0.08;
}

// ───────────────────────────── Pop Beat（短视频版块） ─────────────────────────────
function instPopLead(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi); const dur = Math.max(0.05, ev.dur ?? 0.25); const end = when + dur + 0.1;
  const amp = ctx.createGain(); adsr(amp.gain, when, dur, { a: 0.006, d: 0.07, s: 0.55, r: 0.06, peak: v * 0.16 });
  amp.connect(out);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.8;
  lp.frequency.setValueAtTime(ev.filter ?? 4200, when); lp.frequency.exponentialRampToValueAtTime(ev.filterEnd ?? 1200, when + Math.min(0.22, dur + 0.04));
  lp.connect(amp);
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = f; o1.detune.value = -4;
  const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = f; o2.detune.value = 4;
  const g2 = ctx.createGain(); g2.gain.value = 0.55; o1.connect(lp); o2.connect(g2); g2.connect(lp);
  for (const o of [o1, o2]) { o.start(when); o.stop(end); R.track(o); }
  return end;
}
function instPopBass(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi); const dur = Math.max(0.05, ev.dur ?? 0.22); const end = when + dur + 0.08;
  const amp = ctx.createGain(); adsr(amp.gain, when, dur, { a: 0.004, d: 0.09, s: 0.45, r: 0.05, peak: v * 0.2 });
  amp.connect(out);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 430; lp.Q.value = 1.2;
  const sw = ctx.createOscillator(); sw.type = 'sawtooth'; sw.frequency.value = f;
  const tri = ctx.createOscillator(); tri.type = 'triangle'; tri.frequency.value = f;
  const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = f;
  const tg = ctx.createGain(); tg.gain.value = 0.55; const sg = ctx.createGain(); sg.gain.value = 0.7;
  sw.connect(lp); lp.connect(amp); tri.connect(tg); tg.connect(amp); sub.connect(sg); sg.connect(amp);
  for (const o of [sw, tri, sub]) { o.start(when); o.stop(end); R.track(o); }
  return end;
}
function instPopChord(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi); const dur = Math.max(0.05, ev.dur ?? 0.2); const end = when + dur + 0.14;
  const amp = ctx.createGain(); adsr(amp.gain, when, dur, { a: 0.008, d: 0.14, s: 0.25, r: 0.12, peak: v * 0.05 });
  amp.connect(out);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.4;
  lp.frequency.setValueAtTime(ev.filter ?? 2400, when); lp.frequency.exponentialRampToValueAtTime(700, when + Math.min(0.28, dur + 0.08));
  lp.connect(amp);
  for (const dc of [-7, 7]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dc; o.connect(lp); o.start(when); o.stop(end); R.track(o); }
  return end;
}
function instPopPluck(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi); const dur = Math.max(0.08, ev.dur ?? 0.16);
  const amp = ctx.createGain(); const end = perc(amp.gain, when, { a: 0.003, d: dur + 0.28, peak: v * 0.095 }); amp.connect(out);
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.connect(amp); o.start(when); o.stop(end + 0.03); R.track(o);
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2; const g2 = ctx.createGain(); g2.gain.value = 0.22; o2.connect(g2); g2.connect(amp); o2.start(when); o2.stop(end + 0.03); R.track(o2);
  return end;
}
function instPopKick(ctx, out, when, ev, R) {
  return membrane(ctx, out, when, ev, R, { f0: 152, f1: 46, sweep: 0.1, dur: 0.24, tone: 0.62, noise: 0.06, noiseFreq: 1300, noiseType: 'highpass', noiseDur: 0.014 });
}
function instPopClap(ctx, out, when, ev, R) {
  const v = val(ev); let end = when;
  for (const [dt, d, g] of [[0, 0.03, 0.13], [0.013, 0.03, 0.1], [0.027, 0.07, 0.13], [0.043, 0.14, 0.1]]) {
    end = Math.max(end, noiseBurst(ctx, out, R, when + dt, { dur: d, type: 'bandpass', freq: 1500, q: 0.8, gain: v * g, attack: 0.001, seed: 44 + Math.round(dt * 1000) }));
  }
  return end;
}
function instPopHat(ctx, out, when, ev, R) {
  return noiseBurst(ctx, out, R, when, { dur: ev.open ? 0.13 : 0.032, type: 'highpass', freq: 7600, q: 0.7, gain: val(ev) * 0.07, attack: 0.001, seed: 45 });
}
function instLikeChime(ctx, out, when, ev, R) {
  const v = val(ev); const notes = ev.notes ?? [88, 93]; let end = when;
  notes.forEach((m, i) => {
    const t = when + i * 0.065; const f = midiToFreq(m);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f * 0.82, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.035);
    const g = ctx.createGain(); const e = perc(g.gain, t, { a: 0.003, d: 0.13, peak: v * 0.085 });
    o.connect(g); g.connect(out); o.start(t); o.stop(e + 0.03); R.track(o); end = Math.max(end, e);
    end = Math.max(end, noiseBurst(ctx, out, R, t, { dur: 0.018, type: 'highpass', freq: 5200, q: 0.8, gain: v * 0.02, attack: 0.001, seed: 30 + i }));
  });
  return end;
}

// ───────────────────────────── 8-bit 四声道 ─────────────────────────────
function chipPulseNote(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi); const dur = Math.max(0.02, ev.dur ?? 0.12);
  const end = when + dur + 0.035;
  const o = ctx.createOscillator(); o.setPeriodicWave(getPulseWave(ctx, ev.duty ?? 0.25));
  if (ev.slideTo != null) { o.frequency.setValueAtTime(f, when); o.frequency.exponentialRampToValueAtTime(midiToFreq(ev.slideTo), when + dur * 0.92); }
  else o.frequency.value = f;
  const g = ctx.createGain(); adsr(g.gain, when, dur, { a: 0.001, d: 0.012, s: 0.7, r: 0.012, peak: v * (ev.peak ?? 0.075) });
  o.connect(g); g.connect(out); o.start(when); o.stop(end + 0.02); R.track(o);
  return end;
}
function instChipPulse(ctx, out, when, ev, R) { return chipPulseNote(ctx, out, when, ev, R); }
function instChipTriangle(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi); const dur = Math.max(0.02, ev.dur ?? 0.15); const end = when + dur + 0.04;
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
  const g = ctx.createGain(); adsr(g.gain, when, dur, { a: 0.001, d: 0.01, s: 0.9, r: 0.008, peak: v * 0.16 });
  o.connect(g); g.connect(out); o.start(when); o.stop(end + 0.02); R.track(o);
  return end;
}
function instChipNoise(ctx, out, when, ev, R) {
  const v = val(ev); const kind = ev.kind ?? 'hat';
  const dur = kind === 'snare' ? 0.09 : kind === 'openhat' ? 0.11 : 0.028;
  const src = ctx.createBufferSource(); src.buffer = getLofiNoiseBuffer(ctx, 2, 7, 6); src.loop = true;
  const flt = ctx.createBiquadFilter();
  if (kind === 'snare') { flt.type = 'bandpass'; flt.frequency.value = 2100; flt.Q.value = 0.6; }
  else if (kind === 'kick') { flt.type = 'lowpass'; flt.frequency.value = 380; flt.Q.value = 0.7; }
  else { flt.type = 'highpass'; flt.frequency.value = 5200; flt.Q.value = 0.7; }
  const g = ctx.createGain(); const end = perc(g.gain, when, { a: 0.001, d: dur, peak: v * (kind === 'snare' ? 0.11 : kind === 'kick' ? 0.16 : 0.06) });
  src.connect(flt); flt.connect(g); g.connect(out);
  src.start(when, hash01(Math.round(when * 100) + 3, 6, 2) * 1.5); src.stop(end + 0.02); R.track(src);
  return end;
}
function instChipKick(ctx, out, when, ev, R) {
  const v = val(ev);
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(195, when); o.frequency.exponentialRampToValueAtTime(44, when + 0.085);
  const g = ctx.createGain(); const end = perc(g.gain, when, { a: 0.001, d: 0.13, peak: v * 0.3 });
  o.connect(g); g.connect(out); o.start(when); o.stop(end + 0.02); R.track(o);
  return end;
}
function instChipJump(ctx, out, when, ev, R) {
  const v = val(ev); const dur = ev.dur ?? 0.18;
  return chipPulseNote(ctx, out, when, { midi: 62, slideTo: 86, dur, duty: 0.25, vel: v, peak: 0.065 }, R);
}
function instChipCoin(ctx, out, when, ev, R) {
  const v = val(ev); let end = when;
  // 原创三连上行“bling”：E6 → G#6 → B6（大三和弦分解，非任何现成作品提示音）
  for (const [m, dt, d, duty] of [[88, 0, 0.05, 0.25], [92, 0.048, 0.05, 0.25], [95, 0.096, 0.22, 0.5]]) {
    end = Math.max(end, chipPulseNote(ctx, out, when + dt, { midi: m, dur: d, duty, vel: v, peak: 0.085 }, R));
  }
  end = Math.max(end, noiseBurst(ctx, out, R, when, { dur: 0.035, type: 'highpass', freq: 6000, q: 0.8, gain: v * 0.035, attack: 0.001, seed: 84 }));
  return end;
}
function instChipOneUp(ctx, out, when, ev, R) {
  const v = val(ev); let end = when;
  const seq = [72, 76, 79, 84, 88, 91, 96];
  seq.forEach((m, i) => {
    const dt = i * 0.056;
    const d = i === seq.length - 1 ? 0.3 : 0.05;
    end = Math.max(end, chipPulseNote(ctx, out, when + dt, { midi: m, dur: d, duty: i % 2 ? 0.5 : 0.25, vel: v, peak: i === seq.length - 1 ? 0.08 : 0.068 }, R));
    if (i === seq.length - 1) end = Math.max(end, chipPulseNote(ctx, out, when + dt, { midi: m - 12, dur: d, duty: 0.5, vel: v * 0.7, peak: 0.04 }, R));
  });
  return end;
}

// ───────────────────────────── 2000s MIDI 铃声 / 聊天窗口 ─────────────────────────────
function instMidiLead(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi); const dur = Math.max(0.05, ev.dur ?? 0.22); const end = when + dur + 0.12;
  const amp = ctx.createGain(); adsr(amp.gain, when, dur, { a: 0.003, d: 0.06, s: 0.5, r: 0.055, peak: v * 0.105 }); amp.connect(out);
  const car = ctx.createOscillator(); car.type = 'sine'; car.frequency.value = f;
  const mod = ctx.createOscillator(); mod.type = 'sine'; mod.frequency.value = f * (ev.ratio ?? 2);
  const mg = ctx.createGain(); mg.gain.setValueAtTime(f * (ev.index ?? 1.2), when); mg.gain.exponentialRampToValueAtTime(Math.max(0.5, f * 0.12), when + 0.16);
  mod.connect(mg); mg.connect(car.frequency);
  const g2 = ctx.createGain(); g2.gain.value = 0.22; const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2;
  car.connect(amp); o2.connect(g2); g2.connect(amp);
  for (const o of [car, mod, o2]) { o.start(when); o.stop(end); R.track(o); }
  return end;
}
function instMidiBass(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi); const dur = Math.max(0.05, ev.dur ?? 0.18); const end = when + dur + 0.07;
  const amp = ctx.createGain(); adsr(amp.gain, when, dur, { a: 0.004, d: 0.07, s: 0.55, r: 0.04, peak: v * 0.13 }); amp.connect(out);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 560; lp.Q.value = 0.8; lp.connect(amp);
  const sq = ctx.createOscillator(); sq.type = 'square'; sq.frequency.value = f; const tri = ctx.createOscillator(); tri.type = 'triangle'; tri.frequency.value = f;
  const tg = ctx.createGain(); tg.gain.value = 0.4; sq.connect(lp); tri.connect(lp); tri.connect(tg); tg.connect(amp);
  for (const o of [sq, tri]) { o.start(when); o.stop(end); R.track(o); }
  return end;
}
function instMidiKick(ctx, out, when, ev, R) {
  return membrane(ctx, out, when, ev, R, { f0: 140, f1: 50, sweep: 0.09, dur: 0.19, tone: 0.5, noise: 0.04, noiseFreq: 1400, noiseType: 'highpass', noiseDur: 0.012 });
}
function instMidiSnare(ctx, out, when, ev, R) {
  const v = val(ev);
  let end = noiseBurst(ctx, out, R, when, { dur: 0.125, type: 'bandpass', freq: 1750, q: 0.7, gain: v * 0.16, attack: 0.002, seed: 65 });
  end = Math.max(end, membrane(ctx, out, when, ev, R, { type: 'triangle', f0: 210, f1: 170, sweep: 0.05, dur: 0.06, tone: 0.17, noise: 0 }));
  return end;
}
function instMidiHat(ctx, out, when, ev, R) {
  return noiseBurst(ctx, out, R, when, { dur: 0.028, type: 'highpass', freq: 6800, q: 0.7, gain: val(ev) * 0.05, attack: 0.001, seed: 66 });
}
/** 原创独创消息提示音：两段上滑正弦“啵嘀”，当作打击乐点缀，不模仿任何真实 IM 提示音。 */
function instMsgPop(ctx, out, when, ev, R) {
  const v = val(ev); let end = when;
  for (const [dt, f0, f1, d, g, typ] of [[0, 690, 930, 0.065, 0.1, 'sine'], [0.062, 930, 1390, 0.09, 0.075, 'sine']]) {
    const t = when + dt; const o = ctx.createOscillator(); o.type = typ;
    o.frequency.setValueAtTime(f0 * (ev.transpose ?? 1), t); o.frequency.exponentialRampToValueAtTime(f1 * (ev.transpose ?? 1), t + 0.035);
    const gg = ctx.createGain(); const e = perc(gg.gain, t, { a: 0.003, d: d, peak: v * g });
    o.connect(gg); gg.connect(out); o.start(t); o.stop(e + 0.03); R.track(o); end = Math.max(end, e);
  }
  end = Math.max(end, noiseBurst(ctx, out, R, when, { dur: 0.02, type: 'highpass', freq: 2500, q: 0.8, gain: v * 0.03, attack: 0.001, seed: 67 }));
  return end;
}
/** 窗口抖动：0.42 秒内 14 次左右交替的低频撞击 + 金属抖动噪声。 */
function instChatShake(ctx, out, when, ev, R) {
  const v = val(ev); let end = when;
  for (let i = 0; i < 14; i++) {
    const t = when + i * 0.031; const fade = 1 - i / 18;
    const p = ctx.createStereoPanner(); p.pan.value = i % 2 ? 0.62 : -0.62; p.connect(out);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(128, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.04);
    const g = ctx.createGain(); const e = perc(g.gain, t, { a: 0.002, d: 0.075, peak: v * 0.17 * fade });
    o.connect(g); g.connect(p); o.start(t); o.stop(e + 0.02); R.track(o);
    end = Math.max(end, e);
    const src = ctx.createBufferSource(); src.buffer = getWhiteBuffer(ctx, 4, 1); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900 + (i % 3) * 400; bp.Q.value = 0.9;
    const ng = ctx.createGain(); const ne = perc(ng.gain, t, { a: 0.001, d: 0.035, peak: v * 0.04 * fade });
    src.connect(bp); bp.connect(ng); ng.connect(p); src.start(t, hash01(i, 9, 1) * 2.5); src.stop(ne + 0.02); R.track(src);
  }
  return end;
}

// ───────────────────────────── 现代极简 SVG 合成器脉冲 ─────────────────────────────
function instSvgPulse(ctx, out, when, ev, R) {
  const v = val(ev); const f = midiToFreq(ev.midi); const dur = Math.max(0.04, ev.dur ?? 0.11); const end = when + dur + 0.12;
  const amp = ctx.createGain(); adsr(amp.gain, when, dur, { a: 0.005, d: 0.09, s: 0.28, r: 0.07, peak: v * 0.06 }); amp.connect(out);
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2.0;
  lp.frequency.setValueAtTime(ev.cut0 ?? 650, when); lp.frequency.exponentialRampToValueAtTime(ev.cut1 ?? 2600, when + Math.min(0.13, dur + 0.02)); lp.connect(amp);
  const saw = ctx.createOscillator(); saw.type = 'sawtooth'; saw.frequency.value = f;
  const pulse = ctx.createOscillator(); pulse.setPeriodicWave(getPulseWave(ctx, 0.32)); pulse.frequency.value = f; pulse.detune.value = 7;
  const pg = ctx.createGain(); pg.gain.value = 0.45; saw.connect(lp); pulse.connect(pg); pg.connect(lp);
  for (const o of [saw, pulse]) { o.start(when); o.stop(end); R.track(o); }
  return end;
}

// ───────────────────────────── 自行车铃 / 链条 / 纸张环境 ─────────────────────────────
const _bellCache = new WeakMap();
/** 清脆自行车车铃：JS 加法合成（非谐金属分音 + 拍频 + 双敲 + 敲击噪声），每个上下文缓存两版。 */
function getBikeBellBuffer(ctx, variant) {
  let c = _bellCache.get(ctx);
  if (!c) { c = {}; _bellCache.set(ctx, c); }
  if (c[variant]) return c[variant];
  const sr = ctx.sampleRate;
  const final = variant === 'final';
  const seconds = final ? 0.48 : 1.35;
  const len = Math.ceil(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  const L = buf.getChannelData(0), Rr = buf.getChannelData(1);
  const base = final ? 2075 : 1920;
  const strikes = final ? [{ t: 0, v: 1 }] : [{ t: 0, v: 1 }, { t: 0.158, v: 0.82 }];
  // ratio, amp, tau, pan, beatHz, phase
  const parts = [
    [1.0, 1.0, 0.3, -0.1, 1.2, 0.3], [1.0, 0.6, 0.26, 0.25, 2.0, 1.1],
    [1.51, 0.55, 0.22, 0.12, 3.7, 2.0], [2.02, 0.46, 0.18, -0.3, 2.4, 0.8],
    [2.49, 0.3, 0.145, 0.3, 5.1, 2.6], [3.04, 0.23, 0.12, -0.12, 4.4, 0.2],
    [3.76, 0.11, 0.09, 0.4, 0.0, 1.7], [4.55, 0.05, 0.07, -0.35, 0.0, 2.4],
  ];
  for (const st of strikes) {
    const start = Math.round(st.t * sr);
    for (const [ratio, amp, tau, pan, beat, phase] of parts) {
      const f = base * ratio + beat;
      const gl = Math.sqrt((1 - pan) / 2), gr = Math.sqrt((1 + pan) / 2);
      for (let i = start; i < len; i++) {
        const dt = (i - start) / sr;
        const env = Math.exp(-dt / tau) * (1 - Math.exp(-dt / 0.0007));
        const val = amp * st.v * env * Math.sin(2 * Math.PI * f * dt + phase);
        L[i] += val * gl; Rr[i] += val * gr;
      }
    }
    // 铃锤敲击的短噪声（4ms）
    const rnd = mulberry32(777 + Math.round(st.t * 10000));
    for (let i = start; i < Math.min(len, start + Math.round(sr * 0.012)); i++) {
      const dt = (i - start) / sr; const n = (rnd() * 2 - 1) * 0.22 * Math.exp(-dt / 0.0025) * st.v;
      L[i] += n; Rr[i] += n;
    }
  }
  let max = 0;
  for (let i = 0; i < len; i++) { const a = Math.abs(L[i]), b = Math.abs(Rr[i]); if (a > max) max = a; if (b > max) max = b; }
  const g = 0.9 / (max || 1);
  const fadeN = Math.round(sr * 0.08);
  for (let i = 0; i < len; i++) {
    let e = g;
    if (i > len - fadeN) e *= (len - i) / fadeN;
    L[i] *= e; Rr[i] *= e;
  }
  c[variant] = buf;
  return buf;
}
function instBikeBell(ctx, out, when, ev, R) {
  const buffer = getBikeBellBuffer(ctx, ev.variant ?? 'frame');
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const g = ctx.createGain(); g.gain.value = ev.vel ?? 0.9;
  src.connect(g); g.connect(out); src.start(when); src.stop(when + buffer.duration + 0.03); R.track(src);
  return when + buffer.duration;
}

/** 链条/齿轮轻声律动：高通噪声细碎金属声 + 极短三角波共振。 */
function instChainTick(ctx, out, when, ev, R) {
  const v = val(ev, 0.5); const f = ev.tone ?? 5200;
  let end = noiseBurst(ctx, out, R, when, { dur: 0.022, type: 'bandpass', freq: f, q: 2.4, gain: v * 0.045, attack: 0.001, seed: Math.round(f) });
  const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = ev.ring ?? 920;
  const g = ctx.createGain(); end = Math.max(end, perc(g.gain, when, { a: 0.001, d: 0.02, peak: v * 0.012 }));
  o.connect(g); g.connect(out); o.start(when); o.stop(when + 0.05); R.track(o);
  return end;
}

/** Intro 纪录片氛围：放映机低鸣、纸页翻动与轻微机械走片声。 */
function instIntroAmbience(ctx, out, when, ev, R) {
  const v = val(ev, 0.7); const dur = ev.dur ?? 5.0; const end = when + dur + 0.4;
  const amp = ctx.createGain(); adsr(amp.gain, when, dur, { a: 0.5, d: 0.2, s: 0.95, r: 0.35, peak: v });
  amp.connect(out);
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.7; const lg = ctx.createGain(); lg.gain.value = 1.8;
  lfo.connect(lg); lfo.start(when); lfo.stop(end); R.track(lfo);
  for (const [fr, a] of [[48, 0.035], [96, 0.016], [144, 0.007]]) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = fr; lg.connect(o.detune);
    const g = ctx.createGain(); g.gain.value = a; o.connect(g); g.connect(amp); o.start(when); o.stop(end); R.track(o);
  }
  // 走片电机气声
  const src = ctx.createBufferSource(); src.buffer = getWhiteBuffer(ctx, 4, 3); src.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 950; bp.Q.value = 0.5;
  const ng = ctx.createGain(); ng.gain.value = 0.009; src.connect(bp); bp.connect(ng); ng.connect(amp); src.start(when, 0.3); src.stop(end); R.track(src);
  // 很轻的走片齿声（每 1/8 秒一记，持续被环境声淹没）
  for (let t = 0.125; t < Math.min(dur - 0.1, 4.8); t += 0.125) {
    noiseBurst(ctx, out, R, when + t, { dur: 0.016, type: 'highpass', freq: 3600, q: 0.7, gain: v * 0.012, attack: 0.001, seed: 100 + Math.round(t * 1000) });
  }
  // 纸页翻动（确定性时刻）
  for (const [dt, d, g] of [[0.16, 0.22, 0.022], [1.18, 0.28, 0.016], [2.85, 0.2, 0.02], [3.86, 0.25, 0.015], [4.55, 0.18, 0.018]]) {
    noiseBurst(ctx, out, R, when + dt, { dur: d, type: 'bandpass', freq: 2600, q: 0.55, gain: v * g, attack: 0.045, seed: 110 + Math.round(dt * 100) });
  }
  return end;
}

// ───────────────────────────── 乐器注册表 ─────────────────────────────
Object.assign(INSTRUMENTS, {
  lowStrings: instLowStrings, cello: instCello, violinLead: instViolinLead, stringArp: instStringArp,
  tremoloStrings: instTremoloStrings, tremoloLow: instTremoloLow, warmPad: instWarmPad,
  boneFlute: instBoneFlute, dizi: instDizi, xiao: instXiao, mayaOcarina: instMayaOcarina,
  sineBeep: instSineBeep, scopeWarp: instScopeWarp, tubeHum: instTubeHum,
  fmEPiano: instFmEPiano, fmSax: instFmSax, fretlessBass: instFretlessBass, fmBell: instFmBell,
  chant: instChant, vaporKick: instVaporKick, vaporSnare: instVaporSnare, vaporHat: instVaporHat, vaporShaker: instVaporShaker,
  bianzhong: instBianzhong, smallGong: instSmallGong, chineseCymbal: instChineseCymbal, sistrum: instSistrum,
  handDrum: instHandDrum, logDrum: instLogDrum, templeDrum: instTempleDrum, timpani: instTimpani,
  chineseDrum: instChineseDrum, frameDrum: instFrameDrum, hyoshigi: instHyoshigi, rideCymbal: instRideCymbal,
  xylophone: instXylophone, gamelanBar: instGamelanBar, gamelanGong: instGamelanGong, tabla: instTabla,
  pipa: instPipa, egyptHarp: instEgyptHarp, guqin: instGuqin, guqinHarm: instGuqinHarm, sitar: instSitar, tanpura: instTanpura,
  shamisen: instShamisen, jazzBass: instJazzBass, tackPiano: instTackPiano, modernPiano: instModernPiano,
  churchOrgan: instChurchOrgan, electrify: instElectrify, screamCluster: instScreamCluster,
  popLead: instPopLead, popBass: instPopBass, popChord: instPopChord, popPluck: instPopPluck,
  popKick: instPopKick, popClap: instPopClap, popHat: instPopHat, likeChime: instLikeChime,
  chipPulse: instChipPulse, chipTriangle: instChipTriangle, chipNoise: instChipNoise, chipKick: instChipKick,
  chipJump: instChipJump, chipCoin: instChipCoin, chipOneUp: instChipOneUp,
  midiLead: instMidiLead, midiBass: instMidiBass, midiKick: instMidiKick, midiSnare: instMidiSnare, midiHat: instMidiHat,
  midiArp: instFmBell, msgPop: instMsgPop, chatShake: instChatShake, svgPulse: instSvgPulse,
  bikeBell: instBikeBell, chainTick: instChainTick, introAmbience: instIntroAmbience,
});

/**
 * 调度单个乐器事件。out 已由路由层接好干声/混响/声像。
 * 返回 source 的最晚结束时间（用于 realtime 清理）；未知乐器会抛错，避免静默丢音。
 */
export function scheduleInstrument(ctx, out, when, ev, R) {
  const fn = INSTRUMENTS[ev.inst];
  if (!fn) throw new Error('未知乐器: ' + ev.inst);
  return fn(ctx, out, when, ev, R);
}


