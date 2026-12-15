/**
 * 2 · 古埃及壁画 / Egyptian Tomb Mural（约前1300）
 *
 * 做旧莎草纸与石灰壁画底：隐约可见画师未擦净的红色打格线；上下莲花/几何彩带边框；
 * 0.42× 视差远景为神庙柱廊与金色翼日轮；中景是竖排象形文字柱与侧身神庙侍者；
 * 路面为平直赭黄石阶。主角与自行车以平涂金黄、青金石蓝、赤陶与黑墨勾边重绘：
 * 正眼侧喙、规整分层羽翼、法老式项圈与几何平面化单车，全部几何来自 env.pose。
 * 第 2 小节 local 2.65–3.35 定格：冻结 computePose(start+2.65)，全员摆出标准侧身像。
 * 纯函数 renderAt(ctx, env)；无外部素材、无时间/随机全局状态。
 */

import {
  TAU, clamp, lerp, smoothstep, hashSeed, seededRandom, noise1,
  leafOutline, quadraticPoint, sampleQuadratic, sampleCatmullRom, tracePolyline,
  createSpeckles, gearPoints,
} from '../kit/index.js';
import { computePose } from '../rig/index.js';
import { drawGlyph, GLYPH_KEYS } from './egypt-glyphs.js';

export const meta = {
  id: 'egypt',
  titleZh: '古埃及壁画',
  titleEn: 'Egyptian Tomb Mural',
  era: '约前1300',
};

const VIEW = { left: -388.89, right: 1388.89, top: 0, bottom: 1000, width: 1777.78, height: 1000 };
const MID = { x0: -460, y0: 0, w: 1960, h: 1000 };
const FAR = { x0: -1400, y0: 0, w: 3800, h: 1000 };
const START_DEFAULT = 11;
const FREEZE_START = 2.65;
const FREEZE_END = 3.35;
const FREEZE_POSE_LOCAL = 2.65;

const FONT_KAI = "'KaiTi', 'STKaiti', 'DFKai-SB', 'KaiTi_GB2312', 'SimSun', serif";
const FONT_LI = "'LiSu', 'STLiti', '隶书', 'KaiTi', 'SimSun', serif";
const FONT_EN = "'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif";

const EG = {
  ink: '#1e1510',
  inkSoft: '#40301f',
  lapis: '#1f4d86',
  lapisLight: '#3b74af',
  lapisDark: '#12315a',
  lapisPale: '#8fb3d4',
  gold: '#d9a62e',
  goldLight: '#f4d57a',
  goldDark: '#9c6b1b',
  goldPale: '#f0dca6',
  terra: '#b44a2b',
  terraLight: '#d2714a',
  terraDark: '#813119',
  cream: '#f7ecd0',
  white: '#fcf6e8',
  papyrus: '#f2e0b6',
  papyrusDark: '#d8b97e',
  green: '#3e7350',
  wallA: '#f1dcaa',
  wallB: '#e6c78e',
  wallC: '#d4ad72',
  skin: '#b9502e',
  skinLight: '#d06a43',
  skinDark: '#8b341c',
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a, b, t) => a + (b - a) * t;
const smoothPulse = (a, b, c, d, v) => smoothstep(a, b, v) * (1 - smoothstep(c, d, v));

function boundsOf(points) {
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, x: minX, y: minY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

/* ------------------------------------------------------------------ *
 * 平涂黑线基础工具（埃及壁画：干净的曲线 + 平涂色块 + 黑墨勾边）
 * ------------------------------------------------------------------ */

function tracePts(ctx, pts, closed = false) {
  if (!pts || pts.length === 0) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  if (closed) ctx.closePath();
}

function smoothPts(pts, closed = true, per = 5) {
  return sampleCatmullRom(pts, per, closed);
}

/** 平涂 + 可选黑墨勾边（平滑闭合路径）。 */
function flatShape(ctx, pts, fill, opts = {}) {
  const { ink = null, lw = 4.5, smooth = true, per = 5, alpha = 1, lineJoin = 'round' } = opts;
  if (!pts || pts.length < 3) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  tracePts(ctx, smooth ? smoothPts(pts, true, per) : pts, true);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (ink) {
    ctx.strokeStyle = ink; ctx.lineWidth = lw; ctx.lineJoin = lineJoin; ctx.lineCap = 'round'; ctx.stroke();
  }
  ctx.restore();
}

/** 描边开放/闭合路径（平滑）。 */
function flatStroke(ctx, pts, color, lw, opts = {}) {
  const { smooth = true, closed = false, per = 5, alpha = 1, cap = 'round', join = 'round' } = opts;
  if (!pts || pts.length < 2) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = cap; ctx.lineJoin = join;
  ctx.beginPath();
  tracePts(ctx, smooth ? smoothPts(pts, closed, per) : pts, closed);
  ctx.stroke();
  ctx.restore();
}

function ellipse(ctx, cx, cy, rx, ry, fill, ink = null, lw = 3, rot = 0) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, rot, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (ink) { ctx.strokeStyle = ink; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.restore();
}

function line(ctx, x1, y1, x2, y2, color, lw, cap = 'round') {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = cap;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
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

/** 在闭合多边形内裁剪后执行 fn。 */
function clipTo(ctx, pts, fn, smooth = true, per = 5) {
  ctx.save();
  ctx.beginPath();
  tracePts(ctx, smooth ? smoothPts(pts, true, per) : pts, true);
  ctx.clip();
  try { fn(); } finally { ctx.restore(); }
}

/** 埃及式鱼鳞羽纹：在裁剪好的区域内铺一排排金色小拱弧。 */
function scaleRows(ctx, region, opts = {}) {
  const { gapX = 16, gapY = 13, r = 7.2, color = 'rgba(242, 206, 106, 0.82)', lw = 2.1, shift = true } = opts;
  const bb = boundsOf(region);
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
  let row = 0;
  for (let y = bb.minY + gapY; y < bb.maxY + gapY; y += gapY * 0.82) {
    const sx = bb.minX - gapX + (shift && row % 2 ? gapX * 0.5 : 0);
    ctx.beginPath();
    for (let x = sx; x < bb.maxX + gapX; x += gapX) {
      ctx.moveTo(x - r, y);
      ctx.quadraticCurveTo(x - r, y + r * 0.95, x, y + r * 0.95);
      ctx.quadraticCurveTo(x + r, y + r * 0.95, x + r, y);
    }
    ctx.stroke();
    row += 1;
  }
  ctx.restore();
}

/** 平涂的埃及羽片：叶形轮廓 + 墨线 + 金色羽轴，可选色带尖端。 */
function egyptFeather(ctx, feather, opts = {}) {
  const { fill, fillDark = null, tipColor = null, ink = EG.ink, lw = 3.8, widthScale = 1.45, shaft = EG.goldLight, seed = 0, alpha = 1, bands = 0 } = opts;
  const leaf = leafOutline(feather.base, feather.control, feather.tip, feather.width * widthScale, 12, 0.4);
  const poly = leaf.polygon;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath(); tracePts(ctx, poly, true);
  if (fillDark) {
    const g = ctx.createLinearGradient(feather.base.x, feather.base.y, feather.tip.x, feather.tip.y);
    g.addColorStop(0, fill); g.addColorStop(1, fillDark);
    ctx.fillStyle = g;
  } else ctx.fillStyle = fill;
  ctx.fill();
  if (bands > 0) {
    ctx.save(); ctx.clip();
    // 沿羽片方向的水手式横带
    const dx = feather.tip.x - feather.base.x; const dy = feather.tip.y - feather.base.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len; const uy = dy / len;
    for (let i = 0; i < bands; i += 1) {
      const t = 0.26 + i * 0.16;
      const px = feather.base.x + dx * t; const py = feather.base.y + dy * t;
      ctx.strokeStyle = i % 2 === 0 ? EG.gold : EG.lapisLight;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(px - uy * 30, py + ux * 30); ctx.lineTo(px + uy * 30, py - ux * 30); ctx.stroke();
    }
    ctx.restore();
  }
  if (tipColor) {
    // 尖端色带：沿二次曲线后 28% 的小叶
    const c1 = quadraticPoint(feather.base, feather.control, feather.tip, 0.7);
    const c2 = quadraticPoint(feather.base, feather.control, feather.tip, 0.85);
    const tipLeaf = leafOutline(c1, c2, feather.tip, feather.width * widthScale * 0.56, 8, 0.4).polygon;
    ctx.beginPath(); tracePts(ctx, tipLeaf, true); ctx.fillStyle = tipColor; ctx.fill();
  }
  ctx.beginPath(); tracePts(ctx, poly, true);
  ctx.strokeStyle = ink; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();
  if (shaft) {
    const sp = sampleQuadratic(feather.base, feather.control, feather.tip, 10).slice(1, 9);
    ctx.strokeStyle = shaft; ctx.lineWidth = 1.9; ctx.lineCap = 'round'; ctx.globalAlpha = alpha * 0.9;
    ctx.beginPath(); tracePts(ctx, sp, false); ctx.stroke();
  }
  ctx.restore();
  void seed;
}

// 羽片尖端色带用：供 egyptFeather 内部复用
function leafPolyTip(feather, t0, t1, widthScale, segments = 8) {
  const a = quadraticPoint(feather.base, feather.control, feather.tip, t0);
  const c = quadraticPoint(feather.base, feather.control, feather.tip, (t0 + t1) / 2);
  const b = quadraticPoint(feather.base, feather.control, feather.tip, t1);
  return leafOutline(a, c, b, feather.width * widthScale * 0.5, segments, 0.4).polygon;
}

/* ------------------------------------------------------------------ *
 * 静态数据（固定种子）
 * ------------------------------------------------------------------ */

const FIBERS_MID = (() => {
  const rnd = seededRandom('egypt-fibers-1');
  const list = [];
  for (let i = 0; i < 110; i += 1) {
    const y = 48 + rnd() * 790;
    const x = -470 + rnd() * 1860;
    const len = 50 + rnd() * 260;
    list.push({ x, y, len, dy: (rnd() - 0.5) * 5, w: 0.8 + rnd() * 1.6, alpha: 0.04 + rnd() * 0.09, light: rnd() < 0.45 });
  }
  for (let i = 0; i < 36; i += 1) {
    const x = -460 + rnd() * 1900;
    const y = 50 + rnd() * 720;
    list.push({ x, y, len: 24 + rnd() * 72, dy: 100 + rnd() * 60, w: 0.8 + rnd() * 1.2, alpha: 0.03 + rnd() * 0.05, light: rnd() < 0.5, vertical: true });
  }
  return list;
})();

const SPECK_MID = createSpeckles({
  seed: 'egypt-speck-1', count: 470, bounds: { x: -460, y: 44, width: 1960, height: 810 },
  minRadius: 0.35, maxRadius: 1.6, minAlpha: 0.03, maxAlpha: 0.11,
});

const STAINS_MID = [
  { x: 90, y: 120, rx: 260, ry: 180, a: 0.16 }, { x: 1240, y: 780, rx: 300, ry: 170, a: 0.15 },
  { x: 700, y: 860, rx: 420, ry: 120, a: 0.12 }, { x: -180, y: 760, rx: 240, ry: 150, a: 0.13 },
  { x: 1120, y: 160, rx: 220, ry: 120, a: 0.1 }, { x: 430, y: 170, rx: 190, ry: 140, a: 0.08 },
];

const CRACKS_MID = (() => {
  const rnd = seededRandom('egypt-cracks-1');
  const list = [];
  const seeds = [[-60, 52, 40, 210], [1310, 56, 1350, 256], [770, 804, 830, 730], [240, 300, 280, 380], [1180, 600, 1140, 680]];
  for (const [x0, y0, x1, y1] of seeds) {
    const pts = [];
    for (let i = 0; i <= 6; i += 1) {
      const u = i / 6;
      pts.push({ x: lerp(x0, x1, u) + (rnd() - 0.5) * 16, y: lerp(y0, y1, u) + (rnd() - 0.5) * 10 });
    }
    list.push(pts);
  }
  return list;
})();

// 象形文字柱的符号序列（固定）
const GLYPH_COLUMNS = (() => {
  const rnd = seededRandom('egypt-glyph-seq-7');
  const pick = () => GLYPH_KEYS[Math.floor(rnd() * GLYPH_KEYS.length)];
  const left = [];
  for (let c = 0; c < 3; c += 1) {
    const seq = [];
    for (let i = 0; i < 10; i += 1) seq.push(pick());
    // 保证每一列都有鹈鹕/鸟与安卡等可辨识符号
    seq[0] = ['bird', 'ankh', 'eye'][c];
    left.push(seq);
  }
  const right = [];
  for (let c = 0; c < 3; c += 1) {
    const seq = [];
    for (let i = 0; i < 10; i += 1) seq.push(pick());
    seq[0] = ['sun', 'reed', 'bird'][c];
    right.push(seq);
  }
  left[1][5] = 'eye'; left[2][7] = 'bird'; right[0][4] = 'ankh'; right[2][8] = 'sun';
  return { left, right };
})();

/* ------------------------------------------------------------------ *
 * 远景视差层：神庙柱廊 + 金色翼日轮（0.42×，范围 [-1400, 2400]）
 * ------------------------------------------------------------------ */

function drawFarColumn(ctx, cx) {
  const shaftG = ctx.createLinearGradient(cx - 24, 0, cx + 24, 0);
  shaftG.addColorStop(0, 'rgba(224, 193, 140, 0.5)');
  shaftG.addColorStop(0.42, 'rgba(246, 220, 172, 0.72)');
  shaftG.addColorStop(1, 'rgba(188, 150, 96, 0.5)');
  ctx.save();
  // 柱身
  ctx.fillStyle = shaftG;
  ctx.fillRect(cx - 22, 400, 44, 450);
  // 凹槽
  ctx.strokeStyle = 'rgba(104, 70, 38, 0.26)'; ctx.lineWidth = 1.7;
  for (const off of [-12, 0, 12]) {
    ctx.beginPath(); ctx.moveTo(cx + off, 408); ctx.lineTo(cx + off, 846); ctx.stroke();
  }
  // 柱身彩带
  ctx.fillStyle = 'rgba(37, 78, 130, 0.5)'; ctx.fillRect(cx - 23, 656, 46, 15);
  ctx.fillStyle = 'rgba(208, 158, 58, 0.6)'; ctx.fillRect(cx - 23, 671, 46, 8);
  ctx.fillStyle = 'rgba(150, 58, 34, 0.42)'; ctx.fillRect(cx - 23, 679, 46, 5);
  ctx.fillStyle = 'rgba(37, 78, 130, 0.42)'; ctx.fillRect(cx - 23, 736, 46, 10);
  ctx.fillStyle = 'rgba(208, 158, 58, 0.55)'; ctx.fillRect(cx - 23, 746, 46, 5);
  // 柱身轮廓
  ctx.strokeStyle = 'rgba(74, 48, 27, 0.55)'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
  ctx.strokeRect(cx - 22, 400, 44, 450);
  // 纸莎草花冠（钟形柱头）
  const cap = [
    { x: cx - 23, y: 406 }, { x: cx - 28, y: 392 }, { x: cx - 41, y: 372 }, { x: cx - 43, y: 356 },
    { x: cx - 36, y: 346 }, { x: cx + 36, y: 346 }, { x: cx + 43, y: 356 }, { x: cx + 41, y: 372 },
    { x: cx + 28, y: 392 }, { x: cx + 23, y: 406 },
  ];
  const capG = ctx.createLinearGradient(cx - 42, 346, cx + 42, 406);
  capG.addColorStop(0, 'rgba(246, 222, 176, 0.74)'); capG.addColorStop(1, 'rgba(214, 176, 118, 0.66)');
  flatShape(ctx, cap, capG, { ink: 'rgba(74, 48, 27, 0.58)', lw: 2.6, per: 4 });
  clipTo(ctx, cap, () => {
    const cols = ['rgba(37,78,130,0.5)', 'rgba(208,158,58,0.55)', 'rgba(150,58,34,0.45)', 'rgba(246,220,170,0.6)'];
    for (let i = 0; i < 9; i += 1) {
      const u = (i + 0.5) / 9;
      const px = cx - 40 + u * 80;
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath();
      ctx.moveTo(px - 3.4, 352); ctx.quadraticCurveTo(px * 0.5 + cx * 0.5, 386, cx + (px - cx) * 0.58, 404);
      ctx.lineTo(cx + (px - cx) * 0.58 + 3, 404); ctx.quadraticCurveTo(px + 4.5, 386, px + 3.4, 352);
      ctx.closePath(); ctx.fill();
    }
  }, true, 4);
  // 柱头横箍
  ctx.strokeStyle = 'rgba(74, 48, 27, 0.55)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(cx - 41, 360); ctx.lineTo(cx + 41, 360); ctx.stroke();
  // 顶板
  ctx.fillStyle = 'rgba(235, 206, 153, 0.68)';
  ctx.fillRect(cx - 45, 326, 90, 20);
  ctx.strokeStyle = 'rgba(74, 48, 27, 0.55)'; ctx.lineWidth = 2.4;
  ctx.strokeRect(cx - 45, 326, 90, 20);
  ctx.strokeStyle = 'rgba(208, 158, 58, 0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx - 40, 333); ctx.lineTo(cx + 40, 333); ctx.stroke();
  ctx.restore();
}

/** 翼日轮：三排金蓝赤陶羽翼 + 金色日轮（远层淡彩）。 */
function drawWingedSun(ctx, cx, cy, r) {
  ctx.save();
  // 光晕
  const glow = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 2.3);
  glow.addColorStop(0, 'rgba(250, 214, 120, 0.32)');
  glow.addColorStop(0.55, 'rgba(250, 214, 120, 0.1)');
  glow.addColorStop(1, 'rgba(250, 214, 120, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, r * 2.3, 0, TAU); ctx.fill();

  // 双翼：下排（赤陶，短）→ 中排（金）→ 上排（青金石，长）
  const rows = [
    { dy: 20, len: 100, color: '#c1693c', dark: '#8b3a20', n: 8 },
    { dy: 4, len: 128, color: '#e0ad3c', dark: '#a57320', n: 9 },
    { dy: -13, len: 152, color: '#2d5c97', dark: '#173a63', n: 10 },
  ];
  for (const side of [-1, 1]) {
    for (const row of rows) {
      for (let i = 0; i < row.n; i += 1) {
        const u = i / (row.n - 1);
        const bx = cx + side * (r * 0.82 + u * row.len * 0.92);
        const by = cy + row.dy + Math.sin(u * Math.PI) * -8 - u * 4;
        const f = {
          base: { x: bx, y: by },
          control: { x: bx + side * 9, y: by - 16 - u * 4 },
          tip: { x: bx + side * 19, y: by - 30 - u * 5 },
          width: 12.5,
        };
        const leaf = leafOutline(f.base, f.control, f.tip, f.width * (1.05 + u * 0.3), 6, 0.4).polygon;
        ctx.beginPath(); tracePts(ctx, leaf, true);
        const g = ctx.createLinearGradient(bx, by, bx + side * 19, by - 30);
        g.addColorStop(0, row.color); g.addColorStop(1, row.dark);
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = 'rgba(42, 26, 15, 0.72)'; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.stroke();
        ctx.strokeStyle = 'rgba(250, 232, 178, 0.5)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(bx + side * 2, by - 4); ctx.lineTo(bx + side * 16, by - 26); ctx.stroke();
      }
    }
  }
  // 日轮
  ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, TAU);
  ctx.fillStyle = '#c58a28'; ctx.fill();
  const disc = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.15, cx, cy, r);
  disc.addColorStop(0, '#fbe7a1'); disc.addColorStop(0.55, '#eab846'); disc.addColorStop(1, '#bd7f26');
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fillStyle = disc; ctx.fill();
  ctx.strokeStyle = 'rgba(42, 26, 15, 0.82)'; ctx.lineWidth = 4.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(252, 233, 168, 0.65)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.84, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(120, 72, 22, 0.55)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.62, 0, TAU); ctx.stroke();
  // 日轮珠点
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * TAU;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * 0.73, cy + Math.sin(a) * r * 0.73, 2.6, 0, TAU);
    ctx.fillStyle = i % 3 === 0 ? '#1f4d86' : i % 3 === 1 ? '#a33f24' : '#fff0be'; ctx.fill();
  }
  // 日轮中心：荷鲁斯之眼式的小圆瞳
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.34, 0, TAU); ctx.fillStyle = 'rgba(86, 48, 20, 0.78)'; ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.19, 0, TAU); ctx.fillStyle = '#f6d57a'; ctx.fill();
  ctx.beginPath(); ctx.arc(cx - r * 0.06, cy - r * 0.06, r * 0.06, 0, TAU); ctx.fillStyle = '#fff6d8'; ctx.fill();
  // 两条圣蛇（uraeus）垂在日轮下沿
  for (const side of [-1, 1]) {
    const bx = cx + side * r * 0.44; const by = cy + r * 0.72;
    ctx.strokeStyle = 'rgba(42, 26, 15, 0.8)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.bezierCurveTo(bx + side * 14, by + 28, bx - side * 6, by + 42, bx + side * 10, by + 64); ctx.stroke();
    ctx.strokeStyle = '#e0ad3c'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.bezierCurveTo(bx + side * 14, by + 28, bx - side * 6, by + 42, bx + side * 10, by + 64); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(bx + side * 10, by + 60, 7, 4.6, side * 0.3, 0, TAU); ctx.fillStyle = '#e0ad3c'; ctx.fill();
    ctx.strokeStyle = 'rgba(42, 26, 15, 0.8)'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.restore();
}

function paintFarLayer(ctx) {
  ctx.save();
  // 柱廊
  for (let cx = -1060; cx <= 2190; cx += 250) drawFarColumn(ctx, cx);
  // 额枋（横梁）
  const beamG = ctx.createLinearGradient(0, 286, 0, 326);
  beamG.addColorStop(0, 'rgba(242, 218, 170, 0.76)');
  beamG.addColorStop(0.5, 'rgba(224, 193, 140, 0.72)');
  beamG.addColorStop(1, 'rgba(196, 160, 104, 0.68)');
  ctx.fillStyle = beamG; ctx.fillRect(FAR.x0, 286, FAR.w, 40);
  // 额枋彩带：三色块 + 金线
  for (let k = 0; k < 34; k += 1) {
    const x = FAR.x0 + 18 + k * 112;
    const cols = ['rgba(37, 78, 130, 0.55)', 'rgba(212, 164, 64, 0.62)', 'rgba(154, 62, 36, 0.5)', 'rgba(244, 222, 176, 0.55)'];
    ctx.fillStyle = cols[k % cols.length];
    ctx.fillRect(x, 298, 58, 14);
    ctx.fillStyle = 'rgba(212, 164, 64, 0.65)';
    ctx.fillRect(x + 68, 302, 18, 6);
  }
  ctx.strokeStyle = 'rgba(74, 48, 27, 0.6)'; ctx.lineWidth = 2.8;
  ctx.beginPath(); ctx.moveTo(FAR.x0, 286); ctx.lineTo(FAR.x0 + FAR.w, 286); ctx.moveTo(FAR.x0, 326); ctx.lineTo(FAR.x0 + FAR.w, 326); ctx.stroke();
  ctx.strokeStyle = 'rgba(232, 184, 84, 0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(FAR.x0, 292); ctx.lineTo(FAR.x0 + FAR.w, 292); ctx.moveTo(FAR.x0, 318); ctx.lineTo(FAR.x0 + FAR.w, 318); ctx.stroke();
  // 齿饰
  ctx.fillStyle = 'rgba(212, 164, 64, 0.5)';
  for (let x = FAR.x0 + 8; x < FAR.x0 + FAR.w; x += 24) ctx.fillRect(x, 326, 12, 7);
  // 翼日轮
  drawWingedSun(ctx, 985, 366, 84);
  ctx.restore();
}

let farCache;
function getFarCache() {
  if (farCache !== undefined) return farCache;
  farCache = null;
  try {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const sc = 1.08;
      const cv = document.createElement('canvas');
      cv.width = Math.ceil(FAR.w * sc); cv.height = Math.ceil(FAR.h * sc);
      const c = cv.getContext('2d');
      if (c) {
        c.save(); c.scale(sc, sc); c.translate(-FAR.x0, -FAR.y0);
        paintFarLayer(c);
        c.restore();
        farCache = cv;
      }
    }
  } catch (error) { farCache = null; }
  return farCache;
}

function drawEgyptFar(ctx, env) {
  ctx.save();
  ctx.translate((0.42 - 1) * env.dx, 0);
  const cache = getFarCache();
  if (cache) ctx.drawImage(cache, FAR.x0, FAR.y0, FAR.w, FAR.h);
  else paintFarLayer(ctx);
  ctx.restore();
}

/* ------------------------------------------------------------------ *
 * 中景静态层：莎草纸/灰泥肌理、红色打格底稿、象形文字柱、上下彩带、石阶路面
 * ------------------------------------------------------------------ */

function drawGlyphColumn(ctx, x, y, w, rows, seq, main, accent, light) {
  const headerH = 22; const cellH = rows.cellH;
  const h = headerH + cellH * seq.length;
  // 底板
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 5);
  ctx.fillStyle = 'rgba(248, 232, 196, 0.5)'; ctx.fill();
  ctx.strokeStyle = 'rgba(58, 36, 20, 0.65)'; ctx.lineWidth = 2.4; ctx.stroke();
  // 顶部色带
  ctx.save(); roundRectPath(ctx, x, y, w, h, 5); ctx.clip();
  ctx.fillStyle = main; ctx.fillRect(x, y, w, headerH);
  ctx.fillStyle = accent; ctx.fillRect(x, y + headerH - 4, w, 4);
  ctx.restore();
  roundRectPath(ctx, x, y, w, h, 5);
  ctx.strokeStyle = 'rgba(58, 36, 20, 0.65)'; ctx.lineWidth = 2.4; ctx.stroke();
  // 顶部小菱形
  ctx.save(); ctx.translate(x + w / 2, y + headerH / 2 - 1); ctx.rotate(Math.PI / 4);
  ctx.fillStyle = light; ctx.fillRect(-4.5, -4.5, 9, 9); ctx.restore();
  for (let i = 0; i < seq.length; i += 1) {
    const cy = y + headerH + cellH * (i + 0.5);
    if (i > 0) {
      ctx.strokeStyle = 'rgba(80, 50, 26, 0.28)'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(x + 4, y + headerH + cellH * i); ctx.lineTo(x + w - 4, y + headerH + cellH * i); ctx.stroke();
    }
    const size = Math.min(w - 6, cellH - 5);
    drawGlyph(ctx, seq[i], x + w / 2, cy, size, main, accent, light);
    // 角落小金点
    ctx.fillStyle = 'rgba(160, 106, 28, 0.55)';
    ctx.beginPath(); ctx.arc(x + 6, y + headerH + cellH * i + 6, 1.5, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawRedGrid(ctx) {
  ctx.save();
  const rnd = seededRandom('egypt-red-grid');
  const col = '181, 70, 44';
  // 竖向打格线
  for (let x = -352; x <= 1400; x += 88) {
    const alpha = 0.085 + rnd() * 0.07;
    ctx.strokeStyle = 'rgba(' + col + ', ' + alpha + ')';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    // 局部擦除（分段留白）
    let y = 246;
    while (y < 840) {
      const len = 40 + rnd() * 160;
      if (rnd() > 0.16) { ctx.moveTo(x + (rnd() - 0.5) * 0.6, y); ctx.lineTo(x, Math.min(842, y + len)); }
      y += len + 8 + rnd() * 24;
    }
    ctx.stroke();
  }
  // 横向打格线
  for (let y = 246; y <= 812; y += 82) {
    const alpha = 0.08 + rnd() * 0.06;
    ctx.strokeStyle = 'rgba(' + col + ', ' + alpha + ')';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    let x = -420;
    while (x < 1410) {
      const len = 60 + rnd() * 220;
      if (rnd() > 0.18) { ctx.moveTo(x, y + (rnd() - 0.5) * 0.5); ctx.lineTo(Math.min(1410, x + len), y); }
      x += len + 10 + rnd() * 30;
    }
    ctx.stroke();
  }
  // 主角区域的红色比例格（画师起稿的重要辅助线，略明显）
  ctx.strokeStyle = 'rgba(176, 68, 42, 0.2)'; ctx.lineWidth = 1.8;
  for (let x = 316; x <= 856; x += 44) {
    ctx.beginPath(); ctx.moveTo(x, 250); ctx.lineTo(x, 840); ctx.stroke();
  }
  for (let y = 260; y <= 828; y += 41) {
    ctx.beginPath(); ctx.moveTo(300, y); ctx.lineTo(872, y); ctx.stroke();
  }
  // 未完成的红色起稿：一个被擦掉的圆与十字
  ctx.strokeStyle = 'rgba(178, 66, 40, 0.17)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(752, 520, 156, 206, 0, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(752, 300); ctx.lineTo(752, 742); ctx.moveTo(588, 520); ctx.lineTo(918, 520); ctx.stroke();
  // 半圈刻度
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU;
    ctx.beginPath(); ctx.moveTo(752 + Math.cos(a) * 160, 520 + Math.sin(a) * 210);
    ctx.lineTo(752 + Math.cos(a) * 172, 520 + Math.sin(a) * 226); ctx.stroke();
  }
  ctx.restore();
}

function paintTopFrieze(ctx) {
  ctx.save();
  const x0 = MID.x0 - 20; const x1 = MID.x0 + MID.w + 20;
  ctx.fillStyle = '#173a66'; ctx.fillRect(x0, 0, x1 - x0, 44);
  // 顶部与底部金线
  ctx.fillStyle = '#e0ad3c'; ctx.fillRect(x0, 5, x1 - x0, 4);
  ctx.fillStyle = '#f4d57a'; ctx.fillRect(x0, 37, x1 - x0, 3.4);
  ctx.fillStyle = '#1e1510'; ctx.fillRect(x0, 41, x1 - x0, 3);
  // 重复纹样：彩色方块与莲花蕾
  const blocks = ['#e0ad3c', '#b44a2b', '#3b74af', '#f0dca6'];
  for (let k = 0; k < 26; k += 1) {
    const bx = -450 + k * 76;
    ctx.fillStyle = blocks[k % blocks.length];
    ctx.fillRect(bx, 14, 26, 19);
    ctx.strokeStyle = 'rgba(30,21,16,0.8)'; ctx.lineWidth = 2; ctx.strokeRect(bx, 14, 26, 19);
    ctx.fillStyle = 'rgba(255,246,220,0.65)'; ctx.fillRect(bx + 4, 18, 4, 11);
    // 莲花蕾
    const cx = bx + 48;
    ctx.beginPath();
    ctx.moveTo(cx, 34); ctx.quadraticCurveTo(cx - 12, 22, cx, 10); ctx.quadraticCurveTo(cx + 12, 22, cx, 34); ctx.closePath();
    ctx.fillStyle = k % 2 === 0 ? '#f0dca6' : '#e0ad3c'; ctx.fill();
    ctx.strokeStyle = 'rgba(30,21,16,0.75)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.strokeStyle = 'rgba(180,74,43,0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx, 32); ctx.lineTo(cx, 16); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(30,21,16,0.85)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(x0, 44); ctx.lineTo(x1, 44); ctx.stroke();
  ctx.restore();
}

function paintBottomFrieze(ctx) {
  ctx.save();
  const x0 = MID.x0 - 20; const x1 = MID.x0 + MID.w + 20;
  // 金带
  ctx.fillStyle = '#d9a62e'; ctx.fillRect(x0, 912, x1 - x0, 9);
  ctx.fillStyle = '#f4d57a'; ctx.fillRect(x0, 914, x1 - x0, 2.6);
  ctx.fillStyle = '#1e1510'; ctx.fillRect(x0, 909, x1 - x0, 3); ctx.fillRect(x0, 921, x1 - x0, 3);
  // 青金蓝底莲花瓣带
  ctx.fillStyle = '#173a66'; ctx.fillRect(x0, 924, x1 - x0, 50);
  for (let k = 0; k < 46; k += 1) {
    const cx = -450 + k * 42;
    const cols = ['#e0ad3c', '#b44a2b', '#f0dca6', '#3b74af'];
    ctx.beginPath();
    ctx.moveTo(cx, 970); ctx.quadraticCurveTo(cx - 15, 954, cx - 8, 934); ctx.quadraticCurveTo(cx, 924, cx + 8, 934); ctx.quadraticCurveTo(cx + 15, 954, cx, 970); ctx.closePath();
    ctx.fillStyle = cols[k % cols.length]; ctx.fill();
    ctx.strokeStyle = 'rgba(20,14,10,0.82)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,238,192,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(cx, 964); ctx.lineTo(cx, 938); ctx.stroke();
    // 瓣间圆点
    ctx.beginPath(); ctx.arc(cx + 21, 936, 3.2, 0, TAU); ctx.fillStyle = '#f4d57a'; ctx.fill();
  }
  // 赤陶人字纹带
  ctx.fillStyle = '#8b321c'; ctx.fillRect(x0, 974, x1 - x0, 14);
  ctx.strokeStyle = '#f0dca6'; ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let x = x0; x < x1; x += 28) {
    ctx.moveTo(x, 985); ctx.lineTo(x + 14, 977); ctx.lineTo(x + 28, 985);
  }
  ctx.stroke();
  ctx.fillStyle = '#1e1510'; ctx.fillRect(x0, 988, x1 - x0, 3);
  ctx.fillStyle = '#d9a62e'; ctx.fillRect(x0, 991, x1 - x0, 4);
  ctx.fillStyle = '#12315a'; ctx.fillRect(x0, 995, x1 - x0, 8);
  ctx.restore();
}

function paintRoad(ctx) {
  const x0 = MID.x0 - 20; const x1 = MID.x0 + MID.w + 20;
  ctx.save();
  const g = ctx.createLinearGradient(0, 842, 0, 912);
  g.addColorStop(0, '#e7be7c'); g.addColorStop(0.45, '#d9ab63'); g.addColorStop(1, '#c2914f');
  ctx.fillStyle = g; ctx.fillRect(x0, 842, x1 - x0, 70);
  // 石块：上排 842..877，下排 877..912（错缝）
  const tones = ['rgba(247, 218, 160, 0.26)', 'rgba(150, 100, 48, 0.16)', 'rgba(201, 150, 78, 0.22)'];
  for (let row = 0; row < 2; row += 1) {
    const top = 842 + row * 35; const hh = 35;
    const off = row === 0 ? 0 : 66;
    for (let k = -2; k < 30; k += 1) {
      const bx = -470 + off + k * 132;
      ctx.fillStyle = tones[(k + row * 2 + 40) % tones.length];
      ctx.fillRect(Math.max(x0, bx), top, Math.min(132, x1 - bx), hh);
      ctx.strokeStyle = 'rgba(82, 52, 24, 0.55)'; ctx.lineWidth = 2.2;
      if (bx > x0) { ctx.beginPath(); ctx.moveTo(bx, top); ctx.lineTo(bx + 1.5, top + hh); ctx.stroke(); }
    }
    ctx.strokeStyle = 'rgba(82, 52, 24, 0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x0, top); ctx.lineTo(x1, top); ctx.stroke();
  }
  // 上缘基准线：粗墨线 + 受光金线
  ctx.fillStyle = '#1e1510'; ctx.fillRect(x0, 839, x1 - x0, 4.2);
  ctx.fillStyle = '#fbe7a8'; ctx.fillRect(x0, 843.4, x1 - x0, 2.4);
  ctx.fillStyle = 'rgba(30,21,16,0.5)'; ctx.fillRect(x0, 846, x1 - x0, 1.6);
  // 石块上的小刻痕与砂砾
  const rnd = seededRandom('egypt-road-marks');
  for (let i = 0; i < 34; i += 1) {
    const px = MID.x0 + 20 + rnd() * (MID.w - 40);
    const py = 852 + rnd() * 54;
    ctx.strokeStyle = rnd() < 0.5 ? 'rgba(95, 62, 30, 0.36)' : 'rgba(252, 230, 180, 0.34)';
    ctx.lineWidth = 1.4 + rnd() * 1.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 4 + rnd() * 12, py + (rnd() - 0.5) * 6); ctx.stroke();
  }
  // 底边装饰线
  ctx.fillStyle = '#1e1510'; ctx.fillRect(x0, 908, x1 - x0, 2.6);
  ctx.restore();
}

function paintAmphora(ctx, x, baseY) {
  ctx.save();
  ctx.translate(x, baseY);
  ctx.fillStyle = 'rgba(52, 30, 14, 0.25)';
  ctx.beginPath(); ctx.ellipse(0, 2, 26, 5, 0, 0, TAU); ctx.fill();
  // 瓶身
  const body = [{ x: -8, y: -4 }, { x: -19, y: -22 }, { x: -15, y: -48 }, { x: -7, y: -60 }, { x: -8, y: -70 }, { x: 8, y: -70 }, { x: 7, y: -60 }, { x: 15, y: -48 }, { x: 19, y: -22 }, { x: 8, y: -4 }];
  const g = ctx.createLinearGradient(-18, -60, 18, -10);
  g.addColorStop(0, '#d8875a'); g.addColorStop(0.5, '#b9502e'); g.addColorStop(1, '#8b3a20');
  flatShape(ctx, body, g, { ink: EG.ink, lw: 3.4, per: 4 });
  // 彩带
  ctx.save(); ctx.beginPath(); tracePts(ctx, smoothPts(body, true, 4), true); ctx.clip();
  ctx.fillStyle = EG.lapis; ctx.fillRect(-22, -56, 44, 7);
  ctx.fillStyle = EG.gold; ctx.fillRect(-22, -49, 44, 4);
  ctx.fillStyle = EG.terraDark; ctx.fillRect(-22, -30, 44, 4);
  ctx.restore();
  // 双耳
  ctx.strokeStyle = EG.ink; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-16, -56, 8, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(16, -56, 8, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
  // 瓶口
  ctx.fillStyle = EG.gold; ctx.beginPath(); ctx.ellipse(0, -70, 11, 3.4, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = EG.ink; ctx.lineWidth = 2.6; ctx.stroke();
  // 瓶里插一枝莲花
  ctx.strokeStyle = EG.green; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(2, -70); ctx.quadraticCurveTo(10, -86, 16, -100); ctx.stroke();
  const lotus = (cx, cy, sgn) => {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(sgn * 0.25);
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath(); ctx.ellipse(i * 4.6, 0, 3.6, 9, i * 0.5, 0, TAU);
      ctx.fillStyle = i === 0 ? '#f6e2b8' : '#3b74af'; ctx.fill();
      ctx.strokeStyle = EG.ink; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
  };
  lotus(17, -104, 1);
  lotus(9, -93, -1);
  ctx.restore();
}

function paintMidLayer(ctx) {
  ctx.save();
  const { x0, y0, w, h } = MID;
  // 纸莎草纤维与斑点
  for (const f of FIBERS_MID) {
    ctx.strokeStyle = f.light ? 'rgba(255, 244, 214, ' + f.alpha + ')' : 'rgba(122, 82, 38, ' + f.alpha + ')';
    ctx.lineWidth = f.w;
    ctx.beginPath();
    if (f.vertical) { ctx.moveTo(f.x, f.y); ctx.quadraticCurveTo(f.x + f.dy * 0.12, f.y + f.len * 0.5, f.x + f.dy * 0.2, f.y + f.len); }
    else { ctx.moveTo(f.x, f.y); ctx.quadraticCurveTo(f.x + f.len * 0.5, f.y + f.dy, f.x + f.len, f.y + f.dy * 0.3); }
    ctx.stroke();
  }
  for (const sp of SPECK_MID) {
    ctx.globalAlpha = sp.alpha;
    ctx.fillStyle = sp.alpha > 0.075 ? '#5c3a1e' : '#fff1cf';
    ctx.beginPath(); ctx.ellipse(sp.x, sp.y, sp.radius * sp.stretch, sp.radius, sp.angle, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 陈年水渍
  for (const st of STAINS_MID) {
    ctx.save();
    ctx.translate(st.x, st.y); ctx.scale(st.rx, st.ry);
    const g = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    g.addColorStop(0, 'rgba(122, 78, 32, ' + st.a + ')');
    g.addColorStop(0.6, 'rgba(122, 78, 32, ' + st.a * 0.5 + ')');
    g.addColorStop(1, 'rgba(122, 78, 32, 0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // 灰泥细裂
  for (const pts of CRACKS_MID) {
    ctx.strokeStyle = 'rgba(86, 54, 28, 0.36)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); tracePts(ctx, smoothPts(pts, false, 5), false); ctx.stroke();
    ctx.strokeStyle = 'rgba(250, 232, 196, 0.22)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); tracePts(ctx, smoothPts(pts.map((p) => ({ x: p.x + 1.6, y: p.y + 1.2 })), false, 5), false); ctx.stroke();
  }
  // 红色打格底稿
  drawRedGrid(ctx);
  // 象形文字柱（左 3 列 / 右 3 列）
  const mains = [EG.lapis, EG.ink, EG.terra];
  const accents = [EG.gold, EG.gold, EG.lapisLight];
  for (let c = 0; c < 3; c += 1) {
    drawGlyphColumn(ctx, -368 + c * 65, 286, 56, { cellH: 46 }, GLYPH_COLUMNS.left[c], mains[c], accents[c], EG.cream);
    drawGlyphColumn(ctx, 1226 + c * 55, 300, 47, { cellH: 44 }, GLYPH_COLUMNS.right[c], mains[(c + 1) % 3], accents[(c + 1) % 3], EG.cream);
  }
  // 石阶路面
  paintRoad(ctx);
  // 瓶花陈设
  paintAmphora(ctx, 176, 842);
  // 上下边框
  paintTopFrieze(ctx);
  paintBottomFrieze(ctx);
  ctx.restore();
  void x0; void y0; void w; void h;
}

let midCache;
function getMidCache() {
  if (midCache !== undefined) return midCache;
  midCache = null;
  try {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const sc = 1.08;
      const cv = document.createElement('canvas');
      cv.width = Math.ceil(MID.w * sc); cv.height = Math.ceil(MID.h * sc);
      const c = cv.getContext('2d');
      if (c) {
        c.save(); c.scale(sc, sc); c.translate(-MID.x0, -MID.y0);
        paintMidLayer(c);
        c.restore();
        midCache = cv;
      }
    }
  } catch (error) { midCache = null; }
  return midCache;
}

/* ------------------------------------------------------------------ *
 * 王名圈：墙上定格的「鹈鹕测试」御名（世界层，随墙一起卷动）
 * ------------------------------------------------------------------ */

function drawCartouche(ctx, env) {
  const t = env.t || 0;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const alpha = clamp01(smoothstep(0.10, 0.42, local) * (1 - smoothstep(3.34, 3.52, local)));
  if (alpha <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(1010, 156);
  const w = 440; const h = 126;
  // 投影
  ctx.save(); ctx.translate(4, 6);
  roundRectPath(ctx, -w / 2, -h / 2, w, h, h / 2);
  ctx.fillStyle = 'rgba(54, 28, 12, 0.3)'; ctx.fill();
  ctx.restore();

  // 舍努环底杠（王名圈底部的横条）
  const barG = ctx.createLinearGradient(0, h / 2 - 8, 0, h / 2 + 14);
  barG.addColorStop(0, '#f4d57a'); barG.addColorStop(0.5, '#d9a62e'); barG.addColorStop(1, '#a5731f');
  roundRectPath(ctx, -w / 2 - 16, h / 2 - 4, w + 32, 20, 6);
  ctx.fillStyle = barG; ctx.fill(); ctx.strokeStyle = EG.ink; ctx.lineWidth = 4.2; ctx.stroke();
  for (let i = 0; i < 14; i += 1) {
    const px = -w / 2 + 10 + i * 32;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(31,77,134,0.8)' : 'rgba(180,74,43,0.7)';
    ctx.fillRect(px, h / 2 + 1, 10, 8);
  }

  // 主体：绳圈（stadium）
  roundRectPath(ctx, -w / 2, -h / 2, w, h, h / 2);
  const pg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  pg.addColorStop(0, '#fcf2d6'); pg.addColorStop(0.55, '#f5e5bd'); pg.addColorStop(1, '#e9d09a');
  ctx.fillStyle = pg; ctx.fill();
  ctx.strokeStyle = EG.ink; ctx.lineWidth = 11; ctx.stroke();
  ctx.strokeStyle = '#d9a62e'; ctx.lineWidth = 6; ctx.stroke();
  roundRectPath(ctx, -w / 2 + 12, -h / 2 + 12, w - 24, h - 24, (h - 24) / 2);
  ctx.strokeStyle = 'rgba(30, 21, 16, 0.8)'; ctx.lineWidth = 2.6; ctx.stroke();
  // 金绳高光
  ctx.save();
  roundRectPath(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.clip();
  const sweep = ((t * 0.22) % 1) * (w + 140) - w / 2 - 70;
  const gl = ctx.createLinearGradient(sweep - 30, 0, sweep + 30, 0);
  gl.addColorStop(0, 'rgba(255, 244, 200, 0)'); gl.addColorStop(0.5, 'rgba(255, 244, 200, 0.24)'); gl.addColorStop(1, 'rgba(255, 244, 200, 0)');
  ctx.fillStyle = gl; ctx.fillRect(-w / 2, -h / 2, w, h);
  // 淡纸纤维
  ctx.strokeStyle = 'rgba(150, 104, 48, 0.14)'; ctx.lineWidth = 1.3;
  for (let i = 0; i < 8; i += 1) {
    const yy = -h / 2 + 16 + i * 13;
    ctx.beginPath(); ctx.moveTo(-w / 2 + 20, yy); ctx.lineTo(w / 2 - 20, yy + 2); ctx.stroke();
  }
  ctx.restore();

  // 两侧竖排小象形字
  const leftGlyphs = [['bird', 0, 0], ['sun', 0, 1], ['ankh', 1, 0], ['water', 1, 1]];
  for (const [gkind, row, col] of leftGlyphs) {
    drawGlyph(ctx, gkind, -w / 2 + 38 + col * 35, -22 + row * 44, 31, row === 0 ? EG.lapis : EG.terraDark, EG.gold, EG.cream);
  }
  for (const [gkind, row, col] of [['reed', 0, 0], ['eye', 0, 1], ['basket', 1, 0], ['feather', 1, 1]]) {
    drawGlyph(ctx, gkind, w / 2 - 38 - col * 35, -22 + row * 44, 31, row === 0 ? EG.terraDark : EG.lapis, EG.gold, EG.cream);
  }

  // 中央御名：一本正经的「鹈鹕测试」
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 52px ' + FONT_LI;
  ctx.letterSpacing = '1px';
  ctx.fillStyle = 'rgba(217, 166, 46, 0.95)';
  ctx.fillText('鹈鹕测试', 2.4, 8.4);
  ctx.fillStyle = EG.lapisDark;
  ctx.fillText('鹈鹕测试', 0, 6);
  ctx.letterSpacing = '0px';
  // 名字上方的小金饰
  ctx.fillStyle = EG.gold;
  ctx.beginPath(); ctx.moveTo(-8, -36); ctx.lineTo(0, -42); ctx.lineTo(8, -36); ctx.lineTo(0, -30); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = EG.ink; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();

  // 上方小翼日
  ctx.save();
  ctx.translate(0, -h / 2 - 26);
  ctx.fillStyle = EG.gold;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath(); ctx.ellipse(s * (18 + i * 12), -2 + i * 3, 9, 3.6, s * (-0.18 + i * 0.08), 0, TAU);
      ctx.fillStyle = i === 0 ? EG.lapis : i === 1 ? EG.gold : EG.terra; ctx.fill();
      ctx.strokeStyle = EG.ink; ctx.lineWidth = 1.8; ctx.stroke();
    }
  }
  ellipse(ctx, 0, 0, 11, 11, EG.goldLight, EG.ink, 2.8);
  ellipse(ctx, 0, 0, 4, 4, EG.terraDark);
  ctx.restore();

  // 下方小注
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 18px ' + FONT_KAI;
  ctx.lineWidth = 4; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(245, 230, 196, 0.7)'; ctx.strokeText('王名圈 · 原文照录', 0, h / 2 + 42);
  ctx.fillStyle = 'rgba(84, 44, 22, 0.95)'; ctx.fillText('王名圈 · 原文照录', 0, h / 2 + 42);
  ctx.restore();
  ctx.restore();
}

/* ------------------------------------------------------------------ *
 * 中景动态：侧身神庙侍者（惊愕、持莲扇、献鱼）
 * ------------------------------------------------------------------ */

const ATTENDANTS = [
  { x: 86, s: 0.99, facing: 1, kind: 'gasp', seed: 301 },
  { x: 990, s: 1.05, facing: -1, kind: 'fan', seed: 302 },
  { x: 1142, s: 0.99, facing: -1, kind: 'tray', seed: 303 },
];

function egyptLimb(ctx, pts, fill, outer = 19, inner = 11.5) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = EG.ink; ctx.lineWidth = outer;
  ctx.beginPath(); tracePts(ctx, sampleCatmullRom(pts, 6, false), false); ctx.stroke();
  ctx.strokeStyle = fill; ctx.lineWidth = inner;
  ctx.beginPath(); tracePts(ctx, sampleCatmullRom(pts, 6, false), false); ctx.stroke();
  ctx.restore();
}

function egyptHandOpen(ctx, x, y, rot, fill = '#c86742', scale = 1) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale);
  ctx.strokeStyle = EG.ink; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i += 1) {
    const a = -0.66 + i * 0.44;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(2, 9); ctx.lineTo(10, 20); ctx.stroke();
  ellipse(ctx, 0, 0, 10.5, 9, fill, EG.ink, 3.4);
  ctx.restore();
}

function egyptHandGrip(ctx, x, y, rot = 0, fill = '#c86742') {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ellipse(ctx, 0, 0, 9.2, 8.2, fill, EG.ink, 3.4);
  ctx.strokeStyle = EG.ink; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i += 1) { ctx.beginPath(); ctx.moveTo(-6, i * 3.2); ctx.lineTo(6, i * 3.2 + 1); ctx.stroke(); }
  ctx.restore();
}

function drawAttendant(ctx, a, env, heroWorldX) {
  const local = env.local; const { x, s, facing, kind, seed: S } = a;
  const dxh = heroWorldX - x;
  const look = clamp(dxh / 170, -1, 1);
  const localLook = look * facing;
  const freeze = smoothPulse(2.6, 2.78, 3.32, 3.52, local);
  const breath = Math.sin(local * 1.9 + S * 0.7) * 1.1;
  const pulse = 0.5 + 0.5 * Math.sin(local * 4.6 + S);
  const ink = EG.ink;
  const skin = '#b9502e';
  const skinLight = '#c86742';
  const skinDark = '#8f3a21';

  ctx.save();
  ctx.translate(x, 842 + breath * 0.35);
  ctx.scale(facing * s, s);

  // ---------- 腿（前后迈开的一步）
  const legBack = [{ x: -10, y: -104 }, { x: -4, y: -56 }, { x: -13, y: -12 }];
  const legFront = [{ x: 10, y: -104 }, { x: 22, y: -58 }, { x: 21, y: -11 }];
  const drawLeg = (pts, footAx, footAy, fill) => {
    egyptLimb(ctx, pts, fill, 20, 12);
    // 脚掌
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(footAx - 8, footAy + 2); ctx.lineTo(footAx + 14, footAy + 1);
    ctx.quadraticCurveTo(footAx + 29, footAy + 2, footAx + 31, footAy + 8);
    ctx.lineTo(footAx + 26, footAy + 12); ctx.lineTo(footAx - 10, footAy + 12); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 3.6; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(footAx + 19, footAy + 4); ctx.lineTo(footAx + 27, footAy + 6); ctx.moveTo(footAx + 17, footAy + 8); ctx.lineTo(footAx + 25, footAy + 10); ctx.stroke();
    ctx.restore();
    // 脚踝金环
    ctx.save(); ctx.strokeStyle = ink; ctx.lineWidth = 7.6; ctx.beginPath(); ctx.moveTo(pts[2].x - 8, pts[2].y - 2); ctx.lineTo(pts[2].x + 8, pts[2].y - 2); ctx.stroke();
    ctx.strokeStyle = EG.gold; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(pts[2].x - 8, pts[2].y - 2); ctx.lineTo(pts[2].x + 8, pts[2].y - 2); ctx.stroke(); ctx.restore();
  };
  drawLeg(legBack, -15, -13, skinDark);
  drawLeg(legFront, 19, -11, skinLight);

  // ---------- 短裙（白色亚麻褶裙）
  const kilt = [{ x: -25, y: -148 }, { x: 25, y: -148 }, { x: 36, y: -78 }, { x: 22, y: -65 }, { x: -22, y: -69 }, { x: -32, y: -102 }];
  const kg = ctx.createLinearGradient(-28, -148, 28, -68);
  kg.addColorStop(0, '#fffaf0'); kg.addColorStop(0.55, '#f5ead0'); kg.addColorStop(1, '#dcc79c');
  flatShape(ctx, kilt, kg, { ink, lw: 4.4, per: 4 });
  clipTo(ctx, kilt, () => {
    ctx.strokeStyle = 'rgba(146, 104, 50, 0.42)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i += 1) {
      ctx.beginPath(); ctx.moveTo(-17 + i * 6.6, -140); ctx.quadraticCurveTo(-12 + i * 8, -105, -22 + i * 9.5, -66); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(217, 166, 46, 0.6)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(30, -78); ctx.lineTo(-26, -82); ctx.stroke();
  }, true, 4);
  flatStroke(ctx, smoothPts(kilt, true, 4), ink, 4.4, { smooth: false });

  // ---------- 躯干（赤陶肤色平涂）
  const torso = [{ x: -30, y: -214 }, { x: -14, y: -227 }, { x: 14, y: -227 }, { x: 29, y: -214 }, { x: 23, y: -180 }, { x: 18, y: -146 }, { x: -18, y: -146 }, { x: -23, y: -180 }];
  const tg = ctx.createLinearGradient(-26, -226, 26, -146);
  tg.addColorStop(0, '#d4724a'); tg.addColorStop(0.45, '#bd5734'); tg.addColorStop(1, '#994024');
  flatShape(ctx, torso, tg, { ink, lw: 4.4, per: 4 });
  clipTo(ctx, torso, () => {
    // 胸肌与肚脐的极简线条
    ctx.strokeStyle = 'rgba(70, 32, 18, 0.5)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -196); ctx.lineTo(0, -178); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -170, 6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    // 侧身腰线
    ctx.beginPath(); ctx.moveTo(14, -184); ctx.quadraticCurveTo(8, -166, 14, -148); ctx.stroke();
  }, true, 4);

  // ---------- 腰带（金）
  const belt = [{ x: -26, y: -150 }, { x: 26, y: -150 }, { x: 24, y: -137 }, { x: -24, y: -137 }];
  flatShape(ctx, belt, EG.gold, { ink, lw: 3.4, smooth: false });
  line(ctx, -23, -146, 22, -146, EG.goldLight, 2.2);
  ellipse(ctx, 0, -143.5, 8, 6.2, EG.goldLight, ink, 2.4);

  // ---------- 道具与手臂（按侍者种类）
  if (kind === 'fan') {
    // 莲花长扇：扇柄 + 放射的花瓣
    const sway = Math.sin(local * 2.2 + S * 0.8) * 2.4 + freeze * 3;
    ctx.save();
    ctx.strokeStyle = ink; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(62, -196); ctx.quadraticCurveTo(74, -240, 82 + sway, -288); ctx.stroke();
    ctx.strokeStyle = '#c99442'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(62, -196); ctx.quadraticCurveTo(74, -240, 82 + sway, -288); ctx.stroke();
    ctx.strokeStyle = ink; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(82 + sway, -288, 12, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.strokeStyle = EG.gold; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(82 + sway, -288, 12, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    const petalCols = ['#b44a2b', '#d9a62e', '#2f65a0', '#f0dca6', '#2f65a0', '#d9a62e', '#b44a2b'];
    for (let i = 0; i < 7; i += 1) {
      const ang = -Math.PI / 2 + (i - 3) * 0.3 + sway * 0.006;
      const bx = 82 + sway; const by = -292;
      const len = i === 3 ? 70 : i === 2 || i === 4 ? 62 : i === 1 || i === 5 ? 50 : 38;
      const f = {
        base: { x: bx, y: by },
        control: { x: bx + Math.cos(ang) * len * 0.55, y: by + Math.sin(ang) * len * 0.55 },
        tip: { x: bx + Math.cos(ang) * len, y: by + Math.sin(ang) * len },
        width: i === 3 ? 19 : 15,
      };
      egyptFeather(ctx, f, { fill: petalCols[i], ink, lw: 2.8, widthScale: 1.25, shaft: 'rgba(255, 240, 200, 0.65)', alpha: 1 });
    }
    ctx.restore();
    // 手臂：前手持扇柄，后手叉腰
    egyptLimb(ctx, [{ x: 27, y: -210 }, { x: 49, y: -196 }, { x: 61, y: -204 }], skinLight, 19, 11.5);
    egyptHandGrip(ctx, 62, -203, 0.2, skinLight);
    egyptLimb(ctx, [{ x: -27, y: -210 }, { x: -48, y: -178 }, { x: -30, y: -152 }], skin, 19, 11.5);
    egyptHandGrip(ctx, -29, -150, 0.4, skin);
    // 上臂金环
    ctx.save(); ctx.strokeStyle = ink; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(36, -203); ctx.lineTo(46, -194); ctx.stroke(); ctx.strokeStyle = EG.gold; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(36, -203); ctx.lineTo(46, -194); ctx.stroke(); ctx.restore();
  } else if (kind === 'tray') {
    // 献鱼托盘
    const lift = freeze * 5;
    const ty = -172 - lift;
    // 托盘支脚/底座
    roundRectPath(ctx, 62, ty + 4, 22, 16, 3); ctx.fillStyle = EG.gold; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2.8; ctx.stroke();
    ellipse(ctx, 73, ty + 22, 20, 4.6, EG.gold, ink, 2.6);
    // 托盘
    ellipse(ctx, 72, ty, 48, 10.5, null, ink, 10.5);
    ellipse(ctx, 72, ty, 48, 10.5, '#e0ad3c', EG.ink, 3.4);
    ellipse(ctx, 72, ty - 2, 42, 6.6, '#f2d27d', null);
    // 鱼（青金石蓝）
    const fishY = ty - 16;
    const fish = leafOutline({ x: 44, y: fishY + 4 }, { x: 68, y: fishY - 18 }, { x: 106, y: fishY - 4 }, 34, 12, 0.4).polygon;
    flatShape(ctx, fish, EG.lapisLight, { ink, lw: 3.2, smooth: false });
    // 鱼尾
    flatShape(ctx, [{ x: 46, y: fishY + 4 }, { x: 30, y: fishY - 8 }, { x: 34, y: fishY + 5 }, { x: 29, y: fishY + 17 }], EG.lapis, { ink, lw: 2.8, smooth: false });
    // 鱼眼 & 鳞纹
    ellipse(ctx, 90, fishY - 8, 3.2, 3.2, EG.white, ink, 1.8);
    ellipse(ctx, 90.6, fishY - 8, 1.4, 1.4, ink);
    ctx.save(); ctx.strokeStyle = 'rgba(244, 213, 122, 0.75)'; ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i += 1) { ctx.beginPath(); ctx.arc(64 + i * 10, fishY - 4, 6, -0.8, 0.8); ctx.stroke(); }
    ctx.restore();
    // 葡萄与莲蓬
    for (let i = 0; i < 6; i += 1) {
      const gx = 102 + (i % 3) * 6.5; const gy = fishY + 7 - Math.floor(i / 3) * 6;
      ellipse(ctx, gx, gy, 3.4, 3.4, i % 2 === 0 ? '#7d3a6a' : '#9a4a80', ink, 1.6);
    }
    drawGlyph(ctx, 'loaf', 38, fishY + 6, 26, EG.goldDark, EG.gold, EG.cream);
    // 双臂托举
    egyptLimb(ctx, [{ x: 27, y: -210 }, { x: 48, y: -192 }, { x: 66, y: ty + 12 }], skinLight, 19, 11.5);
    egyptLimb(ctx, [{ x: -27, y: -210 }, { x: -2, y: -186 }, { x: 40, y: ty + 16 }], skin, 19, 11.5);
    egyptHandGrip(ctx, 67, ty + 14, 0.1, skinLight);
    egyptHandGrip(ctx, 39, ty + 18, -0.15, skin);
    ctx.save(); ctx.strokeStyle = ink; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(36, -205); ctx.lineTo(45, -197); ctx.stroke(); ctx.strokeStyle = EG.gold; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(36, -205); ctx.lineTo(45, -197); ctx.stroke(); ctx.restore();
  } else {
    // gasp：双手举到脸侧，掌心朝外
    const lift = freeze * 10;
    const tremble = Math.sin(local * 18 + S) * 1.4 * freeze;
    const lArm = [{ x: -27, y: -210 }, { x: -56, y: -190 - freeze * 4 }, { x: -66 - tremble, y: -224 - lift }, { x: -67 - tremble, y: -233 - lift }];
    const rArm = [{ x: 27, y: -210 }, { x: 55, y: -194 - freeze * 4 }, { x: 65 + tremble, y: -228 - lift }, { x: 66 + tremble, y: -237 - lift }];
    egyptLimb(ctx, lArm, skin, 19, 11.5);
    egyptLimb(ctx, rArm, skinLight, 19, 11.5);
    egyptHandOpen(ctx, -67 - tremble, -242 - lift, -Math.PI / 2 - 0.26, skinLight, 1.04);
    egyptHandOpen(ctx, 66 + tremble, -246 - lift, -Math.PI / 2 + 0.26, skinLight, 1.04);
    // 上臂金环
    for (const p of [[-36, -203, -46, -196], [36, -202, 46, -195]]) {
      ctx.save(); ctx.strokeStyle = ink; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); ctx.stroke();
      ctx.strokeStyle = EG.gold; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[2], p[3]); ctx.stroke(); ctx.restore();
    }
  }

  // ---------- 项圈（usekh 宽领）
  ctx.save();
  const collar = [[47, EG.gold, 8.4], [38.5, EG.lapis, 7.6], [30, EG.terra, 7], [22, EG.lapisLight, 6.2]];
  for (const [r, color, w] of collar) {
    ctx.strokeStyle = ink; ctx.lineWidth = w + 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, -216, r, 0.08 * Math.PI, 0.92 * Math.PI); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(0, -216, r, 0.08 * Math.PI, 0.92 * Math.PI); ctx.stroke();
  }
  // 项圈垂珠
  for (let i = 0; i < 9; i += 1) {
    const ang = (0.17 + (i / 8) * 0.66) * Math.PI;
    const px = Math.cos(ang) * 52; const py = -216 + Math.sin(ang) * 52;
    ellipse(ctx, px, py, 4.2, 5.4, i % 2 === 0 ? EG.goldLight : EG.lapisLight, ink, 1.8);
  }
  ctx.restore();

  // ---------- 颈与头
  line(ctx, 0, -226, 1, -238, ink, 18);
  line(ctx, 0, -226, 1, -238, skin, 11);
  ctx.save();
  ctx.translate(0, -252);
  // 脸
  const faceG = ctx.createLinearGradient(-18, -22, 18, 22);
  faceG.addColorStop(0, '#dd7d55'); faceG.addColorStop(0.55, '#c05a36'); faceG.addColorStop(1, '#983f23');
  ellipse(ctx, 0, 0, 20.5, 24.5, faceG, ink, 4.2);
  // 鼻子（侧脸楔形）
  ctx.beginPath(); ctx.moveTo(16, -9); ctx.quadraticCurveTo(25, -3, 27, 4); ctx.quadraticCurveTo(23, 7, 17, 5); ctx.closePath();
  ctx.fillStyle = '#c8623d'; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 3.2; ctx.lineJoin = 'round'; ctx.stroke();
  // 嘴
  if (freeze > 0.05) {
    ellipse(ctx, 17, 14.5, 4.0 + freeze * 1.2, 2.6 + freeze * 4.2, '#3a1510', ink, 2.2, 0.08);
  } else {
    ctx.strokeStyle = ink; ctx.lineWidth = 2.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(12, 14.5); ctx.quadraticCurveTo(17, 17, 23, 13.5); ctx.stroke();
  }
  // 假发
  const wig = [{ x: 17, y: -18 }, { x: 10, y: -29 }, { x: -2, y: -32 }, { x: -16, y: -26 }, { x: -25, y: -10 }, { x: -27, y: 14 }, { x: -20, y: 34 }, { x: -4, y: 38 }, { x: 6, y: 26 }, { x: -3, y: 16 }, { x: -6, y: 0 }, { x: 1, y: -12 }, { x: 11, y: -15 }];
  flatShape(ctx, wig, '#1b1410', { ink: '#0d0907', lw: 2.4, per: 4 });
  ctx.strokeStyle = 'rgba(214,170,82,0.38)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  for (let k = 0; k < 3; k += 1) {
    ctx.beginPath(); ctx.moveTo(-18 + k * 5, -14 + k * 2); ctx.quadraticCurveTo(-22 + k * 5, 8, -12 + k * 4, 30); ctx.stroke();
  }
  // 额带：金 + 青金石细线
  ctx.strokeStyle = ink; ctx.lineWidth = 8.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-25, -16); ctx.quadraticCurveTo(-6, -27, 15, -19); ctx.stroke();
  ctx.strokeStyle = EG.gold; ctx.lineWidth = 4.8;
  ctx.beginPath(); ctx.moveTo(-25, -16); ctx.quadraticCurveTo(-6, -27, 15, -19); ctx.stroke();
  ctx.strokeStyle = EG.lapisLight; ctx.lineWidth = 1.9;
  ctx.beginPath(); ctx.moveTo(-25, -11.5); ctx.quadraticCurveTo(-6, -22.5, 14, -14.5); ctx.stroke();
  // 额前小圣蛇饰
  ellipse(ctx, 15, -24, 4, 4, EG.goldLight, ink, 1.8);
  // 荷鲁斯式眼
  ctx.save();
  ctx.translate(7, -4);
  ctx.beginPath(); ctx.moveTo(-9, 0); ctx.quadraticCurveTo(0, -8.5, 10, -2); ctx.quadraticCurveTo(2, 5.5, -9, 0); ctx.closePath();
  ctx.fillStyle = EG.white; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2.8; ctx.stroke();
  const px = 1 + localLook * 2.6; const pr = 3.7 + freeze * 0.7;
  ellipse(ctx, px, -1.2, pr, pr, ink);
  ellipse(ctx, px - 1, -2.4, 1.25, 1.25, '#fff8e8');
  ctx.strokeStyle = ink; ctx.lineWidth = 3.1; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-10, -10); ctx.quadraticCurveTo(0, -17 - freeze * 4, 12, -10 - freeze * 2); ctx.stroke();
  ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(-8, 1.5); ctx.quadraticCurveTo(-14, 3.4, -19, 1.4); ctx.stroke();
  ctx.restore();
  ctx.restore();

  // ---------- 定格时头侧的金色惊叹星芒
  if (freeze > 0.02) {
    ctx.save();
    ctx.globalAlpha = clamp01(freeze * (0.62 + 0.38 * pulse));
    ctx.strokeStyle = EG.gold; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i += 1) {
      const a = -0.55 + i * 0.55;
      ctx.beginPath();
      ctx.moveTo(28 + Math.cos(a) * 26, -296 + Math.sin(a) * 26);
      ctx.lineTo(28 + Math.cos(a) * (38 + pulse * 4), -296 + Math.sin(a) * (38 + pulse * 4));
      ctx.stroke();
    }
    ctx.fillStyle = EG.goldLight;
    const star = (sx, sy, rr) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const an = i * Math.PI / 4;
        const rad = i % 2 === 0 ? rr : rr * 0.3;
        const qx = sx + Math.cos(an) * rad; const qy = sy + Math.sin(an) * rad;
        if (i === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
      }
      ctx.closePath(); ctx.fill();
    };
    star(-44, -288, 7 + pulse * 2);
    star(52, -312, 5 + (1 - pulse) * 2);
    ctx.restore();
  }
  ctx.restore();
}

function drawEgyptAttendants(ctx, env) {
  const heroWorldX = env.heroWorld ? env.heroWorld.x : 500 - env.dx;
  for (const a of ATTENDANTS) drawAttendant(ctx, a, env, heroWorldX);
}

/* ------------------------------------------------------------------ *
 * 主角：古埃及壁画重绘的鹈鹕 × 几何单车（全部几何来自 pose）
 * ------------------------------------------------------------------ */

function inkTube(ctx, pts, opts = {}) {
  const { outer = 13, fill = EG.gold, inner = 7.4, smooth = false, closed = false, hi = null } = opts;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const path = smooth ? smoothPts(pts, closed, 5) : pts;
  if (outer > 0) {
    ctx.strokeStyle = EG.ink; ctx.lineWidth = outer;
    ctx.beginPath(); tracePts(ctx, path, closed); ctx.stroke();
  }
  if (fill && inner > 0) {
    ctx.strokeStyle = fill; ctx.lineWidth = inner;
    ctx.beginPath(); tracePts(ctx, path, closed); ctx.stroke();
  }
  if (hi) {
    ctx.strokeStyle = hi; ctx.lineWidth = Math.max(1.3, inner * 0.26); ctx.globalAlpha = 0.72;
    ctx.beginPath(); tracePts(ctx, path, closed); ctx.stroke();
  }
  ctx.restore();
}

function drawEgyptGround(ctx, pose) {
  const rear = pose.bike.rearWheel.contact; const front = pose.bike.frontWheel.contact;
  const cx = (rear.x + front.x) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(52, 28, 12, 0.26)';
  ctx.beginPath(); ctx.ellipse(cx + 8, pose.groundY + 8, 246, 12, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(30, 15, 8, 0.32)';
  for (const c of [rear, front]) { ctx.beginPath(); ctx.ellipse(c.x - 2, pose.groundY + 6, 48, 5.6, 0, 0, TAU); ctx.fill(); }
  ctx.restore();
}

function drawEgyptWheel(ctx, wheel, seed) {
  const { center: c, radius: R, angle } = wheel;
  ctx.save();
  // 背光
  ctx.strokeStyle = 'rgba(182, 122, 42, 0.2)'; ctx.lineWidth = 20;
  ctx.beginPath(); ctx.arc(c.x, c.y, R + 1, 0, TAU); ctx.stroke();
  // 外胎：赤陶色 + 墨边
  ctx.lineCap = 'round';
  ctx.strokeStyle = EG.ink; ctx.lineWidth = 15; ctx.beginPath(); ctx.arc(c.x, c.y, R - 8, 0, TAU); ctx.stroke();
  ctx.strokeStyle = EG.terra; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(c.x, c.y, R - 8, 0, TAU); ctx.stroke();
  // 胎面装饰珠（随轮角转动）
  for (let i = 0; i < 12; i += 1) {
    const a = angle + i * TAU / 12;
    ellipse(ctx, c.x + Math.cos(a) * (R - 8), c.y + Math.sin(a) * (R - 8), 2.7, 2.7, i % 3 === 0 ? EG.goldLight : '#efc78a');
  }
  // 金轮辋
  ctx.strokeStyle = EG.ink; ctx.lineWidth = 10.5; ctx.beginPath(); ctx.arc(c.x, c.y, R - 22, 0, TAU); ctx.stroke();
  ctx.strokeStyle = EG.gold; ctx.lineWidth = 5.6; ctx.beginPath(); ctx.arc(c.x, c.y, R - 22, 0, TAU); ctx.stroke();
  ctx.strokeStyle = EG.goldLight; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(c.x, c.y, R - 24.5, 0, TAU); ctx.stroke();
  // 16 根辐条（严格取 pose 的 spokes，随轮转动）
  for (const sp of wheel.spokes) {
    const fx = c.x + (sp.from.x - c.x); const fy = c.y + (sp.from.y - c.y);
    const tx = c.x + (sp.to.x - c.x) * 0.97; const ty = c.y + (sp.to.y - c.y) * 0.97;
    ctx.strokeStyle = EG.ink; ctx.lineWidth = 5.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.strokeStyle = EG.goldLight; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(tx, ty); ctx.stroke();
  }
  // 轮毂：莲花座
  for (let i = 0; i < 8; i += 1) {
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(angle * 0.5 + i * TAU / 8);
    ctx.beginPath(); ctx.ellipse(28, 0, 9, 3.8, 0, 0, TAU);
    ctx.fillStyle = i % 2 === 0 ? EG.gold : EG.terraLight; ctx.fill();
    ctx.strokeStyle = EG.ink; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
  ellipse(ctx, c.x, c.y, 20, 20, EG.lapis, EG.ink, 4.4);
  ellipse(ctx, c.x, c.y, 12, 12, EG.gold, EG.ink, 2.6);
  ellipse(ctx, c.x, c.y, 4.6, 4.6, EG.ink);
  ellipse(ctx, c.x - 5, c.y - 5, 2.4, 2.4, 'rgba(255, 244, 206, 0.8)');
  // 气门嘴
  ellipse(ctx, wheel.valve.x, wheel.valve.y, 3.4, 3.4, EG.goldLight, EG.ink, 1.9);
  ctx.restore();
  void seed;
}

function drawEgyptFrame(ctx, pose) {
  const B = pose.bike; const f = B.frame;
  // 后叉：青金石蓝
  inkTube(ctx, [f.bb, B.rearHub], { outer: 11, fill: EG.lapis, inner: 5.4 });
  inkTube(ctx, [f.seatCluster, B.rearHub], { outer: 11, fill: EG.lapis, inner: 5.4 });
  // 主三角：金黄
  inkTube(ctx, [f.seatCluster, f.topTubeFront], { outer: 14, fill: EG.gold, inner: 7.6, hi: EG.goldLight });
  inkTube(ctx, [f.bb, f.downTubeFront], { outer: 14, fill: EG.gold, inner: 7.6, hi: EG.goldLight });
  inkTube(ctx, [f.seatCluster, f.bb], { outer: 14, fill: EG.gold, inner: 7.6, hi: EG.goldLight });
  inkTube(ctx, [f.headTop, f.headBottom], { outer: 17, fill: EG.lapis, inner: 9.2, hi: EG.lapisLight });
  inkTube(ctx, [f.seatPostTop, f.seatCluster], { outer: 9, fill: EG.goldLight, inner: 4.2 });
  // 前叉
  inkTube(ctx, f.fork.points, { outer: 12, fill: EG.gold, inner: 6.2, hi: EG.goldLight, smooth: true });
  inkTube(ctx, [{ x: f.fork.crown.x - 10, y: f.fork.crown.y + 1 }, { x: f.fork.crown.x + 10, y: f.fork.crown.y + 1 }], { outer: 10, fill: EG.terra, inner: 5 });
  // 把立、车把
  inkTube(ctx, [f.steerTop, f.stemClamp], { outer: 9.5, fill: EG.gold, inner: 4.4 });
  inkTube(ctx, B.handlebar.points, { outer: 11, fill: EG.gold, inner: 5.8, hi: EG.goldLight, smooth: true });
  inkTube(ctx, [B.handlebar.gripStart, B.handlebar.gripEnd], { outer: 15, fill: EG.lapis, inner: 8.4 });
  // 把套金环
  line(ctx, B.handlebar.gripStart.x - 3, B.handlebar.gripStart.y - 5, B.handlebar.gripStart.x + 3, B.handlebar.gripStart.y + 4, EG.goldLight, 2.6);
  // 车铃：小日轮
  const bell = B.handlebar.bell;
  ellipse(ctx, bell.x, bell.y, 8.6, 8.6, EG.goldLight, EG.ink, 3.2);
  ellipse(ctx, bell.x, bell.y, 2.8, 2.8, EG.ink);
  // 刹把
  flatStroke(ctx, B.handlebar.lever, EG.ink, 4.4, { smooth: false });
  // 头管上的一枚莲花纹饰
  ellipse(ctx, f.headTop.x - 1, f.headTop.y + 20, 5.2, 5.2, EG.goldLight, EG.ink, 2);
}

function drawEgyptDrivetrain(ctx, pose) {
  const B = pose.bike;
  const loop = B.chain.loop;
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = EG.ink; ctx.lineWidth = 6.2;
  ctx.beginPath(); tracePts(ctx, loop, true); ctx.stroke();
  ctx.setLineDash([5, 4]);
  ctx.lineDashOffset = -(B.chain.travel % 9);
  ctx.strokeStyle = EG.goldLight; ctx.lineWidth = 2.6;
  ctx.beginPath(); tracePts(ctx, loop, true); ctx.stroke();
  ctx.restore();
  // 牙盘
  const ring = B.chainring;
  const rp = gearPoints(ring.center, ring.radius, 26, 4.8, pose.crankAngle);
  flatShape(ctx, rp, EG.gold, { ink: EG.ink, lw: 4.2, smooth: false });
  ellipse(ctx, ring.center.x, ring.center.y, 22, 22, EG.lapis, EG.ink, 3.2);
  for (let i = 0; i < 6; i += 1) {
    const a = pose.crankAngle + i * TAU / 6;
    ctx.save(); ctx.translate(ring.center.x, ring.center.y); ctx.rotate(a);
    ctx.beginPath(); ctx.ellipse(11, 0, 6.4, 3, 0, 0, TAU); ctx.fillStyle = i % 2 === 0 ? EG.gold : EG.goldLight; ctx.fill();
    ctx.restore();
  }
  ellipse(ctx, ring.center.x, ring.center.y, 5, 5, EG.ink);
  // 飞轮
  const cog = B.cog;
  const cp = gearPoints(cog.center, cog.radius, 12, 2.8, cog.angle);
  flatShape(ctx, cp, EG.gold, { ink: EG.ink, lw: 3.2, smooth: false });
  ellipse(ctx, cog.center.x, cog.center.y, 5.2, 5.2, EG.ink);
}

function drawEgyptCrank(ctx, pose, side) {
  const c = pose.bike.crank[side]; const far = side === 'far';
  inkTube(ctx, [c.armStart, c.armEnd], { outer: far ? 10.5 : 13.5, fill: far ? EG.terraDark : EG.goldLight, inner: far ? 5.4 : 7.2 });
  const pd = c.pedal;
  ctx.save();
  roundRectPath(ctx, pd.center.x - 25, pd.center.y - 4.5, 50, 9, 3.6);
  ctx.fillStyle = far ? '#95482a' : EG.lapis; ctx.fill();
  ctx.strokeStyle = EG.ink; ctx.lineWidth = 3.8; ctx.stroke();
  if (!far) { ctx.fillStyle = EG.gold; ctx.fillRect(pd.center.x - 20, pd.center.y - 1.5, 40, 3); }
  ellipse(ctx, pd.center.x, pd.center.y, 4.2, 4.2, EG.ink);
  ctx.restore();
  ellipse(ctx, c.armEnd.x, c.armEnd.y, far ? 5.2 : 6.6, far ? 5.2 : 6.6, far ? EG.terra : EG.goldLight, EG.ink, 2.8);
  ellipse(ctx, c.armStart.x, c.armStart.y, 8.6, 8.6, EG.lapisDark, EG.ink, 2.8);
  ellipse(ctx, c.armStart.x, c.armStart.y, 3.4, 3.4, EG.goldLight);
}

function drawEgyptLeg(ctx, leg, far) {
  const { hip, hock, ankle, foot } = leg;
  const legFill = far ? '#9c4d27' : '#e17c2b';
  inkTube(ctx, [hip, hock], { outer: far ? 17 : 20.5, fill: legFill, inner: far ? 8.8 : 11.6 });
  inkTube(ctx, [hock, ankle], { outer: far ? 11.6 : 14, fill: legFill, inner: far ? 5.6 : 7 });
  // 关节
  ellipse(ctx, hock.x, hock.y, far ? 8.4 : 10, far ? 8.4 : 10, far ? '#9c4d27' : '#f2ae48', EG.ink, 3.4);
  ellipse(ctx, hock.x - 2.2, hock.y - 2.6, 2.6, 2.6, 'rgba(255, 244, 206, 0.72)');
  ellipse(ctx, ankle.x, ankle.y, far ? 6.2 : 7.4, far ? 6.2 : 7.4, far ? '#9c4d27' : '#e17c2b', EG.ink, 3);
  // 蹼足
  flatShape(ctx, foot.outline, far ? '#9c4d27' : '#e17c2b', { ink: EG.ink, lw: far ? 3.4 : 4.2, per: 4 });
  ctx.save();
  ctx.strokeStyle = far ? 'rgba(30, 21, 16, 0.62)' : EG.ink; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
  for (const toe of foot.toes) {
    ctx.beginPath(); ctx.moveTo(toe.base.x, toe.base.y);
    ctx.quadraticCurveTo(toe.mid.x - 2, toe.mid.y, toe.tip.x, toe.tip.y); ctx.stroke();
  }
  ctx.restore();
  // 大腿根部的三片小羽裙（埃及式分层）
  if (!far) {
    const dirX = hock.x - hip.x; const dirY = hock.y - hip.y;
    for (let i = 0; i < 3; i += 1) {
      const f = { base: { x: hip.x + i * 7 - 8, y: hip.y + 2 }, control: { x: hip.x + dirX * 0.18 + i * 5 - 10, y: hip.y + dirY * 0.18 + 4 }, tip: { x: hip.x + dirX * 0.34 - 12 + i * 12, y: hip.y + dirY * 0.34 + 6 }, width: 13 };
      egyptFeather(ctx, f, { fill: [EG.lapis, EG.gold, EG.terra][i], ink: EG.ink, lw: 2.8, widthScale: 1.4, shaft: EG.goldLight });
    }
  }
}

function drawEgyptSaddle(ctx, pose) {
  const s = pose.bike.saddle;
  flatShape(ctx, s.outline, EG.lapis, { ink: EG.ink, lw: 5, per: 5 });
  clipTo(ctx, s.outline, () => {
    ctx.strokeStyle = EG.gold; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(356, 545); ctx.quadraticCurveTo(420, 536, 498, 546); ctx.stroke();
    ctx.strokeStyle = EG.goldLight; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(360, 552); ctx.quadraticCurveTo(422, 545, 490, 551); ctx.stroke();
    for (let i = 0; i < 7; i += 1) {
      ctx.beginPath(); ctx.arc(372 + i * 17, 545 + Math.sin(i) * 2.5, 2.2, 0, TAU);
      ctx.fillStyle = EG.goldLight; ctx.fill();
    }
  }, true, 5);
  flatStroke(ctx, smoothPts(s.outline, true, 5), EG.ink, 5, { smooth: false });
  // 鞍尾流苏（随曲柄轻摆）
  const tail = s.tail; const sw = Math.sin(pose.crankAngle * 2 + 0.4) * 6;
  for (let i = 0; i < 3; i += 1) {
    const len = 30 + i * 6;
    const ex = tail.x - 6 - i * 6 + sw * (0.6 + i * 0.2);
    const ey = tail.y + 4 + len;
    ctx.strokeStyle = EG.ink; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(tail.x + 2 - i * 4, tail.y + 4); ctx.quadraticCurveTo(tail.x - 10 - i * 3 + sw * 0.4, tail.y + 4 + len * 0.5, ex, ey); ctx.stroke();
    ctx.strokeStyle = EG.gold; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(tail.x + 2 - i * 4, tail.y + 4); ctx.quadraticCurveTo(tail.x - 10 - i * 3 + sw * 0.4, tail.y + 4 + len * 0.5, ex, ey); ctx.stroke();
    ellipse(ctx, ex, ey + 4, 3.8, 5.2, i % 2 === 0 ? EG.goldLight : EG.gold, EG.ink, 1.8);
  }
}

function drawEgyptTorso(ctx, pose) {
  const t = pose.pelican.torso;
  const g = ctx.createLinearGradient(600, 380, 410, 530);
  g.addColorStop(0, '#fdf6e2'); g.addColorStop(0.5, '#f5e7c3'); g.addColorStop(1, '#e2c88f');
  flatShape(ctx, t.outline, g, { ink: null, per: 6 });
  clipTo(ctx, t.outline, () => {
    const sh = ctx.createLinearGradient(0, 440, 0, 540);
    sh.addColorStop(0, 'rgba(190, 140, 70, 0)'); sh.addColorStop(1, 'rgba(160, 104, 42, 0.26)');
    ctx.fillStyle = sh; ctx.fillRect(350, 430, 300, 135);
    scaleRows(ctx, [{ x: 388, y: 458 }, { x: 598, y: 452 }, { x: 574, y: 538 }, { x: 386, y: 532 }], { gapX: 17, gapY: 12.4, r: 7, color: 'rgba(205, 161, 68, 0.66)', lw: 2.2 });
    // 背脊青金石带 + 金线
    ctx.strokeStyle = 'rgba(31, 77, 134, 0.8)'; ctx.lineWidth = 7.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(598, 404); ctx.quadraticCurveTo(530, 376, 466, 390); ctx.stroke();
    ctx.strokeStyle = EG.goldLight; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.moveTo(594, 398); ctx.quadraticCurveTo(530, 371, 468, 385); ctx.stroke();
    // 腹底金边
    ctx.strokeStyle = 'rgba(217, 166, 46, 0.55)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(402, 525); ctx.quadraticCurveTo(470, 546, 548, 516); ctx.stroke();
  }, true, 6);
  flatStroke(ctx, smoothPts(t.outline, true, 6), EG.ink, 5.4, { smooth: false });
}

function drawEgyptWing(ctx, pose, side) {
  const wing = pose.pelican.wings[side];
  const near = side === 'near';
  const coverts = wing.covertsOutline;
  const g = ctx.createLinearGradient(520, 410, 600, 515);
  if (near) { g.addColorStop(0, '#336da8'); g.addColorStop(0.55, '#1f4d86'); g.addColorStop(1, '#12315a'); }
  else { g.addColorStop(0, '#c46a3e'); g.addColorStop(0.6, '#a8492a'); g.addColorStop(1, '#7f311b'); }
  flatShape(ctx, coverts, g, { ink: null, per: 5 });
  clipTo(ctx, coverts, () => {
    scaleRows(ctx, coverts, { gapX: near ? 15 : 14, gapY: near ? 12.4 : 12, r: near ? 6.8 : 6.1, color: near ? 'rgba(244, 213, 122, 0.85)' : 'rgba(244, 213, 122, 0.62)', lw: near ? 2.3 : 2 });
    const sh = ctx.createLinearGradient(0, 440, 0, 540);
    sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(8,12,18,0.28)');
    ctx.fillStyle = sh; ctx.fillRect(450, 430, 280, 140);
  }, true, 5);
  flatStroke(ctx, smoothPts(coverts, true, 5), EG.ink, near ? 5.2 : 4.4, { smooth: false });
  const primaries = wing.primaries;
  for (let i = 0; i < primaries.length; i += 1) {
    egyptFeather(ctx, primaries[i], {
      fill: near ? '#3b77b3' : '#a8492a',
      fillDark: near ? '#153965' : '#6f2d1a',
      tipColor: near ? EG.gold : '#d9a62e',
      ink: EG.ink, lw: near ? 4.2 : 3.4, widthScale: near ? 1.6 : 1.55,
      shaft: EG.goldLight, alpha: near ? 1 : 0.96,
    });
  }
}

function drawEgyptTail(ctx, pose) {
  const feathers = pose.pelican.tailFeathers;
  const fills = ['#2f65a0', '#d9a62e', '#b44a2b', '#d9a62e', '#2f65a0'];
  const darks = ['#12315a', '#9c6b1b', '#7d2f1b', '#9c6b1b', '#12315a'];
  for (let i = 0; i < feathers.length; i += 1) {
    egyptFeather(ctx, feathers[i], {
      fill: fills[i], fillDark: darks[i], tipColor: i % 2 === 0 ? EG.goldLight : EG.lapisDark,
      ink: EG.ink, lw: 4, widthScale: 1.62, shaft: EG.goldLight,
    });
  }
}

function drawEgyptCollar(ctx, pose) {
  // 宽项圈：以颈根为圆心的半圆彩环，叠在胸口与近翼肩部之上
  const base = pose.pelican.neck.base;
  const cx = base.x - 2; const cy = base.y - 6;
  ctx.save();
  const rings = [[66, EG.lapis, 8.6], [56, EG.gold, 8], [46, EG.terra, 7.2], [36, EG.lapisLight, 6.4], [26, EG.goldLight, 5.4]];
  for (const [r, color, w] of rings) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = EG.ink; ctx.lineWidth = w + 3.6;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0.07 * Math.PI, 0.93 * Math.PI); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0.07 * Math.PI, 0.93 * Math.PI); ctx.stroke();
  }
  // 垂珠
  for (let i = 0; i < 11; i += 1) {
    const a = (0.14 + (i / 10) * 0.72) * Math.PI;
    const px = cx + Math.cos(a) * 73; const py = cy + Math.sin(a) * 73;
    ellipse(ctx, px, py, 4.6, 5.8, i % 3 === 0 ? EG.goldLight : i % 3 === 1 ? EG.lapisLight : EG.terraLight, EG.ink, 1.9);
  }
  ctx.restore();
}

function drawEgyptNeck(ctx, pose) {
  const n = pose.pelican.neck;
  const g = ctx.createLinearGradient(610, 390, 645, 300);
  g.addColorStop(0, '#f3e2bd'); g.addColorStop(0.55, '#fbf1d8'); g.addColorStop(1, '#fef9ec');
  flatShape(ctx, n.outline, g, { ink: null, per: 5 });
  clipTo(ctx, n.outline, () => {
    ctx.lineCap = 'round';
    for (const [idx, color, w, alpha] of [[6, EG.lapis, 8, 0.9], [7, EG.gold, 6.4, 0.95], [8, EG.terra, 5.6, 0.9]]) {
      ctx.strokeStyle = color; ctx.globalAlpha = alpha; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(n.left[idx].x, n.left[idx].y); ctx.lineTo(n.right[idx].x, n.right[idx].y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (let i = 10; i < n.points.length - 1; i += 1) {
      const p = n.points[i];
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, TAU); ctx.fillStyle = 'rgba(217, 166, 46, 0.85)'; ctx.fill();
    }
  }, true, 5);
  flatStroke(ctx, smoothPts(n.outline, true, 5), EG.ink, 5.2, { smooth: false });
}

function drawEgyptCrest(ctx, pose) {
  const crest = pose.pelican.crest;
  const fills = ['#e6b33e', '#2f65a0', '#e6b33e', '#b44a2b'];
  const darks = ['#9c6b1b', '#12315a', '#9c6b1b', '#7d2f1b'];
  for (let i = 0; i < crest.length; i += 1) {
    egyptFeather(ctx, crest[i], {
      fill: fills[i % fills.length], fillDark: darks[i % darks.length],
      tipColor: i % 2 === 0 ? EG.lapis : EG.goldLight,
      ink: EG.ink, lw: 3.6, widthScale: 1.62, shaft: EG.goldLight,
    });
  }
}

function drawEgyptHeadBeak(ctx, pose) {
  const P = pose.pelican;
  const head = P.head;
  ctx.save();
  ctx.translate(head.center.x, head.center.y);
  ctx.rotate(head.angle);
  const hg = ctx.createRadialGradient(-9, -12, 4, 0, 0, 44);
  hg.addColorStop(0, '#fffaee'); hg.addColorStop(0.58, '#f8ecd0'); hg.addColorStop(1, '#e0c692');
  ctx.beginPath(); ctx.ellipse(0, 0, head.rx + 1.5, head.ry + 1.5, 0, 0, TAU);
  ctx.fillStyle = hg; ctx.fill(); ctx.strokeStyle = EG.ink; ctx.lineWidth = 5.2; ctx.stroke();
  // 额头金蓝头带（沿头颅上缘）
  ctx.lineCap = 'round';
  ctx.strokeStyle = EG.ink; ctx.lineWidth = 10.4;
  ctx.beginPath(); ctx.ellipse(0, 0, head.rx - 2.2, head.ry - 2.2, 0, -2.72, -0.62); ctx.stroke();
  ctx.strokeStyle = EG.gold; ctx.lineWidth = 6.2;
  ctx.beginPath(); ctx.ellipse(0, 0, head.rx - 2.2, head.ry - 2.2, 0, -2.72, -0.62); ctx.stroke();
  ctx.strokeStyle = EG.lapis; ctx.lineWidth = 1.9;
  ctx.beginPath(); ctx.ellipse(0, 0, head.rx - 2.2, head.ry - 2.2, 0, -2.6, -0.7); ctx.stroke();
  // 头带正中的小日轮徽
  ellipse(ctx, 27.5, -14.5, 5.4, 5.4, EG.goldLight, EG.ink, 2.2);
  ellipse(ctx, 27.5, -14.5, 2, 2, EG.terra);
  // 眼周红赭
  const ex = P.eyes.near.center.x - head.center.x;
  const ey = P.eyes.near.center.y - head.center.y;
  ctx.beginPath(); ctx.ellipse(ex + 1, ey + 4.2, 17, 12.4, 0.06, 0, TAU);
  ctx.fillStyle = 'rgba(180, 74, 43, 0.34)'; ctx.fill();
  ctx.restore();

  // 喉囊：金赭平涂 + 细密鳞纹
  const pouch = P.pouch;
  const pg = ctx.createLinearGradient(705, 320, 790, 418);
  pg.addColorStop(0, '#f6d47c'); pg.addColorStop(0.45, '#e7b244'); pg.addColorStop(1, '#c9882b');
  flatShape(ctx, pouch.outline, pg, { ink: null, per: 5 });
  clipTo(ctx, pouch.outline, () => {
    scaleRows(ctx, pouch.outline, { gapX: 14.5, gapY: 10.4, r: 6.6, color: 'rgba(150, 88, 22, 0.6)', lw: 2.1 });
    const hl = ctx.createLinearGradient(0, 310, 0, 360);
    hl.addColorStop(0, 'rgba(255, 247, 214, 0.5)'); hl.addColorStop(1, 'rgba(255, 247, 214, 0)');
    ctx.fillStyle = hl; ctx.fillRect(680, 300, 190, 70);
    // 囊底青金蓝小边
    ctx.strokeStyle = 'rgba(31, 77, 134, 0.72)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(718, 397); ctx.quadraticCurveTo(764, 420, 812, 388); ctx.stroke();
  }, true, 5);
  flatStroke(ctx, smoothPts(pouch.outline, true, 5), EG.ink, 5.2, { smooth: false });

  // 下喙
  const lower = P.lowerBeak;
  flatShape(ctx, lower.outline, '#d9a43e', { ink: null, per: 4 });
  clipTo(ctx, lower.outline, () => {
    ctx.fillStyle = 'rgba(31, 77, 134, 0.8)';
    ctx.fillRect(680, 295, 22, 46);
    ctx.fillStyle = EG.goldLight; ctx.fillRect(702, 295, 5, 46);
  }, true, 4);
  flatStroke(ctx, smoothPts(lower.outline, true, 4), EG.ink, 4.2, { smooth: false });

  // 上喙
  const upper = P.upperBeak;
  const ug = ctx.createLinearGradient(690, 280, 860, 335);
  ug.addColorStop(0, '#fbe39a'); ug.addColorStop(0.5, '#efc253'); ug.addColorStop(1, '#d1952e');
  flatShape(ctx, upper.outline, ug, { ink: null, per: 4 });
  clipTo(ctx, upper.outline, () => {
    // 喙根青金石彩带 + 金线
    ctx.fillStyle = 'rgba(31, 77, 134, 0.86)'; ctx.fillRect(676, 266, 24, 46);
    ctx.fillStyle = EG.goldLight; ctx.fillRect(700, 266, 5, 46);
    ctx.fillStyle = 'rgba(180, 74, 43, 0.8)'; ctx.fillRect(705, 266, 8, 46);
    // 上缘高光
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.6)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(718, 285); ctx.quadraticCurveTo(778, 298, 838, 320); ctx.stroke();
  }, true, 4);
  flatStroke(ctx, smoothPts(upper.outline, true, 4), EG.ink, 5.2, { smooth: false });
  // 喙脊与鼻
  flatStroke(ctx, upper.ridge, 'rgba(30, 21, 16, 0.85)', 2.8, { per: 4 });
  const nos = P.beak.nostril;
  ctx.save(); ctx.translate(nos.x, nos.y); ctx.rotate(nos.angle || 0);
  ellipse(ctx, 0, 0, nos.rx * 0.82, nos.ry * 1.2, 'rgba(30, 21, 16, 0.86)');
  ctx.restore();
  ellipse(ctx, upper.hookTip.x - 2, upper.hookTip.y - 3, 4.8, 4.8, EG.ink);
  // 喙上金色刻线
  ctx.save(); ctx.strokeStyle = 'rgba(120, 72, 22, 0.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(752, 303); ctx.lineTo(770, 310); ctx.moveTo(790, 313); ctx.lineTo(806, 319); ctx.stroke(); ctx.restore();

  // 荷鲁斯之眼（正眼侧喙）
  const eye = P.eyes.near;
  ctx.save();
  ctx.translate(eye.center.x, eye.center.y);
  ctx.rotate(-0.08);
  ctx.beginPath();
  ctx.moveTo(-17, 1.4); ctx.quadraticCurveTo(-4, -13.5, 15, -4.6); ctx.quadraticCurveTo(4, 8.6, -17, 1.4); ctx.closePath();
  ctx.fillStyle = EG.white; ctx.fill(); ctx.strokeStyle = EG.ink; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.stroke();
  // 青金石虹膜 + 墨瞳 + 高光
  ellipse(ctx, 2.0, -1.6, 4.9, 4.9, EG.lapis, EG.ink, 2.0);
  ellipse(ctx, 2.2, -1.4, 2.7, 2.7, EG.ink);
  ellipse(ctx, 1.0, -2.8, 1.25, 1.25, '#fff8e8');
  // 眼线：向后拉长的科赫尔
  ctx.strokeStyle = EG.ink; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-16, 1); ctx.quadraticCurveTo(-24, 2.6, -31, 5.4); ctx.stroke();
  // 上眼线加粗
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(-17, 0.6); ctx.quadraticCurveTo(-4, -14.6, 15.6, -5.4); ctx.stroke();
  // 眉：高挑的荷鲁斯弧
  ctx.lineWidth = 4.2;
  ctx.beginPath(); ctx.moveTo(-19, -11.6); ctx.quadraticCurveTo(-2, -25.6, 19.4, -12.6); ctx.stroke();
  ctx.restore();

  // 下颌红赭小羽斑
  ctx.save();
  ctx.fillStyle = 'rgba(180, 74, 43, 0.72)';
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath(); ctx.arc(head.center.x - 21 + i * 4.8, head.center.y + 20 + i * 1.8, 2.7, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawEgyptHero(ctx, pose) {
  const P = pose.pelican; const B = pose.bike;
  drawEgyptGround(ctx, pose);
  drawEgyptCrank(ctx, pose, 'far');
  drawEgyptLeg(ctx, P.legs.far, true);
  drawEgyptWheel(ctx, B.rearWheel, 801);
  drawEgyptWheel(ctx, B.frontWheel, 811);
  drawEgyptFrame(ctx, pose);
  drawEgyptDrivetrain(ctx, pose);
  drawEgyptCrank(ctx, pose, 'near');
  drawEgyptSaddle(ctx, pose);
  drawEgyptLeg(ctx, P.legs.near, false);
  drawEgyptWing(ctx, pose, 'far');
  drawEgyptTail(ctx, pose);
  drawEgyptTorso(ctx, pose);
  drawEgyptWing(ctx, pose, 'near');
  drawEgyptCollar(ctx, pose);
  drawEgyptNeck(ctx, pose);
  drawEgyptCrest(ctx, pose);
  drawEgyptHeadBeak(ctx, pose);
}

/* ------------------------------------------------------------------ *
 * 屏幕固定层：题卡、高光星芒、定格字幕条、暗角
 * ------------------------------------------------------------------ */

function drawEgyptTitle(ctx, env) {
  const local = env.local;
  const enter = smoothstep(0.09, 0.47, local);
  const exit = 1 - smoothstep(5.52, 5.86, local);
  const alpha = clamp01(enter * exit);
  if (alpha <= 0.001) return;
  const slide = (1 - enter) * -8;

  ctx.save();
  // 严格安全柱：舞台过框 clip 交集为 x∈[351.85, 648.15]。
  // 题签外接（含框线/投影）全部落在 x∈[359.8, 641] 内，local 0.5–5.5 任意时刻都不被裁切。
  ctx.translate(362, 28 + slide);
  ctx.globalAlpha = alpha;
  const w = 276; const h = 166;

  // 投影（右移 3、下移 4 → 最右 362+276+3=641）
  ctx.save(); ctx.translate(3, 4); roundRectPath(ctx, 0, 0, w, h, 18); ctx.fillStyle = 'rgba(50, 25, 10, 0.28)'; ctx.fill(); ctx.restore();
  // 金框
  roundRectPath(ctx, 0, 0, w, h, 18);
  const fg = ctx.createLinearGradient(0, 0, w, h);
  fg.addColorStop(0, '#f6d988'); fg.addColorStop(0.42, '#d9a62e'); fg.addColorStop(1, '#9c6b1b');
  ctx.fillStyle = fg; ctx.fill();
  ctx.strokeStyle = EG.ink; ctx.lineWidth = 4.2; ctx.stroke();
  // 内层纸草
  roundRectPath(ctx, 9, 9, w - 18, h - 18, 11);
  const pg = ctx.createLinearGradient(0, 12, 0, h - 12);
  pg.addColorStop(0, '#fcf3d8'); pg.addColorStop(0.58, '#f5e5bc'); pg.addColorStop(1, '#ebd4a2');
  ctx.fillStyle = pg; ctx.fill();
  ctx.strokeStyle = EG.ink; ctx.lineWidth = 2.2; ctx.stroke();
  roundRectPath(ctx, 13.5, 13.5, w - 27, h - 27, 8);
  ctx.strokeStyle = 'rgba(186, 136, 42, 0.78)'; ctx.lineWidth = 1.3; ctx.stroke();
  // 纸纤维
  ctx.save(); roundRectPath(ctx, 9, 9, w - 18, h - 18, 11); ctx.clip();
  ctx.strokeStyle = 'rgba(140, 96, 40, 0.12)'; ctx.lineWidth = 1.2;
  for (let i = 0; i < 11; i += 1) { ctx.beginPath(); ctx.moveTo(10, 22 + i * 12); ctx.lineTo(w - 10, 21 + i * 12); ctx.stroke(); }
  ctx.restore();
  // 四角青金石菱块
  for (const [cxp, cyp] of [[21, 21], [w - 21, 21], [21, h - 21], [w - 21, h - 21]]) {
    ctx.save(); ctx.translate(cxp, cyp); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = EG.lapis; ctx.fillRect(-5.4, -5.4, 10.8, 10.8);
    ctx.strokeStyle = EG.ink; ctx.lineWidth = 1.8; ctx.strokeRect(-5.4, -5.4, 10.8, 10.8);
    ctx.fillStyle = EG.goldLight; ctx.fillRect(-1.9, -1.9, 3.8, 3.8);
    ctx.restore();
  }

  // 顶部居中莲花纹饰
  ctx.save();
  const lx = w / 2; const ly = 41;
  for (const dir of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(lx + dir * 12, ly + 1, 8.4, 3.2, dir * 0.42, 0, TAU);
    ctx.fillStyle = dir === 1 ? '#3e7350' : '#5c8c62'; ctx.fill(); ctx.strokeStyle = EG.ink; ctx.lineWidth = 1.8; ctx.stroke();
  }
  const petals = [[-0.86, 19, '#b44a2b'], [-0.46, 25, '#d9a62e'], [-0.12, 29, '#3b74af'], [0.12, 29, '#3b74af'], [0.46, 25, '#d9a62e'], [0.86, 19, '#b44a2b']];
  for (const [ang, len, col] of petals) {
    const f = { base: { x: lx, y: ly + 1 }, control: { x: lx + Math.sin(ang) * len * 0.62, y: ly + 1 - Math.cos(ang) * len * 0.62 }, tip: { x: lx + Math.sin(ang) * len, y: ly + 1 - Math.cos(ang) * len }, width: 10 };
    egyptFeather(ctx, f, { fill: col, ink: EG.ink, lw: 2.2, widthScale: 1.35, shaft: 'rgba(255, 240, 200, 0.7)' });
  }
  ellipse(ctx, lx, ly + 1, 5, 3.8, EG.goldLight, EG.ink, 1.9);
  ctx.restore();

  // 中文主标题（居中一行 48px，物理 ≈52px；金影 + 深青金）
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = '700 48px ' + FONT_LI;
  ctx.letterSpacing = '0.5px';
  ctx.fillStyle = 'rgba(198, 148, 50, 0.95)';
  ctx.fillText('古埃及壁画', w / 2 + 2.1, 97.2);
  ctx.fillStyle = EG.lapisDark;
  ctx.fillText('古埃及壁画', w / 2, 95);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // 细分隔线 + 菱形
  ctx.save();
  ctx.strokeStyle = 'rgba(70, 42, 20, 0.55)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(36, 107); ctx.lineTo(w / 2 - 8, 107); ctx.moveTo(w / 2 + 8, 107); ctx.lineTo(w - 36, 107); ctx.stroke();
  ctx.fillStyle = EG.terra; ctx.save(); ctx.translate(w / 2, 107); ctx.rotate(Math.PI / 4); ctx.fillRect(-2.8, -2.8, 5.6, 5.6); ctx.restore();
  ctx.restore();

  // 英文名
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#7d4d1c';
  ctx.font = '600 13px ' + FONT_EN;
  ctx.letterSpacing = '1.9px';
  ctx.fillText('EGYPTIAN TOMB MURAL', w / 2 + 1, 126);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // 年代（居中）：两侧小横线与圆点
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = EG.terraDark;
  ctx.font = '700 18.5px ' + FONT_KAI;
  ctx.letterSpacing = '0.5px';
  ctx.fillText('约前1300', w / 2, 150.5);
  ctx.letterSpacing = '0px';
  ctx.strokeStyle = 'rgba(112, 58, 30, 0.55)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(50, 144); ctx.lineTo(88, 144); ctx.moveTo(w - 88, 144); ctx.lineTo(w - 50, 144); ctx.stroke();
  ctx.fillStyle = EG.gold;
  for (const sxc of [43, w - 43]) {
    ctx.beginPath(); ctx.arc(sxc, 144, 2.1, 0, TAU); ctx.fill();
  }
  ctx.restore();

  ctx.restore();
}

function drawEgyptFootnote(ctx, env) {
  const local = env.local;
  const alpha = clamp01(smoothstep(1.5, 1.78, local) * (1 - smoothstep(5.52, 5.86, local)) * (1 - smoothPulse(2.58, 2.76, 3.34, 3.54, local)));
  if (alpha <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(74, 958);
  ctx.font = '700 24px ' + FONT_KAI;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(32, 16, 9, 0.85)'; ctx.lineWidth = 5.4;
  ctx.strokeText('画师批注：侧身标准，比例正确，可入壁画。', 0, 0);
  ctx.fillStyle = '#f7e8c6';
  ctx.fillText('画师批注：侧身标准，比例正确，可入壁画。', 0, 0);
  ctx.restore();
}

function drawStar4(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = i * Math.PI / 4;
    const rr = i % 2 === 0 ? r : r * 0.3;
    const px = x + Math.cos(a) * rr; const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
}

function drawEgyptBurst(ctx, env) {
  const local = env.local;
  const amt = smoothPulse(2.62, 2.86, 3.2, 3.42, local);
  if (amt <= 0.003) return;
  const cx = 500; const cy = 512;
  ctx.save();
  const glow = ctx.createRadialGradient(cx, cy, 60, cx, cy, 360);
  glow.addColorStop(0, 'rgba(255, 232, 150, ' + (0.2 * amt).toFixed(3) + ')');
  glow.addColorStop(0.55, 'rgba(250, 210, 110, ' + (0.09 * amt).toFixed(3) + ')');
  glow.addColorStop(1, 'rgba(250, 210, 110, 0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, 360, 0, TAU); ctx.fill();
  const n = 26;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU + local * 0.22;
    const inner = 176 + (i % 2) * 24; const outer = inner + 78 + (i % 3) * 30;
    ctx.strokeStyle = 'rgba(230, 180, 62, ' + (0.3 * amt).toFixed(3) + ')';
    ctx.lineWidth = i % 2 === 0 ? 10 : 5.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner * 0.84);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer * 0.84);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(248, 216, 112, ' + (0.4 * amt).toFixed(3) + ')';
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.ellipse(cx, cy, 262, 238, 0, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(248, 216, 112, ' + (0.26 * amt).toFixed(3) + ')';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(cx, cy, 300, 272, 0, 0, TAU); ctx.stroke();
  const stars = [[286, 300, 11], [724, 246, 8], [846, 392, 9], [248, 488, 7], [768, 574, 8], [346, 646, 7], [640, 222, 6], [886, 542, 6]];
  for (let i = 0; i < stars.length; i += 1) {
    const [sx, sy, sz] = stars[i];
    const tw = 0.6 + 0.4 * Math.sin(local * 8 + i * 1.7);
    ctx.fillStyle = 'rgba(255, 232, 146, ' + (0.85 * amt * tw).toFixed(3) + ')';
    drawStar4(ctx, sx, sy, sz * (0.8 + 0.35 * tw));
  }
  ctx.restore();
}

function drawEgyptRibbon(ctx, env) {
  const local = env.local;
  const a = smoothPulse(2.68, 2.86, 3.32, 3.56, local);
  if (a <= 0.003) return;
  ctx.save();
  ctx.globalAlpha = a;
  const x = 282; const y = 943; const w = 436; const h = 46;
  roundRectPath(ctx, x + 3, y + 4, w, h, 12); ctx.fillStyle = 'rgba(30, 15, 8, 0.32)'; ctx.fill();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#245b9c'); g.addColorStop(1, '#12315a');
  roundRectPath(ctx, x, y, w, h, 12); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = EG.gold; ctx.lineWidth = 3.4; ctx.stroke();
  roundRectPath(ctx, x + 5, y + 5, w - 10, h - 10, 8); ctx.strokeStyle = 'rgba(244, 213, 122, 0.55)'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.font = '700 27px ' + FONT_LI;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = EG.goldLight;
  ctx.fillText('标准侧身像 · 定格', 500, y + h / 2 + 1);
  for (const sxc of [x + 27, x + w - 27]) {
    ellipse(ctx, sxc, y + h / 2, 6.6, 6.6, null, EG.goldLight, 2.2);
    for (let i = 0; i < 8; i += 1) {
      const ang = i * TAU / 8;
      line(ctx, sxc + Math.cos(ang) * 9.4, y + h / 2 + Math.sin(ang) * 9.4, sxc + Math.cos(ang) * 12.6, y + h / 2 + Math.sin(ang) * 12.6, EG.goldLight, 2);
    }
  }
  ctx.restore();
}

function drawEgyptVignette(ctx) {
  ctx.save();
  const g = ctx.createRadialGradient(500, 480, 330, 500, 480, 1080);
  g.addColorStop(0, 'rgba(58, 32, 12, 0)');
  g.addColorStop(0.72, 'rgba(58, 32, 12, 0.14)');
  g.addColorStop(1, 'rgba(44, 22, 8, 0.4)');
  ctx.fillStyle = g;
  ctx.fillRect(VIEW.left, 0, VIEW.width, VIEW.height);
  ctx.restore();
}

/* ------------------------------------------------------------------ *
 * 入口
 * ------------------------------------------------------------------ */

export function renderAt(ctx, env) {
  if (!ctx || typeof ctx.fillRect !== 'function') throw new TypeError('egypt.renderAt 需要 CanvasRenderingContext2D');
  if (!env || !env.pose || !env.pose.pelican || !env.pose.bike) throw new TypeError('egypt.renderAt 需要包含 pose 的 env');
  const dx = Number.isFinite(env.dx) ? env.dx : 0;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const start = env.panel && Number.isFinite(env.panel.start) ? env.panel.start : START_DEFAULT;
  const freeze = local >= FREEZE_START && local < FREEZE_END;

  ctx.save();
  try {
    // 1) 灰泥/莎草底色（世界层）
    const base = ctx.createLinearGradient(0, -20, 0, 1020);
    base.addColorStop(0, EG.wallA); base.addColorStop(0.45, EG.wallB); base.addColorStop(1, EG.wallC);
    ctx.fillStyle = base;
    ctx.fillRect(VIEW.left - 220, -40, VIEW.width + 440, 1090);
    // 受光暖区
    const warm = ctx.createRadialGradient(760, 360, 40, 760, 360, 700);
    warm.addColorStop(0, 'rgba(255, 246, 214, 0.38)'); warm.addColorStop(0.6, 'rgba(255, 240, 200, 0.12)'); warm.addColorStop(1, 'rgba(255, 240, 200, 0)');
    ctx.fillStyle = warm;
    ctx.fillRect(VIEW.left - 220, -40, VIEW.width + 440, 1090);

    // 2) 远景视差：神庙柱廊 + 翼日轮
    drawEgyptFar(ctx, env);
    // 空气透视薄幕
    ctx.fillStyle = 'rgba(238, 214, 164, 0.3)';
    ctx.fillRect(VIEW.left - 240, -40, VIEW.width + 480, 1090);

    // 3) 中景静态层（纸莎草肌理、红色打格底稿、象形文字柱、边框、石阶路）
    const cache = getMidCache();
    if (cache) ctx.drawImage(cache, MID.x0, MID.y0, MID.w, MID.h);
    else paintMidLayer(ctx);

    // 4) 世界层中景：惊愕的侍者
    drawEgyptAttendants(ctx, env);

    // 5) 定格星芒（屏幕层，画在英雄之后面）
    if (freeze || (local > 2.6 && local < 3.5)) {
      ctx.save(); ctx.translate(-dx, 0); drawEgyptBurst(ctx, env); ctx.restore();
    }

    // 6) 英雄：冻结于 start+2.65 的标准侧身像；其余时刻用舞台给的世界坐标 pose 直接绘制
    if (freeze) {
      const frozenPose = computePose(start + FREEZE_POSE_LOCAL);
      ctx.save(); ctx.translate(-dx, 0);
      drawEgyptHero(ctx, frozenPose);
      ctx.restore();
    } else {
      drawEgyptHero(ctx, env.pose);
    }

    // 7) 屏幕固定层：定格字幕条、题卡、画师批注、暗角
    ctx.save();
    ctx.translate(-dx, 0);
    drawEgyptRibbon(ctx, env);
    drawCartouche(ctx, env);
    drawEgyptTitle(ctx, env);
    drawEgyptFootnote(ctx, env);
    drawEgyptVignette(ctx);
    ctx.restore();
  } finally {
    ctx.restore();
  }
}
