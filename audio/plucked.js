/**
 * 《鹈鹕测试》程序配乐 · 拨弦与 FM / 无品贝斯声部。
 */

import { mtof, connectOut, noiseBuffer, clamp, voiceBlocked } from './dsp.js';
import { noiseHit } from './voices.js';

const limitHz = (ctx, freq) => Math.min(freq, ctx.sampleRate * 0.42);

/** 埃及竖琴：温暖拨弦，三角波 + 基音 + 二次泛音，余音约 1.2 s。 */
export function harpPluck(ctx, buses, t, midi, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.13, decay: 1.25, pan: 0, wet: 0.3, bus: 'music', bright: 1, ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.decay + 0.09 });
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = limitHz(ctx, 2500 * o.bright);
  lp.Q.value = 0.4;
  lp.connect(out);
  const layers = [
    ['triangle', 1, 0.62, 1], ['sine', 1, 0.3, 1], ['sine', 2, 0.18 * o.bright, 0.55], ['sine', 3, 0.07 * o.bright, 0.38],
  ];
  for (const [type, mult, amp, dScale] of layers) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f * mult;
    const g = ctx.createGain();
    const tail = Math.max(0.08, o.decay * dScale);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.004 + tail);
    osc.connect(g);
    g.connect(lp);
    osc.start(t);
    osc.stop(t + 0.02 + tail);
  }
  noiseHit(ctx, lp, t, { gain: 0.05, type: 'bandpass', freq: 1900, q: 1, dur: 0.012, seed: 23 });
}

/** 唐代琵琶：明亮锋利的单音拨奏，可带上滑音 bend（音分）。 */
export function pipaPluck(ctx, buses, t, midi, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.11, decay: 0.3, pan: 0, wet: 0.22, bus: 'music', bright: 3800, bend: 0, ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.decay + 0.09 });
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = limitHz(ctx, o.bright);
  lp.Q.value = 1.1;
  lp.connect(out);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(1, t + 0.002);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.002 + o.decay);
  env.connect(lp);
  const layers = [['sawtooth', 1, 0.58, 0], ['triangle', 1, 0.42, 0], ['sine', 2, 0.12, 0]];
  for (const [type, mult, level, detune] of layers) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f * mult;
    osc.detune.value = detune;
    if (o.bend) {
      osc.detune.setValueAtTime(o.bend, t);
      osc.detune.linearRampToValueAtTime(0, t + 0.06);
    }
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g);
    g.connect(env);
    osc.start(t);
    osc.stop(t + 0.03 + o.decay);
  }
  noiseHit(ctx, env, t, { gain: 0.14, type: 'highpass', freq: 2200, q: 0.7, dur: 0.01, seed: 27 });
}

/** 琵琶轮指：在长音上快速重复拨弦，首尾略有起落。 */
export function pipaTremolo(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.11, rate: 20, wet: 0.22, pan: 0, bright: 3400, ...options };
  const count = Math.max(1, Math.round(dur * o.rate));
  const step = dur / count;
  for (let i = 0; i < count; i += 1) {
    const shape = 0.62 + 0.24 * Math.sin((i / Math.max(1, count - 1)) * Math.PI);
    const accent = i === 0 ? 1.12 : 1;
    pipaPluck(ctx, buses, t + i * step, midi, {
      gain: o.gain * shape * accent,
      decay: i === count - 1 ? 0.26 : 0.075,
      bright: o.bright,
      pan: o.pan,
      wet: o.wet,
      bus: o.bus || 'music',
      bend: i === 0 ? (o.bend || 0) : 0,
    });
  }
}

/** 古琴散音：低回悠长的拨弦，可带滑音 / 按音变调（bendCents 起音偏高再回落）。 */
export function guqinPluck(ctx, buses, t, midi, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.15, decay: 2.1, pan: 0, wet: 0.34, bus: 'music', bendCents: 0, bright: 1, ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.decay + 0.12 });
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = limitHz(ctx, 1500);
  lp.Q.value = 0.5;
  lp.connect(out);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(1, t + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.006 + o.decay);
  env.connect(lp);
  for (const [type, mult, level] of [['triangle', 1, 0.6], ['sine', 1, 0.5], ['sine', 2, 0.1 * o.bright]]) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f * mult;
    if (o.bendCents) {
      osc.detune.setValueAtTime(o.bendCents, t);
      osc.detune.linearRampToValueAtTime(0, t + 0.2);
    }
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g);
    g.connect(env);
    osc.start(t);
    osc.stop(t + 0.03 + o.decay);
  }
  noiseHit(ctx, lp, t, { gain: 0.07, type: 'lowpass', freq: 420, q: 0.7, dur: 0.035, seed: 33 });
}

/** 古琴泛音：清泠如磬的钟状长音。 */
export function guqinHarmonic(ctx, buses, t, midi, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.075, decay: 2.3, pan: 0, wet: 0.44, bus: 'music', ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.decay + 0.08 });
  const partials = [[1, 1, 1], [2, 0.24, 0.6], [3, 0.09, 0.35]];
  for (const [ratio, amp, dScale] of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f * ratio;
    const g = ctx.createGain();
    const tail = o.decay * dScale;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.006 + tail);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.02 + tail);
  }
}

/** 三味线：干脆的锯齿 + 方形拨弦，带拨片噪声与「萨瓦里」式共鸣；可带上滑音。 */
export function shamisenPluck(ctx, buses, t, midi, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.12, decay: 0.3, pan: 0, wet: 0.12, bus: 'music', bendCents: 0, bright: 3000, ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.decay + 0.09 });
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = limitHz(ctx, o.bright);
  lp.Q.value = 1.6;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 150;
  lp.connect(hp);
  hp.connect(out);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(1, t + 0.002);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.002 + o.decay);
  env.connect(lp);
  for (const [type, level] of [['sawtooth', 0.56], ['square', 0.16], ['triangle', 0.3]]) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f;
    if (o.bendCents) {
      osc.detune.setValueAtTime(o.bendCents, t);
      osc.detune.linearRampToValueAtTime(0, t + 0.06);
    }
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g);
    g.connect(env);
    osc.start(t);
    osc.stop(t + 0.03 + o.decay);
  }
  noiseHit(ctx, env, t, { gain: 0.18, type: 'bandpass', freq: 1650, q: 0.9, dur: 0.012, seed: 37 });
}

/** 三味线空弦「ツ」的闷击。 */
export function shamisenSlap(ctx, buses, t, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.12, pan: 0.08, wet: 0.1, bus: 'perc', ...options };
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + 0.09 });
  noiseHit(ctx, out, t, { gain: 0.9, type: 'bandpass', freq: 1050, q: 1.1, dur: 0.035, seed: 39 });
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(280, t);
  osc.frequency.exponentialRampToValueAtTime(170, t + 0.04);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.6, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  osc.connect(g);
  g.connect(out);
  osc.start(t);
  osc.stop(t + 0.07);
}

/** 西塔琴：双锯齿 + 三角，经波形折叠产生「嗡鸣」共鸣，带 meend 滑音。 */
export function sitarPluck(ctx, buses, t, midi, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.085, decay: 1.15, pan: -0.08, wet: 0.3, bus: 'music', bendCents: -110, bendTime: 0.085, buzz: 2.4, ...options };
  const f = mtof(midi);
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: t + o.decay + 0.1 });
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = limitHz(ctx, 4200);
  lp.Q.value = 0.7;
  lp.connect(out);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.linearRampToValueAtTime(1, t + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.005 + o.decay);
  env.connect(lp);
  const pre = ctx.createGain();
  pre.gain.value = 0.42;
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i += 1) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * o.buzz) * 0.85;
  }
  shaper.curve = curve;
  shaper.oversample = 'none';
  pre.connect(shaper);
  shaper.connect(env);
  for (const [type, mult, level, detune] of [
    ['sawtooth', 1, 0.6, -5], ['sawtooth', 1, 0.45, 6], ['triangle', 2, 0.16, 0],
  ]) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f * Math.pow(2, o.bendCents / 1200), t);
    osc.frequency.exponentialRampToValueAtTime(f * mult, t + o.bendTime);
    osc.detune.value = detune;
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g);
    g.connect(pre);
    osc.start(t);
    osc.stop(t + 0.03 + o.decay);
  }
  noiseHit(ctx, env, t, { gain: 0.12, type: 'bandpass', freq: 2500, q: 1.1, dur: 0.012, seed: 43 });
}

/** FM 萨克斯（蒸汽波源素材 / 谢幕）：1:1 相位调制 + 气声 + 延迟颤音 + 起音滑音。 */
export function fmSax(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = {
    gain: 0.075, attack: 0.035, release: 0.15, pan: 0.06, wet: 0.36, bus: 'music',
    indexStart: 2.6, indexSustain: 0.72, ratio: 1, vibHz: 5.4, vibCents: 8, vibDelay: 0.22,
    scoopCents: -28, ...options,
  };
  const f = mtof(midi);
  const sounding = Math.max(dur, o.attack);
  const end = t + sounding;
  const stopAt = end + o.release + 0.08;
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: stopAt });
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = limitHz(ctx, 3400);
  lp.Q.value = 0.6;
  lp.connect(out);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(1, t + o.attack);
  amp.gain.linearRampToValueAtTime(0.86, t + o.attack + 0.22);
  amp.gain.setValueAtTime(0.86, end);
  amp.gain.linearRampToValueAtTime(0.0001, end + o.release);
  amp.connect(lp);
  const carrier = ctx.createOscillator();
  carrier.type = 'sine';
  carrier.frequency.value = f;
  const mod = ctx.createOscillator();
  mod.type = 'sine';
  mod.frequency.value = f * o.ratio;
  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(f * o.indexStart, t);
  modGain.gain.exponentialRampToValueAtTime(f * o.indexSustain, t + 0.2);
  modGain.gain.setValueAtTime(f * o.indexSustain, end);
  modGain.gain.exponentialRampToValueAtTime(f * 0.2, end + o.release);
  mod.connect(modGain);
  modGain.connect(carrier.frequency);
  carrier.connect(amp);
  carrier.start(t);
  carrier.stop(stopAt);
  mod.start(t);
  mod.stop(stopAt);
  const octave = ctx.createOscillator();
  octave.type = 'sine';
  octave.frequency.value = f * 2;
  const og = ctx.createGain();
  og.gain.value = 0.1;
  octave.connect(og);
  og.connect(amp);
  octave.start(t);
  octave.stop(stopAt);
  if (o.scoopCents) {
    for (const osc of [carrier, octave]) {
      osc.detune.setValueAtTime(o.scoopCents, t);
      osc.detune.linearRampToValueAtTime(0, t + 0.075);
    }
  }
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = o.vibHz;
  const lg = ctx.createGain();
  lg.gain.setValueAtTime(0, t);
  lg.gain.linearRampToValueAtTime(o.vibCents, t + o.vibDelay + 0.2);
  lfo.connect(lg);
  lg.connect(carrier.detune);
  lg.connect(octave.detune);
  lfo.start(t);
  lfo.stop(stopAt);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, { color: 'white', seed: 97 });
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = limitHz(ctx, clamp(f * 2.4, 800, 5200));
  bp.Q.value = 1;
  const bg = ctx.createGain();
  bg.gain.value = 0.07;
  src.connect(bp);
  bp.connect(bg);
  bg.connect(amp);
  src.start(t, 0.37);
  src.stop(stopAt);
}

/** FM 电钢琴（DX 风格）：1:1 调制 + 高频短促「音叉」调制，适合大七 / 小九和弦。 */
export function fmEP(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = {
    gain: 0.05, attack: 0.006, release: 0.28, pan: 0, wet: 0.32, bus: 'music',
    indexStart: 2.0, indexSustain: 0.22, tine: 0.24, ...options,
  };
  const f = mtof(midi);
  const sounding = Math.max(dur, o.attack);
  const end = t + sounding;
  const stopAt = end + o.release + 0.06;
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: stopAt });
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(1, t + o.attack);
  amp.gain.exponentialRampToValueAtTime(0.55, t + 0.45);
  amp.gain.setValueAtTime(0.5, end);
  amp.gain.linearRampToValueAtTime(0.0001, end + o.release);
  amp.connect(out);
  const carrier = ctx.createOscillator();
  carrier.type = 'sine';
  carrier.frequency.value = f;
  const mod = ctx.createOscillator();
  mod.type = 'sine';
  mod.frequency.value = f;
  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(f * o.indexStart, t);
  modGain.gain.exponentialRampToValueAtTime(f * o.indexSustain, t + 0.42);
  modGain.gain.setValueAtTime(f * o.indexSustain, Math.max(t + 0.42, end));
  modGain.gain.exponentialRampToValueAtTime(f * 0.03, end + o.release);
  mod.connect(modGain);
  modGain.connect(carrier.frequency);
  carrier.connect(amp);
  carrier.start(t);
  carrier.stop(stopAt);
  mod.start(t);
  mod.stop(stopAt);
  if (o.tine > 0) {
    const tmod = ctx.createOscillator();
    tmod.type = 'sine';
    tmod.frequency.value = f * 14;
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(f * o.tine * 3.2, t);
    tg.gain.exponentialRampToValueAtTime(f * 0.002, t + 0.07);
    tmod.connect(tg);
    tg.connect(carrier.frequency);
    tmod.start(t);
    tmod.stop(t + 0.1);
    const tine = ctx.createOscillator();
    tine.type = 'sine';
    tine.frequency.value = f * 4;
    const tg2 = ctx.createGain();
    tg2.gain.setValueAtTime(0.0001, t);
    tg2.gain.linearRampToValueAtTime(o.tine, t + 0.004);
    tg2.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    tine.connect(tg2);
    tg2.connect(out);
    tine.start(t);
    tine.stop(t + 0.25);
  }
  void dur;
}

/** 无品贝斯：三角波 + 正弦，圆润滑音（glideFrom 为半音 MIDI 数），带轻微揉弦。 */
export function fretlessBass(ctx, buses, t, midi, dur, options = {}) {
  if (voiceBlocked(buses, t)) return;
  const o = { gain: 0.13, attack: 0.028, release: 0.14, pan: 0, wet: 0.12, bus: 'music', glideFrom: null, glideTime: 0.11, cutoff: 440, ...options };
  const f = mtof(midi);
  const sounding = Math.max(dur, o.attack);
  const end = t + sounding;
  const stopAt = end + o.release + 0.08;
  const out = ctx.createGain();
  out.gain.value = o.gain;
  connectOut(ctx, buses, out, { start: t, bus: o.bus, wet: o.wet, pan: o.pan , end: stopAt });
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = limitHz(ctx, o.cutoff);
  lp.Q.value = 0.8;
  lp.connect(out);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(1, t + o.attack);
  amp.gain.setValueAtTime(0.9, end);
  amp.gain.linearRampToValueAtTime(0.0001, end + o.release);
  amp.connect(lp);
  const oscs = [];
  for (const [type, level] of [['triangle', 0.6], ['sine', 0.55], ['sine', 0.1]]) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = type === 'sine' && level === 0.1 ? f * 2 : f;
    if (o.glideFrom !== null && level !== 0.1) {
      osc.frequency.setValueAtTime(mtof(o.glideFrom), t);
      osc.frequency.exponentialRampToValueAtTime(f, t + o.glideTime);
    }
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g);
    g.connect(amp);
    osc.start(t);
    osc.stop(stopAt);
    oscs.push(osc);
  }
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 4.8;
  const lg = ctx.createGain();
  lg.gain.setValueAtTime(0, t);
  lg.gain.linearRampToValueAtTime(4.5, t + 0.3);
  lfo.connect(lg);
  for (const osc of oscs) lg.connect(osc.detune);
  lfo.start(t);
  lfo.stop(stopAt);
}
