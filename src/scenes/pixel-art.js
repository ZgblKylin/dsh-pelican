/**
 * 版块 17·8-bit 的像素美术：固定调色板、阶梯蓝天、像素远山云朵、悬浮砖块、金币、
 * 草坪砖块路面、深坑、HUD 与得分弹出字。所有元素都在 480×270 的低分辨率屏幕上以
 * 整数像素绘制（最近邻 4× 放大），不使用渐变或抗锯齿。
 */

import { hash2 } from '../kit/index.js';

// 有限复古调色板：全部颜色都在这里命名，画面内不出现调色板以外的颜色。
const COLORS = {
  ink: '#0A0E22', black: '#03040C', white: '#FFFFFF', cream: '#FFF4D4',
  sky0: '#17246E', sky1: '#213D9A', sky2: '#2B56BC', sky3: '#3B74D8', sky4: '#5596EC', sky5: '#77B9F6', sky6: '#A2D8FC',
  cloudShade: '#C4E2FB', cloudDeep: '#8CBDEB',
  sunLight: '#FFF8C4', sun: '#FFE05A', sunMid: '#FFB42C', sunDeep: '#E07018',
  mountFar: '#6C86D4', mountFarShade: '#4A5EAA', snow: '#F2F8FF', snowShade: '#B4CCF0',
  hill: '#2F9468', hillShade: '#1C6A54', hillLight: '#58BE88',
  treeDark: '#104E3C', treeMid: '#1F7A4C', treeLight: '#48B85E', trunk: '#6C3C1C',
  brick: '#E08A38', brickLight: '#FFC060', brickShade: '#A85018', brickDark: '#6A2C0E', mortar: '#42190A',
  blkB: '#2C78E8', blkLight: '#8CD0FF', blkShade: '#143E9C', blkDark: '#0A1C54',
  gold: '#FFE13C', goldLight: '#FFF8A8', goldShade: '#E89918', goldDark: '#8C4A08',
  grass: '#46C84A', grassLight: '#98F464', grassShade: '#1E8C3C', grassDark: '#0E5426',
  dirt: '#B85A24', dirtLight: '#E8944C', dirtShade: '#7A3812', dirtDark: '#4C200A',
  pit1: '#2C1D50', pit2: '#1B1236', pit3: '#0B0A1C', pit4: '#02030A', pitEdge: '#6A3C20',
  flowerA: '#FF6C9C', flowerB: '#FFE66C',
  shadowDark: '#0C3C20',
  feather: '#FFFFFF', featherShade: '#CFE0F4', featherDeep: '#98B0D4',
  wingDark: '#2C3C68', wingMid: '#4E67A0', wingLight: '#8FACD8',
  beak: '#FFB024', beakLight: '#FFE070', beakShade: '#E07410', beakDark: '#9C4408',
  pouch: '#FFD250', pouchShade: '#F09C28', pouchLight: '#FFF0A8',
  legOrange: '#FF8C20', legShade: '#C85C14',
  frame: '#E83820', frameLight: '#FF8060', frameShade: '#8C1C14',
  tire: '#101428', tireLight: '#30406A', rim: '#D8E0F0', rimShade: '#8C9CB8', spoke: '#B0C0D8', hub: '#FFD040',
  saddle: '#3C2C44', saddleLight: '#7C5C6C', silver: '#C8D4E4', silverShade: '#8C9CB8',
};

export const PALETTE = Object.values(COLORS);
export const C = {};
Object.keys(COLORS).forEach((key, i) => { C[key] = i; });

export const SCR_W = 480;
export const SCR_H = 270;
/** 逻辑坐标 → 低分辨率屏幕像素：col = (x + 388.89) × 0.27，row = y × 0.27。 */
export const PX = 0.27;
export const OX = 388.89;
/** 世界层：屏幕列 = 世界列 wlr + 105 + dxq（105 = OX × 0.27）。 */
export const WORLD_BIAS = OX * PX;

/** 深坑的世界范围（单位：低分辨率世界列；local=3 时位于屏幕 237..257 列，英雄正下方）。 */
export const PIT = Object.freeze({ x0: 132, x1: 152 });

export function lrX(x) { return (x + OX) * PX; }
export function lrY(y) { return y * PX; }
export function screenCol(wlr, dxq) { return Math.round(wlr + WORLD_BIAS + dxq); }

// ---------------------------------------------------------------------------
// 天空、太阳、云、鸟、远山
// ---------------------------------------------------------------------------

const SKY_BANDS = [
  { from: 0, to: 26, c: 'sky0' },
  { from: 26, to: 48, c: 'sky1' },
  { from: 48, to: 68, c: 'sky2' },
  { from: 68, to: 86, c: 'sky3' },
  { from: 86, to: 102, c: 'sky4' },
  { from: 102, to: 116, c: 'sky5' },
  { from: 116, to: 240, c: 'sky6' },
];

function bayer(x, y) {
  const row = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  return (row[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

function drawSky(buf) {
  for (let b = 0; b < SKY_BANDS.length; b += 1) {
    const band = SKY_BANDS[b];
    const next = SKY_BANDS[Math.min(SKY_BANDS.length - 1, b + 1)].c;
    const solidTo = band.to - (b < SKY_BANDS.length - 1 ? 4 : 0);
    buf.rect(0, band.from, SCR_W, solidTo - band.from, C[band.c]);
    for (let y = solidTo; y < band.to; y += 1) {
      const k = y - solidTo;
      for (let x = 0; x < SCR_W; x += 1) {
        const th = bayer(x, y);
        const useNext = k === 0 ? th < 0.2 : k === 1 ? th < 0.42 : k === 2 ? th < 0.68 : th < 0.9;
        buf.data[y * SCR_W + x] = C[useNext ? next : band.c];
      }
    }
  }
}

function drawSun(buf, cx, cy, qlocal) {
  const rayAngle = qlocal * 0.55;
  for (let i = 0; i < 12; i += 1) {
    const a = rayAngle + (i * Math.PI) / 6;
    const r0 = 19;
    const r1 = i % 2 === 0 ? 27 : 24;
    buf.line(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, i % 2 === 0 ? C.sunMid : C.sunDeep, 2);
  }
  buf.disc(cx, cy, 16.5, C.sunMid);
  buf.disc(cx, cy, 14.2, C.sun);
  buf.arc(cx, cy, 0, 10.5, Math.PI * 1.05, Math.PI * 1.62, C.sunLight);
  buf.disc(cx - 4, cy - 5, 3.2, C.sunLight);
  buf.arc(cx, cy, 13.2, 16.5, Math.PI * 0.08, Math.PI * 0.58, C.sunDeep);
}

function drawCloud(buf, x, y, w, h, seed) {
  const bumps = [
    [0.17 + 0.03 * (hash2(seed, 1, 5) - 0.5), 0.55],
    [0.37 + 0.04 * (hash2(seed, 2, 5) - 0.5), 0.86],
    [0.58 + 0.04 * (hash2(seed, 3, 5) - 0.5), 1.0],
    [0.79 + 0.03 * (hash2(seed, 4, 5) - 0.5), 0.72],
    [0.93, 0.42],
  ];
  for (let ly = 0; ly < h; ly += 1) {
    for (let lx = 0; lx < w; lx += 1) {
      const px = lx + 0.5;
      const py = ly + 0.5;
      let inside = py >= h * 0.7 && px >= w * 0.05 && px <= w * 0.97;
      if (!inside) {
        for (let k = 0; k < bumps.length; k += 1) {
          const r = h * bumps[k][1] * 0.62;
          const bx = w * bumps[k][0];
          const by = h - r - 1;
          const dx = px - bx;
          const dy = py - by;
          if (dx * dx + dy * dy <= r * r) { inside = true; break; }
        }
      }
      if (!inside) continue;
      let c = C.white;
      if (ly >= h - 2) c = C.cloudDeep;
      else if (ly >= h * 0.74) c = C.cloudShade;
      buf.px(x + lx, y + ly, c);
    }
  }
}

function drawBird(buf, x, y, up) {
  if (up) {
    buf.line(x - 3, y + 1, x, y - 2, C.sky0, 1);
    buf.line(x, y - 2, x + 3, y + 1, C.sky0, 1);
  } else {
    buf.line(x - 3, y - 1, x, y + 1, C.sky0, 1);
    buf.line(x, y + 1, x + 3, y - 1, C.sky0, 1);
  }
}

function ridgeAt(t, cfg) {
  const m = ((t % cfg.period) + cfg.period) % cfg.period;
  let h = 0;
  for (let i = 0; i < cfg.peaks.length; i += 1) {
    const p = cfg.peaks[i];
    let d = Math.abs(m - p[0]);
    if (d > cfg.period / 2) d = cfg.period - d;
    if (d < p[2]) {
      const v = p[1] * (1 - d / p[2]);
      if (v > h) h = v;
    }
  }
  return cfg.base - h;
}

const FAR_RANGE = {
  period: 176, base: 226, snowLine: 168, snowDepth: 10,
  peaks: [[22, 54, 40], [64, 32, 26], [108, 62, 46], [154, 38, 28]],
};
const NEAR_RANGE = {
  period: 132, base: 228,
  peaks: [[20, 26, 38], [58, 34, 40], [98, 20, 30], [120, 24, 26]],
};

function drawFarMountains(buf, pdx) {
  // 远山（偏蓝紫，带雪帽）
  for (let x = 0; x < SCR_W; x += 1) {
    const t = x - pdx;
    const r0 = ridgeAt(t, FAR_RANGE);
    const r1 = ridgeAt(t + 1, FAR_RANGE);
    const light = r1 < r0;
    const top = Math.max(0, Math.floor(r0));
    for (let y = top; y < FAR_RANGE.base; y += 1) {
      let c = C[light ? 'mountFar' : 'mountFarShade'];
      if (r0 < FAR_RANGE.snowLine && y < r0 + FAR_RANGE.snowDepth + (FAR_RANGE.snowLine - r0) * 0.14) {
        c = C[light ? 'snow' : 'snowShade'];
      }
      buf.data[y * SCR_W + x] = c;
    }
  }
  // 近一层丘陵
  for (let x = 0; x < SCR_W; x += 1) {
    const t = x - pdx;
    const r0 = ridgeAt(t, NEAR_RANGE);
    const r1 = ridgeAt(t + 1, NEAR_RANGE);
    const light = r1 < r0;
    const top = Math.max(0, Math.floor(r0));
    for (let y = top; y < NEAR_RANGE.base + 1; y += 1) {
      let c = C[light ? 'hill' : 'hillShade'];
      buf.data[y * SCR_W + x] = c;
    }
    if (top + 2 < 226 && (x % 5 === 0) && light) buf.px(x, top + 2, C.hillLight);
    if (top + 5 < 226 && (x % 7 === 2)) buf.px(x, top + 4, C.hillLight);
  }
}

const CLOUDS = [
  { x: -22, y: 26, w: 54, h: 18, seed: 11 },
  { x: 44, y: 54, w: 40, h: 13, seed: 23 },
  { x: 122, y: 30, w: 52, h: 17, seed: 37 },
  { x: 206, y: 14, w: 66, h: 21, seed: 41 },
  { x: 300, y: 42, w: 40, h: 13, seed: 53 },
  { x: 372, y: 22, w: 60, h: 19, seed: 67 },
  { x: 452, y: 48, w: 44, h: 14, seed: 71 },
  { x: 530, y: 20, w: 56, h: 18, seed: 83 },
];

function drawFarLayer(buf, dxq, qlocal) {
  const pdx = Math.round(dxq * 0.4);
  // 太阳在远景层，随 0.4× 视差移动；光线角度由 qlocal 量化驱动
  drawSun(buf, 398 + pdx, 56, qlocal);
  const drift = Math.round(qlocal * 1.5);
  for (let i = 0; i < CLOUDS.length; i += 1) {
    const cl = CLOUDS[i];
    drawCloud(buf, cl.x + pdx + drift, cl.y, cl.w, cl.h, cl.seed);
  }
  const frame = Math.floor(qlocal * 10 + 1e-6);
  const flap = frame % 2 === 0;
  const birdDrift = Math.round(qlocal * 4);
  drawBird(buf, 150 + pdx - birdDrift, 66, flap);
  drawBird(buf, 166 + pdx - birdDrift, 58, !flap);
  drawBird(buf, 181 + pdx - birdDrift, 68, flap);
  drawBird(buf, 356 + pdx - birdDrift, 86, flap);
  drawFarMountains(buf, pdx);
}

// ---------------------------------------------------------------------------
// 世界层（1.0× 滚动）：树、灌木、路牌、悬浮砖块、金币
// ---------------------------------------------------------------------------

function drawTree(buf, sx, h, seed) {
  const base = 228;
  const trunkH = Math.round(h * 0.3);
  const cy = base - trunkH - h * 0.36;
  const r = Math.max(8, Math.round(h * 0.34));
  buf.rect(sx - 1, base - trunkH - 1, 3, trunkH + 1, C.trunk);
  buf.rect(sx - 1, base - trunkH - 1, 1, trunkH, C.brickShade);
  buf.disc(sx, cy, r + 1, C.treeDark);
  buf.disc(sx, cy, r, C.treeMid);
  buf.disc(sx - Math.round(r * 0.28), cy - Math.round(r * 0.3), Math.max(3, Math.round(r * 0.48)), C.treeLight);
  buf.disc(sx + Math.round(r * 0.38), cy + Math.round(r * 0.25), Math.max(3, Math.round(r * 0.42)), C.treeMid);
  buf.disc(sx + Math.round(r * 0.46), cy - Math.round(r * 0.12), Math.max(2, Math.round(r * 0.26)), C.treeLight);
  // 树冠高光小点
  buf.px(sx - Math.round(r * 0.55), cy - Math.round(r * 0.45), C.grassLight);
  buf.px(sx + 1, cy + Math.round(r * 0.5), C.treeDark);
  if (hash2(seed, 3, 17) > 0.45) { buf.px(sx + r - 2, cy + 2, C.flowerA); buf.px(sx + r - 3, cy + 3, C.flowerB); }
}

function drawBush(buf, sx, r, seed) {
  const base = 228;
  buf.disc(sx, base - r + 1, r + 1, C.treeDark);
  buf.disc(sx, base - r + 1, r, C.treeMid);
  buf.disc(sx - r * 0.35, base - r, r * 0.5, C.treeLight);
  if (hash2(seed, 5, 19) > 0.4) { buf.px(sx + 2, base - r - 1, C.flowerB); buf.px(sx - 3, base - r, C.flowerA); }
}

function drawNiceSign(buf, sx) {
  // 坑后的木牌：跑过深坑之后的一句一本正经的夸奖。
  const postX = sx - 1;
  buf.rect(postX, 203, 3, 25, C.ink);
  buf.rect(postX, 204, 2, 23, C.trunk);
  buf.rect(sx - 18, 188, 37, 17, C.ink);
  buf.rect(sx - 17, 189, 35, 15, C.brickLight);
  buf.rect(sx - 17, 201, 35, 3, C.brickShade);
  buf.px(sx - 16, 189, C.cream); buf.px(sx + 16, 189, C.cream);
  buf.text('NICE!', sx - 14, 193, C.ink, 1, -1);
  buf.px(sx - 20, 191, C.brickLight); buf.px(sx + 19, 196, C.brickLight);
}

function drawBrickTile(buf, x, y) {
  buf.rect(x, y, 16, 8, C.brick);
  buf.rect(x, y, 16, 1, C.brickLight);
  buf.rect(x, y + 1, 1, 5, C.brickLight);
  buf.rect(x, y + 6, 16, 1, C.brickShade);
  buf.rect(x, y + 7, 16, 1, C.mortar);
  buf.rect(x + 15, y + 1, 1, 5, C.brickShade);
  buf.rect(x + 7, y + 1, 1, 5, C.mortar);
  buf.px(x + 11, y + 3, C.brickShade);
  buf.px(x + 12, y + 4, C.brickShade);
  buf.px(x + 3, y + 4, C.brickLight);
}

function drawBrickRect(buf, sx, sy, w, h) {
  for (let y = 0; y < h; y += 8) {
    for (let x = 0; x < w; x += 16) {
      drawBrickTile(buf, sx + x, sy + y);
    }
  }
  buf.box(sx - 1, sy - 1, w + 2, h + 2, C.ink);
  // 顶边再压一层亮边，让悬浮砖块更立体
  buf.rect(sx, sy, w, 1, C.brickLight);
}

function drawEmblemBlock(buf, sx, sy) {
  buf.rect(sx, sy, 16, 16, C.ink);
  buf.rect(sx + 1, sy + 1, 14, 14, C.blkB);
  buf.rect(sx + 1, sy + 1, 14, 1, C.blkLight);
  buf.rect(sx + 1, sy + 1, 1, 14, C.blkLight);
  buf.rect(sx + 1, sy + 14, 14, 1, C.blkShade);
  buf.rect(sx + 14, sy + 1, 1, 14, C.blkShade);
  buf.px(sx + 1, sy + 1, C.ink); buf.px(sx + 14, sy + 1, C.ink); buf.px(sx + 1, sy + 14, C.ink); buf.px(sx + 14, sy + 14, C.ink);
  buf.rect(sx + 2, sy + 2, 2, 1, C.white); buf.px(sx + 2, sy + 3, C.white);
  // 中央菱形羽徽
  for (let dy = -4; dy <= 4; dy += 1) {
    const half = 4 - Math.abs(dy);
    buf.rect(sx + 8 - half, sy + 8 + dy, half * 2 + 1, 1, C.cream);
  }
  buf.rect(sx + 7, sy + 7, 3, 3, C.gold);
  buf.px(sx + 8, sy + 8, C.white);
}

const PLATFORMS = [
  { x: -97, y: 152, w: 74, h: 16 },   // local=3 时屏幕列 8..82
  { x: -91, y: 98, w: 34, h: 8 },     // 屏幕列 14..48
  { x: 261, y: 142, w: 78, h: 16 },   // 屏幕列 366..444
  { x: 347, y: 104, w: 34, h: 8 },    // 屏幕列 452..486
  { x: 347, y: 180, w: 16, h: 16 },   // 屏幕列 452..468
];
const EMBLEMS = [
  { x: -41, y: 112 },                  // 屏幕列 64..80
  { x: 327, y: 108 },                  // 屏幕列 432..448
  { x: 285, y: 96 },                   // 屏幕列 390..406（右侧砖块上方）
];
const COINS = [
  { w: -78, row: 137, ph: 0 }, { w: -62, row: 137, ph: 1 }, { w: -46, row: 137, ph: 2 },
  { w: -74, row: 86, ph: 1 },
  { w: 269, row: 127, ph: 0 }, { w: 285, row: 127, ph: 1 }, { w: 301, row: 127, ph: 2 }, { w: 317, row: 127, ph: 3 },
  { w: 364, row: 92, ph: 2 },
];

/** 特殊金币：在 local=2.75 吃到。世界列 185 → 2.75 时位于屏幕列 310（正对喉囊），行 75。 */
export const SPECIAL_COIN = Object.freeze({ w: 185, row: 75 });

const TREES = [
  { w: -72, h: 36, seed: 1 }, { w: -44, h: 30, seed: 2 }, { w: 30, h: 34, seed: 3 }, { w: 58, h: 28, seed: 4 },
  { w: 264, h: 32, seed: 5 }, { w: 300, h: 38, seed: 6 }, { w: 334, h: 30, seed: 7 }, { w: 372, h: 34, seed: 8 }, { w: 430, h: 28, seed: 9 },
];
const BUSHES = [
  { w: -88, r: 7, seed: 11 }, { w: -28, r: 6, seed: 12 }, { w: 18, r: 8, seed: 13 },
  { w: 252, r: 7, seed: 14 }, { w: 326, r: 6, seed: 15 }, { w: 398, r: 8, seed: 16 }, { w: 446, r: 6, seed: 17 },
];

export function drawCoin(buf, cx, cy, phase, big = false) {
  // 4 帧旋转：宽椭圆 → 窄椭圆 → 细条 → 窄椭圆。虚构星纹金币，不是任何受保护币种。
  const frame = ((phase % 4) + 4) % 4;
  const rxBase = big ? 5.6 : 4.4;
  const ry = big ? 6.2 : 5.0;
  const rx = [rxBase, rxBase * 0.66, rxBase * 0.28, rxBase * 0.66][frame];
  const dark = rx < 1.6;
  buf.ellipse(cx, cy, rx + 1.2, ry + 1.2, C.goldDark);
  buf.ellipse(cx, cy, rx, ry, dark ? C.goldShade : C.gold);
  if (!dark) {
    buf.ellipse(cx - rx * 0.25, cy - ry * 0.3, rx * 0.52, ry * 0.45, C.goldLight);
    if (rx > rxBase * 0.5) {
      // 星纹
      buf.rect(cx - 0.5, cy - 2.2, 1, 4.4, C.goldShade);
      buf.rect(cx - 1.8, cy - 0.5, 3.6, 1, C.goldShade);
      buf.px(cx - 1, cy - 1, C.goldLight); buf.px(cx + 1, cy - 1, C.goldLight);
      buf.px(cx - 1, cy + 1, C.goldLight); buf.px(cx + 1, cy + 1, C.goldLight);
    }
  } else {
    buf.rect(cx - 0.5, cy - ry + 1, 1, ry * 2 - 2, C.goldLight);
  }
}

function drawWorldMid(buf, dxq, qlocal) {
  const qf = Math.floor(qlocal * 10 + 1e-6);
  // 远处的树与灌木（世界层 1.0×）
  for (let i = 0; i < TREES.length; i += 1) {
    const t = TREES[i];
    drawTree(buf, screenCol(t.w, dxq), t.h, t.seed);
  }
  for (let i = 0; i < BUSHES.length; i += 1) {
    const b = BUSHES[i];
    drawBush(buf, screenCol(b.w, dxq), b.r, b.seed);
  }
  drawNiceSign(buf, screenCol(252, dxq));
  // 悬浮砖块平台与徽章方块
  for (let i = 0; i < PLATFORMS.length; i += 1) {
    const p = PLATFORMS[i];
    drawBrickRect(buf, screenCol(p.x, dxq), p.y, p.w, p.h);
  }
  for (let i = 0; i < EMBLEMS.length; i += 1) {
    const e = EMBLEMS[i];
    drawEmblemBlock(buf, screenCol(e.x, dxq), e.y);
  }
  // 静止的旋转金币
  for (let i = 0; i < COINS.length; i += 1) {
    const c = COINS[i];
    drawCoin(buf, screenCol(c.w, dxq), c.row, qf + c.ph, false);
  }
}

/** 特殊金币是否还在（local < 2.75 时显示；2.75 被吃掉）。 */
export function drawSpecialCoin(buf, dxq, local, qlocal) {
  if (local >= 2.75) return;
  const qf = Math.floor(qlocal * 10 + 1e-6);
  const cx = screenCol(SPECIAL_COIN.w, dxq);
  const cy = SPECIAL_COIN.row;
  // 上下浮动 1px 的金币光晕与星点
  const bob = Math.round(Math.sin(qlocal * 5) * 1.2);
  drawCoin(buf, cx, cy + bob, qf, true);
  if (qf % 2 === 0) { buf.px(cx - 8, cy - 5, C.goldLight); buf.px(cx + 8, cy + 4, C.goldLight); }
  else { buf.px(cx + 8, cy - 6, C.white); buf.px(cx - 8, cy + 5, C.white); }
}

// ---------------------------------------------------------------------------
// 草坪砖块路面与深坑
// ---------------------------------------------------------------------------

function groundColor(wlr, row) {
  if (row === 227) {
    const m = ((wlr % 13) + 13) % 13;
    return m < 4 ? C.grass : C.grassLight;
  }
  if (row === 228) {
    const m = ((wlr % 17) + 17) % 17;
    return m < 5 ? C.grassLight : C.grass;
  }
  if (row === 229) return C.grass;
  if (row === 230) {
    const m = ((wlr % 11) + 11) % 11;
    return m === 0 ? C.grass : C.grassShade;
  }
  if (row === 231) return C.grassShade;
  if (row === 232) {
    const m = ((wlr % 9) + 9) % 9;
    return m === 0 ? C.grassShade : C.grassDark;
  }
  if (row === 233) return C.dirtDark;
  const ry = row - 234;
  const band = Math.floor(ry / 8);
  const ly = ry % 8;
  const off = band % 2 === 0 ? 0 : 8;
  const xo = wlr + off;
  const bx = Math.floor(xo / 16);
  const lx = ((xo % 16) + 16) % 16;
  if (ly === 7 || lx === 0) return C.mortar;
  if (ly === 0 || lx === 1) return C.dirtLight;
  if (ly === 6 || lx === 15) return C.dirtShade;
  if (hash2(bx, band, 31) < 0.22) {
    const hx = Math.floor(hash2(bx, band, 37) * 12) + 2;
    const hy = Math.floor(hash2(bx, band, 41) * 4) + 1;
    if (lx === hx && ly === hy) return C.dirtShade;
    if (lx === hx + 1 && ly === hy) return C.dirtShade;
  }
  return C.dirt;
}

function drawGround(buf, dxq) {
  const px0 = screenCol(PIT.x0, dxq);
  const px1 = screenCol(PIT.x1, dxq) - 1;
  for (let col = 0; col < SCR_W; col += 1) {
    const wlr = col - WORLD_BIAS - dxq;
    if (col >= px0 && col <= px1) continue;
    for (let row = 227; row < SCR_H; row += 1) {
      buf.data[row * SCR_W + col] = groundColor(wlr, row);
    }
    // 草叶与小花（长在草坪表面，世界坐标图案）
    const m = ((wlr % 23) + 23) % 23;
    if (m === 3) { buf.px(col, 226, C.grassLight); buf.px(col + 1, 225, C.grassLight); }
    if (m === 9) { buf.px(col, 226, C.grass); buf.px(col - 1, 225, C.grassLight); }
    if (m === 15) { buf.px(col, 226, C.flowerA); buf.px(col, 225, C.flowerB); }
    if (m === 16) { buf.px(col, 226, C.grassShade); }
  }
  // 深坑：撕裂的草边、内壁、逐层变暗的深渊
  for (let col = px0; col <= px1; col += 1) {
    const i = col - px0;
    const pw = px1 - px0 + 1;
    const edge = i === 0 || i === pw - 1;
    for (let row = 227; row < SCR_H; row += 1) {
      let c;
      if (row < 233) c = C.pit1;
      else if (row < 245) c = C.pit2;
      else if (row < 257) c = C.pit3;
      else c = C.pit4;
      if (row >= 234) {
        const shade = ((row + i * 3) % 9 === 0);
        if (shade && c === C.pit2) c = C.pit1;
        if (shade && c === C.pit3) c = C.pit2;
      }
      buf.data[row * SCR_W + col] = c;
    }
    // 坑壁的残砖
    for (let row = 234; row < 262; row += 1) {
      const band = Math.floor((row - 234) / 8);
      const ly = (row - 234) % 8;
      if (edge) {
        const brickFace = ly !== 7 && ((row - 234) % 16 !== 0);
        buf.data[row * SCR_W + col] = brickFace ? (band % 2 ? C.pitEdge : C.brickDark) : C.ink;
      } else if (i === 1 || i === pw - 2) {
        if (ly === 0 || ly === 7) buf.data[row * SCR_W + col] = C.pit1;
      }
    }
    // 坑口两侧锯齿草边
    buf.px(col, 226, i % 3 === 0 ? C.grassDark : C.grassShade);
  }
  // 坑口亮边与深渊里的一点幽光
  buf.px(px0 - 1, 227, C.grassLight); buf.px(px1 + 1, 227, C.grassLight);
  buf.rect(px0 - 1, 228, 1, 30, C.grassDark); buf.rect(px1 + 1, 228, 1, 30, C.grassDark);
  const mid = Math.floor((px0 + px1) / 2);
  buf.px(mid - 3, 264, C.pitEdge); buf.px(mid + 4, 267, C.pitEdge); buf.px(mid + 1, 259, C.pit1);
}

/** 轮下像素阴影：跳跃越高越小、越稀（有序抖动）。 */
export function drawShadow(buf, jumpRows, poseX0) {
  const cx = poseX0;
  const cy = 227.5;
  const shrink = Math.min(1, jumpRows / 28);
  const rx = 30 - 11 * shrink;
  const ry = 2.9 - 0.8 * shrink;
  const density = 1 - 0.62 * shrink;
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y += 1) {
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x += 1) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      if (bayer(x, y) > density) continue;
      buf.px(x, y, C.shadowDark);
    }
  }
}

// ---------------------------------------------------------------------------
// 动态效果：尘土、金币星屑、+200、1UP
// ---------------------------------------------------------------------------

function puff(buf, cx, cy, size, color) {
  buf.rect(cx - size, cy - size, size * 2, size * 2, color);
  if (size >= 2) {
    buf.rect(cx - size + 1, cy - size - 1, size * 2 - 2, 1, color);
    buf.rect(cx - size - 1, cy - size + 1, 1, size * 2 - 2, color);
  }
}

/** 尘土与星屑（世界锚定：跟随 env.dx 同步滚动）。 */
export function drawDust(buf, dxq, local, poseLr) {
  // 起跳（2.4）：后轮扬起的一小团尘土
  const takeoff = 2.4;
  if (local > takeoff && local < takeoff + 0.46) {
    const f = Math.floor((local - takeoff) * 10 + 1e-6) / 10;
    const u = Math.min(1, f / 0.4);
    const worldAnchor = poseLr ? poseLr.rearContactAt(takeoff, dxq) : 40;
    const base = screenCol(worldAnchor, dxq);
    const offs = [[-3, 0, 3], [2, 1, 4], [-7, 1, 3], [5, 2, 3], [-1, 3, 4], [-10, 2, 2], [7, 4, 2]];
    for (let i = 0; i < offs.length; i += 1) {
      const ox = Math.round(offs[i][0] * (0.4 + u * 1.5));
      const oy = Math.round(offs[i][1] * (0.35 + u * 2.6));
      const sz = u < 0.24 ? offs[i][2] : u < 0.34 ? 2 : 1;
      puff(buf, base + ox, 226 - oy, sz, i % 2 === 0 ? C.white : C.cloudShade);
    }
  }
  // 落地（3.8）：前后轮两侧各扬起一小团
  const land = 3.8;
  if (local >= land && local < land + 0.52) {
    const f = Math.floor((local - land) * 10 + 1e-6) / 10;
    const u = Math.min(1, f / 0.48);
    const anchors = poseLr ? poseLr.contactsAt(land, dxq) : [152, 246];
    for (let k = 0; k < anchors.length; k += 1) {
      const base = screenCol(anchors[k], dxq);
      const dir = k === 0 ? -1 : 1;
      const offs = [[-4, 0, 3], [3, 1, 4], [-8, 1, 3], [7, 2, 3], [0, 3, 4], [-11, 2, 2], [11, 2, 2], [-6, 4, 2], [6, 4, 2]];
      for (let i = 0; i < offs.length; i += 1) {
        const ox = Math.round(offs[i][0] * (0.45 + u * 1.6));
        const oy = Math.round(offs[i][1] * (0.35 + u * 2.2));
        const sz = u < 0.26 ? offs[i][2] : u < 0.38 ? 2 : 1;
        puff(buf, base + ox + dir * Math.round(u * 3), 226 - oy, sz, i % 2 === 0 ? C.white : C.cloudShade);
      }
    }
  }
  // 吃金币的星屑（2.75 起 0.22s）
  if (local >= 2.75 && local < 2.98) {
    const f = Math.floor((local - 2.75) * 10 + 1e-6) / 10;
    const u = Math.min(1, f / 0.22);
    const cx = screenCol(SPECIAL_COIN.w, dxq);
    const cy = SPECIAL_COIN.row;
    const rad = 5 + u * 13;
    for (let i = 0; i < 6; i += 1) {
      const a = i * (Math.PI / 3) + 0.35;
      const sx = Math.round(cx + Math.cos(a) * rad);
      const sy = Math.round(cy + Math.sin(a) * rad);
      const c = i % 2 === 0 ? C.goldLight : C.white;
      buf.px(sx, sy, c);
      if (u < 0.55) { buf.px(sx - 1, sy, c); buf.px(sx + 1, sy, c); buf.px(sx, sy - 1, c); buf.px(sx, sy + 1, c); }
    }
  }
}

/** 得分弹出字与 1UP（位置由实时 pose 的头部/喉囊换算）。 */
export function drawPopups(buf, local, dxq, headInfo) {
  // 吃到金币 +200：金币所在世界位置冒字并上浮
  if (local >= 2.75 && local < 3.0) {
    const u = (local - 2.75) / 0.25;
    const x = screenCol(SPECIAL_COIN.w, dxq) - 11;
    const y = SPECIAL_COIN.row - 9 - Math.round(u * 7);
    buf.textOutlined('+200', x, y, C.goldLight, 1, C.ink);
  }
  // 强拍 1UP：英雄头顶弹出，随头部实时位置与跳跃高度移动
  if (local >= 3.0 && local < 4.05 && headInfo) {
    const x = Math.round(headInfo.headCol) - 17;
    const y = Math.round(headInfo.topRow) - 17;
    const flash = local < 3.08;
    buf.textOutlined('1UP', x, y, flash ? C.white : C.gold, 2, C.ink);
    if (local < 3.6) {
      const t = Math.floor((local - 3.0) * 10 + 1e-6);
      buf.px(x - 4, y + 2, C.goldLight); buf.px(x - 6 + (t % 2) * 2, y + 10, C.white);
      buf.px(x + 39, y + 5, C.goldLight); buf.px(x + 36, y + 12, C.white);
    }
  }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

function drawHudCoin(buf, x, y) {
  buf.disc(x + 3, y + 4, 3.2, C.goldDark);
  buf.disc(x + 3, y + 4, 2.4, C.gold);
  buf.rect(x + 2, y + 2, 1, 4, C.goldLight);
  buf.px(x + 4, y + 4, C.goldShade);
}

/** 顶部复古计分 HUD：1UP / HIGH SCORE / STAGE 17 与金币计数（全虚构）。 */
export function drawHud(buf, local, blinkOn) {
  const eaten = local >= 2.75;
  const score = eaten ? '000200' : '000000';
  const coins = eaten ? '01' : '00';
  buf.text('1UP', 8, 3, C.gold, 1, C.ink);
  buf.text(score, 8, 12, C.white, 1, C.ink);
  buf.text('HIGH SCORE', 211, 3, C.goldLight, 1, C.ink);
  buf.text('019800', 222, 12, C.white, 1, C.ink);
  buf.text('STAGE 17', 425, 3, C.goldLight, 1, C.ink);
  drawHudCoin(buf, 425, 11);
  buf.text('X' + coins, 434, 12, C.white, 1, C.ink);
  if (blinkOn) { buf.rect(8, 3, 17, 7, C.gold); buf.text('1UP', 8, 3, C.ink, 1, -1); }
}

// ---------------------------------------------------------------------------
// 背景总装
// ---------------------------------------------------------------------------

/** 绘制静态场面（不含英雄、阴影、尘土、弹出字与 HUD）。 */
export function drawBackdrop(buf, dxq, qlocal, local) {
  drawSky(buf);
  drawFarLayer(buf, dxq, qlocal);
  drawWorldMid(buf, dxq, qlocal);
  // 特殊金币由主文件在英雄之后绘制（悬在喙前、直到被吞下），这里只铺地面。
  drawGround(buf, dxq);
}
