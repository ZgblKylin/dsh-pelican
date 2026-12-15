/**
 * 纯函数姿势计算：输入时间 t，输出自行车、传动系统、鹈鹕躯干与双腿 IK 的全部几何点。
 * 同一 t 每次调用都重建全新对象；共享点在同一姿势内复用同一引用。
 */

import {
  TAU, distance, externalTangents, sampleArc, sampleCubic,
} from '../kit/math.js';
import { solveTwoBoneIK } from './ik.js';
import {
  ANKLE_OFFSET_X, ANKLE_OFFSET_Y, BOB_AMPLITUDE, BOB_PHASE, CHAINRING_RADIUS, CHAINRING_TEETH,
  COG_RADIUS, COG_TEETH, CRANK_OFFSET, CRANK_RADIUS, FRONT_HUB_X, GROUND_Y, HERO_X, LEG_BEND,
  PEDAL_THICKNESS, PEDAL_WIDTH, REAR_HUB_X, SCROLL_SPEED, SHANK_LENGTH, SPOKE_COUNT,
  THIGH_LENGTH, WHEEL_OMEGA, WHEEL_OFFSET, WHEEL_RADIUS,
} from './constants.js';

function pt(x, y) {
  return { x, y };
}

function addJitter(p, dx, dy) {
  return { x: p.x + dx, y: p.y + dy };
}

function buildWheel(center, angle, tag) {
  const spokes = [];
  const step = TAU / SPOKE_COUNT;
  for (let i = 0; i < SPOKE_COUNT; i += 1) {
    const spokeAngle = angle + i * step;
    const cross = i % 2 === 0 ? 1 : -1;
    const flangeAngle = spokeAngle + cross * 0.92;
    spokes.push({
      index: i,
      from: { x: center.x + Math.cos(flangeAngle) * 5.6, y: center.y + Math.sin(flangeAngle) * 5.6 },
      to: { x: center.x + Math.cos(spokeAngle) * 101, y: center.y + Math.sin(spokeAngle) * 101 },
      angle: spokeAngle,
    });
  }
  const valveAngle = angle + 0.72;
  const beadAngle = angle + 2.35;
  const valve = pt(center.x + Math.cos(valveAngle) * 103.5, center.y + Math.sin(valveAngle) * 103.5);
  const bead = pt(center.x + Math.cos(beadAngle) * 43, center.y + Math.sin(beadAngle) * 43);
  return {
    tag, center, angle, radius: WHEEL_RADIUS, outerRadius: WHEEL_RADIUS, tireInnerRadius: 109,
    rimRadius: 104, spokeRadius: 101, hubRadius: 11, contact: pt(center.x, GROUND_Y),
    spokes, valve, bead,
  };
}

function buildCrank(angle, bb, tag) {
  const center = { x: bb.x + Math.cos(angle) * CRANK_RADIUS, y: bb.y + Math.sin(angle) * CRANK_RADIUS };
  const halfThickness = PEDAL_THICKNESS / 2;
  const halfWidth = PEDAL_WIDTH / 2;
  const contact = pt(center.x, center.y - halfThickness);
  const pedal = {
    center, contact, top: contact,
    bottom: pt(center.x, center.y + halfThickness),
    left: pt(center.x - halfWidth, center.y),
    right: pt(center.x + halfWidth, center.y),
    width: PEDAL_WIDTH, thickness: PEDAL_THICKNESS, halfWidth, halfThickness, angle: 0,
  };
  return {
    tag, angle, radius: CRANK_RADIUS, center, armStart: bb, armEnd: center, pedal,
    angleFromVertical: angle + Math.PI / 2,
  };
}

function buildChain(ringCenter, ringRadius, cogCenter, cogRadius) {
  const tangents = externalTangents(ringCenter, ringRadius, cogCenter, cogRadius);
  const top = tangents.slice().sort((a, b) => (a.a.y + a.b.y) - (b.a.y + b.b.y))[0];
  const bottom = tangents.find((tangent) => tangent !== top);
  if (!top || !bottom) throw new Error('无法为牙盘与飞轮构建链条公切线');
  let topAngle = top.angle;
  let bottomAngle = bottom.angle;
  while (bottomAngle <= topAngle) bottomAngle += TAU;
  const ringArc = sampleArc(ringCenter, ringRadius, topAngle, bottomAngle, 18);
  const cogArc = sampleArc(cogCenter, cogRadius, bottomAngle, topAngle + TAU, 14);
  const loop = [];
  for (const p of ringArc) loop.push(p);
  loop.push({ x: bottom.b.x, y: bottom.b.y });
  for (let i = 1; i < cogArc.length; i += 1) loop.push({ x: cogArc[i].x, y: cogArc[i].y });
  return {
    top: { a: top.a, b: top.b },
    bottom: { a: bottom.a, b: bottom.b },
    loop, ringArc, cogArc, linkSpacing: 8.4, ringRadius, cogRadius,
  };
}

function buildFoot(ankle, contact) {
  const heel = pt(contact.x - 16, contact.y + 1.4);
  const sole = pt(contact.x + 4, contact.y + 1.8);
  const toe = pt(contact.x + 27, contact.y + 1.2);
  const instep = pt(contact.x + 9, contact.y - 14);
  const web = pt(contact.x + 13, contact.y - 1.5);
  const outline = [
    ankle,
    pt(contact.x - 1, contact.y - 21),
    pt(contact.x + 8, contact.y - 14),
    pt(contact.x + 15, contact.y - 8),
    pt(contact.x + 25, contact.y - 3),
    toe,
    pt(contact.x + 19, contact.y + 2.4),
    sole,
    pt(contact.x - 9, contact.y + 1.6),
    heel,
    pt(contact.x - 19, contact.y - 3),
    pt(contact.x - 18, contact.y - 12),
    pt(contact.x - 15, contact.y - 20),
  ];
  const toes = [
    { base: pt(contact.x - 3, contact.y - 15), mid: pt(contact.x + 6, contact.y - 8), tip: pt(contact.x + 11, contact.y + 1.2) },
    { base: pt(contact.x + 2, contact.y - 14), mid: pt(contact.x + 13, contact.y - 7), tip: pt(contact.x + 20, contact.y + 1.5) },
    { base: pt(contact.x + 6, contact.y - 12), mid: pt(contact.x + 17, contact.y - 5), tip: pt(contact.x + 26, contact.y + 1.4) },
  ];
  return { ankle, contact, heel, sole, toe, instep, web, toes, outline };
}

function buildLeg(tag, hip, pedal, ankleOffsetX, ankleOffsetY) {
  const contact = pedal.contact;
  const ankle = pt(contact.x + ankleOffsetX, contact.y + ankleOffsetY);
  const ik = solveTwoBoneIK(hip, ankle, THIGH_LENGTH, SHANK_LENGTH, LEG_BEND);
  const foot = buildFoot(ankle, contact);
  return {
    side: tag, hip, hock: ik.middle, ankle, contact, toe: foot.toe, heel: foot.heel, sole: foot.sole, foot,
    thighLength: THIGH_LENGTH, shankLength: SHANK_LENGTH,
    thighAngle: ik.upperAngle, shankAngle: ik.lowerAngle,
    ikError: ik.error, stretchError: ik.stretchError, reachable: ik.reachable,
    contactError: distance(foot.contact, pedal.contact),
    bend: LEG_BEND,
    segments: {
      thigh: { from: hip, to: ik.middle, length: THIGH_LENGTH },
      shank: { from: ik.middle, to: ankle, length: SHANK_LENGTH },
    },
  };
}

/**
 * 计算 t 时刻的完整姿势。t 为秒，允许任意实数。
 */
export function computePose(t) {
  if (typeof t !== 'number' || !Number.isFinite(t)) {
    throw new TypeError('computePose(t) 需要有限数值时间');
  }
  const crankAngle = TAU * t + CRANK_OFFSET;
  const wheelAngle = WHEEL_OMEGA * t + WHEEL_OFFSET;
  const bob = BOB_AMPLITUDE * Math.sin(2 * crankAngle + BOB_PHASE);
  const roadOffset = -SCROLL_SPEED * t;

  // ---- 自行车：轮组与车架
  const rearHub = pt(REAR_HUB_X, GROUND_Y - WHEEL_RADIUS);
  const frontHub = pt(FRONT_HUB_X, GROUND_Y - WHEEL_RADIUS);
  const rearWheel = buildWheel(rearHub, wheelAngle, 'rear');
  const frontWheel = buildWheel(frontHub, wheelAngle, 'front');
  const wheels = { rear: rearWheel, front: frontWheel };

  const fb = (x, y) => pt(x, y + bob);
  const bb = fb(470, 748);
  const seatCluster = fb(426, 592);
  const seatPostTop = fb(416, 557);
  const headTop = fb(610, 536);
  const headBottom = fb(634, 598);
  const topTubeFront = fb(615, 552);
  const downTubeFront = fb(630, 589);
  const steerTop = fb(610, 522);
  const stemClamp = fb(642, 512);
  const forkCrown = fb(634, 601);
  const forkControl1 = fb(641, 647);
  const forkControl2 = fb(660, 694);
  const forkPoints = sampleCubic(forkCrown, forkControl1, forkControl2, frontHub, 16);

  const frame = {
    bb, seatCluster, seatPostTop, headTop, headBottom, topTubeFront, downTubeFront, steerTop, stemClamp,
    seatClamp: seatPostTop,
    topTube: { rear: seatCluster, front: topTubeFront },
    downTube: { rear: bb, front: downTubeFront },
    seatTube: { top: seatCluster, bottom: bb },
    headTube: { top: headTop, bottom: headBottom },
    chainStay: { front: bb, rear: rearHub },
    seatStay: { front: seatCluster, rear: rearHub },
    fork: { crown: forkCrown, control1: forkControl1, control2: forkControl2, hub: frontHub, points: forkPoints },
    stem: { base: steerTop, clamp: stemClamp, top: fb(611, 514) },
  };

  const saddle = {
    center: fb(411, 545), nose: fb(502, 547), tail: fb(353, 541), top: fb(423, 537),
    topBack: fb(378, 530), topFront: fb(468, 539), underside: fb(422, 560), clamp: seatPostTop,
    outline: [
      fb(502, 547), fb(478, 540), fb(450, 538), fb(422, 534), fb(390, 529), fb(365, 529), fb(353, 536),
      fb(352, 547), fb(360, 556), fb(380, 561), fb(410, 563), fb(438, 560), fb(464, 555), fb(486, 550),
    ],
    railA: fb(482, 550), railB: fb(392, 558), railMid: fb(440, 563),
  };

  const handlebar = {
    clamp: fb(642, 512),
    points: [fb(642, 512), fb(660, 506), fb(679, 507), fb(690, 515), fb(693, 525)],
    gripStart: fb(685, 514),
    gripEnd: fb(694, 527),
    nearGrip: fb(690, 521),
    farGrip: fb(664, 507),
    bell: fb(655, 500),
    lever: [fb(675, 510), fb(680, 521), fb(686, 532)],
  };
  handlebar.gripNear = handlebar.nearGrip;
  handlebar.gripFar = handlebar.farGrip;

  // ---- 传动：牙盘、飞轮、链条、两侧曲柄与踏板
  const crankNear = buildCrank(crankAngle, bb, 'near');
  const crankFar = buildCrank(crankAngle + Math.PI, bb, 'far');
  const crank = { near: crankNear, far: crankFar };
  const chainring = {
    center: bb, radius: CHAINRING_RADIUS, toothDepth: 4.2, teeth: CHAINRING_TEETH, angle: crankAngle,
  };
  const cog = {
    center: rearHub, radius: COG_RADIUS, toothDepth: 2.4, teeth: COG_TEETH,
    angle: crankAngle * (CHAINRING_RADIUS / COG_RADIUS),
  };
  const chain = buildChain(bb, CHAINRING_RADIUS, rearHub, COG_RADIUS);
  chain.travel = crankAngle * CHAINRING_RADIUS;
  chain.speed = TAU * CHAINRING_RADIUS;

  const bike = {
    wheelbase: FRONT_HUB_X - REAR_HUB_X, wheelRadius: WHEEL_RADIUS, groundY: GROUND_Y,
    rearWheel, frontWheel, rearHub, frontHub, wheels,
    frame, saddle, handlebar, chainring, cog, chain, crank,
    nearCrank: crankNear, farCrank: crankFar,
    contacts: { rear: rearWheel.contact, front: frontWheel.contact },
  };

  // ---- 鹈鹕：躯干坐标先按踩踏摆动轻微旋转，再叠加 bob
  const sway = 0.010 * Math.sin(crankAngle + 0.4);
  const pivot = { x: 448, y: 524 };
  const cosSway = Math.cos(sway);
  const sinSway = Math.sin(sway);
  const bodyPt = (x, y, extraY = 0) => {
    const dx = x - pivot.x;
    const dy = y - pivot.y;
    return {
      x: pivot.x + dx * cosSway - dy * sinSway,
      y: pivot.y + dx * sinSway + dy * cosSway + bob + extraY,
    };
  };
  const gripNear = handlebar.nearGrip;
  const gripFar = handlebar.farGrip;
  const handNear = (x, y) => ({ x: gripNear.x + x - 690, y: gripNear.y + y - 521 });
  const handFar = (x, y) => ({ x: gripFar.x + x - 664, y: gripFar.y + y - 507 });

  // 躯干轮廓（基础坐标，经 bodyPt 变换）
  const torsoOutline = [
    [604, 398], [562, 376], [516, 371], [466, 386], [422, 420], [393, 458],
    [375, 488], [375, 512], [400, 526], [444, 535], [496, 533], [546, 515],
    [585, 484], [611, 448], [615, 417],
  ].map(([x, y]) => bodyPt(x, y));
  const torso = {
    center: bodyPt(496, 456), angle: -0.41 + sway, rx: 122, ry: 76,
    back: bodyPt(516, 371), belly: bodyPt(470, 533), rump: bodyPt(384, 503), chest: bodyPt(606, 405),
    outline: torsoOutline,
  };

  // 尾羽
  const tailSpecs = [
    [396, 492, 356, 478, 322, 478, 17],
    [394, 500, 348, 493, 307, 497, 19],
    [392, 508, 342, 512, 300, 518, 20],
    [394, 516, 344, 528, 310, 540, 19],
    [400, 522, 357, 539, 330, 552, 17],
  ];
  const tailFeathers = tailSpecs.map(([bx, by, cx, cy, tx, ty, width], i) => {
    const phase = 2 * crankAngle - 0.9 + i * 0.62;
    const dx = 1.6 * Math.sin(phase);
    const dy = 1.2 * Math.cos(phase + 0.6);
    return {
      base: bodyPt(bx, by),
      control: addJitter(bodyPt(cx, cy), dx * 0.5, dy * 0.5),
      tip: addJitter(bodyPt(tx, ty), dx, dy),
      width,
    };
  });

  // 颈：三次贝塞尔中心线加变宽度轮廓
  const neckP0 = bodyPt(596, 394);
  const neckP1 = bodyPt(620, 368);
  const neckP2 = bodyPt(600, 334);
  const neckP3 = bodyPt(646, 304);
  const neckSegments = 16;
  const neckCenters = [];
  const neckLeft = [];
  const neckRight = [];
  for (let i = 0; i <= neckSegments; i += 1) {
    const u = i / neckSegments;
    const v = 1 - u;
    const center = {
      x: v * v * v * neckP0.x + 3 * v * v * u * neckP1.x + 3 * v * u * u * neckP2.x + u * u * u * neckP3.x,
      y: v * v * v * neckP0.y + 3 * v * v * u * neckP1.y + 3 * v * u * u * neckP2.y + u * u * u * neckP3.y,
    };
    const tangent = {
      x: 3 * v * v * (neckP1.x - neckP0.x) + 6 * v * u * (neckP2.x - neckP1.x) + 3 * u * u * (neckP3.x - neckP2.x),
      y: 3 * v * v * (neckP1.y - neckP0.y) + 6 * v * u * (neckP2.y - neckP1.y) + 3 * u * u * (neckP3.y - neckP2.y),
    };
    const tangentLength = Math.hypot(tangent.x, tangent.y) || 1;
    const nx = -tangent.y / tangentLength;
    const ny = tangent.x / tangentLength;
    const halfWidth = 21 + 12 * Math.pow(1 - u, 1.6);
    neckCenters.push(center);
    neckLeft.push({ x: center.x + nx * halfWidth, y: center.y + ny * halfWidth });
    neckRight.push({ x: center.x - nx * halfWidth, y: center.y - ny * halfWidth });
  }
  const neck = {
    base: neckCenters[0], head: neckCenters[neckSegments], points: neckCenters,
    left: neckLeft, right: neckRight,
    outline: neckLeft.concat(neckRight.slice().reverse()),
  };

  // 头、双眼与冠羽
  const headCenter = bodyPt(658, 290);
  const head = {
    center: headCenter, rx: 34, ry: 30, angle: -0.07 + sway,
    front: bodyPt(689, 293), top: bodyPt(658, 260), back: bodyPt(625, 290), bottom: bodyPt(654, 320),
  };
  const eyeNearCenter = bodyPt(661, 287);
  const eyeFarCenter = bodyPt(676, 280.5);
  const eyes = {
    near: {
      center: eyeNearCenter, radius: 7.0, irisRadius: 5.4, pupilRadius: 3.2,
      glint: pt(eyeNearCenter.x - 2.4, eyeNearCenter.y - 2.4),
      patch: { x: eyeNearCenter.x, y: eyeNearCenter.y + 0.5, rx: 13.5, ry: 12, angle: sway },
    },
    far: {
      center: eyeFarCenter, radius: 5.0, irisRadius: 3.8, pupilRadius: 2.2,
      glint: pt(eyeFarCenter.x - 1.5, eyeFarCenter.y - 1.5),
    },
  };

  const crestSpecs = [
    [630, 271, 608, 246, 590, 240, 13],
    [635, 278, 604, 259, 578, 258, 15],
    [636, 285, 604, 278, 586, 283, 13],
    [632, 291, 608, 293, 596, 303, 11],
  ];
  const crest = crestSpecs.map(([bx, by, cx, cy, tx, ty, width], i) => {
    const phase = 2 * crankAngle + 0.7 + i * 0.55;
    const dx = 1.4 * Math.sin(phase);
    const dy = 1.1 * Math.cos(phase - 0.4);
    return {
      base: bodyPt(bx, by),
      control: addJitter(bodyPt(cx, cy), dx * 0.4, dy * 0.4),
      tip: addJitter(bodyPt(tx, ty), dx, dy),
      width,
    };
  });

  // 喙与喉囊：囊袋下缘随踩踏轻微摆动
  const tipSag = 0.9 * Math.sin(2 * crankAngle + 0.8);
  const pouchDx = 2.0 * Math.sin(2 * crankAngle - 0.9);
  const pouchDy = 2.2 * Math.sin(2 * crankAngle + 0.3);
  const tipPt = (x, y) => addJitter(bodyPt(x, y), 0, tipSag);
  const upperBeak = {
    outline: [
      bodyPt(682, 275), bodyPt(720, 281), bodyPt(778, 294), addJitter(bodyPt(838, 314), 0, tipSag * 0.55),
      tipPt(862, 327), tipPt(864, 340), tipPt(845, 332), addJitter(bodyPt(778, 315), 0, tipSag * 0.3),
      bodyPt(722, 303), bodyPt(686, 299),
    ],
    ridge: [bodyPt(682, 275), bodyPt(720, 281), bodyPt(778, 294), addJitter(bodyPt(838, 314), 0, tipSag * 0.55), tipPt(862, 327)],
    tip: tipPt(862, 327),
    hookTip: tipPt(864, 340),
  };
  const lowerBeak = {
    outline: [
      bodyPt(684, 303), bodyPt(730, 312), bodyPt(790, 326), tipPt(848, 335), tipPt(848, 342),
      bodyPt(790, 334), bodyPt(730, 321), bodyPt(686, 314),
    ],
    tip: tipPt(848, 338),
  };
  const pouchSpec = [
    [683, 308, 0], [689, 342, 0.3], [699, 374, 0.65], [720, 400, 0.9], [752, 415, 1],
    [788, 407, 0.86], [822, 383, 0.58], [846, 354, 0.25], [853, 337, 0],
    [820, 335, 0], [775, 326, 0], [730, 317, 0], [697, 312, 0],
  ];
  const pouchOutline = pouchSpec.map(([x, y, weight]) => {
    const base = bodyPt(x, y);
    return { x: base.x + pouchDx * weight, y: base.y + pouchDy * weight };
  });
  const pouch = {
    base: pouchOutline[0], tip: pouchOutline[8], bottom: pouchOutline[4], outline: pouchOutline,
    swayX: pouchDx, swayY: pouchDy,
  };
  const beak = {
    upperBase: upperBeak.outline[0], upperTip: upperBeak.tip, hookTip: upperBeak.hookTip,
    lowerBase: lowerBeak.outline[0], lowerTip: lowerBeak.tip,
    pouchBase: pouch.base, pouchTip: pouch.tip, pouchBottom: pouch.bottom,
    nostril: { x: bodyPt(710, 287).x, y: bodyPt(710, 287).y, rx: 8.5, ry: 2.0, angle: 0.19 + sway },
  };

  // 双翼：肩—肘—腕—手，黑色初级飞羽从腕部向后拖曳
  const wingNearCoverts = [
    bodyPt(570, 403), bodyPt(545, 410), bodyPt(521, 431), bodyPt(514, 456), bodyPt(525, 475),
    bodyPt(556, 488), bodyPt(596, 497), handNear(637, 499), handNear(660, 510), gripNear,
    handNear(684, 532), handNear(654, 525), handNear(618, 520), handNear(582, 516),
    bodyPt(543, 506), bodyPt(511, 487), bodyPt(482, 462), bodyPt(474, 437), bodyPt(492, 417), bodyPt(530, 405),
  ];
  const nearPrimarySpecs = [
    [648, 512, 592, 532, 526, 553, 19],
    [630, 512, 570, 526, 490, 544, 20],
    [606, 508, 548, 520, 474, 534, 20],
    [582, 503, 524, 514, 442, 522, 19],
    [556, 496, 496, 500, 414, 502, 17],
  ];
  const nearPrimaries = nearPrimarySpecs.map(([bx, by, cx, cy, tx, ty, width], i) => {
    const phase = 2 * crankAngle + 0.5 + i * 0.45;
    const dx = 1.8 * Math.sin(phase);
    const dy = 1.4 * Math.cos(phase + 0.3);
    const base = i < 2 ? handNear(bx, by) : bodyPt(bx, by);
    const control = i < 2 ? handNear(cx, cy) : bodyPt(cx, cy);
    const tip = i < 2 ? handNear(tx, ty) : bodyPt(tx, ty);
    return { base, control: addJitter(control, dx * 0.4, dy * 0.4), tip: addJitter(tip, dx, dy), width };
  });
  const wingNear = {
    shoulder: wingNearCoverts[0], elbow: wingNearCoverts[3], wrist: wingNearCoverts[7],
    hand: gripNear, grip: gripNear,
    covertsOutline: wingNearCoverts, primaries: nearPrimaries,
  };

  const wingFarCoverts = [
    bodyPt(584, 394), bodyPt(560, 399), bodyPt(540, 417), bodyPt(535, 442), bodyPt(548, 459),
    bodyPt(580, 475), handFar(620, 487), handFar(644, 495), gripFar, handFar(666, 512),
    handFar(640, 510), handFar(608, 505), bodyPt(570, 495), bodyPt(536, 477), bodyPt(508, 455),
    bodyPt(506, 431), bodyPt(524, 409), bodyPt(552, 397),
  ];
  const farPrimarySpecs = [
    [630, 497, 584, 534, 536, 560, 17],
    [614, 498, 556, 520, 494, 545, 17],
    [592, 492, 540, 507, 472, 520, 16],
    [566, 484, 510, 492, 440, 496, 15],
  ];
  const farPrimaries = farPrimarySpecs.map(([bx, by, cx, cy, tx, ty, width], i) => {
    const phase = 2 * crankAngle + 1.1 + i * 0.45;
    const dx = 1.6 * Math.sin(phase);
    const dy = 1.3 * Math.cos(phase + 0.3);
    const base = i < 2 ? handFar(bx, by) : bodyPt(bx, by);
    const control = i < 2 ? handFar(cx, cy) : bodyPt(cx, cy);
    const tip = i < 2 ? handFar(tx, ty) : bodyPt(tx, ty);
    return { base, control: addJitter(control, dx * 0.4, dy * 0.4), tip: addJitter(tip, dx, dy), width };
  });
  const wingFar = {
    shoulder: wingFarCoverts[0], elbow: wingFarCoverts[3], wrist: wingFarCoverts[6],
    hand: gripFar, grip: gripFar,
    covertsOutline: wingFarCoverts, primaries: farPrimaries,
  };
  const wings = { near: wingNear, far: wingFar };

  // 双腿：髋→飞节→踝→蹼足，把踏板接触点作为脚掌落点
  const hipNear = fb(444, 526);
  const hipFar = fb(460, 524);
  const legNear = buildLeg('near', hipNear, crankNear.pedal, ANKLE_OFFSET_X, ANKLE_OFFSET_Y);
  const legFar = buildLeg('far', hipFar, crankFar.pedal, ANKLE_OFFSET_X, ANKLE_OFFSET_Y);
  const legs = { near: legNear, far: legFar };

  const pelican = {
    pelvis: fb(448, 524),
    hipNear: legNear.hip, hockNear: legNear.hock, ankleNear: legNear.ankle, footNear: legNear.foot,
    hipFar: legFar.hip, hockFar: legFar.hock, ankleFar: legFar.ankle, footFar: legFar.foot,
    shoulderNear: wingNear.shoulder, shoulderFar: wingFar.shoulder,
    legs, feet: { near: legNear.foot, far: legFar.foot },
    torso, neck, head, eyes, eye: eyes.near, crest, tailFeathers,
    beak, upperBeak, lowerBeak, pouch, wings,
    sway,
  };

  return {
    t, crankAngle, wheelAngle, bob, groundY: GROUND_Y, roadOffset, scrollX: roadOffset,
    anchor: pt(HERO_X, GROUND_Y),
    bike, crank, pelican,
    wheels,
  };
}
