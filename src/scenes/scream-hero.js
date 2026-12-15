/**
 * 版块 13 私有重绘模块：表现主义长弧厚涂的鹈鹕 × 自行车。
 * 所有关节、轮廓、轮组与传动都直接取自共享 pose；轮廓带轻微的流动抖动，
 * 长弧笔触沿形体方向铺色，不用任何静态主角贴图。
 */

import { TAU, clamp, lerp, smoothstep } from '../kit/index.js';

const C = Object.freeze({
  ink: '#142232', ink2: '#0a1520', line: '#0e1a27',
  cream: '#f9ebb4', creamHi: '#fff5d2', creamSh: '#ebcd7d',
  yellow: '#f6c94f', amber: '#f1a238', orange: '#ed7d29', verm: '#dc4e22', red: '#c5361d',
  teal: '#30525e', tealDark: '#1d3847', navy: '#1c3144',
});

// ---------------------------------------------------------------------------
// 基础路径工具
// ---------------------------------------------------------------------------

function ellipsePts(cx, cy, rx, ry, rot = 0, n = 22) {
  const pts = []; const cr = Math.cos(rot); const sr = Math.sin(rot);
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU; const x = Math.cos(a) * rx; const y = Math.sin(a) * ry;
    pts.push({ x: cx + x * cr - y * sr, y: cy + x * sr + y * cr });
  }
  return pts;
}

function wobble(pts, amp, phase, freq = 1.15, closed = true) {
  if (!amp) return pts;
  const n = pts.length; const out = new Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const b = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
    let tx = b.x - a.x; let ty = b.y - a.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const off = amp * (Math.sin(i * freq + phase) + 0.42 * Math.sin(i * 2.37 + phase * 1.7 + 1.1));
    out[i] = { x: pts[i].x - ty * off, y: pts[i].y + tx * off };
  }
  return out;
}

function traceClosed(c, pts) {
  const n = pts.length; if (n < 3) return;
  c.beginPath();
  c.moveTo((pts[n - 1].x + pts[0].x) / 2, (pts[n - 1].y + pts[0].y) / 2);
  for (let i = 0; i < n; i += 1) { const p = pts[i]; const q = pts[(i + 1) % n]; c.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2); }
  c.closePath();
}

function traceOpen(c, pts) {
  const n = pts.length; if (n < 2) return;
  c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
  if (n === 2) { c.lineTo(pts[1].x, pts[1].y); return; }
  for (let i = 1; i < n - 1; i += 1) { const p = pts[i]; const q = pts[i + 1]; c.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2); }
  c.lineTo(pts[n - 1].x, pts[n - 1].y);
}

function fillClosed(c, pts, fill, stroke = null, lw = 0, amp = 0, phase = 0) {
  const w = wobble(pts, amp, phase, 1.15, true);
  traceClosed(c, w);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

function strokeOpen(c, pts, color, width, amp = 0, phase = 0, alpha = 1) {
  const w = wobble(pts, amp, phase, 1.25, false);
  c.save(); c.globalAlpha *= alpha; c.strokeStyle = color; c.lineWidth = width; traceOpen(c, w); c.stroke(); c.restore();
}

function quadPts(a, control, b, n = 12) {
  const pts = []; for (let i = 0; i < n; i += 1) { const u = i / (n - 1); const v = 1 - u; pts.push({ x: v * v * a.x + 2 * v * u * control.x + u * u * b.x, y: v * v * a.y + 2 * v * u * control.y + u * u * b.y }); }
  return pts;
}

function linePts(a, b, n = 9, bend = 0) {
  const pts = []; const dx = b.x - a.x; const dy = b.y - a.y; const l = Math.hypot(dx, dy) || 1;
  for (let i = 0; i < n; i += 1) { const u = i / (n - 1); pts.push({ x: a.x + dx * u - (dy / l) * bend * Math.sin(Math.PI * u), y: a.y + dy * u + (dx / l) * bend * Math.sin(Math.PI * u) }); }
  return pts;
}

function circ(c, x, y, r, fill, stroke = null, lw = 0) {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

function ribbonShape(pts, wAt) {
  const n = pts.length; const left = []; const right = [];
  for (let i = 0; i < n; i += 1) {
    const a = pts[Math.max(0, i - 1)]; const b = pts[Math.min(n - 1, i + 1)];
    let tx = b.x - a.x; let ty = b.y - a.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const w = wAt(n > 1 ? i / (n - 1) : 0) * 0.5;
    left.push({ x: pts[i].x - ty * w, y: pts[i].y + tx * w });
    right.push({ x: pts[i].x + ty * w, y: pts[i].y - tx * w });
  }
  return left.concat(right.reverse());
}

const taperEnd = (u) => Math.pow(Math.max(0, Math.sin(Math.PI * clamp(u, 0, 1))), 0.72) * 0.94 + 0.06;

// ---------------------------------------------------------------------------
// 轮组
// ---------------------------------------------------------------------------

function drawWheel(c, wheel, flow) {
  const cx = wheel.center.x; const cy = wheel.center.y; const r = wheel.radius;
  const ring = (rad, amp) => { const p = []; for (let i = 0; i < 40; i += 1) { const a = (i / 40) * TAU; const rr = rad + amp * Math.sin(a * 3 + flow * 1.1 + rad * 0.05) + amp * 0.45 * Math.sin(a * 5 - flow * 0.8 + 1.2); p.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr }); } return p; };
  // 轮胎暗底
  traceClosed(c, ring(r - 2, 2.2)); c.strokeStyle = C.line; c.lineWidth = 19; c.stroke();
  traceClosed(c, ring(r - 3, 2.2)); c.strokeStyle = '#2b201d'; c.lineWidth = 13; c.stroke();
  // 暖色轮圈光带
  traceClosed(c, ring(r - 10, 2.0)); c.strokeStyle = C.red; c.lineWidth = 6.6; c.stroke();
  traceClosed(c, ring(r - 15, 1.5)); c.strokeStyle = '#f5c352'; c.lineWidth = 3.4; c.globalAlpha = 0.92; c.stroke(); c.globalAlpha = 1;
  // 轮辐（来自 pose，随 wheelAngle 转动）
  c.save(); c.lineCap = 'round';
  for (let i = 0; i < wheel.spokes.length; i += 1) {
    const s = wheel.spokes[i];
    const mid = { x: (s.from.x + s.to.x) / 2 + Math.sin(flow + i) * 1.7, y: (s.from.y + s.to.y) / 2 + Math.cos(flow + i * 1.3) * 1.4 };
    const pts = quadPts(s.from, mid, s.to, 6);
    traceOpen(c, pts); c.strokeStyle = i % 4 === 0 ? '#f3a43a' : '#fbe9b0'; c.lineWidth = i % 4 === 0 ? 3.4 : 2.9; c.stroke();
  }
  c.restore();
  // 花鼓
  circ(c, cx, cy, 14, C.line); circ(c, cx, cy, 9, C.amber); circ(c, cx, cy, 4.4, C.line);
  circ(c, cx - 2.4, cy - 2.4, 2.2, '#fbe9b0');
}

// ---------------------------------------------------------------------------
// 车架、传动、车把与坐垫
// ---------------------------------------------------------------------------

function drawTube(c, a, b, w, main, flow, bend = 0, phase = 0) {
  let pts = linePts(a, b, 9, bend);
  pts = pts.map((p, i) => ({ x: p.x + Math.sin(i * 1.2 + phase + flow) * 1.2, y: p.y + Math.cos(i * 1.05 + phase + flow * 0.9) * 1.2 }));
  traceOpen(c, pts); c.strokeStyle = C.ink2; c.lineWidth = w + 6; c.stroke();
  traceOpen(c, pts); c.strokeStyle = main; c.lineWidth = w; c.stroke();
  const shifted = pts.map((p) => ({ x: p.x - 1.4, y: p.y - 1.8 }));
  traceOpen(c, shifted); c.strokeStyle = 'rgba(255,243,205,0.55)'; c.lineWidth = Math.max(1.4, w * 0.25); c.stroke();
}

function drawPolyTube(c, pts, w, main, flow, phase = 0) {
  const wavy = pts.map((p, i) => ({ x: p.x + Math.sin(i * 1.3 + phase + flow) * 1.2, y: p.y + Math.cos(i * 1.1 + phase + flow * 0.9) * 1.2 }));
  traceOpen(c, wavy); c.strokeStyle = C.ink2; c.lineWidth = w + 6; c.stroke();
  traceOpen(c, wavy); c.strokeStyle = main; c.lineWidth = w; c.stroke();
  const shifted = wavy.map((p) => ({ x: p.x - 1.2, y: p.y - 1.6 }));
  traceOpen(c, shifted); c.strokeStyle = 'rgba(255,243,205,0.5)'; c.lineWidth = Math.max(1.3, w * 0.24); c.stroke();
}

function drawWheelAndFrame(c, b, flow) {
  const f = b.frame;
  // 后三角：朱红
  drawTube(c, f.seatStay.front, f.seatStay.rear, 6.4, C.orange, flow, -2, 0.4);
  drawTube(c, f.chainStay.front, f.chainStay.rear, 6.8, C.verm, flow, 2, 1.1);
  // 前叉：金橙
  drawPolyTube(c, f.fork.points, 7.6, C.amber, flow, 2.3);
  // 主三角：琥珀金
  drawTube(c, f.seatTube.top, f.seatTube.bottom, 8.4, C.yellow, flow, 1.6, 0.2);
  drawTube(c, f.downTube.rear, f.downTube.front, 8.8, C.amber, flow, -1.6, 2.6);
  drawTube(c, f.topTube.rear, f.topTube.front, 8.2, C.yellow, flow, 1.4, 1.3);
  drawTube(c, f.seatCluster, f.seatPostTop, 5.2, '#6a4328', flow, 0, 1.9);
  drawTube(c, f.headTube.top, f.headTube.bottom, 10.4, C.red, flow, 0.8, 0.9);
  drawTube(c, f.steerTop, f.stemClamp, 5.8, C.amber, flow, 0, 0.4);
  // 接头小珠
  for (const [p, col] of [[f.bb, C.yellow], [f.seatCluster, C.amber], [f.seatPostTop, C.orange], [f.headTube.top, C.orange], [f.headTube.bottom, C.red], [f.fork.hub, C.cream], [f.chainStay.rear, C.cream]]) {
    circ(c, p.x, p.y, 8.2, C.ink2); circ(c, p.x, p.y, 5.2, col); circ(c, p.x - 1.6, p.y - 1.6, 1.6, C.creamHi);
  }
  // 车把
  drawPolyTube(c, b.handlebar.points, 7, C.navy, flow, 1.6);
  const g = b.handlebar.gripEnd; circ(c, g.x, g.y, 8.6, C.ink2); circ(c, g.x, g.y, 5.4, C.orange);
  // 车铃
  const bell = b.handlebar.bell; circ(c, bell.x, bell.y, 8, C.ink2); circ(c, bell.x, bell.y, 5, C.yellow); circ(c, bell.x - 1.4, bell.y - 1.6, 1.6, C.creamHi);
  // 坐垫
  const sd = b.saddle; fillClosed(c, sd.outline, C.navy, C.ink2, 5, 1.2, flow * 1.1);
  strokeOpen(c, [sd.topBack, sd.topFront, sd.nose], C.orange, 4.2, 1.0, flow, 0.9);
  strokeOpen(c, [sd.tail, sd.railMid], C.teal, 3, 0.9, flow + 1, 0.7);
}

function drawCrank(c, crank, far, flow) {
  const a = crank.armStart; const e = crank.armEnd;
  drawTube(c, a, e, far ? 6.4 : 8.2, far ? '#a35a25' : C.amber, flow, 1.2 * (far ? -1 : 1), far ? 1.3 : 0.4);
  const pd = crank.pedal; const w = pd.width; const h = Math.max(13, pd.bottom.y - pd.top.y + 9);
  c.save(); c.translate(pd.center.x, pd.center.y); c.rotate(far ? 0.02 : -0.015);
  c.fillStyle = C.ink2; c.beginPath(); c.rect(-w / 2 - 3, -h / 2 - 2, w + 6, h + 4); c.fill();
  c.fillStyle = far ? '#c2742a' : C.yellow; c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.fill();
  c.fillStyle = far ? '#8e4f22' : C.orange; c.beginPath(); c.rect(-w / 2, h / 2 - 4.4, w, 4.4); c.fill();
  c.restore();
  circ(c, e.x, e.y, far ? 4.4 : 5.4, C.ink2); circ(c, e.x, e.y, far ? 2.6 : 3.2, C.cream);
}

function drawDrive(c, b, flow) {
  // 链条
  const loop = b.chain.loop;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  traceOpen(c, loop.concat([loop[0]])); c.strokeStyle = C.ink2; c.lineWidth = 4.6; c.stroke();
  c.setLineDash([5, 7]); c.lineDashOffset = -flow * 8; c.strokeStyle = '#f5c257'; c.lineWidth = 1.8; traceOpen(c, loop.concat([loop[0]])); c.stroke();
  c.restore();
  // 牙盘与飞轮
  const ring = b.chainring;
  circ(c, ring.center.x, ring.center.y, ring.radius, null, C.ink2, 8);
  circ(c, ring.center.x, ring.center.y, ring.radius - 7, null, C.amber, 3.2);
  c.save(); c.strokeStyle = C.ink2; c.lineWidth = 3.2;
  for (let i = 0; i < 12; i += 1) { const a = ring.angle + (i / 12) * TAU; c.beginPath(); c.moveTo(ring.center.x + Math.cos(a) * (ring.radius - 6), ring.center.y + Math.sin(a) * (ring.radius - 6)); c.lineTo(ring.center.x + Math.cos(a) * (ring.radius + 1.5), ring.center.y + Math.sin(a) * (ring.radius + 1.5)); c.stroke(); }
  c.restore();
  circ(c, ring.center.x, ring.center.y, 12, C.ink2); circ(c, ring.center.x, ring.center.y, 7, C.yellow);
  const cog = b.cog; circ(c, cog.center.x, cog.center.y, cog.radius, null, C.ink2, 6); circ(c, cog.center.x, cog.center.y, cog.radius - 5, null, C.orange, 2.4);
  circ(c, cog.center.x, cog.center.y, 5, C.cream);
}

// ---------------------------------------------------------------------------
// 腿与蹼足
// ---------------------------------------------------------------------------

function drawLeg(c, leg, far, flow) {
  const thighCol = far ? '#a66027' : '#ea9a30';
  const shankCol = far ? '#8f4e24' : '#d97b28';
  const footCol = far ? '#b96e29' : '#f3ad39';
  const phase = far ? 2.1 : 0.5;
  drawTube(c, leg.hip, leg.hock, far ? 14 : 16.5, thighCol, flow, far ? -2 : 2.4, phase);
  drawTube(c, leg.hock, leg.ankle, far ? 11 : 12.8, shankCol, flow, far ? 1.6 : -1.8, phase + 1.3);
  circ(c, leg.hock.x, leg.hock.y, far ? 7.6 : 9, C.ink2); circ(c, leg.hock.x, leg.hock.y, far ? 5 : 6, C.yellow);
  circ(c, leg.ankle.x, leg.ankle.y, far ? 6.6 : 7.8, C.ink2); circ(c, leg.ankle.x, leg.ankle.y, far ? 3.8 : 4.6, C.cream);
  // 蹼足（来自 pose.foot.outline，贴合踏板接触点）
  fillClosed(c, leg.foot.outline, footCol, C.ink2, far ? 4.4 : 5.2, 1.0, flow + phase);
  c.save(); c.strokeStyle = C.ink2; c.lineWidth = 2.5; c.lineCap = 'round';
  for (const toe of leg.foot.toes) { traceOpen(c, quadPts(toe.base, toe.mid, toe.tip, 6)); c.stroke(); }
  c.restore();
  if (!far) strokeOpen(c, [leg.foot.ankle, leg.foot.instep, leg.foot.toe], 'rgba(255,238,176,0.62)', 3.4, 0.8, flow);
}

// ---------------------------------------------------------------------------
// 羽翼、尾羽、冠羽
// ---------------------------------------------------------------------------

function drawFeather(c, f, flow, pal, amp = 1.3) {
  const pts = quadPts(f.base, f.control, f.tip, 12);
  const w = f.width;
  const wavy = wobble(pts, amp, flow + f.width, 1.05, false);
  const outer = ribbonShape(wavy, (u) => (w + 5.5) * taperEnd(u));
  fillClosed(c, outer, C.ink2);
  const inner = ribbonShape(wavy, (u) => w * 0.88 * taperEnd(u));
  fillClosed(c, inner, pal.main);
  const hi = wavy.map((p, i) => ({ x: p.x - 1.2, y: p.y - 2.2 }));
  traceOpen(c, hi); c.strokeStyle = pal.hi; c.lineWidth = Math.max(1.6, w * 0.18); c.globalAlpha = 0.8; c.stroke(); c.globalAlpha = 1;
  strokeOpen(c, wavy, pal.rib, 2.2, 0, 0, 0.9);
}

function drawTail(c, feathers, flow) {
  const pal = { main: '#2f4d5d', hi: '#6b9aa2', rib: '#f4b23e' };
  for (let i = 0; i < feathers.length; i += 1) {
    const f = feathers[i];
    const pts = quadPts(f.base, f.control, f.tip, 12);
    const wavy = wobble(pts, 1.6, flow * 1.1 + i, 1.0, false);
    const outer = ribbonShape(wavy, (u) => (f.width + 7) * taperEnd(u));
    fillClosed(c, outer, C.ink2);
    const inner = ribbonShape(wavy, (u) => f.width * 0.86 * taperEnd(u));
    fillClosed(c, inner, i % 2 === 0 ? '#35586a' : '#2a4758');
    const hi = wavy.map((p) => ({ x: p.x, y: p.y - 2.4 }));
    traceOpen(c, hi); c.strokeStyle = i % 2 === 0 ? '#f4a236' : '#6a98a4'; c.lineWidth = 3.4; c.globalAlpha = 0.82; c.stroke(); c.globalAlpha = 1;
    strokeOpen(c, wavy, '#f6c057', 1.9, 0, 0, 0.75);
  }
}

function drawCrest(c, crest, flow) {
  for (let i = 0; i < crest.length; i += 1) {
    const f = crest[i];
    drawFeather(c, f, flow * 1.15 + 0.8, { main: i % 2 === 0 ? '#e9912f' : '#2f4d5d', hi: '#fbe29a', rib: '#13202d' }, 1.9);
  }
}

function drawWing(c, wing, far, flow) {
  const base = far ? '#d8ba77' : '#f2d184';
  const wob = wobble(wing.covertsOutline, 1.6, flow * 1.15 + (far ? 2 : 0), 1.15, true);
  traceClosed(c, wob); c.fillStyle = base; c.fill();
  // 覆羽上的层叠羽片长弧（裁剪在覆羽内）
  c.save(); traceClosed(c, wob); c.clip();
  // 下缘暖橙阴影与上缘象牙高光
  traceOpen(c, quadPts({ x: wing.shoulder.x - 46, y: wing.shoulder.y + 66 }, { x: wing.elbow.x - 8, y: wing.elbow.y + 48 }, { x: wing.wrist.x - 44, y: wing.wrist.y + 34 }, 10)); c.strokeStyle = 'rgba(234,145,47,0.62)'; c.lineWidth = 20; c.stroke();
  traceOpen(c, quadPts({ x: wing.shoulder.x + 16, y: wing.shoulder.y + 8 }, { x: wing.elbow.x + 24, y: wing.elbow.y + 2 }, { x: wing.wrist.x - 16, y: wing.wrist.y - 12 }, 10)); c.strokeStyle = 'rgba(255,247,214,0.82)'; c.lineWidth = 13; c.stroke();
  const featherArcs = [
    [{ x: 540, y: 414 }, { x: 504, y: 446 }, { x: 521, y: 481 }],
    [{ x: 560, y: 417 }, { x: 522, y: 444 }, { x: 548, y: 492 }],
    [{ x: 582, y: 426 }, { x: 548, y: 458 }, { x: 584, y: 502 }],
    [{ x: 604, y: 446 }, { x: 576, y: 468 }, { x: 624, y: 507 }],
    [{ x: 622, y: 468 }, { x: 604, y: 480 }, { x: 648, y: 509 }],
  ];
  for (let i = 0; i < featherArcs.length; i += 1) {
    const f = featherArcs[i];
    if (far) continue;
    traceOpen(c, quadPts(f[0], f[1], f[2], 8)); c.strokeStyle = i % 2 === 0 ? 'rgba(196,86,30,0.72)' : 'rgba(232,142,42,0.72)'; c.lineWidth = 4.6; c.stroke();
    traceOpen(c, quadPts({ x: f[0].x - 4, y: f[0].y + 1 }, { x: f[1].x - 4, y: f[1].y + 1 }, { x: f[2].x - 4, y: f[2].y + 1 }, 8)); c.strokeStyle = 'rgba(255,244,206,0.62)'; c.lineWidth = 2.2; c.stroke();
  }
  c.restore();
  // 覆羽轮廓
  traceClosed(c, wob); c.strokeStyle = C.ink2; c.lineWidth = far ? 5 : 5.6; c.lineJoin = 'round'; c.stroke();
  // 初级飞羽（深蓝黑长羽，从腕/手向后拖曳）
  for (let i = 0; i < wing.primaries.length; i += 1) {
    const f = wing.primaries[i];
    drawFeather(c, f, flow * 1.1 + i * 0.45, far ? { main: '#203640', hi: '#3d6370', rib: '#b5762f' } : { main: '#2e4e60', hi: '#6a9aa3', rib: '#f6b33e' }, 1.7);
  }
  // 手部小圆（搭在把上）
  if (!far && wing.hand) { circ(c, wing.hand.x, wing.hand.y, 10, C.ink2); circ(c, wing.hand.x, wing.hand.y, 6, C.yellow); }
}

// ---------------------------------------------------------------------------
// 躯干、颈、头、喙囊
// ---------------------------------------------------------------------------

function drawTorso(c, p, flow) {
  const torso = p.torso;
  const base = wobble(torso.outline, 2.2, flow * 0.8, 1.15, true);
  traceClosed(c, base);
  c.fillStyle = C.cream; c.fill();
  c.save(); traceClosed(c, base); c.clip();
  // 腹部焦橙大弧；背部象牙高光；臀部暗蓝绿
  strokeOpen(c, quadPts({ x: 380, y: 501 }, { x: 458, y: 548 }, { x: 562, y: 500 }, 12), '#ee8b2c', 36, 1.5, flow + 0.5, 0.78);
  strokeOpen(c, quadPts({ x: 408, y: 432 }, { x: 480, y: 396 }, { x: 586, y: 400 }, 12), C.creamHi, 30, 1.8, flow * 1.2, 0.92);
  strokeOpen(c, quadPts({ x: 382, y: 486 }, { x: 408, y: 510 }, { x: 456, y: 524 }, 8), '#2e5360', 34, 1.5, flow + 1.4, 0.52);
  // 顺形体的长弧笔触
  const bands = [
    [{ x: 420, y: 448 }, { x: 492, y: 420 }, { x: 578, y: 420 }, '#f3c256', 9, 0.75],
    [{ x: 402, y: 472 }, { x: 480, y: 440 }, { x: 572, y: 437 }, '#f7d77c', 8, 0.8],
    [{ x: 398, y: 494 }, { x: 470, y: 470 }, { x: 556, y: 458 }, '#f5b94b', 8, 0.7],
    [{ x: 414, y: 508 }, { x: 468, y: 492 }, { x: 532, y: 478 }, '#e98d30', 7, 0.62],
    [{ x: 448, y: 408 }, { x: 520, y: 392 }, { x: 592, y: 404 }, '#fff7d8', 6.5, 0.8],
  ];
  for (let i = 0; i < bands.length; i += 1) { const b = bands[i]; strokeOpen(c, quadPts(b[0], b[1], b[2], 10), b[3], b[4], 1.4, flow * 1.1 + i * 0.7, b[5]); }
  c.restore();
  // 轮廓重描（墨线，略带粗细变化）
  traceClosed(c, base); c.strokeStyle = C.ink2; c.lineWidth = 7; c.lineJoin = 'round'; c.stroke();
  traceClosed(c, wobble(torso.outline, 1.2, flow + 0.7, 1.3, true)); c.strokeStyle = 'rgba(255,243,205,0.4)'; c.lineWidth = 2; c.stroke();
}

function drawNeck(c, p, flow) {
  const nk = p.neck; const phase = flow * 1.2;
  fillClosed(c, nk.outline, '#f9eab4', null, 0, 1.4, phase);
  c.save(); traceClosed(c, wobble(nk.outline, 1.4, phase, 1.15, true)); c.clip();
  for (let i = 2; i <= 13; i += 3) {
    const a = nk.left[i]; const b = nk.right[i];
    const mid = { x: (a.x + b.x) / 2 + 8, y: (a.y + b.y) / 2 - 4 };
    traceOpen(c, quadPts(a, mid, b, 6)); c.strokeStyle = i % 2 === 0 ? 'rgba(241,162,56,0.62)' : 'rgba(237,125,41,0.5)'; c.lineWidth = 5.5; c.stroke();
  }
  c.restore();
  fillClosed(c, nk.outline, null, C.ink2, 6, 1.4, phase);
}

function drawHead(c, p, flow) {
  const h = p.head; const phase = flow * 1.1;
  fillClosed(c, ellipsePts(h.center.x, h.center.y, h.rx + 2.5, h.ry + 2.5, h.angle, 20), '#f9eab4', C.ink2, 6.2, 1.2, phase);
  // 眼周橙黄斑
  const patch = p.eyes.near.patch;
  fillClosed(c, ellipsePts(patch.x, patch.y, patch.rx + 2.4, patch.ry + 1.6, patch.angle || 0, 16), '#f1a238');
  // 近眼
  const e = p.eyes.near;
  circ(c, e.center.x, e.center.y, e.radius + 4.2, '#fff8de', C.ink2, 4);
  circ(c, e.center.x, e.center.y, e.irisRadius + 1.4, '#6b3f1d');
  circ(c, e.center.x, e.center.y, e.irisRadius - 0.6, '#f0a63a');
  circ(c, e.center.x + 0.8, e.center.y + 0.4, e.pupilRadius, C.ink2);
  circ(c, e.glint.x, e.glint.y, 2.5, '#fffdf0');
  // 远眼（稍小，位于近眼右上）
  const ef = p.eyes.far;
  circ(c, ef.center.x, ef.center.y, ef.radius + 1.4, '#fff8de', C.ink2, 3);
  circ(c, ef.center.x + 1, ef.center.y + 0.4, ef.pupilRadius + 0.6, C.ink2);
  // 眼上眉线
  strokeOpen(c, [{ x: e.center.x - 14, y: e.center.y - 14 }, { x: e.center.x - 2, y: e.center.y - 18 }, { x: e.center.x + 13, y: e.center.y - 15 }], C.ink2, 4.2, 0.7, phase, 0.95);
}

function drawBeak(c, p, flow) {
  const ub = p.upperBeak; const lb = p.lowerBeak; const pouch = p.pouch; const phase = flow * 1.15;
  // 下喙
  fillClosed(c, lb.outline, '#cf5c23', C.ink2, 4.8, 1.1, phase + 1);
  // 上喙
  fillClosed(c, ub.outline, '#efab3c', null, 0, 1.25, phase);
  c.save(); traceClosed(c, wobble(ub.outline, 1.25, phase, 1.15, true)); c.clip();
  strokeOpen(c, ub.ridge.map((q) => ({ x: q.x, y: q.y + 6 })), '#fbe7a0', 8, 1.1, phase, 0.9);
  strokeOpen(c, ub.ridge.map((q) => ({ x: q.x, y: q.y + 19 })), '#cf5b21', 6, 1.0, phase + 0.5, 0.62);
  strokeOpen(c, [{ x: ub.ridge[0].x + 8, y: ub.ridge[0].y + 22 }, { x: 780, y: 305 }, { x: ub.tip.x - 12, y: ub.tip.y - 2 }], '#f2b047', 5, 1.0, phase, 0.6);
  c.restore();
  fillClosed(c, ub.outline, null, C.ink2, 6, 1.25, phase);
  strokeOpen(c, ub.ridge, C.ink2, 3.2, 1.0, phase, 0.95);
  // 鼻孔
  const n = p.beak.nostril;
  fillClosed(c, ellipsePts(n.x, n.y, n.rx + 1.2, n.ry + 1.4, n.angle, 10), C.ink2);
  // 喉囊：大块金橙，沿囊形铺长弧
  fillClosed(c, pouch.outline, '#f2a338', null, 0, 1.5, phase + 0.5);
  c.save(); traceClosed(c, wobble(pouch.outline, 1.5, phase + 0.5, 1.15, true)); c.clip();
  const bx = pouch.base.x; const tx = pouch.tip.x; const bot = pouch.bottom;
  for (let i = 0; i < 5; i += 1) {
    const u = 0.12 + i * 0.18; const sx = lerp(bx, tx, u); const sy = lerp(700, 640, u) - 60;
    const ex = lerp(sx, bot.x, 0.42 + i * 0.08); const ey = bot.y + 4 - i * 3;
    traceOpen(c, quadPts({ x: sx, y: sy - 130 }, { x: (sx + ex) / 2 - 28, y: (sy + ey) / 2 }, { x: ex, y: ey }, 8));
    c.strokeStyle = i % 2 === 0 ? 'rgba(248,207,99,0.85)' : 'rgba(224,111,37,0.75)'; c.lineWidth = 7.5 - i * 0.7; c.stroke();
  }
  // 囊底亮斑与暗弧
  strokeOpen(c, quadPts({ x: 722, y: 398 }, { x: 756, y: 416 }, { x: 792, y: 402 }, 8), '#fbe7a0', 12, 1.0, phase, 0.72);
  strokeOpen(c, quadPts({ x: 700, y: 350 }, { x: 724, y: 398 }, { x: 754, y: 414 }, 8), '#c7481e', 8, 1.0, phase + 1, 0.55);
  c.restore();
  fillClosed(c, pouch.outline, null, C.ink2, 6.4, 1.5, phase + 0.5);
  // 喙尖小钩
  strokeOpen(c, [ub.tip, ub.hookTip, { x: ub.hookTip.x - 7, y: ub.hookTip.y - 2 }], C.ink2, 3.6, 0, 0, 0.9);
}

// ---------------------------------------------------------------------------
// 入口
// ---------------------------------------------------------------------------

/** 以表现主义长弧重绘共享 pose 的鹈鹕 × 自行车（pose 已平移 -dx，屏幕上居中）。 */
export function drawScreamHero(ctx, pose, local = 3) {
  if (!pose || !pose.pelican || !pose.bike) return;
  const p = pose.pelican; const b = pose.bike;
  const flow = local * 1.15;
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 远侧腿与远侧曲柄（在车架之后）
  drawCrank(ctx, b.crank.far, true, flow);
  drawLeg(ctx, p.legs.far, true, flow);
  // 轮组与车架
  drawWheel(ctx, b.wheels.rear, flow);
  drawWheel(ctx, b.wheels.front, flow);
  drawWheelAndFrame(ctx, b, flow);
  drawDrive(ctx, b, flow);
  drawCrank(ctx, b.crank.near, false, flow);
  // 远侧翼
  drawWing(ctx, p.wings.far, true, flow);
  // 尾羽、躯干、颈、冠羽、头与喙
  drawTail(ctx, p.tailFeathers, flow);
  drawTorso(ctx, p, flow);
  drawCrest(ctx, p.crest, flow);
  drawNeck(ctx, p, flow);
  drawHead(ctx, p, flow);
  drawBeak(ctx, p, flow);
  // 近侧腿、近侧翼
  drawLeg(ctx, p.legs.near, false, flow);
  drawWing(ctx, p.wings.near, false, flow);
  ctx.restore();
}