/**
 * 版块 3 · 汉画像石拓片 / Han Stone Relief Rubbing（约 100）
 * 浓墨捶拓的宣纸黑底，阴刻白线车马出行队列；鹈鹕自行车混在仪仗正中央。
 */

import {
  TAU, clamp, hash2, lerp, seededRandom, smoothstep, noise1, tracePolyline,
} from '../kit/index.js';
import {
  HAN, carve, carveShape, cloudCurl, cloudUnit, dot, makeMottles, makeRubbingTile, meanderBand, withParallax, withScreen,
} from './han-rubbing.js';
import {
  drawChariot, drawCloudCartouche, drawHanBird, drawMountedRider, drawStandardBearer,
} from './han-procession.js';
import { drawHanHero } from './han-hero.js';

export const meta = { id: 'han', titleZh: '汉画像石拓片', titleEn: 'Han Stone Relief Rubbing', era: '约100' };

const START = 17;
const VIEW = { left: -388.89, right: 1388.89, width: 1777.78, height: 1000, centerX: 500, groundY: 842 };
const WORLD_X0 = -1400;
const WORLD_X1 = 2400;
const WORLD_W = WORLD_X1 - WORLD_X0;
const FONT_HAN = '"LiSu", "STLiti", "FangSong", "STFangsong", "SimSun", serif';
const FONT_EN = '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';
const FONT_EN_SANS = '"Trebuchet MS", "Segoe UI", sans-serif';

// ---------- 静态确定性数据 ----------
let _tile;
let _tileReady = false;
function rubbingTile() {
  if (!_tileReady) { _tileReady = true; _tile = makeRubbingTile(512, 'han-rubbing-tile-100'); }
  return _tile;
}
const MOTTLES = makeMottles('han-mottles-100', 9, WORLD_X0, WORLD_X1, 40, 960);

const FAR_CLOUDS = [
  { x: -1010, y: 310, s: 52, a: 0.36, flip: 1 },
  { x: -720, y: 190, s: 38, a: 0.32, flip: -1 },
  { x: -470, y: 420, s: 46, a: 0.36, flip: 1 },
  { x: -190, y: 280, s: 34, a: 0.3, flip: -1 },
  { x: 92, y: 420, s: 44, a: 0.34, flip: 1 },
  { x: 330, y: 330, s: 34, a: 0.28, flip: -1 },
  { x: 742, y: 300, s: 40, a: 0.32, flip: 1 },
  { x: 905, y: 448, s: 46, a: 0.36, flip: -1 },
  { x: 1150, y: 214, s: 34, a: 0.3, flip: 1 },
  { x: 1400, y: 372, s: 48, a: 0.36, flip: 1 },
  { x: 1670, y: 262, s: 40, a: 0.32, flip: -1 },
  { x: 1930, y: 420, s: 44, a: 0.34, flip: 1 },
  { x: 2200, y: 300, s: 40, a: 0.3, flip: -1 },
];

const FAR_BIRDS = [
  { x: -860, y: 240, s: 0.72, phase: 0.2, flap: 2.1, flip: 1, a: 0.5 },
  { x: -790, y: 282, s: 0.52, phase: 1.3, flap: 2.5, flip: 1, a: 0.42 },
  { x: -545, y: 250, s: 0.62, phase: 2.1, flap: 2.3, flip: 1, a: 0.46 },
  { x: -470, y: 290, s: 0.46, phase: 0.9, flap: 2.6, flip: 1, a: 0.38 },
  { x: -300, y: 190, s: 0.48, phase: 3.0, flap: 2.2, flip: 1, a: 0.4 },
  { x: 138, y: 446, s: 0.44, phase: 1.7, flap: 2.4, flip: 1, a: 0.38 },
  { x: 210, y: 478, s: 0.36, phase: 0.4, flap: 2.8, flip: 1, a: 0.32 },
  { x: 675, y: 190, s: 0.62, phase: 2.6, flap: 2.2, flip: 1, a: 0.46 },
  { x: 760, y: 156, s: 0.48, phase: 1.0, flap: 2.6, flip: 1, a: 0.4 },
  { x: 838, y: 206, s: 0.56, phase: 0.1, flap: 2.3, flip: 1, a: 0.42 },
  { x: 940, y: 150, s: 0.42, phase: 2.0, flap: 2.7, flip: 1, a: 0.36 },
  { x: 1280, y: 280, s: 0.56, phase: 1.5, flap: 2.4, flip: 1, a: 0.42 },
  { x: 1350, y: 322, s: 0.42, phase: 0.6, flap: 2.7, flip: 1, a: 0.36 },
  { x: 1530, y: 210, s: 0.6, phase: 2.9, flap: 2.2, flip: 1, a: 0.44 },
  { x: 1608, y: 246, s: 0.44, phase: 1.2, flap: 2.5, flip: 1, a: 0.38 },
  { x: 2030, y: 250, s: 0.56, phase: 0.3, flap: 2.3, flip: 1, a: 0.42 },
];

function makeCracks() {
  const rnd = seededRandom('han-cracks-100');
  const list = [];
  for (let i = 0; i < 6; i += 1) {
    let x = -360 + rnd() * 1700; let y = 70 + rnd() * 640;
    const pts = [{ x, y }];
    let ang = Math.PI * 0.5 + (rnd() - 0.5) * 0.9;
    for (let k = 0; k < 8; k += 1) {
      ang += (rnd() - 0.5) * 0.75;
      const len = 14 + rnd() * 26;
      x += Math.cos(ang) * len; y += Math.sin(ang) * len;
      pts.push({ x, y });
    }
    list.push({ pts, alpha: 0.18 + rnd() * 0.15, width: 1.2 + rnd() * 0.8 });
  }
  return list;
}
const CRACKS = makeCracks();

// ---------- 世界层 ----------
function drawBase(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, 1000);
  grad.addColorStop(0, '#0b0a09');
  grad.addColorStop(0.42, '#13110f');
  grad.addColorStop(0.78, '#0f0d0c');
  grad.addColorStop(1, '#090807');
  ctx.fillStyle = grad;
  ctx.fillRect(WORLD_X0, 0, WORLD_W, 1000);
  // 大块墨色微差
  for (let i = 0; i < MOTTLES.length; i += 1) {
    const m = MOTTLES[i];
    ctx.save();
    ctx.translate(m.x, m.y); ctx.scale(m.rx, m.ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(232,222,200,' + (m.a * 1.3).toFixed(4) + ')');
    g.addColorStop(0.6, 'rgba(232,222,200,' + (m.a * 0.58).toFixed(4) + ')');
    g.addColorStop(1, 'rgba(232,222,200,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // 捶拓颗粒与石花 tile
  const tile = rubbingTile();
  if (tile) {
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) { ctx.save(); ctx.fillStyle = pat; ctx.fillRect(WORLD_X0, 0, WORLD_W, 1000); ctx.restore(); }
  } else {
    const rnd = seededRandom('han-fallback-speckles');
    ctx.save();
    for (let i = 0; i < 1400; i += 1) {
      const x = WORLD_X0 + rnd() * WORLD_W; const y = rnd() * 1000; const r = 0.4 + rnd() * 1.4;
      ctx.globalAlpha = 0.03 + rnd() * 0.08; ctx.fillStyle = HAN.paper2;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  // 石面裂隙
  for (let i = 0; i < CRACKS.length; i += 1) {
    const cr = CRACKS[i];
    carve(ctx, cr.pts, { width: cr.width, color: HAN.paper3, alpha: cr.alpha, jitter: 0.6, seed: 700 + i });
  }
}

function farRidge(baseY, k) {
  const pts = [];
  for (let x = WORLD_X0; x <= WORLD_X1; x += 36) {
    const y = baseY + 24 * Math.sin(x * 0.0041 + k * 1.9) + 12 * Math.sin(x * 0.0113 + k * 0.7) + 8 * (noise1(x * 0.02, 930 + k) - 0.5);
    pts.push({ x, y });
  }
  return pts;
}
const RIDGE_A = farRidge(486, 0);
const RIDGE_B = farRidge(524, 1);

function drawFar(ctx, t) {
  // 极淡远山脊（阴刻）
  carve(ctx, RIDGE_A, { width: 2.1, color: HAN.paper3, alpha: 0.2, jitter: 1.2, seed: 9101, smooth: false });
  carve(ctx, RIDGE_B, { width: 1.6, color: HAN.paper4, alpha: 0.22, jitter: 1.2, seed: 9102 });
  // 山脊上的短皴
  for (let i = 0; i < 46; i += 1) {
    const x = WORLD_X0 + 60 + i * 80 + (hash2(i, 4, 9110) - 0.5) * 40;
    const baseY = 486 + 24 * Math.sin(x * 0.0041) + 12 * Math.sin(x * 0.0113 + 0.7);
    carve(ctx, [{ x, y: baseY + 4 }, { x: x - 5 - hash2(i, 2, 9110) * 5, y: baseY + 14 + hash2(i, 6, 9110) * 8 }], { width: 1.4, color: HAN.paper4, alpha: 0.2, jitter: 0.4, seed: 9111 + i });
  }
  // 云气
  for (let i = 0; i < FAR_CLOUDS.length; i += 1) {
    const c = FAR_CLOUDS[i];
    const breathe = Math.sin(t * 0.8 + i * 1.3) * 3;
    cloudCurl(ctx, c.x + breathe, c.y + Math.sin(t * 0.6 + i) * 2, c.s * 1.16, { color: HAN.paper2, alpha: Math.min(0.55, c.a * 1.2), width: 2.15, seed: 9200 + i * 5, flip: c.flip });
  }
  // 飞鸟流云：阴刻飞鸟
  for (let i = 0; i < FAR_BIRDS.length; i += 1) {
    const b = FAR_BIRDS[i];
    const flap = 0.45 + 0.55 * Math.abs(Math.sin(t * b.flap + b.phase));
    const bob = Math.sin(t * 1.7 + b.phase) * 5;
    drawHanBird(ctx, b.x + Math.cos(t * 0.5 + b.phase) * 8, b.y + bob, b.s * 1.12, { flap, alpha: Math.min(0.62, b.a * 1.15), color: HAN.paper2, seed: 9300 + i * 10, width: 2.05, flip: b.flip });
  }
}

function drawRoad(ctx, t) {
  const y0 = 842;
  const band = ctx.createLinearGradient(0, y0, 0, 952);
  band.addColorStop(0, 'rgba(46,40,32,0.5)');
  band.addColorStop(0.4, 'rgba(26,22,18,0.32)');
  band.addColorStop(1, 'rgba(10,9,8,0.08)');
  ctx.fillStyle = band; ctx.fillRect(WORLD_X0, y0, WORLD_W, 110);
  // 刀刻地面基准线
  carve(ctx, [{ x: WORLD_X0, y: y0 }, { x: WORLD_X1, y: y0 }], { width: 3.1, color: HAN.paper, alpha: 0.94, jitter: 0.75, seed: 4101 });
  carve(ctx, [{ x: WORLD_X0, y: y0 + 4.4 }, { x: WORLD_X1, y: y0 + 4.4 }], { width: 1.2, color: HAN.paper2, alpha: 0.5, jitter: 0.7, seed: 4102 });
  // 石质横界线（分段、有刀口停顿）
  const strata = [
    { y: 860, w: 1.9, a: 0.64, step: 150, seed: 4110 },
    { y: 878, w: 1.25, a: 0.42, step: 190, seed: 4120 },
    { y: 900, w: 2.05, a: 0.56, step: 215, seed: 4130 },
    { y: 923, w: 1.35, a: 0.4, step: 170, seed: 4140 },
    { y: 943, w: 1.8, a: 0.48, step: 230, seed: 4150 },
  ];
  for (let si = 0; si < strata.length; si += 1) {
    const s = strata[si];
    for (let x = WORLD_X0; x < WORLD_X1; x += s.step) {
      const k = Math.floor(x / s.step);
      const gap = 8 + hash2(k, 3, s.seed) * s.step * 0.2;
      const end = Math.min(WORLD_X1, x + s.step - 8);
      const sa = s.y + (hash2(k, 5, s.seed) - 0.5) * 2.2;
      const sb = s.y + (hash2(k, 7, s.seed) - 0.5) * 2.2;
      carve(ctx, [{ x: x + gap, y: sa }, { x: end, y: sb }], { width: s.w, color: HAN.paper2, alpha: s.a, jitter: 0.9, seed: s.seed + k });
      // 刀口收锋的楔形小凿
      carve(ctx, [{ x: x + gap - 5, y: sa - 2.6 }, { x: x + gap + 3, y: sa }], { width: 1.6, color: HAN.paper2, alpha: s.a * 0.9, jitter: 0.3, seed: s.seed + k + 500 });
    }
  }
  // 石板竖向接缝与刀痕
  for (let x = WORLD_X0; x < WORLD_X1; x += 178) {
    const k = Math.round(x / 178);
    const xx = x + (hash2(k, 2, 4210) - 0.5) * 34;
    const len = 14 + hash2(k, 4, 4210) * 24;
    carve(ctx, [{ x: xx, y: y0 + 4 }, { x: xx + (hash2(k, 7, 4210) - 0.5) * 8, y: y0 + 4 + len }], { width: 1.5, color: HAN.paper2, alpha: 0.5, jitter: 0.5, seed: 4220 + k });
  }
  // 路面短斜凿痕
  for (let i = 0; i < 92; i += 1) {
    const x = WORLD_X0 + 24 + i * 41 + (hash2(i, 2, 4301) - 0.5) * 26;
    const y = 868 + hash2(i, 5, 4301) * 66;
    const len = 5 + hash2(i, 8, 4301) * 8;
    carve(ctx, [{ x, y }, { x: x - len * 0.65, y: y + len }], { width: 1.35, color: HAN.paper2, alpha: 0.34, jitter: 0.3, seed: 4310 + i });
  }
  // 路面重复的云气小纹（汉式装饰）
  for (let k = 0; k < 9; k += 1) {
    const x = -330 + k * 208;
    cloudCurl(ctx, x, 914 + (k % 2) * 8, 11, { color: HAN.paper2, alpha: 0.36, width: 1.35, seed: 4400 + k, tails: false });
  }
}

function drawProcession(ctx, t) {
  const gy = 842;
  // 后队：回头张望的骑吏 + 轺车
  drawMountedRider(ctx, -256, gy, 0.88, { seed: 41, gait: t * 6.8 + 0.4, banner: '汉', lookBack: true, t, alpha: 0.93 });
  drawChariot(ctx, -30, gy, 0.88, { seed: 52, t, gait: t * 6.6 + 1.6, roll: t * 4.2, lookBack: false, banner: '车', alpha: 0.93 });
  // 主车：御者回头围观鹈鹕，马儿亦侧目
  drawChariot(ctx, 995, gy, 1.04, { seed: 63, t, gait: t * 6.4 + 2.2, roll: t * 4.6, lookBack: true, horseLookBack: false, horseScale: 1.02, alpha: 0.97 });
  // 前导：执旗步卒
  drawStandardBearer(ctx, 1338, gy, 0.9, { t, seed: 74, lookBack: true, text: '汉', alpha: 0.95 });
  // 汉式题记：「此何骑也？」
  drawCloudCartouche(ctx, 896, 552, 132, 42, '此何骑也？', { fontSize: 21, seed: 81, alpha: 0.97 });
  // 路面近景小云气（在路上打转）
  cloudCurl(ctx, 470, 884, 14, { color: HAN.paper2, alpha: 0.4, width: 1.4, seed: 4801, tails: false });
  cloudCurl(ctx, 800, 872, 11, { color: HAN.paper2, alpha: 0.32, width: 1.3, seed: 4802, tails: false, flip: -1 });
}

function drawBorders(ctx) {
  // 上边饰
  carve(ctx, [{ x: WORLD_X0, y: 30 }, { x: WORLD_X1, y: 30 }], { width: 2.4, color: HAN.paper2, alpha: 0.85, jitter: 0.8, seed: 5001 });
  carve(ctx, [{ x: WORLD_X0, y: 34 }, { x: WORLD_X1, y: 34 }], { width: 1.1, color: HAN.paper3, alpha: 0.6, jitter: 0.6, seed: 5002 });
  meanderBand(ctx, WORLD_X0, WORLD_X1, 5, 21, { cell: 40, color: HAN.paper2, alpha: 0.74, width: 2.2, seed: 5010 });
  // 上边饰中的云气纹：每隔若干回纹单元嵌一枚卷云
  for (let k = Math.floor(WORLD_X0 / 40) - 1; k <= Math.ceil(WORLD_X1 / 40) + 1; k += 1) {
    if (((k % 9) + 9) % 9 !== 4) continue;
    const x = k * 40;
    ctx.save(); ctx.fillStyle = '#0d0c0a'; ctx.fillRect(x + 1, 4, 39, 24); ctx.restore();
    cloudUnit(ctx, x + 20, 16.5, { color: HAN.paper2, alpha: 0.86, width: 1.85, seed: 5020 + k });
  }
  // 下边饰
  carve(ctx, [{ x: WORLD_X0, y: 952 }, { x: WORLD_X1, y: 952 }], { width: 2.4, color: HAN.paper2, alpha: 0.85, jitter: 0.8, seed: 5003 });
  carve(ctx, [{ x: WORLD_X0, y: 956 }, { x: WORLD_X1, y: 956 }], { width: 1.1, color: HAN.paper3, alpha: 0.6, jitter: 0.6, seed: 5004 });
  meanderBand(ctx, WORLD_X0, WORLD_X1, 966, 21, { cell: 40, color: HAN.paper2, alpha: 0.74, width: 2.2, seed: 5011, flip: true });
  for (let k = Math.floor(WORLD_X0 / 40) - 1; k <= Math.ceil(WORLD_X1 / 40) + 1; k += 1) {
    if (((k % 9) + 9) % 9 !== 7) continue;
    const x = k * 40;
    ctx.save(); ctx.fillStyle = '#0d0c0a'; ctx.fillRect(x + 1, 965, 39, 24); ctx.restore();
    cloudUnit(ctx, x + 20, 976.5, { color: HAN.paper2, alpha: 0.86, width: 1.85, seed: 5120 + k });
  }
  carve(ctx, [{ x: WORLD_X0, y: 994 }, { x: WORLD_X1, y: 994 }], { width: 1.6, color: HAN.paper2, alpha: 0.8, jitter: 0.6, seed: 5005 });
}

// ---------- 屏幕固定层：暗角 / 题卡 ----------
function drawScreenAtmosphere(ctx) {
  ctx.save();
  const g = ctx.createRadialGradient(500, 470, 240, 500, 470, 980);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.68, 'rgba(0,0,0,0.12)');
  g.addColorStop(1, 'rgba(0,0,0,0.46)');
  ctx.fillStyle = g;
  ctx.fillRect(VIEW.left, 0, VIEW.width, 1000);
  ctx.restore();
}

function drawTitle(ctx, local) {
  const fadeIn = smoothstep(0.0, 0.28, local);
  const fadeOut = 1 - smoothstep(5.7, 5.96, local);
  const alpha = clamp(fadeIn * fadeOut, 0, 1);
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const cx = 500; const top = 38; const w = 280; const h = 170;
  const x0 = cx - w / 2; const x1 = cx + w / 2;
  // 碑额底板：浓墨底 + 细密拓纹
  ctx.save();
  const bg = ctx.createLinearGradient(0, top, 0, top + h);
  bg.addColorStop(0, 'rgba(11,10,9,0.94)'); bg.addColorStop(0.55, 'rgba(15,13,11,0.92)'); bg.addColorStop(1, 'rgba(9,8,7,0.94)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(x0 - 8, top + 6); ctx.lineTo(x0 - 1, top); ctx.lineTo(x1 + 1, top); ctx.lineTo(x1 + 8, top + 6);
  ctx.lineTo(x1 + 8, top + h - 6); ctx.lineTo(x1 + 1, top + h); ctx.lineTo(x0 - 1, top + h); ctx.lineTo(x0 - 8, top + h - 6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  // 双重凿边
  carve(ctx, [
    { x: x0 - 4, y: top + 8 }, { x: x0 + 1, y: top + 3 }, { x: x1 - 1, y: top + 3 }, { x: x1 + 4, y: top + 8 },
    { x: x1 + 4, y: top + h - 8 }, { x: x1 - 1, y: top + h - 3 }, { x: x0 + 1, y: top + h - 3 }, { x: x0 - 4, y: top + h - 8 },
  ], { closed: true, width: 2.6, color: HAN.paper, alpha: 0.96, jitter: 0.6, seed: 6101 });
  carve(ctx, [
    { x: x0 + 3, y: top + 10 }, { x: x0 + 3, y: top + h - 10 }, { x: x1 - 3, y: top + h - 10 }, { x: x1 - 3, y: top + 10 }, { x: x0 + 3, y: top + 10 },
  ], { width: 1.1, color: HAN.paper2, alpha: 0.62, jitter: 0.4, seed: 6102 });
  // 四角回纹小钩
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const px = cx + sx * (w / 2 - 10); const py = 38 + h / 2 + sy * (h / 2 - 10);
    carve(ctx, [
      { x: px + sx * 11, y: py }, { x: px + sx * 11, y: py + sy * 11 }, { x: px, y: py + sy * 11 }, { x: px, y: py + sy * 3.5 }, { x: px + sx * 5.5, y: py + sy * 3.5 },
    ], { width: 1.8, color: HAN.paper2, alpha: 0.84, jitter: 0.35, seed: 6120 + sx * 3 + sy });
  }
  // 中文主标题（隶书）
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = '700 39px ' + FONT_HAN;
  try { ctx.letterSpacing = '2px'; } catch { /* 忽略不支持 letterSpacing 的环境 */ }
  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  ctx.fillText('汉画像石拓片', cx + 2.2, top + 66 + 2);
  ctx.fillStyle = HAN.paper;
  ctx.fillText('汉画像石拓片', cx, top + 66);
  try { ctx.letterSpacing = '0px'; } catch { /* */ }
  ctx.restore();
  // 分隔纹：线 + 菱形
  carve(ctx, [{ x: x0 + 28, y: top + 82 }, { x: cx - 15, y: top + 82 }], { width: 1.6, color: HAN.paper2, alpha: 0.82, jitter: 0.3, seed: 6130 });
  carve(ctx, [{ x: cx + 15, y: top + 82 }, { x: x1 - 28, y: top + 82 }], { width: 1.6, color: HAN.paper2, alpha: 0.82, jitter: 0.3, seed: 6131 });
  carveShape(ctx, [{ x: cx, y: top + 77.5 }, { x: cx + 4.6, y: top + 82 }, { x: cx, y: top + 86.5 }, { x: cx - 4.6, y: top + 82 }], { fill: HAN.paper, color: HAN.paper, width: 1.2, smooth: false, jitter: 0.2, seed: 6132 });
  // 英文标题（拉丁衬线小型大写感）
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = '600 15.5px ' + FONT_EN;
  try { ctx.letterSpacing = '1.3px'; } catch { /* */ }
  ctx.fillStyle = HAN.paper2;
  ctx.fillText('HAN STONE RELIEF RUBBING', cx, top + 108);
  try { ctx.letterSpacing = '0px'; } catch { /* */ }
  ctx.restore();
  // 年代与汉印
  ctx.save();
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.font = '600 18px ' + FONT_HAN;
  ctx.fillStyle = HAN.paper;
  ctx.fillText('约 100 年 · 东汉', cx + 34, top + 146);
  ctx.restore();
  // 小印：白文「汉」
  const ss = 30; const sxp = cx + 72; const syp = top + 131;
  ctx.save();
  ctx.fillStyle = 'rgba(15,13,11,0.95)'; ctx.fillRect(sxp, syp, ss, ss);
  ctx.strokeStyle = HAN.paper; ctx.lineWidth = 2.4; ctx.strokeRect(sxp + 1.5, syp + 1.5, ss - 3, ss - 3);
  ctx.fillStyle = HAN.paper; ctx.font = '700 21px ' + FONT_HAN; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('汉', sxp + ss / 2, syp + ss / 2 + 1);
  ctx.restore();

  ctx.restore();
}

// ---------- 入口 ----------
export function renderAt(ctx, env) {
  if (!ctx || !env || !env.pose) return;
  const pose = env.pose;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const t = Number.isFinite(env.t) ? env.t : START + local;
  const dx = Number.isFinite(env.dx) ? env.dx : 296.296667 * (3 - local);
  ctx.save();
  drawBase(ctx);
  withParallax(ctx, dx, 0.42, () => drawFar(ctx, t));
  drawRoad(ctx, t);
  drawProcession(ctx, t);
  drawBorders(ctx);
  ctx.restore();
  // 屏幕固定层（暗角）：切回屏幕逻辑坐标后按固定屏幕坐标绘制。
  withScreen(ctx, dx, () => drawScreenAtmosphere(ctx));
  // 主角：env.pose 已由舞台 setPoseShiftX(-dx) 反向平移，在当前（已 translate(dx)）坐标系中
  // 直接按 pose 绝对坐标绘制即落在屏幕 (500, 842)；切勿再叠加 withScreen 造成双重位移。
  ctx.save();
  drawHanHero(ctx, pose, t, local);
  ctx.restore();
  // 题卡：屏幕固定层，仅依赖 local。
  withScreen(ctx, dx, () => drawTitle(ctx, local));
}