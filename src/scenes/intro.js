/**
 * Intro（0–5s，2.5 小节）：纸张质感的纪录片式开场。
 * 两条字幕在强拍淡入，右上角是一幅铅笔素描“图一 鹈鹕骑行图（摹本）”，
 * 第二条字幕落下后，草图里的鹈鹕蹬动踏板、驶出画框，随后过框进入撒哈拉岩画。
 */
import { CUES, DURATION, SEAM_HALF } from '../beat/timeline.js';
import {
  clamp, lerp, smoothstep, seededRandom, TAU, pulse, window01,
  getCached, FONTS, drawText, withAlpha, drawCover, traceSmooth, fillRoundRect, roundRectPath, linearGradient, radialGradientColor,
} from '../kit/index.js';
import { ink } from '../kit/index.js';
import { computePose, bodyPath, headPath, wingPath, tailPath, pouchPath, upperBillPath, lowerBillPath, featherPath, spokeSegments, smoothPath } from '../rig/rig.js';

// ---------- 纸张舞台 ----------
function drawPaperStage(ctx, t) {
  const W = 1777.7778, H = 1000, L = -388.8889;
  ink.xuanPaper(ctx, L, 0, W, H, { tone: '#f2ead7', shade: '#e3d5b7', fiber: '#a28e68', seed: 2024, grain: 0.55, mottle: 0.55, vignette: 0.34 });
  // 极淡的横向纸纹与印刷压痕
  ctx.save();
  ctx.globalAlpha = 0.05; ctx.strokeStyle = '#8a7550'; ctx.lineWidth = 1;
  for (let y = 70; y < 1000; y += 46) { ctx.beginPath(); ctx.moveTo(L, y + 0.5); ctx.lineTo(L + W, y + 0.5); ctx.stroke(); }
  ctx.restore();
  // 四周细框线（纪录片题页）
  ctx.save();
  ctx.strokeStyle = 'rgba(86,66,40,0.38)'; ctx.lineWidth = 1.2;
  ctx.strokeRect(L + 46, 38, W - 92, H - 76);
  ctx.strokeStyle = 'rgba(86,66,40,0.18)'; ctx.lineWidth = 0.8;
  ctx.strokeRect(L + 54, 46, W - 108, H - 92);
  // 角花
  for (const [x, y, sx, sy] of [[L + 58, 50, 1, 1], [L + W - 58, 50, -1, 1], [L + 58, 950, 1, -1], [L + W - 58, 950, -1, -1]]) {
    ctx.beginPath(); ctx.moveTo(x + sx * 0, y + sy * 38); ctx.quadraticCurveTo(x + sx * 0, y + sy * 0, x + sx * 38, y + sy * 0);
    ctx.strokeStyle = 'rgba(112,85,48,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(x + sx * 9, y + sy * 9, 2.6, 0, TAU); ctx.fillStyle = 'rgba(130,95,50,0.55)'; ctx.fill();
  }
  ctx.restore();
  // 页眉与页脚
  drawText(ctx, '鹈 鹕 骑 行 艺 术 通 史', L + 84, 84, { size: 19, family: 'serif', color: '#5c4a31', letterSpacing: 5, alpha: 0.86 });
  drawText(ctx, '卷 一 · 序 言', L + W - 84, 84, { size: 19, family: 'serif', color: '#5c4a31', letterSpacing: 4, align: 'right', alpha: 0.86 });
  drawText(ctx, '—  1  —', 500, 916, { size: 17, family: 'latinSerif', color: '#6b573d', align: 'center', alpha: 0.8 });
  drawText(ctx, '纪录片 · 一本正经地胡说', 500, 944, { size: 14, family: 'serif', color: '#7b674b', align: 'center', letterSpacing: 3, alpha: 0.8 });
  // 装订孔/做旧小污渍
  const rng = seededRandom('intro-paper-stains');
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const x = L + rng() * W, y = rng() * H, r = 8 + rng() * 42;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(120,88,44,' + (0.025 + rng() * 0.04) + ')'); g.addColorStop(1, 'rgba(120,88,44,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // 开场轻微曝光
  if (t < 0.45) { ctx.save(); ctx.fillStyle = 'rgba(30,20,10,' + (1 - smoothstep(0, 0.45, t)) * 0.55 + ')'; ctx.fillRect(L, 0, W, H); ctx.restore(); }
}

// ---------- 铅笔素描（共享骨架 → 石墨重绘） ----------
function hatchClip(ctx, pathFn, bounds, seed, spacing = 7, alpha = 0.28) {
  ctx.save();
  ctx.beginPath(); pathFn(ctx); ctx.clip();
  const rng = seededRandom(seed);
  const [x0, y0, x1, y1] = bounds;
  ctx.strokeStyle = 'rgba(62,52,42,' + alpha + ')'; ctx.lineWidth = 0.85;
  for (let d = -y1; d < x1 - x0 + y1; d += spacing) {
    ctx.beginPath(); ctx.moveTo(x0 + d + (rng() - 0.5) * 2, y0); ctx.lineTo(x0 + d - (y1 - y0) + (rng() - 0.5) * 2, y1); ctx.stroke();
  }
  ctx.restore();
}

function drawGraphiteRig(ctx, pose) {
  const graphite = '#3a342d';
  const soft = '#6c6358';
  const paper = '#efe7d5';
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // 地面排线
  ctx.save();
  ctx.strokeStyle = 'rgba(70,60,48,0.35)'; ctx.lineWidth = 1.1;
  for (let i = 0; i < 26; i++) {
    const x = 250 + i * 24, y = pose.anchor.y + 4;
    ctx.beginPath(); ctx.moveTo(x, y + (i % 3) * 1.2); ctx.lineTo(x + 34, y + 3 + (i % 3) * 1.2); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(pose.anchor.x + 2, pose.anchor.y + 3, 235, 11, 0, 0, TAU);
  ctx.strokeStyle = 'rgba(70,60,48,0.42)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();

  // 远侧腿 / 翼
  drawSketchLeg(ctx, pose.legs.far, soft, 0.78, false);
  drawSketchWingFill(ctx, pose, 'far', 0.6);

  // 车轮
  for (const which of ['rear', 'front']) {
    const w = pose.wheels[which];
    ctx.save();
    ctx.beginPath(); ctx.arc(w.hub.x, w.hub.y, w.r - 4, 0, TAU); ctx.strokeStyle = graphite; ctx.lineWidth = 5.4; ctx.globalAlpha = 0.82; ctx.stroke();
    ctx.beginPath(); ctx.arc(w.hub.x, w.hub.y, w.r - 10, 0, TAU); ctx.strokeStyle = soft; ctx.lineWidth = 1.1; ctx.globalAlpha = 0.75; ctx.stroke();
    ctx.beginPath(); ctx.arc(w.hub.x, w.hub.y, w.rimR - 2, 0, TAU); ctx.strokeStyle = graphite; ctx.lineWidth = 2.1; ctx.globalAlpha = 0.75; ctx.stroke();
    for (const s of spokeSegments(pose, which, 16)) { ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.strokeStyle = soft; ctx.lineWidth = 0.9; ctx.globalAlpha = 0.65; ctx.stroke(); }
    ctx.beginPath(); ctx.arc(w.hub.x, w.hub.y, 8.5, 0, TAU); ctx.fillStyle = paper; ctx.globalAlpha = 1; ctx.fill(); ctx.strokeStyle = graphite; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(w.hub.x, w.hub.y, 3.3, 0, TAU); ctx.fillStyle = graphite; ctx.fill();
    // 轮胎短排线
    ctx.globalAlpha = 0.45; ctx.strokeStyle = graphite; ctx.lineWidth = 1.2;
    for (let k = 0; k < 16; k++) {
      const a = w.angle + k * TAU / 16;
      ctx.beginPath(); ctx.moveTo(w.hub.x + Math.cos(a) * (w.r - 7), w.hub.y + Math.sin(a) * (w.r - 7));
      ctx.lineTo(w.hub.x + Math.cos(a + 0.15) * (w.r - 1), w.hub.y + Math.sin(a + 0.15) * (w.r - 1)); ctx.stroke();
    }
    ctx.restore();
  }

  // 车架
  const b = pose.bike;
  ctx.save(); ctx.strokeStyle = graphite; ctx.globalAlpha = 0.9;
  for (const t of b.tubes) {
    if (t.kind === 'crankNear' || t.kind === 'crankFar') continue;
    ctx.lineWidth = t.kind === 'headtube' || t.kind === 'downtube' ? 4.2 : 3;
    ctx.beginPath(); ctx.moveTo(t.a.x, t.a.y); ctx.lineTo(t.b.x, t.b.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(70,60,48,0.3)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(t.a.x + 2, t.a.y + 2); ctx.lineTo(t.b.x + 2, t.b.y + 2); ctx.stroke();
    ctx.strokeStyle = graphite;
  }
  ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.lineWidth = 3.2; ctx.stroke();
  // 链条与牙盘
  ctx.setLineDash([5, 4]); ctx.lineDashOffset = -b.chain.phase; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(b.bb.x, b.bb.y, b.chainringR, 0, TAU); ctx.lineWidth = 2.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(b.bb.x, b.bb.y, 10, 0, TAU); ctx.fillStyle = paper; ctx.fill(); ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath(); ctx.arc(b.rearHub.x, b.rearHub.y, 11, 0, TAU); ctx.lineWidth = 2; ctx.stroke();
  // 车座与车把
  ctx.beginPath(); traceSmooth(ctx, b.saddlePath, true, 0.5); ctx.fillStyle = '#d9cfba'; ctx.fill(); ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.lineWidth = 4.2; ctx.stroke();
  drawSketchLeg(ctx, pose.legs.near, graphite, 0.95, true);
  // 近侧曲柄/脚踏
  ctx.beginPath(); ctx.moveTo(b.bb.x, b.bb.y); ctx.lineTo(b.pedalNear.x, b.pedalNear.y); ctx.lineWidth = 3.4; ctx.stroke();
  for (const p of [b.pedalNear, b.pedalFar]) { ctx.save(); ctx.translate(p.x, p.y); ctx.fillStyle = graphite; ctx.globalAlpha = 0.8; ctx.fillRect(-13, -3.5, 26, 7); ctx.restore(); }
  ctx.restore();

  // 躯干
  const body = bodyPath(pose);
  ctx.fillStyle = paper; ctx.globalAlpha = 0.92; ctx.fill(body);
  ctx.save(); ctx.globalAlpha = 0.9;
  hatchClip(ctx, (c) => traceSmooth(c, pose.body.outline, true, 0.55), [320, 330, 620, 530], 'intro-body-hatch', 8, 0.22);
  ctx.restore();
  ctx.strokeStyle = graphite; ctx.lineWidth = 2.8; ctx.stroke(body);
  // 腹部羽毛弧线
  ctx.strokeStyle = withAlpha(graphite, 0.5); ctx.lineWidth = 1.3;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(494 - i * 7, 492 - i * 15, 30 - i * 3, 0.25, 1.45); ctx.stroke(); }
  // 尾羽
  const tp = tailPath(pose); ctx.fillStyle = '#e7dfcd'; ctx.fill(tp); ctx.strokeStyle = graphite; ctx.lineWidth = 2.2; ctx.stroke(tp);
  ctx.strokeStyle = withAlpha(graphite, 0.5); ctx.lineWidth = 1.1;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(346 - i * 5, 416 + i * 9); ctx.lineTo(286 - i * 3, 406 + i * 15); ctx.stroke(); }
  // 头颈
  const hp = headPath(pose);
  ctx.fillStyle = paper; ctx.fill(hp);
  ctx.save(); ctx.globalAlpha = 0.85; hatchClip(ctx, (c) => traceSmooth(c, pose.head.silhouette, true, 0.5), [520, 240, 870, 400], 'intro-neck-hatch', 9, 0.2); ctx.restore();
  ctx.strokeStyle = graphite; ctx.lineWidth = 2.8; ctx.stroke(hp);
  // 喉囊
  const pp = pouchPath(pose); ctx.fillStyle = '#e9dec7'; ctx.fill(pp);
  ctx.save(); ctx.globalAlpha = 0.8; hatchClip(ctx, (c) => traceSmooth(c, pose.head.pouch, true, 0.5), [640, 300, 860, 400], 'intro-pouch-hatch', 6, 0.25); ctx.restore();
  ctx.strokeStyle = graphite; ctx.lineWidth = 2.4; ctx.stroke(pp);
  ctx.strokeStyle = withAlpha(graphite, 0.42); ctx.lineWidth = 1.3;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(682 + i * 14, 314 + i * 5); ctx.quadraticCurveTo(694 + i * 14, 346 + i * 3, 728 + i * 16, 360 + i * 2); ctx.stroke(); }
  // 上下喙
  const lb = lowerBillPath(pose); ctx.fillStyle = '#d9cdb5'; ctx.fill(lb); ctx.strokeStyle = graphite; ctx.lineWidth = 2; ctx.stroke(lb);
  const ub = upperBillPath(pose); ctx.fillStyle = '#e4d8bf'; ctx.fill(ub);
  ctx.save(); ctx.globalAlpha = 0.65; hatchClip(ctx, (c) => { const pts = pose.head.upperBill; c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); }, [640, 260, 870, 350], 'intro-bill-hatch', 6, 0.3); ctx.restore();
  ctx.strokeStyle = graphite; ctx.lineWidth = 2.7; ctx.stroke(ub);
  const h = pose.head;
  ctx.beginPath(); ctx.moveTo(h.billBase.x + 6, h.billBase.y - 5); ctx.quadraticCurveTo(h.billBase.x + 100, h.billBase.y + 2, h.billTip.x - 14, h.billTip.y - 4); ctx.strokeStyle = withAlpha(graphite, 0.55); ctx.lineWidth = 1.5; ctx.stroke();
  // 眼睛
  ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, h.eyeR + 1.4, 0, TAU); ctx.fillStyle = paper; ctx.fill(); ctx.strokeStyle = graphite; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(h.eye.x + 1, h.eye.y + 0.2, h.pupilR, 0, TAU); ctx.fillStyle = graphite; ctx.fill();
  ctx.beginPath(); ctx.moveTo(h.eye.x - 8, h.eye.y - 5); ctx.quadraticCurveTo(h.eye.x, h.eye.y - 10, h.eye.x + 9, h.eye.y - 5.5); ctx.lineWidth = 1.8; ctx.stroke();
  // 近侧翼与飞羽
  for (const f of pose.wings.near.feathers) {
    const fp = featherPath(f);
    ctx.fillStyle = '#dfd6c3'; ctx.fill(fp); ctx.strokeStyle = graphite; ctx.lineWidth = 2; ctx.stroke(fp);
    ctx.beginPath(); ctx.moveTo(f.root[0], f.root[1]); ctx.quadraticCurveTo(f.ctrlTop[0], f.ctrlTop[1], f.tip[0], f.tip[1]); ctx.strokeStyle = withAlpha('rgba(40,35,30,1)', 0.45); ctx.lineWidth = 1.2; ctx.stroke();
    ctx.save(); ctx.globalAlpha = 0.6; hatchClip(ctx, (c) => { c.moveTo(f.root[0], f.root[1]); c.quadraticCurveTo(f.ctrlTop[0], f.ctrlTop[1], f.tip[0], f.tip[1]); c.quadraticCurveTo(f.ctrlBottom[0], f.ctrlBottom[1], f.root[0], f.root[1]); c.closePath(); }, [450, 440, 620, 570], 'intro-f-' + f.index, 5, 0.22); ctx.restore();
  }
  drawSketchWingFill(ctx, pose, 'near', 1);
  ctx.restore();
}

function drawSketchWingFill(ctx, pose, side, alpha) {
  const w = pose.wings[side]; const wp = wingPath(pose, side);
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = side === 'near' ? '#eee6d5' : '#e4dbc8'; ctx.fill(wp);
  ctx.save(); ctx.clip(wp);
  ctx.strokeStyle = 'rgba(62,52,42,0.3)'; ctx.lineWidth = 1;
  for (let d = -120; d < 240; d += 8) { ctx.beginPath(); ctx.moveTo(w.shoulder.x + d, w.shoulder.y); ctx.lineTo(w.shoulder.x + d - 90, w.shoulder.y + 160); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = '#3a342d'; ctx.lineWidth = side === 'near' ? 2.5 : 1.8; ctx.lineJoin = 'round'; ctx.stroke(wp);
  ctx.restore();
}

function drawSketchLeg(ctx, leg, color, alpha, front) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // 两段腿（髋→向后弯的膝/踝→脚）
  ctx.beginPath(); ctx.moveTo(leg.hip.x, leg.hip.y); ctx.lineTo(leg.knee.x, leg.knee.y);
  ctx.lineWidth = 13; ctx.stroke();
  ctx.strokeStyle = front ? '#efe7d5' : '#e2d9c6'; ctx.lineWidth = 8.5; ctx.stroke();
  ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(leg.knee.x, leg.knee.y); ctx.lineTo(leg.foot.x, leg.foot.y); ctx.lineWidth = 10; ctx.stroke();
  ctx.strokeStyle = front ? '#efe7d5' : '#e2d9c6'; ctx.lineWidth = 6; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 6, 0, TAU); ctx.fillStyle = '#e9dfcb'; ctx.fill(); ctx.stroke();
  // 蹼足
  ctx.beginPath(); ctx.moveTo(leg.web[0][0], leg.web[0][1]); traceSmooth(ctx, leg.web.slice(1), true, 0.25);
  ctx.fillStyle = '#ddd2bd'; ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
  ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(leg.foot.x - 2, leg.foot.y - 3); ctx.lineTo(leg.foot.x + 25, leg.foot.y + 0.5); ctx.moveTo(leg.foot.x - 1, leg.foot.y); ctx.lineTo(leg.foot.x + 28, leg.foot.y + 3.5); ctx.stroke();
  // 大腿羽毛
  const a = leg.hip, b = leg.knee;
  const mx = lerp(a.x, b.x, 0.12), my = lerp(a.y, b.y, 0.12);
  ctx.beginPath(); ctx.ellipse(mx, my, 28, 23, Math.atan2(b.y - a.y, b.x - a.x), 0, TAU);
  ctx.fillStyle = '#eee6d5'; ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 2.1; ctx.stroke();
  ctx.restore();
}

// ---------- 素描画框面板 ----------
function drawSketchPanel(ctx, t) {
  const px = 1008, py = 116, pw = 330, ph = 382;
  const cy = py + ph / 2 - 2;
  const panelRot = -0.012;
  ctx.save();
  ctx.translate(px + pw / 2, py + ph / 2); ctx.rotate(panelRot); ctx.translate(-(px + pw / 2), -(py + ph / 2));
  // 投影
  ctx.save(); ctx.shadowColor = 'rgba(40,28,10,0.35)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 12; ctx.shadowOffsetX = 4;
  ctx.fillStyle = '#ece3cf'; fillRoundRect(ctx, px, py, pw, ph, 4, '#ece3cf'); ctx.restore();
  // 画框
  ink.xuanPaper(ctx, px, py, pw, ph, { tone: '#eee5d0', shade: '#e2d6bb', fiber: '#a5936d', seed: 771, grain: 0.5, mottle: 0.42, vignette: 0.15 });
  ctx.strokeStyle = 'rgba(88,66,38,0.72)'; ctx.lineWidth = 2.2; ctx.strokeRect(px, py, pw, ph);
  ctx.strokeStyle = 'rgba(88,66,38,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(px + 6, py + 6, pw - 12, ph - 12);
  // 胶带
  ctx.save(); ctx.fillStyle = 'rgba(196,177,136,0.65)';
  ctx.translate(px + 30, py + 6); ctx.rotate(-0.5); ctx.fillRect(-26, -9, 52, 18);
  ctx.translate(pw - 60, 0); ctx.rotate(1.0); ctx.fillRect(-26, -9, 52, 18);
  ctx.restore();

  // 画中鹈鹕：2.0s 后草图活起来蹬车，3.85s 起向右驶出画框
  const ride = smoothstep(3.78, 4.58, t);
  const sketchT = t < CUES.introLine2 ? CUES.introLine2 : t;
  const pose = computePose(sketchT);
  const scale = 0.55;
  const centerRigX = 560, centerRigY = 548;
  const ox = px + pw / 2 - 2 + ride * ride * 180 + Math.sin(sketchT * 2.0) * 1.2;
  const oy = cy + 6;
  const reveal = smoothstep(0.85, 1.85, t);
  ctx.save();
  ctx.beginPath(); ctx.rect(px + 3, py + 3, (pw - 6) * reveal, ph - 6); ctx.clip();
  // 一点淡铅笔底稿线（椭圆构图线）
  ctx.strokeStyle = 'rgba(92,79,60,0.22)'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.ellipse(ox, oy + 4, 148, 132, -0.08, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(px + 22, oy + 145); ctx.lineTo(px + pw - 22, oy + 147); ctx.stroke();
  ctx.save();
  ctx.translate(ox, oy); ctx.scale(scale, scale); ctx.translate(-centerRigX, -centerRigY);
  drawGraphiteRig(ctx, pose);
  ctx.restore();
  // 驶出时速度线
  if (ride > 0.05) {
    ctx.save(); ctx.globalAlpha = ride * 0.45; ctx.strokeStyle = '#5c5144'; ctx.lineWidth = 1.1;
    for (let i = 0; i < 7; i++) { const y = oy + 40 + i * 16; ctx.beginPath(); ctx.moveTo(ox - 140 - i * 5, y); ctx.lineTo(ox - 48 - i * 8, y + 1); ctx.stroke(); }
    ctx.restore();
  }
  ctx.restore();
  // 面板中铅笔编号
  drawText(ctx, 'Fig. 1', px + pw - 16, py + ph - 15, { size: 14, family: 'latinSerif', style: 'italic', color: '#6a573d', align: 'right', alpha: 0.72 });
  ctx.restore();

  // 图注
  const capA = smoothstep(1.15, 1.8, t);
  drawText(ctx, '图一　鹈鹕骑行图（摹本）', px + pw / 2 + 2, py + ph + 42, { size: 24, family: 'fangsong', color: '#3f3121', align: 'center', letterSpacing: 2, alpha: capA * 0.95 });
  drawText(ctx, '纸本铅笔 · 私人藏 · 摹自史前岩壁', px + pw / 2 + 2, py + ph + 72, { size: 15, family: 'fangsong', color: '#6e5a3e', align: 'center', letterSpacing: 1.5, alpha: capA * 0.85 });
  // 小朱印
  if (capA > 0.02) {
    ctx.save(); ctx.globalAlpha = capA;
    ink.seal(ctx, px + pw - 2, py + ph + 18, 42, '摹本', { color: '#b33a2e', seed: 12 });
    ctx.restore();
  }
  // 铅笔（随揭示进度出现）
  const pencilA = smoothstep(0.72, 0.95, t) * (1 - smoothstep(2.4, 2.9, t));
  if (pencilA > 0.01) {
    ctx.save(); ctx.globalAlpha = pencilA * 0.9;
    ctx.translate(px + 22 + (pw - 44) * reveal, py + ph - 22 + Math.sin(t * 9) * 2); ctx.rotate(-0.72);
    fillRoundRect(ctx, 0, -4, 86, 8, 2, '#c99a4d'); fillRoundRect(ctx, 0, -4, 12, 8, 2, '#d9a1a1');
    ctx.beginPath(); ctx.moveTo(86, -4); ctx.lineTo(104, 0); ctx.lineTo(86, 4); ctx.closePath(); ctx.fillStyle = '#e3c698'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(97, -1.5); ctx.lineTo(104, 0); ctx.lineTo(97, 1.5); ctx.closePath(); ctx.fillStyle = '#3a342d'; ctx.fill();
    ctx.restore();
  }
}

// ---------- 字幕 ----------
function drawSubtitles(ctx, t) {
  const a1 = window01(t, CUES.introLine1, 4.52, 0.28);
  const a2 = window01(t, CUES.introLine2, 4.52, 0.24);
  const a3 = window01(t, 3.05, 4.45, 0.25);
  const rise1 = (1 - smoothstep(CUES.introLine1, CUES.introLine1 + 0.42, t)) * 14;
  const take = pulse(t, CUES.introLine2 + 0.1, 0.32);
  // 第一条
  if (a1 > 0.002) {
    ctx.save(); ctx.globalAlpha = a1;
    // 标题前的装饰细线
    ctx.strokeStyle = 'rgba(110,82,45,' + (0.55 * a1) + ')'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(330, 418 + rise1); ctx.lineTo(670, 418 + rise1); ctx.stroke();
    ctx.beginPath(); ctx.arc(500, 418 + rise1, 3.2, 0, TAU); ctx.fillStyle = '#9a7440'; ctx.fill();
    drawText(ctx, '人类自古以来就痴迷于画鹈鹕骑自行车。', 500, 506 + rise1, {
      size: 51, family: 'serif', weight: '600', color: '#261c12', align: 'center', letterSpacing: 2.6,
      shadowColor: 'rgba(255,248,230,0.8)', shadowBlur: 1.5, shadowOffsetY: 1.2,
    });
    ctx.restore();
  }
  // 第二条：落在强拍上，略大、更重
  if (a2 > 0.002) {
    const sc = 1 + take * 0.022;
    ctx.save(); ctx.globalAlpha = a2;
    ctx.translate(500, 652); ctx.scale(sc, sc); ctx.translate(-500, -652);
    // 背后的淡金色带
    const g = ctx.createLinearGradient(160, 0, 840, 0);
    g.addColorStop(0, 'rgba(190,145,76,0)'); g.addColorStop(0.5, 'rgba(190,145,76,0.16)'); g.addColorStop(1, 'rgba(190,145,76,0)');
    ctx.fillStyle = g; ctx.fillRect(120, 603, 760, 92);
    drawText(ctx, '——早在自行车被发明之前。', 500, 666, {
      size: 61, family: 'serif', weight: '700', color: '#1c130b', align: 'center', letterSpacing: 2.2,
      shadowColor: 'rgba(255,248,230,0.9)', shadowBlur: 2, shadowOffsetY: 1.5,
    });
    // 两侧小菱形
    for (const x of [152, 848]) {
      ctx.save(); ctx.translate(x, 648); ctx.rotate(Math.PI / 4); ctx.fillStyle = 'rgba(150,105,52,0.75)'; ctx.fillRect(-4.5, -4.5, 9, 9); ctx.restore();
    }
    ctx.restore();
  }
  // 出处
  if (a3 > 0.002) {
    ctx.save(); ctx.globalAlpha = a3;
    drawText(ctx, '——《鹈鹕骑行艺术通史》，卷一（虚构书名）', 480, 794, { size: 26, family: 'fangsong', color: '#4d3c28', align: 'center', letterSpacing: 1.4 });
    ink.seal(ctx, 772, 762, 42, '通史', { color: '#b33a2e', seed: 7 });
    ctx.restore();
  }
  // 左下角一行小字：章节提示（过渡前淡出）
  const aHint = window01(t, 2.55, 4.35, 0.3) * 0.82;
  if (aHint > 0.005) {
    drawText(ctx, '第一章　从岩壁开始', -330, 900, { size: 20, family: 'serif', color: '#5b4831', letterSpacing: 3, alpha: aHint });
  }
}


// ---------- 从图一里骑出来的鹈鹕（承接 Intro → 第 1 版块的过框；居中、共享 pose） ----------
function drawHeroOnPage(ctx, t) {
  const a = smoothstep(4.42, 4.72, t);
  if (a <= 0.002 || t > 8.1) return;
  ctx.save(); ctx.globalAlpha *= a;
  const pose = computePose(t);
  ctx.fillStyle = 'rgba(70,55,35,0.11)';
  ctx.beginPath(); ctx.ellipse(pose.anchor.x + 4, pose.anchor.y + 6, 238, 12, 0, 0, TAU); ctx.fill();
  drawGraphiteRig(ctx, pose);
  ctx.restore();
}

export default {
  id: 'intro',
  render(ctx, t, env) {
    const tt = Math.max(0, t);
    ctx.save();
    drawPaperStage(ctx, tt);
    drawSketchPanel(ctx, tt);
    drawHeroOnPage(ctx, tt);
    drawSubtitles(ctx, tt);
    // 右下角小字（摹本授权玩笑？保持一本正经）
    if (tt > 2.2) {
      ctx.save(); ctx.globalAlpha = smoothstep(2.2, 2.8, tt) * 0.75;
      drawText(ctx, '本片全部插图由代码现场绘制 · 无实物摹本', 1318, 900, { size: 14, family: 'fangsong', color: '#6f5d43', align: 'right', letterSpacing: 1.2 });
      ctx.restore();
    }
    ctx.restore();
  },
};