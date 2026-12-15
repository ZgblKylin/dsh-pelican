/**
 * s08 莫卧儿细密画（约 1600）——象牙白纸本、鎏金花卉边框、宝石色工笔。
 * 远景：金箔天际与大理石穹顶宫殿、翠柏；中景：四分式宫廷花园、喷泉、三位多视点宾客；
 * 路面：几何嵌花大理石步道。主体为佩戴头巾与孔雀翎的皇家白鹈鹕 + 鎏金藤蔓单车。
 * 小梗（bar2 本地 2.0 起）：三位宾客分别以俯视、平视、侧视围观，金签与视点题记依次弹出，4.25 前退场。
 */
import {
  clamp, lerp, smoothstep, TAU, seededRandom, getCached, makeCanvas,
  drawText, withAlpha, roundRectPath, easeOutBack,
} from '../kit/index.js';
import {
  computePose, bodyPath, headPath, wingPath, tailPath, pouchPath,
  upperBillPath, lowerBillPath, featherPath, spokeSegments, smoothPath,
} from '../rig/index.js';
import { drawGuestTop, drawGuestEye, drawGuestProfile } from './s08_mughal_guests.js';

const LEFT = -3500 / 9, VW = 1778, MW = 388.889;
// 独立远景层（金箔天际 + 大理石宫殿群）：慢速视差 0.38×，横向出血 ±600
const FAR_F = 0.38, FAR_PAD = 600;
const FAR_LEFT = LEFT - FAR_PAD, FAR_W = VW + FAR_PAD * 2, FAR_RIGHT = FAR_LEFT + FAR_W;
const TAU_ = Math.PI * 2;
const INK = '#2b1a0e';
const GOLD = '#c8962f', GOLD_L = '#f2d27a', GOLD_D = '#8e621b';
const IVORY = '#fbf3df', IVORY_D = '#e8d8b5', MARBLE = '#f3ead6';
const SKIN = '#edc696';
const VERM = '#bf3a24', VERM_D = '#8f2818', LAPIS = '#234485', LAPIS_D = '#162e5f';
const PEACOCK = '#0f5a4b', EMER = '#1b7654', TURQ = '#2e9aa3', SAFFRON = '#e7b44f', ROSE = '#d37f88';

/* ============================== 小工具 ============================== */
function disc(g, x, y, r, fill, stroke, lw) { g.beginPath(); g.arc(x, y, r, 0, TAU_); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); } }
function ell(g, x, y, rx, ry, rot, fill, stroke, lw) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU_); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); } }
function rr(g, x, y, w, h, r, fill, stroke, lw) { roundRectPath(g, x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); } }
function leafShape(g, bx, by, tx, ty, w) { const dx = tx - bx, dy = ty - by, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + dx * 0.38 + nx * w, by + dy * 0.38 + ny * w, tx, ty); g.quadraticCurveTo(bx + dx * 0.42 - nx * w, by + dy * 0.42 - ny * w, bx, by); g.closePath(); }
function flower(g, x, y, r, pc, cc, n) { n = n || 5; for (let i = 0; i < n; i++) { const a = (i / n) * TAU_ - Math.PI / 2; disc(g, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.48, pc, INK, Math.max(0.7, r * 0.12)); } disc(g, x, y, r * 0.34, cc, INK, Math.max(0.6, r * 0.1)); }
function rosette(g, x, y, r, n, ca, cb, cc) { n = n || 10; for (let i = 0; i < n; i++) { const a = (i / n) * TAU_; ell(g, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.42, r * 0.2, a, i % 2 ? ca : cb, INK, 0.9); } disc(g, x, y, r * 0.27, cc, INK, 1.2); disc(g, x - r * 0.08, y - r * 0.08, r * 0.1, 'rgba(255,245,220,0.75)'); }
function ribbon(g, pts, widths, fill, stroke, lw) { const n = pts.length; const L = [], R = []; for (let i = 0; i < n; i++) { const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const w = (Array.isArray(widths) ? widths[i] : widths) / 2; L.push([p[0] - dy * w, p[1] + dx * w]); R.push([p[0] + dy * w, p[1] - dx * w]); } g.beginPath(); g.moveTo(L[0][0], L[0][1]); for (let i = 1; i < n; i++) g.lineTo(L[i][0], L[i][1]); for (let i = n - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); }

/* ============================== 边饰与页边 ============================== */

function paintShamsa(g, cx, cy) {
  g.save(); g.translate(cx, cy);
  for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU_ - Math.PI / 2; const r1 = i % 2 ? 156 : 146; const b = 0.05; g.beginPath(); g.moveTo(Math.cos(a - b) * 127, Math.sin(a - b) * 127); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.lineTo(Math.cos(a + b) * 127, Math.sin(a + b) * 127); g.closePath(); g.fillStyle = i % 2 ? 'rgba(200,150,47,0.95)' : 'rgba(236,198,108,0.9)'; g.fill(); }
  disc(g, 0, 0, 128, LAPIS_D, GOLD, 3.2); disc(g, 0, 0, 121, null, 'rgba(242,210,122,0.55)', 1.3);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU_ - Math.PI / 2; ell(g, Math.cos(a) * 106, Math.sin(a) * 106, 9.5, 17, a + Math.PI / 2, i % 2 ? VERM : '#f1e6cb', GOLD, 1.5); }
  disc(g, 0, 0, 92, '#0e4840', GOLD, 2.8);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU_ - Math.PI / 2; const bx = Math.cos(a) * 52, by = Math.sin(a) * 52, tx = Math.cos(a) * 89, ty = Math.sin(a) * 89; leafShape(g, bx, by, tx, ty, 14); g.fillStyle = i % 2 ? '#d4a13c' : '#f1e6cb'; g.fill(); g.strokeStyle = GOLD_D; g.lineWidth = 1.4; g.stroke(); g.strokeStyle = i % 2 ? 'rgba(90,50,10,.55)' : 'rgba(120,80,30,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke(); }
  disc(g, 0, 0, 48, '#16315e', GOLD, 2.6);
  for (let i = 0; i < 8; i++) { const a = i * TAU_ / 8 + 0.2; disc(g, Math.cos(a) * 35, Math.sin(a) * 35, 4.4, GOLD_L, INK, 1); ell(g, Math.cos(a + 0.35) * 30, Math.sin(a + 0.35) * 30, 6, 2.6, a + 1, '#f1e6cb', INK, 0.8); }
  rosette(g, 0, 0, 25, 12, VERM, GOLD_L, TURQ);
  disc(g, 0, 0, 7, GOLD_L, INK, 1.4); disc(g, -2, -2, 2.2, '#fff8e0');
  g.restore();
}

function paintMargin(g, x0) {
  g.save(); g.translate(x0, 0);
  const gr = g.createLinearGradient(0, 0, 0, 1000); gr.addColorStop(0, '#0f453d'); gr.addColorStop(0.5, '#0c3832'); gr.addColorStop(1, '#082c28');
  g.fillStyle = gr; g.fillRect(0, 0, MW + 0.2, 1000);
  g.save(); g.beginPath(); g.rect(0, 0, MW, 1000); g.clip();
  g.strokeStyle = 'rgba(226,190,105,0.055)'; g.lineWidth = 1.4;
  for (let i = -1000; i < MW + 1000; i += 46) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 1000, 1000); g.stroke(); g.beginPath(); g.moveTo(i, 0); g.lineTo(i - 1000, 1000); g.stroke(); }
  g.restore();
  g.strokeStyle = 'rgba(232,196,110,0.92)'; g.lineWidth = 2.6; g.strokeRect(12, 12, MW - 24, 976);
  g.strokeStyle = 'rgba(232,196,110,0.45)'; g.lineWidth = 1.2; g.strokeRect(19, 19, MW - 38, 962);
  for (const vx of [42, MW - 42]) {
    const pts = []; for (let y = 46; y <= 954; y += 12) pts.push([vx + Math.sin(y / 35 + vx) * 13, y]);
    g.strokeStyle = 'rgba(214,170,80,0.8)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.stroke();
    for (let i = 2; i < pts.length - 1; i += 2) { const p = pts[i]; const dir = i % 4 === 0 ? 1 : -1; leafShape(g, p[0], p[1], p[0] + dir * 21, p[1] - 13, 6.5); g.fillStyle = i % 6 === 0 ? '#c8933a' : '#1c5b4b'; g.fill(); g.strokeStyle = 'rgba(232,196,110,.9)'; g.lineWidth = 1.5; g.stroke(); }
    for (let y = 98; y < 950; y += 96) { const x = vx + Math.sin(y / 35 + vx) * 13; flower(g, x, y, 11, (y / 96) % 2 ? '#b7472d' : '#f1e6cb', '#e9bb57', 6); disc(g, x, y, 3.4, '#f4d37e', INK, 1); }
  }
  for (const [x, y] of [[30, 30], [MW - 30, 30], [30, 970], [MW - 30, 970]]) rosette(g, x, y, 15, 8, '#c8933a', '#f2d27a', '#b7472d');
  for (const yy of [104, 896]) { ell(g, MW / 2, yy, 62, 26, 0, '#123f47', GOLD, 2.2); ell(g, MW / 2, yy, 55, 20, 0, null, 'rgba(242,210,122,0.55)', 1.1); flower(g, MW / 2, yy, 12, VERM, GOLD_L, 6); leafShape(g, MW / 2 - 26, yy, MW / 2 - 46, yy - 8, 6); g.fillStyle = '#1c5b4b'; g.fill(); g.strokeStyle = GOLD; g.lineWidth = 1.2; g.stroke(); leafShape(g, MW / 2 + 26, yy, MW / 2 + 46, yy + 8, 6); g.fill(); g.stroke(); }
  paintShamsa(g, MW / 2, 500);
  g.restore();
}

function hasmatH(g, y, x0, x1) {
  const pts = []; for (let x = x0; x <= x1; x += 8) pts.push([x, y + Math.sin(x / 15) * 5]);
  g.strokeStyle = GOLD; g.lineWidth = 2.2; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.stroke();
  for (let i = 2; i < pts.length - 2; i += 2) { const p = pts[i], dir = i % 4 === 0 ? 1 : -1; leafShape(g, p[0], p[1], p[0] + 7, p[1] + dir * 8, 3); g.fillStyle = i % 6 === 0 ? VERM : GOLD_L; g.fill(); }
  for (let x = x0 + 22; x < x1 - 8; x += 46) { const y2 = y + Math.sin(x / 15) * 5; flower(g, x, y2, 6.6, (Math.round(x / 46) % 2) ? '#f1e6cb' : VERM, GOLD_L, 6); }
}
function hasmatV(g, x, y0, y1) {
  const pts = []; for (let y = y0; y <= y1; y += 8) pts.push([x + Math.sin(y / 15) * 5, y]);
  g.strokeStyle = GOLD; g.lineWidth = 2.2; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.stroke();
  for (let i = 2; i < pts.length - 2; i += 2) { const p = pts[i], dir = i % 4 === 0 ? 1 : -1; leafShape(g, p[0], p[1], p[0] + dir * 8, p[1] + 7, 3); g.fillStyle = i % 6 === 0 ? VERM : GOLD_L; g.fill(); }
  for (let y = y0 + 22; y < y1 - 8; y += 46) { const x2 = x + Math.sin(y / 15) * 5; flower(g, x2, y, 6.6, (Math.round(y / 46) % 2) ? '#f1e6cb' : VERM, GOLD_L, 6); }
}
function paintPageBorder(g) {
  g.fillStyle = '#152f59'; g.fillRect(0, 0, 1000, 28); g.fillRect(0, 972, 1000, 28); g.fillRect(0, 28, 28, 944); g.fillRect(972, 28, 28, 944);
  g.strokeStyle = GOLD; g.lineWidth = 2.4; g.strokeRect(2, 2, 996, 996); g.strokeRect(27, 27, 946, 946);
  g.strokeStyle = 'rgba(242,210,122,0.55)'; g.lineWidth = 1.2; g.strokeRect(7, 7, 986, 986); g.strokeRect(22.6, 22.6, 954.8, 954.8);
  hasmatH(g, 14, 28, 972); hasmatH(g, 986, 28, 972); hasmatV(g, 14, 28, 944); hasmatV(g, 986, 28, 944);
  for (const [x, y] of [[14, 14], [986, 14], [14, 986], [986, 986]]) rosette(g, x, y, 11, 8, GOLD, GOLD_L, VERM);
}

/* ============================== 天空与宫殿 ============================== */

function cloud(g, cx, cy, w, h, fill, stroke, alpha) {
  g.save(); g.globalAlpha *= alpha;
  g.beginPath(); g.moveTo(cx - w * 0.5, cy + h * 0.25);
  g.bezierCurveTo(cx - w * 0.64, cy - h * 0.15, cx - w * 0.38, cy - h * 0.44, cx - w * 0.2, cy - h * 0.24);
  g.bezierCurveTo(cx - w * 0.12, cy - h * 0.64, cx + w * 0.16, cy - h * 0.64, cx + w * 0.2, cy - h * 0.28);
  g.bezierCurveTo(cx + w * 0.48, cy - h * 0.52, cx + w * 0.64, cy - h * 0.1, cx + w * 0.46, cy + h * 0.18);
  g.quadraticCurveTo(cx, cy + h * 0.44, cx - w * 0.5, cy + h * 0.25); g.closePath();
  g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = 1.8; g.stroke();
  g.beginPath(); g.moveTo(cx - w * 0.24, cy + h * 0.08); g.bezierCurveTo(cx - w * 0.04, cy - h * 0.14, cx + w * 0.16, cy + h * 0.0, cx + w * 0.02, cy + h * 0.14); g.stroke();
  g.beginPath(); g.moveTo(cx + w * 0.06, cy + h * 0.1); g.bezierCurveTo(cx + w * 0.22, cy - h * 0.06, cx + w * 0.32, cy + h * 0.02, cx + w * 0.26, cy + h * 0.16); g.stroke();
  g.restore();
}
function bird(g, x, y, s) { g.save(); g.strokeStyle = INK; g.lineWidth = 1.9; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - s, y); g.quadraticCurveTo(x - s * 0.4, y - s * 0.8, x, y - s * 0.1); g.quadraticCurveTo(x + s * 0.4, y - s * 0.8, x + s, y); g.stroke(); g.restore(); }
function archPath(g, cx, yb, w, h) { const hs = w / 2; g.beginPath(); g.moveTo(cx - hs, yb); g.lineTo(cx - hs, yb - h * 0.52); g.quadraticCurveTo(cx - hs, yb - h * 0.82, cx, yb - h); g.quadraticCurveTo(cx + hs, yb - h * 0.82, cx + hs, yb - h * 0.52); g.lineTo(cx + hs, yb); g.closePath(); }
function domePath(g, cx, baseY, hw, h) { g.beginPath(); g.moveTo(cx - hw, baseY); g.bezierCurveTo(cx - hw * 1.34, baseY - h * 0.36, cx - hw * 0.55, baseY - h * 0.7, cx, baseY - h); g.bezierCurveTo(cx + hw * 0.55, baseY - h * 0.7, cx + hw * 1.34, baseY - h * 0.36, cx + hw, baseY); g.closePath(); }
function finial(g, x, yTop, len) { g.save(); g.strokeStyle = GOLD_D; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, yTop + 2); g.lineTo(x, yTop - len); g.stroke(); disc(g, x, yTop - len * 0.32, 3.8, GOLD, INK, 1.3); disc(g, x, yTop - len * 0.56, 2.6, GOLD_L, INK, 1); g.strokeStyle = GOLD; g.lineWidth = 2.4; g.beginPath(); g.arc(x, yTop - len * 0.82, 3.6, 0.4, Math.PI - 0.4); g.stroke(); g.restore(); }

/* 金箔天际：视差远景层，按 944 模数横向无缝铺展 */
function paintSkyGoldFar(g) {
  g.save();
  const gr = g.createLinearGradient(0, 28, 0, 338); gr.addColorStop(0, '#d4a045'); gr.addColorStop(0.42, '#ecc86f'); gr.addColorStop(0.78, '#f8e3a9'); gr.addColorStop(1, '#f8eccb');
  g.fillStyle = gr; g.fillRect(FAR_LEFT, 28, FAR_W, 310);
  const rng = seededRandom(8101);
  const n = Math.round(230 * FAR_W / 944);
  for (let i = 0; i < n; i++) { const x = FAR_LEFT + rng() * FAR_W, y = 28 + rng() * 280; g.fillStyle = i % 3 ? withAlpha('#fff4cf', 0.12 + rng() * 0.25) : withAlpha('#a87a25', 0.1 + rng() * 0.18); g.fillRect(x, y, 2 + rng() * 5, 1.2 + rng() * 2.4); }
  // 远山：以 944 为周期的连绵山脊，横向连续无缝
  const ridge = (base, a1, p1, a2, p2, a3, p3, fill) => {
    g.beginPath(); g.moveTo(FAR_LEFT, 338);
    for (let x = FAR_LEFT; x <= FAR_RIGHT + 24; x += 24) {
      const u = ((x - 28) / 944) * TAU_;
      g.lineTo(x, Math.min(336, base + a1 * Math.sin(u + p1) + a2 * Math.sin(u * 2 + p2) + a3 * Math.sin(u * 3 + p3)));
    }
    g.lineTo(FAR_RIGHT + 24, 338); g.closePath(); g.fillStyle = fill; g.fill();
  };
  ridge(316, 18, 0.4, 8, 1.3, 5, 2.1, '#c7c5a5');
  ridge(326, 8, 2.1, 4, 0.4, 2.5, 1.2, '#a9b795');
  // 祥云与飞鸟：每 944 一组的宫廷纹样连续铺排
  for (let k = -1; k <= 2; k++) {
    g.save(); g.translate(k * 944, 0);
    cloud(g, 770, 92, 156, 74, '#fbf2dc', '#9a7434', 0.88);
    cloud(g, 900, 148, 104, 50, '#f8ead0', '#a17a3b', 0.82);
    cloud(g, 585, 158, 96, 48, '#fbf2dc', '#a17a3b', 0.72);
    cloud(g, 118, 192, 132, 60, '#f8e9ca', '#a17a3b', 0.76);
    cloud(g, 318, 122, 84, 42, '#fbf2dc', '#a17a3b', 0.62);
    bird(g, 694, 200, 13); bird(g, 738, 182, 9); bird(g, 818, 204, 8); bird(g, 646, 172, 7); bird(g, 906, 186, 10);
    g.restore();
  }
  g.restore();
}

function paintPalace(g) {
  // 栏墙与背后平台
  g.fillStyle = '#efe3cb'; g.fillRect(28, 334, 944, 34);
  g.fillStyle = '#d8ccb4'; g.fillRect(28, 356, 944, 12);
  g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(28, 334); g.lineTo(972, 334); g.stroke();
  g.strokeStyle = GOLD; g.lineWidth = 2.6; g.beginPath(); g.moveTo(28, 336.6); g.lineTo(972, 336.6); g.stroke();
  for (let x = 46; x < 958; x += 34) { archPath(g, x + 9, 356, 15, 16); g.fillStyle = '#3e7b7f'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke(); }
  // 两翼敞亭
  for (const cx of [252, 748]) {
    g.fillStyle = '#f3ead5'; g.fillRect(cx - 86, 296, 172, 44); g.strokeStyle = INK; g.lineWidth = 1.8; g.strokeRect(cx - 86, 296, 172, 44);
    for (let i = -2; i <= 2; i++) { archPath(g, cx + i * 31, 337, 22, 26); g.fillStyle = '#3e7b7f'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); }
    g.fillStyle = '#c9583b'; g.fillRect(cx - 92, 288, 184, 9); g.strokeStyle = INK; g.lineWidth = 1.6; g.strokeRect(cx - 92, 288, 184, 9);
    for (let i = -1; i <= 1; i++) { g.fillStyle = '#f5eddb'; g.fillRect(cx + i * 18 - 3, 250, 6, 38); g.strokeStyle = INK; g.lineWidth = 1.2; g.strokeRect(cx + i * 18 - 3, 250, 6, 38); }
    g.fillStyle = '#ead9b6'; g.fillRect(cx - 28, 246, 56, 6); g.strokeStyle = INK; g.lineWidth = 1.4; g.strokeRect(cx - 28, 246, 56, 6);
    domePath(g, cx, 246, 24, 28); g.fillStyle = TURQ; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.8; g.stroke();
    finial(g, cx, 218, 16);
  }
  // 主殿基座
  g.fillStyle = '#f4ebd8'; g.fillRect(332, 282, 336, 58); g.strokeStyle = INK; g.lineWidth = 1.8; g.strokeRect(332, 282, 336, 58);
  g.fillStyle = VERM; g.fillRect(332, 282, 336, 5);
  g.strokeStyle = GOLD; g.lineWidth = 1.3; g.beginPath(); g.moveTo(332, 291); g.lineTo(668, 291); g.stroke();
  for (let i = -2; i <= 2; i++) { archPath(g, 500 + i * 62, 338, 40, 36); g.fillStyle = '#245e66'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.8; g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 1; g.stroke(); }
  // 鼓座
  g.fillStyle = '#f0e5ce'; g.fillRect(414, 250, 172, 34); g.strokeStyle = INK; g.lineWidth = 1.8; g.strokeRect(414, 250, 172, 34);
  g.fillStyle = VERM; g.fillRect(414, 250, 172, 4);
  for (let i = -3; i <= 3; i++) { archPath(g, 500 + i * 22, 278, 12, 18); g.fillStyle = '#356f77'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke(); }
  // 大穹顶
  domePath(g, 500, 250, 86, 112); const dg = g.createLinearGradient(414, 150, 586, 250); dg.addColorStop(0, '#fdf8ec'); dg.addColorStop(0.55, '#f1e7d2'); dg.addColorStop(1, '#d9ccb0'); g.fillStyle = dg; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.2; g.stroke();
  g.strokeStyle = 'rgba(140,112,68,0.6)'; g.lineWidth = 1.2;
  for (const k of [-0.68, -0.34, 0.34, 0.68]) { g.beginPath(); g.moveTo(500 + k * 42, 249); g.quadraticCurveTo(500 + k * 62, 200, 500, 138); g.stroke(); }
  g.fillStyle = GOLD; g.fillRect(414, 243, 172, 7); g.strokeStyle = INK; g.lineWidth = 1.4; g.strokeRect(414, 243, 172, 7);
  for (let i = 0; i < 9; i++) disc(g, 428 + i * 18, 246.5, 2, VERM);
  finial(g, 500, 138, 26);
  // 两座宣礼塔
  for (const mx of [98, 902]) {
    g.fillStyle = '#f3e9d3'; g.beginPath(); g.moveTo(mx - 9, 350); g.lineTo(mx - 6, 214); g.lineTo(mx + 6, 214); g.lineTo(mx + 9, 350); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.7; g.stroke();
    g.fillStyle = VERM; g.fillRect(mx - 8, 288, 16, 5); g.fillRect(mx - 7, 252, 14, 4);
    g.fillStyle = GOLD; g.fillRect(mx - 12, 234, 24, 6); g.strokeStyle = INK; g.lineWidth = 1.3; g.strokeRect(mx - 12, 234, 24, 6);
    for (let i = -1; i <= 1; i += 2) { g.fillStyle = '#f5eddb'; g.fillRect(mx + i * 7 - 2, 212, 4, 23); g.strokeStyle = INK; g.lineWidth = 1; g.strokeRect(mx + i * 7 - 2, 212, 4, 23); }
    domePath(g, mx, 212, 15, 22); g.fillStyle = TURQ; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; g.stroke();
    finial(g, mx, 190, 15);
  }
  // 栏墙立柱
  for (let x = 34; x < 970; x += 32) { if ((x > 84 && x < 116) || (x > 884 && x < 918)) continue; g.fillStyle = '#f1e6d0'; g.fillRect(x - 2.5, 326, 5, 8); g.strokeStyle = INK; g.lineWidth = 1; g.strokeRect(x - 2.5, 326, 5, 8); }
}

/* 大理石穹顶宫殿群：以 944 为模数横向连续铺排（中心主殿原位） */
function paintPalaceFar(g) {
  for (let k = -2; k <= 2; k++) { g.save(); g.translate(k * 944, 0); paintPalace(g); g.restore(); }
}

/* ============================== 四分式花园 ============================== */

function cypress(g, cx, baseY, h, w) {
  g.save();
  g.fillStyle = '#6a4526'; g.fillRect(cx - 3, baseY - 12, 6, 14);
  g.beginPath(); g.moveTo(cx - w * 0.48, baseY);
  g.bezierCurveTo(cx - w * 0.72, baseY - h * 0.28, cx - w * 0.36, baseY - h * 0.66, cx, baseY - h);
  g.bezierCurveTo(cx + w * 0.36, baseY - h * 0.66, cx + w * 0.72, baseY - h * 0.28, cx + w * 0.48, baseY); g.closePath();
  const gr = g.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0); gr.addColorStop(0, '#205a3c'); gr.addColorStop(0.55, '#2f7049'); gr.addColorStop(1, '#153f2b');
  g.fillStyle = gr; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
  g.save(); g.clip();
  const rng = seededRandom(Math.round(cx * 7 + h));
  for (let i = 0; i < 46; i++) { const yy = baseY - 8 - rng() * (h - 18); const half = w * 0.44 * Math.sin((yy - (baseY - h)) / h * Math.PI * 0.9 + 0.2); const xx = cx + (rng() - 0.5) * 2 * half; g.strokeStyle = i % 3 ? 'rgba(160,196,120,0.45)' : 'rgba(12,44,30,0.6)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(xx, yy); g.quadraticCurveTo(xx + 4, yy - 8, xx + 2, yy - 16); g.stroke(); }
  g.restore();
  // 白石围栏
  g.strokeStyle = INK; g.lineWidth = 1.8; g.beginPath(); g.ellipse(cx, baseY, w * 0.52, 7, 0, 0, TAU_); g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 1.4; g.stroke();
  g.restore();
}

function tulip(g, x, y, s, col) {
  g.strokeStyle = '#2b5e35'; g.lineWidth = 1.7; g.beginPath(); g.moveTo(x, y + s * 2.2); g.quadraticCurveTo(x - 2, y + s, x, y + s * 0.4); g.stroke();
  leafShape(g, x, y + s * 1.6, x - s * 1.5, y + s * 0.2, s * 0.42); g.fillStyle = '#3f7a45'; g.fill();
  leafShape(g, x, y + s * 1.9, x + s * 1.5, y + s * 0.5, s * 0.4); g.fill();
  ell(g, x, y, s * 0.66, s * 0.95, 0, col, INK, 0.9);
  ell(g, x - s * 0.42, y - s * 0.12, s * 0.42, s * 0.8, -0.35, col, INK, 0.8);
  ell(g, x + s * 0.42, y - s * 0.12, s * 0.42, s * 0.8, 0.35, col, INK, 0.8);
}

function paintGarden(g) {
  g.save(); g.beginPath(); g.rect(28, 366, 944, 470); g.clip();
  const gr = g.createLinearGradient(0, 366, 0, 836); gr.addColorStop(0, '#8cb264'); gr.addColorStop(0.5, '#6c9b56'); gr.addColorStop(1, '#4e8347');
  g.fillStyle = gr; g.fillRect(28, 366, 944, 470);
  // 步道（大理石）
  g.fillStyle = '#f3e4c5'; g.fillRect(456, 366, 88, 470); g.fillRect(28, 602, 944, 32);
  g.fillRect(28, 366, 944, 20); g.fillRect(28, 816, 944, 20);
  // 步道镶边
  g.strokeStyle = VERM; g.lineWidth = 3;
  g.strokeRect(464, 366, 72, 470); g.strokeRect(28, 607, 944, 22);
  g.strokeStyle = GOLD; g.lineWidth = 1.3; g.strokeRect(468, 366, 64, 470); g.strokeRect(28, 611, 944, 14);
  // 步道菱形小砖
  for (let y = 410; y < 816; y += 44) { if (y > 592 && y < 644) continue; g.save(); g.translate(500, y); g.rotate(Math.PI / 4); g.fillStyle = (Math.round(y / 44) % 2) ? VERM : TURQ; g.fillRect(-5, -5, 10, 10); g.strokeStyle = INK; g.lineWidth = 1; g.strokeRect(-5, -5, 10, 10); g.restore(); }
  for (let x = 40; x < 972; x += 48) { if (x > 440 && x < 556) continue; g.save(); g.translate(x, 618); g.rotate(Math.PI / 4); g.fillStyle = (Math.round(x / 48) % 2) ? LAPIS : VERM; g.fillRect(-4.5, -4.5, 9, 9); g.strokeStyle = GOLD_L; g.lineWidth = 1; g.strokeRect(-4.5, -4.5, 9, 9); g.restore(); }
  // 水渠
  g.fillStyle = '#3597a6'; g.fillRect(492, 394, 16, 412); g.fillRect(40, 613, 920, 10);
  g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.3;
  for (let y = 400; y < 800; y += 26) { g.beginPath(); g.moveTo(495, y); g.quadraticCurveTo(500, y + 6, 505, y); g.stroke(); }
  for (let x = 48; x < 952; x += 30) { g.beginPath(); g.moveTo(x, 616); g.quadraticCurveTo(x + 7, 620, x + 14, 616); g.stroke(); }
  // 四块花圃
  const beds = [[56, 390, 390, 204, 0], [554, 390, 390, 204, 1], [56, 644, 390, 162, 2], [554, 644, 390, 162, 3]];
  const cols = [VERM, SAFFRON, '#f6eedb', ROSE, '#4a72b5', '#e78d3c'];
  for (const [bx, by, bw, bh, bi] of beds) {
    rr(g, bx, by, bw, bh, 14, bi % 2 ? '#4c8446' : '#568d4b', '#e6c87c', 1.8);
    rr(g, bx + 6, by + 6, bw - 12, bh - 12, 10, null, 'rgba(242,210,122,0.45)', 1.3);
    // 角花
    for (const [dx, dy] of [[bx + 15, by + 15], [bx + bw - 15, by + 15], [bx + 15, by + bh - 15], [bx + bw - 15, by + bh - 15]]) { g.save(); g.translate(dx, dy); g.rotate(Math.PI / 4); g.fillStyle = VERM; g.fillRect(-5, -5, 10, 10); g.strokeStyle = GOLD_L; g.lineWidth = 1.2; g.strokeRect(-5, -5, 10, 10); g.restore(); }
    const rng = seededRandom(880 + bi * 37);
    const n = bi < 2 ? 26 : 20;
    for (let i = 0; i < n; i++) {
      const x = bx + 24 + rng() * (bw - 48), y = by + 32 + rng() * (bh - 60);
      g.strokeStyle = 'rgba(26,72,40,0.75)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x - 5, y + 9); g.quadraticCurveTo(x - 9, y + 3, x - 11, y); g.moveTo(x + 4, y + 10); g.quadraticCurveTo(x + 8, y + 5, x + 10, y + 2); g.stroke();
      if (i % 3 === 0) tulip(g, x, y, 5.2 + rng() * 2.6, cols[(i + bi) % cols.length]);
      else flower(g, x, y, 4 + rng() * 3.4, cols[(i + bi * 2) % cols.length], GOLD_L, 5 + (i % 2));
    }
  }
  // 翠柏
  cypress(g, 70, 606, 238, 66); cypress(g, 930, 606, 238, 66);
  cypress(g, 304, 590, 160, 46); cypress(g, 700, 590, 160, 46);
  // 顶部大理石栏杆
  g.fillStyle = '#f3ead7'; g.fillRect(28, 366, 944, 20); g.strokeStyle = GOLD; g.lineWidth = 2; g.beginPath(); g.moveTo(28, 372); g.lineTo(972, 372); g.stroke();
  for (let x = 40; x < 970; x += 24) { g.fillStyle = '#fbf5e7'; g.fillRect(x - 3, 350, 6, 17); g.strokeStyle = INK; g.lineWidth = 1; g.strokeRect(x - 3, 350, 6, 17); disc(g, x, 347, 3, GOLD_L, INK, 1); }
  g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(28, 352); g.lineTo(972, 352); g.stroke();
  // 喷泉
  paintFountain(g, 152, 718);
  g.restore();
}

function paintFountain(g, cx, cy) {
  g.save();
  ell(g, cx, cy + 26, 74, 23, 0, '#e9dcc0', INK, 2.2); ell(g, cx, cy + 26, 74, 23, 0, null, GOLD, 2.4);
  ell(g, cx, cy + 22, 65, 16, 0, '#2f97a4', INK, 1.8);
  ell(g, cx, cy + 22, 58, 12, 0, null, 'rgba(255,255,255,0.45)', 1.4);
  g.strokeStyle = 'rgba(255,255,255,0.65)'; g.lineWidth = 1.4; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(cx, cy + 22, 16 + i * 15, 3.6 + i * 3, 0, 0.2, 2.8); g.stroke(); }
  g.fillStyle = '#efe4cb'; g.fillRect(cx - 9, cy - 18, 18, 38); g.strokeStyle = INK; g.lineWidth = 1.8; g.strokeRect(cx - 9, cy - 18, 18, 38);
  g.fillStyle = GOLD; g.fillRect(cx - 10, cy + 2, 20, 5); g.fillRect(cx - 10, cy + 14, 20, 4);
  ell(g, cx, cy - 22, 32, 10, 0, '#f4ecda', INK, 2); ell(g, cx, cy - 25, 26, 6, 0, '#35a0ae', INK, 1.4);
  // 水柱与喷弧
  g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 2.6; g.lineCap = 'round';
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx, cy - 28); g.quadraticCurveTo(cx + s * 26, cy - 58, cx + s * 46, cy - 8); g.stroke(); }
  g.beginPath(); g.moveTo(cx, cy - 28); g.lineTo(cx, cy - 72); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.2; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 4, cy - 28); g.quadraticCurveTo(cx + s * 22, cy - 46, cx + s * 36, cy - 20); g.stroke(); }
  const rng = seededRandom(821); for (let i = 0; i < 18; i++) { const a = rng() * TAU_; const r = 14 + rng() * 38; disc(g, cx + Math.cos(a) * r, cy - 24 + Math.sin(a) * r * 0.55, 1.1 + rng() * 1.4, 'rgba(255,255,255,0.88)'); }
  disc(g, cx, cy - 32, 4.8, GOLD, INK, 1.2); disc(g, cx, cy - 34, 1.8, GOLD_L);
  // 池边花
  tulip(g, cx - 58, cy + 30, 5, ROSE); tulip(g, cx + 58, cy + 30, 5, VERM); flower(g, cx - 46, cy + 34, 4, '#f6eedb', GOLD_L, 5); flower(g, cx + 44, cy + 36, 4, SAFFRON, GOLD_L, 5);
  g.restore();
}

/* ============================== 几何嵌花大理石步道 ============================== */

function eightStar(g, cx, cy, R, fill, stroke, lw) { g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8 - Math.PI / 2; const rr = i % 2 === 0 ? R : R * 0.74; const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = lw || 2; g.stroke(); }

function paintWalkway(g) {
  g.save(); g.beginPath(); g.rect(28, 836, 944, 136); g.clip();
  const gr = g.createLinearGradient(0, 836, 0, 972); gr.addColorStop(0, '#f5ecd7'); gr.addColorStop(1, '#eadcc0'); g.fillStyle = gr; g.fillRect(28, 836, 944, 136);
  const rng = seededRandom(833); g.strokeStyle = 'rgba(160,140,110,0.28)'; g.lineWidth = 1.2;
  for (let i = 0; i < 18; i++) { const y = 858 + rng() * 100, x = 28 + rng() * 860; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 40, y - 8 + rng() * 16, x + 80, y - 10 + rng() * 20, x + 120 + rng() * 80, y + (rng() - 0.5) * 12); g.stroke(); }
  // 顶边朱砂带
  g.fillStyle = '#b5462f'; g.fillRect(28, 836, 944, 17);
  g.strokeStyle = GOLD; g.lineWidth = 2; g.beginPath(); g.moveTo(28, 853); g.lineTo(972, 853); g.stroke();
  for (let x = 38; x < 970; x += 26) { g.save(); g.translate(x, 844.5); g.rotate(Math.PI / 4); g.fillStyle = (Math.round(x / 26) % 2) ? GOLD_L : '#f8dfaa'; g.fillRect(-3, -3, 6, 6); g.restore(); }
  g.strokeStyle = GOLD; g.lineWidth = 1.2; g.beginPath(); g.moveTo(28, 856.5); g.lineTo(972, 856.5); g.moveTo(28, 942.5); g.lineTo(972, 942.5); g.stroke();
  // 主嵌花带：星与花交替
  let mi = 0;
  for (let x = 38; x < 966; x += 116, mi++) {
    const mx = x + 52, my = 899;
    if (mi % 2 === 0) {
      eightStar(g, mx, my, 33, LAPIS, GOLD, 2.2);
      g.save(); g.translate(mx, my); g.rotate(Math.PI / 4); g.fillStyle = TURQ; g.fillRect(-19, -19, 38, 38); g.strokeStyle = GOLD; g.lineWidth = 1.8; g.strokeRect(-19, -19, 38, 38); g.restore();
      eightStar(g, mx, my, 17, VERM, GOLD_L, 1.6);
      disc(g, mx, my, 6, GOLD_L, INK, 1.2); disc(g, mx, my, 2.4, '#fff7e0');
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; disc(g, mx + Math.cos(a) * 42, my + Math.sin(a) * 42, 4.2, mi % 4 ? TURQ : VERM, GOLD, 1.2); }
    } else {
      disc(g, mx, my, 31, '#f7eedb', GOLD, 2.2);
      for (let k = 0; k < 12; k++) { const a = k * TAU_ / 12; ell(g, mx + Math.cos(a) * 19, my + Math.sin(a) * 19, 11, 5, a, k % 2 ? LAPIS : VERM, GOLD, 1.1); }
      disc(g, mx, my, 12, TURQ, GOLD, 1.6); disc(g, mx, my, 5, GOLD_L, INK, 1);
      for (let k = 0; k < 8; k++) { const a = k * TAU_ / 8 + 0.2; disc(g, mx + Math.cos(a) * 39, my + Math.sin(a) * 39, 2.6, GOLD, INK, 0.8); }
    }
    // 模块之间的绿色小菱
    if (x + 110 < 966) { g.save(); g.translate(x + 110, 899); g.rotate(Math.PI / 4); g.fillStyle = EMER; g.fillRect(-8, -8, 16, 16); g.strokeStyle = GOLD; g.lineWidth = 1.6; g.strokeRect(-8, -8, 16, 16); g.fillStyle = GOLD_L; g.fillRect(-2.6, -2.6, 5.2, 5.2); g.restore(); }
  }
  // 底边朱砂带
  g.fillStyle = '#b5462f'; g.fillRect(28, 946, 944, 26);
  g.strokeStyle = GOLD; g.lineWidth = 1.8; g.beginPath(); g.moveTo(28, 946); g.lineTo(972, 946); g.stroke();
  for (let x = 44; x < 970; x += 44) { flower(g, x, 959, 5.6, (Math.round(x / 44) % 2) ? '#f6e5ba' : GOLD_L, VERM_D, 6); leafShape(g, x + 16, 959, x + 28, 955, 3); g.fillStyle = 'rgba(242,210,122,0.8)'; g.fill(); }
  g.restore();
}

function paintTitle(g) {
  rr(g, 49, 46, 438, 122, 14, 'rgba(40,22,8,0.35)', null, 0);
  rr(g, 46, 42, 438, 122, 14, '#0d3a33', null, 0);
  rr(g, 46, 42, 438, 122, 14, null, GOLD, 3.4);
  rr(g, 52, 48, 426, 110, 10, null, 'rgba(242,210,122,0.55)', 1.3);
  for (const [x, y] of [[46, 42], [484, 42], [46, 164], [484, 164]]) rosette(g, x, y, 9.5, 8, GOLD, GOLD_L, VERM);
  drawText(g, '莫卧儿细密画', 262, 101, { size: 50, family: 'song', weight: 'bold', color: '#fbeecb', align: 'center', letterSpacing: 1 });
  drawText(g, 'MUGHAL MINIATURE  ·  约 1600 年', 262, 137, { size: 19.5, family: 'latinSerif', weight: 'bold', color: GOLD_L, align: 'center', letterSpacing: 0.9 });
  // 题牌左右小饰
  ell(g, 66, 125, 13, 7, 0, null, GOLD, 1.6); ell(g, 464, 125, 13, 7, 0, null, GOLD, 1.6);
}

function buildSkyFar(g) {
  g.save(); g.translate(-FAR_LEFT, 0);
  paintSkyGoldFar(g);
  paintPalaceFar(g);
  g.restore();
}
function buildBg(g) {
  g.save(); g.translate(-LEFT, 0);
  paintMargin(g, LEFT); paintMargin(g, 1000);
  g.save(); g.beginPath(); g.rect(28, 28, 944, 944); g.clip();
  paintGarden(g);
  paintWalkway(g);
  g.restore();
  paintPageBorder(g);
  paintTitle(g);
  g.restore();
}

/* ============================== 动态：宾客、金签与小梗 ============================== */

const GUESTS = [
  { key: 'top', fn: drawGuestTop, x: 150, y: 505, sc: 1.0, sx: 0, tx: -0.055, ty: -2, zh: '俯视', en: 'FROM ABOVE', lx: 150, ly: 348, tail: 1, at: 2.0, eye: [166, 474], aim: [330, 512] },
  { key: 'eye', fn: drawGuestEye, x: 870, y: 488, sc: 0.84, sx: 0, tx: 0.03, ty: -2.2, zh: '平视', en: 'EYE LEVEL', lx: 870, ly: 595, tail: -1, at: 2.14, eye: [856, 464], aim: [744, 452] },
  { key: 'pro', fn: drawGuestProfile, x: 868, y: 706, sc: 0.8, sx: -3, tx: -0.045, ty: 0, zh: '侧视', en: 'SIDE VIEW', lx: 866, ly: 810, tail: -1, at: 2.28, eye: [850, 678], aim: [744, 640] },
];
const SPRITE_W = 220, SPRITE_H = 260;
function guestSprite(i) { const G = GUESTS[i]; return getCached('s08_mughal:guest:' + G.key, SPRITE_W, SPRITE_H, (g) => { g.save(); g.translate(110, 130); G.fn(g); g.restore(); }); }

function bar2Env(local) { return smoothstep(1.98, 2.24, local) * (1 - smoothstep(3.82, 4.24, local)); }

function drawGuests(ctx, t, local) {
  const e = bar2Env(local);
  for (let i = 0; i < GUESTS.length; i++) {
    const G = GUESTS[i];
    const idle = Math.sin(t * 1.6 + i * 1.3) * 0.006;
    const rot = idle + e * G.tx;
    const dy = Math.sin(t * 1.4 + i * 1.7) * 1.1 + e * G.ty;
    const dx = e * G.sx;
    // 落地小影
    ctx.save(); ctx.fillStyle = 'rgba(30,42,18,0.22)'; ctx.beginPath(); ctx.ellipse(G.x + dx, G.y + 94 * G.sc, 50 * G.sc, 7 * G.sc, 0, 0, TAU_); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(G.x + dx, G.y + dy); ctx.rotate(rot); ctx.scale(G.sc, G.sc); ctx.drawImage(guestSprite(i), -110, -130); ctx.restore();
  }
}

function drawLabels(ctx, local) {
  const e = bar2Env(local);
  if (e <= 0.002) return;
  for (const G of GUESTS) {
    const u = clamp((local - G.at) / 0.24); if (u <= 0) continue;
    const fade = 1 - smoothstep(3.86, 4.22, local); if (fade <= 0.002) continue;
    const pop = easeOutBack(u);
    const alpha = fade * Math.min(1, u * 3 + 0.15);
    // 视线（虚金点线）
    ctx.save(); ctx.globalAlpha = alpha * 0.75 * e;
    ctx.strokeStyle = GOLD_L; ctx.lineWidth = 2.4; ctx.setLineDash([1.5, 8]); ctx.lineCap = 'round';
    const mx = (G.eye[0] + G.aim[0]) / 2, my = (G.eye[1] + G.aim[1]) / 2 - 26;
    ctx.beginPath(); ctx.moveTo(G.eye[0], G.eye[1]); ctx.quadraticCurveTo(mx, my, G.aim[0], G.aim[1]); ctx.stroke(); ctx.setLineDash([]);
    const ang = Math.atan2(G.aim[1] - my, G.aim[0] - mx);
    ctx.translate(G.aim[0], G.aim[1]); ctx.rotate(ang); ctx.fillStyle = GOLD_L; ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-10, -6); ctx.lineTo(-6, 0); ctx.lineTo(-10, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 视点金签（单行小匾）
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(G.lx, G.ly); ctx.scale(0.65 + 0.35 * pop, 0.65 + 0.35 * pop);
    const ty0 = G.tail > 0 ? 16 : -16, ty1 = G.tail > 0 ? 27 : -27;
    ctx.beginPath(); ctx.moveTo(-7, ty0); ctx.lineTo(7, ty0); ctx.lineTo(0, ty1); ctx.closePath(); ctx.fillStyle = '#0d3a33'; ctx.fill(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = 'rgba(30,20,8,0.32)'; roundRectPath(ctx, -89, -14, 184, 34, 17); ctx.fill();
    roundRectPath(ctx, -92, -18, 184, 34, 17); ctx.fillStyle = '#0d3a33'; ctx.fill(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.stroke();
    roundRectPath(ctx, -87, -13, 174, 24, 12); ctx.strokeStyle = 'rgba(242,210,122,0.4)'; ctx.lineWidth = 1; ctx.stroke();
    drawText(ctx, G.zh, -56, 8, { size: 23, family: 'song', weight: 'bold', color: '#fbeecb', align: 'center', letterSpacing: 3 });
    drawText(ctx, G.en, 32, 6.2, { size: 11, family: 'latinSerif', weight: 'bold', color: GOLD_L, align: 'center', letterSpacing: 1.2 });
    disc(ctx, -20, 0, 2.2, GOLD_L, INK, 0.8);
    ctx.restore();
  }
}

function drawBanner(ctx, local) {
  const a = smoothstep(2.06, 2.34, local) * (1 - smoothstep(3.78, 4.18, local));
  if (a <= 0.002) return;
  const bx = 716, by = 72 - (1 - a) * 8;
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(30,20,8,0.3)'; roundRectPath(ctx, bx - 190, by - 27, 380, 60, 12); ctx.fill();
  roundRectPath(ctx, bx - 192, by - 31, 384, 60, 12); ctx.fillStyle = '#0d3a33'; ctx.fill(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2.8; ctx.stroke();
  roundRectPath(ctx, bx - 185, by - 25, 370, 48, 8); ctx.strokeStyle = 'rgba(242,210,122,0.45)'; ctx.lineWidth = 1.1; ctx.stroke();
  drawText(ctx, '一画三视 · 皆得其实', bx, by + 9, { size: 26, family: 'song', weight: 'bold', color: '#f7e6b4', align: 'center', letterSpacing: 2 });
  for (const s of [-1, 1]) { disc(ctx, bx + s * 168, by, 4.6, GOLD_L, INK, 1); ell(ctx, bx + s * 152, by, 7, 4, 0, null, GOLD, 1.4); }
  ctx.restore();
}

const MOTES = (() => { const rng = seededRandom(8588); const a = []; for (let i = 0; i < 30; i++) a.push({ x: 44 + rng() * 912, y: 56 + rng() * 730, r: 1.4 + rng() * 2.4, ph: rng() * TAU_, sp: 0.4 + rng() * 0.8 }); return a; })();
function drawMotes(ctx, t) {
  ctx.save();
  for (const m of MOTES) {
    const a = 0.22 + 0.35 * (0.5 + 0.5 * Math.sin(t * m.sp * 1.7 + m.ph));
    const x = m.x + Math.sin(t * 0.5 + m.ph) * 10, y = m.y + Math.cos(t * 0.36 + m.ph * 1.3) * 8;
    ctx.fillStyle = 'rgba(255,239,177,' + a.toFixed(3) + ')';
    ctx.beginPath(); const r = m.r; for (let k = 0; k < 8; k++) { const ang = k * Math.PI / 4; const rr = k % 2 === 0 ? r * 1.8 : r * 0.6; const px = x + Math.cos(ang) * rr, py = y + Math.sin(ang) * rr; if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); } ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/* ============================== 动态：莫卧儿重绘主体 ============================== */

function ribbonP(ctx, pts, widths, fill, stroke, lw) { ribbon(ctx, pts.map(p => [p.x, p.y]), widths, fill, stroke, lw); }
function vineOnTube(ctx, a, b, amp, col, lw) {
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  const n = Math.max(6, Math.floor(l / 7)); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath();
  for (let i = 0; i <= n; i++) { const u = i / n; const off = Math.sin(u * l / 10 * Math.PI) * amp; const x = a.x + dx * u + nx * off, y = a.y + dy * u + ny * off; if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
  ctx.stroke();
  for (let i = 2; i < n - 1; i += 3) { const u = i / n, off = Math.sin(u * l / 10 * Math.PI) * amp; const x = a.x + dx * u + nx * off, y = a.y + dy * u + ny * off; disc(ctx, x, y, 1.6, col); }
}

function drawMughalWheel(ctx, pose, which) {
  const w = pose.wheels[which], h = w.hub, R = w.r;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(h.x, h.y, R - 6, 0, TAU_); ctx.strokeStyle = INK; ctx.lineWidth = 11.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(h.x, h.y, R - 6, 0, TAU_); ctx.strokeStyle = '#105248'; ctx.lineWidth = 7.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(h.x, h.y, R - 1.1, 0, TAU_); ctx.strokeStyle = GOLD; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath(); ctx.arc(h.x, h.y, R - 10.3, 0, TAU_); ctx.strokeStyle = 'rgba(242,210,122,0.8)'; ctx.lineWidth = 1.3; ctx.stroke();
  for (let i = 0; i < 24; i++) { const a = w.angle + i * TAU_ / 24; disc(ctx, h.x + Math.cos(a) * (R - 6), h.y + Math.sin(a) * (R - 6), 1.5, GOLD_L); }
  ctx.beginPath(); ctx.arc(h.x, h.y, R - 22, 0, TAU_); ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke();
  ctx.beginPath(); ctx.arc(h.x, h.y, R - 22, 0, TAU_); ctx.strokeStyle = GOLD; ctx.lineWidth = 5.6; ctx.stroke();
  for (let i = 0; i < 12; i++) { const a = i * TAU_ / 12 + 0.26; ctx.save(); ctx.translate(h.x + Math.cos(a) * (R - 33), h.y + Math.sin(a) * (R - 33)); ctx.rotate(a + Math.PI / 4); ctx.fillStyle = VERM; ctx.fillRect(-2.6, -2.6, 5.2, 5.2); ctx.strokeStyle = GOLD_L; ctx.lineWidth = 0.9; ctx.strokeRect(-2.6, -2.6, 5.2, 5.2); ctx.restore(); }
  const segs = spokeSegments(pose, which, 16);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.beginPath(); for (const s of segs) { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); } ctx.stroke();
  ctx.strokeStyle = GOLD_L; ctx.lineWidth = 1.3; ctx.beginPath(); for (const s of segs) { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); } ctx.stroke();
  for (let i = 0; i < 8; i++) { const a = w.angle + i * TAU_ / 8 + 0.15; disc(ctx, h.x + Math.cos(a) * (R - 52), h.y + Math.sin(a) * (R - 52), 3.4, '#fff8e8', INK, 1.2); }
  disc(ctx, h.x, h.y, 18, GOLD, INK, 2.4); disc(ctx, h.x, h.y, 13, IVORY, INK, 1.4);
  ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(w.angle);
  for (let i = 0; i < 8; i++) { const a = i * TAU_ / 8; ell(ctx, Math.cos(a) * 9.6, Math.sin(a) * 9.6, 5.2, 2.7, a, i % 2 ? VERM : LAPIS, INK, 1); }
  ctx.restore();
  disc(ctx, h.x, h.y, 5, '#b3261e', INK, 1.6); disc(ctx, h.x - 1.5, h.y - 1.6, 1.9, '#ffdcc6');
  const ra = w.angle + 0.55, rxp = h.x + Math.cos(ra) * 44, ryp = h.y + Math.sin(ra) * 44;
  ctx.save(); ctx.translate(rxp, ryp); ctx.rotate(ra); ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(0, -5); ctx.lineTo(9, 0); ctx.lineTo(0, 5); ctx.closePath(); ctx.fillStyle = VERM; ctx.fill(); ctx.strokeStyle = GOLD_L; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
  const va = w.angle + 2.4; ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(h.x + Math.cos(va) * 72, h.y + Math.sin(va) * 72); ctx.lineTo(h.x + Math.cos(va) * 63, h.y + Math.sin(va) * 63); ctx.stroke();
}

function drawMughalFrame(ctx, pose) {
  const b = pose.bike;
  const colOf = { chainstay: EMER, seatstay: EMER, seattube: '#1f4484', downtube: '#1f4484', toptube: '#1f4484', headtube: GOLD, seatpost: GOLD, stem: GOLD };
  for (const t of b.tubes) {
    if (t.kind === 'crankNear' || t.kind === 'crankFar') continue;
    const w = t.w * 0.82; ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = w + 2.8; ctx.beginPath(); ctx.moveTo(t.a.x, t.a.y); ctx.lineTo(t.b.x, t.b.y); ctx.stroke();
    ctx.strokeStyle = colOf[t.kind] || GOLD; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(t.a.x, t.a.y); ctx.lineTo(t.b.x, t.b.y); ctx.stroke();
  }
  for (const k of ['toptube', 'downtube', 'seattube']) { const t = b.tubes.find(x => x.kind === k); if (t) vineOnTube(ctx, t.a, t.b, Math.min(3.2, t.w * 0.34), GOLD_L, 1.35); }
  for (const k of ['headtube', 'seatpost', 'stem', 'chainstay', 'seatstay']) { const t = b.tubes.find(x => x.kind === k); if (!t) continue; ctx.save(); ctx.strokeStyle = 'rgba(70,40,10,0.55)'; ctx.lineWidth = 1.2; ctx.setLineDash([2.5, 5]); ctx.beginPath(); ctx.moveTo(t.a.x, t.a.y); ctx.lineTo(t.b.x, t.b.y); ctx.stroke(); ctx.restore(); }
  // 前叉
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(b.forkPts[0][0], b.forkPts[0][1]); for (let i = 1; i < b.forkPts.length; i++) ctx.lineTo(b.forkPts[i][0], b.forkPts[i][1]); ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.stroke(); ctx.strokeStyle = GOLD; ctx.lineWidth = 6.4; ctx.stroke(); ctx.strokeStyle = 'rgba(70,40,10,0.55)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 5]); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
  // 关节金花
  for (const p of [b.seatTop, b.headTop, b.headBottom, b.postTop, b.stemTop]) { disc(ctx, p.x, p.y, 6.6, GOLD, INK, 2); disc(ctx, p.x, p.y, 2.2, '#b3261e'); }
  // 链条
  ctx.save(); ctx.lineCap = 'butt'; ctx.strokeStyle = INK; ctx.lineWidth = 5.4; ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke(); ctx.strokeStyle = GOLD; ctx.lineWidth = 2.2; ctx.setLineDash([4, 5]); ctx.lineDashOffset = -b.chain.phase; ctx.stroke(); ctx.restore();
  // 牙盘（金莲瓣）
  disc(ctx, b.bb.x, b.bb.y, 27, null, INK, 9); disc(ctx, b.bb.x, b.bb.y, 27, null, GOLD, 4.6);
  disc(ctx, b.bb.x, b.bb.y, 18, null, INK, 2.2);
  ctx.save(); ctx.translate(b.bb.x, b.bb.y); ctx.rotate(pose.crankAngle);
  for (let i = 0; i < 12; i++) { const a = i * TAU_ / 12; ell(ctx, Math.cos(a) * 21, Math.sin(a) * 21, 5.4, 2.8, a, i % 2 ? GOLD_L : LAPIS, INK, 1); }
  for (let i = 0; i < 5; i++) { const a = i * TAU_ / 5; ctx.strokeStyle = GOLD; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6); ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); ctx.stroke(); }
  ctx.restore();
  disc(ctx, b.bb.x, b.bb.y, 7.4, '#b3261e', INK, 2); disc(ctx, b.bb.x - 2, b.bb.y - 2, 2.2, '#ffe2cf');
  // 飞轮
  disc(ctx, b.rearHub.x, b.rearHub.y, 12, null, INK, 6.4); disc(ctx, b.rearHub.x, b.rearHub.y, 12, null, GOLD, 3.2);
  // 华丽鞍座
  const sd = smoothPath(b.saddlePath, true, 0.5); ctx.fillStyle = '#a52f22'; ctx.fill(sd); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke(sd);
  ctx.save(); ctx.clip(sd); ctx.fillStyle = GOLD; for (let i = 0; i < 5; i++) disc(ctx, b.seatTop.x - 24 + i * 12, b.seatTop.y - 6 + Math.abs(i - 2) * 1.6, 1.8, GOLD_L); ctx.strokeStyle = GOLD_L; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(b.seatTop.x - 34, b.seatTop.y - 1); ctx.quadraticCurveTo(b.seatTop.x, b.seatTop.y + 4, b.seatTop.x + 40, b.seatTop.y - 3); ctx.stroke(); ctx.restore();
  // 鞍后金穗
  for (let i = 0; i < 3; i++) { const sx = b.saddlePath[0][0] + 2 + i * 5, sy = b.saddlePath[0][1] + 12; ctx.strokeStyle = GOLD; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 3 + i * 2, sy + 15); ctx.stroke(); disc(ctx, sx - 3 + i * 2, sy + 17, 2.2, VERM, INK, 0.8); }
  // 车把（金蛇）
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(b.handlebarPts[0][0], b.handlebarPts[0][1]); for (let i = 1; i < b.handlebarPts.length; i++) ctx.lineTo(b.handlebarPts[i][0], b.handlebarPts[i][1]); ctx.strokeStyle = INK; ctx.lineWidth = 10.4; ctx.stroke(); ctx.strokeStyle = GOLD; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = 'rgba(70,40,10,0.5)'; ctx.lineWidth = 1.2; ctx.setLineDash([2, 6]); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
  disc(ctx, b.gripNear.x, b.gripNear.y, 4.6, '#a52f22', INK, 1.8); disc(ctx, b.gripFar.x, b.gripFar.y, 4.6, '#a52f22', INK, 1.8);
  // 车把上的小莲苞
  for (let i = 0; i < 3; i++) { ell(ctx, b.handlebarPts[2][0] - 10 + i * 8, b.handlebarPts[2][1] - 14, 4.2, 8.4, (i - 1) * 0.45, i === 1 ? '#f9efda' : ROSE, INK, 1.4); }
  disc(ctx, b.handlebarPts[2][0] - 2, b.handlebarPts[2][1] - 3, 4.6, GOLD, INK, 1.4);
  // 车铃
  disc(ctx, b.bell.x, b.bell.y, 7.4, GOLD, INK, 2); disc(ctx, b.bell.x, b.bell.y, 2.8, '#b3261e', INK, 1); disc(ctx, b.bell.x - 2.2, b.bell.y - 2.6, 1.8, '#fff2d0');
}

function drawMughalLeg(ctx, pose, side) {
  const leg = pose.legs[side], near = side === 'near';
  const fill = near ? '#e1a04c' : '#b56f37', fillD = near ? '#c98a3e' : '#96582c';
  ribbonP(ctx, [leg.hip, leg.knee, leg.foot], near ? [21, 15, 10] : [18, 13.5, 9], fill, INK, near ? 2.8 : 2.4);
  disc(ctx, leg.knee.x, leg.knee.y, near ? 8.4 : 7.4, fillD, INK, near ? 2.2 : 2);
  if (near) { const dx = leg.foot.x - leg.knee.x, dy = leg.foot.y - leg.knee.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l; const kx = leg.knee.x + dx * 0.5, ky = leg.knee.y + dy * 0.5; ctx.strokeStyle = GOLD; ctx.lineWidth = 5.4; ctx.beginPath(); ctx.moveTo(kx - nx * 8.5, ky - ny * 8.5); ctx.lineTo(kx + nx * 8.5, ky + ny * 8.5); ctx.stroke(); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke(); for (let i = -1; i <= 1; i++) disc(ctx, kx + i * 6 * (ny / Math.abs(nx) > 1 ? 0 : 1), ky, 1.8, '#fff8e6', INK, 0.7); }
  const fp = new Path2D(); traceSmoothPath(fp, leg.web.slice(1)); ctx.fillStyle = fill; ctx.fill(fp); ctx.strokeStyle = INK; ctx.lineWidth = near ? 2.4 : 2.1; ctx.lineJoin = 'round'; ctx.stroke(fp);
  ctx.strokeStyle = 'rgba(43,26,14,0.65)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(leg.foot.x - 2, leg.foot.y - 3); ctx.lineTo(leg.foot.x + 24, leg.foot.y + 0.5); ctx.moveTo(leg.foot.x - 1, leg.foot.y); ctx.lineTo(leg.foot.x + 26, leg.foot.y + 3.5); ctx.stroke();
  disc(ctx, leg.foot.x + 34, leg.foot.y + 2, 1.8, '#fff4d8', INK, 0.8);
}
function traceSmoothPath(p, pts) { // 局部 Catmull-Rom（与共享 traceSmooth 相同的平滑曲线）
  const n = pts.length; if (n < 2) return; p.moveTo(pts[0][0], pts[0][1]); const k = 0.26 / 3 * 1.2;
  for (let i = 0; i < n; i++) { const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]; p.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * 0.2, p1[1] + (p2[1] - p0[1]) * 0.2, p2[0] - (p3[0] - p1[0]) * 0.2, p2[1] - (p3[1] - p1[1]) * 0.2, p2[0], p2[1]); } p.closePath();
}

function drawMughalHead(ctx, pose, t) {
  const h = pose.head; const hp = headPath(pose);
  ctx.fillStyle = IVORY; ctx.fill(hp);
  ctx.save(); ctx.clip(hp);
  const g = ctx.createLinearGradient(h.center.x - 40, h.center.y - 50, h.center.x + 30, h.center.y + 100); g.addColorStop(0, 'rgba(255,250,238,0.6)'); g.addColorStop(0.6, 'rgba(235,210,165,0.3)'); g.addColorStop(1, 'rgba(205,160,110,0.45)');
  ctx.fillStyle = g; ctx.fillRect(490, 220, 400, 200);
  // 珍珠项圈（沿颈部两圈）
  const neck = pose.neck.points;
  for (let row = 0; row < 2; row++) {
    const i = 2 + row * 2; const p = neck[i], a = neck[i - 1], b = neck[i + 1]; const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l; const L = p.w * 1.7; const cnt = row ? 9 : 7;
    for (let k = 0; k < cnt; k++) { const u = (k / (cnt - 1)) * 2 - 1; const px = p.x + nx * u * L + nx * (row ? 9 : 2), py = p.y + ny * u * L + ny * (row ? 9 : 2); disc(ctx, px, py, row ? 3.8 : 3.2, row ? '#fffaf0' : GOLD_L, INK, 1.2); }
  }
  // 项圈中央红宝坠
  { const p = neck[4]; ell(ctx, p.x + 6, p.y + 14, 5.2, 7, 0.3, '#b3261e', INK, 1.5); disc(ctx, p.x + 4.6, p.y + 11.5, 1.7, '#ffe3c8'); }
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.9; ctx.lineJoin = 'round'; ctx.stroke(hp);
  // 喉囊
  const pp = pouchPath(pose); const pg = ctx.createLinearGradient(h.center.x + 50, h.center.y + 20, h.center.x + 130, h.center.y + 110); pg.addColorStop(0, '#f7d27a'); pg.addColorStop(0.55, '#eab252'); pg.addColorStop(1, '#d88a3e');
  ctx.fillStyle = pg; ctx.fill(pp);
  ctx.save(); ctx.clip(pp);
  ctx.strokeStyle = 'rgba(168,96,32,0.65)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(h.billBase.x + 20 + i * 10, h.billBase.y + 14 + i * 3); ctx.quadraticCurveTo(h.billBase.x + 66 + i * 14, h.billBase.y + 58 + i * 4, h.billBase.x + 150 - i * 6, h.billBase.y + 50 - i * 6); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,240,190,0.85)'; for (let i = 0; i < 14; i++) { const u = (i * 0.618) % 1; disc(ctx, h.billBase.x + 30 + u * 150, h.billBase.y + 24 + ((i * 37) % 54), 1.6, 'rgba(255,240,190,0.8)'); }
  ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke(pp);
  // 下喙
  const lb = lowerBillPath(pose); ctx.fillStyle = '#d2822f'; ctx.fill(lb); ctx.strokeStyle = INK; ctx.lineWidth = 2.3; ctx.stroke(lb);
  // 上喙
  const ub = upperBillPath(pose); ctx.fillStyle = '#eeb44c'; ctx.fill(ub);
  ctx.save(); ctx.clip(ub);
  const bg = ctx.createLinearGradient(h.billBase.x, h.billBase.y, h.billTip.x, h.billTip.y); bg.addColorStop(0, 'rgba(255,230,160,0.35)'); bg.addColorStop(0.6, 'rgba(227,150,55,0.25)'); bg.addColorStop(1, 'rgba(190,60,30,0.6)'); ctx.fillStyle = bg; ctx.fillRect(630, 230, 260, 140);
  ctx.fillStyle = VERM; ctx.beginPath(); ctx.arc(h.billTip.x - 12, h.billTip.y + 3, 26, 0, TAU_); ctx.fill();
  ctx.strokeStyle = 'rgba(140,75,20,0.65)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(h.billBase.x + 12, h.billBase.y - 12); ctx.quadraticCurveTo(h.billBase.x + 100, h.billBase.y - 4, h.billTip.x - 22, h.billTip.y - 8); ctx.stroke();
  ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke(ub);
  // 鼻孔
  ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(h.billBase.x + 26, h.billBase.y - 11, 5, 0.4, 5.2); ctx.stroke();
  // 眼睛（杏仁形 + 香墨眼线）
  const ex = h.eye.x, ey = h.eye.y;
  ell(ctx, ex, ey, 10, 6.6, -0.12, '#fffaf0', INK, 2);
  disc(ctx, ex + 1.4, ey + 0.4, 4.4, '#5a3615', INK, 1); disc(ctx, ex + 1.8, ey + 0.8, 2.5, '#1a110a'); disc(ctx, ex - 0.4, ey - 1.4, 1.4, '#fff');
  ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(ex - 13, ey - 3); ctx.quadraticCurveTo(ex, ey - 10, ex + 12, ey - 4); ctx.lineTo(ex + 18, ey - 8); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(ex - 9, ey + 5.4); ctx.quadraticCurveTo(ex + 1, ey + 8.2, ex + 10, ey + 4.4); ctx.stroke();
  ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(ex - 13, ey - 15); ctx.quadraticCurveTo(ex + 2, ey - 22, ex + 15, ey - 15); ctx.stroke();
  // 脸颊金线小羽 + 额间朱点
  ctx.strokeStyle = 'rgba(190,140,60,0.8)'; ctx.lineWidth = 1.4; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(h.center.x - 12 - i * 6, h.center.y + 12 + i * 3, 7, 0.2, 1.9); ctx.stroke(); }
  disc(ctx, h.center.x + 4, h.center.y - 16, 2.4, VERM); disc(ctx, h.center.x + 4, h.center.y - 16, 0.9, GOLD_L);
  // 皇家头巾
  const cx = h.center.x, cy = h.center.y;
  const tb = new Path2D(); tb.moveTo(cx - 31, cy - 20); tb.bezierCurveTo(cx - 48, cy - 44, cx - 22, cy - 60, cx + 2, cy - 62); tb.bezierCurveTo(cx + 28, cy - 60, cx + 48, cy - 40, cx + 31, cy - 20); tb.quadraticCurveTo(cx, cy - 28, cx - 31, cy - 20); tb.closePath();
  ctx.fillStyle = '#b23a24'; ctx.fill(tb);
  ctx.save(); ctx.clip(tb);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.2; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(cx + i * 11 - 14, cy - 66); ctx.quadraticCurveTo(cx + i * 13 + 4, cy - 46, cx + i * 13 + 14, cy - 18); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(250,238,210,0.85)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx - 36, cy - 33); ctx.quadraticCurveTo(cx, cy - 45, cx + 36, cy - 31); ctx.stroke();
  ctx.strokeStyle = GOLD_L; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(cx - 36, cy - 37); ctx.quadraticCurveTo(cx, cy - 49, cx + 36, cy - 35); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.7; ctx.lineJoin = 'round'; ctx.stroke(tb);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.moveTo(cx - 30, cy - 20.5); ctx.quadraticCurveTo(cx, cy - 28.5, cx + 30, cy - 20.5); ctx.stroke();
  // 头巾宝饰
  rosette(ctx, cx - 4, cy - 41, 10, 8, GOLD, GOLD_L, '#b3261e'); disc(ctx, cx - 4, cy - 41, 2.2, GOLD_L);
  for (let i = 0; i < 3; i++) disc(ctx, cx - 13 + i * 8, cy - 28 + Math.abs(i - 1) * 2, 2.2, '#fff7e4', INK, 0.9);
  // 孔雀翎（随动作轻颤）
  const sway = Math.sin(t * 2.1) * 2.5; const bx = cx + 2, by = cy - 60, tx = cx - 10 + sway, ty = cy - 116;
  leafShape(ctx, bx, by, tx, ty, 7); const fg = ctx.createLinearGradient(bx, by, tx, ty); fg.addColorStop(0, '#fbf5e6'); fg.addColorStop(0.7, '#cfe3cb'); fg.addColorStop(1, '#8fc0ae'); ctx.fillStyle = fg; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.9; ctx.stroke();
  ctx.strokeStyle = GOLD_D; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
  { const k = 0.68, ex2 = bx + (tx - bx) * k, ey2 = by + (ty - by) * k, ang = Math.atan2(ty - by, tx - bx) + Math.PI / 2; ell(ctx, ex2, ey2, 4.6, 6.4, ang, TURQ, INK, 1.4); ell(ctx, ex2, ey2, 2.5, 3.6, ang, LAPIS); disc(ctx, ex2, ey2, 1.2, GOLD_L); }
  // 第二根小翎
  const tx2 = cx + 18 + sway * 0.7, ty2 = cy - 96; leafShape(ctx, cx + 12, cy - 58, tx2, ty2, 5); const fg2 = ctx.createLinearGradient(cx + 12, cy - 58, tx2, ty2); fg2.addColorStop(0, '#f7e6c0'); fg2.addColorStop(1, '#e3b95a'); ctx.fillStyle = fg2; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.7; ctx.stroke();
  // 耳坠
  disc(ctx, cx - 23, cy + 18, 4.6, GOLD, INK, 1.4); disc(ctx, cx - 23, cy + 25, 3.2, '#fffaf0', INK, 1);
}

function drawMughalWing(ctx, pose, side) {
  const w = pose.wings[side];
  if (side === 'far') { const p = wingPath(pose, 'far'); ctx.fillStyle = '#e6d7ba'; ctx.fill(p); ctx.save(); ctx.clip(p); ctx.strokeStyle = 'rgba(190,140,60,0.6)'; ctx.lineWidth = 1.4; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(w.shoulder.x - 28 + i * 15, w.shoulder.y + 16 + i * 9, 20, 0.2, 1.4); ctx.stroke(); } ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 2.3; ctx.lineJoin = 'round'; ctx.stroke(p); return; }
  // 近侧飞羽
  for (const f of w.feathers) {
    const fp = featherPath(f); const dx = f.tip[0] - f.root[0], dy = f.tip[1] - f.root[1], ang = Math.atan2(dy, dx);
    const gr = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]); gr.addColorStop(0, '#1d6b58'); gr.addColorStop(0.55, '#1a5f66'); gr.addColorStop(1, '#22427f');
    ctx.fillStyle = gr; ctx.fill(fp); ctx.save(); ctx.clip(fp);
    // 羽轴与细羽枝
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(f.root[0], f.root[1]); ctx.quadraticCurveTo((f.ctrlTop[0] + f.ctrlBottom[0]) / 2, (f.ctrlTop[1] + f.ctrlBottom[1]) / 2, f.tip[0], f.tip[1]); ctx.stroke();
    ctx.strokeStyle = 'rgba(242,210,122,0.55)'; ctx.lineWidth = 1; for (let k = 1; k < 8; k++) { const u = k / 8; const px = f.root[0] + dx * u, py = f.root[1] + dy * u; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - dy * 0.12 + dx * 0.05, py + dx * 0.12 + dy * 0.05); ctx.stroke(); }
    // 孔雀眼
    const ex = f.root[0] + dx * 0.7, ey = f.root[1] + dy * 0.7; ell(ctx, ex, ey, 9.4, 7.2, ang, GOLD_L, INK, 1.4); ell(ctx, ex, ey, 6.4, 4.8, ang, TURQ, INK, 1); ell(ctx, ex, ey, 3.6, 2.7, ang, LAPIS, INK, 0.9); disc(ctx, ex, ey, 1.5, '#10151c');
    ctx.fillStyle = VERM; ctx.beginPath(); ctx.ellipse(f.root[0] + dx * 0.9, f.root[1] + dy * 0.9, 15, 10, ang, 0, TAU_); ctx.fill();
    ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke(fp);
  }
  // 翼臂
  const p = wingPath(pose, 'near'); ctx.fillStyle = '#16604f'; ctx.fill(p);
  ctx.save(); ctx.clip(p);
  const S = w.shoulder, E = w.elbow, G = w.grip;
  ctx.strokeStyle = GOLD_L; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) { const u = 0.16 + j * 0.21; const px = lerp(E.x, G.x, u) - 12 + k * 9, py = lerp(E.y, G.y, u) - 8 + k * 10; ctx.beginPath(); ctx.arc(px, py, 10, 0.2, Math.PI - 0.2); ctx.stroke(); }
  vineOnTube(ctx, { x: S.x, y: S.y + 4 }, { x: G.x - 4, y: G.y - 6 }, 5, GOLD, 1.4);
  ctx.fillStyle = 'rgba(242,210,122,0.9)'; for (let i = 0; i < 8; i++) { const u = 0.1 + i * 0.11; disc(ctx, lerp(S.x, G.x, u) - 6, lerp(S.y, G.y, u) + 14, 2, GOLD_L); }
  ctx.strokeStyle = VERM; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(S.x - 14, S.y - 16); ctx.quadraticCurveTo(E.x - 8, E.y - 22, G.x - 12, G.y - 18); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke(p);
  // 肩饰日花
  disc(ctx, S.x + 2, S.y + 12, 12, GOLD, INK, 2); disc(ctx, S.x + 2, S.y + 12, 7, IVORY, INK, 1.2); for (let i = 0; i < 6; i++) { const a = i * TAU_ / 6; ell(ctx, S.x + 2 + Math.cos(a) * 5.2, S.y + 12 + Math.sin(a) * 5.2, 3.6, 1.8, a, i % 2 ? VERM : LAPIS, INK, 0.8); } disc(ctx, S.x + 2, S.y + 12, 2.4, GOLD_L, INK, 0.8);
  disc(ctx, G.x - 2, G.y - 2, 6, GOLD, INK, 1.8); disc(ctx, G.x - 2, G.y - 2, 2.4, '#b3261e');
}

function drawMughalBody(ctx, pose) {
  const c = pose.body.center;
  // 尾
  { const tp = tailPath(pose); ctx.fillStyle = IVORY; ctx.fill(tp); ctx.save(); ctx.clip(tp); ctx.strokeStyle = 'rgba(190,140,60,0.75)'; ctx.lineWidth = 1.5; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(346 - i * 5, 412 + i * 9); ctx.quadraticCurveTo(310, 404 + i * 14, 274 - i * 2, 408 + i * 15); ctx.stroke(); } ctx.fillStyle = 'rgba(46,154,163,0.8)'; for (let i = 0; i < 3; i++) disc(ctx, 288 - i * 10, 416 + i * 14, 4.2, TURQ, INK, 1); ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 2.7; ctx.lineJoin = 'round'; ctx.stroke(tp); }
  // 躯干
  const bp = bodyPath(pose); ctx.fillStyle = IVORY; ctx.fill(bp);
  ctx.save(); ctx.clip(bp);
  const gr = ctx.createLinearGradient(c.x, c.y - 95, c.x, c.y + 105); gr.addColorStop(0, 'rgba(255,252,242,0.7)'); gr.addColorStop(0.5, 'rgba(246,230,196,0.3)'); gr.addColorStop(1, 'rgba(214,170,110,0.55)');
  ctx.fillStyle = gr; ctx.fillRect(c.x - 160, c.y - 110, 320, 230);
  ctx.strokeStyle = 'rgba(180,132,48,0.8)'; ctx.lineWidth = 1.4;
  for (let row = -2; row < 6; row++) for (let k = -5; k <= 5; k++) { const x = c.x + k * 25 + ((row + 20) % 2) * 12.5 - 4, y = c.y + 8 + row * 15 - k * 2; ctx.beginPath(); ctx.arc(x, y, 11.5, 0.15, Math.PI - 0.15); ctx.stroke(); }
  for (let row = 0; row < 5; row++) for (let k = -4; k <= 4; k++) disc(ctx, c.x + k * 25 + (row % 2) * 12.5 + 8.5, c.y + 20 + row * 15 - k * 2, 1.8, 'rgba(190,70,40,0.75)');
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(c.x - 95, c.y - 28); ctx.quadraticCurveTo(c.x - 20, c.y - 58, c.x + 70, c.y - 40); ctx.stroke();
  ctx.strokeStyle = GOLD_L; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(c.x - 90, c.y - 34); ctx.quadraticCurveTo(c.x - 20, c.y - 64, c.x + 70, c.y - 46); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.9; ctx.lineJoin = 'round'; ctx.stroke(bp);
  // 胸前宝石坠
  const px = c.x + 48, py = c.y + 22; disc(ctx, px, py, 8.4, GOLD, INK, 1.8); for (let i = 0; i < 6; i++) { const a = i * TAU_ / 6; ell(ctx, px + Math.cos(a) * 5.4, py + Math.sin(a) * 5.4, 3.8, 1.9, a, i % 2 ? VERM : LAPIS, INK, 0.8); } disc(ctx, px, py, 2.6, GOLD_L, INK, 0.8);
}

function drawMughalRig(ctx, pose, t) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 落地影
  ctx.save(); ctx.fillStyle = 'rgba(60,35,15,0.16)'; ctx.beginPath(); ctx.ellipse(pose.anchor.x, pose.anchor.y + 4, 236, 12, 0, 0, TAU_); ctx.fill(); ctx.fillStyle = 'rgba(60,35,15,0.18)'; ctx.beginPath(); ctx.ellipse(pose.anchor.x, pose.anchor.y + 3, 170, 7, 0, 0, TAU_); ctx.fill(); ctx.restore();
  // 远侧翼、腿、曲柄
  drawMughalWing(ctx, pose, 'far');
  drawMughalLeg(ctx, pose, 'far');
  { const b = pose.bike; ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(b.bb.x, b.bb.y); ctx.lineTo(b.pedalFar.x, b.pedalFar.y); ctx.stroke(); ctx.strokeStyle = GOLD_D; ctx.lineWidth = 4.4; ctx.stroke(); ctx.save(); ctx.translate(b.pedalFar.x, b.pedalFar.y); rr(ctx, -18, -5.5, 36, 11, 4, GOLD, INK, 1.8); ctx.restore(); }
  // 轮与架
  drawMughalWheel(ctx, pose, 'rear'); drawMughalWheel(ctx, pose, 'front');
  drawMughalFrame(ctx, pose);
  // 躯干与头
  drawMughalBody(ctx, pose);
  drawMughalHead(ctx, pose, t);
  // 近侧曲柄与踏板
  { const b = pose.bike; ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(b.bb.x, b.bb.y); ctx.lineTo(b.pedalNear.x, b.pedalNear.y); ctx.stroke(); ctx.strokeStyle = GOLD; ctx.lineWidth = 5; ctx.stroke(); ctx.save(); ctx.translate(b.pedalNear.x, b.pedalNear.y); rr(ctx, -20, -6.5, 40, 13, 4.5, GOLD, INK, 2.2); rr(ctx, -13, -3.2, 26, 6.4, 3, null, 'rgba(70,40,10,0.55)', 1.1); disc(ctx, 0, 0, 2.6, '#b3261e'); ctx.restore(); }
  drawMughalLeg(ctx, pose, 'near');
  drawMughalWing(ctx, pose, 'near');
  ctx.restore();
}

/* ============================== 场景导出 ============================== */
export default {
  id: 's08_mughal',
  render(ctx, t, env) {
    ctx.save();
    const dx = Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
    // 远景：金箔天际 + 远方穹顶宫殿群（0.38× 世界速度；出血 ±600）
    const far = getCached('s08_mughal:skyfar:v2', FAR_W, 1000, buildSkyFar);
    ctx.save();
    ctx.beginPath(); ctx.rect(28, 28, 944, 340); ctx.clip();
    ctx.translate(-dx * (1 - FAR_F), 0);
    ctx.drawImage(far, FAR_LEFT, 0, FAR_W, 1000);
    ctx.restore();
    // 中景：四分式花园、喷泉、翠柏、嵌花步道、花卉边饰与题签（1.0× 世界坐标）
    const bg = getCached('s08_mughal:bg:v2', VW, 1000, buildBg);
    ctx.drawImage(bg, LEFT, 0, VW, 1000);
    const local = env.local;
    drawMotes(ctx, t);
    drawGuests(ctx, t, local);
    drawLabels(ctx, local);
    drawBanner(ctx, local);
    const pose = computePose(t);
    drawMughalRig(ctx, pose, t);
    ctx.restore();
  },
};
