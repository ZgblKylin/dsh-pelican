/**
 * 版块 18 · 早期聊天窗口 / Early Chat Messenger（2000s）
 *
 * 千禧年代灰蓝斜角桌面 + 原创虚构即时通讯软件「鹈鹕即时通 2002」：联系人栏、白底聊天区、
 * 输入框与任务栏；聊天区里是一张 256 色、10fps、有序抖动的 GIF 动图，鹈鹕骑车就在动图里。
 * 两段式卷轴：local<3 时桌面/窗口随舞台 dx 从右侧滑入，GIF 气泡在屏幕空间居中悬浮落位；
 * local≥3 后整窗（桌面、窗框、聊天区与动图内鹈鹕）钉在屏幕原位；local 3.0–3.45 经典窗口抖动。
 */

import { PANELS, FILM_CUES, SCROLL_SPEED } from '../beat/timeline.js';
import { clamp, smoothstep } from '../kit/index.js';
import { computePose } from '../rig/pose.js';
import { PixelBuffer } from './pixel-fb.js';
import {
  GIF_LW, GIF_LH, GIF_INNER, GIF_PALETTE, paintGif,
} from './chat-gif.js';
import {
  drawDesktop, drawWindowBase, drawBubbleBack, drawGifFrameBack, drawGifFrameTrim, drawSticker,
} from './chat-ui.js';

export const meta = { id: 'chat', titleZh: '早期聊天窗口', titleEn: 'Early Chat Messenger', era: '2000s' };

const PANEL = PANELS.find((p) => p.slug === 'chat');
const START = PANEL.start;
const CUE = FILM_CUES.chatShake.local;

// 每帧重新填充的离屏暂存；不保存跨帧动画状态。
let SURFACE = null;
let SCRATCH = null;

function getSurface() {
  if (SURFACE) return SURFACE;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const canvas = document.createElement('canvas');
  canvas.width = GIF_LW;
  canvas.height = GIF_LH;
  const c2d = canvas.getContext('2d');
  if (!c2d) return null;
  SURFACE = { canvas, c2d, image: c2d.createImageData(GIF_LW, GIF_LH) };
  return SURFACE;
}

function getScratch() {
  if (!SCRATCH) SCRATCH = new PixelBuffer(GIF_LW, GIF_LH, GIF_PALETTE);
  return SCRATCH;
}

/** 内部 GIF 动画的 10fps 量化（与 120BPM 的 0.1s 网格对齐）。 */
function quantize10(local) {
  return Math.floor(local * 10 + 1e-6) / 10;
}

/** 过框安全带：local≤0.12 与 ≥5.88 用连续 pose，内部用 10fps 量化 pose，中间平滑过渡。 */
function poseLocalAt(local) {
  const q = quantize10(local);
  const k = Math.min(smoothstep(0.12, 0.62, local), 1 - smoothstep(5.38, 5.88, local));
  return local + (q - local) * k;
}

/** 经典窗口抖动：local 3.0–3.45；起点位移为 0，衰减振荡，终点归零。 */
function shakeAt(local) {
  if (local <= CUE.start || local >= CUE.end) return { x: 0, y: 0 };
  const u = (local - CUE.start) / (CUE.end - CUE.start);
  const tt = local - CUE.start;
  const amp = 16 * Math.pow(1 - u, 1.3);
  return { x: amp * Math.sin(tt * 86), y: amp * 0.62 * Math.sin(tt * 118) };
}

/** 悬停入场参数（只在 local<3 生效，local=0 与 local=3 都回到 0）。 */
function hoverAt(local) {
  if (local >= 3) return { lift: 0, scale: 1, tilt: 0 };
  const e = Math.sin(Math.PI * clamp(local / 3, 0, 1));
  return { lift: -18 * e, scale: 1 + 0.045 * e, tilt: 0.010 * e };
}

/** 屏幕空间绘制 GIF 气泡（气泡底、头像、GIF 外框、动图像素、角标与 NEW! 贴纸）。 */
function drawBubbleGroup(c, local, ql, gifCanvas) {
  const hover = hoverAt(local);
  c.save();
  if (hover.lift !== 0 || hover.scale !== 1 || hover.tilt !== 0) {
    c.translate(0, hover.lift);
    c.translate(500, 842);
    c.rotate(hover.tilt);
    c.scale(hover.scale, hover.scale);
    c.translate(-500, -842);
  }
  drawBubbleBack(c, local, ql);
  drawGifFrameBack(c, ql);
  c.save();
  c.imageSmoothingEnabled = false;
  c.imageSmoothingQuality = 'low';
  c.drawImage(gifCanvas, GIF_INNER.x, GIF_INNER.y, GIF_INNER.w, GIF_INNER.h);
  c.restore();
  drawGifFrameTrim(c, local, ql);
  drawSticker(c, local);
  c.restore();
}

/** 纯函数 renderAt(ctx, env)：在舞台 ctx 中画满版块 18 的可视逻辑画幅。 */
export function renderAt(ctx, env) {
  if (!ctx || !env) return;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const dx = Number.isFinite(env.dx) ? env.dx : SCROLL_SPEED * (3 - local);
  const ql = Math.max(0, quantize10(local));
  const dots = 1 + (Math.floor(Math.max(0, local) * 5 + 1e-6) % 3);
  const surface = getSurface();
  if (!surface) return;
  const buf = getScratch();

  // 1) 10fps 量化的 GIF 帧（过框窗口平滑混合回连续 pose）
  const pose = computePose(START + poseLocalAt(local));
  paintGif(buf, pose, ql, local);
  buf.toImageData(surface.image);
  surface.c2d.putImageData(surface.image, 0, 0);

  if (local < 3) {
    // 2a) 入场：桌面/窗口/任务栏作为世界层，由舞台 translate(dx) 带着从右侧滑入
    drawDesktop(ctx, local, ql);
    drawWindowBase(ctx, { local, ql, dots });
    // GIF 气泡在屏幕空间居中悬浮，local→3 时正好落进消息区的气泡位
    ctx.save();
    ctx.translate(-dx, 0);
    drawBubbleGroup(ctx, local, ql, surface.canvas);
    ctx.restore();
  } else {
    // 2b) 钉屏：整窗（含桌面与气泡）切回屏幕逻辑坐标；3.0–3.45 整窗抖动
    const shake = shakeAt(local);
    ctx.save();
    ctx.translate(-dx, 0);
    drawDesktop(ctx, local, ql);
    ctx.save();
    ctx.translate(shake.x, shake.y);
    drawWindowBase(ctx, { local, ql, dots });
    drawBubbleGroup(ctx, local, ql, surface.canvas);
    ctx.restore();
    ctx.restore();
  }
}

export default { meta, renderAt };
