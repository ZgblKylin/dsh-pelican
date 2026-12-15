/**
 * 自行车绘制：轮组、车架、座舱、坐垫、传动系统与曲柄踏板。
 * 所有几何取自 pose.bike；函数在逻辑坐标系中作画，不设置画布映射。
 */

import {
  TAU, gearPoints, normalize, perp, sampleCatmullRom, tracePolyline, traceRoundedRect,
} from '../kit/index.js';
import { PALETTE as C } from './palette.js';
import { fillClosed, strokeOpen } from './draw-utils.js';

function tubePath(ctx, tube) {
  ctx.beginPath();
  if (tube.points) tracePolyline(ctx, tube.points, false);
  else {
    ctx.moveTo(tube.a.x, tube.a.y);
    ctx.lineTo(tube.b.x, tube.b.y);
  }
}

function strokeTubes(ctx, tubes, style, extraWidth = 0, alpha = 1) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = style;
  ctx.globalAlpha *= alpha;
  for (const tube of tubes) {
    ctx.lineWidth = Math.max(0.1, tube.width + extraWidth);
    tubePath(ctx, tube);
    ctx.stroke();
  }
  ctx.restore();
}

function tubeSegments(tube) {
  if (tube.points) {
    const segments = [];
    for (let i = 0; i < tube.points.length - 1; i += 1) segments.push([tube.points[i], tube.points[i + 1]]);
    return segments;
  }
  return [[tube.a, tube.b]];
}

function tubeHighlight(ctx, tube, color, alpha, width) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha *= alpha;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  for (const [a, b] of tubeSegments(tube)) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len;
    let ny = dx / len;
    if (ny > 0) { nx = -nx; ny = -ny; }
    const shift = tube.width * 0.24;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * shift, a.y + ny * shift);
    ctx.lineTo(b.x + nx * shift, b.y + ny * shift);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCapBand(ctx, center, direction, halfLength, thickness, fill, edge = C.frameInk) {
  const u = normalize(direction);
  const n = perp(u);
  const a = { x: center.x - n.x * halfLength, y: center.y - n.y * halfLength };
  const b = { x: center.x + n.x * halfLength, y: center.y + n.y * halfLength };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = edge; ctx.lineWidth = thickness + 2.6;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = fill; ctx.lineWidth = thickness;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.restore();
}

function drawWheel(ctx, wheel) {
  const c = wheel.center;
  const R = wheel.radius;
  const angle = wheel.angle;
  ctx.save();

  // 外胎：深色橡胶环、胎肩高光与奶油色胎侧线
  ctx.beginPath(); ctx.arc(c.x, c.y, R - 5.2, 0, TAU);
  ctx.strokeStyle = C.tireInk; ctx.lineWidth = 11.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, R - 5.2, 0, TAU);
  ctx.strokeStyle = C.tire; ctx.lineWidth = 8.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, R - 2.9, -2.66, -1.05);
  ctx.strokeStyle = 'rgba(255, 244, 220, 0.24)'; ctx.lineWidth = 1.9; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, R - 9.9, 0, TAU);
  ctx.strokeStyle = C.sidewall; ctx.globalAlpha = 0.88; ctx.lineWidth = 1.45; ctx.stroke();
  ctx.globalAlpha = 1;

  // 辐条：16 根交叉编法，花鼓法兰上有交替切向偏移
  ctx.lineCap = 'round';
  for (const spoke of wheel.spokes) {
    ctx.beginPath(); ctx.moveTo(spoke.from.x, spoke.from.y); ctx.lineTo(spoke.to.x, spoke.to.y);
    ctx.strokeStyle = 'rgba(42, 38, 29, 0.74)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(spoke.from.x - 0.5, spoke.from.y - 0.5); ctx.lineTo(spoke.to.x - 0.5, spoke.to.y - 0.5);
    ctx.strokeStyle = 'rgba(232, 216, 180, 0.28)'; ctx.lineWidth = 0.6; ctx.stroke();
  }
  for (const spoke of wheel.spokes) {
    ctx.beginPath(); ctx.arc(spoke.to.x, spoke.to.y, 1.45, 0, TAU);
    ctx.fillStyle = C.brass; ctx.fill();
  }

  // 黄铜轮圈：先画深色底，再叠金属渐变
  const rimGradient = ctx.createLinearGradient(c.x - R, c.y - R, c.x + R, c.y + R);
  rimGradient.addColorStop(0, C.rimLight);
  rimGradient.addColorStop(0.35, C.rim);
  rimGradient.addColorStop(0.62, C.rimDark);
  rimGradient.addColorStop(0.85, C.rim);
  rimGradient.addColorStop(1, C.rimLight);
  ctx.beginPath(); ctx.arc(c.x, c.y, wheel.rimRadius, 0, TAU);
  ctx.strokeStyle = C.tireInk; ctx.lineWidth = 7.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, wheel.rimRadius, 0, TAU);
  ctx.strokeStyle = rimGradient; ctx.lineWidth = 4.7; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, wheel.spokeRadius + 0.6, 0, TAU);
  ctx.strokeStyle = 'rgba(255, 239, 195, 0.22)'; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, wheel.rimRadius + 4.2, -2.5, -1.0);
  ctx.strokeStyle = 'rgba(255, 244, 212, 0.42)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.stroke();

  // 碟刹盘：随车轮旋转的六孔钢盘
  ctx.save();
  ctx.globalAlpha = 0.78;
  ctx.beginPath(); ctx.arc(c.x, c.y, 27.5, 0, TAU);
  ctx.strokeStyle = '#2f3a37'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, 24.2, 0, TAU);
  ctx.strokeStyle = '#b8b6a2'; ctx.lineWidth = 1.2; ctx.stroke();
  for (let i = 0; i < 6; i += 1) {
    const a = angle + (i / 6) * TAU;
    ctx.beginPath(); ctx.arc(c.x + Math.cos(a) * 22, c.y + Math.sin(a) * 22, 1.7, 0, TAU);
    ctx.fillStyle = '#2b3632'; ctx.fill();
  }
  ctx.restore();

  // 气嘴与黄铜辐条珠是辨识车轮自转的基准点
  const valveDx = wheel.valve.x - c.x;
  const valveDy = wheel.valve.y - c.y;
  const valveLength = Math.hypot(valveDx, valveDy) || 1;
  ctx.beginPath();
  ctx.moveTo(wheel.valve.x, wheel.valve.y);
  ctx.lineTo(wheel.valve.x - (valveDx / valveLength) * 9, wheel.valve.y - (valveDy / valveLength) * 9);
  ctx.strokeStyle = '#343c38'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(wheel.valve.x, wheel.valve.y, 2.5, 0, TAU);
  ctx.fillStyle = C.brass; ctx.fill();
  ctx.strokeStyle = C.brassDeep; ctx.lineWidth = 1; ctx.stroke();
  const beadGradient = ctx.createRadialGradient(wheel.bead.x - 1, wheel.bead.y - 1, 0.4, wheel.bead.x, wheel.bead.y, 4.2);
  beadGradient.addColorStop(0, '#fff0c4');
  beadGradient.addColorStop(0.55, C.brass);
  beadGradient.addColorStop(1, C.brassDark);
  ctx.beginPath(); ctx.arc(wheel.bead.x, wheel.bead.y, 3.2, 0, TAU);
  ctx.fillStyle = beadGradient; ctx.fill();
  ctx.strokeStyle = C.brassDeep; ctx.lineWidth = 1.1; ctx.stroke();

  // 花鼓：深色外壳、黄铜法兰与轴心
  ctx.beginPath(); ctx.arc(c.x, c.y, 11.8, 0, TAU);
  ctx.fillStyle = '#1a2422'; ctx.fill();
  ctx.strokeStyle = C.tireInk; ctx.lineWidth = 1.8; ctx.stroke();
  const hubGradient = ctx.createRadialGradient(c.x - 3, c.y - 3, 0.5, c.x, c.y, 9);
  hubGradient.addColorStop(0, C.brassLight);
  hubGradient.addColorStop(0.55, C.brass);
  hubGradient.addColorStop(1, C.brassDark);
  ctx.beginPath(); ctx.arc(c.x, c.y, 7.6, 0, TAU);
  ctx.fillStyle = hubGradient; ctx.fill();
  ctx.strokeStyle = C.brassDeep; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, 3.1, 0, TAU);
  ctx.fillStyle = '#2a312d'; ctx.fill();
  ctx.beginPath(); ctx.arc(c.x, c.y, 8.8, -2.5, -1.25);
  ctx.strokeStyle = 'rgba(255, 247, 220, 0.55)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.stroke();
  ctx.restore();
}

function drawFrameTubes(ctx, pose) {
  const f = pose.bike.frame;
  // 远侧前叉片，位于主前叉后方
  const farCrown = { x: f.fork.crown.x - 3, y: f.fork.crown.y + 1 };
  const farBlade = [
    farCrown,
    { x: f.fork.points[5].x - 5, y: f.fork.points[5].y + 1 },
    { x: f.fork.points[10].x - 4.4, y: f.fork.points[10].y + 0.5 },
    { x: f.fork.hub.x - 3.4, y: f.fork.hub.y + 1 },
  ];
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); tracePolyline(ctx, sampleCatmullRom(farBlade, 6, false), false);
  ctx.strokeStyle = C.frameInk; ctx.lineWidth = 10.4; ctx.stroke();
  ctx.strokeStyle = C.frameDark; ctx.lineWidth = 6.2; ctx.stroke();
  ctx.restore();

  const tubes = [
    { a: f.chainStay.front, b: f.chainStay.rear, width: 6.6 },
    { a: f.seatStay.front, b: f.seatStay.rear, width: 5.2 },
    { a: f.seatTube.bottom, b: f.seatTube.top, width: 10.4 },
    { a: f.topTube.rear, b: f.topTube.front, width: 9.6 },
    { a: f.downTube.rear, b: f.downTube.front, width: 12.0 },
    { a: f.headTube.top, b: f.headTube.bottom, width: 14.4 },
    { points: f.fork.points, width: 7.8 },
  ];
  strokeTubes(ctx, tubes, C.frameInk, 5.2);
  const frameGradient = ctx.createLinearGradient(300, 520, 760, 830);
  frameGradient.addColorStop(0, '#2f6b59');
  frameGradient.addColorStop(0.36, '#1b5244');
  frameGradient.addColorStop(0.72, '#123d33');
  frameGradient.addColorStop(1, '#0b2c26');
  strokeTubes(ctx, tubes, frameGradient);
  for (const tube of tubes) tubeHighlight(ctx, tube, C.frameHighlight, 0.42, 1.35);

  // 头管上下的黄铜碗组与椭圆铭牌
  drawCapBand(ctx, f.headTube.top, { x: f.headTube.bottom.x - f.headTube.top.x, y: f.headTube.bottom.y - f.headTube.top.y }, 8.6, 2.8, C.brass);
  drawCapBand(ctx, f.headTube.bottom, { x: f.headTube.bottom.x - f.headTube.top.x, y: f.headTube.bottom.y - f.headTube.top.y }, 8.8, 2.8, C.brass);
  const headMid = { x: (f.headTube.top.x + f.headTube.bottom.x) / 2, y: (f.headTube.top.y + f.headTube.bottom.y) / 2 + 1.5 };
  const headAngle = Math.atan2(f.headTube.bottom.y - f.headTube.top.y, f.headTube.bottom.x - f.headTube.top.x);
  ctx.save();
  ctx.translate(headMid.x, headMid.y);
  ctx.rotate(headAngle);
  const badge = ctx.createLinearGradient(-4, -8, 4, 8);
  badge.addColorStop(0, C.brassLight); badge.addColorStop(0.5, C.brass); badge.addColorStop(1, C.brassDark);
  ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 9.4, 0, 0, TAU);
  ctx.fillStyle = badge; ctx.fill();
  ctx.strokeStyle = C.brassDeep; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 0, 1.8, 5.6, 0, 0, TAU);
  ctx.strokeStyle = 'rgba(93, 69, 32, 0.55)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();

  // 座管夹与上管装饰环
  drawCapBand(ctx, f.seatCluster, { x: f.seatCluster.x - f.bb.x, y: f.seatCluster.y - f.bb.y }, 7.4, 2.6, C.brass);
  for (const [a, b, t] of [[f.topTube.rear, f.topTube.front, 0.86], [f.downTube.rear, f.downTube.front, 0.9]]) {
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    drawCapBand(ctx, p, { x: b.x - a.x, y: b.y - a.y }, 5.8, 2.2, 'rgba(255, 232, 172, 0.85)', 'rgba(10, 34, 28, 0.55)');
  }
}

function drawSaddle(ctx, pose) {
  const s = pose.bike.saddle;
  const f = pose.bike.frame;
  ctx.save();
  // 座管与鞍轨
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(f.seatPostTop.x, f.seatPostTop.y); ctx.lineTo(f.seatCluster.x, f.seatCluster.y);
  ctx.strokeStyle = C.frameInk; ctx.lineWidth = 11; ctx.stroke();
  ctx.strokeStyle = '#36453e'; ctx.lineWidth = 6.4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(f.seatPostTop.x - 1.2, f.seatPostTop.y); ctx.lineTo(f.seatCluster.x - 1.2, f.seatCluster.y);
  ctx.strokeStyle = 'rgba(209, 198, 170, 0.45)'; ctx.lineWidth = 1.5; ctx.stroke();

  const railGradient = ctx.createLinearGradient(s.railA.x, s.railA.y, s.railB.x, s.railB.y);
  railGradient.addColorStop(0, C.brassLight); railGradient.addColorStop(0.5, C.steel); railGradient.addColorStop(1, C.steelDark);
  ctx.beginPath(); ctx.moveTo(s.railA.x, s.railA.y); ctx.quadraticCurveTo(s.railMid.x, s.railMid.y + 2, s.railB.x, s.railB.y);
  ctx.strokeStyle = C.frameInk; ctx.lineWidth = 4.8; ctx.stroke();
  ctx.strokeStyle = railGradient; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(f.seatPostTop.x, f.seatPostTop.y - 1.5, 5.2, 0, TAU);
  ctx.fillStyle = C.brass; ctx.fill(); ctx.strokeStyle = C.brassDeep; ctx.lineWidth = 1.6; ctx.stroke();

  // 坐垫投影
  ctx.save();
  ctx.translate(2.4, 4.2);
  fillClosed(ctx, s.outline, 'rgba(50, 35, 20, 0.16)', { smooth: true, perSegment: 9 });
  ctx.restore();

  const leatherGradient = ctx.createLinearGradient(0, s.topBack.y - 4, 0, s.underside.y + 6);
  leatherGradient.addColorStop(0, C.leatherLight);
  leatherGradient.addColorStop(0.35, C.leather);
  leatherGradient.addColorStop(0.72, C.leatherDark);
  leatherGradient.addColorStop(1, C.leatherDeep);
  fillClosed(ctx, s.outline, leatherGradient, { smooth: true, stroke: C.ink, lineWidth: 3.1, perSegment: 9 });

  // 皮革高光、缝线与压痕
  strokeOpen(ctx, [s.topFront, s.top, s.topBack], 'rgba(255, 224, 172, 0.62)', 2.2, { perSegment: 8, alpha: 0.9 });
  const stitchGuide = (t) => {
    const mid = { x: (s.topBack.x + s.topFront.x) / 2 + 2, y: (s.topBack.y + s.topFront.y) / 2 - 3.2 };
    const u = 1 - t;
    return {
      x: u * u * s.nose.x + 2 * u * t * mid.x + t * t * s.topBack.x,
      y: u * u * (s.nose.y - 3.4) + 2 * u * t * mid.y + t * t * (s.topBack.y + 1.5),
    };
  };
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= 24; i += 1) {
    const p = stitchGuide(i / 24);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.setLineDash([3.4, 3.2]);
  ctx.strokeStyle = 'rgba(255, 226, 174, 0.72)';
  ctx.lineWidth = 1.25; ctx.lineCap = 'round'; ctx.stroke();
  ctx.restore();
  fillClosed(ctx, [s.tail, { x: s.tail.x + 10, y: s.tail.y - 4.5 }, { x: s.tail.x + 13, y: s.tail.y + 2 }], 'rgba(255, 225, 175, 0.2)', { alpha: 0.6 });
  // 尾部铆钉与鼻端小铜件
  ctx.beginPath(); ctx.arc(s.tail.x + 13, s.tail.y - 5.8, 2.2, 0, TAU);
  ctx.fillStyle = C.brassLight; ctx.fill(); ctx.strokeStyle = C.brassDeep; ctx.lineWidth = 0.9; ctx.stroke();
  ctx.beginPath(); ctx.arc(s.nose.x - 2.2, s.nose.y - 1.4, 1.8, 0, TAU);
  ctx.fillStyle = C.brass; ctx.fill();
  ctx.restore();
}

function drawCockpit(ctx, pose) {
  const f = pose.bike.frame;
  const hb = pose.bike.handlebar;
  ctx.save();

  // 把立：竖管与水平延伸段
  const stemTubes = [
    { a: f.headTube.top, b: f.stem.top, width: 8.0 },
    { a: f.stem.top, b: f.stem.clamp, width: 8.8 },
  ];
  strokeTubes(ctx, stemTubes, C.frameInk, 4.6);
  const stemGradient = ctx.createLinearGradient(f.stem.top.x - 6, f.stem.top.y, f.stem.clamp.x, f.stem.clamp.y + 6);
  stemGradient.addColorStop(0, '#9a8458'); stemGradient.addColorStop(0.45, '#5b4a32'); stemGradient.addColorStop(1, '#3a3022');
  strokeTubes(ctx, stemTubes, stemGradient);
  for (const tube of stemTubes) tubeHighlight(ctx, tube, 'rgba(255, 232, 186, 0.5)', 0.65, 1.3);

  // 把横：平滑折线，黄铜底与深色握段
  strokeOpen(ctx, hb.points, C.frameInk, 10.4, { perSegment: 9 });
  const barGradient = ctx.createLinearGradient(hb.clamp.x, hb.clamp.y - 5, hb.clamp.x + 48, hb.gripEnd.y + 7);
  barGradient.addColorStop(0, '#c0a36c'); barGradient.addColorStop(0.4, '#7e6844'); barGradient.addColorStop(1, '#493a26');
  strokeOpen(ctx, hb.points, barGradient, 6.3, { perSegment: 9 });
  strokeOpen(ctx, hb.points.map((p) => ({ x: p.x - 0.6, y: p.y - 1.3 })), 'rgba(255, 240, 201, 0.36)', 1.4, { perSegment: 9, alpha: 0.85 });

  // 把立顶盖
  const capGradient = ctx.createRadialGradient(hb.clamp.x - 2, hb.clamp.y - 2, 0.5, hb.clamp.x, hb.clamp.y, 6.4);
  capGradient.addColorStop(0, C.brassLight); capGradient.addColorStop(0.65, C.brass); capGradient.addColorStop(1, C.brassDark);
  ctx.beginPath(); ctx.arc(hb.clamp.x, hb.clamp.y, 5.8, 0, TAU);
  ctx.fillStyle = capGradient; ctx.fill(); ctx.strokeStyle = C.brassDeep; ctx.lineWidth = 1.7; ctx.stroke();
  ctx.beginPath(); ctx.arc(hb.clamp.x, hb.clamp.y, 1.9, 0, TAU);
  ctx.fillStyle = C.brassDeep; ctx.fill();

  // 刹车把
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  strokeOpen(ctx, hb.lever, C.frameInk, 5.6, { perSegment: 8 });
  strokeOpen(ctx, hb.lever, '#a69b7f', 2.7, { perSegment: 8 });
  const leverTip = hb.lever[hb.lever.length - 1];
  ctx.beginPath(); ctx.arc(leverTip.x, leverTip.y, 3.1, 0, TAU);
  ctx.fillStyle = C.brassLight; ctx.fill(); ctx.strokeStyle = C.brassDeep; ctx.lineWidth = 1.2; ctx.stroke();

  // 车铃
  const bellGradient = ctx.createRadialGradient(hb.bell.x - 2.2, hb.bell.y - 2.4, 0.5, hb.bell.x, hb.bell.y, 7.4);
  bellGradient.addColorStop(0, '#fff2c6'); bellGradient.addColorStop(0.45, C.brass); bellGradient.addColorStop(1, C.brassDark);
  ctx.beginPath(); ctx.arc(hb.bell.x, hb.bell.y, 6.2, 0, TAU);
  ctx.fillStyle = bellGradient; ctx.fill(); ctx.strokeStyle = C.frameInk; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath(); ctx.arc(hb.bell.x, hb.bell.y, 3.7, -2.5, -1.2);
  ctx.strokeStyle = 'rgba(255, 250, 226, 0.62)'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.beginPath(); ctx.arc(hb.bell.x + 4.2, hb.bell.y + 4.6, 1.9, 0, TAU);
  ctx.fillStyle = C.brass; ctx.fill(); ctx.strokeStyle = C.brassDeep; ctx.lineWidth = 1; ctx.stroke();

  // 焦糖色皮革握把：缠带纹理与铜端塞
  const ga = hb.gripStart, gb = hb.gripEnd;
  const gdx = gb.x - ga.x, gdy = gb.y - ga.y;
  const glen = Math.hypot(gdx, gdy) || 1;
  const gnx = -gdy / glen, gny = gdx / glen;
  ctx.strokeStyle = C.frameInk; ctx.lineWidth = 15.2;
  ctx.beginPath(); ctx.moveTo(ga.x, ga.y); ctx.lineTo(gb.x, gb.y); ctx.stroke();
  const gripGradient = ctx.createLinearGradient(ga.x - gnx * 5, ga.y - gny * 5, ga.x + gnx * 5, ga.y + gny * 5);
  gripGradient.addColorStop(0, C.leatherLight); gripGradient.addColorStop(0.5, C.leather); gripGradient.addColorStop(1, C.leatherDark);
  ctx.strokeStyle = gripGradient; ctx.lineWidth = 11.2;
  ctx.beginPath(); ctx.moveTo(ga.x, ga.y); ctx.lineTo(gb.x, gb.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 220, 170, 0.34)'; ctx.lineWidth = 1.3;
  for (let i = 0; i < 5; i += 1) {
    const t = 0.14 + i * 0.18;
    const p = { x: ga.x + gdx * t, y: ga.y + gdy * t };
    ctx.beginPath();
    ctx.moveTo(p.x - gnx * 4.6 - gdx * 0.035, p.y - gny * 4.6 - gdy * 0.035);
    ctx.lineTo(p.x + gnx * 4.6 + gdx * 0.035, p.y + gny * 4.6 + gdy * 0.035);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(gb.x, gb.y, 5.7, 0, TAU);
  const endGradient = ctx.createRadialGradient(gb.x - 1.6, gb.y - 1.8, 0.4, gb.x, gb.y, 6);
  endGradient.addColorStop(0, C.brassLight); endGradient.addColorStop(0.6, C.brass); endGradient.addColorStop(1, C.brassDark);
  ctx.fillStyle = endGradient; ctx.fill(); ctx.strokeStyle = C.brassDeep; ctx.lineWidth = 1.7; ctx.stroke();
  ctx.restore();
}

function drawCrankArm(ctx, crank, options = {}) {
  const far = Boolean(options.far);
  const a = crank.armStart;
  const b = crank.center;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const armGradient = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  if (far) {
    armGradient.addColorStop(0, '#2c312c'); armGradient.addColorStop(0.5, '#222824'); armGradient.addColorStop(1, '#1a211f');
  } else {
    armGradient.addColorStop(0, '#665c48'); armGradient.addColorStop(0.45, '#423c30'); armGradient.addColorStop(1, '#282c27');
  }
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = far ? '#0a1210' : '#0d1a16'; ctx.lineWidth = 11.6; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = armGradient; ctx.lineWidth = 7.4; ctx.stroke();
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len, ny = dx / len;
  if (ny > 0) { nx = -nx; ny = -ny; }
  ctx.beginPath(); ctx.moveTo(a.x + nx * 2.1, a.y + ny * 2.1); ctx.lineTo(b.x + nx * 2.1, b.y + ny * 2.1);
  ctx.strokeStyle = far ? 'rgba(210, 200, 176, 0.2)' : 'rgba(255, 232, 184, 0.46)'; ctx.lineWidth = 1.5; ctx.stroke();

  // 五爪盘中心轴盖
  const bossGradient = ctx.createRadialGradient(a.x - 2.6, a.y - 3, 0.5, a.x, a.y, 10);
  if (far) {
    bossGradient.addColorStop(0, '#8c7a55'); bossGradient.addColorStop(0.6, '#5e5138'); bossGradient.addColorStop(1, '#3a3324');
  } else {
    bossGradient.addColorStop(0, C.brassLight); bossGradient.addColorStop(0.55, C.brass); bossGradient.addColorStop(1, C.brassDark);
  }
  ctx.beginPath(); ctx.arc(a.x, a.y, 9.8, 0, TAU);
  ctx.fillStyle = far ? '#16211e' : '#122c25'; ctx.fill(); ctx.strokeStyle = '#091613'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath(); ctx.arc(a.x, a.y, 7.5, 0, TAU);
  ctx.fillStyle = bossGradient; ctx.fill(); ctx.strokeStyle = C.brassDeep; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(a.x, a.y, 3.0, 0, TAU);
  ctx.fillStyle = '#1e2925'; ctx.fill();
  ctx.beginPath(); ctx.arc(a.x, a.y, 8.3, -2.5, -1.15);
  ctx.strokeStyle = 'rgba(255, 246, 216, 0.5)'; ctx.lineWidth = 1.2; ctx.stroke();

  // 踏板轴颈
  ctx.beginPath(); ctx.arc(b.x, b.y, 5.8, 0, TAU);
  ctx.fillStyle = '#14211e'; ctx.fill();
  ctx.beginPath(); ctx.arc(b.x, b.y, 3.7, 0, TAU);
  ctx.fillStyle = far ? '#6e6652' : C.brass; ctx.fill(); ctx.strokeStyle = C.brassDeep; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
}

function drawPedal(ctx, pedal, options = {}) {
  const far = Boolean(options.far);
  const x0 = pedal.left.x;
  const x1 = pedal.right.x;
  const y0 = pedal.center.y - pedal.halfThickness;
  const height = pedal.thickness;
  const width = x1 - x0;
  ctx.save();
  ctx.beginPath();
  traceRoundedRect(ctx, x0, y0, width, height, 3.3);
  ctx.fillStyle = far ? '#202726' : '#2c322e';
  ctx.strokeStyle = far ? '#0b1311' : '#0d1916';
  ctx.lineWidth = 2.2; ctx.fill(); ctx.stroke();
  // 上沿防滑齿
  ctx.strokeStyle = far ? 'rgba(205, 190, 156, 0.22)' : 'rgba(244, 228, 192, 0.5)';
  ctx.lineWidth = 1.3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0 + 6, y0 + 1.3); ctx.lineTo(x1 - 11, y0 + 1.3); ctx.stroke();
  // 黄铜饰条与末端反光片
  ctx.beginPath();
  traceRoundedRect(ctx, x0 + 9, y0 + height - 3.4, width - 22, 2.2, 1.1);
  ctx.fillStyle = far ? 'rgba(167, 133, 75, 0.6)' : C.brass; ctx.fill();
  ctx.beginPath();
  traceRoundedRect(ctx, x1 - 8.6, y0 + 1.8, 4.2, height - 3.6, 1.6);
  ctx.fillStyle = far ? '#7c4f2b' : '#f09a3e'; ctx.fill();
  ctx.strokeStyle = 'rgba(72, 44, 20, 0.5)'; ctx.lineWidth = 0.9; ctx.stroke();
  // 轴心点
  ctx.beginPath(); ctx.arc(pedal.center.x, pedal.center.y, 2.4, 0, TAU);
  ctx.fillStyle = '#1b2622'; ctx.fill();
  ctx.restore();
}

function drawGear(ctx, gear, fill, stroke, lineWidth) {
  const points = gearPoints(gear.center, gear.radius, gear.teeth, gear.toothDepth, gear.angle);
  ctx.save();
  ctx.beginPath(); tracePolyline(ctx, points, true);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
}

function drawDrivetrain(ctx, pose) {
  const { chainring, cog, chain } = pose.bike;
  ctx.save();

  // 飞轮
  drawGear(ctx, cog, '#5b5645', C.tireInk, 1.7);
  ctx.beginPath(); ctx.arc(cog.center.x, cog.center.y, 9.2, 0, TAU);
  ctx.fillStyle = '#2c322d'; ctx.fill(); ctx.strokeStyle = C.tireInk; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(cog.center.x, cog.center.y, 3.4, 0, TAU);
  ctx.fillStyle = C.brass; ctx.fill();

  // 牙盘：黄铜齿圈、深绿盘体、五个减重孔与黄铜五爪
  const ringGradient = ctx.createLinearGradient(chainring.center.x - 34, chainring.center.y - 34, chainring.center.x + 34, chainring.center.y + 34);
  ringGradient.addColorStop(0, C.brassLight); ringGradient.addColorStop(0.45, C.brass); ringGradient.addColorStop(0.8, C.brassDark); ringGradient.addColorStop(1, C.brassMid);
  drawGear(ctx, chainring, ringGradient, C.tireInk, 2.0);
  ctx.beginPath(); ctx.arc(chainring.center.x, chainring.center.y, 25.6, 0, TAU);
  ctx.fillStyle = '#133d34'; ctx.fill(); ctx.strokeStyle = '#0a2821'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(chainring.center.x, chainring.center.y, 23.4, 0, TAU);
  ctx.strokeStyle = 'rgba(228, 196, 126, 0.55)'; ctx.lineWidth = 1.1; ctx.stroke();
  for (let i = 0; i < 5; i += 1) {
    const a = chainring.angle + (i + 0.5) * (TAU / 5);
    const hx = chainring.center.x + Math.cos(a) * 15.2;
    const hy = chainring.center.y + Math.sin(a) * 15.2;
    ctx.beginPath(); ctx.arc(hx, hy, 4.3, 0, TAU);
    ctx.fillStyle = '#ebdbb9'; ctx.fill();
    ctx.strokeStyle = 'rgba(52, 38, 18, 0.55)'; ctx.lineWidth = 1.1; ctx.stroke();
  }
  for (let i = 0; i < 5; i += 1) {
    const a = chainring.angle + i * (TAU / 5);
    const p = { x: chainring.center.x + Math.cos(a) * 22.8, y: chainring.center.y + Math.sin(a) * 22.8 };
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.0, 0, TAU);
    ctx.fillStyle = C.brass; ctx.fill(); ctx.strokeStyle = C.brassDeep; ctx.lineWidth = 0.9; ctx.stroke();
  }

  // 链条：三遍描边模拟链节，虚线相位由 crankAngle 驱动
  ctx.beginPath(); tracePolyline(ctx, chain.loop, true);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = '#101b18'; ctx.lineWidth = 6.2; ctx.stroke();
  ctx.strokeStyle = '#5e594a'; ctx.lineWidth = 4.0; ctx.stroke();
  ctx.save();
  ctx.setLineDash([4.6, 3.8]);
  ctx.lineDashOffset = -((chain.travel % 8.4) + 8.4) % 8.4;
  ctx.strokeStyle = 'rgba(238, 217, 167, 0.82)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
  ctx.beginPath(); tracePolyline(ctx, chain.loop, true);
  ctx.strokeStyle = 'rgba(255, 246, 218, 0.26)'; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.restore();
}

/** 远侧曲柄与踏板：在远侧腿之前绘制。 */
export function drawFarCrank(ctx, pose) {
  drawCrankArm(ctx, pose.crank.far, { far: true });
  drawPedal(ctx, pose.crank.far.pedal, { far: true });
}

/** 近侧曲柄与踏板：位于牙盘与车架之上。 */
export function drawNearCrank(ctx, pose) {
  drawCrankArm(ctx, pose.crank.near, { far: false });
  drawPedal(ctx, pose.crank.near.pedal, { far: false });
}

/** 主车体：轮组 → 车架 → 坐垫 → 座舱 → 传动 → 近侧曲柄踏板。 */
export function drawBikeMain(ctx, pose) {
  drawWheel(ctx, pose.bike.rearWheel);
  drawWheel(ctx, pose.bike.frontWheel);
  drawFrameTubes(ctx, pose);
  drawSaddle(ctx, pose);
  drawCockpit(ctx, pose);
  drawDrivetrain(ctx, pose);
  drawNearCrank(ctx, pose);
}

/** 独立绘制整辆自行车。 */
export function drawBike(ctx, pose, options = {}) {
  ctx.save();
  drawFarCrank(ctx, pose);
  drawBikeMain(ctx, pose);
  ctx.restore();
}
