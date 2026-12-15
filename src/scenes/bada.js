/**
 * 版块 9 · 八大山人写意 / Bada Shanren Ink Improvisation（约 1690）
 *
 * 生宣纸与 80% 以上留白：远景虚空，中景只在左下斜出一角怪石、右下残荷一枝，
 * 路面是一记干湿浓淡兼备的飞白横扫。鹈鹕与单车以焦墨、浓墨、淡墨和枯笔飞白现场写出，
 * 尾羽三记飞白严格取自 pose.pelican.tailFeathers。时代小梗：微微抬头翻出八大山人式的
 * 孤傲白眼斜睨观众，竖题「白眼向人」与「白眼」朱印从 pose.head/eye 派生、随头同步。
 *
 * 纯函数 renderAt(ctx, env)：世界层按居中版块坐标绘制，由舞台 translate(dx,0) 卷走；
 * 主角直接用 env.pose（已平移 -dx）绘制；题卡与暗角在 withScreenSpace 屏幕层。
 */

import { withScreenSpace } from '../kit/index.js';
import {
  drawBadaPaper, drawBadaLotus, drawBadaRock, drawBadaRoad, drawBadaBirds, drawBadaAtmosphere, drawBadaTitle,
} from './bada-scenery.js';
import { drawBadaHero, drawBadaInscription } from './bada-hero.js';

export const meta = {
  id: 'bada',
  titleZh: '八大山人写意',
  titleEn: 'Bada Shanren Ink Improvisation',
  era: '约1690',
};

export function renderAt(ctx, env) {
  if (!ctx || !env || !env.pose) return;
  const local = Number.isFinite(env.local) ? env.local : 3;
  const t = Number.isFinite(env.t) ? env.t : 53 + local;

  // 世界层（居中版块坐标，随舞台 dx 以 1.0× 卷走）：远景虚空，只留纸面。
  ctx.save();
  drawBadaPaper(ctx);
  drawBadaRoad(ctx);
  drawBadaBirds(ctx);
  drawBadaRock(ctx);
  drawBadaLotus(ctx, t);
  ctx.restore();

  // 主角：env.pose 已被舞台 setPoseShiftX(-dx) 平移，直接绘制即居中于 (500, 842)。
  const info = drawBadaHero(ctx, env.pose, local, env.gag);
  // 随头部同步的竖题与朱印（同样直接使用 env.pose 的 head/eye）。
  drawBadaInscription(ctx, env.pose, local, info.roll, info.tilt, info.headCenter);

  // 屏幕固定层：纸边暗角与竖题题卡。
  withScreenSpace(ctx, env, (c) => {
    drawBadaAtmosphere(c);
    drawBadaTitle(c, local);
  });
}
