/**
 * 版块 13 · 蒙克《呐喊》 / Munch: The Scream（1893）
 * 血红/焦橙/硫黄的翻卷条带天空、深暗峡湾与斜向木桥，全部由表现主义长弧笔触原创重绘；
 * 鹈鹕与单车按共享 pose 逐关节长弧重绘并带流动变形；桥栏旁的路人重塑为蒙克《呐喊》式
 * 苍白拉长鬼影：空洞眼窝、长椭圆尖叫大嘴、苍白长指捂颊、深蓝紫幽灵长袍与融进桥板的流苏；
 * 被驶过的鹈鹕吓得从平静旁观逐渐扭曲、在 local 3.0 强拍尖叫（FILM_CUES.scream 同步）。
 */

import { withScreenSpace } from '../kit/index.js';
import { drawScreamWorld, drawScreamScreen, warmScream } from './scream-art.js';
import { drawScreamer, drawScreamSound, drawScreamSpeed } from './scream-cast.js';
import { drawScreamHero } from './scream-hero.js';

export const meta = { id: 'scream', titleZh: '蒙克《呐喊》', titleEn: 'Munch: The Scream', era: '1893' };

/** 纯函数：把版块 13 画满可视逻辑画幅（舞台已 translate(dx)，pose 已 shift -dx）。 */
export function renderAt(ctx, env) {
  if (!ctx || !env || !env.pose) return;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const dx = Number.isFinite(env.dx) ? env.dx : 296.296667 * (3 - local);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // 世界 1.0× 天空与桥；视差 0.42× 的峡湾远山
  drawScreamWorld(ctx, env);
  // 桥上的路人（世界坐标）与声波/拟声词
  const mouth = drawScreamer(ctx, local);
  drawScreamSound(ctx, mouth, local);
  // 跟随主角的速度长弧（pose 已平移 -dx）与主角重绘
  drawScreamSpeed(ctx, env.pose, local);
  drawScreamHero(ctx, env.pose, local);
  ctx.restore();
  // 屏幕固定层：暗角、画布颗粒、题卡与小跋
  withScreenSpace(ctx, { dx }, (c) => drawScreamScreen(c, local));
}

if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
  try { warmScream(); } catch { /* 烘焙在首帧重试 */ }
}