/** 核心插画共用的形状工具：闭合填充描边、平滑曲线、胶囊形肢体、羽毛与鳞片状弧线。 */

import { leafOutline, normalize, perp, quadraticPoint, sampleQuadratic, sampleCatmullRom, tracePolyline } from '../kit/index.js';

export function fillClosed(ctx, points, fill, options = {}) {
  const { smooth = true, stroke = null, lineWidth = 0, alpha = 1, perSegment = 8, closePath = true } = options;
  if (!points || points.length < 2) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  if (smooth) tracePolyline(ctx, sampleCatmullRom(points, perSegment, closePath), true);
  else tracePolyline(ctx, points, true);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke && lineWidth > 0) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

export function strokeOpen(ctx, points, stroke, lineWidth, options = {}) {
  const { smooth = true, alpha = 1, cap = 'round', join = 'round', perSegment = 8, dash = null, dashOffset = 0 } = options;
  if (!points || points.length < 2) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = cap;
  ctx.lineJoin = join;
  if (dash) {
    ctx.setLineDash(dash);
    ctx.lineDashOffset = dashOffset;
  }
  ctx.beginPath();
  tracePolyline(ctx, smooth ? sampleCatmullRom(points, perSegment, false) : points, false);
  ctx.stroke();
  ctx.restore();
}

export function withPathClip(ctx, trace, drawFn) {
  ctx.save();
  ctx.beginPath();
  trace(ctx);
  ctx.clip();
  drawFn();
  ctx.restore();
}

export function withClosedClip(ctx, points, drawFn, smooth = true, perSegment = 8) {
  withPathClip(ctx, (c) => {
    if (smooth) tracePolyline(c, sampleCatmullRom(points, perSegment, true), true);
    else tracePolyline(c, points, true);
  }, drawFn);
}

/** 两端带圆弧端帽的锥形胶囊轮廓（ra 为 a 端半径，rb 为 b 端半径）。 */
export function capsulePolygon(a, b, ra, rb, arcSegments = 8) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const points = [];
  const angle = Math.atan2(uy, ux);
  points.push({ x: a.x + nx * ra, y: a.y + ny * ra });
  points.push({ x: b.x + nx * rb, y: b.y + ny * rb });
  for (let k = 1; k <= arcSegments; k += 1) {
    const t = angle + Math.PI / 2 - (k / arcSegments) * Math.PI;
    points.push({ x: b.x + Math.cos(t) * rb, y: b.y + Math.sin(t) * rb });
  }
  points.push({ x: b.x - nx * rb, y: b.y - ny * rb });
  points.push({ x: a.x - nx * ra, y: a.y - ny * ra });
  for (let k = 1; k <= arcSegments; k += 1) {
    const t = angle - Math.PI / 2 - (k / arcSegments) * Math.PI;
    points.push({ x: a.x + Math.cos(t) * ra, y: a.y + Math.sin(t) * ra });
  }
  return points;
}

/**
 * 一片羽毛：沿 base→control→tip 的二次曲线生成尖叶，画渐变、可选高光/羽枝、描边与羽轴。
 */
export function drawFeather(ctx, feather, options = {}) {
  const { base, control, tip, width } = feather;
  const {
    fillLight, fillMid, fillDark, outline, outlineWidth = 2.2, shaft, shaftWidth = 1.4,
    highlight = null, barbs = null, alpha = 1, segments = 18,
  } = options;
  const leaf = leafOutline(base, control, tip, width, segments, 0.38);
  const polygon = leaf.polygon;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  tracePolyline(ctx, polygon, true);
  const gradient = ctx.createLinearGradient(base.x, base.y, tip.x, tip.y);
  gradient.addColorStop(0, fillLight);
  gradient.addColorStop(0.5, fillMid);
  gradient.addColorStop(1, fillDark);
  ctx.fillStyle = gradient;
  ctx.fill();
  if (highlight) {
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = highlight;
    ctx.globalAlpha *= 0.55;
    ctx.lineWidth = Math.max(2.2, width * 0.22);
    ctx.lineCap = 'round';
    ctx.beginPath();
    tracePolyline(ctx, leaf.left.slice(2, Math.max(5, leaf.left.length - 2)), false);
    ctx.stroke();
    ctx.restore();
  }
  if (barbs) {
    ctx.save();
    ctx.globalAlpha *= barbs.alpha ?? 0.25;
    ctx.strokeStyle = barbs.color ?? '#ffffff';
    ctx.lineWidth = barbs.width ?? 0.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < barbs.count; k += 1) {
      const t = 0.2 + (k / Math.max(1, barbs.count - 1)) * 0.56;
      const index = Math.round(t * segments);
      const center = quadraticPoint(base, control, tip, t);
      const leftEdge = leaf.left[Math.min(leaf.left.length - 1, Math.max(0, index))];
      const rightEdge = leaf.right[Math.min(leaf.right.length - 1, Math.max(0, index))];
      ctx.moveTo(center.x, center.y);
      ctx.lineTo(center.x + (leftEdge.x - center.x) * 0.78, center.y + (leftEdge.y - center.y) * 0.78);
      ctx.moveTo(center.x, center.y);
      ctx.lineTo(center.x + (rightEdge.x - center.x) * 0.78, center.y + (rightEdge.y - center.y) * 0.78);
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  tracePolyline(ctx, polygon, true);
  ctx.strokeStyle = outline;
  ctx.lineWidth = outlineWidth;
  ctx.lineJoin = 'round';
  ctx.stroke();
  if (shaft) {
    const shaftPoints = sampleQuadratic(base, control, tip, 16).slice(1, 15);
    ctx.beginPath();
    tracePolyline(ctx, shaftPoints, false);
    ctx.strokeStyle = shaft;
    ctx.lineWidth = shaftWidth;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
  return leaf;
}


/**
 * 沿 guide(t) 曲线排布一排羽毛鳞片状弧线。depth 控制每片鳞片向法线方向鼓出的高度。
 */
export function scallopRow(ctx, guide, { count = 6, depth = 8, color = '#8c7a63', lineWidth = 1.5, alpha = 0.5, from = 0, to = 1, biasDown = true } = {}) {
  if (count < 1) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha *= alpha;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < count; i += 1) {
    const t0 = from + ((to - from) * i) / count;
    const t1 = from + ((to - from) * (i + 1)) / count;
    const tm = (t0 + t1) / 2;
    const a = guide(t0);
    const b = guide(t1);
    const m = guide(tm);
    const before = guide(Math.max(0, tm - 0.02));
    const after = guide(Math.min(1, tm + 0.02));
    let n = normalize(perp({ x: after.x - before.x, y: after.y - before.y }));
    if (biasDown && n.y < 0) n = { x: -n.x, y: -n.y };
    const target = { x: m.x + n.x * depth, y: m.y + n.y * depth };
    const ctrl = { x: 2 * target.x - (a.x + b.x) / 2, y: 2 * target.y - (a.y + b.y) / 2 };
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(ctrl.x, ctrl.y, b.x, b.y);
  }
  ctx.stroke();
  ctx.restore();
}

/** 由三个点构造过中点的二次曲线求值函数。 */
export function quadraticGuide(a, control, b) {
  return (t) => quadraticPoint(a, control, b, t);
}

/** 取沿直线 a→b 上比例 t 处的点；用于在不增加姿势点的情况下派生装饰。 */
export function along(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** 偏移点。 */
export function offset(p, dx, dy) {
  return { x: p.x + dx, y: p.y + dy };
}
