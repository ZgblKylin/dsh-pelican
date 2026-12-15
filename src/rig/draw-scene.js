/**
 * 核心验收入口：暖纸编辑插画背景、滚动路面、接触阴影与鹈鹕 × 自行车分层合成。
 * drawCoreScene 在内部建立 1920×1080 → 逻辑坐标的映射，不依赖任何预览代码。
 */

import {
  TAU, createHalftone, createSpeckles, drawHalftone, drawIsometricLattice, drawSpeckles, hash2, mod,
  traceRoundedRect,
} from '../kit/index.js';
import {
  GROUND_Y, LOGICAL_HEIGHT, LOGICAL_WIDTH, RIG, SCALE, SCROLL_SPEED, VIEW_OFFSET_X,
} from './constants.js';
import { FONT_CJK, FONT_SANS, FONT_SERIF, PALETTE as C } from './palette.js';
import { drawBikeMain, drawFarCrank } from './draw-bike.js';
import { drawLeg, drawPelicanBody } from './draw-pelican.js';
import { paintDebugOverlay } from './draw-debug.js';

const VIEW = { x: -388.89, y: 0, width: 1777.78, height: 1000 };
const PLATE = { x: -360, y: 32, width: 1720, height: 928, radius: 20 };

// 纸纹在模块加载时由固定种子生成一次，之后只读复用，渲染结果保持稳定。
const PAPER_SPECKS = createSpeckles({
  seed: 'pelican-core-paper-2026', count: 520, bounds: VIEW,
  minRadius: 0.35, maxRadius: 1.35, minAlpha: 0.022, maxAlpha: 0.07,
});
const PAPER_FIBERS = createSpeckles({
  seed: 'pelican-core-paper-fibers-2026', count: 130, bounds: VIEW,
  minRadius: 0.45, maxRadius: 0.95, minAlpha: 0.03, maxAlpha: 0.062, minStretch: 5, maxStretch: 11,
});
const HALFTONE = createHalftone({
  x: 1008, y: 62, width: 300, height: 132, spacing: 11.5, maxRadius: 3.0, direction: 'right',
});

function drawHalo(ctx) {
  const cx = 548, cy = 498, r = 322;
  ctx.save();
  const glow = ctx.createRadialGradient(cx, cy, r * 0.84, cx, cy, r + 76);
  glow.addColorStop(0, 'rgba(231, 178, 116, 0.22)');
  glow.addColorStop(1, 'rgba(231, 178, 116, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, r + 76, 0, TAU); ctx.fill();

  const disc = ctx.createRadialGradient(cx - 108, cy - 162, 36, cx, cy, r);
  disc.addColorStop(0, 'rgba(255, 229, 180, 0.94)');
  disc.addColorStop(0.46, 'rgba(245, 201, 142, 0.84)');
  disc.addColorStop(1, 'rgba(224, 163, 102, 0.68)');
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fillStyle = disc; ctx.fill();

  for (const [rr, alpha, width] of [[r - 28, 0.24, 1.2], [r - 88, 0.16, 1.0], [r - 168, 0.1, 1.0], [r - 232, 0.08, 1.0]]) {
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU);
    ctx.strokeStyle = `rgba(126, 81, 44, ${alpha})`; ctx.lineWidth = width; ctx.stroke();
  }
  ctx.strokeStyle = '#8a5b36';
  ctx.save(); ctx.globalAlpha = 0.15; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.72, cy); ctx.lineTo(cx + r * 0.72, cy);
  ctx.moveTo(cx, cy - r * 0.72); ctx.lineTo(cx, cy + r * 0.72);
  ctx.stroke(); ctx.restore();

  ctx.beginPath(); ctx.arc(cx, cy, r + 10, 0, TAU);
  ctx.strokeStyle = 'rgba(119, 79, 45, 0.42)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.save(); ctx.setLineDash([2, 7]);
  ctx.beginPath(); ctx.arc(cx, cy, r + 20, 0, TAU);
  ctx.strokeStyle = 'rgba(119, 79, 45, 0.24)'; ctx.lineWidth = 1.0; ctx.stroke(); ctx.restore();
  for (let i = 0; i < 72; i += 1) {
    const a = (i / 72) * TAU;
    const major = i % 6 === 0;
    const r0 = r + 10, r1 = r + (major ? 25 : 17);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.strokeStyle = major ? 'rgba(105, 71, 42, 0.44)' : 'rgba(105, 71, 42, 0.26)';
    ctx.lineWidth = major ? 1.5 : 1.0; ctx.stroke();
  }
  ctx.restore();
}

function drawPlateTypography(ctx, pose, options = {}) {
  const x = PLATE.x + 36;
  const y = PLATE.y + 56;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(48, 66, 56, 0.76)';
  ctx.font = `600 13px ${FONT_SANS}`;
  ctx.letterSpacing = '2.6px';
  ctx.fillText('PLATE I  ·  RIG STUDY  /  CORE', x, y);
  ctx.letterSpacing = '0px';
  ctx.fillStyle = '#233a32';
  ctx.font = `700 31px ${FONT_CJK}`;
  ctx.fillText('白鹈鹕与自行车', x - 2, y + 43);
  ctx.fillStyle = 'rgba(42, 60, 52, 0.72)';
  ctx.font = `italic 15px ${FONT_SERIF}`;
  ctx.fillText('Pelecanus onocrotalus upon a modern bicycle', x, y + 68);
  ctx.strokeStyle = 'rgba(64, 84, 70, 0.42)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(x, y + 82); ctx.lineTo(x + 176, y + 82); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + 186, y + 82, 2.6, 0, TAU); ctx.fillStyle = C.accent; ctx.fill();

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(48, 66, 56, 0.72)';
  ctx.font = `600 12px ${FONT_SANS}`;
  ctx.letterSpacing = '1.9px';
  ctx.fillText('120 BPM  ·  1 CRANK TURN / SEC', x + PLATE.width - 74, y - 2);
  ctx.fillText('16 SPOKES  ·  ω = v / R', x + PLATE.width - 74, y + 20);
  ctx.letterSpacing = '0px';
  if (options.includeClock !== false) {
    ctx.fillStyle = 'rgba(48, 66, 56, 0.62)';
    ctx.font = `600 13px ${FONT_SANS}`;
    ctx.letterSpacing = '1.5px';
    ctx.fillText('T + ' + pose.t.toFixed(2) + ' s', x + PLATE.width - 74, y + 43);
    ctx.letterSpacing = '0px';
  }
  ctx.restore();
}

/** 版面右上角的动态时间读数：静态背景缓存不包含它，每帧单独重绘。 */
function drawPlateClock(ctx, pose) {
  const x = PLATE.x + 36;
  const y = PLATE.y + 56;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(48, 66, 56, 0.62)';
  ctx.font = `600 13px ${FONT_SANS}`;
  ctx.letterSpacing = '1.5px';
  ctx.fillText('T + ' + pose.t.toFixed(2) + ' s', x + PLATE.width - 74, y + 43);
  ctx.restore();
}

function roadBandGeometry(pose) {
  return { top: pose.groundY, bottom: PLATE.y + PLATE.height, x0: PLATE.x, x1: PLATE.x + PLATE.width };
}

/** 路面静态底带：底色渐变与上沿受光条，可写入静态背景缓存。 */
function drawRoadBase(ctx, pose) {
  const { top, bottom, x0, x1 } = roadBandGeometry(pose);
  const groundGradient = ctx.createLinearGradient(0, top, 0, bottom);
  groundGradient.addColorStop(0, '#e5d3af');
  groundGradient.addColorStop(0.36, '#dbc49d');
  groundGradient.addColorStop(1, '#c9ae85');
  ctx.fillStyle = groundGradient;
  ctx.fillRect(x0, top, x1 - x0, bottom - top);
  ctx.fillStyle = 'rgba(255, 248, 228, 0.52)';
  ctx.fillRect(x0, top, x1 - x0, 2.6);
}

/** 路面上随时间卷动的标记与基准线；标记世界坐标 x = k·period − SCROLL_SPEED·t。 */
function drawRoadMarkersInner(ctx, pose) {
  const { top, x0, x1 } = roadBandGeometry(pose);
  const offset = -SCROLL_SPEED * pose.t;
  // 赛道中线短划
  const dashPeriod = 52;
  let dash = Math.floor((x0 - offset) / dashPeriod) - 1;
  for (; dash * dashPeriod + offset < x1 + dashPeriod; dash += 1) {
    const dx = dash * dashPeriod + offset;
    ctx.beginPath(); traceRoundedRect(ctx, dx, 904, 19, 3, 1.5);
    ctx.fillStyle = 'rgba(76, 82, 63, 0.27)'; ctx.fill();
  }

  // 每半秒经过一个基准刻度的世界标记，用来对照轮速与无打滑关系
  const period = SCROLL_SPEED / 2;
  const kStart = Math.floor((x0 - offset) / period) - 1;
  const kEnd = Math.ceil((x1 - offset) / period) + 1;
  for (let k = kStart; k <= kEnd; k += 1) {
    const wx = k * period + offset;
    const major = mod(k, 4) === 0;
    ctx.strokeStyle = major ? 'rgba(42, 59, 49, 0.56)' : 'rgba(42, 59, 49, 0.33)';
    ctx.lineWidth = major ? 1.8 : 1.15; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(wx, top); ctx.lineTo(wx, top + (major ? 22 : 13)); ctx.stroke();
    if (major) {
      ctx.save(); ctx.translate(wx, top + 31); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(196, 150, 76, 0.88)'; ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
      ctx.strokeStyle = 'rgba(96, 68, 30, 0.55)'; ctx.lineWidth = 1; ctx.strokeRect(-3.2, -3.2, 6.4, 6.4);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(wx, top + 26, 1.8, 0, TAU);
      ctx.fillStyle = 'rgba(176, 133, 70, 0.68)'; ctx.fill();
    }
    // 石子与草丛：按世界格点哈希，卷动时随同一偏移平移
    for (let j = 0; j < 2; j += 1) {
      const h1 = hash2(k, j * 2 + 1, 4217);
      const h2 = hash2(k, j * 2 + 2, 4217);
      const h3 = hash2(k, j * 2 + 11, 4217);
      const px = wx + (0.15 + h1 * 0.7) * period;
      const py = top + 46 + h2 * 62;
      const rx = 1.6 + h3 * 2.2;
      ctx.save(); ctx.translate(px, py); ctx.rotate((h1 - 0.5) * 0.8);
      ctx.beginPath(); ctx.ellipse(0, 0, rx * 1.35, rx * 0.8, 0, 0, TAU);
      ctx.fillStyle = 'rgba(91, 72, 47, 0.28)'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(-rx * 0.25, -rx * 0.24, rx * 0.52, rx * 0.28, 0, 0, TAU);
      ctx.fillStyle = 'rgba(255, 242, 210, 0.42)'; ctx.fill();
      ctx.restore();
    }
    const tuft = hash2(k, 73, 991);
    if (tuft > 0.55) {
      const gx = wx + (0.3 + tuft * 0.36) * period;
      const gy = top + 86 + hash2(k, 79, 991) * 20;
      ctx.strokeStyle = 'rgba(82, 98, 68, 0.56)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
      for (let j = -1; j <= 1; j += 1) {
        ctx.beginPath();
        ctx.moveTo(gx + j * 3.4, gy);
        ctx.quadraticCurveTo(gx + j * 5.2, gy - 7, gx + j * 7 + j * tuft * 2, gy - 12 - Math.abs(j) * 2);
        ctx.stroke();
      }
    }
  }
  // 地面基准线
  ctx.fillStyle = 'rgba(33, 48, 40, 0.86)';
  ctx.fillRect(x0, top - 1.2, x1 - x0, 2.4);
  ctx.fillStyle = 'rgba(33, 48, 40, 0.16)';
  ctx.fillRect(x0, top - 3.4, x1 - x0, 2.2);
}

/** 滚动路面完整直绘：裁剪到路面矩形后依次画静态底带与动态标记。 */
function drawRoad(ctx, pose) {
  const { top, bottom, x0, x1 } = roadBandGeometry(pose);
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, top, x1 - x0, bottom - top); ctx.clip();
  drawRoadBase(ctx, pose);
  drawRoadMarkersInner(ctx, pose);
  ctx.restore();
}

/** 静态背景已缓存时独立重绘动态路面标记：裁剪到版面圆角与路面矩形。 */
export function drawRoadMarkers(ctx, pose) {
  const { top, bottom, x0, x1 } = roadBandGeometry(pose);
  ctx.save();
  ctx.beginPath(); traceRoundedRect(ctx, PLATE.x, PLATE.y, PLATE.width, PLATE.height, PLATE.radius); ctx.clip();
  ctx.beginPath(); ctx.rect(x0, top, x1 - x0, bottom - top); ctx.clip();
  drawRoadMarkersInner(ctx, pose);
  ctx.restore();
}

/** 画背景（纸底、圆盘、等距暗纹、版面字样与可选滚动路面）。 */
export function drawBackground(ctx, pose, options = {}) {
  const showRoad = options.showRoad !== false;
  const staticLayer = options.staticLayer === true;
  const baseGradient = ctx.createLinearGradient(0, 0, 0, 1000);
  baseGradient.addColorStop(0, '#f6eedc');
  baseGradient.addColorStop(0.55, '#f0e4cc');
  baseGradient.addColorStop(1, '#e7d5b4');
  ctx.save();
  ctx.fillStyle = baseGradient;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height);
  drawSpeckles(ctx, PAPER_SPECKS, '#6f5030', 0.9);
  drawSpeckles(ctx, PAPER_FIBERS, '#7a5a33', 0.85);

  // 画心灵感：大块暖色圆盘、刻度环与等距暗格
  ctx.save();
  ctx.shadowColor = 'rgba(70, 48, 24, 0.24)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
  ctx.beginPath(); traceRoundedRect(ctx, PLATE.x, PLATE.y, PLATE.width, PLATE.height, PLATE.radius);
  ctx.fillStyle = '#f5ecd9'; ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath(); traceRoundedRect(ctx, PLATE.x, PLATE.y, PLATE.width, PLATE.height, PLATE.radius); ctx.clip();
  const plateGradient = ctx.createLinearGradient(0, PLATE.y, 0, PLATE.y + PLATE.height);
  plateGradient.addColorStop(0, '#faf3e4'); plateGradient.addColorStop(0.55, '#f3e9d5'); plateGradient.addColorStop(1, '#ebdcc1');
  ctx.fillStyle = plateGradient;
  ctx.fillRect(PLATE.x, PLATE.y, PLATE.width, PLATE.height);
  const warm = ctx.createRadialGradient(330, 330, 40, 330, 330, 820);
  warm.addColorStop(0, 'rgba(255, 248, 229, 0.74)'); warm.addColorStop(0.55, 'rgba(255, 244, 218, 0.2)'); warm.addColorStop(1, 'rgba(255, 244, 218, 0)');
  ctx.fillStyle = warm; ctx.fillRect(PLATE.x, PLATE.y, PLATE.width, PLATE.height);
  drawHalo(ctx);
  drawIsometricLattice(ctx, { x: PLATE.x, y: PLATE.y, width: PLATE.width, height: (showRoad ? pose.groundY : PLATE.y + PLATE.height) - PLATE.y }, { spacing: 96, color: '#7f6240', alpha: 0.055, lineWidth: 1 });
  drawSpeckles(ctx, PAPER_SPECKS, '#6f5030', 0.8);
  drawSpeckles(ctx, PAPER_FIBERS, '#7a5a33', 0.8);
  drawHalftone(ctx, HALFTONE, '#8a6039', 0.16);
  drawPlateTypography(ctx, pose, { includeClock: !staticLayer });
  if (showRoad) {
    if (staticLayer) {
      // 与直绘路径使用同一路面矩形裁剪，保证缓存位图与逐帧直绘逐像素一致。
      const { top, bottom, x0, x1 } = roadBandGeometry(pose);
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, top, x1 - x0, bottom - top); ctx.clip();
      drawRoadBase(ctx, pose);
      ctx.restore();
    } else {
      drawRoad(ctx, pose);
    }
  }
  ctx.restore();

  // 版面边框与四角套准标记
  ctx.save();
  ctx.beginPath(); traceRoundedRect(ctx, PLATE.x, PLATE.y, PLATE.width, PLATE.height, PLATE.radius);
  ctx.strokeStyle = 'rgba(88, 66, 42, 0.56)'; ctx.lineWidth = 1.7; ctx.stroke();
  ctx.beginPath(); traceRoundedRect(ctx, PLATE.x + 7, PLATE.y + 7, PLATE.width - 14, PLATE.height - 14, PLATE.radius - 5);
  ctx.strokeStyle = 'rgba(114, 88, 58, 0.28)'; ctx.lineWidth = 1.0; ctx.stroke();
  ctx.strokeStyle = 'rgba(70, 58, 42, 0.45)'; ctx.lineWidth = 1.15; ctx.lineCap = 'round';
  for (const [mx, my] of [[-368, 22], [1352, 22], [-368, 970], [1352, 970]]) {
    ctx.beginPath(); ctx.moveTo(mx - 8, my); ctx.lineTo(mx + 8, my); ctx.moveTo(mx, my - 8); ctx.lineTo(mx, my + 8); ctx.stroke();
  }
  const swatches = ['#1a4d40', '#d2a95c', '#ba6b37', '#f4b356', '#243440'];
  swatches.forEach((color, i) => {
    ctx.beginPath(); ctx.arc(PLATE.x + 22 + i * 15, 15, 3.6, 0, TAU); ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = 'rgba(40, 45, 35, 0.35)'; ctx.lineWidth = 1; ctx.stroke();
  });
  ctx.fillStyle = 'rgba(44, 58, 50, 0.78)';
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.font = `600 13.5px ${FONT_CJK}`;
  ctx.letterSpacing = '1.2px';
  ctx.fillText('图版 I  —  白鹈鹕与现代自行车：共享骨架核心预览', PLATE.x + 4, 982);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(44, 58, 50, 0.62)';
  ctx.font = `500 12px ${FONT_SANS}`;
  ctx.letterSpacing = '1.1px';
  ctx.fillText('SCROLL 296.30 px/s   ·   WHEEL R 118   ·   CRANK 1.00 s   ·   BOB ±1.25', PLATE.x + PLATE.width - 4, 982);
  ctx.letterSpacing = '0px'; ctx.textAlign = 'left';
  ctx.restore();
  ctx.restore();
}

/** 尾流风线：贴在主角身后的轻量速度感提示，随踩踏与起伏轻微摆动。 */
function drawMotionWisps(ctx, pose) {
  const crank = pose.crankAngle;
  const specs = [
    { x0: 150, y0: 432, x1: 264, y1: 422, bend: -10, w: 2.6, alpha: 0.46, k: 0 },
    { x0: 108, y0: 468, x1: 246, y1: 458, bend: -12, w: 2.1, alpha: 0.38, k: 1.4 },
    { x0: 172, y0: 520, x1: 278, y1: 514, bend: -8, w: 2.4, alpha: 0.42, k: 2.6 },
    { x0: 132, y0: 566, x1: 252, y1: 560, bend: -10, w: 2.0, alpha: 0.32, k: 3.5 },
  ];
  ctx.save();
  ctx.lineCap = 'round';
  for (const spec of specs) {
    const shiftX = 3.2 * Math.sin(crank + spec.k);
    const shiftY = pose.bob * 0.4 + 2.2 * Math.cos(crank + spec.k * 0.9);
    const x0 = spec.x0 + shiftX, x1 = spec.x1 + shiftX;
    const y0 = spec.y0 + shiftY, y1 = spec.y1 + shiftY;
    const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
    gradient.addColorStop(0, 'rgba(112, 88, 58, 0)');
    gradient.addColorStop(0.25, `rgba(112, 88, 58, ${spec.alpha})`);
    gradient.addColorStop(0.72, `rgba(112, 88, 58, ${spec.alpha * 0.8})`);
    gradient.addColorStop(1, 'rgba(112, 88, 58, 0)');
    ctx.strokeStyle = gradient; ctx.lineWidth = spec.w;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + spec.bend, x1, y1);
    ctx.stroke();
  }
  ctx.restore();
}

/** 地面接触阴影：整车下方柔影 + 两个轮胎接地点的小暗斑，全部基于 pose 的接触点。 */
export function drawGroundShadow(ctx, pose) {
  const rear = pose.bike.rearWheel.contact;
  const front = pose.bike.frontWheel.contact;
  ctx.save();
  ctx.beginPath(); traceRoundedRect(ctx, PLATE.x, PLATE.y, PLATE.width, PLATE.height, PLATE.radius); ctx.clip();
  const cx = (rear.x + front.x) / 2 + 10;
  ctx.save(); ctx.translate(cx, pose.groundY + 5.5); ctx.scale(236, 12.5);
  const soft = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  soft.addColorStop(0, 'rgba(38, 41, 27, 0.3)'); soft.addColorStop(0.55, 'rgba(38, 41, 27, 0.16)'); soft.addColorStop(1, 'rgba(38, 41, 27, 0)');
  ctx.fillStyle = soft; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
  ctx.restore();
  for (const contact of [rear, front]) {
    ctx.save(); ctx.translate(contact.x, pose.groundY + 2.2); ctx.scale(44, 5.2);
    const spot = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    spot.addColorStop(0, 'rgba(28, 31, 21, 0.42)'); spot.addColorStop(0.6, 'rgba(28, 31, 21, 0.18)'); spot.addColorStop(1, 'rgba(28, 31, 21, 0)');
    ctx.fillStyle = spot; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// 静态背景缓存：纸纹、光晕、等距暗格、版面字样与边框完全不随 t 变化。首帧按 showRoad
// 变体惰性渲染到 1920×1080 离屏位图，之后每帧只做一次 drawImage；动态时间、滚动标记、
// 风线、阴影、车体与所有鹈鹕层仍逐帧重绘。仅真实浏览器画布启用，纯 Node 模拟 ctx 回退
// 到逐帧矢量直绘路径。
const STATIC_LAYER_WIDTH = 1920;
const STATIC_LAYER_HEIGHT = 1080;
const STATIC_POSE = { t: 0, groundY: GROUND_Y };
const staticLayers = { road: undefined, noRoad: undefined };
// 右上角动态时间读数的清除矩形（设备像素，源与目标 1:1 对齐），覆盖至 4 位秒数。
const CLOCK_PATCH = { sx: 1735, sy: 122, sw: 130, sh: 34 };

function isRealCanvasContext(ctx) {
  if (!ctx || typeof ctx.drawImage !== 'function' || !ctx.canvas) return false;
  try {
    if (typeof HTMLCanvasElement === 'function' && ctx.canvas instanceof HTMLCanvasElement) return true;
    if (typeof OffscreenCanvas === 'function' && ctx.canvas instanceof OffscreenCanvas) return true;
  } catch (error) {
    return false;
  }
  return false;
}

function createStaticLayer(showRoad) {
  let surface = null;
  let layer = null;
  try {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      surface = document.createElement('canvas');
      surface.width = STATIC_LAYER_WIDTH;
      surface.height = STATIC_LAYER_HEIGHT;
      layer = surface.getContext('2d');
    } else if (typeof OffscreenCanvas === 'function') {
      surface = new OffscreenCanvas(STATIC_LAYER_WIDTH, STATIC_LAYER_HEIGHT);
      layer = surface.getContext('2d');
    }
  } catch (error) {
    layer = null;
  }
  if (!layer) return null;
  try {
    layer.save();
    layer.scale(SCALE, SCALE);
    layer.translate(VIEW_OFFSET_X, 0);
    drawBackground(layer, STATIC_POSE, { showRoad, staticLayer: true });
    layer.restore();
    return surface;
  } catch (error) {
    return null;
  }
}

function getStaticLayer(showRoad) {
  const key = showRoad ? 'road' : 'noRoad';
  if (staticLayers[key] === undefined) {
    staticLayers[key] = createStaticLayer(showRoad) || null;
  }
  return staticLayers[key];
}

/*
 * 绘制完整的 1920×1080 核心验收画面。
 * options.debug 叠加骨架调试层；options.showRoad（默认 true）控制滚动路面的绘制；
 * options.staticBackground（默认 true）在真实浏览器画布上启用静态背景缓存，false 强制逐帧矢量直绘。
 */
export function drawCoreScene(ctx, pose, options = {}) {
  if (!ctx || typeof ctx.save !== 'function') throw new TypeError('drawCoreScene 需要 CanvasRenderingContext2D');
  if (!pose || !pose.bike || !pose.pelican) throw new TypeError('drawCoreScene 需要 computePose(t) 返回的 pose');
  const debug = Boolean(options.debug);
  const showRoad = options.showRoad !== false;
  const outer = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  const deviceAligned = !outer || (Math.abs(outer.a - 1) < 1e-9 && Math.abs(outer.d - 1) < 1e-9
    && Math.abs(outer.b) < 1e-9 && Math.abs(outer.c) < 1e-9 && Math.abs(outer.e) < 1e-9 && Math.abs(outer.f) < 1e-9);
  ctx.save();
  ctx.scale(SCALE, SCALE);
  ctx.translate(VIEW_OFFSET_X, 0);
  ctx.beginPath();
  ctx.rect(-VIEW_OFFSET_X, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  ctx.clip();
  const staticLayer = options.staticBackground !== false && isRealCanvasContext(ctx)
    ? getStaticLayer(showRoad)
    : null;
  if (staticLayer) {
    if (deviceAligned) {
      // 外层变换为恒等时在设备像素上 1:1 拷贝缓存位图，避免逻辑坐标缩放带来的重采样开销。
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(staticLayer, 0, 0, STATIC_LAYER_WIDTH, STATIC_LAYER_HEIGHT);
      // 先用缓存位图恢复时间读数所在的小矩形，再绘制当前时间，避免旧数字残留。
      ctx.drawImage(
        staticLayer, CLOCK_PATCH.sx, CLOCK_PATCH.sy, CLOCK_PATCH.sw, CLOCK_PATCH.sh,
        CLOCK_PATCH.sx, CLOCK_PATCH.sy, CLOCK_PATCH.sw, CLOCK_PATCH.sh,
      );
      ctx.restore();
    } else {
      // 1920×1080 位图源映射回逻辑坐标：1.08 倍映射后恰好覆盖整幅画布。
      ctx.drawImage(
        staticLayer, 0, 0, STATIC_LAYER_WIDTH, STATIC_LAYER_HEIGHT,
        -VIEW_OFFSET_X, 0, STATIC_LAYER_WIDTH / SCALE, STATIC_LAYER_HEIGHT / SCALE,
      );
      ctx.drawImage(
        staticLayer, CLOCK_PATCH.sx, CLOCK_PATCH.sy, CLOCK_PATCH.sw, CLOCK_PATCH.sh,
        CLOCK_PATCH.sx / SCALE - VIEW_OFFSET_X, CLOCK_PATCH.sy / SCALE, CLOCK_PATCH.sw / SCALE, CLOCK_PATCH.sh / SCALE,
      );
    }
    drawPlateClock(ctx, pose);
    if (showRoad) drawRoadMarkers(ctx, pose);
  } else {
    drawBackground(ctx, pose, { showRoad });
  }
  drawMotionWisps(ctx, pose);
  drawGroundShadow(ctx, pose);
  // 深度顺序（远→近）：远侧曲柄/踏板 → 远侧腿 → 车体（轮组/车架/坐垫/把组/传动/近侧曲柄踏板）
  // → 近侧腿 → 鹈鹕主体。远侧腿用暗橙配色，并被车轮、车架、牙盘、链条与近侧部件自然遮挡。
  drawFarCrank(ctx, pose);
  drawLeg(ctx, pose.pelican.legs.far, { far: true });
  drawBikeMain(ctx, pose);
  drawLeg(ctx, pose.pelican.legs.near, { far: false });
  drawPelicanBody(ctx, pose);
  if (debug) paintDebugOverlay(ctx, pose, options);
  ctx.restore();
}
