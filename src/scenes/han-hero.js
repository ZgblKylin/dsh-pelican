/**
 * 汉画像石拓片 · 主角重绘（阴刻白线 + 短斜细纹）
 * 完全依据 env.pose 的关节点、轮廓与旋转角度动态绘制：
 * 车轮辐条/胎纹、车架管、牙盘链条、曲柄踏板、双腿 IK、羽翼、喙囊都随姿势变化。
 */

import {
  TAU, clamp, gearPoints, hash2, lerp, leafOutline, quadraticPoint, sampleCatmullRom, tracePolyline,
} from '../kit/index.js';
import { capsulePolygon, along } from '../rig/draw-utils.js';
import { HAN, carve, carveShape, dot, cloudCurl, hanLeaf, quadGuide, scallopRow, slashRow } from './han-rubbing.js';

function tracePath(ctx, pts, closed = false) {
  ctx.beginPath();
  tracePolyline(ctx, pts, closed);
}

function ring(ctx, x, y, r, color = HAN.paper, width = 2.4, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.restore();
}

function disc(ctx, x, y, r, color = HAN.paper, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}

function pathTube(ctx, pts, o = {}) {
  const { color = HAN.paper, core = HAN.ink0, width = 7.4, inner = 3.4, alpha = 1, seed = 1, jitter = 0.45, smooth = false } = o;
  carve(ctx, pts, { color, width, alpha, seed, jitter, smooth: false, perSegment: 6, cap: 'round' });
  carve(ctx, pts, { color: core, width: inner, alpha, seed: seed + 33, jitter: jitter * 0.5, smooth: false, perSegment: 6, cap: 'round' });
}

function clipToSmooth(ctx, pts, fn, perSegment = 8) {
  ctx.save();
  tracePath(ctx, sampleCatmullRom(pts, perSegment, true), true);
  ctx.clip();
  try { fn(); } finally { ctx.restore(); }
}

// ---------- 车轮 ----------
function drawWheelHan(ctx, w, seed) {
  const c = w.center; const R = w.radius;
  // 外胎与轮圈：双环 + 随轮转动的胎纹短凿
  ring(ctx, c.x, c.y, R - 3.2, HAN.paper, 6.4);
  ring(ctx, c.x, c.y, R - 11.6, HAN.paper2, 1.7, 0.92);
  ring(ctx, c.x, c.y, w.rimRadius - 0.4, HAN.paper, 3.4);
  ring(ctx, c.x, c.y, w.spokeRadius, HAN.paper2, 1.25, 0.85);
  for (let i = 0; i < 26; i += 1) {
    const a = w.angle + (i / 26) * TAU;
    const r0 = R - 0.6; const r1 = R - 5.2;
    carve(ctx, [
      { x: c.x + Math.cos(a) * r0, y: c.y + Math.sin(a) * r0 },
      { x: c.x + Math.cos(a) * r1, y: c.y + Math.sin(a) * r1 },
    ], { width: 2.0, color: HAN.paper2, alpha: 0.8, jitter: 0.25, seed: seed + i });
  }
  // 16 根交叉辐条
  for (let i = 0; i < w.spokes.length; i += 1) {
    const sp = w.spokes[i];
    carve(ctx, [sp.from, sp.to], { width: i % 2 === 0 ? 1.9 : 1.6, color: i % 2 === 0 ? HAN.paper : HAN.paper2, alpha: 0.92, jitter: 0.25, seed: seed + 40 + i });
  }
  // 花鼓
  ring(ctx, c.x, c.y, w.hubRadius, HAN.paper, 3.2);
  ring(ctx, c.x, c.y, 6.6, HAN.paper2, 1.7, 0.9);
  disc(ctx, c.x, c.y, 2.9, HAN.paper, 0.95);
  // 气嘴与黄铜珠（随轮转）
  carve(ctx, [w.valve, c], { width: 1.0, color: HAN.paper2, alpha: 0.0, jitter: 0 });
  const vdx = c.x - w.valve.x; const vdy = c.y - w.valve.y;
  const vl = Math.hypot(vdx, vdy) || 1;
  carve(ctx, [w.valve, { x: w.valve.x + (vdx / vl) * 10, y: w.valve.y + (vdy / vl) * 10 }], { width: 2.2, color: HAN.paper, alpha: 0.95, jitter: 0.2, seed: seed + 80 });
  disc(ctx, w.bead.x, w.bead.y, 3.6, HAN.paper, 0.95); disc(ctx, w.bead.x, w.bead.y, 1.6, HAN.ink1, 0.9);
}

// ---------- 传动 / 曲柄 ----------
function drawPedalHan(ctx, pedal, far, seed) {
  const col = far ? HAN.paper2 : HAN.paper;
  const alpha = far ? 0.62 : 1;
  const x0 = pedal.left.x; const x1 = pedal.right.x;
  const y0 = pedal.center.y - pedal.halfThickness;
  const w = x1 - x0; const h = pedal.thickness;
  carve(ctx, [
    { x: x0 + 3, y: y0 }, { x: x1 - 3, y: y0 }, { x: x1, y: y0 + 3 }, { x: x1, y: y0 + h - 3 }, { x: x1 - 3, y: y0 + h },
    { x: x0 + 3, y: y0 + h }, { x: x0, y: y0 + h - 3 }, { x: x0, y: y0 + 3 },
  ], { closed: true, width: far ? 2.0 : 2.6, color: col, alpha, jitter: 0.4, seed });
  for (let i = 0; i < 4; i += 1) {
    carve(ctx, [{ x: x0 + 9 + i * 8, y: y0 + 2 }, { x: x0 + 9 + i * 8, y: y0 + h - 2 }], { width: 1.3, color: col, alpha: alpha * 0.8, jitter: 0.2, seed: seed + i + 3 });
  }
  disc(ctx, pedal.center.x, pedal.center.y, 2.6, col, alpha);
}

function drawCrankHan(ctx, crank, far) {
  const col = far ? HAN.paper2 : HAN.paper;
  const alpha = far ? 0.6 : 1;
  const a = crank.armStart; const b = crank.center;
  pathTube(ctx, [a, b], { color: col, width: far ? 6.2 : 7.6, inner: far ? 2.4 : 3.4, alpha, seed: far ? 1201 : 1301 });
  disc(ctx, a.x, a.y, 8.5, HAN.ink1);
  ring(ctx, a.x, a.y, 8.5, col, far ? 2.2 : 3.0, alpha);
  ring(ctx, a.x, a.y, 3.6, col, 1.8, alpha * 0.9);
  drawPedalHan(ctx, crank.pedal, far, far ? 1400 : 1500);
}

function drawDrivetrainHan(ctx, pose, t) {
  const { chainring, cog, chain } = pose.bike;
  // 飞轮
  const cogPts = gearPoints(cog.center, cog.radius, cog.teeth, cog.toothDepth, cog.angle);
  carve(ctx, cogPts, { closed: true, width: 1.7, color: HAN.paper2, alpha: 0.95, jitter: 0.2, seed: 1610 });
  ring(ctx, cog.center.x, cog.center.y, 8.6, HAN.paper2, 1.6, 0.9);
  // 牙盘
  const ringPts = gearPoints(chainring.center, chainring.radius, chainring.teeth, chainring.toothDepth, chainring.angle);
  carve(ctx, ringPts, { closed: true, width: 1.9, color: HAN.paper, alpha: 1, jitter: 0.25, seed: 1620 });
  ring(ctx, chainring.center.x, chainring.center.y, 25.4, HAN.paper, 2.1);
  ring(ctx, chainring.center.x, chainring.center.y, 21.4, HAN.paper2, 1.25, 0.85);
  for (let i = 0; i < 5; i += 1) {
    const a = chainring.angle + (i + 0.5) * (TAU / 5);
    const hx = chainring.center.x + Math.cos(a) * 14.4;
    const hy = chainring.center.y + Math.sin(a) * 14.4;
    disc(ctx, hx, hy, 4.3, HAN.ink1); ring(ctx, hx, hy, 4.3, HAN.paper, 1.6);
  }
  // 链条：白线 + 随曲柄行进的暗色链节
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  tracePath(ctx, chain.loop, true);
  ctx.strokeStyle = HAN.ink1; ctx.lineWidth = 6.0; ctx.stroke();
  tracePath(ctx, chain.loop, true);
  ctx.strokeStyle = HAN.paper2; ctx.lineWidth = 3.4; ctx.globalAlpha = 0.95; ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.setLineDash([2.6, 5.6]);
  ctx.lineDashOffset = ((chain.travel % 8.2) + 8.2) % 8.2;
  tracePath(ctx, chain.loop, true);
  ctx.strokeStyle = HAN.ink0; ctx.lineWidth = 3.1; ctx.stroke();
  ctx.restore();
}

// ---------- 车架 / 坐垫 / 车把 ----------
function drawBikeHan(ctx, pose) {
  const f = pose.bike.frame; const hb = pose.bike.handlebar; const s = pose.bike.saddle;
  // 远侧前叉片
  pathTube(ctx, [{ x: f.fork.crown.x - 3, y: f.fork.crown.y + 1 }, { x: f.fork.points[5].x - 6, y: f.fork.points[5].y + 1 }, { x: f.fork.points[10].x - 5, y: f.fork.points[10].y + 0.5 }, { x: f.fork.hub.x - 4, y: f.fork.hub.y + 1 }], { color: HAN.paper3, alpha: 0.62, width: 6.0, inner: 2.4, seed: 1010 });
  // 主车架
  const tubes = [
    { a: f.chainStay.front, b: f.chainStay.rear, w: 5.8, seed: 1020 },
    { a: f.seatStay.front, b: f.seatStay.rear, w: 4.8, seed: 1021 },
    { a: f.seatTube.bottom, b: f.seatTube.top, w: 8.2, seed: 1022 },
    { a: f.topTube.rear, b: f.topTube.front, w: 7.6, seed: 1023 },
    { a: f.downTube.rear, b: f.downTube.front, w: 9.4, seed: 1024 },
    { a: f.headTube.top, b: f.headTube.bottom, w: 11.0, seed: 1025 },
    { pts: f.fork.points, w: 7.2, seed: 1026 },
  ];
  for (const tube of tubes) {
    const pts = tube.pts || [tube.a, tube.b];
    pathTube(ctx, pts, { width: tube.w, inner: tube.w * 0.42, seed: tube.seed });
  }
  // 管件接头与环箍
  for (const [p, r] of [[f.seatCluster, 6.2], [f.headTube.top, 6.8], [f.headTube.bottom, 6.8], [f.bb, 8.4]]) {
    disc(ctx, p.x, p.y, r, HAN.ink1); ring(ctx, p.x, p.y, r, HAN.paper, 2.4);
  }
  // 头管铭牌
  const hMid = { x: (f.headTube.top.x + f.headTube.bottom.x) / 2, y: (f.headTube.top.y + f.headTube.bottom.y) / 2 };
  ctx.save(); ctx.translate(hMid.x, hMid.y); ctx.rotate(Math.atan2(f.headTube.bottom.y - f.headTube.top.y, f.headTube.bottom.x - f.headTube.top.x));
  ctx.beginPath(); ctx.ellipse(0, 0, 2.6, 6.6, 0, 0, TAU); ctx.strokeStyle = HAN.paper; ctx.lineWidth = 1.7; ctx.stroke();
  ctx.restore();
  // 座管
  pathTube(ctx, [f.seatPostTop, f.seatCluster], { width: 6.4, inner: 2.6, seed: 1030 });
  // 鞍轨与坐垫
  carve(ctx, [s.railA, s.railMid, s.railB], { width: 2.4, color: HAN.paper2, alpha: 0.9, smooth: true, perSegment: 6, seed: 1034 });
  carveShape(ctx, s.outline, { fill: HAN.ink1, color: HAN.paper, width: 3.3, seed: 1040, jitter: 0.45 });
  clipToSmooth(ctx, s.outline, () => {
    for (let i = 0; i < 4; i += 1) {
      const y = s.topBack.y + 8 + i * 6.5;
      carve(ctx, [{ x: s.tail.x + 14, y }, { x: s.tail.x + 48, y: y + 1 }, { x: s.nose.x - 16, y: y - 1 }], { width: 1.3, color: HAN.paper2, alpha: 0.55, smooth: true, seed: 1041 + i });
    }
  }, 9);
  carve(ctx, [s.topBack, s.top, s.topFront], { width: 1.9, color: HAN.paper, alpha: 0.9, smooth: true, perSegment: 6, seed: 1046 });
  disc(ctx, s.tail.x + 13, s.tail.y - 5, 2.2, HAN.paper, 0.9);
  // 座舱：把立、把横、刹车把、车铃
  pathTube(ctx, [f.headTube.top, f.stem.top], { width: 6.2, inner: 2.4, seed: 1050 });
  pathTube(ctx, [f.stem.top, f.stem.clamp], { width: 6.6, inner: 2.6, seed: 1051 });
  carve(ctx, hb.points, { width: 8.2, color: HAN.paper, alpha: 1, smooth: false, jitter: 0.45, seed: 1052 });
  carve(ctx, hb.points, { width: 3.4, color: HAN.ink0, alpha: 1, smooth: false, jitter: 0.2, seed: 1053 });
  carve(ctx, hb.lever, { width: 2.6, color: HAN.paper2, alpha: 0.95, smooth: true, perSegment: 6, seed: 1054 });
  // 车铃：圆环 + 小舌
  ring(ctx, hb.bell.x, hb.bell.y, 6.0, HAN.paper, 2.4);
  disc(ctx, hb.bell.x, hb.bell.y, 1.9, HAN.paper, 0.95);
  carve(ctx, [hb.bell, { x: hb.bell.x + 8, y: hb.bell.y - 8 }], { width: 1.7, color: HAN.paper2, alpha: 0.85, seed: 1055 });
  // 握把：粗段 + 缠带刻线 + 端塞
  const ga = hb.gripStart; const gb = hb.gripEnd;
  carve(ctx, [ga, gb], { width: 13.0, color: HAN.paper, jitter: 0.3, seed: 1056 });
  carve(ctx, [ga, gb], { width: 6.4, color: HAN.ink0, jitter: 0.2, seed: 1057 });
  for (let i = 0; i < 5; i += 1) {
    const tt = 0.16 + i * 0.17;
    const p = along(ga, gb, tt);
    carve(ctx, [{ x: p.x - (gb.x - ga.x) * 0.08, y: p.y - (gb.y - ga.y) * 0.08 }, { x: p.x + (gb.x - ga.x) * 0.08, y: p.y + (gb.y - ga.y) * 0.08 }], { width: 1.8, color: HAN.paper, alpha: 0.85, seed: 1058 + i });
  }
  disc(ctx, gb.x, gb.y, 4.4, HAN.ink0); ring(ctx, gb.x, gb.y, 4.4, HAN.paper, 2.0);
}

// ---------- 腿与蹼足 ----------
function drawLegHan(ctx, leg, far, seed) {
  const col = far ? HAN.paper2 : HAN.paper;
  const alpha = far ? 0.7 : 1;
  const { hip, hock, ankle, foot } = leg;
  // 股部
  const thighPts = capsulePolygon(hip, hock, 18.5, 10.4, 8);
  carveShape(ctx, thighPts, { fill: HAN.ink1, color: col, width: far ? 2.7 : 3.5, smooth: false, alpha, seed: seed + 1, jitter: 0.45 });
  // 股羽：沿股部排列的短斜刻线与羽尖
  const ux = hock.x - hip.x; const uy = hock.y - hip.y; const ul = Math.hypot(ux, uy) || 1;
  const dx = ux / ul; const dy = uy / ul; const nx = -dy; const ny = dx;
  for (let i = 0; i < 4; i += 1) {
    const tt = 0.28 + i * 0.18;
    const c = along(hip, hock, tt);
    const half = lerp(16.5, 9.5, tt);
    carve(ctx, [
      { x: c.x - nx * half * 0.85, y: c.y - ny * half * 0.85 },
      { x: c.x + nx * half * 0.85 + dx * 2.5, y: c.y + ny * half * 0.85 + dy * 2.5 },
    ], { width: far ? 1.4 : 1.8, color: col, alpha: alpha * 0.75, jitter: 0.4, seed: seed + 10 + i });
  }
  // 羽裤边缘的三枚小羽尖
  for (let i = 0; i < 3; i += 1) {
    const base = along(hip, hock, 0.52 + i * 0.12);
    const off = (i - 1) * 9;
    const tip = { x: base.x + dx * 20 + nx * off, y: base.y + dy * 20 + ny * off };
    carve(ctx, [{ x: base.x + nx * off * 0.3, y: base.y + ny * off * 0.3 }, { x: (base.x + tip.x) / 2 + nx * 2, y: (base.y + tip.y) / 2 + ny * 2 }, tip], { width: far ? 1.7 : 2.1, color: col, alpha: alpha * 0.9, smooth: true, perSegment: 5, seed: seed + 20 + i });
  }
  // 跗跖
  carveShape(ctx, capsulePolygon(hock, ankle, 8.2, 6.2, 7), { fill: HAN.ink1, color: col, width: far ? 2.4 : 3.2, smooth: false, alpha, seed: seed + 30, jitter: 0.4 });
  for (let i = 0; i < 5; i += 1) {
    const tt = 0.2 + i * 0.15;
    const c = along(hock, ankle, tt);
    carve(ctx, [{ x: c.x - 5.4, y: c.y + 0.6 }, { x: c.x + 5.4, y: c.y - 0.6 }], { width: 1.5, color: col, alpha: alpha * 0.75, jitter: 0.3, seed: seed + 40 + i });
  }
  // 关节
  disc(ctx, hock.x, hock.y, 9.8, HAN.ink1); ring(ctx, hock.x, hock.y, 9.8, col, far ? 2.2 : 2.9, alpha);
  disc(ctx, hock.x, hock.y, 3.4, col, alpha * 0.9);
  disc(ctx, ankle.x, ankle.y, 6.6, HAN.ink1); ring(ctx, ankle.x, ankle.y, 6.6, col, far ? 2.0 : 2.6, alpha);
  // 蹼足
  carveShape(ctx, foot.outline, { fill: HAN.ink1, color: col, width: far ? 2.4 : 3.3, alpha, seed: seed + 50, jitter: 0.4 });
  for (const toe of foot.toes) {
    carve(ctx, [toe.base, toe.mid, toe.tip], { width: far ? 1.4 : 1.8, color: col, alpha: alpha * 0.85, smooth: true, perSegment: 5, seed: seed + 60 });
  }
  // 趾间蹼膜刻线
  for (let i = 0; i < 2; i += 1) {
    const a = foot.toes[i].mid; const b = foot.toes[i + 1].mid;
    carve(ctx, [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 2 }, b], { width: 1.3, color: col, alpha: alpha * 0.6, smooth: true, seed: seed + 70 + i });
  }
  for (const toe of foot.toes) {
    const tip = toe.tip;
    carveShape(ctx, [{ x: tip.x - 2.4, y: tip.y - 3.6 }, { x: tip.x + 4.4, y: tip.y - 0.8 }, { x: tip.x + 3.0, y: tip.y + 2.2 }, { x: tip.x + 0.4, y: tip.y + 0.6 }], { fill: col, color: col, width: 0.8, smooth: false, alpha, seed: seed + 80, jitter: 0.2 });
  }
}

// ---------- 羽翼 ----------
function drawWingHan(ctx, wing, far, seed) {
  const col = far ? HAN.paper2 : HAN.paper;
  const alpha = far ? 0.82 : 1;
  ctx.save(); ctx.globalAlpha *= alpha;
  // 初级飞羽（从最靠后向前叠压）
  for (let i = wing.primaries.length - 1; i >= 0; i -= 1) {
    hanLeaf(ctx, { ...wing.primaries[i], seed: i }, {
      fill: HAN.ink1, color: col, lineWidth: far ? 2.2 : 2.85, barbs: far ? 4 : 6, barbWidth: far ? 0.85 : 1.05, barbAlpha: 0.66,
      seed: seed + i * 17, alpha: far ? 0.9 : 1, bias: 0.42,
    });
  }
  // 覆羽大块
  const pts = wing.covertsOutline;
  carveShape(ctx, pts, { fill: HAN.ink1, color: col, width: far ? 2.6 : 3.5, seed: seed + 100, jitter: 0.45, perSegment: 8 });
  ctx.save();
  tracePath(ctx, sampleCatmullRom(pts, 8, true), true);
  ctx.clip();
  scallopRow(ctx, quadGuide(pts[1], pts[14], pts[7]), { count: 5, depth: 9.5, color: col, alpha: far ? 0.55 : 0.72, width: far ? 1.4 : 1.75, seed: seed + 3 });
  scallopRow(ctx, quadGuide(pts[4], pts[13], pts[10]), { count: 4, depth: 9.0, color: col, alpha: far ? 0.5 : 0.66, width: far ? 1.35 : 1.65, seed: seed + 5 });
  scallopRow(ctx, quadGuide(pts[0], pts[17], pts[5]), { count: 3, depth: 8.0, color: col, alpha: far ? 0.4 : 0.58, width: far ? 1.3 : 1.55, seed: seed + 7, biasDown: false });
  slashRow(ctx, quadGuide(pts[17], pts[11], pts[8]), { count: 10, from: 0.15, to: 0.9, len: 8.5, slant: 0.75, color: col, alpha: far ? 0.42 : 0.58, width: far ? 1.15 : 1.45, seed: seed + 9 });
  // 肩部卷云小纹（汉式装饰）
  const mx = (pts[0].x + pts[9].x) / 2 - 6; const my = (pts[0].y + pts[9].y) / 2 + 12;
  cloudCurl(ctx, mx, my, 0.42, { color: col, alpha: far ? 0.35 : 0.5, width: 1.55, seed: seed + 11, tails: false });
  ctx.restore();
  ctx.restore();
}

// ---------- 鹈鹕主体 ----------
function torsoPoint(torso, u, v) {
  const ca = Math.cos(torso.angle); const sa = Math.sin(torso.angle);
  return {
    x: torso.center.x + u * torso.rx * ca - v * torso.ry * sa,
    y: torso.center.y + u * torso.rx * sa + v * torso.ry * ca,
  };
}

function drawPelicanHan(ctx, pose, t) {
  const pel = pose.pelican;
  // 尾羽
  for (let i = pel.tailFeathers.length - 1; i >= 0; i -= 1) {
    hanLeaf(ctx, { ...pel.tailFeathers[i], seed: i }, {
      fill: HAN.ink1, color: HAN.paper, lineWidth: 2.7, barbs: 4, barbWidth: 1.0, barbAlpha: 0.62, seed: 2010 + i * 11,
    });
  }
  // 颈
  carveShape(ctx, pel.neck.outline, { fill: HAN.ink1, color: HAN.paper, width: 3.3, smooth: false, seed: 2030, jitter: 0.45 });
  for (const k of [4, 8, 12]) {
    const l = pel.neck.left[k]; const r = pel.neck.right[k]; const c = pel.neck.points[k];
    carve(ctx, [l, { x: c.x, y: c.y + 4 }, r], { width: 1.35, color: HAN.paper2, alpha: 0.42, smooth: true, perSegment: 5, seed: 2040 + k });
  }
  // 躯干
  const torso = pel.torso;
  carveShape(ctx, torso.outline, { fill: HAN.ink1, color: HAN.paper, width: 3.8, seed: 2050, jitter: 0.5, perSegment: 9 });
  ctx.save();
  tracePath(ctx, sampleCatmullRom(torso.outline, 9, true), true);
  ctx.clip();
  const rows = [
    { v: -0.56, a: -0.6, b: 0.34, bulge: 0.2, count: 5, depth: 8.0, alpha: 0.58 },
    { v: -0.3, a: -0.7, b: 0.42, bulge: 0.26, count: 6, depth: 9.5, alpha: 0.64 },
    { v: 0.0, a: -0.74, b: 0.34, bulge: 0.28, count: 6, depth: 9.5, alpha: 0.66 },
    { v: 0.3, a: -0.72, b: 0.22, bulge: 0.26, count: 5, depth: 9.0, alpha: 0.62 },
    { v: 0.58, a: -0.58, b: 0.12, bulge: 0.22, count: 4, depth: 8.0, alpha: 0.55 },
  ];
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    const mid = (row.a + row.b) / 2;
    const guide = quadGuide(torsoPoint(torso, row.a, row.v), torsoPoint(torso, mid, row.v + row.bulge), torsoPoint(torso, row.b, row.v));
    scallopRow(ctx, guide, { count: row.count, depth: row.depth, color: HAN.paper2, alpha: row.alpha, width: 1.6, seed: 2060 + r });
  }
  // 腹下短斜刻线
  slashRow(ctx, quadGuide(torsoPoint(torso, -0.5, 0.62), torsoPoint(torso, -0.05, 0.74), torsoPoint(torso, 0.3, 0.5)), { count: 9, from: 0.1, to: 0.95, len: 9, slant: 0.85, color: HAN.paper2, alpha: 0.5, width: 1.4, seed: 2070 });
  ctx.restore();
  // 翼
  drawWingHan(ctx, pel.wings.far, true, 2100);
  drawWingHan(ctx, pel.wings.near, false, 2200);
  // 冠羽
  for (let i = pel.crest.length - 1; i >= 0; i -= 1) {
    hanLeaf(ctx, { ...pel.crest[i], seed: i }, {
      fill: HAN.ink1, color: HAN.paper, lineWidth: 2.35, barbs: 3, barbWidth: 0.9, barbAlpha: 0.6, seed: 2300 + i * 7, widthScale: 1.06,
    });
  }
  // 头
  const h = pel.head;
  ctx.save();
  ctx.beginPath(); ctx.ellipse(h.center.x, h.center.y, h.rx, h.ry, h.angle, 0, TAU);
  ctx.fillStyle = HAN.ink1; ctx.fill();
  ctx.strokeStyle = HAN.paper; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
  // 颊部短羽
  for (let i = 0; i < 3; i += 1) {
    carve(ctx, [{ x: h.center.x - 22 + i * 5, y: h.center.y + 2 + i * 5 }, { x: h.center.x - 13 + i * 4, y: h.center.y + 8 + i * 4 }], { width: 1.5, color: HAN.paper2, alpha: 0.62, jitter: 0.3, seed: 2320 + i });
  }
  // 眼
  const farEye = pel.eyes.far; const nearEye = pel.eyes.near;
  disc(ctx, farEye.center.x, farEye.center.y, 4.2, HAN.paper, 0.95);
  disc(ctx, farEye.center.x + 0.6, farEye.center.y + 0.3, 2.0, HAN.ink1, 0.95);
  disc(ctx, nearEye.center.x, nearEye.center.y, 8.6, HAN.paper, 1);
  ring(ctx, nearEye.center.x, nearEye.center.y, 8.6, HAN.ink0, 1.6, 0.9);
  disc(ctx, nearEye.center.x + 0.8, nearEye.center.y + 0.5, 4.7, HAN.ink1, 1);
  disc(ctx, nearEye.center.x + 2.2, nearEye.center.y + 1.7, 1.7, HAN.paper, 0.95);
  // 眼睑 / 眉弧
  carve(ctx, [{ x: nearEye.center.x - 12, y: nearEye.center.y - 6 }, { x: nearEye.center.x - 2, y: nearEye.center.y - 11.5 }, { x: nearEye.center.x + 10, y: nearEye.center.y - 7 }], { width: 2.6, color: HAN.paper, alpha: 0.98, smooth: true, perSegment: 6, seed: 2330 });
  carve(ctx, [{ x: nearEye.center.x - 10, y: nearEye.center.y + 8 }, { x: nearEye.center.x + 1, y: nearEye.center.y + 12 }, { x: nearEye.center.x + 10, y: nearEye.center.y + 6 }], { width: 1.7, color: HAN.paper2, alpha: 0.8, smooth: true, perSegment: 6, seed: 2331 });
  // 喙囊
  const { pouch, lowerBeak, upperBeak, beak } = pel;
  carveShape(ctx, pouch.outline, { fill: HAN.ink1, color: HAN.paper, width: 3.7, seed: 2340, jitter: 0.5, perSegment: 9 });
  ctx.save();
  tracePath(ctx, sampleCatmullRom(pouch.outline, 9, true), true);
  ctx.clip();
  const ob = pouch.outline;
  const spans = [[0.2, ob[2], { x: ob[2].x - 12, y: ob[2].y - 2 }], [0.42, ob[3], { x: ob[3].x - 10, y: ob[3].y - 7 }], [0.56, ob[4], { x: ob[4].x - 12, y: ob[4].y - 9 }], [0.72, ob[6], { x: ob[6].x - 6, y: ob[6].y - 4 }]];
  for (let i = 0; i < spans.length; i += 1) {
    const [tt, end, ctrl] = spans[i];
    const a = along(pouch.base, pouch.tip, tt);
    carve(ctx, [a, ctrl, end], { width: 2.0, color: HAN.paper, alpha: 0.82, smooth: true, perSegment: 6, seed: 2350 + i });
  }
  // 囊内短斜纹
  slashRow(ctx, (tt) => ({ x: lerp(pouch.base.x + 26, pouch.bottom.x + 36, tt), y: lerp(pouch.base.y + 30, pouch.bottom.y - 6, tt) }), { count: 12, from: 0.05, to: 0.95, len: 8.5, slant: 0.45, color: HAN.paper2, alpha: 0.55, width: 1.35, seed: 2358 });
  slashRow(ctx, (tt) => ({ x: lerp(pouch.bottom.x + 18, pouch.tip.x - 12, tt), y: lerp(pouch.bottom.y - 10, pouch.tip.y + 6, tt) }), { count: 7, from: 0.05, to: 0.95, len: 7.5, slant: 0.35, color: HAN.paper2, alpha: 0.5, width: 1.3, seed: 2359 });
  ctx.restore();
  // 下喙
  carveShape(ctx, lowerBeak.outline, { fill: HAN.ink1, color: HAN.paper, width: 2.6, seed: 2360, jitter: 0.4 });
  // 上喙
  carveShape(ctx, upperBeak.outline, { fill: HAN.ink1, color: HAN.paper, width: 3.6, seed: 2370, jitter: 0.5, perSegment: 8 });
  carve(ctx, upperBeak.ridge, { width: 2.0, color: HAN.paper2, alpha: 0.9, smooth: true, perSegment: 7, seed: 2371 });
  // 上喙内短斜刻线
  const ub = upperBeak.outline;
  slashRow(ctx, quadGuide(ub[1], ub[2], ub[3]), { count: 10, from: 0.05, to: 0.95, len: 9, slant: 0.55, color: HAN.paper2, alpha: 0.6, width: 1.5, seed: 2372 });
  slashRow(ctx, quadGuide(ub[8], ub[7], ub[6]), { count: 7, from: 0.08, to: 0.9, len: 7.5, slant: 0.5, color: HAN.paper2, alpha: 0.5, width: 1.35, seed: 2373 });
  // 喙尖钩
  carve(ctx, [ub[3], beak.hookTip, ub[5]], { width: 2.8, color: HAN.paper, alpha: 0.95, smooth: true, perSegment: 5, seed: 2374 });
  // 鼻孔
  ctx.save(); ctx.translate(beak.nostril.x, beak.nostril.y); ctx.rotate(beak.nostril.angle);
  ctx.beginPath(); ctx.ellipse(0, 0, beak.nostril.rx, beak.nostril.ry, 0, 0, TAU); ctx.strokeStyle = HAN.paper; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 0, beak.nostril.rx * 0.5, beak.nostril.ry * 0.5, 0, 0, TAU); ctx.fillStyle = HAN.paper2; ctx.fill();
  ctx.restore();
}

// ---------- 动势刻线 / 云气 ----------
function drawHanMotion(ctx, pose, t, local) {
  const rear = pose.bike.rearWheel.contact; const front = pose.bike.frontWheel.contact;
  // 车轮下刀刻地面短凿
  for (let i = 0; i < 11; i += 1) {
    const x = rear.x - 70 + i * 52 + (hash2(i, 3, 311) - 0.5) * 16;
    const w = 12 + hash2(i, 7, 311) * 24;
    carve(ctx, [{ x, y: 848 + (i % 3) * 3.2 }, { x: x + w, y: 848 + (i % 3) * 3.2 }], { width: 1.8, color: HAN.paper2, alpha: 0.42, jitter: 0.4, seed: 312 + i });
  }
  // 轮后卷起的云气墨韵
  const drift = Math.sin(t * 4.6) * 5;
  cloudCurl(ctx, rear.x - 46 - drift, 830 + Math.sin(t * 3.1) * 3, 0.5, { color: HAN.paper2, alpha: 0.6, width: 1.9, seed: 331 });
  cloudCurl(ctx, front.x - 34 + drift * 0.6, 828 + Math.cos(t * 2.6) * 3, 0.4, { color: HAN.paper2, alpha: 0.52, width: 1.8, seed: 334, flip: -1 });
  // 身后速度刀线（钉在屏幕，随曲柄呼吸）
  const kick = Math.sin(t * 7.4) * 4;
  const speed = [
    { x: 196, y: 428, len: 92, a: 0.5, w: 2.4 },
    { x: 154, y: 470, len: 120, a: 0.42, w: 2.0 },
    { x: 180, y: 512, len: 100, a: 0.4, w: 2.2 },
    { x: 132, y: 560, len: 74, a: 0.3, w: 1.8 },
    { x: 250, y: 616, len: 72, a: 0.34, w: 2.0 },
  ];
  for (let i = 0; i < speed.length; i += 1) {
    const sp = speed[i];
    const ox = kick * (i % 2 === 0 ? 1 : -0.7) + Math.sin(t * 5.2 + i) * 3;
    const x0 = sp.x - sp.len + ox; const x1 = sp.x + ox; const y = sp.y + Math.sin(i * 2.1) * 3; const hw = sp.w * 0.62;
    ctx.save(); ctx.globalAlpha = sp.a * 0.95; ctx.fillStyle = HAN.paper2;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.quadraticCurveTo(x0 + (x1 - x0) * 0.35, y - hw * 1.6, x1 - 2, y - 0.5);
    ctx.quadraticCurveTo(x1 + 2, y, x1 - 2, y + 0.5);
    ctx.quadraticCurveTo(x0 + (x1 - x0) * 0.3, y + hw * 0.9, x0, y);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  // 细小矿粉飞屑
  for (let i = 0; i < 10; i += 1) {
    const ph = (i / 10 + local * 0.06) % 1;
    const x = rear.x - 40 - ph * 170;
    const y = 832 - ph * 105 + Math.sin(i * 3.1) * 14;
    dot(ctx, x, y, 1.6 + hash2(i, 2, 91) * 1.7, HAN.paper2, (1 - ph) * 0.55);
  }
}

/** 绘制汉拓片风格主角（屏幕逻辑坐标，pose 已居中于 500,842）。 */
export function drawHanHero(ctx, pose, t = 0, local = 3) {
  ctx.save();
  drawHanMotion(ctx, pose, t, local);
  // 深度：远侧曲柄/踏板 → 远侧腿 → 车体 → 近侧腿 → 鹈鹕
  drawCrankHan(ctx, pose.crank.far, true);
  drawLegHan(ctx, pose.pelican.legs.far, true, 3001);
  drawWheelHan(ctx, pose.bike.rearWheel, 3100);
  drawWheelHan(ctx, pose.bike.frontWheel, 3200);
  drawBikeHan(ctx, pose);
  drawDrivetrainHan(ctx, pose, t);
  drawCrankHan(ctx, pose.crank.near, false);
  drawLegHan(ctx, pose.pelican.legs.near, false, 3301);
  drawPelicanHan(ctx, pose, t);
  ctx.restore();
}