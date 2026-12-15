/**
 * 版块 15 · 《诺斯费拉图》 / Nosferatu: Shadow Play（1922，德国表现主义默片）
 *
 * 本版块不直接画鹈鹕本体：只有一道被拉长扭曲的巨大黑色剪影，投在哥特古堡斜升的楼梯墙面上。
 * 世界层随舞台 dx 以 1.0× 卷动（远景大花窗 0.42× 视差），相机绕英雄世界锚点 Q=(500-dx,842)
 * 推近并叠加台阶竖向滚动：双轮在入口平地、每一级台阶顶与顶层平台上始终落在屏幕 y=842。
 * local=0 与 6 时 zoom=1、影子变形权重 w=0，剪影回归标准 pose 投影，与前后版块无缝衔接。
 */

import { withScreenSpace } from '../kit/index.js';
import {
  cameraAt, drawFarHall, drawMidStatic, drawPortalBeams,
  drawFilmBase, drawFilmDust, drawNosferatuTitle, drawSilentCaptions, drawNosferatuEntranceTitle,
} from './nosferatu-world.js';
import { drawNosferatuShadow } from './nosferatu-shadow.js';

export const meta = {
  id: 'nosferatu',
  titleZh: '《诺斯费拉图》',
  titleEn: 'Nosferatu: Shadow Play',
  era: '1922',
};

/** 在世界层施加与舞台卷轴同拍的相机变换：zoom 绕屏幕英雄锚点、可选视差、整体上移 climb。 */
function withWorldCamera(ctx, env, cam, factor, fn) {
  const dx = Number.isFinite(env.dx) ? env.dx : 0;
  ctx.save();
  try {
    ctx.translate(500, 842);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-500, -842);
    ctx.translate((factor - 1) * dx, cam.climb);
    fn(ctx);
  } finally {
    ctx.restore();
  }
}

export function renderAt(ctx, env) {
  if (!ctx || !env || !env.pose) return;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const t = Number.isFinite(env.t) ? env.t : 89 + local;
  const cam = cameraAt(local);

  // 0) 不透明底色（任何相机位移下都铺满舞台可见区）
  ctx.save();
  ctx.fillStyle = '#050809';
  ctx.fillRect(-1400, -100, 3800, 1300);
  ctx.restore();

  // 1) 远景：古堡石墙 + 巨型哥特花窗（0.42× 视差）
  withWorldCamera(ctx, env, cam, 0.42, (c) => {
    drawFarHall(c, t);
  });

  // 2) 中景：斜升楼梯墙面（锯齿光影）、栏杆阴影、楼梯实体与顶层平台、出口哥特拱门
  //    （静态部分走离屏缓存；门洞光条与浮尘逐帧绘制）
  withWorldCamera(ctx, env, cam, 1, (c) => {
    drawMidStatic(c);
    drawPortalBeams(c, t);
  });

  // 3) 主角：唯一的主角形态——墙面上的黑色剪影，完全由 env.pose 投影而来
  drawNosferatuShadow(ctx, env.pose, cam);

  // 4) 屏幕固定层：老胶片圆形暗角、颗粒、划痕、标题卡与默片字幕卡
  withScreenSpace(ctx, env, (c) => {
    drawFilmBase(c);
    drawNosferatuTitle(c, local);
    drawSilentCaptions(c, local);
    drawFilmDust(c, t);
    drawNosferatuEntranceTitle(c, local);
  });
}
