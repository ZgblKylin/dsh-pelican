/**
 * 版块 10 · 爪哇皮影戏：由共享 pose 关节/轮廓重绘的镂空牛皮鹈鹕与自行车。
 * 内部动画按 10fps 量化（含车轮相位），在 local 0/6 附近平滑混回连续 env.pose 保证过框接缝。
 * 竹制操纵杆、杆顶关节、杆底插座、木台孔位与敲击回响光环全部从 pose 派生，随居中主角同步前进。
 */

import {
  TAU, clamp, lerp, smoothstep, seededRandom, sampleCatmullRom, sampleArc, leafOutline, gearPoints,
  quadraticPoint, tracePolyline,
} from '../kit/index.js';
import { computePose, shiftPosePoints } from '../rig/index.js';
import {
  WY, gLine, leatherShape, pierce, pierceEllipse, leatherBand, jointRivet,
} from './wayang-art.js';

export const WAYANG_FPS = 10;

/** 量化内部时间并生成已平移 -dx 的姿势：local 0 与 6 精确等于连续 pose。 */
export function wayangPose(env) {
  const t = Number.isFinite(env.t) ? env.t : 59 + (Number.isFinite(env.local) ? env.local : 3);
  const local = Number.isFinite(env.local) ? env.local : 3;
  const dx = Number.isFinite(env.dx) ? env.dx : 0;
  const tq = Math.round(t * WAYANG_FPS) / WAYANG_FPS;
  const edge = Math.max(1 - smoothstep(0.06, 0.62, local), smoothstep(5.38, 5.94, local));
  if (edge >= 0.9995) return { pose: env.pose, te: t, quantized: false };
  const te = t + (tq - t) * (1 - edge);
  if (Math.abs(te - t) < 1e-9) return { pose: env.pose, te: t, quantized: false };
  if (env.rig && typeof env.rig.computePose === 'function') {
    const p = env.rig.computePose(te);
    env.rig.setPoseShiftX(-dx);
    return { pose: p, te, quantized: true };
  }
  const p = computePose(te);
  shiftPosePoints(p, -dx);
  return { pose: p, te, quantized: true };
}

function spiralPts(cx, cy, r0, r1, turns, rot = 0, dir = 1, n = 26) {
  const out = [];
  for (let i = 0; i <= n; i += 1) {
    const u = i / n;
    const a = rot + dir * u * turns * TAU;
    const r = lerp(r0, r1, u);
    out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return out;
}

function leatherGrad(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#40220f');
  g.addColorStop(0.5, '#2b1509');
  g.addColorStop(1, '#1a0c06');
  return g;
}

/* ------------------------------ 车轮 ------------------------------ */

function drawWheel(ctx, wheel, seedBase) {
  const c = wheel.center;
  const R = wheel.radius;
  // 皮圈：外环
  ctx.save();
  ctx.fillStyle = '#2a1409';
  ctx.beginPath();
  ctx.arc(c.x, c.y, R, 0, TAU);
  ctx.arc(c.x, c.y, R - 16, 0, TAU, true);
  ctx.fill('evenodd');
  ctx.restore();
  // 双金缘
  ctx.save();
  ctx.strokeStyle = WY.gold;
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = 'rgba(228,176,90,0.92)';
  ctx.beginPath();
  ctx.arc(c.x, c.y, R - 1.6, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,224,154,0.6)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(c.x, c.y, R - 5.2, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(228,176,90,0.8)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(c.x, c.y, R - 15.5, 0, TAU);
  ctx.stroke();
  ctx.restore();

  // 轮辋上的透光雕孔：随轮相（量化）转动
  const holes = 16;
  for (let i = 0; i < holes; i += 1) {
    const a = wheel.angle + (i * TAU) / holes + 0.19;
    pierceEllipse(ctx, c.x + Math.cos(a) * (R - 8.4), c.y + Math.sin(a) * (R - 8.4), 2.5, 4.3, a + Math.PI / 2, { alpha: 0.95 });
  }
  // 辐条：16 根细皮杆，偶数根带金珠
  for (let i = 0; i < wheel.spokes.length; i += 1) {
    const a = wheel.spokes[i].angle;
    const r0 = 23;
    const r1 = R - 17.5;
    const x0 = c.x + Math.cos(a) * r0;
    const y0 = c.y + Math.sin(a) * r0;
    const x1 = c.x + Math.cos(a) * r1;
    const y1 = c.y + Math.sin(a) * r1;
    const gold = i % 2 === 0;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = gold ? 'rgba(228,176,90,0.9)' : 'rgba(176,124,58,0.78)';
    ctx.lineWidth = gold ? 2.5 : 1.8;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.restore();
    if (gold) {
      pierce(ctx, c.x + Math.cos(a) * (r1 - 9), c.y + Math.sin(a) * (r1 - 9), 2.3, { alpha: 0.9 });
    }
  }
  // 花鼓：镂空圆章
  ctx.save();
  ctx.fillStyle = '#2a1409';
  ctx.beginPath();
  ctx.arc(c.x, c.y, 22, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = WY.goldHi;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(228,176,90,0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(c.x, c.y, 15.5, 0, TAU);
  ctx.stroke();
  ctx.restore();
  for (let i = 0; i < 6; i += 1) {
    const a = i * (TAU / 6) + 0.3;
    pierce(ctx, c.x + Math.cos(a) * 10.5, c.y + Math.sin(a) * 10.5, 2.2, { alpha: 0.9 });
  }
  pierce(ctx, c.x, c.y, 4.2, { alpha: 0.95 });
}

/* ------------------------------ 车架 ------------------------------ */

function tube(ctx, pts, w0, w1, opts = {}) {
  return leatherBand(ctx, pts, w0, w1, {
    fill: opts.fill || WY.leather, alpha: opts.alpha ?? 1, rim: opts.rim || WY.gold,
    rimW: opts.rimW ?? 1.8, rimAlpha: opts.rimAlpha ?? 0.76, smooth: pts.length > 2, perSegment: opts.perSegment ?? 6,
  });
}

function drawBike(ctx, pose) {
  const bike = pose.bike;
  const f = bike.frame;

  // 链条：两条金褐细链，带链节小孔
  const chain = bike.chain;
  for (const seg of [chain.top, chain.bottom]) {
    ctx.save();
    ctx.strokeStyle = 'rgba(208,154,76,0.72)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([5.5, 3.6]);
    ctx.beginPath();
    ctx.moveTo(seg.a.x, seg.a.y);
    ctx.lineTo(seg.b.x, seg.b.y);
    ctx.stroke();
    ctx.restore();
  }

  // 后下叉 / 后上叉
  tube(ctx, [f.bb, bike.rearHub], 8, 6, { rim: WY.goldDim });
  tube(ctx, [f.seatCluster, bike.rearHub], 7.4, 5.6, { rim: WY.goldDim });

  // 主三角
  tube(ctx, [f.seatCluster, f.topTubeFront], 10.5, 9.6);
  tube(ctx, [f.bb, f.downTubeFront], 12, 10.6);
  tube(ctx, [f.seatCluster, f.bb], 10, 9.4);
  tube(ctx, [f.headTop, f.headBottom], 11.4, 11);

  // 座管与座垫
  tube(ctx, [f.seatCluster, f.seatPostTop], 8, 7.4);
  leatherShape(ctx, bike.saddle.outline, { fill: leatherGrad(ctx, 350, 525, 500, 565), smooth: true, perSegment: 6, rim: WY.gold, rimW: 2.4 });
  gLine(ctx, [{ x: 470, y: 546 }, { x: 424, y: 543 }, { x: 384, y: 545 }], { color: WY.goldHi, width: 1.8, alpha: 0.65 });

  // 前叉
  tube(ctx, f.fork.points, 9.4, 5.8, { perSegment: 3 });
  // 把立与车把
  tube(ctx, [f.steerTop, f.stemClamp], 8.2, 7.6);
  tube(ctx, bike.handlebar.points, 8.8, 7.4, { perSegment: 5 });
  // 握把套
  ctx.save();
  ctx.fillStyle = '#3c1e0e';
  ctx.strokeStyle = WY.goldHi;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(bike.handlebar.gripEnd.x - 1, bike.handlebar.gripEnd.y + 1, 9.5, 6.5, 0.8, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  // 车铃
  jointRivet(ctx, bike.handlebar.bell.x, bike.handlebar.bell.y, 5.2, { fill: '#3c1e0e', rim: WY.goldHi });

  // 牙盘花轮
  const bb = f.bb;
  ctx.save();
  ctx.translate(bb.x, bb.y);
  ctx.rotate(pose.crankAngle);
  ctx.fillStyle = '#2c1609';
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = WY.goldHi;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  for (let i = 0; i < 8; i += 1) {
    const a = (i * TAU) / 8;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = 'rgba(255,231,170,0.88)';
    ctx.beginPath();
    ctx.ellipse(15, 0, 7.2, 3.2, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // 牙盘齿
  const gear = gearPoints(bb, 36, 36, 5.2, 0);
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#1f0f07';
  ctx.beginPath();
  tracePolyline(ctx, gear, true);
  ctx.fill();
  ctx.strokeStyle = 'rgba(228,176,90,0.8)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
  // 牙盘中心
  jointRivet(ctx, bb.x, bb.y, 7.2, { fill: '#2c1609', rim: WY.goldHi });

  // 远侧曲柄踏板
  tube(ctx, [f.bb, bike.crank.far.center], 7.4, 6.6, { fill: '#24120a', rim: WY.goldDim, alpha: 0.9 });
  leatherBand(ctx, [bike.crank.far.pedal.left, bike.crank.far.pedal.right], 9, 9, { fill: '#24120a', rim: WY.goldDim, rimW: 1.8, alpha: 0.92 });
  // 近侧曲柄踏板
  tube(ctx, [f.bb, bike.crank.near.center], 8.6, 7.6, { rim: WY.goldHi });
  leatherBand(ctx, [bike.crank.near.pedal.left, bike.crank.near.pedal.right], 11, 11, { fill: '#2f180b', rim: WY.goldHi, rimW: 2.2 });
  pierceEllipse(ctx, bike.crank.near.pedal.center.x, bike.crank.near.pedal.center.y, 7.4, 1.6, 0, { alpha: 0.85 });
  jointRivet(ctx, bike.crank.near.center.x, bike.crank.near.center.y, 5.2, { fill: '#2c1609', rim: WY.goldHi });
}

/* ------------------------------ 羽、身、头 ------------------------------ */

function featherShape(ctx, base, control, tip, width, opts = {}) {
  const ext = opts.extend ?? 1.18;
  const t2 = { x: base.x + (tip.x - base.x) * ext, y: base.y + (tip.y - base.y) * ext };
  const c2 = { x: control.x + (control.x - base.x) * (ext - 1) * 0.5, y: control.y + (control.y - base.y) * (ext - 1) * 0.5 };
  const leaf = leafOutline(base, c2, t2, width, 13, 0.28);
  leatherShape(ctx, leaf.polygon, {
    fill: opts.fill || leatherGrad(ctx, base.x - 30, base.y - 30, tip.x, tip.y), smooth: false,
    rim: opts.rim || WY.gold, rimW: opts.rimW ?? 2.2, rimAlpha: opts.rimAlpha ?? 0.82, alpha: opts.alpha ?? 1,
  });
  // 羽轴金线与透光孔
  gLine(ctx, [base, quadraticPoint(base, c2, t2, 0.5), quadraticPoint(base, c2, t2, 0.86)], {
    color: opts.spine || 'rgba(255,220,150,0.55)', width: 1.9, alpha: 0.9,
  });
  const mid = quadraticPoint(base, c2, t2, 0.56);
  const beside = quadraticPoint(base, c2, t2, 0.62);
  const ang = Math.atan2(beside.y - mid.y, beside.x - mid.x);
  if (opts.holes !== false) {
    pierceEllipse(ctx, mid.x, mid.y - 5, 4.6, 2.1, ang, { alpha: 0.85 });
    pierce(ctx, quadraticPoint(base, c2, t2, 0.3).x, quadraticPoint(base, c2, t2, 0.3).y, 2.1, { alpha: 0.78 });
  }
  return { leaf, tip: t2 };
}

function drawFarWing(ctx, pose) {
  const w = pose.pelican.wings.far;
  leatherShape(ctx, w.covertsOutline, { fill: 'rgba(34,17,9,0.86)', smooth: true, perSegment: 8, rim: WY.goldDim, rimW: 2, alpha: 0.9 });
  for (let i = 0; i < w.primaries.length; i += 1) {
    const f = w.primaries[i];
    featherShape(ctx, f.base, f.control, f.tip, f.width * 1.52, { extend: 1.12, alpha: 0.88, rim: WY.goldDim, spine: 'rgba(228,176,90,0.4)' });
  }
}

function drawTail(ctx, pose) {
  const tf = pose.pelican.tailFeathers;
  for (let i = 0; i < tf.length; i += 1) {
    const f = tf[i];
    featherShape(ctx, f.base, f.control, f.tip, f.width * 1.86, { extend: 1.3, holes: i % 2 === 0 });
  }
}

function drawTorso(ctx, pose) {
  const t = pose.pelican.torso;
  leatherShape(ctx, t.outline, {
    fill: leatherGrad(ctx, t.center.x - 70, t.center.y - 80, t.center.x + 50, t.center.y + 90),
    smooth: true, perSegment: 9, rim: WY.gold, rimW: 3.2, rimAlpha: 0.9,
  });
  // 胸腹的鎏金卷草：大螺旋与沿藤透光孔
  const sp = spiralPts(t.center.x - 4, t.center.y + 4, 42, 6, 1.55, -0.5, 1, 34);
  gLine(ctx, sp, { color: WY.gold, width: 3, alpha: 0.82, smooth: false });
  for (let i = 4; i < sp.length - 2; i += 4) {
    pierce(ctx, sp[i].x, sp[i].y, i % 8 === 0 ? 3.1 : 2.2, { alpha: 0.86 });
  }
  // 腹缘一圈叶形透光孔
  const u = { x: Math.cos(t.angle), y: Math.sin(t.angle) };
  const v = { x: -Math.sin(t.angle), y: Math.cos(t.angle) };
  for (let i = 0; i < 6; i += 1) {
    const uu = -64 + i * 25;
    const px = t.center.x + u.x * uu + v.x * 34;
    const py = t.center.y + u.y * uu + v.y * 34;
    pierceEllipse(ctx, px, py, 6.6, 2.7, t.angle - 0.25, { alpha: 0.8 });
  }
  for (let i = 0; i < 4; i += 1) {
    const uu = -50 + i * 32;
    pierce(ctx, t.center.x + u.x * uu + v.x * 20, t.center.y + u.y * uu + v.y * 20, 2.4, { alpha: 0.8 });
  }
  // 背脊一排加粗金线
  gLine(ctx, t.outline.slice(14).concat(t.outline.slice(0, 5)), { color: WY.goldHi, width: 2.2, alpha: 0.62 });
}

function drawNeck(ctx, pose) {
  const n = pose.pelican.neck;
  leatherShape(ctx, n.outline, { fill: '#2b1609', smooth: true, perSegment: 6, rim: WY.gold, rimW: 2.6, rimAlpha: 0.86 });
  // 颈部透光孔两点成列
  for (let i = 2; i < n.points.length - 1; i += 2) {
    const p = n.points[i];
    pierce(ctx, p.x - 3.5, p.y + 1, 2.3, { alpha: 0.8 });
    if (i % 4 === 0) pierce(ctx, p.x + 5.5, p.y + 1.5, 1.9, { alpha: 0.72 });
  }
  // 颈一侧金线
  gLine(ctx, n.left.slice(1, 16), { color: 'rgba(255,214,136,0.5)', width: 1.8, alpha: 0.75 });
}

function drawHead(ctx, pose) {
  const p = pose.pelican;
  const h = p.head;
  const hc = h.center;

  // 冠羽：四笔皮影翎毛
  for (let i = 0; i < p.crest.length; i += 1) {
    const c = p.crest[i];
    featherShape(ctx, c.base, c.control, c.tip, c.width * 1.55, { extend: 1.22, holes: i % 2 === 0, rimW: 2 });
  }

  // 后脑与头颅
  ctx.save();
  ctx.fillStyle = leatherGrad(ctx, hc.x - 30, hc.y - 30, hc.x + 28, hc.y + 30);
  ctx.strokeStyle = WY.gold;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(hc.x, hc.y, h.rx + 2.5, h.ry + 2.5, h.angle, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 玛库塔式尖冠（从 pose.head.top 生出）
  const tx = h.top.x;
  const ty = h.top.y;
  const crown = [
    { x: tx - 30, y: ty + 9 }, { x: tx - 38, y: ty - 12 }, { x: tx - 18, y: ty - 5 },
    { x: tx - 22, y: ty - 31 }, { x: tx - 5, y: ty - 16 }, { x: tx + 2, y: ty - 47 },
    { x: tx + 10, y: ty - 16 }, { x: tx + 28, y: ty - 31 }, { x: tx + 24, y: ty - 5 },
    { x: tx + 40, y: ty - 12 }, { x: tx + 31, y: ty + 9 }, { x: tx + 2, y: ty + 3 },
  ];
  leatherShape(ctx, crown, { fill: '#3d1f0e', smooth: true, perSegment: 4, rim: WY.goldHi, rimW: 2.8 });
  pierce(ctx, tx + 2, ty - 22, 3.6, { alpha: 0.95 });
  pierce(ctx, tx - 10, ty - 6, 2.4, { alpha: 0.85 });
  pierce(ctx, tx + 14, ty - 6, 2.4, { alpha: 0.85 });
  gLine(ctx, spiralPts(tx - 42, ty - 1, 9, 1.5, 1.2, 0.2, 1, 16), { color: WY.gold, width: 2.6, alpha: 0.9, smooth: false });
  gLine(ctx, spiralPts(tx + 45, ty - 1, 9, 1.5, 1.2, 2.2, -1, 16), { color: WY.gold, width: 2.6, alpha: 0.9, smooth: false });

  // 眼：皮影杏核透光孔 + 金线眼眶
  const ec = p.eyes.near.center;
  pierceEllipse(ctx, ec.x + 1, ec.y - 1, 11.6, 5.4, -0.18, { alpha: 0.98 });
  ctx.save();
  ctx.fillStyle = '#20100a';
  ctx.beginPath();
  ctx.ellipse(ec.x + 5.2, ec.y - 2.2, 2.5, 3.8, -0.18, 0, TAU);
  ctx.fill();
  ctx.restore();
  gLine(ctx, [{ x: ec.x - 13, y: ec.y - 1 }, { x: ec.x - 2, y: ec.y - 9 }, { x: ec.x + 11, y: ec.y - 8 }], { color: WY.goldHi, width: 2.8, alpha: 0.9 });
  gLine(ctx, [{ x: ec.x - 9, y: ec.y + 4.4 }, { x: ec.x + 2, y: ec.y + 6.6 }, { x: ec.x + 11, y: ec.y + 3.4 }], { color: WY.gold, width: 1.9, alpha: 0.82 });

  // 喉囊：大袋镂空卷草
  const pouch = p.pouch;
  const pg = ctx.createLinearGradient(pouch.base.x, pouch.base.y, pouch.bottom.x, pouch.bottom.y);
  pg.addColorStop(0, 'rgba(56,29,13,0.98)');
  pg.addColorStop(0.55, 'rgba(42,21,10,0.96)');
  pg.addColorStop(1, 'rgba(28,14,7,0.97)');
  leatherShape(ctx, pouch.outline, { fill: pg, smooth: true, perSegment: 9, rim: WY.gold, rimW: 3.2, rimAlpha: 0.92 });
  const pcx = (pouch.base.x + pouch.tip.x + pouch.bottom.x) / 3 + 5;
  const pcy = (pouch.base.y + pouch.tip.y + pouch.bottom.y) / 3 + 4;
  const psp = spiralPts(pcx, pcy, 40, 5, 1.7, 0.3, 1, 40);
  gLine(ctx, psp, { color: WY.goldHi, width: 3.1, alpha: 0.86, smooth: false });
  for (let i = 3; i < psp.length - 1; i += 3) {
    pierce(ctx, psp[i].x, psp[i].y, i % 6 === 0 ? 3.4 : 2.2, { alpha: 0.9 });
  }
  // 囊口一排小透光孔
  gLine(ctx, pouch.outline.slice(9, 13), { color: 'rgba(255,220,150,0.55)', width: 1.8, alpha: 0.8 });
  pierceEllipse(ctx, pcx + 6, pcy - 40, 8, 3, 0.12, { alpha: 0.78 });

  // 下喙
  leatherShape(ctx, p.lowerBeak.outline, { fill: '#2b1609', smooth: true, perSegment: 7, rim: WY.gold, rimW: 2.3, rimAlpha: 0.86 });
  // 上喙：长刃，尖而有钩
  leatherShape(ctx, p.upperBeak.outline, { fill: leatherGrad(ctx, p.beak.upperBase.x, p.beak.upperBase.y, p.beak.upperTip.x, p.beak.upperTip.y), smooth: true, perSegment: 8, rim: WY.goldHi, rimW: 3, rimAlpha: 0.95 });
  // 喙脊金线与一排渐小的透光孔
  gLine(ctx, p.upperBeak.ridge, { color: 'rgba(255,224,154,0.8)', width: 2.6, alpha: 0.9 });
  const ridge = sampleCatmullRom(p.upperBeak.ridge, 6, false);
  for (let i = 0; i < 6; i += 1) {
    const idx = Math.floor((ridge.length - 1) * (0.12 + i * 0.14));
    const q = ridge[idx];
    pierce(ctx, q.x, q.y + 6.6 - i * 0.35, 3.6 - i * 0.42, { alpha: 0.92 });
  }
  // 喙尖小钩的金色
  gLine(ctx, [p.upperBeak.tip, p.upperBeak.hookTip], { color: WY.goldHi, width: 3, alpha: 0.95, smooth: false });
  // 鼻孔
  pierceEllipse(ctx, p.beak.nostril.x + 1, p.beak.nostril.y + 1.4, 6.4, 1.9, 0.18, { alpha: 0.8 });
}

function drawNearWing(ctx, pose) {
  const w = pose.pelican.wings.near;
  leatherShape(ctx, w.covertsOutline, {
    fill: leatherGrad(ctx, w.shoulder.x - 10, w.shoulder.y, w.hand.x, w.hand.y + 20), smooth: true, perSegment: 8,
    rim: WY.gold, rimW: 2.8, rimAlpha: 0.88,
  });
  // 覆羽鳞纹金弧
  const s = w.covertsOutline;
  gLine(ctx, [s[1], s[4], s[7], s[10]], { color: WY.goldHi, width: 2.4, alpha: 0.72 });
  gLine(ctx, [s[2], s[5], s[8], s[11]], { color: WY.gold, width: 2, alpha: 0.62 });
  gLine(ctx, [s[3], s[6], s[9], s[12]], { color: WY.gold, width: 1.8, alpha: 0.5 });
  for (const k of [10, 12, 14, 16, 18]) {
    const p = s[k];
    const q = s[Math.min(s.length - 1, k - 9)];
    pierceEllipse(ctx, lerp(p.x, q.x, 0.35), lerp(p.y, q.y, 0.35), 5.4, 2.2, 0.55, { alpha: 0.82 });
  }
  // 初级飞羽
  for (let i = 0; i < w.primaries.length; i += 1) {
    const f = w.primaries[i];
    featherShape(ctx, f.base, f.control, f.tip, f.width * 1.5, { extend: 1.16 });
  }
  // 握把的爪
  jointRivet(ctx, w.hand.x + 1, w.hand.y + 2, 6, { fill: '#2b1609', rim: WY.goldHi });
  gLine(ctx, [{ x: w.hand.x - 4, y: w.hand.y + 1 }, { x: w.hand.x + 8, y: w.hand.y + 9 }, { x: w.hand.x + 15, y: w.hand.y + 15 }], { color: WY.gold, width: 3.4, alpha: 0.9 });
}

function drawLeg(ctx, leg, near) {
  const alpha = near ? 1 : 0.9;
  const rim = near ? WY.gold : WY.goldDim;
  const fill = near ? '#2c1609' : '#231109';
  leatherBand(ctx, [leg.hip, leg.hock], 23, 14, { fill, rim, rimW: 2.4, alpha });
  leatherBand(ctx, [leg.hock, leg.ankle], 14, 9, { fill, rim, rimW: 2.2, alpha });
  jointRivet(ctx, leg.hock.x, leg.hock.y, 10.4, { fill: '#3a1c0d', rim, alpha });
  jointRivet(ctx, leg.ankle.x, leg.ankle.y, 7.4, { fill: '#3a1c0d', rim, alpha });
  jointRivet(ctx, leg.hip.x, leg.hip.y, 9, { fill: '#3a1c0d', rim, alpha });
  // 蹼足
  leatherShape(ctx, leg.foot.outline, { fill, smooth: true, perSegment: 5, rim, rimW: 2.2, alpha });
  for (let i = 0; i < leg.foot.toes.length; i += 1) {
    const t = leg.foot.toes[i];
    gLine(ctx, [t.base, t.mid, t.tip], { color: 'rgba(255,218,142,0.62)', width: 1.8, alpha: 0.75 });
    pierce(ctx, t.mid.x, t.mid.y, 1.9, { alpha: 0.7 });
  }
  // 踝上金环
  gLine(ctx, [{ x: leg.ankle.x - 12, y: leg.ankle.y - 2 }, { x: leg.ankle.x, y: leg.ankle.y + 4 }, { x: leg.ankle.x + 12, y: leg.ankle.y - 2 }], { color: WY.goldHi, width: 2.4, alpha: 0.8 });
}

/* ------------------------------ 竹制操纵杆与木台孔位 ------------------------------ */

export function drawWayangRods(ctx, pose, te) {
  const anchorX = pose.anchor.x;
  const p = pose.pelican;
  const baseY = 926;
  const rods = [
    { top: { x: p.torso.center.x + 2, y: p.torso.center.y + 18 }, sx: anchorX - 74, phase: 0.0, bend: 8 },
    { top: { x: pose.bike.crank.near.pedal.center.x, y: pose.bike.crank.near.pedal.center.y + 4 }, sx: anchorX + 40, phase: 0.27, bend: -4 },
    { top: { x: pose.bike.crank.far.pedal.center.x, y: pose.bike.crank.far.pedal.center.y + 3 }, sx: anchorX + 128, phase: 0.51, bend: 5 },
    { top: { x: p.wings.near.hand.x + 1, y: p.wings.near.hand.y + 2 }, sx: anchorX + 214, phase: 0.75, bend: -6 },
  ];

  // 木台孔位（随主角同行的四个金箍插座 + 敲击回响光环）
  for (let i = 0; i < rods.length; i += 1) {
    const r = rods[i];
    const ph = (((te + r.phase * 0.5) % 0.5) + 0.5) % 0.5 / 0.5;
    // 光环先画（在台面上向后扩散）
    for (let k = 0; k < 2; k += 1) {
      const pp = (ph + k * 0.32) % 1;
      const rad = 10 + pp * 42;
      ctx.save();
      ctx.globalAlpha = (1 - pp) * (1 - pp) * 0.95 + 0.05;
      ctx.strokeStyle = k === 0 ? '#fff2c4' : WY.goldHi;
      ctx.lineWidth = 3.4 - pp * 1.6;
      ctx.beginPath();
      ctx.ellipse(r.sx, baseY + 4, rad, rad * 0.42, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    // 木台孔
    ctx.save();
    ctx.fillStyle = '#140a05';
    ctx.beginPath();
    ctx.ellipse(r.sx, baseY + 1, 11.5, 6.4, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = WY.goldHi;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(228,176,90,0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(r.sx, baseY + 1, 17.5, 9.6, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
    // 敲击时的亮斑与小星芒
    if (ph < 0.34) {
      const k = 1 - ph / 0.34;
      pierce(ctx, r.sx, baseY + 1, 4.6 * k + 1.2, { alpha: 0.95 * k });
      ctx.save();
      ctx.strokeStyle = 'rgba(255,240,190,' + (0.85 * k).toFixed(3) + ')';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (let q = 0; q < 4; q += 1) {
        const a = -Math.PI / 2 + (q - 1.5) * 0.5;
        ctx.beginPath();
        ctx.moveTo(r.sx + Math.cos(a) * 7, baseY + 1 + Math.sin(a) * 5);
        ctx.lineTo(r.sx + Math.cos(a) * (13 + 6 * k), baseY + 1 + Math.sin(a) * (9 + 5 * k));
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 竹杆本体
  for (let i = 0; i < rods.length; i += 1) {
    const r = rods[i];
    const top = r.top;
    const bottom = { x: r.sx, y: baseY - 1 };
    const mid = { x: (top.x + bottom.x) / 2 + r.bend, y: (top.y + bottom.y) / 2 };
    const pts = sampleCatmullRom([top, mid, bottom], 10, false);
    // 竹杆的暗边与竹青高光
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(38,20,8,0.92)';
    ctx.lineWidth = 8.4;
    ctx.beginPath();
    tracePolyline(ctx, pts, false);
    ctx.stroke();
    ctx.strokeStyle = '#d9a85b';
    ctx.lineWidth = 5.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,232,170,0.82)';
    ctx.lineWidth = 1.7;
    const hi = pts.map((q) => ({ x: q.x - 1.2, y: q.y }));
    ctx.beginPath();
    tracePolyline(ctx, hi, false);
    ctx.stroke();
    ctx.restore();

    // 竹节：沿杆等距的短横节
    const nodes = 4;
    for (let k = 1; k <= nodes; k += 1) {
      const idx = Math.round((pts.length - 1) * (k / (nodes + 1)));
      const a = pts[Math.max(0, idx - 1)];
      const b = pts[Math.min(pts.length - 1, idx + 1)];
      const tx = b.x - a.x;
      const ty = b.y - a.y;
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      ctx.save();
      ctx.strokeStyle = 'rgba(112,66,24,0.9)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[idx].x - nx * 4.4, pts[idx].y - ny * 4.4);
      ctx.lineTo(pts[idx].x + nx * 4.4, pts[idx].y + ny * 4.4);
      ctx.stroke();
      ctx.restore();
      // 竹节旁的小透光刻痕
      pierceEllipse(ctx, pts[idx].x, pts[idx].y, 1.9, 3.6, Math.atan2(ty, tx), { alpha: 0.75, color: '#fff1c4' });
    }

    // 杆顶关节：铜箍 + 系绳小圈
    jointRivet(ctx, top.x, top.y, 6.6, { fill: '#3a1c0d', rim: WY.goldHi });
    ctx.save();
    ctx.strokeStyle = 'rgba(255,224,154,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(top.x, top.y, 10.5, 0, TAU);
    ctx.stroke();
    ctx.restore();

    // 杆底插座：一截金色箍筒
    ctx.save();
    ctx.fillStyle = '#3a1c0d';
    ctx.strokeStyle = WY.goldHi;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(r.sx, baseY - 8, 8.6, 4.6, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    pierce(ctx, r.sx, baseY - 8, 2.2, { alpha: 0.9 });
  }
}

/* ------------------------------ 入口 ------------------------------ */

export function drawWayangHero(ctx, pose, te) {
  const p = pose.pelican;

  // 木台上的落影
  for (const wheel of [pose.bike.rearWheel, pose.bike.frontWheel]) {
    ctx.save();
    ctx.fillStyle = 'rgba(18,9,4,0.34)';
    ctx.beginPath();
    ctx.ellipse(wheel.contact.x, 846, 76, 9, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // 远侧腿与远翼
  drawLeg(ctx, p.legs.far, false);
  drawFarWing(ctx, pose);

  // 车轮
  drawWheel(ctx, pose.bike.rearWheel, 100);
  drawWheel(ctx, pose.bike.frontWheel, 140);

  // 车架
  drawBike(ctx, pose);

  // 尾羽、躯干、颈
  drawTail(ctx, pose);
  drawTorso(ctx, pose);
  drawNeck(ctx, pose);

  // 头、冠、眼、喙、喉囊
  drawHead(ctx, pose);

  // 近翼与近腿
  drawNearWing(ctx, pose);
  drawLeg(ctx, p.legs.near, true);
}
