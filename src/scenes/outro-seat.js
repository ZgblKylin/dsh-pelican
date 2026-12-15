/**
 * Outro 展墙第 22 格：空的新闻发布会席位。
 *
 * 设计坐标为 243 × 136.69 的单格；调用方按缩略图比例缩放。背景（幕布、聚光与地面）与
 * 前景（空椅、长桌、一排无标志麦克风、席卡「鹈鹕（本人）」）分开导出，便于鹈鹕从席位
 * 后方掠过时把前景重画在它上面。全部图形程序化绘制，没有任何真实媒体标志。
 */

import { TAU, traceRoundedRect, FONT_ZH_SERIF, FONT_EN_SERIF, FONT_EN_SANS } from '../kit/index.js';

export const BOOTH_W = 243;
export const BOOTH_H = 136.6875;

const W = BOOTH_W;
const H = BOOTH_H;
const CX = W / 2;

function fillRR(ctx, x, y, w, h, r, fill) {
  ctx.beginPath();
  traceRoundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeRR(ctx, x, y, w, h, r, stroke, lineWidth = 1) {
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  traceRoundedRect(ctx, x, y, w, h, r);
  ctx.stroke();
  ctx.restore();
}

function label(ctx, text, x, y, font, fill, options = {}) {
  const { align = 'center', baseline = 'middle', ls = 0, alpha = 1 } = options;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = font;
  ctx.fillStyle = fill;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if ('letterSpacing' in ctx) ctx.letterSpacing = ls + 'px';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function line(ctx, x0, y0, x1, y1, stroke, width = 1) {
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.restore();
}

/** 背景：深青色幕布、聚光灯、顶部小标、地面。 */
export function drawBoothBackdrop(ctx, flash = 0) {
  ctx.save();
  try {
    let g = ctx.createLinearGradient(0, 0, 0, 112);
    g.addColorStop(0, '#1a2427');
    g.addColorStop(0.52, '#243438');
    g.addColorStop(1, '#121b1d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 112);

    // 幕布褶皱
    for (let i = 0; i < 16; i += 1) {
      const x = 8 + i * 15.2;
      const dark = i % 2 === 0;
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.16)' : 'rgba(214,228,220,0.045)';
      ctx.lineWidth = dark ? 4.6 : 2.6;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.quadraticCurveTo(x + (i % 3 - 1) * 5, 52, x + (i % 2 === 0 ? 2.4 : -2.4), 112);
      ctx.stroke();
    }

    // 拱形壁龛（把视线收到椅子后面）
    ctx.save();
    ctx.strokeStyle = 'rgba(212,185,130,0.22)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    traceRoundedRect(ctx, 55, 12, 133, 98, 34);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(212,185,130,0.10)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    traceRoundedRect(ctx, 60, 17, 123, 93, 30);
    ctx.stroke();
    ctx.fillStyle = 'rgba(6,12,14,0.22)';
    ctx.beginPath();
    traceRoundedRect(ctx, 61, 18, 121, 92, 29);
    ctx.fill();
    ctx.restore();

    // 聚光灯：椅位正上方打下的一束暖光
    const spot = ctx.createRadialGradient(CX, 44, 2, CX, 58, 112);
    spot.addColorStop(0, 'rgba(255,231,178,' + (0.34 + 0.35 * flash).toFixed(3) + ')');
    spot.addColorStop(0.42, 'rgba(255,224,162,' + (0.13 + 0.15 * flash).toFixed(3) + ')');
    spot.addColorStop(1, 'rgba(255,224,162,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, W, 116);

    // 顶部小标（虚构发布会）
    const beam = ctx.createLinearGradient(0, 0, 0, 14);
    beam.addColorStop(0, 'rgba(4,8,9,0.6)');
    beam.addColorStop(1, 'rgba(4,8,9,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, W, 14);
    label(ctx, 'PELICAN TEST  ·  PRESS CONFERENCE', CX, 8.4, '600 4.6px ' + FONT_EN_SANS, 'rgba(226,207,164,0.62)', { ls: 0.95 });
    ctx.fillStyle = 'rgba(226,207,164,0.42)';
    line(ctx, 44, 8.4, 58, 8.4, 'rgba(226,207,164,0.42)', 0.55);
    line(ctx, W - 58, 8.4, W - 44, 8.4, 'rgba(226,207,164,0.42)', 0.55);

    // 地面
    g = ctx.createLinearGradient(0, 108, 0, H);
    g.addColorStop(0, '#2b2520');
    g.addColorStop(0.45, '#1e1a16');
    g.addColorStop(1, '#100d0b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 108, W, H - 108);
    ctx.fillStyle = 'rgba(214,187,132,0.22)';
    ctx.fillRect(0, 108, W, 0.7);

    // 闪光灯照亮整个小房间
    if (flash > 0.002) {
      const wash = ctx.createRadialGradient(CX, 64, 4, CX, 64, 148);
      wash.addColorStop(0, 'rgba(255,246,222,' + (0.22 * flash).toFixed(3) + ')');
      wash.addColorStop(0.6, 'rgba(255,246,222,' + (0.08 * flash).toFixed(3) + ')');
      wash.addColorStop(1, 'rgba(255,246,222,0)');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, W, H);
    }
  } finally {
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ *
 * 前景：空椅子
 * ------------------------------------------------------------------ */

function drawChair(ctx, flash) {
  // 椅子在幕布上的柔影
  const shadow = ctx.createRadialGradient(CX, 76, 6, CX, 78, 64);
  shadow.addColorStop(0, 'rgba(0,0,0,0.34)');
  shadow.addColorStop(0.65, 'rgba(0,0,0,0.14)');
  shadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(54, 16, 136, 98);

  // 椅背木框
  const wood = ctx.createLinearGradient(88, 15, 155, 88);
  wood.addColorStop(0, '#8a6740');
  wood.addColorStop(0.38, '#583d26');
  wood.addColorStop(1, '#2c1c11');
  fillRR(ctx, 88, 15, 67, 74, 12, wood);
  strokeRR(ctx, 88, 15, 67, 74, 12, 'rgba(18,10,5,0.78)', 1.1);
  // 木框上沿高光
  ctx.save();
  ctx.strokeStyle = 'rgba(248,216,156,' + (0.3 + 0.5 * flash).toFixed(3) + ')';
  ctx.lineWidth = 0.8;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(97, 17.2); ctx.lineTo(146, 17.2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(90.6, 27); ctx.lineTo(90.6, 78); ctx.stroke();
  ctx.restore();

  // 皮面靠背
  const leather = ctx.createRadialGradient(113, 34, 3, CX, 52, 58);
  leather.addColorStop(0, '#b06a4d');
  leather.addColorStop(0.32, '#8a4433');
  leather.addColorStop(0.72, '#5f2a21');
  leather.addColorStop(1, '#3a1613');
  fillRR(ctx, 93, 20.5, 57, 63, 9, leather);
  strokeRR(ctx, 93, 20.5, 57, 63, 9, 'rgba(24,10,7,0.82)', 1);
  // 靠背内侧一圈压线
  ctx.save();
  ctx.strokeStyle = 'rgba(40,16,11,0.38)';
  ctx.lineWidth = 0.65;
  ctx.beginPath(); traceRoundedRect(ctx, 96.5, 24, 50, 56, 6.5); ctx.stroke();
  ctx.restore();

  // 拉扣软包：菱格压线与纽扣
  ctx.save();
  ctx.strokeStyle = 'rgba(36,13,9,0.32)';
  ctx.lineWidth = 0.6;
  const buttonsX = [105, CX, 138];
  const buttonsY = [33, 47.5, 62];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      const bx = buttonsX[c];
      const by = buttonsY[r];
      if (c < 2) {
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(buttonsX[c + 1], buttonsY[r] + 7.2); ctx.stroke();
      }
      if (c > 0) {
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(buttonsX[c - 1], buttonsY[r] + 7.2); ctx.stroke();
      }
    }
  }
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      const bx = buttonsX[c];
      const by = buttonsY[r];
      ctx.fillStyle = 'rgba(32,11,8,0.78)';
      ctx.beginPath(); ctx.arc(bx, by, 1.25, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,206,168,' + (0.25 + 0.45 * flash).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(bx - 0.45, by - 0.5, 0.45, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
  // 靠背受光弧
  ctx.save();
  ctx.strokeStyle = 'rgba(255,226,190,' + (0.2 + 0.55 * flash).toFixed(3) + ')';
  ctx.lineWidth = 0.85;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(99, 42); ctx.quadraticCurveTo(97.5, 29, 109, 24.5); ctx.stroke();
  ctx.restore();

  // 座垫（空的，微微有受压的凹面高光）
  const seat = ctx.createLinearGradient(0, 79, 0, 97);
  seat.addColorStop(0, '#b36b4e');
  seat.addColorStop(0.4, '#864133');
  seat.addColorStop(1, '#451d17');
  fillRR(ctx, 87, 79, 69, 18, 6, seat);
  strokeRR(ctx, 87, 79, 69, 18, 6, 'rgba(24,10,7,0.86)', 1.05);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,220,180,' + (0.22 + 0.45 * flash).toFixed(3) + ')';
  ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.ellipse(CX, 83.5, 23, 2.3, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.restore();
  // 座垫前沿木条
  const rail = ctx.createLinearGradient(0, 96, 0, 101);
  rail.addColorStop(0, '#6e5030');
  rail.addColorStop(1, '#332114');
  fillRR(ctx, 85, 96, 73, 5.4, 2.4, rail);
  strokeRR(ctx, 85, 96, 73, 5.4, 2.4, 'rgba(18,10,5,0.8)', 0.7);

  // 扶手
  const armWood = ctx.createLinearGradient(0, 66, 0, 74);
  armWood.addColorStop(0, '#8a6740');
  armWood.addColorStop(1, '#46301d');
  fillRR(ctx, 78, 66, 27, 6.2, 3, armWood);
  strokeRR(ctx, 78, 66, 27, 6.2, 3, 'rgba(18,10,5,0.78)', 0.8);
  fillRR(ctx, 80.4, 70, 5.2, 22, 2.2, armWood);
  strokeRR(ctx, 80.4, 70, 5.2, 22, 2.2, 'rgba(18,10,5,0.78)', 0.7);
  fillRR(ctx, 138, 66, 27, 6.2, 3, armWood);
  strokeRR(ctx, 138, 66, 27, 6.2, 3, 'rgba(18,10,5,0.78)', 0.8);
  fillRR(ctx, 157.4, 70, 5.2, 22, 2.2, armWood);
  strokeRR(ctx, 157.4, 70, 5.2, 22, 2.2, 'rgba(18,10,5,0.78)', 0.7);
  // 扶手受光边
  ctx.save();
  ctx.strokeStyle = 'rgba(248,216,156,' + (0.26 + 0.5 * flash).toFixed(3) + ')';
  ctx.lineWidth = 0.65; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(82, 67.4); ctx.lineTo(101, 67.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(142, 67.4); ctx.lineTo(161, 67.4); ctx.stroke();
  ctx.restore();

  // 木框铜钉
  for (const [sx, sy] of [[93, 19.4], [150, 19.4], [91.2, 82], [151.8, 82]]) {
    ctx.fillStyle = 'rgba(214,176,108,0.72)';
    ctx.beginPath(); ctx.arc(sx, sy, 0.95, 0, TAU); ctx.fill();
  }

  if (flash > 0.002) {
    const shine = ctx.createRadialGradient(112, 34, 1, 112, 42, 58);
    shine.addColorStop(0, 'rgba(255,240,214,' + (0.32 * flash).toFixed(3) + ')');
    shine.addColorStop(1, 'rgba(255,240,214,0)');
    ctx.fillStyle = shine;
    ctx.fillRect(82, 14, 80, 72);
  }
}

/* ------------------------------------------------------------------ *
 * 前景：长桌与桌上物
 * ------------------------------------------------------------------ */

function drawTable(ctx, flash) {
  // 桌面（后窄前宽的透视梯形）
  const top = ctx.createLinearGradient(0, 94, 0, 104);
  top.addColorStop(0, '#7d5a38');
  top.addColorStop(0.55, '#604329');
  top.addColorStop(1, '#48301d');
  ctx.beginPath();
  ctx.moveTo(11, 94); ctx.lineTo(232, 94); ctx.lineTo(241, 104); ctx.lineTo(2, 104);
  ctx.closePath();
  ctx.fillStyle = top;
  ctx.fill();
  // 桌面上的聚光反光
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(11, 94); ctx.lineTo(232, 94); ctx.lineTo(241, 104); ctx.lineTo(2, 104);
  ctx.closePath(); ctx.clip();
  const sheen = ctx.createRadialGradient(CX, 99, 2, CX, 99, 86);
  sheen.addColorStop(0, 'rgba(255,224,166,' + (0.24 + 0.45 * flash).toFixed(3) + ')');
  sheen.addColorStop(1, 'rgba(255,224,166,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 92, W, 14);
  ctx.restore();
  // 桌沿高光
  line(ctx, 3, 104, W - 3, 104, 'rgba(244,206,144,' + (0.34 + 0.5 * flash).toFixed(3) + ')', 0.9);

  // 桌前挡板
  const front = ctx.createLinearGradient(0, 104, 0, 131);
  front.addColorStop(0, '#442e1e');
  front.addColorStop(0.45, '#2f2015');
  front.addColorStop(1, '#1a110b');
  ctx.fillStyle = front;
  ctx.fillRect(2, 104.4, 239, 27);
  // 木纹与金色镶嵌线
  ctx.fillStyle = 'rgba(204,171,116,0.5)';
  ctx.fillRect(9, 108.2, 225, 0.65);
  ctx.fillStyle = 'rgba(204,171,116,0.32)';
  ctx.fillRect(9, 126.4, 225, 0.5);
  for (const x of [22, 30, 211, 219]) {
    line(ctx, x, 110.8, x, 125, 'rgba(20,12,7,0.5)', 0.6);
  }
  // 挡板中央的小字（虚构发布会名）
  label(ctx, '鹈鹕测试 · 新闻发布会', CX, 118.8, '600 6.6px ' + FONT_ZH_SERIF, 'rgba(220,192,140,0.62)', { ls: 1.8 });
  ctx.fillStyle = 'rgba(220,192,140,0.4)';
  for (const sx of [CX - 46, CX + 46]) {
    ctx.beginPath(); ctx.moveTo(sx, 118.8 - 1.8); ctx.lineTo(sx + 1.8, 118.8); ctx.lineTo(sx, 118.8 + 1.8); ctx.lineTo(sx - 1.8, 118.8); ctx.closePath(); ctx.fill();
  }
  // 挡板两侧的暗角
  const side = ctx.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, 'rgba(0,0,0,0.34)');
  side.addColorStop(0.16, 'rgba(0,0,0,0)');
  side.addColorStop(0.84, 'rgba(0,0,0,0)');
  side.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = side;
  ctx.fillRect(2, 104.4, 239, 27);
  // 最下方地面
  const fl = ctx.createLinearGradient(0, 131, 0, H);
  fl.addColorStop(0, '#120e0b');
  fl.addColorStop(1, '#090706');
  ctx.fillStyle = fl;
  ctx.fillRect(0, 131.4, W, H - 131.4);
}

function drawMic(ctx, mic, flash, seed) {
  const { x, tx, ty, kind } = mic;
  // 桌面上的底座
  ctx.fillStyle = 'rgba(10,6,4,0.55)';
  ctx.beginPath(); ctx.ellipse(x + 0.6, 96.4, 5.2, 1.5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#262a2e';
  ctx.beginPath(); ctx.ellipse(x, 95.4, 4.2, 1.35, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(196,202,206,0.45)';
  ctx.beginPath(); ctx.ellipse(x - 1, 94.9, 1.9, 0.5, 0, 0, TAU); ctx.fill();
  // 支杆
  const ang = Math.atan2(ty - 95, tx - x);
  line(ctx, x, 95, tx, ty, '#22262a', 1.55);
  line(ctx, x - 0.2, 94.6, tx - 0.2, ty, 'rgba(172,180,186,0.62)', 0.62);
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(ang + Math.PI / 2);
  if (kind === 'foam') {
    const r = mic.r || 5.6;
    const gr = ctx.createRadialGradient(-r * 0.35, -r * 0.4, 0.5, 0, 0, r);
    gr.addColorStop(0, '#6d7276');
    gr.addColorStop(0.55, '#3d4145');
    gr.addColorStop(1, '#1c1f22');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(14,16,18,0.72)'; ctx.lineWidth = 0.55; ctx.stroke();
    // 海绵细孔
    ctx.fillStyle = 'rgba(12,14,16,0.28)';
    const rnd = (s) => { const v = Math.sin(s * 12.9898 + seed * 78.233) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < 9; i += 1) {
      ctx.beginPath(); ctx.arc((rnd(i) - 0.5) * r * 1.3, (rnd(i + 31) - 0.5) * r * 1.3, 0.38, 0, TAU); ctx.fill();
    }
    // 环带
    ctx.strokeStyle = 'rgba(10,12,14,0.7)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0.25, Math.PI - 0.25); ctx.stroke();
    // 高光
    ctx.strokeStyle = 'rgba(238,240,236,' + (0.22 + 0.55 * flash).toFixed(3) + ')';
    ctx.lineWidth = 0.7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.72, Math.PI * 1.12, Math.PI * 1.52); ctx.stroke();
  } else if (kind === 'capsule') {
    // 手持式银灰话筒：柄 + 网头 + 环
    fillRR(ctx, -2.3, 1.4, 4.6, 12.5, 2, '#3e4449');
    fillRR(ctx, -2.3, 1.4, 1.5, 12.5, 1, 'rgba(168,176,182,0.35)');
    line(ctx, -2.4, 8, 2.4, 8, 'rgba(190,196,200,0.48)', 0.7);
    const hg = ctx.createLinearGradient(-4.5, -1, 4.5, 1);
    hg.addColorStop(0, '#eef0ee');
    hg.addColorStop(0.35, '#a9afb3');
    hg.addColorStop(0.75, '#666c71');
    hg.addColorStop(1, '#3d4246');
    fillRR(ctx, -4.2, -10.5, 8.4, 12.4, 4.1, hg);
    strokeRR(ctx, -4.2, -10.5, 8.4, 12.4, 4.1, 'rgba(20,22,24,0.65)', 0.5);
    // 网罩横纹
    ctx.save();
    ctx.strokeStyle = 'rgba(36,40,44,0.42)'; ctx.lineWidth = 0.42;
    for (let i = -8; i <= -1.5; i += 1.6) {
      ctx.beginPath(); ctx.moveTo(-3.6, i); ctx.lineTo(3.6, i); ctx.stroke();
    }
    ctx.restore();
    fillRR(ctx, -4.5, 1.4, 9, 2.4, 1.1, 'rgba(30,34,37,0.85)');
    ctx.strokeStyle = 'rgba(244,246,240,' + (0.26 + 0.58 * flash).toFixed(3) + ')';
    ctx.lineWidth = 0.62; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-2.6, -8.6); ctx.lineTo(-2.6, -2.4); ctx.stroke();
  } else {
    // 圆头金属话筒
    fillRR(ctx, -2.5, 0.8, 5, 11.4, 2.1, '#4a5055');
    fillRR(ctx, -2.5, 0.8, 1.7, 11.4, 1, 'rgba(186,192,196,0.37)');
    const hg = ctx.createRadialGradient(-1.8, -4.6, 0.4, 0, -2.6, 6.2);
    hg.addColorStop(0, '#f3f4ef');
    hg.addColorStop(0.4, '#aeb3b6');
    hg.addColorStop(0.8, '#5f656a');
    hg.addColorStop(1, '#33383c');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(0, -2.9, 5.1, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(18,20,22,0.66)'; ctx.lineWidth = 0.55; ctx.stroke();
    ctx.strokeStyle = 'rgba(38,42,46,0.5)'; ctx.lineWidth = 0.42;
    ctx.beginPath(); ctx.arc(0, -2.9, 3.6, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4.9, -2.9); ctx.lineTo(4.9, -2.9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -7.8); ctx.lineTo(0, 2); ctx.stroke();
    fillRR(ctx, -5.1, 1.1, 10.2, 2.1, 1.05, 'rgba(32,36,39,0.88)');
    ctx.strokeStyle = 'rgba(248,250,244,' + (0.3 + 0.58 * flash).toFixed(3) + ')';
    ctx.lineWidth = 0.66; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, -2.9, 3.5, Math.PI * 1.12, Math.PI * 1.52); ctx.stroke();
  }
  ctx.restore();
}

function drawDeskItems(ctx, flash) {
  // 左侧一叠新闻稿
  ctx.save();
  ctx.translate(36, 95.4);
  ctx.rotate(-0.05);
  fillRR(ctx, -10, -3.6, 22, 5.6, 0.6, '#d9d2be');
  ctx.save(); ctx.rotate(0.035); fillRR(ctx, -9, -4.4, 22, 5.6, 0.6, '#efe9d7'); ctx.restore();
  line(ctx, -7, -2.4, 9, -2.4, 'rgba(70,66,58,0.35)', 0.45);
  line(ctx, -7, -0.8, 6, -0.8, 'rgba(70,66,58,0.28)', 0.45);
  ctx.restore();

  // 右侧一杯水
  ctx.save();
  ctx.translate(205, 88.5);
  const glass = ctx.createLinearGradient(0, 0, 9, 0);
  glass.addColorStop(0, 'rgba(214,232,232,0.46)');
  glass.addColorStop(0.5, 'rgba(160,190,194,0.18)');
  glass.addColorStop(1, 'rgba(232,244,242,0.5)');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.moveTo(-4.4, -8); ctx.lineTo(4.4, -8); ctx.lineTo(3.1, 8); ctx.lineTo(-3.1, 8); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(228,240,238,0.5)'; ctx.lineWidth = 0.55; ctx.stroke();
  ctx.fillStyle = 'rgba(196,222,224,0.26)';
  ctx.beginPath(); ctx.ellipse(0, 1.5, 3.35, 1, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,248,0.55)';
  ctx.beginPath(); ctx.ellipse(0, 1.5, 3.35, 1, 0, 0, TAU); ctx.strokeStyle = 'rgba(240,248,244,0.4)'; ctx.lineWidth = 0.4; ctx.stroke();
  line(ctx, -2.8, -6.4, -2.1, 5.8, 'rgba(255,255,250,0.42)', 0.6);
  ctx.restore();

  // 六支没有台标的话筒，从两边向中间微倾
  const mics = [
    { x: 56.5, tx: 66, ty: 62.5, kind: 'foam', r: 5.8 },
    { x: 76.5, tx: 86.5, ty: 54, kind: 'capsule' },
    { x: 97, tx: 104.5, ty: 60.5, kind: 'ball' },
    { x: 146, tx: 138.5, ty: 60.5, kind: 'ball' },
    { x: 166.5, tx: 156.5, ty: 54, kind: 'capsule' },
    { x: 186.5, tx: 177, ty: 62.5, kind: 'foam', r: 5.8 },
  ];
  for (let i = 0; i < mics.length; i += 1) drawMic(ctx, mics[i], flash, i + 1);

  // 席卡「鹈鹕（本人）」
  ctx.save();
  ctx.translate(CX, 103.5);
  // 立卡在桌面上的小影子
  ctx.fillStyle = 'rgba(8,5,3,0.45)';
  ctx.beginPath(); ctx.ellipse(0.6, 11.2, 43, 2.6, 0, 0, TAU); ctx.fill();
  // 卡面（略呈梯形，上窄下宽一点）
  const card = ctx.createLinearGradient(0, -12.5, 0, 11.2);
  card.addColorStop(0, '#fbf6e8');
  card.addColorStop(0.24, '#f2ead6');
  card.addColorStop(1, '#d8ceb5');
  ctx.beginPath();
  ctx.moveTo(-38.2, -11.6); ctx.lineTo(38.2, -11.6); ctx.lineTo(40.6, 10.6); ctx.lineTo(-40.6, 10.6);
  ctx.closePath();
  ctx.fillStyle = card;
  ctx.fill();
  ctx.strokeStyle = 'rgba(72,54,30,0.65)';
  ctx.lineWidth = 0.75;
  ctx.stroke();
  // 顶部折边
  ctx.fillStyle = 'rgba(255,252,242,0.6)';
  ctx.beginPath(); ctx.moveTo(-38.2, -11.6); ctx.lineTo(38.2, -11.6); ctx.lineTo(37.9, -9.2); ctx.lineTo(-37.9, -9.2); ctx.closePath(); ctx.fill();
  line(ctx, -36.8, -8.8, 36.8, -8.8, 'rgba(120,94,52,0.35)', 0.5);
  // 文字：鹈鹕（本人）
  label(ctx, '鹈鹕（本人）', 0, 0.9, '700 12.2px ' + FONT_ZH_SERIF, '#1d1a16', { ls: 0.35 });
  line(ctx, -20, 7.2, 20, 7.2, 'rgba(120,94,52,0.35)', 0.55);
  // 闪光时的反光
  if (flash > 0.002) {
    ctx.fillStyle = 'rgba(255,250,232,' + (0.42 * flash).toFixed(3) + ')';
    ctx.beginPath(); ctx.moveTo(-38.2, -11.6); ctx.lineTo(38.2, -11.6); ctx.lineTo(40.6, 10.6); ctx.lineTo(-40.6, 10.6); ctx.closePath(); ctx.fill();
    label(ctx, '鹈鹕（本人）', 0, 0.9, '700 12.2px ' + FONT_ZH_SERIF, '#1d1a16', { ls: 0.35 });
  }
  ctx.restore();
}

/** 前景：椅子、长桌与桌上的一切；掠过时会在鹈鹕之上重画一次。 */
export function drawBoothForeground(ctx, flash = 0) {
  ctx.save();
  try {
    drawChair(ctx, flash);
    drawTable(ctx, flash);
    drawDeskItems(ctx, flash);
  } finally {
    ctx.restore();
  }
}

export default { BOOTH_W, BOOTH_H, drawBoothBackdrop, drawBoothForeground };
