/**
 * 版块 16 私有模块：示波器荧光光束线描版鹈鹕 × 自行车。
 *
 * 全部几何来自共享 pose（车轮/辐条/车架/前叉/车把/鞍座/传动/曲柄踏板/躯干/颈/头/冠羽/
 * 上下喙与喉囊/尾羽/双翼覆羽与初级飞羽/反关节双腿与蹼足）。每个点先经过 mapP 变换：
 * 常速时 mapP 为恒等映射（精确标准 pose）；转错旋钮时 mapP 为李萨如 + 旋转扭曲映射。
 */

import { TAU, clamp, leafOutline, sampleCatmullRom, sampleQuadratic } from '../kit/index.js';

const GREEN = '#39FF14';
const HOT = '#d9ffd2';

function circlePointList(c, r, n) {
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU;
    pts.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
  }
  return pts;
}

function ellipsePointList(c, rx, ry, rot, n) {
  const pts = [];
  const cr = Math.cos(rot || 0);
  const sr = Math.sin(rot || 0);
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU;
    const lx = Math.cos(a) * rx;
    const ly = Math.sin(a) * ry;
    pts.push({ x: c.x + lx * cr - ly * sr, y: c.y + lx * sr + ly * cr });
  }
  return pts;
}

/**
 * 生成当前 pose 的线描几何：返回 [{ pts, w }]，w 为相对线宽。
 * mapP 对每个原始 pose 点做映射（李萨如扭曲时是非线性映射）。
 */
export function buildScopeHero(pose, mapP) {
  const map = typeof mapP === 'function' ? mapP : (p) => p;
  const polys = [];
  const push = (pts, w) => polys.push({ pts, w });
  const mapList = (pts) => pts.map(map);
  const seg = (a, b, w) => push([map(a), map(b)], w);
  const polyline = (pts, w) => push(mapList(pts), w);
  const smoothClosed = (pts, w, per) => { const arr = sampleCatmullRom(mapList(pts), per || 3, true); arr.push(arr[0]); push(arr, w); };
  const smoothOpen = (pts, w, per) => push(sampleCatmullRom(mapList(pts), per || 3, false), w);
  const circle = (c, r, w, n) => { const arr = circlePointList(c, r, n || 28); arr.push(arr[0]); push(mapList(arr), w); };
  const ellipse = (c, rx, ry, rot, w, n) => { const arr = ellipsePointList(c, rx, ry, rot, n || 22); arr.push(arr[0]); push(mapList(arr), w); };
  const leaf = (f, scale, w) => {
    const lo = leafOutline(f.base, f.control, f.tip, f.width * scale, 9, 0.4);
    lo.polygon.push(lo.polygon[0]);
    push(mapList(lo.polygon), w);
  };

  const bike = pose.bike;

  // ---- 车轮：轮胎双线、轮圈、16 根辐条（随轮角）、花鼓
  for (const wheel of [pose.wheels.rear, pose.wheels.front]) {
    circle(wheel.center, wheel.radius - 5.5, 1.3, 36);
    circle(wheel.center, wheel.radius - 16, 0.72, 30);
    circle(wheel.center, wheel.rimRadius, 0.9, 30);
    for (const s of wheel.spokes) seg(s.from, s.to, 0.6);
    circle(wheel.center, wheel.hubRadius + 1.5, 0.9, 20);
    circle(wheel.center, wheel.hubRadius - 4, 0.55, 16);
    // 气门嘴
    seg({ x: wheel.center.x + (wheel.valve.x - wheel.center.x) * 0.82, y: wheel.center.y + (wheel.valve.y - wheel.center.y) * 0.82 }, wheel.valve, 0.6);
  }

  // ---- 车架
  const f = bike.frame;
  const tubes = [
    [f.topTube.rear, f.topTube.front, 1.35],
    [f.downTube.rear, f.downTube.front, 1.4],
    [f.seatTube.top, f.seatTube.bottom, 1.3],
    [f.headTube.top, f.headTube.bottom, 1.35],
    [f.chainStay.front, f.chainStay.rear, 1.05],
    [f.seatStay.front, f.seatStay.rear, 0.9],
    [f.seatCluster, f.seatPostTop, 0.95],
  ];
  for (const t of tubes) seg(t[0], t[1], t[2]);
  polyline(sampleCatmullRom(f.fork.points, 3, false), 1.12);
  polyline([f.stem.base, f.stem.clamp, f.stem.top], 1.05);
  polyline(bike.handlebar.points, 1.15);
  polyline(bike.handlebar.lever, 0.6);
  circle(bike.handlebar.bell, 7.4, 0.9, 16);
  circle(bike.handlebar.bell, 2.2, 0.6, 10);

  // ---- 鞍座
  smoothClosed(bike.saddle.outline, 1.05, 6);
  polyline([bike.saddle.railA, bike.saddle.railMid, bike.saddle.railB], 0.6);
  polyline([bike.saddle.clamp, bike.saddle.railMid], 0.7);

  // ---- 传动：牙盘、飞轮、链条、曲柄、踏板
  const cr = bike.chainring;
  circle(cr.center, cr.radius + 1.5, 1.1, 36);
  circle(cr.center, cr.radius - 10, 0.6, 28);
  for (let i = 0; i < 5; i += 1) {
    const a = cr.angle + (i / 5) * TAU;
    seg(cr.center, { x: cr.center.x + Math.cos(a) * (cr.radius - 9), y: cr.center.y + Math.sin(a) * (cr.radius - 9) }, 0.7);
  }
  circle(cr.center, 6.2, 0.8, 14);
  const cog = bike.cog;
  circle(cog.center, cog.radius + 1.5, 0.85, 26);
  circle(cog.center, cog.radius - 5.5, 0.55, 20);
  const chainPts = bike.chain.loop.slice(); chainPts.push(chainPts[0]);
  polyline(chainPts, 0.62);
  for (const crank of [bike.crank.far, bike.crank.near]) {
    seg(crank.armStart, crank.armEnd, 1.3);
    const p = crank.pedal;
    polyline([
      { x: p.center.x - p.halfWidth, y: p.center.y - p.halfThickness },
      { x: p.center.x + p.halfWidth, y: p.center.y - p.halfThickness },
      { x: p.center.x + p.halfWidth, y: p.center.y + p.halfThickness },
      { x: p.center.x - p.halfWidth, y: p.center.y + p.halfThickness },
      { x: p.center.x - p.halfWidth, y: p.center.y - p.halfThickness },
    ], 1.0);
    circle(crank.armStart, 5.2, 0.7, 12);
  }

  // ---- 鹈鹕
  const p = pose.pelican;
  for (const feather of p.tailFeathers) leaf(feather, 1.2, 0.9);
  for (const feather of p.wings.far.primaries) leaf(feather, 1.15, 0.78);
  smoothClosed(p.wings.far.covertsOutline, 0.86, 5);
  smoothClosed(p.torso.outline, 1.3, 6);
  smoothClosed(p.neck.outline, 1.12, 5);
  smoothOpen(p.neck.points, 0.55, 4);
  ellipse(p.head.center, p.head.rx + 1.5, p.head.ry + 1.0, p.head.angle, 1.15, 24);
  for (const feather of p.crest) leaf(feather, 1.25, 0.9);
  smoothClosed(p.upperBeak.outline, 1.22, 5);
  smoothOpen(p.upperBeak.ridge, 0.62, 5);
  smoothClosed(p.lowerBeak.outline, 0.95, 5);
  smoothClosed(p.pouch.outline, 1.12, 5);
  ellipse(p.beak.nostril, p.beak.nostril.rx, p.beak.nostril.ry, p.beak.nostril.angle, 0.65, 16);

  // 眼：外圈、虹膜、瞳孔、高光
  const eye = p.eyes.near;
  circle(eye.center, eye.radius, 0.95, 22);
  circle(eye.center, eye.irisRadius, 0.7, 18);
  circle(eye.center, eye.pupilRadius, 0.85, 12);
  circle(eye.glint, 1.6, 0.7, 8);
  circle(p.eyes.far.center, p.eyes.far.radius, 0.7, 16);

  // 双腿（远侧先画）与蹼足
  for (const leg of [p.legs.far, p.legs.near]) {
    seg(leg.hip, leg.hock, 1.9);
    seg(leg.hock, leg.ankle, 1.1);
    circle(leg.hip, 10, 0.8, 16);
    circle(leg.hock, 9.5, 1.0, 18);
    circle(leg.ankle, 6.2, 0.85, 14);
    smoothClosed(leg.foot.outline, 1.0, 5);
    for (const toe of leg.foot.toes) {
      polyline(sampleQuadratic(toe.base, toe.mid, toe.tip, 4), 0.62);
      circle(toe.tip, 2.4, 0.6, 8);
    }
  }

  // 近侧翼（覆羽在前、黑色初级飞羽在后）
  for (const feather of p.wings.near.primaries) leaf(feather, 1.18, 0.95);
  smoothClosed(p.wings.near.covertsOutline, 1.05, 5);

  return polys;
}

function bucketOf(w) {
  return w >= 1.15 ? 1 : 0;
}

function tracePolys(ctx, groups, bucket) {
  const list = groups[bucket];
  for (let i = 0; i < list.length; i += 1) {
    const pts = list[i].pts;
    if (pts.length < 2) continue;
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let j = 1; j < pts.length; j += 1) ctx.lineTo(pts[j].x, pts[j].y);
  }
}

function tracePolysList(ctx, list) {
  for (let i = 0; i < list.length; i += 1) {
    const pts = list[i].pts;
    if (pts.length < 2) continue;
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let j = 1; j < pts.length; j += 1) ctx.lineTo(pts[j].x, pts[j].y);
  }
}

const BASE_WIDTHS = [1.0, 1.55];

function groupsFromPolys(polys) {
  const groups = [[], []];
  for (const p of polys) groups[bucketOf(p.w)].push(p);
  return groups;
}

/**
 * 绘制示波器里的主角。
 * options: { alpha=1, trail=false, main=true, simple=false }
 */
export function drawScopeHero(ctx, pose, mapP, options = {}) {
  const { alpha = 1, trail = false, main = true, simple = false } = options;
  const polys = buildScopeHero(pose, mapP);
  const groups = groupsFromPolys(polys);
  const all = groups[0].concat(groups[1]);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (trail) {
    // 单次描边、单一路径的余辉残影
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    tracePolysList(ctx, all);
    ctx.strokeStyle = 'rgba(57,255,20,' + (0.62 * alpha).toFixed(3) + ')';
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.restore();
    return;
  }

  // 辉光层（叠加发光）：一条路径整体描边，控制大面宽笔画的次数
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glowPasses = simple
    ? [{ width: 3.3, color: 'rgba(57,255,20,0.12)' }]
    : [{ width: 4.4, color: 'rgba(57,255,20,0.075)' }];
  for (const pass of glowPasses) {
    ctx.beginPath();
    tracePolysList(ctx, all);
    ctx.strokeStyle = pass.color;
    ctx.lineWidth = pass.width;
    ctx.stroke();
  }
  ctx.restore();

  // 磷光管芯：两档线宽（粗结构/细线）的亮绿主线 + 一条近白热芯
  ctx.save();
  for (let b = 0; b < 2; b += 1) {
    ctx.beginPath();
    tracePolys(ctx, groups, b);
    ctx.strokeStyle = 'rgba(57,255,20,' + (0.98 * alpha).toFixed(3) + ')';
    ctx.lineWidth = BASE_WIDTHS[b] * (simple ? 1.08 : 1.0);
    ctx.stroke();
  }
  ctx.beginPath();
  tracePolysList(ctx, all);
  ctx.strokeStyle = 'rgba(214,255,204,' + (0.93 * alpha).toFixed(3) + ')';
  ctx.lineWidth = simple ? 0.56 : 0.46;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

/**
 * 通电余辉 / 电弧（仅 local≈0–0.85）：更亮的白绿热芯 + 从轮廓溢出的锯齿电弧。
 * pose 为当前（居中）姿态，mapP 为当前映射。
 */
export function drawScopeElectrify(ctx, pose, mapP, intensity, t, bounds) {
  if (!(intensity > 0.01)) return;
  const map = typeof mapP === 'function' ? mapP : (p) => p;
  const frame = Math.floor(t * 30);
  const flick = 0.55 + 0.45 * Math.abs(Math.sin(t * (34 + 11 * Math.sin(t * 5.3)) + 0.4));
  const e = intensity * flick;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 轮廓周围的电光晕
  const halo = ctx.createRadialGradient(500, 560, 60, 500, 560, 360);
  halo.addColorStop(0, 'rgba(57,255,20,' + (0.22 * e).toFixed(3) + ')');
  halo.addColorStop(0.55, 'rgba(57,255,20,' + (0.10 * e).toFixed(3) + ')');
  halo.addColorStop(1, 'rgba(57,255,20,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(bounds.cx - bounds.r, bounds.cy - bounds.r, bounds.r * 2, bounds.r * 2);

  // 更亮的白绿热芯
  const polys = buildScopeHero(pose, map);
  const groups = groupsFromPolys(polys);
  ctx.beginPath();
  tracePolysList(ctx, groups[0].concat(groups[1]));
  ctx.strokeStyle = 'rgba(225,255,220,' + (0.62 * e).toFixed(3) + ')';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 轮廓上的锯齿电弧
  const anchors = [];
  for (const src of [
    pose.pelican.torso.outline, pose.pelican.neck.outline, pose.pelican.pouch.outline,
    pose.pelican.upperBeak.outline, pose.pelican.head ? circlePointList(pose.pelican.head.center, 34, 16) : [],
    pose.pelican.wings.near.covertsOutline,
    pose.pelican.legs.near.foot.outline,
    circlePointList(pose.wheels.rear.center, pose.wheels.rear.radius, 20),
    circlePointList(pose.wheels.front.center, pose.wheels.front.radius, 20),
  ]) {
    for (let i = 0; i < src.length; i += 2) anchors.push(src[i]);
  }
  for (let i = 0; i < 22; i += 1) {
    const h1 = hashInt(frame, i * 7 + 1, 601);
    const h2 = hashInt(frame, i * 7 + 2, 601);
    const h3 = hashInt(frame, i * 7 + 3, 601);
    const h4 = hashInt(frame, i * 7 + 4, 601);
    const h5 = hashInt(frame, i * 7 + 5, 601);
    if (h1 < 0.18) continue;
    const anchor = anchors[Math.floor(h2 * anchors.length) % anchors.length];
    if (!anchor) continue;
    const start = map(anchor);
    let ang = Math.atan2(start.y - 560, start.x - 500) + (h3 - 0.5) * 1.5;
    let px = start.x;
    let py = start.y;
    const segs = 3 + Math.floor(h4 * 4);
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let s = 0; s < segs; s += 1) {
      const len = 11 + hashInt(frame, i * 7 + s * 3 + 11, 601) * 22;
      ang += (hashInt(frame, i * 7 + s * 3 + 12, 601) - 0.5) * 1.7;
      px += Math.cos(ang) * len;
      py += Math.sin(ang) * len;
      ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(140,255,140,' + (0.3 * e).toFixed(3) + ')';
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(238,255,235,' + (0.96 * e).toFixed(3) + ')';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (h5 > 0.55) {
      ctx.beginPath();
      ctx.arc(px, py, 1.8 + h5 * 1.6, 0, TAU);
      ctx.fillStyle = 'rgba(232,255,228,' + (0.8 * e).toFixed(3) + ')';
      ctx.fill();
    }
  }
  ctx.restore();
}

function hashInt(a, b, seed) {
  let h = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
