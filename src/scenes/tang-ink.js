/**
 * 唐代白描 · 私有墨线工具箱
 * 兰叶描 / 高古游丝描的可变宽墨线、绢本经纬 tile、祥云与朱印。
 * 全部随机性来自固定种子；无外部素材。
 */

import {
  TAU, clamp, hash2, lerp, quadraticPoint, sampleCatmullRom, seededRandom, tracePolyline,
} from '../kit/index.js';

export const TANG = Object.freeze({
  ink: '#241c13',
  inkMid: '#4b3d2c',
  inkLight: '#7e6c54',
  inkFaint: '#a08d70',
  silk: '#d8c29b',
  silkHi: '#e6d5b3',
  silkLo: '#c6ae84',
  silkDeep: '#a98f65',
  heroFill: '#eddcb9',
  heroFillSoft: '#e4d1ac',
  seal: '#a63a2b',
  azure: '#6b8f89',
  cinnabar: '#b2694d',
  ochre: '#b0884f',
});

export const FONT_TANG_ZH = '"KaiTi", "STKaiti", "Kaiti SC", "Noto Serif SC", "FangSong", "SimSun", serif';
export const FONT_TANG_EN = '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';

export function withScreen(ctx, dx, fn) {
  ctx.save(); ctx.translate(-dx, 0);
  try { fn(); } finally { ctx.restore(); }
}

export function withParallax(ctx, dx, factor, fn) {
  ctx.save(); ctx.translate((factor - 1) * dx, 0);
  try { fn(); } finally { ctx.restore(); }
}

/** 普通墨线（游丝描）：细而匀净、圆头收笔。 */
export function inkLine(ctx, pts, o = {}) {
  if (!pts || pts.length < 2) return;
  const {
    width = 2.2, color = TANG.ink, alpha = 1, closed = false, smooth = true, perSegment = 6,
    dash = null, dashOffset = 0, cap = 'round', join = 'round', jitter = 0, seed = 1,
  } = o;
  let path = smooth ? sampleCatmullRom(pts, perSegment, closed) : pts;
  if (jitter > 0) path = path.map((p, i) => ({ x: p.x + (hash2(i, 7, seed) - 0.5) * 2 * jitter, y: p.y + (hash2(i, 13, seed) - 0.5) * 2 * jitter }));
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = cap; ctx.lineJoin = join;
  if (dash) { ctx.setLineDash(dash); ctx.lineDashOffset = dashOffset; }
  ctx.beginPath();
  tracePolyline(ctx, path, closed);
  ctx.stroke();
  ctx.restore();
}

/** 常规平滑墨形：可填底色（留白/淡墨）并描匀线。 */
export function inkShape(ctx, pts, o = {}) {
  if (!pts || pts.length < 2) return;
  const {
    fill = null, stroke = null, lineWidth = 2.4, alpha = 1, smooth = true, closed = true, perSegment = 8, strokeAlpha = 1,
  } = o;
  const path = smooth ? sampleCatmullRom(pts, perSegment, closed) : pts;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  tracePolyline(ctx, path, closed);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.globalAlpha *= strokeAlpha; ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
  ctx.restore();
}

/**
 * 兰叶描：沿曲线生成变宽墨迹。
 * 开放曲线：起笔细、行笔渐按、收笔提锋（min 控制最细处比例，power 控制提按节奏，skew 调整偏峰）。
 * 闭合曲线：以周期压力波塑造粗细相间的环线（min/pressureTurns/pressurePhase）。
 */
export function brushStroke(ctx, pts, o = {}) {
  if (!pts || pts.length < 2) return pts;
  const {
    width = 4.4, color = TANG.ink, alpha = 1, smooth = true, perSegment = 7, closed = false,
    min = 0.16, power = 0.72, skew = 0, pressureTurns = 1.6, pressurePhase = 0.4, flatCaps = false,
  } = o;
  let path = smooth ? sampleCatmullRom(pts, perSegment, closed) : pts.map((p) => ({ x: p.x, y: p.y }));
  if (path.length < 2) return path;
  const n = path.length;
  const dist = new Array(n); dist[0] = 0;
  for (let i = 1; i < n; i += 1) dist[i] = dist[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  const closeLen = closed ? Math.hypot(path[0].x - path[n - 1].x, path[0].y - path[n - 1].y) : 0;
  const total = (dist[n - 1] + closeLen) || 1;
  const left = []; const right = [];
  for (let i = 0; i < n; i += 1) {
    const p = path[i];
    const prev = closed ? path[(i - 1 + n) % n] : path[Math.max(0, i - 1)];
    const next = closed ? path[(i + 1) % n] : path[Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x; let ty = next.y - prev.y;
    const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = -ty; const ny = tx;
    const t = dist[i] / total;
    let w;
    if (closed) {
      w = width * (min + (1 - min) * (0.58 + 0.42 * Math.sin(TAU * (t * pressureTurns) + pressurePhase)));
    } else {
      const tt = clamp(skew ? Math.pow(t, 1 + skew * (t - 0.5) * 2) : t, 0, 1);
      const profile = Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, tt))), power);
      w = width * Math.max(min, profile);
    }
    left.push({ x: p.x + nx * w * 0.5, y: p.y + ny * w * 0.5 });
    right.push({ x: p.x - nx * w * 0.5, y: p.y - ny * w * 0.5 });
  }
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  if (closed) {
    tracePolyline(ctx, left, true);
    tracePolyline(ctx, right.slice().reverse(), true);
    ctx.fill('evenodd');
  } else {
    tracePolyline(ctx, left, false);
    const rr = right.slice().reverse();
    for (let i = 0; i < rr.length; i += 1) ctx.lineTo(rr[i].x, rr[i].y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  return path;
}

/** 由圆或任意点列生成闭合路径点。 */
export function circlePts(cx, cy, r, n = 40, a0 = 0, a1 = TAU) {
  const out = [];
  const full = Math.abs(a1 - a0) >= TAU - 1e-6;
  const count = full ? n : n + 1;
  for (let i = 0; i < count; i += 1) {
    const a = a0 + (a1 - a0) * (i / n);
    out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return out;
}

export function ellipsePts(cx, cy, rx, ry, rot = 0, n = 36) {
  const out = [];
  const c = Math.cos(rot); const s = Math.sin(rot);
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU;
    const ex = Math.cos(a) * rx; const ey = Math.sin(a) * ry;
    out.push({ x: cx + ex * c - ey * s, y: cy + ex * s + ey * c });
  }
  return out;
}

/** 细长墨叶（柳叶/花瓣）：以 fill 的旋转椭圆或小笔触生成。 */
export function inkLeaf(ctx, x, y, len, wid, angle, o = {}) {
  const { color = TANG.inkMid, alpha = 0.85 } = o;
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.globalAlpha *= alpha; ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-len * 0.5, 0);
  ctx.quadraticCurveTo(0, -wid, len * 0.5, 0);
  ctx.quadraticCurveTo(0, wid, -len * 0.5, 0);
  ctx.fill(); ctx.restore();
}

/** 唐代祥云：卷云头 + 飘尾（淡墨线）。 */
export function cloudTang(ctx, x, y, s, o = {}) {
  const { color = TANG.inkLight, alpha = 0.5, width = 2.3, seed = 1, flip = 1, tails = true } = o;
  ctx.save();
  ctx.translate(x, y); ctx.scale(flip, 1);
  // 主卷
  const main = [];
  for (let i = 0; i <= 30; i += 1) {
    const k = i / 30; const ang = Math.PI * 0.92 + k * 1.9 * TAU; const r = lerp(0.5, 0.03, k);
    main.push({ x: 0.08 * s + Math.cos(ang) * r * s, y: -0.02 * s + Math.sin(ang) * r * s });
  }
  brushStroke(ctx, main, { width: width * 1.25, color, alpha, min: 0.3, power: 0.5, perSegment: 2, smooth: false });
  // 左卷
  const left = [];
  for (let i = 0; i <= 22; i += 1) {
    const k = i / 22; const ang = Math.PI * 0.08 + k * 1.55 * TAU; const r = lerp(0.3, 0.025, k);
    left.push({ x: -0.78 * s + Math.cos(ang) * r * s, y: 0.12 * s + Math.sin(ang) * r * s });
  }
  brushStroke(ctx, left, { width: width, color, alpha: alpha * 0.9, min: 0.3, power: 0.5, perSegment: 2, smooth: false });
  // 右卷
  const right = [];
  for (let i = 0; i <= 22; i += 1) {
    const k = i / 22; const ang = Math.PI * 1.05 + k * 1.5 * TAU; const r = lerp(0.26, 0.025, k);
    right.push({ x: 0.86 * s + Math.cos(ang) * r * s, y: 0.16 * s + Math.sin(ang) * r * s });
  }
  brushStroke(ctx, right, { width: width * 0.95, color, alpha: alpha * 0.85, min: 0.3, power: 0.5, perSegment: 2, smooth: false });
  if (tails) {
    brushStroke(ctx, [{ x: -1.02 * s, y: 0.34 * s }, { x: -1.6 * s, y: 0.42 * s }, { x: -2.2 * s, y: 0.24 * s }], { width: width * 0.95, color, alpha: alpha * 0.8, min: 0.12, power: 0.8 });
    brushStroke(ctx, [{ x: 1.04 * s, y: 0.3 * s }, { x: 1.5 * s, y: 0.42 * s }, { x: 1.9 * s, y: 0.26 * s }], { width: width * 0.85, color, alpha: alpha * 0.7, min: 0.12, power: 0.8 });
  }
  ctx.restore();
}

/** 生成可平铺的绢本经纬 tile（仅依赖固定种子）。 */
export function makeSilkTile(size = 256, seed = 'tang-silk-tile-750') {
  let tile = null; let tc = null;
  try {
    if (typeof OffscreenCanvas === 'function') { tile = new OffscreenCanvas(size, size); tc = tile.getContext('2d'); }
    else if (typeof document !== 'undefined' && document.createElement) { tile = document.createElement('canvas'); tile.width = size; tile.height = size; tc = tile.getContext('2d'); }
  } catch { tc = null; }
  if (!tc) return null;
  const rnd = seededRandom(seed);
  // 纬线（横向丝缕）：微微起伏、断续、明暗交替
  for (let y = 0; y < size; y += 3) {
    const light = y % 6 === 0;
    tc.strokeStyle = light ? 'rgba(255,244,214,0.09)' : 'rgba(86,62,30,0.075)';
    tc.lineWidth = 1;
    tc.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const yy = y + Math.sin((x / size) * TAU * (1 + (y % 5))) * 0.55;
      if (x === 0) tc.moveTo(x, yy); else tc.lineTo(x, yy);
    }
    tc.stroke();
  }
  // 经线（竖向丝缕）：更淡、更稀疏
  for (let x = 0; x < size; x += 4) {
    tc.strokeStyle = x % 8 === 0 ? 'rgba(88,64,32,0.05)' : 'rgba(255,245,216,0.045)';
    tc.lineWidth = 1;
    tc.beginPath();
    tc.moveTo(x + 0.5, 0); tc.lineTo(x + 0.5, size);
    tc.stroke();
  }
  // 纤维与细瑕
  for (let i = 0; i < 130; i += 1) {
    const x = rnd() * size; const y = rnd() * size; const len = 3 + rnd() * 9; const ang = (rnd() - 0.5) * 0.8;
    tc.strokeStyle = rnd() < 0.55 ? 'rgba(255,246,220,' + (0.05 + rnd() * 0.08).toFixed(3) + ')' : 'rgba(96,70,36,' + (0.04 + rnd() * 0.06).toFixed(3) + ')';
    tc.lineWidth = 0.8;
    tc.beginPath(); tc.moveTo(x, y); tc.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); tc.stroke();
  }
  for (let i = 0; i < 70; i += 1) {
    const x = rnd() * size; const y = rnd() * size;
    tc.fillStyle = 'rgba(96,70,36,' + (0.05 + rnd() * 0.08).toFixed(3) + ')';
    tc.beginPath(); tc.arc(x, y, 0.4 + rnd() * 0.8, 0, TAU); tc.fill();
  }
  return tile;
}

/** 朱文/白文印：圆角方形朱印 + 反白/朱色字。 */
export function drawSeal(ctx, x, y, size, text, o = {}) {
  const { alpha = 1, color = TANG.seal, textColor = '#f3e7cf', fontSize = Math.round(size * 0.62), whiteBorder = true, radius = 3.2 } = o;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  const r = Math.min(radius, size * 0.18);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + size - r, y); ctx.quadraticCurveTo(x + size, y, x + size, y + r);
  ctx.lineTo(x + size, y + size - r); ctx.quadraticCurveTo(x + size, y + size, x + size - r, y + size);
  ctx.lineTo(x + r, y + size); ctx.quadraticCurveTo(x, y + size, x, y + size - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath(); ctx.fill();
  if (whiteBorder) {
    ctx.strokeStyle = 'rgba(243,231,207,0.82)'; ctx.lineWidth = Math.max(1, size * 0.045);
    ctx.strokeRect(x + size * 0.11, y + size * 0.11, size * 0.78, size * 0.78);
  }
  ctx.fillStyle = textColor; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 ' + fontSize + 'px ' + FONT_TANG_ZH;
  ctx.fillText(text, x + size / 2, y + size / 2 + fontSize * 0.04);
  ctx.restore();
}
