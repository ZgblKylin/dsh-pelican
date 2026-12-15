/**
 * 《鹈鹕测试》程序配乐 · 离线渲染入口（也供实时引擎生成母带缓冲）。
 *
 * 渲染链：createBuses（干声 + 卷积混响）→ 温和总线压缩 → 轻量补偿增益 → 母带后处理
 * （限幅到 ceiling 以下、首尾淡入淡出、去除任何非有限样本）。
 */

import { DURATION } from '../src/beat/timeline.js';
import { createBuses } from './mix.js';
import { createReaper } from './dsp.js';
import { scheduleScore } from './score.js';
import { renderVaporSource } from './vaporwave.js';

export const DEFAULT_SAMPLE_RATE = 48000;
export const DEFAULT_CEILING = 0.89; // -1.01 dBFS

function db(value) {
  return 20 * Math.log10(Math.max(1e-12, value));
}

/**
 * 渲染整片 143 s 配乐为立体声 AudioBuffer。
 * @param {{duration?: number, sampleRate?: number, ceiling?: number, compress?: boolean, masterGain?: number, vapor?: object}} options
 */
export async function renderOfflineAudio(options = {}) {
  const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!Offline) throw new Error('renderOfflineAudio 需要 OfflineAudioContext（请在浏览器中运行）。');
  const duration = Number.isFinite(options.duration) && options.duration > 0 ? options.duration : DURATION;
  const sampleRate = Number.isFinite(options.sampleRate) && options.sampleRate > 0 ? Math.round(options.sampleRate) : DEFAULT_SAMPLE_RATE;
  const ceiling = Number.isFinite(options.ceiling) ? options.ceiling : DEFAULT_CEILING;
  const compress = options.compress !== false;
  const masterGain = Number.isFinite(options.masterGain) ? options.masterGain : 1.0;
  const frames = Math.max(1, Math.ceil(duration * sampleRate));

  const ctx = new Offline(2, frames, sampleRate);
  const buses = createBuses(ctx, { reverbSeconds: 2.8, reverbDecay: 2.6, reverbSeed: 101, reverbWet: 0.95 });
  const reaper = createReaper();
  buses.reaper = reaper;
  const pre = ctx.createGain();
  pre.gain.value = masterGain;
  buses.sum.connect(pre);
  let tail = pre;
  if (compress) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -15;
    comp.knee.value = 16;
    comp.ratio.value = 2.6;
    comp.attack.value = 0.012;
    comp.release.value = 0.22;
    const makeup = ctx.createGain();
    makeup.gain.value = 0.75; // 校准：原始混音峰值约 0.88，母带限幅不触发，实时与离线响度一致
    pre.connect(comp);
    comp.connect(makeup);
    tail = makeup;
  }
  tail.connect(ctx.destination);

  const vaporSource = options.vaporSource || await renderVaporSource(sampleRate);
  const score = await scheduleScore(ctx, buses, { vaporSource, vapor: options.vapor || {} });

  // 离线渲染优化：每 reapStep 秒挂起一次渲染，把所有已经结束的声部从总线上断开再继续。
  // 离线渲染代价 ≈ 同时活跃的节点数 × 渲染量子数；不断开已结束声部则代价 ≈ 全部节点数 × 全长。
  const reapStep = Number.isFinite(options.reapStep) && options.reapStep >= 0.05 ? options.reapStep : 0.25;
  let suspendCount = 0;
  if (options.reap !== false) {
    reaper.update(0, reapStep);
    for (let t = reapStep; t < duration - 0.02; t += reapStep) {
      const checkTime = Math.round(t * 1e6) / 1e6;
      ctx.suspend(checkTime).then(() => {
        reaper.update(checkTime, reapStep);
        return ctx.resume();
      }).catch(() => {});
      suspendCount += 1;
    }
  }
  const buffer = await ctx.startRendering();
  const stats = finalizeBuffer(buffer, { ceiling, fadeIn: 0.005, fadeOut: 0.08 });
  try {
    Object.defineProperty(buffer, '__pelicanStats', {
      value: { ...stats, reap: { ...reaper.stats(), suspendCount }, vapor: { loopPos: score.vapor.loopPos } },
      enumerable: false, configurable: true,
    });
  } catch { /* 某些实现不允许扩展 AudioBuffer，忽略即可 */ }
  return buffer;
}

/**
 * 母带后处理：清理非有限值、首尾淡变、超过 ceiling 时整体衰减（不做削波）。
 * 直接修改传入的 AudioBuffer，并返回摘要。
 */
export function finalizeBuffer(buffer, { ceiling = DEFAULT_CEILING, fadeIn = 0.005, fadeOut = 0.06 } = {}) {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const sampleRate = buffer.sampleRate;
  const data = [];
  for (let c = 0; c < channels; c += 1) data.push(buffer.getChannelData(c));
  let peak = 0;
  let nonFinite = 0;
  for (let c = 0; c < channels; c += 1) {
    const arr = data[c];
    for (let i = 0; i < frames; i += 1) {
      const v = arr[i];
      if (!Number.isFinite(v)) {
        arr[i] = 0;
        nonFinite += 1;
      } else {
        const a = v < 0 ? -v : v;
        if (a > peak) peak = a;
      }
    }
  }
  const inLen = Math.min(frames, Math.max(1, Math.round(fadeIn * sampleRate)));
  const outLen = Math.min(frames, Math.max(1, Math.round(fadeOut * sampleRate)));
  for (let c = 0; c < channels; c += 1) {
    const arr = data[c];
    for (let i = 0; i < inLen; i += 1) arr[i] *= i / inLen;
    for (let i = 0; i < outLen; i += 1) arr[frames - 1 - i] *= i / outLen;
  }
  let gainApplied = 1;
  if (peak > ceiling && peak > 0) {
    gainApplied = ceiling / peak;
    for (let c = 0; c < channels; c += 1) {
      const arr = data[c];
      for (let i = 0; i < frames; i += 1) arr[i] *= gainApplied;
    }
    peak = ceiling;
  }
  return { peak, peakDb: db(peak), gainApplied, nonFinite, frames, sampleRate, duration: frames / sampleRate, ceiling };
}

/**
 * 统计一段 AudioBuffer 的峰值、RMS、声道健康度（供离线页 / 测试 / 文档）。
 * @param {AudioBuffer} audioBuffer
 * @param {{sections?: Array<{id: string, start: number, end: number}>}} options
 */
export function analyzeAudioBuffer(audioBuffer, options = {}) {
  const channels = audioBuffer.numberOfChannels;
  const frames = audioBuffer.length;
  const sampleRate = audioBuffer.sampleRate;
  const data = [];
  for (let c = 0; c < channels; c += 1) data.push(audioBuffer.getChannelData(c));
  let peak = 0;
  let sumSq = 0;
  let nonFinite = 0;
  let clipped = 0;
  let dcSum = 0;
  const channelPeak = new Array(channels).fill(0);
  const channelSumSq = new Array(channels).fill(0);
  let peakTime = 0;
  for (let c = 0; c < channels; c += 1) {
    const arr = data[c];
    let cp = 0;
    let cs = 0;
    for (let i = 0; i < frames; i += 1) {
      const v = arr[i];
      if (!Number.isFinite(v)) { nonFinite += 1; continue; }
      const a = v < 0 ? -v : v;
      if (a > cp) cp = a;
      if (a > 0.999) clipped += 1;
      cs += v * v;
      dcSum += v;
    }
    channelPeak[c] = cp;
    channelSumSq[c] = cs;
    if (cp > peak) { peak = cp; peakTime = 0; }
    sumSq += cs;
  }
  for (let i = 0; i < frames; i += 1) {
    for (let c = 0; c < channels; c += 1) {
      if (Math.abs(data[c][i]) === peak) { peakTime = i / sampleRate; break; }
    }
    if (peakTime > 0) break;
  }
  const rms = Math.sqrt(sumSq / (frames * channels));
  const result = {
    sampleRate, channels, frames, duration: frames / sampleRate,
    peak, peakDb: db(peak), rms, rmsDb: db(rms), nonFinite, clipped, peakTime,
    dc: dcSum / (frames * channels),
    channelPeak, channelRms: channelSumSq.map((s) => Math.sqrt(s / frames)),
  };
  if (Array.isArray(options.sections)) {
    result.sections = options.sections.map((section) => {
      const start = Math.max(0, Math.floor(section.start * sampleRate));
      const end = Math.min(frames, Math.ceil(section.end * sampleRate));
      let secSq = 0;
      let secPeak = 0;
      for (let c = 0; c < channels; c += 1) {
        const arr = data[c];
        for (let i = start; i < end; i += 1) {
          const v = arr[i];
          if (!Number.isFinite(v)) continue;
          secSq += v * v;
          const a = v < 0 ? -v : v;
          if (a > secPeak) secPeak = a;
        }
      }
      const secRms = Math.sqrt(secSq / Math.max(1, (end - start) * channels));
      return { id: section.id, start: section.start, end: section.end, peak: secPeak, peakDb: db(secPeak), rms: secRms, rmsDb: db(secRms) };
    });
  }
  return result;
}
