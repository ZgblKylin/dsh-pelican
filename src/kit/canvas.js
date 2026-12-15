/**
 * Canvas 2D 共用绘图工具：确定性缓存、颜色、路径、文字与图层。
 * 所有函数均为同步纯函数，不读取系统时间、不使用 Math.random。
 */
import { clamp, lerp, seededRandom, hash01, TAU, smoothstep } from './rng.js';

export const FONTS = {
  serif: '"Noto Serif SC", "Source Han Serif SC", "SimSun", "STSong", Georgia, "Times New Roman", serif',
  song: '"SimSun", "Songti SC", "STSong", "Noto Serif SC", serif',
  kai: '"STKaiti", "KaiTi", "KaiTi_GB2312", "DFKai-SB", "Noto Serif SC", serif',
  fangsong: '"STFangsong", "FangSong", "SimFang", "Noto Serif SC", serif',
  hei: '"Microsoft YaHei", "SimHei", "Noto Sans SC", "PingFang SC", Arial, sans-serif',
  latinSerif: 'Georgia, "Times New Roman", "Palatino Linotype", serif',
  latinDisplay: '"Palatino Linotype", "Book Antiqua", Georgia, serif',
  mono: 'Consolas, "Courier New", "Lucida Console", monospace',
  monoBold: 'Consolas, "Courier New", monospace',
  impact: 'Impact, "Arial Black", "Microsoft YaHei", sans-serif',
  comic: '"Comic Sans MS", "Microsoft YaHei", cursive, sans-serif',
  script: '"Bickham Script Pro", "Gabriola", "Segoe Script", cursive',
};

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

const _cache = new Map();

/**
 * 缓存离屏画布。key 相同且尺寸一致时复用；draw(ctx, w, h) 只在首次执行。
 * 静态背景、纸纹、噪点应放到这里，避免每帧重新生成。
 */
export function getCached(key, w, h, draw) {
  const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h));
  const k = key + '@' + W + 'x' + H;
  let c = _cache.get(k);
  if (!c) {
    c = makeCanvas(W, H);
    const g = c.getContext('2d');
    draw(g, W, H);
    _cache.set(k, c);
  }
  return c;
}

export function clearCache(prefix = null) {
  if (!prefix) { _cache.clear(); return; }
  for (const k of Array.from(_cache.keys())) if (k.startsWith(prefix)) _cache.delete(k);
}
export function cacheSize() { return _cache.size; }

// ---------- 颜色 ----------
export function parseColor(col) {
  if (typeof col !== 'string') return null;
  const s = col.trim();
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    if (h.length === 6) return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
    if (h.length === 8) return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: parseInt(h.slice(6, 8), 16) / 255 };
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const p = m[1].split(',').map(v => parseFloat(v));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  return null;
}

export function rgba(r, g, b, a = 1) { return 'rgba(' + Math.round(clamp(r, 0, 255)) + ',' + Math.round(clamp(g, 0, 255)) + ',' + Math.round(clamp(b, 0, 255)) + ',' + Number(clamp(a, 0, 1).toFixed(4)) + ')'; }

/** 给任意 hex/rgb 颜色加透明度；无法解析时原样返回。 */
export function withAlpha(col, a = 1) {
  const c = parseColor(col);
  if (!c) return col;
  return rgba(c.r, c.g, c.b, c.a * a);
}

/** 两色线性混合，返回 rgb/rgba 字符串。 */
export function mixColor(a, b, u) {
  const ca = parseColor(a), cb = parseColor(b);
  if (!ca || !cb) return u < 0.5 ? a : b;
  return rgba(lerp(ca.r, cb.r, u), lerp(ca.g, cb.g, u), lerp(ca.b, cb.b, u), lerp(ca.a, cb.a, u));
}
export function shade(col, amount) { // amount<0 变暗，>0 变亮
  const c = parseColor(col); if (!c) return col;
  const t = amount < 0 ? 0 : 255, u = Math.abs(amount);
  return rgba(lerp(c.r, t, u), lerp(c.g, t, u), lerp(c.b, t, u), c.a);
}
export function hsl(h, s, l, a = 1) { return 'hsla(' + h + ',' + s + '%,' + l + '%,' + a + ')'; }

export function linearGradient(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [u, col] of stops) g.addColorStop(clamp(u), col);
  return g;
}
export function radialGradientColor(ctx, cx, cy, r0, r1, stops) {
  const g = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
  for (const [u, col] of stops) g.addColorStop(clamp(u), col);
  return g;
}

// ---------- 基础路径 ----------
export function roundRectPath(ctx, x, y, w, h, r = 12) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
export function fillRoundRect(ctx, x, y, w, h, r, fill) {
  roundRectPath(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
}
export function strokeRoundRect(ctx, x, y, w, h, r, stroke, lineWidth = 2) {
  roundRectPath(ctx, x, y, w, h, r); ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke();
}
export function polygonPath(ctx, pts, close = true) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) { if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]); else ctx.lineTo(pts[i][0], pts[i][1]); }
  if (close) ctx.closePath();
}
export function fillPolygon(ctx, pts, fill) { polygonPath(ctx, pts, true); ctx.fillStyle = fill; ctx.fill(); }
export function strokePolygon(ctx, pts, stroke, lineWidth = 2, close = true) { polygonPath(ctx, pts, close); ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }

/** Catmull-Rom 平滑曲线，可作用于 CanvasRenderingContext2D 或 Path2D。 */
export function traceSmooth(ctx, pts, closed = false, tension = 0.5) {
  const n = pts.length;
  if (!n) return;
  if (n === 1) { ctx.moveTo(pts[0][0], pts[0][1]); return; }
  if (n === 2) { ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); if (closed) ctx.closePath(); return; }
  const get = (i) => closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  ctx.moveTo(pts[0][0], pts[0][1]);
  const segs = closed ? n : n - 1;
  const k = tension / 3;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k,
      p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k, p2[0], p2[1]);
  }
  if (closed) ctx.closePath();
}
export function pathFromPoints(pts, closed = false, tension = 0.5) {
  const p = new Path2D();
  traceSmooth(p, pts, closed, tension);
  return p;
}
export function fillSmooth(ctx, pts, fill, closed = true, tension = 0.5) {
  ctx.beginPath(); traceSmooth(ctx, pts, closed, tension); ctx.fillStyle = fill; ctx.fill();
}
export function strokeSmooth(ctx, pts, stroke, lineWidth = 2, closed = false, tension = 0.5) {
  ctx.beginPath(); traceSmooth(ctx, pts, closed, tension); ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
}

/** 生成一个有机的闭合 blob 点列。 */
export function blobPoints(cx, cy, rx, ry, seed = 1, opts = {}) {
  const { points = 12, wobble = 0.12, phase = 0, rot = 0 } = opts;
  const rng = seededRandom(seed);
  const pts = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * TAU + phase;
    const w = 1 + (rng() - 0.5) * 2 * wobble;
    const x = Math.cos(a) * rx * w, y = Math.sin(a) * ry * w;
    pts.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
  }
  return pts;
}
export function fillBlob(ctx, cx, cy, rx, ry, seed, fill, opts = {}) {
  const pts = blobPoints(cx, cy, rx, ry, seed, opts);
  ctx.beginPath(); traceSmooth(ctx, pts, true, opts.tension ?? 0.5); ctx.fillStyle = fill; ctx.fill();
}
export function strokeBlob(ctx, cx, cy, rx, ry, seed, stroke, lineWidth = 2, opts = {}) {
  const pts = blobPoints(cx, cy, rx, ry, seed, opts);
  ctx.beginPath(); traceSmooth(ctx, pts, true, opts.tension ?? 0.5); ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke();
}

export function line(ctx, x1, y1, x2, y2, stroke, lineWidth = 1) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke();
}

/** 在 clip 内执行 draw；自动 save/restore。clipFn 接收 ctx 并在内部建立路径。 */
export function clipped(ctx, clipFn, drawFn) {
  ctx.save(); clipFn(ctx); ctx.clip(); drawFn(ctx); ctx.restore();
}
/** 矩形裁剪便捷函数。 */
export function withClipRect(ctx, x, y, w, h, drawFn) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); drawFn(ctx); ctx.restore();
}
/** 变换包装：tx/ty 平移、rot 旋转、scale 缩放，绕 (cx,cy) 旋转缩放。 */
export function withTransform(ctx, { tx = 0, ty = 0, cx = 0, cy = 0, rot = 0, scale = 1, sx = 1, sy = 1 }, drawFn) {
  ctx.save();
  ctx.translate(tx, ty);
  if (rot) { ctx.translate(cx, cy); ctx.rotate(rot); ctx.translate(-cx, -cy); }
  if (scale !== 1 || sx !== 1 || sy !== 1) { ctx.translate(cx, cy); ctx.scale(scale * sx, scale * sy); ctx.translate(-cx, -cy); }
  try { drawFn(ctx); } finally { ctx.restore(); }
}

export function glowDot(ctx, x, y, r, color, alpha = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, withAlpha(color, alpha));
  g.addColorStop(0.4, withAlpha(color, alpha * 0.45));
  g.addColorStop(1, withAlpha(color, 0));
  ctx.save(); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}

export function starPath(ctx, cx, cy, outer, inner, points = 5, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner, a = rot + (i / (points * 2)) * TAU;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

// ---------- 文字 ----------
/** 生成 CSS font 字符串。opts: size, weight, style, family(字符串或 FONTS 键)。 */
export function fontStr(opts = {}) {
  const { size = 36, weight = 'normal', style = 'normal', family = 'song' } = opts;
  const fam = FONTS[family] || family;
  return style + ' ' + weight + ' ' + size + 'px ' + fam;
}

/**
 * 绘制文字。opts: {size, family, weight, style, color, align, baseline, alpha, letterSpacing, stroke, lineWidth, strokeColor, shadowColor, shadowBlur, shadowOffsetX/Y, maxWidth}
 */
export function drawText(ctx, str, x, y, opts = {}) {
  const {
    size = 36, family = 'song', weight = 'normal', style = 'normal', color = '#1a1a1a', align = 'left', baseline = 'alphabetic',
    alpha = 1, letterSpacing = 0, stroke = null, lineWidth = 2, shadowColor = null, shadowBlur = 0, shadowOffsetX = 0, shadowOffsetY = 0, maxWidth = undefined,
  } = opts;
  if (str === null || str === undefined) return;
  str = String(str);
  ctx.save();
  ctx.font = fontStr({ size, weight, style, family });
  ctx.textBaseline = baseline;
  ctx.fillStyle = color;
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.lineJoin = 'round'; }
  if (shadowColor) { ctx.shadowColor = shadowColor; ctx.shadowBlur = shadowBlur; ctx.shadowOffsetX = shadowOffsetX; ctx.shadowOffsetY = shadowOffsetY; }
  if (alpha !== 1) ctx.globalAlpha *= alpha;
  if (!letterSpacing) {
    ctx.textAlign = align;
    if (stroke) ctx.strokeText(str, x, y, ...(maxWidth ? [maxWidth] : []));
    ctx.fillText(str, x, y, ...(maxWidth ? [maxWidth] : []));
  } else {
    const chars = Array.from(str);
    const widths = chars.map(ch => ctx.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0) + letterSpacing * Math.max(0, chars.length - 1);
    let cursor = align === 'center' ? x - total / 2 : align === 'right' || align === 'end' ? x - total : x;
    ctx.textAlign = 'left';
    for (let i = 0; i < chars.length; i++) {
      if (stroke) ctx.strokeText(chars[i], cursor, y);
      ctx.fillText(chars[i], cursor, y);
      cursor += widths[i] + letterSpacing;
    }
  }
  ctx.restore();
}

/** 按宽度自动缩小字号，返回实际字号。 */
export function fitFontSize(ctx, str, maxWidth, opts = {}) {
  let size = opts.size || 72;
  const minSize = opts.minSize || 12;
  while (size > minSize) {
    ctx.save(); ctx.font = fontStr({ ...opts, size });
    const w = ctx.measureText(str).width + (opts.letterSpacing || 0) * Math.max(0, Array.from(str).length - 1);
    ctx.restore();
    if (w <= maxWidth) break;
    size -= 1;
  }
  return size;
}

export function measureText(ctx, str, opts = {}) {
  ctx.save(); ctx.font = fontStr(opts);
  const w = ctx.measureText(str).width + (opts.letterSpacing || 0) * Math.max(0, Array.from(str).length - 1);
  ctx.restore(); return w;
}

/** 竖排中文（逐字自上而下），可选轻微确定性抖动。返回绘制后的底部 y。 */
export function drawVerticalText(ctx, str, x, y, opts = {}) {
  const { size = 32, family = 'kai', weight = 'normal', color = '#1a1a1a', lineHeight = size * 1.12, alpha = 1, wobble = 0, seed = 1, stroke = null, lineWidth = 1.5 } = opts;
  const chars = Array.from(str);
  const rng = seededRandom(seed);
  ctx.save();
  ctx.font = fontStr({ size, family, weight });
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (alpha !== 1) ctx.globalAlpha *= alpha;
  for (let i = 0; i < chars.length; i++) {
    const cx = x + (rng() - 0.5) * wobble, cy = y + i * lineHeight + (rng() - 0.5) * wobble;
    ctx.save(); ctx.translate(cx, cy); if (wobble) ctx.rotate((rng() - 0.5) * 0.04);
    ctx.fillStyle = color;
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.strokeText(chars[i], 0, 0); }
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
  return y + chars.length * lineHeight;
}

/** 画一张图并铺满目标矩形（cover）。 */
export function drawCover(ctx, img, x, y, w, h) {
  const iw = img.width || img.videoWidth, ih = img.height || img.videoHeight;
  const s = Math.max(w / iw, h / ih);
  const sw = w / s, sh = h / s;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

/** 确定性抖动点阵/颗粒；小面积用。大面积请缓存。 */
export function speckle(ctx, x, y, w, h, opts = {}) {
  const { seed = 1, count = 300, color = '#000', alpha = 0.15, minR = 0.4, maxR = 1.6 } = opts;
  const rng = seededRandom(seed);
  ctx.save(); ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = alpha * (0.4 + 0.6 * rng());
    ctx.beginPath(); ctx.arc(x + rng() * w, y + rng() * h, minR + rng() * (maxR - minR), 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** 统一的活动按钮/装饰用虚线绘制。 */
export function dashed(ctx, x1, y1, x2, y2, color, lineWidth = 1, dash = [6, 6], dashOffset = 0) {
  ctx.save(); ctx.setLineDash(dash); ctx.lineDashOffset = dashOffset; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.stroke(); ctx.restore();
}

/** 常用缓动与时间小工具（避免场景重复导入）。 */
export function eased(u, kind = 'inout') {
  u = clamp(u);
  if (kind === 'out') return 1 - Math.pow(1 - u, 3);
  if (kind === 'in') return u * u * u;
  return u * u * (3 - 2 * u);
}
export { clamp, lerp, smoothstep, seededRandom, hash01, TAU };
