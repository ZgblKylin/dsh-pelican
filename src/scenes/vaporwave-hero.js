/**
 * 版块 19 · 蒸汽波：超现实复古未来主义鹈鹕 × 霓虹镀铬单车。
 *
 * 严格基于共享 pose 的全部关节/轮廓重绘：长喙 + 分层羽翼（初级飞羽 → 覆羽）+ 喉囊 + 尾羽 +
 * 双腿/蹼足 IK + 双轮辐条/车架/叉/链轮/链条/曲柄/踏板。所有点都来自 pose，不使用静态英雄图。
 * 风格：液态铬金属渐变、霓虹描边、高光星芒与轮圈辉光。
 */

import { TAU, clamp, lerp, leafOutline, sampleQuadratic, quadraticPoint, gearPoints } from '../kit/index.js';

const OUTLINE = '#1a083f';
const OUTLINE_SOFT = '#27104f';

function traceClosed(ctx, pts) {
  if (!pts || !pts.length) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function addClosed(ctx, pts) {
  traceClosed(ctx, pts);
}

function metalGrad(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}

function strokeFeather(ctx, f, wScale, stops, o = {}) {
  const width = (f.width || 18) * (wScale || 1.3);
  const out = leafOutline(f.base, f.control, f.tip, width, 12, 0.35);
  const grad = ctx.createLinearGradient(f.base.x, f.base.y, f.tip.x, f.tip.y);
  for (const [p, c] of stops) grad.addColorStop(p, c);
  ctx.save();
  if (o.glow) {
    ctx.beginPath();
    addClosed(ctx, out.polygon);
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = o.glow;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.beginPath();
  addClosed(ctx, out.polygon);
  ctx.fillStyle = grad;
  ctx.fill();
  // 羽轴高光
  const mid = sampleQuadratic(f.base, f.control, f.tip, 8);
  ctx.beginPath();
  ctx.moveTo(mid[0].x, mid[0].y);
  for (let i = 1; i < mid.length; i += 1) ctx.lineTo(mid[i].x, mid[i].y);
  ctx.strokeStyle = o.shaft || 'rgba(255,255,255,0.55)';
  ctx.lineWidth = o.shaftWidth || 1.3;
  ctx.lineCap = 'round';
  ctx.stroke();
  // 暗色描边
  ctx.beginPath();
  addClosed(ctx, out.polygon);
  ctx.strokeStyle = o.outline || OUTLINE;
  ctx.lineWidth = o.lineWidth || 2.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
  return out;
}

function chromeCircle(ctx, x, y, r, stops, outlineW = 2.2) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.08, x, y, r);
  for (const [p, c] of stops) g.addColorStop(p, c);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = outlineW;
  ctx.stroke();
}

/* ------------------------------------------------------------------ */
/* 地面辉光、倒影与速度线                                               */
/* ------------------------------------------------------------------ */

function drawGroundGlow(ctx, pose, state) {
  const ax = pose.anchor.x;
  const gy = pose.groundY;
  ctx.save();
  // 大范围霓虹地面辉光
  ctx.save();
  ctx.translate(ax + 8, gy + 6);
  ctx.scale(1, 0.22);
  const gg = ctx.createRadialGradient(0, 0, 40, 0, 0, 350);
  gg.addColorStop(0, 'rgba(255,96,224,0.5)');
  gg.addColorStop(0.45, 'rgba(170,70,255,0.22)');
  gg.addColorStop(1, 'rgba(90,30,180,0)');
  ctx.fillStyle = gg;
  ctx.beginPath();
  ctx.arc(0, 0, 350, 0, TAU);
  ctx.fill();
  ctx.restore();
  // 接触阴影
  for (const c of [pose.bike.rearWheel.contact, pose.bike.frontWheel.contact]) {
    ctx.save();
    ctx.translate(c.x, gy - 1);
    ctx.scale(1, 0.16);
    const sg = ctx.createRadialGradient(0, 0, 6, 0, 0, 70);
    sg.addColorStop(0, 'rgba(8,0,28,0.72)');
    sg.addColorStop(1, 'rgba(8,0,28,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, 0, 70, 0, TAU);
    ctx.fill();
    ctx.restore();
    // 轮下霓虹倒影
    const rg = ctx.createLinearGradient(0, gy, 0, gy + 115);
    rg.addColorStop(0, 'rgba(120,246,255,0.42)');
    rg.addColorStop(0.45, 'rgba(255,108,232,0.22)');
    rg.addColorStop(1, 'rgba(255,108,232,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(c.x - 46, gy + 2);
    ctx.lineTo(c.x + 46, gy + 2);
    ctx.lineTo(c.x + 20, gy + 115);
    ctx.lineTo(c.x - 20, gy + 115);
    ctx.closePath();
    ctx.fill();
  }
  // 脚下一条霓虹地线
  const lg = ctx.createLinearGradient(ax - 300, 0, ax + 300, 0);
  lg.addColorStop(0, 'rgba(100,247,255,0)');
  lg.addColorStop(0.2, 'rgba(100,247,255,0.7)');
  lg.addColorStop(0.5, 'rgba(255,248,255,0.95)');
  lg.addColorStop(0.8, 'rgba(255,120,235,0.7)');
  lg.addColorStop(1, 'rgba(255,120,235,0)');
  ctx.strokeStyle = lg;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(ax - 300, gy + 3);
  ctx.lineTo(ax + 300, gy + 3);
  ctx.stroke();
  ctx.restore();
}

function drawSpeedLines(ctx, pose, state) {
  const ax = pose.anchor.x;
  const t = state.drawLocal;
  ctx.save();
  ctx.lineCap = 'round';
  // 左侧风痕
  const lines = [
    [430, 250, 0.35], [388, 280, 0.28], [502, 300, 0.3], [452, 246, 0.2], [560, 232, 0.24],
    [338, 470, 0.26], [300, 520, 0.22], [410, 640, 0.22], [360, 610, 0.3], [455, 700, 0.26],
    [335, 745, 0.2], [398, 790, 0.24], [280, 690, 0.16],
  ];
  for (let i = 0; i < lines.length; i += 1) {
    const [dx, yOff, alpha] = lines[i];
    const cycle = (t * (150 + (i % 4) * 35) + i * 73) % 360;
    const x1 = ax - dx * 0.72 - cycle * 0.35;
    const len = 56 + (i % 5) * 16;
    const y = yOff + 220 + Math.sin(i * 2.1) * 6;
    const g = ctx.createLinearGradient(x1 - len, y, x1, y);
    const cyan = i % 3 !== 0;
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.55, cyan ? 'rgba(120,248,255,' + (alpha * 0.8).toFixed(3) + ')' : 'rgba(255,140,238,' + (alpha * 0.8).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 2.2 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(x1 - len, y);
    ctx.lineTo(x1, y);
    ctx.stroke();
  }
  // 出场加速拖影（只在 exit 窗口出现，边界归零）
  if (state.exitEnv > 0.01) {
    for (let i = 0; i < 9; i += 1) {
      const y = 300 + i * 62 + Math.sin(i * 1.7) * 14;
      const len = 120 + i * 24;
      const x1 = ax + 160 + i * 12;
      const g = ctx.createLinearGradient(x1, y, x1 + len, y);
      g.addColorStop(0, i % 2 ? 'rgba(120,248,255,' + (0.3 * state.exitEnv).toFixed(3) + ')' : 'rgba(255,130,238,' + (0.3 * state.exitEnv).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 2.6 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x1 + len, y - 10);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 传动与车架                                                           */
/* ------------------------------------------------------------------ */

function tube(ctx, segments, width, stops, opts = {}) {
  // segments: array of path-drawing callbacks (ctx) => void; 每个都画同一管子的边界
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const glow = opts.glow;
  if (glow) {
    ctx.strokeStyle = glow;
    ctx.lineWidth = width + (opts.glowW || 9);
    ctx.globalAlpha = opts.glowA ?? 0.24;
    ctx.beginPath();
    segments();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = width + 3.4;
  ctx.beginPath();
  segments();
  ctx.stroke();
  ctx.strokeStyle = metalGrad(ctx, opts.gx0 ?? 300, opts.gy0 ?? 500, opts.gx1 ?? 720, opts.gy1 ?? 860, stops);
  ctx.lineWidth = width;
  ctx.beginPath();
  segments();
  ctx.stroke();
  // 高光
  ctx.strokeStyle = opts.hi || 'rgba(255,255,255,0.78)';
  ctx.lineWidth = Math.max(0.9, width * 0.26);
  ctx.beginPath();
  segments();
  ctx.stroke();
  ctx.restore();
}

const CHROME_MAIN = [
  [0, '#7ff7ff'], [0.2, '#ffffff'], [0.44, '#c4a8ff'], [0.66, '#ff97df'], [0.82, '#fff0ff'], [1, '#8ff6ff'],
];
const CHROME_DIM = [
  [0, '#6b5dbe'], [0.3, '#b49ee6'], [0.55, '#7b63c4'], [0.8, '#c682d8'], [1, '#6b57b6'],
];

function drawCrankArm(ctx, pose, which) {
  const crank = pose.bike.crank[which];
  const far = which === 'far';
  const bb = crank.armStart;
  const end = crank.center;
  tube(ctx, () => {
    ctx.moveTo(bb.x, bb.y);
    ctx.lineTo(end.x, end.y);
  }, far ? 7.5 : 9, far ? CHROME_DIM : CHROME_MAIN, {
    gx0: bb.x - 60, gy0: bb.y - 60, gx1: bb.x + 60, gy1: bb.y + 60,
    glow: far ? null : 'rgba(255,100,230,0.6)',
  });
  // 踏板
  const p = crank.pedal;
  const x = p.center.x - p.halfWidth;
  const y = p.center.y - p.halfThickness;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.roundRect(0, 0, p.width, p.thickness, 3.2);
  if (far) {
    ctx.fillStyle = '#3c226e';
  } else {
    const pg = ctx.createLinearGradient(0, 0, p.width, 0);
    pg.addColorStop(0, '#8df6ff');
    pg.addColorStop(0.3, '#fff6ff');
    pg.addColorStop(0.62, '#c39dff');
    pg.addColorStop(1, '#ff87df');
    ctx.fillStyle = pg;
  }
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // 踏板防滑条
  ctx.strokeStyle = far ? 'rgba(160,130,220,0.45)' : 'rgba(38,16,86,0.55)';
  ctx.lineWidth = 1.2;
  for (let i = 1; i <= 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * p.width / 4, 1.8);
    ctx.lineTo(i * p.width / 4, p.thickness - 1.8);
    ctx.stroke();
  }
  ctx.restore();
  // 中轴端小圆
  chromeCircle(ctx, end.x, end.y, far ? 4.2 : 5.2, [
    [0, '#ffffff'], [0.5, far ? '#9278cf' : '#ffc8f3'], [1, far ? '#3b226a' : '#7545bd'],
  ], 1.8);
}

function drawWheels(ctx, pose) {
  const wheels = [pose.bike.rearWheel, pose.bike.frontWheel];
  for (let wi = 0; wi < wheels.length; wi += 1) {
    const w = wheels[wi];
    const cx = w.center.x;
    const cy = w.center.y;
    const R = w.radius;
    ctx.save();
    ctx.translate(cx, cy);

    // 外圈辉光
    const halo = ctx.createRadialGradient(0, 0, R * 0.7, 0, 0, R + 42);
    halo.addColorStop(0, 'rgba(255,70,220,0)');
    halo.addColorStop(0.62, 'rgba(255,80,225,0.24)');
    halo.addColorStop(1, 'rgba(255,80,225,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, R + 42, 0, TAU);
    ctx.fill();

    // 轮胎
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(0, 0, R - 7, 0, TAU);
    ctx.strokeStyle = 'rgba(90,248,255,0.32)';
    ctx.lineWidth = 22;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, R - 7, 0, TAU);
    ctx.strokeStyle = '#180a3d';
    ctx.lineWidth = 14.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, R - 7, 0, TAU);
    ctx.strokeStyle = '#2e1566';
    ctx.lineWidth = 8.5;
    ctx.stroke();
    // 胎面细纹
    ctx.strokeStyle = 'rgba(120,98,200,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 32; i += 1) {
      const a = w.angle * 0.8 + i * TAU / 32;
      ctx.moveTo(Math.cos(a) * (R - 2.5), Math.sin(a) * (R - 2.5));
      ctx.lineTo(Math.cos(a) * (R - 6), Math.sin(a) * (R - 6));
    }
    ctx.stroke();

    // 轮圈：青→白→粉金属渐变
    const rimGrad = metalGrad(ctx, -R, -R, R, R, [
      [0, '#5ef4ff'], [0.24, '#ffffff'], [0.5, '#a89aff'], [0.74, '#ff84df'], [1, '#ffe2fc'],
    ]);
    ctx.beginPath();
    ctx.arc(0, 0, w.rimRadius - 2.4, 0, TAU);
    ctx.strokeStyle = 'rgba(30,10,70,0.9)';
    ctx.lineWidth = 9.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, w.rimRadius - 2.4, 0, TAU);
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = 6.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, w.rimRadius + 1.2, 0, TAU);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 轮圈转动闪点
    const sparkA = w.angle * 0.65 + wi * 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, w.rimRadius - 2.4, sparkA, sparkA + 0.55);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.stroke();

    // 辐条（16 根，随 pose.wheel.angle 旋转）
    ctx.strokeStyle = 'rgba(20,8,50,0.55)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    for (let i = 0; i < w.spokes.length; i += 1) {
      const s = w.spokes[i];
      ctx.moveTo(s.from.x - cx, s.from.y - cy);
      ctx.lineTo(s.to.x - cx, s.to.y - cy);
    }
    ctx.stroke();
    for (let parity = 0; parity < 2; parity += 1) {
      ctx.beginPath();
      for (let i = parity; i < w.spokes.length; i += 2) {
        const s = w.spokes[i];
        ctx.moveTo(s.from.x - cx, s.from.y - cy);
        ctx.lineTo(s.to.x - cx, s.to.y - cy);
      }
      ctx.strokeStyle = parity === 0 ? 'rgba(150,250,255,0.92)' : 'rgba(255,182,243,0.9)';
      ctx.lineWidth = 1.35;
      ctx.stroke();
    }
    // 气门嘴小亮点
    ctx.fillStyle = 'rgba(255,246,255,0.95)';
    ctx.beginPath();
    ctx.arc(w.valve.x - cx, w.valve.y - cy, 2.4, 0, TAU);
    ctx.fill();

    // 花鼓
    chromeCircle(ctx, 0, 0, w.hubRadius + 2, [
      [0, '#ffffff'], [0.4, '#bcf7ff'], [0.72, '#a68dff'], [1, '#5a36a0'],
    ], 2.4);
    ctx.beginPath();
    ctx.arc(0, 0, w.hubRadius * 0.42, 0, TAU);
    ctx.fillStyle = '#1c0b48';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, w.hubRadius * 0.9, 0, TAU);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.restore();
  }
}

function drawFrame(ctx, pose) {
  const f = pose.bike.frame;
  const common = { gx0: 330, gy0: 520, gx1: 700, gy1: 820, glow: 'rgba(255,96,228,0.55)', glowA: 0.22 };

  // 后叉（链条侧）与后上叉
  tube(ctx, () => {
    ctx.moveTo(f.chainStay.rear.x, f.chainStay.rear.y);
    ctx.lineTo(f.chainStay.front.x, f.chainStay.front.y);
  }, 6.4, CHROME_MAIN, { ...common, glowW: 8 });
  tube(ctx, () => {
    ctx.moveTo(f.seatStay.rear.x, f.seatStay.rear.y);
    ctx.lineTo(f.seatStay.front.x, f.seatStay.front.y);
  }, 5.6, CHROME_MAIN, { ...common, glowW: 7 });

  // 前叉（三次贝塞尔点列）
  tube(ctx, () => {
    ctx.moveTo(f.fork.points[0].x, f.fork.points[0].y);
    for (let i = 1; i < f.fork.points.length; i += 1) ctx.lineTo(f.fork.points[i].x, f.fork.points[i].y);
  }, 7.4, CHROME_MAIN, { ...common, glowW: 9 });

  // 座管
  tube(ctx, () => {
    ctx.moveTo(f.seatTube.bottom.x, f.seatTube.bottom.y);
    ctx.lineTo(f.seatTube.top.x, f.seatTube.top.y);
  }, 8, CHROME_MAIN, common);
  // 上管、下管、头管
  tube(ctx, () => {
    ctx.moveTo(f.topTube.rear.x, f.topTube.rear.y);
    ctx.lineTo(f.topTube.front.x, f.topTube.front.y);
  }, 8.6, CHROME_MAIN, common);
  tube(ctx, () => {
    ctx.moveTo(f.downTube.rear.x, f.downTube.rear.y);
    ctx.lineTo(f.downTube.front.x, f.downTube.front.y);
  }, 9.6, CHROME_MAIN, common);
  tube(ctx, () => {
    ctx.moveTo(f.headTube.top.x, f.headTube.top.y);
    ctx.lineTo(f.headTube.bottom.x, f.headTube.bottom.y);
  }, 10.2, CHROME_MAIN, common);

  // 座杆与把立
  tube(ctx, () => {
    ctx.moveTo(f.seatCluster.x, f.seatCluster.y);
    ctx.lineTo(f.seatPostTop.x, f.seatPostTop.y);
  }, 6, CHROME_MAIN, { ...common, glowW: 6 });
  tube(ctx, () => {
    ctx.moveTo(f.steerTop.x, f.steerTop.y);
    ctx.lineTo(f.stemClamp.x, f.stemClamp.y);
  }, 7.2, CHROME_MAIN, common);

  // 车架接点小装饰
  const joints = [f.bb, f.seatCluster, f.headTop, f.headBottom, f.stemClamp];
  for (const j of joints) {
    chromeCircle(ctx, j.x, j.y, 4.6, [[0, '#ffffff'], [0.55, '#c5a8ff'], [1, '#6e42b4']], 1.5);
  }
  // 下管上的小闪电涂装
  ctx.save();
  const a = f.downTube.rear;
  const b = f.downTube.front;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  ctx.translate(mx, my);
  ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.moveTo(-9, -5); ctx.lineTo(1, -5); ctx.lineTo(-3, 0); ctx.lineTo(6, 0); ctx.lineTo(-6, 6); ctx.lineTo(-1, 1); ctx.lineTo(-9, 1); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawSaddle(ctx, pose) {
  const s = pose.bike.saddle;
  ctx.beginPath();
  addClosed(ctx, s.outline);
  const g = ctx.createLinearGradient(s.tail.x, s.top.y, s.nose.x, s.underside.y);
  g.addColorStop(0, '#2a0f5c');
  g.addColorStop(0.45, '#43217c');
  g.addColorStop(0.7, '#7b3ea6');
  g.addColorStop(1, '#1d0a45');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 鞍座高光边
  ctx.beginPath();
  ctx.moveTo(s.outline[0].x - 2, s.outline[0].y + 3.4);
  ctx.quadraticCurveTo(s.topBack.x, s.topBack.y + 4, s.outline[6].x, s.outline[6].y + 5);
  ctx.strokeStyle = 'rgba(140,247,255,0.75)';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.stroke();
  // 粉色小饰线
  ctx.beginPath();
  ctx.moveTo(s.nose.x - 24, s.nose.y - 2);
  ctx.lineTo(s.nose.x - 6, s.nose.y - 1.8);
  ctx.strokeStyle = 'rgba(255,150,238,0.85)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

function drawHandlebar(ctx, pose) {
  const hb = pose.bike.handlebar;
  const pts = hb.points;
  // 把横（铬管）
  tube(ctx, () => {
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) {
      const prev = pts[i - 1];
      const cur = pts[i];
      ctx.quadraticCurveTo((prev.x + cur.x) / 2, (prev.y + cur.y) / 2 - 3, cur.x, cur.y);
    }
  }, 6.8, CHROME_MAIN, { gx0: 630, gy0: 490, gx1: 700, gy1: 540, glow: 'rgba(110,245,255,0.55)', glowA: 0.22 });
  // 制动柄
  const lever = hb.lever;
  ctx.beginPath();
  ctx.moveTo(lever[0].x, lever[0].y);
  ctx.quadraticCurveTo(lever[1].x, lever[1].y, lever[2].x, lever[2].y + 2);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#ff7fdc';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // 握把霓虹套
  ctx.beginPath();
  ctx.moveTo(hb.gripStart.x, hb.gripStart.y);
  ctx.lineTo(hb.gripEnd.x, hb.gripEnd.y);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#8df7ff';
  ctx.lineWidth = 5.4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // 车铃
  chromeCircle(ctx, hb.bell.x, hb.bell.y, 6.2, [[0, '#ffffff'], [0.5, '#ffd36b'], [1, '#ff7fbf']], 1.8);
  ctx.beginPath();
  ctx.arc(hb.bell.x - 1.5, hb.bell.y - 1.5, 2.2, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();
}

function drawDrivetrain(ctx, pose) {
  const bike = pose.bike;
  const chain = bike.chain;
  const ring = bike.chainring;
  const cog = bike.cog;
  // 链条：主轮廓 + 动态链节虚线
  ctx.save();
  ctx.beginPath();
  addClosed(ctx, chain.loop);
  ctx.strokeStyle = 'rgba(20,9,52,0.9)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.beginPath();
  addClosed(ctx, chain.loop);
  ctx.strokeStyle = 'rgba(160,240,255,0.86)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 3.4]);
  ctx.lineDashOffset = -((chain.travel || 0) % 9.4);
  ctx.stroke();
  ctx.restore();

  // 牙盘（链轮）
  ctx.save();
  const gear = gearPoints(ring.center, ring.radius + 2, ring.teeth, ring.toothDepth, ring.angle);
  ctx.beginPath();
  addClosed(ctx, gear);
  ctx.fillStyle = '#24105a';
  ctx.fill();
  ctx.strokeStyle = '#86f7ff';
  ctx.lineWidth = 1.7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 内圈
  const rg = ctx.createRadialGradient(ring.center.x - 8, ring.center.y - 8, 2, ring.center.x, ring.center.y, ring.radius - 5);
  rg.addColorStop(0, '#fff4ff');
  rg.addColorStop(0.45, '#c8a6ff');
  rg.addColorStop(0.8, '#6d42b6');
  rg.addColorStop(1, '#2a1258');
  ctx.beginPath();
  ctx.arc(ring.center.x, ring.center.y, ring.radius - 6.5, 0, TAU);
  ctx.fillStyle = rg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,12,70,0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 五爪镂空
  for (let i = 0; i < 5; i += 1) {
    const a = ring.angle + i * TAU / 5;
    const ax = ring.center.x + Math.cos(a) * (ring.radius * 0.48);
    const ay = ring.center.y + Math.sin(a) * (ring.radius * 0.48);
    ctx.beginPath();
    ctx.ellipse(ax, ay, 7.5, 4.2, a, 0, TAU);
    ctx.fillStyle = 'rgba(28,12,68,0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,250,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  chromeCircle(ctx, ring.center.x, ring.center.y, 5.8, [[0, '#ffffff'], [0.5, '#9df7ff'], [1, '#6d42b6']], 1.6);
  ctx.restore();

  // 飞轮
  ctx.save();
  const cg = gearPoints(cog.center, cog.radius + 1.6, cog.teeth, 2.4, cog.angle);
  ctx.beginPath();
  addClosed(ctx, cg);
  ctx.fillStyle = '#31186a';
  ctx.fill();
  ctx.strokeStyle = '#ffa4ea';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  chromeCircle(ctx, cog.center.x, cog.center.y, cog.radius * 0.52, [[0, '#ffffff'], [0.6, '#d3b3ff'], [1, '#5d369c']], 1.5);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 双腿与蹼足                                                           */
/* ------------------------------------------------------------------ */

function drawLeg(ctx, leg, far, state) {
  const thigh = leg.segments.thigh;
  const shank = leg.segments.shank;
  const stopsThigh = far ? [[0, '#5f4ca8'], [0.55, '#8c6cd0'], [1, '#b77fd6']]
    : [[0, '#fff6ff'], [0.35, '#e1f8ff'], [0.7, '#bfb4ff'], [1, '#ffb4ef']];
  const stopsShank = far ? [[0, '#4b3798'], [0.6, '#6e49b6'], [1, '#8d52c0']]
    : [[0, '#9cf7ff'], [0.5, '#c5a3ff'], [1, '#ff8fda']];
  // 大腿
  tube(ctx, () => {
    ctx.moveTo(thigh.from.x, thigh.from.y);
    ctx.lineTo(thigh.to.x, thigh.to.y);
  }, far ? 16 : 18, stopsThigh, {
    gx0: thigh.from.x - 40, gy0: thigh.from.y - 40, gx1: thigh.to.x, gy1: thigh.to.y,
    hi: far ? 'rgba(230,215,255,0.35)' : 'rgba(255,255,255,0.85)',
  });
  // 大腿羽毛小裙边
  if (!far) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const u = 0.3 + i * 0.2;
      const px = lerp(thigh.from.x, thigh.to.x, u);
      const py = lerp(thigh.from.y, thigh.to.y, u);
      ctx.beginPath();
      ctx.arc(px - 4, py + 8 + i * 1.5, 9, 0.25, 1.5);
      ctx.stroke();
    }
    ctx.restore();
  }
  // 小腿
  tube(ctx, () => {
    ctx.moveTo(shank.from.x, shank.from.y);
    ctx.lineTo(shank.to.x, shank.to.y);
  }, far ? 10 : 11.5, stopsShank, {
    gx0: shank.from.x, gy0: shank.from.y, gx1: shank.to.x, gy1: shank.to.y,
    hi: far ? 'rgba(225,210,255,0.3)' : 'rgba(255,255,255,0.8)',
  });
  // 蹼足
  const foot = leg.foot;
  ctx.save();
  ctx.beginPath();
  addClosed(ctx, foot.outline);
  const fg = ctx.createLinearGradient(foot.heel.x, foot.ankle.y, foot.toe.x, foot.sole.y);
  if (far) {
    fg.addColorStop(0, '#7f4bb0');
    fg.addColorStop(0.6, '#9a58ad');
    fg.addColorStop(1, '#5a2c86');
  } else {
    fg.addColorStop(0, '#fff4a6');
    fg.addColorStop(0.38, '#ffc05d');
    fg.addColorStop(0.72, '#ff7d79');
    fg.addColorStop(1, '#ff5ba8');
  }
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = far ? 3 : 3.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 趾节与蹼纹
  if (!far) {
    ctx.strokeStyle = 'rgba(120,40,100,0.5)';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    for (const toe of foot.toes) {
      ctx.beginPath();
      ctx.moveTo(toe.base.x, toe.base.y);
      ctx.quadraticCurveTo(toe.mid.x, toe.mid.y, toe.tip.x, toe.tip.y);
      ctx.stroke();
    }
    // 足背高光
    ctx.beginPath();
    ctx.moveTo(foot.ankle.x - 4, foot.ankle.y + 8);
    ctx.quadraticCurveTo(foot.instep.x, foot.instep.y + 6, foot.toe.x - 12, foot.toe.y - 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.68)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  ctx.restore();
  // 关节（飞节/膝）
  const jr = far ? 7.5 : 8.8;
  chromeCircle(ctx, leg.hock.x, leg.hock.y, jr, far
    ? [[0, '#cdb3f2'], [0.45, '#8668c2'], [1, '#3f257d']]
    : [[0, '#ffffff'], [0.4, '#aef7ff'], [0.75, '#e7a7ff'], [1, '#6a3aa9']], far ? 2 : 2.4);
  if (!far) {
    ctx.beginPath();
    ctx.arc(leg.hock.x - 2.6, leg.hock.y - 2.8, 2.6, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fill();
  }
  // 踝关节小圆
  chromeCircle(ctx, leg.ankle.x, leg.ankle.y, far ? 4.6 : 5.3, far
    ? [[0, '#d3b8f1'], [0.55, '#8c68c5'], [1, '#432984']]
    : [[0, '#ffffff'], [0.5, '#ffdf9f'], [1, '#ff7fa8']], 1.8);
}

/* ------------------------------------------------------------------ */
/* 鹈鹕主体                                                             */
/* ------------------------------------------------------------------ */

function drawTail(ctx, pose) {
  const feathers = pose.pelican.tailFeathers;
  const palettes = [
    ['#8ff8ff', '#7e90ff', '#e57bfa'],
    ['#d7fbff', '#a391ff', '#ff74d2'],
    ['#ffd8fb', '#a574ff', '#ff5bc8'],
    ['#9ff6ff', '#6b8cff', '#b56cff'],
    ['#f6f1ff', '#8e96ff', '#ff79d6'],
  ];
  for (let i = 0; i < feathers.length; i += 1) {
    const f = feathers[i];
    const p = palettes[i % palettes.length];
    strokeFeather(ctx, f, 1.5, [[0, p[0]], [0.5, p[1]], [1, p[2]]], {
      outline: OUTLINE, lineWidth: 2.6, glow: 'rgba(120,246,255,0.55)', shaft: 'rgba(255,255,255,0.6)', shaftWidth: 1.4,
    });
  }
}

function drawWing(ctx, wing, far, state) {
  const prim = wing.primaries;
  const nearPal = [
    ['#c7fbff', '#7f95ff', '#ff6ad5'],
    ['#e9fbff', '#9d9bff', '#ff83d8'],
    ['#97f7ff', '#726bff', '#df61ff'],
    ['#fff2ff', '#a086ff', '#ff6cc8'],
    ['#a4f6ff', '#748cff', '#ff82e0'],
  ];
  const farPal = [
    ['#88dff2', '#6b6bd8', '#c66fcf'],
    ['#9be7f6', '#7b7bdf', '#d67bd6'],
    ['#79cfe9', '#6462ca', '#bd62c2'],
    ['#a5ebf7', '#7f7cde', '#da84d8'],
    ['#8edcf3', '#6d6bd2', '#c66ecf'],
  ];
  const pal = far ? farPal : nearPal;
  for (let i = 0; i < prim.length; i += 1) {
    const f = prim[i];
    const p = pal[i % pal.length];
    strokeFeather(ctx, f, far ? 1.35 : 1.5, [[0, p[0]], [0.52, p[1]], [1, p[2]]], {
      outline: far ? OUTLINE_SOFT : OUTLINE,
      lineWidth: far ? 2.2 : 2.7,
      glow: far ? null : 'rgba(255,105,228,0.55)',
      shaft: far ? 'rgba(230,225,255,0.32)' : 'rgba(255,255,255,0.65)',
      shaftWidth: far ? 1 : 1.4,
    });
  }
  // 覆羽
  const coverts = wing.covertsOutline;
  ctx.save();
  ctx.beginPath();
  addClosed(ctx, coverts);
  const sh = wing.shoulder;
  const hd = wing.hand;
  const gg = ctx.createLinearGradient(sh.x - 30, sh.y - 30, hd.x + 10, hd.y + 14);
  if (far) {
    gg.addColorStop(0, '#d8c7ff');
    gg.addColorStop(0.35, '#ab9dea');
    gg.addColorStop(0.7, '#8a7ad6');
    gg.addColorStop(1, '#d38ae5');
  } else {
    gg.addColorStop(0, '#fffaff');
    gg.addColorStop(0.28, '#e6faff');
    gg.addColorStop(0.55, '#bfc4ff');
    gg.addColorStop(0.8, '#d9a0ff');
    gg.addColorStop(1, '#ffb1eb');
  }
  ctx.fillStyle = gg;
  ctx.fill();
  // 裁剪在覆羽内画羽片鳞纹
  ctx.save();
  ctx.clip();
  const ang = Math.atan2(hd.y - sh.y, hd.x - sh.x);
  const rel = (x, y) => ({ x: sh.x + Math.cos(ang) * x - Math.sin(ang) * y, y: sh.y + Math.sin(ang) * x + Math.cos(ang) * y });
  const rowCount = far ? 2 : 3;
  for (let pass = 0; pass < 2; pass += 1) {
    const a0 = pass === 0 ? ang + 0.12 : ang + 0.2;
    const a1 = pass === 0 ? ang + Math.PI - 0.12 : ang + Math.PI - 0.3;
    ctx.beginPath();
    for (let r = 0; r < rowCount; r += 1) {
      for (let c = 0; c < 5; c += 1) {
        const lx = 18 + c * 24 + (r % 2) * 10;
        const ly = -12 + r * 15;
        const p = rel(lx + (pass === 0 ? 0 : -0.6), ly + (pass === 0 ? 0 : -1.5));
        ctx.moveTo(p.x + 12.5 * Math.cos(a0), p.y + 12.5 * Math.sin(a0));
        ctx.arc(p.x, p.y, 12.5, a0, a1);
      }
    }
    ctx.strokeStyle = pass === 0
      ? (far ? 'rgba(74,54,136,0.28)' : 'rgba(84,56,148,0.36)')
      : (far ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.62)');
    ctx.lineWidth = pass === 0 ? 2 : 1.35;
    ctx.stroke();
  }
  // 铬面高光斜带
  const p1 = rel(10, -42);
  const p2 = rel(90, 60);
  const sg = ctx.createLinearGradient(p1.x, p1.y, p2.x, p2.y);
  sg.addColorStop(0, 'rgba(255,255,255,0)');
  sg.addColorStop(0.45, far ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.3)');
  sg.addColorStop(0.6, far ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.16)');
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(sh.x - 160, sh.y - 120, 340, 260);
  ctx.restore();
  // 轮廓
  ctx.beginPath();
  addClosed(ctx, coverts);
  ctx.strokeStyle = far ? OUTLINE_SOFT : OUTLINE;
  ctx.lineWidth = far ? 3 : 3.6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 边缘霓虹
  ctx.beginPath();
  ctx.moveTo(coverts[0].x, coverts[0].y);
  for (let i = 1; i <= 7; i += 1) ctx.lineTo(coverts[i].x, coverts[i].y);
  ctx.strokeStyle = far ? 'rgba(140,220,255,0.35)' : 'rgba(140,248,255,0.8)';
  ctx.lineWidth = far ? 1.3 : 1.8;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  // 翼关节（肩/肘/腕）小亮点
  const joints = [[wing.shoulder, 6.4], [wing.elbow, 5], [wing.wrist, 5.6]];
  for (const [j, r] of joints) {
    if (far) {
      ctx.beginPath();
      ctx.arc(j.x, j.y, r * 0.72, 0, TAU);
      ctx.fillStyle = 'rgba(200,180,255,0.6)';
      ctx.fill();
    } else {
      chromeCircle(ctx, j.x, j.y, r, [[0, '#ffffff'], [0.5, '#a9f7ff'], [1, '#b67ce5']], 1.8);
    }
  }
}

function drawTorso(ctx, pose) {
  const t = pose.pelican.torso;
  ctx.save();
  // 底部霓虹边光
  ctx.beginPath();
  addClosed(ctx, t.outline);
  ctx.strokeStyle = 'rgba(255,105,230,0.45)';
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.beginPath();
  addClosed(ctx, t.outline);
  const g = ctx.createLinearGradient(t.back.x + 10, t.back.y - 20, t.belly.x + 30, t.belly.y + 40);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.22, '#e9fbff');
  g.addColorStop(0.5, '#c6d6ff');
  g.addColorStop(0.72, '#c2a8ff');
  g.addColorStop(0.9, '#ee9ceb');
  g.addColorStop(1, '#ff98d6');
  ctx.fillStyle = g;
  ctx.fill();

  // 在躯干内绘制羽毛层与反光
  ctx.save();
  ctx.clip();
  // 左上高光
  const hl = ctx.createRadialGradient(t.center.x - 24, t.center.y - 34, 6, t.center.x - 24, t.center.y - 34, 130);
  hl.addColorStop(0, 'rgba(255,255,255,0.9)');
  hl.addColorStop(0.55, 'rgba(255,255,255,0.2)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hl;
  ctx.beginPath();
  ctx.arc(t.center.x - 24, t.center.y - 34, 130, 0, TAU);
  ctx.fill();
  // 腹部粉紫阴影
  const belly = ctx.createLinearGradient(t.center.x, t.center.y - 10, t.center.x + 30, t.belly.y + 20);
  belly.addColorStop(0, 'rgba(130,80,210,0)');
  belly.addColorStop(1, 'rgba(130,80,210,0.36)');
  ctx.fillStyle = belly;
  ctx.fillRect(t.center.x - 180, t.center.y - 20, 360, 180);
  // 羽毛鳞纹（随躯干角度旋转）
  ctx.save();
  ctx.translate(t.center.x, t.center.y);
  ctx.rotate(t.angle);
  for (let pass = 0; pass < 2; pass += 1) {
    ctx.beginPath();
    for (let row = 0; row < 3; row += 1) {
      for (let i = -4; i <= 4; i += 1) {
        const fx = i * 27 + (row % 2) * 13.5 - 20;
        const fy = 4 + row * 19;
        if ((row === 2 && (i < -1 || i > 2)) || (row === 1 && (i < -3 || i > 3))) continue;
        const rad = pass === 0 ? 15 : 14.5;
        const a0 = pass === 0 ? Math.PI * 0.12 : Math.PI * 0.15;
        const a1 = pass === 0 ? Math.PI * 0.88 : Math.PI * 0.85;
        const cy2 = pass === 0 ? fy : fy - 1.4;
        ctx.moveTo(fx + rad * Math.cos(a0), cy2 + rad * Math.sin(a0));
        ctx.arc(fx, cy2, rad, a0, a1);
      }
    }
    ctx.strokeStyle = pass === 0 ? 'rgba(96,62,158,0.34)' : 'rgba(255,255,255,0.66)';
    ctx.lineWidth = pass === 0 ? 2.2 : 1.5;
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();

  // 外轮廓
  ctx.beginPath();
  addClosed(ctx, t.outline);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 4.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 上缘青色反光 + 下缘粉色反光
  ctx.beginPath();
  ctx.moveTo(t.outline[0].x, t.outline[0].y);
  for (let i = 1; i <= 7; i += 1) ctx.lineTo(t.outline[i].x, t.outline[i].y);
  ctx.strokeStyle = 'rgba(130,248,255,0.7)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(t.outline[9].x, t.outline[9].y);
  for (let i = 10; i <= 14; i += 1) ctx.lineTo(t.outline[i].x, t.outline[i].y);
  ctx.strokeStyle = 'rgba(255,160,240,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function drawNeck(ctx, pose) {
  const n = pose.pelican.neck;
  ctx.save();
  ctx.beginPath();
  addClosed(ctx, n.outline);
  const g = ctx.createLinearGradient(n.base.x - 20, n.base.y, n.head.x + 10, n.head.y);
  g.addColorStop(0, '#f6eaff');
  g.addColorStop(0.35, '#ffffff');
  g.addColorStop(0.68, '#d8f7ff');
  g.addColorStop(1, '#bfb1ff');
  ctx.fillStyle = g;
  ctx.fill();
  // 颈部羽纹
  ctx.save();
  ctx.clip();
  for (let pass = 0; pass < 2; pass += 1) {
    ctx.beginPath();
    for (const i of [3, 5, 7, 9, 11, 13]) {
      const l = n.left[i];
      const r = n.right[i];
      const c = n.points[i];
      const x1 = lerp(l.x, c.x, 0.25) - (pass ? 0.5 : 0);
      const y1 = lerp(l.y, c.y, 0.25) - (pass ? 1.6 : 0);
      const x2 = lerp(r.x, c.x, 0.25) - (pass ? 0.5 : 0);
      const y2 = lerp(r.y, c.y, 0.25) - (pass ? 1.6 : 0);
      ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo(c.x - (pass ? 0.5 : 0), c.y + (pass ? 4.4 : 6), x2, y2);
    }
    ctx.strokeStyle = pass === 0 ? 'rgba(100,78,166,0.3)' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = pass === 0 ? 1.8 : 1.2;
    ctx.stroke();
  }
  ctx.restore();
  // 两侧霓虹
  ctx.beginPath();
  ctx.moveTo(n.left[1].x, n.left[1].y);
  for (let i = 2; i < n.left.length; i += 1) ctx.lineTo(n.left[i].x, n.left[i].y);
  ctx.strokeStyle = 'rgba(110,246,255,0.6)';
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(n.right[1].x, n.right[1].y);
  for (let i = 2; i < n.right.length; i += 1) ctx.lineTo(n.right[i].x, n.right[i].y);
  ctx.strokeStyle = 'rgba(255,130,230,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // 外轮廓
  ctx.beginPath();
  addClosed(ctx, n.outline);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawCrest(ctx, pose) {
  const crest = pose.pelican.crest;
  const pal = [
    ['#fffbb8', '#ffcf5c', '#ff7a9b'],
    ['#ffe680', '#ff9c5c', '#ff62b4'],
    ['#ffd47a', '#ff7cb4', '#c56bff'],
    ['#ffe58f', '#ffa06e', '#ff66d2'],
  ];
  for (let i = 0; i < crest.length; i += 1) {
    const f = crest[i];
    const p = pal[i % pal.length];
    strokeFeather(ctx, f, 1.55, [[0, p[0]], [0.55, p[1]], [1, p[2]]], {
      outline: OUTLINE, lineWidth: 2.6, glow: 'rgba(255,165,110,0.45)', shaft: 'rgba(255,255,255,0.6)', shaftWidth: 1.2,
    });
  }
}

function drawHead(ctx, pose, state) {
  const h = pose.pelican.head;
  ctx.save();
  // 脸颊粉紫腮红
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(h.center.x, h.center.y, h.rx + 3, h.ry + 3, h.angle, 0, TAU);
  ctx.clip();
  const blush = ctx.createRadialGradient(h.center.x + 6, h.center.y + 16, 2, h.center.x + 6, h.center.y + 16, 32);
  blush.addColorStop(0, 'rgba(255,130,210,0.55)');
  blush.addColorStop(1, 'rgba(255,130,210,0)');
  ctx.fillStyle = blush;
  ctx.fillRect(h.center.x - 50, h.center.y - 40, 100, 90);
  const hi = ctx.createRadialGradient(h.center.x - 12, h.center.y - 18, 2, h.center.x - 12, h.center.y - 18, 40);
  hi.addColorStop(0, 'rgba(255,255,255,0.9)');
  hi.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hi;
  ctx.fillRect(h.center.x - 60, h.center.y - 60, 100, 90);
  ctx.restore();
  // 轮廓与填充
  ctx.beginPath();
  ctx.ellipse(h.center.x, h.center.y, h.rx + 3, h.ry + 3, h.angle, 0, TAU);
  const gg = ctx.createLinearGradient(h.center.x - 34, h.center.y - 30, h.center.x + 34, h.center.y + 30);
  gg.addColorStop(0, '#ffffff');
  gg.addColorStop(0.45, '#edfaff');
  gg.addColorStop(0.78, '#c6c6ff');
  gg.addColorStop(1, '#e0a8f0');
  ctx.fillStyle = gg;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.8;
  ctx.stroke();
  // 头顶高光弧
  ctx.beginPath();
  ctx.ellipse(h.center.x - 6, h.center.y - 12, h.rx * 0.62, h.ry * 0.42, h.angle - 0.3, Math.PI * 1.05, Math.PI * 1.8);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawEyes(ctx, pose) {
  const eyes = pose.pelican.eyes;
  // 近眼粉色眼斑
  const patch = eyes.near.patch;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(patch.x, patch.y, patch.rx + 2, patch.ry + 2, patch.angle, 0, TAU);
  const pg = ctx.createRadialGradient(patch.x - 3, patch.y - 4, 1, patch.x, patch.y, 16);
  pg.addColorStop(0, 'rgba(255,180,240,0.95)');
  pg.addColorStop(0.6, 'rgba(255,96,205,0.9)');
  pg.addColorStop(1, 'rgba(180,64,200,0.75)');
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,252,0.7)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const drawEye = (e, rScale) => {
    ctx.beginPath();
    ctx.arc(e.center.x, e.center.y, e.radius + 0.8, 0, TAU);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = rScale * 1.7;
    ctx.stroke();
    const ig = ctx.createRadialGradient(e.center.x - 1.5, e.center.y - 1.5, 0.5, e.center.x, e.center.y, e.irisRadius);
    ig.addColorStop(0, '#b8fbff');
    ig.addColorStop(0.5, '#5b8bff');
    ig.addColorStop(1, '#36247e');
    ctx.beginPath();
    ctx.arc(e.center.x, e.center.y, e.irisRadius, 0, TAU);
    ctx.fillStyle = ig;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(e.center.x + 0.4, e.center.y + 0.4, e.pupilRadius, 0, TAU);
    ctx.fillStyle = '#12082e';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(e.glint.x, e.glint.y, e.radius * 0.24, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.fill();
    // 虹膜反光弧
    ctx.beginPath();
    ctx.arc(e.center.x, e.center.y, e.irisRadius - 0.8, 0.5, 1.8);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
  };
  drawEye(eyes.far, 1.2);
  drawEye(eyes.near, 1.7);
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
  ctx.strokeStyle = 'rgba(255,85,205,0.35)';
  ctx.lineWidth = 12;
  ctx.lineJoin = 'round';
  ctx.stroke();
  const pg = ctx.createLinearGradient(pouch.base.x, pouch.base.y - 6, pouch.bottom.x + 10, pouch.bottom.y + 8);
  pg.addColorStop(0, '#ffc76e');
  pg.addColorStop(0.32, '#ff8c70');
  pg.addColorStop(0.62, '#ff4f9e');
  pg.addColorStop(1, '#c13bd8');
  ctx.beginPath();
  addClosed(ctx, pouch.outline);
  ctx.fillStyle = pg;
  ctx.fill();
  // 喉囊高光与体积
  ctx.save();
  ctx.clip();
  const gloss = ctx.createRadialGradient(pouch.base.x + 34, pouch.bottom.y - 66, 4, pouch.base.x + 34, pouch.bottom.y - 66, 66);
  gloss.addColorStop(0, 'rgba(255,250,220,0.62)');
  gloss.addColorStop(0.6, 'rgba(255,225,240,0.18)');
  gloss.addColorStop(1, 'rgba(255,225,240,0)');
  ctx.fillStyle = gloss;
  ctx.fillRect(pouch.base.x - 10, pouch.base.y - 20, 190, 140);
  // 底部紫色体积阴影
  const sh = ctx.createLinearGradient(0, pouch.bottom.y - 60, 0, pouch.bottom.y + 6);
  sh.addColorStop(0, 'rgba(110,24,150,0)');
  sh.addColorStop(1, 'rgba(110,24,150,0.42)');
  ctx.fillStyle = sh;
  ctx.fillRect(pouch.base.x - 10, pouch.bottom.y - 62, 200, 72);
  // 喉囊弧形纹
  ctx.strokeStyle = 'rgba(255,235,220,0.5)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    const o = 8 + i * 11;
    ctx.beginPath();
    ctx.moveTo(pouch.base.x + 14 + i * 2, pouch.base.y + 22 + i * 6);
    ctx.quadraticCurveTo(pouch.bottom.x - o - 12, pouch.bottom.y - 8 - o * 0.2, pouch.tip.x - 12 - i * 4, pouch.tip.y + 14 + o * 0.6);
    ctx.stroke();
  }
  // 小亮点
  ctx.beginPath();
  ctx.ellipse(pouch.base.x + 44, pouch.base.y + 46, 16, 5.5, 0.55, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  addClosed(ctx, pouch.outline);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // 下喙
  ctx.beginPath();
  addClosed(ctx, lower.outline);
  const lg = ctx.createLinearGradient(lower.outline[0].x, lower.outline[0].y, lower.tip.x, lower.tip.y);
  lg.addColorStop(0, '#ffe48a');
  lg.addColorStop(0.5, '#ffb65c');
  lg.addColorStop(1, '#ff6f7f');
  ctx.fillStyle = lg;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3;
  ctx.stroke();

  // 上喙
  ctx.beginPath();
  addClosed(ctx, upper.outline);
  const ug = ctx.createLinearGradient(upper.outline[0].x, upper.outline[0].y - 14, upper.tip.x, upper.hookTip.y);
  ug.addColorStop(0, '#fffbd0');
  ug.addColorStop(0.25, '#ffe57c');
  ug.addColorStop(0.55, '#ffc254');
  ug.addColorStop(0.8, '#ff8f5d');
  ug.addColorStop(1, '#ff617d');
  ctx.fillStyle = ug;
  ctx.fill();
  // 上喙内部高光
  ctx.save();
  ctx.clip();
  const sh2 = ctx.createLinearGradient(0, upper.outline[0].y, 0, upper.hookTip.y);
  sh2.addColorStop(0, 'rgba(255,255,255,0.35)');
  sh2.addColorStop(0.3, 'rgba(255,255,255,0)');
  sh2.addColorStop(1, 'rgba(150,20,100,0.28)');
  ctx.fillStyle = sh2;
  ctx.fillRect(660, 250, 230, 110);
  ctx.restore();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 喙脊高光
  ctx.beginPath();
  const ridge = upper.ridge;
  ctx.moveTo(ridge[0].x + 4, ridge[0].y + 4);
  for (let i = 1; i < ridge.length; i += 1) ctx.lineTo(ridge[i].x, ridge[i].y + 1.4);
  ctx.strokeStyle = 'rgba(255,255,240,0.92)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.stroke();
  // 鼻孔
  const n = pel.beak.nostril;
  ctx.beginPath();
  ctx.ellipse(n.x, n.y, n.rx, n.ry, n.angle, 0, TAU);
  ctx.fillStyle = 'rgba(112,30,90,0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,245,210,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // 喙尖小亮点
  ctx.beginPath();
  ctx.arc(upper.tip.x - 4, upper.tip.y + 4, 2.4, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fill();
  ctx.restore();
}

function drawSparkles(ctx, pose, state) {
  const t = state.tLocal || 0;
  const h = pose.pelican.head.center;
  const points = [
    { x: h.x + 42, y: h.y - 40, r: 9, p: 0.2, c: '#fff9c4' },
    { x: h.x + 84, y: h.y + 20, r: 7, p: 1.4, c: '#9df8ff' },
    { x: pose.pelican.pouch.bottom.x - 26, y: pose.pelican.pouch.bottom.y + 6, r: 6.5, p: 2.5, c: '#ffd2f7' },
    { x: pose.bike.frontWheel.center.x - 70, y: pose.bike.frontWheel.center.y - 82, r: 7.5, p: 0.8, c: '#ffffff' },
    { x: pose.bike.rearWheel.center.x - 86, y: pose.bike.rearWheel.center.y + 56, r: 6, p: 1.9, c: '#9df8ff' },
    { x: pose.pelican.torso.back.x - 40, y: pose.pelican.torso.back.y + 16, r: 6, p: 3.1, c: '#ffd2f7' },
  ];
  ctx.save();
  for (const sp of points) {
    const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2.4 + sp.p));
    const r = sp.r * (0.6 + tw * 0.6);
    ctx.globalAlpha = tw;
    ctx.fillStyle = sp.c;
    ctx.beginPath();
    ctx.moveTo(sp.x, sp.y - r * 2.1);
    ctx.quadraticCurveTo(sp.x + r * 0.18, sp.y - r * 0.2, sp.x + r * 2.1, sp.y);
    ctx.quadraticCurveTo(sp.x + r * 0.18, sp.y + r * 0.2, sp.x, sp.y + r * 2.1);
    ctx.quadraticCurveTo(sp.x - r * 0.18, sp.y + r * 0.2, sp.x - r * 2.1, sp.y);
    ctx.quadraticCurveTo(sp.x - r * 0.18, sp.y - r * 0.2, sp.x, sp.y - r * 2.1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 入口                                                                 */
/* ------------------------------------------------------------------ */

export function drawVaporwaveHero(ctx, pose, state) {
  const pel = pose.pelican;
  const bike = pose.bike;
  drawGroundGlow(ctx, pose, state);
  drawSpeedLines(ctx, pose, state);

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
  drawEyes(ctx, pose);
  drawSparkles(ctx, pose, state);
}