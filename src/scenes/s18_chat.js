/**
 * s18 早期聊天窗口 — 2000 年代千禧灰蓝桌面与虚构即时通讯软件“嘀嘀聊天 2003”。
 * 桌面壁纸/图标/任务栏 + 联系人栏/白底消息区/输入框；聊天气泡里嵌一张 256 色有序抖动的
 * 复古 GIF 动图（鹈鹕骑车位于标准 pose 位置，10fps 量化）；3.0s 强拍触发确定性窗口抖动。
 */
import * as kit from '../kit/index.js';
import { computePose, spokeSegments } from '../rig/index.js';
import { CUES, quantizeTime } from '../beat/timeline.js';

const { TAU, clamp, lerp, smoothstep, seededRandom, hash01, drawText, fillRoundRect, roundRectPath, withAlpha } = kit;

const LEFT = -388.889, RIGHT = 1388.889, VIEW_W = 1777.778;
const WIN = { x: 10, y: 6, w: 1290, h: 962 };
const GIF = { x: 240, y: 116, w: 756, h: 768, sw: 378, sh: 384 };
const GROUND_Y = 842;
const BAYER4 = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

// ---------------------------------------------------------------------------
// 256 色有限调色板 + 有序抖动量化
// ---------------------------------------------------------------------------
const WEB_SAFE = [0, 51, 102, 153, 204, 255];
const EXTRA_HEX = [
  '#2a6fc4', '#3589d8', '#4aa6e6', '#6dc3ef', '#9adcf4', '#c9f0f8', '#fff2c8', '#ffe19a', '#ffd070', '#ffb455', '#ff9850', '#ff8078', '#ff9bb0', '#ffc3d2',
  '#16224a', '#22336a', '#31508e', '#2b6fb2', '#4a9ee0', '#7ad0f2', '#b3ecfb', '#e9fbff', '#ffffff', '#a7c9e8', '#7ba8d1', '#5276b0', '#27436d', '#ffe98a', '#ffd23f', '#ffb02e', '#ff8a3d', '#e3542e', '#c93430', '#ff7aa8', '#ffb3c9', '#ffd6cc', '#b58de0', '#8c63c4', '#4b3b8f', '#70d69e',
];
function hexRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
let _pal = null, _lut = null, _palBytes = null;
function initPalette() {
  if (_pal) return;
  _pal = [];
  for (const r of WEB_SAFE) for (const g of WEB_SAFE) for (const b of WEB_SAFE) _pal.push([r, g, b]);
  for (const h of EXTRA_HEX) _pal.push(hexRgb(h));
  _palBytes = new Uint8Array(_pal.length * 3);
  for (let i = 0; i < _pal.length; i++) { _palBytes[i * 3] = _pal[i][0]; _palBytes[i * 3 + 1] = _pal[i][1]; _palBytes[i * 3 + 2] = _pal[i][2]; }
  _lut = new Uint8Array(32768);
  for (let k = 0; k < 32768; k++) {
    const r = ((k >> 10) & 31) * 8 + 4, g = ((k >> 5) & 31) * 8 + 4, b = (k & 31) * 8 + 4;
    let best = 0, bd = 1e9;
    for (let i = 0; i < _pal.length; i++) {
      const p = _pal[i];
      const d = (p[0] - r) * (p[0] - r) * 0.30 + (p[1] - g) * (p[1] - g) * 0.59 + (p[2] - b) * (p[2] - b) * 0.11;
      if (d < bd) { bd = d; best = i; }
    }
    _lut[k] = best;
  }
}
function quantizeGif(g, w, h) {
  initPalette();
  const img = g.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const k = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
    const p = _lut[k] * 3;
    d[i] = _palBytes[p]; d[i + 1] = _palBytes[p + 1]; d[i + 2] = _palBytes[p + 2]; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

// ---------------------------------------------------------------------------
// 小工具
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
function pathOf(pts, closed, smooth = true, tension = 0.5) {
  const p = smooth ? smoothPts(pts, closed, tension, 4) : pts;
  const path = new Path2D();
  if (!p.length) return path;
  path.moveTo(p[0][0], p[0][1]);
  for (let i = 1; i < p.length; i++) path.lineTo(p[i][0], p[i][1]);
  if (closed) path.closePath();
  return path;
}
function ellipsePath(cx, cy, rx, ry, rot = 0) {
  const p = new Path2D();
  p.ellipse(cx, cy, rx, ry, rot, 0, TAU);
  return p;
}

// ---------------------------------------------------------------------------
// 桌面壁纸、图标、任务栏（静态缓存）
// ---------------------------------------------------------------------------
function drawDesktopIcon(g, x, y, kind, label) {
  // soft shadow
  g.save();
  g.fillStyle = 'rgba(8,18,34,0.28)'; roundRectPath(g, x + 4, y + 4, 54, 50, 7); g.fill();
  drawIconArt(g, x, y, kind);
  drawText(g, label, x + 27, y + 68, { size: 12.5, family: 'hei', color: '#ffffff', align: 'center', shadowColor: 'rgba(8,20,40,0.85)', shadowBlur: 0, shadowOffsetX: 1.5, shadowOffsetY: 1.5 });
  g.restore();
}
function drawIconArt(g, x, y, kind) {
  if (kind === 'paint') {
    fillRoundRect(g, x, y, 54, 50, 8, '#f6f2e4'); g.strokeStyle = '#8d9bb5'; g.lineWidth = 2; g.stroke();
    const cols = ['#ff6b5e', '#ffd23f', '#70d69e', '#4a9ee0', '#b58de0'];
    for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(x + 12 + i * 8, y + 18 + (i % 2) * 8, 5.2, 0, TAU); g.fillStyle = cols[i]; g.fill(); g.strokeStyle = '#5d6d86'; g.lineWidth = 1.2; g.stroke(); }
    g.strokeStyle = '#7a5a3a'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 34, y + 38); g.lineTo(x + 45, y + 16); g.stroke();
    g.fillStyle = '#ff6b5e'; g.beginPath(); g.moveTo(x + 45, y + 16); g.lineTo(x + 49, y + 9); g.lineTo(x + 50, y + 18); g.closePath(); g.fill();
  } else if (kind === 'photo') {
    fillRoundRect(g, x, y + 2, 54, 46, 4, '#ffffff'); g.strokeStyle = '#7f8faa'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#7ad0f2'; g.fillRect(x + 5, y + 8, 44, 26);
    g.fillStyle = '#ffe98a'; g.beginPath(); g.arc(x + 38, y + 16, 5, 0, TAU); g.fill();
    g.fillStyle = '#4b3b8f'; g.beginPath(); g.moveTo(x + 5, y + 34); g.lineTo(x + 20, y + 16); g.lineTo(x + 30, y + 28); g.lineTo(x + 38, y + 20); g.lineTo(x + 49, y + 34); g.closePath(); g.fill();
    g.fillStyle = '#70d69e'; g.beginPath(); g.moveTo(x + 5, y + 34); g.lineTo(x + 24, y + 26); g.lineTo(x + 49, y + 34); g.closePath(); g.fill();
  } else if (kind === 'gif') {
    g.fillStyle = '#ffffff'; roundRectPath(g, x + 8, y, 38, 48, 3); g.fill(); g.strokeStyle = '#8795ae'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#b7cde6'; g.beginPath(); g.moveTo(x + 34, y); g.lineTo(x + 46, y + 12); g.lineTo(x + 34, y + 12); g.closePath(); g.fill();
    fillRoundRect(g, x + 12, y + 16, 30, 16, 2, '#e83030'); drawText(g, 'GIF', x + 27, y + 28, { size: 11, family: 'mono', weight: '700', color: '#ffffff', align: 'center' });
    g.fillStyle = '#2b6fb2'; g.fillRect(x + 13, y + 36, 28, 2); g.fillStyle = '#7ba8d1'; g.fillRect(x + 13, y + 40, 20, 2);
  } else if (kind === 'modem') {
    fillRoundRect(g, x + 2, y + 14, 50, 30, 5, '#cfd8e4'); g.strokeStyle = '#6f7f98'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#aab7c9'; g.fillRect(x + 4, y + 14, 46, 5);
    g.fillStyle = '#70d69e'; g.fillRect(x + 9, y + 28, 4, 4); g.fillStyle = '#ffd23f'; g.fillRect(x + 16, y + 28, 4, 4); g.fillStyle = '#e83030'; g.fillRect(x + 23, y + 28, 4, 4);
    g.fillStyle = '#5d6d86'; g.fillRect(x + 31, y + 26, 16, 8);
    g.strokeStyle = '#41516a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 8, y + 44); g.quadraticCurveTo(x + 10, y + 49, x + 26, y + 49); g.stroke();
  } else {
    g.fillStyle = '#c9d4e2'; g.beginPath(); g.moveTo(x + 11, y + 12); g.lineTo(x + 43, y + 12); g.lineTo(x + 38, y + 50); g.lineTo(x + 16, y + 50); g.closePath(); g.fill();
    g.strokeStyle = '#687892'; g.lineWidth = 2.5; g.stroke();
    g.fillStyle = '#90a1b8'; g.fillRect(x + 8, y + 8, 38, 6);
    g.strokeStyle = '#7d8da4'; g.lineWidth = 2.5; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x + 19 + i * 6, y + 24); g.lineTo(x + 20 + i * 6, y + 42); g.stroke(); }
  }
}
function drawDesktopCache(g) {
  g.save(); g.translate(-LEFT, 0);
  // 灰蓝渐变壁纸
  const bg = g.createLinearGradient(0, 0, 0, 1000);
  bg.addColorStop(0, '#7b96b2'); bg.addColorStop(0.45, '#587796'); bg.addColorStop(1, '#294a64');
  g.fillStyle = bg; g.fillRect(LEFT, 0, VIEW_W, 1000);
  // 斜角宽条带来回折射
  g.save();
  for (let k = -13; k < 26; k++) {
    const x0 = LEFT + k * 170;
    const a = [[x0, 1000], [x0 + 62, 1000], [x0 + 62 + 560, 0], [x0 + 560, 0]];
    g.beginPath(); g.moveTo(a[0][0], a[0][1]); for (let i = 1; i < 4; i++) g.lineTo(a[i][0], a[i][1]); g.closePath();
    const gr = g.createLinearGradient(x0, 0, x0 + 90, 0);
    gr.addColorStop(0, 'rgba(255,255,255,0.16)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.03)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)');
    g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.2)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x0 + 62 + 560, 0); g.lineTo(x0 + 62, 1000); g.stroke();
    g.strokeStyle = 'rgba(8,22,42,0.22)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x0 + 560, 0); g.lineTo(x0, 1000); g.stroke();
  }
  g.restore();
  // 左上柔光
  const hl = g.createRadialGradient(-80, 160, 30, -80, 160, 760);
  hl.addColorStop(0, 'rgba(220,240,255,0.30)'); hl.addColorStop(1, 'rgba(220,240,255,0)');
  g.fillStyle = hl; g.fillRect(LEFT, 0, VIEW_W, 1000);
  // 细小重复网点
  g.fillStyle = 'rgba(10,30,50,0.10)';
  for (let y = 0; y < 1000; y += 6) for (let x = LEFT + ((y / 6) % 2) * 3; x < RIGHT; x += 6) g.fillRect(x, y, 1, 1);
  // 桌面水印
  g.save(); g.translate(-320, 820); g.rotate(-0.12); drawText(g, '千禧冲浪 · 2003', 0, 0, { size: 36, weight: '700', family: 'hei', color: 'rgba(255,255,255,0.13)', letterSpacing: 4 }); g.restore();

  // 桌面图标（两列）
  const icons = [
    ['paint', -356, 54, '画图板'], ['photo', -198, 54, '千禧相册'],
    ['gif', -356, 178, '鹈鹕测试.gif'], ['modem', -198, 178, '调制解调器'],
    ['bin', -356, 302, '回收站'], ['gif', -198, 302, '鹈鹕.gif 副本'],
  ];
  for (const it of icons) drawDesktopIcon(g, it[1], it[2], it[0], it[3]);

  // 任务栏
  const ty = 972, th = 28;
  const tg = g.createLinearGradient(0, ty, 0, 1000);
  tg.addColorStop(0, '#eef1f7'); tg.addColorStop(0.08, '#d4dae6'); tg.addColorStop(1, '#b8c2d2');
  g.fillStyle = tg; g.fillRect(LEFT, ty, VIEW_W, th + 1);
  g.fillStyle = '#ffffff'; g.fillRect(LEFT, ty, VIEW_W, 1.4);
  g.fillStyle = '#7c8aa0'; g.fillRect(LEFT, ty + 1.4, VIEW_W, 1);
  // 冲浪按钮
  fillRoundRect(g, 6, 976, 102, 22, 4, '#4a9ee0'); g.strokeStyle = '#1c5a96'; g.lineWidth = 1.5; g.stroke();
  fillRoundRect(g, 8, 977, 98, 9, 3, 'rgba(255,255,255,0.35)');
  drawText(g, '冲浪', 58, 992, { size: 14, weight: '700', family: 'hei', color: '#ffffff', align: 'center', shadowColor: 'rgba(10,40,80,0.6)', shadowBlur: 0, shadowOffsetX: 1, shadowOffsetY: 1 });
  g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(22, 987, 5.5, 0, TAU); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(22, 987, 2, 0, TAU); g.fill();
  // 任务按钮
  fillRoundRect(g, 116, 976, 212, 22, 3, '#f8fbff'); g.strokeStyle = '#7d8ba1'; g.lineWidth = 1; g.stroke();
  fillRoundRect(g, 117, 977, 210, 8, 2, 'rgba(255,255,255,0.8)');
  drawText(g, '嘀嘀聊天 2003 — 鹈鹕观察员', 130, 992, { size: 12.5, family: 'hei', color: '#1c2c48', weight: '600' });
  fillRoundRect(g, 334, 976, 152, 22, 3, '#c8d2e0'); g.strokeStyle = '#7d8ba1'; g.lineWidth = 1; g.stroke();
  drawText(g, '画图板 - 鹈鹕.gif', 346, 992, { size: 12.5, family: 'hei', color: '#33445e' });
  // 托盘
  g.fillStyle = '#a8b5c6'; g.fillRect(1178, ty + 3, 1.5, 21);
  // 小喇叭
  g.fillStyle = '#41536c'; g.beginPath(); g.moveTo(1192, 984); g.lineTo(1197, 984); g.lineTo(1203, 979); g.lineTo(1203, 995); g.lineTo(1197, 990); g.lineTo(1192, 990); g.closePath(); g.fill();
  g.strokeStyle = '#41536c'; g.lineWidth = 1.6; g.beginPath(); g.arc(1204, 987, 5, -0.8, 0.8); g.stroke(); g.beginPath(); g.arc(1207, 987, 8, -0.8, 0.8); g.stroke();
  // 小电脑灯
  g.fillStyle = '#70d69e'; g.fillRect(1222, 983, 5, 5); g.fillStyle = '#9fb3c9'; g.fillRect(1229, 983, 5, 5);
  drawText(g, '13:52', 1380, 993, { size: 14, weight: '700', family: 'mono', color: '#1e2c44', align: 'right' });
  g.restore();
}

// ---------------------------------------------------------------------------
// 小头像 / 联系人们
// ---------------------------------------------------------------------------
function drawAvatar(g, x, y, s, style, selected) {
  const cols = ['#4a9ee0', '#ffa94a', '#9b7fe0', '#4cc89a', '#f47f9e', '#8ea4bd', '#4a9ee0'];
  const c = cols[style % cols.length];
  const lg = g.createLinearGradient(x, y, x + s, y + s);
  lg.addColorStop(0, '#ffffff'); lg.addColorStop(0.18, c); lg.addColorStop(1, '#203a60');
  fillRoundRect(g, x, y, s, s, Math.max(3, s * 0.16), '#ffffff');
  fillRoundRect(g, x + 2, y + 2, s - 4, s - 4, Math.max(2, s * 0.13), lg);
  const cx = x + s / 2, cy = y + s * 0.54, r = s * 0.25;
  g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fillStyle = '#fff2d8'; g.fill();
  g.strokeStyle = 'rgba(24,40,70,0.5)'; g.lineWidth = Math.max(1, s * 0.035); g.stroke();
  g.fillStyle = '#213252'; g.fillRect(cx - r * 0.52, cy - r * 0.15, Math.max(1.2, s * 0.055), Math.max(1.2, s * 0.055)); g.fillRect(cx + r * 0.3, cy - r * 0.15, Math.max(1.2, s * 0.055), Math.max(1.2, s * 0.055));
  g.strokeStyle = '#213252'; g.lineWidth = Math.max(1, s * 0.035); g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy + r * 0.1, r * 0.42, 0.25, Math.PI - 0.25); g.stroke();
  // 不同的小配饰
  if (style % 6 === 0) { g.fillStyle = '#ffb02e'; g.beginPath(); g.moveTo(cx + r * 0.65, cy); g.lineTo(cx + r * 1.3, cy + r * 0.12); g.lineTo(cx + r * 0.62, cy + r * 0.3); g.closePath(); g.fill(); }
  else if (style % 6 === 1) { g.fillStyle = '#ffe98a'; g.beginPath(); g.arc(cx, y + s * 0.2, s * 0.11, 0, TAU); g.fill(); }
  else if (style % 6 === 2) { g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(x + s * 0.77, y + s * 0.22, s * 0.075, 0, TAU); g.fill(); }
  else if (style % 6 === 3) { g.fillStyle = '#e9fbff'; g.fillRect(x + s * 0.16, y + s * 0.14, s * 0.3, s * 0.06); }
  else if (style % 6 === 4) { g.fillStyle = '#ffd6cc'; g.beginPath(); g.arc(x + s * 0.7, y + s * 0.3, s * 0.08, 0, TAU); g.fill(); }
  g.strokeStyle = selected ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.6)'; g.lineWidth = 1.2; roundRectPath(g, x + 1, y + 1, s - 2, s - 2, Math.max(2, s * 0.14)); g.stroke();
}

function drawWindowCache(g) {
  g.save(); g.translate(-LEFT, 0);
  const X = WIN.x, Y = WIN.y, W = WIN.w, H = WIN.h;
  // ---- window shadow ----
  g.save(); g.shadowColor = 'rgba(2,10,24,0.55)'; g.shadowBlur = 26; g.shadowOffsetX = 7; g.shadowOffsetY = 9;
  fillRoundRect(g, X, Y, W, H, 10, '#c9d3e2'); g.restore();
  // ---- window base & bevel ----
  fillRoundRect(g, X, Y, W, H, 9, '#d6dce8');
  g.strokeStyle = '#23334f'; g.lineWidth = 2.4; roundRectPath(g, X, Y, W, H, 9); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X + 9, Y + 2.2); g.lineTo(X + W - 9, Y + 2.2); g.stroke();
  g.strokeStyle = 'rgba(40,60,88,0.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(X + 2.5, Y + H - 9); g.lineTo(X + 2.5, Y + 9); g.stroke();

  // ---- title bar ----
  g.save(); roundRectPath(g, X + 2, Y + 2, W - 4, 34, 7); g.clip();
  const tbg = g.createLinearGradient(0, Y, 0, Y + 36);
  tbg.addColorStop(0, '#3f8dea'); tbg.addColorStop(0.5, '#1f63c9'); tbg.addColorStop(1, '#0d409c');
  g.fillStyle = tbg; g.fillRect(X, Y, W, 38);
  const tgl = g.createLinearGradient(0, Y + 2, 0, Y + 16);
  tgl.addColorStop(0, 'rgba(255,255,255,0.45)'); tgl.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = tgl; g.fillRect(X, Y + 2, W, 15);
  g.restore();
  // icon: speech bubble
  fillRoundRect(g, 18, 12, 19, 15, 4, '#ffe98a'); g.strokeStyle = '#0b2c58'; g.lineWidth = 1.4; g.stroke();
  g.fillStyle = '#ffe98a'; g.beginPath(); g.moveTo(22, 26); g.lineTo(22, 32); g.lineTo(29, 26); g.closePath(); g.fill();
  g.fillStyle = '#1f63c9'; g.fillRect(23, 16, 2, 2); g.fillRect(28, 16, 2, 2); g.fillRect(33, 16, 2, 2);
  drawText(g, '嘀嘀聊天 2003', 44, 28, { size: 16, weight: '700', family: 'hei', color: '#ffffff', shadowColor: 'rgba(4,22,52,0.8)', shadowBlur: 0, shadowOffsetX: 1.4, shadowOffsetY: 1.4 });
  g.fillStyle = 'rgba(200,225,255,0.75)'; g.fillRect(151, 15, 1.2, 15);
  drawText(g, '与 鹈鹕观察员 的对话', 161, 26.5, { size: 13, family: 'hei', color: '#d6e7ff' });
  // window buttons
  const btn = (bx, kind) => {
    const isClose = kind === 'close';
    const bg2 = g.createLinearGradient(0, 11, 0, 31);
    if (isClose) { bg2.addColorStop(0, '#ff9a7c'); bg2.addColorStop(0.5, '#e8503c'); bg2.addColorStop(1, '#b32a20'); }
    else { bg2.addColorStop(0, '#ffffff'); bg2.addColorStop(0.5, '#d7e3f3'); bg2.addColorStop(1, '#9fb5d1'); }
    fillRoundRect(g, bx, 11, 22, 20, 3, bg2); g.strokeStyle = isClose ? '#6e1c16' : '#3e5f88'; g.lineWidth = 1.2; g.stroke();
    const col = isClose ? '#ffffff' : '#1c3a60';
    if (kind === 'min') { g.fillStyle = col; g.fillRect(bx + 5, 20, 12, 2.2); }
    else if (kind === 'max') { g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(bx + 5.5, 15, 11, 11); g.fillStyle = col; g.fillRect(bx + 5.5, 15, 11, 2.4); }
    else { g.strokeStyle = col; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(bx + 6, 16); g.lineTo(bx + 16, 26); g.moveTo(bx + 16, 16); g.lineTo(bx + 6, 26); g.stroke(); }
  };
  btn(1230, 'min'); btn(1254, 'max'); btn(1277, 'close');

  // ---- title banner (title card) ----
  g.save(); g.beginPath(); g.rect(X + 2, 38, W - 4, 52); g.clip();
  const bg = g.createLinearGradient(X, 38, X + W, 90);
  bg.addColorStop(0, '#0c47ad'); bg.addColorStop(0.34, '#1f6cd6'); bg.addColorStop(0.66, '#3794ec'); bg.addColorStop(0.86, '#5cb1f6'); bg.addColorStop(1, '#2a7ade');
  g.fillStyle = bg; g.fillRect(X, 38, W, 52);
  // gloss sheen + pixel sparkles
  g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.moveTo(X + 600, 38); g.lineTo(X + 800, 38); g.lineTo(X + 690, 90); g.lineTo(X + 490, 90); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.moveTo(X + 830, 38); g.lineTo(X + 850, 38); g.lineTo(X + 740, 90); g.lineTo(X + 720, 90); g.closePath(); g.fill();
  for (let i = 0; i < 20; i++) { const sx = X + 700 + i * 1; }
  g.restore();
  drawText(g, '早期聊天窗口', 26, 79, { size: 42, weight: '700', family: 'hei', color: '#09285c', letterSpacing: 1.5 });
  drawText(g, '早期聊天窗口', 24, 77, { size: 42, weight: '700', family: 'hei', color: '#ffffff', letterSpacing: 1.5, shadowColor: 'rgba(5,25,70,0.6)', shadowBlur: 0, shadowOffsetX: 2, shadowOffsetY: 2 });
  drawText(g, 'Early Chat Window', 302, 78, { size: 20, weight: '700', family: 'Arial, "Microsoft YaHei", sans-serif', color: '#ffe88a', letterSpacing: 1.2 });
  drawText(g, '· 千禧网友聊天室', 516, 78, { size: 14, family: 'hei', color: 'rgba(255,255,255,0.7)', letterSpacing: 1 });
  // sparkle stars
  for (const [sx, sy, ss] of [[670, 57, 1], [692, 71, 0.6], [712, 49, 0.75], [1100, 62, 0.8], [1120, 51, 0.5]]) {
    g.fillStyle = '#ffe88a'; g.fillRect(sx - 5 * ss, sy - 1.2 * ss, 10 * ss, 2.4 * ss); g.fillRect(sx - 1.2 * ss, sy - 5 * ss, 2.4 * ss, 10 * ss);
    g.fillStyle = '#ffffff'; g.fillRect(sx - 1.5 * ss, sy - 1.5 * ss, 3 * ss, 3 * ss);
  }
  drawText(g, '2000 年代', 1290, 79, { size: 21, weight: '700', family: 'hei', color: '#fff8b8', align: 'right', letterSpacing: 1.2, shadowColor: 'rgba(5,25,70,0.55)', shadowBlur: 0, shadowOffsetX: 1.5, shadowOffsetY: 1.5 });
  // banner bottom border
  g.fillStyle = '#0a2f70'; g.fillRect(X + 1, 88, W - 2, 2.2);

  // ---- left contact column ----
  g.fillStyle = '#e9f1fb'; g.fillRect(10, 90, 186, 878);
  g.fillStyle = '#a9bcd6'; g.fillRect(194.5, 90, 1.5, 878);
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(193.2, 90, 1.2, 878);
  // profile card
  {
    const px = 16, py = 96, pw = 174, ph = 86;
    const pg = g.createLinearGradient(px, py, px + pw, py + ph);
    pg.addColorStop(0, '#6ab6fa'); pg.addColorStop(0.55, '#2f7fdc'); pg.addColorStop(1, '#1a55b2');
    fillRoundRect(g, px, py, pw, ph, 6, pg);
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.4; roundRectPath(g, px + 0.8, py + 0.8, pw - 1.6, ph - 1.6, 5.4); g.stroke();
    drawAvatar(g, px + 8, py + 10, 48, 0, true);
    drawText(g, '小圆', px + 64, py + 32, { size: 19, weight: '700', family: 'hei', color: '#ffffff', shadowColor: 'rgba(6,32,74,0.7)', shadowBlur: 0, shadowOffsetX: 1, shadowOffsetY: 1.4 });
    g.fillStyle = '#70f0a0'; g.beginPath(); g.arc(px + 70, py + 44, 3.2, 0, TAU); g.fill();
    drawText(g, '在线 · 嘀嘀号 516-A', px + 77, py + 48, { size: 11, family: 'hei', color: '#d8efff' });
    drawText(g, '签名：今天也在看鹈鹕骑车', px + 10, py + 76, { size: 11.5, family: 'hei', color: '#e8f4ff' });
  }
  // search box
  fillRoundRect(g, 16, 190, 174, 24, 4, '#ffffff'); g.strokeStyle = '#8ba9cb'; g.lineWidth = 1.2; g.stroke();
  g.beginPath(); g.arc(29, 201, 5, 0, TAU); g.strokeStyle = '#7b93b1'; g.lineWidth = 1.5; g.stroke(); g.beginPath(); g.moveTo(33, 205); g.lineTo(37, 209); g.stroke();
  drawText(g, '查找联系人…', 42, 206.5, { size: 12, family: 'hei', color: '#95a6bc' });

  // group 1
  drawText(g, '▼ 我的好友 (5/18)', 18, 230, { size: 12.5, weight: '700', family: 'hei', color: '#34548a' });
  const contacts = [
    ['鹈鹕观察员', '对方正在输入…', 0, true],
    ['车铃响叮当', '在线', 1, false],
    ['像素画收藏家', '在线', 2, false],
    ['北冥有鱼', '离开 5 分钟', 3, false],
    ['三点水的鱼', '离线', 4, false],
    ['调制解调器', '在线 · 56K', 5, false],
  ];
  const c0 = 238, ch = 55;
  for (let i = 0; i < contacts.length; i++) {
    const [name, st, av, sel] = contacts[i];
    const ry = c0 + i * ch;
    if (sel) {
      const sg = g.createLinearGradient(16, ry, 190, ry + ch - 2);
      sg.addColorStop(0, '#4f9ce8'); sg.addColorStop(1, '#76b8f4');
      fillRoundRect(g, 16, ry, 174, ch - 3, 5, sg);
      g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.2; roundRectPath(g, 16.6, ry + 0.6, 172.8, ch - 4.2, 4.5); g.stroke();
    } else {
      fillRoundRect(g, 16, ry, 174, ch - 3, 5, i % 2 ? '#f2f7fe' : '#e9f1fb');
    }
    drawAvatar(g, 22, ry + 8, 34, av, sel);
    drawText(g, name, 64, ry + 24, { size: 14.5, weight: sel ? '700' : '600', family: 'hei', color: sel ? '#ffffff' : '#1d3352' });
    drawText(g, st, 64, ry + 42, { size: 11.5, family: 'hei', color: sel ? '#dcff9a' : (st === '离线' ? '#98a7b9' : '#5a7a9e') });
    g.beginPath(); g.arc(177, ry + 16, 3.4, 0, TAU); g.fillStyle = st === '离线' ? '#b6c1d1' : (st.startsWith('离开') ? '#ffbf4d' : '#3fd17c'); g.fill();
    if (sel) { g.fillStyle = '#ffffff'; g.fillRect(20, ry + 8, 2.5, ch - 19); }
  }
  // group 2
  drawText(g, '▼ 我的群 (2/6)', 18, 596, { size: 12.5, weight: '700', family: 'hei', color: '#34548a' });
  const groups = [['千禧冲浪俱乐部', '36 人 · 活跃'], ['永不掉线的鹈鹕', '7 人']];
  for (let i = 0; i < groups.length; i++) {
    const ry = 604 + i * 36;
    fillRoundRect(g, 18, ry, 168, 31, 4, i === 0 ? '#f6faff' : '#eef4fb'); g.strokeStyle = '#cedcec'; g.lineWidth = 1; g.stroke();
    fillRoundRect(g, 24, ry + 5, 22, 21, 4, i === 0 ? '#ffb455' : '#70d69e');
    drawText(g, i === 0 ? '冲' : '鹕', 35, ry + 21, { size: 13, weight: '700', family: 'hei', color: '#ffffff', align: 'center' });
    drawText(g, groups[i][0], 52, ry + 15, { size: 12.5, weight: '600', family: 'hei', color: '#243b5c' });
    drawText(g, groups[i][1], 52, ry + 28, { size: 10.5, family: 'hei', color: '#7a8fa9' });
  }
  // promo mini panel
  {
    const px = 16, py = 692, pw = 174, ph = 98;
    const pr = g.createLinearGradient(px, py, px + pw, py + ph);
    pr.addColorStop(0, '#ffe98a'); pr.addColorStop(0.5, '#ffb455'); pr.addColorStop(1, '#ff8078');
    fillRoundRect(g, px, py, pw, ph, 7, pr); g.strokeStyle = '#ffffff'; g.lineWidth = 1.6; g.stroke();
    g.save(); roundRectPath(g, px, py, pw, ph, 7); g.clip();
    g.fillStyle = 'rgba(255,255,255,0.30)'; g.beginPath(); g.arc(px + 146, py + 24, 48, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.arc(px + 34, py + 98, 44, 0, TAU); g.fill();
    g.restore();
    drawText(g, '嘀嘀秀', px + 12, py + 30, { size: 23, weight: '700', family: 'hei', color: '#7a2a14' });
    drawText(g, '上传你的像素头像', px + 12, py + 52, { size: 13, weight: '600', family: 'hei', color: '#6b2c12' });
    drawText(g, '免费申请嘀嘀号 →', px + 12, py + 78, { size: 12, family: 'hei', color: '#7a2a14' });
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(px + 118 + i * 9, py + 60 + ((i * 7) % 12), 4, 4); }
  }
  // emoji panel
  {
    fillRoundRect(g, 16, 802, 174, 154, 7, '#f3f8ff'); g.strokeStyle = '#b8cce4'; g.lineWidth = 1.4; g.stroke();
    drawText(g, '今日推荐表情', 26, 824, { size: 13, weight: '700', family: 'hei', color: '#34548a' });
    const faces = ['#ffd23f', '#ffa78e', '#b3ecfb'];
    for (let i = 0; i < 3; i++) {
      const ex = 44 + i * 52, ey = 856;
      g.beginPath(); g.arc(ex, ey, 19, 0, TAU); g.fillStyle = faces[i]; g.fill(); g.strokeStyle = '#40577a'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#22324e'; g.beginPath(); g.arc(ex - 6, ey - 4, 2.4, 0, TAU); g.fill(); g.beginPath(); g.arc(ex + 6, ey - 4, 2.4, 0, TAU); g.fill();
      g.strokeStyle = '#22324e'; g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath();
      if (i === 0) g.arc(ex, ey + 2, 8, 0.2, Math.PI - 0.2); else if (i === 1) { g.moveTo(ex - 7, ey + 8); g.lineTo(ex + 7, ey + 8); } else g.arc(ex, ey + 11, 7, Math.PI + 0.2, TAU - 0.2);
      g.stroke();
    }
    drawText(g, '双击表情即可发送', 103, 906, { size: 11.5, family: 'hei', color: '#7d93ae', align: 'center' });
    drawText(g, '在线 5 人 · 共 18 人', 103, 940, { size: 12, family: 'hei', color: '#8a9db5', align: 'center' });
  }

  // ---- chat area ----
  g.fillStyle = '#ffffff'; g.fillRect(196, 110, 1104, 784);
  // message area subtle inner shading + faint pixel grid
  g.save(); g.beginPath(); g.rect(196, 110, 1104, 784); g.clip();
  const mg = g.createLinearGradient(0, 110, 0, 200);
  mg.addColorStop(0, 'rgba(120,160,205,0.18)'); mg.addColorStop(1, 'rgba(120,160,205,0)');
  g.fillStyle = mg; g.fillRect(196, 110, 1104, 90);
  g.fillStyle = 'rgba(150,180,215,0.16)';
  for (let yy = 112; yy < 894; yy += 8) for (let xx = 1010 + ((yy / 8) % 2) * 4; xx < 1296; xx += 8) g.fillRect(xx, yy, 1, 1);
  g.restore();
  // status bar (chat area top): 对方正在输入…
  {
    const sg = g.createLinearGradient(0, 90, 0, 110);
    sg.addColorStop(0, '#f2f7fe'); sg.addColorStop(0.5, '#e2edfa'); sg.addColorStop(1, '#cdddf1');
    g.fillStyle = sg; g.fillRect(196, 90, 1104, 20);
    g.fillStyle = '#98b4d2'; g.fillRect(196, 109.2, 1104, 1.2);
    g.fillStyle = '#ffffff'; g.fillRect(196, 90, 1104, 1);
    g.beginPath(); g.arc(212, 100, 4.4, 0, TAU); g.fillStyle = '#22b85c'; g.fill();
    g.beginPath(); g.arc(212, 100, 1.8, 0, TAU); g.fillStyle = '#c8ffd8'; g.fill();
    drawText(g, '对方正在输入…', 222, 105.2, { size: 15.5, weight: '700', family: 'hei', color: '#087a37' });
    drawText(g, '历史记录 ▾   语音聊天 ▾   字体：宋体 12', 1290, 104, { size: 11.5, family: 'hei', color: '#5e7898', align: 'right' });
  }
  // avatar of received GIF message
  drawAvatar(g, 199, 116, 28, 0, false);

  // ---- gif bubble ----
  fillRoundRect(g, 232, 110, 774, 782, 8, '#eaf3ff'); g.strokeStyle = '#7aa6da'; g.lineWidth = 2; g.stroke();
  fillRoundRect(g, 238, 114, 760, 772, 4, '#ffffff'); g.strokeStyle = '#a4c0df'; g.lineWidth = 1.2; g.stroke();

  // ---- right column bubbles ----
  const bubble = (x, y, w, h, textLines, kind, fs = 14.5) => {
    const sent = kind === 'sent';
    const r = 9;
    if (sent) {
      const bgr = g.createLinearGradient(x, y, x, y + h); bgr.addColorStop(0, '#dcf1ff'); bgr.addColorStop(1, '#a8d8fb');
      fillRoundRect(g, x, y, w, h, r, bgr); g.strokeStyle = '#6ba4dd'; g.lineWidth = 1.4; g.stroke();
      g.beginPath(); g.moveTo(x + w - 7, y + h - 10); g.lineTo(x + w + 5, y + h - 4); g.lineTo(x + w - 7, y + h - 1); g.closePath(); g.fillStyle = '#e7f5ff'; g.fill(); g.strokeStyle = '#6ba4dd'; g.lineWidth = 1.2; g.stroke();
    } else {
      fillRoundRect(g, x, y, w, h, r, '#fffdf4'); g.strokeStyle = '#e0ca91'; g.lineWidth = 1.4; g.stroke();
      g.beginPath(); g.moveTo(x + 7, y + 10); g.lineTo(x - 5, y + 16); g.lineTo(x + 7, y + 22); g.closePath(); g.fillStyle = '#fffdf4'; g.fill(); g.strokeStyle = '#e0ca91'; g.lineWidth = 1.2; g.stroke();
    }
    for (let i = 0; i < textLines.length; i++) {
      drawText(g, textLines[i], x + 12, y + 24 + i * 20, { size: fs, family: 'hei', color: '#26374f' });
    }
  };
  drawText(g, '今天 13:52', 1150, 127, { size: 11.5, family: 'hei', color: '#9aa9bc', align: 'center' });
  bubble(1016, 136, 272, 58, ['在吗？听说人类又开始', '画鹈鹕骑自行车了。'], 'recv', 14.2);
  bubble(1108, 204, 178, 36, ['在！这次是什么画风？'], 'sent', 14);
  bubble(1016, 252, 272, 58, ['说是千禧聊天窗口，', '还配了张会动的图 ↓'], 'recv', 14.2);
  bubble(1152, 320, 134, 36, ['让我康康！'], 'sent', 14);
  // typing bubble
  fillRoundRect(g, 1016, 366, 186, 38, 9, '#fbfbe9'); g.strokeStyle = '#e2dbac'; g.lineWidth = 1.4; g.stroke();
  g.beginPath(); g.moveTo(1023, 376); g.lineTo(1011, 382); g.lineTo(1023, 388); g.closePath(); g.fillStyle = '#fbfbe9'; g.fill(); g.strokeStyle = '#e2dbac'; g.lineWidth = 1.2; g.stroke();
  drawText(g, '对方正在输入', 1028, 390, { size: 13.5, weight: '600', family: 'hei', color: '#53803c' });
  // 2003 sticker
  g.save(); g.translate(1150, 470); g.rotate(-0.055);
  fillRoundRect(g, -116, -38, 232, 76, 8, 'rgba(255,248,200,0.94)'); g.strokeStyle = '#e0b94a'; g.lineWidth = 2; g.stroke();
  drawText(g, '千禧冲浪纪念 · 2003', 0, -8, { size: 16, weight: '700', family: 'hei', color: '#a45a1e', align: 'center', letterSpacing: 1 });
  drawText(g, '★ 鹈鹕骑车.gif 已收藏 ★', 0, 17, { size: 12.5, family: 'hei', color: '#8a6a3a', align: 'center' });
  g.restore();
  // little helper hint
  drawText(g, '小提示：双击好友头像，可以送出一记“窗口抖动”', 1016, 560, { size: 11.5, family: 'hei', color: '#9cafc4' });
  // small pixel starburst GIF sticker at bottom right of column
  g.save(); g.translate(1142, 624); g.rotate(0.08);
  const star = []; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = i % 2 ? 44 : 58; star.push([Math.cos(a) * r, Math.sin(a) * r * 0.78]); }
  g.beginPath(); star.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath();
  g.fillStyle = '#ffe98a'; g.fill(); g.strokeStyle = '#e8702e'; g.lineWidth = 2.4; g.stroke();
  drawText(g, 'GIF', 0, -4, { size: 26, weight: '700', family: 'mono', color: '#d0422a', align: 'center' });
  drawText(g, 'NEW!', 0, 18, { size: 13, weight: '700', family: 'mono', color: '#8a4a16', align: 'center' });
  g.restore();
  // timestamps lower
  drawText(g, '13:53:07', 1275, 706, { size: 10.5, family: 'mono', color: '#b1becd', align: 'right' });
  drawText(g, '13:53:12', 1016, 724, { size: 10.5, family: 'mono', color: '#b1becd' });
  // mini file transfer caption
  fillRoundRect(g, 1016, 754, 278, 42, 6, '#f5f9ff'); g.strokeStyle = '#c7d9ee'; g.lineWidth = 1.2; g.stroke();
  fillRoundRect(g, 1024, 762, 24, 26, 3, '#e83030'); drawText(g, 'GIF', 1036, 780, { size: 9, weight: '700', family: 'mono', color: '#ffffff', align: 'center' });
  drawText(g, '鹈鹕骑车.gif · 87 KB', 1056, 773, { size: 12.5, weight: '600', family: 'hei', color: '#35527a' });
  drawText(g, '已接收 · 正在反复循环播放', 1056, 789, { size: 10.5, family: 'hei', color: '#8299b5' });

  // ---- input toolbar ----
  g.fillStyle = '#f1f5fb'; g.fillRect(196, 894, 1104, 20);
  g.fillStyle = '#a6bdd8'; g.fillRect(196, 894, 1104, 1.2);
  const tool = ['字体', '表情', '颜色', '图片', '抖动', '记录'];
  for (let i = 0; i < tool.length; i++) {
    const bx = 202 + i * 55, by = 896;
    const isShake = tool[i] === '抖动';
    fillRoundRect(g, bx, by, 50, 16, 3, isShake ? '#fff0b0' : '#fafcff'); g.strokeStyle = isShake ? '#d7a33a' : '#a6bdd8'; g.lineWidth = 1; g.stroke();
    drawText(g, tool[i], bx + 25, by + 12.4, { size: 11.5, weight: isShake ? '700' : 'normal', family: 'hei', color: isShake ? '#8a5a12' : '#3d5a80', align: 'center' });
  }
  drawText(g, '就绪 · 已连接 56.0 Kbps', 1294, 908, { size: 11, family: 'mono', color: '#6a84a5', align: 'right' });
  // input box (text + caret drawn dynamically)
  fillRoundRect(g, 200, 917, 952, 40, 3, '#ffffff'); g.strokeStyle = '#7e99bb'; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = '#c7d7e9'; g.fillRect(202, 918.5, 948, 2); g.fillStyle = '#ffffff'; g.fillRect(202, 919.5, 948, 2);
  // send / close buttons
  const btn2 = (bx, bw, label, primary) => {
    const bgr = g.createLinearGradient(0, 917, 0, 957);
    if (primary) { bgr.addColorStop(0, '#9ad7ff'); bgr.addColorStop(0.5, '#4c9ce8'); bgr.addColorStop(1, '#2a6fc4'); }
    else { bgr.addColorStop(0, '#ffffff'); bgr.addColorStop(0.5, '#d5dfec'); bgr.addColorStop(1, '#9eafc4'); }
    fillRoundRect(g, bx, 917, bw, 40, 5, bgr); g.strokeStyle = primary ? '#174d8c' : '#5b718e'; g.lineWidth = 1.6; g.stroke();
    fillRoundRect(g, bx + 3, 919, bw - 6, 12, 3, 'rgba(255,255,255,0.35)');
    drawText(g, label, bx + bw / 2, 942, { size: 14, weight: '700', family: 'hei', color: primary ? '#ffffff' : '#223652', align: 'center', shadowColor: primary ? 'rgba(10,40,80,0.5)' : null, shadowBlur: 0, shadowOffsetX: 1, shadowOffsetY: 1 });
  };
  btn2(1160, 64, '发送(S)', true);
  btn2(1232, 64, '关闭(C)', false);
  // resize grip
  g.strokeStyle = '#8296b1'; g.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(1292 - i * 5, 965); g.lineTo(1294, 965 - 5 - i * 5); g.stroke(); }

  g.restore();
}

// ---------------------------------------------------------------------------
// GIF 动图：256 色有序抖动天空与地平线
// ---------------------------------------------------------------------------
const SKY_RAMP = [[42, 111, 196], [53, 137, 216], [74, 166, 230], [109, 195, 239], [154, 220, 244], [201, 240, 248], [255, 242, 200], [255, 225, 154], [255, 208, 112], [255, 180, 85], [255, 152, 80], [255, 128, 120], [255, 155, 176], [255, 195, 210]];
const ROAD_RAMP = [[255, 208, 112], [255, 180, 85], [255, 152, 80], [255, 128, 120], [255, 155, 176], [200, 160, 220], [140, 110, 200], [90, 64, 150], [50, 42, 96]];
function ditherRamp(y, x, ramp) {
  const h = ramp.length - 1;
  const f = (y / (GIF.sw * 1.0)) * h; // 这里 y 传入 0..1 归一化值
  const idxf = Math.max(0, Math.min(h - 0.001, f * h));
  const i0 = Math.floor(idxf), fr = idxf - i0;
  const th = (BAYER4[y & 3][x & 3] + 0.5) / 16;
  return ramp[Math.min(h, i0 + (fr > th ? 1 : 0))];
}
function drawGifSky(g, w, h) {
  const img = g.createImageData(w, h), d = img.data;
  const HORIZON = 340;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let c;
      if (y < HORIZON) {
        const t = y / HORIZON; const idx = t * (SKY_RAMP.length - 1);
        const i0 = Math.floor(idx), fr = idx - i0;
        const th = (BAYER4[y & 3][x & 3] + 0.5) / 16;
        c = SKY_RAMP[Math.min(SKY_RAMP.length - 1, i0 + (fr > th ? 1 : 0))];
      } else {
        const t = (y - HORIZON) / (h - HORIZON); const idx = Math.min(ROAD_RAMP.length - 1, t * (ROAD_RAMP.length - 1));
        const i0 = Math.floor(idx), fr = idx - i0;
        const th = (BAYER4[y & 3][x & 3] + 0.5) / 16;
        c = ROAD_RAMP[Math.min(ROAD_RAMP.length - 1, i0 + (fr > th ? 1 : 0))];
      }
      const i = (y * w + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // 太阳 （有序抖动分层）
  const sun = (cx, cy, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); };
  sun(272, 126, 50, '#ffb455'); sun(272, 126, 41, '#ffe19a'); sun(272, 126, 29, '#fff2c8');
  // 远处紫色丘陵（画到地平线处）
  g.fillStyle = '#8c63c4';
  g.beginPath(); g.moveTo(0, 340); g.quadraticCurveTo(42, 300, 108, 328); g.quadraticCurveTo(150, 342, 190, 340); g.closePath(); g.fill();
  g.fillStyle = '#b58de0';
  g.beginPath(); g.moveTo(196, 340); g.quadraticCurveTo(250, 310, 300, 328); g.quadraticCurveTo(340, 340, 378, 326); g.lineTo(378, 340); g.closePath(); g.fill();
  g.fillStyle = '#70d69e';
  g.beginPath(); g.moveTo(0, 340); g.quadraticCurveTo(70, 328, 146, 341); g.closePath(); g.fill();
  // 地平线亮线
  g.fillStyle = '#fff2c8'; g.fillRect(0, 339, w, 2);
  // 小星点
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(hash01(i, 5, 8) * w), y = 8 + Math.floor(hash01(i, 9, 2) * 260);
    g.fillStyle = i % 3 === 0 ? '#ffffff' : '#ffd6cc'; g.fillRect(x, y, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
  }
  // 两棵远景小棕榈（剪影）
  for (const [bx, bh] of [[44, 76], [336, 62]]) {
    g.strokeStyle = '#4b3b8f'; g.lineCap = 'round';
    g.lineWidth = 6; g.beginPath(); g.moveTo(bx, 340); g.quadraticCurveTo(bx + 5, 340 - bh * 0.6, bx + 2, 340 - bh); g.stroke();
    for (let k = 0; k < 6; k++) {
      const a = -2.6 + k * 0.75; const ex = bx + 2 + Math.cos(a) * 34, ey = 340 - bh + Math.sin(a) * 22;
      g.lineWidth = 4.5; g.beginPath(); g.moveTo(bx + 2, 340 - bh);
      g.quadraticCurveTo(bx + 2 + Math.cos(a) * 20, 340 - bh + Math.sin(a) * 12 - 10, ex, ey); g.stroke();
    }
  }
}

function drawGifCloud(g, x, y, s) {
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(x, y, 18 * s, Math.PI, 0); g.arc(x + 20 * s, y - 8 * s, 22 * s, Math.PI, 0); g.arc(x + 46 * s, y, 17 * s, Math.PI, 0); g.lineTo(x + 68 * s, y + 12 * s); g.lineTo(x - 16 * s, y + 12 * s); g.closePath(); g.fill();
  g.fillStyle = '#ffc3d2'; g.fillRect(x - 16 * s, y + 10 * s, 84 * s, 4 * s);
  g.fillStyle = '#ffd6cc'; g.fillRect(x + 8 * s, y - 4 * s, 20 * s, 3 * s);
}

// ---- GIF 内的千禧网页插画风鹈鹕（粗描边 + 平涂 + 网点抖动） ----
function ditherFill(ctx, clipPath, color, bx, by, bw, bh) {
  const tileCv = kit.getCached('s18_dither_v2_' + color, 4, 4, (q) => { q.fillStyle = color; q.fillRect(0, 0, 2, 2); });
  ctx.save(); ctx.clip(clipPath);
  ctx.fillStyle = ctx.createPattern(tileCv, 'repeat');
  ctx.fillRect(bx, by, bw, bh);
  ctx.restore();
}
function gifLeg(ctx, leg, near) {
  const OUT = '#16224a', col = near ? '#ff8a3d' : '#e58a2e';
  ctx.lineCap = 'round';
  const seg = (a, b, wa, wb) => {
    ctx.strokeStyle = OUT; ctx.lineWidth = wa + 9; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = wa; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  };
  seg(leg.hip, leg.knee, near ? 19 : 15, near ? 14 : 11);
  seg(leg.knee, leg.foot, near ? 14 : 11, near ? 9 : 8);
  ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, near ? 12 : 9.5, 0, TAU); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.stroke();
  if (near) { ctx.beginPath(); ctx.arc(leg.knee.x - 3, leg.knee.y - 4, 3, 0, TAU); ctx.fillStyle = '#ffe19a'; ctx.fill(); }
  const webP = pathOf(leg.web.slice(1), true, false);
  ctx.fillStyle = col; ctx.fill(webP); ctx.strokeStyle = OUT; ctx.lineWidth = 4.5; ctx.lineJoin = 'round'; ctx.stroke(webP);
  ctx.strokeStyle = 'rgba(22,34,74,0.5)'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(leg.foot.x - 2, leg.foot.y - 3); ctx.lineTo(leg.foot.x + 25, leg.foot.y + 0.5); ctx.moveTo(leg.foot.x - 1, leg.foot.y); ctx.lineTo(leg.foot.x + 28, leg.foot.y + 3.5); ctx.stroke();
}
function drawGifRig(ctx, pose, tq) {
  const OUT = '#16224a', WHITE = '#ffffff', SH = '#7ba8d1', SH2 = '#a7c9e8', HI = '#e9fbff';
  const B = pose.bike, H = pose.head;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const FS = (path, fill, stroke, lw) => { if (fill) { ctx.fillStyle = fill; ctx.fill(path); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(path); } };

  // far wing
  let p = pathOf(pose.wings.far.outline, true, true, 0.5);
  ctx.fillStyle = '#b3ecfb'; ctx.fill(p); ditherFill(ctx, p, '#7ba8d1', 380, 370, 280, 120); FS(p, null, OUT, 8);

  // far leg
  gifLeg(ctx, pose.legs.far, false);

  // wheels
  for (const which of ['rear', 'front']) {
    const wh = pose.wheels[which], h = wh.hub;
    ctx.beginPath(); ctx.arc(h.x, h.y, 86, 0, TAU); ctx.strokeStyle = OUT; ctx.lineWidth = 21; ctx.stroke();
    ctx.beginPath(); ctx.arc(h.x, h.y, 84, 0, TAU); ctx.strokeStyle = '#31508e'; ctx.lineWidth = 11; ctx.stroke();
    ctx.beginPath(); ctx.arc(h.x, h.y, 77, 0, TAU); ctx.strokeStyle = HI; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = HI; ctx.lineWidth = 3.2;
    for (const s of spokeSegments(pose, which, 14)) { ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke(); }
    const ra = wh.angle + 0.55;
    ctx.beginPath(); ctx.arc(h.x + Math.cos(ra) * 58, h.y + Math.sin(ra) * 58, 6.5, 0, TAU); ctx.fillStyle = '#ff8a3d'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(h.x, h.y, 16, 0, TAU); ctx.fillStyle = OUT; ctx.fill();
    ctx.beginPath(); ctx.arc(h.x, h.y, 10, 0, TAU); ctx.fillStyle = '#ffd23f'; ctx.fill();
    ctx.beginPath(); ctx.arc(h.x, h.y, 3.5, 0, TAU); ctx.fillStyle = OUT; ctx.fill();
  }
  // frame tubes
  for (const tube of B.tubes) {
    if (tube.kind === 'crankFar' || tube.kind === 'crankNear') continue;
    ctx.strokeStyle = OUT; ctx.lineWidth = tube.w + 10; ctx.beginPath(); ctx.moveTo(tube.a.x, tube.a.y); ctx.lineTo(tube.b.x, tube.b.y); ctx.stroke();
    ctx.strokeStyle = tube.kind === 'chainstay' || tube.kind === 'seatstay' ? '#27436d' : '#2b6fb2'; ctx.lineWidth = tube.w + 3; ctx.beginPath(); ctx.moveTo(tube.a.x, tube.a.y); ctx.lineTo(tube.b.x, tube.b.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(233,251,255,0.85)'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(tube.a.x + 1, tube.a.y - 3.5); ctx.lineTo(tube.b.x + 1, tube.b.y - 3.5); ctx.stroke();
  }
  // fork / handlebar / grips
  p = pathOf(B.forkPts, false, true, 0.45); FS(p, null, OUT, 17); FS(p, null, '#2b6fb2', 10);
  p = pathOf(B.handlebarPts, false, true, 0.6); FS(p, null, OUT, 14); FS(p, null, '#2b6fb2', 8);
  for (const gpt of [B.gripNear, B.gripFar]) { ctx.beginPath(); ctx.arc(gpt.x, gpt.y, 9, 0, TAU); ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 4.5; ctx.stroke(); }
  // saddle
  p = pathOf(B.saddlePath, true, true, 0.5); FS(p, '#c93430', OUT, 6.5);
  ctx.strokeStyle = '#ff8078'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(B.saddlePath[1][0] + 8, B.saddlePath[1][1] + 4); ctx.quadraticCurveTo(B.saddlePath[3][0], B.saddlePath[3][1] + 2, B.saddlePath[4][0] - 4, B.saddlePath[4][1]); ctx.stroke();
  // bell
  ctx.beginPath(); ctx.arc(B.bell.x, B.bell.y, 10, 0, TAU); ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.stroke();
  // chain
  ctx.save(); ctx.lineCap = 'butt'; ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.setLineDash([8, 5]); ctx.lineDashOffset = -B.chain.phase;
  ctx.beginPath(); ctx.moveTo(B.chain.topA.x, B.chain.topA.y); ctx.lineTo(B.chain.topB.x, B.chain.topB.y); ctx.moveTo(B.chain.bottomA.x, B.chain.bottomA.y); ctx.lineTo(B.chain.bottomB.x, B.chain.bottomB.y); ctx.stroke();
  ctx.strokeStyle = '#7ad0f2'; ctx.lineWidth = 2.2; ctx.stroke(); ctx.restore();
  // chainring / cog / cranks / pedals
  ctx.beginPath(); ctx.arc(B.bb.x, B.bb.y, B.chainringR, 0, TAU); ctx.fillStyle = '#22336a'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 6; ctx.stroke();
  ctx.beginPath(); ctx.arc(B.bb.x, B.bb.y, B.chainringR - 8, 0, TAU); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4; ctx.stroke();
  for (let i = 0; i < 5; i++) { const a = pose.crankAngle + i * TAU / 5; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(B.bb.x + Math.cos(a) * 7, B.bb.y + Math.sin(a) * 7); ctx.lineTo(B.bb.x + Math.cos(a) * (B.chainringR - 8), B.bb.y + Math.sin(a) * (B.chainringR - 8)); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(B.bb.x, B.bb.y, 8, 0, TAU); ctx.fillStyle = OUT; ctx.fill();
  ctx.beginPath(); ctx.arc(B.rearHub.x, B.rearHub.y, B.cogR, 0, TAU); ctx.fillStyle = '#22336a'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.stroke();
  const crank = (pt, near) => {
    ctx.strokeStyle = OUT; ctx.lineWidth = near ? 11 : 8; ctx.beginPath(); ctx.moveTo(B.bb.x, B.bb.y); ctx.lineTo(pt.x, pt.y); ctx.stroke();
    ctx.strokeStyle = '#e9fbff'; ctx.lineWidth = near ? 5 : 3; ctx.beginPath(); ctx.moveTo(B.bb.x, B.bb.y); ctx.lineTo(pt.x, pt.y); ctx.stroke();
    ctx.save(); ctx.translate(pt.x, pt.y); ctx.fillStyle = OUT; fillRoundRect(ctx, -18, -7, 36, 14, 4, OUT); fillRoundRect(ctx, -15, -4.5, 30, 9, 3, '#ffd23f'); ctx.restore();
  };
  crank(B.pedalFar, false); crank(B.pedalNear, true);

  // tail
  p = pathOf(pose.tail.outline, true, true, 0.55);
  ctx.fillStyle = WHITE; ctx.fill(p); ditherFill(ctx, p, SH2, 220, 400, 160, 100); FS(p, null, OUT, 7.5);
  ctx.strokeStyle = SH; ctx.lineWidth = 3.5;
  for (const idx of [1, 4, 6, 9]) { const q = pose.tail.outline[idx]; ctx.beginPath(); ctx.moveTo(pose.tail.base.x, pose.tail.base.y); ctx.quadraticCurveTo((pose.tail.base.x + q[0]) / 2, (pose.tail.base.y + q[1]) / 2 + 8, q[0], q[1]); ctx.stroke(); }

  // body
  p = pathOf(pose.body.outline, true, true, 0.55);
  ctx.fillStyle = WHITE; ctx.fill(p); ditherFill(ctx, p, SH2, 320, 388, 290, 130); FS(p, null, OUT, 8.5);
  ctx.strokeStyle = SH; ctx.lineWidth = 4.2;
  for (let i = 0; i < 4; i++) { const cx = 508 - i * 10, cy = 486 - i * 15; ctx.beginPath(); ctx.arc(cx, cy, 34 - i * 3, 0.15, 1.45); ctx.stroke(); }

  // head silhouette
  p = pathOf(H.silhouette, true, true, 0.5);
  ctx.fillStyle = WHITE; ctx.fill(p); ditherFill(ctx, p, SH2, 540, 305, 330, 105); FS(p, null, OUT, 8.5);
  // crown
  ctx.beginPath(); ctx.ellipse(H.crown.x, H.crown.y + 2, H.crownRx, H.crownRy, -0.18, 0, TAU); ctx.fillStyle = '#ffe98a'; ctx.fill(); ctx.strokeStyle = '#e58a2e'; ctx.lineWidth = 3; ctx.stroke();
  // pouch
  p = pathOf(H.pouch, true, true, 0.5);
  ctx.fillStyle = '#ffb02e'; ctx.fill(p); ditherFill(ctx, p, '#ff8a3d', 630, 338, 260, 60); FS(p, null, OUT, 6.5);
  ctx.strokeStyle = '#cc4e22'; ctx.lineWidth = 3.5;
  for (let k = 0; k < 4; k++) {
    const a = H.pouch[1 + k], b = H.pouch[10 - k];
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 26, b[0], b[1]); ctx.stroke();
  }
  // bills
  p = pathOf(H.lowerBill, true, false);
  ctx.fillStyle = '#ff8a3d'; ctx.fill(p); FS(p, null, OUT, 5.5);
  p = pathOf(H.upperBill, true, false);
  ctx.fillStyle = '#ffd23f'; ctx.fill(p); ditherFill(ctx, p, '#ffb02e', 670, 312, 210, 30); FS(p, null, OUT, 6.5);
  ctx.strokeStyle = '#fff2c8'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(H.upperBill[1][0] + 10, H.upperBill[1][1] + 4); ctx.quadraticCurveTo(H.upperBill[4][0], H.upperBill[4][1] - 6, H.upperBill[6][0] - 8, H.upperBill[6][1] - 6); ctx.stroke();
  ctx.beginPath(); ctx.arc(H.billTip.x - 12, H.billTip.y + 2, 7.5, 0, TAU); ctx.fillStyle = '#e3542e'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3.5; ctx.stroke();
  // eye
  ctx.beginPath(); ctx.arc(H.eye.x, H.eye.y, H.eyeR + 5.5, 0, TAU); ctx.fillStyle = WHITE; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 4.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(H.eye.x + 1.2, H.eye.y + 0.4, H.eyeR - 0.8, 0, TAU); ctx.fillStyle = '#2b6fb2'; ctx.fill();
  ctx.beginPath(); ctx.arc(H.eye.x + 1.6, H.eye.y + 0.6, H.pupilR + 0.2, 0, TAU); ctx.fillStyle = OUT; ctx.fill();
  ctx.beginPath(); ctx.arc(H.eye.x - 0.8, H.eye.y - 1.4, 2.2, 0, TAU); ctx.fillStyle = WHITE; ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(H.eye.x - 13, H.eye.y - 13); ctx.quadraticCurveTo(H.eye.x, H.eye.y - 19, H.eye.x + 13, H.eye.y - 12); ctx.stroke();

  // near leg
  gifLeg(ctx, pose.legs.near, true);
  // thigh fluff
  const hip = pose.legs.near.hip;
  ctx.beginPath(); ctx.ellipse(hip.x - 4, hip.y - 2, 34, 24, -0.2, 0, TAU); ctx.fillStyle = WHITE; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 6; ctx.stroke();

  // near wing feathers
  const wn = pose.wings.near;
  for (const f of wn.feathers) {
    const fp = new Path2D();
    const top = quadPts(f.root, f.ctrlTop, f.tip, 8), bot = quadPts(f.tip, f.ctrlBottom, f.root, 8);
    fp.moveTo(top[0][0], top[0][1]); for (let i = 1; i < top.length; i++) fp.lineTo(top[i][0], top[i][1]); for (let i = 1; i < bot.length; i++) fp.lineTo(bot[i][0], bot[i][1]); fp.closePath();
    ctx.fillStyle = '#b3ecfb'; ctx.fill(fp); ditherFill(ctx, fp, '#7ba8d1', 450, 420, 230, 90); FS(fp, null, OUT, 5.5);
    ctx.strokeStyle = WHITE; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(f.root[0] + (f.tip[0] - f.root[0]) * 0.45, f.root[1] + (f.tip[1] - f.root[1]) * 0.45); ctx.lineTo(f.tip[0] - 6, f.tip[1] - 4); ctx.stroke();
  }
  p = pathOf(wn.outline, true, true, 0.5);
  ctx.fillStyle = WHITE; ctx.fill(p); ditherFill(ctx, p, SH2, 440, 410, 250, 110); FS(p, null, OUT, 7.5);
  ctx.strokeStyle = SH; ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(wn.elbow.x + 2 + i * 8, wn.elbow.y + 10 + i * 6, 16, 0.2, 1.3); ctx.stroke(); }
  ctx.strokeStyle = WHITE; ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(wn.elbow.x - 4 + i * 8, wn.elbow.y + 4 + i * 6); ctx.lineTo(wn.wrist.x - 8 + i * 2, wn.wrist.y - 22 + i * 6); ctx.stroke(); }

  // a few 2000s sparkles around the bird
  for (let i = 0; i < 4; i++) {
    const sx = 360 + i * 150 + Math.sin(tq * 2 + i) * 8, sy = 300 + (i % 2) * 60 + Math.sin(tq * 3 + i * 2) * 10;
    ctx.fillStyle = i % 2 ? '#fff2c8' : '#ffffff';
    ctx.fillRect(sx - 6, sy - 1.5, 12, 3); ctx.fillRect(sx - 1.5, sy - 6, 3, 12);
  }
  ctx.restore();
}

function drawGifFrame(g, pose, tq, dx = 0) {
  initPalette();
  g.save(); g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, GIF.sw, GIF.sh);
  const sky = kit.getCached('s18_gifsky_v3', GIF.sw, GIF.sh, drawGifSky);
  g.drawImage(sky, 0, 0);
  // 太阳光芒（量化帧率旋转）
  g.save(); g.translate(272, 126); g.rotate(tq * 0.28);
  g.fillStyle = '#fff2c8';
  for (let i = 0; i < 12; i++) { g.save(); g.rotate(i / 12 * TAU); g.fillRect(57, -1.5, 13, 3); g.restore(); }
  g.restore();
  // 复古像素云
  let cx = ((30 + tq * 7) % 450) - 40; drawGifCloud(g, cx, 54, 1);
  cx = ((200 + tq * 4) % 450) - 40; drawGifCloud(g, cx, 30, 1.25);
  cx = ((330 + tq * 5.5) % 450) - 40; drawGifCloud(g, cx, 86, 0.75);
  // 闪烁星点
  for (let i = 0; i < 7; i++) {
    const sx = 20 + i * 52 + (i % 2) * 11, sy = 16 + ((i * 37) % 120);
    if (Math.sin(tq * 4 + i * 1.7) > 0.1) { g.fillStyle = i % 2 ? '#ffffff' : '#fff2c8'; g.fillRect(sx - 4, sy - 1, 9, 2); g.fillRect(sx - 1, sy - 4, 2, 9); }
  }
  // 地平线渐变上的扫光与车轮倒影
  const fx = kit.getCached('s18_gifroadfx', 378, 44, (q) => {
    q.imageSmoothingEnabled = false;
    q.fillStyle = 'rgba(255,255,255,0.55)'; for (let i = 0; i < 30; i++) { const x = Math.floor(hash01(i, 5) * 378), y = 2 + Math.floor(hash01(i, 9) * 38); q.fillRect(x, y, 2 + Math.floor(hash01(i, 3) * 8), 1); }
  });
  g.drawImage(fx, 0, 340);
  for (let i = 0; i < 4; i++) { const gx = ((tq * 55 + i * 95) % 420) - 20; g.fillStyle = '#ffffff'; g.fillRect(gx, 346 + i * 7, 26, 1); g.fillStyle = '#ffe19a'; g.fillRect(gx + 12, 346 + i * 7 + 1, 10, 1); }
  g.restore();
  // 画鹈鹕：gx = (lx-240)/2, gy = (ly-116)/2
  g.save(); g.imageSmoothingEnabled = false;
  // pose 已被舞台按 -dx 平移（鹈鹕居中）；置顶小窗固定在屏幕上，这里把 dx 加回去，
  // 让动图内的鹈鹕仍落在 GIF 画框的原相对位置。
  g.translate(-120 + dx * 0.5, -58); g.scale(0.5, 0.5);
  drawGifRig(g, pose, tq);
  g.restore();
  // 强拍前的小闪光
  quantizeGif(g, GIF.sw, GIF.sh);
}

// ---------------------------------------------------------------------------
// 主渲染
// ---------------------------------------------------------------------------
function drawWindowDynamic(ctx, pose, tq, local, localQ, env, scroll = false, pinned = false) {
  const dx = scroll && Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
  // GIF frame: 最近邻放大
  const gifBuf = kit.getCached('s18_gifbuf', GIF.sw, GIF.sh, () => {});
  const gg = gifBuf.getContext('2d');
  drawGifFrame(gg, pose, tq, dx);
  ctx.save();
  if (scroll && !pinned) {
    // 卷轴进场段（local<3）：GIF 气泡（画框 + 动图 + 角标）作为“置顶小窗”以主角为中心固定在屏幕上；
    // 窗口、桌面与联系人栏等世界层仍随版块左移。dx=0 时与窗口原位置完全重合。
    // 钉屏段（local>=3）整窗已由 render 外层的 -dx 抵消，这里不能再平移，否则会双倍偏移。
    ctx.translate(-dx, 0);
    if (Math.abs(dx) > 0.75) {
      ctx.save();
      ctx.shadowColor = 'rgba(8,24,48,0.45)'; ctx.shadowBlur = 28; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 10;
      fillRoundRect(ctx, 232, 110, 774, 782, 8, '#eaf3ff');
      ctx.restore();
    }
  }
  if (scroll) {
    // 气泡外框：入场段在置顶后的屏幕原位重描；钉屏段整窗已在原位（外层 -dx），原位重描以保持与 local3 逐像素一致。
    fillRoundRect(ctx, 232, 110, 774, 782, 8, '#eaf3ff'); ctx.strokeStyle = '#7aa6da'; ctx.lineWidth = 2; ctx.stroke();
    fillRoundRect(ctx, 238, 114, 760, 772, 4, '#ffffff'); ctx.strokeStyle = '#a4c0df'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(gifBuf, GIF.x, GIF.y, GIF.w, GIF.h);
  ctx.imageSmoothingEnabled = true;
  // GIF 角标
  fillRoundRect(ctx, GIF.x + 6, GIF.y + 6, 186, 24, 5, 'rgba(10,22,54,0.82)');
  drawText(ctx, 'GIF', GIF.x + 15, GIF.y + 23, { size: 15, weight: '700', family: 'mono', color: '#ffd84a' });
  drawText(ctx, '动图 · 87 KB · 无限循环', GIF.x + 54, GIF.y + 22.5, { size: 12.5, family: 'hei', color: '#e8f4ff' });
  // 循环小灯
  const blinkOn = Math.floor(tq * 4) % 2 === 0;
  ctx.beginPath(); ctx.arc(GIF.x + 174, GIF.y + 18, 3.2, 0, TAU); ctx.fillStyle = blinkOn ? '#ff5f5f' : '#7a2a2a'; ctx.fill();
  // 2003 corner stamp
  fillRoundRect(ctx, GIF.x + GIF.w - 84, GIF.y + GIF.h - 26, 78, 20, 4, 'rgba(10,22,54,0.78)');
  drawText(ctx, '2003 · GIF', GIF.x + GIF.w - 45, GIF.y + GIF.h - 12, { size: 11.5, family: 'mono', color: '#ffe88a', align: 'center' });
  // 置顶提示小签（仅进场段动图小窗离开窗口原位时出现）
  if (scroll && !pinned && Math.abs(dx) > 24) {
    fillRoundRect(ctx, 838, 122, 148, 26, 6, 'rgba(255,243,170,0.95)'); ctx.strokeStyle = '#d7a33a'; ctx.lineWidth = 1.4; ctx.stroke();
    drawText(ctx, '置顶播放 · 跟随', 912, 140, { size: 13.5, weight: '700', family: 'hei', color: '#8a5a12', align: 'center', letterSpacing: 0.6 });
  }
  ctx.restore();

  // 对方正在输入的气泡：三个跳动的点
  for (let i = 0; i < 3; i++) {
    const on = (Math.floor(tq * 5) + i) % 3 === 0;
    ctx.beginPath(); ctx.arc(1126 + i * 9, 385, 3, 0, TAU); ctx.fillStyle = on ? '#2f8a2c' : 'rgba(47,138,44,0.25)'; ctx.fill();
  }
  // 输入框里的草稿 + 闪烁光标
  drawText(ctx, '哈哈哈这图我能笑一年', 214, 944, { size: 15, family: 'hei', color: '#1c2a40' });
  ctx.save(); ctx.font = '15px "Microsoft YaHei"'; const dw = ctx.measureText('哈哈哈这图我能笑一年').width; ctx.restore();
  if (Math.floor(tq * 4) % 2 === 0) { ctx.fillStyle = '#1c2a40'; ctx.fillRect(214 + dw + 4, 929, 1.8, 21); }
  // 输入框右下角小字
  drawText(ctx, '按 Enter 发送', 1142, 951, { size: 10.5, family: 'hei', color: '#a2b3c7', align: 'right' });

  // 窗口抖动！toast + motion sparks
  const shakeT = local - 3.0;
  if (shakeT >= 0 && shakeT < 0.62) {
    ctx.save();
    ctx.translate(1150, 158); ctx.rotate(-0.055 + Math.sin(tq * 50) * 0.015);
    const star = [];
    for (let i = 0; i < 28; i++) { const a = i / 28 * TAU - Math.PI / 2, rr = i % 2 ? 86 : 114; star.push([Math.cos(a) * rr * 1.25, Math.sin(a) * rr * 0.68]); }
    ctx.beginPath(); star.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
    ctx.fillStyle = '#fff07a'; ctx.fill(); ctx.strokeStyle = '#d2402c'; ctx.lineWidth = 4.5; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6; ctx.stroke();
    drawText(ctx, '窗口抖动！', 0, 10, { size: 30, weight: '700', family: 'hei', color: '#c5301e', align: 'center', letterSpacing: 2, shadowColor: '#ffffff', shadowBlur: 0, shadowOffsetX: 1.5, shadowOffsetY: 1.5 });
    ctx.restore();
  }
}

function render(ctx, t, env) {
  const start = env.seg.start;
  const local = t - start;
  const tq = quantizeTime(t, 10);
  const localQ = tq - start;
  const pose = computePose(tq);
  const scrollMode = Number.isFinite(env.scrollDx);
  const scrollDx = scrollMode ? env.scrollDx : 0;
  // 从 local=3 起整窗钉在 local3/dx0 的屏幕原位：场景坐标系里传 -dx 抵消舞台的 translate(dx)，
  // 桌面、窗口框、联系人、消息区、输入框、GIF 气泡与年代标题一起留在原地；下一幕 s19 沿分隔线
  // 从右侧左移覆盖进来（画面由舞台 clip 裁剪）。pose 仍带舞台的 -dx，GIF buffer 内照旧补 dx。
  const pinned = scrollMode && local >= 3;
  const pinShift = pinned ? -scrollDx : 0;
  const shakeT = local - (CUES.chatShake - start); // 3.0

  // 确定性窗口抖动（约 0.4s，随后完全恢复）
  let sx = 0, sy = 0;
  if (shakeT >= 0 && shakeT < 0.42) {
    const fr = Math.floor(shakeT * 25);
    const amp = Math.max(0, 1 - fr / 10.5);
    sx = (hash01(fr, 5, 3) - 0.5) * 2 * 21 * amp;
    sy = (hash01(fr, 9, 2) - 0.5) * 2 * 15 * amp;
  }

  const desktop = kit.getCached('s18_desktop_v2', 1778, 1000, (g) => drawDesktopCache(g));
  ctx.save();
  if (pinShift) ctx.translate(pinShift, 0);
  ctx.drawImage(desktop, LEFT, 0, 1778, 1000);

  const winCache = kit.getCached('s18_window_v6', 1778, 1000, (g) => drawWindowCache(g));
  ctx.save();
  ctx.translate(sx, sy);
  ctx.drawImage(winCache, LEFT, 0, 1778, 1000);
  // 动态内容（GIF、输入框文字、状态点、toast）
  drawWindowDynamic(ctx, pose, tq, local, localQ, env, scrollMode, pinned);
  // 抖动时在窗口四角画速度线
  if (shakeT >= 0 && shakeT < 0.42) {
    ctx.save(); ctx.globalCompositeOperation = 'source-over';
    const k = 1 - shakeT / 0.42;
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.5 * k + 0.15) + ')'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const yy = 150 + (i % 3) * 260;
      ctx.beginPath(); ctx.moveTo(side < 0 ? 14 : 1300, yy); ctx.lineTo(side < 0 ? -10 - i * 3 : 1324 + i * 3, yy + (i % 2 ? 18 : -14)); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();

  // 卷轴途中，窗口右上的“2000 年代”会随窗口滑出屏幕右缘；此时在屏幕右侧补一枚同样的年代签，
  // 让标题卡（中文名 + 英文名 + 年代）在本地 2.0–4.0s 始终完整可读。
  // 钉屏段整窗已在原位，不需要再补签（否则会随 -dx 被推到屏幕右侧）。
  if (!pinned && scrollMode && scrollDx > 170) {
    ctx.save();
    ctx.translate(-scrollDx, 0);
    drawText(ctx, '2000 年代', 1372, 79, { size: 21, weight: '700', family: 'hei', color: '#fff8b8', align: 'right', letterSpacing: 1.2, shadowColor: 'rgba(5,25,70,0.55)', shadowBlur: 0, shadowOffsetX: 1.5, shadowOffsetY: 1.5 });
    ctx.restore();
  }
  ctx.restore();
}

export default { id: 's18_chat', render };
