/**
 * 《鹈鹕测试》程序配乐 · 电子合成声部（芯片音乐 / 示波器 / 流行 / 复古 MIDI 铃声 / 极简脉冲）。
 */

import { mtof, connectOut, noiseBuffer, TAU, voiceBlocked } from './dsp.js';
import { noiseHit } from './voices.js';

const limitHz = (ctx, freq) => Math.min(freq, ctx.sampleRate * 0.42);
const waveCache = new WeakMap();

/** 占空比可调的脉冲波（用于 NES 风格方波通道）。 */
export function pulseWave(ctx, duty = 0.5) {
  let cache = waveCache.get(ctx);
  if (!cache) {
    cache = new Map();
    waveCache.set(ctx, cache);
  }
  const key = duty.toFixed(3);
  if (cache.has(key)) return cache.get(key);
  const harmonics = 48;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n += 1) {
    real[n] = (4 / (n * Math.PI)) * Math.sin(Math.PI * n * duty);
  }
  const wave = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  cache.set(key, wave);
  return wave;
}

/** 芯片音乐脉冲通道音符。duty=0.5 为方波，0.25 / 0.125 为更细的脉冲音色。 */
export function chipNote(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.06, duty: 0.25, pan: 0, wet: 0.05, bus: 'music', gate: 0.9, detune: 0, ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + dur + 0.09 });
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 70;
  hp.connect(out);
  const osc = ctx.createOscillator();
  osc.setPeriodicWave(pulseWave(ctx, o.duty));
  osc.frequency.value = f;
  osc.detune.value = o.detune;
  const g = ctx.createGain();
  const gateEnd = t + Math.max(0.03, dur * o.gate);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(1, t + 0.003);
  g.gain.setValueAtTime(1, gateEnd);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(hp);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

/** 芯片音乐三角波通道：低音。 */
export function chipBass(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.1, pan: 0, wet: 0.03, bus: 'music', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + dur + 0.09 });
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.value = mtof(midi);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(1, t + 0.005);
  g.gain.setValueAtTime(1, t + Math.max(0.03, dur * 0.82));
  g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.015);
  osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.04);
}

/** 芯片音乐噪声通道击打（鼓 / 镲 / 落地尘土）。 */
export function chipNoise(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = {
    gain: 0.07, dur: 0.05, type: 'highpass', freq: 3200, q: 0.7, attack: 0.001,
    seed: 301, pan: 0, wet: 0.03, bus: 'perc', ...options,
  };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.attack + o.dur + 0.08 });
  noiseHit(ctx, out, t, { gain: 1, type: o.type, freq: o.freq, q: o.q, dur: o.dur, attack: o.attack, seed: o.seed });
}

/** 芯片扫频（跳跃 / 吃金币 / 落地等原创音效）。 */
export function chipSweep(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.07, duty: 0.25, f0: 330, f1: 880, dur: 0.12, pan: 0, wet: 0.04, bus: 'fx', shape: 'exp', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.dur + 0.08 });
  const osc = ctx.createOscillator();
  osc.setPeriodicWave(pulseWave(ctx, o.duty));
  osc.frequency.setValueAtTime(o.f0, t);
  if (o.shape === 'exp') osc.frequency.exponentialRampToValueAtTime(o.f1, t + o.dur);
  else osc.frequency.linearRampToValueAtTime(o.f1, t + o.dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(1, t + 0.004);
  g.gain.setValueAtTime(1, t + o.dur * 0.72);
  g.gain.linearRampToValueAtTime(0.0001, t + o.dur + 0.015);
  osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + o.dur + 0.04);
}

/** 示波器纯正弦蜂鸣：干净、带轻微延迟回声。 */
export function sineBeep(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.1, attack: 0.006, release: 0.035, pan: 0, wet: 0.2, bus: 'music', echo: 0, vibHz: 5, vibCents: 0, ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + dur + o.release + 0.14 });
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = f;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(1, t + o.attack);
  g.gain.setValueAtTime(1, t + Math.max(o.attack, dur * 0.86));
  g.gain.linearRampToValueAtTime(0.0001, t + Math.max(o.attack, dur) + o.release);
  osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + dur + o.release + 0.05);
  if (o.vibCents > 0) {
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = o.vibHz;
    const lg = ctx.createGain();
    lg.gain.value = o.vibCents;
    lfo.connect(lg);
    lg.connect(osc.detune);
    lfo.start(t);
    lfo.stop(t + dur + o.release + 0.05);
  }
  if (o.echo > 0) {
    sineBeep(ctx, buses, t + 0.25, midi, dur, { ...o, gain: o.gain * o.echo, echo: 0, pan: -o.pan || 0.3 });
  }
}

/**
 * 李萨如扭曲音：频率与振幅都用 setValueCurveAtTime 绘制成剧烈扭动的曲线，
 * 两层正弦以不同比例翻滚，模拟「旋钮拧错」的示波器啸叫。
 */
export function warpedBeep(ctx, buses, t, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.1, baseMidi: 74, pan: 0, wet: 0.22, bus: 'fx', ...options };
  const base = mtof(o.baseMidi);
  const N = 96;
  const curveA = new Float32Array(N);
  const curveB = new Float32Array(N);
  const ampCurve = new Float32Array(N);
  for (let i = 0; i < N; i += 1) {
    const u = i / (N - 1);
    const grow = 0.3 + 0.7 * u;
    const st = (Math.sin(TAU * 2.6 * u) * 7 + Math.sin(TAU * 5.1 * u + 1.1) * 4.5 + Math.sin(TAU * 9.7 * u + 2.2) * 2.5) * grow;
    curveA[i] = base * Math.pow(2, st / 12);
    curveB[i] = base * 0.5 * Math.pow(2, (st * 1.37 + 2.5 * Math.sin(TAU * 11.3 * u)) / 12);
    ampCurve[i] = 0.25 + 0.75 * Math.abs(Math.sin(TAU * 3.4 * u + 0.4)) * (0.55 + 0.45 * u);
  }
  for (const [curve, level, pan] of [[curveA, 1, o.pan], [curveB, 0.55, -0.4]]) {
    const out = ctx.createGain();
    out.gain.value = o.gain * level;
    connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan , end: t + dur + 0.09 });
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueCurveAtTime(curve, t, dur);
    const g = ctx.createGain();
    g.gain.setValueCurveAtTime(ampCurve, t, dur);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }
}

/** 现代极简合成器脉冲：锯齿波经包络低通，适合 16 分琶音。 */
export function synthPulse(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.045, cutoffStart: 2600, cutoffEnd: 520, q: 2, pan: 0, wet: 0.22, bus: 'music', wave: 'sawtooth', release: 0.06, ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + dur + o.release + 0.09 });
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = o.q;
  lp.frequency.setValueAtTime(limitHz(ctx, o.cutoffStart), t);
  lp.frequency.exponentialRampToValueAtTime(Math.max(80, limitHz(ctx, o.cutoffEnd)), t + Math.max(0.03, dur));
  lp.connect(out);
  const osc = ctx.createOscillator();
  osc.type = o.wave;
  osc.frequency.value = f;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(1, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.28, t + Math.max(0.05, dur * 0.7));
  g.gain.linearRampToValueAtTime(0.0001, t + Math.max(0.05, dur) + o.release);
  osc.connect(g);
  g.connect(lp);
  osc.start(t);
  osc.stop(t + dur + o.release + 0.04);
}

/** 现代流行合成器主音：锯齿 + 三角 + 八度正弦，明亮而有弹性。 */
export function popLead(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.06, cutoff: 3400, pan: 0, wet: 0.22, bus: 'music', ...options };
  const f = mtof(midi);
  const sounding = Math.max(0.05, dur);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + sounding + 0.22 });
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = limitHz(ctx, o.cutoff);
  lp.Q.value = 0.9;
  lp.connect(out);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(1, t + 0.012);
  amp.gain.linearRampToValueAtTime(0.8, t + sounding * 0.7);
  amp.gain.setValueAtTime(0.8, t + sounding);
  amp.gain.linearRampToValueAtTime(0.0001, t + sounding + 0.09);
  amp.connect(lp);
  const detunes = [];
  for (const [type, mult, level, detune] of [['sawtooth', 1, 0.46, -5], ['sawtooth', 1, 0.46, 5], ['triangle', 1, 0.36, 0], ['sine', 2, 0.12, 0]]) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f * mult;
    osc.detune.value = detune;
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g);
    g.connect(amp);
    osc.start(t);
    osc.stop(t + sounding + 0.16);
    detunes.push(osc.detune);
  }
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 5.6;
  const lg = ctx.createGain();
  lg.gain.setValueAtTime(0, t);
  lg.gain.linearRampToValueAtTime(6, t + 0.3);
  lfo.connect(lg);
  for (const d of detunes) lg.connect(d);
  lfo.start(t);
  lfo.stop(t + sounding + 0.16);
}

/** 流行低音：锯齿 + 正弦，经低通，短促有力。 */
export function bassSynth(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.12, cutoff: 520, pan: 0, wet: 0.06, bus: 'music', ...options };
  const f = mtof(midi);
  const end = t + Math.max(0.05, dur);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: end + 0.14 });
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = limitHz(ctx, o.cutoff);
  lp.Q.value = 2;
  lp.connect(out);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(1, t + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.68, t + 0.14);
  amp.gain.setValueAtTime(0.66, end);
  amp.gain.linearRampToValueAtTime(0.0001, end + 0.055);
  amp.connect(lp);
  for (const [type, mult, level] of [['sawtooth', 1, 0.5], ['sine', 1, 0.72], ['sine', 2, 0.14]]) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f * mult;
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g);
    g.connect(amp);
    osc.start(t);
    osc.stop(end + 0.1);
  }
}

/** 早期 MIDI 铃声：FM 钟琴音色（用于聊天窗口时代）。 */
export function midiBell(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.075, ratio: 3.01, index: 2.2, decay: 0.5, pan: 0, wet: 0.26, bus: 'music', ...options };
  const f = mtof(midi);
  const decay = Math.max(0.24, o.decay);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + decay + 0.12 });
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = limitHz(ctx, 6500);
  lp.Q.value = 0.5;
  lp.connect(out);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(1, t + 0.003);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.003 + decay);
  amp.connect(lp);
  const carrier = ctx.createOscillator();
  carrier.type = 'sine';
  carrier.frequency.value = f;
  const mod = ctx.createOscillator();
  mod.type = 'sine';
  mod.frequency.value = f * o.ratio;
  const mg = ctx.createGain();
  mg.gain.setValueAtTime(f * o.index, t);
  mg.gain.exponentialRampToValueAtTime(f * 0.05, t + decay * 0.55);
  mod.connect(mg);
  mg.connect(carrier.frequency);
  carrier.connect(amp);
  carrier.start(t);
  carrier.stop(t + decay + 0.05);
  mod.start(t);
  mod.stop(t + decay * 0.65 + 0.05);
  const octave = ctx.createOscillator();
  octave.type = 'sine';
  octave.frequency.value = f * 2;
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.0001, t);
  og.gain.linearRampToValueAtTime(0.22, t + 0.003);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.003 + decay * 0.5);
  octave.connect(og);
  og.connect(amp);
  octave.start(t);
  octave.stop(t + decay * 0.6 + 0.05);
  void dur;
}

/** 短视频「点赞」交互音：原创上行小铃（大三度 + 八度泛音）。 */
export function likeDing(ctx, buses, t, midi = 86, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.055, pan: 0.28, wet: 0.3, bus: 'fx', ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + 0.36 });
  for (const [ratio, amp, decay, bend] of [[1, 1, 0.26, 60], [1.5, 0.45, 0.2, 0], [2, 0.35, 0.16, 0]]) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f * ratio * Math.pow(2, -bend / 1200), t);
    osc.frequency.exponentialRampToValueAtTime(f * ratio, t + 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.003 + decay);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + decay + 0.04);
  }
}

/** 原创虚构消息提示音（聊天的打击乐）：in 上行 / out 下行 / tick 轻点 / pop 气泡。 */
export function messagePip(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { type: 'in', gain: 0.05, pan: 0, wet: 0.2, bus: 'fx', ...options };
  const shapes = {
    in: [[86, 0, 0.075], [93, 0.065, 0.14]],
    out: [[93, 0, 0.07], [86, 0.06, 0.13]],
    tick: [[98, 0, 0.028]],
    pop: [[81, 0, 0.06]],
    alert: [[86, 0, 0.06], [93, 0.06, 0.06], [90, 0.12, 0.14]],
  };
  const notes = shapes[o.type] || shapes.in;
  for (const [midi, offset, decay] of notes) {
    const f = mtof(midi);
    const out = ctx.createGain();
    out.gain.value = o.gain;
    connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + offset + decay + 0.1 });
    for (const [ratio, amp, dScale] of [[1, 1, 1], [2, 0.22, 0.55], [3.0, 0.08, 0.35]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * ratio * (o.type === 'pop' ? 0.86 : 1), t + offset);
      if (o.type === 'pop') osc.frequency.exponentialRampToValueAtTime(f * ratio, t + offset + 0.035);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + offset);
      g.gain.linearRampToValueAtTime(amp, t + offset + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.003 + decay * dScale);
      osc.connect(g);
      g.connect(out);
      osc.start(t + offset);
      osc.stop(t + offset + decay * dScale + 0.04);
    }
  }
}

/** 芯片落地 / 尘土用的短噪声（独立于噪声鼓）。 */
export function chipDust(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.045, pan: -0.05, wet: 0.05, bus: 'fx', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + 0.2 });
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, { color: 'white', seed: 313 });
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1400, t);
  bp.frequency.exponentialRampToValueAtTime(420, t + 0.11);
  bp.Q.value = 1.1;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(1, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
  src.connect(bp);
  bp.connect(g);
  g.connect(out);
  src.start(t, 0.27, 0.18);
}
