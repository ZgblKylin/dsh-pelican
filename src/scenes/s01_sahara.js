/**
 * s01_sahara.js — 撒哈拉岩画（约前 4000 年 · 塔西里）
 * 粗砺风化的赭石岩壁、淡褪的史前太阳图腾、停下脚步回头围观的牧人与牛群，
 * 以及用炭黑 / 红褐 / 赭石矿粉粗笔重绘的鹈鹕与粗木轮自行车。
 * 全部绘制为时间 t 的纯函数；静态岩壁缓存于 kit.getCached。
 */
import * as kit from '../kit/index.js';
import {
  computePose, spokeSegments, bodyPath, headPath, tailPath, wingPath, pouchPath,
  upperBillPath, lowerBillPath, featherPath,
} from '../rig/index.js';

const { seededRandom, traceSmooth, withAlpha, TAU, clamp, lerp, smoothstep, window01, drawText } = kit;

const LEFT = -3500 / 9, RIGHT = 12500 / 9, VIEW_W = RIGHT - LEFT, OX = -LEFT;
// 远景宽幅出血：卷轴边界进出场时 dx 最大可到 ±1777.8，远景需覆盖 [-1030, 2150] 的岩壁世界。
const FAR_L = -1030, FAR_R = 2150, FAR_W = FAR_R - FAR_L;
const PARALLAX = 0.38; // 远景屏幕速度 ≈ 0.38 × SCROLL_SPEED

// 矿物颜料盘
const P = {
  char: '#2b1c15', charSoft: 'rgba(43,28,21,0.58)', rust: '#9e452b', rustDeep: '#7a3320',
  ochre: '#c4894a', gold: '#d8a765', chalk: '#efd7a9', cream: '#f5e4c0', bone: '#e3c794',
  dust: '#edc58c',
};

// ---------------------------------------------------------------- helpers
function jitter(pts, amp, seed) {
  const rng = seededRandom(seed);
  return pts.map(p => [p[0] + (rng() - 0.5) * 2 * amp, p[1] + (rng() - 0.5) * 2 * amp]);
}
function strokePts(ctx, pts, color, width, closed, seed, tension, amp, alpha) {
  const p = jitter(pts, amp, seed);
  ctx.save();
  ctx.globalAlpha *= (alpha === undefined ? 1 : alpha);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); traceSmooth(ctx, p, !!closed, tension === undefined ? 0.5 : tension); ctx.stroke();
  ctx.restore();
}
function fillPts(ctx, pts, color, seed, amp, tension, alpha) {
  const p = jitter(pts, amp === undefined ? 1.6 : amp, seed);
  ctx.save(); ctx.globalAlpha *= (alpha === undefined ? 1 : alpha);
  ctx.fillStyle = color; ctx.beginPath(); traceSmooth(ctx, p, true, tension === undefined ? 0.5 : tension); ctx.fill(); ctx.restore();
}
function rough(ctx, pts, color, width, seed, opt) {
  opt = opt || {};
  const amp = opt.amp === undefined ? 1.4 : opt.amp;
  const passes = opt.passes === undefined ? 2 : opt.passes;
  const alpha = opt.alpha === undefined ? 0.92 : opt.alpha;
  for (let i = 0; i < passes; i++) {
    strokePts(ctx, pts, color, width * (i ? 0.62 : 1), opt.closed, seed + i * 97,
      opt.tension === undefined ? 0.5 : opt.tension, amp * (i ? 1.7 : 0.8), alpha * (i ? 0.55 : 1));
  }
}
function ringPts(cx, cy, r, seed, amp, n) {
  const rng = seededRandom(seed); const pts = []; const N = n || 26;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU, rr = r + (rng() - 0.5) * 2 * amp;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  return pts;
}
function blobPts(cx, cy, rx, ry, seed, n, wob) {
  const rng = seededRandom(seed); const pts = []; const N = n || 10;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU, w = 1 + (rng() - 0.5) * 2 * (wob === undefined ? 0.16 : wob);
    pts.push([cx + Math.cos(a) * rx * w, cy + Math.sin(a) * ry * w]);
  }
  return pts;
}
function speckIn(ctx, path, n, color, seed, box, r0, r1, alpha) {
  const rng = seededRandom(seed);
  ctx.save(); ctx.clip(path); ctx.fillStyle = color;
  const R0 = r0 === undefined ? 0.5 : r0, R1 = r1 === undefined ? 1.8 : r1;
  for (let i = 0; i < n; i++) {
    const x = box[0] + rng() * box[2], y = box[1] + rng() * box[3];
    ctx.globalAlpha = (alpha === undefined ? 0.5 : alpha) * (0.3 + rng() * 0.7);
    ctx.beginPath(); ctx.ellipse(x, y, R0 + rng() * (R1 - R0), R0 * 0.5 + rng() * (R1 - R0) * 0.7, rng() * 3, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function segPts(a, b, seed, bend) {
  const rng = seededRandom(seed); const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  const k = (rng() - 0.5) * 2 * (bend === undefined ? 1.6 : bend);
  return [[a.x, a.y], [a.x + dx * 0.5 - dy / l * k, a.y + dy * 0.5 + dx / l * k], [b.x, b.y]];
}
function exclaim(ctx, x, y, s, alpha, color, rot) {
  if (alpha <= 0.01) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot === undefined ? -0.08 : rot); ctx.scale(s, s); ctx.globalAlpha *= alpha;
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-3.4, 2); ctx.quadraticCurveTo(-4.6, -9, -1.6, -21); ctx.quadraticCurveTo(1.2, -24, 3.2, -19);
  ctx.quadraticCurveTo(3.2, -8, 3.6, 2); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(0.2, 11, 3.6, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- cached rock base
const BG_KEY = 's01_sahara_rock_v8';      // 远景岩壁（宽幅、慢速视差）
const ROAD_KEY = 's01_sahara_road_v8';    // 中景路面（1.0× 世界层）
const VIG_KEY = 's01_sahara_vignette_v8'; // 屏幕空间暗角

function drawSunTotem(g, cx, cy, r, col, alpha, seed) {
  g.save(); g.globalAlpha *= alpha;
  for (let k = 0; k < 3; k++) {
    const pr = ringPts(cx, cy, r - k * r * 0.085, seed + k * 13, r * 0.025, 30);
    g.beginPath(); traceSmooth(g, pr, true, 0.5);
    g.strokeStyle = col; g.lineWidth = 4.2 - k * 0.9; g.lineCap = 'round'; g.stroke();
  }
  g.strokeStyle = col; g.fillStyle = col; g.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU + 0.11;
    if (i % 4 === 2) continue;
    const r1 = r * (1.16 + (i % 3) * 0.05), r2 = r * (1.36 + (i % 2) * 0.14);
    g.lineWidth = 2.4 + (i % 3) * 0.7;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke();
    if (i % 2 === 0) { g.beginPath(); g.arc(cx + Math.cos(a) * r * 1.05, cy + Math.sin(a) * r * 1.05, 2.1, 0, TAU); g.fill(); }
  }
  // central spiral
  g.beginPath();
  for (let u = 0; u <= 3.4; u += 0.12) {
    const rr = r * (0.08 + 0.46 * u / 3.4), a = u * TAU * 0.8 + 0.4;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    if (u === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.lineWidth = 3.2; g.stroke();
  // little bull-horn crescents at top
  g.beginPath(); g.moveTo(cx - r * 0.62, cy - r * 0.72); g.quadraticCurveTo(cx - r * 0.30, cy - r * 1.22, cx - 2, cy - r * 0.88);
  g.quadraticCurveTo(cx + r * 0.30, cy - r * 1.22, cx + r * 0.62, cy - r * 0.72);
  g.lineWidth = 4.2; g.stroke();
  g.restore();
}

function drawHand(g, x, y, s, rot, color, alpha, mirror) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale((mirror ? -1 : 1) * s, s); g.globalAlpha *= alpha; g.fillStyle = color; g.strokeStyle = color; g.lineCap = 'round';
  g.beginPath(); traceSmooth(g, [[-10, 8], [-12, -4], [-8, -10], [0, -12], [8, -10], [12, -2], [11, 10], [5, 21], [-2, 23], [-8, 18]], true, 0.5); g.fill();
  const fingers = [[-9, -6, -15, -25, 5.2], [-3, -10, -4, -32, 5.5], [3, -10, 6, -34, 5.5], [9, -8, 15, -28, 5.0], [-12, 2, -27, -9, 5.0]];
  for (const f of fingers) { g.lineWidth = f[4]; g.beginPath(); g.moveTo(f[0], f[1]); g.quadraticCurveTo(f[2], f[1] - 6, f[2], f[3]); g.stroke(); }
  g.restore();
}

function drawCrack(g, x, y, ang, len, width, seed, depth) {
  depth = depth || 0;
  const rng = seededRandom(seed); const pts = []; let cx = x, cy = y, a = ang;
  const n = Math.max(4, Math.round(len / 9));
  for (let i = 0; i <= n; i++) { pts.push([cx, cy]); a += (rng() - 0.5) * 0.5; cx += Math.cos(a) * len / n; cy += Math.sin(a) * len / n; }
  g.save();
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.strokeStyle = 'rgba(48,25,14,' + (0.42 - depth * 0.08) + ')'; g.lineWidth = width * (1 - depth * 0.25); g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
  g.beginPath(); g.moveTo(pts[0][0] + 1.4, pts[0][1] + 1.2); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0] + 1.4, pts[i][1] + 1.2);
  g.strokeStyle = 'rgba(246,214,160,0.18)'; g.lineWidth = Math.max(0.8, width * 0.4); g.stroke();
  g.restore();
  if (depth < 2) {
    const nb = 1 + Math.floor(rng() * 2);
    for (let b = 0; b < nb; b++) {
      if (len < 34) break;
      const p = pts[Math.floor(n * (0.3 + rng() * 0.5))];
      drawCrack(g, p[0], p[1], a + (rng() < 0.5 ? 1 : -1) * (0.45 + rng() * 0.55), len * (0.28 + rng() * 0.24), width * 0.6, seed * 7 + b * 13 + 1, depth + 1);
    }
  }
}

function buildSaharaFar(g) {
  g.save(); g.translate(-FAR_L, 0);
  // 1) 赭石底色
  const bg = g.createLinearGradient(0, 0, 90, 1000);
  bg.addColorStop(0, '#c9965e'); bg.addColorStop(0.42, '#c38a52'); bg.addColorStop(0.8, '#b37846'); bg.addColorStop(1, '#9b633a');
  g.fillStyle = bg; g.fillRect(FAR_L, 0, FAR_W, 1000);

  // 2) 大尺度矿物晕染（低分辨率 fbm 放大）
  const nw = 300, nh = 169;
  const sm = kit.makeCanvas(nw, nh); const sc = sm.getContext('2d'); const id = sc.createImageData(nw, nh);
  const A = [215, 172, 114], B = [154, 95, 56], Lc = [232, 198, 148], Rc = [176, 96, 57];
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
    const u = i / nw, v = j / nh;
    const n = kit.fbm2D(u * 6.5, v * 5.2, 17, 4);
    const n2 = kit.fbm2D(u * 19 + 3.1, v * 15 + 9.4, 23, 3);
    const t = clamp((n - 0.34) * 2.4, 0, 1);
    const s = clamp((n2 - 0.55) * 3.6, 0, 1);
    const rust = clamp((0.44 - n) * 3.0, 0, 1);
    let r = lerp(B[0], A[0], t), gg = lerp(B[1], A[1], t), b = lerp(B[2], A[2], t);
    r = lerp(r, Lc[0], s * 0.65); gg = lerp(gg, Lc[1], s * 0.65); b = lerp(b, Lc[2], s * 0.65);
    r = lerp(r, Rc[0], rust * 0.5); gg = lerp(gg, Rc[1], rust * 0.5); b = lerp(b, Rc[2], rust * 0.5);
    const k = (j * nw + i) * 4; id.data[k] = r; id.data[k + 1] = gg; id.data[k + 2] = b; id.data[k + 3] = 255;
  }
  sc.putImageData(id, 0, 0);
  g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.globalAlpha = 0.84; g.drawImage(sm, FAR_L, 0, FAR_W, 1000); g.restore();

  // 3) 岩壁凹凸阴影（软渐变）
  for (let i = 0; i < 40; i++) {
    const rng = seededRandom(700 + i);
    const x = FAR_L + rng() * FAR_W, y = 20 + rng() * 860;
    const rx = 90 + rng() * 200, ry = 34 + rng() * 95, rot = (rng() - 0.5) * 0.5;
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    if (rng() < 0.58) { gr.addColorStop(0, 'rgba(84,44,25,0.19)'); gr.addColorStop(0.65, 'rgba(84,44,25,0.08)'); gr.addColorStop(1, 'rgba(84,44,25,0)'); }
    else { gr.addColorStop(0, 'rgba(245,208,152,0.19)'); gr.addColorStop(0.65, 'rgba(245,208,152,0.07)'); gr.addColorStop(1, 'rgba(245,208,152,0)'); }
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore();
  }

  // 4) 横向岩层带
  for (let k = 0; k < 8; k++) {
    const y0 = 34 + k * 108; const top = [], bot = [];
    for (let x = FAR_L - 24; x <= FAR_R + 24; x += 44) {
      const wob = 14 * Math.sin(x * 0.0065 + k * 1.9) + 22 * (kit.noise1D(x * 0.004 + k * 13.7, 41) - 0.5) * 2;
      top.push([x, y0 + wob]); bot.push([x, y0 + 80 + wob * 0.7 + 12 * Math.sin(x * 0.012 + k)]);
    }
    g.beginPath(); g.moveTo(top[0][0], top[0][1]); for (let i = 1; i < top.length; i++) g.lineTo(top[i][0], top[i][1]);
    for (let i = bot.length - 1; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]); g.closePath();
    g.fillStyle = k % 2 ? 'rgba(240,198,142,0.055)' : 'rgba(100,55,30,0.085)'; g.fill();
    g.save(); g.strokeStyle = 'rgba(76,40,22,0.14)'; g.lineWidth = 2.2; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(top[0][0], top[0][1]); for (let i = 1; i < top.length; i++) g.lineTo(top[i][0], top[i][1]); g.stroke();
    g.strokeStyle = 'rgba(248,213,160,0.13)'; g.lineWidth = 1.5;
    g.beginPath(); for (let i = 0; i < top.length; i++) { const p = top[i]; if (i === 0) g.moveTo(p[0], p[1] + 3.4); else g.lineTo(p[0], p[1] + 3.4); } g.stroke();
    g.restore();
  }

 // 5) 片状剥落的岩石小面（高光 + 暗部）
  for (let i = 0; i < 268; i++) {
    const rng = seededRandom(1100 + i);
    const x = FAR_L + rng() * FAR_W, y = rng() * 880, w = 14 + rng() * 86, h = 7 + rng() * 30, rot = (rng() - 0.5) * 1.2;
    const pts = [];
    const nv = 5 + Math.floor(rng() * 2);
    for (let j = 0; j < nv; j++) { const a = (j / nv) * TAU + rot; const rr = 0.68 + rng() * 0.58; pts.push([x + Math.cos(a) * w * rr, y + Math.sin(a) * h * rr]); }
    const light = rng() < 0.52;
    g.beginPath(); traceSmooth(g, pts, true, 0.06);
    g.fillStyle = light ? 'rgba(243,204,148,' + (0.035 + rng() * 0.10) + ')' : 'rgba(74,38,20,' + (0.035 + rng() * 0.09) + ')'; g.fill();
    g.strokeStyle = light ? 'rgba(250,220,170,0.19)' : 'rgba(61,31,17,0.22)'; g.lineWidth = 1.3; g.stroke();
  }

  // 5b) 细颗粒 overlay 噪声（让岩面有砂砾般粗粝的纹理）
  const grainTile = kit.getCached('s01_sahara_grain_tile', 256, 256, (tg) => {
    const im = tg.createImageData(256, 256);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const n = kit.fbm2D(i * 0.055, j * 0.055, 993, 3);
      const fine = kit.hash01(i, j, 5, 123);
      const v = clamp(128 + (n - 0.5) * 105 + (fine - 0.5) * 120, 0, 255);
      const k = (j * 256 + i) * 4; im.data[k] = v; im.data[k + 1] = v * 0.96; im.data[k + 2] = v * 0.88; im.data[k + 3] = 255;
    }
    tg.putImageData(im, 0, 0);
  });
  g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.5; g.fillStyle = g.createPattern(grainTile, 'repeat'); g.fillRect(FAR_L, 0, FAR_W, 1000); g.restore();
  // 5c) 石面小孔与剥落坑
  for (let i = 0; i < 1110; i++) {
    const rng = seededRandom(9000 + i); const x = FAR_L + rng() * FAR_W, y = rng() * 880, r = 0.7 + rng() * 3.2;
    g.fillStyle = rng() < 0.55 ? 'rgba(66,34,18,' + (0.10 + rng() * 0.2) + ')' : 'rgba(248,216,164,' + (0.09 + rng() * 0.2) + ')';
    g.beginPath(); g.ellipse(x, y, r, r * (0.5 + rng() * 0.5), rng() * 3, 0, TAU); g.fill();
    if (rng() < 0.4) { g.fillStyle = 'rgba(248,216,164,0.2)'; g.beginPath(); g.arc(x + 0.7, y - r * 0.55, r * 0.55, 0, TAU); g.fill(); }
  }

  // 6) 裂隙（暗线 + 受光边）
  const cracks = [[-320, 90, 0.5, 210, 3.2], [-170, 250, 0.9, 160, 2.6], [60, 40, 0.9, 180, 3.4], [420, 0, 1.0, 150, 2.6], [745, 0, 1.2, 190, 3.1],
    [1010, 40, 0.85, 200, 3.0], [1310, 70, 1.15, 180, 3.2], [-370, 520, 0.3, 170, 2.4], [300, 560, 0.55, 150, 2.2], [960, 480, 0.6, 160, 2.4],
    [1180, 560, 0.42, 170, 2.8], [520, 760, 0.5, 120, 2.2],
    [-820, 180, 0.5, 170, 2.8], [-620, 380, 0.8, 160, 2.6], [-930, 470, 0.7, 150, 2.4],
    [1520, 140, 1.0, 170, 3.0], [1720, 420, 0.7, 180, 2.8], [1980, 240, 0.9, 160, 2.6], [1880, 600, 0.5, 140, 2.4]];
  cracks.forEach((c, i) => drawCrack(g, c[0], c[1], c[2], c[3], c[4], 7000 + i * 37, 0));

  // 7) 细砂颗粒与矿物星点
  kit.speckle(g, FAR_L, 0, FAR_W, 1000, { seed: 31, count: 6440, color: '#f7dbaa', alpha: 0.2, minR: 0.3, maxR: 1.5 });
  kit.speckle(g, FAR_L, 0, FAR_W, 1000, { seed: 47, count: 4650, color: '#392111', alpha: 0.2, minR: 0.3, maxR: 1.3 });
  kit.speckle(g, FAR_L, 0, FAR_W, 1000, { seed: 59, count: 1610, color: '#a04a2d', alpha: 0.2, minR: 0.8, maxR: 2.6 });
  // 矿物粉团簇
  for (let i = 0; i < 161; i++) {
    const rng = seededRandom(5000 + i); const cx = FAR_L + rng() * FAR_W, cy = rng() * 870;
    g.fillStyle = rng() < 0.5 ? 'rgba(240,207,155,0.24)' : 'rgba(146,72,42,0.22)';
    for (let j = 0; j < 4 + Math.floor(rng() * 5); j++) { g.beginPath(); g.arc(cx + (rng() - 0.5) * 34, cy + (rng() - 0.5) * 24, 0.8 + rng() * 1.6, 0, TAU); g.fill(); }
  }

  // 8) 远景：淡褪的史前太阳图腾、手印与小岩刻
  drawSunTotem(g, 168, 256, 46, '#562f1d', 0.30, 11);
  drawSunTotem(g, -250, 122, 58, '#5f3320', 0.24, 23);
  drawSunTotem(g, 1112, 178, 40, '#6a3b23', 0.26, 37);
  drawSunTotem(g, 1294, 592, 26, '#5a2f1c', 0.2, 41);
  drawHand(g, 300, 222, 0.95, 0.25, 'rgba(244,217,172,0.62)', 0.52, false);
  drawHand(g, 1188, 350, 1.02, -0.35, 'rgba(244,217,172,0.6)', 0.48, true);
  drawHand(g, 1098, 486, 0.8, 0.1, 'rgba(151,72,42,0.9)', 0.52, false);
  drawHand(g, -268, 560, 0.9, 0.4, 'rgba(243,214,166,0.65)', 0.42, true);
  drawHand(g, -120, 300, 0.75, -0.2, 'rgba(145,70,40,0.9)', 0.44, false);
  drawHand(g, 1340, 176, 0.72, 0.3, 'rgba(147,71,41,0.9)', 0.5, false);
  // 螺旋岩刻
  for (const sp of [[-334, 238, 26, 5], [1258, 444, 22, 9]]) {
    g.save(); g.strokeStyle = '#4f2b1a'; g.globalAlpha *= 0.34; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath();
    for (let u = 0; u <= 3.4; u += 0.1) { const rr = 3 + u * 6.4, a = u * TAU * 0.86; const x = sp[0] + Math.cos(a) * rr, y = sp[1] + Math.sin(a) * rr; if (u === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke(); g.restore();
  }
  // 淡褪的长角野山羊（远景岩刻）
  drawIbex(g, -116, 412, 1.08, '#552e1c', 0.36, 7);
  drawIbex(g, 1062, 432, 1.16, '#552e1c', 0.34, 13);
  drawIbex(g, 300, 330, 0.72, '#552e1c', 0.24, 19);
  // 8b) 两侧出血区的岩刻：local 0.15/5.85 远端视差会把它们卷进画面
  drawSunTotem(g, -560, 332, 44, '#562f1d', 0.28, 53);
  drawSunTotem(g, 1548, 250, 46, '#5a2f1c', 0.27, 61);
  drawSunTotem(g, 1860, 476, 36, '#5f3320', 0.23, 67);
  drawSunTotem(g, -840, 214, 38, '#5f3320', 0.24, 71);
  drawHand(g, -476, 178, 0.92, 0.2, 'rgba(244,217,172,0.6)', 0.5, true);
  drawHand(g, -640, 562, 0.84, -0.3, 'rgba(151,72,42,0.9)', 0.5, false);
  drawHand(g, 1502, 540, 0.95, 0.15, 'rgba(244,217,172,0.62)', 0.5, false);
  drawHand(g, 1650, 330, 0.86, -0.2, 'rgba(145,70,40,0.9)', 0.46, true);
  drawHand(g, 1930, 196, 0.9, 0.3, 'rgba(244,217,172,0.58)', 0.46, false);
  drawIbex(g, -648, 404, 1.12, '#552e1c', 0.34, 43);
  drawIbex(g, 1574, 434, 1.16, '#552e1c', 0.34, 47);
  drawIbex(g, 1826, 580, 1.0, '#552e1c', 0.3, 51);
  drawIbex(g, -880, 430, 0.96, '#552e1c', 0.3, 57);
  for (const sp of [[-730, 300, 24, 59], [1680, 150, 24, 63]]) {
    g.save(); g.strokeStyle = '#4f2b1a'; g.globalAlpha *= 0.34; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath();
    for (let u = 0; u <= 3.4; u += 0.1) { const rr = 3 + u * 6.4, a = u * TAU * 0.86; const x = sp[0] + Math.cos(a) * rr, y = sp[1] + Math.sin(a) * rr; if (u === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke(); g.restore();
  }

  g.restore();
}

// 中景路面单独缓存：保持 1.0× 世界坐标，不被远景视差平移。
function buildSaharaRoadLayer(g) {
  g.save(); g.translate(OX, 0);
  buildSaharaRoad(g);
  g.restore();
}

// 暗角放在屏幕空间，避免随远景/中景滚动时中心偏移。
function buildSaharaVignette(g) {
  g.save(); g.translate(OX, 0);
  const vg = g.createRadialGradient(VIEW_W * 0.5, 470, 380, VIEW_W * 0.5, 500, 1050);
  vg.addColorStop(0, 'rgba(50,25,12,0)'); vg.addColorStop(0.72, 'rgba(50,25,12,0.08)'); vg.addColorStop(1, 'rgba(40,19,9,0.34)');
  g.fillStyle = vg; g.fillRect(LEFT, 0, VIEW_W, 1000);
  g.restore();
}

function drawIbex(g, x, y, s, col, alpha, seed) {
  g.save(); g.translate(x, y); g.scale(s, s); g.globalAlpha *= alpha; g.strokeStyle = col; g.fillStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
  g.lineWidth = 3;
  // body
  g.beginPath(); g.ellipse(0, 0, 27, 12, -0.08, 0, TAU); g.stroke();
  // neck + head
  g.beginPath(); g.moveTo(21, -6); g.quadraticCurveTo(33, -22, 38, -32); g.stroke();
  g.beginPath(); g.ellipse(42, -36, 9, 5.5, 0.45, 0, TAU); g.fill();
  // long curved horns
  for (let k = 0; k < 2; k++) {
    g.beginPath(); g.moveTo(40 + k * 3, -42); g.quadraticCurveTo(22 + k * 6, -66 - k * 3, 10 + k * 5, -44 - k * 8); g.lineWidth = 2.6; g.stroke();
  }
  // legs
  for (const lx of [-18, -7, 10, 20]) { g.beginPath(); g.moveTo(lx, 8); g.lineTo(lx - 2, 26); g.lineWidth = 2.4; g.stroke(); }
  // tail
  g.beginPath(); g.moveTo(-26, -2); g.lineTo(-34, -10); g.stroke();
  g.restore();
}

function buildSaharaRoad(g) {
  const rng = seededRandom(808);
  const topAt = (x) => 811 + 10 * Math.sin(x * 0.011 + 0.7) + 16 * (kit.noise1D(x * 0.005 + 2.3, 77) - 0.5) * 2;
  // base slab
  const pts = [];
  for (let x = LEFT - 30; x <= RIGHT + 30; x += 32) pts.push([x, topAt(x)]);
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.lineTo(RIGHT + 30, 1004); g.lineTo(LEFT - 30, 1004); g.closePath();
  const rg = g.createLinearGradient(0, 800, 0, 1000);
  rg.addColorStop(0, '#b56f44'); rg.addColorStop(0.35, '#a05a38'); rg.addColorStop(0.72, '#84462c'); rg.addColorStop(1, '#663320');
  g.fillStyle = rg; g.fill();
  // wavy strata bands
  const bands = [['rgba(233,186,124,0.30)', 826, 20], ['rgba(129,61,36,0.42)', 850, 30], ['rgba(206,132,78,0.20)', 882, 24],
    ['rgba(96,44,27,0.45)', 906, 34], ['rgba(188,108,66,0.24)', 942, 26], ['rgba(70,30,19,0.42)', 966, 40]];
  for (let k = 0; k < bands.length; k++) {
    const col = bands[k][0], y0 = bands[k][1], h = bands[k][2];
    const top = [], bot = [];
    for (let x = LEFT - 24; x <= RIGHT + 24; x += 42) {
      const w1 = 8 * Math.sin(x * 0.012 + k * 1.7) + 14 * (kit.noise1D(x * 0.006 + k * 5.1 + 1, 97) - 0.5) * 2;
      top.push([x, y0 + w1]); bot.push([x, y0 + h + w1 * 0.6 + 5 * Math.sin(x * 0.02 + k)]);
    }
    g.beginPath(); g.moveTo(top[0][0], top[0][1]); for (let i = 1; i < top.length; i++) g.lineTo(top[i][0], top[i][1]);
    for (let i = bot.length - 1; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]); g.closePath(); g.fillStyle = col; g.fill();
    g.save(); g.strokeStyle = 'rgba(54,25,14,0.42)'; g.lineWidth = 2.6; g.lineJoin = 'round';
    g.beginPath(); for (let i = 0; i < top.length; i++) { if (i === 0) g.moveTo(top[i][0], top[i][1]); else g.lineTo(top[i][0], top[i][1]); } g.stroke();
    g.strokeStyle = 'rgba(250,212,155,0.16)'; g.lineWidth = 1.5;
    g.beginPath(); for (let i = 0; i < top.length; i++) { if (i === 0) g.moveTo(top[i][0], top[i][1] - 3); else g.lineTo(top[i][0], top[i][1] - 3); } g.stroke();
    g.restore();
  }
  // 矿粉涂抹路径（轮下的淡金粉痕）
  for (let i = 0; i < 70; i++) {
    const x = LEFT + i * (VIEW_W / 69) + (rng() - 0.5) * 20;
    const y = 846 + (rng() - 0.5) * 12 + 3 * Math.sin(x * 0.02);
    g.fillStyle = i % 3 === 0 ? 'rgba(245,212,158,0.20)' : (i % 3 === 1 ? 'rgba(214,132,76,0.24)' : 'rgba(93,43,27,0.22)');
    g.beginPath(); g.ellipse(x, y, 22 + rng() * 26, 3.5 + rng() * 4.5, (rng() - 0.5) * 0.15, 0, TAU); g.fill();
  }
  for (let i = 0; i < 420; i++) {
    const x = LEFT + rng() * VIEW_W, y = 832 + rng() * 42;
    g.fillStyle = rng() < 0.55 ? 'rgba(247,216,165,0.34)' : 'rgba(124,60,35,0.36)';
    g.beginPath(); g.arc(x, y, 0.5 + rng() * 1.7, 0, TAU); g.fill();
  }
  // 石块 / 石板 / 卵石
  for (let i = 0; i < 32; i++) {
    const x = LEFT + rng() * VIEW_W, y = 858 + rng() * 122, w = 6 + rng() * 26, h = 3 + rng() * 11;
    g.save(); g.translate(x, y); g.rotate((rng() - 0.5) * 0.3);
    g.fillStyle = 'rgba(55,27,16,0.35)'; g.beginPath(); g.ellipse(2, 2.5, w, h, 0, 0, TAU); g.fill();
    g.fillStyle = rng() < 0.5 ? '#b47547' : '#9c5a37'; g.beginPath(); traceSmooth(g, blobPts(0, 0, w, h, 30 + i, 8, 0.2), true, 0.4); g.fill();
    g.fillStyle = 'rgba(241,201,144,0.28)'; g.beginPath(); g.ellipse(-w * 0.2, -h * 0.35, w * 0.55, h * 0.36, 0, 0, TAU); g.fill();
    g.restore();
  }
  // 大块岩层露头
  for (const s of [[90, 968, 120, 22, 0.06], [1210, 958, 140, 26, -0.05], [-280, 952, 150, 30, 0.04], [640, 986, 170, 22, -0.03]]) {
    g.save(); g.translate(s[0], s[1]); g.rotate(s[4]);
    g.fillStyle = 'rgba(58,28,16,0.34)'; g.beginPath(); g.ellipse(4, 5, s[2], s[3], 0, 0, TAU); g.fill();
    g.fillStyle = '#b57849'; g.beginPath(); traceSmooth(g, blobPts(0, 0, s[2], s[3], 900 + s[0], 12, 0.14), true, 0.5); g.fill();
    g.strokeStyle = 'rgba(243,205,148,0.28)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-s[2] * 0.72, -s[3] * 0.3); g.quadraticCurveTo(0, -s[3] * 1.1, s[2] * 0.64, -s[3] * 0.28); g.stroke();
    g.strokeStyle = 'rgba(58,28,16,0.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-s[2] * 0.66, s[3] * 0.34); g.quadraticCurveTo(0, s[3] * 0.92, s[2] * 0.6, s[3] * 0.3); g.stroke();
    g.restore();
  }
}

// ---------------------------------------------------------------- herders & cattle
function drawCow(ctx, cx, ground, s, dir, look, seed, tint, t) {
  const rng = seededRandom(seed + 50);
  const TONE = [
    { fill: 'rgba(210,158,96,0.88)', patch: 'rgba(148,74,43,0.82)', hi: 'rgba(240,213,165,0.5)' },
    { fill: 'rgba(230,203,155,0.86)', patch: 'rgba(166,96,58,0.72)', hi: 'rgba(246,226,186,0.55)' },
    { fill: 'rgba(166,88,53,0.86)', patch: 'rgba(96,44,27,0.78)', hi: 'rgba(222,170,110,0.5)' },
  ][tint];
  const fill = TONE.fill, patch = TONE.patch, line = 'rgba(43,28,21,0.94)';
  ctx.save();
  ctx.translate(cx, ground); ctx.scale(dir * s, s);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // tail (behind body)
  const tailX = -56 + Math.sin(t * 2.1 + seed) * 4 * (1 - look * 0.6), tailY = -8 - look * 12;
  ctx.strokeStyle = line; ctx.lineWidth = 3.8;
  ctx.beginPath(); ctx.moveTo(-46, -70); ctx.quadraticCurveTo(-66, -52, tailX, tailY); ctx.stroke();
  ctx.fillStyle = patch; ctx.beginPath(); traceSmooth(ctx, blobPts(tailX, tailY, 6.2, 11.5, seed + 31, 8, 0.2), true, 0.5); ctx.fill();
  ctx.strokeStyle = line; ctx.lineWidth = 2.4; ctx.stroke();
  // legs (steps ease to a stop when the herd looks up)
  const walk = 1 - look, ph = t * 5.4 + seed;
  const legs = [[-34, 0], [30, 0], [-22, 1], [40, 1]];
  for (let i = 0; i < 4; i++) {
    const lx = legs[i][0], near = i >= 2;
    const sw = Math.sin(ph + i * 2.1) * 5.4 * walk * (near ? 1 : -0.72);
    const kx = lx + sw * 0.35 - 2, ky = -20, hoofX = lx + sw * 0.8 + (i % 2 ? -2 : 2);
    ctx.strokeStyle = near ? line : 'rgba(43,28,21,0.58)'; ctx.lineWidth = near ? 8.2 : 6.8;
    ctx.beginPath(); ctx.moveTo(lx, -30); ctx.quadraticCurveTo(kx, ky, hoofX, -1); ctx.stroke();
    ctx.strokeStyle = near ? (tint === 1 ? '#c99558' : '#b8743f') : 'rgba(145,82,42,0.78)'; ctx.lineWidth = near ? 4.4 : 3.4;
    ctx.beginPath(); ctx.moveTo(lx, -29); ctx.quadraticCurveTo(kx, ky, hoofX, -2); ctx.stroke();
    ctx.strokeStyle = line; ctx.lineWidth = 5.4; ctx.beginPath(); ctx.moveTo(hoofX - 3, 0); ctx.lineTo(hoofX + 6, 0); ctx.stroke();
  }
  // body
  const body = [[-54, -56], [-49, -82], [-26, -96], [2, -100], [28, -96], [50, -86], [58, -60], [50, -38], [26, -27], [-18, -26], [-43, -36]];
  fillPts(ctx, body, fill, seed + 1, 2.0, 0.5, 0.97);
  ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(2, -97); ctx.quadraticCurveTo(16, -118, 40, -92); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = line; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(0, -97); ctx.quadraticCurveTo(16, -119, 42, -91); ctx.stroke();
  // clipped coat pattern, pigment wear & ribs
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, jitter(body, 1.6, seed + 4), true, 0.5); ctx.clip();
  ctx.fillStyle = patch; ctx.beginPath(); traceSmooth(ctx, blobPts(-16 + rng() * 14, -66 + rng() * 10, 24 + rng() * 8, 19 + rng() * 6, seed + 6, 9, 0.24), true, 0.5); ctx.fill();
  ctx.beginPath(); traceSmooth(ctx, blobPts(28 + rng() * 7, -46, 14, 13, seed + 9, 8, 0.25), true, 0.5); ctx.fill();
  for (let i = 0; i < 26; i++) { ctx.fillStyle = i % 2 ? 'rgba(215,168,108,0.48)' : 'rgba(78,38,22,0.3)'; ctx.beginPath(); ctx.arc(-52 + rng() * 108, -98 + rng() * 70, 0.8 + rng() * 2.4, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = 'rgba(43,28,21,0.48)'; ctx.lineWidth = 2.3;
  for (let i = 0; i < 3; i++) { const x0 = -34 + i * 24; ctx.beginPath(); ctx.moveTo(x0, -86 + i * 2); ctx.quadraticCurveTo(x0 + 8 + i * 2, -58, x0 - 2 + i * 2, -34); ctx.stroke(); }
  ctx.fillStyle = 'rgba(244,222,180,0.62)'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-26 + i * 13, -89 + Math.sin(i) * 2, 2.2, 0, TAU); ctx.fill(); }
  ctx.restore();
  rough(ctx, body, line, 4.6, seed + 2, { closed: true, amp: 1.9, passes: 2, alpha: 0.95 });
  // neck + head: grazing → raised and alert
  const hx = lerp(61, 56, look), hy = lerp(-22, -94, look), ang = lerp(0.98, 0.08, look);
  const neck = [[36, -92], [48, -94], [hx + 4, hy - 7], [hx - 10, hy + 6], [38, -64]];
  fillPts(ctx, neck, fill, seed + 11, 1.4, 0.4, 0.97);
  ctx.strokeStyle = line; ctx.lineWidth = 4.0; ctx.beginPath(); ctx.moveTo(44, -94); ctx.quadraticCurveTo(52, -68, hx - 4, hy + 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(38, -70); ctx.lineTo(hx - 8, hy + 8); ctx.stroke();
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
  for (let k = 0; k < 2; k++) {
    const sg = k === 0 ? -1 : 1;
    ctx.strokeStyle = line; ctx.lineWidth = 5.6; ctx.beginPath(); ctx.moveTo(sg * 2 - 2, -9); ctx.quadraticCurveTo(sg * 10 - 2, -30, sg * 23 - 2, -35); ctx.stroke();
    ctx.strokeStyle = P.gold; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.moveTo(sg * 2 - 2, -9); ctx.quadraticCurveTo(sg * 10 - 2, -30, sg * 23 - 2, -35); ctx.stroke();
  }
  ctx.fillStyle = fill; ctx.strokeStyle = line; ctx.lineWidth = 2.8;
  ctx.beginPath(); ctx.ellipse(-8, 0, 8, 4.0, -0.5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(0, 0, 18, 11.5, 0, 0, TAU); ctx.fill(); ctx.lineWidth = 4.0; ctx.stroke();
  ctx.fillStyle = patch; ctx.beginPath(); ctx.ellipse(15, 3.2, 9, 7.2, 0.1, 0, TAU); ctx.fill(); ctx.lineWidth = 3.4; ctx.stroke();
  const ea = clamp((look - 0.25) * 2.2, 0.35, 1);
  ctx.fillStyle = line; ctx.beginPath(); ctx.arc(3, -2.6, 1.7 + ea * 1.7, 0, TAU); ctx.fill();
  ctx.fillStyle = P.cream; ctx.beginPath(); ctx.arc(2.4, -3.3, 0.7 + ea * 0.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(43,28,21,0.72)'; ctx.lineWidth = 2.0; ctx.beginPath(); ctx.arc(19, 2.6, 2.4, 0.2, 2.6); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawHerder(ctx, cx, ground, s, toDir, look, seed, t, tint) {
  const rng = seededRandom(seed + 77);
  const T = [
    { fill: 'rgba(160,79,47,0.93)', skin: 'rgba(228,185,126,0.96)', band: '#e7c380' },
    { fill: 'rgba(208,155,92,0.93)', skin: 'rgba(236,200,148,0.96)', band: '#a0462b' },
    { fill: 'rgba(124,59,37,0.93)', skin: 'rgba(222,173,114,0.96)', band: '#e2b66e' },
  ][tint];
  const fill = T.fill, skin = T.skin, line = '#2b1c15';
  const sx = toDir * (1 - 2 * look);
  const clampS = Math.abs(sx) < 0.08 ? (sx < 0 ? -0.08 : 0.08) : sx;
  ctx.save(); ctx.translate(cx, ground); ctx.scale(clampS * s, s);
  const walk = 1 - look;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // striding legs
  const sw = Math.sin(t * 5.2 + seed) * 6 * walk;
  for (const leg of [[-7, sw], [7, -sw]]) {
    ctx.strokeStyle = line; ctx.lineWidth = 8.0; ctx.beginPath(); ctx.moveTo(leg[0], -70); ctx.quadraticCurveTo(leg[0] + leg[1] * 0.4 + 2, -38, leg[0] + leg[1] + (leg[0] > 0 ? 3 : -1), -1); ctx.stroke();
    ctx.strokeStyle = fill; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(leg[0], -69); ctx.quadraticCurveTo(leg[0] + leg[1] * 0.4 + 2, -38, leg[0] + leg[1] + (leg[0] > 0 ? 3 : -1), -3); ctx.stroke();
  }
  // staff with a knob
  ctx.strokeStyle = line; ctx.lineWidth = 5.6; ctx.beginPath(); ctx.moveTo(24, -86); ctx.lineTo(27, 0); ctx.stroke();
  ctx.strokeStyle = P.gold; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(24, -85); ctx.lineTo(27, -2); ctx.stroke();
  ctx.fillStyle = P.rust; ctx.beginPath(); ctx.arc(23.4, -92, 4.6, 0, TAU); ctx.fill(); ctx.lineWidth = 2.6; ctx.strokeStyle = line; ctx.stroke();
  // torso
  const torso = [[-13, -121], [13, -123], [19, -100], [21, -68], [2, -62], [-21, -68], [-18, -98]];
  fillPts(ctx, torso, fill, seed + 3, 1.8, 0.5, 0.97);
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, jitter(torso, 1.2, seed + 5), true, 0.5); ctx.clip();
  ctx.strokeStyle = 'rgba(43,28,21,0.55)'; ctx.lineWidth = 2.2;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-19, -104 + i * 11); ctx.quadraticCurveTo(0, -99 + i * 11, 19, -105 + i * 11); ctx.stroke(); }
  ctx.fillStyle = T.band; for (let i = 0; i < 3; i++) ctx.fillRect(-20, -92 + i * 11, 40, 2.8);
  for (let i = 0; i < 12; i++) { ctx.fillStyle = 'rgba(210,160,100,0.48)'; ctx.beginPath(); ctx.arc(-16 + rng() * 32, -120 + rng() * 55, 0.7 + rng() * 1.9, 0, TAU); ctx.fill(); }
  ctx.restore();
  rough(ctx, torso, line, 4.2, seed + 4, { closed: true, amp: 1.7, passes: 2, alpha: 0.95 });
  // skirt fringe
  ctx.strokeStyle = line; ctx.lineWidth = 2.4;
  for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 7, -65); ctx.lineTo(i * 8 + (i % 2), -54); ctx.stroke(); }
  // arms: resting → flung up
  const handX = lerp(21, 44, look), handY = lerp(-64, -112, look);
  const elbowX = lerp(24, 32, look), elbowY = lerp(-86, -122, look);
  ctx.strokeStyle = line; ctx.lineWidth = 7.4; ctx.beginPath(); ctx.moveTo(12, -116); ctx.quadraticCurveTo(elbowX, elbowY, handX, handY); ctx.stroke();
  ctx.strokeStyle = skin; ctx.lineWidth = 3.8; ctx.beginPath(); ctx.moveTo(12, -116); ctx.quadraticCurveTo(elbowX, elbowY, handX, handY); ctx.stroke();
  const hand2X = lerp(-18, -28, look), hand2Y = lerp(-62, -116, look);
  const elbow2X = lerp(-24, -32, look), elbow2Y = lerp(-86, -120, look);
  ctx.strokeStyle = line; ctx.lineWidth = 7.2; ctx.beginPath(); ctx.moveTo(-12, -116); ctx.quadraticCurveTo(elbow2X, elbow2Y, hand2X, hand2Y); ctx.stroke();
  ctx.strokeStyle = skin; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.moveTo(-12, -116); ctx.quadraticCurveTo(elbow2X, elbow2Y, hand2X, hand2Y); ctx.stroke();
  ctx.fillStyle = skin; ctx.strokeStyle = line; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(handX, handY, 4.3, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(hand2X, hand2Y, 4.3, 0, TAU); ctx.fill(); ctx.stroke();
  if (look > 0.4) { ctx.strokeStyle = skin; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(handX + 2, handY - 2); ctx.lineTo(handX + 10, handY - 8); ctx.stroke(); }
  // neck + head
  const hy = -143;
  ctx.strokeStyle = line; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, -123); ctx.lineTo(0, -131); ctx.stroke();
  ctx.fillStyle = skin; ctx.strokeStyle = line; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.arc(0, hy, 13, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = line; ctx.beginPath(); ctx.arc(0, hy - 2, 13.3, Math.PI * 1.02, Math.PI * 1.98); ctx.quadraticCurveTo(0, hy - 8, -13, hy - 2); ctx.fill();
  // ostrich-feather crest
  for (let k = 0; k < 2; k++) {
    const fc = [[-3 - k * 3, hy - 12], [-9 - k * 4, hy - 27 - k * 3], [-18 - k * 5, hy - 37 - k * 2]];
    strokePts(ctx, fc, line, 4.0, false, seed + 21 + k, 0.5, 1.0, 0.9);
    strokePts(ctx, fc, k ? P.rust : P.gold, 2.1, false, seed + 22 + k, 0.5, 1.0, 0.95);
  }
  // face appears after turning around
  if (look > 0.3) {
    const fa = clamp((look - 0.3) / 0.3, 0, 1);
    ctx.save(); ctx.globalAlpha *= fa;
    ctx.fillStyle = line;
    ctx.beginPath(); ctx.arc(-4.6, hy - 1.5, 2.2, 0, TAU); ctx.arc(4.8, hy - 1.5, 2.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f6e2b8'; ctx.beginPath(); ctx.arc(-5.1, hy - 2, 0.7, 0, TAU); ctx.arc(4.3, hy - 2, 0.7, 0, TAU); ctx.fill();
    ctx.strokeStyle = line; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-7.4, hy - 6.4); ctx.lineTo(-2.4, hy - 7.4); ctx.moveTo(2.6, hy - 7.4); ctx.lineTo(7.6, hy - 6.4); ctx.stroke();
    ctx.fillStyle = '#3a1d12'; ctx.beginPath(); ctx.ellipse(0, hy + 6.6, 3.5 + look * 1.1, 4.8 + look * 1.2, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function lookAmount(local) {
  // 2.00s 强拍：回头 → 保持 → 3.55s 后转回去；4.2s 前完全复原
  const rise = smoothstep(2.0, 2.28, local);
  const fall = 1 - smoothstep(3.55, 3.95, local);
  return clamp(rise * fall, 0, 1);
}

const HERD = [
  // cows: [x, ground, scale, dir, seed, tint]
  [-326, 806, 1.24, 1, 401, 1], [-106, 812, 1.3, 1, 402, 0], [126, 812, 1.04, 1, 403, 2], [206, 806, 1.3, 1, 404, 1],
  [972, 812, 1.24, -1, 405, 0], [1128, 812, 1.3, -1, 407, 2], [1228, 805, 1.02, -1, 408, 1], [1382, 812, 1.22, -1, 409, 0],
];
const HERDERS = [
  // herders: [x, ground, scale, toward-pelican dir, seed, tint, hasExclaim]
  [-198, 815, 1.12, 1, 503, 2, 0], [28, 816, 1.16, 1, 501, 0, 1], [74, 812, 0.86, 1, 502, 1, 0],
  [892, 816, 1.06, -1, 505, 2, 1], [1062, 814, 0.92, -1, 506, 0, 0], [1322, 816, 1.12, -1, 507, 1, 1],
];

function drawHerd(ctx, t, local, pose) {
  const look = lookAmount(local);
  // cows first, then the herders standing in front of them
  for (let i = 0; i < HERD.length; i++) {
    const c = HERD[i];
    drawCow(ctx, c[0], c[1], c[2], c[3], look, c[4], c[5], t);
  }
  for (let i = 0; i < HERDERS.length; i++) {
    const h = HERDERS[i];
    drawHerder(ctx, h[0], h[1], h[2], h[3], look, h[4], t, h[5]);
  }
  // 惊觉的“！”：强拍后弹出，3.85s 前收回
  const ea = smoothstep(2.08, 2.3, local) * (1 - smoothstep(3.5, 3.85, local));
  if (ea > 0.01) {
    const pop = kit.easeOutBack(clamp((local - 2.05) / 0.28, 0, 1));
    for (let i = 0; i < HERDERS.length; i++) {
      const h = HERDERS[i]; if (!h[6]) continue;
      exclaim(ctx, h[0] + h[3] * 26 * h[2], h[1] - 180 * h[2] * (0.9 + 0.1 * pop), 1.2 * pop, ea, P.char, h[3] * 0.1);
    }
    for (const i of [1, 2, 3, 5, 6]) {
      const c = HERD[i]; if (!c) continue;
      exclaim(ctx, c[0] + c[3] * 54 * c[2], c[1] - 160 * c[2] * (0.9 + 0.1 * pop), 0.92 * pop, ea * 0.92, P.rustDeep, c[3] * 0.12);
    }
  }
}

// ---------------------------------------------------------------- rock-art pelican & wooden-wheel bike
function rockTube(ctx, a, b, w, color, seed, alpha) {
  const pts = segPts(a, b, seed, 1.6);
  // charcoal under-stroke
  strokePts(ctx, pts, P.char, w + 4.8, false, seed + 3, 0.5, 1.2, 0.9 * (alpha === undefined ? 1 : alpha));
  strokePts(ctx, pts, color, w, false, seed + 5, 0.5, 1.4, alpha === undefined ? 1 : alpha);
  // light mineral streak
  strokePts(ctx, pts, P.cream, w * 0.2, false, seed + 8, 0.5, 1.6, 0.45 * (alpha === undefined ? 1 : alpha));
}
function rockPolyTube(ctx, pts, w, color, seed) {
  strokePts(ctx, pts, P.char, w + 4.8, false, seed, 0.5, 1.4, 0.9);
  strokePts(ctx, pts, color, w, false, seed + 7, 0.5, 1.5, 1);
}
function rockWheel(ctx, pose, which, seed) {
  const w = pose.wheels[which]; const hub = w.hub;
  // wooden spokes
  const segs = spokeSegments(pose, which, 10);
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const a = { x: s.x1, y: s.y1 }, b = { x: s.x2, y: s.y2 };
    const pts = segPts(a, b, seed + i * 11, 3.2);
    strokePts(ctx, pts, P.char, 5.6, false, seed + i * 13 + 1, 0.5, 1.2, 0.88);
    strokePts(ctx, pts, i % 2 ? P.gold : P.ochre, 2.7, false, seed + i * 13 + 2, 0.5, 1.2, 0.95);
  }
  // tyre (rough double pass)
  for (let p = 0; p < 2; p++) {
    const pts = ringPts(hub.x, hub.y, w.r - 5, seed + 50 + p * 17, 2.2 + p * 1.2, 34);
    strokePts(ctx, pts, P.char, p === 0 ? 10.5 : 4.4, true, seed + 60 + p, 0.5, 0, p === 0 ? 0.94 : 0.5);
  }
  // wooden rim
  strokePts(ctx, ringPts(hub.x, hub.y, w.rimR - 5, seed + 77, 1.5, 30), P.ochre, 5.2, true, seed + 78, 0.5, 0, 0.96);
  strokePts(ctx, ringPts(hub.x, hub.y, w.rimR - 8, seed + 79, 1.5, 30), P.rustDeep, 1.8, true, seed + 80, 0.5, 0, 0.7);
  // pegs round outer
  for (let i = 0; i < 8; i++) {
    const a = w.angle + (i / 8) * TAU + 0.2;
    ctx.strokeStyle = P.char; ctx.lineWidth = 4.2; ctx.lineCap = 'round'; ctx.beginPath();
    ctx.moveTo(hub.x + Math.cos(a) * (w.r + 0.5), hub.y + Math.sin(a) * (w.r + 0.5));
    ctx.lineTo(hub.x + Math.cos(a) * (w.r + 4.6), hub.y + Math.sin(a) * (w.r + 4.6)); ctx.stroke();
  }
  // hub
  ctx.fillStyle = P.char; ctx.beginPath(); traceSmooth(ctx, blobPts(hub.x, hub.y, 13, 13, seed + 81, 10, 0.16), true, 0.5); ctx.fill();
  ctx.fillStyle = P.gold; ctx.beginPath(); ctx.arc(hub.x, hub.y, 4.6, 0, TAU); ctx.fill();
  ctx.strokeStyle = P.ochre; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(hub.x, hub.y, 8, 0, TAU); ctx.stroke();
}

function rockPedal(ctx, p) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(-0.04);
  ctx.fillStyle = P.char; ctx.beginPath(); ctx.ellipse(0, 0, 18, 5.6, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = P.ochre; ctx.beginPath(); ctx.ellipse(-1.5, -1.2, 12, 2.2, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawRockBike(ctx, pose, t) {
  const b = pose.bike;
  // far crank + pedal
  rockTube(ctx, b.bb, b.pedalFar, 4.5, P.rustDeep, 3101, 0.8);
  rockPedal(ctx, b.pedalFar);
  rockWheel(ctx, pose, 'rear', 3201);
  rockWheel(ctx, pose, 'front', 3209);
  // frame tubes
  for (let i = 0; i < b.tubes.length; i++) {
    const tube = b.tubes[i];
    if (tube.kind === 'crankNear' || tube.kind === 'crankFar') continue;
    const thin = tube.kind === 'chainstay' || tube.kind === 'seatstay' || tube.kind === 'seatpost' || tube.kind === 'stem';
    const col = thin ? P.rustDeep : (tube.kind === 'downtube' || tube.kind === 'toptube' ? P.rust : P.ochre);
    rockTube(ctx, tube.a, tube.b, thin ? Math.max(4.6, tube.w * 0.86) : tube.w * 1.02, col, 3300 + i * 9, 1);
    if (tube.kind === 'toptube' || tube.kind === 'downtube') {
      // 藤绳/刻痕小斜线
      const dx = tube.b.x - tube.a.x, dy = tube.b.y - tube.a.y, l = Math.hypot(dx, dy);
      ctx.strokeStyle = 'rgba(43,28,21,0.6)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      for (let k = 0.25; k < 0.8; k += 0.18) {
        const px = tube.a.x + dx * k, py = tube.a.y + dy * k;
        ctx.beginPath(); ctx.moveTo(px - dy / l * 4, py + dx / l * 4); ctx.lineTo(px + dy / l * 4, py - dx / l * 4); ctx.stroke();
      }
    }
  }
  rockPolyTube(ctx, b.forkPts, 7.6, P.ochre, 3421);
  // chain (beads)
  ctx.save(); ctx.strokeStyle = P.char; ctx.lineWidth = 3.6; ctx.setLineDash([5, 6]); ctx.lineDashOffset = -b.chain.phase;
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke();
  ctx.restore();
  // chainring
  strokePts(ctx, ringPts(b.bb.x, b.bb.y, b.chainringR, 3441, 1.3, 22), P.char, 6.6, true, 3442, 0.5, 0, 0.94);
  strokePts(ctx, ringPts(b.bb.x, b.bb.y, b.chainringR - 5, 3443, 1.0, 22), P.ochre, 2.4, true, 3444, 0.5, 0, 0.9);
  ctx.strokeStyle = P.char; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) { const a = pose.crankAngle + i * TAU / 5; ctx.beginPath(); ctx.moveTo(b.bb.x + Math.cos(a) * 7, b.bb.y + Math.sin(a) * 7); ctx.lineTo(b.bb.x + Math.cos(a) * (b.chainringR - 6), b.bb.y + Math.sin(a) * (b.chainringR - 6)); ctx.stroke(); }
  ctx.fillStyle = P.char; ctx.beginPath(); ctx.arc(b.bb.x, b.bb.y, 7.5, 0, TAU); ctx.fill();
  ctx.fillStyle = P.gold; ctx.beginPath(); ctx.arc(b.bb.x - 1.2, b.bb.y - 1.2, 2.4, 0, TAU); ctx.fill();
  // cog
  strokePts(ctx, ringPts(pose.bike.rearHub.x, pose.bike.rearHub.y, b.cogR + 1, 3451, 0.8, 14), P.char, 4.6, true, 3452, 0.5, 0, 0.9);
  // saddle
  fillPts(ctx, b.saddlePath, P.rust, 3501, 2.0, 0.5, 0.96);
  rough(ctx, b.saddlePath, P.char, 4.4, 3502, { closed: true, amp: 1.6, passes: 1 });
  ctx.strokeStyle = 'rgba(43,28,21,0.6)'; ctx.lineWidth = 1.9; ctx.beginPath(); ctx.moveTo(b.saddlePath[1][0] + 8, b.saddlePath[1][1] + 4); ctx.quadraticCurveTo(b.saddlePath[3][0], b.saddlePath[3][1] + 2, b.saddlePath[4][0] - 5, b.saddlePath[4][1] + 1); ctx.stroke();
  // handlebar
  rockPolyTube(ctx, b.handlebarPts, 6.8, P.ochre, 3551);
  rockTube(ctx, { x: b.handlebarPts[0][0], y: b.handlebarPts[0][1] }, b.gripNear, 8, P.rustDeep, 3561, 1);
  rockTube(ctx, { x: b.handlebarPts[4][0], y: b.handlebarPts[4][1] }, b.gripFar, 7, P.rustDeep, 3565, 1);
  // bell — a little white quartz pebble
  ctx.fillStyle = P.char; ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 7.6, 0, TAU); ctx.fill();
  ctx.fillStyle = P.chalk; ctx.beginPath(); ctx.arc(b.bell.x - 0.5, b.bell.y - 0.6, 4.8, 0, TAU); ctx.fill();
  ctx.fillStyle = P.char; ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 1.6, 0, TAU); ctx.fill();
}

function rockLeg(ctx, leg, seed, near) {
  const col = near ? P.rust : P.rustDeep;
  const pts = [[leg.hip.x, leg.hip.y], [leg.knee.x, leg.knee.y], [leg.foot.x, leg.foot.y]];
  strokePts(ctx, pts, P.char, 19.5, false, seed, 0.45, 1.5, near ? 0.94 : 0.8);
  strokePts(ctx, pts, col, 13.0, false, seed + 3, 0.45, 1.5, near ? 0.98 : 0.86);
  strokePts(ctx, [[lerp(leg.hip.x, leg.knee.x, 0.5), lerp(leg.hip.y, leg.knee.y, 0.5)], [leg.knee.x, leg.knee.y], [lerp(leg.knee.x, leg.foot.x, 0.5), lerp(leg.knee.y, leg.foot.y, 0.5)]], P.gold, 3.8, false, seed + 5, 0.45, 1.3, 0.6 * (near ? 1 : 0.6));
  // knee knob
  ctx.fillStyle = P.char; ctx.beginPath(); traceSmooth(ctx, blobPts(leg.knee.x, leg.knee.y, 10.5, 9.5, seed + 7, 8, 0.16), true, 0.5); ctx.fill();
  ctx.fillStyle = near ? P.rust : P.rustDeep; ctx.beginPath(); traceSmooth(ctx, blobPts(leg.knee.x - 0.5, leg.knee.y - 0.5, 6.4, 5.8, seed + 8, 8, 0.16), true, 0.5); ctx.fill();
  // webbed foot
  const wb = leg.web;
  fillPts(ctx, wb, col, seed + 11, 1.3, 0.3, near ? 0.97 : 0.84);
  rough(ctx, wb, P.char, 3.8, seed + 12, { closed: true, tension: 0.3, amp: 1.2, passes: 1 });
  ctx.strokeStyle = 'rgba(43,28,21,0.66)'; ctx.lineWidth = 1.9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(leg.foot.x - 2, leg.foot.y - 3); ctx.lineTo(leg.foot.x + 24, leg.foot.y + 0.5);
  ctx.moveTo(leg.foot.x - 1, leg.foot.y + 0.5); ctx.lineTo(leg.foot.x + 28, leg.foot.y + 3.5); ctx.stroke();
}

function rockBody(ctx, pose) {
  const bp = bodyPath(pose); const box = [pose.body.center.x - 170, pose.body.center.y - 120, 350, 250];
  ctx.save();
  ctx.fillStyle = 'rgba(241,221,180,0.95)'; ctx.fill(bp);
  ctx.save(); ctx.clip(bp);
  // 大块赭石晕染
  ctx.fillStyle = 'rgba(205,139,82,0.32)'; ctx.beginPath(); ctx.ellipse(pose.body.center.x - 38, pose.body.center.y + 42, 92, 42, -0.12, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(160,84,48,0.25)'; ctx.beginPath(); ctx.ellipse(pose.body.center.x + 46, pose.body.center.y - 30, 62, 30, -0.2, 0, TAU); ctx.fill();
  // 羽毛短斜纹
  ctx.strokeStyle = 'rgba(43,28,21,0.42)'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const x = pose.body.center.x - 78 + i * 11.5, y = pose.body.center.y + 6 + Math.sin(i * 1.3) * 14;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 5.5, y + 14); ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
  speckIn(ctx, bp, 150, P.rust, 4101, box, 0.7, 2.6, 0.55);
  speckIn(ctx, bp, 130, P.char, 4102, box, 0.5, 1.7, 0.5);
  speckIn(ctx, bp, 120, P.cream, 4103, box, 0.5, 2.1, 0.55);
  // 史前纹饰：一排点 + 小螺旋
  ctx.save(); ctx.clip(bp);
  ctx.fillStyle = 'rgba(122,55,32,0.7)';
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(pose.body.center.x - 62 + i * 15, pose.body.center.y - 34 + i * 4, 3.2, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = 'rgba(122,55,32,0.62)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
  for (let a = 0; a < 4.4; a += 0.14) { const rr = 3 + a * 3.0, x = pose.body.center.x + 24 + Math.cos(a) * rr, y = pose.body.center.y + 52 + Math.sin(a) * rr; if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
  ctx.stroke(); ctx.restore();
  // charcoal outline
  ctx.save(); ctx.strokeStyle = 'rgba(43,28,21,0.93)'; ctx.lineWidth = 6.2; ctx.lineJoin = 'round'; ctx.stroke(bp); ctx.restore();
  rough(ctx, pose.body.outline, P.char, 2.8, 4110, { closed: true, amp: 2.2, passes: 1, alpha: 0.8 });
}

function rockWing(ctx, pose, side, seed) {
  const w = pose.wings[side]; const p = wingPath(pose, side);
  if (side === 'far') {
    ctx.save(); ctx.fillStyle = 'rgba(225,196,150,0.78)'; ctx.fill(p);
    ctx.strokeStyle = 'rgba(43,28,21,0.56)'; ctx.lineWidth = 3.6; ctx.lineJoin = 'round'; ctx.stroke(p); ctx.restore();
    return;
  }
  // feathers (under the wing arm)
  for (let i = 0; i < w.feathers.length; i++) {
    const f = w.feathers[i]; const fp = featherPath(f);
    ctx.save();
    ctx.fillStyle = i % 2 ? 'rgba(205,150,92,0.93)' : 'rgba(224,178,114,0.93)'; ctx.fill(fp);
    ctx.save(); ctx.clip(fp);
    ctx.strokeStyle = 'rgba(43,28,21,0.38)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let k = 0.25; k <= 0.8; k += 0.2) {
      const px = lerp(f.root[0], f.tip[0], k), py = lerp(f.root[1], f.tip[1], k);
      ctx.beginPath(); ctx.moveTo(px - 8, py - 9); ctx.lineTo(px + 8, py + 9); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(43,28,21,0.9)'; ctx.lineWidth = 3.6; ctx.lineJoin = 'round'; ctx.stroke(fp);
    ctx.restore();
  }
  // wing arm
  ctx.save();
  ctx.fillStyle = 'rgba(214,162,98,0.95)'; ctx.fill(p);
  ctx.save(); ctx.clip(p);
  ctx.fillStyle = 'rgba(158,69,43,0.55)'; ctx.fillRect(w.shoulder.x - 50, w.shoulder.y + 12, 180, 90);
  speckIn(ctx, p, 60, P.char, seed + 2, [w.shoulder.x - 60, w.shoulder.y - 40, 190, 140], 0.5, 1.8, 0.5);
  ctx.restore();
  ctx.strokeStyle = 'rgba(43,28,21,0.95)'; ctx.lineWidth = 5.2; ctx.lineJoin = 'round'; ctx.stroke(p);
  // 翼臂上的覆羽弧
  ctx.strokeStyle = 'rgba(43,28,21,0.42)'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const k = 0.16 + i * 0.19;
    const ax = lerp(w.shoulder.x, w.elbow.x, k), ay = lerp(w.shoulder.y, w.elbow.y, k);
    const bx = lerp(w.elbow.x, w.wrist.x, k), by = lerp(w.elbow.y, w.wrist.y, k);
    ctx.beginPath(); ctx.moveTo(ax, ay + 3); ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + 15, bx, by + 3); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(244,222,180,0.5)'; ctx.lineWidth = 1.8;
  for (let i = 0; i < 3; i++) { const k = 0.25 + i * 0.22; ctx.beginPath(); ctx.moveTo(lerp(w.shoulder.x, w.elbow.x, k) - 4, lerp(w.shoulder.y, w.elbow.y, k) - 8); ctx.lineTo(lerp(w.shoulder.x, w.elbow.x, k + 0.18) + 4, lerp(w.shoulder.y, w.elbow.y, k + 0.18) - 4); ctx.stroke(); }
  ctx.restore();
  // 翼臂上的覆羽短纹
  ctx.strokeStyle = 'rgba(43,28,21,0.5)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(lerp(w.shoulder.x, w.elbow.x, 0.3 + i * 0.15), lerp(w.shoulder.y, w.elbow.y, 0.3 + i * 0.15) + 8); ctx.lineTo(lerp(w.elbow.x, w.wrist.x, 0.12 + i * 0.15), lerp(w.elbow.y, w.wrist.y, 0.12 + i * 0.15) + 10); ctx.stroke(); }
}

function rockHead(ctx, pose, t) {
  const h = pose.head; const hp = headPath(pose);
  // head + neck mass
  ctx.save(); ctx.fillStyle = 'rgba(244,224,186,0.96)'; ctx.fill(hp);
  ctx.save(); ctx.clip(hp);
  ctx.fillStyle = 'rgba(201,135,78,0.32)'; ctx.beginPath(); ctx.ellipse(h.center.x - 42, h.center.y + 68, 28, 78, 0.42, 0, TAU); ctx.fill();
  speckIn(ctx, hp, 70, P.rust, 4201, [500, 230, 380, 190], 0.5, 2.2, 0.45);
  ctx.restore();
  ctx.restore();
  speckIn(ctx, hp, 90, P.char, 4202, [520, 240, 350, 170], 0.4, 1.6, 0.5);
  ctx.save(); ctx.strokeStyle = 'rgba(43,28,21,0.92)'; ctx.lineWidth = 5.4; ctx.lineJoin = 'round'; ctx.stroke(hp); ctx.restore();

  // pouch — deep red ochre
  const pp = pouchPath(pose);
  ctx.save(); ctx.fillStyle = 'rgba(164,74,46,0.94)'; ctx.fill(pp);
  ctx.save(); ctx.clip(pp);
  ctx.fillStyle = 'rgba(112,46,28,0.45)'; ctx.beginPath(); ctx.ellipse(h.center.x + 137, h.center.y + 86, 78, 26, 0.25, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(244,214,166,0.36)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(h.center.x + 22 + i * 8, h.center.y + 28 + i * 14); ctx.quadraticCurveTo(h.center.x + 68 + i * 10, h.center.y + 40 + i * 16, h.center.x + 146 + i * 14, h.center.y + 52 + i * 8); ctx.stroke(); }
  ctx.restore();
  speckIn(ctx, pp, 95, P.cream, 4210, [640, 270, 240, 140], 0.5, 2.2, 0.42);
  speckIn(ctx, pp, 100, P.char, 4211, [640, 270, 240, 140], 0.5, 2.0, 0.5);
  ctx.strokeStyle = 'rgba(43,28,21,0.94)'; ctx.lineWidth = 4.8; ctx.lineJoin = 'round'; ctx.stroke(pp); ctx.restore();

  // bills
  const ub = upperBillPath(pose), lb = lowerBillPath(pose);
  ctx.save(); ctx.fillStyle = 'rgba(220,169,102,0.97)'; ctx.fill(ub);
  ctx.save(); ctx.clip(ub); ctx.fillStyle = 'rgba(158,69,43,0.42)'; ctx.beginPath(); ctx.ellipse(h.billTip.x - 22, h.billTip.y, 58, 15, 0.2, 0, TAU); ctx.fill(); ctx.restore();
  ctx.strokeStyle = 'rgba(43,28,21,0.95)'; ctx.lineWidth = 4.4; ctx.lineJoin = 'round'; ctx.stroke(ub);
  ctx.strokeStyle = 'rgba(43,28,21,0.55)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(h.billBase.x + 6, h.billBase.y - 7); ctx.quadraticCurveTo(h.billBase.x + 96, h.billBase.y - 4, h.billTip.x - 16, h.billTip.y - 6); ctx.stroke();
  ctx.fillStyle = 'rgba(43,28,21,0.62)'; ctx.beginPath(); ctx.ellipse(h.billBase.x + 28, h.billBase.y - 10, 5.5, 2.0, 0.2, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.save(); ctx.fillStyle = 'rgba(128,60,36,0.96)'; ctx.fill(lb); ctx.strokeStyle = 'rgba(43,28,21,0.93)'; ctx.lineWidth = 4.0; ctx.lineJoin = 'round'; ctx.stroke(lb); ctx.restore();

  // crown feathers (three red-ochre brush strokes)
  const cr = h.crown;
  for (let i = 0; i < 3; i++) {
    const baseX = cr.x - 8 + i * 6, baseY = cr.y + 4;
    const pts = [[baseX, baseY], [baseX - 14 - i * 3, baseY - 19 - i * 2], [baseX - 30 - i * 2, baseY - 22 + i * 5]];
    strokePts(ctx, pts, P.char, 7.2 - i * 0.6, false, 4230 + i * 7, 0.5, 1.4, 0.85);
    strokePts(ctx, pts, i % 2 ? P.rust : P.gold, 4.2 - i * 0.4, false, 4231 + i * 7, 0.5, 1.4, 0.96);
  }
  // eye — big mineral-paint ring
  ctx.save();
  ctx.fillStyle = P.char; ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, 13.2, 0, TAU); ctx.fill();
  ctx.fillStyle = P.cream; ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, 9.6, 0, TAU); ctx.fill();
  ctx.fillStyle = P.char; ctx.beginPath(); ctx.arc(h.eye.x + 2.4, h.eye.y + 0.6, 5.0, 0, TAU); ctx.fill();
  ctx.fillStyle = P.cream; ctx.beginPath(); ctx.arc(h.eye.x + 0.8, h.eye.y - 1.8, 1.8, 0, TAU); ctx.fill();
  ctx.strokeStyle = P.char; ctx.lineWidth = 3.8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, 15.4, Math.PI * 1.08, Math.PI * 1.78); ctx.stroke();
  ctx.restore();
  // neck dots (a painted necklace)
  ctx.save(); ctx.fillStyle = 'rgba(43,28,21,0.8)';
  const nb = pose.neck.base;
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(nb.x - 30 + i * 14, nb.y + 8 + Math.sin(i * 0.9) * 5, 3.0, 0, TAU); ctx.fill(); }
  ctx.restore();
}

function drawRockTail(ctx, pose) {
  const tp = tailPath(pose);
  ctx.save(); ctx.fillStyle = 'rgba(170,86,52,0.94)'; ctx.fill(tp);
  ctx.save(); ctx.clip(tp);
  ctx.strokeStyle = 'rgba(244,214,166,0.38)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(344 - i * 3, 420 + i * 9); ctx.quadraticCurveTo(306 - i * 3, 414 + i * 11, 272 - i * 3, 414 + i * 13); ctx.stroke(); }
  speckIn(ctx, tp, 45, P.char, 4301, [240, 380, 130, 110], 0.5, 2.0, 0.5);
  ctx.restore();
  ctx.strokeStyle = 'rgba(43,28,21,0.93)'; ctx.lineWidth = 4.8; ctx.lineJoin = 'round'; ctx.stroke(tp);
  ctx.restore();
}

function drawRockPelican(ctx, pose, t) {
  // far wing & far leg
  rockWing(ctx, pose, 'far', 4000);
  rockLeg(ctx, pose.legs.far, 4010, false);
  // bike
  drawRockBike(ctx, pose, t);
  // tail, body, head
  drawRockTail(ctx, pose);
  rockBody(ctx, pose);
  rockHead(ctx, pose, t);
  // near crank + pedal, near leg, near wing
  rockTube(ctx, pose.bike.bb, pose.bike.pedalNear, 5.6, P.ochre, 4321, 1);
  rockPedal(ctx, pose.bike.pedalNear);
  rockLeg(ctx, pose.legs.near, 4330, true);
  rockWing(ctx, pose, 'near', 4340);
}

// ---------------------------------------------------------------- title & foreground
function drawSaharaTitle(ctx) {
  const x = 26, y = 22, w = 404, h = 126;
  // 羊皮纸色 / 白垩土颜料牌
  const panel = [[x + 6, y + 4], [x + w - 8, y], [x + w, y + 14], [x + w - 4, y + h - 6], [x + w - 18, y + h], [x + 6, y + h - 3], [x, y + h - 16], [x + 3, y + 12]];
  fillPts(ctx, panel, 'rgba(244,224,184,0.93)', 4501, 2.2, 0.28, 1);
  rough(ctx, panel, '#2b1c15', 4.4, 4502, { closed: true, tension: 0.28, amp: 1.6, passes: 2 });
  rough(ctx, panel.map(p => [lerp(p[0], x + w / 2, 0.035), lerp(p[1], y + h / 2, 0.08)]), '#9e452b', 1.8, 4503, { closed: true, tension: 0.28, amp: 1.2, passes: 1, alpha: 0.75 });
  // 左端太阳纹章
  ctx.save();
  ctx.strokeStyle = '#8f3e27'; ctx.fillStyle = '#8f3e27'; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x + 46, y + 62, 18, 0, TAU); ctx.lineWidth = 4.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(x + 46, y + 62, 7, 0, TAU); ctx.fill();
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.1; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(x + 46 + Math.cos(a) * 24, y + 62 + Math.sin(a) * 24); ctx.lineTo(x + 46 + Math.cos(a) * (30 + (i % 2) * 4), y + 62 + Math.sin(a) * (30 + (i % 2) * 4)); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(43,28,21,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 86, y + 20); ctx.lineTo(x + 88, y + h - 20); ctx.stroke();
  ctx.restore();
  const tx = x + 100;
  drawText(ctx, '撒哈拉岩画', tx, y + 54, { size: 47, family: 'kai', weight: 'bold', color: '#271812', letterSpacing: 2 });
  drawText(ctx, 'Saharan Rock Art', tx + 1, y + 80, { size: 21, family: 'latinDisplay', weight: 'bold', color: '#5a2d1a', letterSpacing: 0.6 });
  drawText(ctx, '约前 4000 年 · 塔西里', tx + 1, y + 105, { size: 19, family: 'serif', weight: 'bold', color: '#3c2215', letterSpacing: 1 });
  // 小矿粉点装饰
  ctx.fillStyle = '#9e452b';
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x + w - 30 - i * 7, y + 17 + (i % 2) * 3, 1.8, 0, TAU); ctx.fill(); }
}

function drawSaharaFx(ctx, pose, t, local) {
  // wheel dust puffs
  const cy = pose.anchor.y + 2;
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const a = 0.14 - i * 0.035 + 0.03 * Math.sin(t * 2.4 + i);
    ctx.fillStyle = 'rgba(243,208,154,' + a.toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(pose.wheels.rear.hub.x - 46 - i * 22, cy - 6 - i * 3, 28 + i * 9, 7 + i * 2, -0.06, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(pose.wheels.front.hub.x + 42 + i * 22, cy - 5 - i * 3, 24 + i * 8, 6 + i * 2, 0.05, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // drifting dust motes
  for (let i = 0; i < 26; i++) {
    const rng = seededRandom(5200 + i);
    const bx = LEFT + rng() * VIEW_W, by = 830 + rng() * 140;
    const x = bx + Math.sin(t * 0.6 + i * 1.7) * 18, y = by + Math.cos(t * 0.8 + i) * 6;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(250,225,178,0.5)' : 'rgba(240,199,140,0.36)';
    ctx.beginPath(); ctx.arc(x, y, 0.8 + rng() * 1.7, 0, TAU); ctx.fill();
  }
  // bar2 轻微的“顿住”颤线（围观的回响）
  const glow = window01(local, 2.0, 3.4, 0.16);
  if (glow > 0.01) {
    ctx.save(); ctx.globalAlpha *= glow * 0.35; ctx.strokeStyle = P.gold; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(pose.anchor.x + 6, 690, 250 + i * 24, Math.PI * 1.06, Math.PI * 1.94); ctx.stroke(); }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- scene
export default {
  id: 's01_sahara',
  render(ctx, t, env) {
    ctx.save();
    const local = env && typeof env.local === 'number' ? env.local : t - 5;
    const dx = env && Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
    const far = kit.getCached(BG_KEY, FAR_W, 1000, buildSaharaFar);
    const road = kit.getCached(ROAD_KEY, 1778, 1000, buildSaharaRoadLayer);
    const vig = kit.getCached(VIG_KEY, 1778, 1000, buildSaharaVignette);
    // 远景岩壁（太阳图腾/手印/野山羊/岩壁阴影与裂隙）：屏幕速度 ≈ 0.38 × SCROLL_SPEED。
    ctx.save();
    ctx.translate(-dx * (1 - PARALLAX), 0);
    ctx.drawImage(far, FAR_L, 0, FAR_W, 1000);
    ctx.restore();
    // 路面与人群保持 1.0× 世界坐标。
    ctx.drawImage(road, LEFT, 0, VIEW_W, 1000);
    ctx.save(); ctx.translate(-dx, 0); ctx.drawImage(vig, LEFT, 0, VIEW_W, 1000); ctx.restore();
    const pose = computePose(t);
    drawHerd(ctx, t, local, pose);
    drawSaharaFx(ctx, pose, t, local);
    drawRockPelican(ctx, pose, t);
    drawSaharaTitle(ctx);
    ctx.restore();
  },
};
