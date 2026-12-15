/**
 * 版块 5 · 宋代青绿水墨山水 —— 私有世界层画稿、青绿设色与镜头曲线。
 * 画稿坐标使用版块世界坐标 (w, y)，所有随机量来自固定种子，缓存只依赖代码版本。
 */

import {
  TAU, clamp, lerp, smoothstep, hash2, noise1, seededRandom,
  tracePolyline, sampleCatmullRom, hexAlpha, mixColor, strokeInk,
} from '../kit/index.js';

export const SONG = Object.freeze({
  paperLight: '#faf4e4', paper: '#f3e9d2', paperDeep: '#e6d6b4', paperShade: '#cbb68c',
  ink: '#1b2a27', inkDeep: '#10201d', inkSoft: '#3c4f49', inkFaint: '#778271',
  azDeep: '#1c5269', az: '#2c7087', azLight: '#5694a3', azPale: '#a8c8c8',
  maDeep: '#1f5947', ma: '#2e7b60', maLight: '#67a484', maPale: '#bcd8bc',
  ochre: '#a0683f', ochreDeep: '#7b4c2e', ochrePale: '#d5af83',
  gamboge: '#d7ae55', cinnabar: '#ad382b', cinnabarDeep: '#89281e',
  mist: '#f4eedc', gold: '#d8bf7a',
});

export const SONG_VIEW = Object.freeze({ left: -388.89, right: 1388.89, top: 0, bottom: 1000 });
export const SONG_SPEED = 296.296667;
export const SONG_ZFAR = 0.26;

// ---------------------------------------------------------------------------
// 镜头：前段近景 1.2s : 中段巨峰远景 3.6s : 后段近景 1.2s
// ---------------------------------------------------------------------------

function rampIn(l) { return smoothstep(1.2, 1.8, l); }
function rampOut(l) { return 1 - smoothstep(4.2, 4.8, l); }

/** 中段额外前推速度（逻辑 px/s）：基础卷速之上 +100（1.2→1.8s 平滑加速，4.2→4.8s 平滑收速）。 */
export function songExtraSpeed(l) {
  if (l <= 1.2 || l >= 4.8) return 0;
  return 100 * rampIn(l) * rampOut(l);
}

// 固定步长积分表（只依赖代码，不依赖时间）：songExtraSpeed 在 [0, 4.8] 的积分给出中段累计前推。
// 4.8s 处达到峰值（约 300px），之后进入推近段，按「净零回程」平滑退回 0。
const EXTRA_N = 720;
const EXTRA_TABLE = (() => {
  const arr = new Float64Array(EXTRA_N + 1);
  let acc = 0;
  const h = 6 / EXTRA_N;
  for (let i = 0; i < EXTRA_N; i += 1) {
    acc += songExtraSpeed(i * h + h * 0.5) * h;
    arr[i + 1] = acc;
  }
  return arr;
})();
const EXTRA_PEAK_L = 4.8;
const EXTRA_PEAK_I = Math.round((EXTRA_PEAK_L / 6) * EXTRA_N); // 576 → 对应 4.8s
const EXTRA_PEAK = EXTRA_TABLE[EXTRA_PEAK_I];
export const EXTRA_PEAK_OFFSET = EXTRA_PEAK;
export const EXTRA_RETURN_START = EXTRA_PEAK_L;
export const EXTRA_RETURN_END = 6;

/**
 * 累计额外偏移（逻辑 px）。
 * 0–1.2s：0；1.2–4.8s：+100px/s 的中段前推累积（供上坡与巨峰远景多走一段）；
 * 4.8–6.0s：推近段「净零回程」——把累计的 EXTRA_PEAK 平滑退回 0（smoothstep 回程，两端导数为 0）。
 * 结果：extraScroll(0) = extraScroll(6) = 0，进而 local=0 / 6 时 shiftAt(l) === dx(l)。
 */
export function extraScroll(l) {
  if (!(l > 1.2)) return 0;
  if (l >= EXTRA_PEAK_L) {
    if (l >= EXTRA_RETURN_END) return 0;
    return EXTRA_PEAK * (1 - smoothstep(EXTRA_PEAK_L, EXTRA_RETURN_END, l));
  }
  const f = (l / 6) * EXTRA_N;
  const i = Math.min(EXTRA_N - 1, Math.floor(f));
  const u = f - i;
  return EXTRA_TABLE[i] + (EXTRA_TABLE[i + 1] - EXTRA_TABLE[i]) * u;
}

/** 回程段（4.8–6.0s）的额外速度（px/s，负值 = 把中段多走的路还回去）；为 extraScroll 在回程段的导数。 */
export function songExtraReturnSpeed(l) {
  if (!(l > EXTRA_PEAK_L) || !(l < EXTRA_RETURN_END)) return 0;
  const u = (l - EXTRA_PEAK_L) / (EXTRA_RETURN_END - EXTRA_PEAK_L);
  return (-EXTRA_PEAK * 6 * u * (1 - u)) / (EXTRA_RETURN_END - EXTRA_PEAK_L);
}

export function zoomAt(l) {
  const out = smoothstep(1.2, 2.35, l);
  const back = smoothstep(4.25, 5.45, l);
  return 1 - (1 - SONG_ZFAR) * out * (1 - back);
}

/** 世界层总位移：舞台 dx + 累计额外偏移。local 0 / 6 额外偏移为 0 → 世界层偏移 === 舞台 dx。 */
export function shiftAt(l) {
  return SONG_SPEED * (3 - l) + extraScroll(l);
}

// ---------------------------------------------------------------------------
// 山径：世界坐标中的上坡小径（入/出框与近景段均为平路基准 842）
// ---------------------------------------------------------------------------

export const ROAD_FLAT = 842;
// 「S 形高坡」山径：曲线在世界坐标中固定。两端为平缓地带（local 0..~0.75 与 5.9..6 双轮都在 y=842 平路），
// 中段连续爬升 300px 到峰顶（w=610），随后沿推近回程下降，到 w=1205 归零。
// 坡面采用「缓起 — 稳定陡坡 — 缓收」的 S 形坡度曲线（两端导数 0，无折角），
// 于是 elevation 曲线从平路向上形成一个大 S 坡，对称地在右侧落回平路。
export const ROAD_LIFT = 300;
export const ROAD_A = -40;
export const ROAD_B = 610;
export const ROAD_C = 1205;
const ROAD_EASE = 0.16;

/** S 形坡度积分：斜率从 0 平滑升到 s=1/(1-e)、中间恒定、再平滑回 0 的 C1 斜坡，总面积归一为 1。 */
function trapRamp(u, e) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const s = 1 / (1 - e);
  if (u < e) {
    const t = u / e;
    return s * e * 0.5 * (t * t * (3 - 2 * t));
  }
  if (u > 1 - e) return 1 - trapRamp(1 - u, e);
  return s * e * 0.5 + s * (u - e);
}

export function roadLift(w) {
  if (w <= ROAD_A || w >= ROAD_C) return 0;
  if (w < ROAD_B) return ROAD_LIFT * trapRamp((w - ROAD_A) / (ROAD_B - ROAD_A), ROAD_EASE);
  return ROAD_LIFT * (1 - trapRamp((w - ROAD_B) / (ROAD_C - ROAD_B), ROAD_EASE));
}

export function songRoadY(w) {
  return ROAD_FLAT - roadLift(w);
}

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

function rgba(r, g, b, a) { return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; }

function fillSmooth(ctx, pts, fill, alpha) {
  ctx.save();
  if (alpha !== undefined) ctx.globalAlpha *= alpha;
  ctx.beginPath();
  tracePolyline(ctx, pts, true);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function strokePts(ctx, pts, color, width, alpha, close) {
  ctx.save();
  ctx.globalAlpha *= alpha === undefined ? 1 : alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  tracePolyline(ctx, pts, Boolean(close));
  ctx.stroke();
  ctx.restore();
}

function dot(ctx, x, y, r, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.01, r), 0, TAU);
  ctx.fill();
  ctx.restore();
}

function softBlob(ctx, cx, cy, rx, ry, color, alpha, mid) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  const m = mid === undefined ? 0.56 : mid;
  g.addColorStop(0, hexAlpha(color, alpha));
  g.addColorStop(m, hexAlpha(color, alpha * 0.62));
  g.addColorStop(1, hexAlpha(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 宣纸底与颗粒（屏幕层也可调用）
// ---------------------------------------------------------------------------

export function paintSongPaper(ctx, x0, y0, w, h) {
  const g = ctx.createLinearGradient(0, y0, 0, y0 + h);
  g.addColorStop(0, '#f8f1df');
  g.addColorStop(0.38, '#f4ead2');
  g.addColorStop(0.72, '#efe3c6');
  g.addColorStop(1, '#e7d7b5');
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0, w, h);
  // 大块淡暖色晕染
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, w, h);
  ctx.clip();
  const blobs = [
    [-0.1, 0.18, 0.5, 0.34, 255, 247, 226, 0.5],
    [0.78, 0.26, 0.55, 0.4, 250, 238, 212, 0.46],
    [0.35, 0.62, 0.6, 0.3, 232, 216, 180, 0.3],
    [0.9, 0.8, 0.45, 0.35, 214, 192, 150, 0.24],
    [0.1, 0.9, 0.5, 0.3, 208, 188, 150, 0.22],
  ];
  for (const [fx, fy, frx, fry, cr, cg, cb, ca] of blobs) {
    const cx = x0 + fx * w;
    const cy = y0 + fy * h;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(frx * w, fry * h);
    const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    rg.addColorStop(0, 'rgba(' + cr + ',' + cg + ',' + cb + ',' + ca + ')');
    rg.addColorStop(0.6, 'rgba(' + cr + ',' + cg + ',' + cb + ',' + (ca * 0.32).toFixed(3) + ')');
    rg.addColorStop(1, 'rgba(' + cr + ',' + cg + ',' + cb + ',0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 远景：淡墨青绿远岫（视差层，独立缓存）
// ---------------------------------------------------------------------------

export const FAR_EXT = Object.freeze({ x0: -3150, x1: 3950, y0: -1000, y1: 1100, scale: 0.45 });

const FAR_DEFS = [
  { seed: 3101, count: 20, x0: -3100, x1: 3900, h0: 300, h1: 580, w0: 240, w1: 480, baseY: 700, fill: [122, 154, 158], alpha: 0.4, line: 0.2, rough: 26, depth: 120 },
  { seed: 3102, count: 16, x0: -3000, x1: 3800, h0: 430, h1: 760, w0: 240, w1: 440, baseY: 760, fill: [88, 132, 137], alpha: 0.52, line: 0.32, rough: 34, depth: 150 },
  { seed: 3103, count: 14, x0: -3050, x1: 3850, h0: 480, h1: 800, w0: 230, w1: 420, baseY: 810, fill: [62, 112, 114], alpha: 0.66, line: 0.42, rough: 44, depth: 190 },
];

function buildFarRuns(def) {
  const rnd = seededRandom(def.seed);
  const peaks = [];
  for (let i = 0; i < def.count; i += 1) {
    const cx = def.x0 + ((i + 0.5) / def.count) * (def.x1 - def.x0) + (rnd() - 0.5) * ((def.x1 - def.x0) / def.count) * 0.8;
    peaks.push({
      cx,
      h: def.h0 + rnd() * (def.h1 - def.h0),
      w: def.w0 + rnd() * (def.w1 - def.w0),
      p: 1.55 + rnd() * 0.85,
    });
  }
  const seed = def.seed * 17 + 3;
  const runs = [];
  let cur = [];
  for (let x = def.x0 - 300; x <= def.x1 + 300; x += 20) {
    let e = 0;
    for (let i = 0; i < peaks.length; i += 1) {
      const p = peaks[i];
      const u = Math.abs((x - p.cx) / p.w);
      if (u < 1) {
        const v = Math.pow(1 - Math.pow(u, p.p), 0.92) * p.h;
        if (v > e) e = v;
      }
    }
    if (e < 6) {
      if (cur.length > 3) runs.push(cur);
      cur = [];
      continue;
    }
    const n = ((noise1(x * 0.017 + 2.3, seed) - 0.5) * 2 + (noise1(x * 0.05 + 7.9, seed + 9) - 0.5) * 0.8);
    cur.push({ x, y: def.baseY - e - n * def.rough * Math.min(1, e / 90) });
  }
  if (cur.length > 3) runs.push(cur);
  return { ...def, peaks, runs, seed };
}

const FAR_RIDGES = FAR_DEFS.map(buildFarRuns);

function paintFarRidge(ctx, ridge) {
  const [fr, fg, fb] = ridge.fill;
  for (const pts of ridge.runs) {
    let minY = Infinity;
    for (const p of pts) if (p.y < minY) minY = p.y;
    const bottom = ridge.baseY + ridge.depth;
    const grad = ctx.createLinearGradient(0, minY, 0, bottom);
    grad.addColorStop(0, rgba(fr - 14, fg - 16, fb - 14, ridge.alpha));
    grad.addColorStop(0.3, rgba(fr, fg, fb, ridge.alpha * 0.86));
    grad.addColorStop(0.62, rgba(fr + 22, fg + 20, fb + 8, ridge.alpha * 0.5));
    grad.addColorStop(0.86, rgba(226, 222, 195, ridge.alpha * 0.16));
    grad.addColorStop(1, rgba(236, 230, 208, 0));
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, bottom);
    for (let i = 0; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[pts.length - 1].x, bottom);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    // 山脊墨骨与细碎雨点皴
    ctx.strokeStyle = rgba(46, 72, 70, ridge.line);
    ctx.lineWidth = 2.0;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 1) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y); else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();
    // 山脊受光淡边
    ctx.strokeStyle = rgba(250, 246, 230, 0.22);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 1) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y - 2.4); else ctx.lineTo(pts[i].x, pts[i].y - 2.4);
    }
    ctx.stroke();
    // 淡墨皴纹
    const rnd = seededRandom(ridge.seed + Math.floor(pts[0].x));
    ctx.strokeStyle = rgba(36, 62, 64, ridge.line * 0.7);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    const ticks = Math.min(120, Math.floor(pts.length * 0.5));
    for (let k = 0; k < ticks; k += 1) {
      const i = 2 + Math.floor(rnd() * (pts.length - 4));
      const p = pts[i];
      const depth = 8 + rnd() * 34;
      const dx = (rnd() - 0.5) * 16;
      ctx.moveTo(p.x, p.y + 3 + rnd() * 8);
      ctx.lineTo(p.x + dx, p.y + 3 + depth);
    }
    ctx.stroke();
    ctx.restore();
  }
}

/** 远景层：包含淡淡云气带。 */
export function paintFarLayer(ctx) {
  softBlob(ctx, -1500, 660, 1400, 110, SONG.mist, 0.7);
  softBlob(ctx, 1500, 690, 1500, 120, SONG.mist, 0.66);
  for (const ridge of FAR_RIDGES) paintFarRidge(ctx, ridge);
  // 云气横向留白
  const clouds = [
    [-2100, 610, 900, 62, 0.62], [-800, 560, 700, 52, 0.5], [700, 600, 880, 66, 0.55],
    [2050, 610, 880, 60, 0.6], [-1300, 460, 520, 36, 0.34], [1500, 470, 560, 40, 0.36],
  ];
  for (const [x, y, rx, ry, a] of clouds) softBlob(ctx, x, y, rx, ry, SONG.mist, a);
}

// ---------------------------------------------------------------------------
// 主山（顶天立地的巨峰）：山形、青绿层带、雨点皴、墨骨、瀑布
// ---------------------------------------------------------------------------

// 长 S 形山脊：左肩低峰 → 鞍部 → 主峰（w≈610，正对山径顶点）→ 鞍部 → 右肩峰 → 云中余脉，
// 山势在宽景里高低起伏、横向连绵，形成连续的多峰山脊。
export const MASSIF = Object.freeze({
  x0: -1900, x1: 3050, base: 800, height: 2180, bottom: 868,
  peaks: [
    { cx: -1150, w: 640, h: 0.52, p: 2.1 },
    { cx: -520, w: 520, h: 0.36, p: 2.0 },
    { cx: 20, w: 440, h: 0.24, p: 2.0 },
    { cx: 610, w: 640, h: 1.0, p: 2.2 },
    { cx: 1180, w: 440, h: 0.38, p: 2.1 },
    { cx: 1620, w: 560, h: 0.62, p: 2.1 },
    { cx: 2220, w: 560, h: 0.40, p: 2.0 },
    { cx: 2740, w: 440, h: 0.22, p: 2.0 },
    { cx: 600, w: 120, h: 0.96, p: 1.7 },
    { cx: 980, w: 140, h: 0.72, p: 1.6 },
    { cx: 240, w: 120, h: 0.66, p: 1.7 },
    { cx: 1540, w: 110, h: 0.55, p: 1.7 },
    { cx: -1210, w: 130, h: 0.46, p: 1.7 },
  ],
});

export function massifTopY(x) {
  if (x <= MASSIF.x0 - 10 || x >= MASSIF.x1 + 10) return MASSIF.base;
  let e = 0;
  for (let i = 0; i < MASSIF.peaks.length; i += 1) {
    const p = MASSIF.peaks[i];
    const u = Math.abs((x - p.cx) / p.w);
    if (u < 1) {
      const v = Math.pow(1 - Math.pow(u, p.p), 0.82) * p.h;
      if (v > e) e = v;
    }
  }
  if (e <= 0) return MASSIF.base;
  const edge = Math.min(1, e * 2.4);
  const teeth = Math.pow(Math.abs(noise1(x * 0.021 + 4.7, 7711)), 1.4) * 44 * edge;
  const jag = (noise1(x * 0.083 + 1.2, 7712) - 0.5) * 26 * edge + (noise1(x * 0.19 + 3.8, 7713) - 0.5) * 10 * edge;
  return MASSIF.base - MASSIF.height * e - teeth - jag;
}

const BAND_OFFSETS = [0, 5, 14, 28, 47, 74, 108, 152, 208, 278, 362, 464, 588, 736, 920, 1140, 1400, 1700, 2050, 2450, 2900, 3450, 4100];

// 石青 → 石绿 → 赭石的「随海拔设色」：峰顶石青、山腰石绿、山脚赭石入林。
const ELEV_STOPS = [
  [-1750, '#123f5c'], [-1300, '#1a5471'], [-900, '#25687f'], [-550, '#34808c'],
  [-250, '#46938e'], [0, '#549d85'], [250, '#5b9c79'], [480, '#5a936e'],
  [640, '#70966f'], [720, '#929e72'], [790, '#b5ab7e'], [850, '#c6b488'], [960, '#d0bc92'],
];

function mixHex(a, b, t) {
  const pa = parseHexRgb(a);
  const pb = parseHexRgb(b);
  const k = clamp(t, 0, 1);
  return '#' + [0, 1, 2].map((i) => Math.round(pa[i] + (pb[i] - pa[i]) * k).toString(16).padStart(2, '0')).join('');
}

function parseHexRgb(s) {
  let h = s.charAt(0) === '#' ? s.slice(1) : s;
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function elevColor(y) {
  if (y <= ELEV_STOPS[0][0]) return ELEV_STOPS[0][1];
  for (let i = 0; i < ELEV_STOPS.length - 1; i += 1) {
    const a = ELEV_STOPS[i];
    const b = ELEV_STOPS[i + 1];
    if (y <= b[0]) return mixHex(a[1], b[1], (y - a[0]) / (b[0] - a[0]));
  }
  return ELEV_STOPS[ELEV_STOPS.length - 1][1];
}

function bandRuns(off0, off1) {
  const runs = [];
  let cur = null;
  for (let x = MASSIF.x0; x <= MASSIF.x1; x += 5) {
    const top = massifTopY(x);
    const y0 = top + off0;
    if (y0 >= MASSIF.bottom - 1 || top >= MASSIF.bottom) {
      if (cur) { runs.push(cur); cur = null; }
      continue;
    }
    const y1 = Math.min(MASSIF.bottom, top + off1);
    if (!cur) cur = [];
    cur.push({ x, y0, y1 });
  }
  if (cur) runs.push(cur);
  return runs;
}

function paintMassifBands(ctx) {
  for (let b = 0; b < BAND_OFFSETS.length - 1; b += 1) {
    const runs = bandRuns(BAND_OFFSETS[b], BAND_OFFSETS[b + 1]);
    if (!runs.length) break;
    const parity = b % 2 === 0;
    for (const run of runs) {
      const xa = run[0].x;
      const xb = run[run.length - 1].x;
      const mid = run[Math.floor(run.length / 2)];
      const colAt = (p) => {
        const ym = (p.y0 + p.y1) / 2;
        const c = elevColor(ym);
        return parity ? mixHex(c, '#f4ead0', 0.055) : mixHex(c, '#10313c', 0.05);
      };
      const g = ctx.createLinearGradient(xa, 0, xb, 0);
      g.addColorStop(0, colAt(run[0]));
      g.addColorStop(0.25, colAt(run[Math.floor(run.length * 0.25)]));
      g.addColorStop(0.5, colAt(mid));
      g.addColorStop(0.75, colAt(run[Math.floor(run.length * 0.75)]));
      g.addColorStop(1, colAt(run[run.length - 1]));
      ctx.beginPath();
      ctx.moveTo(run[0].x, run[0].y0);
      for (let i = 1; i < run.length; i += 1) ctx.lineTo(run[i].x, run[i].y0);
      for (let i = run.length - 1; i >= 0; i -= 1) ctx.lineTo(run[i].x, run[i].y1);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
    }
  }
}

function paintMassifShade(ctx) {
  // 整座山的剪影裁剪：横向受光（左侧暖亮、右侧冷暗）
  ctx.save();
  ctx.beginPath();
  let started = false;
  for (let x = MASSIF.x0; x <= MASSIF.x1; x += 5) {
    const y = massifTopY(x);
    if (y >= MASSIF.bottom) continue;
    if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
  }
  if (started) {
    ctx.lineTo(MASSIF.x1, MASSIF.bottom);
    ctx.lineTo(MASSIF.x0, MASSIF.bottom);
    ctx.closePath();
    ctx.clip();
    let g = ctx.createLinearGradient(MASSIF.x0, 0, MASSIF.x1, 0);
    g.addColorStop(0, 'rgba(255,244,218,0.30)');
    g.addColorStop(0.22, 'rgba(255,244,218,0.07)');
    g.addColorStop(0.55, 'rgba(13,40,52,0.03)');
    g.addColorStop(0.82, 'rgba(10,36,48,0.20)');
    g.addColorStop(1, 'rgba(8,30,42,0.36)');
    ctx.fillStyle = g;
    ctx.fillRect(MASSIF.x0, -1700, MASSIF.x1 - MASSIF.x0, 2600);
    let g2 = ctx.createLinearGradient(0, -1600, 0, MASSIF.bottom);
    g2.addColorStop(0, 'rgba(255,250,236,0.20)');
    g2.addColorStop(0.2, 'rgba(255,250,236,0.02)');
    g2.addColorStop(0.62, 'rgba(250,244,228,0.02)');
    g2.addColorStop(0.86, 'rgba(246,238,216,0.30)');
    g2.addColorStop(1, 'rgba(244,236,212,0.62)');
    ctx.fillStyle = g2;
    ctx.fillRect(MASSIF.x0, -1700, MASSIF.x1 - MASSIF.x0, 2600);
    ctx.restore();
  } else {
    ctx.restore();
  }
}

function paintMassifOutlines(ctx) {
  const offs = [0, 5, 14, 28, 47, 74, 108, 152, 208, 278, 362, 464];
  const alphas = [0.96, 0.58, 0.46, 0.4, 0.34, 0.28, 0.23, 0.19, 0.15, 0.12, 0.1, 0.08];
  const widths = [8.4, 3.6, 3.2, 2.8, 2.5, 2.2, 2.0, 1.8, 1.6, 1.5, 1.4, 1.3];
  for (let k = 0; k < offs.length; k += 1) {
    const off = offs[k];
    ctx.save();
    ctx.strokeStyle = hexAlpha(k === 0 ? SONG.inkDeep : SONG.inkSoft, alphas[k]);
    ctx.lineWidth = widths[k];
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    let pen = false;
    for (let x = MASSIF.x0; x <= MASSIF.x1; x += 6) {
      const y = massifTopY(x) + off;
      if (y >= MASSIF.bottom - 2) { pen = false; continue; }
      if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }
  // 山脊高光细线（赭金勾边）
  ctx.save();
  ctx.strokeStyle = hexAlpha('#f0dfa9', 0.55);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  let pen = false;
  for (let x = MASSIF.x0; x <= MASSIF.x1; x += 6) {
    const y = massifTopY(x);
    if (y >= MASSIF.bottom - 6) { pen = false; continue; }
    if (!pen) { ctx.moveTo(x, y - 2.2); pen = true; } else ctx.lineTo(x, y - 2.2);
  }
  ctx.stroke();
  ctx.restore();
}

function paintMassifTexture(ctx) {
  // 雨点皴：三档浓淡的短促落笔，越近山脊越密
  const groups = [
    { a: 0.20, w: 1.5, len: 3.6 },
    { a: 0.32, w: 1.9, len: 5.4 },
    { a: 0.44, w: 2.3, len: 7.4 },
  ];
  for (let g = 0; g < groups.length; g += 1) {
    const grp = groups[g];
    ctx.save();
    ctx.strokeStyle = hexAlpha(SONG.inkDeep, grp.a);
    ctx.lineWidth = grp.w;
    ctx.lineCap = 'round';
    ctx.beginPath();
    let col = 0;
    for (let x = MASSIF.x0 + 4; x < MASSIF.x1 - 4; x += 6.5, col += 1) {
      const top = massifTopY(x);
      if (top > MASSIF.bottom - 20) continue;
      const span = Math.min(1500, MASSIF.bottom - 4 - top);
      const rnd = seededRandom(9200 + g * 977 + col * 31);
      const count = Math.min(22, Math.max(1, Math.floor(span / 38)));
      const s = (massifTopY(x + 8) - massifTopY(x - 8)) / 16;
      for (let k = 0; k < count; k += 1) {
        const depth = 5 + (0.35 * Math.pow(rnd(), 1.7) + 0.65 * rnd()) * span;
        const y = top + depth;
        const len = grp.len * (0.6 + rnd() * 0.95);
        const dx = -s * 0.5 + (rnd() - 0.5) * 0.55;
        const dl = Math.hypot(dx, 1);
        const px = x + (rnd() - 0.5) * 5.5;
        ctx.moveTo(px, y);
        ctx.lineTo(px + (dx / dl) * len, y + len / dl);
      }
    }
    ctx.stroke();
    ctx.restore();
  }
  // 长披麻/裂痕：顺山势而下的墨骨线
  const rnd = seededRandom(9350);
  for (let k = 0; k < 30; k += 1) {
    const x0 = -230 + rnd() * 1970;
    const top = massifTopY(x0);
    if (top > 430) continue;
    let x = x0;
    let y = top + 26 + rnd() * 150;
    const pts = [{ x, y }];
    const maxDepth = 180 + rnd() * 820;
    const drift = (rnd() - 0.5) * 0.7;
    for (let d = 0; d < maxDepth; d += 22) {
      const s = (massifTopY(x + 8) - massifTopY(x - 8)) / 16;
      x += drift * 13 - s * 7 + (rnd() - 0.5) * 9;
      y += 20;
      if (y > MASSIF.bottom - 12) break;
      pts.push({ x, y });
    }
    if (pts.length > 3) {
      strokeInk(ctx, pts, {
        seed: 9400 + k, width: 1.8 + rnd() * 1.7, color: SONG.inkSoft,
        alpha: 0.24 + rnd() * 0.18, jitter: 1.7, pressure: 0.32, taperIn: 0.08, taperOut: 0.4,
      });
    }
  }
}

// 斧劈大皴、亮面披麻与苔点：让近景里的山体也有厚重的笔骨
function paintMassifCrags(ctx) {
  const rnd = seededRandom(9521);
  for (let k = 0; k < 30; k += 1) {
    const x0 = -220 + rnd() * 1960;
    const top = massifTopY(x0);
    if (top > 650) continue;
    let x = x0;
    let y = top + 8 + rnd() * 40;
    const pts = [{ x, y }];
    const len = 260 + rnd() * 1350;
    const drift = (rnd() - 0.5) * 0.8;
    for (let d = 0; d < len; d += 20) {
      const s = (massifTopY(x + 10) - massifTopY(x - 10)) / 20;
      x += drift * 14 - s * 8 + (rnd() - 0.5) * 7;
      y += 18;
      if (y > 858) break;
      pts.push({ x, y });
    }
    if (pts.length > 3) {
      const baseY = pts[0].y;
      strokeInk(ctx, pts, {
        seed: 9600 + k, width: 8 + rnd() * 15, color: mixHex(elevColor(baseY + 220), '#0c2b39', 0.6),
        alpha: 0.13 + rnd() * 0.14, jitter: 2.6, pressure: 0.3, taperIn: 0.14, taperOut: 0.5,
      });
    }
  }
  // 亮面披麻
  for (let k = 0; k < 18; k += 1) {
    const x0 = -180 + rnd() * 1880;
    const top = massifTopY(x0);
    if (top > 520) continue;
    let x = x0;
    let y = top + 30 + rnd() * 110;
    const pts = [{ x, y }];
    const len = 120 + rnd() * 700;
    for (let d = 0; d < len; d += 18) {
      const s = (massifTopY(x + 10) - massifTopY(x - 10)) / 20;
      x += (rnd() - 0.5) * 6 - s * 4;
      y += 16;
      if (y > 850) break;
      pts.push({ x, y });
    }
    if (pts.length > 3) {
      strokeInk(ctx, pts, {
        seed: 9750 + k, width: 3 + rnd() * 4.5, color: '#b9d4cc', alpha: 0.18 + rnd() * 0.14,
        jitter: 1.5, pressure: 0.4, taperIn: 0.3, taperOut: 0.45,
      });
    }
  }
  // 苔点
  ctx.save();
  for (let k = 0; k < 460; k += 1) {
    const x = -240 + rnd() * 1960;
    const top = massifTopY(x);
    if (top > 790) continue;
    const y = top + 5 + rnd() * Math.min(820, 822 - top);
    const s = 1.3 + rnd() * 3.2;
    ctx.fillStyle = hexAlpha(rnd() > 0.35 ? '#1c4437' : '#2f5b4a', 0.28 + rnd() * 0.34);
    ctx.beginPath();
    ctx.ellipse(x + (rnd() - 0.5) * 8, y, s * 1.45, s, rnd(), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// ---- 瀑布：自山腰豁口垂落，落入青碧水潭 ----

export const FALL = Object.freeze({ topX: 706, yEnd: 186, poolX: 772, poolY: 206 });

export function waterfallCenter(y) {
  const t = clamp((y - (massifTopY(FALL.topX) + 22)) / (FALL.yEnd - massifTopY(FALL.topX) - 22), 0, 1);
  return FALL.topX + 10 + 16 * t + Math.sin(t * 7.2) * 7;
}

export function waterfallHalfWidth(y) {
  const y0 = massifTopY(FALL.topX) + 22;
  const t = clamp((y - y0) / (FALL.yEnd - y0), 0, 1);
  return 3.5 + 15 * Math.pow(t, 1.25);
}

function paintWaterfall(ctx) {
  const y0 = massifTopY(FALL.topX) + 22;
  const y1 = FALL.yEnd;
  // 山壁暗槽
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(waterfallCenter(y0) - 8, y0 - 4);
  for (let y = y0; y <= y1 + 18; y += 18) ctx.lineTo(waterfallCenter(y) - waterfallHalfWidth(y) - 14, y);
  ctx.lineTo(waterfallCenter(y1) + 28, y1 + 20);
  for (let y = y1; y >= y0 - 4; y -= 18) ctx.lineTo(waterfallCenter(y) + waterfallHalfWidth(y) + 18, y);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, y0, 0, y1 + 20);
  g.addColorStop(0, 'rgba(14,40,48,0.82)');
  g.addColorStop(0.5, 'rgba(19,52,58,0.72)');
  g.addColorStop(1, 'rgba(26,66,64,0.5)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  // 水帘：多层白线交叠
  const rnd = seededRandom(7811);
  ctx.save();
  ctx.lineCap = 'round';
  // 柔和水雾底
  ctx.beginPath();
  ctx.moveTo(waterfallCenter(y0) - 4, y0);
  for (let y = y0; y <= y1; y += 16) ctx.lineTo(waterfallCenter(y) - waterfallHalfWidth(y), y);
  for (let y = y1; y >= y0; y -= 16) ctx.lineTo(waterfallCenter(y) + waterfallHalfWidth(y), y);
  ctx.closePath();
  ctx.fillStyle = 'rgba(238,246,238,0.42)';
  ctx.fill();
  for (let i = 0; i < 26; i += 1) {
    const off = rnd() * 2 - 1;
    const ya = y0 + rnd() * 70;
    const yb = y1 - rnd() * 150;
    const pts = [];
    const ww = 0.7 + rnd() * 2.1;
    for (let y = ya; y <= yb; y += 22) {
      const hw = waterfallHalfWidth(y) * 0.82;
      const wav = Math.sin(y * 0.045 + i * 1.7) * Math.min(2.6, hw * 0.2);
      pts.push({ x: waterfallCenter(y) + off * hw + wav, y });
    }
    if (pts.length > 2) {
      ctx.strokeStyle = i % 4 === 0 ? 'rgba(250,252,244,0.92)' : 'rgba(225,239,234,' + (0.45 + rnd() * 0.35).toFixed(2) + ')';
      ctx.lineWidth = ww;
      ctx.beginPath();
      tracePolyline(ctx, pts, false);
      ctx.stroke();
    }
  }
  ctx.restore();
  // 落水口氤氲
  softBlob(ctx, waterfallCenter(y1) + 6, y1 + 12, 64, 26, SONG.mist, 0.85);
  softBlob(ctx, waterfallCenter(y0) + 2, y0 + 6, 26, 16, SONG.mist, 0.6);
  // 水潭：不规则青碧小潭，岸边点几块湿石
  const poolPts = [
    { x: 748, y: 203 }, { x: 768, y: 196 }, { x: 790, y: 199 }, { x: 812, y: 195 },
    { x: 834, y: 202 }, { x: 848, y: 212 }, { x: 834, y: 222 }, { x: 806, y: 226 },
    { x: 778, y: 223 }, { x: 757, y: 214 },
  ];
  const poolPath = sampleCatmullRom(poolPts, 6, true);
  ctx.save();
  ctx.beginPath();
  tracePolyline(ctx, poolPath, true);
  const pg = ctx.createLinearGradient(0, FALL.poolY - 14, 0, FALL.poolY + 30);
  pg.addColorStop(0, 'rgba(150,198,194,0.8)');
  pg.addColorStop(1, 'rgba(205,228,216,0.22)');
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.strokeStyle = hexAlpha(SONG.inkSoft, 0.5);
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();
  for (let i = 0; i < 3; i += 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(252,252,244,' + (0.68 - i * 0.14) + ')';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.ellipse(FALL.poolX + 14 + i * 10, FALL.poolY + 9 + i * 4, 16 + i * 9, 3.6 + i * 1.8, -0.08, 0.15, Math.PI * 1.15);
    ctx.stroke();
    ctx.restore();
  }
  drawRock(ctx, 742, 212, 9, 7908);
  drawRock(ctx, 852, 214, 11, 7909);
  drawRock(ctx, 790, 229, 7, 7910);
}

function paintMassifMist(ctx) {
  const blobs = [
    [-20, 10, 420, 62, 0.5], [860, 30, 500, 74, 0.55], [520, 320, 520, 58, 0.42],
    [-170, 350, 320, 50, 0.38], [1270, 250, 330, 52, 0.4], [620, 560, 620, 72, 0.44],
    [1480, 540, 380, 60, 0.42], [-240, 650, 300, 52, 0.34], [520, 720, 900, 74, 0.5],
  ];
  for (const [x, y, rx, ry, a] of blobs) softBlob(ctx, x, y, rx, ry, SONG.mist, a);
}

// ---------------------------------------------------------------------------
// 次峰（左坡 / 右坡）：青绿色带较浅，作主山之呼应
// ---------------------------------------------------------------------------

const HILLS = [
  {
    seed: 3210, baseY: 800, xa: -2900, xb: -250, step: 14,
    peaks: [
      { cx: -1080, w: 430, h: 545, p: 1.95 }, { cx: -1620, w: 400, h: 450, p: 2.0 },
      { cx: -1280, w: 150, h: 690, p: 1.65 }, { cx: -860, w: 130, h: 430, p: 1.6 },
      { cx: -560, w: 300, h: 270, p: 1.85 }, { cx: -2250, w: 470, h: 490, p: 1.85 },
      { cx: -1980, w: 150, h: 560, p: 1.7 }, { cx: -2800, w: 420, h: 360, p: 1.8 },
    ],
    colors: ['#3c7e89', '#4c9287', '#5a9d80', '#74a47b', '#93ac80', '#b6b286', '#d0bf96', '#ddcaa4'],
    offs: [0, 22, 54, 100, 162, 246, 356, 500, 700],
  },
  {
    seed: 3211, baseY: 800, xa: 1720, xb: 3700, step: 14,
    peaks: [
      { cx: 2280, w: 470, h: 520, p: 1.95 }, { cx: 2950, w: 470, h: 590, p: 1.9 },
      { cx: 2520, w: 150, h: 640, p: 1.65 }, { cx: 3160, w: 140, h: 720, p: 1.7 },
      { cx: 1800, w: 280, h: 235, p: 1.8 }, { cx: 3420, w: 430, h: 420, p: 1.8 },
    ],
    colors: ['#3c7e89', '#4c9287', '#5a9d80', '#74a47b', '#93ac80', '#b6b286', '#d0bf96', '#ddcaa4'],
    offs: [0, 22, 54, 100, 162, 246, 356, 500, 700],
  },
];

function hillRuns(def) {
  const runs = [];
  let cur = null;
  for (let x = def.xa; x <= def.xb; x += def.step) {
    let e = 0;
    for (const p of def.peaks) {
      const u = Math.abs((x - p.cx) / p.w);
      if (u < 1) { const v = Math.pow(1 - Math.pow(u, p.p), 0.85) * p.h; if (v > e) e = v; }
    }
    if (e < 4) { if (cur) { runs.push(cur); cur = null; } continue; }
    const n = (noise1(x * 0.031 + 1.1, def.seed) - 0.5) * 2 + (noise1(x * 0.09 + 4.4, def.seed + 5) - 0.5) * 0.8;
    const top = def.baseY - e - n * 22 * Math.min(1, e / 60);
    if (!cur) cur = [];
    cur.push({ x, top });
  }
  if (cur) runs.push(cur);
  return runs;
}

function paintHill(ctx, def) {
  const runs = hillRuns(def);
  for (const run of runs) {
    const xa = run[0].x;
    const xb = run[run.length - 1].x;
    for (let b = 0; b < def.offs.length - 1; b += 1) {
      // 该带在哪些连续区间露出
      let seg = null;
      for (let i = 0; i < run.length; i += 1) {
        const p = run[i];
        if (p.top + def.offs[b] >= def.baseY + 40) {
          if (seg && seg.length > 1) paintBandSeg(ctx, seg, def.offs[b], def.offs[b + 1], def.colors[b], xa, xb);
          seg = null;
          continue;
        }
        if (!seg) seg = [];
        seg.push(p);
      }
      if (seg && seg.length > 1) paintBandSeg(ctx, seg, def.offs[b], def.offs[b + 1], def.colors[b], xa, xb);
    }
    // 山脊墨线
    ctx.save();
    ctx.strokeStyle = hexAlpha(SONG.inkDeep, 0.8);
    ctx.lineWidth = 4.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < run.length; i += 1) {
      if (i === 0) ctx.moveTo(run[i].x, run[i].top); else ctx.lineTo(run[i].x, run[i].top);
    }
    ctx.stroke();
    ctx.restore();
    // 雨点小皴
    const rnd = seededRandom(def.seed + 57 + Math.floor(xa));
    ctx.save();
    ctx.strokeStyle = hexAlpha(SONG.inkSoft, 0.44);
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 2; i < run.length - 2; i += 1) {
      if (rnd() > 0.62) continue;
      const p = run[i];
      const span = Math.min(240, def.baseY - p.top);
      if (span < 30) continue;
      for (let k = 0; k < 3; k += 1) {
        const d = 6 + rnd() * span;
        const px = p.x + (rnd() - 0.5) * 10;
        ctx.moveTo(px, p.top + d);
        ctx.lineTo(px + (rnd() - 0.5) * 6, p.top + d + 4 + rnd() * 6);
      }
    }
    ctx.stroke();
    ctx.restore();
  }
}

function paintBandSeg(ctx, seg, off0, off1, color, xa, xb) {
  // 次峰同样随海拔设色，但整体偏淡偏暖，退到主山之后
  const mid = seg[Math.floor(seg.length / 2)];
  const ym = mid.top + (off0 + off1) / 2 - 80;
  const base = mixHex(elevColor(ym), '#f3ead2', 0.3);
  const hi = mixHex(base, '#fbf3dd', 0.24);
  const lo = mixHex(base, '#14343c', 0.22);
  const g = ctx.createLinearGradient(xa, 0, xb, 0);
  g.addColorStop(0, hi); g.addColorStop(0.34, base); g.addColorStop(0.7, base); g.addColorStop(1, lo);
  ctx.beginPath();
  ctx.moveTo(seg[0].x, seg[0].top + off0);
  for (let i = 1; i < seg.length; i += 1) ctx.lineTo(seg[i].x, seg[i].top + off0);
  for (let i = seg.length - 1; i >= 0; i -= 1) ctx.lineTo(seg[i].x, Math.min(850, seg[i].top + off1));
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
}

function paintHills(ctx) {
  // 淡云托底
  softBlob(ctx, -1000, 690, 900, 110, SONG.mist, 0.5);
  softBlob(ctx, 2550, 700, 900, 110, SONG.mist, 0.5);
  for (const def of HILLS) paintHill(ctx, def);
}

// ---------------------------------------------------------------------------
// 林木：山脚小树丛与山腰松
// ---------------------------------------------------------------------------

function drawTreeBlob(ctx, x, baseY, h, seed, tint, alpha) {
  const rnd = seededRandom(seed);
  const lean = (rnd() - 0.5) * h * 0.2;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = hexAlpha(SONG.inkDeep, 0.72);
  ctx.lineWidth = Math.max(1.3, h * 0.04);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(x + lean * 0.3, baseY - h * 0.45, x + lean, baseY - h * 0.8);
  ctx.stroke();
  const clumps = 3 + Math.floor(rnd() * 3);
  for (let c = 0; c < clumps; c += 1) {
    const u = clumps > 1 ? c / (clumps - 1) : 0.5;
    const cy = baseY - h * (0.36 + 0.58 * u) + (rnd() - 0.5) * h * 0.06;
    const cx = x + lean * (0.3 + 0.7 * u) + (rnd() - 0.5) * h * 0.18;
    const rx = h * (0.16 + rnd() * 0.1) * (1 - c * 0.07);
    const ry = h * (0.085 + rnd() * 0.045);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, (rnd() - 0.5) * 0.25, 0, TAU);
    ctx.fillStyle = hexAlpha(tint, 0.82);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx - rx * 0.2, cy - ry * 0.42, rx * 0.55, ry * 0.36, 0, 0, TAU);
    ctx.fillStyle = hexAlpha('#b3cdab', 0.28);
    ctx.fill();
    ctx.fillStyle = hexAlpha(SONG.inkDeep, 0.4);
    for (let k = 0; k < 6; k += 1) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd()) * 0.8;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * rx * rr, cy + Math.sin(a) * ry * rr, Math.max(0.8, h * 0.013), Math.max(0.8, h * 0.011), 0, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

const FOREST_TINTS = ['#2d6a5a', '#2f6f6a', '#3b776d', '#295e53', '#437a68', '#2b6470'];

// 远峰（左右次峰）上零散的树
function paintHillTrees(ctx) {
  const hillTrees = [
    { seed: 4130, def: HILLS[0], count: 46, yOff: 4, h0: 36, h1: 72, alpha: 0.72 },
    { seed: 4131, def: HILLS[1], count: 40, yOff: 4, h0: 36, h1: 72, alpha: 0.7 },
  ];
  for (const ht of hillTrees) {
    const rnd = seededRandom(ht.seed);
    const runs = hillRuns(ht.def);
    const all = runs.flat();
    for (let i = 0; i < ht.count; i += 1) {
      const p = all[Math.floor(rnd() * all.length)];
      if (!p) continue;
      const h = ht.h0 + rnd() * (ht.h1 - ht.h0);
      const tint = FOREST_TINTS[Math.floor(rnd() * FOREST_TINTS.length)];
      drawTreeBlob(ctx, p.x + (rnd() - 0.5) * 16, p.top + ht.yOff + h * 18 / 100, h + 18, Math.floor(rnd() * 99999) + 7, tint, ht.alpha);
    }
  }
}

// S 形坡面上的树丛：按「距路面的深度」贴坡生长，越深越小越淡，让山体有林泉层次
function paintSlopeForest(ctx) {
  const passes = [
    { seed: 4110, count: 40, h0: 42, h1: 70, dMin: 220, dMax: 650, alpha: 0.5 },
    { seed: 4111, count: 30, h0: 44, h1: 72, dMin: 100, dMax: 320, alpha: 0.7 },
  ];
  for (const ps of passes) {
    const rnd = seededRandom(ps.seed);
    for (let i = 0; i < ps.count; i += 1) {
      const x = -520 + rnd() * 2100;
      const h = ps.h0 + rnd() * (ps.h1 - ps.h0);
      const depth = Math.max(h + 26, ps.dMin + rnd() * (ps.dMax - ps.dMin));
      const by = songRoadY(x) + depth;
      if (by > 1450) continue;
      const tint = FOREST_TINTS[Math.floor(rnd() * FOREST_TINTS.length)];
      drawTreeBlob(ctx, x, by, h, Math.floor(rnd() * 99999) + 3, tint, ps.alpha);
    }
  }
  // 山腰石隙小松（细笔攒针）
  const midPines = [
    { x: 74, d: 150, h: 140, seed: 4521, hue: 'blue', lean: 0.25, firstSide: 1 },
    { x: 392, d: 250, h: 155, seed: 4523, hue: 'green', lean: 0.22, firstSide: 1 },
    { x: 596, d: 360, h: 165, seed: 4524, hue: 'blue', lean: -0.2, firstSide: -1 },
    { x: 1016, d: 230, h: 170, seed: 4527, hue: 'green', lean: 0.22, firstSide: 1 },
    { x: 1262, d: 130, h: 150, seed: 4529, hue: 'blue', lean: 0.2, firstSide: 1 },
    { x: -210, d: 120, h: 140, seed: 4530, hue: 'green', lean: -0.2, firstSide: -1 },
  ];
  for (const p of midPines) {
    drawDetailedPine(ctx, p.x, songRoadY(p.x) + p.d, p.h, p.seed, p);
  }
}

// 路后（上坡一侧）的松树：画在路带之前，让山径两侧松荫夹道
const BACK_PINES = [
  { x: -230, h: 160, seed: 4609, hue: 'green', lean: -0.18, firstSide: -1 },
  { x: 140, h: 185, seed: 4611, hue: 'blue', lean: 0.2, firstSide: 1 },
  { x: 360, h: 215, seed: 4613, hue: 'warm', lean: 0.18, firstSide: 1 },
  { x: 936, h: 225, seed: 4619, hue: 'green', lean: -0.22, firstSide: -1 },
  { x: 1092, h: 180, seed: 4621, hue: 'blue', lean: -0.2, firstSide: -1 },
  { x: 1350, h: 170, seed: 4624, hue: 'green', lean: 0.2, firstSide: 1 },
];
function paintBackPines(ctx) {
  for (const p of BACK_PINES) drawDetailedPine(ctx, p.x, songRoadY(p.x) - 2, p.h, p.seed, p);
}

// ---- 前景大松（千笔攒针） ----

function drawPinePad(ctx, cx, cy, rx, ry, rnd, dark, mid, light) {
  ctx.save();
  const N = 16;
  const out = [];
  for (let i = 0; i < N; i += 1) {
    const a = (i / N) * TAU;
    const k = 0.8 + rnd() * 0.32;
    out.push({ x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * k });
  }
  ctx.beginPath();
  tracePolyline(ctx, out, true);
  const g = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
  g.addColorStop(0, hexAlpha(mid, 0.78));
  g.addColorStop(1, hexAlpha(dark, 0.9));
  ctx.fillStyle = g;
  ctx.fill();
  // 攒针：一簇一簇半圆扇形
  const fans = 6 + Math.floor(rnd() * 3);
  for (let f = 0; f < fans; f += 1) {
    const fx = cx + (f / (fans - 1) - 0.5) * rx * 1.55 + (rnd() - 0.5) * rx * 0.12;
    const fy = cy - ry * 0.12 - rnd() * ry * 0.4;
    const R = rx * (0.3 + rnd() * 0.26);
    const baseA = -Math.PI * 0.5 + (f / (fans - 1) - 0.5) * 0.9;
    ctx.strokeStyle = hexAlpha(f % 3 === 0 ? light : mid, f % 3 === 0 ? 0.72 : 0.88);
    ctx.lineWidth = Math.max(1.05, rx * 0.019);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 11; k += 1) {
      const a = baseA + ((k - 5) / 10) * 2.05 + (rnd() - 0.5) * 0.12;
      const rr = R * (0.7 + rnd() * 0.42);
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(a) * rr, fy + Math.sin(a) * rr * 0.86);
    }
    ctx.stroke();
  }
  // 高光针
  ctx.strokeStyle = hexAlpha(light, 0.5);
  ctx.lineWidth = Math.max(1.0, rx * 0.014);
  ctx.beginPath();
  for (let k = 0; k < 14; k += 1) {
    const px = cx + (rnd() - 0.5) * rx * 1.5;
    const py = cy - ry * (0.05 + rnd() * 0.55);
    const a = -Math.PI * 0.5 + (rnd() - 0.5) * 1.6;
    const rr = rx * (0.16 + rnd() * 0.22);
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr);
  }
  ctx.stroke();
  ctx.restore();
}

const PINE_INKS = {
  green: { dark: '#1c4a41', mid: '#2b6653', light: '#96bd9b' },
  blue: { dark: '#1b4658', mid: '#2a6170', light: '#8fb6b4' },
  warm: { dark: '#314d3c', mid: '#416b4e', light: '#a8bf92' },
};

function drawDetailedPine(ctx, x, baseY, h, seed, opts = {}) {
  const rnd = seededRandom(seed);
  const lean = (opts.lean !== undefined ? opts.lean : (rnd() - 0.5) * 0.9) * h * 0.14;
  const inks = PINE_INKS[opts.hue || 'green'];
  ctx.save();
  // 树根土石与淡影
  softBlob(ctx, x, baseY + 4, h * 0.28, h * 0.035, SONG.inkDeep, 0.22);
  // 主干
  const trunkPts = [];
  for (let i = 0; i <= 9; i += 1) {
    const t = i / 9;
    const px = x + lean * Math.pow(t, 1.25) + Math.sin(t * 5.2 + seed * 0.01) * h * 0.014;
    const py = baseY - t * h * 0.9;
    trunkPts.push({ x: px, y: py });
  }
  strokeInk(ctx, trunkPts, {
    seed: seed + 1, width: h * 0.038, color: '#263c34', alpha: 0.93, jitter: 1.5,
    pressure: 0.24, taperIn: 0.01, taperOut: 0.22, minWidth: 0.28,
  });
  // 树皮鳞纹
  ctx.strokeStyle = hexAlpha(SONG.inkDeep, 0.5);
  ctx.lineWidth = Math.max(1.2, h * 0.006);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 9; i += 1) {
    const t = 0.08 + i * 0.09;
    const idx = Math.min(9, Math.round(t * 9));
    const p = trunkPts[idx];
    const r = h * 0.015 * (1 - t * 0.55);
    ctx.moveTo(p.x - r, p.y - r * 0.4);
    ctx.quadraticCurveTo(p.x, p.y + r * 0.9, p.x + r, p.y + r * 0.3);
  }
  ctx.stroke();
  // 枝与松针团
  const tiers = 6 + Math.floor(rnd() * 2);
  const firstSide = opts.firstSide || (rnd() > 0.5 ? 1 : -1);
  for (let t = 0; t < tiers; t += 1) {
    const frac = 0.3 + (t / (tiers - 1)) * 0.62;
    const idx = Math.min(9, Math.round(frac * 9));
    const p = trunkPts[idx];
    const side = t % 2 === 0 ? firstSide : -firstSide;
    const rem = 1 - frac;
    const len = h * (0.1 + rem * 0.56) * (0.72 + rnd() * 0.5);
    const end = { x: p.x + side * len, y: p.y + h * (0.02 + rnd() * 0.045) - h * 0.02 };
    const mid = { x: p.x + side * len * 0.45, y: p.y - h * 0.015 };
    const pts = [p, mid, { x: end.x - side * len * 0.18, y: end.y + h * 0.012 }, end];
    const curve = sampleCatmullRom(pts, 6, false);
    strokeInk(ctx, curve, {
      seed: seed + 20 + t, width: Math.max(1.7, h * 0.014 * (0.55 + rem)), color: '#2a4037',
      alpha: 0.9, jitter: 0.9, taperIn: 0.15, taperOut: 0.25, minWidth: 0.24,
    });
    drawPinePad(ctx, end.x + side * len * 0.06, end.y - h * 0.014, h * (0.105 + rnd() * 0.05), h * (0.03 + rnd() * 0.015), rnd, inks.dark, inks.mid, inks.light);
    if (rnd() > 0.4) {
      drawPinePad(ctx, mid.x + side * len * 0.08, mid.y - h * 0.006, h * (0.075 + rnd() * 0.035), h * (0.024 + rnd() * 0.012), rnd, inks.dark, inks.mid, inks.light);
    }
  }
  const topP = trunkPts[9];
  drawPinePad(ctx, topP.x + lean * 0.1, topP.y - h * 0.022, h * 0.115, h * 0.04, rnd, inks.dark, inks.mid, inks.light);
  drawPinePad(ctx, topP.x - h * 0.083, topP.y + h * 0.03, h * 0.083, h * 0.03, rnd, inks.dark, inks.mid, inks.light);
  drawPinePad(ctx, topP.x + h * 0.09, topP.y + h * 0.028, h * 0.078, h * 0.028, rnd, inks.dark, inks.mid, inks.light);
  ctx.restore();
}

// 山腰石隙里的小松（依山势而生的寥寥几株）
const LEDGE_PINES = [
  { x: 300, h: 72, hue: 'green', seed: 4841, dy: 9 },
  { x: 1180, h: 86, hue: 'blue', seed: 4842, dy: 10 },
  { x: 1310, h: 64, hue: 'green', seed: 4843, dy: 10 },
  { x: 76, h: 58, hue: 'blue', seed: 4844, dy: 8 },
  { x: 1520, h: 70, hue: 'green', seed: 4845, dy: 9 },
  { x: 1622, h: 82, hue: 'warm', seed: 4846, dy: 10 },
];

function paintLedgePines(ctx) {
  for (const p of LEDGE_PINES) {
    const top = massifTopY(p.x) + p.dy + p.h * 0.5;
    drawDetailedPine(ctx, p.x, top, p.h, p.seed, { hue: p.hue, firstSide: 1 });
  }
}

// ---------------------------------------------------------------------------
// 山径、地面、溪流
// ---------------------------------------------------------------------------

const STREAM_CTRL = [
  { x: 800, y: 224 }, { x: 790, y: 256 }, { x: 818, y: 290 }, { x: 860, y: 322 },
  { x: 884, y: 364 }, { x: 868, y: 408 }, { x: 892, y: 452 }, { x: 940, y: 494 },
  { x: 976, y: 546 }, { x: 1008, y: 600 }, { x: 1064, y: 642 }, { x: 1132, y: 672 }, { x: 1210, y: 702 },
];

function samplePolyline(ctrl, step) {
  const out = [];
  for (let i = 0; i < ctrl.length - 1; i += 1) {
    const a = ctrl[i];
    const b = ctrl[i + 1];
    const segs = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let k = 0; k < segs; k += 1) {
      const t = k / segs;
      const tt = t * t * (3 - 2 * t) * 0.35 + t * 0.65;
      out.push({ x: a.x + (b.x - a.x) * tt, y: a.y + (b.y - a.y) * tt });
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}

const STREAM_PTS = samplePolyline(STREAM_CTRL, 5);

function paintStream(ctx) {
  const pts = STREAM_PTS;
  const n = pts.length;
  // 水面底：中心线两侧渐宽
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < n; i += 1) {
    const w = 2.6 + 7.5 * Math.pow(i / (n - 1), 0.9);
    if (i === 0) ctx.moveTo(pts[i].x - w, pts[i].y); else ctx.lineTo(pts[i].x - w, pts[i].y);
  }
  for (let i = n - 1; i >= 0; i -= 1) {
    const w = 2.6 + 7.5 * Math.pow(i / (n - 1), 0.9);
    ctx.lineTo(pts[i].x + w, pts[i].y);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 220, 0, 720);
  g.addColorStop(0, 'rgba(176,212,206,0.85)');
  g.addColorStop(0.55, 'rgba(150,194,192,0.7)');
  g.addColorStop(1, 'rgba(196,220,208,0.4)');
  ctx.fillStyle = g;
  ctx.fill();
  // 两岸墨线
  ctx.strokeStyle = hexAlpha(SONG.inkSoft, 0.5);
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < n; i += 1) {
    const w = 2.6 + 7.5 * Math.pow(i / (n - 1), 0.9) + 2;
    if (i === 0) ctx.moveTo(pts[i].x - w, pts[i].y); else ctx.lineTo(pts[i].x - w, pts[i].y);
  }
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < n; i += 1) {
    const w = 2.6 + 7.5 * Math.pow(i / (n - 1), 0.9) + 2;
    if (i === 0) ctx.moveTo(pts[i].x + w, pts[i].y); else ctx.lineTo(pts[i].x + w, pts[i].y);
  }
  ctx.stroke();
  // 水纹白线
  for (let s = 0; s < 3; s += 1) {
    ctx.strokeStyle = 'rgba(252,252,244,' + (0.5 - s * 0.1) + ')';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 2 + s * 3; i < n - 4; i += 3 + s) {
      const p = pts[i];
      const w = (2.6 + 7.5 * Math.pow(i / (n - 1), 0.9)) * (0.42 - s * 0.1);
      const off = Math.sin(i * 0.7 + s) * w;
      if (i === 2 + s * 3) ctx.moveTo(p.x + off, p.y); else ctx.lineTo(p.x + off, p.y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// 山体色带：以「路面以下深度」分层（坡面和平地共用同一套层理），由浅赭土唇 → 石绿 → 石青 → 深黛。
const SLOPE_BANDS = [
  { d0: 26, d1: 58, c: '#c2b083' },
  { d0: 58, d1: 98, c: '#aaa57b' },
  { d0: 98, d1: 152, c: '#8c9e78' },
  { d0: 152, d1: 232, c: '#719578' },
  { d0: 232, d1: 342, c: '#598a79' },
  { d0: 342, d1: 482, c: '#477b76' },
  { d0: 482, d1: 662, c: '#397170' },
  { d0: 662, d1: 882, c: '#2f6265' },
  { d0: 882, d1: 1162, c: '#285359' },
  { d0: 1162, d1: 1502, c: '#21434c' },
  { d0: 1502, d1: 1902, c: '#1c363f' },
];
const GROUND_X0 = -3100;
const GROUND_X1 = 3900;
const GROUND_BOT = 1560;

function traceGroundClip(ctx) {
  ctx.beginPath();
  ctx.moveTo(GROUND_X0, GROUND_BOT + 20);
  for (let x = GROUND_X0; x <= GROUND_X1; x += 16) ctx.lineTo(x, songRoadY(x) + 22);
  ctx.lineTo(GROUND_X1, GROUND_BOT + 20);
  ctx.closePath();
}

function paintGround(ctx) {
  // 1) 山体底色（从路面向下一直铺到画面底部出血）
  ctx.save();
  traceGroundClip(ctx);
  ctx.fillStyle = '#3d716c';
  ctx.fill();
  ctx.restore();
  // 2) 深度色带：S 形山体的体量、层岩与色阶都在这里
  for (let b = 0; b < SLOPE_BANDS.length; b += 1) {
    const band = SLOPE_BANDS[b];
    const hi = mixHex(band.c, '#f6edd2', 0.16);
    const lo = mixHex(band.c, '#0f2a33', 0.2);
    const g = ctx.createLinearGradient(-900, 0, 1500, 0);
    g.addColorStop(0, hi);
    g.addColorStop(0.38, band.c);
    g.addColorStop(0.72, band.c);
    g.addColorStop(1, lo);
    ctx.save();
    ctx.beginPath();
    let first = true;
    for (let x = GROUND_X0; x <= GROUND_X1; x += 20) {
      const y = songRoadY(x) + band.d0;
      if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
    }
    for (let x = GROUND_X1; x >= GROUND_X0; x -= 20) ctx.lineTo(x, Math.min(GROUND_BOT, songRoadY(x) + band.d1));
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }
  // 3) 层理墨线：沿坡面起伏的等高线（山径层级）
  const strata = [58, 98, 152, 232, 342, 482, 662, 882, 1162];
  for (let k = 0; k < strata.length; k += 1) {
    ctx.save();
    ctx.strokeStyle = hexAlpha(SONG.inkSoft, 0.34 - k * 0.022);
    ctx.lineWidth = 2.4 - k * 0.12;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let x = GROUND_X0; x <= GROUND_X1; x += 22) {
      const y = songRoadY(x) + strata[k];
      if (x === GROUND_X0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    // 亮边
    ctx.strokeStyle = 'rgba(248,240,214,0.14)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let x = GROUND_X0; x <= GROUND_X1; x += 22) {
      const y = songRoadY(x) + strata[k] - 2.2;
      if (x === GROUND_X0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }
  // 3b) 盘山复道 / 梯田式阶带：平行于主山径的三道浅色坡道，让 S 形山道在宽景里成组可辨
  //     （主山径是最高一道；下面三道是顺坡折返的「复线」，两端渐隐融入坡面）
  const terraces = [
    { d: 122, thick: 22, amp: 54, phase: 0.6, freq: 0.0088, w0: -460, w1: 1360, col: '#e5d7aa', alpha: 0.78, ink: 0.55 },
    { d: 278, thick: 18, amp: 74, phase: 2.45, freq: 0.0072, w0: -390, w1: 1310, col: '#d5d6a5', alpha: 0.64, ink: 0.48 },
    { d: 478, thick: 14, amp: 96, phase: 4.0, freq: 0.0061, w0: -320, w1: 1250, col: '#bfcfa5', alpha: 0.52, ink: 0.42 },
  ];
  for (const ts of terraces) {
    const depthAt = (x) => ts.d + ts.amp * Math.sin(x * ts.freq + ts.phase);
    const edgeAt = (x) => Math.min(1, Math.max(0, (x - ts.w0) / 110)) * Math.min(1, Math.max(0, (ts.w1 - x) / 130));
    const topPts = [];
    const botPts = [];
    for (let x = ts.w0; x <= ts.w1; x += 14) {
      const e = edgeAt(x);
      const th = ts.thick * (0.15 + 0.85 * e) * e;
      const yy = songRoadY(x) + depthAt(x);
      topPts.push({ x, y: yy + (1 - e) * 4 });
      botPts.push({ x, y: yy + th });
    }
    ctx.save();
    ctx.globalAlpha = ts.alpha;
    ctx.beginPath();
    for (let i = 0; i < topPts.length; i += 1) {
      const pt = topPts[i];
      if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
    }
    for (let i = botPts.length - 1; i >= 0; i -= 1) ctx.lineTo(botPts[i].x, botPts[i].y);
    ctx.closePath();
    const tg = ctx.createLinearGradient(0, 500, 0, 1150);
    tg.addColorStop(0, '#f3e6bd');
    tg.addColorStop(0.45, ts.col);
    tg.addColorStop(1, '#b5bd92');
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.restore();
    // 上下墨边 + 阶齿
    ctx.save();
    ctx.strokeStyle = hexAlpha(SONG.ink, ts.ink * 0.7);
    ctx.lineWidth = 2.0;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < topPts.length; i += 1) {
      if (i === 0) ctx.moveTo(topPts[i].x, topPts[i].y); else ctx.lineTo(topPts[i].x, topPts[i].y);
    }
    ctx.stroke();
    ctx.strokeStyle = hexAlpha(SONG.inkDeep, ts.ink);
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    for (let i = 0; i < botPts.length; i += 1) {
      if (i === 0) ctx.moveTo(botPts[i].x, botPts[i].y); else ctx.lineTo(botPts[i].x, botPts[i].y);
    }
    ctx.stroke();
    ctx.strokeStyle = hexAlpha(SONG.inkSoft, 0.32);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let x = ts.w0 + 60; x < ts.w1 - 90; x += 27) {
      const e = edgeAt(x);
      if (e < 0.5) continue;
      const yy = songRoadY(x) + depthAt(x);
      const th = ts.thick * (0.15 + 0.85 * e) * e;
      ctx.moveTo(x, yy + 2);
      ctx.lineTo(x - 3.2, yy + Math.max(3, th - 1));
    }
    ctx.stroke();
    ctx.restore();
  }
  // 4) 左暖右冷罩染
  ctx.save();
  traceGroundClip(ctx);
  ctx.clip();
  const sg = ctx.createLinearGradient(GROUND_X0, 0, GROUND_X1, 0);
  sg.addColorStop(0, 'rgba(250,235,200,0.22)');
  sg.addColorStop(0.35, 'rgba(250,235,200,0.03)');
  sg.addColorStop(0.7, 'rgba(8,30,40,0.05)');
  sg.addColorStop(1, 'rgba(8,30,40,0.26)');
  ctx.fillStyle = sg;
  ctx.fillRect(GROUND_X0, 500, GROUND_X1 - GROUND_X0, 1120);
  ctx.restore();
  // 5) 崖面斧劈长皴与苔点
  const rnd = seededRandom(6101);
  for (let i = 0; i < 64; i += 1) {
    const x = -1500 + rnd() * 3600;
    const top = songRoadY(x);
    let xx = x;
    let yy = top + 58 + rnd() * 420;
    if (yy > 1480) continue;
    const pts = [{ x: xx, y: yy }];
    const len = 46 + rnd() * 210;
    for (let d = 0; d < len; d += 18) {
      xx += (rnd() - 0.5) * 16;
      yy += 16 + rnd() * 6;
      if (yy > GROUND_BOT - 30) break;
      pts.push({ x: xx, y: yy });
    }
    if (pts.length > 2) {
      strokeInk(ctx, pts, {
        seed: 6190 + i, width: 2 + rnd() * 5, color: mixHex(elevColor(Math.min(yy + 160, 800)), '#0c2b39', 0.55),
        alpha: 0.12 + rnd() * 0.16, jitter: 2.0, pressure: 0.3, taperIn: 0.15, taperOut: 0.45,
      });
    }
  }
  ctx.save();
  for (let i = 0; i < 520; i += 1) {
    const x = -1600 + rnd() * 3800;
    const y = songRoadY(x) + 34 + rnd() * 560;
    if (y > GROUND_BOT) continue;
    const s = 1.2 + rnd() * 3.0;
    ctx.fillStyle = hexAlpha(rnd() > 0.4 ? '#1f4437' : '#35624f', 0.22 + rnd() * 0.3);
    ctx.beginPath();
    ctx.ellipse(x + (rnd() - 0.5) * 8, y, s * 1.4, s, rnd(), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  // 6) 山脚氤氲：把山体下缘融进云气
  for (let i = 0; i < 30; i += 1) {
    const x = -1600 + rnd() * 3600;
    const y = songRoadY(x) + 640 + rnd() * 300;
    softBlob(ctx, x, y, 160 + rnd() * 230, 34 + rnd() * 50, '#dfe8dc', 0.16 + rnd() * 0.2);
  }
}

function paintRoad(ctx) {
  const x0 = GROUND_X0;
  const x1 = GROUND_X1;
  ctx.save();
  // 路面石土带
  ctx.beginPath();
  for (let x = x0; x <= x1; x += 10) {
    const y = songRoadY(x);
    if (x === x0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let x = x1; x >= x0; x -= 10) ctx.lineTo(x, songRoadY(x) + 26);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 520, 0, 880);
  g.addColorStop(0, '#f0deaf');
  g.addColorStop(0.45, '#e2cc9b');
  g.addColorStop(0.8, '#d0b583');
  g.addColorStop(1, '#bea271');
  ctx.fillStyle = g;
  ctx.fill();
  // 上缘墨线、内高光、下缘暗线
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = hexAlpha(SONG.ink, 0.66);
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  for (let x = x0; x <= x1; x += 8) {
    const y = songRoadY(x);
    if (x === x0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(250,240,214,0.58)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let x = x0; x <= x1; x += 8) {
    const y = songRoadY(x) + 4;
    if (x === x0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = hexAlpha(SONG.inkSoft, 0.38);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let x = x0; x <= x1; x += 8) {
    const y = songRoadY(x) + 26;
    if (x === x0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // 石板接缝 / 陡坡石阶：接缝垂直于坡向
  const rnd = seededRandom(6350);
  ctx.strokeStyle = hexAlpha(SONG.inkSoft, 0.28);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = x0 + 20; x <= x1; x += 46) {
    const top = songRoadY(x);
    const slope = (songRoadY(x + 5) - songRoadY(x - 5)) / 10;
    const k = Math.max(-1.05, Math.min(1.05, slope));
    const j = 13 * k;
    ctx.moveTo(x + j, top + 1.5);
    ctx.lineTo(x - j, top + 25.5);
    if (rnd() > 0.5) {
      const midX = x + 23;
      const slopeM = (songRoadY(midX + 5) - songRoadY(midX - 5)) / 10;
      const jm = 6.5 * Math.max(-1.05, Math.min(1.05, slopeM));
      ctx.moveTo(midX + jm, top + 13);
      ctx.lineTo(midX - jm, top + 25.5);
    }
  }
  ctx.stroke();
  // 坡度大处加密成「石阶」
  for (const [lw, alpha, dy] of [[2.2, 0.34, 0], [1.1, 0.3, 1.8]]) {
    ctx.strokeStyle = dy === 0 ? hexAlpha(SONG.inkSoft, alpha) : 'rgba(252,242,214,' + alpha + ')';
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let x = x0 + 12; x <= x1; x += 23) {
      const slope = (songRoadY(x + 5) - songRoadY(x - 5)) / 10;
      if (Math.abs(slope) < 0.12) continue;
      const top = songRoadY(x);
      const j = 12 * Math.max(-1.0, Math.min(1.0, slope));
      ctx.moveTo(x + j, top + 1.5 + dy);
      ctx.lineTo(x - j, top + 25 - dy);
    }
    ctx.stroke();
  }
  // 路中细长纹
  ctx.strokeStyle = hexAlpha(SONG.inkSoft, 0.14);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = x0 + 8; x <= x1; x += 180) {
    for (let k = 0; k < 5; k += 1) {
      const xx = x + k * 24;
      const yy = songRoadY(xx) + 13;
      if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawRock(ctx, x, y, r, seed) {
  const rnd = seededRandom(seed);
  const N = 9;
  const pts = [];
  for (let i = 0; i < N; i += 1) {
    const a = Math.PI + (i / (N - 1)) * Math.PI;
    const k = 0.8 + rnd() * 0.35;
    pts.push({ x: x + Math.cos(a) * r * k, y: y - Math.abs(Math.sin(a)) * r * (0.55 + rnd() * 0.28) });
  }
  pts.push({ x: x + r * 0.95, y: y + r * 0.22 });
  pts.push({ x: x - r * 0.85, y: y + r * 0.24 });
  ctx.save();
  const g = ctx.createLinearGradient(x, y - r, x, y + r * 0.3);
  g.addColorStop(0, '#d9c69c');
  g.addColorStop(0.55, '#b49d76');
  g.addColorStop(1, '#7f8a6e');
  ctx.beginPath();
  tracePolyline(ctx, pts, true);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = hexAlpha(SONG.ink, 0.62);
  ctx.lineWidth = Math.max(1.5, r * 0.09);
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 石面斧劈皴与青苔
  ctx.strokeStyle = hexAlpha(SONG.inkSoft, 0.42);
  ctx.lineWidth = Math.max(1.1, r * 0.055);
  ctx.beginPath();
  ctx.moveTo(x - r * 0.5, y - r * 0.5);
  ctx.lineTo(x - r * 0.18, y - r * 0.1);
  ctx.lineTo(x - r * 0.34, y + r * 0.14);
  ctx.moveTo(x + r * 0.1, y - r * 0.62);
  ctx.lineTo(x + r * 0.28, y - r * 0.2);
  ctx.stroke();
  ctx.fillStyle = hexAlpha(SONG.maDeep, 0.5);
  for (let k = 0; k < 4; k += 1) {
    ctx.beginPath();
    ctx.ellipse(x - r * 0.5 + rnd() * r, y - r * 0.42 + rnd() * r * 0.4, Math.max(1, r * 0.1), Math.max(0.8, r * 0.06), 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// 顽石：距路面的深度（depth）而非绝对 y —— 让石块长在 S 形坡面的上头
const ROCKS = (() => {
  const rnd = seededRandom(7100);
  const list = [];
  for (let i = 0; i < 84; i += 1) {
    const x = -1500 + rnd() * 3600;
    const slopeSpan = x > -70 && x < 1210;
    const depth = 30 + rnd() * (slopeSpan ? 210 : 110);
    const r = 7 + rnd() * (slopeSpan ? 19 : 22);
    list.push([x, depth, r, 7100 + i]);
  }
  return list;
})();

function paintGroundDetails(ctx) {
  // 大石
  for (const [x, dep, r, seed] of ROCKS) drawRock(ctx, x, songRoadY(x) + dep, r, seed);
  // 岸草：沿石径上下缘与地面
  const rnd = seededRandom(7201);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 420; i += 1) {
    const x = -1400 + rnd() * 3400;
    const top = songRoadY(x);
    const below = rnd() > 0.22;
    const y = below ? top + 28 + rnd() * 14 : top - 3 - rnd() * 5;
    const blades = 3 + Math.floor(rnd() * 3);
    const hgt = (below ? 9 : 7) + rnd() * 9;
    for (let b = 0; b < blades; b += 1) {
      const a = -Math.PI * 0.5 + (b - (blades - 1) / 2) * 0.34 + (rnd() - 0.5) * 0.2;
      ctx.strokeStyle = hexAlpha(rnd() > 0.5 ? '#3e5b3c' : '#587a52', 0.6 + rnd() * 0.3);
      ctx.lineWidth = 1.4 + rnd() * 0.7;
      ctx.beginPath();
      ctx.moveTo(x + (rnd() - 0.5) * 3, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * hgt * 0.5 + 1.5, y + Math.sin(a) * hgt * 0.6, x + Math.cos(a) * hgt, y + Math.sin(a) * hgt);
      ctx.stroke();
    }
  }
  // 近景草丛与零星小花
  for (let i = 0; i < 110; i += 1) {
    const x = -1300 + rnd() * 3200;
    const y = songRoadY(x) + 44 + rnd() * 96;
    if (y > 1000) continue;
    const hgt = 16 + rnd() * 20;
    for (let b = 0; b < 6; b += 1) {
      const a = -Math.PI * 0.5 + (b - 2.5) * 0.26 + (rnd() - 0.5) * 0.2;
      ctx.strokeStyle = hexAlpha(rnd() > 0.4 ? '#3c6249' : '#6f8f5b', 0.55 + rnd() * 0.3);
      ctx.lineWidth = 1.6 + rnd() * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * hgt * 0.5, y + Math.sin(a) * hgt * 0.7, x + Math.cos(a) * hgt, y + Math.sin(a) * hgt);
      ctx.stroke();
    }
  }
  ctx.restore();
  // 矮灌木：同样按「路面以下深度」贴坡
  const shrubs = [
    [-380, 52, 58, 7202], [-150, 46, 46, 7203], [30, 42, 52, 7204], [330, 78, 56, 7205],
    [520, 96, 60, 7206], [760, 120, 70, 7207], [980, 86, 62, 7208], [1160, 54, 56, 7209],
    [-980, 56, 64, 7210], [-1700, 60, 70, 7211], [1840, 58, 60, 7212], [2320, 62, 68, 7213],
    [180, 170, 66, 7214], [640, 230, 78, 7215], [880, 190, 74, 7216], [1040, 260, 86, 7217],
  ];
  for (const [x, dep, h, seed] of shrubs) drawTreeBlob(ctx, x, songRoadY(x) + dep, h, seed, '#3c725c', 0.78);
}

// ---------------------------------------------------------------------------
// 人间小景：路亭、行旅小人
// ---------------------------------------------------------------------------

function paintPavilion(ctx, cx, baseY, s = 1) {
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(s, s);
  // 台基
  softBlob(ctx, 0, 6, 110, 16, SONG.inkDeep, 0.22);
  ctx.beginPath();
  ctx.moveTo(-92, -8);
  ctx.lineTo(92, -8);
  ctx.lineTo(100, 6);
  ctx.lineTo(-100, 6);
  ctx.closePath();
  const gb = ctx.createLinearGradient(0, -10, 0, 8);
  gb.addColorStop(0, '#d8c79f');
  gb.addColorStop(1, '#a8946d');
  ctx.fillStyle = gb;
  ctx.fill();
  ctx.strokeStyle = hexAlpha(SONG.ink, 0.62);
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.strokeStyle = hexAlpha(SONG.inkSoft, 0.35);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = -3; i <= 3; i += 1) {
    ctx.moveTo(i * 26, -7);
    ctx.lineTo(i * 28, 5);
  }
  ctx.stroke();
  // 四柱
  for (const px of [-66, -23, 23, 66]) {
    ctx.fillStyle = '#7b4630';
    ctx.fillRect(px - 3.2, -100, 6.4, 92);
    ctx.fillStyle = 'rgba(240,205,150,0.5)';
    ctx.fillRect(px - 3.2, -100, 2.0, 92);
    ctx.strokeStyle = hexAlpha(SONG.inkDeep, 0.7);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(px - 3.2, -100, 6.4, 92);
    ctx.fillStyle = '#c8b791';
    ctx.beginPath();
    ctx.ellipse(px, -8, 7, 3.4, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = hexAlpha(SONG.ink, 0.55);
    ctx.stroke();
  }
  // 亭内石桌与茶具（放大近景时的小趣味）
  ctx.fillStyle = '#b7a47e';
  ctx.beginPath();
  ctx.ellipse(0, -30, 23, 6, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = hexAlpha(SONG.ink, 0.55);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#8d7c5c';
  ctx.fillRect(-2.6, -26, 5.2, 19);
  ctx.fillStyle = '#b97a4c';
  ctx.beginPath();
  ctx.ellipse(-8, -36, 4.6, 5, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#3c2e20';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-2.6, -37, 2.8, -1.4, 1.4);
  ctx.stroke();
  ctx.fillStyle = '#eee2c6';
  ctx.beginPath();
  ctx.arc(7, -34, 2.6, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(13, -33, 2.2, 0, TAU);
  ctx.fill();
  // 展开的书卷
  ctx.fillStyle = '#f3e8ca';
  ctx.beginPath();
  ctx.moveTo(6, -29.5);
  ctx.lineTo(18, -31.5);
  ctx.lineTo(20, -29.5);
  ctx.lineTo(8, -27.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,54,34,0.55)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  // 檐下「施茶」小幌
  ctx.strokeStyle = hexAlpha(SONG.inkDeep, 0.8);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(92, -100);
  ctx.lineTo(104, -132);
  ctx.stroke();
  ctx.fillStyle = '#efe3c4';
  ctx.beginPath();
  ctx.moveTo(100, -126);
  ctx.lineTo(116, -123);
  ctx.lineTo(111, -99);
  ctx.lineTo(104, -94);
  ctx.lineTo(96, -102);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = hexAlpha(SONG.inkDeep, 0.75);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#2f3f34';
  ctx.font = '700 12px ' + '"STKaiti","KaiTi","FangSong","SimSun",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('茶', 106, -110);
  // 栏杆（美人靠）
  ctx.strokeStyle = hexAlpha(SONG.ink, 0.66);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-80, -44);
  ctx.lineTo(80, -44);
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-80, -30);
  ctx.lineTo(80, -30);
  ctx.moveTo(-74, -44);
  ctx.lineTo(-74, -9);
  ctx.moveTo(74, -44);
  ctx.lineTo(74, -9);
  ctx.moveTo(0, -44);
  ctx.lineTo(0, -9);
  ctx.moveTo(-50, -44);
  ctx.lineTo(-44, -30);
  ctx.moveTo(50, -44);
  ctx.lineTo(44, -30);
  ctx.stroke();
  // 茅草攒尖顶
  ctx.beginPath();
  ctx.moveTo(-104, -94);
  ctx.quadraticCurveTo(-96, -102, -82, -102);
  ctx.lineTo(-40, -140);
  ctx.quadraticCurveTo(-12, -160, 0, -164);
  ctx.quadraticCurveTo(12, -160, 40, -140);
  ctx.lineTo(82, -102);
  ctx.quadraticCurveTo(96, -102, 104, -94);
  ctx.quadraticCurveTo(70, -96, 0, -90);
  ctx.quadraticCurveTo(-70, -96, -104, -94);
  ctx.closePath();
  const gr = ctx.createLinearGradient(0, -164, 0, -90);
  gr.addColorStop(0, '#6d6550');
  gr.addColorStop(0.55, '#555543');
  gr.addColorStop(1, '#3e4438');
  ctx.fillStyle = gr;
  ctx.fill();
  ctx.strokeStyle = hexAlpha(SONG.inkDeep, 0.86);
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 草茎纹理
  ctx.save();
  ctx.clip();
  const rnd = seededRandom(7610);
  ctx.strokeStyle = 'rgba(195,178,132,0.44)';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  for (let i = 0; i < 46; i += 1) {
    const sx = -92 + rnd() * 184;
    const sy = -158 + rnd() * 22;
    ctx.moveTo(sx * 0.25, sy);
    ctx.quadraticCurveTo(sx * 0.6, -122, sx, -94 - rnd() * 3);
  }
  ctx.stroke();
  ctx.restore();
  // 顶脊与翘角
  ctx.strokeStyle = '#302f28';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-14, -162);
  ctx.lineTo(0, -168);
  ctx.lineTo(14, -162);
  ctx.stroke();
  // 小匾
  ctx.fillStyle = '#4a3a2b';
  ctx.fillRect(-24, -104, 48, 19);
  ctx.strokeStyle = '#c9b27a';
  ctx.lineWidth = 1.3;
  ctx.strokeRect(-24, -104, 48, 19);
  ctx.fillStyle = '#e8d8ab';
  ctx.font = '700 14px ' + '"STKaiti","KaiTi","FangSong","SimSun",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('憩 亭', 0, -93.5);
  // 檐下红灯
  ctx.strokeStyle = hexAlpha(SONG.ink, 0.7);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(84, -98);
  ctx.lineTo(84, -86);
  ctx.stroke();
  ctx.fillStyle = SONG.cinnabar;
  ctx.beginPath();
  ctx.ellipse(84, -78, 6.2, 7.6, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#d9a14c';
  ctx.fillRect(80.6, -86, 6.8, 2.2);
  ctx.fillRect(80.6, -71, 6.8, 2.2);
  ctx.strokeStyle = '#c8a04c';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(84, -70);
  ctx.lineTo(84, -62);
  ctx.stroke();
  ctx.restore();
}

const ROBE = {
  red: ['#c98862', '#a65b3e'], indigo: ['#8ea3a4', '#5e7a83'], ochre: ['#d1b47a', '#a58952'],
  green: ['#a6b694', '#738c6d'], ivory: ['#eee3c8', '#c6b491'], blue: ['#9db1bd', '#6d8799'],
};

function paintFigure(ctx, x, footY, h, o = {}) {
  // 宋式工笔人物（可按 h 放大到 260–340）：
  // 本地坐标以脚底为原点、面向 +x，再用 scale(fx,1) 镜像；所有线条/五官/衣纹按 h 等比。
  const fx = o.facing === -1 ? -1 : 1;
  const rob = ROBE[o.robe || 'indigo'] || ROBE.indigo;
  const rnd = seededRandom(o.seed || 1);
  const sway = o.lean || 0;
  const lw = Math.max(1.6, h * 0.0085);
  const lwFine = Math.max(1.0, h * 0.0046);
  const skin = o.skin || '#f0d5b0';
  const skinShade = '#dcb88e';
  const ink = SONG.inkDeep;
  const acc = o.accent || SONG.cinnabar;

  ctx.save();
  ctx.translate(x, footY);
  ctx.scale(fx, 1);
  softBlob(ctx, 0.02 * h, 2, 0.24 * h, 0.03 * h, ink, 0.26);

  // 上身随 lean 后仰/前倾
  const leanAt = (yy) => sway * h * 0.24 * Math.max(0, Math.min(1, (-yy / h - 0.43) / 0.5));

  // ---- 鞋（袍下微露） ----
  for (const [sx0, sy0, rx, ry] of [[0.082, -0.014, 0.062, 0.024], [0.15, -0.011, 0.058, 0.023]]) {
    ctx.beginPath();
    ctx.ellipse((sx0 + leanAt(sy0)) * h, sy0 * h, rx * h, ry * h, -0.08, 0, TAU);
    ctx.fillStyle = '#2f2b25';
    ctx.fill();
  }

  // ---- 袍身轮廓 ----
  const bodyNorm = [
    [0.152, -0.800], [0.128, -0.620], [0.150, -0.470], [0.205, -0.070], [0.228, -0.022],
    [0.150, -0.004], [-0.020, 0.005], [-0.175, -0.004], [-0.218, -0.032], [-0.196, -0.085],
    [-0.146, -0.468], [-0.162, -0.620], [-0.156, -0.800], [-0.075, -0.846], [0.060, -0.846],
  ];
  const body = bodyNorm.map((p) => ({ x: p[0] * h + leanAt(p[1]), y: p[1] * h }));
  const bodySmooth = sampleCatmullRom(body, 4, true);
  const robeGrad = ctx.createLinearGradient(-0.2 * h, -0.82 * h, 0.24 * h, 0.02 * h);
  robeGrad.addColorStop(0, o.light || rob[0]);
  robeGrad.addColorStop(0.55, o.light || rob[0]);
  robeGrad.addColorStop(1, o.dark || rob[1]);
  ctx.beginPath();
  tracePolyline(ctx, bodySmooth, true);
  ctx.fillStyle = robeGrad;
  ctx.fill();

  // ---- 袍内：亮暗面、衣褶、下摆边饰 ----
  ctx.save();
  ctx.beginPath();
  tracePolyline(ctx, bodySmooth, true);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,246,220,0.2)';
  ctx.beginPath();
  ctx.ellipse(-0.06 * h, -0.58 * h, 0.085 * h, 0.21 * h, 0.18, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(34,44,38,0.15)';
  ctx.beginPath();
  ctx.ellipse(0.16 * h, -0.3 * h, 0.08 * h, 0.28 * h, -0.1, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = hexAlpha(ink, 0.4);
  ctx.lineWidth = lwFine;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const folds = [
    [[-0.055, -0.74], [-0.09, -0.55], [-0.11, -0.35], [-0.135, -0.12]],
    [[0.035, -0.76], [0.01, -0.56], [0.02, -0.36], [-0.015, -0.1]],
    [[0.085, -0.66], [0.115, -0.52], [0.14, -0.32], [0.168, -0.1]],
    [[-0.12, -0.47], [-0.15, -0.3], [-0.175, -0.11]],
    [[0.12, -0.44], [0.155, -0.3], [0.185, -0.13]],
    [[0.035, -0.2], [0.02, -0.12], [0.03, -0.04]],
    [[-0.07, -0.17], [-0.085, -0.09], [-0.1, -0.035]],
  ];
  for (const f of folds) {
    for (let k = 0; k < f.length; k += 1) {
      const px = f[k][0] * h + leanAt(f[k][1]);
      const py = f[k][1] * h;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
  }
  ctx.stroke();
  // 下摆边饰带与云纹
  ctx.strokeStyle = hexAlpha(acc, 0.62);
  ctx.lineWidth = Math.max(1.6, h * 0.012);
  ctx.beginPath();
  for (let i = 0; i <= 14; i += 1) {
    const t = i / 14;
    const px = (-0.202 + 0.425 * t) * h + leanAt(-0.062);
    const py = (-0.058 + Math.sin(t * Math.PI) * 0.012) * h;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.strokeStyle = hexAlpha('#f5e8c5', 0.55);
  ctx.lineWidth = Math.max(1.0, h * 0.0055);
  for (let i = 0; i < 6; i += 1) {
    const t = 0.1 + i * 0.16;
    const cx0 = (-0.202 + 0.425 * t) * h + leanAt(-0.036);
    const cy0 = -0.038 * h;
    ctx.beginPath();
    ctx.arc(cx0, cy0, h * 0.014, 0.3, Math.PI * 1.45);
    ctx.stroke();
  }
  ctx.restore();

  // 袍身墨线（带笔意）
  strokeInk(ctx, bodySmooth, {
    seed: (o.seed || 1) + 17, width: Math.max(2.2, h * 0.011), color: ink, alpha: 0.93,
    closed: true, jitter: Math.max(0.5, h * 0.002), pressure: 0.13, taperIn: 0, taperOut: 0,
    minWidth: 0.42,
  });

  // ---- 颈与交领 ----
  const nx0 = leanAt(-0.85);
  ctx.fillStyle = skinShade;
  ctx.beginPath();
  ctx.moveTo(nx0 - 0.03 * h, -0.842 * h);
  ctx.lineTo(nx0 + 0.042 * h, -0.842 * h);
  ctx.lineTo(nx0 + 0.045 * h, -0.905 * h);
  ctx.lineTo(nx0 - 0.035 * h, -0.905 * h);
  ctx.closePath();
  ctx.fill();
  // 中衣白领
  ctx.strokeStyle = '#f6ecd3';
  ctx.lineWidth = h * 0.026;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(nx0 - 0.022 * h, -0.838 * h);
  ctx.quadraticCurveTo(nx0 + 0.012 * h, -0.77 * h, 0.052 * h + leanAt(-0.69), -0.688 * h);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(nx0 + 0.04 * h, -0.838 * h);
  ctx.quadraticCurveTo(0.014 * h, -0.78 * h, -0.03 * h + leanAt(-0.7), -0.70 * h);
  ctx.stroke();
  ctx.strokeStyle = hexAlpha(ink, 0.72);
  ctx.lineWidth = lwFine;
  ctx.beginPath();
  ctx.moveTo(nx0 - 0.012 * h, -0.848 * h);
  ctx.quadraticCurveTo(nx0 + 0.024 * h, -0.772 * h, 0.068 * h + leanAt(-0.685), -0.678 * h);
  ctx.moveTo(nx0 + 0.05 * h, -0.848 * h);
  ctx.quadraticCurveTo(0.024 * h, -0.782 * h, -0.018 * h + leanAt(-0.695), -0.692 * h);
  ctx.stroke();

  // ---- 腰带与垂带 ----
  const by = -0.473 * h;
  const bx = leanAt(-0.473);
  ctx.strokeStyle = acc;
  ctx.lineWidth = h * 0.028;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(-0.142 * h + bx, by + 0.006 * h);
  ctx.quadraticCurveTo(bx, by - 0.008 * h, 0.149 * h + bx, by + 0.008 * h);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(30,24,16,0.45)';
  ctx.lineWidth = lwFine;
  ctx.beginPath();
  ctx.moveTo(-0.142 * h + bx, by - 0.007 * h);
  ctx.quadraticCurveTo(bx, by - 0.021 * h, 0.149 * h + bx, by - 0.006 * h);
  ctx.stroke();
  dot(ctx, 0.06 * h + bx, by, h * 0.016, acc, 0.95);
  // 垂带两条
  ctx.strokeStyle = acc;
  ctx.lineWidth = h * 0.013;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0.06 * h + bx, by);
  ctx.quadraticCurveTo(0.08 * h + bx, by + 0.07 * h, 0.06 * h + bx + sway * 0.2 * h, by + 0.16 * h);
  ctx.moveTo(0.07 * h + bx, by);
  ctx.quadraticCurveTo(0.11 * h + bx, by + 0.05 * h, 0.115 * h + bx, by + 0.12 * h);
  ctx.stroke();

  // ---- 袖与手 ----
  const armMode = o.arm || 'none';
  const raise = o.raise === undefined ? 0.62 : o.raise;
  const wave = o.wave || 0;
  const robeL = o.dark || rob[1];
  const drawSleeve = (ptsN, handN, handR) => {
    const pts = ptsN.map((p) => ({ x: p[0] * h + leanAt(p[1]), y: p[1] * h }));
    const sp = sampleCatmullRom(pts, 5, true);
    ctx.beginPath();
    tracePolyline(ctx, sp, true);
    const sg = ctx.createLinearGradient(0, handN[1] * h - 0.1 * h, 0.3 * h, handN[1] * h + 0.12 * h);
    sg.addColorStop(0, o.light || rob[0]);
    sg.addColorStop(1, robeL);
    ctx.fillStyle = sg;
    ctx.fill();
    strokeInk(ctx, sp, {
      seed: (o.seed || 1) + 43, width: Math.max(2.0, h * 0.0095), color: ink, alpha: 0.92,
      closed: true, jitter: Math.max(0.4, h * 0.0018), pressure: 0.1, taperIn: 0, taperOut: 0, minWidth: 0.4,
    });
    // 袖内褶线
    ctx.strokeStyle = hexAlpha(ink, 0.36);
    ctx.lineWidth = lwFine;
    ctx.beginPath();
    const c0 = { x: pts[0].x * 0.7 + pts[1].x * 0.3, y: pts[0].y * 0.7 + pts[1].y * 0.3 };
    const c1 = { x: handN[0] * h - 0.03 * h, y: handN[1] * h + 0.02 * h };
    ctx.moveTo(c0.x, c0.y);
    ctx.quadraticCurveTo((c0.x + c1.x) / 2, (c0.y + c1.y) / 2 + 0.03 * h, c1.x, c1.y);
    ctx.stroke();
    // 手
    if (handN) {
      const hx2 = handN[0] * h, hy2 = handN[1] * h;
      ctx.beginPath();
      ctx.ellipse(hx2, hy2, handR * h * 1.1, handR * h, 0.15, 0, TAU);
      ctx.fillStyle = skin;
      ctx.fill();
      ctx.strokeStyle = hexAlpha(ink, 0.82);
      ctx.lineWidth = lwFine * 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hx2 + handR * h * 0.4, hy2 - handR * h * 0.3);
      ctx.lineTo(hx2 + handR * h * 0.9, hy2 + handR * h * 0.3);
      ctx.stroke();
    }
  };
  if (armMode === 'staff') {
    // 竹杖/木杖（先画，手与袖压在其上）
    ctx.strokeStyle = '#4b3a27';
    ctx.lineWidth = Math.max(2.4, h * 0.021);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0.305 * h + leanAt(-0.9), -1.0 * h);
    ctx.quadraticCurveTo(0.295 * h, -0.5 * h, 0.27 * h, 0.012 * h);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232,206,160,0.4)';
    ctx.lineWidth = Math.max(1.0, h * 0.006);
    ctx.beginPath();
    ctx.moveTo(0.297 * h + leanAt(-0.9), -0.99 * h);
    ctx.quadraticCurveTo(0.287 * h, -0.5 * h, 0.262 * h, 0.012 * h);
    ctx.stroke();
    ctx.fillStyle = '#5a452c';
    ctx.beginPath();
    ctx.arc(0.308 * h + leanAt(-0.9), -1.0 * h, h * 0.022, 0, TAU);
    ctx.fill();
    drawSleeve([[0.055, -0.802], [0.185, -0.80], [0.262, -0.67], [0.278, -0.60], [0.20, -0.555], [0.06, -0.61]], [0.265, -0.592], 0.03);
  } else if (armMode === 'wave') {
    const hx0 = 0.275 + 0.05 * wave;
    const hy0 = -0.895 - 0.07 * wave;
    drawSleeve([[0.055, -0.802], [0.18, -0.812], [hx0 - 0.035, hy0 + 0.08], [hx0 + 0.02, hy0 + 0.012], [hx0 - 0.005, hy0 + 0.075], [0.16, -0.70], [0.06, -0.65]], [hx0 + 0.02, hy0], 0.03);
  } else if (armMode === 'point') {
    const hx0 = 0.40 + 0.02 * raise;
    const hy0 = -0.67 - 0.10 * raise;
    drawSleeve([[0.055, -0.802], [0.185, -0.812], [hx0 - 0.06, hy0 - 0.052], [hx0 + 0.015, hy0 - 0.026], [hx0 + 0.012, hy0 + 0.036], [0.235, -0.66], [0.06, -0.62]], [hx0 + 0.034, hy0 + 0.004], 0.031);
  } else {
    drawSleeve([[0.065, -0.795], [0.195, -0.70], [0.225, -0.56], [0.205, -0.36], [0.125, -0.33], [0.09, -0.53]], null, 0);
  }

  // ---- 头部 ----
  const hx = 0.012 * h + leanAt(-0.89);
  const hy = -0.895 * h;
  const hrx = 0.057 * h;
  const hry = 0.068 * h;
  // 耳
  ctx.beginPath();
  ctx.ellipse(hx - hrx * 0.95, hy + 0.008 * h, 0.017 * h, 0.026 * h, -0.12, 0, TAU);
  ctx.fillStyle = skinShade;
  ctx.fill();
  ctx.strokeStyle = hexAlpha(ink, 0.7);
  ctx.lineWidth = lwFine;
  ctx.stroke();
  // 面
  const faceG = ctx.createLinearGradient(hx - hrx, hy - hry, hx + hrx, hy + hry);
  faceG.addColorStop(0, '#f4ddb9');
  faceG.addColorStop(1, '#e6c69c');
  ctx.beginPath();
  ctx.ellipse(hx, hy, hrx, hry, 0.02, 0, TAU);
  ctx.fillStyle = faceG;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.6, h * 0.008);
  ctx.stroke();
  // 发（顶部与鬓）
  ctx.fillStyle = '#2c2b25';
  ctx.beginPath();
  ctx.moveTo(hx - hrx * 1.02, hy - hry * 0.1);
  ctx.quadraticCurveTo(hx - hrx * 0.95, hy - hry * 1.2, hx + hrx * 0.12, hy - hry * 1.06);
  ctx.quadraticCurveTo(hx + hrx * 0.62, hy - hry * 0.8, hx + hrx * 0.76, hy - hry * 0.32);
  ctx.quadraticCurveTo(hx + hrx * 0.2, hy - hry * 0.66, hx - hrx * 0.52, hy - hry * 0.42);
  ctx.quadraticCurveTo(hx - hrx * 0.82, hy - hry * 0.28, hx - hrx * 1.02, hy - hry * 0.1);
  ctx.closePath();
  ctx.fill();
  // 眉
  ctx.strokeStyle = hexAlpha(ink, 0.8);
  ctx.lineWidth = Math.max(1.2, h * 0.006);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(hx + hrx * 0.22, hy - hry * 0.42);
  ctx.quadraticCurveTo(hx + hrx * 0.62, hy - hry * 0.62, hx + hrx * 0.98, hy - hry * 0.36);
  ctx.stroke();
  // 眼
  ctx.fillStyle = 'rgba(252,247,232,0.9)';
  ctx.beginPath();
  ctx.ellipse(hx + hrx * 0.56, hy - hry * 0.13, hrx * 0.3, hry * 0.15, 0.05, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.2, h * 0.0056);
  ctx.beginPath();
  ctx.moveTo(hx + hrx * 0.24, hy - hry * 0.16);
  ctx.quadraticCurveTo(hx + hrx * 0.58, hy - hry * 0.33, hx + hrx * 0.92, hy - hry * 0.12);
  ctx.stroke();
  dot(ctx, hx + hrx * 0.6, hy - hry * 0.11, Math.max(1.7, h * 0.0125), '#1f1a13', 0.96);
  dot(ctx, hx + hrx * 0.53, hy - hry * 0.155, Math.max(0.7, h * 0.004), '#fbf4df', 0.9);
  // 鼻
  ctx.strokeStyle = hexAlpha(ink, 0.72);
  ctx.lineWidth = lwFine;
  ctx.beginPath();
  ctx.moveTo(hx + hrx * 0.52, hy - hry * 0.02);
  ctx.quadraticCurveTo(hx + hrx * 0.98, hy + hry * 0.18, hx + hrx * 1.03, hy + hry * 0.34);
  ctx.quadraticCurveTo(hx + hrx * 0.9, hy + hry * 0.45, hx + hrx * 0.7, hy + hry * 0.4);
  ctx.stroke();
  // 嘴
  ctx.strokeStyle = hexAlpha('#8a4a36', 0.9);
  ctx.lineWidth = Math.max(1.1, h * 0.006);
  ctx.beginPath();
  if (o.mouthOpen) {
    ctx.ellipse(hx + hrx * 0.6, hy + hry * 0.66, hrx * 0.2, hry * 0.15, 0, 0, TAU);
    ctx.fillStyle = '#7c3a2b';
    ctx.fill();
  } else {
    ctx.moveTo(hx + hrx * 0.32, hy + hry * 0.64);
    ctx.quadraticCurveTo(hx + hrx * 0.58, hy + hry * 0.72, hx + hrx * 0.82, hy + hry * 0.58);
    ctx.stroke();
  }
  // 须
  if (o.beard) {
    ctx.strokeStyle = hexAlpha('#3a332a', 0.78);
    ctx.lineWidth = Math.max(1.0, h * 0.0048);
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(hx + hrx * (0.25 + i * 0.14), hy + hry * 0.78);
      ctx.quadraticCurveTo(hx + hrx * (0.3 + i * 0.2), hy + hry * 1.45, hx + hrx * (0.62 + i * 0.3), hy + hry * (2.0 + Math.abs(i) * 0.25));
      ctx.stroke();
    }
  }

  // ---- 头饰 ----
  const hat = o.hat || 'cap';
  if (hat === 'straw') {
    // 斗笠：竹篾大笠，压住眉上
    const topY = hy - hry * 2.35;
    const brimY = hy - hry * 0.26;
    ctx.beginPath();
    ctx.moveTo(hx - 0.178 * h, brimY + 0.012 * h);
    ctx.quadraticCurveTo(hx - 0.105 * h, hy - hry * 1.55, hx, topY);
    ctx.quadraticCurveTo(hx + 0.105 * h, hy - hry * 1.55, hx + 0.178 * h, brimY + 0.012 * h);
    ctx.quadraticCurveTo(hx + 0.09 * h, brimY - 0.012 * h, hx, brimY + 0.004 * h);
    ctx.quadraticCurveTo(hx - 0.09 * h, brimY - 0.012 * h, hx - 0.178 * h, brimY + 0.012 * h);
    ctx.closePath();
    const hg = ctx.createLinearGradient(hx, topY, hx, brimY + 0.02 * h);
    hg.addColorStop(0, '#dcc188');
    hg.addColorStop(0.55, '#c9ab6f');
    hg.addColorStop(1, '#a88a55');
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(2.0, h * 0.0085);
    ctx.lineJoin = 'round';
    ctx.stroke();
    // 篾纹：放射线 + 弧线
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(hx - 0.178 * h, brimY + 0.012 * h);
    ctx.quadraticCurveTo(hx - 0.105 * h, hy - hry * 1.55, hx, topY);
    ctx.quadraticCurveTo(hx + 0.105 * h, hy - hry * 1.55, hx + 0.178 * h, brimY + 0.012 * h);
    ctx.quadraticCurveTo(hx, brimY + 0.03 * h, hx - 0.178 * h, brimY + 0.012 * h);
    ctx.closePath();
    ctx.clip();
    ctx.strokeStyle = 'rgba(96,70,34,0.42)';
    ctx.lineWidth = Math.max(1.0, h * 0.0042);
    ctx.beginPath();
    for (let i = -4; i <= 4; i += 1) {
      ctx.moveTo(hx + i * 0.012 * h, topY + 2);
      ctx.lineTo(hx + i * 0.046 * h, brimY + 0.015 * h);
    }
    for (const rr of [0.22, 0.42, 0.64]) {
      ctx.moveTo(hx - 0.17 * h * rr, brimY - 0.005 * h + rr * 0.02 * h);
      ctx.quadraticCurveTo(hx, hy - hry * 2.0 * rr - 0.02 * h, hx + 0.17 * h * rr, brimY - 0.005 * h + rr * 0.02 * h);
    }
    ctx.stroke();
    ctx.restore();
    // 笠顶小珠
    dot(ctx, hx, topY - 0.006 * h, 0.011 * h, '#6d5a38', 0.95);
  } else if (hat === 'scholar') {
    // 乌纱幞头 + 双翅
    ctx.fillStyle = '#2c2e2c';
    ctx.beginPath();
    ctx.ellipse(hx - 0.006 * h, hy - hry * 0.86, hrx * 1.1, hry * 0.66, -0.05, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#232523';
    ctx.beginPath();
    ctx.moveTo(hx - hrx * 0.92, hy - hry * 0.42);
    ctx.quadraticCurveTo(hx - hrx * 1.9, hy - hry * 0.34, hx - hrx * 2.45, hy + hry * 0.02);
    ctx.quadraticCurveTo(hx - hrx * 1.75, hy + hry * 0.12, hx - hrx * 0.9, hy - hry * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx - hrx * 0.6, hy - hry * 0.36);
    ctx.quadraticCurveTo(hx + hrx * 0.1, hy - hry * 0.66, hx + hrx * 0.95, hy - hry * 0.5);
    ctx.strokeStyle = '#2c2e2c';
    ctx.lineWidth = Math.max(2.2, h * 0.011);
    ctx.lineCap = 'round';
    ctx.stroke();
    // 额前玉带
    ctx.strokeStyle = 'rgba(226,192,124,0.7)';
    ctx.lineWidth = Math.max(1.4, h * 0.006);
    ctx.beginPath();
    ctx.moveTo(hx - hrx * 0.86, hy - hry * 0.62);
    ctx.quadraticCurveTo(hx - hrx * 0.1, hy - hry * 1.08, hx + hrx * 0.8, hy - hry * 0.66);
    ctx.stroke();
  } else {
    // 发髻 / 头巾
    ctx.fillStyle = '#2c2b25';
    ctx.beginPath();
    ctx.arc(hx - hrx * 0.12, hy - hry * 1.02, hry * 0.42, 0, TAU);
    ctx.fill();
    dot(ctx, hx - hrx * 0.12, hy - hry * 1.36, hry * 0.17, '#2c2b25', 0.98);
    ctx.strokeStyle = 'rgba(216,180,106,0.9)';
    ctx.lineWidth = Math.max(1.4, h * 0.0075);
    ctx.beginPath();
    ctx.moveTo(hx - hrx * 0.5, hy - hry * 0.86);
    ctx.quadraticCurveTo(hx - hrx * 0.1, hy - hry * 1.02, hx + hrx * 0.3, hy - hry * 0.9);
    ctx.stroke();
    if (o.hat === 'headscarf') {
      ctx.fillStyle = o.hatColor || '#c6d0bd';
      ctx.beginPath();
      ctx.moveTo(hx - hrx * 1.02, hy - hry * 0.28);
      ctx.quadraticCurveTo(hx - hrx * 1.06, hy - hry * 1.25, hx + hrx * 0.1, hy - hry * 1.14);
      ctx.quadraticCurveTo(hx + hrx * 0.78, hy - hry * 0.86, hx + hrx * 0.9, hy - hry * 0.3);
      ctx.quadraticCurveTo(hx + hrx * 0.1, hy - hry * 0.68, hx - hrx * 0.56, hy - hry * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(hx - hrx * 0.92, hy - hry * 0.4);
      ctx.quadraticCurveTo(hx - hrx * 1.75, hy + hry * 0.3, hx - hrx * 1.5, hy + hry * 1.25);
      ctx.quadraticCurveTo(hx - hrx * 0.95, hy + hry * 0.4, hx - hrx * 0.7, hy - hry * 0.1);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 帽缨 / 垂带（一点动势）
  if (hat === 'scholar') {
    ctx.strokeStyle = 'rgba(44,46,44,0.82)';
    ctx.lineWidth = Math.max(1.6, h * 0.007);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx - hrx * 1.15, hy - hry * 0.35);
    ctx.quadraticCurveTo(hx - hrx * 1.7, hy + hry * 0.25, hx - hrx * 1.55 + sway * 0.1 * h, hy + hry * 1.05);
    ctx.stroke();
  }
  ctx.restore();
}

function paintPavilionScene(ctx) {
  // 近景人物与主角处于同一世界比例：行旅 208–302px、憩亭高约 328px（主角 606px）。
  // 人物分两处、彼此留白：① 起段坡面上（近景 0.3–1.2s 右侧可见）② 憩亭左侧与亭右（近景 5.4–6s）
  paintFigure(ctx, 256, songRoadY(256) + 13, 302, { robe: 'blue', hat: 'straw', facing: -1, arm: 'staff', accent: SONG.az, seed: 7805 });
  paintFigure(ctx, 304, songRoadY(304) + 12, 214, { robe: 'green', hat: 'bun', facing: -1, arm: 'point', seed: 7806 });
  // 憩亭：高 164*2 = 328px，宽约 416px，基座落在路边
  paintPavilion(ctx, 760, songRoadY(760) + 28, 2.0);
  // 亭左一对行旅（学士遥指、书童随行），与亭身留出空隙
  paintFigure(ctx, 520, songRoadY(520) + 13, 300, { robe: 'ivory', hat: 'scholar', facing: 1, arm: 'point', accent: SONG.az, seed: 7801 });
  paintFigure(ctx, 556, songRoadY(556) + 12, 208, { robe: 'red', hat: 'bun', facing: 1, arm: 'point', seed: 7802 });
  // 亭右坡道上的樵夫
  paintFigure(ctx, 980, songRoadY(980) + 14, 268, { robe: 'ochre', hat: 'straw', facing: -1, arm: 'staff', seed: 7807 });
}

// ---------------------------------------------------------------------------
// 前景大松与云海
// ---------------------------------------------------------------------------

// 前景大松：depth = 根扎在「路面以下」多深。刻意避开行旅与憩亭所在的开阔处，只放在两侧与外缘。
const FOREGROUND_PINES = [
  // 起段最外缘（人物组左侧）的坡面松
  { x: 98, depth: 110, h: 285, seed: 5101, hue: 'green', lean: 0.25, firstSide: 1 },
  { x: -300, depth: 60, h: 300, seed: 5105, hue: 'blue', lean: 0.2, firstSide: 1 },
  // 后段：都在 1000 以右，近景 5.4–6s 时主要被居中主角遮住，不遮挡憩亭与行旅
  { x: 1012, depth: 96, h: 330, seed: 5205, hue: 'green', lean: 0.2, firstSide: 1 },
  { x: 1136, depth: 80, h: 310, seed: 5206, hue: 'blue', lean: -0.22, firstSide: -1 },
  { x: 1246, depth: 48, h: 270, seed: 5207, hue: 'green', lean: 0.2, firstSide: 1 },
  { x: 1330, depth: 70, h: 260, seed: 5208, hue: 'warm', lean: -0.2, firstSide: -1 },
  { x: 1500, depth: 64, h: 360, seed: 5210, hue: 'blue', lean: 0.22, firstSide: 1 },
  // 远侧（全景时云海之间的松影）
  { x: -760, depth: 46, h: 380, seed: 5301, hue: 'blue', lean: 0.2, firstSide: 1 },
  { x: -1180, depth: 60, h: 430, seed: 5302, hue: 'green', lean: -0.24, firstSide: -1 },
  { x: -1520, depth: 62, h: 400, seed: 5303, hue: 'warm', lean: 0.22, firstSide: 1 },
  { x: 1680, depth: 58, h: 460, seed: 5304, hue: 'green', lean: 0.2, firstSide: 1 },
  { x: 1880, depth: 72, h: 420, seed: 5305, hue: 'blue', lean: -0.2, firstSide: -1 },
  { x: 2130, depth: 80, h: 440, seed: 5306, hue: 'warm', lean: 0.24, firstSide: 1 },
  { x: 2420, depth: 68, h: 400, seed: 5307, hue: 'green', lean: -0.2, firstSide: -1 },
  { x: -2060, depth: 80, h: 460, seed: 5308, hue: 'blue', lean: 0.2, firstSide: 1 },
];

function paintForegroundPines(ctx) {
  for (const p of FOREGROUND_PINES) drawDetailedPine(ctx, p.x, songRoadY(p.x) + p.depth, p.h, p.seed, p);
}

function paintCloudSea(ctx) {
  // 全景底部的云海位于 y≈1250 以下，把 S 形大山坡的崖面留给观众
  const rnd = seededRandom(6600);
  // 云海之下的松林暗影
  for (let i = 0; i < 60; i += 1) {
    const x = -2600 + rnd() * 6200;
    const h = 190 + rnd() * 210;
    drawTreeBlob(ctx, x, 1350 + rnd() * 150, h, Math.floor(rnd() * 99999) + 5, FOREST_TINTS[Math.floor(rnd() * FOREST_TINTS.length)], 0.82);
  }
  // 云气多层（第一层较薄，压在山脚）
  for (let i = 0; i < 34; i += 1) {
    const x = -2700 + rnd() * 6200;
    const y = 1180 + rnd() * 170;
    softBlob(ctx, x, y, 220 + rnd() * 320, 42 + rnd() * 62, SONG.mist, 0.32 + rnd() * 0.28);
  }
  // 云上露出的几组松梢
  const tops = [
    [-1660, 1290, 300, 5401, 'blue'], [-1320, 1310, 280, 5402, 'green'], [480, 1320, 300, 5403, 'green'],
    [1660, 1300, 300, 5404, 'blue'], [2180, 1310, 280, 5405, 'warm'], [2860, 1290, 320, 5406, 'green'],
  ];
  for (const [x, by, h, seed, hue] of tops) drawDetailedPine(ctx, x, by + h * 0.5, h, seed, { hue, lean: 0.2, firstSide: 1 });
  for (let i = 0; i < 24; i += 1) {
    const x = -2500 + rnd() * 6000;
    softBlob(ctx, x, 1300 + rnd() * 110, 180 + rnd() * 240, 36 + rnd() * 44, SONG.mist, 0.32 + rnd() * 0.3);
  }
  // 最底部的深色近景
  const g = ctx.createLinearGradient(0, 1380, 0, 1560);
  g.addColorStop(0, 'rgba(38,78,70,0)');
  g.addColorStop(0.55, 'rgba(30,66,60,0.55)');
  g.addColorStop(1, 'rgba(24,52,50,0.9)');
  ctx.fillStyle = g;
  ctx.fillRect(-2950, 1380, 6800, 200);
}

// ---------------------------------------------------------------------------
// 主世界画家与缓存
// ---------------------------------------------------------------------------

export const PANO_EXT = Object.freeze({ x0: -3100, x1: 3800, y0: -1900, y1: 1500, scale: 0.5 });
export const NEAR_EXT = Object.freeze({ x0: -900, x1: 1650, y0: -180, y1: 1040, scale: 1.0 });

/** 绘制主世界静态画稿（远层不在此函数内）。ctx 需处于世界坐标。 */
export function paintMainWorld(ctx) {
  paintHills(ctx);
  paintHillTrees(ctx);
  paintMassifBands(ctx);
  paintMassifShade(ctx);
  paintMassifOutlines(ctx);
  paintMassifCracksAndTexture(ctx);
  paintMassifMist(ctx);
  paintWaterfall(ctx);
  paintStream(ctx);
  paintLedgePines(ctx);
  // —— S 形大坡：山体体量 → 坡面林泉 → 路后松 → 石径 → 路旁草石 → 坡面树 → 亭与行旅 → 前景大松 → 云海
  paintGround(ctx);
  paintSlopeForest(ctx);
  paintBackPines(ctx);
  paintRoad(ctx);
  paintGroundDetails(ctx);
  paintPavilionScene(ctx);
  paintForegroundPines(ctx);
  paintCloudSea(ctx);
}

function paintMassifCracksAndTexture(ctx) {
  paintMassifTexture(ctx);
  paintMassifCrags(ctx);
}

function createCanvas2D(width, height) {
  try {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      return c;
    }
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(width, height);
    }
  } catch (err) {
    return null;
  }
  return null;
}

function renderCache(ext, painter) {
  const w = Math.ceil((ext.x1 - ext.x0) * ext.scale);
  const h = Math.ceil((ext.y1 - ext.y0) * ext.scale);
  const canvas = createCanvas2D(w, h);
  if (!canvas) return null;
  let c;
  try { c = canvas.getContext('2d'); } catch (err) { c = null; }
  if (!c) return null;
  c.save();
  c.setTransform(ext.scale, 0, 0, ext.scale, -ext.x0 * ext.scale, -ext.y0 * ext.scale);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  try {
    painter(c);
  } catch (err) {
    c.restore();
    throw err;
  }
  c.restore();
  return canvas;
}

let _songCache = null;
export function getSongCaches() {
  if (_songCache) return _songCache;
  const cache = { far: null, pano: null, near: null, ok: false };
  try {
    cache.far = renderCache(FAR_EXT, paintFarLayer);
    cache.pano = renderCache(PANO_EXT, paintMainWorld);
    cache.near = renderCache(NEAR_EXT, paintMainWorld);
  } catch (err) {
    cache.far = null; cache.pano = null; cache.near = null;
  }
  cache.ok = Boolean(cache.far && cache.pano && cache.near);
  _songCache = cache;
  return cache;
}

/** 测试用：丢弃缓存。 */
export function resetSongCaches() { _songCache = null; }

// ---------------------------------------------------------------------------
// 动态层：流动的云雾、飞瀑水纹、溪水、飞鸟（仍在世界坐标内绘制）
// ---------------------------------------------------------------------------

const MIST_BANDS = [
  { x: 40, y: 330, rx: 380, ry: 44, vx: 22, a: 0.3 },
  { x: 780, y: 262, rx: 420, ry: 50, vx: -16, a: 0.32 },
  { x: 1350, y: 420, rx: 360, ry: 42, vx: 20, a: 0.3 },
  { x: 380, y: 590, rx: 460, ry: 52, vx: 14, a: 0.3 },
  { x: 1040, y: 640, rx: 420, ry: 48, vx: -18, a: 0.32 },
  { x: -700, y: 620, rx: 480, ry: 58, vx: 24, a: 0.36 },
  { x: 2100, y: 630, rx: 480, ry: 56, vx: 18, a: 0.36 },
  { x: -1600, y: 420, rx: 460, ry: 54, vx: 16, a: 0.34 },
  { x: 2700, y: 360, rx: 420, ry: 48, vx: -16, a: 0.32 },
];

let _mistSprite;
export function getMistSprite() {
  if (_mistSprite !== undefined) return _mistSprite;
  try {
    const sp = createCanvas2D(256, 128);
    if (!sp) { _mistSprite = null; return null; }
    const g = sp.getContext('2d');
    if (!g) { _mistSprite = null; return null; }
    g.save();
    g.translate(128, 64);
    g.scale(128, 64);
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    rg.addColorStop(0, hexAlpha(SONG.mist, 1));
    rg.addColorStop(0.56, hexAlpha(SONG.mist, 0.62));
    rg.addColorStop(1, hexAlpha(SONG.mist, 0));
    g.fillStyle = rg;
    g.beginPath();
    g.arc(0, 0, 1, 0, TAU);
    g.fill();
    g.restore();
    _mistSprite = sp;
    return sp;
  } catch (err) {
    _mistSprite = null;
    return null;
  }
}

function mistBlob(ctx, cx, cy, rx, ry, alpha) {
  if (!(rx > 0) || !(ry > 0) || !(alpha > 0)) return;
  const sp = getMistSprite();
  if (sp) {
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.drawImage(sp, cx - rx, cy - ry, rx * 2, ry * 2);
    ctx.restore();
  } else {
    softBlob(ctx, cx, cy, rx, ry, SONG.mist, alpha);
  }
}

export function paintSongMist(ctx, local, zoom, heroWorldX) {
  const t = local;
  for (let i = 0; i < MIST_BANDS.length; i += 1) {
    const m = MIST_BANDS[i];
    const cx = m.x + m.vx * (t - 3) + Math.sin(t * 0.5 + i * 1.7) * 26;
    const cy = m.y + Math.sin(t * 0.42 + i * 1.3) * 8;
    mistBlob(ctx, cx, cy, m.rx, m.ry, m.a);
  }
  // 云雾让路：拉远时在骑行的小鹈鹕两侧分开一缕雾
  if (zoom < 0.72) {
    const k = clamp((0.72 - zoom) / 0.4, 0, 1);
    const cy = 842 - 58 * zoom - 8;
    const spread = 70 + 40 * zoom + Math.sin(t * 0.9) * 8;
    mistBlob(ctx, heroWorldX - spread - 70, cy + 6, 130, 26, 0.34 * k);
    mistBlob(ctx, heroWorldX + spread + 80, cy - 4, 140, 28, 0.34 * k);
    mistBlob(ctx, heroWorldX, cy + 40, 160, 22, 0.22 * k);
  }
}

function mod1(v) { const r = v % 1; return r < 0 ? r + 1 : r; }

export function paintSongFlow(ctx, local) {
  // 瀑布飞珠：沿水帘向下滚动的高光短线（local 可为 -3..9：所有相位必须取非负模）
  ctx.save();
  ctx.lineCap = 'round';
  const y0 = massifTopY(FALL.topX) + 26;
  const y1 = FALL.yEnd - 10;
  for (let i = 0; i < 18; i += 1) {
    const phase = mod1(i * 0.137 + local * 0.33);
    const span = (y1 - y0) * 0.1;
    const ya = y0 + phase * (y1 - y0 - span);
    const off = Math.sin(i * 2.3) * 0.72;
    const pts = [];
    for (let k = 0; k <= 3; k += 1) {
      const y = ya + (span * k) / 3;
      pts.push({ x: waterfallCenter(y) + off * waterfallHalfWidth(y) * 0.8 + Math.sin(y * 0.05 + i) * 1.4, y });
    }
    ctx.strokeStyle = 'rgba(255,255,248,' + (0.45 + 0.4 * Math.sin(phase * Math.PI)).toFixed(3) + ')';
    ctx.lineWidth = 1.5 + (i % 3) * 0.7;
    ctx.beginPath();
    tracePolyline(ctx, pts, false);
    ctx.stroke();
  }
  // 水潭涟漪：缓慢呼吸的椭圆（半径 clamp 为正）
  for (let i = 0; i < 3; i += 1) {
    const ph = mod1(local * 0.42 + i * 0.33);
    const rx = Math.max(8, 26 + ph * 46);
    const ry = Math.max(2, 5 + ph * 10);
    ctx.strokeStyle = 'rgba(252,252,244,' + (0.42 * (1 - ph)).toFixed(3) + ')';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(FALL.poolX + 22, FALL.poolY + 10, rx, ry, -0.05, 0, TAU);
    ctx.stroke();
  }
  // 溪水白沫顺流而下（索引 clamp）
  const n = STREAM_PTS.length;
  for (let i = 0; i < 9; i += 1) {
    const u = mod1(i / 9 + local * 0.09);
    const idx = Math.max(0, Math.min(n - 1, Math.floor(u * (n - 1))));
    const p = STREAM_PTS[idx];
    if (!p) continue;
    const w = (2.6 + 7.5 * Math.pow(u, 0.9)) * 0.46;
    ctx.fillStyle = 'rgba(252,253,246,0.7)';
    ctx.beginPath();
    ctx.ellipse(p.x + Math.sin(i * 1.8) * w, p.y, 2.2 + (i % 3), 1.4, 0.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function paintSongBirds(ctx, local) {
  ctx.save();
  ctx.strokeStyle = hexAlpha(SONG.inkSoft, 0.64);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const birds = [
    [980, -1660, 22, 0.0], [1046, -1622, 16, 1.3], [1110, -1684, 18, 2.4], [1190, -1650, 13, 3.1],
  ];
  for (let i = 0; i < birds.length; i += 1) {
    const [bx, by, s, ph] = birds[i];
    const x = bx + (local - 3) * 16 + Math.sin(local * 0.5 + i) * 8;
    const y = by + Math.sin(local * 0.9 + i * 1.4) * 6;
    const flap = Math.sin(local * 5.2 + ph) * 0.55;
    ctx.lineWidth = Math.max(1.6, s * 0.12);
    ctx.beginPath();
    ctx.moveTo(x - s, y - s * (0.28 + flap) * 0.9);
    ctx.quadraticCurveTo(x - s * 0.4, y - s * (0.52 - flap * 0.3), x, y);
    ctx.quadraticCurveTo(x + s * 0.45, y - s * (0.5 - flap * 0.4), x + s, y - s * (0.24 + flap) * 0.9);
    ctx.stroke();
  }
  ctx.restore();
}
