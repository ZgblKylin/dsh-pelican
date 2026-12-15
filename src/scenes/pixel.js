/**
 * 版块 17 · 8-bit 复古像素游戏 / 8-bit Retro Pixel Game（1980s）
 *
 * 整幅画面先画进 480×270 的索引调色板帧缓冲，再无平滑 4× 最近邻放大到 1920×1080：
 * 阶梯像素蓝天、云朵、远山、悬浮砖块与金币、草坪砖块路面和深坑全部硬边像素；
 * 鹈鹕与自行车由共享 pose 逐帧栅格化（内部 10fps 顿挫，过框窗口平滑回连续时间）。
 * 本地小梗：2.4s 起跳，2.75s 吃到空中金币，3.0s 强拍头顶弹出 1UP，3.8s 落地。
 */

import { PANELS, FILM_CUES, SCROLL_SPEED } from '../beat/timeline.js';
import { smoothstep } from '../kit/index.js';
import { computePose } from '../rig/pose.js';
import { PixelBuffer } from './pixel-fb.js';
import {
  PALETTE, SCR_W, SCR_H, PX, OX, WORLD_BIAS,
  lrX, lrY, drawBackdrop, drawShadow, drawDust, drawPopups, drawHud, drawSpecialCoin,
} from './pixel-art.js';
import { drawPixelHero } from './pixel-hero.js';

export const meta = { id: 'pixel', titleZh: '8-bit 复古像素游戏', titleEn: '8-bit Retro Pixel Game', era: '1980s' };

const PANEL = PANELS.find((p) => p.slug === 'pixel');
const START = PANEL.start;
const CUE = FILM_CUES.pixel.local;
/** 跳跃抛物线顶点高度（逻辑 px）；起跳/落地由 FILM_CUES.pixel.local 给出。 */
const JUMP_HEIGHT = 100;
/** 低分辨率世界列每逻辑 px 的换算：每 1 秒卷轴 80 个低分辨率像素。 */
const SCROLL_LR_PER_SEC = 80;
/** 逻辑坐标 → 低分辨率像素的光栅单位（1 低分辨率像素 = 1000/270 逻辑 px = 4 物理 px）。 */
const U = 1000 / SCR_H;

// 仅作为每帧重新填充的离屏暂存；不保存任何跨帧动画状态。
let SURFACE = null;
let SCRATCH_BUF = null;

function getSurface() {
  if (SURFACE) return SURFACE;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const canvas = document.createElement('canvas');
  canvas.width = SCR_W;
  canvas.height = SCR_H;
  const c2d = canvas.getContext('2d', { willReadFrequently: false });
  if (!c2d) return null;
  SURFACE = { canvas, c2d, image: c2d.createImageData(SCR_W, SCR_H) };
  return SURFACE;
}

function getScratch() {
  if (!SCRATCH_BUF) SCRATCH_BUF = new PixelBuffer(SCR_W, SCR_H, PALETTE);
  return SCRATCH_BUF;
}

/** 把 local 量化到 10fps 网格（全局 120BPM 下的 0.1s 一步）。 */
function quantize10(local) {
  return Math.floor(local * 10 + 1e-6) / 10;
}

/** 过框安全带：local≤0.12 与 ≥5.88 用连续 pose，内部 0.62–5.38 用 10fps 量化 pose，中间平滑过渡。 */
function poseLocalAt(local) {
  const q = quantize10(local);
  const k = Math.min(smoothstep(0.12, 0.62, local), 1 - smoothstep(5.38, 5.88, local));
  return local + (q - local) * k;
}

/** 跳跃离地高度（逻辑 px）：2.4→3.8 的抛物线，在 3.1 到达顶点。 */
function jumpHeightAt(local) {
  if (local <= CUE.jump || local >= CUE.land) return 0;
  const u = (local - CUE.jump) / (CUE.land - CUE.jump);
  return 4 * JUMP_HEIGHT * u * (1 - u);
}

function jumpRowsAt(local) {
  return Math.round(jumpHeightAt(local) * PX);
}

function blinkAt(local) {
  return (local >= 1.7 && local < 1.8) || (local >= 4.36 && local < 4.46);
}

/** 尘土锚点：由起跳/落地时刻的 pose 轮心换算到世界列，再随当前 env.dx 映射回屏幕。 */
function dustAnchors() {
  return {
    rearContactAt(tLocal) {
      const p = computePose(START + tLocal);
      return lrX(p.bike.rearHub.x) - WORLD_BIAS - Math.round(SCROLL_LR_PER_SEC * (3 - tLocal));
    },
    contactsAt(tLocal) {
      const p = computePose(START + tLocal);
      const dq = Math.round(SCROLL_LR_PER_SEC * (3 - tLocal));
      return [lrX(p.bike.rearHub.x) - WORLD_BIAS - dq, lrX(p.bike.frontHub.x) - WORLD_BIAS - dq];
    },
  };
}

// ---------------------------------------------------------------------------
// 标题卡（逻辑分辨率、屏幕固定层）：像素风格匾额 + 清晰中文/英文/年代
// ---------------------------------------------------------------------------

function pixelPlate(c, x, y, w, h, cut, color) {
  c.fillStyle = color;
  c.fillRect(x + cut, y, w - cut * 2, h);
  c.fillRect(x, y + cut, cut, h - cut * 2);
  c.fillRect(x + w - cut, y + cut, cut, h - cut * 2);
}

function titleColumn(local) {
  if (local < 3) {
    const safeLeft = 500 - SCROLL_SPEED * local + 14;
    return Math.max(115, Math.round((safeLeft + OX) * PX));
  }
  return 115;
}

function drawTitleCard(c, local) {
  const alpha = smoothstep(0.08, 0.5, local) * (1 - smoothstep(5.5, 5.86, local));
  if (alpha <= 0.004) return;
  const col = titleColumn(local);
  const x = -OX + col * U;
  const y = 23 * U;
  const w = 135 * U;
  const h = 40 * U;
  const zh = '8-bit 复古像素游戏';
  const en = '8-bit Retro Pixel Game';
  const era = '1980s';
  c.save();
  c.globalAlpha = alpha;
  c.imageSmoothingEnabled = false;
  // 硬边投影：右下偏移的深色牌影
  pixelPlate(c, x + 10, y + 10, w, h, 10, '#070B1C');
  // 牌匾：墨框 → 奶油亮边 → 橙色内衬 → 深蓝底
  pixelPlate(c, x, y, w, h, 10, '#0A0E22');
  pixelPlate(c, x + 5, y + 5, w - 10, h - 10, 7, '#FFF4D4');
  pixelPlate(c, x + 10, y + 10, w - 20, h - 20, 5, '#E86420');
  pixelPlate(c, x + 14, y + 14, w - 28, h - 28, 4, '#16265E');
  // 四角的像素铆钉
  c.fillStyle = '#FFE13C';
  for (const [cx, cy] of [[x + 20, y + 20], [x + w - 24, y + 20], [x + 20, y + h - 24], [x + w - 24, y + h - 24]]) {
    c.fillRect(cx, cy, 4, 4);
  }
  const left = x + 30;
  // 中文标题：暖白字 + 橙色与深色的硬边错位投影
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.font = '900 46px ' + FONT_ZH;
  c.fillStyle = '#050814';
  c.fillText(zh, left + 4, y + 66);
  c.fillStyle = '#E86420';
  c.fillText(zh, left + 2, y + 64);
  c.fillStyle = '#FFF4D4';
  c.fillText(zh, left, y + 62);
  // 橙色分隔线：一段实线加一排方块刻点
  c.fillStyle = '#FFB428';
  c.fillRect(left, y + 75, w - 60, 3);
  c.fillStyle = '#FFE13C';
  for (let i = 0; i < 5; i += 1) c.fillRect(left + i * 12, y + 75, 6, 3);
  c.fillStyle = '#8C1C14';
  for (let i = 0; i < 6; i += 1) c.fillRect(left + 96 + i * 12, y + 75, 6, 3);
  // 英文名
  c.font = '700 24px ' + FONT_MONO_T;
  if ('letterSpacing' in c) c.letterSpacing = '1.4px';
  c.fillStyle = '#050814';
  c.fillText(en, left + 2, y + 104 + 2);
  c.fillStyle = '#8CD0FF';
  c.fillText(en, left, y + 104);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  // 年代金色小牌 + 右侧的口令行
  c.fillStyle = '#050814';
  c.fillRect(left + 3, y + 116, 88, 24);
  c.fillStyle = '#FFE13C';
  c.fillRect(left, y + 113, 88, 24);
  c.fillStyle = '#16265E';
  c.font = '800 18px ' + FONT_MONO_T;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillText(era, left + 44, y + 132);
  c.textAlign = 'left';
  c.font = '700 15px ' + FONT_MONO_T;
  c.fillStyle = '#FFF4D4';
  if ('letterSpacing' in c) c.letterSpacing = '1px';
  c.fillText('★ PLAYER 1 · PRESS START', left + 102, y + 131);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  c.textAlign = 'right';
  c.fillStyle = '#FFB428';
  c.fillText('STAGE 17', x + w - 30, y + 131);
  c.restore();
}

const FONT_ZH = '"Noto Sans SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei", "Heiti SC", sans-serif';
const FONT_MONO_T = '"Consolas", "Courier New", "Menlo", monospace';

// ---------------------------------------------------------------------------
// 入口
// ---------------------------------------------------------------------------

/** 纯函数 renderAt(ctx, env)：在舞台 ctx 中画满版块 17 的可视逻辑画幅。 */
export function renderAt(ctx, env) {
  if (!ctx || !env) return;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const dx = Number.isFinite(env.dx) ? env.dx : SCROLL_SPEED * (3 - local);
  const dxq = Math.round(SCROLL_LR_PER_SEC * (3 - local));
  const qlocal = Math.max(0, quantize10(local));
  const surface = getSurface();
  if (!surface) return;
  const buf = getScratch();

  const pose = computePose(START + poseLocalAt(local));
  const jumpRows = jumpRowsAt(local);
  const blink = blinkAt(local);
  const happy = local >= CUE.oneUp && local < CUE.land - 0.08;

  // 1) 远景 + 中景 + 路面 + 深坑
  drawBackdrop(buf, dxq, qlocal, local);
  // 2) 轮下阴影（留在地面，随跳跃缩小变淡）
  drawShadow(buf, jumpRows, lrX((pose.bike.rearHub.x + pose.bike.frontHub.x) / 2));
  // 3) 像素英雄（由 pose 栅格化）
  drawPixelHero(buf, pose, { jumpRows, blink, happy });
  // 3b) 悬在喙前的特殊金币（在英雄之上，local=2.75 被吞下后消失）
  drawSpecialCoin(buf, dxq, local, qlocal);
  // 4) 尘土、星屑、+200 与 1UP（全部按当前 pose / dx 换算）
  drawDust(buf, dxq, local, dustAnchors());
  const headInfo = {
    headCol: lrX(pose.pelican.head.center.x),
    topRow: lrY(pose.pelican.crest[0].tip.y) - jumpRows,
  };
  drawPopups(buf, local, dxq, headInfo);
  // 5) 顶部 HUD
  drawHud(buf, local, false);

  // 6) 索引色 → RGBA → 480×270 离屏画布 → 4× 最近邻放大到整幅屏幕
  buf.toImageData(surface.image);
  surface.c2d.putImageData(surface.image, 0, 0);
  ctx.save();
  ctx.translate(-dx, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(surface.canvas, -OX, 0, 480 * U, 1000);
  ctx.restore();

  // 7) 标题卡（屏幕固定，按画框安全带微调）
  ctx.save();
  ctx.translate(-dx, 0);
  drawTitleCard(ctx, local);
  ctx.restore();
}

export default { meta, renderAt };
