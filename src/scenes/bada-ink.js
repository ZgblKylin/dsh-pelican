/**
 * 版块 9 · 八大山人写意 私有水墨画笔：变宽毛笔、墨晕、飞白、朱印与题字。
 * 只依赖 kit 的确定性随机与曲线采样，不读写时间或全局状态。
 */

import {
  TAU, clamp, lerp, smoothstep, seededRandom, hashSeed, noise1, sampleCatmullRom, tracePolyline,
} from '../kit/index.js';

export const BADA = Object.freeze({
  paperHi: '#f9f5ea',
  paper: '#f2ecdc',
  paperLo: '#e6dbc3',
  ink: '#1d1a16',
  inkDeep: '#141210',
  inkMid: '#3b352e',
  inkWash: '#5a5349',
  inkPale: '#8a8174',
  seal: '#b33a2b',
  sealDark: '#8a271c',
  zhFont: '"KaiTi","STKaiti","Kaiti SC","FangSong","STFangsong","Noto Serif SC","SimSun",serif',
  enFont: 'Georgia,"Times New Roman","Noto Serif","Songti SC",serif',
});

function resample(points, step) {
  if (!points || points.length < 2) return points ? points.slice() : [];
  const out = [{ x: points[0].x, y: points[0].y }];
  let carry = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    let pos = step - carry;
    while (pos <= len + 1e-6) {
      out.push({ x: a.x + (dx * pos) / len, y: a.y + (dy * pos) / len });
      pos += step;
    }
    carry = len - (pos - step);
  }
  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(last.x - tail.x, last.y - tail.y) > 0.05) out.push({ x: last.x, y: last.y });
  return out;
}

function profileAt(profile, u) {
  const n = profile.length;
  if (n === 1) return profile[0];
  const f = clamp(u, 0, 1) * (n - 1);
  const i = Math.min(n - 2, Math.floor(f));
  const k = f - i;
  return profile[i] * (1 - k) + profile[i + 1] * k;
}

/**
 * 变宽毛笔：沿中心线生成两侧轮廓并填充。profile 为沿程宽度比例序列（0→1），
 * jitter 为法向手颤，wobble 为沿程提按起伏。
 */
export function brushStroke(ctx, points, options = {}) {
  if (!points || points.length < 2) return null;
  const {
    color = BADA.ink,
    fill = null,
    alpha = 1,
    width = 10,
    profile = [0.42, 1, 0.82, 0.16],
    jitter = 0.9,
    wobble = 0.06,
    wobbleFreq = 1.3,
    perSegment = 8,
    smooth = true,
    seed = 1,
    step = 3.4,
  } = options;
  let base = points;
  if (smooth && points.length >= 3) base = sampleCatmullRom(points, perSegment, false);
  const center = resample(base, step);
  const m = center.length;
  if (m < 2) return null;
  const normals = new Array(m);
  const arc = new Array(m);
  let total = 0;
  arc[0] = 0;
  for (let i = 1; i < m; i += 1) {
    total += Math.hypot(center[i].x - center[i - 1].x, center[i].y - center[i - 1].y);
    arc[i] = total;
  }
  for (let i = 0; i < m; i += 1) {
    const prev = center[i === 0 ? 0 : i - 1];
    const next = center[i === m - 1 ? m - 1 : i + 1];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    normals[i] = { x: -ty / len, y: tx / len };
  }
  const seedNum = hashSeed(seed);
  const phase = (seedNum % 997) / 997 * TAU;
  const left = new Array(m);
  const right = new Array(m);
  const widths = new Array(m);
  for (let i = 0; i < m; i += 1) {
    const u = total > 0 ? arc[i] / total : 0;
    const edge = Math.pow(Math.max(0, Math.sin(Math.PI * clamp(u, 0, 1))), 0.45);
    const nOff = (noise1(i * 0.21 + phase, seedNum) - 0.5) * 2 * jitter * edge;
    const w = width * profileAt(profile, u) * (1 + wobble * Math.sin(TAU * wobbleFreq * u + phase));
    widths[i] = w;
    const cx = center[i].x + normals[i].x * nOff;
    const cy = center[i].y + normals[i].y * nOff;
    const half = Math.max(0.35, w * 0.5);
    left[i] = { x: cx + normals[i].x * half, y: cy + normals[i].y * half };
    right[i] = { x: cx - normals[i].x * half, y: cy - normals[i].y * half };
  }
  ctx.save();
  ctx.globalAlpha = (typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1) * alpha;
  ctx.fillStyle = fill || color;
  ctx.beginPath();
  ctx.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < m; i += 1) ctx.lineTo(left[i].x, left[i].y);
  for (let i = m - 1; i >= 0; i -= 1) ctx.lineTo(right[i].x, right[i].y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  return { centerline: center, normals, arc, total, widths, left, right };
}

/** 平滑墨块（湿墨晕染底）：对多边形做 Catmull-Rom 平滑后填充。 */
export function inkWash(ctx, points, options = {}) {
  if (!points || points.length < 3) return;
  const { fill = 'rgba(38,34,29,0.6)', alpha = 1, smooth = true, perSegment = 8 } = options;
  const pts = smooth ? sampleCatmullRom(points, perSegment, true) : points;
  ctx.save();
  ctx.globalAlpha = (typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1) * alpha;
  ctx.fillStyle = fill;
  ctx.beginPath();
  tracePolyline(ctx, pts, true);
  ctx.fill();
  ctx.restore();
}

/** 墨点：中心实、边缘略虚的两层圆点。 */
export function inkDot(ctx, x, y, r, options = {}) {
  const { color = BADA.ink, alpha = 0.9 } = options;
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = (typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1) * alpha * 0.28;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.55, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = (typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1) * alpha;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** 小椭圆墨点（用于苔点、花蕊、莲子）。 */
export function inkEllipse(ctx, x, y, rx, ry, rot, color, alpha = 0.9) {
  ctx.save();
  ctx.globalAlpha = (typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1) * alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** 两点之间线性插值点。 */
export function mixPt(a, b, k) {
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

/** 二次贝塞尔采样（尾羽等由 base/control/tip 生成的曲笔）。 */
export function quadPts(base, control, tip, segments = 14, extend = 1) {
  const end = extend === 1 ? tip : { x: base.x + (tip.x - base.x) * extend, y: base.y + (tip.y - base.y) * extend };
  const ctrl = { x: control.x + (control.x - base.x) * (extend - 1) * 0.6, y: control.y + (control.y - base.y) * (extend - 1) * 0.6 };
  const out = [];
  for (let i = 0; i <= segments; i += 1) {
    const u = i / segments;
    const v = 1 - u;
    out.push({
      x: v * v * base.x + 2 * v * u * ctrl.x + u * u * end.x,
      y: v * v * base.y + 2 * v * u * ctrl.y + u * u * end.y,
    });
  }
  return out;
}

/** 沿圆采点（弧线），用于车轮与眼部墨圈。 */
export function arcPts(cx, cy, r, a0, a1, segments = 32) {
  const out = [];
  for (let i = 0; i <= segments; i += 1) {
    const a = a0 + ((a1 - a0) * i) / segments;
    out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  return out;
}

/**
 * 朱文/白文印：方形朱印，纸色文字 + 印泥不匀的斑驳侵蚀。
 * chars 1~4 字；2 字竖排，4 字按右上→右下→左上→左下（简化为两列竖排）。
 */
export function sealStamp(ctx, cx, cy, size, chars, options = {}) {
  const {
    rot = 0, alpha = 1, seed = 7, fontSize = null, color = BADA.seal, paper = '#f6efdd',
    fontSizeRatio = 0.42, spacing = 1.08,
  } = options;
  if (alpha <= 0.003) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.globalAlpha = (typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1) * alpha;
  const s = size;
  // 略带刀刻不齐的方形印面
  const rng = seededRandom(seed);
  const inset = s * 0.5;
  const corners = [
    [-inset, -inset], [inset, -inset], [inset, inset], [-inset, inset],
  ].map(([x, y], i) => ({ x: x + (rng() - 0.5) * s * 0.05, y: y + (rng() - 0.5) * s * 0.05 }));
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath();
  ctx.fill();
  // 印泥斑驳：纸色小点侵蚀
  ctx.save();
  ctx.beginPath();
  ctx.rect(-inset, -inset, s, s);
  ctx.clip();
  ctx.fillStyle = paper;
  const specks = Math.round(s * s * 0.035);
  for (let i = 0; i < specks; i += 1) {
    const px = (rng() - 0.5) * s;
    const py = (rng() - 0.5) * s;
    const pr = 0.3 + rng() * 1.0;
    ctx.globalAlpha = alpha * (0.12 + rng() * 0.36);
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, TAU);
    ctx.fill();
  }
  // 边角缺墨
  ctx.globalAlpha = alpha * 0.8;
  for (let i = 0; i < 8; i += 1) {
    const edge = Math.floor(rng() * 4);
    const t = rng() * s - s / 2;
    const px = edge === 0 ? t : edge === 1 ? s / 2 : edge === 2 ? t : -s / 2;
    const py = edge === 0 ? -s / 2 : edge === 1 ? t : edge === 2 ? s / 2 : t;
    ctx.beginPath();
    ctx.arc(px, py, 0.8 + rng() * 1.8, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  // 残边（细线）让印面更完整
  ctx.globalAlpha = alpha * 0.55;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(0.8, s * 0.025);
  ctx.strokeRect(-inset + 0.6, -inset + 0.6, s - 1.2, s - 1.2);
  // 文字
  ctx.globalAlpha = alpha * 0.96;
  ctx.fillStyle = paper;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const n = chars.length;
  if (n <= 2) {
    const fs = fontSize || s * fontSizeRatio;
    ctx.font = '700 ' + fs + 'px ' + BADA.zhFont;
    const gap = s * 0.42 * spacing;
    for (let i = 0; i < n; i += 1) {
      ctx.fillText(chars[i], 0, (i - (n - 1) / 2) * gap + fs * 0.03);
    }
  } else {
    // 两列竖排：右列在前
    const fs = fontSize || s * 0.34;
    ctx.font = '700 ' + fs + 'px ' + BADA.zhFont;
    const colGap = s * 0.26;
    const rowGap = s * 0.36 * spacing;
    for (let i = 0; i < n; i += 1) {
      const col = i < Math.ceil(n / 2) ? 1 : 0;
      const row = i < Math.ceil(n / 2) ? i : i - Math.ceil(n / 2);
      const count = col === 1 ? Math.ceil(n / 2) : n - Math.ceil(n / 2);
      const px = col === 1 ? colGap : -colGap;
      const py = (row - (count - 1) / 2) * rowGap;
      ctx.fillText(chars[i], px, py);
    }
  }
  ctx.restore();
}

/** 题字：带回锋提按的毛笔竖行文字，逐字轻微错落。 */
export function brushText(ctx, text, x, y, size, options = {}) {
  const {
    color = BADA.ink, alpha = 1, step = size * 1.12, font = null, weight = 700,
    seed = 21, jitterX = 1.6, jitterRot = 0.03, align = 'center', vertical = true,
  } = options;
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = (typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1) * alpha;
  ctx.font = weight + ' ' + size + 'px ' + (font || BADA.zhFont);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  const rng = seededRandom(seed);
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const px = vertical ? x + (rng() - 0.5) * 2 * jitterX : x + i * step;
    const py = vertical ? y + i * step : y + (rng() - 0.5) * 2 * jitterX;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((rng() - 0.5) * 2 * jitterRot);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}
