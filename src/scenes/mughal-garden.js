/**
 * 莫卧儿细密画中景层（世界 1.0×）：四分式宫廷花园、喷泉池、嵌花大理石步道、
 * 平视回廊、俯视高台、侧视近侍与多视点题签；以及随 env 动态的目光金线。
 */

import {
  TAU, clamp, seededRandom, traceRoundedRect, traceSmoothClosed, tracePolyline,
} from '../kit/index.js';
import {
  MG, dot, fillShape, strokeLine, strokePath, leaf, rosette, lotusBud, drawFloralBorder,
} from './mughal-style.js';
import {
  drawCourtier, drawCourtLady, drawTerraceViewer, drawSideChauri, drawSideTrayBearer,
} from './mughal-figures.js';

export const GEO = Object.freeze({
  x0: -1400, x1: 2400, y0: -60, y1: 1060,
  origin: -388.89, tile: 888.89, half: 444.445,
  wallTop: 532, wallBottom: 556, gardenTop: 556, groundY: 842, roadBottom: 924,
  poolY: 688, topBorder: 80, bottomBorder: 924,
});

const FONT_ZH = '"Noto Serif SC", "Source Han Serif SC", "Source Han Serif CN", "STKaiti", "KaiTi", "SimSun", serif';

// ---------------------------------------------------------------------------
// 通用描画
// ---------------------------------------------------------------------------

function rrect(c, x, y, w, h, r) { c.beginPath(); traceRoundedRect(c, x, y, w, h, r); }

function fillR(c, x, y, w, h, fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); }

function ellipse(c, cx, cy, rx, ry, fill, stroke = null, lw = 1.5, rot = 0) {
  c.beginPath(); c.ellipse(cx, cy, rx, ry, rot, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

function archPath(c, x, w, ySpring, yApex, cusp = 0) {
  // 尖拱 / 多叶拱轮廓（不带闭合底边）
  if (cusp <= 0) {
    c.moveTo(x - w / 2, ySpring);
    c.quadraticCurveTo(x - w / 2, yApex + (ySpring - yApex) * 0.28, x, yApex);
    c.quadraticCurveTo(x + w / 2, yApex + (ySpring - yApex) * 0.28, x + w / 2, ySpring);
  } else {
    // 每侧 cusp 个小圆弧，形成多叶拱
    const h = ySpring - yApex;
    c.moveTo(x - w / 2, ySpring);
    let px = x - w / 2; let pv = ySpring;
    for (let i = 1; i <= cusp; i += 1) {
      const t = i / cusp;
      const nx = x - (w / 2) * Math.cos(t * Math.PI / 2);
      const ny = yApex + h * Math.pow(1 - t, 1.45);
      c.quadraticCurveTo(px + (nx - px) * 0.15, ny + h * 0.04, nx, ny);
      px = nx; pv = ny;
    }
    px = x; 
    for (let i = 1; i <= cusp; i += 1) {
      const t = i / cusp;
      const nx = x + (w / 2) * Math.sin(t * Math.PI / 2);
      const ny = yApex + h * Math.pow(1 - t, 1.45);
      c.quadraticCurveTo(px - (px - nx) * 0.15, pv - h * 0.04, nx, ny);
      px = nx; pv = ny;
    }
    c.lineTo(x + w / 2, ySpring);
  }
}

// ---------------------------------------------------------------------------
// 花园：草坪、花圃、十字水渠、喷泉池
// ---------------------------------------------------------------------------

const BED_PALETTES = [
  ['#d94b36', '#e88c3c', '#f7e8c4', '#cc5f78', '#e4a43a'], // 朱红暖调
  ['#4a86c8', '#f5eedb', '#6ea9c9', '#e4a43a', '#cc5f78'], // 群青冷调
  ['#e9b23d', '#f3d98d', '#d94b36', '#f9f1dd', '#6ea9c9'], // 金黄
  ['#c94f79', '#f2a3b5', '#f7ead0', '#52a086', '#e4a43a'], // 玫红
];

function drawFlowerBed(c, x, y, w, h, style) {
  const rad = 10;
  // 阴影与底
  fillR(c, x + 2, y + 3, w, h, 'rgba(20,50,34,0.25)');
  rrect(c, x, y, w, h, rad); c.fillStyle = '#286747'; c.fill();
  c.save();
  rrect(c, x, y, w, h, rad); c.clip();
  // 内底微纹
  c.strokeStyle = 'rgba(255,246,214,0.10)'; c.lineWidth = 1;
  for (let i = -h; i < w + h; i += 16) {
    c.beginPath(); c.moveTo(x + i, y); c.lineTo(x + i + h, y + h); c.stroke();
    c.beginPath(); c.moveTo(x + i + h, y); c.lineTo(x + i, y + h); c.stroke();
  }
  const pal = BED_PALETTES[((style % BED_PALETTES.length) + BED_PALETTES.length) % BED_PALETTES.length];
  const rnd = seededRandom('mg-bed-' + style + '-' + Math.round(x) + '-' + Math.round(y));
  const rows = Math.max(1, Math.floor((h - 12) / 17));
  const cols = Math.max(1, Math.floor((w - 12) / 18));
  for (let r = 0; r < rows; r += 1) {
    const cy = y + 12 + r * 17 + (rows > 3 ? 1 : 2);
    for (let q = 0; q < cols; q += 1) {
      const cx = x + 10 + q * 18 + (r % 2 ? 8 : 0);
      if (cx > x + w - 9) continue;
      const col = pal[Math.floor(rnd() * pal.length)];
      // 小五瓣花
      for (let k = 0; k < 5; k += 1) {
        const a = k * TAU / 5 + r * 0.5;
        dot(c, cx + Math.cos(a) * 3.1, cy + Math.sin(a) * 3.1, 2.6, col);
      }
      dot(c, cx, cy, 1.9, rnd() < 0.5 ? MG.goldBright : '#fff7d8');
      // 叶
      c.beginPath(); c.moveTo(cx + 4, cy + 5); c.quadraticCurveTo(cx + 8, cy + 7, cx + 8, cy + 10);
      c.strokeStyle = 'rgba(140,196,146,0.8)'; c.lineWidth = 1.4; c.stroke();
    }
  }
  c.restore();
  // 大理石镶边 + 金线
  rrect(c, x, y, w, h, rad); c.strokeStyle = MG.marble; c.lineWidth = 5; c.stroke();
  rrect(c, x, y, w, h, rad); c.strokeStyle = 'rgba(128,96,56,0.9)'; c.lineWidth = 1.4; c.stroke();
  rrect(c, x + 3.2, y + 3.2, w - 6.4, h - 6.4, rad - 3); c.strokeStyle = 'rgba(201,154,51,0.9)'; c.lineWidth = 1.2; c.stroke();
  // 四角小金花
  for (const [sx, sy] of [[x + 12, y + 10], [x + w - 12, y + 10], [x + 12, y + h - 10], [x + w - 12, y + h - 10]]) {
    dot(c, sx, sy, 3.4, MG.goldLight, MG.goldDark, 0.9); dot(c, sx, sy, 1.4, MG.vermilion);
  }
}

function rippleRow(c, x0, x1, y, step, color, lw = 1.4) {
  c.strokeStyle = color; c.lineWidth = lw; c.lineCap = 'round';
  for (let x = x0; x < x1; x += step) {
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + step * 0.25, y - 2.6, x + step * 0.5, y); c.stroke();
  }
}

function drawChannelH(c, ax, y, w, h) {
  const g = c.createLinearGradient(0, y - h / 2, 0, y + h / 2);
  g.addColorStop(0, '#1a5880'); g.addColorStop(0.45, '#2f8fb6'); g.addColorStop(0.7, '#7fcbd7'); g.addColorStop(1, '#1f6f97');
  fillR(c, ax, y - h / 2, w, h, g);
  rippleRow(c, ax + 4, ax + w, y - 2.5, 28, 'rgba(240,250,250,0.62)', 1.4);
  rippleRow(c, ax + 12, ax + w, y + 4.4, 28, 'rgba(12,66,92,0.5)', 1.2);
  // 大理石池沿
  fillR(c, ax, y - h / 2 - 4, w, 4.4, MG.marble);
  fillR(c, ax, y + h / 2 - 0.4, w, 4.4, MG.marble);
  fillR(c, ax, y - h / 2 - 4, w, 1.2, MG.goldLight);
  fillR(c, ax, y + h / 2 + 2.8, w, 1.2, 'rgba(128,96,56,0.8)');
}

function drawChannelV(c, x, y0, y1, w) {
  const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, '#1a5880'); g.addColorStop(0.45, '#2f8fb6'); g.addColorStop(0.72, '#7fcbd7'); g.addColorStop(1, '#1f6f97');
  fillR(c, x - w / 2, y0, w, y1 - y0, g);
  c.strokeStyle = 'rgba(240,250,250,0.55)'; c.lineWidth = 1.3; c.lineCap = 'round';
  for (let y = y0 + 8; y < y1 - 4; y += 24) {
    c.beginPath(); c.moveTo(x - 5, y); c.quadraticCurveTo(x, y + 4, x + 5, y); c.stroke();
  }
  fillR(c, x - w / 2 - 4, y0, 4.2, y1 - y0, MG.marble);
  fillR(c, x + w / 2 - 0.2, y0, 4.2, y1 - y0, MG.marble);
  fillR(c, x - w / 2 - 4, y0, 1.2, y1 - y0, MG.goldLight);
  fillR(c, x + w / 2 + 2.8, y0, 1.2, y1 - y0, 'rgba(128,96,56,0.8)');
}

function drawFountainPool(c, P, cy) {
  const R = 63;
  // 投影
  ellipse(c, P, cy + R * 0.72, R * 1.02, R * 0.26, 'rgba(18,46,34,0.28)');
  // 外沿大理石十二边形
  const poly = (r, rot = Math.PI / 12) => { const pts = []; for (let i = 0; i < 12; i += 1) { const a = rot + i * TAU / 12; pts.push({ x: P + Math.cos(a) * r, y: cy + Math.sin(a) * r }); } return pts; };
  fillShape(c, poly(R), MG.marble, 'rgba(128,96,56,0.95)', 1.9);
  fillShape(c, poly(R - 6), '#efe3c9', 'rgba(201,154,51,0.95)', 1.6);
  // 水面
  const wg = c.createRadialGradient(P - 14, cy - 16, 4, P, cy, R - 10);
  wg.addColorStop(0, '#9ad8df'); wg.addColorStop(0.5, '#3a9bc2'); wg.addColorStop(1, '#165a82');
  ellipse(c, P, cy, R - 12, R - 12, wg, MG.gold, 1.8);
  // 水波圆弧
  c.save();
  c.beginPath(); c.arc(P, cy, R - 13, 0, TAU); c.clip();
  for (const [rx, ry, a] of [[R * 0.42, R * 0.2, 0.2], [R * 0.68, R * 0.34, -0.25], [R * 0.86, R * 0.48, 0.4]]) {
    c.beginPath(); c.ellipse(P, cy + 6, rx, ry, 0, a, Math.PI + a); c.strokeStyle = 'rgba(240,252,252,0.6)'; c.lineWidth = 1.6; c.stroke();
  }
  c.restore();
  // 浮萍/睡莲
  for (const [dx, dy, col] of [[-34, 22, MG.rose], [32, 26, '#f3c1cc'], [-26, -26, MG.cream], [30, -20, MG.rose]]) {
    ellipse(c, P + dx, cy + dy, 9, 5.2, '#3f9a69', 'rgba(20,70,46,0.8)', 1.1, 0.2);
    rosette(c, P + dx - 1, cy + dy - 2, 4.2, { petal: col, petal2: '#fff1de', center: MG.goldBright, line: MG.goldDark });
  }
  // 中心喷泉
  ellipse(c, P, cy + 6, 26, 8, '#f1e6cf', 'rgba(128,96,56,0.9)', 1.5);
  ellipse(c, P, cy + 2, 19, 6, '#e7d9ba', 'rgba(201,154,51,0.9)', 1.2);
  // 水柱与喷泉盘
  fillR(c, P - 3, cy - 24, 6, 26, '#f5eedd');
  ellipse(c, P, cy - 24, 24, 6.4, '#f7efdd', 'rgba(128,96,56,0.95)', 1.5);
  ellipse(c, P, cy - 25.4, 18.4, 4, '#4aa7c8', 'rgba(201,154,51,0.9)', 1.1);
  fillR(c, P - 2.4, cy - 42, 4.8, 18, '#f5eedd');
  ellipse(c, P, cy - 42, 15, 4.6, '#f7efdd', 'rgba(128,96,56,0.95)', 1.4);
  ellipse(c, P, cy - 43.2, 11, 3, '#57b2cf', 'rgba(201,154,51,0.9)', 1);
  ellipse(c, P, cy - 48, 4.6, 2.6, MG.goldLight, MG.goldDark, 1.1);
  // 喷出的水线（对称四射）
  for (const s of [-1, 1]) {
    for (const k of [0, 1]) {
      c.beginPath();
      c.moveTo(P + s * 2, cy - 49);
      c.quadraticCurveTo(P + s * (18 + k * 12), cy - 70 - k * 6, P + s * (34 + k * 16), cy - 10 - k * 12);
      c.strokeStyle = 'rgba(235,250,252,0.9)'; c.lineWidth = 2 - k * 0.5; c.lineCap = 'round'; c.stroke();
    }
  }
  c.beginPath(); c.moveTo(P, cy - 50); c.lineTo(P, cy - 62); c.strokeStyle = 'rgba(240,252,252,0.95)'; c.lineWidth = 2.4; c.stroke();
  for (const [dx, dy] of [[-30, -52], [-16, -60], [18, -60], [32, -48], [-42, -30], [44, -26], [0, -66], [-8, -68], [10, -66]]) dot(c, P + dx, cy + dy, 2.1, 'rgba(240,252,252,0.95)');
  // 池沿金饰小点
  for (let i = 0; i < 12; i += 1) {
    const a = Math.PI / 12 + i * TAU / 12;
    dot(c, P + Math.cos(a) * (R - 3), cy + Math.sin(a) * (R - 3), 2.2, i % 3 === 0 ? MG.vermilion : MG.goldLight, MG.goldDark, 0.6);
  }
}

// ---------------------------------------------------------------------------
// 路面：嵌花大理石步道
// ---------------------------------------------------------------------------

function drawInlayMedallion(c, cx, cy, kind) {
  c.save();
  c.translate(cx, cy);
  if (kind === 0) {
    // 菱花徽章
    c.beginPath(); c.moveTo(0, -25); c.lineTo(38, 0); c.lineTo(0, 25); c.lineTo(-38, 0); c.closePath();
    c.fillStyle = '#f9f1dd'; c.fill(); c.strokeStyle = 'rgba(128,96,56,0.95)'; c.lineWidth = 1.9; c.stroke();
    c.beginPath(); c.moveTo(0, -17); c.lineTo(27, 0); c.lineTo(0, 17); c.lineTo(-27, 0); c.closePath();
    c.fillStyle = MG.lapisDeep; c.fill(); c.strokeStyle = MG.gold; c.lineWidth = 1.4; c.stroke();
    rosette(c, 0, 0, 12, { petal: MG.goldBright, petal2: MG.vermilion, center: MG.goldLight, line: MG.goldDark }, 8);
    dot(c, 0, 0, 2.6, MG.peacock, MG.goldDark, 0.8);
    // 四角卷草
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      leaf(c, sx * 22, sy * 10, 13, 3.4, sx > 0 ? (sy > 0 ? 0.6 : -0.6) : (sy > 0 ? Math.PI - 0.6 : Math.PI + 0.6), MG.emerald, MG.goldDark, 0.8);
      dot(c, sx * 32, sy * 14, 1.8, MG.vermilion);
    }
  } else if (kind === 1) {
    // 圆形金线花章
    dot(c, 0, 0, 22, '#f9f1dd', 'rgba(128,96,56,0.95)', 1.8);
    dot(c, 0, 0, 18.4, '#1e4f93', MG.gold, 1.4);
    rosette(c, 0, 0, 13, { petal: MG.goldBright, petal2: '#f4c1cc', center: MG.vermilion, line: MG.goldLight }, 10);
    for (let i = 0; i < 10; i += 1) { const a = i * TAU / 10 + 0.31; dot(c, Math.cos(a) * 20.6, Math.sin(a) * 20.6, 1.2, MG.goldLight); }
    // 左右卷草
    for (const s of [-1, 1]) {
      c.beginPath(); c.moveTo(s * 24, 0); c.bezierCurveTo(s * 38, -14, s * 48, 8, s * 60, -4); c.strokeStyle = MG.gold; c.lineWidth = 1.8; c.stroke();
      leaf(c, s * 36, -4, 12, 3.2, s > 0 ? -0.6 : Math.PI + 0.6, MG.emerald, MG.goldDark, 0.8);
      leaf(c, s * 48, 4, 11, 3.0, s > 0 ? 0.7 : Math.PI - 0.7, MG.emerald, MG.goldDark, 0.8);
      lotusBud(c, s * 56, -6, 4.4, MG.vermilion, MG.goldDark);
    }
  } else {
    // 小型连接花
    rosette(c, 0, 0, 10.5, { petal: MG.goldLight, petal2: '#fff3d8', center: MG.vermilion, line: MG.goldDark }, 8);
    for (const s of [-1, 1]) leaf(c, s * 12, 0, 14, 3.4, s > 0 ? -0.2 : Math.PI + 0.2, MG.emerald, MG.goldDark, 0.8);
  }
  c.restore();
}

function drawMughalRoad(c) {
  const x0 = GEO.x0; const x1 = GEO.x1; const w = x1 - x0;
  const y0 = 842; const y1 = 924;
  // 大理石基底
  const g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#d9cdb2'); g.addColorStop(0.08, '#f8f1df'); g.addColorStop(0.55, '#f2e8d2'); g.addColorStop(1, '#e4d5b8');
  fillR(c, x0, y0, w, y1 - y0, g);
  // 顶边金线 + 暗线
  fillR(c, x0, y0, w, 5.2, MG.goldLight); fillR(c, x0, y0, w, 1.6, MG.goldDark);
  fillR(c, x0, y0 + 5.2, w, 1.4, 'rgba(128,96,56,0.7)');
  // 底部与下一栏之间的镶边
  fillR(c, x0, y1 - 8, w, 8, MG.lapisDeep);
  fillR(c, x0, y1 - 8, w, 2, MG.goldLight);
  fillR(c, x0, y1 - 1.6, w, 1.6, MG.gold);
  for (let x = Math.floor(x0 / 22) * 22; x < x1 + 22; x += 22) { dot(c, x + 11, y1 - 3.4, 1.8, MG.goldLight); }
  // 石板缝
  c.strokeStyle = 'rgba(128,96,56,0.22)'; c.lineWidth = 1.2;
  for (let x = Math.floor(x0 / 74.074) * 74.074; x < x1 + 74; x += 74.074) {
    c.beginPath(); c.moveTo(x, y0 + 8); c.lineTo(x - 4, y1 - 9); c.stroke();
  }
  // 上下两条金线藤蔓
  for (const yy of [y0 + 17, y1 - 16]) {
    c.beginPath();
    for (let x = x0; x <= x1; x += 12) { const py = yy + Math.sin(x * 0.11) * 2.6; if (x === x0) c.moveTo(x, py); else c.lineTo(x, py); }
    c.strokeStyle = 'rgba(201,154,51,0.72)'; c.lineWidth = 1.5; c.stroke();
  }
  // 主嵌花：每 148.148 一个，交替菱花 / 圆花章；中间小连接花
  const pitch = 1777.78 / 12;
  let idx = 0;
  for (let i = -14; i <= 18; i += 1) {
    const cx = -388.89 + (i + 0.5) * pitch;
    if (cx < x0 - 50 || cx > x1 + 50) continue;
    drawInlayMedallion(c, cx, 882, ((idx % 2) === 0) ? 0 : 1);
    idx += 1;
  }
  // 小连接花
  for (let i = -14; i <= 18; i += 1) {
    const cx = -388.89 + i * pitch;
    if (cx < x0 - 50 || cx > x1 + 50) continue;
    drawInlayMedallion(c, cx, 882, 2);
  }
  // 磨旧与反光
  const rnd = seededRandom('mughal-road-wear-1600');
  for (let i = 0; i < 520; i += 1) {
    const wx = x0 + rnd() * w; const wy = y0 + 8 + rnd() * 66;
    c.fillStyle = rnd() < 0.5 ? 'rgba(255,250,238,' + (0.03 + rnd() * 0.08).toFixed(3) + ')' : 'rgba(120,92,56,' + (0.03 + rnd() * 0.08).toFixed(3) + ')';
    c.fillRect(wx, wy, 1 + rnd() * 4, 1 + rnd() * 2);
  }
  // 顶部落影（步道与草地交界）
  const sh = c.createLinearGradient(0, y0, 0, y0 + 14);
  sh.addColorStop(0, 'rgba(40,30,16,0.28)'); sh.addColorStop(1, 'rgba(40,30,16,0)');
  fillR(c, x0, y0, w, 14, sh);
}

// ---------------------------------------------------------------------------
// 花园总体：草坪 + 园墙 + 模块
// ---------------------------------------------------------------------------

function drawGardenGround(c) {
  const x0 = GEO.x0; const w = GEO.x1 - GEO.x0;
  const g = c.createLinearGradient(0, GEO.gardenTop, 0, GEO.groundY);
  g.addColorStop(0, '#a3c79f'); g.addColorStop(0.32, '#79ad8b'); g.addColorStop(0.72, '#4e8f70'); g.addColorStop(1, '#3c7c61');
  fillR(c, x0, GEO.gardenTop, w, GEO.groundY - GEO.gardenTop, g);
  // 修剪草纹（交替竖向宽带）
  for (let x = Math.floor(x0 / 74) * 74; x < x0 + w; x += 74) {
    c.fillStyle = ((Math.round(x / 74)) % 2 === 0) ? 'rgba(255,250,220,0.045)' : 'rgba(10,50,40,0.045)';
    c.fillRect(x, GEO.gardenTop, 74, GEO.groundY - GEO.gardenTop);
  }
  // 草叶短点
  const rnd = seededRandom('mughal-lawn-1600');
  for (let i = 0; i < 1400; i += 1) {
    const x = x0 + rnd() * w; const y = GEO.gardenTop + 6 + rnd() * (GEO.groundY - GEO.gardenTop - 10);
    c.strokeStyle = rnd() < 0.5 ? 'rgba(210,236,190,0.26)' : 'rgba(24,74,54,0.3)'; c.lineWidth = 1.1; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 3, y - 3 - rnd() * 3); c.stroke();
  }
}

function drawGardenWall(c) {
  const x0 = GEO.x0; const w = GEO.x1 - GEO.x0;
  fillR(c, x0, GEO.wallTop, w, GEO.wallBottom - GEO.wallTop, '#f7efdd');
  const g = c.createLinearGradient(0, GEO.wallTop, 0, GEO.wallBottom);
  g.addColorStop(0, 'rgba(255,250,238,0.9)'); g.addColorStop(0.7, 'rgba(232,219,191,0.6)'); g.addColorStop(1, 'rgba(190,165,122,0.6)');
  fillR(c, x0, GEO.wallTop, w, GEO.wallBottom - GEO.wallTop, g);
  fillR(c, x0, GEO.wallTop, w, 2.2, 'rgba(128,96,56,0.85)');
  fillR(c, x0, GEO.wallTop + 2.2, w, 3.4, MG.goldLight);
  fillR(c, x0, GEO.wallTop + 5.6, w, 1.2, MG.goldDark);
  fillR(c, x0, GEO.wallBottom - 3, w, 3, 'rgba(128,96,56,0.55)');
  // 小立柱
  for (let x = Math.floor(x0 / 56) * 56; x < x0 + w + 56; x += 56) {
    fillR(c, x - 5, GEO.wallTop - 18, 10, 42, '#f9f2e2');
    c.beginPath(); c.arc(x, GEO.wallTop - 18, 5, Math.PI, 0); c.closePath(); c.fillStyle = '#f9f2e2'; c.fill();
    c.strokeStyle = 'rgba(128,96,56,0.75)'; c.lineWidth = 1.2; c.strokeRect(x - 5, GEO.wallTop - 18, 10, 42);
    dot(c, x, GEO.wallTop - 24.4, 3.0, MG.goldLight, MG.goldDark, 0.9);
    fillR(c, x - 5, GEO.wallTop + 12, 10, 2.4, MG.gold);
  }
  // 墙脚影
  const sh = c.createLinearGradient(0, GEO.wallBottom, 0, GEO.wallBottom + 14);
  sh.addColorStop(0, 'rgba(18,46,34,0.34)'); sh.addColorStop(1, 'rgba(18,46,34,0)');
  fillR(c, x0, GEO.wallBottom, w, 14, sh);
}

function drawModuleGarden(c, k) {
  const ax = GEO.origin + k * GEO.tile; const P = ax + GEO.half;
  // 四块花圃
  const beds = [
    { x: P - 386, y: 574, w: 298, h: 82, style: k * 4 + 0 },
    { x: P + 88, y: 574, w: 298, h: 82, style: k * 4 + 1 },
    { x: P - 386, y: 730, w: 298, h: 96, style: k * 4 + 2 },
    { x: P + 88, y: 730, w: 298, h: 96, style: k * 4 + 3 },
  ];
  for (const b of beds) drawFlowerBed(c, b.x, b.y, b.w, b.h, b.style);
  // 花圃之间的柏树小盆栽 / 金橄榄树点
  // 十字水渠
  drawChannelH(c, ax, GEO.poolY, GEO.tile, 18);
  drawChannelV(c, P, GEO.wallBottom, GEO.poolY, 18);
  drawChannelV(c, P, GEO.poolY, GEO.groundY, 18);
  // 池
  drawFountainPool(c, P, GEO.poolY);
  // 圆池两侧的大理石坐凳
  for (const s of [-1, 1]) {
    const bx = P + s * 120; const by = GEO.poolY + 28;
    fillR(c, bx - 27, by - 3, 54, 6, MG.marble); fillR(c, bx - 27, by + 3, 54, 2, 'rgba(128,96,56,0.7)');
    fillR(c, bx - 22, by + 5, 7, 14, '#e6d8bb'); fillR(c, bx + 15, by + 5, 7, 14, '#e6d8bb');
    fillR(c, bx - 24, by - 3, 48, 1.4, MG.goldLight);
  }
}

// ---------------------------------------------------------------------------
// 平视回廊（左）：三开间大理石拱廊 + 三位平视宾客
// ---------------------------------------------------------------------------

function drawCaption(c, cx, cy, zh, w = 132, h = 34, size = 19) {
  c.save();
  c.shadowColor = 'rgba(30,20,8,0.4)'; c.shadowBlur = 9; c.shadowOffsetY = 2.5;
  rrect(c, cx - w / 2, cy - h / 2, w, h, 10); c.fillStyle = 'rgba(19,48,74,0.95)'; c.fill();
  c.restore();
  rrect(c, cx - w / 2, cy - h / 2, w, h, 10); c.strokeStyle = MG.goldLight; c.lineWidth = 1.9; c.stroke();
  rrect(c, cx - w / 2 + 4, cy - h / 2 + 4, w - 8, h - 8, 7); c.strokeStyle = 'rgba(236,203,110,0.42)'; c.lineWidth = 1; c.stroke();
  // 两端金菱
  for (const s of [-1, 1]) { const dx = cx + s * (w / 2 - 11); c.beginPath(); c.moveTo(dx, cy - 4); c.lineTo(dx + 4, cy); c.lineTo(dx, cy + 4); c.lineTo(dx - 4, cy); c.closePath(); c.fillStyle = MG.goldLight; c.fill(); }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '700 ' + size + 'px ' + FONT_ZH;
  c.fillStyle = MG.goldBright;
  c.fillText(zh, cx, cy + 1.2);
}

function drawArcade(c, ax, showCaption = true) {
  const x0 = ax + 84; const x1 = ax + 326; const bw = x1 - x0;
  const yTop = 556; const yBase = 842; const friezeH = 46;
  const cx = (x0 + x1) / 2;
  // 背后投影
  fillR(c, x0 + 6, yTop + 4, bw, yBase - yTop, 'rgba(16,40,30,0.3)');
  // 主体大理石墨线
  fillR(c, x0, yTop, bw, yBase - yTop, '#f7efdd');
  // 顶部女儿墙 + 垂花
  for (let i = 0; i < 9; i += 1) {
    const mx = x0 + 14 + i * (bw - 28) / 8;
    c.beginPath(); c.arc(mx, yTop, 6.5, Math.PI, 0); c.closePath();
    c.fillStyle = '#fbf5e8'; c.fill(); c.strokeStyle = 'rgba(128,96,56,0.8)'; c.lineWidth = 1.2; c.stroke();
  }
  // 檐口带
  fillR(c, x0 - 4, yTop + 4, bw + 8, 10, '#fbf5e6');
  fillR(c, x0 - 4, yTop + 4, bw + 8, 2.4, MG.gold);
  fillR(c, x0 - 4, yTop + 12, bw + 8, 2, 'rgba(128,96,56,0.65)');
  // 花砖饰带（frieze）
  fillR(c, x0, yTop + 16, bw, friezeH - 12, '#f1e6cc');
  for (let i = 0; i < 11; i += 1) {
    const fx = x0 + 12 + i * (bw - 24) / 10; const fy = yTop + 36;
    const isCenter = Math.abs(fx - cx) < 58;
    if (!isCenter) {
      rosette(c, fx, fy, 7.4, { petal: i % 2 ? MG.vermilion : MG.goldLight, petal2: i % 2 ? MG.goldLight : MG.peacock, center: MG.goldBright, line: MG.goldDark }, 8);
    }
    dot(c, fx - (bw - 24) / 20, fy, 1.8, MG.emerald);
    dot(c, fx + (bw - 24) / 20, fy, 1.8, MG.emerald);
  }
  fillR(c, x0, yTop + friezeH - 4, bw, 2.4, MG.gold);
  fillR(c, x0, yTop + friezeH - 1.6, bw, 1.6, 'rgba(128,96,56,0.7)');
  // 匾额「平视 · 回廊」
  if (showCaption) drawCaption(c, cx, yTop + 32, '平视 · 回廊', 130, 30, 18);

  // 拱廊内部（深蓝底 + 金格）
  const innerY = yTop + friezeH;
  fillR(c, x0 + 8, innerY, bw - 16, yBase - innerY, '#143a63');
  // 背景金格纹
  c.save();
  c.beginPath(); c.rect(x0 + 8, innerY, bw - 16, yBase - innerY); c.clip();
  const gg = c.createLinearGradient(0, innerY, 0, yBase);
  gg.addColorStop(0, '#123158'); gg.addColorStop(0.55, '#1e4a80'); gg.addColorStop(1, '#173e6b');
  c.fillStyle = gg; c.fillRect(x0 + 8, innerY, bw - 16, yBase - innerY);
  // 星形格点
  for (let gy = innerY + 16; gy < yBase - 6; gy += 34) {
    for (let gx = x0 + 20; gx < x1 - 10; gx += 32) {
      const ox = gx + (Math.round((gy - innerY) / 34) % 2 ? 16 : 0);
      dot(c, ox, gy, 1.8, 'rgba(236,203,110,0.72)');
      c.strokeStyle = 'rgba(236,203,110,0.16)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(ox - 5, gy); c.lineTo(ox + 5, gy); c.moveTo(ox, gy - 5); c.lineTo(ox, gy + 5); c.stroke();
    }
  }
  c.restore();

  // 三开间 + 四根大理石柱
  const sideW = 12;
  const bayW = (bw - sideW * 2) / 3;
  // 三座幽深拱龛（叠在蓝底上略暗，使人物更清晰）
  for (let i = 0; i < 3; i += 1) {
    const bx0 = x0 + sideW + i * bayW; const bx1 = bx0 + bayW; const bc = (bx0 + bx1) / 2;
    c.beginPath();
    c.rect(bx0 + 4, 712, bayW - 8, 128);
    c.closePath(); c.fillStyle = 'rgba(9,28,52,0.50)'; c.fill();
    // 多叶尖拱金线
    c.beginPath(); archPath(c, bc, bayW - 12, 716, innerY + 12, 4);
    c.strokeStyle = MG.goldLight; c.lineWidth = 2.6; c.lineCap = 'round'; c.stroke();
    c.beginPath(); archPath(c, bc, bayW - 26, 716, innerY + 28, 4);
    c.strokeStyle = 'rgba(251,244,226,0.82)'; c.lineWidth = 1.4; c.stroke();
    // 拱顶垂饰
    c.beginPath(); c.moveTo(bc, innerY + 12); c.lineTo(bc, innerY + 22); c.strokeStyle = MG.goldLight; c.lineWidth = 1.5; c.stroke();
    dot(c, bc, innerY + 25, 3.0, MG.vermilion, MG.goldDark, 0.9);
    // 拱肩花
    rosette(c, bx0 + 8, innerY + 14, 5.6, { petal: MG.goldBright, petal2: MG.gold, center: MG.vermilion, line: MG.goldDark });
    rosette(c, bx1 - 8, innerY + 14, 5.6, { petal: MG.goldBright, petal2: MG.gold, center: MG.vermilion, line: MG.goldDark });
  }
  // 侧墩
  for (const sx of [x0, x1 - sideW]) {
    const cg = c.createLinearGradient(sx, 0, sx + sideW, 0);
    cg.addColorStop(0, '#fffaf0'); cg.addColorStop(0.55, '#f6efdd'); cg.addColorStop(1, '#d9c8a7');
    fillR(c, sx, innerY, sideW, yBase - innerY, cg);
    c.strokeStyle = 'rgba(128,96,56,0.8)'; c.lineWidth = 1.4; c.strokeRect(sx, innerY, sideW, yBase - innerY);
    fillR(c, sx - 2, innerY, sideW + 4, 8, '#fbf5e6');
    fillR(c, sx - 2, innerY, sideW + 4, 2.2, MG.gold);
    fillR(c, sx - 2, innerY + 8, sideW + 4, 3, 'rgba(201,154,51,0.8)');
    for (let yy = innerY + 24; yy < yBase - 16; yy += 26) { c.beginPath(); c.moveTo(sx + 3, yy); c.lineTo(sx + sideW - 3, yy); c.strokeStyle = 'rgba(128,96,56,0.25)'; c.lineWidth = 1; c.stroke(); }
  }
  // 两根内柱
  for (let i = 1; i <= 2; i += 1) {
    const cxp = x0 + sideW + i * bayW;
    const cw = 11;
    const cg = c.createLinearGradient(cxp - cw / 2, 0, cxp + cw / 2, 0);
    cg.addColorStop(0, '#fffaf0'); cg.addColorStop(0.5, '#f5edda'); cg.addColorStop(1, '#cfbd9d');
    fillR(c, cxp - cw / 2, innerY, cw, yBase - innerY, cg);
    c.strokeStyle = 'rgba(128,96,56,0.85)'; c.lineWidth = 1.3; c.strokeRect(cxp - cw / 2, innerY, cw, yBase - innerY);
    // 柱头与柱础
    fillR(c, cxp - cw / 2 - 4, innerY, cw + 8, 10, '#fbf5e6');
    fillR(c, cxp - cw / 2 - 4, innerY, cw + 8, 2.2, MG.gold);
    fillR(c, cxp - cw / 2 - 3, innerY + 10, cw + 6, 4, 'rgba(201,154,51,0.88)');
    fillR(c, cxp - cw / 2 - 4, yBase - 14, cw + 8, 14, '#f6eedb');
    fillR(c, cxp - cw / 2 - 4, yBase - 14, cw + 8, 2.4, MG.gold);
    c.strokeStyle = 'rgba(128,96,56,0.7)'; c.lineWidth = 1.2; c.strokeRect(cxp - cw / 2 - 4, yBase - 14, cw + 8, 14);
    // 柱身凹槽
    for (let k = -1; k <= 1; k += 1) { c.beginPath(); c.moveTo(cxp + k * 2.6, innerY + 18); c.lineTo(cxp + k * 2.6, yBase - 18); c.strokeStyle = 'rgba(128,96,56,0.18)'; c.lineWidth = 0.9; c.stroke(); }
  }
  // 柱间挂饰金链
  for (let i = 0; i < 3; i += 1) {
    const bc = x0 + sideW + (i + 0.5) * bayW;
    c.beginPath(); c.moveTo(bc - bayW * 0.3, innerY + 6); c.quadraticCurveTo(bc, innerY + 22, bc + bayW * 0.3, innerY + 6);
    c.strokeStyle = 'rgba(236,203,110,0.7)'; c.lineWidth = 1.4; c.setLineDash([2.2, 3.4]); c.stroke(); c.setLineDash([]);
  }
  // 地台
  fillR(c, x0 + 8, yBase - 8, bw - 16, 8, '#e7d8b9');
  fillR(c, x0 + 8, yBase - 8, bw - 16, 1.8, MG.gold);

  // 三位平视宾客（身影覆盖在拱龛前）
  const c0 = x0 + sideW + bayW * 0.5; const c1 = x0 + sideW + bayW * 1.5; const c2 = x0 + sideW + bayW * 2.5;
  drawCourtier(c, c0, yBase - 6, 150, {
    robe: MG.peacock, robeShade: '#0d4f48', sash: '#e4a43a', turban: '#e4a43a', turbanBand: MG.goldLight,
    beard: '#2f2119', pose: 'flower', skin: '#e9b68b', accent: '#e4a43a',
  });
  drawCourtLady(c, c1, yBase - 6, 146, { robe: '#c9536d', robeShade: '#973b53', blouse: '#1f7a66', veil: '#1f7a66' });
  drawCourtier(c, c2, yBase - 6, 152, {
    robe: '#f0e2c0', robeShade: '#d6c49c', sash: '#1e4f93', turban: '#1e6b53', turbanBand: MG.goldLight,
    beard: '#e8e1d4', pose: 'staff', skin: '#e3ae83', kalgiColor: '#f7ead0', accent: '#1e4f93',
  });
  // 柱脚小花盆
  for (const px of [x0 + 6, x1 - 6]) {
    c.beginPath(); c.moveTo(px - 7, yBase - 12); c.lineTo(px + 7, yBase - 12); c.lineTo(px + 5, yBase - 2); c.lineTo(px - 5, yBase - 2); c.closePath();
    c.fillStyle = MG.gold; c.fill(); c.strokeStyle = MG.goldDark; c.lineWidth = 1; c.stroke();
    rosette(c, px, yBase - 19, 6.4, { petal: MG.rose, petal2: '#f4c1cc', center: MG.goldBright, line: MG.goldDark });
    leaf(c, px - 3, yBase - 14, 8, 2.8, -2.4, MG.emerald, MG.goldDark, 0.7);
    leaf(c, px + 3, yBase - 14, 8, 2.8, -0.7, MG.emerald, MG.goldDark, 0.7);
  }
}

// ---------------------------------------------------------------------------
// 俯视高台（右）：穹顶小亭 + 俯视观者
// ---------------------------------------------------------------------------

function drawTerracePavilion(c, ax, showCaption = true) {
  const tx = ax + 684; // 高台中心 x
  const hw = 132;
  const dockY = 500; // 楼板顶面
  const wallTop = 500; const wallBot = 842;
  // 落影
  fillR(c, tx - 104, wallBot - 2, 212, 8, 'rgba(26,46,30,0.3)');
  // 台座墙身（大理石镶花）
  const mg = c.createLinearGradient(tx - 100, 0, tx + 100, 0);
  mg.addColorStop(0, '#fbf5e7'); mg.addColorStop(0.5, '#f4ecd8'); mg.addColorStop(1, '#ddccad');
  fillR(c, tx - 100, wallTop, 200, wallBot - wallTop, mg);
  c.strokeStyle = 'rgba(128,96,56,0.85)'; c.lineWidth = 1.8; c.strokeRect(tx - 100, wallTop, 200, wallBot - wallTop);
  // 墙裙板：三块竖构图嵌花
  for (let i = 0; i < 3; i += 1) {
    const px0 = tx - 88 + i * 60; const pw = 54;
    rrect(c, px0, 524, pw, 142, 8); c.strokeStyle = 'rgba(201,154,51,0.95)'; c.lineWidth = 1.8; c.stroke();
    rrect(c, px0 + 4, 528, pw - 8, 134, 6); c.strokeStyle = 'rgba(30,79,147,0.55)'; c.lineWidth = 1.1; c.stroke();
    // 竖花枝
    c.beginPath(); c.moveTo(px0 + pw / 2, 648); c.bezierCurveTo(px0 + pw / 2 - 12, 618, px0 + pw / 2 + 12, 594, px0 + pw / 2, 558);
    c.strokeStyle = MG.emerald; c.lineWidth = 2.6; c.stroke();
    leaf(c, px0 + pw / 2 - 2, 630, 20, 5.4, -0.8, MG.emerald, MG.goldDark, 0.8);
    leaf(c, px0 + pw / 2 + 2, 612, 19, 5.2, -2.35, MG.emeraldLight, MG.goldDark, 0.8);
    leaf(c, px0 + pw / 2 - 2, 592, 18, 5.0, -0.6, MG.emerald, MG.goldDark, 0.8);
    leaf(c, px0 + pw / 2 + 2, 572, 16, 4.6, -2.4, MG.emeraldLight, MG.goldDark, 0.8);
    rosette(c, px0 + pw / 2, 558, 12.5, { petal: i % 2 ? MG.vermilion : MG.goldLight, petal2: '#f4c1cc', center: MG.goldBright, line: MG.goldDark }, 8);
    lotusBud(c, px0 + pw / 2 - 12, 644, 4.4, MG.rose, MG.goldDark);
    lotusBud(c, px0 + pw / 2 + 12, 644, 4.4, MG.peacock, MG.goldDark);
    dot(c, px0 + pw / 2, 538.4, 2, MG.vermilion); dot(c, px0 + 10, 528 + 8, 1.6, MG.lapis); dot(c, px0 + pw - 10, 528 + 8, 1.6, MG.lapis);
  }
  // 下部横饰带
  fillR(c, tx - 100, 676, 200, 4, MG.gold);
  fillR(c, tx - 100, 682, 200, 1.4, 'rgba(128,96,56,0.7)');
  for (let i = 0; i < 3; i += 1) {
    rrect(c, tx - 88 + i * 60, 690, 54, 124, 8); c.strokeStyle = 'rgba(201,154,51,0.9)'; c.lineWidth = 1.6; c.stroke();
    rosette(c, tx - 61 + i * 60, 732, 13.5, { petal: [MG.rose, MG.lapisLight, MG.goldLight][i], petal2: MG.goldBright, center: MG.vermilion, line: MG.goldDark }, 8);
    for (const sx of [-1, 1]) { leaf(c, tx - 61 + i * 60 + sx * 14, 750, 16, 4.6, sx > 0 ? 0.5 : Math.PI - 0.5, MG.emerald, MG.goldDark, 0.8); leaf(c, tx - 61 + i * 60 + sx * 10, 770, 15, 4.2, sx > 0 ? 0.6 : Math.PI - 0.6, MG.emeraldLight, MG.goldDark, 0.8); }
    lotusBud(c, tx - 61 + i * 60, 792, 6.4, i % 2 ? MG.peacock : MG.vermilion, MG.goldDark);
  }
  // 基座
  fillR(c, tx - 108, 822, 216, 20, '#f6eedc');
  fillR(c, tx - 108, 822, 216, 3, MG.gold);
  c.strokeStyle = 'rgba(128,96,56,0.85)'; c.lineWidth = 1.6; c.strokeRect(tx - 108, 822, 216, 20);
  for (let i = 0; i < 14; i += 1) dot(c, tx - 96 + i * 15, 833, 2.1, i % 2 ? MG.vermilion : MG.lapis);

  // 楼板与栏台
  fillR(c, tx - 118, 486, 236, 14, '#f8f1e0');
  fillR(c, tx - 118, 486, 236, 2.6, MG.goldLight);
  fillR(c, tx - 118, 496, 236, 4, 'rgba(128,96,56,0.28)');
  c.strokeStyle = 'rgba(128,96,56,0.85)'; c.lineWidth = 1.6; c.strokeRect(tx - 118, 486, 236, 14);
  // 栏台下的牛腿挑檐
  for (const s of [-1, 1]) {
    c.beginPath(); c.moveTo(tx + s * 100, 500); c.quadraticCurveTo(tx + s * 96, 520, tx + s * 74, 526); c.lineTo(tx + s * 78, 504); c.closePath();
    c.fillStyle = '#e9dbbd'; c.fill(); c.strokeStyle = 'rgba(128,96,56,0.8)'; c.lineWidth = 1.4; c.stroke();
  }
  // 栏杆：镂空多叶拱石栏板
  fillR(c, tx - 114, 448, 228, 30, '#f4ecd9');
  const railG = c.createLinearGradient(0, 448, 0, 478);
  railG.addColorStop(0, 'rgba(255,250,238,0.9)'); railG.addColorStop(1, 'rgba(190,170,135,0.55)');
  fillR(c, tx - 114, 448, 228, 30, railG);
  for (let i = 0; i < 7; i += 1) {
    const acx = tx - 114 + (i + 0.5) * (228 / 7);
    c.beginPath(); archPath(c, acx, 106 / 7, 473, 455, 2); c.closePath();
    c.fillStyle = 'rgba(22,54,90,0.72)'; c.fill();
    c.strokeStyle = 'rgba(201,154,51,0.95)'; c.lineWidth = 1.3; c.stroke();
  }
  fillR(c, tx - 118, 442, 236, 8, '#fbf5e7');
  fillR(c, tx - 118, 442, 236, 2.6, MG.gold);
  fillR(c, tx - 118, 447, 236, 1.2, 'rgba(128,96,56,0.6)');
  c.strokeStyle = 'rgba(128,96,56,0.85)'; c.lineWidth = 1.4; c.strokeRect(tx - 118, 442, 236, 8);
  // 栏端小柱
  for (const s of [-1, 1]) {
    fillR(c, tx + s * 114 - 6, 432, 12, 16, '#fbf5e7'); c.strokeStyle = 'rgba(128,96,56,0.8)'; c.lineWidth = 1.2; c.strokeRect(tx + s * 114 - 6, 432, 12, 16);
    dot(c, tx + s * 114, 429, 4.4, MG.goldLight, MG.goldDark, 1);
  }

  // 亭内后屏：孔雀绿金格
  const backTop = 322; const backBot = 442;
  const bg = c.createLinearGradient(0, backTop, 0, backBot);
  bg.addColorStop(0, '#0c3f45'); bg.addColorStop(1, '#14585a');
  fillR(c, tx - 104, backTop, 208, backBot - backTop, bg);
  for (let gy = backTop + 12; gy < backBot - 4; gy += 22) {
    for (let gx = tx - 96; gx < tx + 100; gx += 22) {
      const ox = gx + (Math.round((gy - backTop) / 22) % 2 ? 11 : 0);
      dot(c, ox, gy, 1.5, 'rgba(236,203,110,0.52)');
    }
  }
  // 亭柱（左右）
  for (const s of [-1, 1]) {
    const px = tx + s * 104;
    fillR(c, px - 7, backTop, 14, 486 - backTop, '#f8f1df');
    c.strokeStyle = 'rgba(128,96,56,0.8)'; c.lineWidth = 1.4; c.strokeRect(px - 7, backTop, 14, 486 - backTop);
    fillR(c, px - 10, backTop, 20, 9, '#fbf5e7'); fillR(c, px - 10, backTop, 20, 2.2, MG.gold);
    fillR(c, px - 10, 478, 20, 8, '#fbf5e7'); fillR(c, px - 10, 478, 20, 2, MG.gold);
    for (let yy = backTop + 14; yy < 478; yy += 22) dot(c, px, yy, 1.6, 'rgba(201,154,51,0.7)');
  }
  // 屋檐楼板
  fillR(c, tx - 140, 300, 280, 18, '#fbf5e7');
  const eg = c.createLinearGradient(0, 300, 0, 318);
  eg.addColorStop(0, 'rgba(255,250,238,0.95)'); eg.addColorStop(1, 'rgba(208,188,152,0.6)');
  fillR(c, tx - 140, 300, 280, 18, eg);
  fillR(c, tx - 140, 300, 280, 2.8, MG.goldLight);
  fillR(c, tx - 140, 314.4, 280, 2.4, 'rgba(128,96,56,0.55)');
  c.strokeStyle = 'rgba(128,96,56,0.85)'; c.lineWidth = 1.6; c.strokeRect(tx - 140, 300, 280, 18);
  // 檐下小垂拱
  for (let i = 0; i < 13; i += 1) {
    const dx = tx - 132 + i * 22;
    c.beginPath(); c.arc(dx, 318, 8.4, 0, Math.PI); c.closePath(); c.fillStyle = '#f2e8d0'; c.fill(); c.strokeStyle = 'rgba(128,96,56,0.7)'; c.lineWidth = 1.1; c.stroke();
  }

  // 洋葱穹顶
  const drumY = 300; const dh = 118; const dw = 76; const apex = drumY - dh;
  // 鼓座
  fillR(c, tx - 62, drumY - 16, 124, 16, '#f4ecd9');
  const dg = c.createLinearGradient(tx - 62, 0, tx + 62, 0);
  dg.addColorStop(0, '#fffbf1'); dg.addColorStop(0.6, '#f4ecd9'); dg.addColorStop(1, '#d6c5a4');
  fillR(c, tx - 62, drumY - 16, 124, 16, dg);
  c.strokeStyle = 'rgba(128,96,56,0.85)'; c.lineWidth = 1.5; c.strokeRect(tx - 62, drumY - 16, 124, 16);
  fillR(c, tx - 62, drumY - 16, 124, 2.6, MG.gold);
  for (let i = 0; i < 7; i += 1) dot(c, tx - 51 + i * 17, drumY - 6, 2.3, i % 2 ? MG.lapis : MG.vermilion);
  // 穹顶本体
  c.beginPath();
  c.moveTo(tx - dw, drumY - 16);
  c.bezierCurveTo(tx - dw * 1.22, drumY - 16 - dh * 0.34, tx - dw * 0.98, drumY - 16 - dh * 0.62, tx - dw * 0.32, drumY - 16 - dh * 0.83);
  c.quadraticCurveTo(tx - dw * 0.08, drumY - 16 - dh * 0.94, tx, apex);
  c.quadraticCurveTo(tx + dw * 0.08, drumY - 16 - dh * 0.94, tx + dw * 0.32, drumY - 16 - dh * 0.83);
  c.bezierCurveTo(tx + dw * 0.98, drumY - 16 - dh * 0.62, tx + dw * 1.22, drumY - 16 - dh * 0.34, tx + dw, drumY - 16);
  c.closePath();
  const domG = c.createLinearGradient(tx - dw, apex + 40, tx + dw, apex + 60);
  domG.addColorStop(0, '#fffaf0'); domG.addColorStop(0.45, '#f6ead0'); domG.addColorStop(1, '#cdbb99');
  c.fillStyle = domG; c.fill(); c.strokeStyle = 'rgba(128,96,56,0.9)'; c.lineWidth = 1.8; c.stroke();
  // 穹顶金线藤蔓纹
  for (let i = -2; i <= 2; i += 1) {
    c.beginPath(); c.moveTo(tx + i * dw * 0.3, drumY - 16);
    c.quadraticCurveTo(tx + i * dw * 0.62, drumY - 16 - dh * 0.55, tx, apex + 5);
    c.strokeStyle = 'rgba(201,154,51,0.65)'; c.lineWidth = 1.5; c.stroke();
  }
  for (const [lvl, rr] of [[0.38, 46], [0.62, 30]]) {
    for (let i = -2; i <= 2; i += 1) {
      if (lvl === 0.38 && Math.abs(i) === 2) continue;
      rosette(c, tx + i * rr * 0.42, drumY - 16 - dh * lvl + Math.abs(i) * 5, 5.4, { petal: MG.goldLight, petal2: MG.goldBright, center: MG.vermilion, line: MG.goldDark }, 8);
    }
  }
  fillR(c, tx - dw * 0.98, drumY - 21, dw * 1.96, 6, MG.gold);
  c.strokeStyle = MG.goldDark; c.lineWidth = 1; c.strokeRect(tx - dw * 0.98, drumY - 21, dw * 1.96, 6);
  // 金顶饰
  dot(c, tx, apex - 4, 5.6, MG.goldLight, MG.goldDark, 1.3);
  c.beginPath(); c.moveTo(tx - 2.4, apex - 9); c.lineTo(tx, apex - 34); c.lineTo(tx + 2.4, apex - 9); c.closePath(); c.fillStyle = MG.goldLight; c.fill();
  dot(c, tx, apex - 22, 2.9, MG.goldBright, MG.goldDark, 0.8);
  c.beginPath(); c.arc(tx + 7, apex - 29, 6.2, Math.PI * 0.2, Math.PI * 1.25); c.strokeStyle = MG.gold; c.lineWidth = 2; c.stroke();
  // 屋檐两角小亭
  for (const s of [-1, 1]) {
    const chx = tx + s * 123; const chBase = 300;
    fillR(c, chx - 11, chBase - 12, 22, 12, '#f7efdd'); c.strokeStyle = 'rgba(128,96,56,0.8)'; c.lineWidth = 1.2; c.strokeRect(chx - 11, chBase - 12, 22, 12);
    c.beginPath(); c.moveTo(chx - 13, chBase - 12); c.quadraticCurveTo(chx - 12, chBase - 24, chx, chBase - 34); c.quadraticCurveTo(chx + 12, chBase - 24, chx + 13, chBase - 12); c.closePath();
    c.fillStyle = '#fbf5e7'; c.fill(); c.strokeStyle = 'rgba(128,96,56,0.85)'; c.lineWidth = 1.2; c.stroke();
    dot(c, chx, chBase - 37, 2.6, MG.goldLight, MG.goldDark, 0.8);
    for (let k = 0; k < 3; k += 1) dot(c, chx - 6 + k * 6, chBase - 6, 1.8, MG.lapis);
  }

  // 俯视观者（在高台栏杆之后、亭柱之前）
  drawTerraceViewer(c, tx - 42, 344, 1.02, {
    robe: '#b03a2d', accent: '#1e4f93', turban: '#1c7a68', turbanBand: MG.goldLight, turbanBand2: MG.gold,
    beard: '#33241a', pointing: true, skin: '#e8b58a',
  });
  drawTerraceViewer(c, tx + 42, 350, 0.99, {
    robe: '#6e2c58', accent: '#e4a43a', turban: '#e4a43a', turbanBand: '#8c2621', turbanBand2: MG.goldLight,
    beard: null, pointing: false, skin: '#eec29a',
  });
  // 题签「俯视 · 高台」（悬于穹顶上方）
  if (showCaption) {
    drawCaption(c, tx, 120, '俯视 · 高台', 138, 34, 19);
    // 从匾额到亭顶的细金线
    c.beginPath(); c.moveTo(tx, 137); c.lineTo(tx, apex - 38); c.strokeStyle = 'rgba(201,154,51,0.8)'; c.lineWidth = 1.4; c.setLineDash([3, 4]); c.stroke(); c.setLineDash([]);
  }
}

// ---------------------------------------------------------------------------
// 侧视近侍（右下）：持羽扇者 + 捧金盘者
// ---------------------------------------------------------------------------

function drawAttendants(c, ax, showCaption = true) {
  const fx = ax + 650; const fy = 846;
  // 地面浅影
  ellipse(c, fx + 40, fy + 1, 108, 6, 'rgba(40,30,16,0.18)');
  drawSideChauri(c, fx - 32, fy, 142, { robe: '#e0a03a', robeShade: '#b47a22', sash: '#1a6f64', turban: '#1a6f64', turbanBand: MG.goldLight, beard: '#3c2a1e', trousers: '#f2e7ca' });
  drawSideTrayBearer(c, fx + 56, fy, 136, { robe: '#1c6f8a', robeShade: '#124f65', sash: '#b5516e', veil: '#b5516e', dish: '#fbf4e2' });
  // 题签「侧视 · 近侍」
  if (showCaption) drawCaption(c, fx + 14, 672, '侧视 · 近侍', 138, 34, 19);
}

// ---------------------------------------------------------------------------
// 中景合成
// ---------------------------------------------------------------------------

export function paintMughalMid(c) {
  const x0 = GEO.x0; const x1 = GEO.x1;
  drawGardenGround(c);
  drawGardenWall(c);
  for (let k = -2; k <= 3; k += 1) {
    const ax = GEO.origin + k * GEO.tile;
    if (ax + 900 < x0 - 40 || ax > x1 + 40) continue;
    drawModuleGarden(c, k);
  }
  drawMughalRoad(c);
  for (let k = -2; k <= 3; k += 1) {
    const ax = GEO.origin + k * GEO.tile;
    if (ax + 900 < x0 - 40 || ax > x1 + 40) continue;
    // 三组视角题签只在“本色”模块出现：偶数折=平视回廊，奇数折=俯视高台+侧视近侍。
    // 这样在 local=3 的定格一屏中恰是：左「平视 · 回廊」、右上「俯视 · 高台」、右下「侧视 · 近侍」。
    const odd = Math.abs(k % 2) === 1;
    drawArcade(c, ax, !odd);
    drawTerracePavilion(c, ax, odd);
    drawAttendants(c, ax, odd);
  }
  // 上下金色花卉纹饰边框
  drawFloralBorder(c, x0, x1, 0, GEO.topBorder, 'mughal-border-top-1600', 0);
  drawFloralBorder(c, x0, x1, GEO.bottomBorder, 1000, 'mughal-border-bottom-1600', 1);
  // 镜头轻推出血：上下补满边框底色
  fillR(c, x0, -60, x1 - x0, 60, '#16365f');
  fillR(c, x0, 1000, x1 - x0, 60, '#123052');
  // 边框内侧金线
  fillR(c, x0, GEO.topBorder, x1 - x0, 4.4, MG.goldLight);
  fillR(c, x0, GEO.topBorder + 4.4, x1 - x0, 1.2, MG.goldDark);
  fillR(c, x0, GEO.bottomBorder - 4.4, x1 - x0, 4.4, MG.goldLight);
  fillR(c, x0, GEO.bottomBorder - 5.6, x1 - x0, 1.2, MG.goldDark);
}

// ---------------------------------------------------------------------------
// 动态目光金线：三组观者从不同视角一起注视居中前行的鹈鹕
// ---------------------------------------------------------------------------

function gaze(c, ax, ay, bx, by, lift, index = 0) {
  const mx = (ax + bx) / 2; const my = Math.min(ay, by) - lift;
  // 手工点线（不用 setLineDash，避免每帧创建大量虚线小段的光栅开销）
  c.fillStyle = 'rgba(201,154,51,0.66)';
  const N = 15;
  for (let i = 1; i < N; i += 1) {
    if (i % 2 === 0) continue;
    const t = i / N;
    const x = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * mx + t * t * bx;
    const y = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * my + t * t * by;
    c.beginPath(); c.arc(x, y, 1.75, 0, TAU); c.fill();
  }
  // 弧线中段的小箭头
  const t = 0.56;
  const px = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * mx + t * t * bx;
  const py = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * my + t * t * by;
  const dx = 2 * (1 - t) * (mx - ax) + 2 * t * (bx - mx);
  const dy = 2 * (1 - t) * (my - ay) + 2 * t * (by - my);
  const ang = Math.atan2(dy, dx);
  c.save(); c.translate(px, py); c.rotate(ang);
  c.beginPath(); c.moveTo(6, 0); c.lineTo(-4, -4.2); c.lineTo(-4, 4.2); c.closePath();
  c.fillStyle = 'rgba(201,154,51,0.92)'; c.fill();
  c.restore();
  // 起点小光点
  c.beginPath(); c.arc(ax, ay, 2.6, 0, TAU); c.fillStyle = 'rgba(236,203,110,0.95)'; c.fill();
}

export function drawMughalGazes(ctx, env) {
  if (!env || !env.heroWorld) return;
  const dx = Number.isFinite(env.dx) ? env.dx : 0;
  const hx = env.heroWorld.x; const hy = env.heroWorld.y;
  // 三条视线汇聚到主角周围（不完全同一点，避免机械感）
  const targets = {
    arcade: { x: hx - 70, y: hy - 300 },
    terrace: { x: hx + 8, y: hy - 360 },
    side: { x: hx + 46, y: hy - 180 },
  };
  const visible = (x) => (x + dx) > -60 && (x + dx) < 1450;
  ctx.save();
  for (let k = -2; k <= 3; k += 1) {
    const ax = GEO.origin + k * GEO.tile;
    const sx = ax + dx;
    if (sx < -1100 || sx > 2500) continue;
    // 回廊三位宾客的眼位（世界层）
    const x0 = ax + 84; const bw = 242; const bayW = (bw - 24) / 3;
    const eyesArc = [
      { x: x0 + 12 + bayW * 0.5 + 6, y: 842 - 6 - 150 * 0.88 },
      { x: x0 + 12 + bayW * 1.5 + 4, y: 842 - 6 - 146 * 0.88 },
      { x: x0 + 12 + bayW * 2.5 + 5, y: 842 - 6 - 152 * 0.88 },
    ];
    for (let i = 0; i < eyesArc.length; i += 1) if (visible(eyesArc[i].x)) gaze(ctx, eyesArc[i].x, eyesArc[i].y, targets.arcade.x, targets.arcade.y, 90 + i * 12);
    // 高台两位俯视者
    const tx = ax + 684;
    if (visible(tx - 40)) gaze(ctx, tx - 40, 344 + 37, targets.terrace.x, targets.terrace.y, 60);
    if (visible(tx + 40)) gaze(ctx, tx + 40, 350 + 37, targets.terrace.x, targets.terrace.y, 50);
    // 近侍二位
    if (visible(ax + 614)) gaze(ctx, ax + 650 - 36, 846 - 142 * 0.9, targets.side.x, targets.side.y, 40);
    if (visible(ax + 704)) gaze(ctx, ax + 650 + 54, 846 - 136 * 0.9, targets.side.x, targets.side.y, 52);
  }
  ctx.restore();
}
