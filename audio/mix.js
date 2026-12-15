/**
 * 《鹈鹕测试》程序配乐 · 总线与混响。
 */

import { impulseResponse } from './dsp.js';

/**
 * 建立干声总线（music / perc / fx）与一条卷积混响发送总线。
 * 返回的 sum 为总输出，由调用方接到压缩器 / 目的地。
 */
export function createBuses(ctx, options = {}) {
  const { reverbSeconds = 2.8, reverbDecay = 2.8, reverbSeed = 101, reverbWet = 0.95 } = options;
  const music = ctx.createGain();
  music.gain.value = 1;
  const perc = ctx.createGain();
  perc.gain.value = 1;
  const fx = ctx.createGain();
  fx.gain.value = 1;
  const sum = ctx.createGain();
  sum.gain.value = 1;
  music.connect(sum);
  perc.connect(sum);
  fx.connect(sum);
  const reverbIn = ctx.createGain();
  reverbIn.gain.value = 1;
  const convolver = ctx.createConvolver();
  convolver.normalize = true;
  convolver.buffer = impulseResponse(ctx, { seconds: reverbSeconds, decay: reverbDecay, seed: reverbSeed });
  const reverbWetGain = ctx.createGain();
  reverbWetGain.gain.value = reverbWet;
  reverbIn.connect(convolver);
  convolver.connect(reverbWetGain);
  reverbWetGain.connect(sum);
  return { music, perc, fx, sum, reverbIn, convolver, reverbWetGain };
}

/** 确定性的温和软削波曲线（母带保护，可在压缩后使用）。 */
export function softClipCurve(drive = 1.15, size = 2048) {
  const curve = new Float32Array(size);
  for (let i = 0; i < size; i += 1) {
    const x = (i / (size - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
  }
  return curve;
}
