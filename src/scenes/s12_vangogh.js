/**
 * s12 梵高《星月夜》 Van Gogh: The Starry Night（1889）
 * 深蓝夜空、钴蓝/靛青旋转星云、铬黄星环与月晕、起伏山峦与教堂村庄、火焰般柏树、
 * 蓝黄短笔触流动的乡间小路；鹈鹕与单车全部由顺形体方向的厚涂短笔触堆叠而成。
 * 巨大的星云漩涡、星与月以 pose.wheelAngle 为唯一时钟，按 SKY_SYNC 驱动到与车轮
 * “看起来同频同速”（见常量注释）；bar2（本地 2.0–4.0s）的「同频共振环」仍直接随轮角旋转。
 */
import * as kit from '../kit/index.js';
import {
  computePose, bodyPath, headPath, wingPath, tailPath, pouchPath,
  upperBillPath, lowerBillPath, featherPath, spokeSegments,
} from '../rig/index.js';

const { TAU, clamp, lerp, smoothstep, seededRandom, window01 } = kit;
const { getCached, drawText, traceSmooth, roundRectPath } = kit;

const LEFT = -3500 / 9;
const WIDTH = 16000 / 9;
const OUT = '#102949';
// 可见同速齿轮比：车轮严格无打滑 ω = v / R = 296.296…/94 ≈ 3.1521 rad/s，30fps 下轮角
// 每帧走 6.020°，小于 16 辐条对称周期（22.5°）的一半 → 成片里看到的就是 +6.020°/帧
// （旧版 2.6×th 的 31.2°/帧混叠已不存在）。主旋涡为 4 条旋臂（90° 周期），按同一角速度
// 驱动（SKY_SYNC = 1）→ 可见角位移同为 +6.020°/帧，与车轮 1:1 同向同频。
// 车轮、sync rings（drawSyncRings）与车轮光晕不乘此系数，直接跟 pose.wheelAngle。
const SKY_SYNC = 1;
// 独立远景（天空天幕/星云/星/月）的屏幕速度 = SKY_PARALLAX × SCROLL_SPEED。
// 在舞台 translate(dx) 坐标系里叠加 skyShift = -dx * (1 - SKY_PARALLAX)（f=0.42 时约 ±490px）。
const SKY_PARALLAX = 0.42;
// 天幕画布向两侧额外出血，保证视差偏移后任意 local 的天空层仍覆盖可见舞台，绝不露黑边。
const SKY_BLEED = 640;
const SKY_LEFT = LEFT - SKY_BLEED;
const SKY_RIGHT = LEFT + WIDTH + SKY_BLEED;
const SKY_W = SKY_RIGHT - SKY_LEFT;

// ============================================================ 基础笔触工具
function qstroke(g, x, y, ang, len, w, col, bend = 0) {
  const hx = Math.cos(ang) * len * 0.5, hy = Math.sin(ang) * len * 0.5;
  const nx = -Math.sin(ang), ny = Math.cos(ang);
  g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - hx, y - hy); g.quadraticCurveTo(x + nx * bend, y + ny * bend, x + hx, y + hy); g.stroke();
}
function ribbonPoly(pts, widths) {
  const left = [], right = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
    let dx = c[0] - a[0], dy = c[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const w = widths[i] / 2;
    left.push([p[0] - dy * w, p[1] + dx * w]); right.push([p[0] + dy * w, p[1] - dx * w]);
  }
  return left.concat(right.reverse());
}
function sample3(pts, u) {
  const seg = u < 0.5 ? 0 : 1;
  const t = u < 0.5 ? u * 2 : (u - 0.5) * 2;
  const a = pts[seg], b = pts[seg + 1];
  return { x: lerp(a[0], b[0], t), y: lerp(a[1], b[1], t), ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
}
function sampleNeck(points, u) {
  const f = clamp(u, 0, 0.9999) * (points.length - 1);
  const i = Math.floor(f), t = f - i;
  const a = points[i], b = points[i + 1];
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), ang: Math.atan2(b.y - a.y, b.x - a.x), w: lerp(a.w, b.w, t) };
}
function quadPoint(f, u) {
  const v = 1 - u;
  const cx = f.ctrlTop[0], cy = f.ctrlTop[1];
  return {
    x: v * v * f.root[0] + 2 * v * u * cx + u * u * f.tip[0],
    y: v * v * f.root[1] + 2 * v * u * cy + u * u * f.tip[1],
    ang: Math.atan2(2 * v * (cy - f.root[1]) + 2 * u * (f.tip[1] - cy), 2 * v * (cx - f.root[0]) + 2 * u * (f.tip[0] - cx)),
  };
}

// ============================================================ 夜空底、山峦、村庄、路（缓存）
function paintSkyBase(g) {
  const bg = g.createLinearGradient(0, 0, 0, 820);
  bg.addColorStop(0, '#0b2142'); bg.addColorStop(0.25, '#12305b'); bg.addColorStop(0.5, '#1b4273');
  bg.addColorStop(0.72, '#285683'); bg.addColorStop(0.9, '#356884'); bg.addColorStop(1, '#29536e');
  g.fillStyle = bg; g.fillRect(SKY_LEFT, 0, SKY_W, 820);
  const r = seededRandom(188901);
  const bands = [[64, 30, 0.008, 0.4], [150, 38, 0.0066, 2.2], [262, 34, 0.0074, 4.0], [372, 32, 0.0088, 1.3], [468, 26, 0.0102, 3.4], [556, 18, 0.0118, 0.8]];
  for (let b = 0; b < bands.length; b++) {
    const [by, amp, fq, ph] = bands[b];
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      for (let x = SKY_LEFT; x <= SKY_RIGHT + 24; x += 44) {
        const yy = by + (k - 1.5) * 22 + amp * Math.sin(x * fq + ph + k * 0.3);
        if (x === SKY_LEFT) g.moveTo(x, yy); else g.lineTo(x, yy);
      }
      g.strokeStyle = ['rgba(16,40,74,0.62)', 'rgba(52,100,140,0.45)', 'rgba(104,155,187,0.4)', 'rgba(166,204,215,0.22)'][k];
      g.lineWidth = 8.5 - k * 1.4; g.lineCap = 'round'; g.stroke();
    }
    for (let i = 0; i < 130; i++) {
      const x = SKY_LEFT + r() * SKY_W;
      const yy = by + amp * Math.sin(x * fq + ph) + (r() - 0.5) * 96;
      const slope = amp * fq * Math.cos(x * fq + ph);
      const ang = Math.atan2(slope, 1) + (r() - 0.5) * 0.3;
      const q = r(); let col;
      if (q < 0.3) col = '#1b4574'; else if (q < 0.55) col = '#2a5c8d'; else if (q < 0.74) col = '#3f79a5';
      else if (q < 0.87) col = '#6da1c1'; else if (q < 0.95) col = '#a6cbd6'; else col = '#e3e7c8';
      qstroke(g, x, yy, ang, 14 + r() * 26, 4.5 + r() * 4.5, col, (r() - 0.5) * 12);
    }
  }
  // 远处细小星子
  for (let i = 0; i < 30; i++) {
    const x = SKY_LEFT + r() * SKY_W, y = 24 + r() * 520;
    g.fillStyle = 'rgba(246,224,140,' + (0.45 + r() * 0.45).toFixed(3) + ')';
    g.beginPath(); g.arc(x, y, 1.6 + r() * 2.4, 0, TAU); g.fill();
  }
}

const RIDGE = [[LEFT, 640], [-280, 602], [-150, 626], [-20, 590], [96, 620], [205, 592], [300, 628], [420, 640], [520, 614], [640, 634], [760, 606], [870, 630], [965, 606], [1080, 580], [1185, 612], [1285, 590], [1389, 620]];
function ridgeAt(x) {
  for (let i = 0; i < RIDGE.length - 1; i++) {
    const a = RIDGE[i], b = RIDGE[i + 1];
    if (x >= a[0] && x <= b[0]) return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
  }
  return 620;
}
const HILL = [[LEFT, 700], [-260, 676], [-80, 694], [90, 676], [260, 698], [430, 682], [600, 700], [780, 684], [940, 706], [1100, 688], [1270, 700], [1389, 682]];
function hillAt(x) {
  for (let i = 0; i < HILL.length - 1; i++) {
    const a = HILL[i], b = HILL[i + 1];
    if (x >= a[0] && x <= b[0]) return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
  }
  return 695;
}

function paintMountains(g) {
  const r = seededRandom(4477);
  // 远脊
  g.beginPath(); g.moveTo(RIDGE[0][0], RIDGE[0][1]); traceSmooth(g, RIDGE, false, 0.42);
  g.lineTo(LEFT + WIDTH, 820); g.lineTo(LEFT, 820); g.closePath();
  const mg = g.createLinearGradient(0, 580, 0, 810);
  mg.addColorStop(0, '#2d5e88'); mg.addColorStop(0.45, '#214a76'); mg.addColorStop(1, '#16385f');
  g.fillStyle = mg; g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 170; i++) {
    const x = LEFT + r() * WIDTH; const y = ridgeAt(x) + 7 + r() * 125;
    const slope = (ridgeAt(x + 14) - ridgeAt(x - 14)) / 28;
    const ang = Math.atan2(slope, 1) + (r() - 0.5) * 0.3;
    const cols = ['#1c446e', '#28577f', '#3a6f93', '#548cab', '#7aabc1', '#b9d2d1', '#163a61'];
    qstroke(g, x, y, ang, 15 + r() * 26, 5 + r() * 4.5, cols[Math.floor(r() * cols.length)], (r() - 0.5) * 12);
  }
  // 山脊高光短笔
  for (let x = LEFT + 8; x < LEFT + WIDTH; x += 22) {
    const y = ridgeAt(x); const slope = (ridgeAt(x + 14) - ridgeAt(x - 14)) / 28;
    qstroke(g, x, y - 2 + (r() - 0.5) * 4, Math.atan2(slope, 1) + (r() - 0.5) * 0.18, 16 + r() * 10, 4.6 + r() * 2.4,
      ['#7fb0c8', '#9ec3d2', '#578ba9', '#e0dca8'][Math.floor(r() * 4)], (r() - 0.5) * 8);
  }
  g.restore();
  // 近丘
  g.beginPath(); g.moveTo(HILL[0][0], HILL[0][1]); traceSmooth(g, HILL, false, 0.42);
  g.lineTo(LEFT + WIDTH, 822); g.lineTo(LEFT, 822); g.closePath();
  const hg = g.createLinearGradient(0, 674, 0, 822);
  hg.addColorStop(0, '#1b3f68'); hg.addColorStop(1, '#102c50');
  g.fillStyle = hg; g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 120; i++) {
    const x = LEFT + r() * WIDTH; const y = hillAt(x) + 6 + r() * 80;
    const slope = (hillAt(x + 14) - hillAt(x - 14)) / 28;
    const cols = ['#13345a', '#1d456c', '#2b5980', '#3d7192', '#5a8fa6', '#2a5a55', '#7a8f5a'];
    qstroke(g, x, y, Math.atan2(slope, 1) + (r() - 0.5) * 0.35, 14 + r() * 24, 5 + r() * 4.2, cols[Math.floor(r() * cols.length)], (r() - 0.5) * 10);
  }
  g.restore();
}

function litWindow(g, x, y, w, h, r) {
  g.fillStyle = '#f6cc46'; g.fillRect(x, y, w, h);
  g.fillStyle = '#fff1a2'; g.fillRect(x + 1, y + 1, w - 2, h * 0.45);
  g.strokeStyle = '#6a3c1b'; g.lineWidth = 1.6; g.strokeRect(x, y, w, h);
  qstroke(g, x + w / 2, y - 4, 0, 7, 2.4, '#ffe573', 0);
  qstroke(g, x + w / 2, y + h + 4, 0, 7, 2.4, '#f2c13e', 0);
}

function drawHouse(g, x, w, base, h, seed, roofWarm) {
  const r = seededRandom(seed);
  const top = base - h;
  const roofH = 22 + h * 0.34;
  // 墙
  g.fillStyle = ['#122f52', '#16375c', '#0f2948', '#1a3b5e'][seed % 4]; g.fillRect(x, top, w, h);
  g.save(); g.beginPath(); g.rect(x, top, w, h); g.clip();
  for (let i = 0; i < 7; i++) qstroke(g, x + r() * w, top + r() * h, Math.PI / 2 + (r() - 0.5) * 0.4, 8 + r() * 12, 2.4 + r() * 2, ['#254e75', '#3b6a8d', '#1b3b5e', '#6f96aa'][Math.floor(r() * 4)], 0);
  g.restore();
  g.strokeStyle = '#0a1c34'; g.lineWidth = 2.4; g.strokeRect(x, top, w, h);
  // 屋顶
  const ry = top - roofH;
  g.beginPath(); g.moveTo(x - 6, top); g.lineTo(x + w * 0.5, ry); g.lineTo(x + w + 6, top); g.closePath();
  g.fillStyle = roofWarm ? '#4a3b2b' : '#0c2341'; g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 12; i++) {
    const u = r(); const side = r() < 0.5 ? 0 : 1;
    const sx = side ? x + w * 0.5 + (u * (w * 0.5 + 6)) : x - 6 + u * (w * 0.5 + 6);
    const sy = side ? ry + u * roofH : ry + u * roofH;
    qstroke(g, (x + sx) / 2 + (r() - 0.5) * w * 0.2, (ry + sy) / 2 + r() * 6, side ? 0.55 : Math.PI - 0.55, 10 + r() * 14, 3 + r() * 2.6,
      roofWarm ? ['#6c5638', '#8a6f44', '#c79b4a'][Math.floor(r() * 3)] : ['#234c72', '#3f7094', '#5b8ca9', '#183b60'][Math.floor(r() * 4)], 2);
  }
  g.restore();
  g.strokeStyle = '#0a1d36'; g.lineWidth = 2.8; g.lineJoin = 'round'; g.stroke();
  // 烟囱
  if (r() > 0.45) { g.fillStyle = '#0c203b'; g.fillRect(x + w * 0.68, ry + roofH * 0.2, 7, roofH * 0.6); }
  // 亮窗
  const nwin = 1 + Math.floor(r() * 3);
  for (let i = 0; i < nwin; i++) {
    const ww = 6 + r() * 4, wh = 7 + r() * 5;
    litWindow(g, x + 6 + r() * (w - 20 - ww), top + 8 + r() * Math.max(4, h - wh - 18), ww, wh, r);
  }
  // 门
  const dx = x + 5 + r() * (w - 18);
  g.fillStyle = '#0a1a31'; g.fillRect(dx, base - 15, 9, 15);
}

function paintVillage(g) {
  const r = seededRandom(6003);
  // 右远处小聚落
  drawHouse(g, 1228, 54, 790, 42, 21, false);
  drawHouse(g, 1290, 66, 790, 54, 22, true);
  drawHouse(g, 1360, 46, 790, 38, 23, false);
  // 主村落
  const hs = [[-335, 64, 50, 7, false], [-262, 68, 62, 8, true], [-184, 60, 44, 9, false], [-116, 68, 56, 10, true], [-40, 58, 48, 11, false], [128, 74, 60, 12, false], [210, 84, 52, 13, true], [300, 62, 44, 14, false], [368, 54, 36, 15, false]];
  // 教堂（钟楼 + 尖顶 + 十字）
  const cx = 72;
  g.fillStyle = '#0f2949'; g.fillRect(cx - 27, 640, 54, 150);
  g.strokeStyle = '#0a1c34'; g.lineWidth = 2.8; g.strokeRect(cx - 27, 640, 54, 150);
  g.save(); g.beginPath(); g.rect(cx - 27, 640, 54, 150); g.clip();
  for (let i = 0; i < 14; i++) qstroke(g, cx - 22 + r() * 44, 646 + r() * 130, Math.PI / 2 + (r() - 0.5) * 0.25, 9 + r() * 16, 3 + r() * 2.4, ['#285a82', '#3c7497', '#1a3c62', '#6b9cb4'][i % 4], 0);
  g.restore();
  // 教堂中殿
  drawHouse(g, 96, 62, 790, 66, 31, false);
  // 尖顶
  g.beginPath(); g.moveTo(cx - 34, 646); g.lineTo(cx, 512); g.lineTo(cx + 34, 646); g.closePath();
  g.fillStyle = '#0c2342'; g.fill(); g.strokeStyle = '#0a1c34'; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
  g.save(); g.clip();
  for (let i = 0; i < 12; i++) { const u = r(); qstroke(g, cx - 22 + u * 44, 642 - u * 60, -Math.PI / 2 + 0.3, 12 + r() * 12, 3 + r() * 2.2, ['#2e6089', '#4a84a4', '#1c456d'][i % 3], 2); }
  g.restore();
  // 十字
  g.strokeStyle = '#f2c94a'; g.lineWidth = 3.4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx, 514); g.lineTo(cx, 492); g.moveTo(cx - 7, 501); g.lineTo(cx + 7, 501); g.stroke();
  // 钟楼亮窗
  litWindow(g, cx - 7, 684, 14, 30, r);
  litWindow(g, cx - 4, 648, 8, 14, r);
  // 民居
  for (const [x, w, h, sd, warm] of hs) drawHouse(g, x, w, 790, h, sd, warm);
  // 房屋间的深色树丛 / 篱笆
  for (let i = 0; i < 30; i++) {
    const x = LEFT + r() * WIDTH; const y = 742 + r() * 46;
    qstroke(g, x, y, -1.2 + r() * 2.4, 10 + r() * 16, 4 + r() * 3, ['#0d2940', '#143f4e', '#1d4c4a', '#0d2238'][i % 4], (r() - 0.5) * 12);
  }
  // 村前田野：蓝绿与金黄短笔
  for (let i = 0; i < 90; i++) {
    const x = LEFT + r() * WIDTH; const y = 776 + r() * 16;
    qstroke(g, x, y, (r() - 0.5) * 0.5, 12 + r() * 20, 4.4 + r() * 3.6, ['#1d4a4a', '#2e6151', '#6f8a4a', '#b79a3c', '#d9b146', '#173a5e', '#3a6b8a'][i % 7], (r() - 0.5) * 8);
  }
}

function paintRoad(g) {
  const top = [[LEFT, 795], [-260, 790], [-60, 798], [160, 792], [360, 798], [560, 792], [760, 798], [960, 792], [1160, 798], [1389, 794]];
  g.beginPath(); g.moveTo(top[0][0], top[0][1]); traceSmooth(g, top, false, 0.4);
  g.lineTo(LEFT + WIDTH, 1000); g.lineTo(LEFT, 1000); g.closePath();
  const rg = g.createLinearGradient(0, 790, 0, 1000);
  rg.addColorStop(0, '#1c406a'); rg.addColorStop(0.5, '#153459'); rg.addColorStop(1, '#0c2144');
  g.fillStyle = rg; g.fill();
  g.save(); g.clip();
  const r = seededRandom(8812);
  for (let row = 0; row < 9; row++) {
    const y0 = 808 + row * 23;
    for (let i = 0; i < 58; i++) {
      const x = LEFT + r() * WIDTH;
      const yy = y0 + Math.sin(x * 0.011 + row * 1.2) * 8 + (r() - 0.5) * 10;
      const slope = Math.cos(x * 0.011 + row * 1.2) * 8 * 0.011;
      const ang = Math.atan2(slope, 1) + (r() - 0.5) * 0.22;
      const q = r(); let col;
      if (row < 3) col = q < 0.35 ? '#204a78' : q < 0.62 ? '#2f6494' : q < 0.8 ? '#4d89b0' : q < 0.92 ? '#84b5c8' : '#dfe3c4';
      else col = q < 0.3 ? '#163960' : q < 0.52 ? '#23527f' : q < 0.7 ? '#3b759d' : q < 0.82 ? '#6fa3bd' : q < 0.9 ? '#c7d9d3' : q < 0.97 ? '#f0d056' : '#f5e59a';
      qstroke(g, x, yy, ang, 14 + r() * 26, 4.5 + r() * 4.2, col, (r() - 0.5) * 8);
    }
  }
  // 车轮下的旋转流纹
  for (let i = 0; i < 80; i++) {
    const a = r() * TAU * 2.0; const rr = 1 - r() * 0.9;
    const ex = 500 + Math.cos(a) * (58 + rr * 235), ey = 882 + Math.sin(a) * (14 + rr * 62);
    const tang = Math.atan2(Math.cos(a) * (14 + rr * 62), -Math.sin(a) * (58 + rr * 235));
    const q = r();
    const col = q < 0.35 ? '#1a416e' : q < 0.6 ? '#2b5f8e' : q < 0.8 ? '#5490b1' : q < 0.92 ? '#a5c8d1' : q < 0.98 ? '#f1cf4e' : '#f6e797';
    qstroke(g, ex, ey, tang, 14 + r() * 20, 5 + r() * 3.5, col, (r() - 0.5) * 6);
  }
  g.restore();
  // 路肩的粗糙笔触
  for (let x = LEFT; x < LEFT + WIDTH; x += 30) {
    const y = 796 + Math.sin(x * 0.017) * 3;
    qstroke(g, x, y, 0.05, 30, 6, ((x / 30) | 0) % 3 ? '#0b2342' : '#2f5d83', 1.5);
  }
  for (let x = LEFT; x < LEFT + WIDTH; x += 46) {
    qstroke(g, x, 800 + Math.sin(x * 0.02) * 2, 0.04, 20, 4.2, ((x / 46) | 0) % 2 ? '#6ea4bd' : '#e3cf5a', 1);
  }
}

// 天空天幕（独立远景层，带左右出血，随慢速视差平移）
function getSky() {
  return getCached('s12_sky_v6', Math.round(SKY_W), 820, (g) => {
    g.save(); g.translate(-SKY_LEFT, 0);
    paintSkyBase(g);
    g.restore();
  });
}
// 山峦/村庄/道路（中景与路面，1.0× 绑定世界坐标，不参与视差）
function getBackground() {
  return getCached('s12_terrain_v6', 1778, 1000, (g) => {
    g.save(); g.translate(-LEFT, 0);
    paintMountains(g); paintVillage(g); paintRoad(g);
    g.restore();
  });
}

// ============================================================ 旋转的星云、星环、月晕（缓存精灵）
function getVortex() {
  return getCached('s12_vortex_v5', 600, 600, (g, w, h) => {
    const cx = w / 2, cy = h / 2; const r = seededRandom(18890);
    const gl = g.createRadialGradient(cx, cy, 10, cx, cy, 292);
    gl.addColorStop(0, 'rgba(240,224,150,0.24)'); gl.addColorStop(0.4, 'rgba(100,160,200,0.10)'); gl.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gl; g.fillRect(0, 0, w, h);
    // 四条螺旋臂，短笔触沿弧线排列
    for (let arm = 0; arm < 4; arm++) {
      const armOff = arm * TAU / 4 + 0.25;
      for (let i = 0; i < 195; i++) {
        const u = Math.pow(r(), 0.82);
        const rad = 24 + u * 222 + (r() - 0.5) * 28;
        const a0 = armOff + u * 1.25 * TAU + 0.15 * Math.sin(u * 7 + arm);
        const aa = a0 + (r() - 0.5) * 0.2;
        const q = r(); let col;
        if (rad < 52) col = q < 0.35 ? '#fff3a6' : q < 0.7 ? '#f8d24a' : '#e7b33a';
        else if (rad < 104) col = q < 0.35 ? '#f1e6b2' : q < 0.62 ? '#cfe3d9' : q < 0.82 ? '#99c5d3' : '#6ca0c0';
        else if (rad < 170) col = q < 0.3 ? '#8ab9d0' : q < 0.6 ? '#5b94b8' : q < 0.82 ? '#3e79a5' : '#2b5f91';
        else col = q < 0.3 ? '#2a5a88' : q < 0.62 ? '#1e4775' : q < 0.85 ? '#173a62' : '#123158';
        const ww = 4.5 + r() * 3.4;
        const len = 10 + r() * 21; const dAng = len / rad;
        g.strokeStyle = col; g.lineWidth = ww; g.lineCap = 'round';
        g.beginPath(); g.arc(cx, cy, rad, aa, aa + dAng); g.stroke();
      }
    }
    // 核心亮点与卷曲
    for (let k = 0; k < 4; k++) {
      g.beginPath(); g.arc(cx, cy, 9 + k * 8, 0.3 + k * 0.5, 2.7 + k * 1.65);
      g.strokeStyle = ['#fff5b8', '#f9d54c', '#f2e5aa', '#ffe178'][k]; g.lineWidth = 8 - k * 1.3; g.lineCap = 'round'; g.stroke();
    }
    g.beginPath(); g.arc(cx + 4, cy - 3, 5.5, 0, TAU); g.fillStyle = '#fff3b0'; g.fill();
    // 明黄星环（随时间旋转）
    const rings = [[256, ['#f3cd48', '#ffe473', '#e3ab36'], 64, 5.2], [241, ['#c7dcd4', '#f0e7b6', '#8bb7ce'], 56, 4.2], [270, ['#f7d956', '#f1c13c', '#fff0a0'], 44, 3.6]];
    for (const [R, cols, n, ww] of rings) {
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * TAU + r() * 0.03; const dA = (TAU / n) * (0.52 + r() * 0.32);
        g.beginPath(); g.arc(cx, cy, R + (r() - 0.5) * 4, a0, a0 + dA);
        g.strokeStyle = cols[i % cols.length]; g.lineWidth = ww * (0.8 + r() * 0.5); g.lineCap = 'round'; g.stroke();
      }
    }
    // 向右飘散的风尾
    for (let i = 0; i < 32; i++) {
      const sx = cx + 190 + r() * 95, sy = cy - 60 + (r() - 0.5) * 130;
      qstroke(g, sx, sy, (r() - 0.5) * 0.5, 20 + r() * 30, 4.5 + r() * 3.6, ['#6ea2c2', '#3f7aa7', '#2a5e90', '#c3dada'][i % 4], (r() - 0.5) * 12);
    }
  });
}

function getStar(variant) {
  return getCached('s12_star_v5_' + variant, 240, 240, (g, w, h) => {
    const c = w / 2; const r = seededRandom(5000 + variant * 77);
    const rings = [[24, 8, ['#ffe566', '#fff2a0'], 0], [37, 12, ['#ffe36a', '#f8d24a'], 0.4], [50, 16, ['#f4e9b0', '#fff0a0'], 0.1], [64, 20, ['#d4e4d8', '#b3d3d8'], 0.5], [80, 24, ['#93c0d3', '#6fa2c2'], 0.3], [97, 28, ['#548cb5', '#3f79a5'], 0.2], [113, 30, ['#2f608f', '#285785'], 0.7]];
    for (const [R, n, cols, off] of rings) {
      for (let i = 0; i < n; i++) {
        const a = off + (i / n) * TAU + r() * 0.08; const d = (TAU / n) * (0.5 + r() * 0.35);
        const rr = R + (r() - 0.5) * 3.4;
        g.strokeStyle = cols[i % cols.length]; g.lineWidth = (variant === 2 ? 3.8 : 4.6) + r() * 1.6; g.lineCap = 'round';
        g.beginPath(); g.arc(c, c, rr, a, a + d); g.stroke();
      }
    }
    g.fillStyle = '#ffe15a'; g.beginPath(); g.arc(c, c, 19, 0, TAU); g.fill();
    g.fillStyle = '#fff4b0'; g.beginPath(); g.arc(c - 2, c - 1, 11, 0, TAU); g.fill();
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + r() * 0.2; g.strokeStyle = '#fff1a0'; g.lineWidth = 4.2; g.beginPath(); g.arc(c, c, 29, a, a + 0.55); g.stroke(); }
    for (let i = 0; i < 9; i++) { const a = r() * TAU, rr = 30 + r() * 70; g.fillStyle = 'rgba(255,245,190,0.8)'; g.beginPath(); g.arc(c + Math.cos(a) * rr, c + Math.sin(a) * rr, 1.6 + r() * 1.4, 0, TAU); g.fill(); }
  });
}

function getMoon() {
  return getCached('s12_moon_v4', 360, 360, (g, w, h) => {
    const c = w / 2; const r = seededRandom(310);
    const rings = [[76, 20, ['#fff09a', '#f8d44c']], [92, 26, ['#f8dc62', '#f2c53e']], [108, 30, ['#f1e4a4', '#fff0a8']], [125, 34, ['#bcd9d6', '#9bc8d4']], [142, 36, ['#79abc9', '#5d95bc']], [158, 38, ['#3f77a5', '#2c5f91']]];
    for (const [R, n, cols] of rings) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + r() * 0.06; const d = (TAU / n) * (0.5 + r() * 0.34);
        g.strokeStyle = cols[i % cols.length]; g.lineWidth = 5 + r() * 2.4; g.lineCap = 'round';
        g.beginPath(); g.arc(c, c, R + (r() - 0.5) * 4, a, a + d); g.stroke();
      }
    }
    // 新月
    g.fillStyle = '#f7d64f'; g.beginPath(); g.arc(c, c, 60, 0, TAU); g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(c + 22, c - 18, 53, 0, TAU); g.fill();
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = '#fff3a6'; g.lineWidth = 5.5; g.lineCap = 'round';
    g.beginPath(); g.arc(c, c, 55, 2.0, 3.6); g.stroke();
    g.beginPath(); g.arc(c, c, 55, 4.3, 5.3); g.stroke();
    g.strokeStyle = '#ffe066'; g.lineWidth = 4.2;
    g.beginPath(); g.arc(c, c, 48, 2.2, 4.9); g.stroke();
    g.fillStyle = '#fff1a0'; g.beginPath(); g.arc(c - 28, c + 34, 5.4, 0, TAU); g.fill();
  });
}

function buildCypress(g, W, H, seed) {
  const r = seededRandom(seed);
  const cx0 = W / 2, baseY = H - 6, topY = 8;
  const n = 26; const left = [], right = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n; const y = baseY - (baseY - topY) * u;
    const wob = 1 + 0.16 * Math.sin(u * 9 + seed * 0.7);
    const halfw = (W * 0.46) * Math.pow(1 - u, 0.68) * wob;
    const swayX = Math.sin(u * 3.4 + seed) * W * 0.16 * Math.pow(u, 0.9);
    left.push([cx0 + swayX - halfw, y]); right.push([cx0 + swayX + halfw, y]);
  }
  const tip = [cx0 + Math.sin(3.4 + seed) * W * 0.16, topY];
  const poly = [...left, tip, ...right.slice().reverse()];
  const pth = new Path2D(); traceSmooth(pth, poly, true, 0.5);
  g.fillStyle = '#0b2225'; g.fill(pth);
  g.save(); g.clip(pth);
  const cols = ['#0a1c20', '#10322d', '#1a4434', '#24543c', '#336545', '#4e7a46', '#7c8a4e', '#1f4a55'];
  for (let i = 0; i < 180; i++) {
    const u0 = Math.pow(r(), 0.9) * 0.95; const y0 = baseY - (baseY - topY) * u0;
    const hw = (W * 0.46) * Math.pow(1 - u0, 0.68);
    const x0 = cx0 + Math.sin(u0 * 3.4 + seed) * W * 0.16 * Math.pow(u0, 0.9) + (r() - 0.5) * 2 * hw * 0.9;
    const len = 18 + r() * 40; const u1 = Math.min(1, u0 + len / (baseY - topY));
    const y1 = baseY - (baseY - topY) * u1;
    const x1 = cx0 + Math.sin(u1 * 3.4 + seed) * W * 0.16 * Math.pow(u1, 0.9) + (x0 - cx0) * 0.75 + (r() - 0.5) * 12;
    const q = r();
    const col = q < 0.28 ? cols[0] : q < 0.48 ? cols[1] : q < 0.64 ? cols[2] : q < 0.78 ? cols[3] : q < 0.87 ? cols[4] : q < 0.93 ? cols[5] : q < 0.97 ? cols[6] : cols[7];
    g.strokeStyle = col; g.lineWidth = 4.5 + r() * 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (r() - 0.5) * 14, (y0 + y1) / 2, x1, y1); g.stroke();
  }
  g.restore();
  for (let i = 0; i < 28; i++) {
    const u0 = 0.18 + r() * 0.78; const y0 = baseY - (baseY - topY) * u0;
    const hw = (W * 0.46) * Math.pow(1 - u0, 0.68); const side = r() < 0.5 ? -1 : 1;
    const x0 = cx0 + Math.sin(u0 * 3.4 + seed) * W * 0.16 * Math.pow(u0, 0.9) + side * hw * 0.8;
    const len = 16 + r() * 38;
    g.strokeStyle = ['#163c32', '#2a5c3f', '#457344', '#10302d', '#2a5c3f'][i % 5]; g.lineWidth = 4.5 + r() * 3.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + side * 10 + r() * 6, y0 - len * 0.6, x0 + side * 6 + (r() - 0.5) * 10, y0 - len); g.stroke();
  }
  for (let i = 0; i < 20; i++) {
    const u0 = 0.25 + r() * 0.65; const y0 = baseY - (baseY - topY) * u0;
    const hw = (W * 0.46) * Math.pow(1 - u0, 0.68);
    const x0 = cx0 + Math.sin(u0 * 3.4 + seed) * W * 0.16 * Math.pow(u0, 0.9) + hw * (0.25 + r() * 0.2);
    g.strokeStyle = 'rgba(126,150,76,0.62)'; g.lineWidth = 2.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + 4, y0 - 14, x0 - 2 + r() * 6, y0 - 26 - r() * 14); g.stroke();
  }
}
function getCypress(kind) {
  const sizes = { big: [320, 850, 7], med: [220, 680, 11], small: [160, 490, 13] };
  const [w, h, seed] = sizes[kind];
  return getCached('s12_cypress_' + kind + '_v3', w, h, (g) => buildCypress(g, w, h, seed));
}

const STARS = [
  { x: 772, y: 108, s: 0.86, v: 0, dir: 1, ph: 0.2 },
  { x: 862, y: 228, s: 0.5, v: 1, dir: -1, ph: 1.1 },
  { x: 1122, y: 346, s: 0.78, v: 2, dir: 1, ph: 2.0 },
  { x: 1212, y: 62, s: 0.62, v: 1, dir: -1, ph: 0.6 },
  { x: 1052, y: 512, s: 0.58, v: 0, dir: 1, ph: 2.8 },
  { x: 930, y: 470, s: 0.42, v: 2, dir: -1, ph: 1.7 },
  { x: 92, y: 268, s: 0.64, v: 1, dir: 1, ph: 0.9 },
  { x: 42, y: 472, s: 0.46, v: 2, dir: -1, ph: 2.3 },
  { x: -160, y: 140, s: 0.92, v: 0, dir: 1, ph: 1.4 },
  { x: -286, y: 382, s: 0.7, v: 1, dir: -1, ph: 0.5 },
  { x: 902, y: 614, s: 0.44, v: 2, dir: 1, ph: 1.1 },
  { x: 188, y: 392, s: 0.42, v: 0, dir: -1, ph: 1.9 },
  { x: 1200, y: 112, s: 0.5, v: 2, dir: -1, ph: 2.6 },
  { x: -70, y: 258, s: 0.5, v: 0, dir: 1, ph: 1.2 },
  { x: 124, y: 566, s: 0.38, v: 1, dir: 1, ph: 0.3 },
];

function drawStarLayer(ctx, ang, shiftX) {
  for (const st of STARS) {
    const spr = getStar(st.v);
    const size = 240 * st.s;
    ctx.save(); ctx.translate(st.x + shiftX, st.y); ctx.rotate(ang * st.dir + st.ph);
    ctx.drawImage(spr, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
}

// ============================================================ 标题卡
function drawTitle(ctx) {
  ctx.save();
  const x = 20, y = 20, w = 464, h = 152;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 6;
  roundRectPath(ctx, x, y, w, h, 12); ctx.fillStyle = 'rgba(10,29,55,0.94)'; ctx.fill();
  ctx.restore();
  // 蓝色厚涂底纹
  ctx.save(); roundRectPath(ctx, x, y, w, h, 12); ctx.clip();
  const r = seededRandom(1989);
  for (let i = 0; i < 34; i++) {
    qstroke(ctx, x + r() * w, y + r() * h, -0.25 + r() * 0.5, 26 + r() * 30, 5 + r() * 4, ['#153a63', '#1d4c78', '#0f2b50', '#284f7b'][i % 4], (r() - 0.5) * 8);
  }
  ctx.fillStyle = 'rgba(10,29,55,0.42)'; ctx.fillRect(x, y, w, h);
  ctx.restore();
  // 厚涂金边（不规则抖动的闭合笔触）
  ctx.save(); ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    const rr = seededRandom(70 + pass);
    const perim = 2 * (w + h); const n = 46;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * perim;
      let px, py, tang;
      if (a < w) { px = x + a; py = y; tang = 0; }
      else if (a < w + h) { px = x + w; py = y + (a - w); tang = Math.PI / 2; }
      else if (a < w * 2 + h) { px = x + w - (a - w - h); py = y + h; tang = Math.PI; }
      else { px = x; py = y + h - (a - w * 2 - h); tang = -Math.PI / 2; }
      qstroke(ctx, px + (pass ? 0 : 2.4), py + (pass ? 2.4 : 0), tang + (rr() - 0.5) * 0.35, perim / n * 0.8, 4.4 - pass * 1.8,
        pass ? (rr() > 0.4 ? '#ffe77e' : '#f7e29a') : (rr() > 0.35 ? '#e9b63c' : '#f5d34a'), (rr() - 0.5) * 3);
    }
  }
  ctx.restore();
  // 文字
  drawText(ctx, '梵高《星月夜》', 44, 74, { size: 47, family: 'serif', weight: 'bold', color: '#ffe36a', letterSpacing: 0.6, shadowColor: 'rgba(0,0,0,0.9)', shadowBlur: 6, shadowOffsetY: 2 });
  drawText(ctx, 'Van Gogh: The Starry Night', 46, 108, { size: 22, family: 'latinDisplay', weight: 'bold', color: '#f8f0da', letterSpacing: 0.4, shadowColor: 'rgba(0,0,0,0.7)', shadowBlur: 3, shadowOffsetY: 1 });
  drawText(ctx, '1889 年 · 圣雷米 · 布面油画', 46, 140, { size: 19, family: 'serif', weight: 'normal', color: '#ecd896', letterSpacing: 0.8 });
  // 小旋涡徽记
  ctx.save(); ctx.translate(448, 64);
  for (let k = 0; k < 4; k++) {
    ctx.strokeStyle = ['#ffe97d', '#f5d34a', '#e9b63c', '#8ab9d0'][k]; ctx.lineWidth = 4.2 - k * 0.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, 6 + k * 5.5, 0.4 + k * 0.6, 3.6 + k * 0.6); ctx.stroke();
  }
  ctx.fillStyle = '#fff1a0'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.restore();
}

// ============================================================ 厚涂主体的笔触参数（确定性）
function makeBodySpecs() {
  const r = seededRandom(1201); const a = [];
  for (let i = 0; i < 300; i++) {
    const th = r() * TAU; const rr = Math.sqrt(r()); const x = Math.cos(th) * 132 * rr, y = Math.sin(th) * 91 * rr;
    let ang = Math.atan2(91 * Math.cos(th), -132 * Math.sin(th));
    ang += (r() - 0.5) * 0.55 + 0.08;
    const len = 16 + r() * 26, w = 5 + r() * 4.2;
    const shade = clamp(0.45 + 0.5 * (Math.sin(th) * 0.75 + Math.cos(th) * 0.25) * rr, 0, 1);
    const q = r(); let col;
    if (shade > 0.66) col = q < 0.36 ? '#6f9db9' : q < 0.6 ? '#3b6b9b' : q < 0.8 ? '#9cc4d5' : '#284f7e';
    else if (shade > 0.44) col = q < 0.38 ? '#c9dcdd' : q < 0.64 ? '#eef0e1' : q < 0.82 ? '#a2c7d4' : '#f8f2dc';
    else col = q < 0.52 ? '#faf4e0' : q < 0.78 ? '#f0efd9' : '#d7e4dc';
    const hi = r() < 0.3 ? (shade > 0.5 ? '#e9f0e2' : '#ffffff') : null;
    a.push({ x, y, ang, len, w, col, bend: (r() - 0.5) * 11, hi });
  }
  for (let i = 0; i < 40; i++) {
    const th = r() * TAU, rr = Math.sqrt(r()) * 0.9;
    const x = Math.cos(th) * 132 * rr, y = Math.sin(th) * 91 * rr;
    const ang = Math.atan2(91 * Math.cos(th), -132 * Math.sin(th)) + (r() - 0.5) * 0.5;
    a.push({ x, y, ang, len: 8 + r() * 10, w: 2.6 + r() * 1.6, col: r() < 0.5 ? '#fffbe8' : '#dcebe9', bend: (r() - 0.5) * 5, hi: null });
  }
  return a;
}
const BODY_SPECS = makeBodySpecs();

const TAIL_SPECS = (() => {
  const r = seededRandom(1202); const a = [];
  const cols = ['#e9efdf', '#c1d5da', '#8cb5cb', '#3d6b96', '#f7f1dc', '#5b8eb1', '#d9e6dd'];
  for (let i = 0; i < 34; i++) a.push({ dx: -108 + r() * 112, dy: -36 + r() * 80, ang: Math.PI + (r() - 0.5) * 0.8, len: 12 + r() * 18, w: 4 + r() * 2.6, col: cols[Math.floor(r() * cols.length)], bend: (r() - 0.5) * 8 });
  return a;
})();
const NECK_SPECS = (() => {
  const r = seededRandom(1203); const a = [];
  for (let i = 0; i < 70; i++) {
    const u = r(), v = r() * 2 - 1; const q = r(); let col;
    if (v < -0.15) col = q < 0.5 ? '#faf5e1' : q < 0.8 ? '#e5ece0' : '#c6dbde';
    else col = q < 0.35 ? '#d2e1de' : q < 0.6 ? '#a6c8d6' : q < 0.82 ? '#6c9ab8' : '#3b6c9c';
    a.push({ u, v, angOff: (r() - 0.5) * 0.5, len: 9 + r() * 13, w: 3.6 + r() * 2.6, col, bend: (r() - 0.5) * 6 });
  }
  return a;
})();
const HEAD_SPECS = (() => {
  const r = seededRandom(1204); const a = [];
  const cols = ['#faf4e0', '#eef0e1', '#c9dcdd', '#a2c7d4', '#6f9db9', '#3b6b9b', '#f5f0db'];
  for (let i = 0; i < 66; i++) {
    const dx = (r() - 0.5) * 84, dy = (r() - 0.5) * 60;
    a.push({ dx, dy, ang: Math.atan2(dy - 6, dx - 8) + Math.PI / 2 + (r() - 0.5) * 0.55, len: 9 + r() * 12, w: 3.4 + r() * 2.6, col: cols[Math.floor(r() * cols.length)], bend: (r() - 0.5) * 7 });
  }
  return a;
})();
const BILL_SPECS = (() => {
  const r = seededRandom(1205); const a = [];
  const cols = ['#ffe25a', '#f5c53f', '#fff0a0', '#e5a436', '#d88a2c', '#fff5c4', '#f3b53a'];
  for (let i = 0; i < 86; i++) a.push({ u: r(), v: r() * 2 - 1, angOff: 0.14 + (r() - 0.5) * 0.5, len: 9 + r() * 14, w: 3.4 + r() * 2.4, col: cols[Math.floor(r() * cols.length)], bend: (r() - 0.5) * 7 });
  return a;
})();
const POUCH_SPECS = (() => {
  const r = seededRandom(1206); const a = [];
  const cols = ['#e7a43c', '#f4c54a', '#d27a2d', '#f7d674', '#c95e2a', '#ffe59a', '#e08e34', '#f6cf5f'];
  for (let i = 0; i < 96; i++) a.push({ u: r(), v: r() * 2 - 1, angOff: (r() - 0.5) * 0.55, len: 10 + r() * 15, w: 3.8 + r() * 2.8, col: cols[Math.floor(r() * cols.length)], bend: (r() - 0.5) * 9 });
  return a;
})();
const FARWING_SPECS = (() => {
  const r = seededRandom(1207); const a = [];
  const cols = ['#6f9ab2', '#c6d9da', '#396a94', '#e8e9d9', '#8bb5ca', '#2a5a88', '#aacbd5'];
  for (let i = 0; i < 42; i++) a.push({ dx: (r() - 0.5) * 102, dy: (r() - 0.5) * 82, angOff: (r() - 0.5) * 1.3, len: 10 + r() * 15, w: 4 + r() * 3, col: cols[Math.floor(r() * cols.length)], bend: (r() - 0.5) * 8 });
  return a;
})();
const FEATHER_SPECS = (() => {
  const r = seededRandom(1208); const out = [];
  for (let fi = 0; fi < 5; fi++) {
    const a = [];
    for (let i = 0; i < 24; i++) {
      const u = 0.05 + r() * 0.9, v = r() * 2 - 1, q = r(); let col;
      if (u > 0.7 && q < 0.42) col = q < 0.2 ? '#f2cf4b' : '#ffe37a';
      else if (u > 0.45) col = q < 0.34 ? '#bcd3d8' : q < 0.64 ? '#e8ebdf' : q < 0.86 ? '#5c8fb0' : '#33618f';
      else col = q < 0.45 ? '#fbf5df' : q < 0.78 ? '#f0efdc' : '#d3e3dc';
      a.push({ u, v, angOff: (r() - 0.5) * 0.3, len: 8 + r() * 12, w: 3 + r() * 2.2, col, bend: (r() - 0.5) * 6 });
    }
    out.push(a);
  }
  return out;
})();
const WING_SPECS = (() => {
  const r = seededRandom(1209); const a = [];
  const cols = ['#faf5e1', '#eef0e1', '#c9dcdd', '#a2c7d4', '#6f9db9', '#3b6b9b', '#f6f1dc', '#d2e3de'];
  for (let i = 0; i < 86; i++) a.push({ u: r(), v: r() * 2 - 1, angOff: (r() - 0.5) * 0.5, len: 10 + r() * 13, w: 4 + r() * 2.6, col: cols[Math.floor(r() * cols.length)], bend: (r() - 0.5) * 7 });
  return a;
})();
const LEG_COLS = ['#f2b23c', '#ffe17a', '#c9782a', '#e59b32', '#9c5122', '#f7d879'];
const LEG_COLS_FAR = ['#c1842f', '#d9b05a', '#985d24', '#b2762b', '#6c3e1c', '#d8b65e'];
const LEG_SPECS = (() => {
  const r = seededRandom(1210); const a = [];
  for (let i = 0; i < 52; i++) a.push({ u: r(), v: r() * 2 - 1, angOff: (r() - 0.5) * 0.35, len: 10 + r() * 10, w: 3.4 + r() * 2.8, col: Math.floor(r() * LEG_COLS.length), bend: (r() - 0.5) * 5 });
  return a;
})();

// ============================================================ 厚涂主体：鹈鹕与单车
function samplePtsObj(pts, u) {
  const f = clamp(u, 0, 0.9999) * (pts.length - 1);
  const i = Math.floor(f), t = f - i; const a = pts[i], b = pts[i + 1];
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), ang: Math.atan2(b.y - a.y, b.x - a.x) };
}

function drawShadowImpasto(ctx, pose) {
  const ax = pose.anchor.x, gy = pose.bike.rearHub.y + pose.bike.wheelR + 4;
  ctx.save();
  ctx.fillStyle = 'rgba(5,15,32,0.55)'; ctx.beginPath(); ctx.ellipse(ax + 4, gy + 4, 246, 20, 0, 0, TAU); ctx.fill();
  const r = seededRandom(404);
  for (let i = 0; i < 28; i++) qstroke(ctx, ax - 232 + r() * 464, gy - 10 + r() * 26, (r() - 0.5) * 0.16, 16 + r() * 32, 5 + r() * 4, ['#0a1a35', '#122a4b', '#1a3658', '#224563'][i % 4], (r() - 0.5) * 4);
  for (let i = 0; i < 12; i++) qstroke(ctx, ax - 190 + i * 34, gy + 7 + r() * 8, 0.05, 12, 3.2, 'rgba(240,206,80,0.42)', 1);
  ctx.restore();
}

function drawLegImpasto(ctx, leg, isNear) {
  const pts = [[leg.hip.x, leg.hip.y], [leg.knee.x, leg.knee.y], [leg.foot.x, leg.foot.y]];
  const midHK = [lerp(pts[0][0], pts[1][0], 0.5) + 4, lerp(pts[0][1], pts[1][1], 0.5) + 2];
  const midKF = [lerp(pts[1][0], pts[2][0], 0.5) - 2, lerp(pts[1][1], pts[2][1], 0.5)];
  const poly = ribbonPoly([pts[0], midHK, pts[1], midKF, pts[2]], [28, 25, 21, 16, 11]);
  ctx.save();
  ctx.beginPath(); traceSmooth(ctx, poly, true, 0.3); ctx.fillStyle = isNear ? '#dd9034' : '#ad6b2c'; ctx.fill();
  ctx.save(); ctx.clip();
  for (const s of LEG_SPECS) {
    const p = sample3(pts, s.u); const off = s.v * 10;
    qstroke(ctx, p.x - Math.sin(p.ang) * off, p.y + Math.cos(p.ang) * off, p.ang + s.angOff, s.len, s.w * (isNear ? 1 : 0.84),
      isNear ? LEG_COLS[s.col] : LEG_COLS_FAR[s.col], s.bend);
  }
  ctx.restore();
  ctx.strokeStyle = OUT; ctx.lineWidth = 4.2; ctx.lineJoin = 'round'; ctx.beginPath(); traceSmooth(ctx, poly, true, 0.3); ctx.stroke();
  // 大腿羽毛袖
  const ang0 = Math.atan2(leg.knee.y - leg.hip.y, leg.knee.x - leg.hip.x);
  ctx.save(); ctx.translate(lerp(leg.hip.x, leg.knee.x, 0.14), lerp(leg.hip.y, leg.knee.y, 0.14)); ctx.rotate(ang0);
  ctx.beginPath(); ctx.ellipse(0, 0, isNear ? 33 : 28, isNear ? 22 : 18, 0, 0, TAU);
  ctx.fillStyle = isNear ? '#e9eadc' : '#a9c3cb'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3.8; ctx.stroke();
  ctx.save(); ctx.clip();
  const rp = seededRandom(isNear ? 511 : 512);
  for (let i = 0; i < 10; i++) qstroke(ctx, -22 + rp() * 44, -14 + rp() * 28, (rp() - 0.5) * 0.5, 7 + rp() * 8, 2.8 + rp() * 1.8, ['#fbf5e2', '#c6dadd', '#7ea9bd', '#fff9e8'][i % 4], 1);
  ctx.restore(); ctx.restore();
  ctx.restore();
  // 蹼足
  ctx.save(); ctx.beginPath(); ctx.moveTo(leg.web[0][0], leg.web[0][1]); traceSmooth(ctx, leg.web.slice(1), true, 0.25);
  ctx.fillStyle = isNear ? '#df9436' : '#ad6b2c'; ctx.fill();
  ctx.save(); ctx.clip();
  const rw = seededRandom(isNear ? 521 : 522);
  for (let i = 0; i < 12; i++) qstroke(ctx, leg.foot.x - 12 + rw() * 58, leg.foot.y - 8 + rw() * 14, 0.06 + (rw() - 0.5) * 0.4, 7 + rw() * 7, 2.6 + rw() * 1.4, isNear ? ['#ffe17a', '#c9782a', '#f2b23c', '#9c5122'][i % 4] : ['#d9b05a', '#985d24', '#b2762b'][i % 3], 1);
  ctx.restore();
  ctx.strokeStyle = OUT; ctx.lineWidth = 3.8; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
  // 膝关节金黄小涡
  ctx.save(); ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 8.6, 0, TAU); ctx.fillStyle = isNear ? '#e7b33c' : '#b78535'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 3, 0, TAU); ctx.fillStyle = OUT; ctx.fill(); ctx.restore();
}

function drawWheelImpasto(ctx, pose, which, cue) {
  const w = pose.wheels[which], hub = w.hub;
  ctx.save(); ctx.lineCap = 'round';
  // 外胎深蓝底层
  ctx.strokeStyle = '#0a1f3f'; ctx.lineWidth = 13.5; ctx.beginPath(); ctx.arc(hub.x, hub.y, w.r - 0.5, 0, TAU); ctx.stroke();
  // 金黄短弧（随轮转）——像一圈星环
  for (let i = 0; i < 26; i++) {
    const a = w.angle + (i / 26) * TAU + 0.07;
    ctx.strokeStyle = i % 3 === 0 ? '#ffdf62' : i % 3 === 1 ? '#e8a932' : '#f6d660';
    ctx.lineWidth = 5.4; ctx.beginPath(); ctx.arc(hub.x, hub.y, w.r - 2, a, a + (TAU / 26) * 0.5); ctx.stroke();
  }
  // 内轮圈：浅蓝 + 白/金短笔
  ctx.strokeStyle = '#7fadc6'; ctx.lineWidth = 5.2; ctx.beginPath(); ctx.arc(hub.x, hub.y, w.rimR - 0.5, 0, TAU); ctx.stroke();
  for (let i = 0; i < 22; i++) {
    const a = w.angle + (i / 22) * TAU + 0.15;
    ctx.strokeStyle = ['#d7e8e2', '#f4e7a4', '#5e92b4', '#fff3bd'][i % 4]; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(hub.x, hub.y, w.rimR - 1.5, a, a + (TAU / 22) * 0.4); ctx.stroke();
  }
  // 辐条
  const segs = spokeSegments(pose, which, 16);
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    ctx.strokeStyle = ['#b9d5de', '#e9e5c9', '#f0cf52', '#8ebbd1'][i % 4]; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
  }
  // 花鼓
  ctx.fillStyle = '#0e2748'; ctx.beginPath(); ctx.arc(hub.x, hub.y, 13, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.strokeStyle = '#f5d34a'; ctx.lineWidth = 3.8; ctx.beginPath(); ctx.arc(hub.x, hub.y, 9, w.angle, w.angle + 4.4); ctx.stroke();
  ctx.fillStyle = '#ffe77a'; ctx.beginPath(); ctx.arc(hub.x, hub.y, 3.6, 0, TAU); ctx.fill();
  // 与天空同频的明黄光环
  const haloA = 0.26 + 0.5 * cue;
  for (let i = 0; i < 22; i++) {
    const a = w.angle + (i / 22) * TAU;
    ctx.strokeStyle = 'rgba(248,214,76,' + haloA.toFixed(3) + ')'; ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.arc(hub.x, hub.y, w.r + 15, a, a + (TAU / 22) * 0.42); ctx.stroke();
  }
  if (cue > 0.02) {
    for (let i = 0; i < 18; i++) {
      const a = -w.angle + (i / 18) * TAU;
      ctx.strokeStyle = 'rgba(255,236,150,' + (cue * 0.7).toFixed(3) + ')'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(hub.x, hub.y, w.r + 28, a, a + (TAU / 18) * 0.36); ctx.stroke();
    }
  }
  ctx.restore();
}

function pedalImpasto(ctx, p, rot) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(rot);
  ctx.fillStyle = '#10294a'; ctx.strokeStyle = '#081c36'; ctx.lineWidth = 2.4;
  roundRectPath(ctx, -16, -4.8, 32, 9.6, 3.2); ctx.fill(); ctx.stroke();
  for (const dx of [-8, 0, 8]) qstroke(ctx, dx, 0, 0, 7, 2.8, '#f1cf55', 0);
  ctx.restore();
}

function paintedTube(ctx, a, b, w, base, cols) {
  ctx.save(); ctx.lineCap = 'round';
  const ang = Math.atan2(b.y - a.y, b.x - a.x), len = Math.hypot(b.x - a.x, b.y - a.y);
  const nx = -Math.sin(ang), ny = Math.cos(ang);
  ctx.strokeStyle = '#0d2646'; ctx.lineWidth = w + 4.8; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = base; ctx.lineWidth = w + 0.6; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  const n = Math.max(3, Math.round(len / 15));
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n; const cx = lerp(a.x, b.x, u), cy = lerp(a.y, b.y, u);
    const off = (i % 2 ? 1 : -1) * w * 0.24;
    ctx.strokeStyle = cols[i % cols.length]; ctx.lineWidth = Math.max(1.8, w * 0.34); ctx.lineCap = 'round';
    const l = Math.min(len / n * 0.68, 11); const dx = Math.cos(ang) * l, dy = Math.sin(ang) * l;
    ctx.beginPath(); ctx.moveTo(cx + off * nx - dx, cy + off * ny - dy); ctx.lineTo(cx + off * nx + dx, cy + off * ny + dy); ctx.stroke();
  }
  ctx.restore();
}

function drawBikeImpasto(ctx, pose, t, cue) {
  const b = pose.bike;
  // 远侧曲柄 / 踏板
  paintedTube(ctx, b.bb, b.pedalFar, 5.2, '#1c4d59', ['#2f7a78', '#78b99a', '#e9d15a']);
  pedalImpasto(ctx, b.pedalFar, 0.05);
  // 车轮
  drawWheelImpasto(ctx, pose, 'rear', cue);
  drawWheelImpasto(ctx, pose, 'front', cue);
  // 车架
  for (const tb of b.tubes) {
    if (tb.kind === 'crankNear' || tb.kind === 'crankFar') continue;
    const teal = tb.kind === 'chainstay' || tb.kind === 'seatstay' || tb.kind === 'seatpost' || tb.kind === 'stem';
    if (teal) paintedTube(ctx, tb.a, tb.b, Math.max(4.6, tb.w * 0.9), '#1c4d59', ['#2f7a78', '#78b99a', '#e9d15a', '#1a4452']);
    else paintedTube(ctx, tb.a, tb.b, Math.max(5.4, tb.w * 0.95), '#c46027', ['#e78a2d', '#f6b33e', '#ffe178', '#9a4420']);
  }
  // 前叉
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.strokeStyle = OUT; ctx.lineWidth = 13; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.strokeStyle = '#c46027'; ctx.lineWidth = 8; ctx.stroke();
  for (let i = 0; i < 5; i++) { const pp = samplePtsObj(b.forkPts, (i + 0.5) / 5); qstroke(ctx, pp.x, pp.y, pp.ang + (i % 2 ? 0.18 : -0.18), 9, 3.2, i % 2 ? '#ffd964' : '#f09a35', 0); }
  ctx.restore();
  // 链条
  ctx.save(); ctx.lineCap = 'round'; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -(b.chain.phase % 11);
  ctx.strokeStyle = '#8eb8ce'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(246,211,74,0.75)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke();
  ctx.restore();
  // 牙盘
  ctx.save(); ctx.translate(b.bb.x, b.bb.y);
  ctx.beginPath(); ctx.arc(0, 0, b.chainringR + 3, 0, TAU); ctx.fillStyle = '#10294a'; ctx.fill();
  for (let i = 0; i < 16; i++) { const a = pose.crankAngle + (i / 16) * TAU; ctx.strokeStyle = i % 2 ? '#f5d34a' : '#ffe98a'; ctx.lineWidth = 3.8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 0, b.chainringR + 1.4, a, a + 0.24); ctx.stroke(); }
  for (let i = 0; i < 5; i++) { const a = pose.crankAngle + i * TAU / 5; ctx.strokeStyle = '#e9c14b'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); ctx.lineTo(Math.cos(a) * (b.chainringR - 4), Math.sin(a) * (b.chainringR - 4)); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fillStyle = '#ffe57a'; ctx.fill(); ctx.strokeStyle = '#10294a'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.restore();
  // 飞轮
  for (let i = 0; i < 10; i++) { const a = pose.wheelAngle + (i / 10) * TAU; ctx.strokeStyle = i % 2 ? '#f5d34a' : '#9dc3d6'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(b.rearHub.x, b.rearHub.y, b.cogR + 2.4, a, a + 0.32); ctx.stroke(); }
  // 车座
  const sd = new Path2D(); traceSmooth(sd, b.saddlePath, true, 0.5);
  ctx.fillStyle = '#6f4522'; ctx.fill(sd);
  ctx.save(); ctx.clip(sd);
  const rs = seededRandom(300);
  for (let i = 0; i < 12; i++) qstroke(ctx, 400 + rs() * 80, 505 + rs() * 20, (rs() - 0.5) * 0.4, 10 + rs() * 12, 3.5, ['#9a6b32', '#c7933f', '#4a2d18', '#e0ad4a'][i % 4], 1);
  ctx.restore();
  ctx.strokeStyle = OUT; ctx.lineWidth = 3.6; ctx.lineJoin = 'round'; ctx.stroke(sd);
  // 车把
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.strokeStyle = OUT; ctx.lineWidth = 11.5; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.strokeStyle = '#1d5b6a'; ctx.lineWidth = 7; ctx.stroke();
  const hbp = b.handlebarPts.map(p => ({ x: p[0], y: p[1] }));
  for (let i = 0; i < 8; i++) { const pp = samplePtsObj(hbp, (i + 0.5) / 8); qstroke(ctx, pp.x, pp.y, pp.ang, 7, 2.8, i % 2 ? '#8ac4ad' : '#f1d15a', 0); }
  for (const pair of [[b.gripNear, hbp[0]], [b.gripFar, hbp[4]]]) {
    const ga = pair[0], gb = pair[1];
    ctx.strokeStyle = OUT; ctx.lineWidth = 13.5; ctx.beginPath(); ctx.moveTo(ga.x, ga.y); ctx.lineTo(gb.x, gb.y); ctx.stroke();
    ctx.strokeStyle = '#d9862f'; ctx.lineWidth = 9.2; ctx.beginPath(); ctx.moveTo(ga.x, ga.y); ctx.lineTo(gb.x, gb.y); ctx.stroke();
    for (let k = 0; k < 3; k++) { ctx.strokeStyle = '#ffe178'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(lerp(ga.x, gb.x, k / 3 + 0.1), lerp(ga.y, gb.y, k / 3 + 0.1)); ctx.lineTo(lerp(ga.x, gb.x, k / 3 + 0.28), lerp(ga.y, gb.y, k / 3 + 0.28)); ctx.stroke(); }
  }
  ctx.restore();
  // 车铃
  ctx.save(); ctx.translate(b.bell.x, b.bell.y);
  ctx.fillStyle = '#f0c13e'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.strokeStyle = '#fff1a0'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(0, 0, 4.6, 3.4, 5.4); ctx.stroke();
  ctx.restore();
}

function drawBodyImpasto(ctx, pose) {
  const bodyP = bodyPath(pose); const c = pose.body.center;
  ctx.fillStyle = '#e9e8d9'; ctx.fill(bodyP);
  ctx.save(); ctx.clip(bodyP); ctx.translate(c.x, c.y); ctx.rotate(-0.16);
  for (const s of BODY_SPECS) {
    qstroke(ctx, s.x, s.y, s.ang, s.len, s.w, s.col, s.bend);
    if (s.hi) qstroke(ctx, s.x - Math.sin(s.ang) * s.w * 0.2, s.y + Math.cos(s.ang) * s.w * 0.2, s.ang, s.len * 0.62, Math.max(1.5, s.w * 0.26), s.hi, s.bend * 0.5);
  }
  ctx.restore();
  ctx.strokeStyle = OUT; ctx.lineWidth = 5.6; ctx.lineJoin = 'round'; ctx.stroke(bodyP);
}

function drawTailImpasto(ctx, pose) {
  const tailP = tailPath(pose); ctx.fillStyle = '#c8d9de'; ctx.fill(tailP);
  ctx.save(); ctx.clip(tailP);
  const base = pose.tail.base;
  for (const s of TAIL_SPECS) qstroke(ctx, base.x + s.dx, base.y + s.dy, s.ang, s.len, s.w, s.col, s.bend);
  ctx.restore();
  ctx.strokeStyle = OUT; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke(tailP);
}

function drawHeadImpasto(ctx, pose, t) {
  const h = pose.head; const headP = headPath(pose);
  ctx.fillStyle = '#e8eadd'; ctx.fill(headP);
  ctx.save(); ctx.clip(headP);
  for (const s of NECK_SPECS) {
    const p = sampleNeck(pose.neck.points, s.u); const off = s.v * p.w * 0.68;
    qstroke(ctx, p.x - Math.sin(p.ang) * off, p.y + Math.cos(p.ang) * off, p.ang + s.angOff, s.len, s.w, s.col, s.bend);
  }
  for (const s of HEAD_SPECS) qstroke(ctx, h.center.x + s.dx, h.center.y + s.dy, s.ang + h.rot, s.len, s.w, s.col, s.bend);
  ctx.restore();
  ctx.strokeStyle = OUT; ctx.lineWidth = 5.2; ctx.lineJoin = 'round'; ctx.stroke(headP);
  // 喉囊
  const pp = pouchPath(pose); ctx.fillStyle = '#e3a23c'; ctx.fill(pp);
  ctx.save(); ctx.clip(pp);
  for (const s of POUCH_SPECS) {
    const x = h.billBase.x + s.u * 194, y = h.billBase.y + 14 + s.v * 60 + s.u * s.u * 12;
    qstroke(ctx, x, y, 0.32 + s.u * 0.55 + s.angOff, s.len, s.w, s.col, s.bend);
  }
  ctx.restore();
  ctx.strokeStyle = OUT; ctx.lineWidth = 4.4; ctx.lineJoin = 'round'; ctx.stroke(pp);
  // 下喙
  const lb = lowerBillPath(pose); ctx.fillStyle = '#cf7a2c'; ctx.fill(lb); ctx.strokeStyle = OUT; ctx.lineWidth = 3.8; ctx.stroke(lb);
  // 上喙
  const ub = upperBillPath(pose); ctx.fillStyle = '#efc344'; ctx.fill(ub);
  ctx.save(); ctx.clip(ub);
  for (const s of BILL_SPECS) {
    const x = lerp(h.billBase.x + 6, h.billTip.x - 6, s.u), y = lerp(h.billBase.y - 8, h.billTip.y - 2, s.u) + s.v * 23;
    qstroke(ctx, x, y, 0.16 + s.angOff, s.len, s.w, s.col, s.bend);
  }
  ctx.restore();
  ctx.strokeStyle = OUT; ctx.lineWidth = 4.6; ctx.lineJoin = 'round'; ctx.stroke(ub);
  // 喙脊高光
  ctx.save(); ctx.strokeStyle = '#fff1a0'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(h.billBase.x + 14, h.billBase.y - 4); ctx.quadraticCurveTo(h.billBase.x + 96, h.billBase.y + 2, h.billTip.x - 16, h.billTip.y - 5); ctx.stroke();
  ctx.restore();
  // 眼睛：金黄色眼圈 + 深蓝瞳孔
  ctx.save(); ctx.translate(h.eye.x, h.eye.y);
  ctx.beginPath(); ctx.arc(0, 12, 7.4, 0, TAU); ctx.fillStyle = 'rgba(242,176,62,0.75)'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, h.eyeR + 3.4, 0, TAU); ctx.fillStyle = '#fff2b8'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 3.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(1.2, 0.4, h.pupilR + 1.8, 0, TAU); ctx.fillStyle = '#12233c'; ctx.fill();
  ctx.beginPath(); ctx.arc(-1.1, -1.3, 1.4, 0, TAU); ctx.fillStyle = '#fff9de'; ctx.fill();
  ctx.strokeStyle = '#f0c044'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(0, 0, h.eyeR + 5.4, -2.9, -1.25); ctx.stroke();
  ctx.restore();
}

function drawWingFar(ctx, pose) {
  const w = wingPath(pose, 'far'); ctx.fillStyle = '#9ab8c8'; ctx.fill(w);
  ctx.save(); ctx.clip(w);
  const fw = pose.wings.far; const mx = (fw.shoulder.x + fw.wrist.x) / 2, my = (fw.shoulder.y + fw.wrist.y) / 2;
  const baseAng = Math.atan2(fw.wrist.y - fw.shoulder.y, fw.wrist.x - fw.shoulder.x);
  for (const s of FARWING_SPECS) qstroke(ctx, mx + s.dx, my + s.dy, baseAng + s.angOff, s.len, s.w, s.col, s.bend);
  ctx.restore();
  ctx.strokeStyle = OUT; ctx.lineWidth = 4.6; ctx.lineJoin = 'round'; ctx.stroke(w);
}

function drawWingNear(ctx, pose) {
  const wing = pose.wings.near;
  for (let fi = wing.feathers.length - 1; fi >= 0; fi--) {
    const f = wing.feathers[fi]; const fp = featherPath(f);
    ctx.fillStyle = '#dbe3da'; ctx.fill(fp);
    ctx.save(); ctx.clip(fp);
    for (const s of FEATHER_SPECS[fi]) {
      const p = quadPoint(f, s.u); const perp = s.v * (8 + s.u * 11);
      qstroke(ctx, p.x - Math.sin(p.ang) * perp, p.y + Math.cos(p.ang) * perp, p.ang + s.angOff, s.len, s.w, s.col, s.bend);
    }
    ctx.restore();
    ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke(fp);
  }
  const wp = wingPath(pose, 'near'); ctx.fillStyle = '#e6e9dc'; ctx.fill(wp);
  ctx.save(); ctx.clip(wp);
  const path = [[wing.shoulder.x, wing.shoulder.y], [wing.elbow.x, wing.elbow.y], [wing.wrist.x, wing.wrist.y]];
  for (const s of WING_SPECS) {
    const p = sample3(path, s.u); const off = s.v * (28 - s.u * 10);
    qstroke(ctx, p.x - Math.sin(p.ang) * off, p.y + Math.cos(p.ang) * off, p.ang + s.angOff, s.len, s.w, s.col, s.bend);
  }
  ctx.restore();
  ctx.strokeStyle = OUT; ctx.lineWidth = 4.8; ctx.lineJoin = 'round'; ctx.stroke(wp);
}

function drawSyncRings(ctx, pose, cue, centerX) {
  if (cue <= 0.01) return;
  // 同频共振环是 bar2 的“跟轮”高光，直接使用 wheelAngle（不乘天空的 SKY_SYNC）；
  // 环心与星云所在远景层一起视差平移，保持同心对位。
  const cx = 505 + centerX, cy = 290, ang = pose.wheelAngle;
  ctx.save(); ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const R = 286 + k * 15; const n = 30 + k * 6;
    for (let i = 0; i < n; i++) {
      const a = ang * (k % 2 ? -1 : 1) + (i / n) * TAU;
      ctx.strokeStyle = 'rgba(250,218,86,' + (cue * (0.64 - k * 0.14)).toFixed(3) + ')'; ctx.lineWidth = 4.4 - k;
      ctx.beginPath(); ctx.arc(cx, cy, R, a, a + (TAU / n) * 0.5); ctx.stroke();
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = ang + (i / 12) * TAU;
    ctx.fillStyle = 'rgba(255,240,160,' + (cue * 0.85).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 270, cy + Math.sin(a) * 220, 4.4, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawVignette(ctx) {
  const vg = ctx.createRadialGradient(505, 480, 330, 505, 480, 1040);
  vg.addColorStop(0, 'rgba(4,10,24,0)'); vg.addColorStop(0.62, 'rgba(4,10,24,0.16)'); vg.addColorStop(1, 'rgba(2,6,18,0.62)');
  ctx.fillStyle = vg; ctx.fillRect(LEFT, 0, WIDTH, 1000);
}

function drawRiderImpasto(ctx, pose, t, local, skyShift) {
  const b = pose.bike;
  const cue = smoothstep(1.95, 2.2, local) * (1 - smoothstep(3.95, 4.2, local));
  drawShadowImpasto(ctx, pose);
  drawWingFar(ctx, pose);
  drawLegImpasto(ctx, pose.legs.far, false);
  drawBikeImpasto(ctx, pose, t, cue);
  drawBodyImpasto(ctx, pose);
  drawTailImpasto(ctx, pose);
  drawHeadImpasto(ctx, pose, t);
  // 近侧曲柄 / 踏板
  paintedTube(ctx, b.bb, b.pedalNear, 6.4, '#c46027', ['#e78a2d', '#f6b33e', '#ffe178', '#9a4420']);
  pedalImpasto(ctx, b.pedalNear, 0.07);
  drawLegImpasto(ctx, pose.legs.near, true);
  drawWingNear(ctx, pose);
  // 关节铆钉（金点）
  for (const p of [b.bb, b.seatTop, b.headTop, b.headBottom, b.stemTop]) {
    ctx.beginPath(); ctx.arc(p.x, p.y, 4.4, 0, TAU); ctx.fillStyle = '#ffe178'; ctx.fill(); ctx.strokeStyle = OUT; ctx.lineWidth = 2.2; ctx.stroke();
  }
  drawSyncRings(ctx, pose, cue, skyShift);
}

// ============================================================ 渲染入口
export default {
  id: 's12_vangogh',
  render(ctx, t, env) {
    const pose = computePose(t);
    const ang = pose.wheelAngle;
    const skyAng = ang * SKY_SYNC;
    // 舞台 translate(dx) 之后，在场景坐标系给独立远景叠加 -dx*(1-f)：远景屏幕速度 f×v。
    const dx = Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
    const skyShift = -dx * (1 - SKY_PARALLAX);
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    // 1) 独立远景：天空天幕（带横向出血）+ 旋转星云 + 星与月晕，整体视差平移 skyShift
    ctx.drawImage(getSky(), SKY_LEFT + skyShift, 0, SKY_W, 820);
    // 与车轮“可见同速”的旋转星云 + 明黄星环（4 旋臂，SKY_SYNC 齿轮比）
    ctx.save(); ctx.translate(505 + skyShift, 290); ctx.rotate(skyAng); ctx.drawImage(getVortex(), -300, -300, 600, 600); ctx.restore();
    drawStarLayer(ctx, skyAng, skyShift);
    ctx.save(); ctx.translate(1032 + skyShift, 150); ctx.rotate(-skyAng - 0.35); ctx.drawImage(getMoon(), -180, -180, 360, 360); ctx.restore();
    // 2) 中景/路面（1.0× 绑定世界）：山峦、村庄教堂、蓝黄流路（盖住落到山脊后的星子）
    ctx.drawImage(getBackground(), LEFT, 0, WIDTH, 1000);
    // 3) 火焰般摇曳的柏树（右侧大柏树 + 左侧出血区两株，1.0× 跟随世界）
    const sway1 = 0.013 * Math.sin(ang + 0.4), sway2 = 0.016 * Math.sin(ang + 1.8), sway3 = 0.011 * Math.sin(ang + 2.9);
    ctx.save(); ctx.translate(1292, 928); ctx.rotate(sway1); ctx.drawImage(getCypress('big'), -160, -850, 320, 850); ctx.restore();
    ctx.save(); ctx.translate(-128, 886); ctx.rotate(sway2); ctx.drawImage(getCypress('small'), -80, -490, 160, 490); ctx.restore();
    ctx.save(); ctx.translate(-298, 894); ctx.rotate(sway3); ctx.drawImage(getCypress('med'), -110, -680, 220, 680); ctx.restore();
    // 4) 厚涂鹈鹕与单车（舞台已用 poseShiftX 抵消 dx，主体固定屏幕中心）
    drawRiderImpasto(ctx, pose, t, env.local, skyShift);
    // 5) 暗角
    drawVignette(ctx);
    // 6) 标题卡
    drawTitle(ctx);
    ctx.restore();
  },
};
