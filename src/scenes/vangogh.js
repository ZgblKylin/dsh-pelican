/**
 * 版块 12 · 梵高《星月夜》 / Van Gogh: The Starry Night（1889）
 * 深蓝夜空里剧烈旋转的钴蓝漩涡与明黄星环，全部由短促厚涂笔触沿形体方向堆叠；
 * 核心梗：主漩涡与星环直接由 env.pose.wheelAngle 驱动——与 16 辐条车轮同向、同角速度（1:1），
 * 整片星空仿佛是被鹈鹕一脚一脚蹬转的。远处的山峦、尖顶教堂村庄、火焰柏树与蓝黄乡间小路层层铺开。
 */

import {
  TAU, clamp, lerp, smoothstep, seededRandom, mod,
  tracePolyline, traceSmoothClosed, traceRoundedRect, traceEllipse,
  withParallax, withScreenSpace,
  FONT_ZH_SERIF, FONT_EN_SERIF, FONT_EN_SANS,
} from '../kit/index.js';
import { V, createDabMap, addDab, addDabLine, bakeDabList, strokeDabs, jitter } from './vangogh-brush.js';
import { drawVangoghHero } from './vangogh-hero.js';

export const meta = { id: 'vangogh', titleZh: '梵高《星月夜》', titleEn: 'Van Gogh: The Starry Night', era: '1889' };

const START = 71;
const VIEW = { left: -388.89, right: 1388.89, width: 1777.78, height: 1000, centerX: 500, groundY: 842 };
const X0 = -1400; const X1 = 2400; const WW = X1 - X0;
const PARALLAX = 0.42;
const SKY_H = 720;
const LAND_Y0 = 520; const LAND_H = 240;
const ROAD_Y0 = 752; const ROAD_H = 254;
const wq = (v) => Math.round(v * 2) / 2;

function makeCanvas(w, h) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv;
}

// ---------------------------------------------------------------------------
// 静态笔触数据集（只依赖固定种子）
// ---------------------------------------------------------------------------

const SKY_BANDS = ['#14306a', '#1a3c7e', '#224a94', '#2a58a8', '#1b3d7e', '#2f63b5', '#3b72bf', '#16336e', '#2855a0', '#3f7bc7'];
const DAB_WIDTHS = [5.5, 6.5, 7.5];

function buildSkyFlow() {
  const map = createDabMap();
  const rnd = seededRandom('vangogh-sky-flow-1889');
  const dense = (x, y) => {
    const u = x * 0.0062 + y * 0.0042; const v = x * 0.013 - y * 0.006 + 0.7;
    const g = 28 * Math.sin(u) + 12 * Math.sin(v);
    const gx = 28 * 0.0062 * Math.cos(u) + 12 * 0.013 * Math.cos(v);
    const gy = 28 * 0.0042 * Math.cos(u) - 12 * 0.006 * Math.cos(v);
    return { F: y + g, ang: Math.atan2(gx / (1 - gy), 1) };
  };
  for (let y = 2; y < 706; y += 15) {
    for (let x = -1050; x < 2050; x += 26) {
      const px = x + (rnd() - 0.5) * 22; const py = y + (rnd() - 0.5) * 13;
      const f = dense(px, py);
      const band = Math.floor(f.F / 17);
      let col = SKY_BANDS[((band % SKY_BANDS.length) + SKY_BANDS.length) % SKY_BANDS.length];
      const r = rnd();
      if (r < 0.07) col = V.cerulean; else if (r < 0.115) col = V.lightBlue; else if (r < 0.13) col = V.paleBlue;
      else if (r < 0.16) col = V.navy1;
      addDab(map, px, py, f.ang + (rnd() - 0.5) * 0.3, 20 + rnd() * 13, DAB_WIDTHS[Math.floor(rnd() * 3)], col, (rnd() - 0.5) * 3.5);
    }
  }
  // 两侧出血区的稀疏流笔（x∈[-1400,-1050] 与 [2050,2400]）
  for (let i = 0; i < 480; i += 1) {
    const left = i % 2 === 0;
    const px = left ? X0 + rnd() * 350 : 2050 + rnd() * 350;
    const py = 4 + rnd() * 700;
    const f = dense(px, py);
    let col = SKY_BANDS[Math.floor(rnd() * SKY_BANDS.length)];
    if (rnd() < 0.12) col = V.lightBlue;
    addDab(map, px, py, f.ang + (rnd() - 0.5) * 0.34, 20 + rnd() * 14, DAB_WIDTHS[Math.floor(rnd() * 3)], col, (rnd() - 0.5) * 3.5);
  }
  return bakeDabList(map);
}
const SKY_FLOW = buildSkyFlow();

// ---------------------------------------------------------------------------
// 星云漩涡（局部坐标以圆心为原点，运行时整体旋转 pose.wheelAngle）
// ---------------------------------------------------------------------------

function buildSwirl(config) {
  const { R, seed } = config;
  const rnd = seededRandom(seed);
  const map = createDabMap();
  const bandW = 14.2;
  const nBands = Math.floor(R / bandW);
  for (let b = nBands; b >= 1; b -= 1) {
    const r = b * bandW - 4;
    const rel = r / R;
    const count = Math.max(5, Math.round((TAU * r) / 12.4));
    const offs = rnd() * TAU;
    let cols;
    if (rel < 0.15) cols = ['#fff3c2', '#ffe173', '#f4c531', '#fff0b0'];
    else if (rel < 0.27) cols = ['#ffe173', '#f4c531', '#f7a832', '#8fc4ea', '#fff0b0'];
    else if (rel < 0.43) cols = ['#6ea6df', '#9ac5e9', '#2f63b5', '#ffd95a'];
    else if (rel < 0.62) cols = ['#2f63b5', '#3f7bc7', '#6ea6df', '#1b3d7e', '#bdd8ef'];
    else if (rel < 0.82) cols = ['#1e4588', '#2a58a8', '#3b72bf', '#17367a', '#5a9bd8'];
    else cols = ['#17346f', '#21498d', '#2f60ae', '#122b5c'];
    for (let i = 0; i < count; i += 1) {
      const th = offs + (i / count) * TAU + (rnd() - 0.5) * 0.08;
      const rr = r + (rnd() - 0.5) * 7;
      const x = Math.cos(th) * rr; const y = Math.sin(th) * rr * 0.93;
      const ang = th + Math.PI / 2 + 0.16 + (rnd() - 0.5) * 0.22;
      let col = cols[Math.floor(rnd() * cols.length)];
      if (rel > 0.5 && rnd() < 0.09) col = rnd() < 0.5 ? V.cerulean : V.sky;
      addDab(map, x, y, ang, 14 + rel * 10 + rnd() * 8, wq(5 + (1 - rel) * 2 + (rnd() - 0.5)), col, (rnd() - 0.5) * 4);
    }
  }
  // 一条明亮的非对称旋臂：让整朵星云以车轮的角速度「转起来」清晰可感
  const armSteps = 30;
  for (let s = 0; s < armSteps; s += 1) {
    const u = s / (armSteps - 1);
    const rr = 26 + u * (R * 0.86 - 26);
    const th = 0.55 + u * 2.55;
    const x = Math.cos(th) * rr; const y = Math.sin(th) * rr * 0.93;
    const ang = th + Math.PI / 2 + 0.42 + rnd() * 0.1;
    addDab(map, x + (rnd() - 0.5) * 6, y + (rnd() - 0.5) * 5, ang, 17 + rnd() * 9, 6.5, u < 0.45 ? V.ivory : V.yellowPale, (rnd() - 0.5) * 3);
    addDab(map, x + Math.cos(th + 1.57) * 9, y + Math.sin(th + 1.57) * 9, ang, 14 + rnd() * 7, 5, u < 0.5 ? V.yellowLight : V.yellow, (rnd() - 0.5) * 3);
    if (u > 0.72) addDab(map, x + Math.cos(th - 1.57) * 10, y + Math.sin(th - 1.57) * 10, ang + 0.12, 12 + rnd() * 6, 4.5, V.orange, (rnd() - 0.5) * 2);
  }
  // 另一侧一小段偏橙的彗尾（打破对称）
  for (let s = 0; s < 10; s += 1) {
    const u = s / 9; const th = 3.75 + u * 0.62; const rr = R * 0.66 - u * R * 0.2;
    const x = Math.cos(th) * rr; const y = Math.sin(th) * rr * 0.93;
    addDab(map, x, y, th + Math.PI / 2 + 0.25, 16 + rnd() * 7, 5.5, s % 3 === 0 ? V.yellowLight : V.orange, (rnd() - 0.5) * 3);
  }
  // 漩涡之眼：明亮的星核与不均匀的光芒
  const coreR = Math.min(30, R * 0.15);
  for (let i = 0; i < 16; i += 1) {
    const a = rnd() * TAU; const rr = rnd() * coreR * 0.46;
    addDab(map, Math.cos(a) * rr, Math.sin(a) * rr, a + 1.3, 10 + rnd() * 6, 6, i % 2 ? V.cream : V.yellowPale, rnd() * 2);
  }
  for (let i = 0; i < 7; i += 1) {
    const a = i * 0.903 + 0.35;
    const rr = coreR * (1.05 + (i % 3) * 0.22);
    addDab(map, Math.cos(a) * rr, Math.sin(a) * rr, a, coreR * 0.85, 5.0, i % 2 ? V.yellowLight : V.yellow, 0);
  }
  return bakeDabList(map);
}

const SWIRL_SPECS = [
  { x: 1064, y: 292, R: 252, seed: 'vangogh-swirl-main', glow: 0.3 },
  { x: -118, y: 296, R: 132, seed: 'vangogh-swirl-left' },
  { x: 606, y: 118, R: 82, seed: 'vangogh-swirl-small' },
  { x: 1890, y: 302, R: 152, seed: 'vangogh-swirl-farR' },
  { x: -928, y: 302, R: 140, seed: 'vangogh-swirl-farL' },
];
const SWIRLS = SWIRL_SPECS.map((s) => ({ ...s, dabs: buildSwirl(s) }));

// ---------------------------------------------------------------------------
// 明星与月晕（局部坐标，运行时整体旋转 pose.wheelAngle）
// ---------------------------------------------------------------------------

function buildStar(config) {
  const { r, seed, moon = false } = config;
  const rnd = seededRandom(seed);
  const map = createDabMap();
  if (!moon) {
    for (let i = 0; i < 9; i += 1) {
      const a = rnd() * TAU; const rr = rnd() * r * 0.42;
      addDab(map, Math.cos(a) * rr, Math.sin(a) * rr, a + 1.2, r * 0.8, Math.max(4, wq(r * 0.3)), i % 2 ? V.yellowPale : V.cream, r * 0.1);
    }
    const rings = [
      { rr: r * 0.86, n: 13, w: Math.max(4, wq(r * 0.26)), cols: [V.yellowLight, V.yellow, V.yellowPale] },
      { rr: r * 1.38, n: 17, w: Math.max(4, wq(r * 0.24)), cols: [V.yellow, V.orange, V.yellowLight] },
      { rr: r * 2.02, n: 21, w: Math.max(3.5, wq(r * 0.2)), cols: [V.orange, V.gold, V.yellow, V.ivory] },
    ];
    for (const ring of rings) {
      const off = rnd() * TAU;
      for (let i = 0; i < ring.n; i += 1) {
        const a = off + (i / ring.n) * TAU + (rnd() - 0.5) * 0.12;
        addDab(map, Math.cos(a) * ring.rr, Math.sin(a) * ring.rr, a + Math.PI / 2 + (rnd() - 0.5) * 0.2, ring.rr * 0.52 + rnd() * 6, ring.w, ring.cols[Math.floor(rnd() * ring.cols.length)], (rnd() - 0.5) * 3);
      }
    }
    // 非对称星芒：长短不一、角度不匀
    for (let k = 0; k < 5; k += 1) {
      const a = k * 1.117 + 0.32;
      const len = r * (1.5 + (k % 3) * 0.55);
      for (let s = 0; s < 2; s += 1) {
        addDab(map, Math.cos(a) * (r + len * (0.35 + s * 0.4)), Math.sin(a) * (r + len * (0.35 + s * 0.4)), a, len * 0.72, Math.max(3.5, wq(r * 0.2 - s)), s === 0 ? V.yellowLight : V.orange, 1.5);
      }
    }
  } else {
    // 月牙：两段圆弧围成的明黄月牙 + 三层旋转晕环
    const R = r * 0.82;
    // 月牙多边形单独保存点集在 star 上
    const crescent = [];
    for (let i = 0; i <= 20; i += 1) { const a = Math.PI * 0.42 + (i / 20) * Math.PI * 1.16; crescent.push({ x: Math.cos(a) * R, y: Math.sin(a) * R }); }
    for (let i = 20; i >= 0; i -= 1) { const a = Math.PI * 0.42 + (i / 20) * Math.PI * 1.16; crescent.push({ x: Math.cos(a) * R * 0.82 + R * 0.34, y: Math.sin(a) * R * 0.82 }); }
    for (let i = 0; i < 16; i += 1) {
      const p = crescent[Math.floor(rnd() * crescent.length)];
      addDab(map, p.x * (0.55 + rnd() * 0.35), p.y * (0.55 + rnd() * 0.35), 0.8 + rnd() * 1.2, r * 0.5, 5, i % 2 ? V.yellowPale : V.yellowLight, 1.6);
    }
    const rings = [
      { rr: r * 1.55, n: 18, w: 5.5, cols: [V.yellowLight, V.yellow] },
      { rr: r * 2.15, n: 22, w: 5, cols: [V.yellow, V.orange, V.gold] },
      { rr: r * 2.8, n: 26, w: 4.5, cols: [V.orange, V.gold, V.yellow] },
    ];
    for (const ring of rings) {
      const off = rnd() * TAU;
      for (let i = 0; i < ring.n; i += 1) {
        const a = off + (i / ring.n) * TAU + (rnd() - 0.5) * 0.12;
        addDab(map, Math.cos(a) * ring.rr, Math.sin(a) * ring.rr, a + Math.PI / 2 + (rnd() - 0.5) * 0.2, ring.rr * 0.5 + rnd() * 6, ring.w, ring.cols[Math.floor(rnd() * ring.cols.length)], (rnd() - 0.5) * 3);
      }
    }
    return { list: bakeDabList(map), crescent };
  }
  return { list: bakeDabList(map), crescent: null };
}

const STAR_SPECS = [
  { x: 250, y: 262, r: 17, seed: 'vg-star-1' },
  { x: 760, y: 150, r: 22, seed: 'vg-star-2' },
  { x: 1320, y: 340, r: 15, seed: 'vg-star-3' },
  { x: 1236, y: 566, r: 12, seed: 'vg-star-4' },
  { x: 60, y: 420, r: 13, seed: 'vg-star-5' },
  { x: -250, y: 150, r: 20, seed: 'vg-star-6' },
  { x: -590, y: 320, r: 17, seed: 'vg-star-7' },
  { x: -990, y: 150, r: 19, seed: 'vg-star-8' },
  { x: 1640, y: 110, r: 20, seed: 'vg-star-9' },
  { x: 1980, y: 300, r: 16, seed: 'vg-star-10' },
  { x: 2260, y: 140, r: 18, seed: 'vg-star-11' },
  { x: 1560, y: 430, r: 14, seed: 'vg-star-12' },
  { x: 960, y: 590, r: 11, seed: 'vg-star-13' },
  { x: 880, y: 226, r: 12, seed: 'vg-star-14' },
  { x: 1170, y: 204, r: 13, seed: 'vg-star-15' },
  { x: 1280, y: 100, r: 34, seed: 'vg-moon', moon: true },
];
const STARS = STAR_SPECS.map((s) => ({ ...s, ...buildStar(s) }));

// ---------------------------------------------------------------------------
// 夜空 / 山峦 / 村庄（烘焙进离屏静态画布，画布只依赖固定种子与代码版本）
// ---------------------------------------------------------------------------

function paintSkyBase(c) {
  const g = c.createLinearGradient(0, -20, 0, 720);
  g.addColorStop(0, '#081737');
  g.addColorStop(0.28, '#102a5c');
  g.addColorStop(0.56, '#1a3f80');
  g.addColorStop(0.8, '#1d4385');
  g.addColorStop(1, '#163468');
  c.fillStyle = g; c.fillRect(X0, -20, WW, SKY_H + 20);
}

function ridgeA(x) {
  const g = (v, m, s) => Math.exp(-Math.pow((v - m) / s, 2));
  return 672 - 58 * g(x, -120, 230) - 98 * g(x, 900, 250) - 64 * g(x, 1720, 300) - 56 * g(x, -900, 280) - 24 * Math.sin(x * 0.0057 + 0.4);
}
function ridgeB(x) {
  const g = (v, m, s) => Math.exp(-Math.pow((v - m) / s, 2));
  return 692 - 40 * g(x, 420, 300) - 56 * g(x, 1350, 260) - 46 * g(x, -420, 320) - 40 * g(x, 2050, 300) - 16 * Math.sin(x * 0.009 + 1.2);
}

function paintMountains(c) {
  const rnd = seededRandom('vangogh-mountains');
  // 远山 A
  c.beginPath(); c.moveTo(X0, 790);
  for (let x = X0; x <= X1; x += 20) c.lineTo(x, ridgeA(x));
  c.lineTo(X1, 790); c.closePath(); c.fillStyle = '#1a376b'; c.fill();
  const mA = createDabMap();
  const rowsA = ['#6ea6df', '#3f78c4', '#2c58a8', '#234a90', '#1b3c7c', '#17346f', '#122b5c'];
  for (let x = X0; x <= X1; x += 22) {
    const y0 = ridgeA(x); const slope = Math.atan2(ridgeA(x + 10) - ridgeA(x - 10), 20);
    for (let row = 0; row < 7; row += 1) {
      const px = x + jitter(rnd, 8); const py = y0 + row * 11 + jitter(rnd, 4);
      let col = rowsA[row];
      if (row === 0 && rnd() < 0.28) col = row < 2 && rnd() < 0.4 ? V.sky : V.cerulean;
      if (row > 0 && rnd() < 0.1) col = row < 3 ? V.cobalt : V.navy3;
      addDab(mA, px, py, slope * 0.6 + jitter(rnd, 0.25), 20 + rnd() * 12, DAB_WIDTHS[Math.floor(rnd() * 3)] + 0.5, col, jitter(rnd, 4));
    }
  }
  strokeDabs(c, mA);
  // 近山 B
  c.beginPath(); c.moveTo(X0, 800);
  for (let x = X0; x <= X1; x += 20) c.lineTo(x, ridgeB(x));
  c.lineTo(X1, 800); c.closePath(); c.fillStyle = '#10264f'; c.fill();
  const mB = createDabMap();
  const rowsB = ['#3f74bc', '#2c57a0', '#22458a', '#1b3873', '#152c60', '#10244d'];
  for (let x = X0; x <= X1; x += 22) {
    const y0 = ridgeB(x); const slope = Math.atan2(ridgeB(x + 10) - ridgeB(x - 10), 20);
    for (let row = 0; row < 6; row += 1) {
      const px = x + jitter(rnd, 8); const py = y0 + row * 11 + jitter(rnd, 4);
      let col = rowsB[row];
      if (row === 0 && rnd() < 0.3) col = rnd() < 0.5 ? V.lightBlue : V.cobalt;
      if (row > 0 && rnd() < 0.12) col = V.greenMid;
      addDab(mB, px, py, slope * 0.6 + jitter(rnd, 0.25), 20 + rnd() * 12, DAB_WIDTHS[Math.floor(rnd() * 3)] + 0.5, col, jitter(rnd, 4));
    }
  }
  strokeDabs(c, mB);
}

function paintHouse(c, x, baseY, w, h, roofH, rnd) {
  const top = baseY - h;
  // 屋身
  c.fillStyle = '#0e2247'; c.fillRect(x, top, w, h);
  c.strokeStyle = V.outline; c.lineWidth = 3.2; c.strokeRect(x, top, w, h);
  // 屋顶（尖斜顶）
  c.beginPath(); c.moveTo(x - 6, top + 3); c.lineTo(x + w * 0.24, top - roofH * 0.62); c.lineTo(x + w * 0.5, top - roofH); c.lineTo(x + w * 0.76, top - roofH * 0.62); c.lineTo(x + w + 6, top + 3); c.closePath();
  c.fillStyle = '#1c3868'; c.fill(); c.strokeStyle = V.outline; c.lineWidth = 3.4; c.lineJoin = 'round'; c.stroke();
  // 屋脊受光短笔
  const rm = createDabMap();
  for (let i = 0; i < 5; i += 1) addDab(rm, x + w * (0.3 + i * 0.1), top - roofH * (0.92 - Math.abs(i - 2) * 0.18), 0.55 + jitter(rnd, 0.2) - (i - 2) * 0.25, 9 + rnd() * 5, 3.5, i % 2 ? V.lightBlue : V.cobalt, 1.2);
  strokeDabs(c, rm);
  // 暖黄窗光
  const winN = w > 40 ? 2 : 1;
  for (let i = 0; i < winN; i += 1) {
    const wx = x + w * (winN === 1 ? 0.38 : 0.17 + i * 0.5); const wy = top + h * 0.28 + rnd() * 3;
    c.fillStyle = rnd() < 0.75 ? V.yellow : V.orange; c.fillRect(wx, wy, 7, 8);
    c.fillStyle = 'rgba(255,240,176,0.7)'; c.fillRect(wx + 1.5, wy + 1.5, 3, 3);
  }
}

function paintChurch(c, cx, baseY) {
  // 中殿
  c.fillStyle = '#0e2247'; c.fillRect(cx - 64, baseY - 46, 104, 46);
  c.strokeStyle = V.outline; c.lineWidth = 3.6; c.strokeRect(cx - 64, baseY - 46, 104, 46);
  c.beginPath(); c.moveTo(cx - 70, baseY - 44); c.lineTo(cx - 12, baseY - 84); c.lineTo(cx + 46, baseY - 44); c.closePath();
  c.fillStyle = '#1b3767'; c.fill(); c.strokeStyle = V.outline; c.lineWidth = 3.6; c.lineJoin = 'round'; c.stroke();
  // 钟楼与尖顶
  c.fillStyle = '#10264d'; c.fillRect(cx - 14, baseY - 112, 30, 68);
  c.strokeStyle = V.outline; c.lineWidth = 3.4; c.strokeRect(cx - 14, baseY - 112, 30, 68);
  c.beginPath(); c.moveTo(cx - 19, baseY - 110); c.lineTo(cx + 1, baseY - 206); c.lineTo(cx + 21, baseY - 110); c.closePath();
  c.fillStyle = '#1a3868'; c.fill(); c.strokeStyle = V.outline; c.lineWidth = 3.6; c.lineJoin = 'round'; c.stroke();
  // 尖顶受光
  const m = createDabMap(); const rnd = seededRandom('vg-church');
  for (let i = 0; i < 9; i += 1) addDab(m, cx - 9 + i * 1.9 + jitter(rnd, 1.4), baseY - 126 - i * 8.4, -1.33, 12 + rnd() * 5, 3.6, i % 3 === 0 ? V.sky : V.lightBlue, 1.2);
  for (let i = 0; i < 6; i += 1) addDab(m, cx - 52 + i * 15, baseY - 48 - i * 4.4, -0.52, 10, 3.5, i % 2 ? V.cobalt : V.lightBlue, 1);
  strokeDabs(c, m);
  // 十字架
  c.save(); c.strokeStyle = V.yellowLight; c.lineWidth = 3.2; c.lineCap = 'round';
  c.beginPath(); c.moveTo(cx + 1, baseY - 206); c.lineTo(cx + 1, baseY - 228); c.moveTo(cx - 7, baseY - 219); c.lineTo(cx + 9, baseY - 219); c.stroke(); c.restore();
  // 窗光
  c.fillStyle = V.yellow; c.fillRect(cx - 4, baseY - 98, 8, 14);
  c.beginPath(); c.arc(cx - 27, baseY - 24, 5, 0, TAU); c.fillStyle = V.orange; c.fill();
  c.beginPath(); c.arc(cx + 18, baseY - 24, 5, 0, TAU); c.fillStyle = V.yellow; c.fill();
  c.fillStyle = 'rgba(255,240,176,0.8)'; c.fillRect(cx - 2, baseY - 96, 3, 4);
}

function paintVillage(c) {
  const rnd = seededRandom('vangogh-village-1889');
  const BASE = 696;
  paintChurch(c, 118, BASE);
  paintChurch(c, 1580, BASE);
  const houses = [
    [204, 50, 30, 17], [262, 40, 24, 15], [300, 34, 22, 13], [392, 54, 30, 18], [450, 46, 24, 15], [488, 38, 22, 14],
    [1634, 42, 24, 14], [1686, 52, 30, 17], [1742, 36, 22, 13],
    [1190, 46, 24, 15], [1244, 56, 32, 18], [1310, 44, 26, 16], [1358, 36, 22, 13],
    [1790, 52, 30, 17], [1850, 44, 24, 15], [1900, 40, 24, 15], [1952, 34, 22, 13],
    [2100, 50, 28, 16], [2156, 42, 24, 14], [2210, 46, 26, 15], [2262, 36, 22, 13],
    [-420, 48, 28, 16], [-360, 42, 24, 14], [-300, 54, 30, 17], [-250, 36, 22, 13],
    [-1040, 48, 28, 16], [-980, 54, 30, 17], [-920, 38, 24, 14],
    [-60, 40, 24, 14], [24, 44, 26, 15], [92, 34, 22, 13],
  ];
  for (const [x, w, h, roofH] of houses) {
    paintHouse(c, x, BASE + jitter(rnd, 3), w, h, roofH, rnd);
  }
  // 村边蓝绿树丛
  const m = createDabMap();
  const clusters = [[120, 690], [380, 686], [1180, 684], [1400, 688], [1760, 690], [1990, 690], [2090, 686], [2060, 688], [-450, 690], [-290, 686], [-1080, 688], [-890, 688], [-100, 694], [540, 694], [560, 690], [250, 640], [1215, 628]];
  for (const [cx, cy] of clusters) {
    for (let i = 0; i < 14; i += 1) {
      addDab(m, cx + jitter(rnd, 16), cy + jitter(rnd, 12), jitter(rnd, 1.4), 12 + rnd() * 8, 4.5, i % 3 === 0 ? V.greenMid : (i % 3 === 1 ? V.green : '#18304a'), jitter(rnd, 2));
    }
  }
  strokeDabs(c, m);
}

let _skyCache = null; let _skyTried = false;
function getSkyCache() {
  if (_skyTried) return _skyCache;
  _skyTried = true;
  const cv = makeCanvas(WW, SKY_H); if (!cv) return null;
  const c = cv.getContext('2d'); if (!c) return null;
  c.translate(-X0, 0);
  paintSkyBase(c);
  strokeDabs(c, SKY_FLOW);
  _skyCache = cv; return cv;
}

let _landCache = null; let _landTried = false;
function getLandCache() {
  if (_landTried) return _landCache;
  _landTried = true;
  const cv = makeCanvas(WW, LAND_H); if (!cv) return null;
  const c = cv.getContext('2d'); if (!c) return null;
  c.translate(-X0, -LAND_Y0);
  paintMountains(c);
  paintVillage(c);
  _landCache = cv; return cv;
}

// ---------------------------------------------------------------------------
// 蓝黄乡间小路（静态烘焙；世界 1.0× 卷动，笔触自动向左流走）
// ---------------------------------------------------------------------------

function buildRoad() {
  const cv = makeCanvas(WW, ROAD_H); if (!cv) return null;
  const c = cv.getContext('2d'); if (!c) return null;
  c.translate(-X0, -ROAD_Y0);
  const g = c.createLinearGradient(0, ROAD_Y0, 0, ROAD_Y0 + ROAD_H);
  g.addColorStop(0, '#1a3059'); g.addColorStop(0.3, '#14294e'); g.addColorStop(1, '#0c1a38');
  c.fillStyle = g; c.fillRect(X0, ROAD_Y0, WW, ROAD_H);
  const rnd = seededRandom('vangogh-road-1889');
  const map = createDabMap();
  const cols = [V.road0, V.road1, V.road2, V.road3, '#274c7c', '#1f3b6a'];
  for (let y = 790; y < ROAD_Y0 + ROAD_H - 2; y += 8.5) {
    const rowT = (y - 790) / (ROAD_Y0 + ROAD_H - 790);
    const step = 21 + rowT * 11;
    const rowIdx = Math.round((y - 790) / 8.5);
    for (let x = X0 - (rowIdx % 2 ? step * 0.5 : 0); x < X1; x += step) {
      const px = x + jitter(rnd, step * 0.36); const py = y + jitter(rnd, 3.2);
      const wave = Math.sin(px * 0.0058 + py * 0.022) * 0.22 + Math.sin(px * 0.011 - py * 0.01) * 0.1;
      const centerY = 882 + 26 * Math.sin(px * 0.0042 + 0.4) + 10 * Math.sin(px * 0.011 + 1.2);
      const d = py - centerY;
      const sigma = 15 + rowT * 13;
      const warm = Math.exp(-(d * d) / (2 * sigma * sigma));
      let col; const rr = rnd();
      if (rr < warm * 0.9) col = rr < warm * 0.3 ? V.yellowPale : (rr < warm * 0.56 ? V.yellowLight : (rr < warm * 0.74 ? V.yellow : V.orange));
      else if (rr < 0.2) col = cols[Math.floor(rnd() * cols.length)];
      else if (rr < 0.3) col = V.lightBlue;
      else if (rr < 0.36) col = V.cobalt;
      else col = cols[Math.floor(rnd() * cols.length)];
      if (warm > 0.4 && rnd() < 0.12) col = V.ivory;
      if (warm < 0.2 && rnd() < 0.03) col = V.ivory;
      const len = (16 + rowT * 21) * (0.85 + rnd() * 0.4);
      const w = wq((4.5 + rowT * 3.4) * (0.8 + rnd() * 0.4));
      addDab(map, px, py, wave + Math.sin(py * 0.02) * 0.08 + jitter(rnd, 0.16), len, w, col, jitter(rnd, 3));
    }
  }
  strokeDabs(c, map);
  // 路沿：更深的蓝与几点暖黄
  const edge = createDabMap();
  for (let x = X0; x < X1; x += 26) {
    if (rnd() < 0.18) continue;
    addDab(edge, x + jitter(rnd, 6), 789 + Math.sin(x * 0.006) * 2.6 + jitter(rnd, 2.2), -0.05 + jitter(rnd, 0.2), 18 + rnd() * 10, wq(4.5 + rnd() * 1.5), rnd() < 0.3 ? V.cobalt : (rnd() < 0.4 ? V.sky : V.navy2), jitter(rnd, 2));
  }
  strokeDabs(c, edge);
  return cv;
}
let _roadCache = null; let _roadTried = false;
function getRoadCache() {
  if (_roadTried) return _roadCache;
  _roadTried = true; _roadCache = buildRoad(); return _roadCache;
}

// ---------------------------------------------------------------------------
// 暗绿火焰柏树（局部坐标烘焙笔触，每帧轻摇）
// ---------------------------------------------------------------------------

function buildCypress(spec) {
  const { H, W, seed } = spec;
  const rnd = seededRandom(seed);
  const map = createDabMap();
  const hw = (u) => W * Math.sin(Math.PI * Math.pow(u * 0.94 + 0.045, 0.72)) * (1 - 0.38 * u) + 2;
  const cxx = (u) => H * 0.035 * Math.sin(u * 4.4 + 0.5) * u + H * 0.02 * Math.sin(u * 9 + 1.2) * u;
  const outline = [];
  for (let i = 0; i <= 24; i += 1) { const u = i / 24; outline.push({ x: cxx(u) - hw(u), y: -H * u }); }
  for (let i = 24; i >= 0; i -= 1) { const u = i / 24; outline.push({ x: cxx(u) + hw(u), y: -H * u }); }
  const nStrands = Math.max(5, Math.round(W / 7));
  for (let s = 0; s < nStrands; s += 1) {
    const lateral = (s / (nStrands - 1)) * 2 - 1;
    const phase = rnd() * TAU;
    const steps = Math.round(H / 7.5);
    for (let i = 1; i <= steps; i += 1) {
      const u = i / steps;
      const x = cxx(u) + lateral * hw(u) * 0.84 + Math.sin(u * 7.5 + phase) * W * 0.26 * (1 - u) * u * 2;
      const y = -H * u;
      const ang = -Math.PI / 2 + lateral * 0.3 + Math.sin(u * 8 + phase) * 0.35;
      const rr = rnd();
      let col;
      if (lateral < -0.45) col = rr < 0.4 ? V.olive : (rr < 0.68 ? V.greenLight : V.greenMid);
      else if (lateral < 0) col = rr < 0.38 ? V.greenMid : (rr < 0.68 ? V.green : V.greenDeep);
      else if (lateral < 0.5) col = rr < 0.45 ? V.green : (rr < 0.8 ? V.greenDeep : V.greenMid);
      else col = rr < 0.45 ? '#102c25' : (rr < 0.75 ? V.greenDark : '#091b18');
      addDab(map, x, y, ang + jitter(rnd, 0.22), 15 + rnd() * 11, wq(4.5 + rnd() * 3.5), col, jitter(rnd, 3));
    }
  }
  // 顶部升腾的焰舌
  for (let k = 0; k < 9; k += 1) {
    addDab(map, cxx(1) + jitter(rnd, W * 0.22), -H + jitter(rnd, 14), -Math.PI / 2 + jitter(rnd, 0.34), 15 + rnd() * 11, wq(4 + rnd() * 1.5), rnd() < 0.5 ? V.greenLight : V.olive, jitter(rnd, 2));
  }
  return { outline, dabs: bakeDabList(map), H, W };
}

const CYPRESS = [
  { x: -206, y: 826, s: 1.0, ph: 0.3, ...buildCypress({ H: 560, W: 62, seed: 'vg-cyp-main' }) },
  { x: 1082, y: 822, s: 0.92, ph: 1.7, ...buildCypress({ H: 520, W: 54, seed: 'vg-cyp-right' }) },
  { x: 1168, y: 814, s: 0.62, ph: 2.6, ...buildCypress({ H: 400, W: 44, seed: 'vg-cyp-right2' }) },
  { x: -292, y: 814, s: 0.55, ph: 4.1, ...buildCypress({ H: 380, W: 40, seed: 'vg-cyp-left2' }) },
  { x: 1830, y: 828, s: 0.95, ph: 3.3, ...buildCypress({ H: 540, W: 56, seed: 'vg-cyp-farR' }) },
  { x: -930, y: 828, s: 0.9, ph: 5.2, ...buildCypress({ H: 520, W: 54, seed: 'vg-cyp-farL' }) },
  { x: 1524, y: 818, s: 0.6, ph: 1.1, ...buildCypress({ H: 390, W: 40, seed: 'vg-cyp-midR' }) },
];

function drawCypresses(c, t) {
  for (let i = 0; i < CYPRESS.length; i += 1) {
    const tr = CYPRESS[i];
    const sway = 0.021 * Math.sin(t * 1.05 + tr.ph) + 0.011 * Math.sin(t * 2.3 + tr.ph * 2);
    const shear = 0.034 * Math.sin(t * 0.9 + tr.ph + 0.5) + 0.014 * Math.sin(t * 2.1 + tr.ph);
    c.save();
    c.translate(tr.x, tr.y);
    c.rotate(sway);
    c.transform(1, 0, shear, 1, 0, 0);
    c.scale(tr.s, tr.s);
    c.beginPath(); tracePolyline(c, tr.outline, true); c.fillStyle = '#0c211c'; c.fill();
    c.save(); c.clip(); strokeDabs(c, tr.dabs); c.restore();
    c.beginPath(); tracePolyline(c, tr.outline, true); c.strokeStyle = V.outline; c.lineWidth = 3.4; c.lineJoin = 'round'; c.setLineDash([16, 5]); c.stroke();
    c.restore();
  }
}

// ---------------------------------------------------------------------------
// 远景动态层：星空底图 → 旋转星环 → 旋转主漩涡 → 山峦村庄
// ---------------------------------------------------------------------------

function drawFar(c, t, wheelAngle) {
  const sky = getSkyCache();
  if (sky) c.drawImage(sky, X0, 0);
  else { paintSkyBase(c); strokeDabs(c, SKY_FLOW); }
  // 主漩涡背后的暖光晕（辉光很轻，不喧宾夺主）
  const main = SWIRL_SPECS[0];
  const glow = c.createRadialGradient(main.x, main.y, main.R * 0.15, main.x, main.y, main.R * 1.45);
  glow.addColorStop(0, 'rgba(255,225,115,0.24)'); glow.addColorStop(0.45, 'rgba(110,166,223,0.1)'); glow.addColorStop(1, 'rgba(110,166,223,0)');
  c.fillStyle = glow; c.beginPath(); c.arc(main.x, main.y, main.R * 1.45, 0, TAU); c.fill();
  // 星环 / 月晕：与车轮同一个 wheelAngle、同一个方向（1:1）
  for (let i = 0; i < STARS.length; i += 1) {
    const st = STARS[i];
    c.save(); c.translate(st.x, st.y); c.rotate(wheelAngle);
    if (st.crescent) {
      c.beginPath(); tracePolyline(c, st.crescent, true); c.fillStyle = V.yellow; c.fill();
      c.strokeStyle = V.yellowPale; c.lineWidth = 2.2; c.stroke();
    }
    strokeDabs(c, st.list);
    c.restore();
  }
  // 主漩涡与伴生漩涡：同一 wheelAngle 刚性旋转
  for (let i = 0; i < SWIRLS.length; i += 1) {
    const sw = SWIRLS[i];
    c.save(); c.translate(sw.x, sw.y); c.rotate(wheelAngle);
    strokeDabs(c, sw.dabs);
    c.restore();
  }
  // 山峦、教堂与村庄（静态烘焙）
  const land = getLandCache();
  if (land) c.drawImage(land, X0, LAND_Y0);
  else { paintMountains(c); paintVillage(c); }
}

// ---------------------------------------------------------------------------
// 屏幕固定层：题卡 / 小跋 / 画布暗角
// ---------------------------------------------------------------------------

function drawTitle(c, local) {
  const aIn = smoothstep(0.02, 0.42, local);
  const aOut = 1 - smoothstep(5.58, 5.94, local);
  const alpha = clamp(aIn * aOut, 0, 1);
  if (alpha <= 0.004) return;
  c.save(); c.globalAlpha = alpha;
  // 安全区题卡：笔触框与字都在 x∈[354,647]，local 0.5–5.5 完整可读、不被画框滑窗裁切
  const px = 370; const py = 24; const pw = 260; const ph = 160;
  c.fillStyle = 'rgba(8,21,50,0.965)'; c.beginPath(); traceRoundedRect(c, px, py, pw, ph, 20); c.fill();
  // 厚涂黄蓝笔触框
  const m = createDabMap(); const rnd = seededRandom('vg-title-border');
  const edge = (x1, y1, x2, y2) => {
    const len = Math.hypot(x2 - x1, y2 - y1); const n = Math.max(2, Math.ceil(len / 14)); const ang = Math.atan2(y2 - y1, x2 - x1);
    for (let i = 0; i < n; i += 1) {
      const u = (i + 0.5) / n; const x = lerp(x1, x2, u); const y = lerp(y1, y2, u);
      addDab(m, x + jitter(rnd, 1.3), y + jitter(rnd, 1.6), ang + jitter(rnd, 0.13), 15 + jitter(rnd, 3), i % 4 === 0 ? 6.5 : 5, i % 7 === 3 ? V.lightBlue : (i % 5 === 0 ? V.orange : (i % 3 === 0 ? V.yellowLight : V.yellow)), jitter(rnd, 1.8));
    }
  };
  edge(px + 24, py, px + pw - 24, py); edge(px + pw, py + 24, px + pw, py + ph - 24); edge(px + pw - 24, py + ph, px + 24, py + ph); edge(px, py + ph - 24, px, py + 24);
  strokeDabs(c, m);
  // 角落的小星旋
  const sm = createDabMap();
  for (let i = 0; i < 12; i += 1) { const a = i * 0.56; const rr = 3 + i * 1.05; addDab(sm, px + pw - 24 + Math.cos(a) * rr, py + 23 + Math.sin(a) * rr, a + 1.57, 7.5 + (i % 3) * 1.3, 3.8, i % 2 ? V.yellowLight : V.orange, 1.0); }
  strokeDabs(c, sm);
  // 题字
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.font = '600 13px ' + FONT_ZH_SERIF; c.fillStyle = V.yellowPale;
  try { c.letterSpacing = '1.2px'; } catch (e) { /* 旧浏览器忽略 */ }
  c.fillText('后印象派 · 圣雷米', px + 16, py + 22);
  try { c.letterSpacing = '0px'; } catch (e) { /* 旧浏览器忽略 */ }
  c.font = '700 35px ' + FONT_ZH_SERIF;
  c.fillStyle = 'rgba(6,15,36,0.9)'; c.fillText('梵高《星月夜》', px + 5.4, py + 60.4);
  c.fillStyle = V.yellowLight; c.fillText('梵高《星月夜》', px + 3, py + 58);
  c.font = 'italic 600 22px ' + FONT_EN_SERIF; c.fillStyle = V.ivory;
  c.fillText('Van Gogh:', px + 8, py + 82);
  c.fillText('The Starry Night', px + 8, py + 103);
  c.font = '700 20px ' + FONT_EN_SANS; c.fillStyle = V.yellowLight; c.fillText('1889', px + 8, py + 127);
  c.font = '600 13px ' + FONT_ZH_SERIF; c.fillStyle = V.yellowPale; c.fillText('· 圣雷米 · 布面油彩', px + 60, py + 126);
  c.restore();
}

function drawAside(c, local) {
  const aIn = smoothstep(0.7, 1.15, local);
  const aOut = 1 - smoothstep(3.72, 4.05, local);
  const alpha = clamp(aIn * aOut, 0, 1);
  if (alpha <= 0.004) return;
  c.save(); c.globalAlpha = alpha;
  const px = 368; const py = 884; const pw = 264; const ph = 78;
  c.fillStyle = 'rgba(8,21,50,0.955)'; c.beginPath(); traceRoundedRect(c, px, py, pw, ph, 16); c.fill();
  const m = createDabMap(); const rnd = seededRandom('vg-aside-border');
  const edge = (x1, y1, x2, y2) => {
    const len = Math.hypot(x2 - x1, y2 - y1); const n = Math.max(2, Math.ceil(len / 14)); const ang = Math.atan2(y2 - y1, x2 - x1);
    for (let i = 0; i < n; i += 1) {
      const u = (i + 0.5) / n; addDab(m, lerp(x1, x2, u) + jitter(rnd, 1.1), lerp(y1, y2, u) + jitter(rnd, 1.4), ang + jitter(rnd, 0.13), 13 + jitter(rnd, 2.5), i % 4 === 0 ? 5.5 : 4.5, i % 5 === 0 ? V.lightBlue : (i % 4 === 0 ? V.orange : V.yellow), jitter(rnd, 1.6));
    }
  };
  edge(px + 16, py, px + pw - 16, py); edge(px + pw, py + 16, px + pw, py + ph - 16); edge(px + pw - 16, py + ph, px + 16, py + ph); edge(px, py + ph - 16, px, py + 16);
  strokeDabs(c, m);
  c.textAlign = 'left'; c.textBaseline = 'middle';
  c.font = '700 20px ' + FONT_ZH_SERIF; c.fillStyle = V.yellowLight; c.fillText('星空与车轮，同频同向。', px + 13, py + 29);
  c.font = '600 12.5px ' + FONT_ZH_SERIF; c.fillStyle = V.ivory; c.fillText('同一角速度 ω · 1 : 1（wheelAngle）', px + 13, py + 55);
  c.restore();
}

function drawScreenAtmosphere(c, local) {
  c.save();
  const g = c.createRadialGradient(500, 470, 360, 500, 470, 1150);
  g.addColorStop(0, 'rgba(4,10,28,0)'); g.addColorStop(0.7, 'rgba(4,10,28,0.16)'); g.addColorStop(1, 'rgba(3,8,22,0.52)');
  c.fillStyle = g; c.fillRect(VIEW.left, 0, VIEW.width, 1000);
  c.restore();
}

// ---------------------------------------------------------------------------
// 入口
// ---------------------------------------------------------------------------

/** 纯函数：把版块 12 画满可视逻辑画幅（舞台已 translate(dx)，pose 已 shift -dx）。 */
export function renderAt(ctx, env) {
  if (!ctx || !env || !env.pose) return;
  const pose = env.pose;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const t = Number.isFinite(env.t) ? env.t : START + local;
  const dx = Number.isFinite(env.dx) ? env.dx : 296.296667 * (3 - local);
  const wheelAngle = Number.isFinite(pose.wheelAngle) ? pose.wheelAngle : 0;
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 远景视差 0.42×：天空、旋转星环与漩涡、山峦村庄
  withParallax(ctx, { dx }, PARALLAX, (c) => { drawFar(c, t, wheelAngle); });
  // 世界 1.0×：蓝黄乡间小路、摇曳的火焰柏树
  const road = getRoadCache();
  if (road) ctx.drawImage(road, X0, ROAD_Y0);
  else drawRoadFallback(ctx);
  drawCypresses(ctx, t);
  // 主角：直接使用 env.pose（已平移 -dx），在当前世界 ctx 中即居中
  drawVangoghHero(ctx, pose, local, t);
  ctx.restore();
  // 屏幕固定层：画布暗角 / 后印象派题卡 / 小跋
  withScreenSpace(ctx, { dx }, (c) => {
    drawScreenAtmosphere(c, local);
    drawTitle(c, local);
    drawAside(c, local);
  });
}

function drawRoadFallback(c) {
  const g = c.createLinearGradient(0, ROAD_Y0, 0, ROAD_Y0 + ROAD_H);
  g.addColorStop(0, '#1a3059'); g.addColorStop(1, '#0c1a38');
  c.fillStyle = g; c.fillRect(X0, ROAD_Y0, WW, ROAD_H);
}

// 预热静态离屏画布（只在浏览器有 document 时执行；不依赖时间，也不改变渲染结果）
if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
  getSkyCache(); getLandCache(); getRoadCache();
}
