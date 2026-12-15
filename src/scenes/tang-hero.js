/**
 * 唐代白描 · 主角重绘（兰叶描 / 高古游丝描，纯墨线 + 留白）
 * 完全由 env.pose 的关节点与轮廓驱动：车轮辐条、车架、曲柄踏板、双腿 IK、
 * 蓬松羽翼、长喙喉囊，以及随动势翻飞的车身长飘带与轮边卷云墨韵。
 */

import {
  TAU, clamp, gearPoints, hash2, lerp, leafOutline, quadraticPoint, sampleCatmullRom, tracePolyline,
} from '../kit/index.js';
import { capsulePolygon, along } from '../rig/draw-utils.js';
import {
  TANG, brushStroke, circlePts, ellipsePts, inkLeaf, inkLine, inkShape,
} from './tang-ink.js';

function pathOf(ctx, pts, closed = false) {
  ctx.beginPath(); tracePolyline(ctx, pts, closed);
}

function inkedDisc(ctx, x, y, r, fill, stroke, width, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = fill;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.stroke(); }
  ctx.restore();
}

function inkRing(ctx, x, y, r, o = {}) {
  const { width = 2.4, color = TANG.ink, alpha = 1 } = o;
  inkLine(ctx, circlePts(x, y, r, 44), { closed: true, width, color, alpha, perSegment: 1, smooth: false });
}

function quadGuide(a, b, c) { return (tt) => quadraticPoint(a, b, c, tt); }

function torsoPoint(torso, u, v) {
  const ca = Math.cos(torso.angle); const sa = Math.sin(torso.angle);
  return {
    x: torso.center.x + u * torso.rx * ca - v * torso.ry * sa,
    y: torso.center.y + u * torso.rx * sa + v * torso.ry * ca,
  };
}

// ---------------------------------------------------------------------------
// 轮边卷云墨韵
// ---------------------------------------------------------------------------
function inkCurl(ctx, x, y, size, rot, alpha, dir = 1, o = {}) {
  const { color = TANG.inkMid, widthScale = 1, turns = 1.55 } = o;
  if (alpha <= 0.015 || size <= 1.2) return;
  const pts = [];
  const n = 22;
  for (let i = 0; i <= n; i += 1) {
    const k = i / n;
    const ang = rot + dir * k * turns * TAU;
    const r = size * (1 - 0.86 * k);
    pts.push({ x: x + Math.cos(ang) * r, y: y + Math.sin(ang) * r });
  }
  brushStroke(ctx, pts, { width: Math.max(1.7, size * 0.2) * widthScale, color, alpha, min: 0.14, power: 0.6, perSegment: 2, smooth: false });
  // 尾痕
  const a0 = rot - dir * 0.9;
  const tail = [];
  for (let i = 0; i <= 5; i += 1) {
    const k = i / 5;
    tail.push({ x: x + Math.cos(a0 + dir * k * 0.5) * size * (1.15 + 0.9 * k), y: y + Math.sin(a0 + dir * k * 0.5) * size * (1.15 + 0.9 * k) });
  }
  brushStroke(ctx, tail, { width: Math.max(1.5, size * 0.17) * widthScale, color, alpha: alpha * 0.8, min: 0.08, power: 0.7, perSegment: 4 });
}

function drawWheelCurls(ctx, pose, t, local) {
  const rear = pose.bike.rearWheel.contact;
  const front = pose.bike.frontWheel.contact;
  // 后轮卷起的云气（循环向上后方飘散）
  for (let i = 0; i < 7; i += 1) {
    const p = ((local * 0.5 + i / 7) % 1 + 1) % 1;
    const ex = rear.x - 24 - p * 235 - (i % 2) * 14;
    const ey = 833 - p * 128 + Math.sin(i * 2.1 + p * 3.4) * 9;
    const size = 9 + 21 * Math.sin(Math.PI * Math.min(1, p * 1.04));
    const alpha = 0.6 * Math.pow(Math.sin(Math.PI * p), 0.85);
    inkCurl(ctx, ex, ey, size, 0.5 + i * 0.9, alpha, i % 2 === 0 ? 1 : -1, { color: i % 3 === 0 ? TANG.inkMid : TANG.inkLight });
  }
  // 前轮的小云团
  for (let i = 0; i < 4; i += 1) {
    const p = ((local * 0.62 + i / 4 + 0.18) % 1 + 1) % 1;
    const ex = front.x - 16 - p * 160;
    const ey = 833 - p * 86 + Math.sin(i * 1.9 + p * 2.8) * 7;
    const size = 7 + 15 * Math.sin(Math.PI * Math.min(1, p * 1.05));
    const alpha = 0.46 * Math.pow(Math.sin(Math.PI * p), 0.85);
    inkCurl(ctx, ex, ey, size, 1.1 + i * 1.3, alpha, i % 2 === 0 ? -1 : 1, { color: TANG.inkLight });
  }
  // 墨点飞屑
  for (let i = 0; i < 12; i += 1) {
    const p = ((local * 0.8 + i * 0.137) % 1 + 1) % 1;
    const x = rear.x - 22 - p * 200 + Math.sin(i * 3.7) * 16;
    const y = 835 - p * 128 + Math.cos(i * 2.3) * 12;
    inkedDisc(ctx, x, y, 1.3 + (i % 3) * 0.9, TANG.inkMid, null, 0, 0.55 * (1 - p) * Math.sin(Math.PI * Math.min(1, p * 4)));
  }
  // 身后游丝风线
  const kick = Math.sin(t * 6.8) * 3.5;
  const wisps = [
    { x: 305, y: 420, len: 120, lift: -12, a: 0.36, w: 3.6 },
    { x: 280, y: 478, len: 150, lift: -6, a: 0.3, w: 3.0 },
    { x: 292, y: 602, len: 136, lift: 8, a: 0.28, w: 3.2 },
    { x: 240, y: 650, len: 96, lift: 10, a: 0.22, w: 2.6 },
  ];
  for (let i = 0; i < wisps.length; i += 1) {
    const w = wisps[i];
    const ox = kick * (i % 2 === 0 ? 1 : -0.8) + Math.sin(t * 4.6 + i * 1.3) * 4;
    const x1 = w.x - w.len + ox; const x2 = w.x + ox;
    brushStroke(ctx, [
      { x: x1, y: w.y + 3 }, { x: x1 + (x2 - x1) * 0.42, y: w.y + w.lift * 0.8 }, { x: x2, y: w.y },
    ], { width: w.w, color: TANG.inkLight, alpha: w.a, min: 0.06, power: 0.85, perSegment: 8 });
  }
}

// ---------------------------------------------------------------------------
// 车身长飘带（天衣飞扬）
// ---------------------------------------------------------------------------
function ribbonGeometry(base, o, t) {
  const { len, lift, amp, waveK, speed, phase, width, droop = 0, n = 36 } = o;
  const center = [];
  for (let i = 0; i <= n; i += 1) {
    const s = i / n;
    const x = base.x - len * s * (0.95 + 0.05 * Math.cos(s * 4 + phase));
    const wave = amp * Math.pow(s, 0.82) * Math.sin(s * waveK - t * speed + phase);
    const y = base.y - lift * Math.sin(Math.PI * Math.min(1, s * 1.15)) * (1 - 0.22 * s) - wave + droop * s * s;
    center.push({ x, y });
  }
  const left = []; const right = [];
  for (let i = 0; i < center.length; i += 1) {
    const p = center[i];
    const prev = center[Math.max(0, i - 1)]; const next = center[Math.min(center.length - 1, i + 1)];
    let tx = next.x - prev.x; let ty = next.y - prev.y; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = -ty; const ny = tx;
    const s = i / (center.length - 1);
    const w = width * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.68)), 0.62) * (0.9 + 0.1 * Math.sin(s * 26 - t * 2.2));
    left.push({ x: p.x + nx * w * 0.5, y: p.y + ny * w * 0.5 });
    right.push({ x: p.x - nx * w * 0.5, y: p.y - ny * w * 0.5 });
  }
  return { center, left, right };
}

function drawRibbon(ctx, geo, o) {
  const { washColor, washAlpha = 0.2, edgeColor = TANG.inkMid, edgeAlpha = 0.78, lineWidth = 2.2, foldAlpha = 0.34 } = o;
  ctx.save();
  ctx.globalAlpha *= washAlpha; ctx.fillStyle = washColor;
  ctx.beginPath(); tracePolyline(ctx, geo.left, false);
  for (let i = geo.right.length - 1; i >= 0; i -= 1) ctx.lineTo(geo.right[i].x, geo.right[i].y);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // 两条边线（兰叶描提按）
  brushStroke(ctx, geo.left.slice(1, -1), { width: lineWidth, color: edgeColor, alpha: edgeAlpha, min: 0.34, power: 0.5, perSegment: 3, skew: 0.35 });
  brushStroke(ctx, geo.right.slice(1, -1), { width: lineWidth * 0.92, color: edgeColor, alpha: edgeAlpha * 0.9, min: 0.34, power: 0.5, perSegment: 3, skew: -0.1 });
  // 中褶细线
  const fold = [];
  for (let i = 2; i < geo.center.length - 2; i += 1) fold.push({ x: lerp(geo.center[i].x, geo.left[i].x, 0.46), y: lerp(geo.center[i].y, geo.left[i].y, 0.46) });
  inkLine(ctx, fold, { width: 1.05, color: edgeColor, alpha: edgeAlpha * foldAlpha, smooth: true, perSegment: 3 });
}

function drawRibbons(ctx, pose, t) {
  const saddle = pose.bike.saddle;
  const base = saddle.tail;
  // 主飘带：青绿染，高扬后曳
  const r1 = ribbonGeometry({ x: base.x + 4, y: base.y - 4 }, {
    len: 585, lift: 202, amp: 31, waveK: 5.3, speed: 3.3, phase: 0.35, width: 29, droop: 10,
  }, t);
  drawRibbon(ctx, r1, { washColor: TANG.azure, washAlpha: 0.3, edgeColor: TANG.ink, edgeAlpha: 0.82, lineWidth: 2.7 });
  // 次飘带：朱砂染，略低而急
  const r2 = ribbonGeometry({ x: base.x + 2, y: base.y + 7 }, {
    len: 486, lift: 116, amp: 40, waveK: 6.2, speed: 4.0, phase: 2.15, width: 21, droop: 14,
  }, t);
  drawRibbon(ctx, r2, { washColor: TANG.cinnabar, washAlpha: 0.28, edgeColor: TANG.ink, edgeAlpha: 0.78, lineWidth: 2.4 });
  // 短飘带：从座管束带出发
  const r3 = ribbonGeometry({ x: 430, y: 606 + pose.bob }, {
    len: 372, lift: 68, amp: 25, waveK: 5.6, speed: 3.5, phase: 1.15, width: 15, droop: 10,
  }, t);
  drawRibbon(ctx, r3, { washColor: TANG.azure, washAlpha: 0.19, edgeColor: TANG.inkMid, edgeAlpha: 0.74, lineWidth: 2.1 });
  // 结带小环结
  inkShape(ctx, ellipsePts(base.x + 3, base.y, 11, 6.5, -0.25, 16), { fill: TANG.azure, alpha: 0.82, smooth: false });
  inkLine(ctx, ellipsePts(base.x + 3, base.y, 11, 6.5, -0.25, 24), { closed: true, width: 2.0, color: TANG.ink, alpha: 0.9, smooth: false });
  inkLeaf(ctx, base.x - 10, base.y - 2, 26, 6.5, -2.52, { color: TANG.azure, alpha: 0.62 });
  inkLeaf(ctx, base.x - 9, base.y + 4, 22, 5.5, 2.65, { color: TANG.cinnabar, alpha: 0.55 });
}

// ---------------------------------------------------------------------------
// 车轮
// ---------------------------------------------------------------------------
function drawWheelTang(ctx, w, seed) {
  const c = w.center; const R = w.radius;
  // 外胎：兰叶描圆环（粗细相间），内圈游丝
  brushStroke(ctx, circlePts(c.x, c.y, R - 4, 64), { closed: true, width: 6.6, color: TANG.ink, alpha: 0.96, min: 0.52, pressureTurns: 2.0, pressurePhase: seed + 0.4, perSegment: 1, smooth: false });
  inkLine(ctx, circlePts(c.x, c.y, R - 11.5, 64), { closed: true, width: 1.6, color: TANG.inkMid, alpha: 0.8, perSegment: 1, smooth: false });
  inkLine(ctx, circlePts(c.x, c.y, w.rimRadius - 1.2, 64), { closed: true, width: 2.0, color: TANG.ink, alpha: 0.85, perSegment: 1, smooth: false });
  // 胎面短纹（随轮转）
  for (let i = 0; i < 30; i += 1) {
    const a = w.angle + (i / 30) * TAU;
    inkLine(ctx, [
      { x: c.x + Math.cos(a) * (R - 7.4), y: c.y + Math.sin(a) * (R - 7.4) },
      { x: c.x + Math.cos(a) * (R - 0.8), y: c.y + Math.sin(a) * (R - 0.8) },
    ], { width: 1.5, color: TANG.inkMid, alpha: 0.55 });
  }
  // 16 根游丝辐条
  for (let i = 0; i < w.spokes.length; i += 1) {
    const sp = w.spokes[i];
    brushStroke(ctx, [sp.from, sp.to], { width: i % 2 === 0 ? 1.9 : 1.55, color: TANG.inkMid, alpha: 0.86, min: 0.42, power: 0.55, perSegment: 3 });
  }
  // 轮毂
  inkedDisc(ctx, c.x, c.y, w.hubRadius, TANG.heroFill, TANG.ink, 3.0);
  inkRing(ctx, c.x, c.y, 5.6, { width: 1.6, color: TANG.inkMid, alpha: 0.9 });
  inkedDisc(ctx, c.x, c.y + 0.5, 2.4, TANG.ink, null, 0, 0.95);
  // 气嘴与珠点
  const vdx = c.x - w.valve.x; const vdy = c.y - w.valve.y; const vl = Math.hypot(vdx, vdy) || 1;
  inkLine(ctx, [w.valve, { x: w.valve.x + (vdx / vl) * 11, y: w.valve.y + (vdy / vl) * 11 }], { width: 2.2, color: TANG.ink, alpha: 0.9 });
  inkedDisc(ctx, w.bead.x, w.bead.y, 3.4, TANG.ink, null, 0, 0.85);
}

// ---------------------------------------------------------------------------
// 曲柄踏板 / 传动
// ---------------------------------------------------------------------------
function drawPedalTang(ctx, pedal, far, seed) {
  const col = far ? TANG.inkLight : TANG.ink;
  const alpha = far ? 0.66 : 0.96;
  const x0 = pedal.left.x; const w = pedal.right.x - x0; const y0 = pedal.center.y - pedal.halfThickness; const h = pedal.thickness;
  inkShape(ctx, [{ x: x0 + 3, y: y0 }, { x: x0 + w - 3, y: y0 }, { x: x0 + w, y: y0 + 3 }, { x: x0 + w, y: y0 + h - 3 }, { x: x0 + w - 3, y: y0 + h }, { x: x0 + 3, y: y0 + h }, { x: x0, y: y0 + h - 3 }, { x: x0, y: y0 + 3 }], { fill: TANG.heroFill, stroke: null, smooth: false, alpha });
  brushStroke(ctx, circlePts(x0 + w / 2, pedal.center.y, Math.max(8, w / 2), 18), { closed: false, width: 3.0, color: col, alpha });
  for (let i = 0; i < 4; i += 1) {
    inkLine(ctx, [{ x: x0 + 10 + i * 8, y: y0 + 1.8 }, { x: x0 + 10 + i * 8, y: y0 + h - 1.8 }], { width: 1.4, color: col, alpha: alpha * 0.7 });
  }
  inkedDisc(ctx, pedal.center.x, pedal.center.y, 2.6, col, null, 0, alpha);
}

function drawCrankTang(ctx, crank, far) {
  const col = far ? TANG.inkLight : TANG.ink;
  const alpha = far ? 0.66 : 0.97;
  const a = crank.armStart; const b = crank.center;
  brushStroke(ctx, [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, b], { width: far ? 5.2 : 6.8, color: col, alpha, min: 0.5, power: 0.4, perSegment: 4 });
  inkedDisc(ctx, a.x, a.y, 8.6, TANG.heroFill, col, far ? 2.4 : 3.0, alpha);
  inkRing(ctx, a.x, a.y, 3.4, { width: 1.7, color: col, alpha: alpha * 0.9 });
  drawPedalTang(ctx, crank.pedal, far);
}

function drawDrivetrainTang(ctx, pose, t) {
  const { chainring, cog, chain } = pose.bike;
  // 飞轮
  inkRing(ctx, cog.center.x, cog.center.y, cog.radius - 2.4, { width: 2.0, color: TANG.ink, alpha: 0.9 });
  for (let i = 0; i < 16; i += 1) {
    const a = cog.angle + (i / 16) * TAU;
    inkLine(ctx, [
      { x: cog.center.x + Math.cos(a) * (cog.radius - 2.2), y: cog.center.y + Math.sin(a) * (cog.radius - 2.2) },
      { x: cog.center.x + Math.cos(a) * (cog.radius + cog.toothDepth + 0.8), y: cog.center.y + Math.sin(a) * (cog.radius + cog.toothDepth + 0.8) },
    ], { width: 1.5, color: TANG.inkMid, alpha: 0.8 });
  }
  // 牙盘：齿 + 外环 + 五瓣花孔
  for (let i = 0; i < 34; i += 1) {
    const a = chainring.angle + (i / 34) * TAU;
    inkLine(ctx, [
      { x: chainring.center.x + Math.cos(a) * (chainring.radius - 1.2), y: chainring.center.y + Math.sin(a) * (chainring.radius - 1.2) },
      { x: chainring.center.x + Math.cos(a) * (chainring.radius + chainring.toothDepth + 0.8), y: chainring.center.y + Math.sin(a) * (chainring.radius + chainring.toothDepth + 0.8) },
    ], { width: 1.55, color: TANG.ink, alpha: 0.9 });
  }
  inkRing(ctx, chainring.center.x, chainring.center.y, chainring.radius - 2.2, { width: 2.4, color: TANG.ink, alpha: 0.95 });
  inkRing(ctx, chainring.center.x, chainring.center.y, 23.4, { width: 1.5, color: TANG.inkMid, alpha: 0.85 });
  for (let i = 0; i < 5; i += 1) {
    const a = chainring.angle + (i + 0.5) * (TAU / 5);
    const hx = chainring.center.x + Math.cos(a) * 14.6;
    const hy = chainring.center.y + Math.sin(a) * 14.6;
    inkShape(ctx, ellipsePts(hx, hy, 4.6, 3.4, a + 0.9, 14), { fill: TANG.inkMid, alpha: 0.75, smooth: false, stroke: TANG.ink, lineWidth: 1.2 });
  }
  // 链条：游丝环 + 链节暗点
  inkLine(ctx, chain.loop, { closed: true, width: 2.8, color: TANG.ink, alpha: 0.82, perSegment: 1, smooth: false });
  ctx.save(); ctx.strokeStyle = TANG.inkMid; ctx.lineWidth = 1.9; ctx.lineCap = 'round';
  ctx.setLineDash([2.2, 5.4]); ctx.lineDashOffset = ((chain.travel % 7.6) + 7.6) % 7.6;
  pathOf(ctx, chain.loop, true); ctx.stroke(); ctx.restore();
}

// ---------------------------------------------------------------------------
// 自行车
// ---------------------------------------------------------------------------
function drawBikeTang(ctx, pose) {
  const f = pose.bike.frame; const s = pose.bike.saddle; const hb = pose.bike.handlebar;
  // 远侧前叉片
  brushStroke(ctx, [{ x: f.fork.crown.x - 3, y: f.fork.crown.y + 1 }, { x: f.fork.points[5].x - 6, y: f.fork.points[5].y + 1 }, { x: f.fork.points[10].x - 5, y: f.fork.points[10].y + 0.5 }, { x: f.fork.hub.x - 4, y: f.fork.hub.y + 1 }], { width: 4.6, color: TANG.inkLight, alpha: 0.5, min: 0.3, power: 0.5, perSegment: 5 });
  // 车架管（兰叶描）
  const tubes = [
    { pts: [f.chainStay.front, f.chainStay.rear], width: 5.0, min: 0.46 },
    { pts: [f.seatStay.front, f.seatStay.rear], width: 4.2, min: 0.44 },
    { pts: [f.seatTube.bottom, f.seatTube.top], width: 6.8, min: 0.48 },
    { pts: [f.topTube.rear, f.topTube.front], width: 6.4, min: 0.5 },
    { pts: [f.downTube.rear, f.downTube.front], width: 7.8, min: 0.5 },
    { pts: [f.headTube.top, f.headTube.bottom], width: 9.4, min: 0.56 },
    { pts: f.fork.points, width: 6.0, min: 0.42 },
  ];
  for (let i = 0; i < tubes.length; i += 1) {
    const tb = tubes[i];
    brushStroke(ctx, tb.pts, { width: tb.width, color: TANG.ink, alpha: 0.96, min: tb.min, power: 0.34, pressurePhase: i * 0.7, perSegment: 6 });
  }
  // 管接点：墨结小圈
  for (const [p, r] of [[f.seatCluster, 5.6], [f.headTube.top, 6.4], [f.headTube.bottom, 6.4], [f.bb, 8.0]]) {
    inkedDisc(ctx, p.x, p.y, r, TANG.heroFill, TANG.ink, 2.6);
    inkedDisc(ctx, p.x, p.y, r * 0.32, TANG.ink, null, 0, 0.9);
  }
  // 头管小牌
  const hMid = { x: (f.headTube.top.x + f.headTube.bottom.x) / 2, y: (f.headTube.top.y + f.headTube.bottom.y) / 2 };
  ctx.save(); ctx.translate(hMid.x, hMid.y); ctx.rotate(Math.atan2(f.headTube.bottom.y - f.headTube.top.y, f.headTube.bottom.x - f.headTube.top.x));
  inkLine(ctx, ellipsePts(0, 0, 2.8, 7.2, 0, 16), { closed: true, width: 1.7, color: TANG.ink, alpha: 0.78, smooth: false });
  ctx.restore();
  // 座管与鞍座
  brushStroke(ctx, [f.seatPostTop, f.seatCluster], { width: 5.4, color: TANG.ink, alpha: 0.96, min: 0.46, power: 0.36 });
  inkLine(ctx, [s.railA, s.railMid, s.railB], { width: 2.2, color: TANG.inkMid, alpha: 0.88, smooth: true, perSegment: 5 });
  inkShape(ctx, s.outline, { fill: TANG.heroFill, stroke: null, smooth: true, perSegment: 8 });
  brushStroke(ctx, s.outline, { closed: true, width: 3.5, color: TANG.ink, alpha: 0.97, min: 0.46, pressureTurns: 1.5, pressurePhase: 0.7, perSegment: 8 });
  // 鞍面折线
  inkLine(ctx, [{ x: s.tail.x + 16, y: s.tail.y - 1 }, { x: s.tail.x + 50, y: s.topBack.y + 12 }, { x: s.tail.x + 96, y: s.top.y + 12 }, { x: s.nose.x - 10, y: s.nose.y - 1 }], { width: 1.3, color: TANG.inkMid, alpha: 0.62, smooth: true, perSegment: 5 });
  inkLine(ctx, [{ x: s.tail.x + 30, y: s.tail.y + 9 }, { x: s.tail.x + 72, y: s.top.y + 21 }, { x: s.nose.x - 20, y: s.nose.y + 6 }], { width: 1.1, color: TANG.inkMid, alpha: 0.45, smooth: true, perSegment: 5 });
  inkedDisc(ctx, s.tail.x + 13, s.tail.y - 3.2, 2.2, TANG.ink, null, 0, 0.8);
  // 把立
  brushStroke(ctx, [f.headTube.top, f.stem.top], { width: 5.4, color: TANG.ink, alpha: 0.96, min: 0.48, power: 0.36 });
  brushStroke(ctx, [f.stem.top, f.stem.clamp], { width: 5.8, color: TANG.ink, alpha: 0.96, min: 0.5, power: 0.36 });
  // 把横
  brushStroke(ctx, hb.points, { width: 6.6, color: TANG.ink, alpha: 0.96, min: 0.56, power: 0.28, perSegment: 8 });
  // 刹车把
  brushStroke(ctx, hb.lever, { width: 3.0, color: TANG.inkMid, alpha: 0.92, min: 0.3, power: 0.5, perSegment: 6 });
  inkedDisc(ctx, hb.lever[hb.lever.length - 1].x, hb.lever[hb.lever.length - 1].y, 2.8, TANG.ink, null, 0, 0.85);
  // 车铃
  inkRing(ctx, hb.bell.x, hb.bell.y, 6.2, { width: 2.6, color: TANG.ink, alpha: 0.95 });
  inkedDisc(ctx, hb.bell.x, hb.bell.y, 2.0, TANG.ink, null, 0, 0.9);
  brushStroke(ctx, [hb.bell, { x: hb.bell.x + 8, y: hb.bell.y - 8 }], { width: 2.2, color: TANG.inkMid, alpha: 0.85, min: 0.2, power: 0.6, perSegment: 4 });
  // 握把缠带
  const ga = hb.gripStart; const gb = hb.gripEnd;
  inkShape(ctx, capsulePolygon(ga, gb, 6.4, 6.4, 6), { fill: TANG.ink, stroke: null, smooth: false, alpha: 0.95 });
  for (let i = 0; i < 5; i += 1) {
    const tt = 0.16 + i * 0.17; const p = along(ga, gb, tt);
    inkLine(ctx, [{ x: p.x - (gb.x - ga.x) * 0.08 - 3.4, y: p.y - (gb.y - ga.y) * 0.08 + 2.2 }, { x: p.x + (gb.x - ga.x) * 0.08 + 3.4, y: p.y + (gb.y - ga.y) * 0.08 - 2.2 }], { width: 1.3, color: TANG.silkHi, alpha: 0.5 });
  }
  inkedDisc(ctx, gb.x, gb.y, 4.2, TANG.ink, null, 0, 0.95);
}

// ---------------------------------------------------------------------------
// 腿与蹼足
// ---------------------------------------------------------------------------
function drawLegTang(ctx, leg, far, seed) {
  const col = far ? TANG.inkLight : TANG.ink;
  const alpha = far ? 0.68 : 0.97;
  const fill = far ? '#e3d0aa' : TANG.heroFill;
  const { hip, hock, ankle, foot } = leg;
  ctx.save(); ctx.globalAlpha *= alpha;
  // 股部
  const thighPts = capsulePolygon(hip, hock, 19, 10.6, 8);
  inkShape(ctx, thighPts, { fill, stroke: null, smooth: false });
  brushStroke(ctx, thighPts, { closed: true, color: col, width: far ? 2.8 : 3.6, alpha: 0.96, min: 0.44, pressureTurns: 1.4, pressurePhase: seed * 0.13 });
  // 股羽：蓬松羽尖与羽纹
  const ux = hock.x - hip.x; const uy = hock.y - hip.y; const ul = Math.hypot(ux, uy) || 1;
  const dx = ux / ul; const dy = uy / ul; const nx = -dy; const ny = dx;
  for (let i = 0; i < 4; i += 1) {
    const base = along(hip, hock, 0.24 + i * 0.16);
    const side = i % 2 === 0 ? 1 : -1;
    const off = side * (15 - i * 1.6);
    const p0 = { x: base.x + nx * off, y: base.y + ny * off };
    const p1 = { x: p0.x + dx * 15 + nx * side * 4, y: p0.y + dy * 15 + ny * side * 4 };
    const p2 = { x: p0.x + dx * 31 + nx * side * 2, y: p0.y + dy * 31 + ny * side * 2 };
    brushStroke(ctx, [p0, p1, p2], { width: far ? 3.0 : 3.8, color: col, alpha: 0.9, min: 0.1, power: 0.65, perSegment: 5 });
  }
  for (let i = 0; i < 3; i += 1) {
    const c = along(hip, hock, 0.34 + i * 0.2);
    brushStroke(ctx, [{ x: c.x - nx * 12 - dx * 5, y: c.y - ny * 12 - dy * 5 }, { x: c.x + dx * 3, y: c.y + dy * 3 }, { x: c.x + nx * 12 - dx * 5, y: c.y + ny * 12 - dy * 5 }], { width: 2.2, color: TANG.inkMid, alpha: 0.6, min: 0.14, power: 0.6, perSegment: 4 });
  }
  // 跗跖
  const shankPts = capsulePolygon(hock, ankle, 8.4, 6.3, 7);
  inkShape(ctx, shankPts, { fill, stroke: null, smooth: false });
  brushStroke(ctx, shankPts, { closed: true, color: col, width: far ? 2.5 : 3.2, alpha: 0.96, min: 0.45, pressureTurns: 1.5, pressurePhase: 0.4 + seed * 0.11 });
  for (let i = 0; i < 5; i += 1) {
    const tt = 0.2 + i * 0.15; const c = along(hock, ankle, tt);
    inkLine(ctx, [{ x: c.x - nx * 5.6 + dx * 1.2, y: c.y - ny * 5.6 + dy * 1.2 }, { x: c.x + nx * 5.6 - dx * 1.2, y: c.y + ny * 5.6 - dy * 1.2 }], { width: 1.5, color: col, alpha: 0.7 });
  }
  // 关节
  inkedDisc(ctx, hock.x, hock.y, 9.6, fill, col, far ? 2.3 : 3.0);
  inkedDisc(ctx, hock.x + 1, hock.y + 1, 3.3, col, null, 0, 0.9);
  inkedDisc(ctx, ankle.x, ankle.y, 6.5, fill, col, far ? 2.1 : 2.7);
  // 蹼足
  inkShape(ctx, foot.outline, { fill, stroke: null, smooth: true, perSegment: 7 });
  brushStroke(ctx, foot.outline, { closed: true, color: col, width: far ? 2.6 : 3.4, alpha: 0.97, min: 0.42, pressureTurns: 1.4, pressurePhase: 1.1 + seed * 0.09, perSegment: 7 });
  for (let i = 0; i < foot.toes.length; i += 1) {
    const toe = foot.toes[i];
    brushStroke(ctx, [toe.base, toe.mid, toe.tip], { width: far ? 1.9 : 2.4, color: col, alpha: 0.9, min: 0.3, power: 0.5, perSegment: 5 });
  }
  for (let i = 0; i < 2; i += 1) {
    const a = foot.toes[i].mid; const b = foot.toes[i + 1].mid;
    inkLine(ctx, [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 2.2 }, b], { width: 1.3, color: col, alpha: 0.6, smooth: true, perSegment: 5 });
  }
  for (const toe of foot.toes) {
    const tip = toe.tip;
    inkShape(ctx, [{ x: tip.x - 2.4, y: tip.y - 3.8 }, { x: tip.x + 4.6, y: tip.y - 0.8 }, { x: tip.x + 2.8, y: tip.y + 2.2 }, { x: tip.x + 0.4, y: tip.y + 0.7 }], { fill: col, stroke: null, smooth: false });
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 羽片与羽翼
// ---------------------------------------------------------------------------
function drawFeatherTang(ctx, feather, o = {}) {
  const {
    fill = TANG.heroFill, color = TANG.ink, alpha = 1, widthScale = 1.04, outline = 2.9,
    barbs = 4, shaftAlpha = 0.72, barbAlpha = 0.55, seed = 1, bias = 0.42, segments = 12,
  } = o;
  const leaf = leafOutline(feather.base, feather.control, feather.tip, feather.width * widthScale, segments, bias);
  inkShape(ctx, leaf.polygon, { fill, stroke: null, alpha, smooth: false });
  brushStroke(ctx, leaf.polygon, { closed: true, color, width: outline, alpha: alpha * 0.96, min: 0.4, pressureTurns: 1.25, pressurePhase: seed * 0.37, perSegment: 1, smooth: false });
  // 羽轴
  const shaftPts = [];
  for (let i = 1; i <= 9; i += 1) shaftPts.push(quadraticPoint(feather.base, feather.control, feather.tip, i / 10));
  inkLine(ctx, shaftPts, { width: Math.max(1.0, outline * 0.44), color, alpha: alpha * shaftAlpha, smooth: true, perSegment: 3 });
  // 羽枝
  if (barbs > 0) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.1; ctx.lineCap = 'round'; ctx.globalAlpha *= alpha * barbAlpha; ctx.beginPath();
    for (let k = 0; k < barbs; k += 1) {
      const tt = 0.2 + (k / Math.max(1, barbs - 1)) * 0.64;
      const c = quadraticPoint(feather.base, feather.control, feather.tip, tt);
      const idx = Math.min(segments, Math.max(0, Math.round(tt * segments)));
      const l = leaf.left[idx]; const r = leaf.right[idx];
      ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + (l.x - c.x) * 0.76, c.y + (l.y - c.y) * 0.76);
      ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + (r.x - c.x) * 0.76, c.y + (r.y - c.y) * 0.76);
    }
    ctx.stroke(); ctx.restore();
  }
  return leaf;
}

function drawWingTang(ctx, wing, far, seed) {
  const col = far ? TANG.inkMid : TANG.ink;
  const alpha = far ? 0.82 : 1;
  const fill = far ? '#e3d0aa' : TANG.heroFill;
  ctx.save(); ctx.globalAlpha *= alpha;
  // 初级飞羽
  for (let i = wing.primaries.length - 1; i >= 0; i -= 1) {
    drawFeatherTang(ctx, wing.primaries[i], { fill, color: col, alpha: 1, outline: far ? 2.4 : 3.0, barbs: far ? 4 : 6, seed: seed + i * 5, barbAlpha: 0.6 });
  }
  // 覆羽
  const pts = wing.covertsOutline;
  inkShape(ctx, pts, { fill, stroke: null, smooth: true, perSegment: 8 });
  brushStroke(ctx, pts, { closed: true, color: col, width: far ? 2.8 : 3.8, alpha: 0.97, min: 0.42, pressureTurns: 1.6, pressurePhase: seed * 0.07, perSegment: 8 });
  ctx.save();
  pathOf(ctx, sampleCatmullRom(pts, 8, true), true);
  ctx.clip();
  // 覆羽羽纹：沿弧线排布的兰叶短笔
  const guides = [
    { a: pts[1], b: pts[14], c: pts[7], count: 5, w: 4.0, alpha: 0.62 },
    { a: pts[4], b: pts[13], c: pts[10], count: 4, w: 3.6, alpha: 0.56 },
    { a: pts[0], b: pts[17], c: pts[5], count: 4, w: 3.2, alpha: 0.46 },
  ];
  for (let g = 0; g < guides.length; g += 1) {
    const gd = guides[g]; const fn = quadGuide(gd.a, gd.b, gd.c);
    for (let i = 0; i < gd.count; i += 1) {
      const t0 = (i + 0.08) / gd.count; const t1 = (i + 0.86) / gd.count;
      const mid = (t0 + t1) / 2;
      const p0 = fn(t0); const pm = fn(mid); const p1 = fn(t1);
      const before = fn(Math.max(0, mid - 0.04)); const after = fn(Math.min(1, mid + 0.04));
      let nx = -(after.y - before.y); let ny = after.x - before.x; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      if (ny < 0) { nx = -nx; ny = -ny; }
      const depth = 7.5 + (g % 2) * 2;
      const ctrl = { x: pm.x + nx * depth * 2 - (p0.x + p1.x) / 2, y: pm.y + ny * depth * 2 - (p0.y + p1.y) / 2 };
      const curve = [p0, { x: (p0.x + ctrl.x * 2 + p1.x) / 4, y: (p0.y + ctrl.y * 2 + p1.y) / 4 }, p1];
      brushStroke(ctx, curve, { width: gd.w, color: col, alpha: gd.alpha, min: 0.2, power: 0.6, perSegment: 5, skew: 0.4 });
    }
  }
  ctx.restore();
  // 翼肩蓬松羽梢（三笔）
  if (!far) {
    for (let i = 0; i < 3; i += 1) {
      const base = pts[i === 0 ? 1 : i === 1 ? 17 : 3];
      brushStroke(ctx, [{ x: base.x + 4, y: base.y + 6 }, { x: base.x - 4 - i * 2, y: base.y - 6 - i * 2 }, { x: base.x - 14 - i * 3, y: base.y - 12 - i * 2 }], { width: 3.4, color: col, alpha: 0.82, min: 0.1, power: 0.7, perSegment: 5 });
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 鹈鹕主体
// ---------------------------------------------------------------------------
function drawPelicanTang(ctx, pose, t) {
  const p = pose.pelican;
  // 尾羽
  for (let i = p.tailFeathers.length - 1; i >= 0; i -= 1) {
    drawFeatherTang(ctx, { ...p.tailFeathers[i], seed: i }, { fill: TANG.heroFill, color: TANG.ink, outline: 2.9, barbs: 4, seed: 4100 + i * 7, widthScale: 1.04 });
  }
  // 两笔飘曳的尾梢（蓬松感）
  for (let i = 0; i < 2; i += 1) {
    const f = p.tailFeathers[i === 0 ? 2 : 4];
    const sway = Math.sin(t * 3.4 + i * 1.8) * 5;
    brushStroke(ctx, [f.tip, { x: f.tip.x - 22, y: f.tip.y - 4 + sway * 0.4 }, { x: f.tip.x - 48, y: f.tip.y + 2 + sway }], { width: 4.6, color: TANG.ink, alpha: 0.85, min: 0.08, power: 0.8, perSegment: 6 });
  }
  // 颈
  inkShape(ctx, p.neck.outline, { fill: TANG.heroFill, stroke: null, smooth: true, perSegment: 5 });
  brushStroke(ctx, p.neck.outline, { closed: true, color: TANG.ink, width: 3.8, alpha: 0.97, min: 0.44, pressureTurns: 1.4, pressurePhase: 0.9, perSegment: 5, smooth: true });
  for (const k of [4, 8, 12]) {
    const l = p.neck.left[k]; const r = p.neck.right[k]; const c = p.neck.points[k];
    brushStroke(ctx, [{ x: l.x + 3, y: l.y }, { x: c.x, y: c.y + 5 }, { x: r.x - 3, y: r.y }], { width: 1.8, color: TANG.inkMid, alpha: 0.45, min: 0.16, power: 0.7, perSegment: 5 });
  }
  // 躯干
  const torso = p.torso;
  inkShape(ctx, torso.outline, { fill: TANG.heroFill, stroke: null, smooth: true, perSegment: 9 });
  brushStroke(ctx, torso.outline, { closed: true, color: TANG.ink, width: 4.3, alpha: 0.98, min: 0.46, pressureTurns: 1.45, pressurePhase: 0.35, perSegment: 9 });
  ctx.save();
  pathOf(ctx, sampleCatmullRom(torso.outline, 9, true), true);
  ctx.clip();
  const rows = [
    { v: -0.56, a: -0.6, b: 0.3, bulge: 0.2, count: 5, alpha: 0.5 },
    { v: -0.28, a: -0.72, b: 0.4, bulge: 0.26, count: 6, alpha: 0.56 },
    { v: 0.02, a: -0.76, b: 0.32, bulge: 0.28, count: 6, alpha: 0.56 },
    { v: 0.32, a: -0.72, b: 0.2, bulge: 0.26, count: 5, alpha: 0.52 },
    { v: 0.6, a: -0.58, b: 0.12, bulge: 0.22, count: 4, alpha: 0.46 },
  ];
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    const mid = (row.a + row.b) / 2;
    const fn = quadGuide(torsoPoint(torso, row.a, row.v), torsoPoint(torso, mid, row.v + row.bulge), torsoPoint(torso, row.b, row.v));
    for (let i = 0; i < row.count; i += 1) {
      const t0 = (i + 0.06) / row.count; const t1 = (i + 0.82) / row.count;
      const pm = fn((t0 + t1) / 2); const before = fn(Math.max(0, (t0 + t1) / 2 - 0.05)); const after = fn(Math.min(1, (t0 + t1) / 2 + 0.05));
      let nx = -(after.y - before.y); let ny = after.x - before.x; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      if (ny < 0) { nx = -nx; ny = -ny; }
      const p0 = fn(t0); const p1 = fn(t1);
      brushStroke(ctx, [p0, { x: pm.x + nx * 7.5, y: pm.y + ny * 7.5 }, p1], { width: 3.5, color: TANG.inkMid, alpha: row.alpha, min: 0.18, power: 0.62, perSegment: 5, skew: 0.35 });
    }
  }
  // 腹部细羽短笔
  for (let i = 0; i < 8; i += 1) {
    const u = -0.52 + i * 0.11; const v = 0.7 - Math.abs(u) * 0.12;
    const a = torsoPoint(torso, u, v); const b = torsoPoint(torso, u + 0.04, v + 0.12);
    inkLine(ctx, [a, { x: (a.x + b.x) / 2 + 2, y: (a.y + b.y) / 2 }, b], { width: 1.5, color: TANG.inkMid, alpha: 0.5, smooth: true, perSegment: 4 });
  }
  ctx.restore();
  // 双翼
  drawWingTang(ctx, p.wings.far, true, 4200);
  drawWingTang(ctx, p.wings.near, false, 4300);
  // 冠羽
  for (let i = p.crest.length - 1; i >= 0; i -= 1) {
    drawFeatherTang(ctx, { ...p.crest[i], seed: i }, { fill: TANG.heroFill, color: TANG.ink, outline: 2.7, barbs: 3, seed: 4400 + i * 5, widthScale: 1.16 });
  }
  // 头
  const h = p.head;
  inkShape(ctx, ellipsePts(h.center.x, h.center.y, h.rx + 1.5, h.ry + 1.5, h.angle, 34), { fill: TANG.heroFill, stroke: null, smooth: false });
  brushStroke(ctx, ellipsePts(h.center.x, h.center.y, h.rx + 1.5, h.ry + 1.5, h.angle, 36), { closed: true, color: TANG.ink, width: 3.8, alpha: 0.98, min: 0.48, pressureTurns: 1.4, pressurePhase: 0.6, perSegment: 1, smooth: false });
  // 颊部短羽
  for (let i = 0; i < 3; i += 1) {
    brushStroke(ctx, [{ x: h.center.x - 24 + i * 6, y: h.center.y + 3 + i * 5 }, { x: h.center.x - 15 + i * 5, y: h.center.y + 10 + i * 4 }], { width: 2.6, color: TANG.inkMid, alpha: 0.58, min: 0.2, power: 0.6, perSegment: 4 });
  }
  // 眼
  const farEye = p.eyes.far; const nearEye = p.eyes.near;
  inkedDisc(ctx, farEye.center.x, farEye.center.y, 3.6, TANG.ink, null, 0, 0.9);
  inkedDisc(ctx, farEye.center.x - 1, farEye.center.y - 1, 1.1, TANG.heroFill, null, 0, 0.9);
  inkShape(ctx, circlePts(nearEye.center.x, nearEye.center.y, 8.3, 24), { fill: TANG.heroFill, stroke: TANG.ink, lineWidth: 2.6, smooth: false });
  inkedDisc(ctx, nearEye.center.x + 0.9, nearEye.center.y + 0.5, 4.7, TANG.ink, null, 0, 1);
  inkedDisc(ctx, nearEye.center.x + 2.4, nearEye.center.y + 1.6, 1.6, TANG.silkHi, null, 0, 0.95);
  brushStroke(ctx, [{ x: nearEye.center.x - 13, y: nearEye.center.y - 6.5 }, { x: nearEye.center.x - 2, y: nearEye.center.y - 12.4 }, { x: nearEye.center.x + 11, y: nearEye.center.y - 7.5 }], { width: 3.2, color: TANG.ink, alpha: 0.96, min: 0.25, power: 0.5, perSegment: 6 });
  brushStroke(ctx, [{ x: nearEye.center.x - 10.5, y: nearEye.center.y + 8.5 }, { x: nearEye.center.x + 1, y: nearEye.center.y + 12.8 }, { x: nearEye.center.x + 10.5, y: nearEye.center.y + 6.5 }], { width: 1.9, color: TANG.inkMid, alpha: 0.72, min: 0.2, power: 0.6, perSegment: 6 });
  // 喙囊
  const { pouch, lowerBeak, upperBeak, beak } = p;
  inkShape(ctx, pouch.outline, { fill: 'rgba(203,168,112,0.55)', stroke: null, smooth: true, perSegment: 9 });
  inkShape(ctx, pouch.outline, { fill: 'rgba(232,208,162,0.35)', stroke: null, smooth: true, perSegment: 9 });
  brushStroke(ctx, pouch.outline, { closed: true, color: TANG.ink, width: 4.0, alpha: 0.98, min: 0.44, pressureTurns: 1.5, pressurePhase: 0.55, perSegment: 9 });
  ctx.save();
  pathOf(ctx, sampleCatmullRom(pouch.outline, 9, true), true);
  ctx.clip();
  const ob = pouch.outline;
  const spans = [
    [0.2, ob[2], { x: ob[2].x - 12, y: ob[2].y - 2 }],
    [0.42, ob[3], { x: ob[3].x - 10, y: ob[3].y - 7 }],
    [0.56, ob[4], { x: ob[4].x - 12, y: ob[4].y - 9 }],
    [0.72, ob[6], { x: ob[6].x - 6, y: ob[6].y - 4 }],
  ];
  for (let i = 0; i < spans.length; i += 1) {
    const [tt, end, ctrl] = spans[i];
    const a = along(pouch.base, pouch.tip, tt);
    brushStroke(ctx, [a, ctrl, end], { width: 2.7, color: TANG.ink, alpha: 0.78, min: 0.14, power: 0.6, perSegment: 6 });
  }
  for (let i = 0; i < 9; i += 1) {
    const tt = 0.08 + i * 0.095;
    const a = { x: lerp(pouch.base.x + 26, pouch.bottom.x + 30, tt), y: lerp(pouch.base.y + 28, pouch.bottom.y - 8, tt) };
    inkLine(ctx, [a, { x: a.x + 10, y: a.y + 10 }], { width: 1.25, color: TANG.inkMid, alpha: 0.42 });
  }
  ctx.restore();
  // 下喙薄缘
  inkShape(ctx, lowerBeak.outline, { fill: 'rgba(203,168,112,0.62)', stroke: null, smooth: true, perSegment: 8 });
  brushStroke(ctx, lowerBeak.outline, { closed: true, color: TANG.ink, width: 2.9, alpha: 0.96, min: 0.44, pressureTurns: 1.3, pressurePhase: 0.4, perSegment: 8 });
  // 上喙
  inkShape(ctx, upperBeak.outline, { fill: 'rgba(209,176,120,0.62)', stroke: null, smooth: true, perSegment: 8 });
  inkShape(ctx, upperBeak.outline, { fill: 'rgba(234,212,168,0.3)', stroke: null, smooth: true, perSegment: 8 });
  brushStroke(ctx, upperBeak.outline, { closed: true, color: TANG.ink, width: 3.9, alpha: 0.98, min: 0.44, pressureTurns: 1.55, pressurePhase: 1.0, perSegment: 8 });
  brushStroke(ctx, upperBeak.ridge, { width: 2.0, color: TANG.inkMid, alpha: 0.8, min: 0.2, power: 0.55, perSegment: 6 });
  const ub = upperBeak.outline;
  for (let i = 0; i < 9; i += 1) {
    const tt = 0.08 + i * 0.1;
    const c = quadraticPoint(ub[1], ub[2], ub[3], tt);
    inkLine(ctx, [c, { x: c.x - 5, y: c.y + 11 }], { width: 1.4, color: TANG.inkMid, alpha: 0.5 });
  }
  for (let i = 0; i < 6; i += 1) {
    const tt = 0.1 + i * 0.14;
    const c = quadraticPoint(ub[8], ub[7], ub[6], tt);
    inkLine(ctx, [c, { x: c.x - 4, y: c.y + 7 }], { width: 1.25, color: TANG.inkMid, alpha: 0.42 });
  }
  // 喙尖钩
  brushStroke(ctx, [ub[3], beak.hookTip, ub[5]], { width: 3.1, color: TANG.ink, alpha: 0.96, min: 0.34, power: 0.5, perSegment: 5 });
  // 鼻孔
  inkLine(ctx, ellipsePts(beak.nostril.x, beak.nostril.y, beak.nostril.rx, beak.nostril.ry, beak.nostril.angle, 16), { closed: true, width: 1.8, color: TANG.ink, alpha: 0.9, smooth: false });
  inkedDisc(ctx, beak.nostril.x, beak.nostril.y, 1.7, TANG.ink, null, 0, 0.85);
}

// ---------------------------------------------------------------------------
// 入口
// ---------------------------------------------------------------------------
export function drawTangHero(ctx, pose, t = 0, local = 3) {
  ctx.save();
  drawWheelCurls(ctx, pose, t, local);
  drawRibbons(ctx, pose, t);
  // 深度：远侧曲柄/踏板 → 远侧腿 → 车体 → 近侧腿 → 鹈鹕
  drawCrankTang(ctx, pose.crank.far, true);
  drawLegTang(ctx, pose.pelican.legs.far, true, 5001);
  drawWheelTang(ctx, pose.bike.rearWheel, 0.6);
  drawWheelTang(ctx, pose.bike.frontWheel, 2.1);
  drawBikeTang(ctx, pose);
  drawDrivetrainTang(ctx, pose, t);
  drawCrankTang(ctx, pose.crank.near, false);
  drawLegTang(ctx, pose.pelican.legs.near, false, 5201);
  drawPelicanTang(ctx, pose, t);
  ctx.restore();
}