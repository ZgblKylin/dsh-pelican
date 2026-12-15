/**
 * 缓动与分步入场辅助。所有函数把输入限制在 [0, 1]，不保存跨帧状态。
 */

import { clamp, saturate } from './math.js';

/** 三次缓入缓出：t∈[0,1] 时单调地从 0 到 1，中段加速再减速。 */
export function easeInOutCubic(t) {
  const x = saturate(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** 三次缓出：开始最快，随后减速到 0。 */
export function easeOutCubic(t) {
  const u = 1 - saturate(t);
  return 1 - u * u * u;
}

/** 三次缓入：缓慢起步，最后加速到 1。 */
export function easeInCubic(t) {
  const x = saturate(t);
  return x * x * x;
}

/** 二次缓入缓出，适合小幅位移与缩放。 */
export function easeInOutQuad(t) {
  const x = saturate(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

/** 正弦缓入缓出，适合循环呼吸式的强弱变化。 */
export function easeInOutSine(t) {
  return -(Math.cos(Math.PI * saturate(t)) - 1) / 2;
}

/** 回弹缓出：越过 1 后再回落，overshoot 控制超出幅度（默认 1.70158，约超出 10%）。 */
export function easeOutBack(t, overshoot = 1.70158) {
  const x = saturate(t);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const c3 = overshoot + 1;
  const u = x - 1;
  return 1 + c3 * u * u * u + overshoot * u * u;
}

/**
 * 分步入场：把整体进度 progress∈[0,1] 映射为第 index 个元素（共 count 个）的局部进度。
 * 第一个元素从 0 开始，最后一个元素从 spread 开始，每个元素各用 rise 的进度走完，
 * 结果经 ease 缓动并限制在 [0,1]。reverse 为 true 时从最后一个开始依次入场。
 */
export function stagger(index, count, progress, options = {}) {
  const { spread = 0.6, rise = 0.4, reverse = false, ease = easeOutCubic } = options;
  const total = Math.max(1, Math.floor(count));
  const order = reverse ? total - 1 - clamp(Math.floor(index), 0, total - 1) : clamp(Math.floor(index), 0, total - 1);
  const start = total === 1 ? 0 : (spread * order) / (total - 1);
  const local = saturate((progress - start) / Math.max(1e-6, rise));
  return typeof ease === 'function' ? ease(local) : local;
}
