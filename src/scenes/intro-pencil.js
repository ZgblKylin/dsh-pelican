/**
 * Intro 专用铅笔素描：把共享 pose 逐段重绘为纸上的鹈鹕骑行摹本。
 *
 * 轮廓全部取自 pose 的躯干、颈、头喙、喉囊、双翼、尾羽、双腿与车架轮组；排线、抖动与
 * 轻压收笔只由固定种子决定。look 提供石墨与浅色粉笔两套笔色，供纸面与暗底复用。
 */

import {
  TAU, clamp, smoothstep, hexAlpha, sampleCatmullRom, sampleQuadratic, leafOutline,
  strokeInk, hashSeed, seededRandom, noise1, gearPoints,
} from '../kit/index.js';

/** 石墨：深灰主线、淡灰辅线与暖纸高光。 */
export const PENCIL_GRAPHITE = Object.freeze({
  dark: '#292622',
  mid: '#504a42',
  soft: '#7b7367',
  faint: '#a2998a',
  fill: '#4d473d',
  highlight: '#f8f1de',
});

/** 粉笔：暗底上的暖白线稿（Outro 席间闪过的鹈鹕）。 */
export const PENCIL_CHALK = Object.freeze({
  dark: '#f8efd9',
  mid: '#e4d5b3',
  soft: '#b3a487',
  faint: '#7f7562',
  fill: '#f5ead0',
  highlight: '#2d2b26',
});

/* ------------------------------------------------------------------ *
 * 基础笔迹
 * ------------------------------------------------------------------ */

function tracePath(ctx, points, closed = false) {
  if (!points || points.length === 0) return;
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  if (closed) ctx.closePath();
}

function circlePoints(cx, cy, r, segments = 40, start = 0) {
  const out = new Array(segments);
  for (let i = 0; i < segments; i += 1) {
    const a = start + (i / segments) * TAU;
    out[i] = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  }
  return out;
}

function ellipsePoints(cx, cy, rx, ry, rotation = 0, segments = 30) {
  const out = new Array(segments);
  const c = Math.cos(rotation);
  const s = Math.sin(rotation);
  for (let i = 0; i < segments; i += 1) {
    const a = (i / segments) * TAU;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    out[i] = { x: cx + x * c - y * s, y: cy + x * s + y * c };
  }
  return out;
}

/** 沿法线给折线叠加确定性手抖；点列须已按顺序排好。 */
function jitterPolyline(points, seed, amp, closed = false) {
  if (!(amp > 0) || !points || points.length < 2) return points;
  const n = points.length;
  const sd = hashSeed(seed);
  const phase = (sd % 257) * 0.37;
  const out = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const prev = closed ? points[(i - 1 + n) % n] : points[Math.max(0, i - 1)];
    const next = closed ? points[(i + 1) % n] : points[Math.min(n - 1, i + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    const w = (noise1(i * 0.37 + phase, sd) - 0.5) * 2 * amp + (noise1(i * 0.93 + phase * 0.6, sd + 41) - 0.5) * amp * 0.5;
    out[i] = { x: points[i].x + (-ty / len) * w, y: points[i].y + (tx / len) * w };
  }
  return out;
}

function strokePolyline(ctx, points, options = {}) {
  if (!points || points.length < 2) return;
  const { color = '#292622', alpha = 1, width = 1.5, seed = 1, amp = 0, closed = false } = options;
  if (alpha <= 0.002) return;
  ctx.save();
  try {
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    tracePath(ctx, amp > 0 ? jitterPolyline(points, seed, amp, closed) : points, closed);
    ctx.stroke();
  } finally {
    ctx.restore();
  }
}

/** 变宽带状笔触（起收笔收尖、压力起伏），用于主要轮廓。 */
function inkContour(ctx, look, points, options = {}) {
  if (!points || points.length < 2) return;
  const {
    color = look.dark, alpha = 0.9, width = 4, seed = 1, closed = false, smooth = true,
    per = 4, jitter = 1.0, pressure = 0.32, taperIn = 0.05, taperOut = 0.07, minWidth = 0.25,
  } = options;
  if (alpha <= 0.002) return;
  const src = smooth ? sampleCatmullRom(points, per, closed) : points;
  strokeInk(ctx, src, {
    seed, width, color: hexAlpha(color, alpha), jitter, pressure, pressureFreq: 2.3,
    taperIn, taperOut, minWidth, step: Math.max(4, Math.min(14, width * 2.4)), closed,
  });
}

function fillShape(ctx, look, points, alpha, smooth = true, color = look.fill) {
  if (!(alpha > 0.002) || !points || points.length < 3) return;
  ctx.save();
  try {
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    tracePath(ctx, smooth ? sampleCatmullRom(points, 4, true) : points, true);
    ctx.fill();
  } finally {
    ctx.restore();
  }
}

function boundsOf(points) {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

/** 闭合轮廓内铺平行排线；outline 自动平滑，排线被裁进该轮廓。 */
function hatchShape(ctx, look, outline, options = {}) {
  if (!outline || outline.length < 3) return;
  const {
    alpha = 0.26, angle = -0.62, spacing = 6.5, width = 1.15, seed = 1,
    color = look.mid, smooth = true, jitter = 0.8, phase = 0,
  } = options;
  if (alpha <= 0.002) return;
  const shape = smooth ? sampleCatmullRom(outline, 4, true) : outline;
  const box = boundsOf(shape);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const nx = -dy;
  const ny = dx;
  const corners = [
    { x: box.minX, y: box.minY }, { x: box.maxX, y: box.minY },
    { x: box.maxX, y: box.maxY }, { x: box.minX, y: box.maxY },
  ];
  let cMin = Infinity; let cMax = -Infinity;
  for (const p of corners) {
    const c = p.x * nx + p.y * ny;
    if (c < cMin) cMin = c;
    if (c > cMax) cMax = c;
  }
  const reach = Math.hypot(box.w, box.h) * 1.2 + 24;
  const midX = box.cx; const midY = box.cy;
  const rnd = seededRandom(seed);
  ctx.save();
  try {
    ctx.beginPath();
    tracePath(ctx, shape, true);
    ctx.clip();
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    let index = 0;
    for (let c = cMin - spacing * 0.5 + phase; c < cMax + spacing; c += spacing * (0.9 + rnd() * 0.22)) {
      index += 1;
      const jitterC = (rnd() - 0.5) * jitter;
      const ox = midX + nx * (c - (midX * nx + midY * ny)) + nx * jitterC;
      const oy = midY + ny * (c - (midX * nx + midY * ny)) + ny * jitterC;
      const wob = (rnd() - 0.5) * 0.035;
      const ax = Math.cos(angle + wob) * reach;
      const ay = Math.sin(angle + wob) * reach;
      ctx.lineWidth = width * (0.72 + rnd() * 0.55);
      ctx.beginPath();
      ctx.moveTo(ox - ax, oy - ay);
      ctx.lineTo(ox + ax, oy + ay);
      ctx.stroke();
      if (index > 400) break;
    }
  } finally {
    ctx.restore();
  }
}

/** 双线管件：浅灰体块加两条手抖边线。 */
function tube(ctx, look, points, options = {}) {
  if (!points || points.length < 2) return;
  const {
    width = 8, alpha = 1, seed = 1, closed = false, smooth = false,
    fillAlpha = 0.16, edgeAlpha = 0.82, edgeWidth = 1.7, taper = true,
  } = options;
  if (alpha <= 0.002) return;
  const src = smooth ? sampleCatmullRom(points, 4, closed) : points;
  const n = src.length;
  if (n < 2) return;
  ctx.save();
  try {
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = hexAlpha(look.mid, fillAlpha);
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    tracePath(ctx, src, closed);
    ctx.stroke();
  } finally {
    ctx.restore();
  }
  const half = width * 0.5;
  const left = new Array(n);
  const right = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const prev = closed ? src[(i - 1 + n) % n] : src[Math.max(0, i - 1)];
    const next = closed ? src[(i + 1) % n] : src[Math.min(n - 1, i + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    let w = half;
    if (taper && !closed) {
      const u = i / (n - 1);
      const edge = Math.min(1, Math.min(u, 1 - u) * 5.5 + 0.25);
      w = half * edge;
    }
    left[i] = { x: src[i].x + (-ty / len) * w, y: src[i].y + (tx / len) * w };
    right[i] = { x: src[i].x - (-ty / len) * w, y: src[i].y - (tx / len) * w };
  }
  strokePolyline(ctx, left, { color: look.dark, alpha: alpha * edgeAlpha, width: edgeWidth, seed: seed + 3, amp: 0.45, closed });
  strokePolyline(ctx, right, { color: look.dark, alpha: alpha * edgeAlpha, width: edgeWidth, seed: seed + 19, amp: 0.45, closed });
}

/** 羽毛轮廓：叶形填充、疏排线与中脉。 */
function feather(ctx, look, featherSpec, options = {}) {
  const { alpha = 1, seed = 1, widthScale = 1.5, outlineWidth = 2.6, fillAlpha = 0.1, barb = true, smooth = 1 } = options;
  if (!(alpha > 0.002)) return;
  const { base, control, tip, width } = featherSpec;
  const shape = leafOutline(base, control, tip, width * widthScale, 12);
  fillShape(ctx, look, shape.polygon, alpha * fillAlpha, false);
  if (barb && width * widthScale > 11) {
    hatchShape(ctx, look, shape.polygon, { alpha: alpha * 0.17, angle: 0.72, spacing: 5.2, width: 0.95, seed: seed + 5, color: look.mid, smooth: false });
  }
  inkContour(ctx, look, shape.polygon, { alpha: alpha * 0.86, width: outlineWidth, smooth: false, closed: true, seed: seed + 1, jitter: 0.5, pressure: 0.2 });
  const spine = sampleQuadratic(base, control, tip, 10);
  strokePolyline(ctx, spine, { color: look.dark, alpha: alpha * 0.5, width: 1.15, seed: seed + 7, amp: 0.35 });
}

/* ------------------------------------------------------------------ *
 * 轮组、车架与传动
 * ------------------------------------------------------------------ */

function drawWheelSketch(ctx, look, wheel, seed, alpha) {
  if (alpha <= 0.002) return;
  const cx = wheel.center.x; const cy = wheel.center.y;
  const r = wheel.radius;
  // 外胎：粗圈 + 外缘细线 + 内缘
  inkContour(ctx, look, circlePoints(cx, cy, r - 6.5, 44), { alpha: alpha * 0.86, width: 6.2, smooth: false, closed: true, seed, jitter: 0.8, pressure: 0.24 });
  inkContour(ctx, look, circlePoints(cx, cy, r - 0.7, 44), { alpha: alpha * 0.42, width: 1.5, smooth: false, closed: true, seed: seed + 1, jitter: 0.5, pressure: 0.2 });
  strokePolyline(ctx, circlePoints(cx, cy, r - 12.5, 46), { color: look.mid, alpha: alpha * 0.55, width: 1.5, seed: seed + 2, amp: 0.35, closed: true });
  strokePolyline(ctx, circlePoints(cx, cy, r - 17.5, 46), { color: look.mid, alpha: alpha * 0.42, width: 1.25, seed: seed + 3, amp: 0.35, closed: true });
  // 胎面短排线
  const ticks = 34;
  for (let i = 0; i < ticks; i += 1) {
    const a = (i / ticks) * TAU + 0.11;
    const r0 = r - 11.5;
    const r1 = r - 5.2;
    const skew = (i % 2 === 0 ? 1 : -1) * 0.045;
    strokePolyline(ctx, [
      { x: cx + Math.cos(a) * r0, y: cy + Math.sin(a) * r0 },
      { x: cx + Math.cos(a + skew) * r1, y: cy + Math.sin(a + skew) * r1 },
    ], { color: look.dark, alpha: alpha * (i % 3 === 0 ? 0.4 : 0.26), width: 1.1, seed: seed + 20 + i, amp: 0.2 });
  }
  // 动态弧线：让轮圈在静止纸面上也显得正在转动
  strokePolyline(ctx, circlePoints(cx, cy, r + 3.5, 14, wheel.angle + 0.4).slice(0, 8), { color: look.soft, alpha: alpha * 0.42, width: 1.2, seed: seed + 31, amp: 0.5 });
  // 16 根辐条
  const spokes = wheel.spokes || [];
  for (let i = 0; i < spokes.length; i += 1) {
    const sp = spokes[i];
    const dx = sp.to.x - cx; const dy = sp.to.y - cy;
    const len = Math.hypot(dx, dy) || 1;
    const tipR = r - 18;
    const end = { x: cx + (dx / len) * tipR, y: cy + (dy / len) * tipR };
    strokePolyline(ctx, [sp.from, end], {
      color: look.mid, alpha: alpha * (i % 2 === 0 ? 0.66 : 0.46), width: i % 2 === 0 ? 1.55 : 1.2,
      seed: seed + 50 + i, amp: 0.45,
    });
  }
  // 气门嘴与轮圈珠点
  if (wheel.valve) {
    const vx = wheel.valve.x - cx; const vy = wheel.valve.y - cy;
    const vl = Math.hypot(vx, vy) || 1;
    strokePolyline(ctx, [
      { x: cx + (vx / vl) * (r - 19), y: cy + (vy / vl) * (r - 19) },
      { x: cx + (vx / vl) * (r - 9.5), y: cy + (vy / vl) * (r - 9.5) },
    ], { color: look.dark, alpha: alpha * 0.8, width: 2.2, seed: seed + 91, amp: 0.2 });
  }
  // 花鼓
  fillShape(ctx, look, circlePoints(cx, cy, 12, 18), alpha * 0.24, false);
  inkContour(ctx, look, circlePoints(cx, cy, 12, 20), { alpha: alpha * 0.9, width: 2.8, smooth: false, closed: true, seed: seed + 97, jitter: 0.35, pressure: 0.15 });
  fillShape(ctx, look, circlePoints(cx, cy, 5.2, 12), alpha * 0.8, false);
  strokePolyline(ctx, circlePoints(cx, cy, 16.5, 12, wheel.angle + 0.4).slice(0, 6), { color: look.mid, alpha: alpha * 0.55, width: 1.2, seed: seed + 99, amp: 0.3 });
}

function drawFrameSketch(ctx, look, pose, alpha) {
  const B = pose.bike; const f = B.frame;
  // 后三角
  tube(ctx, look, [f.bb, B.rearHub], { width: 8.5, alpha, seed: 511, smooth: false });
  tube(ctx, look, [f.seatCluster, B.rearHub], { width: 8.5, alpha, seed: 512, smooth: false });
  // 主三角
  tube(ctx, look, [f.seatCluster, f.topTubeFront], { width: 11.5, alpha, seed: 513, smooth: false });
  tube(ctx, look, [f.bb, f.downTubeFront], { width: 11.5, alpha, seed: 514, smooth: false });
  tube(ctx, look, [f.seatCluster, f.bb], { width: 11.5, alpha, seed: 515, smooth: false });
  // 头管、座管、前叉
  tube(ctx, look, [f.headTop, f.headBottom], { width: 14, alpha, seed: 516, smooth: false });
  tube(ctx, look, [f.seatPostTop, f.seatCluster], { width: 7, alpha, seed: 517, smooth: false });
  tube(ctx, look, f.fork.points, { width: 10.5, alpha, seed: 518, smooth: false });
  // 把立与车把
  tube(ctx, look, [f.steerTop, f.stemClamp], { width: 7.5, alpha, seed: 519, smooth: false });
  tube(ctx, look, B.handlebar.points, { width: 8.5, alpha, seed: 520, smooth: true });
  tube(ctx, look, [B.handlebar.gripStart, B.handlebar.gripEnd], { width: 12.5, alpha, seed: 521, smooth: false });
  // 铃铛
  const bell = B.handlebar.bell;
  fillShape(ctx, look, circlePoints(bell.x, bell.y, 8.2, 18), alpha * 0.22, false);
  inkContour(ctx, look, circlePoints(bell.x, bell.y, 8.2, 20), { alpha: alpha * 0.88, width: 2.5, smooth: false, closed: true, seed: 528, jitter: 0.3, pressure: 0.15 });
  fillShape(ctx, look, circlePoints(bell.x, bell.y, 2.8, 10), alpha * 0.8, false);
  strokePolyline(ctx, [bell, { x: bell.x + 8, y: bell.y - 9 }], { color: look.dark, alpha: alpha * 0.7, width: 1.8, seed: 529, amp: 0.3 });
  // 鞍座
  fillShape(ctx, look, B.saddle.outline, alpha * 0.16, true);
  hatchShape(ctx, look, B.saddle.outline, { alpha: alpha * 0.3, angle: -0.15, spacing: 4.2, width: 1.0, seed: 531, color: look.mid });
  inkContour(ctx, look, B.saddle.outline, { alpha: alpha * 0.92, width: 3.4, smooth: true, closed: true, seed: 532, jitter: 0.85, pressure: 0.3 });
  strokePolyline(ctx, [B.saddle.railA, B.saddle.railMid, B.saddle.railB], { color: look.mid, alpha: alpha * 0.65, width: 1.6, seed: 533, amp: 0.4 });
}

function drawDrivetrainSketch(ctx, look, pose, alpha) {
  if (alpha <= 0.002) return;
  const B = pose.bike;
  // 链条：细实线 + 随链节移动的短虚点
  strokePolyline(ctx, B.chain.loop, { color: look.dark, alpha: alpha * 0.6, width: 2.3, seed: 541, amp: 0.35, closed: true });
  ctx.save();
  try {
    ctx.globalAlpha *= alpha * 0.85;
    ctx.strokeStyle = look.mid;
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4.6, 4.2]);
    ctx.lineDashOffset = -(B.chain.travel % 8.8);
    ctx.beginPath();
    tracePath(ctx, B.chain.loop, true);
    ctx.stroke();
  } finally {
    ctx.restore();
  }
  // 牙盘
  const ring = B.chainring;
  const ringPts = gearPoints(ring.center, ring.radius, 30, 4.2, pose.crankAngle);
  strokePolyline(ctx, ringPts, { color: look.dark, alpha: alpha * 0.72, width: 1.8, seed: 551, amp: 0.25, closed: true });
  strokePolyline(ctx, circlePoints(ring.center.x, ring.center.y, 22.5, 30), { color: look.mid, alpha: alpha * 0.62, width: 1.3, seed: 552, amp: 0.3, closed: true });
  for (let i = 0; i < 5; i += 1) {
    const a = pose.crankAngle + (i / 5) * TAU + 0.2;
    strokePolyline(ctx, [ring.center, { x: ring.center.x + Math.cos(a) * 22, y: ring.center.y + Math.sin(a) * 22 }], { color: look.mid, alpha: alpha * 0.55, width: 1.6, seed: 553 + i, amp: 0.3 });
  }
  fillShape(ctx, look, circlePoints(ring.center.x, ring.center.y, 4.6, 10), alpha * 0.74, false);
  // 飞轮
  const cog = B.cog;
  strokePolyline(ctx, gearPoints(cog.center, cog.radius, 14, 2.4, cog.angle), { color: look.dark, alpha: alpha * 0.7, width: 1.6, seed: 557, amp: 0.2, closed: true });
  fillShape(ctx, look, circlePoints(cog.center.x, cog.center.y, 4.4, 10), alpha * 0.7, false);
}

function drawCrankSketch(ctx, look, pose, side, alpha) {
  if (alpha <= 0.002) return;
  const c = pose.bike.crank[side];
  const far = side === 'far';
  const k = far ? 0.55 : 1;
  tube(ctx, look, [c.armStart, c.armEnd], { width: far ? 8.5 : 11, alpha: alpha * k, seed: far ? 561 : 563, smooth: false });
  const pd = c.pedal;
  const rect = [
    { x: pd.center.x - 25, y: pd.center.y - 4.1 }, { x: pd.center.x + 25, y: pd.center.y - 4.1 },
    { x: pd.center.x + 25, y: pd.center.y + 4.1 }, { x: pd.center.x - 25, y: pd.center.y + 4.1 },
  ];
  fillShape(ctx, look, rect, alpha * k * 0.22, false);
  inkContour(ctx, look, rect, { alpha: alpha * k * 0.88, width: 2.5, smooth: false, closed: true, seed: far ? 565 : 567, jitter: 0.45, pressure: 0.18 });
  strokePolyline(ctx, [{ x: pd.center.x - 18, y: pd.center.y }, { x: pd.center.x + 16, y: pd.center.y }], { color: look.mid, alpha: alpha * k * 0.55, width: 1.3, seed: far ? 569 : 571, amp: 0.3 });
  fillShape(ctx, look, circlePoints(c.armEnd.x, c.armEnd.y, far ? 5.6 : 7, 14), alpha * k * 0.35, false);
  strokePolyline(ctx, circlePoints(c.armEnd.x, c.armEnd.y, far ? 5.6 : 7, 16), { color: look.dark, alpha: alpha * k * 0.85, width: 1.8, seed: far ? 573 : 575, amp: 0.25, closed: true });
}

function drawLegSketch(ctx, look, leg, near, seed, alpha) {
  if (alpha <= 0.002) return;
  const k = near ? 1 : 0.54;
  const a = alpha * k;
  const thigh = leg.segments.thigh;
  const shank = leg.segments.shank;
  tube(ctx, look, [thigh.from, thigh.to], { width: near ? 11 : 9, alpha: a, seed: seed + 1, fillAlpha: 0.2 });
  tube(ctx, look, [shank.from, shank.to], { width: near ? 8.6 : 7.2, alpha: a, seed: seed + 11, fillAlpha: 0.2 });
  // 关节
  fillShape(ctx, look, circlePoints(leg.hock.x, leg.hock.y, near ? 6.2 : 5, 14), a * 0.30, false);
  strokePolyline(ctx, circlePoints(leg.hock.x, leg.hock.y, near ? 6.2 : 5, 16), { color: look.dark, alpha: a * 0.8, width: 1.7, seed: seed + 21, amp: 0.25, closed: true });
  // 蹼足
  fillShape(ctx, look, leg.foot.outline, a * 0.16, false);
  hatchShape(ctx, look, leg.foot.outline, { alpha: a * 0.24, angle: 0.5, spacing: 4.2, width: 0.95, seed: seed + 31, color: look.mid, smooth: false });
  inkContour(ctx, look, leg.foot.outline, { alpha: a * 0.86, width: 2.4, smooth: false, closed: true, seed: seed + 35, jitter: 0.4, pressure: 0.16 });
  for (let i = 0; i < leg.foot.toes.length; i += 1) {
    const toe = leg.foot.toes[i];
    strokePolyline(ctx, [toe.base, toe.mid, toe.tip], { color: look.dark, alpha: a * 0.62, width: 1.35, seed: seed + 41 + i, amp: 0.3 });
  }
}

function drawWingSketch(ctx, look, wing, near, seed, alpha) {
  if (alpha <= 0.002) return;
  const k = near ? 1 : 0.52;
  const a = alpha * k;
  fillShape(ctx, look, wing.covertsOutline, a * 0.1, true);
  hatchShape(ctx, look, wing.covertsOutline, { alpha: a * 0.22, angle: -0.55, spacing: near ? 7.2 : 9, width: 1.05, seed: seed + 3, color: look.mid });
  inkContour(ctx, look, wing.covertsOutline, { alpha: a * 0.9, width: near ? 3.8 : 2.8, smooth: true, closed: true, seed: seed + 5, jitter: 1.0, pressure: 0.3 });
  // 翼面覆羽小弧纹
  for (let i = 0; i < 4; i += 1) {
    const x0 = 520 + i * 26;
    const y0 = 446 + i * 6;
    strokePolyline(ctx, [
      { x: x0, y: y0 }, { x: x0 + 15, y: y0 + 15 }, { x: x0 + 38, y: y0 + 22 },
    ], { color: look.mid, alpha: a * 0.38, width: 1.3, seed: seed + 20 + i, amp: 0.6 });
  }
  const primaries = wing.primaries || [];
  for (let i = 0; i < primaries.length; i += 1) {
    feather(ctx, look, primaries[i], { alpha: a * 0.95, seed: seed + 40 + i * 7, widthScale: 1.45, outlineWidth: near ? 2.5 : 1.9, fillAlpha: 0.13 });
  }
}

/* ------------------------------------------------------------------ *
 * 鹈鹕主体
 * ------------------------------------------------------------------ */

function drawTorsoSketch(ctx, look, pose, alpha) {
  if (alpha <= 0.002) return;
  const torso = pose.pelican.torso;
  fillShape(ctx, look, torso.outline, alpha * 0.075, true);
  hatchShape(ctx, look, torso.outline, { alpha: alpha * 0.26, angle: -0.62, spacing: 8.4, width: 1.15, seed: 601, color: look.mid });
  hatchShape(ctx, look, torso.outline, { alpha: alpha * 0.18, angle: 0.42, spacing: 12.5, width: 1.0, seed: 602, color: look.mid });
  // 腹下暗部：沿轮廓内侧叠一排短弧线
  ctx.save();
  try {
    ctx.beginPath();
    tracePath(ctx, sampleCatmullRom(torso.outline, 4, true), true);
    ctx.clip();
    for (let i = 0; i < 9; i += 1) {
      const t = i / 8;
      const bx = 398 + t * 118;
      const by = 508 - Math.sin(t * Math.PI) * 8;
      strokePolyline(ctx, [
        { x: bx, y: by }, { x: bx + 12, y: by + 14 }, { x: bx + 30, y: by + 16 },
      ], { color: look.mid, alpha: alpha * 0.42, width: 1.25, seed: 610 + i, amp: 0.5 });
    }
  } finally {
    ctx.restore();
  }
  inkContour(ctx, look, torso.outline, { alpha: alpha * 0.94, width: 5.0, smooth: true, closed: true, seed: 620, jitter: 1.15, pressure: 0.32 });
  // 肩背一小段复线
  inkContour(ctx, look, torso.outline.slice(0, 6), { alpha: alpha * 0.34, width: 1.9, smooth: true, seed: 621, jitter: 1.4, pressure: 0.25 });
}

function drawNeckSketch(ctx, look, pose, alpha) {
  if (alpha <= 0.002) return;
  const neck = pose.pelican.neck;
  fillShape(ctx, look, neck.outline, alpha * 0.055, true);
  hatchShape(ctx, look, neck.outline, { alpha: alpha * 0.22, angle: 0.98, spacing: 6.4, width: 1.0, seed: 631, color: look.mid });
  // 颈侧短羽纹
  for (let i = 0; i < 5; i += 1) {
    const t = 0.2 + i * 0.14;
    const p = neck.points[Math.round(t * (neck.points.length - 1))];
    strokePolyline(ctx, [
      { x: p.x - 12, y: p.y - 3 }, { x: p.x - 2, y: p.y + 3 }, { x: p.x + 9, y: p.y + 1 },
    ], { color: look.mid, alpha: alpha * 0.38, width: 1.15, seed: 640 + i, amp: 0.45 });
  }
  inkContour(ctx, look, neck.outline, { alpha: alpha * 0.92, width: 4.5, smooth: true, closed: true, seed: 650, jitter: 1.05, pressure: 0.3 });
}

function drawCrestSketch(ctx, look, pose, alpha) {
  if (alpha <= 0.002) return;
  const crest = pose.pelican.crest || [];
  for (let i = 0; i < crest.length; i += 1) {
    feather(ctx, look, crest[i], { alpha: alpha * 0.88, seed: 660 + i * 9, widthScale: 1.42, outlineWidth: 2.2, fillAlpha: 0.16, barb: false });
  }
}

function drawHeadSketch(ctx, look, pose, alpha) {
  if (alpha <= 0.002) return;
  const P = pose.pelican;
  const head = P.head;
  // 头颈斑：以头部椭圆外圈作淡影
  fillShape(ctx, look, ellipsePoints(head.center.x, head.center.y, head.rx + 1.6, head.ry + 1.6, head.angle, 28), alpha * 0.06, false);
  inkContour(ctx, look, ellipsePoints(head.center.x, head.center.y, head.rx + 1.6, head.ry + 1.6, head.angle, 28), { alpha: alpha * 0.92, width: 4.2, smooth: false, closed: true, seed: 671, jitter: 0.8, pressure: 0.28 });
  // 额头几笔排线
  hatchShape(ctx, look, ellipsePoints(head.center.x, head.center.y, head.rx + 1.2, head.ry + 1.2, head.angle, 20), { alpha: alpha * 0.2, angle: 1.15, spacing: 5.2, width: 1.0, seed: 673, color: look.mid, smooth: false });
  // 眼睛：眼眶、虹膜、瞳孔、纸面高光
  const eye = P.eyes.near;
  const ex = eye.center.x; const ey = eye.center.y;
  fillShape(ctx, look, circlePoints(ex, ey, 10.6, 20), alpha * 0.10, false);
  strokePolyline(ctx, circlePoints(ex, ey, 10.6, 24), { color: look.dark, alpha: alpha * 0.86, width: 2.4, seed: 675, amp: 0.35, closed: true });
  strokePolyline(ctx, circlePoints(ex + 0.6, ey + 0.4, 6.6, 20), { color: look.dark, alpha: alpha * 0.55, width: 1.4, seed: 676, amp: 0.3, closed: true });
  fillShape(ctx, look, circlePoints(ex + 1.5, ey + 0.9, 4.4, 14), alpha * 0.82, false);
  fillShape(ctx, look, circlePoints(ex - 1.4, ey - 1.7, 1.9, 8), alpha * 0.95, false, look.highlight);
  // 眉弓与眼下褶
  strokePolyline(ctx, [
    { x: ex - 14, y: ey - 11 }, { x: ex, y: ey - 18 }, { x: ex + 14, y: ey - 12 },
  ], { color: look.dark, alpha: alpha * 0.7, width: 2.0, seed: 677, amp: 0.45 });
  strokePolyline(ctx, [
    { x: ex - 10, y: ey + 13 }, { x: ex + 2, y: ey + 16 }, { x: ex + 12, y: ey + 12 },
  ], { color: look.mid, alpha: alpha * 0.42, width: 1.25, seed: 678, amp: 0.4 });
  // 远侧眼（小）
  const farEye = P.eyes.far;
  if (farEye) {
    strokePolyline(ctx, circlePoints(farEye.center.x, farEye.center.y, 5.4, 14), { color: look.dark, alpha: alpha * 0.55, width: 1.5, seed: 679, amp: 0.25, closed: true });
  }
}

function drawBeakSketch(ctx, look, pose, alpha) {
  if (alpha <= 0.002) return;
  const P = pose.pelican;
  const pouch = P.pouch;
  // 喉囊：淡淡的水囊底 + 细密交叉排线
  fillShape(ctx, look, pouch.outline, alpha * 0.065, true);
  hatchShape(ctx, look, pouch.outline, { alpha: alpha * 0.2, angle: -0.42, spacing: 6.6, width: 1.0, seed: 681, color: look.mid });
  hatchShape(ctx, look, pouch.outline, { alpha: alpha * 0.13, angle: 0.66, spacing: 10.5, width: 0.95, seed: 682, color: look.mid });
  inkContour(ctx, look, pouch.outline, { alpha: alpha * 0.9, width: 4.1, smooth: true, closed: true, seed: 683, jitter: 0.95, pressure: 0.28 });
  // 喉囊内的一道结构弧线
  strokePolyline(ctx, [
    { x: pouch.base.x + 36, y: pouch.base.y + 20 }, { x: pouch.bottom.x - 14, y: pouch.bottom.y - 12 }, { x: pouch.tip.x - 10, y: pouch.tip.y + 8 },
  ], { color: look.mid, alpha: alpha * 0.42, width: 1.3, seed: 685, amp: 0.9 });
  // 下喙
  const lower = P.lowerBeak;
  fillShape(ctx, look, lower.outline, alpha * 0.14, false);
  inkContour(ctx, look, lower.outline, { alpha: alpha * 0.86, width: 2.9, smooth: false, closed: true, seed: 691, jitter: 0.55, pressure: 0.2 });
  // 上喙
  const upper = P.upperBeak;
  fillShape(ctx, look, upper.outline, alpha * 0.075, false);
  hatchShape(ctx, look, upper.outline, { alpha: alpha * 0.25, angle: 0.32, spacing: 4.4, width: 0.95, seed: 693, color: look.mid, smooth: false });
  inkContour(ctx, look, upper.outline, { alpha: alpha * 0.94, width: 4.0, smooth: false, closed: true, seed: 695, jitter: 0.7, pressure: 0.28 });
  inkContour(ctx, look, upper.ridge, { alpha: alpha * 0.62, width: 1.9, smooth: true, closed: false, seed: 696, jitter: 0.7, pressure: 0.2 });
  // 鼻孔
  const nos = P.beak.nostril;
  ctx.save();
  try {
    ctx.translate(nos.x, nos.y);
    ctx.rotate(nos.angle || 0);
    ctx.beginPath();
    ctx.ellipse(0, 0, nos.rx * 0.86, nos.ry * 1.25, 0, 0, TAU);
    ctx.fillStyle = hexAlpha(look.dark, alpha * 0.78);
    ctx.fill();
  } finally {
    ctx.restore();
  }
  // 喙尖钩
  fillShape(ctx, look, circlePoints(upper.hookTip.x - 1.5, upper.hookTip.y - 2, 3.6, 12), alpha * 0.78, false);
  // 喙上细纹
  for (let i = 0; i < 3; i += 1) {
    const base = upper.ridge[1 + i];
    strokePolyline(ctx, [
      { x: base.x + 8, y: base.y + 10 }, { x: base.x + 36, y: base.y + 16 + i * 3 },
    ], { color: look.mid, alpha: alpha * 0.35, width: 1.15, seed: 697 + i, amp: 0.5 });
  }
}

function drawTailSketch(ctx, look, pose, alpha) {
  if (alpha <= 0.002) return;
  const feathers = pose.pelican.tailFeathers || [];
  for (let i = 0; i < feathers.length; i += 1) {
    feather(ctx, look, feathers[i], { alpha: alpha * 0.93, seed: 720 + i * 11, widthScale: 1.5, outlineWidth: 2.5, fillAlpha: 0.12 });
  }
}

/* ------------------------------------------------------------------ *
 * 入口与构造辅助线
 * ------------------------------------------------------------------ */

/**
 * 绘制铅笔鹈鹕与自行车。
 * options：look（PENCIL_GRAPHITE | PENCIL_CHALK）、alpha（整体透明度）、reveal（0–1 分阶段显影）、
 * time（秒，仅用于轮圈与地面动势线的相位）。
 */
export function drawPencilPelican(ctx, pose, options = {}) {
  if (!ctx || typeof ctx.beginPath !== 'function') throw new TypeError('drawPencilPelican 需要 CanvasRenderingContext2D');
  if (!pose || !pose.pelican || !pose.bike) throw new TypeError('drawPencilPelican 需要包含 pelican 与 bike 的 pose');
  const { look = PENCIL_GRAPHITE, alpha = 1, reveal = 1, time = 0 } = options;
  if (!(alpha > 0.002)) return;
  const rv = clamp(reveal, 0, 1);
  const gate = (from, to) => (rv >= 1 ? 1 : smoothstep(from, to, rv));
  ctx.save();
  try {
    ctx.globalAlpha *= alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 地面影线
    const ga = gate(0, 0.08);
    if (ga > 0.002) {
      const gy = pose.groundY;
      ctx.save();
      try {
        ctx.beginPath();
        ctx.ellipse(500, gy + 9, 262, 15, 0, 0, TAU);
        ctx.clip();
        for (let i = 0; i < 15; i += 1) {
          const y = gy - 4 + i * 1.65;
          strokePolyline(ctx, [{ x: 250 - i * 3, y }, { x: 500, y: y + 1.5 }, { x: 760 + i * 3, y }], {
            color: look.mid, alpha: ga * (0.28 - i * 0.012), width: 1.2, seed: 800 + i, amp: 0.7,
          });
        }
        if (time > 0) {
          const rnd = seededRandom(830);
          for (let i = 0; i < 6; i += 1) {
            const base = rnd();
            const y = gy + 2 + rnd() * 10;
            const speed = 90 + rnd() * 60;
            const x = 150 + ((base * 640 - time * speed) % 640 + 640) % 640;
            const len = 14 + rnd() * 16;
            strokePolyline(ctx, [{ x, y }, { x: x + len, y: y + 0.5 }], { color: look.mid, alpha: ga * 0.25, width: 1.1, seed: 840 + i, amp: 0.3 });
          }
        }
      } finally {
        ctx.restore();
      }
    }
    const aCrankFar = gate(0.24, 0.36);
    if (aCrankFar > 0.002) drawCrankSketch(ctx, look, pose, 'far', aCrankFar);
    const aLegFar = gate(0.25, 0.4);
    if (aLegFar > 0.002) drawLegSketch(ctx, look, pose.pelican.legs.far, false, 900, aLegFar);
    const aWheels = gate(0.04, 0.24);
    if (aWheels > 0.002) {
      drawWheelSketch(ctx, look, pose.bike.rearWheel, 1001, aWheels);
      drawWheelSketch(ctx, look, pose.bike.frontWheel, 1051, aWheels);
    }
    const aFrame = gate(0.16, 0.4);
    if (aFrame > 0.002) drawFrameSketch(ctx, look, pose, aFrame);
    const aDrive = gate(0.3, 0.46);
    if (aDrive > 0.002) drawDrivetrainSketch(ctx, look, pose, aDrive);
    const aCrankNear = gate(0.38, 0.5);
    if (aCrankNear > 0.002) drawCrankSketch(ctx, look, pose, 'near', aCrankNear);
    const aLegNear = gate(0.4, 0.56);
    if (aLegNear > 0.002) drawLegSketch(ctx, look, pose.pelican.legs.near, true, 920, aLegNear);
    const aWingFar = gate(0.3, 0.48);
    if (aWingFar > 0.002) drawWingSketch(ctx, look, pose.pelican.wings.far, false, 950, aWingFar);
    const aTail = gate(0.42, 0.6);
    if (aTail > 0.002) drawTailSketch(ctx, look, pose, aTail);
    const aTorso = gate(0.48, 0.66);
    if (aTorso > 0.002) drawTorsoSketch(ctx, look, pose, aTorso);
    const aWingNear = gate(0.54, 0.72);
    if (aWingNear > 0.002) drawWingSketch(ctx, look, pose.pelican.wings.near, true, 980, aWingNear);
    const aNeck = gate(0.6, 0.73);
    if (aNeck > 0.002) drawNeckSketch(ctx, look, pose, aNeck);
    const aCrest = gate(0.67, 0.78);
    if (aCrest > 0.002) drawCrestSketch(ctx, look, pose, aCrest);
    const aHead = gate(0.69, 0.81);
    if (aHead > 0.002) drawHeadSketch(ctx, look, pose, aHead);
    const aBeak = gate(0.73, 0.93);
    if (aBeak > 0.002) drawBeakSketch(ctx, look, pose, aBeak);
  } finally {
    ctx.restore();
  }
}

/**
 * 制图辅助线：地面基准、双轮构造圆、轮心十字、轴距尺寸线与中轴铅垂线。
 * 主图与角上的摹本小图共用同一套几何，随 pose 移动。
 */
export function drawStudyGuides(ctx, pose, look = PENCIL_GRAPHITE, options = {}) {
  if (!ctx || !pose || !pose.bike) return;
  const { alpha = 0.4, width = 1.15 } = options;
  if (!(alpha > 0.002)) return;
  const B = pose.bike;
  const gy = pose.groundY;
  const rear = B.rearWheel.center; const front = B.frontWheel.center;
  ctx.save();
  try {
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = look.soft;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    // 地面基准：实线加间断短划
    ctx.save();
    ctx.setLineDash([10, 6]);
    ctx.beginPath(); ctx.moveTo(110, gy); ctx.lineTo(965, gy); ctx.stroke();
    ctx.setLineDash([]);
    for (const c of [B.rearWheel.contact, B.frontWheel.contact]) {
      ctx.beginPath(); ctx.moveTo(c.x - 14, gy); ctx.lineTo(c.x + 14, gy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c.x, gy - 7); ctx.lineTo(c.x, gy + 7); ctx.stroke();
    }
    ctx.restore();
    // 中轴铅垂线
    ctx.save();
    ctx.setLineDash([3, 7]);
    ctx.strokeStyle = look.faint;
    ctx.beginPath(); ctx.moveTo(500, 168); ctx.lineTo(500, gy + 24); ctx.stroke();
    ctx.restore();
    // 轮心十字与构造圆
    for (const hub of [rear, front]) {
      ctx.save();
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle = look.soft;
      ctx.beginPath(); ctx.arc(hub.x, hub.y, B.wheelRadius, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(hub.x - 20, hub.y); ctx.lineTo(hub.x + 20, hub.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(hub.x, hub.y - 20); ctx.lineTo(hub.x, hub.y + 20); ctx.stroke();
      ctx.restore();
    }
    // 轴距尺寸线
    const dimY = gy + 29;
    ctx.beginPath(); ctx.moveTo(rear.x, dimY); ctx.lineTo(front.x, dimY); ctx.stroke();
    for (const x of [rear.x, front.x]) {
      ctx.beginPath(); ctx.moveTo(x, dimY - 7); ctx.lineTo(x, dimY + 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, dimY); ctx.lineTo(x + (x === rear.x ? 9 : -9), dimY - 4); ctx.stroke();
    }
    // 扶正铅垂线（车架中心）
    ctx.save();
    ctx.setLineDash([2, 6]);
    ctx.strokeStyle = look.faint;
    ctx.beginPath(); ctx.moveTo(B.frame.bb.x, B.frame.bb.y - 130); ctx.lineTo(B.frame.bb.x, gy + 18); ctx.stroke();
    ctx.restore();
  } finally {
    ctx.restore();
  }
}

/** 轮后速度排线：几道短弧，相位随时间缓慢前移。 */
export function drawSpeedHatching(ctx, look, pose, time, alpha = 0.3) {
  if (!(alpha > 0.002)) return;
  const rnd = seededRandom('intro-speed-hatching');
  ctx.save();
  try {
    for (let i = 0; i < 7; i += 1) {
      const baseY = 600 + i * 31 + rnd() * 10;
      const len = 34 + rnd() * 44;
      const baseX = 255 - i * 5 + rnd() * 26;
      const phase = (time * (0.55 + rnd() * 0.25) + rnd()) % 1;
      const x = baseX - phase * 26;
      strokePolyline(ctx, [{ x, y: baseY }, { x: x - len * 0.55, y: baseY - 3 }, { x: x - len, y: baseY - 1 }], {
        color: look.mid, alpha: alpha * (0.35 + rnd() * 0.65) * (1 - phase * 0.55), width: 1.25, seed: 2000 + i, amp: 0.7,
      });
    }
  } finally {
    ctx.restore();
  }
}
