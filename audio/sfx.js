/**
 * 《鹈鹕测试》程序配乐 · 音效层：车铃、链条、尖叫、闪光灯、通电与噪声扫频。
 */

import { connectOut, noiseBuffer, TAU, voiceBlocked } from './dsp.js';
import { noiseHit, bowedString } from './voices.js';

/**
 * 自行车车铃：非谐金属泛音 + 轻微拍频 + 拨铃噪声。
 * 第 0 次击打在 t 精确起音；strikes=2/3 为「叮铃 / 叮铃铃」连击，strikes=1 为单声长鸣。
 */
export function bikeBell(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.3, base: 2420, strikes: 2, strikeGap: 0.092, decay: 1.05, pan: 0.12, wet: 0.26, bus: 'fx', flutter: 1, ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + (o.strikes - 1) * o.strikeGap + o.decay + 0.08 });
  const partials = [
    [1.0, 1.0, 1.0], [1.52, 0.44, 0.72], [2.01, 0.42, 0.58], [2.74, 0.28, 0.43],
    [3.46, 0.2, 0.32], [4.76, 0.12, 0.24], [6.2, 0.06, 0.16],
  ];
  for (let s = 0; s < o.strikes; s += 1) {
    const ts = t + s * o.strikeGap;
    const level = s === 0 ? 1 : s === 1 ? 0.8 : 0.62;
    const dec = o.decay * (s === 0 ? 1 : 0.8);
    for (const [ratio, amp, dScale] of partials) {
      const f = o.base * ratio;
      for (const side of [-1, 1]) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f + side * (1.8 + ratio * 0.9) * o.flutter;
        const g = ctx.createGain();
        const tail = Math.max(0.06, dec * dScale);
        g.gain.setValueAtTime(0.0001, ts);
        g.gain.linearRampToValueAtTime(amp * 0.5 * level, ts + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, ts + 0.002 + tail);
        osc.connect(g);
        g.connect(out);
        osc.start(ts);
        osc.stop(ts + tail + 0.04);
      }
    }
    noiseHit(ctx, out, ts, { gain: 0.18 * level, type: 'highpass', freq: 6500, q: 0.6, dur: 0.008, seed: 401 + s });
  }
}

/** 链条轻响：一个很轻的金属「嗒」，作为贯穿全片的律动点缀。 */
export function chainTick(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.02, pan: 0.2, wet: 0.06, bus: 'fx', seed: 411, ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + 0.06 });
  noiseHit(ctx, out, t, { gain: 1, type: 'bandpass', freq: 4600, q: 3.4, dur: 0.016, seed: o.seed });
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(3450, t);
  osc.frequency.exponentialRampToValueAtTime(3100, t + 0.016);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.3, t + 0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);
  osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + 0.03);
}

/** 走调尖叫的弦乐簇：多条微分音弦乐滑向不同方向 + 高频噪声尖啸。 */
export function screamCluster(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.135, dur: 0.82, wet: 0.36, ...options };
  const cluster = [69, 72, 74, 76, 77, 79, 81, 84, 86];
  for (let i = 0; i < cluster.length; i += 1) {
    const dir = i % 2 === 0 ? 1 : -1;
    const glide = dir * (0.35 + i * 0.26) + (i === 2 || i === 5 ? dir * 1.1 : 0);
    bowedString(ctx, buses, t, cluster[i], o.dur, {
      gain: o.gain * (0.9 - i * 0.055), attack: 0.045, release: 0.14, cutoff: 3600, q: 1.1,
      detune: 14, voices: 2, vibHz: 8.2 + (i % 3), vibCents: 24 + i * 4, vibDelay: 0.02,
      tremHz: 14 + (i % 4), tremDepth: 0.78, glide, wet: o.wet,
      pan: (i / (cluster.length - 1) - 0.5) * 0.85, bus: 'fx',
    });
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, { color: 'white', seed: 427 });
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 2.2;
  bp.frequency.setValueAtTime(1300, t);
  bp.frequency.exponentialRampToValueAtTime(3300, t + o.dur * 0.45);
  bp.frequency.exponentialRampToValueAtTime(1750, t + o.dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.055, t + 0.06);
  g.gain.setValueAtTime(0.055, t + o.dur * 0.8);
  g.gain.linearRampToValueAtTime(0.0001, t + o.dur + 0.06);
  const out = ctx.createGain();
  out.gain.value = 1;
  src.connect(bp);
  bp.connect(g);
  g.connect(out);
  connectOut(ctx, buses, out, { start: t, bus: 'fx', wet: 0.3, pan: 0.25 , end: t + o.dur + 0.12 });
  src.start(t, 0.41);
  src.stop(t + o.dur + 0.1);
}

/** 相机闪光灯：两段快门声 + 一点玻璃闪光泛音。 */
export function cameraFlash(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.1, pan: 0.1, wet: 0.18, bus: 'fx', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + 0.42 });
  noiseHit(ctx, out, t, { gain: 1, type: 'highpass', freq: 3200, q: 0.8, dur: 0.022, seed: 431 });
  noiseHit(ctx, out, t + 0.035, { gain: 0.8, type: 'bandpass', freq: 2500, q: 1.4, dur: 0.03, seed: 432 });
  noiseHit(ctx, out, t + 0.055, { gain: 0.35, type: 'highpass', freq: 5200, q: 0.7, dur: 0.06, seed: 433 });
  for (const [f, level] of [[3300, 0.12], [4950, 0.07], [6600, 0.035]]) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.34);
  }
}

/** 15→16 过框「通电」：电源升频 + 电弧噼啪 + 低频冲击。 */
export function electrifyZap(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.12, pan: 0.12, wet: 0.24, bus: 'fx', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + 0.42 });
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(90, t);
  osc.frequency.exponentialRampToValueAtTime(1650, t + 0.24);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.75, t + 0.02);
  g.gain.setValueAtTime(0.75, t + 0.2);
  g.gain.linearRampToValueAtTime(0.0001, t + 0.3);
  osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + 0.34);
  for (const [offset, level, dur, freq] of [[0, 1, 0.028, 2800], [0.034, 0.7, 0.022, 4200], [0.07, 0.9, 0.03, 2000], [0.115, 0.5, 0.05, 5200], [0.16, 0.35, 0.08, 3600]]) {
    noiseHit(ctx, out, t + offset, { gain: level, type: 'bandpass', freq, q: 0.9, dur, seed: 441 + Math.round(offset * 1000) });
  }
  const thump = ctx.createOscillator();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(150, t);
  thump.frequency.exponentialRampToValueAtTime(52, t + 0.16);
  const tg = ctx.createGain();
  tg.gain.setValueAtTime(0.0001, t);
  tg.gain.linearRampToValueAtTime(0.7, t + 0.005);
  tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
  thump.connect(tg);
  tg.connect(out);
  thump.start(t);
  thump.stop(t + 0.3);
}

/** 带通噪声扫频（上升 / 掠过 / 风）。 */
export function noiseSweep(ctx, buses, t, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = {
    gain: 0.05, f0: 400, f1: 3600, q: 1.1, pan: 0, wet: 0.24, bus: 'fx', color: 'white',
    seed: 451, attack: 0.35, release: 0.35, peakAt: 0.7, ...options,
  };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + dur + 0.09 });
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, { color: o.color, seed: o.seed });
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = o.q;
  bp.frequency.setValueAtTime(o.f0, t);
  bp.frequency.exponentialRampToValueAtTime(o.f1, t + dur * o.peakAt);
  bp.frequency.exponentialRampToValueAtTime(Math.max(80, o.f0 * 1.2), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(1, t + dur * o.attack);
  g.gain.setValueAtTime(1, t + dur * o.peakAt);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  src.connect(bp);
  bp.connect(g);
  g.connect(out);
  src.start(t, 0.23);
  src.stop(t + dur + 0.05);
}

/** 很轻的风声（留白场景的气氛底噪）。 */
export function windSwell(ctx, buses, t, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  return noiseSweep(ctx, buses, t, dur, { gain: 0.028, f0: 320, f1: 760, q: 0.7, attack: 0.4, release: 0.4, peakAt: 0.5, color: 'pink', wet: 0.3, seed: 461, ...options });
}

/** 短促气声「嗖」（皮影操纵杆 / 短视频划动 / 结尾掠过）。 */
export function whoosh(ctx, buses, t, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  return noiseSweep(ctx, buses, t, dur, { gain: 0.04, f0: 700, f1: 3600, q: 1.3, attack: 0.25, peakAt: 0.62, release: 0.3, ...options });
}

/** 一串闪烁的高音风铃（星夜 / 成稿时刻的「丝滑」点缀）。 */
export function sparkle(ctx, buses, t, notes, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.045, step: 0.055, decay: 0.6, pan: 0.25, wet: 0.42, bus: 'fx', ...options };
  for (let i = 0; i < notes.length; i += 1) {
    const f = 440 * Math.pow(2, (notes[i] - 69) / 12);
    const ts = t + i * o.step;
    const out = ctx.createGain();
    out.gain.value = o.gain;
    connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: (i % 2 === 0 ? 1 : -1) * o.pan , end: ts + o.decay + 0.06 });
    for (const [ratio, amp, ds] of [[1, 1, 1], [2.76, 0.25, 0.5], [5.4, 0.1, 0.3]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ts);
      g.gain.linearRampToValueAtTime(amp, ts + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, ts + 0.004 + o.decay * ds);
      osc.connect(g);
      g.connect(out);
      osc.start(ts);
      osc.stop(ts + 0.03 + o.decay * ds);
    }
  }
  void TAU;
}
