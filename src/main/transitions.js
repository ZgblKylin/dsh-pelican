/**
 * 过框画框立柱与特殊转场（15→16 幽灵影子通电）。
 */
import { seededRandom, clamp, TAU, smoothstep, pulse } from '../kit/rng.js';
import { withAlpha, drawText, fillRoundRect } from '../kit/canvas.js';
import { computePose, pelicanSilhouettePaths, bikeSilhouettePaths } from '../rig/rig.js';

/**
 * 在屏幕逻辑坐标 seamX 处绘制竖立的画框（立柱）。
 * 立柱本身宽度 16 逻辑单位，带青铜鎏金倒角、上下装饰节与轻微光晕。
 */
export function drawSeamFrame(ctx, seamX, t, seam) {
  ctx.save();
  const x = seamX;
  const glow = 0.55 + 0.45 * Math.exp(-Math.pow((t - seam.T) / 0.22, 2));
  // 立柱在两侧投下的窄阴影
  const sh = ctx.createLinearGradient(x - 34, 0, x + 34, 0);
  sh.addColorStop(0, 'rgba(10,8,5,0)'); sh.addColorStop(0.42, 'rgba(10,8,5,0.32)'); sh.addColorStop(0.5, 'rgba(10,8,5,0.45)'); sh.addColorStop(0.58, 'rgba(10,8,5,0.32)'); sh.addColorStop(1, 'rgba(10,8,5,0)');
  ctx.fillStyle = sh; ctx.fillRect(x - 34, -10, 68, 1020);
  // 主柱体
  const g = ctx.createLinearGradient(x - 9, 0, x + 9, 0);
  g.addColorStop(0, '#2b2115'); g.addColorStop(0.18, '#8a6a3a'); g.addColorStop(0.38, '#d9b36a'); g.addColorStop(0.52, '#f7e2a8'); g.addColorStop(0.66, '#b78e4c'); g.addColorStop(0.84, '#6b4e27'); g.addColorStop(1, '#231a10');
  ctx.fillStyle = g; ctx.fillRect(x - 9, -12, 18, 1024);
  // 外缘暗线
  ctx.fillStyle = 'rgba(15,11,6,0.85)'; ctx.fillRect(x - 10, -12, 1.8, 1024); ctx.fillRect(x + 8.2, -12, 1.8, 1024);
  // 金色内线
  ctx.fillStyle = withAlpha('#ffe6a3', 0.7 * glow); ctx.fillRect(x - 5.2, -12, 1.2, 1024); ctx.fillRect(x + 4.0, -12, 1.2, 1024);
  // 柱身纵向细槽
  ctx.strokeStyle = 'rgba(40,28,12,0.4)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(x - 2, 0); ctx.lineTo(x - 2, 1000); ctx.moveTo(x + 2, 0); ctx.lineTo(x + 2, 1000); ctx.stroke();
  // 上下装饰节
  for (const yy of [26, 974]) {
    fillRoundRect(ctx, x - 15, yy - 7, 30, 14, 3, '#4a371d');
    fillRoundRect(ctx, x - 13, yy - 5, 26, 10, 2, '#c9a25b');
    fillRoundRect(ctx, x - 11, yy - 3.4, 22, 3.2, 1.5, '#f3da97');
    ctx.beginPath(); ctx.arc(x, yy, 3.2, 0, TAU); ctx.fillStyle = '#2a1f12'; ctx.fill();
    ctx.beginPath(); ctx.arc(x - 0.8, yy - 0.8, 1.1, 0, TAU); ctx.fillStyle = withAlpha('#ffe9b0', 0.9); ctx.fill();
  }
  // 过框瞬间的纵向高光
  if (glow > 0.7) {
    ctx.fillStyle = withAlpha('#fff3cf', (glow - 0.7) * 1.3);
    ctx.fillRect(x - 1.2, 0, 2.4, 1000);
  }
  // 上下两端的小卷草耳饰
  for (const [yy, dir] of [[46, -1], [954, 1]]) {
    ctx.beginPath(); ctx.moveTo(x - 10, yy); ctx.quadraticCurveTo(x - 24, yy + dir * 2, x - 21, yy + dir * 14);
    ctx.quadraticCurveTo(x - 15, yy + dir * 11, x - 16, yy + dir * 4);
    ctx.moveTo(x + 10, yy); ctx.quadraticCurveTo(x + 24, yy + dir * 2, x + 21, yy + dir * 14);
    ctx.quadraticCurveTo(x + 15, yy + dir * 11, x + 16, yy + dir * 4);
    ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = '#f0d691'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  ctx.restore();
}

/**
 * 15→16 特殊转场：诺斯费拉图墙上的鹈鹕影子在强拍“通电”，化为绿色示波辉光。
 * splitX 为该帧真实的分隔线屏幕坐标（由舞台按 dx/τ 计算并传入）：所有描边、辉光与扫描线
 * 都先 clip 到 [splitX, +∞) 的示波器一侧，画框左侧的《诺斯费拉图》影子保持纯黑、绝无绿染。
 * 返回 true 表示该时刻应叠加此效果。
 */
export function drawElectrifyOverlay(ctx, t, splitX = null) {
  const T = 95.0;
  const dt = t - T;
  if (dt < -0.42 || dt > 0.72) return false;
  const pose = computePose(t);
  // 强度：过框前 0.3s 骤然点亮，过框后 0.5s 辉光余韵
  let power;
  if (dt < 0) power = smoothstep(-0.42, -0.04, dt);
  else power = 1 - smoothstep(0.12, 0.72, dt) * 0.85;
  const flicker = 0.82 + 0.18 * Math.sin(t * 57.0) * Math.sin(t * 23.0);
  const green = '#39ff14';
  ctx.save();
  // 严格单侧：clip 在真实分隔线右侧（示波器一侧）。传 null 仅为向后兼容的整屏自检用法。
  if (Number.isFinite(splitX)) {
    ctx.beginPath();
    ctx.rect(splitX, -4000, 8000, 8000);
    ctx.clip();
  }
  ctx.globalCompositeOperation = 'lighter';
  const paths = [...pelicanSilhouettePaths(pose), ...bikeSilhouettePaths(pose)];
  // 多层辉光描边
  const layers = [
    { w: 16, a: 0.05, blur: 22 }, { w: 8, a: 0.12, blur: 12 }, { w: 3.6, a: 0.55, blur: 5 }, { w: 1.5, a: 0.95, blur: 1 },
  ];
  for (const L of layers) {
    ctx.save();
    ctx.strokeStyle = withAlpha(green, clamp(L.a * power * flicker, 0, 1));
    ctx.lineWidth = L.w; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.shadowColor = withAlpha(green, 0.9 * power); ctx.shadowBlur = L.blur;
    for (const p of paths) ctx.stroke(p);
    ctx.restore();
  }
  // 横向扫描线与局部电弧
  ctx.save();
  ctx.strokeStyle = withAlpha(green, 0.28 * power);
  ctx.lineWidth = 1;
  const top = pose.anchor.y - 560, bottom = pose.anchor.y + 20;
  for (let y = top; y < bottom; y += 9) {
    if (Math.sin(y * 0.31 + t * 40) > -0.2) continue;
    const x0 = Number.isFinite(splitX) ? Math.max(90, splitX) : 90;
    if (x0 >= 970) continue;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(970, y + Math.sin(y * 0.07 + t * 14) * 2.2); ctx.stroke();
  }
  // 接缝处的电弧火花
  ctx.restore();
  ctx.restore();
  return true;
}

export default { drawSeamFrame, drawElectrifyOverlay };
