/**
 * 汉画像石拓片 · 私有笔触工具箱
 * 黑底白线的阴刻拓片语言：带凿痕抖动的白线、平雕填黑、汉式云气与回纹。
 * 所有随机性取自固定种子哈希；不依赖时间、DOM 或外部素材。
 */

import {
  TAU, clamp, hash2, leafOutline, lerp, quadraticPoint, sampleCatmullRom, seededRandom, tracePolyline,
} from '../kit/index.js';

export const HAN = Object.freeze({
  ink0: '#080706',
  ink1: '#0f0d0c',
  ink2: '#171411',
  ink3: '#211c18',
  paper: '#f2ebda',
  paper2: '#d5cbb6',
  paper3: '#a89e8b',
  paper4: '#776e60',
  paper5: '#4e473d',
});

/** 明暗与透明度的线性混合，返回 rgb()。 */
export function mixInk(a, b, t) {
  const pa = hexRgb(a); const pb = hexRgb(b);
  const r = Math.round(lerp(pa[0], pb[0], t));
  const g = Math.round(lerp(pa[1], pb[1], t));
  const b2 = Math.round(lerp(pa[2], pb[2], t));
  return 'rgb(' + r + ',' + g + ',' + b2 + ')';
}
function hexRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function withScreen(ctx, dx, fn) {
  ctx.save();
  ctx.translate(-dx, 0);
  try { fn(); } finally { ctx.restore(); }
}

export function withParallax(ctx, dx, factor, fn) {
  ctx.save();
  ctx.translate((factor - 1) * dx, 0);
  try { fn(); } finally { ctx.restore(); }
}

function jittered(points, amount, seed, closed) {
  if (!(amount > 0)) return points;
  const n = points.length;
  return points.map((p, i) => {
    const edge = closed && (i === 0 || i === n - 1);
    const k = edge ? 0 : i;
    return {
      x: p.x + (hash2(k, 17, seed) - 0.5) * 2 * amount,
      y: p.y + (hash2(k, 43, seed) - 0.5) * 2 * amount,
    };
  });
}

/** 阴刻白线：沿折线/样条描边，带确定性凿痕抖动。 */
export function carve(ctx, pts, o = {}) {
  if (!pts || pts.length < 2) return;
  const {
    width = 2.4, color = HAN.paper, alpha = 1, closed = false, smooth = false,
    jitter = 0.5, seed = 1, perSegment = 6, dash = null, dashOffset = 0,
    cap = 'round', join = 'round', screenBlend = null,
  } = o;
  let path = smooth ? sampleCatmullRom(pts, perSegment, closed) : pts;
  path = jittered(path, jitter, seed, closed);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = cap; ctx.lineJoin = join;
  if (dash) { ctx.setLineDash(dash); ctx.lineDashOffset = dashOffset; }
  if (screenBlend) ctx.globalCompositeOperation = screenBlend;
  ctx.beginPath();
  tracePolyline(ctx, path, closed);
  ctx.stroke();
  ctx.restore();
}

/** 闭合形状：先（可选）填暗色遮挡背景，再描阴刻白边。 */
export function carveShape(ctx, pts, o = {}) {
  if (!pts || pts.length < 2) return;
  const {
    fill = null, width = 3, color = HAN.paper, alpha = 1, smooth = true, closed = true,
    jitter = 0.45, seed = 3, perSegment = 7,
  } = o;
  let path = smooth ? sampleCatmullRom(pts, perSegment, closed) : pts;
  path = jittered(path, jitter, seed, closed);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  tracePolyline(ctx, path, closed);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (width > 0) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

/** 实心白点 / 小圆章。 */
export function dot(ctx, x, y, r, color = HAN.paper, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}

/** 汉式羽片：尖叶轮廓 + 白边 + 羽轴 + 短斜羽枝（阴刻短划）。 */
export function hanLeaf(ctx, feather, o = {}) {
  const {
    fill = HAN.ink1, color = HAN.paper, lineWidth = 2.5, alpha = 1,
    shaft = true, shaftColor = null, barbs = 4, barbWidth = 0.95, barbAlpha = 0.62,
    widthScale = 1, bias = 0.42, seed = 5, segments = 12,
  } = o;
  const leaf = leafOutline(feather.base, feather.control, feather.tip, feather.width * widthScale, segments, bias);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  tracePolyline(ctx, jittered(leaf.polygon, 0.35, seed + (feather.seed || 0), true), true);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lineWidth > 0) {
    ctx.strokeStyle = color; ctx.lineWidth = lineWidth; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  }
  if (shaft) {
    const shaftPts = [];
    for (let i = 1; i <= 9; i += 1) shaftPts.push(quadraticPoint(feather.base, feather.control, feather.tip, i / 10));
    ctx.beginPath(); tracePolyline(ctx, shaftPts, false);
    ctx.strokeStyle = shaftColor || color; ctx.globalAlpha = alpha * 0.82;
    ctx.lineWidth = Math.max(0.8, lineWidth * 0.46); ctx.lineCap = 'round'; ctx.stroke();
    ctx.globalAlpha = alpha;
  }
  if (barbs > 0) {
    ctx.beginPath();
    for (let k = 0; k < barbs; k += 1) {
      const tt = 0.2 + (k / Math.max(1, barbs - 1)) * 0.62;
      const c = quadraticPoint(feather.base, feather.control, feather.tip, tt);
      const idx = Math.min(segments, Math.max(0, Math.round(tt * segments)));
      const l = leaf.left[idx]; const r = leaf.right[idx];
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + (l.x - c.x) * 0.8, c.y + (l.y - c.y) * 0.8);
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + (r.x - c.x) * 0.8, c.y + (r.y - c.y) * 0.8);
    }
    ctx.strokeStyle = color; ctx.globalAlpha = alpha * barbAlpha; ctx.lineWidth = barbWidth; ctx.lineCap = 'round'; ctx.stroke();
  }
  ctx.restore();
  return leaf;
}

/** 汉式云气纹：一条甩尾 + 两枚旋涡卷云（阴刻线）。 */
export function cloudCurl(ctx, x, y, s, o = {}) {
  const { color = HAN.paper3, alpha = 0.55, width = 2.1, seed = 1, flip = 1, tails = true, jitter = 0.4 } = o;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  ctx.translate(-x, -y);
  const cx = x, cy = y;
  // 大卷
  const big = [];
  const turns = 2.05; const steps = 34;
  for (let i = 0; i <= steps; i += 1) {
    const k = i / steps;
    const ang = Math.PI * 0.86 + k * turns * TAU;
    const r = lerp(0.46, 0.028, k);
    big.push({ x: cx + 0.42 * s + Math.cos(ang) * r * s, y: cy - 0.06 * s + Math.sin(ang) * r * s });
  }
  carve(ctx, big, { color, alpha, width, jitter: jitter * 0.5, seed: seed + 1, smooth: false });
  // 小卷
  const small = [];
  for (let i = 0; i <= 24; i += 1) {
    const k = i / 24;
    const ang = Math.PI * 0.1 + k * 1.72 * TAU;
    const r = lerp(0.27, 0.02, k);
    small.push({ x: cx - 0.62 * s + Math.cos(ang) * r * s, y: cy - 0.16 * s + Math.sin(ang) * r * s });
  }
  carve(ctx, small, { color, alpha: alpha * 0.9, width: width * 0.82, jitter: jitter * 0.4, seed: seed + 2 });
  if (tails) {
    carve(ctx, [
      { x: cx - 1.95 * s, y: cy + 0.34 * s }, { x: cx - 1.5 * s, y: cy + 0.12 * s },
      { x: cx - 1.05 * s, y: cy - 0.08 * s }, { x: cx - 0.62 * s, y: cy - 0.16 * s },
    ], { color, alpha: alpha * 0.85, width: width * 0.9, jitter, seed: seed + 3, smooth: true, perSegment: 5 });
    carve(ctx, [
      { x: cx - 1.25 * s, y: cy + 0.62 * s }, { x: cx - 0.72 * s, y: cy + 0.42 * s },
      { x: cx - 0.28 * s, y: cy + 0.2 * s }, { x: cx + 0.18 * s, y: cy + 0.24 * s },
      { x: cx + 0.52 * s, y: cy + 0.5 * s },
    ], { color, alpha: alpha * 0.62, width: width * 0.72, jitter, seed: seed + 4, smooth: true, perSegment: 5 });
  }
  ctx.restore();
}

/** 边饰里的双钩云纹小单元（约 38×16px）。 */
export function cloudUnit(ctx, x, y, o = {}) {
  const { color = HAN.paper2, alpha = 0.86, width = 1.9, seed = 1 } = o;
  const a = []; const b = [];
  for (let i = 0; i <= 16; i += 1) {
    const k = i / 16;
    const ang = Math.PI * 0.5 + k * 1.52 * TAU; const r = 5.8 * (1 - 0.86 * k);
    a.push({ x: x - 9.6 + Math.cos(ang) * r, y: y + 1.6 + Math.sin(ang) * r });
  }
  for (let i = 0; i <= 16; i += 1) {
    const k = i / 16;
    const ang = Math.PI * 0.5 - k * 1.52 * TAU; const r = 5.8 * (1 - 0.86 * k);
    b.push({ x: x + 9.6 + Math.cos(ang) * r, y: y + 1.6 + Math.sin(ang) * r });
  }
  carve(ctx, a, { color, alpha, width, jitter: 0.22, seed: seed + 1 });
  carve(ctx, b, { color, alpha, width, jitter: 0.22, seed: seed + 2 });
  carve(ctx, [{ x: x - 6.4, y: y - 3.6 }, { x: x - 2.4, y: y - 6.0 }, { x: x + 2.4, y: y - 6.0 }, { x: x + 6.4, y: y - 3.6 }], { color, alpha, width, jitter: 0.22, seed: seed + 3, smooth: true, perSegment: 4 });
}
/** 汉回纹带：方形回旋单元连续平铺。 */
export function meanderBand(ctx, x0, x1, yTop, height, o = {}) {
  const { cell = 42, color = HAN.paper3, alpha = 0.72, width = 2.2, seed = 1, flip = false, gap = 6 } = o;
  ctx.save();
  ctx.strokeStyle = color; ctx.globalAlpha *= alpha; ctx.lineWidth = width; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  const w = cell - gap; const h = height;
  const first = Math.floor(x0 / cell) - 1; const last = Math.ceil(x1 / cell) + 1;
  for (let k = first; k <= last; k += 1) {
    const x = k * cell;
    const j = (hash2(k, 7, seed) - 0.5) * 1.1;
    const pts = flip ? [
      [0, h], [0, 0], [w, 0], [w, h * 0.74], [w * 0.26, h * 0.74], [w * 0.26, h * 0.3], [w * 0.7, h * 0.3], [w * 0.7, h * 0.52], [w * 0.48, h * 0.52],
    ] : [
      [0, h], [0, 0], [w, 0], [w, h * 0.74], [w * 0.26, h * 0.74], [w * 0.26, h * 0.3], [w * 0.7, h * 0.3], [w * 0.7, h * 0.52], [w * 0.48, h * 0.52],
    ];
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 1) {
      const px = x + pts[i][0] + (i === 0 ? 0 : j);
      const py = yTop + pts[i][1] + (hash2(i, k, seed + 3) - 0.5) * 0.5;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** 沿引导线打短斜凿痕（阴刻短斜细纹）。 */
export function slashRow(ctx, guide, o = {}) {
  const { count = 6, from = 0, to = 1, len = 9, slant = 0.7, color = HAN.paper2, alpha = 0.6, width = 1.5, seed = 1, jitter = 0.8 } = o;
  ctx.save();
  ctx.strokeStyle = color; ctx.globalAlpha *= alpha; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < count; i += 1) {
    const tt = from + ((to - from) * (i + 0.5)) / count;
    const p = guide(tt);
    const len2 = len * (0.78 + hash2(i, 3, seed) * 0.44);
    const sl = slant + (hash2(i, 11, seed) - 0.5) * 0.3;
    const jx = (hash2(i, 5, seed) - 0.5) * jitter;
    const jy = (hash2(i, 8, seed) - 0.5) * jitter;
    ctx.moveTo(p.x + jx, p.y + jy);
    ctx.lineTo(p.x + jx - len2 * sl, p.y + jy + len2);
  }
  ctx.stroke();
  ctx.restore();
}

/** 在已裁剪的形体里画一排鱼鳞状短弧（羽纹 / 石纹）。 */
export function scallopRow(ctx, guide, o = {}) {
  const { count = 5, depth = 7, color = HAN.paper2, alpha = 0.62, width = 1.45, from = 0, to = 1, biasDown = true, seed = 1 } = o;
  ctx.save();
  ctx.strokeStyle = color; ctx.globalAlpha *= alpha; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < count; i += 1) {
    const t0 = from + ((to - from) * i) / count;
    const t1 = from + ((to - from) * (i + 1)) / count;
    const tm = (t0 + t1) / 2;
    const a = guide(t0); const b = guide(t1); const m = guide(tm);
    const before = guide(Math.max(0, tm - 0.02)); const after = guide(Math.min(1, tm + 0.02));
    let nx = -(after.y - before.y); let ny = after.x - before.x;
    const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    if (biasDown && ny < 0) { nx = -nx; ny = -ny; }
    const dep = depth * (0.8 + hash2(i, 13, seed) * 0.4);
    const tx = m.x + nx * dep; const ty = m.y + ny * dep;
    const cx = 2 * tx - (a.x + b.x) / 2; const cy = 2 * ty - (a.y + b.y) / 2;
    ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(cx, cy, b.x, b.y);
  }
  ctx.stroke();
  ctx.restore();
}

/** 由三点构造的二次曲线引导函数。 */
export function quadGuide(a, c, b) {
  return (tt) => quadraticPoint(a, c, b, tt);
}

/** 贴片式墨色变化：用固定种子生成一批淡淡的圆形斑块。 */
export function makeMottles(seed, count, x0, x1, y0, y1) {
  const rnd = seededRandom(seed);
  const list = [];
  for (let i = 0; i < count; i += 1) {
    list.push({ x: x0 + rnd() * (x1 - x0), y: y0 + rnd() * (y1 - y0), rx: 40 + rnd() * 190, ry: 20 + rnd() * 90, a: 0.025 + rnd() * 0.06 });
  }
  return list;
}

/** 生成可平铺的拓片纸纹/石花 tile（仅依赖固定种子）。 */
export function makeRubbingTile(size = 512, seed = 'han-rubbing-tile-100') {
  let tile = null; let tc = null;
  try {
    if (typeof OffscreenCanvas === 'function') { tile = new OffscreenCanvas(size, size); tc = tile.getContext('2d'); }
    else if (typeof document !== 'undefined' && document.createElement) { tile = document.createElement('canvas'); tile.width = size; tile.height = size; tc = tile.getContext('2d'); }
  } catch { tc = null; }
  if (!tc) return null;
  const rnd = seededRandom(seed);
  const drawWrapped = (x, y, rx, ry, rot, draw) => {
    for (let ox = -1; ox <= 1; ox += 1) for (let oy = -1; oy <= 1; oy += 1) {
      const px = x + ox * size; const py = y + oy * size;
      if (px + rx < 0 || px - rx > size || py + ry < 0 || py - ry > size) continue;
      draw(px, py);
    }
  };
  // 细碎纸纤维与石花（亮）
  for (let i = 0; i < 640; i += 1) {
    const x = rnd() * size; const y = rnd() * size;
    const r = 0.35 + rnd() * 1.35; const a = 0.03 + rnd() * 0.11; const st = 1 + rnd() * 2.6; const rot = rnd() * Math.PI;
    tc.fillStyle = 'rgba(238,230,210,' + a.toFixed(4) + ')';
    drawWrapped(x, y, r * st + 2, r + 2, rot, (px, py) => { tc.beginPath(); tc.ellipse(px, py, r * st, r, rot, 0, TAU); tc.fill(); });
  }
  for (let i = 0; i < 42; i += 1) {
    const x = rnd() * size; const y = rnd() * size;
    const rx = 3 + rnd() * 12; const ry = 1.6 + rnd() * 5; const rot = rnd() * Math.PI; const a = 0.05 + rnd() * 0.09;
    tc.fillStyle = 'rgba(228,218,196,' + a.toFixed(4) + ')';
    drawWrapped(x, y, rx + 2, ry + 2, rot, (px, py) => { tc.beginPath(); tc.ellipse(px, py, rx, ry, rot, 0, TAU); tc.fill(); });
  }
  // 墨色深斑（暗）
  for (let i = 0; i < 22; i += 1) {
    const x = rnd() * size; const y = rnd() * size;
    const r = 6 + rnd() * 22; const a = 0.07 + rnd() * 0.12;
    const grad = tc.createRadialGradient(0, 0, 0, 0, 0, r);
    grad.addColorStop(0, 'rgba(3,3,2,' + a.toFixed(4) + ')');
    grad.addColorStop(1, 'rgba(3,3,2,0)');
    drawWrapped(x, y, r + 2, r + 2, 0, (px, py) => { tc.save(); tc.translate(px, py); tc.fillStyle = grad; tc.beginPath(); tc.arc(0, 0, r, 0, TAU); tc.fill(); tc.restore(); });
  }
  // 大块淡墨云斑（亮）
  for (let i = 0; i < 8; i += 1) {
    const x = rnd() * size; const y = rnd() * size;
    const r = 40 + rnd() * 56; const a = 0.03 + rnd() * 0.05;
    const grad = tc.createRadialGradient(0, 0, 0, 0, 0, r);
    grad.addColorStop(0, 'rgba(232,222,200,' + a.toFixed(4) + ')');
    grad.addColorStop(1, 'rgba(232,222,200,0)');
    drawWrapped(x, y, r + 2, r + 2, 0, (px, py) => { tc.save(); tc.translate(px, py); tc.fillStyle = grad; tc.beginPath(); tc.arc(0, 0, r, 0, TAU); tc.fill(); tc.restore(); });
  }
  return tile;
}