/**
 * 版块 15《诺斯费拉图》私有绘制模块：哥特大厅远景、斜升楼梯墙面、栏杆阴影、
 * 出口哥特拱门、老胶片暗角/划痕/颗粒，以及默片字幕卡与标题。
 *
 * 世界坐标约定：入口平地 y=842；大厅后墙随舞台 dx 以 1.0× 卷动（远景用 0.42× 视差），
 * 相机 zoom/climb 由 nosferatu.js 的 cameraAt() 统一给出；本模块只画世界层与屏幕叠加层。
 */

import {
  TAU, clamp, lerp, smoothstep, hash2, seededRandom, traceRoundedRect,
  FONT_ZH_SERIF, FONT_EN_SERIF, FONT_EN_SANS, drawGrain,
} from '../kit/index.js';
import { SCROLL_SPEED } from '../beat/timeline.js';

/* ------------------------------------------------------------------ */
/* 几何与相机                                                          */
/* ------------------------------------------------------------------ */

const X0 = 500 - SCROLL_SPEED * (3 - 1.25);
const X1 = 500 - SCROLL_SPEED * (3 - 5.2);
const SPAN = X1 - X0;
const STEPS = 15;
const RISE = 16;
const TOTAL_RISE = STEPS * RISE;
const LANDING_Y = 842 - TOTAL_RISE;
const EXIT_X = 500 - SCROLL_SPEED * (3 - 6);
const BAND_H = 460;
/** 默片标题卡（屏幕固定层）的左上角与尺寸：放左上，避开斜上登阶时向右上扬起的尖喙。 */
const TITLE_LEFT = -350;
const TITLE_TOP = 36;
const TITLE_W = 380;
const TITLE_H = 238;

export const GEOM = Object.freeze({
  X0, X1, SPAN, STEPS, RISE, TOTAL_RISE, LANDING_Y, EXIT_X, BAND_H,
  FLOOR_Y: 842,
  WALL_START: -1050,
  WALL_END: 2300,
  WORLD_LEFT: -1700,
  WORLD_RIGHT: 3600,
});

export const FILMO = Object.freeze({
  deep: '#050809',
  ink: '#080d0f',
  coal: '#101719',
  slate: '#1b2628',
  stone: '#2b3637',
  ash: '#58615b',
  mist: '#85887c',
  bone: '#d8d1b8',
  ivory: '#efe8ce',
  paper: '#e8e0c6',
  paperDark: '#cfc6a9',
  shadow: '#040708',
});

/** 英雄在居中版块（dx=0）时的世界 x：local=0 → -388.89，local=6 → 1388.89。 */
export function heroWorldX(local) {
  return 500 - SCROLL_SPEED * (3 - local);
}

/**
 * 相机参数：climb 为台阶整体下移量（使当前踏板所在台阶顶 = 屏幕 y=842），
 * zoom 绕 (500,842) 推近再回落到 1；w 为影子拉长变形权重，在 local=0 与 6 均为 0。
 */
export function cameraAt(local) {
  const qx = heroWorldX(local);
  const climb = climbAtX(qx);
  // 行走面剖面是两端平滑起落的 S 形坡度：影子随坡度俯仰，双轮切于台阶剖面。
  // 用两轮落点间的割线斜率（±175 world px）作为俯仰角，使前后轮对剖面的贴合误差对称且最小；
  // 俯仰在进入楼梯前与踏上顶层平台后严格归零（local=1.25 与 5.2 之外为 0）。
  const secant = (climbAtX(qx + 175) - climbAtX(qx - 175)) / 350;
  const tiltW = smoothstep(1.25, 1.34, local) * (1 - smoothstep(5.1, 5.2, local));
  const tilt = Math.atan(secant) * tiltW;
  const zoomIn = smoothstep(1.25, 3.05, local);
  const zoomOut = 1 - smoothstep(4.35, 5.92, local);
  const zoom = 1 + 0.10 * zoomIn * zoomOut;
  const w = smoothstep(0, 0.8, local) * (1 - smoothstep(5.05, 5.95, local));
  return {
    climb,
    zoom,
    w,
    tilt,
    sx: zoom * (1 - 0.06 * w),
    sy: zoom * (1 + 0.13 * w),
    shear: 0.05 * w * zoom,
  };
}

/** 台阶行走面的精确世界 y：入口平地 → 15 级台阶顶 → 顶层平台。 */
export function surfaceYAt(x) {
  if (x <= X0) return 842;
  if (x >= X1) return LANDING_Y;
  return 842 - climbAtX(x);
}

/**
 * 行走面剖面高度（相对入口平地，向上为正）：两端斜率为 0 的 S 形坡道，
 * 影子按此剖面的切线俯仰；台阶的踏步高度按同一曲线在每级中点取值。
 */
function climbAtX(x) {
  const t = clamp((x - X0) / SPAN, 0, 1);
  return TOTAL_RISE * 0.5 * (1 - Math.cos(Math.PI * t));
}

function stepX(j) {
  return X0 + (SPAN * j) / STEPS;
}

/** 第 j 级台阶踏面的世界 y（取剖面曲线在该级中点的值）。 */
function treadY(j) {
  return 842 - climbAtX(stepX(j + 0.5));
}

/** 楼梯墙面上沿的锯齿状光影切边（世界 y）。 */
function edgeTop(x) {
  const base = 842 - climbAtX(x) - BAND_H;
  const cellW = 174;
  const u = (x + 46) / cellW;
  const k = Math.floor(u);
  const f = u - k;
  const tri = f < 0.74 ? f / 0.74 : (1 - f) / 0.29;
  const amp = 18 + 56 * hash2(k, 5, 8123);
  const small = 6 * Math.sin(x * 0.041 + k * 1.7);
  return base + amp * tri + small;
}

/* ------------------------------------------------------------------ */
/* 小工具                                                              */
/* ------------------------------------------------------------------ */

function rgba(r, g, b, a) {
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  traceRoundedRect(ctx, x, y, w, h, r);
}

/** 尖拱（哥特拱）：两条圆弧在顶点相交。返回 { apex, R, e }。 */
export function traceGothicArch(ctx, cx, halfW, baseY, springY, sharp) {
  const s = sharp === undefined ? 0.1 : sharp;
  const e = halfW * s;
  const R = halfW + e;
  const h = Math.sqrt(R * R - e * e);
  const apex = springY - h;
  const theta = Math.atan2(h, e);
  ctx.moveTo(cx - halfW, baseY);
  ctx.lineTo(cx - halfW, springY);
  ctx.arc(cx + e, springY, R, Math.PI, Math.PI + theta, false);
  const rightStart = Math.PI * 2 - theta;
  ctx.arc(cx - e, springY, R, rightStart, Math.PI * 2, false);
  ctx.lineTo(cx + halfW, baseY);
  ctx.closePath();
  return { apex, R, e };
}

/** 较宽展的火焰式尖拱（用于远景大窗）：三次贝塞尔。 */
function traceLancet(ctx, cx, halfW, baseY, springY, apexY) {
  ctx.moveTo(cx - halfW, baseY);
  ctx.lineTo(cx - halfW, springY);
  ctx.bezierCurveTo(cx - halfW, springY - (springY - apexY) * 0.56, cx - halfW * 0.46, apexY + (springY - apexY) * 0.09, cx, apexY);
  ctx.bezierCurveTo(cx + halfW * 0.46, apexY + (springY - apexY) * 0.09, cx + halfW, springY - (springY - apexY) * 0.56, cx + halfW, springY);
  ctx.lineTo(cx + halfW, baseY);
  ctx.closePath();
}

function traceSmooth(ctx, pts, closed) {
  // Catmull-Rom 采样由 kit 提供一个轻量本地实现，避免与世界绘制互相耦合。
  const n = pts.length;
  if (n < 2) return;
  const per = 7;
  const segs = closed ? n : n - 1;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < segs; i += 1) {
    const p0 = closed ? pts[(i - 1 + n) % n] : pts[Math.max(i - 1, 0)];
    const p1 = pts[i % n];
    const p2 = pts[(i + 1) % n];
    const p3 = closed ? pts[(i + 2) % n] : pts[Math.min(i + 2, n - 1)];
    for (let k = 1; k <= per; k += 1) {
      const t = k / per;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y = 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      ctx.lineTo(x, y);
    }
  }
  if (closed) ctx.closePath();
}

/* ------------------------------------------------------------------ */
/* 远景：哥特大厅石墙 + 巨型火焰式尖拱窗 + 侧窗                          */
/* ------------------------------------------------------------------ */

const WALL_L = -1700;
const WALL_R = 3600;

function drawMasonry(ctx) {
  const rowH = 76;
  const blockW = 162;
  const top = -170;
  const bottom = 1260;
  const rows = Math.ceil((bottom - top) / rowH);
  for (let r = 0; r < rows; r += 1) {
    const y = top + r * rowH;
    const off = (r % 2) * blockW * 0.5 + (hash2(r, 7, 51) - 0.5) * 30;
    const cols = Math.ceil((WALL_R - WALL_L) / blockW) + 3;
    for (let c = -1; c < cols; c += 1) {
      const x = WALL_L - blockW + c * blockW + off;
      const h = hash2(c, r, 201);
      if (h > 0.5) {
        ctx.fillStyle = rgba(196, 200, 180, (0.014 + (h - 0.5) * 0.085).toFixed(3));
      } else {
        ctx.fillStyle = rgba(0, 0, 0, (0.03 + (0.5 - h) * 0.16).toFixed(3));
      }
      ctx.fillRect(x + 1.5, y + 1.5, blockW - 3, rowH - 3);
    }
  }
  ctx.save();
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  for (let r = 0; r <= rows; r += 1) {
    const y = top + r * rowH;
    ctx.moveTo(WALL_L, y);
    ctx.lineTo(WALL_R, y);
  }
  for (let r = 0; r < rows; r += 1) {
    const y = top + r * rowH;
    const off = (r % 2) * blockW * 0.5 + (hash2(r, 7, 51) - 0.5) * 30;
    const cols = Math.ceil((WALL_R - WALL_L) / blockW) + 3;
    for (let c = -1; c < cols; c += 1) {
      const x = WALL_L - blockW + c * blockW + off;
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
    }
  }
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(210,214,192,0.055)';
  ctx.beginPath();
  for (let r = 0; r < rows; r += 1) {
    const y = top + r * rowH + 1.5;
    ctx.moveTo(WALL_L, y);
    ctx.lineTo(WALL_R, y);
  }
  ctx.stroke();
  ctx.restore();
}

const CRACK_RND = seededRandom('nosferatu-wall-cracks-1922');
const WALL_CRACKS = Array.from({ length: 9 }, () => {
  const x = -700 + CRACK_RND() * 2100;
  const y = 60 + CRACK_RND() * 520;
  const pts = [{ x, y }];
  let cx = x;
  let cy = y;
  const n = 4 + Math.floor(CRACK_RND() * 5);
  for (let i = 0; i < n; i += 1) {
    cx += (CRACK_RND() - 0.35) * 42;
    cy += 14 + CRACK_RND() * 34;
    pts.push({ x: cx, y: cy });
  }
  return { pts, alpha: 0.25 + CRACK_RND() * 0.3, width: 1 + CRACK_RND() * 1.3 };
});

function drawWallCracks(ctx) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const c of WALL_CRACKS) {
    ctx.strokeStyle = rgba(0, 0, 0, c.alpha.toFixed(3));
    ctx.lineWidth = c.width;
    ctx.beginPath();
    ctx.moveTo(c.pts[0].x, c.pts[0].y);
    for (let i = 1; i < c.pts.length; i += 1) ctx.lineTo(c.pts[i].x, c.pts[i].y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSmallLancet(ctx, cx) {
  const halfW = 84;
  const baseY = 548;
  const springY = 322;
  ctx.save();
  let ap = null;
  ctx.beginPath();
  traceGothicArch(ctx, cx, halfW + 16, baseY + 6, springY + 4, 0.46);
  ctx.fillStyle = '#0d1416';
  ctx.fill();
  ctx.strokeStyle = 'rgba(94,100,88,0.55)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ap = traceGothicArch(ctx, cx, halfW, baseY, springY, 0.46);
  ctx.fillStyle = '#151c1d';
  ctx.fill();
  ctx.save();
  ctx.clip();
  const g = ctx.createLinearGradient(0, ap.apex, 0, baseY);
  g.addColorStop(0, '#c9c4ab');
  g.addColorStop(0.5, '#a8a693');
  g.addColorStop(1, '#6d7168');
  ctx.fillStyle = g;
  ctx.fillRect(cx - halfW - 4, ap.apex - 4, halfW * 2 + 8, baseY - ap.apex + 8);
  // 铅条菱格
  ctx.strokeStyle = 'rgba(18,24,24,0.28)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let k = -8; k <= 8; k += 1) {
    ctx.moveTo(cx - halfW + k * 28, baseY);
    ctx.lineTo(cx - halfW + k * 28 + 320, baseY - 320);
    ctx.moveTo(cx + halfW + k * 28, baseY);
    ctx.lineTo(cx + halfW + k * 28 - 320, baseY - 320);
  }
  ctx.stroke();
  // 石窗花格
  ctx.strokeStyle = '#101718';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.lineTo(cx, springY - 26);
  ctx.stroke();
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(cx, springY - 50, 24, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - halfW, springY + 20);
  ctx.lineTo(cx + halfW, springY + 20);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  traceGothicArch(ctx, cx, halfW, baseY, springY, 0.46);
  ctx.strokeStyle = '#0a1012';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.restore();
}

function drawGreatWindow(ctx) {
  const GX = 680;
  const HW = 680;
  const BASE = 578;
  const SPRING = 206;
  const APEX = -168;

  // 石制外框
  ctx.save();
  ctx.beginPath();
  traceLancet(ctx, GX, HW + 46, BASE + 14, SPRING + 10, APEX - 34);
  let og = ctx.createLinearGradient(0, APEX - 34, 0, BASE + 14);
  og.addColorStop(0, '#2c3637');
  og.addColorStop(0.5, '#1b2426');
  og.addColorStop(1, '#11191b');
  ctx.fillStyle = og;
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,152,132,0.38)';
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.beginPath();
  traceLancet(ctx, GX, HW + 22, BASE + 6, SPRING + 5, APEX - 16);
  ctx.strokeStyle = 'rgba(8,12,14,0.9)';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.beginPath();
  traceLancet(ctx, GX, HW + 22, BASE + 6, SPRING + 5, APEX - 16);
  ctx.strokeStyle = 'rgba(180,176,150,0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 内侧暗色窗洞
  ctx.beginPath();
  traceLancet(ctx, GX, HW, BASE, SPRING, APEX);
  ctx.fillStyle = '#0c1214';
  ctx.fill();
  ctx.save();
  ctx.clip();

  // 窗洞内整体玻璃底光
  const bg = ctx.createLinearGradient(0, APEX, 0, BASE);
  bg.addColorStop(0, '#d9d3b7');
  bg.addColorStop(0.55, '#c4c0a6');
  bg.addColorStop(1, '#9b9b8a');
  ctx.fillStyle = bg;
  ctx.fillRect(GX - HW - 10, APEX - 10, HW * 2 + 20, BASE - APEX + 20);

  // 整扇大窗的铅条菱格（上半部分也有玻璃质感）
  ctx.save();
  ctx.strokeStyle = 'rgba(24,30,28,0.20)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let k = -28; k <= 28; k += 1) {
    ctx.moveTo(GX - HW + k * 52, BASE + 10);
    ctx.lineTo(GX - HW + k * 52 + 760, BASE - 750);
    ctx.moveTo(GX + HW + k * 52, BASE + 10);
    ctx.lineTo(GX + HW + k * 52 - 760, BASE - 750);
  }
  ctx.stroke();
  ctx.restore();

  // 四扇长窗的光
  for (let i = 0; i < 4; i += 1) {
    const lcx = GX + (i - 1.5) * 340;
    const hw = 156;
    ctx.save();
    ctx.beginPath();
    traceLancet(ctx, lcx, hw, BASE - 4, 344, 152);
    ctx.fillStyle = '#f0e9cc';
    ctx.fill();
    ctx.clip();
    const lg = ctx.createLinearGradient(lcx, 140, lcx, BASE);
    const tone = i === 1 || i === 2 ? 1 : 0.9;
    lg.addColorStop(0, i % 2 === 0 ? '#ece5c9' : '#e4dcc0');
    lg.addColorStop(0.4, '#d5cfb3');
    lg.addColorStop(0.75, '#b6b39e');
    lg.addColorStop(1, '#8e9185');
    ctx.globalAlpha = tone;
    ctx.fillStyle = lg;
    ctx.fillRect(lcx - hw - 6, 130, hw * 2 + 12, BASE - 120);
    ctx.globalAlpha = 1;
    // 玻璃斑驳
    for (let k = 0; k < 12; k += 1) {
      const h1 = hash2(i * 13 + k, 3, 717);
      const h2 = hash2(i * 13 + k, 5, 717);
      const h3 = hash2(i * 13 + k, 7, 717);
      ctx.fillStyle = h3 > 0.5 ? rgba(255, 250, 228, (0.04 + h3 * 0.08).toFixed(3)) : rgba(38, 44, 38, (0.05 + (1 - h3) * 0.1).toFixed(3));
      ctx.beginPath();
      ctx.moveTo(lcx - hw + h1 * hw * 2, 160 + h2 * 180);
      ctx.lineTo(lcx - hw + h2 * hw * 2, 250 + h1 * 180);
      ctx.lineTo(lcx - hw + h1 * 1.4 * hw, 360 + h3 * 140);
      ctx.closePath();
      ctx.fill();
    }
    // 铅条菱格
    ctx.strokeStyle = 'rgba(24,30,28,0.25)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let k = -12; k <= 12; k += 1) {
      ctx.moveTo(lcx - hw + k * 46, BASE);
      ctx.lineTo(lcx - hw + k * 46 + 380, BASE - 380);
      ctx.moveTo(lcx + hw + k * 46, BASE);
      ctx.lineTo(lcx + hw + k * 46 - 380, BASE - 380);
    }
    ctx.stroke();
    ctx.restore();

    // 每扇长窗的石制窗棂边
    ctx.beginPath();
    traceLancet(ctx, lcx, hw, BASE - 4, 344, 152);
    ctx.strokeStyle = '#101718';
    ctx.lineWidth = 7.5;
    ctx.stroke();
    ctx.beginPath();
    traceLancet(ctx, lcx, hw - 5, BASE - 8, 344, 158);
    ctx.strokeStyle = 'rgba(238,231,205,0.2)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // 窗内的竖向铁条
    ctx.strokeStyle = 'rgba(16,22,22,0.6)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(lcx, 250);
    ctx.lineTo(lcx, BASE - 6);
    ctx.stroke();
  }

  // 顶部玫瑰圆窗
  const roseY = 112;
  const roseR = 52;
  ctx.save();
  ctx.beginPath();
  ctx.arc(GX, roseY, roseR, 0, TAU);
  ctx.fillStyle = '#ece5c9';
  ctx.fill();
  ctx.clip();
  const rg = ctx.createRadialGradient(GX - 12, roseY - 12, 4, GX, roseY, roseR);
  rg.addColorStop(0, '#f7f0d6');
  rg.addColorStop(0.6, '#dcd5b8');
  rg.addColorStop(1, '#a6a591');
  ctx.fillStyle = rg;
  ctx.fillRect(GX - roseR, roseY - roseR, roseR * 2, roseR * 2);
  ctx.strokeStyle = '#101718';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(GX, roseY, roseR, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 5;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * TAU + 0.12;
    ctx.beginPath();
    ctx.arc(GX + Math.cos(a) * 25, roseY + Math.sin(a) * 25, 13, 0, TAU);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(GX, roseY, 12, 0, TAU);
  ctx.fillStyle = '#101718';
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(GX, roseY, roseR, 0, TAU);
  ctx.strokeStyle = '#141c1d';
  ctx.lineWidth = 10;
  ctx.stroke();

  // 窗洞上的高光与暗角
  const shade = ctx.createLinearGradient(0, APEX, 0, BASE);
  shade.addColorStop(0, 'rgba(10,16,18,0.32)');
  shade.addColorStop(0.25, 'rgba(10,16,18,0)');
  shade.addColorStop(0.78, 'rgba(10,16,18,0)');
  shade.addColorStop(1, 'rgba(10,16,18,0.34)');
  ctx.fillStyle = shade;
  ctx.fillRect(GX - HW, APEX, HW * 2, BASE - APEX);

  // 玻璃内部的柔和光晕
  const bloom = ctx.createRadialGradient(GX, 300, 40, GX, 300, 760);
  bloom.addColorStop(0, 'rgba(255,250,222,0.28)');
  bloom.addColorStop(0.45, 'rgba(255,246,212,0.10)');
  bloom.addColorStop(1, 'rgba(255,246,212,0)');
  ctx.fillStyle = bloom;
  ctx.fillRect(GX - HW, APEX, HW * 2, BASE - APEX);

  ctx.restore(); // clip
  ctx.restore();
}

function drawFarHallRaw(ctx) {
  // 石墙底色
  const wall = ctx.createLinearGradient(0, -160, 0, 1000);
  wall.addColorStop(0, '#0b1214');
  wall.addColorStop(0.32, '#182325');
  wall.addColorStop(0.72, '#131c1e');
  wall.addColorStop(1, '#06090a');
  ctx.fillStyle = wall;
  ctx.fillRect(WALL_L, -260, WALL_R - WALL_L, 1660);

  // 窗光外溢
  const halo = ctx.createRadialGradient(680, 280, 100, 680, 280, 1180);
  halo.addColorStop(0, 'rgba(226,218,188,0.20)');
  halo.addColorStop(0.42, 'rgba(188,182,152,0.09)');
  halo.addColorStop(1, 'rgba(160,156,134,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(WALL_L, -260, WALL_R - WALL_L, 1500);

  drawMasonry(ctx);
  drawWallCracks(ctx);

  // 立柱/壁柱阴影，让石墙有纵深
  ctx.save();
  for (const px of [-560, 1468, 2080]) {
    const pg = ctx.createLinearGradient(px - 34, 0, px + 48, 0);
    pg.addColorStop(0, 'rgba(0,0,0,0)');
    pg.addColorStop(0.45, 'rgba(0,0,0,0.42)');
    pg.addColorStop(0.55, 'rgba(150,156,140,0.10)');
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pg;
    ctx.fillRect(px - 34, -120, 82, 1000);
  }
  ctx.restore();

  drawSmallLancet(ctx, -430);
  drawSmallLancet(ctx, 1650);
  drawGreatWindow(ctx);

  // 顶部垂落的暗影（大厅高处）
  const topShade = ctx.createLinearGradient(0, -200, 0, 70);
  topShade.addColorStop(0, 'rgba(0,0,0,0.72)');
  topShade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topShade;
  ctx.fillRect(WALL_L, -260, WALL_R - WALL_L, 340);
}

/* ------------------------------------------------------------------ */
/* 中景：斜升楼梯墙面（透光墙面）与栏杆阴影                              */
/* ------------------------------------------------------------------ */

function swathPath(ctx) {
  const XA = GEOM.WALL_START;
  const XB = GEOM.WALL_END;
  ctx.beginPath();
  ctx.moveTo(XA, edgeTop(XA));
  for (let x = XA + 18; x < XB; x += 18) ctx.lineTo(x, edgeTop(x));
  ctx.lineTo(XB, edgeTop(XB));
  ctx.lineTo(XB, LANDING_Y);
  ctx.lineTo(X1, LANDING_Y);
  for (let j = STEPS - 1; j >= 0; j -= 1) {
    ctx.lineTo(stepX(j + 1), treadY(j));
    ctx.lineTo(stepX(j), treadY(j));
  }
  ctx.lineTo(X0, 842);
  ctx.lineTo(XA, 842);
  ctx.closePath();
}

const WALL_SCRATCHES = (() => {
  const rnd = seededRandom('nosferatu-plaster-1922');
  const arr = [];
  for (let i = 0; i < 70; i += 1) {
    const x = -1000 + rnd() * 3250;
    const y = 40 + rnd() * 760;
    const len = 10 + rnd() * 46;
    const ang = (rnd() - 0.5) * 0.9 + (rnd() < 0.5 ? 0 : Math.PI / 2);
    arr.push({ x, y, x2: x + Math.cos(ang) * len, y2: y + Math.sin(ang) * len, a: 0.05 + rnd() * 0.13, w: 0.8 + rnd() * 1.2, light: rnd() > 0.45 });
  }
  return arr;
})();

const WALL_CRACKS_MID = (() => {
  const rnd = seededRandom('nosferatu-mid-cracks-1922');
  const arr = [];
  for (let i = 0; i < 12; i += 1) {
    const x = -950 + rnd() * 2800;
    const y = 160 + rnd() * 520;
    const pts = [{ x, y }];
    let px = x;
    let py = y;
    const n = 4 + Math.floor(rnd() * 5);
    for (let k = 0; k < n; k += 1) {
      px += (rnd() - 0.4) * 36;
      py += 10 + rnd() * 26;
      pts.push({ x: px, y: py });
    }
    arr.push({ pts, a: 0.14 + rnd() * 0.24, w: 0.9 + rnd() * 1.4 });
  }
  return arr;
})();

function drawWallTexture(ctx) {
  // 石材横缝与竖缝（在明亮的斜坡墙面上若隐若现）
  ctx.save();
  ctx.lineWidth = 1.4;
  for (let r = 0; r < 14; r += 1) {
    const y = 60 + r * 68;
    ctx.strokeStyle = rgba(40, 40, 30, 0.10);
    ctx.beginPath();
    ctx.moveTo(GEOM.WALL_START, y);
    ctx.lineTo(GEOM.WALL_END, y);
    ctx.stroke();
    ctx.strokeStyle = rgba(255, 250, 225, 0.10);
    ctx.beginPath();
    ctx.moveTo(GEOM.WALL_START, y + 1.6);
    ctx.lineTo(GEOM.WALL_END, y + 1.6);
    ctx.stroke();
    for (let c = 0; c < 24; c += 1) {
      const x = GEOM.WALL_START + c * 148 + (r % 2) * 74 + (hash2(c, r, 511) - 0.5) * 12;
      ctx.strokeStyle = rgba(40, 40, 30, 0.09);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 68);
      ctx.stroke();
    }
  }
  // 划痕/斑点
  ctx.lineCap = 'round';
  for (const s of WALL_SCRATCHES) {
    ctx.strokeStyle = s.light ? rgba(250, 244, 218, s.a.toFixed(3)) : rgba(42, 38, 28, s.a.toFixed(3));
    ctx.lineWidth = s.w;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  for (const c of WALL_CRACKS_MID) {
    ctx.strokeStyle = rgba(30, 28, 22, c.a.toFixed(3));
    ctx.lineWidth = c.w;
    ctx.beginPath();
    ctx.moveTo(c.pts[0].x, c.pts[0].y);
    for (let i = 1; i < c.pts.length; i += 1) ctx.lineTo(c.pts[i].x, c.pts[i].y);
    ctx.stroke();
  }
  // 水渍/潮气：柔软的竖向暗斑
  for (let i = 0; i < 10; i += 1) {
    const x = -900 + hash2(i, 3, 921) * 2900;
    const w = 40 + hash2(i, 5, 921) * 90;
    const g = ctx.createLinearGradient(0, 120, 0, 880);
    const a = 0.05 + hash2(i, 9, 921) * 0.07;
    g.addColorStop(0, rgba(30, 30, 24, 0));
    g.addColorStop(0.5, rgba(30, 30, 24, a.toFixed(3)));
    g.addColorStop(1, rgba(30, 30, 24, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x, 100, w, 800);
  }
  ctx.restore();
}

function drawRailShadow(ctx) {
  const railAt = (x) =>
    842 - climbAtX(x) - 150 + 10;
  const DX = 20;
  const DY = 10;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 斜向的扶手阴影（主体）
  ctx.strokeStyle = 'rgba(13,17,18,0.55)';
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(X0 + 10 + DX, railAt(X0 + 10));
  ctx.lineTo(X1 - 6 + DX, railAt(X1 - 6));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(13,17,18,0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(X0 + 10 + DX, railAt(X0 + 10) + 16);
  ctx.lineTo(X1 - 6 + DX, railAt(X1 - 6) + 16);
  ctx.stroke();

  // 栏杆立柱影
  const spacing = 36.2;
  let count = 0;
  for (let x = X0 + 46; x < X1 - 6; x += spacing) {
    const top = railAt(x);
    const foot = surfaceYAt(x - DX) - 3;
    const h = foot - top;
    if (h < 30) continue;
    const big = count % 5 === 0;
    ctx.strokeStyle = big ? 'rgba(13,17,18,0.46)' : 'rgba(13,17,18,0.30)';
    ctx.lineWidth = big ? 9 : 5.5;
    ctx.beginPath();
    ctx.moveTo(x, top + 10);
    ctx.lineTo(x, foot);
    ctx.stroke();
    if (big) {
      // 尖顶柱头影
      ctx.fillStyle = 'rgba(13,17,18,0.42)';
      ctx.beginPath();
      ctx.moveTo(x, top - 14);
      ctx.lineTo(x + 15, top + 4);
      ctx.lineTo(x, top + 22);
      ctx.lineTo(x - 15, top + 4);
      ctx.closePath();
      ctx.fill();
    } else {
      // 哥特式尖拱镂空：每两根立柱之间挂一小段弧
      ctx.strokeStyle = 'rgba(13,17,18,0.24)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x, top + 40);
      ctx.quadraticCurveTo(x + spacing / 2, top + 22, x + spacing, top + 40);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, top + 40);
      ctx.quadraticCurveTo(x + spacing / 2, top + 58, x + spacing, top + 40);
      ctx.stroke();
    }
    count += 1;
  }
  ctx.restore();
}

function drawStairWallRaw(ctx) {
  const XA = GEOM.WALL_START;
  const XB = GEOM.WALL_END;
  ctx.save();
  swathPath(ctx);
  const fill = ctx.createLinearGradient(0, -160, 0, 900);
  fill.addColorStop(0, '#d6cfb5');
  fill.addColorStop(0.3, '#c9c2a8');
  fill.addColorStop(0.62, '#b3ad95');
  fill.addColorStop(0.86, '#938e7b');
  fill.addColorStop(1, '#6b6a5d');
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  ctx.clip();
  drawWallTexture(ctx);
  drawRailShadow(ctx);
  // 顶部受光的柔和亮带
  const topGlow = ctx.createLinearGradient(0, 0, 0, 250);
  topGlow.addColorStop(0, 'rgba(255,250,224,0.28)');
  topGlow.addColorStop(1, 'rgba(255,250,224,0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(XA, -200, XB - XA, 700);
  ctx.restore();

  // 锯齿状上沿：一条克制的深色勾边，让光影切割更锋利
  ctx.beginPath();
  ctx.moveTo(XA, edgeTop(XA));
  for (let x = XA + 18; x < XB; x += 18) ctx.lineTo(x, edgeTop(x));
  ctx.lineTo(XB, edgeTop(XB));
  ctx.strokeStyle = 'rgba(7,11,13,0.92)';
  ctx.lineWidth = 4.2;
  ctx.lineJoin = 'miter';
  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 中景：楼梯实体、入口平地、顶层平台                                    */
/* ------------------------------------------------------------------ */

function traceStairMass(ctx) {
  const L = GEOM.WORLD_LEFT;
  const R = GEOM.WORLD_RIGHT;
  ctx.beginPath();
  ctx.moveTo(L, 1500);
  ctx.lineTo(L, 842);
  ctx.lineTo(X0, 842);
  for (let j = 0; j < STEPS; j += 1) {
    ctx.lineTo(stepX(j), treadY(j));
    ctx.lineTo(stepX(j + 1), treadY(j));
  }
  ctx.lineTo(X1, LANDING_Y);
  ctx.lineTo(R, LANDING_Y);
  ctx.lineTo(R, 1500);
  ctx.closePath();
}

function drawEntranceFloor(ctx) {
  const L = GEOM.WORLD_LEFT;
  ctx.save();
  ctx.beginPath();
  ctx.rect(L, 842, X0 - L, 660);
  ctx.clip();
  const g = ctx.createLinearGradient(0, 842, 0, 1080);
  g.addColorStop(0, '#5b5a4e');
  g.addColorStop(0.25, '#42443c');
  g.addColorStop(0.6, '#222521');
  g.addColorStop(1, '#090c0d');
  ctx.fillStyle = g;
  ctx.fillRect(L, 842, X0 - L, 660);

  // 透视石板
  const rowY = [842, 870, 906, 952, 1010, 1084, 1180, 1310, 1500];
  ctx.save();
  for (let r = 0; r < rowY.length - 1; r += 1) {
    const yA = rowY[r];
    const yB = rowY[r + 1];
    const stepW = 132 * (1 + r * 0.2);
    const n = 26;
    for (let c = -1; c < n + 1; c += 1) {
      const spanA = stepW;
      const spanB = stepW * 1.2;
      const xA = X0 - (c + (r % 2) * 0.5) * spanA;
      const xB = X0 - (c + (r % 2) * 0.5) * spanB + spanB * 0.12 * (r % 2 ? 1 : -1);
      const tone = hash2(c, r, 411);
      ctx.fillStyle = tone > 0.5 ? rgba(230, 222, 196, (0.025 + (tone - 0.5) * 0.09).toFixed(3)) : rgba(0, 0, 0, (0.05 + (0.5 - tone) * 0.16).toFixed(3));
      ctx.beginPath();
      ctx.moveTo(xA, yA);
      ctx.lineTo(xA - spanA, yA);
      ctx.lineTo(xB - spanB, yB);
      ctx.lineTo(xB, yB);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(4,7,8,0.52)';
      ctx.lineWidth = 1.7;
      ctx.stroke();
    }
  }
  ctx.restore();

  // 每级石板的受光边
  for (let r = 0; r < rowY.length - 1; r += 1) {
    ctx.strokeStyle = rgba(230, 222, 196, (0.16 - r * 0.018).toFixed(3));
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(L, rowY[r] + 1.2);
    ctx.lineTo(X0, rowY[r] + 1.2);
    ctx.stroke();
  }

  // 微弱的反光椭圆
  const sheen = ctx.createLinearGradient(0, 842, 0, 990);
  sheen.addColorStop(0, 'rgba(240,232,206,0.22)');
  sheen.addColorStop(0.4, 'rgba(240,232,206,0.05)');
  sheen.addColorStop(1, 'rgba(240,232,206,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(L, 842, X0 - L, 150);
  ctx.restore();

  // 入口地面基准线（双轮正落其上）
  ctx.save();
  ctx.strokeStyle = 'rgba(238,230,204,0.82)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(L, 842);
  ctx.lineTo(X0, 842);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(L, 845.5);
  ctx.lineTo(X0, 845.5);
  ctx.stroke();
  ctx.restore();
}

function drawLandingFloor(ctx) {
  const R = GEOM.WORLD_RIGHT;
  ctx.save();
  ctx.beginPath();
  ctx.rect(X1, LANDING_Y, R - X1, 950);
  ctx.clip();
  const g = ctx.createLinearGradient(0, LANDING_Y, 0, 1010);
  g.addColorStop(0, '#6a6858');
  g.addColorStop(0.22, '#4d4d43');
  g.addColorStop(0.55, '#2a2c27');
  g.addColorStop(1, '#0a0d0e');
  ctx.fillStyle = g;
  ctx.fillRect(X1, LANDING_Y, R - X1, 950);

  const rowY = [602, 628, 662, 704, 758, 826, 912, 1022, 1160, 1340];
  for (let r = 0; r < rowY.length - 1; r += 1) {
    const yA = rowY[r];
    const yB = rowY[r + 1];
    const stepW = 150 * (1 + r * 0.17);
    const n = 18;
    for (let c = -1; c < n + 1; c += 1) {
      const xA = X1 + (c + (r % 2) * 0.5) * stepW;
      const xB = X1 + (c + (r % 2) * 0.5) * stepW * 1.18;
      const tone = hash2(c + 31, r + 5, 731);
      ctx.fillStyle = tone > 0.5 ? rgba(236, 228, 202, (0.03 + (tone - 0.5) * 0.11).toFixed(3)) : rgba(0, 0, 0, (0.06 + (0.5 - tone) * 0.2).toFixed(3));
      ctx.beginPath();
      ctx.moveTo(xA, yA);
      ctx.lineTo(xA + stepW, yA);
      ctx.lineTo(xB + stepW * 1.18, yB);
      ctx.lineTo(xB, yB);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(4,7,8,0.5)';
      ctx.lineWidth = 1.7;
      ctx.stroke();
    }
  }
  for (let r = 1; r < rowY.length - 1; r += 1) {
    ctx.strokeStyle = rgba(236, 228, 202, (0.17 - r * 0.012).toFixed(3));
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(X1, rowY[r] + 1.2);
    ctx.lineTo(R, rowY[r] + 1.2);
    ctx.stroke();
  }
  // 门口光的倒影
  const spill = ctx.createRadialGradient(EXIT_X, LANDING_Y + 30, 40, EXIT_X, LANDING_Y + 40, 760);
  spill.addColorStop(0, 'rgba(250,242,214,0.42)');
  spill.addColorStop(0.4, 'rgba(240,232,204,0.16)');
  spill.addColorStop(1, 'rgba(240,232,204,0)');
  ctx.fillStyle = spill;
  ctx.fillRect(X1, LANDING_Y, R - X1, 760);
  ctx.restore();

  // 平台基线
  ctx.save();
  ctx.strokeStyle = 'rgba(240,233,208,0.86)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(X1, LANDING_Y);
  ctx.lineTo(R, LANDING_Y);
  ctx.stroke();
  ctx.restore();
}

function drawStairMassRaw(ctx) {
  ctx.save();
  traceStairMass(ctx);
  const g = ctx.createLinearGradient(0, 300, 0, 1000);
  g.addColorStop(0, '#0b1113');
  g.addColorStop(0.5, '#0a0e10');
  g.addColorStop(1, '#040708');
  ctx.fillStyle = g;
  ctx.fill();

  // 台阶体上的暗纹与横向石缝
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(190,184,156,0.055)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let k = 0; k < 22; k += 1) {
    const y = 560 + k * 36;
    ctx.moveTo(GEOM.WORLD_LEFT, y);
    ctx.lineTo(GEOM.WORLD_RIGHT, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190,184,156,0.04)';
  ctx.beginPath();
  for (let k = 0; k < 46; k += 1) {
    const x = GEOM.WORLD_LEFT + k * 112 + (k % 3) * 13;
    ctx.moveTo(x, 500);
    ctx.lineTo(x, 1400);
  }
  ctx.stroke();
  ctx.restore();

  drawEntranceFloor(ctx);
  drawLandingFloor(ctx);

  // 踏步：高度沿 S 形剖面取值（中段台阶更高、两端逐渐变浅），影子按同一切线俯仰登阶
  ctx.save();
  ctx.lineJoin = 'round';
  for (let j = 0; j < STEPS; j += 1) {
    const xj = stepX(j);
    const xj1 = stepX(j + 1);
    const yTop = treadY(j);
    const yPrev = j === 0 ? 842 : treadY(j - 1);
    const rise = yPrev - yTop;
    // 立面（竖面）受光
    const rg = ctx.createLinearGradient(xj - 9, 0, xj + 3, 0);
    rg.addColorStop(0, 'rgba(120,120,104,0)');
    rg.addColorStop(0.55, 'rgba(176,172,150,0.52)');
    rg.addColorStop(1, 'rgba(238,230,202,0.92)');
    ctx.fillStyle = rg;
    ctx.fillRect(xj - 9, yTop, 12, rise);
    // 踏面上的柔和反光
    const tg = ctx.createLinearGradient(0, yTop, 0, yTop + 11);
    tg.addColorStop(0, 'rgba(232,224,196,0.28)');
    tg.addColorStop(1, 'rgba(232,224,196,0)');
    ctx.fillStyle = tg;
    ctx.fillRect(xj, yTop, xj1 - xj, 11);
    // 踏面边线
    ctx.strokeStyle = 'rgba(240,233,208,0.9)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(xj, yTop);
    ctx.lineTo(xj1, yTop);
    ctx.stroke();
    // 踏面下缘阴影
    ctx.strokeStyle = 'rgba(0,0,0,0.68)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(xj + 2, yTop + 2.6);
    ctx.lineTo(xj1, yTop + 2.6);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 中景：出口哥特拱门                                                   */
/* ------------------------------------------------------------------ */

const PORTAL = Object.freeze({ cx: EXIT_X, baseY: LANDING_Y, halfW: 540, springY: LANDING_Y - 230, sharp: 0.1 });

function portalInteriorStatic(ctx) {
  // 门洞内铺满整幅开口的强光渐变（必须覆盖尖拱顶，不能只从起拱线开始）
  const g = ctx.createRadialGradient(PORTAL.cx, PORTAL.baseY - 470, 30, PORTAL.cx, PORTAL.baseY - 470, 900);
  g.addColorStop(0, '#fdf8e4');
  g.addColorStop(0.3, '#f4edd4');
  g.addColorStop(0.55, '#e3dcc2');
  g.addColorStop(0.78, '#c9c5ad');
  g.addColorStop(1, '#a2a290');
  ctx.fillStyle = g;
  ctx.fillRect(PORTAL.cx - 800, -500, 1600, 1800);
  // 顶部天光：让尖拱顶也不发暗
  const top = ctx.createLinearGradient(0, -260, 0, 300);
  top.addColorStop(0, 'rgba(255,252,238,0.55)');
  top.addColorStop(0.55, 'rgba(255,252,238,0.16)');
  top.addColorStop(1, 'rgba(255,252,238,0)');
  ctx.fillStyle = top;
  ctx.fillRect(PORTAL.cx - 800, -400, 1600, 800);
  // 底部地台反光
  const bottom = ctx.createLinearGradient(0, PORTAL.baseY - 140, 0, PORTAL.baseY);
  bottom.addColorStop(0, 'rgba(255,252,236,0)');
  bottom.addColorStop(1, 'rgba(255,253,240,0.55)');
  ctx.fillStyle = bottom;
  ctx.fillRect(PORTAL.cx - 700, PORTAL.baseY - 140, 1400, 150);
}

/** 门洞内的放射光条与浮尘：随时间轻微呼吸，独立于静态缓存逐帧绘制。 */
export function drawPortalBeams(ctx, t) {
  ctx.save();
  ctx.beginPath();
  traceGothicArch(ctx, PORTAL.cx, PORTAL.halfW, PORTAL.baseY, PORTAL.springY, PORTAL.sharp);
  ctx.clip();
  const ox = PORTAL.cx;
  const oy = PORTAL.baseY + 40;
  for (let i = 0; i < 22; i += 1) {
    const a = -Math.PI + (i / 21) * Math.PI;
    const w = 0.032 + 0.024 * hash2(i, 3, 777);
    const r1 = 1100;
    const swing = 0.004 * Math.sin(t * 0.7 + i * 1.3);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,246,0.46)' : 'rgba(96,100,88,0.10)';
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.cos(a - w + swing) * r1, oy + Math.sin(a - w + swing) * r1);
    ctx.lineTo(ox + Math.cos(a + w + swing) * r1, oy + Math.sin(a + w + swing) * r1);
    ctx.closePath();
    ctx.fill();
  }
  // 浮尘在光柱里明灭
  for (let i = 0; i < 30; i += 1) {
    const px = ox - 430 + hash2(i, 11, 901) * 860 + Math.sin(t * 0.5 + i) * 8;
    const py = 120 + hash2(i, 13, 901) * 660 + Math.cos(t * 0.43 + i * 2.1) * 10;
    const r = 1.4 + hash2(i, 17, 901) * 2.8;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * (0.9 + hash2(i, 23, 901) * 1.3) + i * 1.7));
    ctx.fillStyle = rgba(255, 252, 232, (0.3 + 0.5 * hash2(i, 19, 901) * tw).toFixed(3));
    ctx.beginPath();
    ctx.arc(px, py, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawPortalStatic(ctx) {
  const { cx, baseY, halfW, springY, sharp } = PORTAL;
  ctx.save();

  // 门外溢出到墙面的柔光
  const halo = ctx.createRadialGradient(cx, baseY - 300, 80, cx, baseY - 260, 980);
  halo.addColorStop(0, 'rgba(255,246,214,0.34)');
  halo.addColorStop(0.45, 'rgba(240,232,200,0.12)');
  halo.addColorStop(1, 'rgba(240,232,200,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(cx - 1000, baseY - 1200, 2000, 1700);

  // 多重拱券外框（石质）
  const layers = [
    { hw: halfW + 68, fill: '#121a1c', stroke: 'rgba(120,124,108,0.40)', lw: 3.5 },
    { hw: halfW + 46, fill: '#202b2d', stroke: 'rgba(150,150,128,0.42)', lw: 3 },
    { hw: halfW + 24, fill: '#2a3536', stroke: 'rgba(178,172,146,0.42)', lw: 2.4 },
  ];
  for (const layer of layers) {
    ctx.beginPath();
    traceGothicArch(ctx, cx, layer.hw, baseY + 14, springY + 10, sharp);
    ctx.fillStyle = layer.fill;
    ctx.fill();
    ctx.strokeStyle = layer.stroke;
    ctx.lineWidth = layer.lw;
    ctx.stroke();
  }

  // 两根侧柱（门框两侧的束柱）
  for (const side of [-1, 1]) {
    const px = cx + side * (halfW + 30);
    const cw = 86;
    const cg = ctx.createLinearGradient(px, 0, px + side * cw, 0);
    cg.addColorStop(0, '#0d1416');
    cg.addColorStop(0.4, '#222d2e');
    cg.addColorStop(0.62, '#3a4543');
    cg.addColorStop(1, '#0c1214');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.rect(Math.min(px, px + side * cw), springY + 2, cw, baseY - springY + 10);
    ctx.fill();
    // 柱头
    ctx.fillStyle = '#3d473f';
    ctx.fillRect(Math.min(px, px + side * cw) - 8, springY - 16, cw + 16, 22);
    ctx.fillStyle = 'rgba(230,222,194,0.38)';
    ctx.fillRect(Math.min(px, px + side * cw) - 8, springY - 16, cw + 16, 3.2);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(Math.min(px, px + side * cw) - 4, springY + 6, cw + 8, 5);
    // 柱身凹槽
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2.2;
    for (let k = 1; k <= 3; k += 1) {
      const lx = px + side * (cw * k) / 4;
      ctx.beginPath();
      ctx.moveTo(lx, springY + 10);
      ctx.lineTo(lx, baseY + 8);
      ctx.stroke();
    }
    // 柱基
    ctx.fillStyle = '#252d2c';
    ctx.fillRect(Math.min(px, px + side * cw) - 10, baseY - 18, cw + 20, 22);
    ctx.fillStyle = 'rgba(230,222,194,0.25)';
    ctx.fillRect(Math.min(px, px + side * cw) - 10, baseY - 18, cw + 20, 2.4);
  }

  // 门洞内部
  ctx.save();
  ctx.beginPath();
  traceGothicArch(ctx, cx, halfW, baseY, springY, sharp);
  ctx.clip();
  portalInteriorStatic(ctx);
  ctx.restore();

  // 门洞边缘暗线
  ctx.beginPath();
  traceGothicArch(ctx, cx, halfW, baseY, springY, sharp);
  ctx.strokeStyle = 'rgba(8,12,14,0.96)';
  ctx.lineWidth = 11;
  ctx.stroke();
  ctx.beginPath();
  traceGothicArch(ctx, cx, halfW - 7, baseY - 2, springY, sharp);
  ctx.strokeStyle = 'rgba(236,228,200,0.36)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 尖拱拱肩上的叶状石雕（crockets）：沿最外层拱线排布
  const outerHW = halfW + 68;
  const ee = outerHW * sharp;
  const RR = outerHW + ee;
  const hh = Math.sqrt(RR * RR - ee * ee);
  const theta = Math.atan2(hh, ee);
  const crockets = [];
  for (let i = 1; i <= 8; i += 1) {
    const f = i / 9;
    const aLeft = Math.PI + theta * f;
    crockets.push({ x: cx + ee + Math.cos(aLeft) * (RR + 12), y: springY + 10 + Math.sin(aLeft) * (RR + 12), dir: -1 });
    const aRight = Math.PI * 2 - theta * f;
    crockets.push({ x: cx - ee + Math.cos(aRight) * (RR + 12), y: springY + 10 + Math.sin(aRight) * (RR + 12), dir: 1 });
  }
  for (const c of crockets) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.dir * 0.55);
    ctx.fillStyle = '#141c1e';
    ctx.beginPath();
    ctx.moveTo(-12, 6);
    ctx.quadraticCurveTo(-6, -22, 18, -16);
    ctx.quadraticCurveTo(6, -8, 8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,158,134,0.42)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }

  // 两侧的小尖塔（pinnacles）
  for (const side of [-1, 1]) {
    const px = cx + side * (halfW + 122);
    const topY = springY - 300;
    ctx.fillStyle = '#182123';
    ctx.beginPath();
    ctx.moveTo(px - 30, springY + 30);
    ctx.lineTo(px - 30, topY + 86);
    ctx.lineTo(px - 16, topY + 70);
    ctx.lineTo(px - 16, topY + 34);
    ctx.lineTo(px, topY);
    ctx.lineTo(px + 16, topY + 34);
    ctx.lineTo(px + 16, topY + 70);
    ctx.lineTo(px + 30, topY + 86);
    ctx.lineTo(px + 30, springY + 30);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,150,130,0.42)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.58)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px, topY + 34);
    ctx.lineTo(px, springY + 24);
    ctx.stroke();
    // 尖顶小十字
    ctx.strokeStyle = 'rgba(186,180,154,0.72)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(px, topY - 18);
    ctx.lineTo(px, topY + 6);
    ctx.moveTo(px - 8, topY - 7);
    ctx.lineTo(px + 8, topY - 7);
    ctx.stroke();
  }

  // 拱顶石（小盾徽）
  const apexY = springY - hh;
  ctx.save();
  ctx.translate(cx, apexY + 12);
  ctx.fillStyle = '#273234';
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(24, -18);
  ctx.lineTo(19, 14);
  ctx.lineTo(0, 34);
  ctx.lineTo(-19, 14);
  ctx.lineTo(-24, -18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(196,188,158,0.62)';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  // 盾徽里的抽象鹈鹕侧影（小三角喙 + 圆身）
  ctx.fillStyle = 'rgba(206,198,168,0.78)';
  ctx.beginPath();
  ctx.ellipse(-2, 3, 9, 7, -0.3, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(5, -1);
  ctx.lineTo(19, 2);
  ctx.lineTo(6, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 右侧柱旁的黄铜铭牌：只许影子通行
  drawShadowPlaque(ctx, cx + halfW + 168, baseY - 150);

  ctx.restore();
}

function drawShadowPlaque(ctx, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.015);
  const w = 268;
  const h = 108;
  roundRectPath(ctx, -w / 2 + 4, -h / 2 + 5, w, h, 6);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();
  const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  g.addColorStop(0, '#222d2d');
  g.addColorStop(0.5, '#3d4946');
  g.addColorStop(1, '#1a2324');
  roundRectPath(ctx, -w / 2, -h / 2, w, h, 6);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(208,198,164,0.62)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  roundRectPath(ctx, -w / 2 + 7, -h / 2 + 7, w - 14, h - 14, 3);
  ctx.strokeStyle = 'rgba(208,198,164,0.30)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = 'rgba(236,226,192,0.92)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 19px ' + FONT_EN_SERIF;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '2.4px';
  ctx.fillText('NUR FÜR SCHATTEN', 1, -19);
  ctx.font = '600 24px ' + FONT_ZH_SERIF;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
  ctx.fillText('仅限影子通行', 2, 16);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.strokeStyle = 'rgba(220,208,172,0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-92, -2);
  ctx.lineTo(-18, -2);
  ctx.moveTo(18, -2);
  ctx.lineTo(92, -2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(224,212,176,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(5, -2);
  ctx.lineTo(0, 4);
  ctx.lineTo(-5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 屏幕固定层：老电影暗角、颗粒、划痕、光斑                              */
/* ------------------------------------------------------------------ */

function drawFilmVignetteRaw(ctx) {
  ctx.save();
  ctx.translate(500, 486);
  ctx.scale(1.24, 1);
  const g = ctx.createRadialGradient(0, 0, 240, 0, 0, 880);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.42, 'rgba(0,0,0,0.05)');
  g.addColorStop(0.68, 'rgba(0,0,0,0.34)');
  g.addColorStop(0.86, 'rgba(0,0,0,0.74)');
  g.addColorStop(1, 'rgba(0,0,0,0.96)');
  ctx.fillStyle = g;
  ctx.fillRect(-1000, -900, 2000, 1800);
  ctx.restore();

  // 上下边缘的胶片压暗
  const top = ctx.createLinearGradient(0, -70, 0, 100);
  top.addColorStop(0, 'rgba(0,0,0,0.62)');
  top.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = top;
  ctx.fillRect(-450, -70, 1900, 180);
  const bottom = ctx.createLinearGradient(0, 870, 0, 1010);
  bottom.addColorStop(0, 'rgba(0,0,0,0)');
  bottom.addColorStop(1, 'rgba(0,0,0,0.78)');
  ctx.fillStyle = bottom;
  ctx.fillRect(-450, 870, 1900, 150);
}

function drawFilmGrainRaw(ctx) {
  drawGrain(ctx, { x: -450, y: -40, width: 1900, height: 1080 }, {
    seed: 'nosferatu-grain-1922', size: 160, alpha: 0.34,
    dark: [0, 0, 0], light: [238, 231, 206], threshold: 0.3, strength: 1.3,
  });
}

const SCRATCHES = (() => {
  const rnd = seededRandom('nosferatu-scratches-1922');
  const arr = [];
  for (let i = 0; i < 11; i += 1) {
    arr.push({
      x: -330 + rnd() * 1680,
      y0: rnd() * 260,
      y1: 700 + rnd() * 330,
      w: 0.8 + rnd() * 1.5,
      a: 0.07 + rnd() * 0.2,
      sp: 9 + rnd() * 17,
      ph: rnd() * TAU,
      drift: (rnd() - 0.5) * 0.8,
      warm: rnd() > 0.5,
    });
  }
  return arr;
})();

export function drawFilmDust(ctx, t) {
  const frame = Math.floor(t * 18);
  ctx.save();
  // 常驻细划痕（呼吸式明灭，位置仅随 t 微漂）
  for (const s of SCRATCHES) {
    const a = s.a * (0.45 + 0.55 * Math.abs(Math.sin(t * s.sp + s.ph)));
    ctx.strokeStyle = s.warm ? rgba(238, 232, 208, a.toFixed(3)) : rgba(0, 0, 0, Math.min(0.6, a * 1.6).toFixed(3));
    ctx.lineWidth = s.w;
    ctx.beginPath();
    const x = s.x + Math.sin(t * s.drift + s.ph) * 2.2;
    ctx.moveTo(x, s.y0 + Math.sin(t * 0.9 + s.ph) * 12);
    ctx.quadraticCurveTo(x + 1.6, (s.y0 + s.y1) / 2, x - 0.6, s.y1);
    ctx.stroke();
  }
  // 逐格变化的短划痕
  for (let i = 0; i < 5; i += 1) {
    const h = Math.floor(hash2(frame, i, 301) * 3);
    if (h === 0) continue;
    const x = -350 + hash2(frame, i, 302) * 1700;
    const y0 = hash2(frame, i, 303) * 520;
    const len = 50 + hash2(frame, i, 304) * 380;
    ctx.strokeStyle = rgba(236, 229, 204, (0.05 + hash2(frame, i, 305) * 0.16).toFixed(3));
    ctx.lineWidth = 0.8 + hash2(frame, i, 306) * 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x + (hash2(frame, i, 307) - 0.5) * 6, y0 + len);
    ctx.stroke();
  }
  // 灰尘与污点
  for (let i = 0; i < 12; i += 1) {
    const h = hash2(frame, i, 411);
    if (h < 0.42) continue;
    const x = -370 + hash2(frame, i, 412) * 1720;
    const y = hash2(frame, i, 413) * 960;
    const r = 0.8 + hash2(frame, i, 414) * 2.8;
    const light = hash2(frame, i, 415) > 0.4;
    ctx.fillStyle = light ? rgba(240, 233, 208, (0.15 + h * 0.28).toFixed(3)) : rgba(0, 0, 0, 0.42);
    ctx.beginPath();
    ctx.ellipse(x, y, r * (1 + hash2(frame, i, 416)), r, 0, 0, TAU);
    ctx.fill();
  }
  // 偶发的一根毛发
  if (hash2(frame, 91, 511) > 0.86) {
    const x = -260 + hash2(frame, 92, 511) * 1560;
    const y = 80 + hash2(frame, 93, 511) * 760;
    ctx.strokeStyle = 'rgba(12,12,10,0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 34, y - 22, x + 52, y + 26, x + 78, y + 8);
    ctx.stroke();
  }
  // 极轻的曝光闪烁
  const flick = 0.018 + 0.014 * Math.sin(t * 11.3) + 0.008 * Math.sin(t * 27.1 + 1.2);
  ctx.fillStyle = rgba(244, 236, 208, Math.max(0, flick).toFixed(4));
  ctx.fillRect(-450, -40, 1900, 1080);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 屏幕固定层：默片标题卡与字幕卡                                        */
/* ------------------------------------------------------------------ */

function diamond(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function ruleWithDiamond(ctx, x0, x1, y, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.fillRect(x0, y - 0.8, x1 - x0, 1.6);
  const mx = (x0 + x1) / 2;
  ctx.clearRect(mx - 8, y - 4, 16, 8);
  diamond(ctx, mx, y, 5.5, color);
  ctx.restore();
}

function drawNosferatuTitleRaw(ctx, local) {
  const aIn = local >= 2.98 ? 1 : 0;
  const aOut = 1 - smoothstep(5.52, 5.8, local);
  const alpha = aIn * aOut;
  if (alpha <= 0.001) return;

  const tw = TITLE_W;
  const th = TITLE_H;
  const x = TITLE_LEFT;
  const y = TITLE_TOP;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x + tw / 2, y + th / 2);
  ctx.rotate(-0.011);
  ctx.translate(-tw / 2, -th / 2);

  // 纸卡投影
  roundRectPath(ctx, 5, 8, tw, th, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fill();

  // 纸底
  roundRectPath(ctx, 0, 0, tw, th, 3);
  const pg = ctx.createLinearGradient(0, 0, tw, th);
  pg.addColorStop(0, '#ece5cc');
  pg.addColorStop(0.45, '#e6dec3');
  pg.addColorStop(1, '#d6cdb0');
  ctx.fillStyle = pg;
  ctx.fill();

  ctx.save();
  roundRectPath(ctx, 0, 0, tw, th, 3);
  ctx.clip();
  // 纸面旧渍
  const stain = ctx.createRadialGradient(tw * 0.14, th * 0.86, 6, tw * 0.14, th * 0.86, 160);
  stain.addColorStop(0, 'rgba(120,98,58,0.20)');
  stain.addColorStop(1, 'rgba(120,98,58,0)');
  ctx.fillStyle = stain;
  ctx.fillRect(0, 0, tw, th);
  drawGrain(ctx, { x: 0, y: 0, width: tw, height: th }, {
    seed: 'nosferatu-title-paper', size: 128, alpha: 0.30,
    dark: [86, 66, 36], light: [255, 250, 228], threshold: 0.27,
  });
  ctx.restore();

  // 边框
  ctx.strokeStyle = '#1c1c18';
  ctx.lineWidth = 2.6;
  roundRectPath(ctx, 8, 8, tw - 16, th - 16, 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(28,28,24,0.65)';
  ctx.lineWidth = 1.1;
  roundRectPath(ctx, 14, 14, tw - 28, th - 28, 1);
  ctx.stroke();
  for (const [dx, dy] of [[22, 22], [tw - 22, 22], [22, th - 22], [tw - 22, th - 22]]) {
    diamond(ctx, dx, dy, 4.2, '#1c1c18');
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  // 顶部小字
  ctx.fillStyle = '#3b382e';
  ctx.font = '600 11px ' + FONT_EN_SERIF;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '2.1px';
  ctx.fillText('EIN DEUTSCHER STUMMFILM  ·  MCMXXII', tw / 2 + 1, 25);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  // 装饰线
  ctx.fillStyle = 'rgba(30,29,24,0.72)';
  ctx.fillRect(58, 46, tw / 2 - 78, 1.4);
  ctx.fillRect(tw / 2 + 20, 46, tw / 2 - 78, 1.4);
  diamond(ctx, tw / 2, 46.7, 4.6, '#1c1c18');

  // 中文片名
  ctx.fillStyle = '#111211';
  ctx.font = '700 46px ' + FONT_ZH_SERIF;
  ctx.fillText('《诺斯费拉图》', tw / 2, 58);

  // 英文片名
  ctx.fillStyle = '#1c1c17';
  ctx.font = 'italic 600 21px ' + FONT_EN_SERIF;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0.4px';
  ctx.fillText('Nosferatu: Shadow Play', tw / 2, 114);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  // 分隔线
  ctx.fillStyle = 'rgba(30,29,24,0.7)';
  ctx.fillRect(92, 146, 42, 1.4);
  ctx.fillRect(tw - 134, 146, 42, 1.4);
  diamond(ctx, tw / 2, 146.7, 4.2, '#1c1c18');

  // 年代
  ctx.fillStyle = '#161611';
  ctx.font = '700 21px ' + FONT_EN_SERIF;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
  ctx.fillText('1922', tw / 2 + 3, 156);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  // 底部小字（一本正经的伪出处）
  ctx.fillStyle = '#4a4537';
  ctx.font = '600 10px ' + FONT_EN_SERIF;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '1.6px';
  ctx.fillText('NACH EINEM ALTEN GERÜCHT  ·  VIERTER AKT', tw / 2 + 1, 205);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.restore();
}

const CAPTIONS = Object.freeze([
  Object.freeze({
    a: 1.32, b: 3.42,
    zh: '他浑然不觉——自己早已没有肉身。',
    de: 'Er ahnte nicht, dass er längst keinen Leib mehr hatte …',
  }),
  Object.freeze({
    a: 3.54, b: 5.06,
    zh: '只剩一道影子，还在一本正经地蹬着车。',
    de: '… nur ein Schatten, der noch immer fleißig in die Pedale tritt.',
  }),
]);

export function drawSilentCaptions(ctx, local) {
  for (const cap of CAPTIONS) {
    const aIn = smoothstep(cap.a, cap.a + 0.2, local);
    const aOut = 1 - smoothstep(cap.b - 0.18, cap.b, local);
    const alpha = aIn * aOut;
    if (alpha <= 0.001) continue;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.font = '600 26px ' + FONT_ZH_SERIF;
    const zhW = ctx.measureText(cap.zh).width;
    ctx.font = 'italic 500 13.5px ' + FONT_EN_SERIF;
    const deW = ctx.measureText(cap.de).width;
    const w = Math.max(zhW, deW) + 86;
    const h = 78;
    const x = 500 - w / 2;
    const y = 902;
    roundRectPath(ctx, x + 3, y + 4, w, h, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();
    roundRectPath(ctx, x, y, w, h, 3);
    ctx.fillStyle = 'rgba(5,8,9,0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(222,212,184,0.62)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    roundRectPath(ctx, x + 6, y + 6, w - 12, h - 12, 1);
    ctx.strokeStyle = 'rgba(222,212,184,0.26)';
    ctx.lineWidth = 1;
    ctx.stroke();
    diamond(ctx, x + 3, y + h / 2, 4, 'rgba(222,212,184,0.82)');
    diamond(ctx, x + w - 3, y + h / 2, 4, 'rgba(222,212,184,0.82)');

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#efe7cc';
    ctx.font = '600 26px ' + FONT_ZH_SERIF;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '1.4px';
    ctx.fillText(cap.zh, 500 + 1, y + 29);
    ctx.fillStyle = '#b8b199';
    ctx.font = 'italic 500 13.5px ' + FONT_EN_SERIF;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0.2px';
    ctx.fillText(cap.de, 500, y + 57);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ */
/* 静态层离屏缓存（仅依赖固定种子与代码版本，与 t 无关）                  */
/* ------------------------------------------------------------------ */

function createSurface(w, h) {
  try {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      return cv;
    }
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  } catch (e) {
    return null;
  }
  return null;
}

function surfaceContext(surface) {
  if (!surface) return null;
  try {
    return surface.getContext('2d');
  } catch (e) {
    return null;
  }
}

const FAR_VIEW = { x: -780, y: -250, w: 2560, h: 1260, scale: 1 };
const MID_VIEW = { x: -1300, y: -250, w: 4480, h: 1260, scale: 1 };
let farCache;
let midCache;
let filmBaseCache;
let titleCache;

function getFarCache() {
  if (farCache !== undefined) return farCache;
  farCache = null;
  const cv = createSurface(Math.ceil(FAR_VIEW.w * FAR_VIEW.scale), Math.ceil(FAR_VIEW.h * FAR_VIEW.scale));
  const c = surfaceContext(cv);
  if (!c) return farCache;
  try {
    c.setTransform(FAR_VIEW.scale, 0, 0, FAR_VIEW.scale, -FAR_VIEW.x * FAR_VIEW.scale, -FAR_VIEW.y * FAR_VIEW.scale);
    drawFarHallRaw(c);
    farCache = cv;
  } catch (e) {
    farCache = null;
  }
  return farCache;
}

function getMidCache() {
  if (midCache !== undefined) return midCache;
  midCache = null;
  const cv = createSurface(Math.ceil(MID_VIEW.w * MID_VIEW.scale), Math.ceil(MID_VIEW.h * MID_VIEW.scale));
  const c = surfaceContext(cv);
  if (!c) return midCache;
  try {
    c.setTransform(MID_VIEW.scale, 0, 0, MID_VIEW.scale, -MID_VIEW.x * MID_VIEW.scale, -MID_VIEW.y * MID_VIEW.scale);
    drawStairMassRaw(c);
    drawStairWallRaw(c);
    drawPortalStatic(c);
    midCache = cv;
  } catch (e) {
    midCache = null;
  }
  return midCache;
}

function getFilmBaseCache() {
  if (filmBaseCache !== undefined) return filmBaseCache;
  filmBaseCache = null;
  const w = 1778;
  const h = 1000;
  const cv = createSurface(w, h);
  const c = surfaceContext(cv);
  if (!c) return filmBaseCache;
  try {
    c.setTransform(1, 0, 0, 1, 388.89, 0);
    drawFilmVignetteRaw(c);
    drawFilmGrainRaw(c);
    filmBaseCache = cv;
  } catch (e) {
    filmBaseCache = null;
  }
  return filmBaseCache;
}

function getTitleCache() {
  if (titleCache !== undefined) return titleCache;
  titleCache = null;
  const cv = createSurface(TITLE_W * 2, TITLE_H * 2);
  const c = surfaceContext(cv);
  if (!c) return titleCache;
  try {
    c.setTransform(2, 0, 0, 2, 0, 0);
    // 原始标题函数以 (1348-TITLE_W, 36) 为绝对左上角；缓存坐标系原点即卡片左上角
    c.translate(-TITLE_LEFT, -TITLE_TOP);
    // 复用绘制逻辑：传入 local=3 使透明度为 1
    drawNosferatuTitleRaw(c, 3);
    titleCache = cv;
  } catch (e) {
    titleCache = null;
  }
  return titleCache;
}

/** 远景：古堡石墙 + 巨型哥特花窗（静态离屏缓存，0.42× 视差由 main 施加）。 */
export function drawFarHall(ctx) {
  const cv = getFarCache();
  if (cv) {
    ctx.drawImage(cv, FAR_VIEW.x, FAR_VIEW.y, FAR_VIEW.w, FAR_VIEW.h);
    return;
  }
  drawFarHallRaw(ctx);
}

/** 中景静态层：楼梯实体/平台/斜升墙面/栏杆阴影/出口拱门/铭牌（一次烘焙后逐帧 drawImage）。 */
export function drawMidStatic(ctx) {
  const cv = getMidCache();
  if (cv) {
    ctx.drawImage(cv, MID_VIEW.x, MID_VIEW.y, MID_VIEW.w, MID_VIEW.h);
    return;
  }
  drawStairMassRaw(ctx);
  drawStairWallRaw(ctx);
  drawPortalStatic(ctx);
}

/** 屏幕固定底片层：圆形暗角 + 颗粒（烘焙为一张逻辑像素位图）。 */
export function drawFilmBase(ctx) {
  const cv = getFilmBaseCache();
  if (cv) {
    ctx.drawImage(cv, -388.89, 0, 1777.78, 1000);
    return;
  }
  drawFilmVignetteRaw(ctx);
  drawFilmGrainRaw(ctx);
}

/** 默片标题卡：2× 离屏位图 + 透明度淡入淡出。 */
export function drawNosferatuTitle(ctx, local) {
  const aIn = local >= 2.98 ? 1 : 0;
  const aOut = 1 - smoothstep(5.52, 5.8, local);
  const alpha = aIn * aOut;
  if (alpha <= 0.001) return;
  const cv = getTitleCache();
  if (cv) {
    const base = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;
    ctx.save();
    ctx.globalAlpha = base * alpha;
    ctx.drawImage(cv, TITLE_LEFT, TITLE_TOP, TITLE_W, TITLE_H);
    ctx.restore();
    return;
  }
  drawNosferatuTitleRaw(ctx, local);
}

/**
 * 进场段安全标题卡（local 0.28–2.98）：舞台进场时当前版块被 clip 到 x ≥ splitX，
 * 左上角主标题卡在 local<2.83 尚未完全露出版面；此卡居中放在安全交集 x∈[356,644]，
 * 位于 y∈[8,72]，避开登阶时最高到 y≈83 的影子。local≈2.83 起左上主标题卡已完整可见后淡出。
 */
export function drawNosferatuEntranceTitle(ctx, local) {
  const aIn = smoothstep(0.28, 0.48, local);
  const aOut = 1 - smoothstep(2.93, 2.98, local);
  const alpha = aIn * aOut;
  if (alpha <= 0.001) return;
  const x = 356;
  const y = 8;
  const w = 288;
  const h = 64;
  ctx.save();
  ctx.globalAlpha *= alpha;
  roundRectPath(ctx, x + 3, y + 4, w, h, 4);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();
  roundRectPath(ctx, x, y, w, h, 4);
  ctx.fillStyle = 'rgba(5,8,9,0.91)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(222,212,184,0.74)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  roundRectPath(ctx, x + 4, y + 4, w - 8, h - 8, 2);
  ctx.strokeStyle = 'rgba(222,212,184,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
  diamond(ctx, x + 2, y + h / 2, 3.6, 'rgba(222,212,184,0.85)');
  diamond(ctx, x + w - 2, y + h / 2, 3.6, 'rgba(222,212,184,0.85)');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#efe7cc';
  ctx.font = '700 27px ' + FONT_ZH_SERIF;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
  ctx.fillText('《诺斯费拉图》', 500, y + 22);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0.3px';
  ctx.fillStyle = '#c6bea4';
  ctx.font = 'italic 600 13.5px ' + FONT_EN_SERIF;
  ctx.fillText('Nosferatu: Shadow Play  ·  1922', 500, y + 48);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.restore();
}
