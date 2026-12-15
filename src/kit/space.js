/**
 * 舞台坐标空间辅助：切换屏幕固定层与远景视差层，并在逻辑画幅内裁剪或铺底。
 * 所有函数都保存并恢复传入的 ctx 状态，返回回调的结果。
 */

import { traceRoundedRect } from './canvas.js';

/**
 * fillLogical 覆盖的逻辑区域：横向覆盖远景视差层所需的 [-1400, 2400]，纵向留出上下出血，
 * 满足契约要求的 x∈[-600, 1600] 下限并兼容镜头轻推与缩放。
 */
export const LOGICAL_FILL_RECT = Object.freeze({ x: -1400, y: -200, width: 3800, height: 1400 });

/** 可视逻辑画幅（对应 1920×1080 物理输出经全局映射后的范围）。 */
export const LOGICAL_VIEW = Object.freeze({ left: -388.89, right: 1388.89, top: 0, bottom: 1000, width: 1777.78, height: 1000 });

/** 读取 env 的卷轴位移；env.dx 优先，缺失时回退到 env.scrollDx。 */
export function envScrollX(env) {
  const value = env && env.dx !== undefined ? env.dx : env && env.scrollDx !== undefined ? env.scrollDx : 0;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError('env.dx 必须是有限数值');
  }
  return value;
}

/**
 * 在屏幕逻辑坐标中执行 fn：撤销舞台的 translate(dx, 0)，使 (500, 842) 等屏幕坐标保持不动。
 * 舞台 ctx 已被 translate(dx, 0)：env.pose 是平移后的世界坐标（raw − dx），直接在舞台 ctx 下
 * 绘制即居中；只有在本回调内（已 translate(-dx)）才使用居中的原始姿势 env.screenPose 绘制
 * 英雄或钉屏界面，不要在这里使用 env.pose。fn 的第二个参数即 env.screenPose（缺失时为 null）。
 */
export function withScreenSpace(ctx, env, fn) {
  if (typeof fn !== 'function') throw new TypeError('withScreenSpace 需要回调函数');
  const dx = envScrollX(env);
  const screenPose = env && env.screenPose !== undefined ? env.screenPose : null;
  ctx.save();
  try {
    ctx.translate(-dx, 0);
    return fn(ctx, screenPose);
  } finally {
    ctx.restore();
  }
}

/**
 * 在视差层坐标中执行 fn：额外平移 (factor - 1) * dx，使世界层画稿在屏幕上实际移动 factor * dx。
 * factor 取 0.35～0.5 时远景慢速滚动；画稿范围需覆盖 LOGICAL_FILL_RECT 以避开黑边。
 */
export function withParallax(ctx, env, factor, fn) {
  if (typeof fn !== 'function') throw new TypeError('withParallax 需要回调函数');
  if (typeof factor !== 'number' || !Number.isFinite(factor)) {
    throw new TypeError('withParallax 的 factor 必须是有限数值');
  }
  const dx = envScrollX(env);
  ctx.save();
  try {
    ctx.translate((factor - 1) * dx, 0);
    return fn(ctx);
  } finally {
    ctx.restore();
  }
}

function normalizeRect(rect) {
  if (Array.isArray(rect)) {
    const [x, y, width, height] = rect;
    return { x, y, width, height, radius: 0 };
  }
  if (!rect || typeof rect !== 'object') throw new TypeError('inClip 需要矩形 { x, y, width, height }');
  if (typeof rect.left === 'number' && typeof rect.top === 'number' && typeof rect.right === 'number' && typeof rect.bottom === 'number') {
    return { x: rect.left, y: rect.top, width: rect.right - rect.left, height: rect.bottom - rect.top, radius: rect.radius || 0 };
  }
  const x = rect.x ?? rect.left ?? 0;
  const y = rect.y ?? rect.top ?? 0;
  const width = rect.width ?? rect.w ?? rect.right - x;
  const height = rect.height ?? rect.h ?? rect.bottom - y;
  if (![x, y, width, height].every((value) => typeof value === 'number' && Number.isFinite(value))) {
    throw new TypeError('inClip 矩形的 x、y、width、height 必须是有限数值');
  }
  return { x, y, width, height, radius: rect.radius || 0 };
}

/**
 * 在当前坐标系中按矩形裁剪并执行 fn。rect 支持 { x, y, width, height }、{ x, y, w, h }、
 * { left, top, right, bottom } 或 [x, y, w, h]，可附带 radius 做圆角裁剪。
 * clip 会清空当前路径，因此回调内绘制前请自行 beginPath。
 */
export function inClip(ctx, rect, fn) {
  if (typeof fn !== 'function') throw new TypeError('inClip 需要回调函数');
  const area = normalizeRect(rect);
  ctx.save();
  try {
    ctx.beginPath();
    if (area.radius > 0) traceRoundedRect(ctx, area.x, area.y, area.width, area.height, area.radius);
    else ctx.rect(area.x, area.y, area.width, area.height);
    ctx.clip();
    ctx.beginPath();
    return fn(ctx);
  } finally {
    ctx.restore();
  }
}

/**
 * 以纯色或任意 Canvas 填充样式铺满逻辑背景（默认覆盖 x∈[-1400, 2400]、y∈[-200, 1200]）。
 * 填充忽略调用方当前设置的阴影与合成模式，并按 alpha 与当前 globalAlpha 相乘淡入淡出。
 */
export function fillLogical(ctx, fill = '#000', alpha = 1) {
  const area = LOGICAL_FILL_RECT;
  const baseAlpha = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;
  ctx.save();
  try {
    ctx.globalAlpha = Math.max(0, Math.min(1, baseAlpha * alpha));
    ctx.globalCompositeOperation = 'source-over';
    if ('shadowBlur' in ctx) ctx.shadowBlur = 0;
    if ('shadowColor' in ctx) ctx.shadowColor = 'rgba(0,0,0,0)';
    if ('shadowOffsetX' in ctx) ctx.shadowOffsetX = 0;
    if ('shadowOffsetY' in ctx) ctx.shadowOffsetY = 0;
    ctx.fillStyle = fill;
    ctx.fillRect(area.x, area.y, area.width, area.height);
  } finally {
    ctx.restore();
  }
}
