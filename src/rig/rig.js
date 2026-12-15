/**
 * 《鹈鹕测试》共享骨架：白鹈鹕 + 现代自行车参数化 2D IK 木偶。
 * computePose(t) 是全局时间 t 的纯函数；各时代场景读取同一份姿势数据，
 * 用自己的笔法重绘轮廓、羽毛与车辆。锚点 (500, 842) 为两轮之间的地面。
 *
 * 骑行动作：曲柄每 2 拍（1 秒）转一圈，crankAngle = 2π(t−5)。
 * 车轮严格无打滑滚动：ω = v / wheelR（v = SCROLL_SPEED = 296.296…，wheelR = 94），
 * 轮角 t=5 时为 0，随车向右滚动取正（画面里为顺时针），与舞台卷轴速度一致。
 * 双腿为 2 段 IK：髋 hip → 鸟类反关节 knee（向后弯）→ 脚掌 foot 精准落在踏板顶部。
 * 双翼为 2 段 IK：肩 shoulder → 肘 elbow → 握把 wrist。
 */
import { TAU, clamp, lerp, smoothstep } from '../kit/rng.js';
import { traceSmooth } from '../kit/canvas.js';
import { SCROLL_SPEED } from '../beat/timeline.js';

let _poseShiftX = 0;
/** 舞台滚动用：暂时把所有姿势点沿 x 平移（场景在平移后的语境中绘制，鹈鹕因此保持屏幕居中）。 */
export function setPoseShiftX(x) { _poseShiftX = Number.isFinite(x) ? x : 0; }
export function getPoseShiftX() { return _poseShiftX; }

function shiftPoseInPlace(value, dx, seen) {
  if (value === null || typeof value !== 'object') return;
  if (seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    if (value.length === 2 && typeof value[0] === 'number' && typeof value[1] === 'number') { value[0] += dx; return; }
    for (const item of value) shiftPoseInPlace(item, dx, seen);
    return;
  }
  if (typeof value.x === 'number') value.x += dx;
  for (const k of Object.keys(value)) {
    if (k === 'x') continue;
    const v = value[k];
    if (v && typeof v === 'object') shiftPoseInPlace(v, dx, seen);
  }
}

export const RIG = {
  cx: 500, groundY: 842, wheelR: 94, rimR: 82, tireW: 12,
  rearHub: [354, 748], frontHub: [650, 748],
  bb: [486, 770], crankLen: 46, chainringR: 27, cogR: 11,
  seatTop: [448, 552], postTop: [441, 524],
  headTop: [617, 552], headBottom: [628, 618], stemTop: [622, 512],
  gripNear: [599, 499], gripFar: [651, 499],
  hipNear: [462, 482], hipFar: [441, 474],
  legUpper: 206, legLower: 166,
  wingUpper: 66, wingLower: 74, farWingUpper: 88, farWingLower: 92,
};

function pt(x, y) { return { x, y }; }
function lerpPt(a, b, u) { return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }; }
function flankShift(i) { return [2, 0, -2, -4, -3][i] || 0; }

/** 两段 IK。返回 {joint, target}；joint 取靠后（x 较小）的解，对应鸟腿向后弯的关节。 */
export function ik2(A, B, l1, l2) {
  let dx = B.x - A.x, dy = B.y - A.y;
  let d = Math.hypot(dx, dy) || 1e-6;
  const dmax = l1 + l2 - 0.01, dmin = Math.abs(l1 - l2) + 0.01;
  let target = { x: B.x, y: B.y };
  if (d > dmax) { dx *= dmax / d; dy *= dmax / d; d = dmax; target = { x: A.x + dx, y: A.y + dy }; }
  if (d < dmin) { dx *= dmin / d; dy *= dmin / d; d = dmin; target = { x: A.x + dx, y: A.y + dy }; }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / d, uy = dy / d;
  const mx = A.x + ux * a, my = A.y + uy * a;
  const c1 = { x: mx - uy * h, y: my + ux * h };
  const c2 = { x: mx + uy * h, y: my - ux * h };
  const joint = c1.x <= c2.x ? c1 : c2;
  return { joint, target };
}

function wingOutline(S, E, G, flutter = 0, scale = 1, tipShift = 0) {
  const midSE = lerpPt(S, E, 0.5), midEG = lerpPt(E, G, 0.5);
  const f = flutter * 0.4;
  return [
    [S.x - 12, S.y - 24],
    [S.x + 12, S.y - 18],
    [midSE.x + 15, midSE.y - 8],
    [E.x + 18, E.y - 10],
    [midEG.x + 15, midEG.y - 7],
    [G.x + 8, G.y - 14],
    [G.x + 12, G.y + 4 + f],
    [G.x - 4, G.y + 14 + f],
    [G.x - 24 * scale + tipShift, G.y + 21 + f + flutter * 0.4],
    [E.x + 6, E.y + 28 + f],
    [E.x - 16, E.y + 19 + f],
    [S.x - 24, S.y + 17 + f * 0.5],
    [S.x - 32, S.y - 2],
  ];
}

export function computePose(t) {
  const th = TAU * (t - 5);
  const bobX = 0.7 * Math.sin(th + 0.4);
  const bobY = 1.5 * Math.sin(2 * th + 0.7);
  const bodyDy = 1.8 * Math.sin(2 * th - 0.2) + 0.6 * Math.sin(th + 0.9);
  const headDy = 1.5 * Math.sin(2 * th - 0.85);
  const headDx = 1.3 * Math.sin(2 * th - 0.6);
  const headRot = 0.035 * Math.sin(2 * th - 0.7);
  const phi = th - 0.6;
  // 无打滑：轮缘线速度 = 舞台卷轴速度，轮角按弧长 v·(t−5) / R 累计（不是旧视觉系数 2.6×th）。
  const wheelAngle = (SCROLL_SPEED * (t - 5)) / RIG.wheelR;
  const flutter = 1.6 * Math.sin(2 * th + 1.1);
  const S = (x, y) => pt(x + bobX, y + bobY);
  const SB = (x, y) => pt(x + bobX, y + bobY + bodyDy);
  const Sp = (x, y) => [x + bobX, y + bobY];
  const SBp = (x, y) => [x + bobX, y + bobY + bodyDy];

  // ---- 自行车 ----
  const rearHub = S(...RIG.rearHub), frontHub = S(...RIG.frontHub), bb = S(...RIG.bb);
  const cosP = Math.cos(phi), sinP = Math.sin(phi);
  const crankNear = S(RIG.bb[0] + RIG.crankLen * cosP, RIG.bb[1] + RIG.crankLen * sinP);
  const crankFar = S(RIG.bb[0] - RIG.crankLen * cosP, RIG.bb[1] - RIG.crankLen * sinP);
  const pedalNear = pt(crankNear.x, crankNear.y), pedalFar = pt(crankFar.x, crankFar.y);
  const footNear = pt(pedalNear.x + 1, pedalNear.y - 6);
  const footFar = pt(pedalFar.x + 1, pedalFar.y - 6);

  const seatTop = S(...RIG.seatTop), postTop = S(...RIG.postTop);
  const headTop = S(...RIG.headTop), headBottom = S(...RIG.headBottom), stemTop = S(...RIG.stemTop);
  const gripNear = S(...RIG.gripNear), gripFar = S(...RIG.gripFar);

  const tubes = [
    { a: bb, b: rearHub, w: 6.5, kind: 'chainstay' },
    { a: seatTop, b: rearHub, w: 5.5, kind: 'seatstay' },
    { a: bb, b: seatTop, w: 9, kind: 'seattube' },
    { a: bb, b: headBottom, w: 10.5, kind: 'downtube' },
    { a: S(449, 567), b: headTop, w: 9, kind: 'toptube' },
    { a: headBottom, b: headTop, w: 12, kind: 'headtube' },
    { a: seatTop, b: postTop, w: 6, kind: 'seatpost' },
    { a: headTop, b: stemTop, w: 7, kind: 'stem' },
    { a: bb, b: pedalNear, w: 6, kind: 'crankNear' },
    { a: bb, b: pedalFar, w: 5, kind: 'crankFar' },
  ];
  const forkPts = [Sp(628, 618), Sp(637, 662), Sp(644, 706), Sp(650, 748)];
  const handlebarPts = [Sp(590, 496), Sp(606, 501), Sp(626, 504), Sp(644, 501), Sp(661, 495)];
  const saddlePath = [SBp(399, 510), SBp(417, 501), SBp(444, 500), SBp(471, 506), SBp(484, 515), SBp(478, 523), SBp(450, 525), SBp(418, 523), SBp(402, 518)];
  const chain = {
    topA: S(RIG.bb[0] - 2, RIG.bb[1] - 25.5), topB: S(RIG.rearHub[0], RIG.rearHub[1] - 11.5),
    bottomA: S(RIG.bb[0] - 1, RIG.bb[1] + 26), bottomB: S(RIG.rearHub[0], RIG.rearHub[1] + 11.5),
    phase: (th * 86) % 12,
  };
  const bell = S(642, 486);

  // ---- 双腿 IK ----
  const hipNear = pt(SB(...RIG.hipNear).x, SB(...RIG.hipNear).y);
  const hipFar = pt(SB(...RIG.hipFar).x, SB(...RIG.hipFar).y);
  const nearIK = ik2(hipNear, footNear, RIG.legUpper, RIG.legLower);
  const farIK = ik2(hipFar, footFar, RIG.legUpper, RIG.legLower);
  const legNear = buildLeg(hipNear, nearIK, true, footNear);
  const legFar = buildLeg(hipFar, farIK, false, footFar);

  // ---- 双翼 IK ----
  const shoulderNear = SB(545, 390), shoulderFar = SB(528, 386);
  const nearWingIK = ik2(shoulderNear, gripNear, RIG.wingUpper, RIG.wingLower);
  const farWingIK = ik2(shoulderFar, gripFar, RIG.farWingUpper, RIG.farWingLower);
  const wingNearOutline = wingOutline(shoulderNear, nearWingIK.joint, gripNear, flutter, 1, 0);
  const wingFarOutline = wingOutline(shoulderFar, farWingIK.joint, gripFar, flutter * 0.5, 0.74, -10).map(([x, y]) => [x + 4, y - 4]);
  // 近侧飞羽：从肘-腕沿线向后下方展开的 5 片主飞羽（根→弯控制点→尖），随蹬踏轻微飘动
  const wingE = nearWingIK.joint;
  const featherSpec = [
    { rootT: 0.12, tip: [-135, 2], bulge: 13, w: 15 },
    { rootT: 0.28, tip: [-127, 24], bulge: 15, w: 17 },
    { rootT: 0.45, tip: [-108, 43], bulge: 16, w: 18 },
    { rootT: 0.62, tip: [-79, 53], bulge: 15, w: 17 },
    { rootT: 0.79, tip: [-45, 48], bulge: 12, w: 14 },
  ];
  const feathers = featherSpec.map((sp, i) => {
    const base = lerpPt(wingE, gripNear, sp.rootT);
    const fl = flutter * (0.45 + i * 0.14);
    const root = [base.x - 2 + flutter * 0.1 * i, base.y + 8 + flankShift(i)];
    const tip = [gripNear.x + sp.tip[0], gripNear.y + sp.tip[1] + fl];
    const dx = tip[0] - root[0], dy = tip[1] - root[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len; // 指向羽片下缘
    const ctrlTop = [root[0] + dx * 0.42 + nx * sp.bulge * 0.75, root[1] + dy * 0.32 + ny * sp.bulge * 0.75];
    const ctrlBottom = [root[0] + dx * 0.52 - nx * sp.bulge, root[1] + dy * 0.48 - ny * sp.bulge];
    return { root, tip, ctrlTop, ctrlBottom, width: sp.w, index: i };
  });

  // ---- 躯干、尾羽 ----
  const bodyNom = [[340, 430], [336, 398], [352, 360], [390, 328], [440, 310], [492, 308], [540, 324], [576, 354], [596, 394], [590, 434], [566, 470], [528, 498], [482, 512], [432, 506], [386, 486], [354, 458]];
  const bodyOutline = bodyNom.map(([x, y]) => SBp(x, y));
  const tailNom = [[348, 414], [324, 398], [296, 390], [268, 399], [282, 414], [254, 425], [270, 438], [248, 452], [276, 459], [270, 474], [300, 472], [326, 468], [354, 452]];
  const tailOutline = tailNom.map(([x, y]) => {
    const k = (352 - x) / 90;
    return SBp(x - 1.5 * Math.sin(2 * th + 0.8) * k, y + 1.5 * Math.sin(2 * th + 0.8) * k);
  });

  // ---- 颈、头、喙、喉囊 ----
  const hx = bobX + headDx, hy = bobY + bodyDy + headDy;
  const neckNom = [[540, 374, 20], [560, 346, 18], [576, 320, 15.5], [588, 298, 13.5], [599, 283, 12.5], [614, 276, 12.5], [630, 278, 13.5]];
  const neck = neckNom.map(([x, y, w]) => {
    const k = clamp((412 - y) / 140, 0, 1);
    return { x: x + bobX + headDx * k, y: y + bobY + bodyDy + headDy * k, w };
  });
  const shiftHead = ([x, y], w = 1) => [x + bobX + headDx * w, y + bobY + bodyDy + headDy * w];
  const silNom = [
    [514, 400], [520, 368], [534, 338], [552, 310], [570, 284], [585, 260], [603, 246], [632, 239], [662, 250],
    [700, 257], [746, 267], [800, 285], [840, 307], [855, 325], [851, 338], [835, 332], [844, 344],
    [819, 364], [786, 377], [748, 380], [710, 368], [682, 346], [662, 320], [652, 302],
    [622, 304], [602, 314], [584, 336], [568, 358], [554, 380], [542, 400],
  ];
  const silhouette = silNom.map(([x, y]) => shiftHead([x, y], clamp((406 - y) / 130, 0, 1)));
  const headCenter = pt(634 + hx, 279 + hy);
  const upperBill = [[656, 268], [692, 266], [744, 275], [800, 293], [842, 314], [856, 330], [849, 339], [836, 328], [792, 315], [742, 300], [694, 290], [654, 290]].map(p => shiftHead(p));
  const lowerBill = [[654, 291], [694, 291], [742, 301], [792, 316], [836, 328], [848, 336], [842, 343], [792, 330], [742, 315], [692, 302], [652, 298]].map(p => shiftHead(p));
  const pouchNom = [[654, 296], [676, 306], [716, 314], [764, 324], [810, 331], [840, 334], [844, 344], [822, 362], [790, 375], [754, 380], [716, 370], [684, 348], [662, 320], [650, 304]];
  const pouch = pouchNom.map(([x, y], i) => {
    const wob = (i >= 6 && i <= 11) ? 2.0 * Math.sin(2 * th - 0.5 + i * 0.4) : 0;
    const p = shiftHead([x, y]); return [p[0], p[1] + wob];
  });
  const eye = pt(644 + hx, 270 + hy);
  const crown = pt(624 + hx, 258 + hy);
  const billTip = pt(856 + hx, 330 + hy);

  // 腿的关节与脚掌细节
  const hipNearS = hipNear, hipFarS = hipFar;
  const legNearJ = legNear.knee, legFarJ = legFar.knee;

  const pose = {
    t, th, crankAngle: th, wheelAngle, phi, flutter,
    anchor: pt(RIG.cx + bobX, RIG.groundY + bobY),
    groundY: RIG.groundY + bobY,
    motion: { bobX, bobY, bodyDy, headDy, headDx, headRot, cradle: Math.sin(2 * th + 0.4) },
    bike: {
      wheelR: RIG.wheelR, rimR: RIG.rimR, tireW: RIG.tireW,
      rearHub, frontHub, bb, wheelAngle, phi,
      crankNear, crankFar, pedalNear, pedalFar,
      seatTop, postTop, headTop, headBottom, stemTop,
      gripNear, gripFar, tubes, forkPts, handlebarPts, saddlePath, chain, bell,
      chainringR: RIG.chainringR, cogR: RIG.cogR,
      standOver: S(486, 560),
    },
    wheels: {
      rear: { hub: rearHub, r: RIG.wheelR, rimR: RIG.rimR, angle: wheelAngle },
      front: { hub: frontHub, r: RIG.wheelR, rimR: RIG.rimR, angle: wheelAngle + 0.22 },
    },
    body: { center: SB(472, 412), rx: 132, ry: 90, rot: -0.16, outline: bodyOutline },
    tail: { outline: tailOutline, base: SB(350, 436) },
    neck: { points: neck, base: neck[0], end: neck[neck.length - 1] },
    head: { center: headCenter, rx: 36, ry: 31, rot: -0.10 + headRot, eye, eyeR: 5.8, pupilR: 2.8, crown, crownRx: 19, crownRy: 9, silhouette, upperBill, lowerBill, pouch, billTip, billBase: pt(655 + hx, 290 + hy) },
    wings: {
      near: {
        shoulder: shoulderNear, elbow: nearWingIK.joint, wrist: gripNear, grip: gripNear,
        outline: wingNearOutline, feathers, flap: flutter,
      },
      far: {
        shoulder: shoulderFar, elbow: farWingIK.joint, wrist: gripFar, grip: gripFar,
        outline: wingFarOutline, feathers: [], flap: flutter * 0.5,
      },
    },
    legs: {
      near: legNear, far: legFar,
      hipNear: hipNearS, hipFar: hipFarS,
    },
    anchors: {
      saddle: SB(438, 502), seatPost: postTop,
      barNear: gripNear, barFar: gripFar, stem: stemTop,
      tail: SB(340, 438), chest: SB(552, 380), neckBase: SB(540, 380),
      crown: pt(625 + hx, 259 + hy), billTip, eye,
      rearAxle: rearHub, frontAxle: frontHub, bb,
      crankTop: S(RIG.bb[0], RIG.bb[1] - RIG.crankLen), crankBottom: S(RIG.bb[0], RIG.bb[1] + RIG.crankLen),
    },
  };
  if (_poseShiftX) shiftPoseInPlace(pose, _poseShiftX, new WeakSet());
  return pose;
}

function buildLeg(hip, ik, isNear, footTarget) {
  const knee = ik.joint, foot = ik.target;
  const dx = foot.x - knee.x, dy = foot.y - knee.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const nx = -uy, ny = ux;
  // 脚掌：从脚踝/小腿末端延伸到踏板上方，三趾向前
  const heel = { x: foot.x - ux * 6 - 4, y: foot.y - 2 };
  const toeMid = { x: foot.x + 30, y: foot.y - 1 };
  const toeTip = { x: foot.x + 38, y: foot.y + 3 };
  const web = [
    [knee.x, knee.y],
    [foot.x - 4, foot.y - 9], [foot.x + 12, foot.y - 8], [toeMid.x, toeMid.y - 4], [toeTip.x, toeTip.y],
    [foot.x + 26, foot.y + 4], [foot.x + 8, foot.y + 5], [foot.x - 10, foot.y + 3], heel,
  ];
  return {
    hip, knee, foot: footTarget, ankle: knee,
    thigh: { a: hip, b: knee, len: Math.hypot(knee.x - hip.x, knee.y - hip.y) },
    shin: { a: knee, b: foot, len, ux, uy, nx, ny },
    web, heel, toe: toeTip, isNear,
  };
}

// ---------------- Path2D 生成器（浏览器） ----------------
export function smoothPath(pts, closed = true, tension = 0.5) {
  const p = new Path2D();
  traceSmooth(p, pts, closed, tension);
  return p;
}
export function tailPath(pose) { return smoothPath(pose.tail.outline, true, 0.55); }
export function bodyPath(pose) { return smoothPath(pose.body.outline, true, 0.55); }
export function headPath(pose) { return smoothPath(pose.head.silhouette, true, 0.5); }
export function wingPath(pose, side = 'near') { return smoothPath(pose.wings[side].outline, true, 0.5); }
/** 单根飞羽的封闭路径（根→上缘控制点→尖→下缘控制点→根）。 */
export function featherPath(f) {
  const p = new Path2D();
  p.moveTo(f.root[0], f.root[1]);
  p.quadraticCurveTo(f.ctrlTop[0], f.ctrlTop[1], f.tip[0], f.tip[1]);
  p.quadraticCurveTo(f.ctrlBottom[0], f.ctrlBottom[1], f.root[0], f.root[1]);
  p.closePath();
  return p;
}
export function featherPaths(pose, side = 'near') { return pose.wings[side].feathers.map(featherPath); }
export function pouchPath(pose) { return smoothPath(pose.head.pouch, true, 0.5); }
export function upperBillPath(pose) {
  const p = new Path2D(); const pts = pose.head.upperBill;
  p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); p.closePath(); return p;
}
export function lowerBillPath(pose) {
  const p = new Path2D(); const pts = pose.head.lowerBill;
  p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); p.closePath(); return p;
}

/** 整只鹈鹕的填充轮廓子路径数组（按非零环绕即可视为并集），用于投影/剪影。 */
export function pelicanSilhouettePaths(pose) {
  const paths = [bodyPath(pose), tailPath(pose), headPath(pose), wingPath(pose, 'near'), ...featherPaths(pose, 'near'), wingPath(pose, 'far')];
  const legPath = (leg) => {
    const p = new Path2D();
    const a = leg.hip, k = leg.knee, f = leg.foot;
    const w1 = 20, w2 = 14, w3 = 11;
    const seg = (A, B, wa, wb) => {
      const dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 1;
      const nx = -dy / l, ny = dx / l;
      p.moveTo(A.x + nx * wa / 2, A.y + ny * wa / 2);
      p.lineTo(B.x + nx * wb / 2, B.y + ny * wb / 2);
      p.lineTo(B.x - nx * wb / 2, B.y - ny * wb / 2);
      p.lineTo(A.x - nx * wa / 2, A.y - ny * wa / 2);
      p.closePath();
    };
    seg(a, k, w1, w2); seg(k, f, w2, w3);
    const pts = leg.web; p.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]); p.closePath();
    return p;
  };
  paths.push(legPath(pose.legs.near), legPath(pose.legs.far));
  return paths;
}

/** 自行车的填充剪影子路径（车轮 + 车架管 + 车把 + 车座），含粗化描边。 */
export function bikeSilhouettePaths(pose) {
  const b = pose.bike, paths = [];
  for (const w of [pose.wheels.rear, pose.wheels.front]) {
    const p = new Path2D();
    p.arc(w.hub.x, w.hub.y, w.r, 0, TAU);
    p.arc(w.hub.x, w.hub.y, w.r - b.tireW * 1.5, 0, TAU, true);
    paths.push(p);
  }
  const tubePath = (a, b2, w) => {
    const dx = b2.x - a.x, dy = b2.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const p = new Path2D();
    p.moveTo(a.x + nx * w / 2, a.y + ny * w / 2); p.lineTo(b2.x + nx * w / 2, b2.y + ny * w / 2);
    p.lineTo(b2.x - nx * w / 2, b2.y - ny * w / 2); p.lineTo(a.x - nx * w / 2, a.y - ny * w / 2); p.closePath();
    return p;
  };
  for (const t of b.tubes) if (t.kind !== 'crankFar' && t.kind !== 'crankNear') paths.push(tubePath(t.a, t.b, t.w * 1.35));
  paths.push(smoothPath(b.saddlePath, true, 0.5));
  for (let i = 0; i < b.handlebarPts.length - 1; i++) paths.push(tubePath({ x: b.handlebarPts[i][0], y: b.handlebarPts[i][1] }, { x: b.handlebarPts[i + 1][0], y: b.handlebarPts[i + 1][1] }, 8));
  return paths;
}

/** 车轮辐条线段（16 根 + 反光片角度）。 */
export function spokeSegments(pose, which = 'rear', count = 16) {
  const w = pose.wheels[which];
  const segs = [];
  for (let i = 0; i < count; i++) {
    const a = w.angle + (i / count) * TAU;
    const a0 = a + 0.14;
    segs.push({ x1: w.hub.x + Math.cos(a0) * 8, y1: w.hub.y + Math.sin(a0) * 8, x2: w.hub.x + Math.cos(a) * (w.rimR - 3), y2: w.hub.y + Math.sin(a) * (w.rimR - 3) });
  }
  return segs;
}

/** 翅膀上的单根飞羽曲线：二次贝塞尔根→控制点→尖。 */
export function featherCurve(f) { return f; }
export default { RIG, computePose, ik2, bodyPath, headPath, wingPath, tailPath, pouchPath, upperBillPath, lowerBillPath, featherPath, featherPaths, pelicanSilhouettePaths, bikeSilhouettePaths, spokeSegments, smoothPath };