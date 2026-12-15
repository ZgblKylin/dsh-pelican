/**
 * 莫卧儿细密画专属重绘：孔雀绿金线羽冠鹈鹕 + 鎏金藤蔓宫廷单车。
 * 完全基于 env.pose 的关节/轮廓实时绘制；发丝般极细工笔线、宝石色平涂与鎏金点染。
 */

import {
  TAU, clamp, sampleQuadratic, tracePolyline, traceSmoothClosed, traceRoundedRect,
} from '../kit/index.js';
import { MG, rosette, leaf, dot as mgDot } from './mughal-style.js';

const INK = '#33241a';
const GOLD = '#c99a33';
const GL = '#eccb6e';
const GB = '#f8e3a3';
const GD = '#8e6a22';

function smoothClosed(c, pts) { traceSmoothClosed(c, pts, 8); }
function circle(c, x, y, r, fill, stroke = null, lw = 2) {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}
function fillStroke(c, trace, fill, stroke, lw) {
  c.beginPath(); trace(c);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
}
function polyStroke(c, pts, color, lw, closed = false, cap = 'round') {
  c.beginPath(); tracePolyline(c, pts, closed);
  c.strokeStyle = color; c.lineWidth = lw; c.lineCap = cap; c.lineJoin = 'round'; c.stroke();
}
function plume(c, base, control, tip, width, fill, inkCol = INK, shaft = GL, lw = 3) {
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
    c.strokeStyle = shaft; c.lineWidth = Math.max(1.1, lw * 0.5); c.lineCap = 'round'; c.stroke();
  }
  return q;
}

// ============================ 车轮 ============================

function drawWheel(c, wheel) {
  const { center, radius: R, angle } = wheel;
  const x = center.x; const y = center.y;
  // 群青轮胎
  c.beginPath(); c.arc(x, y, R, 0, TAU); c.arc(x, y, R - 14, 0, TAU, true);
  const tg = c.createLinearGradient(x - R, y - R, x + R, y + R);
  tg.addColorStop(0, '#2a5fa8'); tg.addColorStop(0.5, '#1e4f93'); tg.addColorStop(1, '#143767');
  c.fillStyle = tg; c.fill('evenodd');
  c.beginPath(); c.arc(x, y, R, 0, TAU); c.strokeStyle = INK; c.lineWidth = 3.6; c.stroke();
  c.beginPath(); c.arc(x, y, R - 14, 0, TAU); c.strokeStyle = GD; c.lineWidth = 1.6; c.stroke();
  // 胎面金线花纹（随轮转）
  c.strokeStyle = GL; c.lineWidth = 1.5; c.lineCap = 'round';
  for (let i = 0; i < 16; i += 1) {
    const a = angle + i * TAU / 16;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * (R - 11), y + Math.sin(a) * (R - 11));
    c.lineTo(x + Math.cos(a + 0.09) * (R - 3), y + Math.sin(a + 0.09) * (R - 3));
    c.stroke();
    if (i % 2 === 0) circle(c, x + Math.cos(a + 0.16) * (R - 7), y + Math.sin(a + 0.16) * (R - 7), 1.9, i % 4 === 0 ? MG.vermilion : MG.cream);
  }
  // 鎏金轮圈
  c.beginPath(); c.arc(x, y, R - 15, 0, TAU); c.arc(x, y, R - 23, 0, TAU, true);
  const rg = c.createLinearGradient(x - R, y - R, x + R, y + R);
  rg.addColorStop(0, GB); rg.addColorStop(0.5, GL); rg.addColorStop(1, GD);
  c.fillStyle = rg; c.fill('evenodd');
  c.beginPath(); c.arc(x, y, R - 23, 0, TAU); c.strokeStyle = GD; c.lineWidth = 1.6; c.stroke();
  // 轮圈四枚宝石（随轮转）
  for (let i = 0; i < 4; i += 1) {
    const a = angle + i * TAU / 4 + 0.2;
    circle(c, x + Math.cos(a) * (R - 19), y + Math.sin(a) * (R - 19), 4.6, [MG.vermilion, MG.emerald, MG.peacock, MG.rose][i], INK, 1.4);
    circle(c, x + Math.cos(a) * (R - 19) - 1.2, y + Math.sin(a) * (R - 19) - 1.2, 1.4, GB);
  }
  // 辐条
  for (let i = 0; i < wheel.spokes.length; i += 1) {
    const s = wheel.spokes[i];
    c.beginPath(); c.moveTo(s.from.x, s.from.y); c.lineTo(s.to.x, s.to.y);
    c.strokeStyle = INK; c.lineWidth = 2.6; c.lineCap = 'round'; c.stroke();
    c.beginPath(); c.moveTo(s.from.x, s.from.y); c.lineTo(s.to.x, s.to.y);
    c.strokeStyle = GL; c.lineWidth = 1.25; c.stroke();
    if (i % 2 === 0) circle(c, s.to.x, s.to.y, 3.2, GL, GD, 1.2);
    else circle(c, s.to.x, s.to.y, 1.9, GB, GD, 0.9);
  }
  // 鎏金花形花鼓
  circle(c, x, y, 17.5, GL, INK, 3);
  circle(c, x, y, 13, GD, null, 0);
  for (let i = 0; i < 8; i += 1) {
    const a = angle + i * TAU / 8;
    circle(c, x + Math.cos(a) * 9.4, y + Math.sin(a) * 9.4, 3.2, i % 2 ? MG.vermilion : MG.emerald, GD, 0.8);
  }
  circle(c, x, y, 6.6, MG.lapisDeep, GD, 1.4);
  circle(c, x, y, 2.8, GB);
}

// ============================ 车架（鎏金藤蔓） ============================

function tubePass(c, tubes) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const t of tubes) {
    c.beginPath(); tracePolyline(c, t.pts, false);
    c.strokeStyle = INK; c.lineWidth = t.w + 4.8; c.stroke();
  }
  for (const t of tubes) {
    c.beginPath(); tracePolyline(c, t.pts, false);
    const g = c.createLinearGradient(t.pts[0].x, t.pts[0].y, t.pts[t.pts.length - 1].x, t.pts[t.pts.length - 1].y);
    g.addColorStop(0, GB); g.addColorStop(0.5, GL); g.addColorStop(1, GOLD);
    c.strokeStyle = g; c.lineWidth = t.w; c.stroke();
  }
  for (const t of tubes) {
    c.beginPath(); tracePolyline(c, t.pts, false);
    c.strokeStyle = 'rgba(248,227,163,0.8)'; c.lineWidth = Math.max(1, t.w * 0.24); c.stroke();
  }
}

/** 沿线段画宫廷细藤蔓：小叶、金卷须、朱砂小花与宝石点。 */
function vineOnSegment(c, a, b, dense = 1) {
  const dx = b.x - a.x; const dy = b.y - a.y; const len = Math.hypot(dx, dy) || 1;
  const tx = dx / len; const ty = dy / len; const nx = -ty; const ny = tx;
  const n = Math.max(1, Math.floor((len * dense) / 34));
  for (let i = 0; i < n; i += 1) {
    const t = (i + 0.5) / n; const px = a.x + dx * t; const py = a.y + dy * t;
    const side = i % 2 ? 1 : -1;
    // 小叶
    const ang = Math.atan2(ty, tx) + side * 0.95;
    leaf(c, px, py, 8.4, 2.9, ang, i % 3 === 0 ? MG.emerald : MG.emeraldLight, GD, 0.7);
    // 金卷须
    c.beginPath();
    c.moveTo(px, py);
    c.quadraticCurveTo(px + tx * 7 + nx * side * 7, py + ty * 7 + ny * side * 7, px + tx * 11 + nx * side * 2.4, py + ty * 11 + ny * side * 2.4);
    c.strokeStyle = GD; c.lineWidth = 1.0; c.lineCap = 'round'; c.stroke();
    if (i % 2 === 0) {
      circle(c, px + nx * side * 2.4, py + ny * side * 2.4, 2.1, MG.vermilion, GD, 0.6);
      circle(c, px + nx * side * 2.4 - 0.6, py + ny * side * 2.4 - 0.6, 0.7, GB);
    }
  }
}

function drawBikeFrame(c, pose) {
  const f = pose.bike.frame;
  const tubes = [
    { pts: [f.seatStay.front, f.seatStay.rear], w: 6.6 },
    { pts: [f.chainStay.front, f.chainStay.rear], w: 6.6 },
    { pts: [f.downTube.rear, f.downTube.front], w: 9.2 },
    { pts: [f.seatTube.top, f.seatTube.bottom], w: 8.6 },
    { pts: [f.topTube.rear, f.topTube.front], w: 9.2 },
    { pts: f.fork.points, w: 7.4 },
    { pts: [f.headTube.top, f.headTube.bottom], w: 10.4 },
    { pts: [f.stem.base, f.stem.clamp], w: 6.6 },
  ];
  tubePass(c, tubes);
  // 藤蔓与花
  vineOnSegment(c, f.topTube.rear, f.topTube.front, 1.15);
  vineOnSegment(c, f.downTube.rear, f.downTube.front, 1.1);
  vineOnSegment(c, f.seatTube.top, f.seatTube.bottom, 1.1);
  vineOnSegment(c, f.seatStay.front, f.seatStay.rear, 1);
  vineOnSegment(c, f.chainStay.front, f.chainStay.rear, 1);
  vineOnSegment(c, f.fork.points[2], f.fork.points[f.fork.points.length - 2], 0.9);
  // 头管花徽
  const htMid = { x: (f.headTube.top.x + f.headTube.bottom.x) / 2, y: (f.headTube.top.y + f.headTube.bottom.y) / 2 };
  rosette(c, htMid.x, htMid.y, 6.2, { petal: MG.vermilion, petal2: GB, center: MG.emerald, line: GD }, 8);
  // 接头金花铆钉
  for (const p of [f.seatCluster, f.bb, f.topTubeFront, f.headTop, f.headBottom, f.fork.crown]) {
    circle(c, p.x, p.y, 6.2, GL, INK, 2);
    circle(c, p.x, p.y, 3.4, MG.vermilion, GD, 1);
    circle(c, p.x - 1.1, p.y - 1.1, 1.1, GB);
  }
}

function drawChain(c, bike) {
  const loop = bike.chain.loop;
  polyStroke(c, loop, INK, 3.4, true);
  c.save();
  c.setLineDash([2.6, 3.6]); c.lineDashOffset = -(bike.chain.travel * 0.35);
  polyStroke(c, loop, GL, 1.7, true);
  c.restore();
}

function drawChainring(c, bike) {
  const ring = bike.chainring; const x = ring.center.x; const y = ring.center.y;
  // 花齿
  for (let i = 0; i < 12; i += 1) {
    const a = ring.angle + i * TAU / 12;
    const px = x + Math.cos(a) * (ring.radius - 2); const py = y + Math.sin(a) * (ring.radius - 2);
    c.save(); c.translate(px, py); c.rotate(a);
    c.beginPath(); c.ellipse(4.4, 0, 5.2, 3.2, 0, 0, TAU);
    c.fillStyle = i % 2 ? GL : MG.vermilion; c.fill(); c.strokeStyle = GD; c.lineWidth = 1; c.stroke();
    c.restore();
  }
  circle(c, x, y, ring.radius, GL, INK, 3);
  circle(c, x, y, ring.radius - 9, MG.lapisDeep, GD, 1.6);
  // 金色花瓣（随曲柄转动）
  for (let i = 0; i < 6; i += 1) {
    const a = ring.angle + i * TAU / 6;
    leaf(c, x + Math.cos(a) * 6, y + Math.sin(a) * 6, ring.radius - 16, 4.6, a, i % 2 ? GL : GB, GD, 0.8);
  }
  circle(c, x, y, 8.2, MG.vermilion, GD, 1.8);
  circle(c, x, y, 3.2, GB);
  // 飞轮
  const cog = bike.cog;
  for (let i = 0; i < 10; i += 1) { const a = cog.angle + i * TAU / 10; circle(c, cog.center.x + Math.cos(a) * (cog.radius + 1.8), cog.center.y + Math.sin(a) * (cog.radius + 1.8), 1.9, GL, GD, 0.7); }
  circle(c, cog.center.x, cog.center.y, cog.radius, GL, INK, 2.4);
  circle(c, cog.center.x, cog.center.y, cog.radius - 5, MG.peacock, GD, 1.2);
  circle(c, cog.center.x, cog.center.y, 3, MG.vermilion, GD, 1);
}

function drawCrank(c, crank, far) {
  const arm = crank.armEnd; const bb = crank.armStart;
  c.lineCap = 'round';
  c.beginPath(); c.moveTo(bb.x, bb.y); c.lineTo(arm.x, arm.y);
  c.strokeStyle = INK; c.lineWidth = far ? 6.4 : 8.4; c.stroke();
  c.beginPath(); c.moveTo(bb.x, bb.y); c.lineTo(arm.x, arm.y);
  c.strokeStyle = far ? GD : GL; c.lineWidth = far ? 3.4 : 5; c.stroke();
  circle(c, arm.x, arm.y, far ? 3.6 : 4.8, far ? GD : MG.vermilion, INK, 1.8);
  const p = crank.pedal;
  c.save(); c.translate(p.center.x, p.center.y);
  c.beginPath(); traceRoundedRect(c, -25, -4.4, 50, 8.8, 4.4);
  c.fillStyle = far ? '#2b3f5c' : MG.lapisDeep; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.2; c.stroke();
  if (!far) {
    c.beginPath(); traceRoundedRect(c, -20, -1.6, 40, 3.2, 1.6); c.fillStyle = GL; c.fill();
    circle(c, -21, 0, 1.5, MG.vermilion); circle(c, 21, 0, 1.5, MG.vermilion);
  }
  c.restore();
}

function drawSaddle(c, bike) {
  const s = bike.saddle;
  fillStroke(c, (cc) => smoothClosed(cc, s.outline), MG.peacock, INK, 3.2);
  c.save(); c.beginPath(); smoothClosed(c, s.outline); c.clip();
  const cx0 = s.center.x; const cy0 = s.center.y;
  // 金线花卉刺绣
  rosette(c, cx0 + 6, cy0 + 6, 12, { petal: GL, petal2: GB, center: MG.vermilion, line: GD }, 8);
  for (let i = -2; i <= 2; i += 1) {
    leaf(c, cx0 + i * 17, cy0 + 10, 12, 3.2, i < 0 ? 0 : Math.PI, i % 2 ? MG.emeraldLight : GL, GD, 0.7);
    mgDot(c, cx0 + i * 17 + 8, cy0 - 4 + Math.abs(i) * 2, 2.0, MG.vermilion, GD, 0.5);
  }
  c.restore();
  // 金边
  c.save(); c.beginPath(); smoothClosed(c, s.outline); c.strokeStyle = GL; c.lineWidth = 1.3; c.stroke(); c.restore();
  // 鞍尾垂珠穗
  const t = s.tail;
  circle(c, t.x + 5, t.y + 12, 4.8, GL, GD, 1.4);
  for (const dx of [-5, 0, 5]) {
    c.beginPath(); c.moveTo(t.x + 5, t.y + 16); c.quadraticCurveTo(t.x + 5 + dx, t.y + 28, t.x + 4 + dx * 1.35, t.y + 40);
    c.strokeStyle = GD; c.lineWidth = 1.6; c.stroke();
    for (let k = 1; k <= 3; k += 1) circle(c, t.x + 5 + dx * k / 3, t.y + 16 + k * 8, 1.9, k % 2 ? GB : MG.vermilion, GD, 0.6);
    leaf(c, t.x + 4 + dx * 1.35, t.y + 40, 9, 2.8, dx < 0 ? 1.9 : dx > 0 ? 1.24 : 1.57, dx === 0 ? MG.vermilion : MG.emerald, GD, 0.6);
  }
}

function drawHandlebar(c, bike) {
  const hb = bike.handlebar;
  polyStroke(c, hb.points, INK, 11.5);
  polyStroke(c, hb.points, GL, 7.2);
  polyStroke(c, hb.points, 'rgba(248,227,163,0.85)', 2.2);
  for (let i = 1; i < hb.points.length - 1; i += 1) {
    const a = hb.points[i]; const b = hb.points[i + 1];
    for (let k = 1; k <= 3; k += 1) {
      const t = k / 4;
      circle(c, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 2.3, MG.vermilion, GD, 0.8);
    }
  }
  circle(c, hb.bell.x, hb.bell.y, 8.4, GL, INK, 2.6);
  circle(c, hb.bell.x, hb.bell.y, 5.2, MG.lapis, GD, 1.2);
  circle(c, hb.bell.x, hb.bell.y, 2.4, MG.vermilion, GD, 0.8);
  circle(c, hb.bell.x - 2.8, hb.bell.y - 3, 1.6, GB);
  circle(c, hb.nearGrip.x, hb.nearGrip.y, 5.4, MG.vermilion, INK, 2);
  circle(c, hb.nearGrip.x - 1.4, hb.nearGrip.y - 1.4, 1.5, GB);
  // 把立珍珠穗
  const g = hb.clamp;
  for (const dx of [-4, 0, 4]) {
    c.beginPath(); c.moveTo(g.x - 2, g.y + 8); c.quadraticCurveTo(g.x - 2 + dx, g.y + 22, g.x - 3 + dx * 1.3, g.y + 34); c.strokeStyle = GD; c.lineWidth = 1.5; c.stroke();
    circle(c, g.x - 3 + dx * 1.3, g.y + 36, 3, dx === 0 ? MG.vermilion : MG.cream, GD, 1);
    leaf(c, g.x - 3 + dx * 1.3, g.y + 38, 7, 2.2, dx < 0 ? 1.9 : dx > 0 ? 1.24 : 1.57, dx === 0 ? MG.emerald : MG.rose, GD, 0.5);
  }
}

// ============================ 鹈鹕 ============================

function drawLeg(c, leg, far) {
  const { hip, hock, ankle, foot } = leg;
  const thighFill = far ? '#a67c2c' : '#d9a441';
  const shankFill = far ? '#97702a' : '#c99633';
  const inkW = far ? 2.6 : 3.3;
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [a, b, w, fill] of [[hip, hock, far ? 16 : 19.5, thighFill], [hock, ankle, far ? 9 : 11.2, shankFill]]) {
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.strokeStyle = INK; c.lineWidth = w + 5.4; c.stroke();
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.strokeStyle = fill; c.lineWidth = w; c.stroke();
    // 发丝金线羽纹
    const nx = -(b.y - a.y); const ny = b.x - a.x; const len = Math.hypot(nx, ny) || 1;
    c.strokeStyle = far ? 'rgba(80,54,20,0.5)' : 'rgba(142,106,34,0.75)'; c.lineWidth = 1.15;
    const n = Math.max(3, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 15));
    for (let i = 1; i < n; i += 1) {
      const t = i / n; const px = a.x + (b.x - a.x) * t; const py = a.y + (b.y - a.y) * t;
      c.beginPath();
      c.moveTo(px - nx / len * w * 0.38, py - ny / len * w * 0.38);
      c.quadraticCurveTo(px + (b.x - a.x) * 0.05, py + (b.y - a.y) * 0.05, px + nx / len * w * 0.38, py + ny / len * w * 0.38);
      c.stroke();
    }
  }
  // 膝关节宝石护膝
  circle(c, hock.x, hock.y, far ? 8.4 : 10.4, far ? MG.lapisDeep : MG.lapis, INK, inkW);
  circle(c, hock.x, hock.y, far ? 4.6 : 6, GL, GD, 1.2);
  circle(c, hock.x, hock.y, far ? 1.6 : 2.2, MG.vermilion);
  circle(c, ankle.x, ankle.y, far ? 5.2 : 6.4, GL, INK, inkW - 0.4);
  circle(c, ankle.x, ankle.y, far ? 2 : 2.6, MG.vermilion);
  circle(c, hip.x, hip.y, far ? 9 : 11, far ? '#a67c2c' : GL, INK, inkW);
  // 蹼足
  fillStroke(c, (cc) => smoothClosed(cc, foot.outline), far ? '#b38a3a' : '#edc66f', INK, inkW + 0.3);
  if (!far) {
    for (const toe of foot.toes) {
      c.beginPath(); c.moveTo(toe.base.x, toe.base.y); c.quadraticCurveTo(toe.mid.x, toe.mid.y, toe.tip.x, toe.tip.y);
      c.strokeStyle = GD; c.lineWidth = 1.15; c.lineCap = 'round'; c.stroke();
      circle(c, toe.tip.x, toe.tip.y, 2.0, MG.vermilion, INK, 0.9);
    }
    c.beginPath(); c.moveTo(foot.heel.x, foot.heel.y - 3); c.lineTo(foot.toe.x, foot.toe.y - 3);
    c.strokeStyle = 'rgba(201,154,51,0.9)'; c.lineWidth = 1.4; c.stroke();
    for (let i = 0; i < 3; i += 1) mgDot(c, foot.heel.x + 6 + i * 8, foot.heel.y - 1.4, 1.3, GL);
  }
}

function drawWingFar(c, wing) {
  fillStroke(c, (cc) => smoothClosed(cc, wing.covertsOutline), '#173a69', INK, 2.9);
  for (let i = 0; i < wing.primaries.length; i += 1) {
    const f = wing.primaries[i];
    const q = plume(c, f.base, f.control, f.tip, f.width * 0.62, i % 2 ? '#2b2f63' : '#173a69', INK, GD, 2.6);
    leaf(c, q[Math.floor(q.length * 0.82)].x, q[Math.floor(q.length * 0.82)].y, 9, 2.6, 2.6, MG.vermilion, GD, 0.5);
  }
}

function drawTail(c, pel) {
  const fills = [MG.peacock, MG.lapis, MG.emerald, MG.lapis, MG.rose];
  for (let i = 0; i < pel.tailFeathers.length; i += 1) {
    const f = pel.tailFeathers[i];
    const q = plume(c, f.base, f.control, f.tip, f.width * 0.74, fills[i % fills.length], INK, GL, 2.9);
    const t = f.tip;
    // 孔雀眼斑
    circle(c, t.x, t.y, 5.2, GB, GD, 1.3);
    circle(c, t.x, t.y, 3.2, i % 2 ? MG.lapis : MG.vermilion, GD, 0.8);
    circle(c, t.x - 0.8, t.y - 0.8, 1.3, '#fffbe6');
    // 羽枝金线
    const mid = q[Math.floor(q.length / 2)];
    for (let k = 0; k < 3; k += 1) {
      c.beginPath(); c.moveTo(mid.x + k * 3 - 3, mid.y); c.lineTo(mid.x + k * 3 - 5, mid.y + 9);
      c.strokeStyle = 'rgba(248,227,163,0.55)'; c.lineWidth = 0.9; c.stroke();
    }
  }
}

function drawWingNear(c, wing) {
  const outline = wing.covertsOutline;
  // 覆羽：群青底 + 金线细鳞 + 中央宝石花
  const cg = c.createLinearGradient(474, 403, 690, 532);
  cg.addColorStop(0, '#2a5fa8'); cg.addColorStop(0.5, '#1e4f93'); cg.addColorStop(1, '#143767');
  fillStroke(c, (cc) => smoothClosed(cc, outline), cg, INK, 3.4);
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const p of outline) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  c.save();
  c.beginPath(); smoothClosed(c, outline); c.clip();
  // 金线鳞羽（发丝细）
  c.strokeStyle = 'rgba(248,227,163,0.62)'; c.lineWidth = 1.25; c.lineCap = 'round';
  for (let row = 0; row < 5; row += 1) {
    const y = minY + 10 + row * 17;
    for (let x = minX - 8 + (row % 2 ? 9 : 0); x < maxX + 12; x += 20) {
      c.beginPath(); c.arc(x, y, 9, 0.12 * Math.PI, 0.88 * Math.PI); c.stroke();
      mgDot(c, x + 10, y - 4, 1.6, MG.vermilion);
    }
  }
  // 中央宝花（翼上金线大花）
  const wx = (wing.shoulder.x + wing.elbow.x + wing.wrist.x + wing.grip.x) / 4;
  const wy = (wing.shoulder.y + wing.elbow.y + wing.wrist.y + wing.grip.y) / 4;
  rosette(c, wx, wy, 19, { petal: GB, petal2: GL, center: MG.vermilion, line: GD }, 8);
  circle(c, wx, wy, 3.2, MG.emerald, GD, 1);
  for (let i = 0; i < 4; i += 1) {
    const a = i * TAU / 4 + 0.39;
    leaf(c, wx + Math.cos(a) * 21, wy + Math.sin(a) * 21, 13, 3.4, a, MG.emeraldLight, GD, 0.7);
  }
  c.restore();
  c.beginPath(); smoothClosed(c, outline); c.strokeStyle = INK; c.lineWidth = 3.4; c.lineJoin = 'round'; c.stroke();
  // 金边
  c.beginPath(); smoothClosed(c, outline); c.strokeStyle = GL; c.lineWidth = 1.15; c.stroke();

  // 初级飞羽：孔雀绿 / 群青相间，金线羽枝
  const fills = [MG.peacock, MG.lapis, '#1b7a6c', MG.lapisDeep, MG.peacock];
  for (let i = 0; i < wing.primaries.length; i += 1) {
    const f = wing.primaries[i];
    const q = plume(c, f.base, f.control, f.tip, f.width * 0.7, fills[i % fills.length], INK, GL, 3);
    // 金线羽枝
    const n = q.length;
    for (let k = 4; k < n - 2; k += 5) {
      const p = q[k]; const prev = q[k - 1];
      const ang = Math.atan2(p.y - prev.y, p.x - prev.x) + Math.PI * 0.5;
      const w = f.width * 0.4 * Math.sin(Math.PI * k / (n - 1));
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + Math.cos(ang) * w * 0.8 - 5, p.y + Math.sin(ang) * w * 0.8 + 2);
      c.strokeStyle = 'rgba(248,227,163,0.55)'; c.lineWidth = 1.05; c.lineCap = 'round'; c.stroke();
    }
    const t = f.tip;
    circle(c, t.x, t.y, 4.8, GB, GD, 1.2); circle(c, t.x, t.y, 2.5, MG.vermilion, GD, 0.7);
  }
}

function drawTorso(c, pel) {
  const t = pel.torso;
  const g = c.createLinearGradient(t.rump.x, t.back.y, t.chest.x, t.belly.y);
  g.addColorStop(0, '#188374'); g.addColorStop(0.5, '#0f6a60'); g.addColorStop(1, '#0b4d4a');
  fillStroke(c, (cc) => smoothClosed(cc, t.outline), g, INK, 3.4);
  c.save();
  c.beginPath(); smoothClosed(c, t.outline); c.clip();
  c.translate(t.center.x, t.center.y);
  c.rotate(t.angle);
  // 金线羽鳞（沿体轴）
  c.strokeStyle = 'rgba(248,227,163,0.66)'; c.lineWidth = 1.35; c.lineCap = 'round';
  for (let row = 0; row < 9; row += 1) {
    const y = -68 + row * 13;
    for (let x = -114 + (row % 2 ? 9 : 0); x < 120; x += 19) {
      c.beginPath(); c.arc(x, y, 8.8, 0.12 * Math.PI, 0.88 * Math.PI); c.stroke();
    }
  }
  // 腹侧金红宝相花饰带
  c.beginPath(); c.ellipse(-8, 24, 94, 26, 0, 0, TAU); c.fillStyle = 'rgba(193,58,41,0.96)'; c.fill();
  c.strokeStyle = GB; c.lineWidth = 2; c.stroke();
  for (let i = -2; i <= 2; i += 1) {
    rosette(c, -8 + i * 34, 24, 7.6, { petal: GB, petal2: GL, center: i % 2 ? MG.emerald : MG.lapis, line: GD }, 8);
    if (i < 2) { circle(c, -8 + i * 34 + 17, 24, 2.2, GB, GD, 0.6); }
  }
  // 金线脊
  c.beginPath(); c.moveTo(-108, -16); c.quadraticCurveTo(-28, -68, 96, -34);
  c.strokeStyle = 'rgba(248,227,163,0.5)'; c.lineWidth = 4.2; c.stroke();
  c.restore();
}

function drawNeck(c, pel) {
  const n = pel.neck;
  const outline = n.outline;
  const g = c.createLinearGradient(n.base.x, n.base.y, n.head.x, n.head.y);
  g.addColorStop(0, '#f4e7ca'); g.addColorStop(0.5, '#fbf3df'); g.addColorStop(1, '#f1dfb8');
  fillStroke(c, (cc) => smoothClosed(cc, outline), g, INK, 3.3);
  c.save();
  c.beginPath(); smoothClosed(c, outline); c.clip();
  // 金线鳞羽
  c.strokeStyle = 'rgba(201,154,51,0.62)'; c.lineWidth = 1.25; c.lineCap = 'round';
  for (const i of [3, 6, 9, 12]) {
    const l = n.left[i]; const r = n.right[i]; const mid = n.points[i];
    c.beginPath(); c.moveTo(l.x, l.y); c.quadraticCurveTo(mid.x + (mid.x - (l.x + r.x) / 2) * 0.1, mid.y + 9, r.x, r.y); c.stroke();
  }
  for (const i of [4, 7, 10, 13]) {
    const ctr = n.points[i];
    for (const off of [-7, 0, 7]) mgDot(c, ctr.x + off, ctr.y + 4 + Math.abs(off) * 0.3, 1.3, GL, GD, 0.4);
  }
  // 领圈宝石带
  for (const i of [3, 12]) {
    const l = n.left[i]; const r = n.right[i];
    c.beginPath(); c.moveTo(l.x, l.y); c.lineTo(r.x, r.y); c.strokeStyle = MG.vermilion; c.lineWidth = 5.4; c.lineCap = 'round'; c.stroke();
    c.beginPath(); c.moveTo(l.x, l.y); c.lineTo(r.x, r.y); c.strokeStyle = GB; c.lineWidth = 1.5; c.stroke();
    for (let k = 0; k < 4; k += 1) {
      const t = (k + 0.5) / 4;
      circle(c, l.x + (r.x - l.x) * t, l.y + (r.y - l.y) * t, 2.4, k % 2 ? MG.emerald : GL, GD, 0.8);
    }
  }
  c.restore();
  c.beginPath(); smoothClosed(c, outline); c.strokeStyle = INK; c.lineWidth = 3.3; c.lineJoin = 'round'; c.stroke();
}

function drawCrest(c, pel) {
  const fills = [MG.peacock, MG.lapis, '#1b7a6c', MG.rose];
  for (let i = 0; i < pel.crest.length; i += 1) {
    const f = pel.crest[i];
    const dx = f.tip.x - f.base.x; const dy = f.tip.y - f.base.y;
    const tip = { x: f.tip.x + dx * 0.24, y: f.tip.y + dy * 0.24 };
    const ctrl = { x: f.control.x + dx * 0.1, y: f.control.y + dy * 0.1 };
    const q = plume(c, f.base, ctrl, tip, f.width * 0.82, fills[i % fills.length], INK, GL, 3);
    // 孔雀眼斑
    circle(c, tip.x, tip.y, 5.4, GB, GD, 1.3);
    circle(c, tip.x, tip.y, 3.3, i % 2 ? MG.lapis : MG.vermilion, GD, 0.9);
    circle(c, tip.x - 0.9, tip.y - 0.9, 1.4, '#fffbe6');
    // 细羽枝
    for (let k = 4; k < q.length - 3; k += 5) {
      const p = q[k]; const prev = q[k - 1];
      const ang = Math.atan2(p.y - prev.y, p.x - prev.x) + Math.PI * 0.5;
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + Math.cos(ang) * 9, p.y + Math.sin(ang) * 9 + 1);
      c.strokeStyle = 'rgba(248,227,163,0.5)'; c.lineWidth = 1; c.stroke();
    }
  }
}

function drawPouch(c, pel) {
  const pouch = pel.pouch; const pts = pouch.outline;
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  const g = c.createLinearGradient(minX, minY, maxX, maxY);
  g.addColorStop(0, '#d24d31'); g.addColorStop(0.55, '#c13a29'); g.addColorStop(1, '#8e2621');
  fillStroke(c, (cc) => smoothClosed(cc, pts), g, null, 0);
  c.save();
  c.beginPath(); smoothClosed(c, pts); c.clip();
  // 底部暗部
  const sg = c.createLinearGradient(0, minY, 0, maxY);
  sg.addColorStop(0, 'rgba(255,180,120,0.18)'); sg.addColorStop(0.55, 'rgba(120,24,20,0)'); sg.addColorStop(1, 'rgba(60,8,10,0.5)');
  c.fillStyle = sg; c.fillRect(minX - 8, minY - 8, maxX - minX + 16, maxY - minY + 20);
  // 金线细鳞
  c.strokeStyle = 'rgba(248,227,163,0.7)'; c.lineWidth = 1.3; c.lineCap = 'round';
  let row = 0;
  for (let y = minY + 14; y < maxY - 2; y += 14.5) {
    for (let x = minX - 4 + (row % 2 ? 9 : 0); x < maxX + 10; x += 19) {
      c.beginPath(); c.arc(x, y, 8.4, 0.12 * Math.PI, 0.88 * Math.PI); c.stroke();
    }
    row += 1;
  }
  // 中央金线大花
  const bc = { x: (minX + maxX) / 2 - 4, y: minY + (maxY - minY) * 0.52 };
  rosette(c, bc.x, bc.y, 19, { petal: GB, petal2: GL, center: MG.lapisDeep, line: GD }, 8);
  circle(c, bc.x, bc.y, 3, MG.cream, GD, 0.8);
  for (let i = 0; i < 4; i += 1) {
    const a = i * TAU / 4 + 0.39;
    leaf(c, bc.x + Math.cos(a) * 21, bc.y + Math.sin(a) * 21, 12, 3.2, a, MG.emeraldLight, GD, 0.6);
  }
  c.restore();
  c.beginPath(); smoothClosed(c, pts); c.strokeStyle = INK; c.lineWidth = 3.4; c.lineJoin = 'round'; c.stroke();
  // 内金线
  c.save(); c.beginPath(); smoothClosed(c, pts); c.strokeStyle = 'rgba(248,227,163,0.6)'; c.lineWidth = 1.1; c.stroke(); c.restore();
  // 囊底宝石坠
  const b = pouch.bottom;
  circle(c, b.x - 18, b.y - 22, 9, GL, GD, 1.8);
  circle(c, b.x - 18, b.y - 22, 5.2, MG.vermilion, GD, 1.1);
  circle(c, b.x - 18, b.y - 22, 2.0, GB);
}

function drawBeak(c, pel) {
  const ub = pel.upperBeak; const lb = pel.lowerBeak;
  // 下喙
  fillStroke(c, (cc) => smoothClosed(cc, lb.outline), '#e4b98a', INK, 2.9);
  // 上喙
  const g = c.createLinearGradient(ub.outline[0].x, ub.outline[0].y, ub.tip.x, ub.tip.y);
  g.addColorStop(0, '#f7ecd2'); g.addColorStop(0.6, '#eacb8a'); g.addColorStop(1, '#d9a441');
  fillStroke(c, (cc) => smoothClosed(cc, ub.outline), g, null, 0);
  c.save();
  c.beginPath(); smoothClosed(c, ub.outline); c.clip();
  // 喙尖朱砂
  const tip = ub.tip;
  const rg = c.createRadialGradient(tip.x, tip.y, 2, tip.x, tip.y, 40);
  rg.addColorStop(0, 'rgba(193,58,41,0.96)'); rg.addColorStop(0.55, 'rgba(193,58,41,0.6)'); rg.addColorStop(1, 'rgba(193,58,41,0)');
  c.fillStyle = rg; c.fillRect(tip.x - 46, tip.y - 46, 92, 92);
  // 金线花纹
  c.strokeStyle = 'rgba(142,106,34,0.6)'; c.lineWidth = 1.1;
  const ridge = ub.ridge;
  for (let k = 1; k < ridge.length - 1; k += 1) {
    const p = ridge[k];
    c.beginPath(); c.arc(p.x - 4, p.y + 16, 8, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke();
    mgDot(c, p.x - 4, p.y + 7, 1.4, MG.vermilion);
  }
  c.restore();
  c.beginPath(); smoothClosed(c, ub.outline); c.strokeStyle = INK; c.lineWidth = 3.3; c.lineJoin = 'round'; c.stroke();
  c.beginPath(); tracePolyline(c, ridge, false); c.strokeStyle = GD; c.lineWidth = 2.1; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
  const n = pel.beak.nostril;
  c.save(); c.translate(n.x, n.y); c.rotate(n.angle || 0);
  c.beginPath(); c.ellipse(0, 0, n.rx * 0.9, n.ry * 1.05, 0, 0, TAU); c.fillStyle = INK; c.fill();
  c.strokeStyle = GL; c.lineWidth = 1; c.stroke();
  c.restore();
  // 喙上金线回纹与宝石
  for (let k = 1; k < ridge.length - 1; k += 1) {
    const p = ridge[k];
    circle(c, p.x, p.y + 12, 2.0, k % 2 ? MG.vermilion : GL, GD, 0.7);
  }
  circle(c, ub.hookTip.x - 3, ub.hookTip.y - 2, 2.2, GB);
}

function drawHead(c, pel) {
  const h = pel.head; const hc = h.center;
  c.save();
  c.translate(hc.x, hc.y); c.rotate(h.angle || 0);
  c.beginPath(); c.ellipse(0, 0, h.rx + 2.4, h.ry + 1.8, 0, 0, TAU);
  const g = c.createLinearGradient(-h.rx, -h.ry, h.rx, h.ry);
  g.addColorStop(0, '#1b8b7c'); g.addColorStop(0.55, '#0f6a60'); g.addColorStop(1, '#0a4a48');
  c.fillStyle = g; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.3; c.lineJoin = 'round'; c.stroke();
  // 象牙色面斑（眼周）
  c.beginPath(); c.ellipse(4, -1, 24.4, 20, 0.1, 0, TAU); c.fillStyle = '#fbf3df'; c.fill(); c.strokeStyle = GD; c.lineWidth = 1.6; c.stroke();
  // 面斑金线花纹
  for (let i = 0; i < 5; i += 1) mgDot(c, -8 + i * 6.4, 17 - Math.abs(i - 2) * 1.4, 1.35, GL, GD, 0.4);
  // 金线额带 + 宝石
  c.beginPath(); c.ellipse(0, -1, h.rx + 1.4, h.ry + 0.5, 0, Math.PI * 1.02, Math.PI * 1.98);
  c.strokeStyle = INK; c.lineWidth = 8.4; c.lineCap = 'round'; c.stroke();
  c.beginPath(); c.ellipse(0, -1, h.rx + 1.4, h.ry + 0.5, 0, Math.PI * 1.02, Math.PI * 1.98);
  c.strokeStyle = GL; c.lineWidth = 5.6; c.lineCap = 'round'; c.stroke();
  for (const a of [Math.PI * 1.14, Math.PI * 1.32, Math.PI * 1.5, Math.PI * 1.68, Math.PI * 1.86]) {
    const px = Math.cos(a) * (h.rx - 0.5); const py = -1 + Math.sin(a) * (h.ry - 0.5);
    circle(c, px, py, 3.2, a === Math.PI * 1.5 ? MG.vermilion : a === Math.PI * 1.32 || a === Math.PI * 1.68 ? MG.emerald : MG.lapis, GD, 1);
    circle(c, px - 0.9, py - 0.9, 0.9, GB);
  }
  c.restore();

  // 大眼：金圈、蓝宝石虹膜、黑瞳
  const e = pel.eyes.near.center;
  circle(c, e.x, e.y, 15.6, GD, null, 0);
  circle(c, e.x, e.y, 14.4, '#fff8e8', GD, 1.4);
  circle(c, e.x + 1.4, e.y, 9.4, MG.lapis, GD, 1.6);
  circle(c, e.x + 1.4, e.y, 5.4, '#160f0a');
  circle(c, e.x - 3.4, e.y - 4.4, 2.8, '#ffffff');
  circle(c, e.x + 5.4, e.y + 4.2, 1.6, 'rgba(255,250,235,0.85)');
  c.beginPath(); c.arc(e.x, e.y, 18.4, Math.PI * 1.08, Math.PI * 1.92);
  c.strokeStyle = INK; c.lineWidth = 2.6; c.lineCap = 'round'; c.stroke();
  c.beginPath(); c.arc(e.x, e.y, 20.2, Math.PI * 1.18, Math.PI * 1.82);
  c.strokeStyle = GL; c.lineWidth = 1.3; c.lineCap = 'round'; c.stroke();
  // 眼下金红点妆
  for (let i = 0; i < 3; i += 1) circle(c, e.x - 11 + i * 11, e.y + 21 + (i === 1 ? 2.4 : 0), 2.2, i === 1 ? MG.vermilion : GL, GD, 0.7);

  // 远眼
  const ef = pel.eyes.far.center;
  circle(c, ef.x, ef.y, 6.6, '#fff8e8', GD, 1.4);
  circle(c, ef.x + 0.6, ef.y, 3.5, MG.lapis, GD, 1);
  circle(c, ef.x + 0.6, ef.y, 1.7, '#160f0a');

  // 皇家羽饰 kalgi（金座 + 宝石 + 羽翎，随头部）
  const top = pel.head.top;
  const kx = top.x + 4; const ky = top.y + 4;
  leaf(c, kx - 2, ky - 4, 30, 5.6, -1.02, GL, GD, 1.2);
  leaf(c, kx - 6, ky - 6, 24, 4.4, -1.36, '#fffaf0', GD, 1.1);
  c.beginPath(); c.moveTo(kx, ky + 4); c.lineTo(kx + 17, ky - 24); c.strokeStyle = GD; c.lineWidth = 2.4; c.stroke();
  circle(c, kx + 17, ky - 25, 3.6, MG.vermilion, GD, 1.2);
  circle(c, kx + 15.6, ky - 26.4, 1.2, '#fffbe6');
  rosette(c, kx, ky + 2, 8.4, { petal: GB, petal2: GL, center: MG.vermilion, line: GD }, 8);
  circle(c, kx, ky + 2, 2.4, MG.emerald, GD, 0.8);

  // 金耳坠（用近眼位置偏下左）
  const ex = hc.x - 23; const ey = hc.y + 15;
  circle(c, ex, ey, 7.6, GL, GD, 1.8);
  circle(c, ex, ey, 4, MG.vermilion, GD, 1);
  c.beginPath(); c.moveTo(ex, ey + 8); c.lineTo(ex, ey + 22); c.strokeStyle = GD; c.lineWidth = 1.6; c.stroke();
  circle(c, ex, ey + 24, 3.8, MG.cream, GD, 1.1);
  circle(c, ex, ey + 31, 3.2, MG.peacock, GD, 1);
  for (const dx of [-5, 5]) { c.beginPath(); c.moveTo(ex, ey + 8); c.quadraticCurveTo(ex + dx, ey + 20, ex + dx * 1.3, ey + 30); c.strokeStyle = GL; c.lineWidth = 1.2; c.stroke(); circle(c, ex + dx * 1.3, ey + 32, 1.8, MG.vermilion, GD, 0.6); }
}

function drawNecklace(c, pel) {
  const nb = pel.neck.base;
  const p0 = { x: nb.x - 50, y: nb.y + 10 };
  const p1 = { x: nb.x + 4, y: nb.y + 60 };
  const p2 = { x: nb.x + 42, y: nb.y + 10 };
  const q = sampleQuadratic(p0, p1, p2, 16);
  polyStroke(c, q, GD, 2.4);
  const cols = [MG.cream, GL, MG.vermilion, MG.emerald, GB];
  for (let i = 1; i < q.length - 1; i += 1) {
    const p = q[i];
    circle(c, p.x, p.y, i % 2 ? 4.8 : 3.6, cols[i % cols.length], GD, 1.1);
    if (i % 2) circle(c, p.x - 1.2, p.y - 1.2, 1.1, 'rgba(255,255,255,0.8)');
  }
  // 第二串细珠
  for (let i = 2; i < q.length - 2; i += 2) circle(c, q[i].x + 1, q[i].y + 11, 2.3, GB, GD, 0.7);
  // 金莲吊坠
  const mid = q[Math.floor(q.length / 2)];
  circle(c, mid.x, mid.y + 19, 14, GL, GD, 1.8);
  rosette(c, mid.x, mid.y + 19, 10, { petal: MG.vermilion, petal2: GB, center: MG.emerald, line: GD }, 8);
  circle(c, mid.x, mid.y + 41, 4.2, MG.vermilion, GD, 1.2);
  circle(c, mid.x - 1.2, mid.y + 39.8, 1.3, '#fffbe6');
}

// ============================ 入口 ============================

export function drawMughalHero(c, pose) {
  if (!pose || !pose.pelican || !pose.bike) return;
  const pel = pose.pelican; const bike = pose.bike;
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';

  drawLeg(c, pel.legs.far, true);
  drawCrank(c, bike.farCrank, true);
  drawWingFar(c, pel.wings.far);

  drawWheel(c, bike.wheels.rear);
  drawWheel(c, bike.wheels.front);
  drawBikeFrame(c, pose);
  drawChain(c, bike);
  drawChainring(c, bike);
  drawSaddle(c, bike);
  drawHandlebar(c, bike);
  drawCrank(c, bike.nearCrank, false);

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