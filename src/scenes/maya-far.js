/**
 * 玛雅抄本远景绘制：金箔暮色天穹、日轮、卷云、羽蛇纹饰、阶梯神庙剪影与刻纹石碑。
 * 由 maya.js 在固定种子缓存中一次性调用；坐标是远景视差层坐标（x∈[-1400,2400]）。
 */

import { TAU, clamp, seededRandom, noise1, tracePolyline, traceSmoothClosed } from '../kit/index.js';
import { MAYA } from './maya-glyphs.js';

export const FAR = Object.freeze({ x0: -1400, x1: 2400, y0: 0, y1: 574, w: 3800, h: 574 });

function fillPts(c, pts, fill, stroke, lw = 2.4) {
  c.beginPath();
  c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i].x, pts[i].y);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = 'round'; c.stroke(); }
}

function fillSmooth(c, pts, fill, stroke, lw = 2.4) {
  c.beginPath();
  traceSmoothClosed(c, pts, 8);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = 'round'; c.stroke(); }
}

function dot(c, x, y, r, fill, stroke = null, w = 2) {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); }
}

// ---------- 天空 ----------

function drawSky(c) {
  const g = c.createLinearGradient(0, 0, 0, FAR.y1);
  g.addColorStop(0, '#c6d3bf');
  g.addColorStop(0.28, '#d8d6b2');
  g.addColorStop(0.58, '#eeddb0');
  g.addColorStop(0.82, '#f2d79c');
  g.addColorStop(1, '#e3bd7c');
  c.fillStyle = g;
  // 顶部留出纸面题头：天空从字带下方（y=56）才开始铺色
  c.fillRect(FAR.x0, 56, FAR.w, FAR.y1 - 56 + 6);
  // 横向色带（抄本平涂感）
  const bands = [
    [236, 26, 'rgba(44,125,153,0.10)'], [318, 14, 'rgba(178,51,39,0.09)'], [402, 30, 'rgba(217,164,65,0.14)'],
    [470, 16, 'rgba(44,125,153,0.09)'], [516, 22, 'rgba(178,51,39,0.08)'],
  ];
  for (const [y, h, col] of bands) { c.fillStyle = col; c.fillRect(FAR.x0, y, FAR.w, h); }
  // 纸面细横纹
  c.save();
  c.globalAlpha = 0.1;
  c.strokeStyle = '#7c5b33'; c.lineWidth = 1;
  for (let y = 224; y < FAR.y1; y += 9) {
    c.beginPath(); c.moveTo(FAR.x0, y); c.lineTo(FAR.x1, y); c.stroke();
  }
  c.restore();
}

function drawSun(c, cx, cy, r) {
  c.save();
  // 光芒：长三角形交替
  for (let i = 0; i < 16; i += 1) {
    const a = i * TAU / 16 + 0.1;
    const len = i % 2 ? r * 1.75 : r * 1.42;
    const half = i % 2 ? 0.09 : 0.07;
    const p1 = { x: cx + Math.cos(a) * r * 1.12, y: cy + Math.sin(a) * r * 1.12 };
    const p2 = { x: cx + Math.cos(a - half) * r * 1.2, y: cy + Math.sin(a - half) * r * 1.2 };
    const p3 = { x: cx + Math.cos(a) * len, y: cy + Math.sin(a) * len };
    const p4 = { x: cx + Math.cos(a + half) * r * 1.2, y: cy + Math.sin(a + half) * r * 1.2 };
    fillPts(c, [p2, p3, p4, p1], i % 2 ? MAYA.red : MAYA.ochre, 'rgba(29,22,17,0.55)', 1.6);
  }
  dot(c, cx, cy, r * 1.05, MAYA.ochre, MAYA.ink, 3);
  dot(c, cx, cy, r * 0.9, MAYA.ochreLight, MAYA.ink, 2);
  dot(c, cx, cy, r * 0.6, MAYA.red, MAYA.ink, 2.4);
  dot(c, cx, cy, r * 0.36, MAYA.cream, MAYA.ink, 2);
  // 太阳神面：双眼与嘴
  c.save();
  c.translate(cx, cy);
  for (const sx of [-1, 1]) dot(c, sx * r * 0.13, -r * 0.05, r * 0.075, MAYA.ink);
  c.strokeStyle = MAYA.ink; c.lineWidth = Math.max(1.8, r * 0.05); c.lineCap = 'round';
  c.beginPath(); c.arc(0, r * 0.08, r * 0.16, 0.25, Math.PI - 0.25); c.stroke();
  c.restore();
  c.restore();
}

function drawStar(c, x, y, s, color) {
  c.save(); c.translate(x, y);
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = i * Math.PI / 4; const rr = i % 2 ? s * 0.36 : s;
    const px = Math.cos(a) * rr; const py = Math.sin(a) * rr;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath(); c.fill();
  c.restore();
}

function drawCloudBand(c, x, y, w, h, flip, colors) {
  // 玛雅卷云：一条起伏的云带 + 两端卷曲 + 下垂的小圆点
  c.save();
  c.translate(x, y); c.scale(flip, 1);
  const [main, accent, ink] = colors;
  c.beginPath();
  c.moveTo(-w / 2, 0);
  c.bezierCurveTo(-w * 0.35, -h * 0.95, -w * 0.1, -h * 0.5, 0, -h * 0.82);
  c.bezierCurveTo(w * 0.12, -h * 1.12, w * 0.34, -h * 0.7, w / 2, 0);
  c.bezierCurveTo(w * 0.3, -h * 0.3, w * 0.1, -h * 0.18, 0, -h * 0.42);
  c.bezierCurveTo(-w * 0.12, -h * 0.2, -w * 0.3, -h * 0.32, -w / 2, 0);
  c.closePath(); c.fillStyle = main; c.fill();
  c.strokeStyle = ink; c.lineWidth = 2.2; c.lineJoin = 'round'; c.stroke();
  // 两端螺旋卷
  for (const sx of [-1, 1]) {
    c.beginPath();
    for (let i = 0; i <= 26; i += 1) {
      const u = i / 26; const a = (sx > 0 ? 0 : Math.PI) + u * TAU * 1.15; const rr = h * 0.36 * (1 - u * 0.78);
      const px = sx * w * 0.5 + Math.cos(a) * rr * sx; const py = -h * 0.05 + Math.sin(a) * rr;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.strokeStyle = accent; c.lineWidth = 3.2; c.lineCap = 'round'; c.stroke();
  }
  // 云下小圆坠
  for (let i = -2; i <= 2; i += 1) dot(c, i * w * 0.14, h * 0.2 + Math.abs(i) * 2, 3.4 - Math.abs(i) * 0.5, accent, ink, 1.4);
  c.restore();
}

// ---------- 阶梯神庙 ----------

export function drawTemple(c, cx, baseY, width, height, tiers, seed = 0) {
  c.save();
  c.translate(cx, baseY);
  const bodyH = height * 0.8;
  const tierH = bodyH / tiers;
  const ink = '#204e5a';
  const cols = ['#4a8c9c', '#5b9eac'];
  // 台基
  c.fillStyle = '#396f7f'; c.strokeStyle = ink; c.lineWidth = 2.2;
  c.beginPath(); c.rect(-width / 2 - 7, -5, width + 14, 7); c.fill(); c.stroke();
  for (let i = 0; i < tiers; i += 1) {
    const t = i / tiers;
    const w = width * (1 - 0.64 * t);
    const yTop = -(i + 1) * tierH;
    const yBot = -i * tierH;
    const pts = [
      { x: -w / 2 - 1, y: yTop }, { x: w / 2 + 1, y: yTop },
      { x: w / 2 + 3, y: yBot + 2 }, { x: -w / 2 - 3, y: yBot + 2 },
    ];
    fillPts(c, pts, cols[(i + seed) % 2], ink, 2.2);
    // 右缘阴影
    c.fillStyle = 'rgba(24,62,74,0.24)';
    c.beginPath(); c.moveTo(w / 2 + 1, yTop); c.lineTo(w / 2 + 3, yBot + 2); c.lineTo(w * 0.2, yBot + 2); c.lineTo(w * 0.22, yTop); c.closePath(); c.fill();
    // 层级顶缘高光
    c.strokeStyle = 'rgba(244,226,186,0.42)'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-w / 2 + 3, yTop + 3); c.lineTo(w / 2 - 4, yTop + 3); c.stroke();
    // 竖排小神龛点
    const n = Math.max(2, Math.round(w / 36));
    for (let k = 0; k < n; k += 1) {
      if (Math.abs((k - (n - 1) / 2) * (w / n)) < width * 0.075) continue;
      dot(c, (k - (n - 1) / 2) * (w / n), yTop + tierH * 0.5, Math.max(1.6, tierH * 0.10), i % 2 ? 'rgba(240,209,137,0.8)' : 'rgba(29,22,17,0.5)');
    }
  }
  // 中央台阶
  const stairW = width * 0.105;
  const stairTop = -bodyH;
  fillPts(c, [{ x: -stairW / 2, y: 0 }, { x: stairW / 2, y: 0 }, { x: stairW / 2 - 2, y: stairTop + 4 }, { x: -stairW / 2 + 2, y: stairTop + 4 }], '#d9a45a', '#5e3f16', 2);
  c.strokeStyle = 'rgba(70,44,14,0.55)'; c.lineWidth = 1.4;
  for (let y = -5; y > stairTop; y -= Math.max(5, tierH / 3.2)) { c.beginPath(); c.moveTo(-stairW / 2 + 2, y); c.lineTo(stairW / 2 - 2, y); c.stroke(); }
  c.strokeStyle = '#7a4f1b'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(-stairW / 2 - 2, 0); c.lineTo(-stairW / 2 + 1, stairTop + 4); c.stroke();
  c.beginPath(); c.moveTo(stairW / 2 + 2, 0); c.lineTo(stairW / 2 - 1, stairTop + 4); c.stroke();
  // 顶部神庙屋
  const shrineW = width * 0.3;
  const shrineH = height * 0.135;
  const sTop = -bodyH - shrineH;
  fillPts(c, [{ x: -shrineW / 2, y: sTop }, { x: shrineW / 2, y: sTop }, { x: shrineW / 2 + 4, y: -bodyH }, { x: -shrineW / 2 - 4, y: -bodyH }], '#3d7f90', ink, 2.4);
  // 门洞
  c.fillStyle = '#14343e';
  c.beginPath(); c.moveTo(-shrineW * 0.13, -bodyH); c.lineTo(-shrineW * 0.13, sTop + shrineH * 0.34); c.quadraticCurveTo(0, sTop + shrineH * 0.05, shrineW * 0.13, sTop + shrineH * 0.34); c.lineTo(shrineW * 0.13, -bodyH); c.closePath(); c.fill();
  // 门楣朱砂点
  dot(c, 0, sTop + shrineH * 0.32, shrineH * 0.11, '#c9593f', ink, 1.4);
  // 屋檐金线
  fillPts(c, [{ x: -shrineW / 2 - 8, y: sTop - 3 }, { x: shrineW / 2 + 8, y: sTop - 3 }, { x: shrineW / 2 + 4, y: sTop + 5 }, { x: -shrineW / 2 - 4, y: sTop + 5 }], '#d9a45a', '#5e3f16', 1.8);
  // 屋顶冠（roof comb）
  const combW = width * 0.23;
  const combH = height * 0.2;
  const cTop = sTop - combH;
  fillPts(c, [{ x: -combW / 2, y: sTop - 4 }, { x: combW / 2, y: sTop - 4 }, { x: combW / 2 - 2, y: cTop }, { x: -combW / 2 + 2, y: cTop }], '#336f80', ink, 2.2);
  // 冠顶三齿
  for (const k of [-0.3, 0, 0.3]) fillPts(c, [{ x: k * combW - combW * 0.09, y: cTop + 2 }, { x: k * combW, y: cTop - combH * 0.22 }, { x: k * combW + combW * 0.09, y: cTop + 2 }], '#336f80', ink, 1.8);
  // 冠上神面圆纹
  const marks = Math.max(2, Math.round(combW / 26));
  for (let k = 0; k < marks; k += 1) {
    const mx = (k - (marks - 1) / 2) * (combW / marks) * 0.92;
    dot(c, mx, sTop - combH * 0.46, Math.max(2.2, combH * 0.14), k % 2 ? '#e8c06c' : '#c9593f', ink, 1.5);
    dot(c, mx, sTop - combH * 0.46, Math.max(0.8, combH * 0.05), ink);
  }
  // 顶部金饰
  c.fillStyle = '#e2b55c'; c.fillRect(-2, cTop - combH * 0.24, 4, combH * 0.2);
  c.restore();
}

// ---------- 刻纹石碑 ----------

function drawStela(c, x, baseY, h, tint) {
  c.save(); c.translate(x, baseY);
  const w = h * 0.42;
  const g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, tint); g.addColorStop(1, 'rgba(70,110,118,0.95)');
  c.beginPath();
  c.moveTo(-w / 2, 0); c.lineTo(-w / 2, -h * 0.78);
  c.quadraticCurveTo(-w / 2, -h, 0, -h);
  c.quadraticCurveTo(w / 2, -h, w / 2, -h * 0.78);
  c.lineTo(w / 2, 0); c.closePath();
  c.fillStyle = g; c.fill(); c.strokeStyle = '#204e5a'; c.lineWidth = 2.2; c.stroke();
  // 碑座
  c.fillStyle = '#396f7f'; c.fillRect(-w * 0.68, -4, w * 1.36, 6);
  // 碑身刻纹：一个神面 + 两行象形
  dot(c, 0, -h * 0.74, w * 0.2, '#e8c06c', '#204e5a', 1.8);
  dot(c, 0, -h * 0.74, w * 0.07, '#204e5a');
  c.strokeStyle = '#e8c06c'; c.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const yy = -h * (0.52 - i * 0.14);
    c.beginPath(); c.moveTo(-w * 0.26, yy); c.lineTo(w * 0.26, yy); c.stroke();
    dot(c, -w * 0.14, yy - 6, 2.4, '#c9593f'); dot(c, w * 0.08, yy - 6, 2.4, '#c9593f');
  }
  // 侧面羽饰
  c.fillStyle = '#c9593f';
  c.beginPath(); c.ellipse(-w * 0.55, -h * 0.25, w * 0.12, h * 0.12, 0.25, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(w * 0.55, -h * 0.25, w * 0.12, h * 0.12, -0.25, 0, TAU); c.fill();
  c.restore();
}

// ---------- 羽蛇 ----------

function ribbon(c, centers, normals, widths) {
  const top = []; const bot = [];
  for (let i = 0; i < centers.length; i += 1) {
    const p = centers[i]; const n = normals[i]; const w = widths[i];
    top.push({ x: p.x - n.x * w, y: p.y - n.y * w });
    bot.push({ x: p.x + n.x * w, y: p.y + n.y * w });
  }
  return { top, bot };
}

export function drawFeatheredSerpent(c, x0, x1, baseY, amp, waveLen, phase, opts = {}) {
  const bodyColor = opts.color || '#2f7e99';
  const ink = '#1a3b46';
  const N = Math.max(40, Math.round((x1 - x0) / 9));
  const centers = []; const normals = []; const widths = [];
  const wave = (x) => baseY + amp * Math.sin((TAU * (x - x0)) / waveLen + phase) + amp * 0.28 * Math.sin((TAU * (x - x0)) / (waveLen * 0.47) + phase * 1.7);
  for (let i = 0; i <= N; i += 1) {
    const u = i / N; const x = x0 + (x1 - x0) * u;
    const y = wave(x);
    const d = 1.5;
    const tx = d; const ty = wave(x + d) - wave(x - d);
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len; const ny = tx / len;
    centers.push({ x, y });
    normals.push({ x: nx, y: ny });
    widths.push(4 + 15 * Math.pow(Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.5), 0.7));
  }
  const { top, bot } = ribbon(c, centers, normals, widths);
  // 羽毛：沿背侧（上缘）排列，向后上方伸出
  for (let i = 6; i < N - 2; i += 4) {
    const u = i / N;
    if (u > 0.93) break;
    const base = top[i]; const n = normals[i];
    const dirx = -n.x; const diry = -n.y; // 背侧向上
    const tl = 16 + 8 * Math.sin(u * 13 + phase);
    const bx = base.x + dirx * 2; const by = base.y + diry * 2;
    const tx = bx + dirx * tl - 9; const ty = by + diry * tl - 4;
    const mx = bx + dirx * tl * 0.55 - 4; const my = by + diry * tl * 0.55 + 5;
    const col = i % 8 === 2 ? '#4f9585' : '#e1ab4c';
    c.beginPath(); c.moveTo(bx - 3, by + 2); c.quadraticCurveTo(mx - 4, my, tx, ty); c.quadraticCurveTo(mx + 5, my + 2, bx + 3, by - 2); c.closePath();
    c.fillStyle = col; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.8; c.stroke();
    c.beginPath(); c.moveTo(bx, by); c.lineTo(tx, ty); c.strokeStyle = 'rgba(255,240,200,0.5)'; c.lineWidth = 1.1; c.stroke();
  }
  // 身体
  const outline = top.concat(bot.slice().reverse());
  fillPts(c, outline, bodyColor, ink, 3.2);
  // 腹部浅色带
  c.beginPath();
  c.moveTo(bot[0].x, bot[0].y);
  for (let i = 1; i <= N; i += 1) c.lineTo(bot[i].x, bot[i].y);
  c.strokeStyle = 'rgba(240,209,137,0.85)'; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke();
  // 鳞片弧纹
  for (let i = 8; i < N - 3; i += 3) {
    const p = centers[i]; const n = normals[i]; const w = widths[i];
    c.beginPath();
    c.moveTo(p.x + n.x * w * 0.9, p.y + n.y * w * 0.9);
    c.quadraticCurveTo(p.x - n.x * w * 0.1 + (centers[i + 1].x - p.x) * 0.9, p.y - n.y * w * 0.1 + (centers[i + 1].y - p.y) * 0.9, p.x - n.x * w * 0.9, p.y - n.y * w * 0.9);
    c.strokeStyle = 'rgba(240,209,137,0.72)'; c.lineWidth = 2.1; c.stroke();
  }
  // 蛇首
  const end = centers[N]; const prev = centers[N - 4];
  const angle = Math.atan2(end.y - prev.y, end.x - prev.x);
  c.save();
  c.translate(end.x, end.y); c.rotate(angle);
  // 头后羽冠
  for (let i = 0; i < 5; i += 1) {
    const a = -2.5 + i * 0.36;
    const rx = Math.cos(a) * (34 + (i % 2) * 7); const ry = Math.sin(a) * (34 + (i % 2) * 7);
    c.beginPath(); c.moveTo(-6, -4); c.quadraticCurveTo(rx * 0.5 - 10, ry * 0.8 - 6, rx - 10, ry + 4); c.quadraticCurveTo(rx * 0.5, ry * 0.4 + 6, -2, 6); c.closePath();
    c.fillStyle = i % 2 ? '#e1ab4c' : '#4f9585'; c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.stroke();
  }
  // 上颌
  fillSmooth(c, [{ x: -12, y: -15 }, { x: 20, y: -20 }, { x: 56, y: -15 }, { x: 80, y: -4 }, { x: 87, y: 4 }, { x: 66, y: 9 }, { x: 42, y: 10 }, { x: 14, y: 12 }, { x: -10, y: 10 }], bodyColor, ink, 3);
  // 鼻梁纹
  c.beginPath(); c.moveTo(6, -10); c.quadraticCurveTo(34, -16, 62, -8); c.strokeStyle = 'rgba(240,209,137,0.8)'; c.lineWidth = 2.4; c.stroke();
  // 眼
  dot(c, 34, -5, 8.6, '#f8eccf', ink, 2.6); dot(c, 36, -5, 3.6, ink); dot(c, 32, -8, 1.8, '#fff');
  // 眉
  c.beginPath(); c.moveTo(18, -15); c.quadraticCurveTo(34, -19, 48, -12); c.strokeStyle = ink; c.lineWidth = 3; c.lineCap = 'round'; c.stroke();
  // 下颌
  fillSmooth(c, [{ x: 4, y: 12 }, { x: 40, y: 12 }, { x: 70, y: 14 }, { x: 82, y: 20 }, { x: 52, y: 26 }, { x: 14, y: 24 }], '#c9593f', ink, 2.8);
  // 尖牙
  for (const fx of [50, 62, 72]) { fillPts(c, [{ x: fx, y: 9 }, { x: fx + 6, y: 9 }, { x: fx + 2.5, y: 19 }], '#f8eccf', ink, 1.4); }
  // 分叉舌
  c.beginPath(); c.moveTo(86, 5); c.quadraticCurveTo(100, 3, 108, -4); c.moveTo(99, 3); c.quadraticCurveTo(108, 7, 114, 12);
  c.strokeStyle = '#c9593f'; c.lineWidth = 2.8; c.lineCap = 'round'; c.stroke();
  // 耳部玉饰
  dot(c, -2, 10, 7, '#e1ab4c', ink, 2); dot(c, -2, 10, 2.8, ink);
  c.restore();
}

// ---------- 远景合成 ----------

const TEMPLES = [
  { x: -1180, w: 230, h: 150, tiers: 6 },
  { x: -860, w: 270, h: 205, tiers: 7 },
  { x: -520, w: 185, h: 122, tiers: 5 },
  { x: -120, w: 335, h: 285, tiers: 8 },
  { x: 165, w: 150, h: 104, tiers: 5 },
  { x: 665, w: 250, h: 196, tiers: 7 },
  { x: 1110, w: 380, h: 332, tiers: 9 },
  { x: 1515, w: 190, h: 128, tiers: 6 },
  { x: 1805, w: 285, h: 218, tiers: 7 },
  { x: 2165, w: 220, h: 160, tiers: 6 },
];

const STELAE = [
  { x: -680, h: 92, tint: '#6ba1a9' }, { x: 420, h: 74, tint: '#7aa8a3' }, { x: 900, h: 66, tint: '#6ba1a9' },
  { x: 1330, h: 82, tint: '#7aa8a3' }, { x: 1680, h: 70, tint: '#6ba1a9' }, { x: 2010, h: 88, tint: '#7aa8a3' },
  { x: -1010, h: 70, tint: '#72a3a5' }, { x: 2370, h: 76, tint: '#72a3a5' },
];

function drawHills(c) {
  // 远山两重
  for (const [layer, base, amp, col, stroke] of [
    [0, 548, 26, 'rgba(156,182,166,0.9)', 'rgba(58,94,94,0.5)'],
    [1, 562, 16, 'rgba(96,148,144,0.92)', 'rgba(40,82,86,0.55)'],
  ]) {
    const pts = [];
    for (let x = FAR.x0; x <= FAR.x1; x += 40) {
      const y = base - amp * (0.5 + 0.5 * Math.sin(x * 0.0042 + layer * 1.7)) - amp * 0.4 * noise1(x * 0.013, 70 + layer * 9);
      pts.push({ x, y });
    }
    c.beginPath(); c.moveTo(FAR.x0, 600);
    for (const p of pts) c.lineTo(p.x, p.y);
    c.lineTo(FAR.x1, 600); c.closePath();
    c.fillStyle = col; c.fill();
    c.strokeStyle = stroke; c.lineWidth = 1.6; c.beginPath();
    for (let i = 0; i < pts.length; i += 1) { if (i === 0) c.moveTo(pts[i].x, pts[i].y); else c.lineTo(pts[i].x, pts[i].y); }
    c.stroke();
  }
}

/** 把整个远景（天空、日轮、星、云、山丘、神庙、石碑、羽蛇）画到当前 ctx 的远景坐标中。 */
export function paintMayaFarStrip(c) {
  c.save();
  drawSky(c);
  // 星点（避开日轮）
  const rnd = seededRandom('maya-stars-1200');
  for (let i = 0; i < 54; i += 1) {
    const x = FAR.x0 + rnd() * FAR.w; const y = 222 + rnd() * 210;
    if (Math.hypot(x - 285, y - 300) < 90 || Math.hypot(x - 1540, y - 300) < 70) continue;
    const s = 4 + rnd() * 5;
    drawStar(c, x, y, s, i % 3 === 0 ? MAYA.red : i % 3 === 1 ? MAYA.ochre : '#f8eccf');
    if (i % 4 === 0) { dot(c, x + 14, y + 12, 2.4, MAYA.ink); dot(c, x - 12, y - 8, 2.2, MAYA.ink); }
  }
  drawSun(c, 285, 300, 50);
  drawSun(c, 1540, 292, 34);
  // 卷云
  const clouds = [
    [-1240, 300, 210, 46, 1], [-880, 262, 160, 36, -1], [-470, 330, 190, 42, 1], [-60, 268, 150, 36, -1],
    [430, 330, 170, 38, 1], [760, 250, 150, 32, -1], [1180, 410, 200, 42, 1], [1380, 240, 130, 30, -1],
    [1760, 320, 190, 42, 1], [2130, 262, 160, 36, -1], [2330, 388, 170, 38, 1],
  ];
  for (let i = 0; i < clouds.length; i += 1) {
    const [x, y, w, h, flip] = clouds[i];
    const cols = i % 2 === 0 ? ['rgba(248,236,207,0.82)', 'rgba(178,51,39,0.72)', 'rgba(70,48,31,0.55)'] : ['rgba(119,183,197,0.52)', 'rgba(29,80,98,0.62)', 'rgba(29,60,70,0.5)'];
    drawCloudBand(c, x, y, w, h, flip, cols);
  }
  drawHills(c);
  // 神庙（先后不等，主次错落）
  for (let i = 0; i < TEMPLES.length; i += 1) {
    const t = TEMPLES[i];
    drawTemple(c, t.x, 560, t.w, t.h, t.tiers, i);
  }
  for (let i = 0; i < STELAE.length; i += 1) drawStela(c, STELAE[i].x, 560, STELAE[i].h, STELAE[i].tint);
  // 羽蛇：四段游走于天空中
  drawFeatheredSerpent(c, -1340, -660, 392, 26, 250, 0.4, { color: '#3a87a0' });
  drawFeatheredSerpent(c, -600, 86, 386, 30, 240, 1.7, { color: '#2f7e99' });
  drawFeatheredSerpent(c, 300, 812, 306, 30, 220, 3.4, { color: '#3a87a0' });
  drawFeatheredSerpent(c, 866, 1378, 342, 30, 235, 0.9, { color: '#2f7e99' });
  drawFeatheredSerpent(c, 1442, 1990, 372, 28, 245, 2.3, { color: '#3a87a0' });
  drawFeatheredSerpent(c, 2040, 2396, 330, 22, 220, 4.0, { color: '#2f7e99' });
  // 地平线薄雾：把下缘与前景纸面衔接
  const haze = c.createLinearGradient(0, 470, 0, FAR.y1);
  haze.addColorStop(0, 'rgba(232,210,162,0)');
  haze.addColorStop(0.75, 'rgba(232,210,162,0.5)');
  haze.addColorStop(1, 'rgba(232,210,162,0.96)');
  c.fillStyle = haze; c.fillRect(FAR.x0, 470, FAR.w, FAR.y1 - 470 + 8);
  c.restore();
}
