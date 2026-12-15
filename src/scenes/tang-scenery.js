/**
 * 唐代白描 · 世界层景物：重檐殿宇、祥云、垂柳、丝绸彩带、坡石游丝路。
 * 全部为程序化白描墨线，固定种子生成静态形态，时间只驱动飘动相位。
 */

import { TAU, clamp, hash2, lerp, quadraticPoint, sampleCubic, seededRandom, smoothstep, tracePolyline } from '../kit/index.js';
import {
  TANG, brushStroke, circlePts, cloudTang, ellipsePts, inkLeaf, inkLine, inkShape,
} from './tang-ink.js';

// ---------------------------------------------------------------------------
// 重檐殿宇（淡墨虚勾）
// ---------------------------------------------------------------------------
function roofShape(ctx, cx, yEave, halfW, rise, o = {}) {
  const { color = TANG.inkLight, alpha = 0.72, width = 2.8, fill = 'rgba(104,80,46,0.10)', tileLines = true, washAlpha = 1 } = o;
  const yTop = yEave - rise;
  const L = { x: cx - halfW, y: yEave - rise * 0.2 };
  const R = { x: cx + halfW, y: yEave - rise * 0.2 };
  const eaveL = { x: cx - halfW * 0.84, y: yEave };
  const eaveR = { x: cx + halfW * 0.84, y: yEave };
  const ridgeL = { x: cx - halfW * 0.38, y: yTop };
  const ridgeR = { x: cx + halfW * 0.38, y: yTop };
  // 屋面轮廓（上坡 + 檐口）
  const topCurveL = [L, { x: cx - halfW * 0.76, y: yEave - rise * 0.36 }, { x: cx - halfW * 0.58, y: yEave - rise * 0.74 }, ridgeL];
  const topCurveR = [ridgeR, { x: cx + halfW * 0.58, y: yEave - rise * 0.74 }, { x: cx + halfW * 0.76, y: yEave - rise * 0.36 }, R];
  const underside = [eaveR, { x: cx + halfW * 0.45, y: yEave + 1.8 }, { x: cx, y: yEave + 2.4 }, { x: cx - halfW * 0.45, y: yEave + 1.8 }, eaveL];
  // 填淡墨（屋檐下的阴影/屋面）
  ctx.save(); ctx.globalAlpha *= alpha * washAlpha;
  const poly = [];
  const push = (arr) => { for (const p of arr) poly.push(p); };
  push(sampleCubic(L, topCurveL[1], topCurveL[2], ridgeL, 7));
  poly.push(ridgeR);
  push(sampleCubic(ridgeR, topCurveR[1], topCurveR[2], R, 7));
  push(sampleCubic(R, { x: cx + halfW * 0.9, y: yEave - rise * 0.04 }, eaveR, eaveR, 4).slice(1));
  poly.push({ x: cx, y: yEave + 2.2 }, eaveL);
  push(sampleCubic(eaveL, eaveL, { x: cx - halfW * 0.9, y: yEave - rise * 0.04 }, L, 4).slice(1));
  ctx.fillStyle = fill; ctx.beginPath(); tracePolyline(ctx, poly, true); ctx.fill();
  ctx.restore();
  // 上坡脊线
  brushStroke(ctx, topCurveL, { width, color, alpha, min: 0.35, power: 0.45 });
  brushStroke(ctx, topCurveR, { width, color, alpha, min: 0.35, power: 0.45 });
  brushStroke(ctx, [ridgeL, { x: cx, y: yTop - 2.6 }, ridgeR], { width: width * 1.1, color, alpha, min: 0.5, power: 0.4 });
  // 檐口
  inkLine(ctx, underside, { width: width * 0.75, color, alpha: alpha * 0.86, smooth: true, perSegment: 6 });
  // 檐角起翘
  brushStroke(ctx, [L, { x: cx - halfW * 1.05, y: yEave - rise * 0.12 }, { x: cx - halfW * 1.09, y: yEave - rise * 0.3 }], { width: width * 0.75, color, alpha, min: 0.2, power: 0.6 });
  brushStroke(ctx, [R, { x: cx + halfW * 1.05, y: yEave - rise * 0.12 }, { x: cx + halfW * 1.09, y: yEave - rise * 0.3 }], { width: width * 0.75, color, alpha, min: 0.2, power: 0.6 });
  // 鸱吻
  brushStroke(ctx, [ridgeL, { x: ridgeL.x - 4, y: yTop - 8 }, { x: ridgeL.x + 1, y: yTop - 13 }, { x: ridgeL.x + 6, y: yTop - 9 }], { width: width * 0.8, color, alpha, min: 0.3, power: 0.5 });
  brushStroke(ctx, [ridgeR, { x: ridgeR.x + 4, y: yTop - 8 }, { x: ridgeR.x - 1, y: yTop - 13 }, { x: ridgeR.x - 6, y: yTop - 9 }], { width: width * 0.8, color, alpha, min: 0.3, power: 0.5 });
  // 瓦垄
  if (tileLines) {
    for (let k = -4; k <= 4; k += 1) {
      if (k === 0) continue;
      const sx = cx + k * halfW * 0.085; const sy = yTop + Math.abs(k) * rise * 0.02;
      const ex = cx + k * halfW * 0.205; const ey = yEave - 4 + Math.abs(k) * 1.2;
      inkLine(ctx, [{ x: sx, y: sy }, { x: (sx + ex) / 2 + k * 1.6, y: (sy + ey) / 2 + 3 }, { x: ex, y: ey }], { width: 1.05, color, alpha: alpha * 0.36, perSegment: 4 });
    }
  }
  // 檐下小瓦当圆点
  for (let k = -6; k <= 6; k += 1) {
    const ex = cx + k * halfW * 0.13;
    const ey = yEave + 1.6 - Math.pow(Math.abs(k) / 6, 2) * 3.0;
    ctx.save(); ctx.globalAlpha *= alpha * 0.5; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(ex, ey, 1.35, 0, TAU); ctx.fill(); ctx.restore();
  }
}

/**
 * 盛唐重檐殿宇。cx 为殿身中心，baseY 为台基底线，w 为殿身宽，h 为总高（含屋顶）。
 */
export function drawTangHall(ctx, cx, baseY, w, h, o = {}) {
  const { alpha = 0.72, color = TANG.inkLight, tone = 1 } = o;
  const wash = 'rgba(104,80,46,' + (0.075 * tone).toFixed(3) + ')';
  const washDeep = 'rgba(92,70,40,' + (0.12 * tone).toFixed(3) + ')';
  ctx.save();
  // —— 台基
  const baseH = h * 0.1;
  const yPlat = baseY - baseH;
  const halfW = w * 0.5;
  inkShape(ctx, [{ x: cx - halfW * 1.2, y: yPlat }, { x: cx + halfW * 1.2, y: yPlat }, { x: cx + halfW * 1.26, y: baseY }, { x: cx - halfW * 1.26, y: baseY }], {
    fill: wash, stroke: color, lineWidth: 2.2, alpha: alpha * 0.9, smooth: false, perSegment: 4, strokeAlpha: 0.8,
  });
  inkLine(ctx, [{ x: cx - halfW * 1.22, y: yPlat + baseH * 0.45 }, { x: cx + halfW * 1.22, y: yPlat + baseH * 0.45 }], { width: 1.2, color, alpha: alpha * 0.55 });
  // 栏杆望柱
  for (let i = -9; i <= 9; i += 1) {
    if (Math.abs(i) <= 2) continue;
    const px = cx + i * halfW * 0.128;
    inkLine(ctx, [{ x: px, y: yPlat }, { x: px, y: yPlat - h * 0.045 }], { width: 1.5, color, alpha: alpha * 0.72 });
    ctx.save(); ctx.globalAlpha *= alpha * 0.72; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(px, yPlat - h * 0.05, 1.7, 0, TAU); ctx.fill(); ctx.restore();
  }
  inkLine(ctx, [{ x: cx - halfW * 1.16, y: yPlat - h * 0.026 }, { x: cx - halfW * 0.26, y: yPlat - h * 0.026 }], { width: 1.3, color, alpha: alpha * 0.6 });
  inkLine(ctx, [{ x: cx + halfW * 0.26, y: yPlat - h * 0.026 }, { x: cx + halfW * 1.16, y: yPlat - h * 0.026 }], { width: 1.3, color, alpha: alpha * 0.6 });
  // 正中踏跺（台阶）
  for (let i = 0; i < 5; i += 1) {
    const yy = yPlat + (baseH * (i + 0.6)) / 5;
    const ww = halfW * (0.24 - i * 0.016);
    inkLine(ctx, [{ x: cx - ww, y: yy }, { x: cx + ww, y: yy }], { width: 1.3, color, alpha: alpha * 0.62 });
  }
  inkLine(ctx, [{ x: cx - halfW * 0.24, y: yPlat }, { x: cx - halfW * 0.19, y: baseY }], { width: 1.4, color, alpha: alpha * 0.6 });
  inkLine(ctx, [{ x: cx + halfW * 0.24, y: yPlat }, { x: cx + halfW * 0.19, y: baseY }], { width: 1.4, color, alpha: alpha * 0.6 });

  // —— 殿身（下层）
  const yEave1 = baseY - h * 0.43;
  inkShape(ctx, [{ x: cx - halfW * 0.88, y: yEave1 }, { x: cx + halfW * 0.88, y: yEave1 }, { x: cx + halfW * 0.88, y: yPlat - h * 0.03 }, { x: cx - halfW * 0.88, y: yPlat - h * 0.03 }], {
    fill: washDeep, stroke: null, alpha: alpha * 0.9, smooth: false,
  });
  // 檐柱
  const cols = 7;
  for (let i = 0; i < cols; i += 1) {
    const t = cols === 1 ? 0.5 : i / (cols - 1);
    const px = cx + lerp(-halfW * 0.82, halfW * 0.82, t);
    inkLine(ctx, [{ x: px, y: yPlat - h * 0.03 }, { x: px, y: yEave1 }], { width: 3.0, color, alpha: alpha * 0.82 });
    inkLine(ctx, [{ x: px + 3.2, y: yPlat - h * 0.03 }, { x: px + 3.2, y: yEave1 }], { width: 1.0, color, alpha: alpha * 0.42 });
    // 柱础
    inkLine(ctx, [{ x: px - 5, y: yPlat - h * 0.03 }, { x: px + 8, y: yPlat - h * 0.03 }], { width: 2.4, color, alpha: alpha * 0.8 });
  }
  // 窗棂与门
  for (let i = 0; i < cols - 1; i += 1) {
    const xa = cx + lerp(-halfW * 0.82, halfW * 0.82, i / (cols - 1)) + 6;
    const xb = cx + lerp(-halfW * 0.82, halfW * 0.82, (i + 1) / (cols - 1)) - 6;
    const isDoor = i === 3;
    const top = yPlat - h * 0.03 - (isDoor ? h * 0.25 : h * 0.2);
    inkLine(ctx, [{ x: xa, y: top }, { x: xa, y: yEave1 - h * 0.075 }], { width: 1.15, color, alpha: alpha * 0.5 });
    inkLine(ctx, [{ x: xb, y: top }, { x: xb, y: yEave1 - h * 0.075 }], { width: 1.15, color, alpha: alpha * 0.5 });
    inkLine(ctx, [{ x: xa, y: top }, { x: xb, y: top }], { width: 1.15, color, alpha: alpha * 0.5 });
    const step = isDoor ? h * 0.065 : h * 0.05;
    for (let yy = top + step; yy < yEave1 - h * 0.085; yy += step) {
      inkLine(ctx, [{ x: xa, y: yy }, { x: xb, y: yy }], { width: 0.95, color, alpha: alpha * 0.34 });
    }
    if (!isDoor) {
      inkLine(ctx, [{ x: (xa + xb) / 2, y: top }, { x: (xa + xb) / 2, y: yEave1 - h * 0.085 }], { width: 0.95, color, alpha: alpha * 0.34 });
    }
  }
  // 斗拱带
  const bandY = yEave1 - h * 0.078;
  inkLine(ctx, [{ x: cx - halfW * 0.92, y: bandY }, { x: cx + halfW * 0.92, y: bandY }], { width: 1.8, color, alpha: alpha * 0.72 });
  inkLine(ctx, [{ x: cx - halfW * 0.94, y: yEave1 - h * 0.005 }, { x: cx + halfW * 0.94, y: yEave1 - h * 0.005 }], { width: 2.0, color, alpha: alpha * 0.8 });
  for (let i = -11; i <= 11; i += 1) {
    const bx = cx + i * halfW * 0.084;
    inkLine(ctx, [{ x: bx - 4, y: bandY + h * 0.028 }, { x: bx + 4, y: bandY + h * 0.028 }], { width: 1.8, color, alpha: alpha * 0.66 });
    inkLine(ctx, [{ x: bx, y: bandY + h * 0.008 }, { x: bx, y: bandY + h * 0.05 }], { width: 1.4, color, alpha: alpha * 0.55 });
  }

  // —— 下檐
  roofShape(ctx, cx, yEave1, w * 0.64, h * 0.14, { color, alpha, width: 2.8, fill: wash });

  // —— 上层殿身
  const yEave2 = baseY - h * 0.72;
  const topRoofRise = h * 0.28;
  inkShape(ctx, [{ x: cx - halfW * 0.5, y: yEave2 }, { x: cx + halfW * 0.5, y: yEave2 }, { x: cx + halfW * 0.42, y: yEave1 - h * 0.125 }, { x: cx - halfW * 0.42, y: yEave1 - h * 0.125 }], {
    fill: washDeep, stroke: null, alpha: alpha * 0.9, smooth: false,
  });
  for (let i = 0; i < 5; i += 1) {
    const px = cx + lerp(-halfW * 0.4, halfW * 0.4, i / 4);
    inkLine(ctx, [{ x: px, y: yEave1 - h * 0.11 }, { x: px, y: yEave2 }], { width: 2.4, color, alpha: alpha * 0.78 });
  }
  // 匾额
  inkShape(ctx, [{ x: cx - 15, y: yEave2 + h * 0.03 }, { x: cx + 15, y: yEave2 + h * 0.03 }, { x: cx + 15, y: yEave2 + h * 0.105 }, { x: cx - 15, y: yEave2 + h * 0.105 }], { fill: 'rgba(238,224,196,0.55)', stroke: color, lineWidth: 1.7, alpha: alpha * 0.85, smooth: false });
  for (let i = 0; i < 3; i += 1) inkLine(ctx, [{ x: cx - 8 + i * 8, y: yEave2 + h * 0.05 }, { x: cx - 8 + i * 8, y: yEave2 + h * 0.088 }], { width: 1.4, color, alpha: alpha * 0.55 });
  inkLine(ctx, [{ x: cx - halfW * 0.54, y: yEave2 - h * 0.012 }, { x: cx + halfW * 0.54, y: yEave2 - h * 0.012 }], { width: 2.0, color, alpha: alpha * 0.82 });
  // —— 上檐大屋顶
  roofShape(ctx, cx, yEave2, w * 0.52, topRoofRise, { color, alpha, width: 3.0, fill: wash });
  // 宝顶
  inkLine(ctx, [{ x: cx, y: yEave2 - topRoofRise }, { x: cx, y: yEave2 - topRoofRise - 8 }], { width: 2.2, color, alpha: alpha * 0.85 });
  ctx.save(); ctx.globalAlpha *= alpha * 0.85; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, yEave2 - topRoofRise - 11, 2.8, 0, TAU); ctx.fill(); ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 垂柳
// ---------------------------------------------------------------------------
function makeWillowSpec(seed, x, groundY, height, lean = 0) {
  const rnd = seededRandom(seed);
  const trunkTop = { x: x + lean + (rnd() - 0.5) * 10, y: groundY - height * 0.56 };
  const trunk = [
    { x, y: groundY },
    { x: x + lean * 0.22 + (rnd() - 0.5) * 6, y: groundY - height * 0.16 },
    { x: x + lean * 0.56 + (rnd() - 0.5) * 8, y: groundY - height * 0.36 },
    { x: trunkTop.x, y: trunkTop.y },
  ];
  const branchDirs = [
    { dx: -1.0, dy: -0.16, len: height * 0.37 },
    { dx: -0.74, dy: -0.5, len: height * 0.4 },
    { dx: -0.32, dy: -0.86, len: height * 0.4 },
    { dx: 0.2, dy: -0.9, len: height * 0.42 },
    { dx: 0.64, dy: -0.62, len: height * 0.4 },
    { dx: 0.98, dy: -0.24, len: height * 0.37 },
  ];
  const branches = branchDirs.map((b, bi) => {
    const bx = trunkTop.x + (rnd() - 0.5) * 8;
    const by = trunkTop.y + 5 + bi * 1.4;
    const len = b.len * (0.86 + rnd() * 0.3);
    const tip = { x: bx + b.dx * len, y: by + b.dy * len * 0.8 + rnd() * 10 };
    const mid = { x: bx + b.dx * len * 0.46, y: by + b.dy * len * 0.74 - 10 };
    const pts = [{ x: bx, y: by }, mid, tip];
    const sts = [0.46, 0.72, 0.97];
    const strands = [];
    for (let si = 0; si < sts.length; si += 1) {
      const st = sts[si];
      const anchor = quadraticPoint(pts[0], mid, tip, st);
      const drop = height * (0.5 + rnd() * 0.3) * (si === 0 ? 0.8 : 1);
      const out = (rnd() - 0.5) * 20 + (b.dx > 0 ? 1 : -1) * (5 + rnd() * 12) + (si === 2 ? b.dx * 12 : 0);
      const phase = rnd() * TAU;
      const leaves = [];
      const leafCount = 11 + Math.floor(rnd() * 4);
      for (let li = 0; li < leafCount; li += 1) {
        const lt = 0.12 + (li / leafCount) * 0.86;
        const side = li % 2 === 0 ? 1 : -1;
        leaves.push({ t: lt, side, len: 11 + rnd() * 7, wid: 2.4 + rnd() * 1.1, a: rnd() * 0.5, w: rnd() });
      }
      strands.push({ anchor, out, drop, phase, leaves, sway: 6 + rnd() * 7 });
    }
    return { pts, strands, tip };
  });
  return { seed, x, groundY, height, lean, trunk, trunkTop, branches };
}

const WILLOWS = [
  makeWillowSpec('tang-willow-A', -292, 846, 468, 18),
  makeWillowSpec('tang-willow-B', 42, 846, 408, -12),
  makeWillowSpec('tang-willow-C', 1270, 846, 456, -16),
];

function strandCurve(anchor, out, drop, phase, time, sway) {
  const swayNow = Math.sin(time * 1.15 + phase) * sway + Math.sin(time * 0.63 + phase * 1.7) * sway * 0.5;
  const pts = [];
  const n = 9;
  for (let i = 0; i <= n; i += 1) {
    const s = i / n;
    const x = anchor.x + out * Math.pow(s, 1.45) + swayNow * s * s;
    const y = anchor.y + drop * (0.42 * s + 0.58 * s * s) + Math.sin(s * 2.2 + phase) * 3 * s;
    pts.push({ x, y });
  }
  return pts;
}

export function drawWillow(ctx, spec, t, o = {}) {
  const { alpha = 0.82, color = TANG.inkMid, leafColor = TANG.inkMid, dark = TANG.ink } = o;
  const { x, groundY, height, trunk, trunkTop, branches } = spec;
  ctx.save();
  ctx.globalAlpha *= alpha;
  // 树干：三段粗细递减的兰叶描
  brushStroke(ctx, trunk.slice(0, 3), { width: 14.5, color: dark, alpha: 0.9, min: 0.4, power: 0.34, pressurePhase: 0.2 });
  brushStroke(ctx, trunk.slice(1, 4), { width: 9.0, color: dark, alpha: 0.9, min: 0.36, power: 0.4 });
  // 树皮纹与节疤
  for (let i = 0; i < 4; i += 1) {
    const a = quadraticPoint(trunk[0], trunk[1], trunk[2], 0.24 + i * 0.14);
    inkLine(ctx, [{ x: a.x - 3, y: a.y }, { x: a.x + 2.4, y: a.y - 10 }, { x: a.x + 1.6, y: a.y - 16 }], { width: 1.3, color, alpha: 0.55 });
  }
  // 主枝：六枝舒展
  for (let bi = 0; bi < branches.length; bi += 1) {
    const br = branches[bi];
    const sway = Math.sin(t * 1.0 + bi * 1.3) * 2.2;
    const pts = [{ ...br.pts[0] }, { x: br.pts[1].x + sway * 0.5, y: br.pts[1].y }, { x: br.pts[2].x + sway, y: br.pts[2].y }];
    brushStroke(ctx, pts, { width: 5.0, color: dark, alpha: 0.82, min: 0.2, power: 0.55 });
    // 垂条
    for (let si = 0; si < br.strands.length; si += 1) {
      const st = br.strands[si];
      const curve = strandCurve(st.anchor, st.out, st.drop, st.phase, t, st.sway);
      brushStroke(ctx, curve, { width: 1.95, color, alpha: 0.66, min: 0.24, power: 0.55, perSegment: 4 });
      // 沿垂条排布柳叶（每节两片，交错下垂）
      for (let li = 0; li < st.leaves.length; li += 1) {
        const lf = st.leaves[li];
        const f = lf.t * (curve.length - 1);
        const idx = Math.min(curve.length - 2, Math.floor(f));
        const frac = f - idx;
        const px = lerp(curve[idx].x, curve[idx + 1].x, frac);
        const py = lerp(curve[idx].y, curve[idx + 1].y, frac);
        const tang = Math.atan2(curve[idx + 1].y - curve[idx].y, curve[idx + 1].x - curve[idx].x);
        const ang = tang + lf.side * (0.5 + lf.a * 0.5);
        inkLeaf(ctx, px + Math.cos(tang + lf.side * 1.45) * 4.2, py + Math.sin(tang + lf.side * 1.45) * 4.2, lf.len, lf.wid, ang, { color: lf.w < 0.28 ? dark : leafColor, alpha: 0.68 });
      }
    }
    // 枝梢嫩叶一小簇
    for (let k = 0; k < 3; k += 1) {
      inkLeaf(ctx, br.tip.x + (k - 1) * 5, br.tip.y + 4, 12, 2.8, Math.PI / 2 + (k - 1) * 0.5, { color: leafColor, alpha: 0.62 });
    }
  }
  // 根部石块 / 草
  brushStroke(ctx, [{ x: x - 24, y: groundY + 2 }, { x: x - 8, y: groundY - 5 }, { x: x + 12, y: groundY - 2 }, { x: x + 30, y: groundY + 3 }], { width: 4.4, color: dark, alpha: 0.6, min: 0.2, power: 0.6 });
  ctx.restore();
}

export function drawAllWillows(ctx, t) {
  for (let i = 0; i < WILLOWS.length; i += 1) {
    drawWillow(ctx, WILLOWS[i], t, { alpha: i === 2 ? 0.72 : 0.82 });
  }
}

// ---------------------------------------------------------------------------
// 空中翻飞的长绸带（世界层）
// ---------------------------------------------------------------------------
export function drawTangStreamer(ctx, t, o = {}) {
  const {
    x0 = -480, x1 = 1560, y0 = 250, amp = 42, k1 = 0.0055, k2 = 0.013, baseW = 24, speed = 1.15, phase = 0,
    color = TANG.azure, washAlpha = 0.2, edgeColor = TANG.inkMid, edgeAlpha = 0.62, amp2 = 14,
  } = o;
  const n = 46;
  const center = [];
  for (let i = 0; i <= n; i += 1) {
    const x = lerp(x0, x1, i / n);
    const y = y0 + amp * Math.sin(x * k1 + t * speed + phase) + amp2 * Math.sin(x * k2 - t * speed * 0.8 + phase * 1.7);
    center.push({ x, y });
  }
  const left = []; const right = [];
  for (let i = 0; i < center.length; i += 1) {
    const p = center[i];
    const prev = center[Math.max(0, i - 1)]; const next = center[Math.min(center.length - 1, i + 1)];
    let tx = next.x - prev.x; let ty = next.y - prev.y; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = -ty; const ny = tx;
    const tt = i / (center.length - 1);
    const band = baseW * (0.34 + 0.66 * Math.pow(Math.sin(Math.PI * tt), 0.5)) * (0.72 + 0.28 * Math.sin(tt * 38 + t * 1.4 + phase));
    left.push({ x: p.x + nx * band * 0.5, y: p.y + ny * band * 0.5 });
    right.push({ x: p.x - nx * band * 0.5, y: p.y - ny * band * 0.5 });
  }
  // 淡彩晕染
  ctx.save();
  ctx.globalAlpha *= washAlpha;
  ctx.fillStyle = color;
  ctx.beginPath(); tracePolyline(ctx, left, false);
  for (let i = right.length - 1; i >= 0; i -= 1) ctx.lineTo(right[i].x, right[i].y);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // 两侧墨边（游丝）与中褶
  inkLine(ctx, left, { width: 1.9, color: edgeColor, alpha: edgeAlpha, smooth: false });
  inkLine(ctx, right, { width: 1.9, color: edgeColor, alpha: edgeAlpha, smooth: false });
  const fold = []; for (let i = 0; i < center.length; i += 1) fold.push({ x: lerp(center[i].x, left[i].x, 0.5) + 1, y: lerp(center[i].y, left[i].y, 0.5) });
  inkLine(ctx, fold, { width: 1.05, color: edgeColor, alpha: edgeAlpha * 0.45, smooth: false, dash: [16, 9], dashOffset: -t * 18 });
  // 末端点金
  ctx.save(); ctx.globalAlpha *= 0.7; ctx.fillStyle = color;
  for (const p of [center[0], center[center.length - 1]]) { ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, TAU); ctx.fill(); }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 坡石与游丝描路面
// ---------------------------------------------------------------------------
function makeRocks() {
  const rnd = seededRandom('tang-rocks-750');
  const specs = [
    { x: -228, y: 902, rx: 62, ry: 30 },
    { x: 150, y: 890, rx: 40, ry: 21 },
    { x: 588, y: 928, rx: 46, ry: 24 },
    { x: 1018, y: 894, rx: 50, ry: 26 },
    { x: 1338, y: 918, rx: 72, ry: 34 },
    { x: 1838, y: 900, rx: 58, ry: 28 },
    { x: -820, y: 900, rx: 56, ry: 28 },
  ];
  return specs.map((sp, si) => {
    const pts = [];
    const m = 12;
    for (let i = 0; i < m; i += 1) {
      const a = (i / m) * TAU;
      const jag = 0.78 + rnd() * 0.42;
      pts.push({ x: sp.x + Math.cos(a) * sp.rx * jag, y: sp.y + Math.sin(a) * sp.ry * jag });
    }
    const cun = [];
    for (let i = 0; i < 8; i += 1) {
      const a = Math.PI * (0.12 + rnd() * 0.76);
      const rad = rnd() * 0.78;
      const cx = sp.x + Math.cos(a) * sp.rx * rad; const cy = sp.y - Math.sin(a) * sp.ry * rad * 0.9;
      cun.push({ x: cx, y: cy, len: 8 + rnd() * 9, a: -0.5 - rnd() * 0.6 });
    }
    return { ...sp, pts, cun };
  });
}
const ROCKS = makeRocks();

function drawRock(ctx, rock, i) {
  ctx.save();
  inkShape(ctx, rock.pts, { fill: 'rgba(214,193,155,0.9)', stroke: null, alpha: 0.92, smooth: true, perSegment: 6 });
  brushStroke(ctx, rock.pts, { width: 3.4, color: TANG.inkMid, alpha: 0.82, closed: true, perSegment: 6, min: 0.4, pressureTurns: 1.3, pressurePhase: 0.6 + i });
  // 皴
  for (let k = 0; k < rock.cun.length; k += 1) {
    const c = rock.cun[k];
    inkLine(ctx, [{ x: c.x, y: c.y }, { x: c.x + Math.cos(c.a) * c.len * 0.55, y: c.y + Math.sin(c.a) * c.len * 0.5 + 3 }, { x: c.x + Math.cos(c.a) * c.len, y: c.y + Math.sin(c.a) * c.len * 0.4 + 6 }], { width: 1.45, color: TANG.inkMid, alpha: 0.62, perSegment: 4 });
  }
  // 石根草几笔
  for (let k = 0; k < 3; k += 1) {
    const gx = rock.x - rock.rx * 0.7 + k * rock.rx * 0.66;
    const gy = rock.y + rock.ry * 0.6;
    brushStroke(ctx, [{ x: gx, y: gy }, { x: gx - 3 + k * 3, y: gy - 10 - k * 2 }, { x: gx - 7 + k * 4, y: gy - 17 - k * 2 }], { width: 2.0, color: TANG.inkMid, alpha: 0.66, min: 0.2, power: 0.6, perSegment: 4 });
  }
  ctx.restore();
}

export function drawTangRoad(ctx, t) {
  const X0 = -1400; const X1 = 2400;
  // 路面向下的淡赭石晕
  const band = ctx.createLinearGradient(0, 842, 0, 1000);
  band.addColorStop(0, 'rgba(126, 99, 60, 0.10)');
  band.addColorStop(0.35, 'rgba(116, 90, 52, 0.15)');
  band.addColorStop(1, 'rgba(96, 72, 40, 0.2)');
  ctx.save(); ctx.fillStyle = band; ctx.fillRect(X0, 842, X1 - X0, 158); ctx.restore();
  // 游丝描地面基准线（微幅呼吸，轮底仍落在 y=842）
  const ground = [];
  for (let x = X0; x <= X1; x += 46) ground.push({ x, y: 842 + Math.sin(x * 0.008 + 0.4) * 1.1 });
  brushStroke(ctx, ground, { width: 3.6, color: TANG.ink, alpha: 0.86, min: 0.42, power: 0.36, smooth: false, perSegment: 2 });
  inkLine(ctx, ground.map((p) => ({ x: p.x, y: p.y + 3.4 })), { width: 1.1, color: TANG.inkMid, alpha: 0.42, smooth: false });
  // 坡石线：顿挫流转的游丝线（分段、按时间缓慢流动的呼吸）
  for (let k = 0; k < 8; k += 1) {
    const baseY = 862 + k * 16.2;
    for (let x = X0; x < X1; x += 380) {
      const seed = 7000 + k * 31 + Math.floor(x / 380);
      const len = 260 + hash2(Math.floor(x / 380), 3, 7000 + k * 7) * 120;
      const pts = [];
      for (let s = 0; s <= 8; s += 1) {
        const xx = x + (len * s) / 8;
        const yy = baseY + 6.5 * Math.sin(xx * 0.006 + k * 1.3) + 3.4 * Math.sin(xx * 0.019 + k * 0.7) + (hash2(seed, s, 1) - 0.5) * 2.4;
        pts.push({ x: xx, y: yy });
      }
      brushStroke(ctx, pts, { width: 2.1 + (k % 3) * 0.36, color: k % 3 === 0 ? TANG.inkMid : TANG.inkMid, alpha: 0.5 + (k % 2) * 0.1, min: 0.08, power: 0.8, perSegment: 4 });
    }
  }
  // 坡石
  for (let i = 0; i < ROCKS.length; i += 1) drawRock(ctx, ROCKS[i], i);
  // 路面细草与点苔
  for (let i = 0; i < 26; i += 1) {
    const x = X0 + 60 + i * 148 + (hash2(i, 3, 7300) - 0.5) * 70;
    const y = 852 + hash2(i, 7, 7300) * 36;
    if (y > 882) continue;
    for (let k = 0; k < 3; k += 1) {
      brushStroke(ctx, [{ x, y }, { x: x - 2 + k * 2.6, y: y - 6 - k * 2 }, { x: x - 5 + k * 5, y: y - 12 - k * 2 }], { width: 1.8, color: TANG.inkMid, alpha: 0.55, min: 0.18, power: 0.6, perSegment: 3 });
    }
  }
}

// ---------------------------------------------------------------------------
// 飞燕与落花（可有可无的小点缀）
// ---------------------------------------------------------------------------
export function drawSwallow(ctx, x, y, s, flap, o = {}) {
  const { color = TANG.inkMid, alpha = 0.72 } = o;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.globalAlpha *= alpha;
  // 身
  inkShape(ctx, [{ x: 24, y: 0 }, { x: 8, y: -5 }, { x: -12, y: -4 }, { x: -26, y: 0 }, { x: -12, y: 4 }, { x: 8, y: 5 }], { fill: color, stroke: null, smooth: true, perSegment: 6 });
  // 剪尾
  brushStroke(ctx, [{ x: -20, y: 0 }, { x: -42, y: -9 }, { x: -62, y: -13 }], { width: 3.0, color, alpha: 1, min: 0.15, power: 0.7, perSegment: 4 });
  brushStroke(ctx, [{ x: -20, y: 1 }, { x: -40, y: 7 }, { x: -58, y: 12 }], { width: 2.8, color, alpha: 1, min: 0.15, power: 0.7, perSegment: 4 });
  // 双翼
  brushStroke(ctx, [{ x: 6, y: -2 }, { x: -8, y: -18 * flap - 4 }, { x: -34, y: -30 * flap - 6 }], { width: 4.4, color, alpha: 1, min: 0.12, power: 0.75, perSegment: 5 });
  brushStroke(ctx, [{ x: 8, y: 2 }, { x: 4, y: 16 * flap + 2 }, { x: -14, y: 26 * flap + 4 }], { width: 3.8, color, alpha: 1, min: 0.12, power: 0.75, perSegment: 5 });
  // 喙
  inkLine(ctx, [{ x: 23, y: 0 }, { x: 33, y: 1.4 }], { width: 1.8, color, alpha: 1 });
  ctx.restore();
}

export function drawPetals(ctx, t) {
  for (let i = 0; i < 16; i += 1) {
    const wx = -400 + ((i * 117 + t * (16 + (i % 4) * 4)) % 1780);
    const wy = 180 + ((i * 83) % 600) + Math.sin(t * 1.1 + i * 1.7) * 16;
    const ang = t * 0.6 + i;
    inkLeaf(ctx, wx, wy, 7 + (i % 3) * 1.5, 2.3, ang, { color: i % 3 === 0 ? TANG.cinnabar : i % 3 === 1 ? TANG.ochre : '#c9a59a', alpha: 0.5 });
  }
}