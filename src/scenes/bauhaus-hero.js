/**
 * 版块 14 私有重绘模块：包豪斯几何零件化鹈鹕 × 自行车，以及拆解/吸附的零件阵列变换。
 * 严格只用红、黄、蓝、黑、纸白平涂与正圆/三角/矩形；所有几何都从共享 pose 实时求值。
 */

import { TAU, clamp, lerp, easeInOutCubic, easeInCubic } from '../kit/index.js';
import { FILM_CUES } from '../beat/timeline.js';

export const B = Object.freeze({
  ink: '#171513', blue: '#1B4C9C', red: '#D62B1F', yellow: '#F5B71E', white: '#FBF7EB', paper: '#F1E9D7',
});

// 拆解网格：6 列 × 3 行，覆盖主画幅中部（逻辑屏幕坐标）。
// 网格整体居于舞台安全交集中段：左缘 -58、右缘 1058（纸板 -69..1069），在拆解开始前已完全进入可见区。
export const GRID = Object.freeze({ x: -58, y: 262, cols: 6, rows: 3, cw: 186, ch: 187, contentDy: 82, maxW: 164, maxH: 140 });
export const GRID_BOTTOM = GRID.y + GRID.rows * GRID.ch;

export function slotCell(slot) {
  const col = slot % GRID.cols; const row = Math.floor(slot / GRID.cols);
  return { left: GRID.x + col * GRID.cw, top: GRID.y + row * GRID.ch, cx: GRID.x + (col + 0.5) * GRID.cw, cy: GRID.y + row * GRID.ch + GRID.contentDy };
}

// ---------------------------------------------------------------------------
// 基础图形工具
// ---------------------------------------------------------------------------

function circle(c, x, y, r, fill, stroke = null, lw = 0) {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

function poly(c, pts, fill, stroke = null, lw = 0, closed = true) {
  if (!pts || pts.length < 2) return;
  c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i].x, pts[i].y);
  if (closed) c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = 'round'; c.stroke(); }
}

function ellipse(c, x, y, rx, ry, rot, fill, stroke = null, lw = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

/** 两头平切的粗杆：墨线外框 + 纯色内芯。 */
function bar(c, a, b, outerW, color, innerW) {
  c.save(); c.lineCap = 'butt'; c.lineJoin = 'round';
  c.strokeStyle = B.ink; c.lineWidth = outerW; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  if (color) { c.strokeStyle = color; c.lineWidth = innerW; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
  c.restore();
}

function joints(c, pts, r = 8.5) {
  for (const p of pts) { circle(c, p.x, p.y, r, B.ink); circle(c, p.x, p.y, r * 0.55, B.yellow); }
}

function bboxOf(points, pad = 6) {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const p of points) { if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x; if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

function mergeBox(a, b) { return { minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) }; }

function centroid(pts) { let x = 0; let y = 0; for (const p of pts) { x += p.x; y += p.y; } return { x: x / pts.length, y: y / pts.length }; }
function shrinkPoly(pts, k) { const c0 = centroid(pts); return pts.map((p) => ({ x: c0.x + (p.x - c0.x) * k, y: c0.y + (p.y - c0.y) * k })); }

// ---------------------------------------------------------------------------
// 各部件绘制（均在 pose 绝对坐标中作画，拆解时由外层统一平移/缩放）
// ---------------------------------------------------------------------------

function geomWheel(c, wheel) {
  const x = wheel.center.x; const y = wheel.center.y; const r = wheel.radius;
  // 正圆外胎：圆心/外半径与 pose 轮组严格一致
  circle(c, x, y, r - 5, null, B.ink, 10);
  circle(c, x, y, r - 17, null, B.ink, 2.8);
  c.save(); c.lineCap = 'round';
  for (let i = 0; i < wheel.spokes.length; i += 1) {
    const s = wheel.spokes[i];
    c.strokeStyle = B.ink; c.lineWidth = i % 4 === 0 ? 3.2 : 2.1;
    c.beginPath(); c.moveTo(x, y); c.lineTo(s.to.x, s.to.y); c.stroke();
  }
  c.restore();
  // 红色气门圆点：随轮转动，肉眼可见轮速
  const v = wheel.valve;
  circle(c, v.x, v.y, 6, B.red, B.ink, 2.2);
  circle(c, x, y, 13, B.ink); circle(c, x, y, 6, B.yellow); circle(c, x, y, 2.4, B.ink);
}

function geomFrame(c, p) {
  const f = p.bike.frame;
  // 后三角（朱红）
  const rearTri = [f.seatCluster, f.bb, f.chainStay.rear];
  poly(c, rearTri, B.red, B.ink, 5.5);
  poly(c, shrinkPoly(rearTri, 0.44), B.paper);
  // 主三角（群青）
  const mainTri = [f.seatCluster, f.bb, f.topTubeFront];
  poly(c, mainTri, B.blue, B.ink, 5.8);
  poly(c, shrinkPoly(mainTri, 0.5), B.paper);
  // 头管、座管
  bar(c, f.headTop, f.headBottom, 12.5, B.red, 6.5);
  bar(c, f.seatCluster, f.seatPostTop, 7, B.ink, 0);
  // 接头圆钉
  joints(c, [f.bb, f.seatCluster, f.headTop, f.headBottom, f.fork.hub, f.chainStay.rear], 8.6);
}

function geomForkHandlebar(c, p) {
  const f = p.bike.frame; const hb = p.bike.handlebar;
  // 前叉：群青粗杆 + 墨线
  const forkPts = [f.headBottom, f.fork.crown, ...f.fork.points.filter((q, i) => i % 2 === 0), f.fork.hub];
  poly(c, forkPts, null, B.ink, 12.5, false);
  poly(c, forkPts, null, B.blue, 6.4, false);
  bar(c, f.steerTop, f.stemClamp, 9, B.ink, 0);
  // 车把
  poly(c, hb.points, null, B.ink, 11, false);
  poly(c, hb.points, null, B.blue, 5, false);
  circle(c, hb.gripEnd.x, hb.gripEnd.y, 9.5, B.red, B.ink, 3.5);
  // 车铃
  circle(c, hb.bell.x, hb.bell.y, 8.4, B.yellow, B.ink, 3.4);
  circle(c, hb.bell.x - 2.2, hb.bell.y - 2.2, 2.2, B.white);
  // 前叉末端接头
  joints(c, [f.fork.hub], 8.4);
}

function geomSaddle(c, p) {
  const sd = p.bike.saddle;
  poly(c, sd.outline, B.ink, B.ink, 4);
  const mid = { x: (sd.topBack.x + sd.topFront.x) / 2, y: (sd.topBack.y + sd.topFront.y) / 2 };
  c.save(); c.strokeStyle = B.yellow; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(mid.x - 34, mid.y - 1); c.lineTo(mid.x + 22, mid.y + 3); c.stroke(); c.restore();
}

function geomDrive(c, p) {
  const b = p.bike; const loop = b.chain.loop;
  c.save(); c.lineCap = 'butt'; c.strokeStyle = B.ink; c.lineWidth = 3.6; c.setLineDash([7, 5]);
  c.beginPath(); c.moveTo(loop[0].x, loop[0].y); for (let i = 1; i < loop.length; i += 1) c.lineTo(loop[i].x, loop[i].y); c.closePath(); c.stroke(); c.restore();
  // 牙盘：黄盘 + 墨环 + 齿
  const ring = b.chainring; const cx = ring.center.x; const cy = ring.center.y;
  circle(c, cx, cy, ring.radius - 3, B.yellow, B.ink, 6.5);
  circle(c, cx, cy, 15, B.paper, B.ink, 3.2);
  c.save(); c.strokeStyle = B.ink; c.lineWidth = 3; c.lineCap = 'butt';
  for (let i = 0; i < 10; i += 1) { const a = ring.angle + (i / 10) * TAU; c.beginPath(); c.moveTo(cx + Math.cos(a) * (ring.radius - 8), cy + Math.sin(a) * (ring.radius - 8)); c.lineTo(cx + Math.cos(a) * (ring.radius + 3), cy + Math.sin(a) * (ring.radius + 3)); c.stroke(); }
  c.restore();
  // 飞轮
  const cog = b.cog; circle(c, cog.center.x, cog.center.y, cog.radius, B.ink); circle(c, cog.center.x, cog.center.y, cog.radius * 0.42, B.yellow);
}

function geomCrank(c, p, far) {
  const crank = far ? p.bike.crank.far : p.bike.crank.near;
  bar(c, crank.armStart, crank.armEnd, far ? 12 : 13, far ? B.ink : B.red, far ? 0 : 6.5);
  const pd = crank.pedal; const w = pd.width + 4; const h = 16;
  c.save(); c.translate(pd.center.x, pd.center.y);
  c.fillStyle = B.ink; c.fillRect(-w / 2, -h / 2, w, h);
  c.fillStyle = far ? B.red : B.yellow; c.fillRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8);
  c.restore();
  circle(c, crank.armEnd.x, crank.armEnd.y, far ? 4.6 : 5.4, B.ink);
  circle(c, crank.armEnd.x, crank.armEnd.y, far ? 2.2 : 2.8, B.paper);
}

function geomTorso(c, pose) {
  const t = pose.pelican.torso;
  ellipse(c, t.center.x, t.center.y, t.rx, t.ry, t.angle, B.white, B.ink, 6.8);
  // 腹部一枚红色小圆 + 背部一条蓝色短弧（纯色几何点缀）
  c.save(); c.beginPath(); c.ellipse(t.center.x, t.center.y, t.rx - 2, t.ry - 2, t.angle, 0, TAU); c.clip();
  ellipse(c, t.center.x - 38, t.center.y + 28, 44, 24, t.angle, B.yellow);
  c.restore();
  ellipse(c, t.center.x, t.center.y, t.rx, t.ry, t.angle, null, B.ink, 6.8);
}

function geomNeck(c, pose) {
  const nk = pose.pelican.neck;
  poly(c, nk.outline, B.white, B.ink, 6.2);
  c.save(); c.strokeStyle = B.red; c.lineWidth = 4.2; c.lineCap = 'butt';
  for (const i of [4, 8, 12]) { c.beginPath(); c.moveTo(nk.left[i].x + 3, nk.left[i].y); c.lineTo(nk.right[i].x - 3, nk.right[i].y); c.stroke(); }
  c.restore();
  poly(c, nk.outline, null, B.ink, 6.2);
}

function geomHead(c, pose) {
  const pel = pose.pelican; const h = pel.head;
  // 几何冠羽：三枚纯色三角
  const crestCols = [B.yellow, B.red, B.blue];
  for (let i = 0; i < 3; i += 1) {
    const f = pel.crest[i];
    const dx = f.tip.x - f.base.x; const dy = f.tip.y - f.base.y; const l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l; const ny = dx / l; const hw = f.width * 0.62;
    poly(c, [{ x: f.base.x + nx * hw, y: f.base.y + ny * hw }, f.tip, { x: f.base.x - nx * hw, y: f.base.y - ny * hw }], crestCols[i], B.ink, 4.2);
  }
  ellipse(c, h.center.x, h.center.y, h.rx + 2.5, h.ry + 3.5, h.angle, B.white, B.ink, 6.4);
  // 圆点眼：黄圆 + 墨瞳
  const e = pel.eyes.near.center;
  circle(c, e.x, e.y, 13.5, B.yellow, B.ink, 3.8);
  circle(c, e.x + 1.8, e.y + 0.6, 5.8, B.ink);
  // 眉眼小横线
  c.save(); c.strokeStyle = B.ink; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(e.x - 13, e.y - 16); c.lineTo(e.x + 14, e.y - 19); c.stroke(); c.restore();
}

function geomUpperBeak(c, pose) {
  const ub = pose.pelican.upperBeak;
  const a = ub.outline[0]; const b = ub.tip; const d = ub.outline[ub.outline.length - 1];
  poly(c, [a, b, d], B.yellow, B.ink, 6.2);
  // 喙脊线 + 鼻点
  c.save(); c.strokeStyle = B.ink; c.lineWidth = 3; c.beginPath(); c.moveTo((a.x + d.x) / 2 + 6, (a.y + d.y) / 2 - 2); c.lineTo(b.x - 20, b.y - 1); c.stroke(); c.restore();
  circle(c, pose.pelican.beak.nostril.x, pose.pelican.beak.nostril.y, 3.4, B.ink);
  // 尖端小钩：墨色三角
  poly(c, [{ x: b.x - 18, y: b.y - 1 }, ub.hookTip, { x: b.x - 15, y: b.y + 13 }], B.ink);
}

function geomPouch(c, pose) {
  const pel = pose.pelican; const lb = pel.lowerBeak; const po = pel.pouch;
  // 下喙条
  poly(c, lb.outline, B.red, B.ink, 4.8);
  // 半圆喉囊：以 base→tip 为直径，向下鼓出的标准半圆
  const a = po.base; const b = po.tip;
  const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2;
  const r = Math.hypot(b.x - a.x, b.y - a.y) / 2;
  const a0 = Math.atan2(b.y - a.y, b.x - a.x);
  c.save();
  c.beginPath(); c.arc(mx, my, r, a0, a0 + Math.PI, false); c.closePath();
  c.fillStyle = B.red; c.fill();
  // 白色半圆内弧
  c.beginPath(); c.arc(mx, my, r * 0.68, a0 + 0.28, a0 + Math.PI - 0.28, false); c.strokeStyle = B.white; c.lineWidth = 4.5; c.stroke();
  // 外轮廓
  c.beginPath(); c.arc(mx, my, r, a0, a0 + Math.PI, false); c.closePath(); c.strokeStyle = B.ink; c.lineWidth = 6.2; c.lineJoin = 'round'; c.stroke();
  c.restore();
}

function geomTail(c, pose) {
  const cols = [B.ink, B.blue, B.red, B.yellow];
  const feathers = pose.pelican.tailFeathers;
  for (let i = 0; i < 4; i += 1) {
    const f = feathers[i];
    const dx = f.tip.x - f.base.x; const dy = f.tip.y - f.base.y; const l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l; const ny = dx / l; const hw = f.width * 0.66;
    poly(c, [{ x: f.base.x + nx * hw, y: f.base.y + ny * hw }, f.tip, { x: f.base.x - nx * hw, y: f.base.y - ny * hw }], cols[i], B.ink, 4.4);
  }
}

function geomWing(c, wing, far) {
  const cov = wing.covertsOutline;
  poly(c, cov, far ? B.ink : B.blue, B.ink, 5.8);
  // 色块条纹
  c.save(); polyPath(c, cov); c.clip();
  c.strokeStyle = far ? B.blue : B.white; c.lineWidth = 4.2;
  for (let i = 0; i < 3; i += 1) {
    const a = wing.elbow; const b = wing.wrist;
    c.beginPath(); c.moveTo(a.x - 22 + i * 16, a.y + 8 + i * 13); c.lineTo(b.x - 4 + i * 12, b.y + 6 + i * 11); c.stroke();
  }
  c.restore();
  // 初级飞羽：几何色条（矩形/梯形），来自 pose 的 base→tip
  const prim = wing.primaries;
  for (let i = 0; i < prim.length; i += 1) {
    const f = prim[i];
    const dx = f.tip.x - f.base.x; const dy = f.tip.y - f.base.y; const l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l; const ny = dx / l;
    const w0 = f.width * 0.55; const w1 = f.width * 0.32;
    const q = [ { x: f.base.x + nx * w0, y: f.base.y + ny * w0 }, { x: f.tip.x + nx * w1, y: f.tip.y + ny * w1 }, { x: f.tip.x - nx * w1, y: f.tip.y - ny * w1 }, { x: f.base.x - nx * w0, y: f.base.y - ny * w0 } ];
    poly(c, q, far ? (i % 2 === 0 ? B.blue : B.ink) : (i % 2 === 0 ? B.ink : B.blue), B.ink, 3.2);
  }
  // 握把小圆
  if (!far) { circle(c, wing.hand.x, wing.hand.y, 10.5, B.yellow, B.ink, 4); }
}

function polyPath(c, pts) { c.beginPath(); c.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i].x, pts[i].y); c.closePath(); }

function geomLeg(c, pose, far) {
  const pel = pose.pelican; const leg = far ? pel.legs.far : pel.legs.near;
  const main = far ? B.ink : B.red; const inner = far ? 0 : 7;
  bar(c, leg.hip, leg.hock, far ? 17 : 22, main, far ? 0 : 12);
  bar(c, leg.hock, leg.ankle, far ? 14 : 18, main, far ? 0 : 10);
  // 关节：黄圆 + 墨环
  circle(c, leg.hock.x, leg.hock.y, far ? 7.5 : 10, B.yellow, B.ink, 3.4);
  circle(c, leg.ankle.x, leg.ankle.y, far ? 6 : 7.6, B.yellow, B.ink, 3.2);
  if (far) circle(c, leg.hock.x, leg.hock.y, 2.4, B.ink);
  // 蹼足：直接取 pose 足部轮廓（三角 + 三趾的几何化）
  poly(c, leg.foot.outline, far ? B.blue : B.yellow, B.ink, 4.8);
  c.save(); c.strokeStyle = B.ink; c.lineWidth = 2.4; c.lineCap = 'round';
  for (const t of leg.foot.toes) { c.beginPath(); c.moveTo(t.base.x, t.base.y); c.lineTo(t.tip.x, t.tip.y); c.stroke(); }
  c.restore();
}

// ---------------------------------------------------------------------------
// 零件登记：按网格槽位 0..17 排列（编号 / 名称 / 绘制 / 包围盒）
// ---------------------------------------------------------------------------

function ellipseBox(t, pad = 6) {
  const ca = Math.cos(t.angle); const sa = Math.sin(t.angle);
  const rx = Math.sqrt((t.rx * ca) ** 2 + (t.ry * sa) ** 2);
  const ry = Math.sqrt((t.rx * sa) ** 2 + (t.ry * ca) ** 2);
  return { minX: t.center.x - rx - pad, maxX: t.center.x + rx + pad, minY: t.center.y - ry - pad, maxY: t.center.y + ry + pad };
}

export const PARTS = [
  { id: 'rearWheel', code: '01', en: 'KREIS', zh: '后轮 · 标准圆', draw: (c, p) => geomWheel(c, p.bike.wheels.rear), bbox: (p) => bboxOf([p.bike.wheels.rear.center], p.bike.wheels.rear.radius + 3) },
  { id: 'frontWheel', code: '02', en: 'KREIS', zh: '前轮 · 标准圆', draw: (c, p) => geomWheel(c, p.bike.wheels.front), bbox: (p) => bboxOf([p.bike.wheels.front.center], p.bike.wheels.front.radius + 3) },
  { id: 'frame', code: '03', en: 'DREIECK', zh: '三角车架', draw: geomFrame, bbox: (p) => bboxOf([p.bike.frame.seatCluster, p.bike.frame.bb, p.bike.frame.topTubeFront, p.bike.frame.chainStay.rear, p.bike.frame.seatPostTop, p.bike.frame.headTop, p.bike.frame.headBottom, p.bike.frame.fork.hub], 9) },
  { id: 'forkHandlebar', code: '04', en: 'LINIE', zh: '前叉与车把', draw: geomForkHandlebar, bbox: (p) => bboxOf([...p.bike.frame.fork.points, ...p.bike.handlebar.points, p.bike.handlebar.bell, p.bike.handlebar.gripEnd, p.bike.frame.steerTop], 9) },
  { id: 'saddle', code: '05', en: 'SATTEL', zh: '坐垫', draw: geomSaddle, bbox: (p) => bboxOf(p.bike.saddle.outline, 5) },
  { id: 'drive', code: '06', en: 'ZAHNRAD', zh: '牙盘与链条', draw: geomDrive, bbox: (p) => mergeBox(bboxOf([...p.bike.chain.loop], 6), bboxOf([p.bike.chainring.center], p.bike.chainring.radius + 6)) },
  { id: 'torso', code: '07', en: 'FORM', zh: '躯干 · 几何体', draw: geomTorso, bbox: (p) => ellipseBox(p.pelican.torso, 7) },
  { id: 'neck', code: '08', en: 'ROHR', zh: '颈 · 圆管', draw: geomNeck, bbox: (p) => bboxOf(p.pelican.neck.outline, 6) },
  { id: 'head', code: '09', en: 'PUNKT', zh: '头 · 冠羽与眼', draw: geomHead, bbox: (p) => mergeBox(ellipseBox({ center: p.pelican.head.center, rx: p.pelican.head.rx + 3, ry: p.pelican.head.ry + 4, angle: p.pelican.head.angle }, 6), bboxOf(p.pelican.crest.slice(0, 3).map((f) => f.tip), 5)) },
  { id: 'upperBeak', code: '10', en: 'DREIECK', zh: '上喙 · 长三角', draw: geomUpperBeak, bbox: (p) => bboxOf(p.pelican.upperBeak.outline, 6) },
  { id: 'pouch', code: '11', en: 'HALBKREIS', zh: '喉囊 · 半圆', draw: geomPouch, bbox: (p) => { const a = p.pelican.pouch.base; const b = p.pelican.pouch.tip; const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2; const r = Math.hypot(b.x - a.x, b.y - a.y) / 2; return mergeBox(bboxOf(p.pelican.lowerBeak.outline, 6), { minX: Math.min(a.x, b.x) - 4, maxX: Math.max(a.x, b.x) + 4, minY: Math.min(a.y, b.y) - 8, maxY: my + r + 6 }); } },
  { id: 'tail', code: '12', en: 'FAECHER', zh: '尾羽 · 扇形', draw: geomTail, bbox: (p) => bboxOf(p.pelican.tailFeathers.flatMap((f) => [f.base, f.tip, f.control]), 9) },
  { id: 'wingNear', code: '13', en: 'FLAECHE', zh: '近侧飞羽', draw: (c, p) => geomWing(c, p.pelican.wings.near, false), bbox: (p) => bboxOf([...p.pelican.wings.near.covertsOutline, ...p.pelican.wings.near.primaries.flatMap((f) => [f.base, f.tip]), p.pelican.wings.near.hand], 8) },
  { id: 'wingFar', code: '14', en: 'FLAECHE', zh: '远侧飞羽', draw: (c, p) => geomWing(c, p.pelican.wings.far, true), bbox: (p) => bboxOf([...p.pelican.wings.far.covertsOutline, ...p.pelican.wings.far.primaries.flatMap((f) => [f.base, f.tip])], 8) },
  { id: 'legNear', code: '15', en: 'GELENK', zh: '近腿 · 反关节', draw: (c, p) => geomLeg(c, p, false), bbox: (p) => bboxOf([p.pelican.legs.near.hip, p.pelican.legs.near.hock, p.pelican.legs.near.ankle, ...p.pelican.legs.near.foot.outline], 8) },
  { id: 'legFar', code: '16', en: 'GELENK', zh: '远腿 · 反关节', draw: (c, p) => geomLeg(c, p, true), bbox: (p) => bboxOf([p.pelican.legs.far.hip, p.pelican.legs.far.hock, p.pelican.legs.far.ankle, ...p.pelican.legs.far.foot.outline], 8) },
  { id: 'crankNear', code: '17', en: 'KURBEL', zh: '近侧曲柄踏板', draw: (c, p) => geomCrank(c, p, false), bbox: (p) => bboxOf([p.bike.crank.near.armStart, p.bike.crank.near.armEnd], 28) },
  { id: 'crankFar', code: '18', en: 'KURBEL', zh: '远侧曲柄踏板', draw: (c, p) => geomCrank(c, p, true), bbox: (p) => bboxOf([p.bike.crank.far.armStart, p.bike.crank.far.armEnd], 28) },
];

const PART_INDEX = Object.fromEntries(PARTS.map((part, i) => [part.id, i]));

// 组合时的叠放顺序（由远到近，部件 id 对应上方槽位）。
const DRAW_ORDER = ['crankFar', 'legFar', 'rearWheel', 'frontWheel', 'frame', 'forkHandlebar', 'drive', 'saddle', 'crankNear', 'wingFar', 'tail', 'torso', 'neck', 'head', 'upperBeak', 'pouch', 'legNear', 'wingNear'];

// ---------------------------------------------------------------------------
// 拆解进度
// ---------------------------------------------------------------------------

const BAU_CUE = FILM_CUES.bauhaus.local;
export const DECOMP = Object.freeze({ start: BAU_CUE.start, breakEnd: BAU_CUE.breakEnd, snapStart: BAU_CUE.snap - 0.1, snap: BAU_CUE.snap });

/** 返回每个零件的拆解进度数组（0=原位，1=格位）；不在拆解窗口时返回 null。 */
export function decomposeProgress(local) {
  if (!(local > DECOMP.start && local < DECOMP.snap)) return null;
  const n = PARTS.length; const out = new Array(n);
  for (let i = 0; i < n; i += 1) {
    let p;
    if (local <= DECOMP.breakEnd) {
      const t0 = DECOMP.start + 0.34 * (i / (n - 1));
      p = easeInOutCubic(clamp((local - t0) / 0.44, 0, 1));
    } else if (local < DECOMP.snapStart) {
      p = 1;
    } else {
      p = 1 - easeInCubic(clamp((local - DECOMP.snapStart) / (DECOMP.snap - DECOMP.snapStart), 0, 1));
    }
    out[i] = p;
  }
  return out;
}

// 拆解网格出现：1.90 → 1.99 完全显现（恰在 local 2.0 开始拆解前就位），2.92 → 3.0 淡出。
export function gridAlpha(local) {
  const appear = clamp((local - 1.92) / 0.08, 0, 1);
  const gone = 1 - clamp((local - 2.92) / 0.08, 0, 1);
  return Math.min(appear, gone);
}

// 设计课比例辅助线：1.55 → 1.80 浮现，1.82 → 1.90 退场。
export function guideAlpha(local) {
  const appear = clamp((local - 1.55) / 0.25, 0, 1);
  const gone = 1 - clamp((local - 1.85) / 0.07, 0, 1);
  return Math.min(appear, gone);
}

// ---------------------------------------------------------------------------
// 入口
// ---------------------------------------------------------------------------

/** 按共享 pose 以包豪斯几何色块重绘鹈鹕 × 自行车；local 落入拆解窗口时按槽位平移零件。 */
export function drawBauhausHero(ctx, pose, local = 3) {
  if (!pose || !pose.pelican || !pose.bike) return;
  const progress = decomposeProgress(local);
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const id of DRAW_ORDER) {
    const slot = PART_INDEX[id];
    const part = PARTS[slot];
    const p = progress ? progress[slot] : 0;
    if (p <= 1e-5) {
      ctx.save(); part.draw(ctx, pose); ctx.restore();
      continue;
    }
    const bb = part.bbox(pose);
    const bcx = (bb.minX + bb.maxX) / 2; const bcy = (bb.minY + bb.maxY) / 2;
    const w = Math.max(1, bb.maxX - bb.minX); const h = Math.max(1, bb.maxY - bb.minY);
    const fit = Math.min(GRID.maxW / w, GRID.maxH / h, 1.45);
    const sc = lerp(1, fit, p);
    const cell = slotCell(slot);
    const tx = lerp(bcx, cell.cx, p); const ty = lerp(bcy, cell.cy, p);
    ctx.save();
    ctx.translate(tx, ty); ctx.scale(sc, sc); ctx.translate(-bcx, -bcy);
    part.draw(ctx, pose);
    ctx.restore();
  }
  ctx.restore();
}