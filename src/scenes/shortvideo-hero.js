/**
 * 版块 20 · 竖屏短视频：现代网红骑行鹈鹕 × 时尚公路车（明亮扁平矢量 / 微质感数字插画）。
 *
 * 严格基于共享 pose 的全部关节与轮廓重绘：长喙与喉囊、渐变墨镜、分层飞羽、尾羽、双腿 IK 与蹼足、
 * 双轮 16 根辐条、摔车级公路车架、前叉、弯把、牙盘/飞轮/链条/曲柄/踏板、水壶。
 * 为了让主角完整落在 9:16 竖屏（宽 562.5）内，整个人物以共享锚点 (500,842) 为轴整体缩放 0.70；
 * 锚点与边界时刻都保持标准居中，不引入任何边界漂移。
 */

import { TAU, clamp, lerp, leafOutline, sampleQuadratic, gearPoints, traceRoundedRect } from '../kit/index.js';

export const HERO_SCALE = 0.70;

const INK = '#16233f';
const OUTLINE_SOFT = '#243a5c';
const WHITE = '#fffdf6';
const SHADE1 = '#e4f0ff';
const SHADE2 = '#bdd8fa';
const TEAL = '#1ed9c4';
const TEAL_D = '#0a9aa8';
const CORAL = '#ff5a6e';
const CORAL_D = '#e53d5c';
const YELLOW = '#ffd166';

function addClosed(ctx, pts) {
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function fillPoly(ctx, pts, fill, stroke, lw = 3) {
  ctx.beginPath();
  addClosed(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function strokeTube(ctx, drawPath, width, color, opts = {}) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = opts.outline || INK;
  ctx.lineWidth = width + (opts.outlineW ?? 3.2);
  ctx.beginPath();
  drawPath(ctx);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  drawPath(ctx);
  ctx.stroke();
  if (opts.hi !== false) {
    ctx.strokeStyle = opts.hi || 'rgba(255,255,255,0.6)';
    ctx.lineWidth = Math.max(1, width * 0.26);
    ctx.beginPath();
    drawPath(ctx);
    ctx.stroke();
  }
  ctx.restore();
}

function feather(ctx, f, wScale, stops, opts = {}) {
  const out = leafOutline(f.base, f.control, f.tip, (f.width || 18) * wScale, 12, 0.32);
  const g = ctx.createLinearGradient(f.base.x, f.base.y, f.tip.x, f.tip.y);
  for (const [p, c] of stops) g.addColorStop(p, c);
  ctx.save();
  ctx.beginPath();
  addClosed(ctx, out.polygon);
  ctx.fillStyle = g;
  ctx.fill();
  // 羽轴高光
  const mid = sampleQuadratic(f.base, f.control, f.tip, 8);
  ctx.beginPath();
  ctx.moveTo(mid[0].x, mid[0].y);
  for (let i = 1; i < mid.length; i += 1) ctx.lineTo(mid[i].x, mid[i].y);
  ctx.strokeStyle = opts.shaft || 'rgba(70,108,160,0.42)';
  ctx.lineWidth = opts.shaftWidth || 1.4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  addClosed(ctx, out.polygon);
  ctx.strokeStyle = opts.outline || INK;
  ctx.lineWidth = opts.lineWidth || 2.6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function circle(ctx, x, y, r, fill, stroke, lw = 3) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

/* ------------------------------------------------------------------ */
/* 地面投影 / 速度线 / 小尘土                                            */
/* ------------------------------------------------------------------ */

function drawShadow(ctx, pose, state) {
  const ax = pose.anchor.x;
  const gy = pose.groundY;
  ctx.save();
  ctx.translate(ax + 6, gy + 4);
  ctx.scale(1, 0.18);
  const g = ctx.createRadialGradient(0, 0, 20, 0, 0, 250);
  g.addColorStop(0, 'rgba(14,26,52,0.5)');
  g.addColorStop(0.55, 'rgba(14,26,52,0.26)');
  g.addColorStop(1, 'rgba(14,26,52,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 250, 0, TAU);
  ctx.fill();
  ctx.restore();
  // 轮下接触小阴影
  for (const c of [pose.bike.rearWheel.contact, pose.bike.frontWheel.contact]) {
    ctx.save();
    ctx.translate(c.x * 0.70 + 500 * 0.30, gy + 1);
    ctx.scale(1, 0.2);
    ctx.fillStyle = 'rgba(14,26,52,0.4)';
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  // 尾后速度短线和两枚小羽毛
  const t = state.local;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i += 1) {
    const y = 606 + i * 36 - 8 * Math.sin(t * 1.7 + i);
    const x1 = 338 - i * 4 - ((t * 35 + i * 29) % 38);
    const len = 44 + (i % 3) * 18;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.72)' : 'rgba(31,217,196,0.72)';
    ctx.lineWidth = 4 - i * 0.35;
    ctx.beginPath();
    ctx.moveTo(x1 - len, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 车轮、车架、传动                                                     */
/* ------------------------------------------------------------------ */

function drawWheels(ctx, pose) {
  for (let wi = 0; wi < 2; wi += 1) {
    const w = wi === 0 ? pose.bike.rearWheel : pose.bike.frontWheel;
    const cx = w.center.x;
    const cy = w.center.y;
    const R = w.radius;
    ctx.save();
    ctx.translate(cx, cy);

    // 轮胎与胎侧高光
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(0, 0, R - 8.5, 0, TAU);
    ctx.strokeStyle = '#13233f';
    ctx.lineWidth = 17;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, R - 15.5, -2.5, -0.9);
    ctx.strokeStyle = 'rgba(64,98,150,0.75)';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 深框轮圈：青→白金属渐变
    const rimG = ctx.createLinearGradient(-R, -R, R, R);
    rimG.addColorStop(0, '#18c9c1');
    rimG.addColorStop(0.3, '#92f7ef');
    rimG.addColorStop(0.55, '#ffffff');
    rimG.addColorStop(0.78, '#6fd6ef');
    rimG.addColorStop(1, '#2b8fd8');
    ctx.beginPath();
    ctx.arc(0, 0, R - 16.5, 0, TAU);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 13.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, R - 16.5, 0, TAU);
    ctx.strokeStyle = rimG;
    ctx.lineWidth = 9.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, R - 23.5, 0, TAU);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 轮圈转动高光弧（随 wheel.angle）
    ctx.lineCap = 'round';
    const a0 = w.angle * 0.55 + wi * 1.2;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(0, 0, R - 16.5, a0, a0 + 0.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,90,110,0.9)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, R - 16.5, a0 + Math.PI, a0 + Math.PI + 0.22);
    ctx.stroke();

    // 16 根刀辐条（批量路径）：海军蓝底 + 青色强调
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < w.spokes.length; i += 1) {
      const s = w.spokes[i];
      ctx.moveTo(s.from.x - cx, s.from.y - cy);
      ctx.lineTo(s.to.x - cx, s.to.y - cy);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < w.spokes.length; i += 2) {
      const s = w.spokes[i];
      ctx.moveTo(s.from.x - cx + 0.4, s.from.y - cy);
      ctx.lineTo(s.to.x - cx, s.to.y - cy);
    }
    ctx.strokeStyle = '#e8f8ff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    for (let i = 1; i < w.spokes.length; i += 4) {
      const s = w.spokes[i];
      ctx.moveTo(s.from.x - cx, s.from.y - cy);
      ctx.lineTo(s.to.x - cx, s.to.y - cy);
    }
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // 气门嘴小色点
    circle(ctx, w.valve.x - cx, w.valve.y - cy, 3.2, CORAL, INK, 1.4);

    // 花鼓
    circle(ctx, 0, 0, 14.5, WHITE, INK, 3.4);
    const hub = ctx.createRadialGradient(-4, -5, 1, 0, 0, 13);
    hub.addColorStop(0, '#ffffff');
    hub.addColorStop(0.55, '#9defff');
    hub.addColorStop(1, '#2b9fd2');
    circle(ctx, 0, 0, 10.5, hub, null);
    circle(ctx, 0, 0, 4.2, INK, null);
    circle(ctx, 0, 0, 1.8, WHITE, null);

    ctx.restore();
  }
}

function drawCrankArm(ctx, pose, which) {
  const crank = which === 'far' ? pose.bike.crank.far : pose.bike.crank.near;
  const far = which === 'far';
  strokeTube(ctx, (c) => {
    c.moveTo(crank.armStart.x, crank.armStart.y);
    c.lineTo(crank.center.x, crank.center.y);
  }, far ? 7 : 8.4, far ? '#8fa4c4' : '#f3f8ff', { outlineW: 3, hi: far ? false : 'rgba(255,255,255,0.85)' });
  const pd = crank.pedal;
  ctx.save();
  ctx.translate(pd.center.x - pd.halfWidth, pd.center.y - pd.halfThickness);
  ctx.beginPath();
  traceRoundedRect(ctx, 0, 0, pd.width, pd.thickness, 3.5);
  ctx.fillStyle = far ? '#7f93b8' : '#203252';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.fillStyle = far ? 'rgba(200,220,250,0.5)' : CORAL;
  ctx.beginPath();
  traceRoundedRect(ctx, 4, 1.2, pd.width - 8, 2.2, 1.1);
  ctx.fill();
  ctx.restore();
  circle(ctx, crank.center.x, crank.center.y, far ? 4.2 : 5, far ? '#a5b6d1' : '#ffffff', INK, 1.8);
}

function drawFrame(ctx, pose) {
  const f = pose.bike.frame;
  const frameG = ctx.createLinearGradient(360, 500, 700, 840);
  frameG.addColorStop(0, '#ff8a5c');
  frameG.addColorStop(0.35, '#ff5d6b');
  frameG.addColorStop(0.72, '#f23f6e');
  frameG.addColorStop(1, '#ff7a8e');
  const frameOpts = { hi: 'rgba(255,245,235,0.72)' };

  // 后下叉 / 后上叉
  strokeTube(ctx, (c) => { c.moveTo(f.chainStay.rear.x, f.chainStay.rear.y); c.lineTo(f.chainStay.front.x, f.chainStay.front.y); }, 6.2, frameG, frameOpts);
  strokeTube(ctx, (c) => { c.moveTo(f.seatStay.rear.x, f.seatStay.rear.y); c.lineTo(f.seatStay.front.x, f.seatStay.front.y); }, 5.4, frameG, frameOpts);
  // 前叉（贝塞尔点列）
  strokeTube(ctx, (c) => {
    c.moveTo(f.fork.points[0].x, f.fork.points[0].y);
    for (let i = 1; i < f.fork.points.length; i += 1) c.lineTo(f.fork.points[i].x, f.fork.points[i].y);
  }, 7.2, frameG, frameOpts);
  // 主三角
  strokeTube(ctx, (c) => { c.moveTo(f.seatTube.bottom.x, f.seatTube.bottom.y); c.lineTo(f.seatTube.top.x, f.seatTube.top.y); }, 8.4, frameG, frameOpts);
  strokeTube(ctx, (c) => { c.moveTo(f.topTube.rear.x, f.topTube.rear.y); c.lineTo(f.topTube.front.x, f.topTube.front.y); }, 8.8, frameG, frameOpts);
  strokeTube(ctx, (c) => { c.moveTo(f.downTube.rear.x, f.downTube.rear.y); c.lineTo(f.downTube.front.x, f.downTube.front.y); }, 10.2, frameG, frameOpts);
  strokeTube(ctx, (c) => { c.moveTo(f.headTube.top.x, f.headTube.top.y); c.lineTo(f.headTube.bottom.x, f.headTube.bottom.y); }, 11.4, '#24436f', { hi: 'rgba(150,220,255,0.6)' });
  // 座杆、把立
  strokeTube(ctx, (c) => { c.moveTo(f.seatCluster.x, f.seatCluster.y); c.lineTo(f.seatPostTop.x, f.seatPostTop.y); }, 5.6, '#263d64', { hi: 'rgba(160,210,250,0.55)' });
  strokeTube(ctx, (c) => { c.moveTo(f.steerTop.x, f.steerTop.y); c.lineTo(f.stemClamp.x, f.stemClamp.y); }, 7, '#263d64', { hi: 'rgba(160,210,250,0.55)' });

  // 水壶：沿下管内侧放置
  const a = f.downTube.rear;
  const b = f.downTube.front;
  const dxu = b.x - a.x;
  const dyu = b.y - a.y;
  const len = Math.hypot(dxu, dyu) || 1;
  const ux = dxu / len;
  const uy = dyu / len;
  const mx = a.x + ux * len * 0.55 - uy * 17;
  const my = a.y + uy * len * 0.55 + ux * 17;
  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(Math.atan2(uy, ux));
  ctx.beginPath();
  traceRoundedRect(ctx, -34, -11, 68, 22, 7);
  ctx.fillStyle = WHITE;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  // 壶身色带与瓶盖
  ctx.save();
  ctx.beginPath();
  traceRoundedRect(ctx, -34, -11, 68, 22, 7);
  ctx.clip();
  ctx.fillStyle = TEAL;
  ctx.fillRect(-10, -12, 22, 24);
  ctx.fillStyle = CORAL;
  ctx.fillRect(23, -12, 12, 24);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillRect(-28, -8, 20, 3.4);
  ctx.restore();
  ctx.beginPath();
  traceRoundedRect(ctx, -34, -11, 68, 22, 7);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.restore();

  // 车架接点小圆钉
  for (const j of [f.bb, f.seatCluster, f.headTop, f.headBottom]) {
    circle(ctx, j.x, j.y, 4.4, '#fff7e6', INK, 2);
  }
  // 上管上的运动条纹
  ctx.save();
  const t1 = f.topTube.rear;
  const t2 = f.topTube.front;
  ctx.translate((t1.x + t2.x) / 2, (t1.y + t2.y) / 2);
  ctx.rotate(Math.atan2(t2.y - t1.y, t2.x - t1.x));
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * 15 - 5, -4.6);
    ctx.lineTo(i * 15 + 3, -4.6);
    ctx.lineTo(i * 15 + 9, 4.6);
    ctx.lineTo(i * 15 + 1, 4.6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSaddle(ctx, pose) {
  const s = pose.bike.saddle;
  ctx.beginPath();
  addClosed(ctx, s.outline);
  const g = ctx.createLinearGradient(s.tail.x, s.top.y, s.nose.x, s.underside.y);
  g.addColorStop(0, '#172846');
  g.addColorStop(0.6, '#253c62');
  g.addColorStop(1, '#101c36');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 鞍座亮边
  ctx.beginPath();
  ctx.moveTo(s.outline[0].x - 3, s.outline[0].y + 4);
  ctx.quadraticCurveTo(s.topBack.x + 10, s.topBack.y + 5, s.outline[7].x + 2, s.outline[7].y + 6);
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawHandlebar(ctx, pose) {
  const hb = pose.bike.handlebar;
  const pts = hb.points;
  const path = (c) => {
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) {
      const p = pts[i - 1];
      const q = pts[i];
      c.quadraticCurveTo((p.x + q.x) / 2, (p.y + q.y) / 2 - 2.5, q.x, q.y);
    }
    // 弯把下把
    const e = pts[pts.length - 1];
    c.bezierCurveTo(e.x + 14, e.y + 12, e.x + 6, e.y + 34, e.x - 12, e.y + 30);
    c.bezierCurveTo(e.x - 24, e.y + 27, e.x - 30, e.y + 12, e.x - 24, e.y + 2);
  };
  strokeTube(ctx, path, 5.6, '#e9f6ff', { outlineW: 3, hi: 'rgba(255,255,255,0.9)' });
  // 把带配色段
  ctx.save();
  ctx.strokeStyle = CORAL;
  ctx.lineWidth = 6.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hb.gripStart.x, hb.gripStart.y);
  ctx.lineTo(hb.gripEnd.x, hb.gripEnd.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(hb.gripStart.x, hb.gripStart.y - 1.4);
  ctx.lineTo(hb.gripEnd.x, hb.gripEnd.y - 1.4);
  ctx.stroke();
  ctx.restore();
  // 刹车柄
  const lv = hb.lever;
  ctx.beginPath();
  ctx.moveTo(lv[0].x, lv[0].y);
  ctx.quadraticCurveTo(lv[1].x, lv[1].y, lv[2].x, lv[2].y);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#b7cfee';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 车铃
  circle(ctx, hb.bell.x, hb.bell.y, 6, YELLOW, INK, 2.2);
  circle(ctx, hb.bell.x - 1.5, hb.bell.y - 1.4, 1.8, WHITE, null);
}

function drawDrivetrain(ctx, pose) {
  const bike = pose.bike;
  const chain = bike.chain;
  const ring = bike.chainring;
  const cog = bike.cog;
  // 链条
  ctx.save();
  ctx.beginPath();
  addClosed(ctx, chain.loop);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.beginPath();
  addClosed(ctx, chain.loop);
  ctx.strokeStyle = '#21385d';
  ctx.lineWidth = 3.2;
  ctx.setLineDash([5, 4]);
  ctx.lineDashOffset = -((chain.travel || 0) % 9);
  ctx.stroke();
  ctx.restore();

  // 牙盘
  ctx.save();
  const gear = gearPoints(ring.center, ring.radius + 2.6, 28, 4, ring.angle);
  ctx.beginPath();
  addClosed(ctx, gear);
  ctx.fillStyle = '#f7fbff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.stroke();
  circle(ctx, ring.center.x, ring.center.y, ring.radius - 7, '#24395c', INK, 2.4);
  circle(ctx, ring.center.x, ring.center.y, ring.radius - 14, '#f6fbff', INK, 2);
  // 五爪
  ctx.save();
  ctx.translate(ring.center.x, ring.center.y);
  ctx.rotate(ring.angle);
  for (let i = 0; i < 5; i += 1) {
    ctx.rotate(TAU / 5);
    ctx.fillStyle = CORAL;
    ctx.beginPath();
    ctx.ellipse(12, 0, 9, 3.2, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  circle(ctx, ring.center.x, ring.center.y, 4.8, YELLOW, INK, 1.8);
  ctx.restore();

  // 飞轮
  ctx.save();
  const cg = gearPoints(cog.center, cog.radius + 1.8, cog.teeth, 2.2, cog.angle);
  ctx.beginPath();
  addClosed(ctx, cg);
  ctx.fillStyle = '#e8f5ff';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  circle(ctx, cog.center.x, cog.center.y, cog.radius * 0.5, '#2a4269', INK, 1.8);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 双腿与蹼足                                                           */
/* ------------------------------------------------------------------ */

function drawLeg(ctx, leg, far, state) {
  const thigh = leg.segments.thigh;
  const shank = leg.segments.shank;
  // 大腿：白色羽腿
  strokeTube(ctx, (c) => { c.moveTo(thigh.from.x, thigh.from.y); c.lineTo(thigh.to.x, thigh.to.y); }, far ? 15 : 17,
    far ? SHADE2 : WHITE, { hi: far ? false : 'rgba(208,230,255,0.95)', outlineW: 3.2 });
  // 羽缘小扇贝
  if (!far) {
    ctx.save();
    ctx.strokeStyle = 'rgba(120,160,215,0.6)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i += 1) {
      const u = 0.45 + i * 0.25;
      const px = lerp(thigh.from.x, thigh.to.x, u) - 3;
      const py = lerp(thigh.from.y, thigh.to.y, u) + 4;
      ctx.beginPath();
      ctx.arc(px, py, 8, 0.2, 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }
  // 小腿：亮橙
  const legG = ctx.createLinearGradient(shank.from.x, shank.from.y, shank.to.x, shank.to.y);
  if (far) {
    legG.addColorStop(0, '#e3a24a');
    legG.addColorStop(1, '#c47e52');
  } else {
    legG.addColorStop(0, '#ffd166');
    legG.addColorStop(0.55, '#ffa94b');
    legG.addColorStop(1, '#ff7b55');
  }
  strokeTube(ctx, (c) => { c.moveTo(shank.from.x, shank.from.y); c.lineTo(shank.to.x, shank.to.y); }, far ? 9.6 : 11.2, legG,
    { hi: far ? 'rgba(255,240,210,0.35)' : 'rgba(255,248,214,0.8)', outlineW: 3.2 });

  // 蹼足
  const foot = leg.foot;
  const fg = ctx.createLinearGradient(foot.heel.x, foot.ankle.y, foot.toe.x, foot.sole.y);
  if (far) {
    fg.addColorStop(0, '#f0b759');
    fg.addColorStop(1, '#d58e55');
  } else {
    fg.addColorStop(0, '#ffe27a');
    fg.addColorStop(0.5, '#ffb649');
    fg.addColorStop(1, '#ff7a5a');
  }
  ctx.beginPath();
  addClosed(ctx, foot.outline);
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = far ? 3 : 3.3;
  ctx.lineJoin = 'round';
  ctx.stroke();
  if (!far) {
    ctx.save();
    ctx.strokeStyle = 'rgba(146,64,44,0.5)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (const toe of foot.toes) {
      ctx.beginPath();
      ctx.moveTo(toe.base.x, toe.base.y);
      ctx.quadraticCurveTo(toe.mid.x, toe.mid.y, toe.tip.x, toe.tip.y);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(foot.ankle.x - 3, foot.ankle.y + 9);
    ctx.quadraticCurveTo(foot.instep.x + 2, foot.instep.y + 6, foot.toe.x - 12, foot.toe.y - 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  // 飞节
  circle(ctx, leg.hock.x, leg.hock.y, far ? 7.6 : 8.8, far ? '#f0be69' : YELLOW, INK, far ? 2.6 : 3);
  if (!far) circle(ctx, leg.hock.x - 2.6, leg.hock.y - 2.8, 2.5, 'rgba(255,255,255,0.88)', null);
  // 踝
  circle(ctx, leg.ankle.x, leg.ankle.y, far ? 4.6 : 5.2, far ? '#f0c070' : '#ffd98a', INK, 2);
}

/* ------------------------------------------------------------------ */
/* 鹈鹕主体                                                             */
/* ------------------------------------------------------------------ */

function drawTail(ctx, pose) {
  const feathers = pose.pelican.tailFeathers;
  const pal = [
    ['#ffffff', '#d6edff', '#7fc9fa'],
    ['#fffdf6', '#c6e6ff', '#5fc3e8'],
    ['#ffffff', '#e3f3ff', '#94d9ff'],
    ['#fffdf6', '#c9e9ff', '#66c7f0'],
    ['#ffffff', '#d6edff', '#7fc9fa'],
  ];
  for (let i = 0; i < feathers.length; i += 1) {
    const p = pal[i % pal.length];
    feather(ctx, feathers[i], 1.52, [[0, p[0]], [0.55, p[1]], [1, p[2]]], { outline: INK, lineWidth: 2.8 });
  }
}

function drawWing(ctx, wing, far, state) {
  const prim = wing.primaries;
  const palNear = [
    ['#ffffff', '#d6e9ff', '#77c6f5'],
    ['#ffffff', '#cbe5ff', '#5bb5ed'],
    ['#fffdf6', '#dbeeff', '#8ed6fa'],
    ['#ffffff', '#cfe8ff', '#64bcef'],
    ['#ffffff', '#d6e9ff', '#77c6f5'],
  ];
  const palFar = [
    ['#e8f3ff', '#b8d6f7', '#6aa8dd'],
    ['#e1efff', '#a9caf0', '#5c9bd4'],
    ['#e8f3ff', '#b4d2f4', '#62a1d8'],
    ['#e1efff', '#abcaf1', '#5f9ed6'],
    ['#e8f3ff', '#b8d6f7', '#6aa8dd'],
  ];
  const pal = far ? palFar : palNear;
  for (let i = 0; i < prim.length; i += 1) {
    const p = pal[i % pal.length];
    feather(ctx, prim[i], 1.5, [[0, p[0]], [0.55, p[1]], [1, p[2]]], {
      outline: far ? OUTLINE_SOFT : INK,
      lineWidth: far ? 2.4 : 2.9,
      shaft: far ? 'rgba(60,96,150,0.3)' : 'rgba(60,106,170,0.48)',
    });
  }
  // 覆羽
  const coverts = wing.covertsOutline;
  ctx.save();
  ctx.beginPath();
  addClosed(ctx, coverts);
  const sh = wing.shoulder;
  const hd = wing.hand;
  const g = ctx.createLinearGradient(sh.x - 30, sh.y - 30, hd.x + 10, hd.y + 16);
  if (far) {
    g.addColorStop(0, '#e6f1ff');
    g.addColorStop(0.5, '#c2dcf8');
    g.addColorStop(1, '#9cc2ea');
  } else {
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, '#eef8ff');
    g.addColorStop(0.72, '#c9e0fb');
    g.addColorStop(1, '#aacbf2');
  }
  ctx.fillStyle = g;
  ctx.fill();

  // 鳞纹羽片
  ctx.save();
  ctx.clip();
  const ang = Math.atan2(hd.y - sh.y, hd.x - sh.x);
  const rel = (x, y) => ({ x: sh.x + Math.cos(ang) * x - Math.sin(ang) * y, y: sh.y + Math.sin(ang) * x + Math.cos(ang) * y });
  const rows = far ? 2 : 3;
  for (let pass = 0; pass < 2; pass += 1) {
    ctx.beginPath();
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        const lx = 18 + c * 24 + (r % 2) * 10 + (pass ? -0.7 : 0);
        const ly = -12 + r * 15 + (pass ? -1.5 : 0);
        const p = rel(lx, ly);
        const a0 = ang + 0.14;
        const a1 = ang + Math.PI - 0.14;
        ctx.moveTo(p.x + 12 * Math.cos(a0), p.y + 12 * Math.sin(a0));
        ctx.arc(p.x, p.y, 12, a0, a1);
      }
    }
    ctx.strokeStyle = pass ? 'rgba(255,255,255,0.72)' : 'rgba(110,148,205,0.42)';
    ctx.lineWidth = pass ? 1.4 : 2;
    ctx.stroke();
  }
  // 顶部柔光
  const p1 = rel(4, -46);
  const p2 = rel(100, 54);
  const hg = ctx.createLinearGradient(p1.x, p1.y, p2.x, p2.y);
  hg.addColorStop(0, 'rgba(255,255,255,0.5)');
  hg.addColorStop(0.55, 'rgba(255,255,255,0.05)');
  hg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(sh.x - 160, sh.y - 120, 340, 280);
  ctx.restore();

  ctx.beginPath();
  addClosed(ctx, coverts);
  ctx.strokeStyle = far ? OUTLINE_SOFT : INK;
  ctx.lineWidth = far ? 3 : 3.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 迎风前缘青色装饰线
  ctx.beginPath();
  ctx.moveTo(coverts[0].x, coverts[0].y);
  for (let i = 1; i <= 6; i += 1) ctx.lineTo(coverts[i].x, coverts[i].y);
  ctx.strokeStyle = far ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.85)';
  ctx.lineWidth = far ? 1.4 : 2;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  // 运动腕带（近翼）
  if (!far) {
    const w = wing.wrist;
    const h = wing.hand;
    const mx = lerp(w.x, h.x, 0.62);
    const my = lerp(w.y, h.y, 0.62);
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(Math.atan2(h.y - w.y, h.x - w.x));
    ctx.beginPath();
    traceRoundedRect(ctx, -8, -18, 16, 36, 5);
    ctx.fillStyle = CORAL;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(-5.5, -13, 4, 26);
    ctx.restore();
  }
  // 翼关节
  for (const [j, rr] of [[wing.shoulder, 5.8], [wing.elbow, 4.6], [wing.wrist, 5]]) {
    circle(ctx, j.x, j.y, rr, far ? SHADE2 : '#ffffff', far ? OUTLINE_SOFT : INK, far ? 1.8 : 2.2);
  }
}

function drawTorso(ctx, pose) {
  const t = pose.pelican.torso;
  ctx.save();
  ctx.beginPath();
  addClosed(ctx, t.outline);
  const g = ctx.createLinearGradient(t.back.x + 10, t.back.y - 20, t.belly.x + 40, t.belly.y + 40);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.28, '#f4fbff');
  g.addColorStop(0.6, '#dbeaff');
  g.addColorStop(0.85, '#bcd6f7');
  g.addColorStop(1, '#a6c6ef');
  ctx.fillStyle = g;
  ctx.fill();

  ctx.save();
  ctx.clip();
  // 腹部冷阴影
  const bg = ctx.createLinearGradient(t.center.x + 30, t.center.y, t.center.x + 60, t.belly.y + 20);
  bg.addColorStop(0, 'rgba(120,160,220,0)');
  bg.addColorStop(1, 'rgba(110,150,215,0.34)');
  ctx.fillStyle = bg;
  ctx.fillRect(t.center.x - 180, t.center.y - 40, 360, 200);
  // 头颈投影
  ctx.beginPath();
  ctx.ellipse(t.chest.x - 10, t.chest.y + 26, 44, 26, 0.5, 0, TAU);
  ctx.fillStyle = 'rgba(130,166,220,0.22)';
  ctx.fill();

  ctx.save();
  ctx.translate(t.center.x, t.center.y);
  ctx.rotate(t.angle);
  // 运动衫色带：青绿 + 奶白两道，斜跨躯干（只在身体轮廓内可见）
  ctx.save();
  ctx.rotate(0.34);
  ctx.fillStyle = 'rgba(30,217,196,0.9)';
  ctx.fillRect(-140, -58, 280, 15);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-140, -40, 280, 4.2);
  ctx.fillStyle = 'rgba(255,95,110,0.9)';
  ctx.fillRect(-140, -33, 280, 3.2);
  ctx.restore();
  // 羽毛鳞纹（批量两遍）
  for (let pass = 0; pass < 2; pass += 1) {
    ctx.beginPath();
    for (let row = 0; row < 3; row += 1) {
      for (let i = -4; i <= 4; i += 1) {
        const fx = i * 27 + (row % 2) * 13.5 - 20;
        const fy = 14 + row * 19;
        if ((row === 2 && (i < -1 || i > 2)) || (row === 1 && (i < -3 || i > 3))) continue;
        const rad = pass === 0 ? 14.5 : 14;
        const a0 = pass === 0 ? Math.PI * 0.12 : Math.PI * 0.15;
        const a1 = pass === 0 ? Math.PI * 0.86 : Math.PI * 0.83;
        const cy2 = pass === 0 ? fy : fy - 1.2;
        ctx.moveTo(fx + rad * Math.cos(a0), cy2 + rad * Math.sin(a0));
        ctx.arc(fx, cy2, rad, a0, a1);
      }
    }
    ctx.strokeStyle = pass === 0 ? 'rgba(110,148,206,0.38)' : 'rgba(255,255,255,0.8)';
    ctx.lineWidth = pass === 0 ? 2.2 : 1.5;
    ctx.stroke();
  }
  // 号码布「20」
  ctx.save();
  ctx.translate(-76, 22);
  ctx.rotate(-0.14);
  ctx.beginPath();
  traceRoundedRect(ctx, -20, -19, 40, 34, 6);
  ctx.fillStyle = '#fffdf6';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.fillStyle = CORAL;
  ctx.font = '900 21px "Helvetica Neue",Arial,sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('20', 0, 0.5);
  ctx.restore();
  ctx.restore();
  ctx.restore();

  // 外轮廓
  ctx.beginPath();
  addClosed(ctx, t.outline);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.4;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 后背上缘暖白轮廓光
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(t.outline[0].x, t.outline[0].y + 3);
  for (let i = 1; i <= 5; i += 1) ctx.lineTo(t.outline[i].x, t.outline[i].y + 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawNeck(ctx, pose) {
  const n = pose.pelican.neck;
  ctx.save();
  ctx.beginPath();
  addClosed(ctx, n.outline);
  const g = ctx.createLinearGradient(n.base.x - 20, n.base.y, n.head.x + 10, n.head.y);
  g.addColorStop(0, '#f4faff');
  g.addColorStop(0.35, '#ffffff');
  g.addColorStop(0.72, '#e1efff');
  g.addColorStop(1, '#c1daf8');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let pass = 0; pass < 2; pass += 1) {
    ctx.beginPath();
    for (const i of [4, 6, 8, 10, 12]) {
      const l = n.left[i];
      const r = n.right[i];
      const c = n.points[i];
      const x1 = lerp(l.x, c.x, 0.25) - (pass ? 0.5 : 0);
      const y1 = lerp(l.y, c.y, 0.25) - (pass ? 1.5 : 0);
      const x2 = lerp(r.x, c.x, 0.25) - (pass ? 0.5 : 0);
      const y2 = lerp(r.y, c.y, 0.25) - (pass ? 1.5 : 0);
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(c.x, c.y + (pass ? 4.4 : 6), x2, y2);
    }
    ctx.strokeStyle = pass ? 'rgba(255,255,255,0.85)' : 'rgba(120,152,205,0.4)';
    ctx.lineWidth = pass ? 1.3 : 1.8;
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  addClosed(ctx, n.outline);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawCrest(ctx, pose) {
  const crest = pose.pelican.crest;
  const pal = [
    ['#ffe17a', '#ffb347', '#ff7a55'],
    ['#ffd96e', '#ff9f43', '#ff5d61'],
    ['#ffe88e', '#ffb84d', '#ff7058'],
    ['#ffe17a', '#ffad45', '#ff6666'],
  ];
  for (let i = 0; i < crest.length; i += 1) {
    const p = pal[i % pal.length];
    feather(ctx, crest[i], 1.55, [[0, p[0]], [0.6, p[1]], [1, p[2]]], { outline: INK, lineWidth: 2.8 });
  }
}

function drawHead(ctx, pose, state) {
  const h = pose.pelican.head;
  ctx.save();
  // 腮红
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(h.center.x, h.center.y, h.rx + 3, h.ry + 3, h.angle, 0, TAU);
  ctx.clip();
  const blush = ctx.createRadialGradient(h.center.x + 2, h.center.y + 16, 2, h.center.x + 2, h.center.y + 16, 30);
  blush.addColorStop(0, 'rgba(255,150,140,0.35)');
  blush.addColorStop(1, 'rgba(255,150,140,0)');
  ctx.fillStyle = blush;
  ctx.fillRect(h.center.x - 50, h.center.y - 30, 100, 90);
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(h.center.x, h.center.y, h.rx + 3, h.ry + 3, h.angle, 0, TAU);
  const g = ctx.createLinearGradient(h.center.x - 34, h.center.y - 30, h.center.x + 30, h.center.y + 30);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.5, '#f5fbff');
  g.addColorStop(0.82, '#d9ebff');
  g.addColorStop(1, '#b9d6f7');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

function drawBeak(ctx, pose, state) {
  const pel = pose.pelican;
  const pouch = pel.pouch;
  const lower = pel.lowerBeak;
  const upper = pel.upperBeak;
  ctx.save();
  // 喉囊
  ctx.save();
  ctx.beginPath();
  addClosed(ctx, pouch.outline);
  const pg = ctx.createLinearGradient(pouch.base.x, pouch.base.y - 4, pouch.bottom.x + 20, pouch.bottom.y + 12);
  pg.addColorStop(0, '#ffc35c');
  pg.addColorStop(0.3, '#ff9a58');
  pg.addColorStop(0.62, '#ff7466');
  pg.addColorStop(0.85, '#ff5c86');
  pg.addColorStop(1, '#f04996');
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // 高光
  const gloss = ctx.createRadialGradient(pouch.base.x + 36, pouch.bottom.y - 62, 4, pouch.base.x + 36, pouch.bottom.y - 62, 70);
  gloss.addColorStop(0, 'rgba(255,250,225,0.7)');
  gloss.addColorStop(0.55, 'rgba(255,225,220,0.18)');
  gloss.addColorStop(1, 'rgba(255,225,220,0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(pouch.base.x - 10, pouch.base.y - 20, 190, 140);
  // 囊底暖暗部
  const sh = ctx.createLinearGradient(0, pouch.bottom.y - 50, 0, pouch.bottom.y + 8);
  sh.addColorStop(0, 'rgba(180,50,110,0)');
  sh.addColorStop(1, 'rgba(180,50,110,0.32)');
  ctx.fillStyle = sh;
  ctx.fillRect(pouch.base.x - 10, pouch.bottom.y - 52, 200, 64);
  // 喉囊纹
  ctx.strokeStyle = 'rgba(255,236,210,0.55)';
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  for (let i = 0; i < 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(pouch.base.x + 20 + i * 3, pouch.base.y + 24 + i * 10);
    ctx.quadraticCurveTo(pouch.bottom.x - 14 - i * 10, pouch.bottom.y - 14 + i * 2, pouch.tip.x - 18 - i * 3, pouch.tip.y + 20 + i * 9);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(pouch.base.x + 46, pouch.base.y + 48, 17, 6, 0.55, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  addClosed(ctx, pouch.outline);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // 下喙
  ctx.beginPath();
  addClosed(ctx, lower.outline);
  const lg = ctx.createLinearGradient(lower.outline[0].x, lower.outline[0].y, lower.tip.x, lower.tip.y);
  lg.addColorStop(0, '#ffe485');
  lg.addColorStop(0.5, '#ffbe54');
  lg.addColorStop(1, '#ff8a58');
  ctx.fillStyle = lg;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // 上喙
  ctx.beginPath();
  addClosed(ctx, upper.outline);
  const ug = ctx.createLinearGradient(upper.outline[0].x, upper.outline[0].y - 14, upper.tip.x, upper.hookTip.y);
  ug.addColorStop(0, '#fffbd2');
  ug.addColorStop(0.22, '#ffe47e');
  ug.addColorStop(0.52, '#ffc14e');
  ug.addColorStop(0.8, '#ff9950');
  ug.addColorStop(1, '#ff735c');
  ctx.fillStyle = ug;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const sh2 = ctx.createLinearGradient(0, upper.outline[0].y, 0, upper.hookTip.y);
  sh2.addColorStop(0, 'rgba(255,255,255,0.42)');
  sh2.addColorStop(0.34, 'rgba(255,255,255,0)');
  sh2.addColorStop(1, 'rgba(190,60,60,0.24)');
  ctx.fillStyle = sh2;
  ctx.fillRect(660, 250, 230, 110);
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 喙脊高光
  const ridge = upper.ridge;
  ctx.beginPath();
  ctx.moveTo(ridge[0].x + 4, ridge[0].y + 4.6);
  for (let i = 1; i < ridge.length; i += 1) ctx.lineTo(ridge[i].x, ridge[i].y + 1.8);
  ctx.strokeStyle = 'rgba(255,255,246,0.95)';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.stroke();
  // 鼻孔
  const n = pel.beak.nostril;
  ctx.beginPath();
  ctx.ellipse(n.x, n.y, n.rx, n.ry, n.angle, 0, TAU);
  ctx.fillStyle = 'rgba(150,66,44,0.6)';
  ctx.fill();
  ctx.restore();
}

function drawSunglasses(ctx, pose) {
  const h = pose.pelican.head.center;
  ctx.save();
  // 镜腿
  ctx.beginPath();
  ctx.moveTo(h.x - 15, h.y - 8);
  ctx.quadraticCurveTo(h.x - 26, h.y - 6, h.x - 38, h.y - 1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // 运动包覆式镜片
  const lens = (c) => {
    c.moveTo(h.x - 15, h.y - 7.5);
    c.quadraticCurveTo(h.x + 1, h.y - 15, h.x + 19, h.y - 14);
    c.quadraticCurveTo(h.x + 33, h.y - 12, h.x + 37, h.y - 1);
    c.quadraticCurveTo(h.x + 34, h.y + 9, h.x + 19, h.y + 9);
    c.quadraticCurveTo(h.x + 6, h.y + 9, h.x + 1, h.y + 3);
    c.quadraticCurveTo(h.x - 6, h.y + 3, h.x - 15, h.y + 4);
    c.quadraticCurveTo(h.x - 20, h.y - 1, h.x - 15, h.y - 7.5);
    c.closePath();
  };
  ctx.beginPath();
  lens(ctx);
  const g = ctx.createLinearGradient(h.x - 14, h.y - 14, h.x + 30, h.y + 10);
  g.addColorStop(0, '#102a53');
  g.addColorStop(0.45, '#1c4a86');
  g.addColorStop(0.75, '#0f2c60');
  g.addColorStop(1, '#0b1d44');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // 霓虹反光斜条
  ctx.fillStyle = 'rgba(70,238,255,0.82)';
  ctx.beginPath();
  ctx.moveTo(h.x - 8, h.y + 7);
  ctx.lineTo(h.x + 0, h.y - 15);
  ctx.lineTo(h.x + 8, h.y - 15);
  ctx.lineTo(h.x + 0, h.y + 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.moveTo(h.x + 9, h.y - 14);
  ctx.lineTo(h.x + 15, h.y - 14);
  ctx.lineTo(h.x + 12, h.y - 4);
  ctx.lineTo(h.x + 7, h.y - 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,95,110,0.75)';
  ctx.beginPath();
  ctx.moveTo(h.x + 22, h.y + 9);
  ctx.lineTo(h.x + 28, h.y - 9);
  ctx.lineTo(h.x + 31, h.y - 5);
  ctx.lineTo(h.x + 25, h.y + 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // 镜框
  ctx.beginPath();
  lens(ctx);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 上框青色高光
  ctx.beginPath();
  ctx.moveTo(h.x - 13, h.y - 8);
  ctx.quadraticCurveTo(h.x + 2, h.y - 15, h.x + 19, h.y - 14);
  ctx.quadraticCurveTo(h.x + 29, h.y - 12.6, h.x + 35, h.y - 3);
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.stroke();
  // 镜片星芒
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  const sx = h.x + 24;
  const sy = h.y - 6;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 6);
  ctx.quadraticCurveTo(sx + 0.8, sy - 0.8, sx + 6, sy);
  ctx.quadraticCurveTo(sx + 0.8, sy + 0.8, sx, sy + 6);
  ctx.quadraticCurveTo(sx - 0.8, sy + 0.8, sx - 6, sy);
  ctx.quadraticCurveTo(sx - 0.8, sy - 0.8, sx, sy - 6);
  ctx.fill();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 入口                                                                 */
/* ------------------------------------------------------------------ */

export function drawShortvideoHero(ctx, pose, state) {
  const pel = pose.pelican;
  drawShadow(ctx, pose, state);
  ctx.save();
  ctx.translate(pose.anchor.x, pose.groundY);
  ctx.scale(HERO_SCALE, HERO_SCALE);
  ctx.translate(-pose.anchor.x, -pose.groundY);

  drawCrankArm(ctx, pose, 'far');
  drawLeg(ctx, pel.legs.far, true, state);
  drawWheels(ctx, pose);
  drawFrame(ctx, pose);
  drawSaddle(ctx, pose);
  drawHandlebar(ctx, pose);
  drawDrivetrain(ctx, pose);
  drawCrankArm(ctx, pose, 'near');
  drawLeg(ctx, pel.legs.near, false, state);

  drawTail(ctx, pose);
  drawNeck(ctx, pose);
  drawTorso(ctx, pose);
  drawWing(ctx, pel.wings.far, true, state);
  drawWing(ctx, pel.wings.near, false, state);
  drawCrest(ctx, pose);
  drawHead(ctx, pose, state);
  drawBeak(ctx, pose, state);
  drawSunglasses(ctx, pose);

  ctx.restore();
}
