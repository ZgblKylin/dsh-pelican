/**
 * s07 玛雅抄本（约 1200）——树皮纸折页、玛雅蓝与朱砂。
 * 远景：阶梯神庙、羽蛇与日轮；中景：方块字柱、历法神盾、书吏猴；路面：红黑几何地平带。
 * 主体：大眼羽冠奇鸟 + 几何纹单车（从 computePose(t) 取共享姿势）；
 * 小梗：右侧专栏以玛雅点(1)横(5)数字实时记录踏板圈数（与曲轴同步，每秒 +1）。
 * 全部纹理为确定性 seededRandom / fbm 生成，静态大图缓存于 kit.getCached。
 */
import {
  clamp, lerp, smoothstep, TAU, seededRandom, fbm2D, hash01,
  getCached, makeCanvas, drawText, withAlpha, traceSmooth, roundRectPath,
} from '../kit/index.js';
import {
  computePose, bodyPath, headPath, wingPath, tailPath, pouchPath,
  upperBillPath, lowerBillPath, featherPath, spokeSegments, smoothPath,
} from '../rig/index.js';

const LEFT = -3500 / 9, VW = 1778;
// 独立远景层（阶梯神庙/星体/羽蛇天幕）：慢速视差 0.40×，横向出血 ±600
const FAR_F = 0.40, FAR_PAD = 600;
const FAR_LEFT = LEFT - FAR_PAD, FAR_W = VW + FAR_PAD * 2, FAR_RIGHT = FAR_LEFT + FAR_W;
const INK = '#211b16';
const BLUE = '#2f7892', BLUE_D = '#215a72', BLUE_L = '#4a9bb0', SKY1 = '#3f8499', SKY2 = '#285b73';
const RED = '#b23a29', RED_D = '#8b2b1f', RED_L = '#cf5a3a';
const OCHRE = '#dfa844', OCHRE_L = '#f0cd80', CREAM = '#f4e6c3';
const JADE = '#2f8a6e', JADE_D = '#1f6355';
const BROWN = '#5a3c26';
const TAU_ = Math.PI * 2;
function circle(g, x, y, r, fill, stroke, lw) {
  g.beginPath(); g.arc(x, y, r, 0, TAU_);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); }
}
function stepRectPath(g, x, y, w, h, s) {
  g.beginPath();
  g.moveTo(x + s, y); g.lineTo(x + w - s, y); g.lineTo(x + w - s, y + s); g.lineTo(x + w, y + s);
  g.lineTo(x + w, y + h - s); g.lineTo(x + w - s, y + h - s); g.lineTo(x + w - s, y + h); g.lineTo(x + s, y + h);
  g.lineTo(x + s, y + h - s); g.lineTo(x, y + h - s); g.lineTo(x, y + s); g.lineTo(x + s, y + s); g.closePath();
}

/* ============================== 静态背景（缓存） ============================== */

const FOLDS = [-194, 3, 333, 666, 1000];

function paintPaper(g) {
  const gr = g.createLinearGradient(0, 0, 0, 1000);
  gr.addColorStop(0, '#ecd9ac'); gr.addColorStop(0.45, '#e7d0a0'); gr.addColorStop(1, '#dcc088');
  g.fillStyle = gr; g.fillRect(LEFT, 0, VW, 1000);
  // 大块树皮纸色差（低分辨率 fbm 放大）
  const nw = 444, nh = 250;
  const nc = makeCanvas(nw, nh), ng = nc.getContext('2d');
  const im = ng.createImageData(nw, nh);
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
    const v = fbm2D(i * 0.024, j * 0.04, 711, 3);
    const k = (v - 0.5) * 2; const idx = (j * nw + i) * 4;
    if (k >= 0) { im.data[idx] = 255; im.data[idx + 1] = 246; im.data[idx + 2] = 218; im.data[idx + 3] = Math.min(255, k * 90); }
    else { im.data[idx] = 112; im.data[idx + 1] = 76; im.data[idx + 2] = 32; im.data[idx + 3] = Math.min(255, -k * 105); }
  }
  ng.putImageData(im, 0, 0);
  g.imageSmoothingEnabled = true;
  g.drawImage(nc, LEFT, 0, VW, 1000);
  // 树皮纤维：数千条短绒
  const rng = seededRandom(7181);
  g.save(); g.lineCap = 'round';
  for (let i = 0; i < 3400; i++) {
    const x = LEFT + rng() * VW, y = rng() * 1000, len = 5 + rng() * 46;
    const ang = (rng() - 0.5) * 0.42 + (rng() < 0.12 ? Math.PI / 2 : 0);
    g.strokeStyle = rng() < 0.55 ? withAlpha('#8a642f', 0.05 + rng() * 0.11) : withAlpha('#fff3d2', 0.07 + rng() * 0.12);
    g.lineWidth = 0.45 + rng() * 1.1;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + (rng() - 0.5) * 8, y + Math.sin(ang) * len * 0.5 + (rng() - 0.5) * 8, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  }
  for (let i = 0; i < 90; i++) {
    const x = LEFT + rng() * VW, y = rng() * 1000, len = 60 + rng() * 170;
    g.strokeStyle = withAlpha('#6f4b22', 0.05 + rng() * 0.06); g.lineWidth = 1.2 + rng() * 1.8;
    g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + len * 0.3, y - 5 + rng() * 10, x + len * 0.7, y + (rng() - 0.5) * 14, x + len, y + (rng() - 0.5) * 10); g.stroke();
  }
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = rng() < 0.5 ? withAlpha('#6d4a22', 0.06 + rng() * 0.12) : withAlpha('#fff3d6', 0.08 + rng() * 0.12);
    g.beginPath(); g.arc(LEFT + rng() * VW, rng() * 1000, 0.5 + rng() * 1.5, 0, TAU_); g.fill();
  }
  g.restore();
}

function paintFoldShade(g) {
  for (const fx of FOLDS) {
    const gr = g.createLinearGradient(fx, 0, fx + 34, 0);
    gr.addColorStop(0, 'rgba(70,42,14,0.20)'); gr.addColorStop(0.35, 'rgba(70,42,14,0.07)'); gr.addColorStop(1, 'rgba(70,42,14,0)');
    g.fillStyle = gr; g.fillRect(fx, 0, 34, 1000);
    const gl = g.createLinearGradient(fx - 20, 0, fx, 0);
    gl.addColorStop(0, 'rgba(255,246,220,0)'); gl.addColorStop(1, 'rgba(255,246,220,0.20)');
    g.fillStyle = gl; g.fillRect(fx - 20, 0, 20, 1000);
    g.strokeStyle = 'rgba(55,34,12,0.38)'; g.lineWidth = 2; g.beginPath(); g.moveTo(fx, 0); g.lineTo(fx, 1000); g.stroke();
    g.strokeStyle = 'rgba(255,245,215,0.5)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(fx + 2.4, 0); g.lineTo(fx + 2.4, 1000); g.stroke();
  }
}

function paintStrips(g) {
  // 顶 / 底 朱砂边饰带
  g.fillStyle = RED; g.fillRect(LEFT, 0, VW, 16);
  g.fillStyle = INK; g.fillRect(LEFT, 16, VW, 3);
  for (let x = Math.floor(LEFT / 44) * 44; x < 1390; x += 44) {
    g.fillStyle = OCHRE_L; g.fillRect(x + 8, 4, 12, 8);
    g.fillStyle = CREAM; g.beginPath(); g.arc(x + 31, 8, 3.4, 0, TAU_); g.fill();
    g.fillStyle = INK; g.fillRect(x + 40, 5, 2.5, 6);
  }
  g.fillStyle = INK; g.fillRect(LEFT, 979, VW, 3);
  g.fillStyle = RED; g.fillRect(LEFT, 984, VW, 16);
  for (let x = Math.floor(LEFT / 44) * 44; x < 1390; x += 44) {
    g.fillStyle = OCHRE_L; g.fillRect(x + 12, 988, 14, 8);
    g.fillStyle = INK; g.fillRect(x + 32, 989, 8, 6);
  }
}

function paintSun(g, cx, cy, R) {
  g.save(); g.translate(cx, cy);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU_ - Math.PI / 2; const long = i % 2 === 0;
    const r0 = R + 7, r1 = R + (long ? 30 : 19), w = 0.085;
    g.beginPath(); g.moveTo(Math.cos(a - w) * r0, Math.sin(a - w) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a + w) * r0, Math.sin(a + w) * r0); g.closePath();
    g.fillStyle = long ? RED : OCHRE; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6; g.stroke();
  }
  circle(g, 0, 0, R, OCHRE, INK, 4.2);
  circle(g, 0, 0, R * 0.76, RED, INK, 3.4);
  circle(g, 0, 0, R * 0.5, OCHRE_L, INK, 3);
  // 四瓣 kin 花
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; circle(g, Math.cos(a) * R * 0.24, Math.sin(a) * R * 0.24, R * 0.15, CREAM, INK, 2.6); }
  circle(g, 0, 0, R * 0.11, INK);
  g.restore();
}

function paintPyramid(g, cx, baseY, halfBase, steps, stepH, main, shade, accent) {
  for (let k = 0; k < steps; k++) {
    const hw = halfBase * (1 - k * 0.155);
    const y = baseY - (k + 1) * stepH;
    g.fillStyle = main; g.fillRect(cx - hw, y, hw * 2, stepH);
    g.fillStyle = shade; g.fillRect(cx, y, hw, stepH);
    g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(cx - hw, y, hw * 2, stepH);
    if (k === 1 || k === steps - 2) { g.fillStyle = accent; g.fillRect(cx - hw + 5, y + 4, hw * 2 - 10, 4.5); }
    // 石阶横缝
    g.strokeStyle = withAlpha(INK, 0.25); g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx - hw + 4, y + stepH * 0.62); g.lineTo(cx + hw - 4, y + stepH * 0.62); g.stroke();
  }
  const topHw = halfBase * (1 - (steps - 1) * 0.155);
  const topY = baseY - steps * stepH;
  // 中央阶梯
  g.beginPath(); g.moveTo(cx - 15, baseY); g.lineTo(cx + 15, baseY); g.lineTo(cx + 6, topY); g.lineTo(cx - 6, topY); g.closePath();
  g.fillStyle = OCHRE_L; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6; g.stroke();
  g.strokeStyle = withAlpha(INK, 0.55); g.lineWidth = 1.6;
  for (let s = 1; s < steps * 2; s++) { const hw = 15 - (s / (steps * 2)) * 9; const y = baseY - s * stepH / 2; g.beginPath(); g.moveTo(cx - hw, y); g.lineTo(cx + hw, y); g.stroke(); }
  // 顶殿 + 屋脊冠
  const tw = topHw * 1.5;
  g.fillStyle = accent; g.fillRect(cx - tw / 2, topY - 25, tw, 25); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(cx - tw / 2, topY - 25, tw, 25);
  g.fillStyle = INK; g.beginPath(); g.moveTo(cx - 7, topY); g.lineTo(cx - 7, topY - 14); g.quadraticCurveTo(cx, topY - 24, cx + 7, topY - 14); g.lineTo(cx + 7, topY); g.closePath(); g.fill();
  g.fillStyle = main; g.fillRect(cx - tw * 0.32, topY - 42, tw * 0.64, 17); g.strokeStyle = INK; g.lineWidth = 2.8; g.strokeRect(cx - tw * 0.32, topY - 42, tw * 0.64, 17);
  circle(g, cx - 9, topY - 33, 3.6, INK); circle(g, cx + 9, topY - 33, 3.6, INK); g.fillStyle = INK; g.fillRect(cx - 2.5, topY - 37, 5, 9);
  // 台阶两端的火盆
  circle(g, cx - halfBase + 6, baseY - 6, 7, OCHRE_L, INK, 2.6); circle(g, cx + halfBase - 6, baseY - 6, 7, OCHRE_L, INK, 2.6);
}

function paintSerpent(g, y0, x0 = 22, x1 = 980, hx0 = 46, hx1 = 956) {
  const pts = []; for (let x = x0; x <= x1; x += 8) pts.push([x, y0 + Math.sin((x - x0) / 58) * 11]);
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  // 羽冠小羽（背后）
  for (let i = 3; i < pts.length - 3; i += 7) {
    const p = pts[i]; g.strokeStyle = INK; g.lineWidth = 7.5; g.beginPath(); g.moveTo(p[0], p[1] - 7); g.lineTo(p[0] - 5, p[1] - 22); g.stroke();
    g.strokeStyle = i % 2 ? OCHRE : JADE; g.lineWidth = 4; g.beginPath(); g.moveTo(p[0], p[1] - 7); g.lineTo(p[0] - 5, p[1] - 22); g.stroke();
  }
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.strokeStyle = INK; g.lineWidth = 23; g.stroke();
  g.strokeStyle = JADE; g.lineWidth = 16; g.stroke();
  g.strokeStyle = OCHRE_L; g.lineWidth = 3; g.setLineDash([10, 14]); g.stroke(); g.setLineDash([]);
  // 鳞纹
  g.strokeStyle = withAlpha(INK, 0.65); g.lineWidth = 2.2;
  for (let i = 6; i < pts.length - 4; i += 5) { const p = pts[i]; g.beginPath(); g.arc(p[0], p[1] + 6, 8, 0.15, Math.PI - 0.15); g.stroke(); }
  g.restore();
  paintSerpentHead(g, hx0, y0 + Math.sin((hx0 - x0) / 58) * 11, 1); paintSerpentHead(g, hx1, y0 + Math.sin((hx1 - x0) / 58) * 11, -1);
}
function paintSerpentHead(g, x, y, dir) {
  g.save(); g.translate(x, y); g.scale(dir, 1);
  // 头冠羽
  for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-18 - i * 5, -10); g.quadraticCurveTo(-36 - i * 5, -26 - i * 3, -52 - i * 4, -20 - i * 4); g.quadraticCurveTo(-36 - i * 4, -14 - i * 2, -18 - i * 5, -4); g.closePath(); g.fillStyle = i % 2 ? OCHRE : JADE; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6; g.stroke(); }
  // 头
  g.beginPath(); g.moveTo(-24, -18); g.quadraticCurveTo(6, -26, 30, -12); g.lineTo(46, -4); g.quadraticCurveTo(52, 4, 40, 10); g.lineTo(10, 16); g.quadraticCurveTo(-16, 20, -28, 6); g.closePath();
  g.fillStyle = JADE; g.fill(); g.strokeStyle = INK; g.lineWidth = 3.6; g.stroke();
  // 张嘴 + 信子
  g.beginPath(); g.moveTo(16, 8); g.lineTo(42, 6); g.quadraticCurveTo(34, 18, 16, 14); g.closePath(); g.fillStyle = RED_D; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6; g.stroke();
  g.strokeStyle = RED; g.lineWidth = 3; g.beginPath(); g.moveTo(38, 10); g.quadraticCurveTo(52, 14, 50, 22); g.lineTo(58, 20); g.moveTo(50, 22); g.lineTo(46, 30); g.stroke();
  circle(g, 8, -6, 9.5, CREAM, INK, 3); circle(g, 10, -6, 4.4, INK); circle(g, 8, -9, 1.8, CREAM);
  // 牙
  g.fillStyle = CREAM; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(22 + i * 7, 6); g.lineTo(25 + i * 7, 13); g.lineTo(28 + i * 7, 6); g.closePath(); g.fill(); }
  // 鼻须
  g.strokeStyle = INK; g.lineWidth = 2.4; g.beginPath(); g.moveTo(30, -12); g.quadraticCurveTo(44, -22, 36, -28); g.stroke();
  g.restore();
}

/* 远景天幕（独立视差层）：星体、阶梯神庙、日轮与羽蛇 */
function starShape(g, x, y, r, fill) {
  g.fillStyle = fill; g.beginPath();
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; const rr = k % 2 === 0 ? r : r * 0.36; const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr; if (k === 0) g.moveTo(px, py); else g.lineTo(px, py); }
  g.closePath(); g.fill();
}

function paintSkyFar(g) {
  g.save();
  const gr = g.createLinearGradient(0, 142, 0, 470); gr.addColorStop(0, SKY1); gr.addColorStop(1, SKY2);
  g.fillStyle = gr; g.fillRect(FAR_LEFT, 142, FAR_W, 328);
  // 云纹扇贝：横贯远景出血区
  g.strokeStyle = withAlpha(CREAM, 0.16); g.lineWidth = 3;
  for (let row = 0; row < 4; row++) {
    const first = Math.floor(FAR_LEFT / 68) * 68 + (row % 2) * 34 - 68;
    for (let x = first; x < FAR_RIGHT + 68; x += 68) {
      const y = 170 + row * 46;
      g.beginPath(); g.arc(x, y, 22, 0.15, Math.PI - 0.15); g.stroke();
      g.beginPath(); g.arc(x - 12, y + 4, 11, 0.2, Math.PI - 0.2); g.stroke();
      g.beginPath(); g.arc(x + 12, y + 4, 11, 0.2, Math.PI - 0.2); g.stroke();
    }
  }
  // 星与金星符号：中心窗口保持原星图，两侧出血区补星
  const rng = seededRandom(9021);
  for (let i = 0; i < 26; i++) { const x = 40 + rng() * 920, y = 158 + rng() * 150; const r = 2.5 + rng() * 4.5; starShape(g, x, y, r, i % 3 === 0 ? OCHRE_L : withAlpha(CREAM, 0.8)); }
  const rg2 = seededRandom(9907);
  for (let i = 0; i < 150; i++) {
    const x = FAR_LEFT + 20 + rg2() * (FAR_W - 40), y = 158 + rg2() * 150, r = 2.5 + rg2() * 4.5; const fill = i % 3 === 0 ? OCHRE_L : withAlpha(CREAM, 0.8);
    if (x > 20 && x < 985) continue;
    starShape(g, x, y, r, fill);
  }
  paintSun(g, 430, 214, 46);
  // 两侧出血区的伴日/月轮（视差滚动时持续有天象可读）
  paintSun(g, -118, 226, 32);
  paintSun(g, 1150, 206, 36);
  // 阶梯神庙群（中心两座原位；两侧续画同体系金字塔）
  paintPyramid(g, -420, 462, 96, 5, 20, '#d9a146', '#b07a2f', RED);
  paintPyramid(g, -128, 460, 78, 4, 20, '#c25c37', '#94401f', OCHRE);
  paintPyramid(g, 132, 460, 108, 5, 21, '#d9a146', '#b07a2f', RED);
  paintPyramid(g, 868, 462, 108, 6, 19, '#c25c37', '#94401f', OCHRE);
  paintPyramid(g, 1132, 460, 86, 5, 20, '#d9a146', '#b07a2f', RED);
  paintPyramid(g, 1420, 462, 100, 4, 19, '#c25c37', '#94401f', OCHRE);
  // 羽蛇：中心一段原位，两侧延展成连续饰带
  paintSerpent(g, 434, -560, 18, -536, -4);
  paintSerpent(g, 434, 22, 980, 46, 956);
  paintSerpent(g, 434, 984, 1560, 1008, 1536);
  g.restore();
}

function paintSkyFrame(g) {
  // 天际带边线（世界坐标固定，压在视差天幕之上）
  g.fillStyle = RED; g.fillRect(24, 140, 954, 8); g.fillStyle = INK; g.fillRect(24, 148, 954, 2.2);
  g.fillStyle = RED; g.fillRect(24, 464, 954, 8); g.fillStyle = INK; g.fillRect(24, 461, 954, 2.2);
  // 边带上小珠
  for (let x = 34; x < 975; x += 20) { g.fillStyle = OCHRE_L; g.fillRect(x, 143, 8, 3); }
  g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(24.5, 140.5, 953, 326);
}

function glyphMotif(g, v, fg, ac, bg) {
  g.strokeStyle = fg; g.fillStyle = fg; g.lineWidth = 3.4; g.lineCap = 'round'; g.lineJoin = 'round';
  switch (v) {
    case 0: // Ahau 日花
      circle(g, 0, 0, 11, null, fg, 3.2);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; circle(g, Math.cos(a) * 12.5, Math.sin(a) * 12.5, 5.6, ac, fg, 2.4); }
      circle(g, 0, 0, 3.4, fg); break;
    case 1: // 人脸
      g.beginPath(); g.ellipse(0, -1, 13, 15, 0, 0, TAU_); g.stroke();
      circle(g, -5, -4, 2.1, fg); circle(g, 5, -4, 2.1, fg);
      g.beginPath(); g.moveTo(0, -3); g.lineTo(-2, 4); g.lineTo(2, 4); g.stroke();
      g.beginPath(); g.moveTo(-6, 9); g.lineTo(6, 9); g.stroke(); g.fillStyle = ac; g.fillRect(-2, 11, 4, 4); break;
    case 2: // Kin 十字花纹
      g.beginPath(); g.moveTo(0, -15); g.lineTo(15, 0); g.lineTo(0, 15); g.lineTo(-15, 0); g.closePath(); g.stroke();
      g.beginPath(); g.moveTo(0, -9); g.lineTo(0, 9); g.moveTo(-9, 0); g.lineTo(9, 0); g.stroke();
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; circle(g, Math.cos(a) * 16, Math.sin(a) * 16, 2.8, ac); } break;
    case 3: // 美洲豹爪印
      g.beginPath(); g.ellipse(0, 5, 11, 9, 0, 0, TAU_); g.fill();
      for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + (i - 1.5) * 0.5; circle(g, Math.cos(a) * 16, Math.sin(a) * 16, 4, ac, fg, 2); } break;
    case 4: // 羽蛇
      g.beginPath(); g.moveTo(-15, 10); g.bezierCurveTo(-4, -16, 4, 16, 15, -9); g.stroke();
      circle(g, 12, -10, 4.6, ac, fg, 2); g.beginPath(); g.moveTo(15, -8); g.lineTo(20, -3); g.moveTo(15, -8); g.lineTo(18, -14); g.stroke();
      g.beginPath(); g.moveTo(-16, 12); g.lineTo(-20, 17); g.stroke(); break;
    case 5: // 点横数字
      g.fillRect(-15, 5, 30, 7);
      for (let i = -1; i <= 1; i++) circle(g, i * 10, -8, 4.2, fg); break;
    case 6: // 螺旋贝纹
      g.beginPath(); for (let i = 0; i < 40; i++) { const a = i * 0.3, r = 2 + i * 0.36; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke();
      circle(g, 12, -12, 2.6, ac); break;
    case 7: // 天与地
      g.beginPath(); g.moveTo(-16, -6); g.lineTo(16, -6); g.stroke();
      for (let i = -1; i <= 1; i++) circle(g, i * 10, -13, 2.8, fg);
      for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-14 + i * 7, -2); g.lineTo(-14 + i * 7, 10); g.stroke(); }
      g.beginPath(); g.moveTo(-16, 14); g.lineTo(16, 14); g.stroke(); break;
    case 8: // 玉米
      g.beginPath(); g.moveTo(0, -16); g.quadraticCurveTo(10, -6, 7, 10); g.quadraticCurveTo(0, 16, -7, 10); g.quadraticCurveTo(-10, -6, 0, -16); g.stroke();
      for (let a = -1; a <= 1; a++) for (let b = 0; b < 3; b++) circle(g, a * 4.4, -5 + b * 5.5, 1.4, fg);
      g.beginPath(); g.moveTo(-6, 12); g.quadraticCurveTo(-16, 4, -16, -4); g.moveTo(6, 12); g.quadraticCurveTo(16, 4, 16, -4); g.stroke(); break;
    case 9: // 眼纹
      g.beginPath(); g.moveTo(-16, 2); g.quadraticCurveTo(0, -14, 16, 2); g.quadraticCurveTo(0, 14, -16, 2); g.stroke();
      circle(g, 0, 1, 4.6, ac, fg, 2.4); circle(g, 0, 1, 1.6, fg);
      g.beginPath(); g.moveTo(-14, -10); g.quadraticCurveTo(0, -17, 14, -11); g.stroke(); break;
    case 10: // 镜纹
      circle(g, 0, 0, 12, null, fg, 3.2);
      g.beginPath(); g.moveTo(-12, 0); g.lineTo(12, 0); g.moveTo(0, -12); g.lineTo(0, 12); g.stroke();
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; circle(g, Math.cos(a) * 16, Math.sin(a) * 16, 2.6, ac); } break;
    default: // 回纹
      g.beginPath(); g.moveTo(-15, 11); g.lineTo(-15, -9); g.lineTo(9, -9); g.lineTo(9, 4); g.lineTo(-5, 4); g.lineTo(-5, -2); g.stroke();
      circle(g, 14, 10, 3, ac); break;
  }
}
const GLYPH_BG = [OCHRE, BLUE, '#d27b45', CREAM, BLUE_L, RED];
function drawGlyphBlock(g, x, y, s, idx) {
  const bg = GLYPH_BG[idx % GLYPH_BG.length];
  roundRectPath(g, x, y, s, s, s * 0.16); g.fillStyle = bg; g.fill(); g.strokeStyle = INK; g.lineWidth = s * 0.06; g.stroke();
  roundRectPath(g, x + s * 0.075, y + s * 0.075, s * 0.85, s * 0.85, s * 0.11); g.strokeStyle = withAlpha(bg === CREAM ? INK : CREAM, 0.5); g.lineWidth = s * 0.024; g.stroke();
  g.save(); g.translate(x + s / 2, y + s / 2); g.scale(s / 60, s / 60);
  const light = bg === OCHRE || bg === CREAM || bg === '#d27b45';
  glyphMotif(g, idx % 12, light ? INK : CREAM, light ? RED : OCHRE_L, bg);
  g.restore();
}

function paintCalendar(g, cx, cy, R) {
  g.save();
  circle(g, cx, cy, R, CREAM, INK, 10);
  circle(g, cx, cy, R - 1.5, null, RED, 5);
  circle(g, cx, cy, R - 9, null, INK, 2.4);
  // 20 个日符方块
  const cols = [BLUE, RED, OCHRE, '#3f8a7a', '#7a4a2a'];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU_ - Math.PI / 2; const rr = R - 28;
    const bx = cx + Math.cos(a) * rr, by = cy + Math.sin(a) * rr;
    g.save(); g.translate(bx, by); g.rotate(a + Math.PI / 2);
    const bg = cols[i % cols.length]; roundRectPath(g, -10, -10, 20, 20, 4); g.fillStyle = bg; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6; g.stroke();
    g.fillStyle = (bg === OCHRE || bg === CREAM) ? INK : CREAM;
    if (i % 4 === 0) circle(g, 0, 0, 4, g.fillStyle);
    else if (i % 4 === 1) g.fillRect(-5, -2, 10, 4);
    else if (i % 4 === 2) { g.beginPath(); g.moveTo(0, -5); g.lineTo(5, 4); g.lineTo(-5, 4); g.closePath(); g.fill(); }
    else { g.beginPath(); g.moveTo(-4, -4); g.lineTo(4, 4); g.moveTo(4, -4); g.lineTo(-4, 4); g.strokeStyle = g.fillStyle; g.lineWidth = 2.4; g.stroke(); }
    g.restore();
  }
  // 内盘太阳神面
  circle(g, cx, cy, R - 50, BLUE, INK, 4.5);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.fillStyle = i % 2 ? OCHRE : RED; g.beginPath(); g.moveTo(cx + Math.cos(a - 0.12) * 22, cy + Math.sin(a - 0.12) * 22); g.lineTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34); g.lineTo(cx + Math.cos(a + 0.12) * 22, cy + Math.sin(a + 0.12) * 22); g.closePath(); g.fill(); }
  circle(g, cx, cy, 19, OCHRE_L, INK, 3.4);
  circle(g, cx - 6, cy - 7, 2.4, INK); circle(g, cx + 6, cy - 7, 2.4, INK);
  g.strokeStyle = INK; g.lineWidth = 2.6; g.beginPath(); g.moveTo(cx - 5, cy + 5); g.quadraticCurveTo(cx, cy + 10, cx + 5, cy + 5); g.stroke();
  // 顶部三角指针
  g.fillStyle = RED; g.beginPath(); g.moveTo(cx, cy - R - 16); g.lineTo(cx - 9, cy - R + 1); g.lineTo(cx + 9, cy - R + 1); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6; g.stroke();
  // 四个方向的小圆珠
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; circle(g, cx + Math.cos(a) * (R + 13), cy + Math.sin(a) * (R + 13), 5, OCHRE, INK, 2.4); }
  g.restore();
}

function leafPath(g, bx, by, tx, ty, w) {
  const dx = tx - bx, dy = ty - by, len = Math.hypot(dx, dy) || 1; const nx = -dy / len, ny = dx / len;
  g.beginPath(); g.moveTo(bx, by);
  g.quadraticCurveTo(bx + dx * 0.36 + nx * w, by + dy * 0.36 + ny * w, tx, ty);
  g.quadraticCurveTo(bx + dx * 0.40 - nx * w, by + dy * 0.40 - ny * w, bx, by); g.closePath();
}

function paintMonkeyScribe(g, ox, oy) {
  g.save(); g.translate(ox, oy);
  // 草席
  roundRectPath(g, -66, 70, 132, 12, 5); g.fillStyle = OCHRE; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  g.strokeStyle = withAlpha(INK, 0.5); g.lineWidth = 1.6; for (let i = -56; i < 60; i += 12) { g.beginPath(); g.moveTo(i, 74); g.lineTo(i + 7, 80); g.stroke(); }
  // 卷尾
  g.strokeStyle = INK; g.lineWidth = 14; g.lineCap = 'round'; g.beginPath(); g.moveTo(26, 48); g.bezierCurveTo(64, 42, 72, 4, 52, -8); g.bezierCurveTo(38, -16, 32, 0, 42, 4); g.stroke();
  g.strokeStyle = BROWN; g.lineWidth = 8; g.stroke();
  // 身体
  g.beginPath(); g.ellipse(0, 26, 35, 42, 0, 0, TAU_); g.fillStyle = BROWN; g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
  g.beginPath(); g.ellipse(-5, 32, 19, 26, 0, 0, TAU_); g.fillStyle = OCHRE_L; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.4; g.stroke();
  // 后腿与前脚
  g.beginPath(); g.ellipse(-26, 58, 23, 15, 0, 0, TAU_); g.fillStyle = BROWN; g.fill(); g.strokeStyle = INK; g.lineWidth = 3.4; g.stroke();
  g.beginPath(); g.ellipse(25, 58, 21, 14, 0, 0, TAU_); g.fillStyle = BROWN; g.fill(); g.stroke();
  g.beginPath(); g.ellipse(-34, 68, 13, 6, 0, 0, TAU_); g.fillStyle = OCHRE_L; g.fill(); g.stroke();
  // 头
  circle(g, 0, -34, 32, BROWN, INK, 4.2);
  circle(g, -31, -30, 12, OCHRE_L, INK, 3.2); circle(g, 31, -30, 12, OCHRE_L, INK, 3.2);
  circle(g, -31, -30, 4.6, BROWN); circle(g, 31, -30, 4.6, BROWN);
  g.beginPath(); g.ellipse(0, -26, 23, 21, 0, 0, TAU_); g.fillStyle = OCHRE_L; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.6; g.stroke();
  circle(g, -10, -34, 7.5, CREAM, INK, 2.6); circle(g, 10, -34, 7.5, CREAM, INK, 2.6);
  circle(g, -10, -33, 3.2, INK); circle(g, 10, -33, 3.2, INK);
  g.strokeStyle = INK; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-17, -43); g.quadraticCurveTo(-9, -48, -3, -43); g.moveTo(3, -43); g.quadraticCurveTo(9, -48, 17, -43); g.stroke();
  circle(g, -3, -24, 1.6, INK); circle(g, 3, -24, 1.6, INK);
  g.beginPath(); g.ellipse(0, -15, 8, 6, 0, 0, TAU_); g.fillStyle = RED; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.4; g.stroke();
  // 头带 + 羽冠
  roundRectPath(g, -27, -56, 54, 11, 5); g.fillStyle = RED; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.8; g.stroke();
  circle(g, -18, -50.5, 3.4, JADE); circle(g, 18, -50.5, 3.4, JADE);
  leafPath(g, -14, -54, -46, -100, 8); g.fillStyle = JADE; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  g.beginPath(); g.moveTo(-15, -57); g.quadraticCurveTo(-34, -76, -46, -100); g.strokeStyle = OCHRE_L; g.lineWidth = 1.8; g.stroke();
  leafPath(g, -4, -56, -13, -112, 8.5); g.fillStyle = BLUE; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  leafPath(g, 8, -56, 26, -106, 8); g.fillStyle = OCHRE; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  // 前伸的手与刻笔
  g.strokeStyle = INK; g.lineWidth = 14; g.beginPath(); g.moveTo(-22, 2); g.quadraticCurveTo(-42, 20, -56, 26); g.stroke();
  g.strokeStyle = BROWN; g.lineWidth = 8.5; g.stroke();
  circle(g, -58, 26, 7, OCHRE_L, INK, 2.8);
  g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(-59, 24); g.lineTo(-76, 46); g.stroke();
  // 小抄本（刻写中）
  g.save(); g.translate(-94, 43); g.rotate(-0.1);
  roundRectPath(g, -25, -16, 50, 32, 4); g.fillStyle = CREAM; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  g.beginPath(); g.moveTo(0, -16); g.lineTo(0, 16); g.stroke();
  g.fillStyle = RED; g.fillRect(-19, -10, 13, 4); g.fillRect(-19, -2, 13, 4); g.fillRect(6, -10, 13, 4); g.fillRect(6, -2, 13, 4);
  for (let i = 0; i < 3; i++) circle(g, -12 + i * 6, 8, 2, INK); g.fillStyle = INK; g.fillRect(6, 6, 13, 4);
  g.restore();
  // 笔筒
  roundRectPath(g, 46, 50, 22, 24, 4); g.fillStyle = OCHRE; g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(52, 52); g.lineTo(48, 32); g.moveTo(60, 52); g.lineTo(63, 34); g.stroke();
  g.fillStyle = RED; g.beginPath(); g.moveTo(48, 32); g.lineTo(45, 24); g.lineTo(51, 31); g.closePath(); g.fill();
  g.restore();
}

function paintGround(g) {
  g.save();
  g.fillStyle = INK; g.fillRect(LEFT, 832, VW, 5);
  // A 朱砂边带
  g.fillStyle = RED; g.fillRect(LEFT, 837, VW, 21);
  for (let x = Math.floor(LEFT / 44) * 44; x < 1390; x += 44) {
    g.fillStyle = OCHRE_L; g.fillRect(x + 6, 844, 8, 8); g.fillRect(x + 14, 852, 8, 2.5);
    g.fillStyle = CREAM; g.beginPath(); g.arc(x + 30, 848, 3.2, 0, TAU_); g.fill(); g.fillStyle = INK; g.fillRect(x + 38, 842, 3, 12);
  }
  g.fillStyle = INK; g.fillRect(LEFT, 858, VW, 3.5);
  // B 赭黄步道 + 几何嵌饰
  g.fillStyle = '#e8c47c'; g.fillRect(LEFT, 861.5, VW, 68.5);
  g.fillStyle = 'rgba(210,160,70,0.55)'; g.fillRect(LEFT, 861.5, VW, 7);
  g.strokeStyle = withAlpha(INK, 0.5); g.lineWidth = 1.8; g.setLineDash([14, 9]); g.beginPath(); g.moveTo(LEFT, 867.5); g.lineTo(1390, 867.5); g.moveTo(LEFT, 923.5); g.lineTo(1390, 923.5); g.stroke(); g.setLineDash([]);
  let mi = 0;
  for (let x = Math.floor(LEFT / 108) * 108; x < 1390; x += 108, mi++) {
    const mx = x + 54, my = 896;
    if (mi % 2 === 0) {
      circle(g, mx, my, 24, BLUE, INK, 3.6); circle(g, mx, my, 15.5, OCHRE_L, INK, 2.6);
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + ((mi / 2) % 2) * Math.PI / 4; circle(g, mx + Math.cos(a) * 8, my + Math.sin(a) * 8, 3, RED, INK, 1.4); }
      circle(g, mx, my, 3.2, INK);
    } else {
      g.save(); g.translate(mx, my); g.rotate(Math.PI / 4); g.fillStyle = RED; g.fillRect(-17, -17, 34, 34); g.strokeStyle = INK; g.lineWidth = 3.4; g.strokeRect(-17, -17, 34, 34); g.fillStyle = CREAM; g.fillRect(-8, -8, 16, 16); g.fillStyle = INK; g.fillRect(-3, -3, 6, 6); g.restore();
    }
    circle(g, x + 10, my, 4, OCHRE_L, INK, 2); circle(g, x + 98, my, 4, OCHRE_L, INK, 2);
    g.fillStyle = INK; g.fillRect(x, 886, 2.4, 20);
  }
  g.fillStyle = INK; g.fillRect(LEFT, 930, VW, 3.5);
  // C 玛雅蓝点横带
  g.fillStyle = '#2c6c86'; g.fillRect(LEFT, 933.5, VW, 21);
  for (let x = Math.floor(LEFT / 56) * 56; x < 1390; x += 56) {
    g.fillStyle = OCHRE_L; roundRectPath(g, x + 8, 939, 22, 6, 3); g.fill();
    g.fillStyle = CREAM; circle(g, x + 36, 944, 3.4, CREAM); circle(g, x + 46, 944, 3.4, CREAM);
    g.fillStyle = RED_L; g.fillRect(x + 51, 938, 2.4, 12);
  }
  g.fillStyle = INK; g.fillRect(LEFT, 954.5, VW, 3.5);
  // D 朱砂锯齿带
  g.fillStyle = RED; g.fillRect(LEFT, 958, VW, 18);
  g.strokeStyle = INK; g.lineWidth = 3.2; g.lineJoin = 'round'; g.beginPath();
  for (let x = Math.floor(LEFT / 26) * 26; x < 1390; x += 26) { g.moveTo(x, 974); g.lineTo(x + 13, 960); g.lineTo(x + 26, 974); } g.stroke();
  g.fillStyle = INK; g.fillRect(LEFT, 976, VW, 3);
  g.restore();
}

function paintPanels(g) {
  // 主舞台红黑分栏框线
  g.strokeStyle = RED; g.lineWidth = 4.5; g.strokeRect(14, 136, 972, 840);
  g.strokeStyle = INK; g.lineWidth = 1.8; g.strokeRect(20.5, 142, 959, 828);
  g.strokeStyle = withAlpha(RED, 0.85); g.lineWidth = 2; g.strokeRect(27, 148.5, 946, 815);
  // 四角小方块
  for (const [x, y] of [[14, 136], [986, 136], [14, 976], [986, 976]]) { g.fillStyle = OCHRE; g.fillRect(x - 9, y - 9, 18, 18); g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(x - 9, y - 9, 18, 18); g.fillStyle = RED; g.fillRect(x - 3, y - 3, 6, 6); }

  // 右侧《踏圈簿》专栏
  const px = 1008, py = 140, pw = 374, ph = 824, cx = px + pw / 2;
  g.save(); g.shadowColor = 'rgba(60,35,12,0.28)'; g.shadowBlur = 14; g.shadowOffsetX = 3; g.shadowOffsetY = 5;
  roundRectPath(g, px, py, pw, ph, 14); const pg = g.createLinearGradient(0, py, 0, py + ph); pg.addColorStop(0, '#f8ecd2'); pg.addColorStop(1, '#efdcb2'); g.fillStyle = pg; g.fill(); g.restore();
  roundRectPath(g, px, py, pw, ph, 14); g.strokeStyle = INK; g.lineWidth = 5.5; g.stroke();
  roundRectPath(g, px + 8, py + 8, pw - 16, ph - 16, 8); g.strokeStyle = RED; g.lineWidth = 2.6; g.stroke();
  // 柱头朱砂牌匾
  stepRectPath(g, px + 24, py + 20, pw - 48, 70, 9); g.fillStyle = RED; g.fill(); g.strokeStyle = INK; g.lineWidth = 3.6; g.stroke();
  stepRectPath(g, px + 32, py + 27, pw - 64, 56, 6); g.strokeStyle = withAlpha(OCHRE_L, 0.8); g.lineWidth = 1.6; g.stroke();
  drawText(g, '踏圈簿', cx, py + 70, { size: 44, family: 'song', weight: 'bold', color: '#f7e8c6', align: 'center', letterSpacing: 8 });
  drawText(g, 'LIVE PEDAL-TURN LEDGER', cx, py + 113, { size: 16.5, family: 'latinSerif', weight: 'bold', color: '#5e4424', align: 'center', letterSpacing: 1.8 });
  // 数字沙盘
  roundRectPath(g, px + 27, py + 128, pw - 54, 370, 14); g.fillStyle = '#f9efd8'; g.fill(); g.strokeStyle = INK; g.lineWidth = 4; g.stroke();
  roundRectPath(g, px + 34, py + 135, pw - 68, 356, 9); g.strokeStyle = withAlpha(RED, 0.75); g.lineWidth = 1.6; g.stroke();
  // 沙盘角饰
  for (const [dx, dy] of [[42, 143], [pw - 42, 143], [42, 490], [pw - 42, 490]]) { circle(g, px + dx, py + dy, 4, OCHRE, INK, 1.8); }
  // 点横图例
  circle(g, px + 68, py + 479, 7.5, INK);
  drawText(g, '= 1', px + 82, py + 486, { size: 21, family: 'latinSerif', weight: 'bold', color: INK });
  roundRectPath(g, px + 146, py + 473, 36, 12, 6); g.fillStyle = INK; g.fill();
  drawText(g, '= 5', px + 190, py + 486, { size: 21, family: 'latinSerif', weight: 'bold', color: INK });
  // 总数题签
  drawText(g, '累 计 踏 圈', cx, py + 521, { size: 19, family: 'song', weight: 'bold', color: '#6b4c22', align: 'center', letterSpacing: 3 });
  drawText(g, 'TOTAL PEDAL TURNS', cx, py + 598, { size: 15, family: 'latinSerif', weight: 'bold', color: '#7a5c31', align: 'center', letterSpacing: 2 });
  drawText(g, '点为一 · 横为五 · 每圈如实记录', cx, py + 628, { size: 17.5, family: 'kai', weight: 'bold', color: '#5e4424', align: 'center', letterSpacing: 0.5 });
  g.strokeStyle = withAlpha(INK, 0.35); g.lineWidth = 1.8; g.beginPath(); g.moveTo(px + 40, py + 648); g.lineTo(px + pw - 40, py + 648); g.stroke();
  // 小曲柄图（动态部分另绘）
  const kx = px + 96, ky = py + 705;
  circle(g, kx, ky, 40, null, INK, 4.2); circle(g, kx, ky, 29, null, withAlpha(RED, 0.6), 2.2);
  g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(kx, ky, 48, -0.5, 1.25); g.stroke();
  g.fillStyle = INK; g.beginPath(); g.moveTo(kx + Math.cos(1.25) * 48, ky + Math.sin(1.25) * 48); g.lineTo(kx + Math.cos(1.16) * 56, ky + Math.sin(1.16) * 56); g.lineTo(kx + Math.cos(1.44) * 51, ky + Math.sin(1.44) * 51); g.closePath(); g.fill();
  drawText(g, '与踏板同转', px + 152, py + 695, { size: 23, family: 'song', weight: 'bold', color: INK });
  drawText(g, '每秒 +1 圈', px + 152, py + 722, { size: 19, family: 'song', weight: 'bold', color: '#5e4424' });
  drawText(g, '全书卷七 · 计圈官谨记', px + 152, py + 746, { size: 16, family: 'kai', color: '#7a5c31' });
  // 底部回纹边
  for (let i = 0; i < 11; i++) { const bx = px + 26 + i * 30; g.fillStyle = i % 2 ? RED : OCHRE; g.fillRect(bx, py + ph - 40, 18, 9); g.fillStyle = INK; g.fillRect(bx + 6, py + ph - 31, 6, 6); }
  g.fillStyle = INK; g.fillRect(px + 26, py + ph - 46, pw - 52, 2.5);
}

function paintLeftPage(g) {
  // 左页（出血）：字柱 + 大 kin 纹章 + 小字块
  for (let i = 0; i < 5; i++) drawGlyphBlock(g, LEFT + 28, 150 + i * 66, 60, i + 7);
  const cx = LEFT + 196, cy = 430, R = 56;
  g.save(); g.translate(cx, cy);
  circle(g, 0, 0, R, RED, INK, 4.5); circle(g, 0, 0, R - 11, OCHRE, INK, 3);
  g.strokeStyle = INK; g.lineWidth = 4; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(Math.cos(a) * 12, Math.sin(a) * 12); g.lineTo(Math.cos(a) * (R - 16), Math.sin(a) * (R - 16)); g.stroke(); }
  circle(g, 0, 0, 15, BLUE, INK, 3.4); circle(g, 0, 0, 5, CREAM);
  g.restore();
  // 斜排的小型日期纹
  for (let i = 0; i < 4; i++) { g.save(); g.translate(LEFT + 76 + i * 64, 585 + (i % 2) * 22); g.rotate(-0.12); drawGlyphBlock(g, -26, -26, 52, i + 2); g.restore(); }
  // 小字块排
  for (let i = 0; i < 5; i++) drawGlyphBlock(g, LEFT + 26 + i * 44, 74, 36, i + 3);
  // 短朱砂线
  g.strokeStyle = RED; g.lineWidth = 3; g.beginPath(); g.moveTo(LEFT + 26, 700); g.lineTo(LEFT + 320, 700); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(LEFT + 26, 708); g.lineTo(LEFT + 240, 708); g.stroke();
  for (let i = 0; i < 7; i++) drawGlyphBlock(g, LEFT + 26 + i * 44, 728, 36, i + 8);
}

function paintTitle(g) {
  stepRectPath(g, 30, 20, 470, 108, 10); g.fillStyle = '#231c16'; g.fill(); g.strokeStyle = RED; g.lineWidth = 4.5; g.stroke();
  stepRectPath(g, 38, 27, 454, 94, 7); g.strokeStyle = withAlpha(OCHRE_L, 0.7); g.lineWidth = 1.6; g.stroke();
  // 题头徽记
  g.save(); g.translate(78, 74); circle(g, 0, 0, 29, OCHRE, INK, 3); circle(g, 0, 0, 20, RED, INK, 2.6);
  g.strokeStyle = CREAM; g.lineWidth = 3; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.beginPath(); g.arc(Math.cos(a) * 8, Math.sin(a) * 8, 6, 0, TAU_); g.stroke(); } circle(g, 0, 0, 3, CREAM); g.restore();
  drawText(g, '玛雅抄本', 122, 82, { size: 56, family: 'song', weight: 'bold', color: '#f8ebc9', letterSpacing: 3 });
  drawText(g, 'MAYA CODEX  ·  约 1200 年', 124, 113, { size: 20, family: 'latinSerif', weight: 'bold', color: '#f0d08c', letterSpacing: 1.4 });
  // 标题右侧的抄本小字与饰线
  for (let i = 0; i < 4; i++) drawGlyphBlock(g, 522 + i * 44, 72, 38, i + 5);
  g.strokeStyle = RED; g.lineWidth = 3; g.beginPath(); g.moveTo(712, 92); g.lineTo(970, 92); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(712, 100); g.lineTo(900, 100); g.stroke();
  g.fillStyle = RED; g.beginPath(); g.arc(970, 92, 6, 0, TAU_); g.fill(); g.fillStyle = OCHRE; g.beginPath(); g.arc(950, 92, 4, 0, TAU_); g.fill();
  // 右上卷标
  drawText(g, '第 七 卷 · 竞 速 之 书', 746, 70, { size: 19, family: 'kai', weight: 'bold', color: '#6a4c25', letterSpacing: 1.5 });
}

function paintGrain(g) {
  const rng = seededRandom(770); g.save();
  for (let i = 0; i < 7000; i++) { const x = LEFT + rng() * VW, y = rng() * 1000; g.fillStyle = rng() < 0.5 ? withAlpha('#4a2f12', 0.05 * rng() + 0.015) : withAlpha('#fff6dd', 0.07 * rng() + 0.015); g.beginPath(); g.arc(x, y, 0.5 + rng() * 1.4, 0, TAU_); g.fill(); }
  g.restore();
}

// 背景拆成三层：底纸层（不动）→ 视差天幕 → 中景/路面/题签覆盖层（1.0× 世界坐标）
function buildBgBase(g) {
  g.save(); g.translate(-LEFT, 0);
  paintPaper(g);
  paintLeftPage(g);
  g.restore();
}
function buildSkyFar(g) {
  g.save(); g.translate(-FAR_LEFT, 0);
  paintSkyFar(g);
  g.restore();
}
function buildBgOver(g) {
  g.save(); g.translate(-LEFT, 0);
  paintGlyphs(g);
  paintCalendar(g, 140, 626, 88);
  paintMonkeyScribe(g, 870, 742);
  paintGround(g);
  paintPanels(g);
  paintTitle(g);
  paintFoldShade(g);
  paintGrain(g);
  g.restore();
}

function paintGlyphs(g) {
  // 左右字柱
  for (let i = 0; i < 6; i++) drawGlyphBlock(g, 26, 145 + i * 64, 60, i);
  for (let i = 0; i < 6; i++) drawGlyphBlock(g, 912, 145 + i * 64, 60, i + 3);
  // 字柱旁的竖点线
  g.fillStyle = withAlpha(INK, 0.55);
  for (let i = 0; i < 6; i++) { g.fillRect(94, 158 + i * 64, 4, 4); g.fillRect(94, 170 + i * 64, 4, 4); g.fillRect(900, 158 + i * 64, 4, 4); g.fillRect(900, 170 + i * 64, 4, 4); }
  // 右上角一个日期的横柱
  for (let i = 0; i < 3; i++) { g.fillStyle = i ? OCHRE_L : INK; g.fillRect(884 + i * 0, 545 + i * 9, 30, 5.5); }
  circle(g, 886, 535, 4.4, RED, INK, 1.6); circle(g, 898, 535, 4.4, RED, INK, 1.6);
}

/* ============================== 动态：点横计圈 ============================== */

function drawTally(ctx, t, local, pose) {
  const N = Math.max(0, Math.floor(t - 5 + 1e-9));
  const bars = Math.floor(N / 5), dots = N % 5;
  const cx = 1195;
  const baseY = 594; // 最低一条横的底
  // 增量脉冲
  const since = local - Math.floor(local);
  const fl = Math.max(0, 1 - since / 0.42); const flash = fl * fl;
  if (flash > 0.001) {
    ctx.save(); ctx.globalAlpha = flash * 0.9; ctx.strokeStyle = '#d89a2c'; ctx.lineWidth = 5;
    roundRectPath(ctx, 1035, 272, 320, 366, 13); ctx.stroke();
    ctx.globalAlpha = flash; ctx.fillStyle = RED;
    drawText(ctx, '+1', 1322, 310, { size: 30, family: 'latinSerif', weight: 'bold', color: '#b23a29', align: 'center' });
    ctx.restore();
  }
  // 横（每横 = 5）
  for (let i = 0; i < bars; i++) {
    const y = baseY - (i + 1) * 28 + 11;
    roundRectPath(ctx, cx - 70, y, 140, 17, 8.5); ctx.fillStyle = INK; ctx.fill();
    roundRectPath(ctx, cx - 60, y + 3, 120, 3.2, 1.6); ctx.fillStyle = 'rgba(244,230,195,0.22)'; ctx.fill();
  }
  // 点（每点 = 1）
  const topBarTop = baseY - bars * 28 + 11;
  const dotY = bars > 0 ? topBarTop - 30 : baseY - 20;
  const step = 36; const startX = cx - (dots - 1) * step / 2;
  for (let i = 0; i < dots; i++) {
    circle(ctx, startX + i * step, dotY, 13.5, INK);
    circle(ctx, startX + i * step - 4, dotY - 4, 3.2, 'rgba(244,230,195,0.34)');
  }
  // 阿拉伯数字（便于核对）
  drawText(ctx, String(N), 1206, 712, { size: 62, family: 'latinSerif', weight: 'bold', color: INK, align: 'right' });
  drawText(ctx, '圈', 1216, 708, { size: 33, family: 'song', weight: 'bold', color: INK });
  // 小曲柄（与 pose.crankAngle 同步）
  const kx = 1104, ky = 845;
  const ex = kx + Math.cos(pose.crankAngle) * 27, ey = ky + Math.sin(pose.crankAngle) * 27;
  ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.strokeStyle = OCHRE; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.save(); ctx.translate(ex, ey);
  roundRectPath(ctx, -16, -5, 32, 10, 4); ctx.fillStyle = RED; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.stroke();
  ctx.restore();
  circle(ctx, kx, ky, 8.5, OCHRE_L, INK, 3); circle(ctx, kx, ky, 3, INK);
}

/* ============================== 动态：玛雅重绘主体 ============================== */

function ribbon(ctx, pts, widths, fill, stroke, lw) {
  const n = pts.length; if (n < 2) return;
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    const w = (Array.isArray(widths) ? widths[i] : widths) / 2;
    L.push([p[0] - dy * w, p[1] + dx * w]); R.push([p[0] + dy * w, p[1] - dx * w]);
  }
  ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]); for (let i = 1; i < n; i++) ctx.lineTo(L[i][0], L[i][1]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 3; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
}
function tubeLine(ctx, a, b, w, fill, outline, ol) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = outline || INK; ctx.lineWidth = w + (ol || 4) * 2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = fill; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
}
function disc(ctx, x, y, r, fill, stroke, lw) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU_);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}

function drawMayaWheel(ctx, pose, which) {
  const w = pose.wheels[which], h = w.hub, R = w.r;
  // 外胎 + 胎纹
  ctx.beginPath(); ctx.arc(h.x, h.y, R - 6, 0, TAU_); ctx.strokeStyle = INK; ctx.lineWidth = 13.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(h.x, h.y, R - 6, 0, TAU_); ctx.strokeStyle = '#4c3a29'; ctx.lineWidth = 7.5; ctx.stroke();
  ctx.strokeStyle = OCHRE_L; ctx.lineWidth = 2.4; ctx.lineCap = 'butt';
  for (let i = 0; i < 20; i++) { const a = w.angle + i * TAU_ / 20; ctx.beginPath(); ctx.arc(h.x, h.y, R - 1.6, a, a + 0.085); ctx.stroke(); }
  ctx.lineCap = 'round';
  // 轮圈：赭金 + 黑边
  ctx.beginPath(); ctx.arc(h.x, h.y, R - 22, 0, TAU_); ctx.strokeStyle = INK; ctx.lineWidth = 14; ctx.stroke();
  ctx.beginPath(); ctx.arc(h.x, h.y, R - 22, 0, TAU_); ctx.strokeStyle = OCHRE; ctx.lineWidth = 8; ctx.stroke();
  // 辐条（随 pose 旋转）
  const segs = spokeSegments(pose, which, 16);
  ctx.strokeStyle = INK; ctx.lineWidth = 3.6; ctx.beginPath();
  for (const s of segs) { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); } ctx.stroke();
  ctx.strokeStyle = OCHRE_L; ctx.lineWidth = 1.2; ctx.beginPath();
  for (const s of segs) { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); } ctx.stroke();
  // 珠环（每 18° 一颗小珠）
  const beadCols = [BLUE_L, RED, OCHRE_L, CREAM];
  for (let i = 0; i < 20; i++) {
    const a = i * TAU_ / 20 + 0.08; const bx = h.x + Math.cos(a) * 60, by = h.y + Math.sin(a) * 60;
    ctx.save(); ctx.translate(bx, by); ctx.rotate(a);
    ctx.fillStyle = beadCols[i % 4]; ctx.fillRect(-4.6, -4.6, 9.2, 9.2); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.strokeRect(-4.6, -4.6, 9.2, 9.2);
    ctx.restore();
  }
  // 轮毂日章
  disc(ctx, h.x, h.y, 19, RED, INK, 4); disc(ctx, h.x, h.y, 11, OCHRE, INK, 2.8); disc(ctx, h.x, h.y, 4.6, INK);
  ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(w.angle);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; disc(ctx, Math.cos(a) * 14.5, Math.sin(a) * 14.5, 2.1, CREAM); }
  ctx.restore();
  // 反光片（玉片）
  const ra = w.angle + 0.55, rxp = h.x + Math.cos(ra) * 42, ryp = h.y + Math.sin(ra) * 42;
  ctx.save(); ctx.translate(rxp, ryp); ctx.rotate(ra);
  roundRectPath(ctx, -11, -5, 22, 10, 4); ctx.fillStyle = CREAM; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke();
  disc(ctx, 0, 0, 2.6, RED); ctx.restore();
  // 气门
  const va = w.angle + 2.4; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(h.x + Math.cos(va) * 70, h.y + Math.sin(va) * 70); ctx.lineTo(h.x + Math.cos(va) * 61, h.y + Math.sin(va) * 61); ctx.stroke();
}

function drawMayaFrame(ctx, pose) {
  const b = pose.bike;
  const colOf = { chainstay: BLUE_D, seatstay: BLUE_D, seattube: OCHRE, downtube: BLUE, toptube: RED, headtube: RED_D, seatpost: OCHRE, stem: OCHRE };
  for (const t of b.tubes) {
    if (t.kind === 'crankNear' || t.kind === 'crankFar') continue;
    tubeLine(ctx, t.a, t.b, t.w + 1.8, colOf[t.kind] || OCHRE, INK, 4.4);
  }
  // 管上几何点饰
  const top = b.tubes.find(t => t.kind === 'toptube'), down = b.tubes.find(t => t.kind === 'downtube'), seatT = b.tubes.find(t => t.kind === 'seattube');
  const alongDots = (a, b2, n, col, r) => { ctx.fillStyle = col; for (let i = 1; i <= n; i++) { const u = i / (n + 1); disc(ctx, lerp(a.x, b2.x, u), lerp(a.y, b2.y, u), r, col); } };
  if (top) alongDots(top.a, top.b, 5, CREAM, 2.7);
  if (down) alongDots(down.a, down.b, 6, CREAM, 2.6);
  if (seatT) alongDots(seatT.a, seatT.b, 4, RED, 2.6);
  const ss = b.tubes.find(t => t.kind === 'seatstay'); if (ss) alongDots(ss.a, ss.b, 4, OCHRE_L, 2.2);
  const cs = b.tubes.find(t => t.kind === 'chainstay'); if (cs) alongDots(cs.a, cs.b, 3, OCHRE_L, 2.2);
  // 前叉
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(b.forkPts[0][0], b.forkPts[0][1]); for (let i = 1; i < b.forkPts.length; i++) ctx.lineTo(b.forkPts[i][0], b.forkPts[i][1]);
  ctx.strokeStyle = INK; ctx.lineWidth = 17; ctx.stroke(); ctx.strokeStyle = RED_L; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = CREAM; ctx.lineWidth = 2.2; ctx.setLineDash([3, 8]); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
  // 关节玉珠
  for (const p of [b.seatTop, b.headTop, b.headBottom, b.postTop, b.stemTop]) { disc(ctx, p.x, p.y, 8, JADE, INK, 3.2); disc(ctx, p.x - 2, p.y - 2, 2.2, 'rgba(244,230,195,0.55)'); }
  // 链条
  ctx.save(); ctx.lineCap = 'butt'; ctx.strokeStyle = INK; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke();
  ctx.strokeStyle = OCHRE_L; ctx.lineWidth = 3.2; ctx.setLineDash([5, 6]); ctx.lineDashOffset = -b.chain.phase;
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke(); ctx.restore();
  // 牙盘
  disc(ctx, b.bb.x, b.bb.y, 28, null, INK, 13); disc(ctx, b.bb.x, b.bb.y, 28, null, OCHRE, 6.4);
  disc(ctx, b.bb.x, b.bb.y, 18, null, INK, 8); disc(ctx, b.bb.x, b.bb.y, 18, null, RED, 3.8);
  ctx.save(); ctx.translate(b.bb.x, b.bb.y); ctx.rotate(pose.crankAngle);
  for (let i = 0; i < 5; i++) { ctx.rotate(TAU_ / 5); ctx.strokeStyle = INK; ctx.lineWidth = 5.5; ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(23, 0); ctx.stroke(); ctx.strokeStyle = CREAM; ctx.lineCap = 'round'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(21, 0); ctx.stroke(); }
  ctx.restore();
  disc(ctx, b.bb.x, b.bb.y, 8.5, BLUE_L, INK, 3.2); disc(ctx, b.bb.x, b.bb.y, 2.6, CREAM);
  // 飞轮
  disc(ctx, b.rearHub.x, b.rearHub.y, 12, null, INK, 9); disc(ctx, b.rearHub.x, b.rearHub.y, 12, null, OCHRE, 4.4);
  // 鞍座 + 鞍布
  ctx.save(); ctx.beginPath(); ctx.moveTo(b.saddlePath[0][0] - 4, b.saddlePath[0][1] + 4); ctx.lineTo(b.saddlePath[4][0] + 2, b.saddlePath[4][1] + 6); ctx.lineTo(b.saddlePath[4][0] - 12, b.saddlePath[4][1] + 34); ctx.lineTo(b.saddlePath[0][0] + 4, b.saddlePath[0][1] + 30); ctx.closePath(); ctx.fillStyle = RED; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.stroke();
  disc(ctx, b.saddlePath[4][0] - 10, b.saddlePath[4][1] + 30, 2.6, OCHRE_L); disc(ctx, b.saddlePath[4][0] - 14, b.saddlePath[4][1] + 21, 2.6, CREAM); ctx.restore();
  const saddle = smoothPath(b.saddlePath, true, 0.5); ctx.fillStyle = OCHRE; ctx.fill(saddle); ctx.strokeStyle = INK; ctx.lineWidth = 4.4; ctx.lineJoin = 'round'; ctx.stroke(saddle);
  ctx.save(); ctx.clip(saddle); ctx.fillStyle = RED; ctx.beginPath(); ctx.ellipse(b.seatTop.x - 4, b.seatTop.y - 8, 30, 6, 0, 0, TAU_); ctx.fill(); ctx.restore();
  // 车把（羽蛇形）
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(b.handlebarPts[0][0], b.handlebarPts[0][1]); for (let i = 1; i < b.handlebarPts.length; i++) ctx.lineTo(b.handlebarPts[i][0], b.handlebarPts[i][1]);
  ctx.strokeStyle = INK; ctx.lineWidth = 16; ctx.stroke(); ctx.strokeStyle = BLUE; ctx.lineWidth = 8.5; ctx.stroke(); ctx.strokeStyle = OCHRE_L; ctx.lineWidth = 2.2; ctx.setLineDash([3, 8]); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
  disc(ctx, b.gripNear.x, b.gripNear.y, 4.6, RED, INK, 2.4); disc(ctx, b.gripFar.x, b.gripFar.y, 4.6, RED, INK, 2.4);
  // 车把小羽饰
  for (let i = 0; i < 3; i++) { const bx = b.handlebarPts[2][0] - 8 + i * 9, by = b.handlebarPts[2][1] - 4; leafPath(ctx, bx, by, bx - 6 + i * 8, by - 24 - (i === 1 ? 6 : 0), 4.6); ctx.fillStyle = i === 1 ? RED : JADE; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.stroke(); }
  // 蛇眼
  disc(ctx, b.handlebarPts[4][0] + 2, b.handlebarPts[4][1] - 4, 4.6, CREAM, INK, 2.2); disc(ctx, b.handlebarPts[4][0] + 3.4, b.handlebarPts[4][1] - 4, 2, INK);
  // 车铃
  disc(ctx, b.bell.x, b.bell.y, 7.6, JADE, INK, 3.2); disc(ctx, b.bell.x - 2.2, b.bell.y - 2.4, 2.2, 'rgba(244,230,195,0.6)');
}

function drawMayaLeg(ctx, pose, side) {
  const leg = pose.legs[side], near = side === 'near';
  const fill = near ? OCHRE : '#a85432', fillD = near ? RED : '#7c3a22';
  ribbon(ctx, [[leg.hip.x, leg.hip.y], [leg.knee.x, leg.knee.y], [leg.foot.x, leg.foot.y]], near ? [22, 16, 10.5] : [19, 14, 9.5], fill, INK, near ? 4.4 : 3.8);
  disc(ctx, leg.knee.x, leg.knee.y, near ? 11 : 9.5, fill, INK, near ? 3.6 : 3.2);
  if (near) { const dx = leg.foot.x - leg.knee.x, dy = leg.foot.y - leg.knee.y, l = Math.hypot(dx, dy) || 1; const nx = -dy / l, ny = dx / l; ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(leg.knee.x - nx * 10, leg.knee.y - ny * 10); ctx.lineTo(leg.knee.x + nx * 10, leg.knee.y + ny * 10); ctx.stroke(); ctx.strokeStyle = RED; ctx.lineWidth = 5.5; ctx.stroke(); }
  // 蹼足
  const fp = new Path2D(); traceSmooth(fp, leg.web.slice(1), true, 0.26);
  ctx.fillStyle = fill; ctx.fill(fp); ctx.strokeStyle = INK; ctx.lineWidth = near ? 3.8 : 3.2; ctx.lineJoin = 'round'; ctx.stroke(fp);
  ctx.strokeStyle = withAlpha(INK, 0.65); ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(leg.foot.x - 2, leg.foot.y - 3); ctx.lineTo(leg.foot.x + 26, leg.foot.y + 1); ctx.moveTo(leg.foot.x - 1, leg.foot.y + 1); ctx.lineTo(leg.foot.x + 23, leg.foot.y + 4); ctx.stroke();
  disc(ctx, leg.foot.x + 34, leg.foot.y + 2, 2.4, INK);
}

function drawTailPlumes(ctx, pose) {
  const base = pose.tail.base, fl = pose.flutter;
  const specs = [[-99, -36, 11], [-118, 0, 12], [-104, 40, 11]];
  for (let i = 0; i < 3; i++) {
    const root = { x: base.x - 16, y: base.y + 4 + i * 8 };
    const tip = { x: base.x + specs[i][0], y: base.y + specs[i][1] + fl * (1.2 + i * 0.3) };
    const dx = tip.x - root.x, dy = tip.y - root.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, w = specs[i][2];
    const p = new Path2D(); p.moveTo(root.x, root.y); p.quadraticCurveTo(root.x + dx * 0.36 + nx * w, root.y + dy * 0.36 + ny * w, tip.x, tip.y); p.quadraticCurveTo(root.x + dx * 0.4 - nx * w, root.y + dy * 0.4 - ny * w, root.x, root.y); p.closePath();
    ctx.fillStyle = JADE; ctx.fill(p);
    ctx.save(); ctx.clip(p);
    ctx.fillStyle = RED; ctx.beginPath(); ctx.ellipse(root.x + dx * 0.84, root.y + dy * 0.84, 15, 11, Math.atan2(dy, dx), 0, TAU_); ctx.fill();
    const ex = root.x + dx * 0.68, ey = root.y + dy * 0.68; disc(ctx, ex, ey, 8.4, BLUE_L, INK, 2.2); disc(ctx, ex, ey, 4, OCHRE_L); disc(ctx, ex, ey, 1.7, INK);
    ctx.strokeStyle = OCHRE_L; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(root.x, root.y); ctx.quadraticCurveTo(root.x + dx * 0.4, root.y + dy * 0.4, tip.x, tip.y); ctx.stroke();
    ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 3.6; ctx.stroke(p);
  }
}

function drawMayaHead(ctx, pose, t) {
  const h = pose.head;
  const hp = headPath(pose);
  ctx.fillStyle = CREAM; ctx.fill(hp);
  ctx.save(); ctx.clip(hp);
  // 头顶赭色
  ctx.fillStyle = OCHRE_L; ctx.beginPath(); ctx.ellipse(h.center.x - 4, h.center.y - 19, 38, 19, -0.12, 0, TAU_); ctx.fill();
  // 颈部项圈纹
  for (const idx of [2, 4, 5]) {
    const p = pose.neck.points[idx], a = pose.neck.points[idx - 1], b = pose.neck.points[idx + 1];
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, L = 30;
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(p.x - nx * L, p.y - ny * L); ctx.lineTo(p.x + nx * L, p.y + ny * L); ctx.stroke();
    ctx.strokeStyle = idx === 4 ? RED : BLUE; ctx.lineWidth = 5.5; ctx.stroke();
    ctx.strokeStyle = OCHRE_L; ctx.lineWidth = 1.8; ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 4.8; ctx.lineJoin = 'round'; ctx.stroke(hp);
  // 喉囊
  const pp = pouchPath(pose); ctx.fillStyle = OCHRE; ctx.fill(pp);
  ctx.save(); ctx.clip(pp);
  ctx.strokeStyle = withAlpha(RED, 0.85); ctx.lineWidth = 4.4; ctx.lineCap = 'round';
  for (const [a, b, drop] of [[2, 12, 10], [4, 11, 16], [6, 10, 14]]) { const p1 = h.pouch[a], p2 = h.pouch[b]; ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.quadraticCurveTo((p1[0] + p2[0]) / 2 - 8, (p1[1] + p2[1]) / 2 + drop, p2[0], p2[1]); ctx.stroke(); }
  ctx.fillStyle = CREAM; for (let i = 0; i < 3; i++) disc(ctx, h.center.x + 88 + i * 32, h.center.y + 78 - i * 2, 3.4, CREAM);
  ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 4.4; ctx.lineJoin = 'round'; ctx.stroke(pp);
  // 下喙
  const lb = lowerBillPath(pose); ctx.fillStyle = RED_D; ctx.fill(lb); ctx.strokeStyle = INK; ctx.lineWidth = 3.8; ctx.stroke(lb);
  // 上喙
  const ub = upperBillPath(pose); ctx.fillStyle = OCHRE; ctx.fill(ub);
  ctx.save(); ctx.clip(ub); ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(h.billTip.x - 14, h.billTip.y + 2, 32, 0, TAU_); ctx.fill();
  ctx.strokeStyle = withAlpha(INK, 0.55); ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(h.billBase.x + 30, h.billBase.y - 13); ctx.quadraticCurveTo(h.billBase.x + 90, h.billBase.y - 2, h.billTip.x - 30, h.billTip.y - 8); ctx.stroke(); ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 4.4; ctx.lineJoin = 'round'; ctx.stroke(ub);
  // 鼻孔旋纹
  ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.arc(h.billBase.x + 26, h.billBase.y - 10, 5.5, 0.4, 5.2); ctx.stroke();
  // 喙缝小珠
  for (let i = 0; i < 4; i++) disc(ctx, h.billBase.x + 46 + i * 28, h.billBase.y + 1 + i * 2.4, 3.2, CREAM, INK, 1.6);
  // 大眼（朱砂眼圈 + 玛雅蓝虹膜）
  const ex = h.eye.x, ey = h.eye.y;
  disc(ctx, ex, ey, 20, RED, INK, 4.2);
  disc(ctx, ex, ey, 13.5, CREAM, INK, 3.6);
  disc(ctx, ex + 1, ey, 8.8, BLUE, INK, 2.4);
  disc(ctx, ex + 1.6, ey + 0.4, 5.2, INK);
  disc(ctx, ex - 1.6, ey - 2.8, 2.4, CREAM);
  ctx.strokeStyle = INK; ctx.lineWidth = 4.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(ex, ey, 17, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ex - 15, ey - 17); ctx.quadraticCurveTo(ex - 20, ey - 25, ex - 12, ey - 29); ctx.stroke();
  // 脸颊鳞纹
  ctx.strokeStyle = withAlpha(RED, 0.8); ctx.lineWidth = 2.6; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(h.center.x - 12 - i * 7, h.center.y + 13 + i * 3, 7, 0.2, 1.9); ctx.stroke(); }
  // 羽冠
  const base = h.crown; const angles = [-0.72, -0.40, -0.08, 0.24, 0.56], lens = [88, 114, 130, 114, 86];
  for (let i = 0; i < 5; i++) {
    const a = angles[i] + Math.sin(t * 2.2 + i * 0.7) * 0.035;
    const len = lens[i], dx = Math.sin(a), dy = -Math.cos(a);
    const bx = base.x - 20 + i * 10, by = base.y + 3;
    const tx = bx + dx * len, ty = by + dy * len;
    const nx = -dy, ny = dx, w = 11;
    const p = new Path2D(); p.moveTo(bx, by); p.quadraticCurveTo(bx + dx * len * 0.38 + nx * w, by + dy * len * 0.38 + ny * w, tx, ty); p.quadraticCurveTo(bx + dx * len * 0.42 - nx * w, by + dy * len * 0.42 - ny * w, bx, by); p.closePath();
    ctx.fillStyle = i === 2 ? '#2a9277' : JADE; ctx.fill(p);
    ctx.save(); ctx.clip(p);
    ctx.fillStyle = RED; ctx.beginPath(); ctx.ellipse(bx + dx * len * 0.86, by + dy * len * 0.86, 17, 11, Math.atan2(dy, dx), 0, TAU_); ctx.fill();
    const ex2 = bx + dx * len * 0.68, ey2 = by + dy * len * 0.68; disc(ctx, ex2, ey2, 8.2, BLUE_L, INK, 2.2); disc(ctx, ex2, ey2, 3.8, OCHRE_L); disc(ctx, ex2, ey2, 1.6, INK);
    ctx.strokeStyle = OCHRE_L; ctx.lineWidth = 2.1; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 3.6; ctx.lineJoin = 'round'; ctx.stroke(p);
  }
  // 珠饰头带
  ctx.save(); ctx.translate(base.x + 6, base.y + 6); ctx.rotate(-0.14);
  roundRectPath(ctx, -34, -6.5, 68, 13, 6); ctx.fillStyle = RED; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.stroke();
  for (let i = -1; i <= 1; i++) disc(ctx, i * 21, 0, 4.6, JADE, INK, 2);
  ctx.restore();
  // 耳坠玉玑
  disc(ctx, h.center.x - 22, h.center.y + 20, 7.6, JADE, INK, 3); disc(ctx, h.center.x - 22, h.center.y + 20, 2.8, OCHRE_L);
}

function drawNearWing(ctx, pose) {
  const w = pose.wings.near;
  // 五根格查尔飞羽
  for (const f of w.feathers) {
    const fp = featherPath(f);
    const dx = f.tip[0] - f.root[0], dy = f.tip[1] - f.root[1], ang = Math.atan2(dy, dx);
    const gr = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]);
    gr.addColorStop(0, '#2c6f8a'); gr.addColorStop(0.45, JADE); gr.addColorStop(1, '#1d6b7c');
    ctx.fillStyle = gr; ctx.fill(fp);
    ctx.save(); ctx.clip(fp);
    ctx.fillStyle = RED; ctx.beginPath(); ctx.ellipse(f.root[0] + dx * 0.84, f.root[1] + dy * 0.84, 17, 12, ang, 0, TAU_); ctx.fill();
    const ex = f.root[0] + dx * 0.66, ey = f.root[1] + dy * 0.66;
    disc(ctx, ex, ey, 8.4, BLUE_L, INK, 2.2); disc(ctx, ex, ey, 4, OCHRE_L); disc(ctx, ex, ey, 1.7, INK);
    ctx.strokeStyle = OCHRE_L; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(f.root[0], f.root[1]); ctx.quadraticCurveTo((f.ctrlTop[0] + f.ctrlBottom[0]) / 2, (f.ctrlTop[1] + f.ctrlBottom[1]) / 2, f.tip[0], f.tip[1]); ctx.stroke();
    ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.lineJoin = 'round'; ctx.stroke(fp);
  }
  // 翼臂
  const p = wingPath(pose, 'near'); ctx.fillStyle = BLUE; ctx.fill(p);
  ctx.save(); ctx.clip(p);
  // 覆羽扇贝
  const S = w.shoulder, E = w.elbow, G = w.grip;
  ctx.strokeStyle = OCHRE_L; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) { const u = 0.18 + j * 0.22; const px = lerp(E.x, G.x, u) - 10 + k * 9, py = lerp(E.y, G.y, u) - 6 + k * 11; ctx.beginPath(); ctx.arc(px, py, 11, 0.2, Math.PI - 0.2); ctx.stroke(); }
  ctx.strokeStyle = RED; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(S.x - 12, S.y - 16); ctx.quadraticCurveTo(E.x - 8, E.y - 22, G.x - 12, G.y - 18); ctx.stroke();
  ctx.strokeStyle = withAlpha(CREAM, 0.8); ctx.lineWidth = 2.2; ctx.setLineDash([4, 7]); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 4.8; ctx.lineJoin = 'round'; ctx.stroke(p);
  // 肩章日花
  disc(ctx, S.x + 2, S.y + 12, 14, OCHRE, INK, 3.4); disc(ctx, S.x + 2, S.y + 12, 6.5, RED, INK, 2.2); disc(ctx, S.x + 2, S.y + 12, 2.2, CREAM);
  // 腕珠
  disc(ctx, G.x - 2, G.y - 2, 7, OCHRE_L, INK, 3);
}

function drawMayaRig(ctx, pose, t) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 地面投影（台阶状玛雅剪影）
  ctx.fillStyle = 'rgba(66,36,18,0.30)';
  ctx.beginPath(); ctx.ellipse(pose.anchor.x + 2, pose.anchor.y + 3, 236, 10.5, 0, 0, TAU_); ctx.fill();
  ctx.fillStyle = 'rgba(66,36,18,0.24)'; ctx.fillRect(pose.anchor.x - 170, pose.anchor.y + 10, 340, 4.5);
  // 远侧翼、远侧腿、远侧曲柄
  { const p = wingPath(pose, 'far'); ctx.fillStyle = BLUE_D; ctx.fill(p); ctx.save(); ctx.clip(p); ctx.strokeStyle = withAlpha(OCHRE_L, 0.55); ctx.lineWidth = 2.2; const w = pose.wings.far; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(w.shoulder.x - 26 + i * 14, w.shoulder.y + 18 + i * 10, 22, 0.2, 1.4); ctx.stroke(); } ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 4.6; ctx.stroke(p); }
  drawMayaLeg(ctx, pose, 'far');
  { const b = pose.bike; tubeLine(ctx, b.bb, b.pedalFar, 6.4, RED_D, INK, 3.8); ctx.save(); ctx.translate(b.pedalFar.x, b.pedalFar.y); roundRectPath(ctx, -19, -6, 38, 12, 5); ctx.fillStyle = RED; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke(); ctx.restore(); }
  // 双轮 + 车架
  drawMayaWheel(ctx, pose, 'rear'); drawMayaWheel(ctx, pose, 'front');
  drawMayaFrame(ctx, pose);
  // 尾羽翎
  drawTailPlumes(ctx, pose);
  // 尾
  { const tp = tailPath(pose); ctx.fillStyle = BLUE_D; ctx.fill(tp); ctx.save(); ctx.clip(tp); ctx.strokeStyle = OCHRE_L; ctx.lineWidth = 2.6; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(350 - i * 5, 412 + i * 9); ctx.lineTo(280 - i * 2, 406 + i * 15); ctx.stroke(); } ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 4.6; ctx.stroke(tp); }
  // 躯干
  {
    const bp = bodyPath(pose); ctx.fillStyle = BLUE; ctx.fill(bp);
    ctx.save(); ctx.clip(bp);
    const c = pose.body.center;
    ctx.fillStyle = CREAM; ctx.beginPath(); ctx.ellipse(c.x + 8, c.y + 60, 112, 54, -0.12, 0, TAU_); ctx.fill();
    ctx.strokeStyle = OCHRE; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let row = 0; row < 3; row++) for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.arc(c.x + k * 30 + (row % 2) * 15, c.y + 42 + row * 18, 13, 0.12, Math.PI - 0.12); ctx.stroke(); }
    ctx.fillStyle = RED; ctx.beginPath(); ctx.ellipse(c.x - 12, c.y + 15, 106, 12, -0.14, 0, TAU_); ctx.fill();
    ctx.strokeStyle = OCHRE_L; ctx.lineWidth = 3; ctx.beginPath();
    for (let k = 0; k < 5; k++) { const x0 = c.x - 90 + k * 38; ctx.moveTo(x0, c.y + 20); ctx.lineTo(x0 + 10, c.y + 8); ctx.lineTo(x0 + 22, c.y + 8); ctx.lineTo(x0 + 22, c.y + 18); ctx.lineTo(x0 + 32, c.y + 18); }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke(bp);
  }
  // 头颈喙羽冠
  drawMayaHead(ctx, pose, t);
  // 近侧曲柄与踏板
  { const b = pose.bike; tubeLine(ctx, b.bb, b.pedalNear, 7.2, BLUE, INK, 4); ctx.save(); ctx.translate(b.pedalNear.x, b.pedalNear.y); roundRectPath(ctx, -21, -7, 42, 14, 5.5); ctx.fillStyle = OCHRE; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.6; ctx.stroke(); ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, TAU_); ctx.fill(); ctx.restore(); }
  drawMayaLeg(ctx, pose, 'near');
  drawNearWing(ctx, pose);
  ctx.restore();
}

/* ============================== 场景导出 ============================== */
export default {
  id: 's07_maya',
  render(ctx, t, env) {
    ctx.save();
    const dx = Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
    // 底纸 / 出血页边（1.0×）
    const base = getCached('s07_maya:base:v2', VW, 1000, buildBgBase);
    ctx.drawImage(base, LEFT, 0, VW, 1000);
    // 远景天幕：神庙、星体、日轮与羽蛇只吃 0.40× 世界速度（反向补偿 0.60×dx）
    const skyfar = getCached('s07_maya:skyfar:v1', FAR_W, 1000, buildSkyFar);
    ctx.save();
    ctx.beginPath(); ctx.rect(24, 142, 954, 328); ctx.clip();
    ctx.translate(-dx * (1 - FAR_F), 0);
    ctx.drawImage(skyfar, FAR_LEFT, 0, FAR_W, 1000);
    ctx.restore();
    // 天幕边框、象形字柱、历法、书吏猴、地面、账本、题签、折痕与颗粒：1.0× 世界坐标
    paintSkyFrame(ctx);
    const over = getCached('s07_maya:over:v2', VW, 1000, buildBgOver);
    ctx.drawImage(over, LEFT, 0, VW, 1000);
    const pose = computePose(t);
    drawTally(ctx, t, env.local, pose);
    drawMayaRig(ctx, pose, t);
    ctx.restore();
  },
};
