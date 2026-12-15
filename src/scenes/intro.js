/**
 * 序幕（0–5 s）：一本正经的旧书插页。
 *
 * 0–2 s 是《鹈鹕骑行艺术通史》卷一的卷首版面：纸面、双线书框、衬线标题与一条角上的
 * 铅笔摹本小图。t=2.0 第二条字幕落满，同刻起版块 1 自右侧滑入；书页上的字迹淡去，
 * 同一张纸上显影出与共享 pose 对齐的等身铅笔鹈鹕。t=5 之后本场作为底图继续以 pose 作画，
 * 直到被版块 1 的移动画框完全覆盖（t=8）。
 *
 * 所有动画只依赖 env.local 与 env.pose；纸纹缓存只依赖固定种子，与时间无关。
 */

import {
  TAU, clamp, smoothstep, hash2, hashSeed, seededRandom, noise1, hexAlpha,
  FONT_ZH_SERIF, FONT_ZH_SANS, FONT_EN_SERIF, FONT_EN_SANS, FONT_MONO,
  makePaperGradient, traceRoundedRect, sampleQuadratic,
} from '../kit/index.js';
import { PENCIL_GRAPHITE, drawPencilPelican, drawStudyGuides, drawSpeedHatching } from './intro-pencil.js';

export const meta = { id: 'intro', titleZh: '序幕', titleEn: 'Prologue', era: '' };

/** 关键淡入淡出窗口（秒，Intro local）：供声画/QA 对齐。 */
export const INTRO_TIMINGS = Object.freeze({
  kickerIn: Object.freeze([0.04, 0.34]),
  line1In: Object.freeze([0.16, 0.54]),
  line1EnIn: Object.freeze([0.42, 0.82]),
  underlineIn: Object.freeze([0.5, 0.95]),
  sourceIn: Object.freeze([0.92, 1.32]),
  sketchReveal: Object.freeze([0.16, 1.72]),
  line2In: Object.freeze([1.46, 2.0]),
  line2EnIn: Object.freeze([1.66, 2.04]),
  titleOut: Object.freeze([2.46, 2.94]),
  sketchOut: Object.freeze([2.1, 2.72]),
  heroIn: Object.freeze([2.86, 3.5]),
  heroCaptionIn: Object.freeze([3.0, 3.46]),
});

const BLEED = { x: -620, y: -80, w: 2240, h: 1160 };
const FRAME = { x0: -300, x1: 1300, y0: 52, y1: 948 };

const INK = '#2b251f';
const INK_SOFT = '#463b2f';
const INK_MUTE = 'rgba(70,59,47,0.66)';
const INK_FAINT = 'rgba(70,59,47,0.46)';
const RULE = 'rgba(96,74,46,0.54)';
const RULE_FAINT = 'rgba(96,74,46,0.28)';
const VERMILION = '#9c3527';
const VERMILION_SOFT = 'rgba(156,53,39,0.82)';
const GOLD = '#9c7b45';
const KAI = '"KaiTi","STKaiti","Kaiti SC","FangSong","Noto Serif SC",serif';

/* ------------------------------------------------------------------ *
 * 文本辅助
 * ------------------------------------------------------------------ */

function paintText(ctx, text, x, y, options = {}) {
  const {
    font = '400 20px ' + FONT_ZH_SERIF,
    fill = INK,
    alpha = 1,
    align = 'left',
    baseline = 'top',
    ls = 0,
  } = options;
  if (!(alpha > 0.002)) return;
  ctx.save();
  try {
    ctx.globalAlpha *= alpha;
    ctx.font = font;
    ctx.fillStyle = fill;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    if ('letterSpacing' in ctx) ctx.letterSpacing = ls + 'px';
    ctx.fillText(text, x, y);
  } finally {
    ctx.restore();
  }
}

function textWidth(ctx, text, font, ls = 0) {
  ctx.save();
  try {
    ctx.font = font;
    if ('letterSpacing' in ctx) ctx.letterSpacing = ls + 'px';
    const m = ctx.measureText(text);
    return m && typeof m.width === 'number' && Number.isFinite(m.width) ? m.width : text.length * 16;
  } finally {
    ctx.restore();
  }
}

function roundRectFill(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
  else traceRoundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function roundRectStroke(ctx, x, y, w, h, r, stroke, lineWidth = 1) {
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
  else traceRoundedRect(ctx, x, y, w, h, r);
  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------------------------ *
 * 旧纸底：纸色渐变、逐像素细颗粒、纤维、霉斑与边缘压暗
 * ------------------------------------------------------------------ */

let paperCache;

function buildPaperCanvas() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const { x: ox, y: oy, w, h } = BLEED;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  if (!c) return null;

  // 底色：左上受光偏暖白，向右下缓慢泛黄
  const base = c.createLinearGradient(0, 0, w * 0.9, h);
  base.addColorStop(0, '#f9f3e5');
  base.addColorStop(0.42, '#f3ead5');
  base.addColorStop(0.78, '#ebdfc4');
  base.addColorStop(1, '#ddcba8');
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);

  // 逐像素细颗粒 + 低频云斑
  const img = c.getImageData(0, 0, w, h);
  const data = img.data;
  const seed = hashSeed('intro-paper-grain-v3');
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const fine = hash2(x, y, seed) - 0.5;
      const coarse = noise1(x * 0.008 + y * 0.002, seed + 3) * 0.6 + noise1(y * 0.013 - x * 0.004, seed + 7) * 0.4 - 0.5;
      const v = fine * 9 + coarse * 11;
      data[i] = clamp(data[i] + v, 0, 255);
      data[i + 1] = clamp(data[i + 1] + v * 0.94, 0, 255);
      data[i + 2] = clamp(data[i + 2] + v * 0.8, 0, 255);
    }
  }
  c.putImageData(img, 0, 0);

  // 纸纤维：短而淡的褐线、浅色麻筋
  const rnd = seededRandom('intro-paper-fibers-v2');
  c.lineCap = 'round';
  for (let i = 0; i < 980; i += 1) {
    const x = rnd() * w;
    const y = rnd() * h;
    const len = 5 + rnd() * 34;
    const ang = (rnd() - 0.5) * 0.9 + (rnd() < 0.16 ? (rnd() - 0.5) * 2.6 : 0);
    const bend = (rnd() - 0.5) * len * 0.4;
    const light = rnd() < 0.42;
    c.strokeStyle = light ? 'rgba(255,251,240,' + (0.08 + rnd() * 0.16).toFixed(3) + ')' : 'rgba(128,99,62,' + (0.035 + rnd() * 0.07).toFixed(3) + ')';
    c.lineWidth = 0.5 + rnd() * 0.85;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 - Math.sin(ang) * bend, y + Math.sin(ang) * len * 0.5 + Math.cos(ang) * bend, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    c.stroke();
  }

  // 霉斑：大小不一、边缘柔和的茶褐色晕
  for (let i = 0; i < 46; i += 1) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 4 + Math.pow(rnd(), 2.3) * 46;
    const a = 0.035 + rnd() * 0.075;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(146,104,56,' + a.toFixed(3) + ')');
    g.addColorStop(0.55, 'rgba(146,104,56,' + (a * 0.45).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(146,104,56,0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  for (let i = 0; i < 520; i += 1) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 0.45 + rnd() * 1.25;
    c.fillStyle = 'rgba(110,78,42,' + (0.05 + rnd() * 0.14).toFixed(3) + ')';
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }

  // 边缘压暗与柔和暗角
  let g = c.createLinearGradient(0, 0, 110, 0);
  g.addColorStop(0, 'rgba(88,60,28,0.20)'); g.addColorStop(1, 'rgba(88,60,28,0)');
  c.fillStyle = g; c.fillRect(0, 0, 110, h);
  g = c.createLinearGradient(w - 110, 0, w, 0);
  g.addColorStop(0, 'rgba(88,60,28,0)'); g.addColorStop(1, 'rgba(88,60,28,0.20)');
  c.fillStyle = g; c.fillRect(w - 110, 0, 110, h);
  g = c.createLinearGradient(0, 0, 0, 72);
  g.addColorStop(0, 'rgba(80,54,24,0.16)'); g.addColorStop(1, 'rgba(80,54,24,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, 72);
  g = c.createLinearGradient(0, h - 110, 0, h);
  g.addColorStop(0, 'rgba(80,54,24,0)'); g.addColorStop(1, 'rgba(80,54,24,0.20)');
  c.fillStyle = g; c.fillRect(0, h - 110, w, 110);
  g = c.createRadialGradient(w * 0.46, h * 0.43, 140, w * 0.46, h * 0.43, w * 0.72);
  g.addColorStop(0, 'rgba(70,46,20,0)');
  g.addColorStop(0.6, 'rgba(70,46,20,0.05)');
  g.addColorStop(1, 'rgba(70,46,20,0.24)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);

  // 受光面的一点暖白
  g = c.createRadialGradient(w * 0.34, h * 0.28, 10, w * 0.34, h * 0.28, 780);
  g.addColorStop(0, 'rgba(255,250,232,0.16)');
  g.addColorStop(0.55, 'rgba(255,250,232,0.05)');
  g.addColorStop(1, 'rgba(255,250,232,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  void ox; void oy;
  return canvas;
}

function getPaperCanvas() {
  if (paperCache !== undefined) return paperCache;
  try { paperCache = buildPaperCanvas(); } catch { paperCache = null; }
  return paperCache;
}

function drawPaper(ctx) {
  const cache = getPaperCanvas();
  if (cache) {
    ctx.drawImage(cache, BLEED.x, BLEED.y, BLEED.w, BLEED.h);
    return;
  }
  ctx.fillStyle = makePaperGradient(ctx, {
    x: BLEED.x, y: BLEED.y, width: BLEED.w, height: BLEED.h,
    light: '#f8f1e1', base: '#efe5ce', dark: '#dccba9', angle: 72,
  });
  ctx.fillRect(BLEED.x, BLEED.y, BLEED.w, BLEED.h);
}

/** 慢呼吸的受光：一盏看不见的台灯在纸面上轻轻移动。 */
function drawBreathingLight(ctx, local) {
  const lx = 430 + 42 * Math.sin(local * 0.55 + 0.4);
  const ly = 300 + 18 * Math.cos(local * 0.43);
  const g = ctx.createRadialGradient(lx, ly, 30, lx, ly, 760);
  g.addColorStop(0, 'rgba(255,247,224,0.10)');
  g.addColorStop(0.5, 'rgba(255,247,224,0.04)');
  g.addColorStop(1, 'rgba(255,247,224,0)');
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = g;
  ctx.fillRect(BLEED.x, BLEED.y, BLEED.w, BLEED.h);
  ctx.restore();
}

/* ------------------------------------------------------------------ *
 * 书页装帧：双线书框、角饰、页眉、页脚、收藏印
 * ------------------------------------------------------------------ */

function drawDiamond(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
}

function drawPageFurniture(ctx) {
  const w = FRAME.x1 - FRAME.x0;
  const h = FRAME.y1 - FRAME.y0;
  ctx.save();
  try {
    // 双线书框
    ctx.strokeStyle = RULE;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(FRAME.x0, FRAME.y0, w, h);
    ctx.strokeStyle = RULE_FAINT;
    ctx.lineWidth = 1;
    ctx.strokeRect(FRAME.x0 + 7, FRAME.y0 + 7, w - 14, h - 14);
    // 四角小饰
    for (const [cx, cy] of [[FRAME.x0, FRAME.y0], [FRAME.x1, FRAME.y0], [FRAME.x0, FRAME.y1], [FRAME.x1, FRAME.y1]]) {
      drawDiamond(ctx, cx, cy, 5.2, VERMILION_SOFT);
      drawDiamond(ctx, cx, cy, 2.2, '#f7f0df');
    }
    // 页眉：书名与卷一 / 英文书名
    paintText(ctx, '鹈鹕骑行艺术通史　卷一', -272, 86, { font: '600 21px ' + FONT_ZH_SERIF, fill: INK_SOFT, ls: 3, baseline: 'middle' });
    paintText(ctx, 'AN ILLUSTRATED HISTORY OF PELICANS ON BICYCLES', 1272, 88, { font: '600 13.5px ' + FONT_EN_SERIF, fill: INK_MUTE, ls: 3, align: 'right', baseline: 'middle' });
    // 页眉细线：从中断的菱形两侧展开
    ctx.strokeStyle = RULE_FAINT; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(-272, 112); ctx.lineTo(480, 112); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(520, 112); ctx.lineTo(1272, 112); ctx.stroke();
    drawDiamond(ctx, 494, 112, 3.2, GOLD); drawDiamond(ctx, 506, 112, 3.2, GOLD);
    drawDiamond(ctx, 500, 112, 1.7, VERMILION_SOFT);
    // 页脚
    ctx.strokeStyle = RULE_FAINT; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(-272, 904); ctx.lineTo(478, 904); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(522, 904); ctx.lineTo(1272, 904); ctx.stroke();
    drawDiamond(ctx, 500, 904, 3.4, GOLD);
    paintText(ctx, 'PROLEGOMENA · 序说', -272, 924, { font: '600 13px ' + FONT_EN_SERIF, fill: INK_FAINT, ls: 2.4, baseline: 'middle' });
    paintText(ctx, '— 1 —', 500, 925, { font: '500 15px ' + FONT_EN_SERIF, fill: INK_MUTE, ls: 1, align: 'center', baseline: 'middle' });
    paintText(ctx, '卷一 · 第一叶', 1272, 924, { font: '600 15px ' + FONT_ZH_SERIF, fill: INK_FAINT, ls: 2.4, align: 'right', baseline: 'middle' });
  } finally {
    ctx.restore();
  }
}

/** 收藏印：虚构馆藏朱印（右下角，随版块 1 滑入而自然被盖住）。 */
function drawCollectionSeal(ctx) {
  ctx.save();
  try {
    ctx.translate(1122, 806);
    ctx.rotate(-0.07);
    ctx.globalAlpha *= 0.62;
    ctx.fillStyle = 'rgba(156,53,39,0.06)';
    roundRectFill(ctx, -68, -32, 136, 64, 3, 'rgba(156,53,39,0.06)');
    ctx.strokeStyle = VERMILION;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(-68, -32, 136, 64, 3);
    else traceRoundedRect(ctx, -68, -32, 136, 64, 3);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.strokeRect(-62, -26, 124, 52);
    paintText(ctx, '虚构馆藏', 0, -3, { font: '700 23px ' + FONT_ZH_SERIF, fill: VERMILION, ls: 5, align: 'center', baseline: 'middle' });
    paintText(ctx, 'FICTIONAL ARCHIVE', 0, 21, { font: '600 7.6px ' + FONT_EN_SERIF, fill: VERMILION, ls: 1.2, align: 'center', baseline: 'middle' });
  } finally {
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ *
 * 卷首文字：两条字幕、英译与出处
 * ------------------------------------------------------------------ */

const TITLE = {
  x: -276,
  top1: 232,
  lineHeight: 88,
  size: 66,
  line1a: '人类自古以来就痴迷于',
  line1b: '画鹈鹕骑自行车。',
  line2: '——早在自行车被发明之前。',
  source: '——《鹈鹕骑行艺术通史》，卷一（虚构书名）',
  en1a: 'Since time immemorial, mankind has been obsessed',
  en1b: 'with painting pelicans riding bicycles.',
  en2: '— long before the bicycle was invented.',
};

function partialQuadratic(p0, p1, p2, segments, progress) {
  const out = [];
  const n = Math.max(2, Math.ceil(segments * clamp(progress, 0, 1)));
  for (let i = 0; i <= n; i += 1) {
    const u = (i / n) * clamp(progress, 0, 1);
    const v = 1 - u;
    out.push({
      x: v * v * p0.x + 2 * v * u * p1.x + u * u * p2.x,
      y: v * v * p0.y + 2 * v * u * p1.y + u * u * p2.y,
    });
  }
  return out;
}

function drawTitleBlock(ctx, local) {
  const out = 1 - smoothstep(2.46, 2.94, local);
  if (out <= 0.002) return;
  const F_TITLE = '700 ' + TITLE.size + 'px ' + FONT_ZH_SERIF;
  const F_TITLE_EN = 'italic 400 18.5px ' + FONT_EN_SERIF;
  const F_LINE2 = '500 49px ' + FONT_ZH_SERIF;
  const F_LINE2_EN = 'italic 400 18.5px ' + FONT_EN_SERIF;
  const F_SOURCE = '500 22px ' + FONT_ZH_SERIF;

  ctx.save();
  try {
    // 眉题：朱色竖条 + 「序说」 + PROLOGUE
    const kickIn = smoothstep(0.04, 0.34, local);
    if (kickIn > 0.002) {
      ctx.save();
      ctx.globalAlpha *= kickIn * out;
      ctx.fillStyle = VERMILION;
      ctx.fillRect(TITLE.x, 180, 6.5, 26);
      paintText(ctx, '序　说', TITLE.x + 22, 193, { font: '600 24px ' + FONT_ZH_SERIF, fill: INK_SOFT, ls: 5, baseline: 'middle' });
      paintText(ctx, 'PROLOGUE', TITLE.x + 124, 195, { font: '600 12.5px ' + FONT_EN_SERIF, fill: INK_FAINT, ls: 4.2, baseline: 'middle' });
      ctx.restore();
    }

    // 第一条字幕（两行排印）
    const in1 = smoothstep(0.16, 0.54, local);
    if (in1 > 0.002) {
      ctx.save();
      ctx.globalAlpha *= out;
      ctx.translate(0, (1 - in1) * 10);
      paintText(ctx, TITLE.line1a, TITLE.x, TITLE.top1, { font: F_TITLE, fill: INK, ls: 1.2, alpha: in1 });
      paintText(ctx, TITLE.line1b, TITLE.x, TITLE.top1 + TITLE.lineHeight, { font: F_TITLE, fill: INK, ls: 1.2, alpha: in1 });
      ctx.restore();
    }

    // 朱笔着重线：沿着第二行字脚扫过
    const under = smoothstep(0.5, 0.95, local);
    if (under > 0.002) {
      const w1b = textWidth(ctx, TITLE.line1b, F_TITLE, 1.2);
      const y0 = TITLE.top1 + TITLE.lineHeight + 76;
      const p0 = { x: TITLE.x - 4, y: y0 };
      const p1 = { x: TITLE.x + w1b * 0.52, y: y0 + 7 };
      const p2 = { x: TITLE.x + w1b - 26, y: y0 + 1.5 };
      const pts = partialQuadratic(p0, p1, p2, 28, under);
      ctx.save();
      ctx.globalAlpha *= out;
      ctx.strokeStyle = VERMILION_SOFT;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      ctx.globalAlpha *= 0.42;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pts[0].x + 6, pts[0].y - 5);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x + 6, pts[i].y - 5);
      ctx.stroke();
      if (under > 0.97) {
        ctx.globalAlpha /= 0.42;
        ctx.fillStyle = VERMILION_SOFT;
        ctx.beginPath(); ctx.arc(p2.x + 4, p2.y - 1, 3.4, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    // 第一句的英译（小号斜体，两行）
    const en1 = smoothstep(0.42, 0.82, local);
    if (en1 > 0.002) {
      ctx.save(); ctx.globalAlpha *= out;
      paintText(ctx, TITLE.en1a, TITLE.x - 2, 534, { font: F_TITLE_EN, fill: INK_MUTE, ls: 0.3, alpha: en1 });
      paintText(ctx, TITLE.en1b, TITLE.x - 2, 558, { font: F_TITLE_EN, fill: INK_MUTE, ls: 0.3, alpha: en1 });
      ctx.restore();
    }

    // 第二条字幕：t=2.0 强拍恰好落满
    const in2 = smoothstep(1.46, 2.0, local);
    if (in2 > 0.002) {
      ctx.save();
      ctx.globalAlpha *= out;
      ctx.translate((1 - in2) * 14, (1 - in2) * 5);
      paintText(ctx, TITLE.line2, TITLE.x + 82, 462, { font: F_LINE2, fill: '#342b23', ls: 1.6, alpha: in2 });
      ctx.restore();
    }
    const en2 = smoothstep(1.66, 2.04, local);
    if (en2 > 0.002) {
      ctx.save(); ctx.globalAlpha *= out;
      paintText(ctx, TITLE.en2, TITLE.x + 84, 598, { font: F_LINE2_EN, fill: INK_MUTE, ls: 0.3, alpha: en2 });
      ctx.restore();
    }

    // 小字出处
    const src = smoothstep(0.92, 1.32, local);
    if (src > 0.002) {
      ctx.save(); ctx.globalAlpha *= out;
      ctx.globalAlpha *= 0.9;
      paintText(ctx, TITLE.source, TITLE.x + 2, 652, { font: F_SOURCE, fill: INK_SOFT, ls: 0.8, alpha: src });
      ctx.restore();
    }
  } finally {
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ *
 * 角上的素描插图：胶带、摹本小图、图注与收藏印
 * ------------------------------------------------------------------ */

function drawTape(ctx, x, y, rotation, length, width) {
  const l = length * 0.5;
  const h = width * 0.5;
  ctx.save();
  try {
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.beginPath();
    ctx.moveTo(-l, -h + 1.4);
    ctx.lineTo(l, -h);
    for (let i = 0; i < 5; i += 1) {
      ctx.lineTo(l + (i % 2 === 0 ? 2.6 : 0), -h + ((i + 1) / 5) * width);
    }
    ctx.lineTo(-l, h);
    for (let i = 0; i < 5; i += 1) {
      ctx.lineTo(-l - (i % 2 === 0 ? 2.4 : 0), h - ((i + 1) / 5) * width);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -h, 0, h);
    g.addColorStop(0, 'rgba(224,207,163,0.82)');
    g.addColorStop(0.5, 'rgba(203,184,137,0.72)');
    g.addColorStop(1, 'rgba(226,208,164,0.80)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,100,66,0.30)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,251,233,0.28)';
    ctx.fillRect(-l + 6, -h + 3.4, length - 12, 3.4);
  } finally {
    ctx.restore();
  }
}

function drawSketchSeal(ctx, x, y, size, rotation) {
  ctx.save();
  try {
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.globalAlpha *= 0.78;
    ctx.strokeStyle = VERMILION;
    ctx.lineWidth = 2.4;
    ctx.strokeRect(-size / 2, -size / 2, size, size);
    ctx.lineWidth = 1;
    ctx.strokeRect(-size / 2 + 4, -size / 2 + 4, size - 8, size - 8);
    paintText(ctx, '摹', 0, -size * 0.22, { font: '700 ' + (size * 0.38).toFixed(1) + 'px ' + FONT_ZH_SERIF, fill: VERMILION, align: 'center', baseline: 'middle' });
    paintText(ctx, '本', 0, size * 0.24, { font: '700 ' + (size * 0.38).toFixed(1) + 'px ' + FONT_ZH_SERIF, fill: VERMILION, align: 'center', baseline: 'middle' });
  } finally {
    ctx.restore();
  }
}

function drawFleuron(ctx, x, y, alpha = 0.5, scale = 1) {
  ctx.save();
  try {
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = RULE;
    ctx.fillStyle = GOLD;
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(x - 96 * scale, y); ctx.lineTo(x - 18 * scale, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 18 * scale, y); ctx.lineTo(x + 96 * scale, y); ctx.stroke();
    drawDiamond(ctx, x, y, 6 * scale, GOLD);
    drawDiamond(ctx, x - 14 * scale, y, 2.4 * scale, GOLD);
    drawDiamond(ctx, x + 14 * scale, y, 2.4 * scale, GOLD);
  } finally {
    ctx.restore();
  }
}

function drawSketchPlate(ctx, env, local) {
  const inA = smoothstep(0.03, 0.34, local);
  const outA = 1 - smoothstep(2.1, 2.72, local);
  const alpha = inA * outA;
  if (alpha <= 0.002) return;
  const cx = 986; const cy = 352; const cw = 552; const ch = 440; const rot = -0.031;
  const pose = env.pose;
  const reveal = smoothstep(0.16, 1.72, local);
  ctx.save();
  try {
    ctx.globalAlpha *= alpha;
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    // 纸片的软投影
    roundRectFill(ctx, -cw / 2 + 10, -ch / 2 + 11, cw, ch, 4, 'rgba(66,44,20,0.10)');
    roundRectFill(ctx, -cw / 2 + 4, -ch / 2 + 5, cw, ch, 4, 'rgba(66,44,20,0.12)');
    // 画纸
    const cardG = ctx.createLinearGradient(-cw / 2, -ch / 2, cw / 2, ch / 2);
    cardG.addColorStop(0, '#fcf8ec');
    cardG.addColorStop(0.55, '#f7efde');
    cardG.addColorStop(1, '#eee2c9');
    roundRectFill(ctx, -cw / 2, -ch / 2, cw, ch, 3, cardG);
    // 淡淡的练习格线
    ctx.save();
    ctx.beginPath(); ctx.rect(-cw / 2, -ch / 2, cw, ch); ctx.clip();
    for (let y = -ch / 2 + 34; y < ch / 2; y += 24) {
      ctx.strokeStyle = 'rgba(104,126,148,0.075)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-cw / 2 + 6, y); ctx.lineTo(cw / 2 - 6, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(156,53,39,0.10)';
    ctx.beginPath(); ctx.moveTo(-cw / 2 + 36, -ch / 2); ctx.lineTo(-cw / 2 + 36, ch / 2); ctx.stroke();
    // 纸边微微泛黄
    const edge = ctx.createLinearGradient(0, -ch / 2, 0, ch / 2);
    edge.addColorStop(0, 'rgba(140,110,60,0.08)');
    edge.addColorStop(0.18, 'rgba(140,110,60,0)');
    edge.addColorStop(0.85, 'rgba(140,110,60,0)');
    edge.addColorStop(1, 'rgba(140,110,60,0.12)');
    ctx.fillStyle = edge; ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
    ctx.restore();
    roundRectStroke(ctx, -cw / 2 + 1, -ch / 2 + 1, cw - 2, ch - 2, 2.5, 'rgba(120,95,60,0.38)', 1.2);
    // 小图内容：按 pose 作画，逐段显影
    ctx.save();
    ctx.beginPath(); ctx.rect(-cw / 2 + 2.5, -ch / 2 + 2.5, cw - 5, ch - 5); ctx.clip();
    ctx.save();
    try {
      ctx.translate(-26, 150);
      ctx.scale(0.6, 0.6);
      ctx.translate(-500, -842);
      drawStudyGuides(ctx, pose, PENCIL_GRAPHITE, { alpha: 0.42, width: 1.75 });
      drawPencilPelican(ctx, pose, { look: PENCIL_GRAPHITE, alpha: 1, reveal, time: local });
    } finally {
      ctx.restore();
    }
    // 画边手写批注
    paintText(ctx, '铅笔 · 纸本', -cw / 2 + 24, -ch / 2 + 20, { font: '400 19px ' + KAI, fill: 'rgba(62,52,40,0.58)', ls: 1 });
    paintText(ctx, '摹自塔西里岩画', cw / 2 - 26, -ch / 2 + 22, { font: '400 17px ' + KAI, fill: 'rgba(62,52,40,0.52)', ls: 1, align: 'right' });
    // 手绘小箭头指向轮子
    ctx.save();
    ctx.strokeStyle = 'rgba(70,58,44,0.42)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cw / 2 - 74, -ch / 2 + 48); ctx.quadraticCurveTo(cw / 2 - 60, -ch / 2 + 76, cw / 2 - 60, -ch / 2 + 104); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cw / 2 - 66, -ch / 2 + 96); ctx.lineTo(cw / 2 - 60, -ch / 2 + 106); ctx.lineTo(cw / 2 - 53, -ch / 2 + 97); ctx.stroke();
    ctx.restore();
    // 朱印
    drawSketchSeal(ctx, cw / 2 - 52, ch / 2 - 52, 46, -0.08);
    ctx.restore();
    // 旧纸胶带
    drawTape(ctx, -cw / 2 + 16, -ch / 2 + 2, -0.64, 92, 24);
    drawTape(ctx, cw / 2 - 12, ch / 2 - 2, -0.64, 92, 24);
  } finally {
    ctx.restore();
  }

  // 图注（保持水平，位于画片正下方）
  ctx.save();
  try {
    ctx.globalAlpha *= alpha;
    const capY = cy + ch / 2 + 42;
    paintText(ctx, '图一 鹈鹕骑行图（摹本）', cx, capY, { font: '700 30px ' + FONT_ZH_SERIF, fill: INK, ls: 1.2, align: 'center' });
    paintText(ctx, 'Fig. 1 — Pelican Riding a Bicycle (a copy after the Tassili rock painting)', cx, capY + 44, { font: 'italic 400 16px ' + FONT_EN_SERIF, fill: INK_MUTE, ls: 0.2, align: 'center' });
    paintText(ctx, '摹自撒哈拉岩画 · 铅笔纸本', cx, capY + 74, { font: '400 17px ' + KAI, fill: 'rgba(62,52,40,0.55)', ls: 1.6, align: 'center' });
    drawFleuron(ctx, cx, capY + 118, 0.5, 0.8);
  } finally {
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ *
 * 等身铅笔图版：辅助线、居中铅笔鹈鹕、图注与说明
 * ------------------------------------------------------------------ */

function drawHeroPlate(ctx, env, local) {
  const pose = env.pose;
  const guideA = 0.62 * smoothstep(2.88, 3.42, local);
  if (guideA > 0.002) drawStudyGuides(ctx, pose, PENCIL_GRAPHITE, { alpha: guideA, width: 1.25 });

  const heroIn = smoothstep(2.86, 3.5, local);
  if (heroIn > 0.002) {
    drawSpeedHatching(ctx, PENCIL_GRAPHITE, pose, local, 0.36 * heroIn);
    drawPencilPelican(ctx, pose, {
      look: PENCIL_GRAPHITE,
      alpha: heroIn,
      reveal: 0.22 + 0.78 * heroIn,
      time: local,
    });
  }

  const capA = smoothstep(3.0, 3.46, local);
  if (capA <= 0.002) return;
  ctx.save();
  try {
    ctx.globalAlpha *= capA;
    // 图版题签（左上）
    ctx.fillStyle = VERMILION;
    ctx.fillRect(-276, 142, 5.5, 26);
    paintText(ctx, '图一 鹈鹕骑行图（摹本）', -258, 136, { font: '700 31px ' + FONT_ZH_SERIF, fill: INK, ls: 1.2 });
    ctx.strokeStyle = RULE_FAINT; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(-276, 184); ctx.lineTo(132, 184); ctx.stroke();
    paintText(ctx, 'Fig. 1 — Pelican Riding a Bicycle (a copy from the rock painting)', -276, 194, { font: 'italic 400 16px ' + FONT_EN_SERIF, fill: INK_MUTE, ls: 0.25 });
    // 图版说明（小字图表）
    paintText(ctx, '图 版 说 明', -276, 244, { font: '600 13px ' + FONT_ZH_SERIF, fill: INK_FAINT, ls: 3.4 });
    ctx.strokeStyle = RULE_FAINT; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-276, 264); ctx.lineTo(36, 264); ctx.stroke();
    const legend = [['轮径', 'R = 118'], ['轴距', '350'], ['踏频', '1.0 s / 圈'], ['摹本', '铅笔 · 纸本']];
    for (let i = 0; i < legend.length; i += 1) {
      const y = 276 + i * 24;
      paintText(ctx, legend[i][0], -276, y, { font: '500 15px ' + FONT_ZH_SERIF, fill: INK_MUTE, ls: 2 });
      paintText(ctx, legend[i][1], -206, y, { font: '500 14px ' + FONT_MONO, fill: 'rgba(70,59,47,0.58)', ls: 0.4 });
    }
    // 手写按语
    paintText(ctx, '按：其行止姿态，悉依原迹。', -274, 866, { font: '400 17px ' + KAI, fill: 'rgba(62,52,40,0.56)', ls: 1.2 });
    // 轴距标注
    paintText(ctx, '350', 500, 884, { font: '500 12.5px ' + FONT_EN_SANS, fill: 'rgba(70,59,47,0.55)', ls: 1.6, align: 'center' });
    paintText(ctx, 'R 118', 826, 690, { font: '500 12.5px ' + FONT_EN_SANS, fill: 'rgba(70,59,47,0.5)', ls: 1.2 });
    ctx.save();
    ctx.strokeStyle = 'rgba(70,59,47,0.32)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(830, 700); ctx.lineTo(782, 738); ctx.stroke();
    ctx.restore();
  } finally {
    ctx.restore();
  }
}

/** 纸面收边：极轻的暗角，让画面像被翻旧的书页。 */
function drawPaperVignette(ctx) {
  ctx.save();
  try {
    const g = ctx.createRadialGradient(500, 470, 280, 500, 470, 1120);
    g.addColorStop(0, 'rgba(52,34,14,0)');
    g.addColorStop(0.72, 'rgba(52,34,14,0.06)');
    g.addColorStop(1, 'rgba(52,34,14,0.26)');
    ctx.fillStyle = g;
    ctx.fillRect(BLEED.x, BLEED.y, BLEED.w, BLEED.h);
  } finally {
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ *
 * 入口
 * ------------------------------------------------------------------ */

export function renderAt(ctx, env) {
  if (!ctx || typeof ctx.fillRect !== 'function') throw new TypeError('intro.renderAt 需要 CanvasRenderingContext2D');
  if (!env || !env.pose || !env.pose.pelican || !env.pose.bike) throw new TypeError('intro.renderAt 需要包含 pose 的 env');
  const local = typeof env.local === 'number' && Number.isFinite(env.local) ? Math.max(0, env.local) : 0;
  ctx.save();
  try {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    drawPaper(ctx);
    drawBreathingLight(ctx, local);
    drawPageFurniture(ctx);
    drawTitleBlock(ctx, local);
    drawSketchPlate(ctx, env, local);
    drawHeroPlate(ctx, env, local);
    drawCollectionSeal(ctx);
    drawPaperVignette(ctx);
  } finally {
    ctx.restore();
  }
}

export default { meta, renderAt };
