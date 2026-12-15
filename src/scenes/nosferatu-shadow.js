/**
 * 版块 15 私有模块：墙面上的巨大黑色鹈鹕 × 自行车投影。
 *
 * 唯一的造型输入是共享 pose：车轮（轮圈/16 根辐条/花鼓）、车架管、前叉、车把、鞍座、
 * 牙盘飞轮链条、两侧曲柄踏板、躯干/颈/头/冠羽/上下喙/喉囊/尾羽/双翼覆羽与初级飞羽、
 * 反关节双腿（髋—飞节—踝）与蹼足，全部取自 pose，不写死角色坐标。
 * 相机参数 sx/sy/shear 把整个骨架投射成拉长的黑色剪影；在 local=0 与 6，w=0、zoom=1，
 * 变换退化为单位矩阵，保证与相邻版块分界线严丝合缝。
 */

import { TAU, leafOutline, sampleCatmullRom, sampleQuadratic } from '../kit/index.js';

const SHADOW = '#040708';

function polyPath(ctx, pts, closed) {
  if (!pts || pts.length === 0) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  if (closed) ctx.closePath();
}

function fillSmooth(ctx, pts, per) {
  if (!pts || pts.length < 3) return;
  const s = sampleCatmullRom(pts, per || 7, true);
  ctx.beginPath();
  polyPath(ctx, s, true);
  ctx.fill();
}

function fillSolid(ctx, pts) {
  if (!pts || pts.length < 3) return;
  ctx.beginPath();
  polyPath(ctx, pts, true);
  ctx.fill();
}

function strokePts(ctx, pts, width, closed) {
  if (!pts || pts.length < 2) return;
  ctx.beginPath();
  polyPath(ctx, pts, Boolean(closed));
  ctx.lineWidth = width;
  ctx.stroke();
}

function fillLeaf(ctx, feather, scale) {
  const leaf = leafOutline(feather.base, feather.control, feather.tip, feather.width * (scale || 1.15), 16, 0.4);
  fillSolid(ctx, leaf.polygon);
}

function fillCircle(ctx, c, r) {
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, TAU);
  ctx.fill();
}

function ring(ctx, c, r, w) {
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, TAU);
  ctx.lineWidth = w;
  ctx.stroke();
}

function drawWheel(ctx, wheel) {
  const c = wheel.center;
  const r = wheel.radius;
  // 外胎：粗环剪影
  ring(ctx, c, r - 7.5, 15);
  // 轮圈内缘细环
  ring(ctx, c, r - 24, 3.2);
  // 16 根随轮角旋转的辐条
  ctx.beginPath();
  for (const s of wheel.spokes) {
    ctx.moveTo(s.from.x, s.from.y);
    ctx.lineTo(s.to.x, s.to.y);
  }
  ctx.lineWidth = 2.0;
  ctx.stroke();
  // 花鼓
  fillCircle(ctx, c, 11.5);
  // 气门嘴
  fillCircle(ctx, wheel.valve, 3.1);
  // 辐条反光小点
  fillCircle(ctx, wheel.bead, 3.6);
}

function drawBike(ctx, pose) {
  const bike = pose.bike;
  const f = bike.frame;

  drawWheel(ctx, pose.wheels.rear);
  drawWheel(ctx, pose.wheels.front);

  // 车架管
  const tubes = [
    [f.topTube.rear, f.topTube.front, 11],
    [f.downTube.rear, f.downTube.front, 12.5],
    [f.seatTube.top, f.seatTube.bottom, 11],
    [f.headTube.top, f.headTube.bottom, 12.5],
    [f.chainStay.front, f.chainStay.rear, 8.5],
    [f.seatStay.front, f.seatStay.rear, 7.5],
  ];
  for (const t of tubes) strokePts(ctx, [t[0], t[1]], t[2], false);
  // 座管露出一截
  strokePts(ctx, [f.seatCluster, f.seatPostTop], 8, false);

  // 前叉
  const forkPts = sampleCatmullRom(f.fork.points, 3, false);
  strokePts(ctx, forkPts, 9.5, false);

  // 把立与车把
  strokePts(ctx, [f.stem.base, f.stem.clamp, f.stem.top], 9, false);
  strokePts(ctx, bike.handlebar.points, 9.5, false);
  strokePts(ctx, bike.handlebar.lever, 4.2, false);
  // 车铃
  fillCircle(ctx, bike.handlebar.bell, 7.4);
  strokePts(ctx, [bike.handlebar.bell, { x: bike.handlebar.bell.x - 2, y: bike.handlebar.bell.y + 8 }], 3, false);

  // 鞍座
  fillSmooth(ctx, bike.saddle.outline, 6);
  strokePts(ctx, [bike.saddle.railA, bike.saddle.railMid, bike.saddle.railB], 4, false);
  strokePts(ctx, [bike.saddle.clamp, bike.saddle.railMid], 5.5, false);

  // 传动：牙盘、飞轮、链条
  const cr = bike.chainring;
  const cog = bike.cog;
  // 牙盘（带齿外圈 + 挖空中心，evenodd）
  ctx.beginPath();
  const teeth = [];
  const ringR = cr.radius + 4;
  const teethN = cr.teeth;
  for (let i = 0; i < teethN; i += 1) {
    const a = cr.angle + (i / teethN) * TAU;
    const st = TAU / teethN;
    teeth.push({ x: cr.center.x + Math.cos(a - st * 0.33) * (ringR - 4.6), y: cr.center.y + Math.sin(a - st * 0.33) * (ringR - 4.6) });
    teeth.push({ x: cr.center.x + Math.cos(a - st * 0.16) * ringR, y: cr.center.y + Math.sin(a - st * 0.16) * ringR });
    teeth.push({ x: cr.center.x + Math.cos(a + st * 0.16) * ringR, y: cr.center.y + Math.sin(a + st * 0.16) * ringR });
    teeth.push({ x: cr.center.x + Math.cos(a + st * 0.33) * (ringR - 4.6), y: cr.center.y + Math.sin(a + st * 0.33) * (ringR - 4.6) });
  }
  polyPath(ctx, teeth, true);
  ctx.moveTo(cr.center.x + cr.radius - 11, cr.center.y);
  ctx.arc(cr.center.x, cr.center.y, cr.radius - 11, 0, TAU, true);
  ctx.fill('evenodd');
  // 牙盘蜘蛛爪
  for (let i = 0; i < 5; i += 1) {
    const a = cr.angle + (i / 5) * TAU;
    strokePts(ctx, [cr.center, { x: cr.center.x + Math.cos(a) * (cr.radius - 10), y: cr.center.y + Math.sin(a) * (cr.radius - 10) }], 3.4, false);
  }
  fillCircle(ctx, cr.center, 8.5);

  // 飞轮
  ctx.beginPath();
  const cogTeeth = [];
  const cogR = cog.radius + 3.2;
  for (let i = 0; i < cog.teeth; i += 1) {
    const a = cog.angle + (i / cog.teeth) * TAU;
    const st = TAU / cog.teeth;
    cogTeeth.push({ x: cog.center.x + Math.cos(a - st * 0.3) * (cogR - 2.4), y: cog.center.y + Math.sin(a - st * 0.3) * (cogR - 2.4) });
    cogTeeth.push({ x: cog.center.x + Math.cos(a) * cogR, y: cog.center.y + Math.sin(a) * cogR });
    cogTeeth.push({ x: cog.center.x + Math.cos(a + st * 0.3) * (cogR - 2.4), y: cog.center.y + Math.sin(a + st * 0.3) * (cogR - 2.4) });
  }
  polyPath(ctx, cogTeeth, true);
  ctx.moveTo(cog.center.x + 6, cog.center.y);
  ctx.arc(cog.center.x, cog.center.y, 6, 0, TAU, true);
  ctx.fill('evenodd');

  // 链条
  const loop = bike.chain.loop;
  strokePts(ctx, loop, 3.4, false);
  // 链节小凸点
  ctx.save();
  for (let i = 0; i < loop.length; i += 2) {
    fillCircle(ctx, loop[i], 1.8);
  }
  ctx.restore();

  // 曲柄与踏板（远侧、近侧都画成剪影）
  for (const crank of [bike.crank.far, bike.crank.near]) {
    strokePts(ctx, [crank.armStart, crank.armEnd], crank.tag === 'near' ? 11 : 9.5, false);
    fillCircle(ctx, crank.armStart, 7);
    fillCircle(ctx, crank.armEnd, 5);
    const p = crank.pedal;
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.center.x - p.halfWidth, p.center.y - p.halfThickness, p.halfWidth * 2, p.halfThickness * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPelican(ctx, pose, cam) {
  const p = pose.pelican;
  const w = cam.w;

  // 尾羽（5 枚）
  for (const f of p.tailFeathers) fillLeaf(ctx, f, 1.22);

  // 远侧翼
  for (const f of p.wings.far.primaries) fillLeaf(ctx, f, 1.18);
  fillSmooth(ctx, p.wings.far.covertsOutline, 6);

  // 躯干
  fillSmooth(ctx, p.torso.outline, 7);

  // 颈
  const neckPts = sampleCatmullRom(p.neck.outline, 4, true);
  fillSolid(ctx, neckPts);

  // 头
  ctx.save();
  ctx.translate(p.head.center.x, p.head.center.y);
  ctx.rotate(p.head.angle);
  ctx.beginPath();
  ctx.ellipse(0, 0, p.head.rx + 3, p.head.ry + 2, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // 冠羽
  for (const f of p.crest) fillLeaf(ctx, f, 1.26);

  // 喙（上喙、下喙、喉囊）
  fillSmooth(ctx, p.upperBeak.outline, 6);
  fillSmooth(ctx, p.lowerBeak.outline, 6);
  fillSmooth(ctx, p.pouch.outline, 8);

  // 尖喙延伸：拉长变形时沿上喙轴线再探出一根锋利尖刺，并加一枚下弯钩牙
  if (w > 0.015) {
    const base = p.upperBeak.upperBase || p.upperBeak.outline[0];
    const tip = p.upperBeak.tip;
    const dx = tip.x - base.x;
    const dy = tip.y - base.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    const L = 40 * w;
    ctx.beginPath();
    ctx.moveTo(tip.x - ux * 16 + px * 3.2, tip.y - uy * 16 + py * 3.2);
    ctx.lineTo(tip.x + ux * L, tip.y + uy * L);
    ctx.lineTo(tip.x - ux * 16 - px * 3.0, tip.y - uy * 16 - py * 3.0);
    ctx.closePath();
    ctx.fill();
    const hk = p.upperBeak.hookTip;
    ctx.beginPath();
    ctx.moveTo(hk.x - 8 * w, hk.y - 4 * w);
    ctx.lineTo(hk.x + 2 * w, hk.y + 22 * w);
    ctx.lineTo(hk.x + 10 * w, hk.y - 2 * w);
    ctx.closePath();
    ctx.fill();
  }

  // 远侧腿
  drawLegSilhouette(ctx, p.legs.far);

  // 近侧翼
  for (const f of p.wings.near.primaries) fillLeaf(ctx, f, 1.2);
  fillSmooth(ctx, p.wings.near.covertsOutline, 6);

  // 近侧腿
  drawLegSilhouette(ctx, p.legs.near);

  // 眼：剪影里透出的一点冷光（位置随 pose 眼位）
  const e = p.eyes.near;
  ctx.save();
  ctx.translate(e.center.x, e.center.y);
  ctx.rotate(-0.28);
  ctx.beginPath();
  ctx.moveTo(-14.5, 0.8);
  ctx.quadraticCurveTo(-2, -7.6, 13.5, -2.0);
  ctx.quadraticCurveTo(1.5, 6.4, -14.5, 0.8);
  ctx.closePath();
  ctx.fillStyle = '#e2dabc';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(1.8, -0.7, 3.9, 0, TAU);
  ctx.fillStyle = SHADOW;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(3.2, -1.8, 1.0, 0, TAU);
  ctx.fillStyle = 'rgba(248,241,214,0.9)';
  ctx.fill();
  ctx.restore();
}

function drawLegSilhouette(ctx, leg) {
  const hip = leg.hip;
  const hock = leg.hock;
  const ankle = leg.ankle;

  // 大腿：髋→飞节（带一点锥度）
  ctx.lineCap = 'round';
  strokePts(ctx, [hip, hock], 26, false);
  fillCircle(ctx, hip, 15);
  // 飞节
  fillCircle(ctx, hock, 12.5);
  // 跗跖：飞节→踝
  strokePts(ctx, [hock, ankle], 11.5, false);
  fillCircle(ctx, ankle, 6.8);

  // 蹼足
  const foot = leg.foot;
  fillSmooth(ctx, foot.outline, 6);
  for (const toe of foot.toes) {
    const pts = sampleQuadratic(toe.base, toe.mid, toe.tip, 7);
    strokePts(ctx, pts, 4.6, false);
    fillCircle(ctx, toe.tip, 3.4);
  }
  // 后蹬的小爪尖
  fillCircle(ctx, foot.heel, 3.2);
}

/**
 * 在舞台世界坐标 ctx 上绘制投影剪影：env.pose 已被舞台平移 -dx（直接绘制即居中于 500,842）。
 * cam 来自 cameraAt(local)。
 */
export function drawNosferatuShadow(ctx, pose, cam) {
  const sx = cam.sx;
  const sy = cam.sy;
  const shear = cam.shear;
  // 屏幕空间投影：x' = 500 + sx*(x-500) - shear*(y-842)；y' = 842 + sy*(y-842)
  const e = 500 - sx * 500 + shear * 842;
  const f = 842 - sy * 842;

  ctx.save();
  const tilt = cam.tilt || 0;
  if (tilt !== 0) {
    // 登阶俯仰：先绕屏幕锚点 (500,842) 旋转，再做拉长投影；轮底切于台阶坡面
    ctx.translate(500, 842);
    ctx.rotate(-tilt);
    ctx.translate(-500, -842);
  }
  ctx.transform(sx, 0, -shear, sy, e, f);
  ctx.fillStyle = SHADOW;
  ctx.strokeStyle = SHADOW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 先画一层略微扩张的暗影作“投影半影”（在剪影本体之后被覆盖，只在边缘留一点柔化）
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.translate(-3.5, 2.5);
  ctx.fillStyle = 'rgba(3,6,7,0.8)';
  ctx.strokeStyle = 'rgba(3,6,7,0.8)';
  drawBike(ctx, pose);
  drawPelicanCoreOnly(ctx, pose, cam);
  ctx.restore();

  ctx.fillStyle = SHADOW;
  ctx.strokeStyle = SHADOW;
  drawBike(ctx, pose);
  drawPelican(ctx, pose, cam);
  ctx.restore();
}

function drawPelicanCoreOnly(ctx, pose, cam) {
  // 半影层的核心块（不含眼与尖刺细节）
  const p = pose.pelican;
  for (const f of p.tailFeathers) fillLeaf(ctx, f, 1.22);
  fillSmooth(ctx, p.torso.outline, 6);
  fillSolid(ctx, sampleCatmullRom(p.neck.outline, 3, true));
  ctx.beginPath();
  ctx.ellipse(p.head.center.x, p.head.center.y, p.head.rx + 3, p.head.ry + 2, p.head.angle, 0, TAU);
  ctx.fill();
  fillSmooth(ctx, p.upperBeak.outline, 5);
  fillSmooth(ctx, p.pouch.outline, 6);
  drawLegSilhouette(ctx, p.legs.far);
  drawLegSilhouette(ctx, p.legs.near);
}
