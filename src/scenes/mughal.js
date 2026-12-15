/**
 * 版块 8 · 莫卧儿细密画 / Mughal Miniature（约 1600）
 * 象牙纸底与深蓝金线花卉纹边框；远景金箔天际、大理石穹顶宫殿与翠柏（0.42× 视差）；
 * 中景四分式宫廷花园、喷泉池、嵌花大理石步道，以及三组不同视角的围观者
 * （高台俯视、回廊平视、近侍侧视）；主角为孔雀绿鎏金细纹鹈鹕与藤蔓金单车。
 */

import {
  TAU, clamp, seededRandom, smoothstep, traceRoundedRect, tracePolyline,
  withScreenSpace, withParallax,
} from '../kit/index.js';
import { MG, rosette, leaf, dot as mdot } from './mughal-style.js';
import { MFAR, paintMughalFar } from './mughal-far.js';
import { GEO, paintMughalMid, drawMughalGazes } from './mughal-garden.js';
import { drawMughalHero } from './mughal-hero.js';

export const meta = { id: 'mughal', titleZh: '莫卧儿细密画', titleEn: 'Mughal Miniature', era: '约1600' };

const CACHE_VERSION = 'mughal-miniature-2026-12-v1';
const FONT_ZH = '"Noto Serif SC", "Source Han Serif SC", "Source Han Serif CN", "STKaiti", "KaiTi", "SimSun", serif';
const FONT_EN = '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';

// ============================================================================
// 缓存
// ============================================================================

let CACHE = null;

function makeCanvas(w, h) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  return null;
}

function paintLayer(x, y, w, h, paint) {
  const cv = makeCanvas(Math.ceil(w), Math.ceil(h));
  if (!cv) return null;
  const c = cv.getContext('2d');
  if (!c) return null;
  c.setTransform(1, 0, 0, 1, -x, -y);
  paint(c);
  return cv;
}

function getCache() {
  if (CACHE && CACHE.version === CACHE_VERSION) return CACHE;
  // 远景（含不透明金箔天空 y∈[70,574]）与中景（花园、步道、上下边框，均不透明并含出血）
  // 已完整覆盖视口；象牙纸纹只作为无 Canvas 环境的兜底直接绘制，正常渲染不叠 3800px 纸底。
  const far = paintLayer(MFAR.x0, MFAR.y0, MFAR.w, MFAR.h, paintMughalFar);
  const mid = paintLayer(GEO.x0, GEO.y0, GEO.x1 - GEO.x0, GEO.y1 - GEO.y0, paintMughalMid);
  CACHE = { version: CACHE_VERSION, far, mid };
  return CACHE;
}

// ============================================================================
// 象牙细腻纸底：云母光泽、发丝纤维、金粉屑
// ============================================================================

function paintPaper(c) {
  const x0 = GEO.x0; const y0 = GEO.y0; const w = GEO.x1 - GEO.x0; const h = GEO.y1 - GEO.y0;
  const g = c.createLinearGradient(0, y0, 0, y0 + h);
  g.addColorStop(0, '#fbf4e3'); g.addColorStop(0.45, '#f6ebd2'); g.addColorStop(1, '#ecdab7');
  c.fillStyle = g; c.fillRect(x0, y0, w, h);
  // 中央温润亮区
  const rg = c.createRadialGradient(520, 470, 80, 520, 470, 1180);
  rg.addColorStop(0, 'rgba(255,252,242,0.55)'); rg.addColorStop(0.55, 'rgba(255,250,235,0.16)'); rg.addColorStop(1, 'rgba(150,118,72,0.18)');
  c.fillStyle = rg; c.fillRect(x0, y0, w, h);
  // 纸面晕染
  const bl = seededRandom('mughal-paper-blotch-1600');
  for (let i = 0; i < 70; i += 1) {
    const bx = x0 + bl() * w; const by = y0 + bl() * h; const rr = 30 + bl() * 110;
    const gg = c.createRadialGradient(bx, by, 0, bx, by, rr);
    gg.addColorStop(0, bl() < 0.5 ? 'rgba(180,150,100,0.06)' : 'rgba(255,253,244,0.14)'); gg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gg; c.fillRect(bx - rr, by - rr, rr * 2, rr * 2);
  }
  // 发丝纤维
  const fb = seededRandom('mughal-paper-fiber-1600');
  for (let i = 0; i < 640; i += 1) {
    const fx = x0 + fb() * w; const fy = y0 + fb() * h; const len = 8 + fb() * 50;
    const ang = (fb() - 0.5) * 2.2 + (fb() < 0.2 ? Math.PI / 2 : 0); const bend = (fb() - 0.5) * 10;
    c.beginPath(); c.moveTo(fx, fy);
    c.quadraticCurveTo(fx + Math.cos(ang) * len * 0.5 - Math.sin(ang) * bend, fy + Math.sin(ang) * len * 0.5 + Math.cos(ang) * bend, fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
    c.strokeStyle = fb() < 0.5 ? 'rgba(255,252,242,' + (0.15 + fb() * 0.22).toFixed(3) + ')' : 'rgba(152,122,76,' + (0.05 + fb() * 0.11).toFixed(3) + ')';
    c.lineWidth = 0.5 + fb() * 1.05; c.lineCap = 'round'; c.stroke();
  }
  // 金粉屑（云母金箔感）
  const gd = seededRandom('mughal-paper-golddust-1600');
  for (let i = 0; i < 1900; i += 1) {
    const gx = x0 + gd() * w; const gy = y0 + gd() * h;
    const rr = 0.5 + gd() * 1.7;
    c.fillStyle = gd() < 0.7 ? 'rgba(201,154,51,' + (0.10 + gd() * 0.28).toFixed(3) + ')' : 'rgba(255,249,226,' + (0.2 + gd() * 0.35).toFixed(3) + ')';
    c.beginPath(); c.arc(gx, gy, rr, 0, TAU); c.fill();
  }
  // 细颗粒
  const sp = seededRandom('mughal-paper-grain-1600');
  for (let i = 0; i < 2400; i += 1) {
    const sx = x0 + sp() * w; const sy = y0 + sp() * h;
    c.fillStyle = sp() < 0.5 ? 'rgba(140,108,64,' + (0.04 + sp() * 0.10).toFixed(3) + ')' : 'rgba(255,252,242,' + (0.1 + sp() * 0.2).toFixed(3) + ')';
    const ss = 0.6 + sp() * 1.5; c.fillRect(sx, sy, ss, ss);
  }
  // 纸边轻微旧化
  let eg = c.createLinearGradient(0, y0, 0, y0 + 110);
  eg.addColorStop(0, 'rgba(120,92,50,0.20)'); eg.addColorStop(1, 'rgba(120,92,50,0)');
  c.fillStyle = eg; c.fillRect(x0, y0, w, 110);
  eg = c.createLinearGradient(0, y0 + h - 130, 0, y0 + h);
  eg.addColorStop(0, 'rgba(120,92,50,0)'); eg.addColorStop(1, 'rgba(120,92,50,0.22)');
  c.fillStyle = eg; c.fillRect(x0, y0 + h - 130, w, 130);
}

// ============================================================================
// 题签（屏幕固定层）：金线宝石色宫廷匾额
// ============================================================================

function titleAlpha(local) {
  // 进入：0.08→0.5 淡入（local=0.5 恰为 1）；退出：5.5→5.86 淡出（local=5.5 仍完整可读）
  return smoothstep(0.08, 0.5, local) * (1 - smoothstep(5.5, 5.86, local));
}

function drawTitle(ctx, local) {
  const alpha = titleAlpha(local);
  if (alpha <= 0.003) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  // 画框安全带：入框线 351.85 → 出框线 648.15；标题从 x=360 起，出框前随可视窗向左让位，全程不被裁切。
  const rightEdge = local < 3 ? 1388.89 : 1388.89 - 296.296667 * (local - 3);
  const x = Math.min(360, rightEdge - 10 - 532); const y = 56; const w = 532; const h = 152;
  const cx = x + w / 2;
  // ---- 顶部宫廷小穹顶冠饰
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 52, y + 2);
  ctx.bezierCurveTo(cx - 50, y - 14, cx - 24, y - 18, cx - 8, y - 26);
  ctx.quadraticCurveTo(cx, y - 31, cx + 8, y - 26);
  ctx.bezierCurveTo(cx + 24, y - 18, cx + 50, y - 14, cx + 52, y + 2);
  ctx.closePath();
  const dg = ctx.createLinearGradient(cx - 50, y - 26, cx + 50, y);
  dg.addColorStop(0, '#f8e3a3'); dg.addColorStop(0.5, '#e9c66a'); dg.addColorStop(1, '#b6892a');
  ctx.fillStyle = dg; ctx.fill(); ctx.strokeStyle = '#8e6a22'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = '#8e6a22'; ctx.fillRect(cx - 54, y - 1, 108, 4);
  // 顶饰金签
  mdot(ctx, cx, y - 34, 4.2, MG.goldLight, MG.goldDark, 1.2);
  ctx.beginPath(); ctx.moveTo(cx - 1.8, y - 39); ctx.lineTo(cx, y - 55); ctx.lineTo(cx + 1.8, y - 39); ctx.closePath(); ctx.fillStyle = MG.goldLight; ctx.fill();
  mdot(ctx, cx, y - 46, 2.1, MG.vermilion, MG.goldDark, 0.7);
  // 两侧小卷草
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(cx + s * 52, y - 1); ctx.quadraticCurveTo(cx + s * 78, y - 12, cx + s * 92, y - 2);
    ctx.strokeStyle = MG.gold; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
    leaf(ctx, cx + s * 70, y - 6, 18, 4.4, s > 0 ? -0.5 : Math.PI + 0.5, MG.goldLight, MG.goldDark, 0.8);
    mdot(ctx, cx + s * 93, y - 2, 3.0, MG.vermilion, MG.goldDark, 0.8);
  }
  ctx.restore();

  // ---- 匾额主体
  ctx.save();
  ctx.shadowColor = 'rgba(60,36,10,0.42)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 7;
  ctx.beginPath(); traceRoundedRect(ctx, x, y, w, h, 22);
  const pg = ctx.createLinearGradient(0, y, 0, y + h);
  pg.addColorStop(0, '#fdf8ea'); pg.addColorStop(0.5, '#f9efd8'); pg.addColorStop(1, '#efdfbe');
  ctx.fillStyle = pg; ctx.fill();
  ctx.restore();
  ctx.beginPath(); traceRoundedRect(ctx, x, y, w, h, 22); ctx.strokeStyle = MG.goldDark; ctx.lineWidth = 4.6; ctx.stroke();
  ctx.beginPath(); traceRoundedRect(ctx, x + 6, y + 6, w - 12, h - 12, 17); ctx.strokeStyle = MG.gold; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); traceRoundedRect(ctx, x + 11, y + 11, w - 22, h - 22, 13); ctx.strokeStyle = 'rgba(201,154,51,0.5)'; ctx.lineWidth = 1.1; ctx.stroke();
  // 金线角花
  for (const [dx, dy] of [[x + 22, y + 22], [x + w - 22, y + 22], [x + 22, y + h - 22], [x + w - 22, y + h - 22]]) {
    rosette(ctx, dx, dy, 6.6, { petal: MG.goldLight, petal2: MG.goldBright, center: MG.vermilion, line: MG.goldDark }, 8);
  }

  // ---- 左侧群青金线团花徽
  const mx = x + 84; const my = y + h / 2 + 2;
  mdot(ctx, mx, my, 48, MG.goldDark, MG.goldDark, 2);
  mdot(ctx, mx, my, 45, MG.lapisDeep, MG.gold, 2.4);
  const ig = ctx.createRadialGradient(mx - 12, my - 12, 4, mx, my, 42);
  ig.addColorStop(0, '#2a5fa8'); ig.addColorStop(1, '#143767');
  mdot(ctx, mx, my, 39.4, ig, null, 0);
  // 外圈金色小瓣
  for (let i = 0; i < 20; i += 1) {
    const a = i * TAU / 20;
    leaf(ctx, mx + Math.cos(a) * 30.4, my + Math.sin(a) * 30.4, 10, 3.0, a, i % 2 ? MG.goldLight : MG.goldBright, MG.goldDark, 0.6);
  }
  rosette(ctx, mx, my, 25, { petal: MG.goldBright, petal2: MG.goldLight, center: MG.vermilion, line: MG.goldDark }, 12);
  mdot(ctx, mx, my, 6.4, MG.peacock, MG.goldDark, 1.2);
  mdot(ctx, mx - 1.6, my - 1.6, 2.2, '#fffbe6');
  for (let i = 0; i < 8; i += 1) { const a = i * TAU / 8 + 0.39; mdot(ctx, mx + Math.cos(a) * 41, my + Math.sin(a) * 41, 1.8, MG.cream, MG.goldDark, 0.5); }

  // ---- 中文题名
  const tx = x + 142;
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = '900 52px ' + FONT_ZH;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
  ctx.fillStyle = 'rgba(201,154,51,0.85)';
  ctx.fillText('莫卧儿细密画', tx + 2.2, y + 70 + 2.4);
  ctx.fillStyle = '#182a44';
  ctx.fillText('莫卧儿细密画', tx, y + 70);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.restore();

  // ---- 金线 + 菱形
  ctx.strokeStyle = MG.gold; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(tx, y + 85); ctx.lineTo(tx + 176, y + 85); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tx + 188, y + 85); ctx.lineTo(x + w - 26, y + 85); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tx + 182, y + 79); ctx.lineTo(tx + 188, y + 85); ctx.lineTo(tx + 182, y + 91); ctx.lineTo(tx + 176, y + 85); ctx.closePath();
  ctx.fillStyle = MG.vermilion; ctx.fill(); ctx.strokeStyle = MG.goldDark; ctx.lineWidth = 0.9; ctx.stroke();

  // ---- 英文名 + 年代
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.font = '600 21px ' + FONT_EN;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '2.6px';
  ctx.fillStyle = MG.redDeep;
  ctx.fillText('MUGHAL MINIATURE', tx + 1, y + 110);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.textAlign = 'right';
  ctx.font = '700 24px ' + FONT_ZH;
  ctx.fillStyle = MG.ink;
  ctx.fillText('约1600', x + w - 26, y + 110);
  ctx.restore();

  // ---- 底部小字（一本正经的细密画注）
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = '600 14.5px ' + FONT_ZH;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '1.4px';
  ctx.fillStyle = 'rgba(80,60,42,0.9)';
  ctx.fillText('细密画院 · 四园胜景 · 多视点合观', tx, y + 133);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.restore();
  ctx.restore();
}

// ============================================================================
// 轮下光影
// ============================================================================

function drawContactShadows(ctx, pose) {
  const contacts = [pose.bike.contacts.rear, pose.bike.contacts.front];
  ctx.save();
  ctx.beginPath(); ctx.ellipse(pose.anchor.x, 849, 232, 12, 0, 0, TAU); ctx.fillStyle = 'rgba(58,36,14,0.13)'; ctx.fill();
  for (const p of contacts) {
    ctx.beginPath(); ctx.ellipse(p.x, 846.5, 92, 10, 0, 0, TAU); ctx.fillStyle = 'rgba(58,36,14,0.22)'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(p.x + 2, 845, 61, 5.6, 0, 0, TAU); ctx.fillStyle = 'rgba(58,36,14,0.20)'; ctx.fill();
    // 细金尘
    for (let i = 0; i < 5; i += 1) {
      const ph = (pose.t * 1.6 + i * 0.27 + (p.x % 5) * 0.13) % 1;
      ctx.beginPath(); ctx.arc(p.x - 30 - ph * 42, 842 - ph * 8, 1.8 * (1 - ph) + 0.5, 0, TAU);
      ctx.fillStyle = 'rgba(236,203,110,' + (0.4 * (1 - ph)).toFixed(3) + ')'; ctx.fill();
    }
  }
  ctx.restore();
}

// ============================================================================
// 入口
// ============================================================================

/** 只贴当前可视窗口对应的缓存切片（横轴 1.0× / 远层按视差系数），避免重采样整条长卷。 */
function drawWorldSlice(c, cv, x0, y0, w, h, dx, shift = 1) {
  const left = -388.89 - shift * dx - 64;
  const right = 1388.89 - shift * dx + 64;
  const vx0 = Math.max(x0, left); const vx1 = Math.min(x0 + w, right);
  if (vx1 <= vx0) return;
  c.drawImage(cv, vx0 - x0, 0, vx1 - vx0, h, vx0, y0, vx1 - vx0, h);
}

export function renderAt(ctx, env) {
  if (!ctx || !env || !env.pose) return;
  const pose = env.pose;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const dx = Number.isFinite(env.dx) ? env.dx : 296.296667 * (3 - local);
  const cache = getCache();

  ctx.save();
  // 1) 象牙纸纹兜底：远景天空 + 中景花园/边框均为不透明满幅画稿，正常浏览器中无需另铺纸底。
  if (!cache.far) paintPaper(ctx);
  // 2) 远景：金箔天际、宫殿、翠柏（0.42× 视差）
  if (cache.far) withParallax(ctx, env, 0.42, (c) => drawWorldSlice(c, cache.far, MFAR.x0, MFAR.y0, MFAR.w, MFAR.h, dx, 0.42));
  else withParallax(ctx, env, 0.42, (c) => paintMughalFar(c));
  // 3) 中景：花园、喷泉、步道、三组宾客观者、边框（世界层 1.0×）
  if (cache.mid) drawWorldSlice(ctx, cache.mid, GEO.x0, GEO.y0, GEO.x1 - GEO.x0, GEO.y1 - GEO.y0, dx);
  else paintMughalMid(ctx);
  // 4) 三组视线金线（随主角世界锚点动态弯曲；在主角之下）
  drawMughalGazes(ctx, env);
  // 5) 轮下光影
  drawContactShadows(ctx, pose);
  // 6) 主角：env.pose 已在世界坐标，直接绘制即居中 (500,842)
  ctx.save();
  drawMughalHero(ctx, pose);
  ctx.restore();
  ctx.restore();

  // 7) 屏幕固定层：宫廷题签
  withScreenSpace(ctx, env, (c) => { drawTitle(c, local); });
}
