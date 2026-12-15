/**
 * 版块 20 · 竖屏短视频 / Short-Form Vertical Video（2020s）
 *
 * 整幅钉屏：进入 renderAt 后立即 ctx.translate(-env.dx, 0)，忽略舞台卷轴；进/退场完全由
 * 舞台的右侧滑动窗口 clip 揭示/覆盖。整张逻辑画布铺深色底，中央是居中的 9:16 竖屏
 * （x=218.75..781.25，宽 562.5，高 1000），左右为宽黑边与版式装饰。手机内是明亮清爽的
 * 现代街头插画：远景楼宇（0.16×）、中景店铺/行道树/路灯/红绿灯（0.55×）、柏油路面标线与
 * 斑马线（1.0× 跟拍），以及基于 env.screenPose 的现代网红骑行鹈鹕与公路车（整体以共享
 * 锚点 (500,842) 为中心缩放 0.70，完整位于竖屏内）。
 *
 * 虚构 App「羽拍」界面：账号标题「竖屏短视频 / Short-Form Vertical Video · 2020s」排在
 * 手机顶部安全区 x∈[356,646]（由舞台入场/退场 clip 全程完整可见）；右侧红心/评论/分享/
 * 唱片、上飘的虚构弹幕与红心、底部文案/话题/音乐条、底部进度条（local 6.0 = 全局 125.0 走满）。
 * 左黑边的大标题卡只在整块被舞台滑窗完整揭示之后（local≥2.885）淡入，因此任何时刻都不被裁切。
 * 相机手持微晃 / 呼吸缩放由 sin(π·local/6) 包络控制，local 0 与 6 精确归零。
 */

import { clamp, traceRoundedRect } from '../kit/index.js';
import { drawStreetBackdrop, PHONE } from './shortvideo-world.js';
import { drawShortvideoHero } from './shortvideo-hero.js';
import { drawSideBackdrop, drawSideTitles, drawPhoneSoftLight, drawPhoneUI } from './shortvideo-ui.js';

export const meta = {
  id: 'shortvideo',
  titleZh: '竖屏短视频',
  titleEn: 'Short-Form Vertical Video',
  era: '2020s',
};

function buildState(env) {
  const local = Number.isFinite(env.local) ? env.local : 3;
  const t = Number.isFinite(env.t) ? env.t : 119 + local;
  const cam = Number.isFinite(env.dx) ? env.dx : (Number.isFinite(env.scrollDx) ? env.scrollDx : 0);
  const l6 = clamp(local, 0, 6);
  // 手持跟拍包络：local 0 / 6 精确为 0（标准居中、无位移/旋转/缩放变化）
  const envelope = Math.sin(Math.PI * clamp(l6 / 6, 0, 1));
  const camShakeX = 1.9 * envelope * Math.sin(local * 5.1 + 0.4);
  const camShakeY = 1.2 * envelope * Math.sin(local * 3.9 + 0.9);
  const camRot = 0.0032 * envelope * Math.sin(local * 3.3 + 0.5);
  const camScale = 1 + 0.0065 * envelope * Math.sin(local * 2.6 + 0.2);
  return { local, t, cam, envelope, camShakeX, camShakeY, camRot, camScale };
}

export function renderAt(ctx, env) {
  if (!ctx || !env) return;
  const state = buildState(env);
  // 钉屏：env.screenPose 是未平移的居中姿势（anchor=(500,842)）
  state.screenPose = env.screenPose || env.pose;

  ctx.save();
  try {
    ctx.translate(-state.cam, 0);
    drawSideBackdrop(ctx, state);

    // ---- 9:16 竖屏画面（圆角裁剪）
    ctx.save();
    try {
      ctx.beginPath();
      traceRoundedRect(ctx, PHONE.x, PHONE.y, PHONE.w, PHONE.h, PHONE.r);
      ctx.clip();
      ctx.fillStyle = '#a9e1ff';
      ctx.fillRect(PHONE.x, 0, PHONE.w, 1000);

      // 跟拍相机（手持微晃 / 呼吸缩放 / 极轻微旋转）
      ctx.save();
      try {
        ctx.translate(500, 842);
        ctx.rotate(state.camRot);
        ctx.scale(state.camScale, state.camScale);
        ctx.translate(-500, -842);
        ctx.translate(state.camShakeX, state.camShakeY);
        drawStreetBackdrop(ctx, state);
        drawShortvideoHero(ctx, state.screenPose, state);
      } finally {
        ctx.restore();
      }

      drawPhoneSoftLight(ctx, state);
      drawPhoneUI(ctx, state);
    } finally {
      ctx.restore();
    }

    // 手机玻璃边框（屏幕钉屏层）
    ctx.save();
    ctx.beginPath();
    traceRoundedRect(ctx, PHONE.x + 1, PHONE.y + 1, PHONE.w - 2, PHONE.h - 2, PHONE.r - 1);
    ctx.strokeStyle = 'rgba(220,245,255,0.32)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    drawSideTitles(ctx, state);
  } finally {
    ctx.restore();
  }
}
