/**
 * s02_egypt.js — 古埃及壁画（约前 1300 年）
 * 做旧莎草纸 / 石灰壁面、红色打格底稿、莲花几何彩带、神庙柱廊与翼日轮、
 * 竖排象形文字与侧身侍者；正面律重绘的鹈鹕与几何平面单车。
 * 本地 2.0s（全局 CUES.egyptFreeze = 13.0）放慢定格摆出标准侧身像，
 * 4.4s 前通过平滑时间追赶完全回到 computePose(t) 并继续蹬向下一道画框。
 */
import * as kit from '../kit/index.js';
import {
  computePose, spokeSegments, bodyPath, headPath, tailPath, wingPath, pouchPath,
  upperBillPath, lowerBillPath, featherPath, taperedRibbon,
} from '../rig/index.js';
import { CUES, ERAS } from '../beat/timeline.js';

const { seededRandom, traceSmooth, withAlpha, TAU, clamp, lerp, smoothstep, window01, drawText } = kit;

const LEFT = -3500 / 9, RIGHT = 12500 / 9, VIEW_W = RIGHT - LEFT, OX = -LEFT;
// 远景宽幅出血（覆盖卷轴边界进出场时的极端偏移）。
const FAR_L = -1030, FAR_R = 2150, FAR_W = FAR_R - FAR_L;
const PARALLAX = 0.38; // 远景屏幕速度 ≈ 0.38 × SCROLL_SPEED
const START = ERAS[1].start, FREEZE_T = CUES.egyptFreeze;   // 13.0
const L_FREEZE = FREEZE_T - START;                          // 2.0
const L_HOLD_END = 3.2, L_RESTORED = 4.4;

// 埃及色盘：金黄、青金石蓝、赤陶、黑墨、纸本奶白
const E = {
  ink: '#1d150e', inkSoft: 'rgba(29,21,14,0.62)',
  gold: '#d9a441', goldLt: '#efca70', goldDk: '#a8762a',
  lapis: '#1e4d8f', lapisDk: '#153969', lapisLt: '#3b74b5',
  terra: '#b6552f', terraDk: '#8a3b21', terraLt: '#d37c4d',
  turq: '#2d8b84', cream: '#f4e7c6', creamDk: '#dcc28c',
  white: '#f8f0dc', paper: '#e7c888',
};

// ---------------------------------------------------------------- helpers
function poly(g, pts, fill, stroke, lw) {
  g.beginPath();
  for (let i = 0; i < pts.length; i++) { if (i === 0) g.moveTo(pts[i][0], pts[i][1]); else g.lineTo(pts[i][0], pts[i][1]); }
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 2; g.lineJoin = 'round'; g.stroke(); }
}
function smoothShape(g, pts, fill, stroke, lw, tension) {
  g.beginPath(); traceSmooth(g, pts, true, tension === undefined ? 0.5 : tension);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 2; g.lineJoin = 'round'; g.stroke(); }
}
function star4(g, x, y, r, color, rot) {
  g.save(); g.translate(x, y); g.rotate(rot || 0); g.fillStyle = color; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, rr = i % 2 ? r * 0.3 : r; if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath(); g.fill(); g.restore();
}
function qpt(p0, c, p1, t) {
  const u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]];
}

// ---------------------------------------------------------------- hieroglyph pictograms (drawn from paths, no font dependency)
function drawGlyph(g, type, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 2.3; g.strokeStyle = E.ink;
  switch (type) {
    case 'ankh': {
      g.beginPath(); g.ellipse(0, -9, 5.4, 7.8, 0, 0, TAU); g.fillStyle = col; g.fill(); g.stroke();
      g.lineWidth = 3.4; g.beginPath(); g.moveTo(0, -1); g.lineTo(0, 19); g.moveTo(-9, 3); g.lineTo(9, 3); g.stroke(); break;
    }
    case 'eye': {
      g.beginPath(); g.moveTo(-15, 0); g.quadraticCurveTo(0, -10, 15, 0); g.quadraticCurveTo(0, 8, -15, 0); g.closePath();
      g.fillStyle = '#f8f0dc'; g.fill(); g.stroke();
      g.fillStyle = E.ink; g.beginPath(); g.arc(0, -1, 4.2, 0, TAU); g.fill();
      g.lineWidth = 2.6; g.beginPath(); g.moveTo(-16, -8); g.quadraticCurveTo(0, -14, 14, -9); g.stroke();
      g.beginPath(); g.moveTo(-15, 0); g.lineTo(-22, 2); g.lineTo(-20, 9); g.stroke();
      g.beginPath(); g.moveTo(15, 0); g.quadraticCurveTo(19, 6, 14, 10); g.stroke(); break;
    }
    case 'bird': {
      g.fillStyle = col; g.beginPath(); g.ellipse(-2, 4, 9.5, 6.5, -0.2, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.arc(7, -5, 3.7, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(10, -6); g.lineTo(18, -3); g.lineTo(10, -2); g.closePath(); g.fill(); g.stroke();
      g.lineWidth = 2; g.beginPath(); g.moveTo(-11, 4); g.lineTo(-18, 9); g.moveTo(0, 10.5); g.lineTo(0, 18); g.moveTo(4, 10.5); g.lineTo(5, 18); g.moveTo(-4, 3); g.quadraticCurveTo(1, -2, 6, 3); g.stroke(); break;
    }
    case 'reed': {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, 18); g.quadraticCurveTo(-9, 2, -3, -17); g.quadraticCurveTo(5, -4, 0, 18); g.closePath(); g.fill(); g.stroke();
      g.lineWidth = 1.9; g.beginPath(); g.moveTo(3, 10); g.quadraticCurveTo(10, -2, 8, -12); g.stroke(); break;
    }
    case 'sun': {
      g.fillStyle = col; g.beginPath(); g.arc(0, 0, 8.2, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = E.ink; g.beginPath(); g.arc(0, 0, 1.9, 0, TAU); g.fill();
      g.lineWidth = 2; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; g.beginPath(); g.moveTo(Math.cos(a) * 11.5, Math.sin(a) * 11.5); g.lineTo(Math.cos(a) * 15.5, Math.sin(a) * 15.5); g.stroke(); } break;
    }
    case 'water': {
      g.strokeStyle = E.ink; g.lineWidth = 5; g.beginPath(); g.moveTo(-15, 0);
      for (let i = 1; i <= 8; i++) g.lineTo(-15 + i * 3.75, i % 2 ? -3.8 : 3.8); g.stroke();
      g.strokeStyle = col; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-15, 0);
      for (let i = 1; i <= 8; i++) g.lineTo(-15 + i * 3.75, i % 2 ? -3.8 : 3.8); g.stroke(); break;
    }
    case 'loaf': {
      g.fillStyle = col; g.beginPath(); g.moveTo(-12, 4); g.arc(0, 4, 12, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-15, 10); g.lineTo(15, 10); g.stroke(); break;
    }
    case 'arm': {
      g.strokeStyle = E.ink; g.lineWidth = 8.4; g.beginPath(); g.moveTo(-6, -8); g.lineTo(8, -4); g.lineTo(2, 9); g.stroke();
      g.strokeStyle = col; g.lineWidth = 4.4; g.beginPath(); g.moveTo(-6, -8); g.lineTo(8, -4); g.lineTo(2, 9); g.stroke(); break;
    }
    case 'basket': {
      g.fillStyle = col; g.beginPath(); g.moveTo(-13, -4); g.lineTo(13, -4); g.quadraticCurveTo(10, 10, 0, 11); g.quadraticCurveTo(-10, 10, -13, -4); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.arc(0, -5, 11, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); break;
    }
    case 'cobra': {
      g.strokeStyle = E.ink; g.lineWidth = 4.2; g.beginPath(); g.moveTo(0, 16); g.bezierCurveTo(-10, 8, 10, 2, 2, -6); g.stroke();
      g.strokeStyle = col; g.lineWidth = 2.1; g.beginPath(); g.moveTo(0, 16); g.bezierCurveTo(-10, 8, 10, 2, 2, -6); g.stroke();
      g.fillStyle = col; g.beginPath(); g.ellipse(2, -10, 6.5, 7.2, 0.1, 0, TAU); g.fill(); g.lineWidth = 2.1; g.strokeStyle = E.ink; g.stroke();
      g.fillStyle = E.ink; g.beginPath(); g.arc(0.5, -11, 1.4, 0, TAU); g.fill(); break;
    }
    case 'feather': {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, 18); g.quadraticCurveTo(-10, 4, -4, -18); g.quadraticCurveTo(8, -8, 0, 18); g.closePath(); g.fill(); g.stroke();
      g.lineWidth = 1.7; g.beginPath(); g.moveTo(0, 16); g.lineTo(-2, -12); g.stroke(); break;
    }
    case 'scarab': {
      g.fillStyle = col; g.beginPath(); g.ellipse(0, 3, 8, 10, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.arc(0, -9, 4.2, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0, -5); g.lineTo(0, 12); g.stroke();
      for (const sg of [-1, 1]) { g.beginPath(); g.moveTo(sg * 7, -3); g.lineTo(sg * 14, -8); g.moveTo(sg * 8, 3); g.lineTo(sg * 15, 4); g.moveTo(sg * 7, 9); g.lineTo(sg * 13, 15); g.stroke(); } break;
    }
    case 'djed': {
      g.fillStyle = col; g.fillRect(-4, -10, 8, 27); g.strokeRect(-4, -10, 8, 27);
      for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? col : E.gold; g.fillRect(-10 + k * 1.4, -13 + k * 5, 20 - k * 2.8, 3.6); g.strokeRect(-10 + k * 1.4, -13 + k * 5, 20 - k * 2.8, 3.6); } break;
    }
    case 'lotus': {
      g.fillStyle = col; g.beginPath(); g.moveTo(0, 8); g.quadraticCurveTo(-10, 0, -9, -9); g.quadraticCurveTo(-2, -8, 0, 2); g.quadraticCurveTo(2, -14, 7, -16); g.quadraticCurveTo(11, -4, 0, 8); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0, 8); g.lineTo(0, 19); g.stroke(); break;
    }
    case 'owl': {
      g.fillStyle = col; g.beginPath(); g.ellipse(0, 4, 9, 10, 0, 0, TAU); g.fill(); g.stroke();
      g.beginPath(); g.arc(0, -9, 8, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#f8f0dc'; g.beginPath(); g.arc(-3.5, -9, 2.6, 0, TAU); g.arc(3.5, -9, 2.6, 0, TAU); g.fill();
      g.fillStyle = E.ink; g.beginPath(); g.arc(-3.5, -9, 1.2, 0, TAU); g.arc(3.5, -9, 1.2, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(0, -8); g.lineTo(0, -4); g.lineTo(3, -6); g.stroke(); break;
    }
    case 'mouth': {
      g.fillStyle = col; g.beginPath(); g.moveTo(-15, 0); g.quadraticCurveTo(-5, -8, 0, -2); g.quadraticCurveTo(5, -8, 15, 0); g.quadraticCurveTo(5, 8, 0, 3); g.quadraticCurveTo(-5, 8, -15, 0); g.closePath(); g.fill(); g.stroke(); break;
    }
    case 'hand': {
      g.fillStyle = col; g.beginPath(); g.moveTo(-6, 4); g.quadraticCurveTo(-8, -10, 0, -12); g.quadraticCurveTo(8, -10, 7, 4); g.lineTo(9, 14); g.lineTo(4, 18); g.lineTo(-5, 17); g.lineTo(-8, 10); g.closePath(); g.fill(); g.stroke();
      g.lineWidth = 1.8; g.beginPath(); g.moveTo(-1, -10); g.lineTo(-1, 2); g.moveTo(3, -9); g.lineTo(3, 2); g.stroke(); break;
    }
    case 'viper': {
      g.strokeStyle = E.ink; g.lineWidth = 5.2; g.beginPath(); g.moveTo(-15, 6); g.quadraticCurveTo(-6, -9, 2, 0); g.quadraticCurveTo(8, 7, 13, -2); g.stroke();
      g.strokeStyle = col; g.lineWidth = 2.7; g.beginPath(); g.moveTo(-15, 6); g.quadraticCurveTo(-6, -9, 2, 0); g.quadraticCurveTo(8, 7, 13, -2); g.stroke();
      g.fillStyle = col; g.beginPath(); g.ellipse(15, -3, 4.6, 3, -0.4, 0, TAU); g.fill(); g.strokeStyle = E.ink; g.lineWidth = 2; g.stroke(); break;
    }
    default: {
      g.fillStyle = col; g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill(); g.stroke();
    }
  }
  g.restore();
}

// ---------------------------------------------------------------- cached wall base
const FAR_KEY = 's02_egypt_far_v8';    // 远景：墙面底纹 + 红色打格 + 柱廊 / 额枋 / 翼日轮
const MID_KEY = 's02_egypt_mid_v8';    // 中景：莲花彩带 / 王名圈 / 象形文字柱 / 侍者 / 石阶
const VIG_KEY = 's02_egypt_vignette_v8';
const GLYPH_TYPES = ['ankh', 'eye', 'bird', 'reed', 'sun', 'water', 'loaf', 'arm', 'basket', 'cobra', 'feather', 'scarab', 'djed', 'lotus', 'owl', 'mouth', 'hand', 'viper'];
const GLYPH_COLS = [E.lapis, E.lapisLt, E.terra, E.gold, E.turq, E.goldDk, E.lapis];

function drawLotusBand(g, y0) {
  g.save();
  g.fillStyle = E.ink; g.fillRect(LEFT, y0, VIEW_W, 48);
  g.fillStyle = E.gold; g.fillRect(LEFT, y0 + 4, VIEW_W, 4.4);
  g.fillStyle = E.lapis; g.fillRect(LEFT, y0 + 8.4, VIEW_W, 30);
  g.fillStyle = 'rgba(8,18,38,0.35)'; g.fillRect(LEFT, y0 + 34, VIEW_W, 4.4);
  const unit = 58;
  let idx = 0;
  for (let x = LEFT - 12; x < RIGHT + unit; x += unit, idx++) {
    const cx = x + unit / 2;
    if (idx % 2 === 0) {
      // open lotus fan
      for (let k = -2; k <= 2; k++) {
        g.save(); g.translate(cx, y0 + 36); g.rotate(k * 0.34);
        g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-7.5, -10, -4.2, -21); g.quadraticCurveTo(0, -27.5, 4.2, -21); g.quadraticCurveTo(7.5, -10, 0, 0); g.closePath();
        g.fillStyle = k === 0 ? E.gold : (Math.abs(k) === 1 ? '#f1dfb5' : E.terra); g.fill();
        g.strokeStyle = E.ink; g.lineWidth = 1.7; g.stroke();
        g.beginPath(); g.moveTo(0, -2); g.lineTo(0, -19); g.strokeStyle = 'rgba(29,21,14,0.4)'; g.lineWidth = 1.1; g.stroke();
        g.restore();
      }
      g.fillStyle = E.gold; g.beginPath(); g.ellipse(cx, y0 + 36, 12, 4, 0, 0, TAU); g.fill(); g.strokeStyle = E.ink; g.lineWidth = 1.7; g.stroke();
    } else {
      // closed lotus bud + leaves
      g.fillStyle = E.terra; g.beginPath(); g.moveTo(cx, y0 + 36); g.quadraticCurveTo(cx - 10, y0 + 26, cx, y0 + 11); g.quadraticCurveTo(cx + 10, y0 + 26, cx, y0 + 36); g.closePath(); g.fill();
      g.strokeStyle = E.ink; g.lineWidth = 1.7; g.stroke();
      g.beginPath(); g.moveTo(cx - 2, y0 + 32); g.quadraticCurveTo(cx - 12, y0 + 26, cx - 14, y0 + 17); g.strokeStyle = E.gold; g.lineWidth = 2.4; g.stroke();
      g.beginPath(); g.moveTo(cx + 2, y0 + 32); g.quadraticCurveTo(cx + 12, y0 + 26, cx + 14, y0 + 17); g.stroke();
      g.fillStyle = E.gold; g.beginPath(); g.arc(cx, y0 + 13, 2.4, 0, TAU); g.fill();
    }
    // divider
    g.strokeStyle = 'rgba(217,164,65,0.85)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + unit, y0 + 12); g.lineTo(x + unit, y0 + 35); g.stroke();
    g.fillStyle = E.gold; g.beginPath(); g.arc(x + unit, y0 + 22.5, 2.2, 0, TAU); g.fill();
  }
  g.fillStyle = E.ink; g.fillRect(LEFT, y0 + 38.4, VIEW_W, 3.6);
  g.fillStyle = E.terra; g.fillRect(LEFT, y0 + 42, VIEW_W, 2.2);
  g.fillStyle = E.gold; g.fillRect(LEFT, y0 + 44.2, VIEW_W, 3.8);
  g.restore();
}

function drawWingedSun(g, cx, cy) {
  g.save();
  // rays
  g.strokeStyle = 'rgba(214,161,62,0.62)'; g.lineWidth = 2.4; g.lineCap = 'round';
  for (let i = 0; i < 25; i++) {
    const a = -Math.PI * 1.14 + i * (Math.PI * 1.28 / 24), r0 = 43, r1 = i % 2 ? 51 : 58;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
  }
  for (const dir of [-1, 1]) {
    for (let row = 2; row >= 0; row--) {
      const N = 11 - row * 2, len = 200 - row * 36;
      const col = [E.lapis, E.gold, E.terra][row];
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        const px = cx + dir * (32 + t * len);
        const py = cy + (row - 1) * 13 - 13 * Math.sin(t * Math.PI * 0.5) - t * 5;
        g.save(); g.translate(px, py); g.rotate(dir > 0 ? (-0.24 + t * 0.30) : (Math.PI + 0.24 - t * 0.30));
        g.beginPath(); g.ellipse(0, 0, 15.5 + row * 1.5, 5.8, 0, 0, TAU);
        g.fillStyle = col; g.fill(); g.strokeStyle = E.ink; g.lineWidth = 2.1; g.stroke();
        g.strokeStyle = 'rgba(248,240,220,0.55)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-10, -0.6); g.lineTo(8, -0.6); g.stroke();
        g.restore();
      }
    }
  }
  // disk
  g.fillStyle = E.ink; g.beginPath(); g.arc(cx, cy, 37, 0, TAU); g.fill();
  g.fillStyle = E.gold; g.beginPath(); g.arc(cx, cy, 33.4, 0, TAU); g.fill();
  g.strokeStyle = E.ink; g.lineWidth = 5.4; g.beginPath(); g.arc(cx, cy, 27.4, 0, TAU); g.stroke();
  g.fillStyle = E.terra; g.beginPath(); g.arc(cx, cy, 24.8, 0, TAU); g.fill();
  g.fillStyle = E.terraDk; g.beginPath(); g.arc(cx + 5, cy + 6, 18, 0, TAU); g.fill();
  g.fillStyle = E.goldLt; g.beginPath(); g.arc(cx - 6, cy - 7, 11, 0, TAU); g.fill();
  g.fillStyle = E.ink; g.beginPath(); g.arc(cx - 6, cy - 7, 4.4, 0, TAU); g.fill();
  // uraeus cobra below disk
  g.strokeStyle = E.ink; g.lineWidth = 5.2; g.beginPath(); g.moveTo(cx, cy + 37); g.quadraticCurveTo(cx - 12, cy + 46, cx - 2, cy + 53); g.quadraticCurveTo(cx + 8, cy + 58, cx + 11, cy + 51); g.stroke();
  g.strokeStyle = E.goldLt; g.lineWidth = 2.6; g.beginPath(); g.moveTo(cx, cy + 37); g.quadraticCurveTo(cx - 12, cy + 46, cx - 2, cy + 53); g.quadraticCurveTo(cx + 8, cy + 58, cx + 11, cy + 51); g.stroke();
  g.fillStyle = E.terra; g.beginPath(); g.ellipse(cx + 11, cy + 50, 4.6, 6.2, 0.2, 0, TAU); g.fill(); g.strokeStyle = E.ink; g.lineWidth = 1.9; g.stroke();
  g.restore();
}

function drawTempleColumn(g, cx, top, bottom, halfW, alpha, faded) {
  g.save(); g.globalAlpha *= alpha;
  const inkC = 'rgba(35,24,13,0.86)';
  const gap = halfW - 3;
  const capB = top + 52, baseT = bottom - 24;
  // shaft
  const shaft = [[cx - gap, capB], [cx + gap, capB], [cx + gap - 2, baseT], [cx - gap + 2, baseT]];
  poly(g, shaft, faded ? '#dcbf89' : '#d9b16b', inkC, 2.2);
  g.fillStyle = 'rgba(132,86,38,0.22)'; poly(g, [[cx + gap * 0.22, capB], [cx + gap, capB], [cx + gap - 2, baseT], [cx + gap * 0.22 - 1, baseT]], 'rgba(132,86,38,0.22)');
  poly(g, [[cx - gap + 1, capB], [cx - gap + 9, capB], [cx - gap + 9, baseT], [cx - gap + 2, baseT]], 'rgba(252,232,184,0.3)');
  g.strokeStyle = 'rgba(80,50,22,0.25)'; g.lineWidth = 1.5;
  for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(cx + k * 6.4, capB + 26); g.lineTo(cx + k * 6.0, baseT - 4); g.stroke(); }
  // painted bands on shaft
  const bands = [[capB + 14, 9, E.lapis], [capB + 23, 5, E.gold], [capB + 28, 4, E.terra], [baseT - 22, 6, E.lapis], [baseT - 16, 4, E.gold]];
  for (const b of bands) { g.fillStyle = b[2]; g.fillRect(cx - gap, b[0], gap * 2, b[1]); g.strokeStyle = inkC; g.lineWidth = 1.3; g.strokeRect(cx - gap, b[0], gap * 2, b[1]); }
  // papyrus-bell capital
  const cap = [[cx - gap + 2, capB], [cx - halfW - 20, capB - 22], [cx - halfW - 19, top + 13]];
  g.beginPath(); g.moveTo(cap[0][0], cap[0][1]); g.quadraticCurveTo(cap[1][0], cap[1][1], cap[2][0], cap[2][1]);
  const lobes = 5, wTop = 2 * halfW + 38;
  for (let i = 0; i < lobes; i++) {
    const xa = cx - halfW - 19 + i * wTop / lobes, xb = xa + wTop / lobes;
    g.quadraticCurveTo(cx - halfW - 26 + (i + 0.5) * wTop / lobes - 4, top - 6, xb, top + 13);
  }
  g.quadraticCurveTo(cx + halfW + 20, capB - 22, cx + gap - 2, capB); g.closePath();
  g.fillStyle = faded ? '#dcbd84' : '#dbb46e'; g.fill(); g.strokeStyle = inkC; g.lineWidth = 2.3; g.stroke();
  // capital petals
  for (let i = 0; i < lobes; i++) {
    const xa = cx - halfW - 19 + i * wTop / lobes, xb = xa + wTop / lobes;
    g.beginPath(); g.moveTo(cx + (i - 2) * 6, capB - 2); g.quadraticCurveTo((xa + xb) / 2 - 6, capB - 24, (xa + xb) / 2, top + 12); g.quadraticCurveTo((xa + xb) / 2 + 7, capB - 22, xb - 6, capB - 1); g.closePath();
    g.fillStyle = [E.lapis, E.gold, E.terra, E.gold, E.lapis][i]; g.globalAlpha *= 0.8; g.fill(); g.globalAlpha /= 0.8; g.strokeStyle = inkC; g.lineWidth = 1.6; g.stroke();
  }
  g.fillStyle = E.gold; g.fillRect(cx - halfW - 21, top + 30, wTop + 4, 6); g.strokeStyle = inkC; g.lineWidth = 1.4; g.strokeRect(cx - halfW - 21, top + 30, wTop + 4, 6);
  g.fillStyle = E.terra; g.fillRect(cx - gap - 2, capB - 2, gap * 2 + 4, 8); g.strokeStyle = inkC; g.strokeRect(cx - gap - 2, capB - 2, gap * 2 + 4, 8);
  // base plinth
  g.fillStyle = faded ? '#d9ba81' : '#d3ad6d'; g.fillRect(cx - gap - 8, baseT, gap * 2 + 16, 13); g.strokeStyle = inkC; g.lineWidth = 2; g.strokeRect(cx - gap - 8, baseT, gap * 2 + 16, 13);
  g.fillStyle = E.lapis; g.globalAlpha *= 0.7; g.fillRect(cx - gap - 8, baseT + 4, gap * 2 + 16, 4); g.globalAlpha /= 0.7;
  g.fillStyle = faded ? '#d5b47a' : '#cfaa68'; g.fillRect(cx - gap - 12, baseT + 13, gap * 2 + 24, 11); g.strokeStyle = inkC; g.strokeRect(cx - gap - 12, baseT + 13, gap * 2 + 24, 11);
  g.restore();
}

function drawArchitrave(g) {
  const y = 190, h = 54;
  g.save();
  g.fillStyle = '#d8b06c'; g.fillRect(FAR_L, y, FAR_W, h);
  g.fillStyle = E.ink; g.fillRect(FAR_L, y, FAR_W, 3.4);
  g.fillStyle = E.lapis; g.fillRect(FAR_L, y + 3.4, FAR_W, 7);
  g.fillStyle = E.gold; g.fillRect(FAR_L, y + 10.4, FAR_W, 4.6);
  g.fillStyle = E.ink; g.fillRect(FAR_L, y + 15, FAR_W, 2.4);
  for (let x = FAR_L, i = 0; x < FAR_R; x += 34, i++) {
    g.fillStyle = i % 2 ? 'rgba(182,85,47,0.78)' : 'rgba(30,77,143,0.76)';
    g.fillRect(x + 4, y + 19, 26, 24);
    g.fillStyle = 'rgba(244,231,198,0.85)'; g.fillRect(x + 12, y + 23, 10, 16);
    g.strokeStyle = 'rgba(29,21,14,0.7)'; g.lineWidth = 1.6; g.strokeRect(x + 4, y + 19, 26, 24); g.strokeRect(x + 12, y + 23, 10, 16);
  }
  g.fillStyle = E.gold; g.fillRect(FAR_L, y + 45, FAR_W, 5);
  g.fillStyle = E.ink; g.fillRect(FAR_L, y + 50, FAR_W, 4);
  g.restore();
}

// red preliminary grid and unfinished sketches
function drawRedDrafts(g) {
  g.save();
  const rng = seededRandom(606);
  g.strokeStyle = 'rgba(170,56,36,1)'; g.lineWidth = 1.15;
  for (let x = FAR_L + 22; x < FAR_R; x += 54) {
    let y = 58;
    while (y < 826) {
      const len = 24 + rng() * 86;
      g.globalAlpha = 0.07 + rng() * 0.085;
      g.beginPath(); g.moveTo(x + (rng() - 0.5) * 1.6, y); g.lineTo(x + (rng() - 0.5) * 1.6, Math.min(826, y + len)); g.stroke();
      y += len + 8 + rng() * 34;
    }
  }
  for (let y = 78; y < 826; y += 54) {
    let x = FAR_L + 6;
    while (x < FAR_R - 8) {
      const len = 30 + rng() * 110;
      g.globalAlpha = 0.06 + rng() * 0.075;
      g.beginPath(); g.moveTo(x, y + (rng() - 0.5) * 1.4); g.lineTo(Math.min(FAR_R - 4, x + len), y + (rng() - 0.5) * 1.4); g.stroke();
      x += len + 10 + rng() * 40;
    }
  }
  // stronger canon grid around the main subject (still faint in normal play)
  g.globalAlpha = 0.14; g.lineWidth = 1.35;
  for (let x = 250; x <= 850; x += 50) { g.beginPath(); g.moveTo(x, 224); g.lineTo(x, 850); g.stroke(); }
  for (let y = 228; y <= 850; y += 50) { g.beginPath(); g.moveTo(206, y); g.lineTo(884, y); g.stroke(); }
  g.globalAlpha = 0.26; g.strokeStyle = 'rgba(162,52,34,1)';
  g.strokeRect(206, 228, 678, 622);
  // registration ticks
  for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(206 + i * 84.75, 222); g.lineTo(206 + i * 84.75, 234); g.moveTo(206 + i * 84.75, 844); g.lineTo(206 + i * 84.75, 856); g.stroke(); }
  // unfinished red lotus draft between title and sun
  g.globalAlpha = 0.4; g.lineWidth = 2.2;
  const lx = 524, ly = 150;
  g.beginPath(); g.moveTo(lx, ly + 34); g.quadraticCurveTo(lx - 14, ly + 24, lx, ly + 2); g.quadraticCurveTo(lx + 14, ly + 24, lx, ly + 34); g.stroke();
  g.beginPath(); g.moveTo(lx - 3, ly + 32); g.quadraticCurveTo(lx - 26, ly + 24, lx - 28, ly + 6); g.quadraticCurveTo(lx - 10, ly + 14, lx - 3, ly + 32); g.stroke();
  g.beginPath(); g.moveTo(lx + 3, ly + 32); g.quadraticCurveTo(lx + 26, ly + 24, lx + 28, ly + 6); g.quadraticCurveTo(lx + 10, ly + 14, lx + 3, ly + 32); g.stroke();
  g.beginPath(); g.moveTo(lx, ly + 34); g.lineTo(lx, ly + 54); g.stroke();
  // unfinished seated-figure sketch on the left bleed, behind the servant
  g.globalAlpha = 0.3; g.lineWidth = 2.2;
  g.beginPath(); g.arc(-138, 572, 17, 0, TAU); g.stroke();
  g.beginPath(); g.moveTo(-160, 588); g.quadraticCurveTo(-150, 612, -160, 650); g.lineTo(-168, 700); g.lineTo(-118, 700); g.lineTo(-122, 640); g.lineTo(-110, 590); g.stroke();
  g.beginPath(); g.moveTo(-150, 660); g.lineTo(-90, 660); g.lineTo(-90, 730); g.stroke();
  g.restore();
}

function drawAttendant(g, cx, footY, s, dir, kind, female, seed) {
  g.save(); g.translate(cx, footY); g.scale(dir * s, s);
  const ink = E.ink;
  const skin = female ? '#d8a35a' : '#b3542f';
  const skinShade = female ? '#b98744' : '#8d3d22';
  g.lineCap = 'round'; g.lineJoin = 'round';
  const ribbon = (pts, widths, fill, lw) => taperedRibbon(g, pts.map(p => ({ x: p[0], y: p[1] })), widths, fill, ink, lw === undefined ? 2.6 : lw);

  // rear arm
  ribbon([[-4, -198], [-22, -174], [-18, -146]], [15, 12, 9], skinShade);
  // legs & feet
  ribbon([[-8, -148], [-14, -104], [-16, -8]], [22, 19, 13], skinShade);
  ribbon([[8, -148], [14, -104], [16, -8]], [22, 19, 13], skin);
  g.fillStyle = skin; g.strokeStyle = ink; g.lineWidth = 2.4;
  g.beginPath(); g.ellipse(-10, -4, 16, 4.8, 0.02, 0, TAU); g.fill(); g.stroke();
  g.beginPath(); g.ellipse(22, -4, 17, 5, 0.02, 0, TAU); g.fill(); g.stroke();
  // kilt
  poly(g, [[-21, -152], [21, -152], [27, -90], [12, -84], [-2, -90], [-23, -86]], '#f2e5c3', ink, 2.8);
  g.strokeStyle = 'rgba(29,21,14,0.35)'; g.lineWidth = 1.5;
  for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 7, -146); g.lineTo(i * 8 + 4, -88); g.stroke(); }
  poly(g, [[-2, -150], [10, -150], [12, -92], [1, -86]], '#dbbd82', ink, 2);
  g.fillStyle = E.lapis; g.fillRect(-21, -157, 42, 10); g.strokeStyle = ink; g.lineWidth = 2.2; g.strokeRect(-21, -157, 42, 10);
  g.fillStyle = E.gold; g.fillRect(-4, -157, 8, 10);
  // torso
  poly(g, [[-21, -210], [22, -210], [18, -160], [14, -150], [-17, -150], [-20, -160]], skin, ink, 2.8);
  g.strokeStyle = 'rgba(29,21,14,0.32)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(-8, -196); g.quadraticCurveTo(2, -190, 12, -196); g.stroke();
  // collar
  const collarCols = [E.lapis, E.gold, E.terra, E.turq];
  for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(0, -210, 31 - i * 6, 16 - i * 3.2, 0, 0.05 * Math.PI, 0.95 * Math.PI); g.strokeStyle = collarCols[i]; g.lineWidth = 5.0; g.stroke(); }
  for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(0, -210, 28 - i * 6, 14 - i * 3.2, 0, 0.05 * Math.PI, 0.95 * Math.PI); g.strokeStyle = 'rgba(29,21,14,0.58)'; g.lineWidth = 1.1; g.stroke(); }
  // neck
  g.fillStyle = skin; g.strokeStyle = ink; g.lineWidth = 2.5; g.fillRect(-6, -228, 13, 20); g.strokeRect(-6, -228, 13, 20);
  // wig back
  g.fillStyle = '#1c1611'; g.beginPath(); g.ellipse(0, -243, 23, 23.5, 0, 0, TAU); g.fill(); g.strokeStyle = ink; g.lineWidth = 2.2; g.stroke();
  // face in profile
  g.fillStyle = skin; g.beginPath(); g.ellipse(5, -239, 13.6, 15.6, 0.04, 0, TAU); g.fill(); g.strokeStyle = ink; g.lineWidth = 2.4; g.stroke();
  poly(g, [[15, -245], [24, -237], [15, -233]], skin, ink, 2.2);
  g.beginPath(); g.moveTo(14, -228); g.lineTo(21, -227); g.strokeStyle = ink; g.lineWidth = 1.9; g.stroke();
  // fringe / wig front
  g.fillStyle = '#1c1611'; g.beginPath(); g.moveTo(-19, -246); g.quadraticCurveTo(-10, -264, 6, -265); g.quadraticCurveTo(20, -264, 22, -249); g.quadraticCurveTo(10, -256, 0, -250); g.quadraticCurveTo(-8, -245, -9, -228); g.lineTo(-19, -226); g.closePath(); g.fill(); g.strokeStyle = ink; g.lineWidth = 2; g.stroke();
  // side lappet
  g.fillStyle = '#1c1611'; g.beginPath(); g.moveTo(-20, -232); g.lineTo(-8, -230); g.lineTo(-9, -202); g.lineTo(-20, -204); g.closePath(); g.fill(); g.strokeStyle = ink; g.lineWidth = 2; g.stroke();
  g.strokeStyle = E.lapis; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-18, -220); g.lineTo(-10, -219); g.moveTo(-18, -212); g.lineTo(-10, -211); g.stroke();
  // headband
  g.strokeStyle = E.gold; g.lineWidth = 3.6; g.beginPath(); g.moveTo(-19, -248); g.quadraticCurveTo(0, -257, 21, -250); g.stroke();
  g.strokeStyle = E.lapis; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-19, -245); g.quadraticCurveTo(0, -253, 21, -247); g.stroke();
  // eye
  g.fillStyle = '#f8f0dc'; g.beginPath(); g.moveTo(4, -243); g.quadraticCurveTo(10, -247, 16, -243); g.quadraticCurveTo(10, -239, 4, -243); g.closePath(); g.fill();
  g.strokeStyle = ink; g.lineWidth = 1.9; g.stroke();
  g.fillStyle = ink; g.beginPath(); g.arc(10, -243, 2.5, 0, TAU); g.fill();
  g.lineWidth = 1.8; g.beginPath(); g.moveTo(4, -243); g.lineTo(-3, -243); g.moveTo(5, -249); g.quadraticCurveTo(11, -253, 17, -248); g.stroke();
  // ear + earring
  g.fillStyle = skin; g.beginPath(); g.ellipse(-6, -238, 4, 6, 0.1, 0, TAU); g.fill(); g.strokeStyle = ink; g.lineWidth = 2; g.stroke();
  g.fillStyle = E.gold; g.beginPath(); g.arc(-5, -231, 2.4, 0, TAU); g.fill();
  // front arm + prop
  const hand = { fan: [33, -191], tray: [44, -180], jar: [33, -174], staff: [40, -190] }[kind];
  if (kind === 'fan') {
    g.strokeStyle = ink; g.lineWidth = 5; g.beginPath(); g.moveTo(hand[0] - 4, hand[1]); g.lineTo(58, -282); g.stroke();
    g.strokeStyle = E.gold; g.lineWidth = 2.4; g.beginPath(); g.moveTo(hand[0] - 4, hand[1]); g.lineTo(58, -282); g.stroke();
    const cols = [E.lapis, E.gold, E.terra, '#f4e7c6', E.lapis, E.gold, E.terra];
    for (let i = -3; i <= 3; i++) {
      g.save(); g.translate(58, -282); g.rotate(i * 0.3 + 0.08);
      g.beginPath(); g.ellipse(0, -17, 5.4, 17, 0, 0, TAU); g.fillStyle = cols[i + 3]; g.fill(); g.strokeStyle = ink; g.lineWidth = 2; g.stroke();
      g.beginPath(); g.moveTo(0, -4); g.lineTo(0, -27); g.strokeStyle = 'rgba(29,21,14,0.4)'; g.lineWidth = 1.1; g.stroke();
      g.restore();
    }
    g.fillStyle = E.gold; g.beginPath(); g.ellipse(58, -280, 8, 5, 0.08, 0, TAU); g.fill(); g.strokeStyle = ink; g.lineWidth = 1.8; g.stroke();
    ribbon([[12, -198], [25, -188], hand], [15, 12, 8.5], skin);
  } else if (kind === 'tray') {
    // loaves & fruit on a gold tray
    ribbon([[12, -198], [30, -180], hand], [15, 12, 8.5], skin);
    g.fillStyle = '#c98e43'; for (let i = -1; i <= 1; i++) { g.beginPath(); g.ellipse(hand[0] + i * 14, hand[1] - 9, 8, 7, 0, 0, TAU); g.fill(); g.strokeStyle = ink; g.lineWidth = 2; g.stroke(); }
    g.fillStyle = E.terra; g.beginPath(); g.arc(hand[0] + 22, hand[1] - 10, 6, 0, TAU); g.fill(); g.strokeStyle = ink; g.stroke();
    g.fillStyle = E.gold; g.beginPath(); g.ellipse(hand[0] + 4, hand[1] - 1, 30, 6.4, 0, 0, TAU); g.fill(); g.strokeStyle = ink; g.lineWidth = 2.4; g.stroke();
  } else if (kind === 'jar') {
    ribbon([[12, -198], [24, -182], hand], [15, 12, 8.5], skin);
    g.fillStyle = E.terraLt; g.beginPath(); g.ellipse(hand[0] + 7, hand[1] + 22, 15, 20, 0, 0, TAU); g.fill(); g.strokeStyle = ink; g.lineWidth = 2.6; g.stroke();
    g.fillStyle = E.terra; g.fillRect(hand[0] + 1, hand[1] + 2, 12, 10); g.strokeRect(hand[0] + 1, hand[1] + 2, 12, 10);
    g.fillStyle = E.lapis; g.fillRect(hand[0] - 2, hand[1] + 14, 18, 4); g.fillRect(hand[0] - 2, hand[1] + 30, 18, 3.6);
    g.fillStyle = E.lapisLt; g.beginPath(); g.ellipse(hand[0] + 7, hand[1] + 1, 11, 4, 0, 0, TAU); g.fill(); g.strokeStyle = ink; g.lineWidth = 2.2; g.stroke();
  } else {
    ribbon([[12, -198], [26, -186], hand], [15, 12, 8.5], skin);
    g.strokeStyle = ink; g.lineWidth = 5.6; g.beginPath(); g.moveTo(hand[0] + 5, 2); g.lineTo(hand[0], -270); g.stroke();
    g.strokeStyle = E.gold; g.lineWidth = 2.7; g.beginPath(); g.moveTo(hand[0] + 5, 2); g.lineTo(hand[0], -270); g.stroke();
    for (let i = -1; i <= 1; i++) { g.save(); g.translate(hand[0], -270); g.rotate(i * 0.45); g.beginPath(); g.ellipse(0, -12, 4.4, 12.5, 0, 0, TAU); g.fillStyle = i === 0 ? E.gold : E.lapis; g.fill(); g.strokeStyle = ink; g.lineWidth = 1.9; g.stroke(); g.restore(); }
  }
  // hand
  g.fillStyle = skin; g.strokeStyle = ink; g.lineWidth = 2.4; g.beginPath(); g.arc(hand[0], hand[1], 6, 0, TAU); g.fill(); g.stroke();
  // bracelet
  g.strokeStyle = E.gold; g.lineWidth = 4; g.beginPath(); g.arc(hand[0] - 5, hand[1] - 1, 7.5, 0.4, 2.4); g.stroke();
  g.restore();
}

function drawEgyptFloor(g) {
  g.save();
  // foundation
  g.fillStyle = '#e0b96c'; g.fillRect(LEFT, 826, VIEW_W, 130);
  // top coloured key stripe
  const cols = [E.lapis, E.gold, E.terra, E.creamDk];
  for (let x = LEFT, i = 0; x < RIGHT; x += 26, i++) { g.fillStyle = cols[i % 4]; g.fillRect(x, 826, 26, 8); g.strokeStyle = 'rgba(29,21,14,0.6)'; g.lineWidth = 1.3; g.strokeRect(x, 826, 26, 8); }
  g.fillStyle = E.ink; g.fillRect(LEFT, 834, VIEW_W, 5);
  g.fillStyle = E.gold; g.fillRect(LEFT, 839, VIEW_W, 3.4);
  // top surface (ground line at 842)
  g.fillStyle = '#e4c27a'; g.fillRect(LEFT, 842.4, VIEW_W, 30);
  // highlight and shadow bands
  g.fillStyle = 'rgba(252,232,180,0.55)'; g.fillRect(LEFT, 843, VIEW_W, 2.2);
  // step rows
  const rows = [[872, 28, '#dab56b'], [900, 26, '#cfa25e'], [926, 26, '#c49753']];
  for (let r = 0; r < rows.length; r++) {
    const y = rows[r][0], h = rows[r][1], col = rows[r][2];
    g.fillStyle = 'rgba(60,35,15,0.35)'; g.fillRect(LEFT, y - 3, VIEW_W, 3.4);
    g.fillStyle = col; g.fillRect(LEFT, y, VIEW_W, h);
    g.fillStyle = 'rgba(250,225,172,0.42)'; g.fillRect(LEFT, y, VIEW_W, 2.4);
  }
  // block joints
  const rng = seededRandom(919);
  const joints = [[842.4, 872, 92], [872, 900, 108], [900, 926, 124], [926, 952, 146]];
  for (let r = 0; r < joints.length; r++) {
    const y0 = joints[r][0], y1 = joints[r][1], step = joints[r][2];
    g.strokeStyle = 'rgba(64,38,16,0.55)'; g.lineWidth = 2;
    for (let x = LEFT + (r % 2) * step * 0.55; x < RIGHT; x += step) { const xx = x + (rng() - 0.5) * 7; g.beginPath(); g.moveTo(xx, y0 + 1); g.lineTo(xx + (rng() - 0.5) * 4, y1 - 1); g.stroke(); }
    // chips & wear
    for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? 'rgba(250,228,180,0.22)' : 'rgba(84,50,22,0.2)'; g.beginPath(); g.ellipse(LEFT + rng() * VIEW_W, y0 + 3 + rng() * (y1 - y0 - 5), 1 + rng() * 4, 0.8 + rng() * 1.8, 0, 0, TAU); g.fill(); }
  }
  // main horizontal ground line
  g.strokeStyle = E.ink; g.lineWidth = 2.6; g.beginPath(); g.moveTo(LEFT, 842); g.lineTo(RIGHT, 842); g.stroke();
  g.strokeStyle = 'rgba(29,21,14,0.55)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(LEFT, 872); g.lineTo(RIGHT, 872); g.moveTo(LEFT, 900); g.lineTo(RIGHT, 900); g.moveTo(LEFT, 926); g.lineTo(RIGHT, 926); g.stroke();
  g.fillStyle = 'rgba(80,48,21,0.3)'; g.fillRect(LEFT, 945, VIEW_W, 7);
  g.restore();
}

function buildEgyptFar(g) {
  g.save(); g.translate(-FAR_L, 0);
  // 1) 石灰 / 莎草纸墙底（远景宽幅缓存，慢速视差）
  const bg = g.createLinearGradient(0, 0, 40, 1000);
  bg.addColorStop(0, '#e4c383'); bg.addColorStop(0.45, '#dab56d'); bg.addColorStop(1, '#cda25b');
  g.fillStyle = bg; g.fillRect(FAR_L, 0, FAR_W, 1000);
  // mottled lime-plaster patches
  const nw = 300, nh = 169, sm = kit.makeCanvas(nw, nh), sc = sm.getContext('2d'), id = sc.createImageData(nw, nh);
  const A = [235, 207, 150], B = [202, 165, 104], Cc = [245, 222, 172], D = [213, 170, 120];
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
    const u = i / nw, v = j / nh;
    const n = kit.fbm2D(u * 5.8, v * 4.8, 47, 4), n2 = kit.fbm2D(u * 21 + 3, v * 17 + 5, 53, 3);
    const t = clamp((n - 0.34) * 2.2, 0, 1), s = clamp((n2 - 0.56) * 3.4, 0, 1), d = clamp((0.42 - n) * 3.0, 0, 1);
    let r = lerp(B[0], A[0], t), gg = lerp(B[1], A[1], t), b = lerp(B[2], A[2], t);
    r = lerp(r, Cc[0], s * 0.6); gg = lerp(gg, Cc[1], s * 0.6); b = lerp(b, Cc[2], s * 0.6);
    r = lerp(r, D[0], d * 0.5); gg = lerp(gg, D[1], d * 0.5); b = lerp(b, D[2], d * 0.5);
    const k = (j * nw + i) * 4; id.data[k] = r; id.data[k + 1] = gg; id.data[k + 2] = b; id.data[k + 3] = 255;
  }
  sc.putImageData(id, 0, 0);
  g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.globalAlpha = 0.72; g.drawImage(sm, FAR_L, 0, FAR_W, 1000); g.restore();
  // 2) 纸纤维、横向莎草条与浅色水渍
  const rng = seededRandom(454);
  for (let i = 0; i < 34; i++) { const y = 48 + i * 28 + (rng() - 0.5) * 10; g.strokeStyle = i % 3 === 0 ? 'rgba(250,230,186,0.20)' : 'rgba(120,84,42,0.10)'; g.lineWidth = 1 + rng() * 1.3; g.beginPath(); g.moveTo(FAR_L, y); for (let x = FAR_L; x <= FAR_R; x += 120) g.lineTo(x, y + (rng() - 0.5) * 5); g.stroke(); }
  g.save(); g.lineCap = 'round';
  for (let i = 0; i < 2320; i++) {
    const fx = FAR_L + rng() * FAR_W, fy = 46 + rng() * 900, len = 6 + rng() * 32, ang = (rng() - 0.5) * 0.35 + (rng() < 0.2 ? Math.PI / 2 : 0);
    g.strokeStyle = rng() < 0.5 ? 'rgba(104,70,34,' + (0.04 + rng() * 0.08) + ')' : 'rgba(252,235,196,' + (0.06 + rng() * 0.1) + ')';
    g.lineWidth = 0.5 + rng() * 1.1; g.beginPath(); g.moveTo(fx, fy); g.quadraticCurveTo(fx + Math.cos(ang) * len * 0.5, fy + Math.sin(ang) * len * 0.5 + (rng() - 0.5) * 4, fx + Math.cos(ang) * len, fy + Math.sin(ang) * len); g.stroke();
  }
  g.restore();
  // stains
  for (let i = 0; i < 25; i++) {
    const x = FAR_L + rng() * FAR_W, y = 60 + rng() * 760, rx = 60 + rng() * 150, ry = 26 + rng() * 70;
    g.save(); g.translate(x, y); g.scale(rx, ry);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    gr.addColorStop(0, i % 3 === 0 ? 'rgba(250,230,184,0.22)' : 'rgba(125,84,38,0.14)'); gr.addColorStop(0.7, i % 3 === 0 ? 'rgba(250,230,184,0.1)' : 'rgba(125,84,38,0.06)'); gr.addColorStop(1, 'rgba(125,84,38,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore();
  }
  // fine grain tile
  const tile = kit.getCached('s02_egypt_grain_tile', 256, 256, (tg) => {
    const im = tg.createImageData(256, 256);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const n = kit.fbm2D(i * 0.06, j * 0.06, 321, 3), fine = kit.hash01(i, j, 9, 22);
      const v = clamp(128 + (n - 0.5) * 90 + (fine - 0.5) * 90, 0, 255);
      const k = (j * 256 + i) * 4; im.data[k] = v; im.data[k + 1] = v * 0.95; im.data[k + 2] = v * 0.84; im.data[k + 3] = 255;
    }
    tg.putImageData(im, 0, 0);
  });
  g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.42; g.fillStyle = g.createPattern(tile, 'repeat'); g.fillRect(FAR_L, 0, FAR_W, 1000); g.restore();
  // 3) 红色打格底稿（墙面底稿，随远景层）
  drawRedDrafts(g);

  // 4) stars in the sky strip
  for (let i = 0; i < 40; i++) {
    const r2 = seededRandom(800 + i);
    const x = FAR_L + r2() * FAR_W, y = 44 + r2() * 136;
    if (x > 10 && x < 510) continue; if (y > 42 && y < 172 && x > 720 && x < 1040) continue;
    star4(g, x, y, 3.2 + r2() * 2.4, i % 2 ? 'rgba(30,77,143,0.55)' : 'rgba(169,116,42,0.6)', r2() * 2);
  }
  // 5) 远景：神庙柱廊、额枋与金色翼日轮（含两侧出血区的延续柱列）
  drawArchitrave(g);
  drawTempleColumn(g, -944, 244, 822, 22, 0.86, false);
  drawTempleColumn(g, -778, 244, 822, 20, 0.84, false);
  drawTempleColumn(g, -612, 244, 822, 22, 0.9, false);
  drawTempleColumn(g, -456, 244, 822, 21, 0.88, false);
  drawTempleColumn(g, -300, 244, 822, 22, 0.9, false);
  drawTempleColumn(g, -150, 244, 822, 22, 0.9, false);
  drawTempleColumn(g, 70, 244, 822, 20, 0.9, false);
  drawTempleColumn(g, 508, 244, 822, 17, 0.34, true);
  drawTempleColumn(g, 1002, 244, 822, 20, 0.86, false);
  drawTempleColumn(g, 1290, 244, 822, 22, 0.9, false);
  drawTempleColumn(g, 1452, 244, 822, 20, 0.86, false);
  drawTempleColumn(g, 1622, 244, 822, 22, 0.9, false);
  drawTempleColumn(g, 1784, 244, 822, 21, 0.88, false);
  drawTempleColumn(g, 1952, 244, 822, 22, 0.86, false);
  drawTempleColumn(g, 2092, 244, 822, 20, 0.82, false);
  drawWingedSun(g, 770, 158);
  g.save(); g.translate(-640, 158); g.scale(0.82, 0.82); drawWingedSun(g, 0, 0); g.restore();
  g.save(); g.translate(1880, 158); g.scale(0.82, 0.82); drawWingedSun(g, 0, 0); g.restore();

  // 6) 旧墙裂纹
  g.save();
  for (const c of [[-350, 60, 0.6, 130], [1180, 60, 0.9, 170], [300, 300, 1.6, 120], [-60, 480, 1.9, 150], [860, 100, 2.2, 90], [1350, 400, 1.4, 130], [-860, 110, 0.8, 150], [1580, 80, 1.1, 160], [1900, 300, 0.6, 140], [-620, 420, 1.4, 120]]) {
    g.strokeStyle = 'rgba(96,62,28,0.26)'; g.lineWidth = 1.7; g.lineCap = 'round'; g.beginPath(); let xx = c[0], yy = c[1], aa = c[2]; g.moveTo(xx, yy);
    for (let i = 0; i < 9; i++) { aa += Math.sin(i * 2.3 + c[3]) * 0.5; xx += Math.cos(aa) * c[3] / 9; yy += Math.sin(aa) * c[3] / 9; g.lineTo(xx, yy); }
    g.stroke();
  }
  g.restore();
  g.restore();
}

// 中景叠层：边框彩带、王名圈、象形文字柱、侍者与石阶地面保持 1.0× 世界坐标。
function buildEgyptMid(g) {
  g.save(); g.translate(OX, 0);
  // 顶部 / 底部莲花彩带
  drawLotusBand(g, 0);
  g.save(); g.translate(0, 1000); g.scale(1, -1); drawLotusBand(g, 0); g.restore();
  drawRoyalCartouche(g, 1110, 62, 128, 226);
  // 竖排象形文字柱
  const HIER = [
    [-372, 112, 13, 11], [-320, 142, 12, 12], [-268, 112, 13, 13],
    [22, 252, 11, 14],
    [920, 336, 9, 15], [1082, 336, 9, 16], [1200, 336, 9, 17],
    [1322, 96, 14, 18],
  ];
  for (const c of HIER) drawHieroglyphColumn(g, c[0], c[1], c[2], c[3], 40);
  // 侧身侍者
  drawAttendant(g, -150, 818, 1.02, 1, 'fan', true, 21);
  drawAttendant(g, -62, 818, 0.84, 1, 'tray', false, 22);
  drawAttendant(g, 150, 820, 1.04, 1, 'fan', false, 23);
  drawAttendant(g, 1004, 820, 1.0, -1, 'tray', true, 24);
  drawAttendant(g, 1140, 820, 0.9, -1, 'jar', false, 25);
  drawAttendant(g, 1270, 820, 1.02, -1, 'staff', true, 26);
  // 地面：平直赭黄石阶
  drawEgyptFloor(g);
  // 石膏剥落露砖（保留在原位置，1.0×）
  g.save();
  for (const patch of [[1356, 94, 62, 42, 1], [LEFT + 24, 902, 52, 38, 2]]) {
    const px = patch[0], py = patch[1], rx = patch[2], ry = patch[3], sd = patch[4];
    const pts = kit.blobPoints(px, py, rx, ry, 5000 + sd * 31, { points: 16, wobble: 0.22 });
    g.save();
    g.beginPath(); traceSmooth(g, pts, true, 0.5);
    g.fillStyle = 'rgba(124,88,52,0.92)'; g.fill();
    g.clip();
    g.fillStyle = 'rgba(172,127,80,0.72)';
    for (let r = 0; r < 6; r++) for (let c = -4; c <= 4; c++) {
      const bx = px + c * 30 + (r % 2 ? 15 : 0) + sd * 3, by = py - ry - 6 + r * 19;
      g.fillRect(bx + 1.5, by + 1.5, 27, 16);
    }
    g.fillStyle = 'rgba(82,53,28,0.58)';
    for (let r = 0; r < 7; r++) g.fillRect(px - rx, py - ry - 6 + r * 19 - 1, rx * 2, 2.4);
    g.fillStyle = 'rgba(70,44,24,0.22)'; g.fillRect(px - rx, py - ry, rx * 2, ry * 2);
    g.restore();
    g.save(); g.beginPath(); traceSmooth(g, pts, true, 0.5); g.strokeStyle = 'rgba(248,228,180,0.55)'; g.lineWidth = 3.4; g.stroke(); g.restore();
    g.save(); g.beginPath(); traceSmooth(g, pts, true, 0.5); g.strokeStyle = 'rgba(74,46,24,0.5)'; g.lineWidth = 1.8; g.lineJoin = 'round'; g.stroke(); g.restore();
  }
  g.restore();
  g.restore();
}

// 屏幕空间暗角，不随任何图层漂移。
function buildEgyptVignette(g) {
  g.save(); g.translate(OX, 0);
  const vg = g.createRadialGradient(VIEW_W * 0.5, 470, 430, VIEW_W * 0.5, 500, 1080);
  vg.addColorStop(0, 'rgba(70,38,10,0)'); vg.addColorStop(0.75, 'rgba(70,38,10,0.07)'); vg.addColorStop(1, 'rgba(55,28,8,0.28)');
  g.fillStyle = vg; g.fillRect(LEFT, 0, VIEW_W, 1000);
  g.restore();
}

// royal cartouche — the royal name is, with a perfectly straight face, “鹈鹕测试”
function cartouchePath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y);
  g.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  g.lineTo(x + w, y + h - r);
  g.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  g.lineTo(x + r, y + h);
  g.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  g.lineTo(x, y + r);
  g.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  g.closePath();
}
function drawRoyalCartouche(g, cx, top, w, h) {
  const x = cx - w / 2, y = top, r = w / 2;
  g.save();
  g.fillStyle = 'rgba(70,40,15,0.25)'; cartouchePath(g, x + 5, y + 6, w, h, r); g.fill();
  cartouchePath(g, x, y, w, h, r); g.fillStyle = 'rgba(247,232,194,0.97)'; g.fill();
  g.strokeStyle = E.ink; g.lineWidth = 5.6; g.stroke();
  cartouchePath(g, x + 8, y + 8, w - 16, h - 16, r - 8); g.strokeStyle = E.gold; g.lineWidth = 4; g.stroke();
  cartouchePath(g, x + 14, y + 14, w - 28, h - 28, r - 14); g.strokeStyle = E.lapis; g.lineWidth = 2.2; g.stroke();
  // flat name-ring baseline bar
  g.strokeStyle = E.ink; g.lineWidth = 5.6; g.beginPath(); g.moveTo(x - 11, y + h + 4); g.lineTo(x + w + 11, y + h + 4); g.stroke();
  g.strokeStyle = E.terra; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x - 11, y + h + 10); g.lineTo(x + w + 11, y + h + 10); g.stroke();
  g.fillStyle = E.gold; g.strokeStyle = E.ink; g.lineWidth = 2.4; g.beginPath(); g.arc(cx, y + 3, 10.5, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = E.terra; g.beginPath(); g.arc(cx, y + 3, 4.2, 0, TAU); g.fill();
  // the royal name, four glyph-like square Chinese characters stacked vertically
  const chars = ['鹈', '鹕', '测', '试'];
  const step = (h - 50) / 4;
  for (let i = 0; i < 4; i++) {
    const cy = y + 36 + i * step + step / 2;
    drawText(g, chars[i], cx, cy + 1, { size: 44, family: 'kai', weight: 'bold', color: '#1b140d', align: 'center', baseline: 'middle' });
    g.fillStyle = i % 2 ? E.lapis : E.terra;
    g.beginPath(); g.arc(cx - 44, cy, 3.4, 0, TAU); g.fill();
    g.fillStyle = i % 2 ? E.terra : E.lapis;
    g.beginPath(); g.arc(cx + 44, cy, 3.4, 0, TAU); g.fill();
    if (i < 3) { g.strokeStyle = 'rgba(29,21,14,0.35)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx - 26, cy + step / 2); g.lineTo(cx + 26, cy + step / 2); g.stroke(); }
  }
  drawText(g, '王名圈 · 王名', cx, y + h + 36, { size: 16.5, family: 'serif', weight: 'bold', color: '#4b2717', align: 'center', letterSpacing: 1.6 });
  g.restore();
}

function drawHieroglyphColumn(g, cx, top, count, seed, width) {
  const colW = width || 40, x0 = cx - colW / 2, cellH = 48, rng = seededRandom(seed);
  g.save();
  g.fillStyle = 'rgba(246,228,188,0.36)'; g.fillRect(x0, top, colW, count * cellH);
  g.strokeStyle = 'rgba(29,21,14,0.62)'; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(x0, top); g.lineTo(x0, top + count * cellH); g.moveTo(x0 + colW, top); g.lineTo(x0 + colW, top + count * cellH); g.stroke();
  g.strokeStyle = 'rgba(29,21,14,0.34)'; g.lineWidth = 1.1;
  for (let i = 1; i < count; i++) { g.beginPath(); g.moveTo(x0 + 2, top + i * cellH); g.lineTo(x0 + colW - 2, top + i * cellH); g.stroke(); }
  const firsts = ['sun', 'eye', 'ankh', 'bird'];
  for (let i = 0; i < count; i++) {
    let type;
    if (i === 0) type = firsts[Math.floor(rng() * 4)];
    else if (i === count - 1) type = 'water';
    else type = GLYPH_TYPES[Math.floor(rng() * GLYPH_TYPES.length)];
    const col = GLYPH_COLS[Math.floor(rng() * GLYPH_COLS.length)];
    drawGlyph(g, type, cx, top + i * cellH + cellH / 2, 0.96, col);
  }
  g.restore();
}

// --- the column / draft code above is hoisted function declarations; buildEgyptFar / buildEgyptMid reference functions declared later, which is fine in JS.

// ---------------------------------------------------------------- freezed time mapping
function egyptEffTime(t, local) {
  if (local <= L_FREEZE) return t;
  if (local <= L_HOLD_END) return FREEZE_T;
  if (local >= L_RESTORED) return t;
  const v = (local - L_HOLD_END) / (L_RESTORED - L_HOLD_END); // 0..1
  const delta = L_RESTORED - L_FREEZE; // 2.4
  // cubic Hermite: p(0)=0, p'(0)=0, p(1)=delta, p'(1)=1 (per local second)
  const D = L_RESTORED - L_HOLD_END;
  const A = D - 2 * delta, B = 3 * delta - D;
  return START + L_FREEZE + A * v * v * v + B * v * v;
}
function freezeAmount(local) {
  return smoothstep(L_FREEZE, L_FREEZE + 0.12, local) * (1 - smoothstep(L_HOLD_END - 0.15, L_HOLD_END + 0.28, local));
}

// ---------------------------------------------------------------- Egyptian pelican & geometric bike
function egyptTube(ctx, a, b, w, fill) {
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = E.ink; ctx.lineWidth = w + 5.4; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = fill; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.restore();
}
function egyptPolyTube(ctx, pts, w, fill) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); traceSmooth(ctx, pts, false, 0.5); ctx.strokeStyle = E.ink; ctx.lineWidth = w + 5.4; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, pts, false, 0.5); ctx.strokeStyle = fill; ctx.lineWidth = w; ctx.stroke();
  ctx.restore();
}
function egyptPedal(ctx, p, far) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(-0.04);
  ctx.fillStyle = E.ink; ctx.beginPath(); roundRect(ctx, -20, -7, 40, 14, 4); ctx.fill();
  ctx.fillStyle = far ? E.goldDk : E.gold; ctx.beginPath(); roundRect(ctx, -17, -4.4, 34, 8.8, 3); ctx.fill();
  ctx.strokeStyle = E.ink; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-10, -3.5); ctx.lineTo(-10, 3.5); ctx.moveTo(-3, -3.5); ctx.lineTo(-3, 3.5); ctx.moveTo(4, -3.5); ctx.lineTo(4, 3.5); g: { } ctx.stroke();
  ctx.restore();
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

function egyptWheel(ctx, pose, which, seed) {
  const w = pose.wheels[which], hub = w.hub, R = w.r;
  ctx.save();
  // leather tyre + coloured inner rim
  ctx.beginPath(); ctx.arc(hub.x, hub.y, R - 5.5, 0, TAU); ctx.strokeStyle = E.ink; ctx.lineWidth = 11.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(hub.x, hub.y, R - 11.5, 0, TAU); ctx.strokeStyle = E.terra; ctx.lineWidth = 3.2; ctx.stroke();
  // gold rim with ink edges
  ctx.beginPath(); ctx.arc(hub.x, hub.y, w.rimR - 1, 0, TAU); ctx.strokeStyle = E.ink; ctx.lineWidth = 9.6; ctx.stroke();
  ctx.beginPath(); ctx.arc(hub.x, hub.y, w.rimR - 1, 0, TAU); ctx.strokeStyle = E.goldLt; ctx.lineWidth = 5.4; ctx.stroke();
  // alternating inlaid rim blocks, rotating with the wheel
  for (let i = 0; i < 12; i++) {
    const a0 = w.angle + i * TAU / 12 + 0.07;
    ctx.beginPath(); ctx.arc(hub.x, hub.y, w.rimR + 2.4, a0, a0 + TAU / 12 - 0.14);
    ctx.strokeStyle = i % 2 ? E.lapis : E.terra; ctx.lineWidth = 3.4; ctx.lineCap = 'butt'; ctx.stroke();
  }
  // spokes
  const segs = spokeSegments(pose, which, 12);
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    ctx.strokeStyle = i % 2 ? E.goldDk : E.ink; ctx.lineWidth = i % 2 ? 2.3 : 2.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
  }
  // hub rosette
  ctx.save(); ctx.translate(hub.x, hub.y); ctx.rotate(w.angle);
  ctx.fillStyle = E.ink; ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.fill();
  for (let i = 0; i < 8; i++) {
    ctx.save(); ctx.rotate(i * TAU / 8);
    ctx.fillStyle = i % 2 ? E.gold : E.lapisLt; ctx.beginPath(); ctx.ellipse(0, -8.6, 2.8, 5.4, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = E.ink; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = E.gold; ctx.beginPath(); ctx.arc(0, 0, 5.6, 0, TAU); ctx.fill();
  ctx.strokeStyle = E.ink; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(0, 0, 5.6, 0, TAU); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function egyptBike(ctx, pose) {
  const b = pose.bike;
  // far crank & pedal
  egyptTube(ctx, b.bb, b.pedalFar, 4.6, E.goldDk); egyptPedal(ctx, b.pedalFar, true);
  egyptWheel(ctx, pose, 'rear', 1); egyptWheel(ctx, pose, 'front', 2);
  // frame — flat lapis / gold tubes with black ink outlines
  for (const tube of b.tubes) {
    if (tube.kind === 'crankNear' || tube.kind === 'crankFar') continue;
    const thin = tube.kind === 'chainstay' || tube.kind === 'seatstay' || tube.kind === 'seatpost' || tube.kind === 'stem';
    let fill = E.lapis;
    if (thin) fill = E.goldDk;
    if (tube.kind === 'headtube') fill = E.lapisLt;
    if (tube.kind === 'seattube') fill = E.lapis;
    if (tube.kind === 'toptube' || tube.kind === 'downtube') fill = E.lapis;
    egyptTube(ctx, tube.a, tube.b, thin ? Math.max(4.6, tube.w * 0.82) : tube.w * 0.96, fill);
    if (tube.kind === 'toptube' || tube.kind === 'downtube') {
      const dx = tube.b.x - tube.a.x, dy = tube.b.y - tube.a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      for (const k of [0.3, 0.68]) {
        const px = tube.a.x + dx * k, py = tube.a.y + dy * k, hw = tube.w * 0.72;
        ctx.strokeStyle = E.gold; ctx.lineWidth = 4.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(px - nx * hw, py - ny * hw); ctx.lineTo(px + nx * hw, py + ny * hw); ctx.stroke();
      }
    }
  }
  // fork (gold with ink)
  egyptPolyTube(ctx, b.forkPts, 7.2, E.gold);
  // chain — explicit link segments along both runs (no canvas dash state needed)
  ctx.save(); ctx.lineCap = 'round';
  const chainRun = (A, B, phaseShift) => {
    const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    const per = 11, onLen = 5.2;
    const start = -((((b.chain.phase + phaseShift) % per) + per) % per);
    for (let p = start; p < L; p += per) {
      const p0 = Math.max(0, p), p1 = Math.min(L, p + onLen);
      if (p1 - p0 < 0.8) continue;
      ctx.moveTo(A.x + ux * p0, A.y + uy * p0); ctx.lineTo(A.x + ux * p1, A.y + uy * p1);
    }
  };
  ctx.strokeStyle = E.ink; ctx.lineWidth = 3.6;
  ctx.beginPath(); chainRun(b.chain.topA, b.chain.topB, 0); chainRun(b.chain.bottomA, b.chain.bottomB, 0); ctx.stroke();
  ctx.strokeStyle = E.gold; ctx.lineWidth = 1.6;
  ctx.beginPath(); chainRun(b.chain.topA, b.chain.topB, 1.4); chainRun(b.chain.bottomA, b.chain.bottomB, 1.4); ctx.stroke();
  ctx.restore();
  // chainring & cog
  ctx.save(); ctx.translate(b.bb.x, b.bb.y);
  ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.strokeStyle = E.ink; ctx.lineWidth = 8; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.strokeStyle = E.gold; ctx.lineWidth = 4.4; ctx.stroke();
  ctx.save(); ctx.rotate(pose.crankAngle);
  for (let i = 0; i < 6; i++) { ctx.save(); ctx.rotate(i * TAU / 6); ctx.fillStyle = i % 2 ? E.goldLt : E.lapisLt; ctx.beginPath(); ctx.ellipse(0, -15, 4, 8.4, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = E.ink; ctx.lineWidth = 1.8; ctx.stroke(); ctx.restore(); }
  ctx.restore();
  ctx.fillStyle = E.ink; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill(); ctx.fillStyle = E.gold; ctx.beginPath(); ctx.arc(0, 0, 4.4, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.save(); ctx.translate(b.rearHub.x, b.rearHub.y); ctx.rotate(pose.wheelAngle);
  ctx.beginPath(); ctx.arc(0, 0, b.cogR + 1.5, 0, TAU); ctx.strokeStyle = E.ink; ctx.lineWidth = 6.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, b.cogR + 1.5, 0, TAU); ctx.strokeStyle = E.gold; ctx.lineWidth = 3.2; ctx.stroke();
  ctx.restore();
  // saddle (terracotta with gold trim)
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, b.saddlePath, true, 0.5); ctx.fillStyle = E.terra; ctx.fill(); ctx.strokeStyle = E.ink; ctx.lineWidth = 4.4; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = E.gold; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(b.saddlePath[1][0] + 7, b.saddlePath[1][1] + 4); ctx.quadraticCurveTo(b.saddlePath[3][0], b.saddlePath[3][1] + 2, b.saddlePath[4][0] - 4, b.saddlePath[4][1] + 1); ctx.stroke();
  ctx.restore();
  // handlebar
  egyptPolyTube(ctx, b.handlebarPts, 6.6, E.gold);
  egyptTube(ctx, { x: b.handlebarPts[0][0], y: b.handlebarPts[0][1] }, b.gripNear, 7.8, E.terra);
  egyptTube(ctx, { x: b.handlebarPts[4][0], y: b.handlebarPts[4][1] }, b.gripFar, 6.6, E.terraDk);
  // bell (gold disk)
  ctx.fillStyle = E.ink; ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 8.2, 0, TAU); ctx.fill();
  ctx.fillStyle = E.goldLt; ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 5.6, 0, TAU); ctx.fill();
  ctx.fillStyle = E.ink; ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 1.8, 0, TAU); ctx.fill();
}

function egyptLeg(ctx, leg, near) {
  const col = near ? E.terra : E.terraDk;
  taperedRibbon(ctx, [leg.hip, leg.knee, leg.foot], [23, 17, 11], col, E.ink, 3.6);
  // anklet
  const ux = leg.foot.x - leg.knee.x, uy = leg.foot.y - leg.knee.y, l = Math.hypot(ux, uy) || 1, nx = -uy / l, ny = ux / l;
  const ax = leg.knee.x + ux * 0.72, ay = leg.knee.y + uy * 0.72;
  ctx.strokeStyle = E.ink; ctx.lineWidth = 7.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(ax - nx * 7, ay - ny * 7); ctx.lineTo(ax + nx * 7, ay + ny * 7); ctx.stroke();
  ctx.strokeStyle = E.gold; ctx.lineWidth = 4.0; ctx.beginPath(); ctx.moveTo(ax - nx * 7, ay - ny * 7); ctx.lineTo(ax + nx * 7, ay + ny * 7); ctx.stroke();
  // knee
  ctx.fillStyle = E.ink; ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 10.6, 0, TAU); ctx.fill();
  ctx.fillStyle = near ? E.gold : E.goldDk; ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 6.6, 0, TAU); ctx.fill();
  ctx.fillStyle = E.ink; ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 2.2, 0, TAU); ctx.fill();
  // webbed foot
  ctx.beginPath(); traceSmooth(ctx, leg.web, true, 0.25);
  ctx.fillStyle = near ? E.terra : E.terraDk; ctx.fill(); ctx.strokeStyle = E.ink; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = E.ink; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(leg.foot.x - 2, leg.foot.y - 3); ctx.lineTo(leg.foot.x + 24, leg.foot.y + 0.5); ctx.moveTo(leg.foot.x - 1, leg.foot.y + 0.6); ctx.lineTo(leg.foot.x + 28, leg.foot.y + 3.5); ctx.stroke();
  ctx.strokeStyle = E.gold; ctx.lineWidth = 2.0; ctx.beginPath(); ctx.moveTo(leg.foot.x + 4, leg.foot.y - 5.6); ctx.lineTo(leg.foot.x + 20, leg.foot.y - 2.8); ctx.stroke();
}

function egyptTail(ctx, pose) {
  const tp = tailPath(pose);
  ctx.save(); ctx.fillStyle = E.gold; ctx.fill(tp);
  ctx.save(); ctx.clip(tp);
  // layered feather stripes
  ctx.fillStyle = E.terra; ctx.beginPath(); ctx.ellipse(285, 444, 36, 24, -0.1, 0, TAU); ctx.fill();
  ctx.fillStyle = E.lapis; ctx.beginPath(); ctx.ellipse(262, 460, 20, 15, 0.2, 0, TAU); ctx.fill();
  ctx.strokeStyle = E.ink; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(344 - i * 4, 412 + i * 9); ctx.quadraticCurveTo(306 - i * 3, 408 + i * 11, 258 - i * 3, 410 + i * 14); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = E.ink; ctx.lineWidth = 4.8; ctx.lineJoin = 'round'; ctx.stroke(tp);
  ctx.restore();
}

function egyptBody(ctx, pose) {
  const bp = bodyPath(pose), c = pose.body.center;
  ctx.save();
  ctx.fillStyle = '#f5e9c8'; ctx.fill(bp);
  ctx.save(); ctx.clip(bp);
  // flat upper shade
  ctx.fillStyle = 'rgba(216,183,124,0.5)'; ctx.beginPath(); ctx.ellipse(c.x + 24, c.y + 62, 122, 38, -0.14, 0, TAU); ctx.fill();
  // decorative layered wing panel on the flank
  ctx.save(); ctx.translate(c.x + 6, c.y + 7); ctx.rotate(-0.16);
  ctx.beginPath(); ctx.ellipse(0, 0, 86, 45, 0, 0, TAU); ctx.clip();
  ctx.fillStyle = E.lapis; ctx.fillRect(-110, -70, 220, 140);
  const rowCols = [E.lapisLt, E.gold, E.terra, '#f2e2b8'];
  for (let row = 0; row < 4; row++) {
    const fy = -44 + row * 23;
    for (let i = -5; i <= 5; i++) {
      const fx = i * 17 + (row % 2 ? 8.5 : 0);
      ctx.beginPath(); ctx.arc(fx, fy, 12.2, 0, TAU);
      ctx.fillStyle = rowCols[row]; ctx.fill(); ctx.strokeStyle = E.ink; ctx.lineWidth = 2.2; ctx.stroke();
    }
  }
  ctx.restore();
  ctx.save(); ctx.translate(c.x + 6, c.y + 7); ctx.rotate(-0.16); ctx.beginPath(); ctx.ellipse(0, 0, 86, 45, 0, 0, TAU); ctx.strokeStyle = E.ink; ctx.lineWidth = 4.4; ctx.stroke(); ctx.restore();
  // small feather commas near the belly
  ctx.strokeStyle = 'rgba(29,21,14,0.45)'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(c.x + 74 + i * 5, c.y + 42 + i * 10, 16, 0.4, 1.5); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = E.ink; ctx.lineWidth = 5.2; ctx.lineJoin = 'round'; ctx.stroke(bp);
  ctx.restore();
}

function egyptWing(ctx, pose, side, amt) {
  const w = pose.wings[side], p = wingPath(pose, side);
  if (side === 'far') {
    ctx.save(); ctx.fillStyle = '#d9c393'; ctx.fill(p);
    ctx.strokeStyle = E.ink; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.stroke(p);
    ctx.strokeStyle = 'rgba(29,21,14,0.4)'; ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(lerp(w.shoulder.x, w.grip.x, 0.2 + i * 0.2), lerp(w.shoulder.y, w.grip.y, 0.2 + i * 0.2)); ctx.lineTo(lerp(w.shoulder.x, w.grip.x, 0.3 + i * 0.2), lerp(w.shoulder.y, w.grip.y, 0.3 + i * 0.2) + 16); ctx.stroke(); }
    ctx.restore(); return;
  }
  // five painted primaries (lapis / gold / terracotta)
  const fcols = [E.lapis, E.gold, E.terra, E.lapisLt, E.goldLt];
  for (let i = 0; i < w.feathers.length; i++) {
    const f = w.feathers[i], fp = featherPath(f);
    ctx.save(); ctx.fillStyle = fcols[i % fcols.length]; ctx.fill(fp);
    ctx.save(); ctx.clip(fp);
    ctx.strokeStyle = 'rgba(29,21,14,0.35)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    for (let k = 0.3; k <= 0.75; k += 0.22) { const px = lerp(f.root[0], f.tip[0], k), py = lerp(f.root[1], f.tip[1], k); ctx.beginPath(); ctx.moveTo(px - 6, py - 8); ctx.lineTo(px + 6, py + 8); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = E.ink; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.stroke(fp);
    ctx.strokeStyle = 'rgba(248,240,220,0.6)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(f.root[0], f.root[1]); ctx.quadraticCurveTo(f.ctrlTop[0], f.ctrlTop[1], f.tip[0], f.tip[1]); ctx.stroke();
    ctx.restore();
  }
  // wing arm (cream) with banded coverts
  ctx.save(); ctx.fillStyle = '#f2e4c0'; ctx.fill(p);
  ctx.save(); ctx.clip(p);
  for (let i = 0; i < 3; i++) {
    const k = 0.2 + i * 0.24;
    ctx.strokeStyle = i % 2 ? E.lapis : E.gold; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(lerp(w.shoulder.x, w.elbow.x, k) - 16, lerp(w.shoulder.y, w.elbow.y, k) + 4); ctx.quadraticCurveTo(lerp(w.elbow.x, w.wrist.x, k) - 4, lerp(w.elbow.y, w.wrist.y, k) + 8, lerp(w.elbow.x, w.wrist.x, k) + 6, lerp(w.elbow.y, w.wrist.y, k) - 2); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = E.ink; ctx.lineWidth = 4.8; ctx.lineJoin = 'round'; ctx.stroke(p);
  ctx.restore();
}

function egyptHead(ctx, pose, amt) {
  const h = pose.head, hp = headPath(pose);
  ctx.save(); ctx.fillStyle = '#f5e9c8'; ctx.fill(hp);
  ctx.save(); ctx.clip(hp);
  ctx.fillStyle = 'rgba(216,183,124,0.45)'; ctx.beginPath(); ctx.ellipse(pose.neck.base.x - 6, pose.neck.base.y + 4, 34, 72, 0.65, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(29,21,14,0.32)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) { const p = pose.neck.points[i + 1]; ctx.beginPath(); ctx.arc(p.x - 6, p.y + 2, 12, Math.PI * 0.55, Math.PI * 1.4); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = E.ink; ctx.lineWidth = 5.2; ctx.lineJoin = 'round'; ctx.stroke(hp);
  ctx.restore();

  // necklace collar at the base of the neck
  const nb = pose.neck.base;
  const cols = [E.lapis, E.gold, E.terra, E.lapisLt];
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.ellipse(nb.x - 4, nb.y + 6, 42 - i * 7, 21 - i * 3.6, 0.12, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.strokeStyle = cols[i]; ctx.lineWidth = 5.6; ctx.stroke();
    ctx.strokeStyle = 'rgba(29,21,14,0.6)'; ctx.lineWidth = 1.3; ctx.stroke();
  }

  // pouch — warm terracotta with gilded scalloped stripes
  const pp = pouchPath(pose);
  ctx.save(); ctx.fillStyle = E.terra; ctx.fill(pp);
  ctx.save(); ctx.clip(pp);
  ctx.fillStyle = 'rgba(111,45,24,0.55)'; ctx.beginPath(); ctx.ellipse(h.center.x + 142, h.center.y + 88, 84, 26, 0.26, 0, TAU); ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = i === 1 ? E.gold : 'rgba(248,230,190,0.7)'; ctx.lineWidth = 3.0; ctx.beginPath();
    ctx.moveTo(h.center.x + 20 + i * 10, h.center.y + 26 + i * 13);
    ctx.bezierCurveTo(h.center.x + 66 + i * 8, h.center.y + 44 + i * 14, h.center.x + 130 + i * 10, h.center.y + 48 + i * 12, h.center.x + 200, h.center.y + 46 + i * 10);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(29,21,14,0.35)'; ctx.lineWidth = 1.8;
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(h.center.x + 44 + i * 26, h.center.y + 32 + i * 5); ctx.lineTo(h.center.x + 34 + i * 27, h.center.y + 86 + i * 4); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = E.ink; ctx.lineWidth = 4.8; ctx.lineJoin = 'round'; ctx.stroke(pp);
  ctx.restore();

  // bills — flat gold / terracotta
  const ub = upperBillPath(pose), lb = lowerBillPath(pose);
  ctx.save(); ctx.fillStyle = E.gold; ctx.fill(ub);
  ctx.save(); ctx.clip(ub); ctx.fillStyle = E.goldLt; ctx.beginPath(); ctx.ellipse(h.billBase.x + 36, h.billBase.y - 4, 40, 8, 0.24, 0, TAU); ctx.fill(); ctx.fillStyle = E.terra; ctx.beginPath(); ctx.ellipse(h.billTip.x - 14, h.billTip.y - 2, 38, 12, 0.2, 0, TAU); ctx.fill(); ctx.restore();
  ctx.strokeStyle = E.ink; ctx.lineWidth = 4.6; ctx.lineJoin = 'round'; ctx.stroke(ub);
  ctx.strokeStyle = 'rgba(29,21,14,0.55)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(h.billBase.x + 6, h.billBase.y - 6); ctx.quadraticCurveTo(h.billBase.x + 96, h.billBase.y - 3, h.billTip.x - 16, h.billTip.y - 6); ctx.stroke();
  ctx.strokeStyle = 'rgba(29,21,14,0.72)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(h.billBase.x + 32, h.billBase.y - 10, 4.4, 0.2, 4.6); ctx.stroke();
  ctx.restore();
  ctx.save(); ctx.fillStyle = E.terraDk; ctx.fill(lb); ctx.strokeStyle = E.ink; ctx.lineWidth = 4.2; ctx.lineJoin = 'round'; ctx.stroke(lb); ctx.restore();

  // gilded feathers & sun disk on the crown
  const cr = h.crown;
  ctx.save();
  ctx.fillStyle = E.goldDk; ctx.beginPath(); ctx.arc(cr.x + 12, cr.y - 27, 11, 0, TAU); ctx.fill(); ctx.strokeStyle = E.ink; ctx.lineWidth = 2.8; ctx.stroke();
  ctx.fillStyle = E.goldLt; ctx.beginPath(); ctx.arc(cr.x + 12, cr.y - 27, 6.4, 0, TAU); ctx.fill();
  const cf = [[-18, -6, -3, E.lapisLt], [-9, -24, 3, E.gold], [0, -3, -12, E.terra]];
  for (let i = 0; i < 3; i++) {
    const f = cf[i], bx = cr.x - 2 + f[0] * 0.35, by = cr.y + 2;
    ctx.beginPath(); ctx.moveTo(bx - 5, by); ctx.quadraticCurveTo(bx + f[0] - 12, by + f[1] * 0.5, bx + f[0] * 1.15, by + f[1] * 1.5); ctx.quadraticCurveTo(bx + f[0] * 0.5 + 9, by + f[1] * 0.65, bx + 5, by); ctx.closePath();
    ctx.fillStyle = f[3]; ctx.fill(); ctx.strokeStyle = E.ink; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.strokeStyle = 'rgba(29,21,14,0.45)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + f[0] * 1.03, by + f[1] * 1.34); ctx.stroke();
  }
  // circlet
  ctx.strokeStyle = E.ink; ctx.lineWidth = 6.4; ctx.beginPath(); ctx.moveTo(cr.x - 28, cr.y + 2); ctx.quadraticCurveTo(cr.x - 4, cr.y - 9, cr.x + 24, cr.y + 5); ctx.stroke();
  ctx.strokeStyle = E.gold; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(cr.x - 28, cr.y + 2); ctx.quadraticCurveTo(cr.x - 4, cr.y - 9, cr.x + 24, cr.y + 5); ctx.stroke();
  ctx.restore();

  // the frontal eye: enlarged while frozen in the canonical pose
  ctx.save();
  const es = 1 + 0.30 * amt, ex = h.eye.x, ey = h.eye.y;
  // kohl line & brow
  ctx.strokeStyle = E.ink; ctx.lineWidth = 3.8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ex - 15 * es, ey - 1); ctx.lineTo(ex - 27 * es, ey - 3); ctx.quadraticCurveTo(ex - 32 * es, ey + 1, ex - 29 * es, ey + 8 * es); ctx.stroke();
  ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(ex - 15 * es, ey - 12 * es); ctx.quadraticCurveTo(ex - 1 * es, ey - 20 * es, ex + 15 * es, ey - 12 * es); ctx.stroke();
  ctx.strokeStyle = E.gold; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.moveTo(ex - 13 * es, ey + 8 * es); ctx.quadraticCurveTo(ex, ey + 13 * es, ex + 14 * es, ey + 7 * es); ctx.stroke();
  // almond sclera
  ctx.fillStyle = '#fbf4e2'; ctx.beginPath(); ctx.moveTo(ex - 15 * es, ey); ctx.quadraticCurveTo(ex, ey - 14 * es, ex + 16 * es, ey); ctx.quadraticCurveTo(ex, ey + 12 * es, ex - 15 * es, ey); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = E.ink; ctx.lineWidth = 4.0; ctx.stroke();
  // iris + pupil + glint
  ctx.fillStyle = E.lapis; ctx.beginPath(); ctx.arc(ex + 1.5 * es, ey + 0.3, 6.2 * es, 0, TAU); ctx.fill();
  ctx.fillStyle = E.ink; ctx.beginPath(); ctx.arc(ex + 1.5 * es, ey + 0.3, 3.4 * es, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ex - 0.6 * es, ey - 2.0 * es, 1.5 * es, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawEgyptActor(ctx, pose, t, amt) {
  egyptWing(ctx, pose, 'far', amt);
  egyptLeg(ctx, pose.legs.far, false);
  egyptBike(ctx, pose);
  egyptTail(ctx, pose);
  egyptBody(ctx, pose);
  egyptHead(ctx, pose, amt);
  // near crank, pedal, leg, wing
  egyptTube(ctx, pose.bike.bb, pose.bike.pedalNear, 5.4, E.gold);
  egyptPedal(ctx, pose.bike.pedalNear, false);
  egyptLeg(ctx, pose.legs.near, true);
  egyptWing(ctx, pose, 'near', amt);
}

// ---------------------------------------------------------------- freeze overlay (canon / proportion grid)
function drawEgyptFreezeOverlay(ctx, pose, amt) {
  if (amt <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = amt;
  // ruler frame around the figure
  const x0 = 200, y0 = 214, x1 = 892, y1 = 858;
  ctx.strokeStyle = 'rgba(158,46,30,0.78)'; ctx.lineWidth = 2.4; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  // grid drawn as explicit solid dash segments (never setLineDash): avoids Skia dash-effect AA jitter
  ctx.lineWidth = 1.3; ctx.strokeStyle = 'rgba(158,46,30,0.44)';
  ctx.beginPath();
  for (let x = x0 + 62; x < x1; x += 62) for (let p = 0; p < y1 - y0; p += 12) { ctx.moveTo(x, y0 + p); ctx.lineTo(x, Math.min(y1, y0 + p + 6)); }
  for (let y = y0 + 56; y < y1; y += 56) for (let p = 0; p < x1 - x0; p += 12) { ctx.moveTo(x0 + p, y); ctx.lineTo(Math.min(x1, x0 + p + 6), y); }
  ctx.stroke();
  // ruler ticks
  ctx.strokeStyle = 'rgba(158,46,30,0.78)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 16; i++) { const x = x0 + (i / 16) * (x1 - x0); ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y0 - (i % 4 ? 6 : 12)); ctx.moveTo(x, y1); ctx.lineTo(x, y1 + (i % 4 ? 6 : 12)); ctx.stroke(); }
  // eyeline & wheel baseline (explicit solid dash segments)
  ctx.strokeStyle = 'rgba(158,46,30,0.62)'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  const eyeY = pose.head.eye.y, baseY = pose.wheels.rear.hub.y + pose.wheels.rear.r;
  for (let p = 0; p < x1 - x0; p += 10) {
    ctx.moveTo(x0 + p, eyeY); ctx.lineTo(Math.min(x1, x0 + p + 3.4), eyeY);
    ctx.moveTo(x0 + p, baseY); ctx.lineTo(Math.min(x1, x0 + p + 3.4), baseY);
  }
  ctx.stroke();
  // registration squares
  for (const p of [[pose.head.eye.x, pose.head.eye.y], [pose.wheels.rear.hub.x, pose.wheels.rear.hub.y], [pose.wheels.front.hub.x, pose.wheels.front.hub.y], [pose.bike.bb.x, pose.bike.bb.y]]) {
    ctx.fillStyle = 'rgba(158,46,30,0.85)'; ctx.beginPath(); ctx.arc(p[0], p[1], 5.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#f4e7c6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p[0], p[1], 2.2, 0, TAU); ctx.stroke();
  }
  // label plaque
  ctx.globalAlpha = 1;
  const px = 806, py = 392, pw = 152, ph = 82;
  ctx.fillStyle = 'rgba(70,40,15,0.28)'; ctx.fillRect(px + 4, py + 5, pw, ph);
  ctx.fillStyle = 'rgba(247,231,190,0.97)'; ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = E.ink; ctx.lineWidth = 3.6; ctx.strokeRect(px, py, pw, ph);
  ctx.strokeStyle = E.gold; ctx.lineWidth = 2.2; ctx.strokeRect(px + 5, py + 5, pw - 10, ph - 10);
  drawText(ctx, '正面律', px + pw / 2, py + 37, { size: 29, family: 'kai', weight: 'bold', color: '#271812', align: 'center', letterSpacing: 3 });
  drawText(ctx, '标准侧身像 · 定格', px + pw / 2, py + 62, { size: 15, family: 'hei', weight: 'bold', color: '#5a2d1a', align: 'center', letterSpacing: 0.5 });
  // leader line
  ctx.strokeStyle = 'rgba(158,46,30,0.7)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(px, py + 35); ctx.lineTo(px - 26, py + 27); ctx.lineTo(pose.wings.near.elbow.x + 28, pose.wings.near.elbow.y + 20); ctx.stroke();
  ctx.fillStyle = 'rgba(158,46,30,0.85)'; ctx.beginPath(); ctx.arc(px - 26, py + 27, 3.4, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- title & overlays
function drawEgyptTitle(ctx) {
  const x = 22, y = 42, w = 478, h = 122;
  ctx.save();
  // shadow + sand plaque
  ctx.fillStyle = 'rgba(70,40,15,0.28)'; ctx.fillRect(x + 5, y + 6, w, h);
  ctx.fillStyle = 'rgba(247,233,196,0.97)'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = E.ink; ctx.lineWidth = 5; ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = E.gold; ctx.lineWidth = 3; ctx.strokeRect(x + 7, y + 7, w - 14, h - 14);
  ctx.strokeStyle = E.lapis; ctx.lineWidth = 2; ctx.strokeRect(x + 12, y + 12, w - 24, h - 24);
  // tiny corner blocks
  for (const c of [[x + 3, y + 3], [x + w - 15, y + 3], [x + 3, y + h - 15], [x + w - 15, y + h - 15]]) {
    ctx.fillStyle = E.terra; ctx.fillRect(c[0], c[1], 12, 12); ctx.strokeStyle = E.ink; ctx.lineWidth = 1.4; ctx.strokeRect(c[0], c[1], 12, 12);
  }
  // wedjat emblem
  drawGlyph(ctx, 'eye', x + 56, y + 64, 1.72, E.lapis);
  ctx.strokeStyle = 'rgba(158,46,30,0.65)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 30, y + 94); ctx.lineTo(x + 84, y + 94); ctx.stroke();
  ctx.fillStyle = E.gold; ctx.beginPath(); ctx.arc(x + 57, y + 94, 3.6, 0, TAU); ctx.fill(); ctx.strokeStyle = E.ink; ctx.lineWidth = 1.3; ctx.stroke();
  // typography
  drawText(ctx, '古埃及壁画', x + 104, y + 56, { size: 48, family: 'kai', weight: 'bold', color: '#1b140d', letterSpacing: 3 });
  drawText(ctx, 'Ancient Egyptian Mural', x + 106, y + 84, { size: 21.5, family: 'latinDisplay', weight: 'bold', color: '#5b2f1b', letterSpacing: 0.4 });
  drawText(ctx, '约前 1300 年 · 新王国', x + 106, y + 106, { size: 18.5, family: 'serif', weight: 'bold', color: '#3a2415', letterSpacing: 0.8 });
  // a small lapis diamond after the date
  ctx.fillStyle = E.lapis; ctx.save(); ctx.translate(x + w - 42, y + 96); ctx.rotate(Math.PI / 4); ctx.fillRect(-6, -6, 12, 12); ctx.restore();
  ctx.strokeStyle = E.gold; ctx.lineWidth = 2; ctx.save(); ctx.translate(x + w - 42, y + 96); ctx.rotate(Math.PI / 4); ctx.strokeRect(-7.5, -7.5, 15, 15); ctx.restore();
  ctx.restore();
}

function drawEgyptFx(ctx, pose, t, local, amt) {
  // drifting dust motes
  for (let i = 0; i < 22; i++) {
    const rng = seededRandom(7300 + i);
    const bx = LEFT + rng() * VIEW_W, by = 120 + rng() * 700;
    const x = bx + Math.sin(t * 0.5 + i * 1.3) * 14, y = by + Math.sin(t * 0.8 + i * 2.1) * 8;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(250,236,198,0.5)' : 'rgba(110,76,38,0.24)';
    ctx.beginPath(); ctx.arc(x, y, 0.9 + rng() * 1.6, 0, TAU); ctx.fill();
  }
  // freeze-start gold flash ring
  const dt = local - L_FREEZE;
  if (dt >= 0 && dt < 0.5) {
    const u = dt / 0.5;
    ctx.save(); ctx.globalAlpha = (1 - u) * 0.6;
    ctx.strokeStyle = E.goldLt; ctx.lineWidth = 5 - u * 3.4;
    ctx.beginPath(); ctx.ellipse(pose.anchor.x, 565, 250 + u * 150, 290 + u * 150, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  if (amt > 0.01) {
    ctx.save(); ctx.globalAlpha = amt;
    const tw = 0.75 + 0.25 * Math.sin(local * 7.5);
    for (const s of [[905, 300, 15, 0.3], [214, 332, 12, 1.1], [862, 618, 13, 2.2], [224, 640, 11, 0.8], [708, 216, 12, 1.8], [306, 248, 10, 2.6]]) {
      star4(ctx, s[0], s[1], s[2] * tw, E.goldLt, s[3]);
    }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- scene
export default {
  id: 's02_egypt',
  render(ctx, t, env) {
    ctx.save();
    const local = env && typeof env.local === 'number' ? env.local : t - START;
    const dx = env && Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
    const far = kit.getCached(FAR_KEY, FAR_W, 1000, buildEgyptFar);
    const mid = kit.getCached(MID_KEY, 1778, 1000, buildEgyptMid);
    const vig = kit.getCached(VIG_KEY, 1778, 1000, buildEgyptVignette);
    // 远景神庙柱廊 / 金色翼日轮：慢速视差。
    ctx.save();
    ctx.translate(-dx * (1 - PARALLAX), 0);
    ctx.drawImage(far, FAR_L, 0, FAR_W, 1000);
    ctx.restore();
    // 中景题字、侍者、彩带边框与石阶地面保持 1.0× 世界坐标。
    ctx.drawImage(mid, LEFT, 0, VIEW_W, 1000);
    ctx.save(); ctx.translate(-dx, 0); ctx.drawImage(vig, LEFT, 0, VIEW_W, 1000); ctx.restore();
    const effT = egyptEffTime(t, local);
    const pose = computePose(effT);
    const amt = freezeAmount(local);
    drawEgyptFreezeOverlay(ctx, pose, amt);
    drawEgyptActor(ctx, pose, t, amt);
    drawEgyptTitle(ctx);
    drawEgyptFx(ctx, pose, t, local, amt);
    ctx.restore();
  },
};
