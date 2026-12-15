/**
 * 水墨共用工具包（版块 3 汉画像石拓片、4 唐代白描、5 宋青绿山水、6 清明上河图、9 八大山人共用）。
 * 提供确定性宣纸纹理、墨色浓淡、飞白与晕染、印章、晕墨等基础笔法。
 */
import { seededRandom, clamp, lerp, smoothstep, noise1D, fbm1D, hash01, TAU } from './rng.js';
import { getCached, makeCanvas, withAlpha, parseColor, drawVerticalText, fontStr, traceSmooth, FONTS } from './canvas.js';

/**
 * 宣纸 / 绢本底纹：大面积低频晕染 + 纤维 + 颗粒 + 轻微暗角，首次生成后缓存。
 * opts: {tone, shade, fiber, seed, grain(0..1), silk(0|1), vignette(0..1), mottle(0..1)}
 */
export function xuanPaper(ctx, x, y, w, h, opts = {}) {
  const {
    tone = '#efe5cf', shade = '#dfd0b0', fiber = '#9c8a68', seed = 7,
    grain = 0.55, silk = false, vignette = 0.22, mottle = 0.55,
  } = opts;
  const W = Math.round(w), H = Math.round(h);
  const key = 'xuan:' + [tone, shade, fiber, seed, grain, silk ? 1 : 0, vignette, mottle].join('|');
  const c = getCached(key, W, H, (g) => {
    const rng = seededRandom(seed);
    const base = g.createLinearGradient(0, 0, W * 0.25, H);
    base.addColorStop(0, tone); base.addColorStop(0.5, tone); base.addColorStop(1, shade);
    g.fillStyle = base; g.fillRect(0, 0, W, H);

    // 低频墨色斑驳（低分辨率噪声放大）
    if (mottle > 0) {
      const sw = 220, sh = Math.max(40, Math.round(sw * H / W));
      const small = makeCanvas(sw, sh);
      const sg = small.getContext('2d');
      const img = sg.createImageData(sw, sh);
      const ct = parseColor(tone), cs = parseColor(shade), cf = parseColor(fiber);
      for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) {
        const n = fbm2Dsmall(i * 0.035, j * 0.05, seed + 3, 4);
        const n2 = noise1D(i * 0.09 + j * 0.013, seed + 19);
        const idx = (j * sw + i) * 4;
        const dark = n < 0.5;
        const k = Math.abs(n - 0.5) * 2 * mottle;
        const col = dark ? cs : (n2 > 0.68 ? cf : ct);
        img.data[idx] = lerp(ct.r, col.r, k * 0.55);
        img.data[idx + 1] = lerp(ct.g, col.g, k * 0.55);
        img.data[idx + 2] = lerp(ct.b, col.b, k * 0.55);
        img.data[idx + 3] = 255 * k * 0.55 * (dark ? 1.15 : 0.65);
      }
      sg.putImageData(img, 0, 0);
      g.save(); g.imageSmoothingEnabled = true; g.globalAlpha = 0.72; g.drawImage(small, 0, 0, W, H); g.restore();
    }

    // 纤维
    const fibers = Math.round(W * H / 1100);
    g.save(); g.lineCap = 'round';
    for (let i = 0; i < fibers; i++) {
      const fx = rng() * W, fy = rng() * H;
      const len = 5 + rng() * 34, ang = (rng() - 0.5) * 0.9 + (rng() < 0.24 ? Math.PI / 2 : 0);
      g.strokeStyle = withAlpha(fiber, 0.035 + rng() * 0.075);
      g.lineWidth = 0.35 + rng() * 0.9;
      g.beginPath(); g.moveTo(fx, fy);
      g.quadraticCurveTo(fx + Math.cos(ang) * len * 0.5 + (rng() - 0.5) * 6, fy + Math.sin(ang) * len * 0.5 + (rng() - 0.5) * 5,
        fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
      g.stroke();
    }
    g.restore();

    // 绢本经纬
    if (silk) {
      g.save();
      for (let xx = 0; xx < W; xx += 3) { g.strokeStyle = withAlpha(fiber, 0.028); g.lineWidth = 0.6; g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx, H); g.stroke(); }
      for (let yy = 0; yy < H; yy += 3) { g.strokeStyle = withAlpha(fiber, 0.028); g.lineWidth = 0.6; g.beginPath(); g.moveTo(0, yy); g.lineTo(W, yy); g.stroke(); }
      for (let i = 0; i < 160; i++) { g.strokeStyle = withAlpha(tone, 0.08); g.lineWidth = 1 + rng() * 1.5; const yy = rng() * H; g.beginPath(); g.moveTo(rng() * W * 0.5, yy); g.lineTo(rng() * W, yy + (rng() - 0.5) * 4); g.stroke(); }
      g.restore();
    }

    // 纸面颗粒
    if (grain > 0) {
      const dots = Math.round(W * H / 320);
      g.save();
      for (let i = 0; i < dots; i++) {
        const px = rng() * W, py = rng() * H, r = 0.25 + rng() * 1.15;
        g.fillStyle = rng() < 0.55 ? withAlpha(fiber, 0.04 + rng() * 0.075 * grain) : withAlpha(tone, 0.05 + rng() * 0.09 * grain);
        g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill();
      }
      g.restore();
    }

    // 暗角
    if (vignette > 0) {
      const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.68);
      v.addColorStop(0, 'rgba(80,55,25,0)'); v.addColorStop(0.75, 'rgba(80,55,25,' + (vignette * 0.25) + ')'); v.addColorStop(1, 'rgba(60,38,15,' + vignette + ')');
      g.fillStyle = v; g.fillRect(0, 0, W, H);
    }
  });
  ctx.drawImage(c, x, y, w, h);
}

// 2D 噪声小工具（避免循环依赖地调用 rng.fbm2D）
function fbm2Dsmall(x, y, seed, oct) {
  let amp = 0.5, sum = 0, norm = 0, f = 1;
  for (let o = 0; o < oct; o++) {
    sum += amp * valNoise2(x * f, y * f, seed + o * 77); norm += amp; amp *= 0.5; f *= 2;
  }
  return sum / norm;
}
function valNoise2(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const a = hash01(ix, iy, 0, seed), b = hash01(ix + 1, iy, 0, seed), c = hash01(ix, iy + 1, 0, seed), d = hash01(ix + 1, iy + 1, 0, seed);
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

/** 把控制点重采样为 Catmull-Rom 平滑密集点列。 */
export function sampleCurve(pts, step = 5) {
  const n = pts.length;
  if (n < 2) return pts.slice();
  const get = (i) => pts[Math.max(0, Math.min(n - 1, i))];
  const out = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(2, Math.ceil(len / step));
    for (let j = 0; j < steps; j++) {
      const t = j / steps, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, y]);
    }
  }
  out.push(pts[n - 1].slice());
  return out;
}

function denseWithNormals(pts, step, wobble, seed) {
  const dense = sampleCurve(pts, step);
  const res = [];
  const len = dense.length;
  for (let i = 0; i < len; i++) {
    const a = dense[Math.max(0, i - 1)], b = dense[Math.min(len - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const nx = -ty, ny = tx;
    const u = len > 1 ? i / (len - 1) : 0;
    const w = wobble * ((noise1D(i * 0.13, seed) - 0.5) * 2);
    res.push({ x: dense[i][0] + nx * w, y: dense[i][1] + ny * w, nx, ny, tx, ty, u });
  }
  return res;
}

/**
 * 毛笔中锋线：粗细随起收笔提按变化，多次叠墨。
 * opts: {color, width, alpha, seed, wobble, taper, dry(0..1 枯笔程度，会叠加少量飞白), pressure(u), step, passes}
 */
export function inkStroke(ctx, pts, opts = {}) {
  if (!pts || pts.length < 2) return;
  const {
    color = '#1b1a18', width = 5, alpha = 0.92, seed = 1, wobble = 1.1, taper = true,
    dry = 0, pressure = null, step = 4, passes = 2,
  } = opts;
  ctx.save();
  for (let pass = 0; pass < passes; pass++) {
    const s = seed + pass * 97;
    const dense = denseWithNormals(pts, step, wobble, s);
    const n = dense.length;
    const left = [], right = [];
    for (let i = 0; i < n; i++) {
      const p = dense[i];
      let prof = 1;
      if (taper) prof = Math.pow(Math.sin(Math.PI * clamp(p.u, 0, 1)), 0.42);
      if (pressure) prof *= pressure(p.u);
      prof *= 0.82 + 0.35 * noise1D(i * 0.11, s + 5);
      const hw = Math.max(0.25, width * (pass === 0 ? 1 : 0.55) * 0.5 * prof);
      left.push([p.x + p.nx * hw, p.y + p.ny * hw]);
      right.push([p.x - p.nx * hw, p.y - p.ny * hw]);
    }
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fillStyle = withAlpha(color, alpha * (pass === 0 ? 1 : 0.36));
    ctx.fill();
    if (dry > 0 && pass === 0) feibaiStroke(ctx, pts, { color, width: width * 0.9, alpha: alpha * 0.7, seed: s + 31, wobble, dry, taper, step });
  }
  ctx.restore();
}

/**
 * 飞白枯笔：多根笔毫并行，沿程按确定性噪声断续露白。
 * opts: {color, width, alpha, seed, wobble, dry(0..1), taper, bristles, step}
 */
export function feibaiStroke(ctx, pts, opts = {}) {
  if (!pts || pts.length < 2) return;
  const {
    color = '#1b1a18', width = 10, alpha = 0.85, seed = 1, wobble = 1.4, dry = 0.55,
    taper = true, step = 4, bristles = 0, pressure = null,
  } = opts;
  const dense = denseWithNormals(pts, step, wobble, seed);
  const n = dense.length;
  const k = bristles > 0 ? bristles : Math.max(6, Math.round(width / 1.8));
  const bw = Math.max(0.6, (width / k) * 1.7);
  ctx.save(); ctx.lineCap = 'round'; ctx.fillStyle = color;
  for (let b = 0; b < k; b++) {
    const rel = k === 1 ? 0 : (b / (k - 1)) * 2 - 1; // -1..1
    const edge = Math.abs(rel);
    const rng = seededRandom(seed * 131 + b * 7919);
    let run = [];
    const flush = () => {
      if (run.length < 2) { run = []; return; }
      ctx.strokeStyle = withAlpha(color, alpha * (0.55 + 0.4 * rng()) * (1 - 0.25 * edge));
      ctx.lineWidth = bw * (0.65 + rng() * 0.7);
      ctx.beginPath(); ctx.moveTo(run[0][0], run[0][1]);
      for (let q = 1; q < run.length; q++) ctx.lineTo(run[q][0], run[q][1]);
      ctx.stroke();
      run = [];
    };
    for (let i = 0; i < n; i++) {
      const p = dense[i];
      let prof = 1;
      if (taper) prof = Math.pow(Math.sin(Math.PI * clamp(p.u, 0, 1)), 0.4);
      if (pressure) prof *= pressure(p.u);
      const off = rel * width * 0.5 * prof;
      // 笔画中心保留较多墨，边缘更容易飞白；枯笔随长度出现段状断墨
      const grain = fbm1D(i * 0.14 + b * 3.17, seed + 17, 3) * 0.6 + noise1D(i * 0.37 + b * 1.3, seed + 5) * 0.4;
      const th = 0.12 + dry * (0.74 * edge + 0.22) + (dry > 0.7 ? 0.12 : 0);
      const keep = prof > 0.06 && (grain > th || (i < 2));
      const x = p.x + p.nx * off, y = p.y + p.ny * off;
      if (keep) run.push([x, y]); else flush();
    }
    flush();
  }
  ctx.restore();
}

/**
 * 墨色晕染：不规则椭圆软洗，多层叠加；适合山石、云气、墨荷。
 * opts: {color, alpha, seed, layers, soft(0..1), rot, points, wobble}
 */
export function inkBlob(ctx, cx, cy, rx, ry, opts = {}) {
  const { color = '#202020', alpha = 0.3, seed = 1, layers = 4, soft = 0.8, rot = 0, points = 16, wobble = 0.16 } = opts;
  ctx.save();
  for (let l = 0; l < layers; l++) {
    const rng = seededRandom(seed + l * 31);
    const ox = (rng() - 0.5) * rx * 0.22, oy = (rng() - 0.5) * ry * 0.22;
    const sx = rx * (0.82 + rng() * 0.3), sy = ry * (0.82 + rng() * 0.3);
    ctx.save();
    ctx.translate(cx + ox, cy + oy); ctx.rotate(rot + (rng() - 0.5) * 0.15); ctx.scale(sx, sy);
    const pts = [];
    for (let i = 0; i < points; i++) {
      const a = (i / points) * TAU;
      const w = 1 + (rng() - 0.5) * 2 * wobble;
      pts.push([Math.cos(a) * w, Math.sin(a) * w]);
    }
    ctx.beginPath(); traceSmooth(ctx, pts, true, 0.55);
    if (soft > 0) {
      const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.05);
      gr.addColorStop(0, withAlpha(color, alpha * (0.75 + 0.25 * rng())));
      gr.addColorStop(Math.max(0.02, 1 - soft * 0.7), withAlpha(color, alpha * 0.55));
      gr.addColorStop(1, withAlpha(color, 0));
      ctx.fillStyle = gr;
    } else {
      ctx.fillStyle = withAlpha(color, alpha * (0.55 + 0.45 * rng()));
    }
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** 硬边墨团（无软渐变），用于荷叶、山石暗部。 */
export function inkMass(ctx, cx, cy, rx, ry, opts = {}) {
  return inkBlob(ctx, cx, cy, rx, ry, { ...opts, soft: opts.soft ?? 0.25 });
}

/** 横向留白雾带。 */
export function inkMist(ctx, x, y, w, h, opts = {}) {
  const { color = '#f4efe0', alpha = 0.8, seed = 1, bands = 3 } = opts;
  ctx.save();
  for (let i = 0; i < bands; i++) {
    const rng = seededRandom(seed + i * 53);
    const yy = y + h * (0.25 + 0.5 * rng());
    const gr = ctx.createLinearGradient(0, yy - h * 0.4, 0, yy + h * 0.4);
    gr.addColorStop(0, withAlpha(color, 0)); gr.addColorStop(0.45, withAlpha(color, alpha * (0.35 + 0.3 * rng()))); gr.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(x, yy);
    for (let k = 0; k <= 20; k++) {
      const u = k / 20;
      ctx.lineTo(x + u * w, yy - h * (0.15 + 0.18 * noise1D(u * 4 + i * 2, seed + i)) + (rng() - 0.5) * 6);
    }
    for (let k = 20; k >= 0; k--) {
      const u = k / 20;
      ctx.lineTo(x + u * w, yy + h * (0.15 + 0.18 * noise1D(u * 5 + i * 3, seed + i + 9)));
    }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/** 墨点飞溅。 */
export function inkSplatter(ctx, cx, cy, r, opts = {}) {
  const { color = '#1a1a18', alpha = 0.7, seed = 1, count = 18, maxSize = 4 } = opts;
  const rng = seededRandom(seed);
  ctx.save(); ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const a = rng() * TAU, d = Math.pow(rng(), 1.6) * r;
    ctx.globalAlpha = alpha * (0.3 + 0.7 * rng());
    ctx.beginPath(); ctx.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, maxSize * (0.25 + rng()), maxSize * (0.2 + rng() * 0.78), a, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/**
 * 朱红印章：方印，略有残缺，阴文（浅色字）。
 * opts: {color, seed, cols, rows, family, textColor, rot}
 */
export function seal(ctx, x, y, size, text, opts = {}) {
  const { color = '#b23a2c', seed = 1, cols = 0, rows = 0, family = 'kai', textColor = '#f6ecd8', rot = 0 } = opts;
  const chars = Array.from(text || '印');
  let C = cols, R = rows;
  if (!C) { C = chars.length <= 2 ? 1 : 2; R = Math.ceil(chars.length / C); }
  if (!R) R = Math.ceil(chars.length / C);
  const rng = seededRandom(seed);
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2); ctx.rotate(rot); ctx.translate(-size / 2, -size / 2);
  ctx.fillStyle = color;
  const jag = () => (rng() - 0.5) * size * 0.045;
  ctx.beginPath();
  ctx.moveTo(jag(), jag() + 2);
  for (let i = 0; i <= 8; i++) ctx.lineTo(size * i / 8, jag());
  for (let i = 0; i <= 8; i++) ctx.lineTo(size + jag(), size * i / 8);
  for (let i = 8; i >= 0; i--) ctx.lineTo(size * i / 8, size + jag());
  for (let i = 8; i >= 0; i--) ctx.lineTo(jag(), size * i / 8);
  ctx.closePath(); ctx.fill();
  const pad = size * 0.1;
  const cellW = (size - pad * 2) / C, cellH = (size - pad * 2) / R;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = textColor;
  for (let i = 0; i < chars.length; i++) {
    const col = C - 1 - Math.floor(i / R), row = i % R;
    const fs = Math.min(cellW, cellH) * 0.86;
    ctx.font = 'bold ' + fs + 'px ' + (FONTS[family] || family);
    ctx.save();
    ctx.translate(pad + (col + 0.5) * cellW, pad + (row + 0.5) * cellH);
    ctx.rotate((rng() - 0.5) * 0.05);
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
  // 印泥斑驳
  ctx.fillStyle = 'rgba(246,236,216,0.35)';
  for (let i = 0; i < 26; i++) {
    const px = rng() * size, py = rng() * size;
    ctx.beginPath(); ctx.arc(px, py, rng() * size * 0.022 + 0.4, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** 竖排书法字（印章、题款、碑刻用）。返回底部 y。 */
export function inkText(ctx, str, x, y, opts = {}) {
  return drawVerticalText(ctx, str, x, y, { family: 'kai', color: '#1a1816', ...opts });
}

/** 墨色淡染：给已有路径填充一个中心深边缘浅的墨韵渐变。 */
export function inkWashPath(ctx, pathFn, cx, cy, r, opts = {}) {
  const { color = '#202020', alpha = 0.35, inner = 1, outer = 0.2 } = opts;
  ctx.save();
  ctx.beginPath(); pathFn(ctx); ctx.clip();
  const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  gr.addColorStop(0, withAlpha(color, alpha * inner));
  gr.addColorStop(0.72, withAlpha(color, alpha * outer * 1.6));
  gr.addColorStop(1, withAlpha(color, alpha * outer));
  ctx.fillStyle = gr; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}