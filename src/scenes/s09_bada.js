/**
 * s09 八大山人写意（约 1690）——生宣、大片留白、焦浓淡枯五色墨。
 * 远景虚空；中景仅右上角斜出几笔枯荷与莲蓬；路面以一记干湿浓淡的飞白枯笔横扫带过。
 * 鹈鹕与单车以极简写意笔线概括（仍逐点取 computePose(t) 的关节、轮廓与车轮位置）。
 * 小梗（bar2 本地 2.0 起）：鹈鹕微微侧头，翻出八大山人式的孤傲白眼，冷冷望向画外；
 * 4.25 前头部回正、白眼回落、题印退场，local 0/6 保持标准姿态。
 */
import {
  clamp, lerp, smoothstep, TAU, seededRandom, getCached, drawText, drawVerticalText, withAlpha, fillSmooth, traceSmooth,
} from '../kit/index.js';
import * as ink from '../kit/ink.js';
import {
  computePose, bodyPath, headPath, wingPath, tailPath, pouchPath,
  upperBillPath, lowerBillPath, spokeSegments, smoothPath,
} from '../rig/index.js';

const LEFT = -3500 / 9, VW = 1778;
const TAU_ = Math.PI * 2;
const INKD = '#1b1916';
const PAPER = '#f4eedc';
// 独立远景层（淡墨远山 + 枯荷）：慢速视差 0.40×，横向出血 ±600
const FAR_F = 0.40, FAR_PAD = 600;
const FAR_LEFT = LEFT - FAR_PAD, FAR_W = VW + FAR_PAD * 2, FAR_RIGHT = FAR_LEFT + FAR_W;

/* ============================== 静态水墨层（缓存） ============================== */

function drawTitle(g) {
  drawText(g, '八大山人写意', 48, 98, { size: 56, family: 'kai', weight: 'bold', color: '#1d1b18', letterSpacing: 2 });
  ink.feibaiStroke(g, [[48, 120], [140, 116], [260, 122], [386, 117]], { color: '#23211e', width: 4.5, alpha: 0.52, seed: 51, dry: 0.62, wobble: 1.4, taper: true, bristles: 7 });
  drawText(g, 'Bada Shanren Freehand Ink', 50, 148, { size: 22, family: 'latinSerif', weight: 'bold', color: '#332e27', letterSpacing: 1.6 });
  drawText(g, '约 1690 年 · 水墨大写意', 50, 176, { size: 20, family: 'song', weight: 'bold', color: '#4a4338', letterSpacing: 0.8 });
  ink.seal(g, 418, 48, 52, '写意', { color: '#ad3529', seed: 5, textColor: '#f5ecd8', cols: 1, rows: 2 });
}

function drawWitheredLotus(g) {
  // 斜出的一柄枯荷：主叶
  ink.inkBlob(g, 846, 160, 122, 64, { color: '#272522', alpha: 0.38, layers: 4, soft: 0.32, rot: -0.32, seed: 31, points: 18, wobble: 0.2 });
  ink.inkBlob(g, 826, 142, 70, 38, { color: '#1c1a17', alpha: 0.30, layers: 3, soft: 0.42, rot: -0.42, seed: 35, points: 14, wobble: 0.2 });
  // 叶脉（放射状枯笔）
  const cx = 842, cy = 158, rot = -0.32;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU_ + 0.18; const ux = Math.cos(a) * 104, uy = Math.sin(a) * 52;
    const ex = cx + ux * Math.cos(rot) - uy * Math.sin(rot), ey = cy + ux * Math.sin(rot) + uy * Math.cos(rot);
    const bend = (i % 2 ? 1 : -1) * 16;
    ink.inkStroke(g, [[cx + (ex - cx) * 0.1, cy + (ey - cy) * 0.1], [cx + (ex - cx) * 0.52 - Math.sin(a) * bend, cy + (ey - cy) * 0.52 + Math.cos(a) * bend * 0.5], [ex, ey]], { color: '#161411', width: 3.4 + (i % 3) * 0.9, alpha: 0.66, seed: 101 + i, wobble: 1.6, dry: 0.5, taper: true, passes: 1, step: 5 });
    if (i % 2 === 0) { const mx2 = cx + (ex - cx) * 0.46, my2 = cy + (ey - cy) * 0.46; ink.inkStroke(g, [[mx2, my2], [mx2 + Math.cos(a + 0.95) * 26, my2 + Math.sin(a + 0.95) * 14]], { color: '#161411', width: 2.4, alpha: 0.42, seed: 130 + i, wobble: 1.2, dry: 0.62, taper: true, passes: 1, step: 4 }); }
  }
  // 叶缘一抹重墨，提醒枯叶卷边
  ink.inkStroke(g, [[760, 206], [806, 216], [858, 206], [902, 182], [934, 146]], { color: '#171512', width: 10, alpha: 0.44, seed: 149, wobble: 2.4, dry: 0.6, taper: true, passes: 1, step: 5 });
  // 叶缘缺口（几笔重墨）
  ink.inkStroke(g, [[920, 96], [962, 84], [988, 90]], { color: '#181613', width: 8, alpha: 0.6, seed: 145, wobble: 2.0, dry: 0.6, taper: true, passes: 1 });
  ink.inkStroke(g, [[772, 210], [742, 226], [720, 226]], { color: '#181613', width: 7, alpha: 0.5, seed: 147, wobble: 2.0, dry: 0.65, taper: true, passes: 1 });
  // 荷梗：自叶心斜下，穿向右出血
  ink.inkStroke(g, [[852, 170], [900, 244], [958, 322], [1030, 370], [1110, 380], [1216, 356]], { color: '#1c1a17', width: 10.5, alpha: 0.9, seed: 41, wobble: 2.0, dry: 0.4, taper: true, passes: 1, pressure: (u) => 0.7 + 0.45 * Math.sin(Math.PI * u) });
  ink.feibaiStroke(g, [[900, 248], [958, 322], [1020, 366]], { color: '#1c1a17', width: 5, alpha: 0.5, seed: 47, wobble: 1.6, dry: 0.6, taper: true, bristles: 6 });
  for (const [tx, ty, a] of [[912, 268, -0.5], [980, 344, 0.7], [1048, 376, -0.3]]) { ink.inkStroke(g, [[tx, ty], [tx + Math.cos(a) * 16, ty + Math.sin(a) * 16]], { color: '#1c1a17', width: 4, alpha: 0.7, seed: 151 + tx, wobble: 1, dry: 0.4, taper: true, passes: 1 }); }
  // 莲蓬：一柄枯茎，蓬面点种
  ink.inkStroke(g, [[750, 168], [790, 108], [844, 52], [898, 18]], { color: '#1f1d1a', width: 8.5, alpha: 0.85, seed: 43, wobble: 1.8, dry: 0.45, taper: true, passes: 1 });
  ink.inkBlob(g, 752, 180, 34, 27, { color: '#1d1b18', alpha: 0.5, layers: 3, soft: 0.35, rot: -0.32, seed: 39, points: 13, wobble: 0.18 });
  ink.inkStroke(g, [[722, 186], [738, 198], [760, 200], [782, 188], [786, 170]], { color: '#12110e', width: 5.5, alpha: 0.88, seed: 45, wobble: 1.2, dry: 0.3, taper: true, passes: 1 });
  const seeds = [[740, 176], [754, 170], [766, 178], [746, 187], [762, 188], [772, 168]];
  for (let i = 0; i < seeds.length; i++) { g.beginPath(); g.arc(seeds[i][0], seeds[i][1], 2.9, 0, TAU_); g.fillStyle = '#12110e'; g.fill(); }
  for (let i = 0; i < 6; i++) { ink.inkStroke(g, [[728 + i * 9, 160 - i * 3], [720 + i * 10, 140 - i * 4], [716 + i * 12, 128 - i * 3]], { color: '#23211e', width: 2.8, alpha: 0.65, seed: 160 + i, wobble: 1.2, dry: 0.5, taper: true, passes: 1 }); }
  // 右侧出血：淡墨远叶 + 残破叶缘
  ink.inkBlob(g, 1132, 262, 104, 54, { color: '#272522', alpha: 0.26, layers: 4, soft: 0.75, rot: 0.28, seed: 37, points: 15, wobble: 0.22 });
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; ink.inkStroke(g, [[1132, 262], [1132 + Math.cos(a) * 52, 262 + Math.sin(a) * 30], [1132 + Math.cos(a) * 96, 262 + Math.sin(a) * 50]], { color: '#1b1916', width: 2.8, alpha: 0.36, seed: 180 + i, wobble: 1.4, dry: 0.6, taper: true, passes: 1 }); }
  ink.inkStroke(g, [[1110, 275], [1140, 300], [1190, 330], [1246, 344]], { color: '#1c1a17', width: 7, alpha: 0.6, seed: 49, wobble: 2, dry: 0.55, taper: true, passes: 1 });
  // 墨点飞溅
  ink.inkSplatter(g, 884, 254, 46, { seed: 61, alpha: 0.32, count: 16, maxSize: 3.2 });
  ink.inkSplatter(g, 700, 122, 28, { seed: 63, alpha: 0.3, count: 8, maxSize: 2.6 });
  ink.inkSplatter(g, 1056, 220, 34, { seed: 65, alpha: 0.25, count: 9, maxSize: 2.8 });
}

function drawGroundSweep(g) {
  const mk = (y0, a1, a2, a3) => { const pts = []; for (let x = -330; x <= 1310; x += 26) pts.push([x, y0 + Math.sin(x / 190 + a1) * a2 + Math.sin(x / 67 + a3) * 1.4]); return pts; };
  // 主横扫：枯笔飞白大笔触
  ink.feibaiStroke(g, mk(854, 0.3, 3.4, 0.6), { color: '#26231f', width: 36, alpha: 0.82, seed: 11, wobble: 3.2, dry: 0.64, taper: true, bristles: 34, pressure: (u) => 0.45 + 0.7 * Math.sin(Math.PI * u) });
  // 中锋湿墨
  ink.inkStroke(g, mk(853, 0.4, 3.0, 0.8), { color: '#1d1b18', width: 15, alpha: 0.82, seed: 13, wobble: 2.4, taper: true, dry: 0.32, passes: 1, pressure: (u) => 0.35 + 0.8 * Math.sin(Math.PI * u) });
  // 下方淡墨副笔
  ink.feibaiStroke(g, mk(870, 1.1, 2.6, 1.5).filter(p => p[0] > -220 && p[0] < 1160), { color: '#24211e', width: 15, alpha: 0.46, seed: 17, wobble: 2.4, dry: 0.74, taper: true, bristles: 12 });
  ink.feibaiStroke(g, mk(840, 0.9, 2.2, 2.1).filter(p => p[0] > 400 && p[0] < 1240), { color: '#24211e', width: 8, alpha: 0.34, seed: 19, wobble: 1.8, dry: 0.78, taper: true, bristles: 7 });
  // 收笔断墨与飞溅
  ink.inkStroke(g, [[1150, 848], [1210, 850], [1262, 844]], { color: '#23211e', width: 6, alpha: 0.5, seed: 23, wobble: 1.8, dry: 0.6, taper: true, passes: 1 });
  ink.inkSplatter(g, 322, 852, 30, { color: '#1f1d1a', alpha: 0.45, seed: 25, count: 12, maxSize: 2.8 });
  ink.inkSplatter(g, 822, 858, 36, { color: '#1f1d1a', alpha: 0.4, seed: 27, count: 13, maxSize: 2.6 });
}

function drawColophon(g) {
  // 左出血：题诗一列 + 朱印（八大山人题画诗句，公有领域）
  drawVerticalText(g, '墨点无多泪点多', -236, 162, { size: 36, family: 'kai', weight: 'bold', color: '#26231f', lineHeight: 48, alpha: 0.86 });
  ink.seal(g, -264, 524, 58, '八大', { color: '#ad3529', seed: 7, textColor: '#f3ebd8', cols: 1, rows: 2 });
  drawText(g, '写意', -258, 608, { size: 19, family: 'kai', weight: 'bold', color: '#4b4339', letterSpacing: 4 });
  drawText(g, '水墨', -258, 632, { size: 19, family: 'kai', weight: 'bold', color: '#4b4339', letterSpacing: 4 });
  // 左下淡墨小款
  ink.feibaiStroke(g, [[-320, 214], [-292, 212], [-270, 215]], { color: '#24211e', width: 6, alpha: 0.45, seed: 71, wobble: 1.8, dry: 0.66, taper: true, bristles: 7 });
}

/* 极淡远山：只在留白里横抹两重山影，不求形似，取八大山人“墨点无多”之意。 */
function drawDistantRidges(g) {
  const top = [[-989, 566], [-870, 538], [-750, 488], [-640, 512], [-530, 466], [-410, 508], [-290, 486], [-170, 530], [-40, 512], [80, 476], [180, 448], [270, 470], [360, 502], [470, 524], [560, 498], [650, 520], [760, 484], [860, 510], [960, 530], [1070, 504], [1180, 528], [1300, 486], [1400, 512], [1520, 536], [1640, 502], [1760, 528], [1880, 510], [1989, 540]];
  const low = [[-989, 600], [-840, 574], [-700, 590], [-560, 566], [-420, 588], [-260, 572], [-120, 594], [40, 576], [200, 590], [380, 568], [520, 588], [680, 578], [840, 594], [1000, 572], [1160, 588], [1320, 566], [1480, 588], [1620, 578], [1780, 592], [1989, 576]];
  g.save();
  // 远岭：竖向渐淡的淡墨晕
  g.beginPath(); traceSmooth(g, top, false, 0.5);
  g.lineTo(FAR_RIGHT, 636); g.lineTo(FAR_LEFT, 636); g.closePath();
  const gr = g.createLinearGradient(0, 444, 0, 636);
  gr.addColorStop(0, 'rgba(62,80,78,0.105)'); gr.addColorStop(0.42, 'rgba(82,98,94,0.06)'); gr.addColorStop(1, 'rgba(92,104,96,0)');
  g.fillStyle = gr; g.fill();
  // 前岭：更淡更低，只露一线
  g.beginPath(); traceSmooth(g, low, false, 0.5);
  g.lineTo(FAR_RIGHT, 640); g.lineTo(FAR_LEFT, 640); g.closePath();
  const gr2 = g.createLinearGradient(0, 548, 0, 640);
  gr2.addColorStop(0, 'rgba(70,86,82,0.07)'); gr2.addColorStop(1, 'rgba(92,104,96,0)');
  g.fillStyle = gr2; g.fill();
  // 纸色雾带：让山影在留白里自然化开
  ink.inkMist(g, FAR_LEFT, 500, FAR_W, 176, { color: '#f4eedc', alpha: 0.6, seed: 39, bands: 3 });
  // 几段淡墨枯笔山脊线，点到为止
  ink.feibaiStroke(g, top.slice(4, 12), { color: '#33423f', width: 3.4, alpha: 0.2, seed: 47, wobble: 2.0, dry: 0.78, taper: true, bristles: 6 });
  ink.feibaiStroke(g, top.slice(14, 24), { color: '#33423f', width: 3.6, alpha: 0.2, seed: 49, wobble: 2.0, dry: 0.8, taper: true, bristles: 6 });
  // 左出血区：一柄若隐若现的远荷，陪衬右上枯荷
  ink.inkBlob(g, -112, 322, 78, 36, { color: '#27302c', alpha: 0.1, layers: 3, soft: 0.8, rot: 0.24, seed: 401, points: 14, wobble: 0.2 });
  ink.inkStroke(g, [[-104, 330], [-176, 356], [-258, 348], [-350, 322], [-470, 330], [-600, 300]], { color: '#1c1a17', width: 5.2, alpha: 0.26, seed: 403, wobble: 1.8, dry: 0.55, taper: true, passes: 1 });
  ink.feibaiStroke(g, [[-112, 322], [-46, 324]], { color: '#1c1a17', width: 4, alpha: 0.24, seed: 405, wobble: 1.4, dry: 0.6, taper: true, bristles: 5 });
  // 右出血区：极淡残叶一角，接住原荷梗的余势
  ink.inkBlob(g, 1556, 286, 84, 38, { color: '#27302c', alpha: 0.09, layers: 3, soft: 0.82, rot: -0.18, seed: 407, points: 14, wobble: 0.2 });
  ink.inkStroke(g, [[1548, 288], [1640, 332], [1730, 348], [1840, 328]], { color: '#1c1a17', width: 4.6, alpha: 0.22, seed: 409, wobble: 1.6, dry: 0.62, taper: true, passes: 1 });
  g.restore();
}

function buildFarLayer(g) {
  g.save(); g.translate(-FAR_LEFT, 0);
  drawDistantRidges(g);
  // 枯荷整体右移 130：视差让它在入框早期留在右侧，不压住仍在画内的标题
  g.translate(130, 0);
  drawWitheredLotus(g);
  g.restore();
}

function buildInkLayer(g) {
  g.save(); g.translate(-LEFT, 0);
  drawGroundSweep(g);
  drawTitle(g);
  drawColophon(g);
  g.restore();
}

/* ============================== 动态：八大山人笔意重绘 ============================== */

function circlePts(cx, cy, r, n, a0) { const pts = []; for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * (TAU_ + 0.34); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return pts; }

function badaWheel(ctx, pose, which, seed) {
  const w = pose.wheels[which], h = w.hub, R = w.r;
  // 外胎：一笔圆劲的枯墨圈
  ink.inkStroke(ctx, circlePts(h.x, h.y, R - 6, 46, seed * 0.7), { color: INKD, width: 11.5, alpha: 0.9, seed: seed, wobble: 2.1, dry: 0.42, taper: true, passes: 1, step: 5, pressure: (u) => 0.6 + 0.55 * Math.sin(Math.PI * u) });
  // 轮圈内线
  ink.inkStroke(ctx, circlePts(h.x, h.y, R - 24, 34, seed * 0.7 + 0.3), { color: INKD, width: 5.2, alpha: 0.72, seed: seed + 3, wobble: 1.7, dry: 0.56, taper: true, passes: 1, step: 5 });
  // 辐条：疏疏几笔（取共享辐条线段）
  const segs = spokeSegments(pose, which, 16);
  ctx.save(); ctx.strokeStyle = 'rgba(27,25,22,0.78)'; ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) { if (i % 2 === 1 && i % 4 !== 0) continue; const s = segs[i]; ctx.lineWidth = i % 4 === 0 ? 3 : 2.2; ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke(); }
  ctx.restore();
  // 花鼓一点焦墨
  ink.inkBlob(ctx, h.x, h.y, 12, 12, { color: '#171512', alpha: 0.84, layers: 2, soft: 0.22, seed: seed + 5, points: 10, wobble: 0.16 });
  ctx.beginPath(); ctx.arc(h.x, h.y, 3.2, 0, TAU_); ctx.fillStyle = 'rgba(244,238,220,0.7)'; ctx.fill();
}

function badaFrame(ctx, pose) {
  const b = pose.bike;
  let i = 0;
  for (const t of b.tubes) {
    if (t.kind === 'crankNear' || t.kind === 'crankFar') continue;
    const wdt = (t.kind === 'chainstay' || t.kind === 'seatstay' || t.kind === 'stem' || t.kind === 'seatpost') ? 6 : (t.kind === 'toptube' || t.kind === 'downtube' || t.kind === 'seattube') ? 9.5 : 8;
    ink.inkStroke(ctx, [[t.a.x, t.a.y], [t.b.x, t.b.y]], { color: INKD, width: wdt, alpha: 0.9, seed: 201 + i * 7, wobble: 1.3, dry: 0.36, taper: true, passes: 1, step: 5 });
    i++;
  }
  // 前叉
  ink.inkStroke(ctx, b.forkPts.map(p => [p[0], p[1]]), { color: INKD, width: 7.5, alpha: 0.9, seed: 251, wobble: 1.4, dry: 0.4, taper: true, passes: 1 });
  // 车把
  ink.inkStroke(ctx, b.handlebarPts.map(p => [p[0], p[1]]), { color: INKD, width: 8.5, alpha: 0.92, seed: 253, wobble: 1.4, dry: 0.34, taper: true, passes: 1 });
  // 链条：干笔两点
  ctx.save(); ctx.strokeStyle = 'rgba(27,25,22,0.6)'; ctx.lineWidth = 2.8; ctx.setLineDash([5, 6]); ctx.lineDashOffset = -b.chain.phase;
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke(); ctx.restore();
  // 牙盘一笔
  ink.inkStroke(ctx, circlePts(b.bb.x, b.bb.y, 27, 26, 0.4), { color: INKD, width: 6.5, alpha: 0.84, seed: 257, wobble: 1.5, dry: 0.5, taper: true, passes: 1, step: 5 });
  ink.inkStroke(ctx, [[b.bb.x, b.bb.y], [b.bb.x - 8, b.bb.y + 8], [b.bb.x + 6, b.bb.y + 14]], { color: INKD, width: 5, alpha: 0.8, seed: 259, wobble: 1.2, dry: 0.4, taper: true, passes: 1 });
  // 鞍座：淡墨一抹 + 浓墨一笔
  ctx.save(); ctx.fillStyle = 'rgba(29,27,24,0.5)'; fillSmooth(ctx, b.saddlePath, 'rgba(29,27,24,0.5)', true, 0.5); ctx.restore();
  ink.inkStroke(ctx, [b.saddlePath[0], b.saddlePath[2], b.saddlePath[4]], { color: '#151310', width: 7, alpha: 0.88, seed: 261, wobble: 1.6, dry: 0.34, taper: true, passes: 1 });
  // 车铃一滴
  ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 6.4, 0, TAU_); ctx.fillStyle = 'rgba(24,22,19,0.85)'; ctx.fill();
  ctx.beginPath(); ctx.arc(b.bell.x - 1.8, b.bell.y - 1.8, 1.8, 0, TAU_); ctx.fillStyle = 'rgba(244,238,220,0.6)'; ctx.fill();
}

function badaLeg(ctx, pose, side) {
  const leg = pose.legs[side], near = side === 'near';
  const a = near ? 0.94 : 0.62;
  ink.inkStroke(ctx, [[leg.hip.x, leg.hip.y], [leg.knee.x, leg.knee.y]], { color: INKD, width: near ? 12 : 10, alpha: a, seed: near ? 281 : 283, wobble: 1.8, dry: 0.32, taper: true, passes: 1, step: 5 });
  ink.inkStroke(ctx, [[leg.knee.x, leg.knee.y], [leg.foot.x, leg.foot.y]], { color: INKD, width: near ? 8.5 : 7, alpha: a, seed: near ? 285 : 287, wobble: 1.5, dry: 0.38, taper: true, passes: 1, step: 5 });
  // 蹼足：淡墨铺底 + 两三笔趾
  ctx.save(); ctx.globalAlpha = a; fillSmooth(ctx, leg.web.slice(1), 'rgba(26,24,21,0.4)', true, 0.26); ctx.restore();
  ink.inkStroke(ctx, [[leg.foot.x - 6, leg.foot.y - 3], [leg.foot.x + 14, leg.foot.y - 4], [leg.foot.x + 36, leg.foot.y + 3]], { color: '#161411', width: 5.5, alpha: a, seed: near ? 291 : 293, wobble: 1.3, dry: 0.5, taper: true, passes: 1 });
  ink.inkStroke(ctx, [[leg.knee.x - 6, leg.knee.y - 2], [leg.knee.x + 5, leg.knee.y + 5]], { color: '#161411', width: 6, alpha: a * 0.8, seed: near ? 295 : 297, wobble: 1.1, dry: 0.5, taper: true, passes: 1 });
}

function drawBadaEye(ctx, ex, ey, e) {
  const R = 11.5 + 13 * e;
  const lw = 4.4 + 2.2 * e;
  // 留白眼白
  ctx.beginPath(); ctx.arc(ex, ey, R, 0, TAU_); ctx.fillStyle = '#f5efdd'; ctx.fill();
  // 外环浓墨
  ctx.beginPath(); ctx.arc(ex, ey, R, 0.15, TAU_ - 0.05); ctx.strokeStyle = '#191714'; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
  // 上眼睑：一笔压下来的重墨
  ctx.beginPath(); ctx.arc(ex, ey, R * 0.99, Math.PI * 1.04, Math.PI * 1.96); ctx.strokeStyle = '#151310'; ctx.lineWidth = lw * 1.05; ctx.lineCap = 'round'; ctx.stroke();
  // 瞳子翻到上方偏右，留下大半眼白（八大山人白眼）
  const px = ex + R * (0.25 + 0.07 * e), py = ey - R * (0.30 + 0.32 * e);
  ctx.beginPath(); ctx.arc(px, py, R * (0.30 - 0.08 * e), 0, TAU_); ctx.fillStyle = '#171512'; ctx.fill();
  ctx.beginPath(); ctx.arc(px - R * 0.08, py - R * 0.08, R * 0.075, 0, TAU_); ctx.fillStyle = 'rgba(245,239,221,0.75)'; ctx.fill();
  // 下睑逸笔
  ctx.beginPath(); ctx.moveTo(ex - R * 0.7, ey + R * 0.86); ctx.quadraticCurveTo(ex, ey + R * 1.08, ex + R * 0.62, ey + R * 0.88); ctx.strokeStyle = 'rgba(25,23,20,0.6)'; ctx.lineWidth = 2.2; ctx.stroke();
  // 眉：一笔干墨
  ink.inkStroke(ctx, [[ex - R * 1.25, ey - R * 1.16], [ex - R * 0.1, ey - R * 1.48], [ex + R * 1.2, ey - R * 1.08]], { color: '#181613', width: 5.2 + 1.4 * e, alpha: 0.84, seed: 303, wobble: 1.6, dry: 0.45, taper: true, passes: 1 });
}

function badaHead(ctx, pose, t, e) {
  const h = pose.head;
  const pivot = pose.neck.points[0];
  const tilt = -0.15 * e + Math.sin(t * 1.15) * 0.005 * e;
  ctx.save(); ctx.translate(pivot.x, pivot.y); ctx.rotate(tilt); ctx.translate(-pivot.x, -pivot.y);
  const sil = h.silhouette.map(p => [p[0], p[1]]);
  // 头颈淡墨铺底
  const hp = headPath(pose); ctx.save(); ctx.fillStyle = 'rgba(40,38,34,0.055)'; ctx.fill(hp); ctx.clip(hp); ink.inkBlob(ctx, h.center.x - 2, h.center.y - 2, 38, 28, { color: '#22201d', alpha: 0.09, layers: 3, soft: 0.85, seed: 309 }); ctx.restore();
  // 颈前 / 头顶长喙 / 喉囊 / 颈背 四笔
  ink.inkStroke(ctx, sil.slice(0, 5), { color: INKD, width: 9.5, alpha: 0.88, seed: 311, wobble: 1.8, dry: 0.36, taper: true, passes: 1, step: 5 });
  ink.inkStroke(ctx, sil.slice(4, 14), { color: '#171512', width: 13, alpha: 0.93, seed: 313, wobble: 1.8, dry: 0.3, taper: true, passes: 1, step: 5, pressure: (u) => 0.6 + 0.5 * Math.sin(Math.PI * u) });
  ink.inkStroke(ctx, sil.slice(16, 24), { color: INKD, width: 12, alpha: 0.88, seed: 315, wobble: 2.0, dry: 0.46, taper: true, passes: 1, step: 5 });
  ink.inkStroke(ctx, sil.slice(23, 30), { color: INKD, width: 10.5, alpha: 0.88, seed: 317, wobble: 1.8, dry: 0.36, taper: true, passes: 1, step: 5 });
  // 头顶一笔飞扬的冠羽（写意夸张）
  ink.inkStroke(ctx, [[h.crown.x + 4, h.crown.y - 6], [h.crown.x - 14, h.crown.y - 30], [h.crown.x - 34, h.crown.y - 40]], { color: '#191714', width: 8, alpha: 0.85, seed: 319, wobble: 1.8, dry: 0.5, taper: true, passes: 1 });
  ink.inkStroke(ctx, [[h.crown.x + 12, h.crown.y - 4], [h.crown.x + 4, h.crown.y - 24], [h.crown.x - 10, h.crown.y - 36]], { color: '#191714', width: 5.5, alpha: 0.7, seed: 321, wobble: 1.5, dry: 0.55, taper: true, passes: 1 });
  // 喉囊：淡墨 + 下缘一笔
  const pp = pouchPath(pose); ctx.save(); ctx.fillStyle = 'rgba(38,36,32,0.09)'; ctx.fill(pp); ctx.restore();
  ink.inkStroke(ctx, h.pouch.slice(6, 13).map(p => [p[0], p[1]]), { color: INKD, width: 8, alpha: 0.7, seed: 323, wobble: 1.8, dry: 0.5, taper: true, passes: 1, step: 5 });
  ink.inkStroke(ctx, [[h.pouch[3][0] - 8, h.pouch[3][1] + 8], [h.pouch[7][0] - 8, h.pouch[7][1] - 8], [h.pouch[11][0], h.pouch[11][1] - 4]], { color: '#25231f', width: 4, alpha: 0.45, seed: 325, wobble: 1.6, dry: 0.6, taper: true, passes: 1 });
  // 下喙
  const lb = lowerBillPath(pose); ctx.save(); ctx.fillStyle = 'rgba(28,26,23,0.42)'; ctx.fill(lb); ctx.restore();
  ink.inkStroke(ctx, [[h.billBase.x, h.billBase.y + 4], [h.billTip.x - 30, h.billTip.y + 4], [h.billTip.x - 4, h.billTip.y + 2]], { color: '#151310', width: 5.5, alpha: 0.85, seed: 327, wobble: 1.3, dry: 0.4, taper: true, passes: 1 });
  // 上喙：浓墨一块，留一道飞白高光
  const ub = upperBillPath(pose); ctx.save(); ctx.fillStyle = 'rgba(25,23,20,0.86)'; ctx.fill(ub); ctx.restore();
  ink.feibaiStroke(ctx, [[h.billBase.x + 16, h.billBase.y - 9], [h.billBase.x + 78, h.billBase.y - 3], [h.billTip.x - 26, h.billTip.y - 6]], { color: '#efe8d2', width: 5, alpha: 0.5, seed: 331, wobble: 1.4, dry: 0.68, taper: true, bristles: 7 });
  ink.inkStroke(ctx, [[h.billBase.x + 6, h.billBase.y - 3], [h.billBase.x + 60, h.billBase.y + 5], [h.billBase.x + 120, h.billBase.y + 8]], { color: '#12110e', width: 3.5, alpha: 0.8, seed: 333, wobble: 1.1, dry: 0.4, taper: true, passes: 1 });
  // 白眼
  drawBadaEye(ctx, h.eye.x, h.eye.y, e);
  ctx.restore();
}

function badaBody(ctx, pose) {
  const c = pose.body.center;
  const bp = bodyPath(pose);
  // 大块淡墨晕染
  ctx.save(); ctx.clip(bp);
  ink.inkBlob(ctx, c.x - 4, c.y + 12, 138, 92, { color: '#22201d', alpha: 0.075, layers: 4, soft: 0.9, seed: 53 });
  ink.inkBlob(ctx, c.x + 28, c.y + 58, 104, 52, { color: '#22201d', alpha: 0.065, layers: 3, soft: 0.9, seed: 57 });
  ctx.restore();
  const bo = pose.body.outline.map(p => [p[0], p[1]]);
  // 背腹一周的中锋笔线（起收处枯细）
  ink.inkStroke(ctx, bo.concat(bo.slice(0, 4)), { color: INKD, width: 11, alpha: 0.9, seed: 61, wobble: 2.0, dry: 0.42, taper: true, passes: 1, step: 5, pressure: (u) => 0.55 + 0.55 * Math.sin(Math.PI * u) });
  // 背上一笔重墨
  ink.inkStroke(ctx, bo.slice(1, 9), { color: '#171512', width: 15, alpha: 0.78, seed: 63, wobble: 2.2, dry: 0.36, taper: true, passes: 1, step: 5 });
  // 腹下两三笔羽毛
  ink.inkStroke(ctx, bo.slice(10, 15), { color: '#1a1815', width: 7, alpha: 0.55, seed: 65, wobble: 2.4, dry: 0.64, taper: true, passes: 1 });
  ink.inkStroke(ctx, [[c.x - 76, c.y + 66], [c.x - 20, c.y + 84], [c.x + 44, c.y + 74]], { color: '#1a1815', width: 5.5, alpha: 0.45, seed: 67, wobble: 2.0, dry: 0.68, taper: true, passes: 1 });
  // 尾：三笔扫出——位置取自 pose.tail 的尾根→尾尖主轴（随尾羽根/尖/摆动一起动）
  const tp = tailPath(pose); ctx.save(); ctx.fillStyle = 'rgba(36,34,30,0.08)'; ctx.fill(tp); ctx.restore();
  const to = pose.tail.outline, tb = pose.tail.base;
  const tailTip = [(to[3][0] + to[7][0]) / 2, (to[3][1] + to[7][1]) / 2];
  const tax = tailTip[0] - tb.x, tay = tailTip[1] - tb.y; // 尾轴：尾根 → 尾尖
  const tnx = -tay, tny = tax; // 垂直尾轴的羽片厚度方向
  const tailAt = (a, b) => [tb.x + tax * a + tnx * b, tb.y + tay * a + tny * b];
  ink.inkStroke(ctx, [tailAt(0.1005, 0.1190), tailAt(0.5137, 0.3109), tailAt(0.9049, 0.3098), tailAt(1.0858, 0.1804)], { color: '#1b1916', width: 13, alpha: 0.82, seed: 69, wobble: 2.4, dry: 0.5, taper: true, passes: 1, step: 5 });
  ink.inkStroke(ctx, [tailAt(0.0521, -0.1146), tailAt(0.4194, -0.1348), tailAt(0.7720, -0.2838), tailAt(1.0411, -0.4014)], { color: '#1b1916', width: 10, alpha: 0.72, seed: 71, wobble: 2.2, dry: 0.56, taper: true, passes: 1, step: 5 });
  ink.inkStroke(ctx, [tailAt(0.1288, -0.0147), tailAt(0.4702, 0.1202), tailAt(0.7327, 0.1338)], { color: '#1b1916', width: 6, alpha: 0.55, seed: 73, wobble: 1.8, dry: 0.62, taper: true, passes: 1, step: 5 });
}

function badaWing(ctx, pose) {
  const w = pose.wings.near;
  const p = wingPath(pose, 'near'); ctx.save(); ctx.fillStyle = 'rgba(26,24,21,0.15)'; ctx.fill(p); ctx.restore();
  const wo = w.outline.map(q => [q[0], q[1]]);
  ink.inkStroke(ctx, wo.concat([wo[0], wo[1]]), { color: '#171512', width: 11.5, alpha: 0.9, seed: 81, wobble: 2.4, dry: 0.44, taper: true, passes: 1, step: 5 });
  // 飞羽：三、四笔横扫
  const fs = w.feathers;
  for (const i of [1, 2, 3, 4]) { const f = fs[i]; const mx = (f.ctrlTop[0] + f.ctrlBottom[0]) / 2, my = (f.ctrlTop[1] + f.ctrlBottom[1]) / 2; ink.inkStroke(ctx, [[f.root[0], f.root[1] + 6], [mx, my + 8], [f.tip[0] - 4, f.tip[1] + 2 + i * 2]], { color: '#191714', width: 17 - i * 1.8, alpha: 0.85, seed: 85 + i * 3, wobble: 2.6, dry: 0.58, taper: true, passes: 1, step: 5 }); }
  // 翼上短羽
  ink.inkStroke(ctx, [[w.shoulder.x - 8, w.shoulder.y - 6], [w.elbow.x - 4, w.elbow.y - 10], [w.grip.x - 16, w.grip.y - 16]], { color: '#171512', width: 9, alpha: 0.75, seed: 91, wobble: 2.2, dry: 0.52, taper: true, passes: 1, step: 5 });
  ink.inkStroke(ctx, [[w.shoulder.x + 6, w.shoulder.y + 10], [w.elbow.x + 4, w.elbow.y + 8], [w.grip.x - 10, w.grip.y + 2]], { color: '#171512', width: 6, alpha: 0.6, seed: 93, wobble: 2.0, dry: 0.6, taper: true, passes: 1, step: 5 });
}

function drawBadaRig(ctx, pose, t, e) {
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 远侧翅与腿（淡墨）
  { const p = wingPath(pose, 'far'); ctx.save(); ctx.fillStyle = 'rgba(30,28,25,0.12)'; ctx.fill(p); ctx.restore(); const o = pose.wings.far.outline.map(q => [q[0], q[1]]); ink.inkStroke(ctx, o.concat([o[0], o[1]]), { color: '#1b1916', width: 7, alpha: 0.5, seed: 271, wobble: 1.8, dry: 0.5, taper: true, passes: 1, step: 5 }); }
  badaLeg(ctx, pose, 'far');
  { const b = pose.bike; ink.inkStroke(ctx, [[b.bb.x, b.bb.y], [b.pedalFar.x, b.pedalFar.y]], { color: INKD, width: 5.5, alpha: 0.55, seed: 273, wobble: 1.2, dry: 0.42, taper: true, passes: 1 }); ink.inkStroke(ctx, [[b.pedalFar.x - 16, b.pedalFar.y], [b.pedalFar.x + 16, b.pedalFar.y]], { color: INKD, width: 6.5, alpha: 0.6, seed: 275, wobble: 1.1, dry: 0.4, taper: true, passes: 1 }); }
  badaWheel(ctx, pose, 'rear', 341); badaWheel(ctx, pose, 'front', 379);
  badaFrame(ctx, pose);
  badaBody(ctx, pose);
  badaHead(ctx, pose, t, e);
  { const b = pose.bike; ink.inkStroke(ctx, [[b.bb.x, b.bb.y], [b.pedalNear.x, b.pedalNear.y]], { color: '#151310', width: 7, alpha: 0.9, seed: 277, wobble: 1.2, dry: 0.34, taper: true, passes: 1 }); ink.inkStroke(ctx, [[b.pedalNear.x - 18, b.pedalNear.y], [b.pedalNear.x + 18, b.pedalNear.y]], { color: '#151310', width: 8.5, alpha: 0.9, seed: 279, wobble: 1.1, dry: 0.34, taper: true, passes: 1 }); }
  badaLeg(ctx, pose, 'near');
  badaWing(ctx, pose);
  ctx.restore();
}

function drawGagMarks(ctx, local, ox) {
  const appear = smoothstep(2.2, 2.42, local);
  const fade = 1 - smoothstep(3.86, 4.24, local);
  const a = appear * fade;
  if (a <= 0.002) return;
  ctx.save(); ctx.globalAlpha = a;
  ctx.translate(ox, 0); // 题印与白眼一起跟随居中鹈鹕
  // 朱印「白眼」+ 竖题小字
  ctx.save(); ctx.translate(742, 436); ctx.rotate(-0.06 + (1 - appear) * 0.2); ctx.scale(0.8 + 0.2 * appear, 0.8 + 0.2 * appear);
  ink.seal(ctx, -24, -24, 48, '白眼', { color: '#ad3529', seed: 11, textColor: '#f4ead4', cols: 1, rows: 2 });
  ctx.restore();
  drawVerticalText(ctx, '白眼向人', 788, 408, { size: 24, family: 'kai', weight: 'bold', color: '#26231f', lineHeight: 30, alpha: 0.85 });
  ctx.restore();
}

/* ============================== 场景导出 ============================== */
export default {
  id: 's09_bada',
  render(ctx, t, env) {
    ctx.save();
    ink.xuanPaper(ctx, LEFT, 0, VW, 1000, { tone: '#f3ecd9', shade: '#e9e0ca', fiber: '#8c7c60', seed: 19, grain: 0.5, silk: false, vignette: 0.14, mottle: 0.32 });
    const dx = Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
    // 远景层：淡墨远山 + 枯荷（独立视差 0.40×，横向出血 ±600）
    const far = getCached('s09_bada:far:v2', FAR_W, 1000, buildFarLayer);
    ctx.save(); ctx.translate(-dx * (1 - FAR_F), 0); ctx.drawImage(far, FAR_LEFT, 0, FAR_W, 1000); ctx.restore();
    // 1.0× 世界坐标：飞白路面、题款、印章；rig 仍逐点取 pose（尾羽/白眼/r3 绑定原样保留）
    const layer = getCached('s09_bada:ink:v2', VW, 1000, buildInkLayer);
    ctx.drawImage(layer, LEFT, 0, VW, 1000);
    const local = env.local;
    const e = smoothstep(1.98, 2.26, local) * (1 - smoothstep(3.82, 4.24, local));
    const pose = computePose(t);
    drawBadaRig(ctx, pose, t, e);
    drawGagMarks(ctx, local, Number.isFinite(env.scrollDx) ? -env.scrollDx : 0);
    ctx.restore();
  },
};
