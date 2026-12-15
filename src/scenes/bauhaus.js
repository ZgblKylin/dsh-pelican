/**
 * 版块 14 · 包豪斯几何现代主义 / Bauhaus Geometric Modernism（1919–1920s）
 * 严格限定红、黄、蓝、黑、米白纸底：构成主义现代建筑立面、精确网格、同心圆与无衬线排版，
 * 一条纯黑基线与标尺刻度；主角按共享 pose 用正圆/三角/矩形重构。
 * 梗：local 2.0–2.8 鹈鹕与单车逐步拆成 18 件标准零件，按 6×3 教学网格排开并编号；
 * local 3.0 强拍精准吸附回原位继续蹬车（FILM_CUES.bauhaus）。
 */

import { TAU, clamp, lerp, smoothstep, seededRandom, drawGrain, withParallax, withScreenSpace } from '../kit/index.js';
import { B, GRID, GRID_BOTTOM, PARTS, slotCell, drawBauhausHero, gridAlpha, guideAlpha } from './bauhaus-hero.js';
import { FILM_CUES } from '../beat/timeline.js';

export const meta = { id: 'bauhaus', titleZh: '包豪斯几何现代主义', titleEn: 'Bauhaus Geometric Modernism', era: '1919–1920s' };

const X0 = -1400; const X1 = 2400;
const FONT_UI = '"Bahnschrift","Arial","Helvetica Neue","Microsoft YaHei",sans-serif';
const FONT_ZH = '"Noto Sans SC","Microsoft YaHei","Source Han Sans SC",sans-serif';

// ---------------------------------------------------------------------------
// 远景 · 视差 0.42×：构成主义现代建筑立面 + 网格线 + 三原色几何符号
// ---------------------------------------------------------------------------

const FAR_BOTTOM = 655;

const BLOCKS = [
  // 左侧出血
  { x: -1320, w: 220, top: 360, color: B.yellow },
  { x: -1086, w: 218, top: 300, color: B.blue },
  { x: -854, w: 208, top: 388, color: B.red },
  { x: -632, w: 212, top: 292, color: B.yellow },
  // 主要可见区
  { x: -345, w: 180, top: 232, color: B.blue, kind: 'blue-circ' },
  { x: -150, w: 140, top: 380, color: B.red, kind: 'red-arch' },
  { x: 6, w: 160, top: 300, color: B.yellow, kind: 'yellow-bars' },
  { x: 182, w: 163, top: 440, color: B.blue, kind: 'blue-glass' },
  { x: 362, w: 328, top: 268, color: B.white, kind: 'white-grid' },
  { x: 708, w: 176, top: 380, color: B.yellow, kind: 'yellow-circ' },
  { x: 900, w: 184, top: 300, color: B.blue, kind: 'blue-half' },
  { x: 1100, w: 164, top: 392, color: B.red, kind: 'red-circ' },
  { x: 1280, w: 200, top: 322, color: B.yellow, kind: 'yellow-band' },
  { x: 1496, w: 78, top: 470, color: B.blue },
  // 右侧出血
  { x: 1590, w: 210, top: 320, color: B.blue },
  { x: 1816, w: 226, top: 400, color: B.red },
  { x: 2058, w: 226, top: 280, color: B.yellow },
  { x: 2300, w: 200, top: 380, color: B.blue },
];

function drawFarArchitecture(c, local) {
  // 背景细网格（设计制图）
  c.save();
  c.strokeStyle = B.ink; c.globalAlpha = 0.13; c.lineWidth = 1.4;
  for (let x = X0; x <= X1; x += 148.148) { c.beginPath(); c.moveTo(x, 26); c.lineTo(x, FAR_BOTTOM); c.stroke(); }
  for (const y of [186, 348, 510]) { c.beginPath(); c.moveTo(X0, y); c.lineTo(X1, y); c.stroke(); }
  c.restore();

  // 三原色几何符号：黄圆、蓝三角、红方（康定斯基问卷式配色）
  // 当远景向左滑进题卡区域时淡出，避免与题卡小色形叠成一团
  const farShift = 0.42 * 296.296667 * (3 - local);
  // 退场滑进题卡区、或入场滑到右缘之外时淡出；黄日轮先淡，三角与红方留到更靠边。
  const triA = farShift >= 0 ? 1 - clamp((farShift - 260) / 80, 0, 1) : 1 - clamp((-farShift - 70) / 70, 0, 1);
  const sunA = farShift >= 0 ? 1 - clamp((farShift - 90) / 60, 0, 1) : 1 - clamp((-farShift - 70) / 70, 0, 1);
  if (triA > 0.01 || sunA > 0.01) {
    c.save();
    if (sunA > 0.01) {
      c.globalAlpha = sunA;
      // 黄圆太阳 + 细同心圆环
      c.fillStyle = B.yellow; c.beginPath(); c.arc(1216, 128, 43, 0, TAU); c.fill();
      c.strokeStyle = B.ink; c.lineWidth = 3.5; c.stroke();
      c.lineWidth = 1.6; c.globalAlpha = sunA * 0.55; c.beginPath(); c.arc(1216, 128, 63, 0, TAU); c.stroke();
    }
    if (triA > 0.01) {
      c.globalAlpha = triA;
      // 蓝三角
      c.beginPath(); c.moveTo(864, 70); c.lineTo(800, 164); c.lineTo(928, 164); c.closePath(); c.fillStyle = B.blue; c.fill();
      c.strokeStyle = B.ink; c.lineWidth = 3.5; c.stroke();
      // 红方
      c.fillStyle = B.red; c.fillRect(984, 96, 48, 48); c.strokeStyle = B.ink; c.lineWidth = 3.5; c.strokeRect(984, 96, 48, 48);
    }
    c.restore();
  }

  // 建筑：纯色平涂 + 墨线 + 屋顶板
  for (const b of BLOCKS) {
    const x = b.x; const w = b.w; const top = b.top; const h = FAR_BOTTOM - top;
    c.fillStyle = b.color; c.fillRect(x, top, w, h);
    c.strokeStyle = B.ink; c.lineWidth = 3.4; c.strokeRect(x + 1.7, top + 1.7, w - 3.4, h - 3.4);
    // 屋顶薄板
    c.fillStyle = B.ink; c.fillRect(x - 7, top - 10, w + 14, 10);
    if (b.kind === 'blue-circ') {
      c.fillStyle = B.yellow; c.beginPath(); c.arc(x + 92, top + 86, 34, 0, TAU); c.fill(); c.strokeStyle = B.ink; c.lineWidth = 3; c.stroke();
      c.fillStyle = B.paper;
      for (let r = 0; r < 3; r += 1) for (let co = 0; co < 2; co += 1) c.fillRect(x + 34 + co * 60, top + 158 + r * 52, 34, 26);
      c.strokeStyle = B.ink; c.lineWidth = 2; for (const gx of [x + 51, x + 111]) { c.beginPath(); c.moveTo(gx, top + 150); c.lineTo(gx, FAR_BOTTOM); c.stroke(); }
    } else if (b.kind === 'red-arch') {
      c.fillStyle = B.ink; c.fillRect(x + 32, top + 132, 76, 115); c.beginPath(); c.arc(x + 70, top + 132, 38, Math.PI, 0); c.fill();
      c.fillStyle = B.yellow; c.fillRect(x + 46, top + 152, 48, 95); c.beginPath(); c.arc(x + 70, top + 152, 24, Math.PI, 0); c.fill();
      c.fillStyle = B.paper; c.fillRect(x + 96, top + 24, 26, 26); c.fillRect(x + 96, top + 62, 26, 26);
    } else if (b.kind === 'yellow-bars') {
      c.fillStyle = B.blue; c.fillRect(x + 8, top, 22, h);
      c.fillStyle = B.ink; for (let r = 0; r < 5; r += 1) c.fillRect(x + 46, top + 32 + r * 52, 94, 14);
      c.fillStyle = B.paper; c.fillRect(x + 46, top + 136, 20, 20);
    } else if (b.kind === 'blue-glass') {
      c.save(); c.strokeStyle = B.paper; c.lineWidth = 3.2;
      for (let i = 1; i < 4; i += 1) { c.beginPath(); c.moveTo(x + (w * i) / 4, top + 4); c.lineTo(x + (w * i) / 4, FAR_BOTTOM - 4); c.stroke(); }
      for (let j = 1; j < 4; j += 1) { c.beginPath(); c.moveTo(x + 4, top + (h * j) / 4); c.lineTo(x + w - 4, top + (h * j) / 4); c.stroke(); }
      c.restore();
      c.fillStyle = B.red; c.fillRect(x + 52, top + 46, 46, 46);
    } else if (b.kind === 'white-grid') {
      c.fillStyle = B.blue; c.fillRect(x, top - 20, w, 22);
      c.save(); c.strokeStyle = B.blue; c.lineWidth = 2.6;
      for (let i = 1; i < 8; i += 1) { c.beginPath(); c.moveTo(x + (w * i) / 8, top + 2); c.lineTo(x + (w * i) / 8, FAR_BOTTOM - 2); c.stroke(); }
      for (let j = 1; j < 8; j += 1) { c.beginPath(); c.moveTo(x + 2, top + (h * j) / 8); c.lineTo(x + w - 2, top + (h * j) / 8); c.stroke(); }
      c.restore();
      c.fillStyle = B.yellow; c.fillRect(x + 123, top + 134, 82, 82);
      c.fillStyle = B.red; c.fillRect(x + 41, top + 216, 41, 41);
    } else if (b.kind === 'yellow-circ') {
      c.fillStyle = B.red; c.beginPath(); c.arc(x + 88, top + 84, 31, 0, TAU); c.fill(); c.strokeStyle = B.ink; c.lineWidth = 3; c.stroke();
      c.fillStyle = B.ink; c.fillRect(x, top + 176, w, 8);
      c.fillStyle = B.blue; c.fillRect(x + 28, top + 210, 42, 42);
    } else if (b.kind === 'blue-half') {
      c.fillStyle = B.yellow; c.beginPath(); c.arc(x + 92, top + 106, 48, Math.PI, 0); c.fill();
      c.strokeStyle = B.ink; c.lineWidth = 3; c.beginPath(); c.arc(x + 92, top + 106, 48, Math.PI, 0); c.stroke();
      c.fillStyle = B.paper; for (let i = 0; i < 4; i += 1) c.fillRect(x + 22 + i * 40, top + 136, 8, FAR_BOTTOM - top - 136);
      c.fillStyle = B.red; c.fillRect(x + 56, top + 210, 70, 44);
    } else if (b.kind === 'red-circ') {
      c.fillStyle = B.yellow; c.beginPath(); c.arc(x + 82, top + 64, 27, 0, TAU); c.fill(); c.strokeStyle = B.ink; c.lineWidth = 3; c.stroke();
      c.fillStyle = B.ink; c.fillRect(x + 40, top + 144, 84, 119);
      c.fillStyle = B.paper; for (let i = 0; i < 3; i += 1) c.fillRect(x + 50, top + 162 + i * 32, 64, 10);
    } else if (b.kind === 'yellow-band') {
      c.fillStyle = B.blue; c.fillRect(x, top + 64, w, 22);
      c.fillStyle = B.ink; for (let i = 0; i < 4; i += 1) c.fillRect(x + 24 + i * 44, top + 140, 20, 70);
      c.fillStyle = B.red; c.fillRect(x + 24, top + 246, 150, 24);
    }
  }
  // 地平线
  c.strokeStyle = B.ink; c.lineWidth = 3; c.beginPath(); c.moveTo(X0, FAR_BOTTOM); c.lineTo(X1, FAR_BOTTOM); c.stroke();
  // 覆盖在最上面的淡制图网格（贯穿立面，带一点理性秩序）
  c.save(); c.strokeStyle = B.ink; c.globalAlpha = 0.16; c.lineWidth = 1.2;
  for (let x = X0 + 74; x <= X1; x += 148.148) { c.beginPath(); c.moveTo(x, 26); c.lineTo(x, FAR_BOTTOM); c.stroke(); }
  c.restore();
}

// ---------------------------------------------------------------------------
// 中景（世界 1.0×）：右侧同心圆构成 + 无衬线排版 + 基线与标尺 + 底部色块
// ---------------------------------------------------------------------------

function drawRightComposition(c, local, dx) {
  const ga = gridAlpha(local);
  // 当它随世界卷轴滑近主角时淡出，避免大同心圆与色块与主体缠在一起
  const vis = 1 - smoothstep(150, 300, Math.abs(dx || 0));
  if (vis <= 0.01) return;
  c.save();
  c.globalAlpha = (1 - ga) * vis;
  const mx = 1178; const my = 478;
  // 同心圆与十字轴线
  c.save(); c.strokeStyle = B.ink; c.lineWidth = 1.8;
  for (const r of [48, 84, 120, 156, 190]) { c.beginPath(); c.arc(mx, my, r, 0, TAU); c.stroke(); }
  c.lineWidth = 1.2; c.beginPath(); c.moveTo(mx - 214, my); c.lineTo(mx + 214, my); c.stroke(); c.beginPath(); c.moveTo(mx, my - 214); c.lineTo(mx, my + 214); c.stroke();
  c.restore();
  // 大圆弧上的刻度点
  for (let i = 0; i < 24; i += 1) { const a = (i / 24) * TAU; c.fillStyle = i % 6 === 0 ? B.red : B.ink; c.beginPath(); c.arc(mx + Math.cos(a) * 190, my + Math.sin(a) * 190, i % 6 === 0 ? 4.2 : 2.0, 0, TAU); c.fill(); }
  // 三原色三形（黄三角、红方、蓝圆）
  c.save();
  c.fillStyle = B.yellow; c.beginPath(); c.moveTo(mx - 38, my - 96); c.lineTo(mx - 86, my - 16); c.lineTo(mx + 14, my - 16); c.closePath(); c.fill();
  c.strokeStyle = B.ink; c.lineWidth = 4; c.lineJoin = 'round'; c.stroke();
  c.fillStyle = B.red; c.fillRect(mx + 26, my - 88, 54, 54); c.strokeStyle = B.ink; c.lineWidth = 4; c.strokeRect(mx + 26, my - 88, 54, 54);
  c.fillStyle = B.blue; c.beginPath(); c.arc(mx - 10, my + 48, 44, 0, TAU); c.fill(); c.strokeStyle = B.ink; c.lineWidth = 4; c.stroke();
  c.restore();
  // 极简无衬线排版
  c.save(); c.textAlign = 'center'; c.fillStyle = B.ink;
  c.font = '700 13px ' + FONT_UI; if ('letterSpacing' in c) c.letterSpacing = '3.6px';
  c.fillText('PUNKT  ·  LINIE  ·  FLAECHE', mx, 208);
  c.font = '800 23px ' + FONT_UI; if ('letterSpacing' in c) c.letterSpacing = '2.6px';
  c.fillText('FORM FOLLOWS FUNCTION', mx, 780);
  c.font = '600 18px ' + FONT_ZH; if ('letterSpacing' in c) c.letterSpacing = '5px';
  c.fillStyle = B.blue; c.fillText('形式追随功能', mx, 812);
  c.restore();
  c.restore();
}

/** 中景世界层细网格：竖向分栏线 + 栏号（1.0× 滚动）。 */
function drawWorldRules(c, local) {
  const ga = gridAlpha(local);
  c.save(); c.globalAlpha = 1 - ga * 0.9;
  c.strokeStyle = B.ink; c.lineWidth = 1.3;
  for (let k = -9; k <= 11; k += 1) {
    const x = 500 + k * 177.78;
    c.globalAlpha = (1 - ga * 0.9) * 0.22; c.beginPath(); c.moveTo(x, 268); c.lineTo(x, 842); c.stroke();
    c.globalAlpha = (1 - ga * 0.9) * 0.62; c.fillStyle = B.ink; c.fillRect(x - 5, 268, 10, 3);
    c.font = '700 11px ' + FONT_UI; c.textAlign = 'left'; c.fillText(String(k + 10).padStart(2, '0'), x + 6, 281);
  }
  c.restore();
}

function drawRulerAndGround(c, local, dx) {
  // 纯黑等宽基线
  c.fillStyle = B.ink; c.fillRect(X0, 842, X1 - X0, 9);
  // 标尺刻度（世界坐标）
  c.save();
  c.strokeStyle = B.ink; c.fillStyle = B.ink; c.lineWidth = 2; c.lineCap = 'butt';
  for (let x = X0; x <= X1; x += 20) {
    const major = ((x % 100) + 100) % 100 === 0;
    const mid = ((x % 50) + 50) % 50 === 0;
    const len = major ? 24 : (mid ? 15 : 8);
    c.globalAlpha = major ? 1 : 0.72;
    c.beginPath(); c.moveTo(x, 851); c.lineTo(x, 851 + len); c.stroke();
    if (major && ((x % 200) + 200) % 200 === 0) { c.font = '700 12px ' + FONT_UI; c.textAlign = 'center'; c.fillText(String(x), x, 888); c.fillRect(x - 1.2, 851 + len, 2.4, 4); }
  }
  c.restore();
  // 标尺下细线
  c.fillStyle = B.ink; c.fillRect(X0, 895, X1 - X0, 1.6);
  // 底部三原色色块带（每块等宽节奏 + 世界滚动即动感）
  const period = 1680; const start = -1400;
  const seq = [[0, 360, B.blue], [400, 200, B.red], [640, 240, B.yellow], [920, 300, B.blue], [1260, 160, B.red], [1460, 180, B.yellow]];
  c.save();
  for (let k = -1; k <= 3; k += 1) {
    const ox = start + k * period;
    for (const [sx, w, col] of seq) {
      const x = ox + sx; if (x > X1 || x + w < X0) continue;
      c.fillStyle = col; c.fillRect(x, 907, w, 260);
      c.fillStyle = B.ink; c.fillRect(x, 907, 2, 260);
    }
  }
  c.restore();
  // 色块带上的小标签
  c.save(); c.fillStyle = B.white; c.font = '700 15px ' + FONT_UI; c.textAlign = 'left';
  for (let k = -1; k <= 3; k += 1) {
    const ox = start + k * period;
    const x = ox + 16;
    if (x > X0 - 50 && x < X1 + 50) c.fillText('R · G · B — 1919', x, 934);
  }
  c.restore();
}

// ---------------------------------------------------------------------------
// 比例标尺与结构辅助线（跟随 pose，中心构图）
// ---------------------------------------------------------------------------

function tag(c, text, x, y, align = 'left', bg = B.paper) {
  c.save();
  c.font = '700 13px ' + FONT_UI;
  const w = c.measureText(text).width + 16; const h = 24;
  const left = align === 'right' ? x - w : (align === 'center' ? x - w / 2 : x);
  c.fillStyle = bg; c.fillRect(left, y - 17, w, h);
  c.strokeStyle = B.ink; c.lineWidth = 1.8; c.strokeRect(left + 0.9, y - 16.1, w - 1.8, h - 1.8);
  c.fillStyle = B.ink; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(text, left + 8, y);
  c.restore();
  return { left, right: left + w, top: y - 17, bottom: y + 7 };
}

function leader(c, a, b, color = B.ink) {
  c.save(); c.strokeStyle = color; c.lineWidth = 1.8; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.restore();
  c.fillStyle = color; c.beginPath(); c.arc(a.x, a.y, 3.6, 0, TAU); c.fill();
}

function drawHeroGuides(c, pose, alpha) {
  if (alpha <= 0.002) return;
  const b = pose.bike; const p = pose.pelican;
  c.save();
  c.globalAlpha = alpha;
  // 轮组构造圆与外接方 + 轮心十字
  for (const wh of [b.wheels.rear, b.wheels.front]) {
    c.save(); c.strokeStyle = B.blue; c.lineWidth = 2; c.setLineDash([7, 6]); c.beginPath(); c.arc(wh.center.x, wh.center.y, wh.radius + 18, 0, TAU); c.stroke();
    c.setLineDash([]); c.strokeStyle = B.ink; c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(wh.center.x - 24, wh.center.y); c.lineTo(wh.center.x + 24, wh.center.y); c.stroke();
    c.beginPath(); c.moveTo(wh.center.x, wh.center.y - 24); c.lineTo(wh.center.x, wh.center.y + 24); c.stroke(); c.restore();
  }
  // 轴距线
  const hubY = b.rearHub.y;
  c.save(); c.strokeStyle = B.blue; c.lineWidth = 2.2; c.setLineDash([9, 6]); c.beginPath(); c.moveTo(b.rearHub.x, hubY); c.lineTo(b.frontHub.x, hubY); c.stroke(); c.restore();
  for (const xh of [b.rearHub.x, b.frontHub.x]) { c.fillStyle = B.ink; c.fillRect(xh - 1.8, hubY - 12, 3.6, 24); }
  tag(c, '轴距 350  ·  ACHSSTAND', 500, hubY - 24, 'center', B.white);
  // 半径标注
  const ang = -2.42; const rp = { x: b.rearWheel.center.x + Math.cos(ang) * 118, y: b.rearWheel.center.y + Math.sin(ang) * 118 };
  c.save(); c.strokeStyle = B.red; c.lineWidth = 2.4; c.beginPath(); c.moveTo(b.rearWheel.center.x, b.rearWheel.center.y); c.lineTo(rp.x, rp.y); c.stroke(); c.restore();
  c.fillStyle = B.red; c.beginPath(); c.arc(rp.x, rp.y, 4.5, 0, TAU); c.fill();
  leader(c, { x: 150, y: 606 }, rp, B.red);
  tag(c, '○ 正圆  R = 118', 42, 610, 'left', B.white);
  // 曲柄圆
  c.save(); c.strokeStyle = B.blue; c.lineWidth = 2; c.setLineDash([4, 4]); c.beginPath(); c.arc(b.frame.bb.x, b.frame.bb.y, 40, 0, TAU); c.stroke(); c.restore();
  // 反关节飞节
  const hock = p.legs.near.hock;
  leader(c, { x: 120, y: 742 }, hock, B.ink);
  tag(c, '∠ 反关节 · 飞节', 42, 764, 'left', B.white);
  // 喉囊半圆
  const po = p.pouch; const arcMid = { x: (po.base.x + po.tip.x) / 2, y: po.bottom.y - 4 };
  leader(c, { x: 930, y: 430 }, arcMid, B.ink);
  tag(c, '◗ 半圆喉囊', 936, 418, 'left', B.white);
  // 三角车架
  const tc = { x: (b.frame.seatCluster.x + b.frame.bb.x + b.frame.topTubeFront.x) / 3, y: (b.frame.seatCluster.y + b.frame.bb.y + b.frame.topTubeFront.y) / 3 };
  leader(c, { x: 690, y: 640 }, tc, B.blue);
  tag(c, '△ 主三角', 696, 630, 'left', B.white);
  c.restore();
}

// ---------------------------------------------------------------------------
// 拆解教学网格（6×3 · 18 件标准零件）
// ---------------------------------------------------------------------------

function drawDecompGrid(c, local) {
  const ga = gridAlpha(local);
  if (ga <= 0.002) return;
  const pw = GRID.cols * GRID.cw; const ph = GRID.rows * GRID.ch;
  c.save();
  c.globalAlpha = ga;
  // 纸底板 + 墨框
  c.fillStyle = '#F7F1E4'; c.fillRect(GRID.x - 11, GRID.y - 11, pw + 22, ph + 22);
  c.strokeStyle = B.ink; c.lineWidth = 3.2; c.strokeRect(GRID.x - 9.5, GRID.y - 9.5, pw + 19, ph + 19);
  // 网格
  c.strokeStyle = B.ink; c.lineWidth = 1.6;
  for (let i = 0; i <= GRID.cols; i += 1) { const x = GRID.x + i * GRID.cw; c.beginPath(); c.moveTo(x, GRID.y); c.lineTo(x, GRID_BOTTOM); c.stroke(); }
  for (let j = 0; j <= GRID.rows; j += 1) { const y = GRID.y + j * GRID.ch; c.beginPath(); c.moveTo(GRID.x, y); c.lineTo(GRID.x + pw, y); c.stroke(); }
  // 顶部标题条（右侧对齐于标题区旁）
  c.textAlign = 'right'; c.fillStyle = B.ink;
  c.font = '800 19px ' + FONT_UI; if ('letterSpacing' in c) c.letterSpacing = '1.2px';
  const headText = 'ZERLEGUNG  /  拆解练习：形式追随功能';
  c.fillText(headText, GRID.x + pw, GRID.y - 22);
  const headW = c.measureText(headText).width;
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  // 标题条左侧红色小方块
  c.fillStyle = B.red; c.fillRect(GRID.x + pw - headW - 24, GRID.y - 37, 14, 14);
  // 单元格编号与名称
  for (let i = 0; i < PARTS.length; i += 1) {
    const part = PARTS[i]; const cell = slotCell(i); const left = cell.left; const top = cell.top;
    c.fillStyle = B.ink; c.textAlign = 'left';
    c.font = '800 15px ' + FONT_UI; c.fillText(part.code, left + 9, top + 21);
    // 右上角类别小色点（红黄蓝轮转，像印刷套准色标）
    c.fillStyle = [B.red, B.yellow, B.blue][i % 3]; c.fillRect(left + GRID.cw - 20, top + 10, 10, 10);
    // 底部名称
    c.fillStyle = B.ink; c.font = '800 11px ' + FONT_UI; if ('letterSpacing' in c) c.letterSpacing = '1.4px';
    c.fillText(part.en, left + 9, top + GRID.ch - 25);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.font = '600 13px ' + FONT_ZH; c.fillStyle = B.ink; c.fillText(part.zh, left + 9, top + GRID.ch - 8);
  }
  // 角标配准记号
  for (const [cx, cy, sx, sy] of [[GRID.x - 11, GRID.y - 11, 1, 1], [GRID.x + pw + 11, GRID.y - 11, -1, 1], [GRID.x - 11, GRID_BOTTOM + 11, 1, -1], [GRID.x + pw + 11, GRID_BOTTOM + 11, -1, -1]]) {
    c.strokeStyle = B.ink; c.lineWidth = 1.8; c.beginPath(); c.moveTo(cx + sx * 16, cy); c.lineTo(cx, cy); c.lineTo(cx, cy + sy * 16); c.stroke();
  }
  c.restore();
}

// ---------------------------------------------------------------------------
// 强拍吸附的回弹圈 + KLICK!
// ---------------------------------------------------------------------------

const SNAP_LOCAL = FILM_CUES.bauhaus.local.snap;
const SNAP_END_LOCAL = FILM_CUES.bauhaus.local.end;

function drawSnapFlash(c, local) {
  const u = (local - SNAP_LOCAL) / 0.34;
  if (u < 0 || u > 1) return;
  const a = 1 - u;
  c.save(); c.globalAlpha = a;
  // 向外弹出的短刻度（不横穿主角）
  c.strokeStyle = B.ink; c.lineWidth = 3.4; c.lineCap = 'butt';
  for (let i = 0; i < 16; i += 1) {
    const ang = (i / 16) * TAU + 0.18;
    const r0 = 300 + u * 46; const r1 = r0 + (i % 2 === 0 ? 26 : 14);
    c.beginPath(); c.moveTo(500 + Math.cos(ang) * r0, 650 + Math.sin(ang) * r0); c.lineTo(500 + Math.cos(ang) * r1, 650 + Math.sin(ang) * r1); c.stroke();
  }
  // 8 个色块小方朝外弹出
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * TAU + 0.52; const r = 330 + u * 64;
    c.save(); c.translate(500 + Math.cos(ang) * r, 650 + Math.sin(ang) * r); c.rotate(ang);
    c.fillStyle = [B.red, B.yellow, B.blue, B.ink][i % 4]; c.fillRect(-6.5, -6.5, 13, 13); c.restore();
  }
  // 拟声词
  c.translate(898, 286); c.rotate(-0.07);
  c.font = '800 34px ' + FONT_UI; c.textAlign = 'left'; c.fillStyle = B.ink; c.fillText('KLICK!', 0, 0);
  c.fillStyle = B.red; c.fillRect(-14, -25, 7, 26);
  c.restore();
}

// ---------------------------------------------------------------------------
// 屏幕固定题卡（包豪斯网格 / 无衬线 / 红黄蓝块）
// ---------------------------------------------------------------------------

function titleAlpha(local) { return smoothstep(0.0, 0.42, local) * (1 - smoothstep(5.5, 5.96, local)); }

/** 窄版包豪斯题卡：整卡（含小字）严格位于舞台安全交集 x∈[352,648]、y∈[14,238] 内。 */
function drawTitle(c, local) {
  const a = titleAlpha(local);
  if (a <= 0.002) return;
  c.save(); c.globalAlpha = a; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  const x = 356;
  // 引题行：黑方块 + 课程名；右侧 FORMLEHRE
  c.fillStyle = B.ink; c.fillRect(x, 18, 11, 11);
  c.font = '700 13px ' + FONT_UI; if ('letterSpacing' in c) c.letterSpacing = '1.8px';
  c.fillStyle = B.ink; c.fillText('VORKURS · 造型基础课', x + 20, 29);
  c.textAlign = 'right'; c.font = '700 12px ' + FONT_UI; if ('letterSpacing' in c) c.letterSpacing = '1.8px';
  c.fillText('FORMLEHRE', 644, 29);
  c.textAlign = 'left'; if ('letterSpacing' in c) c.letterSpacing = '0px';
  c.fillRect(x, 35, 288, 2.4);
  // 中文主标题：两行错落无衬线（包豪斯 / 几何现代主义）
  c.font = '900 58px ' + FONT_ZH; c.fillStyle = B.ink; c.fillText('包豪斯', x - 2, 91);
  c.font = '900 44px ' + FONT_ZH; c.fillStyle = B.ink; c.fillText('几何现代主义', x - 1, 140);
  // 右上三原色三形（黄三角 / 红方 / 蓝圆）
  c.save(); c.strokeStyle = B.ink; c.lineWidth = 2.8; c.lineJoin = 'round';
  c.fillStyle = B.yellow; c.beginPath(); c.moveTo(551, 56); c.lineTo(531, 92); c.lineTo(571, 92); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = B.red; c.fillRect(580, 64, 26, 26); c.strokeRect(580, 64, 26, 26);
  c.fillStyle = B.blue; c.beginPath(); c.arc(627, 77, 12, 0, TAU); c.fill(); c.stroke();
  c.restore();
  // 三色规线
  c.fillStyle = B.red; c.fillRect(x, 150, 150, 9);
  c.fillStyle = B.yellow; c.fillRect(x + 156, 150, 74, 9);
  c.fillStyle = B.blue; c.fillRect(x + 236, 150, 48, 9);
  // 英文题名（两行无衬线 + 字距）
  c.font = '800 25px ' + FONT_UI; c.fillStyle = B.ink; if ('letterSpacing' in c) c.letterSpacing = '3px';
  c.fillText('BAUHAUS', x, 179);
  c.font = '700 17px ' + FONT_UI; if ('letterSpacing' in c) c.letterSpacing = '1.7px';
  c.fillText('GEOMETRIC MODERNISM', x, 200);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  // 年代与地点
  c.font = '800 19px ' + FONT_UI; c.fillStyle = B.blue; c.fillText('1919–1920s', x, 222);
  const wEra = c.measureText('1919–1920s').width;
  c.fillStyle = B.ink; c.beginPath(); c.arc(x + wEra + 11, 214.5, 3.8, 0, TAU); c.fill();
  c.font = '600 15px ' + FONT_ZH; c.fillStyle = B.ink;
  c.fillText('魏玛 · 德绍', x + wEra + 22, 221);
  // 底规线 + 端头红方
  c.fillStyle = B.ink; c.fillRect(x, 229.5, 288, 2.2);
  c.fillStyle = B.red; c.fillRect(634, 225, 10, 10);
  c.restore();
}

// ---------------------------------------------------------------------------
// 入口
// ---------------------------------------------------------------------------

/** 纯函数：把版块 14 画满可视逻辑画幅（舞台已 translate(dx)，pose 已 shift -dx）。 */
export function renderAt(ctx, env) {
  if (!ctx || !env || !env.pose) return;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const dx = Number.isFinite(env.dx) ? env.dx : 296.296667 * (3 - local);
  const pose = env.pose;
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // 米白印刷纸底
  ctx.fillStyle = B.paper; ctx.fillRect(X0, -200, X1 - X0, 1400);
  // 远景构成主义建筑（视差 0.42×）
  withParallax(ctx, { dx }, 0.42, (c) => { drawFarArchitecture(c, local); });
  // 中景：同心圆构成、细网格分栏线、基线、标尺与底部色块带（世界 1.0×）
  drawRightComposition(ctx, local, dx);
  drawWorldRules(ctx, local);
  drawRulerAndGround(ctx, local, dx);
  ctx.restore();
  // 屏幕固定层：主角（始终居中）、设计课辅助线、拆解网格、强拍反馈、胶印颗粒与题卡
  withScreenSpace(ctx, { dx }, (c) => {
    const centered = env.screenPose || env.pose;
    // 拆解教学网格先铺纸底板，零件才画在格位之上
    drawDecompGrid(c, local);
    // 主角：包豪斯几何零件重绘（拆解窗口内按槽位平移）
    drawBauhausHero(c, centered, local);
    // 设计课般的辅助线 / 比例标尺（跟随居中的 pose）
    drawHeroGuides(c, centered, guideAlpha(local));
    drawSnapFlash(c, local);
    drawGrain(c, { x: -388.89, y: 0, width: 1777.78, height: 1000 }, { seed: 1420, alpha: 0.10, size: 170, dark: 0.3, light: 0.25 });
    drawTitle(c, local);
  });
}