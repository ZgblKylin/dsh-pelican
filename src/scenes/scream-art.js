/**
 * 版块 13 私有美术模块：蒙克《呐喊》式表现主义世界的静态烘焙与题卡。
 * 天空长弧条带、深暗峡湾、斜向木桥与扇形桥板全部原创，只由固定种子决定；
 * 任何顶层缓存都不含时间状态，画面为 local 与共享 pose 的纯函数。
 */

import { TAU, clamp, lerp, smoothstep, seededRandom, drawGrain, withParallax } from '../kit/index.js';

export const SC = Object.freeze({
  ink: '#13202d', inkDeep: '#0b1622', navy: '#162838', navyMid: '#223b4c', teal: '#31545c',
  wine: '#4b1118', maroon: '#70181a', blood: '#a5211c', red: '#c82d1d', vermilion: '#df4d22',
  orange: '#ed7626', amber: '#f39a2d', sulfur: '#f4c54a', pale: '#f8e18c', cream: '#fcefc4',
  brownDark: '#2a1710', brown: '#4d2918', wood: '#7a4522', ochre: '#a9652f', sand: '#c58d4c',
  skin: '#e6d59c', skinShadow: '#b29b63', coat: '#1a2c3d', coatMid: '#274155', coatLight: '#3f5e70',
});

export const X0 = -1400;
export const X1 = 2400;
const SCALE = 1.08;
const SKY_B = 24;

// ---------------------------------------------------------------------------
// 离屏烘焙（仅依赖 document 是否可用 + 固定种子；首次渲染时生成，之后复用）
// ---------------------------------------------------------------------------

function makeBake(x0, y0, w, h, draw) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * SCALE);
  cv.height = Math.ceil(h * SCALE);
  const c = cv.getContext('2d');
  if (!c) return null;
  c.save();
  c.scale(cv.width / w, cv.height / h);
  c.translate(-x0, -y0);
  draw(c);
  c.restore();
  return { canvas: cv, x: x0, y: y0, w, h };
}

function paintBake(ctx, bake) {
  if (!bake) return false;
  ctx.drawImage(bake.canvas, bake.x, bake.y, bake.w, bake.h);
  return true;
}

// ---------------------------------------------------------------------------
// 小工具：沿中心线采样、变宽飘带、螺旋
// ---------------------------------------------------------------------------

function ribbon(c, pts, widthAt, color, alpha = 1) {
  const n = pts.length;
  if (n < 2) return;
  const left = []; const right = [];
  for (let i = 0; i < n; i += 1) {
    const a = pts[Math.max(0, i - 1)]; const b = pts[Math.min(n - 1, i + 1)];
    let tx = b.x - a.x; let ty = b.y - a.y; const l = Math.hypot(tx, ty) || 1;
    tx /= l; ty /= l;
    const w = Math.max(0, widthAt(i / (n - 1))) * 0.5;
    left.push({ x: pts[i].x - ty * w, y: pts[i].y + tx * w });
    right.push({ x: pts[i].x + ty * w, y: pts[i].y - tx * w });
  }
  c.save();
  c.globalAlpha = alpha;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(left[0].x, left[0].y);
  for (let i = 1; i < n; i += 1) c.lineTo(left[i].x, left[i].y);
  for (let i = n - 1; i >= 0; i -= 1) c.lineTo(right[i].x, right[i].y);
  c.closePath();
  c.fill();
  c.restore();
}

function taper(u) { return Math.pow(Math.max(0, Math.sin(Math.PI * clamp(u, 0, 1))), 0.55); }

function spiralPts(cx, cy, r0, r1, turns, start, n = 42) {
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const u = i / (n - 1);
    const th = start + turns * TAU * u;
    const r = lerp(r0, r1, Math.pow(u, 0.85));
    pts.push({ x: cx + Math.cos(th) * r, y: cy + Math.sin(th) * r * 0.84 });
  }
  return pts;
}

// ---------------------------------------------------------------------------
// 天空：24 条翻卷的色带 + 长弧厚涂笔触 + 漩涡
// ---------------------------------------------------------------------------

function skyBoundary(x, b) {
  const f = b / SKY_B;
  const y0 = -250 + f * 1070;
  const tilt = -0.118 * (x - 500) * (0.5 + 0.5 * f);
  const a = 32 + 18 * f;
  const wave = a * Math.sin(x * 0.0054 + f * 7.1 + 0.4) + (15 + 8 * f) * Math.sin(x * 0.0118 - f * 4.3 + 1.9) + 6.5 * Math.sin(x * 0.022 + f * 9.0);
  return y0 + tilt + wave;
}

const SKY_PAL = [
  ['#3e1018', '#55141a', '#6f171a', '#86201c', '#1a2939', '#7c1a1c'],
  ['#6b171a', '#8a1e1b', '#a5241c', '#bd2f1f', '#52121a', '#1c2c3e'],
  ['#96201b', '#b12a1d', '#c73520', '#d94822', '#7b1a1b', '#e05b24'],
  ['#c2331f', '#d34321', '#e05a24', '#ea6d27', '#a6281c', '#f08a2c'],
  ['#dd5422', '#e96e27', '#f08a2c', '#f3a235', '#c6421e', '#f7bb43'],
  ['#ef8c2c', '#f3a537', '#f5bb45', '#f7d064', '#e27327', '#fae08c'],
  ['#f4ba47', '#f6ce62', '#f8db7e', '#f9e69b', '#f2a43a', '#f1b33e'],
];

function skyPalette(f) {
  return SKY_PAL[Math.max(0, Math.min(SKY_PAL.length - 1, Math.floor(f * SKY_PAL.length)))];
}

function buildSky() {
  return makeBake(X0, -230, X1 - X0, 1040, (c) => {
    const rnd = seededRandom('scream-sky-1893');
    c.fillStyle = '#a6261b';
    c.fillRect(X0, -230, X1 - X0, 1040);
    // 1) 波浪色带：每条带沿 x 用平滑渐变过渡色，避免块状拼贴
    for (let b = 0; b < SKY_B; b += 1) {
      const f = (b + 0.5) / SKY_B;
      const pal = skyPalette(f);
      const grad = c.createLinearGradient(X0, 0, X1, 0);
      const stops = 22;
      for (let sI = 0; sI <= stops; sI += 1) {
        const u = sI / stops;
        const drift = 0.5 + 0.5 * Math.sin(sI * 0.82 + b * 1.71 + 0.4) * Math.cos(sI * 0.31 - b * 0.57);
        const pick = Math.min(pal.length - 1, Math.floor(drift * pal.length * 0.72 + rnd() * pal.length * 0.28));
        grad.addColorStop(u, pal[pick]);
      }
      c.beginPath();
      const steps = 72;
      for (let i = 0; i <= steps; i += 1) { const xx = X0 + ((X1 - X0) * i) / steps; const yy = skyBoundary(xx, b) - 1.4; if (i === 0) c.moveTo(xx, yy); else c.lineTo(xx, yy); }
      for (let i = steps; i >= 0; i -= 1) { const xx = X0 + ((X1 - X0) * i) / steps; const yy = skyBoundary(xx, b + 1) + 1.4; c.lineTo(xx, yy); }
      c.closePath(); c.fillStyle = grad; c.fill();
    }
    // 1b) 沿色带边界的细长流线，强化翻卷的方向感
    for (let b = 1; b < SKY_B; b += 1) {
      if (b % 2 === 0 && rnd() < 0.35) continue;
      const pts = [];
      for (let x = X0; x <= X1; x += 70) pts.push({ x, y: skyBoundary(x, b) + Math.sin(x * 0.013 + b) * 4 });
      const dark = rnd() < 0.5;
      ribbon(c, pts, (u) => (3.2 + 4.8 * (0.5 + 0.5 * Math.sin(u * 33 + b * 1.7))) * Math.min(1, Math.min(u, 1 - u) * 40), dark ? '#52121a' : '#f8d472', dark ? 0.34 : 0.3);
    }
    // 2) 顺流的厚涂长弧笔触（亮部 / 暗部）
    const lights = ['#fbe49a', '#f8d778', '#f6b344', '#ef8c2c', '#e86325', '#d44121', '#f9cf64'];
    const darks = ['#561318', '#74181a', '#8f1e19', '#3a111c', '#182636', '#c2311e', '#2b1520'];
    for (let i = 0; i < 460; i += 1) {
      const f = rnd(); const bb = f * SKY_B;
      const x0 = X0 + rnd() * (X1 - X0 - 300);
      const len = 80 + rnd() * 290;
      const n = 7 + Math.floor(rnd() * 8);
      const pts = [];
      const off = (rnd() - 0.5) * 22;
      const lift = (rnd() - 0.5) * 13;
      for (let k = 0; k < n; k += 1) {
        const u = k / (n - 1); const xx = x0 + len * u;
        const mid = (skyBoundary(xx, bb) + skyBoundary(xx, bb + 1)) * 0.5 + off + lift * Math.sin(u * Math.PI);
        pts.push({ x: xx, y: mid });
      }
      const w = 4 + rnd() * 15;
      const bright = rnd() < (f < 0.2 ? 0.34 : 0.56);
      let col = bright ? lights[Math.floor(rnd() * lights.length)] : darks[Math.floor(rnd() * darks.length)];
      if (f > 0.72 && rnd() < 0.35) col = bright ? '#fff0b4' : '#e36926';
      ribbon(c, pts, (u) => w * taper(u), col, bright ? 0.42 + rnd() * 0.3 : 0.3 + rnd() * 0.26);
    }
    // 3) 大漩涡：深蓝黑与金橙互相扭结
    const swirls = [
      { cx: -52, cy: 208, r0: 12, r1: 142, turns: 1.3, w: 25, col: '#17293a', hi: '#ef8b2c', a: 0.92, start: 0.7 },
      { cx: -30, cy: 196, r0: 8, r1: 106, turns: 1.15, w: 11, col: '#f0a132', hi: null, a: 0.9, start: 1.2 },
      { cx: 1042, cy: 242, r0: 10, r1: 128, turns: 1.42, w: 22, col: '#16334a', hi: '#f6c958', a: 0.82, start: 2.1 },
      { cx: 1042, cy: 242, r0: 8, r1: 98, turns: 1.24, w: 12, col: '#f3b13a', hi: null, a: 0.9, start: 3.3 },
      { cx: 292, cy: 462, r0: 6, r1: 76, turns: 1.1, w: 14, col: '#c02e1d', hi: null, a: 0.8, start: 0.2 },
      { cx: 1280, cy: 122, r0: 8, r1: 76, turns: 1.2, w: 13, col: '#30232b', hi: null, a: 0.72, start: 1.7 },
      { cx: -720, cy: 300, r0: 10, r1: 120, turns: 1.25, w: 20, col: '#f0a332', hi: null, a: 0.65, start: 0.9 },
      { cx: 1720, cy: 250, r0: 10, r1: 120, turns: 1.25, w: 20, col: '#172b3c', hi: null, a: 0.6, start: 2.4 },
    ];
    for (const s of swirls) {
      const pts = spiralPts(s.cx, s.cy, s.r0, s.r1, s.turns, s.start);
      ribbon(c, pts, (u) => s.w * Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.42), s.col, s.a);
      if (s.hi) {
        const pts2 = spiralPts(s.cx, s.cy, s.r0 * 0.7, s.r1 * 0.94, s.turns * 0.92, s.start + 0.33, 36);
        ribbon(c, pts2, (u) => s.w * 0.34 * Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.5), s.hi, 0.86);
      }
    }
    // 4) 压在下缘的暗色/亮色大扫笔，把天空推向峡湾地平线
    for (let i = 0; i < 46; i += 1) {
      const x0 = X0 + rnd() * (X1 - X0 - 260); const len = 120 + rnd() * 260;
      const y = 430 + rnd() * 190 + (500 - x0) * 0.02;
      const pts = []; for (let k = 0; k < 9; k += 1) { const u = k / 8; pts.push({ x: x0 + len * u, y: y + 14 * Math.sin(u * 4 + i) }); }
      ribbon(c, pts, (u) => (8 + rnd() * 14) * taper(u), i % 3 === 0 ? '#f9df8c' : (i % 3 === 1 ? '#ec8a2b' : '#8e1d19'), 0.3 + rnd() * 0.24);
    }
    drawGrain(c, { x: X0, y: -230, width: X1 - X0, height: 1040 }, { seed: 1313, alpha: 0.16, size: 200, dark: 0.34, light: 0.28 });
  });
}

// ---------------------------------------------------------------------------
// 远景（视差 0.42）：深暗峡湾、群山、帆船倒影
// ---------------------------------------------------------------------------

function horizonY(x) { return 556 + 9 * Math.sin(x * 0.0032 + 0.4) + 4.5 * Math.sin(x * 0.0081 + 1.7); }
const FAR_Y0 = 420; const FAR_H = 620;

function buildFar() {
  return makeBake(X0, FAR_Y0, X1 - X0, FAR_H, (c) => {
    const rnd = seededRandom('scream-fjord-1893');
    // 远山（淡蓝灰紫）
    c.beginPath();
    c.moveTo(X0, 900);
    for (let x = X0; x <= X1; x += 26) {
      const h = 34 + 42 * Math.exp(-Math.pow((x + 180) / 250, 2)) + 58 * Math.exp(-Math.pow((x - 850) / 310, 2)) + 26 * Math.exp(-Math.pow((x - 1950) / 260, 2)) + 8 * Math.sin(x * 0.021);
      c.lineTo(x, horizonY(x) - h);
    }
    c.lineTo(X1, 900); c.closePath(); c.fillStyle = '#2a4354'; c.fill();
    // 山脊亮边
    c.beginPath();
    for (let x = X0; x <= X1; x += 26) {
      const h = 34 + 42 * Math.exp(-Math.pow((x + 180) / 250, 2)) + 58 * Math.exp(-Math.pow((x - 850) / 310, 2)) + 26 * Math.exp(-Math.pow((x - 1950) / 260, 2)) + 8 * Math.sin(x * 0.021);
      const y = horizonY(x) - h; if (x === X0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.strokeStyle = '#4d6b73'; c.lineWidth = 4; c.lineJoin = 'round'; c.stroke();
    // 近一些的暗色山脊
    c.beginPath(); c.moveTo(X0, 900);
    for (let x = X0; x <= X1; x += 24) {
      const h = 14 + 22 * Math.exp(-Math.pow((x - 40) / 300, 2)) + 28 * Math.exp(-Math.pow((x - 1260) / 280, 2)) + 18 * Math.exp(-Math.pow((x + 820) / 230, 2)) + 5 * Math.sin(x * 0.028 + 1);
      c.lineTo(x, horizonY(x) + 6 - h);
    }
    c.lineTo(X1, 900); c.closePath(); c.fillStyle = '#152b39'; c.fill();
    // 水面
    const wg = c.createLinearGradient(0, 548, 0, 900);
    wg.addColorStop(0, '#3c5b5f'); wg.addColorStop(0.18, '#22444c'); wg.addColorStop(0.5, '#132e3b'); wg.addColorStop(1, '#08141f');
    c.beginPath(); c.moveTo(X0, 900);
    for (let x = X0; x <= X1; x += 30) c.lineTo(x, horizonY(x) + 3);
    c.lineTo(X1, 900); c.closePath(); c.fillStyle = wg; c.fill();
    // 水面长条笔触
    const waterCols = ['#0c1e2b', '#173441', '#234c57', '#2f6065', '#0a1824', '#3e6f70', '#1b3d4a'];
    for (let i = 0; i < 150; i += 1) {
      const x0 = X0 + rnd() * (X1 - X0 - 200); const len = 70 + rnd() * 280;
      const yy = 570 + Math.pow(rnd(), 1.25) * 280;
      const pts = []; const n = 8; for (let k = 0; k < n; k += 1) { const u = k / (n - 1); pts.push({ x: x0 + len * u, y: yy + 7 * Math.sin(u * 5 + i * 0.9) - u * 3 }); }
      const bright = rnd() < 0.28;
      ribbon(c, pts, (u) => (4 + rnd() * 10) * taper(u), bright ? (rnd() < 0.45 ? '#e8a63e' : '#7da49a') : waterCols[Math.floor(rnd() * waterCols.length)], bright ? 0.34 + rnd() * 0.24 : 0.48 + rnd() * 0.3);
    }
    // 几笔金橙倒影（左半水面）
    for (let i = 0; i < 26; i += 1) {
      const x = -760 + rnd() * 1100; const y = 570 + rnd() * 90 + Math.max(0, (500 - x) * 0.04);
      const len = 26 + rnd() * 70;
      c.save(); c.strokeStyle = rnd() < 0.5 ? '#f0a53a' : '#f6cf6a'; c.globalAlpha = 0.26 + rnd() * 0.32; c.lineWidth = 3 + rnd() * 6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + len * 0.5, y - 4 + rnd() * 8, x + len, y + 1); c.stroke(); c.restore();
    }
    // 峡湾里两艘小帆船
    for (const boat of [{ x: -168, s: 1.0, y: 566 }, { x: 148, s: 0.72, y: 559 }, { x: 1352, s: 0.55, y: 552 }]) {
      const bx = boat.x; const by = horizonY(bx) + (boat.y - 560); const s = boat.s;
      c.save(); c.translate(bx, by); c.scale(s, s);
      c.fillStyle = '#16202b'; c.beginPath(); c.moveTo(-28, 4); c.quadraticCurveTo(0, 15, 30, 2); c.lineTo(22, 10); c.quadraticCurveTo(0, 20, -22, 11); c.closePath(); c.fill();
      c.strokeStyle = '#16202b'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(2, 4); c.lineTo(2, -42); c.stroke();
      c.fillStyle = '#eedc9d'; c.beginPath(); c.moveTo(5, -40); c.quadraticCurveTo(25, -26, 30, -4); c.lineTo(5, -2); c.closePath(); c.fill();
      c.fillStyle = '#d96927'; c.beginPath(); c.moveTo(0, -34); c.lineTo(-16, -6); c.lineTo(0, -3); c.closePath(); c.fill();
      c.restore();
    }
    drawGrain(c, { x: X0, y: FAR_Y0, width: X1 - X0, height: FAR_H }, { seed: 1414, alpha: 0.14, size: 180, dark: 0.3, light: 0.24 });
  });
}

// ---------------------------------------------------------------------------
// 中景世界 1.0×：斜向木桥栏杆 + 扇形桥板（含透视木板）
// ---------------------------------------------------------------------------

export const VP = Object.freeze({ x: 1470, y: 590 });
export function bridgeBaseY(x) { return 590 + 0.12373 * (1470 - x); }
export function bridgeTopY(x) { return 660 - 0.1125 * (x + 389); }
const BRIDGE_Y0 = 310; const BRIDGE_H = 810;

function buildBridge() {
  return makeBake(X0, BRIDGE_Y0, X1 - X0, BRIDGE_H, (c) => {
    const rnd = seededRandom('scream-bridge-1893');
    // ---- 桥板扇形面（从 VP 辐射到画面底部）
    c.save();
    c.beginPath();
    c.moveTo(X0, bridgeBaseY(X0));
    for (let x = X0; x <= X1; x += 60) c.lineTo(x, bridgeBaseY(x));
    c.lineTo(X1, bridgeBaseY(X1)); c.lineTo(X1, BRIDGE_Y0 + BRIDGE_H); c.lineTo(X0, BRIDGE_Y0 + BRIDGE_H); c.closePath(); c.clip();
    const dg = c.createLinearGradient(0, 600, 0, 1120);
    dg.addColorStop(0, '#6f3d1e'); dg.addColorStop(0.35, '#965628'); dg.addColorStop(0.72, '#a4632e'); dg.addColorStop(1, '#7e4521');
    c.fillStyle = dg; c.fillRect(X0, 320, X1 - X0, 800);
    const yBottom = 1170;
    const seams = []; let sx = X0 - 10;
    while (sx < X1 + 90) { seams.push(sx); sx += 40 + rnd() * 66; }
    const dcols = ['#7c4321', '#935428', '#a6632f', '#b5743a', '#884a23', '#6e3a1c', '#9b592b', '#c08949', '#d09a57', '#7e4522', '#a96832'];
    for (let i = 0; i < seams.length - 1; i += 1) {
      const col = dcols[Math.floor(rnd() * dcols.length)];
      c.beginPath(); c.moveTo(VP.x, VP.y); c.lineTo(seams[i], yBottom); c.lineTo(seams[i + 1], yBottom); c.closePath();
      c.fillStyle = col; c.globalAlpha = 0.5 + rnd() * 0.32; c.fill(); c.globalAlpha = 1;
    }
    // 木板纵向长笔触（明暗流纹）
    for (let i = 0; i < 170; i += 1) {
      const bi = 1 + Math.floor(rnd() * (seams.length - 2));
      const xa = seams[bi] + (seams[bi + 1] - seams[bi]) * (0.15 + rnd() * 0.6);
      const t0 = 0.3 + rnd() * 0.42; const t1 = Math.min(1.02, t0 + 0.12 + rnd() * 0.3);
      const pts = []; for (let k = 0; k < 6; k += 1) { const u = lerp(t0, t1, k / 5); pts.push({ x: lerp(VP.x, xa, u) + (rnd() - 0.5) * 5, y: lerp(VP.y, yBottom, u) }); }
      const light = rnd() < 0.48;
      ribbon(c, pts, (u) => (3 + rnd() * 8) * taper(u), light ? (rnd() < 0.4 ? '#eac080' : '#d09856') : (rnd() < 0.5 ? '#2f1910' : '#4b2814'), light ? 0.22 + rnd() * 0.3 : 0.24 + rnd() * 0.3);
    }
    // 板缝：深墨褐粗线 + 赭金侧光
    for (let i = 0; i < seams.length; i += 1) {
      const xb = seams[i];
      const pts = []; for (let k = 0; k < 14; k += 1) { const u = 0.04 + 0.99 * (k / 13); pts.push({ x: lerp(VP.x, xb, u) + Math.sin(k * 1.2 + i) * 2.8, y: lerp(VP.y, yBottom, u) }); }
      ribbon(c, pts, (u) => 7 + 8 * u, '#2a1710', 0.9);
      const pts2 = pts.map((p) => ({ x: p.x + 7 + 5 * (p.y - 590) / 500, y: p.y }));
      ribbon(c, pts2, (u) => 2.5 + 2.4 * u, '#e3ae6b', 0.28);
    }
    // 横向/斜向大笔触（粉彩擦痕）
    for (let i = 0; i < 42; i += 1) {
      const y = 690 + rnd() * 340; const x0 = X0 + rnd() * (X1 - X0 - 300); const len = 120 + rnd() * 260;
      const pts = []; for (let k = 0; k < 8; k += 1) { const u = k / 7; pts.push({ x: x0 + len * u, y: y + (x0 + len * u - 500) * 0.035 + 10 * Math.sin(u * 5 + i) }); }
      const light = i % 2 === 0;
      ribbon(c, pts, (u) => (5 + rnd() * 10) * taper(u), light ? '#f0c985' : '#3a1e12', light ? 0.16 + rnd() * 0.16 : 0.2 + rnd() * 0.14);
    }
    // 贴着栏杆底的一带暗影
    {
      const pts = []; for (let x = X0; x <= X1; x += 50) pts.push({ x, y: bridgeBaseY(x) + 16 });
      ribbon(c, pts, () => 30, '#2b160f', 0.5);
      const pts2 = []; for (let x = X0; x <= X1; x += 50) pts2.push({ x, y: bridgeBaseY(x) + 80 });
      ribbon(c, pts2, () => 30, '#d39a58', 0.2);
    }
    c.restore();
    // ---- 栏杆：立柱
    for (let k = -4; k < 34; k += 1) {
      const xk = -389 + 24 + k * 112 + (rnd() - 0.5) * 18;
      if (xk > 2450) break;
      const yb = bridgeBaseY(xk) + 14; const yt = bridgeTopY(xk) - 10;
      const pts = []; for (let j = 0; j <= 8; j += 1) { const u = j / 8; pts.push({ x: xk + Math.sin(u * 3.1 + k * 0.7) * 2.8 + u * 2, y: lerp(yt, yb, u) }); }
      ribbon(c, pts, (u) => 19 - 4 * Math.abs(u - 0.5), '#2a1710', 0.96);
      ribbon(c, pts.map((p) => ({ x: p.x - 1.5, y: p.y })), (u) => 11 - 3 * Math.abs(u - 0.5), k % 3 === 0 ? '#7c4825' : '#63361d', 0.96);
      ribbon(c, pts.map((p) => ({ x: p.x - 4, y: p.y })), (u) => 3.2 * taper(u), '#d39a5b', 0.55);
      // 柱头小帽
      c.save(); c.fillStyle = '#2a1710'; c.beginPath(); c.arc(pts[0].x, pts[0].y - 3, 11, 0, TAU); c.fill(); c.fillStyle = '#f0a43a'; c.beginPath(); c.arc(pts[0].x - 1, pts[0].y - 4, 6.5, 0, TAU); c.fill(); c.restore();
    }
    // ---- 栏杆：斜向扶手（主扶手 + 中横档 + 底枕木）
    const railStops = []; for (let x = X0; x <= X1; x += 55) railStops.push(x);
    // 中横档
    {
      const pts = railStops.map((x) => ({ x, y: lerp(bridgeTopY(x), bridgeBaseY(x), 0.46) + Math.sin(x * 0.011) * 3.5 }));
      ribbon(c, pts, () => 8.5, '#2a1710', 0.86);
      ribbon(c, pts.map((p) => ({ x: p.x, y: p.y - 2 })), () => 3.2, '#a56833', 0.6);
    }
    // 主扶手
    {
      const pts = railStops.map((x) => ({ x, y: bridgeTopY(x) + Math.sin(x * 0.008 + 1.1) * 6 + Math.sin(x * 0.021) * 2.2 }));
      ribbon(c, pts, () => 27, '#2a1710', 0.98);
      ribbon(c, pts.map((p) => ({ x: p.x, y: p.y - 1.5 })), () => 18, '#5f321b', 0.98);
      ribbon(c, pts.map((p) => ({ x: p.x, y: p.y - 7 })), (u) => 5.2 * (0.6 + 0.4 * Math.sin(u * 19) ** 2), '#d5914a', 0.72);
      ribbon(c, pts.map((p) => ({ x: p.x, y: p.y + 6 })), (u) => 4.4 * (0.5 + 0.5 * Math.sin(u * 13 + 2) ** 2), '#ee7c2a', 0.55);
    }
    // 底枕木（桥板远缘）
    {
      const pts = railStops.map((x) => ({ x, y: bridgeBaseY(x) + 2 }));
      ribbon(c, pts, () => 17, '#2a1710', 0.9);
      ribbon(c, pts.map((p) => ({ x: p.x, y: p.y - 2 })), () => 7, '#7a4524', 0.85);
    }
    drawGrain(c, { x: X0, y: BRIDGE_Y0, width: X1 - X0, height: BRIDGE_H }, { seed: 1515, alpha: 0.13, size: 180, dark: 0.3, light: 0.2 });
  });
}

// ---------------------------------------------------------------------------
// 缓存与绘制入口
// ---------------------------------------------------------------------------

let caches = null;
function getCaches() {
  if (!caches) caches = { sky: buildSky(), far: buildFar(), bridge: buildBridge() };
  return caches;
}

/** 世界 1.0× 天空 + 视差 0.42× 峡湾 + 世界 1.0× 桥与桥板。 */
export function drawScreamWorld(ctx, env) {
  const local = Number.isFinite(env.local) ? env.local : 3;
  const dx = Number.isFinite(env.dx) ? env.dx : 0;
  const bakes = getCaches();
  // 兜底底色（无 document 时也保持不透明）
  ctx.fillStyle = '#8f2119'; ctx.fillRect(X0, -200, X1 - X0, 1200);
  if (!paintBake(ctx, bakes.sky)) return;
  // 天空上随 local 缓慢翻卷的亮/暗笔触
  drawSkyBreath(ctx, local);
  // 视差峡湾
  withParallax(ctx, { dx }, 0.42, (c) => { paintBake(c, bakes.far); drawWaterShimmer(c, local); });
  // 世界层桥与桥板
  paintBake(ctx, bakes.bridge);
}

function drawSkyBreath(c, local) {
  c.save();
  const n = 16;
  for (let j = 0; j < n; j += 1) {
    const f = 0.12 + 0.68 * ((j * 0.381 + 0.13) % 1);
    const bb = f * SKY_B;
    const xc = -420 + ((j * 211.7 + 84 * Math.sin(local * 0.7 + j * 0.9) + 3000) % 1800);
    const len = 160 + 120 * Math.abs(Math.sin(j * 1.7));
    const pts = [];
    for (let k = 0; k < 10; k += 1) {
      const u = k / 9; const xx = xc + len * u;
      const breathe = 18 * Math.sin(local * 1.05 + j * 1.13);
      pts.push({ x: xx, y: (skyBoundary(xx, bb) + skyBoundary(xx, bb + 1)) * 0.5 + breathe * Math.sin(u * Math.PI) });
    }
    const w = 13 + 8 * Math.sin(local * 1.3 + j * 0.8);
    const pulse = 0.16 + 0.12 * (0.5 + 0.5 * Math.sin(local * 0.95 + j * 1.7));
    const pal = j % 3 === 0 ? '#ffe69a' : (j % 3 === 1 ? '#f7b343' : '#5b1419');
    ribbon(c, pts, (u) => w * taper(u), pal, pulse);
  }
  c.restore();
}

function drawWaterShimmer(c, local) {
  c.save();
  for (let j = 0; j < 11; j += 1) {
    const x = -820 + j * 172 + 46 * Math.sin(local * 0.8 + j * 1.4);
    const y = horizonY(x) + 16 + (j % 4) * 15 + 3 * Math.sin(local * 1.2 + j);
    const len = 42 + 26 * Math.sin(local * 0.9 + j * 0.7) ** 2;
    const a = 0.22 + 0.2 * (0.5 + 0.5 * Math.sin(local * 1.4 + j * 1.9));
    c.globalAlpha = a; c.strokeStyle = j % 2 ? '#f4c55e' : '#e88f33'; c.lineWidth = 3 + (j % 3) * 1.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + len * 0.5, y - 2 + Math.sin(local + j) * 2, x + len, y); c.stroke();
  }
  c.restore();
}

// ---------------------------------------------------------------------------
// 屏幕固定层：题卡、小跋、暗角与颗粒
// ---------------------------------------------------------------------------

export const FONT_SCREAM_ZH = '"STKaiti","KaiTi","STXingkai","Noto Serif SC",serif';
export const FONT_SCREAM_EN = 'Georgia,"Times New Roman",serif';

function titleAlpha(local) {
  return smoothstep(0.0, 0.42, local) * (1 - smoothstep(5.5, 5.96, local));
}

let screenOverlay = null;
function buildScreenOverlay() {
  return makeBake(-388.89, 0, 1777.78, 1000, (c) => {
    const vg = c.createRadialGradient(500, 470, 330, 500, 470, 1080);
    vg.addColorStop(0, 'rgba(10,8,14,0)'); vg.addColorStop(0.72, 'rgba(10,8,14,0.16)'); vg.addColorStop(1, 'rgba(8,5,10,0.56)');
    c.fillStyle = vg; c.fillRect(-388.89, 0, 1777.78, 1000);
    drawGrain(c, { x: -388.89, y: 0, width: 1777.78, height: 1000 }, { seed: 1317, alpha: 0.09, size: 170, dark: 0.35, light: 0.3 });
  });
}

// ---------------------------------------------------------------------------
// 窄版竖排手绘题卡：整卡严格位于舞台安全交集 x∈[352,648]、y∈[10,238] 内，
// 在 local∈[0.5,5.5] 的入场/退场裁剪中始终完整可读（含小字与手记小跋）。
// ---------------------------------------------------------------------------

let titlePlate = null;
function buildTitlePlate() {
  return makeBake(340, 0, 320, 250, (c) => {
    const rnd = seededRandom('scream-title-plate-v2');
    // 波状撕纸边酒红底板
    const raw = [[363, 22], [500, 18], [636, 22], [639, 82], [636, 152], [638, 222], [500, 232], [363, 229], [358, 156], [360, 82]];
    const pts = [];
    for (let i = 0; i < raw.length; i += 1) {
      const a0 = raw[i]; const b0 = raw[(i + 1) % raw.length];
      for (let k = 0; k < 7; k += 1) { const u = k / 7; pts.push({ x: lerp(a0[0], b0[0], u) + (rnd() - 0.5) * 4.2, y: lerp(a0[1], b0[1], u) + (rnd() - 0.5) * 3.6 }); }
    }
    c.beginPath(); c.moveTo((pts[0].x + pts[pts.length - 1].x) / 2, (pts[0].y + pts[pts.length - 1].y) / 2);
    for (let i = 0; i < pts.length; i += 1) { const p = pts[i]; const q = pts[(i + 1) % pts.length]; c.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2); }
    c.closePath(); c.fillStyle = '#280c12'; c.globalAlpha = 0.93; c.fill(); c.globalAlpha = 1;
    c.strokeStyle = '#f1a233'; c.lineWidth = 2.6; c.lineJoin = 'round'; c.globalAlpha = 0.86; c.stroke(); c.globalAlpha = 1;
    // 左侧一竖笔橙红刷痕
    ribbon(c, [{ x: 365, y: 44 }, { x: 363, y: 100 }, { x: 365, y: 160 }, { x: 363, y: 212 }], (u) => 4.2 * taper(u), '#ef7d27', 0.8);
    // 右上小漩涡
    ribbon(c, spiralPts(598, 68, 2.6, 20, 1.45, 0.3, 28), (u) => 5.4 * taper(u), '#f4c54a', 0.95);
    ribbon(c, spiralPts(598, 68, 1.8, 11.5, 1.25, 2.2, 22), (u) => 2.4, '#ee7b27', 0.9);
    // 第二行与英文之间的硫黄/焦橙横刷
    ribbon(c, [{ x: 372, y: 151 }, { x: 440, y: 148.5 }, { x: 520, y: 152 }, { x: 628, y: 148.5 }], (u) => 6.8 * taper(u), '#f4c64d', 0.95);
    ribbon(c, [{ x: 386, y: 152 }, { x: 470, y: 153 }, { x: 560, y: 151 }, { x: 616, y: 152 }], (u) => 2.8 * taper(u), '#ef7d27', 0.9);
  });
}

/** 屏幕固定层：暗角 + 画布颗粒 + 窄版题卡（含小字与小跋；全部位于安全交集内）。 */
export function drawScreamScreen(ctx, local) {
  const a = titleAlpha(local);
  // 暗角 + 全屏细颗粒（画布/粉彩质感的统一）：烘焙成静态覆盖层，逐帧只需一次 drawImage
  if (!screenOverlay) screenOverlay = buildScreenOverlay();
  paintBake(ctx, screenOverlay);
  if (a <= 0.002) return;
  ctx.save(); ctx.globalAlpha = a;
  if (!titlePlate) titlePlate = buildTitlePlate();
  paintBake(ctx, titlePlate);
  // 小引题（左：画种与地点；右：MUNCH）
  ctx.save();
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.font = '600 13px "Noto Serif SC",Georgia,serif'; ctx.fillStyle = '#f1b551';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '1.4px';
  ctx.fillText('表现主义 · 奥斯陆峡湾', 372, 33);
  ctx.textAlign = 'right'; ctx.font = '700 12px ' + FONT_SCREAM_EN; ctx.fillStyle = '#f1b551';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
  ctx.fillText('MUNCH', 628, 33);
  ctx.restore();
  // 中文主标题：两行大字
  ctx.save();
  ctx.font = '700 56px ' + FONT_SCREAM_ZH; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.translate(370, 82); ctx.rotate(-0.012);
  ctx.fillStyle = '#2c0a0c'; ctx.fillText('蒙克', 2.6, 2.6);
  ctx.fillStyle = '#ffe9a8'; ctx.fillText('蒙克', 0, 0);
  ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.fillText('蒙克', -0.6, -0.6);
  ctx.restore();
  ctx.save();
  ctx.font = '700 56px ' + FONT_SCREAM_ZH; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.translate(370, 136); ctx.rotate(-0.012);
  ctx.fillStyle = '#2c0a0c'; ctx.fillText('《呐喊》', 2.6, 2.6);
  ctx.fillStyle = '#ffe9a8'; ctx.fillText('《呐喊》', 0, 0);
  ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.fillText('《呐喊》', -0.6, -0.6);
  ctx.restore();
  // 英文题名
  ctx.save();
  ctx.font = 'italic 700 24px ' + FONT_SCREAM_EN; ctx.fillStyle = '#ffe7ae'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.fillText('Munch: The Scream', 372, 174);
  ctx.restore();
  // 年代与画种（小字）
  ctx.save();
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.font = '700 16px ' + FONT_SCREAM_EN; ctx.fillStyle = '#f6bf4a'; ctx.fillText('1893', 372, 190);
  const wEra = ctx.measureText('1893').width;
  ctx.font = '600 15px "Noto Serif SC",Georgia,serif'; ctx.fillStyle = '#f4d69b';
  ctx.fillText('· 表现主义 · 粉彩与蛋彩', 372 + wEra + 8, 189);
  ctx.restore();
  // 手记小跋（并入题卡，始终完整）
  ctx.save();
  ctx.font = '600 20px ' + FONT_SCREAM_ZH; ctx.fillStyle = '#ffe19a'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.fillText('原定呐喊者，临时改行。', 372, 211);
  ctx.font = '500 12.5px "Noto Serif SC",Georgia,serif'; ctx.fillStyle = '#f2c373';
  ctx.fillText('——《桥上偶遇鹈鹕者手记》', 374, 228);
  ctx.restore();
  ctx.restore();
}

/** 预热烘焙（可选）：只在浏览器有 document 时执行。 */
export function warmScream() { getCaches(); try { if (!titlePlate) titlePlate = buildTitlePlate(); if (!screenOverlay) screenOverlay = buildScreenOverlay(); } catch { /* noop */ } }

export { ribbon, taper, skyBoundary, horizonY };