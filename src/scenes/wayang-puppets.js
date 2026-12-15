/**
 * 版块 10 · 爪哇皮影戏 中景配角：悬垂在幕布两侧的雕花皮影人物（putri / satria / punakawan）。
 * 每个形象一次预绘到离屏画布（320 宽 × H 高，中心 x=160，面朝左），逐帧只做旋转 + drawImage。
 */

import { TAU, clamp, lerp, smoothstep, seededRandom, sampleCatmullRom } from '../kit/index.js';
import { WY, makeSurface, gLine, leatherShape, pierce, pierceEllipse, leatherBand, jointRivet } from './wayang-art.js';

function ell(g, cx, cy, rx, ry, rot, fill, rim = WY.gold, rimW = 2.2, alpha = 1) {
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, rot || 0, 0, TAU);
  g.fill();
  if (rim) {
    g.strokeStyle = rim;
    g.lineWidth = rimW;
    g.lineJoin = 'round';
    g.stroke();
  }
  g.restore();
}

function spiral(g, cx, cy, r0, turns, rot, color = WY.gold, width = 2.2, alpha = 0.85, dir = 1) {
  const pts = [];
  const n = Math.round(turns * 20);
  for (let i = 0; i <= n; i += 1) {
    const u = i / n;
    const a = rot + dir * u * turns * TAU;
    const r = r0 * (1 - u * 0.86);
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  gLine(g, pts, { color, width, alpha, smooth: false });
}

function diamond(g, x, y, w, h, alpha = 0.85) {
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = WY.glow;
  g.beginPath();
  g.moveTo(x, y - h);
  g.lineTo(x + w, y);
  g.lineTo(x, y + h);
  g.lineTo(x - w, y);
  g.closePath();
  g.fill();
  g.restore();
}

const FILL = WY.leather;
const FILL_SOFT = 'rgba(38,19,10,0.82)';

/* ------------------------------ 女旦 Putri ------------------------------ */

function paintPutri(g) {
  // 身后的披帛
  leatherBand(g, [{ x: 176, y: 150 }, { x: 208, y: 196 }, { x: 226, y: 258 }, { x: 222, y: 330 }, { x: 236, y: 404 }, { x: 226, y: 458 }], 13, 5, { fill: FILL_SOFT, alpha: 0.82, rim: WY.goldDim });
  // 后臂
  leatherBand(g, [{ x: 178, y: 152 }, { x: 206, y: 190 }, { x: 208, y: 232 }], 11, 7, { fill: FILL_SOFT, alpha: 0.86 });
  leatherBand(g, [{ x: 208, y: 232 }, { x: 198, y: 252 }, { x: 192, y: 266 }], 8, 3.4, { fill: FILL_SOFT, alpha: 0.86 });
  jointRivet(g, 206, 190, 6.4, { fill: FILL_SOFT, rim: WY.goldDim, alpha: 0.9 });
  jointRivet(g, 208, 232, 5, { fill: FILL_SOFT, rim: WY.goldDim, alpha: 0.9 });

  // 纱笼长裙
  const skirt = [
    { x: 148, y: 250 }, { x: 174, y: 250 }, { x: 196, y: 300 }, { x: 212, y: 356 },
    { x: 226, y: 414 }, { x: 232, y: 462 }, { x: 222, y: 494 }, { x: 196, y: 500 },
    { x: 178, y: 486 }, { x: 160, y: 502 }, { x: 136, y: 496 }, { x: 116, y: 502 },
    { x: 94, y: 486 }, { x: 86, y: 448 }, { x: 94, y: 392 }, { x: 110, y: 330 }, { x: 132, y: 282 },
  ];
  const sg = g.createLinearGradient(0, 250, 0, 505);
  sg.addColorStop(0, '#341b0d');
  sg.addColorStop(0.55, '#26130a');
  sg.addColorStop(1, '#1a0c05');
  leatherShape(g, skirt, { fill: sg, smooth: true, perSegment: 7, rim: WY.gold, rimW: 2.6 });
  // 裙摆上的金色衣纹与镂孔
  gLine(g, [{ x: 146, y: 262 }, { x: 128, y: 330 }, { x: 110, y: 412 }, { x: 106, y: 480 }], { color: WY.gold, width: 2.4, alpha: 0.72 });
  gLine(g, [{ x: 170, y: 264 }, { x: 190, y: 344 }, { x: 212, y: 436 }, { x: 214, y: 482 }], { color: WY.gold, width: 2.4, alpha: 0.72 });
  gLine(g, [{ x: 158, y: 262 }, { x: 158, y: 350 }, { x: 160, y: 470 }], { color: WY.goldDim, width: 1.8, alpha: 0.6 });
  gLine(g, [{ x: 96, y: 460 }, { x: 118, y: 484 }, { x: 148, y: 490 }, { x: 160, y: 480 }, { x: 176, y: 490 }, { x: 210, y: 480 }, { x: 226, y: 456 }], { color: WY.goldHi, width: 2.2, alpha: 0.7 });
  for (let i = 0; i < 6; i += 1) {
    const y = 296 + i * 30;
    diamond(g, 132 + i * 1.6, y, 3.2, 5.6, 0.8);
    diamond(g, 186 + i * 4.4, y + 6, 3, 5.4, 0.78);
    pierce(g, 158, y + 2, 2.5, { alpha: 0.72 });
    if (i % 2 === 0) { pierce(g, 112 + i * 1.2, y + 12, 2.2, { alpha: 0.66 }); pierce(g, 208 + i * 2, y + 18, 2.2, { alpha: 0.66 }); }
  }
  // 垂下的披帛尾
  leatherBand(g, [{ x: 138, y: 262 }, { x: 110, y: 316 }, { x: 78, y: 374 }, { x: 58, y: 438 }, { x: 68, y: 472 }, { x: 84, y: 466 }], 15, 5, { fill: FILL, alpha: 0.95, rim: WY.gold });
  spiral(g, 68, 460, 9, 1.2, 0.4, WY.goldHi, 2.2, 0.8);

  // 躯干
  const torso = [
    { x: 134, y: 142 }, { x: 168, y: 132 }, { x: 186, y: 146 }, { x: 184, y: 180 }, { x: 172, y: 212 },
    { x: 164, y: 248 }, { x: 144, y: 250 }, { x: 136, y: 214 }, { x: 126, y: 182 }, { x: 124, y: 160 },
  ];
  leatherShape(g, torso, { fill: FILL, smooth: true, perSegment: 7, rim: WY.gold, rimW: 2.6 });
  // 项链、胸饰与腰扣
  gLine(g, [{ x: 132, y: 148 }, { x: 148, y: 160 }, { x: 168, y: 150 }], { color: WY.goldHi, width: 2.6, alpha: 0.85 });
  gLine(g, [{ x: 132, y: 154 }, { x: 148, y: 168 }, { x: 170, y: 156 }], { color: WY.gold, width: 1.8, alpha: 0.7 });
  spiral(g, 148, 186, 11, 1.5, -0.6, WY.gold, 2.2, 0.8);
  pierce(g, 150, 206, 3, { alpha: 0.8 });
  pierce(g, 140, 200, 2.2, { alpha: 0.68 });
  pierce(g, 160, 198, 2.2, { alpha: 0.68 });
  // 腰带
  leatherBand(g, [{ x: 140, y: 244 }, { x: 152, y: 250 }, { x: 166, y: 244 }], 12, 12, { fill: '#3e2110', rim: WY.goldHi, rimW: 2 });

  // 前臂与手
  leatherBand(g, [{ x: 128, y: 152 }, { x: 88, y: 184 }, { x: 96, y: 238 }], 12, 8, { fill: FILL, rim: WY.gold, rimW: 2.4 });
  leatherShape(g, [{ x: 88, y: 236 }, { x: 104, y: 236 }, { x: 108, y: 250 }, { x: 98, y: 270 }, { x: 86, y: 278 }, { x: 82, y: 270 }, { x: 92, y: 254 }], { fill: FILL, smooth: true, perSegment: 5, rim: WY.gold, rimW: 2 });
  jointRivet(g, 88, 184, 7, { fill: FILL });
  jointRivet(g, 96, 238, 5.6, { fill: FILL });
  gLine(g, [{ x: 88, y: 244 }, { x: 104, y: 246 }], { color: WY.goldHi, width: 3, alpha: 0.9 });
  // 指间的细长指甲
  gLine(g, [{ x: 86, y: 276 }, { x: 80, y: 292 }], { color: WY.goldHi, width: 2, alpha: 0.8 });

  // 颈
  leatherBand(g, [{ x: 150, y: 104 }, { x: 152, y: 134 }], 17, 15, { fill: FILL, rim: WY.gold, rimW: 2.2 });
  gLine(g, [{ x: 140, y: 122 }, { x: 152, y: 128 }, { x: 164, y: 122 }], { color: WY.goldHi, width: 2.4, alpha: 0.85 });
  gLine(g, [{ x: 140, y: 130 }, { x: 152, y: 136 }, { x: 164, y: 130 }], { color: WY.gold, width: 1.8, alpha: 0.72 });

  // 发髻与头冠
  ell(g, 170, 70, 17, 21, 0.12, FILL, WY.gold, 2.4);
  ell(g, 160, 40, 24, 25, 0, FILL, WY.gold, 2.6);
  ell(g, 160, 13, 12, 9, 0, FILL, WY.goldHi, 2.2);
  gLine(g, [{ x: 140, y: 34 }, { x: 160, y: 26 }, { x: 180, y: 34 }], { color: WY.goldHi, width: 2.6, alpha: 0.85 });
  gLine(g, [{ x: 138, y: 47 }, { x: 160, y: 42 }, { x: 182, y: 47 }], { color: WY.gold, width: 2, alpha: 0.72 });
  for (let i = 0; i < 5; i += 1) {
    const a = -2.6 + i * 0.46;
    pierce(g, 160 + Math.cos(a) * 14, 40 + Math.sin(a) * 14, 2.4, { alpha: 0.82 });
  }
  spiral(g, 186, 62, 9, 1.25, 0.2, WY.gold, 2.2, 0.8);
  // 垂在鬓边的花串
  for (let i = 0; i < 4; i += 1) pierce(g, 182 + i * 1.6, 58 + i * 10, 2.4, { alpha: 0.72 });

  // 脸（侧面，向左）
  const face = [
    { x: 152, y: 58 }, { x: 136, y: 60 }, { x: 120, y: 68 }, { x: 104, y: 80 }, { x: 92, y: 86 },
    { x: 104, y: 91 }, { x: 98, y: 98 }, { x: 106, y: 102 }, { x: 100, y: 110 }, { x: 112, y: 116 },
    { x: 126, y: 116 }, { x: 140, y: 108 }, { x: 150, y: 96 }, { x: 158, y: 80 }, { x: 156, y: 66 },
  ];
  leatherShape(g, face, { fill: FILL, smooth: true, perSegment: 7, rim: WY.gold, rimW: 2.4 });
  // 眼（杏核形透光孔）、眉、耳饰
  pierceEllipse(g, 124, 77, 8.5, 3.2, -0.24, { alpha: 0.96 });
  gLine(g, [{ x: 110, y: 70 }, { x: 122, y: 66 }, { x: 136, y: 69 }], { color: WY.goldHi, width: 2.4, alpha: 0.9 });
  spiral(g, 152, 88, 8, 1.15, 0.6, WY.gold, 2.2, 0.85);
  ell(g, 150, 108, 4, 4, 0, WY.goldHi, null, 0, 0.9);

  // 脚
  ell(g, 118, 500, 15, 5.6, -0.12, FILL, WY.gold, 2);
  gLine(g, [{ x: 108, y: 500 }, { x: 100, y: 505 }], { color: WY.goldHi, width: 2, alpha: 0.8 });
}

/* ------------------------------ 武士 Satria ------------------------------ */

function paintSatria(g) {
  // 背后的格里斯波浪剑
  const keris = [];
  for (let i = 0; i <= 30; i += 1) {
    const u = i / 30;
    keris.push({ x: lerp(198, 264, u), y: lerp(250, 164, u) + Math.sin(u * Math.PI * 7) * 7 * (0.4 + u * 0.6) });
  }
  leatherBand(g, keris, 11, 4, { fill: FILL, rim: WY.goldHi, rimW: 2 });
  for (let i = 3; i < 28; i += 4) pierce(g, keris[i].x, keris[i].y, 1.7, { alpha: 0.7 });
  ell(g, 198, 256, 10, 7, -0.7, '#4a2410', WY.goldHi, 2.2);

  // 后腿（右）
  leatherBand(g, [{ x: 178, y: 226 }, { x: 212, y: 290 }, { x: 224, y: 378 }], 19, 11, { fill: FILL, rim: WY.gold, rimW: 2.4 });
  leatherBand(g, [{ x: 224, y: 378 }, { x: 238, y: 388 }, { x: 250, y: 398 }], 12, 3.4, { fill: FILL, rim: WY.gold, rimW: 2.2 });
  jointRivet(g, 212, 290, 8.4, { fill: FILL });
  jointRivet(g, 224, 378, 6.4, { fill: FILL });

  // 前腿（左）
  leatherBand(g, [{ x: 138, y: 226 }, { x: 86, y: 290 }, { x: 58, y: 382 }], 19, 11, { fill: FILL, rim: WY.gold, rimW: 2.4 });
  leatherBand(g, [{ x: 58, y: 382 }, { x: 40, y: 392 }, { x: 24, y: 400 }], 12, 3.4, { fill: FILL, rim: WY.gold, rimW: 2.2 });
  jointRivet(g, 86, 290, 8.4, { fill: FILL });
  jointRivet(g, 58, 382, 6.4, { fill: FILL });
  gLine(g, [{ x: 46, y: 380 }, { x: 56, y: 394 }], { color: WY.goldHi, width: 3, alpha: 0.86 });
  gLine(g, [{ x: 208, y: 366 }, { x: 222, y: 378 }], { color: WY.goldHi, width: 3, alpha: 0.82 });

  // 战裙 dodot
  const dodot = [
    { x: 118, y: 220 }, { x: 150, y: 212 }, { x: 188, y: 220 }, { x: 208, y: 238 }, { x: 216, y: 270 },
    { x: 198, y: 302 }, { x: 166, y: 324 }, { x: 158, y: 346 }, { x: 140, y: 338 }, { x: 118, y: 318 },
    { x: 96, y: 300 }, { x: 92, y: 268 }, { x: 100, y: 240 },
  ];
  const dg = g.createLinearGradient(0, 214, 0, 346);
  dg.addColorStop(0, '#37200f');
  dg.addColorStop(1, '#1c0d06');
  leatherShape(g, dodot, { fill: dg, smooth: true, perSegment: 7, rim: WY.gold, rimW: 2.6 });
  gLine(g, [{ x: 104, y: 240 }, { x: 96, y: 276 }, { x: 118, y: 310 }, { x: 144, y: 326 }], { color: WY.gold, width: 2.2, alpha: 0.72 });
  gLine(g, [{ x: 204, y: 240 }, { x: 212, y: 272 }, { x: 190, y: 300 }, { x: 160, y: 326 }], { color: WY.gold, width: 2.2, alpha: 0.72 });
  for (let i = 0; i < 5; i += 1) {
    diamond(g, 112 + i * 22, 264 + (i % 2) * 8, 3, 5.4, 0.78);
    diamond(g, 122 + i * 20, 296 + (i % 2) * 4, 2.8, 5, 0.72);
  }
  // 腰带与扣
  leatherBand(g, [{ x: 120, y: 218 }, { x: 152, y: 226 }, { x: 190, y: 216 }], 15, 15, { fill: '#3e2110', rim: WY.goldHi, rimW: 2.4 });
  pierce(g, 154, 224, 4.4, { alpha: 0.9 });

  // 后臂
  leatherBand(g, [{ x: 194, y: 134 }, { x: 236, y: 170 }, { x: 226, y: 222 }], 14, 8.5, { fill: FILL_SOFT, alpha: 0.9, rim: WY.goldDim });
  leatherShape(g, [{ x: 220, y: 218 }, { x: 238, y: 218 }, { x: 240, y: 234 }, { x: 224, y: 246 }, { x: 212, y: 240 }], { fill: FILL_SOFT, alpha: 0.9, rim: WY.goldDim, rimW: 2 });
  jointRivet(g, 236, 170, 7, { fill: FILL_SOFT, rim: WY.goldDim });
  jointRivet(g, 226, 222, 5.6, { fill: FILL_SOFT, rim: WY.goldDim });

  // 躯干
  const torso = [
    { x: 118, y: 122 }, { x: 160, y: 108 }, { x: 192, y: 120 }, { x: 206, y: 144 }, { x: 198, y: 180 },
    { x: 180, y: 210 }, { x: 168, y: 232 }, { x: 142, y: 234 }, { x: 130, y: 214 }, { x: 112, y: 180 }, { x: 104, y: 146 },
  ];
  leatherShape(g, torso, { fill: FILL, smooth: true, perSegment: 7, rim: WY.gold, rimW: 2.6 });
  // 项圈、胸饰
  gLine(g, [{ x: 120, y: 126 }, { x: 148, y: 144 }, { x: 186, y: 124 }], { color: WY.goldHi, width: 3.4, alpha: 0.9 });
  gLine(g, [{ x: 122, y: 136 }, { x: 150, y: 156 }, { x: 190, y: 134 }], { color: WY.gold, width: 2.2, alpha: 0.8 });
  spiral(g, 152, 184, 15, 1.4, 0.5, WY.gold, 2.6, 0.82);
  spiral(g, 122, 162, 8, 1.1, -0.4, WY.gold, 2.2, 0.76);
  for (let i = 0; i < 4; i += 1) pierce(g, 138 + i * 14, 212 - (i % 2) * 4, 2.6, { alpha: 0.74 });

  // 前臂（指向左前）
  leatherBand(g, [{ x: 112, y: 136 }, { x: 74, y: 172 }, { x: 52, y: 132 }], 14, 9, { fill: FILL, rim: WY.gold, rimW: 2.4 });
  leatherShape(g, [{ x: 50, y: 134 }, { x: 48, y: 116 }, { x: 40, y: 104 }, { x: 34, y: 108 }, { x: 40, y: 124 }, { x: 34, y: 134 }, { x: 44, y: 144 }], { fill: FILL, smooth: true, perSegment: 5, rim: WY.gold, rimW: 2 });
  jointRivet(g, 74, 172, 8, { fill: FILL });
  jointRivet(g, 52, 132, 6.4, { fill: FILL });
  gLine(g, [{ x: 46, y: 126 }, { x: 58, y: 138 }], { color: WY.goldHi, width: 3.2, alpha: 0.9 });

  // 颈
  leatherBand(g, [{ x: 152, y: 94 }, { x: 152, y: 124 }], 19, 17, { fill: FILL, rim: WY.gold, rimW: 2.2 });
  gLine(g, [{ x: 140, y: 110 }, { x: 152, y: 116 }, { x: 164, y: 110 }], { color: WY.goldHi, width: 2.6, alpha: 0.85 });

  // 头发与后脑
  ell(g, 166, 64, 18, 24, 0.16, FILL, WY.gold, 2.4);
  leatherBand(g, [{ x: 176, y: 78 }, { x: 186, y: 110 }, { x: 180, y: 140 }], 11, 5, { fill: FILL_SOFT, alpha: 0.9, rim: WY.goldDim });
  gLine(g, [{ x: 168, y: 70 }, { x: 180, y: 100 }, { x: 174, y: 128 }], { color: WY.gold, width: 2, alpha: 0.7 });

  // 脸（长而尖的鼻）
  const face = [
    { x: 152, y: 48 }, { x: 134, y: 50 }, { x: 118, y: 58 }, { x: 100, y: 68 }, { x: 80, y: 80 },
    { x: 100, y: 84 }, { x: 94, y: 91 }, { x: 101, y: 95 }, { x: 96, y: 103 }, { x: 110, y: 106 },
    { x: 128, y: 108 }, { x: 146, y: 100 }, { x: 156, y: 88 }, { x: 160, y: 70 }, { x: 158, y: 56 },
  ];
  leatherShape(g, face, { fill: FILL, smooth: true, perSegment: 7, rim: WY.gold, rimW: 2.4 });
  pierceEllipse(g, 124, 66, 9.2, 3.4, -0.3, { alpha: 0.96 });
  gLine(g, [{ x: 108, y: 58 }, { x: 122, y: 54 }, { x: 138, y: 58 }], { color: WY.goldHi, width: 2.6, alpha: 0.92 });
  // 髭须
  gLine(g, [{ x: 104, y: 92 }, { x: 88, y: 96 }, { x: 80, y: 108 }], { color: WY.goldHi, width: 2.6, alpha: 0.85 });
  gLine(g, [{ x: 108, y: 98 }, { x: 104, y: 110 }, { x: 112, y: 118 }], { color: WY.gold, width: 2, alpha: 0.7 });
  spiral(g, 156, 82, 8, 1.1, 0.5, WY.gold, 2.2, 0.85);

  // 玛库塔尖冠
  const crown = [
    { x: 132, y: 48 }, { x: 122, y: 30 }, { x: 134, y: 24 }, { x: 132, y: 6 }, { x: 146, y: 18 },
    { x: 154, y: 0 }, { x: 162, y: 18 }, { x: 176, y: 6 }, { x: 174, y: 24 }, { x: 188, y: 30 }, { x: 180, y: 48 },
    { x: 156, y: 42 },
  ];
  leatherShape(g, crown, { fill: '#3a1d0d', smooth: true, perSegment: 4, rim: WY.goldHi, rimW: 2.6 });
  pierce(g, 154, 22, 4.6, { alpha: 0.9 });
  pierce(g, 140, 34, 2.8, { alpha: 0.8 });
  pierce(g, 170, 34, 2.8, { alpha: 0.8 });
  spiral(g, 114, 44, 9, 1.2, 0.2, WY.gold, 2.4, 0.86);
  spiral(g, 196, 42, 9, 1.2, 2.4, WY.gold, 2.4, 0.86, -1);
}

/* ------------------------------ 丑角 Punakawan ------------------------------ */

function paintPunakawan(g) {
  // 短腿
  leatherBand(g, [{ x: 136, y: 222 }, { x: 122, y: 268 }, { x: 118, y: 308 }], 17, 12, { fill: FILL, rim: WY.gold, rimW: 2.2 });
  leatherBand(g, [{ x: 184, y: 222 }, { x: 198, y: 268 }, { x: 202, y: 308 }], 17, 12, { fill: FILL, rim: WY.gold, rimW: 2.2 });
  ell(g, 110, 314, 18, 6, -0.05, FILL, WY.gold, 2.2);
  ell(g, 210, 314, 18, 6, 0.05, FILL, WY.gold, 2.2);
  jointRivet(g, 122, 268, 6.4, { fill: FILL });
  jointRivet(g, 198, 268, 6.4, { fill: FILL });

  // 手臂
  leatherBand(g, [{ x: 118, y: 144 }, { x: 84, y: 168 }, { x: 86, y: 200 }], 13, 8, { fill: FILL, rim: WY.gold, rimW: 2.2 });
  leatherBand(g, [{ x: 202, y: 144 }, { x: 236, y: 168 }, { x: 234, y: 200 }], 13, 8, { fill: FILL, rim: WY.gold, rimW: 2.2 });
  ell(g, 86, 206, 10, 8, 0, FILL, WY.gold, 2);
  ell(g, 234, 206, 10, 8, 0, FILL, WY.gold, 2);
  jointRivet(g, 84, 168, 6.4, { fill: FILL });
  jointRivet(g, 236, 168, 6.4, { fill: FILL });

  // 纱笼
  const sarong = [
    { x: 120, y: 216 }, { x: 160, y: 208 }, { x: 202, y: 216 }, { x: 214, y: 246 }, { x: 224, y: 280 },
    { x: 224, y: 304 }, { x: 200, y: 314 }, { x: 162, y: 310 }, { x: 160, y: 318 }, { x: 140, y: 314 },
    { x: 110, y: 316 }, { x: 92, y: 302 }, { x: 94, y: 274 }, { x: 106, y: 244 },
  ];
  const sgr = g.createLinearGradient(0, 212, 0, 318);
  sgr.addColorStop(0, '#35200f');
  sgr.addColorStop(1, '#1d0e06');
  leatherShape(g, sarong, { fill: sgr, smooth: true, perSegment: 6, rim: WY.gold, rimW: 2.4 });
  for (let i = 0; i < 4; i += 1) {
    gLine(g, [{ x: 122 + i * 20, y: 222 }, { x: 112 + i * 26, y: 266 }, { x: 110 + i * 28, y: 308 }], { color: i % 2 === 0 ? WY.gold : WY.goldDim, width: 2, alpha: 0.68 });
  }
  for (let i = 0; i < 5; i += 1) {
    diamond(g, 124 + i * 17, 252 + (i % 2) * 10, 2.8, 4.6, 0.8);
    pierce(g, 130 + i * 16, 286 + (i % 2) * 6, 2.2, { alpha: 0.68 });
  }
  leatherBand(g, [{ x: 124, y: 214 }, { x: 160, y: 222 }, { x: 198, y: 214 }], 13, 13, { fill: '#3e2110', rim: WY.goldHi, rimW: 2.2 });

  // 大肚
  ell(g, 160, 180, 50, 54, 0, FILL, WY.gold, 2.8);
  spiral(g, 160, 182, 30, 1.7, 0.4, WY.gold, 2.6, 0.7);
  for (let i = 0; i < 6; i += 1) {
    const a = 0.2 + i * 0.46;
    pierce(g, 160 + Math.cos(a) * 36, 182 + Math.sin(a) * 38, 2.4, { alpha: 0.72 });
  }
  gLine(g, [{ x: 126, y: 158 }, { x: 160, y: 150 }, { x: 196, y: 158 }], { color: WY.goldHi, width: 2.4, alpha: 0.78 });

  // 大头与发髻
  ell(g, 160, 94, 29, 30, 0, FILL, WY.gold, 2.6);
  ell(g, 160, 52, 11, 12, 0, FILL, WY.goldHi, 2.2);
  spiral(g, 170, 46, 9, 1.2, 0.2, WY.goldHi, 2.2, 0.82);
  gLine(g, [{ x: 144, y: 66 }, { x: 160, y: 62 }, { x: 178, y: 66 }], { color: WY.gold, width: 2.2, alpha: 0.8 });
  // 招风耳
  ell(g, 132, 94, 8, 10, -0.2, FILL, WY.gold, 2.2);
  ell(g, 188, 94, 8, 10, 0.2, FILL, WY.gold, 2.2);
  // 圆眼、蒜头鼻、咧嘴笑
  pierceEllipse(g, 146, 86, 7, 4, 0.1, { alpha: 0.96 });
  pierceEllipse(g, 176, 86, 7, 4, -0.1, { alpha: 0.96 });
  pierce(g, 148, 86, 1.9, { alpha: 0.95, color: '#2a1509' });
  pierce(g, 174, 86, 1.9, { alpha: 0.95, color: '#2a1509' });
  ell(g, 160, 102, 9, 8, 0, '#3e2110', WY.goldHi, 2.2);
  gLine(g, [{ x: 140, y: 112 }, { x: 150, y: 122 }, { x: 160, y: 125 }, { x: 172, y: 122 }, { x: 182, y: 112 }], { color: WY.goldHi, width: 3, alpha: 0.9 });
  gLine(g, [{ x: 140, y: 114 }, { x: 130, y: 120 }, { x: 126, y: 112 }], { color: WY.gold, width: 2.4, alpha: 0.8 });
  gLine(g, [{ x: 182, y: 114 }, { x: 190, y: 120 }, { x: 194, y: 112 }], { color: WY.gold, width: 2.4, alpha: 0.8 });
  for (let i = 0; i < 4; i += 1) pierce(g, 138 + i * 14, 100 - (i === 1 || i === 2 ? 3 : 0), 1.7, { alpha: 0.6 });
}

/* ------------------------------ 缓存与导出 ------------------------------ */

export const PUPPET_ANCHOR = Object.freeze({ putri: 222, satria: 212, punakawan: 216 });

const PUPPETS = {
  putri: { w: 320, h: 540, paint: paintPutri },
  satria: { w: 320, h: 540, paint: paintSatria },
  punakawan: { w: 320, h: 360, paint: paintPunakawan },
};

const puppetCache = {};
export function getPuppet(kind) {
  if (kind in puppetCache) return puppetCache[kind];
  const spec = PUPPETS[kind];
  if (!spec) return null;
  const surface = makeSurface(spec.w, spec.h);
  if (!surface) { puppetCache[kind] = null; return null; }
  const g = surface.getContext('2d');
  if (!g) { puppetCache[kind] = null; return null; }
  spec.paint(g);
  puppetCache[kind] = { canvas: surface, w: spec.w, h: spec.h, anchorX: 160, anchorY: PUPPET_ANCHOR[kind] };
  return puppetCache[kind];
}

/** 供离线检查：把单个皮影直接画进给定 ctx（原尺寸，左上角对齐）。 */
export function drawPuppetRaw(ctx, kind) {
  const p = getPuppet(kind);
  if (p) ctx.drawImage(p.canvas, 0, 0);
  return p;
}
