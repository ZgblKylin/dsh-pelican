/**
 * 版块 20 · 竖屏短视频：明亮清爽的现代街头（扁平矢量 / 微质感数字插画）。
 *
 * 画面被钉在屏幕中央的 9:16 竖屏内（调用方负责裁剪到 PHONE 矩形），
 * 用舞台传入的 dx 作为「跟拍相机」的行程：远景楼宇 0.16×、中景店铺/行道树/路灯 0.55×、
 * 路面与标线 1.0× 横向跟移，车轮与路面仍保持无打滑的相对运动。
 * 全部图形为原创矢量，无外部素材、无真实品牌；所有随机纹理来自固定种子。
 */

import {
  TAU, clamp, lerp, smoothstep, seededRandom, hashSeed, traceRoundedRect,
  FONT_ZH_SANS, FONT_ZH_SERIF, FONT_EN_SANS, FONT_EN_SERIF, FONT_MONO,
} from '../kit/index.js';

export const PHONE = Object.freeze({ x: 218.75, y: 0, w: 562.5, h: 1000, r: 26 });
export const STREET = Object.freeze({ sidewalkTop: 748, roadTop: 796, bottom: 1000 });
export const CAM_FACTORS = Object.freeze({ far: 0.16, mid: 0.55, road: 1 });

function bandedVertical(ctx, x, y, w, h, stops, bands = 80) {
  const n = stops.length;
  for (let i = 0; i < bands; i += 1) {
    const u = (i + 0.5) / bands;
    let k = 0;
    while (k < n - 2 && u > stops[k + 1][0]) k += 1;
    const a = stops[k];
    const b = stops[Math.min(n - 1, k + 1)];
    const t = clamp((u - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1);
    const r = Math.round(a[1][0] + (b[1][0] - a[1][0]) * t);
    const g = Math.round(a[1][1] + (b[1][1] - a[1][1]) * t);
    const bl = Math.round(a[1][2] + (b[1][2] - a[1][2]) * t);
    const y0 = Math.round(y + (h * i) / bands);
    const y1 = Math.round(y + (h * (i + 1)) / bands);
    if (y1 <= y0) continue;
    ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + bl + ')';
    ctx.fillRect(x, y0, w, y1 - y0);
  }
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  traceRoundedRect(ctx, x, y, w, h, r);
}

/* ------------------------------------------------------------------ */
/* 固定种子数据                                                         */
/* ------------------------------------------------------------------ */

const CITY = [
  { x: 18, w: 62, top: 326, c: '#8dbde8', d: '#6c9dd3', kind: 'flat' },
  { x: 86, w: 72, top: 274, c: '#a9d2f2', d: '#83b5de', kind: 'step' },
  { x: 164, w: 54, top: 306, c: '#7fb2e0', d: '#5f96c8', kind: 'flat' },
  { x: 226, w: 78, top: 264, c: '#b3d8f4', d: '#8cbce4', kind: 'step' },
  { x: 312, w: 56, top: 214, c: '#95c5ee', d: '#6ea3d7', kind: 'spire' },
  { x: 378, w: 78, top: 292, c: '#c1def5', d: '#99bfe6', kind: 'flat' },
  { x: 464, w: 54, top: 232, c: '#8ebfe9', d: '#6a9fd4', kind: 'spire' },
  { x: 526, w: 80, top: 300, c: '#a6d0f1', d: '#80b2dd', kind: 'step' },
  { x: 614, w: 58, top: 248, c: '#93c3ed', d: '#6fa4d6', kind: 'step' },
  { x: 680, w: 72, top: 288, c: '#b8daf4', d: '#90bee5', kind: 'flat' },
  { x: 760, w: 54, top: 240, c: '#86b7e4', d: '#6496cd', kind: 'spire' },
  { x: 824, w: 66, top: 304, c: '#a9d2f2', d: '#83b5de', kind: 'flat' },
  { x: 898, w: 74, top: 258, c: '#9bc9ee', d: '#73a8da', kind: 'step' },
];

const CLOUDS = [
  { x: 132, y: 148, s: 1.0, p: 0.2 },
  { x: 318, y: 100, s: 0.72, p: 1.1 },
  { x: 470, y: 176, s: 0.9, p: 2.2 },
  { x: 612, y: 112, s: 0.8, p: 3.1 },
  { x: 752, y: 196, s: 1.05, p: 4.0 },
  { x: 882, y: 140, s: 0.86, p: 5.0 },
  { x: 34, y: 220, s: 0.7, p: 0.8 },
];

const SHOPS = [
  { x: -280, w: 168, top: 540, wall: '#ffe4c7', trim: '#ff9566', sign: '晨光烘焙', en: 'MORNING BAKERY', kind: 'bread' },
  { x: -104, w: 166, top: 520, wall: '#d8f3ff', trim: '#3bb8e6', sign: '日和小店', en: 'RIHE STORE', kind: 'store' },
  { x: 70, w: 134, top: 536, wall: '#e7f7da', trim: '#56c88f', sign: '花与叶', en: 'LEAF & BLOOM', kind: 'flower' },
  { x: 214, w: 162, top: 524, wall: '#ffe1e8', trim: '#ff7a99', sign: '鹈鹕咖啡', en: 'PELICAN COFFEE', kind: 'coffee' },
  { x: 388, w: 168, top: 534, wall: '#fff0c8', trim: '#ffb347', sign: '风向骑行社', en: 'WIND CYCLE CLUB', kind: 'bike' },
  { x: 566, w: 158, top: 516, wall: '#e5ebff', trim: '#7b8eff', sign: '城市书屋', en: 'CITY LIBRARY', kind: 'book' },
  { x: 736, w: 164, top: 536, wall: '#ffe6cf', trim: '#ff9e5c', sign: '甜点铺', en: 'SUGAR & SALT', kind: 'bread' },
  { x: 912, w: 160, top: 522, wall: '#d9f6f1', trim: '#2bbdb6', sign: '光影照相', en: 'LIGHT STUDIO', kind: 'store' },
  { x: 1084, w: 168, top: 532, wall: '#ffe1ed', trim: '#ff6fa5', sign: '花鸟花店', en: 'PELICAN FLORIST', kind: 'flower' },
  { x: 1264, w: 150, top: 526, wall: '#e7f7da', trim: '#56c88f', sign: '清早茶铺', en: 'MORNING TEA', kind: 'coffee' },
];

const TREES = [
  { x: -178, top: 462, r: 54, tone: 0 },
  { x: 20, top: 444, r: 56, tone: 1 },
  { x: 250, top: 414, r: 58, tone: 0 },
  { x: 382, top: 442, r: 50, tone: 2 },
  { x: 560, top: 430, r: 54, tone: 1 },
  { x: 730, top: 448, r: 52, tone: 0 },
  { x: 902, top: 436, r: 56, tone: 2 },
  { x: 1076, top: 446, r: 54, tone: 1 },
  { x: 1248, top: 430, r: 56, tone: 0 },
];

const LAMPS = [-62, 340, 690, 1040, 1298];
const ROAD_SPECKS = (() => {
  const rnd = seededRandom('sv-road-speckles-2020s');
  const arr = [];
  for (let i = 0; i < 170; i += 1) {
    arr.push({
      x: -680 + rnd() * 2360,
      y: 812 + rnd() * 184,
      w: 1.5 + rnd() * 4.5,
      h: 1 + rnd() * 2,
      a: 0.04 + rnd() * 0.12,
      light: rnd() < 0.55,
    });
  }
  return arr;
})();

/* ------------------------------------------------------------------ */
/* 天空与远景（0.16× 跟拍）                                              */
/* ------------------------------------------------------------------ */

function drawSky(ctx) {
  bandedVertical(ctx, 180, -70, 640, 730, [
    [0, [42, 163, 240]], [0.24, [96, 198, 250]], [0.5, [165, 224, 253]],
    [0.72, [219, 243, 255]], [0.88, [255, 246, 225]], [1, [255, 238, 206]],
  ], 100);
}

function drawCloud(ctx, c, t) {
  const x = c.x + Math.sin(t * 0.25 + c.p) * 5;
  const y = c.y;
  const s = c.s;
  ctx.save();
  ctx.fillStyle = 'rgba(198,232,252,0.9)';
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 15 * s, 56 * s, 17 * s, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.ellipse(x - 26 * s, y + 6 * s, 28 * s, 20 * s, 0, 0, TAU);
  ctx.ellipse(x + 2 * s, y - 4 * s, 36 * s, 27 * s, 0, 0, TAU);
  ctx.ellipse(x + 32 * s, y + 5 * s, 25 * s, 18 * s, 0, 0, TAU);
  ctx.ellipse(x + 4 * s, y + 12 * s, 58 * s, 17 * s, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawDrone(ctx, t) {
  // 跟拍用的小无人机：悬在楼群上空，指示灯一明一暗
  const x = 600 + Math.sin(t * 0.8) * 8;
  const y = 150 + Math.sin(t * 1.3 + 0.5) * 5;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#2b4266';
  ctx.fillStyle = '#22385a';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  // 机臂与旋翼
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * 5, sy * 3);
      ctx.lineTo(sx * 21, sy * 7);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(sx * 22, sy * 7, 11, 2.6, 0, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fill();
    }
  }
  rrect(ctx, -13, -6, 26, 12, 5);
  ctx.fillStyle = '#fc6c7a';
  ctx.fill();
  ctx.strokeStyle = '#22385a';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 镜头
  ctx.beginPath();
  ctx.arc(0, 5, 5.2, 0, TAU);
  ctx.fillStyle = '#1b2e4f';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 5, 2.4, 0, TAU);
  ctx.fillStyle = '#74efff';
  ctx.fill();
  // 闪烁指示灯
  const blink = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 6), 3);
  ctx.fillStyle = 'rgba(255,70,96,' + blink.toFixed(2) + ')';
  ctx.beginPath();
  ctx.arc(9, -8, 2.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawFarCity(ctx, state) {
  const t = state.t;
  // 太阳
  ctx.save();
  ctx.fillStyle = 'rgba(255,250,220,0.16)';
  ctx.beginPath();
  ctx.arc(556, 236, 138, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,250,220,0.2)';
  ctx.beginPath();
  ctx.arc(556, 236, 112, 0, TAU);
  ctx.fill();
  const sg = ctx.createRadialGradient(542, 222, 10, 556, 236, 92);
  sg.addColorStop(0, '#fffdf0');
  sg.addColorStop(0.55, '#fff3b8');
  sg.addColorStop(1, '#ffe58b');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(556, 236, 90, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(556, 236, 82, 0.4, 1.4);
  ctx.stroke();
  ctx.restore();

  for (const c of CLOUDS) drawCloud(ctx, c, t);
  drawDrone(ctx, t);

  // 低层天际线垫底
  ctx.fillStyle = '#c2def4';
  ctx.fillRect(-20, 596, 1020, 60);

  for (let bi = 0; bi < CITY.length; bi += 1) {
    const b = CITY[bi];
    const rnd = seededRandom(0x2020 + bi * 7);
    ctx.save();
    // 主体
    ctx.fillStyle = b.c;
    rrect(ctx, b.x, b.top, b.w, 660 - b.top, 7);
    ctx.fill();
    // 右侧受影面
    ctx.fillStyle = b.d;
    ctx.fillRect(b.x + b.w * 0.66, b.top + 8, b.w * 0.34 - 1, 660 - b.top - 8);
    // 顶部小台阶 / 天线
    if (b.kind === 'step') {
      ctx.fillStyle = b.c;
      rrect(ctx, b.x + b.w * 0.18, b.top - 16, b.w * 0.64, 24, 5);
      ctx.fill();
      ctx.fillStyle = b.d;
      ctx.fillRect(b.x + b.w * 0.55, b.top - 14, b.w * 0.24, 16);
    } else if (b.kind === 'spire') {
      ctx.strokeStyle = b.d;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x + b.w * 0.5, b.top);
      ctx.lineTo(b.x + b.w * 0.5, b.top - 34);
      ctx.stroke();
      ctx.fillStyle = '#ff6d7a';
      ctx.beginPath();
      ctx.arc(b.x + b.w * 0.5, b.top - 36, 2.8, 0, TAU);
      ctx.fill();
    }
    // 玻璃幕墙：竖向亮带
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(b.x + b.w * 0.16, b.top + 20, b.w * 0.16, 660 - b.top - 40);
    // 窗格
    const rowStep = 15;
    const colStep = 13;
    const rows = Math.floor((640 - b.top - 22) / rowStep);
    const cols = Math.floor((b.w - 14) / colStep);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        if (rnd() < 0.32) continue;
        const wx = b.x + 7 + c * colStep;
        const wy = b.top + 20 + r * rowStep;
        ctx.fillStyle = rnd() < 0.7 ? 'rgba(255,255,255,0.52)' : 'rgba(70,120,180,0.28)';
        ctx.fillRect(wx, wy, 6.4, 7.4);
      }
    }
    // 楼顶小绿植
    if (bi % 3 === 1) {
      ctx.fillStyle = '#6cd39a';
      ctx.beginPath();
      ctx.arc(b.x + b.w * 0.22, b.top - 10, 14, 0, TAU);
      ctx.arc(b.x + b.w * 0.36, b.top - 7, 10, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ */
/* 中景：店铺、行道树、路灯、红绿灯（0.55× 跟拍）                          */
/* ------------------------------------------------------------------ */

function drawShop(ctx, s, idx, state) {
  const x = s.x;
  const w = s.w;
  const top = s.top;
  const bottom = 756;
  ctx.save();
  // 墙体
  ctx.fillStyle = s.wall;
  rrect(ctx, x, top, w, bottom - top, 8);
  ctx.fill();
  // 屋檐压顶
  ctx.fillStyle = s.trim;
  rrect(ctx, x - 5, top - 7, w + 10, 14, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x - 2, top - 5, w + 4, 3.2);

  // 招牌
  const signX = x + 10;
  const signW = w - 20;
  ctx.fillStyle = '#fffaf0';
  rrect(ctx, signX, top + 18, signW, 52, 7);
  ctx.fill();
  ctx.strokeStyle = s.trim;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = '#213459';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const zhSize = s.sign.length >= 5 ? 19 : 22;
  ctx.font = '800 ' + zhSize + 'px ' + FONT_ZH_SANS;
  ctx.fillText(s.sign, x + w / 2, top + 37);
  ctx.fillStyle = s.trim;
  ctx.font = '700 8.5px ' + FONT_EN_SANS;
  ctx.letterSpacing = '1.2px';
  ctx.fillText(s.en, x + w / 2, top + 57);
  ctx.letterSpacing = '0px';

  // 遮阳雨棚（条纹 + 波浪边）
  const awnY = top + 77;
  const awnH = 23;
  const stripes = Math.max(6, Math.round(w / 20));
  const sw = w / stripes;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? s.trim : '#fff9ee';
    ctx.fillRect(x - 3 + i * sw, awnY, sw + 0.5, awnH);
    ctx.beginPath();
    ctx.arc(x - 3 + i * sw + sw / 2, awnY + awnH, sw / 2, 0, Math.PI);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(30,46,80,0.16)';
  ctx.fillRect(x - 3, awnY + awnH + 2, w + 6, 5);

  // 橱窗
  const winX = x + 12;
  const winW = w * 0.52;
  const winY = top + 112;
  const winH = 728 - winY;
  const glassG = ctx.createLinearGradient(winX, winY, winX + winW, winY + winH);
  glassG.addColorStop(0, '#d9f3ff');
  glassG.addColorStop(0.5, '#a9dcf5');
  glassG.addColorStop(1, '#e8f8ff');
  ctx.fillStyle = glassG;
  rrect(ctx, winX, winY, winW, winH, 5);
  ctx.fill();
  ctx.strokeStyle = '#31486e';
  ctx.lineWidth = 3;
  ctx.stroke();
  // 玻璃斜反光
  ctx.save();
  rrect(ctx, winX, winY, winW, winH, 5);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(winX + winW * 0.12, winY + winH);
  ctx.lineTo(winX + winW * 0.44, winY);
  ctx.lineTo(winX + winW * 0.58, winY);
  ctx.lineTo(winX + winW * 0.26, winY + winH);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.moveTo(winX + winW * 0.56, winY + winH);
  ctx.lineTo(winX + winW * 0.82, winY);
  ctx.lineTo(winX + winW * 0.88, winY);
  ctx.lineTo(winX + winW * 0.62, winY + winH);
  ctx.closePath();
  ctx.fill();
  // 橱窗内小物件剪影
  ctx.fillStyle = 'rgba(38,62,100,0.5)';
  if (s.kind === 'coffee') {
    ctx.fillRect(winX + winW * 0.24, winY + winH * 0.62, winW * 0.32, winH * 0.2);
    ctx.fillRect(winX + winW * 0.7, winY + winH * 0.5, winW * 0.12, winH * 0.32);
  } else if (s.kind === 'flower') {
    for (let k = 0; k < 3; k += 1) {
      ctx.beginPath();
      ctx.arc(winX + winW * (0.28 + k * 0.2), winY + winH * 0.72, winW * 0.1, 0, TAU);
      ctx.fill();
    }
  } else if (s.kind === 'book') {
    for (let k = 0; k < 4; k += 1) ctx.fillRect(winX + winW * (0.16 + k * 0.17), winY + winH * 0.56, winW * 0.1, winH * 0.28);
  } else if (s.kind === 'bike') {
    ctx.strokeStyle = 'rgba(38,62,100,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(winX + winW * 0.32, winY + winH * 0.72, winW * 0.13, 0, TAU);
    ctx.moveTo(winX + winW * 0.68 + winW * 0.12, winY + winH * 0.72);
    ctx.arc(winX + winW * 0.68, winY + winH * 0.72, winW * 0.12, 0, TAU);
    ctx.stroke();
  } else {
    ctx.fillRect(winX + winW * 0.2, winY + winH * 0.6, winW * 0.26, winH * 0.22);
    ctx.fillRect(winX + winW * 0.56, winY + winH * 0.5, winW * 0.2, winH * 0.32);
  }
  ctx.restore();
  // 窗台花箱
  ctx.fillStyle = '#8a5f42';
  rrect(ctx, winX - 3, 728, winW + 6, 12, 4);
  ctx.fill();
  ctx.fillStyle = '#48bf85';
  for (let k = 0; k < 5; k += 1) {
    ctx.beginPath();
    ctx.arc(winX + 8 + k * (winW - 16) / 4, 726, 8.2, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#ff8fa9';
  for (let k = 0; k < 4; k += 1) {
    ctx.beginPath();
    ctx.arc(winX + 16 + k * (winW - 24) / 3, 720, 3.4, 0, TAU);
    ctx.fill();
  }

  // 门
  const doorX = winX + winW + 8;
  const doorW = Math.max(30, x + w - 12 - doorX);
  ctx.fillStyle = s.trim;
  rrect(ctx, doorX - 3, 632, doorW + 6, 124, 6);
  ctx.fill();
  ctx.fillStyle = '#d7f0fc';
  rrect(ctx, doorX + 2, 640, doorW - 4, 112, 4);
  ctx.fill();
  ctx.strokeStyle = '#31486e';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(doorX + 6, 752);
  ctx.lineTo(doorX + doorW - 10, 646);
  ctx.lineTo(doorX + doorW - 10, 680);
  ctx.lineTo(doorX + 20, 752);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#31486e';
  ctx.beginPath();
  ctx.arc(doorX + doorW - 10, 700, 2.8, 0, TAU);
  ctx.fill();
  // 底部墙裙
  ctx.fillStyle = 'rgba(30,46,80,0.14)';
  ctx.fillRect(x + 1, 744, w - 2, 12);
  // 门牌号
  ctx.fillStyle = 'rgba(35,52,86,0.75)';
  ctx.font = '700 10px ' + FONT_MONO;
  ctx.textAlign = 'center';
  ctx.fillText(String(idx + 1).padStart(2, '0'), x + 14, top + 12);
  ctx.restore();
}

function drawTree(ctx, tr, state) {
  const t = state.t;
  const x = tr.x;
  const r = tr.r;
  const cy = tr.top + r;
  const palettes = [
    ['#1f9b6a', '#38bd84', '#69dd9f', '#b8f2c4'],
    ['#2aa777', '#48cb93', '#86e3ad', '#c9f6cd'],
    ['#24906a', '#36b48c', '#5ed5a4', '#a9efc6'],
  ];
  const p = palettes[tr.tone % palettes.length];
  // 树干
  ctx.fillStyle = '#8a5a3c';
  rrect(ctx, x - 5.5, cy + r * 0.52, 11, 756 - (cy + r * 0.52), 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,225,180,0.36)';
  ctx.fillRect(x - 3.2, cy + r * 0.56, 2.6, 756 - (cy + r * 0.86));
  // 树冠：层叠的圆润叶团，轻微随风摆动
  const sway = Math.sin(t * 1.15 + tr.x * 0.02) * 2.4;
  ctx.save();
  ctx.translate(sway, 0);
  ctx.fillStyle = p[0];
  ctx.beginPath();
  ctx.arc(x, cy + 6, r, 0, TAU);
  ctx.arc(x - r * 0.62, cy + 16, r * 0.62, 0, TAU);
  ctx.arc(x + r * 0.62, cy + 12, r * 0.66, 0, TAU);
  ctx.fill();
  ctx.fillStyle = p[1];
  ctx.beginPath();
  ctx.arc(x - r * 0.18, cy - 4, r * 0.8, 0, TAU);
  ctx.arc(x + r * 0.48, cy + 2, r * 0.58, 0, TAU);
  ctx.arc(x - r * 0.58, cy + 6, r * 0.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = p[2];
  ctx.beginPath();
  ctx.arc(x - r * 0.3, cy - r * 0.28, r * 0.44, 0, TAU);
  ctx.arc(x + r * 0.18, cy - r * 0.36, r * 0.32, 0, TAU);
  ctx.fill();
  ctx.fillStyle = p[3];
  ctx.beginPath();
  ctx.arc(x - r * 0.42, cy - r * 0.4, r * 0.17, 0, TAU);
  ctx.arc(x - r * 0.16, cy - r * 0.54, r * 0.1, 0, TAU);
  ctx.fill();
  ctx.restore();
  // 树干根部树池
  ctx.fillStyle = '#cbb894';
  ctx.beginPath();
  ctx.ellipse(x, 756, 22, 5.4, 0, 0, TAU);
  ctx.fill();
}

function drawLamp(ctx, x, state) {
  ctx.save();
  ctx.strokeStyle = '#2f4a70';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, 754);
  ctx.lineTo(x, 448);
  ctx.quadraticCurveTo(x, 424, x + 26, 424);
  ctx.lineTo(x + 40, 424);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(130,190,240,0.65)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 1.4, 750);
  ctx.lineTo(x - 1.4, 450);
  ctx.stroke();
  ctx.fillStyle = '#ffe28a';
  rrect(ctx, x + 32, 418, 28, 11, 5.5);
  ctx.fill();
  ctx.strokeStyle = '#2f4a70';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  const pulse = 0.12 + 0.05 * Math.sin(state.t * 2 + x);
  ctx.fillStyle = 'rgba(255,232,150,' + pulse.toFixed(3) + ')';
  ctx.beginPath();
  ctx.arc(x + 46, 432, 36, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawTrafficLight(ctx, x, state) {
  ctx.save();
  // 杆
  ctx.fillStyle = '#2d4568';
  rrect(ctx, x - 3.4, 330, 6.8, 426, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(150,205,250,0.5)';
  ctx.fillRect(x - 2, 336, 1.6, 414);
  // 灯箱
  ctx.fillStyle = '#1c2f4e';
  rrect(ctx, x - 15, 292, 30, 84, 9);
  ctx.fill();
  ctx.strokeStyle = '#e8f5ff';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  const lamps = [[310, '#ff5f6d', false], [334, '#ffd166', false], [358, '#37e6a7', true]];
  for (const [ly, col, on] of lamps) {
    ctx.beginPath();
    ctx.arc(x, ly, 8.6, 0, TAU);
    ctx.fillStyle = on ? col : '#33465f';
    ctx.fill();
    if (on) {
      const k = 0.55 + 0.35 * Math.sin(state.t * 4.2);
      ctx.strokeStyle = 'rgba(55,230,167,' + (0.4 + 0.3 * k).toFixed(2) + ')';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(x, ly, 11.5, 0, TAU);
      ctx.stroke();
    }
  }
  // 遮光小檐
  ctx.fillStyle = '#2d4568';
  rrect(ctx, x - 19, 283, 38, 8, 4);
  ctx.fill();
  ctx.restore();
}

function drawBench(ctx, x) {
  ctx.save();
  ctx.fillStyle = '#8fa9cc';
  rrect(ctx, x, 706, 64, 7, 3);
  ctx.fill();
  rrect(ctx, x, 690, 64, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#3d5a84';
  ctx.fillRect(x + 6, 713, 5, 41);
  ctx.fillRect(x + 53, 713, 5, 41);
  ctx.restore();
}

function drawHydrant(ctx, x) {
  ctx.save();
  ctx.fillStyle = '#ff5a6e';
  rrect(ctx, x - 6.5, 728, 13, 26, 4);
  ctx.fill();
  rrect(ctx, x - 9, 732, 18, 5, 2.5);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, 726, 6.5, Math.PI, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(x - 3.4, 733, 2.4, 16);
  ctx.restore();
}

function drawMid(ctx, state) {
  // 店铺按顺序，前面的遮住后面的
  for (let i = 0; i < SHOPS.length; i += 1) drawShop(ctx, SHOPS[i], i, state);
  // 橱窗与街道之间的细节
  for (const x of LAMPS) drawLamp(ctx, x, state);
  drawTrafficLight(ctx, 742, state);
  drawTrafficLight(ctx, -40, state);
  drawBench(ctx, 452);
  drawHydrant(ctx, 318);
  for (const tr of TREES) drawTree(ctx, tr, state);
}

/* ------------------------------------------------------------------ */
/* 路面（1.0× 跟拍）：人行道 + 沥青 + 标线 + 斑马线                        */
/* ------------------------------------------------------------------ */

function drawRoad(ctx, state) {
  const t = state.t;
  const L = STREET;
  // 人行道
  ctx.fillStyle = '#f2e8d4';
  ctx.fillRect(-720, L.sidewalkTop, 2440, 52);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(-720, L.sidewalkTop, 2440, 4);
  // 人行道砖缝
  ctx.fillStyle = 'rgba(160,140,108,0.32)';
  for (let x = -720; x < 1720; x += 84) ctx.fillRect(x, L.sidewalkTop + 4, 1.6, 46);
  ctx.fillStyle = 'rgba(160,140,108,0.22)';
  for (let x = -720; x < 1720; x += 42) ctx.fillRect(x + 6, L.sidewalkTop + 28, 30, 1.4);
  // 路缘石
  ctx.fillStyle = '#d8c9ad';
  ctx.fillRect(-720, 790, 2440, 12);
  ctx.fillStyle = 'rgba(40,54,86,0.25)';
  ctx.fillRect(-720, 800, 2440, 5);

  // 沥青路面
  bandedVertical(ctx, -720, L.roadTop, 2440, 210, [
    [0, [55, 70, 98]], [0.35, [44, 57, 82]], [0.72, [33, 43, 64]], [1, [24, 32, 50]],
  ], 46);

  // 黄色路缘线
  ctx.fillStyle = 'rgba(255,214,102,0.92)';
  ctx.fillRect(-720, 812, 2440, 6);
  ctx.fillStyle = 'rgba(20,30,50,0.2)';
  ctx.fillRect(-720, 818, 2440, 2);

  // 路面颗粒
  for (let i = 0; i < ROAD_SPECKS.length; i += 1) {
    const sp = ROAD_SPECKS[i];
    ctx.fillStyle = sp.light ? 'rgba(220,235,255,' + sp.a.toFixed(3) + ')' : 'rgba(8,14,26,' + (sp.a + 0.08).toFixed(3) + ')';
    ctx.fillRect(sp.x, sp.y, sp.w, sp.h);
  }

  // 斑马线（世界 x 830..1046，红灯前的一小段人行横道）
  ctx.save();
  for (let i = 0; i < 6; i += 1) {
    const bx = 842 + i * 36;
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.beginPath();
    ctx.moveTo(bx, 824);
    ctx.lineTo(bx + 21, 824);
    ctx.lineTo(bx + 30, 1004);
    ctx.lineTo(bx + 2, 1004);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 白色车道虚线（随世界滚动）
  ctx.fillStyle = 'rgba(255,255,255,0.56)';
  for (let x = -640; x < 1700; x += 176) {
    rrect(ctx, x, 902, 92, 9, 4.5);
    ctx.fill();
  }

  // 井盖
  ctx.save();
  ctx.translate(610, 940);
  ctx.fillStyle = 'rgba(20,30,50,0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 2, 38, 11, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,175,215,0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, 34, 9.4, 0, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150,175,215,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 23, 6.2, 0, 0, TAU);
  ctx.stroke();
  ctx.restore();

  // 底部渐暗（让底部文字/进度条更清楚，用纯色 alpha 色带）
  for (let i = 0; i < 14; i += 1) {
    const aa = 0.52 * Math.pow((i + 0.5) / 14, 1.3);
    ctx.fillStyle = 'rgba(8,14,30,' + aa.toFixed(3) + ')';
    ctx.fillRect(180, 790 + i * 15, 640, 16);
  }
}

/* ------------------------------------------------------------------ */
/* 入口                                                                 */
/* ------------------------------------------------------------------ */

/**
 * 在已经进入跟拍相机变换（位移/旋转/呼吸缩放）的 ctx 中绘制，调用方负责裁剪到 PHONE。
 * state：{ t: local 秒, cam: 舞台 dx（逻辑 px）, ... }
 */
export function drawStreetBackdrop(ctx, state) {
  drawSky(ctx);
  ctx.save();
  try {
    ctx.translate(state.cam * CAM_FACTORS.far, 0);
    drawFarCity(ctx, state);
  } finally { ctx.restore(); }
  ctx.save();
  try {
    ctx.translate(state.cam * CAM_FACTORS.mid, 0);
    drawMid(ctx, state);
  } finally { ctx.restore(); }
  ctx.save();
  try {
    ctx.translate(state.cam * CAM_FACTORS.road, 0);
    drawRoad(ctx, state);
  } finally { ctx.restore(); }
}
