/**
 * 墨线与多边形笔触：确定性抖动、起收笔变宽的墨线（填充成带状轮廓），飞白干笔，
 * 多边形填充/描边与沿折线的虚线分段。所有随机量只来自显式 seed，不读写时间或全局状态。
 */

import { hashSeed, noise1, seededRandom } from './random.js';
import { polylineLength, sampleCatmullRom, smoothstep, TAU } from './math.js';
import { tracePolyline } from './canvas.js';

const TWO_PI = TAU;

function clonePoint(point) {
  return { x: point.x, y: point.y };
}

function resamplePolyline(points, closed, maxSegment) {
  const n = points.length;
  if (n === 0) return [];
  if (n === 1) return [clonePoint(points[0])];
  const step = Math.max(0.5, maxSegment);
  const segmentCount = closed ? n : n - 1;
  const out = [clonePoint(points[0])];
  for (let i = 0; i < segmentCount; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    const parts = Math.max(1, Math.ceil(length / step));
    for (let k = 1; k <= parts; k += 1) {
      if (closed && i === segmentCount - 1 && k === parts) break;
      const t = k / parts;
      out.push({ x: a.x + dx * t, y: a.y + dy * t });
    }
  }
  return out;
}

/**
 * 由折线构造变宽墨线几何：返回左右轮廓、中心线、法线、逐点宽度与包围盒。
 * options：seed、width/lineWidth、jitter（法向抖动幅度 px，默认 0.8）、pressure（沿程宽度起伏）、
 * pressureFreq、taperIn/taperOut（两端收笔所占弦长比例）、minWidth（笔端相对宽度）、
 * step（重采样最大步长）、closed（是否闭合环形笔触）。
 */
export function buildInkStroke(points, options = {}) {
  if (!points || points.length === 0) return null;
  const {
    seed = 1,
    width = options.lineWidth ?? 4,
    jitter = 0.8,
    pressure = 0.16,
    pressureFreq = 2.2,
    taperIn = 0.12,
    taperOut = 0.22,
    minWidth = 0.12,
    step = null,
    closed = false,
  } = options;
  if (typeof width !== 'number' || !(width > 0)) return null;
  const baseWidth = width;
  const maxSegment = step ?? Math.max(4, Math.min(16, baseWidth * 1.25));
  const centerline = resamplePolyline(points, closed, maxSegment);
  const m = centerline.length;
  if (m === 0) return null;
  const normals = new Array(m);
  for (let i = 0; i < m; i += 1) {
    const prev = i === 0 ? (closed ? m - 1 : 0) : i - 1;
    const next = i === m - 1 ? (closed ? 0 : m - 1) : i + 1;
    const ax = centerline[prev].x;
    const ay = centerline[prev].y;
    const bx = centerline[next].x;
    const by = centerline[next].y;
    const tx = bx - ax;
    const ty = by - ay;
    const len = Math.hypot(tx, ty);
    normals[i] = len > 1e-9 ? { x: -ty / len, y: tx / len } : { x: 0, y: -1 };
  }
  const arc = new Array(m);
  let total = 0;
  arc[0] = 0;
  for (let i = 1; i < m; i += 1) {
    total += Math.hypot(centerline[i].x - centerline[i - 1].x, centerline[i].y - centerline[i - 1].y);
    arc[i] = total;
  }
  if (closed && m > 1) {
    total += Math.hypot(centerline[0].x - centerline[m - 1].x, centerline[0].y - centerline[m - 1].y);
  }
  const numericSeed = hashSeed(seed);
  const rng = seededRandom(seed);
  const phase = rng() * 32;
  const phase2 = options.pressurePhase ?? rng();
  const amp = typeof jitter === 'number' ? jitter : 0;
  if (amp !== 0) {
    for (let i = 0; i < m; i += 1) {
      const u = total > 0 ? arc[i] / total : 0;
      const edge = closed ? 1 : Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, u)))), 0.55);
      const n = (noise1(i * 0.21 + phase, numericSeed) - 0.5) * 1.6 + (noise1(i * 0.67 + phase * 1.7, numericSeed + 17) - 0.5) * 0.7;
      centerline[i].x += normals[i].x * n * amp * edge;
      centerline[i].y += normals[i].y * n * amp * edge;
    }
  }
  const widths = new Array(m);
  const ratio = Math.max(0, Math.min(1, minWidth));
  for (let i = 0; i < m; i += 1) {
    const u = total > 0 ? arc[i] / total : 0;
    let factor = 1 + pressure * Math.sin(TWO_PI * (pressureFreq * u + phase2));
    if (!closed && total > 0) {
      if (taperIn > 0 && u < taperIn) factor *= ratio + (1 - ratio) * smoothstep(0, taperIn, u);
      if (taperOut > 0 && u > 1 - taperOut) factor *= ratio + (1 - ratio) * smoothstep(0, taperOut, 1 - u);
    }
    widths[i] = baseWidth * Math.max(0.04, factor);
  }
  const left = new Array(m);
  const right = new Array(m);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < m; i += 1) {
    const half = widths[i] * 0.5;
    const nx = normals[i].x * half;
    const ny = normals[i].y * half;
    const p = centerline[i];
    left[i] = { x: p.x + nx, y: p.y + ny };
    right[i] = { x: p.x - nx, y: p.y - ny };
    for (const q of [left[i], right[i]]) {
      if (q.x < minX) minX = q.x;
      if (q.y < minY) minY = q.y;
      if (q.x > maxX) maxX = q.x;
      if (q.y > maxY) maxY = q.y;
    }
  }
  const outline = left.concat(right.slice().reverse());
  return {
    centerline,
    normals,
    widths,
    left,
    right,
    outline,
    length: total,
    closed,
    width: baseWidth,
    bounds: { minX, minY, maxX, maxY, x: minX, y: minY, width: maxX - minX, height: maxY - minY },
  };
}

function addPolygonSubpath(ctx, points) {
  if (!points || points.length === 0) return;
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
}

function addInkStrokeSubpath(ctx, stroke) {
  if (stroke.closed) {
    addPolygonSubpath(ctx, stroke.left);
    addPolygonSubpath(ctx, stroke.right.slice().reverse());
  } else {
    addPolygonSubpath(ctx, stroke.outline);
  }
}

/**
 * 把变宽墨线的带状轮廓加入当前路径（不调用 beginPath）。调用方随后可设置填充样式并 fill()。
 * 开放笔触填充 nonzero 即可；闭合环形笔触需用 fill('evenodd') 才能镂空中心。返回 buildInkStroke 的几何。
 */
export function traceInkPath(ctx, points, options = {}) {
  if (typeof options === 'string') options = { color: options };
  const stroke = buildInkStroke(points, options);
  if (!stroke) return null;
  addInkStrokeSubpath(ctx, stroke);
  return stroke;
}

/**
 * 绘制一条带种子抖动、起收笔收窄的墨线。options 同 buildInkStroke，另有 color/fill 与 alpha。
 * 墨线是填充的带状多边形，颜色可以是纯色或 Canvas 渐变/图案。返回笔触几何。
 */
export function strokeInk(ctx, points, options = {}) {
  if (typeof options === 'string') options = { color: options };
  const stroke = buildInkStroke(points, options);
  if (!stroke) return null;
  const color = options.color ?? options.fill ?? '#14110d';
  const alpha = options.alpha ?? 1;
  const baseAlpha = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;
  ctx.save();
  try {
    ctx.globalAlpha = baseAlpha * alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    addInkStrokeSubpath(ctx, stroke);
    ctx.fill(stroke.closed ? 'evenodd' : 'nonzero');
  } finally {
    ctx.restore();
  }
  return stroke;
}

/**
 * 飞白干笔：在变宽笔触范围内按刷毛方向绘制多条断续墨带，缺口透出下方纸张。
 * options：seed、width/lineWidth、color、alpha、bristles（刷毛条数，默认 7）、gap（0～1，越大缺口越多）、
 * baseAlpha（笔触范围内淡墨底的比例，默认 0.14），其余抖动与收笔参数同 buildInkStroke。仅用于开放笔触。
 */
export function strokeDryBrush(ctx, points, options = {}) {
  if (!points || points.length === 0) return null;
  if (typeof options === 'string') options = { color: options };
  const {
    seed = 1,
    color = '#16130f',
    alpha = 0.92,
    bristles = 7,
    gap = 0.32,
    baseAlpha = 0.14,
  } = options;
  const dryWidth = options.width ?? options.lineWidth ?? 12;
  const stroke = buildInkStroke(points, {
    ...options,
    closed: false,
    seed,
    width: dryWidth,
    step: options.step ?? Math.max(3, Math.min(9, dryWidth * 0.6)),
  });
  if (!stroke) return null;
  const center = stroke.centerline;
  const normals = stroke.normals;
  const widths = stroke.widths;
  const m = center.length;
  const k = Math.max(2, Math.min(32, Math.floor(bristles)));
  const numericSeed = hashSeed(seed);
  const rng = seededRandom(numericSeed + 977);
  const gapAmount = Math.max(0, Math.min(1, gap));
  const thresholdBase = gapAmount * 0.7;
  const runs = [];
  for (let j = 0; j < k; j += 1) {
    const low = -1 + (2 * j) / k - 0.06;
    const high = -1 + (2 * (j + 1)) / k + 0.06;
    const off = rng() * 512;
    const lateral = Math.abs((j + 0.5) / k * 2 - 1);
    const threshold = gapAmount <= 0 ? 0 : thresholdBase + lateral * 0.08;
    let runStart = -1;
    for (let i = 0; i < m; i += 1) {
      const v = 0.64 * noise1(i * 0.23 + off, numericSeed + j * 131) + 0.36 * noise1(i * 0.61 + off * 0.7, numericSeed + j * 131 + 53);
      const on = threshold <= 0 || v > threshold;
      if (on && runStart < 0) runStart = i;
      if ((!on || i === m - 1) && runStart >= 0) {
        const runEnd = on && i === m - 1 ? i : i - 1;
        if (runEnd - runStart >= 1) runs.push({ j, low, high, from: runStart, to: runEnd });
        runStart = -1;
      }
    }
  }
  const baseAlphaNow = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;
  ctx.save();
  try {
    ctx.fillStyle = color;
    if (baseAlpha > 0) {
      ctx.globalAlpha = baseAlphaNow * alpha * baseAlpha;
      ctx.beginPath();
      addInkStrokeSubpath(ctx, stroke);
      ctx.fill('nonzero');
    }
    ctx.globalAlpha = baseAlphaNow * alpha;
    ctx.beginPath();
    for (const run of runs) {
      const first = [];
      const second = [];
      for (let i = run.from; i <= run.to; i += 1) {
        const half = widths[i] * 0.5;
        const nx = normals[i].x * half;
        const ny = normals[i].y * half;
        first.push({ x: center[i].x + nx * run.low, y: center[i].y + ny * run.low });
        second.push({ x: center[i].x + nx * run.high, y: center[i].y + ny * run.high });
      }
      addPolygonSubpath(ctx, first.concat(second.reverse()));
    }
    ctx.fill('nonzero');
  } finally {
    ctx.restore();
  }
  return { ...stroke, runs: runs.length, bristles: k };
}

function isPaint(value) {
  return value !== null && typeof value === 'object' && (typeof value.addColorStop === 'function' || typeof value.setTransform === 'function');
}

/**
 * 填充多边形。支持两种调用形式：
 *   fillPolygon(ctx, points, fill, { stroke, lineWidth, alpha, smooth, rule })
 *   fillPolygon(ctx, points, { fill, stroke, lineWidth, alpha, smooth, rule })
 * fill 可以是 CSS 颜色、Canvas 渐变或图案；smooth 为 true 时先对顶点做 Catmull-Rom 平滑。
 */
export function fillPolygon(ctx, points, fillOrOptions = '#000000', maybeOptions) {
  if (!points || points.length < 3) return false;
  let fill;
  let options;
  if (fillOrOptions === undefined || fillOrOptions === null || typeof fillOrOptions === 'string' || isPaint(fillOrOptions)) {
    fill = fillOrOptions === undefined ? '#000000' : fillOrOptions;
    options = maybeOptions ?? {};
  } else {
    options = fillOrOptions;
    fill = options.fill ?? options.color ?? '#000000';
  }
  const { stroke = null, lineWidth = 1, alpha = 1, smooth = false, rule = 'nonzero', lineJoin = 'round' } = options;
  const baseAlpha = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;
  ctx.save();
  try {
    ctx.globalAlpha = baseAlpha * alpha;
    ctx.beginPath();
    if (smooth) {
      tracePolyline(ctx, sampleCatmullRom(points, 8, true), true);
    } else {
      tracePolyline(ctx, points, true);
    }
    if (fill !== null && fill !== false) {
      ctx.fillStyle = fill;
      ctx.fill(rule);
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = lineJoin;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }
  return true;
}

/**
 * 描边多边形。参数为 { stroke, lineWidth, alpha, smooth, closed, lineJoin, lineCap } 或 (ctx, points, color, width)。
 */
export function strokePolygon(ctx, points, strokeOrOptions = '#111111', maybeLineWidth = 1) {
  if (!points || points.length < 2) return false;
  let options;
  let stroke;
  if (typeof strokeOrOptions === 'string' || isPaint(strokeOrOptions)) {
    stroke = strokeOrOptions;
    options = { lineWidth: maybeLineWidth };
  } else {
    options = strokeOrOptions ?? {};
    stroke = options.stroke ?? options.color ?? '#111111';
  }
  const { lineWidth = 1, alpha = 1, smooth = false, closed = true, lineJoin = 'round', lineCap = 'round' } = options;
  const baseAlpha = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;
  ctx.save();
  try {
    ctx.globalAlpha = baseAlpha * alpha;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = lineJoin;
    ctx.lineCap = lineCap;
    ctx.beginPath();
    if (smooth) tracePolyline(ctx, sampleCatmullRom(points, 8, closed), closed);
    else tracePolyline(ctx, points, closed);
    ctx.stroke();
  } finally {
    ctx.restore();
  }
  return true;
}

/** 多边形/点列的包围盒：{ minX, minY, maxX, maxY, x, y, width, height, cx, cy }。 */
export function polygonBounds(points) {
  if (!points || points.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0, x: 0, y: 0, width: 0, height: 0, cx: 0, cy: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
  };
}

function collectDash(points, closed, from, to) {
  const n = points.length;
  const segmentCount = closed ? n : n - 1;
  const out = [];
  let acc = 0;
  for (let i = 0; i < segmentCount; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const segStart = acc;
    const segEnd = acc + len;
    if (segEnd > from && segStart < to && len > 1e-9) {
      const t0 = Math.max(0, (from - segStart) / len);
      const t1 = Math.min(1, (to - segStart) / len);
      const p0 = { x: a.x + dx * t0, y: a.y + dy * t0 };
      const p1 = { x: a.x + dx * t1, y: a.y + dy * t1 };
      const last = out[out.length - 1];
      if (!last || Math.hypot(last.x - p0.x, last.y - p0.y) > 1e-6) out.push(p0);
      if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 1e-6) out.push(p1);
    }
    acc = segEnd;
  }
  return out;
}

/**
 * 沿折线按虚线节奏切出可见段。options：dash（实线段长，默认 14）、gap（间隔，默认 10）、
 * offset（相位偏移，默认 0）、closed、pattern（自定义交替长度数组，覆盖 dash/gap）。
 * 返回 [{ a, b, points, start, end }]，其中 points 是带中间顶点与精确端点的子折线。
 */
export function dashedSegments(points, options = {}) {
  if (!points || points.length < 2) return [];
  const { dash = 14, gap = 10, offset = 0, closed = false, pattern = null } = options;
  const patternValues = (Array.isArray(pattern) && pattern.length > 0 ? pattern : [dash, gap]).map((v) => Math.max(0, v));
  const cycle = patternValues.reduce((sum, value) => sum + value, 0);
  if (!(cycle > 0)) return [];
  const total = polylineLength(points, closed);
  if (!(total > 0)) return [];
  let patternIndex = 0;
  let offsetLeft = ((offset % cycle) + cycle) % cycle;
  let guard = 0;
  while (guard < patternValues.length * 4) {
    const value = patternValues[patternIndex % patternValues.length];
    if (offsetLeft < value) break;
    offsetLeft -= value;
    patternIndex += 1;
    guard += 1;
  }
  let remaining = patternValues[patternIndex % patternValues.length] - offsetLeft;
  let isOn = patternIndex % 2 === 0;
  const result = [];
  let pos = 0;
  let safety = 0;
  while (pos < total - 1e-9 && safety < 100000) {
    safety += 1;
    if (remaining <= 1e-9) {
      patternIndex += 1;
      isOn = patternIndex % 2 === 0;
      remaining = patternValues[patternIndex % patternValues.length];
      continue;
    }
    const end = Math.min(total, pos + remaining);
    if (isOn && end - pos > 1e-6) {
      const pts = collectDash(points, closed, pos, end);
      if (pts.length >= 2) {
        result.push({ a: pts[0], b: pts[pts.length - 1], points: pts, start: pos, end });
      }
    }
    remaining -= end - pos;
    pos = end;
    if (remaining <= 1e-9) {
      patternIndex += 1;
      isOn = patternIndex % 2 === 0;
      remaining = patternValues[patternIndex % patternValues.length];
    }
  }
  return result;
}
