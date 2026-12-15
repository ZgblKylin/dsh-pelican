/**
 * 版块 16 · 示波器矢量图 / Oscilloscope Vector Display（1950s）
 *
 * 整幅钉屏：withScreenSpace(ctx, env) 撤销舞台卷轴位移，用 env.screenPose（未平移的居中姿势）
 * 画整台虚构的 1950s 阴极射线矢量示波器 PT-57。CRT 圆屏内为纯单色荧光绿 #39FF14 的矢量波形、
 * 刻度网格与由共享 pose 逐点线描的鹈鹕 × 自行车；基线高频扫描抖动带磷光余辉。
 *
 * 小梗：扳动 TIME/DIV 旋钮到 X-Y 档，鹈鹕与单车被 pose 点的李萨如 + 旋转映射拧成一团高速旋转的
 * 李萨如图形；下一拍拧回瞬间恢复。local 3.0 起拧错、3.85 拧回（env.cues.oscKnob）。
 * 15→16 过框强拍（local 0 起约 0.85s）叠加更亮的白绿通电余辉与锯齿电弧。
 */

import {
  TAU, clamp, lerp, smoothstep, hash2, seededRandom, traceRoundedRect, drawGrain,
  FONT_ZH_SANS, FONT_ZH_SERIF, FONT_EN_SANS, FONT_EN_SERIF, FONT_MONO,
} from '../kit/index.js';
import { withScreenSpace } from '../kit/index.js';
import { computePose } from '../rig/index.js';
import {
  drawScopeHero, drawScopeElectrify,
} from './oscilloscope-hero.js';

export const meta = {
  id: 'oscilloscope',
  titleZh: '示波器矢量图',
  titleEn: 'Oscilloscope Vector Display',
  era: '1950s',
};

const GREEN = '#39FF14';
const CX = 500;
const CY = 505;
const CR = 456;
const BEZEL = 486;
const CH = { x: -360, y: 6, w: 1720, h: 988, r: 26 };
const K = { x: 1170, y: 290, r: 76 };
const DIAL_R = 116;
const READ = { x: 1053, y: 56, w: 234, h: 56 };
const KNOB_BASE = (-60 * Math.PI) / 180;
const KNOB_TWIST = (40 * Math.PI) / 180;

const LABELS = ['10m', '5m', '2m', 'X-Y', '0.5m', '0.2m', '0.1m', '50µ'];

/* ------------------------------------------------------------------ */
/* 小工具                                                              */
/* ------------------------------------------------------------------ */

function rgba(r, g, b, a) {
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

function rrPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  traceRoundedRect(ctx, x, y, w, h, r);
}

function text(ctx, str, x, y, opts) {
  const o = opts || {};
  ctx.save();
  ctx.font = o.font || ('500 11px ' + FONT_MONO);
  ctx.fillStyle = o.fill || 'rgba(188,255,180,0.72)';
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.baseline || 'middle';
  if ('letterSpacing' in ctx) ctx.letterSpacing = (o.ls || 0) + 'px';
  if (o.alpha !== undefined && typeof ctx.globalAlpha === 'number') ctx.globalAlpha *= o.alpha;
  if (o.stroke) {
    ctx.strokeStyle = o.stroke;
    ctx.lineWidth = o.strokeWidth || 1;
    ctx.strokeText(str, x, y);
  }
  ctx.fillText(str, x, y);
  ctx.restore();
}

function circle(ctx, x, y, r, fill, stroke, lw) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}

/* ------------------------------------------------------------------ */
/* 静态面板：背景、机壳、左/右面板、CRT 底座与刻度网格                    */
/* ------------------------------------------------------------------ */

function drawBackdropRaw(c) {
  const g = c.createRadialGradient(500, 490, 160, 500, 490, 1250);
  g.addColorStop(0, '#0b1714');
  g.addColorStop(0.45, '#07100e');
  g.addColorStop(1, '#020504');
  c.fillStyle = g;
  c.fillRect(-520, -80, 2060, 1180);
  // 实验台面上极淡的等距刻度线
  c.save();
  c.strokeStyle = 'rgba(57,255,20,0.045)';
  c.lineWidth = 1;
  for (let k = 0; k < 16; k += 1) {
    c.beginPath();
    c.moveTo(-400, 40 + k * 64);
    c.lineTo(1400, 40 + k * 64);
    c.stroke();
  }
  c.restore();
}

function drawScrew(c, x, y, r, rot) {
  const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 0.5, x, y, r);
  g.addColorStop(0, '#6d7d78');
  g.addColorStop(0.55, '#37443f');
  g.addColorStop(1, '#111917');
  circle(c, x, y, r, g, 'rgba(170,200,180,0.35)', 1.2);
  c.save();
  c.translate(x, y);
  c.rotate(rot || 0.4);
  c.strokeStyle = 'rgba(4,8,8,0.88)';
  c.lineWidth = r * 0.32;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-r * 0.62, 0);
  c.lineTo(r * 0.62, 0);
  c.stroke();
  c.restore();
  c.beginPath();
  c.arc(x, y, r + 2.4, 0, TAU);
  c.strokeStyle = 'rgba(0,0,0,0.5)';
  c.lineWidth = 1.6;
  c.stroke();
}

function drawChassisRaw(c) {
  // 投影
  rrPath(c, CH.x + 10, CH.y + 12, CH.w, CH.h, CH.r);
  c.fillStyle = 'rgba(0,0,0,0.6)';
  c.fill();
  // 金属机身
  const g = c.createLinearGradient(0, CH.y, 0, CH.y + CH.h);
  g.addColorStop(0, '#2e3b38');
  g.addColorStop(0.16, '#1c2725');
  g.addColorStop(0.55, '#111a18');
  g.addColorStop(1, '#070c0b');
  rrPath(c, CH.x, CH.y, CH.w, CH.h, CH.r);
  c.fillStyle = g;
  c.fill();
  // 拉丝纹
  c.save();
  rrPath(c, CH.x, CH.y, CH.w, CH.h, CH.r);
  c.clip();
  for (let i = 0; i < 46; i += 1) {
    const y = CH.y + 8 + i * 21.6;
    c.strokeStyle = i % 3 === 0 ? 'rgba(200,230,210,0.035)' : 'rgba(0,0,0,0.10)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(CH.x, y + Math.sin(i * 1.7) * 2);
    c.lineTo(CH.x + CH.w, y + Math.cos(i * 1.3) * 2);
    c.stroke();
  }
  c.restore();
  // 边框高光与阴影
  rrPath(c, CH.x + 1.6, CH.y + 1.6, CH.w - 3.2, CH.h - 3.2, CH.r - 1.5);
  const edge = c.createLinearGradient(0, CH.y, 0, CH.y + CH.h);
  edge.addColorStop(0, 'rgba(206,232,212,0.5)');
  edge.addColorStop(0.2, 'rgba(130,160,145,0.2)');
  edge.addColorStop(0.75, 'rgba(40,60,52,0.25)');
  edge.addColorStop(1, 'rgba(0,0,0,0.6)');
  c.strokeStyle = edge;
  c.lineWidth = 3;
  c.stroke();
  rrPath(c, CH.x + 10, CH.y + 10, CH.w - 20, CH.h - 20, CH.r - 6);
  c.strokeStyle = 'rgba(0,0,0,0.5)';
  c.lineWidth = 2;
  c.stroke();
  // 四角与边中螺丝
  for (const [sx, sy] of [
    [CH.x + 30, CH.y + 30], [CH.x + CH.w - 30, CH.y + 30],
    [CH.x + 30, CH.y + CH.h - 30], [CH.x + CH.w - 30, CH.y + CH.h - 30],
    [CH.x + CH.w / 2, CH.y + 20], [CH.x + CH.w / 2, CH.y + CH.h - 20],
  ]) drawScrew(c, sx, sy, 6.5, 0.3 + (sx % 3) * 0.5);
}

function drawTitlePlateRaw(c) {
  const x = -338;
  const y = 46;
  const w = 308;
  const h = 250;
  rrPath(c, x + 3, y + 4, w, h, 8);
  c.fillStyle = 'rgba(0,0,0,0.55)';
  c.fill();
  rrPath(c, x, y, w, h, 8);
  const g = c.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#0c1915');
  g.addColorStop(0.5, '#071310');
  g.addColorStop(1, '#040c0a');
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = 'rgba(57,255,20,0.46)';
  c.lineWidth = 1.8;
  c.stroke();
  rrPath(c, x + 5, y + 5, w - 10, h - 10, 5);
  c.strokeStyle = 'rgba(57,255,20,0.16)';
  c.lineWidth = 1;
  c.stroke();
  // 四角装饰
  c.save();
  c.strokeStyle = 'rgba(190,255,180,0.7)';
  c.lineWidth = 1.8;
  for (const [cx, cy, dx, dy] of [[x + 12, y + 12, 1, 1], [x + w - 12, y + 12, -1, 1], [x + 12, y + h - 12, 1, -1], [x + w - 12, y + h - 12, -1, -1]]) {
    c.beginPath();
    c.moveTo(cx + dx * 10, cy);
    c.lineTo(cx, cy);
    c.lineTo(cx, cy + dy * 10);
    c.stroke();
  }
  c.restore();

  const mx = x + w / 2;
  text(c, 'PELITRON  ·  PRECISION INSTRUMENTS', mx, y + 21, { font: '600 8.5px ' + FONT_MONO, fill: 'rgba(190,255,182,0.62)', align: 'center', ls: 1.5 });

  // 微型波形装饰
  c.save();
  c.strokeStyle = 'rgba(57,255,20,0.62)';
  c.lineWidth = 1.5;
  c.beginPath();
  for (let i = 0; i <= 120; i += 1) {
    const px = mx - 120 + i * 2;
    const py = y + 36 + Math.sin(i * 0.16) * 4 * Math.exp(-i * 0.008);
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.stroke();
  c.restore();

  // 中文片名（示波器丝印主标题）
  c.save();
  c.shadowColor = 'rgba(57,255,20,0.55)';
  c.shadowBlur = 14;
  text(c, '示波器矢量图', mx, y + 78, { font: '800 43px ' + FONT_ZH_SANS, fill: '#e8ffe2', align: 'center', ls: 1 });
  c.restore();
  text(c, 'Oscilloscope Vector Display', mx, y + 121, { font: '600 18.5px ' + FONT_EN_SANS, fill: '#b9ffb0', align: 'center', ls: 0.2 });

  // 分隔线与年代
  c.save();
  c.strokeStyle = 'rgba(170,255,160,0.5)';
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(mx - 122, y + 141);
  c.lineTo(mx - 16, y + 141);
  c.moveTo(mx + 16, y + 141);
  c.lineTo(mx + 122, y + 141);
  c.stroke();
  c.fillStyle = 'rgba(215,255,205,0.9)';
  c.save();
  c.translate(mx, y + 141);
  c.rotate(Math.PI / 4);
  c.fillRect(-3.6, -3.6, 7.2, 7.2);
  c.restore();
  c.restore();
  text(c, '1950s', mx, y + 164, { font: '700 23px ' + FONT_MONO, fill: '#e8ffe2', align: 'center', ls: 6 });
  text(c, 'CATHODE-RAY VECTOR OSCILLOSCOPE', mx, y + 192, { font: '600 8.5px ' + FONT_MONO, fill: 'rgba(170,240,165,0.62)', align: 'center', ls: 1.4 });
  text(c, 'MODEL PT-57  ·  5 MHz  ·  3.5 kV', mx, y + 209, { font: '600 9px ' + FONT_MONO, fill: 'rgba(170,240,165,0.5)', align: 'center', ls: 1.1 });
  text(c, '鹈鹕电子仪器厂 · 矢量示波器', mx, y + 228, { font: '600 10.5px ' + FONT_ZH_SANS, fill: 'rgba(170,240,165,0.55)', align: 'center', ls: 1.6 });
}

function drawLeftBayRaw(c) {
  const bx = -184;
  // 品牌标
  c.save();
  c.shadowColor = 'rgba(57,255,20,0.4)';
  c.shadowBlur = 10;
  text(c, 'PELITRON', bx, 336, { font: '800 31px ' + FONT_EN_SANS, fill: 'rgba(205,255,198,0.9)', align: 'center', ls: 7 });
  c.restore();
  text(c, 'PRECISION CATHODE-RAY INSTRUMENTS', bx, 360, { font: '600 8.2px ' + FONT_MONO, fill: 'rgba(170,240,165,0.5)', align: 'center', ls: 1.5 });
  text(c, 'EST. 1950  ·  PELICAN ELECTRONIC WORKS', bx, 376, { font: '600 8.2px ' + FONT_MONO, fill: 'rgba(170,240,165,0.38)', align: 'center', ls: 1.1 });

  // 分隔线
  c.strokeStyle = 'rgba(57,255,20,0.22)';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(-330, 405);
  c.lineTo(-38, 405);
  c.stroke();

  // 电源区
  text(c, 'POWER', -326, 436, { font: '700 11px ' + FONT_MONO, fill: 'rgba(190,255,180,0.72)', ls: 2.4 });
  // 拨动开关
  rrPath(c, -326, 456, 30, 52, 6);
  c.fillStyle = '#050b0a';
  c.fill();
  c.strokeStyle = 'rgba(57,255,20,0.42)';
  c.lineWidth = 1.5;
  c.stroke();
  // ON 档（向上）
  c.beginPath();
  c.moveTo(-319, 468);
  c.lineTo(-303, 468);
  c.lineTo(-306, 482);
  c.lineTo(-316, 482);
  c.closePath();
  const lg = c.createLinearGradient(-319, 468, -303, 482);
  lg.addColorStop(0, '#99b5a4');
  lg.addColorStop(0.5, '#dff5e2');
  lg.addColorStop(1, '#4b6458');
  c.fillStyle = lg;
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.5)';
  c.lineWidth = 1;
  c.stroke();
  text(c, 'ON', -326 + 15, 446, { font: '600 8px ' + FONT_MONO, fill: 'rgba(190,255,180,0.55)', align: 'center', ls: 1 });
  text(c, 'OFF', -326 + 15, 520, { font: '600 8px ' + FONT_MONO, fill: 'rgba(190,255,180,0.55)', align: 'center', ls: 1 });
  // 指示灯座（灯芯动态点亮）
  circle(c, -250, 480, 13, '#07110e', 'rgba(160,220,170,0.5)', 2);
  circle(c, -250, 480, 9, '#0a1913', 'rgba(57,255,20,0.35)', 1.2);
  text(c, 'PILOT', -250, 504, { font: '600 7.5px ' + FONT_MONO, fill: 'rgba(190,255,180,0.5)', align: 'center', ls: 1.2 });
  // 规格文本
  text(c, 'AC 110–240 V', -222, 460, { font: '600 11px ' + FONT_MONO, fill: 'rgba(190,255,180,0.75)', ls: 0.6 });
  text(c, '50/60 Hz  ·  45 W', -222, 478, { font: '500 10px ' + FONT_MONO, fill: 'rgba(170,240,165,0.55)', ls: 0.5 });
  text(c, 'FUSE 2 A  ·  SLOW', -222, 496, { font: '500 9.5px ' + FONT_MONO, fill: 'rgba(170,240,165,0.42)', ls: 0.5 });

  c.strokeStyle = 'rgba(57,255,20,0.22)';
  c.beginPath();
  c.moveTo(-330, 536);
  c.lineTo(-38, 536);
  c.stroke();

  // 校准旋钮（静态）
  drawSmallKnobStatic(c, -282, 610, 25, -0.75, 'CAL', '1 kHz  0.2 V');
  text(c, 'CALIBRATOR', -242, 596, { font: '700 10px ' + FONT_MONO, fill: 'rgba(190,255,180,0.72)', ls: 1.8 });
  text(c, '方波校验 · 垂直 1 V', -242, 614, { font: '500 10px ' + FONT_ZH_SANS, fill: 'rgba(170,240,165,0.5)', ls: 0.8 });
  text(c, 'VERT  ·  AUTO TRIG', -242, 630, { font: '500 9px ' + FONT_MONO, fill: 'rgba(170,240,165,0.4)', ls: 0.8 });

  c.strokeStyle = 'rgba(57,255,20,0.22)';
  c.beginPath();
  c.moveTo(-330, 664);
  c.lineTo(-38, 664);
  c.stroke();

  // 触摸危险/高频高压小标
  text(c, 'CAUTION — HIGH VOLTAGE', -326, 690, { font: '700 9.5px ' + FONT_MONO, fill: 'rgba(220,255,200,0.62)', ls: 1.6 });
  text(c, '3.5 kV CATHODE SUPPLY · 请勿打开机盖', -326, 708, { font: '500 9.5px ' + FONT_ZH_SANS, fill: 'rgba(190,255,180,0.46)', ls: 0.6 });
  text(c, 'PHOSPHOR P31  ·  余辉 0.25 ms  ·  单色绿', -326, 726, { font: '500 9.5px ' + FONT_ZH_SANS, fill: 'rgba(170,240,165,0.4)', ls: 0.5 });

  // 散热格栅
  for (let i = 0; i < 9; i += 1) {
    rrPath(c, -326, 762 + i * 18, 288, 7, 3.5);
    c.fillStyle = '#040908';
    c.fill();
    c.strokeStyle = 'rgba(170,220,180,0.11)';
    c.lineWidth = 1;
    c.stroke();
  }
  text(c, 'PT-57  ·  SER. No. 1957-016  ·  鹈鹕电子 出品', -326, 944, { font: '500 8.5px ' + FONT_MONO, fill: 'rgba(170,240,165,0.35)', ls: 0.7 });
}

function drawSmallKnobStatic(c, x, y, r, angle, label, sub) {
  // 阴影 + 底座环
  circle(c, x, y, r + 8, 'rgba(0,0,0,0.5)');
  circle(c, x, y, r + 4, '#08100e', 'rgba(57,255,20,0.22)', 1.2);
  // 刻度
  c.save();
  c.strokeStyle = 'rgba(160,230,160,0.5)';
  c.lineWidth = 1.3;
  for (let i = 0; i < 11; i += 1) {
    const a = -Math.PI * 1.25 + (i / 10) * Math.PI * 1.5;
    const r0 = r + 5;
    const r1 = r + (i % 5 === 0 ? 12 : 8);
    c.beginPath();
    c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
    c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
    c.stroke();
  }
  c.restore();
  // 旋钮体
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, '#44534f');
  g.addColorStop(0.55, '#1d2926');
  g.addColorStop(1, '#080d0c');
  circle(c, x, y, r, g, 'rgba(180,215,190,0.35)', 1.6);
  // 滚花
  c.save();
  c.strokeStyle = 'rgba(0,0,0,0.45)';
  c.lineWidth = 1.2;
  for (let i = 0; i < 28; i += 1) {
    const a = (i / 28) * TAU;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * (r - 1.5), y + Math.sin(a) * (r - 1.5));
    c.lineTo(x + Math.cos(a) * (r - 5.5), y + Math.sin(a) * (r - 5.5));
    c.stroke();
  }
  c.restore();
  circle(c, x, y, r * 0.62, 'rgba(20,30,27,0.9)', 'rgba(0,0,0,0.45)', 1.2);
  // 指针
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.strokeStyle = 'rgba(215,255,205,0.9)';
  c.lineWidth = Math.max(2.2, r * 0.1);
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(r * 0.25, 0);
  c.lineTo(r * 0.88, 0);
  c.stroke();
  c.restore();
  if (label) text(c, label, x, y + r + 24, { font: '700 10.5px ' + FONT_MONO, fill: 'rgba(190,255,180,0.72)', align: 'center', ls: 1.6 });
  if (sub) text(c, sub, x, y + r + 39, { font: '500 9px ' + FONT_MONO, fill: 'rgba(170,240,165,0.45)', align: 'center', ls: 0.5 });
}

function drawCrtBaseRaw(c) {
  // 机壳上的 CRT 投影
  c.save();
  c.beginPath();
  c.arc(CX + 6, CY + 8, BEZEL + 10, 0, TAU);
  c.fillStyle = 'rgba(0,0,0,0.55)';
  c.fill();
  c.restore();

  // 外圈金属压环
  const bg = c.createRadialGradient(CX - 130, CY - 170, 40, CX, CY, BEZEL + 20);
  bg.addColorStop(0, '#303f3c');
  bg.addColorStop(0.55, '#18221f');
  bg.addColorStop(1, '#070d0c');
  circle(c, CX, CY, BEZEL, bg, 'rgba(180,210,190,0.36)', 3);
  circle(c, CX, CY, BEZEL - 13, null, 'rgba(0,0,0,0.55)', 3);
  circle(c, CX, CY, BEZEL - 18, null, 'rgba(170,205,185,0.16)', 1.6);
  // 压环螺丝
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * TAU + 0.31;
    drawScrew(c, CX + Math.cos(a) * (BEZEL - 24), CY + Math.sin(a) * (BEZEL - 24), 4.6, a);
  }
  // 压环上的小铭文
  c.save();
  c.translate(CX, CY);
  c.fillStyle = 'rgba(180,255,170,0.42)';
  c.font = '600 8.5px ' + FONT_MONO;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if ('letterSpacing' in c) c.letterSpacing = '1.8px';
  const arcText = 'CATHODE RAY TUBE 5CP1-A  ·  P31 PHOSPHOR  ·  DANGER 3.5 kV  ·  PELITRON';
  const startA = Math.PI * 0.78;
  const stepA = 0.036;
  for (let i = 0; i < arcText.length; i += 1) {
    const a = startA + i * stepA;
    c.save();
    c.rotate(a);
    c.translate(0, -(BEZEL - 3.6));
    c.rotate(Math.PI);
    c.fillText(arcText[i], 0, 0);
    c.restore();
  }
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  c.restore();

  // 内圈橡胶垫
  circle(c, CX, CY, CR + 11, '#040706', 'rgba(0,0,0,0.9)', 3);
  circle(c, CX, CY, CR + 3.5, null, 'rgba(120,150,130,0.3)', 2);

  // 玻璃底：黑底荧光绿
  c.save();
  c.beginPath();
  c.arc(CX, CY, CR, 0, TAU);
  c.clip();
  const gg = c.createRadialGradient(CX, CY - 40, 20, CX, CY, CR);
  gg.addColorStop(0, '#0c2415');
  gg.addColorStop(0.5, '#07170d');
  gg.addColorStop(0.86, '#030d08');
  gg.addColorStop(1, '#010504');
  c.fillStyle = gg;
  c.fillRect(CX - CR, CY - CR, CR * 2, CR * 2);

  // 暗绿精密刻度网格：10 大格 × 10 大格（圆形屏幕上被裁切）
  const step = 50;
  c.save();
  c.lineWidth = 1;
  for (let k = -9; k <= 9; k += 1) {
    const isAxis = k === 0;
    c.strokeStyle = isAxis ? 'rgba(57,255,20,0.36)' : 'rgba(57,255,20,0.14)';
    c.beginPath();
    c.moveTo(CX + k * step, CY - CR);
    c.lineTo(CX + k * step, CY + CR);
    c.stroke();
    c.beginPath();
    c.moveTo(CX - CR, CY + k * step);
    c.lineTo(CX + CR, CY + k * step);
    c.stroke();
  }
  // 中央十字轴上的细刻度（每大格 5 小格）
  c.strokeStyle = 'rgba(57,255,20,0.42)';
  c.lineWidth = 1.1;
  c.beginPath();
  for (let k = -44; k <= 44; k += 1) {
    const x = CX + k * (step / 5);
    c.moveTo(x, CY - (k % 5 === 0 ? 7 : 4));
    c.lineTo(x, CY + (k % 5 === 0 ? 7 : 4));
    const y = CY + k * (step / 5);
    c.moveTo(CX - (k % 5 === 0 ? 7 : 4), y);
    c.lineTo(CX + (k % 5 === 0 ? 7 : 4), y);
  }
  c.stroke();
  // 外圈虚线刻度环
  c.save();
  c.setLineDash([3, 9]);
  c.strokeStyle = 'rgba(57,255,20,0.22)';
  c.lineWidth = 1.2;
  c.beginPath();
  c.arc(CX, CY, CR - 14, 0, TAU);
  c.stroke();
  c.restore();
  c.restore();

  // 屏幕内角落的丝印小字
  text(c, 'PELITRON  PT-57', CX, CY - CR + 42, { font: '600 10px ' + FONT_MONO, fill: 'rgba(170,255,160,0.45)', align: 'center', ls: 2.6 });
  text(c, 'CH1  50 mV/div', 288, 902, { font: '600 12px ' + FONT_MONO, fill: 'rgba(170,255,160,0.56)', ls: 0.9 });
  text(c, 'SWEEP  2.00 ms/div', 288, 922, { font: '600 12px ' + FONT_MONO, fill: 'rgba(170,255,160,0.56)', ls: 0.9 });
  text(c, 'DC  ×1  ·  AUTO', 712, 922, { font: '600 12px ' + FONT_MONO, fill: 'rgba(170,255,160,0.38)', align: 'right', ls: 0.9 });
  text(c, 'TRIG’D', 712, 902, { font: '600 12px ' + FONT_MONO, fill: 'rgba(170,255,160,0.5)', align: 'right', ls: 0.9 });
  c.restore();
}

function drawDialRaw(c) {
  // 表盘底：深色凹环
  circle(c, K.x, K.y, DIAL_R - 8, 'rgba(3,8,7,0.72)', 'rgba(57,255,20,0.16)', 1.3);

  // 刻度弧与刻度线
  c.save();
  c.strokeStyle = 'rgba(57,255,20,0.4)';
  c.lineWidth = 1.4;
  c.beginPath();
  c.arc(K.x, K.y, DIAL_R - 2, (-150 * Math.PI) / 180, (150 * Math.PI) / 180);
  c.stroke();
  for (let deg = -140; deg <= 140; deg += 5) {
    const a = (deg * Math.PI) / 180;
    const major = deg % 40 === 0;
    const r0 = DIAL_R - (major ? 12 : 6);
    c.strokeStyle = major ? 'rgba(215,255,205,0.85)' : 'rgba(170,255,160,0.38)';
    c.lineWidth = major ? 2 : 1.1;
    c.beginPath();
    c.moveTo(K.x + Math.cos(a) * r0, K.y + Math.sin(a) * r0);
    c.lineTo(K.x + Math.cos(a) * (DIAL_R - 1), K.y + Math.sin(a) * (DIAL_R - 1));
    c.stroke();
  }
  c.restore();
  // 档位文字
  for (let i = 0; i < LABELS.length; i += 1) {
    const deg = -140 + i * 40;
    const a = (deg * Math.PI) / 180;
    const lx = K.x + Math.cos(a) * (DIAL_R + 17);
    const ly = K.y + Math.sin(a) * (DIAL_R + 17);
    text(c, LABELS[i], lx, ly, {
      font: '700 11.5px ' + FONT_MONO,
      fill: LABELS[i] === 'X-Y' ? '#e8ffe2' : 'rgba(180,250,172,0.74)',
      align: 'center', ls: 0.3,
    });
  }
  // 固定指针三角（表盘顶部）
  c.save();
  c.fillStyle = 'rgba(215,255,205,0.85)';
  c.beginPath();
  c.moveTo(K.x, K.y - DIAL_R + 4);
  c.lineTo(K.x - 6, K.y - DIAL_R - 7);
  c.lineTo(K.x + 6, K.y - DIAL_R - 7);
  c.closePath();
  c.fill();
  c.restore();

  // 旋钮底座（静环）
  const g = c.createRadialGradient(K.x - 20, K.y - 24, 5, K.x, K.y, K.r + 10);
  g.addColorStop(0, '#1a2623');
  g.addColorStop(1, '#050a09');
  circle(c, K.x, K.y, K.r + 10, g, 'rgba(57,255,20,0.2)', 1.6);
}

function drawReadoutFrameRaw(c) {
  // 读数窗
  rrPath(c, READ.x - 4, READ.y - 4, READ.w + 8, READ.h + 8, 8);
  c.fillStyle = 'rgba(0,0,0,0.55)';
  c.fill();
  rrPath(c, READ.x, READ.y, READ.w, READ.h, 5);
  c.fillStyle = '#03100a';
  c.fill();
  c.strokeStyle = 'rgba(57,255,20,0.5)';
  c.lineWidth = 1.8;
  c.stroke();
  rrPath(c, READ.x + 5, READ.y + 5, READ.w - 10, READ.h - 10, 3);
  c.strokeStyle = 'rgba(57,255,20,0.16)';
  c.lineWidth = 1;
  c.stroke();
  // 小数窗口左上的 tiny 标识
  text(c, 'TIMEBASE', READ.x + 10, READ.y + READ.h + 17, { font: '600 8.5px ' + FONT_MONO, fill: 'rgba(170,240,165,0.55)', ls: 1.8 });
  text(c, 'X-Y  =  LISSAJOUS', READ.x + READ.w - 8, READ.y + READ.h + 17, { font: '600 8.5px ' + FONT_MONO, fill: 'rgba(170,240,165,0.46)', align: 'right', ls: 1.4 });
  // 表盘上方的小指示三角与 "TIME/DIV" 方向标记由读数窗承担
}

function drawRightBayRaw(c) {
  drawReadoutFrameRaw(c);
  drawDialRaw(c);

  // 辅助旋钮
  drawSmallKnobStatic(c, 1102, 600, 40, (-72 * Math.PI) / 180, 'AMPLITUDE', 'V / DIV  50 mV');
  drawSmallKnobStatic(c, 1240, 600, 34, (-108 * Math.PI) / 180, 'INTENSITY', '辉度 68 %');
  drawSmallKnobStatic(c, 1170, 720, 27, (-34 * Math.PI) / 180, 'FOCUS', '聚焦');
  // 辅助小拨杆（反相）
  text(c, 'INVERT', 1048, 716, { font: '600 8px ' + FONT_MONO, fill: 'rgba(170,240,165,0.45)', ls: 1.2 });
  rrPath(c, 1050, 726, 24, 14, 7);
  c.fillStyle = '#050d0b';
  c.fill();
  c.strokeStyle = 'rgba(57,255,20,0.4)';
  c.lineWidth = 1.2;
  c.stroke();
  circle(c, 1060, 733, 4.2, '#a6caa9');

  // BNC 输入端子
  drawBncRaw(c, 1104, 850, 'CH 1  INPUT', '50 Ω  ·  300 V MAX');
  drawBncRaw(c, 1240, 850, 'EXT TRIG', 'DC – 2 MHz');

  text(c, 'PT-57  ·  VECTOR INDICATOR  ·  MADE FOR CALIBRATION', 1170, 938, { font: '600 8.3px ' + FONT_MONO, fill: 'rgba(170,240,165,0.36)', align: 'center', ls: 1.3 });
}

function drawBncRaw(c, x, y, label, sub) {
  circle(c, x, y, 33, 'rgba(0,0,0,0.5)');
  circle(c, x, y, 28, '#0a1110', 'rgba(57,255,20,0.26)', 1.3);
  const g = c.createRadialGradient(x - 8, y - 9, 2, x, y, 24);
  g.addColorStop(0, '#b3c9be');
  g.addColorStop(0.4, '#55685f');
  g.addColorStop(0.8, '#1e2a27');
  g.addColorStop(1, '#0a100f');
  circle(c, x, y, 22, g, 'rgba(0,0,0,0.6)', 1.6);
  circle(c, x, y, 13, '#070c0b', 'rgba(190,215,200,0.35)', 1.4);
  circle(c, x, y, 5.5, 'rgba(205,225,210,0.8)');
  // BNC 卡口小凸耳
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * TAU + 0.3;
    circle(c, x + Math.cos(a) * 24.5, y + Math.sin(a) * 24.5, 2.6, '#8fa69a');
  }
  text(c, label, x, y + 48, { font: '700 10.5px ' + FONT_MONO, fill: 'rgba(195,255,185,0.72)', align: 'center', ls: 1.4 });
  text(c, sub, x, y + 63, { font: '500 8.5px ' + FONT_MONO, fill: 'rgba(170,240,165,0.42)', align: 'center', ls: 0.6 });
}

function drawPanelStaticRaw(c) {
  // 主标题卡不烘焙进静态面板：由 drawScope 在 local≥2.98 后作为独立缓存叠加，
  // 避免进场段安全小卡显示时主标题卡（或其被 clip 的残片）同时出现。
  drawBackdropRaw(c);
  drawChassisRaw(c);
  drawLeftBayRaw(c);
  drawCrtBaseRaw(c);
  drawRightBayRaw(c);
}

/* ------------------------------------------------------------------ */
/* 离屏缓存                                                            */
/* ------------------------------------------------------------------ */

let panelCache;
const PANEL_VIEW = { x: -388.89, y: 0, w: 1777.78, h: 1000, scale: 1 };

function createSurface(w, h) {
  try {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      return cv;
    }
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  } catch (e) {
    return null;
  }
  return null;
}

function getPanelCache() {
  if (panelCache !== undefined) return panelCache;
  panelCache = null;
  const cv = createSurface(Math.ceil(PANEL_VIEW.w * PANEL_VIEW.scale), Math.ceil(PANEL_VIEW.h * PANEL_VIEW.scale));
  if (!cv) return panelCache;
  let c = null;
  try { c = cv.getContext('2d'); } catch (e) { c = null; }
  if (!c) return panelCache;
  try {
    c.setTransform(PANEL_VIEW.scale, 0, 0, PANEL_VIEW.scale, -PANEL_VIEW.x * PANEL_VIEW.scale, -PANEL_VIEW.y * PANEL_VIEW.scale);
    drawPanelStaticRaw(c);
    panelCache = cv;
  } catch (e) {
    panelCache = null;
  }
  return panelCache;
}


let titlePlateCache;
const TITLE_PLATE_VIEW = { x: -342, y: 42, w: 316, h: 258, scale: 1.5 };

function getTitlePlateCache() {
  if (titlePlateCache !== undefined) return titlePlateCache;
  titlePlateCache = null;
  const cv = createSurface(Math.ceil(TITLE_PLATE_VIEW.w * TITLE_PLATE_VIEW.scale), Math.ceil(TITLE_PLATE_VIEW.h * TITLE_PLATE_VIEW.scale));
  if (!cv) return titlePlateCache;
  let c = null;
  try { c = cv.getContext('2d'); } catch (e) { c = null; }
  if (!c) return titlePlateCache;
  try {
    c.setTransform(TITLE_PLATE_VIEW.scale, 0, 0, TITLE_PLATE_VIEW.scale, -TITLE_PLATE_VIEW.x * TITLE_PLATE_VIEW.scale, -TITLE_PLATE_VIEW.y * TITLE_PLATE_VIEW.scale);
    drawTitlePlateRaw(c);
    titlePlateCache = cv;
  } catch (e) {
    titlePlateCache = null;
  }
  return titlePlateCache;
}

/** 主标题卡：仅 local≥2.98 显示（与进场安全小卡互斥），完全可读时整卡已在舞台可见区。 */
function drawMainTitlePlate(c) {
  const cv = getTitlePlateCache();
  if (cv) {
    c.drawImage(cv, TITLE_PLATE_VIEW.x, TITLE_PLATE_VIEW.y, TITLE_PLATE_VIEW.w, TITLE_PLATE_VIEW.h);
    return;
  }
  drawTitlePlateRaw(c);
}

/* ------------------------------------------------------------------ */
/* 屏内动态：远景波形、基准线、主角光束、通电电弧、玻璃反光               */
/* ------------------------------------------------------------------ */

function strokeGlow(c, buildPath, opts) {
  // 多层叠加发光：宽而淡 → 中 → 亮绿主芯 → 近白热芯
  const baseW = opts.width || 1.4;
  const a = opts.alpha === undefined ? 1 : opts.alpha;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const passes = [
    [baseW * 4.2, 57, 255, 20, 0.055 * a],
    [baseW * 1.7, 57, 255, 20, 0.16 * a],
    [baseW * 0.72, 205, 255, 195, 0.82 * a],
  ];
  for (const p of passes) {
    c.beginPath();
    buildPath(c);
    c.strokeStyle = rgba(p[1], p[2], p[3], p[4].toFixed(3));
    c.lineWidth = p[0];
    c.stroke();
  }
  c.restore();
}

function drawFarWaves(c, t, hideCh1) {
  c.save();
  c.beginPath();
  c.arc(CX, CY, CR - 2, 0, TAU);
  c.clip();

  const lx = 795;
  const ly = 248;
  const buildWaves = (cc) => {
    // 1) 顶部缓慢滚动的正弦参考波形
    for (let i = 0; i <= 76; i += 1) {
      const x = 80 + i * 11;
      const y = 150 + Math.sin(x * 0.043 + t * 4.1) * 24 + Math.sin(x * 0.115 - t * 2.3) * 7;
      if (i === 0) cc.moveTo(x, y); else cc.lineTo(x, y);
    }
    // 2) 第二条相位相反的细波形
    for (let i = 0; i <= 76; i += 1) {
      const x = 80 + i * 11;
      const y = 196 + Math.sin(x * 0.062 - t * 5.6 + 1.3) * 13 + Math.sin(x * 0.027 + t * 2.1) * 6;
      if (i === 0) cc.moveTo(x, y); else cc.lineTo(x, y);
    }
    // 3) 左侧方波脉冲列（校准信号）
    const base = 236;
    const amp = 18;
    let prev = null;
    for (let i = 0; i <= 56; i += 1) {
      const x = 96 + i * 5.25;
      const phase = ((x + t * 46) * 0.036) % 1;
      const y = base - (phase < 0.5 ? amp : 0);
      if (prev === null) cc.moveTo(x, y);
      else { if (y !== prev) cc.lineTo(x, prev); cc.lineTo(x, y); }
      prev = y;
    }
    // 4) 右上角小型 X-Y 监视李萨如图（3:2）
    for (let i = 0; i <= 76; i += 1) {
      const u = (i / 76) * TAU;
      const ph = t * 1.7;
      const x = lx + Math.sin(3 * u + ph) * 39;
      const y = ly + Math.sin(2 * u + 0.5) * 25;
      if (i === 0) cc.moveTo(x, y); else cc.lineTo(x, y);
    }
  };

  // 一次整体辉光 + 一次亮线（保持波形层次又避免多次整幅宽描边）
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  buildWaves(c);
  c.strokeStyle = 'rgba(57,255,20,0.055)';
  c.lineWidth = 4.0;
  c.stroke();
  c.restore();
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  buildWaves(c);
  c.strokeStyle = 'rgba(123,255,118,0.62)';
  c.lineWidth = 1.05;
  c.stroke();
  c.restore();

  // 5) 左上角矢量相位指示器：同心圆 + 旋转矢量
  const px = 232;
  const py = 262;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.strokeStyle = 'rgba(57,255,20,0.25)';
  c.lineWidth = 1.2;
  c.beginPath();
  c.arc(px, py, 40, 0, TAU);
  c.stroke();
  c.strokeStyle = 'rgba(57,255,20,0.14)';
  c.beginPath();
  c.arc(px, py, 26, 0, TAU);
  c.stroke();
  c.strokeStyle = 'rgba(57,255,20,0.42)';
  c.beginPath();
  c.moveTo(px - 46, py);
  c.lineTo(px + 46, py);
  c.moveTo(px, py - 46);
  c.lineTo(px, py + 46);
  c.stroke();
  const va = t * 2.6;
  c.strokeStyle = 'rgba(190,255,180,0.85)';
  c.lineWidth = 2.2;
  c.beginPath();
  c.moveTo(px, py);
  c.lineTo(px + Math.cos(va) * 40, py + Math.sin(va) * 40);
  c.stroke();
  c.beginPath();
  c.arc(px + Math.cos(va) * 40, py + Math.sin(va) * 40, 3.4, 0, TAU);
  c.fillStyle = 'rgba(220,255,212,0.95)';
  c.fill();
  c.restore();

  // 6) 频率参考虚线（水平 / 垂直）
  c.save();
  c.strokeStyle = 'rgba(57,255,20,0.16)';
  c.lineWidth = 1;
  c.setLineDash([5, 11]);
  c.beginPath();
  c.moveTo(70, 300); c.lineTo(930, 300);
  c.moveTo(70, 760); c.lineTo(930, 760);
  c.moveTo(810, 70); c.lineTo(810, 940);
  c.stroke();
  c.restore();

  // 小字标注
  if (!hideCh1) text(c, 'CH1  1.00 kHz', 282, 118, { font: '600 10.5px ' + FONT_MONO, fill: 'rgba(170,255,160,0.5)', ls: 0.8 });
  text(c, 'X-Y  MON', 795, 210, { font: '600 9px ' + FONT_MONO, fill: 'rgba(170,255,160,0.45)', align: 'center', ls: 1.2 });
  text(c, 'PHASE', 232, 314, { font: '600 8.5px ' + FONT_MONO, fill: 'rgba(170,255,160,0.42)', align: 'center', ls: 1.2 });

  c.restore();
}

function baseJitter(x, t) {
  return 1.45 * Math.sin(x * 0.093 + t * 250) + 0.85 * Math.sin(x * 0.21 - t * 405 + 0.7) + 0.55 * Math.sin(x * 0.47 + t * 618);
}

function drawBaseline(c, t) {
  c.save();
  c.beginPath();
  c.arc(CX, CY, CR - 3, 0, TAU);
  c.clip();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  c.lineJoin = 'round';

  // 磷光余辉拖尾（前几帧的扫描抖动位置）
  for (let lag = 2; lag >= 1; lag -= 1) {
    const tt = t - lag * 0.02;
    c.beginPath();
    for (let i = 0; i <= 128; i += 1) {
      const x = 168 + i * 5.2;
      const y = 842 + baseJitter(x, tt);
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.strokeStyle = 'rgba(57,255,20,' + (0.14 - lag * 0.04).toFixed(3) + ')';
    c.lineWidth = 5.2;
    c.stroke();
  }
  // 当前帧光束
  const build = (cc) => {
    for (let i = 0; i <= 144; i += 1) {
      const x = 168 + i * 4.65;
      const y = 842 + baseJitter(x, t);
      if (i === 0) cc.moveTo(x, y); else cc.lineTo(x, y);
    }
  };
  c.beginPath(); build(c);
  c.strokeStyle = 'rgba(57,255,20,0.16)'; c.lineWidth = 11; c.stroke();
  c.beginPath(); build(c);
  c.strokeStyle = 'rgba(57,255,20,0.42)'; c.lineWidth = 4.2; c.stroke();
  c.beginPath(); build(c);
  c.strokeStyle = 'rgba(190,255,176,0.95)'; c.lineWidth = 1.5; c.stroke();

  // 基线下方的小刻度与荧光地面泛光
  const ground = c.createLinearGradient(0, 844, 0, 900);
  ground.addColorStop(0, 'rgba(57,255,20,0.10)');
  ground.addColorStop(1, 'rgba(57,255,20,0)');
  c.fillStyle = ground;
  c.fillRect(180, 846, 640, 60);
  c.strokeStyle = 'rgba(57,255,20,0.35)';
  c.lineWidth = 1.2;
  c.beginPath();
  for (let k = -7; k <= 7; k += 1) {
    const x = 500 + k * 44;
    c.moveTo(x, 852);
    c.lineTo(x, k % 2 === 0 ? 862 : 857);
  }
  c.stroke();
  c.restore();
}

/* ------------------------------------------------------------------ */
/* 李萨如扭曲映射                                                       */
/* ------------------------------------------------------------------ */

const LISSA = Object.freeze({ cx: 500, cy: 535, A: 246, B: 184 });

/** 转错旋钮的扭曲量：3.0 起迅速拧入，3.85 下一拍瞬间归零。 */
function twistAt(local, cues) {
  const c = cues && cues.oscKnob && cues.oscKnob.local ? cues.oscKnob.local : { start: 3.0, restore: 3.85 };
  // 用容差吸收 t-start 的浮点误差：全局 t=98.85（local 3.85）这一拍必须已经恢复原形
  if (local < c.start - 1e-9 || local >= c.restore - 1e-6) return 0;
  return smoothstep(c.start, c.start + 0.13, local);
}

function makeMap(k, t) {
  if (!(k > 0)) return (p) => p;
  const spin = t * 10.6;
  const ph = spin * 1.12;
  const rot = spin * 0.64;
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  return (p) => {
    const dx = p.x - LISSA.cx;
    const dy = p.y - LISSA.cy;
    const r = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const u = ang + r * 0.0105 + spin * 0.8;
    const rr = 0.86 + 0.14 * Math.min(1, r / 320);
    const lx = LISSA.A * Math.sin(3 * u + ph) * rr;
    const ly = LISSA.B * Math.sin(2 * u + ph * 0.62 + Math.PI / 2) * rr;
    const x = LISSA.cx + lx * cr - ly * sr;
    const y = LISSA.cy + lx * sr + ly * cr;
    if (k >= 0.999) return { x, y };
    return { x: p.x + (x - p.x) * k, y: p.y + (y - p.y) * k };
  };
}

/* ------------------------------------------------------------------ */
/* 屏内动态：主角 + 余晖 + 通电                                         */
/* ------------------------------------------------------------------ */

function drawHeroWithPersistence(c, env, screenPose, local, k) {
  const t = env.t;
  c.save();
  c.beginPath();
  c.arc(CX, CY, CR - 2, 0, TAU);
  c.clip();

  // 磷光余辉拖尾：取前 3 个时刻的 pose，让残影沿轮迹移动（扭曲时省去以保持高速流畅）
  const dt = 1 / 60;
  // 拧回原形的那一拍（3.85）不保留扭曲残影，确保瞬间恢复干净的标准主角
  const justRestored = k === 0 && local >= 3.85 - 1e-6 && local < 4.12;
  const trailCount = (k > 0.15 || justRestored) ? 0 : 1;
  for (let lag = trailCount; lag >= 1; lag -= 1) {
    const prevT = t - lag * dt;
    let prevPose = null;
    try { prevPose = computePose(prevT); } catch (e) { prevPose = null; }
    if (!prevPose) continue;
    const prevLocal = local - lag * dt;
    const kPrev = twistAt(prevLocal, env.cues);
    const mapPrev = makeMap(kPrev, prevT);
    drawScopeHero(c, prevPose, mapPrev, { alpha: 0.62 - lag * 0.15, trail: true });
  }
  const mapNow = makeMap(k, t);
  if (k > 0.15) {
    drawScopeHero(c, screenPose, mapNow, { alpha: 1, trail: false, main: true, simple: true });
  } else {
    drawScopeHero(c, screenPose, mapNow, { alpha: 1, trail: false, main: true, simple: false });
  }

  // 通电余辉 / 电弧（local 0 – 0.85）
  // 只在 t=95（local=0）这一拍瞬间“通电”：进场前的右侧揭示段（local<0）保持常规线描
  const elec = (local >= 0 && local < 0.9) ? 1 - smoothstep(0.12, 0.86, local) : 0;
  if (elec > 0.01) {
    drawScopeElectrify(c, screenPose, mapNow, elec, t, { cx: CX, cy: CY, r: CR });
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = 'rgba(57,255,20,' + (0.07 * elec).toFixed(3) + ')';
    c.beginPath();
    c.arc(CX, CY, CR, 0, TAU);
    c.fill();
    c.restore();
  }
  c.restore();
}

function drawGlassOverlayRaw(c) {
  c.save();
  c.beginPath();
  c.arc(CX, CY, CR, 0, TAU);
  c.clip();
  // 玻璃四周压暗（管面曲率）
  const vg = c.createRadialGradient(CX, CY, CR * 0.62, CX, CY, CR);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(0.72, 'rgba(0,0,0,0.18)');
  vg.addColorStop(1, 'rgba(0,0,0,0.62)');
  c.fillStyle = vg;
  c.fillRect(CX - CR, CY - CR, CR * 2, CR * 2);

  // 左上角大片玻璃弧面反光
  c.save();
  c.translate(CX - 170, CY - 250);
  c.rotate(-0.5);
  const hg = c.createLinearGradient(0, -70, 0, 70);
  hg.addColorStop(0, 'rgba(210,255,225,0)');
  hg.addColorStop(0.45, 'rgba(210,255,225,0.075)');
  hg.addColorStop(0.6, 'rgba(210,255,225,0.035)');
  hg.addColorStop(1, 'rgba(210,255,225,0)');
  c.fillStyle = hg;
  c.beginPath();
  c.ellipse(0, 0, 300, 54, 0, 0, TAU);
  c.fill();
  c.restore();

  // 右下角细弧光
  c.save();
  c.strokeStyle = 'rgba(210,255,225,0.08)';
  c.lineWidth = 8;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(CX, CY, CR - 28, 0.38, 1.02);
  c.stroke();
  c.strokeStyle = 'rgba(210,255,225,0.05)';
  c.lineWidth = 3;
  c.beginPath();
  c.arc(CX, CY, CR - 44, 0.52, 0.86);
  c.stroke();
  c.restore();

  // 玻璃上的微小尘点/划痕
  c.fillStyle = 'rgba(210,255,225,0.13)';
  for (let i = 0; i < 10; i += 1) {
    const a = hash2(i, 3, 117) * TAU;
    const rad = hash2(i, 7, 117) * (CR - 40);
    c.beginPath();
    c.arc(CX + Math.cos(a) * rad, CY + Math.sin(a) * rad, 1 + hash2(i, 9, 117) * 1.8, 0, TAU);
    c.fill();
  }
  c.restore();
  // 内圈玻璃边线
  c.beginPath();
  c.arc(CX, CY, CR, 0, TAU);
  c.strokeStyle = 'rgba(6,10,9,0.95)';
  c.lineWidth = 7;
  c.stroke();
  c.beginPath();
  c.arc(CX, CY, CR - 4.5, 0, TAU);
  c.strokeStyle = 'rgba(170,220,190,0.16)';
  c.lineWidth = 1.6;
  c.stroke();
}

let glassCache;
const GLASS_VIEW = { x: 40, y: 45, w: 920, h: 920 };

function getGlassCache() {
  if (glassCache !== undefined) return glassCache;
  glassCache = null;
  const cv = createSurface(GLASS_VIEW.w, GLASS_VIEW.h);
  if (!cv) return glassCache;
  let c = null;
  try { c = cv.getContext('2d'); } catch (e) { c = null; }
  if (!c) return glassCache;
  try {
    c.translate(-GLASS_VIEW.x, -GLASS_VIEW.y);
    drawGlassOverlayRaw(c);
    glassCache = cv;
  } catch (e) {
    glassCache = null;
  }
  return glassCache;
}

function drawGlassOverlay(c) {
  const cv = getGlassCache();
  if (cv) {
    c.drawImage(cv, GLASS_VIEW.x, GLASS_VIEW.y, GLASS_VIEW.w, GLASS_VIEW.h);
    return;
  }
  drawGlassOverlayRaw(c);
}

/* ------------------------------------------------------------------ */
/* 动态面板：主旋钮、读数窗、指示灯、手                                  */
/* ------------------------------------------------------------------ */

function knobAngleAt(local, cues) {
  const c = cues && cues.oscKnob && cues.oscKnob.local ? cues.oscKnob.local : { start: 3.0, restore: 3.85 };
  let tw = 0;
  if (local >= c.start - 1e-9 && local < c.restore - 1e-6) {
    tw = smoothstep(c.start, c.start + 0.11, local);
    // 拧到位后手指略作犹疑的细微回弹
    tw += 0.028 * Math.sin((local - c.start) * 37) * smoothstep(c.start + 0.12, c.start + 0.22, local);
  }
  return KNOB_BASE + KNOB_TWIST * tw;
}

function drawKnobRotor(c, theta) {
  c.save();
  c.translate(K.x, K.y);
  // 底座阴影
  circle(c, 0, 2, K.r + 8, 'rgba(0,0,0,0.5)');
  c.rotate(theta);
  // 滚花外环
  const g = c.createRadialGradient(-22, -26, 4, 0, 0, K.r);
  g.addColorStop(0, '#5b6c66');
  g.addColorStop(0.35, '#34433f');
  g.addColorStop(0.72, '#18221f');
  g.addColorStop(1, '#070c0b');
  circle(c, 0, 0, K.r, g, 'rgba(190,225,200,0.42)', 2);
  // 滚花齿
  c.save();
  c.strokeStyle = 'rgba(0,0,0,0.55)';
  c.lineWidth = 2.2;
  c.lineCap = 'round';
  for (let i = 0; i < 44; i += 1) {
    const a = (i / 44) * TAU;
    c.beginPath();
    c.moveTo(Math.cos(a) * (K.r - 2.5), Math.sin(a) * (K.r - 2.5));
    c.lineTo(Math.cos(a) * (K.r - 11), Math.sin(a) * (K.r - 11));
    c.stroke();
  }
  c.restore();
  // 内凹顶盖
  const cg = c.createRadialGradient(-15, -18, 3, 0, 0, K.r * 0.68);
  cg.addColorStop(0, '#465650');
  cg.addColorStop(0.5, '#1d2925');
  cg.addColorStop(1, '#0b1210');
  circle(c, 0, 0, K.r * 0.68, cg, 'rgba(0,0,0,0.55)', 2);
  circle(c, 0, 0, K.r * 0.56, null, 'rgba(180,215,190,0.16)', 1.3);
  // 高光弧
  c.save();
  c.strokeStyle = 'rgba(230,255,235,0.22)';
  c.lineWidth = 3;
  c.lineCap = 'round';
  c.beginPath();
  c.arc(0, 0, K.r * 0.8, -2.5, -1.55);
  c.stroke();
  c.restore();
  // 指针（随旋钮转动，联到刻度的 TIME/DIV 档位）
  c.save();
  c.shadowColor = 'rgba(57,255,20,0.85)';
  c.shadowBlur = 12;
  c.strokeStyle = '#d9ffd0';
  c.lineWidth = 7;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(K.r * 0.2, 0);
  c.lineTo(K.r * 0.9, 0);
  c.stroke();
  c.restore();
  circle(c, K.r * 0.9, 0, 5.5, '#f0ffe8');
  circle(c, 0, 0, 6.2, '#0a100e', 'rgba(200,230,210,0.4)', 1.5);
  // 小固定螺丝
  c.save();
  c.rotate(0.6);
  circle(c, K.r * 0.42, 0, 3.4, '#6b7e76', 'rgba(0,0,0,0.5)', 1);
  c.restore();
  c.restore();
}

function drawReadout(c, local, cues) {
  const twisted = twistAt(local, cues) > 0.45;
  const flick = twisted ? 0.82 + 0.18 * Math.abs(Math.sin(local * 41)) : 1;
  c.save();
  c.beginPath();
  c.rect(READ.x + 6, READ.y + 5, READ.w - 12, READ.h - 10);
  c.clip();
  if (twisted) {
    text(c, 'X-Y  MODE', 500 - 500 + READ.x + READ.w / 2, READ.y + READ.h / 2 + 1, { font: '700 24px ' + FONT_MONO, fill: 'rgba(238,255,230,' + (0.96 * flick).toFixed(3) + ')', align: 'center', ls: 4 });
  } else {
    text(c, 'TIME/DIV  2.00 ms', READ.x + READ.w / 2, READ.y + READ.h / 2 + 1, { font: '700 20px ' + FONT_MONO, fill: 'rgba(222,255,215,0.94)', align: 'center', ls: 0.6 });
  }
  c.restore();
  // 读数窗内的小数点/信号点闪烁
  circle(c, READ.x + 16, READ.y + 14, 3, 'rgba(57,255,20,' + (twisted ? 0.95 : 0.5).toFixed(2) + ')');
}

function drawPilotLamp(c, t) {
  const pulse = 0.8 + 0.2 * Math.sin(t * 3.1);
  c.save();
  c.globalCompositeOperation = 'lighter';
  const g = c.createRadialGradient(-250, 480, 1, -250, 480, 28);
  g.addColorStop(0, 'rgba(57,255,20,' + (0.55 * pulse).toFixed(3) + ')');
  g.addColorStop(0.4, 'rgba(57,255,20,' + (0.22 * pulse).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(57,255,20,0)');
  c.fillStyle = g;
  c.fillRect(-290, 440, 80, 80);
  circle(c, -250, 480, 6.5, 'rgba(214,255,204,' + (0.92 * pulse).toFixed(3) + ')');
  c.restore();
}

/* ------------------------------------------------------------------ */
/* 手：从右下伸来，捏住主旋钮，随旋钮一起拧转                              */
/* ------------------------------------------------------------------ */

function ribbonPolyline(pts, w0, w1) {
  const left = [];
  const right = [];
  const n = pts.length;
  for (let i = 0; i < n; i += 1) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    const nx = -ty;
    const ny = tx;
    const f = i / Math.max(1, n - 1);
    const w = w0 + (w1 - w0) * f;
    left.push({ x: pts[i].x + nx * w, y: pts[i].y + ny * w });
    right.push({ x: pts[i].x - nx * w, y: pts[i].y - ny * w });
  }
  return left.concat(right.reverse());
}

function handOpacity(local) {
  const a = smoothstep(2.70, 2.9, local);
  const b = 1 - smoothstep(4.0, 4.22, local);
  return Math.max(0, Math.min(1, a * b));
}

function handGrab(local) {
  // 0 = 尚未握住（在右下方），1 = 已握住旋钮
  const a = smoothstep(2.74, 3.0, local);
  const b = 1 - smoothstep(3.92, 4.18, local);
  return Math.max(0, Math.min(1, a * b));
}

function smoothClosedPts(pts, per) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k += 1) {
      const tt = k / per;
      const t2 = tt * tt;
      const t3 = t2 * tt;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * tt + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * tt + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  return out;
}

function traceClosedPoly(c, pts) {
  c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i].x, pts[i].y);
  c.closePath();
}

function drawHand(c, local, cues, t) {
  const op = handOpacity(local);
  if (op <= 0.001) return;
  const grab = handGrab(local);
  const theta = knobAngleAt(local, cues);
  const delta = theta - KNOB_BASE;
  c.save();
  c.globalAlpha *= op;

  // 未握住时手在右下方；握住后绕旋钮中心随旋钮一起拧转
  c.translate(K.x + (1 - grab) * 150, K.y + (1 - grab) * 330);
  c.rotate(delta * 0.88);
  c.translate(-K.x, -K.y);

  const kx = K.x;
  const ky = K.y;
  const rel = (arr) => arr.map((p) => ({ x: kx + p[0], y: ky + p[1] }));

  // 手背 + 四指（从右往左扣住旋钮）：一条连续的轮廓
  const handOutline = smoothClosedPts(rel([
    [138, 150], [160, 126], [177, 92], [185, 48], [180, 4], [162, -40], [136, -70], [110, -84],
    [82, -88], [54, -86], [28, -79], [9, -67], [2, -58], [9, -50], [28, -51], [52, -62], [82, -62], [88, -54],
    [66, -48], [36, -44], [12, -36], [4, -28], [11, -20], [30, -22], [58, -30], [86, -30], [90, -22],
    [74, -16], [46, -10], [18, -2], [8, 6], [17, 14], [44, 12], [76, 8], [86, 14],
    [70, 24], [42, 32], [21, 42], [19, 50], [32, 56], [58, 50], [80, 48],
    [98, 60], [114, 78], [126, 104], [137, 130],
  ]), 5);
  // 拇指：压住旋钮下缘
  const thumbOutline = smoothClosedPts(rel([
    [126, 84], [106, 110], [74, 122], [38, 118], [14, 104], [15, 88], [42, 94], [76, 94], [104, 84], [118, 74],
  ]), 5);
  // 前臂与袖口
  const armOutline = smoothClosedPts(rel([
    [134, 142], [170, 136], [346, 438], [258, 458],
  ]), 4);

  // 先填充暗色（把手后的面板遮住），再以多层辉光描出“手”的发光轮廓
  c.save();
  for (const poly of [armOutline, handOutline, thumbOutline]) {
    c.beginPath();
    traceClosedPoly(c, poly);
    c.fillStyle = 'rgba(3,10,7,0.925)';
    c.fill();
  }
  c.restore();

  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const passes = [
    { w: 8.5, color: 'rgba(57,255,20,0.085)' },
    { w: 4.0, color: 'rgba(57,255,20,0.19)' },
    { w: 2.0, color: 'rgba(202,255,192,0.93)' },
  ];
  for (const pass of passes) {
    for (const poly of [armOutline, handOutline, thumbOutline]) {
      c.beginPath();
      traceClosedPoly(c, poly);
      c.strokeStyle = pass.color;
      c.lineWidth = pass.w;
      c.stroke();
    }
  }
  // 手腕处袖口双线
  c.strokeStyle = 'rgba(202,255,192,0.72)';
  c.lineWidth = 1.9;
  c.beginPath();
  c.moveTo(kx + 142, ky + 168);
  c.quadraticCurveTo(kx + 178, ky + 156, kx + 196, ky + 196);
  c.stroke();
  c.strokeStyle = 'rgba(150,255,150,0.4)';
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(kx + 148, ky + 190);
  c.quadraticCurveTo(kx + 186, ky + 178, kx + 214, ky + 224);
  c.stroke();
  // 指节与手背的两三条浅纹
  c.strokeStyle = 'rgba(180,255,172,0.42)';
  c.lineWidth = 1.3;
  c.beginPath();
  c.moveTo(kx + 118, ky - 34);
  c.quadraticCurveTo(kx + 128, ky - 18, kx + 124, ky - 2);
  c.moveTo(kx + 134, ky + 12);
  c.quadraticCurveTo(kx + 144, ky + 26, kx + 140, ky + 44);
  c.stroke();
  c.restore();

  c.restore();
}

/* ------------------------------------------------------------------ */
/* 入口                                                               */
/* ------------------------------------------------------------------ */

function drawScope(c, env, screenPose, local, t) {
  const cues = env.cues || null;
  // 静态面板（离屏缓存 / 直接绘制回退）
  const cached = getPanelCache();
  if (cached) {
    c.drawImage(cached, PANEL_VIEW.x, PANEL_VIEW.y, PANEL_VIEW.w, PANEL_VIEW.h);
  } else {
    drawPanelStaticRaw(c);
  }
  // 主标题卡延后到进场安全小卡结束（local≥2.98）后再显示：两套标题互斥不重叠
  if (local >= 2.98) drawMainTitlePlate(c);

  // 屏内动态内容
  const k = twistAt(local, cues);
  c.save();
  c.beginPath();
  c.arc(CX, CY, CR, 0, TAU);
  c.clip();
  drawFarWaves(c, t, k > 0.03);
  drawBaseline(c, t);
  // 转错旋钮时的 X-Y 提示（屏内左上闪烁）
  if (k > 0.03 && local < 3.85) {
    const fl = 0.55 + 0.45 * Math.abs(Math.sin(t * 16));
    text(c, 'X-Y MODE  ·  LISSAJOUS', 500, 116, { font: '700 17px ' + FONT_MONO, fill: 'rgba(235,255,228,' + (0.9 * fl * k).toFixed(3) + ')', align: 'center', ls: 3.4 });
  }
  c.restore();

  drawHeroWithPersistence(c, env, screenPose, local, k);
  drawGlassOverlay(c);

  // 面板动态部件
  drawKnobRotor(c, knobAngleAt(local, cues));
  drawReadout(c, local, cues);
  drawPilotLamp(c, t);
  drawHand(c, local, cues, t);
  drawEntranceTitle(c, local);
}

export function renderAt(ctx, env) {
  if (!ctx || !env) return;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const t = Number.isFinite(env.t) ? env.t : 95 + local;
  withScreenSpace(ctx, env, (c, screenPose) => {
    if (!screenPose) return;
    drawScope(c, env, screenPose, local, t);
  });
}

/** 仅供调试/性能剖析使用的内部函数引用（不参与成片逻辑）。 */
export const __debug = { getTitlePlateCache, drawMainTitlePlate, drawEntranceTitle, drawFarWaves, drawBaseline, drawHeroWithPersistence, drawGlassOverlay, drawGlassOverlayRaw, getGlassCache, drawHand, drawKnobRotor, drawReadout, drawPilotLamp, getPanelCache, makeMap, twistAt, drawScope };

/** 进场段安全标题卡（local 0.28–2.98）：置于 x∈[356,644]、y∈[8,72]，始终位于舞台可交区域。 */
function drawEntranceTitle(c, local) {
  const aIn = smoothstep(0.28, 0.48, local);
  const aOut = 1 - smoothstep(2.93, 2.98, local);
  const alpha = aIn * aOut;
  if (alpha <= 0.001) return;
  const x = 356;
  const y = 8;
  const w = 288;
  const h = 64;
  c.save();
  c.globalAlpha *= alpha;
  rrPath(c, x + 3, y + 4, w, h, 6);
  c.fillStyle = 'rgba(0,0,0,0.55)';
  c.fill();
  rrPath(c, x, y, w, h, 6);
  c.fillStyle = 'rgba(3,12,9,0.94)';
  c.fill();
  c.strokeStyle = 'rgba(57,255,20,0.72)';
  c.lineWidth = 1.6;
  c.stroke();
  rrPath(c, x + 4, y + 4, w - 8, h - 8, 3);
  c.strokeStyle = 'rgba(57,255,20,0.24)';
  c.lineWidth = 1;
  c.stroke();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#e8ffe2';
  c.font = '800 27px ' + FONT_ZH_SANS;
  if ('letterSpacing' in c) c.letterSpacing = '1.2px';
  c.fillText('示波器矢量图', 500, y + 22);
  if ('letterSpacing' in c) c.letterSpacing = '0.3px';
  c.fillStyle = '#b9ffb2';
  c.font = '600 12.5px ' + FONT_EN_SANS;
  c.fillText('Oscilloscope Vector Display  ·  1950s', 500, y + 48);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  c.restore();
}
