/**
 * 共享骨架的现代扁平参考绘制：用于校验 IK、Intro 中的对照以及各时代重绘的造型基准。
 * 各时代场景在读取同一份 pose 后使用自己的笔法重绘，不直接套用本文件的配色。
 */
import { TAU, clamp, lerp } from '../kit/rng.js';
import { traceSmooth, withAlpha, fillRoundRect, roundRectPath } from '../kit/canvas.js';
import { bodyPath, headPath, wingPath, tailPath, pouchPath, upperBillPath, lowerBillPath, featherPath, featherPaths, spokeSegments, smoothPath } from './rig.js';

export const PALETTE = {
  outline: '#1d232b', white: '#f8f5ec', whiteShade: '#d5dce5', whiteDeep: '#aeb9c6', wingTip: '#556270',
  bill: '#f3a640', billShade: '#d27a24', billTip: '#e5633f', pouch: '#f7c45a', pouchShade: '#e39a33',
  leg: '#e8893e', legShade: '#c76b2b', eye: '#ffd34d', pupil: '#172026', crown: '#ffe08a',
  frame: '#1e5f70', frameShade: '#123f4c', frameHi: '#49a0ad', tire: '#1e252c', rim: '#a9b6c3', spoke: '#a9b6c3',
  hub: '#2b3640', saddle: '#6b4a33', saddleHi: '#9b7050', chain: '#3d4b56', pedal: '#252d35', bell: '#ffd166', reflector: '#ff8a3d',
};

/** 沿点列绘制变宽笔画（填充多边形）。 */
export function taperedRibbon(ctx, pts, widths, fill, stroke = null, lineWidth = 1) {
  const n = pts.length; if (n < 2) return;
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dy = b.y - a.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const w = (Array.isArray(widths) ? widths[i] : widths) / 2;
    left.push([p.x - dy * w, p.y + dx * w]); right.push([p.x + dy * w, p.y - dx * w]);
  }
  ctx.beginPath(); ctx.moveTo(left[0][0], left[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(left[i][0], left[i][1]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.lineJoin = 'round'; ctx.stroke(); }
}

function tube(ctx, a, b, w, color, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
}

export function drawWheel(ctx, pose, which = 'rear', pal = PALETTE, opts = {}) {
  const w = pose.wheels[which];
  const { hub, r, rimR } = w;
  ctx.save();
  // 轮胎
  ctx.beginPath(); ctx.arc(hub.x, hub.y, r - pal.tireW / 2, 0, TAU);
  ctx.strokeStyle = pal.tire; ctx.lineWidth = pal.tireW; ctx.stroke();
  // 胎侧浅线
  ctx.beginPath(); ctx.arc(hub.x, hub.y, r - pal.tireW + 1.8, 0, TAU);
  ctx.strokeStyle = withAlpha(pal.rim, 0.25); ctx.lineWidth = 1.3; ctx.stroke();
  // 轮圈
  ctx.beginPath(); ctx.arc(hub.x, hub.y, rimR, 0, TAU);
  ctx.strokeStyle = pal.rim; ctx.lineWidth = 5.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(hub.x, hub.y, rimR - 3.2, 0, TAU);
  ctx.strokeStyle = withAlpha(pal.outline, 0.28); ctx.lineWidth = 1.2; ctx.stroke();
  // 辐条
  const segs = spokeSegments(pose, which, 16);
  ctx.strokeStyle = withAlpha(pal.spoke, 0.78); ctx.lineWidth = 1.45; ctx.lineCap = 'round';
  ctx.beginPath();
  for (const s of segs) { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); }
  ctx.stroke();
  // 反光片
  const ra = w.angle + 0.55;
  const rx = hub.x + Math.cos(ra) * (rimR - 26), ry = hub.y + Math.sin(ra) * (rimR - 26);
  ctx.save(); ctx.translate(rx, ry); ctx.rotate(ra);
  roundRectPath(ctx, -9, -3, 18, 6, 2); ctx.fillStyle = pal.reflector; ctx.fill();
  ctx.restore();
  // 气门嘴
  const va = w.angle + 2.4;
  ctx.beginPath(); ctx.moveTo(hub.x + Math.cos(va) * (rimR - 2), hub.y + Math.sin(va) * (rimR - 2));
  ctx.lineTo(hub.x + Math.cos(va) * (rimR - 8), hub.y + Math.sin(va) * (rimR - 8));
  ctx.strokeStyle = pal.hub; ctx.lineWidth = 2.4; ctx.stroke();
  // 花鼓
  ctx.beginPath(); ctx.arc(hub.x, hub.y, 10, 0, TAU); ctx.fillStyle = pal.hub; ctx.fill();
  ctx.beginPath(); ctx.arc(hub.x, hub.y, 4.5, 0, TAU); ctx.fillStyle = pal.rim; ctx.fill();
  ctx.restore();
}

function pedal(ctx, p, pal = PALETTE) {
  ctx.save();
  ctx.translate(p.x, p.y);
  roundRectPath(ctx, -16, -4.5, 32, 9, 3); ctx.fillStyle = pal.pedal; ctx.fill();
  ctx.strokeStyle = withAlpha(pal.rim, 0.5); ctx.lineWidth = 1; ctx.beginPath();
  for (let x = -10; x <= 10; x += 5) { ctx.moveTo(x, -3); ctx.lineTo(x, 3); }
  ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fillStyle = pal.rim; ctx.fill();
  ctx.restore();
}

export function drawBike(ctx, pose, pal = PALETTE, opts = {}) {
  const b = pose.bike;
  // 影子
  if (opts.shadow !== false) {
    ctx.save(); ctx.fillStyle = 'rgba(15,20,25,0.18)';
    ctx.beginPath(); ctx.ellipse(pose.anchor.x + 4, pose.bike.rearHub.y + pose.bike.wheelR + 1, 225, 13, 0, 0, TAU); ctx.fill(); ctx.restore();
  }
  // 远侧曲柄与踏板
  tube(ctx, b.bb, b.pedalFar, 5.5, pal.frameShade); pedal(ctx, b.pedalFar, { ...pal, pedal: pal.outline });
  // 车轮
  drawWheel(ctx, pose, 'rear', pal); drawWheel(ctx, pose, 'front', pal);
  // 车架管
  for (const t of b.tubes) {
    if (t.kind === 'crankNear' || t.kind === 'crankFar') continue;
    const isThin = t.kind === 'chainstay' || t.kind === 'seatstay' || t.kind === 'seatpost' || t.kind === 'stem';
    tube(ctx, t.a, t.b, t.w, isThin ? pal.frameShade : pal.frame);
  }
  // 上管与下管高光
  const top = b.tubes.find(t => t.kind === 'toptube'); if (top) tube(ctx, { x: top.a.x + 4, y: top.a.y - 2.4 }, { x: top.b.x - 4, y: top.b.y - 2.2 }, 2.2, pal.frameHi, 0.75);
  const down = b.tubes.find(t => t.kind === 'downtube'); if (down) tube(ctx, { x: down.a.x + 10, y: down.a.y - 2 }, { x: down.b.x - 12, y: down.b.y - 3 }, 2, pal.frameHi, 0.65);
  // 前叉
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45);
  ctx.strokeStyle = pal.frame; ctx.lineWidth = 8.4; ctx.lineCap = 'round'; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.strokeStyle = pal.frameHi; ctx.lineWidth = 1.7; ctx.globalAlpha *= 0.5; ctx.stroke(); ctx.restore();
  // 链条
  ctx.save(); ctx.strokeStyle = pal.chain; ctx.lineWidth = 3.1; ctx.lineCap = 'round';
  ctx.setLineDash([6.5, 4.5]); ctx.lineDashOffset = -b.chain.phase;
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke();
  ctx.restore();
  // 牙盘
  ctx.save(); ctx.translate(b.bb.x, b.bb.y);
  ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.strokeStyle = pal.chain; ctx.lineWidth = 5.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, b.chainringR - 5.5, 0, TAU); ctx.strokeStyle = pal.rim; ctx.lineWidth = 1.7; ctx.stroke();
  ctx.save(); ctx.rotate(pose.crankAngle);
  ctx.strokeStyle = pal.chain; ctx.lineWidth = 5;
  for (let i = 0; i < 5; i++) { ctx.rotate(TAU / 5); ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(b.chainringR - 7, 0); ctx.stroke(); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fillStyle = pal.hub; ctx.fill();
  ctx.restore();
  // 飞轮
  ctx.save(); ctx.translate(pose.bike.rearHub.x, pose.bike.rearHub.y); ctx.rotate(pose.wheelAngle);
  ctx.beginPath(); ctx.arc(0, 0, b.cogR, 0, TAU); ctx.strokeStyle = pal.chain; ctx.lineWidth = 4.2; ctx.stroke();
  ctx.restore();
  // 车座
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, b.saddlePath, true, 0.5); ctx.fillStyle = pal.saddle; ctx.fill();
  ctx.strokeStyle = withAlpha(pal.saddleHi, 0.8); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(b.saddlePath[1][0] + 6, b.saddlePath[1][1] + 2); ctx.quadraticCurveTo(b.saddlePath[3][0], b.saddlePath[3][1] + 1, b.saddlePath[4][0] - 2, b.saddlePath[4][1] - 1); ctx.stroke();
  ctx.restore();
  // 车把
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.strokeStyle = pal.hub; ctx.lineWidth = 7.4; ctx.lineCap = 'round'; ctx.stroke();
  ctx.strokeStyle = pal.saddle; ctx.lineWidth = 10.5;
  ctx.beginPath(); ctx.moveTo(b.gripNear.x - 2, b.gripNear.y); ctx.lineTo(b.handlebarPts[0][0], b.handlebarPts[0][1]); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.handlebarPts[4][0] - 2, b.handlebarPts[4][1]); ctx.lineTo(b.gripFar.x, b.gripFar.y); ctx.stroke();
  ctx.restore();
  // 车铃
  ctx.save(); ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 6.2, 0, TAU); ctx.fillStyle = pal.bell; ctx.fill();
  ctx.strokeStyle = pal.outline; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(b.bell.x - 1.8, b.bell.y - 2, 2, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fill();
  ctx.restore();
}

function drawLeg(ctx, pose, side, pal, front = true) {
  const leg = pose.legs[side];
  const hp = [leg.hip, leg.knee, leg.foot];
  const widths = [22, 17, 11];
  const col = front ? pal.leg : pal.legShade;
  ctx.save();
  // 小腿 + 大腿（反关节：髋→后弯的膝/踝→脚）
  taperedRibbon(ctx, hp, widths, col, withAlpha(pal.outline, 0.75), 2.1);
  // 骨节
  ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 9.8, 0, TAU); ctx.fillStyle = col; ctx.fill();
  ctx.strokeStyle = withAlpha(pal.outline, 0.65); ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath(); ctx.arc(leg.knee.x - 2.2, leg.knee.y - 2.2, 2.2, 0, TAU); ctx.fillStyle = withAlpha(pal.white, front ? 0.35 : 0.15); ctx.fill();
  // 蹼足
  ctx.beginPath(); ctx.moveTo(leg.web[0][0], leg.web[0][1]);
  traceSmooth(ctx, leg.web.slice(1), true, 0.25);
  ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = withAlpha(pal.outline, 0.75); ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
  // 趾线
  ctx.strokeStyle = withAlpha(pal.outline, 0.4); ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(leg.foot.x - 2, leg.foot.y - 3); ctx.lineTo(leg.foot.x + 25, leg.foot.y + 0.5); ctx.moveTo(leg.foot.x - 1, leg.foot.y); ctx.lineTo(leg.foot.x + 28, leg.foot.y + 3.5); ctx.stroke();
  // 大腿羽毛
  const a = leg.hip, b = leg.knee;
  const mx = lerp(a.x, b.x, 0.12), my = lerp(a.y, b.y, 0.12);
  ctx.beginPath(); ctx.ellipse(mx, my, 28, 23, Math.atan2(b.y - a.y, b.x - a.x), 0, TAU);
  ctx.fillStyle = front ? pal.white : pal.whiteShade; ctx.fill();
  ctx.strokeStyle = withAlpha(pal.outline, 0.5); ctx.lineWidth = 1.8; ctx.stroke();
  ctx.restore();
}

function drawBody(ctx, pose, pal) {
  const body = bodyPath(pose);
  ctx.save();
  ctx.fillStyle = pal.white; ctx.fill(body);
  ctx.save(); ctx.clip(body);
  const g = ctx.createLinearGradient(pose.body.center.x - 70, pose.body.center.y - 90, pose.body.center.x + 50, pose.body.center.y + 110);
  g.addColorStop(0, withAlpha(pal.white, 0)); g.addColorStop(0.55, withAlpha(pal.whiteShade, 0.35)); g.addColorStop(1, withAlpha(pal.whiteDeep, 0.72));
  ctx.fillStyle = g; ctx.fillRect(300, 300, 360, 260);
  // 腹部羽毛弧线
  ctx.strokeStyle = withAlpha(pal.whiteDeep, 0.55); ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.arc(496 - i * 6, 492 - i * 17, 34 - i * 3, 0.15, 1.5); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = pal.outline; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke(body);
  ctx.restore();
}

function drawTail(ctx, pose, pal) {
  const tail = tailPath(pose);
  ctx.save(); ctx.fillStyle = pal.white; ctx.fill(tail);
  ctx.save(); ctx.clip(tail);
  ctx.fillStyle = withAlpha(pal.wingTip, 0.32); ctx.fillRect(250, 380, 120, 110);
  ctx.strokeStyle = withAlpha(pal.outline, 0.35); ctx.lineWidth = 1.7;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(350 - i * 6, 412 + i * 9); ctx.lineTo(284 - i * 2, 406 + i * 15); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = pal.outline; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke(tail);
  ctx.restore();
}

function drawHead(ctx, pose, pal) {
  const h = pose.head;
  const head = headPath(pose);
  ctx.save();
  ctx.fillStyle = pal.white; ctx.fill(head);
  ctx.save(); ctx.clip(head);
  const g = ctx.createLinearGradient(h.center.x - 60, h.center.y - 40, h.center.x + 50, h.center.y + 130);
  g.addColorStop(0, withAlpha(pal.whiteShade, 0.08)); g.addColorStop(0.6, withAlpha(pal.whiteShade, 0.5)); g.addColorStop(1, withAlpha(pal.whiteDeep, 0.7));
  ctx.fillStyle = g; ctx.fillRect(490, 230, 400, 180);
  ctx.restore();
  ctx.strokeStyle = pal.outline; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke(head);
  ctx.restore();

  // 喉囊
  ctx.save();
  const pp = pouchPath(pose); ctx.fillStyle = pal.pouch; ctx.fill(pp);
  ctx.save(); ctx.clip(pp);
  const pg = ctx.createLinearGradient(h.center.x, h.center.y + 20, h.center.x + 120, h.center.y + 120);
  pg.addColorStop(0, withAlpha(pal.pouchShade, 0.1)); pg.addColorStop(1, withAlpha(pal.billTip, 0.55));
  ctx.fillStyle = pg; ctx.fillRect(600, 280, 300, 140);
  ctx.strokeStyle = withAlpha(pal.billShade, 0.45); ctx.lineWidth = 1.8;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(682 + i * 14, 314 + i * 5); ctx.quadraticCurveTo(694 + i * 14, 346 + i * 3, 728 + i * 16, 360 + i * 2); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = pal.outline; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke(pp);
  ctx.restore();

  // 上下喙
  ctx.save();
  ctx.fillStyle = pal.billShade; ctx.fill(lowerBillPath(pose)); ctx.strokeStyle = pal.outline; ctx.lineWidth = 2.2; ctx.stroke(lowerBillPath(pose));
  const ub = upperBillPath(pose);
  ctx.fillStyle = pal.bill; ctx.fill(ub);
  ctx.save(); ctx.clip(ub);
  const bg = ctx.createLinearGradient(h.billBase.x, h.billBase.y, h.billTip.x, h.billTip.y);
  bg.addColorStop(0, withAlpha(pal.bill, 0)); bg.addColorStop(0.62, withAlpha(pal.billShade, 0.3)); bg.addColorStop(1, withAlpha(pal.billTip, 0.85));
  ctx.fillStyle = bg; ctx.fillRect(620, 240, 280, 120);
  ctx.restore();
  ctx.strokeStyle = pal.outline; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke(ub);
  // 喙脊线
  ctx.beginPath(); ctx.moveTo(h.billBase.x + 6, h.billBase.y - 5); ctx.quadraticCurveTo(h.billBase.x + 100, h.billBase.y + 2, h.billTip.x - 14, h.billTip.y - 4);
  ctx.strokeStyle = withAlpha(pal.billShade, 0.65); ctx.lineWidth = 1.8; ctx.stroke();
  // 鼻孔
  ctx.beginPath(); ctx.ellipse(h.billBase.x + 28, h.billBase.y - 8, 5, 1.7, 0.25, 0, TAU); ctx.fillStyle = withAlpha(pal.outline, 0.55); ctx.fill();
  ctx.restore();

  // 头顶淡黄冠斑
  ctx.save(); ctx.beginPath(); ctx.ellipse(h.crown.x, h.crown.y, h.crownRx, h.crownRy, -0.18, 0, TAU); ctx.fillStyle = withAlpha(pal.crown, 0.85); ctx.fill(); ctx.restore();
  // 眼睛
  ctx.save();
  ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, h.eyeR + 1.6, 0, TAU); ctx.fillStyle = pal.white; ctx.fill();
  ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, h.eyeR, 0, TAU); ctx.fillStyle = pal.eye; ctx.fill();
  ctx.strokeStyle = withAlpha(pal.outline, 0.8); ctx.lineWidth = 1.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(h.eye.x + 1.2, h.eye.y + 0.3, h.pupilR, 0, TAU); ctx.fillStyle = pal.pupil; ctx.fill();
  ctx.beginPath(); ctx.arc(h.eye.x - 0.6, h.eye.y - 1.2, 0.9, 0, TAU); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(h.eye.x - 8, h.eye.y - 5); ctx.quadraticCurveTo(h.eye.x, h.eye.y - 10, h.eye.x + 9, h.eye.y - 5.5); ctx.strokeStyle = withAlpha(pal.outline, 0.6); ctx.lineWidth = 1.8; ctx.stroke();
  ctx.restore();
}

function drawWing(ctx, pose, side, pal) {
  const w = pose.wings[side]; const path = wingPath(pose, side);
  ctx.save();
  // 飞羽（近侧）：在翼臂下方扇形展开，根白尖深
  if (side === 'near') {
    for (const f of w.feathers) {
      const fp = featherPath(f);
      const g = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]);
      g.addColorStop(0, pal.white); g.addColorStop(0.5, pal.whiteShade); g.addColorStop(1, pal.wingTip);
      ctx.fillStyle = g; ctx.fill(fp);
      ctx.strokeStyle = withAlpha(pal.outline, 0.55); ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.stroke(fp);
      ctx.save(); ctx.clip(fp);
      const cg = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]);
      cg.addColorStop(0.45, 'rgba(255,255,255,0)'); cg.addColorStop(1, withAlpha('#1c2733', 0.42));
      ctx.fillStyle = cg; ctx.fill(fp);
      ctx.beginPath(); ctx.moveTo(f.root[0], f.root[1]); ctx.quadraticCurveTo(f.ctrlTop[0], f.ctrlTop[1], f.tip[0], f.tip[1]);
      ctx.strokeStyle = withAlpha(pal.outline, 0.32); ctx.lineWidth = 1.4; ctx.stroke();
      ctx.restore();
    }
  }
  ctx.fillStyle = side === 'near' ? pal.white : pal.whiteShade; ctx.fill(path);
  ctx.save(); ctx.clip(path);
  const g = ctx.createLinearGradient(w.shoulder.x + 30, w.shoulder.y, w.wrist.x, w.wrist.y + 30);
  if (side === 'near') { g.addColorStop(0, withAlpha(pal.white, 0.05)); g.addColorStop(0.55, withAlpha(pal.whiteShade, 0.4)); g.addColorStop(1, withAlpha(pal.whiteDeep, 0.8)); }
  else { g.addColorStop(0, withAlpha(pal.whiteDeep, 0.15)); g.addColorStop(1, withAlpha(pal.wingTip, 0.55)); }
  ctx.fillStyle = g; ctx.fillRect(400, 320, 300, 250);
  if (side === 'near') {
    // 覆羽
    ctx.strokeStyle = withAlpha(pal.outline, 0.26); ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.arc(w.elbow.x + 2 + i * 8, w.elbow.y + 10 + i * 6, 16, 0.2, 1.3); ctx.stroke();
    }
    ctx.strokeStyle = withAlpha(pal.white, 0.35); ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(w.elbow.x - 6 + i * 8, w.elbow.y + 2 + i * 6); ctx.lineTo(w.wrist.x - 8 + i * 2, w.wrist.y - 26 + i * 6); ctx.stroke();
    }
  }
  ctx.restore();
  ctx.strokeStyle = side === 'near' ? pal.outline : withAlpha(pal.outline, 0.55); ctx.lineWidth = side === 'near' ? 2.5 : 2; ctx.lineJoin = 'round'; ctx.stroke(path);
  ctx.restore();
}

/** 完整参考绘制。opts: {palette, shadow}。 */
export function drawReferenceRig(ctx, pose, opts = {}) {
  const pal = { ...PALETTE, ...(opts.palette || {}) };
  ctx.save();
  if (opts.shadow !== false) {
    ctx.fillStyle = 'rgba(15,20,25,0.16)'; ctx.beginPath(); ctx.ellipse(pose.anchor.x + 4, pose.anchor.y + 1, 232, 14, 0, 0, TAU); ctx.fill();
  }
  drawWing(ctx, pose, 'far', pal);
  drawLeg(ctx, pose, 'far', pal, false);
  // 远侧曲柄与踏板、车轮、车架
  drawBike(ctx, pose, pal, { shadow: false });
  drawBody(ctx, pose, pal);
  drawTail(ctx, pose, pal);
  drawHead(ctx, pose, pal);
  // 近侧曲柄/踏板、近腿
  const b = pose.bike;
  tube(ctx, b.bb, b.pedalNear, 6.4, pal.frame);
  pedal(ctx, b.pedalNear, pal);
  drawLeg(ctx, pose, 'near', pal, true);
  drawWing(ctx, pose, 'near', pal);
  ctx.restore();
}

export default { drawReferenceRig, drawBike, drawWheel, PALETTE, taperedRibbon };