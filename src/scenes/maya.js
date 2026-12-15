/**
 * 版块 7 · 玛雅抄本 / Maya Codex（约 1200）
 * 树皮纸折页抄本：朱砂栏线、规整象形方块字、历法神符与羽蛇神庙远景；
 * 主角重绘为神圣图腾大眼羽冠奇鸟与抄本几何单车；右栏以玛雅点横数字如实记录踏板圈数。
 */

import {
  TAU, clamp, hash2, seededRandom, smoothstep, tracePolyline, traceSmoothClosed, traceRoundedRect,
  withScreenSpace, withParallax,
} from '../kit/index.js';
import {
  MAYA, GLYPH_COUNT, drawGlyphBlock, drawDaySign, drawCalendarRoundel, drawMayaNumeral,
} from './maya-glyphs.js';
import { FAR, paintMayaFarStrip } from './maya-far.js';
import { drawMayaHero } from './maya-hero.js';

export const meta = { id: 'maya', titleZh: '玛雅抄本', titleEn: 'Maya Codex', era: '约1200' };

const CACHE_VERSION = 'maya-codex-2026-12-v1';
const VIEW = { left: -388.89, right: 1388.89, width: 1777.78, height: 1000 };
const PAGE0 = VIEW.left;
const PAGE_W = VIEW.width / 3;           // 每页 592.593 逻辑px，一屏三折页
const GLYPH_PITCH = PAGE_W / 6;          // 每页六列方块字
const CACHE_X = -1400; const CACHE_Y = -60; const CACHE_W = 3800; const CACHE_H = 1120;
const SS = 1;

const FONT_ZH = '"Noto Serif SC", "Source Han Serif SC", "Source Han Serif CN", "STKaiti", "KaiTi", "STSong", "SimSun", serif';
const FONT_EN = '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';
const FONT_EN_SMALL = '"Palatino Linotype", "Book Antiqua", Georgia, serif';

// ============================================================================
// 静态图层缓存（只依赖固定种子与代码版本，与 t 无关）
// ============================================================================

let CACHE = null;

function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    return cv;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  return null;
}

function paintLayer(x, y, w, h, scale, paint) {
  const cv = makeCanvas(Math.ceil(w * scale), Math.ceil(h * scale));
  if (!cv) return null;
  const c = cv.getContext('2d');
  if (!c) return null;
  c.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
  paint(c);
  return cv;
}

function getCache() {
  if (CACHE && CACHE.version === CACHE_VERSION) return CACHE;
  const base = paintLayer(CACHE_X, CACHE_Y, CACHE_W, CACHE_H, SS, paintPaper);
  const far = paintLayer(FAR.x0, FAR.y0, FAR.w, FAR.h, 1, paintMayaFarStrip);
  const mid = paintLayer(CACHE_X, CACHE_Y, CACHE_W, CACHE_H, SS, paintMid);
  CACHE = { version: CACHE_VERSION, base, far, mid };
  return CACHE;
}

// ============================================================================
// 底层：树皮纸（amate）纤维、斑驳、折页压痕
// ============================================================================

function paintPaper(c) {
  const x0 = CACHE_X; const y0 = CACHE_Y; const w = CACHE_W; const h = CACHE_H;
  // 底色：温润的树皮纸黄
  const g = c.createLinearGradient(0, y0, 0, y0 + h);
  g.addColorStop(0, '#ecd7a8'); g.addColorStop(0.42, '#e8d2a2'); g.addColorStop(1, '#d9be88');
  c.fillStyle = g; c.fillRect(x0, y0, w, h);
  // 中央亮、四周略暗的旧纸光晕
  const rg = c.createRadialGradient(520, 470, 60, 520, 470, 1150);
  rg.addColorStop(0, 'rgba(255,246,218,0.42)'); rg.addColorStop(0.5, 'rgba(255,240,204,0.12)'); rg.addColorStop(1, 'rgba(110,74,28,0.22)');
  c.fillStyle = rg; c.fillRect(x0, y0, w, h);

  // 大块晕染斑
  const blot = seededRandom('maya-paper-blotch-1200');
  for (let i = 0; i < 76; i += 1) {
    const bx = x0 + blot() * w; const by = y0 + blot() * h; const rr = 34 + blot() * 120;
    const gg = c.createRadialGradient(bx, by, 0, bx, by, rr);
    const dark = blot() < 0.56;
    gg.addColorStop(0, dark ? 'rgba(118,82,34,0.085)' : 'rgba(255,246,218,0.115)');
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gg; c.fillRect(bx - rr, by - rr, rr * 2, rr * 2);
  }

  // 树皮纸长纤维（大多横向，间有竖向短纤维）
  const fib = seededRandom('maya-paper-fiber-1200');
  for (let i = 0; i < 820; i += 1) {
    const fx = x0 + fib() * w; const fy = y0 + fib() * h;
    const len = 10 + fib() * 86;
    const lat = fib() < 0.16;
    const ang = lat ? Math.PI / 2 + (fib() - 0.5) * 0.5 : (fib() - 0.5) * 0.34;
    const bend = (fib() - 0.5) * 16;
    const light = fib() < 0.46;
    c.beginPath();
    c.moveTo(fx, fy);
    c.quadraticCurveTo(fx + Math.cos(ang) * len * 0.5 - Math.sin(ang) * bend, fy + Math.sin(ang) * len * 0.5 + Math.cos(ang) * bend,
      fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
    c.strokeStyle = light ? 'rgba(255,247,224,' + (0.10 + fib() * 0.24).toFixed(3) + ')' : 'rgba(104,70,30,' + (0.07 + fib() * 0.17).toFixed(3) + ')';
    c.lineWidth = 0.55 + fib() * 1.5; c.lineCap = 'round'; c.stroke();
  }
  // 细碎纸屑斑点
  const sp = seededRandom('maya-paper-speckle-1200');
  for (let i = 0; i < 2600; i += 1) {
    const sx = x0 + sp() * w; const sy = y0 + sp() * h;
    const dark = sp() < 0.55;
    c.fillStyle = dark ? 'rgba(86,56,22,' + (0.08 + sp() * 0.2).toFixed(3) + ')' : 'rgba(255,247,224,' + (0.12 + sp() * 0.22).toFixed(3) + ')';
    const ss = 0.7 + sp() * 2.1;
    c.fillRect(sx, sy, ss, ss * (0.6 + sp()));
  }

  // ---- 折页（Codex accordion folds）：纵向压痕覆盖整个卷轴可及范围
  for (let k = -2; k <= 4; k += 1) {
    const xb = PAGE0 + k * PAGE_W;
    // 页色微差（明暗交替）
    c.fillStyle = k % 2 === 0 ? 'rgba(110,72,28,0.038)' : 'rgba(255,244,214,0.045)';
    c.fillRect(xb, y0, PAGE_W, h);
    if (xb < x0 - 40 || xb > x0 + w + 40) continue;
    // 左暗右亮的折谷
    let gg = c.createLinearGradient(xb - 34, 0, xb, 0);
    gg.addColorStop(0, 'rgba(92,60,24,0)'); gg.addColorStop(0.8, 'rgba(92,60,24,0.20)'); gg.addColorStop(1, 'rgba(70,44,16,0.36)');
    c.fillStyle = gg; c.fillRect(xb - 34, y0, 34, h);
    gg = c.createLinearGradient(xb, 0, xb + 30, 0);
    gg.addColorStop(0, 'rgba(255,246,220,0.44)'); gg.addColorStop(1, 'rgba(255,246,220,0)');
    c.fillStyle = gg; c.fillRect(xb, y0, 30, h);
    // 手压折线（轻微起伏）
    c.beginPath();
    for (let y = y0; y <= y0 + h; y += 14) {
      const xx = xb + 1.4 * Math.sin(y * 0.019 + k * 1.3) + 0.8 * Math.sin(y * 0.061 + k);
      if (y === y0) c.moveTo(xx, y); else c.lineTo(xx, y);
    }
    c.strokeStyle = 'rgba(70,44,18,0.46)'; c.lineWidth = 2.0; c.stroke();
    c.beginPath();
    for (let y = y0; y <= y0 + h; y += 18) {
      const xx = xb - 2.2 + 1.1 * Math.sin(y * 0.021 + k * 0.7);
      if (y === y0) c.moveTo(xx, y); else c.lineTo(xx, y);
    }
    c.strokeStyle = 'rgba(255,246,220,0.38)'; c.lineWidth = 1.4; c.stroke();
    // 折角小磨损
    if (k % 2 === 0) {
      c.fillStyle = 'rgba(110,74,30,0.16)';
      c.beginPath(); c.ellipse(xb + 5, 300 + k * 37, 2.2, 26, 0.02, 0, TAU); c.fill();
    }
  }

  // 上下边缘旧化
  let eg = c.createLinearGradient(0, y0, 0, y0 + 110);
  eg.addColorStop(0, 'rgba(80,52,20,0.30)'); eg.addColorStop(1, 'rgba(80,52,20,0)');
  c.fillStyle = eg; c.fillRect(x0, y0, w, 110);
  eg = c.createLinearGradient(0, y0 + h - 130, 0, y0 + h);
  eg.addColorStop(0, 'rgba(70,44,16,0)'); eg.addColorStop(1, 'rgba(70,44,16,0.30)');
  c.fillStyle = eg; c.fillRect(x0, y0 + h - 130, w, 130);
  // 左右边缘暗角
  for (const [gx0, gx1] of [[x0, x0 + 26], [x0 + w - 26, x0 + w]]) {
    const hg = c.createLinearGradient(gx0, 0, gx1 === x0 + 26 ? gx1 : gx0, 0);
    hg.addColorStop(0, gx1 === x0 + 26 ? 'rgba(80,52,20,0.24)' : 'rgba(80,52,20,0)');
    hg.addColorStop(1, gx1 === x0 + 26 ? 'rgba(80,52,20,0)' : 'rgba(80,52,20,0.24)');
    c.fillStyle = hg; c.fillRect(gx0, y0, gx1 - gx0, h);
  }
}

// ============================================================================
// 中景：朱砂栏线 + 象形方块字带 + 历法神符 + 红黑几何路带
// ============================================================================

function rule(c, y, lw, alpha, x0 = CACHE_X - 20, x1 = CACHE_X + CACHE_W + 20, color = MAYA.red) {
  c.save();
  c.globalAlpha = alpha;
  c.strokeStyle = color; c.lineWidth = lw; c.lineCap = 'butt';
  c.beginPath();
  c.moveTo(x0, y + 0.8 * Math.sin(x0 * 0.03));
  for (let x = x0 + 40; x <= x1; x += 40) c.lineTo(x, y + 0.8 * Math.sin(x * 0.03));
  c.stroke();
  c.restore();
}

function vRule(c, x, y0, y1, lw, alpha) {
  c.save();
  c.globalAlpha = alpha;
  c.strokeStyle = MAYA.red; c.lineWidth = lw; c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x, y0);
  c.lineTo(x, y1);
  c.stroke();
  c.restore();
}

function paintRoad(c) {
  const x0 = CACHE_X; const x1 = CACHE_X + CACHE_W; const w = CACHE_W;
  c.save();
  // 朱砂路底
  c.fillStyle = '#a83228'; c.fillRect(x0, 842, w, CACHE_Y + CACHE_H - 842);
  // 顶部炭黑压边
  c.fillStyle = MAYA.ink; c.fillRect(x0, 840, w, 8);
  c.fillStyle = 'rgba(255,236,196,0.20)'; c.fillRect(x0, 848, w, 2);

  // ---- 带 A：朱砂底 + 炭黑回纹（step fret）
  for (let x = Math.floor(x0 / 72) * 72 - 72; x < x1 + 72; x += 72) {
    c.strokeStyle = MAYA.ink; c.lineWidth = 5.4; c.lineJoin = 'miter'; c.lineCap = 'butt';
    c.beginPath();
    c.moveTo(x + 8, 880); c.lineTo(x + 8, 856); c.lineTo(x + 58, 856); c.lineTo(x + 58, 875);
    c.lineTo(x + 22, 875); c.lineTo(x + 22, 864); c.lineTo(x + 44, 864);
    c.stroke();
    // 回纹间隙的赭金小菱形
    c.beginPath(); c.moveTo(x + 66, 862); c.lineTo(x + 70, 868); c.lineTo(x + 66, 874); c.lineTo(x + 62, 868); c.closePath();
    c.fillStyle = MAYA.ochre; c.fill();
  }
  // 分隔：赭金细带
  c.fillStyle = MAYA.ochre; c.fillRect(x0, 884, w, 6);
  c.fillStyle = MAYA.ink; c.fillRect(x0, 884, w, 1.4); c.fillRect(x0, 888.6, w, 1.4);

  // ---- 带 B：炭黑底 + 金边菱形链（红 / 玉相间）
  c.fillStyle = '#1d1611'; c.fillRect(x0, 890, w, 38);
  c.strokeStyle = MAYA.ochre; c.lineWidth = 2.6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x0, 909); c.lineTo(x1, 909); c.stroke();
  let di = 0;
  for (let x = Math.floor(x0 / 46) * 46 - 46; x < x1 + 46; x += 46) {
    c.beginPath(); c.moveTo(x, 909); c.lineTo(x + 23, 895); c.lineTo(x + 46, 909); c.lineTo(x + 23, 923); c.closePath();
    c.fillStyle = di % 3 === 0 ? MAYA.jade : '#b23327'; c.fill();
    c.strokeStyle = MAYA.ochreLight; c.lineWidth = 2.4; c.stroke();
    c.beginPath(); c.arc(x + 23, 909, 2.7, 0, TAU); c.fillStyle = MAYA.cream; c.fill();
    di += 1;
  }
  c.fillStyle = MAYA.ochre; c.fillRect(x0, 928, w, 6);
  c.fillStyle = MAYA.ink; c.fillRect(x0, 928, w, 1.4); c.fillRect(x0, 932.6, w, 1.4);

  // ---- 带 C：炭黑底 + 朱砂锯齿三角
  c.fillStyle = '#1d1611'; c.fillRect(x0, 934, w, 31);
  for (let x = Math.floor(x0 / 32) * 32 - 32; x < x1 + 32; x += 32) {
    c.beginPath(); c.moveTo(x, 964); c.lineTo(x + 16, 939); c.lineTo(x + 32, 964); c.closePath();
    c.fillStyle = '#b23327'; c.fill();
    c.beginPath(); c.moveTo(x + 16, 944); c.lineTo(x + 24, 958); c.lineTo(x + 8, 958); c.closePath();
    c.fillStyle = MAYA.ochre; c.fill();
  }
  c.fillStyle = MAYA.ochre; c.fillRect(x0, 965, w, 5);

  // ---- 带 D：炭黑底 + 朱砂点 / 赭金横（玛雅数字的节奏）
  c.fillStyle = '#1d1611'; c.fillRect(x0, 970, w, 40);
  for (let x = Math.floor(x0 / 62) * 62 - 62; x < x1 + 62; x += 62) {
    c.beginPath(); c.arc(x + 12, 988, 5.6, 0, TAU); c.fillStyle = '#c04533'; c.fill();
    c.beginPath(); traceRoundedRect(c, x + 26, 982, 28, 7, 3.5); c.fillStyle = MAYA.ochre; c.fill();
    c.beginPath(); traceRoundedRect(c, x + 26, 993, 28, 7, 3.5); c.fillStyle = '#c04533'; c.fill();
    c.beginPath(); c.arc(x + 12, 1003, 3.4, 0, TAU); c.fillStyle = MAYA.ochreLight; c.fill();
  }
  // 底部余量（供镜头轻推出血）
  c.fillStyle = '#1d1611'; c.fillRect(x0, 1008, w, CACHE_Y + CACHE_H - 1008);
  c.fillStyle = '#8f2a20'; c.fillRect(x0, 1016, w, 5);
  for (let x = Math.floor(x0 / 28) * 28; x < x1 + 28; x += 28) {
    c.beginPath(); c.arc(x + 12, 1034, 2.8, 0, TAU); c.fillStyle = 'rgba(217,164,65,0.6)'; c.fill();
  }
  c.fillStyle = '#8f2a20'; c.fillRect(x0, 1046, w, 4);

  // 磨旧：褪色斑与细划痕
  const wr = seededRandom('maya-road-wear-1200');
  for (let i = 0; i < 780; i += 1) {
    const wx = x0 + wr() * w; const wy = 843 + wr() * 212;
    const light = wr() < 0.5;
    c.fillStyle = light ? 'rgba(244,222,170,' + (0.03 + wr() * 0.10).toFixed(3) + ')' : 'rgba(25,16,10,' + (0.04 + wr() * 0.12).toFixed(3) + ')';
    c.fillRect(wx, wy, 1 + wr() * 5, 1 + wr() * 2.4);
  }
  c.strokeStyle = 'rgba(248,232,196,0.11)'; c.lineWidth = 1.2;
  for (let i = 0; i < 26; i += 1) {
    const sx = x0 + wr() * w; const sy = 848 + wr() * 160;
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + 16 + wr() * 46, sy + (wr() - 0.5) * 4); c.stroke();
  }
  // 路面顶部与纸面交界的暗影
  const sh = c.createLinearGradient(0, 840, 0, 862);
  sh.addColorStop(0, 'rgba(25,16,10,0.32)'); sh.addColorStop(1, 'rgba(25,16,10,0)');
  c.fillStyle = sh; c.fillRect(x0, 848, w, 14);
  c.restore();
}

function paintMid(c) {
  const x0 = CACHE_X; const w = CACHE_W;

  // ---- 顶部象形字带底：淡赭金纸洗
  const bg = c.createLinearGradient(0, 56, 0, 212);
  bg.addColorStop(0, '#e2c78e'); bg.addColorStop(0.32, '#f2e2b8'); bg.addColorStop(0.72, '#eed7a5'); bg.addColorStop(1, '#ddbf85');
  c.save(); c.globalAlpha = 0.96; c.fillStyle = bg; c.fillRect(x0, 56, w, 156); c.restore();
  c.strokeStyle = 'rgba(130,92,44,0.14)'; c.lineWidth = 1;
  for (let y = 66; y < 208; y += 7) { c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + w, y); c.stroke(); }
  // 极淡的方格底稿
  c.strokeStyle = 'rgba(178,51,39,0.16)'; c.lineWidth = 1;
  for (let x = Math.floor(x0 / GLYPH_PITCH) * GLYPH_PITCH; x < x0 + w + GLYPH_PITCH; x += GLYPH_PITCH) {
    c.beginPath(); c.moveTo(x, 64); c.lineTo(x, 204); c.stroke();
  }
  c.beginPath(); c.moveTo(x0, 134); c.lineTo(x0 + w, 134); c.stroke();

  // ---- 象形方块字：每页 6 列，规整排列
  const rnd = seededRandom('maya-glyph-table-1200');
  let prevTone = 0;
  for (let k = -2; k <= 4; k += 1) {
    const xb = PAGE0 + k * PAGE_W;
    if (xb > x0 + w + 30 || xb + PAGE_W < x0 - 30) { rnd(); rnd(); continue; }
    for (let i = 0; i < 6; i += 1) {
      const cx = xb + (i + 0.5) * GLYPH_PITCH;
      const variant = Math.floor(rnd() * GLYPH_COUNT);
      let tone = Math.floor(rnd() * 5);
      if (tone === prevTone) tone = (tone + 1 + Math.floor(rnd() * 3)) % 5;
      prevTone = tone;
      if (cx + 60 < x0 || cx - 60 > x0 + w) continue;
      drawGlyphBlock(c, cx, 134, 88, variant, tone);
    }
  }
  // 字带内的朱砂表线（在字块之上叠淡线，模拟抄本格线）
  for (let k = -2; k <= 4; k += 1) {
    const xb = PAGE0 + k * PAGE_W;
    for (let j = 1; j < 6; j += 1) vRule(c, xb + j * GLYPH_PITCH, 62, 204, 1.3, 0.42);
  }

  // ---- 顶部朱砂双边框
  rule(c, 52, 4.6, 0.92);
  rule(c, 60, 2.0, 0.8);
  rule(c, 205, 3.6, 0.95);
  rule(c, 212, 1.8, 0.8);

  // ---- 折页纵向朱砂栏线（每页交界处双线）
  for (let k = -1; k <= 4; k += 1) {
    const xb = PAGE0 + k * PAGE_W;
    if (xb < x0 - 30 || xb > x0 + w + 30) continue;
    vRule(c, xb - 7, 66, 840, 3.4, 0.9);
    vRule(c, xb + 7, 66, 840, 3.4, 0.9);
    vRule(c, xb - 12, 66, 840, 1.3, 0.55);
    vRule(c, xb + 12, 66, 840, 1.3, 0.55);
    // 栏线端部的小朱砂方点
    for (const yy of [70, 836]) {
      c.fillStyle = MAYA.red; c.fillRect(xb - 10, yy - 4, 20, 8);
      c.fillStyle = MAYA.ochreLight; c.fillRect(xb - 3, yy - 2, 6, 4);
    }
  }

  // ---- 历法日名圆徽小列（中景 1.0× 世界层）
  const mPitch = VIEW.width / 12;
  for (let i = -6; i <= 20; i += 1) {
    const cx = PAGE0 + (i + 0.5) * mPitch;
    if (cx < x0 - 50 || cx > x0 + w + 50) continue;
    drawDaySign(c, cx, 256, 24, i + 3);
  }
  // 小圆徽之间的金色小菱形连缀
  for (let i = -6; i <= 20; i += 1) {
    const cx = PAGE0 + i * mPitch;
    for (const off of [mPitch * 0.5]) {
      const px = cx + off; if (px < x0 - 20 || px > x0 + w + 20) continue;
      c.beginPath(); c.moveTo(px - 8, 256); c.lineTo(px, 250); c.lineTo(px + 8, 256); c.lineTo(px, 262); c.closePath();
      c.fillStyle = MAYA.red; c.fill();
    }
  }

  // ---- 大型历法轮盘（历法神符）：世界层，随卷轴 1.0× 移动
  const roundels = [-820, 62, 1078, 1940];
  for (const rx of roundels) {
    c.save();
    c.globalAlpha = 0.96;
    drawCalendarRoundel(c, rx, 668, 82);
    c.restore();
  }

  // ---- 路面上方的朱砂细边与小符点
  rule(c, 830, 2.2, 0.72);
  for (let x = Math.floor(x0 / 54) * 54; x < x0 + w + 54; x += 54) {
    c.beginPath(); c.arc(x + 18, 822, 3.2, 0, TAU); c.fillStyle = 'rgba(178,51,39,0.72)'; c.fill();
    c.beginPath(); c.arc(x + 40, 822, 2.0, 0, TAU); c.fillStyle = 'rgba(44,125,153,0.7)'; c.fill();
  }

  // ---- 红黑几何路带
  paintRoad(c);

  // ---- 统一旧化层：细颗粒与擦痕（在全部中景之上）
  const we = seededRandom('maya-mid-wear-1200');
  for (let i = 0; i < 560; i += 1) {
    const wx = x0 + we() * w; const wy = 56 + we() * 780;
    c.fillStyle = we() < 0.5 ? 'rgba(86,56,22,' + (0.02 + we() * 0.06).toFixed(3) + ')' : 'rgba(255,246,220,' + (0.03 + we() * 0.07).toFixed(3) + ')';
    c.fillRect(wx, wy, 1 + we() * 3, 1 + we() * 2);
  }
}

// ============================================================================
// 动态层：轮下投影、题卡（屏幕层）、右栏踏板计数器（屏幕层）
// ============================================================================

function drawContactShadows(ctx, pose) {
  const contacts = [pose.bike.contacts.rear, pose.bike.contacts.front];
  ctx.save();
  // 整车主影
  ctx.beginPath(); ctx.ellipse(pose.anchor.x, 849, 232, 13, 0, 0, TAU); ctx.fillStyle = 'rgba(29,22,17,0.13)'; ctx.fill();
  for (const c of contacts) {
    ctx.beginPath(); ctx.ellipse(c.x, 847, 96, 11, 0, 0, TAU); ctx.fillStyle = 'rgba(29,22,17,0.22)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(c.x + 3, 845.5, 64, 6.4, 0, 0, TAU); ctx.fillStyle = 'rgba(29,22,17,0.20)'; ctx.fill();
    // 扬起的赭金小尘点（位置随轮子不固定，随风向左飘——以轮心与时间做确定性相位）
    for (let i = 0; i < 4; i += 1) {
      const ph = (pose.t * 1.7 + i * 0.31 + (c.x % 7) * 0.11) % 1;
      ctx.beginPath(); ctx.arc(c.x - 26 - ph * 48, 842 - ph * 9, 2.6 * (1 - ph) + 0.7, 0, TAU);
      ctx.fillStyle = 'rgba(178,51,39,' + (0.26 * (1 - ph)).toFixed(3) + ')'; ctx.fill();
    }
  }
  ctx.restore();
}

function titleAlpha(local) {
  // 进入：0.08→0.5 淡入（local=0.5 恰为 1）；退出：5.5→5.86 淡出（local=5.5 仍完整可读）
  return smoothstep(0.08, 0.5, local) * (1 - smoothstep(5.5, 5.86, local));
}

/** 标题在“画框安全带”内：入框时画框线在 x=351.85，出框时在 x=648.15，标题全程随可视窗微调而不被裁切。 */
function titleLeft(local) {
  const rightEdge = local < 3 ? 1388.89 : 1388.89 - 296.296667 * (local - 3);
  return Math.min(360, rightEdge - 10 - 492);
}

function drawTitle(ctx, local) {
  const alpha = titleAlpha(local);
  if (alpha <= 0.003) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const x = titleLeft(local); const y = 40; const w = 492; const h = 168;
  // 题签羊皮纸底与双重朱砂框
  ctx.save();
  ctx.shadowColor = 'rgba(60,36,12,0.32)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6; ctx.shadowOffsetX = 0;
  ctx.beginPath(); traceRoundedRect(ctx, x, y, w, h, 16); ctx.fillStyle = '#f6e8c6'; ctx.fill();
  ctx.restore();
  ctx.beginPath(); traceRoundedRect(ctx, x, y, w, h, 16); ctx.strokeStyle = MAYA.ink; ctx.lineWidth = 5; ctx.stroke();
  ctx.beginPath(); traceRoundedRect(ctx, x + 7, y + 7, w - 14, h - 14, 11); ctx.strokeStyle = MAYA.red; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); traceRoundedRect(ctx, x + 12, y + 12, w - 24, h - 24, 8); ctx.strokeStyle = 'rgba(178,51,39,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  // 四角小方点
  for (const [dx, dy] of [[x + 20, y + 20], [x + w - 20, y + 20], [x + 20, y + h - 20], [x + w - 20, y + h - 20]]) {
    ctx.fillStyle = MAYA.red; ctx.fillRect(dx - 3, dy - 3, 6, 6);
  }
  // 左侧太阳神徽（日轮）
  drawDaySign(ctx, x + 58, y + 86, 36, 1);
  // 中文标题
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = '900 64px ' + FONT_ZH;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
  ctx.fillStyle = 'rgba(157,106,29,0.45)';
  ctx.fillText('玛雅抄本', x + 110 + 2.4, y + 77 + 2.6);
  ctx.fillStyle = MAYA.ink;
  ctx.fillText('玛雅抄本', x + 110, y + 77);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.restore();
  // 分隔短线
  ctx.strokeStyle = MAYA.red; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + 112, y + 95); ctx.lineTo(x + w - 28, y + 95); ctx.stroke();
  // 英文名 + 年代
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.font = '600 24px ' + FONT_EN;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '2.4px';
  ctx.fillStyle = MAYA.redDark;
  ctx.fillText('MAYA CODEX', x + 112, y + 126);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.textAlign = 'right';
  ctx.font = '700 24px ' + FONT_ZH;
  ctx.fillStyle = MAYA.ink;
  ctx.fillText('约1200', x + w - 26, y + 126);
  ctx.restore();
  // 底部一行小字：一本正经的抄本说明
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = '600 15px ' + FONT_ZH;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '1.6px';
  ctx.fillStyle = 'rgba(69,48,31,0.88)';
  ctx.fillText('抄本第七折 · 点横记账 · 一毫不差', x + 112, y + 150);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.restore();
  ctx.restore();
}

/** 记账栏在场景可见余段里的透明度：0.08→0.5 淡入；直到 local 6.05 仍完整，6.05→6.6 在退场画幅里淡出（让“6 = 一横一点”也被看到）。 */
function counterAlpha(local) {
  return smoothstep(0.08, 0.5, local) * (1 - smoothstep(6.05, 6.6, local));
}

/** 右栏位置：入框/中段钉右；出框时段贴着画框分隔线左滑，随后从主角身后滑到左侧空位，随退场画幅继续记账。 */
function counterX(local) {
  if (local < 3) return 1214;
  if (local < 4.15) {
    const rightEdge = 1388.89 - 296.296667 * (local - 3);
    return Math.min(1214, rightEdge - 164);
  }
  if (local < 4.55) {
    // 从主角身后滑到左侧空位：中途被鹈鹕遮住（计数器在主角之前绘制），不会压住主体。
    const u = smoothstep(4.15, 4.55, local);
    return 884.15 + (30 - 884.15) * u;
  }
  return 30;
}

/** 右栏：踏频记账栏（玛雅点=1，横=5，0..6 随 local 的 floor 实时递增）。 */
function drawPedalCounter(ctx, local, t) {
  const alpha = counterAlpha(local);
  if (alpha <= 0.003) return;
  const count = clamp(Math.floor(local + 1e-9), 0, 6);
  // 圈沿脉冲：刚跨过整数秒（记数 +1）时的高亮
  let pulse = 0;
  if (local >= 0 && local <= 6) {
    const phase = local - Math.floor(local);
    pulse = Math.pow(1 - clamp(phase / 0.30, 0, 1), 2);
  }
  const x0 = counterX(local);
  const y0 = 208; const w = 154; const h = 506;
  const cx = x0 + w / 2; const x1 = x0 + w; const y1 = y0 + h;
  ctx.save();
  ctx.globalAlpha = Math.max(0.001, alpha);
  // 栏底
  ctx.save();
  ctx.shadowColor = 'rgba(60,36,12,0.34)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6;
  ctx.beginPath(); traceRoundedRect(ctx, x0, y0, w, h, 14); ctx.fillStyle = '#f7ead0'; ctx.fill();
  ctx.restore();
  ctx.beginPath(); traceRoundedRect(ctx, x0, y0, w, h, 14); ctx.strokeStyle = MAYA.ink; ctx.lineWidth = 5; ctx.stroke();
  ctx.beginPath(); traceRoundedRect(ctx, x0 + 6.5, y0 + 6.5, w - 13, h - 13, 10); ctx.strokeStyle = MAYA.red; ctx.lineWidth = 2.6; ctx.stroke();
  // 栏顶日轮徽
  drawDaySign(ctx, cx, y0 + 46, 23, 9);
  // 栏题：踏板圈数
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = '900 29px ' + FONT_ZH;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '1.2px';
  ctx.fillStyle = MAYA.ink;
  ctx.fillText('踏板圈数', cx, y0 + 108);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '2.6px';
  ctx.font = '600 10.5px ' + FONT_EN;
  ctx.fillStyle = MAYA.redDark;
  ctx.fillText('PEDAL TURNS', cx + 1.2, y0 + 126);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.restore();
  // 朱砂细分隔
  ctx.strokeStyle = MAYA.red; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0 + 20, y0 + 138); ctx.lineTo(x1 - 20, y0 + 138); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 5, y0 + 138); ctx.lineTo(cx, y0 + 143); ctx.lineTo(cx + 5, y0 + 138); ctx.lineTo(cx, y0 + 133); ctx.closePath();
  ctx.fillStyle = MAYA.red; ctx.fill();

  // 数字展示区
  const sx = x0 + 14; const sy = y0 + 152; const sw = w - 28; const sh = 148;
  ctx.beginPath(); traceRoundedRect(ctx, sx, sy, sw, sh, 9);
  ctx.fillStyle = '#fdf3db'; ctx.fill();
  ctx.strokeStyle = 'rgba(178,51,39,0.8)'; ctx.lineWidth = 2.2; ctx.stroke();
  // 四角小点
  for (const [dx, dy] of [[sx + 9, sy + 9], [sx + sw - 9, sy + 9], [sx + 9, sy + sh - 9], [sx + sw - 9, sy + sh - 9]]) {
    ctx.beginPath(); ctx.arc(dx, dy, 2.2, 0, TAU); ctx.fillStyle = 'rgba(44,125,153,0.7)'; ctx.fill();
  }
  // 圈沿脉冲：内光晕 + 外扩金环 + 小光点
  if (pulse > 0.01) {
    ctx.save();
    ctx.globalAlpha = alpha * pulse;
    const gr = ctx.createRadialGradient(cx, sy + sh / 2, 10, cx, sy + sh / 2, 120);
    gr.addColorStop(0, 'rgba(240,190,80,0.42)'); gr.addColorStop(0.6, 'rgba(240,190,80,0.14)'); gr.addColorStop(1, 'rgba(240,190,80,0)');
    ctx.fillStyle = gr; ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeStyle = MAYA.ochre; ctx.lineWidth = 3 + pulse * 3.5;
    const grow = (1 - pulse) * 12;
    ctx.beginPath(); traceRoundedRect(ctx, sx - grow, sy - grow, sw + grow * 2, sh + grow * 2, 9 + grow); ctx.stroke();
    ctx.fillStyle = MAYA.red;
    for (let i = 0; i < 8; i += 1) {
      const a = i * TAU / 8 + 0.3;
      const rr = 76 + (1 - pulse) * 20;
      const px = cx + Math.cos(a) * rr; const py = sy + sh / 2 + Math.sin(a) * rr * 0.72;
      if (py < sy + 6 || py > sy + sh - 6 || px < sx + 8 || px > sx + sw - 8) continue;
      ctx.beginPath(); ctx.arc(px, py, 2.2 + pulse * 2.2, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  // 点横数字本体
  drawMayaNumeral(ctx, cx, sy + sh / 2, count, { scale: 1.05, color: MAYA.ink, highlight: MAYA.ochreLight, alpha: alpha });
  // 圈沿 +1 小标
  if (pulse > 0.02 && local > 0.01) {
    ctx.save();
    ctx.globalAlpha = alpha * pulse;
    ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
    ctx.font = '800 15px ' + FONT_ZH;
    ctx.fillStyle = MAYA.red;
    ctx.fillText('＋1 圈', sx + sw - 8, sy + 23 - (1 - pulse) * 5);
    ctx.restore();
  }

  // 现代注释：圈数
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = '700 19px ' + FONT_ZH;
  ctx.fillStyle = MAYA.inkSoft;
  ctx.fillText('（ ' + count + ' 圈 ）', cx, sy + sh + 26);
  ctx.restore();

  // 图例：点=1，横=5
  const ly = sy + sh + 44;
  ctx.strokeStyle = 'rgba(178,51,39,0.55)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x0 + 22, ly + 4); ctx.lineTo(x1 - 22, ly + 4); ctx.stroke();
  ctx.beginPath(); ctx.arc(x0 + 36, ly + 29, 7.5, 0, TAU); ctx.fillStyle = MAYA.ink; ctx.fill();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '700 17px ' + FONT_ZH; ctx.fillStyle = MAYA.inkSoft;
  ctx.fillText('一点 = 1', x0 + 54, ly + 30);
  ctx.beginPath(); traceRoundedRect(ctx, x0 + 27, ly + 53, 22, 8.5, 4.25); ctx.fillStyle = MAYA.ink; ctx.fill();
  ctx.fillText('一横 = 5', x0 + 54, ly + 58);
  // 说明小字
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = '600 14.5px ' + FONT_ZH; ctx.fillStyle = 'rgba(69,48,31,0.86)';
  ctx.fillText('曲柄每秒一圈', cx, ly + 94);
  ctx.fillText('点横如实记账', cx, ly + 114);
  // 底端小纹：五枚点与一横的小饰带
  ctx.save();
  ctx.strokeStyle = 'rgba(178,51,39,0.6)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x0 + 22, y1 - 30); ctx.lineTo(x1 - 22, y1 - 30); ctx.stroke();
  for (let i = 0; i < 5; i += 1) { ctx.beginPath(); ctx.arc(x0 + 42 + i * 17, y1 - 18, 2.8, 0, TAU); ctx.fillStyle = i < count ? MAYA.red : 'rgba(29,22,17,0.2)'; ctx.fill(); }
  ctx.restore();

  ctx.restore();
}

// ============================================================================
// 入口
// ============================================================================

/** 只贴当前可视窗口对应的缓存切片，避免每帧重采样整条 3800px 长卷。 */
function drawWorldSlice(c, cv, x0, y0, w, h, dx, shift = 1) {
  const left = VIEW.left - shift * dx - 64;
  const right = VIEW.right - shift * dx + 64;
  const vx0 = Math.max(x0, left); const vx1 = Math.min(x0 + w, right);
  if (vx1 <= vx0) return;
  c.drawImage(cv, vx0 - x0, 0, vx1 - vx0, h, vx0, y0, vx1 - vx0, h);
}

export function renderAt(ctx, env) {
  if (!ctx || !env || !env.pose) return;
  const pose = env.pose;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const t = Number.isFinite(env.t) ? env.t : 41 + local;
  const dx = Number.isFinite(env.dx) ? env.dx : 296.296667 * (3 - local);
  const cache = getCache();

  ctx.save();
  // 1) 树皮纸底（世界层 1.0×）
  if (cache.base) drawWorldSlice(ctx, cache.base, CACHE_X, CACHE_Y, CACHE_W, CACHE_H, dx);
  else paintPaper(ctx);
  // 2) 远景：神庙、羽蛇、日轮、卷云（0.42× 慢速视差，横向出血足够）
  if (cache.far) {
    withParallax(ctx, env, 0.42, (c) => drawWorldSlice(c, cache.far, FAR.x0, FAR.y0, FAR.w, FAR.h, dx, 0.42));
  } else {
    withParallax(ctx, env, 0.42, (c) => paintMayaFarStrip(c));
  }
  // 3) 中景：朱砂栏线、方块字、历法神符、红黑路带（世界层 1.0×）
  if (cache.mid) drawWorldSlice(ctx, cache.mid, CACHE_X, CACHE_Y, CACHE_W, CACHE_H, dx);
  else paintMid(ctx);
  // 4) 轮下光影（跟随 pose）
  drawContactShadows(ctx, pose);
  ctx.restore();

  // 5) 屏幕固定层：题卡与右栏踏板计数器（withScreenSpace 内使用屏幕逻辑坐标）。
  //    先画屏幕层、再画主角：记账栏在出框段从主角身后滑过时会被鹈鹕自然遮住，不会压住英雄主体。
  withScreenSpace(ctx, env, (c) => {
    drawTitle(c, local);
    drawPedalCounter(c, local, t);
  });
  // 6) 主角：env.pose 已平移 -dx，直接按 pose 世界坐标绘制即稳居屏幕 (500,842)
  ctx.save();
  drawMayaHero(ctx, pose);
  ctx.restore();
}
