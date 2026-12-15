/**
 * 4 · 唐代白描（约 750，“吴带当风”）
 * 泛古黄熟宣绢本 · 淡墨重檐殿宇与祥云 · 垂柳长飘带 · 纯墨线白描鹈鹕与车。
 * bar2（本地 2.0）：满壁风动——飘带与卷云墨韵陡然翻飞，右侧题跋落墨、钤“吴带当风”朱印。
 */
import * as ink from "../kit/ink.js";
import {
  drawText, withAlpha, traceSmooth, seededRandom, clamp, lerp, smoothstep,
  window01, easeOutCubic, easeOutBack, pulse, TAU, getCached,
} from "../kit/index.js";
import {
  computePose, spokeSegments, bodyPath, wingPath, tailPath, headPath, pouchPath,
  upperBillPath, lowerBillPath, featherPath,
} from "../rig/index.js";
import { dense, ribbon, ribbonEdges, inkCurl, spiralPts, VIEW_L, VIEW_R, VIEW_W } from "./s04_tang_kit.js";

// 远景宽幅出血（覆盖卷轴边界进出场时的极端偏移）。
const FAR_L = -1030, FAR_R = 2150, FAR_W = FAR_R - FAR_L;
const PARALLAX = 0.38; // 远景屏幕速度 ≈ 0.38 × SCROLL_SPEED

const INK = "#2a2017";
const INK_MID = "#4d3c2a";
const INK_SOFT = "#6f5c42";
const INK_PALE = "#958266";
const PAPER = "#f4ead0";
const PAPER_HI = "#fbf4e0";
const CINNABAR = "#a63a2a";

/* ============================== 远景：绢本 · 远山 · 殿宇 · 祥云 · 垂柳 ============================== */

function roofShape(g, cx, topY, topHalf, eaveY, eaveHalf, lift) {
  const h = eaveY - topY;
  g.beginPath();
  g.moveTo(cx - topHalf, topY);
  g.quadraticCurveTo(cx - topHalf - (eaveHalf - topHalf) * 0.42, topY + h * 0.58, cx - eaveHalf, eaveY);
  g.quadraticCurveTo(cx - eaveHalf - 18, eaveY - 1, cx - eaveHalf - 26, eaveY - lift);
  g.quadraticCurveTo(cx - eaveHalf * 0.55, eaveY + h * 0.10, cx, eaveY + h * 0.13);
  g.quadraticCurveTo(cx + eaveHalf * 0.55, eaveY + h * 0.10, cx + eaveHalf + 26, eaveY - lift);
  g.quadraticCurveTo(cx + eaveHalf + 18, eaveY - 1, cx + eaveHalf, eaveY);
  g.quadraticCurveTo(cx + topHalf + (eaveHalf - topHalf) * 0.42, topY + h * 0.58, cx + topHalf, topY);
  g.closePath();
}

function drawRoof(g, cx, topY, topHalf, eaveY, eaveHalf, lift, opt = {}) {
  const { alpha = 0.5, seed = 1 } = opt;
  const h = eaveY - topY;
  g.save();
  roofShape(g, cx, topY, topHalf, eaveY, eaveHalf, lift);
  const gr = g.createLinearGradient(0, topY, 0, eaveY + lift);
  gr.addColorStop(0, withAlpha("#7d6b53", alpha * 0.60));
  gr.addColorStop(0.7, withAlpha("#a08b6d", alpha * 0.38));
  gr.addColorStop(1, withAlpha("#c0aa88", alpha * 0.30));
  g.fillStyle = gr; g.fill();
  // 瓦垄：自屋脊向檐口辐射的弧线
  g.save(); roofShape(g, cx, topY, topHalf, eaveY, eaveHalf, lift); g.clip();
  const N = Math.max(8, Math.round(eaveHalf / 8.5));
  g.strokeStyle = withAlpha(INK_SOFT, alpha * 0.78); g.lineWidth = 1.05; g.lineCap = "round";
  for (let i = 0; i <= N; i++) {
    const u = (i / N) * 2 - 1;
    const tx = cx + u * topHalf, bx = cx + u * (eaveHalf + 12);
    const sag = h * 0.12 * (1 - u * u);
    g.beginPath(); g.moveTo(tx, topY + 2);
    g.quadraticCurveTo(lerp(tx, bx, 0.45) + u * 15, topY + h * 0.55, bx, eaveY + sag);
    g.stroke();
  }
  g.restore();
  roofShape(g, cx, topY, topHalf, eaveY, eaveHalf, lift);
  g.strokeStyle = withAlpha(INK_SOFT, alpha + 0.14); g.lineWidth = 2.2; g.lineJoin = "round"; g.stroke();
  // 檐口重线：两端起翘
  const eavePts = [[cx - eaveHalf - 26, eaveY - lift], [cx - eaveHalf, eaveY], [cx - eaveHalf * 0.55, eaveY + h * 0.088], [cx, eaveY + h * 0.115], [cx + eaveHalf * 0.55, eaveY + h * 0.088], [cx + eaveHalf, eaveY], [cx + eaveHalf + 26, eaveY - lift]];
  ink.inkStroke(g, eavePts, { color: INK_SOFT, width: 3.4, alpha: alpha + 0.22, seed: seed + 7, wobble: 0.7, taper: true, step: 5, passes: 1, pressure: (u) => 0.62 + 0.55 * Math.sin(u * Math.PI) });
  // 屋脊与鸱吻
  g.strokeStyle = withAlpha(INK_SOFT, alpha + 0.25); g.lineWidth = 3.6; g.lineCap = "round";
  g.beginPath(); g.moveTo(cx - topHalf - 4, topY + 1); g.lineTo(cx + topHalf + 4, topY + 1); g.stroke();
  inkCurl(g, cx - topHalf - 3, topY - 3, 7.5, -0.7, 1, 0.85, { color: INK_SOFT, width: 3.0, alpha: alpha + 0.16, seed: seed + 3 });
  inkCurl(g, cx + topHalf + 3, topY - 3, 7.5, Math.PI + 0.7, -1, 0.85, { color: INK_SOFT, width: 3.0, alpha: alpha + 0.16, seed: seed + 4 });
  g.fillStyle = withAlpha(INK_SOFT, alpha + 0.12);
  g.beginPath(); g.ellipse(cx, topY - 6, 3.0, 5.2, 0, 0, TAU); g.fill();
  // 檐下斗栱
  g.strokeStyle = withAlpha(INK_SOFT, alpha * 1.05); g.lineWidth = 1.25;
  const nb = Math.max(6, Math.round(eaveHalf / 12));
  for (let i = 1; i < nb; i++) {
    const u = (i / nb) * 2 - 1;
    const x = cx + u * eaveHalf * 0.93;
    const y = eaveY + h * 0.115 * (1 - u * u) + 2;
    g.beginPath(); g.moveTo(x - 3, y + 5); g.lineTo(x + 3, y + 5); g.moveTo(x, y + 1); g.lineTo(x, y + 9); g.stroke();
  }
  g.restore();
}

function drawHallBody(g, cx, yTop, yBot, width, bays, alpha, seed) {
  const half = width / 2;
  const xL = cx - half, xR = cx + half;
  g.save();
  const bodyH = yBot - yTop;
  g.fillStyle = withAlpha("#8f7c60", alpha * 0.22);
  g.fillRect(xL, yTop + 4, width, bodyH - 4);
  g.strokeStyle = withAlpha(INK_SOFT, alpha + 0.14); g.lineWidth = 3.0;
  g.beginPath(); g.moveTo(xL - 5, yTop + 5); g.lineTo(xR + 5, yTop + 5); g.moveTo(xL - 3, yTop + 12); g.lineTo(xR + 3, yTop + 12); g.stroke();
  const bayW = width / bays;
  for (let i = 0; i <= bays; i++) {
    const x = xL + i * bayW;
    g.lineWidth = 3.6; g.strokeStyle = withAlpha(INK_SOFT, alpha + 0.18);
    g.beginPath(); g.moveTo(x, yTop + 4); g.lineTo(x, yBot - 2); g.stroke();
    g.lineWidth = 1.0; g.strokeStyle = withAlpha(INK_SOFT, alpha + 0.02);
    g.beginPath(); g.moveTo(x - 3.2, yTop + 14); g.lineTo(x - 3.2, yBot - 2); g.stroke();
  }
  for (let i = 0; i < bays; i++) {
    const x0 = xL + i * bayW + 6, x1 = xL + (i + 1) * bayW - 6;
    const midY = yTop + bodyH * 0.45;
    g.lineWidth = 1.15; g.strokeStyle = withAlpha(INK_SOFT, alpha + 0.02);
    g.strokeRect(x0, yTop + 18, x1 - x0, bodyH - 24);
    g.beginPath(); g.moveTo(x0, midY); g.lineTo(x1, midY); g.stroke();
    const cols = Math.max(3, Math.round((x1 - x0) / 7));
    for (let k = 1; k < cols; k++) {
      const xx = x0 + (k / cols) * (x1 - x0);
      g.beginPath(); g.moveTo(xx, yTop + 20); g.lineTo(xx, midY - 1); g.stroke();
    }
    g.beginPath(); g.moveTo(x0, (yTop + 18 + midY) / 2); g.lineTo(x1, (yTop + 18 + midY) / 2); g.stroke();
    g.beginPath(); g.moveTo(x0 + 3.5, midY + 5); g.lineTo(x1 - 3.5, midY + 5); g.lineTo(x1 - 3.5, yBot - 8); g.lineTo(x0 + 3.5, yBot - 8); g.closePath(); g.stroke();
  }
  g.restore();
}

function drawTangHall(g, cx, platformY, width, opts = {}) {
  const { alpha = 0.52, bodyH = 64, seed = 1 } = opts;
  const col = INK_SOFT;
  g.save();
  const halfP = width * 0.60;
  // 台基
  g.fillStyle = withAlpha("#9a8768", alpha * 0.32);
  g.fillRect(cx - halfP, platformY, halfP * 2, 26);
  g.strokeStyle = withAlpha(col, alpha + 0.16); g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(cx - halfP - 8, platformY); g.lineTo(cx + halfP + 8, platformY); g.moveTo(cx - halfP, platformY + 26); g.lineTo(cx + halfP, platformY + 26); g.moveTo(cx - halfP, platformY + 12); g.lineTo(cx + halfP, platformY + 12); g.stroke();
  // 望柱栏杆
  for (let i = 0; i <= 18; i++) {
    const x = cx - halfP + (i / 18) * halfP * 2;
    if (Math.abs(x - cx) < 46) continue;
    g.beginPath(); g.moveTo(x, platformY); g.lineTo(x, platformY - 12); g.stroke();
  }
  g.beginPath(); g.moveTo(cx - halfP, platformY - 9); g.lineTo(cx - 46, platformY - 9); g.moveTo(cx + 46, platformY - 9); g.lineTo(cx + halfP, platformY - 9); g.stroke();
  // 踏跺
  g.lineWidth = 1.5;
  for (let k = 0; k <= 6; k++) {
    const u = k / 6;
    g.beginPath(); g.moveTo(cx - 40 - u * 24, platformY + 3 + u * 54); g.lineTo(cx + 40 + u * 24, platformY + 3 + u * 54); g.stroke();
  }
  g.beginPath(); g.moveTo(cx - 40, platformY); g.lineTo(cx - 64, platformY + 60); g.moveTo(cx + 40, platformY); g.lineTo(cx + 64, platformY + 60); g.stroke();
  // 下层殿身 + 腰檐
  const bodyTop = platformY - bodyH;
  drawHallBody(g, cx, bodyTop, platformY, width * 0.80, 6, alpha, seed);
  const lowerTop = bodyTop - bodyH * 0.78;
  drawRoof(g, cx, lowerTop, width * 0.30, bodyTop + 5, width * 0.575, 20, { alpha, seed: seed + 1 });
  // 上层殿身 + 歇山顶
  const body2Top = lowerTop - bodyH * 0.64;
  drawHallBody(g, cx, body2Top, lowerTop + 6, width * 0.54, 5, alpha, seed + 50);
  drawRoof(g, cx, body2Top - bodyH * 1.42, width * 0.205, body2Top + 5, width * 0.56, 27, { alpha: alpha + 0.02, seed: seed + 2 });
  g.restore();
}

function drawTangPavilion(g, cx, baseY, width, roofH, alpha = 0.46, seed = 5) {
  g.save();
  const col = INK_SOFT;
  g.strokeStyle = withAlpha(col, alpha + 0.18); g.lineWidth = 2.4;
  g.beginPath(); g.moveTo(cx - width * 0.52, baseY); g.lineTo(cx + width * 0.52, baseY); g.stroke();
  g.fillStyle = withAlpha("#9a8768", alpha * 0.25);
  g.fillRect(cx - width * 0.48, baseY, width * 0.96, 12);
  const bodyH = roofH * 0.72;
  drawHallBody(g, cx, baseY - bodyH, baseY, width * 0.56, 3, alpha, seed);
  drawRoof(g, cx, baseY - bodyH - roofH, width * 0.07, baseY - bodyH + 4, width * 0.60, 17, { alpha, seed });
  g.restore();
}

function drawTangCloud(g, cx, cy, s, opts = {}) {
  const { color = "#857359", alpha = 0.42, wash = 0.16, seed = 1, width = 3.2 } = opts;
  if (wash > 0) {
    ink.inkBlob(g, cx + s * 0.18, cy + s * 0.16, s * 1.55, s * 0.55, { color, alpha: alpha * wash, seed: seed + 9, layers: 2, soft: 0.9, points: 14, wobble: 0.18 });
  }
  inkCurl(g, cx, cy, s * 0.62, 2.5, -1, 1.25, { color, width, alpha: alpha, seed: seed + 1 });
  inkCurl(g, cx - s * 0.72, cy + s * 0.24, s * 0.40, 2.2, 1, 1.15, { color, width: width * 0.9, alpha: alpha * 0.92, seed: seed + 2 });
  inkCurl(g, cx + s * 0.70, cy + s * 0.22, s * 0.45, 0.6, -1, 1.2, { color, width: width * 0.92, alpha: alpha * 0.94, seed: seed + 3 });
  ink.inkStroke(g, [[cx - s * 1.2, cy + s * 0.42], [cx - s * 0.3, cy + s * 0.56], [cx + s * 0.7, cy + s * 0.46], [cx + s * 1.5, cy + s * 0.50], [cx + s * 2.1, cy + s * 0.32]], { color, width: width * 0.82, alpha: alpha * 0.85, seed: seed + 4, wobble: 0.8, taper: true, step: 5, passes: 1 });
  ink.inkStroke(g, [[cx + s * 0.3, cy + s * 0.60], [cx + s * 0.95, cy + s * 0.62], [cx + s * 1.55, cy + s * 0.70], [cx + s * 2.0, cy + s * 0.58]], { color, width: width * 0.62, alpha: alpha * 0.65, seed: seed + 5, wobble: 0.8, taper: true, step: 5, passes: 1 });
}

function drawTangWillow(g, x0, y0, h, lean, seed, opts = {}) {
  const { dir = 1, leafAlpha = 0.62, alpha = 0.82, color = "#3a2e22" } = opts;
  const rng = seededRandom(seed);
  const guide = [[x0, y0], [x0 + lean * 0.18 + 10 * dir, y0 - h * 0.30], [x0 + lean * 0.55 - 8 * dir, y0 - h * 0.62], [x0 + lean, y0 - h * 0.86]];
  ink.inkStroke(g, guide, { color, width: 18, alpha: alpha, seed: seed + 1, wobble: 2.2, taper: false, step: 6, passes: 2, pressure: (u) => 0.36 + 0.64 * Math.pow(1 - u, 0.55) });
  const D = dense(guide, 10);
  // 树皮纹
  for (let i = 0; i < 30; i++) {
    const si = Math.floor(rng() * (D.length - 8));
    if (si < 3) continue;
    const p = D[si], wScale = 0.42 + 0.58 * (1 - si / D.length);
    const bx = p[0] + (rng() - 0.5) * 15 * wScale, by = p[1] + (rng() - 0.5) * 8;
    const len = 8 + rng() * 16;
    g.strokeStyle = withAlpha(color, alpha * 0.5); g.lineWidth = 1.1 + rng() * 1.3; g.lineCap = "round";
    g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + (rng() - 0.5) * 6, by + len * 0.5, bx + (rng() - 0.5) * 9, by + len); g.stroke();
  }
  // 垂枝
  const nB = 8;
  for (let b = 0; b < nB; b++) {
    const u = 0.56 + 0.44 * (b / (nB - 1));
    const si = Math.min(D.length - 1, Math.floor(u * (D.length - 1)));
    const sx = D[si][0], sy = D[si][1];
    const reach = dir * h * (0.20 + rng() * 0.30);
    const up = h * (0.06 + rng() * 0.09);
    const drop = h * (0.29 + rng() * 0.34);
    const peak = { x: sx + reach * 0.82, y: sy - up };
    const end = { x: sx + reach * 1.04, y: sy - up + drop };
    const bg = [[sx, sy], [sx + reach * 0.40, sy - up * 0.85], [peak.x, peak.y], [end.x - reach * 0.03, peak.y + drop * 0.38], [end.x, end.y]];
    ink.inkStroke(g, bg, { color, width: 3.6, alpha: alpha * 0.62, seed: seed + 20 + b, wobble: 2.0, taper: true, step: 5, passes: 1, pressure: (v) => 0.45 + 0.55 * (1 - v) });
    const Dg = dense(bg, 5);
    const s0 = Math.floor(Dg.length * 0.35);
    for (let i = s0; i < Dg.length; i++) {
      const p = Dg[i];
      const nLeaf = rng() < 0.5 ? 2 : 1;
      for (let k = 0; k < nLeaf; k++) {
        if (rng() < 0.12) continue;
        const len = 9 + rng() * 13;
        const ang = (rng() - 0.38) * 0.95;
        const ex = p[0] + Math.sin(ang) * len + (rng() - 0.5) * 5;
        const ey = p[1] + Math.cos(ang) * len;
        const mx = (p[0] + ex) / 2 + (rng() - 0.5) * 3;
        const my = (p[1] + ey) / 2;
        ink.inkStroke(g, [[p[0], p[1]], [mx, my], [ex, ey]], { color, width: 2.4 + rng() * 1.7, alpha: leafAlpha * (0.5 + rng() * 0.5), seed: seed + 300 + i * 7 + b * 131 + k, wobble: 0.4, taper: true, step: 4, passes: 1 });
      }
    }
  }
  // 树冠淡染
  ink.inkBlob(g, x0 + lean * 0.9, y0 - h * 0.78, h * 0.34, h * 0.16, { color: "#6c735a", alpha: 0.085, seed: seed + 5, layers: 2, soft: 0.95, points: 14 });
}

function drawTangFarMountains(g) {
  // 远山主脊：原 1778 宽山形保留，两侧按同笔意延续到宽幅远景边缘。
  const range = [[FAR_L, 448], [-960, 430], [-880, 446], [-800, 412], [-720, 434], [-640, 400], [-570, 424], [-490, 432], [-430, 462], [VIEW_L, 478], [-342, 438], [-262, 452], [-190, 408], [-118, 432], [-40, 398], [32, 420], [104, 406], [192, 436], [272, 426], [360, 444], [452, 452], [562, 446], [662, 458], [762, 436], [852, 448], [952, 424], [1042, 398], [1112, 416], [1192, 378], [1272, 404], [1332, 394], [VIEW_R, 416], [1440, 430], [1520, 398], [1600, 420], [1680, 386], [1760, 410], [1850, 392], [1930, 424], [2010, 406], [2090, 428], [FAR_R, 414]];
  g.save();
  g.beginPath(); g.moveTo(range[0][0], range[0][1]);
  for (let i = 1; i < range.length; i++) g.lineTo(range[i][0], range[i][1]);
  g.lineTo(FAR_R, 680); g.lineTo(FAR_L, 680); g.closePath();
  const gr = g.createLinearGradient(0, 378, 0, 640);
  gr.addColorStop(0, "rgba(122,106,82,0.30)");
  gr.addColorStop(0.55, "rgba(138,121,94,0.16)");
  gr.addColorStop(1, "rgba(160,140,110,0)");
  g.fillStyle = gr; g.fill();
  g.restore();
  ink.inkStroke(g, range, { color: "#7c6a50", width: 2.6, alpha: 0.30, seed: 88, wobble: 1.2, taper: false, step: 8, passes: 1 });
  // 稍近的土坡
  const near = [[FAR_L, 540], [-940, 524], [-860, 538], [-780, 506], [-700, 524], [-620, 500], [-540, 520], [-460, 506], [VIEW_L, 548], [-300, 512], [-220, 526], [-130, 488], [-40, 508], [60, 494], [170, 516], [290, 504], [420, 530], [560, 522], [700, 540], [820, 520], [940, 504], [1060, 524], [1180, 496], [1290, 514], [VIEW_R, 500], [1450, 514], [1530, 498], [1620, 518], [1700, 500], [1800, 522], [1880, 506], [1980, 524], [2060, 500], [FAR_R, 518]];
  g.save();
  g.beginPath(); g.moveTo(near[0][0], near[0][1]);
  for (let i = 1; i < near.length; i++) g.lineTo(near[i][0], near[i][1]);
  g.lineTo(FAR_R, 700); g.lineTo(FAR_L, 700); g.closePath();
  const gr2 = g.createLinearGradient(0, 490, 0, 700);
  gr2.addColorStop(0, "rgba(120,104,80,0.22)");
  gr2.addColorStop(0.5, "rgba(140,122,95,0.12)");
  gr2.addColorStop(1, "rgba(160,140,110,0)");
  g.fillStyle = gr2; g.fill();
  g.restore();
  ink.inkStroke(g, near, { color: "#7a684e", width: 2.2, alpha: 0.26, seed: 89, wobble: 1.0, taper: false, step: 8, passes: 1 });
}

function drawTangCrane(g, x, y, s, rot, alpha) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  g.strokeStyle = withAlpha(INK_SOFT, alpha); g.lineWidth = 2.3; g.lineCap = "round";
  g.beginPath(); g.moveTo(-30, -4); g.quadraticCurveTo(-14, -16, 0, -2); g.quadraticCurveTo(14, -16, 32, -6); g.stroke();
  g.beginPath(); g.ellipse(0, 1, 9, 3.6, 0, 0, TAU); g.fillStyle = withAlpha(INK_SOFT, alpha); g.fill();
  g.beginPath(); g.moveTo(8, 0); g.lineTo(23, -4); g.stroke();
  g.beginPath(); g.moveTo(-8, 2); g.lineTo(-24, 6); g.stroke();
  g.restore();
}

function drawTangPineRow(g, x0, n) {
  for (let i = 0; i < n; i++) {
    const x = x0 + i * 48 + (i % 3) * 10;
    const y = 560 + (i % 4) * 8;
    const s = 0.65 + (i % 3) * 0.2;
    g.save(); g.strokeStyle = withAlpha(INK_SOFT, 0.42); g.fillStyle = withAlpha("#5f5a48", 0.32); g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(x, y + 32 * s); g.lineTo(x + 2, y); g.stroke();
    for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse(x + 2, y - k * 10 * s, (24 - k * 5) * s, 10 * s, 0, 0, TAU); g.fill(); }
    g.restore();
  }
}

// 远景宽幅层：绢本底纹、远山、日轮、祥云、重檐殿宇、苍松、云气与仙鹤（慢速视差）。
function buildTangFar(g) {
  g.save(); g.translate(-FAR_L, 0);
  // 1) 绢本熟宣：经线纬线 + 茶色陈年晕染
  ink.xuanPaper(g, FAR_L, 0, FAR_W, 1000, {
    tone: "#ede0c2", shade: "#dcc9a5", fiber: "#9c8863", seed: 404,
    grain: 0.6, silk: true, vignette: 0, mottle: 0.58,
  });
  ink.inkBlob(g, 190, 840, 380, 160, { color: "#b79962", alpha: 0.14, seed: 11, layers: 3, soft: 0.95 });
  ink.inkBlob(g, 1080, 150, 400, 230, { color: "#c1a26c", alpha: 0.10, seed: 12, layers: 3, soft: 0.95 });
  ink.inkBlob(g, -150, 310, 290, 280, { color: "#b09466", alpha: 0.10, seed: 13, layers: 2, soft: 0.95 });
  ink.inkBlob(g, 520, 960, 520, 130, { color: "#a98f60", alpha: 0.12, seed: 14, layers: 2, soft: 0.95 });
  // 两侧出血区的同色陈年晕染
  ink.inkBlob(g, -620, 860, 360, 150, { color: "#b79962", alpha: 0.13, seed: 15, layers: 2, soft: 0.95 });
  ink.inkBlob(g, -860, 230, 320, 250, { color: "#b09466", alpha: 0.10, seed: 16, layers: 2, soft: 0.95 });
  ink.inkBlob(g, 1620, 850, 400, 160, { color: "#b79962", alpha: 0.12, seed: 17, layers: 2, soft: 0.95 });
  ink.inkBlob(g, 1900, 200, 330, 240, { color: "#c1a26c", alpha: 0.10, seed: 18, layers: 2, soft: 0.95 });
  ink.inkBlob(g, 1540, 380, 280, 180, { color: "#b09466", alpha: 0.08, seed: 19, layers: 2, soft: 0.95 });
  // 丝绢细纹（经线轻压）
  g.save();
  g.strokeStyle = "rgba(120,95,58,0.05)"; g.lineWidth = 1;
  for (let x = FAR_L; x < FAR_R; x += 24) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, 1000); g.stroke(); }
  g.restore();

  // 2) 远山 + 日轮
  drawTangFarMountains(g);
  g.save();
  g.beginPath(); g.arc(1084, 148, 44, 0, TAU);
  g.fillStyle = "rgba(248,239,217,0.55)"; g.fill();
  g.strokeStyle = withAlpha(INK_SOFT, 0.35); g.lineWidth = 2.4; g.stroke();
  g.beginPath(); g.arc(1084, 148, 53, 0, TAU); g.strokeStyle = withAlpha(INK_SOFT, 0.16); g.lineWidth = 1.2; g.stroke();
  g.restore();

  // 3) 淡墨祥云（原版 + 两侧出血）
  drawTangCloud(g, 720, 158, 38, { alpha: 0.36, seed: 21 });
  drawTangCloud(g, 1000, 246, 34, { alpha: 0.32, seed: 22 });
  drawTangCloud(g, 1178, 310, 30, { alpha: 0.30, seed: 23 });
  drawTangCloud(g, -140, 210, 38, { alpha: 0.34, seed: 24 });
  drawTangCloud(g, -280, 356, 28, { alpha: 0.28, seed: 25 });
  drawTangCloud(g, 848, 408, 24, { alpha: 0.30, seed: 26 });
  drawTangCloud(g, 346, 208, 24, { alpha: 0.30, seed: 27 });
  drawTangCloud(g, -520, 190, 34, { alpha: 0.32, seed: 28 });
  drawTangCloud(g, -640, 318, 28, { alpha: 0.27, seed: 30 });
  drawTangCloud(g, -780, 214, 36, { alpha: 0.30, seed: 32 });
  drawTangCloud(g, -900, 380, 26, { alpha: 0.26, seed: 34 });
  drawTangCloud(g, -460, 396, 24, { alpha: 0.28, seed: 36 });
  drawTangCloud(g, 1500, 184, 34, { alpha: 0.32, seed: 38 });
  drawTangCloud(g, 1670, 300, 30, { alpha: 0.30, seed: 40 });
  drawTangCloud(g, 1850, 220, 36, { alpha: 0.30, seed: 42 });
  drawTangCloud(g, 1980, 392, 26, { alpha: 0.26, seed: 44 });
  drawTangCloud(g, 1560, 412, 24, { alpha: 0.28, seed: 46 });
  drawTangCloud(g, 1750, 116, 28, { alpha: 0.28, seed: 48 });

  // 4) 盛唐重檐殿宇（淡墨虚勾）
  drawTangPavilion(g, -128, 532, 168, 100, 0.44, 41);
  drawTangHall(g, 238, 520, 368, { alpha: 0.54, bodyH: 64, seed: 43 });
  drawTangPavilion(g, 626, 548, 122, 84, 0.44, 45);
  // 出血区的殿宇群
  drawTangHall(g, -820, 528, 320, { alpha: 0.50, bodyH: 62, seed: 47 });
  drawTangPavilion(g, -560, 540, 160, 96, 0.44, 49);
  drawTangPavilion(g, -968, 548, 112, 78, 0.40, 51);
  drawTangHall(g, 1620, 524, 360, { alpha: 0.52, bodyH: 64, seed: 53 });
  drawTangPavilion(g, 1880, 542, 130, 88, 0.44, 55);
  drawTangPavilion(g, 1460, 546, 110, 76, 0.40, 57);
  drawTangPavilion(g, 2072, 548, 120, 80, 0.38, 59);
  // 连廊屋顶
  g.save();
  g.strokeStyle = withAlpha(INK_SOFT, 0.42); g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(462, 500); g.lineTo(548, 486); g.lineTo(562, 506); g.stroke();
  for (let i = 0; i < 7; i++) { const x = 470 + i * 12; g.beginPath(); g.moveTo(x, 499 - i * 1.8); g.lineTo(x + 6, 508); g.stroke(); }
  g.restore();
  // 殿宇基座下的苍松与云气遮根
  drawTangPineRow(g, -60, 16);
  drawTangPineRow(g, -1000, 12);
  drawTangPineRow(g, 1490, 15);
  ink.inkMist(g, FAR_L, 520, FAR_W, 170, { color: "#efe3c8", alpha: 0.62, seed: 71, bands: 4 });
  // 仙鹤
  drawTangCrane(g, 772, 188, 0.9, -0.18, 0.55);
  drawTangCrane(g, 818, 218, 0.72, -0.06, 0.48);
  drawTangCrane(g, 742, 226, 0.55, -0.22, 0.40);
  drawTangCrane(g, -600, 186, 0.82, -0.16, 0.5);
  drawTangCrane(g, -650, 224, 0.62, -0.06, 0.42);
  drawTangCrane(g, -552, 238, 0.5, -0.2, 0.36);
  drawTangCrane(g, 1738, 186, 0.84, -0.14, 0.5);
  drawTangCrane(g, 1790, 220, 0.64, -0.05, 0.42);
  drawTangCrane(g, 1678, 232, 0.52, -0.2, 0.36);
  g.restore();
}

// 中景叠层：垂柳、游丝描坡石路纹、坡石与草点（1.0× 世界坐标）。
function buildTangMid(g) {
  g.save(); g.translate(-VIEW_L, 0);
  // 5) 垂柳（左近、右远、左远）
  drawTangWillow(g, -300, 840, 500, 70, 301, { dir: 1, leafAlpha: 0.5, alpha: 0.68 });
  drawTangWillow(g, 1112, 838, 540, -40, 302, { dir: -1, leafAlpha: 0.64, alpha: 0.84 });
  drawTangWillow(g, 26, 800, 470, 130, 303, { dir: 1, leafAlpha: 0.66, alpha: 0.86 });
  // 左柳与右柳各伸出一枝稍近的淡枝
  drawTangWillow(g, 1256, 852, 300, -30, 304, { dir: -1, leafAlpha: 0.5, alpha: 0.62 });

  // 6) 路面：淡墨晕染 + 游丝描坡石线
  const gr = g.createLinearGradient(0, 790, 0, 1000);
  gr.addColorStop(0, "rgba(166,140,96,0)"); gr.addColorStop(0.32, "rgba(166,140,96,0.20)"); gr.addColorStop(1, "rgba(128,104,68,0.34)");
  g.fillStyle = gr; g.fillRect(VIEW_L, 790, VIEW_W, 210);
  ink.inkBlob(g, 300, 920, 430, 80, { color: "#9a8258", alpha: 0.16, seed: 31, layers: 2, soft: 0.95 });
  ink.inkBlob(g, 880, 940, 500, 75, { color: "#9a8258", alpha: 0.14, seed: 32, layers: 2, soft: 0.95 });
  // 主坡线（穿过双轮接地 y≈842）
  const ground1 = [];
  for (let i = 0; i <= 90; i++) {
    const x = VIEW_L + (i / 90) * VIEW_W;
    const y = 843 + 5.5 * Math.sin(x * 0.006 + 0.4) + 2.6 * Math.sin(x * 0.017 + 1.7) - 0.0012 * Math.pow(x - 500, 2) * 0;
    ground1.push([x, y]);
  }
  ink.inkStroke(g, ground1, { color: INK_MID, width: 3.2, alpha: 0.62, seed: 41, wobble: 0.5, taper: false, step: 8, passes: 2, pressure: (u) => 0.62 + 0.42 * Math.sin(u * 44 + 0.5) });
  // 游丝坡石线（层层流转）
  const waveLines = [
    { y: 866, amp: 7, f: 0.0052, ph: 0.8, w: 2.4, a: 0.48, seed: 42 },
    { y: 888, amp: 9, f: 0.0043, ph: 2.3, w: 2.8, a: 0.42, seed: 43 },
    { y: 913, amp: 10, f: 0.0038, ph: 4.1, w: 3.0, a: 0.36, seed: 44 },
    { y: 944, amp: 11, f: 0.0033, ph: 1.3, w: 3.2, a: 0.30, seed: 45 },
    { y: 974, amp: 10, f: 0.0030, ph: 3.4, w: 3.0, a: 0.26, seed: 46 },
  ];
  for (const wl of waveLines) {
    const pts = [];
    for (let i = 0; i <= 70; i++) {
      const x = VIEW_L + (i / 70) * VIEW_W;
      pts.push([x, wl.y + wl.amp * Math.sin(x * wl.f + wl.ph) + 3.4 * Math.sin(x * wl.f * 2.7 + wl.ph * 1.7)]);
    }
    ink.inkStroke(g, pts, { color: INK_SOFT, width: wl.w, alpha: wl.a, seed: wl.seed, wobble: 0.9, taper: false, step: 8, passes: 1, pressure: (u) => 0.5 + 0.5 * Math.sin(u * 40 + wl.ph) });
  }
  // 轮下淡墨投影
  ink.inkStroke(g, [[296, 848], [354, 852], [414, 848]], { color: "#4a3a28", width: 8, alpha: 0.16, seed: 51, wobble: 1.2, taper: true, dry: 0.7, step: 4, passes: 1 });
  ink.inkStroke(g, [[592, 848], [650, 852], [710, 848]], { color: "#4a3a28", width: 8, alpha: 0.16, seed: 52, wobble: 1.2, taper: true, dry: 0.7, step: 4, passes: 1 });
  // 坡石：左前、右前、右中、左远
  drawTangRock(g, -70, 926, 170, 78, 61, 0.62);
  drawTangRock(g, 96, 916, 118, 62, 62, 0.58);
  drawTangRock(g, 36, 952, 96, 42, 63, 0.5);
  drawTangRock(g, 1092, 902, 160, 86, 64, 0.6);
  drawTangRock(g, 1252, 930, 170, 62, 65, 0.52);
  drawTangRock(g, 978, 922, 92, 48, 66, 0.5);
  drawTangRock(g, 226, 902, 44, 26, 67, 0.44);
  drawTangRock(g, 826, 916, 52, 28, 68, 0.42);
  // 草点与苔点
  drawTangGrass(g, 180, 908, 66, 660, 0.66);
  drawTangGrass(g, 30, 900, 50, 661, 0.56);
  drawTangGrass(g, 310, 894, 42, 662, 0.55);
  drawTangGrass(g, 1038, 912, 58, 663, 0.62);
  drawTangGrass(g, 1350, 934, 64, 664, 0.55);
  drawTangGrass(g, 892, 902, 40, 665, 0.5);
  // 零散小石
  for (let i = 0; i < 24; i++) {
    const rng = seededRandom(700 + i);
    const x = VIEW_L + 30 + rng() * (VIEW_W - 60);
    const y = 858 + rng() * 130;
    if (x > 250 && x < 760 && y < 880) continue;
    const r = 2.5 + rng() * 5;
    g.save(); g.strokeStyle = withAlpha(INK_SOFT, 0.35 + rng() * 0.2); g.lineWidth = 1.6;
    g.beginPath(); g.ellipse(x, y, r * 1.5, r, (rng() - 0.5) * 0.6, 0, TAU); g.stroke(); g.restore();
  }
  g.restore();
}

// 屏幕空间暗角：复刻熟宣底纹自带的茶色暗角，不随远景/中景滚动。
function buildTangVignette(g) {
  g.save(); g.translate(-VIEW_L, 0);
  const vp = g.createRadialGradient(VIEW_W / 2, 500, 320, VIEW_W / 2, 500, 1188);
  vp.addColorStop(0, "rgba(80,55,25,0)"); vp.addColorStop(0.75, "rgba(80,55,25,0.075)"); vp.addColorStop(1, "rgba(60,38,15,0.30)");
  g.fillStyle = vp; g.fillRect(VIEW_L, 0, VIEW_W, 1000);
  g.restore();
}

function drawTangRock(g, cx, cy, w, h, seed, alpha = 1) {
  const rng = seededRandom(seed);
  // 嶙峋石形：上缘折跃，下缘沉入地面
  const base = [[-0.56, 0.34], [-0.54, 0.06], [-0.43, -0.16], [-0.34, -0.38], [-0.22, -0.28], [-0.1, -0.6], [0.04, -0.44], [0.2, -0.68], [0.33, -0.4], [0.46, -0.22], [0.56, 0.04], [0.56, 0.32], [0.36, 0.42], [0.04, 0.44], [-0.3, 0.42]];
  const pts = base.map(([ux, uy]) => [cx + ux * w * (0.9 + rng() * 0.2), cy + uy * h * (0.86 + rng() * 0.28)]);
  g.save();
  g.beginPath(); traceSmooth(g, pts, true, 0.32);
  const gr = g.createLinearGradient(cx - w * 0.1, cy - h * 0.7, cx + w * 0.3, cy + h * 0.45);
  gr.addColorStop(0, withAlpha("#dccba9", 0.78 * alpha)); gr.addColorStop(0.55, withAlpha("#bfa982", 0.7 * alpha)); gr.addColorStop(1, withAlpha("#8f7859", 0.72 * alpha));
  g.fillStyle = gr; g.fill();
  // 背光面淡墨
  g.save(); g.clip();
  const sg = g.createLinearGradient(cx, cy - h * 0.5, cx + w * 0.6, cy + h * 0.3);
  sg.addColorStop(0, "rgba(70,52,32,0)"); sg.addColorStop(1, withAlpha(INK_MID, 0.26 * alpha));
  g.fillStyle = sg; g.fillRect(cx - w * 0.6, cy - h * 0.8, w * 1.2, h * 1.4);
  g.restore();
  g.restore();
  // 勾线（顿挫折笔）
  const ridge = pts.slice(1, 11);
  ink.inkStroke(g, ridge, { color: INK_MID, width: 3.6, alpha: 0.84 * alpha, seed: seed + 1, wobble: 1.0, taper: true, step: 5, passes: 2, pressure: (u) => 0.55 + 0.5 * Math.pow(Math.abs(Math.sin(u * 11 + seed)), 0.8) });
  ink.inkStroke(g, pts.slice(10).concat([pts[0], pts[1]]), { color: INK_MID, width: 2.8, alpha: 0.66 * alpha, seed: seed + 2, wobble: 1.0, taper: true, step: 5, passes: 1 });
  // 皴法：披麻短皴 + 折带
  for (let i = 0; i < 16; i++) {
    const px = cx - w * 0.38 + rng() * w * 0.76;
    const py = cy - h * 0.42 + rng() * h * 0.64;
    const len = 9 + rng() * 18;
    const slant = (rng() - 0.35) * 0.8;
    ink.inkStroke(g, [[px, py], [px + slant * len * 0.5 + 4, py + len * 0.55], [px + slant * len + 3, py + len]], { color: INK_SOFT, width: 1.7 + rng() * 1.2, alpha: 0.42 * alpha, seed: seed + 30 + i, wobble: 0.5, taper: true, step: 4, passes: 1 });
  }
  // 石缝
  ink.inkStroke(g, [[cx + w * 0.06, cy - h * 0.42], [cx + w * 0.14, cy - h * 0.12], [cx + w * 0.06, cy + h * 0.22]], { color: INK_MID, width: 2.1, alpha: 0.5 * alpha, seed: seed + 3, wobble: 0.7, taper: true, step: 4, passes: 1 });
  // 苔点
  for (let i = 0; i < 11; i++) {
    const px = cx - w * 0.38 + rng() * w * 0.76;
    const py = cy - h * 0.6 + rng() * h * 0.25;
    g.fillStyle = withAlpha(INK, 0.55 * alpha);
    g.beginPath(); g.ellipse(px, py, 2.2 + rng() * 2.2, 1.4 + rng() * 1.2, rng() * 1.2, 0, TAU); g.fill();
  }
  // 草根小撇
  for (let i = 0; i < 5; i++) {
    const px = cx - w * 0.4 + rng() * w * 0.8, py = cy - h * 0.1 + rng() * h * 0.34;
    ink.inkStroke(g, [[px, py], [px + (rng() - 0.5) * 9, py - 7 - rng() * 7]], { color: INK_MID, width: 1.9, alpha: 0.55 * alpha, seed: seed + 70 + i, wobble: 0.3, taper: true, step: 3, passes: 1 });
  }
}

function drawTangGrass(g, x, y, size, seed, alpha = 0.6) {
  const rng = seededRandom(seed);
  for (let i = 0; i < 9; i++) {
    const bx = x + (rng() - 0.5) * size * 0.6;
    const h = size * (0.35 + rng() * 0.55);
    const bend = (rng() - 0.5) * size * 0.8;
    ink.inkStroke(g, [[bx, y], [bx + bend * 0.3, y - h * 0.55], [bx + bend, y - h]], { color: INK_MID, width: 2.2 + rng() * 1.0, alpha: alpha * (0.55 + rng() * 0.45), seed: seed + i * 13, wobble: 0.3, taper: true, step: 4, passes: 1 });
  }
}

const FAR_TANG = "s04_tang_far_v2";      // 远景：绢本底纹 / 远山日轮 / 祥云 / 重檐殿宇 / 仙鹤
const MID_TANG = "s04_tang_mid_v2";      // 中景：垂柳 / 游丝坡石路纹 / 坡石草点
const VIG_TANG = "s04_tang_vignette_v2"; // 屏幕空间茶色暗角

/* ============================== 标题卡与题跋 ============================== */

function drawTangTitle(ctx) {
  const x = 48, y = 38, w = 452, h = 148;
  ctx.save();
  ctx.fillStyle = "rgba(72,50,22,0.18)";
  ctx.beginPath(); ctx.roundRect(x + 4, y + 5, w, h, 7); ctx.fill();
  ctx.fillStyle = "rgba(250,244,226,0.95)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.strokeStyle = withAlpha(INK_MID, 0.75); ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.roundRect(x + 5.5, y + 5.5, w - 11, h - 11, 3); ctx.stroke();
  // 四角回纹小饰
  ctx.strokeStyle = withAlpha(INK_MID, 0.8); ctx.lineWidth = 1.6; ctx.lineCap = "square";
  const corner = (cx, cy, sx, sy) => { ctx.beginPath(); ctx.moveTo(cx + sx * 16, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * 16); ctx.moveTo(cx + sx * 10, cy + sy * 3); ctx.lineTo(cx + sx * 3, cy + sy * 3); ctx.lineTo(cx + sx * 3, cy + sy * 10); ctx.stroke(); };
  corner(x + 12, y + 12, 1, 1); corner(x + w - 12, y + 12, -1, 1); corner(x + 12, y + h - 12, 1, -1); corner(x + w - 12, y + h - 12, -1, -1);
  ink.seal(ctx, x + 16, y + 20, 58, "唐", { color: CINNABAR, seed: 4, textColor: "#f8efd9" });
  drawText(ctx, "唐代白描", x + 92, y + 69, { size: 58, family: "kai", weight: "bold", color: "#261c12", letterSpacing: 6 });
  drawText(ctx, "Tang Dynasty Baimiao", x + 96, y + 103, { size: 21.5, family: "latinDisplay", style: "italic", weight: "bold", color: "#4a3523", letterSpacing: 1.2 });
  drawText(ctx, "约 750 年 · 吴带当风", x + 96, y + 132, { size: 21.5, family: "kai", weight: "bold", color: "#7d3a26", letterSpacing: 2 });
  // 小云纹装饰
  inkCurl(ctx, x + w - 44, y + 28, 11, 0.4, 1, 1.05, { color: INK_SOFT, width: 2.2, alpha: 0.6, seed: 74 });
  ctx.restore();
}

function drawTangColophon(ctx, local) {
  // 题跋：本地 2.0 起落墨——满壁风动的盛唐仙气
  const u = clamp((local - 2.0) / 0.6, 0, 1);
  if (u <= 0) return;
  const a = smoothstep(0, 0.55, u);
  // 题跋处的纸色留白（把柳条柔化在字后）
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.translate(922, 264); ctx.scale(1, 1.56);
  ctx.beginPath(); ctx.arc(0, 0, 112, 0, TAU);
  const vg = ctx.createRadialGradient(0, 0, 34, 0, 0, 112);
  vg.addColorStop(0, "rgba(247,239,219,0.90)"); vg.addColorStop(0.66, "rgba(247,239,219,0.74)"); vg.addColorStop(1, "rgba(247,239,219,0)");
  ctx.fillStyle = vg; ctx.fill();
  ctx.restore();
  // 竖排（逐字）
  ctx.save();
  ctx.globalAlpha *= a;
  ctx.beginPath(); ctx.rect(820, 60, 260, 410); ctx.clip();
  const col1 = "天衣飞扬", col2 = "满壁风动";
  const cols = [{ x: 958, s: col1 }, { x: 904, s: col2 }];
  for (let c = 0; c < cols.length; c++) {
    const chars = Array.from(cols[c].s);
    for (let i = 0; i < chars.length; i++) {
      const cu = clamp((local - 2.0 - (c * 0.1 + i * 0.11)) / 0.32, 0, 1);
      if (cu <= 0) continue;
      const cy = 112 + i * 50 + (1 - easeOutCubic(cu)) * -16;
      ctx.save(); ctx.globalAlpha *= cu;
      drawText(ctx, chars[i], cols[c].x, cy, { size: 42, family: "kai", weight: "bold", color: "#2a1e13", align: "center", baseline: "middle" });
      ctx.restore();
    }
  }
  // 小字注
  const noteA = smoothstep(0.5, 0.9, u);
  if (noteA > 0) {
    ctx.globalAlpha *= noteA;
    const note = "白描无彩 仙气自生";
    for (let i = 0; i < note.length; i++) {
      if (note[i] === " ") continue;
      drawText(ctx, note[i], 858, 110 + i * 24.5, { size: 21, family: "kai", weight: "bold", color: "#5a4631", align: "center", baseline: "middle" });
    }
  }
  ctx.restore();
  // 朱印：吴带当风（2×2）
  const su = clamp((local - 2.42) / 0.28, 0, 1);
  if (su > 0) {
    const sc = 1.35 - 0.35 * easeOutCubic(su);
    ctx.save(); ctx.globalAlpha *= Math.min(1, su * 1.5);
    ctx.translate(946, 398); ctx.scale(sc, sc); ctx.rotate(-0.035);
    ink.seal(ctx, -31, -31, 62, "吴带当风", { color: CINNABAR, seed: 9, textColor: "#f8efd9", cols: 2, rows: 2 });
    ctx.restore();
  }
}

/* ============================== 动态：天衣飘带 · 卷云墨韵 · 飞叶 ============================== */

function quadPts(p0, p1, p2, n = 10) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, v = 1 - u;
    out.push([v * v * p0[0] + 2 * v * u * p1[0] + u * u * p2[0], v * v * p0[1] + 2 * v * u * p1[1] + u * u * p2[1]]);
  }
  return out;
}

function ribbonGuide(guide, amp, waves, phase, speed, t, grow = 1) {
  const D = dense(guide, 9);
  const n = D.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const a = D[Math.max(0, i - 1)], b = D[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const nx = -ty, ny = tx;
    const env = Math.pow(u, 1.1) * grow;
    const off = amp * env * (Math.sin(u * waves * TAU - t * speed + phase) + 0.34 * Math.sin(u * waves * 2.35 * TAU - t * speed * 1.7 + phase * 1.9));
    out.push([D[i][0] + nx * off, D[i][1] + ny * off]);
  }
  return out;
}

function windRibbon(ctx, guide, opts) {
  const { amp = 28, waves = 1.25, phase = 0, speed = 5.0, w0 = 14, t = 0, grow = 1, seed = 500, fill = PAPER_HI, lineW = 2.6, alpha = 0.86 } = opts;
  const D = ribbonGuide(guide, amp, waves, phase, speed, t, grow);
  const wf = (u) => w0 * (0.42 + 0.58 * Math.pow(1 - u, 0.75)) * (0.82 + 0.18 * Math.sin(u * 16 + phase)) + 0.9 * (1 - u);
  ribbon(ctx, D, wf, withAlpha(fill, alpha));
  const E = ribbonEdges(D, wf);
  ink.inkStroke(ctx, E.left, { color: INK, width: lineW, alpha: 0.88, seed, wobble: 0.85, taper: true, step: 5, passes: 1, pressure: (u) => 0.55 + 0.55 * Math.sin(Math.PI * Math.min(1, u * 1.05)) });
  ink.inkStroke(ctx, E.right, { color: INK, width: lineW, alpha: 0.88, seed: seed + 1, wobble: 0.85, taper: true, step: 5, passes: 1, pressure: (u) => 0.55 + 0.55 * Math.sin(Math.PI * Math.min(1, u * 1.05)) });
  ink.inkStroke(ctx, D, { color: INK_SOFT, width: 1.15, alpha: 0.45, seed: seed + 2, wobble: 0.5, taper: true, step: 5, passes: 1 });
  return D;
}

function drawTangWind(ctx, pose, t, local, gust) {
  const h = pose.head.crown;
  const cx = h.x, cy = h.y;
  const grow = 0.82 + 0.56 * gust;
  const amp = 24 + 30 * gust;
  // 披帛一（自冠顶向身后高空）
  windRibbon(ctx, [[cx, cy], [cx - 30, cy - 58], [cx - 112, cy - 96], [cx - 212, cy - 86], [cx - 312, cy - 44], [cx - 408, cy - 80]], { amp, waves: 1.3, phase: 0.35, speed: 5.2, w0: 16, t, grow, seed: 501 });
  // 披帛二
  windRibbon(ctx, [[cx - 4, cy + 4], [cx - 24, cy - 36], [cx - 84, cy - 68], [cx - 164, cy - 62], [cx - 254, cy - 22], [cx - 334, cy - 50]], { amp: amp * 0.86, waves: 1.5, phase: 1.7, speed: 5.6, w0: 13, t, grow, seed: 511 });
  // 车座后长飘带（两条，自座管绑缚处猎猎向后）
  const sp = pose.bike.postTop;
  windRibbon(ctx, [[sp.x, sp.y], [sp.x - 44, sp.y - 14], [sp.x - 108, sp.y - 40], [sp.x - 180, sp.y - 20], [sp.x - 254, sp.y + 6], [sp.x - 340, sp.y - 16], [sp.x - 430, sp.y + 10]], { amp: amp * 0.9, waves: 1.35, phase: 2.5, speed: 6.0, w0: 14, t, grow, seed: 521 });
  windRibbon(ctx, [[sp.x, sp.y + 6], [sp.x - 40, sp.y + 20], [sp.x - 98, sp.y + 30], [sp.x - 164, sp.y + 14], [sp.x - 230, sp.y + 32], [sp.x - 304, sp.y + 60], [sp.x - 386, sp.y + 46]], { amp: amp * 0.78, waves: 1.55, phase: 3.5, speed: 5.4, w0: 12, t, grow, seed: 531 });
  // 车把飘带（绕过鹈鹕背后，从上方卷出）
  const st = pose.bike.stemTop;
  windRibbon(ctx, [[st.x, st.y], [st.x - 28, st.y - 54], [st.x - 62, st.y - 112], [st.x - 120, st.y - 160], [st.x - 196, st.y - 190], [st.x - 280, st.y - 176], [st.x - 360, st.y - 202], [st.x - 444, st.y - 180]], { amp: amp * 0.86, waves: 1.25, phase: 4.2, speed: 5.1, w0: 14, t, grow, seed: 541 });
  windRibbon(ctx, [[st.x - 4, st.y - 4], [st.x - 22, st.y - 50], [st.x - 46, st.y - 106], [st.x - 84, st.y - 150], [st.x - 134, st.y - 180], [st.x - 196, st.y - 160], [st.x - 260, st.y - 176]], { amp: amp * 0.72, waves: 1.45, phase: 5.1, speed: 5.8, w0: 11, t, grow, seed: 551 });
  // 绑结小环
  const bow = (p, seedBase) => {
    inkCurl(ctx, p.x - 6, p.y - 7, 9 + 2 * gust, 0.2, 1, 0.85, { color: INK, width: 2.4, alpha: 0.85, seed: seedBase });
    inkCurl(ctx, p.x + 5, p.y + 6, 8 + 2 * gust, 2.2, -1, 0.85, { color: INK, width: 2.4, alpha: 0.85, seed: seedBase + 1 });
    ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, TAU); ctx.fillStyle = PAPER_HI; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  };
  bow(sp, 561);
  bow(st, 565);
}

function drawTangWheelCloud(ctx, x, y, r, seed, alpha, color = INK_SOFT) {
  ink.inkBlob(ctx, x, y + r * 0.14, r * 1.6, r * 0.78, { color: "#9a8564", alpha: alpha * 0.24, seed, layers: 2, soft: 0.95, points: 14, wobble: 0.22 });
  inkCurl(ctx, x, y, r, 2.4, -1, 1.35, { color, width: Math.max(2.6, r * 0.125), alpha, seed: seed + 1 });
  inkCurl(ctx, x - r * 0.95, y + r * 0.22, r * 0.58, 2.1, 1, 1.25, { color, width: Math.max(2.0, r * 0.10), alpha: alpha * 0.92, seed: seed + 2 });
  inkCurl(ctx, x + r * 0.95, y + r * 0.2, r * 0.62, 0.5, -1, 1.25, { color, width: Math.max(2.0, r * 0.10), alpha: alpha * 0.92, seed: seed + 3 });
  ink.inkStroke(ctx, [[x - r * 1.65, y + r * 0.4], [x - r * 0.6, y + r * 0.56], [x + r * 0.4, y + r * 0.46], [x + r * 1.4, y + r * 0.52], [x + r * 2.05, y + r * 0.32]], { color, width: Math.max(2.0, r * 0.095), alpha: alpha * 0.82, seed: seed + 4, wobble: 0.7, taper: true, step: 5, passes: 1 });
}

function drawTangClouds(ctx, pose, t, gust) {
  const gy = pose.groundY;
  // 后轮拖出的卷云墨韵（向左翻滚飘散）
  for (let i = 0; i < 6; i++) {
    const span = 640;
    const px = 356 - ((t * 60 + i * 137 + 46) % span);
    const py = gy + 6 + (i % 2) * 12 + 5 * Math.sin(t * 1.4 + i * 1.7);
    const r = 25 + (i % 3) * 7;
    const fade = smoothstep(-284, -222, px) * (1 - smoothstep(312, 356, px));
    if (fade <= 0.02) continue;
    drawTangWheelCloud(ctx, px, py, r * (1 + 0.16 * gust), 600 + i * 17, fade * (0.42 + 0.36 * gust));
  }
  // 前轮卷云小团
  for (let i = 0; i < 2; i++) {
    const px = 762 + i * 46 + 15 * Math.sin(t * 2.0 + i * 1.9);
    const py = gy + 10 + i * 12 + 5 * Math.sin(t * 2.6 + i);
    drawTangWheelCloud(ctx, px, py, 19 + i * 6, 660 + i * 13, (0.34 + 0.2 * gust) * (0.8 + 0.2 * Math.sin(t * 2 + i)), INK_SOFT);
  }
  // 强拍：自后轮腾起的如意云头
  if (gust > 0.02) {
    drawTangWheelCloud(ctx, 286 + 14 * Math.sin(t * 2.2), 784 - 10 * Math.sin(t * 1.6), 30, 690, 0.58 * gust, INK_MID);
    drawTangWheelCloud(ctx, 196 + 16 * Math.sin(t * 1.8 + 1), 752 - 12 * Math.sin(t * 1.4 + 0.6), 24, 703, 0.5 * gust, INK_SOFT);
    drawTangWheelCloud(ctx, 782 + 12 * Math.sin(t * 2.4 + 0.8), 772 - 8 * Math.sin(t * 1.9), 23, 716, 0.48 * gust, INK_MID);
    drawTangWheelCloud(ctx, 358 + 16 * Math.sin(t * 2.0 + 1.6), 808 - 14 * Math.sin(t * 1.7 + 0.5), 26, 724, 0.42 * gust, INK_SOFT);
    drawTangWheelCloud(ctx, 118 + 12 * Math.sin(t * 1.7 + 0.3), 812 - 10 * Math.sin(t * 1.5 + 1.2), 21, 726, 0.34 * gust, INK_SOFT);
    // 满壁风动的长风气线
    for (let k = 0; k < 4; k++) {
      const y = 292 + k * 118 + 14 * Math.sin(t * 2.4 + k);
      ink.feibaiStroke(ctx, [[-360, y + 16], [-180, y - 14], [30, y + 8], [230, y - 8], [340, y + 2]], { color: INK_SOFT, width: 4.4, alpha: 0.2 * gust, seed: 730 + k, wobble: 1.8, dry: 0.72, taper: true, step: 8 });
      ink.feibaiStroke(ctx, [[1090, y - 18], [1180, y - 28], [1290, y - 10], [1392, y - 22]], { color: INK_SOFT, width: 4.0, alpha: 0.16 * gust, seed: 740 + k, wobble: 1.5, dry: 0.72, taper: true, step: 8 });
    }
  }
}

function drawTangLeaves(ctx, t, gust) {
  const span = VIEW_W + 80;
  for (let i = 0; i < 16; i++) {
    const px = VIEW_L - 40 + ((t * (105 + (i % 5) * 16) + i * 173 + 60) % span);
    const py = 150 + ((i * 97) % 520) + 30 * Math.sin(t * 1.6 + i * 1.1);
    const ang = 0.5 + 0.55 * Math.sin(t * 2.1 + i * 0.7) + i;
    const size = 12 + (i % 4) * 3;
    ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(-size * 0.5, 0); ctx.quadraticCurveTo(0, -size * 0.34, size * 0.5, 0); ctx.quadraticCurveTo(0, size * 0.26, -size * 0.5, 0);
    ctx.fillStyle = withAlpha(INK_SOFT, 0.25 + 0.32 * gust); ctx.fill();
    ctx.restore();
  }
}

function drawTangFrontClouds(ctx, t, gust) {
  // 近景少量卷云（在主体之前，压住路沿）
  drawTangWheelCloud(ctx, 148 + 10 * Math.sin(t * 1.3), 952, 34, 761, 0.34, INK_SOFT);
  drawTangWheelCloud(ctx, 1222 + 12 * Math.sin(t * 1.1 + 1), 948, 30, 768, 0.32, INK_SOFT);
  if (gust > 0.05) {
    drawTangWheelCloud(ctx, 86 + 8 * Math.sin(t * 2), 900, 22, 774, 0.34 * gust, INK_MID);
    drawTangWheelCloud(ctx, 1334 + 8 * Math.sin(t * 2.2 + 1), 906, 20, 780, 0.3 * gust, INK_MID);
  }
}

/* ============================== 主体：白描鹈鹕与自行车 ============================== */

function circlePts(hub, r, n = 64) {
  const out = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; out.push([hub.x + Math.cos(a) * r, hub.y + Math.sin(a) * r]); }
  return out;
}

function linDense(pts, step) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(2, Math.ceil(len / step));
    for (let k = 0; k < n; k++) out.push([lerp(a.x, b.x, k / n), lerp(a.y, b.y, k / n)]);
  }
  const last = pts[pts.length - 1];
  out.push([last.x, last.y]);
  return out;
}

function drawTangWheel(ctx, pose, which, t) {
  const w = pose.wheels[which];
  const hub = w.hub;
  const seed = which === "rear" ? 200 : 240;
  // 外胎双线（兰叶描提按）
  ink.inkStroke(ctx, circlePts(hub, w.r - 2.6), { color: INK, width: 5.0, alpha: 0.94, seed, wobble: 0.85, taper: false, step: 4.5, passes: 2, pressure: (u) => 0.84 + 0.16 * Math.sin(u * TAU * 6) });
  ink.inkStroke(ctx, circlePts(hub, w.r - 8.8), { color: INK_MID, width: 1.9, alpha: 0.7, seed: seed + 1, wobble: 0.7, taper: false, step: 5, passes: 1 });
  // 胎缘缠枝短纹（随轮转）
  ctx.save(); ctx.strokeStyle = withAlpha(INK, 0.55); ctx.lineWidth = 1.25; ctx.lineCap = "round";
  for (let i = 0; i < 30; i++) {
    const a = w.angle + (i / 30) * TAU;
    const r0 = w.r - 13.2, r1 = w.r - 8.8;
    ctx.beginPath(); ctx.moveTo(hub.x + Math.cos(a) * r0, hub.y + Math.sin(a) * r0);
    ctx.lineTo(hub.x + Math.cos(a + 0.045) * r1, hub.y + Math.sin(a + 0.045) * r1); ctx.stroke();
  }
  ctx.restore();
  // 轮圈双线
  ink.inkStroke(ctx, circlePts(hub, w.rimR), { color: INK, width: 3.6, alpha: 0.92, seed: seed + 2, wobble: 0.8, taper: false, step: 4.5, passes: 2 });
  ink.inkStroke(ctx, circlePts(hub, w.rimR - 4.4), { color: INK_SOFT, width: 1.45, alpha: 0.68, seed: seed + 3, wobble: 0.6, taper: false, step: 5, passes: 1 });
  // 高古游丝辐条（20 根）
  const segs = spokeSegments(pose, which, 20);
  ctx.save(); ctx.lineCap = "round";
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    ctx.strokeStyle = withAlpha(INK, i % 2 ? 0.58 : 0.76); ctx.lineWidth = i % 2 ? 1.0 : 1.35;
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
  }
  ctx.restore();
  // 花鼓：八瓣莲花
  ctx.save(); ctx.translate(hub.x, hub.y);
  ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, TAU); ctx.fillStyle = PAPER_HI; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.rotate(w.angle);
  ctx.strokeStyle = withAlpha(INK, 0.75); ctx.lineWidth = 1.3;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; ctx.beginPath(); ctx.ellipse(Math.cos(a) * 5.8, Math.sin(a) * 5.8, 3.4, 1.8, a, 0, TAU); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(0, 0, 2.8, 0, TAU); ctx.fillStyle = INK; ctx.fill();
  ctx.restore();
  // 反光片小莲叶
  const ra = w.angle + 0.9;
  const rx = hub.x + Math.cos(ra) * (w.rimR - 24), ry = hub.y + Math.sin(ra) * (w.rimR - 24);
  ctx.save(); ctx.translate(rx, ry); ctx.rotate(ra);
  ctx.beginPath(); ctx.moveTo(-8, 0); ctx.quadraticCurveTo(0, -5, 8, 0); ctx.quadraticCurveTo(0, 5, -8, 0); ctx.fillStyle = PAPER_HI; ctx.fill(); ctx.strokeStyle = INK_MID; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.restore();
}

function tangTube(ctx, a, b, width, seed, alpha = 0.92) {
  const pts = [[a.x, a.y], [(a.x + b.x) / 2 + (b.y - a.y) * 0.006, (a.y + b.y) / 2 - (b.x - a.x) * 0.006], [b.x, b.y]];
  ink.inkStroke(ctx, pts, { color: INK, width, alpha, seed, wobble: 0.42, taper: false, step: 5, passes: 2, pressure: (u) => 0.86 + 0.14 * Math.sin(u * Math.PI) });
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  ctx.save(); ctx.strokeStyle = withAlpha(PAPER_HI, 0.6); ctx.lineWidth = Math.max(0.9, width * 0.19); ctx.lineCap = "round"; ctx.globalAlpha *= alpha;
  ctx.beginPath(); ctx.moveTo(a.x + nx * width * 0.17 + dx * 0.08, a.y + ny * width * 0.17 + dy * 0.08);
  ctx.lineTo(b.x + nx * width * 0.17 - dx * 0.08, b.y + ny * width * 0.17 - dy * 0.08); ctx.stroke(); ctx.restore();
}

function drawTangPedal(ctx, p, scale = 1, alpha = 1) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.scale(scale, scale); ctx.globalAlpha *= alpha;
  ctx.beginPath(); ctx.roundRect(-17, -5, 34, 10, 3); ctx.fillStyle = PAPER_HI; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.strokeStyle = withAlpha(INK_MID, 0.7); ctx.lineWidth = 1.2;
  for (let x = -10; x <= 10; x += 5) { ctx.beginPath(); ctx.moveTo(x, -3.4); ctx.lineTo(x, 3.4); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, TAU); ctx.fillStyle = INK; ctx.fill();
  ctx.restore();
}

function drawTangBike(ctx, pose, t) {
  const b = pose.bike;
  // 远侧曲柄、踏板
  tangTube(ctx, b.bb, b.pedalFar, 4.6, 301, 0.66);
  drawTangPedal(ctx, b.pedalFar, 0.92, 0.8);
  drawTangWheel(ctx, pose, "rear", t);
  drawTangWheel(ctx, pose, "front", t);
  // 前叉
  const forkD = dense(b.forkPts, 5);
  ink.inkStroke(ctx, forkD, { color: INK, width: 7.2, alpha: 0.94, seed: 310, wobble: 0.5, taper: true, step: 5, passes: 2, pressure: (u) => 0.5 + 0.6 * Math.sin(Math.PI * (0.12 + 0.8 * u)) });
  ctx.save(); ctx.strokeStyle = withAlpha(PAPER_HI, 0.55); ctx.lineWidth = 1.4; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(b.forkPts[0][0] + 2.2, b.forkPts[0][1] + 6); ctx.lineTo(b.forkPts[2][0] + 2.2, b.forkPts[2][1] - 4); ctx.stroke(); ctx.restore();
  // 车架管（墨线 + 提亮）
  let ti = 0;
  for (const tb of b.tubes) {
    if (tb.kind === "crankNear" || tb.kind === "crankFar") continue;
    const thin = tb.kind === "chainstay" || tb.kind === "seatstay" || tb.kind === "seatpost" || tb.kind === "stem";
    tangTube(ctx, tb.a, tb.b, thin ? tb.w * 0.85 : tb.w * 0.96, 320 + ti++, 0.93);
  }
  // 节点小箍
  for (const p of [b.seatTop, b.headTop, b.headBottom, b.bb, b.rearHub, b.frontHub]) {
    ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, 5.2, 0, TAU); ctx.fillStyle = PAPER_HI; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.1; ctx.stroke(); ctx.restore();
  }
  // 链条（虚线）；墨线细链节
  ctx.save(); ctx.strokeStyle = withAlpha(INK, 0.82); ctx.lineWidth = 2.15; ctx.lineCap = "round"; ctx.setLineDash([5.2, 3.4]); ctx.lineDashOffset = -b.chain.phase;
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke();
  ctx.restore();
  // 牙盘：莲瓣链轮
  ctx.save(); ctx.translate(b.bb.x, b.bb.y);
  ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.stroke();
  ctx.strokeStyle = withAlpha(INK_MID, 0.8); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(0, 0, b.chainringR - 5.6, 0, TAU); ctx.stroke();
  ctx.save(); ctx.rotate(pose.crankAngle);
  ctx.strokeStyle = withAlpha(INK, 0.9); ctx.lineWidth = 1.5;
  for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (b.chainringR - 1), Math.sin(a) * (b.chainringR - 1)); ctx.lineTo(Math.cos(a) * (b.chainringR + 2.6), Math.sin(a) * (b.chainringR + 2.6)); ctx.stroke(); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(15.5, 0, 9, 4.2, 0.3, 0, TAU); ctx.fillStyle = withAlpha(PAPER_HI, 0.9); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.7; ctx.stroke(); ctx.restore(); }
  ctx.beginPath(); ctx.arc(0, 0, 4.4, 0, TAU); ctx.fillStyle = INK; ctx.fill();
  ctx.restore();
  ctx.restore();
  // 飞轮
  ctx.save(); ctx.translate(b.rearHub.x, b.rearHub.y); ctx.rotate(pose.wheelAngle);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.arc(0, 0, b.cogR, 0, TAU); ctx.stroke();
  ctx.lineWidth = 1.3; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (b.cogR + 0.8), Math.sin(a) * (b.cogR + 0.8)); ctx.lineTo(Math.cos(a) * (b.cogR + 3.4), Math.sin(a) * (b.cogR + 3.4)); ctx.stroke(); }
  ctx.restore();
  // 车座（鞍形）
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, b.saddlePath, true, 0.5); ctx.fillStyle = PAPER_HI; ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.0; ctx.lineJoin = "round"; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.saddlePath[1][0] + 8, b.saddlePath[1][1] + 2.5); ctx.quadraticCurveTo(b.saddlePath[3][0], b.saddlePath[3][1] + 1, b.saddlePath[4][0] - 4, b.saddlePath[4][1] - 0.5); ctx.strokeStyle = withAlpha(INK_MID, 0.7); ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
  // 车把（回弯）
  ink.inkStroke(ctx, b.handlebarPts, { color: INK, width: 6.2, alpha: 0.94, seed: 360, wobble: 0.4, taper: false, step: 5, passes: 2 });
  ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 8.4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(b.gripNear.x - 3, b.gripNear.y + 1); ctx.lineTo(b.handlebarPts[0][0] + 3, b.handlebarPts[0][1]); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.handlebarPts[4][0] - 2, b.handlebarPts[4][1]); ctx.lineTo(b.gripFar.x + 3, b.gripFar.y + 1); ctx.stroke(); ctx.restore();
  // 车铃：小铜铃（白描只勾线，留一点纸白）
  ctx.save(); ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 6.6, 0, TAU); ctx.fillStyle = PAPER_HI; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.3; ctx.stroke();
  ctx.beginPath(); ctx.arc(b.bell.x - 1.8, b.bell.y - 2, 2.2, 0, TAU); ctx.strokeStyle = INK_MID; ctx.lineWidth = 1.3; ctx.stroke(); ctx.restore();
  // 近侧曲柄与踏板
  tangTube(ctx, b.bb, b.pedalNear, 5.2, 371, 0.92);
  drawTangPedal(ctx, b.pedalNear, 1, 1);
}

function drawTangLeg(ctx, pose, side, seed) {
  const leg = pose.legs[side];
  const near = side === "near";
  const pts = linDense([leg.hip, leg.knee, leg.foot], 6);
  const widthAt = (u) => { const v = u * 2; return v < 1 ? lerp(21, 15, v) : lerp(15, 8.5, v - 1); };
  ribbon(ctx, pts, widthAt, near ? withAlpha(PAPER_HI, 0.97) : withAlpha(PAPER, 0.86));
  const E = ribbonEdges(pts, widthAt);
  const lw = near ? 2.7 : 1.9, a = near ? 0.92 : 0.6;
  ink.inkStroke(ctx, E.left, { color: INK, width: lw, alpha: a, seed: seed + 1, wobble: 0.5, taper: true, step: 4, passes: 1, pressure: (u) => 0.6 + 0.5 * Math.sin(Math.PI * u) });
  ink.inkStroke(ctx, E.right, { color: INK, width: lw, alpha: a, seed: seed + 2, wobble: 0.5, taper: true, step: 4, passes: 1, pressure: (u) => 0.6 + 0.5 * Math.sin(Math.PI * u) });
  // 膝节圆
  ctx.save(); ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, near ? 8.6 : 7, 0, TAU); ctx.fillStyle = near ? PAPER_HI : PAPER; ctx.fill(); ctx.strokeStyle = withAlpha(INK, a); ctx.lineWidth = near ? 2.4 : 1.8; ctx.stroke();
  if (near) { ctx.beginPath(); ctx.arc(leg.knee.x - 2, leg.knee.y - 2, 2.6, 0, TAU); ctx.strokeStyle = withAlpha(INK_SOFT, 0.5); ctx.lineWidth = 1.2; ctx.stroke(); }
  ctx.restore();
  // 胫上细鳞纹
  ctx.save(); ctx.strokeStyle = withAlpha(INK_SOFT, near ? 0.45 : 0.3); ctx.lineWidth = 1.2; ctx.lineCap = "round";
  for (let i = 0; i < 4; i++) { const u = 0.58 + i * 0.1; const p = pts[Math.min(pts.length - 1, Math.floor(u * (pts.length - 1)))]; ctx.beginPath(); ctx.moveTo(p[0] - 5, p[1] - 1); ctx.quadraticCurveTo(p[0], p[1] + 4, p[0] + 5, p[1] - 1); ctx.stroke(); }
  ctx.restore();
  // 蹼足
  const web = leg.web.slice(1);
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, web, true, 0.3); ctx.fillStyle = withAlpha(PAPER_HI, near ? 0.98 : 0.9); ctx.fill(); ctx.strokeStyle = withAlpha(INK, a); ctx.lineWidth = near ? 2.6 : 1.9; ctx.lineJoin = "round"; ctx.stroke();
  ctx.strokeStyle = withAlpha(INK, a * 0.75); ctx.lineWidth = near ? 1.6 : 1.2; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(leg.foot.x - 2, leg.foot.y - 3); ctx.quadraticCurveTo(leg.foot.x + 12, leg.foot.y - 5, leg.foot.x + 27, leg.toe.y - 1); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(leg.foot.x, leg.foot.y + 1); ctx.quadraticCurveTo(leg.foot.x + 14, leg.foot.y + 1, leg.foot.x + 30, leg.toe.y + 2); ctx.stroke();
  ctx.restore();
  if (near) {
    // 大腿根蓬松羽
    for (let i = 0; i < 3; i++) {
      const bx = leg.hip.x - 8 - i * 2, by = leg.hip.y + 4 + i * 4;
      ink.inkStroke(ctx, [[bx, by], [bx - 16, by + 6], [bx - 24 + i * 2, by + 16 + i * 2]], { color: INK, width: 2.4, alpha: 0.8, seed: seed + 40 + i, wobble: 0.5, taper: true, step: 4, passes: 1 });
    }
  }
}

function drawTangPelican(ctx, pose, t, local, gust) {
  const w = pose.wings, h = pose.head;
  // ---- 远侧翼（淡墨） ----
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, w.far.outline, true, 0.5); ctx.fillStyle = withAlpha(PAPER, 0.72); ctx.fill(); ctx.restore();
  ink.inkStroke(ctx, dense(w.far.outline, 5, true), { color: INK_MID, width: 2.6, alpha: 0.62, seed: 401, wobble: 0.8, taper: false, step: 5, passes: 1 });
  ink.inkStroke(ctx, [[w.far.shoulder.x, w.far.shoulder.y], [w.far.elbow.x, w.far.elbow.y], [w.far.wrist.x, w.far.wrist.y]], { color: INK_MID, width: 1.8, alpha: 0.45, seed: 402, wobble: 0.5, taper: true, step: 5, passes: 1 });
  ink.inkStroke(ctx, [[w.far.elbow.x, w.far.elbow.y], [w.far.elbow.x - 22, w.far.elbow.y + 15], [w.far.elbow.x - 40, w.far.elbow.y + 21]], { color: INK_MID, width: 1.8, alpha: 0.42, seed: 403, wobble: 0.5, taper: true, step: 4, passes: 1 });
  // ---- 远腿 ----
  drawTangLeg(ctx, pose, "far", 410);
  // ---- 车 ----
  drawTangBike(ctx, pose, t);
  // ---- 尾羽 ----
  const tl = pose.tail;
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, tl.outline, true, 0.55); ctx.fillStyle = PAPER_HI; ctx.fill(); ctx.restore();
  for (const idx of [2, 5, 7, 9]) {
    const tip = tl.outline[idx];
    ink.inkStroke(ctx, [[tl.base.x, tl.base.y], [(tl.base.x + tip[0]) / 2, (tl.base.y + tip[1]) / 2 - 3], tip], { color: INK_MID, width: 2.0, alpha: 0.62, seed: 440 + idx, wobble: 0.5, taper: true, step: 4, passes: 1 });
  }
  ink.inkStroke(ctx, dense(tl.outline, 4, true), { color: INK, width: 4.2, alpha: 0.94, seed: 441, wobble: 0.7, taper: false, step: 4, passes: 2, pressure: (u) => 0.56 + 0.48 * Math.pow(Math.abs(Math.sin(u * Math.PI * 3.2 + 0.4)), 1.2) });
  // ---- 身体 ----
  const body = bodyPath(pose);
  const cx = pose.body.center.x, cy = pose.body.center.y;
  ctx.save(); ctx.fillStyle = PAPER_HI; ctx.fill(body);
  ctx.save(); ctx.clip(body);
  const bg = ctx.createLinearGradient(cx - 80, cy - 70, cx + 80, cy + 96);
  bg.addColorStop(0, "rgba(160,138,102,0)"); bg.addColorStop(0.55, "rgba(160,138,102,0.10)"); bg.addColorStop(1, "rgba(112,90,62,0.26)");
  ctx.fillStyle = bg; ctx.fillRect(cx - 170, cy - 130, 340, 260);
  // 腹羽鳞状兰叶弧
  for (let row = 0; row < 3; row++) {
    const n = 6 - row;
    for (let k = 0; k < n; k++) {
      const bx = cx - 58 + k * (112 / (n - 1)) + row * 7 + (row === 1 ? 4 : 0);
      const by = cy + 4 + row * 24 + 5 * Math.sin(k * 1.7 + row * 0.8);
      ctx.strokeStyle = withAlpha(INK_MID, 0.5); ctx.lineWidth = 1.75; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(bx - 13, by - 6); ctx.quadraticCurveTo(bx + 1, by + 10, bx + 17, by - 5); ctx.stroke();
      ctx.strokeStyle = withAlpha(INK_SOFT, 0.36); ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(bx - 5, by - 3); ctx.quadraticCurveTo(bx + 1, by + 3, bx + 9, by - 2); ctx.stroke();
    }
  }
  // 背上细绒
  ctx.strokeStyle = withAlpha(INK_SOFT, 0.32); ctx.lineWidth = 1.2;
  for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(cx - 84 + k * 22, cy - 64 + k * 3); ctx.quadraticCurveTo(cx - 76 + k * 22, cy - 54, cx - 66 + k * 22, cy - 58); ctx.stroke(); }
  ctx.restore();
  ink.inkStroke(ctx, dense(pose.body.outline, 5, true), { color: INK, width: 5.2, alpha: 0.96, seed: 431, wobble: 0.85, taper: false, step: 5, passes: 2, pressure: (u) => 0.54 + 0.46 * Math.pow(Math.abs(Math.sin(u * Math.PI * 2.5 + 0.55)), 1.2) + 0.12 * Math.sin(u * TAU * 9) });
  ctx.restore();
  // ---- 头颈喙囊 ----
  drawTangHead(ctx, pose, t, local, gust);
  // ---- 近腿 ----
  drawTangLeg(ctx, pose, "near", 490);
  // ---- 近侧翼 ----
  drawTangWingNear(ctx, pose, t, gust);
}

function drawTangHead(ctx, pose, t, local, gust) {
  const h = pose.head;
  ctx.save();
  ctx.beginPath(); traceSmooth(ctx, h.silhouette, true, 0.5); ctx.fillStyle = PAPER_HI; ctx.fill();
  ctx.save(); ctx.clip();
  // 喉囊淡赭晕
  ctx.beginPath(); traceSmooth(ctx, h.pouch, true, 0.5); ctx.fillStyle = "rgba(193,164,112,0.34)"; ctx.fill();
  const pg = ctx.createLinearGradient(h.center.x + 20, h.center.y + 10, h.center.x + 190, h.center.y + 100);
  pg.addColorStop(0, "rgba(158,124,78,0.0)"); pg.addColorStop(1, "rgba(138,102,62,0.30)");
  ctx.fillStyle = pg; ctx.beginPath(); traceSmooth(ctx, h.pouch, true, 0.5); ctx.fill();
  // 上喙淡赭
  ctx.beginPath(); ctx.moveTo(h.upperBill[0][0], h.upperBill[0][1]); for (let i = 1; i < h.upperBill.length; i++) ctx.lineTo(h.upperBill[i][0], h.upperBill[i][1]); ctx.closePath();
  ctx.fillStyle = "rgba(208,178,128,0.36)"; ctx.fill();
  // 头颈淡墨
  const hg = ctx.createLinearGradient(h.center.x - 30, h.center.y - 40, h.center.x + 10, h.center.y + 70);
  hg.addColorStop(0, "rgba(140,118,86,0)"); hg.addColorStop(1, "rgba(140,118,86,0.20)");
  ctx.fillStyle = hg; ctx.fillRect(500, 220, 220, 220);
  // 喉囊折纹
  const po = h.pouch;
  for (let i = 0; i < 3; i++) {
    const a = po[2 + i], b2 = po[8 + i], c2 = po[10 + i];
    ctx.beginPath(); ctx.moveTo(a[0], a[1] + 2); ctx.quadraticCurveTo(b2[0] - 12, b2[1] + 4 + i * 2, c2[0], c2[1] - 2 - i * 3); ctx.strokeStyle = withAlpha(INK_MID, 0.42); ctx.lineWidth = 1.5; ctx.lineCap = "round"; ctx.stroke();
  }
  ctx.restore();
  // 轮廓（兰叶描：提按顿挫）
  ink.inkStroke(ctx, dense(h.silhouette, 4, true), { color: INK, width: 4.8, alpha: 0.96, seed: 451, wobble: 0.7, taper: false, step: 4.5, passes: 2, pressure: (u) => 0.55 + 0.45 * Math.pow(Math.abs(Math.sin(u * Math.PI * 3.5 + 0.7)), 1.1) + 0.1 * Math.sin(u * TAU * 13) });
  // 口缝、下喙缘
  ink.inkStroke(ctx, h.lowerBill.slice(0, 6), { color: INK, width: 2.35, alpha: 0.88, seed: 452, wobble: 0.4, taper: true, step: 4, passes: 1 });
  ink.inkStroke(ctx, h.lowerBill.slice(5), { color: INK, width: 2.0, alpha: 0.78, seed: 453, wobble: 0.4, taper: true, step: 4, passes: 1 });
  // 喙脊线与鼻孔
  const ub = h.upperBill;
  ink.inkStroke(ctx, [[ub[0][0] + 10, ub[0][1] + 5], [(ub[2][0] + ub[3][0]) / 2, ub[2][1] + 5], [ub[5][0] - 12, ub[5][1] - 4]], { color: INK_MID, width: 1.8, alpha: 0.58, seed: 454, wobble: 0.45, taper: true, step: 4, passes: 1 });
  ctx.save(); ctx.beginPath(); ctx.ellipse(h.billBase.x + 29, h.billBase.y - 10, 5.6, 2.0, 0.22, 0, TAU); ctx.fillStyle = withAlpha(INK, 0.72); ctx.fill(); ctx.restore();
  // 喙尖小钩
  ink.inkStroke(ctx, [[h.billTip.x - 6, h.billTip.y - 15], [h.billTip.x - 1, h.billTip.y - 5], [h.billTip.x - 5, h.billTip.y + 3]], { color: INK_MID, width: 1.8, alpha: 0.6, seed: 455, wobble: 0.3, taper: true, step: 3, passes: 1 });
  // 头颈羽毛曲线
  ctx.save(); ctx.strokeStyle = withAlpha(INK_MID, 0.5); ctx.lineWidth = 1.65; ctx.lineCap = "round";
  const nk = pose.neck.points;
  for (let i = 2; i < 6; i++) { const p = nk[i]; ctx.beginPath(); ctx.moveTo(p.x - p.w * 0.55, p.y - 2); ctx.quadraticCurveTo(p.x - p.w * 0.9, p.y + 5, p.x - p.w * 0.95, p.y + 12); ctx.stroke(); }
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(h.center.x - 26 + i * 6, h.center.y - 14 + i * 4); ctx.quadraticCurveTo(h.center.x - 16 + i * 6, h.center.y - 8 + i * 4, h.center.x - 6 + i * 6, h.center.y - 12 + i * 4); ctx.stroke(); }
  ctx.restore();
  // 冠羽三绺（随风）
  for (let k = 0; k < 3; k++) {
    const bx = h.crown.x - 3 + k * 3, by = h.crown.y - 3 + k * 2;
    const sw = Math.sin(t * 3.2 + k * 1.2) * (4.5 + 4.5 * gust);
    const guide = [[bx, by], [bx - 13 - k * 3, by - 15 - k * 4], [bx - 30 - k * 8, by - 23 - k * 5 + sw * 0.5], [bx - 46 - k * 10, by - 18 - k * 6 + sw], [bx - 55 - k * 10, by - 27 - k * 6 + sw * 0.7]];
    const D = dense(guide, 4);
    const wf = (u) => (6.6 - k * 1.1) * (0.3 + 0.7 * Math.pow(Math.sin(Math.PI * clamp(0.05 + u * 0.92, 0, 1)), 0.6));
    ribbon(ctx, D, wf, PAPER_HI);
    const E = ribbonEdges(D, wf);
    ink.inkStroke(ctx, E.left, { color: INK, width: 2.0, alpha: 0.86, seed: 460 + k * 3, wobble: 0.5, taper: true, step: 4, passes: 1 });
    ink.inkStroke(ctx, E.right, { color: INK, width: 2.0, alpha: 0.86, seed: 461 + k * 3, wobble: 0.5, taper: true, step: 4, passes: 1 });
    ink.inkStroke(ctx, guide, { color: INK_SOFT, width: 1.1, alpha: 0.55, seed: 462 + k * 3, wobble: 0.3, taper: true, step: 4, passes: 1 });
  }
  // 眼：白描点眸（带一次眨眼）
  const ex = h.eye.x, ey = h.eye.y;
  const blink = Math.max(pulse(local, 0.92, 0.045), pulse(local, 2.72, 0.055));
  ctx.save();
  if (blink > 0.55) {
    ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(ex - 10, ey - 1); ctx.quadraticCurveTo(ex, ey + 5, ex + 10, ey - 2); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(ex, ey, h.eyeR + 3.2, 0, TAU); ctx.fillStyle = PAPER_HI; ctx.fill();
    ctx.beginPath(); ctx.arc(ex, ey, h.eyeR + 0.4, 0, TAU); ctx.strokeStyle = INK; ctx.lineWidth = 2.1; ctx.stroke();
    ctx.beginPath(); ctx.arc(ex + 1.4, ey + 0.4, h.pupilR + 0.7, 0, TAU); ctx.fillStyle = INK; ctx.fill();
    ctx.beginPath(); ctx.arc(ex - 0.2, ey - 1.6, 1.25, 0, TAU); ctx.fillStyle = PAPER_HI; ctx.fill();
    ctx.beginPath(); ctx.arc(ex, ey, h.eyeR + 6.4, Math.PI * 1.12, Math.PI * 1.88); ctx.strokeStyle = INK_MID; ctx.lineWidth = 1.9; ctx.lineCap = "round"; ctx.stroke();
  }
  ctx.restore();
  // 颊羽小勾
  ink.inkStroke(ctx, [[ex - 16, ey + 10], [ex - 14, ey + 18], [ex - 22, ey + 22]], { color: INK_MID, width: 1.8, alpha: 0.6, seed: 466, wobble: 0.3, taper: true, step: 4, passes: 1 });
  ink.inkStroke(ctx, [[ex - 7, ey + 13], [ex - 3, ey + 21], [ex - 10, ey + 26]], { color: INK_MID, width: 1.8, alpha: 0.55, seed: 467, wobble: 0.3, taper: true, step: 4, passes: 1 });
  ctx.restore();
}

function drawTangWingNear(ctx, pose, t, gust) {
  const w = pose.wings.near;
  // 蓬松披风羽（三片，兰叶描）
  for (let k = 0; k < 3; k++) {
    const r0 = [w.shoulder.x - 12 - k * 5, w.shoulder.y + 15 + k * 9];
    const sw = Math.sin(t * 3.0 + k * 1.1) * (4.5 + 4.5 * gust);
    const guide = [r0, [r0[0] - 36, r0[1] - 7 + k * 6], [r0[0] - 82 - k * 6, r0[1] + 3 + k * 11 + sw], [r0[0] - 122 - k * 6, r0[1] + 20 + k * 13 + sw * 1.25]];
    const D = dense(guide, 5);
    const wf = (u) => (17 - k * 2.6) * Math.pow(Math.sin(Math.PI * clamp(0.1 + 0.88 * u, 0, 1)), 0.55) * (1 - 0.24 * u) + 1.0;
    ribbon(ctx, D, wf, PAPER_HI);
    const E = ribbonEdges(D, wf);
    ink.inkStroke(ctx, E.left, { color: INK, width: 2.5, alpha: 0.9, seed: 470 + k * 3, wobble: 0.55, taper: true, step: 4, passes: 1 });
    ink.inkStroke(ctx, E.right, { color: INK, width: 2.5, alpha: 0.9, seed: 471 + k * 3, wobble: 0.55, taper: true, step: 4, passes: 1 });
    ink.inkStroke(ctx, guide, { color: INK_SOFT, width: 1.35, alpha: 0.55, seed: 472 + k * 3, wobble: 0.4, taper: true, step: 4, passes: 1 });
    // 披风羽的细羽枝
    ctx.save(); ctx.strokeStyle = withAlpha(INK_SOFT, 0.4); ctx.lineWidth = 1.05; ctx.lineCap = "round";
    for (let j = 0; j < 5; j++) { const u = 0.38 + j * 0.11; const p = D[Math.floor(u * (D.length - 1))]; ctx.beginPath(); ctx.moveTo(p[0] + 3, p[1] - 4); ctx.lineTo(p[0] - 8, p[1] + 7); ctx.stroke(); }
    ctx.restore();
  }
  // 五根主飞羽：轮廓 + 羽轴 + 羽枝
  for (let i = 0; i < w.feathers.length; i++) {
    const f = w.feathers[i];
    ctx.save();
    const fp = featherPath(f);
    ctx.fillStyle = PAPER_HI; ctx.fill(fp);
    ctx.strokeStyle = withAlpha(INK, 0.88); ctx.lineWidth = 2.25; ctx.lineJoin = "round"; ctx.stroke(fp);
    const cm = [(f.ctrlTop[0] + f.ctrlBottom[0]) / 2, (f.ctrlTop[1] + f.ctrlBottom[1]) / 2];
    const rib = quadPts(f.root, cm, f.tip, 10);
    // 羽枝
    ctx.strokeStyle = withAlpha(INK_SOFT, 0.46); ctx.lineWidth = 1.05; ctx.lineCap = "round";
    for (let k = 1; k < rib.length - 1; k++) {
      const p = rib[k], q = rib[k + 1];
      let tx = q[0] - p[0], ty = q[1] - p[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      let nx = -ty, ny = tx;
      if ((f.ctrlBottom[0] - f.root[0]) * nx + (f.ctrlBottom[1] - f.root[1]) * ny < 0) { nx = -nx; ny = -ny; }
      const bl = 5 + 7 * Math.sin((k / rib.length) * Math.PI);
      ctx.beginPath(); ctx.moveTo(p[0] + nx * 1.5, p[1] + ny * 1.5); ctx.lineTo(p[0] + nx * bl - tx * 4, p[1] + ny * bl - ty * 4); ctx.stroke();
    }
    ink.inkStroke(ctx, rib, { color: INK_MID, width: 1.7, alpha: 0.7, seed: 480 + i, wobble: 0.3, taper: true, step: 4, passes: 1 });
    ctx.restore();
  }
  // 翼臂覆盖羽
  const path = wingPath(pose, "near");
  ctx.save(); ctx.fillStyle = PAPER_HI; ctx.fill(path);
  ctx.save(); ctx.clip(path);
  const cov = ctx.createLinearGradient(w.shoulder.x - 30, w.shoulder.y - 20, w.wrist.x + 10, w.wrist.y + 30);
  cov.addColorStop(0, "rgba(150,126,92,0.06)"); cov.addColorStop(1, "rgba(120,96,66,0.26)");
  ctx.fillStyle = cov; ctx.fillRect(430, 350, 280, 240);
  ctx.strokeStyle = withAlpha(INK_MID, 0.55); ctx.lineWidth = 1.7; ctx.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    const bx = w.elbow.x - 6 + i * 8, by = w.elbow.y + 2 + i * 6;
    ctx.beginPath(); ctx.moveTo(bx - 10, by - 2); ctx.quadraticCurveTo(bx - 2, by + 12, bx + 14, by + 8); ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const u = i / 4;
    const px = lerp(w.shoulder.x - 6, w.wrist.x - 10, u), py = lerp(w.shoulder.y, w.wrist.y - 26, u);
    ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + 10, py + 12, px + 2, py + 22 + i * 2); ctx.stroke();
  }
  ctx.restore();
  ink.inkStroke(ctx, dense(w.outline, 5, true), { color: INK, width: 4.4, alpha: 0.96, seed: 481, wobble: 0.75, taper: false, step: 4.5, passes: 2, pressure: (u) => 0.57 + 0.46 * Math.pow(Math.abs(Math.sin(u * Math.PI * 2.2 + 0.3)), 1.2) });
  ctx.restore();
}

/* ============================== render ============================== */
export default {
  id: "s04_tang",
  render(ctx, t, env) {
    const local = env.local;
    const dx = env && Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
    const pose = computePose(t);
    const gust = smoothstep(1.72, 2.08, local) * (1 - smoothstep(3.55, 4.35, local));
    const far = getCached(FAR_TANG, FAR_W, 1000, buildTangFar);
    const mid = getCached(MID_TANG, 1778, 1000, buildTangMid);
    const vig = getCached(VIG_TANG, 1778, 1000, buildTangVignette);
    // 远景殿宇、祥云、远山与绢本底纹：慢速视差。
    ctx.save();
    ctx.translate(-dx * (1 - PARALLAX), 0);
    ctx.drawImage(far, FAR_L, 0, FAR_W, 1000);
    ctx.restore();
    // 中景垂柳、路面坡石与题跋保持 1.0× 世界坐标。
    ctx.drawImage(mid, VIEW_L, 0, VIEW_W, 1000);
    ctx.save(); ctx.translate(-dx, 0); ctx.drawImage(vig, VIEW_L, 0, VIEW_W, 1000); ctx.restore();
    drawTangLeaves(ctx, t, gust);
    drawTangWind(ctx, pose, t, local, gust);
    drawTangClouds(ctx, pose, t, gust);
    drawTangPelican(ctx, pose, t, local, gust);
    drawTangFrontClouds(ctx, t, gust);
    drawTangTitle(ctx);
    drawTangColophon(ctx, local);
  },
};

