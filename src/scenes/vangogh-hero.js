/**
 * 版块 12 私有模块：梵高《星月夜》式厚涂重绘的鹈鹕 × 自行车。
 * 全部形体与关节来自共享 pose；每个部件先铺底色，再以顺应形体方向的短笔触层层堆叠，
 * 最后以深蓝虚线笔触压出轮廓，而不是给线稿加滤镜。
 */

import {
  TAU, lerp, seededRandom, leafOutline, sampleCatmullRom, sampleQuadratic, quadraticPoint,
  tracePolyline, traceSmoothClosed, traceSmoothOpen, traceRoundedRect, pointInPolygon, gearPoints,
} from '../kit/index.js';
import { V, createDabMap, addDab, addDabLine, strokeDabs, jitter } from './vangogh-brush.js';

const wq = (v) => Math.round(v * 2) / 2;

function bbox(pts) {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const p of pts) { if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x; if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }
  return { minX, minY, maxX, maxY };
}

/** 用粗笔触虚线勾一个轮廓（圆头短划，像一笔一笔压出来的边）。 */
function brushOutline(c, pts, smooth, color, lw, dash = [15, 5], offset = 0, closed = true, per = 8) {
  c.save();
  c.strokeStyle = color; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  c.setLineDash(dash); c.lineDashOffset = offset;
  c.beginPath();
  if (smooth) { if (closed) traceSmoothClosed(c, pts, per); else traceSmoothOpen(c, pts, per); }
  else tracePolyline(c, pts, closed);
  c.stroke();
  c.restore();
}

/** 顺一条中心线铺一条厚涂管状笔触：深蓝压底 → 主色实底 → 密集彩色短笔触。 */
function paintTube(c, pts, colors, w, rnd) {
  const curve = pts.length > 2 ? sampleCatmullRom(pts, 8, false) : pts;
  c.save(); c.strokeStyle = V.outline; c.lineWidth = w + 5.6; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); tracePolyline(c, curve, false); c.stroke(); c.restore();
  c.save(); c.strokeStyle = colors[0]; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); tracePolyline(c, curve, false); c.stroke(); c.restore();
  const m = createDabMap();
  for (let i = 1; i < curve.length; i += 1) {
    const a = curve[i - 1]; const b = curve[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (seg < 0.01) continue;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const steps = Math.max(1, Math.round(seg / 5.5));
    for (let k = 0; k < steps; k += 1) {
      const t = (k + 0.5) / steps;
      const x = lerp(a.x, b.x, t); const y = lerp(a.y, b.y, t);
      const col = colors[1 + Math.floor(rnd() * (colors.length - 1))];
      addDab(m, x + jitter(rnd, 0.8), y + jitter(rnd, 0.8), ang + jitter(rnd, 0.12), Math.min(w * 2.1, 14) + jitter(rnd, 2), wq(w * 0.66), col, jitter(rnd, 1.4));
    }
  }
  strokeDabs(c, m);
}

function dot(c, x, y, r, fill, stroke = null, lw = 0) {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

// ---------------------------------------------------------------------------
// 轮组
// ---------------------------------------------------------------------------

function drawWheel(c, wheel, rnd) {
  const cc = wheel.center; const r = wheel.radius;
  c.save();
  // 外胎暗底
  c.beginPath(); c.arc(cc.x, cc.y, r - 3, 0, TAU); c.strokeStyle = V.outline; c.lineWidth = 16; c.stroke();
  c.beginPath(); c.arc(cc.x, cc.y, r - 3, 0, TAU); c.strokeStyle = V.blueDeep; c.lineWidth = 10; c.stroke();
  c.restore();
  const m = createDabMap();
  // 外胎：蓝与青的厚涂短笔触
  const n = 76;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU;
    const rr = r - 3 + jitter(rnd, 1.4);
    const col = i % 7 === 0 ? V.cerulean : (i % 3 === 0 ? V.lightBlue : (i % 3 === 1 ? V.cobalt : V.blue));
    addDab(m, cc.x + Math.cos(a) * rr, cc.y + Math.sin(a) * rr, a + Math.PI / 2 + jitter(rnd, 0.05), 14 + jitter(rnd, 2), i % 4 === 0 ? 6.5 : 5.5, col, jitter(rnd, 2.6));
  }
  // 内圈明黄木轮圈：暖色与车轮同转的明暗笔触
  const nr = 46;
  for (let i = 0; i < nr; i += 1) {
    const a = (i / nr) * TAU + 0.03;
    const rr = wheel.rimRadius - 1 + jitter(rnd, 1.1);
    const col = i % 5 === 0 ? V.yellowLight : (i % 3 === 0 ? V.gold : V.yellow);
    addDab(m, cc.x + Math.cos(a) * rr, cc.y + Math.sin(a) * rr, a + Math.PI / 2 + jitter(rnd, 0.08), 11 + jitter(rnd, 2), i % 5 === 0 ? 4.5 : 3.5, col, jitter(rnd, 2));
  }
  // 圈间一圈青色微光
  for (let i = 0; i < 36; i += 1) {
    const a = (i / 36) * TAU + 0.11;
    const rr = 110 + jitter(rnd, 1);
    addDab(m, cc.x + Math.cos(a) * rr, cc.y + Math.sin(a) * rr, a + Math.PI / 2 + jitter(rnd, 0.12), 8, 3.5, i % 2 ? V.cerulean : V.sky, jitter(rnd, 1.5));
  }
  // 16 根轮辐：完全取自 pose.wheels 的 spokes（随 wheelAngle 转动）
  for (let si = 0; si < wheel.spokes.length; si += 1) {
    const s = wheel.spokes[si];
    const dx = s.to.x - s.from.x; const dy = s.to.y - s.from.y;
    const len = Math.hypot(dx, dy); const ang = Math.atan2(dy, dx);
    for (let k = 0; k < 4; k += 1) {
      const t = 0.12 + k * 0.245;
      addDab(m, s.from.x + dx * t + jitter(rnd, 1), s.from.y + dy * t + jitter(rnd, 1), ang + jitter(rnd, 0.05), len * 0.3, k === 0 ? 3 : 2.5, k % 2 ? V.ivory : V.paleBlue, jitter(rnd, 1.6));
    }
  }
  // 花鼓
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU;
    addDab(m, cc.x + Math.cos(a) * 9, cc.y + Math.sin(a) * 9, a + Math.PI / 2, 8, 5.5, i % 2 ? V.yellow : V.gold, 1);
  }
  addDab(m, cc.x, cc.y, 0.3, 12, 8, V.yellowLight, 1);
  addDab(m, cc.x, cc.y, 1.7, 10, 7, V.orange, -1);
  strokeDabs(c, m);
  dot(c, cc.x, cc.y, 4.2, V.outline);
}

function drawCrank(c, crank, far, rnd) {
  const cols = far ? [V.gold, V.yellow, V.orange] : [V.gold, V.yellowLight, V.yellow, V.orange];
  paintTube(c, [crank.armStart, crank.armEnd], cols, far ? 5.4 : 6.4, rnd);
  const p = crank.pedal;
  const h = Math.max(9, p.bottom.y - p.top.y + 2); const w = p.width + 4;
  c.save(); c.beginPath(); traceRoundedRect(c, p.center.x - w / 2, p.top.y - 1, w, h, 3.2);
  c.fillStyle = far ? V.brownDark : V.brown; c.fill(); c.strokeStyle = V.outline; c.lineWidth = 2.8; c.stroke(); c.restore();
  if (!far) {
    const m = createDabMap();
    addDab(m, p.center.x - 12, p.center.y, 0.05, 16, 3.2, V.gold, 0.8);
    addDab(m, p.center.x + 11, p.center.y, 0.02, 15, 3.0, V.orange, -0.8);
    strokeDabs(c, m);
  }
}

// ---------------------------------------------------------------------------
// 车架 / 传动 / 车座
// ---------------------------------------------------------------------------

function drawFrame(c, bike, rnd) {
  const f = bike.frame; const hb = bike.handlebar;
  paintTube(c, [f.seatStay.front, f.seatStay.rear], [V.cobalt, V.lightBlue, V.cerulean, V.cobalt], 4.8, rnd);
  paintTube(c, [f.chainStay.front, f.chainStay.rear], [V.cobalt, V.lightBlue, V.cerulean, V.cobalt], 5.2, rnd);
  paintTube(c, f.fork.points, [V.blue, V.lightBlue, V.cerulean, V.sky], 5.8, rnd);
  // 主三角：暖金与橙黄，与靛蓝夜空对抗
  paintTube(c, [f.seatTube.top, f.seatTube.bottom], [V.gold, V.yellow, V.yellowLight, V.orange], 6.8, rnd);
  paintTube(c, [f.downTube.rear, f.downTube.front], [V.gold, V.yellowLight, V.yellow, V.orange], 7.2, rnd);
  paintTube(c, [f.topTube.rear, f.topTube.front], [V.gold, V.yellowLight, V.yellow, V.orange], 6.8, rnd);
  paintTube(c, [f.seatCluster, f.seatPostTop], [V.brown, V.gold, V.orange], 4.8, rnd);
  paintTube(c, [f.headTube.top, f.headTube.bottom], [V.lightBlue, V.cerulean, V.sky], 7.8, rnd);
  paintTube(c, [f.steerTop, f.stemClamp], [V.gold, V.yellow, V.yellowLight], 4.8, rnd);
  paintTube(c, hb.points, [V.brown, V.gold, V.yellow, V.orange], 5.6, rnd);
  // 接头小圆
  dot(c, f.bb.x, f.bb.y, 8.5, V.outline); dot(c, f.bb.x, f.bb.y, 6, V.yellow);
  dot(c, f.seatCluster.x, f.seatCluster.y, 6.8, V.outline); dot(c, f.seatCluster.x, f.seatCluster.y, 4.6, V.yellowLight);
  dot(c, f.seatPostTop.x, f.seatPostTop.y, 5, V.outline); dot(c, f.seatPostTop.x, f.seatPostTop.y, 3.2, V.gold);
  dot(c, f.headTube.top.x, f.headTube.top.y, 6.2, V.outline); dot(c, f.headTube.top.x, f.headTube.top.y, 4.2, V.cerulean);
  dot(c, f.headTube.bottom.x, f.headTube.bottom.y, 6.2, V.outline); dot(c, f.headTube.bottom.x, f.headTube.bottom.y, 4.2, V.sky);
  dot(c, f.fork.hub.x, f.fork.hub.y, 7.4, V.outline); dot(c, f.fork.hub.x, f.fork.hub.y, 4.8, V.cream);
  dot(c, f.chainStay.rear.x, f.chainStay.rear.y, 7.4, V.outline); dot(c, f.chainStay.rear.x, f.chainStay.rear.y, 4.8, V.cream);
  // 车把末端与车铃
  dot(c, hb.gripEnd.x, hb.gripEnd.y, 5.6, V.outline); dot(c, hb.gripEnd.x, hb.gripEnd.y, 3.4, V.orange);
  dot(c, hb.bell.x, hb.bell.y, 6.4, V.outline); dot(c, hb.bell.x, hb.bell.y, 4.4, V.yellowLight);
}

function drawChain(c, bike) {
  const chain = bike.chain;
  c.save();
  c.beginPath(); tracePolyline(c, chain.loop, true);
  c.strokeStyle = V.outline; c.lineWidth = 5.2; c.lineJoin = 'round'; c.stroke();
  c.setLineDash([5.5, 4.7]); c.lineDashOffset = -(chain.travel || 0);
  c.strokeStyle = V.yellowLight; c.lineWidth = 2.3; c.stroke();
  c.restore();
}

function drawChainring(c, bike, rnd) {
  const cr = bike.chainring;
  const gear = gearPoints(cr.center, cr.radius + 2, cr.teeth, 4.4, cr.angle);
  c.save(); c.beginPath(); tracePolyline(c, gear, true); c.fillStyle = V.outline; c.fill(); c.restore();
  c.save(); c.beginPath(); c.arc(cr.center.x, cr.center.y, cr.radius - 4, 0, TAU); c.fillStyle = V.gold; c.fill(); c.clip();
  const m = createDabMap();
  for (let i = 0; i < 26; i += 1) {
    const a = (i / 26) * TAU + rnd() * 0.1; const rr = 22 + rnd() * 10;
    addDab(m, cr.center.x + Math.cos(a) * rr, cr.center.y + Math.sin(a) * rr, a + Math.PI / 2 + jitter(rnd, 0.2), 10 + rnd() * 5, 4.5, i % 3 === 0 ? V.yellowLight : (i % 3 === 1 ? V.yellow : V.orange), jitter(rnd, 1.5));
  }
  strokeDabs(c, m); c.restore();
  c.save(); c.beginPath(); c.arc(cr.center.x, cr.center.y, cr.radius - 4, 0, TAU); c.strokeStyle = V.outline; c.lineWidth = 3; c.stroke();
  c.beginPath(); c.arc(cr.center.x, cr.center.y, cr.radius - 15, 0, TAU); c.fillStyle = V.navy1; c.fill(); c.strokeStyle = V.yellowLight; c.lineWidth = 2.2; c.stroke(); c.restore();
  dot(c, cr.center.x, cr.center.y, 5.4, V.yellowLight); dot(c, cr.center.x, cr.center.y, 2.4, V.outline);
  // 飞轮
  const cog = bike.cog;
  c.save(); c.beginPath(); c.arc(cog.center.x, cog.center.y, cog.radius + 2, 0, TAU); c.fillStyle = V.outline; c.fill();
  c.beginPath(); c.arc(cog.center.x, cog.center.y, cog.radius - 1, 0, TAU); c.fillStyle = V.gold; c.fill(); c.restore();
}

function drawSaddle(c, bike, rnd) {
  const s = bike.saddle;
  c.save(); c.beginPath(); traceSmoothClosed(c, s.outline, 8); c.fillStyle = V.brownDark; c.fill(); c.clip();
  const m = createDabMap();
  for (let i = 0; i < 22; i += 1) {
    const p = s.outline[Math.floor(rnd() * s.outline.length)];
    addDab(m, lerp(p.x, s.center.x, rnd() * 0.8), lerp(p.y, s.center.y, rnd() * 0.5), -0.25 + jitter(rnd, 0.3), 14 + rnd() * 8, 4.5, i % 3 === 0 ? V.brown : (i % 3 === 1 ? V.orange : V.gold), jitter(rnd, 2));
  }
  strokeDabs(c, m); c.restore();
  brushOutline(c, s.outline, true, V.outline, 3.8, [12, 4], 0, true, 8);
}

// ---------------------------------------------------------------------------
// 鹈鹕：腿、尾、躯干、颈、头、喙、翼、眼
// ---------------------------------------------------------------------------

function drawLeg(c, leg, far, rnd) {
  const base = far ? ['#a25d2a', '#c77a2f', '#8e5024'] : ['#e08c2e', '#f3ad40', '#cb7521'];
  const hi = far ? V.gold : V.yellowLight;
  paintTube(c, [leg.hip, leg.hock], [base[0], base[1], base[2], hi], far ? 9.2 : 10.5, rnd);
  paintTube(c, [leg.hock, leg.ankle], [base[0], base[1], base[2]], far ? 6.4 : 7.2, rnd);
  dot(c, leg.hock.x, leg.hock.y, far ? 7.6 : 8.8, V.outline);
  dot(c, leg.hock.x, leg.hock.y, far ? 5.2 : 6.2, far ? '#c77a2f' : '#f0aa3e');
  dot(c, leg.hock.x - 1.6, leg.hock.y - 1.8, 1.9, V.yellowPale);
  dot(c, leg.ankle.x, leg.ankle.y, far ? 4.8 : 5.4, V.outline);
  dot(c, leg.ankle.x, leg.ankle.y, far ? 3.0 : 3.4, far ? '#c77a2f' : '#f3ad40');
  // 蹼足
  const f = leg.foot;
  c.save(); c.beginPath(); traceSmoothClosed(c, f.outline, 8); c.fillStyle = far ? '#b8702d' : '#e08f30'; c.fill(); c.clip();
  const bb = bbox(f.outline);
  const m = createDabMap();
  for (let gy = bb.minY; gy <= bb.maxY; gy += 6) {
    for (let gx = bb.minX; gx <= bb.maxX; gx += 7) {
      const px = gx + jitter(rnd, 3); const py = gy + jitter(rnd, 2.4);
      if (!pointInPolygon({ x: px, y: py }, f.outline)) continue;
      const col = rnd() < 0.4 ? V.yellowLight : (rnd() < 0.6 ? V.yellow : V.orange);
      addDab(m, px, py, -0.15 + jitter(rnd, 0.3), 10 + rnd() * 5, 4.0, far ? (rnd() < 0.5 ? V.gold : V.orange) : col, jitter(rnd, 1.6));
    }
  }
  strokeDabs(c, m); c.restore();
  brushOutline(c, f.outline, true, V.outline, 3.2, [11, 3.4], 0, true, 8);
  c.save(); c.strokeStyle = V.outline; c.lineWidth = 2.4; c.lineCap = 'round'; c.setLineDash([9, 3]);
  for (const toe of f.toes) { c.beginPath(); c.moveTo(toe.base.x, toe.base.y); c.quadraticCurveTo(toe.mid.x, toe.mid.y - 2, toe.tip.x, toe.tip.y); c.stroke(); }
  c.restore();
  // 股羽（象牙白羽裤）以短笔触堆出
  const hip = leg.hip; const hock = leg.hock;
  const mid = { x: lerp(hip.x, hock.x, 0.18) - 6, y: lerp(hip.y, hock.y, 0.18) - 12 };
  const tip = { x: lerp(hip.x, hock.x, 0.5), y: lerp(hip.y, hock.y, 0.5) };
  const leaf = leafOutline(hip, mid, tip, far ? 28 : 32, 14, 0.34);
  c.save(); c.beginPath(); tracePolyline(c, leaf.polygon, true); c.fillStyle = far ? '#b9c6cc' : '#e3e5d8'; c.fill(); c.clip();
  const tm = createDabMap();
  for (let k = 0; k < 16; k += 1) {
    const t = 0.05 + rnd() * 0.85; const q = quadraticPoint(hip, mid, tip, t); const q2 = quadraticPoint(hip, mid, tip, Math.min(1, t + 0.04));
    const ang = Math.atan2(q2.y - q.y, q2.x - q.x);
    const off = (rnd() * 2 - 1) * 14;
    addDab(tm, q.x - Math.sin(ang) * off, q.y + Math.cos(ang) * off, ang + jitter(rnd, 0.15), 14 + rnd() * 6, 4.5, rnd() < 0.55 ? V.ivory : (rnd() < 0.5 ? V.cream : V.paleBlue), jitter(rnd, 1.8));
  }
  strokeDabs(c, tm); c.restore();
  brushOutline(c, leaf.polygon, false, V.outline, 3.2, [10, 3.4]);
}

function drawTail(c, pel, rnd) {
  const fe = pel.tailFeathers;
  for (let i = fe.length - 1; i >= 0; i -= 1) {
    const f = fe[i];
    const leaf = leafOutline(f.base, f.control, f.tip, f.width * 1.36, 16, 0.4);
    const fill = i % 2 === 0 ? '#1c4380' : '#2b5da8';
    c.save(); c.beginPath(); tracePolyline(c, leaf.polygon, true); c.fillStyle = fill; c.fill(); c.clip();
    const m = createDabMap();
    const cols = i % 2 === 0 ? [V.cobalt, V.lightBlue, V.cerulean, V.navy3] : [V.cerulean, V.sky, V.paleBlue, V.lightBlue];
    for (let k = 0; k < 26; k += 1) {
      const t = 0.06 + rnd() * 0.86;
      const q = quadraticPoint(f.base, f.control, f.tip, t);
      const q2 = quadraticPoint(f.base, f.control, f.tip, Math.min(1, t + 0.04));
      const ang = Math.atan2(q2.y - q.y, q2.x - q.x);
      const off = (rnd() * 2 - 1) * f.width * 0.55;
      addDab(m, q.x - Math.sin(ang) * off, q.y + Math.cos(ang) * off, ang + jitter(rnd, 0.12), 10 + rnd() * 6, 4 + (k % 2) * 0.5, cols[Math.floor(rnd() * cols.length)], jitter(rnd, 1.5));
    }
    strokeDabs(c, m); c.restore();
    brushOutline(c, leaf.polygon, false, V.outline, 3.6, [12, 4]);
    const shaft = sampleQuadratic(f.base, f.control, f.tip, 10);
    c.save(); c.strokeStyle = V.yellowLight; c.lineWidth = 1.8; c.setLineDash([6, 4]); c.beginPath(); tracePolyline(c, shaft.slice(2, 8), false); c.stroke(); c.restore();
  }
}

function drawTorso(c, pel, rnd) {
  const outline = pel.torso.outline; const tc = pel.torso.center; const ang0 = pel.torso.angle;
  c.save(); c.beginPath(); traceSmoothClosed(c, outline, 8); c.fillStyle = '#b9cbd6'; c.fill(); c.clip();
  const m = createDabMap();
  const ux = Math.cos(ang0); const uy = Math.sin(ang0);
  const nx = -uy; const ny = ux;
  for (let v = -78; v <= 78; v += 9) {
    for (let u = -136; u <= 136; u += 12.5) {
      const ju = jitter(rnd, 5); const jv = jitter(rnd, 3.5);
      const x = tc.x + ux * (u + ju) + nx * (v + jv);
      const y = tc.y + uy * (u + ju) + ny * (v + jv);
      const vv = v + jv + jitter(rnd, 4);
      let col;
      if (vv < -34) col = rnd() < 0.55 ? V.ivory : (rnd() < 0.5 ? V.cream : V.paleBlue);
      else if (vv < 6) col = rnd() < 0.45 ? V.ivory : (rnd() < 0.5 ? V.paleBlue : '#d8dfd2');
      else if (vv < 36) col = rnd() < 0.5 ? V.paleBlue : (rnd() < 0.5 ? V.sky : '#8fb2d0');
      else col = rnd() < 0.5 ? '#6790bd' : (rnd() < 0.5 ? V.cerulean : '#5179ae');
      if (rnd() < 0.055) col = V.yellowLight;
      const a = ang0 + (vv / 80) * 0.36 + jitter(rnd, 0.16);
      addDab(m, x, y, a, 17 + rnd() * 11, 5.5 + (rnd() < 0.35 ? 1 : 0), col, jitter(rnd, 2.4));
    }
  }
  strokeDabs(c, m);
  c.restore();
  brushOutline(c, outline, true, V.outline, 5.2, [17, 4.5], 2, true, 8);
  // 背部受月光的一线明黄
  c.save(); c.strokeStyle = V.yellowLight; c.lineWidth = 3.2; c.lineCap = 'round'; c.setLineDash([11, 7]);
  c.beginPath(); c.moveTo(pel.torso.back.x + 6, pel.torso.back.y + 18); c.quadraticCurveTo(pel.torso.chest.x - 46, pel.torso.chest.y - 6, pel.torso.chest.x - 4, pel.torso.chest.y - 2); c.stroke(); c.restore();
}

function drawNeck(c, pel, rnd) {
  const n = pel.neck;
  c.save(); c.beginPath(); traceSmoothClosed(c, n.outline, 6); c.fillStyle = '#c4d2d8'; c.fill(); c.clip();
  const m = createDabMap();
  for (let i = 1; i < n.points.length - 1; i += 1) {
    const p = n.points[i]; const pn = n.points[i + 1]; const pp = n.points[i - 1];
    const tan = Math.atan2(pn.y - pp.y, pn.x - pp.x);
    const nxx = -Math.sin(tan); const nyy = Math.cos(tan);
    const hw = Math.hypot(n.left[i].x - n.right[i].x, n.left[i].y - n.right[i].y) / 2;
    const lanes = [-0.74, -0.25, 0.25, 0.74];
    for (let li = 0; li < lanes.length; li += 1) {
      const L = lanes[li];
      if (rnd() < 0.1) continue;
      const off = L * hw + jitter(rnd, 2.6);
      const col = L < -0.3 ? (rnd() < 0.55 ? V.ivory : V.cream) : (L < 0.1 ? (rnd() < 0.5 ? V.ivory : V.paleBlue) : (rnd() < 0.5 ? V.sky : V.paleBlue));
      addDab(m, p.x + nxx * off + jitter(rnd, 2), p.y + nyy * off + jitter(rnd, 2), tan + jitter(rnd, 0.14), 13 + rnd() * 6, 5.2, col, jitter(rnd, 1.8));
    }
  }
  strokeDabs(c, m);
  c.restore();
  brushOutline(c, n.outline, true, V.outline, 4.6, [14, 4], 0, true, 6);
  // 颈上几道细羽纹
  c.save(); c.strokeStyle = 'rgba(15,35,70,0.55)'; c.lineWidth = 1.8; c.lineCap = 'round';
  for (let i = 3; i < n.points.length - 2; i += 3) {
    const l = n.left[i]; const r = n.right[i]; const c0 = n.points[i];
    c.beginPath(); c.moveTo(l.x, l.y); c.quadraticCurveTo(c0.x + (c0.x - (l.x + r.x) / 2) * 0.25, c0.y + 3, r.x, r.y); c.stroke();
  }
  c.restore();
}

function drawCrest(c, pel, rnd) {
  const crest = pel.crest;
  for (let i = crest.length - 1; i >= 0; i -= 1) {
    const f = crest[i];
    const leaf = leafOutline(f.base, f.control, f.tip, f.width * 1.3, 14, 0.4);
    c.save(); c.beginPath(); tracePolyline(c, leaf.polygon, true); c.fillStyle = i === 2 ? '#d18a2c' : (i === 1 ? '#1f4685' : '#2f63b5'); c.fill(); c.clip();
    const m = createDabMap();
    for (let k = 0; k < 10; k += 1) {
      const t = 0.1 + rnd() * 0.8; const q = quadraticPoint(f.base, f.control, f.tip, t); const q2 = quadraticPoint(f.base, f.control, f.tip, Math.min(1, t + 0.05));
      const ang = Math.atan2(q2.y - q.y, q2.x - q.x);
      addDab(m, q.x + jitter(rnd, 3), q.y + jitter(rnd, 2.5), ang + jitter(rnd, 0.15), 11 + rnd() * 5, 4, i === 2 ? (k % 2 ? V.yellowLight : V.yellow) : (k % 2 ? V.cerulean : V.lightBlue), jitter(rnd, 1.4));
    }
    strokeDabs(c, m); c.restore();
    brushOutline(c, leaf.polygon, false, V.outline, 3.0, [10, 3.4]);
  }
}

function drawHead(c, pel, rnd) {
  const h = pel.head;
  c.save(); c.beginPath(); c.ellipse(h.center.x, h.center.y, h.rx * 1.1, h.ry * 1.04, h.angle, 0, TAU); c.fillStyle = '#dfe4d9'; c.fill(); c.clip();
  const m = createDabMap();
  for (let ring = 0; ring < 4; ring += 1) {
    const rr = 7 + ring * 8.4;
    const count = Math.max(6, Math.floor((TAU * rr) / 8.6));
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * TAU + ring * 0.4 + jitter(rnd, 0.12);
      const x = h.center.x + Math.cos(a) * rr + jitter(rnd, 2);
      const y = h.center.y + Math.sin(a) * rr * 0.92 + jitter(rnd, 2);
      const col = ring === 0 ? (rnd() < 0.6 ? V.cream : V.ivory) : ring === 1 ? (rnd() < 0.5 ? V.ivory : V.paleBlue) : (rnd() < 0.5 ? V.paleBlue : V.sky);
      addDab(m, x, y, a + Math.PI / 2 + jitter(rnd, 0.2), 12 + rnd() * 6, 5.0, col, jitter(rnd, 1.8));
    }
  }
  for (let i = 0; i < 4; i += 1) addDab(m, h.center.x - 14 + jitter(rnd, 5), h.center.y + 11 + jitter(rnd, 4), -0.4 + jitter(rnd, 0.2), 10, 4.5, i % 2 ? V.yellowLight : V.gold, 1.5);
  strokeDabs(c, m); c.restore();
  c.save(); c.beginPath(); c.ellipse(h.center.x, h.center.y, h.rx * 1.1, h.ry * 1.04, h.angle, 0, TAU);
  c.strokeStyle = V.outline; c.lineWidth = 4.6; c.lineCap = 'round'; c.stroke(); c.restore();
}

function drawBeak(c, pel, rnd) {
  // ---- 喉囊：金橙弧线厚涂
  const pouch = pel.pouch;
  c.save(); c.beginPath(); traceSmoothClosed(c, pouch.outline, 8); c.fillStyle = '#d9952c'; c.fill(); c.clip();
  const m = createDabMap();
  const base = pel.beak.upperBase;
  for (let y = 306; y <= 422; y += 8.5) {
    for (let x = 680; x <= 862; x += 11) {
      const px = x + jitter(rnd, 4.5); const py = y + jitter(rnd, 3.5);
      if (!pointInPolygon({ x: px, y: py }, pouch.outline)) continue;
      const a = Math.atan2(py - base.y + 16, px - base.x) + Math.PI / 2;
      const v = (py - 310) / 110;
      let col; const rr = rnd();
      if (v < 0.3) col = rr < 0.5 ? V.yellowLight : (rr < 0.72 ? V.yellow : V.ivory);
      else if (v < 0.65) col = rr < 0.4 ? V.yellow : (rr < 0.7 ? V.gold : V.yellowLight);
      else col = rr < 0.4 ? V.gold : (rr < 0.7 ? V.orange : V.orangeDeep);
      addDab(m, px, py, a + jitter(rnd, 0.15), 14 + rnd() * 7, 5.5 + (rnd() < 0.4 ? 1 : 0), col, jitter(rnd, 2.6));
    }
  }
  strokeDabs(c, m); c.restore();
  brushOutline(c, pouch.outline, true, V.outline, 4.8, [16, 4], 0, true, 8);
  // ---- 下喙
  const lb = pel.lowerBeak;
  c.save(); c.beginPath(); traceSmoothClosed(c, lb.outline, 6); c.fillStyle = '#cf8824'; c.fill(); c.clip();
  const m2 = createDabMap();
  const lbb = bbox(lb.outline);
  for (let i = 0; i < 26; i += 1) {
    const px = lerp(lbb.minX, lbb.maxX, rnd()); const py = lerp(lbb.minY, lbb.maxY, rnd());
    if (!pointInPolygon({ x: px, y: py }, lb.outline)) continue;
    addDab(m2, px, py, 0.24 + jitter(rnd, 0.08), 11 + rnd() * 5, 3.6, rnd() < 0.5 ? V.orange : V.gold, jitter(rnd, 1.4));
  }
  strokeDabs(c, m2); c.restore();
  brushOutline(c, lb.outline, true, V.outline, 3.4, [12, 3.4], 0, true, 6);
  // ---- 上喙：鹅黄与铬黄的长短笔触
  const ub = pel.upperBeak;
  c.save(); c.beginPath(); tracePolyline(c, ub.outline, true); c.fillStyle = '#efbf3a'; c.fill(); c.clip();
  const m3 = createDabMap();
  const ubx = bbox(ub.outline);
  for (let y = ubx.minY + 2; y <= ubx.maxY; y += 7.5) {
    for (let x = ubx.minX + 4; x <= ubx.maxX; x += 10) {
      const px = x + jitter(rnd, 4); const py = y + jitter(rnd, 3);
      if (!pointInPolygon({ x: px, y: py }, ub.outline)) continue;
      const upper = py < 294;
      let col; const rr = rnd();
      if (upper) col = rr < 0.42 ? V.yellowLight : (rr < 0.7 ? V.yellow : (rr < 0.86 ? V.yellowPale : V.gold));
      else col = rr < 0.45 ? V.yellow : (rr < 0.75 ? V.gold : V.orange);
      addDab(m3, px, py, 0.27 + (py - 300) * 0.0016 + jitter(rnd, 0.12), 14 + rnd() * 7, 4.8 + (rnd() < 0.4 ? 0.5 : 0), col, jitter(rnd, 2.2));
    }
  }
  strokeDabs(c, m3); c.restore();
  brushOutline(c, ub.outline, false, V.outline, 4.8, [15, 4]);
  // 喙脊高光与钩尖
  c.save(); c.strokeStyle = V.ivory; c.lineWidth = 2.8; c.lineCap = 'round'; c.setLineDash([12, 6]);
  c.beginPath(); traceSmoothOpen(c, ub.ridge, 6); c.stroke(); c.restore();
  dot(c, pel.beak.hookTip.x, pel.beak.hookTip.y, 3.6, V.outline);
  const ns = pel.beak.nostril;
  c.save(); c.translate(ns.x, ns.y); c.rotate(ns.angle); c.beginPath(); c.ellipse(0, 0, ns.rx * 0.6, ns.ry * 1.05, 0, 0, TAU); c.fillStyle = V.outline; c.fill(); c.restore();
}

function drawEye(c, pel, rnd) {
  const e = pel.eyes.near; const x = e.center.x; const y = e.center.y;
  dot(c, x, y, 11.4, '#e9e0c6', V.outline, 3.4);
  const g = c.createRadialGradient(x + 1.5, y + 1.5, 1, x + 1.5, y + 1.5, 7);
  g.addColorStop(0, '#ffe173'); g.addColorStop(0.5, '#d4a53a'); g.addColorStop(1, '#6b6a3a');
  c.beginPath(); c.arc(x + 1.5, y + 1.0, 6.5, 0, TAU); c.fillStyle = g; c.fill();
  c.beginPath(); c.arc(x + 1.5, y + 1.0, 3.6, 0, TAU); c.fillStyle = '#0b1426'; c.fill();
  c.beginPath(); c.arc(x - 0.8, y - 1.2, 1.7, 0, TAU); c.fillStyle = '#fff8dd'; c.fill();
  // 上眼睑一线：半垂、沉静
  c.save(); c.beginPath(); c.arc(x, y, 11.4, Math.PI * 1.05, Math.PI * 1.95); c.strokeStyle = V.outline; c.lineWidth = 4.6; c.lineCap = 'round'; c.stroke(); c.restore();
  // 眉上一抹金
  const m = createDabMap();
  addDab(m, x - 11, y - 15, -0.2, 13, 3.4, V.yellowLight, 2);
  addDab(m, x + 7, y - 16, 0.15, 12, 3.2, V.gold, -1.6);
  strokeDabs(c, m);
  // 远侧眼：小小一线
  const f = pel.eyes.far.center;
  c.beginPath(); c.arc(f.x, f.y + 1, 5.2, 0.2, Math.PI - 0.2); c.strokeStyle = V.outline; c.lineWidth = 2.8; c.lineCap = 'round'; c.stroke();
}

function drawWingFar(c, wing, rnd) {
  for (let i = wing.primaries.length - 1; i >= 0; i -= 1) {
    const f = wing.primaries[i];
    const leaf = leafOutline(f.base, f.control, f.tip, f.width * 1.25, 12, 0.4);
    c.save(); c.beginPath(); tracePolyline(c, leaf.polygon, true); c.fillStyle = '#1a3a70'; c.fill(); c.restore();
    brushOutline(c, leaf.polygon, false, V.outline, 2.8, [9, 4]);
  }
  c.save(); c.beginPath(); traceSmoothClosed(c, wing.covertsOutline, 6); c.fillStyle = '#6f93b8'; c.fill();
  c.strokeStyle = V.outline; c.lineWidth = 3; c.stroke(); c.restore();
}

function drawWingNear(c, wing, rnd) {
  // 初级飞羽
  const prim = wing.primaries;
  for (let i = prim.length - 1; i >= 0; i -= 1) {
    const f = prim[i];
    const leaf = leafOutline(f.base, f.control, f.tip, f.width * 1.36, 16, 0.4);
    c.save(); c.beginPath(); tracePolyline(c, leaf.polygon, true); c.fillStyle = i % 2 === 0 ? '#1c4382' : '#2b5da8'; c.fill(); c.clip();
    const m = createDabMap();
    const cols = i % 2 === 0 ? [V.cobalt, V.lightBlue, V.cerulean, V.navy3] : [V.cerulean, V.sky, V.paleBlue, V.lightBlue];
    for (let k = 0; k < 26; k += 1) {
      const t = 0.05 + rnd() * 0.88;
      const q = quadraticPoint(f.base, f.control, f.tip, t);
      const q2 = quadraticPoint(f.base, f.control, f.tip, Math.min(1, t + 0.04));
      const ang = Math.atan2(q2.y - q.y, q2.x - q.x);
      const off = (rnd() * 2 - 1) * f.width * 0.54;
      addDab(m, q.x - Math.sin(ang) * off, q.y + Math.cos(ang) * off, ang + jitter(rnd, 0.12), 11 + rnd() * 6, 4.5 + (k % 2) * 0.5, cols[Math.floor(rnd() * cols.length)], jitter(rnd, 1.5));
    }
    strokeDabs(c, m); c.restore();
    brushOutline(c, leaf.polygon, false, V.outline, 3.6, [11, 3.5]);
    const shaft = sampleQuadratic(f.base, f.control, f.tip, 10);
    c.save(); c.strokeStyle = V.yellowLight; c.lineWidth = 1.9; c.setLineDash([6, 4]); c.beginPath(); tracePolyline(c, shaft.slice(1, 9), false); c.stroke(); c.restore();
  }
  // 覆羽
  const outline = wing.covertsOutline;
  const bb = bbox(outline);
  c.save(); c.beginPath(); traceSmoothClosed(c, outline, 6); c.fillStyle = '#cfd9da'; c.fill(); c.clip();
  const m = createDabMap();
  const dirA = Math.atan2(wing.hand.y - wing.shoulder.y, wing.hand.x - wing.shoulder.x);
  const ux = Math.cos(dirA); const uy = Math.sin(dirA); const nx = -uy; const ny = ux;
  for (let gy = bb.minY; gy <= bb.maxY; gy += 8.5) {
    for (let gx = bb.minX; gx <= bb.maxX; gx += 11) {
      const px = gx + jitter(rnd, 4.5); const py = gy + jitter(rnd, 3.5);
      if (!pointInPolygon({ x: px, y: py }, outline)) continue;
      const v = (px - wing.shoulder.x) * nx + (py - wing.shoulder.y) * ny;
      let col;
      if (v > 54) col = rnd() < 0.5 ? V.blue : (rnd() < 0.5 ? V.cobalt : V.lightBlue);
      else if (v > 32) col = rnd() < 0.4 ? V.lightBlue : (rnd() < 0.6 ? V.sky : V.cerulean);
      else if (v > 8) col = rnd() < 0.55 ? V.ivory : (rnd() < 0.5 ? V.paleBlue : V.sky);
      else col = rnd() < 0.5 ? V.cream : (rnd() < 0.5 ? V.ivory : V.yellowPale);
      if (rnd() < 0.05) col = V.yellowLight;
      addDab(m, px, py, dirA + 0.28 * Math.sin(px * 0.018 + py * 0.01) + jitter(rnd, 0.18), 16 + rnd() * 8, 5.2 + (rnd() < 0.4 ? 1 : 0), col, jitter(rnd, 2.2));
    }
  }
  strokeDabs(c, m); c.restore();
  brushOutline(c, outline, true, V.outline, 4.8, [15, 4], 0, true, 6);
}

// ---------------------------------------------------------------------------
// 入口
// ---------------------------------------------------------------------------

/** 依据共享 pose 画出厚涂油画风的鹈鹕 × 自行车。 */
export function drawVangoghHero(c, pose, local = 3, t = 0) {
  if (!pose || !pose.pelican || !pose.bike) return;
  const pel = pose.pelican; const bike = pose.bike;
  const rnd = seededRandom('vangogh-hero-1889');
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  // 车轮下的蓝黑影子笔触
  const sh = createDabMap();
  for (const key of ['rear', 'front']) {
    const w = bike.wheels[key];
    for (let i = 0; i < 26; i += 1) {
      const a = rnd() * TAU; const rr = Math.sqrt(rnd());
      addDab(sh, w.center.x + Math.cos(a) * rr * 98, w.contact.y + 8 + Math.sin(a) * rr * 10, (rnd() - 0.5) * 0.3, 16 + rnd() * 10, wq(5.5 + rnd() * 2), rnd() < 0.5 ? '#1a2b4e' : '#243a62', (rnd() - 0.5) * 3);
    }
  }
  strokeDabs(c, sh, 0.85);
  // 远侧肢体
  drawLeg(c, pel.legs.far, true, rnd);
  drawCrank(c, bike.farCrank, true, rnd);
  drawWingFar(c, pel.wings.far, rnd);
  // 轮组与车架
  drawWheel(c, bike.wheels.rear, rnd);
  drawWheel(c, bike.wheels.front, rnd);
  drawFrame(c, bike, rnd);
  drawChain(c, bike);
  drawChainring(c, bike, rnd);
  drawSaddle(c, bike, rnd);
  drawCrank(c, bike.nearCrank, false, rnd);
  // 鹈鹕
  drawTail(c, pel, rnd);
  drawTorso(c, pel, rnd);
  drawLeg(c, pel.legs.near, false, rnd);
  drawNeck(c, pel, rnd);
  drawCrest(c, pel, rnd);
  drawHead(c, pel, rnd);
  drawBeak(c, pel, rnd);
  drawEye(c, pel, rnd);
  drawWingNear(c, pel.wings.near, rnd);
  c.restore();
}
