/**
 * s04–s06 共用小工具：视口缓存层、样条加密、变宽飘带、螺旋卷云等。
 * 只被 s04_tang.js / s05_song.js / s06_qingming.js 引用。
 */
import { getCached } from "../kit/index.js";
import * as ink from "../kit/ink.js";
import { TAU, clamp, lerp } from "../kit/index.js";

export const VIEW_L = -3500 / 9;
export const VIEW_R = 12500 / 9;
export const VIEW_W = VIEW_R - VIEW_L;
export const VIEW_H = 1000;
export const CACHE_W = 1778;
export const CACHE_H = 1000;

/** 缓存整幅背景层：draw 收到已平移的上下文，可直接用逻辑视口坐标。 */
export function layer(key, draw, w = CACHE_W, h = CACHE_H) {
  return getCached(key, w, h, (g) => {
    g.save();
    g.translate(-VIEW_L, 0);
    draw(g, w, h);
    g.restore();
  });
}

export function drawLayer(ctx, c, alpha = 1) {
  if (alpha <= 0) return;
  ctx.save();
  if (alpha !== 1) ctx.globalAlpha *= alpha;
  ctx.drawImage(c, VIEW_L, 0, VIEW_W, VIEW_H);
  ctx.restore();
}

/** Catmull-Rom 加密，返回 [x,y] 数组；closed 时首尾相接且末尾重复首点。 */
export function dense(pts, step = 6, closed = false) {
  const n = pts.length;
  if (n < 2) return pts.map((p) => [p[0], p[1]]);
  const get = (i) => (closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const out = [];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const m = Math.max(2, Math.ceil(len / step));
    for (let j = 0; j < m; j++) {
      const u = j / m, u2 = u * u, u3 = u2 * u;
      const x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * u + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3);
      const y = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * u + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3);
      out.push([x, y]);
    }
  }
  if (closed) out.push(out[0].slice()); else out.push([pts[n - 1][0], pts[n - 1][1]]);
  return out;
}

/** 沿加密点绘制变宽色带（飘带、墨痕、须羽）。widthAt(u,i) 为整宽。 */
export function ribbon(ctx, pts, widthAt, fill, opts = {}) {
  const { outline = null, lineWidth = 1, alpha = 1 } = opts;
  const n = pts.length;
  if (n < 2) return;
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = -ty, ny = tx;
    const u = i / (n - 1);
    const w = Math.max(0.02, (typeof widthAt === "function" ? widthAt(u, i) : widthAt) * 0.5);
    left.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
    right.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
  }
  ctx.save();
  if (alpha !== 1) ctx.globalAlpha *= alpha;
  ctx.beginPath();
  ctx.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = lineWidth; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke(); }
  ctx.restore();
}

/** 返回两条边缘线（用于笔描飘带轮廓）。 */
export function ribbonEdges(pts, widthAt) {
  const left = [], right = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = -ty, ny = tx;
    const u = i / (n - 1);
    const w = Math.max(0.02, (typeof widthAt === "function" ? widthAt(u, i) : widthAt) * 0.5);
    left.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
    right.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
  }
  return { left, right };
}

/** 阿基米德螺线（卷云）。 */
export function spiralPts(cx, cy, r0, r1, turns, a0, dir = 1, n = 36) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const a = a0 + dir * turns * TAU * u;
    const r = lerp(r0, r1, Math.pow(u, 0.82));
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

/** 墨笔卷云一笔：螺线自外向内，笔锋渐细。 */
export function inkCurl(ctx, cx, cy, r, a0, dir, turns, opts = {}) {
  const { color = "#2b2118", width = 5, alpha = 0.9, seed = 1, rInner = 0.14, step = 2.4 } = opts;
  const pts = spiralPts(cx, cy, r, r * rInner, turns, a0, dir, 30);
  ink.inkStroke(ctx, pts, {
    color, width, alpha, seed, wobble: 0.55, taper: true, step, passes: 1,
    pressure: (u) => 0.5 + 0.8 * (1 - u),
  });
}

/** 在矩形纸张内画一圈细线（题签、标签用）。 */
export function boxLine(ctx, x, y, w, h, color, lw = 1) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.strokeRect(x, y, w, h); ctx.restore();
}
