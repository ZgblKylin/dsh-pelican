/**
 * 《鹈鹕测试》程序配乐 · 拉弦 / 键盘 / 木琴 / 钟 / 吹管声部。
 * 每个函数都是纯调度：把一段音符写入给定的 AudioContext 时间轴，不持有状态。
 */

import { mtof, connectOut, noiseBuffer, clamp, voiceBlocked } from './dsp.js';

const limitHz = (ctx, freq) => Math.min(freq, ctx.sampleRate * 0.42);

/** 极短的确定性噪声点击（槌击 / 拨片 / 气声）。 */
export function noiseHit(ctx, dest, t, { color = 'white', seed = 5, dur = 0.04, gain = 0.05, type = 'bandpass', freq = 2000, q = 1, attack = 0.002, offset = 0.11 } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, { color, seed });
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = limitHz(ctx, freq);
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  src.start(t, offset, dur + attack + 0.08);
}

/**
 * 弓弦音色：多路微失谐锯齿波 + 低通 + 颤音 / 震音。
 * 可作弦乐组、独奏小提琴、大提琴、震音弦乐；glide 以半音为单位。
 */
export function bowedString(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = {
    gain: 0.07, attack: 0.06, release: 0.22, cutoff: 1800, q: 0.7, detune: 7, voices: 2,
    wave: 'sawtooth', vibHz: 5.2, vibCents: 7, vibDelay: 0.16, pan: 0, wet: 0.3, bus: 'music',
    sub: 0.35, tremHz: 0, tremDepth: 0, glide: 0, bendCents: 0, ...options,
  };
  const f0 = mtof(midi);
  const sounding = Math.max(dur, o.attack);
  const end = t + sounding;
  const stopAt = end + o.release + 0.08;

  const out = ctx.createGain();
  out.gain.value = 1;
  const amp = ctx.createGain();
  amp.gain.value = 0;
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(o.gain, t + o.attack);
  amp.gain.setValueAtTime(o.gain, end);
  amp.gain.linearRampToValueAtTime(0.0001, end + o.release);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = limitHz(ctx, o.cutoff);
  filter.Q.value = o.q;
  filter.connect(amp);

  if (o.tremHz > 0) {
    const trem = ctx.createGain();
    trem.gain.value = 1 - o.tremDepth * 0.5;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = o.tremHz;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = o.tremDepth * 0.5;
    lfo.connect(lfoGain);
    lfoGain.connect(trem.gain);
    lfo.start(t);
    lfo.stop(stopAt);
    amp.connect(trem);
    trem.connect(out);
  } else {
    amp.connect(out);
  }
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: stopAt });

  const detunes = [];
  const glideTo = o.glide ? f0 * Math.pow(2, o.glide / 12) : 0;
  for (let i = 0; i < o.voices; i += 1) {
    const osc = ctx.createOscillator();
    osc.type = o.wave;
    osc.frequency.setValueAtTime(f0, t);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t + sounding);
    const base = o.voices === 1 ? 0 : -o.detune + (2 * o.detune * i) / (o.voices - 1);
    osc.detune.value = base;
    if (o.bendCents) {
      osc.detune.setValueAtTime(base + o.bendCents, t);
      osc.detune.linearRampToValueAtTime(base, t + 0.14);
    }
    const g = ctx.createGain();
    g.gain.value = 0.7 / o.voices;
    osc.connect(g);
    g.connect(filter);
    osc.start(t);
    osc.stop(stopAt);
    detunes.push(osc.detune);
  }
  if (o.sub > 0) {
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(f0, t);
    if (glideTo) subOsc.frequency.exponentialRampToValueAtTime(glideTo, t + sounding);
    const g = ctx.createGain();
    g.gain.value = o.sub;
    subOsc.connect(g);
    g.connect(filter);
    subOsc.start(t);
    subOsc.stop(stopAt);
    detunes.push(subOsc.detune);
  }
  if (o.vibCents > 0) {
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = o.vibHz;
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(o.vibCents, t + o.vibDelay + 0.18);
    lfo.connect(lg);
    for (const param of detunes) lg.connect(param);
    lfo.start(t);
    lfo.stop(stopAt);
  }
}

/** 拨奏低音（爵士行走低音 / 竖琴式低音）：三角波 + 正弦基音，短促圆润。 */
export function pizzBass(ctx, buses, t, midi, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.16, decay: 0.42, cutoff: 720, pan: 0, wet: 0.14, bus: 'music', click: 0.05, ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.decay + 0.12 });
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = limitHz(ctx, o.cutoff);
  filter.Q.value = 0.8;
  filter.connect(out);
  const layer = (type, mult, amp, decayScale) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f * mult;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.004 + o.decay * decayScale);
    osc.connect(g);
    g.connect(filter);
    osc.start(t);
    osc.stop(t + 0.012 + o.decay * decayScale);
  };
  layer('sine', 1, 0.8, 1);
  layer('triangle', 1, 0.45, 0.78);
  layer('sine', 2, 0.16, 0.35);
  if (o.click > 0) noiseHit(ctx, filter, t, { gain: o.click, freq: 1100, q: 1.1, dur: 0.016, seed: 21 });
}

/** 原声钢琴：非谐泛音加法合成 + 槌击噪声；ring 控制可听延音倍率（断奏更小）。 */
export function piano(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.12, ring: 1, pan: 0, wet: 0.24, bus: 'music', tone: 5200, bright: 1, ...options };
  const f = mtof(midi);
  const baseDecay = clamp(2.8 * Math.pow(220 / f, 0.42), 0.5, 3.2);
  const decay = baseDecay * o.ring;
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + decay + 0.1 });
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = limitHz(ctx, o.tone);
  tone.Q.value = 0.4;
  tone.connect(out);
  const partials = [
    [1, 1, 1], [2, 0.42 * o.bright, 1.7], [3, 0.2 * o.bright, 2.4],
    [4, 0.1 * o.bright, 3.1], [5, 0.055 * o.bright, 3.8],
  ];
  for (const [k, amp, dk] of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f * k * Math.sqrt(1 + 0.0006 * k * k);
    const g = ctx.createGain();
    const tail = Math.max(0.06, decay / dk);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.004 + tail);
    osc.connect(g);
    g.connect(tone);
    osc.start(t);
    osc.stop(t + 0.02 + tail);
  }
  const hammerGain = o.gain * 0.14;
  if (hammerGain > 0.001) {
    noiseHit(ctx, tone, t, { gain: hammerGain, type: 'bandpass', freq: 1700, q: 0.8, dur: 0.012, seed: 31 });
  }
  void dur;
}

/** 木琴：基音 + 三次泛音，极短衰减与槌击声；清脆穿透。 */
export function xylophone(ctx, buses, t, midi, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.2, decay: 0.42, pan: 0, wet: 0.2, bus: 'music', bright: 1, ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.decay + 0.07 });
  const partials = [[1, 1, 1], [3.0, 0.3 * o.bright, 0.4], [5.4, 0.12 * o.bright, 0.24]];
  for (const [ratio, amp, dScale] of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f * ratio;
    const g = ctx.createGain();
    const tail = o.decay * dScale;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.0015 + tail);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.02 + tail);
  }
  noiseHit(ctx, out, t, { gain: 0.18, type: 'bandpass', freq: 3600, q: 1.2, dur: 0.008, seed: 41 });
}

/** 甘美兰金属片琴（gender / saron 近似）：非谐泛音 + 轻微拍频。 */
export function metallophone(ctx, buses, t, midi, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.11, decay: 0.85, pan: 0, wet: 0.26, bus: 'music', shimmer: 1.2, ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.decay + 0.07 });
  const partials = [[1, 1, 1], [2.76, 0.34, 0.46], [5.4, 0.18, 0.28], [8.9, 0.07, 0.16]];
  for (const [ratio, amp, dScale] of partials) {
    for (const side of [-1, 1]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f * ratio + side * o.shimmer * ratio;
      const g = ctx.createGain();
      const tail = o.decay * dScale;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp * 0.55, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.002 + tail);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.02 + tail);
    }
  }
  noiseHit(ctx, out, t, { gain: 0.07, type: 'bandpass', freq: 2400, q: 1.4, dur: 0.008, seed: 51 });
}

/** 编钟（汉代青铜钟）：低沉非谐泛音列，长鸣；可选双音叠置。 */
export function bronzeBell(ctx, buses, t, midi, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.11, decay: 2.0, pan: 0, wet: 0.34, bus: 'music', bright: 1, ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.decay + 0.12 });
  const partials = [
    [1, 1, 1], [2.02, 0.48, 0.68], [2.76, 0.32, 0.52], [3.55, 0.2, 0.4],
    [4.24, 0.14, 0.3], [5.12, 0.09, 0.24], [6.3, 0.05, 0.18],
  ];
  for (const [ratio, amp, dScale] of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f * ratio;
    const g = ctx.createGain();
    const tail = Math.max(0.2, o.decay * dScale);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp * 0.8, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.004 + tail);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.03 + tail);
  }
  noiseHit(ctx, out, t, { gain: 0.06 * o.bright, type: 'lowpass', freq: 900, q: 0.7, dur: 0.03, seed: 61 });
}

/** 管风琴：多泛音叠加 + 轻微颤音管（tremulant），阴沉厚重。 */
export function churchOrgan(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.06, attack: 0.09, release: 0.28, cutoff: 2100, pan: 0, wet: 0.36, bus: 'music', tremHz: 5.6, tremDepth: 0.14, ...options };
  const f = mtof(midi);
  const sounding = Math.max(dur, o.attack);
  const end = t + sounding;
  const stopAt = end + o.release + 0.08;
  const out = ctx.createGain();
  out.gain.value = 1;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(o.gain, t + o.attack);
  amp.gain.setValueAtTime(o.gain, end);
  amp.gain.linearRampToValueAtTime(0.0001, end + o.release);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = limitHz(ctx, o.cutoff);
  lp.Q.value = 0.6;
  lp.connect(amp);
  if (o.tremDepth > 0) {
    const trem = ctx.createGain();
    trem.gain.value = 1 - o.tremDepth * 0.5;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = o.tremHz;
    const lg = ctx.createGain();
    lg.gain.value = o.tremDepth * 0.5;
    lfo.connect(lg);
    lg.connect(trem.gain);
    lfo.start(t);
    lfo.stop(stopAt);
    amp.connect(trem);
    trem.connect(out);
  } else {
    amp.connect(out);
  }
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: stopAt });
  const partials = [[1, 1], [2, 0.56], [3, 0.32], [4, 0.26], [5, 0.1], [6, 0.17], [8, 0.09]];
  for (const [ratio, ampValue] of partials) {
    for (const detune of [-3, 3]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f * ratio;
      osc.detune.value = detune;
      const g = ctx.createGain();
      g.gain.value = ampValue * 0.5 / partials.length;
      osc.connect(g);
      g.connect(lp);
      osc.start(t);
      osc.stop(stopAt);
    }
  }
}

/**
 * 吹管通用模型：正弦基音 + 泛音 + 气声噪声 + 延迟颤音。
 * harmonic 控制二次泛音量；edge 加入三角波「哨边」；breath 控制气声量。
 */
export function flute(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = {
    gain: 0.1, attack: 0.04, release: 0.13, vibHz: 5.0, vibCents: 8, vibDelay: 0.16,
    breath: 0.035, breathCenter: 2.0, harmonic: 0.2, edge: 0, cutoff: 0, pan: 0, wet: 0.32,
    bus: 'music', scoopCents: 0, swell: 0, ...options,
  };
  const f = mtof(midi);
  const sounding = Math.max(dur, o.attack);
  const end = t + sounding;
  const stopAt = end + o.release + 0.08;
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: stopAt });
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(1, t + o.attack);
  amp.gain.setValueAtTime(1, end);
  amp.gain.linearRampToValueAtTime(0.0001, end + o.release);
  if (o.cutoff > 0) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = limitHz(ctx, o.cutoff);
    lp.Q.value = 0.5;
    amp.connect(lp);
    lp.connect(out);
  } else {
    amp.connect(out);
  }
  const carriers = [];
  const makeCarrier = (wave, mult, level) => {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.value = f * mult;
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g);
    g.connect(amp);
    osc.start(t);
    osc.stop(stopAt);
    carriers.push(osc);
  };
  makeCarrier('sine', 1, 1);
  if (o.harmonic > 0) makeCarrier('sine', 2, o.harmonic);
  if (o.edge > 0) makeCarrier('triangle', 1, o.edge);
  if (o.scoopCents) {
    for (const osc of carriers) {
      osc.detune.setValueAtTime(o.scoopCents, t);
      osc.detune.linearRampToValueAtTime(0, t + 0.07);
    }
  }
  if (o.vibCents > 0) {
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = o.vibHz;
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(o.vibCents, t + o.vibDelay + 0.16);
    lfo.connect(lg);
    for (const osc of carriers) lg.connect(osc.detune);
    lfo.start(t);
    lfo.stop(stopAt);
  }
  if (o.breath > 0) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, { color: 'white', seed: 73 });
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = limitHz(ctx, clamp(f * o.breathCenter, 500, 8000));
    bp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.value = o.breath;
    src.connect(bp);
    bp.connect(g);
    g.connect(amp);
    src.start(t, (midi * 0.071) % 1);
    src.stop(stopAt);
  }
}

export function boneFlute(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  return flute(ctx, buses, t, midi, dur, {
    gain: 0.11, attack: 0.035, release: 0.12, vibHz: 4.8, vibCents: 10, vibDelay: 0.2,
    breath: 0.085, breathCenter: 1.6, harmonic: 0.14, edge: 0.12, cutoff: 3800, wet: 0.38, ...options,
  });
}

export function dizi(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  return flute(ctx, buses, t, midi, dur, {
    gain: 0.085, attack: 0.022, release: 0.085, vibHz: 5.8, vibCents: 9, vibDelay: 0.1,
    breath: 0.05, breathCenter: 2.2, harmonic: 0.32, edge: 0.24, cutoff: 6800, wet: 0.28, ...options,
  });
}

export function xiao(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  return flute(ctx, buses, t, midi, dur, {
    gain: 0.095, attack: 0.09, release: 0.24, vibHz: 4.4, vibCents: 12, vibDelay: 0.24,
    breath: 0.065, breathCenter: 1.8, harmonic: 0.1, edge: 0.04, cutoff: 3400, wet: 0.42, ...options,
  });
}

export function ocarina(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  return flute(ctx, buses, t, midi, dur, {
    gain: 0.11, attack: 0.026, release: 0.11, vibHz: 4.6, vibCents: 6, vibDelay: 0.2,
    breath: 0.045, breathCenter: 2.4, harmonic: 0.17, edge: 0.05, cutoff: 3600, wet: 0.36, ...options,
  });
}

/** 原始人声吟唱：锯齿波声门 + 两个共振峰带通 + 气声，缓慢起音。 */
export function chantVoice(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.075, vowel: 'oh', pan: 0, wet: 0.36, bus: 'music', ...options };
  const f = mtof(midi);
  const formants = o.vowel === 'ah' ? [[720, 5.5], [1180, 6.5]] : [[480, 5], [850, 6]];
  const sounding = Math.max(dur, 0.12);
  const end = t + sounding;
  const stopAt = end + 0.18;
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: stopAt + 0.06 });
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(1, t + 0.06);
  amp.gain.setValueAtTime(1, end);
  amp.gain.linearRampToValueAtTime(0.0001, end + 0.15);
  amp.connect(out);
  for (const [freq, q] of formants) {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    bp.connect(amp);
    for (const [type, mult, level] of [['sawtooth', 1, 0.6], ['triangle', 1, 0.35]]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f * mult;
      osc.detune.value = 4;
      osc.frequency.setValueAtTime(f * mult * 1.015, t);
      osc.frequency.exponentialRampToValueAtTime(f * mult, t + 0.11);
      const g = ctx.createGain();
      g.gain.value = level * 0.5;
      osc.connect(g);
      g.connect(bp);
      osc.start(t);
      osc.stop(stopAt);
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, { color: 'pink', seed: 91 });
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 750;
  bp.Q.value = 1;
  const g = ctx.createGain();
  g.gain.value = 0.22;
  src.connect(bp);
  bp.connect(g);
  g.connect(amp);
  src.start(t, 0.3);
  src.stop(stopAt);
}
