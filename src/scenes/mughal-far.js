/**
 * 莫卧儿细密画远景层：金箔天际、金线流云、日轮、大理石穹顶宫殿、翠柏与远处园墙。
 * 视差 0.42×；画稿覆盖 x∈[-1400,2400]。
 */

import { TAU, clamp, seededRandom, noise1 } from '../kit/index.js';
import { MG, dot, fillShape, strokeLine, strokePath, leaf, rosette, goldCloud } from './mughal-style.js';

export const MFAR = { x0: -1400, x1: 2400, y0: 70, y1: 574, w: 3800, h: 504 };

function goldDiamond(c, x, y, r, fill = MG.goldBright) {
  c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r * 0.72, y); c.lineTo(x, y + r); c.lineTo(x - r * 0.72, y); c.closePath();
  c.fillStyle = fill; c.fill();
}

function pointyArch(c, x, w, ySpring, yApex) {
  // 尖拱轮廓（下部直边在 ySpring，上收于 yApex）
  c.moveTo(x - w / 2, ySpring);
  c.quadraticCurveTo(x - w / 2, yApex + (ySpring - yApex) * 0.28, x, yApex);
  c.quadraticCurveTo(x + w / 2, yApex + (ySpring - yApex) * 0.28, x + w / 2, ySpring);
}

/** 一座大理石宫殿/亭阁：洋葱穹顶、中央伊万拱门、侧翼拱廊、宣礼塔与金饰。 */
export function drawPalace(c, cx, baseY, w, h, variant = 0) {
  const ink = 'rgba(128,96,56,0.9)';
  const marble = '#f8f1e0'; const marbleL = '#fffaf0'; const shade = '#ddcfb2'; const shade2 = '#c9b893';
  c.save();
  // 基座平台
  c.fillStyle = marble; c.fillRect(cx - w * 0.52, baseY - 14, w * 1.04, 14);
  c.fillStyle = shade; c.fillRect(cx - w * 0.52, baseY - 4, w * 1.04, 4);
  c.fillStyle = MG.gold; c.fillRect(cx - w * 0.52, baseY - 15.5, w * 1.04, 2);
  c.strokeStyle = ink; c.lineWidth = 1.4; c.strokeRect(cx - w * 0.52, baseY - 14, w * 1.04, 14);

  const blockTop = baseY - h * 0.34;
  const wingTop = baseY - h * 0.23;
  const wingW = w * 0.105;

  // 两侧翼楼
  for (const s of [-1, 1]) {
    const x0 = cx + s * w * 0.33 - (s < 0 ? wingW : 0);
    c.fillStyle = marble; c.fillRect(x0, wingTop, wingW, baseY - 14 - wingTop);
    const sg = c.createLinearGradient(x0, 0, x0 + wingW, 0);
    sg.addColorStop(0, 'rgba(201,184,147,0.45)'); sg.addColorStop(0.5, 'rgba(255,250,238,0)'); sg.addColorStop(1, 'rgba(201,184,147,0.4)');
    c.fillStyle = sg; c.fillRect(x0, wingTop, wingW, baseY - 14 - wingTop);
    c.strokeStyle = ink; c.lineWidth = 1.6; c.strokeRect(x0, wingTop, wingW, baseY - 14 - wingTop);
    // 翼楼小拱
    c.fillStyle = 'rgba(30,79,147,0.72)';
    for (let k = 0; k < 2; k += 1) {
      const ax = x0 + wingW * (0.3 + k * 0.4);
      c.beginPath(); pointyArch(c, ax, wingW * 0.24, wingTop + (baseY - 14 - wingTop) * 0.52, wingTop + 10); c.closePath();
      c.fillStyle = 'rgba(30,79,147,0.74)'; c.fill();
    }
    // 女儿墙小垛
    for (let k = 0; k < 4; k += 1) {
      const mx = x0 + wingW * (0.12 + k * 0.25);
      c.fillStyle = marble; c.beginPath(); c.arc(mx, wingTop, 4.5, Math.PI, 0); c.fill(); c.strokeStyle = ink; c.lineWidth = 1.1; c.stroke();
    }
    c.fillStyle = MG.gold; c.fillRect(x0, wingTop + 3, wingW, 1.8);
  }

  // 主楼
  const mx0 = cx - w * 0.33; const mw = w * 0.66;
  const g = c.createLinearGradient(mx0, 0, mx0 + mw, 0);
  g.addColorStop(0, marbleL); g.addColorStop(0.45, marble); g.addColorStop(1, shade);
  c.fillStyle = g; c.fillRect(mx0, blockTop, mw, baseY - 14 - blockTop);
  c.strokeStyle = ink; c.lineWidth = 1.8; c.strokeRect(mx0, blockTop, mw, baseY - 14 - blockTop);
  // 立面分层金线
  c.fillStyle = MG.gold; c.fillRect(mx0 + 1, blockTop + 4, mw - 2, 2.4);
  c.fillStyle = 'rgba(142,106,34,0.65)'; c.fillRect(mx0 + 1, blockTop + 8.5, mw - 2, 1.2);
  c.fillStyle = 'rgba(193,58,41,0.72)'; c.fillRect(mx0 + 1, baseY - 22, mw - 2, 2);
  // 主楼尖拱窗列（中间留伊万）
  const bays = 8;
  for (let k = 0; k < bays; k += 1) {
    const t = (k + 0.5) / bays;
    const bx = mx0 + t * mw;
    if (Math.abs(bx - cx) < mw * 0.15) continue;
    const aw = mw / bays * 0.52;
    const aTop = blockTop + (baseY - blockTop) * 0.30;
    c.beginPath(); pointyArch(c, bx, aw, baseY - 26, aTop); c.closePath();
    c.fillStyle = 'rgba(24,62,112,0.8)'; c.fill();
    c.strokeStyle = 'rgba(201,154,51,0.95)'; c.lineWidth = 1.2; c.stroke();
    // 小拱上的金色细节
    dot(c, bx, aTop - 2.5, 1.5, MG.goldLight);
  }
  // 女儿墙垛口
  for (let k = 0; k < 12; k += 1) {
    const mx = mx0 + (k + 0.5) * mw / 12;
    if (Math.abs(mx - cx) < mw * 0.09) continue;
    c.beginPath(); c.arc(mx, blockTop, 5.2, Math.PI, 0); c.fillStyle = marble; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.2; c.stroke();
  }

  // 中央伊万（大尖拱门）
  const iw = mw * 0.30; const iTop = blockTop - h * 0.075;
  c.fillStyle = '#fbf5e6'; c.fillRect(cx - iw / 2, iTop, iw, baseY - 14 - iTop);
  c.strokeStyle = ink; c.lineWidth = 1.8; c.strokeRect(cx - iw / 2, iTop, iw, baseY - 14 - iTop);
  c.fillStyle = MG.gold; c.fillRect(cx - iw / 2, iTop + 3, iw, 2.6);
  // 拱内深蓝底 + 金线花纹
  c.beginPath(); pointyArch(c, cx, iw * 0.72, baseY - 18, iTop + 16); c.closePath();
  const ig = c.createLinearGradient(0, iTop + 16, 0, baseY - 18);
  ig.addColorStop(0, '#163865'); ig.addColorStop(1, '#1e4f93');
  c.fillStyle = ig; c.fill();
  c.strokeStyle = MG.goldLight; c.lineWidth = 2.4; c.stroke();
  // 伊万内金线花窗格与拱顶光点
  c.save(); c.beginPath(); pointyArch(c, cx, iw * 0.72, baseY - 18, iTop + 16); c.closePath(); c.clip();
  for (let k = 0; k < 4; k += 1) {
    const yy = iTop + 38 + k * 34;
    c.beginPath(); c.moveTo(cx - iw * 0.3, yy); c.quadraticCurveTo(cx, yy - 10, cx + iw * 0.3, yy);
    c.strokeStyle = 'rgba(236,203,110,0.55)'; c.lineWidth = 1.5; c.stroke();
    for (let j = -2; j <= 2; j += 1) dot(c, cx + j * iw * 0.095, yy - 3, 1.8, 'rgba(236,203,110,0.8)');
  }
  rosette(c, cx, iTop + 44, 11, { petal: MG.goldBright, petal2: MG.vermilion, center: MG.goldLight, line: MG.goldDark });
  c.restore();
  // 拱肩金花
  for (const s of [-1, 1]) {
    rosette(c, cx + s * iw * 0.47, iTop + 24, 7.5, { petal: MG.goldBright, petal2: MG.gold, center: MG.vermilion, line: MG.goldDark });
  }

  // 穹顶鼓座
  const drumW = w * 0.30; const drumH = h * 0.07;
  const drumTop = blockTop - drumH;
  const dg = c.createLinearGradient(cx - drumW / 2, 0, cx + drumW / 2, 0);
  dg.addColorStop(0, marbleL); dg.addColorStop(0.6, marble); dg.addColorStop(1, shade);
  c.fillStyle = dg; c.fillRect(cx - drumW / 2, drumTop, drumW, drumH);
  c.strokeStyle = ink; c.lineWidth = 1.6; c.strokeRect(cx - drumW / 2, drumTop, drumW, drumH);
  c.fillStyle = MG.gold; c.fillRect(cx - drumW / 2, drumTop + 2, drumW, 2.6);
  for (let k = 0; k < 9; k += 1) dot(c, cx - drumW / 2 + (k + 0.5) * drumW / 9, drumTop + drumH * 0.62, 1.8, 'rgba(30,79,147,0.8)');

  // 洋葱穹顶
  const dw = w * 0.155; const dh = h * 0.43;
  const apexY = drumTop - dh;
  c.beginPath();
  c.moveTo(cx - dw, drumTop);
  c.bezierCurveTo(cx - dw * 1.22, drumTop - dh * 0.34, cx - dw * 0.98, drumTop - dh * 0.62, cx - dw * 0.32, drumTop - dh * 0.83);
  c.quadraticCurveTo(cx - dw * 0.08, drumTop - dh * 0.94, cx, apexY);
  c.quadraticCurveTo(cx + dw * 0.08, drumTop - dh * 0.94, cx + dw * 0.32, drumTop - dh * 0.83);
  c.bezierCurveTo(cx + dw * 0.98, drumTop - dh * 0.62, cx + dw * 1.22, drumTop - dh * 0.34, cx + dw, drumTop);
  c.closePath();
  const domG = c.createLinearGradient(cx - dw, drumTop - dh * 0.5, cx + dw, drumTop - dh * 0.4);
  if (variant === 2) { domG.addColorStop(0, '#3a78b8'); domG.addColorStop(0.55, '#1e4f93'); domG.addColorStop(1, '#173a69'); }
  else { domG.addColorStop(0, '#fffaf0'); domG.addColorStop(0.5, '#f2e7cf'); domG.addColorStop(1, '#c9b893'); }
  c.fillStyle = domG; c.fill();
  c.strokeStyle = ink; c.lineWidth = 1.8; c.stroke();
  // 穹顶纵肋与金线
  c.save();
  for (let k = -2; k <= 2; k += 1) {
    c.beginPath();
    c.moveTo(cx + k * dw * 0.3, drumTop - 2);
    c.quadraticCurveTo(cx + k * dw * 0.62, drumTop - dh * 0.55, cx, apexY + 4);
    c.strokeStyle = variant === 2 ? 'rgba(236,203,110,0.42)' : 'rgba(150,126,86,0.36)'; c.lineWidth = 1.2; c.stroke();
  }
  c.restore();
  c.fillStyle = MG.gold; c.fillRect(cx - dw * 0.98, drumTop - 5, dw * 1.96, 5.5);
  c.strokeStyle = MG.goldDark; c.lineWidth = 1; c.strokeRect(cx - dw * 0.98, drumTop - 5, dw * 1.96, 5.5);

  // 穹顶金顶饰（kalash）
  c.fillStyle = MG.gold; dot(c, cx, apexY - 3, 5.2, MG.goldLight, MG.goldDark, 1.2);
  c.fillStyle = MG.goldLight;
  c.beginPath(); c.moveTo(cx - 2.2, apexY - 8); c.lineTo(cx, apexY - 34); c.lineTo(cx + 2.2, apexY - 8); c.closePath(); c.fill();
  dot(c, cx, apexY - 21, 2.8, MG.goldBright, MG.goldDark, 0.8);
  c.beginPath(); c.arc(cx + 6, apexY - 30, 6, Math.PI * 0.2, Math.PI * 1.25); c.strokeStyle = MG.gold; c.lineWidth = 2; c.stroke();

  // 两肩小穹顶亭（chhatri）
  for (const s of [-1, 1]) {
    const chx = cx + s * w * 0.235; const chBase = blockTop;
    c.fillStyle = marble; c.fillRect(chx - 14, chBase - 14, 28, 14);
    c.strokeStyle = ink; c.lineWidth = 1.2; c.strokeRect(chx - 14, chBase - 14, 28, 14);
    for (const px of [-10, -3, 3, 10]) { c.fillStyle = s < 0 ? marble : shade; c.fillRect(chx + px - 1.2, chBase - 12, 2.4, 12); }
    c.beginPath(); c.moveTo(chx - 15, chBase - 14); c.bezierCurveTo(chx - 16, chBase - 28, chx - 7, chBase - 31, chx - 2, chBase - 38);
    c.quadraticCurveTo(chx, chBase - 40, chx + 2, chBase - 38); c.bezierCurveTo(chx + 7, chBase - 31, chx + 16, chBase - 28, chx + 15, chBase - 14); c.closePath();
    c.fillStyle = variant === 2 ? '#2c65a4' : marbleL; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.3; c.stroke();
    c.fillStyle = MG.gold; c.fillRect(chx - 14, chBase - 16, 28, 2.6);
    c.beginPath(); c.moveTo(chx, chBase - 39); c.lineTo(chx, chBase - 52); c.strokeStyle = MG.gold; c.lineWidth = 1.8; c.stroke();
    dot(c, chx, chBase - 44, 2.2, MG.goldBright);
  }

  // 宣礼塔
  if (variant !== 1) {
    for (const s of [-1, 1]) {
      const tx = cx + s * w * 0.455; const tw = Math.max(10, w * 0.027);
      const tTop = baseY - h * 0.80;
      const tg = c.createLinearGradient(tx - tw / 2, 0, tx + tw / 2, 0);
      tg.addColorStop(0, marbleL); tg.addColorStop(0.55, marble); tg.addColorStop(1, shade);
      c.fillStyle = tg; c.fillRect(tx - tw / 2, tTop, tw, baseY - 14 - tTop);
      c.strokeStyle = ink; c.lineWidth = 1.4; c.strokeRect(tx - tw / 2, tTop, tw, baseY - 14 - tTop);
      // 环带与阳台
      for (const t of [0.28, 0.56, 0.82]) {
        c.fillStyle = MG.gold; c.fillRect(tx - tw * 0.72, tTop + (baseY - 14 - tTop) * t, tw * 1.44, 2.4);
      }
      c.fillStyle = marble; c.fillRect(tx - tw * 1.3, tTop + 16, tw * 2.6, 4.6);
      c.strokeStyle = ink; c.lineWidth = 1; c.strokeRect(tx - tw * 1.3, tTop + 16, tw * 2.6, 4.6);
      for (let k = 0; k < 3; k += 1) { c.fillStyle = s < 0 ? 'rgba(255,250,238,0.8)' : 'rgba(221,207,178,0.8)'; c.fillRect(tx - tw * 1.2 + k * tw * 1.05, tTop + 12.6, tw * 0.6, 3.4); }
      // 塔顶小穹顶
      c.beginPath(); c.moveTo(tx - tw * 0.82, tTop); c.quadraticCurveTo(tx - tw * 0.7, tTop - 11, tx, tTop - 17); c.quadraticCurveTo(tx + tw * 0.7, tTop - 11, tx + tw * 0.82, tTop); c.closePath();
      c.fillStyle = variant === 2 ? '#2c65a4' : marbleL; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.2; c.stroke();
      c.beginPath(); c.moveTo(tx, tTop - 17); c.lineTo(tx, tTop - 30); c.strokeStyle = MG.gold; c.lineWidth = 1.8; c.stroke();
      dot(c, tx, tTop - 23, 2.2, MG.goldBright, MG.goldDark, 0.7);
    }
  }

  // 整体右侧阴影与高光
  c.save();
  c.globalCompositeOperation = 'source-atop';
  c.restore();
  c.restore();
}

/** 翠柏：细长火焰形。 */
export function drawCypress(c, x, baseY, h, tone = 0) {
  const w = h * 0.23;
  // 树干
  c.fillStyle = '#6b4a2a'; c.fillRect(x - w * 0.075, baseY - h * 0.16, w * 0.15, h * 0.16);
  c.beginPath();
  c.moveTo(x, baseY - h);
  c.bezierCurveTo(x + w * 0.32, baseY - h * 0.8, x + w * 0.6, baseY - h * 0.36, x + w * 0.32, baseY - h * 0.06);
  c.quadraticCurveTo(x, baseY, x - w * 0.32, baseY - h * 0.06);
  c.bezierCurveTo(x - w * 0.6, baseY - h * 0.36, x - w * 0.32, baseY - h * 0.8, x, baseY - h);
  c.closePath();
  const g = c.createLinearGradient(x - w * 0.5, 0, x + w * 0.5, 0);
  if (tone === 0) { g.addColorStop(0, '#1e6449'); g.addColorStop(0.45, '#357f5d'); g.addColorStop(1, '#174c3a'); }
  else { g.addColorStop(0, '#2b7054'); g.addColorStop(0.5, '#448e6b'); g.addColorStop(1, '#1d5744'); }
  c.fillStyle = g; c.fill();
  c.strokeStyle = 'rgba(20,62,46,0.85)'; c.lineWidth = 1.5; c.stroke();
  // 叶纹：金绿小弧
  c.save();
  c.beginPath();
  c.moveTo(x, baseY - h);
  c.bezierCurveTo(x + w * 0.32, baseY - h * 0.8, x + w * 0.6, baseY - h * 0.36, x + w * 0.32, baseY - h * 0.06);
  c.quadraticCurveTo(x, baseY, x - w * 0.32, baseY - h * 0.06);
  c.bezierCurveTo(x - w * 0.6, baseY - h * 0.36, x - w * 0.32, baseY - h * 0.8, x, baseY - h);
  c.closePath(); c.clip();
  const rnd = seededRandom('cypress-' + Math.round(x * 7) + '-' + Math.round(h));
  for (let i = 0; i < Math.max(8, Math.round(h / 8)); i += 1) {
    const u = rnd(); const yy = baseY - h + u * h * 0.94;
    const spread = w * 0.42 * Math.sin(Math.PI * clamp(u * 0.95 + 0.03, 0, 1));
    const xx = x + (rnd() - 0.5) * 2 * spread;
    c.beginPath(); c.moveTo(xx - 4, yy); c.quadraticCurveTo(xx, yy - 4, xx + 4, yy - 1.5);
    c.strokeStyle = i % 3 === 0 ? 'rgba(236,203,110,0.55)' : 'rgba(116,182,143,0.62)'; c.lineWidth = 1.2; c.stroke();
  }
  c.restore();
}

function drawShrub(c, x, baseY, r, cols) {
  for (let i = 0; i < 4; i += 1) dot(c, x + (i - 1.5) * r * 0.45, baseY - r * (0.4 + (i % 2) * 0.3), r * 0.62, i % 2 ? '#2c7157' : '#3f8a66', 'rgba(20,62,46,0.6)', 1);
  for (let i = 0; i < 7; i += 1) {
    const a = i * 2.2; const rr = r * (0.25 + (i % 3) * 0.2);
    dot(c, x + Math.cos(a) * rr, baseY - r * 0.6 + Math.sin(a) * rr * 0.6, 2.2 + (i % 2), cols[i % cols.length]);
  }
}

function drawSky(c) {
  const g = c.createLinearGradient(0, MFAR.y0, 0, MFAR.y1);
  g.addColorStop(0, '#e2c571');
  g.addColorStop(0.3, '#f0d58d');
  g.addColorStop(0.62, '#f8e6b2');
  g.addColorStop(1, '#fbeccb');
  c.fillStyle = g; c.fillRect(MFAR.x0, MFAR.y0, MFAR.w, MFAR.h);
  // 金箔碎屑
  const rnd = seededRandom('mughal-gold-leaf-1600');
  for (let i = 0; i < 700; i += 1) {
    const x = MFAR.x0 + rnd() * MFAR.w; const y = 82 + rnd() * 380;
    const s = 2 + rnd() * 7;
    c.fillStyle = rnd() < 0.55 ? 'rgba(255,243,200,' + (0.05 + rnd() * 0.16).toFixed(3) + ')' : 'rgba(186,140,55,' + (0.04 + rnd() * 0.12).toFixed(3) + ')';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + s, y - s * 0.25); c.lineTo(x + s * 0.85, y + s * 0.45); c.lineTo(x - s * 0.15, y + s * 0.6); c.closePath(); c.fill();
  }
  // 横向金云带（淡）
  for (let i = 0; i < 7; i += 1) {
    const y = 150 + i * 46; c.fillStyle = 'rgba(255,247,220,' + (0.10 + (i % 2) * 0.05) + ')'; c.fillRect(MFAR.x0, y, MFAR.w, 12 + (i % 3) * 4);
  }
}

function drawSun(c, cx, cy, r) {
  c.save();
  for (let i = 0; i < 24; i += 1) {
    const a = i * TAU / 24;
    const len = i % 2 ? r * 2.05 : r * 1.65;
    c.beginPath();
    c.moveTo(cx + Math.cos(a - 0.045) * r * 1.16, cy + Math.sin(a - 0.045) * r * 1.16);
    c.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    c.lineTo(cx + Math.cos(a + 0.045) * r * 1.16, cy + Math.sin(a + 0.045) * r * 1.16);
    c.closePath(); c.fillStyle = i % 2 ? 'rgba(236,203,110,0.88)' : 'rgba(255,243,200,0.85)'; c.fill();
    c.strokeStyle = 'rgba(142,106,34,0.6)'; c.lineWidth = 1; c.stroke();
  }
  const gg = c.createRadialGradient(cx, cy, 2, cx, cy, r * 2.4);
  gg.addColorStop(0, 'rgba(255,247,210,0.9)'); gg.addColorStop(1, 'rgba(255,243,200,0)');
  c.fillStyle = gg; c.beginPath(); c.arc(cx, cy, r * 2.4, 0, TAU); c.fill();
  dot(c, cx, cy, r, MG.goldBright, MG.goldDark, 1.8);
  dot(c, cx, cy, r * 0.82, '#fff5cf', MG.gold, 1.4);
  dot(c, cx, cy, r * 0.55, MG.goldLight, MG.goldDark, 1.2);
  rosette(c, cx, cy, r * 0.42, { petal: MG.goldBright, petal2: MG.saffron, center: MG.vermilion, line: MG.goldDark });
  c.restore();
}

function drawHills(c) {
  for (const [base, amp, col, stroke] of [[544, 22, 'rgba(162,184,160,0.75)', 'rgba(103,133,114,0.5)'], [552, 12, 'rgba(112,155,132,0.8)', 'rgba(70,112,94,0.55)']]) {
    c.beginPath(); c.moveTo(MFAR.x0, 580);
    for (let x = MFAR.x0; x <= MFAR.x1; x += 30) {
      const y = base - amp * (0.5 + 0.5 * Math.sin(x * 0.0036 + base)) - amp * 0.35 * noise1(x * 0.011, base);
      c.lineTo(x, y);
    }
    c.lineTo(MFAR.x1, 580); c.closePath(); c.fillStyle = col; c.fill();
    c.strokeStyle = stroke; c.lineWidth = 1.5; c.stroke();
  }
}

const PALACES = [
  { x: -1220, w: 340, h: 265, variant: 2 },
  { x: -760, w: 380, h: 305, variant: 0 },
  { x: -120, w: 540, h: 442, variant: 0 },
  { x: 690, w: 330, h: 282, variant: 2 },
  { x: 1540, w: 240, h: 200, variant: 1 },
  { x: 1810, w: 540, h: 446, variant: 0 },
  { x: 2360, w: 300, h: 255, variant: 2 },
];

const CLOUDS = [
  [-1240, 210, 200, 44, 1], [-820, 168, 160, 36, -1], [-400, 240, 190, 40, 1], [60, 150, 150, 32, -1],
  [470, 236, 200, 42, 1], [840, 166, 160, 34, -1], [1160, 252, 190, 38, 1], [1440, 168, 150, 32, -1],
  [1900, 230, 190, 40, 1], [2260, 160, 150, 32, -1], [2380, 330, 170, 36, 1],
];

/** 把整幅远景画到当前 ctx 的远景坐标中。 */
export function paintMughalFar(c) {
  c.save();
  drawSky(c);
  drawSun(c, 330, 186, 27);
  // 流云（象牙底金线）
  for (let i = 0; i < CLOUDS.length; i += 1) {
    const [x, y, w, h, flip] = CLOUDS[i];
    goldCloud(c, x, y, w, h, flip, i % 2 === 0 ? ['rgba(255,248,226,0.86)', 'rgba(180,135,55,0.8)'] : ['rgba(252,236,196,0.8)', 'rgba(160,116,46,0.7)']);
  }
  drawHills(c);
  // 远园绿带
  const lawn = c.createLinearGradient(0, 500, 0, MFAR.y1);
  lawn.addColorStop(0, 'rgba(170,199,164,0)'); lawn.addColorStop(0.55, 'rgba(156,196,150,0.72)'); lawn.addColorStop(1, 'rgba(118,164,128,0.9)');
  c.fillStyle = lawn; c.fillRect(MFAR.x0, 500, MFAR.w, MFAR.y1 - 500);

  // 后排小树 / 绿篱
  const rnd = seededRandom('mughal-far-trees-1600');
  for (let i = 0; i < 90; i += 1) {
    const x = MFAR.x0 + (i + rnd() * 0.8) * (MFAR.w / 90);
    const h = 26 + rnd() * 36;
    drawCypress(c, x, 548 + rnd() * 10, h, i % 2);
  }

  // 宫殿
  for (let i = 0; i < PALACES.length; i += 1) {
    const p = PALACES[i];
    drawPalace(c, p.x, 556, p.w, p.h, p.variant);
  }
  // 殿前柏树对与花灌木
  for (let i = 0; i < PALACES.length; i += 1) {
    const p = PALACES[i];
    for (const s of [-1, 1]) {
      drawCypress(c, p.x + s * (p.w * 0.5 + 26), 560, 112 + (i % 3) * 22, 0);
      drawCypress(c, p.x + s * (p.w * 0.5 + 58), 562, 86 + (i % 2) * 20, 1);
      drawShrub(c, p.x + s * (p.w * 0.34), 562, 15, [MG.vermilion, MG.saffron, MG.cream, MG.rose]);
      drawShrub(c, p.x + s * (p.w * 0.10), 562, 12, [MG.rose, MG.cream, MG.saffron, MG.vermilion]);
    }
    drawShrub(c, p.x, 562, 16, [MG.vermilion, MG.saffron, MG.cream, MG.rose]);
  }
  // 中层大翠柏列（远层，但更大更近）
  const cyp = [[-1330, 566, 150], [-1100, 566, 120], [-990, 566, 168], [-920, 566, 110], [-560, 566, 140], [-500, 566, 110], [80, 566, 150], [140, 566, 120], [420, 566, 166], [480, 566, 120], [900, 566, 150], [1240, 566, 176], [1310, 566, 128], [1400, 566, 160], [2100, 566, 170], [2140, 566, 120], [2460, 566, 150]];
  for (let i = 0; i < cyp.length; i += 1) {
    const [x, by, h] = cyp[i];
    drawCypress(c, x, by, h, i % 2);
    drawShrub(c, x + 30, by, 13, [MG.vermilion, MG.saffron, MG.cream, MG.rose]);
  }
  // 底部金色雾化，与中景园墙衔接
  const haze = c.createLinearGradient(0, 520, 0, MFAR.y1);
  haze.addColorStop(0, 'rgba(250,240,215,0)'); haze.addColorStop(1, 'rgba(246,232,201,0.92)');
  c.fillStyle = haze; c.fillRect(MFAR.x0, 520, MFAR.w, MFAR.y1 - 520);
  c.restore();
}
