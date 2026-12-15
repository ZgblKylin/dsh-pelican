/**
 * s17 8-bit 复古像素游戏 — 1980s 横版过关像素游戏。
 * 全部画面在 384×216 离屏画布上以整数像素绘制，最近邻放大到 16:9 逻辑视口；
 * 山、云、砖块、金币、HUD、像素草坪砖地面与自绘像素鹈鹕/单车。
 * bar2：2.0s 起跳越过滚动深坑，2.5s 吃到空中金币，3.0s 弹出 "1UP"，3.15s 落地。
 */
import * as kit from '../kit/index.js';
import { computePose, spokeSegments } from '../rig/index.js';
import { CUES, quantizeTime } from '../beat/timeline.js';

const { clamp, lerp, smoothstep, seededRandom, hash01, drawText } = kit;

const LEFT = -388.889, RIGHT = 1388.889, VIEW_W = 1777.778;
const PW = 384, PH = 216, K = PW / VIEW_W; // 0.216 px / logical unit
const TAU = Math.PI * 2;

const C = {
  black: '#0b0b1a', ink: '#141a3a',
  skyA: '#2a4fb0', skyB: '#3a70d6', skyC: '#548ef4', skyD: '#76b0fa', skyE: '#9ed0fc', skyF: '#c4e8ff',
  white: '#f8fcff', cloudShade: '#a8ccf4',
  mFar: '#7a9ce0', mFarD: '#5a7cc8', mNear: '#4a70c0', mNearD: '#34549c', snow: '#eaf6ff',
  green: '#58d854', grassDark: '#1c9c38', grassDeep: '#06602c', grassHi: '#b8f818',
  dirt: '#a85020', dirtDark: '#6c3010', dirtLight: '#e08040', dirtPale: '#f8b060',
  gold: '#f8d030', goldShade: '#e09018', goldLight: '#fff8a8', orange: '#e45c10',
  teal: '#00a8a8', tealDark: '#005868', tealLight: '#58f8f8',
  pelWhite: '#fcfcfc', pelShade: '#b8d0e8', pelDeep: '#7890c0',
  bill: '#f8b800', billShade: '#e07020', billLight: '#ffe878', pouch: '#fca044', pouchShade: '#c84c0c',
  leg: '#e87820', legShade: '#a84c10', red: '#e83030', navy: '#17204c',
  wheel: '#141428', rim: '#d8e8f8', spoke: '#98b4d8', hub: '#f8d030',
};

// ---------------------------------------------------------------------------
// 5×7 像素字体
// ---------------------------------------------------------------------------
const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '00000', '00100'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};
function pxTextRaw(g, str, x, y, scale, color) {
  g.fillStyle = color;
  let cx = x;
  for (const ch of String(str).toUpperCase()) {
    const glyph = FONT[ch] || FONT[' '];
    for (let r = 0; r < 7; r++) {
      const row = glyph[r];
      for (let c = 0; c < 5; c++) if (row[c] === '1') g.fillRect(cx + c * scale, y + r * scale, scale, scale);
    }
    cx += 6 * scale;
  }
}
function pxText(g, str, x, y, scale, color, outline) {
  if (outline) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) pxTextRaw(g, str, x + dx, y + dy, scale, outline);
  }
  pxTextRaw(g, str, x, y, scale, color);
}
const tw = (str, scale) => String(str).length * 6 * scale - scale;

// ---------------------------------------------------------------------------
// 像素图元
// ---------------------------------------------------------------------------
function pxLine(g, x0, y0, x1, y1, color, t = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy; g.fillStyle = color;
  for (let guard = 0; guard < 2000; guard++) {
    g.fillRect(x0, y0, t, t);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
  }
}
function polylinePx(g, pts, color, t = 1) {
  for (let i = 0; i < pts.length - 1; i++) pxLine(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], color, t);
}
function outlinedLine(g, a, b, color, t) {
  pxLine(g, a[0] - 1, a[1] - 1, b[0] - 1, b[1] - 1, C.black, t + 2);
  pxLine(g, a[0], a[1], b[0], b[1], color, t);
}
function pxCircle(g, cx, cy, r, color, t = 1, fill = false) {
  cx = Math.round(cx); cy = Math.round(cy);
  g.fillStyle = color;
  for (let y = -r; y <= r; y++) {
    const xo = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)));
    if (fill) { g.fillRect(cx - xo, cy + y, 2 * xo + 1, 1); continue; }
    const rr = r - t;
    let xi = -1;
    if (rr >= 0 && Math.abs(y) <= rr) xi = Math.floor(Math.sqrt(Math.max(0, rr * rr - y * y)));
    if (xi < 0) g.fillRect(cx - xo, cy + y, 2 * xo + 1, 1);
    else {
      if (cx - xo <= cx - xi - 1) g.fillRect(cx - xo, cy + y, xi - xo + 1, 1);
      if (cx + xi + 1 <= cx + xo) g.fillRect(cx + xi + 1, cy + y, xo - xi, 1);
    }
  }
}
function fillEllipsePx(g, cx, cy, rx, ry, color) {
  cx = Math.round(cx); cy = Math.round(cy); g.fillStyle = color;
  for (let y = -ry; y <= ry; y++) {
    const w = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + 0.35) * (ry + 0.35)))));
    g.fillRect(cx - w, cy + y, 2 * w + 1, 1);
  }
}
function polySpans(pts, yc) {
  const xs = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
  }
  xs.sort((p, q) => p - q);
  const out = [];
  for (let k = 0; k + 1 < xs.length; k += 2) {
    const xa = Math.ceil(xs[k] - 0.5), xb = Math.floor(xs[k + 1] - 0.5);
    if (xb >= xa) out.push([xa, xb]);
  }
  return out;
}
function fillPoly(g, pts, color) {
  if (!pts.length) return;
  let minY = Infinity, maxY = -Infinity;
  for (const p of pts) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
  g.fillStyle = color;
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    for (const s of polySpans(pts, y + 0.5)) g.fillRect(s[0], y, s[1] - s[0] + 1, 1);
  }
}
function fillPolyShaded(g, pts, main, shade, cond) {
  if (!pts.length) return;
  let minY = Infinity, maxY = -Infinity;
  for (const p of pts) { if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]; }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    for (const s of polySpans(pts, y + 0.5)) {
      const xa = s[0], xb = s[1];
      g.fillStyle = main; g.fillRect(xa, y, xb - xa + 1, 1);
      let st = -1;
      for (let x = xa; x <= xb + 1; x++) {
        const c = x <= xb && cond(x + 0.5, y + 0.5);
        if (c && st < 0) st = x;
        if (!c && st >= 0) { g.fillStyle = shade; g.fillRect(st, y, x - st, 1); st = -1; }
      }
    }
  }
}
function strokePoly(g, pts, color, t = 1) {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    pxLine(g, a[0], a[1], b[0], b[1], color, t);
  }
}

// ---------------------------------------------------------------------------
// 几何采样（逻辑坐标）
// ---------------------------------------------------------------------------
function smoothPts(pts, closed = false, tension = 0.5, seg = 4) {
  const n = pts.length;
  if (n < 2) return pts.map(p => [p[0], p[1]]);
  const get = (i) => closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  const out = [[pts[0][0], pts[0][1]]];
  const k = tension / 3;
  const steps = closed ? n : n - 1;
  for (let i = 0; i < steps; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const c1x = p1[0] + (p2[0] - p0[0]) * k, c1y = p1[1] + (p2[1] - p0[1]) * k;
    const c2x = p2[0] - (p3[0] - p1[0]) * k, c2y = p2[1] - (p3[1] - p1[1]) * k;
    for (let s = 1; s <= seg; s++) {
      const u = s / seg, v = 1 - u;
      out.push([
        v * v * v * p1[0] + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u * u * u * p2[0],
        v * v * v * p1[1] + 3 * v * v * u * c1y + 3 * v * u * u * c2y + u * u * u * p2[1],
      ]);
    }
  }
  if (closed) out.pop();
  return out;
}
function quadPts(a, c, b, n = 6) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, v = 1 - u;
    out.push([v * v * a[0] + 2 * v * u * c[0] + u * u * b[0], v * v * a[1] + 2 * v * u * c[1] + u * u * b[1]]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// 远景：像素天空、云、阶梯远山（卷轴模式下用 env.scrollDx 做慢速视差）
// ---------------------------------------------------------------------------
// 卷轴世界：屏幕 x = 场景本地 x + dx。远景层在 384×216 缓冲内再叠加
// offset = -dx·K·(1-f)，等效屏幕速度 = f × SCROLL_SPEED（f 见 FAR_*）。
const FAR_SKY_F = 0.40, FAR_CLOUD_F = 0.43, FAR_MOUNT_FAR_F = 0.44, FAR_MOUNT_NEAR_F = 0.46;
const SKY_LEFT = -256, SKY_W = 896; // 天空缓存两侧各扩 256px：dx=±888.9（含接缝钳制 local）时不露边
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
function drawSkyCache(g) {
  const bands = [[0, 30, C.skyA], [30, 58, C.skyB], [58, 86, C.skyC], [86, 116, C.skyD], [116, 148, C.skyE], [148, 182, C.skyF]];
  for (const b of bands) { g.fillStyle = b[2]; g.fillRect(0, b[0], SKY_W, b[1] - b[0]); }
  for (let i = 1; i < bands.length; i++) {
    const by = bands[i][0];
    for (let y = by - 4; y < by + 4; y++) {
      for (let x = 0; x < SKY_W; x++) {
        const prob = (y - (by - 4) + 0.5) / 8;
        if (prob > (BAYER[y & 3][x & 3] + 0.5) / 16) { g.fillStyle = bands[i][2]; g.fillRect(x, y, 1, 1); }
      }
    }
  }
  // 最上方更暗的像素带
  for (let y = 0; y < 8; y++) for (let x = 0; x < SKY_W; x++) if (((x + y) & 1) === 0 && y < 4) { g.fillStyle = '#223e96'; g.fillRect(x, y, 1, 1); }
}
function drawCloud(g, x, y, s) {
  x = Math.round(x); y = Math.round(y);
  g.fillStyle = C.white;
  g.fillRect(x + 6 * s, y, 12 * s, 3 * s);
  g.fillRect(x + 3 * s, y + 3 * s, 24 * s, 3 * s);
  g.fillRect(x, y + 6 * s, 32 * s, 4 * s);
  g.fillRect(x - 3 * s, y + 10 * s, 22 * s, 2 * s);
  g.fillStyle = C.cloudShade;
  g.fillRect(x, y + 10 * s, 32 * s, 2 * s);
  g.fillRect(x + 3 * s, y + 8 * s, 10 * s, 2 * s);
  g.fillRect(x + 28 * s, y + 6 * s, 4 * s, 2 * s);
}
function drawClouds(g, tq, offX, inScroll) {
  const defs = [[30, 14, 1], [140, 30, 1], [262, 42, 2], [332, 18, 1], [398, 34, 1]];
  const period = PW + 120;
  for (let i = 0; i < defs.length; i++) {
    const d = defs[i];
    // 视差已提供云层的主要位移；卷轴模式下把自漂移减半，屏幕速度仍保持在约 0.40–0.41×。
    const sp = (2.2 + (i % 3) * 0.9) * (inScroll ? 0.5 : 1);
    let x = d[0] - tq * sp + offX;
    x = ((x + 60) % period + period) % period - 60;
    drawCloud(g, x, d[1], d[2]);
  }
}
function stepPeak(g, cx, topY, baseY, halfW, body, dark, snow) {
  const stepW = 6;
  for (let x = -halfW; x < halfW; x += stepW) {
    const f = 1 - Math.abs((x + stepW / 2)) / halfW;
    const lv = Math.ceil(f * 9) / 9;
    if (lv <= 0) continue;
    const yy = baseY - Math.round(lv * (baseY - topY));
    const xa = Math.round(cx + x);
    g.fillStyle = body; g.fillRect(xa, yy, stepW, baseY - yy);
    if (x > 0) { g.fillStyle = dark; g.fillRect(xa + stepW - 2, yy + 2, 2, baseY - yy - 2); }
    if (lv > 0.76) { g.fillStyle = snow; g.fillRect(xa, yy, stepW, 3); g.fillRect(xa + (x > 0 ? 0 : 1), yy + 3, stepW - 2, 2); }
  }
}
const MOUNT_PERIOD = PW + 96; // 480：保留原三峰间距，同时给视差偏移留环绕周期
function drawMountains(g, offFar, offNear) {
  // 阶梯远山：逐峰按偏移取模并补画 ±480 副本，任意偏移下都连续、无空块。
  const drawRange = (peaks, offX, body, dark) => {
    for (const [px, topY, halfW] of peaks) {
      const sx = ((px + offX) % MOUNT_PERIOD + MOUNT_PERIOD) % MOUNT_PERIOD;
      for (const k of [-1, 0, 1]) {
        const cx = sx + k * MOUNT_PERIOD;
        if (cx + halfW < 0 || cx - halfW > PW) continue;
        stepPeak(g, cx, topY, 182, halfW, body, dark, C.snow);
      }
    }
  };
  // far range
  drawRange([[40, 126, 64], [226, 118, 78], [360, 126, 56]], offFar, C.mFar, C.mFarD);
  // mid range
  drawRange([[118, 142, 60], [306, 138, 68], [-12, 146, 46]], offNear, C.mNear, C.mNearD);
  // ground haze line
  g.fillStyle = '#b0dcff'; g.fillRect(0, 180, PW, 2);
}

// ---------------------------------------------------------------------------
// 地面瓦片 / 深坑 / 中景砖块 / 金币
// ---------------------------------------------------------------------------
function tileDrawer(v) {
  return (g) => {
    const rng = seededRandom('s17-tile-' + v);
    // grass
    g.fillStyle = C.green; g.fillRect(0, 0, 32, 7);
    g.fillStyle = C.grassHi;
    for (let x = 0; x < 32; x++) if (hash01(x, v, 3) > 0.62) g.fillRect(x, 0, 1, 1 + Math.floor(hash01(x, v, 9) * 2));
    g.fillStyle = C.grassDark;
    for (let i = 0; i < 8; i++) { const x = Math.floor(rng() * 31), y = 3 + Math.floor(rng() * 3); g.fillRect(x, y, 1, 2); g.fillRect(x + 1, y, 1, 1); }
    g.fillStyle = C.grassDeep; g.fillRect(0, 6, 32, 1);
    // dirt
    g.fillStyle = C.dirt; g.fillRect(0, 7, 32, 27);
    for (let row = 0; row < 4; row++) {
      const y = 8 + row * 7;
      g.fillStyle = C.dirtDark; g.fillRect(0, y + 6, 32, 1);
      const joints = row % 2 === 0 ? [5, 21] : [13, 29];
      g.fillStyle = C.dirtDark;
      for (const j of joints) g.fillRect(j, y, 1, 6);
      g.fillStyle = C.dirtLight; g.fillRect(1 + (row % 2) * 0 + 0, y, 32, 1);
      g.fillStyle = C.dirtDark; g.fillRect(0, y, 32, 1);
      g.fillStyle = C.dirtLight; g.fillRect(1, y + 1, 3, 1); g.fillRect(joints[0] + 1, y + 1, 3, 1);
    }
    // speckles
    for (let i = 0; i < 6; i++) {
      const x = Math.floor(rng() * 30), y = 11 + Math.floor(rng() * 22);
      g.fillStyle = rng() < 0.5 ? C.dirtPale : C.dirtDark; g.fillRect(x, y, 1, 1);
    }
    if (v === 1) { g.fillStyle = C.dirtLight; g.fillRect(22, 16, 2, 1); g.fillRect(8, 30, 2, 1); }
    if (v === 2) { g.fillStyle = C.gold; g.fillRect(18, 3, 1, 1); g.fillStyle = C.dirtLight; g.fillRect(26, 25, 3, 1); }
    if (v === 3) { g.fillStyle = C.dirtDark; g.fillRect(12, 22, 2, 2); g.fillStyle = C.dirtPale; g.fillRect(13, 22, 1, 1); }
  };
}
function drawGround(g, localS, worldBound, anchorPx) {
  // 卷轴模式：地面纹理绑定世界坐标（舞台 translate 已完成 1.0× 滚动，缓冲内不再叠加偏移）；
  // 预览模式没有舞台滚动，保留原先按 local 的程序化滚动。
  const scroll = worldBound ? 0 : localS * 140;
  const off = ((scroll % 32) + 32) % 32;
  for (let tx = -Math.ceil(off) - 32; tx < PW + 32; tx += 32) {
    const wi = Math.floor((tx + scroll) / 32);
    const v = ((wi % 4) + 4) % 4;
    const tile = kit.getCached('s17_tile_' + v, 32, 34, tileDrawer(v));
    g.drawImage(tile, tx, 182);
  }
  // pit (deep gap)：以当前 pose 的地面锚点实时像素为基准——本地 2.0 时坑口滑到前轮下，
  // 3.15 落地前整条坑已滑到车后；随卷轴 dx 同步平移，不再写死缓冲坐标。
  const pitL = Math.round(anchorPx + 3 + 140 * (2 - localS));
  const pitR = pitL + 95;
  if (pitR > 0 && pitL < PW) {
    g.fillStyle = '#070b22'; g.fillRect(pitL, 182, pitR - pitL, 34);
    g.fillStyle = '#111a44'; g.fillRect(pitL, 185, pitR - pitL, 5);
    g.fillStyle = '#0b1236'; g.fillRect(pitL, 190, pitR - pitL, 12);
    g.fillStyle = '#060918'; g.fillRect(pitL, 202, pitR - pitL, 14);
    for (let i = 0; i < 7; i++) {
      const sx = pitL + 4 + Math.floor(hash01(i, 77) * Math.max(1, pitR - pitL - 8));
      g.fillStyle = i % 2 ? '#32448a' : '#1f2c68'; g.fillRect(sx, 197 + (i % 4) * 3, 1, 1);
    }
    // 坑壁与草皮断口
    g.fillStyle = '#3a1c0a'; g.fillRect(pitL - 1, 182, 3, 34); g.fillRect(pitR - 2, 182, 3, 34);
    g.fillStyle = C.dirtDark; g.fillRect(pitL - 1, 190, 2, 12); g.fillRect(pitR, 187, 2, 12);
    g.fillStyle = C.dirtLight; g.fillRect(pitL - 1, 182, 3, 2); g.fillRect(pitR - 2, 182, 3, 2);
    g.fillStyle = C.grassHi; g.fillRect(pitL - 5, 182, 4, 1); g.fillRect(pitR + 1, 182, 4, 1);
    g.fillStyle = C.green; g.fillRect(pitL - 5, 183, 4, 2); g.fillRect(pitR + 1, 183, 4, 2);
  }
  // 前景草叶/小花（像素点缀，随地面滚动）
  const sOff = worldBound ? 0 : ((localS * 140) % 48 + 48) % 48;
  for (let i = 0; i < 9; i++) {
    const x = Math.round(((i * 48 + 14 - sOff) % 432 + 432) % 432 - 24);
    if (x < 0 || x > PW - 2) continue;
    if (x >= pitL - 2 && x <= pitR + 2) continue;
    g.fillStyle = C.grassDark; g.fillRect(x, 179, 1, 3); g.fillStyle = C.grassHi; g.fillRect(x + 2, 178, 1, 4);
    if (i % 3 === 0) { g.fillStyle = i % 2 ? C.gold : C.white; g.fillRect(x + 5, 179, 2, 2); }
  }
}

function drawBrick(g, x, y) {
  g.fillStyle = C.black; g.fillRect(x, y, 16, 16);
  g.fillStyle = '#c05820'; g.fillRect(x + 1, y + 1, 14, 14);
  g.fillStyle = C.dirtLight; g.fillRect(x + 1, y + 1, 14, 2); g.fillRect(x + 1, y + 1, 2, 14);
  g.fillStyle = C.dirtDark;
  g.fillRect(x + 1, y + 7, 14, 1); g.fillRect(x + 1, y + 11, 14, 1);
  g.fillRect(x + 7, y + 1, 1, 6); g.fillRect(x + 12, y + 8, 1, 3); g.fillRect(x + 3, y + 12, 1, 3);
  g.fillStyle = C.goldLight; g.fillRect(x + 2, y + 2, 2, 1); g.fillRect(x + 9, y + 12, 2, 1);
}
function drawBonus(g, x, y, phase) {
  g.fillStyle = C.black; g.fillRect(x, y, 16, 16);
  g.fillStyle = C.gold; g.fillRect(x + 1, y + 1, 14, 14);
  g.fillStyle = C.goldShade; g.fillRect(x + 1, y + 11, 14, 4); g.fillRect(x + 11, y + 2, 4, 10);
  g.fillStyle = C.goldLight; g.fillRect(x + 2, y + 2, 3, 2); g.fillRect(x + 2, y + 5, 1, 2);
  // star / diamond sparkle icon
  const c = phase ? (Math.floor(phase) % 2) : 0;
  g.fillStyle = C.white;
  g.fillRect(x + 7, y + 3, 2, 2); g.fillRect(x + 5, y + 5, 6, 3); g.fillRect(x + 6, y + 8, 4, 2); g.fillRect(x + 7, y + 10, 2, 2);
  g.fillStyle = c ? C.red : C.billShade; g.fillRect(x + 7, y + 6, 2, 2);
}
function drawCoin(g, cx, cy, phase) {
  cx = Math.round(cx); cy = Math.round(cy);
  const seq = [6, 5, 4, 3, 2, 1, 2, 3, 4, 5];
  const w = seq[Math.floor(phase * 10) % 10];
  fillEllipsePx(g, cx, cy, w + 1, 7, C.black);
  fillEllipsePx(g, cx, cy, w, 6, C.goldShade);
  fillEllipsePx(g, cx - (w > 3 ? 1 : 0), cy - (w > 3 ? 1 : 0), Math.max(1, w - 1), 5, C.gold);
  if (w >= 4) {
    g.fillStyle = C.goldLight; g.fillRect(cx - 1, cy - 4, 1, 4);
    g.fillStyle = C.billShade; g.fillRect(cx - 1, cy, 2, 3); g.fillRect(cx - 2, cy - 1, 1, 2);
    g.fillStyle = C.goldLight; g.fillRect(cx + 1, cy - 4, 1, 1);
  }
}
function drawMid(g, localQ, coinCollected, localS, worldBound, billTip) {
  // 中景砖块/金币绑定世界坐标（卷轴模式下不再叠加缓冲内自滚），舞台 translate 负责 1.0× 滚动。
  const off = worldBound ? 0 : 12 * localS;
  const wrap = (x) => { let sx = x - off; sx = ((sx + 60) % (PW + 120) + (PW + 120)) % (PW + 120) - 60; return sx; };
  const items = [
    { x: 6, y: 66, n: 4, t: 'brick' }, { x: 358, y: 60, n: 3, t: 'brick' },
    { x: 56, y: 118, n: 2, t: 'brick' }, { x: 318, y: 124, n: 2, t: 'brick' },
    { x: 34, y: 140, n: 1, t: 'brick' }, { x: 366, y: 136, n: 1, t: 'brick' },
    { x: 150, y: 78, n: 1, t: 'brick' },
    { x: 124, y: 86, n: 1, t: 'bonus' }, { x: 346, y: 94, n: 1, t: 'bonus' },
  ];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    let sx = wrap(it.x);
    for (let b = 0; b < it.n; b++) {
      const bx = Math.round(sx + b * 16);
      if (bx < -16 || bx > PW) continue;
      if (it.t === 'brick') drawBrick(g, bx, it.y);
      else drawBonus(g, bx, it.y, localQ * 4 + i);
    }
  }
  // world coins
  const wexp = [22, 38, 54];
  for (const cx0 of wexp) {
    const sx = wrap(cx0);
    if (sx < -8 || sx > PW + 8) continue;
    drawCoin(g, sx, 51 + Math.round(Math.sin(localQ * 4 + cx0 * 0.2) * 1.2), localQ * 2.5 + cx0 * 0.03);
  }
  { const sx = wrap(346); if (sx > -8 && sx < PW + 8) drawCoin(g, sx, 40 + Math.round(Math.sin(localQ * 4 + 1.7) * 1.2), localQ * 2.5 + 0.4); }
  // special big coin：绑定当前 pose 喙尖的实时像素坐标（与 drawSprite 的 P 同一映射，含 offY）。
  // 圆币中心放在喙尖前方 5px（喙尖刚好咬住币的左侧），2.5 前始终可见、不被嘴挡没；最左约 x=85。
  if (!coinCollected && billTip) {
    const cx = Math.round(billTip[0]) + 5;
    const cy = Math.round(billTip[1]) - 1 + Math.round(Math.sin(localQ * 6) * 1.2);
    drawCoin(g, cx, cy, localQ * 3.1 + 0.2);
    // pull toward viewer glint
    g.fillStyle = C.white; g.fillRect(cx + 3, cy - 5, 1, 1); g.fillRect(cx - 3, cy - 2, 1, 1);
  }
}

// ---------------------------------------------------------------------------
// 像素鹈鹕 + 自行车（共享 pose）
// ---------------------------------------------------------------------------
function drawPixelLeg(g, leg, P, near) {
  const col = near ? C.leg : C.legShade;
  const hip = P(leg.hip.x, leg.hip.y), knee = P(leg.knee.x, leg.knee.y), foot = P(leg.foot.x, leg.foot.y);
  outlinedLine(g, hip, knee, col, near ? 3 : 2);
  outlinedLine(g, knee, foot, col, near ? 2 : 2);
  const web = leg.web.map(p => P(p[0], p[1]));
  fillPoly(g, web, col); strokePoly(g, web, C.black, 1);
  g.fillStyle = near ? C.billLight : C.billShade;
  g.fillRect(Math.round(knee[0]) - 1, Math.round(knee[1]) - 1, 2, 2);
}
function drawSprite(g, pose, offY, localQ) {
  const P = (x, y) => [x * K + 84, (y + offY) * K];
  const MAP = (pts) => pts.map(p => P(p[0], p[1]));
  const B = pose.bike, H = pose.head;

  // far wing
  let pts = MAP(smoothPts(pose.wings.far.outline, true, 0.5, 4));
  fillPoly(g, pts, C.pelShade); strokePoly(g, pts, C.black, 1);

  // far leg
  drawPixelLeg(g, pose.legs.far, P, false);

  // wheels
  for (const which of ['rear', 'front']) {
    const wh = pose.wheels[which], h = P(wh.hub.x, wh.hub.y);
    const hx = Math.round(h[0]), hy = Math.round(h[1]), R = Math.round(wh.r * K);
    pxCircle(g, hx, hy, R, C.black, 3, false);
    pxCircle(g, hx, hy, R - 3, C.rim, 1, false);
    for (const s of spokeSegments(pose, which, 14)) {
      const a = P(s.x1, s.y1), b = P(s.x2, s.y2);
      pxLine(g, a[0], a[1], b[0], b[1], C.spoke, 1);
    }
    // reflector
    const ra = wh.angle + 0.55;
    const rx = Math.round(h[0] + Math.cos(ra) * (wh.r - 24)), ry = Math.round(h[1] + Math.sin(ra) * (wh.r - 24));
    g.fillStyle = C.gold; g.fillRect(rx - 1, ry - 1, 3, 2);
    pxCircle(g, hx, hy, 4, C.black, 1, true);
    pxCircle(g, hx, hy, 2, C.gold, 1, false);
  }

  // frame tubes
  for (const tube of B.tubes) {
    if (tube.kind === 'crankFar' || tube.kind === 'crankNear') continue;
    const a = P(tube.a.x, tube.a.y), b = P(tube.b.x, tube.b.y);
    const t = Math.max(2, Math.round(tube.w * K));
    outlinedLine(g, a, b, tube.kind === 'chainstay' || tube.kind === 'seatstay' ? C.tealDark : C.teal, t);
  }
  // top tube highlight
  {
    const top = B.tubes.find(t => t.kind === 'toptube');
    if (top) { const a = P(top.a.x, top.a.y), b = P(top.b.x, top.b.y); pxLine(g, a[0], a[1] - 1, b[0], b[1] - 1, C.tealLight, 1); }
  }
  // fork
  {
    const fp = MAP(smoothPts(B.forkPts, false, 0.45, 4));
    polylinePx(g, fp, C.black, 5); polylinePx(g, fp, C.teal, 3);
    pxLine(g, fp[1][0], fp[1][1] - 1, fp[2][0], fp[2][1] - 1, C.tealLight, 1);
  }
  // handlebar + grips
  {
    const hb = MAP(smoothPts(B.handlebarPts, false, 0.6, 4));
    polylinePx(g, hb, C.black, 4); polylinePx(g, hb, C.teal, 2);
    const gn = P(B.gripNear.x, B.gripNear.y), gf = P(B.gripFar.x, B.gripFar.y);
    outlinedLine(g, hb[0], gn, C.gold, 2);
    outlinedLine(g, hb[hb.length - 1], gf, C.gold, 2);
  }
  // saddle
  {
    const sp = MAP(smoothPts(B.saddlePath, true, 0.5, 3));
    fillPoly(g, sp, C.red); strokePoly(g, sp, C.black, 1);
    g.fillStyle = C.billLight; g.fillRect(Math.round(P(430, 504)[0]), Math.round(P(430, 504)[1]), 5, 1);
  }
  // bell
  {
    const bp = P(B.bell.x, B.bell.y);
    pxCircle(g, Math.round(bp[0]), Math.round(bp[1]), 3, C.black, 1, true);
    pxCircle(g, Math.round(bp[0]), Math.round(bp[1]), 2, C.gold, 0, true);
    g.fillStyle = C.white; g.fillRect(Math.round(bp[0]) - 1, Math.round(bp[1]) - 1, 1, 1);
  }
  // chain
  {
    const drawChain = (a, b) => {
      const pa = P(a.x, a.y), pb = P(b.x, b.y), len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
      for (let s = 0; s < len; s += 3) {
        const u = s / len; const x = Math.round(lerp(pa[0], pb[0], u)), y = Math.round(lerp(pa[1], pb[1], u));
        g.fillStyle = (Math.floor(s / 3) + Math.floor(B.chain.phase)) % 2 ? C.rim : '#506080'; g.fillRect(x, y, 2, 1);
      }
    };
    drawChain(B.chain.topA, B.chain.topB); drawChain(B.chain.bottomA, B.chain.bottomB);
  }
  // chainring / cog / cranks / pedals
  {
    const bb = P(B.bb.x, B.bb.y), bbx = Math.round(bb[0]), bby = Math.round(bb[1]);
    pxCircle(g, bbx, bby, 6, C.black, 1, true);
    pxCircle(g, bbx, bby, 6, C.goldShade, 2, false);
    pxCircle(g, bbx, bby, 2, C.black, 1, true);
    for (let i = 0; i < 5; i++) {
      const a = pose.crankAngle + i * TAU / 5;
      pxLine(g, bbx + Math.cos(a) * 2, bby + Math.sin(a) * 2, bbx + Math.cos(a) * 5, bby + Math.sin(a) * 5, C.goldLight, 1);
    }
    const rear = P(B.rearHub.x, B.rearHub.y);
    pxCircle(g, Math.round(rear[0]), Math.round(rear[1]), 3, C.goldShade, 1, false);
    const pn = P(B.pedalNear.x, B.pedalNear.y), pf = P(B.pedalFar.x, B.pedalFar.y);
    outlinedLine(g, bb, pf, C.rim, 1);
    outlinedLine(g, bb, pn, C.rim, 2);
    for (const p of [pf, pn]) {
      const px = Math.round(p[0]), py = Math.round(p[1]);
      g.fillStyle = C.black; g.fillRect(px - 5, py - 2, 10, 4);
      g.fillStyle = C.gold; g.fillRect(px - 4, py - 1, 8, 2);
    }
  }

  // tail
  {
    const tp = MAP(smoothPts(pose.tail.outline, true, 0.55, 4));
    fillPolyShaded(g, tp, C.pelWhite, C.pelShade, (x, y) => y > P(0, 432)[1] + (x - P(330, 0)[0]) * 0.14);
    strokePoly(g, tp, C.black, 1);
    const base = P(pose.tail.base.x, pose.tail.base.y);
    for (const idx of [1, 4, 6, 9]) {
      const q = pose.tail.outline[idx]; const pp = P(q[0], q[1]);
      pxLine(g, base[0], base[1], pp[0], pp[1], C.pelDeep, 1);
    }
  }
  // body
  {
    const bp = MAP(smoothPts(pose.body.outline, true, 0.55, 4));
    const cy = P(0, 412)[1], cx = P(472, 0)[0];
    fillPolyShaded(g, bp, C.pelWhite, C.pelShade, (x, y) => y > cy + 8 + (x - cx) * 0.26 || (x < cx - 16 && y > cy + 2 + (x - cx) * 0.5));
    strokePoly(g, bp, C.black, 1);
    // feather marks
    for (let i = 0; i < 3; i++) {
      const c = P(478 - i * 24, 432 + i * 14);
      const rr = (15 - i * 2) * K * 2.2;
      for (let a = 0.2; a < 1.4; a += 0.22) pxLine(g, c[0] + Math.cos(a) * rr, c[1] + Math.sin(a) * rr * 0.8, c[0] + Math.cos(a + 0.19) * rr, c[1] + Math.sin(a + 0.19) * rr * 0.8, C.pelDeep, 1);
    }
  }
  // head silhouette (白)
  {
    const hp = MAP(smoothPts(H.silhouette, true, 0.5, 4));
    const cy = P(0, 300)[1];
    fillPolyShaded(g, hp, C.pelWhite, C.pelShade, (x, y) => y > cy + 6 + (x - P(650, 0)[0]) * 0.16);
    strokePoly(g, hp, C.black, 1);
  }
  // pouch
  {
    const pp = MAP(smoothPts(H.pouch, true, 0.5, 4));
    const low = P(0, 350)[1];
    fillPolyShaded(g, pp, C.pouch, C.pouchShade, (x, y) => y > low + 3 + (x - P(740, 0)[0]) * 0.12);
    strokePoly(g, pp, C.black, 1);
    for (let k = 0; k < 3; k++) {
      const a = P(H.pouch[1 + k][0], H.pouch[1 + k][1]), b = P(H.pouch[10 - k][0], H.pouch[10 - k][1]);
      const c = P((H.pouch[1 + k][0] + H.pouch[10 - k][0]) / 2, (H.pouch[1 + k][1] + H.pouch[10 - k][1]) / 2 + 16);
      polylinePx(g, quadPts(a, c, b, 4).map(p => [Math.round(p[0]), Math.round(p[1])]), C.pouchShade, 1);
    }
  }
  // lower + upper bill
  {
    const lb = MAP(H.lowerBill);
    fillPoly(g, lb, C.billShade); strokePoly(g, lb, C.black, 1);
    const ub = MAP(H.upperBill);
    fillPoly(g, ub, C.bill); strokePoly(g, ub, C.black, 1);
    // glossy highlights
    const h1 = P(H.billBase.x + 40, H.billBase.y - 5), h2 = P(H.billTip.x - 52, H.billTip.y - 8);
    pxLine(g, h1[0], h1[1], h2[0], h2[1], C.billLight, 1);
    const tipp = P(H.billTip.x - 6, H.billTip.y - 2); g.fillStyle = C.red; g.fillRect(Math.round(tipp[0]), Math.round(tipp[1]), 2, 2);
    const n = P(H.billBase.x + 28, H.billBase.y - 9); g.fillStyle = C.black; g.fillRect(Math.round(n[0]), Math.round(n[1]), 2, 1);
  }
  // crown + eye
  {
    const cr = P(H.crown.x, H.crown.y);
    fillEllipsePx(g, cr[0], cr[1], 4, 2, C.billLight);
    const e = P(H.eye.x, H.eye.y), ex = Math.round(e[0]), ey = Math.round(e[1]);
    pxCircle(g, ex, ey, 3, C.black, 1, true);
    pxCircle(g, ex, ey, 2, C.white, 0, true);
    g.fillRect(ex, ey - 1, 2, 2); g.fillStyle = C.white; g.fillRect(ex - 1, ey - 1, 1, 1);
    pxLine(g, ex - 4, ey - 5, ex + 3, ey - 5, C.pelDeep, 1);
  }
  // near leg
  drawPixelLeg(g, pose.legs.near, P, true);
  // thigh fluff
  {
    const hip = P(pose.legs.near.hip.x, pose.legs.near.hip.y);
    fillEllipsePx(g, hip[0], hip[1] - 1, 6, 5, C.pelWhite);
    fillEllipsePx(g, hip[0] - 1, hip[1] + 1, 4, 3, C.pelShade);
    pxLine(g, hip[0] - 5, hip[1] - 5, hip[0] + 4, hip[1] - 4, C.black, 1);
  }
  // near wing feathers
  {
    const wn = pose.wings.near;
    for (const f of wn.feathers) {
      const pf = [];
      quadPts(f.root, f.ctrlTop, f.tip, 5).forEach(p => pf.push(P(p[0], p[1])));
      quadPts(f.tip, f.ctrlBottom, f.root, 5).forEach((p, i) => { if (i > 0 && i < 5) pf.push(P(p[0], p[1])); });
      fillPoly(g, pf, C.pelShade); strokePoly(g, pf, C.black, 1);
      const fmid = P((f.ctrlTop[0] + f.ctrlBottom[0]) / 2, (f.ctrlTop[1] + f.ctrlBottom[1]) / 2);
      const ta = P(f.tip[0], f.tip[1]);
      pxLine(g, (fmid[0] + ta[0]) / 2, (fmid[1] + ta[1]) / 2, ta[0], ta[1], C.pelWhite, 1);
    }
    const wp = MAP(smoothPts(wn.outline, true, 0.5, 4));
    fillPoly(g, wp, C.pelWhite); strokePoly(g, wp, C.black, 1);
    // covert strokes
    const el = P(wn.elbow.x, wn.elbow.y), wr = P(wn.wrist.x, wn.wrist.y);
    for (let i = 0; i < 3; i++) {
      pxLine(g, el[0] + 2 + i * 3, el[1] + 2 + i * 2, wr[0] - 4 + i * 2, wr[1] - 5 + i * 1, C.pelShade, 1);
    }
    pxLine(g, el[0] - 6, el[1] - 4, wr[0] - 8, wr[1] - 4, C.pelDeep, 1);
  }
}

// ---------------------------------------------------------------------------
// HUD / 标题卡
// ---------------------------------------------------------------------------
function drawHud(g, localQ, collected) {
  const score = collected ? '002150' : '001950';
  const coins = collected ? '04' : '03';
  const time = String(285 - Math.floor(localQ * 2)).padStart(3, '0');
  const x0 = 212;
  // line 1
  let x = x0, y = 4;
  pxText(g, 'SCORE', x, y, 1, C.gold, C.black); x += tw('SCORE', 1) + 4;
  pxText(g, score, x, y, 1, C.white, C.black); x += tw(score, 1) + 9;
  pxText(g, 'COINS', x, y, 1, C.gold, C.black); x += tw('COINS', 1) + 3;
  // coin icon
  fillEllipsePx(g, x + 3, y + 3, 3, 4, C.black); fillEllipsePx(g, x + 3, y + 3, 2, 3, C.gold); g.fillStyle = C.goldLight; g.fillRect(x + 2, y + 1, 1, 2);
  x += 8;
  pxText(g, 'X' + coins, x, y, 1, C.white, C.black);
  // line 2
  x = x0; y = 13;
  pxText(g, 'HI', x, y, 1, C.gold, C.black); x += tw('HI', 1) + 3;
  pxText(g, '017842', x, y, 1, C.white, C.black); x += tw('017842', 1) + 8;
  pxText(g, 'WORLD', x, y, 1, C.gold, C.black); x += tw('WORLD', 1) + 3;
  pxText(g, '4-2', x, y, 1, C.white, C.black); x += tw('4-2', 1) + 8;
  pxText(g, 'TIME', x, y, 1, C.gold, C.black); x += tw('TIME', 1) + 3;
  pxText(g, time, x, y, 1, C.white, C.black);
  // small decorative pixel flags? keep HUD clean
}

function pixelCutPath(ctx, x, y, w, h, c) {
  ctx.beginPath();
  ctx.moveTo(x + c, y); ctx.lineTo(x + w - c, y); ctx.lineTo(x + w - c, y + 4); ctx.lineTo(x + w - 4, y + 4);
  ctx.lineTo(x + w - 4, y + c); ctx.lineTo(x + w, y + c); ctx.lineTo(x + w, y + h - c); ctx.lineTo(x + w - 4, y + h - c);
  ctx.lineTo(x + w - 4, y + h - 4); ctx.lineTo(x + w - c, y + h - 4); ctx.lineTo(x + w - c, y + h); ctx.lineTo(x + c, y + h);
  ctx.lineTo(x + c, y + h - 4); ctx.lineTo(x + 4, y + h - 4); ctx.lineTo(x + 4, y + h - c); ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c); ctx.lineTo(x + 4, y + c); ctx.lineTo(x + 4, y + 4); ctx.lineTo(x + c, y + 4); ctx.closePath();
}
function drawTitlePlate(ctx, env) {
  const x = 14, y = 10, w = 524, h = 112;
  ctx.save();
  ctx.fillStyle = '#040a1c'; pixelCutPath(ctx, x + 6, y + 6, w, h, 12); ctx.fill();
  const lg = ctx.createLinearGradient(0, y, 0, y + h);
  lg.addColorStop(0, '#18286a'); lg.addColorStop(0.55, '#111c50'); lg.addColorStop(1, '#0a1238');
  ctx.fillStyle = lg; pixelCutPath(ctx, x, y, w, h, 12); ctx.fill();
  ctx.save(); pixelCutPath(ctx, x, y, w, h, 12); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  for (let yy = y + 2; yy < y + h; yy += 4) ctx.fillRect(x, yy, w, 1.3);
  ctx.restore();
  ctx.strokeStyle = '#0b102a'; ctx.lineWidth = 8; pixelCutPath(ctx, x, y, w, h, 12); ctx.stroke();
  ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 3.5; pixelCutPath(ctx, x + 3, y + 3, w - 6, h - 6, 11); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.2; pixelCutPath(ctx, x + 8, y + 8, w - 16, h - 16, 9); ctx.stroke();
  // pixel stars decoration
  ctx.fillStyle = '#ffd84a';
  const r = 5;
  ctx.fillRect(508 - r, 24, 10, 10); ctx.fillStyle = '#ff9b20'; ctx.fillRect(508 - 2, 24 + 7, 4, 3);
  ctx.fillStyle = '#8ff0ff'; ctx.fillRect(490, 29, 4, 4);
  // Chinese title
  drawText(ctx, '8-bit 复古像素游戏', 40, 64, { size: 44, weight: '700', family: 'hei', color: '#0a1238', letterSpacing: 1.6 });
  drawText(ctx, '8-bit 复古像素游戏', 37, 61, { size: 44, weight: '700', family: 'hei', color: '#ffffff', letterSpacing: 1.6 });
  drawText(ctx, '8-BIT RETRO PIXEL GAME', 37, 92, { size: 19, weight: '700', family: 'mono', color: '#ffd84a', letterSpacing: 2 });
  drawText(ctx, '1980 年代', 516, 92, { size: 21, weight: '700', family: 'hei', color: '#8ff0ff', align: 'right', letterSpacing: 1 });
  // little pixel coin icon on title top-right
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 主渲染
// ---------------------------------------------------------------------------
function render(ctx, t, env) {
  const start = env.seg.start;
  const local = t - start;
  const tq = quantizeTime(t, 10);
  const localQ = tq - start;
  const jumpCue = CUES.pixelJump - start;    // 2.0
  const coinCue = CUES.pixelCoin - start;    // 2.5
  const oneUpCue = CUES.pixelOneUp - start;  // 3.0
  const landAt = jumpCue + 1.15;

  const collected = localQ >= coinCue;
  const pose = computePose(tq);

  // 跳跃弧线与落地回弹（在本地 2.0–3.15 发生，before 4.4 完全恢复）
  let offY = 0;
  if (localQ >= jumpCue && localQ < landAt) {
    const u = (localQ - jumpCue) / 1.15;
    offY = -116 * 4 * u * (1 - u);
  } else if (localQ >= landAt) {
    const d = localQ - landAt;
    offY = 5.5 * Math.exp(-d * 15) * Math.sin(d * 34);
  }

  // 低分辨率帧缓冲
  const buf = kit.getCached('s17_lowbuf', PW, PH, () => {});
  const g = buf.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, PW, PH);

  // 卷轴模式 & pose 实时像素映射。
  // env.scrollDx = 舞台已施加的 translate(dx)；pose 的全部点已被 setPoseShiftX(-dx) 反向平移，
  // 因此 P(pose.x, pose.y) 永远是“此刻鹈鹕/单车所在”的 384×216 缓冲像素坐标。
  const inScroll = Number.isFinite(env.scrollDx);
  const scrollDx = inScroll ? env.scrollDx : 0;
  const farOff = (f) => Math.round(-scrollDx * K * (1 - f)); // 远景偏移：等效屏幕速度 f × SCROLL_SPEED
  // 与 drawSprite 内部 P 完全一致：y 额外加 offY（跳跃弧线只加在主体与随身特效上）。
  const P = (x, y) => [x * K + 84, (y + offY) * K];
  // 贴地元素（阴影/尘土/速度线）不随 offY 起跳：x 映射相同，y 取地面。
  const Pground = (x, y) => [x * K + 84, y * K];
  const anchorPx = Pground(pose.anchor.x, pose.anchor.y);
  const billTipPx = P(pose.head.billTip.x, pose.head.billTip.y);
  const crownPx = P(pose.head.crown.x, pose.head.crown.y);

  // 1 天空 + 云 + 远山（远景慢速视差：0.40 / 0.43 / 0.44 / 0.46 × SCROLL_SPEED，含两侧出血/周期环绕）
  const sky = kit.getCached('s17_sky_w896', SKY_W, PH, drawSkyCache);
  g.drawImage(sky, SKY_LEFT + farOff(FAR_SKY_F), 0);
  drawClouds(g, localQ, farOff(FAR_CLOUD_F), inScroll);
  drawMountains(g, farOff(FAR_MOUNT_FAR_F), farOff(FAR_MOUNT_NEAR_F));

  // 2 中景：悬浮砖块与金币（世界坐标 1.0×）
  drawMid(g, localQ, collected, local, inScroll, billTipPx);

  // 3 地面与深坑（地面纹理世界坐标 1.0×；坑锚定 pose 的地面锚点实时像素）
  drawGround(g, local, inScroll, anchorPx[0]);

  // 4 跳跃阴影（车底地面锚点实时像素；贴地，不含 offY）
  {
    const heightPx = Math.abs(offY) * K;
    if (heightPx > 1) {
      const sw = Math.max(9, 26 - Math.round(heightPx * 0.9));
      const sx = Math.round(anchorPx[0]), sy = Math.round(anchorPx[1]) + 1;
      g.fillStyle = 'rgba(8,16,24,0.32)';
      for (let i = -sw; i <= sw; i++) {
        const px = sx + i;
        if (px < 0 || px >= PW) continue;
        const yy = sy + Math.round((1 - (i * i) / (sw * sw)) * 1.4);
        g.fillRect(px, yy, 1, 2);
      }
    }
  }

  // 5 像素鹈鹕 + 单车
  drawSprite(g, pose, offY, localQ);

  // 6 速度线 / 尘土 / 金币闪光（全部相对当前 pose 的实时像素；贴地项用 Pground）
  {
    const ax = Math.round(anchorPx[0]), ay = Math.round(anchorPx[1]);
    if (!(localQ >= jumpCue && localQ < landAt)) {
      for (let i = 0; i < 3; i++) {
        const yy = ay - 77 + i * 9 + Math.floor(hash01(Math.floor(localQ * 10), i, 4) * 3);
        const xx = ax - 60 - Math.round(((localQ * 150 + i * 17) % 30));
        const w = 8 - i * 2;
        if (xx < 0 || xx + w > PW) continue; // 贴边时整条省略，避免半截速度线被缓冲边界切开
        g.fillStyle = i === 1 ? C.white : C.tealLight;
        g.fillRect(xx, yy, w, 1);
      }
    }
    // takeoff dust（后轮后方 52px，贴地）
    const dTake = localQ - jumpCue;
    if (dTake >= 0 && dTake < 0.3) {
      const step = Math.floor(dTake * 10);
      for (let i = 0; i < 4; i++) {
        const dx = ax - 52 - step * 3 - i * 5, dy = ay - 2 - (i % 2) * 3 - step;
        if (dx + 3 < 0 || dx > PW) continue;
        g.fillStyle = i % 2 ? C.white : C.cloudShade; g.fillRect(Math.round(dx), dy, 3 - (i % 2), 2);
      }
    }
    // landing dust（车底地面锚点，贴地）
    const dLand = localQ - landAt;
    if (dLand >= 0 && dLand < 0.3) {
      const step = Math.floor(dLand * 10);
      for (let i = 0; i < 6; i++) {
        const dir = i < 3 ? -1 : 1;
        const dx = ax + dir * (8 + step * 5 + (i % 3) * 4), dy = ay - 1 - step * 2 - (i % 3);
        if (dx + 2 < 0 || dx > PW) continue;
        g.fillStyle = i % 2 ? C.white : C.cloudShade; g.fillRect(Math.round(dx), dy, 2, 2);
      }
    }
    // coin sparkle + +200：以当前帧喙尖（即大金币中心）的实时像素为基准
    const dCoin = localQ - coinCue;
    if (dCoin >= 0 && dCoin < 0.45) {
      const u = dCoin / 0.45;
      const fx = Math.round(billTipPx[0]) + 5;
      const fy = Math.round(billTipPx[1]) - 1 + Math.round(Math.sin(localQ * 6) * 1.2);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU + 0.3, r1 = 7 + u * 17;
        g.fillStyle = i % 2 ? C.goldLight : C.white;
        g.fillRect(Math.round(fx + Math.cos(a) * r1), Math.round(fy + Math.sin(a) * r1 * 0.85), 2, 2);
      }
      if (dCoin < 0.32) {
        const tx = Math.max(2, Math.min(PW - tw('+200', 1) - 2, fx + 8));
        const ty = Math.max(22, Math.min(PH - 9, Math.round(fy - 11 - u * 12)));
        pxText(g, '+200', tx, ty, 1, C.goldLight, C.black);
      }
    }
  }

  // 7 1UP 弹出（强拍；绑定当前 pose 的 crown 实时像素，整段文字夹在缓冲内）
  {
    const dt = localQ - oneUpCue;
    if (dt >= 0 && dt < 0.95) {
      if (!(dt > 0.58 && Math.floor(dt * 10) % 2 === 0)) {
        const cx = Math.round(crownPx[0]);
        const yy = Math.max(24, Math.min(52, Math.round(crownPx[1]) - 24));
        const tx = Math.max(2, Math.min(PW - tw('1UP', 2) - 2, cx - 17));
        // 背后的爆发小星
        for (let i = 0; i < 4; i++) {
          const a = i * 1.57 + 0.5; const qx = Math.round(tx + Math.cos(a) * 25), qy = Math.round(yy + 6 + Math.sin(a) * 14);
          g.fillStyle = i % 2 ? C.gold : C.white; g.fillRect(qx, qy, 2, 2);
        }
        // 1UP: shadow + outline + fill
        pxText(g, '1UP', tx + 1, yy + 1, 2, C.billShade, C.black);
        pxText(g, '1UP', tx, yy, 2, C.goldLight, C.black);
        pxTextRaw(g, '1UP', tx, yy, 1, C.white); // center highlight? keep small
      }
    }
  }

  // 8 HUD
  drawHud(g, localQ, collected);

  // 放大到主逻辑视口（最近邻）
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(buf, LEFT, 0, VIEW_W, 1000);
  ctx.restore();

  // 9 标题卡（逻辑分辨率的街机铭牌）
  drawTitlePlate(ctx, env.clone || env);
}

export default { id: 's17_pixel', render };
