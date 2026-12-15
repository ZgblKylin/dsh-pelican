/**
 * 莫卧儿细密画人物库：平视回廊宾客（三维四分之三侧身）、高台俯视者（自上前下方俯视）、
 * 侧视近侍（纯侧面剪影）。三种视角的造型/身体朝向/服饰各自独立设计。
 * 所有人物按"脚底/头顶锚点 + 高度"参数绘制，稳定可缩放。
 */

import { TAU, clamp } from '../kit/index.js';
import { MG, dot, fillShape, strokeLine, strokePath, leaf, rosette, lotusBud, eye } from './mughal-style.js';

function path(c, fn, fill, stroke, lw = 1.8) {
  c.beginPath();
  fn(c);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
}

function sleeve(c, pts, w, fill, ink = 'rgba(43,33,24,0.9)') {
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i].x, pts[i].y);
  c.strokeStyle = ink; c.lineWidth = w + 3; c.stroke();
  c.beginPath(); c.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i].x, pts[i].y);
  c.strokeStyle = fill; c.lineWidth = w; c.stroke();
}

// ============================================================================
// 平视回廊宾客：站立，三维四分之三侧身面向右（主角方向）
// ============================================================================

/** 贵族男子（朝右四分之三侧身，手持莲花或拄杖或拱手）。h 为总高（150 基准）。 */
export function drawCourtier(c, x, footY, h, o) {
  const s = h / 150;
  c.save();
  c.translate(x, footY); c.scale(s, s);
  const ink = 'rgba(43,33,24,0.92)';
  const robe = o.robe; const robeSh = o.robeShade || MG.emerald;
  // 鞋
  for (const dx of [-10, 6]) {
    path(c, (cc) => { cc.moveTo(dx, -1); cc.lineTo(dx + 15, -1); cc.quadraticCurveTo(dx + 19, -4, dx + 14, -7); cc.lineTo(dx + 2, -8); cc.lineTo(dx - 2, -4); cc.closePath(); }, '#6b4327', ink, 1.2);
  }
  // 长袍（jama）主体
  path(c, (cc) => {
    cc.moveTo(-13, -116);
    cc.quadraticCurveTo(-20, -98, -15, -80);
    cc.quadraticCurveTo(-21, -46, -25, -15);
    cc.quadraticCurveTo(-4, -10, 25, -14);
    cc.quadraticCurveTo(19, -48, 15, -82);
    cc.quadraticCurveTo(20, -100, 13, -116);
    cc.quadraticCurveTo(0, -123, -13, -116);
    cc.closePath();
  }, robe, ink, 1.9);
  // 侧影
  c.save(); c.beginPath();
  c.moveTo(6, -116); c.quadraticCurveTo(20, -100, 15, -82); c.quadraticCurveTo(19, -48, 25, -14); c.lineTo(12, -12); c.quadraticCurveTo(12, -50, 7, -80); c.closePath();
  c.fillStyle = 'rgba(20,30,30,0.24)'; c.fill(); c.restore();
  // 斜襟金边 + 金扣
  c.beginPath(); c.moveTo(-11, -115); c.quadraticCurveTo(-2, -102, 13, -84);
  c.strokeStyle = MG.goldLight; c.lineWidth = 2.6; c.stroke();
  c.strokeStyle = MG.goldDark; c.lineWidth = 0.9; c.stroke();
  for (let i = 0; i < 6; i += 1) { const t = i / 5; dot(c, -8 + t * 19, -110 + t * 23, 1.7, MG.goldBright, MG.goldDark, 0.6); }
  // 下摆金绣花边 + 小花
  c.beginPath(); c.moveTo(-23, -20); c.quadraticCurveTo(0, -16, 23, -19);
  c.strokeStyle = MG.gold; c.lineWidth = 2.4; c.stroke();
  for (let i = 0; i < 6; i += 1) dot(c, -19 + i * 8, -14.5 + Math.sin(i) * 0.8, 1.8, i % 2 ? MG.goldBright : MG.vermilion);
  // 腰带（patka）与垂穗
  path(c, (cc) => { cc.moveTo(-17, -86); cc.quadraticCurveTo(0, -82, 15, -86); cc.lineTo(15, -76); cc.quadraticCurveTo(0, -72, -18, -77); cc.closePath(); }, o.sash, MG.goldDark, 1.4);
  c.beginPath(); c.moveTo(-15, -78); c.lineTo(-12, -62); c.lineTo(-5, -62); c.lineTo(-6, -77); c.closePath(); c.fillStyle = o.sash; c.fill(); c.strokeStyle = MG.goldDark; c.lineWidth = 1.2; c.stroke();
  for (const dx of [-13, -9]) { c.beginPath(); c.moveTo(dx, -62); c.lineTo(dx, -52); c.strokeStyle = MG.gold; c.lineWidth = 1.5; c.stroke(); dot(c, dx, -50, 1.8, MG.goldLight, MG.goldDark, 0.7); }

  // 后臂（垂/叉腰）
  sleeve(c, [{ x: -10, y: -108 }, { x: -19, y: -88 }, { x: -12, y: -70 }], 9, o.robeShade || robe, ink);
  if (o.pose === 'flower') dot(c, -12, -68, 3.2, MG.skin, ink, 1.1);
  if (o.pose === 'folded') { sleeve(c, [{ x: -10, y: -108 }, { x: -16, y: -90 }, { x: 6, y: -85 }], 8.4, o.robeShade || robe, ink); dot(c, 8, -85, 3.2, MG.skin, ink, 1.1); }

  // 前臂与手持物
  if (o.pose === 'flower') {
    sleeve(c, [{ x: 12, y: -108 }, { x: 24, y: -96 }, { x: 30, y: -108 }], 8.4, robe, ink);
    dot(c, 31, -110, 3.4, MG.skin, ink, 1.1);
    // 粉色莲花
    c.beginPath(); c.moveTo(31, -113); c.quadraticCurveTo(29, -124, 31, -134); c.strokeStyle = MG.leafDark; c.lineWidth = 1.6; c.stroke();
    leaf(c, 31, -122, 11, 3.8, -0.9, MG.leaf, MG.leafDark, 0.8);
    for (const [a, col] of [[-0.7, MG.rose], [0.7, MG.rose], [-0.3, '#f2a0ae'], [0.3, '#f2a0ae'], [0, MG.rose]]) {
      leaf(c, 31, -132, 12, 4.6, a - Math.PI / 2, col, 'rgba(120,40,60,0.8)', 0.8);
    }
    dot(c, 31, -134, 2.4, MG.goldLight, MG.goldDark, 0.7);
  } else if (o.pose === 'staff') {
    sleeve(c, [{ x: 12, y: -108 }, { x: 23, y: -94 }, { x: 27, y: -90 }], 8.4, robe, ink);
    c.beginPath(); c.moveTo(28, -4); c.lineTo(29, -146); c.strokeStyle = MG.goldDark; c.lineWidth = 4; c.stroke();
    c.strokeStyle = MG.goldLight; c.lineWidth = 2; c.stroke();
    dot(c, 29, -148, 4.2, MG.goldLight, MG.goldDark, 1.2);
    dot(c, 27, -91, 3.6, MG.skin, ink, 1.1);
  }

  // 头颈
  c.fillStyle = MG.skinShade; c.fillRect(-1.5, -123, 7, 7);
  // 脸
  path(c, (cc) => { cc.ellipse(1.5, -130, 9.4, 11.2, 0, 0, TAU); }, o.skin || MG.skin, ink, 1.5);
  // 鼻梁与嘴唇（朝右 3/4）
  c.beginPath(); c.moveTo(9.5, -132); c.quadraticCurveTo(13.4, -128.6, 10.6, -126.6); c.strokeStyle = ink; c.lineWidth = 1.4; c.lineCap = 'round'; c.stroke();
  c.beginPath(); c.moveTo(4.4, -124); c.quadraticCurveTo(7.4, -123, 9.4, -124.4); c.strokeStyle = '#8f3b2c'; c.lineWidth = 1.6; c.stroke();
  // 眼（朝右看）
  eye(c, 5.2, -132, 3.1, 1.85, { dx: 1.3, dy: 0.2, rot: 0.06, line: ink, lw: 1.1, pupil: 1.35 });
  c.beginPath(); c.moveTo(1.2, -135.6); c.quadraticCurveTo(5.4, -137, 9.2, -134.8); c.strokeStyle = ink; c.lineWidth = 1.4; c.stroke();
  // 胡须（有胡须才画）
  if (o.beard) {
    path(c, (cc) => { cc.moveTo(-6.2, -128); cc.quadraticCurveTo(-6, -117.5, 0.6, -112); cc.lineTo(6.2, -112.5); cc.lineTo(8.6, -120); cc.quadraticCurveTo(8.2, -125, 5.2, -124.4); cc.quadraticCurveTo(2.4, -122, 0, -126); cc.closePath(); }, o.beard, null);
    path(c, (cc) => { cc.moveTo(4.4, -124.2); cc.quadraticCurveTo(6.8, -123, 9.6, -125.2); cc.stroke(); }, null, o.beard, 1.9);
  } else if (o.moustache) {
    path(c, (cc) => { cc.moveTo(3.4, -124.6); cc.quadraticCurveTo(6.6, -122.8, 10, -125); cc.stroke(); }, null, o.moustache, 1.8);
  }
  // 耳与耳饰
  dot(c, -6.6, -130.4, 2.0, MG.skinShade, ink, 0.8);
  if (o.earring !== false) { dot(c, -6.6, -126.2, 2.0, MG.goldLight, MG.goldDark, 0.7); dot(c, -6.6, -122.4, 1.6, MG.cream, MG.goldDark, 0.5); }

  // 头巾（turban）
  if (o.turban) {
    path(c, (cc) => { cc.ellipse(1.2, -141.5, 15.4, 10.2, -0.05, 0, TAU); }, o.turban, ink, 1.6);
    // 缠头布褶
    for (const k of [-0.45, 0.05, 0.5]) {
      c.beginPath(); c.moveTo(-11.5 + k * 4, -143 + k * 4); c.quadraticCurveTo(1 + k * 5, -152.5 + k * 3, 13 + k * 2, -141 + k * 5);
      c.strokeStyle = o.turbanBand || MG.goldLight; c.lineWidth = 1.4; c.globalAlpha = 0.8; c.stroke(); c.globalAlpha = 1;
    }
    // 束带
    path(c, (cc) => { cc.moveTo(-13.4, -137.6); cc.quadraticCurveTo(1, -142.2, 14.4, -136.4); cc.lineTo(13.6, -133.6); cc.quadraticCurveTo(0.6, -139, -12.6, -134.6); cc.closePath(); }, o.turbanBand || MG.gold, MG.goldDark, 1);
    // 珠饰
    for (let i = 0; i < 7; i += 1) dot(c, -11 + i * 3.7, -137 - Math.sin((i / 6) * Math.PI) * 1.8, 1.15, MG.cream, MG.goldDark, 0.4);
    // 羽饰 kalgi
    if (o.kalgi !== false) {
      c.beginPath(); c.moveTo(8.4, -148); c.lineTo(13.4, -162); c.strokeStyle = MG.goldDark; c.lineWidth = 2.1; c.stroke();
      leaf(c, 11.2, -154, 12, 3.2, -1.1, o.kalgiColor || MG.goldLight, MG.goldDark, 0.7);
      leaf(c, 12.4, -157, 10, 2.6, -1.8, MG.cream, MG.goldDark, 0.7);
      dot(c, 8.4, -148, 2.8, MG.vermilion, MG.goldDark, 0.9);
      dot(c, 8.4, -148, 1.1, MG.cream);
    }
  }
  // 项链珠串
  if (o.necklace !== false) {
    for (let i = 0; i < 7; i += 1) {
      const t = i / 6; const px = -5 + t * 12; const py = -118.4 + Math.sin(t * Math.PI) * 4.4;
      dot(c, px, py, 1.55, i % 3 === 1 ? MG.vermilion : MG.cream, MG.goldDark, 0.5);
    }
    dot(c, 1, -111.4, 2.3, MG.goldLight, MG.goldDark, 0.8);
  }
  c.restore();
}

/** 宫廷贵妇（朝右，依回廊所见略偏正面；玫瑰红 lehnga，翡翠金边 dupatta，珠翠环绕）。 */
export function drawCourtLady(c, x, footY, h, o = {}) {
  const s = h / 150;
  c.save();
  c.translate(x, footY); c.scale(s, s);
  const ink = 'rgba(43,33,24,0.92)';
  const main = o.robe || MG.rose; const dark = o.robeShade || '#9a3f58';
  // 鞋
  for (const dx of [-8, 6]) path(c, (cc) => { cc.moveTo(dx, -1); cc.lineTo(dx + 12, -1); cc.quadraticCurveTo(dx + 16, -4, dx + 11, -6.4); cc.lineTo(dx + 1, -7); cc.lineTo(dx - 2, -3.6); cc.closePath(); }, '#7a2f2a', ink, 1.1);
  // lehnga 大摆裙
  path(c, (cc) => {
    cc.moveTo(-11, -84); cc.quadraticCurveTo(-20, -48, -28, -12);
    cc.quadraticCurveTo(0, -6, 27, -12);
    cc.quadraticCurveTo(19, -48, 13, -84); cc.closePath();
  }, main, ink, 1.9);
  // 裙褶阴影与金绣
  c.save(); c.beginPath(); c.moveTo(-11, -84); c.quadraticCurveTo(-20, -48, -28, -12); c.quadraticCurveTo(0, -6, 27, -12); c.quadraticCurveTo(19, -48, 13, -84); c.closePath(); c.clip();
  for (let i = 0; i < 4; i += 1) {
    c.beginPath(); c.moveTo(-6 + i * 5, -82); c.quadraticCurveTo(-12 + i * 8, -44, -17 + i * 11, -10);
    c.strokeStyle = 'rgba(90,26,46,0.35)'; c.lineWidth = 3; c.stroke();
  }
  c.fillStyle = 'rgba(110,40,60,0.24)'; c.fillRect(8, -86, 26, 80);
  // 金线绣花：下摆一圈
  for (let i = 0; i < 9; i += 1) {
    const px = -23 + i * 5.6; const py = -15 + Math.sin(i * 0.45) * 2.2;
    rosette(c, px, py, 2.6, { petal: MG.goldBright, petal2: MG.gold, center: MG.vermilion, line: MG.goldDark });
  }
  for (let i = 0; i < 6; i += 1) dot(c, -19 + i * 8, -25 + Math.sin(i * 0.8) * 1.6, 1.3, MG.goldLight);
  c.restore();
  c.beginPath(); c.moveTo(-26.4, -13); c.quadraticCurveTo(0, -7, 25.4, -13); c.strokeStyle = MG.gold; c.lineWidth = 2.2; c.stroke();

  // 上身 choli / 短袖紧身衣
  path(c, (cc) => { cc.moveTo(-12, -112); cc.quadraticCurveTo(-14, -98, -11, -84); cc.lineTo(13, -84); cc.quadraticCurveTo(15, -100, 11, -112); cc.quadraticCurveTo(0, -117, -12, -112); cc.closePath(); }, o.blouse || MG.emerald, ink, 1.7);
  // 金项链与腰饰
  for (let i = 0; i < 9; i += 1) { const t = i / 8; dot(c, -6 + t * 12, -111 + Math.sin(t * Math.PI) * 6.4, 1.45, i % 2 ? MG.goldLight : MG.cream, MG.goldDark, 0.5); }
  dot(c, 0, -103, 2.6, MG.goldLight, MG.goldDark, 0.8); dot(c, 0, -103, 1.1, MG.vermilion);
  // 腰链
  path(c, (cc) => { cc.moveTo(-12, -86); cc.quadraticCurveTo(0, -81, 14, -86); cc.stroke(); }, null, MG.gold, 2.2);
  for (let i = 0; i < 5; i += 1) dot(c, -9 + i * 4.6, -83.4 + Math.sin(i / 4 * Math.PI) * 1.5, 1.3, MG.goldLight, MG.goldDark, 0.5);

  // 手臂：右手抬起轻拈披巾，左手垂下
  sleeve(c, [{ x: 10, y: -106 }, { x: 22, y: -94 }, { x: 25, y: -104 }], 7.6, main, ink);
  dot(c, 25, -106, 3, MG.skin, ink, 1);
  sleeve(c, [{ x: -10, y: -106 }, { x: -18, y: -88 }, { x: -12, y: -70 }], 7.6, dark, ink);
  dot(c, -11, -68, 3, MG.skin, ink, 1);
  // 金手镯
  dot(c, -16, -80, 2.1, MG.goldLight, MG.goldDark, 0.6); dot(c, 21, -98, 2.0, MG.goldLight, MG.goldDark, 0.6);

  // 头颈
  c.fillStyle = MG.skinShade; c.fillRect(-1, -120, 6, 6);
  path(c, (cc) => { cc.ellipse(1.2, -129, 8.8, 10.4, 0, 0, TAU); }, o.skin || '#f0c6a0', ink, 1.4);
  // 五官
  eye(c, 4.4, -131, 3.1, 1.9, { dx: 1.4, dy: 0.1, line: ink, lw: 1.1, pupil: 1.3 });
  eye(c, -2.6, -131, 2.2, 1.5, { dx: 0.8, dy: 0.1, line: ink, lw: 0.9, pupil: 1.0 });
  c.beginPath(); c.moveTo(1.8, -134.8); c.quadraticCurveTo(5, -136.2, 8, -134.6); c.strokeStyle = ink; c.lineWidth = 1.25; c.stroke();
  c.beginPath(); c.moveTo(2.6, -124.4); c.quadraticCurveTo(5, -123.2, 7.2, -124.6); c.strokeStyle = '#a3313e'; c.lineWidth = 1.7; c.stroke();
  c.beginPath(); c.moveTo(3.4, -122); c.quadraticCurveTo(5, -122.2, 6.4, -123.4); c.strokeStyle = 'rgba(163,49,62,0.7)'; c.lineWidth = 1.2; c.stroke();
  // 额饰 tikka
  c.beginPath(); c.moveTo(1.4, -139); c.lineTo(1.4, -133.6); c.strokeStyle = MG.gold; c.lineWidth = 1.2; c.stroke();
  dot(c, 1.4, -132.4, 2.0, MG.vermilion, MG.goldDark, 0.8); dot(c, 1.4, -132.4, 0.8, MG.cream);
  // 耳坠
  dot(c, -6.8, -128, 1.9, MG.goldLight, MG.goldDark, 0.7); dot(c, -6.8, -123.4, 2.1, MG.cream, MG.goldDark, 0.6);

  // dupatta：翡翠底金边头纱
  const veil = o.veil || '#1d7a68';
  path(c, (cc) => {
    cc.moveTo(-12.4, -124);
    cc.quadraticCurveTo(-15.6, -139.5, 0.6, -143.4);
    cc.quadraticCurveTo(16, -139.4, 13.4, -123.6);
    cc.quadraticCurveTo(13.8, -133, 5.4, -136.6);
    cc.quadraticCurveTo(1.2, -137.4, -2.2, -135.4);
    cc.quadraticCurveTo(-10.2, -131.6, -12.4, -124);
    cc.closePath();
  }, veil, ink, 1.6);
  // 纱上金线花边
  for (let i = 0; i < 7; i += 1) {
    const t = i / 6; const px = -11.5 + t * 24.6; const py = -138 + Math.pow((t - 0.5) * 2, 2) * 8.6;
    dot(c, px, py, 1.45, i % 2 ? MG.goldLight : MG.goldBright, MG.goldDark, 0.45);
  }
  path(c, (cc) => { cc.moveTo(-12, -124.4); cc.quadraticCurveTo(-14.4, -134, -4.6, -139.2); cc.stroke(); }, null, MG.gold, 1.9);
  path(c, (cc) => { cc.moveTo(13, -124.2); cc.quadraticCurveTo(14.4, -134, 5, -139.4); cc.stroke(); }, null, MG.gold, 1.9);
  // 披巾自右臂垂落
  path(c, (cc) => { cc.moveTo(11, -110); cc.quadraticCurveTo(26, -100, 23, -62); cc.quadraticCurveTo(20, -48, 12, -36); cc.quadraticCurveTo(15, -58, 10, -84); cc.closePath(); }, veil, ink, 1.4);
  c.beginPath(); c.moveTo(23.4, -96); c.quadraticCurveTo(19, -70, 14, -44); c.strokeStyle = MG.gold; c.lineWidth = 1.8; c.stroke();
  for (let i = 0; i < 4; i += 1) dot(c, 24.4 - i * 2.2, -84 + i * 11, 1.5, MG.goldLight);
  c.restore();
}

// ============================================================================
// 高台俯视者：从上前方俯看（头巾顶、肩背占主体；脸朝下俯视；手指指向下方的鹈鹕）
// ============================================================================

export function drawTerraceViewer(c, cx, topY, s, o) {
  c.save();
  c.translate(cx, topY); c.scale(s, s);
  const ink = 'rgba(43,33,24,0.9)';
  // 肩背（宽大袍服，自上俯视成椭圆肩线）
  path(c, (cc) => {
    cc.moveTo(-40, 56);
    cc.quadraticCurveTo(-44, 84, -34, 106);
    cc.quadraticCurveTo(0, 116, 36, 104);
    cc.quadraticCurveTo(44, 82, 38, 54);
    cc.quadraticCurveTo(0, 40, -40, 56);
    cc.closePath();
  }, o.robe, ink, 2.0);
  // 肩背高光与金绣
  c.save();
  c.beginPath(); c.moveTo(-40, 56); c.quadraticCurveTo(-44, 84, -34, 106); c.quadraticCurveTo(0, 116, 36, 104); c.quadraticCurveTo(44, 82, 38, 54); c.quadraticCurveTo(0, 40, -40, 56); c.closePath(); c.clip();
  c.fillStyle = 'rgba(18,30,30,0.26)'; c.fillRect(12, 40, 40, 90);
  c.fillStyle = 'rgba(255,246,220,0.13)'; c.beginPath(); c.ellipse(-20, 64, 16, 16, 0, 0, TAU); c.fill();
  // 肩部金线绣花
  rosette(c, 0, 70, 10.4, { petal: MG.goldBright, petal2: o.robe === MG.peacock ? MG.goldLight : MG.goldBright, center: o.accent, line: MG.goldDark });
  for (let i = -2; i <= 2; i += 1) {
    leaf(c, i * 14, 92, 11, 3.0, i < 0 ? 0.5 : -0.5 + Math.PI * 0, MG.goldLight, MG.goldDark, 0.8);
  }
  c.restore();
  // 后领金边
  path(c, (cc) => { cc.moveTo(-24, 52); cc.quadraticCurveTo(0, 62, 26, 50); cc.stroke(); }, null, MG.goldLight, 3);

  // 手臂：左臂搭在栏杆 / 右臂前伸指点
  sleeve(c, [{ x: -33, y: 66 }, { x: -39, y: 88 }, { x: -24, y: 100 }], 12.5, o.robe, ink);
  dot(c, -22, 101, 7.4, MG.skin, ink, 1.3);
  // 搭在栏上的手指
  for (let i = 0; i < 3; i += 1) { c.beginPath(); c.moveTo(-16 + i * 1.2, 104 + i * 0.4); c.lineTo(-8 + i * 2.2, 108 + i * 0.8); c.strokeStyle = MG.skin; c.lineWidth = 3.2; c.lineCap = 'round'; c.stroke(); c.strokeStyle = 'rgba(43,33,24,0.55)'; c.lineWidth = 0.7; c.stroke(); }

  if (o.pointing) {
    // 右臂：肘→前伸，食指指向下方
    sleeve(c, [{ x: 33, y: 66 }, { x: 42, y: 90 }, { x: 16, y: 102 }], 12.5, o.robe, ink);
    dot(c, 14, 103, 7.6, MG.skin, ink, 1.3);
    // 指出的食指
    c.beginPath(); c.moveTo(10, 105); c.lineTo(-8, 116); c.strokeStyle = ink; c.lineWidth = 5.6; c.lineCap = 'round'; c.stroke();
    c.strokeStyle = MG.skin; c.lineWidth = 3.8; c.stroke();
    // 金手镯
    dot(c, 12, 101, 4.2, MG.goldLight, MG.goldDark, 1.1); dot(c, 12, 101, 1.6, MG.vermilion);
  } else {
    // 手扶金杯（酒杯）
    sleeve(c, [{ x: 33, y: 66 }, { x: 42, y: 88 }, { x: 22, y: 98 }], 12.5, o.robe, ink);
    dot(c, 16, 99, 7.4, MG.skin, ink, 1.3);
    // 金杯
    path(c, (cc) => { cc.moveTo(4, 92); cc.quadraticCurveTo(8, 108, 16, 109); cc.quadraticCurveTo(24, 108, 28, 92); cc.closePath(); }, MG.goldLight, MG.goldDark, 1.4);
    c.beginPath(); c.ellipse(16, 92, 12, 3.2, 0, 0, TAU); c.fillStyle = MG.goldBright; c.fill(); c.strokeStyle = MG.goldDark; c.lineWidth = 1.2; c.stroke();
    dot(c, 16, 92, 4.8, MG.vermilion, MG.goldDark, 1);
    c.beginPath(); c.moveTo(16, 109); c.lineTo(16, 114); c.strokeStyle = MG.goldDark; c.lineWidth = 2.2; c.stroke();
    c.beginPath(); c.moveTo(9, 114); c.lineTo(23, 114); c.strokeStyle = MG.gold; c.lineWidth = 2.6; c.stroke();
  }

  // 颈与俯视的脸（下巴内收、只见面部上半；肤色）
  c.fillStyle = MG.skinShade; c.beginPath(); c.ellipse(0, 34, 13, 10, 0, 0, TAU); c.fill();
  path(c, (cc) => { cc.ellipse(0, 34, 16.6, 14.6, 0, 0, TAU); }, o.skin || MG.skin, ink, 1.6);
  // 俯视眉眼：眉头低、眼睛望下看
  for (const sx of [-1, 1]) {
    c.beginPath(); c.moveTo(sx * 4, 30.4); c.quadraticCurveTo(sx * 9.4, 29, sx * 13.4, 32.4); c.strokeStyle = ink; c.lineWidth = 1.8; c.lineCap = 'round'; c.stroke();
    // 下垂的眼：露出下半个眼白 + 向下的瞳
    c.beginPath(); c.moveTo(sx * 4.6, 35.6); c.quadraticCurveTo(sx * 8.6, 38.6, sx * 12.6, 35.4); c.quadraticCurveTo(sx * 8.6, 33.4, sx * 4.6, 35.6); c.closePath();
    c.fillStyle = '#fff8ea'; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.05; c.stroke();
    dot(c, sx * 8.8 + sx * 1.2, 36.6, 1.55, MG.ink);
  }
  // 鼻（俯视只见鼻梁与鼻尖）
  c.beginPath(); c.moveTo(0, 33.4); c.quadraticCurveTo(2.2, 39, 0, 42.4); c.quadraticCurveTo(-2.6, 41, -1.6, 39); c.strokeStyle = ink; c.lineWidth = 1.4; c.stroke();
  // 胡须 / 髭
  if (o.beard) {
    path(c, (cc) => { cc.moveTo(-14, 36); cc.quadraticCurveTo(-14.6, 48, -4.6, 55.6); cc.lineTo(0, 58); cc.lineTo(4.6, 55.6); cc.quadraticCurveTo(14.6, 48, 14, 36); cc.quadraticCurveTo(8, 45, 4.6, 43.2); cc.quadraticCurveTo(0, 41.4, -4.6, 43.2); cc.quadraticCurveTo(-8, 45, -14, 36); cc.closePath(); }, o.beard, null);
    c.beginPath(); c.moveTo(-8.4, 42.6); c.quadraticCurveTo(-4, 40, 0, 41.6); c.quadraticCurveTo(4, 40, 8.4, 42.6); c.strokeStyle = o.beard; c.lineWidth = 2.2; c.lineCap = 'round'; c.stroke();
  } else {
    c.beginPath(); c.moveTo(-7.4, 42.2); c.quadraticCurveTo(-3, 40, 0, 41.6); c.quadraticCurveTo(3, 40, 7.4, 42.2); c.strokeStyle = o.beard || '#4a3020'; c.lineWidth = 2.0; c.lineCap = 'round'; c.stroke();
    c.beginPath(); c.moveTo(-3.4, 44.4); c.quadraticCurveTo(0, 45.8, 3.4, 44.4); c.strokeStyle = '#8f3b2c'; c.lineWidth = 1.5; c.stroke();
  }
  // 耳与耳饰（俯视两侧露出）
  for (const sx of [-1, 1]) {
    dot(c, sx * 16.4, 34, 3.2, MG.skinShade, ink, 0.9);
    dot(c, sx * 17.2 + sx * 1.4, 39, 2.1, MG.goldLight, MG.goldDark, 0.7);
  }

  // 头巾：自顶俯视的大椭圆，层层缠布 + 正面珠宝 + 羽饰
  path(c, (cc) => { cc.ellipse(0, 14.6, 27.6, 21.4, 0, 0, TAU); }, o.turban, ink, 1.9);
  // 缠布纹（几圈弧）
  const wrapCols = [o.turbanBand || MG.goldLight, 'rgba(255,250,235,0.42)', o.turbanBand || MG.goldLight];
  for (let k = 0; k < 3; k += 1) {
    c.beginPath(); c.ellipse(0, 14.6 - k * 2.8, 22 - k * 3.2, 16.6 - k * 2.4, -0.14 * (k - 1), 0.15 * Math.PI, 0.92 * Math.PI);
    c.strokeStyle = wrapCols[k]; c.lineWidth = 2.1; c.globalAlpha = 0.82; c.stroke(); c.globalAlpha = 1;
  }
  c.beginPath(); c.ellipse(0, 14.6, 27.6, 21.4, 0, 0, TAU); c.strokeStyle = ink; c.lineWidth = 1.9; c.stroke();
  // 斜绕的金束带
  c.beginPath(); c.ellipse(0, 17.4, 27.4, 18.4, -0.12, 0.06 * Math.PI, 0.94 * Math.PI); c.strokeStyle = o.turbanBand2 || MG.gold; c.lineWidth = 3.4; c.stroke();
  c.strokeStyle = MG.goldDark; c.lineWidth = 0.9; c.stroke();
  // 正面 sarpech 珠宝 + 羽饰
  for (let i = 0; i < 5; i += 1) dot(c, -11 + i * 5.5, 31.4 - Math.abs(i - 2) * 1.0, 1.5, MG.cream, MG.goldDark, 0.5);
  dot(c, 0, 33.4, 4.1, o.accent, MG.goldDark, 1.1); dot(c, 0, 33.4, 1.7, MG.cream);
  leaf(c, 9, 10, 22, 5.4, -1.06, MG.goldLight, MG.goldDark, 0.9);
  leaf(c, 5, 6, 20, 4.4, -1.45, MG.cream, MG.goldDark, 0.9);
  c.beginPath(); c.moveTo(8, 13); c.lineTo(21, -8); c.strokeStyle = MG.goldDark; c.lineWidth = 1.9; c.stroke();
  dot(c, 21, -9, 2.7, o.accent, MG.goldDark, 0.8);
  // 珍珠串珠
  for (let i = 0; i < 7; i += 1) { const t = i / 6; dot(c, -24 + t * 40, 34 + Math.sin(t * Math.PI) * 3.6, 1.5, MG.cream, MG.goldDark, 0.45); }
  c.restore();
}

// ============================================================================
// 侧视近侍：纯侧面（面朝左，看向主角），微微前倾
// ============================================================================

/** 持羽扇的近侍（男，藏红花袍 + 孔雀绿头巾，长须）。 */
export function drawSideChauri(c, x, footY, h, o = {}) {
  const s = h / 150;
  c.save();
  c.translate(x, footY); c.scale(s, s);
  const ink = 'rgba(43,33,24,0.92)';
  const robe = o.robe || MG.saffron; const dark = o.robeShade || '#b47a22';
  // 鞋（朝左）
  for (const dx of [-12, -2]) path(c, (cc) => { cc.moveTo(dx + 10, -1); cc.lineTo(dx - 10, -1); cc.quadraticCurveTo(dx - 16, -3.4, dx - 12, -6); cc.lineTo(dx, -7); cc.lineTo(dx + 12, -3); cc.closePath(); }, '#5b3a22', ink, 1.2);
  // 裤腿
  sleeve(c, [{ x: 4, y: -54 }, { x: 6, y: -30 }, { x: 6, y: -8 }], 12, o.trousers || '#f0e3c2', ink);
  sleeve(c, [{ x: -4, y: -54 }, { x: -5, y: -30 }, { x: -4, y: -8 }], 12, o.trousers || '#f0e3c2', ink);
  // 长袍侧影（面左，身体微微前倾）
  path(c, (cc) => {
    cc.moveTo(-12, -114);
    cc.quadraticCurveTo(-22, -92, -18, -72);
    cc.quadraticCurveTo(-26, -42, -28, -18);
    cc.quadraticCurveTo(-4, -11, 25, -15);
    cc.quadraticCurveTo(21, -46, 18, -74);
    cc.quadraticCurveTo(22, -98, 11, -116);
    cc.quadraticCurveTo(-1, -121, -12, -114);
    cc.closePath();
  }, robe, ink, 1.9);
  // 后背阴影
  c.save(); c.beginPath(); c.moveTo(2, -116); c.quadraticCurveTo(22, -98, 18, -74); c.quadraticCurveTo(21, -46, 25, -15); c.lineTo(14, -13); c.quadraticCurveTo(11, -50, 8, -78); c.closePath(); c.fillStyle = 'rgba(40,25,10,0.22)'; c.fill(); c.restore();
  // 前襟金边与扣
  c.beginPath(); c.moveTo(-10, -114); c.quadraticCurveTo(-17, -94, -15, -72); c.lineTo(-23, -19);
  c.strokeStyle = MG.goldLight; c.lineWidth = 2.6; c.stroke(); c.strokeStyle = MG.goldDark; c.lineWidth = 0.9; c.stroke();
  for (let i = 0; i < 6; i += 1) { const t = i / 5; dot(c, -13 - t * 7.2, -106 + t * 80, 1.7, MG.goldBright, MG.goldDark, 0.6); }
  // 下摆金边
  c.beginPath(); c.moveTo(-27, -20); c.quadraticCurveTo(0, -14, 24, -17); c.strokeStyle = MG.gold; c.lineWidth = 2.5; c.stroke();
  for (let i = 0; i < 6; i += 1) dot(c, -22 + i * 8.4, -14.6 + Math.sin(i * 0.9) * 1.2, 1.8, i % 2 ? MG.goldBright : MG.vermilion);
  // 腰带与飘垂
  path(c, (cc) => { cc.moveTo(-19, -84); cc.quadraticCurveTo(0, -80, 18, -86); cc.lineTo(17, -75); cc.quadraticCurveTo(0, -70, -20, -75); cc.closePath(); }, o.sash || MG.peacock, MG.goldDark, 1.4);
  c.beginPath(); c.moveTo(-16, -76); c.lineTo(-20, -52); c.lineTo(-11, -54); c.lineTo(-8, -75); c.closePath(); c.fillStyle = o.sash || MG.peacock; c.fill(); c.strokeStyle = MG.goldDark; c.lineWidth = 1.3; c.stroke();
  for (const dx of [-19, -15]) { c.beginPath(); c.moveTo(dx, -52); c.lineTo(dx, -42); c.strokeStyle = MG.gold; c.lineWidth = 1.5; c.stroke(); dot(c, dx, -40, 1.9, MG.goldLight, MG.goldDark, 0.7); }

  // 前伸持扇的手臂（左向）
  sleeve(c, [{ x: -9, y: -107 }, { x: -23, y: -96 }, { x: -35, y: -102 }], 9.2, robe, ink);
  dot(c, -37, -103, 3.6, MG.skin, ink, 1.1);

  // 头：纯侧面（朝左）
  c.fillStyle = MG.skinShade; c.fillRect(-2, -122, 8, 8);
  path(c, (cc) => {
    cc.moveTo(1, -142.6);
    cc.quadraticCurveTo(-7.4, -142, -10.6, -135.6);
    cc.quadraticCurveTo(-12.2, -133, -11.4, -131);
    cc.lineTo(-16.6, -127.4);              // 鼻尖（朝左突出）
    cc.quadraticCurveTo(-13, -125.6, -11, -125.4);
    cc.lineTo(-11.8, -123.2);
    cc.quadraticCurveTo(-10, -122.2, -11.2, -120.6); // 唇
    cc.quadraticCurveTo(-9, -117.4, -4.4, -117.4);  // 下巴
    cc.quadraticCurveTo(4, -117.4, 8.8, -122.6);
    cc.quadraticCurveTo(11.4, -130, 8.6, -137.6);
    cc.quadraticCurveTo(6, -142.4, 1, -142.6);
    cc.closePath();
  }, o.skin || MG.skin, ink, 1.5);
  // 侧面眼（朝左看）
  c.beginPath(); c.moveTo(-8.4, -133.2); c.quadraticCurveTo(-6.2, -135.4, -3.2, -134); c.quadraticCurveTo(-5.4, -132.4, -8.4, -133.2); c.closePath();
  c.fillStyle = '#fff8ea'; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.0; c.stroke();
  dot(c, -6.8, -133.5, 1.35, MG.ink);
  c.beginPath(); c.moveTo(-9.4, -135.4); c.quadraticCurveTo(-6.6, -137.6, -2.4, -135.6); c.strokeStyle = ink; c.lineWidth = 1.5; c.stroke();
  // 长须（侧面）
  path(c, (cc) => { cc.moveTo(-10, -125.6); cc.quadraticCurveTo(-8, -118, -2.6, -110); cc.lineTo(2, -106); cc.quadraticCurveTo(8, -114, 8, -124); cc.quadraticCurveTo(4, -119.4, -1, -119); cc.closePath(); }, o.beard || '#3c2a1e', null);
  c.beginPath(); c.moveTo(-10.4, -125.8); c.quadraticCurveTo(-6, -124.2, -1.4, -126.4); c.strokeStyle = o.beard || '#3c2a1e'; c.lineWidth = 2.1; c.stroke();
  dot(c, 4.2, -129.4, 2.0, MG.skinShade, ink, 0.8);
  dot(c, 4.2, -125.2, 2.0, MG.goldLight, MG.goldDark, 0.7);

  // 头巾（侧面，后高前低的大包裹）
  if (o.turban !== false) {
    path(c, (cc) => { cc.ellipse(2, -142.4, 14.4, 9.6, -0.12, 0, TAU); }, o.turban || MG.peacock, ink, 1.6);
    for (const k of [-0.5, 0.0, 0.5]) {
      c.beginPath(); c.moveTo(-10 + k * 3, -144.4 + k * 3.4); c.quadraticCurveTo(2 + k * 4, -152.6 + k * 2, 14 + k * 1.4, -141 + k * 4.2);
      c.strokeStyle = MG.goldLight; c.lineWidth = 1.3; c.globalAlpha = 0.82; c.stroke(); c.globalAlpha = 1;
    }
    path(c, (cc) => { cc.moveTo(-11.8, -139.4); cc.quadraticCurveTo(2, -143.6, 15, -138); cc.lineTo(14.4, -135.2); cc.quadraticCurveTo(1.6, -140.6, -11, -136.4); cc.closePath(); }, o.turbanBand || MG.goldLight, MG.goldDark, 1);
    c.beginPath(); c.moveTo(9.2, -148.4); c.lineTo(16, -160); c.strokeStyle = MG.goldDark; c.lineWidth = 2; c.stroke();
    leaf(c, 13.2, -153.6, 11, 3.0, -1.16, MG.goldLight, MG.goldDark, 0.7);
    dot(c, 9.2, -148.4, 2.7, MG.vermilion, MG.goldDark, 0.9);
  }

  // 羽扇（chauri / morchal）：金柄 + 象牙白羽团
  const hx = -37; const hy = -103;
  c.beginPath(); c.moveTo(hx, hy + 8); c.lineTo(hx - 9, hy - 38); c.strokeStyle = MG.goldDark; c.lineWidth = 4.4; c.lineCap = 'round'; c.stroke();
  c.strokeStyle = MG.goldLight; c.lineWidth = 2.2; c.stroke();
  dot(c, hx, hy + 9, 2.8, MG.vermilion, MG.goldDark, 0.9);
  // 羽团（扇形）
  c.save();
  c.translate(hx - 9, hy - 38);
  for (let i = 0; i < 11; i += 1) {
    const a = -Math.PI * 0.86 + i * Math.PI * 0.86 / 10;
    const len = 30 + (i % 2) * 5;
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(Math.cos(a - 0.12) * len * 0.6, Math.sin(a - 0.12) * len * 0.6, Math.cos(a) * len, Math.sin(a) * len);
    c.strokeStyle = i % 3 === 0 ? MG.gold : 'rgba(112,84,44,0.8)'; c.lineWidth = i % 3 === 0 ? 2.2 : 1.4; c.stroke();
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(Math.cos(a + 0.18) * len * 0.66, Math.sin(a + 0.18) * len * 0.66, Math.cos(a + 0.08) * (len - 2), Math.sin(a + 0.08) * (len - 2));
    c.strokeStyle = '#fbf4e2'; c.lineWidth = 3.6; c.stroke();
  }
  c.beginPath(); c.arc(0, 0, 7.6, 0, TAU); c.fillStyle = MG.goldLight; c.fill(); c.strokeStyle = MG.goldDark; c.lineWidth = 1.5; c.stroke();
  // 孔雀眼羽饰
  for (const a of [-2.1, -1.57, -1.05]) {
    dot(c, Math.cos(a) * 19, Math.sin(a) * 19, 3.4, MG.peacock, MG.goldDark, 0.8);
    dot(c, Math.cos(a) * 19, Math.sin(a) * 19, 1.5, MG.goldBright);
  }
  c.restore();
  c.restore();
}

/** 捧金盘的侧侍女官（朝左；孔雀蓝 peshwaz + 玫瑰金边头纱，托盘上盖碗）。 */
export function drawSideTrayBearer(c, x, footY, h, o = {}) {
  const s = h / 150;
  c.save();
  c.translate(x, footY); c.scale(s, s);
  const ink = 'rgba(43,33,24,0.92)';
  const robe = o.robe || '#1b6d88'; const dark = o.robeShade || '#134f64';
  // 鞋
  for (const dx of [-11, -1]) path(c, (cc) => { cc.moveTo(dx + 10, -1); cc.lineTo(dx - 9, -1); cc.quadraticCurveTo(dx - 15, -3.2, dx - 11, -5.8); cc.lineTo(dx, -6.6); cc.lineTo(dx + 11, -2.8); cc.closePath(); }, '#6b3d2c', ink, 1.1);
  // 裤/裙底
  sleeve(c, [{ x: 4, y: -50 }, { x: 5, y: -28 }, { x: 4, y: -8 }], 11.4, '#f1e5cb', ink);
  sleeve(c, [{ x: -3, y: -50 }, { x: -4, y: -28 }, { x: -3, y: -8 }], 11.4, '#f1e5cb', ink);
  // 长裙（peshwaz）侧面
  path(c, (cc) => {
    cc.moveTo(-10, -114);
    cc.quadraticCurveTo(-19, -92, -15, -72);
    cc.quadraticCurveTo(-22, -44, -24, -14);
    cc.quadraticCurveTo(-6, -8, 24, -13);
    cc.quadraticCurveTo(20, -44, 17, -72);
    cc.quadraticCurveTo(20, -98, 10, -116);
    cc.quadraticCurveTo(-1, -120, -10, -114);
    cc.closePath();
  }, robe, ink, 1.9);
  c.save(); c.beginPath(); c.moveTo(2, -116); c.quadraticCurveTo(20, -98, 17, -72); c.quadraticCurveTo(20, -44, 24, -13); c.lineTo(13, -11); c.quadraticCurveTo(10, -48, 7, -78); c.closePath(); c.fillStyle = 'rgba(10,30,40,0.26)'; c.fill(); c.restore();
  // 金边与绣花
  c.beginPath(); c.moveTo(-9, -113); c.quadraticCurveTo(-15, -92, -13, -72); c.lineTo(-21, -16);
  c.strokeStyle = MG.goldLight; c.lineWidth = 2.5; c.stroke(); c.strokeStyle = MG.goldDark; c.lineWidth = 0.9; c.stroke();
  for (let i = 0; i < 6; i += 1) rosette(c, -19 + i * 7.2, -11.6 + Math.sin(i * 0.8) * 1.4, 2.2, { petal: MG.goldBright, petal2: MG.gold, center: MG.vermilion, line: MG.goldDark });
  c.beginPath(); c.moveTo(-23, -16); c.quadraticCurveTo(0, -10, 23, -15); c.strokeStyle = MG.gold; c.lineWidth = 2.3; c.stroke();
  // 腰带
  path(c, (cc) => { cc.moveTo(-17, -82); cc.quadraticCurveTo(0, -78, 17, -84); cc.lineTo(16, -73); cc.quadraticCurveTo(0, -68, -18, -74); cc.closePath(); }, o.sash || MG.rose, MG.goldDark, 1.3);
  for (let i = 0; i < 5; i += 1) dot(c, -12 + i * 5.6, -77 + Math.sin(i / 4 * Math.PI) * 1.4, 1.4, MG.goldLight, MG.goldDark, 0.5);

  // 前伸手臂，托金盘（朝左）
  sleeve(c, [{ x: -8, y: -107 }, { x: -20, y: -94 }, { x: -32, y: -90 }], 8.6, robe, ink);
  dot(c, -34, -90, 3.3, MG.skin, ink, 1.05);
  // 尾部头纱 / dupatta 自肩后飘垂
  const veil = o.veil || '#b24d6c';
  path(c, (cc) => { cc.moveTo(-4, -120); cc.quadraticCurveTo(16, -118, 24, -94); cc.quadraticCurveTo(30, -62, 20, -28); cc.quadraticCurveTo(18, -56, 11, -82); cc.quadraticCurveTo(5, -100, -4, -120); cc.closePath(); }, veil, ink, 1.5);
  c.beginPath(); c.moveTo(17, -112); c.quadraticCurveTo(26, -80, 21, -38); c.strokeStyle = MG.gold; c.lineWidth = 1.9; c.stroke();
  for (let i = 0; i < 6; i += 1) dot(c, 20.6 - i * 0.9, -100 + i * 10.4, 1.45, MG.goldLight);

  // 头部（侧面朝左）
  c.fillStyle = MG.skinShade; c.fillRect(-2, -121, 7, 7);
  path(c, (cc) => {
    cc.moveTo(0.6, -141.6);
    cc.quadraticCurveTo(-6.6, -141, -9.8, -135.2);
    cc.quadraticCurveTo(-11.6, -132.6, -10.8, -130.6);
    cc.lineTo(-15.4, -127.6);
    cc.quadraticCurveTo(-12.4, -125.8, -10.4, -125.6);
    cc.quadraticCurveTo(-11, -123.8, -9.8, -122.8);
    cc.quadraticCurveTo(-8.2, -117.6, -2.6, -117.8);
    cc.quadraticCurveTo(6, -118, 9.2, -124.4);
    cc.quadraticCurveTo(11.4, -131, 8, -138);
    cc.quadraticCurveTo(5.4, -141.6, 0.6, -141.6);
    cc.closePath();
  }, o.skin || '#f0c6a0', ink, 1.45);
  // 眼（朝左，低垂）
  c.beginPath(); c.moveTo(-7.4, -134); c.quadraticCurveTo(-5.4, -135.9, -2.6, -134.6); c.quadraticCurveTo(-4.8, -132.8, -7.4, -134); c.closePath();
  c.fillStyle = '#fff8ea'; c.fill(); c.strokeStyle = ink; c.lineWidth = 0.95; c.stroke();
  dot(c, -5.8, -134.2, 1.3, MG.ink);
  c.beginPath(); c.moveTo(-8.6, -136.2); c.quadraticCurveTo(-6, -138.1, -1.8, -136.1); c.strokeStyle = ink; c.lineWidth = 1.4; c.stroke();
  // 唇
  c.beginPath(); c.moveTo(-10.4, -124); c.quadraticCurveTo(-8, -122.8, -6, -124.2); c.strokeStyle = '#a3313e'; c.lineWidth = 1.7; c.stroke();
  dot(c, 4.4, -128.4, 2, MG.goldLight, MG.goldDark, 0.7); dot(c, 4.4, -124, 1.9, MG.cream, MG.goldDark, 0.55);

  // 头纱披头（dupatta over head，边缘饰金）
  path(c, (cc) => {
    cc.moveTo(-11.4, -124.4);
    cc.quadraticCurveTo(-13.4, -137, 1.4, -143.8);
    cc.quadraticCurveTo(15, -140.4, 12.6, -121);
    cc.quadraticCurveTo(12, -131.4, 3.4, -135.2);
    cc.quadraticCurveTo(-2, -136.4, -5.6, -133.2);
    cc.quadraticCurveTo(-9.4, -130, -11.4, -124.4);
    cc.closePath();
  }, veil, ink, 1.5);
  c.beginPath(); c.moveTo(-10.8, -126.2); c.quadraticCurveTo(-12.4, -136.4, 1.4, -141.6);
  c.strokeStyle = MG.gold; c.lineWidth = 1.9; c.stroke();
  c.beginPath(); c.moveTo(9.6, -122.4); c.quadraticCurveTo(12.6, -132, 4.6, -138.6);
  c.strokeStyle = MG.goldLight; c.lineWidth = 1.7; c.stroke();
  for (let i = 0; i < 6; i += 1) dot(c, -8.6 + i * 3.4, -137.4 + Math.pow((i - 2.5) / 2.5, 2) * 4.6, 1.4, i % 2 ? MG.goldLight : MG.cream, MG.goldDark, 0.4);
  // 另一侧发辫
  c.beginPath(); c.moveTo(10.6, -122); c.quadraticCurveTo(14.4, -108, 12, -92); c.strokeStyle = '#3b2a22'; c.lineWidth = 4.4; c.lineCap = 'round'; c.stroke();
  for (let i = 0; i < 5; i += 1) dot(c, 12.4 + Math.sin(i) * 0.9, -116 + i * 5.4, 1.6, MG.goldLight, MG.goldDark, 0.5);
  dot(c, 12, -88.6, 2.6, MG.goldLight, MG.goldDark, 0.8);

  // 金盘与盖碗：托盘在伸出的手前（左）
  c.save();
  c.translate(-46, -92);
  // 托盘
  c.beginPath(); c.ellipse(0, 0, 23, 5.2, -0.04, 0, TAU); c.fillStyle = MG.goldLight; c.fill(); c.strokeStyle = MG.goldDark; c.lineWidth = 1.5; c.stroke();
  c.beginPath(); c.ellipse(0, -1.2, 20, 3.4, -0.04, 0, TAU); c.fillStyle = 'rgba(255,250,235,0.5)'; c.fill();
  for (let i = 0; i < 7; i += 1) dot(c, -18 + i * 6, 3.4 - Math.cos((i - 3) * 0.18) * 0.6, 1.4, MG.vermilion);
  // 盖碗（带穹盖与顶珠）
  path(c, (cc) => { cc.moveTo(-12, -2); cc.quadraticCurveTo(-13, -13, -2, -19); cc.quadraticCurveTo(10, -17, 11, -2); cc.closePath(); }, o.dish || '#fbf4e2', MG.goldDark, 1.4);
  c.beginPath(); c.moveTo(-11.4, -6.4); c.lineTo(11.4, -6.4); c.strokeStyle = MG.gold; c.lineWidth = 1.6; c.stroke();
  dot(c, -1.4, -16, 2.2, MG.goldLight, MG.goldDark, 0.8);
  // 盘边小花与热气
  rosette(c, -11.4, -4.4, 2.6, { petal: MG.rose, petal2: MG.goldBright, center: MG.goldLight, line: MG.goldDark });
  rosette(c, 8.4, -4.6, 2.6, { petal: MG.peacock, petal2: MG.goldBright, center: MG.goldLight, line: MG.goldDark });
  c.beginPath(); c.moveTo(-1, -22); c.bezierCurveTo(-5, -28, 4, -31, 0, -38); c.strokeStyle = 'rgba(251,244,226,0.85)'; c.lineWidth = 2.1; c.lineCap = 'round'; c.stroke();
  c.restore();
  c.restore();
}