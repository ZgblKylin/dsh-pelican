/**
 * 莫卧儿细密画私有样式库：宝石色调色板、金线花卉与藤蔓、云卷、边框纹样等
 * 固定种子矢量绘制 helper。所有函数只依赖入参与当前 ctx 状态。
 */

import { TAU, clamp, seededRandom, traceSmoothClosed, traceRoundedRect, tracePolyline } from '../kit/index.js';

export const MG = Object.freeze({
  paper: '#f4e8cd',
  paperLight: '#fbf5e2',
  paperShade: '#e6d3ae',
  ink: '#2b2118',
  inkSoft: '#503c2a',
  umber: '#7c5d3b',
  gold: '#c99a33',
  goldLight: '#eccb6e',
  goldBright: '#f8e3a3',
  goldDark: '#8e6a22',
  lapis: '#1e4f93',
  lapisDeep: '#143767',
  lapisLight: '#4d82c2',
  peacock: '#0f6a60',
  emerald: '#1d6b4e',
  emeraldLight: '#4b9b77',
  leaf: '#2f7d5c',
  leafDark: '#1c5743',
  vermilion: '#c13a29',
  redDeep: '#8c2621',
  saffron: '#e4a43a',
  rose: '#cc5f78',
  plum: '#6e2c58',
  cream: '#fbf4e2',
  marble: '#f6efdd',
  marbleShade: '#d9c7a5',
  water: '#2c7fa3',
  waterLight: '#93d2da',
  skin: '#edbf95',
  skinShade: '#c9966d',
});

export function dot(c, x, y, r, fill, stroke = null, lw = 1.5) {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

export function fillShape(c, pts, fill, stroke, lw = 1.8, smooth = false) {
  c.beginPath();
  if (smooth && pts.length > 3) traceSmoothClosed(c, pts, 8);
  else { c.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i].x, pts[i].y); c.closePath(); }
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
}

export function strokeLine(c, a, b, color, lw = 1.5, cap = 'round') {
  c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
  c.strokeStyle = color; c.lineWidth = lw; c.lineCap = cap; c.stroke();
}

export function strokePath(c, pts, color, lw = 1.5, closed = false) {
  c.beginPath(); tracePolyline(c, pts, closed);
  c.strokeStyle = color; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke();
}

/** 叶片：从 (x,y) 以 angle 方向伸出，长 len，宽 wid。 */
export function leaf(c, x, y, len, wid, angle, fill, stroke, lw = 1.1) {
  c.save();
  c.translate(x, y); c.rotate(angle);
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(len * 0.42, -wid, len, 0);
  c.quadraticCurveTo(len * 0.42, wid, 0, 0);
  c.closePath();
  c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
  c.beginPath(); c.moveTo(len * 0.08, 0); c.quadraticCurveTo(len * 0.45, -wid * 0.12, len * 0.9, 0);
  c.strokeStyle = stroke || 'rgba(0,0,0,0.3)'; c.lineWidth = Math.max(0.6, lw * 0.65); c.stroke();
  c.restore();
}

/** 八瓣金线花（细密画常见 rosette）。 */
export function rosette(c, cx, cy, r, cols, petals = 8) {
  c.save();
  for (let i = 0; i < petals; i += 1) {
    const a = i * TAU / petals;
    c.save(); c.translate(cx, cy); c.rotate(a);
    c.beginPath(); c.ellipse(0, -r * 0.58, r * 0.34, r * 0.5, 0, 0, TAU);
    c.fillStyle = i % 2 ? cols.petal : cols.petal2; c.fill();
    c.strokeStyle = cols.line; c.lineWidth = Math.max(0.9, r * 0.085); c.stroke();
    c.beginPath(); c.moveTo(0, -r * 0.36); c.lineTo(0, -r * 0.95); c.strokeStyle = cols.line; c.globalAlpha = 0.55; c.lineWidth = Math.max(0.7, r * 0.06); c.stroke();
    c.restore();
  }
  dot(c, cx, cy, r * 0.26, cols.center, cols.line, Math.max(1, r * 0.08));
  if (cols.centerDot) dot(c, cx, cy, r * 0.11, cols.centerDot);
  c.restore();
}

/** 金线莲纹 / 卷草小饰。 */
export function lotusBud(c, cx, cy, r, petal, line) {
  c.save();
  c.beginPath();
  c.moveTo(cx, cy - r * 1.25);
  c.bezierCurveTo(cx + r * 0.75, cy - r * 0.5, cx + r * 0.85, cy + r * 0.4, cx, cy + r * 0.6);
  c.bezierCurveTo(cx - r * 0.85, cy + r * 0.4, cx - r * 0.75, cy - r * 0.5, cx, cy - r * 1.25);
  c.fillStyle = petal; c.fill(); c.strokeStyle = line; c.lineWidth = Math.max(0.9, r * 0.1); c.stroke();
  c.beginPath(); c.moveTo(cx, cy - r * 1.05); c.quadraticCurveTo(cx + r * 0.3, cy - r * 0.2, cx, cy + r * 0.5);
  c.strokeStyle = line; c.lineWidth = Math.max(0.6, r * 0.07); c.stroke();
  c.restore();
}

/**
 * 华丽的金色花卉纹饰边框带：深蓝宝石底 + 金藤蔓 + 金线八瓣花 + 朱砂/翡翠小蕾。
 * 以 yTop..yBottom 为可见带（高约 80），横向 x0..x1 平铺。
 */
export function drawFloralBorder(c, x0, x1, yTop, yBottom, seed = 'mughal-border-1600', variant = 0) {
  const h = yBottom - yTop; const cy = (yTop + yBottom) / 2;
  // 深蓝底
  const bg = c.createLinearGradient(0, yTop, 0, yBottom);
  bg.addColorStop(0, '#16365f'); bg.addColorStop(0.45, '#1d4a7f'); bg.addColorStop(1, '#123052');
  c.fillStyle = bg; c.fillRect(x0, yTop, x1 - x0, h);
  // 底上细金点阵
  c.fillStyle = 'rgba(236,203,110,0.30)';
  for (let x = Math.floor(x0 / 24) * 24; x < x1 + 24; x += 24) {
    for (let yy = yTop + 8; yy < yBottom - 5; yy += 14) {
      dot(c, x + ((Math.round((yy - yTop) / 14) % 2) ? 12 : 0), yy, 0.9, 'rgba(236,203,110,0.36)');
    }
  }
  // 金线边
  c.fillStyle = MG.goldLight; c.fillRect(x0, yTop + 2.5, x1 - x0, 3.2);
  c.fillStyle = MG.goldDark; c.fillRect(x0, yTop + 6.6, x1 - x0, 1.2);
  c.fillStyle = MG.goldLight; c.fillRect(x0, yBottom - 5.7, x1 - x0, 3.2);
  c.fillStyle = MG.goldDark; c.fillRect(x0, yBottom - 7.8, x1 - x0, 1.2);
  // 朱砂细线
  c.fillStyle = 'rgba(193,58,41,0.85)'; c.fillRect(x0, yTop + 9.4, x1 - x0, 1.4);
  c.fillRect(x0, yBottom - 10.8, x1 - x0, 1.4);
  // 卷草藤蔓单元
  const period = 84; const amp = h * 0.19;
  const rnd = seededRandom(seed + '-border-' + variant);
  for (let i = -1; i < Math.ceil((x1 - x0) / period) + 1; i += 1) {
    const x = x0 + i * period;
    // 主藤：S 形曲线
    c.beginPath();
    c.moveTo(x, cy + amp * 0.3);
    c.bezierCurveTo(x + period * 0.22, cy + amp * 1.25, x + period * 0.34, cy - amp * 1.35, x + period * 0.5, cy - amp * 0.15);
    c.bezierCurveTo(x + period * 0.66, cy + amp * 1.1, x + period * 0.78, cy - amp * 1.2, x + period, cy + amp * 0.3);
    c.strokeStyle = MG.goldLight; c.lineWidth = 2.6; c.lineCap = 'round'; c.stroke();
    c.strokeStyle = 'rgba(142,106,34,0.8)'; c.lineWidth = 0.9; c.stroke();
    // 金叶
    leaf(c, x + period * 0.12, cy + amp * 0.32, 20, 4.6, -0.95, MG.gold, MG.goldDark, 0.9);
    leaf(c, x + period * 0.36, cy - amp * 0.5, 18, 4.2, -2.3, MG.goldLight, MG.goldDark, 0.9);
    leaf(c, x + period * 0.64, cy - amp * 0.42, 19, 4.4, -0.72, MG.goldLight, MG.goldDark, 0.9);
    leaf(c, x + period * 0.88, cy + amp * 0.34, 19, 4.4, -2.15, MG.gold, MG.goldDark, 0.9);
    if (variant % 2 === 0) {
      leaf(c, x + period * 0.26, cy + amp * 0.62, 14, 3.6, 0.52, MG.emeraldLight, MG.goldDark, 0.8);
      leaf(c, x + period * 0.74, cy + amp * 0.62, 14, 3.6, 0.48, MG.emeraldLight, MG.goldDark, 0.8);
    }
    // 中央金线八瓣花
    const rr = 13.4 + (rnd() - 0.5) * 1.2;
    rosette(c, x + period * 0.5, cy - 1, rr, { petal: MG.goldBright, petal2: MG.goldLight, center: variant % 2 ? MG.vermilion : MG.peacock, line: MG.goldDark });
    // 两侧小蕾
    lotusBud(c, x + period * 0.14, cy + 1, 6.6, variant % 2 ? MG.vermilion : MG.rose, MG.goldDark);
    lotusBud(c, x + period * 0.86, cy + 1, 6.6, MG.goldBright, MG.goldDark);
    // 小珠
    dot(c, x + period * 0.29, cy + 15, 2.0, MG.cream, MG.goldDark, 0.6);
    dot(c, x + period * 0.71, cy - 15, 2.0, MG.cream, MG.goldDark, 0.6);
    dot(c, x + period * 0.36, cy + 14, 1.7, MG.vermilion);
    dot(c, x + period * 0.64, cy + 14, 1.7, MG.vermilion);
  }
}

/** 金箔流云：细密画云头卷。 */
export function goldCloud(c, x, y, w, h, flip, colors) {
  c.save(); c.translate(x, y); c.scale(flip, 1);
  const [fill, line] = colors;
  c.beginPath();
  c.moveTo(-w * 0.5, 0);
  c.bezierCurveTo(-w * 0.42, -h * 0.9, -w * 0.22, -h * 0.28, -w * 0.1, -h * 0.62);
  c.bezierCurveTo(-w * 0.01, -h * 1.05, w * 0.16, -h * 0.95, w * 0.2, -h * 0.5);
  c.bezierCurveTo(w * 0.3, -h * 0.72, w * 0.46, -h * 0.55, w * 0.5, -h * 0.05);
  c.bezierCurveTo(w * 0.3, -h * 0.18, w * 0.15, -h * 0.02, 0, -h * 0.18);
  c.bezierCurveTo(-w * 0.2, -h * 0.05, -w * 0.36, -h * 0.1, -w * 0.5, 0);
  c.closePath();
  c.fillStyle = fill; c.fill(); c.strokeStyle = line; c.lineWidth = 1.8; c.lineJoin = 'round'; c.stroke();
  // 卷头
  c.beginPath();
  c.arc(-w * 0.5, 0, h * 0.24, Math.PI * 0.3, Math.PI * 2.0);
  c.strokeStyle = line; c.lineWidth = 2; c.lineCap = 'round'; c.stroke();
  c.beginPath();
  c.moveTo(w * 0.08, -h * 0.3); c.bezierCurveTo(w * 0.16, -h * 0.16, w * 0.08, -h * 0.04, w * 0.02, -h * 0.12);
  c.strokeStyle = line; c.lineWidth = 1.5; c.stroke();
  c.restore();
}

/** 小眼睛/瞳孔高光 helper。 */
export function eye(c, x, y, rx, ry, opts = {}) {
  c.save();
  c.translate(x, y); c.rotate(opts.rot || 0);
  c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, TAU);
  c.fillStyle = opts.white || '#fff8ea'; c.fill();
  c.strokeStyle = opts.line || MG.ink; c.lineWidth = opts.lw || 1.2; c.stroke();
  dot(c, opts.dx || 0, opts.dy || 0, opts.pupil || ry * 0.72, opts.iris || MG.ink);
  if (opts.glint !== false) dot(c, (opts.dx || 0) - rx * 0.24, (opts.dy || 0) - ry * 0.28, Math.max(0.6, ry * 0.2), '#ffffff');
  c.restore();
}
