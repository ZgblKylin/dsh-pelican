/**
 * 《鹈鹕测试》程序配乐 · 打击乐声部。
 * 每个函数把一次击打写入 AudioContext 时间轴；噪声全部来自确定性缓冲。
 */

import { mtof, connectOut, voiceBlocked } from './dsp.js';
import { noiseHit } from './voices.js';

const limitHz = (ctx, freq) => Math.min(freq, ctx.sampleRate * 0.42);

function pitchDrop(ctx, dest, t, { type = 'sine', f0, f1, dur, gain = 1, attack = 0.003, sweep = 0.5 }) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur * sweep);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** 流行 / 视频底鼓：正弦下扫 112→46 Hz，加短促点击。 */
export function kick(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.34, f0: 112, f1: 46, dur: 0.3, pan: 0, wet: 0.05, bus: 'perc', click: 0.28, ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.dur + 0.06 });
  pitchDrop(ctx, out, t, { type: 'sine', f0: o.f0, f1: o.f1, dur: o.dur, gain: 1, sweep: 0.45 });
  if (o.click > 0) noiseHit(ctx, out, t, { gain: o.click, type: 'highpass', freq: 1500, q: 0.6, dur: 0.01, seed: 201 });
}

/** 原始手鼓（低）：低沉皮鼓带掌击噪声。 */
export function frameDrum(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.27, f0: 104, f1: 61, dur: 0.24, pan: 0, wet: 0.14, bus: 'perc', slap: 0.3, ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.dur + 0.09 });
  pitchDrop(ctx, out, t, { type: 'sine', f0: o.f0, f1: o.f1, dur: o.dur, gain: 0.95, sweep: 0.55 });
  noiseHit(ctx, out, t, { gain: o.slap, type: 'bandpass', freq: 380, q: 1.1, dur: 0.065, seed: 205 });
  noiseHit(ctx, out, t, { gain: o.slap * 0.35, type: 'lowpass', freq: 1600, q: 0.6, dur: 0.02, seed: 206 });
}

/** 通鼓：中低音，用于行进与填充。 */
export function tom(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.24, f0: 185, f1: 92, dur: 0.26, pan: 0, wet: 0.16, bus: 'perc', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.dur + 0.07 });
  pitchDrop(ctx, out, t, { type: 'sine', f0: o.f0, f1: o.f1, dur: o.dur, gain: 0.95, sweep: 0.5 });
  noiseHit(ctx, out, t, { gain: 0.2, type: 'bandpass', freq: 700, q: 0.9, dur: 0.03, seed: 207 });
}

/** 玛雅木鼓：木质的低频「咚」，带短促木腔噪声。 */
export function woodDrum(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.22, f0: 162, f1: 96, dur: 0.17, pan: 0, wet: 0.2, bus: 'perc', knock: 0.5, ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.dur + 0.08 });
  pitchDrop(ctx, out, t, { type: 'sine', f0: o.f0, f1: o.f1, dur: o.dur, gain: 0.9, sweep: 0.5 });
  pitchDrop(ctx, out, t, { type: 'triangle', f0: o.f0 * 2.02, f1: o.f1 * 1.9, dur: o.dur * 0.5, gain: 0.22, sweep: 0.6 });
  noiseHit(ctx, out, t, { gain: o.knock, type: 'bandpass', freq: 560, q: 2.2, dur: 0.045, seed: 211 });
}

/** 木鱼 / 木块：清脆的短促木质敲击。 */
export function woodblock(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.14, pitch: 1040, pan: 0, wet: 0.12, bus: 'perc', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + 0.1 });
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(o.pitch, t);
  osc.frequency.exponentialRampToValueAtTime(o.pitch * 0.93, t + 0.04);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(1, t + 0.0015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
  osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + 0.075);
  noiseHit(ctx, out, t, { gain: 0.35, type: 'bandpass', freq: 2200, q: 3, dur: 0.012, seed: 213 });
}

/** 沙锤 / 种子串。 */
export function shaker(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.045, freq: 5600, dur: 0.07, attack: 0.012, pan: 0.12, wet: 0.08, bus: 'perc', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.attack + o.dur + 0.06 });
  noiseHit(ctx, out, t, { gain: 1, type: 'highpass', freq: o.freq, q: 0.7, dur: o.dur, attack: o.attack, seed: 217 });
}

/** 踩镲：高频噪声，open=true 为开镲。 */
export function hat(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.06, open: false, pan: 0.16, wet: 0.04, bus: 'perc', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + (o.open ? 0.28 : 0.08) });
  noiseHit(ctx, out, t, { gain: 1, type: 'highpass', freq: 7600, q: 0.8, dur: o.open ? 0.22 : 0.035, seed: 221 });
}

/** 军鼓：中频噪声 + 190 Hz 鼓腔。 */
export function snare(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.16, pan: 0, wet: 0.1, bus: 'perc', tone: 0.5, decay: 0.14, ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + Math.max(o.decay, 0.1) + 0.08 });
  noiseHit(ctx, out, t, { gain: 1, type: 'bandpass', freq: 1750, q: 0.7, dur: o.decay, seed: 223 });
  noiseHit(ctx, out, t, { gain: 0.35, type: 'highpass', freq: 4500, q: 0.6, dur: o.decay * 0.6, seed: 224 });
  pitchDrop(ctx, out, t, { type: 'sine', f0: 196, f1: 166, dur: 0.085, gain: o.tone, sweep: 0.8 });
}

/** 拍手：三次错位噪声爆点 + 尾音。 */
export function clap(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.16, pan: -0.06, wet: 0.12, bus: 'perc', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + 0.24 });
  for (const [offset, g] of [[0, 0.55], [0.012, 0.75], [0.026, 0.9]]) {
    noiseHit(ctx, out, t + offset, { gain: g, type: 'bandpass', freq: 1150, q: 1.25, dur: 0.05, seed: 227 + Math.round(offset * 1000) });
  }
  noiseHit(ctx, out, t + 0.03, { gain: 0.6, type: 'bandpass', freq: 1250, q: 1.1, dur: 0.12, seed: 231 });
}

/** 边击 / 鼓棒：高而短。 */
export function rim(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.1, pan: 0.2, wet: 0.08, bus: 'perc', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + 0.08 });
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1750, t);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.9, t + 0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
  osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + 0.05);
  noiseHit(ctx, out, t, { gain: 0.5, type: 'highpass', freq: 3000, q: 0.8, dur: 0.012, seed: 233 });
}

/** 塔布拉「na」：高音鼓 dayan 的短促带音高击打。 */
export function tablaNa(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.15, pitch: 392, pan: 0.12, wet: 0.2, bus: 'perc', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + 0.22 });
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(o.pitch * 1.24, t);
  osc.frequency.exponentialRampToValueAtTime(o.pitch, t + 0.03);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.92, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + 0.18);
  const osc2 = ctx.createOscillator();
  osc2.type = 'sine';
  osc2.frequency.value = o.pitch * 2.02;
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.0001, t);
  g2.gain.linearRampToValueAtTime(0.24, t + 0.002);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  osc2.connect(g2);
  g2.connect(out);
  osc2.start(t);
  osc2.stop(t + 0.09);
  noiseHit(ctx, out, t, { gain: 0.55, type: 'bandpass', freq: 3200, q: 2, dur: 0.012, seed: 237 });
}

/** 塔布拉「tin」：有清晰音高、余音较长的击打。 */
export function tablaTin(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.13, pitch: 294, pan: 0.05, wet: 0.24, bus: 'perc', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + 0.42 });
  for (const [mult, level, decay] of [[1, 0.9, 0.34], [2.0, 0.26, 0.2], [3.01, 0.1, 0.1]]) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = o.pitch * mult;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.002 + decay);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.03 + decay);
  }
  noiseHit(ctx, out, t, { gain: 0.4, type: 'bandpass', freq: 2600, q: 1.6, dur: 0.012, seed: 239 });
}

/** 塔布拉「ge」：低音鼓 bayan 的开口低音，音高上扬。 */
export function tablaGe(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.18, pan: -0.14, wet: 0.16, bus: 'perc', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + 0.36 });
  pitchDrop(ctx, out, t, { type: 'sine', f0: 82, f1: 126, dur: 0.3, gain: 0.95, sweep: 0.8, attack: 0.004 });
  noiseHit(ctx, out, t, { gain: 0.22, type: 'lowpass', freq: 380, q: 0.7, dur: 0.04, seed: 241 });
}

/** 塔布拉「dha」：低音 bayan 与高音 dayan 同时击打。 */
export function tablaDha(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.16, pitch: 392, pan: 0, wet: 0.2, bus: 'perc', ...options };
  tablaGe(ctx, buses, t, { ...o, gain: o.gain * 0.85, pan: (o.pan || 0) - 0.12 });
  tablaNa(ctx, buses, t, { ...o, gain: o.gain * 0.68, pan: (o.pan || 0) + 0.12 });
}

/** 大锣 / 甘美兰大锣：低频非谐泛音群，缓慢绽放的长鸣。 */
export function gong(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.2, base: 62, decay: 4.5, pan: 0, wet: 0.42, bus: 'music', shimmer: 1.4, splash: 0.45, ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.decay + 0.24 });
  const partials = [
    [1, 1, 1], [1.34, 0.62, 0.86], [1.76, 0.5, 0.72], [2.17, 0.34, 0.62],
    [2.59, 0.28, 0.55], [3.18, 0.2, 0.46], [4.25, 0.13, 0.36], [5.43, 0.08, 0.28],
  ];
  for (const [ratio, amp, dScale] of partials) {
    const f = o.base * ratio;
    for (const side of [-1, 1]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.972, t);
      osc.frequency.exponentialRampToValueAtTime(f, t + 0.28);
      osc.detune.value = side * o.shimmer * Math.min(8, ratio * 2.4);
      const g = ctx.createGain();
      const tail = o.decay * dScale;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp * 0.5, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03 + tail);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.06 + tail);
    }
  }
  noiseHit(ctx, out, t, { gain: o.splash, type: 'lowpass', freq: 650, q: 0.5, dur: 0.14, attack: 0.01, seed: 251 });
}

/** 小锣 / kempul：中高音短鸣。 */
export function kempul(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  return gong(ctx, buses, t, { gain: 0.11, base: 294, decay: 1.5, shimmer: 2.1, splash: 0.18, ...options });
}

/** 定音鼓：低沉鼓皮 + 少量泛音，用于纪录片式重音与滚奏。 */
export function timpani(ctx, buses, t, midi = 38, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.26, decay: 1.3, pan: 0, wet: 0.34, bus: 'music', ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.decay + 0.14 });
  const partials = [[1, 1, 1], [1.5, 0.46, 0.72], [1.99, 0.26, 0.5], [2.52, 0.14, 0.36]];
  for (const [ratio, amp, dScale] of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f * ratio * 1.035, t);
    osc.frequency.exponentialRampToValueAtTime(f * ratio, t + 0.09);
    const g = ctx.createGain();
    const tail = o.decay * dScale;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp * 0.75, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.004 + tail);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.03 + tail);
  }
  noiseHit(ctx, out, t, { gain: 0.5, type: 'lowpass', freq: 320, q: 0.6, dur: 0.05, seed: 257 });
}
