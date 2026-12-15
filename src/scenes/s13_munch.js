/**
 * 13 蒙克《呐喊》— 表现主义油画 / 粉彩，长弧扭曲笔触。
 * 1893 · 全片 77–83s；local 2.0（79.0s）的梗：桥上原本的呐喊者被驶过的鹈鹕吓得抱头尖叫。
 */
import * as kit from '../kit/index.js';
import {
  computePose, bodyPath, headPath, wingPath, tailPath, featherPath,
  pouchPath, upperBillPath, lowerBillPath, spokeSegments,
} from '../rig/rig.js';

const { TAU, clamp, lerp, smoothstep, seededRandom, hash01, withAlpha, traceSmooth, drawText } = kit;
const LEFT = -3500 / 9;
const RIGHT = 12500 / 9;
const BG_W = 1778, BG_H = 1000;
/* 远景层比可见画幅左右各多铺 FAR_PAD，用于 0.35–0.5× 视差时横向出血不露边。 */
const FAR_PAD = 520;
const FAR_L = LEFT - FAR_PAD;
const FAR_R = RIGHT + FAR_PAD;
const FAR_W = Math.round(FAR_R - FAR_L); // 2818
const SKY_F = 0.38;    // 天空漩涡/云带：0.38× 卷轴速度
const FJORD_F = 0.45;  // 峡湾远海/远山：0.45× 卷轴速度
const SKY_H = 540, FJORD_Y = 420, FJORD_H = 580;

/* ---------------------------------------------------------------- 小工具 */
function strokePts(ctx, pts, color, lw, alpha = 1, closed = false, tension = 0.5) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); traceSmooth(ctx, pts, closed, tension); ctx.stroke();
  ctx.restore();
}
function fillPts(ctx, pts, fill, closed = true, tension = 0.5) {
  ctx.beginPath(); traceSmooth(ctx, pts, closed, tension); ctx.fillStyle = fill; ctx.fill();
}
function wobblePts(pts, amp, seed, phase = 0, closed = false) {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l;
    const h = hash01(seed * 97 + i * 31, seed * 17 + 3);
    const d = (h - 0.5) * 2 * amp + Math.sin(phase + i * 0.55 + seed * 0.7) * amp * 0.42;
    return [p[0] + nx * d, p[1] + ny * d];
  });
}
function poly(ctx, pts, fill) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) { if (i) ctx.lineTo(pts[i][0], pts[i][1]); else ctx.moveTo(pts[i][0], pts[i][1]); }
  ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}
function lineSeg(ctx, x1, y1, x2, y2, color, lw, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
}

/* ============================================================ 背景（缓存） */
function drawSky(g) {
  const grd = g.createLinearGradient(0, 0, 0, 520);
  grd.addColorStop(0, '#481424');
  grd.addColorStop(0.16, '#7d1a24');
  grd.addColorStop(0.34, '#ad2a23');
  grd.addColorStop(0.52, '#cf4625');
  grd.addColorStop(0.7, '#e0712a');
  grd.addColorStop(0.86, '#eda33c');
  grd.addColorStop(1, '#f6d27d');
  g.fillStyle = grd; g.fillRect(FAR_L - 20, -20, FAR_R - FAR_L + 40, 540);

  const bands = [
    { y: 26, amp: 16, th: 56, c: '#37132a', a: 0.7, ph: 0.3, f: 0.0072 },
    { y: 84, amp: 20, th: 44, c: '#8e1c25', a: 0.8, ph: 1.4, f: 0.006 },
    { y: 132, amp: 24, th: 52, c: '#c22d22', a: 0.8, ph: 2.6, f: 0.0055 },
    { y: 190, amp: 20, th: 40, c: '#e15924', a: 0.8, ph: 0.8, f: 0.0068 },
    { y: 238, amp: 22, th: 44, c: '#f0a03a', a: 0.85, ph: 1.9, f: 0.006 },
    { y: 286, amp: 18, th: 34, c: '#c93c23', a: 0.75, ph: 2.9, f: 0.0058 },
    { y: 334, amp: 20, th: 42, c: '#eb7b2f', a: 0.8, ph: 0.5, f: 0.0064 },
    { y: 384, amp: 16, th: 30, c: '#f3c35c', a: 0.8, ph: 1.6, f: 0.0052 },
    { y: 430, amp: 14, th: 34, c: '#e26328', a: 0.7, ph: 2.2, f: 0.006 },
  ];
  const bandY = (bd, x) => {
    const u = x * bd.f;
    return bd.y + bd.amp * Math.sin(u + bd.ph) + bd.amp * 0.38 * Math.sin(u * 2.4 + bd.ph * 1.9) + bd.amp * 0.18 * Math.sin(u * 5.1 + 0.4);
  };
  const bx0 = FAR_L - 30, bx1 = FAR_R + 30, bn = Math.ceil((bx1 - bx0) / 24);
  for (const bd of bands) {
    g.beginPath();
    for (let i = 0; i <= bn; i++) { const x = bx0 + (bx1 - bx0) * i / bn; const y = bandY(bd, x); if (i === 0) g.moveTo(x, y - bd.th * 0.5); else g.lineTo(x, y - bd.th * 0.5); }
    for (let i = bn; i >= 0; i--) { const x = bx0 + (bx1 - bx0) * i / bn; const y = bandY(bd, x); g.lineTo(x, y + bd.th * 0.5); }
    g.closePath(); g.fillStyle = withAlpha(bd.c, bd.a); g.fill();
  }

  // 长弧扭曲笔触：沿条带方向横扫
  const rng = seededRandom(1313);
  const pal = ['#4a1320', '#7b1922', '#b52921', '#d94a23', '#ee7c2d', '#f4b74b', '#f8df9a', '#2d1a29'];
  g.save(); g.lineCap = 'round';
  const brushBand = (rr, xmin, xmax, count, idxOff, endX) => {
    for (let i = 0; i < count; i++) {
      const yb = 8 + rr() * 454;
      const x0 = xmin + rr() * (xmax - xmin);
      const rawLen = 110 + rr() * 340;
      const col = pal[Math.floor(rr() * pal.length)];
      const lw = 1.6 + rr() * 8.5;
      const a = 0.10 + rr() * 0.38;
      const ph = rr() * 6.28;
      const len = endX === undefined ? rawLen : Math.max(0, Math.min(rawLen, endX - x0));
      if (len <= 8) continue;
      const si = i + idxOff;
      g.beginPath();
      for (let k = 0; k <= 14; k++) {
        const x = x0 + (k / 14) * len;
        const y = yb + 15 * Math.sin(x * 0.0068 + ph) + 6 * Math.sin(x * 0.018 + si) + 10 * Math.sin(x * 0.003 + yb * 0.012);
        if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.strokeStyle = withAlpha(col, a); g.lineWidth = lw; g.stroke();
    }
  };
  // 原可见画幅的 170 笔保持原随机序列；两侧出血带用独立种子补画长弧笔触。
  brushBand(rng, -430, 1390, 170, 0);
  const rngFlank = seededRandom(13131);
  // 左侧出血笔触在 x=−410 之前收笔，避免越界盖到原可见画幅。
  brushBand(rngFlank, FAR_L, -410, 46, 1.3, -410);
  brushBand(rngFlank, 1400, FAR_R, 46, 2.1);
  // 右上方的天空漩涡
  for (let k = 0; k < 10; k++) {
    g.beginPath();
    for (let s = 0; s <= 34; s++) {
      const u = s / 34, ang = k * 0.63 + u * 5.9, rad = 24 + k * 12 + u * 34;
      const x = 938 + Math.cos(ang) * rad * 1.5 + 30 * Math.sin(u * 4 + k);
      const y = 142 + Math.sin(ang) * rad * 0.72;
      if (s === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.strokeStyle = k % 2 ? 'rgba(60,20,32,0.55)' : 'rgba(248,202,112,0.55)';
    g.lineWidth = k % 2 ? 6 : 4; g.stroke();
  }
  g.restore();
}

function drawFjord(g) {
  const grd = g.createLinearGradient(0, 440, 0, 1000);
  grd.addColorStop(0, '#2c3d46');
  grd.addColorStop(0.16, '#1b2e3b');
  grd.addColorStop(0.5, '#142635');
  grd.addColorStop(1, '#0b1724');
  g.fillStyle = grd; g.fillRect(FAR_L - 20, 446, FAR_R - FAR_L + 40, 600);

  // 出血延伸：左右远岸（与主远山在 x=−430 / 1430 处衔接）
  const hillL = [];
  for (let x = FAR_L - 20; x < -430; x += 42) hillL.push([x, 461 + 13 * Math.sin(x * 0.008 - 0.9) + 5 * Math.sin(x * 0.023 + 1.1)]);
  hillL.push([-430, 468]);
  fillPts(g, [...hillL, [-430, 546], [FAR_L - 20, 546]], '#1a2c37', true, 0.32);
  const hillR = [[1430, 476]];
  for (let x = 1472; x < FAR_R; x += 42) hillR.push([x, 476 + 10 * Math.sin(x * 0.008 + 2.2) + 5 * Math.sin(x * 0.021 - 0.3)]);
  hillR.push([FAR_R + 20, 474]);
  fillPts(g, [...hillR, [FAR_R + 20, 546], [1430, 546]], '#1a2c37', true, 0.32);

  // 远山 / 岛屿
  const hillFar = [[-430, 468], [-300, 456], [-140, 462], [20, 446], [150, 452], [270, 438], [400, 446], [520, 432], [640, 442], [760, 428], [900, 440], [1030, 454], [1180, 468], [1430, 476], [1430, 545], [-430, 545]];
  fillPts(g, hillFar, '#1a2c37', true, 0.32);
  const hillMid = [[250, 470], [330, 452], [420, 448], [500, 462], [575, 482], [670, 502], [760, 490], [860, 508], [980, 540], [250, 540]];
  fillPts(g, hillMid, '#11222e', true, 0.3);
  // 地平线冷光 + 橙色反光
  strokePts(g, [[-420, 474], [-100, 468], [230, 460], [520, 450], [820, 452], [1100, 468], [1420, 480]], 'rgba(240,170,92,0.55)', 5, 0.8);
  strokePts(g, [[-420, 480], [-100, 474], [230, 466], [520, 456], [820, 458], [1100, 474], [1420, 486]], 'rgba(240,220,160,0.35)', 2.2, 0.7);
  strokePts(g, [[FAR_L - 10, 470], [-650, 473], [-420, 474]], 'rgba(240,170,92,0.55)', 5, 0.8);
  strokePts(g, [[1420, 480], [1650, 482], [FAR_R + 10, 477]], 'rgba(240,170,92,0.55)', 5, 0.8);
  strokePts(g, [[FAR_L - 10, 476], [-650, 479], [-420, 480]], 'rgba(240,220,160,0.35)', 2.2, 0.7);
  strokePts(g, [[1420, 486], [1650, 488], [FAR_R + 10, 483]], 'rgba(240,220,160,0.35)', 2.2, 0.7);

  // 水面扭曲的流线
  const rng = seededRandom(1777);
  const colors = ['#08141e', '#16303d', '#2a4f5d', '#4c7379', '#9a5a31', '#df9848', '#f1c36a'];
  g.save(); g.lineCap = 'round';
  const waterStrokes = (rr, xmin, xmax, count, idxOff, endX) => {
    for (let i = 0; i < count; i++) {
      const yb = 478 + Math.pow(rr(), 1.25) * 310;
      const x0 = xmin + rr() * (xmax - xmin);
      const rawLen = 70 + rr() * 240;
      const col = colors[Math.floor(rr() * colors.length)];
      const lw = 1.4 + rr() * 6.4;
      const a = 0.15 + rr() * 0.42;
      const ph = rr() * 6.28, slope = (rr() - 0.5) * 0.08;
      const len = endX === undefined ? rawLen : Math.max(0, Math.min(rawLen, endX - x0));
      if (len <= 6) continue;
      const si = i + idxOff;
      g.beginPath();
      for (let k = 0; k <= 10; k++) {
        const x = x0 + (k / 10) * len;
        const y = yb + (x - x0) * slope + (6 + i % 5 * 2.4) * Math.sin(x * 0.017 + ph) + 4 * Math.sin(x * 0.043 + si);
        if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.strokeStyle = withAlpha(col, a); g.lineWidth = lw; g.stroke();
    }
  };
  waterStrokes(rng, -430, 1400, 130, 0);
  // 水面上桔黄倒影的竖长弧
  for (let i = 0; i < 26; i++) {
    const x = 300 + rng() * 260, y0 = 466 + rng() * 46, len = 40 + rng() * 150;
    g.beginPath();
    for (let k = 0; k <= 8; k++) {
      const yy = y0 + k * len / 8;
      const xx = x + Math.sin(k * 0.9 + i) * (5 + k * 1.5) + (rng() - 0.5) * 3;
      if (k === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
    }
    g.strokeStyle = withAlpha(i % 3 ? '#e6a04a' : '#f4cf7c', 0.22 + rng() * 0.3); g.lineWidth = 2.5 + rng() * 5; g.stroke();
  }
  // 两侧出血水域用独立种子补画流线，避免影响画幅内纹理的原随机序列。
  const rngFlankW = seededRandom(17777);
  waterStrokes(rngFlankW, FAR_L, -430, 36, 1.7, -410);
  waterStrokes(rngFlankW, 1400, FAR_R, 36, 2.4);
  g.restore();
}

const VP = { x: 1450, y: 530 };
const railTopY = (x) => 790 + (x + 389) * (VP.y - 790) / (VP.x + 389);
const railBotY = (x) => 895 + (x + 389) * (VP.y - 895) / (VP.x + 389);

function drawBridge(g) {
  /* ---- 斜桥木板（透视扇形）---- */
  g.save();
  g.beginPath();
  g.moveTo(-430, railBotY(-430) + 4);
  g.lineTo(VP.x + 30, VP.y - 8);
  g.lineTo(VP.x + 30, 1010);
  g.lineTo(-430, 1010);
  g.closePath(); g.clip();

  const dg = g.createLinearGradient(0, 600, 0, 1000);
  dg.addColorStop(0, '#a16838'); dg.addColorStop(0.3, '#8b542d'); dg.addColorStop(0.68, '#633921'); dg.addColorStop(1, '#321c17');
  g.fillStyle = dg; g.fillRect(-440, 470, 1920, 560);

  const N = 27;
  const aStart = Math.atan2(1015 - VP.y, -440 - VP.x);
  const aEnd = Math.atan2(1015 - VP.y, 1480 - VP.x);
  const fills = ['#7d4a29', '#9a6136', '#6d4024', '#a56c3a', '#5f3721', '#8b552e'];
  for (let i = 0; i < N; i++) {
    const a0 = aStart + (aEnd - aStart) * (i / N), a1 = aStart + (aEnd - aStart) * ((i + 1) / N);
    g.beginPath(); g.moveTo(VP.x, VP.y);
    g.lineTo(VP.x + Math.cos(a0) * 2600, VP.y + Math.sin(a0) * 2600);
    g.lineTo(VP.x + Math.cos(a1) * 2600, VP.y + Math.sin(a1) * 2600);
    g.closePath();
    g.fillStyle = withAlpha(fills[i % fills.length], 0.5 + 0.22 * hash01(i, 77));
    g.fill();
  }
  // 木板缝：从灭点放射的赭黑长线
  for (let i = 0; i <= N; i++) {
    const a = aStart + (aEnd - aStart) * (i / N);
    g.beginPath();
    for (let k = 0; k <= 32; k++) {
      const rr = 40 + k * 62;
      const wob = Math.sin(rr * 0.011 + i * 1.7) * 3.2;
      const x = VP.x + Math.cos(a) * rr - Math.sin(a) * wob;
      const y = VP.y + Math.sin(a) * rr + Math.cos(a) * wob;
      if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.strokeStyle = 'rgba(28,17,14,0.64)'; g.lineWidth = i % 5 === 0 ? 4.4 : 2.5; g.lineCap = 'round'; g.stroke();
  }
  // 木板高光 / 深色刷痕
  const rng = seededRandom(303);
  g.save(); g.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const a = aStart + (aEnd - aStart) * rng();
    const rr = 120 + rng() * 1250;
    const len = 50 + rng() * 200;
    const x = VP.x + Math.cos(a) * rr, y = VP.y + Math.sin(a) * rr;
    const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
    const col = i % 3 === 0 ? 'rgba(240,164,86,0.34)' : (i % 3 === 1 ? 'rgba(24,30,40,0.36)' : 'rgba(66,36,22,0.4)');
    for (const da of [-0.012, 0.015]) {
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + dx * 0.5 - Math.sin(a) * da * 240, y + dy * 0.5 + Math.cos(a) * da * 240, x + dx, y + dy);
      g.strokeStyle = col; g.lineWidth = 2.2 + (i % 4) * 1.5; g.stroke(); break;
    }
  }
  // 木板端头的短划
  for (let i = 0; i < N; i++) {
    const a = aStart + (aEnd - aStart) * ((i + 0.5) / N);
    const rr = 180 + hash01(i, 31) * 900;
    const x = VP.x + Math.cos(a) * rr, y = VP.y + Math.sin(a) * rr;
    const w = 12 + hash01(i, 5) * 18;
    lineSeg(g, x - Math.sin(a) * w, y + Math.cos(a) * w, x + Math.sin(a) * w, y - Math.cos(a) * w, 'rgba(22,15,13,0.5)', 2.2, 0.8);
  }
  // 底部压暗 + 深蓝黑大笔触
  const dark = g.createLinearGradient(0, 720, 0, 1000);
  dark.addColorStop(0, 'rgba(10,16,25,0)'); dark.addColorStop(0.55, 'rgba(10,16,25,0.34)'); dark.addColorStop(1, 'rgba(8,12,20,0.68)');
  g.fillStyle = dark; g.fillRect(-440, 700, 1920, 330);
  for (let i = 0; i < 12; i++) {
    const yy = 880 + rng() * 100, xx = -420 + rng() * 1700, ll = 160 + rng() * 320;
    strokePts(g, [[xx, yy], [xx + ll * 0.4, yy - 6 + rng() * 12], [xx + ll * 0.75, yy + 3], [xx + ll, yy - 4]], i % 2 ? 'rgba(22,38,55,0.45)' : 'rgba(230,140,66,0.22)', 6 + rng() * 8, 0.9);
  }
  g.restore();
  g.restore();

  /* ---- 栏杆立柱 ---- */
  const posts = [-352, -238, -118, 10, 142, 286, 440, 604, 780, 970, 1170, 1362];
  for (let i = 0; i < posts.length; i++) {
    const x = posts[i];
    const yt = railTopY(x) - 6, yb = railBotY(x) + 10;
    const w = lerp(19, 7, clamp((x + 389) / 1839));
    const lean = 5 - i * 0.35;
    // 暗侧面
    poly(g, [[x - w * 0.5 + 3, yt], [x + w * 0.5 + 3, yt], [x + w * 0.5 + lean + 3, yb], [x - w * 0.5 + lean + 3, yb]], '#1b100f');
    // 正面
    poly(g, [[x - w * 0.5, yt], [x + w * 0.5, yt], [x + w * 0.5 + lean, yb], [x - w * 0.5 + lean, yb]], '#33201a');
    lineSeg(g, x - w * 0.4, yt + 6, x - w * 0.4 + lean, yb - 5, 'rgba(224,144,72,0.7)', w * 0.26);
    lineSeg(g, x + w * 0.34, yt + 4, x + w * 0.34 + lean, yb - 4, 'rgba(40,22,20,0.8)', w * 0.3);
    // 柱头
    g.beginPath(); g.ellipse(x - w * 0.5 + 6, yt - 2, w * 0.7, w * 0.28, 0, 0, TAU); g.fillStyle = '#40261b'; g.fill();
  }

  /* ---- 上下横栏（粗弧笔触带）---- */
  function railBand(yFn, w0, w1, wob, seed, extra) {
    const x0 = -389, x1 = RIGHT + 2;
    const top = [], bot = [];
    for (let x = x0; x <= x1; x += 26) {
      const u = (x - x0) / (x1 - x0), w = lerp(w0, w1, u);
      const y = yFn(x) + Math.sin(x * 0.011 + seed) * wob + Math.sin(x * 0.033 + seed * 1.7) * wob * 0.4;
      top.push([x, y - w * 0.5]); bot.push([x, y + w * 0.5 + extra]);
    }
    g.save();
    g.beginPath(); g.moveTo(top[0][0], top[0][1]);
    for (let i = 1; i < top.length; i++) g.lineTo(top[i][0], top[i][1]);
    for (let i = bot.length - 1; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]);
    g.closePath(); g.fillStyle = '#231410'; g.fill();
    // 上缘赭石高光
    g.beginPath();
    for (let i = 0; i < top.length; i++) {
      const [x, y] = top[i], w = lerp(w0, w1, (x - x0) / (x1 - x0));
      const yy = y + w * 0.22;
      if (i) g.lineTo(x, yy); else g.moveTo(x, yy);
    }
    g.strokeStyle = 'rgba(214,134,66,0.78)'; g.lineWidth = Math.max(1.6, lerp(3.8, 1.6, 0.4)); g.lineCap = 'round'; g.stroke();
    // 下缘冷暗反光
    g.beginPath();
    for (let i = 0; i < bot.length; i++) {
      const [x, y] = bot[i];
      if (i) g.lineTo(x, y - 3); else g.moveTo(x, y - 3);
    }
    g.strokeStyle = 'rgba(15,26,40,0.85)'; g.lineWidth = 2.4; g.stroke();
    g.restore();
  }
  railBand(railTopY, 24, 8, 2.4, 0.8, 0);
  railBand(railBotY, 14, 5, 1.6, 2.1, 0);
}

/* 背景拆成三层缓存：天空（0.38×）/ 峡湾远海（0.45×）/ 木桥与近景压暗（1.0×）。 */
function getSky() {
  return kit.getCached('scenes-e/s13/munch-sky/v6', FAR_W, SKY_H, (g) => {
    g.save(); g.translate(-FAR_L, 0);
    drawSky(g);
    g.restore();
  });
}
function getFjord() {
  return kit.getCached('scenes-e/s13/munch-fjord/v6', FAR_W, FJORD_H, (g) => {
    g.save(); g.translate(-FAR_L, -FJORD_Y);
    drawFjord(g);
    g.restore();
  });
}
function getBridge() {
  return kit.getCached('scenes-e/s13/munch-bridge/v6', BG_W, BG_H, (g) => {
    g.save(); g.translate(-LEFT, 0);
    drawBridge(g);
    // 左下角重色横扫，压住画面
    for (let i = 0; i < 8; i++) {
      strokePts(g, [[-420, 930 + i * 10], [-250, 915 + i * 12], [-90, 938 + i * 9], [120, 925 + i * 10]], i % 2 ? 'rgba(11,18,28,0.45)' : 'rgba(40,72,88,0.32)', 12 + i * 1.5, 0.8);
    }
    g.restore();
  });
}

/* ============================================================ 专属重绘：鹈鹕 + 单车 */
function paintWheelM(ctx, pose, which, t) {
  const w = pose.wheels[which];
  const { hub, r, rimR } = w;
  ctx.save();
  const segs = 24;
  ctx.lineCap = 'round';
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * TAU, a1 = ((i + 1.08) / segs) * TAU;
    const lw = 12 + Math.sin(i * 1.7 + (which === 'rear' ? 0 : 1.4)) * 2.4;
    ctx.beginPath(); ctx.arc(hub.x, hub.y, r - lw / 2 + 0.8, a0, a1);
    ctx.strokeStyle = i % 4 === 0 ? '#1d394c' : '#0c1723'; ctx.lineWidth = lw; ctx.stroke();
  }
  // 赭橙侧光
  for (let i = 0; i < segs; i += 3) {
    const a0 = (i / segs) * TAU + 0.1, a1 = a0 + (TAU / segs) * 0.95;
    ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 1.8, a0, a1);
    ctx.strokeStyle = 'rgba(232,136,58,0.85)'; ctx.lineWidth = 3; ctx.stroke();
  }
  // 浅金轮圈
  ctx.beginPath(); ctx.arc(hub.x, hub.y, rimR, 0, TAU);
  ctx.strokeStyle = 'rgba(238,190,112,0.82)'; ctx.lineWidth = 2.8; ctx.stroke();
  ctx.beginPath(); ctx.arc(hub.x, hub.y, rimR - 4.5, 0, TAU);
  ctx.strokeStyle = 'rgba(18,38,54,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  // 扭曲的辐条
  const sp = spokeSegments(pose, which, 16);
  for (let i = 0; i < sp.length; i++) {
    const s = sp[i];
    const mx = (s.x1 + s.x2) / 2, my = (s.y1 + s.y2) / 2;
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, l = Math.hypot(dx, dy) || 1;
    const bend = 2.6 * Math.sin(i * 1.9 + t * 1.4);
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1);
    ctx.quadraticCurveTo(mx - dy / l * bend, my + dx / l * bend, s.x2, s.y2);
    ctx.strokeStyle = i % 2 ? 'rgba(18,40,58,0.95)' : 'rgba(214,142,74,0.82)';
    ctx.lineWidth = i % 2 ? 2.6 : 1.8; ctx.stroke();
  }
  // 花鼓
  ctx.beginPath(); ctx.arc(hub.x, hub.y, 10.5, 0, TAU); ctx.fillStyle = '#0d1b28'; ctx.fill();
  ctx.beginPath(); ctx.arc(hub.x - 2, hub.y - 2, 4.4, 0, TAU); ctx.fillStyle = '#e4a65a'; ctx.fill();
  ctx.restore();
}

function paintLegM(ctx, pose, side, t) {
  const leg = pose.legs[side];
  const near = side === 'near';
  const hp = [[leg.hip.x, leg.hip.y], [leg.knee.x, leg.knee.y], [leg.foot.x, leg.foot.y]];
  const c1 = near ? '#e68b3b' : '#a15027', c2 = near ? '#c25e25' : '#74371f';
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(hp[0][0], hp[0][1]); ctx.lineTo(hp[1][0], hp[1][1]); ctx.lineTo(hp[2][0], hp[2][1]);
  ctx.strokeStyle = '#0f1c2a'; ctx.lineWidth = 25; ctx.stroke();
  ctx.strokeStyle = c1; ctx.lineWidth = 18; ctx.stroke();
  ctx.strokeStyle = c2; ctx.lineWidth = 6; ctx.globalAlpha = 0.8; ctx.stroke();
  ctx.globalAlpha = 1;
  // 膝关节
  ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 12.5, 0, TAU); ctx.fillStyle = c1; ctx.fill();
  ctx.strokeStyle = '#0e1c29'; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); ctx.arc(leg.knee.x - 3, leg.knee.y - 3, 3, 0, TAU); ctx.fillStyle = 'rgba(250,222,166,0.7)'; ctx.fill();
  // 蹼足
  const web = leg.web.map(p => [p[0], p[1]]);
  fillPts(ctx, web, c1, true, 0.3);
  strokePts(ctx, wobblePts(web, 0.8, near ? 4 : 9, t * 2), '#0f1c2a', 4.6, 1, true, 0.3);
  strokePts(ctx, [[leg.foot.x - 2, leg.foot.y - 3], [leg.foot.x + 26, leg.foot.y + 0.5]], 'rgba(70,32,16,0.6)', 2);
  strokePts(ctx, [[leg.foot.x - 1, leg.foot.y + 1], [leg.foot.x + 29, leg.foot.y + 3.5]], 'rgba(70,32,16,0.5)', 1.8);
  ctx.restore();
}

function paintCrankM(ctx, bb, pedal, dark = '#0e2134', hi = '#d08c4c', k = 1) {
  ctx.save(); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(bb.x, bb.y); ctx.lineTo(pedal.x, pedal.y);
  ctx.strokeStyle = '#081521'; ctx.lineWidth = 11 + k * 2; ctx.stroke();
  ctx.strokeStyle = '#234b63'; ctx.lineWidth = 5.5; ctx.stroke();
  ctx.strokeStyle = hi; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.85; ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.translate(pedal.x, pedal.y); ctx.rotate(-0.05);
  ctx.fillStyle = dark; ctx.fillRect(-17, -6, 34, 12);
  ctx.fillStyle = hi; ctx.fillRect(-11, -3, 22, 2);
  ctx.restore();
}

function paintTubeM(ctx, a, b, w, main, hi, t, seed) {
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l, ny = dx / l;
  const bow = 1.9 * Math.sin(t * 2.1 + seed * 1.7);
  const mx = (a.x + b.x) / 2 + nx * bow, my = (a.y + b.y) / 2 + ny * bow;
  ctx.save(); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y);
  ctx.strokeStyle = 'rgba(8,18,29,0.96)'; ctx.lineWidth = w + 6.5; ctx.stroke();
  ctx.strokeStyle = main; ctx.lineWidth = w; ctx.stroke();
  if (hi) {
    ctx.beginPath(); ctx.moveTo(a.x - nx * w * 0.26, a.y - ny * w * 0.26);
    ctx.quadraticCurveTo(mx - nx * w * 0.26, my - ny * w * 0.26, b.x - nx * w * 0.26, b.y - ny * w * 0.26);
    ctx.strokeStyle = hi; ctx.lineWidth = Math.max(1.5, w * 0.26); ctx.globalAlpha = 0.88; ctx.stroke();
  }
  ctx.restore();
}

function paintRiderM(ctx, pose, t, local) {
  const b = pose.bike, h = pose.head;
  const near = pose.wings.near;

  // 贴地暗影
  ctx.save();
  ctx.fillStyle = 'rgba(7,11,17,0.5)';
  ctx.beginPath(); ctx.ellipse(pose.anchor.x + 4, 850, 248, 15, 0, 0, TAU); ctx.fill();
  ctx.restore();

  // 远侧翼
  {
    const p = wingPath(pose, 'far');
    ctx.fillStyle = '#1a3a4e'; ctx.fill(p);
    ctx.strokeStyle = '#0a1622'; ctx.lineWidth = 5.5; ctx.lineJoin = 'round'; ctx.stroke(p);
    const wf = pose.wings.far;
    strokePts(ctx, [[wf.shoulder.x - 8, wf.shoulder.y - 10], [wf.elbow.x - 4, wf.elbow.y - 2], [wf.grip.x - 10, wf.grip.y - 12]], 'rgba(224,126,54,0.55)', 4.5, 0.9);
  }
  // 远侧腿
  paintLegM(ctx, pose, 'far', t);
  // 远侧曲柄 / 踏板
  paintCrankM(ctx, b.bb, b.pedalFar, '#0c1d2d', '#9c6b3e', 0.6);

  // 车轮
  paintWheelM(ctx, pose, 'rear', t);
  paintWheelM(ctx, pose, 'front', t);

  // 车架管
  const kindColor = {
    chainstay: ['#1b3c50', 'rgba(222,138,68,0.7)'], seatstay: ['#1b3c50', 'rgba(222,138,68,0.7)'],
    seattube: ['#24536b', '#e59a54'], downtube: ['#275d78', '#eda35a'], toptube: ['#2a6684', '#f0aa60'],
    headtube: ['#1f4a61', '#d99250'], seatpost: ['#18374b', 'rgba(222,148,80,0.7)'], stem: ['#18374b', 'rgba(222,148,80,0.7)'],
  };
  for (let i = 0; i < b.tubes.length; i++) {
    const tb = b.tubes[i];
    if (tb.kind === 'crankNear' || tb.kind === 'crankFar') continue;
    const [main, hi] = kindColor[tb.kind] || ['#20465c', '#dc9552'];
    paintTubeM(ctx, tb.a, tb.b, tb.w * 0.92 + 1.5, main, hi, t, i + 1);
  }
  // 前叉
  {
    const fp = b.forkPts.map(([x, y]) => [x, y]);
    strokePts(ctx, fp, '#081725', 15, 1, false, 0.45);
    strokePts(ctx, fp, '#24536b', 8.5, 1, false, 0.45);
    strokePts(ctx, fp.map(([x, y]) => [x - 2, y - 1]), 'rgba(236,160,90,0.85)', 2.3, 1, false, 0.45);
  }
  // 链条
  ctx.save();
  ctx.setLineDash([7, 5]); ctx.lineDashOffset = -b.chain.phase; ctx.lineCap = 'round';
  for (const [p, q] of [[b.chain.topA, b.chain.topB], [b.chain.bottomA, b.chain.bottomB]]) {
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
    ctx.strokeStyle = '#091623'; ctx.lineWidth = 5.6; ctx.stroke();
    ctx.strokeStyle = 'rgba(220,154,82,0.9)'; ctx.lineWidth = 2.2; ctx.stroke();
  }
  ctx.restore();
  // 牙盘
  ctx.save();
  ctx.translate(b.bb.x, b.bb.y);
  ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.strokeStyle = '#081725'; ctx.lineWidth = 11; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.strokeStyle = '#d38c4c'; ctx.lineWidth = 5.5; ctx.stroke();
  ctx.rotate(pose.crankAngle);
  for (let i = 0; i < 5; i++) {
    ctx.rotate(TAU / 5);
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(b.chainringR - 6, 0);
    ctx.strokeStyle = '#0d2032'; ctx.lineWidth = 6.5; ctx.stroke();
    ctx.strokeStyle = 'rgba(231,163,88,0.85)'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, TAU); ctx.fillStyle = '#091624'; ctx.fill();
  ctx.beginPath(); ctx.arc(-2, -2, 3, 0, TAU); ctx.fillStyle = '#e7aa5e'; ctx.fill();
  ctx.restore();
  // 飞轮
  ctx.save(); ctx.translate(b.rearHub.x, b.rearHub.y); ctx.rotate(pose.wheelAngle);
  ctx.beginPath(); ctx.arc(0, 0, b.cogR + 2, 0, TAU); ctx.strokeStyle = '#0a1825'; ctx.lineWidth = 6; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, b.cogR + 2, 0, TAU); ctx.strokeStyle = 'rgba(212,150,82,0.8)'; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.restore();
  // 车座
  {
    const sp = b.saddlePath.map(([x, y]) => [x, y]);
    fillPts(ctx, sp, '#3b2018', true, 0.5);
    ctx.save(); ctx.clip();
    ctx.beginPath(); traceSmooth(ctx, sp, true, 0.5);
    ctx.strokeStyle = 'rgba(205,120,60,0.65)'; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();
    strokePts(ctx, wobblePts(sp, 0.8, 18, t * 2), '#140d0c', 4.6, 1, true, 0.5);
  }
  // 车把
  {
    const hb = b.handlebarPts.map(([x, y]) => [x, y]);
    strokePts(ctx, hb, '#071522', 13, 1, false, 0.6);
    strokePts(ctx, hb, '#234f67', 7, 1, false, 0.6);
    strokePts(ctx, hb.slice(1, 4).map(([x, y]) => [x, y - 2]), 'rgba(236,170,100,0.85)', 2, 1, false, 0.6);
    lineSeg(ctx, hb[0][0], hb[0][1], b.gripNear.x - 5, b.gripNear.y, '#2b1a15', 11, 1);
    lineSeg(ctx, hb[4][0], hb[4][1], b.gripFar.x + 5, b.gripFar.y, '#2b1a15', 9, 1);
  }
  // 车铃
  ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 7.5, 0, TAU); ctx.fillStyle = '#f2c14e'; ctx.fill();
  ctx.strokeStyle = '#0e1c29'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(b.bell.x - 2, b.bell.y - 2.2, 2.4, 0, TAU); ctx.fillStyle = 'rgba(255,244,208,0.9)'; ctx.fill();

  /* ---- 躯干 ---- */
  {
    const body = bodyPath(pose);
    const grad = ctx.createLinearGradient(365, 305, 560, 520);
    grad.addColorStop(0, '#f6e0b4'); grad.addColorStop(0.42, '#e8c590'); grad.addColorStop(0.78, '#c48a58'); grad.addColorStop(1, '#8e5a3d');
    ctx.save(); ctx.fillStyle = grad; ctx.fill(body);
    ctx.clip(body);
    const sway = (k) => Math.sin(t * 2.3 + k * 0.9) * 2.6;
    const br = [
      [[350, 432], [386, 384], [440, 352], [510, 346]], 'rgba(252,240,206,0.68)', 17, 11,
      [[370, 462], [420, 420], [486, 392], [552, 384]], 'rgba(247,227,186,0.5)', 21, 12,
      [[398, 490], [460, 462], [530, 442], [586, 420]], 'rgba(214,118,58,0.55)', 19, 13,
      [[380, 470], [440, 494], [510, 498], [566, 470]], 'rgba(248,232,198,0.42)', 15, 14,
      [[360, 440], [396, 480], [448, 504], [506, 506]], 'rgba(28,58,82,0.72)', 21, 15,
      [[520, 340], [562, 364], [586, 400], [590, 430]], 'rgba(214,90,38,0.64)', 15, 16,
      [[530, 470], [560, 452], [582, 424]], 'rgba(19,42,58,0.6)', 16, 17,
      [[440, 332], [490, 324], [530, 336]], 'rgba(251,241,212,0.62)', 12, 18,
      [[386, 396], [420, 370], [452, 356]], 'rgba(250,236,200,0.5)', 9, 19,
      [[470, 470], [512, 486], [552, 466], [566, 436]], 'rgba(228,108,44,0.42)', 12, 23,
    ];
    for (let k = 0; k < br.length; k += 4) {
      const pts = br[k].map(([x, y], i) => [x + sway(k + i) * (i / 3), y + sway(k + 5 + i) * 0.5]);
      strokePts(ctx, pts, br[k + 1], br[k + 2], 0.95);
      if (k < 24) strokePts(ctx, pts.map(([x, y]) => [x + 3, y + 1]), br[k + 1], br[k + 2] * 0.35, 0.7);
    }
    ctx.restore();
    strokePts(ctx, wobblePts(pose.body.outline, 2.0, 5, t * 2.2, true), 'rgba(10,21,32,0.96)', 7.5, 1, true, 0.55);
    strokePts(ctx, pose.body.outline.slice(1, 6).map(([x, y]) => [x - 1, y - 1]), 'rgba(235,128,60,0.72)', 3.4, 1, false, 0.55);
  }
  /* ---- 尾羽 ---- */
  {
    const to = pose.tail.outline.map(([x, y]) => [x, y]);
    const g2 = ctx.createLinearGradient(330, 400, 250, 470);
    g2.addColorStop(0, '#2d5368'); g2.addColorStop(1, '#0c1c2c');
    fillPts(ctx, to, g2, true, 0.55);
    strokePts(ctx, [to[0], to[2], to[4]], 'rgba(230,146,76,0.8)', 3.6, 0.95, false, 0.5);
    strokePts(ctx, [to[4], to[6], to[8]], 'rgba(222,196,146,0.4)', 2.4, 0.8, false, 0.5);
    strokePts(ctx, [to[8], to[10]], 'rgba(180,88,48,0.65)', 2.6, 0.85, false, 0.5);
    strokePts(ctx, wobblePts(to, 1.5, 23, t * 2.5, true), '#081521', 6.2, 1, true, 0.55);
  }
  /* ---- 颈部 ---- */
  {
    const np = pose.neck.points;
    const L = [], Rr = [];
    for (let i = 0; i < np.length; i++) {
      const a = np[Math.max(0, i - 1)], c = np[Math.min(np.length - 1, i + 1)];
      const dx = c.x - a.x, dy = c.y - a.y, l = Math.hypot(dx, dy) || 1;
      const nx = -dy / l, ny = dx / l, w = np[i].w * 0.62;
      L.push([np[i].x + nx * w, np[i].y + ny * w]);
      Rr.push([np[i].x - nx * w, np[i].y - ny * w]);
    }
    const neckPoly = [...L, ...Rr.slice().reverse()];
    const ng = ctx.createLinearGradient(540, 380, 620, 280);
    ng.addColorStop(0, '#eccb98'); ng.addColorStop(0.7, '#f4dcae'); ng.addColorStop(1, '#d6a06a');
    fillPts(ctx, neckPoly, ng, true, 0.5);
    strokePts(ctx, L, 'rgba(236,132,66,0.7)', 3, 0.85, false, 0.5);
    strokePts(ctx, L, '#091a29', 5.4, 0.95, false, 0.5);
    strokePts(ctx, Rr, '#091a29', 6, 1, false, 0.5);
    strokePts(ctx, Rr.map(([x, y], i) => [x - 5, y + 1]), 'rgba(18,44,62,0.5)', 2.4, 0.9, false, 0.5);
  }
  /* ---- 头 ---- */
  {
    const hp = headPath(pose);
    const hg = ctx.createLinearGradient(h.center.x - 50, h.center.y - 40, h.center.x + 20, h.center.y + 60);
    hg.addColorStop(0, '#fae8bf'); hg.addColorStop(0.55, '#eecb96'); hg.addColorStop(1, '#c48d5c');
    ctx.save(); ctx.fillStyle = hg; ctx.fill(hp);
    ctx.clip(hp);
    strokePts(ctx, [[h.center.x - 44, h.center.y - 12], [h.center.x - 20, h.center.y - 32], [h.center.x + 12, h.center.y - 36]], 'rgba(255,244,214,0.6)', 9);
    strokePts(ctx, [[h.center.x - 26, h.center.y + 28], [h.center.x - 4, h.center.y + 20], [h.center.x + 16, h.center.y + 10]], 'rgba(200,104,54,0.55)', 8);
    strokePts(ctx, [[h.center.x - 18, h.center.y + 40], [h.center.x + 2, h.center.y + 34], [h.center.x + 20, h.center.y + 24]], 'rgba(28,56,76,0.5)', 7);
    ctx.restore();
    strokePts(ctx, wobblePts(pose.head.silhouette, 1.4, 41, t * 2.4, true), '#081827', 6.2, 1, true, 0.5);
    // 冠斑
    ctx.save();
    ctx.beginPath(); ctx.ellipse(h.crown.x - 2, h.crown.y - 2, h.crownRx * 0.9, h.crownRy * 0.8, -0.2, 0, TAU);
    ctx.fillStyle = 'rgba(238,156,66,0.8)'; ctx.fill();
    ctx.restore();
  }
  /* ---- 喉囊 / 上下喙 ---- */
  {
    const pp = pouchPath(pose);
    const pg = ctx.createLinearGradient(h.billBase.x, h.billBase.y + 10, h.billTip.x - 20, h.billTip.y + 50);
    pg.addColorStop(0, '#f8d072'); pg.addColorStop(0.5, '#f0b347'); pg.addColorStop(1, '#d4602b');
    ctx.save(); ctx.fillStyle = pg; ctx.fill(pp);
    ctx.clip(pp);
    strokePts(ctx, [[680, 320], [710, 348], [754, 366], [804, 356]], 'rgba(250,224,150,0.6)', 8);
    strokePts(ctx, [[700, 330], [736, 350], [782, 356], [826, 346]], 'rgba(204,86,38,0.55)', 6);
    strokePts(ctx, [[676, 316], [688, 344], [720, 364]], 'rgba(255,244,200,0.35)', 5);
    ctx.restore();
    strokePts(ctx, wobblePts(pose.head.pouch, 1.1, 51, t * 2.1, true), '#081827', 5.2, 1, true, 0.5);
    // 下喙
    const lb = lowerBillPath(pose);
    ctx.fillStyle = '#c55a24'; ctx.fill(lb); ctx.strokeStyle = '#081827'; ctx.lineWidth = 4.2; ctx.lineJoin = 'round'; ctx.stroke(lb);
    // 上喙
    const ub = upperBillPath(pose);
    const ug = ctx.createLinearGradient(h.billBase.x, h.billBase.y, h.billTip.x, h.billTip.y);
    ug.addColorStop(0, '#f6a23f'); ug.addColorStop(0.55, '#ef812d'); ug.addColorStop(1, '#df4a21');
    ctx.fillStyle = ug; ctx.fill(ub);
    ctx.save(); ctx.clip(ub);
    strokePts(ctx, [[670, 272], [720, 276], [780, 294], [844, 322]], 'rgba(253,214,132,0.75)', 5.5);
    strokePts(ctx, [[672, 282], [730, 288], [796, 310], [840, 330]], 'rgba(170,62,26,0.6)', 4.5);
    ctx.restore();
    ctx.strokeStyle = '#081827'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke(ub);
    // 喙脊线 / 鼻孔
    strokePts(ctx, [[h.billBase.x + 8, h.billBase.y - 8], [h.billBase.x + 80, h.billBase.y - 4], [h.billTip.x - 18, h.billTip.y - 4]], 'rgba(112,36,16,0.8)', 2.6);
    ctx.beginPath(); ctx.ellipse(h.billBase.x + 26, h.billBase.y - 8, 5.5, 2, 0.25, 0, TAU); ctx.fillStyle = 'rgba(30,12,8,0.75)'; ctx.fill();
  }
  /* ---- 眼睛 ---- */
  {
    const e = h.eye;
    ctx.save();
    ctx.beginPath(); ctx.arc(e.x, e.y, 11.5, 0, TAU); ctx.fillStyle = '#f7e9c4'; ctx.fill();
    ctx.strokeStyle = '#081827'; ctx.lineWidth = 4.2; ctx.stroke();
    ctx.beginPath(); ctx.arc(e.x + 1, e.y + 0.4, 6.4, 0, TAU); ctx.fillStyle = '#d6752c'; ctx.fill();
    ctx.beginPath(); ctx.arc(e.x + 1.5, e.y + 0.6, 3.9, 0, TAU); ctx.fillStyle = '#07131e'; ctx.fill();
    ctx.beginPath(); ctx.arc(e.x - 0.8, e.y - 1.6, 1.6, 0, TAU); ctx.fillStyle = '#fff7e0'; ctx.fill();
    strokePts(ctx, [[e.x - 11, e.y - 8], [e.x - 1, e.y - 14], [e.x + 10, e.y - 9]], '#081827', 3.6, 0.95);
    ctx.restore();
  }
  /* ---- 近侧曲柄 / 踏板、近侧腿 ---- */
  paintCrankM(ctx, b.bb, b.pedalNear, '#0e2438', '#e3a25a', 1);
  paintLegM(ctx, pose, 'near', t);
  /* ---- 近侧飞羽 ---- */
  for (let i = 0; i < near.feathers.length; i++) {
    const f = near.feathers[i];
    const fp = featherPath(f);
    const fg = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]);
    fg.addColorStop(0, '#3e6479'); fg.addColorStop(0.55, '#1c3c52'); fg.addColorStop(1, '#091a29');
    ctx.fillStyle = fg; ctx.fill(fp);
    ctx.strokeStyle = '#07131f'; ctx.lineWidth = 4.2; ctx.lineJoin = 'round'; ctx.stroke(fp);
    // 赭橙羽缘
    ctx.beginPath(); ctx.moveTo(f.root[0], f.root[1]); ctx.quadraticCurveTo(f.ctrlTop[0], f.ctrlTop[1], f.tip[0], f.tip[1]);
    ctx.strokeStyle = i % 2 ? 'rgba(238,146,72,0.85)' : 'rgba(244,192,104,0.7)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
  }
  /* ---- 近侧翼臂 ---- */
  {
    const wp = wingPath(pose, 'near');
    const wg = ctx.createLinearGradient(500, 350, 590, 510);
    wg.addColorStop(0, '#f5ddb0'); wg.addColorStop(0.56, '#e2bb86'); wg.addColorStop(1, '#a76a49');
    ctx.fillStyle = wg; ctx.fill(wp);
    ctx.save(); ctx.clip(wp);
    strokePts(ctx, [[near.shoulder.x - 12, near.shoulder.y - 4], [near.shoulder.x + 10, near.shoulder.y - 18], [near.elbow.x + 4, near.elbow.y - 12]], 'rgba(255,243,214,0.65)', 8);
    strokePts(ctx, [[near.elbow.x - 20, near.elbow.y + 2], [near.elbow.x, near.elbow.y + 18], [near.wrist.x - 20, near.wrist.y + 14]], 'rgba(210,104,54,0.62)', 7.5);
    strokePts(ctx, [[near.shoulder.x - 24, near.shoulder.y + 14], [near.elbow.x - 12, near.elbow.y + 20], [near.wrist.x - 26, near.wrist.y + 20]], 'rgba(27,58,80,0.6)', 8);
    for (let i = 0; i < 4; i++) {
      strokePts(ctx, [[near.elbow.x - 2 + i * 7, near.elbow.y + 8 + i * 5], [near.elbow.x + 12 + i * 7, near.elbow.y + 20 + i * 4], [near.wrist.x - 12 + i * 3, near.wrist.y + 8 + i * 3]], 'rgba(86,48,34,0.4)', 2.2);
    }
    ctx.restore();
    strokePts(ctx, wobblePts(near.outline, 1.6, 63, t * 2.3, true), '#081827', 6.2, 1, true, 0.5);
    strokePts(ctx, near.outline.slice(0, 6).map(([x, y]) => [x - 1, y - 1]), 'rgba(236,134,66,0.6)', 2.8, 0.9, false, 0.5);
  }
}

/* 速度线：在车后拖出的长弧 */
function drawSpeedLines(ctx, t, local) {
  ctx.save(); ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const y = 704 + i * 17 + Math.sin(t * 5 + i * 0.8) * 2.6;
    const x1 = 300 - (i % 3) * 16;
    const len = 190 + i * 22 + Math.sin(t * 4.2 + i) * 20;
    const x0 = x1 - len;
    ctx.beginPath();
    for (let k = 0; k <= 12; k++) {
      const x = x0 + (x1 - x0) * (k / 12);
      const yy = y + Math.sin(k * 0.7 + t * 3 + i) * (5 - k * 0.2);
      if (k === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.strokeStyle = i % 2 ? 'rgba(248,206,120,0.3)' : 'rgba(226,114,52,0.32)';
    ctx.lineWidth = 2.2 + (i % 3) * 1.5; ctx.stroke();
  }
  ctx.restore();
}

/* ============================================================ 中景人物：呐喊者 */
function drawOnlooker(ctx, t, local) {
  // 反应包络：local 2.0 瞬间炸开，3.4–4.1 缓缓收回，4.1 之后回归经典呐喊者站姿
  const r = smoothstep(2.0, 2.12, local) * (1 - smoothstep(3.35, 4.1, local));
  const cx = 912, baseY = 798;
  const hop = -11 * r - (local > 2 ? 3 * Math.exp(-(local - 2) * 6) * Math.abs(Math.sin((local - 2) * 19)) : 0);
  const sway = Math.sin(t * 1.6) * 2.4;

  ctx.save();
  // 地面影
  ctx.fillStyle = 'rgba(8,12,18,0.4)';
  ctx.beginPath(); ctx.ellipse(cx + 4, baseY + 4, 46 - 8 * r, 9, 0, 0, TAU); ctx.fill();

  ctx.translate(cx + sway, baseY + hop);
  ctx.save();

  // 长袍
  const robe = [[-30, -214], [-8, -226], [18, -224], [34, -210], [44, -168], [40, -120], [50, -66], [56, -20], [38, -8], [22, -16], [6, -4], [-10, -14], [-28, -5], [-44, -12], [-42, -52], [-50, -104], [-40, -160]];
  fillPts(ctx, robe, '#0e1a27', true, 0.45);
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, robe, true, 0.45); ctx.clip();
  strokePts(ctx, [[26, -205], [40, -150], [42, -90], [50, -30]], 'rgba(198,88,42,0.6)', 6);
  strokePts(ctx, [[16, -190], [26, -140], [22, -90], [30, -30]], 'rgba(44,82,104,0.65)', 5);
  strokePts(ctx, [[-20, -190], [-26, -140], [-24, -80], [-32, -28]], 'rgba(30,58,78,0.6)', 6);
  strokePts(ctx, [[-4, -208], [0, -150], [-6, -80], [0, -20]], 'rgba(60,24,24,0.5)', 5);
  ctx.restore();
  strokePts(ctx, wobblePts(robe, 1.3, 77, t * 1.8, true), '#060e16', 5, 1, true, 0.45);

  // 头
  ctx.save();
  ctx.translate(0, -254 + r * 2.5);
  ctx.rotate(-0.11 * r + Math.sin(t * 1.5) * 0.018);
  const face = [[-2, -47], [17, -44], [28, -26], [27, -4], [14, 16], [-2, 22], [-19, 9], [-26, -12], [-21, -34]];
  const fg = ctx.createLinearGradient(-24, -34, 22, 22);
  fg.addColorStop(0, '#f0dbaa'); fg.addColorStop(0.55, '#d6b380'); fg.addColorStop(1, '#9b6a45');
  fillPts(ctx, face, fg, true, 0.5);
  strokePts(ctx, wobblePts(face, 0.9, 33, t * 2, true), '#0b1926', 4.6, 1, true, 0.5);
  // 眼窝 / 惊恐圆眼
  for (const side of [-1, 1]) {
    const ex = side < 0 ? -10 : 9, ey = -17;
    const rx = 4.2 + 6.4 * r, ry = 5.4 + 6.2 * r;
    ctx.beginPath(); ctx.ellipse(ex, ey, rx, ry, side * 0.16, 0, TAU);
    ctx.fillStyle = '#f6ebcd'; ctx.fill();
    ctx.strokeStyle = '#0b1926'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(ex - 1.6, ey + 0.6, 1.6 + 1.8 * r, 0, TAU);
    ctx.fillStyle = '#08131e'; ctx.fill();
    if (r > 0.3) {
      ctx.beginPath(); ctx.arc(ex - 2.6, ey - 1.2, 1.1, 0, TAU); ctx.fillStyle = 'rgba(255,248,225,0.9)'; ctx.fill();
    }
    // 眉线
    strokePts(ctx, [[ex - 6, ey - 9 - 3 * r], [ex, ey - 13 - 5 * r], [ex + 6, ey - 9 - 3 * r]], '#0b1926', 2.4 + 0.8 * r, 0.9);
  }
  // 嘴
  const mw = 4.6 + 12.5 * r, mh = 8 + 20 * r;
  ctx.beginPath(); ctx.ellipse(0, 23, mw, mh, 0, 0, TAU);
  ctx.fillStyle = '#2c1116'; ctx.fill(); ctx.strokeStyle = '#0b1825'; ctx.lineWidth = 2.6; ctx.stroke();
  if (r > 0.25) {
    ctx.beginPath(); ctx.ellipse(1, 23 + mh * 0.34, mw * 0.58, mh * 0.32, 0, 0, TAU);
    ctx.fillStyle = 'rgba(172,60,40,0.9)'; ctx.fill();
  }
  ctx.restore();

  // 双臂（手的位置在“捧脸”与“抱头”之间插值）
  const arms = [
    { sh: [-27, -207], eb0: [-44, -208], hd0: [-24, -246], eb1: [-67, -244], hd1: [-31, -288] },
    { sh: [27, -207], eb0: [42, -208], hd0: [24, -246], eb1: [65, -246], hd1: [31, -287] },
  ];
  for (const a of arms) {
    const eb = [lerp(a.eb0[0], a.eb1[0], r), lerp(a.eb0[1], a.eb1[1], r)];
    const hd = [lerp(a.hd0[0], a.hd1[0], r), lerp(a.hd0[1], a.hd1[1], r)];
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(a.sh[0], a.sh[1]); ctx.lineTo(eb[0], eb[1]); ctx.lineTo(hd[0], hd[1]);
    ctx.strokeStyle = '#08131f'; ctx.lineWidth = 16.5; ctx.stroke();
    ctx.strokeStyle = '#13283a'; ctx.lineWidth = 10.5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lerp(a.sh[0], eb[0], 0.2) + 3, lerp(a.sh[1], eb[1], 0.2) - 3); ctx.lineTo(eb[0] + 2, eb[1] - 3); ctx.lineTo(hd[0], hd[1] - 3);
    ctx.strokeStyle = 'rgba(92,134,154,0.68)'; ctx.lineWidth = 3.2; ctx.stroke();
    ctx.restore();
    // 手（苍白的手掌 + 手指线）
    const side = a.sh[0] < 0 ? -1 : 1;
    const rot = side * (-0.3 + (0.28 - 0.06 * side) * r);
    ctx.save(); ctx.translate(hd[0], hd[1]); ctx.rotate(rot);
    ctx.beginPath(); ctx.ellipse(0, 0, 8.2, 11, 0, 0, TAU);
    ctx.fillStyle = '#dfc38f'; ctx.fill(); ctx.strokeStyle = '#0b1926'; ctx.lineWidth = 3; ctx.stroke();
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath(); ctx.moveTo(k * 3.6 - 1, -5); ctx.lineTo(k * 4.2 - 1, -12.5); ctx.lineTo(k * 3.2 + 1, -15.5);
      ctx.strokeStyle = '#0b1926'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.stroke();
      ctx.strokeStyle = '#e2c68f'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();

  // 惊吓特效（当前坐标系已平移到人物脚下，用本地坐标）
  if (r > 0.02) {
    ctx.save();
    // 尖叫音波（向左扩散）
    for (let k = 0; k < 3; k++) {
      ctx.beginPath(); ctx.arc(-8, -234, 34 + k * 15, Math.PI * 0.76, Math.PI * 1.22);
      ctx.strokeStyle = withAlpha(k % 2 ? '#f2b64a' : '#e65a26', 0.66 * r); ctx.lineWidth = 4.2 - k * 0.7; ctx.lineCap = 'round'; ctx.stroke();
    }
    // 放射惊吓线
    for (let k = 0; k < 10; k++) {
      const ang = -Math.PI / 2 + (k - 4.5) * 0.36;
      const inner = 64 + (k % 2) * 7, outer = inner + 14 + 14 * r;
      lineSeg(ctx, Math.cos(ang) * inner, -254 + Math.sin(ang) * inner * 0.9,
        Math.cos(ang) * outer, -254 + Math.sin(ang) * outer * 0.9, k % 2 ? '#f2c14e' : '#e25424', 4.2, 0.85 * r);
    }
    // 汗珠
    const p = clamp((local - 2.0) / 0.8);
    for (let k = 0; k < 5; k++) {
      const a = -2.2 + k * 0.95;
      const d = 40 + p * 62 + k * 4;
      const sx = 6 + Math.cos(a) * d, sy = -288 + Math.sin(a) * d * 0.8 + p * p * 30;
      ctx.beginPath(); ctx.ellipse(sx, sy, 3.6, 6.2, a, 0, TAU);
      ctx.fillStyle = withAlpha('#e9e2c5', 0.7 * r * (1 - p * 0.5)); ctx.fill();
    }
    // 手写惊叹（歪斜在右侧空域）
    ctx.save(); ctx.translate(78, -288); ctx.rotate(0.2);
    drawText(ctx, '啊——！', 0, 0, { size: 37, family: 'hei', weight: '900', color: '#f8d678', align: 'left', stroke: '#33110f', lineWidth: 7, alpha: clamp((r - 0.12) * 1.5), letterSpacing: 2 });
    ctx.restore();
    ctx.restore();
  }
  ctx.restore();
}

/* 远处的两位桥上路人（出血区） */
function drawWalkers(ctx, t, local) {
  const r = smoothstep(2.0, 2.14, local) * (1 - smoothstep(3.5, 4.15, local));
  const specs = [{ x: 1166, y: 694, s: 0.62, ph: 0.3 }, { x: 1244, y: 672, s: 0.5, ph: 1.7 }];
  for (const sp of specs) {
    ctx.save();
    ctx.translate(sp.x + Math.sin(t * 1.3 + sp.ph) * 1.5, sp.y + Math.sin(t * 1.3 + sp.ph) * 1.2);
    ctx.scale(sp.s, sp.s);
    ctx.fillStyle = 'rgba(8,12,18,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 2, 38, 7, 0, 0, TAU); ctx.fill();
    // 外套
    fillPts(ctx, [[-26, 0], [-22, -92], [-12, -118], [12, -118], [22, -92], [28, 2], [8, 6], [-8, 4]], '#111e2c', true, 0.45);
    strokePts(ctx, [[16, -108], [22, -60], [24, -6]], 'rgba(200,88,42,0.55)', 4);
    // 头 + 帽子
    ctx.beginPath(); ctx.ellipse(0, -132 + r * 2, 17, 20, -0.08 * r, 0, TAU); ctx.fillStyle = '#cfb486'; ctx.fill();
    ctx.strokeStyle = '#0a1724'; ctx.lineWidth = 3.4; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(-2, -148, 22, 6, 0, Math.PI, TAU); ctx.fillStyle = '#101d2b'; ctx.fill();
    ctx.fillRect(-24, -149, 46, 4);
    // 回头张嘴
    ctx.beginPath(); ctx.ellipse(-6, -129, 3 + r * 3, 4 + r * 5, 0, 0, TAU); ctx.fillStyle = '#241016'; ctx.fill();
    ctx.restore();
  }
}

/* ============================================================ 标题卡 / 画名标签 */
function drawTitle(ctx, env) {
  ctx.save();
  ctx.translate(34, 28); ctx.rotate(-0.012);
  const w = 436, h = 142;
  ctx.fillStyle = 'rgba(8,12,18,0.38)'; ctx.fillRect(7, 9, w, h);
  // 不规则的深靛蓝画布
  ctx.beginPath();
  ctx.moveTo(0, 5); ctx.lineTo(w * 0.33, 0); ctx.lineTo(w * 0.68, 3); ctx.lineTo(w, 0);
  ctx.lineTo(w - 2, h * 0.45); ctx.lineTo(w + 2, h); ctx.lineTo(w * 0.56, h - 2); ctx.lineTo(w * 0.22, h + 2); ctx.lineTo(0, h);
  ctx.lineTo(2, h * 0.5); ctx.closePath();
  ctx.fillStyle = 'rgba(13,25,38,0.95)'; ctx.fill();
  ctx.strokeStyle = '#e3692a'; ctx.lineWidth = 3.6; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.rect(7, 7, w - 14, h - 14); ctx.strokeStyle = 'rgba(244,196,106,0.42)'; ctx.lineWidth = 1.4; ctx.stroke();

  drawText(ctx, '第 13 章 · 表现主义', 24, 31, { size: 15, family: 'hei', weight: 'bold', color: '#f2b95a', letterSpacing: 2.4 });
  drawText(ctx, '蒙克《呐喊》', 22, 77, { size: 43, family: 'serif', weight: 'bold', color: '#f8edd4', letterSpacing: 2 });
  drawText(ctx, 'Munch: The Scream', 24, 104, { size: 20, family: 'latinSerif', style: 'italic', color: '#f5c471' });
  drawText(ctx, '1893 年 · 挪威', 24, 129, { size: 15, family: 'hei', color: '#d9cfb8', letterSpacing: 1.2 });
  // 小血滴/余焰装饰
  ctx.beginPath(); ctx.arc(w - 34, 30, 7, 0, TAU); ctx.fillStyle = '#e3692a'; ctx.fill();
  ctx.restore();
}

function drawNameplate(ctx, local) {
  const renamed = local >= 2.0 && local < 4.2;
  ctx.save();
  ctx.translate(738, 902); ctx.rotate(-0.018);
  const w = 238, h = 46;
  ctx.fillStyle = 'rgba(8,12,18,0.42)'; ctx.fillRect(5, 5, w, h);
  ctx.fillStyle = 'rgba(241,227,196,0.96)'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#241713'; ctx.lineWidth = 2.6; ctx.strokeRect(0, 0, w, h);
  ctx.fillStyle = renamed ? '#c22e20' : '#df8a2e'; ctx.fillRect(10, 12, 22, 22);
  drawText(ctx, renamed ? '现名《被鹈鹕吓到》' : '原名《呐喊》· 1893', 40, 31, { size: 19, family: 'song', weight: 'bold', color: '#1c1310', letterSpacing: 0.4 });
  ctx.restore();
}

/* ============================================================ 导出 */
export default {
  id: 's13_munch',
  render(ctx, t, env) {
    const local = env.local;
    const dx = Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
    const pose = computePose(t);
    ctx.save();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // 独立远景层：只对天空 / 峡湾层施加 -dx*(1-f) 补偿，桥面、路人、标题与主角保持 1.0× 世界坐标。
    ctx.save(); ctx.translate(-dx * (1 - SKY_F), 0); ctx.drawImage(getSky(), FAR_L, 0); ctx.restore();
    ctx.save(); ctx.translate(-dx * (1 - FJORD_F), 0); ctx.drawImage(getFjord(), FAR_L, FJORD_Y); ctx.restore();
    ctx.drawImage(getBridge(), LEFT, 0);
    drawWalkers(ctx, t, local);
    drawSpeedLines(ctx, t, local);
    paintRiderM(ctx, pose, t, local);
    drawOnlooker(ctx, t, local);
    drawNameplate(ctx, local);
    drawTitle(ctx, env);
    ctx.restore();
  },
};
