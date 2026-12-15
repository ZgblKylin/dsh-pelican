/**
 * 版块 10 · 爪哇皮影戏 / Wayang Kulit Shadow Puppetry（约 1800）
 *
 * 暖黄油灯自背后照亮白棉布幕（Kelir），远处是镂空雕花的生命之树 Gunungan，
 * 幕布两侧悬垂着雕花皮影配角（putri / satria / punakawan），幕底是深色木雕戏台边缘。
 * 主角是拉长为尖喙镂空造型的皮影鹈鹕与皮影单车：黑褐牛皮、暗金勾线、细密透光雕孔，
 * 内部动画量化为 10fps 保留顿挫机械感（在 local 0/6 平滑混回连续 pose 以无缝过框）。
 * 时代小梗：连接鹈鹕身体、双踏板与握把的竹制操纵杆，连同杆顶关节、杆底插座、木台孔位
 * 与敲击回响光环都从 pose 派生、随居中的鹈鹕一起向前平移——幕后艺人举着杆子推它走。
 */

import { TAU, clamp, lerp, smoothstep, seededRandom } from '../kit/index.js';
import { withScreenSpace, withParallax } from '../kit/index.js';
import {
  WY, CLOTH_X0, CLOTH_X1, CLOTH_W, drawCloth, getGunungan, GUN_W, GUN_H,
  drawWayangVignette, drawWayangPlaque, gLine,
} from './wayang-art.js';
import { getPuppet, PUPPET_ANCHOR } from './wayang-puppets.js';
import { drawWayangHero, drawWayangRods, wayangPose } from './wayang-hero.js';

export const meta = {
  id: 'wayang',
  titleZh: '爪哇皮影戏',
  titleEn: 'Wayang Kulit Shadow Puppetry',
  era: '约1800',
};

const STAGE_TOP = 840;
const GUN_CENTER_X = 780;
const GUN_TOP = 62;

/* ------------------------------ 木雕戏台 ------------------------------ */

function makeGrainLines() {
  const rnd = seededRandom('wayang-stage-grain-1800');
  const lines = [];
  for (let i = 0; i < 26; i += 1) {
    const y0 = 896 + rnd() * 100;
    const pts = [];
    for (let x = CLOTH_X0; x <= CLOTH_X1; x += 110) {
      pts.push({ x, y: y0 + Math.sin(x * 0.0042 + i * 1.3) * (2 + rnd() * 4) + (rnd() - 0.5) * 2 });
    }
    lines.push({ pts, w: 1.2 + rnd() * 2.4, a: 0.08 + rnd() * 0.16, light: rnd() < 0.35 });
  }
  return lines;
}
const GRAIN_LINES = makeGrainLines();

function makeWoodSpecks() {
  const rnd = seededRandom('wayang-stage-specks-1800');
  const list = [];
  for (let i = 0; i < 60; i += 1) {
    list.push({ x: CLOTH_X0 + rnd() * CLOTH_W, y: 848 + rnd() * 148, r: 1 + rnd() * 3.6, a: 0.08 + rnd() * 0.18 });
  }
  return list;
}
const WOOD_SPECKS = makeWoodSpecks();

function drawStage(ctx, t) {
  // 木台面：上缘即轮下的路
  const g = ctx.createLinearGradient(0, STAGE_TOP, 0, 1000);
  g.addColorStop(0, '#42230f');
  g.addColorStop(0.18, '#30190c');
  g.addColorStop(0.6, '#1e0f07');
  g.addColorStop(1, '#120804');
  ctx.fillStyle = g;
  ctx.fillRect(CLOTH_X0, STAGE_TOP, CLOTH_W, 1000 - STAGE_TOP);

  // 受光上棱线
  ctx.fillStyle = 'rgba(255,214,140,0.75)';
  ctx.fillRect(CLOTH_X0, STAGE_TOP, CLOTH_W, 2.4);
  ctx.fillStyle = 'rgba(198,146,80,0.55)';
  ctx.fillRect(CLOTH_X0, STAGE_TOP + 2.4, CLOTH_W, 3.2);

  // 木板拼缝
  for (let x = CLOTH_X0 + 60; x < CLOTH_X1; x += 236) {
    ctx.fillStyle = 'rgba(10,5,2,0.4)';
    ctx.fillRect(x, STAGE_TOP + 46, 2.4, 1000 - STAGE_TOP - 46);
    ctx.fillStyle = 'rgba(255,211,136,0.1)';
    ctx.fillRect(x + 2.4, STAGE_TOP + 46, 1.4, 1000 - STAGE_TOP - 46);
  }

  // 木纹
  for (let i = 0; i < GRAIN_LINES.length; i += 1) {
    const l = GRAIN_LINES[i];
    ctx.save();
    ctx.strokeStyle = l.light ? 'rgba(255,214,144,' + l.a.toFixed(3) + ')' : 'rgba(8,4,2,' + (l.a * 1.8).toFixed(3) + ')';
    ctx.lineWidth = l.w;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(l.pts[0].x, l.pts[0].y);
    for (let k = 1; k < l.pts.length; k += 1) ctx.lineTo(l.pts[k].x, l.pts[k].y);
    ctx.stroke();
    ctx.restore();
  }
  // 木节小斑
  for (let i = 0; i < WOOD_SPECKS.length; i += 1) {
    const s = WOOD_SPECKS[i];
    ctx.fillStyle = 'rgba(8,4,2,' + s.a.toFixed(3) + ')';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, s.r * 1.8, s.r, 0.2, 0, TAU);
    ctx.fill();
  }

  // 雕花饰带：一排暗金透光菱花与小孔
  ctx.fillStyle = 'rgba(16,8,4,0.55)';
  ctx.fillRect(CLOTH_X0, STAGE_TOP + 8, CLOTH_W, 46);
  ctx.save();
  ctx.strokeStyle = 'rgba(228,176,90,0.9)';
  ctx.lineWidth = 2.2;
  for (let x = CLOTH_X0; x < CLOTH_X1; x += 58) {
    const cx = x + 29;
    const cy = STAGE_TOP + 31;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 15);
    ctx.lineTo(cx + 21, cy);
    ctx.lineTo(cx, cy + 15);
    ctx.lineTo(cx - 21, cy);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,231,168,0.88)';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(228,176,90,0.56)';
    ctx.beginPath();
    ctx.arc(cx + 29, cy, 2.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  // 上下金线饰边
  ctx.fillStyle = 'rgba(228,176,90,0.6)';
  ctx.fillRect(CLOTH_X0, STAGE_TOP + 8, CLOTH_W, 1.8);
  ctx.fillRect(CLOTH_X0, STAGE_TOP + 54, CLOTH_W, 1.8);
  // 下缘的卷草浅纹
  ctx.save();
  ctx.strokeStyle = 'rgba(228,176,90,0.24)';
  ctx.lineWidth = 2.4;
  for (let x = CLOTH_X0 + 40; x < CLOTH_X1; x += 178) {
    ctx.beginPath();
    ctx.moveTo(x, 962);
    ctx.quadraticCurveTo(x + 30, 940, x + 62, 960);
    ctx.quadraticCurveTo(x + 86, 976, x + 110, 956);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 128, 958, 6, 0, TAU * 0.8);
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------ 顶部悬杆与两侧皮影 ------------------------------ */

const SIDE_PUPPETS = [
  { kind: 'putri', x: -198, top: 40, scale: 0.98, flip: true, phase: 0.3, alpha: 0.98 },
  { kind: 'putri', x: -8, top: 256, scale: 0.6, flip: false, phase: 1.7, alpha: 0.78 },
  { kind: 'satria', x: 1106, top: 38, scale: 1.0, flip: false, phase: 1.2, alpha: 0.98 },
  { kind: 'punakawan', x: 1288, top: 84, scale: 0.94, flip: true, phase: 2.2, alpha: 0.95 },
];

function drawTopBar(ctx) {
  // 悬垂皮影的竹横杆，随世界卷走
  ctx.fillStyle = 'rgba(64,34,14,0.92)';
  ctx.fillRect(CLOTH_X0, 20, CLOTH_W, 11);
  ctx.fillStyle = 'rgba(255,222,150,0.42)';
  ctx.fillRect(CLOTH_X0, 21.5, CLOTH_W, 2.2);
  ctx.fillStyle = 'rgba(20,10,4,0.6)';
  ctx.fillRect(CLOTH_X0, 30, CLOTH_W, 1.6);
  for (let x = CLOTH_X0 + 70; x < CLOTH_X1; x += 190) {
    ctx.fillStyle = 'rgba(255,220,150,0.38)';
    ctx.fillRect(x, 19, 3.4, 13);
    ctx.fillStyle = 'rgba(20,10,4,0.55)';
    ctx.fillRect(x + 3.4, 20, 1.6, 12);
  }
}

function drawSidePuppets(ctx, t) {
  for (let i = 0; i < SIDE_PUPPETS.length; i += 1) {
    const cfg = SIDE_PUPPETS[i];
    const p = getPuppet(cfg.kind);
    if (!p) continue;
    const sway = 0.034 * Math.sin(t * 0.82 + cfg.phase) + 0.013 * Math.sin(t * 1.9 + cfg.phase * 2.3);
    // 吊线：从横杆垂到皮影顶端（皮影绕 (cfg.x, cfg.top) 轻摆）
    const endX = cfg.x + Math.sin(sway) * (cfg.top - 28);
    ctx.save();
    ctx.strokeStyle = 'rgba(52,28,12,0.8)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cfg.x, 28);
    ctx.lineTo(endX, cfg.top);
    ctx.stroke();
    ctx.restore();
    // 小铜环
    ctx.save();
    ctx.strokeStyle = 'rgba(228,176,90,0.9)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cfg.x, 30, 5.4, 0, TAU);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha *= cfg.alpha;
    ctx.translate(cfg.x, cfg.top);
    ctx.rotate(sway);
    ctx.scale(cfg.flip ? -cfg.scale : cfg.scale, cfg.scale);
    ctx.drawImage(p.canvas, -p.anchorX, 0);
    ctx.restore();
  }
}

/* ------------------------------ 远景灯影 ------------------------------ */

function drawFar(ctx, t, gun) {
  if (gun) {
    ctx.save();
    ctx.globalAlpha *= 0.93;
    ctx.drawImage(gun, GUN_CENTER_X - GUN_W / 2, GUN_TOP, GUN_W, GUN_H);
    ctx.restore();
  }
}

/** 飘在灯晕里的微尘，让油灯有呼吸感。 */
function drawMotes(ctx, t) {
  for (let i = 0; i < 16; i += 1) {
    const x = ((i * 211 + t * (18 + (i % 3) * 7)) % 1760 + 1760) % 1760 - 360;
    const y = 140 + ((i * 97) % 600) + Math.sin(t * (0.6 + (i % 4) * 0.12) + i) * 16;
    const a = 0.16 + 0.14 * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 0.7));
    ctx.fillStyle = 'rgba(255,238,186,' + a.toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(x, y, 1.6 + (i % 3) * 0.7, 0, TAU);
    ctx.fill();
  }
}

/* ------------------------------ 题签 ------------------------------ */

function drawWayangTitle(ctx, local) {
  const alpha = smoothstep(0.04, 0.38, local) * (1 - smoothstep(5.56, 5.94, local));
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const cx = 500;
  const top = 20;
  const halfW = 136;
  const height = 240;
  drawWayangPlaque(ctx, cx, top, halfW, height);

  // 中文名：暗底鎏金
  const goldGrad = ctx.createLinearGradient(0, top + 44, 0, top + 100);
  goldGrad.addColorStop(0, '#fff4cf');
  goldGrad.addColorStop(0.45, '#f6cf7c');
  goldGrad.addColorStop(1, '#cf9a45');
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 39px ' + WY.zhFont;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillText('爪哇皮影戏', cx + 1.4, top + 78 + 2);
  ctx.fillStyle = goldGrad;
  ctx.fillText('爪哇皮影戏', cx, top + 78);
  ctx.restore();

  // 分隔金线 + 菱形
  gLine(ctx, [{ x: cx - 86, y: top + 105 }, { x: cx - 12, y: top + 105 }], { color: 'rgba(255,222,150,0.8)', width: 1.8, alpha: 0.9, smooth: false });
  gLine(ctx, [{ x: cx + 12, y: top + 105 }, { x: cx + 86, y: top + 105 }], { color: 'rgba(255,222,150,0.8)', width: 1.8, alpha: 0.9, smooth: false });
  ctx.save();
  ctx.fillStyle = '#ffe1a0';
  ctx.beginPath();
  ctx.moveTo(cx, top + 99);
  ctx.lineTo(cx + 6, top + 105);
  ctx.lineTo(cx, top + 111);
  ctx.lineTo(cx - 6, top + 105);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 英文名与年代
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f3d79b';
  ctx.font = 'italic 700 24px ' + WY.enFont;
  ctx.fillText('Wayang Kulit', cx, top + 128);
  ctx.font = 'italic 600 20px ' + WY.enFont;
  ctx.fillText('Shadow Puppetry', cx, top + 152);
  ctx.fillStyle = '#e8bd75';
  ctx.font = '700 18px ' + WY.kaiFont;
  try { ctx.letterSpacing = '1.6px'; } catch (e) { /* ignore */ }
  ctx.fillText('约 1800 · 爪哇', cx, top + 180);
  try { ctx.letterSpacing = '0px'; } catch (e) { /* ignore */ }
  ctx.restore();

  ctx.restore();
}

/* ------------------------------ 入口 ------------------------------ */

export function renderAt(ctx, env) {
  if (!ctx || !env || !env.pose) return;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const t = Number.isFinite(env.t) ? env.t : 59 + local;
  const gun = getGunungan();

  // 1) 背光棉布幕（离屏缓存的 1.0× 世界层）
  ctx.save();
  drawCloth(ctx);
  ctx.restore();

  // 2) 远景：镂空生命之树（0.42× 视差）
  withParallax(ctx, env, 0.42, () => drawFar(ctx, t, gun));

  // 3) 中景 / 世界层（1.0× 随舞台 dx 卷走）；配角的悬垂轻摆与浮尘同样量化为 10fps
  const tqAnim = Math.round(t * 10) / 10;
  ctx.save();
  drawTopBar(ctx);
  drawSidePuppets(ctx, tqAnim);
  drawStage(ctx, t);
  drawMotes(ctx, tqAnim);
  ctx.restore();

  // 4) 主角与竹制操纵杆：10fps 量化的 pose（已按当前 dx 平移），local 0/6 精确回到 env.pose
  const { pose, te } = wayangPose(env);
  ctx.save();
  drawWayangHero(ctx, pose, te);
  drawWayangRods(ctx, pose, te);
  ctx.restore();

  // 5) 屏幕固定层：暖褐暗角 + 暗金雕花皮影题签
  withScreenSpace(ctx, env, (c) => {
    drawWayangVignette(c);
    drawWayangTitle(c, local);
  });
}
