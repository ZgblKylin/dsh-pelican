/**
 * Outro（131–143s，6 小节）：新闻发布会。
 * 6×4 展墙：前三行各 6 格、第四行 4 格居中，共 22 格（占画面宽度 90%）。
 * 第 1–21 格依次是 21 个版块的定格画面；第 22 格是一张空着的新闻发布会席位。
 * 镜头缓缓推向第 22 格，闪光灯在强拍上照亮空椅子；最后一拍，鹈鹕骑车从席位后方一闪而过。
 */
import { ERAS, CUES, OUTRO_START, DURATION, infoAt, VIEW_LEFT, VIEW_RIGHT } from '../beat/timeline.js';
import {
  clamp, lerp, smoothstep, easeInOutCubic, easeOutCubic, easeOutQuint, seededRandom, TAU, pulse, window01,
  getCached, FONTS, drawText, withAlpha, fillRoundRect, roundRectPath, linearGradient, drawVerticalText, measureText,
} from '../kit/index.js';
import { computePose, drawReferenceRig } from '../rig/index.js';
import { SCENES } from './registry.js';

const T0 = OUTRO_START; // 131
const FREEZE_LOCAL = {
  s01_sahara: 3.2, s02_egypt: 2.42, s03_han: 3.2, s04_tang: 3.2, s05_song: 3.35, s06_qingming: 3.2,
  s07_maya: 3.2, s08_mughal: 3.2, s09_bada: 3.2, s10_wayang: 3.2, s11_ukiyoe: 3.2, s12_vangogh: 3.2,
  s13_munch: 3.25, s14_bauhaus: 3.5, s15_nosferatu: 3.2, s16_oscilloscope: 3.5, s17_pixel: 3.4,
  s18_chat: 3.2, s19_vaporwave: 3.5, s20_shortvideo: 3.2, s21_svg: 3.2,
};

// ---------- 展墙几何 ----------
const WALL_X = -300, WALL_W = 1600, WALL_Y = 78;
const GAP_X = 17, GAP_Y = 12, CELL_W = 252.5;
const IMG_INSET = 6, IMG_W = CELL_W - IMG_INSET * 2, IMG_H = IMG_W * 9 / 16;
const CAP_H = 20, CELL_H = IMG_INSET + IMG_H + CAP_H + 5;
const ROW_COUNTS = [6, 6, 6, 4];

function rowStartX(count) { return 500 - (count * CELL_W + (count - 1) * GAP_X) / 2; }

function cellRect(index) {
  let row = 0, col = 0, rem = index;
  for (let r = 0; r < ROW_COUNTS.length; r++) {
    if (rem < ROW_COUNTS[r]) { row = r; col = rem; break; }
    rem -= ROW_COUNTS[r];
  }
  const x = rowStartX(ROW_COUNTS[row]) + col * (CELL_W + GAP_X);
  const y = WALL_Y + row * (CELL_H + GAP_Y);
  const ix = x + IMG_INSET, iy = y + IMG_INSET;
  return { index, row, col, x, y, w: CELL_W, h: CELL_H, ix, iy, iw: IMG_W, ih: IMG_H, cx: ix + IMG_W / 2, cy: iy + IMG_H / 2 };
}
const CELL22 = cellRect(21);

function makeEraEnv(t, era) {
  const local = t - era.start;
  return {
    t, local, kind: 'era', seg: era, info: era,
    phase: local < 2 ? 'bar1' : local < 4 ? 'bar2' : 'bar3',
    progress: local / 6, beat: t / 0.5, beatPhase: ((t / 0.5) % 1 + 1) % 1,
    bar: Math.floor(t / 2), barPhase: ((t / 2) % 1 + 1) % 1,
    W: VIEW_RIGHT - VIEW_LEFT, H: 1000, left: VIEW_LEFT, right: VIEW_RIGHT,
    stage: { x: 0, y: 0, w: 1000, h: 1000 }, cx: 500, groundY: 842,
    pulse: 0, seam: null, preview: true,
  };
}

/** 把某个时代的定格画面渲染到 512×288 的离屏画布并缓存。 */
export function getEraCell(era) {
  const id = era.id;
  return getCached('outro-cell-v3:' + id, 512, 288, (g, W, H) => {
    g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, W, H);
    const sc = SCENES[id];
    if (!sc) {
      g.fillStyle = '#222'; g.fillRect(0, 0, W, H); g.fillStyle = '#aaa'; g.font = '24px serif'; g.fillText(era.zh, 40, 140); return;
    }
    const local = FREEZE_LOCAL[id] ?? 3.2;
    const tg = era.start + local;
    g.save();
    const s = W / (VIEW_RIGHT - VIEW_LEFT);
    g.setTransform(s, 0, 0, H / 1000, 0, 0);
    g.translate(-VIEW_LEFT, 0);
    try {
      sc.render(g, tg, makeEraEnv(tg, era));
    } catch (err) {
      try { console.warn('[outro] cell ' + id + ' 渲染失败', err); } catch {}
    }
    g.restore();
  });
}

/** 预热全部 21 个定格格，避免实时播放到尾声时首次渲染卡顿。 */
export function prewarmOutro() {
  for (const era of ERAS) { try { getEraCell(era); } catch {} }
  try { computePose(T0); } catch {}
}

// ---------- 展厅背景 ----------
function drawRoom(ctx, t) {
  const L = VIEW_LEFT, R = VIEW_RIGHT, W = R - L;
  const g = ctx.createLinearGradient(0, 0, 0, 1000);
  g.addColorStop(0, '#162023'); g.addColorStop(0.42, '#111b1e'); g.addColorStop(1, '#090f12');
  ctx.fillStyle = g; ctx.fillRect(L, 0, W, 1000);
  // 远端摄影区暗色木墙板
  const rng = seededRandom('outro-wood');
  ctx.save();
  for (let x = L; x < R; x += 46) {
    ctx.fillStyle = 'rgba(255,255,255,' + (0.012 + rng() * 0.016) + ')';
    ctx.fillRect(x, 0, 22, 1000);
    ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x + 22, 0, 2.5, 1000);
  }
  ctx.restore();
  // 墙面顶部暖色投光
  const top = ctx.createLinearGradient(0, 0, 0, 250);
  top.addColorStop(0, 'rgba(236,198,128,0.16)'); top.addColorStop(0.45, 'rgba(180,140,80,0.04)'); top.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = top; ctx.fillRect(L, 0, W, 260);
  // 展墙底板
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 26;
  fillRoundRect(ctx, WALL_X - 34, WALL_Y - 34, WALL_W + 68, 4 * CELL_H + 3 * GAP_Y + 68, 6, '#1c2c2c');
  ctx.restore();
  const wg = ctx.createLinearGradient(WALL_X, WALL_Y - 34, WALL_X + WALL_W, WALL_Y + 4 * CELL_H + GAP_Y * 3 + 34);
  wg.addColorStop(0, '#203535'); wg.addColorStop(0.5, '#182b2d'); wg.addColorStop(1, '#132326');
  fillRoundRect(ctx, WALL_X - 30, WALL_Y - 30, WALL_W + 60, 4 * CELL_H + 3 * GAP_Y + 60, 5, wg);
  ctx.strokeStyle = 'rgba(212,176,108,0.5)'; ctx.lineWidth = 2;
  roundRectPath(ctx, WALL_X - 27, WALL_Y - 27, WALL_W + 54, 4 * CELL_H + 3 * GAP_Y + 54, 4); ctx.stroke();
  ctx.strokeStyle = 'rgba(212,176,108,0.22)'; ctx.lineWidth = 1;
  roundRectPath(ctx, WALL_X - 22, WALL_Y - 22, WALL_W + 44, 4 * CELL_H + 3 * GAP_Y + 44, 3); ctx.stroke();
  // 展墙标题
  drawText(ctx, '鹈 鹕 骑 行 艺 术 通 史', 500, 38, { size: 20, family: 'serif', weight: '600', color: '#e3c98f', align: 'center', letterSpacing: 6, alpha: 0.95 });
  // 左右两盏壁灯
  for (const x of [WALL_X - 74, WALL_X + WALL_W + 74]) {
    const gl = ctx.createRadialGradient(x, 320, 0, x, 320, 170);
    gl.addColorStop(0, 'rgba(255,224,160,0.16)'); gl.addColorStop(1, 'rgba(255,224,160,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, 320, 170, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(230,198,132,0.55)'; ctx.beginPath(); ctx.ellipse(x, 270, 12, 22, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,238,196,0.85)'; ctx.beginPath(); ctx.ellipse(x, 270, 5, 13, 0, 0, TAU); ctx.fill();
  }
  // 地面反光与地毯线
  const floor = ctx.createLinearGradient(0, 790, 0, 1000);
  floor.addColorStop(0, 'rgba(0,0,0,0.16)'); floor.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = floor; ctx.fillRect(L, 792, W, 208);
  ctx.strokeStyle = 'rgba(210,175,108,0.25)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(120, 820); ctx.lineTo(1660, 820); ctx.stroke();
}

// ---------- 第 22 格：空席位新闻发布会 ----------
function drawSeatCell(ctx, x, y, w, h, t) {
  const tl = Math.max(0, t);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.translate(x, y);
  // 背景墙：深青丝绒 + 中央暖光
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#234a50'); bg.addColorStop(0.55, '#143238'); bg.addColorStop(1, '#0b1d21');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  // 幕布褶皱
  const rng = seededRandom('outro-seat-cloth');
  for (let i = 0; i < 20; i++) {
    const xx = (i / 20) * w + rng() * 4;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.16)';
    ctx.fillRect(xx, 0, w / 34 + rng() * 3, h * 0.72);
  }
  // 背板压纹：细菱形网格 + 虚构鹈鹕徽记（非任何真实媒体标志）
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h * 0.68); ctx.clip();
  ctx.strokeStyle = 'rgba(170,214,212,0.10)'; ctx.lineWidth = 0.6;
  for (let d = -h; d < w + h; d += 11) {
    ctx.beginPath(); ctx.moveTo(d, 0); ctx.lineTo(d + h * 0.68, h * 0.68); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(d, 0); ctx.lineTo(d - h * 0.68, h * 0.68); ctx.stroke();
  }
  ctx.restore();
  // 暖聚光
  const spot = ctx.createRadialGradient(w * 0.5, h * 0.34, 2, w * 0.5, h * 0.42, w * 0.48);
  spot.addColorStop(0, 'rgba(255,228,170,0.3)'); spot.addColorStop(0.55, 'rgba(255,214,140,0.08)'); spot.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = spot; ctx.fillRect(0, 0, w, h);
  // 墙面徽记：圆环 + 鹈鹕侧影（虚构）
  ctx.save();
  ctx.globalAlpha = 0.32; ctx.strokeStyle = '#ecd9a7'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.arc(w * 0.5, h * 0.22, h * 0.115, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(w * 0.5, h * 0.22, h * 0.095, 0, TAU); ctx.stroke();
  // 简化鹈鹕头+长喙图形
  ctx.fillStyle = '#ecd9a7';
  ctx.beginPath(); ctx.ellipse(w * 0.5 - h * 0.02, h * 0.22, h * 0.03, h * 0.035, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w * 0.5 + h * 0.005, h * 0.208); ctx.lineTo(w * 0.5 + h * 0.095, h * 0.236); ctx.lineTo(w * 0.5 + h * 0.012, h * 0.242); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w * 0.5 - h * 0.02, h * 0.252); ctx.quadraticCurveTo(w * 0.5 + h * 0.02, h * 0.292, w * 0.5 + h * 0.06, h * 0.255); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#234a50'; ctx.beginPath(); ctx.arc(w * 0.5 - h * 0.025, h * 0.214, h * 0.006, 0, TAU); ctx.fill();
  ctx.restore();
  // 徽记下的小字（虚构机构）
  ctx.save(); ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#e9d7a6'; ctx.font = '600 ' + (h * 0.032) + 'px ' + FONTS.song; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('鹈 鹕 通 讯 · 记 者 席', w * 0.5, h * 0.345);
  ctx.restore();

  const tableTop = h * 0.652;
  const passStart = CUES.outroPassStart, passEnd = CUES.outroFreeze; // 142.15 – 142.8
  // 最后一拍从席位后方一闪而过的鹈鹕（画在椅子与桌子之前）
  if (tl >= passStart - 0.02 && tl < passEnd + 0.02) {
    const u = clamp((tl - passStart) / (passEnd - passStart));
    const pose = computePose(tl);
    const s = (h * 0.64) / 602;
    const xCenter = w * (lerp(-0.28, 1.28, u));
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, w, tableTop + 1.5); ctx.clip();
    // 速度线
    ctx.globalAlpha = 0.25 * Math.sin(Math.PI * u);
    ctx.strokeStyle = '#fff3cf'; ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(xCenter - w * 0.16 - i * 3, h * (0.22 + i * 0.085)); ctx.lineTo(xCenter - w * 0.07 - i * 2.2, h * (0.22 + i * 0.085)); ctx.stroke(); }
    ctx.globalAlpha = 1;
    ctx.translate(xCenter, h * 0.76); ctx.scale(s, s); ctx.translate(-500, -842);
    drawReferenceRig(ctx, pose, { shadow: false });
    ctx.restore();
  }

  // 空椅子（高背皮椅，木质扶手）
  const chX = w * 0.5, chTop = h * 0.255, chW = w * 0.215, chBottom = tableTop + 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1.5;
  // 靠背
  const backG = ctx.createLinearGradient(chX - chW / 2, chTop, chX + chW / 2, chTop + h * 0.3);
  backG.addColorStop(0, '#6b4630'); backG.addColorStop(0.45, '#4b2f20'); backG.addColorStop(1, '#2b1a11');
  fillRoundRect(ctx, chX - chW / 2, chTop, chW, h * 0.31, Math.min(7, w * 0.028), backG);
  ctx.strokeStyle = 'rgba(236,205,148,0.45)'; ctx.lineWidth = 1.1; ctx.stroke();
  // 靠背绗缝
  ctx.strokeStyle = 'rgba(20,10,6,0.35)'; ctx.lineWidth = 0.8;
  for (let i = 1; i < 4; i++) { const yy = chTop + (h * 0.31) * i / 4; ctx.beginPath(); ctx.moveTo(chX - chW / 2 + 3, yy); ctx.lineTo(chX + chW / 2 - 3, yy); ctx.stroke(); }
  // 靠背顶弧金边
  ctx.beginPath(); ctx.moveTo(chX - chW / 2 + 2, chTop + 1.5); ctx.quadraticCurveTo(chX, chTop - 3, chX + chW / 2 - 2, chTop + 1.5); ctx.strokeStyle = 'rgba(245,213,148,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
  // 椅背两侧木框
  ctx.strokeStyle = '#2b1a10'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(chX - chW / 2, chTop + h * 0.02); ctx.lineTo(chX - chW / 2, chBottom); ctx.moveTo(chX + chW / 2, chTop + h * 0.02); ctx.lineTo(chX + chW / 2, chBottom); ctx.stroke();
  // 扶手
  ctx.strokeStyle = '#5e3f28'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(chX - chW * 0.78, h * 0.545); ctx.quadraticCurveTo(chX - chW * 0.9, h * 0.56, chX - chW * 0.84, h * 0.66); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(chX + chW * 0.78, h * 0.545); ctx.quadraticCurveTo(chX + chW * 0.9, h * 0.56, chX + chW * 0.84, h * 0.66); ctx.stroke();
  ctx.strokeStyle = 'rgba(236,199,132,0.4)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(chX - chW * 0.78, h * 0.542); ctx.quadraticCurveTo(chX - chW * 0.9, h * 0.557, chX - chW * 0.84, h * 0.655); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(chX + chW * 0.78, h * 0.542); ctx.quadraticCurveTo(chX + chW * 0.9, h * 0.558, chX + chW * 0.84, h * 0.655); ctx.stroke();
  ctx.restore();

  // 长桌
  const topG = ctx.createLinearGradient(0, tableTop - 8, 0, tableTop + 8);
  topG.addColorStop(0, '#6b4a32'); topG.addColorStop(0.5, '#85603f'); topG.addColorStop(1, '#3d2718');
  ctx.fillStyle = topG; ctx.fillRect(-2, tableTop - 5, w + 4, h * 0.065);
  ctx.fillStyle = 'rgba(255,225,170,0.3)'; ctx.fillRect(0, tableTop - 5, w, 1.2);
  const front = ctx.createLinearGradient(0, tableTop + h * 0.04, 0, h);
  front.addColorStop(0, '#3a2618'); front.addColorStop(0.5, '#2a1b11'); front.addColorStop(1, '#1b110b');
  ctx.fillStyle = front; ctx.fillRect(-2, tableTop + h * 0.05, w + 4, h * 1.1);
  ctx.strokeStyle = 'rgba(255,220,160,0.18)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, tableTop + h * 0.06); ctx.lineTo(w, tableTop + h * 0.06); ctx.stroke();
  // 木纹
  const wr = seededRandom('outro-table-grain');
  ctx.strokeStyle = 'rgba(255,215,150,0.06)'; ctx.lineWidth = 0.7;
  for (let i = 0; i < 16; i++) { const yy = tableTop + h * 0.09 + i * (h * 0.022); ctx.beginPath(); ctx.moveTo(wr() * w * 0.2, yy); ctx.bezierCurveTo(w * 0.3, yy + 2, w * 0.6, yy - 2, w, yy + (wr() - 0.5) * 2); ctx.stroke(); }

  // 桌面物件：纸张、水杯
  ctx.save();
  ctx.translate(w * 0.16, tableTop + h * 0.012); ctx.rotate(-0.05);
  ctx.fillStyle = '#e9e1cf'; ctx.fillRect(-w * 0.045, -h * 0.015, w * 0.1, h * 0.032);
  ctx.fillStyle = 'rgba(60,45,28,0.4)'; for (let i = 0; i < 3; i++) ctx.fillRect(-w * 0.035, -h * 0.006 + i * h * 0.006, w * 0.075, 0.7);
  ctx.restore();
  // 水杯
  ctx.save(); ctx.translate(w * 0.83, tableTop + h * 0.002);
  ctx.fillStyle = 'rgba(210,235,235,0.35)'; ctx.beginPath(); ctx.moveTo(-4, -h * 0.055); ctx.lineTo(4, -h * 0.055); ctx.lineTo(2.8, 0.5); ctx.lineTo(-2.8, 0.5); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(235,250,250,0.55)'; ctx.lineWidth = 0.7; ctx.stroke();
  ctx.fillStyle = 'rgba(170,215,220,0.4)'; ctx.fillRect(-3.3, -h * 0.026, 6.6, h * 0.025);
  ctx.restore();

  // 一排麦克风（纯通用造型，无任何真实媒体标志）
  const mics = [
    { x: 0.285, hh: 0.205, lean: 0.32, r: 0.040, fill: '#1d2426' },
    { x: 0.365, hh: 0.25, lean: 0.18, r: 0.045, fill: '#252d2f' },
    { x: 0.455, hh: 0.285, lean: 0.08, r: 0.052, fill: '#2d3538' },
    { x: 0.555, hh: 0.268, lean: -0.1, r: 0.047, fill: '#222a2c' },
    { x: 0.645, hh: 0.228, lean: -0.2, r: 0.043, fill: '#1c2426' },
    { x: 0.725, hh: 0.19, lean: -0.32, r: 0.037, fill: '#20282a' },
  ];
  for (const m of mics) {
    ctx.save();
    const bx = w * m.x, by = tableTop + h * 0.018;
    const topx = bx + m.lean * w * 0.12, topy = by - h * m.hh;
    // 底座
    ctx.fillStyle = '#151b1d'; ctx.beginPath(); ctx.ellipse(bx, by, w * 0.03, h * 0.017, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,227,165,0.25)'; ctx.beginPath(); ctx.ellipse(bx - 1, by - 1, w * 0.018, h * 0.008, 0, 0, TAU); ctx.fill();
    // 支架
    const grad = ctx.createLinearGradient(topx, 0, topx + 3, 0);
    grad.addColorStop(0, '#4e5a5e'); grad.addColorStop(0.5, '#1c2325'); grad.addColorStop(1, '#0b0f10');
    ctx.strokeStyle = grad; ctx.lineWidth = Math.max(1.3, w * 0.0075); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + m.lean * 4, by - h * m.hh * 0.55, topx, topy + h * m.r * 0.4); ctx.stroke();
    // 泡沫话筒头
    const rx = w * m.r, ry = h * m.r * 0.95;
    const hg = ctx.createRadialGradient(topx - rx * 0.35, topy - ry * 0.4, 0.5, topx, topy, rx * 1.25);
    hg.addColorStop(0, '#707c7f'); hg.addColorStop(0.35, m.fill); hg.addColorStop(1, '#090d0e');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(topx, topy, rx, ry, m.lean * 0.4, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,205,0.2)'; ctx.lineWidth = 0.8; ctx.stroke();
    // 泡沫网纹
    ctx.save(); ctx.beginPath(); ctx.ellipse(topx, topy, rx, ry, m.lean * 0.4, 0, TAU); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.09)'; ctx.lineWidth = 0.55;
    for (let d = -rx * 2; d < rx * 2; d += 2.6) { ctx.beginPath(); ctx.moveTo(topx + d, topy - ry); ctx.lineTo(topx + d + rx, topy + ry); ctx.stroke(); ctx.beginPath(); ctx.moveTo(topx + d, topy - ry); ctx.lineTo(topx + d - rx, topy + ry); ctx.stroke(); }
    ctx.restore();
    // 话筒环
    ctx.fillStyle = 'rgba(240,210,150,0.5)'; ctx.fillRect(topx - rx * 0.65, topy + ry * 0.95, rx * 1.3, 1.2);
    ctx.restore();
  }

  // 席卡：鹈鹕（本人）
  const cardW = w * 0.36, cardH = h * 0.135, cardX = w * 0.5 - cardW / 2, cardY = tableTop + h * 0.075;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
  ctx.beginPath(); ctx.moveTo(cardX - cardW * 0.04, cardY); ctx.lineTo(cardX + cardW * 1.04, cardY); ctx.lineTo(cardX + cardW * 0.96, cardY + cardH); ctx.lineTo(cardX + cardW * 0.04, cardY + cardH); ctx.closePath();
  ctx.fillStyle = '#f4ecd9'; ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(130,100,56,0.6)'; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.fillStyle = '#1f1811'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 ' + (h * 0.086) + 'px ' + FONTS.song;
  ctx.fillText('鹈鹕（本人）', w * 0.5, cardY + cardH * 0.4);
  ctx.font = '600 ' + (h * 0.031) + 'px ' + FONTS.latinSerif; ctx.fillStyle = 'rgba(72,55,34,0.82)';
  ctx.fillText('P E L I C A N   ( I N   P E R S O N )', w * 0.5, cardY + cardH * 0.78);
  ctx.restore();

  // 车铃余韵：最后一拍掠过时，右上角两声金色铃响弧线
  if (tl >= CUES.outroFinalBell && tl <= CUES.outroFreeze + 0.12) {
    const u = clamp((tl - CUES.outroFinalBell) / 0.35);
    const bx = w * 0.84, by = h * 0.2;
    ctx.save(); ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const rr = (h * 0.05) + (u + k * 0.18) * h * 0.14;
      ctx.globalAlpha = (1 - u) * 0.7 * (1 - k * 0.25);
      ctx.strokeStyle = '#ffe3a1'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(bx, by, rr, -0.9, 0.35); ctx.stroke();
      ctx.beginPath(); ctx.arc(bx, by, rr * 0.7, -0.8, 0.25); ctx.stroke();
    }
    ctx.restore();
  }

  // 暗角
  const vg = ctx.createRadialGradient(w * 0.5, h * 0.48, h * 0.28, w * 0.5, h * 0.5, w * 0.68);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// ---------- 展格绘制 ----------
function drawGoldFrame(ctx, c, highlight = 0) {
  const { x, y, w, h } = c;
  ctx.save();
  // 投影
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5;
  fillRoundRect(ctx, x, y, w, h, 3, '#1a140d');
  ctx.restore();
  ctx.save();
  // 外框鎏金
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#d4b171'); g.addColorStop(0.22, '#f0d79c'); g.addColorStop(0.5, '#8f6d3e'); g.addColorStop(0.78, '#e3c283'); g.addColorStop(1, '#6f512c');
  fillRoundRect(ctx, x, y, w, h, 3, g);
  ctx.strokeStyle = 'rgba(30,20,10,0.85)'; ctx.lineWidth = 1.2; roundRectPath(ctx, x, y, w, h, 3); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,196,0.55)'; ctx.lineWidth = 0.8; roundRectPath(ctx, x + 1.8, y + 1.8, w - 3.6, h - 3.6, 2); ctx.stroke();
  // 内衬纸
  fillRoundRect(ctx, x + 3.8, y + 3.8, w - 7.6, h - 7.6, 1.5, '#efe6d0');
  ctx.strokeStyle = 'rgba(91,68,40,0.65)'; ctx.lineWidth = 0.8; roundRectPath(ctx, x + 3.8, y + 3.8, w - 7.6, h - 7.6, 1.5); ctx.stroke();
  if (highlight > 0.01) { ctx.strokeStyle = 'rgba(255,238,180,' + (0.75 * highlight) + ')'; ctx.lineWidth = 2; roundRectPath(ctx, x - 1, y - 1, w + 2, h + 2, 4); ctx.stroke(); }
  ctx.restore();
}

function drawCaptionStrip(ctx, c, idx, era) {
  const baseY = c.iy + c.ih + 2;
  if (idx === 21) {
    drawText(ctx, '22', c.x + 14, baseY + 14, { size: 12.5, family: 'latinSerif', weight: '700', color: '#9a3a2c' });
    drawText(ctx, '鹈鹕（本人）', c.x + 34, baseY + 14, { size: 12.5, family: 'song', weight: '700', color: '#322618', letterSpacing: 0.5 });
    drawText(ctx, '空席', c.x + c.w - 12, baseY + 14, { size: 11, family: 'song', color: '#7a5a3c', align: 'right' });
  } else {
    const num = String(idx + 1).padStart(2, '0');
    drawText(ctx, num, c.x + 14, baseY + 14, { size: 12.5, family: 'latinSerif', weight: '700', color: '#98713e' });
    drawText(ctx, era.zh, c.x + 34, baseY + 14, { size: 12, family: 'song', weight: '600', color: '#322618', letterSpacing: 0.3, maxWidth: c.w - 80 });
    drawText(ctx, era.years.replace(/^约\s*/, ''), c.x + c.w - 12, baseY + 14, { size: 10.5, family: 'song', color: '#7a5a3c', align: 'right', maxWidth: 80 });
  }
}

// ---------- 镜头 ----------
function cameraAt(t) {
  const local = t - T0;
  // 进入尾声：镜头略微拉远至全展墙
  let z = 1 + 0.075 * (1 - easeOutCubic(clamp(local / 1.35)));
  let cx = 500, cy = 500;
  // 本地 3.0s（134.0）起缓缓推向第 22 格，6.0s（137.0）停住
  const push = easeInOutCubic(clamp((local - 3.0) / 3.0));
  if (push > 0) {
    const targetZ = 3.15;
    z = lerp(z, targetZ, push);
    cx = lerp(cx, CELL22.cx, push);
    cy = lerp(cy, CELL22.cy - 6, push);
  }
  // 停住后极缓慢靠近；到 142.8s 静止定格
  if (local > 6.0) {
    const holdT = Math.min(local, 11.8) - 6.0;
    z += holdT * 0.006;
  }
  return { z, cx, cy };
}

const FLASH_TIMES = [135.0, 135.5, 136.0, 136.5, 137.0];
function flashAt(t) {
  let f = 0;
  for (const ft of FLASH_TIMES) {
    const dt = t - ft;
    if (dt >= 0 && dt < 0.5) {
      f += Math.exp(-dt / 0.075) * 0.95 + Math.exp(-dt / 0.24) * 0.16;
    }
  }
  return clamp(f, 0, 1.25);
}

function drawFlash(ctx, t, cam, cellScreen) {
  const f = flashAt(t);
  if (f <= 0.005) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const sx = cellScreen.x, sy = cellScreen.y;
  const gr = ctx.createRadialGradient(sx, sy, 10, sx, sy, 720);
  gr.addColorStop(0, 'rgba(255,250,232,' + clamp(f * 0.62, 0, 0.8) + ')');
  gr.addColorStop(0.35, 'rgba(255,245,220,' + clamp(f * 0.24, 0, 0.45) + ')');
  gr.addColorStop(1, 'rgba(255,245,220,0)');
  ctx.fillStyle = gr; ctx.fillRect(VIEW_LEFT, 0, VIEW_RIGHT - VIEW_LEFT, 1000);
  // 镜头星芒
  ctx.globalAlpha = clamp(f * 0.9, 0, 1);
  ctx.translate(sx, sy);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8 + 0.2;
    const len = (i % 2 === 0 ? 210 : 110) * (0.7 + f * 0.3);
    ctx.strokeStyle = 'rgba(255,250,232,' + (0.35 * clamp(f, 0, 1)) + ')'; ctx.lineWidth = i % 2 === 0 ? 2.2 : 1.1;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 24, Math.sin(a) * 24); ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len); ctx.stroke();
  }
  ctx.restore();
  // 轻微整屏提亮
  ctx.save(); ctx.fillStyle = 'rgba(255,250,238,' + clamp(f * 0.10, 0, 0.16) + ')'; ctx.fillRect(VIEW_LEFT, 0, VIEW_RIGHT - VIEW_LEFT, 1000); ctx.restore();
}

function drawSubtitleBar(ctx, text, alpha, y, size = 48) {
  if (alpha <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const tw = measureText(ctx, text, { size, family: 'serif', weight: '600', letterSpacing: 2.2 });
  // 两侧金线
  ctx.strokeStyle = 'rgba(220,190,126,0.65)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(500 - tw / 2 - 76, y - 16); ctx.lineTo(500 - tw / 2 - 22, y - 16); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(500 + tw / 2 + 22, y - 16); ctx.lineTo(500 + tw / 2 + 76, y - 16); ctx.stroke();
  ctx.save(); for (const xx of [500 - tw / 2 - 82, 500 + tw / 2 + 82]) { ctx.translate(xx, y - 16); ctx.rotate(Math.PI / 4); ctx.fillStyle = 'rgba(220,190,126,0.8)'; ctx.fillRect(-3.2, -3.2, 6.4, 6.4); ctx.translate(-xx, -(y - 16)); } ctx.restore();
  drawText(ctx, text, 500, y, { size, family: 'serif', weight: '600', color: '#f3ead4', align: 'center', letterSpacing: 2.2, shadowColor: 'rgba(0,0,0,0.75)', shadowBlur: 8, shadowOffsetY: 2 });
  ctx.restore();
}

export default {
  id: 'outro',
  prewarm: prewarmOutro,
  render(ctx, t, env) {
    const local = t - T0;
    const tAnim = Math.min(t, CUES.outroFreeze); // 142.8 之后静止定格
    const L = VIEW_LEFT, W = VIEW_RIGHT - VIEW_LEFT;
    ctx.save();
    drawRoom(ctx, tAnim);
    const cam = cameraAt(tAnim);
    // 世界相机
    ctx.save();
    ctx.translate(500, 500); ctx.scale(cam.z, cam.z); ctx.translate(-cam.cx, -cam.cy);
    const flash = flashAt(t);
    // 展格
    for (let i = 0; i < 22; i++) {
      const c = cellRect(i);
      if (i < 21) {
        const era = ERAS[i];
        drawGoldFrame(ctx, c);
        const img = getEraCell(era);
        ctx.save(); ctx.beginPath(); ctx.rect(c.ix, c.iy, c.iw, c.ih); ctx.clip();
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, c.ix, c.iy, c.iw, c.ih);
        ctx.restore();
        ctx.strokeStyle = 'rgba(47,35,20,0.75)'; ctx.lineWidth = 1; ctx.strokeRect(c.ix, c.iy, c.iw, c.ih);
        drawCaptionStrip(ctx, c, i, era);
      } else {
        const hi = clamp(flash * 1.2 + (local > 5.4 ? 0.35 : 0), 0, 1);
        drawGoldFrame(ctx, c, hi);
        ctx.save(); ctx.beginPath(); ctx.rect(c.ix, c.iy, c.iw, c.ih); ctx.clip();
        drawSeatCell(ctx, c.ix, c.iy, c.iw, c.ih, tAnim);
        ctx.restore();
        ctx.strokeStyle = 'rgba(47,35,20,0.75)'; ctx.lineWidth = 1; ctx.strokeRect(c.ix, c.iy, c.iw, c.ih);
        drawCaptionStrip(ctx, c, i, null);
      }
    }
    ctx.restore();

    // 底部字幕渐变与字幕（屏幕固定，不随镜头缩放）
    const bottom = ctx.createLinearGradient(0, 792, 0, 1000);
    bottom.addColorStop(0, 'rgba(5,9,11,0)'); bottom.addColorStop(0.4, 'rgba(5,9,11,0.72)'); bottom.addColorStop(1, 'rgba(4,7,9,0.94)');
    ctx.fillStyle = bottom; ctx.fillRect(L, 792, W, 208);

    // 屏幕坐标下的第 22 格中心
    const sx = 500 + (CELL22.cx - cam.cx) * cam.z;
    const sy = 500 + (CELL22.cy - cam.cy) * cam.z;
    drawFlash(ctx, t, cam, { x: sx, y: sy });

    // 字幕 1：全景
    const a1 = window01(t, CUES.outroLine1, 134.12, 0.32);
    drawSubtitleBar(ctx, '截至目前，人类共提交了 21 份答卷。', a1, 886, 49);
    // 字幕 2：停住之后
    const a2 = window01(t, CUES.outroLine2, 146.0, 0.32);
    drawSubtitleBar(ctx, '鹈鹕本人对此尚未发表评论。', a2, 886, 51);

    // 顶部直播小标 + 右下角计数
    ctx.save();
    ctx.globalAlpha = 0.82;
    drawText(ctx, '新闻发布会 · 现场', L + 46, 52, { size: 16, family: 'serif', color: '#d8c599', letterSpacing: 2 });
    drawText(ctx, '21 份答卷 + 1 个空席', VIEW_RIGHT - 42, 52, { size: 16, family: 'serif', color: '#d8c599', align: 'right', letterSpacing: 2 });
    ctx.restore();
    ctx.restore();
  },
};