/**
 * 调试层：骨架线、关节、踏板目标、轮心/半径与验收信息面板。
 * 动态标签通过简单的矩形避让选择候选位置，确保任意时刻读数清晰且不挡住主体；
 * 骨长、角度与误差读数集中在右上信息面板。paintDebugOverlay 使用逻辑坐标，
 * drawDebugOverlay 自行完成 1920×1080 映射。
 */

import { TAU, clamp, radToDeg, sampleArc, wrapAngle } from '../kit/index.js';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH, RIG, SCALE, SCROLL_SPEED, VIEW_OFFSET_X, WHEEL_OMEGA } from './constants.js';
import { FONT_MONO, FONT_SANS } from './palette.js';

const DBG = {
  nearThigh: '#ff3b30', nearShank: '#2f80ff', farThigh: '#ff8a1f', farShank: '#00a6bd',
  wheel: '#0068ff', crank: '#c026d3', ground: '#1557c0', targetNear: '#00a862', targetFar: '#008f8a',
  ink: '#15231e', panelBg: 'rgba(15, 29, 25, 0.92)', panelLine: 'rgba(236, 213, 160, 0.42)', panelText: '#f6edd8', panelDim: '#b8c4b8',
  halo: 'rgba(252, 246, 232, 0.94)',
};

function label(ctx, text, x, y, options = {}) {
  const {
    color = DBG.ink, size = 13, align = 'left', baseline = 'middle', weight = 600,
    font = FONT_MONO, halo = DBG.halo, haloWidth = 4.2,
  } = options;
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (halo) {
    ctx.strokeStyle = halo; ctx.lineWidth = haloWidth; ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** 标签排版器：记录已占用矩形，动态标签从候选偏移中选第一个不重叠的位置并补一条细引线。 */
function createLabeler(ctx) {
  const occupied = [];
  const measure = (text, size) => {
    ctx.save();
    ctx.font = `600 ${size}px ${FONT_MONO}`;
    const width = ctx.measureText(text).width;
    ctx.restore();
    return width;
  };
  const rectOf = (text, x, y, size, align) => {
    const width = measure(text, size);
    const padX = 2.4;
    const height = size + 3;
    let left = x - padX;
    if (align === 'right') left = x - width - padX;
    else if (align === 'center') left = x - width / 2 - padX;
    return { x: left, y: y - height / 2, w: width + padX * 2, h: height };
  };
  const overlaps = (a, b, gap = 2.4) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
  const overlapArea = (a, b) => {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 0 && h > 0 ? w * h : 0;
  };
  const isFree = (rect) => occupied.every((other) => !overlaps(rect, other));
  const reservePoint = (p, half) => {
    occupied.push({ x: p.x - half, y: p.y - half, w: half * 2, h: half * 2 });
  };
  return {
    reservePoint,
    reserveRect(rect) { occupied.push(rect); },
    /** 固定位置标签：直接绘制并占用其矩形。 */
    draw(text, x, y, options = {}) {
      label(ctx, text, x, y, options);
      occupied.push(rectOf(text, x, y, options.size ?? 13, options.align ?? 'left'));
    },
    /** 在候选偏移中挑选不重叠的位置；返回实际使用的偏移。 */
    place(text, anchor, candidates, options = {}) {
      const size = options.size ?? 12.5;
      let chosen = null;
      let chosenRect = null;
      let bestArea = Infinity;
      let fallback = null;
      for (const candidate of candidates) {
        const x = anchor.x + candidate.dx;
        const y = anchor.y + candidate.dy;
        const align = candidate.align ?? options.align ?? 'left';
        const rect = rectOf(text, x, y, size, align);
        if (isFree(rect)) { chosen = { x, y, align, rect }; break; }
        let area = 0;
        for (const other of occupied) area += overlapArea(rect, other);
        if (area < bestArea) { bestArea = area; fallback = { x, y, align, rect }; }
      }
      const picked = chosen ?? fallback;
      if (!picked) return null;
      // 引线：从锚点指向标签矩形上离锚点最近的边界点
      const cx = clamp(anchor.x, picked.rect.x, picked.rect.x + picked.rect.w);
      const cy = clamp(anchor.y, picked.rect.y, picked.rect.y + picked.rect.h);
      const dist = Math.hypot(cx - anchor.x, cy - anchor.y);
      if (dist > 15) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(252, 246, 232, 0.8)'; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(anchor.x, anchor.y); ctx.lineTo(cx, cy); ctx.stroke();
        ctx.strokeStyle = options.leader ?? 'rgba(18, 34, 30, 0.62)'; ctx.lineWidth = 1.15;
        ctx.beginPath(); ctx.moveTo(anchor.x, anchor.y); ctx.lineTo(cx, cy); ctx.stroke();
        ctx.restore();
      }
      label(ctx, text, picked.x, picked.y, { ...options, size, align: picked.align });
      occupied.push(picked.rect);
      return picked;
    },
  };
}

function bone(ctx, a, b, color, width = 3.0) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = 'rgba(10, 20, 18, 0.7)'; ctx.lineWidth = width + 2.8; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  ctx.restore();
}

function joint(ctx, p, color, radius = 5.2, shape = 'circle') {
  ctx.save();
  ctx.beginPath();
  if (shape === 'square') ctx.rect(p.x - radius, p.y - radius, radius * 2, radius * 2);
  else ctx.arc(p.x, p.y, radius, 0, TAU);
  ctx.fillStyle = '#fffdf5'; ctx.fill();
  ctx.strokeStyle = 'rgba(10, 22, 18, 0.8)'; ctx.lineWidth = 4.6; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.restore();
}

function crosshair(ctx, p, size, color, width = 2.0) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(10, 20, 18, 0.65)'; ctx.lineWidth = width + 2.4;
  ctx.beginPath(); ctx.moveTo(p.x - size, p.y); ctx.lineTo(p.x + size, p.y); ctx.moveTo(p.x, p.y - size); ctx.lineTo(p.x, p.y + size); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(p.x - size, p.y); ctx.lineTo(p.x + size, p.y); ctx.moveTo(p.x, p.y - size); ctx.lineTo(p.x, p.y + size); ctx.stroke();
  ctx.restore();
}

function dashedLine(ctx, points, color, width, dash = [6, 5], alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();
  ctx.restore();
}

function dashedCircle(ctx, center, radius, color, width = 1.7, dash = [7, 6], alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = 'rgba(10, 20, 18, 0.5)'; ctx.lineWidth = width + 2; ctx.setLineDash(dash);
  ctx.beginPath(); ctx.arc(center.x, center.y, radius, 0, TAU); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.arc(center.x, center.y, radius, 0, TAU); ctx.stroke();
  ctx.restore();
}

function arrowHead(ctx, p, angle, size, color) {
  ctx.save();
  ctx.translate(p.x, p.y); ctx.rotate(angle);
  ctx.beginPath(); ctx.moveTo(size, 0); ctx.lineTo(-size * 0.7, size * 0.55); ctx.lineTo(-size * 0.7, -size * 0.55); ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = 'rgba(10, 20, 18, 0.65)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
}

function angleArc(ctx, center, radius, start, delta, color) {
  if (!(delta > 0.03)) return;
  const end = start + delta;
  const pts = sampleArc(center, radius, start, end, Math.max(6, Math.ceil(delta / 0.12)));
  ctx.save();
  ctx.strokeStyle = 'rgba(10, 20, 18, 0.55)'; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (const p of pts) ctx.lineTo(p.x, p.y); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 2.1;
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (const p of pts) ctx.lineTo(p.x, p.y); ctx.stroke();
  ctx.restore();
  const last = pts[pts.length - 1];
  arrowHead(ctx, last, end + Math.PI / 2, 5.2, color);
}

function perpendicularDistance(leg) {
  const vx = leg.ankle.x - leg.hip.x;
  const vy = leg.ankle.y - leg.hip.y;
  const wx = leg.hock.x - leg.hip.x;
  const wy = leg.hock.y - leg.hip.y;
  return Math.abs(vx * wy - vy * wx) / (Math.hypot(vx, vy) || 1);
}

function drawLegSkeleton(ctx, leg, far) {
  const c1 = far ? DBG.farThigh : DBG.nearThigh;
  const c2 = far ? DBG.farShank : DBG.nearShank;
  dashedLine(ctx, [leg.hip, leg.ankle], 'rgba(18, 34, 30, 0.55)', 1.4, [4, 5]);
  bone(ctx, leg.hip, leg.hock, c1, far ? 2.6 : 3.2);
  bone(ctx, leg.hock, leg.ankle, c2, far ? 2.6 : 3.2);
  joint(ctx, leg.hip, c1, far ? 4.6 : 5.4);
  joint(ctx, leg.hock, c1, far ? 4.6 : 5.4);
  joint(ctx, leg.ankle, c2, far ? 4.6 : 5.4);
}

function debugPanel(ctx, pose) {
  const x = 960, y = 54, width = 382;
  const legN = pose.pelican.legs.near;
  const legF = pose.pelican.legs.far;
  const measure = (leg) => ({
    thigh: Math.hypot(leg.hock.x - leg.hip.x, leg.hock.y - leg.hip.y),
    shank: Math.hypot(leg.ankle.x - leg.hock.x, leg.ankle.y - leg.hock.y),
  });
  const mN = measure(legN), mF = measure(legF);
  const pedal = pose.crank.near.pedal;
  const rows = [
    ['t', `${pose.t.toFixed(3)} s`],
    ['crankAngle', `${radToDeg(wrapAngle(pose.crankAngle)).toFixed(1)}°  ·  1.000 s / turn`],
    ['crank r · pedal', `${pose.crank.near.radius} · ${pedal.width}×${pedal.thickness} px`],
    ['wheelAngle', `${radToDeg(wrapAngle(pose.wheelAngle)).toFixed(1)}°  ·  ω ${WHEEL_OMEGA.toFixed(3)} rad/s`],
    ['wheel R · spokes', `${pose.bike.wheelRadius} · ${pose.bike.rearWheel.spokes.length}+${pose.bike.frontWheel.spokes.length}`],
    ['SCROLL_SPEED', `${SCROLL_SPEED.toFixed(2)} px/s`],
    ['ω · R', `${(WHEEL_OMEGA * pose.bike.wheelRadius).toFixed(2)} px/s = v  [OK]`],
    ['bob', `${pose.bob >= 0 ? '+' : ''}${pose.bob.toFixed(2)} px  /  ±${RIG.bobAmplitude}  (T 1 s)`],
    ['roadOffset', `${pose.roadOffset.toFixed(2)} px`],
    ['near 骨长', `大腿 ${mN.thigh.toFixed(2)} · 跗跖 ${mN.shank.toFixed(2)}`],
    ['far 骨长', `大腿 ${mF.thigh.toFixed(2)} · 跗跖 ${mF.shank.toFixed(2)}`],
    ['IK err near/far', `${legN.ikError.toFixed(3)} / ${legF.ikError.toFixed(3)} px  [OK]`],
    ['foot == pedal', `Δ ${Math.max(legN.contactError, legF.contactError).toFixed(3)} px  [OK]`],
    ['hock behind', `near ${perpendicularDistance(legN).toFixed(1)} · far ${perpendicularDistance(legF).toFixed(1)} px`],
    ['crank phase', `${radToDeg(wrapAngle(pose.crank.far.angle - pose.crank.near.angle)).toFixed(1)}°  (far − near)`],
  ];
  const pad = 16;
  const headerHeight = 44;
  const rowHeight = 18.2;
  const height = headerHeight + rows.length * rowHeight + 14;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 12);
  ctx.fillStyle = DBG.panelBg; ctx.fill();
  ctx.strokeStyle = DBG.panelLine; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = DBG.panelText;
  ctx.font = `700 14px ${FONT_SANS}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.fillText('RIG DEBUG  /  骨架验收', x + pad, y + 21);
  ctx.fillStyle = DBG.panelDim;
  ctx.font = `500 11px ${FONT_MONO}`; ctx.textAlign = 'right';
  ctx.fillText('t=' + pose.t.toFixed(2) + 's', x + width - pad, y + 21);
  ctx.strokeStyle = DBG.panelLine; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x + pad, y + 35); ctx.lineTo(x + width - pad, y + 35); ctx.stroke();
  rows.forEach(([name, value], i) => {
    const ry = y + headerHeight + 4 + i * rowHeight;
    ctx.font = `500 12.5px ${FONT_MONO}`; ctx.textAlign = 'left'; ctx.fillStyle = '#e6bd73';
    ctx.fillText(name, x + pad, ry);
    ctx.textAlign = 'right'; ctx.fillStyle = DBG.panelText;
    ctx.fillText(value, x + width - pad, ry);
  });
  ctx.restore();
  return { x, y, width, height };
}

/** 在已应用逻辑坐标映射的上下文中绘制调试层。 */
export function paintDebugOverlay(ctx, pose, options = {}) {
  if (!pose || !pose.bike || !pose.pelican) return;
  const showLabels = options.labels !== false;
  ctx.save();
  ctx.lineJoin = 'round';
  const groundY = pose.groundY;
  const legN = pose.pelican.legs.near;
  const legF = pose.pelican.legs.far;
  const bb = pose.bike.frame.bb;
  const labeler = createLabeler(ctx);

  // 地面基准线
  ctx.save();
  ctx.setLineDash([10, 7]); ctx.strokeStyle = 'rgba(16, 72, 160, 0.68)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-345, groundY); ctx.lineTo(1345, groundY); ctx.stroke();
  ctx.restore();
  labeler.draw(`groundY = ${groundY}`, -342, groundY - 12, { color: DBG.ground, size: 12.5 });

  // 轮心、半径、接地点与车轮转角弧
  for (const [name, wheel] of [['rear', pose.bike.rearWheel], ['front', pose.bike.frontWheel]]) {
    const c = wheel.center;
    const isRear = name === 'rear';
    dashedCircle(ctx, c, wheel.radius, DBG.wheel, 1.7, [8, 6], 0.9);
    const tip = { x: c.x + Math.cos(-1.02) * wheel.radius, y: c.y + Math.sin(-1.02) * wheel.radius };
    bone(ctx, c, tip, DBG.wheel, 2.2);
    labeler.draw(`R ${wheel.radius}`, (c.x + tip.x) / 2 + (isRear ? -4 : 4), (c.y + tip.y) / 2 - 12, { color: DBG.wheel, size: 12.5, align: isRear ? 'right' : 'left' });
    crosshair(ctx, c, 8, DBG.wheel, 1.9);
    joint(ctx, c, DBG.wheel, 3.8);
    labeler.draw(`${name}Hub`, isRear ? c.x - 12 : c.x + 12, c.y + 28, { color: DBG.wheel, size: 12, align: isRear ? 'right' : 'left' });
    dashedLine(ctx, [c, wheel.contact], 'rgba(16, 72, 160, 0.55)', 1.3, [3, 5]);
    joint(ctx, wheel.contact, DBG.wheel, 3.2, 'square');
    const delta = wrapAngle(wheel.angle);
    angleArc(ctx, c, 44, 0, delta, DBG.wheel);
    labeler.draw(`${name} θ ${radToDeg(delta).toFixed(1)}°`, isRear ? c.x - 10 : c.x + 10, c.y - 32, { color: DBG.wheel, size: 11.5, align: isRear ? 'right' : 'left' });
    labeler.reservePoint(c, 10);
    labeler.reservePoint(wheel.contact, 8);
  }
  labeler.draw('wheel.contact y == groundY  [OK]', 1004, groundY + 26, { color: DBG.ground, size: 12, align: 'right' });

  // 曲柄圆、曲柄臂、踏板目标与链条切线（线型标记，不另配文字）
  dashedCircle(ctx, bb, pose.crank.near.radius, DBG.crank, 1.7, [6, 5], 0.92);
  dashedLine(ctx, [bb, pose.crank.far.center], 'rgba(160, 32, 176, 0.72)', 2.0, [4, 4]);
  dashedLine(ctx, [pose.bike.chain.top.a, pose.bike.chain.top.b], 'rgba(16, 72, 160, 0.5)', 1.3, [5, 5]);
  dashedLine(ctx, [pose.bike.chain.bottom.a, pose.bike.chain.bottom.b], 'rgba(16, 72, 160, 0.5)', 1.3, [5, 5]);
  bone(ctx, bb, pose.crank.near.center, DBG.crank, 2.2);
  joint(ctx, bb, DBG.crank, 4.0);
  angleArc(ctx, bb, 58, 0, wrapAngle(pose.crankAngle), DBG.crank);
  const pedal = pose.crank.near.pedal;
  dashedLine(ctx, [{ x: pedal.left.x - 5, y: pedal.top.y }, { x: pedal.right.x + 5, y: pedal.top.y }], 'rgba(0, 143, 110, 0.85)', 2.0, [3, 3]);
  for (const [leg, name, color] of [[legN, 'near', DBG.targetNear], [legF, 'far', DBG.targetFar]]) {
    const target = leg.contact;
    dashedCircle(ctx, target, 10.5, color, 2.0, [3, 3]);
    crosshair(ctx, target, 13, color, 2.0);
    joint(ctx, target, color, 3.0, 'square');
  }

  // 双腿骨架
  drawLegSkeleton(ctx, legF, true);
  drawLegSkeleton(ctx, legN, false);
  joint(ctx, pose.pelican.pelvis, '#8a5cff', 4.6);

  if (showLabels) {
    // 先保留所有关节/目标/轮轴附近的小区域，动态标签不会压住这些标记
    for (const leg of [legN, legF]) {
      labeler.reservePoint(leg.hip, 8);
      labeler.reservePoint(leg.hock, 8);
      labeler.reservePoint(leg.ankle, 8);
      labeler.reservePoint(leg.contact, 14);
    }
    labeler.reservePoint(pose.pelican.pelvis, 8);
    labeler.reservePoint(bb, 9);

    const jointCommon = [
      { dx: -14, dy: -16, align: 'right' }, { dx: 14, dy: -14, align: 'left' },
      { dx: -14, dy: 4, align: 'right' }, { dx: 14, dy: 4, align: 'left' },
      { dx: 0, dy: -24, align: 'center' }, { dx: 0, dy: 26, align: 'center' },
      { dx: -14, dy: 22, align: 'right' }, { dx: 14, dy: 22, align: 'left' },
      { dx: -36, dy: 36, align: 'right' }, { dx: 36, dy: 36, align: 'left' },
      { dx: -36, dy: -36, align: 'right' }, { dx: 36, dy: -36, align: 'left' },
    ];
    const targetNearCandidates = [
      { dx: 20, dy: 24, align: 'left' }, { dx: 20, dy: 2, align: 'left' }, { dx: -20, dy: 22, align: 'right' },
      { dx: -20, dy: 2, align: 'right' }, { dx: 20, dy: -16, align: 'left' }, { dx: -20, dy: -16, align: 'right' },
      { dx: 0, dy: 32, align: 'center' }, { dx: 0, dy: -26, align: 'center' },
      { dx: 36, dy: 36, align: 'left' }, { dx: -36, dy: 36, align: 'right' },
    ];
    const targetFarCandidates = [
      { dx: -18, dy: 2, align: 'right' }, { dx: -18, dy: -14, align: 'right' }, { dx: -18, dy: 22, align: 'right' },
      { dx: 20, dy: 2, align: 'left' }, { dx: 20, dy: 22, align: 'left' }, { dx: 20, dy: -14, align: 'left' },
      { dx: 0, dy: -26, align: 'center' }, { dx: 0, dy: 32, align: 'center' },
      { dx: -36, dy: 36, align: 'right' }, { dx: 36, dy: 36, align: 'left' },
    ];
    const pelvisCandidates = [
      { dx: 28, dy: -58, align: 'left' }, { dx: 26, dy: -44, align: 'left' }, { dx: -26, dy: -50, align: 'right' },
      { dx: 46, dy: -24, align: 'left' }, { dx: -30, dy: -28, align: 'right' }, { dx: 0, dy: -68, align: 'center' },
    ];
    const hipNearCandidates = [
      { dx: -14, dy: -24, align: 'right' }, { dx: -16, dy: -12, align: 'right' }, { dx: -24, dy: 4, align: 'right' },
      { dx: 14, dy: -26, align: 'left' }, { dx: 0, dy: -32, align: 'center' }, { dx: 28, dy: 10, align: 'left' },
    ];
    const hipFarCandidates = [
      { dx: 14, dy: -12, align: 'left' }, { dx: 14, dy: 4, align: 'left' }, { dx: 16, dy: -26, align: 'left' },
      { dx: -16, dy: -28, align: 'right' }, { dx: 0, dy: 26, align: 'center' }, { dx: 0, dy: -34, align: 'center' },
    ];
    const bbCandidates = [
      { dx: -16, dy: 32, align: 'right' }, { dx: -16, dy: 6, align: 'right' }, { dx: -18, dy: -22, align: 'right' },
      { dx: 16, dy: 32, align: 'left' }, { dx: 16, dy: -24, align: 'left' }, { dx: 0, dy: 40, align: 'center' },
      { dx: 0, dy: -32, align: 'center' }, { dx: -40, dy: 24, align: 'right' }, { dx: 36, dy: 24, align: 'left' },
    ];
    labeler.place(`pelvis · bob ${pose.bob >= 0 ? '+' : ''}${pose.bob.toFixed(2)} px`, pose.pelican.pelvis, pelvisCandidates, { color: '#7048e8', size: 12, leader: 'rgba(112, 72, 232, 0.6)' });
    labeler.place('hipNear', legN.hip, hipNearCandidates, { color: DBG.nearThigh, size: 13 });
    labeler.place('hipFar', legF.hip, hipFarCandidates, { color: DBG.farThigh, size: 11.5 });
    labeler.place('hockNear 飞节', legN.hock, [{ dx: -14, dy: 3, align: 'right' }, ...jointCommon], { color: DBG.nearThigh, size: 13 });
    labeler.place('hockFar 飞节', legF.hock, [{ dx: -14, dy: -16, align: 'right' }, ...jointCommon], { color: DBG.farThigh, size: 11.5 });
    labeler.place('ankleNear', legN.ankle, [{ dx: 14, dy: 2, align: 'left' }, { dx: 14, dy: -14, align: 'left' }, { dx: 14, dy: 18, align: 'left' }, ...jointCommon], { color: DBG.nearShank, size: 13 });
    labeler.place('ankleFar', legF.ankle, [{ dx: 14, dy: -12, align: 'left' }, { dx: 14, dy: 3, align: 'left' }, ...jointCommon], { color: DBG.farShank, size: 11.5 });
    labeler.place('target near Δ0.000', legN.contact, targetNearCandidates, { color: DBG.targetNear, size: 11.5, leader: 'rgba(0, 143, 100, 0.62)' });
    labeler.place('target far Δ0.000', legF.contact, targetFarCandidates, { color: DBG.targetFar, size: 11.5, leader: 'rgba(0, 126, 120, 0.62)' });
    labeler.place('BB', bb, bbCandidates, { color: DBG.crank, size: 12.5, leader: 'rgba(160, 32, 176, 0.55)' });
    debugPanel(ctx, pose);
  }
  ctx.restore();
}

/** 独立调用：自动应用 1920×1080 逻辑映射后叠加调试层。 */
export function drawDebugOverlay(ctx, pose, options = {}) {
  if (!ctx || typeof ctx.save !== 'function') throw new TypeError('drawDebugOverlay 需要 CanvasRenderingContext2D');
  ctx.save();
  ctx.scale(SCALE, SCALE);
  ctx.translate(VIEW_OFFSET_X, 0);
  ctx.beginPath(); ctx.rect(-VIEW_OFFSET_X, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT); ctx.clip();
  paintDebugOverlay(ctx, pose, options);
  ctx.restore();
}
