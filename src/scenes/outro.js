/**
 * 尾声（131–143 s）：新闻发布会。
 *
 * 镜头从 21 份答卷的 6×4 展墙远景出发，在第 2–4 秒缓推至第 22 格——一张空着的新闻
 * 发布会席位；4.0 / 4.5 / 5.0 s 三次闪光灯照亮空椅，6.0 s 打出「尚未发表评论」；
 * 最后 10.2–11.3 s，鹈鹕从席位后方一闪而过（10.75 s 掠过正中，11.0 s 车铃），镜头收回并停在空席与展墙上。
 * 时刻全部取自 FILM_CUES.outro；预进场 local<0 取 local=0 的构图。
 *
 * 21 格定格由 stage.renderPanelStill 以 640×360 一次性离屏渲染并缓存，与时间无关。
 */

import {
  TAU, clamp, lerp, smoothstep, easeInOutCubic, easeInOutSine, seededRandom, hash2, hexAlpha,
  FONT_ZH_SERIF, FONT_ZH_SANS, FONT_EN_SERIF, FONT_EN_SANS, FONT_MONO, traceRoundedRect,
} from '../kit/index.js';
import { PANELS, OUTRO_START, FILM_CUES } from '../beat/timeline.js';
import { renderPanelStill } from '../main/index.js';
import { PENCIL_CHALK, drawPencilPelican } from './intro-pencil.js';
import { BOOTH_W, BOOTH_H, drawBoothBackdrop, drawBoothForeground } from './outro-seat.js';

export const meta = { id: 'outro', titleZh: '新闻发布会', titleEn: 'Press Conference', era: '' };

/* ------------------------------------------------------------------ *
 * 节奏（local 秒；全局 = 131 + local）
 * ------------------------------------------------------------------ */

const OUTRO_CUES = FILM_CUES.outro;

/** 字幕淡入淡出、闪光与掠过的窗口；闪光与铃音直接取 FILM_CUES.outro。 */
export const OUTRO_TIMINGS = Object.freeze({
  subtitle1In: Object.freeze([0.1, 0.52]),
  subtitle1Out: Object.freeze([2.9, 3.4]),
  subtitle2In: Object.freeze([5.82, 6.1]),
  subtitle2Out: Object.freeze([9.62, 10.14]),
  endMarkIn: Object.freeze([11.55, 11.95]),
  pushIn: Object.freeze([OUTRO_CUES.local.pushStart, OUTRO_CUES.local.pushEnd]),
  flashes: OUTRO_CUES.local.flashes,
  commentAt: OUTRO_CUES.local.commentAt,
  passStart: OUTRO_CUES.local.passStart,
  passPeak: OUTRO_CUES.local.passPeak,
  passEnter: Object.freeze([OUTRO_CUES.local.passPeak - 0.8, OUTRO_CUES.local.passPeak + 0.3]),
  passHold: OUTRO_CUES.local.holdStart,
  lastBell: OUTRO_CUES.local.passPeak,
});

const BLEED = { x: -620, y: -80, w: 2240, h: 1160 };
const STILL_W = 640;
const STILL_H = 360;

/* ------------------------------------------------------------------ *
 * 展墙几何（世界/屏幕逻辑坐标；宽 1600，占画幅 90%）
 * ------------------------------------------------------------------ */

const WALL = Object.freeze({
  x0: -300, y0: 76, w: 1600,
  headerH: 46, padX: 26, padY: 18, gapX: 18, gapY: 15,
  cellW: 243, cellH: 243 * 9 / 16,
});
const WALL_X1 = WALL.x0 + WALL.w;
const GRID_LEFT = WALL.x0 + WALL.padX;
const GRID_TOP = WALL.y0 + WALL.headerH + WALL.padY;
const GRID_BOTTOM = GRID_TOP + 4 * WALL.cellH + 3 * WALL.gapY;
const WALL_Y1 = GRID_BOTTOM + WALL.padY;
const FLOOR_Y = WALL_Y1;

const CELLS = (() => {
  const list = [];
  for (let i = 0; i < 22; i += 1) {
    const row = Math.floor(i / 6);
    const inRow = i % 6;
    const cols = row === 3 ? 4 : 6;
    const offset = row === 3 ? ((6 - cols) * (WALL.cellW + WALL.gapX)) / 2 : 0;
    const x = GRID_LEFT + offset + inRow * (WALL.cellW + WALL.gapX);
    const y = GRID_TOP + row * (WALL.cellH + WALL.gapY);
    list.push({ index: i, row, col: inRow, x, y, w: WALL.cellW, h: WALL.cellH });
  }
  return list;
})();
const CELL22 = CELLS[21];
const CELL22_CX = CELL22.x + CELL22.w / 2;
const CELL22_CY = CELL22.y + CELL22.h / 2;

/* ------------------------------------------------------------------ *
 * 21 张定格缩略图（一次生成，只读缓存）
 * ------------------------------------------------------------------ */

const stillCache = new Array(PANELS.length).fill(null);
const stillWarned = new Set();

function getStill(index) {
  if (stillCache[index]) return stillCache[index];
  const panel = PANELS[index];
  let canvas = null;
  try {
    canvas = renderPanelStill(panel.slug, panel.stillLocal, STILL_W, STILL_H);
  } catch (error) {
    if (!stillWarned.has(panel.slug) && typeof console !== 'undefined') {
      stillWarned.add(panel.slug);
      console.error('outro: 第 ' + (index + 1) + ' 格定格渲染失败，暂以题签底代替', error);
    }
    return null;
  }
  if (canvas) stillCache[index] = canvas;
  return canvas;
}

const FALLBACK_PALETTE = [
  ['#6a3b1f', '#c98a4a'], ['#1c3d5c', '#d7b25c'], ['#171614', '#d6c9b0'], ['#d9cdb2', '#4a3a2a'],
  ['#2d4a3f', '#98b49a'], ['#b99065', '#4e3a2a'], ['#7b2f24', '#e0b562'], ['#1e3d36', '#c8a25a'],
  ['#ddd5c0', '#2b2a28'], ['#3a2418', '#d8a45c'], ['#173a5e', '#e8d8b0'], ['#12264d', '#f4c84a'],
  ['#8f2a1d', '#e4632a'], ['#e8e1cf', '#c93b2e'], ['#1a1816', '#d8d0bc'], ['#07110b', '#39c04a'],
  ['#122a5c', '#f4c84a'], ['#7c8ba0', '#e8eef4'], ['#2a1d4e', '#ff77c8'], ['#16202e', '#5fe1ff'],
  ['#0b1420', '#35e0e8'],
];

function drawFallbackTile(ctx, cell, index) {
  const pal = FALLBACK_PALETTE[index] || ['#222', '#999'];
  const g = ctx.createLinearGradient(cell.x, cell.y, cell.x + cell.w, cell.y + cell.h);
  g.addColorStop(0, pal[0]);
  g.addColorStop(1, pal[1]);
  ctx.fillStyle = g;
  ctx.fillRect(cell.x, cell.y, cell.w, cell.h);
  ctx.save();
  ctx.fillStyle = 'rgba(8,8,10,0.55)';
  ctx.fillRect(cell.x, cell.y + cell.h - 26, cell.w, 26);
  ctx.fillStyle = 'rgba(246,236,214,0.92)';
  ctx.font = '600 13px ' + FONT_ZH_SERIF;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(PANELS[index].titleZh, cell.x + 8, cell.y + cell.h - 13);
  ctx.restore();
}

/* ------------------------------------------------------------------ *
 * 相机
 * ------------------------------------------------------------------ */

/** 运镜：0–2 远景轻呼吸；2–3 缓慢起推；3–4 加速推到第 22 格；4–10 趋近并轻呼吸；10–11.45 再推；之后回到收束构图。 */
function computeCamera(L) {
  const fx = CELL22_CX;
  const fy = CELL22_CY;
  if (L < 2) {
    const p = easeInOutSine(L / 2);
    return { x: 500, y: 500 - 1.5 * p, zoom: 1 + 0.008 * p };
  }
  if (L < 3) {
    // 先缓慢起推，让 local 3.0 画框完全揭开时仍能看到整面 6×4 展墙
    const p = easeInOutSine(L - 2);
    return { x: 500, y: lerp(498.5, 497.5, p), zoom: lerp(1.008, 1.075, p) };
  }
  if (L < 4) {
    const p = easeInOutCubic(L - 3);
    return { x: lerp(500, fx, p), y: lerp(497.5, fy - 8, p), zoom: lerp(1.075, 2.34, p) };
  }
  if (L < 10) {
    const p = easeInOutSine((L - 4) / 6);
    const breath = 0.006 * Math.sin((L - 4) * Math.PI);
    return { x: fx, y: lerp(fy - 8, fy - 11, p), zoom: lerp(2.34, 2.42, p) + breath };
  }
  if (L < 11.45) {
    const p = easeInOutSine(clamp((L - 10) / 0.8, 0, 1));
    return { x: fx, y: lerp(fy - 11, fy - 21, p), zoom: lerp(2.42, 2.56, p) };
  }
  const p = easeInOutCubic(clamp((L - 11.45) / 0.45, 0, 1));
  return { x: fx, y: lerp(fy - 21, fy - 5, p), zoom: lerp(2.56, 2.13, p) };
}

function project(cam, x, y) {
  return { x: 500 + (x - cam.x) * cam.zoom, y: 500 + (y - cam.y) * cam.zoom };
}

function visibleWorld(cam) {
  const halfW = 888.89 / cam.zoom + 80;
  const halfH = 500 / cam.zoom + 80;
  return { x0: cam.x - halfW, x1: cam.x + halfW, y0: cam.y - halfH, y1: cam.y + halfH };
}

/* ------------------------------------------------------------------ *
 * 光亮：闪光脉冲与舞台灯
 * ------------------------------------------------------------------ */

/** 单次闪光：前 0.07 s 预亮至 0.25，峰值 1，随后 0.42 s 内指数回落。 */
function flashPulse(L, f) {
  const dt = L - f;
  if (dt < -0.07 || dt > 0.42) return 0;
  if (dt < 0) { const u = 1 + dt / 0.07; return 0.25 * u * u; }
  return Math.pow(1 - dt / 0.42, 2.2);
}

function maxFlash(L, flashes) {
  let m = 0;
  for (let i = 0; i < flashes.length; i += 1) m = Math.max(m, flashPulse(L, flashes[i]));
  return m;
}

function roundedRectStroke(ctx, x, y, w, h, r, stroke, lineWidth) {
  ctx.save();
  try {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
    else traceRoundedRect(ctx, x, y, w, h, r);
    ctx.stroke();
  } finally { ctx.restore(); }
}

/** 屏幕底：深色发布会大厅的氛围底。 */
function drawRoomBase(ctx) {
  const g = ctx.createLinearGradient(0, -40, 0, 1040);
  g.addColorStop(0, '#07090d');
  g.addColorStop(0.34, '#11151d');
  g.addColorStop(0.7, '#0d1016');
  g.addColorStop(1, '#050608');
  ctx.fillStyle = g;
  ctx.fillRect(BLEED.x, BLEED.y, BLEED.w, BLEED.h);
  // 厅顶的一点冷光
  const glow = ctx.createRadialGradient(500, 10, 20, 500, 10, 720);
  glow.addColorStop(0, 'rgba(120,142,170,0.14)');
  glow.addColorStop(1, 'rgba(120,142,170,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(BLEED.x, BLEED.y, BLEED.w, 520);
}

const LAMP_X = [-170, 150, 500, 850, 1170];
const TRACK_Y = 30;

/** 世界层：厅顶、轨道灯与向下的光束（只在远景上沿可见）。 */
function drawCeiling(ctx, flash) {
  ctx.save();
  try {
    const g = ctx.createLinearGradient(0, -240, 0, WALL.y0);
    g.addColorStop(0, '#05070a');
    g.addColorStop(0.62, '#0a0d12');
    g.addColorStop(1, '#151a22');
    ctx.fillStyle = g;
    ctx.fillRect(-900, -500, 2800, 500 + WALL.y0);
    // 顶棚细线
    ctx.strokeStyle = 'rgba(255,255,255,0.035)'; ctx.lineWidth = 1;
    for (let y = -130; y < 60; y += 46) {
      ctx.beginPath(); ctx.moveTo(-700, y); ctx.lineTo(1700, y); ctx.stroke();
    }
    // 灯轨
    const bar = ctx.createLinearGradient(0, TRACK_Y - 6, 0, TRACK_Y + 6);
    bar.addColorStop(0, '#2d333c');
    bar.addColorStop(0.6, '#1a1f27');
    bar.addColorStop(1, '#0d1015');
    ctx.fillStyle = bar;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(-262, TRACK_Y - 5, 1524, 10, 5);
    else traceRoundedRect(ctx, -262, TRACK_Y - 5, 1524, 10, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(-250, TRACK_Y - 4.2, 1500, 1);
    // 灯杯与光束
    for (const lx of LAMP_X) {
      // 光束（向下展开到墙底，只露出墙顶以上的一小截）
      const beam = ctx.createLinearGradient(0, TRACK_Y + 14, 0, WALL.y0 + 30);
      beam.addColorStop(0, 'rgba(255,226,170,' + (0.2 + 0.12 * flash).toFixed(3) + ')');
      beam.addColorStop(1, 'rgba(255,226,170,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(lx - 6, TRACK_Y + 14);
      ctx.lineTo(lx + 6, TRACK_Y + 14);
      ctx.lineTo(lx + 112, WALL.y0 + 40);
      ctx.lineTo(lx - 112, WALL.y0 + 40);
      ctx.closePath();
      ctx.fill();
      // 灯杯
      ctx.fillStyle = '#252b33';
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(lx - 13, TRACK_Y + 3, 26, 15, 4);
      else traceRoundedRect(ctx, lx - 13, TRACK_Y + 3, 26, 15, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = 'rgba(255,232,176,' + (0.72 + 0.25 * flash).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(lx, TRACK_Y + 18.5, 10, 2.2, 0, 0, TAU); ctx.fill();
      const lens = ctx.createRadialGradient(lx, TRACK_Y + 18, 0, lx, TRACK_Y + 18, 30);
      lens.addColorStop(0, 'rgba(255,235,185,' + (0.24 + 0.2 * flash).toFixed(3) + ')');
      lens.addColorStop(1, 'rgba(255,235,185,0)');
      ctx.fillStyle = lens; ctx.fillRect(lx - 30, TRACK_Y - 10, 60, 56);
    }
  } finally { ctx.restore(); }
}

/** 世界层：墙面底板、金色外框、页眉与页脚标题。 */
function drawWallBase(ctx, flash) {
  ctx.save();
  try {
    // 墙体投影
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(WALL.x0 - 6, WALL.y0 + 12, WALL.w + 12, WALL_Y1 - WALL.y0 + 18, 10);
    else traceRoundedRect(ctx, WALL.x0 - 6, WALL.y0 + 12, WALL.w + 12, WALL_Y1 - WALL.y0 + 18, 10);
    ctx.fill();
    // 深色展墙
    const board = ctx.createLinearGradient(0, WALL.y0, 0, WALL_Y1);
    board.addColorStop(0, '#1f242e');
    board.addColorStop(0.42, '#171b23');
    board.addColorStop(1, '#0f1218');
    ctx.fillStyle = board;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(WALL.x0, WALL.y0, WALL.w, WALL_Y1 - WALL.y0, 6);
    else traceRoundedRect(ctx, WALL.x0, WALL.y0, WALL.w, WALL_Y1 - WALL.y0, 6);
    ctx.fill();
    // 细格暗纹
    ctx.save();
    ctx.beginPath(); ctx.rect(WALL.x0 + 2, WALL.y0 + WALL.headerH, WALL.w - 4, WALL_Y1 - WALL.y0 - WALL.headerH - 2); ctx.clip();
    for (let x = WALL.x0 + 18; x < WALL_X1; x += 34) {
      ctx.strokeStyle = 'rgba(255,255,255,0.016)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, WALL.y0 + WALL.headerH); ctx.lineTo(x, WALL_Y1); ctx.stroke();
    }
    ctx.restore();
    // 页眉底
    const head = ctx.createLinearGradient(0, WALL.y0, 0, WALL.y0 + WALL.headerH);
    head.addColorStop(0, '#262c38');
    head.addColorStop(1, '#1a1f29');
    ctx.fillStyle = head;
    ctx.fillRect(WALL.x0 + 2, WALL.y0 + 1.5, WALL.w - 4, WALL.headerH - 2);
    ctx.fillStyle = 'rgba(203,174,118,0.46)';
    ctx.fillRect(WALL.x0 + 8, WALL.y0 + WALL.headerH - 0.8, WALL.w - 16, 0.8);
    // 页眉字
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(156,53,39,0.92)';
    ctx.beginPath();
    ctx.moveTo(GRID_LEFT, WALL.y0 + 17); ctx.lineTo(GRID_LEFT + 4.5, WALL.y0 + 23); ctx.lineTo(GRID_LEFT, WALL.y0 + 29); ctx.lineTo(GRID_LEFT - 4.5, WALL.y0 + 23); ctx.closePath(); ctx.fill();
    ctx.font = '600 17px ' + FONT_ZH_SERIF;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3.6px';
    ctx.fillStyle = '#eadbb9';
    ctx.textAlign = 'left';
    ctx.fillText('新闻发布会', GRID_LEFT + 18, WALL.y0 + 24);
    ctx.font = '600 10.5px ' + FONT_EN_SANS;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '2.8px';
    ctx.fillStyle = 'rgba(196,176,138,0.62)';
    ctx.fillText('PRESS CONFERENCE', GRID_LEFT + 156, WALL.y0 + 24.5);
    // 页眉右：22 根小竖条（21 实 1 空）
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.font = '600 11px ' + FONT_EN_SANS;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(196,176,138,0.68)';
    ctx.fillText('21 / 22', WALL_X1 - 26, WALL.y0 + 24);
    for (let i = 0; i < 22; i += 1) {
      const bx = WALL_X1 - 26 - 52 - (22 - i) * 5;
      ctx.beginPath();
      if (i < 21) {
        ctx.fillStyle = 'rgba(206,172,110,0.78)';
        ctx.rect(bx, WALL.y0 + 17.5, 2.8, 13);
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(206,172,110,0.8)'; ctx.lineWidth = 1;
        ctx.rect(bx, WALL.y0 + 17.5, 2.8, 13);
        ctx.stroke();
      }
    }
    // 外框：深底 + 金线
    roundedRectStroke(ctx, WALL.x0 + 1.5, WALL.y0 + 1.5, WALL.w - 3, WALL_Y1 - WALL.y0 - 3, 5, 'rgba(8,10,14,0.9)', 3.4);
    const frame = ctx.createLinearGradient(0, WALL.y0, 0, WALL_Y1);
    frame.addColorStop(0, '#d2af75');
    frame.addColorStop(0.4, '#a18250');
    frame.addColorStop(1, '#6d5737');
    roundedRectStroke(ctx, WALL.x0 + 1, WALL.y0 + 1, WALL.w - 2, WALL_Y1 - WALL.y0 - 2, 5, frame, 2.2);
    ctx.fillStyle = 'rgba(255,238,196,0.22)';
    ctx.fillRect(WALL.x0 + 12, WALL.y0 + 2.4, WALL.w - 24, 1);
  } finally { ctx.restore(); }
}

/* ------------------------------------------------------------------ *
 * 展格
 * ------------------------------------------------------------------ */

function drawCellFrame(ctx, cell, index, special) {
  const { x, y, w, h } = cell;
  ctx.save();
  try {
    // 外沿暗边与金线
    ctx.strokeStyle = 'rgba(4,6,9,0.92)';
    ctx.lineWidth = 3.6;
    ctx.strokeRect(x - 1.2, y - 1.2, w + 2.4, h + 2.4);
    const gold = ctx.createLinearGradient(x, y, x + w, y + h);
    gold.addColorStop(0, special ? '#f0d193' : '#c3a066');
    gold.addColorStop(0.5, special ? '#caa160' : '#8e7246');
    gold.addColorStop(1, special ? '#f0d193' : '#b3935d');
    ctx.strokeStyle = gold;
    ctx.lineWidth = special ? 2.3 : 1.9;
    ctx.strokeRect(x - 0.6, y - 0.6, w + 1.2, h + 1.2);
    // 玻璃边高光
    ctx.strokeStyle = 'rgba(255,246,222,0.22)';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(x + 2, y + 1.3); ctx.lineTo(x + w - 2, y + 1.3); ctx.stroke();
    // 四角括号
    ctx.strokeStyle = special ? 'rgba(248,214,150,0.92)' : 'rgba(224,197,146,0.55)';
    ctx.lineWidth = 1.2;
    const arm = 7;
    for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx - sx * 2, cy - sy * 2 + sy * arm);
      ctx.lineTo(cx - sx * 2, cy - sy * 2);
      ctx.lineTo(cx - sx * 2 + sx * arm, cy - sy * 2);
      ctx.stroke();
    }
    // 编号签
    const label = String(index + 1).padStart(2, '0');
    const tagW = special ? 26 : 21;
    ctx.fillStyle = special ? 'rgba(58,20,16,0.88)' : 'rgba(8,11,15,0.76)';
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(x + 5, y + 5, tagW, 14.5, 3);
    else traceRoundedRect(ctx, x + 5, y + 5, tagW, 14.5, 3);
    ctx.fill();
    ctx.strokeStyle = special ? 'rgba(240,200,130,0.72)' : 'rgba(205,177,124,0.42)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = special ? '#ffe4b0' : '#e7d5ae';
    ctx.font = '600 9.5px ' + FONT_EN_SANS;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0.5px';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 5 + tagW / 2, y + 12.9);
    if (special) {
      // 空席的微微金辉
      ctx.strokeStyle = 'rgba(246,209,140,0.16)';
      ctx.lineWidth = 5;
      ctx.strokeRect(x - 3.4, y - 3.4, w + 6.8, h + 6.8);
      ctx.strokeStyle = 'rgba(246,209,140,0.11)';
      ctx.lineWidth = 10;
      ctx.strokeRect(x - 6.5, y - 6.5, w + 13, h + 13);
    }
  } finally { ctx.restore(); }
}

function drawCells(ctx, cam, flash) {
  const vis = visibleWorld(cam);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
  try {
    for (let i = 0; i < 22; i += 1) {
      const cell = CELLS[i];
      if (cell.x + cell.w < vis.x0 || cell.x > vis.x1 || cell.y + cell.h < vis.y0 || cell.y > vis.y1) continue;
      const { x, y, w, h } = cell;
      if (i === 21) {
        ctx.save();
        try {
          ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
          ctx.translate(x, y);
          const k = w / BOOTH_W;
          ctx.scale(k, k);
          drawBoothBackdrop(ctx, flash);
          drawBoothForeground(ctx, flash);
        } finally { ctx.restore(); }
        drawCellFrame(ctx, cell, i, true);
        continue;
      }
      const still = getStill(i);
      ctx.save();
      try {
        ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
        if (still) ctx.drawImage(still, x, y, w, h);
        else drawFallbackTile(ctx, cell, i);
        // 装裱玻璃的一层极轻反光
        const sheen = ctx.createLinearGradient(x, y, x + w, y + h);
        sheen.addColorStop(0, 'rgba(255,255,255,0.07)');
        sheen.addColorStop(0.24, 'rgba(255,255,255,0)');
        sheen.addColorStop(0.82, 'rgba(0,0,0,0)');
        sheen.addColorStop(1, 'rgba(0,0,0,0.20)');
        ctx.fillStyle = sheen;
        ctx.fillRect(x, y, w, h);
      } finally { ctx.restore(); }
      drawCellFrame(ctx, cell, i, false);
    }
    // 闪光时整墙的瞬间提亮
    if (flash > 0.002) {
      ctx.save();
      ctx.beginPath(); ctx.rect(WALL.x0 + 2, WALL.y0 + 2, WALL.w - 4, WALL_Y1 - WALL.y0 - 4); ctx.clip();
      ctx.fillStyle = 'rgba(255,244,218,' + (0.05 * flash).toFixed(3) + ')';
      ctx.fillRect(WALL.x0, WALL.y0, WALL.w, WALL_Y1 - WALL.y0);
      ctx.restore();
    }
  } finally { ctx.restore(); }
}

/* ------------------------------------------------------------------ *
 * 地面、倒影与舞台边缘
 * ------------------------------------------------------------------ */

function drawFloor(ctx, cam) {
  ctx.save();
  try {
    const floor = ctx.createLinearGradient(0, FLOOR_Y, 0, 1080);
    floor.addColorStop(0, '#2a2520');
    floor.addColorStop(0.1, '#1d1b19');
    floor.addColorStop(0.35, '#121418');
    floor.addColorStop(1, '#07090c');
    ctx.fillStyle = floor;
    ctx.fillRect(-900, FLOOR_Y, 2800, 600);
    // 倒影：最下一排四格
    ctx.save();
    ctx.beginPath(); ctx.rect(-900, FLOOR_Y, 2800, 310); ctx.clip();
    ctx.globalAlpha = 0.16;
    for (let i = 18; i < 21; i += 1) {
      const cell = CELLS[i];
      const still = getStill(i);
      ctx.save();
      ctx.translate(0, 2 * FLOOR_Y);
      ctx.scale(1, -1);
      if (still) ctx.drawImage(still, cell.x, cell.y, cell.w, cell.h);
      else { ctx.fillStyle = '#65564a'; ctx.fillRect(cell.x, cell.y, cell.w, cell.h); }
      ctx.restore();
    }
    // 第 22 格（空席）的倒影：暖金色块
    const refl = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + 110);
    refl.addColorStop(0, 'rgba(228,188,120,0.36)');
    refl.addColorStop(1, 'rgba(228,188,120,0)');
    ctx.fillStyle = refl;
    ctx.fillRect(CELL22.x + 24, FLOOR_Y + 4, CELL22.w - 48, 110);
    ctx.restore();
    // 倒影渐隐到地板深处
    const fade = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + 190);
    fade.addColorStop(0, 'rgba(9,11,14,0)');
    fade.addColorStop(0.55, 'rgba(9,11,14,0.78)');
    fade.addColorStop(1, 'rgba(7,9,12,1)');
    ctx.fillStyle = fade;
    ctx.fillRect(-900, FLOOR_Y, 2800, 190);
    const deep = ctx.createLinearGradient(0, FLOOR_Y + 190, 0, 1080);
    deep.addColorStop(0, 'rgba(7,9,12,1)');
    deep.addColorStop(1, 'rgba(4,5,8,1)');
    ctx.fillStyle = deep;
    ctx.fillRect(-900, FLOOR_Y + 190, 2800, 420);
    // 墙脚与地板交界的光边
    ctx.fillStyle = 'rgba(8,10,13,0.9)';
    ctx.fillRect(WALL.x0 - 10, FLOOR_Y - 2, WALL.w + 20, 3);
    const lip = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + 16);
    lip.addColorStop(0, 'rgba(226,190,128,0.26)');
    lip.addColorStop(1, 'rgba(226,190,128,0)');
    ctx.fillStyle = lip;
    ctx.fillRect(WALL.x0, FLOOR_Y, WALL.w, 16);
    // 台前脚灯
    for (let i = 0; i < 7; i += 1) {
      const lx = WALL.x0 + 140 + i * 220;
      const g = ctx.createRadialGradient(lx, FLOOR_Y + 14, 0, lx, FLOOR_Y + 14, 36);
      g.addColorStop(0, 'rgba(255,218,150,0.30)');
      g.addColorStop(1, 'rgba(255,218,150,0)');
      ctx.fillStyle = g;
      ctx.fillRect(lx - 36, FLOOR_Y - 22, 72, 72);
      ctx.fillStyle = 'rgba(255,231,178,0.7)';
      ctx.beginPath(); ctx.ellipse(lx, FLOOR_Y + 12, 5.5, 1.8, 0, 0, TAU); ctx.fill();
    }
  } finally { ctx.restore(); }
}

/* ------------------------------------------------------------------ *
 * 鹈鹕掠过（11.0 s 在席后正中；10.5–11.5 s 穿过，11.0–11.5 s 留铃声弧）
 * ------------------------------------------------------------------ */

function drawPass(ctx, L, pose, flash) {
  const enter = OUTRO_TIMINGS.passEnter[0];
  const exit = OUTRO_TIMINGS.passEnter[1];
  const peak = OUTRO_TIMINGS.passPeak;
  const active = L >= enter && L <= exit;
  const bellAge = L - peak;
  const ringA = bellAge >= 0 && bellAge <= 0.5 ? 1 - bellAge / 0.5 : 0;
  if (!active && ringA <= 0) return;
  const k = CELL22.w / BOOTH_W;
  ctx.save();
  try {
    ctx.translate(CELL22.x, CELL22.y);
    ctx.scale(k, k);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0.5, 0.5, BOOTH_W - 1, BOOTH_H - 1);
    ctx.clip();
    let ax = BOOTH_W / 2;
    if (active) {
      const p = clamp((L - enter) / (exit - enter), 0, 1);
      ax = BOOTH_W / 2 + (p - 0.5) * 520;
      const s = 0.2;
      // 速度排线（拖在身后）
      const streakCount = 6;
      for (let i = 0; i < streakCount; i += 1) {
        const y = 18 + i * 16.5;
        const len = 26 + (i % 3) * 12;
        const gap = 14 + i * 3;
        const x1 = ax - 74 - gap;
        ctx.save();
        ctx.strokeStyle = 'rgba(246,236,212,' + (0.15 + 0.08 * (i % 2)).toFixed(3) + ')';
        ctx.lineWidth = i % 2 === 0 ? 1.1 : 0.8;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x1 - len, y); ctx.lineTo(x1, y); ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      try {
        ctx.translate(ax, 137.5);
        ctx.scale(s, s);
        ctx.translate(-500, -842);
        drawPencilPelican(ctx, pose, { look: PENCIL_CHALK, alpha: 1, reveal: 1, time: L });
      } finally { ctx.restore(); }
    }
    // 前景（椅子、长桌、麦克风、席卡）重画在鹈鹕上面 → 它从席位后方掠过
    drawBoothForeground(ctx, flash);
    // 车铃：从车把处荡开的两道浅金弧
    if (ringA > 0) {
      // 铃声留在车铃响起的位置（掠过正中时）
      const s = 0.2;
      const bx = BOOTH_W / 2 + (655 - 500) * s;
      const by = 137.5 + (500 - 842) * s;
      for (let i = 0; i < 2; i += 1) {
        const age = bellAge - i * 0.07;
        if (age < 0) continue;
        const r = 5 + age * 105;
        const a = Math.max(0, 1 - age / 0.42) * (i === 0 ? 0.8 : 0.5);
        if (a <= 0.002) continue;
        ctx.save();
        ctx.strokeStyle = 'rgba(255,232,176,' + a.toFixed(3) + ')';
        ctx.lineWidth = 1.15 - i * 0.25;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(bx, by, r, -0.98, -0.28); ctx.stroke();
        ctx.beginPath(); ctx.arc(bx, by, r, 2.5, 3.2); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(255,242,204,' + (ringA * 0.85).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(bx - 3, by - 3, 1.2, 0, TAU); ctx.fill();
    }
    ctx.restore();
    // 重描第 22 格的金框与编号，让飞过的身影压在框线之下
    ctx.save();
    ctx.scale(1 / k, 1 / k);
    drawCellFrame(ctx, { x: 0, y: 0, w: CELL22.w, h: CELL22.h }, 21, true);
    ctx.restore();
  } finally {
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ *
 * 世界层的灯光叠加
 * ------------------------------------------------------------------ */

function drawWallLights(ctx, flash) {
  ctx.save();
  try {
    for (const lx of LAMP_X) {
      const g = ctx.createRadialGradient(lx, 290, 10, lx, 290, 360);
      g.addColorStop(0, 'rgba(255,228,176,' + (0.075 + 0.03 * flash).toFixed(3) + ')');
      g.addColorStop(0.6, 'rgba(255,228,176,' + (0.03 + 0.015 * flash).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,228,176,0)');
      ctx.fillStyle = g;
      ctx.fillRect(lx - 360, WALL.y0, 720, WALL_Y1 - WALL.y0);
    }
    // 空席上方的暖色聚光
    const spot = ctx.createRadialGradient(CELL22_CX, CELL22_CY - 6, 8, CELL22_CX, CELL22_CY - 6, 250);
    spot.addColorStop(0, 'rgba(255,224,164,' + (0.13 + 0.14 * flash).toFixed(3) + ')');
    spot.addColorStop(0.55, 'rgba(255,224,164,' + (0.05 + 0.06 * flash).toFixed(3) + ')');
    spot.addColorStop(1, 'rgba(255,224,164,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(CELL22_CX - 260, CELL22_CY - 260, 520, 520);
    // 墙面上沿的暖色檐光
    const top = ctx.createLinearGradient(0, WALL.y0, 0, WALL.y0 + 110);
    top.addColorStop(0, 'rgba(255,230,180,' + (0.055 + 0.04 * flash).toFixed(3) + ')');
    top.addColorStop(1, 'rgba(255,230,180,0)');
    ctx.fillStyle = top;
    ctx.fillRect(WALL.x0, WALL.y0, WALL.w, 110);
    // 墙面四角的暗角
    const vg = ctx.createLinearGradient(WALL.x0, 0, WALL.x0 + 200, 0);
    vg.addColorStop(0, 'rgba(0,0,0,0.28)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = vg; ctx.fillRect(WALL.x0, WALL.y0, 200, WALL_Y1 - WALL.y0);
    const vg2 = ctx.createLinearGradient(WALL_X1 - 200, 0, WALL_X1, 0);
    vg2.addColorStop(0, 'rgba(0,0,0,0)'); vg2.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = vg2; ctx.fillRect(WALL_X1 - 200, WALL.y0, 200, WALL_Y1 - WALL.y0);
  } finally { ctx.restore(); }
}

/** 座椅被闪光灯打亮的屏幕层光晕（在相机之外用投影后的屏幕坐标）。 */
function drawFlashAtmosphere(ctx, cam, L, flashes, flash) {
  if (flash <= 0.002) return;
  const seat = project(cam, CELL22_CX, CELL22_CY);
  const radius = 220 * (cam.zoom / 2.3);
  // 座椅被闪光灯打亮的屏幕层光晕
  ctx.save();
  try {
    ctx.globalCompositeOperation = 'screen';
    const g = ctx.createRadialGradient(seat.x, seat.y, 4, seat.x, seat.y, radius);
    g.addColorStop(0, 'rgba(255,244,216,' + (0.52 * flash).toFixed(3) + ')');
    g.addColorStop(0.4, 'rgba(255,236,196,' + (0.2 * flash).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,236,196,0)');
    ctx.fillStyle = g;
    ctx.fillRect(seat.x - radius, seat.y - radius, radius * 2, radius * 2);
  } finally {
    ctx.restore();
  }
  ctx.save();
  try {
      // 整帧的短暂过曝
      ctx.fillStyle = 'rgba(255,247,228,' + (0.09 * flash).toFixed(3) + ')';
      ctx.fillRect(BLEED.x, BLEED.y, BLEED.w, BLEED.h);
      // 台下三台相机的星芒（三次闪光各占一处）
      const points = [{ x: 212, y: 758, s: 62 }, { x: 1096, y: 704, s: 54 }, { x: 792, y: 806, s: 50 }];
      for (let i = 0; i < flashes.length && i < points.length; i += 1) {
        const a = flashPulse(L, flashes[i]);
        if (a <= 0.01) continue;
        const pt = points[i];
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.globalCompositeOperation = 'lighter';
        const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, pt.s * 1.25);
        halo.addColorStop(0, 'rgba(255,248,228,' + (0.85 * a).toFixed(3) + ')');
        halo.addColorStop(0.25, 'rgba(255,235,190,' + (0.35 * a).toFixed(3) + ')');
        halo.addColorStop(1, 'rgba(255,235,190,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(-pt.s * 1.4, -pt.s * 1.4, pt.s * 2.8, pt.s * 2.8);
        ctx.fillStyle = 'rgba(255,250,235,' + (0.85 * a).toFixed(3) + ')';
        // 四长四短星芒
        for (let k = 0; k < 8; k += 1) {
          const ang = (k / 8) * TAU + Math.PI / 8;
          const long = k % 2 === 0;
          const len = long ? pt.s * (1.05 + 0.3 * a) : pt.s * 0.42;
          const wid = long ? 2.6 : 1.7;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang + Math.PI / 2) * wid, Math.sin(ang + Math.PI / 2) * wid);
          ctx.lineTo(Math.cos(ang) * len, Math.sin(ang) * len);
          ctx.lineTo(Math.cos(ang - Math.PI / 2) * wid, Math.sin(ang - Math.PI / 2) * wid);
          ctx.closePath();
          ctx.fill();
        }
        ctx.beginPath(); ctx.arc(0, 0, 8 + 5 * a, 0, TAU); ctx.fill();
        ctx.restore();
      }
  } finally { ctx.restore(); }
}

/* ------------------------------------------------------------------ *
 * 画面收边、字幕与片尾
 * ------------------------------------------------------------------ */

function drawVignette(ctx) {
  ctx.save();
  try {
    const g = ctx.createRadialGradient(500, 460, 340, 500, 480, 1180);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.62, 'rgba(0,0,0,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0.58)');
    ctx.fillStyle = g;
    ctx.fillRect(BLEED.x, BLEED.y, BLEED.w, BLEED.h);
    const top = ctx.createLinearGradient(0, -20, 0, 120);
    top.addColorStop(0, 'rgba(0,0,0,0.42)'); top.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = top;
    ctx.fillRect(BLEED.x, BLEED.y, BLEED.w, 320);
  } finally { ctx.restore(); }
}

function drawCaptionScrim(ctx) {
  ctx.save();
  try {
    const g = ctx.createLinearGradient(0, 742, 0, 1010);
    g.addColorStop(0, 'rgba(5,7,10,0)');
    g.addColorStop(0.24, 'rgba(5,7,10,0.36)');
    g.addColorStop(0.52, 'rgba(5,7,10,0.76)');
    g.addColorStop(0.78, 'rgba(4,6,9,0.92)');
    g.addColorStop(1, 'rgba(3,4,7,0.97)');
    ctx.fillStyle = g;
    ctx.fillRect(BLEED.x, 742, BLEED.w, 420);
  } finally { ctx.restore(); }
}

function paintSubtitle(ctx, text, x, y, options = {}) {
  const { font, fill = '#f4ecd8', alpha = 1, ls = 2, shadow = true } = options;
  if (!(alpha > 0.002)) return;
  ctx.save();
  try {
    ctx.globalAlpha *= alpha;
    ctx.font = font;
    ctx.fillStyle = fill;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = ls + 'px';
    if (shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.72)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 2;
    }
    ctx.fillText(text, x, y);
    ctx.shadowColor = 'rgba(0,0,0,0)';
    ctx.shadowBlur = 0;
    ctx.fillText(text, x, y);
  } finally { ctx.restore(); }
}

function drawCaptionOrnament(ctx, y, alpha) {
  if (!(alpha > 0.002)) return;
  ctx.save();
  try {
    ctx.globalAlpha *= alpha;
    ctx.strokeStyle = 'rgba(206,174,116,0.6)';
    ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(500 - 150, y); ctx.lineTo(500 - 16, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(500 + 16, y); ctx.lineTo(500 + 150, y); ctx.stroke();
    ctx.fillStyle = 'rgba(224,190,128,0.9)';
    ctx.beginPath(); ctx.moveTo(500, y - 5.5); ctx.lineTo(500 + 5.5, y); ctx.lineTo(500, y + 5.5); ctx.lineTo(500 - 5.5, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(224,190,128,0.6)';
    for (const dx of [-15, 15]) {
      ctx.beginPath(); ctx.arc(500 + dx, y, 1.6, 0, TAU); ctx.fill();
    }
  } finally { ctx.restore(); }
}

const SUBTITLES = Object.freeze({
  one: '截至目前，人类共提交了 21 份答卷。',
  oneEn: 'To date, humanity has submitted 21 answers.',
  two: '鹈鹕本人对此尚未发表评论。',
  twoEn: 'The pelican himself has not yet commented.',
  end: '《鹈鹕测试》　完',
  endEn: 'PELICAN TEST · FIN',
  endNote: '全片虚构 · 仅致敬公有领域艺术',
});

function drawSubtitles(ctx, L) {
  const t = OUTRO_TIMINGS;
  const a1 = smoothstep(t.subtitle1In[0], t.subtitle1In[1], L) * (1 - smoothstep(t.subtitle1Out[0], t.subtitle1Out[1], L));
  const a2 = smoothstep(t.subtitle2In[0], t.subtitle2In[1], L) * (1 - smoothstep(t.subtitle2Out[0], t.subtitle2Out[1], L));
  const aEnd = smoothstep(t.endMarkIn[0], t.endMarkIn[1], L);
  const mainFont = '600 44px ' + FONT_ZH_SERIF;
  const enFont = 'italic 400 20px ' + FONT_EN_SERIF;

  if (a1 > 0.002) {
    drawCaptionOrnament(ctx, 820, a1);
    paintSubtitle(ctx, SUBTITLES.one, 500, 866, { font: mainFont, alpha: a1, ls: 2.2 });
    paintSubtitle(ctx, SUBTITLES.oneEn, 500, 914, { font: enFont, fill: 'rgba(228,214,188,0.72)', alpha: a1, ls: 0.7, shadow: false });
  }
  if (a2 > 0.002) {
    drawCaptionOrnament(ctx, 820, a2);
    paintSubtitle(ctx, SUBTITLES.two, 500, 866, { font: mainFont, alpha: a2, ls: 2.2 });
    paintSubtitle(ctx, SUBTITLES.twoEn, 500, 914, { font: enFont, fill: 'rgba(228,214,188,0.72)', alpha: a2, ls: 0.7, shadow: false });
  }
  if (aEnd > 0.002) {
    drawCaptionOrnament(ctx, 814, aEnd);
    paintSubtitle(ctx, SUBTITLES.end, 500, 862, { font: '600 46px ' + FONT_ZH_SERIF, alpha: aEnd, ls: 5 });
    paintSubtitle(ctx, SUBTITLES.endEn, 500, 910, { font: '600 17px ' + FONT_EN_SERIF, fill: 'rgba(230,214,182,0.86)', alpha: aEnd, ls: 5.2, shadow: false });
    paintSubtitle(ctx, SUBTITLES.endNote, 500, 940, { font: '400 15px ' + FONT_ZH_SERIF, fill: 'rgba(206,190,162,0.56)', alpha: aEnd, ls: 1.8, shadow: false });
  }
}

/* ------------------------------------------------------------------ *
 * 入口
 * ------------------------------------------------------------------ */

export function renderAt(ctx, env) {
  if (!ctx || typeof ctx.fillRect !== 'function') throw new TypeError('outro.renderAt 需要 CanvasRenderingContext2D');
  if (!env || !env.pose) throw new TypeError('outro.renderAt 需要包含 pose 的 env');
  const rawLocal = typeof env.local === 'number' && Number.isFinite(env.local) ? env.local : 0;
  const L = clamp(rawLocal, 0, 12);
  const cues = env.cues && env.cues.outro ? env.cues.outro : OUTRO_CUES;
  const flashes = cues.local && Array.isArray(cues.local.flashes) ? cues.local.flashes : OUTRO_CUES.local.flashes;
  const flash = maxFlash(L, flashes);

  const cam = computeCamera(L);
  cam.zoom *= 1 + 0.016 * flash;
  cam.x += Math.sin(L * 137.3) * 1.6 * flash;
  cam.y += Math.cos(L * 93.7) * 1.1 * flash;

  ctx.save();
  try {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    drawRoomBase(ctx);
    ctx.save();
    try {
      ctx.translate(500, 500);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);
      drawCeiling(ctx, flash);
      drawWallBase(ctx, flash);
      drawCells(ctx, cam, flash);
      drawFloor(ctx, cam);
      drawPass(ctx, L, env.pose, flash);
      drawWallLights(ctx, flash);
    } finally { ctx.restore(); }
    drawFlashAtmosphere(ctx, cam, L, flashes, flash);
    drawVignette(ctx);
    drawCaptionScrim(ctx);
    drawSubtitles(ctx, L);
  } finally {
    ctx.restore();
  }
}

export default { meta, renderAt };
