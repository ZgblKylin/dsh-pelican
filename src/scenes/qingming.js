/**
 * 版块 6 · 清明上河图 / Along the River During Qingming（约 1100）
 * 水墨淡彩界画：绢本、虹桥木拱、酒楼民居、舟船市井。
 * 背景与路人 1.0× 绑定舞台卷轴；主角两轮分别采样桥面高度，绕轮距中点刚性抬升 / 俯仰过虹桥。
 */

import { clamp, smoothstep, hexAlpha, drawGrain, TAU } from '../kit/index.js';
import { drawQingmingHero } from './qingming-hero.js';
import * as A from './qingming-art.js';

export const meta = { id: 'qingming', titleZh: '清明上河图', titleEn: 'Along the River During Qingming', era: '约1100' };

const FONT_ZH = '"Noto Serif SC","Source Han Serif SC","STZhongsong","STSong","SimSun",serif';
const FONT_EN = 'Georgia,"Times New Roman","Noto Serif","Songti SC",serif';
const QM_SPEED = 296.296667;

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
  const { fill = '#a83727', color = '#f8eed6', fontSize = size * 0.62 } = opts;
  ctx.save();
  const wob = size * 0.035;
  ctx.beginPath();
  ctx.moveTo(x + wob, y);
  ctx.lineTo(x + size - wob * 0.6, y + wob * 0.5);
  ctx.lineTo(x + size, y + size - wob);
  ctx.lineTo(x + size * 0.6, y + size);
  ctx.lineTo(x + wob * 0.5, y + size - wob * 0.3);
  ctx.lineTo(x, y + wob * 1.3);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,30,20,0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.strokeStyle = hexAlpha(color, 0.7);
  ctx.lineWidth = 1.0;
  ctx.strokeRect(x + size * 0.1, y + size * 0.1, size * 0.8, size * 0.8);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 ' + Math.round(fontSize) + 'px ' + FONT_ZH;
  ctx.fillText(text, x + size / 2, y + size / 2 + 1);
  ctx.restore();
}

/**
 * 屏幕固定层：手卷题签「清明上河图」。
 * 位于 x∈[356,644]：舞台在 local=0.5 / 5.5 的裁切边界分别是 351.9 / 647.4，安全期内完整可读。
 */
function drawQingmingTitle(ctx, local) {
  // 安全期 local∈[0.5,5.5]：舞台左侧裁切线到 0.486s 才越过题签左缘，右侧裁切线在 5.514s 越过右缘。
  const alpha = clamp(smoothstep(0.28, 0.488, local) * (1 - smoothstep(5.5, 5.57, local)), 0, 1);
  if (alpha <= 0.004) return;
  const cx = 500;
  const x = 356;
  const y = 12;
  const w = 288;
  const h = 124;
  ctx.save();
  ctx.globalAlpha = alpha;
  // 投影
  ctx.save();
  ctx.shadowColor = 'rgba(30,22,12,0.36)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  roundRect(ctx, x, y, w, h, 5);
  ctx.fillStyle = 'rgba(248,240,219,0.97)';
  ctx.fill();
  ctx.restore();
  // 题签纸底
  roundRect(ctx, x, y, w, h, 5);
  const bg = ctx.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, '#fcf6e5');
  bg.addColorStop(0.55, '#f4e9cc');
  bg.addColorStop(1, '#e9d6ae');
  ctx.fillStyle = bg;
  ctx.fill();
  // 界画式双线边框与角饰
  roundRect(ctx, x + 0.8, y + 0.8, w - 1.6, h - 1.6, 4.6);
  ctx.strokeStyle = 'rgba(74,50,28,0.85)';
  ctx.lineWidth = 1.7;
  ctx.stroke();
  roundRect(ctx, x + 5, y + 5, w - 10, h - 10, 3);
  ctx.strokeStyle = 'rgba(150,112,60,0.55)';
  ctx.lineWidth = 1.0;
  ctx.stroke();
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const px = cx + sx * (w / 2 - 12);
    const py = y + h / 2 + sy * (h / 2 - 12);
    ctx.strokeStyle = 'rgba(74,50,28,0.66)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px + sx * 8, py);
    ctx.lineTo(px + sx * 8, py - sy * 8);
    ctx.lineTo(px, py - sy * 8);
    ctx.lineTo(px, py - sy * 4.5);
    ctx.lineTo(px + sx * 4.5, py - sy * 4.5);
    ctx.stroke();
  }
  // 中文标题
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 40px ' + FONT_ZH;
  try { ctx.letterSpacing = '2px'; } catch (err) { /* */ }
  ctx.fillStyle = 'rgba(130,88,40,0.3)';
  ctx.fillText('清明上河图', cx + 1.4, y + 45 + 1.4);
  ctx.fillStyle = '#291c0f';
  ctx.fillText('清明上河图', cx, y + 45);
  try { ctx.letterSpacing = '0px'; } catch (err) { /* */ }
  // 朱印「汴」
  seal(ctx, x + w - 38, y + 16, 29, '汴', { fontSize: 19 });
  // 界画分隔线：双线夹小菱
  const ly = y + 60;
  const lg = ctx.createLinearGradient(cx - 100, 0, cx + 100, 0);
  lg.addColorStop(0, 'rgba(138,96,50,0)');
  lg.addColorStop(0.18, 'rgba(138,96,50,0.7)');
  lg.addColorStop(0.82, 'rgba(138,96,50,0.7)');
  lg.addColorStop(1, 'rgba(138,96,50,0)');
  ctx.strokeStyle = lg;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 100, ly);
  ctx.lineTo(cx - 10, ly);
  ctx.moveTo(cx + 10, ly);
  ctx.lineTo(cx + 100, ly);
  ctx.stroke();
  ctx.fillStyle = '#a83727';
  ctx.beginPath();
  ctx.moveTo(cx, ly - 4);
  ctx.lineTo(cx + 4, ly);
  ctx.lineTo(cx, ly + 4);
  ctx.lineTo(cx - 4, ly);
  ctx.closePath();
  ctx.fill();
  // 英文名
  ctx.font = '600 15.5px ' + FONT_EN;
  try { ctx.letterSpacing = '0.3px'; } catch (err) { /* */ }
  ctx.fillStyle = '#3e2d1b';
  ctx.fillText('Along the River During Qingming', cx, y + 82);
  try { ctx.letterSpacing = '0px'; } catch (err) { /* */ }
  // 年代
  ctx.font = '700 15.5px ' + FONT_ZH;
  try { ctx.letterSpacing = '0.8px'; } catch (err) { /* */ }
  ctx.fillStyle = '#9b3224';
  ctx.fillText('约1100 · 北宋 · 绢本设色', cx, y + 105);
  try { ctx.letterSpacing = '0px'; } catch (err) { /* */ }
  ctx.restore();
}

function drawScreenAtmosphere(ctx) {
  const vg = ctx.createRadialGradient(500, 470, 330, 500, 470, 1080);
  vg.addColorStop(0, 'rgba(80,54,20,0)');
  vg.addColorStop(0.7, 'rgba(80,54,20,0.06)');
  vg.addColorStop(1, 'rgba(58,36,10,0.24)');
  ctx.save();
  ctx.fillStyle = vg;
  ctx.fillRect(-600, -100, 2700, 1250);
  ctx.restore();
}

/** 主角过虹桥：双轮分别采样桥面世界高度，绕两轮轮距中点刚性抬升 + 俯仰。 */
function drawHeroOnBridge(ctx, pose, local) {
  const rearW = pose.bike.rearWheel.contact.x;
  const frontW = pose.bike.frontWheel.contact.x;
  const yr = A.qmRoadY(rearW);
  const yf = A.qmRoadY(frontW);
  const theta = Math.atan2(yf - yr, frontW - rearW);
  const effort = theta < -0.02 ? clamp(-theta * 4.0, 0.1, 1) : 0.16;
  ctx.save();
  ctx.translate(rearW, yr);
  ctx.rotate(theta);
  ctx.scale(1 / Math.max(0.4, Math.cos(theta)), 1);
  ctx.translate(-rearW, -A.QM_ROAD);
  drawQingmingHero(ctx, pose, { local, effort, zoom: 1 });
  ctx.restore();
}

export function renderAt(ctx, env) {
  if (!ctx || !env) return;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const dx = Number.isFinite(env.dx) ? env.dx : QM_SPEED * (3 - local);
  const heroWorldX = 500 - dx;
  const cache = A.getQingmingCache();

  ctx.save();
  // 1. 1.0× 世界层：整幅界画画稿直接按世界坐标贴入（舞台已 translate(dx)）
  if (cache.ok) {
    ctx.drawImage(cache.canvas, A.QM_EXT.x0, A.QM_EXT.y0, A.QM_EXT.x1 - A.QM_EXT.x0, A.QM_EXT.y1 - A.QM_EXT.y0);
  } else {
    A.paintQingmingWorld(ctx);
  }
  // 2. 动态：汴水、舟船与船工
  A.drawQingmingWater(ctx, local);
  // 3. 动态：桥上围观路人（回头、指点、惊呼）
  A.drawBridgeSpectators(ctx, local, heroWorldX);
  // 4. 主角：env.pose 已是平移后的世界坐标，直接绘制即居中屏幕 (500,842)；再过桥面抬升/俯仰
  if (env.pose && env.pose.bike && env.pose.pelican) drawHeroOnBridge(ctx, env.pose, local);
  // 4b. 惊呼气泡补画在主角之上（避免被居中主体遮挡）
  A.drawBridgeSpectators(ctx, local, heroWorldX, 'bubbles');
  // 5. 近侧栏杆（主角之前景纵深）
  if (local > -0.5 && local < 9.5) A.drawQingmingNearRail(ctx);
  // 6. 屏幕固定层：颗粒、暗角、题签
  ctx.save();
  ctx.translate(-dx, 0);
  drawScreenAtmosphere(ctx);
  try {
    drawGrain(ctx, { x: -500, y: -80, width: 2600, height: 1160 }, { seed: 6117, size: 192, alpha: 0.1 });
  } catch (err) { /* 无画布环境忽略 */ }
  drawQingmingTitle(ctx, local);
  ctx.restore();
  ctx.restore();
}

export default { meta, renderAt };
