/**
 * 鹈鹕绘制：双腿与蹼足、躯干、尾羽、颈、头、双眼、冠羽、喙囊、双翼。
 * 造型完全由 pose.pelican 的坐标与共享点驱动；函数在逻辑坐标系中作画。
 */

import {
  TAU, lerp, quadraticPoint, sampleCatmullRom, tracePolyline,
} from '../kit/index.js';
import { PALETTE as C } from './palette.js';
import {
  along, capsulePolygon, drawFeather, fillClosed, offset, quadraticGuide, scallopRow, strokeOpen, withClosedClip,
} from './draw-utils.js';

function sideNormal(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len, ny = dx / len;
  if (ny > 0) { nx = -nx; ny = -ny; }
  return { x: nx, y: ny };
}

function strokeClosedOutline(ctx, points, color, lineWidth, smooth = true, perSegment = 9) {
  ctx.save();
  ctx.beginPath();
  tracePolyline(ctx, smooth ? sampleCatmullRom(points, perSegment, true) : points, true);
  ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

/** 腿部：橙色反关节腿（髋—飞节—踝）、象牙白股羽与蹼足；far=true 使用较暗的远侧配色。 */
export function drawLeg(ctx, leg, options = {}) {
  const far = Boolean(options.far);
  const { hip, hock, ankle, foot } = leg;
  const colors = far ? {
    light: C.legFarLight, mid: C.legFar, dark: C.legFarDark, ink: C.legFarInk,
    highlight: 'rgba(255, 226, 182, 0.34)', scale: 'rgba(64, 36, 20, 0.45)', joint: '#c68852',
    tuftLight: '#efe6d3', tuftMid: '#dfd2ba', tuftShade: '#c2b197', tuftInk: '#4e4c3f', tuftLine: 'rgba(96, 86, 68, 0.46)',
  } : {
    light: C.legLight, mid: C.leg, dark: C.legDark, ink: C.legInk,
    highlight: 'rgba(255, 240, 202, 0.62)', scale: 'rgba(118, 64, 26, 0.48)', joint: '#ffb564',
    tuftLight: C.ivoryLight, tuftMid: C.ivory, tuftShade: C.ivoryShade, tuftInk: C.ink, tuftLine: 'rgba(130, 112, 88, 0.52)',
  };
  ctx.save();

  // 大腿：髋→飞节的锥形段
  const thighGradient = ctx.createLinearGradient(hip.x, hip.y, hock.x, hock.y);
  thighGradient.addColorStop(0, colors.light); thighGradient.addColorStop(0.55, colors.mid); thighGradient.addColorStop(1, colors.dark);
  fillClosed(ctx, capsulePolygon(hip, hock, 19.5, 10.2, 8), thighGradient, { smooth: false, stroke: colors.ink, lineWidth: 2.8 });
  const thighN = sideNormal(hip, hock);
  const thighHlA = offset(along(hip, hock, 0.52), thighN.x * 7.2, thighN.y * 7.2);
  const thighHlB = offset(along(hip, hock, 0.86), thighN.x * 4.2, thighN.y * 4.2);
  strokeOpen(ctx, [thighHlA, thighHlB], colors.highlight, 2.2, { smooth: false, alpha: 0.8 });
  for (const t of [0.56, 0.7, 0.83]) {
    const c = along(hip, hock, t);
    const half = lerp(19.5, 10.2, t) * 0.82;
    ctx.beginPath();
    ctx.moveTo(c.x + thighN.x * half, c.y + thighN.y * half);
    ctx.quadraticCurveTo(c.x + thighN.x * half * 0.4 + 1.6, c.y + thighN.y * half * 0.4, c.x - thighN.x * half, c.y - thighN.y * half);
    ctx.strokeStyle = colors.scale; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.stroke();
  }

  // 股羽（白色羽毛裤）：沿髋→飞节方向展开，末端三枚羽尖
  const dirX = hock.x - hip.x, dirY = hock.y - hip.y;
  const thighLen = Math.hypot(dirX, dirY) || 1;
  const ux = dirX / thighLen, uy = dirY / thighLen;
  const vx = -uy, vy = ux;
  const tuftPt = (a, b) => ({ x: hip.x + ux * a * 0.8 + vx * b, y: hip.y + uy * a * 0.8 + vy * b });
  const tuft = [
    tuftPt(-16, 0), tuftPt(-11, -22), tuftPt(6, -32), tuftPt(30, -33), tuftPt(52, -26),
    tuftPt(68, -18), tuftPt(77, -13), tuftPt(70, -6), tuftPt(80, 0), tuftPt(70, 6),
    tuftPt(77, 13), tuftPt(68, 18), tuftPt(52, 26), tuftPt(30, 32), tuftPt(6, 32), tuftPt(-11, 22),
  ];
  const tuftGradient = ctx.createLinearGradient(hip.x, hip.y, hock.x, hock.y);
  tuftGradient.addColorStop(0, colors.tuftLight); tuftGradient.addColorStop(0.55, colors.tuftMid); tuftGradient.addColorStop(1, colors.tuftShade);
  fillClosed(ctx, tuft, tuftGradient, { smooth: true, perSegment: 8 });
  withClosedClip(ctx, tuft, () => {
    const shade = ctx.createLinearGradient(hip.x - vx * 30, hip.y - vy * 30, hip.x + vx * 30, hip.y + vy * 30);
    shade.addColorStop(0, 'rgba(255, 255, 250, 0.5)'); shade.addColorStop(0.5, 'rgba(255, 255, 250, 0)'); shade.addColorStop(1, 'rgba(120, 102, 78, 0.3)');
    ctx.fillStyle = shade; ctx.fillRect(hip.x - 140, hip.y - 140, 280, 280);
    const guideA = quadraticGuide(tuftPt(4, -20), tuftPt(30, -8), tuftPt(58, -2));
    scallopRow(ctx, guideA, { count: 4, depth: 8, color: '#8b7a64', alpha: 0.38, lineWidth: 1.4 });
    const guideB = quadraticGuide(tuftPt(6, 20), tuftPt(32, 10), tuftPt(58, 3));
    scallopRow(ctx, guideB, { count: 4, depth: 7, color: '#8b7a64', alpha: 0.3, lineWidth: 1.3, biasDown: false });
  }, true, 8);
  strokeClosedOutline(ctx, tuft, colors.tuftInk, 2.5, true, 8);

  // 跗跖骨：飞节→踝的较细段
  const shankGradient = ctx.createLinearGradient(hock.x, hock.y, ankle.x, ankle.y);
  shankGradient.addColorStop(0, colors.light); shankGradient.addColorStop(0.5, colors.mid); shankGradient.addColorStop(1, colors.dark);
  fillClosed(ctx, capsulePolygon(hock, ankle, 7.8, 5.9, 8), shankGradient, { smooth: false, stroke: colors.ink, lineWidth: 2.7 });
  const shankN = sideNormal(hock, ankle);
  strokeOpen(ctx, [offset(along(hock, ankle, 0.2), shankN.x * 2.5, shankN.y * 2.5), offset(along(hock, ankle, 0.8), shankN.x * 1.9, shankN.y * 1.9)], colors.highlight, 1.9, { smooth: false, alpha: 0.8 });
  for (const t of [0.24, 0.4, 0.56, 0.72, 0.86]) {
    const c = along(hock, ankle, t);
    const half = lerp(7.8, 5.9, t) * 0.86;
    ctx.beginPath();
    ctx.moveTo(c.x + shankN.x * half, c.y + shankN.y * half);
    ctx.lineTo(c.x - shankN.x * half, c.y - shankN.y * half);
    ctx.strokeStyle = colors.scale; ctx.lineWidth = 1.25; ctx.lineCap = 'round'; ctx.stroke();
  }

  // 飞节与踝关节
  const hockGradient = ctx.createRadialGradient(hock.x - 3, hock.y - 3, 1, hock.x, hock.y, 11);
  hockGradient.addColorStop(0, colors.light); hockGradient.addColorStop(0.6, colors.mid); hockGradient.addColorStop(1, colors.dark);
  ctx.beginPath(); ctx.arc(hock.x, hock.y, 9.8, 0, TAU);
  ctx.fillStyle = hockGradient; ctx.fill(); ctx.strokeStyle = colors.ink; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(hock.x, hock.y, 7.2, -2.6, -1.3);
  ctx.strokeStyle = colors.highlight; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(ankle.x, ankle.y, 6.4, 0, TAU);
  ctx.fillStyle = colors.joint; ctx.fill(); ctx.strokeStyle = colors.ink; ctx.lineWidth = 2.3; ctx.stroke();
  ctx.beginPath(); ctx.arc(ankle.x - 1.5, ankle.y - 2.2, 2.0, 0, TAU);
  ctx.fillStyle = 'rgba(255, 244, 212, 0.42)'; ctx.fill();

  // 蹼足：从踝到踏板接触点，三趾之间有蹼膜
  const footGradient = ctx.createLinearGradient(ankle.x, ankle.y - 4, foot.sole.x, foot.sole.y + 6);
  footGradient.addColorStop(0, colors.light); footGradient.addColorStop(0.48, colors.mid); footGradient.addColorStop(1, colors.dark);
  fillClosed(ctx, foot.outline, footGradient, { smooth: true, perSegment: 8 });
  withClosedClip(ctx, foot.outline, () => {
    const webHighlight = ctx.createLinearGradient(foot.ankle.x, foot.ankle.y, foot.toe.x, foot.toe.y);
    webHighlight.addColorStop(0, 'rgba(255, 240, 200, 0.42)'); webHighlight.addColorStop(0.55, 'rgba(255, 240, 200, 0.06)'); webHighlight.addColorStop(1, 'rgba(110, 50, 20, 0.32)');
    ctx.fillStyle = webHighlight; ctx.fillRect(foot.heel.x - 40, foot.ankle.y - 20, 130, 86);
    for (const toe of foot.toes) {
      ctx.beginPath();
      const p0 = toe.base, p1 = toe.mid, p2 = toe.tip;
      ctx.moveTo(p0.x, p0.y);
      ctx.quadraticCurveTo(p1.x, p1.y - 2.5, p2.x, p2.y);
      ctx.strokeStyle = colors.scale; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p0.x + 1.2, p0.y + 1.2);
      ctx.quadraticCurveTo(p1.x + 1.2, p1.y - 1.0, p2.x, p2.y + 1.2);
      ctx.strokeStyle = 'rgba(255, 232, 186, 0.35)'; ctx.lineWidth = 1.0; ctx.stroke();
    }
  }, true, 8);
  strokeClosedOutline(ctx, foot.outline, colors.ink, 2.8, true, 8);
  for (const toe of foot.toes) {
    const tip = toe.tip;
    ctx.beginPath();
    ctx.moveTo(tip.x - 1.8, tip.y - 3.2);
    ctx.quadraticCurveTo(tip.x + 4.4, tip.y - 0.6, tip.x + 3.2, tip.y + 2.1);
    ctx.quadraticCurveTo(tip.x + 1.6, tip.y + 1.4, tip.x - 0.8, tip.y + 0.6);
    ctx.closePath();
    ctx.fillStyle = far ? '#3c3027' : '#3b2a1c'; ctx.fill();
    ctx.strokeStyle = colors.ink; ctx.lineWidth = 1.1; ctx.stroke();
  }
  ctx.restore();
}

/** 单侧羽翼：黑色初级飞羽在后，象牙白覆羽在前，翼手扣在车把握点上。 */
export function drawWing(ctx, wing, options = {}) {
  const far = Boolean(options.far);
  const palette = far ? {
    featherLight: '#45525a', featherMid: '#2e3940', featherDark: '#1c242b', featherInk: '#121a20',
    shaft: 'rgba(180, 188, 184, 0.3)', sheen: 'rgba(140, 162, 168, 0.3)', barb: 'rgba(190, 200, 198, 0.18)',
    covLight: '#f1e9d9', covMid: '#e2d7c3', covShade: '#c6b89f', covOutline: '#4b4a40',
    line: 'rgba(108, 95, 75, 0.48)', shadow: 'rgba(45, 35, 20, 0.12)', highlight: 'rgba(255, 255, 250, 0.4)',
  } : {
    featherLight: '#3e5565', featherMid: '#263845', featherDark: '#131e26', featherInk: '#0c151b',
    shaft: 'rgba(198, 220, 232, 0.48)', sheen: 'rgba(141, 184, 205, 0.4)', barb: 'rgba(162, 192, 207, 0.24)',
    covLight: C.ivoryLight, covMid: C.ivory, covShade: C.ivoryShade, covOutline: C.ink,
    line: 'rgba(124, 106, 83, 0.5)', shadow: 'rgba(46, 36, 22, 0.17)', highlight: 'rgba(255, 255, 250, 0.62)',
  };
  const pts = wing.covertsOutline;
  ctx.save();

  if (!far) {
    const shadowPts = pts.map((p) => ({ x: p.x + 3.2, y: p.y + 5.2 }));
    fillClosed(ctx, shadowPts, palette.shadow, { smooth: true, perSegment: 9 });
  }

  // 黑色飞羽：从最靠后的羽片向前叠压
  for (let i = wing.primaries.length - 1; i >= 0; i -= 1) {
    drawFeather(ctx, wing.primaries[i], {
      fillLight: palette.featherLight, fillMid: palette.featherMid, fillDark: palette.featherDark,
      outline: palette.featherInk, outlineWidth: far ? 1.9 : 2.35,
      shaft: palette.shaft, shaftWidth: far ? 1.05 : 1.35,
      highlight: palette.sheen,
      barbs: { color: palette.barb, count: 7, alpha: 1, width: 0.8 },
    });
  }

  // 象牙白覆羽
  const covGradient = ctx.createLinearGradient(wing.shoulder.x - 20, wing.shoulder.y - 10, wing.wrist.x + 15, wing.wrist.y + 20);
  covGradient.addColorStop(0, palette.covLight); covGradient.addColorStop(0.55, palette.covMid); covGradient.addColorStop(1, palette.covShade);
  fillClosed(ctx, pts, covGradient, { smooth: true, perSegment: 9 });
  withClosedClip(ctx, pts, () => {
    const cx = (wing.shoulder.x + wing.hand.x) / 2 - 6;
    const cy = (wing.shoulder.y + wing.hand.y) / 2 + 26;
    const shade = ctx.createRadialGradient(cx - 12, cy, 4, cx, cy, 112);
    shade.addColorStop(0, far ? 'rgba(104, 92, 72, 0.32)' : 'rgba(126, 104, 78, 0.4)');
    shade.addColorStop(0.6, 'rgba(126, 104, 78, 0.12)'); shade.addColorStop(1, 'rgba(126, 104, 78, 0)');
    ctx.fillStyle = shade; ctx.fillRect(-440, 0, 1880, 1000);
    // 肩部受光
    const light = ctx.createRadialGradient(wing.shoulder.x - 6, wing.shoulder.y + 24, 2, wing.shoulder.x - 6, wing.shoulder.y + 24, 72);
    light.addColorStop(0, palette.highlight); light.addColorStop(1, 'rgba(255, 255, 250, 0)');
    ctx.fillStyle = light; ctx.fillRect(-440, 0, 1880, 1000);

    if (far) {
      scallopRow(ctx, quadraticGuide(pts[1], pts[13], pts[6]), { count: 4, depth: 7.5, color: palette.line, alpha: 0.75, lineWidth: 1.4 });
      scallopRow(ctx, quadraticGuide(pts[4], pts[11], pts[8]), { count: 3, depth: 7, color: palette.line, alpha: 0.62, lineWidth: 1.3 });
    } else {
      scallopRow(ctx, quadraticGuide(pts[1], pts[14], pts[7]), { count: 5, depth: 9, color: '#75634e', alpha: 0.78, lineWidth: 1.8 });
      scallopRow(ctx, quadraticGuide(pts[4], pts[13], pts[10]), { count: 4, depth: 9.5, color: '#75634e', alpha: 0.72, lineWidth: 1.7 });
      scallopRow(ctx, quadraticGuide(pts[0], pts[17], pts[5]), { count: 3, depth: 8, color: '#75634e', alpha: 0.6, lineWidth: 1.6, biasDown: false });
      // 翼手处的小羽指
      strokeOpen(ctx, [pts[8], { x: pts[9].x - 1, y: pts[9].y + 3 }, pts[10]], '#6f5f4b', 2.2, { alpha: 0.85 });
      strokeOpen(ctx, [pts[7], { x: pts[8].x - 3, y: pts[8].y + 6 }, { x: pts[10].x - 2, y: pts[10].y - 1 }], '#6f5f4b', 1.7, { alpha: 0.6 });
      // 前缘高光
      strokeOpen(ctx, [pts[1], pts[2], pts[3]], palette.highlight, 2.8, { alpha: 0.62, perSegment: 8 });
    }
  }, true, 9);
  strokeClosedOutline(ctx, pts, palette.covOutline, far ? 2.3 : 2.95, true, 9);
  ctx.restore();
}

function drawTail(ctx, pose) {
  const feathers = pose.pelican.tailFeathers;
  for (let i = feathers.length - 1; i >= 0; i -= 1) {
    drawFeather(ctx, feathers[i], {
      fillLight: i % 2 === 0 ? '#fcf8ee' : '#f7f0e1', fillMid: '#efe5d2', fillDark: '#cbbca2',
      outline: C.ink, outlineWidth: 2.25, shaft: 'rgba(128, 110, 86, 0.55)', shaftWidth: 1.25,
      highlight: 'rgba(255, 255, 255, 0.5)',
    });
  }
}

function drawNeck(ctx, pose) {
  const neck = pose.pelican.neck;
  ctx.save();
  const gradient = ctx.createLinearGradient(neck.base.x - 22, neck.base.y + 4, neck.head.x + 14, neck.head.y - 6);
  gradient.addColorStop(0, '#f8f1e2'); gradient.addColorStop(0.5, '#f7eedf'); gradient.addColorStop(1, '#eadcc7');
  fillClosed(ctx, neck.outline, gradient, { smooth: false });
  withClosedClip(ctx, neck.outline, () => {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); tracePolyline(ctx, neck.points.map((p) => ({ x: p.x + 6.5, y: p.y + 5.5 })), false);
    ctx.strokeStyle = 'rgba(154, 130, 98, 0.24)'; ctx.lineWidth = 19; ctx.stroke();
    ctx.beginPath(); tracePolyline(ctx, neck.points.slice(1, 12).map((p) => ({ x: p.x - 9, y: p.y + 1 })), false);
    ctx.strokeStyle = 'rgba(255, 254, 246, 0.55)'; ctx.lineWidth = 5; ctx.stroke();
    for (const i of [2, 4, 6, 8]) {
      const c = neck.points[i];
      const q = quadraticPoint(neck.left[i], { x: c.x, y: c.y + 7 }, neck.right[i], 0.62);
      ctx.beginPath(); ctx.arc(q.x, q.y, 8.5, 0.2, 1.25);
      ctx.strokeStyle = 'rgba(128, 108, 82, 0.32)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }, false);
  strokeClosedOutline(ctx, neck.outline, C.ink, 2.95, false);
  ctx.restore();
}

function drawTorso(ctx, pose) {
  const torso = pose.pelican.torso;
  const outline = torso.outline;
  ctx.save();
  const gradient = ctx.createLinearGradient(torso.center.x - 108, torso.center.y - 96, torso.center.x + 76, torso.center.y + 104);
  gradient.addColorStop(0, '#fffdf8'); gradient.addColorStop(0.4, '#f9f1e3'); gradient.addColorStop(0.72, '#eadcc6'); gradient.addColorStop(1, '#ccb99d');
  fillClosed(ctx, outline, gradient, { smooth: true, perSegment: 9 });
  withClosedClip(ctx, outline, () => {
    const bx = torso.belly.x - 14, by = torso.belly.y - 12;
    const shade = ctx.createRadialGradient(bx, by, 4, bx, by, 112);
    shade.addColorStop(0, 'rgba(136, 112, 84, 0.5)'); shade.addColorStop(0.55, 'rgba(136, 112, 84, 0.2)'); shade.addColorStop(1, 'rgba(136, 112, 84, 0)');
    ctx.fillStyle = shade; ctx.fillRect(-440, 0, 1880, 1000);
    const hx = torso.back.x + 22, hy = torso.back.y + 34;
    const light = ctx.createRadialGradient(hx, hy, 2, hx, hy, 98);
    light.addColorStop(0, 'rgba(255, 255, 250, 0.8)'); light.addColorStop(1, 'rgba(255, 255, 250, 0)');
    ctx.fillStyle = light; ctx.fillRect(-440, 0, 1880, 1000);

    const cosA = Math.cos(torso.angle), sinA = Math.sin(torso.angle);
    const T = (u, v) => ({
      x: torso.center.x + u * torso.rx * cosA - v * torso.ry * sinA,
      y: torso.center.y + u * torso.rx * sinA + v * torso.ry * cosA,
    });
    const rows = [
      { v: -0.36, a: -0.66, b: 0.5, bulge: 0.32, count: 5, depth: 7.5, alpha: 0.34 },
      { v: -0.08, a: -0.74, b: 0.5, bulge: 0.34, count: 6, depth: 8.5, alpha: 0.42 },
      { v: 0.24, a: -0.72, b: 0.36, bulge: 0.32, count: 5, depth: 8.2, alpha: 0.4 },
      { v: 0.54, a: -0.6, b: 0.16, bulge: 0.26, count: 4, depth: 7.2, alpha: 0.32 },
    ];
    for (const row of rows) {
      const mid = (row.a + row.b) / 2;
      const guide = quadraticGuide(T(row.a, row.v), T(mid, row.v + row.bulge), T(row.b, row.v));
      scallopRow(ctx, guide, { count: row.count, depth: row.depth, color: '#7c6a54', alpha: row.alpha, lineWidth: 1.55 });
    }
    // 腹部与胸口的短羽线
    for (let i = 0; i < 4; i += 1) {
      const p = T(0.42 + i * 0.09, 0.52 - i * 0.03);
      ctx.beginPath(); ctx.arc(p.x, p.y, 9.5, 0.3, 1.45);
      ctx.strokeStyle = 'rgba(116, 98, 76, 0.3)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.stroke();
    }
  }, true, 9);
  strokeClosedOutline(ctx, outline, C.ink, 3.15, true, 9);
  ctx.restore();
}

function drawCrest(ctx, pose) {
  const crest = pose.pelican.crest;
  for (let i = crest.length - 1; i >= 0; i -= 1) {
    drawFeather(ctx, crest[i], {
      fillLight: '#fffcf3', fillMid: '#f4ead8', fillDark: '#d1c1a7',
      outline: C.ink, outlineWidth: 2.15, shaft: 'rgba(128, 110, 86, 0.5)', shaftWidth: 1.15,
      highlight: 'rgba(255, 255, 255, 0.55)',
    });
  }
}

function drawEye(ctx, eye, far) {
  ctx.save();
  ctx.beginPath(); ctx.arc(eye.center.x, eye.center.y, eye.radius, 0, TAU);
  ctx.fillStyle = '#1c2725'; ctx.fill();
  const iris = ctx.createRadialGradient(eye.center.x - 1.6, eye.center.y - 1.7, 0.3, eye.center.x, eye.center.y, eye.irisRadius);
  iris.addColorStop(0, '#ffe995'); iris.addColorStop(0.55, C.eyeIris); iris.addColorStop(1, C.eyeIrisDark);
  ctx.beginPath(); ctx.arc(eye.center.x, eye.center.y, eye.irisRadius, 0, TAU);
  ctx.fillStyle = iris; ctx.fill();
  ctx.beginPath(); ctx.arc(eye.center.x + 0.5, eye.center.y + 0.3, eye.pupilRadius, 0, TAU);
  ctx.fillStyle = C.eyePupil; ctx.fill();
  ctx.beginPath(); ctx.arc(eye.glint.x, eye.glint.y, far ? 0.8 : 1.35, 0, TAU);
  ctx.fillStyle = '#fffdf4'; ctx.fill();
  ctx.beginPath(); ctx.arc(eye.center.x, eye.center.y, eye.radius + 0.4, 0.35, 1.3);
  ctx.strokeStyle = 'rgba(22, 33, 30, 0.5)'; ctx.lineWidth = far ? 1.0 : 1.45; ctx.lineCap = 'round'; ctx.stroke();
  ctx.restore();
}

function drawHead(ctx, pose) {
  const pel = pose.pelican;
  const h = pel.head;
  const eyes = pel.eyes;
  ctx.save();
  ctx.beginPath(); ctx.ellipse(h.center.x, h.center.y, h.rx, h.ry, h.angle, 0, TAU);
  const gradient = ctx.createRadialGradient(h.center.x - 10, h.center.y - 12, 2, h.center.x + 2, h.center.y + 3, 41);
  gradient.addColorStop(0, '#fffdf8'); gradient.addColorStop(0.55, '#f7eedf'); gradient.addColorStop(1, '#d7c7ae');
  ctx.fillStyle = gradient; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(h.center.x + 14, h.center.y + 12, 30, 0.4, 2.2);
  ctx.strokeStyle = 'rgba(150, 128, 100, 0.22)'; ctx.lineWidth = 13; ctx.stroke();
  // 颊部短羽
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(h.center.x - 18 + i * 7, h.center.y + 4 + i * 4, 7.5, 0.4, 1.8);
    ctx.strokeStyle = 'rgba(128, 108, 82, 0.34)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  ctx.restore();
  // 当前路径不随 save/restore 恢复：clip 子路径用完后重新构建头部椭圆，再描外轮廓。
  ctx.beginPath(); ctx.ellipse(h.center.x, h.center.y, h.rx, h.ry, h.angle, 0, TAU);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.95; ctx.stroke();

  // 近侧眼斑与双眼（远侧眼在喙根后方仅露出一部分）
  const patch = eyes.near.patch;
  ctx.save(); ctx.translate(patch.x, patch.y); ctx.rotate(patch.angle);
  ctx.beginPath(); ctx.ellipse(0, 0, patch.rx, patch.ry, 0, 0, TAU);
  ctx.fillStyle = 'rgba(244, 205, 150, 0.8)'; ctx.fill();
  ctx.strokeStyle = 'rgba(178, 124, 70, 0.36)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
  drawEye(ctx, eyes.far, true);
  drawEye(ctx, eyes.near, false);
  ctx.restore();
}

function drawBeak(ctx, pose) {
  const pel = pose.pelican;
  const { pouch, lowerBeak, upperBeak, beak } = pel;
  ctx.save();

  // 喉囊：金橙渐变 + 体积明暗 + 纵向褶皱
  const pouchGradient = ctx.createLinearGradient(pouch.base.x, pouch.base.y, pouch.bottom.x, pouch.bottom.y);
  pouchGradient.addColorStop(0, C.pouchLight); pouchGradient.addColorStop(0.42, C.pouch); pouchGradient.addColorStop(0.78, C.pouchMid); pouchGradient.addColorStop(1, C.pouchDark);
  fillClosed(ctx, pouch.outline, pouchGradient, { smooth: true, perSegment: 10 });
  withClosedClip(ctx, pouch.outline, () => {
    const shade = ctx.createRadialGradient(pouch.bottom.x - 8, pouch.bottom.y + 4, 2, pouch.bottom.x, pouch.bottom.y, 56);
    shade.addColorStop(0, 'rgba(150, 72, 26, 0.52)'); shade.addColorStop(0.6, 'rgba(150, 72, 26, 0.16)'); shade.addColorStop(1, 'rgba(150, 72, 26, 0)');
    ctx.fillStyle = shade; ctx.fillRect(-440, 0, 1880, 1000);
    const light = ctx.createRadialGradient(pouch.base.x + 28, pouch.base.y + 22, 2, pouch.base.x + 28, pouch.base.y + 22, 66);
    light.addColorStop(0, 'rgba(255, 242, 184, 0.58)'); light.addColorStop(1, 'rgba(255, 242, 184, 0)');
    ctx.fillStyle = light; ctx.fillRect(-440, 0, 1880, 1000);
    const ob = pouch.outline;
    const spans = [
      [0.2, ob[2], { x: ob[2].x - 12, y: ob[2].y - 2 }],
      [0.42, ob[3], { x: ob[3].x - 10, y: ob[3].y - 7 }],
      [0.56, ob[4], { x: ob[4].x - 12, y: ob[4].y - 9 }],
      [0.72, ob[6], { x: ob[6].x - 6, y: ob[6].y - 4 }],
    ];
    for (const [t, end, ctrl] of spans) {
      const a = along(pouch.base, pouch.tip, t);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(ctrl.x, ctrl.y, end.x, end.y);
      ctx.strokeStyle = 'rgba(150, 78, 30, 0.26)'; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(a.x + 3.2, a.y + 1);
      ctx.quadraticCurveTo(ctrl.x + 3.4, ctrl.y, end.x - 2, end.y - 3);
      ctx.strokeStyle = 'rgba(255, 242, 194, 0.32)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
    }
    // 囊底柔和高光
    ctx.beginPath();
    ctx.ellipse(pouch.bottom.x - 6, pouch.bottom.y - 10, 24, 7, -0.35, 0, TAU);
    ctx.fillStyle = 'rgba(255, 228, 160, 0.22)'; ctx.fill();
  }, true, 10);
  strokeClosedOutline(ctx, pouch.outline, C.pouchInk, 2.95, true, 10);

  // 下喙薄边，盖住喉囊上缘
  const lowerGradient = ctx.createLinearGradient(lowerBeak.outline[0].x, lowerBeak.outline[0].y, lowerBeak.tip.x, lowerBeak.tip.y + 4);
  lowerGradient.addColorStop(0, C.beakLight); lowerGradient.addColorStop(0.5, C.beak); lowerGradient.addColorStop(1, C.beakMid);
  fillClosed(ctx, lowerBeak.outline, lowerGradient, { smooth: true, perSegment: 8, stroke: C.beakInk, lineWidth: 2.45 });

  // 上喙：长而略弯，尖端带钩
  const upperGradient = ctx.createLinearGradient(upperBeak.outline[0].x, upperBeak.outline[0].y, upperBeak.tip.x, upperBeak.tip.y);
  upperGradient.addColorStop(0, '#ffe9a8'); upperGradient.addColorStop(0.45, '#f9c361'); upperGradient.addColorStop(0.82, C.beakMid); upperGradient.addColorStop(1, '#e58d3a');
  fillClosed(ctx, upperBeak.outline, upperGradient, { smooth: true, perSegment: 9 });
  withClosedClip(ctx, upperBeak.outline, () => {
    const ob = upperBeak.outline;
    // 脊线亮带
    strokeOpen(ctx, upperBeak.ridge.map((p) => ({ x: p.x, y: p.y + 3.2 })), 'rgba(255, 249, 214, 0.62)', 2.7, { alpha: 0.85, perSegment: 9 });
    // 下缘暗带
    strokeOpen(ctx, [ob[9], ob[8], ob[7], ob[6]], 'rgba(132, 72, 28, 0.42)', 4.2, { alpha: 0.9, perSegment: 8 });
    // 喙尖钩的焦糖色
    const tipShade = ctx.createLinearGradient(ob[3].x, ob[3].y, ob[5].x, ob[5].y);
    tipShade.addColorStop(0, 'rgba(178, 86, 30, 0)'); tipShade.addColorStop(1, 'rgba(178, 86, 30, 0.45)');
    ctx.fillStyle = tipShade; ctx.fillRect(ob[3].x - 10, ob[3].y - 20, 70, 70);
  }, true, 9);
  strokeClosedOutline(ctx, upperBeak.outline, C.beakInk, 2.95, true, 9);
  // 上喙钩尖加深并加一点亮边
  ctx.beginPath();
  ctx.moveTo(upperBeak.outline[3].x + 6, upperBeak.outline[3].y + 3);
  ctx.quadraticCurveTo(beak.hookTip.x - 4, beak.hookTip.y - 8, beak.hookTip.x - 2, beak.hookTip.y - 1);
  ctx.strokeStyle = 'rgba(255, 238, 178, 0.5)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.stroke();

  // 鼻孔与纵向细沟
  const nostril = beak.nostril;
  ctx.save(); ctx.translate(nostril.x, nostril.y); ctx.rotate(nostril.angle);
  ctx.beginPath(); ctx.ellipse(0, 0, nostril.rx, nostril.ry, 0, 0, TAU);
  ctx.fillStyle = 'rgba(110, 64, 30, 0.72)'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(-1, -0.8, nostril.rx * 0.72, nostril.ry * 0.45, 0, 0, TAU);
  ctx.fillStyle = 'rgba(255, 240, 188, 0.4)'; ctx.fill();
  ctx.restore();
  strokeOpen(ctx, [{ x: nostril.x + nostril.rx + 4, y: nostril.y + 3.5 }, { x: nostril.x + 42, y: nostril.y + 8.5 }, { x: upperBeak.tip.x - 50, y: upperBeak.tip.y - 8 }], 'rgba(108, 64, 30, 0.36)', 1.5, { alpha: 0.9 });
  ctx.restore();
}

/** 鹈鹕主体（供场景分层绘制）：尾羽 → 颈 → 躯干 → 远翼 → 近翼 → 冠羽 → 头眼 → 喙囊。 */
export function drawPelicanBody(ctx, pose, options = {}) {
  ctx.save();
  drawTail(ctx, pose);
  drawNeck(ctx, pose);
  drawTorso(ctx, pose);
  if (options.farWing !== false) drawWing(ctx, pose.pelican.wings.far, { far: true });
  drawWing(ctx, pose.pelican.wings.near, { far: false });
  drawCrest(ctx, pose);
  drawHead(ctx, pose);
  drawBeak(ctx, pose);
  ctx.restore();
}

/** 独立绘制整只鹈鹕（远翼、双腿、主体）。 */
export function drawPelican(ctx, pose, options = {}) {
  ctx.save();
  drawLeg(ctx, pose.pelican.legs.far, { far: true });
  drawLeg(ctx, pose.pelican.legs.near, { far: false });
  drawPelicanBody(ctx, pose, options);
  ctx.restore();
}
