/**
 * 玛雅抄本专属重绘：神圣图腾大眼羽冠鹈鹕 + 抄本几何纹样单车。
 * 完全基于 env.pose 的关节/轮廓点实时绘制（与共享 rig 同姿），不使用任何固定坐标的英雄图形。
 */

import {
  TAU, clamp, sampleQuadratic, tracePolyline, traceSmoothClosed, traceRoundedRect,
} from '../kit/index.js';
import { MAYA } from './maya-glyphs.js';

const INK = MAYA.ink;

function smoothClosed(c, pts) { traceSmoothClosed(c, pts, 8); }
function polyClosed(c, pts) { tracePolyline(c, pts, true); }

function fillStroke(c, trace, fill, stroke, lw) {
  c.beginPath(); trace(c);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
}

function circle(c, x, y, r, fill, stroke = null, lw = 3) {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

function strokePts(c, pts, color, lw, closed = false) {
  c.beginPath(); tracePolyline(c, pts, closed);
  c.strokeStyle = color; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
}

/** 沿二次贝塞尔生成一片有宽度的羽毛（圆润墨线勾廓）。 */
function plume(c, base, control, tip, width, fill, inkCol = INK, shaft = null, lw = 4.2) {
  const q = sampleQuadratic(base, control, tip, 12);
  const left = []; const right = [];
  for (let i = 0; i < q.length; i += 1) {
    const u = i / (q.length - 1);
    const a = q[Math.max(0, i - 1)]; const b = q[Math.min(q.length - 1, i + 1)];
    const tx = b.x - a.x; const ty = b.y - a.y; const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len; const ny = tx / len;
    const w = width * Math.pow(Math.sin(Math.PI * clamp(u, 0.03, 0.97)), 0.62) * (0.55 + 0.45 * u);
    left.push({ x: q[i].x + nx * w, y: q[i].y + ny * w });
    right.push({ x: q[i].x - nx * w, y: q[i].y - ny * w });
  }
  const outline = left.concat(right.reverse());
  c.beginPath(); tracePolyline(c, outline, true);
  c.fillStyle = fill; c.fill();
  c.strokeStyle = inkCol; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke();
  if (shaft) {
    c.beginPath(); tracePolyline(c, q.slice(1, q.length - 1), false);
    c.strokeStyle = shaft; c.lineWidth = Math.max(1.4, lw * 0.55); c.lineCap = 'round'; c.stroke();
  }
}

// ============================ 车轮 ============================

function drawWheel(c, wheel, k = 1) {
  const { center, radius: R, angle } = wheel;
  const cx = center.x; const cy = center.y;
  // 胎环
  c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.arc(cx, cy, R - 15, 0, TAU, true);
  c.fillStyle = MAYA.red; c.fill('evenodd');
  c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.strokeStyle = INK; c.lineWidth = 5.4; c.stroke();
  c.beginPath(); c.arc(cx, cy, R - 15, 0, TAU); c.strokeStyle = INK; c.lineWidth = 3.6; c.stroke();
  // 胎纹短划（随轮转）
  c.strokeStyle = MAYA.ochreLight; c.lineWidth = 3; c.lineCap = 'round';
  for (let i = 0; i < 16; i += 1) {
    const a = angle + i * TAU / 16 + 0.1;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * (R - 11), cy + Math.sin(a) * (R - 11));
    c.lineTo(cx + Math.cos(a + 0.05) * (R - 4), cy + Math.sin(a + 0.05) * (R - 4));
    c.stroke();
  }
  // 赭金轮圈
  c.beginPath(); c.arc(cx, cy, R - 16, 0, TAU); c.arc(cx, cy, R - 24, 0, TAU, true);
  c.fillStyle = MAYA.ochre; c.fill('evenodd');
  c.beginPath(); c.arc(cx, cy, R - 24, 0, TAU); c.strokeStyle = INK; c.lineWidth = 3.2; c.stroke();
  // 轮圈上的四枚玉饰（随轮转）
  for (let i = 0; i < 4; i += 1) {
    const a = angle + i * TAU / 4;
    circle(c, cx + Math.cos(a) * (R - 20), cy + Math.sin(a) * (R - 20), 5.2 * k, i % 2 ? MAYA.jade : MAYA.cream, INK, 2.2);
  }
  // 辐条（16 根真实旋转）
  for (let i = 0; i < wheel.spokes.length; i += 1) {
    const s = wheel.spokes[i];
    c.beginPath(); c.moveTo(s.from.x, s.from.y); c.lineTo(s.to.x, s.to.y);
    c.strokeStyle = INK; c.lineWidth = 3.1; c.lineCap = 'round'; c.stroke();
    if (i % 2 === 0) circle(c, s.to.x, s.to.y, 4.4 * k, MAYA.ochreLight, INK, 1.9);
    else circle(c, s.to.x, s.to.y, 3.0 * k, MAYA.cream, INK, 1.5);
  }
  // 花鼓：蓝玉盘 + 金心
  circle(c, cx, cy, 17 * k, MAYA.blue, INK, 4.6);
  circle(c, cx, cy, 10.5 * k, MAYA.ochre, INK, 2.8);
  for (let i = 0; i < 6; i += 1) {
    const a = angle + i * TAU / 6;
    circle(c, cx + Math.cos(a) * 6.2, cy + Math.sin(a) * 6.2, 1.5, INK);
  }
  circle(c, cx, cy, 3.4, INK);
}

// ============================ 车架 ============================

function tubePass(c, tubes, outline = true) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (outline) {
    for (const t of tubes) {
      c.beginPath(); tracePolyline(c, t.pts, false);
      c.strokeStyle = INK; c.lineWidth = t.w + 7.2; c.stroke();
    }
  }
  for (const t of tubes) {
    c.beginPath(); tracePolyline(c, t.pts, false);
    c.strokeStyle = t.fill; c.lineWidth = t.w; c.stroke();
  }
}

function drawBikeFrame(c, bike) {
  const f = bike.frame;
  const tubes = [
    { pts: [f.seatStay.front, f.seatStay.rear], w: 8.5, fill: MAYA.blue },
    { pts: [f.chainStay.front, f.chainStay.rear], w: 8.5, fill: MAYA.blue },
    { pts: [f.downTube.rear, f.downTube.front], w: 12.5, fill: MAYA.ochre },
    { pts: [f.seatTube.top, f.seatTube.bottom], w: 11.5, fill: MAYA.ochre },
    { pts: [f.topTube.rear, f.topTube.front], w: 12.5, fill: MAYA.ochre },
    { pts: f.fork.points, w: 9, fill: MAYA.jade },
    { pts: [f.headTube.top, f.headTube.bottom], w: 13, fill: MAYA.red },
    { pts: [f.stem.base, f.stem.clamp], w: 8.5, fill: MAYA.ochre },
  ];
  tubePass(c, tubes, true);

  // 管身纹样：金底上的朱砂点横 / 回纹菱形
  const along = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  // 上管：三枚朱砂菱纹
  for (const t of [0.24, 0.5, 0.76]) {
    const p = along(f.topTube.rear, f.topTube.front, t);
    c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(f.topTube.front.y - f.topTube.rear.y, f.topTube.front.x - f.topTube.rear.x));
    c.beginPath(); c.moveTo(-7, 0); c.lineTo(0, -4); c.lineTo(7, 0); c.lineTo(0, 4); c.closePath();
    c.fillStyle = MAYA.red; c.fill(); c.restore();
  }
  // 下管：蓝点横
  for (const t of [0.26, 0.46, 0.66]) {
    const p = along(f.downTube.rear, f.downTube.front, t);
    circle(c, p.x, p.y, 3.4, MAYA.blueDark, INK, 1.4);
  }
  // 座管：蓝金菱形
  for (const t of [0.36, 0.64]) {
    const p = along(f.seatTube.top, f.seatTube.bottom, t);
    c.beginPath(); c.arc(p.x, p.y, 3.6, 0, TAU); c.fillStyle = MAYA.blue; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke();
  }
  // 头管：赭金箍环
  for (const t of [0.28, 0.72]) {
    const p = along(f.headTube.top, f.headTube.bottom, t);
    circle(c, p.x, p.y, 4.4, MAYA.ochreLight, INK, 1.8);
  }
  // 接头玉钉
  for (const p of [f.seatCluster, f.bb, f.topTubeFront, f.headTop, f.headBottom, f.fork.crown]) {
    circle(c, p.x, p.y, 6.6, MAYA.ochreLight, INK, 2.8);
    circle(c, p.x, p.y, 2.6, MAYA.red);
  }
}

function drawChain(c, bike) {
  const chain = bike.chain;
  const loop = chain.loop;
  strokePts(c, loop, INK, 5.2, true);
  c.save();
  c.setLineDash([3.4, 5.8]);
  c.lineDashOffset = -chain.travel * 0.35;
  strokePts(c, loop, MAYA.ochreLight, 2.6, true);
  c.restore();
  // 链条走向小箭头感（金点）
  for (let i = 0; i < loop.length; i += 3) circle(c, loop[i].x, loop[i].y, 1.9, MAYA.ochre);
}

function drawChainring(c, bike) {
  const ring = bike.chainring;
  const cx = ring.center.x; const cy = ring.center.y;
  // 齿
  c.strokeStyle = INK; c.lineWidth = 3.6; c.lineCap = 'round';
  for (let i = 0; i < 36; i += 1) {
    const a = ring.angle + i * TAU / 36;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * (ring.radius + 1), cy + Math.sin(a) * (ring.radius + 1));
    c.lineTo(cx + Math.cos(a) * (ring.radius + 6.2), cy + Math.sin(a) * (ring.radius + 6.2));
    c.stroke();
  }
  circle(c, cx, cy, ring.radius, MAYA.blue, INK, 4.4);
  circle(c, cx, cy, ring.radius - 10, MAYA.ochre, INK, 2.8);
  // 六辐旋转（真实 angle）
  for (let i = 0; i < 6; i += 1) {
    const a = ring.angle + i * TAU / 6;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8);
    c.lineTo(cx + Math.cos(a) * (ring.radius - 12), cy + Math.sin(a) * (ring.radius - 12));
    c.strokeStyle = INK; c.lineWidth = 4.2; c.lineCap = 'round'; c.stroke();
    c.beginPath(); c.arc(cx + Math.cos(a) * (ring.radius - 6.5), cy + Math.sin(a) * (ring.radius - 6.5), 3.2, 0, TAU);
    c.fillStyle = MAYA.cream; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.6; c.stroke();
  }
  circle(c, cx, cy, 7, MAYA.red, INK, 2.6);
  circle(c, cx, cy, 2.6, MAYA.cream);

  // 飞轮
  const cog = bike.cog;
  circle(c, cog.center.x, cog.center.y, cog.radius, MAYA.ochre, INK, 3.8);
  for (let i = 0; i < 8; i += 1) {
    const a = cog.angle + i * TAU / 8;
    c.beginPath();
    c.moveTo(cog.center.x + Math.cos(a) * (cog.radius - 1), cog.center.y + Math.sin(a) * (cog.radius - 1));
    c.lineTo(cog.center.x + Math.cos(a) * (cog.radius + 3.6), cog.center.y + Math.sin(a) * (cog.radius + 3.6));
    c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
  }
  circle(c, cog.center.x, cog.center.y, 5, MAYA.blueDark, INK, 2);
}

function drawCrank(c, crank, far) {
  const arm = crank.armEnd; const bb = crank.armStart;
  const w = far ? 6 : 8;
  c.lineCap = 'round';
  c.beginPath(); c.moveTo(bb.x, bb.y); c.lineTo(arm.x, arm.y);
  c.strokeStyle = INK; c.lineWidth = w + 6; c.stroke();
  c.beginPath(); c.moveTo(bb.x, bb.y); c.lineTo(arm.x, arm.y);
  c.strokeStyle = far ? MAYA.blueDark : MAYA.ochre; c.lineWidth = w; c.stroke();
  circle(c, arm.x, arm.y, far ? 4.6 : 5.6, MAYA.ochreLight, INK, 2.4);
  // 踏板
  const p = crank.pedal;
  c.save();
  c.translate(p.center.x, p.center.y);
  c.beginPath(); traceRoundedRect(c, -25, -4.6, 50, 9.2, 4);
  c.fillStyle = far ? '#342419' : '#2a1d14'; c.fill();
  c.strokeStyle = INK; c.lineWidth = 3.2; c.stroke();
  if (!far) {
    c.beginPath(); c.moveTo(-17, 0); c.lineTo(17, 0); c.strokeStyle = MAYA.ochre; c.lineWidth = 2.4; c.lineCap = 'round'; c.stroke();
    circle(c, -19, 0, 1.9, MAYA.red);
    circle(c, 19, 0, 1.9, MAYA.red);
  }
  c.restore();
}

function drawSaddle(c, bike) {
  const s = bike.saddle;
  fillStroke(c, (cc) => smoothClosed(cc, s.outline), MAYA.red, INK, 5);
  // 坐垫上的金线纹
  c.save(); c.beginPath(); smoothClosed(c, s.outline); c.clip();
  const g = { x: s.center.x, y: s.center.y };
  c.beginPath(); c.moveTo(g.x - 48, g.y - 3); c.quadraticCurveTo(g.x, g.y + 9, g.x + 56, g.y - 1);
  c.strokeStyle = MAYA.ochreLight; c.lineWidth = 4; c.lineCap = 'round'; c.stroke();
  for (let i = -3; i <= 3; i += 1) circle(c, g.x + i * 13, g.y + 1.5 + Math.cos(i * 0.6) * 2, 2.2, MAYA.ochre);
  c.restore();
  // 尾部流苏玉坠
  const t = s.tail;
  circle(c, t.x + 4, t.y + 12, 5.2, MAYA.jade, INK, 2.4);
  c.strokeStyle = INK; c.lineWidth = 2.6; c.lineCap = 'round';
  for (const dx of [-6, 0, 6]) { c.beginPath(); c.moveTo(t.x + 4, t.y + 16); c.quadraticCurveTo(t.x + 4 + dx, t.y + 30, t.x + 3 + dx * 1.4, t.y + 42); c.stroke(); }
  for (const dx of [-6, 0, 6]) circle(c, t.x + 3 + dx * 1.4, t.y + 44, 3.4, dx === 0 ? MAYA.ochre : MAYA.red, INK, 1.6);
}

function drawHandlebar(c, bike) {
  const hb = bike.handlebar;
  strokePts(c, hb.points, INK, 15.5);
  // 金管
  c.beginPath(); tracePolyline(c, hb.points, false);
  c.strokeStyle = MAYA.ochre; c.lineWidth = 8.4; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
  // 缠绕红带
  for (let i = 1; i < hb.points.length - 1; i += 1) {
    const a = hb.points[i]; const b = hb.points[i + 1];
    for (let k = 1; k <= 3; k += 1) {
      const t = k / 4;
      circle(c, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 3.1, MAYA.red, INK, 1.3);
    }
  }
  // 把端铃铛
  circle(c, hb.bell.x, hb.bell.y, 9.4, MAYA.ochreLight, INK, 3.4);
  circle(c, hb.bell.x, hb.bell.y, 4, MAYA.red, INK, 1.8);
  circle(c, hb.bell.x - 3.2, hb.bell.y - 3.4, 1.8, MAYA.cream);
  // 近把横握把
  circle(c, hb.nearGrip.x, hb.nearGrip.y, 7, MAYA.red, INK, 2.8);
  // 把立挂穗
  const g = hb.clamp;
  c.strokeStyle = INK; c.lineWidth = 2.4; c.lineCap = 'round';
  for (const dx of [-5, 0, 5]) { c.beginPath(); c.moveTo(g.x - 2, g.y + 8); c.quadraticCurveTo(g.x - 2 + dx, g.y + 24, g.x - 3 + dx * 1.3, g.y + 36); c.stroke(); }
  for (const dx of [-5, 0, 5]) circle(c, g.x - 3 + dx * 1.3, g.y + 38, 3.2, dx === 0 ? MAYA.jade : MAYA.ochre, INK, 1.5);
}

// ============================ 鹈鹕 ============================

function drawLeg(c, leg, far) {
  const { hip, hock, ankle, foot } = leg;
  const inkW = far ? 3.6 : 4.4;
  // 大腿（粗）与小腿（细）：反关节 → hock 在膝后
  const thighFill = far ? '#a97c3d' : '#e0b14f';
  const shankFill = far ? '#9a6c31' : '#d19a35';
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [a, b, w, fill] of [[hip, hock, far ? 19 : 23, thighFill], [hock, ankle, far ? 11 : 14, shankFill]]) {
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
    c.strokeStyle = INK; c.lineWidth = w + 7.4; c.stroke();
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
    c.strokeStyle = fill; c.lineWidth = w; c.stroke();
    // 腿上的鳞羽短划
    const n = 5; const nx = -(b.y - a.y); const ny = b.x - a.x; const len = Math.hypot(nx, ny) || 1;
    c.strokeStyle = far ? 'rgba(50,34,20,0.5)' : 'rgba(90,58,18,0.65)'; c.lineWidth = 2.2;
    for (let i = 1; i < n; i += 1) {
      const t = i / n; const px = a.x + (b.x - a.x) * t; const py = a.y + (b.y - a.y) * t;
      c.beginPath(); c.moveTo(px - nx / len * w * 0.32, py - ny / len * w * 0.32); c.lineTo(px + nx / len * w * 0.32, py + ny / len * w * 0.32); c.stroke();
    }
  }
  // 飞节与踝关节
  circle(c, hock.x, hock.y, far ? 9.5 : 11.5, far ? MAYA.blueDark : MAYA.jade, INK, inkW);
  circle(c, hock.x, hock.y, far ? 3 : 4, MAYA.ochreLight);
  circle(c, ankle.x, ankle.y, far ? 6.4 : 7.8, far ? '#a97c3d' : MAYA.ochreLight, INK, inkW - 0.6);
  circle(c, hip.x, hip.y, far ? 11 : 13, far ? '#a97c3d' : MAYA.ochre, INK, inkW);

  // 蹼足：按 pose 的脚掌轮廓与脚趾
  fillStroke(c, (cc) => smoothClosed(cc, foot.outline), far ? '#b7863e' : '#e6b957', INK, inkW + 0.6);
  if (!far) {
    for (const toe of foot.toes) {
      c.beginPath(); c.moveTo(toe.base.x, toe.base.y); c.quadraticCurveTo(toe.mid.x, toe.mid.y, toe.tip.x, toe.tip.y);
      c.strokeStyle = INK; c.lineWidth = 2.4; c.lineCap = 'round'; c.stroke();
      circle(c, toe.tip.x, toe.tip.y, 2.2, MAYA.red, INK, 1.2);
    }
    // 蹼膜半透明线
    c.beginPath(); c.moveTo(foot.web.x, foot.web.y); c.quadraticCurveTo(foot.toe.x - 6, foot.toe.y - 3, foot.toe.x, foot.toe.y);
    c.strokeStyle = 'rgba(130,80,24,0.7)'; c.lineWidth = 2; c.stroke();
  }
}

function drawWingFar(c, wing) {
  fillStroke(c, (cc) => smoothClosed(cc, wing.covertsOutline), MAYA.blueDark, INK, 4.4);
  for (const f of wing.primaries) {
    plume(c, f.base, f.control, f.tip, f.width * 0.62, '#1a4c60', INK, 'rgba(240,209,137,0.55)', 3.8);
  }
}

function drawWingNear(c, wing) {
  // 覆羽：金底朱砂鳞纹
  const outline = wing.covertsOutline;
  fillStroke(c, (cc) => smoothClosed(cc, outline), '#f0d489', INK, 5.2);
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const p of outline) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  c.save();
  c.beginPath(); smoothClosed(c, outline); c.clip();
  c.strokeStyle = 'rgba(178,51,39,0.86)'; c.lineWidth = 3.4; c.lineCap = 'round';
  for (let row = 0; row < 6; row += 1) {
    const y = minY + 10 + row * 14;
    for (let x = minX - 10 + (row % 2 ? 9 : 0); x < maxX + 12; x += 19) {
      c.beginPath(); c.arc(x, y, 8.6, 0.12 * Math.PI, 0.88 * Math.PI); c.stroke();
    }
  }
  c.strokeStyle = 'rgba(44,125,153,0.8)'; c.lineWidth = 2.6;
  for (let row = 0; row < 6; row += 1) {
    const y = minY + 17 + row * 14;
    for (let x = minX + (row % 2 ? 0 : 9); x < maxX + 12; x += 19) circle(c, x, y, 2.2, 'rgba(44,125,153,0.85)');
  }
  c.restore();
  c.beginPath(); smoothClosed(c, outline); c.strokeStyle = INK; c.lineWidth = 5.2; c.lineJoin = 'round'; c.stroke();

  // 初级飞羽：蓝金相间 + 金线
  const fills = ['#2c7d99', '#1c5a74', '#2f86a3', '#1c5a74', '#2c7d99'];
  for (let i = 0; i < wing.primaries.length; i += 1) {
    const f = wing.primaries[i];
    plume(c, f.base, f.control, f.tip, f.width * 0.7, fills[i % fills.length], INK, MAYA.ochreLight, 4.3);
    circle(c, f.tip.x, f.tip.y, 3.6, MAYA.ochre, INK, 1.8);
  }
}

function drawTail(c, pel) {
  const fills = [MAYA.jade, MAYA.blue, MAYA.jade, MAYA.blue, MAYA.ochre];
  for (let i = 0; i < pel.tailFeathers.length; i += 1) {
    const f = pel.tailFeathers[i];
    plume(c, f.base, f.control, f.tip, f.width * 0.72, fills[i % fills.length], INK, i % 2 ? MAYA.ochreLight : 'rgba(29,22,17,0.55)', 4.3);
    circle(c, f.tip.x, f.tip.y, 3.4, i % 2 ? MAYA.cream : MAYA.ochreLight, INK, 1.7);
  }
}

function drawTorso(c, pel) {
  const t = pel.torso;
  fillStroke(c, (cc) => smoothClosed(cc, t.outline), MAYA.blue, INK, 5.4);
  c.save();
  c.beginPath(); smoothClosed(c, t.outline); c.clip();
  c.translate(t.center.x, t.center.y);
  c.rotate(t.angle);
  // 腹部金盾
  c.beginPath(); c.ellipse(-12, 20, 104, 36, 0, 0, TAU); c.fillStyle = MAYA.ochre; c.fill();
  c.strokeStyle = INK; c.lineWidth = 4; c.stroke();
  c.beginPath(); c.ellipse(-8, 24, 78, 24, 0, 0, TAU); c.fillStyle = MAYA.red; c.fill();
  c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
  for (let i = -4; i <= 4; i += 1) circle(c, -8 + i * 16, 24, 3.4, i % 2 ? MAYA.ochreLight : MAYA.cream, INK, 1.4);
  // 背部羽鳞纹（金线）
  c.strokeStyle = 'rgba(240,209,137,0.82)'; c.lineWidth = 3.2; c.lineCap = 'round';
  for (let row = 0; row < 3; row += 1) {
    const y = -46 + row * 15;
    for (let x = -86 + (row % 2 ? 10 : 0); x < 72; x += 21) {
      c.beginPath(); c.arc(x, y, 9.4, 0.12 * Math.PI, 0.88 * Math.PI); c.stroke();
    }
  }
  // 背脊金边
  c.beginPath(); c.moveTo(-106, -16); c.quadraticCurveTo(-28, -66, 94, -32);
  c.strokeStyle = 'rgba(240,209,137,0.55)'; c.lineWidth = 6; c.stroke();
  c.restore();
}

function drawNeck(c, pel) {
  const n = pel.neck;
  const outline = n.outline;
  fillStroke(c, (cc) => smoothClosed(cc, outline), '#e8bd68', INK, 5.2);
  c.save();
  c.beginPath(); smoothClosed(c, outline); c.clip();
  // 朱砂环带
  c.strokeStyle = MAYA.red; c.lineWidth = 6.2; c.lineCap = 'round';
  for (const i of [5, 9, 13]) {
    const l = n.left[i]; const r = n.right[i]; const mid = n.points[i];
    c.beginPath(); c.moveTo(l.x, l.y); c.quadraticCurveTo((l.x + r.x) / 2 + (mid.x - (l.x + r.x) / 2) * 0.12, (l.y + r.y) / 2 + (mid.y - (l.y + r.y) / 2) * 0.12, r.x, r.y); c.stroke();
  }
  // 青蓝细边与圆点
  c.strokeStyle = MAYA.blueDark; c.lineWidth = 2.4;
  for (const i of [3, 7, 11, 15]) {
    const l = n.left[i]; const r = n.right[i];
    c.beginPath(); c.moveTo(l.x + (r.x - l.x) * 0.16, l.y + (r.y - l.y) * 0.16); c.lineTo(l.x + (r.x - l.x) * 0.84, l.y + (r.y - l.y) * 0.84); c.stroke();
  }
  c.restore();
  c.beginPath(); smoothClosed(c, outline); c.strokeStyle = INK; c.lineWidth = 5.2; c.lineJoin = 'round'; c.stroke();
}

function drawCrest(c, pel) {
  const fills = [MAYA.jade, MAYA.blue, MAYA.jade, MAYA.ochre];
  for (let i = 0; i < pel.crest.length; i += 1) {
    const f = pel.crest[i];
    // 冠羽沿 base→tip 方向在 pose 尖端外推 18%（控制点外推 8%），仍随头摆动
    const dx = f.tip.x - f.base.x; const dy = f.tip.y - f.base.y;
    const tip = { x: f.tip.x + dx * 0.18, y: f.tip.y + dy * 0.18 };
    const ctrl = { x: f.control.x + dx * 0.08, y: f.control.y + dy * 0.08 };
    plume(c, f.base, ctrl, tip, f.width * 0.8, fills[i % fills.length], INK, i % 2 ? MAYA.ochreLight : 'rgba(248,236,207,0.7)', 4.2);
    circle(c, tip.x, tip.y, 4.2, MAYA.ochre, INK, 1.9);
    circle(c, tip.x, tip.y, 1.6, MAYA.red);
  }
}

function drawPouch(c, pel) {
  const pouch = pel.pouch;
  const pts = pouch.outline;
  // 朱砂囊袋
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  fillStroke(c, (cc) => smoothClosed(cc, pts), MAYA.red, null, 0);
  c.save();
  c.beginPath(); smoothClosed(c, pts); c.clip();
  // 底部深红渐变
  const g = c.createLinearGradient(0, minY, 0, maxY);
  g.addColorStop(0, 'rgba(255,160,100,0.20)');
  g.addColorStop(0.55, 'rgba(130,34,26,0)');
  g.addColorStop(1, 'rgba(66,14,12,0.55)');
  c.fillStyle = g; c.fillRect(minX - 10, minY - 10, maxX - minX + 20, maxY - minY + 24);
  // 金线鳞纹
  c.strokeStyle = 'rgba(240,209,137,0.82)'; c.lineWidth = 2.8; c.lineCap = 'round';
  let row = 0;
  for (let y = minY + 14; y < maxY - 4; y += 13) {
    for (let x = minX - 4 + (row % 2 ? 9 : 0); x < maxX + 10; x += 19) {
      c.beginPath(); c.arc(x, y, 7.8, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke();
    }
    row += 1;
  }
  // 金点
  for (let i = 0; i < 5; i += 1) circle(c, minX + 18 + i * 26, maxY - 16 - (i % 2) * 7, 2.6, MAYA.ochreLight);
  c.restore();
  c.beginPath(); smoothClosed(c, pts); c.strokeStyle = INK; c.lineWidth = 5.2; c.lineJoin = 'round'; c.stroke();
  // 囊袋上的金色太阳小印（随袋底移动）
  const b = pouch.bottom;
  circle(c, b.x - 20, b.y - 26, 10, MAYA.ochre, INK, 2.6);
  circle(c, b.x - 20, b.y - 26, 4.4, MAYA.red, INK, 1.6);
}

function drawBeak(c, pel) {
  const ub = pel.upperBeak; const lb = pel.lowerBeak;
  // 下喙
  fillStroke(c, (cc) => smoothClosed(cc, lb.outline), MAYA.ochre, INK, 4.8);
  // 上喙
  fillStroke(c, (cc) => smoothClosed(cc, ub.outline), MAYA.ochreLight, null, 0);
  c.save();
  c.beginPath(); smoothClosed(c, ub.outline); c.clip();
  // 上喙下缘的金黄阴影
  const ridge = ub.ridge;
  c.beginPath(); c.moveTo(ridge[0].x, ridge[0].y);
  for (let i = 1; i < ridge.length; i += 1) c.lineTo(ridge[i].x, ridge[i].y);
  for (let i = ridge.length - 1; i >= 0; i -= 1) c.lineTo(ridge[i].x, ridge[i].y + 30);
  c.closePath(); c.fillStyle = 'rgba(184,122,35,0.42)'; c.fill();
  // 喙尖朱砂
  const tip = ub.tip;
  const rg = c.createRadialGradient(tip.x, tip.y, 2, tip.x, tip.y, 44);
  rg.addColorStop(0, 'rgba(178,51,39,0.95)'); rg.addColorStop(0.55, 'rgba(178,51,39,0.6)'); rg.addColorStop(1, 'rgba(178,51,39,0)');
  c.fillStyle = rg; c.fillRect(tip.x - 50, tip.y - 50, 100, 100);
  c.restore();
  // 上喙轮廓与脊线
  c.beginPath(); smoothClosed(c, ub.outline); c.strokeStyle = INK; c.lineWidth = 5.2; c.lineJoin = 'round'; c.stroke();
  c.beginPath(); tracePolyline(c, ridge, false); c.strokeStyle = INK; c.lineWidth = 3.4; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
  // 鼻孔
  const n = pel.beak.nostril;
  c.save(); c.translate(n.x, n.y); c.rotate(n.angle || 0);
  c.beginPath(); c.ellipse(0, 0, n.rx, n.ry, 0, 0, TAU); c.fillStyle = INK; c.fill();
  c.restore();
  // 喙上的朱砂符点
  circle(c, ridge[1].x + 6, ridge[1].y + 8, 3.4, MAYA.red);
  circle(c, ridge[2].x - 2, ridge[2].y + 5, 3.0, MAYA.red);
  circle(c, ub.hookTip.x - 4, ub.hookTip.y - 2, 2.6, MAYA.ochreLight);
}

function drawHead(c, pel) {
  const h = pel.head; const hc = h.center;
  // 头基椭圆
  c.save();
  c.translate(hc.x, hc.y); c.rotate(h.angle || 0);
  c.beginPath(); c.ellipse(0, 0, h.rx + 3, h.ry + 2, 0, 0, TAU);
  c.fillStyle = MAYA.blue; c.fill(); c.strokeStyle = INK; c.lineWidth = 5.2; c.lineJoin = 'round'; c.stroke();
  // 面部金斑（眼周）
  c.beginPath(); c.ellipse(4, -1, 24, 19, 0.1, 0, TAU); c.fillStyle = MAYA.ochreLight; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.8; c.stroke();
  // 额带：朱砂 + 三枚玉珠
  c.beginPath(); c.ellipse(0, -1, h.rx + 1.5, h.ry + 0.5, 0, Math.PI * 1.04, Math.PI * 1.96);
  c.strokeStyle = MAYA.red; c.lineWidth = 8; c.lineCap = 'round'; c.stroke();
  c.beginPath(); c.ellipse(0, -1, h.rx + 1.5, h.ry + 0.5, 0, Math.PI * 1.04, Math.PI * 1.96);
  c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke();
  for (const a of [Math.PI * 1.2, Math.PI * 1.5, Math.PI * 1.8]) {
    circle(c, Math.cos(a) * (h.rx + 0.5), -1 + Math.sin(a) * (h.ry - 0.5), 4.4, a === Math.PI * 1.5 ? MAYA.ochre : MAYA.jade, INK, 1.8);
  }
  c.restore();

  // 大眼（神鸟图腾眼）：用近眼中心位置
  const e = pel.eyes.near.center;
  circle(c, e.x, e.y, 16.5, MAYA.cream, INK, 4.8);
  circle(c, e.x + 1.5, e.y, 10.6, MAYA.red, INK, 3.2);
  circle(c, e.x + 1.5, e.y, 6.0, INK);
  circle(c, e.x - 3.6, e.y - 4.6, 3.0, MAYA.cream);
  circle(c, e.x + 5.8, e.y + 4.4, 1.8, 'rgba(248,236,207,0.8)');
  // 上眼睑卷纹
  c.beginPath(); c.arc(e.x, e.y, 19.5, Math.PI * 1.08, Math.PI * 1.92);
  c.strokeStyle = INK; c.lineWidth = 4.2; c.lineCap = 'round'; c.stroke();
  // 眼下金红妆点
  for (let i = 0; i < 3; i += 1) circle(c, e.x - 12 + i * 12, e.y + 22 + (i === 1 ? 3 : 0), 2.8, i === 1 ? MAYA.red : MAYA.ochreLight, INK, 1.3);

  // 远眼（较小，稍在后侧）
  const ef = pel.eyes.far.center;
  circle(c, ef.x, ef.y, 7.2, MAYA.cream, INK, 2.8);
  circle(c, ef.x + 0.6, ef.y, 3.8, MAYA.red, INK, 1.6);
  circle(c, ef.x + 0.6, ef.y, 1.9, INK);

  // 玉耳珰与垂穗
  const ear = { x: hc.x - 21, y: hc.y + 17 };
  c.strokeStyle = INK; c.lineWidth = 3; c.lineCap = 'round';
  for (const dx of [-6, 0, 6]) { c.beginPath(); c.moveTo(ear.x + 2, ear.y + 8); c.quadraticCurveTo(ear.x + 2 + dx, ear.y + 22, ear.x + 1 + dx * 1.25, ear.y + 34); c.stroke(); }
  for (const dx of [-6, 0, 6]) circle(c, ear.x + 1 + dx * 1.25, ear.y + 36, 3.4, dx === 0 ? MAYA.ochre : MAYA.red, INK, 1.7);
  circle(c, ear.x, ear.y, 10.4, MAYA.jade, INK, 3.4);
  circle(c, ear.x, ear.y, 5.2, MAYA.ochre, INK, 2.2);
  circle(c, ear.x, ear.y, 2.0, MAYA.red);
}

function drawNecklace(c, pel) {
  const nb = pel.neck.base;
  const p0 = { x: nb.x - 52, y: nb.y + 8 };
  const p1 = { x: nb.x + 2, y: nb.y + 58 };
  const p2 = { x: nb.x + 40, y: nb.y + 10 };
  const q = sampleQuadratic(p0, p1, p2, 14);
  // 细绳
  c.beginPath(); tracePolyline(c, q, false); c.strokeStyle = INK; c.lineWidth = 3.2; c.stroke();
  const cols = [MAYA.jade, MAYA.ochre, MAYA.red, MAYA.cream];
  for (let i = 1; i < q.length - 1; i += 1) {
    const p = q[i];
    circle(c, p.x, p.y, i % 2 ? 6.4 : 5.0, cols[i % cols.length], INK, 2.4);
  }
  // 太阳坠
  const mid = q[Math.floor(q.length / 2)];
  circle(c, mid.x, mid.y + 16, 14.5, MAYA.ochre, INK, 3.6);
  circle(c, mid.x, mid.y + 16, 8, MAYA.red, INK, 2.2);
  circle(c, mid.x, mid.y + 16, 3, MAYA.cream);
  for (let i = 0; i < 8; i += 1) {
    const a = i * TAU / 8;
    circle(c, mid.x + Math.cos(a) * 20.5, mid.y + 16 + Math.sin(a) * 20.5, 2.4, MAYA.ochreLight, INK, 1.1);
  }
}

// ============================ 入口 ============================

/** 依据 pose 绘制玛雅抄本风格的主角（车在身后 → 鹈鹕覆盖其上）。 */
export function drawMayaHero(c, pose) {
  if (!pose || !pose.pelican || !pose.bike) return;
  const pel = pose.pelican; const bike = pose.bike;
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';

  // 远侧肢体
  drawLeg(c, pel.legs.far, true);
  drawCrank(c, bike.farCrank, true);
  drawWingFar(c, pel.wings.far);

  // 轮与车架
  drawWheel(c, bike.wheels.rear);
  drawWheel(c, bike.wheels.front);
  drawBikeFrame(c, bike);
  drawChain(c, bike);
  drawChainring(c, bike);
  drawSaddle(c, bike);
  drawHandlebar(c, bike);
  drawCrank(c, bike.nearCrank, false);

  // 鹈鹕本体
  drawTail(c, pel);
  drawTorso(c, pel);
  drawLeg(c, pel.legs.near, false);
  drawNeck(c, pel);
  drawCrest(c, pel);
  drawHead(c, pel);
  drawPouch(c, pel);
  drawBeak(c, pel);
  drawWingNear(c, pel.wings.near);
  drawNecklace(c, pel);

  c.restore();
}
