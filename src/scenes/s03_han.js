/**
 * s03_han.js — 汉画像石拓片（约 100 年 · 东汉）
 * 浓墨捶拓的宣纸黑底：石花、凿痕与墨色微差；上下回纹边饰，阴刻飞鸟流云与金乌，
 * 减地平雕的轺车、马匹、执戟仪仗与幡旗出行队列。队列正中央，一只奋力蹬车的
 * 鹈鹕自行车毫无违和地混在其间。水墨工具包（宣纸底、墨线、飞白、印章）实际参与绘制。
 */
import * as kit from '../kit/index.js';
import * as ink from '../kit/ink.js';
import {
  computePose, spokeSegments, bodyPath, headPath, tailPath, wingPath, pouchPath,
  upperBillPath, lowerBillPath, featherPath, taperedRibbon,
} from '../rig/index.js';

const { seededRandom, traceSmooth, withAlpha, TAU, clamp, lerp, smoothstep, window01, drawText } = kit;
const LEFT = -3500 / 9, RIGHT = 12500 / 9, VIEW_W = RIGHT - LEFT, OX = -LEFT;
// 远景宽幅出血（覆盖卷轴边界进出场时的极端偏移）。
const FAR_L = -1030, FAR_R = 2150, FAR_W = FAR_R - FAR_L;
const PARALLAX = 0.38; // 远景屏幕速度 ≈ 0.38 × SCROLL_SPEED

// 拓片色盘：墨黑、宣纸白、淡墨、朱砂印泥
const H = {
  ink: '#0c0b09', deep: '#060605', paper: '#ece4cf', paperHi: '#f8f2e0', paperMid: '#d7ceb7', paperDim: '#b6ae99',
  seal: '#a73d2c', sealLt: '#c25941', gray: '#989079',
};
const WHITE = 'rgba(242,235,219,0.95)';
const WHITE_DIM = 'rgba(223,215,196,0.72)';
const DARK = 'rgba(12,11,9,0.93)';

// ---------------------------------------------------------------- deterministic helpers
function rnd(seed) { return seededRandom(seed); }
function jitterPts(pts, amp, seed) {
  const rng = seededRandom(seed);
  return pts.map(p => [p[0] + (rng() - 0.5) * 2 * amp, p[1] + (rng() - 0.5) * 2 * amp]);
}
function bboxOf(pts) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  return [x0, y0, x1 - x0, y1 - y0];
}
function seg3(a, b, seed, bend) {
  const rng = seededRandom(seed); const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  const k = (rng() - 0.5) * 2 * (bend === undefined ? 1.2 : bend);
  return [[a.x, a.y], [a.x + dx * 0.5 - dy / l * k, a.y + dy * 0.5 + dx / l * k], [b.x, b.y]];
}
function ringPts(cx, cy, r, seed, amp, n) {
  const rng = seededRandom(seed), pts = [], N = n || 28;
  for (let i = 0; i < N; i++) { const a = (i / N) * TAU, rr = r + (rng() - 0.5) * 2 * amp + Math.sin(a * 5 + seed) * 0.7; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
  return pts;
}
function whiteStroke(g, pts, w, seed, opt) {
  opt = opt || {};
  g.save(); g.lineCap = opt.cap || 'round'; g.lineJoin = 'round';
  const a = opt.alpha === undefined ? 0.95 : opt.alpha;
  const p = jitterPts(pts, opt.amp === undefined ? 1.0 : opt.amp, seed);
  g.beginPath(); traceSmooth(g, p, !!opt.closed, opt.tension === undefined ? 0.5 : opt.tension);
  g.strokeStyle = withAlpha(H.paper, a); g.lineWidth = w; g.stroke();
  g.restore();
}
function polyRound(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
function chipped(g, pts, fill, seed, wearN, tension, amp) {
  const j = jitterPts(pts, amp === undefined ? 1.3 : amp, seed);
  g.save();
  g.beginPath(); traceSmooth(g, j, true, tension === undefined ? 0.5 : tension); g.fillStyle = fill; g.fill(); g.clip();
  const b = bboxOf(j), rng = seededRandom(seed + 13);
  for (let i = 0; i < (wearN || 0); i++) {
    const x = b[0] + rng() * b[2], y = b[1] + rng() * b[3], r = 0.5 + rng() * 2.4;
    g.fillStyle = 'rgba(12,11,9,' + (0.25 + rng() * 0.45) + ')';
    g.beginPath(); g.ellipse(x, y, r * 1.5, r * 0.8, rng() * 3, 0, TAU); g.fill();
  }
  g.restore();
  return j;
}

// ---------------------------------------------------------------- cached rubbing base
const FAR_KEY = 's03_han_far_v9';       // 远景：墨拓纸底 + 石花凿痕 + 阴刻飞鸟流云
const MID_KEY = 's03_han_mid_v9';       // 中景：路纹 / 车马队列 / 回纹边饰 / 藏印折痕
const VIG_KEY = 's03_han_vignette_v9';  // 屏幕空间暗角

function hanCloud(g, cx, cy, s, seed, alpha) {
  g.save(); g.translate(cx, cy); g.scale(s, s); g.globalAlpha *= alpha;
  const c1 = [];
  for (let u = 0; u <= 1; u += 0.055) { const a = u * TAU * 1.45 + 2.3 + seed * 0.1, r = 27 * (1 - u * 0.88); c1.push([Math.cos(a) * r, Math.sin(a) * r]); }
  ink.inkStroke(g, c1, { color: H.paper, width: 4.4, alpha: 0.92, seed: seed + 3, wobble: 0.5, taper: true, passes: 1, step: 3 });
  const c2 = [[-18, 5], [-50, 14], [-86, 4], [-124, 15], [-158, 5], [-190, 11]];
  ink.inkStroke(g, c2, { color: H.paper, width: 4.0, alpha: 0.85, seed: seed + 9, wobble: 0.7, taper: true, passes: 1, step: 4 });
  const c3 = [];
  for (let u = 0; u <= 1; u += 0.08) { const a = u * TAU * 1.16 + 0.5, r = 15 * (1 - u * 0.82); c3.push([-50 + Math.cos(a) * r, -13 + Math.sin(a) * r]); }
  ink.inkStroke(g, c3, { color: H.paper, width: 3.2, alpha: 0.8, seed: seed + 17, wobble: 0.3, taper: true, passes: 1, step: 3 });
  ink.inkStroke(g, [[28, -12], [52, -22], [80, -14], [108, -22]], { color: H.paper, width: 3.2, alpha: 0.75, seed: seed + 25, wobble: 0.5, taper: true, passes: 1, step: 4 });
  g.restore();
}

function hanBird(g, x, y, s, dir, seed, alpha, filled) {
  g.save(); g.translate(x, y); g.scale(dir * s, s); g.globalAlpha *= alpha;
  const col = filled ? withAlpha(H.paper, 0.8) : 'rgba(0,0,0,0)';
  const lw = filled ? 2.2 : 3.0;
  g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = H.paper; g.lineWidth = lw;
  // tail streamers
  const tails = [[[-28, 2], [-64, 12], [-112, 4]], [[-28, 4], [-66, 22], [-104, 26]], [[-28, 0], [-58, -10], [-100, -14]]];
  for (const tl of tails) { g.beginPath(); g.moveTo(tl[0][0], tl[0][1]); g.quadraticCurveTo(tl[1][0], tl[1][1], tl[2][0], tl[2][1]); g.stroke(); }
  // far wing
  g.beginPath(); g.moveTo(2, -4); g.quadraticCurveTo(-20, -38, -44, -54); g.quadraticCurveTo(-22, -22, -8, 2); g.closePath();
  if (filled) { g.fillStyle = withAlpha(H.paper, 0.62); g.fill(); } g.stroke();
  // body
  g.beginPath(); g.ellipse(-4, 2, 26, 11, -0.14, 0, TAU); if (filled) { g.fillStyle = col; g.fill(); } g.stroke();
  // neck & head
  g.beginPath(); g.moveTo(18, -3); g.quadraticCurveTo(38, -18, 50, -22); g.lineTo(56, -14); g.quadraticCurveTo(40, -8, 22, 7); g.closePath(); if (filled) { g.fillStyle = col; g.fill(); } g.stroke();
  g.beginPath(); g.arc(53, -21, 5.4, 0, TAU); if (filled) g.fill(); g.stroke();
  g.beginPath(); g.moveTo(58, -23); g.lineTo(76, -18); g.lineTo(58, -16); g.closePath(); if (filled) { g.fill(); } else g.stroke();
  if (filled) { g.fillStyle = DARK; g.beginPath(); g.arc(55, -22, 1.4, 0, TAU); g.fill(); }
  // near wing — arched with five feather fingers
  const wpts = [[2, -4], [-6, -30], [-26, -56], [-42, -72], [-32, -50], [-48, -66], [-36, -40], [-52, -52], [-36, -28], [-48, -32], [-24, -10], [-8, 4]];
  g.beginPath(); g.moveTo(wpts[0][0], wpts[0][1]); for (let i = 1; i < wpts.length; i++) g.lineTo(wpts[i][0], wpts[i][1]); g.closePath();
  if (filled) { g.fillStyle = col; g.fill(); } g.stroke();
  if (filled) {
    g.strokeStyle = 'rgba(12,11,9,0.75)'; g.lineWidth = 1.7;
    for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(-2 - k * 4, -10 - k * 4); g.quadraticCurveTo(-16 - k * 5, -28 - k * 8, -34 - k * 2, -48 - k * 8); g.stroke(); }
  }
  g.restore();
}

function hanSunBird(g, cx, cy, r, seed) {
  g.save();
  g.strokeStyle = H.paper; g.lineWidth = 3.4; g.lineCap = 'round';
  g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke();
  g.lineWidth = 2.0; g.beginPath(); g.arc(cx, cy, r - 5.5, 0, TAU); g.stroke();
  for (let i = 0; i < 20; i++) { const a = i / 20 * TAU + 0.1, r1 = r + 5, r2 = r + (i % 2 ? 11 : 15); g.lineWidth = i % 2 ? 2.2 : 2.8; g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); g.stroke(); }
  // three-legged crow silhouette inside
  g.save(); g.translate(cx - 2, cy + 1); g.fillStyle = withAlpha(H.paper, 0.9);
  g.beginPath(); g.ellipse(0, 2, 16, 10, -0.18, 0, TAU); g.fill();
  g.beginPath(); g.arc(13, -8, 7, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(19, -10); g.lineTo(29, -6); g.lineTo(19, -4); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(-4, -2); g.quadraticCurveTo(-10, -20, -25, -27); g.quadraticCurveTo(-12, -15, -11, 4); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(-4, 0); g.quadraticCurveTo(0, -18, 8, -22); g.quadraticCurveTo(10, -10, 6, 2); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(-12, 4); g.lineTo(-29, -1); g.lineTo(-27, 7); g.lineTo(-14, 9); g.closePath(); g.fill();
  g.strokeStyle = withAlpha(H.paper, 0.9); g.lineWidth = 2.6; g.lineCap = 'round';
  for (const lx of [-5, 2, 6]) { g.beginPath(); g.moveTo(lx, 9); g.lineTo(lx + 3, 20); g.stroke(); }
  g.fillStyle = DARK; g.beginPath(); g.arc(14, -9, 1.8, 0, TAU); g.fill();
  g.restore();
  // small ring decoration around
  g.strokeStyle = 'rgba(236,228,207,0.5)'; g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, r - 11, 0.3, 2.4); g.stroke();
  g.restore();
}

function hanMeanderBand(g, y0, h) {
  g.save();
  g.fillStyle = 'rgba(8,7,6,0.95)'; g.fillRect(LEFT, y0, VIEW_W, h);
  g.strokeStyle = withAlpha(H.paper, 0.94); g.lineCap = 'square'; g.lineJoin = 'miter';
  g.lineWidth = 2.2; g.beginPath(); g.moveTo(LEFT, y0 + 4.2); g.lineTo(RIGHT, y0 + 4.2); g.moveTo(LEFT, y0 + h - 4.2); g.lineTo(RIGHT, y0 + h - 4.2); g.stroke();
  const unit = 52;
  for (let x = LEFT - 4, i = 0; x < RIGHT + unit; x += unit, i++) {
    const ux = x + 5, uy = y0 + 10, uw = unit - 10, uh = h - 20;
    const pts = [[0, 0], [uw, 0], [uw, uh], [uw * 0.2, uh], [uw * 0.2, uh * 0.28], [uw * 0.78, uh * 0.28], [uw * 0.78, uh * 0.68], [uw * 0.48, uh * 0.68], [uw * 0.48, uh * 0.5]];
    g.lineWidth = 3.1; g.beginPath();
    for (let j = 0; j < pts.length; j++) { const px = ux + pts[j][0], py = uy + pts[j][1]; if (j === 0) g.moveTo(px, py); else g.lineTo(px, py); }
    g.stroke();
    g.save(); g.translate(x + unit, y0 + h / 2); g.rotate(Math.PI / 4); g.fillStyle = withAlpha(H.paper, 0.78); g.fillRect(-2.8, -2.8, 5.6, 5.6); g.restore();
  }
  g.restore();
}

function hanRoad(g) {
  g.save();
  // slightly lighter ink ground
  g.fillStyle = 'rgba(38,35,28,0.5)'; g.fillRect(LEFT, 842, VIEW_W, 160);
  // speckled hatch in the ground
  const rng = seededRandom(2077);
  for (let i = 0; i < 520; i++) { const x = LEFT + rng() * VIEW_W, y = 846 + rng() * 108; g.strokeStyle = 'rgba(236,228,207,' + (0.08 + rng() * 0.2) + ')'; g.lineWidth = 1 + rng() * 1.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4 + rng() * 9, y - 1.4 + rng() * 2.8); g.stroke(); }
  for (let i = 0; i < 240; i++) { const x = LEFT + rng() * VIEW_W, y = 846 + rng() * 106; g.fillStyle = 'rgba(236,228,207,' + (0.14 + rng() * 0.35) + ')'; g.beginPath(); g.ellipse(x, y, 0.6 + rng() * 1.8, 0.5 + rng() * 1.0, 0, 0, TAU); g.fill(); }
  // main knife-cut ground line
  const lines = [[842, 4.6, 0.95, 2.2], [858, 2.2, 0.56, 1.6], [888, 3.0, 0.66, 2.6], [914, 2.0, 0.46, 1.8], [940, 2.6, 0.56, 2.6]];
  for (let li = 0; li < lines.length; li++) {
    const y0 = lines[li][0], w = lines[li][1], al = lines[li][2], amp = lines[li][3];
    const pts = [];
    for (let x = LEFT - 10; x <= RIGHT + 10; x += 22) pts.push([x, y0 + Math.sin(x * 0.021 + li * 1.7) * 2.4 + Math.sin(x * 0.083 + li) * 0.9]);
    g.save(); g.globalAlpha = al; g.strokeStyle = H.paper; g.lineWidth = w; g.lineCap = 'butt'; g.lineJoin = 'miter'; g.beginPath();
    for (let i = 0; i < pts.length; i++) { if (i === 0) g.moveTo(pts[i][0], pts[i][1]); else g.lineTo(pts[i][0], pts[i][1]); }
    g.stroke(); g.restore();
    // tiny notch ticks below the line
    g.strokeStyle = withAlpha(H.paper, 0.55); g.lineWidth = 1.6;
    for (let x = LEFT + 30 + li * 17; x < RIGHT; x += 74) { g.beginPath(); g.moveTo(x, y0 + 3.5); g.lineTo(x + 3, y0 + 3.5 + w + 3); g.stroke(); }
  }
  // vertical stone joints
  g.strokeStyle = withAlpha(H.paper, 0.43); g.lineWidth = 2.0;
  for (let x = LEFT + 60; x < RIGHT; x += 138) { const yy = 858; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + (rng() - 0.5) * 4, 884); g.stroke(); g.beginPath(); g.moveTo(x + 66, 892); g.lineTo(x + 66 + (rng() - 0.5) * 3, 910); g.stroke(); }
  // dry-brush sweeping strokes using the shared ink kit
  ink.feibaiStroke(g, [[LEFT + 20, 867], [LEFT + 330, 864], [LEFT + 640, 869], [LEFT + 960, 866], [LEFT + 1300, 868], [RIGHT - 20, 865]], { color: H.paper, width: 9, alpha: 0.36, seed: 51, wobble: 1.4, dry: 0.62, taper: true, step: 5 });
  ink.feibaiStroke(g, [[LEFT + 30, 928], [LEFT + 280, 924], [LEFT + 610, 930], [LEFT + 900, 925], [RIGHT - 60, 929]], { color: H.paper, width: 6.5, alpha: 0.3, seed: 79, wobble: 1.2, dry: 0.7, taper: true, step: 5 });
  g.restore();
}

function drawHanHorse(g, x, ground, s, dir, phase, seed, opts) {
  opts = opts || {};
  g.save(); g.translate(x, ground); g.scale(dir * s, s);
  const A = opts.alpha === undefined ? 0.86 : opts.alpha;
  const P = withAlpha(H.paper, A), Pd = withAlpha(H.paperDim, A * 0.86), D = 'rgba(12,11,9,0.92)';
  const bob = Math.sin(phase * 2 + seed * 0.13) * 2.2;
  // tail
  {
    const sw = Math.sin(phase + 0.4 + seed * 0.1) * 8;
    const tp = [{ x: -70, y: -146 + bob }, { x: -98, y: -162 + sw * 0.3 + bob }, { x: -128, y: -150 + sw * 0.8 + bob }, { x: -148, y: -112 + sw * 1.3 + bob }];
    taperedRibbon(g, tp, [24, 20, 14, 4], P, D, 2.4);
    g.strokeStyle = 'rgba(12,11,9,0.62)'; g.lineWidth = 1.8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-76, -148 + bob); g.quadraticCurveTo(-102, -158 + sw * 0.3 + bob, -132, -138 + sw * 0.9 + bob); g.stroke();
    g.beginPath(); g.moveTo(-74, -140 + bob); g.quadraticCurveTo(-96, -134 + bob, -126, -114 + sw * 1.2 + bob); g.stroke();
  }
  // legs
  const leg = (hx, hy, sw, lift, near) => {
    const kx = hx - 6 + sw * 10, ky = -62 - lift, fx = hx + sw * 24, fy = -5 - Math.max(0, lift - 5);
    g.save();
    taperedRibbon(g, [{ x: hx, y: hy }, { x: kx, y: ky }, { x: fx, y: fy }], [30, 17, 11], near ? P : Pd, D, 2.2);
    // hoof
    g.fillStyle = withAlpha(H.paperHi, A * 0.95); g.beginPath(); g.ellipse(fx + 2, fy + 1, 9, 4.5, 0.05, 0, TAU); g.fill();
    g.strokeStyle = D; g.lineWidth = 1.8; g.beginPath(); g.moveTo(fx - 4, fy - 2.4); g.lineTo(fx + 8, fy - 2.4); g.stroke();
    g.restore();
  };
  const s1 = Math.sin(phase), s2 = Math.sin(phase + Math.PI), s3 = Math.sin(phase + 1.65), s4 = Math.sin(phase + Math.PI + 1.65);
  leg(-60, -122, s2, Math.max(0, s2) * 18, false);
  leg(40, -124, s4, Math.max(0, s4) * 20, false);
  leg(-46, -122, s1, Math.max(0, s1) * 18, true);
  leg(34, -124, s3, Math.max(0, s3) * 22, true);
  // body
  const body = [[-68, -128 + bob], [-72, -154 + bob], [-52, -176 + bob], [-22, -184 + bob], [10, -182 + bob], [38, -174 + bob], [60, -156 + bob], [70, -134 + bob], [62, -112 + bob], [40, -102 + bob], [6, -98 + bob], [-28, -100 + bob], [-54, -110 + bob]];
  chipped(g, body, P, seed + 1, 30, 0.5, 1.4);
  g.strokeStyle = D; g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(42, -160 + bob); g.quadraticCurveTo(24, -132 + bob, 42, -108 + bob); g.stroke();
  g.beginPath(); g.moveTo(-66, -150 + bob); g.quadraticCurveTo(-38, -142 + bob, -44, -108 + bob); g.stroke();
  g.strokeStyle = 'rgba(12,11,9,0.5)'; g.lineWidth = 1.8;
  for (let i = 0; i < 6; i++) { const hx = -62 + i * 15; g.beginPath(); g.moveTo(hx, -168 + bob); g.lineTo(hx + 5, -152 + bob); g.stroke(); }
  for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-52 + i * 4, -128 + bob); g.lineTo(-42 + i * 4, -116 + bob); g.stroke(); }
  // neck + mane
  const neck = [[10, -164 + bob], [38, -172 + bob], [66, -196 + bob], [86, -216 + bob], [108, -214 + bob], [100, -196 + bob], [66, -162 + bob], [38, -138 + bob]];
  chipped(g, neck, P, seed + 2, 20, 0.5, 1.3);
  g.fillStyle = P; g.strokeStyle = D; g.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const u = i / 6, bx = lerp(22, 88, u), by = lerp(-174, -222, u) + bob;
    g.beginPath(); g.moveTo(bx - 7, by + 7); g.lineTo(bx - 15 - u * 5, by - 13 - u * 4); g.lineTo(bx + 6, by - 2); g.closePath(); g.fill(); g.stroke();
  }
  // harness
  g.strokeStyle = D; g.lineWidth = 3;
  g.beginPath(); g.moveTo(28, -164 + bob); g.quadraticCurveTo(52, -190 + bob, 78, -210 + bob); g.stroke();
  g.beginPath(); g.moveTo(40, -140 + bob); g.lineTo(70, -172 + bob); g.stroke();
  // head
  g.save(); g.translate(100, -231 + bob); g.rotate(0.42 + Math.sin(phase + 0.4) * 0.035);
  g.fillStyle = P; g.strokeStyle = D; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(-12, -20); g.lineTo(-17, -37); g.lineTo(-2, -24); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(0, -23); g.lineTo(2, -38); g.lineTo(10, -20); g.closePath(); g.fill(); g.stroke();
  const head = [[-22, -18], [2, -25], [24, -15], [42, -2], [50, 9], [44, 18], [30, 19], [12, 9], [-6, 14], [-22, 8]];
  chipped(g, head, P, seed + 3, 14, 0.5, 1.1);
  g.strokeStyle = D; g.lineWidth = 2.4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(33, 16); g.lineTo(47, 10); g.stroke();
  g.beginPath(); g.arc(35, 3, 2.2, 0.2, 4.6); g.stroke();
  g.fillStyle = D; g.beginPath(); g.ellipse(4, -6, 4.6, 3.1, -0.2, 0, TAU); g.fill();
  g.fillStyle = 'rgba(247,241,223,0.8)'; g.beginPath(); g.arc(3, -7, 1.2, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(-6, -13); g.quadraticCurveTo(8, -18, 20, -9); g.stroke();
  g.beginPath(); g.moveTo(22, -14); g.lineTo(30, 18); g.moveTo(36, -4); g.lineTo(33, 18); g.stroke();
  g.restore();
  // reins (to a hand given in horse-local coordinates)
  if (opts.rein) {
    const rx = 100 + 26 * Math.cos(0.42) - 2 * Math.sin(0.42), ry = -231 + bob + 26 * Math.sin(0.42) + 2 * Math.cos(0.42);
    g.strokeStyle = withAlpha(H.paperHi, A * 0.82); g.lineWidth = 2.4; g.beginPath(); g.moveTo(rx, ry); g.quadraticCurveTo(opts.rein[0] + 60, Math.min(-226, opts.rein[1]) + bob, opts.rein[0], opts.rein[1]); g.stroke();
  }
  // rider
  if (opts.rider) {
    taperedRibbon(g, [{ x: -12, y: -178 + bob }, { x: 4, y: -156 + bob }, { x: -6, y: -118 + bob }], [22, 17, 12], P, D, 2.4);
    g.fillStyle = P; g.strokeStyle = D; g.lineWidth = 2.4; g.beginPath(); g.ellipse(0, -113 + bob, 14, 6, 0.1, 0, TAU); g.fill(); g.stroke();
    const torso = [[-28, -176 + bob], [-36, -214 + bob], [-22, -240 + bob], [4, -244 + bob], [16, -222 + bob], [10, -180 + bob]];
    chipped(g, torso, P, seed + 7, 10, 0.45, 1.2);
    g.strokeStyle = D; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(-20, -230 + bob); g.quadraticCurveTo(-4, -206 + bob, -8, -184 + bob); g.moveTo(0, -232 + bob); g.quadraticCurveTo(6, -210 + bob, 2, -188 + bob); g.stroke();
    taperedRibbon(g, [{ x: 6, y: -226 + bob }, { x: 28, y: -206 + bob }, { x: 44, y: -200 + bob }], [14, 11, 8], P, D, 2.2);
    g.fillStyle = P; g.beginPath(); g.arc(46, -200 + bob, 5.5, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = P; g.beginPath(); g.arc(0, -260 + bob, 13, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = withAlpha(H.paperHi, A); g.beginPath(); g.moveTo(-14, -268 + bob); g.lineTo(-10, -281 + bob); g.lineTo(12, -281 + bob); g.lineTo(15, -268 + bob); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = D; g.beginPath(); g.arc(5, -259 + bob, 1.8, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(7, -254 + bob); g.lineTo(11, -252 + bob); g.stroke();
    const bitX = 100 + 26 * Math.cos(0.42) - 2 * Math.sin(0.42), bitY = -231 + bob + 26 * Math.sin(0.42) + 2 * Math.cos(0.42);
    g.strokeStyle = withAlpha(H.paperHi, 0.86); g.lineWidth = 2.2; g.beginPath(); g.moveTo(48, -200 + bob); g.quadraticCurveTo(72, -224 + bob, bitX, bitY); g.stroke();
  }
  g.restore();
}

function drawHanChariot(g, x, ground, s, dir, t, seed) {
  g.save(); g.translate(x, ground); g.scale(dir * s, s);
  const A = 0.86, P = withAlpha(H.paper, A), D = 'rgba(12,11,9,0.92)';
  const phase = t * 5.4 + seed * 0.01;
  // shafts behind the horse
  taperedRibbon(g, [{ x: 22, y: -104 }, { x: 96, y: -118 }, { x: 178, y: -144 }], [11, 10, 8], P, D, 2.2);
  // the horse
  drawHanHorse(g, 178, 0, 1.0, 1, phase, seed + 5, { alpha: A, rein: [-88, -206] });
  // wheel
  const wx = 2, wy = -62, R = 62, wa = phase * 2.05;
  g.save(); g.fillStyle = 'rgba(8,7,6,0.88)'; g.beginPath(); g.arc(wx, wy, R + 6, 0, TAU); g.fill(); g.restore();
  g.strokeStyle = P; g.lineWidth = 11; g.beginPath(); g.arc(wx, wy, R - 3, 0, TAU); g.stroke();
  g.strokeStyle = 'rgba(12,11,9,0.9)'; g.lineWidth = 4; g.beginPath(); g.arc(wx, wy, R - 3, 0, TAU); g.stroke();
  g.strokeStyle = P; g.lineWidth = 3.6; g.beginPath(); g.arc(wx, wy, R - 13, 0, TAU); g.stroke();
  g.lineWidth = 2.6;
  for (let i = 0; i < 14; i++) { const a = wa + i * TAU / 14; g.beginPath(); g.moveTo(wx + Math.cos(a) * 10, wy + Math.sin(a) * 10); g.lineTo(wx + Math.cos(a) * (R - 14), wy + Math.sin(a) * (R - 14)); g.stroke(); }
  g.fillStyle = P; g.beginPath(); g.arc(wx, wy, 11, 0, TAU); g.fill(); g.fillStyle = H.ink; g.beginPath(); g.arc(wx, wy, 4.2, 0, TAU); g.fill();
  // cab
  const cab = [[-82, -122], [-76, -170], [36, -176], [56, -146], [52, -104], [-64, -98]];
  chipped(g, cab, P, seed + 21, 24, 0.35, 1.3);
  g.strokeStyle = D; g.lineWidth = 2.6; g.lineJoin = 'round';
  g.strokeRect(-64, -158, 42, 24);
  g.fillStyle = 'rgba(10,9,8,0.9)'; g.fillRect(-62, -156, 38, 20);
  g.strokeStyle = D; g.lineWidth = 2.4;
  g.beginPath(); g.arc(-32, -112, 6, 0.3, 5.6); g.stroke(); g.beginPath(); g.arc(-12, -108, 6, 2.2, 7.4); g.stroke();
  for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(42 + i * 2, -154 + i * 8); g.lineTo(50 + i * 2, -148 + i * 8); g.stroke(); }
  // passengers
  for (const px of [-42, -12]) {
    g.fillStyle = P; g.strokeStyle = D; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(px - 13, -160); g.quadraticCurveTo(px - 18, -188, px - 4, -196); g.quadraticCurveTo(px + 14, -196, px + 13, -160); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.arc(px, -206, 11, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = withAlpha(H.paperHi, A); g.beginPath(); g.moveTo(px - 12, -214); g.lineTo(px - 7, -225); g.lineTo(px + 10, -225); g.lineTo(px + 13, -214); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = D; g.beginPath(); g.arc(px + 4, -206, 1.6, 0, TAU); g.fill();
  }
  // canopy pole & umbrella
  g.strokeStyle = P; g.lineWidth = 5.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(18, -170); g.lineTo(12, -292); g.stroke();
  g.strokeStyle = 'rgba(12,11,9,0.85)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(18, -170); g.lineTo(12, -292); g.stroke();
  const dome = [];
  for (let i = 0; i <= 16; i++) { const u = i / 16; dome.push([-86 + u * 206, -270 - Math.sin(u * Math.PI) * 46 + Math.abs(u - 0.5) * 8]); }
  g.beginPath(); traceSmooth(g, dome, false, 0.5);
  for (let i = 1; i <= 6; i++) { const ex = 120 - i * 34.5; g.quadraticCurveTo(ex + 16, -262, ex, -268); }
  g.closePath(); g.fillStyle = P; g.fill(); g.strokeStyle = D; g.lineWidth = 2.6; g.stroke();
  g.strokeStyle = 'rgba(12,11,9,0.65)'; g.lineWidth = 1.9;
  for (let i = 1; i < 6; i++) { const ex = -86 + i * 34.3; g.beginPath(); g.moveTo(12, -292); g.quadraticCurveTo((12 + ex) / 2, -295, ex, -274); g.stroke(); }
  for (const tx of [-84, 120]) {
    const sway = Math.sin(t * 3 + tx) * 5;
    g.strokeStyle = P; g.lineWidth = 2.6; g.beginPath(); g.moveTo(tx, -262); g.quadraticCurveTo(tx + sway, -250, tx + sway * 1.4, -234); g.stroke();
    g.fillStyle = P; g.beginPath(); g.ellipse(tx + sway * 1.4, -228, 3.4, 8, 0.2, 0, TAU); g.fill();
  }
  g.restore();
}

function drawHanFootman(g, x, ground, s, dir, t, seed, fd) {
  const fdir = fd === undefined ? -1 : fd;
  g.save(); g.translate(x, ground); g.scale(dir * s, s);
  const P = withAlpha(H.paper, 0.86), D = 'rgba(12,11,9,0.9)';
  g.lineCap = 'round'; g.lineJoin = 'round';
  // legs
  taperedRibbon(g, [{ x: -6, y: -72 }, { x: -16, y: -34 }, { x: -20, y: -2 }], [20, 16, 11], P, D, 2.2);
  taperedRibbon(g, [{ x: 6, y: -72 }, { x: 14, y: -34 }, { x: 20, y: -2 }], [20, 16, 11], P, D, 2.2);
  // robe
  chipped(g, [[-16, -148], [16, -150], [24, -108], [26, -68], [-26, -68], [-22, -108]], P, seed + 2, 10, 0.4, 1.2);
  g.strokeStyle = D; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-2, -144); g.lineTo(0, -70); g.moveTo(8, -144); g.lineTo(12, -74); g.stroke();
  g.fillStyle = D; g.fillRect(-22, -112, 46, 6);
  // head + cap
  g.fillStyle = P; g.strokeStyle = D; g.lineWidth = 2.2; g.beginPath(); g.arc(0, -164, 12, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = P; g.beginPath(); g.moveTo(-12, -172); g.lineTo(-7, -185); g.lineTo(9, -185); g.lineTo(13, -172); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = D; g.beginPath(); g.arc(4, -164, 1.7, 0, TAU); g.fill();
  // pole & halberd finial
  g.strokeStyle = P; g.lineWidth = 4.8; g.beginPath(); g.moveTo(-40, 2); g.lineTo(-36, -256); g.stroke();
  g.strokeStyle = D; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-40, 2); g.lineTo(-36, -256); g.stroke();
  g.fillStyle = P; g.strokeStyle = D; g.lineWidth = 2; g.beginPath(); g.moveTo(-36, -256); g.lineTo(-27, -270); g.lineTo(-36, -286); g.lineTo(-45, -270); g.closePath(); g.fill(); g.stroke();
  // arm to the pole
  taperedRibbon(g, [{ x: 12, y: -138 }, { x: 26, y: -120 }, { x: -30, y: -124 }], [14, 12, 9], P, D, 2.2);
  // trailing swallow-tail pennant
  const L = 96, up = [], dn = [];
  for (let i = 0; i <= 12; i++) { const u = i / 12; const wv = Math.sin(t * 4.2 + u * 5.0 + seed * 0.2) * 7 * u; up.push([-36 + fdir * u * L, -250 + u * 6 + wv]); dn.push([-36 + fdir * u * L, -206 + u * 8 + wv * 0.85]); }
  g.beginPath(); g.moveTo(up[0][0], up[0][1]); for (let i = 1; i < up.length; i++) g.lineTo(up[i][0], up[i][1]);
  g.lineTo(-36 + fdir * (L + 14), -227); g.lineTo(dn[dn.length - 1][0], dn[dn.length - 1][1]);
  for (let i = dn.length - 2; i >= 0; i--) g.lineTo(dn[i][0], dn[i][1]); g.closePath();
  g.fillStyle = P; g.fill(); g.strokeStyle = D; g.lineWidth = 2.2; g.stroke();
  g.strokeStyle = 'rgba(12,11,9,0.55)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-36 + fdir * 6, -238); g.quadraticCurveTo(-36 + fdir * 42, -238 + Math.sin(t * 4.2 + 1.5) * 5, -36 + fdir * 82, -235); g.stroke();
  g.beginPath(); g.moveTo(-36 + fdir * 6, -220); g.quadraticCurveTo(-36 + fdir * 42, -218 + Math.sin(t * 4.2 + 2.4) * 5, -36 + fdir * 82, -217); g.stroke();
  // tassel
  const sw2 = Math.sin(t * 3.1 + seed) * 4;
  g.strokeStyle = P; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-40, -206); g.quadraticCurveTo(-44 + sw2, -190, -38 + sw2 * 1.4, -176); g.stroke();
  g.restore();
}

function drawHanProcession(g, t) {
  // left group (outrider → standard-bearer → canopy chariot), ending just before the pelican's rear wheel
  drawHanHorse(g, -296, 842, 0.8, 1, t * 5.4 + 0.4, 610, { alpha: 0.84, rider: true });
  drawHanFootman(g, -76, 842, 0.78, 1, t, 620, -1);
  drawHanChariot(g, 22, 842, 0.74, 1, t, 630);
  // right group (outrider → canopy chariot → standard-bearer with a right-streaming pennant)
  drawHanHorse(g, 930, 842, 0.81, 1, t * 5.4 + 1.3, 640, { alpha: 0.84, rider: true });
  drawHanChariot(g, 1082, 842, 0.72, 1, t, 650);
  drawHanFootman(g, 1344, 842, 0.73, 1, t + 0.3, 660, 1);
}

// 远景宽幅层：墨拓纸底、石花凿痕与阴刻飞鸟流云（慢速视差）；两侧出血区延续云气与飞鸟。
function buildHanFar(g) {
  g.save(); g.translate(-FAR_L, 0);
  // 1) dark xuan paper with the shared ink kit
  ink.xuanPaper(g, FAR_L, 0, FAR_W, 1000, { tone: '#1d1b16', shade: '#11100d', fiber: '#9b917b', seed: 33, grain: 0.75, mottle: 0.7, vignette: 0 });
  // uneven ink rubs
  for (let i = 0; i < 29; i++) {
    const rg = seededRandom(300 + i);
    ink.inkBlob(g, FAR_L + rg() * FAR_W, rg() * 1000, 120 + rg() * 190, 40 + rg() * 70, { color: i % 3 === 0 ? '#454137' : '#050504', alpha: 0.11 + rg() * 0.1, seed: 400 + i, layers: 2, soft: 0.6, rot: (rg() - 0.5) * 0.5 });
  }
  // 2) stone-flower speckles, flaws, chisel-mark flecks
  const rng = seededRandom(777);
  for (let i = 0; i < 4290; i++) {
    const x = FAR_L + rng() * FAR_W, y = rng() * 1000, r = 0.35 + rng() * rng() * 2.4;
    g.fillStyle = 'rgba(236,228,207,' + (0.12 + rng() * 0.52) + ')';
    g.beginPath(); g.ellipse(x, y, r, r * (0.5 + rng() * 0.7), rng() * 3, 0, TAU); g.fill();
  }
  for (let i = 0; i < 125; i++) { // little clusters of 石花
    const cx = FAR_L + rng() * FAR_W, cy = rng() * 1000;
    for (let j = 0; j < 6 + rng() * 9; j++) { g.fillStyle = 'rgba(236,228,207,' + (0.2 + rng() * 0.45) + ')'; g.beginPath(); g.arc(cx + (rng() - 0.5) * 28, cy + (rng() - 0.5) * 22, 0.5 + rng() * 1.7, 0, TAU); g.fill(); }
  }
  for (let i = 0; i < 1000; i++) {
    const x = FAR_L + rng() * FAR_W, y = rng() * 1000, len = 3 + rng() * 12, ang = (rng() - 0.5) * 1.8;
    g.strokeStyle = 'rgba(236,228,207,' + (0.07 + rng() * 0.2) + ')'; g.lineWidth = 0.8 + rng() * 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke();
  }
  for (let i = 0; i < 750; i++) { const x = FAR_L + rng() * FAR_W, y = rng() * 1000; g.fillStyle = 'rgba(0,0,0,' + (0.2 + rng() * 0.3) + ')'; g.beginPath(); g.arc(x, y, 0.5 + rng() * 1.6, 0, TAU); g.fill(); }
  // 3) far layer: cloud scrolls, flying birds, sun crow（原版全部元素 + 出血区新增）
  hanCloud(g, -286, 176, 1.06, 11, 0.8);
  hanCloud(g, -110, 352, 0.82, 19, 0.72);
  hanCloud(g, 356, 268, 0.9, 27, 0.75);
  hanCloud(g, 610, 262, 0.82, 35, 0.7);
  hanCloud(g, 862, 286, 0.86, 43, 0.72);
  hanCloud(g, 1076, 128, 0.78, 51, 0.68);
  hanCloud(g, 742, 146, 0.68, 59, 0.6);
  hanSunBird(g, 1238, 204, 40, 71);
  hanBird(g, 560, 196, 0.86, 1, 81, 0.82, true);
  hanBird(g, 836, 128, 0.72, 1, 83, 0.7, true);
  hanBird(g, 1032, 386, 0.62, 1, 85, 0.64, false);
  hanBird(g, -160, 232, 0.76, 1, 87, 0.68, true);
  hanBird(g, 324, 380, 0.6, 1, 89, 0.56, false);
  hanBird(g, 1192, 330, 0.66, 1, 91, 0.62, false);
  // 左侧出血区
  hanCloud(g, -520, 210, 1.0, 93, 0.78);
  hanCloud(g, -660, 388, 0.8, 95, 0.7);
  hanCloud(g, -470, 432, 0.7, 97, 0.62);
  hanSunBird(g, -790, 300, 32, 73);
  hanBird(g, -560, 304, 0.78, 1, 101, 0.7, true);
  hanBird(g, -650, 196, 0.62, 1, 103, 0.6, false);
  hanBird(g, -460, 514, 0.56, 1, 105, 0.54, false);
  // 右侧出血区
  hanCloud(g, 1490, 214, 0.94, 111, 0.74);
  hanCloud(g, 1650, 380, 0.82, 113, 0.68);
  hanCloud(g, 1830, 188, 0.9, 115, 0.7);
  hanCloud(g, 1980, 400, 0.8, 117, 0.62);
  hanCloud(g, 1450, 470, 0.66, 119, 0.58);
  hanSunBird(g, 1960, 292, 34, 75);
  hanBird(g, 1560, 150, 0.72, 1, 121, 0.68, true);
  hanBird(g, 1700, 300, 0.64, 1, 123, 0.62, false);
  hanBird(g, 1880, 262, 0.78, 1, 125, 0.68, true);
  hanBird(g, 1760, 470, 0.55, 1, 127, 0.52, false);
  hanBird(g, 2010, 160, 0.62, 1, 129, 0.58, false);
  g.restore();
}

// 中景叠层：石质路纹、车马出行队列、上下回纹边饰、藏印与折痕（1.0× 世界坐标）。
function buildHanMid(g) {
  g.save(); g.translate(OX, 0);
  // 4) road: knife-cut stone layers
  hanRoad(g);
  // 5) procession of carriages and riders
  drawHanProcession(g, 0.3);
  // 6) top & bottom fretwork / cloud borders
  hanMeanderBand(g, 0, 48);
  g.save(); g.translate(0, 1000); g.scale(1, -1); hanMeanderBand(g, 0, 46); g.restore();
  // 7) second pass of speckles to let the rubbing "bite" into the procession
  const r2 = seededRandom(4242);
  for (let i = 0; i < 520; i++) { const x = LEFT + r2() * VIEW_W, y = 48 + r2() * 902; g.fillStyle = 'rgba(236,228,207,' + (0.14 + r2() * 0.36) + ')'; g.beginPath(); g.ellipse(x, y, 0.5 + r2() * 1.7, 0.4 + r2() * 1.1, r2() * 3, 0, TAU); g.fill(); }
  for (let i = 0; i < 36; i++) { const x = LEFT + r2() * VIEW_W, y = 60 + r2() * 860; g.fillStyle = 'rgba(8,7,6,' + (0.18 + r2() * 0.3) + ')'; g.beginPath(); g.ellipse(x, y, 0.8 + r2() * 2.1, 0.6 + r2() * 1.4, r2() * 3, 0, TAU); g.fill(); }
  // 8) rubbing creases (soft fold highlights)
  for (const cx of [-156, 574, 1092]) {
    const gr = g.createLinearGradient(cx - 12, 0, cx + 12, 0);
    gr.addColorStop(0, 'rgba(245,238,220,0)'); gr.addColorStop(0.5, 'rgba(245,238,220,0.07)'); gr.addColorStop(1, 'rgba(245,238,220,0)');
    g.fillStyle = gr; g.fillRect(cx - 12, 48, 24, 900);
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(cx + 10, 48, 2, 900);
  }
  // 9) static collector seals
  ink.seal(g, 1324, 888, 44, '汉', { color: H.seal, seed: 5, cols: 1, rows: 1, family: 'kai', textColor: '#f6ecd8', rot: 0.03 });
  ink.seal(g, -356, 892, 42, '石', { color: H.seal, seed: 8, cols: 1, rows: 1, family: 'kai', textColor: '#f6ecd8', rot: -0.04 });
  g.restore();
}

// 屏幕空间暗角：合并宣纸自带的轻暗角与拓片边缘压暗，不随远景/中景滚动。
function buildHanVignette(g) {
  g.save(); g.translate(OX, 0);
  const vp = g.createRadialGradient(VIEW_W / 2, 500, 320, VIEW_W / 2, 500, 1188);
  vp.addColorStop(0, 'rgba(80,55,25,0)'); vp.addColorStop(0.75, 'rgba(80,55,25,0.025)'); vp.addColorStop(1, 'rgba(60,38,15,0.10)');
  g.fillStyle = vp; g.fillRect(LEFT, 0, VIEW_W, 1000);
  const vg = g.createRadialGradient(VIEW_W * 0.5, 500, 400, VIEW_W * 0.5, 500, 1060);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.78, 'rgba(0,0,0,0.12)'); vg.addColorStop(1, 'rgba(0,0,0,0.44)');
  g.fillStyle = vg; g.fillRect(LEFT, 0, VIEW_W, 1000);
  g.restore();
}

// ---------------------------------------------------------------- main rubbing pelican & bike
function hanCarvedTube(ctx, a, b, w, seed, carve) {
  const pts = seg3(a, b, seed, 1.3);
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); traceSmooth(ctx, pts, false, 0.5); ctx.strokeStyle = withAlpha(H.paper, 0.95); ctx.lineWidth = w; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, jitterPts(pts, 1.1, seed + 4), false, 0.5); ctx.strokeStyle = withAlpha(H.paperHi, 0.55); ctx.lineWidth = Math.max(1.4, w * 0.28); ctx.stroke();
  if (carve) { ctx.beginPath(); traceSmooth(ctx, pts, false, 0.5); ctx.strokeStyle = 'rgba(12,11,9,0.92)'; ctx.lineWidth = Math.max(1.9, w * 0.32); ctx.stroke(); }
  ctx.restore();
}
function hanCarvedPoly(ctx, pts, w, seed) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const j = jitterPts(pts, 1.2, seed);
  ctx.beginPath(); traceSmooth(ctx, j, false, 0.5); ctx.strokeStyle = withAlpha(H.paper, 0.95); ctx.lineWidth = w; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, j, false, 0.5); ctx.strokeStyle = 'rgba(12,11,9,0.9)'; ctx.lineWidth = Math.max(1.8, w * 0.32); ctx.stroke();
  ctx.restore();
}
function hanPedal(ctx, p, far) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(-0.04);
  polyRound(ctx, -20, -7.5, 40, 15, 4);
  ctx.fillStyle = withAlpha(H.paper, far ? 0.8 : 0.96); ctx.fill();
  ctx.fillStyle = 'rgba(12,11,9,0.88)';
  for (let i = -2; i <= 2; i++) ctx.fillRect(i * 7 - 1.6, -4.5, 3.2, 9);
  ctx.strokeStyle = 'rgba(12,11,9,0.85)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.restore();
}
function hanWheel(ctx, pose, which, seed) {
  const w = pose.wheels[which], hub = w.hub;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // outer chipped wooden rim
  const tire = ringPts(hub.x, hub.y, w.r - 6, seed, 1.4, 32);
  ctx.beginPath(); traceSmooth(ctx, tire, true, 0.5); ctx.strokeStyle = 'rgba(12,11,9,0.96)'; ctx.lineWidth = 19; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, tire, true, 0.5); ctx.strokeStyle = 'rgba(236,228,207,0.96)'; ctx.lineWidth = 12; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, tire, true, 0.5); ctx.strokeStyle = 'rgba(12,11,9,0.9)'; ctx.lineWidth = 4.0; ctx.stroke();
  // chisel notch teeth around the outside
  ctx.strokeStyle = withAlpha(H.paper, 0.85); ctx.lineWidth = 3.0;
  for (let i = 0; i < 24; i++) {
    const a = i * TAU / 24 + 0.08, r0 = w.r + 0.2, r1 = w.r + (i % 3 === 0 ? 6.4 : 3.4);
    ctx.beginPath(); ctx.moveTo(hub.x + Math.cos(a) * r0, hub.y + Math.sin(a) * r0); ctx.lineTo(hub.x + Math.cos(a) * r1, hub.y + Math.sin(a) * r1); ctx.stroke();
  }
  // inner rim ring
  const rim = ringPts(hub.x, hub.y, w.rimR - 7, seed + 5, 1.0, 28);
  ctx.beginPath(); traceSmooth(ctx, rim, true, 0.5); ctx.strokeStyle = 'rgba(236,228,207,0.94)'; ctx.lineWidth = 5.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(12,11,9,0.88)'; ctx.lineWidth = 1.8; ctx.stroke();
  // spokes + slanted hatch tick on every second one
  const segs = spokeSegments(pose, which, 16);
  ctx.strokeStyle = 'rgba(242,235,219,0.95)'; ctx.lineWidth = 2.8;
  for (const s of segs) { ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke(); }
  ctx.lineWidth = 2.5;
  for (let i = 0; i < segs.length; i += 2) { const s = segs[i]; const mx = lerp(s.x1, s.x2, 0.58), my = lerp(s.y1, s.y2, 0.58); ctx.beginPath(); ctx.moveTo(mx - 3.2, my + 5.4); ctx.lineTo(mx + 4.2, my - 5.4); ctx.stroke(); }
  // hub rosette
  ctx.fillStyle = 'rgba(236,228,207,0.96)'; ctx.beginPath(); ctx.arc(hub.x, hub.y, 14, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(12,11,9,0.96)'; ctx.beginPath(); ctx.arc(hub.x, hub.y, 8, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(240,233,214,0.96)'; ctx.beginPath(); ctx.arc(hub.x, hub.y, 3.6, 0, TAU); ctx.fill();
  ctx.restore();
}
function hanBike(ctx, pose) {
  const b = pose.bike;
  // far crank + pedal
  hanCarvedTube(ctx, b.bb, b.pedalFar, 5.6, 1101, true); hanPedal(ctx, b.pedalFar, true);
  hanWheel(ctx, pose, 'rear', 1201); hanWheel(ctx, pose, 'front', 1209);
  for (let i = 0; i < b.tubes.length; i++) {
    const tube = b.tubes[i];
    if (tube.kind === 'crankNear' || tube.kind === 'crankFar') continue;
    const thin = tube.kind === 'chainstay' || tube.kind === 'seatstay' || tube.kind === 'seatpost' || tube.kind === 'stem';
    hanCarvedTube(ctx, tube.a, tube.b, thin ? 5.4 : Math.max(8, tube.w * 0.94), 1300 + i * 11, !thin);
  }
  hanCarvedPoly(ctx, b.forkPts, 8.2, 1421);
  // chain as white dashes
  ctx.save(); ctx.strokeStyle = 'rgba(242,235,219,0.93)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.setLineDash([5, 6]); ctx.lineDashOffset = -b.chain.phase;
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke();
  ctx.restore();
  // chainring: chiselled rings + five spokes
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(236,228,207,0.95)'; ctx.lineWidth = 7.2; ctx.beginPath(); ctx.arc(b.bb.x, b.bb.y, b.chainringR, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(12,11,9,0.9)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(b.bb.x, b.bb.y, b.chainringR, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(236,228,207,0.9)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(b.bb.x, b.bb.y, b.chainringR - 6.4, 0, TAU); ctx.stroke();
  ctx.lineWidth = 3.6;
  for (let i = 0; i < 5; i++) { const a = pose.crankAngle + i * TAU / 5; ctx.beginPath(); ctx.moveTo(b.bb.x + Math.cos(a) * 7, b.bb.y + Math.sin(a) * 7); ctx.lineTo(b.bb.x + Math.cos(a) * (b.chainringR - 8), b.bb.y + Math.sin(a) * (b.chainringR - 8)); ctx.stroke(); }
  ctx.fillStyle = 'rgba(240,233,214,0.96)'; ctx.beginPath(); ctx.arc(b.bb.x, b.bb.y, 8.6, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(12,11,9,0.95)'; ctx.beginPath(); ctx.arc(b.bb.x, b.bb.y, 3.4, 0, TAU); ctx.fill();
  // cog
  ctx.fillStyle = 'rgba(236,228,207,0.92)'; ctx.beginPath(); ctx.arc(pose.bike.rearHub.x, pose.bike.rearHub.y, b.cogR + 1.4, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(12,11,9,0.94)'; ctx.beginPath(); ctx.arc(pose.bike.rearHub.x, pose.bike.rearHub.y, b.cogR - 2.2, 0, TAU); ctx.fill();
  ctx.restore();
  // saddle (chipped relief with incised lines)
  chipped(ctx, b.saddlePath, withAlpha(H.paper, 0.95), 1501, 14, 0.5, 1.5);
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, b.saddlePath, true, 0.5); ctx.strokeStyle = 'rgba(12,11,9,0.9)'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
  ctx.strokeStyle = 'rgba(12,11,9,0.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(b.saddlePath[1][0] + 8, b.saddlePath[1][1] + 5); ctx.quadraticCurveTo(b.saddlePath[3][0], b.saddlePath[3][1] + 3, b.saddlePath[4][0] - 5, b.saddlePath[4][1] + 2); ctx.stroke();
  // handlebar
  hanCarvedPoly(ctx, b.handlebarPts, 7.6, 1551);
  hanCarvedTube(ctx, { x: b.handlebarPts[0][0], y: b.handlebarPts[0][1] }, b.gripNear, 8.2, 1561, false);
  hanCarvedTube(ctx, { x: b.handlebarPts[4][0], y: b.handlebarPts[4][1] }, b.gripFar, 7.0, 1565, false);
  // bell — a little hanging bronze dome
  ctx.save();
  ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y + 6, 8.2, Math.PI, 0); ctx.closePath();
  ctx.fillStyle = 'rgba(242,235,219,0.96)'; ctx.fill(); ctx.strokeStyle = DARK; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = 'rgba(12,11,9,0.95)'; ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y + 8.8, 2.6, 0, TAU); ctx.fill();
  ctx.strokeStyle = withAlpha(H.paper, 0.8); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(b.bell.x, b.bell.y + 6); ctx.lineTo(b.bell.x, b.bell.y - 5); ctx.stroke();
  ctx.restore();
}

function hanLeg(ctx, leg, near, seed) {
  const A = near ? 0.96 : 0.8;
  const pts = [{ x: leg.hip.x, y: leg.hip.y }, { x: leg.knee.x, y: leg.knee.y }, { x: leg.foot.x, y: leg.foot.y }];
  taperedRibbon(ctx, pts, [23, 17, 11], withAlpha(H.paper, A), DARK, 3.4);
  // white short hatches inside the dark outline? use dark hatches on white leg
  ctx.save(); ctx.strokeStyle = 'rgba(12,11,9,0.55)'; ctx.lineWidth = 2.0; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const u = 0.12 + i * 0.17, x = lerp(leg.hip.x, leg.knee.x, u), y = lerp(leg.hip.y, leg.knee.y, u);
    ctx.beginPath(); ctx.moveTo(x - 6, y + 5); ctx.lineTo(x + 6, y - 5); ctx.stroke();
    const u2 = 0.2 + i * 0.16, x2 = lerp(leg.knee.x, leg.foot.x, u2), y2 = lerp(leg.knee.y, leg.foot.y, u2);
    ctx.beginPath(); ctx.moveTo(x2 - 4, y2 + 4); ctx.lineTo(x2 + 4, y2 - 4); ctx.stroke();
  }
  ctx.restore();
  // knee knob (white ring + dark core)
  ctx.fillStyle = 'rgba(12,11,9,0.95)'; ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 11.4, 0, TAU); ctx.fill();
  ctx.fillStyle = withAlpha(H.paper, A); ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 7.4, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(12,11,9,0.95)'; ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 2.6, 0, TAU); ctx.fill();
  // webbed foot
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, jitterPts(leg.web, 1.1, seed), true, 0.25);
  ctx.fillStyle = withAlpha(H.paper, A); ctx.fill(); ctx.strokeStyle = DARK; ctx.lineWidth = 3.2; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = 'rgba(12,11,9,0.78)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(leg.foot.x - 2, leg.foot.y - 3); ctx.lineTo(leg.foot.x + 24, leg.foot.y + 0.5); ctx.moveTo(leg.foot.x - 1, leg.foot.y + 0.7); ctx.lineTo(leg.foot.x + 28, leg.foot.y + 3.5); ctx.stroke();
  ctx.restore();
}

function hanTail(ctx, pose, seed) {
  const tp = tailPath(pose);
  ctx.save(); ctx.fillStyle = withAlpha(H.paper, 0.95); ctx.fill(tp);
  ctx.save(); ctx.clip(tp);
  ctx.strokeStyle = 'rgba(12,11,9,0.72)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(346 - i * 3, 420 + i * 9); ctx.quadraticCurveTo(306 - i * 4, 414 + i * 12, 266 - i * 3, 414 + i * 15); ctx.stroke(); }
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(318 - i * 6, 436 + i * 3); ctx.lineTo(296 - i * 7, 448 + i * 3); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = DARK; ctx.lineWidth = 4.4; ctx.lineJoin = 'round'; ctx.stroke(tp);
  ctx.strokeStyle = withAlpha(H.paperHi, 0.7); ctx.lineWidth = 1.6; ctx.stroke(tp);
  ctx.restore();
}

function hanBody(ctx, pose, seed) {
  const bp = bodyPath(pose), c = pose.body.center;
  ctx.save();
  ctx.fillStyle = withAlpha(H.paper, 0.97); ctx.fill(bp);
  ctx.save(); ctx.clip(bp);
  // worn pits / stone flaws
  const rng = seededRandom(seed + 5);
  for (let i = 0; i < 90; i++) { const x = c.x - 150 + rng() * 300, y = c.y - 120 + rng() * 230; const r = 0.5 + rng() * 2.2; ctx.fillStyle = 'rgba(12,11,9,' + (0.2 + rng() * 0.35) + ')'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.5, r * 0.8, rng() * 3, 0, TAU); ctx.fill(); }
  // incised feather rows (short U arcs) on the lower belly
  ctx.strokeStyle = 'rgba(12,11,9,0.74)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 7; i++) {
      const bx = c.x - 68 + i * 19 + row * 8, by = c.y + 20 + row * 15;
      ctx.beginPath(); ctx.arc(bx, by, 8.4, 0.15, Math.PI - 0.15); ctx.stroke();
    }
  }
  // short slanted hatch strokes along the back
  ctx.strokeStyle = 'rgba(12,11,9,0.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) { const bx = c.x - 118 + i * 15, by = c.y - 74 + Math.sin(i * 0.5) * 6; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 5.5, by + 14); ctx.stroke(); }
  // a Han cloud-scroll carved on the flank near the tail
  ctx.strokeStyle = 'rgba(12,11,9,0.68)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(c.x - 86, c.y + 12, 12, 0.4, 5.4); ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x - 68, c.y + 22, 7.4, 2.4, 7.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(c.x - 76, c.y + 24); ctx.quadraticCurveTo(c.x - 50, c.y + 34, c.x - 28, c.y + 24); ctx.stroke();
  ctx.fillStyle = 'rgba(12,11,9,0.62)'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(c.x - 20 + i * 9, c.y + 44, 2.4, 0, TAU); ctx.fill(); }
  ctx.restore();
  // rough white rim + dark incised inner contour
  ctx.strokeStyle = withAlpha(H.paperHi, 0.9); ctx.lineWidth = 7.2; ctx.lineJoin = 'round'; ctx.stroke(bp);
  ctx.strokeStyle = DARK; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke(bp);
  ctx.restore();
}

function hanWing(ctx, pose, side, seed) {
  const w = pose.wings[side], p = wingPath(pose, side);
  if (side === 'far') {
    ctx.save(); ctx.fillStyle = withAlpha(H.paperDim, 0.82); ctx.fill(p);
    ctx.strokeStyle = DARK; ctx.lineWidth = 3.6; ctx.lineJoin = 'round'; ctx.stroke(p);
    ctx.strokeStyle = 'rgba(236,228,207,0.5)'; ctx.lineWidth = 1.8; ctx.stroke(p);
    ctx.strokeStyle = 'rgba(12,11,9,0.6)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) { const u = 0.25 + i * 0.2; ctx.beginPath(); ctx.moveTo(lerp(w.shoulder.x, w.grip.x, u) - 8, lerp(w.shoulder.y, w.grip.y, u) + 10); ctx.lineTo(lerp(w.shoulder.x, w.grip.x, u + 0.12) + 4, lerp(w.shoulder.y, w.grip.y, u + 0.12) + 26); ctx.stroke(); }
    ctx.restore(); return;
  }
  // five primaries
  for (let i = 0; i < w.feathers.length; i++) {
    const f = w.feathers[i], fp = featherPath(f);
    ctx.save(); ctx.fillStyle = withAlpha(H.paper, 0.95); ctx.fill(fp);
    ctx.save(); ctx.clip(fp);
    ctx.strokeStyle = 'rgba(12,11,9,0.74)'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
    for (let k = 0.3; k <= 0.8; k += 0.17) { const px = lerp(f.root[0], f.tip[0], k), py = lerp(f.root[1], f.tip[1], k); ctx.beginPath(); ctx.moveTo(px - 6, py - 8); ctx.lineTo(px + 6, py + 8); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(f.root[0], f.root[1]); ctx.quadraticCurveTo(f.ctrlTop[0], f.ctrlTop[1], f.tip[0], f.tip[1]); ctx.strokeStyle = 'rgba(12,11,9,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = DARK; ctx.lineWidth = 3.6; ctx.lineJoin = 'round'; ctx.stroke(fp);
    ctx.restore();
  }
  // wing arm — chipped relief panel
  const j = chipped(ctx, w.outline, withAlpha(H.paper, 0.96), seed + 3, 26, 0.5, 1.5);
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, j, true, 0.5); ctx.clip();
  ctx.strokeStyle = 'rgba(12,11,9,0.64)'; ctx.lineWidth = 2.3; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const u = 0.14 + i * 0.15;
    const ax = lerp(w.shoulder.x, w.elbow.x, u) - 8, ay = lerp(w.shoulder.y, w.elbow.y, u) + 2;
    ctx.beginPath(); ctx.arc(ax, ay, 13, 0.35, 2.0); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(12,11,9,0.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) { const bx = lerp(w.elbow.x, w.wrist.x, i / 6); const by = lerp(w.elbow.y, w.wrist.y, i / 6); ctx.beginPath(); ctx.moveTo(bx - 6, by + 12); ctx.lineTo(bx + 4, by + 20); ctx.stroke(); }
  ctx.restore();
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, j, true, 0.5); ctx.strokeStyle = DARK; ctx.lineWidth = 3.0; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, j, true, 0.5); ctx.strokeStyle = withAlpha(H.paperHi, 0.6); ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
}

function hanHead(ctx, pose, seed) {
  const h = pose.head, hp = headPath(pose);
  ctx.save(); ctx.fillStyle = withAlpha(H.paper, 0.97); ctx.fill(hp);
  ctx.save(); ctx.clip(hp);
  const rng = seededRandom(seed + 7);
  for (let i = 0; i < 48; i++) { const x = h.center.x - 110 + rng() * 300, y = h.center.y - 55 + rng() * 150; const r = 0.5 + rng() * 2.0; ctx.fillStyle = 'rgba(12,11,9,' + (0.2 + rng() * 0.3) + ')'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.5, r * 0.8, rng() * 3, 0, TAU); ctx.fill(); }
  // neck scale hatches
  ctx.strokeStyle = 'rgba(12,11,9,0.68)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) { const pnt = pose.neck.points[i + 1]; ctx.beginPath(); ctx.arc(pnt.x - 4, pnt.y + 2, 12, Math.PI * 0.55, Math.PI * 1.42); ctx.stroke(); }
  ctx.restore();
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, jitterPts(hp === hp ? pose.head.silhouette : [], 1.2, seed), true, 0.5); ctx.strokeStyle = withAlpha(H.paperHi, 0.8); ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
  ctx.save(); ctx.strokeStyle = DARK; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke(hp); ctx.restore();
  ctx.restore();

  // pouch: intaglio dark field with white diagonal hatches
  const pp = pouchPath(pose);
  ctx.save(); ctx.fillStyle = 'rgba(10,9,8,0.93)'; ctx.fill(pp);
  ctx.save(); ctx.clip(pp);
  for (let i = 0; i < 260; i++) {
    const r = seededRandom(seed + 100 + i), x = h.center.x + 26 + r() * 212, y = h.center.y + 20 + r() * 110;
    ctx.strokeStyle = 'rgba(242,235,219,' + (0.42 + r() * 0.45) + ')'; ctx.lineWidth = 1.6 + r() * 1.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 9 + r() * 5, y + 9 + r() * 5); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = withAlpha(H.paper, 0.97); ctx.lineWidth = 5.4; ctx.lineJoin = 'round'; ctx.stroke(pp);
  ctx.strokeStyle = 'rgba(12,11,9,0.9)'; ctx.lineWidth = 1.8; ctx.stroke(pp);
  // hanging edge hatches
  ctx.save(); ctx.strokeStyle = withAlpha(H.paper, 0.85); ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const pnt = h.pouch[7 + (i % 5)]; ctx.beginPath(); ctx.moveTo(pnt[0] + i * 4, pnt[1] - 5); ctx.lineTo(pnt[0] + i * 4 - 4, pnt[1] + 8); ctx.stroke(); }
  ctx.restore();
  ctx.restore();

  // bills
  const ub = upperBillPath(pose), lb = lowerBillPath(pose);
  ctx.save(); ctx.fillStyle = withAlpha(H.paper, 0.96); ctx.fill(ub);
  ctx.save(); ctx.clip(ub);
  ctx.strokeStyle = 'rgba(12,11,9,0.62)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) { const bx = h.billBase.x + 18 + i * 22; ctx.beginPath(); ctx.moveTo(bx, h.billBase.y - 12 + i * 3); ctx.lineTo(bx + 8, h.billBase.y + 6 + i * 3); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = DARK; ctx.lineWidth = 4.0; ctx.lineJoin = 'round'; ctx.stroke(ub);
  ctx.strokeStyle = 'rgba(12,11,9,0.72)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(h.billBase.x + 6, h.billBase.y - 7); ctx.quadraticCurveTo(h.billBase.x + 96, h.billBase.y - 4, h.billTip.x - 16, h.billTip.y - 6); ctx.stroke();
  ctx.fillStyle = 'rgba(12,11,9,0.7)'; ctx.beginPath(); ctx.ellipse(h.billBase.x + 28, h.billBase.y - 10, 5.6, 2.0, 0.2, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.save(); ctx.fillStyle = withAlpha(H.paperDim, 0.9); ctx.fill(lb); ctx.strokeStyle = DARK; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.stroke(lb); ctx.restore();

  // crest feathers (three pointed blades)
  const cr = h.crown;
  for (let i = 0; i < 3; i++) {
    const bx = cr.x - 12 + i * 7, by = cr.y + 3;
    const tipx = bx - 16 - i * 3, tipy = by - 28 - (i === 0 ? 3 : 0);
    ctx.beginPath(); ctx.moveTo(bx - 6, by + 2); ctx.quadraticCurveTo(bx - 10, by - 16, tipx, tipy); ctx.quadraticCurveTo(bx + 5, by - 14, bx + 6, by + 1); ctx.closePath();
    ctx.fillStyle = withAlpha(H.paper, 0.95); ctx.fill(); ctx.strokeStyle = DARK; ctx.lineWidth = 2.6; ctx.join = 'round'; ctx.stroke();
    ctx.strokeStyle = 'rgba(12,11,9,0.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tipx + 2, tipy + 5); ctx.stroke();
  }
  // eye: white ring, dark pupil, white glint; slash brow
  ctx.save();
  ctx.fillStyle = 'rgba(12,11,9,0.96)'; ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, 13.0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(244,237,221,0.97)'; ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, 9.6, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(12,11,9,0.97)'; ctx.beginPath(); ctx.arc(h.eye.x + 2.2, h.eye.y + 0.4, 4.8, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(248,242,226,0.95)'; ctx.beginPath(); ctx.arc(h.eye.x + 0.6, h.eye.y - 1.8, 1.7, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(12,11,9,0.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, 16, Math.PI * 1.06, Math.PI * 1.82); ctx.stroke();
  ctx.restore();
}

function hanBanner(ctx, pose, t, seed) {
  const a = pose.anchors.saddle;
  const base = { x: a.x - 10, y: a.y + 12 }, top = { x: a.x - 150, y: a.y - 212 };
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // pole: dark core, pale edges
  ctx.strokeStyle = 'rgba(12,11,9,0.96)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
  ctx.strokeStyle = withAlpha(H.paper, 0.94); ctx.lineWidth = 6.2; ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(12,11,9,0.88)'; ctx.lineWidth = 1.9; ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
  // spear finial
  ctx.fillStyle = withAlpha(H.paper, 0.95); ctx.strokeStyle = DARK; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(top.x, top.y - 34); ctx.lineTo(top.x + 12, top.y - 10); ctx.lineTo(top.x, top.y + 4); ctx.lineTo(top.x - 13, top.y - 9); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(12,11,9,0.6)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(top.x, top.y - 28); ctx.lineTo(top.x, top.y); ctx.stroke();
  // tassel from the finial base
  const ts = Math.sin(t * 3.6 + 0.7) * 6;
  ctx.strokeStyle = withAlpha(H.paper, 0.9); ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(top.x + 2, top.y + 2); ctx.quadraticCurveTo(top.x + 18 + ts, top.y + 14, top.x + 14 + ts * 1.4, top.y + 34); ctx.stroke();
  ctx.fillStyle = withAlpha(H.paper, 0.92); ctx.beginPath(); ctx.ellipse(top.x + 14 + ts * 1.4, top.y + 42, 4.2, 10, 0.15, 0, TAU); ctx.fill();
  // flag: swallow-tailed pennant streaming behind (to the left)
  const L = 128, up = [], dn = [];
  for (let i = 0; i <= 14; i++) { const u = i / 14; const wv = Math.sin(t * 4.4 - u * 5.2 + 0.6) * 8 * u; up.push([top.x - u * L, top.y - 10 + u * 8 + wv]); dn.push([top.x - u * L, top.y + 40 + u * 8 + wv * 0.86]); }
  ctx.beginPath(); ctx.moveTo(up[0][0], up[0][1]); for (let i = 1; i < up.length; i++) ctx.lineTo(up[i][0], up[i][1]);
  ctx.lineTo(top.x - L - 30, top.y + 23); ctx.lineTo(dn[dn.length - 1][0], dn[dn.length - 1][1]);
  for (let i = dn.length - 2; i >= 0; i--) ctx.lineTo(dn[i][0], dn[i][1]); ctx.closePath();
  ctx.fillStyle = withAlpha(H.paper, 0.95); ctx.fill();
  ctx.save(); ctx.clip();
  // incised stripes and the character 汉
  ctx.strokeStyle = 'rgba(12,11,9,0.8)'; ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.moveTo(top.x - 4, top.y + 3); ctx.quadraticCurveTo(top.x - 50, top.y - 2 + Math.sin(t * 4.4 + 0.3) * 4, top.x - 128, top.y + 22); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(top.x - 4, top.y + 48); ctx.quadraticCurveTo(top.x - 50, top.y + 42, top.x - 122, top.y + 36); ctx.stroke();
  ctx.strokeStyle = 'rgba(12,11,9,0.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) { const bx = top.x - 14 - i * 15; ctx.beginPath(); ctx.moveTo(bx, top.y + 8 + i); ctx.lineTo(bx - 8, top.y + 34 + i); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = DARK; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(up[0][0], up[0][1]); for (let i = 1; i < up.length; i++) ctx.lineTo(up[i][0], up[i][1]); ctx.lineTo(top.x - L - 30, top.y + 23); ctx.lineTo(dn[dn.length - 1][0], dn[dn.length - 1][1]); for (let i = dn.length - 2; i >= 0; i--) ctx.lineTo(dn[i][0], dn[i][1]); ctx.closePath(); ctx.stroke();
  drawText(ctx, '汉', top.x - 62, top.y + 31, { size: 40, family: 'kai', weight: 'bold', color: '#17130e', align: 'center', baseline: 'middle' });
  // a second thin streamer
  const str = [];
  for (let i = 0; i <= 8; i++) { const u = i / 8; str.push([top.x - u * 84, top.y + 50 + u * 26 + Math.sin(t * 5 - u * 5 + 1.4) * 9 * u]); }
  ink.feibaiStroke(ctx, str, { color: H.paper, width: 6, alpha: 0.8, seed: seed + 4, wobble: 0.8, dry: 0.45, taper: true, step: 4 });
  ctx.restore();
}

function drawHanActor(ctx, pose, t, seed) {
  hanBanner(ctx, pose, t, seed);
  hanWing(ctx, pose, 'far', seed + 80);
  hanLeg(ctx, pose.legs.far, false, seed + 11);
  hanBike(ctx, pose);
  hanTail(ctx, pose, seed + 20);
  hanBody(ctx, pose, seed + 30);
  hanHead(ctx, pose, seed + 40);
  // near crank, pedal, leg and wing
  hanCarvedTube(ctx, pose.bike.bb, pose.bike.pedalNear, 6.4, seed + 51, true);
  hanPedal(ctx, pose.bike.pedalNear, false);
  hanLeg(ctx, pose.legs.near, true, seed + 61);
  hanWing(ctx, pose, 'near', seed + 70);
}

// ---------------------------------------------------------------- title, caption & finishing pass
function drawHanTitle(ctx) {
  const x = 26, y = 64, w = 456, h = 116;
  ctx.save();
  ctx.fillStyle = 'rgba(8,7,6,0.93)'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = withAlpha(H.paper, 0.95); ctx.lineWidth = 4; ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = withAlpha(H.paper, 0.62); ctx.lineWidth = 1.8; ctx.strokeRect(x + 7, y + 7, w - 14, h - 14);
  // corner fret ornaments
  ctx.strokeStyle = withAlpha(H.paper, 0.85); ctx.lineWidth = 2.2; ctx.lineCap = 'square';
  for (const c of [[x + 11, y + 11, 1, 1], [x + w - 11, y + 11, -1, 1], [x + 11, y + h - 11, 1, -1], [x + w - 11, y + h - 11, -1, -1]]) {
    ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(c[2], c[3]); ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, 0); ctx.lineTo(14, 0); ctx.moveTo(0, 8); ctx.lineTo(8, 8); ctx.lineTo(8, 0); ctx.stroke(); ctx.restore();
  }
  drawText(ctx, '汉画像石拓片', x + 26, y + 53, { size: 47, family: 'kai', weight: 'bold', color: '#f2ead7', letterSpacing: 3 });
  drawText(ctx, 'Han Stone Relief Rubbing', x + 30, y + 80, { size: 21, family: 'latinDisplay', weight: 'bold', color: '#e2d9c4', letterSpacing: 0.5 });
  drawText(ctx, '约 100 年 · 东汉', x + 30, y + 102, { size: 18.5, family: 'serif', weight: 'bold', color: '#cfc5af', letterSpacing: 1.2 });
  ink.seal(ctx, x + w - 74, y + 29, 54, '拓', { color: H.seal, seed: 5, cols: 1, rows: 1, family: 'kai', textColor: '#f6ecd8' });
  ctx.restore();
}

function drawHanCaption(ctx, local) {
  const a = window01(local, 2.0, 4.15, 0.22);
  if (a <= 0.01) return;
  const rise = (1 - kit.easeOutCubic(clamp((local - 2.0) / 0.3, 0, 1))) * 12;
  ctx.save(); ctx.globalAlpha = a;
  const x = 562, y = 76 + rise, w = 456, h = 98;
  ctx.fillStyle = 'rgba(8,7,6,0.92)'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = withAlpha(H.paper, 0.94); ctx.lineWidth = 3.4; ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = withAlpha(H.paper, 0.52); ctx.lineWidth = 1.5; ctx.strokeRect(x + 6, y + 6, w - 12, h - 12);
  drawText(ctx, '车马出行图 · 中段', x + 24, y + 42, { size: 31, family: 'kai', weight: 'bold', color: '#f2ead7', letterSpacing: 2.4 });
  drawText(ctx, '鹈鹕代步，与众同行。', x + 26, y + 72, { size: 21, family: 'kai', weight: 'bold', color: '#d8cfb8', letterSpacing: 1.6 });
  const sa = clamp((local - 2.12) / 0.22, 0, 1);
  if (sa > 0) {
    const ss = 52 * (1.34 - 0.34 * kit.easeOutCubic(sa));
    ctx.save(); ctx.globalAlpha = a * sa;
    ink.seal(ctx, x + w - 72 + (52 - ss) / 2, y + 23 + (52 - ss) / 2, ss, '妙', { color: H.seal, seed: 9, cols: 1, rows: 1, textColor: '#f6ecd8', family: 'kai', rot: -0.04 });
    ctx.restore();
  }
  ctx.restore();
}

function drawHanFinish(ctx, t, local) {
  // pale specks / paper crumbs over everything to unify the rubbing surface
  ctx.save();
  const rng = seededRandom(8801);
  for (let i = 0; i < 150; i++) {
    const x = LEFT + rng() * VIEW_W, y = rng() * 1000, a = 0.08 + rng() * 0.24, r = 0.5 + rng() * 1.6;
    ctx.fillStyle = 'rgba(240,233,214,' + a.toFixed(3) + ')';
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.3, r * 0.7, rng() * 3, 0, TAU); ctx.fill();
  }
  // a few drifting ink-paper motes
  for (let i = 0; i < 12; i++) {
    const r2 = seededRandom(9100 + i);
    const x = LEFT + r2() * VIEW_W + Math.sin(t * 0.5 + i) * 12, y = 60 + r2() * 880 + Math.cos(t * 0.7 + i) * 6;
    ctx.fillStyle = 'rgba(240,233,214,' + (0.2 + 0.12 * Math.sin(t * 1.5 + i)).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(x, y, 0.7 + r2() * 1.3, 0, TAU); ctx.fill();
  }
  // bar2 sparkle: tiny carved stars orbit the rider
  const a2 = window01(local, 2.0, 3.5, 0.25);
  if (a2 > 0.02) {
    ctx.save(); ctx.globalAlpha = a2;
    for (const s of [[892, 330, 7], [244, 420, 6], [812, 640, 6], [304, 288, 5]]) star4han(ctx, s[0], s[1], s[2], withAlpha(H.paper, 0.85), s[0] * 0.01 + t * 0.4);
    ctx.restore();
  }
  ctx.restore();
}
function star4han(ctx, x, y, r, col, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = col;
  ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, rr = i % 2 ? r * 0.3 : r; if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.restore();
}

// ---------------------------------------------------------------- scene
export default {
  id: 's03_han',
  render(ctx, t, env) {
    ctx.save();
    const local = env && typeof env.local === 'number' ? env.local : t - 17;
    const dx = env && Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
    const far = kit.getCached(FAR_KEY, FAR_W, 1000, buildHanFar);
    const mid = kit.getCached(MID_KEY, 1778, 1000, buildHanMid);
    const vig = kit.getCached(VIG_KEY, 1778, 1000, buildHanVignette);
    // 远景飞鸟流云与墨拓底纹：慢速视差。
    ctx.save();
    ctx.translate(-dx * (1 - PARALLAX), 0);
    ctx.drawImage(far, FAR_L, 0, FAR_W, 1000);
    ctx.restore();
    // 车马队列、路面与题字保持 1.0× 世界坐标。
    ctx.drawImage(mid, LEFT, 0, VIEW_W, 1000);
    ctx.save(); ctx.translate(-dx, 0); ctx.drawImage(vig, LEFT, 0, VIEW_W, 1000); ctx.restore();
    const pose = computePose(t);
    drawHanActor(ctx, pose, t, 3000);
    drawHanFinish(ctx, t, local);
    drawHanCaption(ctx, local);
    drawHanTitle(ctx);
    ctx.restore();
  },
};
