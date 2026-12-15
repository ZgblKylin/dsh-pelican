/**
 * 版块 11 · 日本浮世绘 / Ukiyo-e: Tōkaidō Road（1830s，广重东海道风格）
 * 和纸木版套色：靛蓝擦印天空、积雪富士、翻卷海浪、古松、驿站木屋、木刻斜雨与米褐驿路。
 * 时代小梗：骤雨忽至，旅人的斗笠被吹飞、油纸伞被吹翻，戴斗笠的鹈鹕却系紧颏带、半垂眼睑，岿然骑行。
 */

import {
  TAU, clamp, lerp, smoothstep, easeInOutCubic, seededRandom, mod, sampleCatmullRom, leafOutline,
  tracePolyline, traceSmoothClosed, traceSmoothOpen, traceRoundedRect,
  withParallax, withScreenSpace, drawGrain,
  FONT_ZH_SERIF, FONT_EN_SERIF, FONT_EN_SANS,
} from '../kit/index.js';
import { drawUkiyoHero } from './ukiyoe-hero.js';

export const meta = { id: 'ukiyoe', titleZh: '日本浮世绘', titleEn: 'Ukiyo-e: Tōkaidō Road', era: '1830s' };

const START = 65;
const VIEW = { left: -388.89, right: 1388.89, width: 1777.78, height: 1000, centerX: 500, groundY: 842 };
const X0 = -1400; const X1 = 2400; const WW = X1 - X0;
const ROAD_Y = 790;
const PARALLAX = 0.42;
const GAG_DEFAULT = { start: 2.6, peak: 3.0, end: 3.8 };

const P = {
  ink: '#1d1b18', inkSoft: '#4b4033',
  paper: '#f0e4c8', paperLight: '#f7eed9', paperDark: '#d9c39d',
  indigo: '#1e4a6e', indigoDeep: '#143554', indigoMid: '#2e648a', blue: '#4b84a5', blueLight: '#8fbac9',
  cream: '#f4e9cf', creamWarm: '#ead8b3', pink: '#ecd0bb',
  vermilion: '#c8462a', vermilionDeep: '#9a2f1d', seal: '#b8361f',
  yellow: '#e8bf4e', yellowLight: '#f4da8b', ochre: '#c79c45',
  green: '#55794a', greenDeep: '#2c4a39', greenLight: '#8fa65c',
  road: '#c9a97a', roadLight: '#dcc195', roadDark: '#a98457',
  wood: '#7a5638', woodDark: '#4a3220', thatch: '#8c7653', thatchDark: '#5e4c35',
};

// ---------------------------------------------------------------------------
// 时间函数：GAG 窗口内的骤风强度 0..1
// ---------------------------------------------------------------------------

function gustAt(local, gag) {
  const g = gag || GAG_DEFAULT;
  const s = g.start; const p = g.peak; const e = g.end;
  if (local <= s || local >= e) return 0;
  if (local < p) return easeInOutCubic((local - s) / Math.max(1e-4, p - s));
  const hold = p + 0.28;
  if (local <= hold) return 1;
  return 1 - easeInOutCubic((local - hold) / Math.max(1e-4, e - hold));
}

// ---------------------------------------------------------------------------
// 静态确定性数据（只依赖固定种子，与 t 无关）
// ---------------------------------------------------------------------------

let _washiTile = null; let _washiTried = false;
function getWashiTile() {
  if (_washiTried) return _washiTile;
  _washiTried = true;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const size = 512;
  const cv = document.createElement('canvas'); cv.width = size; cv.height = size;
  const c = cv.getContext('2d');
  if (!c) return null;
  const rnd = seededRandom('ukiyoe-washi-tile-512');
  c.lineCap = 'round';
  for (let pass = 0; pass < 2; pass += 1) {
    for (let i = 0; i < 78; i += 1) {
      const x = rnd() * size; const y = rnd() * size;
      const len = 12 + rnd() * 46; const ang = (pass === 0 ? 0.45 : -0.5) + (rnd() - 0.5) * 0.9;
      const bend = (rnd() - 0.5) * 15;
      c.beginPath(); c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 - Math.sin(ang) * bend, y + Math.sin(ang) * len * 0.5 + Math.cos(ang) * bend, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      c.strokeStyle = pass === 0 ? 'rgba(255,249,233,0.46)' : 'rgba(116,86,52,0.17)';
      c.lineWidth = 0.6 + rnd() * 1.0; c.stroke();
    }
  }
  for (let i = 0; i < 170; i += 1) {
    const x = rnd() * size; const y = rnd() * size; const r = 0.5 + rnd() * 1.7;
    c.beginPath(); c.arc(x, y, r, 0, TAU);
    c.fillStyle = rnd() < 0.5 ? 'rgba(255,250,238,0.34)' : 'rgba(96,72,44,0.14)'; c.fill();
  }
  for (let i = 0; i < 12; i += 1) {
    const y0 = rnd() * size; const amp = 2 + rnd() * 4; const ph = rnd() * TAU;
    c.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const yy = y0 + Math.sin(x * 0.024 + ph) * amp;
      if (x === 0) c.moveTo(x, yy); else c.lineTo(x, yy);
    }
    c.strokeStyle = 'rgba(110,80,46,0.07)'; c.lineWidth = 0.8 + rnd() * 1.4; c.stroke();
  }
  _washiTile = cv;
  return cv;
}

const WOODGRAIN = (() => {
  const r = seededRandom('ukiyoe-sky-woodgrain');
  const out = [];
  for (let i = 0; i < 20; i += 1) out.push({ y: 30 + r() * 560, amp: 3 + r() * 8, freq: 0.004 + r() * 0.008, ph: r() * TAU, a: 0.035 + r() * 0.055, lw: 0.8 + r() * 1.4 });
  return out;
})();

const MISTS_BACK = [
  { x: -1330, y: 96, w: 330, h: 24, tone: 0 },
  { x: -760, y: 170, w: 280, h: 22, tone: 1 },
  { x: -240, y: 96, w: 310, h: 25, tone: 2 },
  { x: 190, y: 168, w: 230, h: 20, tone: 0 },
  { x: 560, y: 88, w: 250, h: 24, tone: 1 },
  { x: 860, y: 170, w: 220, h: 20, tone: 0 },
  { x: 1330, y: 120, w: 300, h: 24, tone: 2 },
  { x: 1700, y: 86, w: 300, h: 26, tone: 0 },
  { x: 2040, y: 176, w: 300, h: 22, tone: 1 },
  { x: -180, y: 342, w: 250, h: 21, tone: 1 },
  { x: 640, y: 318, w: 300, h: 22, tone: 2 },
  { x: 1270, y: 286, w: 230, h: 20, tone: 0 },
  { x: 1820, y: 330, w: 320, h: 24, tone: 2 },
  { x: -950, y: 330, w: 330, h: 24, tone: 0 },
];
const MISTS_FRONT = [
  { x: -110, y: 470, w: 370, h: 26, tone: 0 },
  { x: 380, y: 520, w: 250, h: 20, tone: 2 },
  { x: 1230, y: 478, w: 350, h: 26, tone: 0 },
  { x: 720, y: 572, w: 300, h: 22, tone: 1 },
  { x: -470, y: 560, w: 300, h: 22, tone: 1 },
  { x: 1650, y: 500, w: 330, h: 24, tone: 0 },
  { x: 2050, y: 560, w: 300, h: 22, tone: 2 },
];
const MIST_TONES = ['#f4e8cc', '#eed5bf', '#cfe1dc', '#e9d6ad'];

const BIRDS = [
  { x: 300, y: 232, s: 1.0, ph: 0.3 }, { x: 356, y: 206, s: 0.8, ph: 1.4 },
  { x: 760, y: 214, s: 0.9, ph: 2.2 }, { x: 820, y: 246, s: 0.72, ph: 0.8 },
  { x: 1400, y: 238, s: 0.9, ph: 1.9 }, { x: 1470, y: 206, s: 0.72, ph: 0.2 },
  { x: -180, y: 252, s: 0.85, ph: 2.8 }, { x: -240, y: 226, s: 0.66, ph: 1.1 },
];

/** 大浪规格：x/y 为浪脚，w/h 为浪宽浪高，flip=-1 表示从右往左卷。 */
const WAVES = [
  { x: 16, y: 672, w: 270, h: 176, ph: 0.3, flip: 1 },
  { x: 286, y: 672, w: 118, h: 82, ph: 1.5, flip: 1 },
  { x: 1046, y: 672, w: 292, h: 204, ph: 2.3, flip: -1 },
  { x: 1338, y: 670, w: 126, h: 84, ph: 0.9, flip: -1 },
  { x: -880, y: 672, w: 220, h: 140, ph: 2.9, flip: 1 },
  { x: -1110, y: 668, w: 120, h: 78, ph: 1.2, flip: 1 },
  { x: 2040, y: 672, w: 230, h: 150, ph: 0.5, flip: -1 },
  { x: 1790, y: 670, w: 130, h: 86, ph: 1.8, flip: -1 },
];

const HILL_BANDS = (() => {
  const r = seededRandom('ukiyoe-hills');
  const out = [];
  for (let i = 0; i < 7; i += 1) out.push({ y: 620 + i * 9, amp: 5 + r() * 8, freq: 0.0028 + r() * 0.004, ph: r() * TAU });
  return out;
})();

const PADDIES = (() => {
  const r = seededRandom('ukiyoe-paddies');
  const tones = ['#c9b46c', '#8ea767', '#77945e', '#d3bd7c', '#a6b478', '#b9b26b'];
  const out = [];
  for (let i = 0; i < 38; i += 1) {
    const x = X0 + 20 + i * 100 + r() * 30;
    out.push({ x, y: 680 + r() * 70, w: 70 + r() * 70, h: 13 + r() * 14, skew: (r() - 0.5) * 24, tone: tones[Math.floor(r() * tones.length)] });
  }
  return out;
})();

const FIELD_TREES = (() => {
  const r = seededRandom('ukiyoe-field-trees');
  const out = [];
  for (let i = 0; i < 26; i += 1) {
    out.push({ x: X0 + 40 + r() * (WW - 80), y: 664 + r() * 84, s: 0.5 + r() * 0.5, tone: Math.floor(r() * 3) });
  }
  return out;
})();

const ROAD_BANDS = (() => {
  const r = seededRandom('ukiyoe-road-bands');
  const out = [];
  for (let i = 0; i < 8; i += 1) out.push({ y: ROAD_Y + 26 + i * 25 + r() * 6, amp: 2 + r() * 4, ph: r() * TAU, a: 0.18 + r() * 0.2, lw: 1.2 + r() * 1.6 });
  return out;
})();

const ROAD_DASHES = (() => {
  const r = seededRandom('ukiyoe-road-dashes');
  const out = [];
  for (let i = 0; i < 460; i += 1) {
    out.push({ x: X0 + r() * WW, y: ROAD_Y + 12 + r() * 196, len: 4 + r() * 15, ang: (r() - 0.5) * 0.14, w: 1.3 + r() * 1.5, light: r() < 0.46 });
  }
  return out;
})();

const ROAD_STONES = (() => {
  const r = seededRandom('ukiyoe-road-stones');
  const out = [];
  for (let i = 0; i < 26; i += 1) {
    out.push({ x: X0 + 40 + r() * (WW - 80), y: ROAD_Y + 24 + r() * 170, rx: 6 + r() * 12, ry: 3 + r() * 5, rot: (r() - 0.5) * 0.4, tone: Math.floor(r() * 3) });
  }
  return out;
})();

const ROAD_TUFTS = (() => {
  const r = seededRandom('ukiyoe-road-tufts');
  const out = [];
  for (let i = 0; i < 60; i += 1) out.push({ x: X0 + r() * WW, s: 0.7 + r() * 0.7, ph: r() * 6 });
  return out;
})();

const RAIN_DROPS = (() => {
  const r = seededRandom('ukiyoe-rain-drops');
  const out = [];
  for (let i = 0; i < 250; i += 1) {
    out.push({
      x0: X0 + r() * WW, y0: r() * 1080, len: 16 + r() * 30, speed: 620 + r() * 330,
      w: 1.2 + r() * 1.6, rank: r(), light: r() < 0.56, front: r() < 0.26,
    });
  }
  return out;
})();

const HUTS = [
  { x: -1160, w: 176, wallH: 80, roofH: 62, name: '茶屋', seed: 11, tone: 0 },
  { x: -640, w: 168, wallH: 84, roofH: 64, name: '旅籠', seed: 12, tone: 1 },
  { x: -400, w: 206, wallH: 98, roofH: 78, name: '茶屋', seed: 13, tone: 0 },
  { x: -178, w: 150, wallH: 82, roofH: 62, name: '白鷺屋', seed: 14, tone: 1 },
  { x: 1150, w: 210, wallH: 104, roofH: 86, name: '松風亭', seed: 15, tone: 0 },
  { x: 1372, w: 150, wallH: 80, roofH: 60, name: '茶屋', seed: 16, tone: 1 },
  { x: 1650, w: 190, wallH: 88, roofH: 70, name: '宿', seed: 17, tone: 1 },
  { x: 1900, w: 160, wallH: 80, roofH: 62, name: '茶屋', seed: 18, tone: 0 },
  { x: 2120, w: 170, wallH: 82, roofH: 64, name: '', seed: 19, tone: 1 },
  { x: -1420, w: 170, wallH: 84, roofH: 64, name: '', seed: 20, tone: 0 },
];
const HUT_BASE = 797;
const PINES = [
  { baseX: -168, baseY: 802, s: 1.42, dir: 1, seed: 31, ph: 0.2 },
  { baseX: 1004, baseY: 803, s: 1.30, dir: -1, seed: 32, ph: 1.7 },
  { baseX: -690, baseY: 800, s: 1.06, dir: 1, seed: 33, ph: 3.1 },
  { baseX: 1560, baseY: 800, s: 1.16, dir: -1, seed: 34, ph: 2.4 },
  { baseX: -1330, baseY: 800, s: 1.10, dir: 1, seed: 35, ph: 4.0 },
  { baseX: 2200, baseY: 802, s: 1.20, dir: -1, seed: 36, ph: 0.9 },
];

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

function poly(c, pts, fill, smooth = false, per = 6) {
  c.beginPath();
  if (smooth) traceSmoothClosed(c, pts, per); else tracePolyline(c, pts, true);
  c.fillStyle = fill; c.fill();
}

function line(c, pts, color, lw, alpha = 1, smooth = true, per = 6, closed = false) {
  c.save(); c.globalAlpha *= alpha; c.strokeStyle = color; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath();
  if (smooth) { if (closed) traceSmoothClosed(c, pts, per); else traceSmoothOpen(c, pts, per); }
  else tracePolyline(c, pts, closed);
  c.stroke(); c.restore();
}

function capsule(c, x, y, w, h, r) { c.beginPath(); traceRoundedRect(c, x, y, w, h, r); }

// ---------------------------------------------------------------------------
// 远景（视差 0.42）：擦印天空、富士、云霞、海浪
// ---------------------------------------------------------------------------

function drawMist(c, m, drift) {
  const x = m.x + drift; const y = m.y; const w = m.w; const h = m.h;
  const fill = MIST_TONES[m.tone % MIST_TONES.length];
  c.save();
  c.fillStyle = fill; c.strokeStyle = 'rgba(48,62,70,0.42)'; c.lineWidth = 1.5; c.lineJoin = 'round';
  capsule(c, x, y, w, h, h / 2); c.fill(); c.stroke();
  const w2 = w * 0.46;
  capsule(c, x + w * 0.14, y - h * 0.52, w2, h * 0.86, h * 0.43); c.fill(); c.stroke();
  capsule(c, x + w * 0.5, y + h * 0.56, w * 0.34, h * 0.8, h * 0.4); c.fill(); c.stroke();
  c.restore();
}

function drawSky(c, local) {
  const g = c.createLinearGradient(0, -30, 0, 640);
  g.addColorStop(0, '#12314f');
  g.addColorStop(0.24, '#1b466b');
  g.addColorStop(0.46, '#2f6a8d');
  g.addColorStop(0.64, '#5f9bb2');
  g.addColorStop(0.8, '#a7c9c9');
  g.addColorStop(0.92, '#dcd9bd');
  g.addColorStop(1, '#efe1c1');
  c.fillStyle = g; c.fillRect(X0, -40, WW, 860);
  // 擦印（bokashi）横向木纹
  c.save(); c.lineCap = 'round';
  for (const w of WOODGRAIN) {
    c.beginPath();
    for (let x = X0; x <= X1; x += 70) {
      const y = w.y + Math.sin(x * w.freq + w.ph) * w.amp + Math.sin(x * w.freq * 2.7 + w.ph * 1.7) * w.amp * 0.35;
      if (x === X0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.strokeStyle = 'rgba(16,40,62,' + w.a.toFixed(3) + ')'; c.lineWidth = w.lw; c.stroke();
  }
  c.restore();
  // 朱日
  c.save();
  const sunX = 1236; const sunY = 172;
  c.beginPath(); c.arc(sunX, sunY, 62, 0, TAU); c.fillStyle = 'rgba(240,210,150,0.35)'; c.fill();
  c.beginPath(); c.arc(sunX, sunY, 52, 0, TAU); c.fillStyle = '#cf4b2d'; c.fill();
  c.beginPath(); c.arc(sunX + 1.6, sunY + 1.4, 52, 0, TAU); c.strokeStyle = 'rgba(154,47,29,0.5)'; c.lineWidth = 3; c.stroke();
  c.restore();
  // 云霞（后层）
  for (let i = 0; i < MISTS_BACK.length; i += 1) {
    const m = MISTS_BACK[i];
    drawMist(c, m, Math.sin(local * 0.32 + i * 1.3) * 5);
  }
  drawFuji(c);
  for (let i = 0; i < MISTS_FRONT.length; i += 1) {
    const m = MISTS_FRONT[i];
    drawMist(c, m, Math.sin(local * 0.42 + i * 1.7 + 0.6) * 7);
  }
  // 千鸟
  for (const b of BIRDS) {
    const flap = 0.35 + 0.65 * Math.abs(Math.sin(local * 4.2 + b.ph));
    const bx = b.x + Math.sin(local * 1.2 + b.ph) * 14;
    const by = b.y + Math.cos(local * 1.05 + b.ph) * 5;
    c.save(); c.strokeStyle = 'rgba(20,44,66,0.82)'; c.lineWidth = 2.4 * b.s; c.lineCap = 'round';
    c.beginPath(); c.moveTo(bx - 15 * b.s, by - 5 * b.s * flap); c.quadraticCurveTo(bx - 7 * b.s, by - 6 * b.s * flap, bx, by); c.quadraticCurveTo(bx + 7 * b.s, by - 6 * b.s * flap, bx + 15 * b.s, by - 5 * b.s * flap); c.stroke();
    c.restore();
  }
}

function drawFuji(c) {
  const cx = 1040; const baseY = 632; const peakY = 262; const half = 342;
  const sil = () => {
    c.beginPath();
    c.moveTo(cx - half, baseY);
    c.bezierCurveTo(cx - half * 0.6, baseY - 140, cx - half * 0.24, peakY + 82, cx - 36, peakY + 8);
    c.quadraticCurveTo(cx, peakY - 4, cx + 36, peakY + 8);
    c.bezierCurveTo(cx + half * 0.24, peakY + 82, cx + half * 0.6, baseY - 140, cx + half, baseY);
    c.closePath();
  };
  c.save();
  sil(); c.fillStyle = '#2c597c'; c.fill();
  c.save(); sil(); c.clip();
  // 山体色带：左受光、右压暗
  c.beginPath(); c.moveTo(cx - half, baseY); c.bezierCurveTo(cx - half * 0.6, baseY - 140, cx - half * 0.24, peakY + 82, cx - 36, peakY + 8); c.lineTo(cx - 10, peakY + 12); c.bezierCurveTo(cx - 110, peakY + 120, cx - 190, baseY - 80, cx - 200, baseY); c.closePath();
  c.fillStyle = '#3b7295'; c.fill();
  c.beginPath(); c.moveTo(cx + 60, peakY + 14); c.bezierCurveTo(cx + 100, peakY + 120, cx + 170, baseY - 70, cx + 200, baseY); c.lineTo(cx + half, baseY); c.bezierCurveTo(cx + half * 0.6, baseY - 140, cx + half * 0.24, peakY + 82, cx + 36, peakY + 8); c.closePath();
  c.fillStyle = 'rgba(20,56,84,0.55)'; c.fill();
  // 积雪：锯齿雪线
  const snowline = [
    [cx - 240, 420], [cx - 208, 392], [cx - 178, 368], [cx - 148, 384], [cx - 118, 350], [cx - 92, 366], [cx - 62, 330], [cx - 34, 348], [cx - 8, 314], [cx + 20, 340], [cx + 46, 302], [cx + 72, 330], [cx + 98, 310], [cx + 126, 350], [cx + 152, 330], [cx + 180, 372], [cx + 210, 362], [cx + 248, 414],
  ];
  c.beginPath(); c.moveTo(cx - half - 20, peakY - 30);
  for (const p of snowline) c.lineTo(p[0], p[1]);
  c.lineTo(cx + half + 20, peakY - 30); c.closePath();
  c.fillStyle = '#f6f0df'; c.fill();
  // 雪面与山体的细沟壑
  c.strokeStyle = 'rgba(43,83,112,0.6)'; c.lineWidth = 2.4; c.lineCap = 'round';
  const gullies = [
    [cx - 30, 320, cx - 76, 430, cx - 110, 560], [cx + 16, 322, cx + 40, 450, cx + 76, 596],
    [cx - 70, 350, cx - 128, 470, cx - 168, 580], [cx + 70, 352, cx + 122, 470, cx + 166, 590],
  ];
  for (const g of gullies) { c.beginPath(); c.moveTo(g[0], g[1]); c.quadraticCurveTo(g[2], g[3], g[4], g[5]); c.stroke(); }
  c.strokeStyle = 'rgba(180,212,220,0.55)'; c.lineWidth = 2.0;
  for (const g of gullies) { c.beginPath(); c.moveTo(g[0] + 8, g[1] + 16); c.quadraticCurveTo(g[2] + 10, g[3], g[4] + 14, g[5]); c.stroke(); }
  // 雪线加粗墨线
  c.beginPath(); c.moveTo(snowline[0][0], snowline[0][1]);
  for (let i = 1; i < snowline.length; i += 1) c.lineTo(snowline[i][0], snowline[i][1]);
  c.strokeStyle = 'rgba(29,27,24,0.72)'; c.lineWidth = 3.2; c.lineJoin = 'round'; c.stroke();
  c.restore();
  sil(); c.strokeStyle = P.ink; c.lineWidth = 4.6; c.lineJoin = 'round'; c.stroke();
  c.restore();
}

function drawSea(c, local, storm) {
  const g = c.createLinearGradient(0, 596, 0, 820);
  g.addColorStop(0, '#2a5c80'); g.addColorStop(0.45, '#417a98'); g.addColorStop(1, '#7ca9b4');
  c.fillStyle = g; c.fillRect(X0, 596, WW, 230);
  // 远方波平线
  line(c, [{ x: X0, y: 598 }, { x: X0 + 900, y: 596 }, { x: X0 + 1900, y: 599 }, { x: X1, y: 597 }], 'rgba(20,53,84,0.7)', 2.4, 1, false);
  // 青海波鳞纹：按半径批量描弧
  c.save(); c.strokeStyle = 'rgba(190,222,228,0.34)'; c.lineWidth = 1.7;
  for (let k = 0; k < 3; k += 1) {
    c.beginPath();
    const rr = 10 + k * 7;
    for (let row = 0; row < 7; row += 1) {
      const y = 616 + row * 15;
      const off = row % 2 ? 21 : 0;
      for (let x = X0 - 20 + off; x <= X1 + 20; x += 42) {
        c.moveTo(x + rr, y); c.arc(x, y, rr, 0, Math.PI, true);
      }
    }
    c.stroke();
  }
  c.restore();
  // 大浪
  for (const w of WAVES) drawWave(c, w, local, storm);
}

function drawWave(c, spec, local, storm) {
  const w = spec.w; const h = spec.h;
  const lift = Math.sin(local * 1.9 + spec.ph) * 3 + storm * (h * 0.075);
  c.save();
  c.translate(spec.x, spec.y);
  c.scale(spec.flip, 1);
  c.translate(0, -lift);
  // 浪身：外缘隆起成峰、浪尖内卷成钩，回落浪脚
  const outer = [
    [0, 4], [w * 0.015, -h * 0.2], [w * 0.08, -h * 0.44], [w * 0.2, -h * 0.7], [w * 0.38, -h * 0.9],
    [w * 0.56, -h * 1.0], [w * 0.72, -h * 1.0], [w * 0.85, -h * 0.93], [w * 0.925, -h * 0.8],
  ];
  const inner = [
    [w * 0.885, -h * 0.67], [w * 0.78, -h * 0.57], [w * 0.67, -h * 0.53], [w * 0.745, -h * 0.67],
    [w * 0.715, -h * 0.81], [w * 0.59, -h * 0.89], [w * 0.46, -h * 0.83], [w * 0.35, -h * 0.7],
    [w * 0.26, -h * 0.46], [w * 0.215, -h * 0.2], [w * 0.2, 4],
  ];
  const traceBody = () => {
    c.beginPath(); c.moveTo(outer[0][0], outer[0][1]);
    for (let i = 1; i < outer.length; i += 1) c.lineTo(outer[i][0], outer[i][1]);
    for (let i = 0; i < inner.length; i += 1) c.lineTo(inner[i][0], inner[i][1]);
    c.closePath();
  };
  traceBody(); c.fillStyle = '#153a5e'; c.fill();
  c.save(); traceBody(); c.clip();
  // 套色水层：向浪脚基点逐层收拢的深浅靛蓝
  const bx = w * 0.15; const by = h * 0.12;
  for (let k = 0; k < 4; k += 1) {
    const f = 0.92 - k * 0.13;
    c.beginPath();
    for (let i = 0; i < outer.length; i += 1) {
      const px = bx + (outer[i][0] - bx) * f; const py = by + (outer[i][1] - by) * f;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.lineTo(bx + (outer[outer.length - 1][0] - bx) * f, by + h * 0.24);
    c.lineTo(bx, by + h * 0.24); c.closePath();
    c.fillStyle = k === 0 ? '#1f527b' : k === 1 ? '#2f6b93' : k === 2 ? '#4a88aa' : '#74aec4';
    c.fill();
  }
  // 顺浪脊的细水纹
  c.strokeStyle = 'rgba(214,236,240,0.6)'; c.lineWidth = 2.0; c.lineCap = 'round';
  for (let k = 0; k < 3; k += 1) {
    const pts = [];
    for (let i = 1; i < outer.length - 1; i += 1) {
      const f = 0.82 - k * 0.11;
      pts.push({ x: bx + (outer[i][0] - bx) * f, y: by + (outer[i][1] - by) * f });
    }
    c.beginPath(); traceSmoothOpen(c, pts, 6); c.stroke();
  }
  c.restore();
  traceBody(); c.strokeStyle = P.ink; c.lineWidth = 4.4; c.lineJoin = 'round'; c.stroke();
  // 浪尖白沫披带
  const crest = [
    { x: w * 0.423, y: -h * 0.918 }, { x: w * 0.545, y: -h * 0.985 }, { x: w * 0.675, y: -h * 0.995 },
    { x: w * 0.793, y: -h * 0.944 }, { x: w * 0.878, y: -h * 0.838 }, { x: w * 0.885, y: -h * 0.728 },
  ];
  c.beginPath(); traceSmoothOpen(c, crest, 6); c.strokeStyle = P.ink; c.lineWidth = 17; c.lineCap = 'round'; c.stroke();
  c.beginPath(); traceSmoothOpen(c, crest, 6); c.strokeStyle = '#f6efdb'; c.lineWidth = 11; c.lineCap = 'round'; c.stroke();
  // 浪尖垂下的泡沫爪
  const claws = [
    { x: w * 0.46, y: -h * 0.905, dx: -8, dy: 26, lw: 12 },
    { x: w * 0.56, y: -h * 0.955, dx: -10, dy: 34, lw: 14 },
    { x: w * 0.67, y: -h * 0.965, dx: -12, dy: 38, lw: 15 },
    { x: w * 0.78, y: -h * 0.925, dx: -14, dy: 36, lw: 14 },
    { x: w * 0.862, y: -h * 0.835, dx: -12, dy: 30, lw: 13 },
    { x: w * 0.89, y: -h * 0.735, dx: -8, dy: 24, lw: 11 },
  ];
  for (let i = 0; i < claws.length; i += 1) {
    const cl = claws[i];
    const wob = Math.sin(local * 2.6 + spec.ph + i * 1.1) * 2.4;
    const base = { x: cl.x, y: cl.y };
    const tip = { x: cl.x + cl.dx - 6 + wob, y: cl.y + cl.dy + storm * 5 };
    const ctrl = { x: cl.x + cl.dx * 0.2 + 7, y: cl.y + cl.dy * 0.55 };
    const leaf = leafOutline(base, ctrl, tip, cl.lw, 12, 0.36);
    c.beginPath(); tracePolyline(c, leaf.polygon, true); c.fillStyle = '#f6efdb'; c.fill();
    c.strokeStyle = P.ink; c.lineWidth = 2.3; c.lineJoin = 'round'; c.stroke();
  }
  // 飞溅水珠（风越大溅得越高越多）
  const drops = [
    [w * 0.34, -h * 1.04, 4.2], [w * 0.48, -h * 1.1, 3.4], [w * 0.6, -h * 1.13, 3.8],
    [w * 0.72, -h * 1.1, 3.2], [w * 0.84, -h * 1.02, 3.4], [w * 0.93, -h * 0.94, 2.8],
    [w * 0.26, -h * 0.98, 2.8], [w * 0.52, -h * 1.2, 2.4],
  ];
  for (let i = 0; i < drops.length; i += 1) {
    if (i > 2 && storm < 0.35) continue;
    const [dx0, dy0, dr] = drops[i];
    const a = Math.sin(local * 2.2 + spec.ph + i) * 0.5;
    c.beginPath(); c.arc(dx0 + a * 10 + storm * 10, dy0 - Math.abs(a) * 12 - storm * 16, dr, 0, TAU);
    c.fillStyle = '#f6efdb'; c.fill(); c.strokeStyle = P.ink; c.lineWidth = 1.8; c.stroke();
  }
  c.restore();
}

function drawHills(c) {
  // 海与驿路之间的远丘草野
  for (let i = 0; i < 3; i += 1) {
    const b = HILL_BANDS[i];
    c.beginPath(); c.moveTo(X0, 820);
    for (let x = X0; x <= X1; x += 50) c.lineTo(x, b.y + Math.sin(x * b.freq + b.ph) * b.amp);
    c.lineTo(X1, 820); c.closePath();
    c.fillStyle = i === 0 ? '#6f9584' : i === 1 ? '#8aa27c' : '#a5b47e';
    c.fill();
  }
}

function drawFar(c, local, storm) {
  drawSky(c, local);
  drawSea(c, local, storm);
  drawHills(c);
}

// ---------------------------------------------------------------------------
// 中景与路面（1.0× 世界坐标滚动）
// ---------------------------------------------------------------------------

function landCurve(x) {
  return 652 + 9 * Math.sin(x * 0.0031 + 0.6) + 5 * Math.sin(x * 0.0083 + 1.4);
}

function drawLand(c) {
  c.beginPath(); c.moveTo(X0, 1000); c.lineTo(X0, landCurve(X0));
  for (let x = X0 + 40; x <= X1; x += 40) c.lineTo(x, landCurve(x));
  c.lineTo(X1, 1000); c.closePath();
  const g = c.createLinearGradient(0, 640, 0, 800);
  g.addColorStop(0, '#b3bb78'); g.addColorStop(0.3, '#9caf6c'); g.addColorStop(1, '#7e9c62');
  c.fillStyle = g; c.fill();
  c.save(); c.clip();
  // 田畦色块
  for (const p of PADDIES) {
    c.beginPath(); c.moveTo(p.x + p.skew, p.y); c.lineTo(p.x + p.w + p.skew, p.y); c.lineTo(p.x + p.w, p.y + p.h); c.lineTo(p.x, p.y + p.h); c.closePath();
    c.fillStyle = p.tone; c.fill();
    c.strokeStyle = 'rgba(59,74,42,0.4)'; c.lineWidth = 1.6; c.stroke();
  }
  // 草野横纹
  for (let i = 0; i < 24; i += 1) {
    const y = 664 + i * 5.4;
    c.beginPath(); c.moveTo(X0, y);
    for (let x = X0; x <= X1; x += 90) c.lineTo(x, y + Math.sin(x * 0.006 + i * 0.7) * 2.4);
    c.strokeStyle = i % 2 ? 'rgba(232,232,176,0.22)' : 'rgba(45,72,45,0.2)'; c.lineWidth = 1.4; c.stroke();
  }
  c.restore();
  // 草野上缘墨线
  const top = []; for (let x = X0; x <= X1; x += 50) top.push({ x, y: landCurve(x) });
  line(c, top, 'rgba(29,27,24,0.8)', 3.2, 1, false);
}

function drawFieldTree(c, t) {
  const x = t.x; const y = t.y; const s = t.s;
  const tones = [['#55794a', '#2c4a39'], ['#6b8c52', '#37543d'], ['#4c7350', '#264438']];
  const [fill, dark] = tones[t.tone % 3];
  c.save();
  // 树干
  c.beginPath(); c.moveTo(x, y); c.lineTo(x + 1.2 * s, y - 22 * s);
  c.strokeStyle = P.woodDark; c.lineWidth = 4.6 * s; c.lineCap = 'round'; c.stroke();
  // 树冠：三团叠云
  const blobs = [[0, -34, 18, 14], [-13, -26, 14, 11], [13, -28, 15, 12]];
  for (const [dx, dy, rx, ry] of blobs) {
    c.beginPath(); c.ellipse(x + dx * s, y + dy * s, rx * s, ry * s, 0, 0, TAU);
    c.fillStyle = fill; c.fill(); c.strokeStyle = P.ink; c.lineWidth = 2.6 * s; c.stroke();
  }
  c.beginPath(); c.ellipse(x - 4 * s, y - 23 * s, 9 * s, 5 * s, 0, 0, TAU); c.fillStyle = dark; c.globalAlpha = 0.6; c.fill();
  c.restore();
}

function drawRoad(c) {
  const g = c.createLinearGradient(0, ROAD_Y, 0, 1000);
  g.addColorStop(0, '#d8bb8c'); g.addColorStop(0.36, '#ccab7b'); g.addColorStop(1, '#b18b5d');
  c.fillStyle = g; c.fillRect(X0, ROAD_Y, WW, 1000 - ROAD_Y);
  // 木刻横纹带
  c.save(); c.lineCap = 'round';
  for (const b of ROAD_BANDS) {
    c.beginPath();
    for (let x = X0; x <= X1; x += 64) {
      const y = b.y + Math.sin(x * 0.0055 + b.ph) * b.amp + Math.sin(x * 0.017 + b.ph * 2) * b.amp * 0.3;
      if (x === X0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.strokeStyle = 'rgba(88,60,34,' + b.a.toFixed(3) + ')'; c.lineWidth = b.lw; c.stroke();
  }
  // 浅色木理
  for (let i = 0; i < 12; i += 1) {
    const y = ROAD_Y + 20 + i * 16.5;
    c.beginPath(); c.moveTo(X0, y);
    for (let x = X0; x <= X1; x += 90) c.lineTo(x, y + Math.sin(x * 0.004 + i * 1.1) * 2.2);
    c.strokeStyle = 'rgba(250,236,206,0.24)'; c.lineWidth = 1.5; c.stroke();
  }
  // 石子与木纹短刀痕（批量）
  c.strokeStyle = 'rgba(250,238,212,0.42)'; c.lineWidth = 1.7; c.beginPath();
  for (const d of ROAD_DASHES) {
    if (!d.light) continue;
    const dx = Math.cos(d.ang) * d.len; const dy = Math.sin(d.ang) * d.len;
    c.moveTo(d.x, d.y); c.lineTo(d.x + dx, d.y + dy);
  }
  c.stroke();
  c.strokeStyle = 'rgba(74,50,32,0.34)'; c.lineWidth = 1.5; c.beginPath();
  for (const d of ROAD_DASHES) {
    if (d.light) continue;
    const dx = Math.cos(d.ang) * d.len; const dy = Math.sin(d.ang) * d.len;
    c.moveTo(d.x, d.y); c.lineTo(d.x + dx, d.y + dy);
  }
  c.stroke();
  c.restore();
  // 小石块
  for (const s of ROAD_STONES) {
    c.save(); c.translate(s.x, s.y); c.rotate(s.rot);
    c.beginPath(); c.ellipse(0, 0, s.rx, s.ry, 0, 0, TAU);
    c.fillStyle = s.tone === 0 ? '#d2bc92' : s.tone === 1 ? '#c4ab7f' : '#b79b70'; c.fill();
    c.strokeStyle = 'rgba(74,50,32,0.55)'; c.lineWidth = 1.8; c.stroke();
    c.restore();
  }
  // 车辙浅痕（两条）
  for (const yy of [831, 872]) {
    c.beginPath();
    for (let x = X0; x <= X1; x += 80) { const y = yy + Math.sin(x * 0.003 + yy) * 3; if (x === X0) c.moveTo(x, y); else c.lineTo(x, y); }
    c.strokeStyle = 'rgba(250,236,206,0.38)'; c.lineWidth = 7; c.lineCap = 'round'; c.stroke();
  }
  // 路沿墨线 + 浅色压边
  const edge = []; for (let x = X0; x <= X1; x += 50) edge.push({ x, y: ROAD_Y + Math.sin(x * 0.006) * 2.2 });
  line(c, edge, P.ink, 5.2, 1, false);
  const edge2 = edge.map((p) => ({ x: p.x, y: p.y + 6 }));
  line(c, edge2, 'rgba(250,238,212,0.55)', 2.6, 1, false);
  // 路沿草丛
  for (const t of ROAD_TUFTS) {
    c.save(); c.translate(t.x, ROAD_Y + 2); c.scale(t.s, t.s);
    c.strokeStyle = '#3f6144'; c.lineWidth = 2.2; c.lineCap = 'round';
    for (let k = -1; k <= 1; k += 1) {
      c.beginPath(); c.moveTo(k * 4, 0); c.quadraticCurveTo(k * 6 + 2, -8, k * 9 + 3, -13 - Math.abs(k) * 2); c.stroke();
    }
    c.restore();
  }
}

function drawHut(c, h, t, gust) {
  const r = seededRandom(h.seed * 131 + 7);
  const x = h.x; const w = h.w; const top = HUT_BASE - h.wallH; const base = HUT_BASE + 2;
  const roofH = h.roofH;
  c.save();
  // 地面投影
  c.save(); c.globalAlpha = 0.2; c.fillStyle = P.ink;
  c.beginPath(); c.ellipse(x + w / 2, base + 3, w * 0.58, 8, 0, 0, TAU); c.fill(); c.restore();
  // 墙身
  c.fillStyle = h.tone === 0 ? '#b78e60' : '#a9835a';
  c.fillRect(x, top, w, base - top);
  c.save(); c.beginPath(); c.rect(x, top, w, base - top); c.clip();
  c.strokeStyle = 'rgba(74,50,32,0.5)'; c.lineWidth = 1.6;
  for (let i = 1; i < 9; i += 1) {
    const px = x + (w * i) / 9 + (r() - 0.5) * 4;
    c.beginPath(); c.moveTo(px, top); c.lineTo(px + (r() - 0.5) * 3, base); c.stroke();
  }
  c.fillStyle = 'rgba(74,50,32,0.24)'; c.fillRect(x, base - 20, w, 20);
  c.fillStyle = 'rgba(250,238,212,0.16)'; c.fillRect(x, top, w, 10);
  c.restore();
  c.strokeStyle = P.ink; c.lineWidth = 3.4; c.lineJoin = 'round'; c.strokeRect(x, top, w, base - top);
  // 窗（暖黄格纸 + 木格）
  const winY = top + h.wallH * 0.3; const winH = Math.min(30, h.wallH * 0.36);
  for (const wx of [x + w * 0.14, x + w * 0.72]) {
    const ww = w * 0.14;
    c.fillStyle = '#f2d07c'; c.fillRect(wx, winY, ww, winH);
    c.strokeStyle = P.ink; c.lineWidth = 2.8; c.strokeRect(wx, winY, ww, winH);
    c.strokeStyle = 'rgba(74,50,32,0.85)'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(wx + ww / 2, winY); c.lineTo(wx + ww / 2, winY + winH); c.moveTo(wx, winY + winH / 2); c.lineTo(wx + ww, winY + winH / 2); c.stroke();
    // 窗内暖光
    c.save(); c.globalAlpha = 0.4 + 0.06 * Math.sin(t * 2.1 + wx); c.fillStyle = '#ffe9a8';
    c.fillRect(wx + 2, winY + 2, ww - 4, winH * 0.32); c.restore();
  }
  // 门与暖帘
  const doorW = Math.min(42, w * 0.22); const doorX = x + w * 0.47 - doorW / 2; const doorTop = top + h.wallH * 0.28; const doorH = base - doorTop - 2;
  c.fillStyle = '#2b2a2c'; c.fillRect(doorX, doorTop, doorW, doorH);
  c.strokeStyle = P.ink; c.lineWidth = 3.0; c.strokeRect(doorX, doorTop, doorW, doorH);
  // 暖帘三片
  const norenH = Math.min(28, doorH * 0.38);
  for (let i = 0; i < 3; i += 1) {
    const nx = doorX + 1.5 + i * (doorW - 3) / 3; const nw = (doorW - 3) / 3 - 1.4;
    c.fillStyle = i === 1 ? '#2a6084' : '#1e4a6e';
    c.fillRect(nx, doorTop + 1, nw, norenH);
  }
  c.strokeStyle = 'rgba(244,233,207,0.9)'; c.lineWidth = 1.8;
  c.beginPath(); c.arc(doorX + doorW / 2, doorTop + 1 + norenH * 0.52, 4.6, 0, TAU); c.stroke();
  c.beginPath(); c.moveTo(doorX + doorW / 2 - 4.6, doorTop + 1 + norenH * 0.52); c.lineTo(doorX + doorW / 2 + 4.6, doorTop + 1 + norenH * 0.52); c.stroke();
  // 招牌
  if (h.name) {
    const sw = Math.max(46, h.name.length * 23 + 18); const sh = 28; const sx = x + w / 2 - sw / 2; const sy = top - sh + 4;
    c.fillStyle = P.cream; c.fillRect(sx, sy, sw, sh);
    c.strokeStyle = P.ink; c.lineWidth = 2.8; c.strokeRect(sx, sy, sw, sh);
    c.fillStyle = P.ink; c.font = '700 ' + (h.name.length > 3 ? 17 : 20) + 'px ' + FONT_ZH_SERIF; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(h.name, x + w / 2, sy + sh / 2 + 1);
  }
  // 茅葺屋顶：四坡梯形
  const ox = 26;
  const eaveL = x - ox; const eaveR = x + w + ox; const eaveY = top + 6;
  const ridgeL = x + w * 0.22; const ridgeR = x + w * 0.78; const ridgeY = top - roofH;
  const roof = [{ x: eaveL, y: eaveY }, { x: ridgeL - 10, y: ridgeY + roofH * 0.44 }, { x: ridgeL, y: ridgeY }, { x: ridgeR, y: ridgeY + 1 }, { x: ridgeR + 10, y: ridgeY + roofH * 0.44 }, { x: eaveR, y: eaveY }];
  c.beginPath(); c.moveTo(roof[0].x, roof[0].y); for (let i = 1; i < roof.length; i += 1) c.lineTo(roof[i].x, roof[i].y); c.closePath();
  c.fillStyle = P.thatch; c.fill();
  c.save(); c.clip();
  // 茅草纹理：自屋脊向檐口的斜向笔触
  c.strokeStyle = 'rgba(74,56,34,0.48)'; c.lineWidth = 1.7; c.lineCap = 'round';
  for (let i = 0; i < 26; i += 1) {
    const u = r();
    const sx = ridgeL + (ridgeR - ridgeL) * u;
    const ex = eaveL + (eaveR - eaveL) * (u * 1.06 - 0.03);
    c.beginPath(); c.moveTo(sx, ridgeY + 4); c.quadraticCurveTo((sx + ex) / 2 + 4, (ridgeY + eaveY) / 2, ex, eaveY + 2); c.stroke();
  }
  c.strokeStyle = 'rgba(244,233,207,0.35)'; c.lineWidth = 1.8;
  for (let i = 0; i < 10; i += 1) {
    const u = r(); const sx = ridgeL + (ridgeR - ridgeL) * u; const ex = eaveL + (eaveR - eaveL) * (u * 1.06 - 0.03);
    c.beginPath(); c.moveTo(sx, ridgeY + 8); c.lineTo(ex, eaveY - 4); c.stroke();
  }
  c.fillStyle = 'rgba(44,32,20,0.32)'; c.fillRect(eaveL, eaveY - 12, eaveR - eaveL, 20);
  c.restore();
  c.strokeStyle = P.ink; c.lineWidth = 4.4; c.lineJoin = 'round'; c.beginPath(); c.moveTo(roof[0].x, roof[0].y); for (let i = 1; i < roof.length; i += 1) c.lineTo(roof[i].x, roof[i].y); c.closePath(); c.stroke();
  // 屋脊压条
  c.beginPath(); traceRoundedRect(c, ridgeL - 14, ridgeY - 9, ridgeR - ridgeL + 28, 13, 6); c.fillStyle = '#5d4c36'; c.fill(); c.strokeStyle = P.ink; c.lineWidth = 3.2; c.stroke();
  for (const ex of [ridgeL - 14, ridgeR + 14]) {
    c.beginPath(); c.arc(ex, ridgeY - 3, 7, 0, TAU); c.fillStyle = P.thatchDark; c.fill(); c.strokeStyle = P.ink; c.lineWidth = 2.6; c.stroke();
  }
  // 檐下灯笼（随风轻摆）
  const lx = x + w * 0.17; const ly = eaveY + 9;
  const swing = Math.sin(t * 2.1 + h.seed) * 0.1 + gust * 0.28 * Math.sin(t * 8 + h.seed * 1.3);
  c.save(); c.translate(lx, ly); c.rotate(swing);
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 11); c.strokeStyle = P.ink; c.lineWidth = 2.2; c.stroke();
  c.beginPath(); traceRoundedRect(c, -9, 11, 18, 27, 8); c.fillStyle = P.vermilion; c.fill(); c.strokeStyle = P.ink; c.lineWidth = 2.6; c.stroke();
  c.fillStyle = P.ink; c.fillRect(-8, 10, 16, 3.4); c.fillRect(-8, 36.5, 16, 3.4);
  c.fillStyle = P.cream; c.font = '700 14px ' + FONT_ZH_SERIF; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('茶', 0, 25);
  c.restore();
  // 炊烟（随风飘）
  c.save(); c.lineCap = 'round';
  for (let k = 0; k < 3; k += 1) {
    const bx = x + w * (0.3 + k * 0.2); const by = ridgeY - 8;
    const phase = t * 0.9 + k * 1.7 + h.seed;
    const pts = [];
    for (let i = 0; i <= 5; i += 1) {
      const u = i / 5;
      pts.push({ x: bx - u * (26 + gust * 26) + Math.sin(phase + u * 4.2) * 8 * u, y: by - u * 54 - gust * 8 * u });
    }
    c.beginPath(); traceSmoothOpen(c, pts, 5);
    c.strokeStyle = 'rgba(244,238,221,' + (0.34 - k * 0.07).toFixed(2) + ')'; c.lineWidth = 5.2 - k; c.stroke();
  }
  c.restore();
  c.restore();
}

function drawPine(c, pine, local, gust, storm) {
  const sway = 0.028 + gust * 0.1 + Math.sin(local * 1.35 + pine.ph) * 0.012 + Math.sin(local * 2.9 + pine.ph * 2) * 0.005 * (0.4 + gust);
  const r = seededRandom(pine.seed * 977 + 3);
  c.save();
  c.translate(pine.baseX, pine.baseY);
  c.transform(1, 0, sway, 1, 0, 0);
  c.scale(pine.dir * pine.s, pine.s);
  const spine = [{ x: 0, y: 4 }, { x: -9, y: -34 }, { x: -27, y: -76 }, { x: -12, y: -122 }, { x: 16, y: -160 }, { x: 8, y: -200 }, { x: 34, y: -236 }, { x: 60, y: -262 }];
  const trunk = sampleCatmullRom(spine, 8, false);
  // 树干：变宽多边形
  const left = []; const right = [];
  for (let i = 0; i < trunk.length; i += 1) {
    const u = i / (trunk.length - 1);
    const a = trunk[Math.max(0, i - 1)]; const b = trunk[Math.min(trunk.length - 1, i + 1)];
    const tx = b.x - a.x; const ty = b.y - a.y; const tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl; const ny = tx / tl;
    const hw = lerp(15, 4.2, Math.pow(u, 0.82)) * (1 + 0.12 * Math.sin(u * 15 + pine.seed));
    left.push({ x: trunk[i].x + nx * hw, y: trunk[i].y + ny * hw });
    right.push({ x: trunk[i].x - nx * hw, y: trunk[i].y - ny * hw });
  }
  const trunkPoly = left.concat(right.slice().reverse());
  c.beginPath(); tracePolyline(c, trunkPoly, true); c.fillStyle = pine.seed % 2 ? '#735136' : '#6a4930'; c.fill();
  c.strokeStyle = P.ink; c.lineWidth = 4.2; c.lineJoin = 'round'; c.stroke();
  // 树皮鳞纹
  c.save(); c.beginPath(); tracePolyline(c, trunkPoly, true); c.clip();
  c.strokeStyle = 'rgba(38,28,18,0.62)'; c.lineWidth = 1.9; c.lineCap = 'round';
  for (let i = 0; i < 18; i += 1) {
    const idx = Math.floor((i / 18) * (trunk.length - 6)) + 2;
    const p = trunk[idx]; const u = idx / (trunk.length - 1);
    const ww = lerp(13, 4, u); const yy = p.y - 5;
    c.beginPath(); c.moveTo(p.x - ww, yy); c.quadraticCurveTo(p.x, yy + 9, p.x + ww, yy); c.stroke();
  }
  c.restore();
  // 主要枝干与云片状松针团
  const pads = [
    { x: -76, y: -148, rx: 60, ry: 26, rot: -0.14, tone: 0 },
    { x: 70, y: -150, rx: 64, ry: 25, rot: 0.1, tone: 1 },
    { x: -112, y: -116, rx: 40, ry: 18, rot: -0.32, tone: 1 },
    { x: -34, y: -204, rx: 58, ry: 23, rot: -0.22, tone: 1 },
    { x: 82, y: -216, rx: 58, ry: 24, rot: 0.14, tone: 0 },
    { x: 16, y: -262, rx: 50, ry: 21, rot: 0.04, tone: 2 },
    { x: -78, y: -238, rx: 38, ry: 17, rot: -0.3, tone: 0 },
  ];
  const branchPts = [
    [{ x: -22, y: -112 }, { x: -50, y: -126 }, { x: -76, y: -142 }],
    [{ x: 8, y: -140 }, { x: 40, y: -140 }, { x: 68, y: -146 }],
    [{ x: -24, y: -100 }, { x: -70, y: -104 }, { x: -110, y: -114 }],
    [{ x: -10, y: -190 }, { x: -22, y: -198 }, { x: -34, y: -202 }],
    [{ x: 20, y: -216 }, { x: 52, y: -220 }, { x: 80, y: -217 }],
    [{ x: 34, y: -252 }, { x: 28, y: -260 }, { x: 18, y: -262 }],
    [{ x: -6, y: -220 }, { x: -44, y: -232 }, { x: -76, y: -236 }],
  ];
  for (const b of branchPts) {
    c.beginPath(); traceSmoothOpen(c, b, 6);
    c.strokeStyle = P.ink; c.lineWidth = 9.5; c.lineCap = 'round'; c.stroke();
    c.beginPath(); traceSmoothOpen(c, b, 6); c.strokeStyle = '#6a4930'; c.lineWidth = 4.6; c.lineCap = 'round'; c.stroke();
  }
  const tones = [['#4e7449', '#2c4a39', '#93ab62'], ['#5d8050', '#355641', '#a6b970'], ['#446b4b', '#274338', '#84a05e']];
  for (let pi = 0; pi < pads.length; pi += 1) {
    const pd = pads[pi];
    const [fill, dark, light] = tones[pd.tone];
    const pts = [];
    for (let i = 0; i < 22; i += 1) {
      const a = (i / 22) * TAU;
      const wob = 1 + 0.1 * Math.sin(a * 3 + pi * 1.7) + 0.07 * Math.sin(a * 5 + pi * 0.9);
      const ex = Math.cos(a) * pd.rx * wob; const ey = Math.sin(a) * pd.ry * wob;
      pts.push({ x: pd.x + ex * Math.cos(pd.rot) - ey * Math.sin(pd.rot), y: pd.y + ex * Math.sin(pd.rot) + ey * Math.cos(pd.rot) });
    }
    c.save(); c.translate(pd.x, pd.y); c.rotate(pd.rot);
    c.beginPath(); traceSmoothClosed(c, pts.map((p) => ({ x: p.x - pd.x, y: p.y - pd.y })), 5);
    c.fillStyle = fill; c.fill(); c.clip();
    // 松针扇：从下缘中心向四周放射
    const fxs = [-pd.rx * 0.6, -pd.rx * 0.2, pd.rx * 0.18, pd.rx * 0.55];
    for (let f = 0; f < fxs.length; f += 1) {
      const bx = fxs[f]; const by = pd.ry * 0.45;
      for (let k = 0; k < 7; k += 1) {
        const a = -Math.PI * 0.9 + (k / 6) * Math.PI * 0.8 + (r() - 0.5) * 0.15;
        const len = pd.ry * (1.5 + r() * 0.8);
        c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx + Math.cos(a) * len * 0.5, by + Math.sin(a) * len * 0.5 - 3, bx + Math.cos(a) * len, by + Math.sin(a) * len);
        c.strokeStyle = k % 2 ? light : dark; c.globalAlpha = k % 2 ? 0.85 : 0.6; c.lineWidth = 2.0; c.lineCap = 'round'; c.stroke();
      }
    }
    c.globalAlpha = 1;
    c.beginPath(); c.ellipse(0, pd.ry * 0.7, pd.rx * 0.9, pd.ry * 0.36, 0, 0, TAU); c.fillStyle = 'rgba(30,52,38,0.42)'; c.fill();
    c.restore();
    c.beginPath(); traceSmoothClosed(c, pts, 5); c.strokeStyle = P.ink; c.lineWidth = 4.0; c.lineJoin = 'round'; c.stroke();
  }
  c.restore();
}

function drawSignpost(c, local, gust) {
  const bx = 88; const by = 798;
  c.save();
  // 影
  c.save(); c.globalAlpha = 0.18; c.fillStyle = P.ink; c.beginPath(); c.ellipse(bx + 6, by + 3, 30, 7, 0, 0, TAU); c.fill(); c.restore();
  // 立柱
  c.fillStyle = '#6d4c30'; c.fillRect(bx - 5, by - 190, 10, 192);
  c.strokeStyle = P.ink; c.lineWidth = 3.4; c.strokeRect(bx - 5, by - 190, 10, 192);
  // 高札（木牌）
  const bw = 54; const bh = 112; const bxx = bx - bw / 2 + 4; const byy = by - 204;
  c.fillStyle = '#f0e2c2'; c.fillRect(bxx, byy, bw, bh);
  c.strokeStyle = P.ink; c.lineWidth = 3.6; c.strokeRect(bxx, byy, bw, bh);
  c.strokeStyle = 'rgba(29,27,24,0.6)'; c.lineWidth = 1.5; c.strokeRect(bxx + 5, byy + 5, bw - 10, bh - 10);
  c.fillStyle = P.ink; c.font = '700 26px ' + FONT_ZH_SERIF; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('東', bxx + bw / 2, byy + 28); c.fillText('海', bxx + bw / 2, byy + 56); c.fillText('道', bxx + bw / 2, byy + 84);
  // 小牌：五十三次
  c.fillStyle = '#e8bf4e'; c.fillRect(bx - 22, by - 88, 44, 56);
  c.strokeStyle = P.ink; c.lineWidth = 2.8; c.strokeRect(bx - 22, by - 88, 44, 56);
  c.fillStyle = P.ink; c.font = '700 15px ' + FONT_ZH_SERIF;
  const small = ['五', '十', '三', '次'];
  for (let i = 0; i < 4; i += 1) c.fillText(small[i], bx, by - 76 + i * 13.4);
  // 顶上一截小风幡，随风飘
  const sw = Math.sin(local * 7.5) * 0.25 + gust * 0.5 * Math.sin(local * 15);
  c.save(); c.translate(bx, by - 192); c.rotate(sw);
  c.fillStyle = P.vermilion; c.beginPath(); c.moveTo(0, 0); c.lineTo(34, 4); c.lineTo(28, 13); c.lineTo(0, 12); c.closePath(); c.fill();
  c.strokeStyle = P.ink; c.lineWidth = 2.2; c.stroke();
  c.restore();
  c.restore();
}

function drawTraveler(c, spec, local, gust) {
  const { x, footY, s = 1, mode = 'umbrella', robe = '#2f5b7c', accent = '#e8bf4e', ph = 0 } = spec;
  const shocked = smoothstep(0.15, 0.6, gust);
  const lean = -0.05 - shocked * 0.16 + Math.sin(local * 3 + ph) * 0.015;
  c.save();
  c.translate(x, footY);
  c.scale(s, s);
  c.rotate(lean);
  // 地面影子
  c.save(); c.globalAlpha = 0.2; c.fillStyle = P.ink; c.beginPath(); c.ellipse(0, 2, 30, 6, 0, 0, TAU); c.fill(); c.restore();
  // 双脚（草鞋）
  c.fillStyle = '#3b2f24'; c.strokeStyle = P.ink; c.lineWidth = 2;
  c.beginPath(); c.ellipse(-11, -1, 10, 4.4, 0, 0, TAU); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(9, -1, 10, 4.4, 0, 0, TAU); c.fill(); c.stroke();
  // 下腿
  line(c, [{ x: -8, y: -32 }, { x: -9, y: -4 }], '#d8c6a4', 6.4, 1, false);
  line(c, [{ x: 8, y: -32 }, { x: 9, y: -4 }], '#d8c6a4', 6.4, 1, false);
  // 和服下摆
  const hem = shocked * 6;
  const body = [{ x: -14, y: -104 }, { x: 12, y: -106 }, { x: 22, y: -58 }, { x: 28, y: -26 }, { x: 10, y: -22 }, { x: 0, y: -28 }, { x: -10, y: -22 }, { x: -28, y: -24 }, { x: -22, y: -58 }];
  c.beginPath(); tracePolyline(c, body, true); c.fillStyle = robe; c.fill(); c.strokeStyle = P.ink; c.lineWidth = 3.4; c.lineJoin = 'round'; c.stroke();
  // 衣纹（细纹与斜襟）
  c.save(); c.strokeStyle = 'rgba(244,233,207,0.5)'; c.lineWidth = 1.6; c.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) { c.beginPath(); c.moveTo(-14 + i * 10, -88); c.lineTo(-18 + i * 12, -36); c.stroke(); }
  c.restore();
  c.beginPath(); c.moveTo(-12, -102); c.lineTo(10, -62); c.strokeStyle = P.ink; c.lineWidth = 2.2; c.stroke();
  // 腰带
  c.fillStyle = accent; c.fillRect(-21, -66, 44, 11); c.strokeStyle = P.ink; c.lineWidth = 2.6; c.strokeRect(-21, -66, 44, 11);
  // 头
  c.beginPath(); c.arc(1, -119, 15, 0, TAU); c.fillStyle = '#f0d7b4'; c.fill(); c.strokeStyle = P.ink; c.lineWidth = 3.0; c.stroke();
  // 发髻
  c.beginPath(); c.arc(-3, -131, 6.5, 0, TAU); c.fillStyle = P.ink; c.fill();
  // 表情
  c.fillStyle = P.ink; c.strokeStyle = P.ink; c.lineWidth = 2.2; c.lineCap = 'round';
  if (shocked > 0.3) {
    c.beginPath(); c.arc(-3, -120, 2.1, 0, TAU); c.fill(); c.beginPath(); c.arc(7, -120, 2.1, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(3, -110, 4.2, 5.2, 0, 0, TAU); c.fillStyle = '#5a2b22'; c.fill();
    c.beginPath(); c.moveTo(-9, -126); c.lineTo(-3, -123); c.moveTo(12, -126); c.lineTo(6, -123); c.stroke();
  } else {
    c.beginPath(); c.arc(-3, -120, 1.7, 0, TAU); c.fill(); c.beginPath(); c.arc(7, -120, 1.7, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(-1, -111); c.quadraticCurveTo(3, -109, 7, -111); c.stroke();
  }
  // 根据不同 mode 画伞 / 斗笠 / 指点
  if (mode === 'umbrella') {
    // 纸伞：被风掀翻
    const flip = smoothstep(0.1, 0.55, gust);
    const hand = { x: 17, y: -92 };
    c.save(); c.translate(hand.x, hand.y); c.rotate(-0.38 + flip * 0.9);
    // 伞柄
    c.beginPath(); c.moveTo(0, 14); c.lineTo(0, -74); c.strokeStyle = P.ink; c.lineWidth = 4.2; c.stroke();
    c.beginPath(); c.moveTo(0, 14); c.lineTo(0, -74); c.strokeStyle = '#c59a52'; c.lineWidth = 2.2; c.stroke();
    c.translate(0, -74);
    if (flip < 0.5) {
      // 正常撑开的伞面
      c.beginPath(); c.moveTo(-46, 8); c.quadraticCurveTo(-36, -34, 0, -38); c.quadraticCurveTo(36, -34, 46, 8); c.closePath();
      c.fillStyle = '#c9472c'; c.fill(); c.strokeStyle = P.ink; c.lineWidth = 3.2; c.stroke();
      c.strokeStyle = 'rgba(29,27,24,0.65)'; c.lineWidth = 1.8;
      for (let k = -2; k <= 2; k += 1) { c.beginPath(); c.moveTo(0, -38); c.lineTo(k * 21, 8); c.stroke(); }
      c.beginPath(); c.arc(0, -39, 3.4, 0, TAU); c.fillStyle = P.ink; c.fill();
    } else {
      // 已被吹翻成喇叭状：伞骨朝天
      c.beginPath(); c.moveTo(-48, -30); c.quadraticCurveTo(-30, 12, 0, 16); c.quadraticCurveTo(30, 12, 48, -30);
      c.quadraticCurveTo(30, -14, 0, -10); c.quadraticCurveTo(-30, -14, -48, -30); c.closePath();
      c.fillStyle = '#d5653f'; c.fill(); c.strokeStyle = P.ink; c.lineWidth = 3.2; c.stroke();
      c.strokeStyle = 'rgba(29,27,24,0.8)'; c.lineWidth = 2.2;
      for (let k = -2; k <= 2; k += 1) { c.beginPath(); c.moveTo(0, 16); c.lineTo(k * 21 + (k < 0 ? -4 : 4), -32 - Math.abs(k) * -1); c.stroke(); }
      // 伞骨尖
      c.fillStyle = P.ink; c.beginPath(); c.arc(0, 16, 3.4, 0, TAU); c.fill();
    }
    c.restore();
    // 手臂
    line(c, [{ x: 8, y: -98 }, { x: 20, y: -100 }, { x: 18, y: -92 }], robe, 9, 1, true);
  } else if (mode === 'hat') {
    // 被吹走的旅人斗笠（斗笠本体按 gust 飞离头顶）
    const hx = 1 - gust * (58 + Math.sin(ph) * 12); const hy = -138 - gust * 86;
    c.save(); c.translate(hx, hy); c.rotate(-gust * 1.9 + 0.1); c.scale(1 + gust * 0.15, 1 - gust * 0.12);
    c.beginPath(); c.moveTo(-40, 4); c.quadraticCurveTo(-25, -26, 0, -28); c.quadraticCurveTo(25, -26, 40, 4); c.closePath();
    c.fillStyle = '#e1c074'; c.fill(); c.strokeStyle = P.ink; c.lineWidth = 3.0; c.stroke();
    c.beginPath(); c.moveTo(-40, 4); c.quadraticCurveTo(0, 14, 40, 4); c.stroke();
    c.strokeStyle = 'rgba(29,27,24,0.55)'; c.lineWidth = 1.5;
    for (let k = -2; k <= 2; k += 1) { c.beginPath(); c.moveTo(0, -28); c.lineTo(k * 16, 7); c.stroke(); }
    c.restore();
    // 两手高举
    const armY = -118 - shocked * 16;
    line(c, [{ x: -13, y: -98 }, { x: -26, y: armY }], robe, 9, 1, true);
    line(c, [{ x: 13, y: -100 }, { x: 28, y: armY + 4 }], robe, 9, 1, true);
    c.fillStyle = '#f0d7b4'; c.strokeStyle = P.ink; c.lineWidth = 2.2;
    c.beginPath(); c.arc(-26, armY, 5.2, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.arc(28, armY + 4, 5.2, 0, TAU); c.fill(); c.stroke();
  } else {
    // 指指点点的路人
    line(c, [{ x: -11, y: -96 }, { x: -34, y: -86 - shocked * 6 }, { x: -48, y: -94 }], robe, 9, 1, true);
    c.fillStyle = '#f0d7b4'; c.strokeStyle = P.ink; c.lineWidth = 2.2;
    c.beginPath(); c.arc(-49, -95, 5, 0, TAU); c.fill(); c.stroke();
    line(c, [{ x: 13, y: -96 }, { x: 20, y: -72 }], robe, 8, 1, true);
    // 头戴小草帽
    c.beginPath(); c.moveTo(-17, -127); c.quadraticCurveTo(-10, -144, 1, -145); c.quadraticCurveTo(12, -144, 19, -127); c.closePath();
    c.fillStyle = '#e1c074'; c.fill(); c.strokeStyle = P.ink; c.lineWidth = 2.6; c.stroke();
  }
  // 惊叫符号
  if (shocked > 0.3 && (mode === 'umbrella' || mode === 'hat')) {
    c.save(); c.globalAlpha = shocked; c.fillStyle = P.vermilion; c.font = 'italic 700 21px ' + FONT_EN_SERIF; c.textAlign = 'center';
    const bob = Math.sin(local * 10 + ph) * 3;
    c.fillText('!', 26, -142 + bob); c.fillText('あ', 40, -124 - bob); c.fillText('わ', 49, -104 + bob);
    c.restore();
  }
  c.restore();
}

const TRAVELERS = [
  { x: 140, footY: 868, s: 1.0, mode: 'umbrella', robe: '#245a7e', accent: '#e8bf4e', ph: 0.4 },
  { x: 905, footY: 868, s: 1.0, mode: 'hat', robe: '#6e4a3a', accent: '#8fa65c', ph: 1.8 },
  { x: 968, footY: 866, s: 0.96, mode: 'point', robe: '#3a6b52', accent: '#c8462a', ph: 2.6 },
  { x: -530, footY: 866, s: 0.95, mode: 'umbrella', robe: '#5b4a6a', accent: '#e8bf4e', ph: 3.3 },
  { x: -470, footY: 868, s: 0.95, mode: 'hat', robe: '#2f5b7c', accent: '#d9834a', ph: 4.1 },
  { x: 1730, footY: 866, s: 0.95, mode: 'point', robe: '#7a4a34', accent: '#e8bf4e', ph: 5.0 },
  { x: 1786, footY: 868, s: 0.95, mode: 'hat', robe: '#2f5b7c', accent: '#e8bf4e', ph: 5.7 },
  { x: 2150, footY: 866, s: 0.95, mode: 'umbrella', robe: '#3c5c74', accent: '#e8bf4e', ph: 0.9 },
  { x: -1090, footY: 867, s: 0.95, mode: 'umbrella', robe: '#40597a', accent: '#e8bf4e', ph: 1.1 },
];

function drawTravelers(c, local, gust) {
  // 越靠后（y 越小）越先画；此处都在同一路面上
  for (const spec of TRAVELERS) drawTraveler(c, spec, local, gust);
}

function drawWind(c, local, gust) {
  const strength = 0.3 + 0.7 * gust;
  c.save(); c.lineCap = 'round';
  for (let k = 0; k < 5; k += 1) {
    const speed = 250 + k * 34;
    const x = 1480 - mod(local * speed + k * 455, 2300);
    const y = 520 + (k % 3) * 76 + Math.sin(k * 1.7) * 22;
    const len = 260 + (k % 2) * 80;
    const pts = [];
    for (let i = 0; i <= 12; i += 1) {
      const u = i / 12;
      pts.push({ x: x + u * len, y: y + Math.sin(u * 5.2 + local * 2.2 + k) * (16 + u * 8) });
    }
    // 尾端卷一个涡
    const end = pts[pts.length - 1];
    for (let i = 1; i <= 8; i += 1) {
      const a = i * 0.62; const rr = 6 + i * 2.0;
      pts.push({ x: end.x + Math.sin(a) * rr - i * 1.0, y: end.y - rr + Math.cos(a) * rr * 0.5 });
    }
    c.beginPath(); traceSmoothOpen(c, pts, 5);
    c.strokeStyle = 'rgba(247,241,224,' + (0.72 * strength).toFixed(2) + ')'; c.lineWidth = 5.6 + k * 0.5; c.stroke();
    c.beginPath(); traceSmoothOpen(c, pts, 5);
    c.strokeStyle = 'rgba(29,70,104,' + (0.6 * strength).toFixed(2) + ')'; c.lineWidth = 1.9; c.stroke();
  }
  c.restore();
}

function drawRain(c, local, storm, frontOnly) {
  const wind = 150;
  const groups = [
    { light: true, w: 1.6, color: 'rgba(247,241,224,', alpha: 0.72 },
    { light: true, w: 2.4, color: 'rgba(247,241,224,', alpha: 0.62 },
    { light: false, w: 1.5, color: 'rgba(24,46,66,', alpha: 0.5 },
    { light: false, w: 2.2, color: 'rgba(24,46,66,', alpha: 0.44 },
  ];
  const paths = [[], [], [], []];
  for (let i = 0; i < RAIN_DROPS.length; i += 1) {
    const d = RAIN_DROPS[i];
    if (frontOnly !== d.front) continue;
    if (d.rank > storm) continue;
    const y = mod(d.y0 + local * d.speed, 1080) - 30;
    const x = mod(d.x0 - local * wind, WW) + X0;
    const dxs = -d.len * 0.34;
    const gi = d.light ? (d.w < 1.9 ? 0 : 1) : (d.w < 1.8 ? 2 : 3);
    paths[gi].push(x, y, x + dxs, y + d.len);
  }
  c.save(); c.lineCap = 'round';
  for (let gi = 0; gi < 4; gi += 1) {
    const arr = paths[gi]; if (arr.length === 0) continue;
    const g = groups[gi];
    c.beginPath();
    for (let i = 0; i < arr.length; i += 4) { c.moveTo(arr[i], arr[i + 1]); c.lineTo(arr[i + 2], arr[i + 3]); }
    c.strokeStyle = g.color + (g.alpha * Math.min(1, 0.55 + storm * 0.6)).toFixed(3) + ')';
    c.lineWidth = g.w; c.stroke();
  }
  c.restore();
}

function drawWorld(c, local, t, gust, storm) {
  drawLand(c);
  for (const ft of FIELD_TREES) drawFieldTree(c, ft);
  drawRoad(c);
  for (const h of HUTS) drawHut(c, h, t, gust);
  for (const p of PINES) drawPine(c, p, local, gust, storm);
  drawSignpost(c, local, gust);
  drawTravelers(c, local, gust);
  drawWind(c, local, gust);
  // 近处和纸纤维纹理（整幅木版底）
  const tile = getWashiTile();
  if (tile) {
    const pat = c.createPattern(tile, 'repeat');
    if (pat) { c.save(); c.fillStyle = pat; c.fillRect(X0, 0, WW, 1000); c.restore(); }
  }
}

// ---------------------------------------------------------------------------
// 屏幕固定层：和纸暗角 / 颗粒 / 题签 / 小跋
// ---------------------------------------------------------------------------

function drawScreenAtmosphere(c) {
  c.save();
  const g = c.createRadialGradient(500, 470, 330, 500, 470, 1130);
  g.addColorStop(0, 'rgba(86,62,34,0)'); g.addColorStop(0.68, 'rgba(86,62,34,0.08)'); g.addColorStop(1, 'rgba(66,46,22,0.36)');
  c.fillStyle = g; c.fillRect(VIEW.left, 0, VIEW.width, 1000);
  const top = c.createLinearGradient(0, 0, 0, 96);
  top.addColorStop(0, 'rgba(58,44,24,0.22)'); top.addColorStop(1, 'rgba(58,44,24,0)');
  c.fillStyle = top; c.fillRect(VIEW.left, 0, VIEW.width, 96);
  const bot = c.createLinearGradient(0, 916, 0, 1000);
  bot.addColorStop(0, 'rgba(58,40,20,0)'); bot.addColorStop(1, 'rgba(58,40,20,0.26)');
  c.fillStyle = bot; c.fillRect(VIEW.left, 916, VIEW.width, 84);
  c.restore();
  drawGrain(c, { x: VIEW.left, y: 0, width: VIEW.width, height: 1000 }, { seed: 'ukiyoe-paper-grain-1830', size: 192, alpha: 0.13, dark: '#3b2c17', light: '#fff8e6' });
}

function drawSealSquare(c, cx, cy, size, ch, tone = '#b8361f') {
  c.save();
  c.translate(cx, cy);
  c.beginPath(); traceRoundedRect(c, -size / 2, -size / 2, size, size, 3.4);
  c.fillStyle = tone; c.fill();
  c.strokeStyle = 'rgba(255,240,220,0.72)'; c.lineWidth = 1.6;
  c.beginPath(); traceRoundedRect(c, -size / 2 + 3, -size / 2 + 3, size - 6, size - 6, 2); c.stroke();
  c.fillStyle = '#f7ecd4'; c.font = '700 ' + Math.round(size * 0.58) + 'px ' + FONT_ZH_SERIF;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(ch, 0, size * 0.035);
  c.restore();
}

function drawTitle(c, local) {
  const aIn = smoothstep(0.02, 0.42, local);
  const aOut = 1 - smoothstep(5.58, 5.94, local);
  const alpha = clamp(aIn * aOut, 0, 1);
  if (alpha <= 0.004) return;
  c.save();
  c.globalAlpha = alpha;
  // —— 竖排题签：位于入框/出框的安全区 x∈[356,646]，local 0.5–5.5 全程不被画框滑窗裁切
  const tx = 356; const ty = 20; const tw = 88; const th = 366;
  c.fillStyle = 'rgba(16,24,28,0.28)'; c.fillRect(tx + 4, ty + 5, tw, th);
  const bg = c.createLinearGradient(tx, ty, tx + tw, ty + th);
  bg.addColorStop(0, '#f6ecd2'); bg.addColorStop(0.55, '#efe0bb'); bg.addColorStop(1, '#e3d0a4');
  c.fillStyle = bg; c.fillRect(tx, ty, tw, th);
  // 套色微错位：朱框略偏
  c.strokeStyle = 'rgba(200,70,42,0.65)'; c.lineWidth = 4.4; c.strokeRect(tx + 3.2, ty + 2.2, tw - 7, th - 7);
  c.strokeStyle = P.ink; c.lineWidth = 3.6; c.strokeRect(tx + 1, ty + 1, tw - 2, th - 2);
  c.strokeStyle = P.ink; c.lineWidth = 1.4; c.strokeRect(tx + 8, ty + 8, tw - 16, th - 16);
  // 顶部靛蓝小签头
  c.fillStyle = P.indigo; c.beginPath(); traceRoundedRect(c, tx + 8, ty + 8, tw - 16, 24, 3); c.fill();
  c.fillStyle = '#f3e7cd'; c.font = '600 14px ' + FONT_ZH_SERIF; c.textAlign = 'center'; c.textBaseline = 'middle';
  try { c.letterSpacing = '3px'; } catch (e) { /* 旧浏览器忽略 */ }
  c.fillText('東海道', tx + tw / 2 + 1.5, ty + 21);
  try { c.letterSpacing = '0px'; } catch (e) { /* 旧浏览器忽略 */ }
  // 竖排中文：日本浮世绘
  c.fillStyle = P.ink; c.font = '700 39px ' + FONT_ZH_SERIF; c.textAlign = 'center'; c.textBaseline = 'middle';
  const chars = ['日', '本', '浮', '世', '绘'];
  for (let i = 0; i < chars.length; i += 1) c.fillText(chars[i], tx + tw / 2, ty + 74 + i * 53);
  // 朱印「鹈」
  drawSealSquare(c, tx + tw / 2, ty + th - 27, 32, '鹈');
  // —— 英文题卡（横置于题签右侧，与题签一起落在安全区内）
  const bx = 452; const by = 16; const bw = 194; const bh = 134;
  c.fillStyle = 'rgba(16,24,28,0.24)'; c.beginPath(); traceRoundedRect(c, bx + 4, by + 5, bw, bh, 5); c.fill();
  c.fillStyle = 'rgba(246,236,212,0.96)'; c.beginPath(); traceRoundedRect(c, bx, by, bw, bh, 5); c.fill();
  c.strokeStyle = P.ink; c.lineWidth = 3.0; c.beginPath(); traceRoundedRect(c, bx, by, bw, bh, 5); c.stroke();
  c.strokeStyle = 'rgba(200,70,42,0.7)'; c.lineWidth = 1.4; c.beginPath(); traceRoundedRect(c, bx + 5.5, by + 5.5, bw - 11, bh - 11, 3.5); c.stroke();
  c.fillStyle = P.inkSoft; c.font = '600 11px ' + FONT_ZH_SERIF; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  try { c.letterSpacing = '1.2px'; } catch (e) { /* 旧浏览器忽略 */ }
  c.fillText('東海道 · 旅中図', bx + 12, by + 21);
  try { c.letterSpacing = '0px'; } catch (e) { /* 旧浏览器忽略 */ }
  c.fillStyle = P.ink; c.font = 'italic 700 24px ' + FONT_EN_SERIF;
  c.fillText('Ukiyo-e:', bx + 12, by + 47);
  c.fillText('Tōkaidō', bx + 12, by + 69);
  c.fillText('Road', bx + 12, by + 91);
  c.beginPath(); c.moveTo(bx + 12, by + 100); c.lineTo(bx + bw - 12, by + 100); c.strokeStyle = 'rgba(29,27,24,0.65)'; c.lineWidth = 1.5; c.stroke();
  c.fillStyle = P.vermilion; c.font = '700 19px ' + FONT_EN_SERIF; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillText('1830s', bx + 12, by + 120);
  c.fillStyle = P.inkSoft; c.font = '600 12px ' + FONT_ZH_SERIF; c.fillText('天保年間', bx + 71, by + 119);
  drawSealSquare(c, bx + bw - 23, by + bh - 22, 24, '旅');
  c.restore();
}

function drawGagCaption(c, local) {
  const aIn = smoothstep(2.5, 2.88, local);
  const aOut = 1 - smoothstep(3.7, 4.05, local);
  const alpha = clamp(aIn * aOut, 0, 1);
  if (alpha <= 0.004) return;
  c.save();
  c.globalAlpha = alpha;
  const bx = 356; const by = 884; const bw = 290; const bh = 78;
  c.translate(bx + bw / 2, by + bh / 2); c.rotate(-0.012); c.translate(-(bx + bw / 2), -(by + bh / 2));
  c.fillStyle = 'rgba(14,22,26,0.22)'; c.fillRect(bx + 4, by + 5, bw, bh);
  c.fillStyle = 'rgba(246,236,212,0.95)'; c.fillRect(bx, by, bw, bh);
  c.strokeStyle = P.ink; c.lineWidth = 2.8; c.strokeRect(bx, by, bw, bh);
  c.strokeStyle = 'rgba(200,70,42,0.72)'; c.lineWidth = 1.4; c.strokeRect(bx + 5, by + 5, bw - 10, bh - 10);
  c.fillStyle = P.ink; c.font = '700 22px ' + FONT_ZH_SERIF; c.textAlign = 'left'; c.textBaseline = 'middle';
  c.fillText('骤雨忽至，鹈鹕岿然。', bx + 16, by + 30);
  c.fillStyle = P.inkSoft; c.font = '600 14px ' + FONT_ZH_SERIF;
  c.fillText('通り雨にも、動じない。', bx + 16, by + 56);
  drawSealSquare(c, bx + bw - 22, by + bh - 22, 24, '泰');
  c.restore();
}

// ---------------------------------------------------------------------------
// 入口
// ---------------------------------------------------------------------------

/** 纯函数：把版块 11 画满可视逻辑画幅（舞台已 translate(dx)，pose 已 shift -dx）。 */
export function renderAt(ctx, env) {
  if (!ctx || !env || !env.pose) return;
  const pose = env.pose;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const t = Number.isFinite(env.t) ? env.t : START + local;
  const dx = Number.isFinite(env.dx) ? env.dx : 296.296667 * (3 - local);
  const gag = env.highlight || env.gag || GAG_DEFAULT;
  const gust = gustAt(local, gag);
  const storm = 0.17 + 0.83 * gust;
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 远景视差层（0.42×），横向覆盖 [-1400, 2400]
  withParallax(ctx, { dx }, PARALLAX, (c) => { drawFar(c, local, storm); });
  // 中景、驿站、古松、旅人、东海道驿路（1.0× 世界层）
  drawWorld(ctx, local, t, gust, storm);
  // 远景雨线（在主角之前）
  drawRain(ctx, local, storm, false);
  // 主角：直接使用 env.pose（已平移 -dx），在当前世界 ctx 中即居中
  drawUkiyoHero(ctx, pose, local, gust);
  drawRain(ctx, local, storm, true);
  ctx.restore();
  // 屏幕固定层：和纸暗角 / 颗粒 / 题签 / 小跋
  withScreenSpace(ctx, { dx }, (c) => {
    drawScreenAtmosphere(c);
    drawTitle(c, local);
    drawGagCaption(c, local);
  });
}

// 预热和纸纤维图案（仅浏览器；只依赖固定种子，与时间无关）
if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
  getWashiTile();
}
