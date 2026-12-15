/**
 * 版块 11 私有模块：浮世绘木版画风的鹈鹕 × 自行车重绘。
 * 全部几何来自共享 pose（关节 / 轮廓 / 轮辐 / 曲柄 / 羽翼），不写死角色坐标；
 * 配色为普鲁士蓝、朱红、鹅黄、草绿与墨线的平涂木版套色，并带轻微套印错位。
 */

import {
  TAU, clamp, lerp, leafOutline, gearPoints, sampleCatmullRom, sampleQuadratic,
  tracePolyline, traceSmoothClosed, traceSmoothOpen, traceRoundedRect, FONT_ZH_SERIF,
} from '../kit/index.js';

export const UKI = Object.freeze({
  ink: '#1d1b18',
  inkSoft: '#3d3a33',
  cream: '#f7f1de',
  creamShade: '#dde2d6',
  paleBlue: '#b6c8c8',
  blueGrey: '#7f9da6',
  prussian: '#1d4668',
  prussianDeep: '#143349',
  blueMid: '#3b6f95',
  blueLight: '#8fb8c8',
  vermilion: '#c8462a',
  vermilionDeep: '#9a2f1d',
  yellow: '#e8bf4e',
  yellowLight: '#f4d986',
  yellowDeep: '#c5922f',
  orange: '#dd9338',
  orangeDeep: '#bf6a2b',
  green: '#55794a',
  greenDeep: '#2c4a39',
  greenLight: '#8fa65c',
  wood: '#6f4d2f',
  woodDark: '#3d2a1b',
  straw: '#e1c074',
  strawLight: '#f2dc9b',
  strawDeep: '#b5924b',
});

const INK = UKI.ink;

// ---------------------------------------------------------------------------
// 基础绘制：平涂色块 + 墨线勾边（填色略微错位，模拟木版套印）
// ---------------------------------------------------------------------------

function fillPoly(ctx, pts, fill, smooth = false, per = 7) {
  ctx.beginPath();
  if (smooth) traceSmoothClosed(ctx, pts, per); else tracePolyline(ctx, pts, true);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokePoly(ctx, pts, stroke = INK, lw = 4, smooth = false, per = 7, closed = true) {
  ctx.beginPath();
  if (smooth) { if (closed) traceSmoothClosed(ctx, pts, per); else traceSmoothOpen(ctx, pts, per); }
  else tracePolyline(ctx, pts, closed);
  ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.stroke();
}

/** 平涂并勾墨线：填色位移 (ox, oy) 留下套印微错位的色边。 */
function block(ctx, pts, fill, o = {}) {
  const { smooth = false, per = 7, lw = 4.2, ox = 1.1, oy = 0.9, ink = INK } = o;
  ctx.save(); ctx.translate(ox, oy);
  fillPoly(ctx, pts, fill, smooth, per);
  ctx.restore();
  strokePoly(ctx, pts, ink, lw, smooth, per, true);
}

function circle(ctx, p, r, fill, stroke = null, lw = 0) {
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

/** 带墨线包边的粗笔管：用于车架、腿骨等。 */
function bone(ctx, pts, color, width, inkW = 2.6, smooth = true) {
  const curve = smooth && pts.length > 2 ? sampleCatmullRom(pts, 6, false) : pts;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); tracePolyline(ctx, curve, false); ctx.strokeStyle = INK; ctx.lineWidth = width + inkW * 2; ctx.stroke();
  ctx.beginPath(); tracePolyline(ctx, curve, false); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
}

function feather(ctx, f, fill, o = {}) {
  const { scale = 1.22, lw = 3.4, shaft = 'rgba(247,241,222,0.66)', segments = 16, bias = 0.42 } = o;
  const leaf = leafOutline(f.base, f.control, f.tip, f.width * scale, segments, bias);
  fillPoly(ctx, leaf.polygon, fill);
  strokePoly(ctx, leaf.polygon, INK, lw);
  if (shaft) {
    const s = sampleQuadratic(f.base, f.control, f.tip, 12);
    ctx.beginPath(); tracePolyline(ctx, s.slice(2, 10), false);
    ctx.strokeStyle = shaft; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.stroke();
  }
}

// ---------------------------------------------------------------------------
// 车轮 / 传动 / 车架
// ---------------------------------------------------------------------------

function drawWheel(ctx, wheel) {
  const c = wheel.center;
  const r = wheel.radius;
  // 外胎：墨线包朱红木轮圈
  ctx.beginPath(); ctx.arc(c.x, c.y, r - 3.5, 0, TAU);
  ctx.strokeStyle = INK; ctx.lineWidth = 14; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x + 1.0, c.y + 1.2, r - 3.5, 0, TAU);
  ctx.strokeStyle = UKI.vermilion; ctx.lineWidth = 6.4; ctx.stroke();
  // 内圈鹅黄细带
  ctx.beginPath(); ctx.arc(c.x, c.y, wheel.rimRadius, 0, TAU);
  ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, wheel.rimRadius - 4.6, 0, TAU);
  ctx.strokeStyle = UKI.yellow; ctx.lineWidth = 2.2; ctx.stroke();
  // 16 根辐条（随 wheelAngle 转动）
  ctx.beginPath();
  for (const s of wheel.spokes) { ctx.moveTo(s.from.x, s.from.y); ctx.lineTo(s.to.x, s.to.y); }
  ctx.strokeStyle = INK; ctx.lineWidth = 2.15; ctx.lineCap = 'round'; ctx.stroke();
  // 辐条上的小珠（同样取自旋转的 spoke 坐标）
  ctx.fillStyle = UKI.cream;
  for (let i = 0; i < wheel.spokes.length; i += 1) {
    const s = wheel.spokes[i];
    if (i % 2 === 0) {
      ctx.beginPath(); ctx.arc(lerp(s.from.x, s.to.x, 0.64), lerp(s.from.y, s.to.y, 0.64), 2.1, 0, TAU); ctx.fill();
    }
  }
  // 气门嘴小记
  ctx.beginPath(); ctx.arc(wheel.valve.x, wheel.valve.y, 2.4, 0, TAU); ctx.fillStyle = UKI.yellowLight; ctx.fill();
  // 花鼓
  circle(ctx, c, 13.5, UKI.cream, INK, 4);
  circle(ctx, c, 6.2, UKI.vermilion, INK, 2.4);
  circle(ctx, c, 2.0, UKI.cream);
}

function drawCrank(ctx, crank, far) {
  const col = far ? '#b1883f' : UKI.yellowLight;
  bone(ctx, [crank.armStart, crank.armEnd], col, far ? 5.0 : 6.2, 2.4, false);
  const p = crank.pedal;
  const h = Math.max(8, p.bottom.y - p.top.y + 2);
  const w = p.width + 4;
  ctx.beginPath();
  traceRoundedRect(ctx, p.center.x - w / 2, p.top.y - 1, w, h, 3.2);
  ctx.fillStyle = far ? UKI.woodDark : UKI.wood; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();
  if (!far) {
    ctx.beginPath(); ctx.moveTo(p.center.x - w / 2 + 6, p.center.y + 1.2); ctx.lineTo(p.center.x + w / 2 - 6, p.center.y + 1.2);
    ctx.strokeStyle = UKI.yellowLight; ctx.lineWidth = 1.8; ctx.stroke();
  }
}

function drawFrame(ctx, bike) {
  const f = bike.frame;
  const hb = bike.handlebar;
  // 后叉（朱红）与车架主三角（普鲁士蓝）
  bone(ctx, [f.seatStay.front, f.seatStay.rear], UKI.vermilion, 4.2, 2.3, false);
  bone(ctx, [f.chainStay.front, f.chainStay.rear], UKI.vermilion, 4.6, 2.3, false);
  bone(ctx, f.fork.points, UKI.blueMid, 5.2, 2.5, false);
  bone(ctx, [f.seatTube.top, f.seatTube.bottom], UKI.prussian, 6.4, 2.7, false);
  bone(ctx, [f.downTube.rear, f.downTube.front], UKI.prussian, 6.8, 2.7, false);
  bone(ctx, [f.topTube.rear, f.topTube.front], UKI.prussian, 6.4, 2.7, false);
  bone(ctx, [f.seatCluster, f.seatPostTop], UKI.wood, 4.6, 2.2, false);
  bone(ctx, [f.headTube.top, f.headTube.bottom], UKI.blueMid, 7.4, 2.7, false);
  // 把立与车把（木色 + 墨线）
  bone(ctx, [f.steerTop, f.stemClamp], UKI.wood, 4.8, 2.4, false);
  bone(ctx, hb.points, UKI.wood, 5.0, 2.6, true);
  circle(ctx, hb.gripEnd, 4.8, UKI.vermilion, INK, 2.2);
  // 车铃（鹅黄铜铃）
  circle(ctx, hb.bell, 5.6, UKI.yellowLight, INK, 2.3);
  ctx.beginPath(); ctx.arc(hb.bell.x, hb.bell.y, 2.0, 0, TAU); ctx.fillStyle = UKI.woodDark; ctx.fill();
  // 接头铜箍
  circle(ctx, f.bb, 7.4, UKI.yellow, INK, 2.8);
  circle(ctx, f.seatCluster, 5.8, UKI.yellow, INK, 2.6);
  circle(ctx, f.seatPostTop, 4.4, UKI.yellow, INK, 2.4);
  circle(ctx, f.headTube.top, 5.6, UKI.yellow, INK, 2.6);
  circle(ctx, f.headTube.bottom, 5.6, UKI.yellow, INK, 2.6);
  circle(ctx, f.fork.hub, 6.4, UKI.cream, INK, 2.9);
  circle(ctx, f.chainStay.rear, 6.4, UKI.cream, INK, 2.9);
}

function drawChain(ctx, bike) {
  const chain = bike.chain;
  ctx.save();
  ctx.beginPath(); tracePolyline(ctx, chain.loop, true);
  ctx.strokeStyle = INK; ctx.lineWidth = 5.0; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.setLineDash([5.5, 4.7]);
  ctx.lineDashOffset = -(chain.travel || 0);
  ctx.strokeStyle = UKI.yellowLight; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.restore();
}

function drawChainring(ctx, bike) {
  const cr = bike.chainring;
  const gear = gearPoints(cr.center, cr.radius + 1.8, cr.teeth, 4.4, cr.angle);
  fillPoly(ctx, gear, UKI.yellowDeep);
  strokePoly(ctx, gear, INK, 2.3);
  circle(ctx, cr.center, cr.radius - 4.6, UKI.yellow, INK, 2.4);
  circle(ctx, cr.center, cr.radius - 13.5, UKI.cream, INK, 2.0);
  for (let i = 0; i < 5; i += 1) {
    const a = cr.angle + (i * TAU) / 5;
    circle(ctx, { x: cr.center.x + Math.cos(a) * (cr.radius - 9.2), y: cr.center.y + Math.sin(a) * (cr.radius - 9.2) }, 2.3, INK);
  }
  // 飞轮
  const cog = bike.cog;
  const cogGear = gearPoints(cog.center, cog.radius + 1.6, cog.teeth, 2.4, cog.angle);
  fillPoly(ctx, cogGear, UKI.yellowDeep);
  strokePoly(ctx, cogGear, INK, 2.0);
  circle(ctx, cog.center, 5.5, UKI.yellow, INK, 2.0);
}

function drawSaddle(ctx, bike) {
  const s = bike.saddle;
  fillPoly(ctx, s.outline, UKI.woodDark, true, 8);
  strokePoly(ctx, s.outline, INK, 3.8, true, 8);
  ctx.beginPath();
  ctx.moveTo(s.topBack.x + 4, s.topBack.y + 3);
  ctx.quadraticCurveTo(s.top.x, s.top.y - 5, s.topFront.x - 4, s.topFront.y - 2);
  ctx.strokeStyle = 'rgba(244,217,134,0.7)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
}

// ---------------------------------------------------------------------------
// 腿 / 蹼足
// ---------------------------------------------------------------------------

function drawLeg(ctx, leg, far) {
  const col = far ? '#b06a3c' : '#e09a40';
  const colLight = far ? '#c98a5a' : '#f3bd63';
  bone(ctx, [leg.hip, leg.hock], col, far ? 8.2 : 9.8, 2.8, false);
  bone(ctx, [leg.hock, leg.ankle], col, far ? 5.4 : 6.2, 2.5, false);
  circle(ctx, leg.hock, far ? 7.2 : 8.6, colLight, INK, 3.0);
  circle(ctx, leg.hock, 2.6, INK);
  circle(ctx, leg.ankle, far ? 4.6 : 5.3, colLight, INK, 2.6);
  // 蹼足：按 pose 的 foot.outline 平涂，三趾墨线
  fillPoly(ctx, leg.foot.outline, col, true, 8);
  strokePoly(ctx, leg.foot.outline, INK, 3.2, true, 8);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
  for (const toe of leg.foot.toes) {
    ctx.beginPath(); ctx.moveTo(toe.base.x, toe.base.y);
    ctx.quadraticCurveTo(toe.mid.x, toe.mid.y - 2, toe.tip.x, toe.tip.y); ctx.stroke();
  }
  // 股羽（白色羽裤）
  const hip = leg.hip; const hock = leg.hock;
  const mid = { x: lerp(hip.x, hock.x, 0.18) - 6, y: lerp(hip.y, hock.y, 0.18) - 12 };
  const tip = { x: lerp(hip.x, hock.x, 0.48), y: lerp(hip.y, hock.y, 0.48) };
  const tuft = leafOutline(hip, mid, tip, far ? 27 : 31, 14, 0.34);
  fillPoly(ctx, tuft.polygon, far ? UKI.creamShade : UKI.cream);
  strokePoly(ctx, tuft.polygon, INK, 3.2);
  // 两笔羽纹
  ctx.beginPath(); ctx.moveTo(lerp(hip.x, hock.x, 0.12), lerp(hip.y, hock.y, 0.12));
  ctx.quadraticCurveTo(mid.x, mid.y + 4, tip.x, tip.y);
  ctx.strokeStyle = 'rgba(29,70,104,0.55)'; ctx.lineWidth = 1.8; ctx.stroke();
}

// ---------------------------------------------------------------------------
// 鹈鹕本体
// ---------------------------------------------------------------------------

function drawTail(ctx, pel) {
  const t = pel.tailFeathers;
  for (let i = t.length - 1; i >= 0; i -= 1) {
    const fill = i % 2 === 0 ? UKI.prussian : (i === 3 ? UKI.vermillion : UKI.blueMid);
    feather(ctx, t[i], fill, { scale: 1.28, lw: 3.5, shaft: 'rgba(244,217,134,0.7)' });
  }
}

/** 斜排的青海波式羽鳞弧线，填在裁剪后的区域内。 */
function featherScales(ctx, center, angle, rows, cols, spacing, color, alpha, lw = 2.2, radius = 8.5) {
  const ux = Math.cos(angle); const uy = Math.sin(angle);
  const vx = -uy; const vy = ux;
  ctx.save(); ctx.strokeStyle = color; ctx.globalAlpha *= alpha; ctx.lineWidth = lw; ctx.lineCap = 'round';
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const u = (c - (cols - 1) / 2) * spacing + (r % 2 ? spacing * 0.5 : 0);
      const v = (r - (rows - 1) / 2) * spacing * 0.8;
      const px = center.x + ux * u + vx * v;
      const py = center.y + uy * u + vy * v;
      ctx.beginPath();
      ctx.arc(px, py, radius, angle + 0.25, angle + Math.PI - 0.25);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTorso(ctx, pel) {
  const torso = pel.torso;
  const outline = torso.outline;
  // 平涂象牙白（轻微错位）
  ctx.save(); ctx.translate(1.4, 1.2); fillPoly(ctx, outline, UKI.cream, true, 8); ctx.restore();
  ctx.save();
  ctx.beginPath(); traceSmoothClosed(ctx, outline, 8); ctx.clip();
  // 下身淡青灰阴影块
  ctx.save(); ctx.translate(-3, 15); fillPoly(ctx, outline, UKI.paleBlue, true, 8); ctx.restore();
  ctx.save(); ctx.translate(-2, 30); fillPoly(ctx, outline, 'rgba(29,70,104,0.35)', true, 8); ctx.restore();
  // 背部留白高光
  ctx.save(); ctx.translate(4, -9); ctx.globalAlpha = 0.85; fillPoly(ctx, outline, UKI.cream, true, 8); ctx.restore();
  // 羽鳞纹：沿身体轴向排列
  featherScales(ctx, torso.center, torso.angle, 4, 6, 24, UKI.prussian, 0.66, 2.3, 8.2);
  featherScales(ctx, { x: torso.center.x - 34, y: torso.center.y - 26 }, torso.angle, 2, 4, 22, UKI.blueMid, 0.5, 2.0, 7.2);
  // 腹部朱红小面积点染（浮世绘的局部重色）
  ctx.beginPath(); ctx.ellipse(torso.center.x - 6, torso.center.y + 54, 58, 15, -0.22, 0, TAU);
  ctx.fillStyle = 'rgba(200,70,42,0.30)'; ctx.fill();
  ctx.restore();
  strokePoly(ctx, outline, INK, 5.2, true, 8);
  // 背部两笔羽毛装饰线
  ctx.save(); ctx.strokeStyle = 'rgba(29,70,104,0.42)'; ctx.lineWidth = 2.0; ctx.lineCap = 'round';
  const t = pel.tailFeathers;
  ctx.beginPath(); ctx.moveTo(torso.back.x - 14, torso.back.y + 16); ctx.quadraticCurveTo(torso.center.x, torso.center.y - 44, torso.chest.x - 10, torso.chest.y - 6); ctx.stroke();
  ctx.restore();
}

function drawNeck(ctx, pel) {
  const n = pel.neck;
  const outline = n.outline;
  ctx.save(); ctx.translate(1.2, 1.0); fillPoly(ctx, outline, UKI.cream, true, 6); ctx.restore();
  ctx.save();
  ctx.beginPath(); traceSmoothClosed(ctx, outline, 6); ctx.clip();
  // 前侧淡青阴影
  ctx.save(); ctx.translate(-11, 3); ctx.globalAlpha *= 0.9; fillPoly(ctx, outline, UKI.paleBlue, true, 6); ctx.restore();
  ctx.save(); ctx.translate(6, -3); fillPoly(ctx, outline, UKI.cream, true, 6); ctx.restore();
  // 颈部环纹（左右轮廓之间的弧线）
  ctx.strokeStyle = 'rgba(29,70,104,0.55)'; ctx.lineWidth = 2.0; ctx.lineCap = 'round';
  for (let i = 3; i < n.points.length - 2; i += 3) {
    const l = n.left[i]; const r = n.right[i]; const c = n.points[i];
    ctx.beginPath(); ctx.moveTo(l.x, l.y);
    ctx.quadraticCurveTo(c.x + (c.x - (l.x + r.x) / 2) * 0.2, c.y + 3, r.x, r.y); ctx.stroke();
  }
  ctx.restore();
  strokePoly(ctx, outline, INK, 4.8, true, 6);
}

function drawCrest(ctx, pel) {
  const crest = pel.crest;
  const g = kasaGeo(pel.head);
  // 冠羽在斗笠后片之后、头部之前绘制；先用 evenodd 裁掉锥体轮廓以内的部分，
  // 羽尖只从帽体轮廓之外（帽檐下缘以下、后檐外）露出。
  ctx.save();
  ctx.beginPath();
  ctx.rect(-400, -400, 2800, 2000);
  ctx.translate(g.bc.x, g.bc.y); ctx.rotate(g.rot);
  ctx.moveTo(-g.rx, 0);
  ctx.quadraticCurveTo(-g.rx * 0.52, g.av.y * 0.42, g.av.x, g.av.y + 6);
  ctx.quadraticCurveTo(g.rx * 0.54, g.av.y * 0.42, g.rx, 0);
  ctx.ellipse(0, 0, g.rx, g.ry, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.clip('evenodd');
  ctx.rotate(-g.rot); ctx.translate(-g.bc.x, -g.bc.y);
  for (let i = crest.length - 1; i >= 0; i -= 1) {
    const fill = i % 2 === 0 ? UKI.blueMid : UKI.prussian;
    feather(ctx, crest[i], fill, { scale: 1.22, lw: 3.0, shaft: 'rgba(244,217,134,0.62)' });
  }
  ctx.restore();
}
function drawHead(ctx, pel) {
  const h = pel.head;
  const pts = [];
  const ca = Math.cos(h.angle); const sa = Math.sin(h.angle);
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * TAU;
    const ex = Math.cos(a) * h.rx * 1.12; const ey = Math.sin(a) * h.ry * 1.03;
    pts.push({ x: h.center.x + ex * ca - ey * sa, y: h.center.y + ex * sa + ey * ca });
  }
  ctx.save(); ctx.translate(1.2, 1.0); fillPoly(ctx, pts, UKI.cream, true, 5); ctx.restore();
  ctx.save(); ctx.beginPath(); traceSmoothClosed(ctx, pts, 5); ctx.clip();
  // 下颌淡青阴影
  ctx.save(); ctx.translate(-3, 12); fillPoly(ctx, pts, UKI.paleBlue, true, 5); ctx.restore();
  ctx.save(); ctx.translate(2, -4); fillPoly(ctx, pts, UKI.cream, true, 5); ctx.restore();
  // 颊红（浮世绘美人画的朱红点染趣味）
  ctx.beginPath(); ctx.ellipse(h.center.x - 17, h.center.y + 10, 10, 7.5, -0.25, 0, TAU);
  ctx.fillStyle = 'rgba(200,70,42,0.55)'; ctx.fill();
  ctx.restore();
  strokePoly(ctx, pts, INK, 4.6, true, 5);
}

function drawEye(ctx, pel) {
  const e = pel.eyes.near;
  const c = e.center;
  const r = 9.6;
  circle(ctx, c, r, '#fbf7e9', INK, 2.8);
  circle(ctx, { x: c.x + 1.4, y: c.y + 1.0 }, 5.4, '#c98b2e');
  circle(ctx, { x: c.x + 1.4, y: c.y + 1.0 }, 3.2, INK);
  circle(ctx, { x: c.x - 0.2, y: c.y - 1.4 }, 1.5, '#fbf7e9');
  // 半垂的上眼睑：神情淡定
  ctx.save(); ctx.beginPath(); ctx.arc(c.x, c.y, r + 0.6, 0, TAU); ctx.clip();
  ctx.fillStyle = UKI.cream; ctx.fillRect(c.x - r - 2, c.y - r - 2, r * 2 + 4, r * 0.78);
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(c.x - r - 0.4, c.y - 3.0); ctx.lineTo(c.x + r + 0.4, c.y - 2.6);
  ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
  // 眉线
  ctx.beginPath(); ctx.moveTo(c.x - 12, c.y - 14); ctx.quadraticCurveTo(c.x, c.y - 18, c.x + 12, c.y - 14.5);
  ctx.strokeStyle = 'rgba(29,27,24,0.55)'; ctx.lineWidth = 2.0; ctx.stroke();
}

function drawBeak(ctx, pel) {
  const beak = pel.beak;
  // 下喙
  fillPoly(ctx, pel.lowerBeak.outline, UKI.orange, false);
  strokePoly(ctx, pel.lowerBeak.outline, INK, 3.2, false);
  // 喉囊：朱橙平涂 + 内圈弧纹 + 深色月牙
  const pouch = pel.pouch;
  fillPoly(ctx, pouch.outline, '#e5a53d', true, 8);
  ctx.save(); ctx.beginPath(); traceSmoothClosed(ctx, pouch.outline, 8); ctx.clip();
  ctx.save(); ctx.translate(-4, -15); fillPoly(ctx, pouch.outline, '#f2c35e', true, 8); ctx.restore();
  const centre = pouch.bottom;
  ctx.strokeStyle = 'rgba(154,47,29,0.62)'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
  for (const k of [0.82, 0.62, 0.42]) {
    const arc = [];
    for (let i = 1; i <= 7; i += 1) {
      const p = pouch.outline[i];
      arc.push({ x: centre.x + (p.x - centre.x) * k, y: centre.y + (p.y - centre.y) * k });
    }
    const curve = sampleCatmullRom(arc, 6, false);
    ctx.beginPath(); tracePolyline(ctx, curve, false); ctx.stroke();
  }
  // 底部一抹套色朱红
  ctx.beginPath(); ctx.ellipse(centre.x + 2, centre.y + 2, 66, 12, -0.38, 0, TAU);
  ctx.fillStyle = 'rgba(200,70,42,0.24)'; ctx.fill();
  ctx.restore();
  strokePoly(ctx, pouch.outline, INK, 5.0, true, 8);
  // 上喙：鹅黄平涂 + 墨线 + 高光
  const ub = pel.upperBeak;
  fillPoly(ctx, ub.outline, UKI.yellow, false);
  ctx.save(); ctx.beginPath(); tracePolyline(ctx, ub.outline, true); ctx.clip();
  ctx.save(); ctx.translate(0, 4.5); fillPoly(ctx, ub.outline, UKI.yellowLight, false); ctx.restore();
  ctx.restore();
  strokePoly(ctx, ub.outline, INK, 4.6, false);
  strokePoly(ctx, ub.ridge, INK, 3.0, true, 6, false);
  // 喙尖墨色
  circle(ctx, beak.hookTip, 3.2, INK);
  // 鼻孔
  const ns = beak.nostril;
  ctx.save(); ctx.translate(ns.x, ns.y); ctx.rotate(ns.angle);
  ctx.beginPath(); ctx.ellipse(0, 0, ns.rx * 0.62, ns.ry * 1.0, 0, 0, TAU); ctx.fillStyle = INK; ctx.fill();
  ctx.restore();
}

function drawWingFar(ctx, wing) {
  for (let i = wing.primaries.length - 1; i >= 0; i -= 1) {
    feather(ctx, wing.primaries[i], '#4b6470', { scale: 1.18, lw: 2.8, shaft: 'rgba(247,241,222,0.34)' });
  }
  fillPoly(ctx, wing.covertsOutline, '#93a9a9', true, 6);
  strokePoly(ctx, wing.covertsOutline, INK, 3.0, true, 6);
}

function drawWingNear(ctx, wing, headCenter) {
  // 初级飞羽（黑蓝相间）
  const prim = wing.primaries;
  for (let i = prim.length - 1; i >= 0; i -= 1) {
    const fill = i % 2 === 0 ? UKI.prussian : UKI.blueMid;
    feather(ctx, prim[i], fill, { scale: 1.26, lw: 3.4, shaft: 'rgba(244,217,134,0.66)' });
  }
  const outline = wing.covertsOutline;
  ctx.save(); ctx.translate(1.2, 1.0); fillPoly(ctx, outline, UKI.cream, true, 6); ctx.restore();
  ctx.save(); ctx.beginPath(); traceSmoothClosed(ctx, outline, 6); ctx.clip();
  // 下缘靛蓝翼斑（用尾缘点向内收一道）
  const trailing = [outline[10], outline[11], outline[12], outline[13], outline[14], outline[15], outline[16], outline[17]];
  const inner = trailing.map((p) => ({ x: p.x - 4, y: p.y - 13 })).reverse();
  fillPoly(ctx, trailing.concat(inner), UKI.prussian, true, 5);
  // 翼面羽鳞（沿翼骨方向）
  const base = wing.elbow; const hand = wing.hand;
  const ang = Math.atan2(hand.y - base.y, hand.x - base.x);
  const mid = { x: (wing.shoulder.x + hand.x) / 2 - 6, y: (wing.shoulder.y + hand.y) / 2 - 12 };
  featherScales(ctx, mid, ang, 3, 6, 19, UKI.prussian, 0.62, 2.1, 7.2);
  featherScales(ctx, { x: wing.wrist.x - 26, y: wing.wrist.y - 22 }, ang, 1, 4, 16, UKI.blueMid, 0.55, 1.9, 6.2);
  // 翼下靛蓝斑上的米色小弧
  featherScales(ctx, { x: (wing.elbow.x + wing.hand.x) / 2 - 44, y: (wing.elbow.y + wing.hand.y) / 2 + 15 }, ang, 1, 5, 17, UKI.yellowLight, 0.55, 1.8, 5.6);
  ctx.restore();
  strokePoly(ctx, outline, INK, 5.0, true, 6);
  // 肩部两笔装饰羽
  ctx.beginPath(); ctx.moveTo(wing.shoulder.x + 6, wing.shoulder.y + 8);
  ctx.quadraticCurveTo(wing.shoulder.x + 40, wing.shoulder.y - 4, wing.shoulder.x + 70, wing.shoulder.y + 26);
  ctx.strokeStyle = 'rgba(29,70,104,0.5)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
}

// ---------------------------------------------------------------------------
// 旅人斗笠（固定于 pose.head）与车把包袱（固定于 pose.handlebar）
// ---------------------------------------------------------------------------

// 帽檐局部坐标中的前后分界（椭圆参数半平面）：y < KASA_CUT_Y（θ∈(π,2π)，远侧/后半弧）为后片，
// 先画、被冠羽/头部遮挡；y >= KASA_CUT_Y（θ∈(0,π)，近侧/前半弧）为前片，后画、盖在前额上。
const KASA_CUT_Y = 0;

/** 从 pose.head 的中心 / 半径 / rotation 推导斗笠的全部几何（head 局部坐标）。 */
function kasaGeo(head) {
  const hc = head.center;
  const ha = Number.isFinite(head.angle) ? head.angle : 0;
  const ca = Math.cos(ha); const sa = Math.sin(ha);
  // 头部局部坐标：帽饰与颏带均跟随 pose.head 的中心 / 半径 / rotation / bob
  const hp = (dx, dy) => ({ x: hc.x + dx * ca - dy * sa, y: hc.y + dx * sa + dy * ca });
  // 帽檐椭圆：前高后低，压在前额/头顶上
  const rx = head.rx * 2.88;   // ≈97.9
  const ry = head.ry * 0.76;   // ≈22.8
  const bc = hp(-8, -39);      // 帽檐中心
  const rot = ha - 0.13;       // 前檐略抬、后檐压低
  const cr = Math.cos(rot); const sr = Math.sin(rot);
  // 帽檐椭圆上的点（th=0 前檐右端，th=π 后檐左端；th∈(0,π) 为下弧）
  const ep = (th) => ({ x: bc.x + Math.cos(th) * rx * cr - Math.sin(th) * ry * sr, y: bc.y + Math.cos(th) * rx * sr + Math.sin(th) * ry * cr });
  const apex = hp(-14, -132);
  // 锥顶在帽檐局部坐标中的位置
  const adx = apex.x - bc.x; const ady = apex.y - bc.y;
  const av = { x: adx * cr + ady * sr, y: -adx * sr + ady * cr };
  return { hc, ha, hp, rx, ry, bc, rot, cr, sr, ep, apex, av };
}

/** 帽顶随风的小布条（风向左后方吹，斗笠本体稳稳戴在头上）。 */
function paintKasaRibbons(ctx, g, local, gust) {
  const apex = g.apex;
  const flutter = Math.sin(local * TAU * 1.6 + 0.4);
  const wobble = Math.sin(local * TAU * 0.5) * 2.2 + gust * flutter * 5;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let k = 0; k < 2; k += 1) {
    const len = 46 + gust * 30;
    const y0 = apex.y + 8 + k * 10;
    const pts = [
      { x: apex.x - 4, y: y0 },
      { x: apex.x - len * 0.34, y: y0 - 10 + wobble * 0.4 - k * 2 },
      { x: apex.x - len * 0.66, y: y0 - 3 + wobble * 0.8 + k * 5 },
      { x: apex.x - len, y: y0 - 16 + wobble * 1.2 + k * 8 },
    ];
    const curve = sampleCatmullRom(pts, 8, false);
    ctx.beginPath(); tracePolyline(ctx, curve, false);
    ctx.strokeStyle = INK; ctx.lineWidth = k === 0 ? 5.2 : 4.2; ctx.stroke();
    ctx.beginPath(); tracePolyline(ctx, curve, false);
    ctx.strokeStyle = k === 0 ? UKI.yellowLight : UKI.cream; ctx.lineWidth = k === 0 ? 2.4 : 1.8; ctx.stroke();
  }
  ctx.restore();
}

/**
 * 画斗笠的同一套帽体/帽檐几何，只按 head 局部半平面（x < KASA_CUT_X / x >= KASA_CUT_X）裁出后片或前片。
 * 前后片使用完全相同的坐标与笔触，因此沿分割线严丝合缝；后片先画被头/冠羽遮挡，前片后画压在额头之上。
 */
function paintKasaPiece(ctx, g, side) {
  const { bc, rot, rx, ry, av } = g;
  ctx.save();
  ctx.translate(bc.x, bc.y); ctx.rotate(rot);
  // —— 前/后片半平面裁剪（互补，无重叠无空隙）
  ctx.beginPath();
  // 后片向前片多盖 0.75px：前片后画会覆盖这 0.75px，避免半平面抗锯齿接缝出现细缝
  if (side === 'back') ctx.rect(-500, -500, 1000, 500 + KASA_CUT_Y + 0.75);
  else ctx.rect(-500, KASA_CUT_Y - 1.4, 1000, 501.4);
  ctx.clip();
  // —— 斗笠锥体（椭圆下弧即帽檐下缘）
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.quadraticCurveTo(-rx * 0.52, av.y * 0.42, av.x, av.y + 6);
  ctx.quadraticCurveTo(rx * 0.54, av.y * 0.42, rx, 0);
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = UKI.straw; ctx.fill();
  ctx.save(); ctx.clip();
  // 右半暗部色块（套色）
  ctx.beginPath(); ctx.moveTo(av.x + 2, av.y + 2); ctx.lineTo(rx + 8, ry + 30); ctx.lineTo(10, ry + 8); ctx.lineTo(0, 2); ctx.closePath();
  ctx.fillStyle = UKI.strawDeep; ctx.fill();
  // 左侧受光
  ctx.beginPath(); ctx.moveTo(av.x - 2, av.y + 8); ctx.lineTo(-rx - 8, 20); ctx.lineTo(-rx * 0.42, ry); ctx.closePath();
  ctx.fillStyle = UKI.strawLight; ctx.fill();
  // 放射状竹骨
  ctx.strokeStyle = 'rgba(29,27,24,0.62)'; ctx.lineWidth = 2.0; ctx.lineCap = 'round';
  for (let i = 0; i <= 12; i += 1) {
    const a = (i / 12) * Math.PI;
    ctx.beginPath(); ctx.moveTo(av.x, av.y + 8); ctx.lineTo(Math.cos(a) * rx, Math.sin(a) * ry); ctx.stroke();
  }
  // 编织横纹（随锥体透视的同心椭圆弧）
  ctx.strokeStyle = 'rgba(111,77,47,0.5)'; ctx.lineWidth = 1.6;
  for (let k = 1; k <= 3; k += 1) {
    const t = k / 4;
    ctx.beginPath(); ctx.ellipse(0, (1 - t) * av.y * 0.74, rx * (0.3 + t * 0.62), ry * (0.3 + t * 0.6), 0, 0.06, Math.PI - 0.06); ctx.stroke();
  }
  ctx.restore();
  if (side === 'front') {
    // 帽檐下缘的深色帽里/阴影带（先里后外）
    ctx.beginPath(); ctx.ellipse(0, 0.8, rx - 4.6, ry - 1.4, 0, 0.12, Math.PI - 0.12); ctx.strokeStyle = 'rgba(62,43,24,0.72)'; ctx.lineWidth = 5.0; ctx.stroke();
    // 帽檐前半弧：外墨线 + 檐口朱带（后半弧属于远侧，被帽体/冠羽挡在里层，不画成闭合椭圆）
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.strokeStyle = INK; ctx.lineWidth = 5.2; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -1.3, rx - 9, ry - 3.6, 0, 0.08, Math.PI - 0.08); ctx.strokeStyle = UKI.vermilion; ctx.lineWidth = 3.2; ctx.stroke();
  }
  ctx.restore();
}

/** 斗笠后片（远侧：锥体上半/后半，θ∈(π,2π)）：在冠羽/头/颈之前绘制，由冠羽与头部遮住其下缘。 */
function drawKasaBack(ctx, pel, local, gust) {
  const g = kasaGeo(pel.head);
  const { hp, ep, apex } = g;
  // 小布条先画，随后被帽体压住根部
  paintKasaRibbons(ctx, g, local, gust);
  paintKasaPiece(ctx, g, 'back');
  // 帽顶小钮（随帽体锥顶）
  circle(ctx, { x: apex.x, y: apex.y + 3 }, 6.4, UKI.vermilion, INK, 2.8);

  // —— 后层颏带：自帽檐后侧固定点贴后颊绕向颌下；先于头部绘制 → 中段藏在后颊/下颌之后
  const chin = hp(-1, 35);
  const backStrap = [ep(1.95), hp(-32, 9.5), hp(-24, 25), hp(-16.5, 37), hp(-8, 41.5), chin];
  const bc = sampleCatmullRom(backStrap, 8, false);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); tracePolyline(ctx, bc, false); ctx.strokeStyle = INK; ctx.lineWidth = 5.8; ctx.stroke();
  ctx.beginPath(); tracePolyline(ctx, bc, false); ctx.strokeStyle = UKI.vermilion; ctx.lineWidth = 3.0; ctx.stroke();
}

/** 斗笠前片（近侧：前檐弧 + 锥体前檐带，θ∈(0,π)）+ 前层颏带 + 颌下绳结：在脸/眼/翼之上绘制。 */
function drawKasaFront(ctx, pel, local, gust) {
  const g = kasaGeo(pel.head);
  const { hp, ep } = g;
  paintKasaPiece(ctx, g, 'front');

  // —— 前层颏带：自帽檐前侧固定点沿近侧脸颊贴到颌下
  const chin = hp(-1, 35);
  const frontStrap = [ep(1.12), hp(19, -14), hp(20, -2), hp(17.5, 11), hp(11, 23), chin];
  const curve = sampleCatmullRom(frontStrap, 8, false);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); tracePolyline(ctx, curve, false); ctx.strokeStyle = INK; ctx.lineWidth = 5.8; ctx.stroke();
  ctx.beginPath(); tracePolyline(ctx, curve, false); ctx.strokeStyle = UKI.vermilion; ctx.lineWidth = 3.0; ctx.stroke();

  // 颏下绳结与垂穗（风只吹动穗尾，不撼动戴稳的帽子）
  circle(ctx, chin, 5.6, UKI.vermilion, INK, 2.6);
  circle(ctx, { x: chin.x - 1.3, y: chin.y - 1.5 }, 1.7, UKI.yellowLight);
  const ts = gust * Math.sin(local * TAU * 1.7 + 0.6) * 5 + Math.sin(local * TAU * 0.9) * 1.4;
  for (let k = 0; k < 2; k += 1) {
    const tail = [chin, { x: chin.x - 5 - k * 3 + ts * 0.4, y: chin.y + 12 + k * 2 }, { x: chin.x - 10 - k * 6 + ts, y: chin.y + 24 - k * 4 }];
    const tc = sampleCatmullRom(tail, 6, false);
    ctx.beginPath(); tracePolyline(ctx, tc, false); ctx.strokeStyle = INK; ctx.lineWidth = 4.6; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); tracePolyline(ctx, tc, false); ctx.strokeStyle = UKI.vermilion; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
  }
}

function drawBundle(ctx, bike, local, gust) {
  const anchor = bike.handlebar.clamp;
  const swing = Math.sin(local * TAU * 0.75) * 0.055 + gust * (0.1 * Math.sin(local * TAU * 1.7 + 0.6) + 0.05);
  ctx.save();
  ctx.translate(anchor.x, anchor.y);
  ctx.rotate(swing);
  // 系绳
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(8, 8, 15, 17);
  ctx.strokeStyle = INK; ctx.lineWidth = 4.6; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(8, 8, 15, 17);
  ctx.strokeStyle = UKI.yellowLight; ctx.lineWidth = 2.0; ctx.stroke();
  // 包袱结的两只布耳
  const earL = leafOutline({ x: 15, y: 19 }, { x: 4, y: 8 }, { x: -7, y: 3 }, 17, 10, 0.28);
  const earR = leafOutline({ x: 15, y: 19 }, { x: 26, y: 5 }, { x: 37, y: 4 }, 17, 10, 0.28);
  fillPoly(ctx, earL.polygon, UKI.prussian); strokePoly(ctx, earL.polygon, INK, 3.2);
  fillPoly(ctx, earR.polygon, UKI.blueMid); strokePoly(ctx, earR.polygon, INK, 3.2);
  // 布包本体（随绳结轻摆）
  const cx = 18; const cy = 44;
  const blob = [];
  for (let i = 0; i < 20; i += 1) {
    const a = (i / 20) * TAU;
    const rr = 27.5 * (1 + 0.07 * Math.sin(a * 3 + 0.7) + 0.045 * Math.sin(a * 5 + 1.3));
    blob.push({ x: cx + Math.cos(a) * rr * 1.08, y: cy + Math.sin(a) * rr * 0.94 });
  }
  fillPoly(ctx, blob, UKI.prussian, true, 6);
  ctx.save(); ctx.beginPath(); traceSmoothClosed(ctx, blob, 6); ctx.clip();
  // 麻叶纹（asanoha）式米色碎点花纹
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(0.35);
  ctx.fillStyle = 'rgba(247,241,222,0.85)';
  for (let gy = -4; gy <= 4; gy += 1) {
    for (let gx = -4; gx <= 4; gx += 1) {
      if ((gx + gy) % 2 !== 0) continue;
      const px = gx * 10.5; const py = gy * 10.5;
      ctx.beginPath(); ctx.moveTo(px, py - 3.4); ctx.lineTo(px + 3.4, py); ctx.lineTo(px, py + 3.4); ctx.lineTo(px - 3.4, py); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  // 布褶暗部与受光
  ctx.beginPath(); ctx.ellipse(cx + 14, cy + 16, 30, 20, -0.5, 0, TAU); ctx.fillStyle = 'rgba(20,51,73,0.42)'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx - 10, cy - 12, 22, 12, 0.6, 0, TAU); ctx.fillStyle = 'rgba(143,184,200,0.30)'; ctx.fill();
  ctx.restore();
  strokePoly(ctx, blob, INK, 4.0, true, 6);
  // 布褶两笔
  ctx.beginPath(); ctx.moveTo(cx - 16, cy - 4); ctx.quadraticCurveTo(cx - 4, cy + 6, cx + 6, cy + 22);
  ctx.strokeStyle = 'rgba(29,27,24,0.5)'; ctx.lineWidth = 2.0; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + 2, cy - 17); ctx.quadraticCurveTo(cx + 12, cy - 6, cx + 14, cy + 8);
  ctx.strokeStyle = 'rgba(29,27,24,0.5)'; ctx.lineWidth = 2.0; ctx.stroke();
  // 绳结（朱红）
  circle(ctx, { x: 15, y: 18 }, 6.8, UKI.vermilion, INK, 2.8);
  // 木牌「御土産」
  ctx.save(); ctx.translate(41, 36); ctx.rotate(0.22);
  ctx.fillStyle = UKI.cream; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
  ctx.beginPath(); traceRoundedRect(ctx, 0, -2, 16, 35, 3); ctx.fill(); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = '700 11px ' + FONT_ZH_SERIF; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('御', 8, 8); ctx.fillText('土', 8, 17); ctx.fillText('産', 8, 26);
  ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 入口
// ---------------------------------------------------------------------------

/**
 * 依据共享 pose 绘制浮世绘版主角。
 * @param {CanvasRenderingContext2D} ctx 舞台 ctx（已 translate(dx)）
 * @param {object} pose 已 shift -dx 的 pose（直接绘制即居中）
 * @param {number} local 版块 local 秒
 * @param {number} gust 0..1 风势（GAG 窗口）
 */
export function drawUkiyoHero(ctx, pose, local = 3, gust = 0) {
  if (!pose || !pose.pelican || !pose.bike) return;
  const pel = pose.pelican; const bike = pose.bike;
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 地面淡墨投影
  for (const key of ['rear', 'front']) {
    const w = bike.wheels[key];
    ctx.save(); ctx.globalAlpha *= 0.2; ctx.fillStyle = INK;
    ctx.beginPath(); ctx.ellipse(w.center.x - 4, w.contact.y + 6, 94, 9, 0, 0, TAU); ctx.fill(); ctx.restore();
  }
  // 远侧
  drawLeg(ctx, pel.legs.far, true);
  drawCrank(ctx, bike.farCrank, true);
  drawWingFar(ctx, pel.wings.far);
  // 轮组与车架
  drawWheel(ctx, bike.wheels.rear);
  drawWheel(ctx, bike.wheels.front);
  drawFrame(ctx, bike);
  drawChain(ctx, bike);
  drawChainring(ctx, bike);
  drawSaddle(ctx, bike);
  drawCrank(ctx, bike.nearCrank, false);
  drawBundle(ctx, bike, local, gust);
  // 鹈鹕
  drawTail(ctx, pel);
  drawTorso(ctx, pel);
  drawLeg(ctx, pel.legs.near, false);
  drawNeck(ctx, pel);
  // 斗笠后片先画：帽檐后弧/锥体后半随后被冠羽、头、颈遮挡
  drawKasaBack(ctx, pel, local, gust);
  drawCrest(ctx, pel);
  drawHead(ctx, pel);
  drawBeak(ctx, pel);
  drawEye(ctx, pel);
  drawWingNear(ctx, pel.wings.near, pel.head.center);
  // 斗笠前片 + 帽钮 + 颏带后画：帽檐前弧/锥体前部盖在前额上，颏带留在脸最外层
  drawKasaFront(ctx, pel, local, gust);
  ctx.restore();
}
