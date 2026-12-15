/**
 * 版块 6 · 清明上河图 —— 私有界画画稿：绢本、虹桥、酒店民居、市井人物、舟船与汴水。
 * 全部随机量取自固定种子；缓存只依赖代码版本，与时间无关。
 */

import {
  TAU, clamp, lerp, smoothstep, hash2, noise1, seededRandom,
  tracePolyline, sampleCatmullRom, hexAlpha, mixColor, strokeInk,
} from '../kit/index.js';

export const QM = Object.freeze({
  silk: '#e4d2a8', silkLight: '#f0e2bd', silkDeep: '#d2ba8a', silkShade: '#b09564',
  ink: '#2a2118', inkDeep: '#1b150e', inkSoft: '#564634', inkFaint: '#857154',
  roof: '#4a4f4b', roofLight: '#77807a', roofDark: '#2c3231',
  roofWarm: '#5f5647', roofWarmLight: '#8a7e69',
  wood: '#a67646', woodDeep: '#77502f', woodLight: '#cfa470',
  stone: '#b8a989', stoneDeep: '#897a62',
  red: '#b04730', redLight: '#d38a68', cinnabar: '#a83727', ochre: '#c69557',
  indigo: '#5e7f8e', indigoDeep: '#3b5968', indigoLight: '#93adb5',
  green: '#7c9470', greenDeep: '#566e51', gamboge: '#d5ad55', gambogePale: '#ead39a',
  water: '#a3bcae', waterDeep: '#7ea39d', waterLight: '#d0e0d2',
  lantern: '#c64c31', paper: '#ecdfbf',
});

export const QM_VIEW = Object.freeze({ left: -388.89, right: 1388.89, top: 0, bottom: 1000 });
export const QM_EXT = Object.freeze({ x0: -400, x1: 1400, y0: 0, y1: 1000, scale: 1 });

// ---------------------------------------------------------------------------
// 虹桥桥面：世界坐标中隆起的拱形木桥（w∈[40,960]，桥顶 w=500，lift=86）
// ---------------------------------------------------------------------------

export const QM_BRIDGE = Object.freeze({ cx: 500, half: 300, lift: 120, left: 200, right: 800, deck: 24 });
export const QM_ROAD = 842;

export function qmBridgeLift(w) {
  const u = (w - QM_BRIDGE.cx) / QM_BRIDGE.half;
  if (Math.abs(u) >= 1) return 0;
  return QM_BRIDGE.lift * Math.pow(1 - u * u, 1.5);
}

export function qmRoadY(w) {
  return QM_ROAD - qmBridgeLift(w);
}

/** 拱桥拱腹下缘（桥面板 + 木拱梁厚度）。 */
export function qmArchBottom(w) {
  const u = clamp((w - QM_BRIDGE.cx) / QM_BRIDGE.half, -1, 1);
  const t = Math.sqrt(Math.max(0, 1 - u * u));
  return qmRoadY(w) + QM_BRIDGE.deck + 18 + 36 * t;
}

// ---------------------------------------------------------------------------
// 基础笔法
// ---------------------------------------------------------------------------

function rgba(r, g, b, a) { return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')'; }

export function line(ctx, pts, color, width, alpha = 1, smooth = false, closed = false, per = 6) {
  if (!pts || pts.length < 2) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  tracePolyline(ctx, smooth ? sampleCatmullRom(pts, per, closed) : pts, closed);
  ctx.stroke();
  ctx.restore();
}

export function fillPoly(ctx, pts, fill, alpha = 1, smooth = false, per = 6) {
  if (!pts || pts.length < 3) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath();
  if (smooth) tracePolyline(ctx, sampleCatmullRom(pts, per, true), true);
  else tracePolyline(ctx, pts, true);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

export function softBlob(ctx, cx, cy, rx, ry, color, alpha, mid = 0.56) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(Math.max(0.01, rx), Math.max(0.01, ry));
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, hexAlpha(color, alpha));
  g.addColorStop(mid, hexAlpha(color, alpha * 0.62));
  g.addColorStop(1, hexAlpha(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function rectFill(ctx, x, y, w, h, fill, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function dot(ctx, x, y, r, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function sealSquare(ctx, x, y, size, text, opts = {}) {
  const { fill = '#a83727', color = '#f6ecd3', font = '"Noto Serif SC","STZhongsong","SimSun",serif', fontSize = size * 0.6, vertical = true } = opts;
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath();
  const w = size * 0.04;
  ctx.moveTo(x + w, y);
  ctx.lineTo(x + size - w * 0.5, y + w * 0.5);
  ctx.lineTo(x + size, y + size - w);
  ctx.lineTo(x + size * 0.6, y + size);
  ctx.lineTo(x + w * 0.5, y + size - w * 0.3);
  ctx.lineTo(x, y + w * 1.4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = hexAlpha(color, 0.55);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x + size * 0.1, y + size * 0.1, size * 0.8, size * 0.8);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 ' + Math.round(fontSize) + 'px ' + font;
  const chars = text.split('');
  if (vertical && chars.length > 1) {
    for (let i = 0; i < chars.length; i += 1) ctx.fillText(chars[i], x + size / 2, y + size * (0.5 + (i - (chars.length - 1) / 2) * 0.68));
  } else {
    ctx.fillText(text, x + size / 2, y + size / 2 + 1);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 绢本底：泛黄、织纹、旧渍
// ---------------------------------------------------------------------------

function paintSilk(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, 1000);
  g.addColorStop(0, '#ecdbb4');
  g.addColorStop(0.32, '#e9d6ac');
  g.addColorStop(0.62, '#e1cb9c');
  g.addColorStop(0.86, '#d3b988');
  g.addColorStop(1, '#c8ae7c');
  ctx.fillStyle = g;
  ctx.fillRect(-410, 0, 1820, 1000);
  // 大块冷暖变化
  const rnd = seededRandom(8801);
  for (let i = 0; i < 34; i += 1) {
    const x = -400 + rnd() * 1800;
    const y = 30 + rnd() * 950;
    const rx = 100 + rnd() * 260;
    const ry = 40 + rnd() * 120;
    softBlob(ctx, x, y, rx, ry, rnd() > 0.45 ? '#f4e7c4' : '#b69563', 0.1 + rnd() * 0.12);
  }
  // 绢丝经纬
  ctx.save();
  ctx.lineWidth = 0.8;
  for (let y = 0; y < 1000; y += 3.2) {
    ctx.strokeStyle = 'rgba(122,94,52,' + (0.028 + (y % 2 === 0 ? 0.012 : 0)) + ')';
    ctx.beginPath();
    ctx.moveTo(-400, y);
    ctx.lineTo(1400, y);
    ctx.stroke();
  }
  for (let x = -400; x < 1400; x += 3.8) {
    ctx.strokeStyle = 'rgba(255,244,214,0.05)';
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1000);
    ctx.stroke();
  }
  ctx.restore();
  // 边缘做旧
  const l = ctx.createLinearGradient(-400, 0, -260, 0);
  l.addColorStop(0, 'rgba(110,78,40,0.26)');
  l.addColorStop(1, 'rgba(110,78,40,0)');
  ctx.fillStyle = l;
  ctx.fillRect(-400, 0, 140, 1000);
  const rr = ctx.createLinearGradient(1400, 0, 1260, 0);
  rr.addColorStop(0, 'rgba(110,78,40,0.28)');
  rr.addColorStop(1, 'rgba(110,78,40,0)');
  ctx.fillStyle = rr;
  ctx.fillRect(1260, 0, 140, 1000);
  const tt = ctx.createLinearGradient(0, 0, 0, 70);
  tt.addColorStop(0, 'rgba(110,78,40,0.22)');
  tt.addColorStop(1, 'rgba(110,78,40,0)');
  ctx.fillStyle = tt;
  ctx.fillRect(-400, 0, 1800, 70);
  // 旧渍霉点
  for (let i = 0; i < 70; i += 1) {
    const x = -380 + rnd() * 1750;
    const y = 20 + rnd() * 970;
    softBlob(ctx, x, y, 4 + rnd() * 16, 3 + rnd() * 9, rnd() > 0.5 ? '#9e7c50' : '#f6e9ca', 0.1 + rnd() * 0.12);
  }
}

// ---------------------------------------------------------------------------
// 远景：烟树、远楼、城郭淡影
// ---------------------------------------------------------------------------

function paintFarSkyline(ctx) {
  // 极远处：淡墨烟树、屋脊群、远塔与雾中城门楼 —— 远景的层次靠它们撑起。
  const rnd = seededRandom(8810);
  // 最远一线屋脊（y≈330..375，极淡）
  for (let i = 0; i < 30; i += 1) {
    const x = -390 + i * 60 + (rnd() - 0.5) * 22;
    const w = 30 + rnd() * 26;
    const y = 334 + rnd() * 42;
    const h = 12 + rnd() * 16;
    ctx.save();
    ctx.globalAlpha = 0.12 + rnd() * 0.08;
    ctx.fillStyle = '#7d6e58';
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.quadraticCurveTo(x - w * 0.2, y - h * 0.7, x - w * 0.24, y - h);
    ctx.lineTo(x + w * 0.24, y - h);
    ctx.quadraticCurveTo(x + w * 0.2, y - h * 0.7, x + w / 2, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - w * 0.32, y, w * 0.64, 16 + rnd() * 12);
    ctx.restore();
  }
  // 次远屋脊群（y≈398..448，比最远一线更实）
  for (let i = 0; i < 30; i += 1) {
    const x = -380 + i * 60 + (rnd() - 0.5) * 24;
    const w = 46 + rnd() * 38;
    const y = 398 + rnd() * 50;
    const h = 18 + rnd() * 18;
    ctx.save();
    ctx.globalAlpha = 0.2 + rnd() * 0.1;
    ctx.fillStyle = '#7d6e58';
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.quadraticCurveTo(x - w * 0.2, y - h * 0.7, x - w * 0.24, y - h);
    ctx.lineTo(x + w * 0.24, y - h);
    ctx.quadraticCurveTo(x + w * 0.2, y - h * 0.7, x + w / 2, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - w * 0.32, y, w * 0.64, 22 + rnd() * 12);
    ctx.restore();
  }

  // —— 雾中城门楼：远处的宋代城门与重檐城楼，淡墨设色 ——
  {
    const gx = 630;
    const gw = 236;
    ctx.save();
    ctx.globalAlpha = 0.68;
    const wallG = ctx.createLinearGradient(0, 350, 0, 482);
    wallG.addColorStop(0, '#c6b797');
    wallG.addColorStop(1, '#a39579');
    rectFill(ctx, gx - gw / 2, 352, gw, 130, wallG);
    for (let i = 0; i < 12; i += 1) rectFill(ctx, gx - gw / 2 + i * 19.6, 338, 12.4, 17, '#b9aa89');
    ctx.strokeStyle = 'rgba(92,78,56,0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let r = 0; r < 4; r += 1) { const yy = 376 + r * 24; ctx.moveTo(gx - gw / 2 + 3, yy); ctx.lineTo(gx + gw / 2 - 3, yy); }
    for (let i = 0; i < 10; i += 1) { const xx = gx - gw / 2 + 12 + i * 24; ctx.moveTo(xx, 372); ctx.lineTo(xx - 5, 380); ctx.moveTo(xx + 8, 398); ctx.lineTo(xx + 3, 406); ctx.moveTo(xx - 2, 424); ctx.lineTo(xx - 7, 432); }
    ctx.stroke();
    // 城门洞
    ctx.fillStyle = 'rgba(58,46,32,0.7)';
    ctx.beginPath();
    ctx.moveTo(gx - 23, 482);
    ctx.lineTo(gx - 23, 442);
    ctx.quadraticCurveTo(gx, 406, gx + 23, 442);
    ctx.lineTo(gx + 23, 482);
    ctx.closePath();
    ctx.fill();
    // 城楼身
    rectFill(ctx, gx - 80, 258, 160, 96, '#cbbf9e');
    for (let i = 0; i < 5; i += 1) rectFill(ctx, gx - 62 + i * 27, 282, 15, 44, 'rgba(64,54,38,0.62)');
    rectFill(ctx, gx - 88, 252, 176, 9, '#8d7a5a');
    drawHipRoof(ctx, gx, 256, 214, 46, { ridgeRatio: 0.42, color: '#7c7b69', light: '#98937c', dark: '#5a594c', eaveThick: 5 });
    // 上层阁身
    rectFill(ctx, gx - 58, 202, 116, 52, '#d0c4a4');
    for (let i = 0; i < 4; i += 1) rectFill(ctx, gx - 44 + i * 24, 216, 12, 26, 'rgba(64,54,38,0.58)');
    rectFill(ctx, gx - 66, 198, 132, 7, '#8d7a5a');
    drawHipRoof(ctx, gx, 205, 170, 58, { ridgeRatio: 0.4, color: '#73745f', light: '#8e8b73', dark: '#525346', eaveThick: 5 });
    ctx.restore();
  }

  // 远塔（虚构的汴京佛塔剪影）——远景中轴的镇物
  const drawDistantPagoda = (px, top, h, tiers, alpha) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#75664f';
    for (let t = 0; t < tiers; t += 1) {
      const y = top + (t / tiers) * h;
      const tw = 8 + t * 2.9;
      const bw = tw + 9;
      const bh = h / tiers * 0.52;
      ctx.beginPath();
      ctx.moveTo(px - bw, y + bh);
      ctx.quadraticCurveTo(px - tw, y + bh * 0.8, px - tw * 0.62, y);
      ctx.lineTo(px + tw * 0.62, y);
      ctx.quadraticCurveTo(px + tw, y + bh * 0.8, px + bw, y + bh);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(px - tw * 0.55, y + bh, tw * 1.1, bh * 0.5);
    }
    ctx.fillRect(px - 1.4, top - 26, 2.8, 28);
    ctx.restore();
  };
  drawDistantPagoda(822, 150, 200, 8, 0.32);
  drawDistantPagoda(196, 306, 160, 7, 0.26);
  drawDistantPagoda(1312, 166, 176, 7, 0.24);
  // 远树烟带
  for (let i = 0; i < 56; i += 1) {
    const x = -390 + rnd() * 1770;
    const y = 430 + rnd() * 70;
    softBlob(ctx, x, y, 22 + rnd() * 26, 12 + rnd() * 12, rnd() > 0.5 ? '#6f7d63' : '#7e8a6d', 0.15 + rnd() * 0.12);
    dot(ctx, x, y + 4, 1.6 + rnd() * 1.4, '#5a5a48', 0.3);
  }
  // 远天几点归鸟
  ctx.save();
  ctx.strokeStyle = 'rgba(74,64,48,0.5)';
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.6;
  for (const [bx, by, bs] of [[742, 122, 8], [770, 138, 6], [796, 112, 5], [480, 96, 7], [512, 118, 5], [322, 148, 6]]) {
    ctx.beginPath();
    ctx.moveTo(bx - bs, by - bs * 0.35);
    ctx.quadraticCurveTo(bx - bs * 0.35, by - bs * 0.6, bx, by);
    ctx.quadraticCurveTo(bx + bs * 0.35, by - bs * 0.6, bx + bs, by - bs * 0.3);
    ctx.stroke();
  }
  ctx.restore();
  // 淡淡云气横带
  softBlob(ctx, 500, 450, 900, 44, '#f3e8ca', 0.38);
  softBlob(ctx, 200, 300, 380, 46, '#f3e8ca', 0.28);
  softBlob(ctx, 1000, 280, 420, 50, '#f3e8ca', 0.24);
}

// ---------------------------------------------------------------------------
// 界画构件：屋顶、斗拱、窗棂、栏杆、匾额、灯笼、柳树
// ---------------------------------------------------------------------------

/**
 * 歇山/攒尖屋顶正面：举折凹曲面、瓦垄、瓦当檐口、正脊与鸱吻。
 * opts: { ridgeRatio, tiles, color, light, dark, eaveThick, ornaments }
 */
export function drawHipRoof(ctx, cx, eaveY, eaveW, roofH, opts = {}) {
  const {
    ridgeRatio = 0.42, color = QM.roof, light = QM.roofLight, dark = QM.roofDark,
    eaveThick = 6, fade = 0, alpha = 1,
  } = opts;
  const half = eaveW / 2;
  const rw = eaveW * ridgeRatio / 2;
  const topY = eaveY - roofH;
  const tipY = eaveY - eaveThick * 0.9;
  const sag = roofH * 0.06 + 3;
  ctx.save();
  ctx.globalAlpha *= alpha;
  // 主坡面
  const outline = [
    { x: cx - half - 7, y: tipY - 3 },
    { x: cx - half * 0.72, y: eaveY - roofH * 0.24 },
    { x: cx - rw, y: topY },
    { x: cx + rw, y: topY },
    { x: cx + half * 0.72, y: eaveY - roofH * 0.24 },
    { x: cx + half + 7, y: tipY - 3 },
    { x: cx + half * 0.55, y: eaveY + sag * 0.5 },
    { x: cx, y: eaveY + sag },
    { x: cx - half * 0.55, y: eaveY + sag * 0.5 },
  ];
  const g = ctx.createLinearGradient(0, topY, 0, eaveY + sag);
  g.addColorStop(0, dark);
  g.addColorStop(0.42, color);
  g.addColorStop(1, light);
  ctx.beginPath();
  tracePolyline(ctx, sampleCatmullRom(outline, 5, true), true);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  tracePolyline(ctx, sampleCatmullRom(outline, 5, true), true);
  ctx.clip();
  // 瓦垄
  const tileCount = Math.max(9, Math.round(eaveW / 10));
  for (let i = 0; i <= tileCount; i += 1) {
    const s = (i / tileCount) * 2 - 1;
    const rx = cx + s * rw;
    const ex = cx + s * half * 1.02;
    const ey = eaveY + sag * (1 - s * s) + eaveThick * 0.2;
    ctx.strokeStyle = i % 2 === 0 ? rgba(22, 26, 25, 0.55) : rgba(180, 190, 175, 0.2);
    ctx.lineWidth = i % 2 === 0 ? 1.5 : 1.0;
    ctx.beginPath();
    ctx.moveTo(rx, topY + 2);
    ctx.quadraticCurveTo(cx + s * (half * 0.68 + rw * 0.26), eaveY - roofH * 0.42, ex, ey);
    ctx.stroke();
  }
  // 横向瓦陇
  for (let k = 1; k <= 3; k += 1) {
    const tt = k / 4;
    ctx.strokeStyle = rgba(26, 30, 28, 0.24);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i <= 20; i += 1) {
      const s = (i / 20) * 2 - 1;
      const rx = cx + s * (rw + (half - rw) * tt);
      const yy = topY + (eaveY - topY) * tt + sag * (1 - s * s) * tt;
      if (i === 0) ctx.moveTo(rx, yy); else ctx.lineTo(rx, yy);
    }
    ctx.stroke();
  }
  // 侧面受光
  const sideG = ctx.createLinearGradient(cx - half, 0, cx + half, 0);
  sideG.addColorStop(0, 'rgba(255,242,210,0.2)');
  sideG.addColorStop(0.45, 'rgba(255,242,210,0)');
  sideG.addColorStop(1, 'rgba(12,16,18,0.24)');
  ctx.fillStyle = sideG;
  ctx.fillRect(cx - half - 10, topY - 6, eaveW + 20, roofH + 24);
  ctx.restore();
  // 檐口：厚边 + 瓦当
  ctx.strokeStyle = dark;
  ctx.lineWidth = eaveThick;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - half - 7, tipY - 3);
  ctx.quadraticCurveTo(cx - half * 0.55, eaveY + sag * 0.64, cx, eaveY + sag);
  ctx.quadraticCurveTo(cx + half * 0.55, eaveY + sag * 0.64, cx + half + 7, tipY - 3);
  ctx.stroke();
  ctx.strokeStyle = rgba(208, 190, 150, 0.5);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cx - half - 4, tipY - 5.4);
  ctx.quadraticCurveTo(cx - half * 0.55, eaveY + sag * 0.64 - 2.4, cx, eaveY + sag - 2.4);
  ctx.quadraticCurveTo(cx + half * 0.55, eaveY + sag * 0.64 - 2.4, cx + half + 4, tipY - 5.4);
  ctx.stroke();
  // 瓦当小圆点
  const beads = Math.max(8, Math.round(eaveW / 12));
  for (let i = 1; i < beads; i += 1) {
    const s = (i / beads) * 2 - 1;
    const bx = cx + s * (half + 2) * 0.985;
    const by = eaveY + sag * (1 - s * s) + eaveThick * 0.2;
    dot(ctx, bx, by + 1.5, 1.9, rgba(235, 220, 185, 0.55), 0.8);
  }
  // 正脊
  ctx.strokeStyle = dark;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - rw - 3, topY);
  ctx.lineTo(cx + rw + 3, topY);
  ctx.stroke();
  ctx.strokeStyle = rgba(210, 195, 158, 0.4);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx - rw, topY - 2.6);
  ctx.lineTo(cx + rw, topY - 2.6);
  ctx.stroke();
  // 鸱吻
  for (const side of [-1, 1]) {
    const bx = cx + side * (rw + 2);
    ctx.save();
    ctx.strokeStyle = dark;
    ctx.fillStyle = dark;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, topY);
    ctx.quadraticCurveTo(bx + side * 10, topY - 2, bx + side * 13, topY - 16);
    ctx.quadraticCurveTo(bx + side * 4, topY - 12, bx + side * 2, topY - 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(bx + side * 11, topY - 15);
    ctx.quadraticCurveTo(bx + side * 2, topY - 22, bx - side * 4, topY - 12);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** 腰檐 / 裙檐：贴墙的浅出檐，两端起翘。 */
export function drawSkirtEave(ctx, cx, eaveY, eaveW, h, opts = {}) {
  const { color = QM.roof, light = QM.roofLight, dark = QM.roofDark, tile = true } = opts;
  const half = eaveW / 2;
  const topW = eaveW * 0.86;
  const g = ctx.createLinearGradient(0, eaveY - h, 0, eaveY + 3);
  g.addColorStop(0, dark);
  g.addColorStop(0.6, color);
  g.addColorStop(1, light);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - half - 6, eaveY - 6);
  ctx.quadraticCurveTo(cx - half * 0.92, eaveY - h * 0.5, cx - topW / 2, eaveY - h);
  ctx.lineTo(cx + topW / 2, eaveY - h);
  ctx.quadraticCurveTo(cx + half * 0.92, eaveY - h * 0.5, cx + half + 6, eaveY - 6);
  ctx.quadraticCurveTo(cx + half * 0.5, eaveY + 3, cx, eaveY + 4);
  ctx.quadraticCurveTo(cx - half * 0.5, eaveY + 3, cx - half - 6, eaveY - 6);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  if (tile) {
    ctx.save();
    ctx.clip();
    const n = Math.max(8, Math.round(eaveW / 11));
    for (let i = 0; i <= n; i += 1) {
      const s = (i / n) * 2 - 1;
      ctx.strokeStyle = i % 2 === 0 ? rgba(20, 24, 22, 0.5) : rgba(190, 198, 182, 0.18);
      ctx.lineWidth = i % 2 === 0 ? 1.3 : 0.9;
      ctx.beginPath();
      ctx.moveTo(cx + s * topW / 2, eaveY - h + 1);
      ctx.quadraticCurveTo(cx + s * half * 0.7, eaveY - h * 0.5, cx + s * half * 0.99, eaveY + 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.strokeStyle = dark;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - half - 6, eaveY - 6);
  ctx.quadraticCurveTo(cx - half * 0.5, eaveY + 3, cx, eaveY + 4);
  ctx.quadraticCurveTo(cx + half * 0.5, eaveY + 3, cx + half + 6, eaveY - 6);
  ctx.stroke();
  ctx.restore();
}

/** 檐下一排简化的斗拱与椽头。 */
export function drawBrackets(ctx, cx, y, w, opts = {}) {
  const { color = QM.woodDeep, accent = '#e2cd9c', count = 9, size = 6 } = opts;
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const px = cx - w / 2 + (i + 0.5) / count * w;
    ctx.fillStyle = color;
    ctx.fillRect(px - size * 0.9, y, size * 1.8, size * 0.7);
    ctx.fillRect(px - size * 0.45, y + size * 0.7, size * 0.9, size * 0.9);
    ctx.fillStyle = accent;
    ctx.fillRect(px - size * 0.65, y - size * 0.25, size * 1.3, size * 0.36);
    ctx.fillStyle = color;
    ctx.fillRect(px - size * 1.1, y + size * 0.25, size * 0.5, size * 0.33);
    ctx.fillRect(px + size * 0.6, y + size * 0.25, size * 0.5, size * 0.33);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 界画立面：窗棂、栏杆、匾额、幌子、灯笼
// ---------------------------------------------------------------------------

export function latticeWindow(ctx, x, y, w, h, o = {}) {
  const frame = o.frame || QM.woodDeep;
  const bg = o.bg || '#4d3d29';
  ctx.save();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, o.bgTop || '#6f583c');
  g.addColorStop(1, bg);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  softBlob(ctx, x + w / 2, y + h * 0.48, w * 0.5, h * 0.5, '#e6c580', 0.18);
  // 棂条
  const vCount = Math.max(2, Math.round(w / 11));
  const hCount = Math.max(2, Math.round(h / 13));
  ctx.strokeStyle = o.bar || '#b6905c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 1; i < vCount; i += 1) {
    const px = x + (i / vCount) * w;
    ctx.moveTo(px, y + 2);
    ctx.lineTo(px, y + h - 2);
  }
  for (let j = 1; j < hCount; j += 1) {
    const py = y + (j / hCount) * h;
    ctx.moveTo(x + 2, py);
    ctx.lineTo(x + w - 2, py);
  }
  ctx.stroke();
  // 中心小方胜纹
  if (w > 30 && h > 24 && o.motif !== false) {
    const mx = x + w / 2;
    const my = y + h / 2;
    const r = Math.min(w, h) * 0.2;
    ctx.strokeStyle = o.bar || '#c09a63';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(mx, my - r);
    ctx.lineTo(mx + r, my);
    ctx.lineTo(mx, my + r);
    ctx.lineTo(mx - r, my);
    ctx.closePath();
    ctx.stroke();
  }
  // 窗框
  ctx.strokeStyle = frame;
  ctx.lineWidth = o.frameWidth || 3.4;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(240,215,165,0.42)';
  ctx.lineWidth = 1.1;
  ctx.strokeRect(x + 2.4, y + 2.4, w - 4.8, h - 4.8);
  ctx.restore();
}

export function post(ctx, x, yTop, yBot, w = 7, color = QM.wood, o = {}) {
  const hl = o.hl || 'rgba(255,236,196,0.34)';
  ctx.save();
  rectFill(ctx, x - w / 2, yTop, w, yBot - yTop, color);
  rectFill(ctx, x - w / 2, yTop, Math.max(1.2, w * 0.3), yBot - yTop, hl);
  line(ctx, [{ x: x - w / 2, y: yTop }, { x: x - w / 2, y: yBot }], QM.inkDeep, 1.3, 0.72);
  line(ctx, [{ x: x + w / 2, y: yTop }, { x: x + w / 2, y: yBot }], QM.inkDeep, 1.3, 0.72);
  ctx.restore();
}

export function balconyRail(ctx, x0, x1, yBase, h, o = {}) {
  const step = o.step || 18;
  const color = o.color || QM.woodDeep;
  ctx.save();
  // 上扶手
  rectFill(ctx, x0, yBase - h, x1 - x0, 4.6, color);
  line(ctx, [{ x: x0, y: yBase - h + 0.6 }, { x: x1, y: yBase - h + 0.6 }], 'rgba(245,220,170,0.4)', 1.2, 0.8);
  rectFill(ctx, x0, yBase - h * 0.55, x1 - x0, 2.8, color);
  rectFill(ctx, x0, yBase - 3, x1 - x0, 3.2, color);
  const n = Math.max(2, Math.round((x1 - x0) / step));
  for (let i = 0; i <= n; i += 1) {
    const px = x0 + (i / n) * (x1 - x0);
    const major = i % 4 === 0;
    ctx.strokeStyle = major ? color : 'rgba(92,66,40,0.9)';
    ctx.lineWidth = major ? 3.0 : 1.5;
    ctx.beginPath();
    ctx.moveTo(px, yBase - h + 2);
    ctx.lineTo(px, yBase);
    ctx.stroke();
    if (major) {
      dot(ctx, px, yBase - h - 3.2, 3.2, color, 0.95);
      dot(ctx, px, yBase - h - 4.2, 1.2, 'rgba(245,220,170,0.55)', 0.9);
    }
  }
  // 栏板花纹：简化的万字回折
  ctx.strokeStyle = 'rgba(92,66,40,0.75)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < n; i += 1) {
    if (i % 2 === 1) continue;
    const ax = x0 + (i / n) * (x1 - x0) + 3;
    const bx = x0 + ((i + 1) / n) * (x1 - x0) - 3;
    const my = yBase - h * 0.32;
    ctx.moveTo(ax, my);
    ctx.lineTo(ax + 4, my);
    ctx.lineTo(ax + 4, my - 4);
    ctx.lineTo(ax + 8, my - 4);
    ctx.moveTo(bx, my);
    ctx.lineTo(bx - 4, my);
    ctx.lineTo(bx - 4, my + 4);
    ctx.lineTo(bx - 8, my + 4);
  }
  ctx.stroke();
  ctx.restore();
}

export function plaque(ctx, cx, cy, w, h, text, o = {}) {
  const fill = o.fill || '#2f2a20';
  const gold = o.gold || '#e2c27c';
  ctx.save();
  rectFill(ctx, cx - w / 2 - 2, cy - h / 2 + 2, w + 4, h, 'rgba(20,14,8,0.3)');
  rectFill(ctx, cx - w / 2, cy - h / 2, w, h, fill);
  ctx.strokeStyle = gold;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(cx - w / 2 + 1.5, cy - h / 2 + 1.5, w - 3, h - 3);
  ctx.strokeStyle = 'rgba(226,194,124,0.36)';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - w / 2 + 4, cy - h / 2 + 4, w - 8, h - 8);
  ctx.fillStyle = gold;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const size = o.size || Math.round(h * 0.6);
  ctx.font = '700 ' + size + 'px ' + '"Noto Serif SC","STZhongsong","KaiTi","SimSun",serif';
  try { ctx.letterSpacing = (o.spacing === undefined ? Math.max(1, size * 0.06) : o.spacing) + 'px'; } catch (err) { /* */ }
  ctx.fillText(text, cx + (o.spacing || 1.2) * 0.5, cy + 1);
  try { ctx.letterSpacing = '0px'; } catch (err) { /* */ }
  ctx.restore();
}

export function hangingBanner(ctx, x, yTop, yBot, w, text, o = {}) {
  const cloth = o.cloth || '#efe3c4';
  const edge = o.edge || QM.indigoDeep;
  const ink = o.ink || '#2b2a22';
  const cx = x + w / 2;
  const h = yBot - yTop;
  ctx.save();
  // 挂杆
  rectFill(ctx, x - 5, yTop - 3, w + 10, 4.5, QM.woodDeep);
  line(ctx, [{ x: x - 4, y: yTop - 5 }, { x: x - 4, y: yTop + 7 }], QM.ink, 2, 0.8);
  line(ctx, [{ x: x + w + 4, y: yTop - 5 }, { x: x + w + 4, y: yTop + 7 }], QM.ink, 2, 0.8);
  // 旗面（下摆燕尾）
  const pts = [
    { x, y: yTop + 1 }, { x: x + w, y: yTop + 1 }, { x: x + w, y: yBot - 10 },
    { x: x + w * 0.72, y: yBot }, { x: x + w / 2, y: yBot - 12 }, { x: x + w * 0.28, y: yBot },
    { x, y: yBot - 10 },
  ];
  fillPoly(ctx, pts, cloth, 0.96, false);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  tracePolyline(ctx, pts, true);
  ctx.stroke();
  // 边缘细饰
  line(ctx, [{ x: x + 3.2, y: yTop + 5 }, { x: x + 3.2, y: yBot - 13 }], edge, 1.2, 0.8);
  line(ctx, [{ x: x + w - 3.2, y: yTop + 5 }, { x: x + w - 3.2, y: yBot - 13 }], edge, 1.2, 0.8);
  // 竖排文字
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = text.split('');
  const step = Math.min(w * 0.82, (h - 24) / Math.max(1, chars.length) * 0.86);
  const size = Math.round(Math.min(w * 0.68, step * 0.86));
  ctx.font = '700 ' + size + 'px ' + '"Noto Serif SC","STZhongsong","KaiTi","SimSun",serif';
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cx, yTop + 12 + step * (i + 0.5) + (h - 24 - step * chars.length) * 0.12);
  }
  ctx.restore();
}

export function lantern(ctx, x, y, r = 8, o = {}) {
  const col = o.color || QM.lantern;
  ctx.save();
  if (o.hang !== false) {
    line(ctx, [{ x, y: y - r - 12 }, { x, y: y - r }], QM.inkDeep, 1.3, 0.8);
  }
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r * 1.3);
  g.addColorStop(0, '#f2b06e');
  g.addColorStop(0.5, col);
  g.addColorStop(1, '#8c2a1c');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 1.12, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#6f2418';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  rectFill(ctx, x - r * 0.55, y - r * 1.2, r * 1.1, r * 0.34, '#3a2b1c');
  rectFill(ctx, x - r * 0.55, y + r * 0.92, r * 1.1, r * 0.3, '#3a2b1c');
  line(ctx, [{ x, y: y + r * 1.2 }, { x, y: y + r * 1.9 }], QM.gamboge, 2, 0.9);
  line(ctx, [{ x: x - 1.6, y: y - r * 0.5 }, { x: x - 1.6, y: y + r * 0.5 }], 'rgba(255,225,170,0.42)', 1.1, 0.8);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 柳树：老干斜出，千丝垂绿
// ---------------------------------------------------------------------------

export function drawWillow(ctx, x, baseY, h, seed, o = {}) {
  const rnd = seededRandom(seed);
  const lean = (o.lean === undefined ? (rnd() - 0.5) * 0.7 : o.lean);
  const alpha = o.alpha === undefined ? 1 : o.alpha;
  const trunkCol = o.trunk || '#4d3a28';
  const leafA = o.leafA || '#5d7c50';
  const leafB = o.leafB || '#83a06a';
  ctx.save();
  ctx.globalAlpha *= alpha;
  // 树影
  softBlob(ctx, x + h * 0.08, baseY + 3, h * 0.36, h * 0.04, QM.inkDeep, 0.22);
  // 主干（三折）
  const tx = x + lean * h * 0.2;
  const trunk = [
    { x: x, y: baseY },
    { x: x + lean * h * 0.02, y: baseY - h * 0.18 },
    { x: x - lean * h * 0.04 + 5, y: baseY - h * 0.36 },
    { x: tx, y: baseY - h * 0.55 },
    { x: tx + lean * h * 0.08, y: baseY - h * 0.72 },
  ];
  strokeInk(ctx, sampleCatmullRom(trunk, 6, false), { seed: seed + 2, width: Math.max(5, h * 0.035), color: trunkCol, alpha: 0.92, jitter: 1.3, pressure: 0.24, taperIn: 0.04, taperOut: 0.2, minWidth: 0.3 });
  // 树皮纹
  ctx.strokeStyle = 'rgba(30,22,14,0.45)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const t = 0.1 + i * 0.1;
    const p = sampleCatmullRom(trunk, 6, false)[Math.floor(t * 30)];
    if (p) { ctx.moveTo(p.x - 4, p.y); ctx.quadraticCurveTo(p.x + 2, p.y - 7, p.x + 5, p.y - 2); }
  }
  ctx.stroke();
  // 主枝
  const fork = trunk[trunk.length - 2];
  const branches = [];
  const nb = 4 + Math.floor(rnd() * 2);
  for (let i = 0; i < nb; i += 1) {
    const side = i % 2 === 0 ? 1 : -1;
    const fx = fork.x + (rnd() - 0.5) * h * 0.12;
    const fy = baseY - h * (0.58 + rnd() * 0.2);
    const ex = fx + side * h * (0.16 + rnd() * 0.2);
    const ey = fy - h * (0.08 + rnd() * 0.12);
    const pts = [{ x: fx, y: fy }, { x: (fx + ex) / 2, y: fy - h * 0.05 - rnd() * 8 }, { x: ex, y: ey }];
    strokeInk(ctx, pts, { seed: seed + 20 + i, width: Math.max(2.4, h * 0.014), color: trunkCol, alpha: 0.86, jitter: 1.0, pressure: 0.2, taperIn: 0.05, taperOut: 0.3, minWidth: 0.25 });
    branches.push({ x: ex, y: ey, side });
  }
  // 垂丝：自各枝头及干顶洒落
  const anchors = branches.concat([{ x: tx + lean * h * 0.08, y: baseY - h * 0.74, side: lean >= 0 ? 1 : -1 }]);
  const strandCount = o.strands || 40;
  ctx.save();
  // 柳烟：枝头先染一团淡绿，使垂丝有层次不似雨帘
  for (const a of anchors) {
    softBlob(ctx, a.x + a.side * h * 0.04, a.y + h * 0.02, h * 0.15, h * 0.075, leafB, 0.22);
    softBlob(ctx, a.x - a.side * h * 0.02, a.y - h * 0.03, h * 0.1, h * 0.05, leafA, 0.2);
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < strandCount; i += 1) {
    const a = anchors[Math.floor(rnd() * anchors.length)];
    const spread = h * (0.15 + rnd() * 0.22);
    const dx = (rnd() - 0.5) * 2 * spread + a.side * h * 0.04;
    const topY = a.y + (rnd() - 0.5) * h * 0.12;
    const len = h * (0.28 + rnd() * 0.44);
    const sway = Math.sin(rnd() * 6.28) * h * 0.04;
    const pts = [];
    for (let k = 0; k <= 6; k += 1) {
      const t = k / 6;
      pts.push({ x: a.x + dx * t + sway * t * t, y: topY + len * t });
    }
    ctx.strokeStyle = hexAlpha(i % 3 === 0 ? leafB : leafA, 0.46 + rnd() * 0.3);
    ctx.lineWidth = 1.15 + rnd() * 0.9;
    ctx.beginPath();
    const sp = sampleCatmullRom(pts, 4, false);
    tracePolyline(ctx, sp, false);
    ctx.stroke();
    // 柳叶：沿丝短划
    const leaves = 6 + Math.floor(rnd() * 5);
    ctx.fillStyle = hexAlpha(i % 2 === 0 ? leafA : leafB, 0.52 + rnd() * 0.32);
    for (let k = 0; k < leaves; k += 1) {
      const tt = 0.12 + rnd() * 0.84;
      const p = sp[Math.min(sp.length - 1, Math.floor(tt * (sp.length - 1)))];
      ctx.save();
      ctx.translate(p.x + (rnd() - 0.5) * 5, p.y);
      ctx.rotate((rnd() - 0.5) * 1.0 + (rnd() > 0.5 ? 0.5 : -0.5));
      ctx.beginPath();
      ctx.ellipse(0, 0, 1.5 + rnd() * 1.4, 4.8 + rnd() * 3.8, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 人物：细笔界画小人（静态市井与动态桥上围观者共用）
// ---------------------------------------------------------------------------

const QM_ROBES = {
  red: ['#cb8a65', '#a5573b'], indigo: ['#91a7ac', '#5d7b87'], ochre: ['#d8bb83', '#a98c54'],
  green: ['#a9b79a', '#768b6b'], ivory: ['#f1e6ca', '#c8b590'], blue: ['#a1b4c0', '#6e8998'],
  plum: ['#c79b98', '#9d6e6e'], ink: ['#8d8778', '#5f5a4d'], yellow: ['#e1c785', '#b89c5c'],
};

export function drawQingmingFigure(ctx, x, footY, h, o = {}) {
  const rnd = seededRandom(o.seed || 1);
  const fx = o.facing === -1 ? -1 : 1;
  const rob = QM_ROBES[o.robe || 'indigo'] || QM_ROBES.indigo;
  const lw = Math.max(1.3, h * 0.026);
  const shoulderY = footY - h * 0.69;
  const sway = o.lean || 0;
  ctx.save();
  if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
  // 地面淡影
  if (o.shadow !== false) softBlob(ctx, x, footY + 1.5, h * 0.36, h * 0.05, QM.inkDeep, 0.25);
  // 袍身
  const body = [
    { x: x - h * 0.105 - fx * h * 0.02 + sway * h * 0.2, y: shoulderY },
    { x: x + h * 0.12 - fx * h * 0.02 + sway * h * 0.2, y: shoulderY + h * 0.008 },
    { x: x + h * 0.15 + sway * h * 0.06, y: footY - h * 0.42 },
    { x: x + h * 0.25 + fx * h * 0.035, y: footY - h * 0.03 },
    { x: x + h * 0.16 + fx * h * 0.04, y: footY + h * 0.012 },
    { x: x - h * 0.12 + fx * h * 0.02, y: footY + h * 0.006 },
    { x: x - h * 0.225, y: footY - h * 0.04 },
    { x: x - h * 0.14 + sway * h * 0.1, y: footY - h * 0.44 },
  ];
  ctx.beginPath();
  tracePolyline(ctx, sampleCatmullRom(body, 6, true), true);
  const g = ctx.createLinearGradient(x - h * 0.2, shoulderY, x + h * 0.2, footY);
  g.addColorStop(0, o.light || rob[0]);
  g.addColorStop(1, o.dark || rob[1]);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.85);
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 衣褶
  ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.42);
  ctx.lineWidth = Math.max(1.0, h * 0.013);
  ctx.beginPath();
  ctx.moveTo(x - h * 0.04, footY - h * 0.42);
  ctx.quadraticCurveTo(x - h * 0.10 + fx * h * 0.02, footY - h * 0.24, x - h * 0.135, footY - h * 0.06);
  ctx.moveTo(x + h * 0.05, footY - h * 0.4);
  ctx.quadraticCurveTo(x + h * 0.11, footY - h * 0.22, x + h * 0.155, footY - h * 0.06);
  ctx.moveTo(x + fx * h * 0.02, footY - h * 0.62);
  ctx.quadraticCurveTo(x + fx * h * 0.06, footY - h * 0.5, x + fx * h * 0.045, footY - h * 0.42);
  ctx.stroke();
  // 腰带
  ctx.strokeStyle = o.accent || QM.red;
  ctx.lineWidth = Math.max(1.7, h * 0.03);
  ctx.beginPath();
  ctx.moveTo(x - h * 0.145, footY - h * 0.43);
  ctx.lineTo(x + h * 0.15, footY - h * 0.44);
  ctx.stroke();
  // 鞋
  dot(ctx, x - h * 0.1 + fx * h * 0.05, footY + h * 0.012, h * 0.034, '#2e2418', 0.9);
  dot(ctx, x + h * 0.11 + fx * h * 0.05, footY + h * 0.014, h * 0.034, '#2e2418', 0.9);
  // 头
  const hx = x + fx * h * 0.036 + sway * h * 0.3;
  const hy = shoulderY - h * 0.1;
  const hr = h * 0.088;
  ctx.beginPath();
  ctx.ellipse(hx, hy, hr * 0.95, hr * 1.04, 0, 0, TAU);
  ctx.fillStyle = o.skin || '#eed6b0';
  ctx.fill();
  ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.85);
  ctx.lineWidth = lw;
  ctx.stroke();
  // 五官：侧面一点眼与鼻
  dot(ctx, hx + fx * h * 0.032, hy - h * 0.008, Math.max(0.9, h * (o.wideEye ? 0.016 : 0.011)), QM.inkDeep, 0.95);
  if (o.wideEye) {
    ctx.strokeStyle = QM.inkDeep;
    ctx.lineWidth = Math.max(0.9, h * 0.011);
    ctx.beginPath();
    ctx.arc(hx + fx * h * 0.032, hy - h * 0.008, h * 0.022, 0, TAU);
    ctx.stroke();
  }
  // 嘴
  if (o.mouthOpen) {
    dot(ctx, hx + fx * h * 0.03, hy + h * 0.045, h * 0.02, '#5a2b1f', 0.9);
  } else {
    line(ctx, [{ x: hx + fx * h * 0.012, y: hy + h * 0.043 }, { x: hx + fx * h * 0.05, y: hy + h * 0.04 }], QM.inkDeep, Math.max(0.9, h * 0.012), 0.62);
  }
  // 耳
  dot(ctx, hx - fx * h * 0.07, hy + h * 0.01, h * 0.022, '#e5c79f', 0.9);
  // 须
  if (o.beard) {
    line(ctx, [{ x: hx + fx * h * 0.015, y: hy + h * 0.055 }, { x: hx + fx * h * 0.03, y: hy + h * 0.12 }, { x: hx + fx * h * 0.055, y: hy + h * 0.14 }], hexAlpha(QM.inkDeep, 0.68), Math.max(1.0, h * 0.015), 0.9, true);
  }
  // 头饰
  const hat = o.hat || 'cap';
  if (hat === 'straw') {
    ctx.beginPath();
    ctx.moveTo(hx - h * 0.19, hy - h * 0.04);
    ctx.quadraticCurveTo(hx, hy - h * 0.3, hx + h * 0.19, hy - h * 0.04);
    ctx.quadraticCurveTo(hx, hy - h * 0.085, hx - h * 0.19, hy - h * 0.04);
    ctx.closePath();
    ctx.fillStyle = o.hatColor || '#cdb071';
    ctx.fill();
    ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.82);
    ctx.lineWidth = lw;
    ctx.stroke();
    ctx.strokeStyle = hexAlpha(QM.ochre, 0.8);
    ctx.lineWidth = Math.max(0.8, h * 0.011);
    ctx.beginPath();
    ctx.moveTo(hx, hy - h * 0.2);
    ctx.lineTo(hx + h * 0.055, hy - h * 0.06);
    ctx.moveTo(hx, hy - h * 0.2);
    ctx.lineTo(hx - h * 0.055, hy - h * 0.06);
    ctx.stroke();
  } else if (hat === 'scholar') {
    ctx.fillStyle = '#2e3331';
    ctx.beginPath();
    ctx.ellipse(hx, hy - h * 0.07, h * 0.095, h * 0.05, 0, 0, TAU);
    ctx.fill();
    ctx.fillRect(hx - h * 0.065, hy - h * 0.13, h * 0.13, h * 0.065);
    ctx.beginPath();
    ctx.ellipse(hx - fx * h * 0.09, hy - h * 0.085, h * 0.055, h * 0.02, 0.3 * fx, 0, TAU);
    ctx.fill();
  } else if (hat === 'bun') {
    ctx.fillStyle = '#2e2e28';
    ctx.beginPath();
    ctx.arc(hx - fx * h * 0.02, hy - h * 0.105, h * 0.042, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(hx - fx * h * 0.01, hy - h * 0.065, h * 0.086, h * 0.038, 0, 0, TAU);
    ctx.fill();
  } else if (hat === 'cap') {
    ctx.fillStyle = o.hatColor || '#3a3830';
    ctx.beginPath();
    ctx.ellipse(hx - fx * h * 0.012, hy - h * 0.066, h * 0.09, h * 0.048, 0, Math.PI, TAU);
    ctx.fill();
    ctx.fillRect(hx - fx * h * 0.012 - h * 0.085, hy - h * 0.07, h * 0.17, h * 0.022);
  } else if (hat === 'headscarf') {
    ctx.fillStyle = o.hatColor || '#c6d0bd';
    ctx.beginPath();
    ctx.ellipse(hx - fx * h * 0.01, hy - h * 0.055, h * 0.098, h * 0.055, 0, Math.PI, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx - fx * h * 0.085, hy - h * 0.045);
    ctx.quadraticCurveTo(hx - fx * h * 0.15, hy + h * 0.04, hx - fx * h * 0.12, hy + h * 0.095);
    ctx.quadraticCurveTo(hx - fx * h * 0.07, hy + h * 0.02, hx - fx * h * 0.05, hy - h * 0.02);
    ctx.fill();
  }
  // 手臂
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const armMode = o.arm || 'none';
  if (armMode === 'point') {
    const raise = o.raise === undefined ? 0.7 : o.raise;
    const ex = x + fx * h * (0.2 + 0.14 * raise);
    const ey = footY - h * (0.6 + 0.16 * raise);
    const sleeve = [
      { x: x + fx * h * 0.06, y: footY - h * 0.63 },
      { x: x + fx * h * 0.19, y: footY - h * (0.62 + 0.05 * raise) },
      { x: ex, y: ey },
      { x: x + fx * h * 0.25, y: ey + h * 0.06 },
      { x: x + fx * h * 0.16, y: footY - h * 0.54 },
      { x: x + fx * h * 0.05, y: footY - h * 0.55 },
    ];
    fillPoly(ctx, sleeve, o.light || rob[0], 0.97, false);
    ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.85);
    ctx.lineWidth = lw;
    ctx.beginPath();
    tracePolyline(ctx, sleeve, true);
    ctx.stroke();
    dot(ctx, ex + fx * h * 0.02, ey - h * 0.005, h * 0.032, o.skin || '#eed6b0', 1);
    ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.8);
    ctx.lineWidth = Math.max(1.0, h * 0.014);
    ctx.stroke();
  } else if (armMode === 'staff') {
    line(ctx, [{ x: x + fx * h * 0.29, y: footY - h * 1.0 }, { x: x + fx * h * 0.23, y: footY + h * 0.005 }], '#4a3926', Math.max(2.0, h * 0.03), 0.94);
    ctx.strokeStyle = rob[1];
    ctx.lineWidth = h * 0.07;
    ctx.beginPath();
    ctx.moveTo(x + fx * h * 0.07, footY - h * 0.6);
    ctx.lineTo(x + fx * h * 0.23, footY - h * 0.66);
    ctx.stroke();
  } else if (armMode === 'bothUp') {
    for (const sd of [-1, 1]) {
      const ex = x + sd * h * 0.2;
      const ey = footY - h * 0.79;
      ctx.strokeStyle = rob[0];
      ctx.lineWidth = h * 0.08;
      ctx.beginPath();
      ctx.moveTo(x + sd * h * 0.08, footY - h * 0.62);
      ctx.quadraticCurveTo(x + sd * h * 0.2, footY - h * 0.68, ex, ey);
      ctx.stroke();
      dot(ctx, ex, ey, h * 0.032, o.skin || '#eed6b0', 0.95);
    }
  } else if (armMode === 'wave') {
    const wave = o.wave === undefined ? 0 : o.wave;
    const ex = x + fx * h * (0.26 + 0.05 * wave);
    const ey = footY - h * (0.76 + 0.06 * wave);
    ctx.strokeStyle = rob[0];
    ctx.lineWidth = h * 0.085;
    ctx.beginPath();
    ctx.moveTo(x + fx * h * 0.07, footY - h * 0.62);
    ctx.quadraticCurveTo(x + fx * h * 0.22, footY - h * 0.62, ex, ey);
    ctx.stroke();
    ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.8);
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(x + fx * h * 0.09, footY - h * 0.66);
    ctx.quadraticCurveTo(x + fx * h * 0.22, footY - h * 0.67, ex, ey + h * 0.025);
    ctx.stroke();
    dot(ctx, ex, ey, h * 0.032, o.skin || '#eed6b0', 0.95);
  } else if (armMode === 'fold') {
    ctx.strokeStyle = rob[1];
    ctx.lineWidth = h * 0.06;
    ctx.beginPath();
    ctx.moveTo(x - h * 0.1, footY - h * 0.57);
    ctx.quadraticCurveTo(x, footY - h * 0.49, x + h * 0.12, footY - h * 0.56);
    ctx.stroke();
  } else {
    ctx.strokeStyle = rob[1];
    ctx.lineWidth = h * 0.065;
    ctx.beginPath();
    ctx.moveTo(x + fx * h * 0.07, footY - h * 0.61);
    ctx.lineTo(x + fx * h * 0.145, footY - h * 0.42);
    ctx.stroke();
  }
  // 伞 / 担子等道具由调用方另画
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 多层楼阁立面：一间间铺面 / 窗棂、木柱、梁枋
// ---------------------------------------------------------------------------

function storyWall(ctx, x0, x1, yTop, yBot, o = {}) {
  const bays = o.bays || 5;
  const modes = o.modes || [];
  const wallA = o.wall || '#dcc79d';
  const wallB = o.wallShade || '#b89e70';
  const h = yBot - yTop;
  const g = ctx.createLinearGradient(0, yTop, 0, yBot);
  g.addColorStop(0, wallA);
  g.addColorStop(0.55, mixColor(wallA, wallB, 0.28));
  g.addColorStop(1, wallB);
  rectFill(ctx, x0, yTop, x1 - x0, h, g);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, yTop, x1 - x0, h);
  ctx.clip();
  const rnd = seededRandom(o.seed || 7001);
  for (let i = 0; i < 9; i += 1) {
    softBlob(ctx, x0 + rnd() * (x1 - x0), yTop + rnd() * h, 24 + rnd() * 36, 16 + rnd() * 26, rnd() > 0.55 ? '#f6ecd0' : '#a98f62', 0.08 + rnd() * 0.09);
  }
  ctx.restore();
  // 上下梁枋
  rectFill(ctx, x0, yTop, x1 - x0, 8, o.beam || QM.woodDeep);
  line(ctx, [{ x: x0, y: yTop + 1.2 }, { x: x1, y: yTop + 1.2 }], 'rgba(244,214,160,0.42)', 1.2, 0.8);
  rectFill(ctx, x0, yBot - 8, x1 - x0, 8, o.beam || QM.woodDeep);
  line(ctx, [{ x: x0, y: yBot - 7 }, { x: x1, y: yBot - 7 }], 'rgba(244,214,160,0.32)', 1.0, 0.7);
  // 柱
  const bw = (x1 - x0) / bays;
  for (let i = 0; i <= bays; i += 1) {
    const px = x0 + i * bw;
    post(ctx, px, yTop, yBot, 7.6, o.post || QM.woodDeep);
    rectFill(ctx, px - 5.6, yBot - 7, 11.2, 6, QM.stone, 0.9);
  }
  // 各间
  for (let i = 0; i < bays; i += 1) {
    const L = x0 + i * bw + 6;
    const R = x0 + (i + 1) * bw - 6;
    const W = R - L;
    const mode = modes[i] || o.mode || 'window';
    const cy = yTop + 8;
    const ch = h - 16;
    if (mode === 'window') {
      const wy = cy + ch * 0.16;
      const wh = ch * 0.6;
      latticeWindow(ctx, L + 4, wy, W - 8, wh, { frame: QM.woodDeep });
      rectFill(ctx, L + 4, wy + wh + 2.5, W - 8, 4, QM.woodDeep, 0.92);
      // 窗上短棂枋
      rectFill(ctx, L + 4, wy - 7, W - 8, 3.4, QM.woodDeep, 0.85);
    } else if (mode === 'door') {
      ctx.save();
      const dg = ctx.createLinearGradient(0, cy, 0, yBot - 8);
      dg.addColorStop(0, '#2f2518');
      dg.addColorStop(1, '#5f4a30');
      ctx.fillStyle = dg;
      ctx.fillRect(L + 7, cy + ch * 0.12, W - 14, ch * 0.88);
      ctx.restore();
      // 门帘半卷
      const cloth = o.doorCloth || QM.red;
      const clothY = cy + ch * 0.12;
      const clothH = ch * 0.3;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(L + 7, clothY);
      ctx.lineTo(R - 7, clothY);
      ctx.lineTo(R - 7, clothY + clothH * 0.55);
      ctx.quadraticCurveTo((L + R) / 2, clothY + clothH * 1.25, L + 7, clothY + clothH * 0.55);
      ctx.closePath();
      ctx.fillStyle = hexAlpha(cloth, 0.82);
      ctx.fill();
      ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.6);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
      // 门框
      line(ctx, [{ x: L + 6, y: cy + ch * 0.12 }, { x: L + 6, y: yBot - 9 }], QM.woodDeep, 2.6, 0.9);
      line(ctx, [{ x: R - 6, y: cy + ch * 0.12 }, { x: R - 6, y: yBot - 9 }], QM.woodDeep, 2.6, 0.9);
    } else if (mode === 'open') {
      const top = cy + ch * 0.2;
      ctx.save();
      const dg = ctx.createLinearGradient(0, top, 0, yBot - 8);
      dg.addColorStop(0, '#3c3020');
      dg.addColorStop(0.65, '#6b5335');
      dg.addColorStop(1, '#8a6d47');
      ctx.fillStyle = dg;
      ctx.fillRect(L + 2, top, W - 4, yBot - 8 - top);
      ctx.restore();
      // 货架
      for (let k = 0; k < 2; k += 1) {
        line(ctx, [{ x: L + 5, y: top + ch * 0.13 * (k + 1) + 4 }, { x: R - 5, y: top + ch * 0.13 * (k + 1) + 4 }], 'rgba(219,186,128,0.36)', 1.7, 0.8);
      }
      const rr = seededRandom((o.seed || 1) + i * 13);
      for (let k = 0; k < 5; k += 1) {
        const gx = L + 9 + rr() * (W - 22);
        const gy = top + ch * 0.13 * (1 + (k % 2)) + 1;
        const gr = 2.6 + rr() * 2.8;
        dot(ctx, gx, gy - gr, gr, ['#b87846', '#8a9c8e', '#d1b071', '#7a6a55', '#c58b54'][Math.floor(rr() * 5)], 0.9);
      }
      // 柜台
      const counterY = yBot - 8 - ch * 0.25;
      rectFill(ctx, L + 1, counterY, W - 2, ch * 0.25, '#96744a');
      rectFill(ctx, L + 1, counterY, W - 2, 4.4, '#c9a06a');
      line(ctx, [{ x: L + 1, y: counterY + 0.5 }, { x: R - 1, y: counterY + 0.5 }], QM.inkDeep, 1.5, 0.72);
      for (let k = 0; k < 4; k += 1) {
        const gx = L + 9 + rr() * (W - 20);
        const gr = 3 + rr() * 2.6;
        dot(ctx, gx, counterY - gr - 0.6, gr, ['#c58b54', '#8a9c8e', '#d1b071', '#9b5d43'][Math.floor(rr() * 4)], 0.95);
        dot(ctx, gx - gr * 0.3, counterY - gr - 0.6 - gr * 0.3, gr * 0.3, 'rgba(255,244,210,0.5)', 0.8);
      }
      if (o.lanterns && o.lanterns.indexOf(i) >= 0) lantern(ctx, (L + R) / 2, top + ch * 0.12, 7.2);
      // 铺面内的伙计淡影
      if (o.clerk && o.clerk.indexOf(i) >= 0) {
        const cxk = L + W * 0.68;
        dot(ctx, cxk, counterY - ch * 0.32, ch * 0.07, '#3d3325', 0.82);
        ctx.fillStyle = '#4f4330';
        ctx.beginPath();
        ctx.moveTo(cxk - ch * 0.09, counterY);
        ctx.lineTo(cxk - ch * 0.055, counterY - ch * 0.24);
        ctx.lineTo(cxk + ch * 0.06, counterY - ch * 0.24);
        ctx.lineTo(cxk + ch * 0.09, counterY);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // 木板壁
      for (let k = 0; k < 4; k += 1) {
        const px = L + 4 + (k * (W - 8)) / 4;
        line(ctx, [{ x: px, y: cy + 4 }, { x: px, y: yBot - 10 }], 'rgba(92,66,40,0.4)', 1.4, 0.8);
      }
    }
  }
  // 柱顶小斗
  for (let i = 0; i <= bays; i += 1) {
    const px = x0 + i * bw;
    rectFill(ctx, px - 5.5, yTop - 2.4, 11, 4.2, o.beam || QM.woodDeep);
  }
}

// ---- 建筑外景：望汴楼门前的彩楼欢门 ----

function drawCaiLou(ctx) {
  // 望汴楼门前彩楼欢门：彩帛缠扎的节日牌楼（原创虚构装饰）
  const x0 = 1018;
  const x1 = 1094;
  const topY = 548;
  const botY = 902;
  ctx.save();
  // 单层矮楼尺度：彩楼欢门 1.05×（高约 390，顶在檐下，立于望汴楼门前左侧）
  ctx.translate(920, 902);
  ctx.scale(1.05, 1.05);
  ctx.translate(-1056, -902);
  // 立柱
  for (const px of [x0, x1]) {
    rectFill(ctx, px - 3.4, topY, 6.8, botY - topY, QM.woodDeep);
    rectFill(ctx, px - 3.4, topY, 2.0, botY - topY, 'rgba(255,232,180,0.32)');
    line(ctx, [{ x: px + 3.4, y: topY }, { x: px + 3.4, y: botY }], QM.inkDeep, 1.3, 0.75);
  }
  // 横梁四层
  for (const yy of [topY, topY + 44, topY + 98, topY + 158]) {
    rectFill(ctx, x0 - 10, yy, x1 - x0 + 20, 6.4, QM.woodDeep);
    line(ctx, [{ x: x0 - 10, y: yy + 1 }, { x: x1 + 10, y: yy + 1 }], 'rgba(246,214,154,0.45)', 1.2, 0.8);
  }
  // 斜撑
  line(ctx, [{ x: x0 - 10, y: topY + 44 }, { x: x0 + 10, y: topY }], QM.woodDeep, 2.6, 0.9);
  line(ctx, [{ x: x1 + 10, y: topY + 44 }, { x: x1 - 10, y: topY }], QM.woodDeep, 2.6, 0.9);
  line(ctx, [{ x: x0 - 10, y: topY + 98 }, { x: x0 + 4, y: topY + 44 }], QM.woodDeep, 2.2, 0.86);
  line(ctx, [{ x: x1 + 10, y: topY + 98 }, { x: x1 - 4, y: topY + 44 }], QM.woodDeep, 2.2, 0.86);
  // 顶层花结与尖饰
  for (const kx of [x0, (x0 + x1) / 2, x1]) {
    dot(ctx, kx, topY - 4, 5.2, QM.red, 0.92);
    dot(ctx, kx - 1.4, topY - 5.4, 1.8, '#f4c98a', 0.85);
    line(ctx, [{ x: kx, y: topY - 8 }, { x: kx, y: topY - 24 }], QM.woodDeep, 2.4, 0.9);
    fillPoly(ctx, [{ x: kx, y: topY - 36 }, { x: kx + 7, y: topY - 25 }, { x: kx - 7, y: topY - 25 }], QM.gamboge, 0.92);
  }
  // 彩帛飘带（红、青、黄）
  const ribbons = [
    [x0 + 6, topY + 44, 5, 58, QM.red], [x0 + 16, topY + 44, 4.5, 78, QM.indigo], [x0 + 27, topY + 44, 4.5, 64, QM.gamboge],
    [x1 - 12, topY + 44, 6, 66, QM.red], [x1 - 24, topY + 44, 4.5, 82, QM.indigo], [x1 - 36, topY + 44, 4.5, 60, QM.gamboge],
    [(x0 + x1) / 2 - 8, topY + 6, 4.2, 34, QM.red], [(x0 + x1) / 2 + 8, topY + 6, 4.2, 34, QM.indigo],
  ];
  for (const [rx, ry, rw, rh, col] of ribbons) {
    ctx.fillStyle = hexAlpha(col, 0.86);
    ctx.beginPath();
    ctx.moveTo(rx - rw / 2, ry);
    ctx.lineTo(rx + rw / 2, ry);
    ctx.lineTo(rx + rw / 2 + 1, ry + rh * 0.72);
    ctx.lineTo(rx + rw * 0.2, ry + rh);
    ctx.lineTo(rx, ry + rh * 0.8);
    ctx.lineTo(rx - rw * 0.25, ry + rh);
    ctx.lineTo(rx - rw / 2 - 1, ry + rh * 0.7);
    ctx.closePath();
    ctx.fill();
  }
  // 横梁间的纸花团
  for (const yy of [topY + 44, topY + 98]) {
    for (let k = 0; k < 5; k += 1) {
      const fx = x0 + 6 + k * 16;
      dot(ctx, fx, yy - 3.4, 4.0, k % 2 === 0 ? QM.redLight : QM.gambogePale, 0.9);
      dot(ctx, fx, yy - 3.4, 1.6, QM.cinnabar, 0.9);
    }
  }
  // 两侧挂灯
  lantern(ctx, x0 - 8, topY + 74, 7.4); lantern(ctx, x1 + 8, topY + 74, 7.4);
  ctx.restore();
}

// ---- 楼阁总谱 ----

function drawBackRoofs(ctx) {
  // 更远处的屋脊淡影（在主楼之后填满天空层次）
  const backs = [
    { cx: 424, top: 300, w: 128, h: 46, bodyTop: 346, bodyBot: 520, alpha: 0.74 },
    { cx: 548, top: 328, w: 112, h: 40, bodyTop: 368, bodyBot: 540, alpha: 0.68 },
    { cx: 764, top: 358, w: 98, h: 34, bodyTop: 392, bodyBot: 560, alpha: 0.7 },
    { cx: 1018, top: 332, w: 120, h: 42, bodyTop: 374, bodyBot: 560, alpha: 0.72 },
    { cx: -4, top: 306, w: 100, h: 40, bodyTop: 344, bodyBot: 500, alpha: 0.66 },
    { cx: 1408, top: 290, w: 110, h: 44, bodyTop: 334, bodyBot: 520, alpha: 0.68 },
  ];
  for (const b of backs) {
    ctx.save();
    ctx.globalAlpha *= b.alpha;
    rectFill(ctx, b.cx - b.w * 0.34, b.bodyTop, b.w * 0.68, b.bodyBot - b.bodyTop, '#c7b48e');
    // 小窗影
    for (let k = 0; k < 3; k += 1) rectFill(ctx, b.cx - b.w * 0.24 + k * b.w * 0.19, b.bodyTop + 22, b.w * 0.11, 26, 'rgba(70,58,40,0.62)');
    drawHipRoof(ctx, b.cx, b.bodyTop + 3, b.w, b.h, { ridgeRatio: 0.36, color: '#6b6b5e', light: '#8c8b79', dark: '#4a4c44', eaveThick: 4 });
    ctx.restore();
  }
}

function drawJarShape(ctx, x, baseY, w, h, col, o = {}) {
  // 酒瓮 / 茶罐：鼓腹、短颈、釉色渐变 + 封口红布
  const g = ctx.createLinearGradient(x - w * 0.5, 0, x + w * 0.5, 0);
  g.addColorStop(0, '#f3e2bf');
  g.addColorStop(0.22, col);
  g.addColorStop(0.72, col);
  g.addColorStop(1, '#3a2a1c');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - w * 0.3, baseY - h);
  ctx.lineTo(x + w * 0.3, baseY - h);
  ctx.quadraticCurveTo(x + w * 0.7, baseY - h * 0.82, x + w * 0.52, baseY - h * 0.2);
  ctx.quadraticCurveTo(x + w * 0.42, baseY, x + w * 0.2, baseY);
  ctx.lineTo(x - w * 0.2, baseY);
  ctx.quadraticCurveTo(x - w * 0.42, baseY, x - w * 0.52, baseY - h * 0.2);
  ctx.quadraticCurveTo(x - w * 0.7, baseY - h * 0.82, x - w * 0.3, baseY - h);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.85);
  ctx.lineWidth = Math.max(1.6, w * 0.075);
  ctx.stroke();
  // 釉光
  ctx.strokeStyle = 'rgba(255,244,214,0.5)';
  ctx.lineWidth = Math.max(1.6, w * 0.08);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.26, baseY - h * 0.72);
  ctx.quadraticCurveTo(x - w * 0.42, baseY - h * 0.52, x - w * 0.34, baseY - h * 0.3);
  ctx.stroke();
  // 封口红布/草绳
  ctx.fillStyle = o.seal || QM.red;
  ctx.beginPath();
  ctx.ellipse(x, baseY - h, w * 0.34, h * 0.09, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.65);
  ctx.lineWidth = 1.3;
  ctx.stroke();
  // 标签小方纸
  if (o.label !== false) {
    ctx.fillStyle = 'rgba(242,229,191,0.9)';
    ctx.fillRect(x - w * 0.13, baseY - h * 0.62, w * 0.26, h * 0.25);
    ctx.strokeStyle = 'rgba(60,40,22,0.55)';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(x - w * 0.13, baseY - h * 0.62, w * 0.26, h * 0.25);
  }
  ctx.restore();
}

function drawAwning(ctx, x0, x1, yTop, drop, cols = ['#e8d7ad', '#c9d6cc'], n = 7) {
  // 斜挑布棚：上沿贴檐下、下沿外挑略垂；条纹布 + 小扇边 + 两端竹竿
  const sp = drop * 0.3;
  const bx0 = x0 - sp; const bx1 = x1 + sp; const by = yTop + drop;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, yTop); ctx.lineTo(x1, yTop); ctx.lineTo(bx1, by); ctx.lineTo(bx0, by); ctx.closePath();
  ctx.clip();
  for (let i = 0; i < n; i += 1) {
    const u0 = i / n; const u1 = (i + 1) / n;
    ctx.beginPath();
    ctx.moveTo(x0 + (x1 - x0) * u0, yTop); ctx.lineTo(x0 + (x1 - x0) * u1, yTop);
    ctx.lineTo(bx0 + (bx1 - bx0) * u1, by + 20); ctx.lineTo(bx0 + (bx1 - bx0) * u0, by + 20);
    ctx.closePath();
    ctx.fillStyle = cols[i % cols.length];
    ctx.fill();
  }
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.82);
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, yTop); ctx.lineTo(bx0, by); ctx.lineTo(bx1, by); ctx.lineTo(x1, yTop);
  ctx.stroke();
  // 下沿垂的小扇边
  const nn = Math.max(4, Math.round((bx1 - bx0) / 30));
  for (let i = 0; i < nn; i += 1) {
    const ax = bx0 + (i + 0.5) * ((bx1 - bx0) / nn);
    ctx.beginPath();
    ctx.moveTo(ax - (bx1 - bx0) / nn * 0.5, by);
    ctx.quadraticCurveTo(ax, by + 13, ax + (bx1 - bx0) / nn * 0.5, by);
    ctx.fillStyle = cols[(i % cols.length)];
    ctx.fill();
    ctx.stroke();
  }
  // 竹竿
  ctx.strokeStyle = '#6c5132';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(bx0 + 6, by + 2); ctx.lineTo(bx0 + 3, by + drop * 0.8 + 44);
  ctx.moveTo(bx1 - 6, by + 2); ctx.lineTo(bx1 - 3, by + drop * 0.8 + 44);
  ctx.stroke();
  ctx.restore();
}

function drawShopfront(ctx, o) {
  // 单层铺面（主街建筑）：檐口之下直接是首层铺面 —— 没有二层楼板、没有整墙高窗。
  // 匾额、檐口、屋脊压在立面与柜台之上；各间按 modes 区分开敞铺面 / 花格窗 / 月洞窗 / 门帘 / 板壁。
  const { x0, x1, eave, base } = o;
  const W = x1 - x0;
  const cx = (x0 + x1) / 2;
  const bays = o.bays || 3;
  const bw = W / bays;
  const seed = o.seed || 7601;
  const topY = eave + 8;
  const transTop = topY + 12;
  const transH = o.transH === undefined ? 36 : o.transH;
  const bayTop = transTop + transH + 6;
  const h = base - bayTop;
  const rnd = seededRandom(seed);
  // 1) 墙底
  const wg = ctx.createLinearGradient(0, topY, 0, base);
  wg.addColorStop(0, o.wall || '#e6d1a4');
  wg.addColorStop(0.65, '#d9c196');
  wg.addColorStop(1, o.wallShade || '#bca274');
  rectFill(ctx, x0, topY, W, base - topY, wg);
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, topY, W, base - topY); ctx.clip();
  for (let i = 0; i < 10; i += 1) {
    softBlob(ctx, x0 + rnd() * W, topY + rnd() * (base - topY), 26 + rnd() * 44, 18 + rnd() * 28, rnd() > 0.5 ? '#f7edd0' : '#a98f62', 0.08 + rnd() * 0.08);
  }
  ctx.restore();
  // 2) 各间立面
  for (let i = 0; i < bays; i += 1) {
    const L = x0 + i * bw + 9;
    const R = x0 + (i + 1) * bw - 9;
    const mode = (o.modes && o.modes[i]) || 'open';
    const rr = seededRandom(seed + i * 37 + 5);
    // 横披气窗：贴檐的一条短棂窗，位于同一层高内
    if (transH > 0) {
      latticeWindow(ctx, L, transTop, R - L, transH, { frame: QM.woodDeep, frameWidth: 2.8, motif: false, bar: o.bar || '#b6905c' });
      rectFill(ctx, L - 4, transTop - 6, R - L + 8, 4.4, QM.woodDeep, 0.9);
      rectFill(ctx, L - 4, transTop + transH + 1.5, R - L + 8, 4.4, QM.woodDeep, 0.9);
    }
    if (mode === 'open') {
      const g = ctx.createLinearGradient(0, bayTop, 0, base);
      g.addColorStop(0, '#3a2a1b'); g.addColorStop(0.55, '#5d4429'); g.addColorStop(1, '#87663f');
      rectFill(ctx, L, bayTop, R - L, h, g);
      ctx.save();
      ctx.beginPath(); ctx.rect(L, bayTop, R - L, h); ctx.clip();
      // 后壁高货架（两三层）
      const shelf1 = bayTop + h * 0.15; const shelf2 = bayTop + h * 0.31;
      for (const sy of [shelf1, shelf2]) {
        line(ctx, [{ x: L + 4, y: sy }, { x: R - 4, y: sy }], 'rgba(222,190,134,0.42)', 2.0, 0.85);
        for (let k = 0; k < 4; k += 1) {
          const gx = L + 14 + k * ((R - L - 28) / 3) + (rr() - 0.5) * 6;
          const gw = 12 + rr() * 12; const gh = 16 + rr() * 13;
          drawJarShape(ctx, gx, sy, gw, gh, ['#c99055', '#93a48f', '#d8b675', '#8c6f52', '#c46f4e'][Math.floor(rr() * 5)], { label: false });
        }
      }
      // 柜台
      const cH = Math.min(104, h * 0.3);
      const cTop = base - cH;
      rectFill(ctx, L + 1, cTop, R - L - 2, cH, '#9c7849');
      const cg = ctx.createLinearGradient(0, cTop, 0, base);
      cg.addColorStop(0, '#b68d5a'); cg.addColorStop(1, '#7c5d39');
      rectFill(ctx, L + 1, cTop, R - L - 2, cH, cg, 0.76);
      rectFill(ctx, L + 1, cTop, R - L - 2, 8, '#cfaa76');
      line(ctx, [{ x: L + 2, y: cTop + 1 }, { x: R - 2, y: cTop + 1 }], QM.inkDeep, 1.6, 0.75);
      ctx.strokeStyle = 'rgba(70,46,24,0.45)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let k = 1; k < 4; k += 1) {
        const px = L + 4 + k * ((R - L - 8) / 4);
        ctx.moveTo(px, cTop + 10); ctx.lineTo(px, base - 3);
      }
      ctx.stroke();
      // 柜台上的货: 大罐、茶壶、点心盘
      for (let k = 0; k < 3; k += 1) {
        const gx = L + 18 + k * ((R - L - 36) / 2);
        const gw = 22 + rr() * 12; const gh = 26 + rr() * 14;
        drawJarShape(ctx, gx, cTop - 1, gw, gh, ['#c99055', '#8fa38f', '#c98252', '#d8b675'][Math.floor(rr() * 4)], { seal: QM.red });
      }
      // 伙计淡影
      if (o.clerk && o.clerk.indexOf(i) >= 0) {
        const cxk = L + (R - L) * 0.66;
        const cy0 = cTop - 26;
        dot(ctx, cxk, cy0 - 22, 12, '#e2c49a', 0.95);
        ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.7); ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(cxk, cy0 - 22, 12, 0, TAU); ctx.stroke();
        ctx.fillStyle = '#4f4330';
        ctx.beginPath(); ctx.moveTo(cxk - 19, cy0); ctx.lineTo(cxk - 13, cy0 - 17); ctx.lineTo(cxk + 13, cy0 - 17); ctx.lineTo(cxk + 19, cy0); ctx.closePath(); ctx.fill();
        dot(ctx, cxk, cy0 - 40, 12, '#3c2f22', 0.95);
        dot(ctx, cxk - 3, cy0 - 20, 1.8, QM.inkDeep, 0.8);
      }
      ctx.restore();
      // 门框
      line(ctx, [{ x: L + 0.6, y: bayTop }, { x: L + 0.6, y: base }], QM.woodDeep, 3.4, 0.9);
      line(ctx, [{ x: R - 0.6, y: bayTop }, { x: R - 0.6, y: base }], QM.woodDeep, 3.4, 0.9);
      line(ctx, [{ x: L, y: bayTop + 0.8 }, { x: R, y: bayTop + 0.8 }], QM.woodDeep, 3.2, 0.9);
    } else if (mode === 'window') {
      // 花格窗：人眼高度（eye-level）的单组开窗
      const inset = 12;
      const ww = R - L - inset * 2;
      const wh = Math.min(228, Math.max(110, h * 0.52));
      const wy = base - 70 - wh;
      latticeWindow(ctx, L + inset, wy, ww, wh, { frame: QM.woodDeep, frameWidth: 4.6 });
      rectFill(ctx, L + inset - 6, wy + wh, ww + 12, 10, '#8c653d');
      line(ctx, [{ x: L + inset - 4, y: wy + wh + 1.4 }, { x: R - inset + 4, y: wy + wh + 1.4 }], 'rgba(248,222,170,0.5)', 1.2, 0.8);
      // 窗下槛墙：一个彩绘方胜 / 寄畅小景
      const sy0 = wy + wh + 10;
      if (base - sy0 > 20) {
        rectFill(ctx, L + 3, sy0, R - L - 6, base - sy0, '#cdb58a', 0.85);
        ctx.strokeStyle = 'rgba(92,66,40,0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const mx = (L + R) / 2; const my = sy0 + (base - sy0) * 0.5; const rr2 = Math.min(16, (base - sy0) * 0.3);
        ctx.moveTo(mx, my - rr2); ctx.lineTo(mx + rr2, my); ctx.lineTo(mx, my + rr2); ctx.lineTo(mx - rr2, my); ctx.closePath();
        ctx.stroke();
        dot(ctx, mx, my, rr2 * 0.3, QM.red, 0.5);
      }
      // 窗上一幅小小墨画/挂轴
      const gapTop = wy - bayTop;
      if (gapTop > 64) {
        const sw = Math.min(80, R - L - 46);
        const shh = Math.min(58, gapTop - 24);
        const sx = (L + R) / 2 - sw / 2;
        const syy = bayTop + 12;
        rectFill(ctx, sx, syy, sw, shh, '#f1e4c4', 0.9);
        ctx.strokeStyle = 'rgba(74,54,32,0.65)'; ctx.lineWidth = 1.6; ctx.strokeRect(sx, syy, sw, shh);
        ctx.strokeStyle = 'rgba(46,52,40,0.65)'; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx + sw * 0.22, syy + shh * 0.72); ctx.quadraticCurveTo(sx + sw * 0.34, syy + shh * 0.3, sx + sw * 0.52, syy + shh * 0.5);
        ctx.quadraticCurveTo(sx + sw * 0.66, syy + shh * 0.22, sx + sw * 0.8, syy + shh * 0.7);
        ctx.stroke();
        dot(ctx, sx + sw * 0.66, syy + shh * 0.32, 3.2, 'rgba(168,54,38,0.72)', 0.8);
      }
    } else if (mode === 'moon') {
      // 月洞窗：圆窗 + 冰裂纹/棂格 + 粗木环
      const mx = (L + R) / 2;
      const my = bayTop + h * 0.44;
      const rad = Math.min((R - L) / 2 - 8, h * 0.3, 80);
      ctx.save();
      ctx.beginPath(); ctx.arc(mx, my, rad, 0, TAU); ctx.clip();
      const mg = ctx.createLinearGradient(0, my - rad, 0, my + rad);
      mg.addColorStop(0, '#6a5336'); mg.addColorStop(1, '#3d2e1d');
      ctx.fillStyle = mg; ctx.fillRect(mx - rad, my - rad, rad * 2, rad * 2);
      ctx.strokeStyle = 'rgba(206,170,112,0.8)'; ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let k = -2; k <= 2; k += 1) {
        ctx.moveTo(mx + k * rad * 0.42, my - rad); ctx.lineTo(mx + k * rad * 0.42, my + rad);
        ctx.moveTo(mx - rad, my + k * rad * 0.42); ctx.lineTo(mx + rad, my + k * rad * 0.42);
      }
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = QM.woodDeep; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.arc(mx, my, rad + 2, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(252,226,170,0.45)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(mx, my, rad + 7, Math.PI * 0.9, Math.PI * 1.55); ctx.stroke();
      // 窗下一条石青色花卉裙板
      rectFill(ctx, L + 4, my + rad + 12, R - L - 8, 9, '#8c653d');
      const sy0 = my + rad + 21;
      if (base - sy0 > 18) {
        rectFill(ctx, L + 4, sy0, R - L - 8, base - sy0, '#cbb386', 0.85);
        dot(ctx, mx, sy0 + (base - sy0) * 0.45, 4.6, QM.red, 0.6);
      }
    } else if (mode === 'door') {
      const dx0 = L + 10; const dx1 = R - 10;
      const dy0 = bayTop + Math.min(56, h * 0.14);
      const dg = ctx.createLinearGradient(0, dy0, 0, base);
      dg.addColorStop(0, '#2c2116'); dg.addColorStop(0.6, '#56402a'); dg.addColorStop(1, '#7a5c3b');
      rectFill(ctx, dx0, dy0, dx1 - dx0, base - dy0, dg);
      ctx.save();
      ctx.beginPath(); ctx.rect(dx0, dy0, dx1 - dx0, base - dy0); ctx.clip();
      // 半卷门帘
      const clothH = Math.min(150, (base - dy0) * 0.42);
      const cloth = o.doorCloth || QM.red;
      ctx.fillStyle = hexAlpha(cloth, 0.92);
      ctx.beginPath();
      ctx.moveTo(dx0, dy0); ctx.lineTo(dx1, dy0); ctx.lineTo(dx1, dy0 + clothH * 0.78);
      ctx.quadraticCurveTo((dx0 + dx1) / 2, dy0 + clothH * 1.16, dx0, dy0 + clothH * 0.78);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(50,34,20,0.55)'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let k = 1; k < 4; k += 1) { const xx = dx0 + (dx1 - dx0) * k / 4; ctx.moveTo(xx, dy0); ctx.lineTo(xx, dy0 + clothH * 0.86); }
      ctx.stroke();
      // 门内深处的一缕暖光
      softBlob(ctx, (dx0 + dx1) / 2, base - 40, (dx1 - dx0) * 0.35, 60, '#e6c580', 0.2);
      ctx.restore();
      line(ctx, [{ x: dx0, y: dy0 }, { x: dx0, y: base }], QM.woodDeep, 5.4, 0.95);
      line(ctx, [{ x: dx1, y: dy0 }, { x: dx1, y: base }], QM.woodDeep, 5.4, 0.95);
      line(ctx, [{ x: dx0, y: dy0 }, { x: dx1, y: dy0 }], QM.woodDeep, 5.0, 0.95);
      rectFill(ctx, dx0 - 6, base - 4, dx1 - dx0 + 12, 5, '#c8b58e');
      // 两边红纸春联
      if (o.couplets !== false) {
        rectFill(ctx, dx0 - 16, dy0 + 26, 8, Math.min(130, base - dy0 - 40), '#b84933', 0.85);
        rectFill(ctx, dx1 + 8, dy0 + 26, 8, Math.min(130, base - dy0 - 40), '#b84933', 0.85);
      }
    } else if (mode === 'plank') {
      // 木板壁 + 告示 / 挂着的小幌
      rectFill(ctx, L, bayTop, R - L, h, '#b69262');
      ctx.strokeStyle = 'rgba(70,46,24,0.55)'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let k = 1; k < 6; k += 1) { const xx = L + (R - L) * k / 6; ctx.moveTo(xx, bayTop + 2); ctx.lineTo(xx, base - 2); }
      ctx.stroke();
      rectFill(ctx, L + (R - L) * 0.25, bayTop + 30, (R - L) * 0.5, 70, '#f0e1bd', 0.88);
      ctx.strokeStyle = 'rgba(80,56,30,0.65)'; ctx.lineWidth = 1.4; ctx.strokeRect(L + (R - L) * 0.25, bayTop + 30, (R - L) * 0.5, 70);
      ctx.strokeStyle = 'rgba(40,36,28,0.6)'; ctx.lineWidth = 1.4; ctx.beginPath();
      for (let k = 0; k < 4; k += 1) { const yy = bayTop + 44 + k * 13; ctx.moveTo(L + (R - L) * 0.3, yy); ctx.lineTo(L + (R - L) * 0.7, yy); }
      ctx.stroke();
    } else {
      // 'curtain' 布幌遮面（茶肆 / 小铺）
      const cg0 = bayTop + 4;
      ctx.fillStyle = o.curtain || '#d6c299';
      ctx.beginPath();
      ctx.moveTo(L, cg0); ctx.lineTo(R, cg0); ctx.lineTo(R, base - 16);
      ctx.quadraticCurveTo((L + R) / 2, base + 4, L, base - 16);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(66,44,24,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath();
      for (let k = 1; k < 4; k += 1) { const xx = L + (R - L) * k / 4; ctx.moveTo(xx, cg0 + 4); ctx.lineTo(xx, base - 16); }
      ctx.stroke();
      dot(ctx, (L + R) / 2, (cg0 + base) / 2, Math.min(22, (R - L) * 0.2), 'rgba(44,52,40,0.7)', 0.75);
    }
  }
  // 3) 通高柱（檐下到地，一通到顶）
  for (let i = 0; i <= bays; i += 1) {
    const px = x0 + i * bw;
    post(ctx, px, topY - 2, base, 10.5, QM.woodDeep);
    rectFill(ctx, px - 7.5, base - 8, 15, 8, QM.stone, 0.95);
  }
  // 4) 檐下阑额
  rectFill(ctx, x0 - 4, topY - 4, W + 8, 12, QM.woodDeep);
  line(ctx, [{ x: x0 - 2, y: topY - 3 }, { x: x1 + 2, y: topY - 3 }], 'rgba(247,218,160,0.42)', 1.2, 0.8);
  rectFill(ctx, x0 - 1, base - 5, W + 2, 5, 'rgba(55,36,20,0.5)');
  // 5) 屋顶、斗拱、匾额
  drawHipRoof(ctx, cx, eave - 2, o.roofW || W + 40, o.roofH || 110, {
    ridgeRatio: o.ridgeRatio || 0.44, color: o.roofColor, light: o.roofLight, dark: o.roofDark, eaveThick: o.eaveThick || 7,
  });
  drawBrackets(ctx, cx, eave - 8, (W - 28) * 0.91, { count: o.bracketCount || 13, size: o.bracketSize || 5.0 });
  if (o.sign) plaque(ctx, cx + (o.sign.dx || 0), o.sign.y === undefined ? eave + 44 : o.sign.y, o.sign.w || 154, o.sign.h || 36, o.sign.text, { size: o.sign.size || 22 });
  // 6) 可选：檐下彩帛/布幔（望汴楼节庆）
  if (o.valance) {
    for (let i = 0; i < bays; i += 1) {
      const L = x0 + i * bw + 12; const R = x0 + (i + 1) * bw - 12;
      const n = 4; const seg = (R - L) / n;
      for (let k = 0; k < n; k += 1) {
        ctx.fillStyle = k % 3 === 0 ? 'rgba(168,55,39,0.88)' : k % 3 === 1 ? 'rgba(214,173,88,0.88)' : 'rgba(74,110,124,0.88)';
        ctx.beginPath();
        ctx.moveTo(L + k * seg, bayTop - 4); ctx.lineTo(L + (k + 1) * seg, bayTop - 4);
        ctx.quadraticCurveTo(L + (k + 1) * seg - 3, bayTop + 12, L + (k + 0.5) * seg, bayTop + 15);
        ctx.quadraticCurveTo(L + k * seg + 3, bayTop + 12, L + k * seg, bayTop - 4);
        ctx.fill();
      }
    }
  }
}

export function drawBuildings(ctx) {
  drawBackRoofs(ctx);
  // ==== 单层矮铺（层高 ≈ 1.2–1.4×近景成人 210px；无二楼窗墙，屋顶直接压在首层立面上） ====
  // ============ 1. 汴河茶坊（左岸 · 三开间：花格窗 + 两间敞开茶柜，青灰瓦歇山，布棚 + 茶瓮 + 新茶幌） ============
  {
    const x0 = -392; const x1 = -8; const cx = (x0 + x1) / 2;
    const eave = 591; const base = 852;   // 层高 261
    drawShopfront(ctx, {
      x0, x1, eave, base, bays: 3, seed: 7601, modes: ['window', 'open', 'open'], transH: 32,
      sign: { text: '汴河茶坊', y: eave + 44, w: 150, h: 32, size: 21 },
      roofH: 84, roofW: 432, ridgeRatio: 0.44, bracketCount: 15, bracketSize: 4.6, eaveThick: 6.4,
      roofColor: '#4f5b52', roofLight: '#7d8b80', roofDark: '#2e3833', clerk: [1],
    });
    // 左侧遮阳布棚
    drawAwning(ctx, -386, -232, 650, 54, ['#ead8ac', '#d9c38f'], 6);
    // 铺前茶瓮
    const jars = [[-210, 850, 38, 50, '#c99055'], [-164, 850, 34, 44, '#93a48f'], [-120, 850, 36, 46, '#d8b675'], [-78, 850, 30, 38, '#c46f4e']];
    for (const [jx, jb, jw, jh, jc] of jars) drawJarShape(ctx, jx, jb, jw, jh, jc);
    // 新茶旗
    hangingBanner(ctx, -58, 606, 792, 34, '新茶', { cloth: '#efe3c4', edge: QM.indigoDeep });
    line(ctx, [{ x: -40, y: 606 }, { x: -40, y: 852 }], '#6b5132', 4.7, 0.9);
    lantern(ctx, -366, 642, 10.4);
    lantern(ctx, -34, 642, 10.4);
  }
  // ============ 2. 脚店（左岸桥头 · 两开间矮铺，赭瓦，酒旗杆 + 酒瓮） ============
  {
    const x0 = 12; const x1 = 196; const cx = (x0 + x1) / 2;
    const eave = 618; const base = 852;   // 层高 234
    drawShopfront(ctx, {
      x0, x1, eave, base, bays: 2, seed: 7611, modes: ['open', 'door'], transH: 28,
      sign: { text: '脚店', y: eave + 40, w: 66, h: 24, size: 17 },
      roofH: 54, roofW: 224, ridgeRatio: 0.5, bracketCount: 9, bracketSize: 3.8, eaveThick: 5.0,
      roofColor: '#6c5a45', roofLight: '#97816a', roofDark: '#473a2d', doorCloth: QM.red, clerk: [0],
    });
    // 桥头酒旗杆
    line(ctx, [{ x: 24, y: 852 }, { x: 24, y: 474 }], '#5b4328', 6.0, 0.95);
    ctx.fillStyle = QM.red; ctx.beginPath(); ctx.arc(24, 472, 5.6, 0, TAU); ctx.fill();
    hangingBanner(ctx, 30, 492, 628, 34, '酒', { cloth: '#d9b25b', edge: QM.red, ink: '#3a2a1a' });
    drawJarShape(ctx, 151, 852, 34, 46, '#b77352');
    drawJarShape(ctx, 180, 852, 28, 38, '#c9a160');
    lantern(ctx, 181, 650, 8.6);
  }
  // ============ 3. 虹桥酒楼（桥后对岸 · 三开间楼厅，青黛瓦顶，酒瓮 + 长酒榜） ============
  {
    const x0 = 240; const x1 = 520; const cx = (x0 + x1) / 2;
    const eave = 556; const base = 812;   // 层高 256
    drawShopfront(ctx, {
      x0, x1, eave, base, bays: 3, seed: 7621, modes: ['open', 'door', 'open'], transH: 32,
      sign: { text: '虹桥酒楼', y: eave + 44, w: 142, h: 32, size: 21 },
      roofH: 88, roofW: 336, ridgeRatio: 0.45, bracketCount: 15, bracketSize: 4.6, eaveThick: 6.2,
      roofColor: '#46514d', roofLight: '#72827b', roofDark: '#2b3532', doorCloth: '#b34a30',
      clerk: [0, 2],
    });
    drawJarShape(ctx, 290, 850, 38, 48, '#c0714f');
    drawJarShape(ctx, 336, 850, 32, 40, '#c9a05c');
    drawJarShape(ctx, 474, 850, 36, 44, '#9a8f6e');
    hangingBanner(ctx, 256, 578, 682, 26, '酒榜', { cloth: '#efe3c4', edge: QM.indigoDeep });
    lantern(ctx, 280, 600, 9.6);
    lantern(ctx, 482, 600, 9.6);
  }
  // ============ 4. 小茶肆（桥后偏右 · 两开间暖铺：月洞窗 + 敞开茶柜，条纹布棚 + 茶幡） ============
  {
    const x0 = 560; const x1 = 760; const cx = (x0 + x1) / 2;
    const eave = 572; const base = 812;   // 层高 240
    drawShopfront(ctx, {
      x0, x1, eave, base, bays: 2, seed: 7631, modes: ['moon', 'open'], transH: 28,
      sign: { text: '小茶肆', y: eave + 40, w: 80, h: 25, size: 15 },
      roofH: 62, roofW: 240, ridgeRatio: 0.48, bracketCount: 11, bracketSize: 3.8, eaveThick: 5.2,
      roofColor: '#6c6247', roofLight: '#968a63', roofDark: '#483f2d', doorCloth: QM.indigoDeep,
    });
    drawAwning(ctx, 614, 726, 628, 54, ['#ecdbb6', '#bdd1c7'], 6);
    hangingBanner(ctx, 566, 580, 668, 24, '茶', { cloth: '#e6d8b8', edge: QM.indigoDeep });
    lantern(ctx, 744, 604, 8.6);
  }
  // ============ 5. 望汴楼（右岸 · 四开间大铺：开敞正厅 + 红帘大门 + 花窗，深青瓦顶，彩楼欢门 + 彩幔 + 大酒旗） ============
  {
    const x0 = 850; const x1 = 1260; const cx = (x0 + x1) / 2;
    const eave = 585; const base = 852;   // 层高 267
    drawShopfront(ctx, {
      x0, x1, eave, base, bays: 4, seed: 7641, modes: ['open', 'open', 'door', 'window'], transH: 32,
      sign: { text: '望汴楼', y: eave + 34, w: 164, h: 36, size: 24 },
      roofH: 94, roofW: 466, ridgeRatio: 0.46, bracketCount: 17, bracketSize: 4.8, eaveThick: 6.8,
      roofColor: '#3f4d54', roofLight: '#6e8287', roofDark: '#263239', doorCloth: '#a83727',
      clerk: [0, 3], valance: true,
    });
    drawJarShape(ctx, 1120, 852, 40, 52, '#b86f4f');
    drawJarShape(ctx, 1170, 852, 34, 44, '#c9a05c');
    drawJarShape(ctx, 1210, 852, 28, 38, '#8fa38f');
    line(ctx, [{ x: 1246, y: 852 }, { x: 1246, y: 500 }], '#5b4328', 6.0, 0.95);
    hangingBanner(ctx, 1250, 518, 660, 32, '酒', { cloth: '#d9b25b', edge: QM.red, ink: '#3a2a1a' });
    lantern(ctx, 876, 624, 10.2);
    lantern(ctx, 1234, 624, 10.2);
  }
  // ============ 6. 右端小铺「香饮」（单开间小柜，小青瓦，挂瓶） ============
  {
    const x0 = 1272; const x1 = 1386; const cx = (x0 + x1) / 2;
    const eave = 632; const base = 852;   // 层高 220
    drawShopfront(ctx, {
      x0, x1, eave, base, bays: 1, seed: 7651, modes: ['open'], transH: 26,
      sign: { text: '香饮', y: eave + 36, w: 50, h: 21, size: 14 },
      roofH: 46, roofW: 136, ridgeRatio: 0.5, bracketCount: 7, bracketSize: 3.4, eaveThick: 4.6,
      roofColor: '#585a4e', roofLight: '#858575', roofDark: '#393a32', clerk: [0],
    });
    lantern(ctx, 1282, 654, 7.6);
  }
  drawCaiLou(ctx);
}

// ---------------------------------------------------------------------------
// 市井货摊：大纸伞、案桌、货担、瓶罐

// ---------------------------------------------------------------------------

export function drawStall(ctx, x, footY, s, seed, o = {}) {
  const rnd = seededRandom(seed);
  const parasol = o.parasol || (rnd() > 0.5 ? '#e6d4a8' : '#c4d0c7');
  const rim = o.rim || (rnd() > 0.5 ? QM.indigoDeep : QM.red);
  ctx.save();
  // 案桌
  const tw = 52 * s;
  const th = 8 * s;
  const tableY = footY - 26 * s;
  rectFill(ctx, x - tw / 2, tableY, tw, th, '#a67949');
  rectFill(ctx, x - tw / 2, tableY, tw, 2.4 * s, '#d5ae7a');
  line(ctx, [{ x: x - tw / 2, y: tableY + th }, { x: x + tw / 2, y: tableY + th }], QM.inkDeep, 1.4, 0.7);
  line(ctx, [{ x: x - tw / 2 + 5 * s, y: tableY + th }, { x: x - tw / 2 + 5 * s, y: footY }], QM.woodDeep, 2.6 * s, 0.9);
  line(ctx, [{ x: x + tw / 2 - 5 * s, y: tableY + th }, { x: x + tw / 2 - 5 * s, y: footY }], QM.woodDeep, 2.6 * s, 0.9);
  // 货物
  for (let i = 0; i < 4; i += 1) {
    const gx = x - tw / 2 + (i + 0.5) * (tw / 4);
    const gr = (3.6 + rnd() * 2.6) * s;
    const col = ['#c48a52', '#93a596', '#d8b76c', '#9e6646'][Math.floor(rnd() * 4)];
    dot(ctx, gx, tableY - gr, gr, col, 0.95);
    dot(ctx, gx - gr * 0.3, tableY - gr * 1.3, gr * 0.32, 'rgba(255,245,214,0.55)', 0.85);
  }
  for (let i = 0; i < 3; i += 1) {
    const gx = x - tw / 2 + (i + 0.2) * (tw / 3.2);
    ctx.fillStyle = '#b58a56';
    ctx.fillRect(gx, footY - 11 * s, 13 * s, 11 * s);
    ctx.strokeStyle = 'rgba(50,36,22,0.6)';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(gx, footY - 11 * s, 13 * s, 11 * s);
    ctx.strokeStyle = 'rgba(50,36,22,0.35)';
    ctx.beginPath();
    ctx.moveTo(gx + 4 * s, footY - 11 * s);
    ctx.lineTo(gx + 4 * s, footY);
    ctx.moveTo(gx + 8.4 * s, footY - 11 * s);
    ctx.lineTo(gx + 8.4 * s, footY);
    ctx.stroke();
  }
  // 大纸伞
  const poleTop = footY - 100 * s;
  line(ctx, [{ x, y: footY - 30 * s }, { x, y: poleTop }], QM.woodDeep, 3.2 * s, 0.95);
  const rx = 56 * s;
  ctx.beginPath();
  ctx.moveTo(x - rx, poleTop + 4 * s);
  ctx.quadraticCurveTo(x - rx * 0.55, poleTop - 17 * s, x, poleTop - 22 * s);
  ctx.quadraticCurveTo(x + rx * 0.55, poleTop - 17 * s, x + rx, poleTop + 4 * s);
  ctx.quadraticCurveTo(x + rx * 0.5, poleTop + 11 * s, x, poleTop + 12 * s);
  ctx.quadraticCurveTo(x - rx * 0.5, poleTop + 11 * s, x - rx, poleTop + 4 * s);
  ctx.closePath();
  ctx.fillStyle = hexAlpha(parasol, 0.9);
  ctx.fill();
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.8 * s;
  ctx.stroke();
  // 伞骨
  ctx.strokeStyle = hexAlpha(QM.inkSoft, 0.62);
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  for (let i = -3; i <= 3; i += 1) {
    ctx.moveTo(x, poleTop - 20 * s);
    ctx.lineTo(x + i * rx * 0.29, poleTop + 9 * s - Math.abs(i) * 0.8 * s);
  }
  ctx.stroke();
  // 伞缘彩边
  ctx.strokeStyle = hexAlpha(rim, 0.7);
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.moveTo(x - rx * 0.96, poleTop + 4 * s);
  ctx.quadraticCurveTo(x, poleTop + 15 * s, x + rx * 0.96, poleTop + 4 * s);
  ctx.stroke();
  ctx.restore();
}

export function drawBaskets(ctx, x, footY, s, seed) {
  const rnd = seededRandom(seed);
  for (let i = 0; i < 3; i += 1) {
    const bx = x + i * 15 * s + (rnd() - 0.5) * 4;
    const r = (7 + rnd() * 3) * s;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(bx, footY - r * 0.72, r, r * 0.78, 0, 0, TAU);
    ctx.fillStyle = i % 2 === 0 ? '#c59a62' : '#ae8452';
    ctx.fill();
    ctx.strokeStyle = 'rgba(50,36,22,0.72)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(60,42,24,0.36)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(bx - r * 0.8, footY - r * 0.72);
    ctx.lineTo(bx + r * 0.8, footY - r * 0.72);
    ctx.moveTo(bx, footY - r * 1.46);
    ctx.lineTo(bx, footY - r * 1.0);
    ctx.stroke();
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// 虹桥：木拱、桥面、栏杆、汴水
// ---------------------------------------------------------------------------

function traceWaterPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(QM_BRIDGE.left, 1000);
  for (let w = QM_BRIDGE.left; w <= QM_BRIDGE.right; w += 6) ctx.lineTo(w, qmArchBottom(w));
  ctx.lineTo(QM_BRIDGE.right, 1000);
  ctx.closePath();
}

function paintBridge(ctx) {
  const L = QM_BRIDGE.left;
  const R = QM_BRIDGE.right;
  const cx = QM_BRIDGE.cx;
  // ---------- 汴水底 ----------
  ctx.save();
  traceWaterPath(ctx);
  const wg = ctx.createLinearGradient(0, 800, 0, 1000);
  wg.addColorStop(0, '#adc4b3');
  wg.addColorStop(0.4, '#96b5a7');
  wg.addColorStop(1, '#7c9e96');
  ctx.fillStyle = wg;
  ctx.fill();
  ctx.clip();
  // 桥影倒映
  for (let w = L + 10; w < R - 6; w += 12) {
    const top = qmArchBottom(w) + 2;
    const hgt = 26 + 18 * Math.sin((w - L) / (R - L) * Math.PI);
    const gg = ctx.createLinearGradient(0, top, 0, top + hgt + 30);
    gg.addColorStop(0, 'rgba(38,56,48,0.32)');
    gg.addColorStop(1, 'rgba(38,56,48,0)');
    ctx.fillStyle = gg;
    ctx.fillRect(w, top, 11, hgt + 30);
  }
  // 静态水纹（细界画鱼鳞水）
  const rnd = seededRandom(8611);
  for (let i = 0; i < 120; i += 1) {
    const x = L + 8 + rnd() * (R - L - 20);
    const y = 828 + rnd() * 166;
    if (y < qmArchBottom(x) + 6) continue;
    const len = 8 + rnd() * 26;
    ctx.strokeStyle = rnd() > 0.42 ? 'rgba(236,247,236,' + (0.16 + rnd() * 0.26).toFixed(2) + ')' : 'rgba(52,84,80,' + (0.12 + rnd() * 0.16).toFixed(2) + ')';
    ctx.lineWidth = 1.0 + rnd() * 1.0;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.5, y - 2.6 - rnd() * 2.4, x + len, y + (rnd() - 0.5) * 1.2);
    ctx.stroke();
  }
  // 桥洞处的水光
  softBlob(ctx, cx + 40, 900, 260, 46, '#d7e8d8', 0.24);
  ctx.restore();

  // ---------- 两侧石砌泊岸 ----------
  for (const side of [-1, 1]) {
    const qx = side < 0 ? L - 20 : R - 8;
    ctx.save();
    ctx.beginPath();
    ctx.rect(qx, 842, 28, 158);
    ctx.clip();
    const sg = ctx.createLinearGradient(qx, 842, qx + 28, 1000);
    sg.addColorStop(0, '#c6b48f');
    sg.addColorStop(1, '#8b7b60');
    ctx.fillStyle = sg;
    ctx.fillRect(qx, 842, 28, 158);
    ctx.strokeStyle = 'rgba(58,46,30,0.6)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let y = 862; y < 1000; y += 20) {
      ctx.moveTo(qx, y);
      ctx.lineTo(qx + 28, y);
      const off = ((y / 20) % 2 === 0) ? 0 : 9;
      ctx.moveTo(qx + 10 + off, y);
      ctx.lineTo(qx + 10 + off, y + 20);
    }
    ctx.stroke();
    ctx.restore();
    // 岸帽
    rectFill(ctx, qx - 3, 838, 34, 7, '#d3c39e');
    line(ctx, [{ x: qx - 3, y: 838 }, { x: qx + 31, y: 838 }], QM.inkDeep, 1.8, 0.7);
  }

  // ---------- 木构拱梁（编木拱） ----------
  ctx.save();
  ctx.beginPath();
  for (let w = L; w <= R; w += 5) {
    if (w === L) ctx.moveTo(w, qmRoadY(w) + QM_BRIDGE.deck - 0.5);
    else ctx.lineTo(w, qmRoadY(w) + QM_BRIDGE.deck - 0.5);
  }
  for (let w = R; w >= L; w -= 5) ctx.lineTo(w, qmArchBottom(w));
  ctx.closePath();
  const ag = ctx.createLinearGradient(0, 742, 0, 910);
  ag.addColorStop(0, '#c69a60');
  ag.addColorStop(0.45, '#a87c4b');
  ag.addColorStop(1, '#7d5a36');
  ctx.fillStyle = ag;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // 竖向木柱
  for (let w = L + 6; w < R; w += 17) {
    const top = qmRoadY(w) + QM_BRIDGE.deck - 1;
    const bot = qmArchBottom(w);
    ctx.strokeStyle = 'rgba(56,36,18,0.62)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(w, top);
    ctx.lineTo(w, bot);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(244,214,160,0.3)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(w + 1.8, top);
    ctx.lineTo(w + 1.8, bot);
    ctx.stroke();
  }
  // 编木斜撑
  ctx.strokeStyle = 'rgba(70,44,22,0.42)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let w = L + 6; w + 17 < R; w += 17) {
    ctx.moveTo(w, qmRoadY(w) + QM_BRIDGE.deck + 2);
    ctx.lineTo(w + 17, qmArchBottom(w + 17) - 2);
    ctx.moveTo(w + 17, qmRoadY(w + 17) + QM_BRIDGE.deck + 2);
    ctx.lineTo(w, qmArchBottom(w) - 2);
  }
  ctx.stroke();
  // 两道通长主拱梁
  for (const r of [0.42, 0.7]) {
    ctx.strokeStyle = 'rgba(58,36,16,0.7)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (let w = L; w <= R; w += 6) {
      const y = qmRoadY(w) + QM_BRIDGE.deck + (qmArchBottom(w) - qmRoadY(w) - QM_BRIDGE.deck) * r;
      if (w === L) ctx.moveTo(w, y); else ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(244,214,158,0.34)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let w = L; w <= R; w += 6) {
      const y = qmRoadY(w) + QM_BRIDGE.deck + (qmArchBottom(w) - qmRoadY(w) - QM_BRIDGE.deck) * r - 2;
      if (w === L) ctx.moveTo(w, y); else ctx.lineTo(w, y);
    }
    ctx.stroke();
  }
  // 桥底暗影
  const shg = ctx.createLinearGradient(0, 860, 0, 920);
  shg.addColorStop(0, 'rgba(40,28,14,0)');
  shg.addColorStop(1, 'rgba(40,28,14,0.42)');
  ctx.fillStyle = shg;
  ctx.fillRect(L, 860, R - L, 80);
  ctx.restore();
  ctx.restore();
  // 拱腹墨线 + 高光
  ctx.strokeStyle = QM.inkDeep;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let w = L; w <= R; w += 5) {
    const y = qmArchBottom(w);
    if (w === L) ctx.moveTo(w, y); else ctx.lineTo(w, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(244,220,170,0.34)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let w = L; w <= R; w += 5) {
    const y = qmArchBottom(w) - 3.6;
    if (w === L) ctx.moveTo(w, y); else ctx.lineTo(w, y);
  }
  ctx.stroke();

  // ---------- 桥面板 ----------
  ctx.save();
  ctx.beginPath();
  for (let w = L; w <= R; w += 5) {
    const y = qmRoadY(w);
    if (w === L) ctx.moveTo(w, y); else ctx.lineTo(w, y);
  }
  for (let w = R; w >= L; w -= 5) ctx.lineTo(w, qmRoadY(w) + QM_BRIDGE.deck);
  ctx.closePath();
  const dg = ctx.createLinearGradient(0, 748, 0, 860);
  dg.addColorStop(0, '#d2ac73');
  dg.addColorStop(0.6, '#b78d58');
  dg.addColorStop(1, '#94703f');
  ctx.fillStyle = dg;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // 桥板横缝
  ctx.strokeStyle = 'rgba(62,40,20,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let w = L + 8; w < R; w += 13) {
    ctx.moveTo(w, qmRoadY(w) - 1);
    ctx.lineTo(w - 1.6, qmRoadY(w) + QM_BRIDGE.deck + 1);
  }
  ctx.stroke();
  // 木纹横线
  ctx.strokeStyle = 'rgba(244,214,164,0.34)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let k = 0; k < 3; k += 1) {
    for (let w = L; w <= R; w += 12) {
      const y = qmRoadY(w) + 4 + k * 5 + Math.sin(w * 0.08 + k) * 0.8;
      if (w === L) ctx.moveTo(w, y); else ctx.lineTo(w, y);
    }
  }
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  // 桥面上缘重墨
  ctx.strokeStyle = QM.inkDeep;
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  for (let w = L; w <= R; w += 5) {
    const y = qmRoadY(w);
    if (w === L) ctx.moveTo(w, y); else ctx.lineTo(w, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(250,234,196,0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let w = L + 2; w <= R - 2; w += 5) {
    const y = qmRoadY(w) + 3.2;
    if (w === L + 2) ctx.moveTo(w, y); else ctx.lineTo(w, y);
  }
  ctx.stroke();

  // ---------- 远侧栏杆（桥后缘） ----------
  ctx.save();
  // 扶手
  for (const [off, lw, col] of [[-40, 4.4, QM.woodDeep], [-24, 2.6, QM.woodDeep], [-40, 1.2, 'rgba(246,220,164,0.5)']]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let w = L + 4; w <= R - 4; w += 6) {
      const y = qmRoadY(w) + off;
      if (w === L + 4) ctx.moveTo(w, y); else ctx.lineTo(w, y);
    }
    ctx.stroke();
  }
  for (let w = L + 8; w <= R - 6; w += 18) {
    const top = qmRoadY(w) - 46;
    const bot = qmRoadY(w) - 1;
    ctx.strokeStyle = QM.woodDeep;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(w, top);
    ctx.lineTo(w, bot);
    ctx.stroke();
  }
  for (let w = L + 10; w <= R - 6; w += 68) {
    const top = qmRoadY(w) - 52;
    ctx.fillStyle = QM.woodDeep;
    ctx.fillRect(w - 3.6, top, 7.2, 53);
    ctx.fillStyle = 'rgba(246,220,164,0.42)';
    ctx.fillRect(w - 3.6, top, 2.0, 53);
    dot(ctx, w, top - 2.4, 4.0, QM.woodDeep, 0.96);
    dot(ctx, w - 1.2, top - 3.4, 1.3, 'rgba(246,220,164,0.55)', 0.85);
  }
  ctx.restore();

  // 桥头望柱与小旗
  for (const w of [L + 8, R - 8]) {
    const y = qmRoadY(w) - 8;
    rectFill(ctx, w - 4.5, y - 94, 9, 94, QM.woodDeep);
    dot(ctx, w, y - 99, 5.2, '#5d3b24', 0.96);
    ctx.fillStyle = QM.red;
    ctx.beginPath();
    ctx.moveTo(w + 4.5, y - 92);
    ctx.quadraticCurveTo(w + 30, y - 85, w + 48, y - 78);
    ctx.quadraticCurveTo(w + 28, y - 70, w + 4.5, y - 62);
    ctx.closePath();
    ctx.fill();
    line(ctx, [{ x: w + 4.5, y: y - 78 }, { x: w + 48, y: y - 78 }], 'rgba(247,222,170,0.5)', 1.2, 0.8);
  }
}

// ---------------------------------------------------------------------------
// 柳岸与街市
// ---------------------------------------------------------------------------

function paintWillows(ctx) {
  // 四株桥头垂柳（按近景尺度放大 1.4–1.5×，避开牌匾）
  drawWillow(ctx, 214, 834, 470, 8501, { lean: 0.22, strands: 42 });
  drawWillow(ctx, 778, 800, 440, 8503, { lean: 0.26, strands: 34, alpha: 0.94 });
  drawWillow(ctx, 1372, 842, 430, 8504, { lean: -0.24, strands: 34 });
  drawWillow(ctx, -380, 846, 420, 8505, { lean: 0.22, strands: 30, alpha: 0.93 });
}

function paintStreetBase(ctx) {
  // 街面土路底
  const g = ctx.createLinearGradient(0, 842, 0, 1000);
  g.addColorStop(0, '#dcc591');
  g.addColorStop(0.24, '#d2b67e');
  g.addColorStop(0.58, '#bd9c66');
  g.addColorStop(1, '#9c7c50');
  ctx.fillStyle = g;
  ctx.fillRect(-400, 842, 1800, 158);
  // 街心土色稍亮
  ctx.save();
  ctx.beginPath();
  ctx.rect(-400, 842, 1800, 158);
  ctx.clip();
  const rnd = seededRandom(8621);
  for (let i = 0; i < 60; i += 1) {
    const x = -390 + rnd() * 1780;
    const y = 850 + rnd() * 140;
    softBlob(ctx, x, y, 30 + rnd() * 90, 8 + rnd() * 18, rnd() > 0.5 ? '#ecd8aa' : '#8f6f48', 0.1 + rnd() * 0.12);
  }
  // 路面上缘墨线
  ctx.strokeStyle = 'rgba(74,54,32,0.42)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-400, 842);
  ctx.lineTo(1400, 842);
  ctx.stroke();
  // 车辙与路面细纹
  for (let k = 0; k < 2; k += 1) {
    ctx.strokeStyle = 'rgba(96,70,40,' + (0.24 - k * 0.08) + ')';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let x = -390; x <= 1390; x += 16) {
      const y = 862 + k * 14 + Math.sin(x * 0.013 + k * 1.8) * 3.4 + Math.sin(x * 0.031) * 1.4;
      if (x === -390) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // 土路横向皴线
  ctx.strokeStyle = 'rgba(96,70,40,0.26)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < 130; i += 1) {
    const x = -390 + rnd() * 1770;
    const y = 848 + rnd() * 144;
    const len = 10 + rnd() * 34;
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.5, y - 1.6, x + len, y + (rnd() - 0.5) * 2);
  }
  ctx.stroke();
  // 细碎土石点
  for (let i = 0; i < 320; i += 1) {
    const x = -390 + rnd() * 1780;
    const y = 848 + rnd() * 148;
    dot(ctx, x, y, 0.9 + rnd() * 1.5, rnd() > 0.5 ? 'rgba(92,68,40,0.34)' : 'rgba(244,226,186,0.4)', 0.8);
  }
  ctx.restore();
}

function paintStreetLife(ctx) {
  // 远一点的行人（先画，小一些）
  const crowd = buildStaticCrowd();
  for (const p of crowd) {
    if (p.behind) continue;
    drawQingmingFigure(ctx, p.x, p.footY, p.h, p.o);
    if (p.pole) drawCarryingPole(ctx, p.x, p.footY, p.h, p.o.facing || 1);
  }
  // 货摊：先画摊主，再伞桌
  for (const st of STALLS) {
    drawQingmingFigure(ctx, st.x - 32 * st.s, st.footY + 2, 80 * st.s, { robe: st.vendorRobe || 'ivory', hat: st.vendorHat || 'cap', facing: 1, arm: 'fold', seed: st.seed + 5 });
    drawStall(ctx, st.x, st.footY, st.s, st.seed, { parasol: st.parasol });
    drawBaskets(ctx, st.x + 30 * st.s, st.footY + 3, st.s * 0.9, st.seed + 9);
  }
  // 近处行人
  for (const p of crowd) {
    if (!p.behind) continue;
    drawQingmingFigure(ctx, p.x, p.footY, p.h, p.o);
    if (p.pole) drawCarryingPole(ctx, p.x, p.footY, p.h, p.o.facing || 1);
  }
  // 草丛、碎石、散货
  const rnd = seededRandom(8644);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 80; i += 1) {
    const x = -380 + rnd() * 1760;
    if (x > QM_BRIDGE.left - 6 && x < QM_BRIDGE.right + 6) continue;
    const y = 884 + rnd() * 110;
    const n = 3 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k += 1) {
      const a = -Math.PI * 0.5 + (k - (n - 1) / 2) * 0.34 + (rnd() - 0.5) * 0.2;
      const h = 7 + rnd() * 9;
      ctx.strokeStyle = hexAlpha(rnd() > 0.5 ? '#5d6d3f' : '#7c8250', 0.5 + rnd() * 0.3);
      ctx.lineWidth = 1.3 + rnd() * 0.6;
      ctx.beginPath();
      ctx.moveTo(x + (rnd() - 0.5) * 3, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * h * 0.5 + 1.4, y + Math.sin(a) * h * 0.6, x + Math.cos(a) * h, y + Math.sin(a) * h);
      ctx.stroke();
    }
  }
  ctx.restore();
  // 散落的小石头与麻袋
  for (const [rx, ry, rr, seed] of [[-238, 974, 13, 8651], [-142, 962, 17, 8652], [-70, 986, 11, 8653], [1020, 972, 15, 8654], [1196, 982, 14, 8655], [1310, 968, 16, 8656], [1090, 924, 10, 8657], [360, 968, 12, 8658], [-330, 930, 10, 8659]]) {
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate((rnd() - 0.5) * 0.5);
    ctx.beginPath();
    ctx.ellipse(0, 0, rr, rr * 0.62, 0, 0, TAU);
    ctx.fillStyle = hexAlpha(seed % 2 === 0 ? '#b39a78' : '#a88d68', 0.85);
    ctx.fill();
    ctx.strokeStyle = 'rgba(64,48,28,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    dot(ctx, rx - rr * 0.3, ry - rr * 0.2, rr * 0.24, 'rgba(246,230,196,0.45)', 0.8);
  }
}

function drawCarryingPole(ctx, x, footY, h, fx) {
  // 挑担：一根扁担 + 两端篮筐
  const y = footY - h * 0.64;
  ctx.save();
  ctx.strokeStyle = '#5a4028';
  ctx.lineWidth = Math.max(1.8, h * 0.026);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 0.34 * h, y + 2);
  ctx.quadraticCurveTo(x, y - 3, x + 0.34 * h, y + 1);
  ctx.stroke();
  for (const sd of [-1, 1]) {
    const bx = x + sd * 0.32 * h;
    ctx.strokeStyle = 'rgba(70,50,30,0.8)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(bx, y + 2);
    ctx.lineTo(bx, footY - h * 0.28);
    ctx.stroke();
    ctx.fillStyle = '#b99058';
    ctx.beginPath();
    ctx.ellipse(bx, footY - h * 0.2, h * 0.105, h * 0.075, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,42,24,0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

const STALLS = [
  { x: -286, footY: 918, s: 2.2, seed: 8111, parasol: '#e9d8ae', vendorRobe: 'ivory', vendorHat: 'cap' },
  { x: -86, footY: 952, s: 2.3, seed: 8112, parasol: '#c9d6cc', vendorRobe: 'indigo', vendorHat: 'headscarf' },
  { x: 986, footY: 928, s: 2.2, seed: 8121, parasol: '#cfdacc', vendorRobe: 'green', vendorHat: 'straw' },
  { x: 1194, footY: 956, s: 2.42, seed: 8122, parasol: '#ead8ad', vendorRobe: 'ochre', vendorHat: 'bun' },
  { x: 1354, footY: 930, s: 2.05, seed: 8123, parasol: '#d9bd86', vendorRobe: 'ivory', vendorHat: 'cap' },
];

let _staticCrowd = null;
function buildStaticCrowd() {
  if (_staticCrowd) return _staticCrowd;
  const rnd = seededRandom(8842);
  const robes = ['red', 'indigo', 'ochre', 'green', 'ivory', 'blue', 'plum', 'ink', 'yellow'];
  const hats = ['straw', 'cap', 'bun', 'scholar', 'headscarf', 'cap', 'straw', 'bun'];
  const list = [];
  const add = (x, footY, h, extra) => {
    const robe = robes[Math.floor(rnd() * robes.length)];
    const hat = hats[Math.floor(rnd() * hats.length)];
    const facing = rnd() > 0.5 ? 1 : -1;
    const armRoll = rnd();
    const arm = armRoll > 0.82 ? 'staff' : armRoll > 0.62 ? 'fold' : armRoll > 0.5 ? 'wave' : 'none';
    list.push({ x, footY, h, o: { robe, hat, facing, arm, seed: Math.floor(rnd() * 99999) + 3, beard: rnd() > 0.72, accent: rnd() > 0.5 ? QM.red : QM.indigoDeep, ...extra }, behind: false, pole: rnd() > 0.86 });
  };
  // 行人按近景尺度放大：成人远排 150–176 / 近排 190–234 / 孩童 106–126；行人稀疏留白，避免压住铺面与货摊
  // 远排（脚在 y≈856..888）
  for (let i = 0; i < 4; i += 1) add(-378 + rnd() * 540, 856 + rnd() * 32, 150 + rnd() * 26);
  for (let i = 0; i < 4; i += 1) add(822 + rnd() * 540, 856 + rnd() * 32, 150 + rnd() * 26);
  // 近排（脚在 y≈900..970，更大）
  for (let i = 0; i < 3; i += 1) add(-360 + rnd() * 500, 904 + rnd() * 58, 190 + rnd() * 44);
  for (let i = 0; i < 3; i += 1) add(840 + rnd() * 500, 904 + rnd() * 58, 190 + rnd() * 44);
  // 几对母子 / 孩童
  for (const [px, py] of [[-290, 928], [1032, 928]]) {
    const robe = robes[Math.floor(rnd() * robes.length)];
    list.push({ x: px + (rnd() > 0.5 ? 24 : -24), footY: py + 2, h: 106 + rnd() * 20, o: { robe, hat: 'bun', facing: rnd() > 0.5 ? 1 : -1, arm: 'wave', seed: Math.floor(rnd() * 99999) + 3, accent: QM.red }, behind: true, pole: false, child: true });
  }
  list.sort((a, b) => a.footY - b.footY);
  // 按 footY 分前后：前 60% 先画，后面更大的 nearer 后画
  const cut = list.length * 0.56;
  for (let i = 0; i < list.length; i += 1) list[i].behind = i >= cut;
  _staticCrowd = list;
  return list;
}

// ---------------------------------------------------------------------------
// 全幅静态画稿
// ---------------------------------------------------------------------------

export function paintQingmingWorld(ctx) {
  paintSilk(ctx);
  paintFarSkyline(ctx);
  drawBuildings(ctx);
  paintWillows(ctx);
  paintStreetBase(ctx);
  paintBridge(ctx);
  paintStreetLife(ctx);
}

let _qmCache = null;
function createCanvas2D(width, height) {
  try {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      return c;
    }
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  } catch (err) { return null; }
  return null;
}

export function getQingmingCache() {
  if (_qmCache) return _qmCache;
  const cache = { canvas: null, ok: false };
  try {
    const w = Math.ceil((QM_EXT.x1 - QM_EXT.x0) * QM_EXT.scale);
    const h = Math.ceil((QM_EXT.y1 - QM_EXT.y0) * QM_EXT.scale);
    const canvas = createCanvas2D(w, h);
    if (canvas) {
      const c = canvas.getContext('2d');
      if (c) {
        c.setTransform(QM_EXT.scale, 0, 0, QM_EXT.scale, -QM_EXT.x0 * QM_EXT.scale, -QM_EXT.y0 * QM_EXT.scale);
        c.lineJoin = 'round';
        c.lineCap = 'round';
        paintQingmingWorld(c);
        cache.canvas = canvas;
        cache.ok = true;
      }
    }
  } catch (err) {
    cache.canvas = null;
    cache.ok = false;
  }
  _qmCache = cache;
  return cache;
}

export function resetQingmingCache() { _qmCache = null; }

// ---------------------------------------------------------------------------
// 动态层一：汴水涟漪、舟船与船工
// ---------------------------------------------------------------------------

function mod1(v) { const r = v % 1; return r < 0 ? r + 1 : r; }

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function waterRipple(ctx, x, y, len, col, lw, alpha) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = col;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + len * 0.5, y - 2.4, x + len, y + 0.5);
  ctx.stroke();
  ctx.restore();
}

function drawBoatman(ctx, x, y, h, fx, poleAng, poleLen, o = {}) {
  // 小船工：斗笠、短褐、长篙
  const rob = o.robe || ['#a78058', '#7a6b52'];
  ctx.save();
  // 篙
  const ax = x + fx * Math.sin(poleAng) * poleLen * 0.45;
  const ay = y - h * 0.55;
  const bx = ax + fx * Math.sin(poleAng) * poleLen;
  const by = ay + Math.cos(poleAng) * poleLen;
  ctx.strokeStyle = '#6b5132';
  ctx.lineWidth = Math.max(1.8, h * 0.045);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(244,224,180,0.4)';
  ctx.lineWidth = Math.max(0.8, h * 0.012);
  ctx.beginPath();
  ctx.moveTo(ax + 1, ay);
  ctx.lineTo(bx + 1, by);
  ctx.stroke();
  // 腿
  ctx.strokeStyle = '#5a4630';
  ctx.lineWidth = Math.max(2.0, h * 0.06);
  ctx.beginPath();
  ctx.moveTo(x - h * 0.05, y);
  ctx.lineTo(x - h * 0.06, y - h * 0.34);
  ctx.moveTo(x + h * 0.07, y);
  ctx.lineTo(x + h * 0.1, y - h * 0.34);
  ctx.stroke();
  // 短褐
  ctx.beginPath();
  ctx.moveTo(x - h * 0.15, y - h * 0.33);
  ctx.lineTo(x - h * 0.12, y - h * 0.74);
  ctx.lineTo(x + h * 0.11, y - h * 0.74);
  ctx.lineTo(x + h * 0.17, y - h * 0.32);
  ctx.closePath();
  ctx.fillStyle = rob[0];
  ctx.fill();
  ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.85);
  ctx.lineWidth = Math.max(1.2, h * 0.03);
  ctx.stroke();
  // 腰带
  ctx.strokeStyle = QM.indigoDeep;
  ctx.lineWidth = Math.max(1.4, h * 0.04);
  ctx.beginPath();
  ctx.moveTo(x - h * 0.13, y - h * 0.42);
  ctx.lineTo(x + h * 0.15, y - h * 0.42);
  ctx.stroke();
  // 头 + 斗笠
  const hy = y - h * 0.84;
  dot(ctx, x + fx * h * 0.03, hy, h * 0.1, '#edd3a9', 1);
  ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.8);
  ctx.lineWidth = Math.max(1.0, h * 0.025);
  ctx.beginPath();
  ctx.arc(x + fx * h * 0.03, hy, h * 0.1, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - h * 0.22, hy - h * 0.04);
  ctx.quadraticCurveTo(x, hy - h * 0.34, x + h * 0.22, hy - h * 0.04);
  ctx.quadraticCurveTo(x, hy - h * 0.1, x - h * 0.22, hy - h * 0.04);
  ctx.closePath();
  ctx.fillStyle = '#c9ad6d';
  ctx.fill();
  ctx.stroke();
  // 手臂伸向篙
  ctx.strokeStyle = rob[1];
  ctx.lineWidth = Math.max(2.0, h * 0.075);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + fx * h * 0.09, y - h * 0.68);
  ctx.quadraticCurveTo(x + fx * h * 0.24, y - h * 0.66, ax, ay);
  ctx.stroke();
  ctx.strokeStyle = hexAlpha(QM.inkDeep, 0.72);
  ctx.lineWidth = Math.max(1.0, h * 0.022);
  ctx.beginPath();
  ctx.moveTo(x + fx * h * 0.09, y - h * 0.71);
  ctx.quadraticCurveTo(x + fx * h * 0.24, y - h * 0.7, ax, ay - h * 0.045);
  ctx.stroke();
  ctx.restore();
}

function drawCargoBoatBody(ctx, len, seed, local) {
  // 船舷
  const P = [
    { x: -0.5 * len, y: -15 }, { x: -0.47 * len, y: -3 }, { x: -0.36 * len, y: 8 }, { x: 0.28 * len, y: 10 },
    { x: 0.44 * len, y: 5 }, { x: 0.5 * len, y: -17 }, { x: 0.38 * len, y: -10 }, { x: 0, y: -7 }, { x: -0.37 * len, y: -10 },
  ];
  fillPoly(ctx, sampleCatmullRom(P, 6, true), '#946c42', 1);
  ctx.save();
  ctx.beginPath();
  tracePolyline(ctx, sampleCatmullRom(P, 6, true), true);
  ctx.clip();
  const hg = ctx.createLinearGradient(0, -16, 0, 12);
  hg.addColorStop(0, '#c39a62');
  hg.addColorStop(0.4, '#9d7548');
  hg.addColorStop(1, '#624727');
  ctx.fillStyle = hg;
  ctx.fillRect(-len * 0.55, -22, len * 1.1, 40);
  // 船板纹
  ctx.strokeStyle = 'rgba(56,36,16,0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let k = 0; k < 3; k += 1) {
    for (let x = -len * 0.46; x <= len * 0.45; x += 12) {
      const y = -5 + k * 5 + Math.sin(x * 0.05 + k) * 1.0;
      if (x === -len * 0.46) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  }
  ctx.stroke();
  ctx.restore();
  line(ctx, P, QM.inkDeep, 2.6, 0.92, true);
  // 船舷亮边
  line(ctx, [{ x: -0.44 * len, y: -11 }, { x: 0, y: -8.4 }, { x: 0.4 * len, y: -11.4 }], 'rgba(246,222,174,0.55)', 1.7, 0.9, true);

  // 篷舱
  const cx0 = -0.3 * len;
  const cx1 = 0.06 * len;
  const topY = -50;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx0, -9);
  ctx.quadraticCurveTo(cx0 + 8, topY, (cx0 + cx1) / 2, topY);
  ctx.quadraticCurveTo(cx1 - 8, topY, cx1, -9);
  ctx.closePath();
  const cg = ctx.createLinearGradient(0, topY, 0, -9);
  cg.addColorStop(0, '#c9b27c');
  cg.addColorStop(0.5, '#a88e5b');
  cg.addColorStop(1, '#7f6a44');
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = QM.inkDeep;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // 苇席纹
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(70,50,24,0.4)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = cx0 + 8; x < cx1; x += 11) {
    ctx.moveTo(x, topY);
    ctx.lineTo(x - 2, -9);
  }
  for (let y = topY + 10; y < -10; y += 10) {
    ctx.moveTo(cx0, y);
    ctx.lineTo(cx1, y);
  }
  ctx.stroke();
  ctx.restore();
  // 舱口暗影与窗
  rectFill(ctx, cx0 + 12, -30, 26, 19, '#3f3524', 0.8);
  ctx.strokeStyle = 'rgba(232,200,144,0.6)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(cx0 + 12, -30, 26, 19);
  line(ctx, [{ x: cx0 + 25, y: -30 }, { x: cx0 + 25, y: -11 }], 'rgba(232,200,144,0.55)', 1.2, 0.8);
  rectFill(ctx, cx0 + 54, -32, 22, 22, '#4a3d29', 0.75);
  ctx.strokeRect(cx0 + 54, -32, 22, 22);
  ctx.restore();

  // 货袋（船首）
  for (let i = 0; i < 5; i += 1) {
    const sx = -0.42 * len + i * 14 + (i % 2) * 3;
    const sy = -12 - (i % 2) * 7;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 9, 7, 0.2 * (i % 2 ? 1 : -1), 0, TAU);
    ctx.fillStyle = i % 2 === 0 ? '#c19a66' : '#a78052';
    ctx.fill();
    ctx.strokeStyle = 'rgba(54,36,18,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // 斜放的长桅杆（过桥放倒）
  const mx0 = 0.2 * len;
  const my0 = -9;
  const mx1 = 0.4 * len;
  const my1 = -86;
  ctx.strokeStyle = '#5d4429';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(mx0, my0);
  ctx.lineTo(mx1, my1);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(246,222,172,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(mx0 + 1.4, my0);
  ctx.lineTo(mx1 + 1.4, my1);
  ctx.stroke();
  // 缆绳
  ctx.strokeStyle = 'rgba(54,38,22,0.7)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(mx1, my1);
  ctx.quadraticCurveTo(0.26 * len, -56, 0.02 * len, -12);
  ctx.moveTo(mx1, my1);
  ctx.quadraticCurveTo(0.44 * len, -42, 0.48 * len, -16);
  ctx.stroke();
  // 桅顶小旗
  ctx.fillStyle = QM.red;
  ctx.beginPath();
  ctx.moveTo(mx1, my1);
  ctx.quadraticCurveTo(mx1 + 14, my1 + 2, mx1 + 22, my1 + 8);
  ctx.quadraticCurveTo(mx1 + 12, my1 + 10, mx1, my1 + 12);
  ctx.closePath();
  ctx.fill();

  // 船工：船尾撑篙两人、船首一人、篷顶一人
  const w = Math.sin(local * 2.1);
  drawBoatman(ctx, 0.36 * len, -10, 56, 1, 0.5 + w * 0.12, 92, { robe: ['#8ea3a4', '#5b7480'] });
  drawBoatman(ctx, 0.29 * len, -10, 54, 1, 0.78 - w * 0.1, 88, { robe: ['#c08a62', '#946246'] });
  drawBoatman(ctx, -0.4 * len + 10, -10, 52, -1, -0.55 + w * 0.1, 84, { robe: ['#b0aa8a', '#847f62'] });
  // 篷顶撑篙的船夫
  drawBoatman(ctx, -0.08 * len, -48, 48, -1, -0.3 - w * 0.08, 70, { robe: ['#c9a877', '#9e8156'] });
}

function drawCargoBoat(ctx, cx, yWater, local, phase) {
  const bob = Math.sin(local * 1.9 + phase) * 2.3;
  const rot = Math.sin(local * 1.25 + phase) * 0.012;
  ctx.save();
  // 水面船影
  ctx.save();
  ctx.translate(cx, yWater + 10 + bob * 0.3);
  ctx.scale(1, 0.24);
  softBlob(ctx, 0, 0, 168, 22, '#2f4a42', 0.4);
  ctx.restore();
  ctx.translate(cx, yWater + bob);
  ctx.rotate(rot);
  drawCargoBoatBody(ctx, 300, 8201, local);
  // 船头水花
  ctx.strokeStyle = 'rgba(244,250,242,0.65)';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(-158 - i * 5, 4 + i * 4);
    ctx.quadraticCurveTo(-140 - i * 6, 8 + i * 4, -122 - i * 2, 10 + i * 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSampan(ctx, cx, yWater, local, phase, scale, fx) {
  const bob = Math.sin(local * 2.3 + phase) * 1.7;
  const rot = Math.sin(local * 1.6 + phase) * 0.016;
  const len = 124 * scale;
  ctx.save();
  ctx.save();
  ctx.translate(cx, yWater + 8 + bob * 0.3);
  ctx.scale(1, 0.24);
  softBlob(ctx, 0, 0, 76 * scale, 13, '#2f4a42', 0.34);
  ctx.restore();
  ctx.translate(cx, yWater + bob);
  ctx.rotate(rot);
  if (fx < 0) ctx.scale(-1, 1);
  // 船体
  const P = [
    { x: -len * 0.5, y: -12 }, { x: -len * 0.42, y: 4 }, { x: -len * 0.24, y: 10 }, { x: len * 0.26, y: 10 },
    { x: len * 0.44, y: 3 }, { x: len * 0.5, y: -13 }, { x: len * 0.3, y: -7 }, { x: 0, y: -5 }, { x: -len * 0.3, y: -7 },
  ];
  fillPoly(ctx, sampleCatmullRom(P, 6, true), '#a27a4c', 1);
  ctx.save();
  ctx.beginPath();
  tracePolyline(ctx, sampleCatmullRom(P, 6, true), true);
  ctx.clip();
  const hg = ctx.createLinearGradient(0, -14, 0, 12);
  hg.addColorStop(0, '#c9a067');
  hg.addColorStop(1, '#6b4c2b');
  ctx.fillStyle = hg;
  ctx.fillRect(-len * 0.55, -20, len * 1.1, 36);
  ctx.strokeStyle = 'rgba(56,36,16,0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = -len * 0.44; x < len * 0.44; x += 9) {
    ctx.moveTo(x, -8);
    ctx.lineTo(x - 1.2, 10);
  }
  ctx.stroke();
  ctx.restore();
  line(ctx, sampleCatmullRom(P, 6, true), QM.inkDeep, 2.2, 0.92);
  line(ctx, [{ x: -len * 0.42, y: -9 }, { x: 0, y: -6.6 }, { x: len * 0.41, y: -10 }], 'rgba(246,222,174,0.5)', 1.4, 0.85, true);
  // 乌篷
  ctx.beginPath();
  ctx.moveTo(-len * 0.2, -7);
  ctx.quadraticCurveTo(-len * 0.12, -38, 0, -38);
  ctx.quadraticCurveTo(len * 0.12, -38, len * 0.2, -7);
  ctx.closePath();
  const cg = ctx.createLinearGradient(0, -38, 0, -7);
  cg.addColorStop(0, '#97815e');
  cg.addColorStop(1, '#5a4d39');
  ctx.fillStyle = cg;
  ctx.fill();
  ctx.strokeStyle = QM.inkDeep;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(228,212,170,0.34)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let x = -len * 0.15; x < len * 0.16; x += 9) {
    ctx.moveTo(x, -37);
    ctx.lineTo(x - 2, -8);
  }
  ctx.stroke();
  // 船夫撑篙
  const w = Math.sin(local * 2.4 + phase);
  drawBoatman(ctx, len * 0.32, -6, 32 * scale + 6, 1, 0.58 + w * 0.14, 76 * scale, { robe: ['#8ea3a4', '#5b7480'] });
  // 船头鱼篓
  dot(ctx, -len * 0.34, -6, 6 * scale, '#b58e58', 0.95);
  ctx.strokeStyle = 'rgba(56,36,16,0.7)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(-len * 0.34, -6, 6 * scale, 5 * scale, 0, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

/** 动态汴水：水纹、货船、小舟。须在虹桥缓存之后、主角之前调用。 */
export function drawQingmingWater(ctx, local) {
  ctx.save();
  traceWaterPath(ctx);
  ctx.clip();
  // 流动水纹
  for (let i = 0; i < 26; i += 1) {
    const u = mod1(i * 0.137 + local * 0.028 * ((i % 2 === 0) ? 1 : -1));
    const x = QM_BRIDGE.left + 8 + u * (QM_BRIDGE.right - QM_BRIDGE.left - 16);
    const y = 836 + ((i * 41 + 13) % 152);
    if (y < qmArchBottom(x) + 5) continue;
    waterRipple(ctx, x, y, 12 + (i % 5) * 6, i % 3 === 0 ? '#f2f8ee' : '#4e7770', 1.2 + (i % 2) * 0.5, i % 3 === 0 ? 0.42 : 0.26);
  }
  // 舟船（自远及近；按近景尺度放大，安置在桥下水域 200..800 内）
  drawSampan(ctx, 630, 926, local, 2.2, 0.98, -1);
  drawSampan(ctx, 714, 948, local, 0.7, 1.28, 1);
  ctx.save();
  ctx.translate(392, 938); ctx.scale(1.25, 1.25); ctx.translate(-392, -938);
  drawCargoBoat(ctx, 392, 938, local, 0.4);
  ctx.restore();
  // 货船船尾拖出的白浪
  for (let i = 0; i < 5; i += 1) {
    const u = mod1(i * 0.2 + local * 0.11);
    waterRipple(ctx, 224 + u * 70, 950 + (i % 2) * 5, 24, '#f2f8ee', 2.0, (1 - u) * 0.46);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 动态层二：桥上围观者（回头、指点、惊呼）
// ---------------------------------------------------------------------------

const SPECTATORS = [
  // 围观人数保持稀疏，让桥面与车轮可读；成人 180–216px（主角 606 的 0.30–0.36）
  { w: 236, row: 'near', h: 214, robe: 'indigo', hat: 'straw', arm: 'point', seed: 8311 },
  { w: 300, row: 'far', h: 180, robe: 'ochre', hat: 'straw', arm: 'point', seed: 8313, wide: true, bubble: '好大的嘴！' },
  { w: 452, row: 'far', h: 182, robe: 'ivory', hat: 'cap', arm: 'point', seed: 8319, beard: true, bubble: '铁驴乎？' },
  { w: 612, row: 'far', h: 184, robe: 'yellow', hat: 'straw', arm: 'point', seed: 8323, wide: true, bubble: '好快的脚！' },
  { w: 692, row: 'near', h: 216, robe: 'red', hat: 'straw', arm: 'wave', seed: 8327 },
  { w: 760, row: 'far', h: 182, robe: 'blue', hat: 'cap', arm: 'point', seed: 8329 },
  { w: 340, row: 'near', h: 124, robe: 'blue', hat: 'bun', arm: 'wave', seed: 8316, child: true },
  { w: 724, row: 'near', h: 120, robe: 'blue', hat: 'bun', arm: 'point', seed: 8330, child: true },
  { w: 262, row: 'far', h: 182, robe: 'red', hat: 'cap', arm: 'wave', seed: 8312, bubble: '看！' },
  { w: 786, row: 'far', h: 182, robe: 'red', hat: 'straw', arm: 'wave', seed: 8328, bubble: '了不得！' },
];

/** 桥上围观路人：随主角靠近而回头、抬臂指点、惊跳。heroWorldX = 主角世界 x。 */
export function drawBridgeSpectators(ctx, local, heroWorldX, pass) {
  // pass === 'bubbles'：只补画惊呼气泡；其余调用也一起画人物与气泡（后一次只重绘气泡，位置相同）。
  const drawBody = pass !== 'bubbles';
  const drawBubble = pass === undefined || pass === 'bubbles';
  let cursorL = 0;
  let cursorR = 0;
  ctx.save();
  for (let i = 0; i < SPECTATORS.length; i += 1) {
    const s = SPECTATORS[i];
    const rel = (heroWorldX - s.w) / 200;
    const r = Math.exp(-rel * rel);
    const facing = r > 0.07 ? (heroWorldX >= s.w ? 1 : -1) : (i % 2 === 0 ? 1 : -1);
    const roadY = qmRoadY(s.w);
    const baseFoot = s.row === 'far' ? roadY - 9 : roadY + 21;
    const idle = Math.sin(local * 1.5 + i * 1.7) * 0.8;
    const bounce = s.child ? -Math.abs(Math.sin(local * 9 + i * 1.3)) * 8.0 * r : 0;
    const footY = baseFoot + idle + bounce;
    let arm = s.arm;
    if (r < 0.12) arm = arm === 'point' || arm === 'wave' ? 'fold' : arm;
    if (s.child) arm = 'wave';
    const o = {
      robe: s.robe, hat: s.hat, facing, arm,
      raise: 0.32 + 0.62 * r + 0.06 * Math.sin(local * 7 + i),
      wave: Math.sin(local * 10.5 + i * 1.1) * r,
      lean: facing * 0.07 * r,
      wideEye: r > 0.3,
      mouthOpen: r > 0.32,
      beard: s.beard,
      seed: s.seed,
      accent: i % 3 === 0 ? QM.red : i % 3 === 1 ? QM.indigoDeep : QM.ochre,
    };
    if (drawBody) drawQingmingFigure(ctx, s.w, footY, s.h, o);
    // 惊跳的小动作：身旁两条短动线
    if (drawBody && r > 0.5 && (i % 2 === 0)) {
      ctx.save();
      ctx.strokeStyle = 'rgba(60,46,28,' + (0.44 * r).toFixed(2) + ')';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      const hx = s.w + facing * s.h * 0.4;
      const hy = footY - s.h * 0.86;
      ctx.beginPath();
      ctx.moveTo(hx, hy - 4); ctx.lineTo(hx + facing * 4, hy - 11);
      ctx.moveTo(hx + facing * 6, hy - 1); ctx.lineTo(hx + facing * 12, hy - 7);
      ctx.stroke();
      ctx.restore();
    }
    // 惊呼气泡：位于画面上缘左右两侧的「批注」带（避开题签与主角车轮），细虚线引回说话人
    if (drawBubble && s.bubble && r > 0.34) {
      const a = clamp((r - 0.34) / 0.22, 0, 1);
      const text = s.bubble;
      ctx.save();
      ctx.globalAlpha *= a;
      ctx.font = '600 15px ' + '"STKaiti","KaiTi","Noto Serif SC","SimSun",serif';
      const tw = (typeof ctx.measureText === 'function') ? ctx.measureText(text).width : text.length * 15;
      const bw = tw + 22;
      const bh = 26;
      const dxw = 500 - heroWorldX; // 舞台已 translate(dx)：气泡坐标须用世界坐标书写
      const screenX = s.w + dxw;
      const side = screenX < 500 ? 0 : 1;
      const bx = (side === 0 ? (66 + cursorL) : (948 - cursorR - bw)) - dxw;
      if (side === 0) cursorL += bw + 9; else cursorR += bw + 9;
      const bubbleY = 132;
      // 引回说话人的细虚线（只在画面上缘与人物头顶之间，不穿过车轮）
      const hy2 = footY - s.h * 0.93;
      ctx.save();
      ctx.strokeStyle = 'rgba(118,74,40,0.5)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(bx + bw / 2, bubbleY - bh + 2);
      ctx.quadraticCurveTo((bx + bw / 2 + s.w) / 2, Math.max(bubbleY - bh, hy2) - 40, s.w, hy2);
      ctx.stroke();
      ctx.setLineDash([]);
      dot(ctx, s.w, hy2, 2.5, 'rgba(118,74,40,0.72)', 0.9);
      ctx.restore();
      roundRectPath(ctx, bx, bubbleY - bh, bw, bh, 8);
      ctx.fillStyle = 'rgba(250,243,224,0.95)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(52,40,26,0.82)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#2a2018';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + bw / 2, bubbleY - bh / 2 + 1);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** 近侧栏杆：画在主角之后，形成桥面近景纵深（在桥面板下缘以外，不遮挡脚蹬）。 */
export function drawQingmingNearRail(ctx) {
  const L = QM_BRIDGE.left;
  const R = QM_BRIDGE.right;
  ctx.save();
  for (const [off, lw, col] of [[32, 4.6, QM.woodDeep], [46, 2.6, QM.woodDeep], [32, 1.3, 'rgba(248,224,170,0.42)']]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let w = L + 6; w <= R - 6; w += 6) {
      const y = qmRoadY(w) + off;
      if (w === L + 6) ctx.moveTo(w, y); else ctx.lineTo(w, y);
    }
    ctx.stroke();
  }
  for (let w = L + 12; w <= R - 8; w += 58) {
    const top = qmRoadY(w) + 26;
    const bot = qmRoadY(w) + 50;
    rectFill(ctx, w - 2.8, top, 5.6, bot - top, QM.woodDeep);
    ctx.fillStyle = 'rgba(248,224,170,0.34)';
    ctx.fillRect(w - 2.8, top, 1.6, bot - top);
    dot(ctx, w, top - 2.2, 3.6, QM.woodDeep, 0.96);
  }
  ctx.restore();
}