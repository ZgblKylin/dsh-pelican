/**
 * 汉画像石拓片 · 中景车马出行队列（减地平雕白线重绘）
 * 轺车、马匹、骑吏、执戟导从与旌旗，全部由确定性的参数化轮廓生成。
 */

import { TAU, hash2, lerp, quadraticPoint, sampleCatmullRom, tracePolyline } from '../kit/index.js';
import { HAN, carve, carveShape, dot, hanLeaf } from './han-rubbing.js';

const FONT_HAN = '"LiSu", "STLiti", "FangSong", "STFangsong", "SimSun", serif';

function pathOf(ctx, pts, closed = false) {
  ctx.beginPath();
  tracePolyline(ctx, pts, closed);
}

/** 双线空心笔画：外白内黑，像阴刻出的车辕、肢体与旗杆。 */
function tubeStroke(ctx, pts, o = {}) {
  const { color = HAN.paper, fill = HAN.ink1, width = 4.6, inner = 2.0, alpha = 1, closed = false, cap = 'round' } = o;
  if (!pts || pts.length < 2) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.lineCap = cap; ctx.lineJoin = 'round';
  pathOf(ctx, pts, closed); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  if (inner > 0) { pathOf(ctx, pts, closed); ctx.strokeStyle = fill; ctx.lineWidth = inner; ctx.stroke(); }
  ctx.restore();
}

function ring(ctx, x, y, r, color = HAN.paper, width = 2.2, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.restore();
}

function disc(ctx, x, y, r, color = HAN.paper, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}

function ellipseStroke(ctx, x, y, rx, ry, rot, color, width, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.stroke(); ctx.restore();
}

/** 马：侧身扬蹄，可回头张望。局部坐标：蹄底 y=0，面向 +x。 */
export function drawHorseLocal(ctx, o = {}) {
  const {
    seed = 11, gait = 0, lookBack = false, color = HAN.paper, fill = HAN.ink1,
    alpha = 1, lw = 3.3, t = 0, saddle = false, farColor = HAN.paper2,
  } = o;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const sw = (k) => Math.sin(gait + k * Math.PI * 0.5);
  const lift = (k) => Math.max(0, Math.sin(gait + k * Math.PI * 0.5 + 0.75));
  const s2 = seed * 7 + 3;

  const legs = [
    { pts: [[40, -94], [64, -60], [76, -26], [82, -2]], k: 2, far: true },
    { pts: [[-44, -96], [-64, -62], [-80, -28], [-88, -2]], k: 3, far: true },
    { pts: [[56, -96], [82, -64], [96, -26], [104, -2]], k: 0, far: false },
    { pts: [[-50, -100], [-82, -70], [-104, -34], [-116, -2]], k: 1, far: false },
  ];

  // 尾：甩动的羽状尾
  const tailSway = sw(1) * 5;
  hanLeaf(ctx, {
    base: { x: -74, y: -118 }, control: { x: -112 + tailSway * 0.4, y: -120 }, tip: { x: -148 - tailSway, y: -66 - sw(1) * 8 }, width: 22,
  }, { fill, color, lineWidth: lw * 0.82, barbs: 4, alpha: 0.96, seed: s2 + 1, segments: 10 });
  carve(ctx, [{ x: -78, y: -112 }, { x: -108, y: -96 }, { x: -132, y: -78 }], { width: 1.5, color, alpha: 0.7, jitter: 0.4, seed: s2 + 2 });

  // 四条腿（远腿先画）
  for (const leg of legs) {
    const k = leg.k;
    const swing = sw(k); const lf = lift(k);
    const pts = leg.pts.map((p, i) => ({
      x: p[0] + (i > 0 ? swing * (i === 1 ? 5 : i === 2 ? 10 : 14) : 0),
      y: p[1] - (i >= 2 ? lf * (i === 2 ? 5 : 9) : 0),
    }));
    const far = leg.far;
    tubeStroke(ctx, pts, {
      color: far ? farColor : color, fill, width: far ? lw + 1.5 : lw + 2.0, inner: far ? lw - 1.9 : lw - 1.4, alpha: far ? 0.86 : 1,
    });
    for (const j of [1, 2]) ring(ctx, pts[j].x, pts[j].y, far ? 3.3 : 4.1, far ? farColor : color, 1.7, far ? 0.84 : 1);
    const hoof = pts[3];
    carveShape(ctx, [
      { x: hoof.x - 7, y: hoof.y + 1.5 }, { x: hoof.x + 9, y: hoof.y + 1.5 }, { x: hoof.x + 10, y: hoof.y - 7 }, { x: hoof.x - 5, y: hoof.y - 8 },
    ], { fill: far ? farColor : color, color: far ? farColor : color, width: 1.4, smooth: false, jitter: 0.3, seed: s2 + 20, alpha: far ? 0.86 : 0.95 });
  }

  // 躯干
  const body = [
    [60, -112], [67, -94], [56, -76], [32, -62], [2, -56], [-32, -58], [-60, -68], [-77, -88],
    [-77, -110], [-58, -127], [-28, -135], [6, -134], [36, -128], [54, -122],
  ].map(([x, y]) => ({ x, y }));
  carveShape(ctx, body, { fill, color, width: lw + 0.3, seed: s2 + 30, jitter: 0.5 });
  // 肩胸与腹部肌肉刻线
  carve(ctx, [{ x: 44, y: -112 }, { x: 52, y: -96 }, { x: 40, y: -80 }], { width: 1.5, color, alpha: 0.7, jitter: 0.4, seed: s2 + 31 });
  carve(ctx, [{ x: -40, y: -124 }, { x: -48, y: -104 }, { x: -40, y: -84 }], { width: 1.5, color, alpha: 0.66, jitter: 0.4, seed: s2 + 32 });
  carve(ctx, [{ x: 22, y: -64 }, { x: 34, y: -70 }], { width: 1.3, color, alpha: 0.5, jitter: 0.3, seed: s2 + 33 });

  // 鞯（鞍垫）纹样
  if (saddle) {
    carveShape(ctx, [
      { x: -30, y: -133 }, { x: 20, y: -134 }, { x: 30, y: -108 }, { x: 14, y: -94 }, { x: -30, y: -96 }, { x: -42, y: -110 },
    ], { fill, color, width: 2.6, seed: s2 + 40, jitter: 0.4 });
    carve(ctx, [{ x: -22, y: -126 }, { x: 14, y: -126 }, { x: 20, y: -110 }, { x: 8, y: -102 }, { x: -22, y: -103 }, { x: -30, y: -113 }], { closed: true, width: 1.3, color, alpha: 0.6, jitter: 0.3, seed: s2 + 41 });
    carve(ctx, [{ x: -8, y: -122 }, { x: 2, y: -108 }], { width: 1.3, color, alpha: 0.55, seed: s2 + 42 });
    carve(ctx, [{ x: 6, y: -122 }, { x: -4, y: -108 }], { width: 1.3, color, alpha: 0.55, seed: s2 + 43 });
  }

  // 颈
  const neck = [
    [26, -116], [37, -144], [58, -176], [84, -192], [103, -182], [98, -158], [76, -136], [60, -112],
  ].map(([x, y]) => ({ x, y }));
  carveShape(ctx, neck, { fill, color, width: lw + 0.1, seed: s2 + 50, jitter: 0.45 });
  // 鬃毛：锯齿短笔
  for (let i = 0; i < 8; i += 1) {
    const k = i / 7;
    const bx = lerp(40, 88, k); const by = lerp(-140, -190, k);
    carve(ctx, [{ x: bx, y: by }, { x: bx - 11 - i * 0.7, y: by - 4 + i * 0.4 }], { width: 2.3, color, alpha: 0.88, jitter: 0.5, seed: s2 + 60 + i });
  }
  // 颈上三道翎纹
  carve(ctx, [{ x: 44, y: -136 }, { x: 62, y: -158 }, { x: 86, y: -178 }], { width: 1.3, color, alpha: 0.55, jitter: 0.3, seed: s2 + 58 });

  // 头（可回头：绕颈根镜像）
  ctx.save();
  if (lookBack) { ctx.translate(88 * 2, 0); ctx.scale(-1, 1); }
  const head = [
    [80, -190], [96, -196], [120, -180], [139, -166], [143, -153], [132, -145], [112, -155], [94, -164], [76, -178],
  ].map(([x, y]) => ({ x, y }));
  carveShape(ctx, head, { fill, color, width: lw, seed: s2 + 70, jitter: 0.4 });
  carveShape(ctx, [{ x: 88, y: -192 }, { x: 86, y: -212 }, { x: 100, y: -197 }], { fill, color, width: 2.2, smooth: false, jitter: 0.3, seed: s2 + 71 });
  disc(ctx, 106, -180, 3.7, color); disc(ctx, 106.8, -180, 1.7, fill);
  carve(ctx, [{ x: 110, y: -186 }, { x: 116, y: -189 }], { width: 1.4, color, alpha: 0.8, seed: s2 + 72 });
  carve(ctx, [{ x: 135, y: -158 }, { x: 139, y: -154 }, { x: 136, y: -150 }], { width: 1.4, color, alpha: 0.85, seed: s2 + 73 });
  carve(ctx, [{ x: 121, y: -170 }, { x: 133, y: -160 }], { width: 1.2, color, alpha: 0.6, seed: s2 + 74 });
  ctx.restore();

  // 辔络
  carve(ctx, [{ x: 96, y: -186 }, { x: 92, y: -160 }, { x: 68, y: -130 }, { x: 58, y: -118 }], { width: 1.6, color: HAN.paper2, alpha: 0.8, smooth: true, perSegment: 5, seed: s2 + 80 });
  ring(ctx, 128, -154, 2.6, HAN.paper2, 1.3, 0.9);
  carve(ctx, [{ x: 50, y: -120 }, { x: 62, y: -78 }], { width: 1.5, color: HAN.paper2, alpha: 0.7, seed: s2 + 81 });
  ctx.restore();
}

function drawRider(ctx, o = {}) {
  const { lookBack = false, banner = null, halberd = false, t = 0, seed = 5, color = HAN.paper, fill = HAN.ink1, alpha = 1 } = o;
  ctx.save(); ctx.globalAlpha *= alpha;
  // 旌旗杆或戟杆
  if (banner || halberd) {
    tubeStroke(ctx, [{ x: 34, y: -122 }, { x: 34, y: banner ? -322 : -306 }], { color, fill, width: 4.4, inner: 1.8 });
  }
  if (halberd) {
    // 戟：直刺 + 月牙枝
    carveShape(ctx, [{ x: 34, y: -322 }, { x: 39, y: -300 }, { x: 34, y: -292 }, { x: 29, y: -300 }], { fill: color, color, width: 1.4, smooth: false, seed: seed + 2 });
    carve(ctx, [{ x: 34, y: -294 }, { x: 58, y: -294 }, { x: 62, y: -288 }, { x: 58, y: -284 }, { x: 34, y: -284 }], { width: 2.4, color, alpha: 0.95, jitter: 0.3, seed: seed + 3 });
    carve(ctx, [{ x: 31, y: -276 }, { x: 15, y: -270 }, { x: 11, y: -260 }, { x: 17, y: -250 }, { x: 31, y: -244 }], { width: 2.6, color, alpha: 0.95, smooth: true, perSegment: 5, seed: seed + 4 });
    carve(ctx, [{ x: 31, y: -270 }, { x: 22, y: -260 }, { x: 31, y: -250 }], { width: 1.3, color, alpha: 0.7, seed: seed + 5 });
  }
  if (banner) {
    const wave = Math.sin(t * 3.7 + seed) * 5;
    const wave2 = Math.sin(t * 3.7 + seed + 1.1) * 4;
    const flag = [
      { x: 34, y: -314 }, { x: -8, y: -308 + wave2 * 0.4 }, { x: -48, y: -302 + wave }, { x: -36, y: -286 + wave * 0.8 },
      { x: -50, y: -270 + wave } , { x: -8, y: -274 + wave2 * 0.4 }, { x: 34, y: -278 },
    ];
    carveShape(ctx, flag, { fill, color, width: 2.8, seed: seed + 6, jitter: 0.5, smooth: false });
    ctx.save();
    ctx.fillStyle = color; ctx.font = '700 30px ' + FONT_HAN; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('汉', -7, -292 + wave * 0.6);
    ctx.restore();
    // 飘带尾
    carve(ctx, [{ x: -42, y: -296 + wave }, { x: -62, y: -288 + wave * 1.3 }, { x: -76, y: -274 + wave * 0.7 }], { width: 2.0, color, alpha: 0.85, smooth: true, seed: seed + 7 });
    carve(ctx, [{ x: -42, y: -284 + wave }, { x: -60, y: -270 + wave * 1.2 }, { x: -68, y: -256 + wave * 0.6 }], { width: 1.8, color, alpha: 0.7, smooth: true, seed: seed + 8 });
  }
  // 持物的手臂（竖持旗杆）
  if (banner || halberd) {
    tubeStroke(ctx, [{ x: 8, y: -172 }, { x: 20, y: -166 }, { x: 32, y: -148 }], { color, fill, width: 4.4, inner: 1.8 });
    disc(ctx, 33, -148, 3.2, color, 0.95);
  }
  // 袍服
  carveShape(ctx, [[-30, -136], [-25, -164], [-12, -179], [4, -182], [18, -172], [26, -148], [30, -134]].map(([x, y]) => ({ x, y })), { fill, color, width: 3.1, seed: seed + 10, jitter: 0.45 });
  carve(ctx, [{ x: -17, y: -166 }, { x: 0, y: -160 }, { x: 16, y: -168 }], { width: 1.4, color, alpha: 0.65, smooth: true, seed: seed + 11 });
  carve(ctx, [{ x: -16, y: -148 }, { x: 2, y: -142 }, { x: 20, y: -148 }], { width: 1.3, color, alpha: 0.55, smooth: true, seed: seed + 12 });
  // 执缰的手臂
  tubeStroke(ctx, [{ x: 10, y: -172 }, { x: 28, y: -162 }, { x: 48, y: -162 }], { color, fill, width: 4.4, inner: 1.8 });
  disc(ctx, 49, -162, 3.2, color, 0.95);
  carve(ctx, [{ x: 49, y: -160 }, { x: 90, y: -144 }, { x: 128, y: -154 }], { width: 1.6, color: HAN.paper2, alpha: 0.8, smooth: true, perSegment: 6, seed: seed + 13 });
  // 头与帻
  disc(ctx, 4, -198, 12.6, fill);
  ring(ctx, 4, -198, 12.8, color, 3.0);
  carveShape(ctx, [[-10, -206], [-6, -219], [12, -223], [21, -211], [17, -205], [4, -210]].map(([x, y]) => ({ x, y })), { fill, color, width: 2.6, seed: seed + 14, jitter: 0.3 });
  carve(ctx, [{ x: 14, y: -213 }, { x: 30, y: -206 }], { width: 2.0, color, alpha: 0.9, seed: seed + 15 });
  if (lookBack) {
    disc(ctx, -1, -199, 2.4, color); disc(ctx, -1.5, -199, 1.0, fill);
    disc(ctx, -7, -190, 2.7, color); disc(ctx, -7, -190, 1.7, fill);
    carve(ctx, [{ x: -7, y: -206 }, { x: 1, y: -207 }], { width: 1.5, color, alpha: 0.85, seed: seed + 16 });
    // 惊愕的汗滴与叹号
    carveShape(ctx, [{ x: 16, y: -228 }, { x: 20, y: -236 }, { x: 23, y: -228 }, { x: 19.5, y: -224 }], { fill: HAN.paper, color: HAN.paper, width: 1.4, seed: seed + 17, jitter: 0.2 });
    carve(ctx, [{ x: 36, y: -230 }, { x: 36, y: -214 }], { width: 3.0, color, alpha: 0.95, seed: seed + 18 });
    disc(ctx, 36, -206, 2.2, color, 0.95);
  } else {
    disc(ctx, 10, -199, 2.2, color); disc(ctx, 10.5, -199, 0.95, fill);
    carve(ctx, [{ x: 6, y: -206 }, { x: 13, y: -207 }], { width: 1.4, color, alpha: 0.8, seed: seed + 19 });
  }
  // 袍角飘动
  const flap = Math.sin(t * 4 + seed) * 3;
  carveShape(ctx, [{ x: -28, y: -140 }, { x: -44, y: -128 + flap }, { x: -36, y: -116 + flap * 0.7 }, { x: -16, y: -126 }], { fill, color, width: 2.4, seed: seed + 20, jitter: 0.5 });
  ctx.restore();
}

/** 骑吏：马 + 骑者（旌旗或执戟）。 */
export function drawMountedRider(ctx, x, groundY, s, o = {}) {
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(s, s);
  drawHorseLocal(ctx, {
    seed: o.seed || 11, gait: o.gait || 0, lookBack: Boolean(o.horseLookBack), t: o.t || 0,
    color: o.color || HAN.paper, fill: o.fill || HAN.ink1, alpha: o.alpha ?? 0.95, lw: o.lw || 3.2, saddle: true,
  });
  drawRider(ctx, {
    lookBack: Boolean(o.lookBack), banner: o.banner || null, halberd: Boolean(o.halberd), t: o.t || 0,
    seed: (o.seed || 11) + 100, color: o.color || HAN.paper, fill: o.fill || HAN.ink1, alpha: o.alpha ?? 0.95,
  });
  ctx.restore();
}

/** 轺车：单辕马、双轮车厢、伞盖与御者。原点取车轮接地点。 */
export function drawChariot(ctx, x, groundY, s, o = {}) {
  const {
    seed = 21, t = 0, gait = 0, lookBack = false, horseLookBack = false, horseScale = 1, roll = 0,
    color = HAN.paper, fill = HAN.ink1, alpha = 0.96, banner = null, driverLook = true,
  } = o;
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(s, s);
  ctx.globalAlpha *= alpha;
  const s2 = seed * 13 + 1;

  // 马（在车辕前方）
  ctx.save();
  ctx.translate(150, 0); ctx.scale(horseScale, horseScale);
  drawHorseLocal(ctx, { seed: seed + 2, gait, lookBack: horseLookBack, t, color, fill, alpha: 1, lw: 3.3, saddle: true });
  ctx.restore();

  // 车辕：从箱前伸至马颈
  const shaft = [{ x: 62, y: -94 }, { x: 102, y: -99 }, { x: 148, y: -105 }, { x: 196, y: -116 }, { x: 222, y: -131 }];
  tubeStroke(ctx, shaft, { color, fill, width: 5.2, inner: 2.2 });
  carve(ctx, [{ x: 196, y: -116 }, { x: 204, y: -132 }, { x: 216, y: -138 }], { width: 2.4, color, alpha: 0.9, seed: s2 + 2 });
  carve(ctx, [{ x: 148, y: -105 }, { x: 146, y: -118 }], { width: 2.0, color, alpha: 0.85, seed: s2 + 3 });

  // 车厢
  carveShape(ctx, [{ x: -44, y: -94 }, { x: 68, y: -94 }, { x: 62, y: -130 }, { x: -40, y: -130 }], { fill, color, width: 3.4, seed: s2 + 10, jitter: 0.5 });
  carve(ctx, [{ x: -40, y: -112 }, { x: 65, y: -112 }], { width: 1.7, color, alpha: 0.72, seed: s2 + 11 });
  for (let i = 0; i < 6; i += 1) {
    const bx = -32 + i * 17;
    carve(ctx, [{ x: bx, y: -120 }, { x: bx + 8, y: -120 }, { x: bx + 8, y: -102 }], { width: 1.5, color, alpha: 0.55, jitter: 0.3, seed: s2 + 20 + i });
  }
  carve(ctx, [{ x: 62, y: -130 }, { x: 70, y: -142 }, { x: 78, y: -140 }], { width: 2.4, color, alpha: 0.9, seed: s2 + 13 });

  // 车轮（近侧大轮，覆盖车厢下缘）
  const wy = -58;
  ring(ctx, 0, wy, 58, color, 5.0);
  ring(ctx, 0, wy, 51, HAN.paper2, 1.6, 0.85);
  for (let i = 0; i < 14; i += 1) {
    const a = roll + (i / 14) * TAU;
    carve(ctx, [{ x: Math.cos(a) * 7, y: wy + Math.sin(a) * 7 }, { x: Math.cos(a) * 50, y: wy + Math.sin(a) * 50 }], { width: 1.8, color: HAN.paper2, alpha: 0.9, jitter: 0.35, seed: s2 + 30 + i });
  }
  disc(ctx, 0, wy, 8.5, fill); ring(ctx, 0, wy, 8.5, color, 2.6); disc(ctx, 0, wy, 2.8, color);
  for (let i = 0; i < 12; i += 1) {
    const a = roll + (i / 12) * TAU;
    carve(ctx, [{ x: Math.cos(a) * 58.6, y: wy + Math.sin(a) * 58.6 }, { x: Math.cos(a) * 61.5, y: wy + Math.sin(a) * 61.5 }], { width: 1.8, color, alpha: 0.8, seed: s2 + 50 + i, jitter: 0.2 });
  }

  // 伞盖
  tubeStroke(ctx, [{ x: 8, y: -130 }, { x: 8, y: -224 }], { color, fill, width: 4.8, inner: 2.0 });
  const canopy = [
    { x: -78, y: -204 }, { x: -58, y: -220 }, { x: -20, y: -232 }, { x: 10, y: -236 },
    { x: 44, y: -231 }, { x: 74, y: -219 }, { x: 96, y: -202 }, { x: 88, y: -196 },
    { x: 52, y: -204 }, { x: 8, y: -207 }, { x: -38, y: -203 }, { x: -72, y: -198 },
  ];
  carveShape(ctx, canopy, { fill, color, width: 3.8, seed: s2 + 60, jitter: 0.55 });
  for (const [ex, ey] of [[-66, -201], [-36, -204], [8, -208], [50, -204], [82, -199]]) {
    carve(ctx, [{ x: 8, y: -230 }, { x: ex, y: ey }], { width: 1.6, color: HAN.paper2, alpha: 0.8, seed: s2 + 61 + ex });
  }
  carve(ctx, [{ x: 8, y: -236 }, { x: 8, y: -248 }], { width: 2.6, color, alpha: 0.95, seed: s2 + 66 });
  disc(ctx, 8, -251, 4.6, fill); ring(ctx, 8, -251, 4.6, color, 2.2);
  // 盖角流苏（随风摆）
  const sway = Math.sin(t * 3.3 + seed) * 4;
  for (const side of [-1, 1]) {
    const bx = 8 + side * 86; const by = -200;
    carve(ctx, [{ x: bx, y: by }, { x: bx + side * 4 + sway * 0.5, y: by + 15 }, { x: bx + side * 2 + sway, y: by + 30 }], { width: 2.1, color, alpha: 0.9, smooth: true, seed: s2 + 70 + side });
    carve(ctx, [{ x: bx - side * 4, y: by + 2 }, { x: bx - side * 2 + sway * 0.4, y: by + 14 }, { x: bx - side * 1 + sway * 0.7, y: by + 24 }], { width: 1.7, color, alpha: 0.75, smooth: true, seed: s2 + 74 + side });
  }

  // 御者（坐姿）
  ctx.save();
  carveShape(ctx, [[2, -128], [4, -160], [18, -175], [34, -169], [42, -140], [36, -128]].map(([px, py]) => ({ x: px, y: py })), { fill, color, width: 3.2, seed: s2 + 80, jitter: 0.45 });
  carve(ctx, [{ x: 8, y: -156 }, { x: 24, y: -150 }, { x: 38, y: -156 }], { width: 1.4, color, alpha: 0.65, smooth: true, seed: s2 + 81 });
  disc(ctx, 24, -189, 12.7, fill); ring(ctx, 24, -189, 12.8, color, 3.0);
  carveShape(ctx, [[12, -198], [14, -212], [32, -216], [42, -204], [35, -196], [24, -201]].map(([px, py]) => ({ x: px, y: py })), { fill, color, width: 2.6, seed: s2 + 82, jitter: 0.3 });
  carve(ctx, [{ x: 32, y: -206 }, { x: 48, y: -198 }], { width: 2.0, color, alpha: 0.9, seed: s2 + 83 });
  // 执缰双臂
  tubeStroke(ctx, [{ x: 24, y: -172 }, { x: 42, y: -162 }, { x: 58, y: -158 }], { color, fill, width: 4.4, inner: 1.8 });
  disc(ctx, 59, -158, 3.2, color, 0.95);
  carve(ctx, [{ x: 59, y: -157 }, { x: 110, y: -138 }, { x: 150 + 128 * horseScale, y: -156 + 2 }], { width: 1.7, color: HAN.paper2, alpha: 0.8, smooth: true, perSegment: 6, seed: s2 + 84 });
  if (lookBack && driverLook) {
    disc(ctx, 18, -190, 2.4, color); disc(ctx, 17.5, -190, 1.0, fill);
    disc(ctx, 11, -181, 3.0, color); disc(ctx, 11, -181, 1.9, fill);
    carve(ctx, [{ x: 11, y: -198 }, { x: 20, y: -199 }], { width: 1.6, color, alpha: 0.85, seed: s2 + 85 });
    carveShape(ctx, [{ x: 34, y: -224 }, { x: 38, y: -233 }, { x: 42, y: -224 }, { x: 38, y: -219 }], { fill: HAN.paper, color: HAN.paper, width: 1.4, seed: s2 + 86, jitter: 0.2 });
    carve(ctx, [{ x: 54, y: -222 }, { x: 54, y: -206 }], { width: 3.0, color, alpha: 0.95, seed: s2 + 87 });
    disc(ctx, 54, -198, 2.2, color, 0.95);
  } else {
    disc(ctx, 30, -190, 2.2, color); disc(ctx, 30.5, -190, 0.95, fill);
    carve(ctx, [{ x: 26, y: -197 }, { x: 34, y: -198 }], { width: 1.4, color, alpha: 0.8, seed: s2 + 88 });
  }
  ctx.restore();

  // 车后斜插的旌节
  if (banner) {
    const wave = Math.sin(t * 3.6 + seed) * 4;
    tubeStroke(ctx, [{ x: -34, y: -116 }, { x: -42, y: -304 }], { color, fill, width: 4.2, inner: 1.8 });
    const flag = [
      { x: -42, y: -300 }, { x: -74, y: -294 + wave * 0.4 }, { x: -104, y: -288 + wave }, { x: -94, y: -272 + wave * 0.8 },
      { x: -104, y: -256 + wave }, { x: -74, y: -260 + wave * 0.4 }, { x: -42, y: -266 },
    ];
    carveShape(ctx, flag, { fill, color, width: 2.6, seed: s2 + 90, jitter: 0.5, smooth: false });
    ctx.save(); ctx.fillStyle = color; ctx.font = '700 27px ' + FONT_HAN; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('车', -70, -280 + wave * 0.6); ctx.restore();
    carve(ctx, [{ x: -100, y: -282 + wave }, { x: -116, y: -272 + wave * 1.2 }, { x: -124, y: -258 + wave * 0.6 }], { width: 1.9, color, alpha: 0.82, smooth: true, seed: s2 + 91 });
  }
  ctx.restore();
}

/** 步行执旗导从：长袍侧身、双手擎旗，回望鹈鹕。局部原点在足底。 */
export function drawStandardBearer(ctx, x, groundY, s, o = {}) {
  const { t = 0, seed = 31, color = HAN.paper, fill = HAN.ink1, alpha = 0.95, lookBack = true, text = '汉' } = o;
  ctx.save();
  ctx.translate(x, groundY); ctx.scale(s, s); ctx.globalAlpha *= alpha;
  const k = seed + 300;
  const step = Math.sin(t * 4.2 + seed) * 3;
  // 旗杆
  tubeStroke(ctx, [{ x: 14, y: -130 }, { x: 14, y: -392 }], { color, fill, width: 4.6, inner: 1.9 });
  // 旗
  const wave = Math.sin(t * 3.8 + seed) * 6; const wave2 = Math.sin(t * 3.8 + seed + 1.2) * 4;
  carveShape(ctx, [
    { x: 14, y: -384 }, { x: -22, y: -378 + wave2 * 0.4 }, { x: -66, y: -372 + wave }, { x: -54, y: -352 + wave * 0.8 },
    { x: -68, y: -332 + wave }, { x: -24, y: -338 + wave2 * 0.4 }, { x: 14, y: -346 },
  ], { fill, color, width: 2.8, seed: k + 1, jitter: 0.5, smooth: false });
  ctx.save(); ctx.fillStyle = color; ctx.font = '700 27px ' + FONT_HAN; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, -24, -356 + wave * 0.6); ctx.restore();
  carve(ctx, [{ x: -62, y: -364 + wave }, { x: -82, y: -352 + wave * 1.2 }, { x: -92, y: -336 + wave * 0.6 }], { width: 2.0, color, alpha: 0.82, smooth: true, seed: k + 2 });
  carve(ctx, [{ x: -14, y: -388 }, { x: -16, y: -398 }, { x: 20, y: -400 }], { width: 2.0, color, alpha: 0.9, seed: k + 3 });
  // 袍服（曳地长袍）
  carveShape(ctx, [[-16, -132], [-12, -184], [0, -202], [18, -206], [34, -190], [38, -146], [40, -136], [46, -8], [24, -2 - step * 0.4], [-20, -6]].map(([px, py]) => ({ x: px + (py === -6 ? step : 0), y: py })), { fill, color, width: 3.2, seed: k + 10, jitter: 0.5 });
  carve(ctx, [{ x: -6, y: -168 }, { x: 16, y: -158 }, { x: 34, y: -166 }], { width: 1.5, color, alpha: 0.65, smooth: true, seed: k + 11 });
  carve(ctx, [{ x: 0, y: -120 }, { x: 18, y: -108 }, { x: 34, y: -118 }], { width: 1.4, color, alpha: 0.6, smooth: true, seed: k + 12 });
  carve(ctx, [{ x: 12, y: -92 }, { x: 14, y: -40 }, { x: 10, y: -14 }], { width: 1.4, color, alpha: 0.55, smooth: true, seed: k + 13 });
  carve(ctx, [{ x: 26, y: -88 }, { x: 28, y: -42 }, { x: 30, y: -16 }], { width: 1.3, color, alpha: 0.5, smooth: true, seed: k + 14 });
  // 双足
  carveShape(ctx, [{ x: -6, y: -8 }, { x: -2, y: 0 }, { x: 26, y: 0 }, { x: 20, y: -8 }], { fill: color, color, width: 1.5, smooth: false, seed: k + 15, jitter: 0.3 });
  // 手臂握杆
  tubeStroke(ctx, [{ x: 20, y: -184 }, { x: 36, y: -166 }, { x: 18, y: -146 }], { color, fill, width: 4.6, inner: 1.9 });
  disc(ctx, 17, -146, 3.4, color, 0.95);
  // 头与帻
  disc(ctx, 12, -222, 13.2, fill); ring(ctx, 12, -222, 13.4, color, 3.1);
  carveShape(ctx, [[-2, -230], [2, -244], [20, -248], [30, -235], [25, -228], [12, -234]].map(([px, py]) => ({ x: px, y: py })), { fill, color, width: 2.7, seed: k + 20, jitter: 0.3 });
  carve(ctx, [{ x: 22, y: -237 }, { x: 38, y: -228 }], { width: 2.1, color, alpha: 0.9, seed: k + 21 });
  if (lookBack) {
    disc(ctx, 6, -223, 2.5, color); disc(ctx, 5.5, -223, 1.0, fill);
    disc(ctx, 0, -214, 2.8, color); disc(ctx, 0, -214, 1.7, fill);
    carve(ctx, [{ x: 0, y: -231 }, { x: 9, y: -232 }], { width: 1.5, color, alpha: 0.85, seed: k + 22 });
    carveShape(ctx, [{ x: 24, y: -252 }, { x: 28, y: -261 }, { x: 32, y: -252 }, { x: 28, y: -247 }], { fill: HAN.paper, color: HAN.paper, width: 1.4, seed: k + 23, jitter: 0.2 });
  } else {
    disc(ctx, 18, -223, 2.2, color); disc(ctx, 18.5, -223, 0.95, fill);
  }
  ctx.restore();
}

/** 汉式飞鸟：阴刻线鸟，展翅掠空。 */
export function drawHanBird(ctx, x, y, s, o = {}) {
  const { flap = 1, alpha = 0.55, color = HAN.paper3, seed = 1, width = 2.0, flip = 1 } = o;
  ctx.save();
  ctx.translate(x, y); ctx.scale(s * flip, s); ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // 身
  carve(ctx, [{ x: -22, y: 2 }, { x: -8, y: -4 }, { x: 10, y: -5 }, { x: 26, y: 0 }], { width: width * 1.1, color, alpha: 1, jitter: 0.3, seed, smooth: true, perSegment: 5 });
  // 首与喙
  carve(ctx, [{ x: 24, y: -1 }, { x: 38, y: -4 }, { x: 50, y: 0 }, { x: 37, y: 1 }, { x: 26, y: 3 }], { width: width * 0.9, color, alpha: 1, jitter: 0.2, seed: seed + 1 });
  // 双翼（扇动）
  const up = -46 * flap; const mid = -22 * flap;
  carve(ctx, [{ x: 4, y: -2 }, { x: -4, y: mid }, { x: -26, y: up }, { x: -48, y: up - 4 }, { x: -28, y: up + 14 }, { x: -12, y: -4 }], { width: width * 1.1, color, alpha: 1, jitter: 0.6, seed: seed + 2, smooth: true, perSegment: 5 });
  carve(ctx, [{ x: 6, y: 2 }, { x: 0, y: 20 * flap }, { x: -14, y: 30 * flap + 6 }, { x: -30, y: 34 * flap + 8 }, { x: -12, y: 18 * flap }, { x: -2, y: 4 }], { width: width * 0.9, color, alpha: 0.9, jitter: 0.5, seed: seed + 3, smooth: true, perSegment: 5 });
  // 长尾
  carve(ctx, [{ x: -20, y: 1 }, { x: -42, y: 8 }, { x: -68, y: 12 }], { width: width, color, alpha: 0.95, jitter: 0.5, seed: seed + 4 });
  carve(ctx, [{ x: -20, y: 0 }, { x: -38, y: -6 }, { x: -60, y: -12 }], { width: width * 0.85, color, alpha: 0.85, jitter: 0.5, seed: seed + 5 });
  dot(ctx, 28, -1.5, 1.7, color, 0.95);
  ctx.restore();
}

/** 云气题记框（汉式）：带有卷云角的圆润题签，内容为「此何骑也？」等。 */
export function drawCloudCartouche(ctx, x, y, w, h, text, o = {}) {
  const { color = HAN.paper, fill = HAN.ink1, alpha = 0.96, size = 19, seed = 7, fontSize = 19 } = o;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const pts = [
    { x: x - w / 2 - 10, y: y - h / 2 + 2 }, { x: x - w / 2 - 2, y: y - h / 2 - 2 }, { x: x - w / 2 + 14, y: y - h / 2 },
    { x: x, y: y - h / 2 - 1 }, { x: x + w / 2 - 14, y: y - h / 2 }, { x: x + w / 2 + 2, y: y - h / 2 - 2 }, { x: x + w / 2 + 10, y: y - h / 2 + 2 },
    { x: x + w / 2 + 2, y: y + h / 2 + 2 }, { x: x + w / 2 - 12, y: y + h / 2 }, { x: x, y: y + h / 2 + 1 },
    { x: x - w / 2 + 12, y: y + h / 2 }, { x: x - w / 2 - 2, y: y + h / 2 + 2 },
  ];
  carveShape(ctx, pts, { fill, color, width: 2.4, seed, jitter: 0.45, perSegment: 6 });
  // 卷云小涡
  for (const sx of [-1, 1]) {
    carve(ctx, [{ x: x + sx * (w / 2 + 2), y: y - 5 }, { x: x + sx * (w / 2 + 9), y: y - 1 }, { x: x + sx * (w / 2 + 3), y: y + 4 }], { width: 1.7, color, alpha: 0.9, seed: seed + 2 + sx });
  }
  ctx.fillStyle = color; ctx.font = '700 ' + fontSize + 'px ' + FONT_HAN; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
  // 指向说话者的尾巴
  carve(ctx, [{ x: x - 2, y: y + h / 2 + 2 }, { x: x + 10, y: y + h / 2 + 14 }, { x: x + 24, y: y + h / 2 + 20 }], { width: 2.2, color, alpha: 0.95, smooth: true, seed: seed + 6 });
  carve(ctx, [{ x: x + 8, y: y + h / 2 + 4 }, { x: x + 22, y: y + h / 2 + 10 }, { x: x + 24, y: y + h / 2 + 20 }], { width: 2.0, color, alpha: 0.9, smooth: true, seed: seed + 7 });
  ctx.restore();
}
