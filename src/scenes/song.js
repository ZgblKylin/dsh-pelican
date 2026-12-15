/**
 * 版块 5 · 宋代青绿水墨山水 / Song Blue-Green Landscape（约 1000）
 * 运镜：前段近景 1.2s → 中段巨峰远景（+100px/s 额外前推，累计入偏移）→ 后段近景 1.2s；
 * 推近段 4.8→6.0s 把累计额外偏移平滑退回 0（净零回程）：local 0/6 时 extraScroll=0、世界层偏移===舞台 dx。
 * 全程围绕居中世界锚点缩放，主角始终居中，local 0 / 6 还原标准居中构图。
 */

import { clamp, smoothstep, hexAlpha, drawGrain, TAU } from '../kit/index.js';
import { drawSongHero } from './song-hero.js';
import * as W from './song-world.js';

export const meta = { id: 'song', titleZh: '宋代青绿水墨山水', titleEn: 'Song Blue-Green Landscape', era: '约1000' };

const FONT_ZH = '"Noto Serif SC","Source Han Serif SC","STZhongsong","STSong","SimSun",serif';
const FONT_ZH_BRUSH = '"STKaiti","KaiTi","FangSong","Noto Serif SC","SimSun",serif';
const FONT_EN = 'Georgia,"Times New Roman","Noto Serif","Songti SC",serif';
const VIEW = { left: -388.89, right: 1388.89, top: 0, bottom: 1000, width: 1777.78, height: 1000 };

function roundRect(ctx, x, y, w, h, r) {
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

function seal(ctx, x, y, size, text, opts = {}) {
  const { fill = '#b23b2c', color = '#fbf3df', font = FONT_ZH, fontSize = size * 0.62, vertical = false } = opts;
  ctx.save();
  const wob = size * 0.03;
  ctx.beginPath();
  ctx.moveTo(x + wob, y);
  ctx.lineTo(x + size - wob * 0.6, y + wob * 0.4);
  ctx.lineTo(x + size, y + size - wob);
  ctx.lineTo(x + size * 0.55, y + size);
  ctx.lineTo(x + wob * 0.5, y + size - wob * 0.3);
  ctx.lineTo(x, y + wob);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = hexAlpha('#7d231b', 0.55);
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.strokeStyle = hexAlpha(color, 0.66);
  ctx.lineWidth = 1.1;
  ctx.strokeRect(x + size * 0.1, y + size * 0.1, size * 0.8, size * 0.8);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 ' + Math.round(fontSize) + 'px ' + font;
  if (vertical) {
    const chars = text.split('');
    for (let i = 0; i < chars.length; i += 1) {
      ctx.fillText(chars[i], x + size / 2, y + size * (0.5 + (i - (chars.length - 1) / 2) * 0.68));
    }
  } else {
    ctx.fillText(text, x + size / 2, y + size / 2 + 1);
  }
  ctx.restore();
}

/**
 * 屏幕固定层：青绿山水题签。
 * 位置严格落在 [356, 644]：舞台在 local=0.5 / 5.5 时的左右裁切边界分别为 351.9 / 647.4，
 * 因此全段安全期内题签完整可读、不被过框画幅裁切。
 */
function drawSongTitle(ctx, local) {
  // 安全期 local∈[0.5,5.5]：左侧裁切线 0.486s 越过题签左缘、右侧 5.514s 越过右缘，淡入淡出均在其内完成。
  const alpha = clamp(smoothstep(0.28, 0.488, local) * (1 - smoothstep(5.5, 5.57, local)), 0, 1);
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const cx = 500;
  const x = 356;
  const y = 22;
  const w = 288;
  const h = 170;
  // 淡投影
  ctx.save();
  ctx.shadowColor = 'rgba(32,42,32,0.34)';
  ctx.shadowBlur = 15;
  ctx.shadowOffsetY = 5;
  roundRect(ctx, x, y, w, h, 7);
  ctx.fillStyle = 'rgba(250,245,230,0.97)';
  ctx.fill();
  ctx.restore();
  // 纸底
  roundRect(ctx, x, y, w, h, 7);
  const bg = ctx.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, '#fcf8ec');
  bg.addColorStop(0.55, '#f6efdc');
  bg.addColorStop(1, '#ede1c4');
  ctx.fillStyle = bg;
  ctx.fill();
  // 双线边框与四角回纹
  roundRect(ctx, x + 0.8, y + 0.8, w - 1.6, h - 1.6, 6.4);
  ctx.strokeStyle = hexAlpha('#37524b', 0.82);
  ctx.lineWidth = 1.7;
  ctx.stroke();
  roundRect(ctx, x + 5.5, y + 5.5, w - 11, h - 11, 4);
  ctx.strokeStyle = hexAlpha('#8a7c58', 0.5);
  ctx.lineWidth = 1.0;
  ctx.stroke();
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const px = cx + sx * (w / 2 - 13);
    const py = y + h / 2 + sy * (h / 2 - 13);
    ctx.strokeStyle = hexAlpha('#37524b', 0.62);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px + sx * 8, py);
    ctx.lineTo(px + sx * 8, py - sy * 8);
    ctx.lineTo(px, py - sy * 8);
    ctx.stroke();
  }
  // 两侧朱印：左「青绿」（竖排）、右「宋」
  seal(ctx, x + 9, y + 15, 36, '青绿', { fontSize: 14.5, vertical: true });
  seal(ctx, x + w - 45, y + 15, 36, '宋', { fontSize: 23 });
  // 中文标题：两行四字，宋体
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 40px ' + FONT_ZH;
  try { ctx.letterSpacing = '6px'; } catch (err) { /* */ }
  ctx.fillStyle = 'rgba(120,90,44,0.26)';
  ctx.fillText('宋代青绿', cx + 1.4, y + 57 + 1.4);
  ctx.fillStyle = '#182b26';
  ctx.fillText('宋代青绿', cx, y + 57);
  ctx.fillStyle = 'rgba(120,90,44,0.26)';
  ctx.fillText('水墨山水', cx + 1.4, y + 103 + 1.4);
  ctx.fillStyle = '#182b26';
  ctx.fillText('水墨山水', cx, y + 103);
  try { ctx.letterSpacing = '0px'; } catch (err) { /* */ }
  // 青绿分界线与赭金小菱
  const ly = y + 116;
  const lg = ctx.createLinearGradient(cx - 100, 0, cx + 100, 0);
  lg.addColorStop(0, 'rgba(44,107,103,0)');
  lg.addColorStop(0.2, 'rgba(44,107,103,0.72)');
  lg.addColorStop(0.8, 'rgba(44,107,103,0.72)');
  lg.addColorStop(1, 'rgba(44,107,103,0)');
  ctx.strokeStyle = lg;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx - 100, ly);
  ctx.lineTo(cx - 9, ly);
  ctx.moveTo(cx + 9, ly);
  ctx.lineTo(cx + 100, ly);
  ctx.stroke();
  ctx.fillStyle = '#b58a3f';
  ctx.beginPath();
  ctx.moveTo(cx, ly - 4.2);
  ctx.lineTo(cx + 4.2, ly);
  ctx.lineTo(cx, ly + 4.2);
  ctx.lineTo(cx - 4.2, ly);
  ctx.closePath();
  ctx.fill();
  // 英文名
  ctx.textAlign = 'center';
  ctx.font = '600 16.5px ' + FONT_EN;
  try { ctx.letterSpacing = '0.5px'; } catch (err) { /* */ }
  ctx.fillStyle = '#27433d';
  ctx.fillText('Song Blue-Green Landscape', cx, y + 138);
  try { ctx.letterSpacing = '0px'; } catch (err) { /* */ }
  // 年代
  ctx.font = '700 16.5px ' + FONT_ZH;
  try { ctx.letterSpacing = '1.2px'; } catch (err) { /* */ }
  ctx.fillStyle = '#9c3327';
  ctx.fillText('约1000 · 北宋', cx, y + 159);
  try { ctx.letterSpacing = '0px'; } catch (err) { /* */ }
  ctx.restore();
}

/**
 * 远景阶段题注：「山脚小径 · 奋力爬坡中」+ 圈画小小主角 + 一本正经的海拔计数。
 * 题注签条位于 x∈[650,942]：可完整存活至 local≈4.5（右侧裁切线到 944 以内），
 * 在 faded 窗口内平稳淡出。
 */
function drawSongCaption(ctx, local, zoom, liftPx, theta) {
  const alpha = clamp(smoothstep(1.4, 1.9, local) * (1 - smoothstep(4.05, 4.5, local)), 0, 1);
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const x = 650;
  const top = 32;
  const w = 292;
  const h = 88;
  ctx.save();
  ctx.shadowColor = 'rgba(30,44,36,0.3)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  roundRect(ctx, x, top, w, h, 6);
  ctx.fillStyle = 'rgba(250,245,231,0.96)';
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, top, w, h, 6);
  const g = ctx.createLinearGradient(x, top, x, top + h);
  g.addColorStop(0, 'rgba(253,249,238,0.97)');
  g.addColorStop(1, 'rgba(241,232,212,0.95)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = hexAlpha('#37524b', 0.7);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // 朱砂色阶小竖条
  const bar = ctx.createLinearGradient(0, top + 14, 0, top + h - 14);
  bar.addColorStop(0, '#b53a2c');
  bar.addColorStop(1, '#d08a4a');
  ctx.fillStyle = bar;
  ctx.fillRect(x + 11, top + 15, 3.6, h - 30);
  // 题注主文
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 23.5px ' + FONT_ZH;
  try { ctx.letterSpacing = '0.6px'; } catch (err) { /* */ }
  ctx.fillStyle = '#182b26';
  ctx.fillText('山脚小径 · 奋力爬坡中', x + 24, top + 38);
  try { ctx.letterSpacing = '0px'; } catch (err) { /* */ }
  // 海拔计数（一本正经）
  const ratio = clamp(liftPx / W.ROAD_LIFT, 0, 1);
  // 与真实抬升相称：300px 总高差 ≈ 一本正经记作「约 100–290 丈」
  const climbed = Math.round(96 + ratio * 220);
  const mood = ratio > 0.62 ? '呼吸渐乱' : ratio > 0.3 ? '呼吸尚匀' : '意气风发';
  ctx.font = '500 15px ' + FONT_ZH;
  try { ctx.letterSpacing = '0.4px'; } catch (err) { /* */ }
  ctx.fillStyle = '#3a6760';
  ctx.fillText('已攀登 ' + climbed + ' 丈 · ' + mood, x + 26, top + 64);
  try { ctx.letterSpacing = '0px'; } catch (err) { /* */ }
  ctx.fillStyle = hexAlpha('#b23b2c', 0.85);
  ctx.beginPath();
  ctx.arc(x + w - 18, top + 60, 3.2, 0, TAU);
  ctx.fill();

  // 圈画小小主角 + 引线（跟着坡度俯仰走：以主角身轴中心 + 抬升 + 缩放计算椭圆的椭圆）
  const th = theta || 0;
  const sinT = Math.sin(th);
  const cosT = Math.cos(th);
  const cx = 500 + 302 * sinT * zoom;
  const cy = 842 - (liftPx + 302 * cosT) * zoom;
  const rx = Math.max(112, 400 * zoom + 24);
  const ry = Math.max(94, 344 * zoom + 18);
  ctx.save();
  ctx.strokeStyle = hexAlpha('#a93a2c', 0.62);
  ctx.lineWidth = 2.3;
  ctx.setLineDash([11, 8.5]);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, th * 0.9, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  const p0 = { x: cx + rx * 0.72 + 18, y: cy - ry * 0.8 - 8 };
  const p1 = { x: cx + rx * 1.5 + 68, y: cy - ry * 1.6 - 14 };
  const p2 = { x: x - 6, y: top + h * 0.52 };
  ctx.strokeStyle = hexAlpha('#a93a2c', 0.56);
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
  ctx.stroke();
  ctx.fillStyle = hexAlpha('#a93a2c', 0.75);
  ctx.beginPath();
  ctx.arc(p2.x, p2.y, 3.4, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawScreenAtmosphere(ctx) {
  const vg = ctx.createRadialGradient(500, 470, 320, 500, 470, 1060);
  vg.addColorStop(0, 'rgba(70,52,26,0)');
  vg.addColorStop(0.72, 'rgba(70,52,26,0.05)');
  vg.addColorStop(1, 'rgba(52,36,14,0.2)');
  ctx.save();
  ctx.fillStyle = vg;
  ctx.fillRect(-600, -100, 2700, 1250);
  ctx.restore();
}

let _songBg = null;
function getSongScreenBg() {
  if (_songBg) return _songBg;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 2620;
    canvas.height = 1160;
    const c = canvas.getContext('2d');
    if (!c) { _songBg = false; return false; }
    c.setTransform(1, 0, 0, 1, 520, 80);
    W.paintSongPaper(c, -520, -80, 2620, 1160);
    drawScreenAtmosphere(c);
    try { drawGrain(c, { x: -500, y: -80, width: 2600, height: 1160 }, { seed: 5277, size: 192, alpha: 0.1 }); } catch (err) { /* */ }
    _songBg = canvas;
    return canvas;
  } catch (err) {
    _songBg = false;
    return false;
  }
}

/** 只贴入视野内的一段缓存（源矩形裁剪），避免每帧缩放整张 3000+px 大图。 */
function drawExtRegion(ctx, canvas, ext, shiftX, xL, xR, yT, yB) {
  const x0 = Math.max(ext.x0, xL);
  const x1 = Math.min(ext.x1, xR);
  const y0 = Math.max(ext.y0, yT);
  const y1 = Math.min(ext.y1, yB);
  if (x1 - x0 < 2 || y1 - y0 < 2) return false;
  const s = ext.scale;
  const sx = Math.max(0, Math.floor((x0 - ext.x0) * s) - 1);
  const sy = Math.max(0, Math.floor((y0 - ext.y0) * s) - 1);
  const sw = Math.min(canvas.width - sx, Math.ceil((x1 - x0) * s) + 2);
  const sh = Math.min(canvas.height - sy, Math.ceil((y1 - y0) * s) + 2);
  if (sw <= 0 || sh <= 0) return false;
  const dx0 = ext.x0 + sx / s + shiftX;
  const dy0 = ext.y0 + sy / s;
  ctx.drawImage(canvas, sx, sy, sw, sh, dx0, dy0, sw / s, sh / s);
  return true;
}

function drawWorldLayer(ctx, caches, local, zoom, shift, dx, heroWorldX) {
  const farShift = 0.42 * dx + W.extraScroll(local);
  // 当前缩放下的可见「未缩放屏幕坐标」范围
  const sL = 500 + (-388.89 - 500) / zoom;
  const sR = 500 + (1388.89 - 500) / zoom;
  const sT = 842 + (0 - 842) / zoom;
  const sB = 842 + (1000 - 842) / zoom;
  if (caches.ok) {
    drawExtRegion(ctx, caches.far, W.FAR_EXT, farShift, sL - farShift - 8, sR - farShift + 8, sT - 8, sB + 8);
  } else {
    ctx.save();
    ctx.translate(farShift, 0);
    W.paintFarLayer(ctx);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(shift, 0);
  if (caches.ok) {
    const nearA = smoothstep(0.8, 0.93, zoom);
    const wL = sL - shift;
    const wR = sR - shift;
    if (nearA >= 0.999) {
      // 近景：只画 1:1 近景缓存的可见区段（不重复绘制全景缓存）
      drawExtRegion(ctx, caches.near, W.NEAR_EXT, 0, wL - 8, wR + 8, sT - 8, sB + 8);
    } else if (nearA <= 0.001) {
      drawExtRegion(ctx, caches.pano, W.PANO_EXT, 0, wL - 8, wR + 8, sT - 8, sB + 8);
    } else {
      drawExtRegion(ctx, caches.pano, W.PANO_EXT, 0, wL - 8, wR + 8, sT - 8, sB + 8);
      ctx.save();
      ctx.globalAlpha = nearA;
      drawExtRegion(ctx, caches.near, W.NEAR_EXT, 0, wL - 8, wR + 8, sT - 8, sB + 8);
      ctx.restore();
    }
  } else {
    W.paintMainWorld(ctx);
  }
  W.paintSongFlow(ctx, local);
  W.paintSongBirds(ctx, local);
  W.paintSongMist(ctx, local, zoom, heroWorldX);
  ctx.restore();
}

export function renderAt(ctx, env) {
  if (!ctx || !env) return;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const dx = Number.isFinite(env.dx) ? env.dx : W.SONG_SPEED * (3 - local);
  const zoom = W.zoomAt(local);
  const extra = W.extraScroll(local);
  const shift = dx + extra;
  const heroWorldX = 500 - shift;
  const caches = W.getSongCaches();
  const pose = env.screenPose || env.pose;

  ctx.save();
  // 1. 先撤销舞台 dx 进入屏幕逻辑坐标（宣纸底与题签都在此屏幕层）
  ctx.translate(-dx, 0);
  const songBg = getSongScreenBg();
  if (songBg) ctx.drawImage(songBg, -520, -80, 2620, 1160);
  else {
    W.paintSongPaper(ctx, -520, -80, 2620, 1160);
    drawScreenAtmosphere(ctx);
    try { drawGrain(ctx, { x: -500, y: -80, width: 2600, height: 1160 }, { seed: 5277, size: 192, alpha: 0.1 }); } catch (err) { /* */ }
  }
  // 2. 围绕 (500,842) 缩放进入世界层
  ctx.save();
  ctx.translate(500, 842);
  ctx.scale(zoom, zoom);
  ctx.translate(-500, -842);
  drawWorldLayer(ctx, caches, local, zoom, shift, dx, heroWorldX);

  // 3. 主角：两轮分别采样世界山径高度，绕两轮中点刚性抬升 / 俯仰
  let heroLiftPx = 0;
  let heroTheta = 0;
  if (pose && pose.bike && pose.pelican) {
    const rearW = pose.bike.rearWheel.contact.x - shift;
    const frontW = pose.bike.frontWheel.contact.x - shift;
    const yr = W.songRoadY(rearW);
    const yf = W.songRoadY(frontW);
    const dy = (yr + yf) / 2 - W.ROAD_FLAT;
    const theta = Math.atan2(yf - yr, 350);
    const effort = theta < -0.02 ? clamp(-theta * 4.6, 0.1, 1) : 0.16;
    heroLiftPx = W.ROAD_FLAT - (yr + yf) / 2;
    heroTheta = theta;
    ctx.save();
    ctx.translate(500, 842 + dy);
    ctx.rotate(theta);
    ctx.scale(1 / Math.max(0.5, Math.cos(theta)), 1);
    ctx.translate(-500, -842);
    drawSongHero(ctx, pose, { local, effort, zoom });
    ctx.restore();
  }
  ctx.restore(); // zoom

  // 4. 屏幕层：题签与题注（纸底、颗粒与暗角已烘焙进屏幕背景缓存）
  if (!songBg) {
    drawScreenAtmosphere(ctx);
    try { drawGrain(ctx, { x: -500, y: -80, width: 2600, height: 1160 }, { seed: 5277, size: 192, alpha: 0.1 }); } catch (err) { /* */ }
  }
  drawSongTitle(ctx, local);
  drawSongCaption(ctx, local, zoom, heroLiftPx, heroTheta);
  ctx.restore(); // outer save
}

export const __test = { drawWorldLayer, drawSongTitle, drawSongCaption, drawScreenAtmosphere, W };
export default { meta, renderAt };
