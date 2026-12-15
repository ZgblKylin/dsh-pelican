/**
 * 版块 6 · 清明上河图 —— 专属主角重绘（界画细墨线 + 浅绛/花青/藤黄淡彩）
 * 全部形状由 env.screenPose 的关节点、轮廓、角度实时生成：辐条/链条/曲柄/双腿 IK/双翼/喙囊随姿势变化。
 */

import {
  TAU, clamp, lerp, hexAlpha, mixColor, sampleCatmullRom, sampleQuadratic, quadraticPoint,
  leafOutline, tracePolyline, strokeInk, gearPoints, strokeDryBrush,
} from '../kit/index.js';
import { capsulePolygon, along } from '../rig/draw-utils.js';

const C = {
  ink: '#2a2016', inkDeep: '#1a130b', inkSoft: '#5a4833',
  ivory: '#fcf5e3', ivoryMid: '#f0e2c2', ivoryShade: '#d6c09a', ivoryDeep: '#b9a077',
  azDeep: '#213c48', az: '#40626f', azLight: '#82a1a6', azPale: '#c4d2cb',
  maDeep: '#4d6750', ma: '#6d8a66', maLight: '#98b18d', maPale: '#d2dec3',
  ochre: '#c48c55', ochreDeep: '#95603a', ochrePale: '#e3bd87',
  gamboge: '#daae54', gambogeDeep: '#b3863f', gold: '#d8b66b',
  cinnabar: '#a93b2a', sweat: '#86b2b3',
};

// ---------------------------------------------------------------------------
// 基础笔法
// ---------------------------------------------------------------------------

function trace(ctx, pts, closed) {
  ctx.beginPath();
  tracePolyline(ctx, pts, closed);
}

function plain(ctx, pts, color, width, alpha = 1, smooth = false, closed = false, per = 7) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const path = smooth ? sampleCatmullRom(pts, per, closed) : pts;
  trace(ctx, path, closed);
  ctx.stroke();
  ctx.restore();
}

function fillShape(ctx, pts, fill, alpha = 1, smooth = true, per = 7) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  if (smooth) {
    const sp = sampleCatmullRom(pts, per, true);
    for (let i = 1; i < sp.length; i += 1) ctx.lineTo(sp[i].x, sp[i].y);
  } else {
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function clipTo(ctx, pts, fn, smooth = true, per = 8) {
  ctx.save();
  const path = smooth ? sampleCatmullRom(pts, per, true) : pts;
  trace(ctx, path, true);
  ctx.clip();
  try { fn(); } finally { ctx.restore(); }
}

function ring(ctx, x, y, r, color, width, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

function dot(ctx, x, y, r, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function inkBrush(ctx, pts, o = {}) {
  const { seed = 1, width = 3, color = C.inkDeep, alpha = 1, jitter = 1.0, closed = false, taperIn = 0.06, taperOut = 0.16, minWidth = 0.18, pressure = 0.15 } = o;
  return strokeInk(ctx, pts, { seed, width, color, alpha, jitter, closed, taperIn, taperOut, minWidth, pressure });
}

function capsule(ctx, a, b, ra, rb, fill, stroke, lw = 2.6, alpha = 1, arcSeg = 7) {
  const pts = capsulePolygon(a, b, ra, rb, arcSeg);
  fillShape(ctx, pts, fill, alpha, false);
  if (stroke) plain(ctx, pts, stroke, lw, alpha, false, true);
  return pts;
}

function softBlob(ctx, cx, cy, rx, ry, color, alpha) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, hexAlpha(color, alpha));
  g.addColorStop(0.6, hexAlpha(color, alpha * 0.55));
  g.addColorStop(1, hexAlpha(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 车轮
// ---------------------------------------------------------------------------

function drawWheel(ctx, w, seed, far) {
  const c = w.center;
  const R = w.radius;
  ctx.save();
  // 外胎：浓墨圈 + 石青反光
  ring(ctx, c.x, c.y, R - 3.4, C.inkDeep, 7.6, 0.96);
  ring(ctx, c.x, c.y, R - 7.2, 'rgba(228,235,220,0.34)', 1.5, 0.8);
  ring(ctx, c.x, c.y, R - 14.2, C.az, 2.2, 0.5);
  // 轮圈
  ring(ctx, c.x, c.y, w.rimRadius - 0.4, C.ink, 3.4, 0.95);
  ring(ctx, c.x, c.y, w.spokeRadius, C.inkSoft, 1.25, 0.76);
  // 16 根辐条
  for (let i = 0; i < w.spokes.length; i += 1) {
    const sp = w.spokes[i];
    plain(ctx, [sp.from, sp.to], i % 2 === 0 ? C.ink : C.inkSoft, i % 2 === 0 ? 1.7 : 1.15, i % 2 === 0 ? 0.86 : 0.72);
  }
  // 气嘴与黄铜珠
  const vdx = c.x - w.valve.x;
  const vdy = c.y - w.valve.y;
  const vl = Math.hypot(vdx, vdy) || 1;
  plain(ctx, [w.valve, { x: w.valve.x + (vdx / vl) * 10, y: w.valve.y + (vdy / vl) * 10 }], C.inkDeep, 2.6, 0.92);
  dot(ctx, w.bead.x, w.bead.y, 3.4, C.gold, 0.95);
  ring(ctx, w.bead.x, w.bead.y, 3.4, C.inkSoft, 1.0, 0.8);
  // 花鼓
  dot(ctx, c.x, c.y, w.hubRadius + 1.6, C.inkDeep, 0.96);
  dot(ctx, c.x, c.y, w.hubRadius - 1.8, C.ivoryMid, 1);
  ring(ctx, c.x, c.y, w.hubRadius - 1.0, C.az, 1.6, 0.85);
  dot(ctx, c.x, c.y, 3.8, C.ochreDeep, 1);
  dot(ctx, c.x - 1.1, c.y - 1.1, 1.3, C.gold, 0.8);
  // 轮上石青提亮弧
  ctx.strokeStyle = hexAlpha(C.azLight, 0.4);
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(c.x, c.y, R - 6.4, -2.72 + w.angle * 0.0, -2.05);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 自行车：车架、坐垫、车把、传动
// ---------------------------------------------------------------------------

function tube(ctx, pts, outerW, innerW, seed, alpha = 1, smooth = false) {
  const path = smooth ? sampleCatmullRom(pts, 8, false) : pts;
  strokeInk(ctx, path, {
    seed, width: outerW, color: C.inkDeep, alpha: 0.95 * alpha, jitter: 0.8,
    pressure: 0.11, taperIn: 0, taperOut: 0, minWidth: 0.82, step: 8,
  });
  ctx.save();
  ctx.globalAlpha *= alpha * 0.62;
  ctx.strokeStyle = '#d2aa74';
  ctx.lineWidth = innerW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  trace(ctx, path, false);
  ctx.stroke();
  ctx.restore();
}

function drawFrame(ctx, pose) {
  const f = pose.bike.frame;
  const hb = pose.bike.handlebar;
  const s = pose.bike.saddle;
  // 远侧前叉片（淡墨）
  plain(ctx, [
    { x: f.fork.crown.x - 3, y: f.fork.crown.y + 1 },
    { x: f.fork.points[5].x - 6, y: f.fork.points[5].y + 1 },
    { x: f.fork.points[10].x - 5, y: f.fork.points[10].y + 0.5 },
    { x: f.fork.hub.x - 4, y: f.fork.hub.y + 1 },
  ], C.inkSoft, 5.2, 0.55, true, false, 6);
  // 主车架管
  tube(ctx, [f.chainStay.front, f.chainStay.rear], 5.6, 1.8, 1020);
  tube(ctx, [f.seatStay.front, f.seatStay.rear], 4.8, 1.5, 1021);
  tube(ctx, [f.seatTube.bottom, f.seatTube.top], 8.2, 2.8, 1022);
  tube(ctx, [f.topTube.rear, f.topTube.front], 7.4, 2.5, 1023);
  tube(ctx, [f.downTube.rear, f.downTube.front], 9.2, 3.2, 1024);
  tube(ctx, [f.headTube.top, f.headTube.bottom], 10.6, 3.6, 1025);
  tube(ctx, f.fork.points, 7.0, 2.2, 1026, 1, true);
  // 接头与环箍
  for (const [p, r] of [[f.seatCluster, 6.2], [f.headTube.top, 6.8], [f.headTube.bottom, 6.8], [f.bb, 8.4]]) {
    dot(ctx, p.x, p.y, r, C.inkDeep, 0.95);
    ring(ctx, p.x, p.y, r, C.gold, 1.7, 0.82);
    dot(ctx, p.x - 1, p.y - 1, 1.5, C.gold, 0.85);
  }
  // 头管石青小饰
  const hMid = { x: (f.headTube.top.x + f.headTube.bottom.x) / 2, y: (f.headTube.top.y + f.headTube.bottom.y) / 2 };
  ctx.save();
  ctx.translate(hMid.x, hMid.y);
  ctx.rotate(Math.atan2(f.headTube.bottom.y - f.headTube.top.y, f.headTube.bottom.x - f.headTube.top.x));
  ctx.beginPath();
  ctx.ellipse(0, 0, 2.6, 6.4, 0, 0, TAU);
  ctx.fillStyle = C.azLight;
  ctx.fill();
  ctx.strokeStyle = C.inkDeep;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();
  // 座管
  tube(ctx, [f.seatPostTop, f.seatCluster], 6.2, 2.0, 1030);
  // 鞍轨与坐垫
  plain(ctx, [s.railA, s.railMid, s.railB], C.inkSoft, 2.4, 0.85, true, false, 6);
  const sg = ctx.createLinearGradient(s.tail.x, s.topBack.y, s.nose.x, s.underside.y);
  sg.addColorStop(0, '#7b4b2f');
  sg.addColorStop(0.5, '#a2683d');
  sg.addColorStop(1, '#c99a5b');
  fillShape(ctx, s.outline, sg, 1, true, 8);
  inkBrush(ctx, s.outline, { seed: 1040, width: 3.2, color: C.inkDeep, closed: true, jitter: 0.6, alpha: 0.95 });
  clipTo(ctx, s.outline, () => {
    for (let i = 0; i < 4; i += 1) {
      const y = s.topBack.y + 8 + i * 6.2;
      plain(ctx, [{ x: s.tail.x + 13, y }, { x: s.tail.x + 46, y: y + 1 }, { x: s.nose.x - 14, y: y - 1 }], 'rgba(246,228,186,0.42)', 1.3, 0.8, true, false, 5);
    }
  }, true, 8);
  plain(ctx, [s.topBack, s.top, s.topFront], 'rgba(250,235,198,0.6)', 1.8, 0.75, true, false, 6);
  // 座下的石青鞍囊小挂饰
  const sackX = s.tail.x + 2;
  const sackY = s.underside.y - 6;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(sackX, sackY + 10, 11, 15, -0.3, 0, TAU);
  const gs = ctx.createLinearGradient(sackX - 10, sackY, sackX + 10, sackY + 22);
  gs.addColorStop(0, C.maLight);
  gs.addColorStop(1, C.maDeep);
  ctx.fillStyle = gs;
  ctx.fill();
  ctx.strokeStyle = C.inkDeep;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sackX - 6, sackY - 1);
  ctx.quadraticCurveTo(sackX, sackY - 6, sackX + 6, sackY - 1);
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();
  // 座舱：把立、把横、刹车把
  tube(ctx, [f.headTube.top, f.stem.top], 6.0, 1.9, 1050);
  tube(ctx, [f.stem.top, f.stem.clamp], 6.4, 2.0, 1051);
  strokeInk(ctx, hb.points, { seed: 1052, width: 8.0, color: C.inkDeep, alpha: 0.95, jitter: 0.6, pressure: 0.1, taperIn: 0, taperOut: 0.08, minWidth: 0.7 });
  plain(ctx, hb.points, 'rgba(226,190,136,0.62)', 2.6, 0.7, true, false, 7);
  plain(ctx, hb.lever, C.ink, 2.4, 0.92, true, false, 6);
  // 车铃：石青圆铃
  dot(ctx, hb.bell.x, hb.bell.y, 6.2, C.azLight, 1);
  ring(ctx, hb.bell.x, hb.bell.y, 6.2, C.inkDeep, 2.2, 0.95);
  dot(ctx, hb.bell.x - 1.6, hb.bell.y - 1.8, 1.9, '#f7f2dc', 0.85);
  plain(ctx, [hb.bell, { x: hb.bell.x + 8, y: hb.bell.y - 8 }], C.inkDeep, 1.7, 0.85);
  // 握把
  const ga = hb.gripStart;
  const gb = hb.gripEnd;
  plain(ctx, [ga, gb], C.inkDeep, 12.4, 0.96);
  plain(ctx, [ga, gb], '#8a5a3a', 7.2, 0.9);
  for (let i = 0; i < 5; i += 1) {
    const p = along(ga, gb, 0.16 + i * 0.17);
    plain(ctx, [{ x: p.x - (gb.x - ga.x) * 0.1, y: p.y - (gb.y - ga.y) * 0.1 }, { x: p.x + (gb.x - ga.x) * 0.1, y: p.y + (gb.y - ga.y) * 0.1 }], C.gold, 1.7, 0.8);
  }
  dot(ctx, gb.x, gb.y, 4.2, C.inkDeep, 0.96);
  ring(ctx, gb.x, gb.y, 4.2, C.gold, 1.4, 0.8);
  // 挂在把手上的酒葫芦（藤黄＋朱砂绳）
  const hx = hb.clamp.x + 8;
  const hy = hb.clamp.y + 22;
  ctx.save();
  plain(ctx, [{ x: hb.clamp.x + 4, y: hb.clamp.y + 8 }, { x: hx, y: hy - 10 }], C.cinnabar, 2.2, 0.9);
  ctx.beginPath();
  ctx.ellipse(hx, hy + 2, 8.5, 10.5, 0.15, 0, TAU);
  ctx.ellipse(hx + 0.4, hy - 10.5, 5.0, 5.6, 0, 0, TAU);
  const gg = ctx.createLinearGradient(hx - 8, hy - 14, hx + 8, hy + 12);
  gg.addColorStop(0, '#f1d58a');
  gg.addColorStop(0.6, C.gamboge);
  gg.addColorStop(1, C.gambogeDeep);
  ctx.fillStyle = gg;
  ctx.fill();
  ctx.strokeStyle = C.inkDeep;
  ctx.lineWidth = 2.0;
  ctx.stroke();
  plain(ctx, [{ x: hx - 7.4, y: hy - 5 }, { x: hx + 7.4, y: hy - 5 }], C.cinnabar, 2.2, 0.95);
  plain(ctx, [{ x: hx - 4.2, y: hy - 15 }, { x: hx + 4.2, y: hy - 15 }], C.cinnabar, 2.2, 0.95);
  dot(ctx, hx - 2.6, hy - 1.5, 2.2, 'rgba(255,250,225,0.6)', 0.9);
  ctx.restore();
}

function drawPedal(ctx, pedal, far) {
  const alpha = far ? 0.72 : 1;
  const x0 = pedal.left.x;
  const x1 = pedal.right.x;
  const y0 = pedal.center.y - pedal.halfThickness;
  const w = x1 - x0;
  const h = pedal.thickness;
  const pts = [
    { x: x0 + 3, y: y0 }, { x: x1 - 3, y: y0 }, { x: x1, y: y0 + 3 }, { x: x1, y: y0 + h - 3 },
    { x: x1 - 3, y: y0 + h }, { x: x0 + 3, y: y0 + h }, { x: x0, y: y0 + h - 3 }, { x: x0, y: y0 + 3 },
  ];
  fillShape(ctx, pts, far ? '#8f9c94' : '#2c4a47', alpha, false);
  plain(ctx, pts, C.inkDeep, far ? 2.0 : 2.5, alpha, false, true);
  for (let i = 0; i < 4; i += 1) {
    plain(ctx, [{ x: x0 + 9 + i * 8, y: y0 + 2 }, { x: x0 + 9 + i * 8, y: y0 + h - 2 }], far ? C.inkSoft : C.gold, 1.3, alpha * 0.72);
  }
  dot(ctx, pedal.center.x, pedal.center.y, 2.6, far ? C.inkSoft : C.gold, alpha);
}

function drawCrank(ctx, crank, far) {
  const alpha = far ? 0.68 : 1;
  const a = crank.armStart;
  const b = crank.center;
  const pts = [a, b];
  strokeInk(ctx, pts, { seed: far ? 1201 : 1301, width: far ? 6.2 : 7.8, color: far ? C.inkSoft : C.inkDeep, alpha: alpha * 0.95, jitter: 0.5, pressure: 0.1, taperIn: 0, taperOut: 0, minWidth: 0.8 });
  plain(ctx, pts, 'rgba(228,194,140,0.56)', far ? 1.8 : 2.6, alpha * 0.7);
  dot(ctx, a.x, a.y, 8.4, C.ivoryMid, alpha);
  ring(ctx, a.x, a.y, 8.4, C.inkDeep, far ? 2.2 : 2.8, alpha);
  ring(ctx, a.x, a.y, 4.0, C.azLight, 1.8, alpha * 0.9);
  drawPedal(ctx, crank.pedal, far);
}

function drawDrivetrain(ctx, pose) {
  const { chainring, cog, chain } = pose.bike;
  // 飞轮
  const cogPts = gearPoints(cog.center, cog.radius, cog.teeth, cog.toothDepth, cog.angle);
  plain(ctx, cogPts, C.ink, 1.8, 0.92, false, true);
  ring(ctx, cog.center.x, cog.center.y, 8.4, C.ink, 1.6, 0.9);
  // 牙盘
  const ringPts = gearPoints(chainring.center, chainring.radius, chainring.teeth, chainring.toothDepth, chainring.angle);
  fillShape(ctx, ringPts, 'rgba(244,235,212,0.72)', 0.88, false);
  plain(ctx, ringPts, C.inkDeep, 2.0, 0.95, false, true);
  ring(ctx, chainring.center.x, chainring.center.y, 25.0, C.ink, 2.2, 0.95);
  ring(ctx, chainring.center.x, chainring.center.y, 20.8, C.az, 1.4, 0.85);
  for (let i = 0; i < 5; i += 1) {
    const a = chainring.angle + (i + 0.5) * (TAU / 5);
    const hx = chainring.center.x + Math.cos(a) * 14.2;
    const hy = chainring.center.y + Math.sin(a) * 14.2;
    dot(ctx, hx, hy, 4.6, C.ivoryMid, 1);
    ring(ctx, hx, hy, 4.6, C.inkDeep, 1.6, 0.9);
    dot(ctx, hx, hy, 1.6, C.ochreDeep, 0.9);
  }
  // 链条：墨色链节随曲柄行进
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  trace(ctx, chain.loop, true);
  ctx.strokeStyle = C.inkDeep;
  ctx.lineWidth = 5.2;
  ctx.stroke();
  trace(ctx, chain.loop, true);
  ctx.strokeStyle = 'rgba(150,180,170,0.75)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.setLineDash([2.6, 5.4]);
  ctx.lineDashOffset = ((chain.travel % 8.0) + 8.0) % 8.0;
  trace(ctx, chain.loop, true);
  ctx.strokeStyle = C.inkDeep;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 腿与蹼足（象牙白股羽 + 赭黄反关节腿）
// ---------------------------------------------------------------------------

function drawLeg(ctx, leg, far, seed) {
  const alpha = far ? 0.84 : 1;
  const { hip, hock, ankle, foot } = leg;
  const legLight = far ? '#c79e6a' : '#e3b276';
  const legMid = far ? '#a97c50' : '#cb9257';
  const legDark = far ? '#845d3c' : '#a56a3d';
  const inkCol = far ? C.inkSoft : C.inkDeep;
  ctx.save();
  ctx.globalAlpha *= alpha;
  // 大腿：象牙白羽裤
  const thighPts = capsulePolygon(hip, hock, 19.5, 10.6, 8);
  const tg = ctx.createLinearGradient(hip.x - 12, hip.y - 14, hock.x + 8, hock.y + 10);
  tg.addColorStop(0, far ? '#ded3b8' : C.ivory);
  tg.addColorStop(0.55, far ? '#cbbfa2' : C.ivoryMid);
  tg.addColorStop(1, far ? '#b1a184' : C.ivoryShade);
  fillShape(ctx, thighPts, tg, 1, false);
  clipTo(ctx, thighPts, () => {
    const ux = hock.x - hip.x;
    const uy = hock.y - hip.y;
    const ul = Math.hypot(ux, uy) || 1;
    const dx = ux / ul;
    const dy = uy / ul;
    const nx = -dy;
    const ny = dx;
    ctx.strokeStyle = hexAlpha(C.inkSoft, 0.55);
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let row = 0; row < 3; row += 1) {
      const base = 0.24 + row * 0.22;
      ctx.beginPath();
      for (let k = 0; k < 4; k += 1) {
        const t = base + (k % 2) * 0.07;
        const c = along(hip, hock, t);
        const half = lerp(18, 10, t) * 0.9;
        const off = (k - 1.5) * 7.5;
        const px = c.x + nx * off;
        const py = c.y + ny * off;
        ctx.moveTo(px - nx * half * 0.5, py - ny * half * 0.5);
        ctx.quadraticCurveTo(px + dx * 7, py + dy * 7, px + nx * half * 0.35, py + ny * half * 0.35);
      }
      ctx.stroke();
    }
    // 石青淡晕
    softBlob(ctx, hip.x + nx * 6, hip.y + ny * 6 + 4, 26, 20, C.azLight, 0.2);
  }, false);
  inkBrush(ctx, thighPts, { seed: seed + 1, width: far ? 2.4 : 3.1, color: inkCol, closed: true, jitter: 0.7, alpha: 0.95 });
  // 股羽末端三枚小羽尖
  const ux = hock.x - hip.x;
  const uy = hock.y - hip.y;
  const ul = Math.hypot(ux, uy) || 1;
  const dx = ux / ul;
  const dy = uy / ul;
  const nx = -dy;
  const ny = dx;
  for (let i = 0; i < 3; i += 1) {
    const c = along(hip, hock, 0.62 + i * 0.1);
    const off = (i - 1) * 8;
    const tip = { x: c.x + dx * 22 + nx * off, y: c.y + dy * 22 + ny * off };
    plain(ctx, [{ x: c.x + nx * off * 0.4, y: c.y + ny * off * 0.4 }, { x: (c.x + tip.x) / 2 + nx * 2.5, y: (c.y + tip.y) / 2 + ny * 2.5 }, tip], inkCol, far ? 1.8 : 2.2, 0.85, true, false, 5);
  }
  // 跗跖骨
  const shankPts = capsulePolygon(hock, ankle, 8.4, 6.2, 8);
  const sg = ctx.createLinearGradient(hock.x, hock.y, ankle.x, ankle.y);
  sg.addColorStop(0, legLight);
  sg.addColorStop(0.5, legMid);
  sg.addColorStop(1, legDark);
  fillShape(ctx, shankPts, sg, 1, false);
  plain(ctx, shankPts, inkCol, far ? 2.4 : 3.0, 0.95, false, true);
  const snx = -(ankle.y - hock.y) / (Math.hypot(ankle.x - hock.x, ankle.y - hock.y) || 1);
  const sny = (ankle.x - hock.x) / (Math.hypot(ankle.x - hock.x, ankle.y - hock.y) || 1);
  for (let i = 0; i < 5; i += 1) {
    const t = 0.2 + i * 0.15;
    const c = along(hock, ankle, t);
    const half = lerp(8.4, 6.2, t) * 0.82;
    plain(ctx, [{ x: c.x + snx * half, y: c.y + sny * half }, { x: c.x - snx * half, y: c.y - sny * half }], 'rgba(94,56,30,0.5)', 1.4, 0.8);
  }
  // 关节
  dot(ctx, hock.x, hock.y, 9.8, legMid, 1);
  ring(ctx, hock.x, hock.y, 9.8, inkCol, far ? 2.2 : 2.8, 0.95);
  dot(ctx, hock.x - 2.6, hock.y - 2.8, 2.8, 'rgba(255,236,192,0.55)', 0.9);
  dot(ctx, ankle.x, ankle.y, 6.6, legLight, 1);
  ring(ctx, ankle.x, ankle.y, 6.6, inkCol, far ? 2.0 : 2.6, 0.95);
  // 蹼足
  const fg = ctx.createLinearGradient(foot.ankle.x, foot.ankle.y - 4, foot.sole.x, foot.sole.y + 6);
  fg.addColorStop(0, legLight);
  fg.addColorStop(0.5, legMid);
  fg.addColorStop(1, legDark);
  fillShape(ctx, foot.outline, fg, 1, true, 8);
  clipTo(ctx, foot.outline, () => {
    const wg = ctx.createLinearGradient(foot.ankle.x, foot.ankle.y, foot.toe.x, foot.toe.y);
    wg.addColorStop(0, 'rgba(255,238,196,0.42)');
    wg.addColorStop(0.6, 'rgba(255,238,196,0.04)');
    wg.addColorStop(1, 'rgba(92,46,22,0.32)');
    ctx.fillStyle = wg;
    ctx.fillRect(foot.heel.x - 40, foot.ankle.y - 20, 130, 86);
    for (const toe of foot.toes) {
      plain(ctx, [{ x: toe.base.x, y: toe.base.y }, { x: toe.mid.x, y: toe.mid.y - 2 }, { x: toe.tip.x, y: toe.tip.y }], 'rgba(96,56,30,0.72)', 1.9, 0.9, true, false, 6);
    }
    for (let i = 0; i < 2; i += 1) {
      const a = foot.toes[i].mid;
      const b = foot.toes[i + 1].mid;
      plain(ctx, [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 2 }, b], 'rgba(255,239,205,0.42)', 1.3, 0.8, true, false, 5);
    }
  }, true, 8);
  inkBrush(ctx, foot.outline, { seed: seed + 50, width: far ? 2.2 : 2.9, color: inkCol, closed: true, jitter: 0.6 });
  for (const toe of foot.toes) {
    const tip = toe.tip;
    fillShape(ctx, [{ x: tip.x - 2.6, y: tip.y - 3.8 }, { x: tip.x + 4.6, y: tip.y - 0.8 }, { x: tip.x + 3.2, y: tip.y + 2.2 }, { x: tip.x + 0.4, y: tip.y + 0.6 }], '#3a2c1f', 1, false);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 羽翼：石青初级飞羽 + 象牙白覆羽
// ---------------------------------------------------------------------------

function drawFeather(ctx, f, palette, seed) {
  const leaf = leafOutline(f.base, f.control, f.tip, f.width * 1.12, 12, 0.42);
  ctx.save();
  ctx.beginPath();
  tracePolyline(ctx, leaf.polygon, true);
  const g = ctx.createLinearGradient(f.base.x, f.base.y, f.tip.x, f.tip.y);
  g.addColorStop(0, palette.light);
  g.addColorStop(0.5, palette.mid);
  g.addColorStop(1, palette.dark);
  ctx.fillStyle = g;
  ctx.fill();
  // 羽轴
  ctx.strokeStyle = palette.shaft;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const shaft = sampleQuadratic(f.base, f.control, f.tip, 14);
  for (let i = 2; i < 13; i += 1) {
    if (i === 2) ctx.moveTo(shaft[i].x, shaft[i].y); else ctx.lineTo(shaft[i].x, shaft[i].y);
  }
  ctx.stroke();
  // 羽枝
  ctx.strokeStyle = palette.barb;
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  for (let k = 0; k < 6; k += 1) {
    const t = 0.2 + (k / 5) * 0.58;
    const index = Math.round(t * 12);
    const c = quadraticPoint(f.base, f.control, f.tip, t);
    const le = leaf.left[Math.min(leaf.left.length - 1, index)];
    const re = leaf.right[Math.min(leaf.right.length - 1, index)];
    ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + (le.x - c.x) * 0.8, c.y + (le.y - c.y) * 0.8);
    ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + (re.x - c.x) * 0.8, c.y + (re.y - c.y) * 0.8);
  }
  ctx.stroke();
  ctx.restore();
  // 墨线勾边
  inkBrush(ctx, leaf.polygon, { seed, width: palette.lineW, color: palette.line, closed: true, jitter: 0.7, alpha: 0.92, taperIn: 0, taperOut: 0, minWidth: 0.7 });
  return leaf;
}

function drawWing(ctx, wing, far, seed) {
  const pal = far ? {
    light: '#597b86', mid: '#3c5d6b', dark: '#213c49', shaft: 'rgba(224,230,216,0.38)', barb: 'rgba(196,208,200,0.24)', line: '#1a2e38', lineW: 1.9,
    covLight: '#e7dcc0', covMid: '#d3c6a5', covShade: '#b8a883', covLine: '#4c4434', accent: 'rgba(110,146,152,0.3)', scallop: 'rgba(80,80,62,0.4)',
  } : {
    light: '#60828e', mid: '#3d6070', dark: '#1f3a46', shaft: 'rgba(232,236,220,0.5)', barb: 'rgba(178,200,198,0.28)', line: '#162b33', lineW: 2.25,
    covLight: '#fdf7e7', covMid: '#f1e5c8', covShade: '#d6c39d', covLine: C.inkDeep, accent: 'rgba(116,152,158,0.32)', scallop: 'rgba(74,68,50,0.46)',
  };
  ctx.save();
  if (far) ctx.globalAlpha *= 0.86;
  // 初级飞羽自后向前叠压
  for (let i = wing.primaries.length - 1; i >= 0; i -= 1) {
    drawFeather(ctx, wing.primaries[i], pal, seed + i * 17);
  }
  // 覆羽
  const pts = wing.covertsOutline;
  const cg = ctx.createLinearGradient(pts[0].x, pts[0].y, pts[9].x, pts[9].y);
  cg.addColorStop(0, pal.covLight);
  cg.addColorStop(0.55, pal.covMid);
  cg.addColorStop(1, pal.covShade);
  fillShape(ctx, pts, cg, 1, true, 8);
  clipTo(ctx, pts, () => {
    // 石青淡彩罩染（翅背）
    softBlob(ctx, pts[6].x + 8, pts[8].y - 12, 70, 50, far ? C.az : C.azLight, far ? 0.2 : 0.34);
    softBlob(ctx, pts[2].x + 10, pts[8].y + 20, 54, 40, C.maLight, 0.2);
    // 羽片鳞纹：三道弧形
    ctx.strokeStyle = pal.scallop;
    ctx.lineCap = 'round';
    const rows = [
      [pts[1], pts[14], pts[7], 5, 10.5, 1.7],
      [pts[4], pts[13], pts[10], 4, 9.5, 1.5],
      [pts[0], pts[17], pts[5], 3, 8.5, 1.4],
    ];
    for (const [a, b, c, count, depth, lw] of rows) {
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let i = 0; i < count; i += 1) {
        const t0 = i / count;
        const t1 = (i + 1) / count;
        const tm = (t0 + t1) / 2;
        const p0 = quadraticPoint(a, b, c, t0);
        const p1 = quadraticPoint(a, b, c, t1);
        const pm = quadraticPoint(a, b, c, tm);
        ctx.moveTo(p0.x, p0.y);
        ctx.quadraticCurveTo(pm.x + 2, pm.y + depth * 1.9, p1.x, p1.y);
      }
      ctx.stroke();
    }
    // 细羽短笔
    ctx.strokeStyle = 'rgba(60,84,76,0.3)';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    for (let k = 0; k < 12; k += 1) {
      const t = 0.08 + (k / 11) * 0.84;
      const p = quadraticPoint(pts[17], pts[11], pts[8], t);
      const dx = (k % 3 - 1) * 2.4;
      ctx.moveTo(p.x + dx, p.y - 4);
      ctx.lineTo(p.x + dx + 3.5, p.y + 5.5);
    }
    ctx.stroke();
  }, true, 8);
  // 墨线勾覆羽
  inkBrush(ctx, pts, { seed: seed + 100, width: far ? 2.5 : 3.3, color: pal.covLine, closed: true, jitter: 0.8, alpha: 0.95 });
  // 肩部几笔短羽
  plain(ctx, [pts[0], { x: pts[0].x - 8, y: pts[0].y + 18 }, { x: pts[0].x - 17, y: pts[0].y + 33 }], pal.covLine, far ? 1.7 : 2.0, 0.68, true, false, 6);
  plain(ctx, [pts[1], { x: pts[1].x - 7, y: pts[1].y + 16 }, { x: pts[1].x - 13, y: pts[1].y + 29 }], pal.covLine, far ? 1.6 : 1.9, 0.58, true, false, 6);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 鹈鹕
// ---------------------------------------------------------------------------

function torsoPoint(torso, u, v) {
  const ca = Math.cos(torso.angle);
  const sa = Math.sin(torso.angle);
  return {
    x: torso.center.x + u * torso.rx * ca - v * torso.ry * sa,
    y: torso.center.y + u * torso.rx * sa + v * torso.ry * ca,
  };
}

function drawScarf(ctx, pel, local) {
  // 颈间红罗小巾：随风向后翻飞，添一点市井节庆的喜气
  const base = pel.neck.base;
  const n1 = pel.neck.points[3];
  const ax = base.x - 8;
  const ay = base.y - 8;
  const wave = Math.sin(local * 5.2 + 0.4);
  const wave2 = Math.sin(local * 4.4 + 1.7);
  const len = 112 + 10 * wave;
  const ptsA = [];
  const ptsB = [];
  for (let i = 0; i <= 8; i += 1) {
    const t = i / 8;
    const cx = ax - t * len;
    const cy = ay - 10 - t * 42 + Math.sin(t * 5.2 - local * 6.5) * (7 + 7 * t) + wave2 * 4;
    const half = (8 - t * 5.2) + Math.sin(t * 8 + local * 5) * 1.6;
    ptsA.push({ x: cx, y: cy - half });
    ptsB.push({ x: cx, y: cy + half });
  }
  const ribbon = ptsA.concat(ptsB.slice().reverse());
  const g = ctx.createLinearGradient(ax, ay, ax - len, ay - 50);
  g.addColorStop(0, '#b04a33');
  g.addColorStop(0.55, '#d28b63');
  g.addColorStop(1, 'rgba(238,194,152,0.72)');
  fillShape(ctx, ribbon, g, 0.92, true, 6);
  inkBrush(ctx, ribbon, { seed: 2081, width: 2.2, color: C.inkDeep, closed: true, jitter: 0.5, alpha: 0.85, taperIn: 0, taperOut: 0, minWidth: 0.6 });
  // 金线边
  plain(ctx, ptsA, C.gold, 1.5, 0.7, true, false, 5);
  // 结
  dot(ctx, ax + 1, ay + 2, 9, '#9c3d2a', 0.95);
  ring(ctx, ax + 1, ay + 2, 9, C.inkDeep, 2.4, 0.9);
  ring(ctx, ax + 1, ay + 2, 4.2, C.gold, 1.7, 0.85);
  ctx.strokeStyle = C.inkDeep;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ax + 4, ay + 8);
  ctx.quadraticCurveTo(ax + 16, ay + 24, ax + 8, ay + 34 + wave * 6);
  ctx.stroke();
}

function drawPelican(ctx, pel, local, effort) {
  // 尾羽
  for (let i = pel.tailFeathers.length - 1; i >= 0; i -= 1) {
    const f = pel.tailFeathers[i];
    const leaf = leafOutline(f.base, f.control, f.tip, f.width * 1.16, 12, 0.42);
    ctx.save();
    ctx.beginPath();
    tracePolyline(ctx, leaf.polygon, true);
    const g = ctx.createLinearGradient(f.base.x, f.base.y, f.tip.x, f.tip.y);
    g.addColorStop(0, '#ece3c8');
    g.addColorStop(0.45, '#93aa9e');
    g.addColorStop(1, '#3b5a60');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    inkBrush(ctx, leaf.polygon, { seed: 2010 + i * 11, width: 2.7, color: C.inkDeep, closed: true, jitter: 0.7, alpha: 0.92, taperIn: 0, taperOut: 0, minWidth: 0.7 });
    plain(ctx, sampleQuadratic(f.base, f.control, f.tip, 12).slice(1, 10), 'rgba(230,240,226,0.5)', 1.5, 0.8);
  }
  // 颈
  const neckGrad = ctx.createLinearGradient(pel.neck.base.x, pel.neck.base.y, pel.head.center.x, pel.head.center.y);
  neckGrad.addColorStop(0, C.ivoryMid);
  neckGrad.addColorStop(0.45, C.ivory);
  neckGrad.addColorStop(1, '#f7efd9');
  fillShape(ctx, pel.neck.outline, neckGrad, 1, false);
  clipTo(ctx, pel.neck.outline, () => {
    softBlob(ctx, pel.neck.points[6].x - 16, pel.neck.points[6].y + 10, 30, 60, C.azLight, 0.24);
    ctx.strokeStyle = 'rgba(60,84,76,0.34)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const k of [3, 6, 9, 12]) {
      const l = pel.neck.left[k];
      const r = pel.neck.right[k];
      const c = pel.neck.points[k];
      ctx.moveTo(l.x, l.y);
      ctx.quadraticCurveTo(c.x, c.y + 5, r.x, r.y);
    }
    ctx.stroke();
  }, false);
  inkBrush(ctx, pel.neck.outline, { seed: 2030, width: 3.3, color: C.inkDeep, closed: true, jitter: 0.8, alpha: 0.95 });
  // 颈根羽线
  plain(ctx, [pel.neck.left[1], pel.neck.points[1], pel.neck.right[1]], C.inkSoft, 1.5, 0.42, true, false, 6);

  // 躯干
  const torso = pel.torso;
  const tg = ctx.createLinearGradient(torso.back.x, torso.back.y - 20, torso.belly.x + 20, torso.belly.y + 20);
  tg.addColorStop(0, '#fdf9ec');
  tg.addColorStop(0.35, C.ivory);
  tg.addColorStop(0.72, C.ivoryMid);
  tg.addColorStop(1, C.ivoryShade);
  fillShape(ctx, torso.outline, tg, 1, true, 9);
  clipTo(ctx, torso.outline, () => {
    // 青绿罩染：背脊石青、腰腹石绿、胸前暖赭
    softBlob(ctx, torsoPoint(torso, -0.15, -0.78).x, torsoPoint(torso, -0.15, -0.78).y, 150, 52, C.azLight, 0.3);
    softBlob(ctx, torsoPoint(torso, -0.55, 0.15).x, torsoPoint(torso, -0.55, 0.15).y, 120, 66, C.maLight, 0.26);
    softBlob(ctx, torsoPoint(torso, 0.55, 0.25).x, torsoPoint(torso, 0.55, 0.25).y, 110, 60, C.ochrePale, 0.26);
    // 羽片鳞纹
    const rows = [
      { v: -0.53, a: -0.58, b: 0.36, bulge: 0.2, count: 5, depth: 8.5, alpha: 0.5 },
      { v: -0.27, a: -0.68, b: 0.42, bulge: 0.25, count: 6, depth: 9.5, alpha: 0.56 },
      { v: 0.02, a: -0.72, b: 0.34, bulge: 0.27, count: 6, depth: 9.5, alpha: 0.56 },
      { v: 0.3, a: -0.7, b: 0.22, bulge: 0.25, count: 5, depth: 8.8, alpha: 0.52 },
      { v: 0.56, a: -0.56, b: 0.12, bulge: 0.21, count: 4, depth: 7.8, alpha: 0.46 },
    ];
    ctx.lineCap = 'round';
    for (let r = 0; r < rows.length; r += 1) {
      const row = rows[r];
      const mid = (row.a + row.b) / 2;
      const a = torsoPoint(torso, row.a, row.v);
      const b = torsoPoint(torso, mid, row.v + row.bulge);
      const c = torsoPoint(torso, row.b, row.v);
      ctx.strokeStyle = 'rgba(48,74,66,' + row.alpha + ')';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      for (let i = 0; i < row.count; i += 1) {
        const t0 = i / row.count;
        const t1 = (i + 1) / row.count;
        const p0 = quadraticPoint(a, b, c, t0);
        const p1 = quadraticPoint(a, b, c, t1);
        const pm = quadraticPoint(a, b, c, (t0 + t1) / 2);
        ctx.moveTo(p0.x, p0.y);
        ctx.quadraticCurveTo(pm.x + 1.8, pm.y + row.depth * 1.9, p1.x, p1.y);
      }
      ctx.stroke();
    }
    // 腹部飞白短笔
    ctx.strokeStyle = 'rgba(88,104,88,0.32)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let k = 0; k < 10; k += 1) {
      const p = torsoPoint(torso, -0.52 + k * 0.075, 0.62 + 0.06 * Math.sin(k));
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 8, p.y + 8 + (k % 3) * 2);
    }
    ctx.stroke();
  }, true, 9);
  inkBrush(ctx, torso.outline, { seed: 2050, width: 3.8, color: C.inkDeep, closed: true, jitter: 0.9, alpha: 0.96 });

  // 翼
  drawWing(ctx, pel.wings.far, true, 2100);
  drawWing(ctx, pel.wings.near, false, 2200);

  // 小巾
  drawScarf(ctx, pel, local);

  // 冠羽
  for (let i = pel.crest.length - 1; i >= 0; i -= 1) {
    const f = pel.crest[i];
    const leaf = leafOutline(f.base, f.control, f.tip, f.width * 1.22, 10, 0.4);
    ctx.save();
    ctx.beginPath();
    tracePolyline(ctx, leaf.polygon, true);
    const g = ctx.createLinearGradient(f.base.x, f.base.y, f.tip.x, f.tip.y);
    g.addColorStop(0, '#f8f0d8');
    g.addColorStop(0.45, '#a3b2a0');
    g.addColorStop(1, '#3c5860');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
    inkBrush(ctx, leaf.polygon, { seed: 2300 + i * 7, width: 2.3, color: C.inkDeep, closed: true, jitter: 0.5, taperIn: 0, taperOut: 0, minWidth: 0.65 });
    plain(ctx, sampleQuadratic(f.base, f.control, f.tip, 8).slice(1, 7), 'rgba(238,242,222,0.55)', 1.2, 0.8);
  }

  // 头
  const h = pel.head;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(h.center.x, h.center.y, h.rx, h.ry, h.angle, 0, TAU);
  const hg = ctx.createRadialGradient(h.center.x - 8, h.center.y - 10, 3, h.center.x, h.center.y, 40);
  hg.addColorStop(0, '#fffdf3');
  hg.addColorStop(0.55, C.ivory);
  hg.addColorStop(1, C.ivoryShade);
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.strokeStyle = C.inkDeep;
  ctx.lineWidth = 3.4;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
  // 颊羽短笔与一点暖黄
  softBlob(ctx, h.center.x + 12, h.center.y + 8, 22, 15, C.gamboge, 0.26);
  for (let i = 0; i < 3; i += 1) {
    plain(ctx, [{ x: h.center.x - 23 + i * 4.5, y: h.center.y + 2 + i * 5 }, { x: h.center.x - 14 + i * 3.6, y: h.center.y + 8 + i * 3.5 }], C.inkSoft, 1.5, 0.55);
  }
  // 眼
  const farEye = pel.eyes.far;
  dot(ctx, farEye.center.x, farEye.center.y, 4.4, '#f9f4e3', 0.95);
  dot(ctx, farEye.center.x + 0.6, farEye.center.y + 0.3, 2.1, C.inkDeep, 0.95);
  const nearEye = pel.eyes.near;
  dot(ctx, nearEye.center.x, nearEye.center.y, 8.8, '#fbf7e7', 1);
  ring(ctx, nearEye.center.x, nearEye.center.y, 8.8, C.inkDeep, 1.7, 0.9);
  dot(ctx, nearEye.center.x + 0.8, nearEye.center.y + 0.5, 4.9, C.inkDeep, 1);
  dot(ctx, nearEye.center.x + 2.4, nearEye.center.y + 1.7, 1.8, C.ivory, 0.95);
  // 眼睑、眉弧与眼角朱砂点
  plain(ctx, [{ x: nearEye.center.x - 12, y: nearEye.center.y - 6 }, { x: nearEye.center.x - 2, y: nearEye.center.y - 11.8 }, { x: nearEye.center.x + 10, y: nearEye.center.y - 7 }], C.inkDeep, 2.5, 0.95, true, false, 6);
  plain(ctx, [{ x: nearEye.center.x - 10, y: nearEye.center.y + 8 }, { x: nearEye.center.x + 1, y: nearEye.center.y + 12 }, { x: nearEye.center.x + 10, y: nearEye.center.y + 6 }], C.inkSoft, 1.6, 0.72, true, false, 6);
  dot(ctx, nearEye.center.x - 13, nearEye.center.y + 9, 2.0, C.cinnabar, 0.8);

  // 喙囊
  const { pouch, lowerBeak, upperBeak, beak } = pel;
  const pg = ctx.createLinearGradient(pouch.base.x, pouch.base.y, pouch.bottom.x, pouch.bottom.y);
  pg.addColorStop(0, '#f6e3b3');
  pg.addColorStop(0.45, '#efcf95');
  pg.addColorStop(1, '#d9a878');
  fillShape(ctx, pouch.outline, pg, 1, true, 9);
  clipTo(ctx, pouch.outline, () => {
    softBlob(ctx, pouch.bottom.x - 10, pouch.bottom.y - 22, 70, 34, C.gamboge, 0.34);
    softBlob(ctx, pouch.tip.x - 24, pouch.tip.y + 30, 40, 30, C.ochre, 0.26);
    // 囊褶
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
      plain(ctx, [a, ctrl, end], 'rgba(132,80,42,0.62)', 1.9, 0.9, true, false, 6);
    }
    // 细密囊纹
    ctx.strokeStyle = 'rgba(142,92,50,0.34)';
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 10; k += 1) {
      const u = 0.06 + k * 0.085;
      const a = { x: pouch.base.x + (pouch.bottom.x - pouch.base.x + 26) * u, y: pouch.base.y + 28 + (pouch.bottom.y - pouch.base.y - 32) * u };
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x + 8, a.y + 8);
    }
    ctx.stroke();
  }, true, 9);
  inkBrush(ctx, pouch.outline, { seed: 2340, width: 3.6, color: C.inkDeep, closed: true, jitter: 0.8, alpha: 0.95 });
  // 下喙
  const lg = ctx.createLinearGradient(lowerBeak.outline[0].x, lowerBeak.outline[0].y, lowerBeak.tip.x, lowerBeak.tip.y);
  lg.addColorStop(0, '#e6c06c');
  lg.addColorStop(1, '#c08c46');
  fillShape(ctx, lowerBeak.outline, lg, 1, true, 7);
  inkBrush(ctx, lowerBeak.outline, { seed: 2358, width: 2.4, color: C.inkDeep, closed: true, jitter: 0.6 });
  // 上喙
  const ug = ctx.createLinearGradient(upperBeak.outline[0].x, upperBeak.outline[0].y, upperBeak.tip.x, upperBeak.tip.y);
  ug.addColorStop(0, '#f2cf78');
  ug.addColorStop(0.5, C.gamboge);
  ug.addColorStop(1, '#c9944c');
  fillShape(ctx, upperBeak.outline, ug, 1, true, 8);
  inkBrush(ctx, upperBeak.outline, { seed: 2370, width: 3.5, color: C.inkDeep, closed: true, jitter: 0.8, alpha: 0.96 });
  plain(ctx, upperBeak.ridge, 'rgba(92,56,28,0.62)', 1.9, 0.9, true, false, 7);
  plain(ctx, [{ x: upperBeak.ridge[1].x, y: upperBeak.ridge[1].y + 16 }, { x: upperBeak.ridge[3].x - 20, y: upperBeak.ridge[3].y + 8 }], 'rgba(255,246,214,0.5)', 2.3, 0.8, true, false, 6);
  // 喙尖钩
  plain(ctx, [upperBeak.outline[3], beak.hookTip, upperBeak.outline[5]], C.inkDeep, 2.8, 0.95, true, false, 5);
  // 鼻孔
  ctx.save();
  ctx.translate(beak.nostril.x, beak.nostril.y);
  ctx.rotate(beak.nostril.angle);
  ctx.beginPath();
  ctx.ellipse(0, 0, beak.nostril.rx, beak.nostril.ry, 0, 0, TAU);
  ctx.fillStyle = 'rgba(84,56,30,0.72)';
  ctx.fill();
  ctx.strokeStyle = C.inkDeep;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.restore();
  // 上喙细纹
  ctx.strokeStyle = 'rgba(112,74,34,0.34)';
  ctx.lineWidth = 1.15;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let k = 0; k < 7; k += 1) {
    const t = 0.12 + k * 0.1;
    const p = quadraticPoint(upperBeak.outline[1], upperBeak.outline[2], upperBeak.outline[3], t);
    ctx.moveTo(p.x, p.y + 6);
    ctx.lineTo(p.x + 8, p.y + 12);
  }
  ctx.stroke();
}

// ---------------------------------------------------------------------------
// 动势：尘雾、疾风笔触、汗珠与喘气
// ---------------------------------------------------------------------------

function mod1(v) { const r = v % 1; return r < 0 ? r + 1 : r; }

function drawMotion(ctx, pose, local, effort) {
  const rear = pose.bike.rearWheel.contact;
  const front = pose.bike.frontWheel.contact;
  const t = local;
  ctx.save();
  // 轮后淡尘（赭石淡彩）
  for (let i = 0; i < 5; i += 1) {
    const ph = mod1(t * 0.55 + i * 0.2);
    const x = rear.x - 36 - ph * 130;
    const y = rear.y - 8 - ph * 20 - (i % 2) * 6;
    softBlob(ctx, x, y, 24 + ph * 30, 11 + ph * 12, C.ochrePale, (1 - ph) * 0.34);
  }
  // 车后疾风笔触（飞白）
  const speedPts = [
    [{ x: 150, y: 430 }, { x: 205, y: 426 }],
    [{ x: 112, y: 498 }, { x: 196, y: 494 }],
    [{ x: 132, y: 566 }, { x: 206, y: 563 }],
    [{ x: 168, y: 630 }, { x: 228, y: 628 }],
  ];
  for (let i = 0; i < speedPts.length; i += 1) {
    const drift = Math.sin(t * 5.1 + i * 1.3) * 7;
    const [a, b] = speedPts[i];
    const pts = [
      { x: a.x - drift + 6, y: a.y },
      { x: (a.x + b.x) / 2 - drift * 0.3, y: (a.y + b.y) / 2 - 2.5 },
      { x: b.x - drift * 0.2, y: b.y },
    ];
    strokeDryBrush(ctx, pts, { seed: 3300 + i, width: 7.5 - i * 1.0, color: C.inkSoft, alpha: 0.24, gap: 0.55, bristles: 5 });
  }
  // 上坡时：汗珠后飞 + 喘气小云
  if (effort > 0.05) {
    for (let i = 0; i < 6; i += 1) {
      const ph = mod1(t * 1.15 + i * 0.21);
      const hx = pose.pelican.head.center.x - 26 - i * 7 - ph * 52;
      const hy = pose.pelican.head.center.y - 22 - (i % 3) * 10 - Math.sin(ph * Math.PI) * 26 + ph * 14;
      const s = 3.4 + (i % 2) * 1.3;
      ctx.save();
      ctx.globalAlpha *= effort * (1 - ph) * 0.9;
      ctx.translate(hx, hy);
      ctx.rotate(-0.5 - ph * 0.5);
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.7);
      ctx.quadraticCurveTo(s * 1.1, 0, 0, s);
      ctx.quadraticCurveTo(-s * 1.1, 0, 0, -s * 1.7);
      ctx.closePath();
      ctx.fillStyle = C.sweat;
      ctx.fill();
      ctx.strokeStyle = C.inkDeep;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
    // 喘气白雾（喙尖前方）
    for (let i = 0; i < 3; i += 1) {
      const ph = mod1(t * 0.9 + i * 0.33);
      const bx = pose.pelican.upperBeak.tip.x + 10 + ph * 44;
      const by = pose.pelican.upperBeak.tip.y + 10 - ph * 18;
      softBlob(ctx, bx, by, 15 + ph * 20, 10 + ph * 12, '#fbf8ec', effort * (1 - ph) * 0.5);
    }
  }
  ctx.restore();
}

/** 绘制《清明上河图》界画淡彩主角。pose = 居中原始姿势（env.screenPose）。 */
export function drawQingmingHero(ctx, pose, opts = {}) {
  const local = opts.local === undefined ? 3 : opts.local;
  const effort = opts.effort === undefined ? 0 : opts.effort;
  ctx.save();
  // 淡淡的纸色光晕，保证小比例远景里也能一眼找到主角（近景时减弱，避免像月亮）
  const halo = opts.zoom === undefined || opts.zoom < 0.72 ? 0.34 : 0.16;
  softBlob(ctx, 500, 548, 300, 310, '#faefd5', halo);
  drawMotion(ctx, pose, local, effort);
  drawCrank(ctx, pose.crank.far, true);
  drawLeg(ctx, pose.pelican.legs.far, true, 3001);
  drawWheel(ctx, pose.bike.rearWheel, 3100, false);
  drawWheel(ctx, pose.bike.frontWheel, 3200, false);
  drawFrame(ctx, pose);
  drawDrivetrain(ctx, pose);
  drawCrank(ctx, pose.crank.near, false);
  drawLeg(ctx, pose.pelican.legs.near, false, 3301);
  drawPelican(ctx, pose.pelican, local, effort);
  ctx.restore();
}
