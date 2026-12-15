/**
 * 版块 21 · 现代极简 SVG 矢量与代码线框 / Living SVG & Code Wireframe（2020s）
 *
 * 全片压轴答卷：IDE 暗色画布上，一位被实时"写"出来的鹈鹕骑手。
 *   - 世界层（1.0× 卷轴）：暗青坐标网格、量角器弧线、带坐标节点的发光青色矢量基线、
 *     世界标尺与 0.42× 远景柔光。
 *   - 屏幕层：主角始终钉在 (500,842) 揭示窗中心 —— 0–2.8s 骨架参考线常驻、16 个部件按弧长逐笔
 *     写出青色贝塞尔线框并漂浮实时控制手柄；2.86–4.42s 扫描圆自躯干向外扩张，圆内渐次填入
 *     精修成稿；4.42s 起完全成稿并保持（仍由 env.screenPose 驱动蹬踏、辐条与喉囊摆动）。
 *   - IDE：顶部菜单栏、左上中文主标题卡、左侧 LIVE INSPECTOR（实时 t / 角度 / IK / 部件进度）、
 *     右侧逐字符写入的 pelican.svg 源码，以及围绕主角的实时坐标标注。
 *
 * 纯函数 renderAt(ctx, env)：不读 DOM 时钟、不用随机数、不保存跨帧状态；local∈[-3,9] 均可用。
 */

import { withScreenSpace } from '../kit/index.js';
import { drawWorld } from './svg-world.js';
import {
  heroTimeline, drawHeroAura, drawHeroGuides, drawHeroWire, drawHeroMaterial, drawHeroHandles,
} from './svg-hero.js';
import {
  drawVignette, drawChrome, drawTitle, drawInspector, drawCodePanel, drawAnnotations, drawAnchorTag, drawCaption,
} from './svg-hud.js';

export const meta = {
  id: 'svg',
  titleZh: '现代极简 SVG 矢量与代码线框',
  titleEn: 'Living SVG & Code Wireframe',
  era: '2020s',
};

export function renderAt(ctx, env) {
  if (!ctx || typeof ctx.fillRect !== 'function') throw new TypeError('svg.renderAt 需要 CanvasRenderingContext2D');
  const e = env || {};
  const local = Number.isFinite(e.local) ? e.local : 0;
  const t = Number.isFinite(e.t) ? e.t : 0;
  const tl = heroTimeline(local);

  // 1) 世界层：直接画在舞台已 translate(dx) 的 ctx 上，1.0× 随卷轴滚动。
  drawWorld(ctx, e);

  // 2) 屏幕钉屏层：撤销舞台平移后使用居中的 screenPose（不以 env.pose 再进此层）。
  withScreenSpace(ctx, e, (c, screenPose) => {
    const sp = screenPose || e.screenPose || e.pose;
    if (!sp) return;
    drawHeroAura(c, sp, tl, t);
    drawHeroGuides(c, sp, tl, t);
    drawHeroWire(c, sp, tl);
    drawHeroMaterial(c, sp, tl, t);
    drawHeroHandles(c, sp, tl, t);
    drawVignette(c);
    drawAnnotations(c, e, tl, sp);
    drawAnchorTag(c, e, tl);
    drawChrome(c, e, tl);
    drawTitle(c, e, tl);
    drawInspector(c, e, tl, sp);
    drawCodePanel(c, e, tl);
    drawCaption(c, e, tl);
  });
}

export default { meta, renderAt };
