/**
 * 版块 20 · 竖屏短视频：虚构短视频 App 界面、红心/弹幕、黑边上的大标题卡与说明装饰。
 *
 * 所有界面元素与图标均为原创矢量；App 名「羽拍」为虚构。屏幕固定层（钉屏），
 * 在舞台已 translate(-dx,0) 的屏幕逻辑坐标中绘制；手机内容裁剪由调用方负责。
 */

import {
  clamp, lerp, smoothstep, TAU, seededRandom, hashSeed, traceRoundedRect, mixColor,
  FONT_ZH_SANS, FONT_ZH_SERIF, FONT_EN_SANS, FONT_EN_SERIF, FONT_MONO,
} from '../kit/index.js';
import { PHONE } from './shortvideo-world.js';

const PL = PHONE.x;
const PR = PHONE.x + PHONE.w;
const PC = PHONE.x + PHONE.w / 2;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  traceRoundedRect(ctx, x, y, w, h, r);
}

function textShadow(ctx, text, x, y, fill, font, align = 'left', baseline = 'alphabetic', shadow = 'rgba(8,16,36,0.55)', dx = 0, dy = 1.6) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillStyle = shadow;
  ctx.fillText(text, x + dx, y + dy);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 黑边背景 + 大标题卡 + 右侧说明                                        */
/* ------------------------------------------------------------------ */

export function drawSideBackdrop(ctx) {
  ctx.save();
  ctx.fillStyle = '#070912';
  ctx.fillRect(-420, -20, 1860, 1040);
  // 顶部极淡的靛蓝渐变带（不透明色带，便宜）
  const top = ctx.createLinearGradient(0, 0, 0, 320);
  top.addColorStop(0, 'rgba(26,38,70,0.6)');
  top.addColorStop(1, 'rgba(26,38,70,0)');
  ctx.fillStyle = top;
  ctx.fillRect(-420, 0, 1860, 320);
  // 手机两侧的环境光晕（逐条纯色 alpha）
  for (let i = 0; i < 7; i += 1) {
    const w = 11;
    const a = 0.105 * (1 - i / 7);
    ctx.fillStyle = 'rgba(83,204,255,' + a.toFixed(3) + ')';
    ctx.fillRect(PL - (i + 1) * w, 40, w + 0.5, 920);
    ctx.fillStyle = 'rgba(255,108,145,' + a.toFixed(3) + ')';
    ctx.fillRect(PR + i * w, 40, w + 0.5, 920);
  }
  // 左黑边淡淡的取景环（抽象装饰，非标题；被滑窗裁切也保持自然）
  ctx.save();
  ctx.strokeStyle = 'rgba(110,212,255,0.085)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-120, 560, 252, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,124,164,0.075)';
  ctx.beginPath();
  ctx.arc(-120, 560, 208, Math.PI * 0.82, Math.PI * 1.66);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(140,220,255,0.13)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 72; i += 1) {
    const a = (i / 72) * TAU;
    const r0 = 264;
    const r1 = i % 6 === 0 ? 276 : 269;
    ctx.moveTo(-120 + Math.cos(a) * r0, 560 + Math.sin(a) * r0);
    ctx.lineTo(-120 + Math.cos(a) * r1, 560 + Math.sin(a) * r1);
  }
  ctx.stroke();
  // 左下淡点阵
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      ctx.fillStyle = 'rgba(120,200,250,0.1)';
      ctx.beginPath();
      ctx.arc(-330 + c * 18, 760 + r * 18, 1.5, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
  // 左右边上的角标与细线
  ctx.strokeStyle = 'rgba(140,220,255,0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-366, 34); ctx.lineTo(-334, 34); ctx.lineTo(-334, 66);
  ctx.moveTo(1366, 34); ctx.lineTo(1338, 34); ctx.lineTo(1338, 66);
  ctx.moveTo(-366, 966); ctx.lineTo(-334, 966); ctx.lineTo(-334, 934);
  ctx.moveTo(1366, 966); ctx.lineTo(1338, 966); ctx.lineTo(1338, 934);
  ctx.stroke();
  ctx.restore();
}

export function drawSideTitles(ctx, state) {
  const local = state.local;
  // 左黑边大标题卡只在整块被滑窗完整揭示后（splitX ≤ -354 → local≥2.885）淡入，永不被裁切
  const aIn = smoothstep(2.885, 3.0, local);
  const alpha = clamp(aIn, 0, 1);
  ctx.save();
  if (alpha > 0.004) {
    ctx.globalAlpha = alpha;
    // ---------- 左：主标题卡 ----------
    const bx = -334;
    // 顶部小标
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.font = '700 12.5px ' + FONT_MONO;
    ctx.letterSpacing = '3px';
    ctx.fillStyle = '#64e3ff';
    ctx.fillText('CH.20  ·  SHORT-FORM  ·  2020s', bx, 152);
    ctx.restore();
    // 左侧渐变竖条
    const barG = ctx.createLinearGradient(0, 170, 0, 410);
    barG.addColorStop(0, '#59e7ff');
    barG.addColorStop(0.55, '#8fb3ff');
    barG.addColorStop(1, '#ff6f9d');
    ctx.fillStyle = barG;
    rr(ctx, bx - 20, 170, 6, 244, 3);
    ctx.fill();

    // 中文大标题
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.font = '900 74px ' + FONT_ZH_SANS;
    ctx.letterSpacing = '2px';
    ctx.fillStyle = 'rgba(255,90,125,0.5)';
    ctx.fillText('竖屏短视频', bx + 3.5, 254 + 3.5);
    ctx.fillStyle = 'rgba(75,220,255,0.5)';
    ctx.fillText('竖屏短视频', bx - 2.5, 254 + 0.5);
    const tg = ctx.createLinearGradient(0, 188, 0, 262);
    tg.addColorStop(0, '#ffffff');
    tg.addColorStop(0.55, '#e7f6ff');
    tg.addColorStop(1, '#b3d7ff');
    ctx.fillStyle = tg;
    ctx.fillText('竖屏短视频', bx + 0.5, 254);
    ctx.restore();

    // 英文标题
    ctx.save();
    ctx.font = '700 26px ' + FONT_EN_SANS;
    ctx.letterSpacing = '1.5px';
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.fillText('Short-Form Vertical Video', bx + 2, 303);
    ctx.restore();

    // 年代胶囊 + 画幅比
    ctx.save();
    rr(ctx, bx + 2, 323, 94, 34, 17);
    ctx.fillStyle = '#ff5a6e';
    ctx.fill();
    ctx.font = '700 19px ' + FONT_MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fffdf6';
    ctx.fillText('2020s', bx + 49, 340.8);
    ctx.restore();
    ctx.save();
    ctx.font = '700 14px ' + FONT_MONO;
    ctx.letterSpacing = '1.4px';
    ctx.fillStyle = 'rgba(150,225,255,0.92)';
    ctx.fillText('9 : 16  ·  60 FPS  ·  AUTO TRACK', bx + 112, 345);
    ctx.restore();

    // 分隔线
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(bx, 383);
    ctx.lineTo(bx + 436, 383);
    ctx.stroke();

    // 标语
    ctx.save();
    ctx.font = '600 20px ' + FONT_ZH_SANS;
    ctx.fillStyle = 'rgba(228,240,255,0.84)';
    ctx.fillText('全屏，即世界。', bx + 1, 422);
    ctx.font = 'italic 500 14px ' + FONT_EN_SERIF;
    ctx.fillStyle = 'rgba(164,196,232,0.62)';
    ctx.fillText('A whole world, held upright.', bx + 1, 447);
    ctx.restore();

    // 左下的“时间刻度”：一条竖线 + 6 道德国? no，六个圆点对应六秒
    ctx.save();
    for (let i = 0; i < 6; i += 1) {
      const y = 690 + i * 22;
      ctx.fillStyle = i === 3 ? '#ff7b9d' : 'rgba(140,210,255,0.38)';
      ctx.beginPath();
      ctx.arc(bx + 6, y, i === 3 ? 4 : 2.4, 0, TAU);
      ctx.fill();
      ctx.font = '600 11px ' + FONT_MONO;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = i === 3 ? 'rgba(255,170,190,0.9)' : 'rgba(140,195,235,0.5)';
      ctx.fillText('00:0' + i, bx + 20, y);
    }
    ctx.restore();
  }

  // ---------- 右：版本说明 / 信息板（始终可见） ----------
  ctx.save();
  const rx = 1352;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 13px ' + FONT_MONO;
  ctx.letterSpacing = '2.6px';
  ctx.fillStyle = '#ff8fb0';
  ctx.fillText('EP.20  /  VERTICAL EDITION', rx, 150);
  ctx.restore();

  // 大号描边 9:16
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 134px ' + FONT_EN_SANS;
  ctx.letterSpacing = '2px';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.17)';
  ctx.lineWidth = 2.2;
  ctx.strokeText('9:16', 1090, 268);
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  ctx.fillText('9:16', 1090, 268);
  ctx.font = '700 13px ' + FONT_MONO;
  ctx.letterSpacing = '3px';
  ctx.fillStyle = 'rgba(180,220,252,0.72)';
  ctx.fillText('V E R T I C A L   F R A M E', 1090, 352);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(820, 392, 532, 1.4);
  ctx.restore();

  // 信息列表（虚构 App「羽拍」）
  const rows = [
    ['9 : 16', '竖屏画幅', '枕着通勤的六秒钟'],
    ['60 FPS', '自动跟拍', '镜头替观众举着手机'],
    ['＠鹈鹕本鹈', '虚构博主', '本片中唯一真实的鹈鹕'],
    ['12.8w+', '互动数据', '每一颗红心都来自虚构网友'],
  ];
  ctx.save();
  for (let i = 0; i < rows.length; i += 1) {
    const y = 458 + i * 68;
    ctx.fillStyle = i % 2 === 0 ? '#5fe4ff' : '#ff7d9f';
    rr(ctx, 820, y - 21, 4, 44, 2);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '700 17px ' + FONT_MONO;
    ctx.fillStyle = 'rgba(236,247,255,0.95)';
    ctx.fillText(rows[i][0], 838, y - 2);
    ctx.font = '700 12.5px ' + FONT_ZH_SANS;
    ctx.fillStyle = 'rgba(140,215,250,0.8)';
    ctx.fillText(rows[i][1], 838, y + 17);
    ctx.textAlign = 'right';
    ctx.font = '500 14px ' + FONT_ZH_SANS;
    ctx.fillStyle = 'rgba(196,214,236,0.62)';
    ctx.fillText(rows[i][2], 1352, y + 4);
  }
  ctx.restore();

  // 虚构 App 铭牌
  ctx.save();
  rr(ctx, 820, 752, 532, 76, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(130,215,250,0.25)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // 迷你 App 图标
  rr(ctx, 838, 768, 40, 40, 10);
  const ig = ctx.createLinearGradient(838, 768, 878, 808);
  ig.addColorStop(0, '#ff6d8f');
  ig.addColorStop(1, '#ffc46b');
  ctx.fillStyle = ig;
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '900 21px ' + FONT_ZH_SANS;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('羽', 858, 789);
  ctx.textAlign = 'left';
  ctx.font = '800 19px ' + FONT_ZH_SANS;
  ctx.fillStyle = 'rgba(240,248,255,0.94)';
  ctx.fillText('羽拍', 892, 786);
  ctx.font = '600 10px ' + FONT_MONO;
  ctx.letterSpacing = '1.5px';
  ctx.fillStyle = 'rgba(140,215,250,0.72)';
  ctx.fillText('Y U P A I  ·  F I C T I O N A L  A P P', 892, 802);
  ctx.textAlign = 'right';
  ctx.font = '500 12px ' + FONT_ZH_SANS;
  ctx.fillStyle = 'rgba(190,208,232,0.62)';
  ctx.fillText('虚构界面 · 无真实平台标识', 1338, 792);
  ctx.restore();

  // 免责声明
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = '500 13.5px ' + FONT_ZH_SANS;
  ctx.fillStyle = 'rgba(170,190,215,0.62)';
  ctx.fillText('＊本短视频、App 界面与全部互动数据均为虚构演出，仅用于《鹈鹕测试》。', 820, 892);
  ctx.font = '500 12px ' + FONT_EN_SERIF;
  ctx.fillStyle = 'rgba(140,165,196,0.5)';
  ctx.fillText('All interface elements are original fiction; no real platform affiliation.', 820, 914);
  ctx.restore();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 手机内：柔光滤镜 + 上下暗角                                            */
/* ------------------------------------------------------------------ */

export function drawPhoneSoftLight(ctx, state) {
  ctx.save();
  // 暖色柔光（左上），用几层纯色圆近似
  const bloom = [[270, 0.05, 240], [190, 0.06, 170], [120, 0.07, 110]];
  for (const [r, a, rr2] of bloom) {
    ctx.fillStyle = 'rgba(255,246,222,' + a + ')';
    ctx.beginPath();
    ctx.arc(320, 120, r, 0, TAU);
    ctx.fill();
  }
  // 顶部暗角（小面积线性渐变，平滑不显色带，供状态栏与账号标题可读）
  const topG = ctx.createLinearGradient(0, 0, 0, 190);
  topG.addColorStop(0, 'rgba(11,27,55,0.44)');
  topG.addColorStop(0.5, 'rgba(11,27,55,0.17)');
  topG.addColorStop(1, 'rgba(11,27,55,0)');
  ctx.fillStyle = topG;
  ctx.fillRect(PL - 20, 0, PHONE.w + 40, 192);
  // 底部渐暗（字幕可读）
  const botG = ctx.createLinearGradient(0, 762, 0, 1000);
  botG.addColorStop(0, 'rgba(8,17,36,0)');
  botG.addColorStop(0.42, 'rgba(8,17,36,0.36)');
  botG.addColorStop(0.75, 'rgba(8,17,36,0.64)');
  botG.addColorStop(1, 'rgba(8,17,36,0.8)');
  ctx.fillStyle = botG;
  ctx.fillRect(PL - 20, 762, PHONE.w + 40, 242);
  // 下缘一点点品红「柔光滤镜」色溢
  ctx.fillStyle = 'rgba(255,128,150,0.06)';
  ctx.fillRect(PL - 20, 690, PHONE.w + 40, 110);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 几何图标                                                             */
/* ------------------------------------------------------------------ */

function heartPath(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + 0.92 * s);
  ctx.bezierCurveTo(x - 1.35 * s, y + 0.08 * s, x - 1.16 * s, y - 0.98 * s, x - 0.44 * s, y - 0.98 * s);
  ctx.bezierCurveTo(x - 0.12 * s, y - 0.98 * s, x - 0.02 * s, y - 0.7 * s, x, y - 0.48 * s);
  ctx.bezierCurveTo(x + 0.02 * s, y - 0.7 * s, x + 0.12 * s, y - 0.98 * s, x + 0.44 * s, y - 0.98 * s);
  ctx.bezierCurveTo(x + 1.16 * s, y - 0.98 * s, x + 1.35 * s, y + 0.08 * s, x, y + 0.92 * s);
  ctx.closePath();
}

function drawHeart(ctx, x, y, s, fill, alpha = 1, stroke = null, lw = 2) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  heartPath(ctx, x, y, s);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 手机内 UI                                                            */
/* ------------------------------------------------------------------ */

function drawStatusBar(ctx) {
  ctx.save();
  textShadow(ctx, '15:42', PL + 23, 33, '#ffffff', '700 15px ' + FONT_EN_SANS, 'left', 'alphabetic');
  // 信号条
  for (let i = 0; i < 4; i += 1) {
    ctx.fillStyle = i < 3 ? '#ffffff' : 'rgba(255,255,255,0.45)';
    rr(ctx, PR - 81 + i * 5.4, 32 - (4 + i * 2.4), 3.6, 4 + i * 2.4, 1);
    ctx.fill();
  }
  // Wi-Fi
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(PR - 40, 33, 3.8 + i * 4.2, Math.PI * 1.25, Math.PI * 1.75);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(PR - 40, 32, 1.8, 0, TAU);
  ctx.fill();
  // 电池
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.6;
  rr(ctx, PR - 30, 22, 22, 11, 3);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  rr(ctx, PR - 28, 24, 14, 7, 1.6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  rr(ctx, PR - 7, 25.6, 2.2, 4, 1);
  ctx.fill();
  ctx.restore();
}

function drawAccountHeader(ctx) {
  ctx.save();
  // 头像（虚构账号）
  const ax = 372;
  const ay = 72;
  const ag = ctx.createLinearGradient(ax - 17, ay - 17, ax + 17, ay + 17);
  ag.addColorStop(0, '#ff6d8f');
  ag.addColorStop(1, '#ffb35c');
  ctx.beginPath();
  ctx.arc(ax, ay, 18.5, 0, TAU);
  ctx.fillStyle = 'rgba(10,22,46,0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ax, ay - 1, 17.5, 0, TAU);
  ctx.fillStyle = ag;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fffdf6';
  ctx.font = '800 19px ' + FONT_ZH_SERIF;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('羽', ax, ay - 0.4);

  // 账号名（同时是竖屏版块的 App 顶部标题）
  const nameX = 397;
  ctx.textAlign = 'left';
  ctx.font = '800 25px ' + FONT_ZH_SANS;
  const name = '竖屏短视频';
  ctx.fillStyle = 'rgba(8,18,40,0.5)';
  ctx.fillText(name, nameX, 75.4);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(name, nameX, 73.8);
  const nameW = ctx.measureText(name).width;
  // 蓝 V
  const vx = nameX + nameW + 15;
  ctx.beginPath();
  ctx.arc(vx, 66.6, 8.4, 0, TAU);
  ctx.fillStyle = '#2db9ff';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(vx - 3.6, 66.8);
  ctx.lineTo(vx - 1, 69.4);
  ctx.lineTo(vx + 3.8, 63.8);
  ctx.stroke();

  // 副标题：英文名 + 年代
  textShadow(ctx, 'Short-Form Vertical Video  ·  2020s', nameX, 97, 'rgba(238,249,255,0.95)', '600 12.5px ' + FONT_EN_SANS, 'left', 'alphabetic');
  // 搜索图标
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(748, 67, 7, 0, TAU);
  ctx.moveTo(753.2, 72.4);
  ctx.lineTo(760, 79.2);
  ctx.stroke();
  // 右上小「关注」按钮（装饰，在安全区右侧）
  rr(ctx, 686, 53, 46, 22, 11);
  ctx.fillStyle = 'rgba(255,90,110,0.92)';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 11.5px ' + FONT_ZH_SANS;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('关注', 709, 64.6);
  ctx.restore();
}

function drawRail(ctx, state) {
  const rx = 754;
  const local = state.local;
  ctx.save();
  // ---- 点赞红心
  const pulse = 1 + 0.09 * Math.pow(Math.max(0, Math.sin(local * Math.PI * 4)), 8);
  // 阴影
  ctx.save();
  ctx.translate(rx, 588);
  ctx.scale(pulse, pulse);
  heartPath(ctx, 0, 1, 22);
  ctx.fillStyle = 'rgba(10,20,44,0.32)';
  ctx.fill();
  heartPath(ctx, 0, -0.6, 22);
  const hg = ctx.createLinearGradient(0, -20, 0, 20);
  hg.addColorStop(0, '#ff7189');
  hg.addColorStop(0.55, '#ff3d6e');
  hg.addColorStop(1, '#f22e5f');
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.96)';
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // 高光
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-7, -2, 7, Math.PI * 1.05, Math.PI * 1.6);
  ctx.stroke();
  ctx.restore();
  textShadow(ctx, '12.8万', rx, 628, '#ffffff', '700 14px ' + FONT_ZH_SANS, 'center');

  // ---- 评论气泡
  ctx.save();
  ctx.translate(rx, 668);
  rr(ctx, -16, -14, 32, 25, 9);
  ctx.fillStyle = 'rgba(10,20,44,0.35)';
  ctx.fill();
  rr(ctx, -16, -16, 32, 25, 9);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#183054';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-9, 8.2);
  ctx.lineTo(-12, 15.4);
  ctx.lineTo(-2, 9.2);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#183054';
  ctx.beginPath();
  ctx.moveTo(-9, 8.6);
  ctx.lineTo(-12, 15.4);
  ctx.lineTo(-2, 9.4);
  ctx.stroke();
  ctx.fillStyle = '#183054';
  for (const dx of [-7.5, 0, 7.5]) {
    ctx.beginPath();
    ctx.arc(dx, -3.6, 2.4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  textShadow(ctx, '3,461', rx, 706, '#ffffff', '700 14px ' + FONT_ZH_SANS, 'center');

  // ---- 分享箭头
  ctx.save();
  ctx.translate(rx, 748);
  ctx.save();
  ctx.translate(0, 2.2);
  ctx.beginPath();
  ctx.moveTo(-15, 3);
  ctx.quadraticCurveTo(-4, -12, 12, -11);
  ctx.strokeStyle = 'rgba(10,20,44,0.32)';
  ctx.lineWidth = 8.4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.fillStyle = 'rgba(10,20,44,0.32)';
  ctx.beginPath();
  ctx.moveTo(2, -21); ctx.lineTo(20, -11); ctx.lineTo(4, 3); ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-15, 1);
  ctx.quadraticCurveTo(-5, -14, 11, -13);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(2, -23); ctx.lineTo(20, -13); ctx.lineTo(4, 1); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#183054';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();
  textShadow(ctx, '2.1万', rx, 786, '#ffffff', '700 14px ' + FONT_ZH_SANS, 'center');

  // ---- 旋转唱片
  ctx.save();
  ctx.translate(rx, 838);
  ctx.beginPath();
  ctx.arc(0, 2.4, 22, 0, TAU);
  ctx.fillStyle = 'rgba(10,20,44,0.28)';
  ctx.fill();
  ctx.save();
  ctx.rotate(local * 1.4);
  const dg = ctx.createLinearGradient(-21, -21, 21, 21);
  dg.addColorStop(0, '#2be7d5');
  dg.addColorStop(0.5, '#5b8dff');
  dg.addColorStop(1, '#b16bff');
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, TAU);
  ctx.fillStyle = dg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0.3, 2.1);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 15, 3.5, 5.0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 6.4, 0, TAU);
  ctx.fillStyle = '#fffdf6';
  ctx.fill();
  ctx.fillStyle = '#ff5a6e';
  ctx.font = '700 10px ' + FONT_EN_SANS;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♪', 0, 0.5);
  ctx.restore();
  ctx.restore();
  ctx.restore();
}

function drawFloatingHearts(ctx, state) {
  const local = state.local;
  const boost = local > 2.5 && local < 4.1 ? 1 : 0;
  const palette = ['#ff4d7d', '#ff7fa4', '#ffd166', '#ff95b8'];
  ctx.save();
  for (let i = 0; i < 15; i += 1) {
    const speed = 0.2 + (i % 3) * 0.045 + boost * 0.025;
    const phase = (((local * speed + i * 0.173) % 1) + 1) % 1;
    const fadeIn = smoothstep(0, 0.1, phase);
    const fadeOut = 1 - smoothstep(0.72, 1, phase);
    const alpha = fadeIn * fadeOut * 0.9;
    if (alpha <= 0.01) continue;
    const x = 744 + Math.sin(phase * 6 + i * 1.7) * 22 - phase * 34 + (i % 3 - 1) * 9;
    const y = 594 - phase * 310;
    const s = (6.5 + (i % 4) * 2.4) * (0.65 + phase * 0.75);
    drawHeart(ctx, x, y, s, palette[i % palette.length], alpha);
    if (i % 4 === 1) {
      ctx.fillStyle = 'rgba(255,255,255,' + (alpha * 0.7).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(x - s * 0.4, y - s * 0.4, s * 0.16, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

const COMMENTS = [
  { text: '它甚至还会看红绿灯？', x: 242, off: 0.594, accent: '#ffd166' },
  { text: '教练：鹈鹕怎么在骑公路车', x: 250, off: 0.814, accent: '#8ff6ff' },
  { text: '已三连，求同款墨镜链接', x: 246, off: 0.044, accent: '#ffb3d9' },
  { text: '旁边的雕像：静观其变', x: 254, off: 0.264, accent: '#ffd166' },
  { text: '这踏频，职业队看了都沉默', x: 244, off: 0.394, accent: '#8ff6ff' },
];

function drawDanmu(ctx, state) {
  const local = state.local;
  const period = 5.4;
  ctx.save();
  for (let i = 0; i < COMMENTS.length; i += 1) {
    const c = COMMENTS[i];
    const u = (((local - 0.15) / period + c.off) % 1 + 1) % 1;
    const fade = smoothstep(0.0, 0.07, u) * (1 - smoothstep(0.82, 1, u));
    if (fade <= 0.01) continue;
    ctx.save();
    ctx.globalAlpha = fade * 0.9;
    ctx.font = '700 14.5px ' + FONT_ZH_SANS;
    const tw = ctx.measureText(c.text).width;
    const bw = tw + 40;
    const bh = 27;
    let bx = c.x + Math.sin(u * 5.2 + i * 1.3) * 6;
    if (bx + bw > 560) bx = 560 - bw;
    const by = 690 - u * 468;
    // 底部投影
    rr(ctx, bx, by + 2.4, bw, bh, 13.5);
    ctx.fillStyle = 'rgba(6,14,32,0.22)';
    ctx.fill();
    rr(ctx, bx, by, bw, bh, 13.5);
    ctx.fillStyle = 'rgba(15,28,55,0.6)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 强调色圆点
    ctx.beginPath();
    ctx.arc(bx + 14, by + bh / 2, 3.6, 0, TAU);
    ctx.fillStyle = c.accent;
    ctx.fill();
    // 文字（带一点描边以提高亮背景上的可读性）
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(8,16,36,0.5)';
    ctx.lineWidth = 2.4;
    ctx.strokeText(c.text, bx + 23, by + bh / 2 + 0.8);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(c.text, bx + 23, by + bh / 2 + 0.8);
    ctx.restore();
  }
  ctx.restore();
}

function drawCaption(ctx, state) {
  const x = PL + 23;
  ctx.save();
  // 用户名
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '800 17.5px ' + FONT_ZH_SANS;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(8,16,36,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeText('@鹈鹕本鹈', x, 884);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('@鹈鹕本鹈', x, 884);
  const hw = ctx.measureText('@鹈鹕本鹈').width;
  // 蓝V
  const vx = x + hw + 12;
  ctx.beginPath();
  ctx.arc(vx, 878, 6.6, 0, TAU);
  ctx.fillStyle = '#3fc9ff';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(vx - 2.8, 878.4);
  ctx.lineTo(vx - 0.8, 880.4);
  ctx.lineTo(vx + 3, 876.2);
  ctx.stroke();
  textShadow(ctx, '· 1小时前', vx + 13, 883, 'rgba(240,248,255,0.82)', '500 12.5px ' + FONT_ZH_SANS, 'left');

  // 文案
  textShadow(ctx, '城市通勤第 219 天。今天也在认真蹬车。', x, 908, '#ffffff', '500 16.5px ' + FONT_ZH_SANS, 'left');
  // 话题
  textShadow(ctx, '#鹈鹕测试  #人类迷惑行为  #城市骑行', x, 931, '#8ff3ff', '800 16px ' + FONT_ZH_SANS, 'left');

  // 音乐条
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = '600 12.5px ' + FONT_ZH_SANS;
  const music = '♫ 原声  ·  鹈鹕本鹈《风一样的通勤》';
  const mw = ctx.measureText(music).width;
  ctx.fillStyle = 'rgba(10,20,42,0.5)';
  rr(ctx, x - 8, 936, Math.min(mw + 22, 380), 21, 10.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.93)';
  ctx.textBaseline = 'middle';
  ctx.fillText(music, x, 947);
  ctx.restore();
  ctx.restore();
}

function drawProgress(ctx, state) {
  const p = clamp(state.local / 6, 0, 1);
  const x1 = PL + 23;
  const x2 = PR - 23;
  const y = 972;
  ctx.save();
  // 时间码
  const sec = Math.min(6, Math.max(0, Math.floor(clamp(state.local, 0, 6) + 1e-6)));
  textShadow(ctx, '00:0' + Math.min(6, Math.floor(clamp(state.local, 0, 6) + 1e-6)) + ' / 00:06', x2, 958, 'rgba(255,255,255,0.86)', '600 10.5px ' + FONT_MONO, 'right', 'alphabetic');
  // 轨道
  rr(ctx, x1, y, x2 - x1, 3.6, 1.8);
  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  ctx.fill();
  // 已播放
  const fw = (x2 - x1) * p;
  if (fw > 0.5) {
    rr(ctx, x1, y, fw, 3.6, 1.8);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  // 进度点
  const hx = x1 + fw;
  ctx.beginPath();
  ctx.arc(hx, y + 1.8, 4.6, 0, TAU);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx, y + 1.8, 3.2, 0, TAU);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // 左侧播放小三角
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.moveTo(x1, y + 13);
  ctx.lineTo(x1 + 7, y + 16.6);
  ctx.lineTo(x1, y + 20.2);
  ctx.closePath();
  ctx.fill();
  ctx.font = '600 10px ' + FONT_MONO;
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.textAlign = 'left';
  ctx.fillText('自动连播', x1 + 14, y + 19);
  ctx.restore();
}

export function drawPhoneUI(ctx, state) {
  ctx.save();
  drawStatusBar(ctx);
  drawAccountHeader(ctx);
  drawDanmu(ctx, state);
  drawRightRail(ctx, state);
  drawFloatingHearts(ctx, state);
  drawCaption(ctx, state);
  drawProgress(ctx, state);
  ctx.restore();
}

function drawRightRail(ctx, state) {
  drawRail(ctx, state);
}
