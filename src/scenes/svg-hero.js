/**
 * 版块 21「现代极简 SVG 矢量与代码线框」主角重绘模块。
 *
 * 所有轮廓、切线、控制点都由 env.screenPose 的实时几何生成：
 *   - 线框阶段：骨架参考线常驻，随后 16 个部件按 REVEAL 窗口逐笔写出青色贝塞尔线框；
 *   - 揭示阶段：以躯干心为圆心的扫描圆向外扩张，圆内是精修成稿（象牙白羽毛 / 暖橙喉囊 / 金属青车架）；
 *   - 成稿阶段：线框淡出、控制手柄收起，4.42s 后保持完整成稿，仍随共享 pose 蹬踏起伏。
 * 模块不读 DOM、不保存跨帧状态；颜色与几何全部从传入的 pose 派生。
 */

import {
  TAU, clamp, lerp, smoothstep, easeOutCubic, easeInOutCubic, quadraticPoint, sampleCatmullRom,
  sampleQuadratic, leafOutline, tracePolyline, mod,
} from '../kit/index.js';

/** 成稿调色板：深墨、象牙白、暖橙与克制的青色金属。 */
export const SVG_COLORS = Object.freeze({
  ink: '#07131F',
  inkSoft: '#0E2233',
  ivoryHi: '#FFFDF8',
  ivory: '#F7EFE1',
  ivoryMid: '#E9DDC8',
  ivoryShade: '#BCC8CE',
  ivoryDeep: '#8FA6B4',
  cyan: '#4DE8FF',
  cyanHi: '#C8FAFF',
  cyanLo: '#2AAFC9',
  amberHi: '#FFEFC2',
  amber: '#FFC66B',
  orange: '#F59B45',
  orangeDeep: '#D9792F',
  amberShade: '#A85325',
  coral: '#EF6A4F',
  coralDeep: '#B64633',
  tealHi: '#7CE6EF',
  teal: '#2D9DB4',
  tealDeep: '#15566C',
  tealShade: '#0B3044',
  navy: '#071C2B',
});
const C = SVG_COLORS;

// ---------------------------------------------------------------------------
// 进度：线框逐部件写出 → 扫描圆揭示 → 成稿保持
// ---------------------------------------------------------------------------

const REVEAL = {
  wheelRear: [-0.3, 0.7],
  wheelFront: [-0.22, 0.8],
  frame: [0.02, 1.1],
  drivetrain: [0.68, 1.55],
  legFar: [0.68, 1.48],
  legNear: [0.78, 1.6],
  tail: [0.72, 1.52],
  torso: [0.58, 1.72],
  wingFar: [0.95, 1.72],
  neck: [1.08, 1.9],
  wingNear: [1.22, 2.05],
  head: [1.42, 2.02],
  crest: [1.6, 2.2],
  beak: [1.65, 2.35],
  pouch: [1.78, 2.56],
  eye: [2.12, 2.62],
};

/** 侧栏部件清单（组 id、显示名、由哪些 REVEAL 键合成进度）。 */
export const PART_GROUPS = Object.freeze([
  { id: 'wheels', label: 'wheels', sub: 'x2', parts: ['wheelRear', 'wheelFront'] },
  { id: 'frame', label: 'frame', sub: 'tubes', parts: ['frame'] },
  { id: 'drivetrain', label: 'drivetrain', sub: 'chain', parts: ['drivetrain'] },
  { id: 'legs', label: 'legs', sub: 'IK', parts: ['legFar', 'legNear'] },
  { id: 'torso', label: 'torso', sub: 'path', parts: ['torso'] },
  { id: 'tail', label: 'tail', sub: 'x5', parts: ['tail'] },
  { id: 'wings', label: 'wings', sub: 'x2', parts: ['wingFar', 'wingNear'] },
  { id: 'neck', label: 'neck', sub: 'spline', parts: ['neck'] },
  { id: 'head', label: 'head', sub: 'ellipse', parts: ['head'] },
  { id: 'crest', label: 'crest', sub: 'x4', parts: ['crest'] },
  { id: 'beak', label: 'beak', sub: 'curve', parts: ['beak'] },
  { id: 'pouch', label: 'pouch', sub: 'fill', parts: ['pouch'] },
  { id: 'eye', label: 'eye', sub: 'iris', parts: ['eye'] },
]);

/** 成稿在 local=4.42 完成；其后保持到最后。 */
export const COMMIT_LOCAL = 4.42;

/** 给定 local 返回所有动画标量（纯函数）。 */
export function heroTimeline(local) {
  const L = Number.isFinite(local) ? local : 0;
  const rev = {};
  for (const key of Object.keys(REVEAL)) {
    const span = REVEAL[key];
    rev[key] = smoothstep(span[0], span[1], L);
  }
  const fillP = smoothstep(2.86, COMMIT_LOCAL, L);
  const wireAlpha = 1 - smoothstep(0.42, 0.985, fillP);
  const guideAlpha = 1 - smoothstep(0.1, 0.78, fillP);
  const handlesAlpha = smoothstep(-0.05, 0.6, L) * (1 - smoothstep(3.3, 4.18, L));
  // 成稿后保留 58% 的坐标标注：它们不遮挡主角，是"会呼吸的 SVG 展示"的一部分
  const labelsAlpha = smoothstep(0.7, 1.15, L) * (1 - 0.42 * smoothstep(3.8, 4.3, L));
  const uiAlpha = smoothstep(-0.35, 0.25, L);
  const commitFlash = smoothstep(4.34, 4.44, L) * (1 - smoothstep(4.46, 5.2, L));
  return {
    local: L, rev, fillP, wireAlpha, guideAlpha, handlesAlpha, labelsAlpha, uiAlpha,
    commitFlash, committed: L >= COMMIT_LOCAL,
  };
}

/** 某部件组当前总进度 0..1（侧栏用）。 */
export function groupProgress(tl, group) {
  let sum = 0;
  for (const id of group.parts) sum += tl.rev[id] || 0;
  return sum / group.parts.length;
}

/** 扫描圆圆心跟随躯干实时几何。 */
export function heroScanCenter(pose) {
  const tc = pose.pelican.torso.center;
  return { x: tc.x + 40, y: tc.y + 79 };
}

/** 扫描圆半径（fillP∈[0,1]）。最大 480 足以包住整只鹈鹕与单车。 */
export function heroScanRadius(tl) {
  return 10 + 470 * Math.pow(clamp(tl.fillP, 0, 1), 1.35);
}

// ---------------------------------------------------------------------------
// 基础几何辅助
// ---------------------------------------------------------------------------

function polar(c, r, a) {
  return { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r };
}

function circlePoints(center, r, n, start) {
  const s = start === undefined ? -Math.PI / 2 : start;
  const out = [];
  for (let i = 0; i < n; i += 1) out.push(polar(center, r, s + (i / n) * TAU));
  return out;
}

function ellipsePoints(center, rx, ry, rot, n, start) {
  const s = start === undefined ? -Math.PI / 2 : start;
  const c = Math.cos(rot);
  const sn = Math.sin(rot);
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const a = s + (i / n) * TAU;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    out.push({ x: center.x + x * c - y * sn, y: center.y + x * sn + y * c });
  }
  return out;
}

function polyLen(pts, closed) {
  let total = 0;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

/** 把折线前 frac（按弧长）追进当前路径（调用方 beginPath）。 */
function tracePartial(ctx, pts, frac, closed) {
  if (!pts || pts.length < 2 || frac <= 0) return;
  if (frac >= 1) { tracePolyline(ctx, pts, !!closed); return; }
  const total = polyLen(pts, closed);
  const target = total * frac;
  let acc = 0;
  const n = closed ? pts.length : pts.length - 1;
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < n; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (acc + d >= target) {
      const u = d > 0 ? (target - acc) / d : 0;
      ctx.lineTo(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
      return;
    }
    ctx.lineTo(b.x, b.y);
    acc += d;
  }
}

/** 取折线上按弧长 frac 处的点（线框笔尖/扫描头用）。 */
function pointAtLength(pts, frac, closed) {
  const total = polyLen(pts, closed);
  const target = total * clamp(frac, 0, 1);
  let acc = 0;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (acc + d >= target) {
      const u = d > 0 ? (target - acc) / d : 0;
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    }
    acc += d;
  }
  const last = pts[pts.length - 1];
  return { x: last.x, y: last.y };
}

function smoothClosed(pts, per) {
  return sampleCatmullRom(pts, per || 8, true);
}

function fillPoly(ctx, pts, fill, closed) {
  ctx.beginPath();
  tracePolyline(ctx, pts, closed !== false);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokePoly(ctx, pts, color, width, closed, dash, dashOffset) {
  ctx.save();
  ctx.beginPath();
  tracePolyline(ctx, pts, !!closed);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (dash) { ctx.setLineDash(dash); ctx.lineDashOffset = dashOffset || 0; }
  ctx.stroke();
  ctx.restore();
}

function roundRectPoints(cx, cy, w, h, r) {
  const x0 = cx - w / 2;
  const y0 = cy - h / 2;
  const rr = Math.min(r, w / 2, h / 2);
  const pts = [];
  const arc = (ax, ay, from, to) => {
    for (let i = 0; i <= 5; i += 1) {
      const a = from + ((to - from) * i) / 5;
      pts.push({ x: ax + Math.cos(a) * rr, y: ay + Math.sin(a) * rr });
    }
  };
  arc(x0 + w - rr, y0 + rr, -Math.PI / 2, 0);
  arc(x0 + w - rr, y0 + h - rr, 0, Math.PI / 2);
  arc(x0 + rr, y0 + h - rr, Math.PI / 2, Math.PI);
  arc(x0 + rr, y0 + rr, Math.PI, Math.PI * 1.5);
  return pts;
}

function featherLeaf(f, seg) {
  return leafOutline(f.base, f.control, f.tip, f.width, seg || 18, 0.38);
}

// ---------------------------------------------------------------------------
// 线框：由 pose 实时生成的分部件描线表
// ---------------------------------------------------------------------------

function wheelWire(wheel) {
  const c = wheel.center;
  const out = [];
  out.push({ pts: circlePoints(c, wheel.radius, 68), closed: true, w: 2.0 });
  out.push({ pts: circlePoints(c, 104, 56), closed: true, w: 1.25, soft: true });
  for (const spoke of wheel.spokes) out.push({ pts: [spoke.from, spoke.to], w: 1.05, soft: true });
  out.push({ pts: circlePoints(c, 11.6, 20), closed: true, w: 1.45, soft: true });
  out.push({ pts: circlePoints(c, 3.2, 10), closed: true, w: 1.0, soft: true });
  return out;
}

function frameWire(b) {
  const f = b.frame;
  const out = [];
  out.push({ pts: [f.chainStay.front, f.chainStay.rear], w: 1.5 });
  out.push({ pts: [f.seatStay.front, f.seatStay.rear], w: 1.4 });
  out.push({ pts: [f.seatTube.bottom, f.seatTube.top], w: 1.9 });
  out.push({ pts: [f.topTube.rear, f.topTube.front], w: 1.9 });
  out.push({ pts: [f.downTube.rear, f.downTube.front], w: 2.0 });
  out.push({ pts: [f.headTube.top, f.headTube.bottom], w: 2.2 });
  out.push({ pts: f.fork.points, w: 2.0 });
  out.push({ pts: [f.seatPostTop, f.seatCluster], w: 1.4 });
  out.push({ pts: [f.steerTop, f.stemClamp], w: 1.5 });
  out.push({ pts: sampleCatmullRom(b.handlebar.points, 6, false), w: 1.9 });
  out.push({ pts: [b.handlebar.gripStart, b.handlebar.gripEnd], w: 1.5, soft: true });
  out.push({ pts: smoothClosed(b.saddle.outline, 6), closed: true, w: 1.9 });
  out.push({ pts: [b.saddle.railA, b.saddle.railMid, b.saddle.railB], w: 1.0, soft: true });
  out.push({ pts: [b.handlebar.lever[0], b.handlebar.lever[1], b.handlebar.lever[2]], w: 1.0, soft: true });
  return out;
}

function driveWire(b) {
  const out = [];
  const ring = b.chainring;
  const cog = b.cog;
  out.push({ pts: circlePoints(ring.center, ring.radius, 44), closed: true, w: 1.95 });
  out.push({ pts: circlePoints(ring.center, ring.radius - 13, 32), closed: true, w: 1.1, soft: true });
  for (let i = 0; i < 5; i += 1) {
    const a = b.crankAngle + (i / 5) * TAU;
    out.push({ pts: [polar(ring.center, 6, a), polar(ring.center, ring.radius - 13, a)], w: 1.1, soft: true });
  }
  out.push({ pts: circlePoints(cog.center, cog.radius, 26), closed: true, w: 1.5 });
  out.push({ pts: b.chain.loop, closed: true, w: 1.35, soft: true });
  for (const key of ['far', 'near']) {
    const crank = b.crank[key];
    out.push({ pts: [crank.armStart, crank.armEnd], w: key === 'near' ? 2.0 : 1.6 });
    const pd = crank.pedal;
    out.push({ pts: roundRectPoints(pd.center.x, pd.center.y, pd.width, pd.thickness + 1.4, 3.6), closed: true, w: 1.55 });
  }
  return out;
}

function legWire(leg) {
  const out = [];
  out.push({ pts: [leg.hip, leg.hock], w: 1.9 });
  out.push({ pts: [leg.hock, leg.ankle], w: 1.6 });
  out.push({ pts: smoothClosed(leg.foot.outline, 5), closed: true, w: 1.8 });
  for (const toe of leg.foot.toes) out.push({ pts: sampleQuadratic(toe.base, toe.mid, toe.tip, 8), w: 1.0, soft: true });
  out.push({ pts: circlePoints(leg.hock, 8.6, 16), closed: true, w: 1.2, soft: true });
  out.push({ pts: circlePoints(leg.ankle, 5.6, 14), closed: true, w: 1.1, soft: true });
  return out;
}

function feathersWire(feathers, w, opts) {
  const out = [];
  const centerline = !opts || opts.centerline !== false;
  for (const f of feathers) {
    const leaf = featherLeaf(f, 12);
    out.push({ pts: leaf.polygon, closed: true, w: w || 1.5 });
    if (centerline) out.push({ pts: sampleQuadratic(f.base, f.control, f.tip, 10), w: 1.0, soft: true });
  }
  return out;
}

function wingWire(wing, far) {
  // 远侧翼大部分被躯干遮挡：线框只留覆羽轮廓与飞羽中轴，避免穿过身体的乱线
  if (far) {
    const out = [{ pts: smoothClosed(wing.covertsOutline, 7), closed: true, w: 1.7, soft: true }];
    for (const f of wing.primaries) out.push({ pts: sampleQuadratic(f.base, f.control, f.tip, 10), w: 1.0, soft: true });
    return out;
  }
  const out = feathersWire(wing.primaries, 1.45, { centerline: false });
  out.push({ pts: smoothClosed(wing.covertsOutline, 7), closed: true, w: 2.05 });
  return out;
}

/** 汇总某时刻全部线框描线。 */
export function buildWireParts(pose) {
  const p = pose.pelican;
  const b = pose.bike;
  const parts = {};
  parts.wheelRear = wheelWire(b.wheels.rear);
  parts.wheelFront = wheelWire(b.wheels.front);
  parts.frame = frameWire(b);
  parts.drivetrain = driveWire(b);
  parts.legFar = legWire(p.legs.far);
  parts.legNear = legWire(p.legs.near);
  parts.tail = feathersWire(p.tailFeathers, 1.55, { centerline: false });
  parts.torso = [{ pts: smoothClosed(p.torso.outline, 9), closed: true, w: 2.35 }];
  parts.wingFar = wingWire(p.wings.far, true);
  parts.wingNear = wingWire(p.wings.near, false);
  parts.neck = [
    { pts: p.neck.outline, closed: true, w: 2.2 },
    { pts: p.neck.points, w: 1.05, soft: true },
  ];
  parts.head = [
    { pts: ellipsePoints(p.head.center, p.head.rx, p.head.ry, p.head.angle, 48), closed: true, w: 2.3 },
    { pts: ellipsePoints(p.head.center, p.head.rx - 8, p.head.ry - 8, p.head.angle, 32), closed: true, w: 1.0, soft: true },
  ];
  parts.crest = feathersWire(p.crest, 1.5);
  parts.beak = [
    { pts: smoothClosed(p.upperBeak.outline, 8), closed: true, w: 2.25 },
    { pts: p.upperBeak.ridge, w: 1.05, soft: true },
    { pts: smoothClosed(p.lowerBeak.outline, 6), closed: true, w: 1.7 },
  ];
  parts.pouch = [
    { pts: smoothClosed(p.pouch.outline, 9), closed: true, w: 2.35 },
    { pts: sampleQuadratic(p.pouch.base, { x: p.pouch.bottom.x - 30, y: p.pouch.bottom.y - 26 }, p.pouch.outline[4], 10), w: 1.0, soft: true },
    { pts: sampleQuadratic(p.pouch.base, { x: p.pouch.outline[7].x - 20, y: p.pouch.outline[7].y - 6 }, p.pouch.outline[7], 10), w: 1.0, soft: true },
  ];
  parts.eye = [
    { pts: circlePoints(p.eyes.near.center, p.eyes.near.radius, 18), closed: true, w: 1.7 },
    { pts: circlePoints(p.eyes.near.center, p.eyes.near.irisRadius, 14), closed: true, w: 1.0, soft: true },
    { pts: circlePoints(p.eyes.near.center, p.eyes.near.pupilRadius, 10), closed: true, w: 1.1, soft: true },
    { pts: circlePoints(p.eyes.far.center, p.eyes.far.radius, 14), closed: true, w: 1.3 },
  ];
  return parts;
}

/** 线框层：先淡青光晕、再亮青线芯，按部件 reveal 用弧长段描出。 */
export function drawHeroWire(ctx, pose, tl) {
  if (tl.wireAlpha <= 0.01) return;
  const parts = buildWireParts(pose);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const keys = Object.keys(parts);
  for (let pass = 0; pass < 2; pass += 1) {
    for (const key of keys) {
      const r = tl.rev[key];
      if (r <= 0.001) continue;
      const strokes = parts[key];
      for (const s of strokes) {
        if (pass === 0) {
          const glow = s.soft ? 0 : 1;
          if (glow) {
            ctx.strokeStyle = 'rgba(77,232,255,' + (0.085 * tl.wireAlpha).toFixed(4) + ')';
            ctx.lineWidth = s.w + 4.6;
          } else {
            ctx.strokeStyle = 'rgba(90,205,235,' + (0.42 * tl.wireAlpha).toFixed(4) + ')';
            ctx.lineWidth = s.w * 0.95;
          }
          ctx.beginPath();
          tracePartial(ctx, s.pts, r, s.closed);
          ctx.stroke();
        } else if (!s.soft) {
          ctx.strokeStyle = 'rgba(128,240,255,' + (0.93 * tl.wireAlpha).toFixed(4) + ')';
          ctx.lineWidth = s.w;
          ctx.beginPath();
          tracePartial(ctx, s.pts, r, s.closed);
          ctx.stroke();
          if (r > 0.6) {
            ctx.strokeStyle = 'rgba(232,253,255,' + (0.6 * tl.wireAlpha * smoothstep(0.6, 1, r)).toFixed(4) + ')';
            ctx.lineWidth = Math.max(0.7, s.w * 0.38);
            ctx.beginPath();
            tracePartial(ctx, s.pts, r, s.closed);
            ctx.stroke();
          }
        }
      }
    }
  }
  // 正在书写的部件：在笔尖位置点一颗冷光
  for (const key of keys) {
    const r = tl.rev[key];
    if (r <= 0.001 || r >= 0.999) continue;
    let lead = null;
    for (const s of parts[key]) { if (!s.soft) { lead = s; break; } }
    if (!lead) lead = parts[key][0];
    if (!lead) continue;
    const head = pointAtLength(lead.pts, r, lead.closed);
    const a = tl.wireAlpha;
    const glow = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 16);
    glow.addColorStop(0, 'rgba(232,253,255,' + (0.95 * a).toFixed(3) + ')');
    glow.addColorStop(0.3, 'rgba(120,238,255,' + (0.55 * a).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(77,232,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(head.x, head.y, 16, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(244,254,255,' + (0.96 * a).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(head.x, head.y, 2.7, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(180,246,255,' + (0.7 * a).toFixed(3) + ')';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(head.x - 7, head.y); ctx.lineTo(head.x + 7, head.y);
    ctx.moveTo(head.x, head.y - 7); ctx.lineTo(head.x, head.y + 7);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 骨架参考线（起笔前即存在，随揭示淡出）
// ---------------------------------------------------------------------------

export function drawHeroGuides(ctx, pose, tl, t) {
  const a = tl.guideAlpha;
  if (a <= 0.01) return;
  const p = pose.pelican;
  const b = pose.bike;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const line = (pts, color, width, dash, offset) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    if (dash) { ctx.setLineDash(dash); ctx.lineDashOffset = offset || 0; } else ctx.setLineDash([]);
    ctx.beginPath();
    tracePolyline(ctx, pts, false);
    ctx.stroke();
  };
  const circleDash = (c, r, color, width, dash, offset) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash || []);
    ctx.lineDashOffset = offset || 0;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, TAU);
    ctx.stroke();
  };
  const dot = (pt, r, color) => {
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, TAU);
    ctx.fill();
  };

  // 英雄中轴：从标题下方贯穿到锚点
  line([{ x: 500, y: 196 }, { x: 500, y: 842 }], 'rgba(80,205,232,' + (0.2 * a).toFixed(3) + ')', 1, [2, 11], -((t * 14) % 13));

  // 双轮辅助圆、十字中心与半径
  for (const wheel of [b.wheels.rear, b.wheels.front]) {
    const c = wheel.center;
    circleDash(c, wheel.radius, 'rgba(86,214,240,' + (0.55 * a).toFixed(3) + ')', 1.25, [4, 9], -((t * 20) % 13));
    circleDash(c, 104, 'rgba(86,214,240,' + (0.2 * a).toFixed(3) + ')', 1, [2, 8], 0);
    line([{ x: c.x - 16, y: c.y }, { x: c.x + 16, y: c.y }], 'rgba(92,215,240,' + (0.55 * a).toFixed(3) + ')', 1.1);
    line([{ x: c.x - 13, y: c.y + 2 }, { x: c.x + 17, y: c.y + 2 }], 'rgba(92,215,240,' + (0.55 * a).toFixed(3) + ')', 1.1);
    line([{ x: c.x, y: c.y - 15 }, { x: c.x, y: c.y + 15 }], 'rgba(92,215,240,' + (0.55 * a).toFixed(3) + ')', 1.1);
    line([c, { x: c.x, y: 842 }], 'rgba(92,215,240,' + (0.3 * a).toFixed(3) + ')', 1, [3, 6], 0);
    dot(c, 2.6, 'rgba(160,240,255,' + (0.85 * a).toFixed(3) + ')');
  }

  // 曲柄轨迹与腿骨
  circleDash(b.frame.bb, 40, 'rgba(86,214,240,' + (0.4 * a).toFixed(3) + ')', 1.1, [3, 6], -((t * 30) % 9));
  for (const leg of [p.legs.far, p.legs.near]) {
    line([leg.hip, leg.hock, leg.ankle], 'rgba(92,215,240,' + (0.55 * a).toFixed(3) + ')', 1.25);
    dot(leg.hip, 2.4, 'rgba(160,240,255,' + (0.8 * a).toFixed(3) + ')');
    dot(leg.hock, 2.8, 'rgba(160,240,255,' + (0.85 * a).toFixed(3) + ')');
    dot(leg.ankle, 2.2, 'rgba(160,240,255,' + (0.8 * a).toFixed(3) + ')');
  }

  // 躯干脊柱、颈中心线、翅骨链、喙轴
  line(smoothClosed(p.torso.outline, 9).concat([smoothClosed(p.torso.outline, 9)[0]]), 'rgba(80,205,232,' + (0.22 * a).toFixed(3) + ')', 1, [5, 10], 0);
  const spine = sampleCatmullRom([p.torso.rump, p.torso.center, p.torso.chest], 12, false);
  line(spine, 'rgba(100,220,245,' + (0.55 * a).toFixed(3) + ')', 1.4);
  line(p.neck.points, 'rgba(100,220,245,' + (0.5 * a).toFixed(3) + ')', 1.3);
  dot(p.neck.base, 2.4, 'rgba(160,240,255,' + (0.8 * a).toFixed(3) + ')');
  dot(p.neck.head, 2.4, 'rgba(160,240,255,' + (0.8 * a).toFixed(3) + ')');
  const wn = p.wings.near;
  line([wn.shoulder, wn.elbow, wn.wrist, wn.hand], 'rgba(100,220,245,' + (0.42 * a).toFixed(3) + ')', 1.2);
  line([p.upperBeak.ridge[0], p.upperBeak.ridge[2], p.upperBeak.tip], 'rgba(100,220,245,' + (0.4 * a).toFixed(3) + ')', 1.1, [3, 6], 0);
  line([p.pouch.base, p.pouch.bottom, p.pouch.tip], 'rgba(100,220,245,' + (0.34 * a).toFixed(3) + ')', 1.1, [3, 6], 0);
  line([p.head.center, p.upperBeak.tip], 'rgba(100,220,245,' + (0.28 * a).toFixed(3) + ')', 1, [2, 7], 0);

  // 锚点十字
  const ax = 500;
  const ay = 842;
  line([{ x: ax - 15, y: ay }, { x: ax + 15, y: ay }], 'rgba(169,245,255,' + (0.85 * a).toFixed(3) + ')', 1.5);
  line([{ x: ax, y: ay - 15 }, { x: ax, y: ay + 1 }], 'rgba(169,245,255,' + (0.85 * a).toFixed(3) + ')', 1.5);
  circleDash({ x: ax, y: ay }, 8, 'rgba(169,245,255,' + (0.8 * a).toFixed(3) + ')', 1.2, null, 0);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 贝塞尔控制点 / 切线手柄（全部由 pose 点实时派生）
// ---------------------------------------------------------------------------

function tangentHandle(p, prev, next, factor) {
  let dx = next.x - prev.x;
  let dy = next.y - prev.y;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  const reach = Math.hypot(next.x - prev.x, next.y - prev.y) * (factor || 0.42);
  return [{ x: p.x - dx * reach, y: p.y - dy * reach }, { x: p.x + dx * reach, y: p.y + dy * reach }];
}

function buildHandleGizmos(pose) {
  const p = pose.pelican;
  const b = pose.bike;
  const g = [];
  const node = (anchor, handles) => g.push({ anchor, handles: handles.slice(0, 2) });

  // 前叉三次贝塞尔：真实控制点 control1 / control2
  const fork = b.frame.fork;
  g.push({ anchor: fork.crown, handles: [fork.control1] });
  g.push({ anchor: fork.hub, handles: [fork.control2] });

  // 车把：平滑曲线的锚点与相邻手柄
  const hb = b.handlebar.points;
  g.push({ anchor: hb[1], handles: [hb[0], hb[2]] });
  g.push({ anchor: hb[3], handles: [hb[2], hb[4]] });

  // 喉囊底部锚点与切线
  const po = p.pouch.outline;
  g.push({ anchor: po[4], handles: tangentHandle(po[4], po[3], po[5], 0.36) });

  // 躯干三点锚与切线
  const to = p.torso.outline;
  g.push({ anchor: to[0], handles: tangentHandle(to[0], to[to.length - 1], to[1], 0.3) });
  g.push({ anchor: to[4], handles: tangentHandle(to[4], to[3], to[5], 0.34) });
  g.push({ anchor: to[9], handles: tangentHandle(to[9], to[8], to[10], 0.34) });

  // 颈部样条两点
  g.push({ anchor: p.neck.points[5], handles: [p.neck.points[3], p.neck.points[7]] });
  g.push({ anchor: p.neck.points[10], handles: [p.neck.points[8], p.neck.points[12]] });

  // 头部椭圆：右端点与上下切线手柄（kappa = 0.5523）
  const kx = p.head.rx * 0.5523;
  const ky = p.head.ry * 0.5523;
  const ca = Math.cos(p.head.angle);
  const sa = Math.sin(p.head.angle);
  const rot = (x, y) => ({ x: p.head.center.x + x * ca - y * sa, y: p.head.center.y + x * sa + y * ca });
  g.push({ anchor: rot(p.head.rx, 0), handles: [rot(p.head.rx, -ky), rot(p.head.rx, ky)] });
  g.push({ anchor: rot(-p.head.rx, 0), handles: [rot(-p.head.rx, -ky), rot(-p.head.rx, ky)] });

  // 双轮顶点：圆弧三次逼近的切线手柄
  for (const wheel of [b.wheels.rear, b.wheels.front]) {
    const c = wheel.center;
    const h = wheel.radius * 0.5523;
    node({ x: c.x, y: c.y - wheel.radius }, [{ x: c.x - h, y: c.y - wheel.radius }, { x: c.x + h, y: c.y - wheel.radius }]);
  }
  return g;
}

export function drawHeroHandles(ctx, pose, tl, t) {
  const a = tl.handlesAlpha;
  if (a <= 0.01) return;
  const gizmos = buildHandleGizmos(pose);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.lineCap = 'round';
  const breathe = 0.78 + 0.22 * Math.sin(t * 2.6);
  for (let gi = 0; gi < gizmos.length; gi += 1) {
    const gz = gizmos[gi];
    for (let hi = 0; hi < gz.handles.length; hi += 1) {
      const h0 = gz.handles[hi];
      const h = {
        x: h0.x + Math.sin(t * 1.35 + gi * 0.8 + hi * 1.7) * 2.2,
        y: h0.y + Math.cos(t * 1.65 + gi * 0.6 + hi * 0.9) * 2.0,
      };
      ctx.strokeStyle = 'rgba(143,236,255,0.55)';
      ctx.lineWidth = 1.05;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(gz.anchor.x, gz.anchor.y);
      ctx.lineTo(h.x, h.y);
      ctx.stroke();
      // 手柄端点：小圆
      ctx.beginPath();
      ctx.arc(h.x, h.y, 2.5, 0, TAU);
      ctx.fillStyle = 'rgba(7,19,31,0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,242,255,0.95)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      // 锚点：小方块
      ctx.fillStyle = 'rgba(6,16,27,0.92)';
      ctx.strokeStyle = 'rgba(190,248,255,' + (0.78 + 0.22 * breathe).toFixed(3) + ')';
      ctx.lineWidth = 1.35;
      ctx.fillRect(gz.anchor.x - 2.9, gz.anchor.y - 2.9, 5.8, 5.8);
      ctx.strokeRect(gz.anchor.x - 2.9, gz.anchor.y - 2.9, 5.8, 5.8);
    }
  }
  // 车轮中心方形节点
  for (const wheel of [pose.bike.wheels.rear, pose.bike.wheels.front]) {
    const c = wheel.center;
    ctx.strokeStyle = 'rgba(169,245,255,0.8)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(c.x - 3.2, c.y - 3.2, 6.4, 6.4);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 背景光晕 / 地面投影（屏幕钉图层，垫在主角之下）
// ---------------------------------------------------------------------------

const DUST = (() => {
  const out = [];
  let seed = 2026;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 30; i += 1) {
    const ang = rnd() * TAU;
    const rad = 230 + rnd() * 230;
    out.push({
      x: 540 + Math.cos(ang) * rad * 1.08,
      y: 520 + Math.sin(ang) * rad * 0.86,
      r: 0.7 + rnd() * 1.8,
      phase: rnd() * TAU,
      speed: 0.35 + rnd() * 0.7,
      drift: 4 + rnd() * 10,
      warm: rnd() < 0.22,
    });
  }
  return out;
})();

export function drawHeroAura(ctx, pose, tl, t) {
  ctx.save();
  // 深青背光
  let g = ctx.createRadialGradient(540, 520, 26, 540, 520, 470);
  g.addColorStop(0, 'rgba(52,176,210,0.26)');
  g.addColorStop(0.42, 'rgba(28,112,150,0.12)');
  g.addColorStop(1, 'rgba(8,24,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(30, 20, 1040, 1000);

  // 暖色喙囊反光
  g = ctx.createRadialGradient(720, 380, 10, 720, 380, 230);
  g.addColorStop(0, 'rgba(255,150,80,0.11)');
  g.addColorStop(1, 'rgba(255,150,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(470, 130, 500, 500);

  // 地面椭圆影 + 双轮接地点
  ctx.save();
  ctx.translate(540, 846);
  ctx.scale(1, 0.072);
  g = ctx.createRadialGradient(0, 0, 20, 0, 0, 330);
  g.addColorStop(0, 'rgba(0,0,0,0.62)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.3)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 330, 0, TAU);
  ctx.fill();
  ctx.restore();
  for (const cx of [pose.bike.rearHub.x, pose.bike.frontHub.x]) {
    ctx.save();
    ctx.translate(cx, 845);
    ctx.scale(1, 0.1);
    g = ctx.createRadialGradient(0, 0, 3, 0, 0, 74);
    g.addColorStop(0, 'rgba(0,0,0,0.72)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // 尘光微粒
  const fade = tl.wireAlpha * 0.55 + 0.45;
  for (const d of DUST) {
    const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * d.speed * 2.1 + d.phase));
    const ox = Math.sin(t * d.speed * 0.6 + d.phase) * d.drift;
    const oy = Math.cos(t * d.speed * 0.5 + d.phase * 1.3) * d.drift * 0.6;
    ctx.globalAlpha = tw * 0.62 * fade;
    ctx.fillStyle = d.warm ? '#FFD9A4' : '#8FEFFF';
    ctx.beginPath();
    ctx.arc(d.x + ox, d.y + oy, d.r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
// ---------------------------------------------------------------------------
// 成稿：精修矢量绘制（由共享 pose 实时几何驱动）
// ---------------------------------------------------------------------------

function capsulePolygon(a, b, ra, rb, arcSegments) {
  const seg = arcSegments || 8;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const pts = [];
  const angle = Math.atan2(uy, ux);
  pts.push({ x: a.x + nx * ra, y: a.y + ny * ra });
  pts.push({ x: b.x + nx * rb, y: b.y + ny * rb });
  for (let k = 1; k <= seg; k += 1) {
    const tt = angle + Math.PI / 2 - (k / seg) * Math.PI;
    pts.push({ x: b.x + Math.cos(tt) * rb, y: b.y + Math.sin(tt) * rb });
  }
  pts.push({ x: b.x - nx * rb, y: b.y - ny * rb });
  pts.push({ x: a.x - nx * ra, y: a.y - ny * ra });
  for (let k = 1; k <= seg; k += 1) {
    const tt = angle - Math.PI / 2 - (k / seg) * Math.PI;
    pts.push({ x: a.x + Math.cos(tt) * ra, y: a.y + Math.sin(tt) * ra });
  }
  return pts;
}

function drawScallops(ctx, guide, count, depth, color, alpha, lw, from, to, biasDown) {
  if (count < 1) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha *= alpha;
  ctx.lineWidth = lw || 1.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const f0 = from === undefined ? 0 : from;
  const t0 = to === undefined ? 1 : to;
  for (let i = 0; i < count; i += 1) {
    const u0 = f0 + ((t0 - f0) * i) / count;
    const u1 = f0 + ((t0 - f0) * (i + 1)) / count;
    const um = (u0 + u1) / 2;
    const a = guide(u0);
    const b = guide(u1);
    const m = guide(um);
    const before = guide(Math.max(0, um - 0.02));
    const after = guide(Math.min(1, um + 0.02));
    let nx = -(after.y - before.y);
    let ny = after.x - before.x;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl; ny /= nl;
    if (biasDown !== false && ny < 0) { nx = -nx; ny = -ny; }
    const target = { x: m.x + nx * depth, y: m.y + ny * depth };
    const cx = 2 * target.x - (a.x + b.x) / 2;
    const cy = 2 * target.y - (a.y + b.y) / 2;
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(cx, cy, b.x, b.y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFeatherArt(ctx, f, pal) {
  const leaf = featherLeaf(f, 18);
  const poly = leaf.polygon;
  ctx.save();
  ctx.beginPath();
  tracePolyline(ctx, poly, true);
  const g = ctx.createLinearGradient(f.base.x, f.base.y, f.tip.x, f.tip.y);
  g.addColorStop(0, pal.light);
  g.addColorStop(pal.midAt === undefined ? 0.52 : pal.midAt, pal.mid);
  g.addColorStop(1, pal.dark);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  if (pal.sheen) {
    ctx.strokeStyle = pal.sheen;
    ctx.lineWidth = Math.max(2.2, f.width * 0.26);
    ctx.lineCap = 'round';
    ctx.beginPath();
    tracePolyline(ctx, leaf.left.slice(2, leaf.left.length - 2), false);
    ctx.stroke();
  }
  if (pal.shaft) {
    ctx.strokeStyle = pal.shaft;
    ctx.lineWidth = pal.shaftW || 1.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    tracePolyline(ctx, sampleQuadratic(f.base, f.control, f.tip, 14).slice(2, 13), false);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  tracePolyline(ctx, poly, true);
  ctx.strokeStyle = pal.outline || C.ink;
  ctx.lineWidth = pal.outlineW || 2.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

const WING_NEAR = {
  feather: { light: '#0A2A3B', mid: '#12627A', dark: '#38BED3', midAt: 0.56, outline: '#04101A', outlineW: 2.2, sheen: 'rgba(150,238,255,0.42)', shaft: 'rgba(180,240,250,0.5)', shaftW: 1.3 },
  covLight: '#FFFDF8', covMid: '#F1E8D8', covShade: '#C3D4DA',
  outline: C.ink, outlineW: 2.9,
  shade: 'rgba(66,102,124,0.42)', shadeSoft: 'rgba(66,102,124,0.14)',
  light: 'rgba(255,255,250,0.62)', scallop: 'rgba(55,86,104,0.55)',
  line: 'rgba(55,86,104,0.42)',
};
const WING_FAR = {
  feather: { light: '#061B2A', mid: '#0D4358', dark: '#2289A0', midAt: 0.58, outline: '#030C14', outlineW: 1.9, sheen: 'rgba(120,215,235,0.3)', shaft: 'rgba(150,220,235,0.36)', shaftW: 1.1 },
  covLight: '#E9E4D9', covMid: '#CDD2D1', covShade: '#9AB0BC',
  outline: '#051019', outlineW: 2.2,
  shade: 'rgba(50,80,100,0.4)', shadeSoft: 'rgba(50,80,100,0.15)',
  light: 'rgba(255,255,250,0.36)', scallop: 'rgba(60,92,110,0.55)',
  line: 'rgba(60,92,110,0.38)',
};

function drawWingArt(ctx, wing, far) {
  const pal = far ? WING_FAR : WING_NEAR;
  for (let i = wing.primaries.length - 1; i >= 0; i -= 1) drawFeatherArt(ctx, wing.primaries[i], pal.feather);
  const pts = wing.covertsOutline;
  const smooth = sampleCatmullRom(pts, 8, true);
  if (!far) {
    ctx.save();
    ctx.translate(3.6, 5.6);
    ctx.beginPath();
    tracePolyline(ctx, smooth, true);
    ctx.fillStyle = 'rgba(4,12,20,0.24)';
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.beginPath();
  tracePolyline(ctx, smooth, true);
  const g = ctx.createLinearGradient(wing.shoulder.x - 24, wing.shoulder.y - 12, wing.wrist.x + 18, wing.wrist.y + 22);
  g.addColorStop(0, pal.covLight);
  g.addColorStop(0.55, pal.covMid);
  g.addColorStop(1, pal.covShade);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const scx = (wing.shoulder.x + wing.hand.x) / 2 - 8;
  const scy = (wing.shoulder.y + wing.hand.y) / 2 + 26;
  let rg = ctx.createRadialGradient(scx - 8, scy, 3, scx, scy, 98);
  rg.addColorStop(0, pal.shade);
  rg.addColorStop(0.6, pal.shadeSoft);
  rg.addColorStop(1, 'rgba(66,102,124,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(scx - 130, scy - 130, 260, 260);
  rg = ctx.createRadialGradient(wing.shoulder.x - 4, wing.shoulder.y + 26, 2, wing.shoulder.x - 4, wing.shoulder.y + 26, 70);
  rg.addColorStop(0, pal.light);
  rg.addColorStop(1, 'rgba(255,255,250,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(wing.shoulder.x - 84, wing.shoulder.y - 54, 168, 168);

  const midIndex = far ? 13 : 14;
  const lowIndex = far ? 11 : 13;
  const guideA = function (u) { return quadraticPoint(pts[1], pts[midIndex], pts[7], u); };
  const guideB = function (u) { return quadraticPoint(pts[4], pts[lowIndex], pts[10 < pts.length ? 10 : pts.length - 1], u); };
  drawScallops(ctx, guideA, far ? 4 : 5, far ? 7 : 8.6, pal.scallop, 0.72, far ? 1.4 : 1.75);
  drawScallops(ctx, guideB, far ? 3 : 4, far ? 6.5 : 8.2, pal.scallop, 0.62, far ? 1.3 : 1.65);
  const guideC = function (u) { return quadraticPoint(pts[0], pts[far ? 15 : 17], pts[5], u); };
  drawScallops(ctx, guideC, far ? 2 : 3, 7.4, pal.line, 0.52, 1.45, 0.06, 0.94, false);
  // 翼手小羽指
  ctx.strokeStyle = pal.scallop;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[8].x, pts[8].y);
  ctx.quadraticCurveTo(pts[9].x - 1, pts[9].y + 4, pts[10].x - 1, pts[10].y - 2);
  ctx.stroke();
  // 前缘高光
  ctx.strokeStyle = 'rgba(255,255,255,0.62)';
  ctx.lineWidth = far ? 1.8 : 2.5;
  ctx.beginPath();
  tracePolyline(ctx, sampleCatmullRom([pts[1], pts[2], pts[3]], 6, false), false);
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  tracePolyline(ctx, smooth, true);
  ctx.strokeStyle = pal.outline;
  ctx.lineWidth = pal.outlineW;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawWheelArt(ctx, wheel) {
  const c = wheel.center;
  const R = wheel.radius;
  const angle = wheel.angle;
  ctx.save();
  // 外胎
  ctx.beginPath(); ctx.arc(c.x, c.y, R - 5.4, 0, TAU);
  ctx.strokeStyle = '#061019'; ctx.lineWidth = 11.8; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, R - 5.4, 0, TAU);
  ctx.strokeStyle = '#153340'; ctx.lineWidth = 8.0; ctx.stroke();
  // 胎肩冷光
  ctx.beginPath(); ctx.arc(c.x, c.y, R - 3.0, -2.72, -1.02);
  ctx.strokeStyle = 'rgba(158,235,250,0.55)'; ctx.lineWidth = 2.0; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, R - 3.0, 0.42, 1.25);
  ctx.strokeStyle = 'rgba(77,232,255,0.22)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, R - 9.6, 0, TAU);
  ctx.strokeStyle = 'rgba(77,232,255,0.34)'; ctx.lineWidth = 1.15; ctx.stroke();

  // 金属轮圈
  const rim = ctx.createLinearGradient(c.x - R, c.y - R, c.x + R, c.y + R);
  rim.addColorStop(0, '#E9FCFF');
  rim.addColorStop(0.3, '#8DE3EE');
  rim.addColorStop(0.56, '#2C93A8');
  rim.addColorStop(0.82, '#0E4E61');
  rim.addColorStop(1, '#3BB4C9');
  ctx.beginPath(); ctx.arc(c.x, c.y, 104, 0, TAU);
  ctx.strokeStyle = '#04101A'; ctx.lineWidth = 7.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, 104, 0, TAU);
  ctx.strokeStyle = rim; ctx.lineWidth = 4.7; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, 100.4, 0, TAU);
  ctx.strokeStyle = 'rgba(196,248,255,0.4)'; ctx.lineWidth = 0.95; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, 104, -2.58, -1.12);
  ctx.strokeStyle = 'rgba(240,255,255,0.8)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.stroke();

  // 16 根交叉辐条
  ctx.lineCap = 'round';
  for (const spoke of wheel.spokes) {
    ctx.beginPath();
    ctx.moveTo(spoke.from.x, spoke.from.y);
    ctx.lineTo(spoke.to.x, spoke.to.y);
    ctx.strokeStyle = 'rgba(8,26,38,0.85)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(spoke.from.x, spoke.from.y);
    ctx.lineTo(spoke.to.x, spoke.to.y);
    ctx.strokeStyle = 'rgba(182,236,248,0.62)'; ctx.lineWidth = 1.15; ctx.stroke();
  }
  for (const spoke of wheel.spokes) {
    ctx.beginPath();
    ctx.arc(spoke.to.x, spoke.to.y, 1.5, 0, TAU);
    ctx.fillStyle = '#D6F6FF';
    ctx.fill();
  }

  // 碟刹盘
  ctx.beginPath(); ctx.arc(c.x, c.y, 26.5, 0, TAU);
  ctx.strokeStyle = 'rgba(124,196,214,0.42)'; ctx.lineWidth = 2.3; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, 22.8, 0, TAU);
  ctx.strokeStyle = 'rgba(180,232,244,0.28)'; ctx.lineWidth = 1.0; ctx.stroke();
  for (let i = 0; i < 6; i += 1) {
    const a = angle + (i / 6) * TAU;
    ctx.beginPath();
    ctx.arc(c.x + Math.cos(a) * 24.6, c.y + Math.sin(a) * 24.6, 1.9, 0, TAU);
    ctx.fillStyle = 'rgba(5,17,27,0.9)';
    ctx.fill();
  }

  // 气嘴与配重珠
  const vdx = wheel.valve.x - c.x;
  const vdy = wheel.valve.y - c.y;
  const vl = Math.hypot(vdx, vdy) || 1;
  ctx.beginPath();
  ctx.moveTo(wheel.valve.x, wheel.valve.y);
  ctx.lineTo(wheel.valve.x - (vdx / vl) * 9, wheel.valve.y - (vdy / vl) * 9);
  ctx.strokeStyle = '#05121B'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.stroke();
  ctx.strokeStyle = '#9BE5F1'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(wheel.valve.x, wheel.valve.y, 2.4, 0, TAU);
  ctx.fillStyle = '#FFC66B'; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 0.9; ctx.stroke();
  const bead = ctx.createRadialGradient(wheel.bead.x - 1, wheel.bead.y - 1, 0.4, wheel.bead.x, wheel.bead.y, 4.4);
  bead.addColorStop(0, '#FFF2C8'); bead.addColorStop(0.55, '#FFC66B'); bead.addColorStop(1, '#B9692A');
  ctx.beginPath(); ctx.arc(wheel.bead.x, wheel.bead.y, 3.3, 0, TAU);
  ctx.fillStyle = bead; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.0; ctx.stroke();

  // 花鼓
  ctx.beginPath(); ctx.arc(c.x, c.y, 13.4, 0, TAU);
  ctx.fillStyle = '#051019'; ctx.fill();
  ctx.strokeStyle = '#0C2C3B'; ctx.lineWidth = 1.6; ctx.stroke();
  const hub = ctx.createRadialGradient(c.x - 3, c.y - 3.4, 0.6, c.x, c.y, 10.4);
  hub.addColorStop(0, '#E9FDFF');
  hub.addColorStop(0.42, '#5DD0E0');
  hub.addColorStop(0.8, '#1A7B92');
  hub.addColorStop(1, '#0C4053');
  ctx.beginPath(); ctx.arc(c.x, c.y, 9.6, 0, TAU);
  ctx.fillStyle = hub; ctx.fill();
  ctx.strokeStyle = 'rgba(4,14,22,0.9)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, 3.6, 0, TAU);
  ctx.fillStyle = '#FFD387'; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.0; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, 9.6, -2.5, -1.2);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.stroke();
  ctx.restore();
}

function drawCapBand(ctx, center, dir, halfLength, thickness, fill, edge) {
  const dl = Math.hypot(dir.x, dir.y) || 1;
  const nx = -dir.y / dl;
  const ny = dir.x / dl;
  const a = { x: center.x - nx * halfLength, y: center.y - ny * halfLength };
  const b = { x: center.x + nx * halfLength, y: center.y + ny * halfLength };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = C.ink; ctx.lineWidth = thickness + 2.4; ctx.stroke();
  ctx.strokeStyle = fill; ctx.lineWidth = thickness; ctx.stroke();
  if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = Math.max(0.9, thickness * 0.3); ctx.stroke(); }
  ctx.restore();
}

function tubeHighlight(ctx, pts, width, shift, color, alpha) {
  let dx;
  let dy;
  if (pts.length === 2) {
    dx = pts[1].x - pts[0].x;
    dy = pts[1].y - pts[0].y;
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len;
    let ny = dx / len;
    if (ny > 0) { nx = -nx; ny = -ny; }
    dx = nx * shift;
    dy = ny * shift;
  } else {
    dx = shift * 0.55;
    dy = -shift;
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].x + dx, pts[0].y + dy);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x + dx, pts[i].y + dy);
  ctx.strokeStyle = color;
  ctx.globalAlpha *= alpha;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawFrameArt(ctx, bike) {
  const f = bike.frame;
  const frameGrad = ctx.createLinearGradient(300, 500, 720, 830);
  frameGrad.addColorStop(0, '#D2F9FE');
  frameGrad.addColorStop(0.26, '#76D8E7');
  frameGrad.addColorStop(0.52, '#2C97AE');
  frameGrad.addColorStop(0.76, '#13617A');
  frameGrad.addColorStop(1, '#0C4054');

  // 远侧前叉片
  const farBlade = [
    { x: f.fork.crown.x - 3.2, y: f.fork.crown.y + 1.2 },
    { x: f.fork.points[5].x - 5, y: f.fork.points[5].y + 1 },
    { x: f.fork.points[10].x - 4.4, y: f.fork.points[10].y + 0.5 },
    { x: f.fork.hub.x - 3.4, y: f.fork.hub.y + 1 },
  ];
  const farSm = sampleCatmullRom(farBlade, 6, false);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath(); tracePolyline(ctx, farSm, false);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 9.8; ctx.stroke();
  ctx.strokeStyle = '#0D3F52'; ctx.lineWidth = 5.8; ctx.stroke();
  ctx.restore();

  const tubes = [
    { pts: [f.chainStay.front, f.chainStay.rear], w: 6.6 },
    { pts: [f.seatStay.front, f.seatStay.rear], w: 5.2 },
    { pts: [f.seatTube.bottom, f.seatTube.top], w: 10.4 },
    { pts: [f.topTube.rear, f.topTube.front], w: 9.6 },
    { pts: [f.downTube.rear, f.downTube.front], w: 12.0 },
    { pts: [f.headTube.top, f.headTube.bottom], w: 14.2 },
    { pts: f.fork.points, w: 7.8 },
    { pts: [f.seatPostTop, f.seatCluster], w: 6.2 },
    { pts: [f.steerTop, f.stemClamp], w: 6.2 },
  ];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const t of tubes) {
    ctx.beginPath(); tracePolyline(ctx, t.pts, false);
    ctx.strokeStyle = C.ink; ctx.lineWidth = t.w + 5.0; ctx.stroke();
  }
  for (const t of tubes) {
    ctx.beginPath(); tracePolyline(ctx, t.pts, false);
    ctx.strokeStyle = frameGrad; ctx.lineWidth = t.w; ctx.stroke();
  }
  for (const t of tubes) {
    tubeHighlight(ctx, t.pts, t.pts.length > 2 ? 1.8 : 1.45, t.w * 0.24, 'rgba(238,255,255,0.6)', 0.95);
  }
  ctx.restore();

  // 节点
  for (const jp of [f.seatCluster, f.headTop, f.headBottom, f.topTubeFront, f.downTubeFront]) {
    const rg = ctx.createRadialGradient(jp.x - 2, jp.y - 2.4, 0.6, jp.x, jp.y, 9.4);
    rg.addColorStop(0, '#D8FBFF'); rg.addColorStop(0.55, '#43B4CA'); rg.addColorStop(1, '#0C465B');
    ctx.beginPath(); ctx.arc(jp.x, jp.y, jp === f.topTubeFront || jp === f.downTubeFront ? 5.6 : 8.2, 0, TAU);
    ctx.fillStyle = rg; ctx.fill();
    ctx.strokeStyle = 'rgba(4,14,22,0.85)'; ctx.lineWidth = 1.6; ctx.stroke();
  }

  // 黄铜色环饰
  drawCapBand(ctx, f.headTube.top, { x: f.headTube.bottom.x - f.headTube.top.x, y: f.headTube.bottom.y - f.headTube.top.y }, 8.8, 3.0, '#FFD48A', 'rgba(255,249,224,0.75)');
  drawCapBand(ctx, f.headTube.bottom, { x: f.headTube.bottom.x - f.headTube.top.x, y: f.headTube.bottom.y - f.headTube.top.y }, 9.0, 3.0, '#FFD48A', 'rgba(255,249,224,0.75)');
  drawCapBand(ctx, f.seatCluster, { x: f.seatCluster.x - f.bb.x, y: f.seatCluster.y - f.bb.y }, 7.4, 2.8, '#FFC66B', 'rgba(255,249,224,0.7)');
  // 头管铭牌
  const hm = { x: (f.headTube.top.x + f.headTube.bottom.x) / 2, y: (f.headTube.top.y + f.headTube.bottom.y) / 2 };
  const ha = Math.atan2(f.headTube.bottom.y - f.headTube.top.y, f.headTube.bottom.x - f.headTube.top.x);
  ctx.save();
  ctx.translate(hm.x, hm.y);
  ctx.rotate(ha);
  const badge = ctx.createLinearGradient(-4, -8, 4, 8);
  badge.addColorStop(0, '#FFF0C4'); badge.addColorStop(0.5, '#FFC66B'); badge.addColorStop(1, '#C9762F');
  ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 9.6, 0, 0, TAU);
  ctx.fillStyle = badge; ctx.fill();
  ctx.strokeStyle = '#3A2411'; ctx.lineWidth = 1.25; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, 0, 1.9, 5.6, 0, 0, TAU);
  ctx.strokeStyle = 'rgba(58,36,17,0.6)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();

  // 车把
  const barPts = sampleCatmullRom(bike.handlebar.points, 6, false);
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); tracePolyline(ctx, barPts, false);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 11.4; ctx.stroke();
  ctx.strokeStyle = frameGrad; ctx.lineWidth = 6.4; ctx.stroke();
  tubeHighlight(ctx, barPts, 1.5, 2.0, 'rgba(238,255,255,0.62)', 0.95);
  // 握把
  const gs = bike.handlebar.gripStart;
  const ge = bike.handlebar.gripEnd;
  ctx.beginPath(); ctx.moveTo(gs.x, gs.y); ctx.lineTo(ge.x, ge.y);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 11.2; ctx.stroke();
  const gripGrad = ctx.createLinearGradient(gs.x, gs.y, ge.x, ge.y);
  gripGrad.addColorStop(0, '#FFE3A8'); gripGrad.addColorStop(0.5, '#F7A65A'); gripGrad.addColorStop(1, '#C26A2D');
  ctx.strokeStyle = gripGrad; ctx.lineWidth = 7.2; ctx.stroke();
  // 把立、铃铛与刹把
  ctx.beginPath(); ctx.moveTo(bike.handlebar.lever[0].x, bike.handlebar.lever[0].y);
  ctx.quadraticCurveTo(bike.handlebar.lever[1].x, bike.handlebar.lever[1].y, bike.handlebar.lever[2].x, bike.handlebar.lever[2].y);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.strokeStyle = '#C7F3F9'; ctx.lineWidth = 1.5; ctx.stroke();
  const bell = bike.handlebar.bell;
  const bg = ctx.createRadialGradient(bell.x - 1.6, bell.y - 1.8, 0.4, bell.x, bell.y, 6);
  bg.addColorStop(0, '#FFF3CE'); bg.addColorStop(0.55, '#FFC66B'); bg.addColorStop(1, '#B96A2A');
  ctx.beginPath(); ctx.arc(bell.x, bell.y, 4.9, 0, TAU);
  ctx.fillStyle = bg; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(bell.x, bell.y, 4.9, -2.5, -1.3);
  ctx.strokeStyle = 'rgba(255,255,255,0.72)'; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.restore();

  // 坐垫与鞍轨
  const s = bike.saddle;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(s.railA.x, s.railA.y);
  ctx.quadraticCurveTo(s.railMid.x, s.railMid.y + 2, s.railB.x, s.railB.y);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 4.6; ctx.stroke();
  ctx.strokeStyle = '#B6D9E0'; ctx.lineWidth = 1.9; ctx.stroke();
  const saddleSm = smoothClosed(s.outline, 8);
  ctx.save();
  ctx.translate(2.2, 3.8);
  fillPoly(ctx, saddleSm, 'rgba(0,0,0,0.28)');
  ctx.restore();
  const leather = ctx.createLinearGradient(0, s.topBack.y - 5, 0, s.underside.y + 7);
  leather.addColorStop(0, '#2C6A7C');
  leather.addColorStop(0.4, '#173F4F');
  leather.addColorStop(1, '#0A2230');
  ctx.beginPath(); tracePolyline(ctx, saddleSm, true);
  ctx.fillStyle = leather; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3.0; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(s.topBack.x + 4, s.topBack.y + 3.4);
  ctx.quadraticCurveTo(s.top.x + 8, s.top.y + 1.4, s.topFront.x - 2, s.topFront.y + 4);
  ctx.strokeStyle = 'rgba(150,232,246,0.58)'; ctx.lineWidth = 2.0; ctx.stroke();
  // 座杆夹
  const clampG = ctx.createRadialGradient(f.seatPostTop.x - 1.5, f.seatPostTop.y - 2, 0.4, f.seatPostTop.x, f.seatPostTop.y - 1.5, 6.2);
  clampG.addColorStop(0, '#FFF0C2'); clampG.addColorStop(0.6, '#FFC66B'); clampG.addColorStop(1, '#B9692A');
  ctx.beginPath(); ctx.arc(f.seatPostTop.x, f.seatPostTop.y - 1.5, 5.3, 0, TAU);
  ctx.fillStyle = clampG; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
}

function gearPoints(center, r, teeth, depth, angle) {
  const pts = [];
  const step = TAU / teeth;
  for (let i = 0; i < teeth; i += 1) {
    const a0 = angle + i * step;
    pts.push(polar(center, r, a0));
    pts.push(polar(center, r + depth, a0 + step * 0.18));
    pts.push(polar(center, r + depth, a0 + step * 0.36));
    pts.push(polar(center, r, a0 + step * 0.54));
  }
  return pts;
}

function drawGear(ctx, center, r, teeth, depth, angle, holeR, dark) {
  const pts = gearPoints(center, r, teeth, depth, angle);
  ctx.save();
  ctx.beginPath();
  tracePolyline(ctx, pts, true);
  ctx.moveTo(center.x + holeR, center.y);
  ctx.arc(center.x, center.y, holeR, 0, TAU, true);
  const g = ctx.createLinearGradient(center.x - r, center.y - r, center.x + r, center.y + r);
  if (dark) {
    g.addColorStop(0, '#9BDDE8'); g.addColorStop(0.42, '#3F9FB6'); g.addColorStop(1, '#0F4B60');
  } else {
    g.addColorStop(0, '#E5FCFF'); g.addColorStop(0.3, '#8AE2ED'); g.addColorStop(0.56, '#2E9CB4'); g.addColorStop(0.82, '#11546A'); g.addColorStop(1, '#1D7C93');
  }
  ctx.fillStyle = g;
  ctx.fill('evenodd');
  ctx.beginPath();
  tracePolyline(ctx, pts, true);
  ctx.strokeStyle = '#051019'; ctx.lineWidth = 2.3; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.arc(center.x, center.y, r - 2.6, 0, TAU);
  ctx.strokeStyle = 'rgba(225,252,255,0.36)'; ctx.lineWidth = 1.05; ctx.stroke();
  ctx.restore();
}

function drawPedalArt(ctx, pedal, far) {
  const w = pedal.width + 2;
  const h = pedal.thickness + 2.8;
  const x = pedal.center.x - w / 2;
  const y = pedal.center.y - h / 2;
  ctx.save();
  ctx.beginPath();
  traceRoundedRectLocal(ctx, x, y, w, h, 4.2);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (far) { g.addColorStop(0, '#234E60'); g.addColorStop(1, '#071722'); } else { g.addColorStop(0, '#2E6478'); g.addColorStop(0.5, '#112D3C'); g.addColorStop(1, '#07151F'); }
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#04101A'; ctx.lineWidth = 2.1; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 6, y + 1.7); ctx.lineTo(x + w - 6, y + 1.7);
  ctx.strokeStyle = far ? 'rgba(140,225,242,0.28)' : 'rgba(170,242,255,0.62)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.stroke();
  if (!far) {
    for (const dx of [-17, 17]) {
      ctx.beginPath(); ctx.arc(pedal.center.x + dx, pedal.center.y + 0.9, 2.15, 0, TAU);
      ctx.fillStyle = '#FFC66B'; ctx.fill();
      ctx.strokeStyle = 'rgba(4,16,26,0.8)'; ctx.lineWidth = 0.8; ctx.stroke();
    }
  }
  ctx.restore();
}

function traceRoundedRectLocal(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawCrankArt(ctx, bike, key) {
  const crank = bike.crank[key];
  const far = key === 'far';
  const a = crank.armStart;
  const b = crank.armEnd;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = '#04101A'; ctx.lineWidth = far ? 10.4 : 11.6; ctx.stroke();
  const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  if (far) { g.addColorStop(0, '#2B7F93'); g.addColorStop(1, '#125268'); } else { g.addColorStop(0, '#DBFAFF'); g.addColorStop(0.5, '#6CCFDF'); g.addColorStop(1, '#1E8097'); }
  ctx.strokeStyle = g; ctx.lineWidth = far ? 6.2 : 7.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(b.x, b.y, far ? 3.5 : 4.3, 0, TAU);
  ctx.fillStyle = far ? '#0C3442' : '#FFD082'; ctx.fill();
  ctx.strokeStyle = '#04101A'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
  drawPedalArt(ctx, crank.pedal, far);
}

function drawDrivetrainArt(ctx, bike) {
  const ring = bike.chainring;
  const cog = bike.cog;
  // 远侧曲柄
  drawCrankArt(ctx, bike, 'far');
  // 链条
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath(); tracePolyline(ctx, bike.chain.loop, true);
  ctx.strokeStyle = 'rgba(77,232,255,0.14)'; ctx.lineWidth = 8.6; ctx.stroke();
  ctx.strokeStyle = '#04101A'; ctx.lineWidth = 6.0; ctx.stroke();
  ctx.strokeStyle = '#9ADCE6'; ctx.lineWidth = 3.1; ctx.stroke();
  ctx.setLineDash([4.6, 3.8]);
  ctx.lineDashOffset = -(bike.chain.travel % 8.4);
  ctx.strokeStyle = 'rgba(240,255,255,0.72)'; ctx.lineWidth = 1.45; ctx.stroke();
  ctx.restore();
  // 飞轮
  drawGear(ctx, cog.center, cog.radius, cog.teeth, cog.toothDepth + 0.6, cog.angle, 4.8, true);
  // 牙盘
  drawGear(ctx, ring.center, ring.radius, ring.teeth, ring.toothDepth + 1.4, ring.angle, 21.5, false);
  // 五爪
  for (let i = 0; i < 5; i += 1) {
    const a = ring.angle + (i / 5) * TAU;
    const p0 = polar(ring.center, 3, a);
    const p1 = polar(ring.center, 25, a);
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y);
    ctx.strokeStyle = '#051019'; ctx.lineWidth = 6.0; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = '#5CC4D6'; ctx.lineWidth = 3.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(p1.x, p1.y, 2.2, 0, TAU); ctx.fillStyle = '#082A3A'; ctx.fill();
  }
  // 中轴盖
  const hg = ctx.createRadialGradient(ring.center.x - 2.4, ring.center.y - 2.8, 0.6, ring.center.x, ring.center.y, 9.6);
  hg.addColorStop(0, '#FFF4CE'); hg.addColorStop(0.5, '#FFC66B'); hg.addColorStop(1, '#A85C22');
  ctx.beginPath(); ctx.arc(ring.center.x, ring.center.y, 8.0, 0, TAU);
  ctx.fillStyle = hg; ctx.fill();
  ctx.strokeStyle = '#04101A'; ctx.lineWidth = 2.0; ctx.stroke();
  ctx.beginPath(); ctx.arc(ring.center.x, ring.center.y, 3.1, 0, TAU);
  ctx.fillStyle = '#3A2411'; ctx.fill();
  // 近侧曲柄 + 踏板
  drawCrankArt(ctx, bike, 'near');
}

function drawLegArt(ctx, leg, far) {
  const pal = far
    ? { light: '#D29561', mid: '#B57242', dark: '#8A512C', hi: 'rgba(255,236,205,0.3)', cuffL: '#DAD6CC', cuffM: '#B9C2C5', cuffD: '#8CA2AD', ankle: '#C98A55', claw: '#3C2A1C' }
    : { light: '#FFD08A', mid: '#F7A552', dark: '#D9792F', hi: 'rgba(255,246,214,0.6)', cuffL: '#FFFCF4', cuffM: '#F1E8D7', cuffD: '#C2C9C7', ankle: '#FFB866', claw: '#3B2A1C' };
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 大腿：髋 → 飞节
  let g = ctx.createLinearGradient(leg.hip.x, leg.hip.y, leg.hock.x, leg.hock.y);
  g.addColorStop(0, pal.light); g.addColorStop(0.55, pal.mid); g.addColorStop(1, pal.dark);
  const thigh = capsulePolygon(leg.hip, leg.hock, 17.2, 9.4, 8);
  ctx.beginPath(); tracePolyline(ctx, thigh, true);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.8; ctx.stroke();
  // 股羽（白色羽毛短裤，遮住髋部）
  const tdx = leg.hock.x - leg.hip.x;
  const tdy = leg.hock.y - leg.hip.y;
  const tl = Math.hypot(tdx, tdy) || 1;
  const ux = tdx / tl;
  const uy = tdy / tl;
  const nx = -uy;
  const ny = ux;
  const P = function (along, side) { return { x: leg.hip.x + ux * along + nx * side, y: leg.hip.y + uy * along + ny * side }; };
  const cuff = [P(-22, 22), P(2, 28), P(26, 24), P(43, 14), P(48, 0), P(43, -12), P(26, -21), P(2, -24), P(-22, -20), P(-29, 0)];
  const cuffSm = sampleCatmullRom(cuff, 7, true);
  g = ctx.createLinearGradient(leg.hip.x - nx * 24, leg.hip.y - ny * 24, leg.hip.x + nx * 24, leg.hip.y + ny * 24);
  g.addColorStop(0, pal.cuffL); g.addColorStop(0.55, pal.cuffM); g.addColorStop(1, pal.cuffD);
  ctx.beginPath(); tracePolyline(ctx, cuffSm, true);
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip();
  const guideCuff = function (u) { return quadraticPoint(P(2, 19), P(27, 22), P(43, 6), u); };
  drawScallops(ctx, guideCuff, 3, 6.8, 'rgba(55,86,104,0.42)', 0.72, 1.5);
  ctx.restore();
  ctx.beginPath(); tracePolyline(ctx, cuffSm, true);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.6; ctx.stroke();

  // 跗跖骨：飞节 → 踝
  g = ctx.createLinearGradient(leg.hock.x, leg.hock.y, leg.ankle.x, leg.ankle.y);
  g.addColorStop(0, pal.light); g.addColorStop(0.5, pal.mid); g.addColorStop(1, pal.dark);
  const shank = capsulePolygon(leg.hock, leg.ankle, 7.8, 5.4, 8);
  ctx.beginPath(); tracePolyline(ctx, shank, true);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.stroke();
  // 高光
  ctx.beginPath();
  ctx.moveTo(leg.hock.x * 0.72 + leg.ankle.x * 0.28 - 2.2, leg.hock.y * 0.72 + leg.ankle.y * 0.28 - 1.2);
  ctx.lineTo(leg.hock.x * 0.24 + leg.ankle.x * 0.76 - 1.8, leg.hock.y * 0.24 + leg.ankle.y * 0.76 - 1.0);
  ctx.strokeStyle = pal.hi; ctx.lineWidth = 1.8; ctx.stroke();

  // 飞节与踝关节
  const hg = ctx.createRadialGradient(leg.hock.x - 2.6, leg.hock.y - 2.8, 1, leg.hock.x, leg.hock.y, 11);
  hg.addColorStop(0, pal.light); hg.addColorStop(0.6, pal.mid); hg.addColorStop(1, pal.dark);
  ctx.beginPath(); ctx.arc(leg.hock.x, leg.hock.y, 9.7, 0, TAU);
  ctx.fillStyle = hg; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(leg.hock.x, leg.hock.y, 6.6, -2.55, -1.25);
  ctx.strokeStyle = pal.hi; ctx.lineWidth = 1.7; ctx.stroke();
  ctx.beginPath(); ctx.arc(leg.ankle.x, leg.ankle.y, 6.2, 0, TAU);
  ctx.fillStyle = pal.ankle; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.2; ctx.stroke();

  // 蹼足
  const foot = leg.foot;
  const fpts = smoothClosed(foot.outline, 6);
  g = ctx.createLinearGradient(foot.ankle.x, foot.ankle.y - 4, foot.sole.x + 4, foot.sole.y + 6);
  g.addColorStop(0, pal.light); g.addColorStop(0.5, pal.mid); g.addColorStop(1, pal.dark);
  ctx.beginPath(); tracePolyline(ctx, fpts, true);
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip();
  const wg = ctx.createLinearGradient(foot.ankle.x, foot.ankle.y, foot.toe.x, foot.toe.y);
  wg.addColorStop(0, 'rgba(255,244,210,0.45)'); wg.addColorStop(0.55, 'rgba(255,244,210,0.06)'); wg.addColorStop(1, 'rgba(86,40,16,0.35)');
  ctx.fillStyle = wg;
  ctx.fillRect(foot.heel.x - 40, foot.ankle.y - 30, 140, 90);
  for (const toe of foot.toes) {
    ctx.beginPath();
    ctx.moveTo(toe.base.x, toe.base.y);
    ctx.quadraticCurveTo(toe.mid.x, toe.mid.y - 2.2, toe.tip.x, toe.tip.y - 0.6);
    ctx.strokeStyle = 'rgba(92,48,24,0.62)'; ctx.lineWidth = 1.8; ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); tracePolyline(ctx, fpts, true);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.7; ctx.stroke();
  for (const toe of foot.toes) {
    const tip = toe.tip;
    ctx.beginPath();
    ctx.moveTo(tip.x - 1.8, tip.y - 3.0);
    ctx.quadraticCurveTo(tip.x + 4.2, tip.y - 0.4, tip.x + 3.0, tip.y + 2.0);
    ctx.quadraticCurveTo(tip.x + 1.4, tip.y + 1.2, tip.x - 0.8, tip.y + 0.6);
    ctx.closePath();
    ctx.fillStyle = pal.claw; ctx.fill();
  }
  ctx.restore();
}

function drawTailArt(ctx, pel) {
  const fs = pel.tailFeathers;
  const pal = { light: '#FFFCF3', mid: '#EDE4D2', dark: '#A6C4D1', midAt: 0.55, outline: '#07131F', outlineW: 2.15, sheen: 'rgba(255,255,255,0.55)', shaft: 'rgba(78,116,136,0.52)', shaftW: 1.15 };
  for (let i = fs.length - 1; i >= 0; i -= 1) drawFeatherArt(ctx, fs[i], pal);
}

function drawTorsoArt(ctx, pel) {
  const torso = pel.torso;
  const sm = sampleCatmullRom(torso.outline, 9, true);
  ctx.save();
  const g = ctx.createLinearGradient(torso.center.x - 100, torso.center.y - 108, torso.center.x + 86, torso.center.y + 112);
  g.addColorStop(0, '#FFFEFB');
  g.addColorStop(0.4, '#F8F1E3');
  g.addColorStop(0.74, '#E5DAC8');
  g.addColorStop(1, '#B7C6CE');
  ctx.beginPath(); tracePolyline(ctx, sm, true);
  ctx.fillStyle = g; ctx.fill();
  ctx.save();
  ctx.clip();
  // 腹部冷色阴影
  let rg = ctx.createRadialGradient(torso.belly.x - 16, torso.belly.y - 16, 4, torso.belly.x - 16, torso.belly.y - 16, 128);
  rg.addColorStop(0, 'rgba(64,102,128,0.5)');
  rg.addColorStop(0.58, 'rgba(64,102,128,0.2)');
  rg.addColorStop(1, 'rgba(64,102,128,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(torso.center.x - 180, torso.center.y - 160, 360, 320);
  // 背部高光
  rg = ctx.createRadialGradient(torso.back.x + 26, torso.back.y + 38, 2, torso.back.x + 26, torso.back.y + 38, 104);
  rg.addColorStop(0, 'rgba(255,255,252,0.9)');
  rg.addColorStop(0.6, 'rgba(255,255,252,0.3)');
  rg.addColorStop(1, 'rgba(255,255,252,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(torso.center.x - 180, torso.center.y - 160, 360, 320);
  // 臀部青色环境反光
  rg = ctx.createRadialGradient(torso.rump.x + 16, torso.rump.y + 26, 2, torso.rump.x + 16, torso.rump.y + 26, 84);
  rg.addColorStop(0, 'rgba(77,232,255,0.2)');
  rg.addColorStop(1, 'rgba(77,232,255,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(torso.center.x - 180, torso.center.y - 160, 360, 320);

  // 羽毛层次：沿躯干局部坐标排布三行细弧
  const cosA = Math.cos(torso.angle);
  const sinA = Math.sin(torso.angle);
  const T = function (u, v) {
    return { x: torso.center.x + u * torso.rx * cosA - v * torso.ry * sinA, y: torso.center.y + u * torso.rx * sinA + v * torso.ry * cosA };
  };
  const rows = [
    { v: -0.3, a: -0.62, b: 0.5, bulge: 0.3, count: 5, depth: 7.4, alpha: 0.36 },
    { v: 0.0, a: -0.72, b: 0.44, bulge: 0.32, count: 6, depth: 8.4, alpha: 0.44 },
    { v: 0.32, a: -0.64, b: 0.28, bulge: 0.28, count: 5, depth: 7.8, alpha: 0.36 },
  ];
  for (const row of rows) {
    const guide = function (u) {
      const uu = lerp(row.a, row.b, u);
      const vv = row.v + row.bulge * Math.sin(Math.PI * u);
      return T(uu, vv);
    };
    drawScallops(ctx, guide, row.count, row.depth, 'rgba(52,84,104,0.7)', row.alpha, 1.65);
  }
  // 背部冷色轮廓光
  const rim = sampleCatmullRom(torso.outline.slice(0, 6), 8, false);
  ctx.beginPath(); tracePolyline(ctx, rim, false);
  ctx.strokeStyle = 'rgba(214,250,255,0.68)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.stroke();
  ctx.restore();
  ctx.beginPath(); tracePolyline(ctx, sm, true);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3.05; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
}

function drawNeckArt(ctx, neck) {
  ctx.save();
  const sm = smoothClosed(neck.outline, 4);
  const g = ctx.createLinearGradient(neck.base.x - 26, neck.base.y, neck.head.x + 12, neck.head.y - 8);
  g.addColorStop(0, '#F8F2E5');
  g.addColorStop(0.48, '#FFFBF2');
  g.addColorStop(1, '#EADFCD');
  ctx.beginPath(); tracePolyline(ctx, sm, true);
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip();
  // 右侧冷影
  ctx.beginPath(); tracePolyline(ctx, neck.right, false);
  ctx.strokeStyle = 'rgba(72,110,134,0.34)'; ctx.lineWidth = 17; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  // 左侧受光
  ctx.beginPath();
  tracePolyline(ctx, neck.left.slice(1, 13).map(function (q) { return { x: q.x + 4.2, y: q.y + 2.2 }; }), false);
  ctx.strokeStyle = 'rgba(255,255,251,0.86)'; ctx.lineWidth = 5.0; ctx.stroke();
  // 环羽细弧
  for (const i of [4, 7, 10, 13]) {
    const a = neck.left[i];
    const b = neck.right[i];
    const c = neck.points[i];
    const q = quadraticPoint(a, { x: c.x + 2, y: c.y + 9 }, b, 0.5);
    ctx.beginPath();
    ctx.moveTo(a.x + 4, a.y + 2);
    ctx.quadraticCurveTo(q.x, q.y + 3, b.x - 4, b.y + 1);
    ctx.strokeStyle = 'rgba(64,96,116,0.3)'; ctx.lineWidth = 1.55; ctx.lineCap = 'round'; ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); tracePolyline(ctx, sm, true);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.95; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
}

function drawEyeArt(ctx, eye, far) {
  ctx.save();
  ctx.beginPath(); ctx.arc(eye.center.x, eye.center.y, eye.radius + 1.4, 0, TAU);
  ctx.fillStyle = '#06131C'; ctx.fill();
  const iris = ctx.createRadialGradient(eye.center.x - 1.6, eye.center.y - 1.7, 0.3, eye.center.x, eye.center.y, eye.irisRadius);
  iris.addColorStop(0, '#FFF3BD');
  iris.addColorStop(0.5, '#FFC85C');
  iris.addColorStop(1, '#A9631E');
  ctx.beginPath(); ctx.arc(eye.center.x, eye.center.y, eye.irisRadius, 0, TAU);
  ctx.fillStyle = iris; ctx.fill();
  ctx.beginPath(); ctx.arc(eye.center.x + 0.5, eye.center.y + 0.3, eye.pupilRadius, 0, TAU);
  ctx.fillStyle = '#050D12'; ctx.fill();
  ctx.beginPath(); ctx.arc(eye.glint.x, eye.glint.y, far ? 0.85 : 1.45, 0, TAU);
  ctx.fillStyle = '#FFFEF6'; ctx.fill();
  ctx.beginPath(); ctx.arc(eye.center.x, eye.center.y, eye.radius + 0.3, 0.34, 1.3);
  ctx.strokeStyle = 'rgba(4,15,22,0.55)'; ctx.lineWidth = far ? 1.0 : 1.5; ctx.lineCap = 'round'; ctx.stroke();
  ctx.restore();
}

function drawHeadArt(ctx, pel) {
  const h = pel.head;
  ctx.save();
  ctx.beginPath(); ctx.ellipse(h.center.x, h.center.y, h.rx, h.ry, h.angle, 0, TAU);
  const g = ctx.createRadialGradient(h.center.x - 11, h.center.y - 13, 2, h.center.x + 2, h.center.y + 3, 43);
  g.addColorStop(0, '#FFFEFB');
  g.addColorStop(0.55, '#F8F0E2');
  g.addColorStop(1, '#D0C6B8');
  ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.beginPath(); ctx.arc(h.center.x + 15, h.center.y + 13, 31, 0.4, 2.2);
  ctx.strokeStyle = 'rgba(72,110,134,0.28)'; ctx.lineWidth = 14; ctx.lineCap = 'round'; ctx.stroke();
  // 头顶冷色轮廓光
  ctx.beginPath(); ctx.ellipse(h.center.x, h.center.y, h.rx - 2.2, h.ry - 2.2, h.angle, -2.75, -1.2);
  ctx.strokeStyle = 'rgba(255,255,252,0.82)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(h.center.x, h.center.y, h.rx, h.ry, h.angle, 0, TAU);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.95; ctx.stroke();

  // 眼斑与双眼
  const patch = pel.eyes.near.patch;
  ctx.save();
  ctx.translate(patch.x, patch.y);
  ctx.rotate(patch.angle);
  const pg = ctx.createRadialGradient(-2, -2, 1, 0, 0, patch.rx);
  pg.addColorStop(0, 'rgba(255,214,152,0.9)');
  pg.addColorStop(1, 'rgba(238,164,96,0.55)');
  ctx.beginPath(); ctx.ellipse(0, 0, patch.rx, patch.ry, 0, 0, TAU);
  ctx.fillStyle = pg; ctx.fill();
  ctx.strokeStyle = 'rgba(140,86,42,0.42)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
  drawEyeArt(ctx, pel.eyes.far, true);
  drawEyeArt(ctx, pel.eyes.near, false);
  ctx.restore();
}

function drawCrestArt(ctx, pel) {
  const pal = { light: '#FFF9EC', mid: '#FFE2B8', dark: '#F09E5B', midAt: 0.55, outline: C.ink, outlineW: 2.15, sheen: 'rgba(255,255,255,0.6)', shaft: 'rgba(128,84,46,0.45)', shaftW: 1.1 };
  for (let i = pel.crest.length - 1; i >= 0; i -= 1) drawFeatherArt(ctx, pel.crest[i], pal);
}

function drawBeakArt(ctx, pel) {
  const pouch = pel.pouch;
  const lower = pel.lowerBeak;
  const upper = pel.upperBeak;
  const nostril = pel.beak.nostril;

  // 喉囊
  ctx.save();
  const psm = sampleCatmullRom(pouch.outline, 10, true);
  const pg = ctx.createLinearGradient(pouch.base.x, pouch.base.y - 2, pouch.bottom.x, pouch.bottom.y + 10);
  pg.addColorStop(0, '#FFDCA6');
  pg.addColorStop(0.34, '#FFB372');
  pg.addColorStop(0.68, '#F3825A');
  pg.addColorStop(1, '#D65B44');
  ctx.beginPath(); tracePolyline(ctx, psm, true);
  ctx.fillStyle = pg; ctx.fill();
  ctx.save(); ctx.clip();
  let rg = ctx.createRadialGradient(pouch.bottom.x - 6, pouch.bottom.y + 2, 3, pouch.bottom.x - 6, pouch.bottom.y + 2, 66);
  rg.addColorStop(0, 'rgba(135,44,28,0.5)');
  rg.addColorStop(0.6, 'rgba(135,44,28,0.16)');
  rg.addColorStop(1, 'rgba(135,44,28,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(pouch.bottom.x - 120, pouch.bottom.y - 100, 220, 200);
  rg = ctx.createRadialGradient(pouch.base.x + 24, pouch.base.y + 24, 2, pouch.base.x + 24, pouch.base.y + 24, 66);
  rg.addColorStop(0, 'rgba(255,246,200,0.62)');
  rg.addColorStop(1, 'rgba(255,246,200,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(pouch.base.x - 50, pouch.base.y - 50, 180, 170);
  const ob = pouch.outline;
  const spans = [
    [0.24, ob[2], { x: ob[2].x - 12, y: ob[2].y - 4 }],
    [0.46, ob[3], { x: ob[3].x - 10, y: ob[3].y - 8 }],
    [0.62, ob[4], { x: ob[4].x - 12, y: ob[4].y - 8 }],
    [0.78, ob[6], { x: ob[6].x - 8, y: ob[6].y - 5 }],
  ];
  for (const sp of spans) {
    const a = { x: pouch.base.x + (pouch.tip.x - pouch.base.x) * sp[0], y: pouch.base.y + (pouch.tip.y - pouch.base.y) * sp[0] };
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(sp[2].x, sp[2].y, sp[1].x, sp[1].y);
    ctx.strokeStyle = 'rgba(130,54,28,0.28)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(a.x + 3.4, a.y + 1);
    ctx.quadraticCurveTo(sp[2].x + 3.6, sp[2].y, sp[1].x - 2, sp[1].y - 3);
    ctx.strokeStyle = 'rgba(255,240,196,0.36)'; ctx.lineWidth = 2.2; ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(pouch.bottom.x - 8, pouch.bottom.y - 12, 24, 7, -0.35, 0, TAU);
  ctx.fillStyle = 'rgba(255,232,172,0.26)'; ctx.fill();
  ctx.restore();
  ctx.beginPath(); tracePolyline(ctx, psm, true);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3.0; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();

  // 下喙
  ctx.save();
  const lsm = sampleCatmullRom(lower.outline, 8, true);
  const lg = ctx.createLinearGradient(lower.outline[0].x, lower.outline[0].y, lower.tip.x, lower.tip.y + 4);
  lg.addColorStop(0, '#FFDE96'); lg.addColorStop(0.5, '#FFB45C'); lg.addColorStop(1, '#E0843A');
  ctx.beginPath(); tracePolyline(ctx, lsm, true);
  ctx.fillStyle = lg; ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.45; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();

  // 上喙
  ctx.save();
  const usm = sampleCatmullRom(upper.outline, 9, true);
  const ug = ctx.createLinearGradient(upper.outline[0].x, upper.outline[0].y, upper.tip.x, upper.tip.y);
  ug.addColorStop(0, '#FFF2C4');
  ug.addColorStop(0.36, '#FFD47C');
  ug.addColorStop(0.72, '#F8AC52');
  ug.addColorStop(1, '#E58739');
  ctx.beginPath(); tracePolyline(ctx, usm, true);
  ctx.fillStyle = ug; ctx.fill();
  ctx.save(); ctx.clip();
  // 脊线亮带
  ctx.beginPath();
  tracePolyline(ctx, upper.ridge.map(function (p) { return { x: p.x, y: p.y + 3.3 }; }), false);
  ctx.strokeStyle = 'rgba(255,251,226,0.72)'; ctx.lineWidth = 2.85; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  // 下缘暗带
  const ob2 = upper.outline;
  ctx.beginPath();
  ctx.moveTo(ob2[ob2.length - 1].x, ob2[ob2.length - 1].y);
  for (let i = ob2.length - 2; i >= 6; i -= 1) ctx.lineTo(ob2[i].x, ob2[i].y);
  ctx.strokeStyle = 'rgba(128,64,24,0.42)'; ctx.lineWidth = 4.2; ctx.lineJoin = 'round'; ctx.stroke();
  // 喙尖焦糖渐变
  const tg = ctx.createLinearGradient(ob2[3].x, ob2[3].y, ob2[5].x, ob2[5].y);
  tg.addColorStop(0, 'rgba(176,84,28,0)');
  tg.addColorStop(1, 'rgba(176,84,28,0.5)');
  ctx.fillStyle = tg;
  ctx.fillRect(ob2[3].x - 10, ob2[3].y - 20, 74, 72);
  ctx.restore();
  ctx.beginPath(); tracePolyline(ctx, usm, true);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 2.95; ctx.lineJoin = 'round'; ctx.stroke();
  // 钩尖亮弧
  ctx.beginPath();
  ctx.moveTo(ob2[3].x + 6, ob2[3].y + 3);
  ctx.quadraticCurveTo(pel.beak.hookTip.x - 4, pel.beak.hookTip.y - 8, pel.beak.hookTip.x - 2, pel.beak.hookTip.y - 1);
  ctx.strokeStyle = 'rgba(255,240,184,0.55)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.stroke();
  // 鼻孔
  ctx.save();
  ctx.translate(nostril.x, nostril.y);
  ctx.rotate(nostril.angle);
  ctx.beginPath(); ctx.ellipse(0, 0, nostril.rx, nostril.ry, 0, 0, TAU);
  ctx.fillStyle = 'rgba(104,58,26,0.78)'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(-1.2, -0.8, nostril.rx * 0.66, nostril.ry * 0.42, 0, 0, TAU);
  ctx.fillStyle = 'rgba(255,228,168,0.3)'; ctx.fill();
  ctx.restore();
  ctx.restore();
}

/** 完整成稿（不裁剪；扫描揭示在 drawHeroMaterial 里做圆裁剪）。 */
export function drawHeroFinalArt(ctx, pose) {
  const p = pose.pelican;
  const b = pose.bike;
  drawWingArt(ctx, p.wings.far, true);
  drawLegArt(ctx, p.legs.far, true);
  drawWheelArt(ctx, b.wheels.rear);
  drawWheelArt(ctx, b.wheels.front);
  drawFrameArt(ctx, b);
  drawDrivetrainArt(ctx, b);
  drawLegArt(ctx, p.legs.near, false);
  drawTailArt(ctx, p);
  drawTorsoArt(ctx, p);
  drawNeckArt(ctx, p.neck);
  drawHeadArt(ctx, p);
  drawCrestArt(ctx, p);
  drawBeakArt(ctx, p);
  drawWingArt(ctx, p.wings.near, false);
}

// ---------------------------------------------------------------------------
// 扫描揭示：圆形揭示窗 + 发光扫描环；4.42s 后保持成稿并闪一圈确认光环
// ---------------------------------------------------------------------------

function drawScanRing(ctx, c, r, tl, t) {
  if (r < 3) return;
  ctx.save();
  const rg = ctx.createRadialGradient(c.x, c.y, Math.max(0, r - 96), c.x, c.y, r + 8);
  rg.addColorStop(0, 'rgba(77,232,255,0)');
  rg.addColorStop(0.7, 'rgba(77,232,255,0.045)');
  rg.addColorStop(0.95, 'rgba(132,240,255,0.22)');
  rg.addColorStop(1, 'rgba(180,248,255,0)');
  ctx.fillStyle = rg;
  ctx.beginPath(); ctx.arc(c.x, c.y, r + 8, 0, TAU); ctx.fill();

  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, TAU);
  ctx.strokeStyle = 'rgba(77,232,255,0.1)'; ctx.lineWidth = 15; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, TAU);
  ctx.strokeStyle = 'rgba(92,232,255,0.5)'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, TAU);
  ctx.strokeStyle = 'rgba(232,253,255,0.92)'; ctx.lineWidth = 1.05; ctx.stroke();

  ctx.setLineDash([12, 24]);
  ctx.lineDashOffset = -t * 130;
  ctx.beginPath(); ctx.arc(c.x, c.y, r + 9, 0, TAU);
  ctx.strokeStyle = 'rgba(169,245,255,0.78)'; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.setLineDash([3, 15]);
  ctx.lineDashOffset = t * 70;
  ctx.beginPath(); ctx.arc(c.x, c.y, r - 12, 0, TAU);
  ctx.strokeStyle = 'rgba(77,232,255,0.46)'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.setLineDash([]);
  // 沿环刻度
  for (let i = 0; i < 48; i += 1) {
    const a = (i / 48) * TAU + t * 0.4;
    const len = i % 4 === 0 ? 8 : 4.2;
    ctx.beginPath();
    ctx.moveTo(c.x + Math.cos(a) * (r - 3), c.y + Math.sin(a) * (r - 3));
    ctx.lineTo(c.x + Math.cos(a) * (r + 3 + len), c.y + Math.sin(a) * (r + 3 + len));
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(200,250,255,0.72)' : 'rgba(130,238,255,0.4)';
    ctx.lineWidth = i % 4 === 0 ? 1.6 : 1.0;
    ctx.stroke();
  }
  // 两段高亮弧，像扫描头正在绕圈
  for (let k = 0; k < 2; k += 1) {
    const a0 = t * 1.9 + k * Math.PI;
    ctx.beginPath(); ctx.arc(c.x, c.y, r + 9, a0, a0 + 0.62);
    ctx.strokeStyle = 'rgba(232,253,255,0.96)'; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(c.x, c.y, r - 12, -a0 * 1.25, -a0 * 1.25 + 0.8);
    ctx.strokeStyle = 'rgba(255,198,107,0.75)'; ctx.lineWidth = 2.0; ctx.lineCap = 'round'; ctx.stroke();
  }
  ctx.restore();
}

export function drawHeroMaterial(ctx, pose, tl, t) {
  if (tl.fillP <= 0) return;
  const center = heroScanCenter(pose);
  const r = heroScanRadius(tl);
  if (tl.fillP < 1) {
    ctx.save();
    ctx.beginPath(); ctx.arc(center.x, center.y, r, 0, TAU); ctx.clip();
    drawHeroFinalArt(ctx, pose);
    ctx.restore();
    drawScanRing(ctx, center, r, tl, t);
  } else {
    drawHeroFinalArt(ctx, pose);
  }
  // 成稿确认：一圈扩散光环
  const since = tl.local - COMMIT_LOCAL;
  if (since >= 0 && since < 0.9) {
    const u = since / 0.9;
    const rr = 440 + 130 * easeOutCubic(u);
    const alpha = (1 - u) * (1 - u) * 0.55;
    ctx.save();
    ctx.beginPath(); ctx.arc(center.x, center.y, rr, 0, TAU);
    ctx.strokeStyle = 'rgba(170,246,255,' + alpha.toFixed(3) + ')'; ctx.lineWidth = 2.0; ctx.stroke();
    ctx.beginPath(); ctx.arc(center.x, center.y, rr - 7, 0, TAU);
    ctx.strokeStyle = 'rgba(255,198,107,' + (alpha * 0.45).toFixed(3) + ')'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.restore();
  }
  // 成稿瞬间的星屑：环绕主角的八颗四角星
  const sinceS = tl.local - COMMIT_LOCAL;
  if (sinceS >= 0 && sinceS < 1.15) {
    const u = sinceS / 1.15;
    const spots = [[232, 340, 6.2], [952, 392, 5.0], [938, 566, 6.8], [836, 820, 5.0], [304, 708, 4.6], [760, 236, 5.2], [770, 880, 5.4]];
    ctx.save();
    for (let i = 0; i < spots.length; i += 1) {
      const delayU = clamp((u - i * 0.035) / 0.72, 0, 1);
      if (delayU <= 0 || delayU >= 1) continue;
      const tw = Math.sin(delayU * Math.PI);
      const s = spots[i][2] * (0.4 + 0.6 * tw);
      const x = spots[i][0];
      const y = spots[i][1] - delayU * 18;
      ctx.globalAlpha = tw * 0.9;
      ctx.fillStyle = i % 3 === 0 ? '#FFE3AE' : '#DFFCFF';
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      ctx.quadraticCurveTo(x + s * 0.16, y - s * 0.16, x + s, y);
      ctx.quadraticCurveTo(x + s * 0.16, y + s * 0.16, x, y + s);
      ctx.quadraticCurveTo(x - s * 0.16, y + s * 0.16, x - s, y);
      ctx.quadraticCurveTo(x - s * 0.16, y - s * 0.16, x, y - s);
      ctx.fill();
      const g = ctx.createRadialGradient(x, y, 0, x, y, s * 3.2);
      g.addColorStop(0, i % 3 === 0 ? 'rgba(255,214,150,0.5)' : 'rgba(140,240,255,0.5)');
      g.addColorStop(1, 'rgba(140,240,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, s * 3.2, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
}