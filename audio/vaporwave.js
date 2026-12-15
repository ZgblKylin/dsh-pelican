/**
 * 《鹈鹕测试》程序配乐 · 第 19 版块「蒸汽波」的五步磁带合成规格。
 *
 * 1. 先用独立的 OfflineAudioContext 合成 151.2 BPM、高 4 个半音（F# 大调）的原创素材：
 *    FM 电钢琴大七 / 小九和弦、无品贝斯、FM 萨克斯主旋律变奏、轻柔门限混响鼓。
 * 2. 把素材当作磁带：playbackRate=0.7937（速度与音高同时降 4 个半音，落回 120 BPM 与 D 大调主调），
 *    叠加 4 秒长混响（湿声为主）、约 4 kHz 低通、0.5 Hz detune 摇晃与很轻的磁带底噪。
 * 3. 进入版块 0–0.8 s 磁带减速至 0.7937；离开 5.5–6.0 s 加速回原速。
 * 4. 第 2 小节强拍（local 3.0–4.0）截取半拍素材跳针循环 4 次，再接回正常播放。
 */

import { mtof, noiseBuffer, connectOut, createReaper } from './dsp.js';
import { createBuses } from './mix.js';
import { fmSax, fmEP, fretlessBass } from './plucked.js';
import { kick, snare, hat, shaker } from './percussion.js';

export const VAPOR_SOURCE_BPM = 151.2;
export const VAPOR_SLOW_RATE = 0.7937;
export const VAPOR_SOURCE_BARS = 4;

const SRC_BEAT = 60 / VAPOR_SOURCE_BPM;
const SRC_BAR = SRC_BEAT * 4;
const SRC_EIGHTH = SRC_BEAT / 2;

/** 源素材的和弦进行：F#maj7 | D#m9 | Bmaj9 | C#13（主调 D 大调上行 4 个半音）。 */
export const VAPOR_CHORDS = Object.freeze([
  Object.freeze({ name: 'F#maj7', root: 42, tones: Object.freeze([54, 61, 65, 70]) }),
  Object.freeze({ name: 'D#m9', root: 39, tones: Object.freeze([51, 58, 66, 73, 77]) }),
  Object.freeze({ name: 'Bmaj9', root: 35, tones: Object.freeze([47, 54, 58, 61, 63]) }),
  Object.freeze({ name: 'C#13', root: 37, tones: Object.freeze([49, 56, 63, 65, 71]) }),
]);

/** 萨克斯主旋律变奏：主调主题移高 4 个半音后下移八度，前三小节照应主旋律，第 4 小节为回转句。 */
const SAX_LINE = Object.freeze([
  [0, 61, 1], [1, 66, 1], [2, 70, 1], [3, 73, 1], [4, 75, 1], [5, 73, 1], [6, 70, 1], [7, 66, 1],
  [8, 68, 1], [9, 70, 1], [10, 68, 1], [11, 66, 1], [12, 63, 2], [14, 66, 1], [15, 68, 1],
  [16, 63, 1], [17, 66, 1], [18, 68, 1], [19, 70, 1], [20, 73, 1], [21, 70, 1], [22, 68, 2],
  [24, 73, 1], [25, 75, 1], [26, 78, 2], [28, 75, 1], [29, 73, 1], [30, 70, 2],
]);

/** 门限混响军鼓尾音：噪声包络在 hold 秒后迅速截断（gated reverb）。 */
function gatedSnareTail(ctx, dest, t, gain = 0.055, hold = 0.17) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, { color: 'white', seed: 783, seconds: 1 });
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1500;
  bp.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.004);
  g.gain.setValueAtTime(gain, t + hold);
  g.gain.linearRampToValueAtTime(0.0001, t + hold + 0.028);
  src.connect(bp);
  bp.connect(g);
  g.connect(dest);
  src.start(t, 0.19, hold + 0.07);
}

/**
 * 渲染蒸汽波源素材（151.2 BPM、F# 大调）。返回 AudioBuffer，供磁带段以 0.7937 倍速回放。
 * 结果只取决于 sampleRate，可用于离线渲染、实时引擎与测试。
 */
export async function renderVaporSource(sampleRate = 48000) {
  const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!Offline) throw new Error('renderVaporSource 需要 OfflineAudioContext。');
  const total = SRC_BAR * VAPOR_SOURCE_BARS + 1.0;
  const ctx = new Offline(2, Math.ceil(total * sampleRate), sampleRate);
  const buses = createBuses(ctx, { reverbSeconds: 2.4, reverbDecay: 3.0, reverbSeed: 771, reverbWet: 0.62 });
  const reaper = createReaper();
  buses.reaper = reaper;
  const master = ctx.createGain();
  master.gain.value = 0.92;
  buses.sum.connect(master);
  master.connect(ctx.destination);

  // ---- FM 电钢琴：大七 / 小九和弦的铺底与切分和弦 ----
  for (let b = 0; b < VAPOR_SOURCE_BARS; b += 1) {
    const barT = b * SRC_BAR;
    const chord = VAPOR_CHORDS[b];
    for (const m of chord.tones) {
      fmEP(ctx, buses, barT, m, SRC_BAR * 0.92, { gain: 0.022, pan: ((m % 5) - 2) * 0.08, wet: 0.32 });
    }
    for (const [beatOffset, durBeats, gain] of [[0, 0.62, 0.033], [1.5, 0.5, 0.027], [2.5, 0.58, 0.032]]) {
      chord.tones.slice(1).forEach((m, i) => {
        fmEP(ctx, buses, barT + beatOffset * SRC_BEAT + i * 0.012, m, durBeats * SRC_BEAT, {
          gain, pan: ((m % 5) - 2) * 0.12, wet: 0.3,
        });
      });
    }
  }

  // ---- 无品贝斯：圆润的滑音线条 ----
  const bassBars = [
    [[0, 42, 1.15], [1.5, 49, 0.42], [2.25, 54, 0.44], [3.0, 49, 0.4], [3.5, 46, 0.42]],
    [[0, 39, 1.15], [1.5, 46, 0.42], [2.25, 51, 0.44], [3.0, 46, 0.4], [3.5, 42, 0.42]],
    [[0, 35, 1.15], [1.5, 42, 0.42], [2.25, 47, 0.44], [3.0, 42, 0.4], [3.5, 44, 0.42]],
    [[0, 37, 1.15], [1.5, 44, 0.42], [2.25, 49, 0.44], [3.0, 44, 0.4], [3.5, 42, 0.42]],
  ];
  let previousBass = null;
  for (let b = 0; b < VAPOR_SOURCE_BARS; b += 1) {
    const barT = b * SRC_BAR;
    bassBars[b].forEach(([beatOffset, midi, lenBeats], i) => {
      fretlessBass(ctx, buses, barT + beatOffset * SRC_BEAT, midi, lenBeats * SRC_BEAT, {
        gain: 0.125, wet: 0.12, cutoff: 460,
        glideFrom: i === 0 && previousBass !== null ? previousBass : null,
        glideTime: i === 0 ? 0.11 : 0.06,
      });
    });
    previousBass = bassBars[b][bassBars[b].length - 1][1];
  }

  // ---- FM 萨克斯：主旋律变奏（连奏 + 倚音） ----
  for (const [slot, midi, len] of SAX_LINE) {
    const t = slot * SRC_EIGHTH;
    fmSax(ctx, buses, t, midi, len * SRC_EIGHTH * 1.02, { gain: 0.062, pan: 0.05, wet: 0.36 });
  }
  for (const [slot, midi] of [[3.58, 76], [19.6, 72], [27.55, 79]]) {
    fmSax(ctx, buses, slot * SRC_EIGHTH, midi, SRC_EIGHTH * 0.55, { gain: 0.03, pan: 0.12, wet: 0.36, vibCents: 2 });
  }

  // ---- 轻柔的门限混响鼓 ----
  for (let b = 0; b < VAPOR_SOURCE_BARS; b += 1) {
    const barT = b * SRC_BAR;
    kick(ctx, buses, barT, { gain: 0.24, f0: 106, f1: 46, dur: 0.24, click: 0.2 });
    kick(ctx, buses, barT + 1.5 * SRC_BEAT, { gain: 0.13, f0: 100, f1: 46, dur: 0.2, click: 0.14 });
    kick(ctx, buses, barT + 2.5 * SRC_BEAT, { gain: 0.17, f0: 106, f1: 46, dur: 0.22, click: 0.16 });
    for (const beatIndex of [1, 3]) {
      const st = barT + beatIndex * SRC_BEAT;
      snare(ctx, buses, st, { gain: 0.085, wet: 0.06, tone: 0.34, decay: 0.12 });
      gatedSnareTail(ctx, buses.perc, st, 0.06, 0.17);
      gatedSnareTail(ctx, buses.perc, st + 0.006, 0.032, 0.19);
    }
    for (let k = 0; k < 8; k += 1) {
      hat(ctx, buses, barT + k * SRC_EIGHTH + (k % 2 ? 0.042 : 0), {
        gain: k % 2 ? 0.027 : 0.038, pan: 0.2, open: false,
      });
    }
    hat(ctx, buses, barT + 3.5 * SRC_BEAT, { gain: 0.032, pan: 0.22, open: true });
    for (const beatOffset of [0.75, 1.25, 2.75, 3.25]) {
      shaker(ctx, buses, barT + beatOffset * SRC_BEAT, { gain: 0.016, freq: 5200, pan: -0.25 });
    }
  }

  // 与主渲染相同的声部收割：每 0.2 s 挂起一次，断开已结束的声部，源素材渲染从约 5 s 降到 1 s 以内。
  const step = 0.2;
  reaper.update(0, step);
  for (let t = step; t < total - 0.02; t += step) {
    const checkTime = Math.round(t * 1e6) / 1e6;
    ctx.suspend(checkTime).then(() => {
      reaper.update(checkTime, step);
      return ctx.resume();
    }).catch(() => {});
  }
  return ctx.startRendering();
}

/** 分段速率（playbackRate）与对应已消耗的源素材时长（秒）。 */
export function describeVaporTape(cues) {
  const c = (cues && cues.vaporwave) || {};
  const start = c.start ?? 113.0;
  const slow = c.slowRate ?? VAPOR_SLOW_RATE;
  const local = c.local || { decelEnd: 0.8, loopStart: 3.0, loopEnd: 4.0, accelStart: 5.5, accelEnd: 6.0 };
  const d1 = local.decelEnd;
  const d2 = local.accelStart;
  const d3 = local.accelEnd;
  const rateAt = (l) => {
    if (l <= 0) return 1;
    if (l <= d1) return 1 + (slow - 1) * (l / d1);
    if (l <= d2) return slow;
    if (l <= d3) return slow + (1 - slow) * ((l - d2) / (d3 - d2));
    return 1;
  };
  const sourcePosAt = (l) => {
    if (l <= 0) return 0;
    if (l <= d1) return l * (1 + (slow - 1) * (l / d1) / 2);
    let s = d1 * (1 + slow) / 2;
    if (l <= d2) return s + (l - d1) * slow;
    s += (d2 - d1) * slow;
    if (l <= d3) {
      const cLen = l - d2;
      return s + cLen * (slow + (1 - slow) * (cLen / (d3 - d2)) / 2);
    }
    return s + (d3 - d2) * (slow + 1) / 2;
  };
  const loopPeriod = c.loopPeriod ?? 0.25;
  const loopCount = c.loopCount ?? 4;
  const loopStart = local.loopStart;
  const loopEnd = local.loopEnd;
  const loopPos = Math.round(sourcePosAt(loopStart) / SRC_EIGHTH) * SRC_EIGHTH;
  const loopSegmentSource = slow * loopPeriod;
  return {
    bpm: VAPOR_SOURCE_BPM,
    sourceEighth: SRC_EIGHTH,
    sourceBars: VAPOR_SOURCE_BARS,
    sourceBar: SRC_BAR,
    slow,
    rateAt,
    sourcePosAt,
    enterSourcePos: sourcePosAt(loopStart),
    loopSourcePos: loopPos,
    loopSegmentSource,
    loopPeriod,
    loopCount,
    resumeSourcePos: sourcePosAt(loopEnd),
    endSourcePos: sourcePosAt(d3),
    end: start + d3,
    start,
  };
}

/**
 * 在主混音上下文中调度整段「磁带蒸汽波」。
 * sourceBuffer 必须由 renderVaporSource(sampleRate) 渲染，且与主上下文同采样率。
 */
export function scheduleVaporwave(ctx, buses, cues, sourceBuffer, options = {}) {
  const c = (cues && cues.vaporwave) || {};
  const start = c.start ?? 113.0;
  const slow = c.slowRate ?? VAPOR_SLOW_RATE;
  const info = describeVaporTape(cues);
  const local = (c.local) || { decelEnd: 0.8, loopStart: 3.0, loopEnd: 4.0, accelStart: 5.5, accelEnd: 6.0 };
  const d1 = start + local.decelEnd;
  const loopStart = start + local.loopStart;
  const loopEnd = start + local.loopEnd;
  const d2 = start + local.accelStart;
  const d3 = start + local.accelEnd;
  const loopPeriod = c.loopPeriod ?? 0.25;
  const loopCount = c.loopCount ?? 4;
  // skipBefore（ctx 时间域）：实时窗口调度在蒸汽波版块中段起播 / 定位时，从该时刻的磁带位置接续。
  const requestedBegin = Number.isFinite(options.skipBefore) ? options.skipBefore : start;
  const begin = Math.max(start, requestedBegin);
  if (begin >= d3 - 0.01) return { start, end: d3, begin, loopPos: info.loopSourcePos, loopCount, loopPeriod, info, skipped: true };

  const vaporSum = ctx.createGain();
  vaporSum.gain.value = options.gain ?? 0.86;
  vaporSum.connect(buses.music);
  const vaporIn = ctx.createGain();
  vaporIn.gain.value = 1;
  const tapeLP = ctx.createBiquadFilter();
  tapeLP.type = 'lowpass';
  tapeLP.frequency.value = options.lowpass ?? 4000;
  tapeLP.Q.value = 0.7;
  vaporIn.connect(tapeLP);
  const dry = ctx.createGain();
  dry.gain.value = options.dry ?? 0.5;
  tapeLP.connect(dry);
  dry.connect(vaporSum);
  const convolver = ctx.createConvolver();
  convolver.normalize = true;
  const secs = options.reverbSeconds ?? 4.0;
  const sr = ctx.sampleRate;
  const irLength = Math.max(1, Math.floor(secs * sr));
  const ir = ctx.createBuffer(2, irLength, sr);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = ir.getChannelData(ch);
    let state = 0x1234567 + ch * 7919; // 本模块内的确定性 LCG，避免任何共享状态
    let lp = 0;
    for (let i = 0; i < irLength; i += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const white = state / 2147483648 - 1;
      lp += 0.55 * (white - lp);
      const x = i / irLength;
      data[i] = lp * Math.pow(1 - x, 1.95);
    }
  }
  convolver.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = options.wet ?? 0.95;
  tapeLP.connect(convolver);
  convolver.connect(wet);
  wet.connect(vaporSum);

  // 0.5 Hz detune 摇晃（磁带抖动）。
  const detuneLfo = ctx.createOscillator();
  detuneLfo.type = 'sine';
  detuneLfo.frequency.value = 0.5;
  const detuneGain = ctx.createGain();
  detuneGain.gain.value = options.detuneCents ?? 9;
  detuneLfo.connect(detuneGain);
  detuneLfo.start(begin);
  detuneLfo.stop(d3 + 0.05);

  const addSource = ({ when, offset, stopAt, fadeIn = 0.01, fadeOut = 0.01 }) => {
    const src = ctx.createBufferSource();
    src.buffer = sourceBuffer;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(1, when + fadeIn);
    g.gain.setValueAtTime(1, Math.max(when + fadeIn, stopAt - fadeOut));
    g.gain.linearRampToValueAtTime(0.0001, stopAt);
    src.connect(g);
    g.connect(vaporIn);
    detuneGain.connect(src.detune);
    src.start(when, Math.max(0, offset));
    src.stop(stopAt + 0.012);
    return src;
  };

  const localDecelEnd = local.decelEnd;
  const localLoopStart = local.loopStart;
  const localLoopEnd = local.loopEnd;
  const localAccelStart = local.accelStart;
  const localAccelEnd = local.accelEnd;
  const localBegin = begin - start;
  const rateAtLocal = (l) => {
    if (l <= 0) return 1;
    if (l <= localDecelEnd) return 1 + (slow - 1) * (l / localDecelEnd);
    if (l <= localAccelStart) return slow;
    if (l <= localAccelEnd) return slow + (1 - slow) * ((l - localAccelStart) / (localAccelEnd - localAccelStart));
    return 1;
  };

  // 进入段：1.0 → 0.7937（0–0.8 s），然后以 0.7937 播放到跳针点。
  if (begin < loopStart - 1e-6) {
    const src = addSource({ when: begin, offset: info.sourcePosAt(Math.max(0, localBegin)), stopAt: loopStart, fadeIn: 0.02, fadeOut: 0.012 });
    if (localBegin < localDecelEnd - 1e-6) {
      src.playbackRate.setValueAtTime(rateAtLocal(Math.max(0, localBegin)), begin);
      src.playbackRate.linearRampToValueAtTime(slow, d1);
      src.playbackRate.setValueAtTime(slow, d1 + 0.0001);
    } else {
      src.playbackRate.setValueAtTime(slow, begin);
    }
  }

  // 跳针：半拍素材循环 4 次（每次 0.25 s，共 1 s）。
  const loopPos = info.loopSourcePos;
  for (let i = 0; i < loopCount; i += 1) {
    const when = loopStart + i * loopPeriod;
    if (when + loopPeriod <= begin + 1e-6) continue;
    const src = addSource({ when, offset: loopPos, stopAt: when + loopPeriod, fadeIn: 0.004, fadeOut: 0.004 });
    src.playbackRate.setValueAtTime(slow, when);
    src.playbackRate.setValueAtTime(slow, when + loopPeriod);
  }

  // 接回正常播放，并在 5.5–6.0 s 加速回原速 1.0。
  if (begin < loopEnd - 1e-6) {
    const src = addSource({ when: loopEnd, offset: info.resumeSourcePos, stopAt: d3, fadeIn: 0.006, fadeOut: 0.025 });
    src.playbackRate.setValueAtTime(slow, loopEnd);
    src.playbackRate.setValueAtTime(slow, d2);
    src.playbackRate.linearRampToValueAtTime(1, d3);
  } else if (localBegin < localAccelEnd - 1e-6) {
    const src = addSource({ when: begin, offset: info.sourcePosAt(Math.min(localBegin, localAccelEnd)), stopAt: d3, fadeIn: 0.01, fadeOut: 0.025 });
    if (localBegin < localAccelStart) {
      src.playbackRate.setValueAtTime(slow, begin);
      src.playbackRate.setValueAtTime(slow, d2);
    } else {
      src.playbackRate.setValueAtTime(rateAtLocal(localBegin), begin);
    }
    src.playbackRate.linearRampToValueAtTime(1, d3);
  }

  // 很轻的磁带底噪（也经过 4 kHz 低通）。
  {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, { color: 'white', seed: 787, seconds: 2 });
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1700;
    hp.Q.value = 0.6;
    const g = ctx.createGain();
    const hiss = options.hiss ?? 0.018;
    const rampEnd = Math.min(d3 - 0.05, begin + 0.5);
    g.gain.setValueAtTime(0.0001, begin);
    g.gain.linearRampToValueAtTime(hiss, rampEnd);
    if (d3 - 0.3 > rampEnd) g.gain.setValueAtTime(hiss, d3 - 0.3);
    g.gain.linearRampToValueAtTime(0.0001, d3);
    src.connect(hp);
    hp.connect(g);
    g.connect(vaporIn);
    src.start(begin, 0.41);
    src.stop(d3 + 0.02);
  }

  return { start, end: d3, begin, loopPos, loopCount, loopPeriod, info };
}

/** 便捷函数：渲染源素材并直接返回（供测试 / 文档使用）。 */
export async function createVaporSource(sampleRate = 48000) {
  return renderVaporSource(sampleRate);
}

export const VAPOR_META = Object.freeze({
  sourceBpm: VAPOR_SOURCE_BPM,
  sourceKey: 'F# major (+4 semitones)',
  filmBpm: 120,
  filmKey: 'D major',
  slowRate: VAPOR_SLOW_RATE,
  loopCount: 4,
  loopPeriod: 0.25,
  lowpassHz: 4000,
  wobbleHz: 0.5,
  reverbSeconds: 4.0,
});
