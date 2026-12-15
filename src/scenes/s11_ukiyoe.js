/**
 * s11 日本浮世绘 Ukiyo-e: Tōkaidō（1830 年代，広重風東海道）
 * 和纸底、木版套印微错位；靛蓝ぼかし天空、雪冠富士、翻卷海浪、古松、
 * 宿场茶屋与木刻斜雨；主角以普鲁士蓝/朱红/鹅黄/草绿平涂与粗墨线重绘：
 * 鹈鹕头戴旅人斗笠、车把挂印染包袱、鞍后悬葫芦，淡定骑行在米褐驿路上。
 */
import * as kit from '../kit/index.js';
import {
  computePose, bodyPath, headPath, wingPath, tailPath, pouchPath,
  upperBillPath, lowerBillPath, featherPath, spokeSegments,
} from '../rig/index.js';

const { TAU, clamp, lerp, smoothstep, seededRandom, hash01, window01 } = kit;
const { getCached, drawText, traceSmooth, roundRectPath } = kit;

const LEFT = -3500 / 9;
const WIDTH = 16000 / 9;
// 独立远景层（天空/云/富士/远山/远海）：慢速视差 0.40×，横向出血 ±600
const FAR_F = 0.40, FAR_PAD = 600;
const FAR_LEFT = LEFT - FAR_PAD, FAR_W = WIDTH + FAR_PAD * 2, FAR_RIGHT = FAR_LEFT + FAR_W;
const INK = '#1d1b17';
const SUMI = '#26231e';
const BLUE = '#1f4667';
const PRUSSIAN = '#173a5b';
const VERM = '#c8482f';
const YELLOW = '#e2ac48';
const GREEN = '#48724a';
const CREAM = '#f5ecd4';
const PAPER = '#f0e3c5';

function sFill(g, pts, col, tension = 0.5) { g.beginPath(); traceSmooth(g, pts, true, tension); g.fillStyle = col; g.fill(); }
function sStroke(g, pts, w, col, closed = false, tension = 0.5) {
  g.beginPath(); traceSmooth(g, pts, closed, tension); g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke();
}
function polyFill(g, pts, col) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); g.fillStyle = col; g.fill(); }
function polyStroke(g, pts, w, col) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.stroke(); }
function ribbonPoly(pts, widths) {
  const left = [], right = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
    let dx = c[0] - a[0], dy = c[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const w = widths[i] / 2;
    left.push([p[0] - dy * w, p[1] + dx * w]); right.push([p[0] + dy * w, p[1] - dx * w]);
  }
  return left.concat(right.reverse());
}
function botak(x, y) { return [x, y]; }

// ============================================================ 背景（缓存）
function drawWave(g, x, y, s, flip) {
  g.save(); g.translate(x, y); g.scale(flip * s, s);
  // 波身
  const body = [[-190, 46], [-152, 2], [-124, -34], [-88, -68], [-44, -100], [2, -128], [48, -150], [92, -164], [128, -160], [154, -142], [166, -118], [158, -104], [146, -112], [134, -106], [118, -120], [96, -132], [74, -126], [60, -104], [54, -76], [62, -50], [82, -30], [112, -8], [150, 16], [196, 46], [120, 58], [-120, 58]];
  g.beginPath(); traceSmooth(g, body, true, 0.5);
  const gr = g.createLinearGradient(0, -170, 0, 50);
  gr.addColorStop(0, '#3e7b9e'); gr.addColorStop(0.45, '#285d86'); gr.addColorStop(1, '#173f61');
  g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(17,34,52,0.9)'; g.lineWidth = 2.6; g.lineJoin = 'round'; g.stroke();
  // 体内顺势的平行水纹
  g.save(); g.clip();
  for (let k = 1; k <= 4; k++) {
    const q = 1 - k * 0.14;
    g.beginPath(); g.moveTo(-180 * q, 50);
    g.bezierCurveTo(-116 * q, 4, -54 * q, -64, 22 * q, -106 * q);
    g.bezierCurveTo(62 * q, -128 * q, 102 * q, -142 * q, 136 * q, -126 * q);
    g.strokeStyle = k % 2 ? 'rgba(154,205,222,0.8)' : 'rgba(16,44,70,0.7)'; g.lineWidth = k % 2 ? 3.4 : 2.4; g.lineCap = 'round'; g.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const a = i * 0.5 + 0.2;
    const px = -120 + i * 20, py = 20 - i * 2.2;
    g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + 14, py - 8, px + 30, py + 2);
    g.strokeStyle = 'rgba(163,210,226,0.5)'; g.lineWidth = 2; g.stroke();
  }
  g.restore();
  // 浪尖白沫与爪形浪花
  const foam = [[-44, -104, 14], [-12, -122, 15], [22, -138, 14], [56, -152, 15], [90, -163, 16], [124, -161, 17], [150, -146, 15], [164, -124, 12], [156, -106, 11], [94, -130, 10], [64, -106, 10], [60, -76, 10], [72, -52, 9]];
  for (const [fx, fy, fr] of foam) { g.beginPath(); g.arc(fx, fy, fr, 0, TAU); g.fillStyle = '#f7f1e2'; g.fill(); g.strokeStyle = 'rgba(24,52,76,0.45)'; g.lineWidth = 1.4; g.stroke(); }
  for (let i = 0; i < 7; i++) {
    const bx = 50 + i * 16, by = -152 - Math.sin(i) * 6;
    g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx - 10, by - 24, bx - 32, by - 28);
    g.strokeStyle = '#f7f1e2'; g.lineWidth = 8 - i * 0.4; g.lineCap = 'round'; g.stroke();
  }
  for (let i = 0; i < 34; i++) { const a = i * 2.39, rr = 16 + (i * 37) % 120; g.beginPath(); g.arc(120 + Math.cos(a) * rr, -140 + Math.sin(a) * rr * 0.7, 2 + (i % 3) * 1.2, 0, TAU); g.fillStyle = 'rgba(247,241,226,' + (0.5 + (i % 4) * 0.12) + ')'; g.fill(); }
  g.restore();
}

function pineCluster(g, x, y, r, seed, fan) {
  const rnd = seededRandom(seed);
  const base = fan || -Math.PI / 2;
  const spread = fan ? 1.2 : 2.2;
  // 下层深绿
  for (let layer = 0; layer < 3; layer++) {
    const n = layer === 0 ? 20 : layer === 1 ? 20 : 12;
    for (let i = 0; i < n; i++) {
      const a = base + (rnd() - 0.5) * spread * 2;
      const len = r * (0.55 + rnd() * 0.5);
      const sx = x + (rnd() - 0.5) * 8, sy = y + (rnd() - 0.5) * 6;
      const ex = sx + Math.cos(a) * len, ey = sy + Math.sin(a) * len;
      const mx = (sx + ex) / 2 + Math.cos(a + 1.57) * len * 0.16, my = (sy + ey) / 2 + Math.sin(a + 1.57) * len * 0.16;
      g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(mx, my, ex, ey);
      if (layer === 0) { g.strokeStyle = '#27492f'; g.lineWidth = 3; }
      else if (layer === 1) { g.strokeStyle = '#4b7a48'; g.lineWidth = 2.2; }
      else { g.strokeStyle = layer === 2 ? '#2e5637' : '#78a060'; g.lineWidth = 1.5; }
      g.lineCap = 'round'; g.stroke();
    }
  }
  g.beginPath(); g.arc(x, y, r * 0.14, 0, TAU); g.fillStyle = '#27492f'; g.fill();
}

function drawFuji(g) {
  const px = 770, py = 296, baseY = 650, hw = 262;
  const halfAt = (y) => 14 + hw * Math.pow(clamp((y - py) / (baseY - py)), 1.22);
  // 远山薄影：向两侧出血区延展成连续远岭
  sFill(g, [[FAR_LEFT, 600], [-870, 572], [-750, 586], [-620, 558], [-500, 590], [-389, 606], [-280, 560], [-170, 578], [-60, 600], [40, 602], [120, 628], [160, 650], [FAR_LEFT, 650]], '#93b3bf', 0.5);
  sFill(g, [[960, 626], [1050, 592], [1150, 576], [1260, 600], [1389, 612], [1490, 580], [1600, 594], [1730, 566], [1850, 592], [FAR_RIGHT, 578], [FAR_RIGHT, 650], [960, 650]], '#9bbac3', 0.5);
  // 富士山体
  g.beginPath(); g.moveTo(px - halfAt(baseY), baseY);
  for (let i = 1; i <= 26; i++) { const y = lerp(baseY, py, i / 26); g.lineTo(px - halfAt(y), y); }
  g.lineTo(px - 13, py); g.lineTo(px + 13, py);
  for (let i = 26; i >= 0; i--) { const y = lerp(baseY, py, i / 26); g.lineTo(px + halfAt(y), y); }
  g.closePath();
  const gr = g.createLinearGradient(0, py, 0, baseY);
  gr.addColorStop(0, '#2e5a7c'); gr.addColorStop(0.38, '#376a8d'); gr.addColorStop(0.78, '#5a8ba4'); gr.addColorStop(1, '#a9c0c2');
  g.fillStyle = gr; g.fill();
  g.save(); g.clip();
  // 山体木纹感竖擦
  const r = seededRandom(1833);
  for (let i = 0; i < 34; i++) {
    const x = px - 250 + r() * 500, y = 380 + r() * 240, l = 30 + r() * 70;
    g.strokeStyle = r() > 0.5 ? 'rgba(214,230,228,0.2)' : 'rgba(18,48,74,0.3)'; g.lineWidth = 1.2 + r() * 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x - px) * 0.05, y + l); g.stroke();
  }
  // 雪冠：下缘锯齿
  const sy = 446;
  g.beginPath(); g.moveTo(px - halfAt(350) - 8, 350);
  g.lineTo(px - halfAt(350) - 8, 350);
  // 用山形左缘从 350 到峰顶
  g.lineTo(px - halfAt(350), 350);
  for (let i = 1; i <= 10; i++) { const y = lerp(350, py, i / 10); g.lineTo(px - halfAt(y), y); }
  g.lineTo(px + halfAt(py), py);
  for (let i = 10; i >= 1; i--) { const y = lerp(350, py, i / 10); g.lineTo(px + halfAt(y), y); }
  g.lineTo(px + halfAt(sy), sy);
  // 锯齿下缘从右往左
  const zz = 14;
  for (let i = 1; i <= zz; i++) {
    const u = i / zz; const x = lerp(px + halfAt(sy), px - halfAt(sy), u);
    const dy = (i % 2 ? 30 : -6) + Math.sin(i * 1.7) * 6;
    g.lineTo(x, sy + dy);
  }
  g.closePath();
  g.fillStyle = '#f8f3e5'; g.fill();
  g.strokeStyle = 'rgba(29,45,58,0.85)'; g.lineWidth = 2.2; g.stroke();
  // 雪纹
  for (let i = 0; i < 12; i++) {
    const x = px - 60 + i * 11, y = 360 + (i % 4) * 14;
    g.strokeStyle = 'rgba(76,112,136,0.45)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x - px) * 0.09, y + 26); g.stroke();
  }
  g.restore();
  // 勾边
  g.strokeStyle = '#1f3447'; g.lineWidth = 2.8; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(px - halfAt(baseY), baseY);
  for (let i = 1; i <= 26; i++) { const y = lerp(baseY, py, i / 26); g.lineTo(px - halfAt(y), y); }
  g.lineTo(px - 13, py); g.lineTo(px + 13, py);
  for (let i = 26; i >= 0; i--) { const y = lerp(baseY, py, i / 26); g.lineTo(px + halfAt(y), y); }
  g.stroke();
  // 山腰霞带
  for (let i = 0; i < 4; i++) {
    const yy = 588 + i * 15, x = px - 190 + i * 58;
    g.fillStyle = 'rgba(246,236,214,' + (0.55 + i * 0.08) + ')';
    g.beginPath(); g.ellipse(x + 80, yy, 185 - i * 20, 9 + i, -0.03 + i * 0.02, 0, TAU); g.fill();
  }
  // 山脚树林剪影
  const r2 = seededRandom(778);
  for (let i = 0; i < 40; i++) {
    const x = 470 + r2() * 610, yy = 635 + r2() * 14;
    g.beginPath(); g.arc(x, yy, 9 + r2() * 12, Math.PI, TAU); g.fillStyle = i % 3 ? '#2e5670' : '#3e6b80'; g.fill();
  }
  g.fillStyle = '#f0e3c5'; g.fillRect(FAR_LEFT, 646, FAR_W, 64);
}

function drawSky(g) {
  // 纸底
  g.fillStyle = PAPER; g.fillRect(FAR_LEFT, 0, FAR_W, 1000);
  const r = seededRandom(1830);
  // 天空渐变（ぼかし）
  const gr = g.createLinearGradient(0, 0, 0, 650);
  gr.addColorStop(0, '#123253'); gr.addColorStop(0.16, '#1b4063'); gr.addColorStop(0.36, '#356585'); gr.addColorStop(0.58, '#78a2b5'); gr.addColorStop(0.78, '#c4cfbf'); gr.addColorStop(0.94, '#efe2c5'); gr.addColorStop(1, '#f0e3c5');
  g.fillStyle = gr; g.fillRect(FAR_LEFT, 0, FAR_W, 652);
  // 木版摺刷的横向色带
  for (let i = 0; i < Math.round(64 * FAR_W / WIDTH); i++) {
    const y = r() * 580; const hh = 1.4 + r() * 12;
    g.fillStyle = y < 330 ? 'rgba(9,30,54,' + (0.025 + r() * 0.06).toFixed(3) + ')' : 'rgba(247,238,216,' + (0.02 + r() * 0.06).toFixed(3) + ')';
    g.fillRect(FAR_LEFT, y, FAR_W, hh);
  }
  // 顶部渐变过渡的细点（木版擦出的砂目）
  for (let i = 0; i < Math.round(1100 * FAR_W / WIDTH); i++) {
    const y = r() * r() * 150; g.fillStyle = 'rgba(8,26,48,' + (0.12 + r() * 0.25).toFixed(3) + ')';
    g.fillRect(FAR_LEFT + r() * FAR_W, y, 1.4 + r() * 1.6, 1.4 + r() * 1.2);
  }
  // 晕染中的云带：中心原位 + 两侧出血区续画
  const clouds = [[-760, 170, 360, 28, 0.62], [-500, 126, 280, 22, 0.5], [-210, 190, 240, 20, 0.55], [520, 150, 380, 30, 0.75], [690, 208, 320, 24, 0.7], [290, 222, 230, 20, 0.6], [900, 110, 250, 22, 0.5], [1180, 164, 340, 28, 0.62], [1440, 222, 300, 22, 0.55], [1690, 134, 260, 20, 0.5]];
  for (const [cx0, cy0, ww, hh, a] of clouds) {
    g.fillStyle = 'rgba(246,232,209,' + a + ')';
    g.beginPath(); g.ellipse(cx0, cy0, ww / 2, hh / 2, -0.02, 0, TAU); g.fill();
    g.fillStyle = 'rgba(232,196,160,' + (a * 0.45) + ')';
    g.beginPath(); g.ellipse(cx0 + 20, cy0 + hh / 2 - 2, ww / 2 - 24, hh / 4, -0.02, 0, TAU); g.fill();
  }
  // 远飞雁：中心雁阵 + 两侧远阵
  const geese = [[470, 252, 1], [500, 236, 0.8], [532, 262, 0.9], [558, 242, 0.7], [608, 196, 0.8], [-640, 226, 0.8], [-596, 210, 0.7], [-560, 232, 0.75], [1146, 178, 0.8], [1186, 160, 0.9], [1228, 184, 0.7], [1560, 220, 0.75], [1602, 202, 0.65]];
  for (const [bx0, by0, s] of geese) {
    g.strokeStyle = 'rgba(30,44,58,0.8)'; g.lineWidth = 1.7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(bx0 - 9 * s, by0 + 2 * s); g.quadraticCurveTo(bx0 - 4 * s, by0 - 5 * s, bx0, by0); g.quadraticCurveTo(bx0 + 4 * s, by0 - 5 * s, bx0 + 9 * s, by0 + 2 * s); g.stroke();
  }
}

function drawSea(g) {
  const sg = g.createLinearGradient(0, 612, 0, 722);
  sg.addColorStop(0, '#3a7096'); sg.addColorStop(0.4, '#285a83'); sg.addColorStop(1, '#1a4469');
  g.fillStyle = sg; g.fillRect(FAR_LEFT, 612, FAR_W, 112);
  // 水平墨线（远处水面）
  g.strokeStyle = 'rgba(15,36,58,0.6)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(FAR_LEFT, 613); g.lineTo(FAR_RIGHT, 613); g.stroke();
  // 小浪纹排（青海波的感觉）：横贯远景出血区
  const rr = seededRandom(6121);
  for (let row = 0; row < 4; row++) {
    const yy = 634 + row * 21;
    for (let x = FAR_LEFT - 20 + (row % 2) * 23; x < FAR_RIGHT + 30; x += 46) {
      const hgt = 17 + row * 2.6;
      g.beginPath(); g.moveTo(x - 24, yy); g.quadraticCurveTo(x, yy - hgt * 1.9, x + 24, yy);
      g.strokeStyle = 'rgba(238,231,209,0.8)'; g.lineWidth = 2.2; g.lineCap = 'round'; g.stroke();
      g.beginPath(); g.moveTo(x - 16, yy); g.quadraticCurveTo(x, yy - hgt * 1.15, x + 16, yy);
      g.strokeStyle = 'rgba(14,38,62,0.6)'; g.lineWidth = 1.6; g.stroke();
      if (rr() > 0.45) { g.beginPath(); g.arc(x + (rr() - 0.5) * 12, yy - hgt * 1.45, 2 + rr() * 1.6, 0, TAU); g.fillStyle = 'rgba(248,243,227,0.85)'; g.fill(); }
    }
  }
  // 远处小帆船
  g.save(); g.translate(568, 603);
  g.fillStyle = '#f6eedc'; g.strokeStyle = INK; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(0, -26); g.lineTo(16, 0); g.lineTo(-12, 0); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -26); g.lineTo(0, 5); g.stroke();
  g.beginPath(); g.moveTo(-20, 5); g.quadraticCurveTo(0, 13, 22, 4); g.lineTo(16, 10); g.lineTo(-14, 10); g.closePath(); g.fillStyle = '#6b5134'; g.fill(); g.stroke();
  g.restore();
  // 大浪：右侧出血区、左侧边缘 + 两侧出血区续浪
  drawWave(g, 1195, 668, 1.18, 1);
  drawWave(g, 1088, 684, 0.55, 1);
  drawWave(g, -235, 676, 0.95, 1);
  drawWave(g, -90, 690, 0.5, 1);
  drawWave(g, -700, 676, 0.78, 1);
  drawWave(g, -520, 690, 0.46, 1);
  drawWave(g, 1460, 674, 0.82, 1);
  drawWave(g, 1650, 688, 0.5, 1);
  drawWave(g, 1810, 668, 0.7, 1);
  // 浪花飞沫
  const sp = seededRandom(8912);
  for (let i = 0; i < 40; i++) {
    const x = 1010 + sp() * 360, y = 480 + sp() * 160;
    g.beginPath(); g.arc(x + (i % 3), y, 1.8 + sp() * 2.8, 0, TAU); g.fillStyle = 'rgba(249,244,231,' + (0.5 + sp() * 0.4) + ')'; g.fill();
  }
  const sp2 = seededRandom(8914);
  for (let i = 0; i < 26; i++) {
    const x = -800 + sp2() * 500, y = 486 + sp2() * 150;
    g.beginPath(); g.arc(x, y, 1.8 + sp2() * 2.6, 0, TAU); g.fillStyle = 'rgba(249,244,231,' + (0.45 + sp2() * 0.35) + ')'; g.fill();
  }
  const sp3 = seededRandom(8916);
  for (let i = 0; i < 22; i++) {
    const x = 1450 + sp3() * 440, y = 488 + sp3() * 150;
    g.beginPath(); g.arc(x, y, 1.8 + sp3() * 2.6, 0, TAU); g.fillStyle = 'rgba(249,244,231,' + (0.45 + sp3() * 0.35) + ')'; g.fill();
  }
}

function drawRoad(g) {
  // 驿路（米褐、木刻纹理）
  const top = [[LEFT, 716], [-140, 712], [120, 709], [380, 712], [640, 714], [820, 710], [1000, 706], [1180, 712], [1389, 716]];
  g.beginPath(); g.moveTo(top[0][0], top[0][1]); traceSmooth(g, top, false, 0.4);
  g.lineTo(LEFT + WIDTH, 1000); g.lineTo(LEFT, 1000); g.closePath();
  const gr = g.createLinearGradient(0, 708, 0, 1000);
  gr.addColorStop(0, '#e3cda0'); gr.addColorStop(0.35, '#d9c08f'); gr.addColorStop(1, '#bfa171');
  g.fillStyle = gr; g.fill();
  g.save(); g.clip();
  const r = seededRandom(1834);
  // 土路横向木纹擦痕
  for (let i = 0; i < 80; i++) {
    const y = 720 + r() * 270; const x0 = LEFT + r() * WIDTH, l = 60 + r() * 280;
    g.strokeStyle = r() > 0.5 ? 'rgba(246,233,206,0.4)' : 'rgba(120,94,56,' + (0.12 + r() * 0.16).toFixed(3) + ')';
    g.lineWidth = 1 + r() * 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo(x0 + l / 2, y + (r() - 0.5) * 8, x0 + l, y + (r() - 0.5) * 6); g.stroke();
  }
  // 透视车辙（向前汇聚的弧线）
  for (const [x0, spread] of [[505, 260], [498, 150], [520, 380]]) {
    g.strokeStyle = 'rgba(105,80,50,0.25)'; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(x0 - spread / 2, 1000); g.quadraticCurveTo(x0 - 20, 850, x0, 718); g.stroke();
    g.beginPath(); g.moveTo(x0 + spread / 2, 1000); g.quadraticCurveTo(x0 + 20, 850, x0, 718); g.stroke();
  }
  // 细碎小石子与草屑
  for (let i = 0; i < 130; i++) {
    const x = LEFT + r() * WIDTH, y = 722 + r() * 262;
    g.fillStyle = r() > 0.5 ? 'rgba(92,74,48,0.36)' : 'rgba(250,240,215,0.6)';
    g.beginPath(); g.ellipse(x, y, 1.5 + r() * 3.6, 0.9 + r() * 1.4, r() * 3, 0, TAU); g.fill();
  }
  g.restore();
  // 路缘墨线 + 草
  g.strokeStyle = 'rgba(40,32,22,0.86)'; g.lineWidth = 3.2; g.lineCap = 'round';
  g.beginPath(); g.moveTo(LEFT, 717); for (const p of top) g.lineTo(p[0], p[1]); g.stroke();
  for (let i = 0; i < 46; i++) {
    const x = LEFT + 14 + i * 39 + (r() - 0.5) * 20; const y = 713 + Math.sin(x * 0.09) * 3;
    g.strokeStyle = i % 3 ? 'rgba(58,94,58,0.8)' : 'rgba(38,52,34,0.8)'; g.lineWidth = 1.8;
    for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x, y + 3); g.quadraticCurveTo(x + (k - 1) * 5, y - 3, x + (k - 1) * 8, y - 5 - k); g.stroke(); }
  }
}

function drawPine(g) {
  const trunk = [[46, 856], [62, 810], [58, 756], [72, 700], [92, 646], [110, 596], [130, 546], [126, 502], [152, 462], [190, 438], [236, 420]];
  const tw = [52, 48, 43, 37, 31, 27, 23, 18, 14, 11, 9];
  const tp = ribbonPoly(trunk, tw);
  g.beginPath(); traceSmooth(g, tp, true, 0.32); g.fillStyle = '#9b6c3f'; g.fill(); g.strokeStyle = INK; g.lineWidth = 3.4; g.lineJoin = 'round'; g.stroke();
  g.save(); g.beginPath(); traceSmooth(g, tp, true, 0.32); g.clip();
  const r = seededRandom(9081);
  // 树皮鳞片
  for (let i = 0; i < 42; i++) {
    const y = 430 + r() * 420, x = 98 - (y - 430) * 0.135 + (r() - 0.5) * 38;
    g.strokeStyle = 'rgba(54,34,18,0.75)'; g.lineWidth = 1.7;
    g.beginPath(); g.arc(x, y, 7 + r() * 7, -0.9, 1.7); g.stroke();
    g.strokeStyle = 'rgba(236,206,150,0.5)'; g.lineWidth = 1.2;
    g.beginPath(); g.arc(x + 2, y - 2, 5 + r() * 5, -1.2, 1.2); g.stroke();
  }
  g.fillStyle = 'rgba(226,172,72,0.22)'; g.fillRect(20, 420, 80, 440);
  g.restore();
  // 枝
  const branches = [
    { pts: [[90, 626], [128, 618], [166, 606], [202, 590]], w: [15, 11, 8, 5] },
    { pts: [[128, 500], [160, 488], [198, 478], [238, 470]], w: [14, 11, 8, 5] },
    { pts: [[192, 437], [238, 426], [284, 420], [336, 414]], w: [12, 9, 7, 4] },
    { pts: [[232, 422], [244, 388], [252, 354], [250, 326]], w: [11, 8, 6, 3.5] },
    { pts: [[74, 690], [118, 676], [160, 670]], w: [11, 7, 4] },
    { pts: [[152, 462], [190, 456], [224, 448]], w: [8, 6, 3.5] },
  ];
  for (const b of branches) {
    const bp = ribbonPoly(b.pts, b.w);
    g.beginPath(); traceSmooth(g, bp, true, 0.35); g.fillStyle = '#8c6037'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.8; g.stroke();
  }
  // 松针团
  const clusters = [[204, 586, 58, 1, -0.15], [146, 598, 46, 11, -0.3], [244, 466, 58, 2, -0.05], [336, 410, 60, 3, 0.1], [252, 318, 54, 4, -0.1], [166, 668, 48, 5, 0.15], [226, 446, 48, 6, 0], [268, 382, 46, 7, -0.1], [304, 420, 48, 8, 0.1], [180, 618, 46, 12, 0.1], [288, 492, 46, 13, 0.1], [290, 440, 44, 14, 0.05], [206, 420, 42, 15, 0.2], [372, 424, 40, 16, 0.15], [232, 316, 42, 17, 0.15], [118, 678, 34, 18, 0.25], [262, 352, 40, 19, -0.05], [328, 444, 42, 20, 0.2]];
  for (const [x, y, rad, sd, tilt] of clusters) pineCluster(g, x, y, rad, 600 + sd, -Math.PI / 2 + tilt);
  // 树根土坡
  sFill(g, [[14, 868], [42, 838], [78, 842], [110, 868], [96, 890], [8, 888]], '#b79b6e', 0.5);
  g.strokeStyle = 'rgba(40,32,22,0.8)'; g.lineWidth = 2.4; g.beginPath(); traceSmooth(g, [[14, 868], [42, 838], [78, 842], [110, 868]], false, 0.5); g.stroke();
}

function drawHouse(g) {
  // 茶屋：茅葺屋顶 + 木格墙 + 蓝暖帘 + 纸灯
  g.save();
  // 屋顶
  const roof = [[824, 676], [850, 614], [886, 576], [930, 556], [974, 560], [1012, 596], [1046, 672], [1028, 682], [838, 682]];
  g.beginPath(); traceSmooth(g, roof, true, 0.28); g.fillStyle = '#c7a066'; g.fill();
  g.save(); g.clip();
  const r = seededRandom(4321);
  for (let i = 0; i < 46; i++) {
    const x = 832 + r() * 214, y = 562 + r() * 112;
    g.strokeStyle = r() > 0.45 ? 'rgba(112,78,38,0.5)' : 'rgba(242,218,160,0.5)'; g.lineWidth = 1.2 + r() * 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x - 930) * 0.12 + (r() - 0.5) * 4, y + 18 + r() * 14); g.stroke();
  }
  g.fillStyle = 'rgba(78,52,24,0.32)'; g.fillRect(824, 647, 226, 36);
  g.restore();
  g.strokeStyle = INK; g.lineWidth = 3.4; g.lineJoin = 'round'; g.beginPath(); traceSmooth(g, roof, true, 0.28); g.stroke();
  // 屋脊
  g.strokeStyle = INK; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(888, 577); g.quadraticCurveTo(930, 551, 974, 560); g.stroke();
  g.strokeStyle = '#5a3e22'; g.lineWidth = 3; g.beginPath(); g.moveTo(890, 575); g.quadraticCurveTo(930, 552, 972, 560); g.stroke();
  // 千木式屋脊装饰
  g.strokeStyle = INK; g.lineWidth = 3;
  g.beginPath(); g.moveTo(914, 563); g.lineTo(904, 540); g.moveTo(946, 553); g.lineTo(956, 530); g.stroke();
  // 墙
  g.fillStyle = '#f1e6cb'; g.fillRect(846, 680, 178, 116);
  g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(846, 680, 178, 116);
  // 檐下暗带
  g.fillStyle = 'rgba(70,48,24,0.5)'; g.fillRect(848, 682, 174, 13);
  // 木柱
  g.fillStyle = '#6c4a2a';
  for (const x of [846, 884, 936, 984, 1018]) g.fillRect(x, 682, 6, 114);
  g.fillStyle = 'rgba(28,22,14,0.8)'; for (const x of [846, 884, 936, 984, 1018]) g.fillRect(x + 4.5, 682, 1.6, 114);
  // 蓝暖帘（noren）
  g.fillStyle = BLUE; g.fillRect(892, 700, 98, 58);
  g.strokeStyle = INK; g.lineWidth = 2.6; g.strokeRect(892, 700, 98, 58);
  g.strokeStyle = 'rgba(14,30,48,0.85)'; g.lineWidth = 2; g.beginPath(); g.moveTo(925, 702); g.lineTo(925, 758); g.moveTo(957, 702); g.lineTo(957, 758); g.stroke();
  // 暖帘上的白浪纹
  g.strokeStyle = CREAM; g.lineWidth = 2.2;
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(908 + i * 33, 740, 10, Math.PI, TAU); g.stroke(); g.beginPath(); g.arc(908 + i * 33, 750, 10, Math.PI, TAU); g.stroke(); }
  // 暖帘下方露出的门洞
  g.fillStyle = '#3d2b1a'; g.fillRect(892, 758, 98, 38);
  g.fillStyle = 'rgba(226,172,72,0.5)'; g.fillRect(900, 764, 36, 28);
  g.strokeStyle = INK; g.lineWidth = 1.8; g.strokeRect(900, 764, 36, 28);
  for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(900 + i * 12, 764); g.lineTo(900 + i * 12, 792); g.stroke(); }
  // 右侧格子窗
  g.fillStyle = '#f7eed7'; g.fillRect(946, 708, 68, 46); g.strokeStyle = INK; g.lineWidth = 2.2; g.strokeRect(946, 708, 68, 46);
  g.lineWidth = 1.4; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(946 + i * 17, 708); g.lineTo(946 + i * 17, 754); g.moveTo(946, 708 + i * 11.5); g.lineTo(1014, 708 + i * 11.5); g.stroke(); }
  // 木柱下部石础
  g.fillStyle = '#8a8a7c'; for (const x of [846, 884, 936, 984, 1018]) g.fillRect(x - 2, 790, 11, 7);
  // 招牌“茶屋”
  g.fillStyle = '#3a2a18'; g.fillRect(902, 676, 58, 27); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(902, 676, 58, 27);
  drawText(g, '茶屋', 931, 697, { size: 20, family: 'kai', weight: 'bold', color: CREAM, align: 'center', baseline: 'alphabetic' });
  // 纸灯
  g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(860, 686); g.lineTo(860, 700); g.stroke();
  g.fillStyle = '#f5e6bc'; g.strokeStyle = INK; g.lineWidth = 2.2;
  g.beginPath(); g.ellipse(860, 718, 13, 19, 0, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = 'rgba(200,72,47,0.85)'; g.fillRect(847, 712, 26, 5); g.fillRect(848, 722, 24, 4);
  drawText(g, '宿', 860, 724, { size: 15, family: 'kai', weight: 'bold', color: INK, align: 'center' });
  g.restore();
}

function drawTravelers(g) {
  // 两个戴斗笠的行旅
  const walker = (x, y, s, col, seed) => {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.strokeStyle = INK; g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round';
    // 腿
    g.beginPath(); g.moveTo(-5, -24); g.lineTo(-9, -2); g.moveTo(4, -24); g.lineTo(9, -3); g.stroke();
    // 身体（和服）
    g.beginPath(); g.moveTo(-14, -26); g.lineTo(-9, -60); g.quadraticCurveTo(0, -66, 9, -60); g.lineTo(15, -26); g.closePath();
    g.fillStyle = col; g.fill(); g.stroke();
    g.strokeStyle = 'rgba(245,236,212,0.7)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-12, -36); g.lineTo(12, -40); g.stroke();
    // 头
    g.beginPath(); g.arc(0, -72, 9, 0, TAU); g.fillStyle = '#e9c89f'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
    // 斗笠
    g.beginPath(); g.moveTo(-26, -79); g.lineTo(0, -101); g.lineTo(26, -79); g.closePath(); g.fillStyle = '#d9b464'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.2; g.stroke();
    g.strokeStyle = 'rgba(70,50,26,0.75)'; g.lineWidth = 1.2; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 4, -98 + Math.abs(i) * 2.5); g.lineTo(i * 9, -80); g.stroke(); }
    // 手杖
    g.strokeStyle = '#5b3e22'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(15, -54); g.lineTo(24, 0); g.stroke();
    // 背上的包袱
    g.fillStyle = '#9b6c3f'; g.strokeStyle = INK; g.lineWidth = 1.8; g.beginPath(); g.ellipse(-12, -52, 8, 12, 0.2, 0, TAU); g.fill(); g.stroke();
    g.restore();
  };
  walker(902, 802, 1.0, '#2e5a7c', 1);
  walker(950, 796, 0.88, '#7a4b36', 2);
}

function drawSignpost(g) {
  g.save(); g.translate(806, 808);
  g.fillStyle = '#5a3c22'; g.fillRect(-3, -130, 7, 132); g.strokeStyle = INK; g.lineWidth = 2.2; g.strokeRect(-3, -130, 7, 132);
  g.fillStyle = '#e8d8b4'; g.fillRect(-19, -136, 40, 88); g.strokeStyle = INK; g.lineWidth = 2.6; g.strokeRect(-19, -136, 40, 88);
  g.strokeStyle = 'rgba(90,62,34,0.6)'; g.lineWidth = 1; g.strokeRect(-15, -132, 32, 80);
  drawText(g, '東', 1, -112, { size: 22, family: 'kai', weight: 'bold', color: INK, align: 'center', baseline: 'middle' });
  drawText(g, '海', 1, -90, { size: 22, family: 'kai', weight: 'bold', color: INK, align: 'center', baseline: 'middle' });
  drawText(g, '道', 1, -68, { size: 22, family: 'kai', weight: 'bold', color: INK, align: 'center', baseline: 'middle' });
  g.fillStyle = '#9a9a88'; g.beginPath(); g.ellipse(0, 2, 22, 7, 0, 0, TAU); g.fill();
  g.restore();
}

function drawPaperBaseTexture(g) {
  const r = seededRandom(11091);
  // 和纸纤维
  for (let i = 0; i < 800; i++) {
    const x = LEFT + r() * WIDTH, y = r() * 1000, l = 8 + r() * 40, a = r() * Math.PI;
    g.strokeStyle = r() > 0.5 ? 'rgba(255,250,232,' + (0.06 + r() * 0.1).toFixed(3) + ')' : 'rgba(104,82,46,' + (0.04 + r() * 0.07).toFixed(3) + ')';
    g.lineWidth = 0.6 + r() * 1.1;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 12, y + Math.sin(a) * l * 0.5 + (r() - 0.5) * 8, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  for (let i = 0; i < 260; i++) { const x = LEFT + r() * WIDTH, y = r() * 1000; g.fillStyle = 'rgba(92,68,34,' + (0.05 + r() * 0.1).toFixed(3) + ')'; g.beginPath(); g.arc(x, y, 0.6 + r() * 1.6, 0, TAU); g.fill(); }
  // 大面积淡淡的手漉き纸云斑
  for (let i = 0; i < 7; i++) {
    const x = LEFT + r() * WIDTH, y = r() * 1000, rad = 130 + r() * 240;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, r() > 0.5 ? 'rgba(255,249,231,0.10)' : 'rgba(126,100,56,0.07)'); gr.addColorStop(1, 'rgba(255,249,231,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
}

function buildFarBackground(g) {
  g.save(); g.translate(-FAR_LEFT, 0);
  drawSky(g);
  drawFuji(g);
  drawSea(g);
  // 细微的印刷错位：在天空/山体上叠一层极淡的靛蓝偏移（随远景一起走）
  g.globalAlpha = 0.075; g.fillStyle = BLUE; g.fillRect(FAR_LEFT, 0, FAR_W, 610 + 2.2); g.globalAlpha = 1;
  g.restore();
}
function getFarBackground() {
  return getCached('s11_far_v6', FAR_W, 1000, buildFarBackground);
}
function getBackground() {
  return getCached('s11_bg_v6', 1778, 1000, (g, w, h) => {
    g.save(); g.translate(-LEFT, 0);
    drawRoad(g);
    drawPine(g);
    drawHouse(g);
    drawSignpost(g);
    drawTravelers(g);
    // 背景层斜雨（木刻感）
    const rr = seededRandom(711);
    for (let i = 0; i < 120; i++) {
      const x = LEFT + rr() * WIDTH, y = -30 + rr() * 880, len = 30 + rr() * 70;
      g.strokeStyle = 'rgba(18,36,56,' + (0.16 + rr() * 0.2).toFixed(3) + ')'; g.lineWidth = 0.9 + rr() * 1.3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - len * 0.22, y + len); g.stroke();
    }
    // 地面溅起的雨点
    for (let i = 0; i < 70; i++) { const x = LEFT + rr() * WIDTH, y = 730 + rr() * 250; g.strokeStyle = 'rgba(60,52,38,0.28)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 7, y - 4); g.stroke(); }
    drawPaperBaseTexture(g);
    g.restore();
  });
}

function getGrainOverlay() {
  return getCached('s11_grain_v2', 1778, 1000, (g, w, h) => {
    const r = seededRandom(8821);
    for (let i = 0; i < 520; i++) {
      const x = r() * w, y = r() * h, l = 6 + r() * 26, a = r() * Math.PI;
      g.strokeStyle = r() > 0.5 ? 'rgba(255,250,236,' + (0.05 + r() * 0.08).toFixed(3) + ')' : 'rgba(70,54,30,' + (0.03 + r() * 0.06).toFixed(3) + ')';
      g.lineWidth = 0.6 + r() * 0.9;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    for (let i = 0; i < 420; i++) { g.fillStyle = 'rgba(255,249,232,' + (0.05 + r() * 0.14).toFixed(3) + ')'; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  });
}

// ============================================================ 主角：浮世绘重绘
function drawLegUkiyo(ctx, leg, isNear) {
  const hip = [leg.hip.x, leg.hip.y], knee = [leg.knee.x, leg.knee.y], foot = [leg.foot.x, leg.foot.y];
  const midHK = [lerp(hip[0], knee[0], 0.5) + 4, lerp(hip[1], knee[1], 0.5) + 2];
  const midKF = [lerp(knee[0], foot[0], 0.5) - 2, lerp(knee[1], foot[1], 0.5)];
  const pts = [hip, midHK, knee, midKF, foot];
  const widths = [28, 25, 21, 16, 11];
  const poly = ribbonPoly(pts, widths);
  const fill = isNear ? '#e2a94b' : '#b98338';
  // 墨线外轮廓 + 平涂
  ctx.beginPath(); traceSmooth(ctx, poly, true, 0.3); ctx.fillStyle = fill; ctx.fill();
  // 大腿羽毛袖
  if (isNear) {
    const ang = Math.atan2(knee[1] - hip[1], knee[0] - hip[0]);
    ctx.save(); ctx.translate(lerp(hip[0], knee[0], 0.14), lerp(hip[1], knee[1], 0.14)); ctx.rotate(ang);
    ctx.beginPath(); ctx.ellipse(0, 0, 34, 23, 0, 0, TAU); ctx.fillStyle = '#f7f0dd'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.stroke();
    ctx.strokeStyle = 'rgba(28,26,22,0.6)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-6 + i * 8, 2, 11, 0.35, 1.5); ctx.stroke(); }
    ctx.restore();
  } else {
    ctx.save(); ctx.translate(lerp(hip[0], knee[0], 0.12), lerp(hip[1], knee[1], 0.12)); ctx.rotate(Math.atan2(knee[1] - hip[1], knee[0] - hip[0]));
    ctx.beginPath(); ctx.ellipse(0, 0, 28, 18, 0, 0, TAU); ctx.fillStyle = '#cfd9d8'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.stroke(); ctx.restore();
  }
  ctx.beginPath(); traceSmooth(ctx, poly, true, 0.3); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
  // 膝节
  ctx.beginPath(); ctx.arc(knee[0], knee[1], 8.5, 0, TAU); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(knee[0] - 1.5, knee[1] - 1.5, 2, 0, TAU); ctx.fillStyle = CREAM; ctx.fill();
  // 蹼足
  ctx.beginPath(); ctx.moveTo(leg.web[0][0], leg.web[0][1]); traceSmooth(ctx, leg.web.slice(1), true, 0.25);
  ctx.fillStyle = isNear ? '#e8b052' : '#bd893f'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = 'rgba(28,26,22,0.7)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(leg.foot.x + 1, leg.foot.y - 4); ctx.lineTo(leg.foot.x + 26, leg.foot.y + 0.5); ctx.moveTo(leg.foot.x, leg.foot.y); ctx.lineTo(leg.foot.x + 28, leg.foot.y + 3.5); ctx.stroke();
}

function drawWheelUkiyo(ctx, pose, which) {
  const w = pose.wheels[which], hub = w.hub;
  // 外胎粗墨线
  ctx.beginPath(); ctx.arc(hub.x, hub.y, w.r, 0, TAU); ctx.strokeStyle = INK; ctx.lineWidth = 8.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(hub.x, hub.y, w.r - 5.2, 0, TAU); ctx.strokeStyle = '#f4ead2'; ctx.lineWidth = 2.2; ctx.stroke();
  // 朱红轮圈
  ctx.beginPath(); ctx.arc(hub.x, hub.y, w.rimR, 0, TAU); ctx.strokeStyle = VERM; ctx.lineWidth = 4.8; ctx.stroke();
  ctx.beginPath(); ctx.arc(hub.x, hub.y, w.rimR - 5.2, 0, TAU); ctx.strokeStyle = INK; ctx.lineWidth = 1.7; ctx.stroke();
  // 辐条
  const segs = spokeSegments(pose, which, 16);
  ctx.strokeStyle = 'rgba(29,27,23,0.92)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath();
  for (const s of segs) { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); }
  ctx.stroke();
  // 朱红小珠（随轮转）
  ctx.fillStyle = VERM;
  for (let i = 0; i < 8; i++) {
    const a = w.angle + (i / 8) * TAU + 0.2;
    ctx.beginPath(); ctx.arc(hub.x + Math.cos(a) * (w.rimR - 20), hub.y + Math.sin(a) * (w.rimR - 20), 2.8, 0, TAU); ctx.fill();
  }
  // 花鼓：靛蓝底 + 巴纹
  ctx.beginPath(); ctx.arc(hub.x, hub.y, 13, 0, TAU); ctx.fillStyle = '#264b67'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.save(); ctx.translate(hub.x, hub.y); ctx.rotate(w.angle * 0.5 + 0.4);
  ctx.fillStyle = CREAM; for (let i = 0; i < 3; i++) { ctx.rotate(TAU / 3); ctx.beginPath(); ctx.arc(5.6, 0, 3.4, 0, TAU); ctx.fill(); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(hub.x, hub.y, 2.4, 0, TAU); ctx.fillStyle = INK; ctx.fill();
  // 反光片（小金牌）
  const ra = w.angle + 0.55;
  ctx.save(); ctx.translate(hub.x + Math.cos(ra) * (w.rimR - 27), hub.y + Math.sin(ra) * (w.rimR - 27)); ctx.rotate(ra);
  ctx.fillStyle = '#f1c556'; ctx.strokeStyle = INK; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.rect(-8, -3.4, 16, 6.8); ctx.fill(); ctx.stroke(); ctx.restore();
}

function drawBikeUkiyo(ctx, pose, t) {
  const b = pose.bike;
  const tubeStroke = (a, c, w, col, hi) => {
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = w + 4.8; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
    if (hi) { ctx.strokeStyle = 'rgba(247,238,216,0.55)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a.x - 1.4, a.y - 1.6); ctx.lineTo(c.x - 1.4, c.y - 1.6); ctx.stroke(); }
    ctx.restore();
  };
  // 远侧曲柄与踏板
  tubeStroke(b.bb, b.pedalFar, 6, '#24435c', false);
  ctx.save(); ctx.translate(b.pedalFar.x, b.pedalFar.y); ctx.rotate(0.05);
  ctx.fillStyle = '#2d4a60'; ctx.strokeStyle = INK; ctx.lineWidth = 2; roundRectPath(ctx, -15, -4.6, 30, 9.2, 3); ctx.fill(); ctx.stroke(); ctx.restore();
  drawWheelUkiyo(ctx, pose, 'rear');
  drawWheelUkiyo(ctx, pose, 'front');
  // 车架
  for (const tb of b.tubes) {
    if (tb.kind === 'crankNear' || tb.kind === 'crankFar') continue;
    const thin = tb.kind === 'chainstay' || tb.kind === 'seatstay' || tb.kind === 'seatpost' || tb.kind === 'stem';
    const col = (tb.kind === 'chainstay' || tb.kind === 'seatstay') ? '#24445e' : VERM;
    tubeStroke(tb.a, tb.b, Math.max(4.4, tb.w * (tb.kind === 'headtube' ? 1.05 : 0.92)), col, !thin);
  }
  // 立管/下管的小纹饰（金点）
  for (const k of ['seattube', 'downtube', 'toptube']) {
    const tb = b.tubes.find(x => x.kind === k); if (!tb) continue;
    const mx = (tb.a.x + tb.b.x) / 2, my = (tb.a.y + tb.b.y) / 2;
    const ang = Math.atan2(tb.b.y - tb.a.y, tb.b.x - tb.a.x);
    ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
    ctx.fillStyle = '#f3d27b'; ctx.strokeStyle = INK; ctx.lineWidth = 1;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 8, -3.4); ctx.lineTo(i * 8 + 4, 0); ctx.lineTo(i * 8, 3.4); ctx.lineTo(i * 8 - 4, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }
  // 前叉
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.strokeStyle = INK; ctx.lineWidth = 12.5; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.strokeStyle = VERM; ctx.lineWidth = 7.6; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.strokeStyle = 'rgba(247,238,216,0.55)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
  // 链条
  ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.setLineDash([6, 4.5]); ctx.lineDashOffset = -(b.chain.phase % 10.5);
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke(); ctx.restore();
  // 牙盘
  ctx.save(); ctx.translate(b.bb.x, b.bb.y);
  ctx.beginPath(); ctx.arc(0, 0, b.chainringR + 2, 0, TAU); ctx.fillStyle = '#f1e4c6'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, b.chainringR - 4.6, 0, TAU); ctx.strokeStyle = VERM; ctx.lineWidth = 2.2; ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const a = pose.crankAngle + i * TAU / 5;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 15.5, Math.sin(a) * 15.5, 4.4, 0, TAU); ctx.fillStyle = '#2a4b66'; ctx.fill();
  }
  ctx.beginPath(); ctx.arc(0, 0, 5.4, 0, TAU); ctx.fillStyle = INK; ctx.fill();
  ctx.restore();
  // 飞轮
  ctx.beginPath(); ctx.arc(b.rearHub.x, b.rearHub.y, b.cogR + 1, 0, TAU); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke();
  // 车座
  const sd = new Path2D(); traceSmooth(sd, b.saddlePath, true, 0.5);
  ctx.fillStyle = '#2b465f'; ctx.fill(sd); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke(sd);
  ctx.save(); ctx.fillStyle = 'rgba(245,236,212,0.85)'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(b.saddlePath[1][0] + 14 + i * 15, b.saddlePath[1][1] + 8, 1.9, 0, TAU); ctx.fill(); } ctx.restore();
  // 车把
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.strokeStyle = '#3c5f78'; ctx.lineWidth = 6.4; ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(b.gripNear.x - 2, b.gripNear.y); ctx.lineTo(b.handlebarPts[0][0], b.handlebarPts[0][1]); ctx.stroke();
  ctx.strokeStyle = VERM; ctx.lineWidth = 7.4; ctx.beginPath(); ctx.moveTo(b.gripNear.x - 2, b.gripNear.y); ctx.lineTo(b.handlebarPts[0][0], b.handlebarPts[0][1]); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(b.handlebarPts[4][0] - 1, b.handlebarPts[4][1]); ctx.lineTo(b.gripFar.x, b.gripFar.y); ctx.stroke();
  ctx.strokeStyle = VERM; ctx.lineWidth = 7.4; ctx.beginPath(); ctx.moveTo(b.handlebarPts[4][0] - 1, b.handlebarPts[4][1]); ctx.lineTo(b.gripFar.x, b.gripFar.y); ctx.stroke();
  ctx.restore();
  // 车铃：金黄小铃
  ctx.save(); ctx.translate(b.bell.x, b.bell.y);
  ctx.beginPath(); ctx.arc(0, 0, 8.4, 0, TAU); ctx.fillStyle = '#f2c75b'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(-2.4, -2.4, 2.4, 0, TAU); ctx.fillStyle = 'rgba(255,248,220,0.9)'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-3, 8); ctx.lineTo(3, 8); ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.restore();
}

function drawBundleUkiyo(ctx, b, t) {
  // 车把上挂的印染包袱（随风轻晃）
  const kx = b.handlebarPts[1][0] + 2, ky = b.handlebarPts[1][1] + 6;
  const sway = 0.09 * Math.sin(TAU * 2 * (t - 5) + 1.1);
  ctx.save(); ctx.translate(kx, ky); ctx.rotate(sway);
  // 系带
  ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, 6); ctx.stroke();
  // 包袱耳朵
  ctx.fillStyle = '#2a5077'; ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-4, 8); ctx.quadraticCurveTo(-30, -2, -32, 8); ctx.quadraticCurveTo(-24, 20, -8, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, 8); ctx.quadraticCurveTo(28, -6, 34, 4); ctx.quadraticCurveTo(26, 20, 8, 18); ctx.closePath(); ctx.fill(); ctx.stroke();
  // 布包主体
  const blob = new Path2D(); traceSmooth(blob, [[-22, 10], [-28, 30], [-24, 52], [-10, 64], [8, 64], [24, 54], [30, 34], [24, 12], [6, 4], [-8, 4]], true, 0.5);
  ctx.fillStyle = '#2c567f'; ctx.fill(blob);
  ctx.save(); ctx.clip(blob);
  // 白色绞染纹（小鹿斑 / 十字星）
  ctx.fillStyle = 'rgba(247,239,218,0.92)';
  for (const [dx, dy, r] of [[-12, 24, 3], [4, 20, 2.6], [16, 30, 3.2], [-2, 40, 3], [12, 46, 2.4], [-16, 44, 2.4], [2, 54, 2.6], [-8, 56, 2]]) {
    ctx.beginPath(); ctx.arc(dx, dy, r, 0, TAU); ctx.fill();
    ctx.fillRect(dx - r * 1.8, dy - 0.8, r * 3.6, 1.6); ctx.fillRect(dx - 0.8, dy - r * 1.8, 1.6, r * 3.6);
  }
  ctx.fillStyle = 'rgba(16,40,64,0.4)'; ctx.beginPath(); ctx.ellipse(12, 58, 22, 16, -0.3, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke(blob);
  // 朱红扎带
  ctx.fillStyle = VERM; ctx.strokeStyle = INK; ctx.lineWidth = 2; roundRectPath(ctx, -12, 6, 24, 8, 3); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawGourdUkiyo(ctx, b, t) {
  const sx = b.saddlePath[0][0] - 9, sy = b.saddlePath[0][1] + 8;
  const sway = 0.14 * Math.sin(TAU * 2 * (t - 5) + 2.2);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(sway);
  ctx.strokeStyle = '#7d2f20'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 12); ctx.stroke();
  ctx.fillStyle = '#cdb85e'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, 23, 11, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 43, 15.5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(246,236,200,0.45)'; ctx.beginPath(); ctx.ellipse(-3, 20, 3.4, 5, -0.4, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(-5, 39, 4.6, 6.4, -0.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#7d2f20'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(-10, 31); ctx.quadraticCurveTo(0, 35, 10, 31); ctx.stroke();
  ctx.fillStyle = INK; ctx.fillRect(-2.4, 5, 4.8, 5);
  ctx.restore();
}

function drawHatUkiyo(ctx, h) {
  const cx = h.center.x + 4, by = h.center.y - 34;
  const rx = 67, ry = 16, apex = [cx + 2, by - 52];
  // 斗笠（菅笠）
  ctx.save();
  ctx.fillStyle = '#d7b264'; ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(cx - rx, by); ctx.lineTo(apex[0], apex[1]); ctx.lineTo(cx + rx, by);
  ctx.ellipse(cx, by, rx, ry, 0, 0, Math.PI, false); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // 下缘阴影
  ctx.save(); ctx.clip();
  ctx.fillStyle = 'rgba(122,86,36,0.32)'; ctx.fillRect(cx - rx, by - 2, rx * 2, ry + 4);
  // 放射竹骨
  for (let i = 0; i <= 10; i++) {
    const u = i / 10, a = Math.PI * u;
    const ex = cx + Math.cos(a) * rx, ey = by + Math.sin(a) * ry;
    ctx.strokeStyle = 'rgba(86,60,26,0.62)'; ctx.lineWidth = i % 2 ? 1.3 : 2;
    ctx.beginPath(); ctx.moveTo(apex[0], apex[1]); ctx.lineTo(ex, ey); ctx.stroke();
  }
  // 编织横圈
  for (let k = 1; k <= 3; k++) {
    const f = k / 4;
    ctx.strokeStyle = 'rgba(86,60,26,0.42)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(cx, by + ry * f * 0.8, rx * (1 - f * 0.55), ry * (1 - f * 0.4) + 4, 0, 0.08, Math.PI - 0.08); ctx.stroke();
  }
  ctx.restore();
  // 顶钮与笠带（朱红）
  ctx.beginPath(); ctx.arc(apex[0], apex[1] - 3, 4, 0, TAU); ctx.fillStyle = '#7d2f20'; ctx.fill();
  ctx.strokeStyle = '#9b3b28'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - rx + 5, by + 4); ctx.quadraticCurveTo(cx - 36, by + 32, cx - 6, h.center.y + 32); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + rx - 5, by + 4); ctx.quadraticCurveTo(cx + 30, by + 34, cx + 6, h.center.y + 36); ctx.quadraticCurveTo(cx - 4, h.center.y + 40, cx - 14, h.center.y + 28); ctx.stroke();
  ctx.restore();
}

function drawRiderUkiyo(ctx, pose, t) {
  const b = pose.bike, h = pose.head;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 落影（淡靛蓝平涂）
  ctx.fillStyle = 'rgba(36,60,84,0.2)';
  ctx.beginPath(); ctx.ellipse(pose.anchor.x + 2, b.rearHub.y + b.wheelR + 6, 232, 13, 0, 0, TAU); ctx.fill();

  // 远侧翼
  const farW = wingPath(pose, 'far');
  ctx.fillStyle = '#bdd0d5'; ctx.fill(farW); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.stroke(farW);
  ctx.save(); ctx.clip(farW); ctx.strokeStyle = 'rgba(28,26,22,0.35)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(pose.wings.far.elbow.x + 4 + i * 7, pose.wings.far.elbow.y + 8 + i * 5, 16, 0.3, 1.4); ctx.stroke(); } ctx.restore();

  // 远侧腿
  drawLegUkiyo(ctx, pose.legs.far, false);

  // 单车
  drawBikeUkiyo(ctx, pose, t);

  // 身体
  const bodyP = bodyPath(pose);
  const cx = pose.body.center.x, cy = pose.body.center.y;
  ctx.save(); ctx.translate(1.3, 1.1); ctx.fillStyle = '#f8f1de'; ctx.fill(bodyP); ctx.restore();
  ctx.save(); ctx.clip(bodyP);
  const bg = ctx.createLinearGradient(cx - 90, cy - 80, cx + 70, cy + 96);
  bg.addColorStop(0, 'rgba(255,252,242,0)'); bg.addColorStop(0.55, 'rgba(172,197,208,0.42)'); bg.addColorStop(1, 'rgba(110,148,170,0.72)');
  ctx.fillStyle = bg; ctx.fillRect(cx - 170, cy - 120, 360, 270);
  // 墨线羽弧
  ctx.strokeStyle = 'rgba(29,27,23,0.55)'; ctx.lineWidth = 2.1;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(cx - 24 - i * 6, cy + 48 - i * 15, 38 - i * 4, 0.18, 1.42); ctx.stroke(); }
  // 淡蓝羽纹短线
  ctx.strokeStyle = 'rgba(245,252,250,0.5)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 12; i++) { const ax = cx - 70 + i * 11, ay = cy + 20 + (i % 4) * 10; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(ax + 8, ay + 8, ax + 16, ay + 5); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.stroke(bodyP);
  ctx.save(); ctx.translate(1.3, 1.1); ctx.strokeStyle = 'rgba(200,72,47,0.35)'; ctx.lineWidth = 0.9; ctx.stroke(bodyP); ctx.restore();

  // 尾羽
  const tailP = tailPath(pose);
  ctx.fillStyle = '#e8e6da'; ctx.fill(tailP);
  ctx.save(); ctx.clip(tailP);
  const tg = ctx.createLinearGradient(pose.tail.base.x - 30, pose.tail.base.y, pose.tail.base.x - 110, pose.tail.base.y + 36);
  tg.addColorStop(0, 'rgba(66,98,122,0)'); tg.addColorStop(1, 'rgba(50,82,110,0.85)');
  ctx.fillStyle = tg; ctx.fillRect(230, 360, 150, 130);
  ctx.strokeStyle = 'rgba(29,27,23,0.6)'; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(pose.tail.base.x - 2, pose.tail.base.y + i * 5 - 6); ctx.lineTo(274, 398 + i * 14); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke(tailP);

  // 颈头
  const headP = headPath(pose);
  ctx.save(); ctx.translate(1.2, 1.1); ctx.fillStyle = '#f8f1de'; ctx.fill(headP); ctx.restore();
  ctx.save(); ctx.clip(headP);
  const hg = ctx.createLinearGradient(h.center.x - 40, h.center.y - 30, h.center.x + 60, h.center.y + 140);
  hg.addColorStop(0, 'rgba(255,252,243,0)'); hg.addColorStop(0.5, 'rgba(170,196,208,0.42)'); hg.addColorStop(1, 'rgba(105,143,166,0.72)');
  ctx.fillStyle = hg; ctx.fillRect(500, 230, 400, 190);
  // 颈部羽纹
  ctx.strokeStyle = 'rgba(29,27,23,0.45)'; ctx.lineWidth = 1.8;
  for (let i = 1; i < 5; i++) { const p = pose.neck.points[i]; ctx.beginPath(); ctx.moveTo(p.x - p.w * 0.8, p.y + 3); ctx.quadraticCurveTo(p.x, p.y + 9, p.x + p.w * 0.6, p.y + 2); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.3; ctx.stroke(headP);

  // 喉囊（朱红渐变）+ 肋线
  const pp = pouchPath(pose);
  ctx.save(); ctx.translate(1.2, 1.2);
  const pg = ctx.createLinearGradient(h.billBase.x, h.billBase.y, h.billBase.x + 190, h.billBase.y + 76);
  pg.addColorStop(0, '#edb45c'); pg.addColorStop(0.55, '#dd7e44'); pg.addColorStop(1, '#c44b32');
  ctx.fillStyle = pg; ctx.fill(pp); ctx.strokeStyle = INK; ctx.lineWidth = 2.9; ctx.lineJoin = 'round'; ctx.stroke(pp);
  ctx.restore();
  ctx.save(); ctx.clip(pp);
  ctx.strokeStyle = 'rgba(70,30,18,0.5)'; ctx.lineWidth = 1.8;
  for (let i = 0; i < 4; i++) { const x0 = h.billBase.x + 20 + i * 26, y0 = h.billBase.y + 15 + i * 5; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + 9 + i * 2, y0 + 42 - i * 4, x0 + 42, y0 + 63 - i * 5); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,228,170,0.5)'; ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) { const x0 = h.billBase.x + 10 + i * 28, y0 = h.billBase.y + 20 + i * 6; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + 8, y0 + 36, x0 + 32, y0 + 54); ctx.stroke(); }
  ctx.restore();

  // 下喙
  const lb = lowerBillPath(pose);
  ctx.fillStyle = '#b44a35'; ctx.fill(lb); ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke(lb);
  // 上喙
  const ub = upperBillPath(pose);
  ctx.save(); ctx.translate(1.1, 1.0);
  const ug = ctx.createLinearGradient(h.billBase.x, h.billBase.y, h.billTip.x, h.billTip.y);
  ug.addColorStop(0, '#f0c35c'); ug.addColorStop(0.62, '#e8a844'); ug.addColorStop(1, '#d96a3a');
  ctx.fillStyle = ug; ctx.fill(ub); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke(ub);
  ctx.restore();
  // 喙脊线 + 鼻孔 + 朱红喙尖
  ctx.strokeStyle = 'rgba(70,36,16,0.65)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(h.billBase.x + 8, h.billBase.y - 6); ctx.quadraticCurveTo(h.billBase.x + 100, h.billBase.y + 2, h.billTip.x - 14, h.billTip.y - 4); ctx.stroke();
  ctx.fillStyle = 'rgba(29,27,23,0.8)'; ctx.beginPath(); ctx.ellipse(h.billBase.x + 30, h.billBase.y - 9, 5, 1.8, 0.25, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(196,68,44,0.9)'; ctx.beginPath(); ctx.ellipse(h.billTip.x - 16, h.billTip.y - 1, 15, 6, 0.35, 0, TAU); ctx.fill();

  // 眼睛 + 朱红颊印
  ctx.save(); ctx.translate(h.eye.x, h.eye.y);
  ctx.beginPath(); ctx.arc(0, 0, h.eyeR + 3, 0, TAU); ctx.fillStyle = '#fbf6e8'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(1.2, 0.2, h.pupilR + 1.2, 0, TAU); ctx.fillStyle = INK; ctx.fill();
  ctx.beginPath(); ctx.arc(-0.4, -1.2, 1.2, 0, TAU); ctx.fillStyle = '#fffdf5'; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-10, -6); ctx.quadraticCurveTo(0, -12, 10, -6); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = 'rgba(196,68,44,0.78)'; ctx.beginPath(); ctx.ellipse(h.eye.x - 6, h.eye.y + 15, 6.4, 4.4, -0.2, 0, TAU); ctx.fill();

  // 旅人斗笠
  drawHatUkiyo(ctx, h);

  // 近侧曲柄/踏板
  ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(b.bb.x, b.bb.y); ctx.lineTo(b.pedalNear.x, b.pedalNear.y); ctx.stroke();
  ctx.strokeStyle = VERM; ctx.lineWidth = 6.2; ctx.beginPath(); ctx.moveTo(b.bb.x, b.bb.y); ctx.lineTo(b.pedalNear.x, b.pedalNear.y); ctx.stroke(); ctx.restore();
  ctx.save(); ctx.translate(b.pedalNear.x, b.pedalNear.y); ctx.rotate(0.06);
  ctx.fillStyle = '#2b4c64'; ctx.strokeStyle = INK; ctx.lineWidth = 2.2; roundRectPath(ctx, -16, -5, 32, 10, 3.4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(245,236,212,0.85)'; for (const dx of [-7, 0, 7]) { ctx.beginPath(); ctx.arc(dx, 0.4, 1.7, 0, TAU); ctx.fill(); }
  ctx.restore();

  // 近侧腿
  drawLegUkiyo(ctx, pose.legs.near, true);

  // 近侧翼
  const wing = pose.wings.near;
  for (const f of wing.feathers) {
    const fp = featherPath(f);
    const fg = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]);
    fg.addColorStop(0, '#f8f1de'); fg.addColorStop(0.5, '#d5dedc'); fg.addColorStop(1, '#3e6785');
    ctx.save(); ctx.translate(0.8, 0.8); ctx.fillStyle = fg; ctx.fill(fp); ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke(fp);
    ctx.save(); ctx.clip(fp);
    ctx.strokeStyle = 'rgba(29,27,23,0.5)'; ctx.lineWidth = 1.6;
    const a = Math.atan2(f.tip[1] - f.root[1], f.tip[0] - f.root[0]);
    ctx.beginPath(); ctx.moveTo(f.root[0], f.root[1]); ctx.lineTo(f.tip[0], f.tip[1]); ctx.stroke();
    for (let i = 0; i < 3; i++) { const u = 0.35 + i * 0.18, px = lerp(f.root[0], f.tip[0], u), py = lerp(f.root[1], f.tip[1], u); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a + 0.9) * 16, py + Math.sin(a + 0.9) * 16); ctx.stroke(); }
    ctx.restore();
  }
  const wingP = wingPath(pose, 'near');
  const wp = new Path2D(); ctx.fillStyle = '#f8f1de'; ctx.fill(wingP);
  ctx.save(); ctx.clip(wingP);
  const wgx = wing.shoulder.x + 20, wgy = wing.shoulder.y;
  const wgr = ctx.createLinearGradient(wgx, wgy, wing.wrist.x, wing.wrist.y + 30);
  wgr.addColorStop(0, 'rgba(255,252,240,0)'); wgr.addColorStop(0.55, 'rgba(172,197,208,0.4)'); wgr.addColorStop(1, 'rgba(90,130,156,0.78)');
  ctx.fillStyle = wgr; ctx.fillRect(400, 320, 320, 255);
  // 覆羽弧线
  ctx.strokeStyle = 'rgba(29,27,23,0.55)'; ctx.lineWidth = 1.9;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(wing.elbow.x + 2 + i * 8, wing.elbow.y + 8 + i * 6, 17, 0.25, 1.4); ctx.stroke(); }
  // 青海波小纹
  ctx.strokeStyle = 'rgba(58,104,136,0.6)'; ctx.lineWidth = 1.7;
  for (let row = 0; row < 2; row++) for (let k = 0; k < 3; k++) {
    const px = lerp(wing.shoulder.x, wing.elbow.x, 0.22) + k * 19 + row * 9, py = lerp(wing.shoulder.y, wing.elbow.y, 0.22) + 20 + row * 13;
    ctx.beginPath(); ctx.arc(px, py, 10, Math.PI, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(px, py + 5, 6.5, Math.PI, TAU); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.lineJoin = 'round'; ctx.stroke(wingP);

  // 关节墨钉
  for (const p of [b.bb, b.seatTop, b.headTop, b.headBottom, b.stemTop]) { ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, TAU); ctx.fillStyle = '#f1d68e'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke(); }

  // 包袱与葫芦
  drawGourdUkiyo(ctx, b, t);
  drawBundleUkiyo(ctx, b, t);

  ctx.restore();
}

// ============================================================ 标题与前景
function drawTitle(ctx, t) {
  ctx.save();
  // 左侧朱红竖题签（版画系列题签）
  const vx = 24, vy = 22, vw = 94, vh = 292;
  ctx.save(); ctx.shadowColor = 'rgba(40,30,12,0.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
  roundRectPath(ctx, vx, vy, vw, vh, 7); ctx.fillStyle = '#c9462f'; ctx.fill(); ctx.restore();
  roundRectPath(ctx, vx, vy, vw, vh, 7); ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke();
  roundRectPath(ctx, vx + 5, vy + 5, vw - 10, vh - 10, 4); ctx.strokeStyle = 'rgba(250,240,218,0.85)'; ctx.lineWidth = 1.5; ctx.stroke();
  // 竖排中文
  const chars = Array.from('日本浮世绘');
  for (let i = 0; i < chars.length; i++) {
    const yy = vy + 58 + i * 52;
    ctx.save(); ctx.translate(vx + vw / 2 + 1, yy); ctx.rotate(-0.015 + i * 0.006);
    ctx.font = 'bold 45px ' + kit.FONTS.kai; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(82,24,14,0.85)'; ctx.strokeText(chars[i], 0, 0);
    ctx.fillStyle = '#fdf4dd'; ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
  // 题签底部小纹
  ctx.strokeStyle = 'rgba(253,244,221,0.75)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(vx + 20, vy + vh - 18); ctx.lineTo(vx + vw - 20, vy + vh - 18); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(vx + 47, vy + vh - 23); ctx.lineTo(vx + 55, vy + vh - 17); ctx.lineTo(vx + 47, vy + vh - 11); ctx.lineTo(vx + 39, vy + vh - 17); ctx.closePath(); ctx.fillStyle = 'rgba(253,244,221,0.9)'; ctx.fill();

  // 横向和纸题签：英文名 + 年代 + 副题
  const hx = 130, hy = 22, hw = 382, hh = 146;
  ctx.save(); ctx.shadowColor = 'rgba(30,24,12,0.35)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
  roundRectPath(ctx, hx, hy, hw, hh, 5); ctx.fillStyle = '#f6ecd2'; ctx.fill(); ctx.restore();
  roundRectPath(ctx, hx, hy, hw, hh, 5); ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.stroke();
  roundRectPath(ctx, hx + 6, hy + 6, hw - 12, hh - 12, 2); ctx.strokeStyle = 'rgba(29,27,23,0.6)'; ctx.lineWidth = 1.1; ctx.stroke();
  // 顶部小朱带
  ctx.fillStyle = VERM; ctx.fillRect(hx + 18, hy + 18, 4, 26); ctx.fillRect(hx + 26, hy + 18, 2, 26);
  // 英文名
  drawText(ctx, 'Ukiyo-e: Tōkaidō', hx + 40, hy + 45, { size: 27, family: 'latinDisplay', weight: 'bold', color: INK, letterSpacing: 0.4 });
  ctx.strokeStyle = 'rgba(29,27,23,0.55)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(hx + 20, hy + 58); ctx.lineTo(hx + hw - 20, hy + 58); ctx.stroke();
  drawText(ctx, '1830 年代 · 東海道五十三次', hx + 20, hy + 86, { size: 20, family: 'serif', weight: 'bold', color: '#8f2f20', letterSpacing: 0.6 });
  drawText(ctx, '木版套印 · 和纸 · 広重風', hx + 20, hy + 112, { size: 18, family: 'serif', weight: 'normal', color: '#4d4436', letterSpacing: 0.8 });
  drawText(ctx, 'Tōkaidō gojūsan-tsugi', hx + 20, hy + 132, { size: 15, family: 'latinSerif', weight: 'normal', color: '#6b5b44', letterSpacing: 0.6 });
  // 朱红印章
  ctx.save(); ctx.translate(hx + hw - 58, hy + 24); ctx.rotate(0.03);
  ctx.fillStyle = '#b83a2d'; ctx.fillRect(0, 0, 46, 46);
  ctx.strokeStyle = 'rgba(253,244,221,0.85)'; ctx.lineWidth = 1.4; ctx.strokeRect(3.5, 3.5, 39, 39);
  ctx.fillStyle = '#fdf4dd'; ctx.font = 'bold 19px ' + kit.FONTS.kai; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('旅', 15.4, 15.6); ctx.fillText('印', 30.4, 15.6); ctx.fillText('浮', 15.4, 30.6); ctx.fillText('世', 30.4, 30.6);
  ctx.restore();
  // 右侧小系列题签
  const sx = 952, sy = 24, sw = 58, sh = 190;
  ctx.save(); ctx.shadowColor = 'rgba(30,24,12,0.35)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  roundRectPath(ctx, sx, sy, sw, sh, 4); ctx.fillStyle = '#f3e5c4'; ctx.fill(); ctx.restore();
  roundRectPath(ctx, sx, sy, sw, sh, 4); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.stroke();
  ctx.fillStyle = VERM; ctx.fillRect(sx + 5, sy + 5, sw - 10, 24);
  drawText(ctx, '東海道', sx + sw / 2, sy + 27, { size: 17, family: 'kai', weight: 'bold', color: '#fdf4dd', align: 'center', baseline: 'alphabetic' });
  const vchars = Array.from('五十三次');
  for (let i = 0; i < vchars.length; i++) drawText(ctx, vchars[i], sx + sw / 2, sy + 56 + i * 31, { size: 27, family: 'kai', weight: 'bold', color: INK, align: 'center', baseline: 'middle' });

  // 画面右下角小朱印
  kit.ink.seal(ctx, 1304, 930, 46, '旅', { color: '#b83a2d', seed: 91, rot: 0.04, textColor: '#fbf1dc' });
  ctx.restore();
}

function drawDoochuNote(ctx, local) {
  // bar2 高光：一本正经的《道中记》小签（斗笠与包袱已备妥）
  const a = window01(local, 1.95, 4.08, 0.22);
  if (a <= 0.001) return;
  const e = smoothstep(0, 1, clamp(a));
  const x = 32, y = 868 + (1 - e) * 12, w = 322, h = 104;
  ctx.save(); ctx.globalAlpha *= e; ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-0.018); ctx.translate(-(x + w / 2), -(y + h / 2));
  ctx.shadowColor = 'rgba(40,30,12,0.4)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
  roundRectPath(ctx, x, y, w, h, 4); ctx.fillStyle = '#f7edd4'; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = INK; ctx.lineWidth = 3; roundRectPath(ctx, x, y, w, h, 4); ctx.stroke();
  ctx.strokeStyle = 'rgba(29,27,23,0.55)'; ctx.lineWidth = 1.1; ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
  // 左侧朱红签头
  ctx.fillStyle = '#c9462f'; ctx.fillRect(x + 12, y + 12, 40, h - 24);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.strokeRect(x + 12, y + 12, 40, h - 24);
  const hc = Array.from('道中記');
  for (let i = 0; i < hc.length; i++) drawText(ctx, hc[i], x + 32, y + 31 + i * 25, { size: 22, family: 'kai', weight: 'bold', color: '#fdf4dd', align: 'center', baseline: 'middle' });
  // 正文
  drawText(ctx, '斗笠一頂 · 包袱一個', x + 64, y + 40, { size: 23, family: 'serif', weight: 'bold', color: '#2a241c', letterSpacing: 0.6 });
  ctx.strokeStyle = 'rgba(29,27,23,0.4)'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(x + 64, y + 51); ctx.lineTo(x + w - 18, y + 51); ctx.stroke();
  drawText(ctx, '旅人鹈鹕，整装出发。', x + 64, y + 78, { size: 20, family: 'serif', color: '#8f2f20', letterSpacing: 0.8 });
  drawText(ctx, '—— 東海道中、風の如し', x + 64, y + 98, { size: 15, family: 'serif', color: '#6b5b44', letterSpacing: 0.8 });
  ctx.restore();
}

function drawRainForeground(ctx, t) {
  // 前景斜雨（木刻长线），叠在主体前，淡一些
  const rr = seededRandom(1977);
  for (let i = 0; i < 46; i++) {
    const x = LEFT + rr() * WIDTH, y = -20 + rr() * 940, len = 34 + rr() * 72;
    const drift = Math.sin(t * 1.8 + i * 0.7) * 2.2;
    ctx.strokeStyle = 'rgba(244,238,220,' + (0.12 + rr() * 0.16).toFixed(3) + ')'; ctx.lineWidth = 0.9 + rr() * 1.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + drift, y); ctx.lineTo(x - len * 0.22 + drift, y + len); ctx.stroke();
  }
  // 风线（淡墨）
  ctx.save(); ctx.strokeStyle = 'rgba(32,50,66,0.26)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const x0 = 300 + i * 150 + Math.sin(t * 1.1 + i) * 12, y0 = 286 + i * 34;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(x0 + 70, y0 - 18, x0 + 130, y0 + 16, x0 + 205, y0 - 4); ctx.stroke();
  }
  ctx.restore();
}

export default {
  id: 's11_ukiyoe',
  render(ctx, t, env) {
    const pose = computePose(t);
    const dx = Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
    ctx.save();
    ctx.lineJoin = 'round';
    // 1) 远景：天空、云与雁阵、富士远山、远海（独立视差 0.40×，横向出血 ±600）
    ctx.save();
    ctx.translate(-dx * (1 - FAR_F), 0);
    ctx.drawImage(getFarBackground(), FAR_LEFT, 0, FAR_W, 1000);
    ctx.restore();
    // 1b) 中景 1.0× 世界坐标：松、茶屋、路标、行旅、驿路、斜雨与和纸纹理
    ctx.drawImage(getBackground(), LEFT, 0, WIDTH, 1000);
    // 2) 主角
    drawRiderUkiyo(ctx, pose, t);
    // 3) 前景斜雨与风线
    drawRainForeground(ctx, t);
    // 3b) bar2：《道中记》小签登场
    drawDoochuNote(ctx, env.local);
    // 4) 标题卡与题签、印章
    drawTitle(ctx, t);
    // 5) 木版拓印纸纹罩染
    ctx.save(); ctx.globalAlpha = 0.85; ctx.drawImage(getGrainOverlay(), LEFT, 0, WIDTH, 1000); ctx.restore();
    // 6) 四周轻微暗角（压住出血边缘）
    const vg = ctx.createLinearGradient(LEFT, 0, LEFT + 90, 0);
    vg.addColorStop(0, 'rgba(30,24,12,0.28)'); vg.addColorStop(1, 'rgba(30,24,12,0)');
    ctx.fillStyle = vg; ctx.fillRect(LEFT, 0, 90, 1000);
    const vg2 = ctx.createLinearGradient(LEFT + WIDTH - 90, 0, LEFT + WIDTH, 0);
    vg2.addColorStop(0, 'rgba(30,24,12,0)'); vg2.addColorStop(1, 'rgba(30,24,12,0.28)');
    ctx.fillStyle = vg2; ctx.fillRect(LEFT + WIDTH - 90, 0, 90, 1000);
    ctx.restore();
  },
};
