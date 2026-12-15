/**
 * 版块 18·早期聊天窗口：聊天气泡里的 256 色复古 GIF 动图。
 * 动图以 374×328 索引缓冲逐像素绘制（2 逻辑 px / 1 GIF 像素），使用 216 色立方 + 24 级灰阶 +
 * 16 个强调色的 256 色有限调色板、4×4 Bayer 有序抖动与硬边锯齿；英雄仍由共享 pose 逐帧换算。
 * 动图内部动画以 10fps 量化：太阳光线、星屑、路面虚线、云与英雄踏频一起顿挫。
 */

import { hash2 } from '../kit/index.js';
import { hexToRgb } from './pixel-fb.js';

export const GIF_LW = 374;
export const GIF_LH = 328;
/** 动图内画面映射到逻辑屏幕的矩形（chat.js 负责外框与圆角）。 */
export const GIF_INNER = Object.freeze({ x: 176, y: 196, w: 748, h: 656 });
export const GIF_OUTER = Object.freeze({ x: 168, y: 188, w: 764, h: 672 });

const CUBE = [0, 51, 102, 153, 204, 255];
const EXTRAS = [
  [255, 247, 232], [255, 208, 224], [255, 108, 180], [200, 60, 140],
  [255, 138, 42], [255, 228, 90], [255, 179, 71], [124, 224, 255],
  [53, 180, 232], [106, 90, 232], [180, 156, 255], [224, 212, 255],
  [255, 155, 106], [255, 196, 106], [60, 125, 232], [140, 76, 240],
];

function rgbHex(r, g, b) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function buildPalette() {
  const list = [];
  for (let r = 0; r < 6; r += 1) for (let g = 0; g < 6; g += 1) for (let b = 0; b < 6; b += 1) list.push([CUBE[r], CUBE[g], CUBE[b]]);
  for (let i = 0; i < 24; i += 1) { const v = Math.round((i * 255) / 23); list.push([v, v, v]); }
  for (const c of EXTRAS) list.push(c);
  return list;
}

export const GIF_RGB = buildPalette();
export const GIF_PALETTE = GIF_RGB.map(([r, g, b]) => rgbHex(r, g, b));

/** 216 色立方 → 0..215（带抖动偏移的快速量化）。 */
export function cubeIndex(r, g, b) {
  const ri = Math.max(0, Math.min(5, Math.round(r / 51)));
  const gi = Math.max(0, Math.min(5, Math.round(g / 51)));
  const bi = Math.max(0, Math.min(5, Math.round(b / 51)));
  return ri * 36 + gi * 6 + bi;
}

/** 在 256 色调色板里找最接近的颜色索引（模块加载时换算好并缓存）。 */
const COLOR_CACHE = new Map();
export function gifColor(hex) {
  if (COLOR_CACHE.has(hex)) return COLOR_CACHE.get(hex);
  const rgb = hexToRgb(hex);
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < GIF_RGB.length; i += 1) {
    const c = GIF_RGB[i];
    const d = (c[0] - rgb[0]) ** 2 * 0.9 + (c[1] - rgb[1]) ** 2 * 1.1 + (c[2] - rgb[2]) ** 2 * 0.8;
    if (d < bestD) { bestD = d; best = i; }
  }
  COLOR_CACHE.set(hex, best);
  return best;
}

// 动图配色（全部取 256 色板内最接近的索引）。
const H = {
  ink: gifColor('#1A1444'), inkSoft: gifColor('#2E2868'), black: gifColor('#0A0826'),
  white: gifColor('#FFFFFF'), whiteShade: gifColor('#C8D4F8'), whiteDeep: gifColor('#98A8E8'), whiteWarm: gifColor('#FFF7E8'),
  beak: gifColor('#FF9A2A'), beakLight: gifColor('#FFE45A'), beakShade: gifColor('#E8641C'), beakDark: gifColor('#9C3C10'),
  pouch: gifColor('#FFC24A'), pouchShade: gifColor('#FF8A5A'), pouchLight: gifColor('#FFF09A'), pouchDeep: gifColor('#FF6C9C'),
  leg: gifColor('#FF8A2A'), legShade: gifColor('#D8541C'), legLight: gifColor('#FFD28A'),
  frame: gifColor('#FF3D8A'), frameLight: gifColor('#FFA0D0'), frameShade: gifColor('#B01C64'), frameDeep: gifColor('#6A1040'),
  tire: gifColor('#1A1444'), tireLight: gifColor('#5A4CB0'),
  rim: gifColor('#F0F4FF'), rimShade: gifColor('#8C9CE0'), spoke: gifColor('#B0E8FF'), hub: gifColor('#FFE45A'),
  saddle: gifColor('#3A2468'), saddleLight: gifColor('#8C68C8'),
  wingDark: gifColor('#282060'), wingMid: gifColor('#4A3CB0'), wingLight: gifColor('#8C9CFF'), wingSheen: gifColor('#7CE0FF'),
  tail: gifColor('#C8D4F8'), tailShade: gifColor('#8C9CE0'),
  silver: gifColor('#E8F0FF'), silverShade: gifColor('#8C9CE0'),
  cyan: gifColor('#7CE0FF'), cyanDeep: gifColor('#35B4E8'), pink: gifColor('#FF6CB4'), gold: gifColor('#FFE45A'),
  halo: gifColor('#FFF7E8'),
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
function bay(x, y) { return BAYER[(y & 3) * 4 + (x & 3)]; }

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function stopColor(stops, t) {
  const x = Math.max(0, Math.min(1, t));
  for (let i = 0; i + 1 < stops.length; i += 1) {
    const a = stops[i];
    const b = stops[i + 1];
    if (x >= a[0] && x <= b[0]) return mix(a[1], b[1], (x - a[0]) / Math.max(1e-6, b[0] - a[0]));
  }
  return stops[stops.length - 1][1];
}

/** 逐行抖动渐变：每一行只算 4 个量化索引，整行按 x&3 铺开。 */
function gradientRows(buf, x0, x1, y0, y1, stops, amp = 40) {
  for (let y = y0; y < y1; y += 1) {
    const t = y1 - y0 <= 1 ? 0 : (y - y0) / (y1 - y0 - 1);
    const rgb = stopColor(stops, t);
    const ids = [0, 0, 0, 0];
    for (let k = 0; k < 4; k += 1) {
      const d = (BAYER[(y & 3) * 4 + k] - 0.5) * amp;
      ids[k] = cubeIndex(rgb[0] + d, rgb[1] + d * 0.9, rgb[2] + d);
    }
    const row = y * GIF_LW;
    for (let x = x0; x < x1; x += 1) buf.data[row + x] = ids[x & 3];
  }
}

// ---------------------------------------------------------------------------
// GIF 背景：抖动渐变蓝天、笑脸太阳、云、山、草地/路面渐变地平线
// ---------------------------------------------------------------------------

const SKY_STOPS = [
  [0, [20, 52, 160]], [0.3, [56, 124, 232]], [0.6, [124, 204, 252]], [0.84, [200, 240, 255]], [1, [255, 248, 214]],
];
const ROAD_STOPS = [
  [0, [236, 252, 255]], [0.22, [152, 224, 255]], [0.52, [104, 144, 240]], [0.8, [74, 76, 208]], [1, [40, 36, 128]],
];

function paintCloud(buf, x, y, w, h, seed) {
  const bumps = [
    [0.16, 0.56], [0.36, 0.86], [0.58, 1.0], [0.8, 0.7], [0.93, 0.42],
  ];
  const white = gifColor('#FFFFFF'); const shade = gifColor('#C8E0FF'); const deep = gifColor('#8CB8F0');
  for (let ly = 0; ly < h; ly += 1) {
    for (let lx = 0; lx < w; lx += 1) {
      const px = lx + 0.5;
      const py = ly + 0.5;
      let inside = py >= h * 0.68 && px >= w * 0.04 && px <= w * 0.97;
      if (!inside) {
        for (let k = 0; k < bumps.length; k += 1) {
          const r = h * bumps[k][1] * 0.62;
          const bx = w * (bumps[k][0] + 0.02 * (hash2(seed, k, 3) - 0.5));
          const by = h - r - 1;
          const dx = px - bx; const dy = py - by;
          if (dx * dx + dy * dy <= r * r) { inside = true; break; }
        }
      }
      if (!inside) continue;
      const gx = x + lx; const gy = y + ly;
      let c = white;
      if (ly > h * 0.8) c = bay(gx, gy) < 0.5 ? shade : white;
      else if (ly > h * 0.64) c = bay(gx, gy) < 0.35 ? shade : white;
      if (ly >= h - 2 && bay(gx, gy) < 0.65) c = deep;
      buf.px(gx, gy, c);
    }
  }
}

function paintSmileySun(buf, cx, cy, qlocal) {
  const r = 27;
  const frame = Math.floor(qlocal * 10 + 1e-6);
  const rayA = qlocal * 0.5;
  // 旋转的像素射线（长短交替）
  for (let i = 0; i < 16; i += 1) {
    const a = rayA + (i * Math.PI) / 8;
    const r0 = r + 5;
    const r1 = i % 2 === 0 ? r + 17 : r + 12;
    const col = i % 2 === 0 ? gifColor('#FFB347') : gifColor('#FFE45A');
    for (let rr = r0; rr <= r1; rr += 1) {
      const px = Math.round(cx + Math.cos(a) * rr);
      const py = Math.round(cy + Math.sin(a) * rr);
      buf.px(px, py, col);
      if (i % 2 === 0) buf.px(px + 1, py, col);
    }
  }
  // 抖动光晕环
  for (let y = cy - r - 4; y <= cy + r + 4; y += 1) {
    for (let x = cx - r - 4; x <= cx + r + 4; x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > r && d <= r + 4 && bay(x, y) < 0.45) buf.px(x, y, gifColor('#FFE45A'));
    }
  }
  // 太阳盘面：竖向抖动渐变 + 下半三条镂空横缝
  const stops = [[0, [255, 248, 170]], [0.45, [255, 196, 80]], [1, [255, 108, 120]]];
  for (let y = cy - r; y <= cy + r; y += 1) {
    for (let x = cx - r; x <= cx + r; x += 1) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > r) continue;
      const ly = y - (cy - r);
      const rgb = stopColor(stops, ly / (2 * r));
      const dd = (bay(x, y) - 0.5) * 30;
      const idx = cubeIndex(rgb[0] + dd, rgb[1] + dd, rgb[2] + dd);
      if (ly > r * 1.25) {
        const slit = (ly - r * 1.25) % 7;
        if (slit < 2) continue;
      }
      buf.px(x, y, idx);
    }
  }
  // 笑脸：两只眼睛与一条上扬的嘴
  const dark = gifColor('#7A2040');
  buf.rect(cx - 11, cy - 10, 4, 6, dark);
  buf.rect(cx + 8, cy - 10, 4, 6, dark);
  buf.px(cx - 10, cy - 9, H.white); buf.px(cx + 9, cy - 9, H.white);
  for (let i = -8; i <= 8; i += 1) {
    const yy = cy + 6 + Math.round((i * i) / 24);
    buf.rect(cx + i, yy, 2, 2, dark);
  }
  // 腮红
  const blush = gifColor('#FF8A9A');
  for (let k = 0; k < 3; k += 1) { buf.px(cx - 16 + k * 2, cy + 2 + (k & 1), blush); buf.px(cx + 12 + k * 2, cy + 2 + (k & 1), blush); }
  if (frame % 4 === 0) buf.px(cx - 16, cy - 15, H.white);
}

function paintStars(buf, qlocal) {
  const frame = Math.floor(qlocal * 10 + 1e-6);
  const xs = [22, 48, 84, 118, 150, 190, 226, 254, 280, 322, 352, 364, 16, 100];
  const ys = [14, 60, 22, 86, 40, 12, 64, 28, 16, 112, 84, 148, 124, 132];
  for (let i = 0; i < xs.length; i += 1) {
    const phase = (frame + i * 3) % 4;
    const cx = xs[i]; const cy = ys[i];
    if (phase === 0) {
      const c = H.white;
      buf.rect(cx - 2, cy, 5, 1, c); buf.rect(cx, cy - 2, 1, 5, c);
      buf.px(cx - 1, cy - 1, H.gold); buf.px(cx + 1, cy - 1, H.gold); buf.px(cx - 1, cy + 1, H.gold); buf.px(cx + 1, cy + 1, H.gold);
    } else if (phase === 1) {
      buf.px(cx, cy, H.gold); buf.px(cx - 1, cy, H.gold); buf.px(cx + 1, cy, H.gold);
    } else if (phase === 2) {
      buf.px(cx, cy, H.white);
    }
  }
}

function paintMountain(buf, x, base, height, halfWidth, light, dark) {
  for (let dx = -halfWidth; dx <= halfWidth; dx += 1) {
    const h = Math.round(height * (1 - Math.abs(dx) / halfWidth));
    const top = base - h;
    const col = dx < 0 ? light : dark;
    const xx = x + dx;
    if (xx < 0 || xx >= GIF_LW) continue;
    for (let y = top; y < base; y += 1) {
      let c = col;
      if (y < top + Math.max(2, h * 0.16) && height > 34) c = bay(xx, y) < 0.72 ? gifColor('#F0F4FF') : gifColor('#B8C8F0');
      buf.px(xx, y, c);
    }
  }
}

function paintScenery(buf, qlocal) {
  // 天空分级抖动
  gradientRows(buf, 0, GIF_LW, 0, 286, SKY_STOPS, 40);
  paintStars(buf, qlocal);
  paintSmileySun(buf, 60, 46, qlocal);
  // 云朵（缓慢飘动的量化位移）
  const drift = Math.round(qlocal * 2);
  paintCloud(buf, 108 + drift, 26, 54, 18, 11);
  paintCloud(buf, 218 + drift, 18, 74, 25, 23);
  paintCloud(buf, 302 + drift, 82, 52, 17, 37);
  paintCloud(buf, 6 + drift, 78, 58, 20, 41);
  paintCloud(buf, 344 + drift, 30, 40, 14, 53);
  // 远山（蓝紫两阶 + 抖动雪帽）
  const mLight = gifColor('#6E62C8'); const mDark = gifColor('#4A3CA0');
  paintMountain(buf, 40, 286, 88, 92, mLight, mDark);
  paintMountain(buf, 158, 286, 58, 70, mLight, mDark);
  paintMountain(buf, 250, 286, 76, 86, mLight, mDark);
  paintMountain(buf, 352, 286, 62, 74, mLight, mDark);
  // 近丘（绿色）与卡通松树
  const hLight = gifColor('#48C890'); const hDark = gifColor('#209078'); const hDeep = gifColor('#106860');
  for (let x = 0; x < GIF_LW; x += 1) {
    const h = 18 + Math.round(10 * Math.sin(x * 0.045 + 0.8) + 6 * Math.sin(x * 0.11 + 2));
    const top = 286 - h;
    for (let y = top; y < 286; y += 1) {
      let c = y < top + 3 ? hLight : hDark;
      if (y > 286 - 5 && bay(x, y) < 0.5) c = hDeep;
      buf.px(x, y, c);
    }
  }
  const pineXs = [24, 44, 86, 172, 226, 342, 362];
  for (let i = 0; i < pineXs.length; i += 1) {
    const px = pineXs[i];
    const hh = 18 + Math.floor(hash2(i, 3, 7) * 12);
    const base = 280 - Math.floor(hash2(i, 5, 7) * 4);
    buf.rect(px - 1, base - 4, 3, 6, gifColor('#5A3820'));
    for (let k = 0; k < 3; k += 1) {
      const tierTop = base - hh - k * 2;
      const tierBase = base - 4 - (2 - k) * Math.round(hh * 0.26);
      for (let y = tierTop; y <= tierBase; y += 1) {
        const half = Math.round(((y - tierTop) / Math.max(1, tierBase - tierTop)) * (5 + k * 4));
        for (let x = px - half; x <= px + half; x += 1) {
          buf.px(x, y, x < px ? gifColor('#2FA070') : gifColor('#159058'));
        }
      }
    }
  }
}

function paintRoad(buf, qlocal) {
  // 路面：一条 256 色抖动渐变地平线（从地平线亮青到近处深蓝）
  gradientRows(buf, 0, GIF_LW, 286, 324, ROAD_STOPS, 44);
  // 地平线高光与几道水平速度线
  for (let x = 0; x < GIF_LW; x += 1) {
    buf.px(x, 286, gifColor('#FFFFFF'));
    buf.px(x, 287, bay(x, 287) < 0.5 ? gifColor('#FFFFFF') : gifColor('#C8F8FF'));
  }
  const streak = [292, 298, 305, 317];
  for (let s = 0; s < streak.length; s += 1) {
    const y = streak[s];
    const period = 52 + s * 9;
    const off = Math.round(qlocal * 148) + s * 17;
    for (let x = 0; x < GIF_LW; x += 1) {
      if (((x + off) % period + period) % period < 16) buf.px(x, y, cubeIndex(235, 250, 255));
    }
  }
  // 滚动虚线车道线（随踏频顿挫的世界滚动）
  const off = Math.round(qlocal * 148);
  for (let x = 0; x < GIF_LW; x += 1) {
    const m = ((x + off) % 40 + 40) % 40;
    if (m < 22) { buf.rect(x, 309, 1, 4, H.white); buf.px(x, 313, H.cyan); }
  }
  // 近景暗带与底部描边
  buf.rect(0, 324, GIF_LW, 4, cubeIndex(26, 20, 74));
  buf.rect(0, 324, GIF_LW, 1, cubeIndex(60, 48, 120));
}

// ---------------------------------------------------------------------------
// GIF 主角：硬边、抖动明暗的 2000s 网页插画鹈鹕 × 自行车
// ---------------------------------------------------------------------------

const IX = GIF_INNER.x;
const IY = GIF_INNER.y;
const S = 0.5;
const gx = (x) => (x - IX) * S;
const gy = (y) => (y - IY) * S;

function featherPolygon(base, control, tip, width, segs = 10) {
  const left = [];
  const right = [];
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const v = 1 - t;
    const px = v * v * base.x + 2 * v * t * control.x + t * t * tip.x;
    const py = v * v * base.y + 2 * v * t * control.y + t * t * tip.y;
    const tx = 2 * v * (control.x - base.x) + 2 * t * (tip.x - control.x);
    const ty = 2 * v * (control.y - base.y) + 2 * t * (tip.y - control.y);
    const tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl;
    const ny = tx / tl;
    const half = width * 0.5 * Math.sin(Math.PI * Math.pow(t, 0.74)) * 1.18;
    left.push({ x: px + nx * half, y: py + ny * half });
    right.push({ x: px - nx * half, y: py - ny * half });
  }
  return left.concat(right.reverse());
}

/** 在 GIF 缓冲里画一只由 pose 推算的 2000s 网页插画鹈鹕与自行车。 */
function paintGifHero(buf, pose, opts = {}) {
  const P = (p) => ({ x: gx(p.x), y: gy(p.y) });
  const A = (arr) => arr.map((p) => ({ x: gx(p.x), y: gy(p.y) }));
  const pel = pose.pelican;
  const bike = pose.bike;
  const wheels = pose.wheels;

  const drawCrank = (crank, far) => {
    const a = P(crank.armStart); const b = P(crank.armEnd);
    buf.line(a.x, a.y, b.x, b.y, H.ink, 6);
    buf.line(a.x, a.y, b.x, b.y, far ? H.silverShade : H.silver, 4);
    if (!far) buf.line(a.x - 0.5, a.y - 1.5, b.x - 0.5, b.y - 1.5, gifColor('#FFFFFF'), 1);
    const c = P(crank.pedal.center);
    buf.rect(c.x - 14, c.y - 3, 29, 8, H.ink);
    buf.rect(c.x - 13, c.y - 2, 27, 3, far ? H.silverShade : H.cyan);
    if (!far) { buf.rect(c.x - 11, c.y + 1, 23, 2, H.silver); buf.px(c.x - 10, c.y, H.gold); buf.px(c.x + 10, c.y, H.gold); }
  };

  const drawLeg = (leg, far) => {
    const col = far ? H.legShade : H.leg;
    const hi = far ? H.legShade : H.legLight;
    const hip = P(leg.hip); const hock = P(leg.hock); const ankle = P(leg.ankle);
    buf.line(hip.x, hip.y, hock.x, hock.y, H.ink, 8);
    buf.line(hip.x, hip.y, hock.x, hock.y, col, 5);
    if (!far) buf.line(hip.x - 1, hip.y - 1, hock.x - 1, hock.y - 1, H.legLight, 1);
    buf.line(hock.x, hock.y, ankle.x, ankle.y, H.ink, 6);
    buf.line(hock.x, hock.y, ankle.x, ankle.y, col, 3);
    if (!far) buf.line(hock.x, hock.y, ankle.x, ankle.y, hi, 1);
    // 反关节的小凸起
    buf.disc(hock.x, hock.y, 3.6, H.ink); buf.disc(hock.x, hock.y, 2.4, col);
    const foot = A(leg.foot.outline);
    buf.poly(foot, col);
    buf.polyLine(foot, H.ink, 2, true);
    // 蹼足的趾线与高光
    if (!far) {
      for (let i = 0; i < leg.foot.toes.length; i += 1) {
        const t0 = P(leg.foot.toes[i].base); const t1 = P(leg.foot.toes[i].tip);
        buf.line(t0.x, t0.y, t1.x, t1.y, H.legShade, 1);
      }
      const hf = P(leg.foot.instep);
      buf.line(hf.x - 3, hf.y, hf.x + 4, hf.y - 1, H.legLight, 1);
    }
  };

  const drawWheel = (hub, angle) => {
    const cx = gx(hub.x); const cy = gy(hub.y);
    const rO = 58.5; const rI = 52.5;
    // 辐条：12 根 + 青/粉交替亮丝
    for (let i = 0; i < 12; i += 1) {
      const a = angle + (i * Math.PI) / 6;
      const col = i % 3 === 0 ? H.spoke : i % 3 === 1 ? H.rimShade : H.cyan;
      buf.line(cx + Math.cos(a) * 7, cy + Math.sin(a) * 7, cx + Math.cos(a) * 49, cy + Math.sin(a) * 49, col, 1);
    }
    // 轮辋与轮胎
    buf.ring(cx, cy, 50.5, 54.5, H.rimShade);
    buf.arc(cx, cy, 50.5, 54.5, -2.7, -0.45, H.rim);
    buf.arc(cx, cy, 50.5, 54.5, 0.2, 1.0, H.cyan);
    buf.ring(cx, cy, 53.5, 59, H.tire);
    buf.arc(cx, cy, 54.8, 57.8, -2.6, -0.6, H.tireLight);
    buf.arc(cx, cy, 55.2, 58.2, 0.4, 1.2, H.tireLight);
    buf.arc(cx, cy, 57.2, 58.6, -1.9, -1.0, gifColor('#B09CFF'));
    // 气门亮点
    const va = angle + 0.72;
    const vx = Math.round(cx + Math.cos(va) * 52);
    const vy = Math.round(cy + Math.sin(va) * 52);
    buf.rect(vx - 1, vy - 1, 3, 3, H.pink);
    buf.px(vx, vy, H.white);
    // 花鼓：金色轴心 + 青色亮点
    buf.disc(cx, cy, 6.4, H.ink);
    buf.disc(cx, cy, 5.2, H.hub);
    buf.disc(cx, cy, 2.6, H.ink);
    buf.px(cx - 2, cy - 2, H.white);
    buf.px(cx + 2, cy + 2, H.cyan);
  };

  const tube = (a, b, color, thick = 4, hi = null) => {
    buf.line(a.x, a.y, b.x, b.y, H.ink, thick + 2);
    buf.line(a.x, a.y, b.x, b.y, color, thick);
    if (hi) buf.line(a.x - 0.6, a.y - thick * 0.3, b.x - 0.6, b.y - thick * 0.3, hi, 1);
  };

  drawCrank(bike.crank.far, true);
  drawLeg(pel.legs.far, true);
  drawWheel(bike.rearHub, wheels.rear.angle);
  drawWheel(bike.frontHub, wheels.front.angle);

  // 链条、牙盘、飞轮
  const chain = bike.chain;
  buf.line(gx(chain.top.a.x), gy(chain.top.a.y), gx(chain.top.b.x), gy(chain.top.b.y), H.ink, 3);
  buf.line(gx(chain.top.a.x), gy(chain.top.a.y), gx(chain.top.b.x), gy(chain.top.b.y), H.silver, 1);
  buf.line(gx(chain.bottom.a.x), gy(chain.bottom.a.y), gx(chain.bottom.b.x), gy(chain.bottom.b.y), H.ink, 3);
  buf.line(gx(chain.bottom.a.x), gy(chain.bottom.a.y), gx(chain.bottom.b.x), gy(chain.bottom.b.y), H.silverShade, 1);
  const ringC = P(bike.chainring.center);
  buf.disc(ringC.x, ringC.y, 18, H.ink);
  buf.disc(ringC.x, ringC.y, 16, H.silverShade);
  buf.disc(ringC.x, ringC.y, 11, H.ink);
  buf.disc(ringC.x, ringC.y, 9, H.silver);
  buf.arc(ringC.x, ringC.y, 12, 15, -2.5, -0.6, H.rim);
  buf.disc(ringC.x, ringC.y, 4.5, H.hub); buf.disc(ringC.x, ringC.y, 2, H.ink);
  const cogC = P(bike.cog.center);
  buf.disc(cogC.x, cogC.y, 8, H.ink); buf.disc(cogC.x, cogC.y, 6.5, H.silverShade); buf.disc(cogC.x, cogC.y, 2.6, H.hub);

  // 车架（糖果粉 + 奶油高光）
  const fr = bike.frame;
  const bb = P(fr.bb); const seatCluster = P(fr.seatCluster); const seatPostTop = P(fr.seatPostTop);
  const headTop = P(fr.headTop); const headBottom = P(fr.headBottom);
  const topTubeFront = P(fr.topTubeFront); const downTubeFront = P(fr.downTubeFront);
  const steerTop = P(fr.steerTop); const stemClamp = P(fr.stemClamp); const forkCrown = P(fr.fork.crown);
  const rearHubP = P(bike.rearHub); const frontHubP = P(bike.frontHub);
  tube(bb, rearHubP, H.frameShade, 3);
  tube(seatCluster, rearHubP, H.frameShade, 3);
  const forkPts = A(fr.fork.points);
  buf.polyLine(forkPts, H.ink, 6, false);
  buf.polyLine(forkPts, H.frame, 4, false);
  buf.polyLine(forkPts.map((p) => ({ x: p.x - 1, y: p.y - 1 })), H.frameLight, 1, false);
  tube(bb, seatCluster, H.frame, 4, H.frameLight);
  tube(seatCluster, seatPostTop, H.silver, 3, gifColor('#FFFFFF'));
  tube(bb, downTubeFront, H.frame, 4, H.frameLight);
  tube(seatCluster, topTubeFront, H.frame, 4, H.frameLight);
  tube(headTop, headBottom, H.frameShade, 5, H.frame);
  tube(steerTop, stemClamp, H.silver, 3, gifColor('#FFFFFF'));
  // 车把
  const hb = bike.handlebar;
  const hbPts = A(hb.points);
  buf.polyLine(hbPts, H.ink, 6, false);
  buf.polyLine(hbPts, H.silver, 4, false);
  buf.polyLine(hbPts.map((p) => ({ x: p.x, y: p.y - 1 })), gifColor('#FFFFFF'), 1, false);
  buf.line(gx(hb.gripStart.x), gy(hb.gripStart.y), gx(hb.gripEnd.x), gy(hb.gripEnd.y), H.ink, 7);
  buf.line(gx(hb.gripStart.x), gy(hb.gripStart.y), gx(hb.gripEnd.x), gy(hb.gripEnd.y), H.saddle, 4);
  // 车铃
  const bell = P(hb.bell);
  buf.disc(bell.x, bell.y, 5, H.ink); buf.disc(bell.x, bell.y, 3.8, H.gold); buf.disc(bell.x - 1.3, bell.y - 1.3, 1.5, H.white);
  buf.px(bell.x + 2, bell.y + 1, H.cyan);
  // 车座
  const saddlePts = A(bike.saddle.outline);
  buf.poly(saddlePts, H.saddle);
  buf.polyLine(saddlePts, H.ink, 2, true);
  buf.line(gx(bike.saddle.topBack.x), gy(bike.saddle.topBack.y), gx(bike.saddle.topFront.x), gy(bike.saddle.topFront.y), H.saddleLight, 2);

  drawCrank(bike.crank.near, false);
  drawLeg(pel.legs.near, false);

  // ---------------- 鹈鹕
  const drawWing = (wing, far) => {
    for (let i = 0; i < wing.primaries.length; i += 1) {
      const f = wing.primaries[i];
      const poly = featherPolygon(P(f.base), P(f.control), P(f.tip), f.width * S);
      buf.polyShaded(poly, (x, y) => {
        const d = bay(x, y);
        if (far) return d < 0.66 ? H.wingMid : H.wingDark;
        if (d < 0.3) return H.wingMid;
        if (d < 0.42) return H.wingSheen;
        return H.wingDark;
      });
      buf.polyLine(poly, H.ink, far ? 1 : 2, true);
      if (!far) {
        const b = P(f.base); const t = P(f.tip);
        buf.line(b.x + 2, b.y + 1, (b.x + t.x) / 2, (b.y + t.y) / 2 - 1, H.wingLight, 1);
      }
    }
    const coverts = A(wing.covertsOutline);
    buf.polyShaded(coverts, (x, y) => {
      if (far) return bay(x, y) < 0.4 ? H.whiteShade : H.whiteDeep;
      return bay(x, y) < 0.22 ? H.whiteShade : H.white;
    });
    buf.polyLine(coverts, H.ink, far ? 1 : 2, true);
    if (!far) {
      const c = wing.covertsOutline.map((p) => ({ x: gx(p.x), y: gy(p.y) }));
      buf.line(c[3].x + 2, c[3].y + 4, c[9].x, c[9].y, H.whiteShade, 2);
      buf.line(c[13].x, c[13].y, c[17].x, c[17].y, H.whiteDeep, 1);
      buf.line(c[7].x, c[7].y + 2, c[11].x, c[11].y + 2, H.whiteShade, 1);
    }
  };

  drawWing(pel.wings.far, true);
  for (let i = 0; i < pel.tailFeathers.length; i += 1) {
    const f = pel.tailFeathers[i];
    const poly = featherPolygon(P(f.base), P(f.control), P(f.tip), f.width * S);
    buf.polyShaded(poly, (x, y) => (bay(x, y) < 0.42 ? H.tailShade : H.tail));
    buf.polyLine(poly, H.ink, 1, true);
  }

  // 躯干：白色 + 下腹两阶抖动冷影
  const torsoPts = A(pel.torso.outline);
  const tc = P(pel.torso.center);
  buf.polyShaded(torsoPts, (x, y) => {
    const dx = x + 0.5 - tc.x; const dy = y + 0.5 - tc.y;
    const sh = dy * 0.62 + dx * 0.32 + (bay(x, y) - 0.5) * 15;
    if (sh > 26) return H.whiteDeep;
    if (sh > 13) return H.whiteShade;
    return H.white;
  });
  // 翅膀根部的阴影与羽纹
  buf.line(tc.x - 16, tc.y + 6, tc.x - 5, tc.y + 16, H.whiteDeep, 2);
  buf.line(tc.x - 5, tc.y + 16, tc.x - 1, tc.y + 9, H.whiteShade, 1);
  buf.line(tc.x + 5, tc.y + 20, tc.x + 17, tc.y + 11, H.whiteShade, 1);
  buf.line(tc.x - 22, tc.y - 4, tc.x - 12, tc.y + 2, H.whiteShade, 2);
  buf.polyLine(torsoPts, H.ink, 2, true);

  // 颈部
  const neckPts = A(pel.neck.outline);
  const nc = P(pel.neck.points[Math.floor(pel.neck.points.length / 2)]);
  buf.polyShaded(neckPts, (x, y) => {
    const sh = (x - nc.x) * 0.5 + (bay(x, y) - 0.5) * 9;
    return sh > 9 ? H.whiteShade : H.white;
  });
  buf.polyLine(neckPts, H.ink, 2, true);
  const nr = pel.neck.right.map((p) => ({ x: gx(p.x), y: gy(p.y) }));
  for (let i = 4; i < nr.length - 3; i += 5) buf.px(nr[i].x - 3, nr[i].y, H.whiteShade);

  // 冠羽
  for (let i = 0; i < pel.crest.length; i += 1) {
    const f = pel.crest[i];
    const poly = featherPolygon(P(f.base), P(f.control), P(f.tip), f.width * S);
    buf.polyShaded(poly, (x, y) => (bay(x, y) < 0.3 ? H.whiteShade : H.whiteWarm));
    buf.polyLine(poly, H.ink, 1, true);
  }

  // 头（更大更圆的眼睛：千禧卡通味）
  const hc = P(pel.head.center);
  const hrx = pel.head.rx * S; const hry = pel.head.ry * S;
  buf.ellipse(hc.x, hc.y, hrx + 2.4, hry + 2.4, H.ink);
  buf.ellipse(hc.x, hc.y, hrx, hry, H.white);
  buf.arc(hc.x, hc.y, hrx - 4, hrx - 0.5, 0.15, 1.5, H.whiteShade);
  buf.px(hc.x - 6, hc.y - 10, H.white);
  const eye = P(pel.eyes.near.center);
  if (opts.happy) {
    for (let i = -4; i <= 4; i += 1) buf.px(eye.x + i, eye.y + 2 - Math.round(Math.cos((i / 4) * Math.PI * 0.5) * 4), H.ink);
  } else if (opts.blink) {
    buf.rect(Math.round(eye.x - 4), Math.round(eye.y), 9, 2, H.ink);
  } else {
    buf.disc(eye.x, eye.y, 5.4, H.ink);
    buf.disc(eye.x - 0.4, eye.y - 0.3, 4.3, H.white);
    buf.disc(eye.x + 0.9, eye.y + 0.4, 2.8, H.ink);
    buf.disc(eye.x - 1.3, eye.y - 1.5, 1.5, H.white);
    buf.px(eye.x + 2.3, eye.y + 0.7, H.cyan);
  }

  // 喉囊：暖橙金渐变 + 抖动高光
  const pouchPts = A(pel.pouch.outline);
  const pTop = gy(pel.beak.pouchBase.y); const pBot = gy(pel.beak.pouchBottom.y);
  buf.polyShaded(pouchPts, (x, y) => {
    const t = (y + 0.5 - pTop) / Math.max(1, pBot - pTop);
    const d = bay(x, y) - 0.5;
    if (t + d * 0.22 > 0.86) return H.pouchDeep;
    if (t + d * 0.22 > 0.62) return H.pouchShade;
    if (t + d * 0.22 > 0.4) return H.pouch;
    return H.pouchLight;
  });
  const pb = P(pel.pouch.base);
  buf.ellipse(pb.x + 11, pb.y + 12, 7, 3.4, H.pouchLight);
  buf.ellipse(pb.x + 13, pb.y + 13, 3.6, 1.6, H.white);
  buf.polyLine(pouchPts, H.ink, 2, true);

  // 下喙、上喙（橙 → 黄渐变）与喙脊高光
  const lowerPts = A(pel.lowerBeak.outline);
  buf.poly(lowerPts, H.beakShade);
  buf.polyLine(lowerPts, H.ink, 2, true);
  const upperPts = A(pel.upperBeak.outline);
  const ux0 = gx(pel.upperBeak.outline[0].x); const ux1 = gx(pel.upperBeak.tip.x);
  buf.polyShaded(upperPts, (x, y) => {
    const t = (x - ux0) / Math.max(1, ux1 - ux0);
    const d = bay(x, y) - 0.5;
    if (t + d * 0.2 > 0.7) return H.beakLight;
    if (t + d * 0.2 < 0.16) return H.beakShade;
    return H.beak;
  });
  buf.polyLine(upperPts, H.ink, 2, true);
  const ridge = A(pel.upperBeak.ridge);
  buf.polyLine(ridge.slice(1, ridge.length - 1).map((p) => ({ x: p.x, y: p.y - 1 })), H.pouchLight, 1, false);
  const nostril = P(pel.beak.nostril);
  buf.rect(nostril.x - 4, nostril.y, 6, 2, H.beakDark);
  const hook = P(pel.upperBeak.hookTip);
  buf.rect(hook.x - 3, hook.y - 1, 3, 3, H.beakDark);

  drawWing(pel.wings.near, false);
}

/** 在 GIF 缓冲里叠一层千禧网页风的小星光（四角星，10fps 闪烁）。 */
function paintSparkles(buf, qlocal) {
  const frame = Math.floor(qlocal * 10 + 1e-6);
  const spots = [[40, 64], [96, 22], [226, 92], [352, 128], [360, 226], [18, 196], [86, 244], [246, 148]];
  for (let i = 0; i < spots.length; i += 1) {
    const phase = (frame + i * 2) % 4;
    const cx = spots[i][0]; const cy = spots[i][1];
    if (phase === 0) {
      buf.rect(cx - 3, cy, 7, 1, H.white); buf.rect(cx, cy - 3, 1, 7, H.white);
      buf.px(cx - 1, cy, H.gold); buf.px(cx + 1, cy, H.gold); buf.px(cx, cy - 1, H.gold); buf.px(cx, cy + 1, H.gold);
    } else if (phase === 1) {
      buf.rect(cx - 1, cy, 3, 1, H.gold); buf.rect(cx, cy - 1, 1, 3, H.gold);
      buf.px(cx, cy, H.white);
    } else if (phase === 2) {
      buf.px(cx, cy, H.cyan); buf.px(cx - 1, cy, H.white); buf.px(cx + 1, cy, H.white);
    }
  }
}

/** 绘制完整的一帧 GIF 动图内容到索引缓冲（374×328）。 */
export function paintGif(buf, pose, qlocal, local) {
  paintScenery(buf, qlocal);
  paintRoad(buf, qlocal);
  paintGifHero(buf, pose, { blink: local >= 4.3 && local < 4.42, happy: local >= 3.1 && local < 3.9 });
  paintSparkles(buf, qlocal);
}

export default { paintGif, GIF_PALETTE, GIF_LW, GIF_LH, GIF_INNER, GIF_OUTER };
