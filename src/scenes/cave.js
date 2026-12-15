/**
 * 1 · 撒哈拉岩画 / Tassili Rock Art（约前4000）
 *
 * 风化赭石岩壁为底：远景是淡褪史前太阳图腾（0.42× 视差），中景是停下脚步、回头围观的
 * 史前牧人与长角牛群（其首领与眼睛会随主角在长卷中的位置转动），路面是赤褐岩层上的
 * 矿粉路径。主角与自行车全部用炭黑、红褐、赭石矿粉重新绘制：粗木轮、刻木辐条、
 * 抖动不齐的原始岩画轮廓与斑驳矿物颗粒，全部几何来自 env.pose。
 * 纯函数 renderAt(ctx, env)；无外部素材、无时间/随机全局状态。
 */

import {
  TAU, clamp, lerp, smoothstep, hashSeed, seededRandom, noise1,
  leafOutline, quadraticPoint, sampleCatmullRom, sampleQuadratic, tracePolyline,
  createSpeckles, gearPoints,
} from '../kit/index.js';
import { computePose } from '../rig/index.js';

export const meta = {
  id: 'cave',
  titleZh: '撒哈拉岩画',
  titleEn: 'Tassili Rock Art',
  era: '约前4000',
};

const VIEW = { left: -388.89, right: 1388.89, top: 0, bottom: 1000, width: 1777.78, height: 1000 };
const WALL = { x0: -460, y0: 0, w: 1960, h: 1000 };
const FONT_KAI = "'KaiTi', 'STKaiti', 'DFKai-SB', 'KaiTi_GB2312', 'SimSun', serif";
const FONT_EN = "'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif";
const FONT_ITAL = "Georgia, 'Times New Roman', serif";

const PAL = {
  ink: '#241711',
  inkSoft: '#3a251a',
  deep: '#170d09',
  charcoal: '#2c1d16',
  red: '#9a3d21',
  redDark: '#6e2916',
  redLight: '#bd5a31',
  rust: '#7a331c',
  ochre: '#c4853a',
  ochreLight: '#e0b069',
  gold: '#d9a04a',
  cream: '#f2ddb1',
  creamLight: '#f9edcf',
  sand: '#e2c187',
  sandDark: '#c59a5c',
  wallDeep: '#4a2816',
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a, b, t) => a + (b - a) * t;
const smoothPulse = (a, b, c, d, v) => smoothstep(a, b, v) * (1 - smoothstep(c, d, v));

function boundsOf(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, x: minX, y: minY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

/* ------------------------------------------------------------------ *
 * 粗糙岩画线条：固定种子法向抖动，不依赖时间，因而不会闪烁
 * ------------------------------------------------------------------ */

function jittered(points, seed, amp, opts = {}) {
  const { closed = false, smooth = true, per = 4 } = opts;
  const src = smooth ? sampleCatmullRom(points, per, closed) : points;
  const n = src.length;
  if (n === 0) return [];
  if (!(amp > 0)) return src.map((p) => ({ x: p.x, y: p.y }));
  const sd = hashSeed(seed);
  const phase = (sd % 211) * 0.37;
  const out = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const prev = src[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const next = src[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;
    const w = (noise1(i * 0.42 + phase, sd) - 0.5) * 2 * amp
      + (noise1(i * 1.13 + phase * 0.7, sd + 53) - 0.5) * amp * 0.55;
    out[i] = { x: src[i].x + nx * w, y: src[i].y + ny * w };
  }
  return out;
}

function tracePath(ctx, points, closed = false) {
  if (!points || points.length === 0) return;
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  if (closed) ctx.closePath();
}

/** 填充抖动多边形（可平滑），fill 可为颜色或渐变。 */
function fillRough(ctx, points, fill, seed, opts = {}) {
  if (!points || points.length < 3) return;
  const { amp = 1.5, smooth = true, per = 4, alpha = 1 } = opts;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  tracePath(ctx, jittered(points, seed, amp, { closed: true, smooth, per }), true);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

/** 描边抖动轮廓。 */
function inkRough(ctx, points, color, width, seed, opts = {}) {
  if (!points || points.length < 2) return;
  const { amp = 1.5, smooth = true, closed = true, per = 4, alpha = 1, cap = 'round', join = 'round' } = opts;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = cap;
  ctx.lineJoin = join;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  tracePath(ctx, jittered(points, seed, amp, { closed, smooth, per }), closed);
  ctx.stroke();
  ctx.restore();
}

/** 一条带炭黑粗轮廓、内部填色的木刻/矿物管线（两端圆头）。 */
function roughTube(ctx, points, opts = {}) {
  const { outer = 12, inner = 6.5, ink = PAL.ink, fill = PAL.ochre, seed = 1, amp = 1.1, smooth = true, per = 4, outerAlpha = 1, innerAlpha = 1 } = opts;
  const line = jittered(points, seed, amp, { closed: false, smooth, per });
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (outer > 0) {
    ctx.globalAlpha *= outerAlpha;
    ctx.strokeStyle = ink;
    ctx.lineWidth = outer;
    ctx.beginPath(); tracePath(ctx, line, false); ctx.stroke();
  }
  if (inner > 0) {
    ctx.globalAlpha = (ctx.globalAlpha / (outerAlpha || 1)) * innerAlpha;
    ctx.strokeStyle = fill;
    ctx.lineWidth = inner;
    ctx.beginPath(); tracePath(ctx, line, false); ctx.stroke();
  }
  ctx.restore();
}

/** 叶片/羽毛轮廓多边形。 */
function leafPoly(feather, widthScale = 1.35, segments = 10) {
  return leafOutline(feather.base, feather.control, feather.tip, feather.width * widthScale, segments, 0.4).polygon;
}

/** 岩画羽毛：矿粉填充 + 抖动炭线 + 浅色羽轴。 */
function drawCaveFeather(ctx, feather, opts = {}) {
  const { fill, fillDark = null, ink = PAL.ink, lw = 3.6, shaft = PAL.cream, shaftAlpha = 0.7, seed = 1, widthScale = 1.5, amp = 1.1, alpha = 1, barbs = 0 } = opts;
  const polygon = leafPoly(feather, widthScale, 10);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  tracePath(ctx, polygon, true);
  if (fillDark) {
    const g = ctx.createLinearGradient(feather.base.x, feather.base.y, feather.tip.x, feather.tip.y);
    g.addColorStop(0, fill);
    g.addColorStop(1, fillDark);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = fill;
  }
  ctx.fill();
  // 矿物斑驳
  ctx.save();
  ctx.clip();
  const rnd = seededRandom(seed * 97 + 13);
  const bb = boundsOf(polygon);
  for (let i = 0; i < 7; i += 1) {
    ctx.globalAlpha = alpha * (0.1 + rnd() * 0.16);
    ctx.fillStyle = i % 2 === 0 ? PAL.cream : PAL.deep;
    ctx.beginPath();
    ctx.ellipse(bb.x + rnd() * bb.w, bb.y + rnd() * bb.h, 3 + rnd() * 8, 2 + rnd() * 5, rnd() * 3, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  if (shaft) {
    const pts = sampleQuadratic(feather.base, feather.control, feather.tip, 12).slice(1, 11);
    ctx.save();
    ctx.globalAlpha = alpha * shaftAlpha;
    ctx.strokeStyle = shaft;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath(); tracePath(ctx, pts, false); ctx.stroke();
    ctx.restore();
  }
  if (barbs > 0) {
    ctx.save();
    ctx.globalAlpha = alpha * 0.34;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < barbs; i += 1) {
      const t = 0.24 + (i / barbs) * 0.52;
      const c = quadraticPoint(feather.base, feather.control, feather.tip, t);
      const q = quadraticPoint(feather.base, feather.control, feather.tip, t + 0.08);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(mix(c.x, q.x, 2.2) + 4, mix(c.y, q.y, 2.2) + 7); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  tracePath(ctx, jittered(polygon, seed * 31 + 7, amp, { closed: true, smooth: false }), true);
  ctx.strokeStyle = ink;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

/** 矿物颜料斑驳：在给定闭合多边形内叠不规则色斑与颗粒。调用方先自行裁剪或由函数裁剪。 */
function mineralGrain(ctx, polygon, seed, opts = {}) {
  const { tones = ['#8a3a1c', '#f8e8c2', '#3a2216'], count = 16, minR = 1.2, maxR = 6, alpha = 0.2, stipple = 36, stippleAlpha = 0.3 } = opts;
  const bb = boundsOf(polygon);
  const rnd = seededRandom(seed);
  ctx.save();
  ctx.beginPath();
  tracePath(ctx, sampleCatmullRom(polygon, 5, true), true);
  ctx.clip();
  for (let i = 0; i < count; i += 1) {
    ctx.globalAlpha = alpha * (0.3 + rnd() * 0.7);
    ctx.fillStyle = tones[i % tones.length];
    const r = minR + rnd() * (maxR - minR);
    ctx.beginPath();
    ctx.ellipse(bb.x + rnd() * bb.w, bb.y + rnd() * bb.h, r * (1.2 + rnd()), r * (0.45 + rnd() * 0.5), rnd() * 3.14, 0, TAU);
    ctx.fill();
  }
  for (let i = 0; i < stipple; i += 1) {
    ctx.globalAlpha = stippleAlpha * (0.25 + rnd() * 0.75);
    ctx.fillStyle = tones[(i + 1) % tones.length];
    ctx.beginPath();
    ctx.arc(bb.x + rnd() * bb.w, bb.y + rnd() * bb.h, 0.6 + rnd() * 1.7, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ *
 * 岩壁静态数据（固定种子，模块加载时生成一次，只读）
 * ------------------------------------------------------------------ */

const WALL_SPECK_DARK = createSpeckles({
  seed: 'cave-wall-grain-dark-1', count: 760, bounds: WALL,
  minRadius: 0.5, maxRadius: 2.3, minAlpha: 0.05, maxAlpha: 0.19,
});
const WALL_SPECK_LIGHT = createSpeckles({
  seed: 'cave-wall-grain-light-1', count: 540, bounds: WALL,
  minRadius: 0.4, maxRadius: 1.9, minAlpha: 0.04, maxAlpha: 0.15,
});

const PITS = (() => {
  const rnd = seededRandom('cave-pits-77');
  const list = [];
  for (let i = 0; i < 240; i += 1) {
    const rx = 0.8 + rnd() * 3.6;
    list.push({
      x: WALL.x0 + rnd() * WALL.w,
      y: rnd() * WALL.h,
      rx,
      ry: rx * (0.45 + rnd() * 0.55),
      rot: (rnd() - 0.5) * 0.9,
      depth: 0.18 + rnd() * 0.34,
    });
  }
  return list;
})();

const BAND_SPECS = [
  { y: 92, slope: -0.018, amp: 15, seed: 1 },
  { y: 188, slope: 0.03, amp: 24, seed: 2 },
  { y: 296, slope: -0.026, amp: 18, seed: 3 },
  { y: 408, slope: 0.04, amp: 26, seed: 4 },
  { y: 512, slope: 0.012, amp: 16, seed: 5 },
  { y: 606, slope: -0.035, amp: 22, seed: 6 },
  { y: 700, slope: 0.022, amp: 16, seed: 7 },
  { y: 772, slope: -0.012, amp: 8, seed: 8 },
  { y: 834, slope: 0.006, amp: 5, seed: 9 },
];
const BAND_COLORS = [
  ['#f2d7a6', 0.09], ['#6e3c22', 0.14], ['#e9bd80', 0.11], ['#7a3f24', 0.13], ['#dfa769', 0.1],
  ['#6c3820', 0.16], ['#d79858', 0.11], ['#5a2e19', 0.22], ['#431f10', 0.3], ['#2b140b', 0.42],
];

function bandY(spec, x) {
  return spec.y + spec.slope * (x - 500)
    + (noise1(x * 0.0038 + spec.seed * 7.3, 100 + spec.seed) - 0.5) * 2 * spec.amp
    + Math.sin(x * 0.009 + spec.seed * 1.3) * spec.amp * 0.32;
}

const BAND_LINES = (() => {
  const xs = [];
  for (let x = WALL.x0 - 80; x <= WALL.x0 + WALL.w + 80; x += 46) xs.push(x);
  const lines = [xs.map((x) => ({ x, y: -40 }))];
  for (const spec of BAND_SPECS) lines.push(xs.map((x) => ({ x, y: bandY(spec, x) })));
  lines.push(xs.map((x) => ({ x, y: 1040 })));
  return lines;
})();

function makeCrack(seed, x0, y0, x1, y1, width) {
  const rnd = seededRandom(seed);
  const pts = [];
  const steps = 7;
  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    pts.push({
      x: lerp(x0, x1, u) + (rnd() - 0.5) * 26,
      y: lerp(y0, y1, u) + (rnd() - 0.5) * 18,
    });
  }
  const branches = [];
  for (let b = 0; b < 2; b += 1) {
    const p = pts[2 + Math.floor(rnd() * 4)];
    const dir = rnd() < 0.5 ? -1 : 1;
    const len = 26 + rnd() * 52;
    branches.push([
      { x: p.x, y: p.y },
      { x: p.x + dir * len * 0.5, y: p.y + len * 0.35 },
      { x: p.x + dir * len, y: p.y + len * 0.78 },
    ]);
  }
  return { pts, branches, width };
}

const CRACKS = [
  makeCrack('cave-crack-1', 176, -12, 122, 344, 3.4),
  makeCrack('cave-crack-2', 622, -10, 560, 232, 2.8),
  makeCrack('cave-crack-3', 1286, -10, 1340, 372, 3.2),
  makeCrack('cave-crack-4', -240, 118, -118, 366, 2.6),
  makeCrack('cave-crack-5', 862, 146, 924, 318, 2.4),
  makeCrack('cave-crack-6', 1048, 512, 992, 716, 2.8),
  makeCrack('cave-crack-7', 1432, 420, 1364, 610, 2.6),
  makeCrack('cave-crack-8', -52, 640, 92, 792, 2.4),
  makeCrack('cave-crack-9', 458, 748, 512, 900, 2.2),
  makeCrack('cave-crack-10', 1140, 720, 1204, 968, 2.4),
];

const HAIRLINES = (() => {
  const rnd = seededRandom('cave-hairline-9');
  const list = [];
  for (let i = 0; i < 22; i += 1) {
    const x = WALL.x0 + rnd() * WALL.w;
    const y = rnd() * 820;
    const len = 18 + rnd() * 52;
    const a = -0.9 + rnd() * 1.8;
    list.push({
      pts: [{ x, y }, { x: x + Math.cos(a) * len * 0.5 + (rnd() - 0.5) * 10, y: y + Math.sin(a) * len * 0.5 + 4 }, { x: x + Math.cos(a) * len, y: y + Math.sin(a) * len }],
      width: 0.9 + rnd() * 1.1,
      alpha: 0.22 + rnd() * 0.24,
    });
  }
  return list;
})();

const RUST_STREAKS = (() => {
  const rnd = seededRandom('cave-rust-23');
  const list = [];
  for (let i = 0; i < 14; i += 1) {
    const x = WALL.x0 + rnd() * WALL.w;
    const y = 30 + rnd() * 360;
    const len = 100 + rnd() * 280;
    const w = 3 + rnd() * 9;
    const pts = [];
    for (let k = 0; k <= 5; k += 1) {
      const u = k / 5;
      pts.push({ x: x + Math.sin(u * 3 + i) * 10 * (0.3 + u), y: y + len * u });
    }
    list.push({ pts, width: w, alpha: 0.05 + rnd() * 0.1 });
  }
  return list;
})();

const BULGES = [
  { x: 300, y: 250, rx: 330, ry: 180, dark: 0.16, light: 0.12 },
  { x: 980, y: 470, rx: 360, ry: 200, dark: 0.14, light: 0.1 },
  { x: 1330, y: 200, rx: 260, ry: 170, dark: 0.13, light: 0.09 },
  { x: -170, y: 520, rx: 250, ry: 200, dark: 0.16, light: 0.08 },
  { x: 670, y: 760, rx: 300, ry: 110, dark: 0.17, light: 0.07 },
  { x: 190, y: 640, rx: 220, ry: 160, dark: 0.12, light: 0.07 },
];

/* ------------------------------------------------------------------ *
 * 岩壁底图（缓存到离屏位图，仅依赖固定种子；无 DOM 时逐帧直绘）
 * ------------------------------------------------------------------ */

function paintCaveWall(ctx) {
  const { x0, y0, w, h } = WALL;
  ctx.save();
  ctx.beginPath(); ctx.rect(x0 - 80, -60, w + 160, h + 120); ctx.clip();

  const base = ctx.createLinearGradient(0, -20, 0, 1010);
  base.addColorStop(0, '#c99a62');
  base.addColorStop(0.36, '#bd8753');
  base.addColorStop(0.72, '#a97044');
  base.addColorStop(1, '#84502f');
  ctx.fillStyle = base;
  ctx.fillRect(x0 - 80, -60, w + 160, h + 120);

  // 大块日照与凹壁
  ctx.save();
  let glow = ctx.createRadialGradient(780, 300, 40, 780, 300, 640);
  glow.addColorStop(0, 'rgba(246, 210, 150, 0.26)');
  glow.addColorStop(0.55, 'rgba(240, 198, 136, 0.1)');
  glow.addColorStop(1, 'rgba(240, 198, 136, 0)');
  ctx.fillStyle = glow; ctx.fillRect(x0 - 80, -60, w + 160, h + 120);
  glow = ctx.createRadialGradient(1240, 690, 30, 1240, 690, 520);
  glow.addColorStop(0, 'rgba(60, 30, 16, 0.26)');
  glow.addColorStop(1, 'rgba(60, 30, 16, 0)');
  ctx.fillStyle = glow; ctx.fillRect(x0 - 80, -60, w + 160, h + 120);
  ctx.restore();

  // 岩层色带
  for (let i = 0; i < BAND_COLORS.length; i += 1) {
    const upper = BAND_LINES[i];
    const lower = BAND_LINES[i + 1];
    const [color, alpha] = BAND_COLORS[i];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    tracePath(ctx, upper, false);
    for (let k = lower.length - 1; k >= 0; k -= 1) ctx.lineTo(lower[k].x, lower[k].y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // 岩层界线：深色侵蚀缝 + 浅色受光脊
  for (let i = 1; i <= BAND_SPECS.length; i += 1) {
    const line = BAND_LINES[i];
    const strong = i % 2 === 0;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.beginPath(); tracePath(ctx, line, false);
    ctx.strokeStyle = 'rgba(54, 27, 14, ' + (strong ? 0.34 : 0.2) + ')';
    ctx.lineWidth = strong ? 3.2 : 1.8;
    ctx.stroke();
    ctx.beginPath(); tracePath(ctx, line.map((q) => ({ x: q.x, y: q.y - 2.2 })), false);
    ctx.strokeStyle = 'rgba(248, 216, 160, ' + (strong ? 0.16 : 0.1) + ')';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // 岩壁凹凸：大块柔和暗影与受光脊
  for (const b of BULGES) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(b.rx, b.ry);
    const g = ctx.createRadialGradient(-0.25, -0.35, 0.05, 0, 0, 1);
    g.addColorStop(0, 'rgba(255, 226, 170, ' + b.light + ')');
    g.addColorStop(0.45, 'rgba(120, 66, 34, 0)');
    g.addColorStop(0.78, 'rgba(60, 28, 14, ' + b.dark * 0.7 + ')');
    g.addColorStop(1, 'rgba(60, 28, 14, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // 风化矿彩大斑（浅色粉霜与深色湿渍）
  {
    const mr = seededRandom('cave-wall-mottles-2');
    for (let i = 0; i < 18; i += 1) {
      const mx = WALL.x0 + 30 + mr() * (WALL.w - 60);
      const my = 78 + mr() * 760;
      const rw = 46 + mr() * 130; const rh = 22 + mr() * 64;
      const dark = mr() < 0.52;
      const t = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
      const a = dark ? 0.05 + mr() * 0.07 : 0.05 + mr() * 0.08;
      t.addColorStop(0, (dark ? 'rgba(72, 36, 18, ' : 'rgba(250, 224, 172, ') + a + ')');
      t.addColorStop(1, dark ? 'rgba(72, 36, 18, 0)' : 'rgba(250, 224, 172, 0)');
      ctx.save(); ctx.translate(mx, my); ctx.rotate((mr() - 0.5) * 0.6); ctx.scale(rw, rh);
      ctx.fillStyle = t; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill(); ctx.restore();
    }
    // 古老的赭石手印（褪色）
    const hands = [[1226, 468, 0.9, -0.4, 'rgba(246, 224, 180, 0.24)'], [1268, 508, 0.76, 0.1, 'rgba(246, 224, 180, 0.2)'], [1188, 512, 0.68, -0.8, 'rgba(150, 62, 32, 0.2)'], [-322, 326, 0.7, 0.5, 'rgba(246, 224, 180, 0.15)']];
    for (const [hx, hy, hs, hr, hc] of hands) {
      ctx.save(); ctx.translate(hx, hy); ctx.rotate(hr); ctx.scale(hs, hs);
      ctx.fillStyle = hc;
      ctx.beginPath(); ctx.ellipse(0, 6, 13, 16, 0, 0, TAU); ctx.fill();
      for (let f = 0; f < 4; f += 1) {
        const a = -0.98 + f * 0.38;
        ctx.save(); ctx.translate(Math.cos(a) * 17, 0 + Math.sin(a) * 17); ctx.rotate(a + Math.PI / 2);
        ctx.beginPath(); ctx.ellipse(0, 0, 4.2, 14 + (f === 1 ? 4 : 0), 0, 0, TAU); ctx.fill(); ctx.restore();
      }
      ctx.save(); ctx.translate(-17, 2); ctx.rotate(-0.9);
      ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 12, 0, 0, TAU); ctx.fill(); ctx.restore();
      ctx.restore();
    }
  }

  // 铁锈水渍
  for (const st of RUST_STREAKS) {
    ctx.save();
    ctx.globalAlpha = st.alpha;
    ctx.strokeStyle = '#7c341d';
    ctx.lineWidth = st.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath(); tracePath(ctx, sampleCatmullRom(st.pts, 5, false), false); ctx.stroke();
    ctx.restore();
  }

  // 颗粒
  for (const sp of WALL_SPECK_DARK) {
    ctx.globalAlpha = sp.alpha;
    ctx.fillStyle = sp.alpha > 0.13 ? '#3e2415' : '#5b3320';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, sp.radius * sp.stretch, sp.radius, sp.angle, 0, TAU);
    ctx.fill();
  }
  for (const sp of WALL_SPECK_LIGHT) {
    ctx.globalAlpha = sp.alpha;
    ctx.fillStyle = '#f6deb4';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y, sp.radius * sp.stretch, sp.radius, sp.angle, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 风化孔洞：暗坑 + 下缘受光
  for (const p of PITS) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.depth;
    ctx.fillStyle = '#2b160d';
    ctx.beginPath(); ctx.ellipse(0, 0, p.rx, p.ry, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = p.depth * 0.7;
    ctx.fillStyle = '#f1d09b';
    ctx.beginPath(); ctx.ellipse(p.rx * 0.18, p.ry * 0.6, p.rx * 0.8, Math.max(0.5, p.ry * 0.35), 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // 细裂纹
  for (const hl of HAIRLINES) {
    ctx.save();
    ctx.globalAlpha = hl.alpha;
    ctx.strokeStyle = '#2e1a11';
    ctx.lineWidth = hl.width;
    ctx.lineCap = 'round';
    ctx.beginPath(); tracePath(ctx, sampleCatmullRom(hl.pts, 5, false), false); ctx.stroke();
    ctx.restore();
  }

  // 主裂隙：暗缝 + 受光边
  for (const crack of CRACKS) {
    const pts = jittered(crack.pts, crack.width * 31, 3.5, { closed: false, smooth: true, per: 3 });
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(245, 210, 150, 0.2)';
    ctx.lineWidth = crack.width * 0.9;
    ctx.beginPath(); tracePath(ctx, pts.map((q) => ({ x: q.x + 2.6, y: q.y + 1.8 })), false); ctx.stroke();
    ctx.strokeStyle = 'rgba(32, 17, 10, 0.7)';
    ctx.lineWidth = crack.width;
    ctx.beginPath(); tracePath(ctx, pts, false); ctx.stroke();
    for (const br of crack.branches) {
      ctx.strokeStyle = 'rgba(32, 17, 10, 0.56)';
      ctx.lineWidth = Math.max(1.2, crack.width * 0.55);
      ctx.beginPath(); tracePath(ctx, jittered(br, crack.width * 17, 2, { closed: false, smooth: true, per: 3 }), false); ctx.stroke();
    }
    ctx.restore();
  }

  // 顶部与底部压暗
  let shade = ctx.createLinearGradient(0, 0, 0, 170);
  shade.addColorStop(0, 'rgba(44, 22, 11, 0.34)');
  shade.addColorStop(1, 'rgba(44, 22, 11, 0)');
  ctx.fillStyle = shade; ctx.fillRect(x0 - 80, -60, w + 160, 230);
  shade = ctx.createLinearGradient(0, 800, 0, 1000);
  shade.addColorStop(0, 'rgba(40, 20, 10, 0)');
  shade.addColorStop(1, 'rgba(40, 20, 10, 0.42)');
  ctx.fillStyle = shade; ctx.fillRect(x0 - 80, 800, w + 160, 260);

  ctx.restore();
}

let wallCache;
function getWallCache() {
  if (wallCache !== undefined) return wallCache;
  wallCache = null;
  try {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const sc = 1.08;
      const cv = document.createElement('canvas');
      cv.width = Math.ceil(WALL.w * sc);
      cv.height = Math.ceil(WALL.h * sc);
      const c = cv.getContext('2d');
      if (c) {
        c.save();
        c.scale(sc, sc);
        c.translate(-WALL.x0, -WALL.y0);
        paintCaveWall(c);
        c.restore();
        wallCache = cv;
      }
    }
  } catch (error) {
    wallCache = null;
  }
  return wallCache;
}

/* ------------------------------------------------------------------ *
 * 远景：淡褪的史前太阳图腾（0.42× 视差，范围 [-1400, 2400]）
 * ------------------------------------------------------------------ */

function roughCircle(ctx, cx, cy, r, seed, width, color, alpha, amp = 2.4) {
  const n = Math.max(28, Math.round(r * 0.9));
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU;
    const rr = r + (noise1(i * 0.33 + seed * 11, seed + 7) - 0.5) * 2 * amp;
    pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr });
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath(); tracePath(ctx, pts, true); ctx.stroke();
  ctx.restore();
}

function drawSunTotem(ctx, cx, cy, r, seed, strength = 1, rotate = 0) {
  const cLight = '#f2d39c';
  const cDark = '#7a4324';
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotate);
  // 矿粉光晕
  let g = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 2.1);
  g.addColorStop(0, 'rgba(248, 221, 165, ' + 0.2 * strength + ')');
  g.addColorStop(0.5, 'rgba(248, 221, 165, ' + 0.08 * strength + ')');
  g.addColorStop(1, 'rgba(248, 221, 165, 0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r * 2.1, 0, TAU); ctx.fill();

  // 日轮与同心环
  roughCircle(ctx, 0, 0, r, seed, r * 0.085, cDark, 0.26 * strength, r * 0.025);
  roughCircle(ctx, 2, 2, r, seed, r * 0.065, cLight, 0.42 * strength, r * 0.025);
  roughCircle(ctx, 0, 0, r * 0.8, seed + 1, r * 0.036, cLight, 0.34 * strength, r * 0.02);
  roughCircle(ctx, 0, 0, r * 0.58, seed + 2, r * 0.03, cLight, 0.3 * strength, r * 0.018);
  roughCircle(ctx, 0, 0, r * 0.3, seed + 3, r * 0.05, cLight, 0.38 * strength, r * 0.012);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.105, 0, TAU);
  ctx.fillStyle = cLight; ctx.globalAlpha = 0.4 * strength; ctx.fill(); ctx.globalAlpha = 1;

  // 光芒：长短交替的粗矿粉笔触
  const rays = 20;
  for (let i = 0; i < rays; i += 1) {
    const a = (i / rays) * TAU + 0.07;
    const long = i % 2 === 0;
    const r0 = r * 1.16;
    const r1 = r * (long ? 1.58 : 1.4) + (noise1(i * 0.8 + seed, seed + 3) - 0.5) * r * 0.12;
    const mid = (r0 + r1) / 2;
    const tx = Math.cos(a) * r1;
    const ty = Math.sin(a) * r1;
    ctx.save();
    ctx.strokeStyle = cDark; ctx.globalAlpha = 0.18 * strength;
    ctx.lineWidth = r * (long ? 0.08 : 0.062) + 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0 + 2, Math.sin(a) * r0 + 2); ctx.lineTo(tx + 2, ty + 2); ctx.stroke();
    ctx.strokeStyle = cLight; ctx.globalAlpha = (long ? 0.4 : 0.3) * strength;
    ctx.lineWidth = r * (long ? 0.08 : 0.062);
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.restore();
    if (long) {
      // 光芒上的小圆点
      ctx.beginPath();
      ctx.arc(Math.cos(a + 0.08) * (r * 1.32), Math.sin(a + 0.08) * (r * 1.32), r * 0.035, 0, TAU);
      ctx.fillStyle = cLight; ctx.globalAlpha = 0.34 * strength; ctx.fill(); ctx.globalAlpha = 1;
    }
    void mid;
  }
  // 内环珠点
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * TAU + 0.2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.69, Math.sin(a) * r * 0.69, r * 0.032, 0, TAU);
    ctx.fillStyle = cLight; ctx.globalAlpha = 0.32 * strength; ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawCaveFar(ctx, env) {
  ctx.save();
  ctx.translate((0.42 - 1) * env.dx, 0);
  // 远层范围 [-1400, 2400]：三枚淡褪太阳图腾，主图腾落在静止构图右上
  drawSunTotem(ctx, 1032, 252, 104, 5, 1.0, 0.03);
  drawSunTotem(ctx, -820, 300, 78, 9, 0.62, -0.06);
  drawSunTotem(ctx, 1772, 286, 88, 12, 0.66, 0.05);
  drawSunTotem(ctx, 2320, 420, 60, 15, 0.45, 0.1);
  drawSunTotem(ctx, -1320, 470, 56, 18, 0.42, -0.1);
  // 淡褪的手印与螺旋岩刻
  ctx.save();
  ctx.globalAlpha = 0.2;
  ctx.strokeStyle = '#f2d39c';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  for (const [sx, sy, sr, sd] of [[1270, 458, 24, 3], [-250, 392, 18, 5], [1552, 410, 20, 7]]) {
    ctx.beginPath();
    for (let i = 0; i <= 46; i += 1) {
      const a = i * 0.36;
      const rr = sr * (i / 46);
      const x = sx + Math.cos(a + sd) * rr;
      const y = sy + Math.sin(a + sd) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

/* ------------------------------------------------------------------ *
 * 中景：停下脚步、回头围观的史前牧人与长角牛群（1.0× 世界卷轴）
 * ------------------------------------------------------------------ */

const CATTLE = [
  { x: -130, y: 822, s: 1.06, facing: -1, seed: 101 },
  { x: -10, y: 823, s: 0.62, facing: -1, seed: 137 },
  { x: 940, y: 822, s: 1.09, facing: 1, seed: 112 },
  { x: 1265, y: 823, s: 0.86, facing: 1, seed: 123 },
];
const HERDERS = [
  { x: -306, y: 823, s: 1.0, facing: 1, variant: 'orant', seed: 211 },
  { x: 122, y: 823, s: 1.05, facing: 1, variant: 'staff', seed: 223 },
  { x: 1108, y: 823, s: 1.08, facing: -1, variant: 'orant', seed: 229 },
];

function drawSurpriseMark(ctx, x, y, seed, pulse, color = PAL.red) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((noise1(seed * 0.7, 41) - 0.5) * 0.4);
  const scale = 0.78 + 0.22 * pulse;
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 9; ctx.globalAlpha = 0.55;
  ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(2, -5); ctx.stroke();
  ctx.beginPath(); ctx.arc(2, 7, 4.4, 0, TAU); ctx.fillStyle = PAL.ink; ctx.globalAlpha = 0.55; ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color; ctx.lineWidth = 5.2;
  ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(2, -5); ctx.stroke();
  ctx.beginPath(); ctx.arc(2, 7, 3.1, 0, TAU); ctx.fillStyle = color; ctx.fill();
  ctx.restore();
}

function drawCattle(ctx, cow, heroWorldX, t) {
  const { x, y, s, facing, seed: S } = cow;
  const dxh = heroWorldX - x;
  const look = clamp(dxh / 230, -1, 1);
  const urgency = clamp01(1 - Math.abs(dxh) / 760);
  const turn = 0.68 + 0.32 * urgency;
  const breath = Math.sin(t * 1.9 + S * 1.7) * 1.2;
  const pulse = 0.5 + 0.5 * Math.sin(t * 4.6 + S * 0.9);

  ctx.save();
  ctx.translate(x, y + breath * 0.55);
  ctx.scale(facing * s, s);

  // 尾巴：从臀部甩下，随呼吸/惊喜摆动
  const swing = Math.sin(t * 2.7 + S * 0.6) * 10;
  const tailPts = [{ x: -98, y: -196 }, { x: -122, y: -172 }, { x: -130 + swing * 0.35, y: -120 }, { x: -121 + swing, y: -68 }];
  roughTube(ctx, tailPts, { outer: 10, inner: 4.6, ink: PAL.ink, fill: PAL.ochre, seed: S + 3, amp: 1.2 });
  drawCaveFeather(ctx, {
    base: { x: -121 + swing, y: -70 },
    control: { x: -133 + swing, y: -50 },
    tip: { x: -138 + swing * 1.25, y: -28 },
    width: 15,
  }, { fill: PAL.charcoal, ink: PAL.ink, lw: 3, shaft: PAL.ochreLight, shaftAlpha: 0.55, seed: S + 5, widthScale: 1.6 });

  // 四条腿：远侧两条偏暗
  const legs = [
    { hx: -74, knee: -62, fx: -68, far: true },
    { hx: 52, knee: 58, fx: 64, far: true },
    { hx: -48, knee: -42, fx: -42, far: false },
    { hx: 78, knee: 80, fx: 84, far: false },
  ];
  for (let i = 0; i < legs.length; i += 1) {
    const lg = legs[i];
    const legFill = lg.far ? '#c79d68' : '#ecd09a';
    const pts = [{ x: lg.hx, y: -126 }, { x: lg.knee, y: -66 }, { x: lg.fx, y: -6 }];
    roughTube(ctx, pts, { outer: lg.far ? 13 : 15, inner: lg.far ? 6.4 : 7.6, ink: PAL.ink, fill: legFill, seed: S + 11 + i, amp: 1.2, outerAlpha: lg.far ? 0.86 : 1 });
    // 蹄
    ctx.save();
    ctx.translate(lg.fx, -5);
    ctx.beginPath();
    ctx.moveTo(-8, 0); ctx.lineTo(9, 0); ctx.lineTo(6, 11); ctx.lineTo(-6, 11); ctx.closePath();
    ctx.fillStyle = PAL.deep; ctx.globalAlpha = lg.far ? 0.82 : 0.95; ctx.fill();
    ctx.restore();
  }

  // 颈：从头后方绕回身躯
  const hx = lerp(122, 100, turn);
  const hy = lerp(-240, -250, turn);
  roughTube(ctx, [{ x: 68, y: -196 }, { x: lerp(96, 88, turn), y: -222 }, { x: hx - 4, y: hy + 8 }], {
    outer: 44, inner: 34, ink: PAL.ink, fill: '#e9cb94', seed: S + 21, amp: 1.4,
  });

  // 躯干：长身、宽臀、肩峰
  const body = [
    { x: -100, y: -152 }, { x: -92, y: -190 }, { x: -60, y: -214 }, { x: -14, y: -225 },
    { x: 36, y: -227 }, { x: 80, y: -216 }, { x: 100, y: -190 }, { x: 104, y: -150 },
    { x: 90, y: -118 }, { x: 48, y: -105 }, { x: 0, y: -103 }, { x: -48, y: -108 }, { x: -88, y: -124 },
  ];
  const bodyGrad = ctx.createLinearGradient(-60, -232, 40, -104);
  bodyGrad.addColorStop(0, '#f6e2b8');
  bodyGrad.addColorStop(0.55, '#ecd29c');
  bodyGrad.addColorStop(1, '#cfa368');
  fillRough(ctx, body, bodyGrad, S + 31, { amp: 1.7, per: 5 });

  // 躯干内部矿彩纹饰：红赭大斑、背脊圆点、腹侧人字纹
  ctx.save();
  ctx.beginPath(); tracePath(ctx, sampleCatmullRom(body, 5, true), true); ctx.clip();
  ctx.fillStyle = 'rgba(154, 61, 33, 0.5)';
  ctx.beginPath(); ctx.ellipse(-16, -178, 72, 30, -0.08, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(122, 48, 26, 0.36)';
  ctx.beginPath(); ctx.ellipse(56, -160, 30, 36, 0.2, 0, TAU); ctx.fill();
  // 背脊圆点
  for (let i = 0; i < 9; i += 1) {
    const px = -72 + i * 18;
    const py = -209 - Math.sin((i / 8) * Math.PI) * 9;
    ctx.beginPath(); ctx.arc(px, py, 4.6 - Math.abs(i - 4) * 0.24, 0, TAU);
    ctx.fillStyle = i % 2 === 0 ? PAL.creamLight : PAL.ochreLight;
    ctx.globalAlpha = 0.86; ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 腹侧人字纹
  ctx.strokeStyle = 'rgba(60, 32, 20, 0.5)';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i += 1) {
    const px = -40 + i * 21;
    ctx.beginPath(); ctx.moveTo(px - 6, -142); ctx.lineTo(px, -132); ctx.lineTo(px + 7, -143); ctx.stroke();
  }
  // 腹部浅色带
  ctx.strokeStyle = 'rgba(250, 236, 204, 0.4)';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-80, -120); ctx.quadraticCurveTo(0, -100, 88, -120); ctx.stroke();
  ctx.restore();

  inkRough(ctx, body, PAL.ink, 5.2, S + 32, { amp: 1.7, per: 5 });
  // 红赭复线：手绘复笔
  inkRough(ctx, body.filter((_, i) => i % 2 === 0), 'rgba(150, 61, 32, 0.6)', 2.2, S + 33, { amp: 2.4, per: 4 });

  // 头：扭回来，鼻吻朝主角
  const headAngle = lerp(0.3, Math.PI + 0.22, turn);
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(headAngle);
  const headPoly = [
    { x: -26, y: -14 }, { x: -13, y: -25 }, { x: 6, y: -27 }, { x: 22, y: -19 },
    { x: 42, y: -9 }, { x: 47, y: 2 }, { x: 40, y: 12 }, { x: 23, y: 14 },
    { x: 8, y: 21 }, { x: -8, y: 20 }, { x: -22, y: 12 }, { x: -29, y: 0 },
  ];
  fillRough(ctx, headPoly, '#f7e5bd', S + 41, { amp: 1.0, per: 4 });
  inkRough(ctx, headPoly, PAL.ink, 4.6, S + 42, { amp: 1.0, per: 4 });
  // 鼻梁红彩
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = PAL.red;
  ctx.beginPath(); ctx.ellipse(32, 3, 13, 9, 0, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(43, 4, 3.2, -1.2, 1.3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(22, 12); ctx.quadraticCurveTo(31, 15, 39, 12); ctx.stroke();
  // 眼睛：圆睁，瞳孔转向主角
  const ex = 7; const ey = -8;
  ctx.beginPath(); ctx.arc(ex, ey, 9.2, 0, TAU); ctx.fillStyle = '#fdf5e2'; ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3; ctx.stroke();
  const a = headAngle;
  const gx = look * facing;
  const gy = -0.2;
  const plx = gx * Math.cos(a) + gy * Math.sin(a);
  const ply = -gx * Math.sin(a) + gy * Math.cos(a);
  ctx.beginPath(); ctx.arc(ex + plx * 3.2, ey + ply * 3.2, 4.1, 0, TAU); ctx.fillStyle = PAL.ink; ctx.fill();
  ctx.beginPath(); ctx.arc(ex + plx * 3.2 - 1.3, ey + ply * 3.2 - 1.4, 1.3, 0, TAU); ctx.fillStyle = '#fff8e6'; ctx.fill();
  // 上眼睑/眉：惊愕上挑
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ex - 9, ey - 13); ctx.quadraticCurveTo(ex, ey - 20 - pulse * 2.2, ex + 10, ey - 13); ctx.stroke();
  ctx.restore();

  // 长角（在牛身坐标系中保持朝上，回头时呈竖琴形）
  const hornSeed = S + 51;
  const horn1 = sampleQuadratic({ x: hx + 5, y: hy - 17 }, { x: hx + 30, y: hy - 72 }, { x: hx - 16, y: hy - 92 }, 14);
  const horn2 = sampleQuadratic({ x: hx - 8, y: hy - 14 }, { x: hx - 22, y: hy - 62 }, { x: hx - 66, y: hy - 70 }, 14);
  for (const [pts, w] of [[horn2, 10.5], [horn1, 12]]) {
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = w; ctx.beginPath(); tracePath(ctx, pts, false); ctx.stroke();
    ctx.strokeStyle = '#f3e2bd'; ctx.lineWidth = w - 5; ctx.beginPath(); tracePath(ctx, pts, false); ctx.stroke();
    ctx.strokeStyle = 'rgba(242, 200, 128, 0.55)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); tracePath(ctx, pts.slice(1, 12), false); ctx.stroke();
    ctx.restore();
  }
  const hornTip = horn1[horn1.length - 1];
  ctx.beginPath(); ctx.arc(hornTip.x, hornTip.y, 4.6, 0, TAU); ctx.fillStyle = PAL.ink; ctx.fill();

  // 耳朵
  drawCaveFeather(ctx, { base: { x: hx + 2, y: hy - 16 }, control: { x: hx + 26, y: hy - 36 }, tip: { x: hx + 40, y: hy - 28 }, width: 11 }, {
    fill: '#e6c48d', ink: PAL.ink, lw: 3, shaft: PAL.red, shaftAlpha: 0.45, seed: hornSeed, widthScale: 1.5,
  });

  // 惊叹号：证实它真的停下来回头了
  drawSurpriseMark(ctx, hx - 10, hy - 112, S + 61, pulse, PAL.red);
  drawSurpriseMark(ctx, hx + 22, hy - 98, S + 67, 1 - pulse * 0.6, PAL.redDark);

  ctx.restore();
}

function drawHerderHead(ctx, S, variant, localLook, pulse, t) {
  // 圆头、大眼、正视观者方向（塔西里“圆头”岩画）
  const hc = { x: 0, y: -203 };
  ctx.save();
  ctx.translate(hc.x, hc.y + Math.sin(t * 1.6 + S) * 0.8);
  // 头饰羽毛
  const feathers = variant === 'orant'
    ? [[-30, -40], [-15, -50], [2, -54], [19, -50], [33, -40]]
    : [[-10, -46], [4, -50], [18, -42]];
  for (let i = 0; i < feathers.length; i += 1) {
    const [tx, ty] = feathers[i];
    const f = { base: { x: -2 + i * 2, y: -22 }, control: { x: (tx) * 0.55, y: -34 + ty * 0.25 }, tip: { x: tx, y: ty }, width: 11 };
    const fill = i % 3 === 0 ? PAL.ochre : i % 3 === 1 ? PAL.redLight : PAL.cream;
    drawCaveFeather(ctx, f, { fill, fillDark: i % 3 === 1 ? PAL.redDark : null, ink: PAL.ink, lw: 3, shaft: PAL.cream, shaftAlpha: 0.5, seed: S + 71 + i, widthScale: 1.5 });
  }
  // 头
  ctx.beginPath(); ctx.arc(0, 0, 25.5, 0, TAU);
  const hg = ctx.createRadialGradient(-8, -10, 3, 0, 0, 30);
  hg.addColorStop(0, '#d07042'); hg.addColorStop(0.6, '#b85030'); hg.addColorStop(1, '#8d3a22');
  ctx.fillStyle = hg; ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 4.8; ctx.stroke();
  // 头带
  ctx.strokeStyle = PAL.cream; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 21, -2.2, -0.9); ctx.stroke();
  ctx.strokeStyle = PAL.redDark; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(0, 0, 17, -2.1, -1.0); ctx.stroke();
  // 眼睛：两只大圆眼，瞳孔朝向主角
  for (const ex of [-9.4, 9.4]) {
    const ey = -3;
    ctx.beginPath(); ctx.arc(ex, ey, 7.6, 0, TAU); ctx.fillStyle = '#fdf4de'; ctx.fill();
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.7; ctx.stroke();
    ctx.beginPath(); ctx.arc(ex + localLook * 2.6, ey + 0.4, 3.5, 0, TAU); ctx.fillStyle = PAL.ink; ctx.fill();
    ctx.beginPath(); ctx.arc(ex + localLook * 2.6 - 1.1, ey - 0.7, 1.15, 0, TAU); ctx.fillStyle = '#fff9e9'; ctx.fill();
    // 上抬的眉
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ex - 8, ey - 11); ctx.quadraticCurveTo(ex, ey - 17 - pulse * 2.2, ex + 8, ey - 11); ctx.stroke();
  }
  // 鼻子与张开的嘴
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -1); ctx.lineTo(1, 7); ctx.lineTo(-2, 8); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 15.5, 4.8 + pulse * 0.9, 5.8 + pulse * 1.5, 0, 0, TAU);
  ctx.fillStyle = '#2a120c'; ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.4; ctx.stroke();
  // 脸颊红赭纹
  ctx.strokeStyle = 'rgba(250, 232, 200, 0.75)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-19, 6); ctx.lineTo(-14, 8); ctx.moveTo(19, 6); ctx.lineTo(14, 8); ctx.stroke();
  ctx.restore();
}

function drawHerder(ctx, h, heroWorldX, t) {
  const { x, y, s, facing, variant, seed: S } = h;
  const dxh = heroWorldX - x;
  const look = clamp(dxh / 150, -1, 1);
  const localLook = look * facing;
  const urgency = clamp01(1 - Math.abs(dxh) / 680);
  const pulse = 0.5 + 0.5 * Math.sin(t * 4.8 + S * 0.8);
  const wave = Math.sin(t * 3.1 + S * 0.7);
  const breath = Math.sin(t * 1.9 + S) * 1.1;

  ctx.save();
  ctx.translate(x, y + breath * 0.5);
  ctx.scale(facing * s, s);

  // 双腿：外八字站定，脚趾抓地
  const legSpecs = [
    { hip: { x: -16, y: -92 }, ctrl: { x: -34, y: -54 }, foot: { x: -34, y: -8 }, fill: '#8f3a21' },
    { hip: { x: 16, y: -92 }, ctrl: { x: 32, y: -48 }, foot: { x: 32, y: -8 }, fill: '#b24a29' },
  ];
  for (let i = 0; i < legSpecs.length; i += 1) {
    const lg = legSpecs[i];
    const pts = [lg.hip, lg.ctrl, { x: lg.foot.x, y: lg.foot.y - 18 }, lg.foot];
    roughTube(ctx, pts, { outer: 21, inner: 13.5, ink: PAL.ink, fill: lg.fill, seed: S + 5 + i, amp: 1.2 });
    // 脚趾
    ctx.save();
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 4.4; ctx.lineCap = 'round';
    for (let k = -1; k <= 1; k += 1) {
      ctx.beginPath();
      ctx.moveTo(lg.foot.x + k * 4, lg.foot.y + 4);
      ctx.lineTo(lg.foot.x + k * 9 + (i === 0 ? -3 : 3), lg.foot.y + 15);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 躯干：宽肩细腰，矿粉平涂 + 白色点纹
  const torso = [
    { x: -41, y: -156 }, { x: -27, y: -174 }, { x: 0, y: -181 }, { x: 27, y: -174 },
    { x: 41, y: -156 }, { x: 31, y: -118 }, { x: 21, y: -86 }, { x: 0, y: -80 },
    { x: -21, y: -86 }, { x: -31, y: -118 },
  ];
  const tg = ctx.createLinearGradient(-30, -180, 24, -84);
  tg.addColorStop(0, '#bf5a32'); tg.addColorStop(0.55, '#a64426'); tg.addColorStop(1, '#81321d');
  fillRough(ctx, torso, tg, S + 11, { amp: 1.4, per: 5 });
  ctx.save();
  ctx.beginPath(); tracePath(ctx, sampleCatmullRom(torso, 5, true), true); ctx.clip();
  // 白色点纹：四行
  const rows = [[-160, 5, 13, 3.4], [-143, 4, 13, 3.2], [-126, 4, 11, 3.0], [-110, 3, 11, 2.8]];
  for (let r = 0; r < rows.length; r += 1) {
    const [ry, n, gap, rad] = rows[r];
    for (let i = 0; i < n; i += 1) {
      const px = (i - (n - 1) / 2) * gap;
      ctx.beginPath(); ctx.arc(px, ry, rad, 0, TAU);
      ctx.fillStyle = r % 2 === 0 ? PAL.creamLight : PAL.ochreLight; ctx.globalAlpha = 0.9; ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // 胸口小太阳
  ctx.strokeStyle = PAL.ochreLight; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(0, -101, 6.5, 0, TAU); ctx.stroke();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * TAU;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 8.5, -101 + Math.sin(a) * 8.5); ctx.lineTo(Math.cos(a) * 11.5, -101 + Math.sin(a) * 11.5); ctx.stroke();
  }
  // 项圈弧线
  ctx.strokeStyle = 'rgba(250, 232, 200, 0.65)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-24, -168); ctx.quadraticCurveTo(0, -154, 24, -168); ctx.stroke();
  ctx.restore();
  inkRough(ctx, torso, PAL.ink, 5, S + 12, { amp: 1.4, per: 5 });

  // 手臂
  const armOuter = 19; const armInner = 12;
  const drawArm = (pts, fill, seed) => {
    roughTube(ctx, pts, { outer: armOuter, inner: armInner, ink: PAL.ink, fill, seed, amp: 1.4 });
  };
  const drawHand = (p, angle, fingers = 4, seed = 1) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, TAU); ctx.fillStyle = '#c15a31'; ctx.fill();
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3.8; ctx.stroke();
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
    for (let i = 0; i < fingers; i += 1) {
      const a = -0.95 + (i / Math.max(1, fingers - 1)) * 1.9;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
      ctx.lineTo(Math.cos(a) * (20 + (i === 2 ? 3 : 0)), Math.sin(a) * (20 + (i === 2 ? 3 : 0)));
      ctx.stroke();
    }
    ctx.restore();
    void seed;
  };

  if (variant === 'orant') {
    // 双臂高举：向骑行者行注目礼
    const lw = wave * 4;
    const leftPts = [{ x: -28, y: -158 }, { x: -64, y: -190 - lw * 0.4 }, { x: -56 + lw * 0.5, y: -226 - lw }, { x: -54 + lw * 0.6, y: -240 - lw }];
    const rightPts = [{ x: 28, y: -158 }, { x: 66, y: -188 + lw * 0.4 }, { x: 58 - lw * 0.5, y: -224 + lw }, { x: 56 - lw * 0.6, y: -238 + lw }];
    drawArm(leftPts, '#a84527', S + 21);
    drawArm(rightPts, '#b54e2b', S + 22);
    drawHand(leftPts[3], -0.25 + wave * 0.12);
    drawHand(rightPts[3], 0.25 - wave * 0.12);
  } else if (variant === 'staff') {
    // 扶着牧杖的一只手，另一只手高举
    const staffPts = [{ x: 62, y: -4 }, { x: 58, y: -120 }, { x: 55, y: -252 }];
    roughTube(ctx, staffPts, { outer: 11, inner: 5.5, ink: PAL.ink, fill: '#b97a3d', seed: S + 25, amp: 1.6 });
    // 牧杖顶端的羽饰
    drawCaveFeather(ctx, { base: { x: 55, y: -250 }, control: { x: 40, y: -262 }, tip: { x: 26, y: -278 }, width: 11 }, { fill: PAL.ochre, ink: PAL.ink, lw: 3, seed: S + 26, widthScale: 1.5 });
    drawCaveFeather(ctx, { base: { x: 55, y: -250 }, control: { x: 68, y: -266 }, tip: { x: 82, y: -272 }, width: 10 }, { fill: PAL.redLight, ink: PAL.ink, lw: 3, seed: S + 27, widthScale: 1.5 });
    const lw = wave * 4;
    const leftPts = [{ x: -28, y: -158 }, { x: -62, y: -188 - lw * 0.4 }, { x: -54 + lw * 0.5, y: -222 - lw }, { x: -52 + lw * 0.6, y: -235 - lw }];
    const rightPts = [{ x: 28, y: -158 }, { x: 46, y: -134 }, { x: 58, y: -116 }];
    drawArm(leftPts, '#a84527', S + 21);
    drawArm(rightPts, '#b54e2b', S + 22);
    drawHand(leftPts[3], -0.25 + wave * 0.12);
    drawHand(rightPts[2], 0.9, 3);
  } else {
    // point：一手指向鹈鹕，另一手叉腰
    const lw = wave * 3;
    const rightPts = [{ x: 28, y: -158 }, { x: 55, y: -171 }, { x: 79, y: -185 - lw * 0.3 }, { x: 92, y: -188 - lw * 0.3 }];
    const leftPts = [{ x: -28, y: -157 }, { x: -48, y: -126 }, { x: -28, y: -110 }];
    drawArm(leftPts, '#a84527', S + 21);
    drawArm(rightPts, '#b54e2b', S + 22);
    drawHand(leftPts[2], 0.5, 3);
    // 指向的手指：从手掌再向外伸出
    ctx.save();
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(92, -188); ctx.lineTo(108, -192 - lw * 0.4); ctx.stroke();
    ctx.restore();
    drawHand(rightPts[3], 0.05, 3);
  }

  // 头
  drawHerderHead(ctx, S, variant, localLook, pulse, t);

  // 惊叹号（两个，错开闪动）
  drawSurpriseMark(ctx, -40, -286 - urgency * 4, S + 51, pulse, PAL.red);
  drawSurpriseMark(ctx, 40, -274 - urgency * 3, S + 57, 1 - pulse * 0.7, PAL.redDark);

  ctx.restore();
}

function drawCaveAudience(ctx, env) {
  const heroWorldX = 500 - env.dx;
  // 先画牛群，再画牧人：杖、手臂与惊叹号压在牛身之前，每个「回头」动作都不被遮住
  for (const c of CATTLE) drawCattle(ctx, c, heroWorldX, env.t);
  for (const h of HERDERS) drawHerder(ctx, h, heroWorldX, env.t);
}

/* ------------------------------------------------------------------ *
 * 主角：岩画重绘的鹈鹕 × 粗木轮自行车（屏幕层，坐标全部来自 env.pose）
 * ------------------------------------------------------------------ */

function drawDustTrail(ctx, pose, env) {
  const crank = pose.crankAngle;
  const rear = pose.bike.rearWheel.contact;
  const rnd = seededRandom(13);
  ctx.save();
  // 车轮下矿粉扬尘：向后退散的赭石斑
  for (let i = 0; i < 9; i += 1) {
    const life = ((crank / TAU) * 1.7 + i / 9) % 1;
    const px = rear.x - 18 - life * 150 - rnd() * 18;
    const py = rear.y + 2 - Math.sin(life * Math.PI) * (10 + rnd() * 18) - rnd() * 9;
    const rad = (3 + rnd() * 6) * (0.45 + life * 0.9);
    ctx.globalAlpha = (1 - life) * 0.34;
    ctx.fillStyle = i % 3 === 0 ? '#f1c782' : '#a2502c';
    ctx.beginPath(); ctx.ellipse(px, py, rad * 1.7, rad * 0.8, -0.2 + rnd() * 0.4, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 尾羽后的速度岩画线
  for (let i = 0; i < 4; i += 1) {
    const y = 372 + i * 34 + Math.sin(crank * 1.2 + i * 1.3) * 5;
    const x1 = 318 - i * 6 + Math.sin(crank + i) * 6;
    const x0 = x1 - (78 + i * 9);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(70, 34, 18, 0.6)' : 'rgba(150, 61, 33, 0.55)';
    ctx.lineWidth = 6.4 - i * 0.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y + 4);
    ctx.quadraticCurveTo((x0 + x1) / 2, y - 4, x1, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGroundBlot(ctx, pose) {
  const rear = pose.bike.rearWheel.contact;
  const front = pose.bike.frontWheel.contact;
  ctx.save();
  // 炭黑涂抹的地面暗影（在岩石路面上）
  ctx.fillStyle = 'rgba(38, 19, 11, 0.3)';
  ctx.beginPath();
  ctx.ellipse((rear.x + front.x) / 2 + 6, pose.groundY + 10, 236, 13, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(30, 15, 9, 0.34)';
  for (const c of [rear, front]) {
    ctx.beginPath(); ctx.ellipse(c.x - 2, pose.groundY + 7, 50, 6.5, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawWheelCave(ctx, wheel, seed) {
  const { center, radius, angle } = wheel;
  const cx = center.x; const cy = center.y;
  ctx.save();
  // 矿粉晕
  ctx.strokeStyle = 'rgba(158, 63, 32, 0.2)'; ctx.lineWidth = 18;
  ctx.beginPath(); ctx.arc(cx, cy, radius + 4, 0, TAU); ctx.stroke();
  // 外胎：粗刻木圈（炭黑粗线 + 红赭芯线）
  ctx.lineCap = 'round';
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.arc(cx, cy, radius - 6, 0, TAU); ctx.stroke();
  ctx.strokeStyle = PAL.red; ctx.lineWidth = 6.4;
  ctx.beginPath(); ctx.arc(cx, cy, radius - 6, 0, TAU); ctx.stroke();
  // 木圈分节刻痕
  for (let i = 0; i < 12; i += 1) {
    const a = angle + (i / 12) * TAU + 0.17;
    const ca = Math.cos(a); const sa = Math.sin(a);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(246, 224, 178, 0.65)' : 'rgba(36, 23, 17, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx + ca * (radius - 12), cy + sa * (radius - 12));
    ctx.lineTo(cx + ca * (radius), cy + sa * (radius));
    ctx.stroke();
  }
  // 内圈
  ctx.strokeStyle = 'rgba(36, 23, 17, 0.8)'; ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.arc(cx, cy, radius - 19, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(240, 190, 120, 0.35)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(cx, cy, radius - 21.5, 0, TAU); ctx.stroke();

  // 粗木辐条：取 pose 的 16 根辐条中每隔一根 → 8 根粗刻木条（角度仍随 wheel.angle 实时转动）
  for (let i = 0; i < wheel.spokes.length; i += 2) {
    const sp = wheel.spokes[i];
    const dx = sp.to.x - cx; const dy = sp.to.y - cy;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len; const uy = dy / len;
    const tip = { x: cx + ux * (radius - 20), y: cy + uy * (radius - 20) };
    const pts = jittered([center, tip], seed + i * 13, 1.3, { smooth: false });
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = i % 4 === 0 ? 8.6 : 7.2;
    ctx.lineCap = 'round';
    ctx.beginPath(); tracePath(ctx, pts, false); ctx.stroke();
    ctx.strokeStyle = i % 4 === 0 ? PAL.ochreLight : PAL.ochre;
    ctx.lineWidth = i % 4 === 0 ? 4.2 : 3.2;
    ctx.beginPath(); tracePath(ctx, pts, false); ctx.stroke();
    // 木钉
    ctx.beginPath(); ctx.arc(tip.x, tip.y, 2.8, 0, TAU); ctx.fillStyle = PAL.ink; ctx.fill();
  }
  // 轮毂：红赭木饼
  ctx.beginPath(); ctx.arc(cx, cy, 17.5, 0, TAU);
  ctx.fillStyle = PAL.red; ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 5; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 9, 0, TAU);
  ctx.fillStyle = PAL.ochreLight; ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 4.2, 0, TAU); ctx.fillStyle = PAL.ink; ctx.fill();
  // 轮毂高光弧
  ctx.strokeStyle = 'rgba(250, 234, 204, 0.55)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, 12.5, -2.7, -1.5); ctx.stroke();
  // 轮辋上的红赭珠点
  for (let i = 0; i < 4; i += 1) {
    const a = angle + i * (TAU / 4) + 0.5;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * (radius - 19), cy + Math.sin(a) * (radius - 19), 3.4, 0, TAU);
    ctx.fillStyle = PAL.gold; ctx.fill();
  }
  ctx.restore();
}

function drawFrameCave(ctx, pose) {
  const B = pose.bike; const f = B.frame;
  const wood = '#c77a37';
  const woodDark = '#a45a2c';
  // 后三角
  roughTube(ctx, [f.bb, B.rearHub], { outer: 10, inner: 5.2, ink: PAL.ink, fill: woodDark, seed: 511, amp: 1.1 });
  roughTube(ctx, [f.seatCluster, B.rearHub], { outer: 10, inner: 5.2, ink: PAL.ink, fill: woodDark, seed: 512, amp: 1.1 });
  // 主三角
  roughTube(ctx, [f.seatCluster, f.topTubeFront], { outer: 13, inner: 7, ink: PAL.ink, fill: wood, seed: 513, amp: 1.3 });
  roughTube(ctx, [f.bb, f.downTubeFront], { outer: 13, inner: 7, ink: PAL.ink, fill: wood, seed: 514, amp: 1.3 });
  roughTube(ctx, [f.seatCluster, f.bb], { outer: 13, inner: 7, ink: PAL.ink, fill: wood, seed: 515, amp: 1.3 });
  roughTube(ctx, [f.headTop, f.headBottom], { outer: 16, inner: 9, ink: PAL.ink, fill: '#b66634', seed: 516, amp: 1.2 });
  roughTube(ctx, [f.seatPostTop, f.seatCluster], { outer: 9, inner: 4.4, ink: PAL.ink, fill: PAL.ochreLight, seed: 517, amp: 1.0 });
  // 前叉
  roughTube(ctx, f.fork.points, { outer: 12, inner: 6.2, ink: PAL.ink, fill: wood, seed: 518, amp: 1.2 });
  // 把立与车把
  roughTube(ctx, [f.steerTop, f.stemClamp], { outer: 9, inner: 4.4, ink: PAL.ink, fill: PAL.ochreLight, seed: 519, amp: 1.0 });
  roughTube(ctx, B.handlebar.points, { outer: 10, inner: 5.2, ink: PAL.ink, fill: wood, seed: 520, amp: 1.2 });
  roughTube(ctx, [B.handlebar.gripStart, B.handlebar.gripEnd], { outer: 15, inner: 8.4, ink: PAL.ink, fill: PAL.ochreLight, seed: 521, amp: 1.0 });
  // 铃铛：一枚小圆日轮
  const bell = B.handlebar.bell;
  ctx.beginPath(); ctx.arc(bell.x, bell.y, 8.6, 0, TAU); ctx.fillStyle = PAL.gold; ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(bell.x, bell.y, 2.6, 0, TAU); ctx.fillStyle = PAL.ink; ctx.fill();
  // 木鞍：深色垫 + 红赭纹
  const saddle = B.saddle.outline;
  fillRough(ctx, saddle, PAL.charcoal, 531, { amp: 1.0, per: 4 });
  ctx.save();
  ctx.beginPath(); tracePath(ctx, sampleCatmullRom(saddle, 5, true), true); ctx.clip();
  ctx.strokeStyle = 'rgba(188, 89, 47, 0.8)'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(360, 545); ctx.quadraticCurveTo(420, 538, 494, 547); ctx.stroke();
  ctx.strokeStyle = 'rgba(240, 200, 128, 0.55)'; ctx.lineWidth = 1.8; ctx.setLineDash([4, 5]);
  ctx.beginPath(); ctx.moveTo(364, 553); ctx.quadraticCurveTo(422, 548, 488, 551); ctx.stroke();
  ctx.restore();
  inkRough(ctx, saddle, PAL.ink, 4.6, 532, { amp: 1.0, per: 4 });
  // 鞍尾系着的两根羽毛饰物，随踩踏轻摆
  const tail = B.saddle.tail;
  const sw = Math.sin(pose.crankAngle * 1.3) * 5;
  drawCaveFeather(ctx, { base: { x: tail.x + 2, y: tail.y + 2 }, control: { x: tail.x - 16 + sw * 0.4, y: tail.y + 18 }, tip: { x: tail.x - 24 + sw, y: tail.y + 46 }, width: 10 }, {
    fill: PAL.redLight, fillDark: PAL.redDark, ink: PAL.ink, lw: 2.8, shaft: PAL.cream, shaftAlpha: 0.65, seed: 541, widthScale: 1.5,
  });
  drawCaveFeather(ctx, { base: { x: tail.x - 3, y: tail.y + 4 }, control: { x: tail.x - 2 + sw * 0.3, y: tail.y + 22 }, tip: { x: tail.x - 4 + sw * 0.8, y: tail.y + 50 }, width: 9 }, {
    fill: PAL.ochreLight, fillDark: PAL.ochre, ink: PAL.ink, lw: 2.6, shaft: PAL.cream, shaftAlpha: 0.6, seed: 542, widthScale: 1.5,
  });
}

function drawDrivetrainCave(ctx, pose) {
  const B = pose.bike;
  // 链条：炭线 + 随链节移动的赭石虚线
  const loop = B.chain.loop;
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(36, 23, 17, 0.9)'; ctx.lineWidth = 6.2;
  ctx.beginPath(); tracePath(ctx, loop, true); ctx.stroke();
  ctx.setLineDash([5.5, 5]);
  ctx.lineDashOffset = -(B.chain.travel % 10.5);
  ctx.strokeStyle = PAL.ochreLight; ctx.lineWidth = 2.6;
  ctx.beginPath(); tracePath(ctx, loop, true); ctx.stroke();
  ctx.restore();

  // 牙盘：木齿盘
  const ring = B.chainring;
  const ringPts = gearPoints(ring.center, ring.radius, 22, 5.4, pose.crankAngle);
  fillRough(ctx, ringPts, '#c9822f', 551, { smooth: false, amp: 0.7 });
  inkRough(ctx, ringPts, PAL.ink, 4.2, 552, { smooth: false, amp: 0.7 });
  ctx.beginPath(); ctx.arc(ring.center.x, ring.center.y, 20, 0, TAU); ctx.fillStyle = PAL.redDark; ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.6; ctx.stroke();
  for (let i = 0; i < 5; i += 1) {
    const a = pose.crankAngle + (i / 5) * TAU;
    ctx.beginPath(); ctx.arc(ring.center.x + Math.cos(a) * 14, ring.center.y + Math.sin(a) * 14, 3.4, 0, TAU);
    ctx.fillStyle = PAL.ochreLight; ctx.fill();
  }
  // 飞轮
  const cog = B.cog;
  const cogPts = gearPoints(cog.center, cog.radius, 12, 3, cog.angle);
  fillRough(ctx, cogPts, PAL.ochre, 553, { smooth: false, amp: 0.6 });
  inkRough(ctx, cogPts, PAL.ink, 3.2, 554, { smooth: false, amp: 0.6 });
  ctx.beginPath(); ctx.arc(cog.center.x, cog.center.y, 5, 0, TAU); ctx.fillStyle = PAL.ink; ctx.fill();
}

function drawCrankCave(ctx, pose, side) {
  const c = pose.bike.crank[side];
  const far = side === 'far';
  roughTube(ctx, [c.armStart, c.armEnd], {
    outer: far ? 10 : 13, inner: far ? 5 : 6.8,
    ink: PAL.ink, fill: far ? '#8f4c29' : PAL.ochreLight, seed: far ? 561 : 563, amp: 1.0,
  });
  // 踏板：横向木块
  const pd = c.pedal;
  ctx.save();
  ctx.fillStyle = far ? '#9a5a32' : PAL.gold;
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 4.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(pd.center.x - 25, pd.center.y - 4);
  ctx.lineTo(pd.center.x + 25, pd.center.y - 4);
  ctx.lineTo(pd.center.x + 25, pd.center.y + 4);
  ctx.lineTo(pd.center.x - 25, pd.center.y + 4);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(pd.center.x, pd.center.y, 4.4, 0, TAU);
  ctx.fillStyle = PAL.ink; ctx.fill();
  ctx.strokeStyle = 'rgba(250, 232, 196, 0.55)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(pd.center.x - 18, pd.center.y + 0.6); ctx.lineTo(pd.center.x + 12, pd.center.y + 0.6); ctx.stroke();
  ctx.restore();
  // 曲柄端盖
  ctx.beginPath(); ctx.arc(c.armEnd.x, c.armEnd.y, far ? 5.6 : 7, 0, TAU);
  ctx.fillStyle = far ? '#8f4c29' : PAL.creamLight; ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.8; ctx.stroke();
  // 中轴
  ctx.beginPath(); ctx.arc(c.armStart.x, c.armStart.y, 7.5, 0, TAU);
  ctx.fillStyle = PAL.charcoal; ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2.4; ctx.stroke();
}

function drawLegCave(ctx, leg, far) {
  const { hip, hock, ankle, foot } = leg;
  const fill = far ? '#934a26' : '#d06c2c';
  const fillDark = far ? '#733a1e' : '#a64f24';
  const outer = far ? 17 : 20;
  const inner = far ? 8.6 : 11.4;
  roughTube(ctx, [hip, { x: (hip.x + hock.x) / 2, y: (hip.y + hock.y) / 2 }, hock], { outer, inner, ink: PAL.ink, fill, seed: far ? 571 : 573, amp: 1.6, outerAlpha: far ? 0.9 : 1 });
  roughTube(ctx, [hock, { x: (hock.x + ankle.x) / 2, y: (hock.y + ankle.y) / 2 }, ankle], { outer: far ? 11 : 13, inner: far ? 5 : 6.2, ink: PAL.ink, fill, seed: far ? 575 : 577, amp: 1.2, outerAlpha: far ? 0.9 : 1 });
  // 关节点
  for (const [p, r] of [[hock, far ? 8 : 9.6], [ankle, far ? 6 : 7]]) {
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU);
    ctx.fillStyle = fillDark; ctx.fill();
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3.2; ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x - r * 0.3, p.y - r * 0.3, r * 0.32, 0, TAU);
    ctx.fillStyle = 'rgba(250, 232, 196, 0.55)'; ctx.fill();
  }
  // 蹼足
  const footFill = far ? '#934a26' : '#d06c2c';
  fillRough(ctx, foot.outline, footFill, far ? 581 : 583, { amp: 1.0, per: 4 });
  inkRough(ctx, foot.outline, PAL.ink, far ? 3.4 : 4.2, far ? 585 : 587, { amp: 1.0, per: 4, alpha: far ? 0.88 : 1 });
  ctx.save();
  ctx.strokeStyle = far ? 'rgba(36, 23, 17, 0.7)' : PAL.ink;
  ctx.lineWidth = far ? 1.8 : 2.2;
  ctx.lineCap = 'round';
  for (const toe of foot.toes) {
    ctx.beginPath();
    ctx.moveTo(toe.base.x, toe.base.y);
    ctx.quadraticCurveTo(toe.mid.x - 2, toe.mid.y, toe.tip.x, toe.tip.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTorsoCave(ctx, pose) {
  const P = pose.pelican;
  const torso = P.torso;
  const pts = torso.outline;
  const g = ctx.createLinearGradient(600, 370, 400, 530);
  g.addColorStop(0, '#faedd0');
  g.addColorStop(0.5, '#f0d9ab');
  g.addColorStop(1, '#d6b078');
  fillRough(ctx, pts, g, 601, { amp: 2.6, per: 6 });
  mineralGrain(ctx, pts, 602, { tones: ['#b65d2f', '#fdf2d8', '#8c4a25', '#e3a049'], count: 26, maxR: 8, alpha: 0.18, stipple: 60, stippleAlpha: 0.26 });

  // 内部红赭矿彩饰带
  const c = torso.center;
  const ux0 = torso.chest.x - torso.rump.x;
  const uy0 = torso.chest.y - torso.rump.y;
  const ul = Math.hypot(ux0, uy0) || 1;
  const ux = ux0 / ul; const uy = uy0 / ul;
  const vx = -uy; const vy = ux;
  ctx.save();
  ctx.beginPath(); tracePath(ctx, sampleCatmullRom(pts, 5, true), true); ctx.clip();
  for (const [off, w, alpha, color] of [[-22, 6.5, 0.4, PAL.red], [8, 8.5, 0.33, PAL.redLight], [36, 6, 0.3, PAL.redDark]]) {
    ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 12; i += 1) {
      const t = -160 + i * 28;
      const px = c.x + ux * t + vx * (off + Math.sin(i * 0.8) * 3);
      const py = c.y + uy * t + vy * (off + Math.sin(i * 0.8) * 3);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // 背脊一排红点
  for (let i = 0; i < 8; i += 1) {
    const t = -100 + i * 26;
    const px = c.x + ux * t + vx * (-34);
    const py = c.y + uy * t + vy * (-34);
    ctx.beginPath(); ctx.arc(px, py, 4.3, 0, TAU);
    ctx.fillStyle = i % 2 === 0 ? PAL.red : PAL.redDark; ctx.globalAlpha = 0.75; ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 腹侧浅奶油小点
  for (let i = 0; i < 8; i += 1) {
    const t = -80 + i * 23;
    const px = c.x + ux * t + vx * 42;
    const py = c.y + uy * t + vy * 42;
    ctx.beginPath(); ctx.arc(px, py, 2.8, 0, TAU);
    ctx.fillStyle = PAL.creamLight; ctx.globalAlpha = 0.8; ctx.fill();
  }
  ctx.restore();

  // 粗炭轮廓 + 局部红赭复线
  inkRough(ctx, pts, PAL.ink, 5.8, 603, { amp: 2.6, per: 6 });
  inkRough(ctx, pts.filter((_, i) => i % 3 === 0), 'rgba(140, 56, 30, 0.55)', 2.3, 604, { amp: 3.1, per: 5 });
}

function drawWingCave(ctx, pose, side) {
  const P = pose.pelican;
  const wing = P.wings[side];
  const near = side === 'near';
  // 覆羽：红赭平涂 + 奶油色鳞状羽纹
  const coverts = wing.covertsOutline;
  const cg = ctx.createLinearGradient(near ? 520 : 530, near ? 410 : 400, near ? 540 : 540, near ? 510 : 505);
  cg.addColorStop(0, near ? '#c05a2d' : '#96472a');
  cg.addColorStop(0.6, near ? '#a74425' : '#7f3a22');
  cg.addColorStop(1, near ? '#7d2f1c' : '#61291a');
  fillRough(ctx, coverts, cg, near ? 611 : 631, { amp: 2.1, per: 5, alpha: near ? 1 : 0.92 });
  mineralGrain(ctx, coverts, near ? 612 : 632, { tones: ['#f2d9a8', '#5a2415', '#d98642'], count: 12, maxR: 7, alpha: 0.16, stipple: 26, stippleAlpha: 0.22 });
  ctx.save();
  ctx.beginPath(); tracePath(ctx, sampleCatmullRom(coverts, 5, true), true); ctx.clip();
  const bb = boundsOf(coverts);
  ctx.strokeStyle = near ? 'rgba(246, 222, 175, 0.6)' : 'rgba(240, 210, 160, 0.4)';
  ctx.lineWidth = near ? 2.4 : 2.0;
  ctx.lineCap = 'round';
  const rowGap = 15;
  let rowIndex = 0;
  for (let y = bb.minY + 16; y < bb.maxY + 8; y += rowGap) {
    const startX = bb.minX - 10 + (rowIndex % 2 ? 9 : 0);
    for (let x = startX; x < bb.maxX + 12; x += 18) {
      ctx.beginPath();
      ctx.arc(x, y, 8.6, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
    }
    rowIndex += 1;
  }
  ctx.restore();
  inkRough(ctx, coverts, PAL.ink, near ? 5.4 : 4.6, near ? 613 : 633, { amp: 2.1, per: 5, alpha: near ? 1 : 0.9 });

  // 初级飞羽：长而醒目的炭黑/红赭矿粉羽
  const primaries = wing.primaries;
  for (let i = 0; i < primaries.length; i += 1) {
    const f = primaries[i];
    const dark = i % 2 === 0;
    drawCaveFeather(ctx, f, {
      fill: near ? (dark ? '#4a2c1d' : '#b24b27') : (dark ? '#3b2419' : '#8c3f24'),
      fillDark: near ? (dark ? '#1b110c' : '#7c2e1a') : (dark ? '#170e0a' : '#652b19'),
      ink: PAL.ink, lw: near ? 3.8 : 3.2, shaft: PAL.cream, shaftAlpha: near ? 0.62 : 0.45,
      seed: (near ? 621 : 641) + i * 7, widthScale: 1.6, alpha: near ? 1 : 0.92,
      barbs: near ? 3 : 2,
    });
  }
}

function drawTailCave(ctx, pose) {
  const feathers = pose.pelican.tailFeathers;
  const fills = ['#3a2318', '#9c3e21', '#c07a39', '#9c3e21', '#3a2318'];
  for (let i = 0; i < feathers.length; i += 1) {
    drawCaveFeather(ctx, feathers[i], {
      fill: fills[i % fills.length], fillDark: i % 2 === 0 ? '#170e0a' : '#6e2916',
      ink: PAL.ink, lw: 3.8, shaft: PAL.cream, shaftAlpha: 0.55, seed: 651 + i * 5, widthScale: 1.65, barbs: 2,
    });
  }
}

function drawNeckCave(ctx, pose) {
  const neck = pose.pelican.neck;
  const g = ctx.createLinearGradient(610, 385, 640, 300);
  g.addColorStop(0, '#ecd3a2');
  g.addColorStop(0.6, '#f6e4bd');
  g.addColorStop(1, '#fbf0d4');
  fillRough(ctx, neck.outline, g, 661, { amp: 1.8, per: 5 });
  // 颈部横向红赭环带
  ctx.save();
  ctx.beginPath(); tracePath(ctx, sampleCatmullRom(neck.outline, 5, true), true); ctx.clip();
  ctx.lineCap = 'round';
  for (const [idx, color, w, alpha] of [[2, PAL.red, 7, 0.44], [4, PAL.ochre, 5, 0.5], [7, PAL.redDark, 4.5, 0.34]]) {
    ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(neck.left[idx].x, neck.left[idx].y); ctx.lineTo(neck.right[idx].x, neck.right[idx].y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // 颈中线的圆点羽纹
  for (let i = 3; i < neck.points.length - 2; i += 2) {
    const p = neck.points[i];
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, TAU);
    ctx.fillStyle = 'rgba(236, 185, 110, 0.85)'; ctx.fill();
    ctx.strokeStyle = 'rgba(36, 23, 17, 0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  ctx.restore();
  inkRough(ctx, neck.outline, PAL.ink, 5.4, 662, { amp: 1.8, per: 5 });
}

function drawCrestCave(ctx, pose) {
  const crest = pose.pelican.crest;
  for (let i = 0; i < crest.length; i += 1) {
    const f = crest[i];
    drawCaveFeather(ctx, f, {
      fill: i % 2 === 0 ? '#c15a2d' : PAL.gold,
      fillDark: i % 2 === 0 ? PAL.redDark : '#a56a28',
      ink: PAL.ink, lw: 3.4, shaft: PAL.creamLight, shaftAlpha: 0.6, seed: 671 + i * 5, widthScale: 1.65,
    });
  }
}

function drawHeadAndBeakCave(ctx, pose) {
  const P = pose.pelican;
  const head = P.head;
  // 头：矿粉奶油椭圆
  ctx.save();
  ctx.translate(head.center.x, head.center.y);
  ctx.rotate(head.angle);
  const hg = ctx.createRadialGradient(-10, -12, 4, 0, 0, 44);
  hg.addColorStop(0, '#fdf3da');
  hg.addColorStop(0.62, '#f1d9aa');
  hg.addColorStop(1, '#d3ab72');
  ctx.beginPath(); ctx.ellipse(0, 0, head.rx + 1.5, head.ry + 1.5, 0, 0, TAU);
  ctx.fillStyle = hg; ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 5.2; ctx.stroke();
  // 眼圈红赭矿彩
  const ex = P.eyes.near.center.x - head.center.x;
  const ey = P.eyes.near.center.y - head.center.y;
  ctx.beginPath(); ctx.ellipse(ex, ey + 3, 17, 14, 0.1, 0, TAU);
  ctx.fillStyle = 'rgba(190, 92, 45, 0.42)'; ctx.fill();
  ctx.restore();

  // 喉囊：金赭大囊袋 + 手绘网格纹
  const pouch = P.pouch;
  const pg = ctx.createLinearGradient(705, 320, 790, 418);
  pg.addColorStop(0, '#f0b84b');
  pg.addColorStop(0.5, '#e59d38');
  pg.addColorStop(1, '#c3732a');
  fillRough(ctx, pouch.outline, pg, 681, { amp: 2.1, per: 5 });
  mineralGrain(ctx, pouch.outline, 682, { tones: ['#fbe5ae', '#9a4d1d', '#d8822f'], count: 12, maxR: 8, alpha: 0.2, stipple: 26, stippleAlpha: 0.25 });
  ctx.save();
  ctx.beginPath(); tracePath(ctx, sampleCatmullRom(pouch.outline, 5, true), true); ctx.clip();
  const pbb = boundsOf(pouch.outline);
  ctx.strokeStyle = 'rgba(122, 60, 22, 0.4)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (let x = pbb.x + 18; x < pbb.maxX; x += 21) {
    ctx.beginPath();
    ctx.moveTo(x, pbb.minY + 4);
    ctx.quadraticCurveTo(x + 5, pbb.cy + 14, x + 4, pbb.maxY + 4);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 232, 170, 0.42)'; ctx.lineWidth = 2;
  for (let y = pbb.minY + 30; y < pbb.maxY; y += 22) {
    ctx.beginPath();
    ctx.moveTo(pbb.x - 4, y);
    ctx.quadraticCurveTo(pbb.cx, y + 8, pbb.maxX + 4, y - 2);
    ctx.stroke();
  }
  ctx.restore();
  inkRough(ctx, pouch.outline, PAL.ink, 5.2, 683, { amp: 2.1, per: 5 });

  // 下喙
  const lower = P.lowerBeak;
  fillRough(ctx, lower.outline, '#c48430', 691, { amp: 1.1, per: 4 });
  inkRough(ctx, lower.outline, PAL.ink, 4.2, 692, { amp: 1.1, per: 4 });
  // 上喙
  const upper = P.upperBeak;
  const ug = ctx.createLinearGradient(690, 280, 860, 335);
  ug.addColorStop(0, '#f4cd66');
  ug.addColorStop(0.55, '#e9b042');
  ug.addColorStop(1, '#cf8c2c');
  fillRough(ctx, upper.outline, ug, 695, { amp: 1.9, per: 4 });
  mineralGrain(ctx, upper.outline, 696, { tones: ['#fbe8ad', '#a66a22', '#dd9a3d'], count: 8, maxR: 6, alpha: 0.2, stipple: 16, stippleAlpha: 0.25 });
  inkRough(ctx, upper.outline, PAL.ink, 5.2, 697, { amp: 1.9, per: 4 });
  // 喙脊线与鼻
  inkRough(ctx, upper.ridge, 'rgba(36, 23, 17, 0.82)', 2.6, 698, { amp: 0.9, smooth: true, closed: false, per: 4 });
  const nos = P.beak.nostril;
  ctx.save();
  ctx.translate(nos.x, nos.y); ctx.rotate(nos.angle || 0);
  ctx.beginPath(); ctx.ellipse(0, 0, nos.rx * 0.8, nos.ry * 1.15, 0, 0, TAU);
  ctx.fillStyle = 'rgba(36, 23, 17, 0.82)'; ctx.fill();
  ctx.restore();
  // 喙尖钩：炭黑一点
  ctx.beginPath(); ctx.arc(upper.hookTip.x - 2, upper.hookTip.y - 3, 4.6, 0, TAU);
  ctx.fillStyle = PAL.ink; ctx.fill();
  // 喙上小裂纹矿彩
  ctx.strokeStyle = 'rgba(120, 64, 24, 0.5)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(744, 305); ctx.lineTo(760, 313); ctx.moveTo(780, 314); ctx.lineTo(796, 321); ctx.stroke();

  // 眼睛：大圆眼、黑瞳、奶白高光
  const eye = P.eyes.near;
  ctx.beginPath(); ctx.arc(eye.center.x, eye.center.y, 11.6, 0, TAU);
  ctx.fillStyle = '#fdf5e3'; ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(eye.center.x + 2.2, eye.center.y + 0.7, 5.2, 0, TAU);
  ctx.fillStyle = PAL.ink; ctx.fill();
  ctx.beginPath(); ctx.arc(eye.center.x + 0.5, eye.center.y - 1.4, 1.9, 0, TAU);
  ctx.fillStyle = '#fff9ec'; ctx.fill();
  // 眉线：高高挑起
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3.8; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(eye.center.x - 14, eye.center.y - 12);
  ctx.quadraticCurveTo(eye.center.x + 1, eye.center.y - 22, eye.center.x + 16, eye.center.y - 12);
  ctx.stroke();
  // 下颌/颈缘红赭小羽斑
  ctx.fillStyle = 'rgba(154, 61, 33, 0.7)';
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.arc(head.center.x - 20 + i * 4.8, head.center.y + 20 + i * 1.8, 2.6, 0, TAU);
    ctx.fill();
  }
}

function drawCaveHero(ctx, pose, env) {
  const B = pose.bike;
  drawDustTrail(ctx, pose, env);
  drawGroundBlot(ctx, pose);
  // 远侧曲柄、踏板、腿
  drawCrankCave(ctx, pose, 'far');
  drawLegCave(ctx, pose.pelican.legs.far, true);
  // 轮组
  drawWheelCave(ctx, B.rearWheel, 521);
  drawWheelCave(ctx, B.frontWheel, 541);
  // 车架
  drawFrameCave(ctx, pose);
  // 传动
  drawDrivetrainCave(ctx, pose);
  // 近侧曲柄与踏板
  drawCrankCave(ctx, pose, 'near');
  // 近侧腿
  drawLegCave(ctx, pose.pelican.legs.near, false);
  // 远翼 → 尾 → 躯干 → 近翼 → 颈 → 冠羽 → 头与喙
  drawWingCave(ctx, pose, 'far');
  drawTailCave(ctx, pose);
  drawTorsoCave(ctx, pose);
  drawWingCave(ctx, pose, 'near');
  drawNeckCave(ctx, pose);
  drawCrestCave(ctx, pose);
  drawHeadAndBeakCave(ctx, pose);
}

/* ------------------------------------------------------------------ *
 * 路面：起伏赤褐岩层 + 矿粉涂抹路径
 * ------------------------------------------------------------------ */

function drawCaveRoad(ctx, env) {
  const { dx } = env;
  ctx.save();
  // 路面区域 y 818..1000（世界层，1.0× 滚动）
  const rg = ctx.createLinearGradient(0, 815, 0, 1000);
  rg.addColorStop(0, '#8f4f2c');
  rg.addColorStop(0.28, '#7a3e22');
  rg.addColorStop(0.7, '#5c2c17');
  rg.addColorStop(1, '#3e1c0e');
  ctx.fillStyle = rg;
  ctx.fillRect(WALL.x0 - 90, 818, WALL.w + 180, 182);

  // 波状岩层线
  for (let row = 0; row < 5; row += 1) {
    const baseY = 856 + row * 30;
    ctx.beginPath();
    for (let x = WALL.x0 - 90; x <= WALL.x0 + WALL.w + 90; x += 34) {
      const y = baseY + (noise1(x * 0.006 + row * 9.1, 300 + row) - 0.5) * 22 + Math.sin(x * 0.012 + row) * 4;
      if (x === WALL.x0 - 90) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = row % 2 === 0 ? 'rgba(34, 16, 8, 0.42)' : 'rgba(228, 166, 96, 0.16)';
    ctx.lineWidth = row % 2 === 0 ? 3 : 1.8;
    ctx.stroke();
  }

  // 矿粉涂抹路径：一条被扫开的浅赭色粉末带
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i += 1) {
    const y = 829 + i * 5.2;
    ctx.beginPath();
    for (let x = WALL.x0 - 90; x <= WALL.x0 + WALL.w + 90; x += 26) {
      const yy = y + (noise1(x * 0.011 + i * 3.3, 500 + i) - 0.5) * 5;
      if (x === WALL.x0 - 90) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.strokeStyle = i === 0 ? 'rgba(244, 206, 142, 0.5)' : 'rgba(218, 172, 106, ' + (0.34 - i * 0.05) + ')';
    ctx.lineWidth = i === 0 ? 4.2 : 8.5;
    ctx.stroke();
  }
  ctx.restore();

  // 世界坐标里的小石块、脚印、粉笔涂抹划痕（随 1.0× 卷轴一起走）
  const rnd = seededRandom('cave-road-marks-2026');
  for (let i = 0; i < 26; i += 1) {
    const wx = WALL.x0 + 20 + rnd() * (WALL.w - 40);
    const wy = 856 + rnd() * 124;
    const rr = 4 + rnd() * 11;
    const dark = rnd() < 0.55;
    ctx.fillStyle = dark ? 'rgba(34, 16, 8, 0.48)' : 'rgba(226, 171, 100, 0.24)';
    ctx.beginPath(); ctx.ellipse(wx, wy, rr * 1.8, rr * 0.62, (rnd() - 0.5) * 0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(244, 211, 150, 0.22)';
    ctx.beginPath(); ctx.ellipse(wx - rr * 0.35, wy - rr * 0.2, rr * 0.62, rr * 0.24, -0.2, 0, TAU); ctx.fill();
  }
  for (let i = 0; i < 7; i += 1) {
    const wx = WALL.x0 + 120 + rnd() * (WALL.w - 200);
    const wy = 834 + rnd() * 12;
    ctx.strokeStyle = 'rgba(248, 218, 160, ' + (0.2 + rnd() * 0.2) + ')';
    ctx.lineWidth = 2.2 + rnd() * 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(wx + 18, wy + 2, wx + 34 + rnd() * 22, wy - 1 + rnd() * 3);
    ctx.stroke();
  }
  // 史前赤足印（也随卷轴滚动）
  for (let i = 0; i < 4; i += 1) {
    const wx = 142 + i * 288 + rnd() * 30;
    ctx.save();
    ctx.translate(wx, 926 + i * 12);
    ctx.rotate(-0.16);
    ctx.fillStyle = 'rgba(30, 14, 8, 0.34)';
    ctx.beginPath(); ctx.ellipse(0, 0, 19, 7.5, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-22, -2, 6.5, 5, 0, 0, TAU); ctx.fill();
    for (let t = 0; t < 5; t += 1) { ctx.beginPath(); ctx.arc(20 + t * 2.4, -5 + t * 1.4, 2.5, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  // 路面顶缘的浅色矿粉边线与压暗
  const top = ctx.createLinearGradient(0, 814, 0, 844);
  top.addColorStop(0, 'rgba(54, 27, 14, 0)');
  top.addColorStop(1, 'rgba(54, 27, 14, 0.35)');
  ctx.fillStyle = top; ctx.fillRect(WALL.x0 - 90, 814, WALL.w + 180, 30);
  ctx.restore();
  void dx;
}

/* ------------------------------------------------------------------ *
 * 标题卡与收束
 * ------------------------------------------------------------------ */

function drawRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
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

function drawCaveTitle(ctx, env) {
  const local = env.local;
  const enter = smoothstep(0.09, 0.47, local);
  const exit = 1 - smoothstep(5.52, 5.86, local);
  const alpha = clamp01(enter * exit);
  if (alpha <= 0.001) return;
  const slide = (1 - enter) * -8;

  ctx.save();
  // 严格安全柱：舞台过框 clip 交集为 x∈[351.85, 648.15]。
  // 题签外接（含墨边/抖动/投影）全部落在 x∈[359.7, 640] 内，local 0.5–5.5 任意时刻都不被裁切。
  ctx.translate(362, 28 + slide);
  ctx.globalAlpha = alpha;

  const w = 276; const h = 158;
  // 石片投影（右移 4、下移 6）
  ctx.save();
  ctx.translate(4, 6);
  ctx.fillStyle = 'rgba(30, 14, 8, 0.32)';
  ctx.beginPath();
  ctx.moveTo(8, 8); ctx.lineTo(w - 10, 4); ctx.lineTo(w - 1, 22); ctx.lineTo(w - 4, h - 12);
  ctx.lineTo(w - 24, h + 2); ctx.lineTo(12, h - 2); ctx.lineTo(2, h - 20); ctx.lineTo(5, 28); ctx.closePath();
  ctx.fill();
  ctx.restore();

  const slab = [
    { x: 6, y: 10 }, { x: 56, y: 3 }, { x: 120, y: 6 }, { x: 182, y: 1 }, { x: w - 24, y: 6 },
    { x: w - 4, y: 20 }, { x: w - 8, y: 64 }, { x: w - 2, y: 110 }, { x: w - 18, y: h - 8 },
    { x: w - 112, y: h - 3 }, { x: 58, y: h - 2 }, { x: 34, y: h + 1 }, { x: 6, y: h - 20 },
    { x: 10, y: 100 }, { x: 0, y: 56 }, { x: 6, y: 28 },
  ];
  const sg = ctx.createLinearGradient(0, 0, w * 0.7, h);
  sg.addColorStop(0, '#f3ddb0');
  sg.addColorStop(0.55, '#e9cb94');
  sg.addColorStop(1, '#d5ae70');
  fillRough(ctx, slab, sg, 711, { amp: 1.4, per: 3 });
  mineralGrain(ctx, slab, 712, { tones: ['#b58248', '#fbf0d4', '#8a5a30'], count: 10, maxR: 6, alpha: 0.16, stipple: 28, stippleAlpha: 0.24 });
  inkRough(ctx, slab, PAL.ink, 3.8, 713, { amp: 1.5, per: 3 });
  inkRough(ctx, slab.map((p) => ({ x: p.x + 3.4, y: p.y + 3.4 })), 'rgba(140, 76, 36, 0.45)', 1.5, 714, { amp: 1.8, per: 3 });

  // 眉栏：左侧塔西里圆头小人 + 小太阳，右侧年代
  ctx.save();
  ctx.translate(42, 29);
  ctx.scale(0.34, 0.34);
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 6.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.fillStyle = PAL.red;
  ctx.beginPath();
  ctx.moveTo(-15, -26); ctx.lineTo(15, -26); ctx.lineTo(11, 18); ctx.lineTo(0, 28); ctx.lineTo(-11, 18); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-14, -22); ctx.lineTo(-28, -42); ctx.lineTo(-22, -56); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(14, -22); ctx.lineTo(28, -42); ctx.lineTo(22, -56); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-8, 22); ctx.lineTo(-18, 38); ctx.lineTo(-20, 46); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, 22); ctx.lineTo(18, 38); ctx.lineTo(20, 46); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -40, 11.5, 0, TAU);
  ctx.fillStyle = PAL.redLight; ctx.fill(); ctx.stroke();
  ctx.fillStyle = PAL.creamLight;
  ctx.beginPath(); ctx.arc(-3.6, -41, 2.1, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(3.6, -41, 2.1, 0, TAU); ctx.fill();
  ctx.strokeStyle = PAL.gold; ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.moveTo(0, -51); ctx.lineTo(-5, -62); ctx.moveTo(0, -51); ctx.lineTo(4, -63); ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(69, 29);
  ctx.strokeStyle = PAL.redDark; ctx.lineWidth = 1.9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 4.4, 0, TAU); ctx.stroke();
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * TAU + 0.2;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 6.6, Math.sin(a) * 6.6); ctx.lineTo(Math.cos(a) * 9.6, Math.sin(a) * 9.6); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, 0, 1.9, 0, TAU); ctx.fillStyle = PAL.redDark; ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(112, 58, 30, 0.5)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(86, 29); ctx.lineTo(154, 29); ctx.stroke();
  ctx.fillStyle = PAL.red; ctx.beginPath(); ctx.arc(158, 29, 1.9, 0, TAU); ctx.fill();
  ctx.fillStyle = PAL.redDark;
  ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
  ctx.font = '700 19px ' + FONT_KAI;
  ctx.letterSpacing = '0.5px';
  ctx.fillText('约前4000', w - 18, 35.5);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // 中文题名：居中一行 50px（物理 ≈54px），红赭错位底影 + 矿物磨蚀点
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 50px ' + FONT_KAI;
  ctx.letterSpacing = '1px';
  ctx.fillStyle = 'rgba(150, 60, 30, 0.64)';
  ctx.fillText('撒哈拉岩画', w / 2 + 2.1, 103.2);
  ctx.fillStyle = PAL.ink;
  ctx.fillText('撒哈拉岩画', w / 2, 101);
  const wear = seededRandom('cave-title-wear-3');
  ctx.fillStyle = 'rgba(233, 203, 148, 0.72)';
  for (let i = 0; i < 14; i += 1) {
    const px = 18 + wear() * (w - 36);
    const py = 58 + wear() * 36;
    ctx.beginPath(); ctx.ellipse(px, py, 0.7 + wear() * 1.5, 0.5 + wear() * 0.9, wear() * 2, 0, TAU); ctx.fill();
  }
  ctx.letterSpacing = '0px';
  ctx.restore();

  // 细分隔线
  ctx.save();
  ctx.strokeStyle = 'rgba(84, 44, 24, 0.55)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(30, 114); ctx.lineTo(w / 2 - 8, 114); ctx.moveTo(w / 2 + 8, 114); ctx.lineTo(w - 30, 114); ctx.stroke();
  ctx.fillStyle = PAL.red;
  ctx.save(); ctx.translate(w / 2, 114); ctx.rotate(Math.PI / 4); ctx.fillRect(-2.8, -2.8, 5.6, 5.6); ctx.restore();
  ctx.restore();

  // 英文名
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#6b381f';
  ctx.font = '600 13.5px ' + FONT_EN;
  ctx.letterSpacing = '2.4px';
  ctx.fillText('TASSILI ROCK ART', w / 2 + 1.2, 136.5);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // 页脚三点
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath(); ctx.arc(w / 2 + i * 8, 146.5, i === 0 ? 2.1 : 1.7, 0, TAU);
    ctx.fillStyle = i === 0 ? PAL.red : 'rgba(150, 60, 30, 0.7)'; ctx.fill();
  }
  ctx.restore();
}

/** 纪录片旁注：左下角，local 1.78 起完整可见（此时已不被邻幕遮挡），5.5 后淡出。 */
function drawCaveFootnote(ctx, env) {
  const local = env.local;
  const alpha = clamp01(smoothstep(1.5, 1.78, local) * (1 - smoothstep(5.5, 5.84, local)));
  if (alpha <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(74, 952);
  ctx.font = '700 25px ' + FONT_KAI;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(32, 16, 9, 0.82)';
  ctx.lineWidth = 5.4;
  ctx.strokeText('现场：全体岩画居民停步，回头围观。', 0, 0);
  ctx.fillStyle = '#f7e6c0';
  ctx.fillText('现场：全体岩画居民停步，回头围观。', 0, 0);
  ctx.restore();
}

function drawVignette(ctx) {
  ctx.save();
  const g = ctx.createRadialGradient(500, 480, 320, 500, 480, 1080);
  g.addColorStop(0, 'rgba(24, 12, 6, 0)');
  g.addColorStop(0.72, 'rgba(24, 12, 6, 0.16)');
  g.addColorStop(1, 'rgba(24, 12, 6, 0.48)');
  ctx.fillStyle = g;
  ctx.fillRect(VIEW.left, 0, VIEW.width, VIEW.height);
  ctx.restore();
}

/* ------------------------------------------------------------------ *
 * 入口
 * ------------------------------------------------------------------ */

export function renderAt(ctx, env) {
  if (!ctx || typeof ctx.fillRect !== 'function') throw new TypeError('cave.renderAt 需要 CanvasRenderingContext2D');
  if (!env || !env.pose || !env.pose.pelican || !env.pose.bike) throw new TypeError('cave.renderAt 需要包含 pose 的 env');
  const local = Number.isFinite(env.local) ? env.local : 3;
  const dx = Number.isFinite(env.dx) ? env.dx : 296.296667 * (3 - local);
  const view = dx === env.dx && local === env.local ? env : { ...env, dx, local };

  ctx.save();
  try {
    // 1) 岩壁底图（缓存 / 逐帧直绘），铺满世界层可见范围
    ctx.save();
    ctx.beginPath(); ctx.rect(VIEW.left - 120, -40, VIEW.width + 240, 1080); ctx.clip();
    const cache = getWallCache();
    if (cache) {
      ctx.drawImage(cache, WALL.x0, WALL.y0, WALL.w, WALL.h);
      // 缓存边缘外的安全出血
      ctx.fillStyle = '#a56e44';
      ctx.fillRect(VIEW.left - 160, -60, (WALL.x0) - (VIEW.left - 160), 1120);
      ctx.fillRect(WALL.x0 + WALL.w, -60, (VIEW.right + 120) - (WALL.x0 + WALL.w), 1120);
    } else {
      paintCaveWall(ctx);
    }
    ctx.restore();

    // 2) 远景视差层：淡褪太阳图腾
    drawCaveFar(ctx, view);

    // 3) 路面岩层与矿粉路径
    drawCaveRoad(ctx, view);

    // 4) 中景：围观的岩画牧人与牛群
    drawCaveAudience(ctx, view);

    // 5) 主角（屏幕居中，pose 已由舞台反向平移，ctx 中直接按其坐标绘制）
    drawCaveHero(ctx, env.pose, view);

    // 6) 屏幕固定层：暗角、题签、旁注、细节闪动
    ctx.save();
    ctx.translate(-dx, 0);
    drawVignette(ctx);
    // 第二小节强拍前后，岩壁上漂浮的细小矿粉尘埃（屏幕层，轻微呼吸）
    const dustGlow = smoothPulse(2.4, 3.0, 3.2, 3.9, local);
    if (dustGlow > 0.002) {
      ctx.save();
      ctx.globalAlpha = dustGlow;
      const rnd = seededRandom('cave-dust-motes-2');
      for (let i = 0; i < 26; i += 1) {
        const bx = 240 + rnd() * 840;
        const by = 300 + rnd() * 420;
        const ph = rnd() * TAU;
        const pr = 1 + rnd() * 2.2;
        const px = bx + Math.sin(local * 1.3 + ph) * 14;
        const py = by - ((local * 14 + ph * 13) % 90);
        ctx.fillStyle = i % 3 === 0 ? '#ffe9b8' : '#f4c67e';
        ctx.beginPath(); ctx.arc(px, py, pr, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    drawCaveTitle(ctx, view);
    drawCaveFootnote(ctx, view);
    ctx.restore();
  } finally {
    ctx.restore();
  }
}
