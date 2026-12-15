/**
 * 玛雅抄本私有绘制库：调色板、象形方块字纹样库、玛雅点横数字、历法神符圆徽。
 * 全部为固定种子/索引驱动的确定性矢量绘制；不含随机数、外部素材与时间状态。
 */

import { TAU, traceRoundedRect } from '../kit/index.js';

export const MAYA = Object.freeze({
  paper: '#e8d2a2',
  paperLight: '#f5e6c2',
  paperMid: '#ecd8ab',
  paperDark: '#d3b27a',
  ink: '#1d1611',
  inkSoft: '#45301f',
  red: '#b23327',
  redDark: '#82221a',
  redLight: '#d35a40',
  blue: '#2c7d99',
  blueDark: '#1b5166',
  blueLight: '#77b7c5',
  ochre: '#d9a441',
  ochreDark: '#9d6a1d',
  ochreLight: '#f0d189',
  jade: '#4c9483',
  jadeDark: '#2b6258',
  cream: '#f8eccf',
});

/** 象形方块字的五套平涂配色：底色 / 主纹色 / 点缀色。 */
export const GLYPH_TONES = Object.freeze([
  { bg: '#e3b055', fg: '#20170f', ac: '#a93025' },
  { bg: '#2c7d99', fg: '#f7e8c4', ac: '#e8b04a' },
  { bg: '#b83a2c', fg: '#f8ecd0', ac: '#e8b04a' },
  { bg: '#f2e2ba', fg: '#1d1611', ac: '#2c7d99' },
  { bg: '#4e9487', fg: '#f7e8c4', ac: '#b83a2c' },
]);

// ---------- 100 单位方块坐标内的小工具（全部圆头圆角） ----------

function line(c, pts, color, w = 5.5, closed = false) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i][0], pts[i][1]);
  if (closed) c.closePath();
  c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
  c.stroke();
}

function curve(c, pts, color, w = 5.5) {
  // pts = [x0,y0, cx1,cy1, cx2,cy2, x1,y1] 单段三次贝塞尔
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  c.bezierCurveTo(pts[2], pts[3], pts[4], pts[5], pts[6], pts[7]);
  c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
  c.stroke();
}

function shape(c, pts, fill, stroke = null, w = 4.5, smooth = true) {
  c.beginPath();
  if (smooth && pts.length > 3) {
    // Catmull-Rom→Bezier，闭合
    const n = pts.length;
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i += 1) {
      const p0 = pts[(i - 1 + n) % n]; const p1 = pts[i]; const p2 = pts[(i + 1) % n]; const p3 = pts[(i + 2) % n];
      c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
        p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
    c.closePath();
  } else {
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
  }
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
}

function dot(c, x, y, r, fill, stroke = null, w = 3) {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); }
}

function spiral(c, cx, cy, r0, r1, turns, color, w = 5, start = -0.4) {
  c.beginPath();
  const steps = Math.max(14, Math.round(turns * 22));
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps; const ang = start + u * turns * TAU; const r = r0 + (r1 - r0) * u;
    const x = cx + Math.cos(ang) * r; const y = cy + Math.sin(ang) * r;
    if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
}

// ---------- 20 个象形方块字纹样（在 -50..50 的 100 盒内绘制） ----------

const DESIGNS = [
  // 0 侧脸人头：象形文字里最常见的人面
  (c, fg, ac, bg) => {
    shape(c, [[-26, -8], [-18, -26], [4, -32], [24, -22], [30, -4], [22, 10], [8, 12], [12, 22], [4, 30], [-10, 28], [-22, 16]], ac, fg, 5);
    dot(c, 6, -8, 10, bg, fg, 4.5); dot(c, 8, -7, 3.6, fg);
    line(c, [[-14, 6], [-6, 0]], fg, 4);
    line(c, [[-6, 22], [4, 24]], fg, 4);
    line(c, [[-26, -16], [8, -23], [26, -15]], fg, 5);
    dot(c, -17, 22, 3, fg); dot(c, -22, 30, 3, fg);
  },
  // 1 Kin 太阳：四瓣花 + 中心四圆
  (c, fg, ac, bg) => {
    for (const [dx, dy] of [[0, -26], [0, 26], [-26, 0], [26, 0]]) {
      shape(c, [[dx, dy - 12], [dx + 10, dy], [dx, dy + 12], [dx - 10, dy]], ac, fg, 4.5, false);
    }
    dot(c, 0, 0, 13, bg, fg, 5); dot(c, 0, 0, 5, ac);
    dot(c, -7, -8, 3.6, fg); dot(c, 7, -8, 3.6, fg); dot(c, -7, 8, 3.6, fg); dot(c, 7, 8, 3.6, fg);
  },
  // 2 天穹：天带 + 三连点 + 云卷
  (c, fg, ac, bg) => {
    shape(c, [[-32, -26], [30, -30], [34, -12], [-32, -8]], fg, fg, 4, false);
    dot(c, -16, 10, 6, ac); dot(c, 2, 8, 6, ac); dot(c, 20, 10, 6, ac);
    spiral(c, -10, 30, 2, 15, 1.35, fg, 5, 1.1);
    spiral(c, 20, 30, 2, 12, 1.2, ac, 4.5, 2.2);
  },
  // 3 Ajaw 太阳神：圆角神徽 + 瞳孔 + 双点
  (c, fg, ac, bg) => {
    c.beginPath(); traceRoundedRect(c, -27, -24, 54, 50, 17); c.fillStyle = bg; c.fill(); c.strokeStyle = fg; c.lineWidth = 5; c.stroke();
    dot(c, 0, -2, 13, ac, fg, 4); dot(c, 0, -2, 5, fg); dot(c, -4, -6, 2.4, bg);
    line(c, [[-14, 18], [0, 13], [14, 18]], fg, 4.5);
    line(c, [[0, -24], [0, -36]], fg, 5); dot(c, 0, -39, 4.2, ac, fg, 2.5);
    dot(c, -24, 24, 3.4, fg); dot(c, 24, 24, 3.4, fg);
  },
  // 4 水纹：螺旋卷 + 水滴
  (c, fg, ac, bg) => {
    spiral(c, -6, 2, 3, 27, 1.5, fg, 5.5, 0.5);
    spiral(c, 22, 24, 2, 11, 1.1, ac, 4.5, 3.4);
    dot(c, -26, -26, 6, ac); dot(c, -10, -30, 4, fg); dot(c, 12, -25, 6, ac); dot(c, 26, -16, 3.6, fg);
    curve(c, [-30, 28, -22, 20, -16, 30, -4, 32], ac, 4.5);
  },
  // 5 玉米：穗 + 籽粒 + 双叶
  (c, fg, ac, bg) => {
    shape(c, [[0, -32], [15, -18], [17, 6], [8, 24], [0, 30], [-8, 24], [-17, 6], [-15, -18]], ac, fg, 4.5);
    for (let r = 0; r < 4; r += 1) for (let q = 0; q < 3; q += 1) {
      const x = (q - 1) * 8 + (r % 2 ? 2 : -2); const y = -18 + r * 10;
      if (Math.abs(x) < 11 - Math.max(0, r - 1)) dot(c, x, y, 2.4, fg);
    }
    curve(c, [-8, 24, -35, 12, -36, 32, -28, 38], fg, 5);
    curve(c, [8, 24, 35, 12, 36, 32, 28, 38], fg, 5);
    line(c, [[-30, 32], [-32, 40]], fg, 4); line(c, [[30, 32], [32, 40]], fg, 4);
  },
  // 6 羽蛇：S 形身 + 开口蛇首 + 分叉舌
  (c, fg, ac, bg) => {
    curve(c, [-34, 26, -18, -6, 8, 34, 24, -2], fg, 9);
    curve(c, [-30, 22, -16, 8, 6, 34, 22, 2], ac, 3);
    dot(c, 26, -12, 13, bg, fg, 4.5);
    dot(c, 29, -14, 4, fg);
    shape(c, [[16, -4], [46, -4], [40, 6], [20, 8]], fg, fg, 3, false);
    shape(c, [[20, 4], [40, 6], [36, 16], [22, 14]], ac, fg, 3.5, false);
    line(c, [[26, 8], [24, 14]], bg, 3);
    line(c, [[32, 8], [31, 13]], bg, 3);
    line(c, [[44, 1], [52, -4], [54, 2], [52, 6], [56, 10]], ac, 3.5);
    for (const [x, y] of [[-28, 30], [-20, 34], [40, 18]]) dot(c, x, y, 3.4, fg);
  },
  // 7 死亡之眼：半闭眼 + 三圆 + 下弧
  (c, fg, ac, bg) => {
    curve(c, [-30, 0, -16, -22, 16, -22, 30, 0], fg, 6);
    line(c, [[-30, 0], [30, 0]], fg, 5);
    dot(c, 0, 12, 9, ac, fg, 4); dot(c, 0, 12, 3.2, fg);
    dot(c, -22, 22, 5, fg); dot(c, 0, 28, 5, fg); dot(c, 22, 22, 5, fg);
    line(c, [[-22, -24], [-12, -30]], fg, 4); line(c, [[22, -24], [12, -30]], fg, 4);
  },
  // 8 月亮：新月 + 兔眼三圆
  (c, fg, ac, bg) => {
    shape(c, [[-22, -26], [8, -28], [-4, -10], [-4, 10], [8, 28], [-22, 26], [-30, 0]], ac, fg, 5);
    dot(c, 14, -8, 7, bg, fg, 4); dot(c, 14, -8, 2.6, fg);
    dot(c, 26, 12, 4, fg); dot(c, 8, 26, 4, fg);
    curve(c, [10, 4, 18, 2, 22, 6, 26, 4], fg, 4);
  },
  // 9 星：四芒星 + 环点
  (c, fg, ac, bg) => {
    shape(c, [[0, -32], [9, -9], [32, 0], [9, 9], [0, 32], [-9, 9], [-32, 0], [-9, -9]], ac, fg, 4.5, false);
    dot(c, 0, 0, 5.5, fg);
    for (let i = 0; i < 4; i += 1) { const a = Math.PI / 4 + i * Math.PI / 2; dot(c, Math.cos(a) * 27, Math.sin(a) * 27, 3.8, fg); }
  },
  // 10 手：四指 + 掌纹螺旋
  (c, fg, ac, bg) => {
    shape(c, [[-18, 30], [-24, 2], [-22, -10], [-10, -6], [-8, 8], [-10, -30], [-2, -34], [2, -34], [6, 8], [6, -30], [15, -30], [18, 10], [22, -8], [31, -4], [26, 26], [12, 34]], ac, fg, 4.5);
    spiral(c, 0, 10, 2, 11, 1.3, fg, 4.2, 0.8);
  },
  // 11 屋：层檐 + 门洞 + 两点
  (c, fg, ac, bg) => {
    shape(c, [[-34, -8], [-22, -30], [22, -30], [34, -8]], fg, fg, 4, false);
    shape(c, [[-28, -6], [28, -6], [28, 26], [-28, 26]], ac, fg, 5, false);
    shape(c, [[-10, 26], [-10, 4], [0, -4], [10, 4], [10, 26]], bg, fg, 4.5, false);
    line(c, [[-34, 32], [34, 32]], fg, 5);
    dot(c, -20, 12, 3.6, fg); dot(c, 20, 12, 3.6, fg);
  },
  // 12 山岳：三瓣山 + 云卷
  (c, fg, ac, bg) => {
    shape(c, [[-34, 28], [-32, 2], [-22, -6], [-16, -24], [-4, -30], [2, -12], [10, -30], [22, -24], [24, -2], [34, 4], [34, 28]], ac, fg, 5);
    spiral(c, -10, 14, 2, 11, 1.2, fg, 4.5, 2.4);
    spiral(c, 16, 16, 2, 9, 1.1, fg, 4.2, 4.0);
    dot(c, -26, -34, 3.6, fg); dot(c, 0, -38, 3.6, fg); dot(c, 28, -32, 3.6, fg);
  },
  // 13 贝螺（玛雅零的意象）：螺纹壳
  (c, fg, ac, bg) => {
    shape(c, [[-30, 18], [-34, -4], [-20, -26], [4, -32], [28, -20], [34, 2], [22, 24], [-4, 30], [-22, 28]], ac, fg, 5);
    spiral(c, 0, 0, 2, 20, 1.5, fg, 5, 0.2);
    line(c, [[20, 22], [26, 34]], fg, 5); line(c, [[-10, 28], [-12, 38]], fg, 5); line(c, [[10, 28], [12, 38]], fg, 5);
  },
  // 14 鹿：鹿首 + 分叉角
  (c, fg, ac, bg) => {
    shape(c, [[-24, 28], [-26, 0], [-14, -12], [4, -14], [12, 0], [22, 8], [30, 10], [22, 16], [12, 22], [0, 30]], ac, fg, 4.5);
    dot(c, -4, 0, 4.2, fg); dot(c, -5.5, -1.5, 1.4, bg);
    line(c, [[-14, -12], [-20, -28], [-30, -36]], fg, 5); line(c, [[-21, -27], [-12, -36]], fg, 4.5); line(c, [[-25, -31], [-34, -28]], fg, 4.5);
    line(c, [[2, -14], [8, -26], [4, -38]], fg, 5); line(c, [[7, -26], [18, -30]], fg, 4.5);
    line(c, [[16, 12], [20, 16]], bg, 3.5);
  },
  // 15 神鸟（绿咬鹃）：长尾羽 + 钩喙
  (c, fg, ac, bg) => {
    shape(c, [[-24, 20], [-30, 0], [-16, -18], [6, -20], [20, -8], [30, -4], [24, 6], [10, 8], [4, 22], [-8, 28]], ac, fg, 4.5);
    dot(c, 0, -6, 5.4, bg, fg, 3.5); dot(c, 1, -6, 2.2, fg);
    line(c, [[-22, 14], [-38, 28], [-30, 34]], fg, 5.5); line(c, [[-14, 20], [-28, 38], [-16, 40]], fg, 5); line(c, [[-6, 22], [-12, 38], [-2, 42]], ac, 4.5);
    shape(c, [[22, -4], [36, 0], [28, 8]], fg, fg, 3, false);
    curve(c, [[8, 22, 16, 16, 22, 24, 30, 20]], fg, 4);
  },
  // 16 风：T 形吐息卷
  (c, fg, ac, bg) => {
    shape(c, [[-32, -26], [32, -26], [32, -12], [8, -12], [8, 26], [-8, 26], [-8, -12], [-32, -12]], fg, fg, 4, false);
    spiral(c, 22, 6, 2, 13, 1.2, ac, 5, 5.0);
    spiral(c, -22, 14, 2, 11, 1.15, ac, 4.5, 2.4);
    dot(c, -20, 32, 4, fg); dot(c, 20, 32, 4, fg);
  },
  // 17 美洲豹：圆首 + 耳 + 獠牙
  (c, fg, ac, bg) => {
    shape(c, [[-26, -22], [-12, -32], [0, -22], [12, -32], [26, -22], [28, 4], [14, 24], [0, 28], [-14, 24], [-28, 4]], ac, fg, 4.5);
    dot(c, -11, -6, 6, bg, fg, 3.5); dot(c, 11, -6, 6, bg, fg, 3.5); dot(c, -10, -5, 2.4, fg); dot(c, 12, -5, 2.4, fg);
    shape(c, [[-6, 6], [6, 6], [0, 12]], fg, fg, 3, false);
    line(c, [[-10, 14], [-6, 20], [-2, 14]], bg, 3.5); line(c, [[10, 14], [6, 20], [2, 14]], bg, 3.5);
    dot(c, -19, 10, 2.4, fg); dot(c, 19, 10, 2.4, fg);
  },
  // 18 火：火舌 + 三点
  (c, fg, ac, bg) => {
    shape(c, [[0, -34], [14, -10], [26, -14], [28, 12], [16, 28], [0, 32], [-16, 28], [-28, 12], [-26, -8], [-14, -12]], ac, fg, 4.5);
    shape(c, [[0, -12], [10, 4], [8, 16], [0, 22], [-8, 16], [-10, 4]], bg, fg, 3.5);
    dot(c, -24, -28, 4.5, fg); dot(c, 24, -28, 4.5, fg); dot(c, 0, -40, 4, ac);
  },
  // 19 玉米神：头带 + 三叶芽
  (c, fg, ac, bg) => {
    shape(c, [[-24, -10], [-26, 14], [-14, 30], [4, 32], [20, 22], [26, 2], [20, -14], [4, -22], [-12, -22]], ac, fg, 4.5);
    line(c, [[-26, -8], [0, -16], [24, -10]], fg, 7);
    dot(c, -8, 2, 5, bg, fg, 3.2); dot(c, 10, 0, 5, bg, fg, 3.2); dot(c, -7, 3, 2, fg); dot(c, 11, 1, 2, fg);
    line(c, [[-4, 16], [8, 14]], fg, 4.5);
    shape(c, [[-2, -18], [-8, -34], [2, -28]], ac, fg, 3.5, false); shape(c, [[4, -18], [14, -32], [12, -20]], ac, fg, 3.5, false); shape(c, [[-6, -16], [-20, -26], [-16, -16]], ac, fg, 3.5, false);
  },
];

export const GLYPH_COUNT = DESIGNS.length;

/**
 * 画一个完整的玛雅象形方块字（含外框、底色、纹样）。
 * 以 (cx, cy) 为方块中心，size 为外框边长。
 */
export function drawGlyphBlock(c, cx, cy, size, variant, toneIndex = 0) {
  const tone = GLYPH_TONES[((toneIndex % GLYPH_TONES.length) + GLYPH_TONES.length) % GLYPH_TONES.length];
  c.save();
  c.translate(cx, cy);
  c.scale(size / 100, size / 100);
  // 方块底：略不规则的圆角方形（维持圆润毛笔感）
  c.beginPath();
  traceRoundedRect(c, -47, -47, 94, 94, 13);
  c.fillStyle = tone.bg; c.fill();
  c.lineWidth = 6.4; c.strokeStyle = MAYA.ink; c.lineJoin = 'round'; c.stroke();
  c.beginPath();
  traceRoundedRect(c, -40.5, -40.5, 81, 81, 8);
  c.lineWidth = 1.6; c.strokeStyle = tone.fg; c.globalAlpha = 0.55; c.stroke(); c.globalAlpha = 1;
  // 四角填格小圆点，像抄本里的点记
  for (const [dx, dy] of [[-38, -38], [38, -38], [-38, 38], [38, 38]]) dot(c, dx, dy, 2.1, tone.fg, null, 0);
  // 纹样缩放居中
  c.save();
  c.scale(0.86, 0.86);
  DESIGNS[((variant % DESIGNS.length) + DESIGNS.length) % DESIGNS.length](c, tone.fg, tone.ac, tone.bg);
  c.restore();
  c.restore();
}

/** 仅绘制纹样本体（无外框），供历法神符等场景复用；在 -50..50 坐标盒内。 */
export function drawGlyphMotif(c, variant, fg, ac, bg) {
  DESIGNS[((variant % DESIGNS.length) + DESIGNS.length) % DESIGNS.length](c, fg, ac, bg);
}

/**
 * 玛雅点（1）横（5）数字。n ∈ [0, 6]。
 * 以 (cx, cy) 为数字块中心；0 为空（不绘制任何点横）。
 * opts: { color, highlight, alpha, scale }
 */
export function drawMayaNumeral(c, cx, cy, n, opts = {}) {
  const value = Math.max(0, Math.min(6, Math.round(n)));
  if (value === 0) return;
  const color = opts.color || MAYA.ink;
  const hi = opts.highlight || MAYA.ochreLight;
  const scale = opts.scale || 1;
  const dots = value % 5;
  const bars = Math.floor(value / 5);
  const dotR = 13.5 * scale;
  const dotStep = 34 * scale;
  const barW = 86 * scale;
  const barH = 15 * scale;
  const barGap = 5 * scale;
  const barsH = bars > 0 ? bars * barH + (bars - 1) * barGap + 12 * scale : 0;
  const dotsH = dots > 0 ? (dots - 1) * dotStep + dotR * 2 : 0;
  const total = dotsH + barsH;
  let top = cy - total / 2;
  c.save();
  c.globalAlpha = (c.globalAlpha ?? 1) * (opts.alpha ?? 1);
  // 点：自上而下竖排
  for (let i = 0; i < dots; i += 1) {
    const y = top + dotR + i * dotStep;
    c.beginPath(); c.arc(cx, y, dotR, 0, TAU); c.fillStyle = color; c.fill();
    c.beginPath(); c.arc(cx - dotR * 0.3, y - dotR * 0.34, dotR * 0.28, 0, TAU); c.fillStyle = hi; c.globalAlpha *= 0.55; c.fill(); c.globalAlpha /= 0.55;
  }
  // 横
  for (let i = 0; i < bars; i += 1) {
    const y = top + dotsH + 8 * scale + i * (barH + barGap);
    c.beginPath(); traceRoundedRect(c, cx - barW / 2, y, barW, barH, barH / 2); c.fillStyle = color; c.fill();
    c.beginPath(); traceRoundedRect(c, cx - barW / 2 + barH * 0.55, y + barH * 0.28, barW - barH * 1.1, barH * 0.22, barH * 0.11); c.fillStyle = hi; c.globalAlpha *= 0.42; c.fill(); c.globalAlpha /= 0.42;
  }
  c.restore();
}

/**
 * 圆形历法神符徽章：朱砂外环、赭黄内盘、黑色象形纹样，外圈太阳光芒点。
 */
export function drawDaySign(c, cx, cy, r, variant, opts = {}) {
  c.save();
  c.translate(cx, cy);
  // 光芒小点
  const rays = 8;
  for (let i = 0; i < rays; i += 1) {
    const a = i * TAU / rays + 0.2;
    dot(c, Math.cos(a) * (r + 6), Math.sin(a) * (r + 6), Math.max(2, r * 0.09), i % 2 ? MAYA.ochre : MAYA.red, MAYA.ink, 1.6);
  }
  dot(c, 0, 0, r, MAYA.red, MAYA.ink, Math.max(3, r * 0.09));
  dot(c, 0, 0, r * 0.82, MAYA.ochre, MAYA.ink, Math.max(2, r * 0.05));
  // 十二小刻度
  for (let i = 0; i < 12; i += 1) {
    const a = i * TAU / 12;
    dot(c, Math.cos(a) * r * 0.91, Math.sin(a) * r * 0.91, Math.max(1.5, r * 0.045), i % 3 === 0 ? MAYA.cream : MAYA.ink);
  }
  c.scale((r * 0.62) / 50, (r * 0.62) / 50);
  drawGlyphMotif(c, variant, MAYA.ink, MAYA.red, MAYA.ochre);
  c.restore();
}

/**
 * 大型历法轮盘：外圈二十日名小格、中圈点横与朱砂环、内盘太阳神面。
 */
export function drawCalendarRoundel(c, cx, cy, r) {
  c.save();
  c.translate(cx, cy);
  // 底盘
  dot(c, 0, 0, r, MAYA.ochre, MAYA.ink, 5);
  dot(c, 0, 0, r * 0.93, MAYA.ochreLight, MAYA.ink, 2.2);
  // 外圈 20 格日名
  const n = 20;
  for (let i = 0; i < n; i += 1) {
    const a = i * TAU / n - Math.PI / 2;
    const rr = r * 0.82;
    const x = Math.cos(a) * rr; const y = Math.sin(a) * rr;
    c.save();
    c.translate(x, y); c.rotate(a + Math.PI / 2);
    const w = r * 0.205; const h = r * 0.19;
    c.beginPath(); traceRoundedRect(c, -w / 2, -h / 2, w, h, w * 0.22);
    c.fillStyle = i % 2 ? MAYA.cream : MAYA.ochreLight; c.fill();
    c.strokeStyle = MAYA.ink; c.lineWidth = Math.max(1.6, r * 0.022); c.stroke();
    c.save(); c.scale((w * 0.78) / 100, (h * 0.78) / 100);
    drawGlyphMotif(c, i, MAYA.ink, MAYA.red, MAYA.cream);
    c.restore();
    c.restore();
  }
  // 中圈朱砂环
  c.beginPath(); c.arc(0, 0, r * 0.585, 0, TAU); c.fillStyle = MAYA.red; c.fill();
  c.beginPath(); c.arc(0, 0, r * 0.585, 0, TAU); c.strokeStyle = MAYA.ink; c.lineWidth = Math.max(2.4, r * 0.035); c.stroke();
  c.beginPath(); c.arc(0, 0, r * 0.5, 0, TAU); c.fillStyle = MAYA.ochreLight; c.fill();
  c.beginPath(); c.arc(0, 0, r * 0.5, 0, TAU); c.strokeStyle = MAYA.ink; c.lineWidth = Math.max(2, r * 0.028); c.stroke();
  // 内盘：太阳神面（圆目、鼻、口、头饰）
  c.scale((r * 0.42) / 50, (r * 0.42) / 50);
  // 头饰三羽
  for (const [dx, rot] of [[-24, -0.5], [0, 0], [24, 0.5]]) {
    c.save(); c.translate(dx, -42); c.rotate(rot);
    c.beginPath(); c.ellipse(0, 0, 6, 16, 0, 0, TAU); c.fillStyle = MAYA.ochre; c.fill(); c.strokeStyle = MAYA.ink; c.lineWidth = 3.5; c.stroke();
    c.restore();
  }
  dot(c, 0, 2, 34, MAYA.red, MAYA.ink, 4.5);
  // 眼
  for (const sx of [-1, 1]) {
    dot(c, sx * 14, -8, 11, MAYA.cream, MAYA.ink, 3.6); dot(c, sx * 14, -8, 4.6, MAYA.ink);
    c.beginPath(); c.arc(sx * 14, -9, 14, Math.PI + 0.25, TAU - 0.25); c.strokeStyle = MAYA.ink; c.lineWidth = 4; c.lineCap = 'round'; c.stroke();
  }
  // 鼻与口
  shape(c, [[-4, -4], [4, -2], [8, 10], [-6, 12]], MAYA.ochre, MAYA.ink, 3.2, false);
  shape(c, [[-18, 18], [0, 22], [18, 18], [10, 30], [-10, 30]], MAYA.cream, MAYA.ink, 3.6, false);
  for (let i = -2; i <= 2; i += 1) { line(c, [[i * 6, 20], [i * 6, 28]], MAYA.ink, 2); }
  dot(c, 0, 38, 4, MAYA.ochre, MAYA.ink, 2.4);
  c.restore();
}