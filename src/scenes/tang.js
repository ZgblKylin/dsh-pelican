/**
 * 版块 4 · 唐代白描 / Tang Baimiao Line Drawing（约 750）
 * 泛古黄绢本上的兰叶描 / 高古游丝描：盛唐重檐殿宇、祥云、垂柳、彩带，
 * 鹈鹕与车架长飘带「天衣飞扬、满壁风动」，车轮带起卷云墨韵。
 */

import { TAU, clamp, hash2, lerp, seededRandom, smoothstep, tracePolyline } from '../kit/index.js';
import {
  TANG, FONT_TANG_EN, FONT_TANG_ZH, brushStroke, cloudTang, drawSeal, ellipsePts, inkLeaf, inkLine, inkShape,
  makeSilkTile, withParallax, withScreen,
} from './tang-ink.js';
import {
  drawAllWillows, drawPetals, drawSwallow, drawTangHall, drawTangRoad, drawTangStreamer,
} from './tang-scenery.js';
import { drawTangHero } from './tang-hero.js';

export const meta = { id: 'tang', titleZh: '唐代白描', titleEn: 'Tang Baimiao Line Drawing', era: '约750' };

const START = 23;
const VIEW = { left: -388.89, right: 1388.89, width: 1777.78, height: 1000, centerX: 500, groundY: 842 };
const WORLD_X0 = -1400;
const WORLD_X1 = 2400;
const WORLD_W = WORLD_X1 - WORLD_X0;

// ---------- 静态确定性数据 ----------
let _silkTile;
let _silkReady = false;
function silkTile() {
  if (!_silkReady) { _silkReady = true; _silkTile = makeSilkTile(256, 'tang-silk-tile-750'); }
  return _silkTile;
}

function makeStains() {
  const rnd = seededRandom('tang-stains-750');
  const list = [];
  for (let i = 0; i < 16; i += 1) {
    list.push({
      x: -700 + rnd() * 2200, y: 40 + rnd() * 900,
      rx: 50 + rnd() * 150, ry: 28 + rnd() * 80, a: 0.035 + rnd() * 0.055, rot: rnd() * Math.PI,
      light: rnd() < 0.35,
    });
  }
  return list;
}
const STAINS = makeStains();

const FAR_CLOUDS = [
  { x: -700, y: 300, s: 46, a: 0.42, flip: 1 },
  { x: -360, y: 210, s: 36, a: 0.36, flip: -1 },
  { x: -90, y: 400, s: 42, a: 0.4, flip: 1 },
  { x: 210, y: 190, s: 34, a: 0.33, flip: -1 },
  { x: 860, y: 190, s: 36, a: 0.34, flip: 1 },
  { x: 1040, y: 380, s: 44, a: 0.4, flip: -1 },
  { x: 1290, y: 170, s: 38, a: 0.36, flip: 1 },
  { x: 1640, y: 330, s: 48, a: 0.42, flip: 1 },
  { x: 1980, y: 220, s: 40, a: 0.36, flip: -1 },
  { x: 300, y: 560, s: 30, a: 0.3, flip: 1 },
  { x: 1200, y: 580, s: 34, a: 0.32, flip: -1 },
];

function ridgeLine(baseY, amp, k) {
  const pts = [];
  for (let x = WORLD_X0; x <= WORLD_X1; x += 40) {
    pts.push({
      x,
      y: baseY - amp * Math.sin(x * 0.0041 + k * 1.7) - amp * 0.42 * Math.sin(x * 0.0113 + k * 0.6) - 6 * Math.sin(x * 0.021 + k),
    });
  }
  return pts;
}
const FAR_RIDGE_A = ridgeLine(610, 26, 0.3);
const FAR_RIDGE_B = ridgeLine(582, 17, 1.7);

function drawSilkBase(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, 1000);
  grad.addColorStop(0, '#e2d0ab');
  grad.addColorStop(0.34, '#dbc69f');
  grad.addColorStop(0.66, '#d2bb92');
  grad.addColorStop(1, '#c3a97e');
  ctx.fillStyle = grad;
  ctx.fillRect(WORLD_X0, 0, WORLD_W, 1000);
  // 温润的受光与陈旧水渍
  const glow = ctx.createRadialGradient(520, 420, 60, 520, 420, 900);
  glow.addColorStop(0, 'rgba(255,246,220,0.30)');
  glow.addColorStop(0.55, 'rgba(255,244,212,0.1)');
  glow.addColorStop(1, 'rgba(255,244,212,0)');
  ctx.fillStyle = glow; ctx.fillRect(WORLD_X0, 0, WORLD_W, 1000);
  for (let i = 0; i < STAINS.length; i += 1) {
    const s = STAINS[i];
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot); ctx.scale(s.rx, s.ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    if (s.light) { g.addColorStop(0, 'rgba(255,242,212,' + s.a.toFixed(4) + ')'); g.addColorStop(1, 'rgba(255,242,212,0)'); }
    else { g.addColorStop(0, 'rgba(126,92,44,' + s.a.toFixed(4) + ')'); g.addColorStop(0.6, 'rgba(126,92,44,' + (s.a * 0.45).toFixed(4) + ')'); g.addColorStop(1, 'rgba(126,92,44,0)'); }
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // 绢本经纬
  const tile = silkTile();
  if (tile) {
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) { ctx.save(); ctx.fillStyle = pat; ctx.fillRect(WORLD_X0, 0, WORLD_W, 1000); ctx.restore(); }
  } else {
    ctx.save();
    for (let y = 0; y < 1000; y += 4) {
      ctx.strokeStyle = y % 8 === 0 ? 'rgba(255,244,214,0.08)' : 'rgba(86,62,30,0.06)';
      ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(WORLD_X0, y); ctx.lineTo(WORLD_X1, y); ctx.stroke();
    }
    for (let x = WORLD_X0; x < WORLD_X1; x += 5) {
      ctx.strokeStyle = 'rgba(88,64,32,0.04)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1000); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPagoda(ctx, cx, baseY, h, o = {}) {
  const { alpha = 0.55, color = TANG.inkLight } = o;
  ctx.save();
  const tiers = 4;
  for (let i = 0; i < tiers; i += 1) {
    const k = i / tiers;
    const y = baseY - k * h * 0.78;
    const halfW = 42 - i * 6.5;
    // 塔身
    inkLine(ctx, [{ x: cx - halfW * 0.42, y }, { x: cx - halfW * 0.42, y: y - h * 0.16 }], { width: 1.6, color, alpha: alpha * 0.8 });
    inkLine(ctx, [{ x: cx + halfW * 0.42, y }, { x: cx + halfW * 0.42, y: y - h * 0.16 }], { width: 1.6, color, alpha: alpha * 0.8 });
    inkLine(ctx, [{ x: cx - 5, y: y - h * 0.06 }, { x: cx - 5, y: y - h * 0.12 }], { width: 1.4, color, alpha: alpha * 0.7 });
    // 塔檐
    const ey = y - h * 0.15;
    brushStroke(ctx, [{ x: cx - halfW, y: ey - 4 }, { x: cx - halfW * 0.5, y: ey - 1 }, { x: cx, y: ey + 1 }, { x: cx + halfW * 0.5, y: ey - 1 }, { x: cx + halfW, y: ey - 4 }], { width: 2.2, color, alpha: alpha * 0.85, min: 0.3, power: 0.45, perSegment: 5 });
    inkLine(ctx, [{ x: cx - halfW * 0.82, y: ey + 2 }, { x: cx + halfW * 0.82, y: ey + 2 }], { width: 1.2, color, alpha: alpha * 0.6 });
  }
  const topY = baseY - h * 0.78 - h * 0.17;
  brushStroke(ctx, [{ x: cx, y: topY + 8 }, { x: cx, y: topY - 22 }], { width: 2.2, color, alpha: alpha * 0.85, min: 0.3, power: 0.5 });
  ctx.restore();
}

function drawFar(ctx, t) {
  // 淡墨远山与雾带
  for (let i = 0; i < 2; i += 1) {
    const pts = i === 0 ? FAR_RIDGE_A : FAR_RIDGE_B;
    inkShape(ctx, pts.concat([{ x: WORLD_X1, y: 760 }, { x: WORLD_X0, y: 760 }]), {
      fill: i === 0 ? 'rgba(118, 104, 70, 0.07)' : 'rgba(108, 92, 62, 0.06)', stroke: null, alpha: 0.9, smooth: false,
    });
    brushStroke(ctx, pts, { width: i === 0 ? 2.7 : 2.1, color: TANG.inkMid, alpha: i === 0 ? 0.36 : 0.26, min: 0.16, power: 0.6, perSegment: 3 });
  }
  // 盛唐重檐殿宇群（淡墨虚勾）
  drawTangHall(ctx, -290, 650, 268, 246, { alpha: 0.62, color: TANG.inkMid, tone: 0.9 });
  drawTangHall(ctx, 560, 658, 486, 344, { alpha: 0.72, color: TANG.inkMid, tone: 1.05 });
  drawTangHall(ctx, 1338, 650, 292, 260, { alpha: 0.62, color: TANG.inkMid, tone: 0.9 });
  drawPagoda(ctx, 1000, 650, 300, { alpha: 0.6, color: TANG.inkMid });
  // 远廊
  inkLine(ctx, [{ x: -170, y: 632 }, { x: 310, y: 634 }], { width: 2.0, color: TANG.inkMid, alpha: 0.5 });
  inkLine(ctx, [{ x: 810, y: 634 }, { x: 1200, y: 632 }], { width: 2.0, color: TANG.inkMid, alpha: 0.5 });
  for (let i = 0; i < 9; i += 1) {
    const x = -150 + i * 50; if (x > 300) break;
    inkLine(ctx, [{ x, y: 610 }, { x, y: 636 }], { width: 1.3, color: TANG.inkLight, alpha: 0.35 });
  }
  for (let i = 0; i < 8; i += 1) {
    const x = 830 + i * 50; if (x > 1190) break;
    inkLine(ctx, [{ x, y: 610 }, { x, y: 636 }], { width: 1.3, color: TANG.inkLight, alpha: 0.35 });
  }
  // 祥云
  for (let i = 0; i < FAR_CLOUDS.length; i += 1) {
    const c = FAR_CLOUDS[i];
    const drift = Math.sin(t * 0.42 + i * 1.1) * 8;
    cloudTang(ctx, c.x + drift, c.y + Math.sin(t * 0.33 + i * 0.7) * 3, c.s, { color: TANG.inkLight, alpha: c.a, width: 2.1, seed: 6000 + i, flip: c.flip });
  }
}

function drawMidSwallows(ctx, t) {
  for (let i = 0; i < 5; i += 1) {
    const px = -420 + ((i * 397 + t * (44 + i * 5)) % 1980 + 1980) % 1980;
    const py = 250 + i * 47 + Math.sin(t * 1.4 + i * 1.7) * 26;
    const flap = 0.32 + 0.68 * Math.abs(Math.sin(t * 5.2 + i * 1.1));
    drawSwallow(ctx, px, py, 0.72 + (i % 3) * 0.12, flap, { color: TANG.inkMid, alpha: 0.66 });
  }
}

function drawMid(ctx, t) {
  // 空中翻飞的两道长彩带
  drawTangStreamer(ctx, t, {
    x0: -520, x1: 1620, y0: 268, amp: 34, amp2: 12, baseW: 17, k1: 0.0052, k2: 0.014, speed: 1.1, phase: 0.3,
    color: TANG.azure, washAlpha: 0.13, edgeColor: TANG.inkMid, edgeAlpha: 0.42,
  });
  drawTangStreamer(ctx, t, {
    x0: -500, x1: 1640, y0: 566, amp: 24, amp2: 9, baseW: 10, k1: 0.0062, k2: 0.016, speed: 1.35, phase: 2.2,
    color: TANG.cinnabar, washAlpha: 0.11, edgeColor: TANG.inkMid, edgeAlpha: 0.36,
  });
  drawAllWillows(ctx, t);
  drawInscription(ctx);
  drawMidSwallows(ctx, t);
  drawPetals(ctx, t);
}

// 题壁小跋：唐人论画语「天衣飞扬，满壁风动」+ 小印
function drawInscription(ctx) {
  const cols = ['天衣飞扬', '满壁风动'];
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 27px ' + FONT_TANG_ZH;
  for (let c = 0; c < 2; c += 1) {
    const px = 1046 - c * 33;
    for (let i = 0; i < 4; i += 1) {
      ctx.save();
      ctx.fillStyle = TANG.ink; ctx.globalAlpha *= 0.8;
      ctx.fillText(cols[c][i], px, 302 + i * 32);
      ctx.restore();
    }
  }
  // 细线框及朱印
  ctx.restore();
  inkLine(ctx, [{ x: 1076, y: 280 }, { x: 1076, y: 414 }], { width: 1.3, color: TANG.inkMid, alpha: 0.5, smooth: false });
  inkLine(ctx, [{ x: 990, y: 280 }, { x: 990, y: 414 }], { width: 1.3, color: TANG.inkMid, alpha: 0.5, smooth: false });
  drawSeal(ctx, 1002, 424, 24, '唐', { alpha: 0.8, fontSize: 15, radius: 3, whiteBorder: false });
}
// ---------- 屏幕固定层：暗角 / 题卡 ----------
function drawScreenAtmosphere(ctx) {
  ctx.save();
  const g = ctx.createRadialGradient(500, 480, 290, 500, 480, 1080);
  g.addColorStop(0, 'rgba(74,52,24,0)');
  g.addColorStop(0.68, 'rgba(74,52,24,0.10)');
  g.addColorStop(1, 'rgba(58,40,16,0.42)');
  ctx.fillStyle = g; ctx.fillRect(VIEW.left, 0, VIEW.width, 1000);
  // 上下陈旧边晕
  const topG = ctx.createLinearGradient(0, 0, 0, 110);
  topG.addColorStop(0, 'rgba(78,56,26,0.24)'); topG.addColorStop(1, 'rgba(78,56,26,0)');
  ctx.fillStyle = topG; ctx.fillRect(VIEW.left, 0, VIEW.width, 110);
  const botG = ctx.createLinearGradient(0, 900, 0, 1000);
  botG.addColorStop(0, 'rgba(70,50,22,0)'); botG.addColorStop(1, 'rgba(70,50,22,0.30)');
  ctx.fillStyle = botG; ctx.fillRect(VIEW.left, 900, VIEW.width, 100);
  ctx.restore();
}

function drawTitle(ctx, local) {
  const fadeIn = smoothstep(0.0, 0.28, local);
  const fadeOut = 1 - smoothstep(5.7, 5.96, local);
  const alpha = clamp(fadeIn * fadeOut, 0, 1);
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  // —— 题签（竖排）：绢色签条 + 双墨线
  const sx = 374; const sw = 58; const sy = 28; const sh = 170;
  ctx.save();
  ctx.fillStyle = 'rgba(242,229,201,0.78)';
  ctx.fillRect(sx, sy, sw, sh);
  const edge = ctx.createLinearGradient(sx, 0, sx + sw, 0);
  edge.addColorStop(0, 'rgba(110,84,46,0.18)'); edge.addColorStop(0.5, 'rgba(110,84,46,0)'); edge.addColorStop(1, 'rgba(110,84,46,0.16)');
  ctx.fillStyle = edge; ctx.fillRect(sx, sy, sw, sh);
  ctx.restore();
  brushStroke(ctx, [{ x: sx + 3, y: sy + 3 }, { x: sx + sw - 3, y: sy + 3 }, { x: sx + sw - 3, y: sy + sh - 3 }, { x: sx + 3, y: sy + sh - 3 }], { closed: true, width: 2.5, color: TANG.ink, alpha: 0.92, min: 0.62, pressureTurns: 1.2, pressurePhase: 0.2, smooth: false, perSegment: 3 });
  inkLine(ctx, [{ x: sx + 8, y: sy + 8 }, { x: sx + sw - 8, y: sy + 8 }, { x: sx + sw - 8, y: sy + sh - 8 }, { x: sx + 8, y: sy + sh - 8 }], { closed: true, width: 1.0, color: TANG.inkMid, alpha: 0.6, smooth: false });
  // 竖排中文：唐代白描
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 35px ' + FONT_TANG_ZH;
  ctx.fillStyle = TANG.ink;
  const chars = ['唐', '代', '白', '描'];
  for (let i = 0; i < 4; i += 1) ctx.fillText(chars[i], sx + sw / 2, sy + 29 + i * 37.5);
  ctx.restore();
  // 签条上下小云钩
  inkLine(ctx, [{ x: sx + 14, y: sy - 5 }, { x: sx + sw / 2, y: sy - 9 }, { x: sx + sw - 14, y: sy - 5 }], { width: 1.6, color: TANG.inkMid, alpha: 0.7, smooth: true, perSegment: 5 });
  inkLine(ctx, [{ x: sx + 14, y: sy + sh + 5 }, { x: sx + sw / 2, y: sy + sh + 9 }, { x: sx + sw - 14, y: sy + sh + 5 }], { width: 1.6, color: TANG.inkMid, alpha: 0.7, smooth: true, perSegment: 5 });

  // —— 右侧：小引 + 英文名 + 年代 + 朱印
  const rx = 448;
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = TANG.inkMid;
  ctx.font = '600 16px ' + FONT_TANG_ZH;
  try { ctx.letterSpacing = '1.5px'; } catch { /* */ }
  ctx.fillText('盛唐 · 吴带当风', rx, 52);
  try { ctx.letterSpacing = '0px'; } catch { /* */ }
  ctx.restore();
  inkLine(ctx, [{ x: rx, y: 62 }, { x: rx + 74, y: 62 }], { width: 1.5, color: TANG.inkMid, alpha: 0.6, smooth: false });
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = TANG.ink;
  ctx.font = 'italic 700 27px ' + FONT_TANG_EN;
  ctx.fillText('Tang Baimiao', rx, 92);
  ctx.font = 'italic 600 25px ' + FONT_TANG_EN;
  ctx.fillText('Line Drawing', rx, 121);
  ctx.restore();
  // 分隔细线（兰叶描）
  brushStroke(ctx, [{ x: rx, y: 132 }, { x: rx + 58, y: 130.5 }, { x: rx + 128, y: 131.5 }], { width: 2.2, color: TANG.inkMid, alpha: 0.72, min: 0.12, power: 0.6, perSegment: 6 });
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = TANG.ink;
  ctx.font = '700 19px ' + FONT_TANG_ZH;
  const eraText = '约 750 年 · 唐';
  const eraWidth = ctx.measureText(eraText).width;
  ctx.fillText(eraText, rx, 160);
  ctx.restore();
  // 朱印「唐」（紧随年代之后，动态量宽避免重叠）
  const sealX = Math.min(632 - 31, rx + eraWidth + 11);
  drawSeal(ctx, sealX, 144, 31, '唐', { alpha: 0.94, radius: 4 });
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
  drawSilkBase(ctx);
  withParallax(ctx, dx, 0.42, () => drawFar(ctx, t));
  drawTangRoad(ctx, t);
  drawMid(ctx, t);
  ctx.restore();
  // 屏幕固定层：暗角
  withScreen(ctx, dx, () => drawScreenAtmosphere(ctx));
  // 主角：env.pose 已由舞台 setPoseShiftX(-dx) 反向平移，在当前坐标系直接绘制即居中。
  ctx.save();
  drawTangHero(ctx, pose, t, local);
  ctx.restore();
  // 题卡（屏幕固定）
  withScreen(ctx, dx, () => drawTitle(ctx, local));
}