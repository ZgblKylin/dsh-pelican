/**
 * 版块 13 私有角色模块：桥上的路人（原画《呐喊》中呐喊者的再设计）与速度笔触、尖叫声波。
 * 路人重塑为蒙克《呐喊》式表现主义鬼影：苍白灰黄的拉长骷髅脸、空洞圆眼窝、
 * 长椭圆尖叫大嘴、苍白细长手指紧捂双颊、深蓝紫幽灵长袍与流动下摆，无写实五官/衣扣/裤鞋。
 * 路人是世界层坐标（随版卷动）；速度线跟随共享 pose（已平移 -dx）。
 */

import { TAU, clamp, lerp, smoothstep, sampleCatmullRom } from '../kit/index.js';
import { SC, FONT_SCREAM_ZH, ribbon, taper } from './scream-art.js';
import { FILM_CUES } from '../beat/timeline.js';

// 惊恐爆发的时刻与音频共用 FILM_CUES.scream.local（start 2.6 / peak 3.0 / end 3.8）。
const SCUE = FILM_CUES.scream.local;
const PEAK = SCUE.peak;

// 世界坐标锚点 1010：使 local 2.2 的入场帧里整只鬼影已基本进入画面，
// 同时 local 3.0 时与主角喙尖保持约 100 逻辑 px 的呼吸距离。
export const SCREAMER_X = 1010;
export const SCREAMER_BASE = 908;

const FONT_SCREAM_HAND = '"STXingkai","STKaiti","KaiTi","Noto Serif SC",serif';

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

function quadPts(a, ctrl, b, n = 10) {
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const u = i / (n - 1); const v = 1 - u;
    pts.push({ x: v * v * a.x + 2 * v * u * ctrl.x + u * u * b.x, y: v * v * a.y + 2 * v * u * ctrl.y + u * u * b.y });
  }
  return pts;
}

function traceClosed(c, pts) {
  if (!pts || pts.length < 3) return;
  c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i].x, pts[i].y);
  c.closePath();
}

function traceOpen(c, pts) {
  if (!pts || pts.length < 2) return;
  c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i].x, pts[i].y);
}

function ellipse(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); }

function wavePts(ctrl, local, amp, freq = 1.0, speed = 1.6, per = 8) {
  const base = sampleCatmullRom(ctrl, per, false);
  const n = base.length;
  return base.map((p, i) => {
    const u = i / Math.max(1, n - 1);
    const s = Math.sin(Math.PI * u);
    return { x: p.x + amp * s * Math.sin(u * Math.PI * 2 * freq + local * speed), y: p.y + amp * s * Math.cos(u * Math.PI * 2 * freq * 0.8 + local * speed * 0.8 + 0.7) };
  });
}

// ---------------------------------------------------------------------------
// 背景延展弧带：把鬼影与天空/桥栏的弯曲线条接在一起
// ---------------------------------------------------------------------------

function drawAura(c, local, scare) {
  const amp = 2.2 + 2.4 * scare;
  const arcs = [
    { ctrl: [{ x: -96, y: -212 }, { x: -126, y: -270 }, { x: -84, y: -342 }, { x: -24, y: -398 }, { x: 42, y: -409 }, { x: 100, y: -378 }, { x: 128, y: -318 }], w: 15, col: '#15283d', hi: '#3e6179', a: 0.92, freq: 1.05 },
    { ctrl: [{ x: -88, y: -246 }, { x: -112, y: -304 }, { x: -68, y: -364 }, { x: -4, y: -418 }, { x: 58, y: -416 }, { x: 108, y: -370 }, { x: 130, y: -308 }], w: 8, col: '#f0a132', hi: '#fbe29a', a: 0.9, freq: 0.9 },
    { ctrl: [{ x: -112, y: -184 }, { x: -136, y: -244 }, { x: -112, y: -306 }, { x: -72, y: -350 }], w: 6, col: '#ffe6a1', hi: null, a: 0.72, freq: 1.25 },
    { ctrl: [{ x: 64, y: -230 }, { x: 102, y: -244 }, { x: 124, y: -272 }, { x: 132, y: -308 }], w: 7, col: '#e9862b', hi: '#ffdc8c', a: 0.82, freq: 1.15 },
  ];
  for (let k = 0; k < arcs.length; k += 1) {
    const a = arcs[k];
    const pts = wavePts(a.ctrl, local, amp, a.freq, 1.6, 8);
    // 墨线压底 + 主色带 + 高光
    ribbon(c, pts, (u) => (a.w + (k < 2 ? 8 : 5.5)) * Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.42) + 0.6, '#0d1826', a.a * 0.92);
    ribbon(c, pts, (u) => a.w * Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.42) + 0.4, a.col, a.a);
    if (a.hi) ribbon(c, pts.map((p) => ({ x: p.x - 1.1, y: p.y - 1.5 })), (u) => a.w * 0.3 * Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.5), a.hi, a.a * 0.78);
  }
}

// ---------------------------------------------------------------------------
// 幽灵长袍（深蓝紫/蓝黑，波浪边、无纽扣无衣领）+ 下摆融入桥板
// ---------------------------------------------------------------------------

function robeControl(local, scare) {
  const sw = (k) => Math.sin(local * 2.3 + k) * (1.0 + 2.4 * scare);
  const s = scare;
  const cxr = (x) => (x > 88 ? 88 + (x - 88) * (0.35 + 0.65 * s) : x);
  const ctrl = [
    { x: -16, y: -236 }, { x: -46, y: -231 - 6 * s }, { x: -68 - 4 * s, y: -205 }, { x: -65 - 2 * s + sw(0) * 1.3, y: -162 },
    { x: -76 - 6 * s + sw(1) * 1.2, y: -118 }, { x: -94 - 10 * s + sw(2) * 1.5, y: -72 }, { x: -84 - 16 * s + sw(3) * 2.0, y: -26 },
    { x: -56 - 18 * s + sw(4) * 3.2, y: -37 + sw(5) * 2.0 }, { x: -21 - 4 * s + sw(6) * 3.2, y: -20 + sw(7) * 2.0 },
    { x: 13 + 6 * s + sw(8) * 3.2, y: -37 + sw(9) * 2.0 }, { x: 49 + 12 * s + sw(10) * 3.2, y: -23 + sw(11) * 2.0 },
    { x: 86 + 18 * s + sw(12) * 2.0, y: -37 + sw(13) * 2.0 }, { x: 114 + 48 * s + sw(14) * 2.0, y: -23 - 6 * s },
    { x: 82 + 14 * s + sw(15), y: -62 }, { x: 67 + 8 * s + sw(16), y: -112 }, { x: 57 + 2 * s + sw(17) * 1.2, y: -162 },
    { x: 64 + 4 * s + sw(18), y: -204 }, { x: 46, y: -231 - 6 * s }, { x: 16, y: -236 },
  ];
  return ctrl.map((q) => ({ x: cxr(q.x), y: q.y }));
}

function drawRobe(c, local, scare) {
  const ctrl = robeControl(local, scare);
  const pts = sampleCatmullRom(ctrl, 4, true);
  // 主色：上蓝紫 / 中深蓝 / 底蓝黑
  const g = c.createLinearGradient(-92, -240, 96, 0);
  g.addColorStop(0, '#29344f'); g.addColorStop(0.3, '#1b2b46'); g.addColorStop(0.58, '#1e2442'); g.addColorStop(0.82, '#0e182b'); g.addColorStop(1, '#080f1c');
  traceClosed(c, pts); c.fillStyle = g; c.fill();
  c.save(); traceClosed(c, pts); c.clip();
  // 长弧折痕：墨黑深沟 / 蓝紫高光 / 余烬橙边光
  const folds = [
    { ctrl: [{ x: -10, y: -232 }, { x: -25, y: -184 }, { x: -4, y: -132 }, { x: -18, y: -80 }, { x: 8, y: -26 }], w: 19, col: '#050b15', a: 0.82 },
    { ctrl: [{ x: -44, y: -226 }, { x: -54, y: -184 }, { x: -60, y: -138 }, { x: -72, y: -90 }, { x: -80, y: -42 }], w: 13, col: '#3c5a78', a: 0.78 },
    { ctrl: [{ x: 42, y: -220 }, { x: 49, y: -176 }, { x: 42, y: -132 }, { x: 50, y: -88 }, { x: 64, y: -40 }], w: 11, col: '#35556f', a: 0.68 },
    { ctrl: [{ x: 20, y: -228 }, { x: 33, y: -176 }, { x: 18, y: -122 }, { x: 36, y: -76 }, { x: 30, y: -32 }], w: 12, col: '#3d3a67', a: 0.6 },
    { ctrl: [{ x: -26, y: -212 }, { x: -38, y: -166 }, { x: -28, y: -120 }, { x: -44, y: -74 }, { x: -38, y: -32 }], w: 9, col: '#2c3d64', a: 0.62 },
    { ctrl: [{ x: 62, y: -212 }, { x: 72, y: -172 }, { x: 74, y: -128 }, { x: 92, y: -86 }, { x: 108, y: -42 }], w: 6, col: '#d98a4a', a: 0.56 },
    { ctrl: [{ x: -72, y: -198 }, { x: -86, y: -156 }, { x: -88, y: -110 }, { x: -104, y: -70 }, { x: -110, y: -36 }], w: 5, col: '#d98a4a', a: 0.36 },
    { ctrl: [{ x: 6, y: -210 }, { x: 2, y: -160 }, { x: 14, y: -112 }, { x: 0, y: -68 }, { x: 14, y: -34 }], w: 7, col: '#0a1426', a: 0.7 },
  ];
  for (let i = 0; i < folds.length; i += 1) {
    const f = folds[i];
    const sp = sampleCatmullRom(f.ctrl, 7, false).map((p, j, arr) => ({ x: p.x + Math.sin(local * 2.1 + j * 0.52 + i * 1.1) * (1.2 + 1.3 * scare) * Math.sin(Math.PI * j / (arr.length - 1)), y: p.y }));
    ribbon(c, sp, (u) => f.w * (0.35 + 0.65 * Math.sin(Math.PI * clamp(u * 0.86 + 0.05, 0, 1))), f.col, f.a);
  }
  // 肩窝与胸口的暗部
  ribbon(c, [{ x: -34, y: -230 }, { x: -6, y: -214 }, { x: 24, y: -224 }], (u) => 24 * Math.sin(Math.PI * clamp(u, 0, 1)), '#0a1322', 0.55);
  c.restore();
  // 墨线轮廓（略粗、圆滑流动）
  traceClosed(c, pts); c.strokeStyle = '#0a1524'; c.lineWidth = 6.2; c.lineJoin = 'round'; c.stroke();
  // 右侧冷光描边（让幽影从橙红背景中浮出来）
  traceClosed(c, pts.map((p) => ({ x: p.x - 1.8, y: p.y - 1.2 }))); c.strokeStyle = 'rgba(110,150,175,0.28)'; c.lineWidth = 2; c.stroke();
}

function drawHemWisps(c, local, scare) {
  const sw = (k) => Math.sin(local * 2.7 + k) * (2 + 2.5 * scare);
  const cxr = (x) => (x > 88 ? 88 + (x - 88) * (0.35 + 0.65 * scare) : x);
  const rawWisps = [
    { a: { x: 112 + 48 * scare, y: -24 - 6 * scare }, c: { x: 146 + 56 * scare, y: 4 + sw(0) }, b: { x: 182 + 58 * scare, y: -14 + sw(1) }, w: 23, col: '#111d31', hi: '#3c5f7c' },
    { a: { x: 92 + 30 * scare, y: -28 }, c: { x: 132 + 40 * scare, y: 12 + sw(2) }, b: { x: 165 + 40 * scare, y: 12 + sw(3) }, w: 15, col: '#1c2b47', hi: '#e4aa58' },
    { a: { x: -80 - 14 * scare, y: -24 }, c: { x: -112 - 22 * scare, y: 2 + sw(4) }, b: { x: -146 - 24 * scare, y: -12 + sw(5) }, w: 21, col: '#0f1b2f', hi: '#3f607b' },
    { a: { x: -52 - 18 * scare, y: -30 }, c: { x: -86 - 20 * scare, y: 10 + sw(6) }, b: { x: -112 - 22 * scare, y: 8 + sw(7) }, w: 14, col: '#1a2944', hi: '#cf9b61' },
    { a: { x: -8, y: -25 }, c: { x: -2, y: 6 + sw(8) }, b: { x: 20, y: 15 + sw(9) }, w: 14, col: '#111d31', hi: '#3c5f7c' },
    { a: { x: 44, y: -25 }, c: { x: 66, y: 8 + sw(10) }, b: { x: 92, y: 12 + sw(11) }, w: 12, col: '#17263f', hi: '#d5a361' },
  ];
  const wisps = rawWisps.map((w) => ({ ...w, a: { x: cxr(w.a.x), y: w.a.y }, c: { x: cxr(w.c.x), y: w.c.y }, b: { x: cxr(w.b.x), y: w.b.y } }));
  for (let i = 0; i < wisps.length; i += 1) {
    const w = wisps[i];
    const pts = quadPts(w.a, w.c, w.b, 11);
    ribbon(c, pts, (u) => (w.w + 7) * taper(u), '#0b1524', 0.92);
    ribbon(c, pts, (u) => w.w * taper(u), w.col, 0.96);
    ribbon(c, pts.map((p) => ({ x: p.x - 1, y: p.y - 1.8 })), (u) => w.w * 0.28 * taper(u), w.hi, 0.62);
  }
}

// ---------------------------------------------------------------------------
// 鬼影头部：苍白灰黄拉长骷髅脸 + 空洞圆眼窝 + 长椭圆尖叫大嘴
// ---------------------------------------------------------------------------

function drawHead(c, local, scare, shout, hrx, hry) {
  const N = [[0, -1.04], [0.42, -1.0], [0.82, -0.8], [0.99, -0.42], [0.99, 0.0], [0.86, 0.36], [0.62, 0.72], [0.32, 0.97], [0.04, 1.06], [-0.22, 1.02], [-0.5, 0.86], [-0.76, 0.56], [-0.93, 0.18], [-0.99, -0.18], [-0.92, -0.54], [-0.72, -0.82], [-0.38, -1.0]];
  const headPts = N.map(([ux, uy], i) => {
    const wob = 1 + (0.022 + 0.02 * scare) * Math.sin(i * 1.9 + local * 2.2) + 0.012 * Math.sin(i * 3.7 - local * 1.5);
    return { x: ux * hrx * wob, y: uy * hry * wob };
  });
  const outline = sampleCatmullRom(headPts, 5, true);
  // 苍白灰黄底：左上象牙高光 → 右下灰绿阴影
  const g = c.createLinearGradient(-hrx, -hry, hrx, hry);
  g.addColorStop(0, '#f4ecc6'); g.addColorStop(0.4, '#e9dfab'); g.addColorStop(0.72, '#c9c294'); g.addColorStop(1, '#94977c');
  traceClosed(c, outline); c.fillStyle = g; c.fill();
  c.save(); traceClosed(c, outline); c.clip();
  // 额头长弧亮带
  ribbon(c, quadPts({ x: -hrx * 0.64, y: -hry * 0.72 }, { x: -hrx * 0.18, y: -hry * 1.0 }, { x: hrx * 0.3, y: -hry * 0.86 }, 10), (u) => (15 - 5 * u) * taper(u) + 1.5, '#fff8d8', 0.58);
  // 右侧灰绿阴影大弧
  ribbon(c, [{ x: hrx * 0.58, y: -hry * 0.62 }, { x: hrx * 0.84, y: -hry * 0.15 }, { x: hrx * 0.66, y: hry * 0.32 }, { x: hrx * 0.24, y: hry * 0.74 }], (u) => (26 - 10 * u) * Math.sin(Math.PI * clamp(u, 0, 1)) + 3, '#76856f', 0.44);
  // 左颊阴影弧
  ribbon(c, [{ x: -hrx * 0.72, y: -hry * 0.28 }, { x: -hrx * 0.88, y: hry * 0.12 }, { x: -hrx * 0.52, y: hry * 0.56 }, { x: -hrx * 0.16, y: hry * 0.86 }], (u) => (21 - 8 * u) * Math.sin(Math.PI * clamp(u, 0, 1)) + 2, '#a59d78', 0.46);
  // 眼窝周围的暗影与颧骨下的凹陷（骷髅感）
  ellipse(c, -hrx * 0.4, -hry * 0.25, hrx * 0.33, hry * 0.25, -0.1); c.fillStyle = 'rgba(46,62,64,0.36)'; c.fill();
  ellipse(c, hrx * 0.3, -hry * 0.31, hrx * 0.27, hry * 0.22, 0.12); c.fillStyle = 'rgba(46,62,64,0.32)'; c.fill();
  ellipse(c, -hrx * 0.6, hry * 0.2, hrx * 0.16, hry * 0.2, 0.18); c.fillStyle = 'rgba(68,82,72,0.42)'; c.fill();
  ellipse(c, hrx * 0.55, hry * 0.24, hrx * 0.15, hry * 0.18, -0.15); c.fillStyle = 'rgba(68,82,72,0.38)'; c.fill();
  c.restore();
  // 墨线外轮廓
  traceClosed(c, outline); c.strokeStyle = '#0c1725'; c.lineWidth = 5.6; c.lineJoin = 'round'; c.stroke();
  // 额前 2 道愁纹
  const fr = 0.3 + 0.7 * scare;
  c.save(); c.strokeStyle = '#6d7261'; c.lineWidth = 3; c.lineCap = 'round'; c.globalAlpha = 0.42 * fr;
  c.beginPath(); c.moveTo(-hrx * 0.32, -hry * 0.73); c.quadraticCurveTo(-hrx * 0.05, -hry * 0.82, hrx * 0.24, -hry * 0.76); c.stroke();
  c.beginPath(); c.moveTo(-hrx * 0.18, -hry * 0.68); c.quadraticCurveTo(0, -hry * 0.74, hrx * 0.12, -hry * 0.7); c.stroke();
  c.restore();

  // ---- 深陷的圆形空洞眼窝（左右不对称）
  const eyeL = { x: -hrx * 0.4, y: -hry * 0.25 };
  const eyeR = { x: hrx * 0.3, y: -hry * 0.31 };
  const eyes = [
    { p: eyeL, rx: lerp(5.4, 14.2, scare), ry: lerp(6.4, 19.2, scare), dot: lerp(1.3, 2.8, scare) },
    { p: eyeR, rx: lerp(4.8, 11.6, scare), ry: lerp(5.8, 16.2, scare), dot: lerp(1.2, 2.3, scare) },
  ];
  for (const e of eyes) {
    // 眼眶淡影
    ellipse(c, e.p.x, e.p.y, e.rx * 1.65, e.ry * 1.5, 0); c.fillStyle = 'rgba(38,52,58,0.34)'; c.fill();
    // 空洞
    ellipse(c, e.p.x, e.p.y, e.rx, e.ry, 0); c.fillStyle = '#0a1320'; c.fill(); c.strokeStyle = '#1f3343'; c.lineWidth = 3; c.stroke();
    ellipse(c, e.p.x, e.p.y + e.ry * 0.08, e.rx * 0.72, e.ry * 0.74, 0); c.fillStyle = '#04090f'; c.fill();
    // 一点点惊惧的高光（不画瞳孔/睫毛/眉毛）
    c.fillStyle = '#fff4ce'; c.beginPath(); c.arc(e.p.x - e.rx * 0.28, e.p.y - e.ry * 0.34, e.dot, 0, TAU); c.fill();
    c.fillStyle = 'rgba(233,166,74,0.78)'; c.beginPath(); c.arc(e.p.x + e.rx * 0.26, e.p.y + e.ry * 0.24, e.dot * 0.48, 0, TAU); c.fill();
    // 眼袋弧线
    c.save(); c.strokeStyle = '#58665e'; c.lineWidth = 3.1; c.lineCap = 'round'; c.globalAlpha = 0.55 + 0.25 * scare;
    c.beginPath(); c.moveTo(e.p.x - e.rx * 1.15, e.p.y + e.ry * 1.05); c.quadraticCurveTo(e.p.x, e.p.y + e.ry * 1.62, e.p.x + e.rx * 1.15, e.p.y + e.ry * 1.0); c.stroke();
    c.restore();
  }
  // 无写实鼻子：只有两点细小的鼻孔裂痕
  c.save(); c.strokeStyle = '#5c665b'; c.lineWidth = 2.5; c.lineCap = 'round'; c.globalAlpha = 0.78;
  c.beginPath(); c.moveTo(-4.6, -hry * 0.03); c.quadraticCurveTo(-6.6, hry * 0.05, -3.4, hry * 0.06); c.stroke();
  c.beginPath(); c.moveTo(4.6, -hry * 0.03); c.quadraticCurveTo(6.6, hry * 0.05, 3.4, hry * 0.06); c.stroke();
  c.restore();

  // ---- 嘴：平静小弧线 → 长椭圆/椭圆洞般的大张尖叫嘴
  const mx = 0.8 + 1.6 * Math.sin(local * 1.1);
  const my = hry * (0.46 + 0.02 * shout);
  if (shout < 0.03) {
    // 平静时：一小段略下弯的线（旁观、有点无语）
    c.save(); c.strokeStyle = '#2c3330'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(mx - 11, my + 2); c.quadraticCurveTo(mx, my - 3, mx + 11, my + 2); c.stroke(); c.restore();
  } else {
    const mrx = lerp(7.2, 18.8, shout) * (0.9 + 0.16 * scare);
    const mry = lerp(3.4, 40, shout) * (1 + 0.035 * Math.sin(local * 19) * shout);
    c.save(); c.translate(mx, my); c.rotate(0.05 + 0.022 * Math.sin(local * 15) * shout);
    const MN = [[0, -1], [0.5, -0.88], [0.88, -0.48], [1.0, 0.02], [0.82, 0.56], [0.44, 0.9], [0, 1.05], [-0.42, 0.92], [-0.82, 0.58], [-1, 0.03], [-0.9, -0.46], [-0.52, -0.86]];
    const mp = MN.map(([ux2, uy2], i) => { const wob = 1 + 0.045 * Math.sin(i * 1.7 + local * 2.4) * shout; return { x: ux2 * mrx * wob, y: uy2 * mry * wob }; });
    const mo = sampleCatmullRom(mp, 5, true);
    traceClosed(c, mo); c.fillStyle = '#070c14'; c.fill();
    c.save(); traceClosed(c, mo); c.clip();
    const mg = c.createLinearGradient(0, -mry, 0, mry);
    mg.addColorStop(0, '#04070d'); mg.addColorStop(0.5, '#08101a'); mg.addColorStop(0.82, '#30201f'); mg.addColorStop(1, '#6f3a2a');
    c.fillStyle = mg; c.fillRect(-mrx - 4, -mry - 4, mrx * 2 + 8, mry * 2 + 8);
    // 内里的暖色余烬（喉嚨深处的一团暗橙，不画舌/牙/唇色）
    ellipse(c, 0, mry * 0.58, mrx * 0.56, mry * 0.3, 0); c.fillStyle = 'rgba(170,86,50,0.42)'; c.fill();
    ellipse(c, 0, -mry * 0.42, mrx * 0.66, mry * 0.26, 0); c.fillStyle = 'rgba(0,0,0,0.4)'; c.fill();
    c.restore();
    // 外缘：灰黄皮肉色（非唇色） + 墨线
    traceClosed(c, mo); c.strokeStyle = '#d6cb9e'; c.lineWidth = 6; c.lineJoin = 'round'; c.stroke();
    traceClosed(c, mo); c.strokeStyle = '#0c1622'; c.lineWidth = 3.6; c.stroke();
    // 嘴角的拉长皱纹（长弧，随惊叫出现）
    if (shout > 0.18) {
      c.save(); c.strokeStyle = '#5d675e'; c.lineCap = 'round'; c.globalAlpha = clamp((shout - 0.18) / 0.5, 0, 1) * 0.62;
      c.lineWidth = 3.2;
      for (const s of [-1, 1]) {
        c.beginPath(); c.moveTo(s * mrx * 1.1, -mry * 0.28); c.quadraticCurveTo(s * mrx * 1.7, -mry * 0.04, s * mrx * 1.84, mry * 0.28); c.stroke();
        c.beginPath(); c.moveTo(s * mrx * 1.04, mry * 0.3); c.quadraticCurveTo(s * mrx * 1.45, mry * 0.48, s * mrx * 1.35, mry * 0.78); c.stroke();
      }
      c.restore();
    }
    c.restore();
  }

  // ---- 头顶的几缕细发丝（随惊叫飞起、与背景弧线呼应）
  const lift = 0.25 + 0.75 * scare;
  const strands = [
    [{ x: -hrx * 0.3, y: -hry * 0.94 }, { x: -hrx * (0.62 + 0.18 * lift), y: -hry * (1.08 + 0.28 * lift) }, { x: -hrx * (0.9 + 0.62 * lift), y: -hry * (0.95 + 0.3 * lift) }],
    [{ x: -hrx * 0.04, y: -hry * 0.99 }, { x: -hrx * (0.14 + 0.04 * lift), y: -hry * (1.14 + 0.3 * lift) }, { x: -hrx * (0.3 + 0.24 * lift), y: -hry * (1.02 + 0.28 * lift) }],
    [{ x: hrx * 0.24, y: -hry * 0.92 }, { x: hrx * (0.46 + 0.08 * lift), y: -hry * (1.07 + 0.2 * lift) }, { x: hrx * (0.72 + 0.34 * lift), y: -hry * (0.97 + 0.22 * lift) }],
  ];
  for (let i = 0; i < strands.length; i += 1) {
    const s = strands[i]; const pts = quadPts(s[0], s[1], s[2], 10);
    ribbon(c, pts, (u) => 7.2 * taper(u), '#0d1a29', 0.92);
    ribbon(c, pts, (u) => 3.8 * taper(u), i % 2 === 0 ? '#35566a' : '#4a6370', 0.86);
  }
}

// ---------------------------------------------------------------------------
// 苍白细长手指 + 手掌（紧捂双颊/耳侧）
// ---------------------------------------------------------------------------

function drawHand(c, s, palm, theta, local, scare) {
  const fingerSpecs = [
    { bx: -11.2, by: -8, len: 36, bend: -11, w: 8.1 },
    { bx: -4.1, by: -12.5, len: 44, bend: -4.5, w: 8.7 },
    { bx: 3.3, by: -12.5, len: 48, bend: 1.2, w: 8.7 },
    { bx: 10.3, by: -8.5, len: 38, bend: 5.5, w: 7.9 },
  ];
  c.save();
  c.translate(palm.x, palm.y);
  c.rotate(theta);
  for (let i = 0; i < fingerSpecs.length; i += 1) {
    const f = fingerSpecs[i];
    const bend = f.bend * (0.62 + 0.38 * scare);
    const sway = Math.sin(local * 6.5 + i * 1.17 + s * 1.3) * (1.0 + 1.8 * scare);
    const a = { x: f.bx, y: f.by };
    const ctl = { x: f.bx + bend * 0.42 + sway * 0.38, y: f.by - f.len * 0.55 };
    const b = { x: f.bx + bend + sway, y: f.by - f.len * (0.9 + 0.1 * scare) };
    const pts = quadPts(a, ctl, b, 10);
    const wfn = (u) => f.w * (1 - 0.42 * u) * (0.68 + 0.32 * Math.sin(Math.PI * Math.min(1, u * 1.06 + 0.04)));
    ribbon(c, pts, (u) => wfn(u) + 4.4, '#0b1624', 1);
    ribbon(c, pts, wfn, '#e9dea9', 1);
    ribbon(c, pts.map((p) => ({ x: p.x - 1.2, y: p.y - 0.5 })), (u) => Math.max(0.7, wfn(u) * 0.27), '#fbf3cd', 0.62);
    ribbon(c, pts.map((p) => ({ x: p.x + 1.9, y: p.y + 0.7 })), (u) => Math.max(0.7, wfn(u) * 0.24), '#8b8868', 0.5);
    c.save(); c.fillStyle = '#e9dea9'; c.strokeStyle = '#0b1624'; c.lineWidth = 2.8; c.beginPath(); c.arc(b.x, b.y, Math.max(2.2, f.w * 0.29), 0, TAU); c.fill(); c.stroke(); c.restore();
  }
  // 拇指（在外侧，沿颧骨方向）
  {
    const a = { x: s * 11.5, y: 0 };
    const ctl = { x: s * 21 + Math.sin(local * 7 + s) * 1.2 * scare, y: -4 };
    const b = { x: s * 24, y: -16 };
    const pts = quadPts(a, ctl, b, 8);
    const wfn = (u) => 8.6 * (1 - 0.38 * u);
    ribbon(c, pts, (u) => wfn(u) + 4.4, '#0b1624', 1);
    ribbon(c, pts, wfn, '#e6dba5', 1);
    ribbon(c, pts.map((p) => ({ x: p.x - 1, y: p.y - 1 })), (u) => wfn(u) * 0.25, '#fbf3cd', 0.55);
    c.save(); c.fillStyle = '#e6dba5'; c.strokeStyle = '#0b1624'; c.lineWidth = 2.8; c.beginPath(); c.arc(b.x, b.y, 2.9, 0, TAU); c.fill(); c.stroke(); c.restore();
  }
  // 手掌（拉长的苍白椭圆，略小、露出更多脸颊）
  const pg = c.createLinearGradient(-14, -20, 14, 22);
  pg.addColorStop(0, '#f1e8b9'); pg.addColorStop(0.55, '#e2d6a1'); pg.addColorStop(1, '#a9a27c');
  ellipse(c, 0, -1, 14.3, 19.2, 0); c.fillStyle = pg; c.fill(); c.strokeStyle = '#0b1624'; c.lineWidth = 4.2; c.stroke();
  c.save(); c.strokeStyle = '#76765e'; c.lineWidth = 2; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-7.5, -8); c.quadraticCurveTo(0, -3.5, 7.5, -9); c.stroke();
  c.beginPath(); c.moveTo(-6.5, 3); c.quadraticCurveTo(0, 7.5, 8.5, 3); c.stroke();
  c.restore();
  c.restore();
}

// ---------------------------------------------------------------------------
// 入口：画桥上的路人并返回嘴部世界坐标（供声波/拟声词定位）
// ---------------------------------------------------------------------------

/**
 * 蒙克式鬼影：平静（小眼窝、小嘴、手垂身侧）→ 2.22–2.86 扭曲抬手 → 2.5–2.98 尖叫峰值。
 */
export function drawScreamer(c, local) {
  const scare = smoothstep(PEAK - 0.78, PEAK - 0.14, local);
  const shout = smoothstep(PEAK - 0.5, PEAK - 0.02, local) * (1 - 0.14 * smoothstep(PEAK + 1.3, PEAK + 1.9, local));
  const breathe = Math.sin(local * 2.0);
  const tremble = Math.sin(local * 29) * 0.65 + Math.sin(local * 41 + 1.2) * 0.35;
  const cx = SCREAMER_X + tremble * 1.5 * scare;
  const rot = 0.052 * scare + Math.sin(local * 17) * 0.007 * scare;
  c.save();
  c.translate(cx, SCREAMER_BASE);
  c.rotate(rot);
  c.lineJoin = 'round'; c.lineCap = 'round';

  // 1) 延展弧带（与天空/桥栏曲线融合）
  drawAura(c, local, scare);
  // 2) 幽灵长袍 + 下摆流苏
  drawRobe(c, local, scare);
  drawHemWisps(c, local, scare);

  // 3) 双袖与手的位置
  const hands = [];
  for (const s of [-1, 1]) {
    const shoulder = { x: s * 54, y: -232 - 4 * scare };
    const elbow = { x: s * lerp(78, 150, scare), y: lerp(-188, -250, scare) + Math.sin(local * 7 + s) * 2.2 * scare };
    const palm = { x: s * lerp(66, 53.5, scare) + Math.sin(local * 23 + s) * 1.0 * scare, y: lerp(-160, -299, scare) + Math.cos(local * 19 + s * 0.8) * 1.2 * scare };
    const wrist = { x: palm.x + s * 3, y: palm.y + 17 };
    // 袖子：肩→外张的肘→腕（深蓝紫，墨线包边）
    const sp = quadPts(shoulder, elbow, wrist, 14);
    ribbon(c, sp, (u) => (lerp(33, 20, u) + 7) * (0.82 + 0.18 * Math.sin(Math.PI * u)), '#08111f', 1);
    ribbon(c, sp, (u) => lerp(33, 20, u) * (0.82 + 0.18 * Math.sin(Math.PI * u)), '#1c304d', 1);
    ribbon(c, sp.map((p) => ({ x: p.x - s * 2.2, y: p.y - 1.8 })), (u) => lerp(9, 4, u) * (0.6 + 0.4 * Math.sin(Math.PI * u)), '#40627f', 0.72);
    ribbon(c, sp.map((p) => ({ x: p.x + s * 6, y: p.y + 1.6 })), (u) => lerp(8, 5, u) * (0.5 + 0.5 * Math.sin(Math.PI * u)), '#080e1b', 0.62);
    // 手腕处过渡的苍白袖口（不画衣领/扣子）
    const cuff = { x: lerp(wrist.x, palm.x, 0.55), y: lerp(wrist.y, palm.y, 0.55) };
    ellipse(c, cuff.x, cuff.y, 13.5, 11.5, Math.atan2(palm.y - wrist.y, palm.x - wrist.x) - Math.PI / 2); c.fillStyle = '#d9cfa0'; c.fill(); c.strokeStyle = '#0b1624'; c.lineWidth = 3.4; c.stroke();
    const theta = s * ((1 - scare) * Math.PI + 0.17 * scare) + s * Math.sin(local * 15 + s) * 0.02 * scare;
    hands.push({ s, palm, theta });
  }

  // 4) 头部（拉长的苍白骷髅脸）
  const hx = 1.5 + Math.sin(local * 1.6) * 1.6 * scare;
  const hy = -302 - 7 * scare + breathe * 1.3 * (1 - 0.5 * scare) + Math.sin(local * 19) * 1.0 * scare;
  const hrx = 39 + 7 * scare;
  const hry = 55 + 21 * scare;
  const tilt = -0.085 + 0.02 * Math.sin(local * 1.4) + 0.03 * Math.sin(local * 17) * scare;
  c.save(); c.translate(hx, hy); c.rotate(tilt);
  drawHead(c, local, scare, shout, hrx, hry);
  c.restore();

  // 5) 双手（压在双颊；从身侧旋转抬起）
  for (const h of hands) drawHand(c, h.s, h.palm, h.theta, local, scare);

  c.restore();

  // 嘴部中心的世界坐标（与上面 head 的 translate(hx,hy)+rotate(tilt) 及 figure rotate(rot) 一致）
  const mhx = 0.8 + 1.6 * Math.sin(local * 1.1);
  const mhy = hry * (0.46 + 0.02 * shout);
  const mLx = hx + mhx * Math.cos(tilt) - mhy * Math.sin(tilt);
  const mLy = hy + mhx * Math.sin(tilt) + mhy * Math.cos(tilt);
  return { x: cx + mLx * Math.cos(rot) - mLy * Math.sin(rot), y: SCREAMER_BASE + mLx * Math.sin(rot) + mLy * Math.cos(rot) };
}

// ---------------------------------------------------------------------------
// 声波：流动的节律弧线 + 手写拟声词（不盖主体）
// ---------------------------------------------------------------------------

/** 手写拟声词「啊～～！」：行楷字 + 两笔扭动手写波浪破折号 + 感叹号（含墨底 + 亮芯）。 */
function drawHandword(c, x, y, size, alpha, local) {
  if (alpha <= 0.004) return;
  c.save(); c.translate(x, y); c.globalAlpha = alpha; c.lineJoin = 'round'; c.lineCap = 'round';
  c.font = '700 ' + size + 'px ' + FONT_SCREAM_HAND; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  // 啊
  c.save(); c.translate(size * 0.52, 2 + Math.sin(local * 11) * 1.2); c.rotate(-0.1 + Math.sin(local * 9) * 0.022);
  c.strokeStyle = '#2a0c12'; c.lineWidth = 9; c.strokeText('啊', -size * 0.52, 0);
  c.fillStyle = '#ffe694'; c.fillText('啊', -size * 0.52, 0);
  c.fillStyle = 'rgba(255,255,255,0.24)'; c.fillText('啊', -size * 0.52 - 0.8, -0.8);
  c.restore();
  // 两笔扭动的波浪破折号（手写粉彩带）
  for (let d = 0; d < 2; d += 1) {
    const x0 = size * 1.02 + d * size * 0.47; const w = size * 0.4;
    const pts = [];
    for (let i = 0; i < 9; i += 1) { const u = i / 8; pts.push({ x: x0 + u * w, y: size * 0.03 + Math.sin(u * 5.6 + d * 1.5 + local * 10) * size * 0.04 + d * size * 0.04 }); }
    ribbon(c, pts, (u) => size * 0.2 * Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.36), '#2a0c12', 0.94 * alpha);
    ribbon(c, pts, (u) => size * 0.095 * Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.36), '#ffe694', 0.98 * alpha);
  }
  // ！
  c.save(); c.translate(size * 1.94, 0); c.rotate(0.13 + Math.sin(local * 9 + 1.1) * 0.024);
  c.strokeStyle = '#2a0c12'; c.lineWidth = 9; c.strokeText('！', 0, 0);
  c.fillStyle = '#ffe694'; c.fillText('！', 0, 0);
  c.fillStyle = 'rgba(255,255,255,0.24)'; c.fillText('！', -0.8, -0.8);
  c.restore();
  c.restore();
}

/** 声波弧 + 拟声词（世界坐标，在路人之后调用）。 */
export function drawScreamSound(c, mouth, local) {
  const shout = smoothstep(PEAK - 0.5, PEAK - 0.02, local) * (1 - 0.14 * smoothstep(PEAK + 1.3, PEAK + 1.9, local));
  if (shout <= 0.01) return;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  // 1) 流动的声波弧线：放在鬼影右侧的空处，从 r≈106 向外扩散（不压脸/手）
  for (let k = 0; k < 4; k += 1) {
    const raw = ((local - (PEAK - 0.45)) * 1.15 + k * 0.25) % 1; const uu = raw < 0 ? raw + 1 : raw;
    const r = 106 + uu * 108;
    const a = shout * (1 - uu) * 0.95;
    if (a < 0.03) continue;
    c.save(); c.globalAlpha = a; c.translate(mouth.x, mouth.y); c.rotate(-0.17);
    const th0 = -0.58; const th1 = 0.5;
    const pts = [];
    for (let i = 0; i <= 18; i += 1) {
      const th = th0 + (i / 18) * (th1 - th0);
      const rr = r + Math.sin(th * 7.2 + local * 7.5 + k * 1.4) * (1.8 + 2.4 * uu);
      pts.push({ x: Math.cos(th) * rr, y: Math.sin(th) * rr * 0.95 });
    }
    const wv = (u) => 0.28 + 0.72 * Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.42);
    ribbon(c, pts, (u) => (10.8 - 4.8 * uu) * wv(u), '#2a1115', a * 0.9);
    ribbon(c, pts, (u) => (6.6 - 2.8 * uu) * wv(u), '#ffe38a', a * 0.98);
    ribbon(c, pts.map((p) => ({ x: p.x, y: p.y - 1.2 })), (u) => (2.3 - 0.8 * uu) * wv(u), '#fff9db', a * 0.82);
    c.restore();
  }
  // 2) 手写拟声词：放在鬼影头顶右上方（不压脸/手）
  const pop = clamp((local - (PEAK - 0.45)) / 0.25, 0, 1);
  const scale = 0.72 + 0.28 * pop + 0.03 * Math.sin(local * 16);
  c.save();
  c.translate(mouth.x + 96, mouth.y - 196);
  c.scale(scale, scale);
  drawHandword(c, 0, 0, 58, shout * pop, local);
  c.restore();
  // 3) 头顶旁三笔手写惊叹号（弯弯的小逗号笔画）
  for (let i = 0; i < 3; i += 1) {
    const ang = -1.82 - i * 0.25 + Math.sin(local * 11 + i) * 0.08;
    const rr = 96 + i * 20 + 7 * Math.sin(local * 7 + i * 2);
    const px = mouth.x + Math.cos(ang) * rr; const py = mouth.y + Math.sin(ang) * rr * 0.86;
    const am = shout * (0.55 + 0.12 * i);
    c.save(); c.translate(px, py); c.rotate(ang + Math.PI / 2 + Math.sin(local * 9 + i) * 0.1); c.globalAlpha = am;
    const slip = []; for (let j = 0; j < 6; j += 1) { const u = j / 5; slip.push({ x: Math.sin(u * 3.2 + i) * 2.6, y: -15 + u * 19 }); }
    ribbon(c, slip, (u) => 7.5 * taper(u), '#2a1115', am * 0.9);
    ribbon(c, slip, (u) => 4.6 * taper(u), '#ffe38a', am * 0.95);
    c.fillStyle = '#2a1115'; c.beginPath(); c.arc(0, 11, 4.4, 0, TAU); c.fill();
    c.fillStyle = '#ffe38a'; c.beginPath(); c.arc(0, 11, 2.6, 0, TAU); c.fill();
    c.restore();
  }
  c.restore();
}

/** 速度笔触：从尾羽、后轮与地面拖出的长弧，跟随 pose（已平移 -dx，屏幕居中）。 */
export function drawScreamSpeed(c, pose, local) {
  const fade = smoothstep(0.06, 0.5, local) * (1 - smoothstep(5.4, 5.92, local));
  if (fade <= 0.01) return;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  const tails = pose.pelican.tailFeathers;
  // 从尾羽末端拖出的长弧：墨线压底 + 硫黄亮带 + 奶白高光
  for (let i = 0; i < 5; i += 1) {
    const f = tails[i];
    const x0 = f.tip.x + 4; const y0 = f.tip.y + 1 + i * 8;
    const len = 205 + 75 * Math.abs(Math.sin(i * 1.9 + 0.4)) + 20 * Math.sin(local * 6 + i * 1.3);
    const pts = []; for (let k = 0; k < 12; k += 1) { const u = k / 11; pts.push({ x: x0 - len * u, y: y0 + 18 * Math.sin(u * 3.4 + i * 1.1) * u + 7 * u }); }
    ribbon(c, pts.map((q) => ({ x: q.x, y: q.y + 2.6 })), (u) => (17 - i * 1.2) * taper(u), '#2b1319', fade * 0.5);
    ribbon(c, pts, (u) => (12 - i * 0.9) * taper(u), i % 2 === 0 ? '#fff1c0' : '#ffd56a', fade * (0.86 - i * 0.08));
    ribbon(c, pts.map((q) => ({ x: q.x, y: q.y - 2.4 })), (u) => 3.6 * taper(u), '#fffbe8', fade * 0.66);
  }
  // 后轮拖地的长擦痕
  const rw = pose.bike.rearWheel;
  for (let i = 0; i < 4; i += 1) {
    const y0 = rw.contact.y - 5 - i * 6;
    const len = 235 + 80 * Math.sin(i * 1.3 + 1.0) + 24 * Math.sin(local * 6.8 + i);
    const pts = []; for (let k = 0; k < 11; k += 1) { const u = k / 10; pts.push({ x: rw.center.x - 70 - len * u, y: y0 + 9 * Math.sin(u * 4 + i * 0.8) * u }); }
    if (i === 0) {
      ribbon(c, pts.map((q) => ({ x: q.x, y: q.y + 2.5 })), (u) => 12 * taper(u), '#2b1319', fade * 0.4);
      ribbon(c, pts, (u) => 8 * taper(u), '#ffd97b', fade * 0.78);
    } else {
      ribbon(c, pts, (u) => (8.5 - i) * taper(u), '#261513', fade * 0.5);
    }
  }
  // 前轮上方的两段风声
  for (let i = 0; i < 2; i += 1) {
    const pts = []; for (let k = 0; k < 9; k += 1) { const u = k / 8; pts.push({ x: 822 + i * 16 + 34 * Math.sin(u * 2.2) + 12 * Math.sin(local * 5 + i), y: 690 - i * 30 - u * 150 }); }
    ribbon(c, pts.map((q) => ({ x: q.x + 2.4, y: q.y + 2 })), (u) => 10 * taper(u), '#2b1319', fade * 0.42);
    ribbon(c, pts, (u) => 6.5 * taper(u), '#fff0bd', fade * 0.62);
  }
  c.restore();
}