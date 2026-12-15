/**
 * Canvas 2D 路径与渐变辅助。所有函数都使用调用时的当前变换与当前样式上下文，
 * 不改写调用方未保存的状态。
 */

import { sampleCatmullRom } from './math.js';

/** 沿点列描出路径，不自动开始新路径；调用方负责 beginPath。 */
export function tracePolyline(ctx, points, closed = false) {
  if (!points || points.length === 0) return;
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  if (closed) ctx.closePath();
}

/** 经过所有点的平滑闭合样条路径；调用方负责 beginPath 与填充/描边。 */
export function traceSmoothClosed(ctx, points, perSegment = 8) {
  tracePolyline(ctx, sampleCatmullRom(points, perSegment, true), true);
}

/** 经过所有点的平滑开放样条路径；调用方负责 beginPath 与描边。 */
export function traceSmoothOpen(ctx, points, perSegment = 8) {
  tracePolyline(ctx, sampleCatmullRom(points, perSegment, false), false);
}

/** 圆角矩形子路径，不调用 beginPath。 */
export function traceRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** 由 [[offset, color], ...] 生成线性渐变。 */
export function makeLinearGradient(ctx, x0, y0, x1, y1, stops) {
  const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  return gradient;
}

/** 由 [[offset, color], ...] 生成径向渐变。 */
export function makeRadialGradient(ctx, x0, y0, r0, x1, y1, r1, stops) {
  const gradient = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  return gradient;
}

export function traceEllipse(ctx, cx, cy, rx, ry, rotation = 0) {
  ctx.moveTo(cx + Math.cos(rotation) * rx, cy + Math.sin(rotation) * rx);
  ctx.ellipse(cx, cy, rx, ry, rotation, 0, Math.PI * 2);
}

/** 在保存的状态中以给定路径裁剪，执行 drawFn 后恢复。 */
export function withClip(ctx, trace, drawFn) {
  ctx.save();
  ctx.beginPath();
  trace(ctx);
  ctx.clip();
  drawFn();
  ctx.restore();
}

/** 在保存的状态中裁剪为闭合折线/样条后执行 drawFn。 */
export function withPolygonClip(ctx, points, drawFn, smooth = true) {
  withClip(ctx, (c) => {
    if (smooth) traceSmoothClosed(c, points);
    else tracePolyline(c, points, true);
  }, drawFn);
}

/** 画一条圆头线段，用于骨骼、辐条、车架管线等。 */
export function strokeLine(ctx, a, b, width, style, cap = 'round') {
  ctx.save();
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.lineCap = cap;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.restore();
}

/** 画圆；fill 与 stroke 任一可为 null。 */
export function drawCircle(ctx, center, radius, fill, stroke = null, lineWidth = 1) {
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
}
