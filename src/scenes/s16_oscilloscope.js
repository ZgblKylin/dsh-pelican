/**
 * s16 示波器矢量图 — 1950s 荧光绿示波器上的矢量骑行。
 * 远景：仪器机身、刻度盘、铭牌与玻璃反光；中景：绿色波形、李萨如与读数；路面：高频抖动扫描基线。
 * 主体完全以 pose 点列重建为发光示波线稿；bar2 手伸来拧错旋钮 → 扭成旋转李萨如 → 3.0s 拧回复原。
 */
import * as kit from '../kit/index.js';
import { computePose, spokeSegments, getPoseShiftX, setPoseShiftX } from '../rig/index.js';
import { CUES } from '../beat/timeline.js';

const { TAU, clamp, lerp, smoothstep, seededRandom, hash01, withAlpha, drawText, fillRoundRect, roundRectPath } = kit;

const LEFT = -388.889, RIGHT = 1388.889, VIEW_W = 1777.778;
const GREEN = '#39ff14';
const CR = { cx: 500, cy: 540, r: 431, ring: 462 };
const CRT_CACHE = { x: CR.cx - 512, y: CR.cy - 512, size: 1024 };
const KNOB = { x: 1088, y: 596, r: 78, base: -2.35, target: -0.88 };

const gr = (a) => 'rgba(57,255,20,' + a + ')';
const hot = (a) => 'rgba(196,255,168,' + a + ')';

// ---------------------------------------------------------------------------
// 几何采样
// ---------------------------------------------------------------------------
function smoothPts(pts, closed = false, tension = 0.5, seg = 5) {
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
function ellipsePts(cx, cy, rx, ry, rot = 0, n = 30, a0 = 0, a1 = TAU) {
  const out = [];
  const full = Math.abs(a1 - a0) >= TAU - 1e-6;
  const count = full ? n : n + 1;
  for (let i = 0; i < count; i++) {
    const a = a0 + (a1 - a0) * (i / n);
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    out.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
  }
  return out;
}
function arcPts(cx, cy, r, a0, a1, n = 14) { return ellipsePts(cx, cy, r, r, 0, n, a0, a1); }
function quadPts(a, c, b, n = 8) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, v = 1 - u;
    out.push([v * v * a[0] + 2 * v * u * c[0] + u * u * b[0], v * v * a[1] + 2 * v * u * c[1] + u * u * b[1]]);
  }
  return out;
}
function limbPts(ax, ay, bx, by, wa, wb, n = 7) {
  const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n, w = lerp(wa, wb, t) / 2; out.push([ax + dx * t + nx * w, ay + dy * t + ny * w]); }
  for (let i = n; i >= 0; i--) { const t = i / n, w = lerp(wa, wb, t) / 2; out.push([ax + dx * t - nx * w, ay + dy * t - ny * w]); }
  return out;
}

// ---------------------------------------------------------------------------
// 主体点列：把共享骨架重绘成示波矢量线稿
// ---------------------------------------------------------------------------
function buildSubject(pose) {
  const items = [];
  const add = (pts, closed, w, mat = 'main', extra = null) => items.push(Object.assign({ pts, closed, w, mat }, extra || {}));
  const B = pose.bike, H = pose.head;
  for (const which of ['rear', 'front']) {
    const wh = pose.wheels[which], h = wh.hub;
    add(ellipsePts(h.x, h.y, wh.r - 4, wh.r - 4, 0, 52), true, 3.1, 'main');
    add(ellipsePts(h.x, h.y, wh.r - 9, wh.r - 9, 0, 44), true, 1.15, 'detail');
    add(ellipsePts(h.x, h.y, wh.rimR, wh.rimR, 0, 48), true, 2.0, 'main');
    add(ellipsePts(h.x, h.y, wh.rimR - 4, wh.rimR - 4, 0, 40), true, 0.95, 'detail');
    add(ellipsePts(h.x, h.y, 7.5, 7.5, 0, 14), true, 1.4, 'main');
    for (const s of spokeSegments(pose, which, 16)) add([[s.x1, s.y1], [s.x2, s.y2]], false, 0.92, 'detail');
    const ra = wh.angle + 0.55;
    add([[h.x + Math.cos(ra) * (wh.rimR - 14), h.y + Math.sin(ra) * (wh.rimR - 14)], [h.x + Math.cos(ra + 0.24) * (wh.rimR - 14), h.y + Math.sin(ra + 0.24) * (wh.rimR - 14)]], false, 3.4, 'main');
  }
  for (const tube of B.tubes) {
    if (tube.kind === 'crankFar' || tube.kind === 'crankNear') continue;
    const th = (tube.kind === 'chainstay' || tube.kind === 'seatstay' || tube.kind === 'seatpost' || tube.kind === 'stem') ? 2.3 : Math.max(2.7, tube.w * 0.47);
    add([[tube.a.x, tube.a.y], [tube.b.x, tube.b.y]], false, th, 'main');
  }
  add(smoothPts(B.forkPts, false, 0.45, 4), false, 3.1, 'main');
  add(smoothPts(B.handlebarPts, false, 0.6, 4), false, 2.8, 'main');
  add([[B.handlebarPts[0][0] - 5, B.handlebarPts[0][1]], [B.gripNear.x, B.gripNear.y]], false, 4.4, 'main');
  add([[B.handlebarPts[B.handlebarPts.length - 1][0] + 3, B.handlebarPts[B.handlebarPts.length - 1][1]], [B.gripFar.x, B.gripFar.y]], false, 4.4, 'main');
  add(smoothPts(B.saddlePath, true, 0.5, 4), true, 2.2, 'main');
  add(ellipsePts(B.bb.x, B.bb.y, B.chainringR, B.chainringR, 0, 26), true, 2.5, 'main');
  add(ellipsePts(B.bb.x, B.bb.y, B.chainringR - 6, B.chainringR - 6, 0, 22), true, 1.0, 'detail');
  for (let i = 0; i < 5; i++) {
    const a = pose.crankAngle + i * TAU / 5;
    add([[B.bb.x + Math.cos(a) * 7, B.bb.y + Math.sin(a) * 7], [B.bb.x + Math.cos(a) * (B.chainringR - 7), B.bb.y + Math.sin(a) * (B.chainringR - 7)]], false, 1.4, 'detail');
  }
  add(ellipsePts(B.rearHub.x, B.rearHub.y, B.cogR, B.cogR, 0, 16), true, 2.0, 'main');
  add(ellipsePts(B.rearHub.x, B.rearHub.y, 4.5, 4.5, 0, 10), true, 1.2, 'detail');
  add([[B.chain.topA.x, B.chain.topA.y], [B.chain.topB.x, B.chain.topB.y]], false, 1.5, 'detail', { dash: [6, 4.5], dashOffset: -B.chain.phase });
  add([[B.chain.bottomA.x, B.chain.bottomA.y], [B.chain.bottomB.x, B.chain.bottomB.y]], false, 1.5, 'detail', { dash: [6, 4.5], dashOffset: -B.chain.phase });
  add([[B.bb.x, B.bb.y], [B.pedalFar.x, B.pedalFar.y]], false, 2.1, 'detail');
  add([[B.bb.x, B.bb.y], [B.pedalNear.x, B.pedalNear.y]], false, 2.7, 'main');
  for (const p of [B.pedalFar, B.pedalNear]) add([[p.x - 15, p.y - 3.5], [p.x + 15, p.y - 3.5], [p.x + 15, p.y + 3.5], [p.x - 15, p.y + 3.5]], true, 1.7, 'main');
  add(ellipsePts(B.bell.x, B.bell.y, 6.2, 6.2, 0, 12), true, 1.6, 'main');
  add(arcPts(B.bell.x, B.bell.y, 9.5, -2.5, -0.8, 6), false, 0.9, 'detail');

  add(smoothPts(pose.wings.far.outline, true, 0.5, 4), true, 1.75, 'detail');
  for (const side of ['far', 'near']) {
    const leg = pose.legs[side], mt = side === 'near' ? 'main' : 'detail';
    add(limbPts(leg.hip.x, leg.hip.y, leg.knee.x, leg.knee.y, side === 'near' ? 18 : 15, side === 'near' ? 12 : 10), true, side === 'near' ? 1.9 : 1.5, mt);
    add(limbPts(leg.knee.x, leg.knee.y, leg.foot.x, leg.foot.y, side === 'near' ? 12 : 10, side === 'near' ? 8 : 7), true, side === 'near' ? 1.9 : 1.5, mt);
    add(ellipsePts(leg.knee.x, leg.knee.y, side === 'near' ? 8.4 : 7, side === 'near' ? 8.4 : 7, 0, 14), true, 1.6, mt);
    add(smoothPts(leg.web, true, 0.25, 3), true, side === 'near' ? 1.9 : 1.5, mt);
    add([[leg.foot.x - 2, leg.foot.y - 3], [leg.foot.x + 25, leg.foot.y + 0.5]], false, 0.95, 'detail');
    add([[leg.foot.x - 1, leg.foot.y], [leg.foot.x + 28, leg.foot.y + 3.5]], false, 0.95, 'detail');
  }

  // tail
  add(smoothPts(pose.tail.outline, true, 0.55, 5), true, 2.3, 'main');
  for (const idx of [1, 3, 5, 7, 9]) {
    const p = pose.tail.outline[idx], b = pose.tail.base;
    add(quadPts([b.x, b.y], [(b.x + p[0]) / 2, (b.y + p[1]) / 2 + 5], [p[0], p[1]], 6), false, 1.1, 'detail');
  }
  // body
  add(smoothPts(pose.body.outline, true, 0.55, 5), true, 2.8, 'main');
  const bc = pose.body.center;
  for (let i = 0; i < 4; i++) add(arcPts(bc.x + 14 - i * 9, bc.y + 30 + i * 12, 30 - i * 3, 0.12, 1.45, 9), false, 1.25, 'detail');
  for (let i = 0; i < 3; i++) add(arcPts(bc.x - 52 + i * 22, bc.y - 38 + i * 3, 26, -2.2, -0.6, 8), false, 1.0, 'detail');

  // head / bill / pouch
  add(smoothPts(H.silhouette, true, 0.5, 5), true, 2.8, 'main');
  add(H.upperBill.map(p => [p[0], p[1]]), true, 2.2, 'main');
  add(H.lowerBill.map(p => [p[0], p[1]]), true, 1.7, 'main');
  add(smoothPts(H.pouch, true, 0.5, 5), true, 2.2, 'main');
  for (let k = 0; k < 4; k++) {
    const a = H.pouch[1 + k], b = H.pouch[10 - k];
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + 16;
    add(quadPts(a, [mx, my], b, 8), false, 1.15, 'detail');
  }
  add(ellipsePts(H.eye.x, H.eye.y, H.eyeR + 1.6, H.eyeR + 1.6, 0, 18), true, 1.6, 'main');
  add(ellipsePts(H.eye.x, H.eye.y, H.pupilR + 1.2, H.pupilR + 1.2, 0, 12), true, 1.1, 'detail');
  add(arcPts(H.eye.x, H.eye.y - 2, H.eyeR + 7, -2.55, -0.75, 8), false, 1.2, 'detail');
  add(ellipsePts(H.crown.x, H.crown.y, H.crownRx, H.crownRy, -0.18, 22), true, 1.3, 'detail');
  add(ellipsePts(H.billBase.x + 28, H.billBase.y - 9, 5, 1.8, 0.25, 10), true, 1.0, 'detail');

  // near wing + feathers
  add(smoothPts(pose.wings.near.outline, true, 0.5, 5), true, 2.6, 'main');
  const wn = pose.wings.near;
  for (let i = 0; i < 4; i++) add(arcPts(wn.elbow.x + 2 + i * 8, wn.elbow.y + 8 + i * 6, 15, 0.15, 1.3, 7), false, 1.1, 'detail');
  for (const f of wn.feathers) {
    const pts = quadPts(f.root, f.ctrlTop, f.tip, 7);
    quadPts(f.tip, f.ctrlBottom, f.root, 7).forEach((p, i) => { if (i > 0) pts.push(p); });
    add(pts, false, 1.75, 'main');
    const mid = [(f.ctrlTop[0] + f.ctrlBottom[0]) / 2, (f.ctrlTop[1] + f.ctrlBottom[1]) / 2];
    add(smoothPts([f.root, mid, f.tip], false, 0.5, 4), false, 0.95, 'detail');
  }
  return items;
}

function makeWarp(local, m) {
  const spin = (local - 2.0) * 7.4 + 0.4;
  return (x, y) => {
    const dx = x - 500, dy = y - 548;
    const rr = Math.min(2.6, Math.hypot(dx / 300, dy / 300));
    const phi = Math.atan2(dy * 1.06, dx);
    const lx = 252 * Math.sin(3 * phi + spin) + 26 * rr * Math.cos(phi + spin * 0.6);
    const ly = 192 * Math.sin(2 * phi - spin * 0.9 + 0.6) + 22 * rr * Math.sin(phi + spin * 1.1);
    return [500 + lerp(dx, lx, m), 548 + lerp(dy, ly, m)];
  };
}
function warpCurves(local) {
  const spin = (local - 2.0) * 7.4 + 0.4;
  const curves = [];
  for (let k = 0; k < 3; k++) {
    const sp = spin - k * 0.20;
    const pts = [];
    for (let i = 0; i <= 180; i++) {
      const u = (i / 180) * TAU;
      pts.push([500 + (252 - k * 8) * Math.sin(3 * u + sp), 548 + (192 - k * 5) * Math.sin(2 * u - sp * 0.9 + 0.6)]);
    }
    curves.push({ pts, alpha: [0.95, 0.34, 0.16][k], w: [2.4, 2.0, 1.7][k] });
  }
  const pts4 = [];
  for (let i = 0; i <= 180; i++) {
    const u = (i / 180) * TAU;
    pts4.push([500 + 128 * Math.sin(5 * u + spin * 1.25), 548 + 108 * Math.sin(4 * u - spin * 1.05 + 0.3)]);
  }
  curves.push({ pts: pts4, alpha: 0.42, w: 1.7 });
  return curves;
}

function bucketsFromItems(items, warpFn) {
  const buckets = new Map(), dashed = [];
  for (const it of items) {
    let pts = it.pts;
    if (warpFn) { const wf = warpFn; pts = pts.map(p => wf(p[0], p[1])); }
    if (it.dash) { dashed.push({ it, pts }); continue; }
    const key = it.mat + '|' + it.w.toFixed(2);
    let b = buckets.get(key);
    if (!b) { b = { w: it.w, mat: it.mat, path: new Path2D() }; buckets.set(key, b); }
    const p = b.path;
    p.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
    if (it.closed) p.closePath();
  }
  return { buckets: [...buckets.values()], dashed };
}

function paintBuckets(ctx, buckets, trail) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (trail) {
    ctx.globalCompositeOperation = 'lighter';
    for (const b of buckets) {
      if (b.mat !== 'main') continue;
      ctx.lineWidth = b.w * 1.6;
      ctx.save(); ctx.translate(6, 0.6); ctx.strokeStyle = gr(0.055); ctx.stroke(b.path); ctx.restore();
      ctx.save(); ctx.translate(13, 1.6); ctx.strokeStyle = gr(0.032); ctx.stroke(b.path); ctx.restore();
    }
  }
  ctx.globalCompositeOperation = 'lighter';
  for (const b of buckets) {
    const layers = b.mat === 'main' ? [[5.8, 0.032], [2.9, 0.085], [1.55, 0.21]] : [[3.2, 0.025], [1.6, 0.09]];
    for (const L of layers) { ctx.lineWidth = b.w * L[0]; ctx.strokeStyle = gr(L[1]); ctx.stroke(b.path); }
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const b of buckets) {
    if (b.mat === 'main') {
      ctx.lineWidth = b.w; ctx.strokeStyle = 'rgba(102,255,70,0.98)'; ctx.stroke(b.path);
      if (b.w >= 1.9) { ctx.lineWidth = Math.max(0.7, b.w * 0.32); ctx.strokeStyle = hot(0.82); ctx.stroke(b.path); }
    } else {
      ctx.lineWidth = b.w; ctx.strokeStyle = 'rgba(57,255,20,0.58)'; ctx.stroke(b.path);
    }
  }
  ctx.restore();
}

function paintCurves(ctx, curves) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const c of curves) {
    const path = new Path2D();
    path.moveTo(c.pts[0][0], c.pts[0][1]);
    for (let i = 1; i < c.pts.length; i++) path.lineTo(c.pts[i][0], c.pts[i][1]);
    ctx.globalCompositeOperation = 'lighter';
    for (const L of [[6, 0.04], [3, 0.10], [1.6, 0.22]]) { ctx.lineWidth = c.w * L[0]; ctx.strokeStyle = gr(L[1] * c.alpha); ctx.stroke(path); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = c.w; ctx.strokeStyle = gr(0.95 * c.alpha); ctx.stroke(path);
    ctx.lineWidth = Math.max(0.6, c.w * 0.34); ctx.strokeStyle = hot(0.8 * c.alpha); ctx.stroke(path);
  }
  ctx.restore();
}

function paintDashed(ctx, dashed, alphaMul = 1) {
  ctx.save(); ctx.lineCap = 'butt';
  for (const d of dashed) {
    const p = new Path2D();
    p.moveTo(d.pts[0][0], d.pts[0][1]);
    for (let i = 1; i < d.pts.length; i++) p.lineTo(d.pts[i][0], d.pts[i][1]);
    ctx.setLineDash(d.it.dash); ctx.lineDashOffset = d.it.dashOffset || 0;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineWidth = d.it.w * 3.2; ctx.strokeStyle = gr(0.07 * alphaMul); ctx.stroke(p);
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineWidth = d.it.w; ctx.strokeStyle = gr(0.62 * alphaMul); ctx.stroke(p);
  }
  ctx.restore();
}

function drawJointDots(ctx, pts) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const p of pts) {
    const [x, y, r] = p;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r * 3.6);
    rg.addColorStop(0, 'rgba(205,255,170,0.95)');
    rg.addColorStop(0.28, 'rgba(57,255,20,0.48)');
    rg.addColorStop(1, 'rgba(57,255,20,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y, r * 3.6, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = 'rgba(235,255,220,0.95)';
  for (const p of pts) { ctx.beginPath(); ctx.arc(p[0], p[1], p[2], 0, TAU); ctx.fill(); }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 静态面板（缓存）
// ---------------------------------------------------------------------------
function screw(g, x, y, r) {
  const rg = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  rg.addColorStop(0, '#8d9682'); rg.addColorStop(0.55, '#3c4438'); rg.addColorStop(1, '#0a0d09');
  g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = Math.max(1, r * 0.16); g.stroke();
  g.strokeStyle = 'rgba(6,8,5,0.9)'; g.lineWidth = Math.max(1.2, r * 0.2); g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - r * 0.5, y - r * 0.42); g.lineTo(x + r * 0.5, y + r * 0.42);
  g.moveTo(x + r * 0.42, y - r * 0.5); g.lineTo(x - r * 0.42, y + r * 0.5); g.stroke();
  g.strokeStyle = 'rgba(220,230,200,0.22)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, r * 0.72, -2.5, -0.9); g.stroke();
}
function label(g, text, x, y, size, color, opts = {}) {
  drawText(g, text, x, y, Object.assign({ size, family: 'mono', color, align: 'left', baseline: 'alphabetic' }, opts));
}
function scaleTicks(g, cx, cy, r1, r2, a0, a1, n, color, lw = 1.6) {
  g.save(); g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'butt';
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * (i / n);
    const rr = (i % 5 === 0) ? r2 + 5 : r2;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); g.stroke();
  }
  g.restore();
}
function vent(g, x, y, w, n, step) {
  for (let i = 0; i < n; i++) {
    const yy = y + i * step;
    g.fillStyle = 'rgba(0,0,0,0.7)'; fillRoundRect(g, x, yy, w, step * 0.55, 3, 'rgba(2,4,2,0.72)');
    g.fillStyle = 'rgba(210,220,190,0.07)'; g.fillRect(x + 4, yy + step * 0.55, w - 8, 1.4);
  }
}
function pnPanel(g, x, y, w, h) {
  fillRoundRect(g, x + 3, y + 4, w, h, 14, 'rgba(0,0,0,0.55)');
  const lg = g.createLinearGradient(x, y, x + w, y + h);
  lg.addColorStop(0, '#303830'); lg.addColorStop(0.45, '#242b25'); lg.addColorStop(1, '#141915');
  fillRoundRect(g, x, y, w, h, 12, lg);
  roundRectPath(g, x, y, w, h, 12); g.strokeStyle = 'rgba(200,215,190,0.18)'; g.lineWidth = 2; g.stroke();
  roundRectPath(g, x + 5, y + 5, w - 10, h - 10, 9); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1.6; g.stroke();
}

// 标题铭牌单独成层：卷轴模式下固定在屏幕顶部，保证版块推进途中仍清晰可读。
function drawTitleOverlay(g) {
  // logo badge: little phosphor CRT mark
  fillRoundRect(g, 24, 27, 46, 46, 9, 'rgba(6,12,7,0.9)');
  roundRectPath(g, 24, 27, 46, 46, 9); g.strokeStyle = 'rgba(57,255,20,0.65)'; g.lineWidth = 2; g.stroke();
  g.save(); g.beginPath(); g.arc(47, 50, 14, 0, TAU); g.strokeStyle = gr(0.9); g.lineWidth = 2; g.stroke();
  g.beginPath(); for (let i = 0; i <= 22; i++) { const x = 35 + i * 1.1, y = 50 + Math.sin(i * 0.62) * 5.2; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); }
  g.strokeStyle = gr(0.95); g.lineWidth = 1.8; g.stroke(); g.restore();
  drawText(g, '示波器矢量图', 86, 67, { size: 50, weight: '700', family: 'hei', color: '#e4ffd8', letterSpacing: 2.5, shadowColor: 'rgba(57,255,20,0.55)', shadowBlur: 16 });
  drawText(g, 'OSCILLOSCOPE VECTOR', 87, 94, { size: 18.5, weight: '600', family: 'mono', color: '#9be487', letterSpacing: 2.2 });
  // right group title
  drawText(g, '1950 年代', 1372, 66, { size: 30, weight: '700', family: 'hei', color: '#e4ffd8', align: 'right', letterSpacing: 2, shadowColor: 'rgba(57,255,20,0.45)', shadowBlur: 12 });
  label(g, 'DC–20 MHz · 5-INCH CRT · SER. 016', 1372, 94, 15, '#8eab80', { align: 'right', letterSpacing: 1.2 });
  g.fillStyle = 'rgba(57,255,20,0.35)'; g.fillRect(965, 24, 1.5, 66); g.fillRect(1200, 24, 1.5, 66);
}

function drawPanelStatic(g) {
  g.save();
  g.translate(-LEFT, 0);
  // ---- chassis ----
  const lg = g.createLinearGradient(0, 0, 0, 1000);
  lg.addColorStop(0, '#20261f'); lg.addColorStop(0.3, '#2b322b'); lg.addColorStop(0.72, '#191e19'); lg.addColorStop(1, '#0a0d0a');
  g.fillStyle = lg; g.fillRect(LEFT, 0, VIEW_W, 1000);
  const rng = seededRandom('s16-brushed');
  for (let i = 0; i < 680; i++) {
    const y = rng() * 1000;
    g.fillStyle = rng() < 0.5 ? 'rgba(255,255,230,' + (0.012 + rng() * 0.028).toFixed(3) + ')' : 'rgba(0,0,0,' + (0.03 + rng() * 0.085).toFixed(3) + ')';
    g.fillRect(LEFT + rng() * (VIEW_W - 200), y, 40 + rng() * 280, 1);
  }
  const vg = g.createRadialGradient(500, 520, 260, 500, 520, 1080);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.7, 'rgba(0,0,0,0.16)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
  g.fillStyle = vg; g.fillRect(LEFT, 0, VIEW_W, 1000);

  // ---- top rail ----
  const tg = g.createLinearGradient(0, 0, 0, 110);
  tg.addColorStop(0, '#252d25'); tg.addColorStop(0.5, '#1a211b'); tg.addColorStop(1, '#10150f');
  g.fillStyle = tg; g.fillRect(LEFT, 0, VIEW_W, 108);
  g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(LEFT, 106, VIEW_W, 3);
  g.fillStyle = 'rgba(190,210,180,0.16)'; g.fillRect(LEFT, 104, VIEW_W, 1.2);
  for (let i = 0; i < 9; i++) screw(g, LEFT + 26 + i * 218, 16, 5.2);
  // ---- left panel ----
  pnPanel(g, -372, 122, 388, 846);
  // brand plate
  const bp = g.createLinearGradient(-352, 146, -12, 270);
  bp.addColorStop(0, '#6e7058'); bp.addColorStop(0.45, '#3b3e31'); bp.addColorStop(1, '#22251d');
  fillRoundRect(g, -352, 146, 340, 122, 7, bp);
  roundRectPath(g, -352, 146, 340, 122, 7); g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 3; g.stroke();
  roundRectPath(g, -347, 151, 330, 112, 5); g.strokeStyle = 'rgba(225,235,200,0.22)'; g.lineWidth = 1.4; g.stroke();
  for (const [sx, sy] of [[-341, 157], [-23, 157], [-341, 257], [-23, 257]]) { g.beginPath(); g.arc(sx, sy, 4, 0, TAU); g.fillStyle = '#171a14'; g.fill(); g.strokeStyle = 'rgba(220,230,200,0.25)'; g.lineWidth = 1; g.stroke(); }
  drawText(g, 'PEL-TRONIC', -182, 192, { size: 37, weight: '700', family: 'mono', color: '#d9e6c2', align: 'center', letterSpacing: 5, shadowColor: 'rgba(0,0,0,0.65)', shadowOffsetY: 2, shadowBlur: 0 });
  drawText(g, 'MODEL 516-A', -182, 219, { size: 17, family: 'mono', color: '#b9c9a4', align: 'center', letterSpacing: 4 });
  drawText(g, 'CATHODE-RAY OSCILLOSCOPE', -182, 243, { size: 12.5, family: 'mono', color: '#93a48b', align: 'center', letterSpacing: 1.6 });
  g.fillStyle = 'rgba(57,255,20,0.55)'; g.beginPath(); g.arc(-182, 254.5, 1.7, 0, TAU); g.fill();

  // knob scales (left)
  scaleTicks(g, -260, 418, 78, 86, -Math.PI * 1.25, Math.PI * 0.25, 10, 'rgba(215,225,200,0.55)', 1.7);
  drawText(g, 'INTENSITY', -260, 526, { size: 16, family: 'mono', color: '#c8d5b8', align: 'center', letterSpacing: 2.5 });
  drawText(g, '亮度', -260, 548, { size: 14, family: 'hei', color: '#7f927a', align: 'center' });
  scaleTicks(g, -92, 418, 66, 73, -Math.PI * 1.2, Math.PI * 0.2, 8, 'rgba(215,225,200,0.55)', 1.6);
  drawText(g, 'FOCUS', -92, 514, { size: 16, family: 'mono', color: '#c8d5b8', align: 'center', letterSpacing: 2.5 });
  drawText(g, '聚焦', -92, 536, { size: 14, family: 'hei', color: '#7f927a', align: 'center' });
  // vents
  vent(g, -338, 588, 320, 6, 13);
  // power toggle plate
  fillRoundRect(g, -342, 686, 146, 124, 8, 'rgba(8,12,8,0.55)');
  roundRectPath(g, -342, 686, 146, 124, 8); g.strokeStyle = 'rgba(190,210,180,0.18)'; g.lineWidth = 1.3; g.stroke();
  drawText(g, 'POWER', -270, 793, { size: 14, family: 'mono', color: '#bac8ab', align: 'center', letterSpacing: 2 });
  // toggle base
  fillRoundRect(g, -289, 718, 38, 56, 10, 'rgba(0,0,0,0.65)');
  fillRoundRect(g, -279, 718, 18, 30, 6, '#9ba78f'); fillRoundRect(g, -277, 720, 5, 24, 2, 'rgba(255,255,240,0.35)');
  drawText(g, 'ON', -246, 736, { size: 11, family: 'mono', color: '#93a48b' });
  drawText(g, 'OFF', -246, 762, { size: 11, family: 'mono', color: '#65705c' });
  // small calibration knob ticks + labels
  scaleTicks(g, -100, 716, 54, 60, -Math.PI * 1.25, Math.PI * 0.25, 10, 'rgba(215,225,200,0.5)', 1.5);
  drawText(g, 'CAL', -100, 798, { size: 15, family: 'mono', color: '#c8d5b8', align: 'center', letterSpacing: 2.5 });
  // position slider
  drawText(g, 'POSITION', -200, 846, { size: 13, family: 'mono', color: '#a9b89c', align: 'center', letterSpacing: 2 });
  fillRoundRect(g, -316, 864, 300, 8, 4, 'rgba(0,0,0,0.7)');
  fillRoundRect(g, -310, 866.5, 288, 3, 1.5, 'rgba(160,178,150,0.25)');
  fillRoundRect(g, -248, 855, 20, 26, 5, '#8d9981'); fillRoundRect(g, -245, 857, 5, 21, 2, 'rgba(255,255,235,0.3)');
  scaleTicks(g, -166, 880, 0, 0, 0, 1, 1, 'rgba(0,0,0,0)', 1);
  for (let i = 0; i <= 8; i++) { const x = -310 + i * 36; g.fillStyle = 'rgba(200,215,190,0.35)'; g.fillRect(x, 879, 1.2, i % 4 === 0 ? 8 : 4); }
  label(g, 'SER. No. 0016 · 1957', -270, 934, 12.5, '#7f9078', { align: 'center', letterSpacing: 1.3 });
  label(g, 'PEL-TRONIC INSTRUMENT CO.', -270, 951, 10.5, '#5d6c58', { align: 'center', letterSpacing: 1.1 });

  // ---- right panel ----
  pnPanel(g, 973, 122, 404, 846);
  drawText(g, 'VERTICAL / SWEEP', 1162, 157, { size: 14, family: 'mono', color: '#b7c8a9', align: 'center', letterSpacing: 3.2 });
  g.fillStyle = 'rgba(200,215,190,0.2)'; g.fillRect(1000, 169, 350, 1);
  // small knobs scales
  scaleTicks(g, 1066, 240, 52, 58, -Math.PI * 1.25, Math.PI * 0.25, 10, 'rgba(215,225,200,0.55)', 1.5);
  drawText(g, 'TIME/DIV', 1066, 310, { size: 13, family: 'mono', color: '#c8d5b8', align: 'center', letterSpacing: 2 });
  scaleTicks(g, 1203, 240, 52, 58, -Math.PI * 1.25, Math.PI * 0.25, 10, 'rgba(215,225,200,0.55)', 1.5);
  drawText(g, 'VOLTS/DIV', 1203, 310, { size: 13, family: 'mono', color: '#c8d5b8', align: 'center', letterSpacing: 2 });
  // small status column
  for (const [yy, tx] of [[215, 'TRIG'], [263, 'LINE'], [311, 'EXT']]) {
    g.beginPath(); g.arc(1322, yy, 5, 0, TAU); g.fillStyle = '#0c120c'; g.fill(); g.strokeStyle = 'rgba(205,220,190,0.4)'; g.lineWidth = 1.2; g.stroke();
    drawText(g, tx, 1338, yy + 4.5, { size: 12, family: 'mono', color: '#98a98e', letterSpacing: 1.3 });
  }
  // divider
  g.fillStyle = 'rgba(200,215,190,0.16)'; g.fillRect(986, 342, 380, 1.2);
  // target knob scale
  scaleTicks(g, KNOB.x, KNOB.y, 89, 99, -2.78, -0.42, 20, 'rgba(215,225,200,0.62)', 1.8);
  drawText(g, 'Y-T', 1008, 492, { size: 14, family: 'mono', color: '#f0e4c2', align: 'center', letterSpacing: 1.5 });
  drawText(g, 'X-Y', 1176, 489, { size: 14, family: 'mono', color: '#f0c66a', align: 'center', letterSpacing: 1.5 });
  drawText(g, 'SWEEP FUNCTION', KNOB.x, 776, { size: 18, family: 'mono', color: '#d2ddc0', align: 'center', letterSpacing: 3 });
  drawText(g, '扫描功能 · 请勿误触', KNOB.x, 800, { size: 14, family: 'hei', color: '#899b82', align: 'center', letterSpacing: 1 });
  // X-Y warning lamp ring
  g.beginPath(); g.arc(1236, 522, 9, 0, TAU); g.fillStyle = '#0a0f0a'; g.fill(); g.strokeStyle = 'rgba(205,220,190,0.5)'; g.lineWidth = 1.8; g.stroke();
  drawText(g, 'X-Y', 1256, 527, { size: 12.5, family: 'mono', color: '#a99f7c', letterSpacing: 1.5 });
  // right side toggles
  for (const [yy, tx, on] of [[380, 'INV', false], [444, 'CAL', true]]) {
    fillRoundRect(g, 1290, yy - 16, 54, 32, 6, 'rgba(0,0,0,0.55)');
    fillRoundRect(g, on ? 1318 : 1294, yy - 11, 20, 22, 5, on ? '#9aa88b' : '#646e5c');
    drawText(g, tx, 1279, yy + 5, { size: 13, family: 'mono', color: '#b1c0a4', align: 'right', letterSpacing: 1.5 });
  }
  // warning plate + vents
  fillRoundRect(g, 1000, 822, 350, 58, 7, 'rgba(30,20,12,0.7)');
  roundRectPath(g, 1000, 822, 350, 58, 7); g.strokeStyle = 'rgba(201,172,104,0.45)'; g.lineWidth = 1.4; g.stroke();
  drawText(g, 'CAUTION · HIGH VOLTAGE', 1175, 846, { size: 13.5, family: 'mono', color: '#c8b482', align: 'center', letterSpacing: 2.2 });
  drawText(g, '高压危险 · 请勿打开机壳', 1175, 867, { size: 12.5, family: 'hei', color: '#9b8d69', align: 'center', letterSpacing: 1 });
  vent(g, 1002, 892, 350, 3, 11);
  label(g, '50–60 Hz · 110 V · 45 W', 1175, 948, 11, '#66745f', { align: 'center', letterSpacing: 1.2 });

  g.restore();
}

// CRT 圆屏静态部分（金属外圈、刻度、玻璃底与网格）单独成层，便于卷轴时跟随主角。
function drawCrtStatic(g) {
  g.save();
  // ---- CRT surround ring ----
  g.save();
  g.beginPath(); g.arc(CR.cx, CR.cy, CR.ring + 22, 0, TAU); g.fillStyle = 'rgba(0,0,0,0.6)'; g.fill();
  const rg = g.createRadialGradient(CR.cx, CR.cy, 0, CR.cx, CR.cy, CR.ring);
  const R = CR.r, RO = CR.ring;
  const rs = (rr) => Math.min(0.999, rr / RO);
  rg.addColorStop(0, '#000000'); rg.addColorStop(rs(R - 8), '#020402');
  rg.addColorStop(rs(R + 1), '#0a0d0a'); rg.addColorStop(rs(R + 5), '#69735f'); rg.addColorStop(rs(R + 11), '#b4bca4');
  rg.addColorStop(rs(R + 17), '#7d8772'); rg.addColorStop(rs(R + 23), '#3e473a'); rg.addColorStop(rs(R + 29), '#8b947e');
  rg.addColorStop(rs(R + 35), '#242b22'); rg.addColorStop(rs(R + 40), '#070a07'); rg.addColorStop(1, '#030503');
  g.beginPath(); g.arc(CR.cx, CR.cy, RO, 0, TAU); g.arc(CR.cx, CR.cy, R - 9, 0, TAU, true);
  g.fillStyle = rg; g.fill('evenodd');
  g.restore();
  // ring tick scale
  g.save(); g.strokeStyle = 'rgba(215,230,200,0.34)'; g.lineWidth = 1.3;
  for (let i = 0; i < 120; i++) {
    const a = i / 120 * TAU, r1 = RO - 30, r2 = RO - (i % 10 === 0 ? 13 : 21);
    g.beginPath(); g.moveTo(CR.cx + Math.cos(a) * r1, CR.cy + Math.sin(a) * r1); g.lineTo(CR.cx + Math.cos(a) * r2, CR.cy + Math.sin(a) * r2); g.stroke();
  }
  g.restore();
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.26; screw(g, CR.cx + Math.cos(a) * (RO - 27), CR.cy + Math.sin(a) * (RO - 27), 6.4); }
  g.beginPath(); g.arc(CR.cx, CR.cy, R - 4, 0, TAU); g.strokeStyle = 'rgba(0,0,0,0.9)'; g.lineWidth = 9; g.stroke();
  g.beginPath(); g.arc(CR.cx, CR.cy, R - 9, 0, TAU); g.strokeStyle = 'rgba(150,180,140,0.25)'; g.lineWidth = 1.4; g.stroke();

  // ---- CRT screen base + graticule ----
  g.save();
  g.beginPath(); g.arc(CR.cx, CR.cy, CR.r - 8, 0, TAU); g.clip();
  const sg = g.createRadialGradient(CR.cx - 40, CR.cy - 60, 20, CR.cx, CR.cy, CR.r);
  sg.addColorStop(0, '#0b2612'); sg.addColorStop(0.55, '#06170c'); sg.addColorStop(0.86, '#031008'); sg.addColorStop(1, '#010603');
  g.fillStyle = sg; g.fillRect(CR.cx - CR.r, CR.cy - CR.r, CR.r * 2, CR.r * 2);
  const step = 76;
  g.lineWidth = 1.1; g.strokeStyle = 'rgba(57,255,20,0.135)';
  g.beginPath();
  for (let k = -4; k <= 4; k++) {
    g.moveTo(CR.cx + k * step, CR.cy - 400); g.lineTo(CR.cx + k * step, CR.cy + 400);
    g.moveTo(CR.cx - 400, CR.cy + k * step); g.lineTo(CR.cx + 400, CR.cy + k * step);
  }
  g.stroke();
  g.lineWidth = 1.6; g.strokeStyle = 'rgba(57,255,20,0.3)';
  g.beginPath(); g.moveTo(CR.cx - 400, CR.cy); g.lineTo(CR.cx + 400, CR.cy); g.moveTo(CR.cx, CR.cy - 400); g.lineTo(CR.cx, CR.cy + 400); g.stroke();
  // minor ticks on axes
  g.lineWidth = 1; g.strokeStyle = 'rgba(57,255,20,0.34)';
  g.beginPath();
  for (let i = -20; i <= 20; i++) {
    const off = i * step / 5;
    const len = i % 5 === 0 ? 0 : 4.5;
    g.moveTo(CR.cx + off, CR.cy - len); g.lineTo(CR.cx + off, CR.cy + len);
    g.moveTo(CR.cx - len, CR.cy + off); g.lineTo(CR.cx + len, CR.cy + off);
  }
  g.stroke();
  // static in-screen legends (kept inside circle chord)
  label(g, 'CH1  0.5 V/DIV', 252, 206, 12.5, 'rgba(120,255,90,0.62)', { letterSpacing: 1.4 });
  label(g, 'TIME 0.2 ms', 748, 206, 12.5, 'rgba(120,255,90,0.62)', { align: 'right', letterSpacing: 1.4 });
  // bottom measurement scale
  g.strokeStyle = 'rgba(57,255,20,0.5)'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(360, 914); g.lineTo(640, 914); g.stroke();
  for (let i = 0; i <= 10; i++) {
    const x = 360 + i * 28;
    g.beginPath(); g.moveTo(x, 914); g.lineTo(x, 914 - (i % 5 === 0 ? 7 : 4)); g.stroke();
  }
  for (let i = 0; i <= 4; i++) label(g, String(i * 50), 360 + i * 70, 933, 11, 'rgba(120,255,90,0.6)', { align: 'center' });
  // screen corner pins
  for (const [x, y] of [[218, 236], [782, 236], [218, 848], [782, 848]]) { g.beginPath(); g.arc(x, y, 3.2, 0, TAU); g.fillStyle = 'rgba(57,255,20,0.3)'; g.fill(); }
  g.restore();
  g.restore();
}

// ---------------------------------------------------------------------------
// 动态元件：旋钮、手、灯
// ---------------------------------------------------------------------------
function drawKnob(ctx, x, y, r, angle, hotKnob) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(x + 4, y + 6, r * 1.03, 0, TAU); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.08, x, y, r);
  g.addColorStop(0, '#59604f'); g.addColorStop(0.5, '#333a30'); g.addColorStop(1, '#11140f');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  // knurled skirt
  ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = Math.max(1.4, r * 0.045);
  for (let i = 0; i < 56; i++) {
    const a = i / 56 * TAU;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.87, y + Math.sin(a) * r * 0.87); ctx.lineTo(x + Math.cos(a) * r * 0.99, y + Math.sin(a) * r * 0.99); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(215,225,200,0.14)'; ctx.lineWidth = 1;
  for (let i = 0; i < 56; i += 2) {
    const a = i / 56 * TAU;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9); ctx.lineTo(x + Math.cos(a) * r * 0.98, y + Math.sin(a) * r * 0.98); ctx.stroke();
  }
  // top face
  const fg = ctx.createRadialGradient(x - r * 0.32, y - r * 0.36, r * 0.05, x, y, r * 0.74);
  fg.addColorStop(0, hotKnob ? '#5d6853' : '#4d5547'); fg.addColorStop(0.55, '#2a3027'); fg.addColorStop(1, '#12150f');
  ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(x, y, r * 0.74, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r * 0.66, 0, TAU); ctx.strokeStyle = 'rgba(210,225,195,0.14)'; ctx.lineWidth = 1.2; ctx.stroke();
  // pointer
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = 'rgba(0,0,0,0.7)'; fillRoundRect(ctx, r * 0.16 + 1.5, -r * 0.075 + 2, r * 0.58, r * 0.16, r * 0.08, 'rgba(0,0,0,0.65)');
  fillRoundRect(ctx, r * 0.16, -r * 0.075, r * 0.58, r * 0.15, r * 0.075, hotKnob ? '#ffe3a0' : '#e2e8d2');
  ctx.beginPath(); ctx.arc(r * 0.72, 0, r * 0.055, 0, TAU); ctx.fillStyle = hotKnob ? '#ffd37a' : '#f1f5e3'; ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r * 0.125, 0, TAU); ctx.fillStyle = '#181c15'; ctx.fill();
  ctx.strokeStyle = 'rgba(210,225,190,0.35)'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.restore();
}

function drawHand(ctx, local) {
  const enter = smoothstep(1.46, 1.9, local) * (1 - smoothstep(3.32, 3.8, local));
  if (enter <= 0.002) return;
  const turn = smoothstep(2.0, 2.16, local) * (1 - smoothstep(3.0, 3.12, local));
  const dx = (1 - enter) * 430 + 4, dy = (1 - enter) * 120 + 4;
  const OUT = '#11130e', SKIN = '#9b8568', SKIN_D = '#6d5d49', SKIN_L = '#c8b28c';
  ctx.save();
  ctx.translate(KNOB.x + dx, KNOB.y + dy);
  ctx.rotate(turn * 0.27);
  ctx.translate(-KNOB.x, -KNOB.y);
  // forearm
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUT; ctx.lineWidth = 112; ctx.beginPath(); ctx.moveTo(1272, 676); ctx.lineTo(1560, 806); ctx.stroke();
  ctx.strokeStyle = SKIN; ctx.lineWidth = 100; ctx.beginPath(); ctx.moveTo(1272, 676); ctx.lineTo(1560, 806); ctx.stroke();
  ctx.strokeStyle = SKIN_D; ctx.lineWidth = 30; ctx.beginPath(); ctx.moveTo(1290, 716); ctx.lineTo(1530, 842); ctx.stroke();
  ctx.strokeStyle = 'rgba(210,190,150,0.3)'; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(1276, 648); ctx.lineTo(1500, 754); ctx.stroke();
  // sleeve cuff
  ctx.strokeStyle = OUT; ctx.lineWidth = 130; ctx.beginPath(); ctx.moveTo(1484, 774); ctx.lineTo(1560, 809); ctx.stroke();
  ctx.strokeStyle = '#3d4a3e'; ctx.lineWidth = 118; ctx.beginPath(); ctx.moveTo(1490, 777); ctx.lineTo(1560, 811); ctx.stroke();
  ctx.strokeStyle = 'rgba(190,205,170,0.22)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(1468, 718); ctx.lineTo(1545, 754); ctx.stroke();
  // palm
  const palm = [[1246, 640], [1228, 590], [1182, 566], [1136, 578], [1128, 620], [1112, 660], [1136, 700], [1190, 724], [1244, 706], [1262, 676]];
  const drawBlob = (pts, fill) => {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i <= pts.length; i++) {
      const a = pts[i - 1], b = pts[i % pts.length], c = pts[(i + 1) % pts.length];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      ctx.quadraticCurveTo(a[0], a[1], mx, my);
    }
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  };
  ctx.strokeStyle = OUT; ctx.lineWidth = 10; ctx.lineJoin = 'round'; drawBlob(palm, OUT);
  ctx.save(); ctx.strokeStyle = SKIN; ctx.lineWidth = 3; ctx.fillStyle = SKIN; ctx.beginPath(); ctx.moveTo(palm[0][0], palm[0][1]);
  // simply shrink by redrawing with fill only
  drawBlob(palm, SKIN);
  ctx.restore();
  const cap = (a, b, w, fill) => {
    ctx.lineCap = 'round'; ctx.strokeStyle = OUT; ctx.lineWidth = w + 8; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.strokeStyle = fill; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  };
  // curled little fingers
  cap([1218, 700], [1170, 724], 27, SKIN_D);
  cap([1228, 676], [1170, 704], 29, SKIN);
  // thumb
  cap([1194, 692], [1108, 650], 40, SKIN);
  ctx.strokeStyle = 'rgba(208,188,148,0.4)'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(1180, 672); ctx.lineTo(1124, 642); ctx.stroke();
  // index finger (top) reaching the knob
  cap([1166, 612], [1086, 558], 34, SKIN);
  ctx.strokeStyle = 'rgba(214,192,152,0.42)'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(1150, 590); ctx.lineTo(1095, 552); ctx.stroke();
  // middle finger
  cap([1164, 642], [1100, 602], 31, SKIN);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(1144, 624); ctx.quadraticCurveTo(1124, 640, 1104, 614); ctx.stroke();
  // nail hints
  ctx.fillStyle = 'rgba(238,220,190,0.55)';
  ctx.beginPath(); ctx.ellipse(1096, 558, 8, 11, 0.76, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(1118, 652, 9, 11, 0.5, 0, TAU); ctx.fill();
  // knuckle crease
  ctx.strokeStyle = 'rgba(40,30,20,0.35)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(1153, 606); ctx.lineTo(1145, 620); ctx.moveTo(1150, 636); ctx.lineTo(1140, 650); ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 示波器里的远景波形、读数、路面
// ---------------------------------------------------------------------------
function strokeWave(ctx, pts, w, alpha) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = w * 4.2; ctx.strokeStyle = gr(0.05 * alpha); ctx.stroke();
  ctx.lineWidth = w * 1.9; ctx.strokeStyle = gr(0.14 * alpha); ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineWidth = w; ctx.strokeStyle = gr(0.62 * alpha); ctx.stroke();
}

function drawCrtFar(ctx, t, m) {
  // 四条背景波形
  const waves = [
    { y: 168, x0: 300, x1: 700, amp: 17, k: 0.034, w: 1.6, sp: 2.5, a: 1 },
    { y: 470, x0: 110, x1: 236, amp: 15, k: 0.058, w: 1.5, sp: -2.1, a: 0.8 },
    { y: 458, x0: 770, x1: 894, amp: 14, k: 0.055, w: 1.5, sp: 2.8, a: 0.8 },
  ];
  for (const wv of waves) {
    const pts = [];
    for (let x = wv.x0; x <= wv.x1; x += 2) {
      const y = wv.y + wv.amp * (1 + m * 1.5) * Math.sin((x - wv.x0) * wv.k * (1 + m * 0.9) + t * wv.sp)
        + m * wv.amp * 0.6 * Math.sin((x - wv.x0) * wv.k * 2.7 - t * 5.3);
      pts.push([x, y]);
    }
    strokeWave(ctx, pts, wv.w, wv.a);
    const e = pts[pts.length - 1];
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const rg = ctx.createRadialGradient(e[0], e[1], 0, e[0], e[1], 12);
    rg.addColorStop(0, gr(0.85)); rg.addColorStop(1, gr(0));
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(e[0], e[1], 12, 0, TAU); ctx.fill(); ctx.restore();
  }
  // 辅助小矢量示波窗（左上）
  ctx.save();
  const bx = 154, by = 302, bs = 78;
  ctx.fillStyle = 'rgba(3,12,6,0.72)'; fillRoundRect(ctx, bx, by, bs, bs, 9, 'rgba(3,12,6,0.72)');
  roundRectPath(ctx, bx, by, bs, bs, 9); ctx.strokeStyle = gr(0.35); ctx.lineWidth = 1.4; ctx.stroke();
  ctx.beginPath(); ctx.rect(bx + 4, by + 4, bs - 8, bs - 8); ctx.clip();
  const mini = [];
  for (let i = 0; i <= 90; i++) {
    const u = i / 90 * TAU;
    mini.push([bx + bs / 2 + 29 * Math.sin(3 * u + t * 2.1 + m * 4), by + bs / 2 + 25 * Math.sin(2 * u - t * 1.7)]);
  }
  ctx.beginPath(); ctx.moveTo(mini[0][0], mini[0][1]); for (let i = 1; i < mini.length; i++) ctx.lineTo(mini[i][0], mini[i][1]);
  ctx.strokeStyle = gr(0.45); ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = gr(0.95); ctx.lineWidth = 0.8; ctx.stroke();
  ctx.restore();
  label(ctx, 'X-Y AUX', bx + 6, by + 16, 9, 'rgba(120,255,90,0.5)', { letterSpacing: 0.6 });
}

function drawRoad(ctx, t, m) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const baseY = 848;
  const trace = (ts, dy) => {
    ctx.beginPath();
    for (let x = 176; x <= 824; x += 3) {
      const y = baseY + dy + (2.0 + m * 1.2) * Math.sin(x * 0.43 + ts * 39)
        + 1.15 * Math.sin(x * 1.71 - ts * 57 + 1.3) + 0.55 * Math.sin(x * 3.75 + ts * 23);
      if (x === 176) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  ctx.globalCompositeOperation = 'lighter';
  for (const L of [[8, 0.2, 0.4], [4.5, 0.38, 0.3], [2.4, 0.95, 0.34]]) {
    ctx.lineWidth = L[0]; ctx.strokeStyle = gr(L[1]); ctx.save(); ctx.translate(0, L[2]); trace(t, 0); ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(200,255,175,0.92)'; trace(t, 0);
  // moving beam segment
  ctx.globalCompositeOperation = 'lighter';
  const sx = 176 + ((t * 105) % 648);
  const grd = ctx.createLinearGradient(sx - 45, 0, sx + 45, 0);
  grd.addColorStop(0, gr(0)); grd.addColorStop(0.5, hot(0.85)); grd.addColorStop(1, gr(0));
  ctx.fillStyle = grd; ctx.fillRect(sx - 45, baseY - 8, 90, 8);
  ctx.restore();
  // 底缘刻度（扫描基线尺）
  ctx.save();
  for (let i = 0; i <= 18; i++) {
    const x = 220 + i * 31.1;
    ctx.strokeStyle = 'rgba(57,255,20,' + (i % 3 === 0 ? 0.5 : 0.25) + ')'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, 858); ctx.lineTo(x, 858 + (i % 3 === 0 ? 7 : 4)); ctx.stroke();
  }
  {
    const gx = 500 + ((t * 46) % 300) - 150;
    const rg = ctx.createLinearGradient(gx - 110, 0, gx + 110, 0);
    rg.addColorStop(0, gr(0)); rg.addColorStop(0.5, gr(0.12)); rg.addColorStop(1, gr(0));
    ctx.fillStyle = rg; ctx.fillRect(gx - 110, 856, 220, 12);
  }
  ctx.restore();
}

function drawGlass(ctx, t, m) {
  ctx.save();
  ctx.beginPath(); ctx.arc(CR.cx, CR.cy, CR.r - 8, 0, TAU); ctx.clip();
  // 玻璃斜向高光
  let hl = ctx.createLinearGradient(150, 110, 470, 470);
  hl.addColorStop(0, 'rgba(210,255,210,0.13)'); hl.addColorStop(0.45, 'rgba(160,255,160,0.03)'); hl.addColorStop(1, 'rgba(160,255,160,0)');
  ctx.fillStyle = hl;
  ctx.beginPath(); ctx.ellipse(300, 285, 250, 118, -0.72, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(255, 330, 166, 56, -0.72, 0, TAU); ctx.fillStyle = 'rgba(220,255,220,0.035)'; ctx.fill();
  // 扫描线
  ctx.fillStyle = 'rgba(0,0,0,0.07)';
  for (let y = 112; y < 972; y += 4) ctx.fillRect(CR.cx - CR.r, y, CR.r * 2, 1.2);
  // 边缘暗角
  const vg = ctx.createRadialGradient(CR.cx, CR.cy - 20, CR.r * 0.55, CR.cx, CR.cy, CR.r);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.72, 'rgba(0,0,0,0.12)'); vg.addColorStop(1, 'rgba(0,0,0,0.7)');
  ctx.fillStyle = vg; ctx.fillRect(CR.cx - CR.r, CR.cy - CR.r, CR.r * 2, CR.r * 2);
  // 刷新横带（很淡）
  const by = 112 + ((t * 74) % 840);
  const bg = ctx.createLinearGradient(0, by - 50, 0, by + 50);
  bg.addColorStop(0, 'rgba(57,255,20,0)'); bg.addColorStop(0.5, 'rgba(57,255,20,0.04)'); bg.addColorStop(1, 'rgba(57,255,20,0)');
  ctx.fillStyle = bg; ctx.fillRect(CR.cx - CR.r, by - 50, CR.r * 2, 100);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 主渲染
// ---------------------------------------------------------------------------
function render(ctx, t, env) {
  const start = env.seg.start;
  const local = t - start;
  const knobCue = CUES.scopeKnob - start;   // 2.0
  const snapCue = CUES.scopeSnap - start;   // 3.0

  // bar2 变形量：2.0 拧错→李萨如；3.0 拧回→迅速复原
  let m = 0;
  if (local >= knobCue && local < snapCue) m = smoothstep(knobCue, knobCue + 0.16, local);
  else if (local >= snapCue && local < snapCue + 0.14) m = 1 - smoothstep(snapCue, snapCue + 0.12, local);
  // 复原后的弹簧余震
  const settle = local > snapCue ? Math.exp(-(local - snapCue) * 12) * Math.sin((local - snapCue) * 42) : 0;
  const settleAmp = Math.max(0, settle) * 4.2;

  // 卷轴位移：圆屏组件（玻璃、刻度、荧光线稿）以主角本地位姿为中心，
  // 仪器外壳、旋钮与左右面板留在世界层，随版块一起向左滚动。
  const dx = Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
  const crtShift = -dx;

  // 静态机身（不含 CRT）
  const panel = kit.getCached('s16_panel_v5', 1778, 1000, (g) => { drawPanelStatic(g); });
  ctx.drawImage(panel, LEFT, 0, 1778, 1000);
  // 标题铭牌固定在屏幕顶部，版块推进途中仍清晰可读
  const titleLayer = kit.getCached('s16_title_v1', 1778, 110, (g) => { g.translate(-LEFT, 0); drawTitleOverlay(g); });
  ctx.drawImage(titleLayer, LEFT - dx, 0, 1778, 110);

  // 动态旋钮、灯与手（在屏幕圆之外，留在世界层随版块滑动）
  drawKnob(ctx, -260, 418, 64, -0.7);
  drawKnob(ctx, -92, 418, 54, 0.5);
  drawKnob(ctx, -100, 716, 46, 1.15);
  drawKnob(ctx, 1066, 240, 40, -0.95);
  drawKnob(ctx, 1203, 240, 40, 0.85);
  // target knob
  const turnIn = smoothstep(knobCue, knobCue + 0.16, local);
  const turnOut = smoothstep(snapCue, snapCue + 0.12, local);
  const turn = turnIn * (1 - turnOut);
  const bounce = local > snapCue ? Math.exp(-(local - snapCue) * 13) * Math.sin((local - snapCue) * 44) * 0.085 : 0;
  const knobAngle = KNOB.base + turn * (KNOB.target - KNOB.base) + bounce;
  drawKnob(ctx, KNOB.x, KNOB.y, KNOB.r, knobAngle, turn > 0.4);
  // knob motion arcs while twisting
  const twist = local > knobCue - 0.02 && local < knobCue + 0.22 ? 1 : (local > snapCue - 0.02 && local < snapCue + 0.16 ? 1 : 0);
  if (twist) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2; i++) {
      ctx.beginPath(); ctx.arc(KNOB.x, KNOB.y, KNOB.r + 20 + i * 13, -1.8 + (i ? 0.4 : 0), -1.1 + (i ? 0.4 : 0));
      ctx.strokeStyle = 'rgba(255,210,110,0.55)'; ctx.lineWidth = 3; ctx.stroke();
    }
    ctx.restore();
  }
  // X-Y warning lamp
  ctx.save();
  if (turn > 0.5) {
    const rg = ctx.createRadialGradient(1236, 522, 0, 1236, 522, 34);
    rg.addColorStop(0, 'rgba(255,196,90,0.85)'); rg.addColorStop(0.45, 'rgba(255,160,50,0.35)'); rg.addColorStop(1, 'rgba(255,160,50,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(1236, 522, 34, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd984'; ctx.beginPath(); ctx.arc(1236, 522, 6.2, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(16,18,12,0.82)'; ctx.fillRect(1252, 512, 38, 21);
    drawText(ctx, 'X-Y', 1256, 527, { size: 12.5, family: 'mono', color: '#ffd06a', letterSpacing: 1.5 });
  }
  ctx.restore();
  // power lamp (left panel)
  ctx.save();
  const blink = 0.82 + 0.18 * Math.sin(t * 5.2);
  const pg = ctx.createRadialGradient(-314, 800, 0, -314, 800, 26);
  pg.addColorStop(0, 'rgba(255,150,60,' + 0.75 * blink + ')'); pg.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(-314, 800, 26, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffb457'; ctx.beginPath(); ctx.arc(-314, 800, 5.6, 0, TAU); ctx.fill();
  ctx.restore();

  drawHand(ctx, local);

  // CRT 圆屏组件跟随主角（local 3.0 时 dx=0，与原构图重合）
  ctx.save();
  ctx.translate(crtShift, 0);
  const crtStatic = kit.getCached('s16_crt_static_v1', CRT_CACHE.size, CRT_CACHE.size, (g) => { g.translate(-CRT_CACHE.x, -CRT_CACHE.y); drawCrtStatic(g); });
  ctx.drawImage(crtStatic, CRT_CACHE.x, CRT_CACHE.y, CRT_CACHE.size, CRT_CACHE.size);

  // 圆屏内部是“圆屏局部坐标”：固定刻度与 pose 共用圆心 (500,540)。
  // 舞台已把 pose 平移 -dx 让其在屏幕上居中，而圆屏也平移了 -dx；二者只能取其一，
  // 所以这里临时清零 pose 的全局位移，让线稿随圆屏局部坐标一起平移（屏幕仍居中）。
  const savedPoseShift = getPoseShiftX();
  setPoseShiftX(0);

  // CRT 内动态内容
  ctx.save();
  ctx.beginPath(); ctx.arc(CR.cx, CR.cy, CR.r - 7, 0, TAU); ctx.clip();
  ctx.save();
  if (settleAmp > 0.01) { ctx.translate(0, settleAmp); }
  drawCrtFar(ctx, t, m);

  // 读数
  if (m > 0.05) {
    label(ctx, 'MODE  X-Y', 252, 228, 13, 'rgba(255,208,104,0.95)', { letterSpacing: 1.4 });
    label(ctx, 'LOCK  LOST', 748, 228, 13, 'rgba(255,208,104,0.95)', { align: 'right', letterSpacing: 1.4 });
    drawText(ctx, 'X-Y', 500, 889, { size: 22, weight: '700', family: 'mono', color: '#ffd06a', align: 'center', letterSpacing: 6, shadowColor: 'rgba(255,190,70,0.55)', shadowBlur: 14 });
  } else {
    label(ctx, 'MODE  Y-T', 252, 228, 13, 'rgba(120,255,90,0.62)', { letterSpacing: 1.4 });
    label(ctx, 'TRIG\'D', 748, 228, 13, 'rgba(120,255,90,0.72)', { align: 'right', letterSpacing: 1.4 });
    drawText(ctx, 'f = 120.0 Hz  ·  Vpp = 2.00 V', 500, 889, { size: 18.5, weight: '600', family: 'mono', color: 'rgba(130,255,100,0.8)', align: 'center', letterSpacing: 1.2 });
  }

  drawRoad(ctx, t, m);

  // 主体
  const pose = computePose(t);
  const items = buildSubject(pose);
  const warpFn = m > 0.001 ? makeWarp(local, m) : null;
  const { buckets, dashed } = bucketsFromItems(items, warpFn);
  const nearSeam = local < 0.5 || local > 5.5;
  if (m < 0.02) {
    // 磷光余辉：把前两帧的 pose 线稿以低亮度叠在下面，转动部件留下真实拖尾
    if (!nearSeam && settleAmp < 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const tr of [[0.03, 0.20], [0.065, 0.085]]) {
        const oldBuckets = bucketsFromItems(buildSubject(computePose(t - tr[0])), null).buckets;
        for (const b of oldBuckets) {
          if (b.mat !== 'main') continue;
          ctx.strokeStyle = gr(tr[1]); ctx.lineWidth = b.w * 0.92; ctx.stroke(b.path);
        }
      }
      ctx.restore();
    }
    paintBuckets(ctx, buckets, !nearSeam && settleAmp < 1);
    paintDashed(ctx, dashed);
    // 节点光点与矢量标注（变形时淡出）
    const dots = [
      [pose.head.eye.x, pose.head.eye.y, 3.1],
      [pose.wings.near.elbow.x, pose.wings.near.elbow.y, 3],
      [pose.wings.near.shoulder.x, pose.wings.near.shoulder.y, 3],
      [pose.wings.near.grip.x, pose.wings.near.grip.y, 3.2], [pose.wings.far.grip.x, pose.wings.far.grip.y, 2.4],
      [pose.legs.near.knee.x, pose.legs.near.knee.y, 3], [pose.legs.far.knee.x, pose.legs.far.knee.y, 2.4],
      [pose.legs.near.foot.x, pose.legs.near.foot.y, 2.6],
      [pose.bike.bb.x, pose.bike.bb.y, 3.4],
      [pose.bike.rearHub.x, pose.bike.rearHub.y, 3.6], [pose.bike.frontHub.x, pose.bike.frontHub.y, 3.6],
      [pose.bike.bell.x, pose.bike.bell.y, 2.2],
    ];
    drawJointDots(ctx, dots);
    drawAnnotations(ctx, pose, t, local);
  } else {
    if (m < 0.98) {
      paintBuckets(ctx, buckets, false);
      paintDashed(ctx, dashed, 0.7);
    } else {
      paintBuckets(ctx, buckets, true);
    }
    paintCurves(ctx, warpCurves(local));
    // 沿李萨如曲线游走的亮点
    const spin = (local - 2.0) * 7.4 + 0.4;
    const bd = [];
    for (let i = 0; i < 5; i++) {
      const u = (t * 4.6 + i * 1.26) % TAU;
      bd.push([500 + 252 * Math.sin(3 * u + spin), 548 + 192 * Math.sin(2 * u - spin * 0.9 + 0.6), 2.8]);
    }
    drawJointDots(ctx, bd);
  }
  ctx.restore();

  drawGlass(ctx, t, m);
  ctx.restore();
  ctx.restore();
  setPoseShiftX(savedPoseShift);

  // 复原瞬间的小电弧/火花
  if (local >= snapCue && local < snapCue + 0.3) {
    const u = (local - snapCue) / 0.3;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.translate(crtShift, 0);
    for (let i = 0; i < 10; i++) {
      const a = hash01(i, 3, 7) * TAU, r1 = 90 + u * 210 + hash01(i, 5) * 60, r2 = r1 + 26 + hash01(i, 9) * 40;
      ctx.strokeStyle = gr((1 - u) * 0.55); ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(500 + Math.cos(a) * r1, 548 + Math.sin(a) * r1 * 0.8); ctx.lineTo(500 + Math.cos(a) * r2, 548 + Math.sin(a) * r2 * 0.8); ctx.stroke();
    }
    ctx.restore();
  }
  // 全局过框高光（在 local 0 和 6 附近给出正常的辉光，不移动主体）
  const seamGlow = Math.max(0, 1 - Math.abs(local) / 0.5) * 0.1 + Math.max(0, 1 - Math.abs(local - 6) / 0.5) * 0.1;
  if (seamGlow > 0.001) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = gr(seamGlow); ctx.beginPath(); ctx.arc(CR.cx + crtShift, CR.cy, CR.r - 8, 0, TAU); ctx.fill(); ctx.restore();
  }
}

function drawAnnotations(ctx, pose, t, local) {
  ctx.save();
  ctx.globalAlpha = 0.82;
  const col = 'rgba(120,255,90,0.7)';
  label(ctx, 'ω 6.283 rad/s', 132, 420, 12.5, col, { letterSpacing: 1.1 });
  label(ctx, 'IK 206 / 166', 132, 439, 12.5, col, { letterSpacing: 1.1 });
  label(ctx, 'R 94.0', 174, 812, 12.5, col, { letterSpacing: 1.1 });
  // 半径标注
  ctx.strokeStyle = 'rgba(120,255,90,0.42)'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(pose.bike.rearHub.x - 78, pose.bike.rearHub.y + 33); ctx.lineTo(pose.bike.rearHub.x - 18, pose.bike.rearHub.y + 6); ctx.stroke();
  // 曲柄角
  const deg = ((pose.crankAngle * 180 / Math.PI) % 360).toFixed(0).padStart(3, '0');
  label(ctx, 'φ ' + deg + '°', 766, 812, 12.5, col, { align: 'right', letterSpacing: 1.1 });
  // 小十字准星
  ctx.strokeStyle = 'rgba(120,255,90,0.5)'; ctx.lineWidth = 1;
  const cr = [[500, 848], [pose.bike.bell.x, pose.bike.bell.y], [pose.head.eye.x, pose.head.eye.y]];
  for (const [x, y] of cr) {
    ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.moveTo(x, y - 9); ctx.lineTo(x, y + 9); ctx.stroke();
  }
  ctx.restore();
}

export default {
  id: 's16_oscilloscope',
  render,
};
