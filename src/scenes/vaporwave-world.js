/**
 * 版块 19 · 蒸汽波（Vaporwave · 2010s）世界层。
 *
 * 粉紫→品红→落日橙的天空、复古横条镂空大落日、紫青线框山脉、低多边形棕榈树剪影、
 * 悬浮棋盘格、严肃的古典大理石胸像与无限透视霓虹网格地面。
 * 所有星点/山脊/棕榈叶/建筑均由固定种子生成；世界层使用居中版块坐标，由舞台 translate(dx,0) 卷走。
 * 地面网格在屏幕空间绘制（灭点跟随居中英雄），但纵向格线的相位由 state.dxDraw 驱动，保持 1.0× 世界滚动。
 */

import {
  clamp, lerp, smoothstep, TAU, mod, seededRandom, hashSeed,
  traceRoundedRect, FONT_ZH_SANS, FONT_ZH_SERIF, FONT_EN_SERIF, FONT_MONO,
} from '../kit/index.js';

export const VAPOR = Object.freeze({
  horizonY: 655,
  sunX: 500,
  sunY: 450,
  sunR: 222,
  groundBottom: 1044,
  bustX: 1040,
});

function polyPath(ctx, pts, close = true) {
  if (!pts || pts.length === 0) return;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  if (close) ctx.closePath();
}

function fillPoly(ctx, pts, fill) {
  ctx.beginPath();
  polyPath(ctx, pts, true);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeLine(ctx, ax, ay, bx, by, color, width, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.restore();
}

/**
 * 用少量不透明水平色带逼近竖向渐变（软件光栅下逐像素渐变很贵，而纯色填充近乎免费）。
 * stops：[[offset, [r,g,b]], ...]，offset 为 0..1。
 */
function bandedVertical(ctx, x, y, w, h, stops, bands = 120) {
  const n = stops.length;
  for (let i = 0; i < bands; i += 1) {
    const u = (i + 0.5) / bands;
    let k = 0;
    while (k < n - 2 && u > stops[k + 1][0]) k += 1;
    const a = stops[k];
    const b = stops[Math.min(n - 1, k + 1)];
    const t = clamp((u - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1);
    const r = Math.round(a[1][0] + (b[1][0] - a[1][0]) * t);
    const g = Math.round(a[1][1] + (b[1][1] - a[1][1]) * t);
    const bl = Math.round(a[1][2] + (b[1][2] - a[1][2]) * t);
    const y0 = Math.round(y + (h * i) / bands);
    const y1 = Math.round(y + (h * (i + 1)) / bands);
    if (y1 <= y0) continue;
    ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + bl + ')';
    ctx.fillRect(x, y0, w, y1 - y0);
  }
}

/* ------------------------------------------------------------------ */
/* 固定种子数据                                                         */
/* ------------------------------------------------------------------ */

function makeStars() {
  const rnd = seededRandom(0x1919);
  const arr = [];
  for (let i = 0; i < 230; i += 1) {
    const pick = rnd();
    arr.push({
      x: -1360 + rnd() * 3760,
      y: -40 + rnd() * 610,
      r: 0.6 + rnd() * 1.55,
      phase: rnd() * TAU,
      speed: 0.55 + rnd() * 1.9,
      tint: pick < 0.2 ? '#8ef7ff' : pick < 0.38 ? '#ffb1e8' : '#fff5ff',
      big: rnd() < 0.075,
    });
  }
  return arr;
}
const STARS = makeStars();

function buildRidge(seed, x0, x1, step, baseY, lowH, highH, sway) {
  const rnd = seededRandom(seed);
  const pts = [];
  let i = 0;
  for (let x = x0; x <= x1 + step * 0.5; x += step) {
    const peak = i % 2 === 0;
    const h = peak ? highH * (0.6 + rnd() * 0.4) : lowH * (0.55 + rnd() * 0.45);
    pts.push({ x, y: baseY - h - Math.sin(x * sway) * 9 });
    i += 1;
  }
  return pts;
}
const RIDGE_FAR = buildRidge(0x19f, -1420, 2420, 96, 656, 22, 120, 0.0067);
const RIDGE_NEAR = buildRidge(0x19e, -1420, 2420, 76, 657, 10, 84, 0.0103);

/* 中景：低多边形棕榈树 */
const PALMS = [
  { x: -318, base: 862, h: 300, lean: 30, seed: 0x101, fronds: 9, scale: 0.9, fruit: 0 },
  { x: 62, base: 872, h: 428, lean: -40, seed: 0x102, fronds: 11, scale: 1.05, fruit: 3 },
  { x: 862, base: 808, h: 232, lean: 20, seed: 0x103, fronds: 9, scale: 0.78, fruit: 0 },
  { x: 1292, base: 876, h: 474, lean: 46, seed: 0x104, fronds: 12, scale: 1.08, fruit: 3 },
];

/* 中景：悬浮棋盘格 */
const PLATFORMS = [
  { x: -152, y: 488, hw: 176, hh: 38, thick: 20, cols: 8, rows: 4, palette: 'cyan', seed: 1 },
  { x: 858, y: 512, hw: 110, hh: 24, thick: 16, cols: 6, rows: 3, palette: 'pink', seed: 2 },
  { x: -276, y: 592, hw: 42, hh: 10, thick: 7, cols: 2, rows: 2, palette: 'cyan', seed: 3 },
  { x: -200, y: 560, hw: 34, hh: 8, thick: 6, cols: 2, rows: 2, palette: 'pink', seed: 4 },
  { x: 286, y: 566, hw: 32, hh: 8, thick: 5, cols: 2, rows: 2, palette: 'cyan', seed: 5 },
];

const SKYLINE = (() => {
  const rnd = seededRandom(0x2a7);
  const arr = [];
  let x = -436;
  let i = 0;
  while (x < 1444) {
    const w = 22 + rnd() * 34;
    const r = rnd();
    const kind = r < 0.1 ? 'temple' : r < 0.28 ? 'spire' : 'block';
    arr.push({
      x, w,
      h: kind === 'temple' ? 30 + rnd() * 18 : kind === 'spire' ? 46 + rnd() * 46 : 18 + rnd() * 52,
      kind, seed: 0x900 + i, warm: rnd() < 0.42,
    });
    x += w + 4 + rnd() * 12;
    i += 1;
  }
  return arr;
})();

/* ------------------------------------------------------------------ */
/* 天空                                                                */
/* ------------------------------------------------------------------ */

export function drawVaporSky(ctx) {
  // 不透明色带逼近渐变：省去整屏线性渐变的逐像素开销（约 8ms → 1ms）
  const stops = [
    [0, [6, 3, 23]], [0.16, [18, 8, 56]], [0.34, [46, 15, 101]], [0.5, [92, 25, 135]],
    [0.64, [152, 34, 143]], [0.77, [212, 50, 142]], [0.88, [249, 97, 125]], [0.96, [255, 155, 98]], [1, [255, 196, 108]],
  ];
  bandedVertical(ctx, -420, -20, 1840, 684, stops, 132);
  // 地平线暖光：少量叠加的纯色椭圆（alpha 叠加，比整屏径向渐变便宜）
  ctx.save();
  ctx.translate(500, 650);
  ctx.scale(1, 0.22);
  const glows = [[620, 0.05], [500, 0.06], [400, 0.07], [310, 0.08], [230, 0.09]];
  for (const [rr, aa] of glows) {
    ctx.fillStyle = 'rgba(255,168,150,' + aa + ')';
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  // 地平线以下先垫底色（随后地面层会覆盖屏幕层）
  ctx.fillStyle = '#180735';
  ctx.fillRect(-420, 655, 1840, 700);
}

/* ------------------------------------------------------------------ */
/* 远景（0.45 视差）：星、日、山、假名装饰                              */
/* ------------------------------------------------------------------ */

function drawStars(ctx, t) {
  for (let i = 0; i < STARS.length; i += 1) {
    const s = STARS[i];
    const tw = 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
    ctx.globalAlpha = tw;
    ctx.fillStyle = s.tint;
    if (s.big) {
      const r = s.r * 1.7;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - r * 3.4);
      ctx.lineTo(s.x + r * 0.65, s.y - r * 0.65);
      ctx.lineTo(s.x + r * 3.4, s.y);
      ctx.lineTo(s.x + r * 0.65, s.y + r * 0.65);
      ctx.lineTo(s.x, s.y + r * 3.4);
      ctx.lineTo(s.x - r * 0.65, s.y + r * 0.65);
      ctx.lineTo(s.x - r * 3.4, s.y);
      ctx.lineTo(s.x - r * 0.65, s.y - r * 0.65);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawCloudBands(ctx, t) {
  ctx.save();
  const bands = [
    { x: -120, y: 556, w: 430, h: 14, c: '255,175,200', a: 0.2, sp: 6 },
    { x: 1080, y: 566, w: 360, h: 12, c: '255,175,200', a: 0.18, sp: 7 },
    { x: 250, y: 598, w: 500, h: 11, c: '255,200,170', a: 0.2, sp: 5 },
    { x: -520, y: 606, w: 480, h: 12, c: '255,175,200', a: 0.16, sp: 6 },
    { x: 1540, y: 596, w: 420, h: 12, c: '255,200,170', a: 0.16, sp: 5 },
    { x: 660, y: 336, w: 280, h: 9, c: '180,130,255', a: 0.14, sp: 8 },
    { x: -620, y: 372, w: 330, h: 10, c: '180,130,255', a: 0.13, sp: 8 },
    { x: 1760, y: 300, w: 300, h: 9, c: '180,130,255', a: 0.12, sp: 8 },
  ];
  for (const b of bands) {
    const dx = Math.sin(t * 0.18 + b.x * 0.01) * b.sp;
    const g = ctx.createLinearGradient(b.x + dx - b.w / 2, 0, b.x + dx + b.w / 2, 0);
    g.addColorStop(0, 'rgba(' + b.c + ',0)');
    g.addColorStop(0.22, 'rgba(' + b.c + ',' + b.a + ')');
    g.addColorStop(0.78, 'rgba(' + b.c + ',' + b.a + ')');
    g.addColorStop(1, 'rgba(' + b.c + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(b.x + dx - b.w / 2, b.y, b.w, b.h, b.h / 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSun(ctx, t) {
  const { sunX: cx, sunY: cy, sunR: r } = VAPOR;
  ctx.save();
  // 外晕
  const glow = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r * 1.72);
  glow.addColorStop(0, 'rgba(255,220,150,0.42)');
  glow.addColorStop(0.45, 'rgba(255,120,170,0.22)');
  glow.addColorStop(1, 'rgba(255,90,200,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.72, 0, TAU);
  ctx.fill();

  // 圆盘内渐变（由上到下：亮黄→橙→粉→紫）
  const disc = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  disc.addColorStop(0, '#fffbcf');
  disc.addColorStop(0.16, '#ffe66f');
  disc.addColorStop(0.36, '#ffc257');
  disc.addColorStop(0.55, '#ff8a60');
  disc.addColorStop(0.74, '#ff4f91');
  disc.addColorStop(0.9, '#e237b8');
  disc.addColorStop(1, '#a02ee0');

  const top = cy - r;
  const bottom = cy + r;
  // 横条镂空：自下而上镂空越来越窄（经典复古落日）
  const cuts = [
    [cy - r * 0.07, cy - r * 0.02],
    [cy - r * 0.01, cy + r * 0.035],
    [cy + r * 0.045, cy + r * 0.105],
    [cy + r * 0.115, cy + r * 0.185],
    [cy + r * 0.2, cy + r * 0.278],
    [cy + r * 0.295, cy + r * 0.375],
    [cy + r * 0.395, cy + r * 0.475],
    [cy + r * 0.51, cy + r * 0.59],
    [cy + r * 0.63, cy + r * 0.705],
    [cy + r * 0.75, cy + r * 0.83],
  ];
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.clip();
  ctx.fillStyle = disc;
  let cur = top;
  for (const [a, b] of cuts) {
    if (a > cur) ctx.fillRect(cx - r, cur, r * 2, Math.min(a, bottom) - cur);
    cur = Math.max(cur, b);
  }
  if (cur < bottom) ctx.fillRect(cx - r, cur, r * 2, bottom - cur);

  // 圆盘高光与扫描纹理
  const sheen = ctx.createLinearGradient(cx - r, top, cx + r, cy);
  sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0.03)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(cx - r, top, r * 2, r * 2);
  // 缓慢向上滚动的亮带
  ctx.globalAlpha = 0.16;
  const bandY = top + ((t * 46 + 40) % (r * 2.4)) - 40;
  const bandG = ctx.createLinearGradient(0, bandY, 0, bandY + 26);
  bandG.addColorStop(0, 'rgba(255,255,255,0)');
  bandG.addColorStop(0.5, 'rgba(255,255,255,0.9)');
  bandG.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = bandG;
  ctx.fillRect(cx - r, bandY, r * 2, 26);
  ctx.restore();

  // 日轮描边
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,244,210,0.65)';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = 'rgba(255,110,220,0.55)';
  ctx.beginPath();
  ctx.arc(cx, cy, r + 2.5, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

function drawMountains(ctx) {
  // 远山：紫→洋红，青色线框
  ctx.save();
  const gFar = ctx.createLinearGradient(0, 520, 0, 662);
  gFar.addColorStop(0, 'rgb(52,26,124)');
  gFar.addColorStop(0.55, 'rgb(104,36,156)');
  gFar.addColorStop(1, 'rgb(190,62,166)');
  ctx.beginPath();
  polyPath(ctx, RIDGE_FAR, false);
  ctx.lineTo(RIDGE_FAR[RIDGE_FAR.length - 1].x, 664);
  ctx.lineTo(RIDGE_FAR[0].x, 664);
  ctx.closePath();
  ctx.fillStyle = gFar;
  ctx.fill();
  // 线框面
  ctx.lineWidth = 1.15;
  ctx.strokeStyle = 'rgba(118,250,255,0.28)';
  ctx.beginPath();
  for (let i = 0; i < RIDGE_FAR.length; i += 1) {
    const p = RIDGE_FAR[i];
    if (i % 2 === 0) {
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 34, 661);
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + 34, 661);
    } else {
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, 661);
    }
  }
  ctx.stroke();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = 'rgba(120,248,255,0.7)';
  ctx.beginPath();
  polyPath(ctx, RIDGE_FAR, false);
  ctx.stroke();

  // 近山：深紫，品红／青色轮廓
  const gNear = ctx.createLinearGradient(0, 564, 0, 664);
  gNear.addColorStop(0, 'rgb(26,12,79)');
  gNear.addColorStop(0.6, 'rgb(54,18,108)');
  gNear.addColorStop(1, 'rgb(112,30,132)');
  ctx.beginPath();
  polyPath(ctx, RIDGE_NEAR, false);
  ctx.lineTo(RIDGE_NEAR[RIDGE_NEAR.length - 1].x, 664);
  ctx.lineTo(RIDGE_NEAR[0].x, 664);
  ctx.closePath();
  ctx.fillStyle = gNear;
  ctx.fill();
  ctx.lineWidth = 1.05;
  ctx.strokeStyle = 'rgba(255,116,236,0.26)';
  ctx.beginPath();
  for (let i = 0; i < RIDGE_NEAR.length; i += 1) {
    const p = RIDGE_NEAR[i];
    if (i % 2 === 0) {
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 26, 662);
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + 26, 662);
    }
  }
  ctx.stroke();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(255,106,224,0.6)';
  ctx.beginPath();
  polyPath(ctx, RIDGE_NEAR, false);
  ctx.stroke();
  ctx.restore();
}

function drawKanaDecor(ctx, t) {
  ctx.save();
  const chars = ['蒸', '気', '波'];
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 50px ' + FONT_ZH_SANS;
  for (let i = 0; i < chars.length; i += 1) {
    const x = 922 + Math.sin(t * 0.8 + i * 1.2) * 1.6;
    const y = 182 + i * 68;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(255,70,200,0.65)';
    ctx.fillText(chars[i], 3.2, 0);
    ctx.fillStyle = 'rgba(70,240,255,0.65)';
    ctx.fillText(chars[i], -2.4, 0);
    const grad = ctx.createLinearGradient(0, -28, 0, 28);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.5, '#a8f7ff');
    grad.addColorStop(1, '#ffa8ef');
    ctx.fillStyle = grad;
    ctx.fillText(chars[i], 0, 0);
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.strokeText(chars[i], 0, 0);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(150,247,255,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(922, 364);
  ctx.lineTo(922, 402);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,200,247,0.8)';
  ctx.font = '600 10px ' + FONT_MONO;
  ctx.letterSpacing = '3px';
  ctx.fillText('S E A S I D E', 923, 420);
  ctx.letterSpacing = '0px';
  ctx.restore();
}

export function drawVaporFar(ctx, state) {
  drawStars(ctx, state.tDraw);
  drawCloudBands(ctx, state.tDraw);
  drawSun(ctx, state.tDraw);
  drawMountains(ctx);
  drawKanaDecor(ctx, state.tDraw);
}

/* ------------------------------------------------------------------ */
/* 中景：天际线、棋盘格、棕榈、大理石胸像                                */
/* ------------------------------------------------------------------ */

function drawSkyline(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(24,9,64,0.92)';
  ctx.fillRect(-460, 652, 1920, 12);
  for (const b of SKYLINE) {
    const top = 655 - b.h;
    ctx.fillStyle = 'rgba(25,10,66,0.94)';
    ctx.beginPath();
    if (b.kind === 'temple') {
      ctx.moveTo(b.x - 3, 655);
      ctx.lineTo(b.x - 3, top + 11);
      ctx.lineTo(b.x + b.w + 3, top + 11);
      ctx.lineTo(b.x + b.w + 3, 655);
      ctx.closePath();
    } else if (b.kind === 'spire') {
      ctx.moveTo(b.x, 655);
      ctx.lineTo(b.x, top + 14);
      ctx.lineTo(b.x + b.w * 0.5, top);
      ctx.lineTo(b.x + b.w, top + 14);
      ctx.lineTo(b.x + b.w, 655);
      ctx.closePath();
    } else {
      ctx.rect(b.x, top, b.w, b.h);
    }
    ctx.fill();
    // 窗灯
    const rnd = seededRandom(b.seed);
    if (b.kind === 'temple') {
      ctx.fillStyle = 'rgba(255,130,225,0.45)';
      const cols = 5;
      for (let c = 0; c < cols; c += 1) {
        const x = b.x + 4 + c * ((b.w - 8) / (cols - 1));
        ctx.fillRect(x - 1.3, top + 16, 2.6, b.h - 18);
      }
      ctx.strokeStyle = 'rgba(120,246,255,0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(b.x - 3, top + 11);
      ctx.lineTo(b.x + b.w * 0.5, top);
      ctx.lineTo(b.x + b.w + 3, top + 11);
      ctx.stroke();
    } else {
      const wc = Math.max(2, Math.floor((b.w - 6) / 8));
      for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < wc; c += 1) {
          if (rnd() < 0.42) continue;
          ctx.fillStyle = rnd() < 0.5 ? 'rgba(120,246,255,0.46)' : 'rgba(255,146,231,0.5)';
          ctx.fillRect(b.x + 4 + c * 8, top + 6 + r * 10, 3.2, 4.2);
        }
      }
    }
  }
  ctx.restore();
}

function drawFloatDecor(ctx, t) {
  // 几枚漂浮的霓虹三角线框
  ctx.save();
  ctx.lineWidth = 1.8;
  const items = [
    { x: 742, y: 356, s: 12, c: 'rgba(130,248,255,0.7)', p: 0.3 },
    { x: 1112, y: 414, s: 9, c: 'rgba(255,138,232,0.7)', p: 1.7 },
    { x: -58, y: 340, s: 10, c: 'rgba(255,138,232,0.6)', p: 2.4 },
    { x: 1294, y: 302, s: 8, c: 'rgba(130,248,255,0.6)', p: 0.9 },
  ];
  for (const it of items) {
    const y = it.y + Math.sin(t * 0.9 + it.p) * 5;
    ctx.strokeStyle = it.c;
    ctx.beginPath();
    ctx.moveTo(it.x, y - it.s);
    ctx.lineTo(it.x + it.s * 0.92, y + it.s * 0.72);
    ctx.lineTo(it.x - it.s * 0.92, y + it.s * 0.72);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function drawCheckerPlatform(ctx, p) {
  const { x, y, hw, hh, thick, cols, rows } = p;
  const N = { x, y: y - hh };
  const E = { x: x + hw, y };
  const S = { x, y: y + hh };
  const W = { x: x - hw, y };
  const cyanPal = { a: '#8df9ff', b: '#15316b', edge: 'rgba(150,250,255,0.95)', glow: 'rgba(70,238,255,0.45)', sideL: '#321170', sideR: '#1b0b4a' };
  const pinkPal = { a: '#ff9be5', b: '#48135f', edge: 'rgba(255,165,240,0.95)', glow: 'rgba(255,90,220,0.45)', sideL: '#5a177f', sideR: '#31104f' };
  const pal = p.palette === 'pink' ? pinkPal : cyanPal;

  ctx.save();
  // 底部辉光
  const glow = ctx.createRadialGradient(x, y + thick * 0.5, 4, x, y + thick * 0.5, hw * 1.2);
  glow.addColorStop(0, pal.glow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.translate(0, y + thick * 0.5);
  ctx.scale(1, 0.42);
  ctx.translate(0, -(y + thick * 0.5));
  ctx.fillStyle = glow;
  ctx.fillRect(x - hw * 1.25, y + thick * 0.5 - hw * 1.25, hw * 2.5, hw * 2.5);
  ctx.restore();

  // 侧面
  fillPoly(ctx, [
    { x: W.x, y: W.y }, { x: S.x, y: S.y }, { x: S.x, y: S.y + thick }, { x: W.x, y: W.y + thick },
  ], pal.sideL);
  fillPoly(ctx, [
    { x: S.x, y: S.y }, { x: E.x, y: E.y }, { x: E.x, y: E.y + thick }, { x: S.x, y: S.y + thick },
  ], pal.sideR);
  // 侧面霓虹底边
  ctx.strokeStyle = pal.edge;
  ctx.lineWidth = 1.8;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(W.x, W.y + thick);
  ctx.lineTo(S.x, S.y + thick);
  ctx.lineTo(E.x, E.y + thick);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // 顶面棋盘格
  const ax = { x: (E.x - N.x) / cols, y: (E.y - N.y) / cols };
  const bx = { x: (W.x - N.x) / rows, y: (W.y - N.y) / rows };
  for (let i = 0; i < cols; i += 1) {
    for (let j = 0; j < rows; j += 1) {
      const p00 = { x: N.x + i * ax.x + j * bx.x, y: N.y + i * ax.y + j * bx.y };
      const p10 = { x: p00.x + ax.x, y: p00.y + ax.y };
      const p11 = { x: p10.x + bx.x, y: p10.y + bx.y };
      const p01 = { x: p00.x + bx.x, y: p00.y + bx.y };
      const dark = (i + j) % 2 === 0;
      ctx.beginPath();
      ctx.moveTo(p00.x, p00.y);
      ctx.lineTo(p10.x, p10.y);
      ctx.lineTo(p11.x, p11.y);
      ctx.lineTo(p01.x, p01.y);
      ctx.closePath();
      ctx.fillStyle = dark ? pal.b : pal.a;
      ctx.fill();
      ctx.strokeStyle = 'rgba(16,8,50,0.3)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
  }
  // 顶面轻微暗角（靠下的格子略暗，增加立体感）
  const shade = ctx.createLinearGradient(x, N.y, x, S.y);
  shade.addColorStop(0, 'rgba(255,255,255,0.14)');
  shade.addColorStop(0.55, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(20,5,60,0.26)');
  ctx.beginPath();
  polyPath(ctx, [N, E, S, W], true);
  ctx.fillStyle = shade;
  ctx.fill();
  // 顶面描边
  ctx.beginPath();
  polyPath(ctx, [N, E, S, W], true);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = pal.edge;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(W.x + 4, W.y - 2);
  ctx.lineTo(N.x, N.y + 3);
  ctx.lineTo(E.x - 4, E.y - 1);
  ctx.stroke();
  ctx.restore();
}

function drawPalm(ctx, palm, t) {
  const rnd = seededRandom(palm.seed);
  const s = palm.scale;
  const baseX = palm.x;
  const baseY = palm.base;
  const H = palm.h;
  const lean = palm.lean;

  // 树干中心线
  const trunkPts = [];
  const segs = 13;
  const topX = baseX + lean;
  const topY = baseY - H;
  for (let i = 0; i <= segs; i += 1) {
    const u = i / segs;
    const bend = Math.sin(u * Math.PI * 0.62) * 0.72 + u * 0.28;
    trunkPts.push({ x: baseX + lean * bend, y: baseY - H * u, u });
  }
  // 树干（低多边形，分段着色）
  const halfAt = (u) => (lerp(17, 6.5, Math.pow(u, 0.8))) * s;
  const trunkColors = ['#1c0c48', '#271257', '#34166c', '#220e52', '#3a1874'];
  for (let i = 0; i < segs; i += 1) {
    const a = trunkPts[i];
    const b = trunkPts[i + 1];
    const wa = halfAt(a.u);
    const wb = halfAt(b.u);
    const quad = [
      { x: a.x - wa, y: a.y }, { x: b.x - wb, y: b.y }, { x: b.x + wb, y: b.y }, { x: a.x + wa, y: a.y },
    ];
    fillPoly(ctx, quad, trunkColors[(i + palm.seed) % trunkColors.length]);
  }
  // 高光棱线（合并为一条路径）
  ctx.beginPath();
  for (let i = 0; i <= segs; i += 1) {
    const a = trunkPts[i];
    const w2 = halfAt(a.u);
    if (i === 0) ctx.moveTo(a.x - w2 * 0.72, a.y);
    else ctx.lineTo(a.x - w2 * 0.72, a.y);
  }
  ctx.strokeStyle = 'rgba(110,88,214,0.58)';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // 节环（合并为一条路径）
  ctx.beginPath();
  for (let i = 1; i < segs; i += 1) {
    const a = trunkPts[i];
    const w2 = halfAt(a.u);
    ctx.moveTo(a.x - w2, a.y);
    ctx.lineTo(a.x + w2, a.y);
  }
  ctx.strokeStyle = 'rgba(10,4,34,0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // 树干霓虹边
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(103,244,255,0.62)';
  ctx.beginPath();
  for (let i = 0; i <= segs; i += 1) {
    const a = trunkPts[i];
    const w = halfAt(a.u);
    if (i === 0) ctx.moveTo(a.x - w, a.y);
    else ctx.lineTo(a.x - w, a.y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,104,226,0.4)';
  ctx.beginPath();
  for (let i = 0; i <= segs; i += 1) {
    const a = trunkPts[i];
    const w = halfAt(a.u);
    if (i === 0) ctx.moveTo(a.x + w, a.y);
    else ctx.lineTo(a.x + w, a.y);
  }
  ctx.stroke();

  // 树冠
  const crown = { x: topX, y: topY + 6 };
  const n = palm.fronds;
  const palettes = [
    ['#0a365e', '#0f5684', '#11749a', '#0a3d6b', '#0c4d7e'],
    ['#1e1260', '#311e85', '#4630a4', '#231575', '#35218f'],
    ['#5c1c85', '#7f259c', '#a634ae', '#6b1f93', '#8e2ba6'],
    ['#0b4868', '#0d6682', '#118aa0', '#0e5577', '#0f718e'],
  ];
  for (let f = 0; f < n; f += 1) {
    const u0 = f / (n - 1);
    const angle = Math.PI * (1.06 - u0 * 1.12) + (rnd() - 0.5) * 0.16;
    const L = H * (0.5 + rnd() * 0.16) * s;
    const droop = (0.32 + rnd() * 0.26) * L;
    const wobble = Math.sin(t * 1.15 + f * 0.9 + palm.seed) * 0.055;
    const dir = { x: Math.cos(angle + wobble), y: Math.sin(angle + wobble) };
    const ctrl = { x: crown.x + dir.x * L * 0.55, y: crown.y + dir.y * L * 0.58 - L * 0.1 };
    const tip = { x: crown.x + dir.x * L, y: crown.y + dir.y * L * 0.62 + droop };
    const pal = palettes[(f + palm.seed) % palettes.length];
    // 羽片沿二次曲线采样
    const steps = 8;
    const mid = [];
    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const v = 1 - u;
      mid.push({
        x: v * v * crown.x + 2 * v * u * ctrl.x + u * u * tip.x,
        y: v * v * crown.y + 2 * v * u * ctrl.y + u * u * tip.y,
        u,
      });
    }
    const leafHalf = (u) => {
      const prof = Math.sin(Math.PI * Math.pow(u, 0.72));
      const saw = (Math.floor(u * steps) % 2 === 0 ? 1 : 0.62);
      return (20 + 5 * palm.scale) * prof * saw * s;
    };
    // 逐段四边形填色（形成折面）
    for (let i = 0; i < steps; i += 1) {
      const a = mid[i];
      const b = mid[i + 1];
      const dxa = b.x - a.x;
      const dya = b.y - a.y;
      const lena = Math.hypot(dxa, dya) || 1;
      const na = { x: -dya / lena, y: dxa / lena };
      const ha = leafHalf(a.u);
      const hb = leafHalf(b.u);
      const A1 = { x: a.x + na.x * ha, y: a.y + na.y * ha };
      const B1 = { x: b.x + na.x * hb, y: b.y + na.y * hb };
      const A2 = { x: a.x - na.x * ha * 0.8, y: a.y - na.y * ha * 0.8 };
      const B2 = { x: b.x - na.x * hb * 0.8, y: b.y - na.y * hb * 0.8 };
      fillPoly(ctx, [A1, B1, B2], pal[(i + f) % pal.length]);
      fillPoly(ctx, [A1, B2, A2], pal[(i + f + 2) % pal.length]);
    }
    // 叶脉与霓虹边
    ctx.strokeStyle = 'rgba(10,6,40,0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      if (i === 0) ctx.moveTo(mid[i].x, mid[i].y);
      else ctx.lineTo(mid[i].x, mid[i].y);
    }
    ctx.stroke();
    ctx.strokeStyle = f % 3 === 0 ? 'rgba(116,247,255,0.6)' : 'rgba(255,127,233,0.5)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const a = mid[i];
      const b = mid[Math.min(steps, i + 1)];
      const dxa = (b.x - a.x) || 1;
      const dya = b.y - a.y;
      const len = Math.hypot(dxa, dya) || 1;
      const ha = leafHalf(a.u);
      const x = a.x - (dya / len) * ha;
      const y = a.y + (dxa / len) * ha;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // 果实
  if (palm.fruit > 0) {
    for (let i = 0; i < palm.fruit; i += 1) {
      const a = -0.4 + i * 1.05;
      const fx = crown.x + Math.cos(a) * 15 * s;
      const fy = crown.y + 17 * s + Math.sin(a) * 8 * s;
      const rad = 7.5 * s;
      const fg = ctx.createRadialGradient(fx - rad * 0.3, fy - rad * 0.3, 1, fx, fy, rad);
      fg.addColorStop(0, '#ffb0ef');
      fg.addColorStop(0.5, '#a22ac0');
      fg.addColorStop(1, '#2a0a4c');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fx, fy, rad, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,190,250,0.65)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }
  // 顶部小星芒
  ctx.fillStyle = 'rgba(220,253,255,0.9)';
  ctx.beginPath();
  const sx = crown.x + 2;
  const sy = crown.y - 8;
  ctx.moveTo(sx, sy - 8);
  ctx.lineTo(sx + 2, sy - 2);
  ctx.lineTo(sx + 8, sy);
  ctx.lineTo(sx + 2, sy + 2);
  ctx.lineTo(sx, sy + 8);
  ctx.lineTo(sx - 2, sy + 2);
  ctx.lineTo(sx - 8, sy);
  ctx.lineTo(sx - 2, sy - 2);
  ctx.closePath();
  ctx.fill();
}

/* -------------------------- 大理石胸像 ----------------------------- */

function marbleGrad(ctx, x0, y0, x1, y1, variant = 0) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  if (variant === 1) {
    g.addColorStop(0, '#e8d9ff');
    g.addColorStop(0.35, '#fdf8ff');
    g.addColorStop(0.68, '#ceb8ee');
    g.addColorStop(1, '#8f76bd');
  } else {
    g.addColorStop(0, '#f7eeff');
    g.addColorStop(0.42, '#dcc9f6');
    g.addColorStop(0.78, '#a98ed0');
    g.addColorStop(1, '#7b62a8');
  }
  return g;
}

function paintMarbleBust(ctx, cx, state) {
  const noPupil = Boolean(state && state.noPupil);
  const look = noPupil ? 0 : clamp((state.heroWorldX - cx) / 300, -1, 1);
  ctx.save();

  // 背景氛围光，让胸像从天空中分离
  const halo = ctx.createRadialGradient(cx, 600, 30, cx, 600, 240);
  halo.addColorStop(0, 'rgba(255,150,235,0.2)');
  halo.addColorStop(0.55, 'rgba(170,100,255,0.12)');
  halo.addColorStop(1, 'rgba(90,40,180,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(cx - 250, 360, 500, 520);

  // ---- 基座阴影
  ctx.save();
  ctx.translate(cx, 880);
  ctx.scale(1, 0.2);
  const sh = ctx.createRadialGradient(0, 0, 20, 0, 0, 150);
  sh.addColorStop(0, 'rgba(4,0,24,0.62)');
  sh.addColorStop(1, 'rgba(4,0,24,0)');
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(0, 0, 150, 0, TAU);
  ctx.fill();
  ctx.restore();

  // ---- 柱座
  // 底部两级台阶
  ctx.fillStyle = marbleGrad(ctx, cx - 88, 0, cx + 88, 0, 1);
  ctx.fillRect(cx - 88, 858, 176, 24);
  ctx.fillStyle = marbleGrad(ctx, cx - 74, 0, cx + 74, 0, 1);
  ctx.fillRect(cx - 74, 842, 148, 18);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillRect(cx - 88, 858, 176, 2);
  ctx.fillStyle = 'rgba(70,40,120,0.5)';
  ctx.fillRect(cx - 88, 879, 176, 3);

  // 柱身
  ctx.fillStyle = marbleGrad(ctx, cx - 52, 0, cx + 52, 0, 1);
  ctx.fillRect(cx - 52, 744, 104, 98);
  // 柱槽
  for (let i = -2; i <= 2; i += 1) {
    const x = cx + i * 18.5;
    ctx.fillStyle = 'rgba(83,56,132,0.28)';
    ctx.fillRect(x - 0.9, 748, 1.8, 90);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(x + 0.9, 748, 1.2, 90);
  }
  // 大理石纹
  ctx.strokeStyle = 'rgba(126,94,176,0.28)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - 44, 838);
  ctx.bezierCurveTo(cx - 22, 824, cx - 30, 812, cx - 8, 800);
  ctx.moveTo(cx + 16, 842);
  ctx.bezierCurveTo(cx + 32, 830, cx + 22, 818, cx + 44, 806);
  ctx.stroke();
  // 柱头
  ctx.fillStyle = marbleGrad(ctx, cx - 68, 0, cx + 68, 0, 1);
  ctx.fillRect(cx - 68, 724, 136, 20);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(cx - 68, 724, 136, 2);
  ctx.fillStyle = marbleGrad(ctx, cx - 74, 0, cx + 74, 0, 1);
  ctx.fillRect(cx - 74, 712, 148, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(cx - 74, 712, 148, 2);
  ctx.fillStyle = 'rgba(70,40,120,0.45)';
  ctx.fillRect(cx - 74, 724.4, 148, 2);
  // 涡卷
  for (const sx of [-1, 1]) {
    const vx = cx + sx * 55;
    const vy = 735;
    ctx.fillStyle = '#efe2ff';
    ctx.beginPath();
    ctx.arc(vx, vy, 8.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(96,66,150,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(vx, vy, 5.2, 0.3, Math.PI * 1.65);
    ctx.stroke();
  }

  // ---- 铭牌
  ctx.save();
  ctx.beginPath();
  traceRoundedRect(ctx, cx - 50, 772, 100, 48, 6);
  const pg = ctx.createLinearGradient(0, 772, 0, 820);
  pg.addColorStop(0, '#1d1050');
  pg.addColorStop(1, '#120836');
  ctx.fillStyle = pg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffd982';
  ctx.stroke();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = 'rgba(255,156,238,0.8)';
  ctx.beginPath();
  traceRoundedRect(ctx, cx - 47, 775, 94, 42, 4);
  ctx.stroke();
  ctx.fillStyle = '#ffe09a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 19px ' + FONT_ZH_SERIF;
  ctx.letterSpacing = '1.5px';
  ctx.fillText('静观其变', cx + 1, 791);
  ctx.letterSpacing = '0px';
  ctx.font = '600 7.5px ' + FONT_MONO;
  ctx.fillStyle = 'rgba(255,214,150,0.82)';
  ctx.letterSpacing = '1.6px';
  ctx.fillText('STILL WATCHING', cx + 1, 809);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // ---- 胸像：头发后层
  ctx.beginPath();
  ctx.moveTo(cx - 48, 544);
  ctx.bezierCurveTo(cx - 58, 520, cx - 56, 496, cx - 38, 484);
  ctx.bezierCurveTo(cx - 18, 470, cx + 20, 468, cx + 40, 484);
  ctx.bezierCurveTo(cx + 58, 498, cx + 60, 522, cx + 50, 546);
  ctx.lineTo(cx + 40, 560);
  ctx.lineTo(cx - 40, 560);
  ctx.closePath();
  ctx.fillStyle = marbleGrad(ctx, cx - 50, 480, cx + 55, 550, 1);
  ctx.fill();
  ctx.strokeStyle = 'rgba(88,62,142,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // ---- 胸像：颈部
  ctx.beginPath();
  ctx.moveTo(cx - 20, 584);
  ctx.lineTo(cx - 23, 626);
  ctx.quadraticCurveTo(cx, 638, cx + 23, 626);
  ctx.lineTo(cx + 20, 584);
  ctx.closePath();
  ctx.fillStyle = marbleGrad(ctx, cx - 24, 0, cx + 24, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(88,62,142,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // ---- 胸像：肩与托加袍
  const toga = [
    { x: cx - 84, y: 714 }, { x: cx - 90, y: 692 }, { x: cx - 80, y: 662 }, { x: cx - 58, y: 640 },
    { x: cx - 35, y: 631 }, { x: cx - 22, y: 619 }, { x: cx - 20, y: 600 }, { x: cx + 20, y: 600 },
    { x: cx + 24, y: 620 }, { x: cx + 40, y: 632 }, { x: cx + 61, y: 642 }, { x: cx + 81, y: 664 },
    { x: cx + 90, y: 694 }, { x: cx + 84, y: 714 }, { x: cx + 52, y: 720 }, { x: cx, y: 722 }, { x: cx - 52, y: 720 },
  ];
  ctx.beginPath();
  ctx.moveTo(toga[0].x, toga[0].y);
  for (let i = 1; i < toga.length - 1; i += 1) {
    const cur = toga[i];
    const nxt = toga[i + 1];
    const mx = (cur.x + nxt.x) / 2;
    const my = (cur.y + nxt.y) / 2;
    ctx.quadraticCurveTo(cur.x, cur.y, mx, my);
  }
  ctx.quadraticCurveTo(toga[toga.length - 1].x, toga[toga.length - 1].y, toga[0].x, toga[0].y);
  ctx.closePath();
  const tg = ctx.createLinearGradient(cx - 90, 600, cx + 92, 720);
  tg.addColorStop(0, '#fbf4ff');
  tg.addColorStop(0.36, '#e4d2f8');
  tg.addColorStop(0.7, '#b197d6');
  tg.addColorStop(1, '#7f65ab');
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(84,58,138,0.75)';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // 颈部与头部在胸口的投影
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx + 4, 618, 36, 12, 0.05, 0, TAU);
  ctx.fillStyle = 'rgba(90,62,140,0.3)';
  ctx.fill();
  ctx.restore();

  // 托加袍褶皱
  ctx.save();
  ctx.lineCap = 'round';
  const folds = [
    [[cx - 76, 684], [cx - 34, 654], [cx + 6, 690], [cx + 26, 720]],
    [[cx - 66, 654], [cx - 24, 642], [cx + 20, 676], [cx + 48, 716]],
    [[cx - 44, 638], [cx - 4, 640], [cx + 44, 678], [cx + 68, 706]],
    [[cx + 14, 632], [cx + 38, 648], [cx + 58, 674], [cx + 72, 700]],
  ];
  for (let i = 0; i < folds.length; i += 1) {
    const f = folds[i];
    ctx.beginPath();
    ctx.moveTo(f[0][0], f[0][1]);
    ctx.bezierCurveTo(f[1][0], f[1][1], f[2][0], f[2][1], f[3][0], f[3][1]);
    ctx.strokeStyle = 'rgba(92,64,146,0.55)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(f[0][0] - 1.5, f[0][1] - 2.4);
    ctx.bezierCurveTo(f[1][0] - 1.5, f[1][1] - 2.4, f[2][0] - 1.5, f[2][1] - 2.4, f[3][0] - 1.5, f[3][1] - 2.4);
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
  // 肩上的搭扣胸针
  ctx.save();
  const bx = cx - 55;
  const by = 652;
  const bro = ctx.createRadialGradient(bx - 3, by - 3, 1, bx, by, 11);
  bro.addColorStop(0, '#fff4c4');
  bro.addColorStop(0.5, '#ffb3e8');
  bro.addColorStop(1, '#8b2ca8');
  ctx.fillStyle = bro;
  ctx.beginPath();
  ctx.arc(bx, by, 10, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,200,0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // ---- 头部
  const headPts = [
    { x: cx, y: 490 }, { x: cx + 20, y: 493 }, { x: cx + 35, y: 504 }, { x: cx + 43, y: 524 },
    { x: cx + 45, y: 548 }, { x: cx + 43, y: 568 }, { x: cx + 37, y: 586 }, { x: cx + 24, y: 599 },
    { x: cx + 10, y: 605 }, { x: cx - 6, y: 606 }, { x: cx - 20, y: 601 }, { x: cx - 33, y: 590 },
    { x: cx - 41, y: 574 }, { x: cx - 45, y: 552 }, { x: cx - 44, y: 528 }, { x: cx - 36, y: 507 },
    { x: cx - 21, y: 494 },
  ];
  // 耳朵
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + s * 45, 549, 8, 14, s * 0.1, 0, TAU);
    ctx.fillStyle = marbleGrad(ctx, cx + s * 50, 535, cx + s * 38, 560, 1);
    ctx.fill();
    ctx.strokeStyle = 'rgba(84,58,138,0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + s * 45, 549, 4.6, s > 0 ? -1.2 : 1.9, s > 0 ? 1.2 : 4.4);
    ctx.strokeStyle = 'rgba(120,92,170,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // 脸部轮廓（平滑闭合）
  ctx.beginPath();
  ctx.moveTo(headPts[0].x, headPts[0].y);
  for (let i = 1; i < headPts.length; i += 1) {
    const cur = headPts[i];
    const nxt = headPts[(i + 1) % headPts.length];
    const mx = (cur.x + nxt.x) / 2;
    const my = (cur.y + nxt.y) / 2;
    ctx.quadraticCurveTo(cur.x, cur.y, mx, my);
  }
  ctx.closePath();
  const faceGrad = ctx.createLinearGradient(cx - 44, 500, cx + 46, 600);
  faceGrad.addColorStop(0, '#fdf8ff');
  faceGrad.addColorStop(0.42, '#eadbfb');
  faceGrad.addColorStop(0.76, '#bda3dd');
  faceGrad.addColorStop(1, '#8e74bc');
  ctx.fillStyle = faceGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(76,52,128,0.85)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // 面部大块阴影（右颊、下颌）
  ctx.save();
  ctx.clip();
  const shGrad = ctx.createLinearGradient(cx + 8, 520, cx + 46, 600);
  shGrad.addColorStop(0, 'rgba(96,68,148,0)');
  shGrad.addColorStop(0.6, 'rgba(96,68,148,0.3)');
  shGrad.addColorStop(1, 'rgba(74,48,124,0.45)');
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.moveTo(cx + 14, 490);
  ctx.lineTo(cx + 60, 490);
  ctx.lineTo(cx + 60, 620);
  ctx.lineTo(cx + 2, 620);
  ctx.quadraticCurveTo(cx + 22, 592, cx + 22, 560);
  ctx.quadraticCurveTo(cx + 24, 520, cx + 14, 490);
  ctx.closePath();
  ctx.fill();
  // 额头高光
  const hi = ctx.createRadialGradient(cx - 14, 512, 2, cx - 8, 520, 36);
  hi.addColorStop(0, 'rgba(255,255,255,0.65)');
  hi.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hi;
  ctx.fillRect(cx - 50, 490, 100, 70);
  ctx.restore();

  // 卷发（前排）
  const curls = [
    [cx - 38, 504, 13], [cx - 23, 492, 14], [cx - 4, 485, 15], [cx + 17, 487, 15],
    [cx + 36, 497, 14], [cx + 46, 514, 12], [cx - 47, 520, 12], [cx - 30, 487, 12],
    [cx + 8, 482, 12], [cx + 29, 490, 11], [cx + 49, 532, 10], [cx - 50, 536, 9],
  ];
  for (let i = 0; i < curls.length; i += 1) {
    const [x, y, r] = curls[i];
    const cg = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    cg.addColorStop(0, '#fff6ff');
    cg.addColorStop(0.55, '#cfb9ec');
    cg.addColorStop(1, '#8e73bb');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(84,58,138,0.72)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.55, 0.25 + i * 0.4, 2.3 + i * 0.4);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // 月桂冠（沿额头两侧的叶环）
  ctx.save();
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k += 1) {
      const lx = cx + side * (49 - k * 9.2);
      const ly = 514 - k * 6.9;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(side * (-0.72 + k * 0.16) + Math.PI * (side < 0 ? 1 : 0));
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.6, 3.7, 0, 0, TAU);
      const lg = ctx.createLinearGradient(-8, 0, 8, 0);
      lg.addColorStop(0, '#c4a9e4');
      lg.addColorStop(0.5, '#f4e7ff');
      lg.addColorStop(1, '#a98bcf');
      ctx.fillStyle = lg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(82,54,128,0.7)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();

  // 眉弓与眉毛
  ctx.save();
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * 9, 529);
    ctx.quadraticCurveTo(cx + s * 21, 523, cx + s * 32, 526);
    ctx.strokeStyle = 'rgba(78,54,126,0.9)';
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + s * 12, 526.4);
    ctx.quadraticCurveTo(cx + s * 22, 521.5, cx + s * 30, 523.8);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // 眼窝阴影
    ctx.beginPath();
    ctx.ellipse(cx + s * 19.5, 539, 13, 8, s * 0.06, 0, TAU);
    ctx.fillStyle = 'rgba(104,78,154,0.22)';
    ctx.fill();
  }
  ctx.restore();

  // 眼睛（先眼白与眼睑，再可微微转动的瞳孔——古典雕像一本正经地盯着路过的鹈鹕）
  for (const s of [-1, 1]) {
    const ex = cx + s * 19.5;
    const ey = 540.5;
    ctx.beginPath();
    ctx.moveTo(ex - 11, ey + 0.6);
    ctx.quadraticCurveTo(ex, ey - 7.4, ex + 11, ey - 1.2);
    ctx.quadraticCurveTo(ex + 2, ey + 5.4, ex - 11, ey + 0.6);
    ctx.closePath();
    ctx.fillStyle = '#fff8ff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,46,120,0.92)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // 虹膜与瞳孔（渲染缓存时跳过，逐帧在静态胸像上叠加，让目光跟随鹈鹕）
    if (!noPupil) {
      const px = ex + look * 2.3;
      ctx.fillStyle = '#2f1f58';
      ctx.beginPath();
      ctx.arc(px, ey + 0.2, 4.1, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#160c34';
      ctx.beginPath();
      ctx.arc(px + look * 0.5, ey + 0.2, 2.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.arc(px - 1.5, ey - 1.3, 1.2, 0, TAU);
      ctx.fill();
    }
    // 上眼睑重线
    ctx.beginPath();
    ctx.moveTo(ex - 12, ey + 0.2);
    ctx.quadraticCurveTo(ex, ey - 8.2, ex + 12, ey - 1.6);
    ctx.strokeStyle = 'rgba(70,46,120,0.95)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // 下眼睑高光
    ctx.beginPath();
    ctx.moveTo(ex - 7, ey + 3);
    ctx.quadraticCurveTo(ex, ey + 6, ex + 7, ey + 2.6);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // 鼻子
  ctx.save();
  // 鼻梁右侧阴影
  ctx.beginPath();
  ctx.moveTo(cx + 3, 531);
  ctx.quadraticCurveTo(cx + 9, 552, cx + 10, 568);
  ctx.quadraticCurveTo(cx + 12, 577, cx + 3, 579);
  ctx.lineTo(cx - 1, 576);
  ctx.closePath();
  ctx.fillStyle = 'rgba(102,76,152,0.42)';
  ctx.fill();
  // 鼻梁高光
  ctx.beginPath();
  ctx.moveTo(cx - 3, 534);
  ctx.quadraticCurveTo(cx - 4, 552, cx - 2, 568);
  ctx.strokeStyle = 'rgba(255,255,255,0.62)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.stroke();
  // 鼻翼与鼻孔
  ctx.beginPath();
  ctx.arc(cx, 572, 8.5, 0.15, Math.PI - 0.15);
  ctx.strokeStyle = 'rgba(84,58,134,0.85)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(66,42,112,0.8)';
  ctx.beginPath();
  ctx.ellipse(cx - 5.6, 573.2, 2.6, 1.5, 0.3, 0, TAU);
  ctx.ellipse(cx + 5.6, 573.2, 2.6, 1.5, -0.3, 0, TAU);
  ctx.fill();
  // 鼻唇沟
  ctx.beginPath();
  ctx.moveTo(cx - 11, 575);
  ctx.quadraticCurveTo(cx - 17, 584, cx - 16, 592);
  ctx.moveTo(cx + 11, 575);
  ctx.quadraticCurveTo(cx + 17, 584, cx + 16, 592);
  ctx.strokeStyle = 'rgba(100,74,148,0.4)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // 嘴（严肃紧抿）
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 15, 590.5);
  ctx.quadraticCurveTo(cx, 587.2, cx + 15, 590.5);
  ctx.strokeStyle = 'rgba(68,44,116,0.92)';
  ctx.lineWidth = 3.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 9, 596.2);
  ctx.quadraticCurveTo(cx, 598.4, cx + 9, 596.2);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 10, 602);
  ctx.quadraticCurveTo(cx, 604.4, cx + 10, 602);
  ctx.strokeStyle = 'rgba(84,58,134,0.38)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  // 边缘霓虹反光
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + 39, 512);
  ctx.quadraticCurveTo(cx + 48, 540, cx + 39, 574);
  ctx.strokeStyle = 'rgba(255,150,238,0.6)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 40, 508);
  ctx.quadraticCurveTo(cx - 47, 528, cx - 45, 548);
  ctx.strokeStyle = 'rgba(140,240,255,0.5)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  // 一颗小星芒
  ctx.fillStyle = 'rgba(255,246,222,0.95)';
  ctx.beginPath();
  const sx = cx - 36;
  const sy = 498;
  ctx.moveTo(sx, sy - 8);
  ctx.lineTo(sx + 1.8, sy - 1.8);
  ctx.lineTo(sx + 8, sy);
  ctx.lineTo(sx + 1.8, sy + 1.8);
  ctx.lineTo(sx, sy + 8);
  ctx.lineTo(sx - 1.8, sy + 1.8);
  ctx.lineTo(sx - 8, sy);
  ctx.lineTo(sx - 1.8, sy - 1.8);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 地面（屏幕坐标，灭点居中）                                           */
/* ------------------------------------------------------------------ */

export function drawVaporGround(ctx, state) {
  const H = VAPOR.horizonY;
  const B = VAPOR.groundBottom;
  const t = state.tDraw;
  const left = -420;
  const right = 1420;
  const width = right - left;
  // 地面底色（只铺可视逻辑区+抖动/缩放出血）
  bandedVertical(ctx, left, H - 1, width, 1020 - H, [
    [0, [59, 15, 102]], [0.14, [42, 10, 84]], [0.4, [24, 7, 55]], [0.74, [11, 2, 35]], [1, [4, 0, 20]],
  ], 84);

  // 太阳倒影光带
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(500 - 88, H + 2);
  ctx.lineTo(500 + 88, H + 2);
  ctx.lineTo(500 + 250, 930);
  ctx.lineTo(500 - 250, 930);
  ctx.closePath();
  const rg = ctx.createLinearGradient(0, H, 0, 930);
  rg.addColorStop(0, 'rgba(255,196,140,0.45)');
  rg.addColorStop(0.25, 'rgba(255,122,190,0.26)');
  rg.addColorStop(0.7, 'rgba(220,80,220,0.1)');
  rg.addColorStop(1, 'rgba(180,60,220,0)');
  ctx.fillStyle = rg;
  ctx.fill();
  ctx.clip();
  for (let i = 0; i < 12; i += 1) {
    const u = i / 11;
    const y = H + 8 + Math.pow(u, 1.5) * 250;
    const w2 = 50 + u * 260 + Math.sin(t * 2.2 + i * 1.1) * 18;
    const a = 0.2 * (1 - u * 0.65) * (0.6 + 0.4 * Math.sin(t * 3.1 + i * 2.3));
    ctx.fillStyle = 'rgba(255,210,240,' + Math.max(0, a).toFixed(3) + ')';
    ctx.fillRect(500 - w2 / 2, y, w2, 2.4 + u * 2);
  }
  ctx.restore();

  // 透视网格：纵向线（灭点固定在居中屏幕 x=500；格线相位随 dxDraw 保持 1.0× 世界滚动）
  ctx.save();
  ctx.lineCap = 'butt';
  const spacing = 152;
  const phase = mod(state.dxDraw + spacing / 2, spacing) - spacing / 2;
  const gCyan = ctx.createLinearGradient(0, H, 0, B);
  gCyan.addColorStop(0, 'rgba(86,246,255,0)');
  gCyan.addColorStop(0.22, 'rgba(86,246,255,0.12)');
  gCyan.addColorStop(0.65, 'rgba(86,246,255,0.52)');
  gCyan.addColorStop(1, 'rgba(150,252,255,0.85)');
  const gPink = ctx.createLinearGradient(0, H, 0, B);
  gPink.addColorStop(0, 'rgba(255,108,232,0)');
  gPink.addColorStop(0.22, 'rgba(255,108,232,0.12)');
  gPink.addColorStop(0.65, 'rgba(255,108,232,0.48)');
  gPink.addColorStop(1, 'rgba(255,140,240,0.8)');

  // 底部宽辉（一次描边全部纵线）
  ctx.beginPath();
  for (let k = -11; k <= 11; k += 1) {
    ctx.moveTo(500, H);
    ctx.lineTo(500 + k * spacing + phase, B);
  }
  ctx.strokeStyle = 'rgba(255,70,215,0.13)';
  ctx.lineWidth = 6.5;
  ctx.stroke();
  // 青色线（偶数 k）一次成路径
  ctx.beginPath();
  for (let k = -10; k <= 10; k += 2) {
    ctx.moveTo(500, H);
    ctx.lineTo(500 + k * spacing + phase, B);
  }
  ctx.strokeStyle = gCyan;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // 品红线（奇数 k）
  ctx.beginPath();
  for (let k = -11; k <= 11; k += 2) {
    ctx.moveTo(500, H);
    ctx.lineTo(500 + k * spacing + phase, B);
  }
  ctx.strokeStyle = gPink;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 横向线（随时间向观者滚来）
  const N = 17;
  const rowPhase = ((t * 0.36) % 1 + 1) % 1;
  for (let k = 0; k < N; k += 1) {
    const u = (k + rowPhase) / N;
    if (u < 0.015) continue;
    const y = H + (B - H) * Math.pow(u, 2.35);
    if (y > 1014) continue;
    const fade = 0.1 + 0.68 * Math.pow(u, 0.9);
    const lw = 1 + 1.5 * u;
    ctx.strokeStyle = 'rgba(255,80,220,' + (fade * 0.25).toFixed(3) + ')';
    ctx.lineWidth = lw + 5;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
    const cyan = k % 3 !== 0;
    ctx.strokeStyle = cyan ? 'rgba(100,246,255,' + fade.toFixed(3) + ')' : 'rgba(255,128,235,' + fade.toFixed(3) + ')';
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
  }
  ctx.restore();

  // 地平线亮带与辉光
  ctx.save();
  ctx.translate(500, H);
  ctx.scale(1, 0.22);
  const glows = [[640, 0.07], [520, 0.07], [410, 0.08], [310, 0.09], [220, 0.12], [140, 0.14]];
  for (const [rr, aa] of glows) {
    ctx.fillStyle = 'rgba(255,158,226,' + aa + ')';
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  const hlg = ctx.createLinearGradient(left, 0, right, 0);
  hlg.addColorStop(0, 'rgba(255,150,235,0)');
  hlg.addColorStop(0.2, 'rgba(255,150,235,0.65)');
  hlg.addColorStop(0.5, 'rgba(255,230,250,0.95)');
  hlg.addColorStop(0.8, 'rgba(140,240,255,0.75)');
  hlg.addColorStop(1, 'rgba(140,240,255,0)');
  ctx.strokeStyle = hlg;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(left, H);
  ctx.lineTo(right, H);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,246,255,0.35)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(left, H + 4);
  ctx.lineTo(right, H + 4);
  ctx.stroke();
  ctx.restore();

  // 底部暗角
  for (let i = 0; i < 10; i += 1) {
    const aa = 0.6 * Math.pow((i + 0.5) / 10, 1.35);
    ctx.fillStyle = 'rgba(2,0,16,' + aa.toFixed(3) + ')';
    ctx.fillRect(left, 880 + i * 12, width, 13);
  }
}

const BUST_PLATE = Object.freeze({ x0: VAPOR.bustX - 250, y0: 360, w: 500, h: 580, scale: 1.5 });
let bustPlateCache = null;

function getBustPlate() {
  if (bustPlateCache !== null) return bustPlateCache;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    bustPlateCache = false;
    return bustPlateCache;
  }
  try {
    const cv = document.createElement('canvas');
    cv.width = Math.round(BUST_PLATE.w * BUST_PLATE.scale);
    cv.height = Math.round(BUST_PLATE.h * BUST_PLATE.scale);
    const c = cv.getContext('2d');
    if (!c) { bustPlateCache = false; return bustPlateCache; }
    c.setTransform(BUST_PLATE.scale, 0, 0, BUST_PLATE.scale, -BUST_PLATE.x0 * BUST_PLATE.scale, -BUST_PLATE.y0 * BUST_PLATE.scale);
    paintMarbleBust(c, VAPOR.bustX, { heroWorldX: 0, noPupil: true });
    bustPlateCache = cv;
    return cv;
  } catch (e) {
    bustPlateCache = false;
    return false;
  }
}

/** 静态大理石胸像缓存（1.5× 超采样，只依赖代码版本）+ 每帧动态瞳孔（目光跟随鹈鹕）。 */
export function drawMarbleBust(ctx, cx, state) {
  const plate = getBustPlate();
  if (!plate) {
    paintMarbleBust(ctx, cx, state);
    return;
  }
  ctx.save();
  ctx.drawImage(plate, BUST_PLATE.x0, BUST_PLATE.y0, BUST_PLATE.w, BUST_PLATE.h);
  const look = clamp(((state && state.heroWorldX) || cx) - cx, -300, 300) / 300;
  for (const s of [-1, 1]) {
    const ex = cx + s * 19.5;
    const ey = 540.5;
    const px = ex + look * 2.3;
    ctx.fillStyle = '#2f1f58';
    ctx.beginPath();
    ctx.arc(px, ey + 0.2, 4.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#160c34';
    ctx.beginPath();
    ctx.arc(px + look * 0.5, ey + 0.2, 2.25, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(px - 1.5, ey - 1.3, 1.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function drawVaporMid(ctx, state) {
  drawSkyline(ctx);
  drawFloatDecor(ctx, state.tDraw);
  for (const p of PLATFORMS) drawCheckerPlatform(ctx, p);
  for (const palm of PALMS) drawPalm(ctx, palm, state.tDraw);
  drawMarbleBust(ctx, VAPOR.bustX, state);
}
