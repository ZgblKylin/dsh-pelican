/**
 * 舞台调度：横向卷轴世界 + Canvas clip() 过框裁剪 + 21 版块与 Intro/Outro 调度。
 * renderAt(ctx, t) 对任意 t 都是确定性的纯函数。
 *
 * 世界模型：21 个版块各占一个可见宽度 PANEL_WIDTH=1777.78 的横向面板，从左到右拼接。
 * 镜头（鹈鹕）以 SCROLL_SPEED=PANEL_WIDTH/6 匀速向右推进，版块背景/人物等世界层整体向左滚动；
 * 鹈鹕与自行车由共享骨架在屏幕中心 (500,842) 重绘：每个版块内通过 setPoseShiftX(-dx) 抵消世界位移，
 * 因此同一份姿势数据在滚动中的世界层上始终居中。版块边界每 6 秒经过屏幕中心一次（强拍过画框），
 * 画框左右两侧分别由相邻两个版块按同一全局 t 渲染，再以画框屏幕 X 坐标 clip 拼接。
 */
import * as TL from '../beat/timeline.js';
import * as rig from '../rig/index.js';
import * as kit from '../kit/index.js';
import { SCENES, SCENE_IDS, MISSING, loadScenes } from '../scenes/registry.js';
import { drawSeamFrame, drawElectrifyOverlay } from './transitions.js';

export { SCENES, SCENE_IDS, MISSING, loadScenes };

export const PIXEL_W = 1920, PIXEL_H = 1080;
export const SCALE = PIXEL_H / TL.STAGE_HEIGHT; // 1.08
export const LOGICAL_W = TL.VIEW_RIGHT - TL.VIEW_LEFT; // 1777.777…
export const LOGICAL_LEFT = TL.VIEW_LEFT;
export const LOGICAL_RIGHT = TL.VIEW_RIGHT;

function phaseOf(kind, local) {
  if (kind === 'era') return local < 2 ? 'bar1' : local < 4 ? 'bar2' : 'bar3';
  if (kind === 'intro') return local < 2 ? 'bar1' : local < 4 ? 'bar2' : 'bar3';
  return local < 2 ? 'bar1' : local < 4 ? 'bar2' : local < 6 ? 'bar3' : local < 9 ? 'bar4' : 'bar5';
}

/** 构造传给场景的 env。 */
export function makeEnv(t, seg, extra = {}) {
  const kind = seg.kind || 'era';
  const local = t - seg.start;
  return {
    t, local, kind, seg, info: seg,
    phase: phaseOf(kind, local),
    progress: clamp01(local / 6),
    beat: t / TL.BEAT, beatPhase: ((t / TL.BEAT) % 1 + 1) % 1,
    bar: Math.floor(t / TL.BAR), barPhase: ((t / TL.BAR) % 1 + 1) % 1,
    W: LOGICAL_W, H: 1000, left: LOGICAL_LEFT, right: LOGICAL_RIGHT,
    stage: { x: 0, y: 0, w: 1000, h: 1000 },
    cx: 500, groundY: rig.RIG.groundY,
    pulse: TL.crossingPulse(t), seam: TL.seamAt(t),
    ...extra,
  };
}
function clamp01(u) { return u < 0 ? 0 : u > 1 ? 1 : u; }

function sceneFor(seg) {
  const sc = SCENES[seg.id];
  if (!sc) throw new Error('场景未载入: ' + seg.id + '（' + MISSING.join(', ') + '）');
  return sc;
}

function withCamera(ctx, zoom, drawFn) {
  // 基准：1920×1080，逻辑 (x,y) → 像素 ((x − VIEW_LEFT)×1.08, y×1.08)
  // 绕屏幕中心 (逻辑 500, 500 → 像素 960, 540) 缩放。
  const s = SCALE * zoom;
  const e = 960 * (1 - zoom), f = 540 * (1 - zoom);
  ctx.save();
  ctx.setTransform(s, 0, 0, s, e, f);
  ctx.translate(-LOGICAL_LEFT, 0);
  try { drawFn(ctx); } finally { ctx.restore(); }
}

/**
 * 绘制一个时代版块（世界层整体平移 dx，鹈鹕用 pose 位移抵消以保持屏幕居中），
 * 并按屏幕逻辑坐标 [x0,x1] 裁剪。local 为该版块在 env 中的本地时间（相邻版块进场前/退场后钳制在 0/6）。
 */
function drawEraPanel(g, t, index, dx, x0, x1, local) {
  if (x1 <= x0) return;
  const era = TL.ERAS[index];
  if (!era) return;
  g.save();
  g.beginPath(); g.rect(x0, -40, x1 - x0, 1080); g.clip();
  g.translate(dx, 0);
  rig.setPoseShiftX(-dx);
  try {
    const loc = local === undefined ? Math.max(0, Math.min(6, t - era.start)) : local;
    const env = makeEnv(t, era, {
      local: loc, phase: phaseOf('era', loc), progress: clamp01(loc / 6),
      scrollDx: dx, scroll: { dx, index, tau: t - era.start, speed: TL.SCROLL_SPEED },
    });
    sceneFor(era).render(g, t, env);
  } finally {
    rig.setPoseShiftX(0);
    g.restore();
  }
}

/** 绘制 Intro / Outro 特殊整屏段落（不参与卷轴平移），按屏幕逻辑坐标 [x0,x1] 裁剪。 */
function drawSpecial(g, t, id, x0, x1, localOverride = undefined) {
  if (x1 <= x0) return;
  const seg = id === 'intro' ? TL.INTRO_META : TL.OUTRO_META;
  g.save();
  g.beginPath(); g.rect(x0, -40, x1 - x0, 1080); g.clip();
  rig.setPoseShiftX(0);
  try {
    const local = localOverride === undefined ? t - seg.start : localOverride;
    const env = makeEnv(t, seg, { local, phase: phaseOf(id, local), progress: clamp01(local / 6) });
    sceneFor(seg).render(g, t, env);
  } finally {
    rig.setPoseShiftX(0);
    g.restore();
  }
}

/** 只渲染一个版块（预览用，不带卷轴滚动、裁剪与镜头推近）。local 为版块本地时间。 */
export function renderPreview(ctx, sceneId, local = 1.0) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, PIXEL_W, PIXEL_H);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, PIXEL_W, PIXEL_H);
  let seg;
  if (sceneId === 'intro') seg = TL.INTRO_META;
  else if (sceneId === 'outro') seg = TL.OUTRO_META;
  else seg = TL.ERAS.find(e => e.id === sceneId) || TL.ERAS.find(e => e.id.startsWith(sceneId));
  if (!seg) { ctx.restore(); throw new Error('未知版块: ' + sceneId); }
  const t = seg.start + local;
  const sc = sceneFor(seg);
  rig.setPoseShiftX(0);
  withCamera(ctx, 1, (g) => {
    const env = makeEnv(t, seg, { preview: true, seam: null, pulse: 0 });
    try { sc.render(g, t, env); } finally { rig.setPoseShiftX(0); }
  });
  ctx.restore();
  return t;
}

/** 渲染主画面。ctx 应为 1920×1080 画布的 2D context。 */
export function renderAt(ctx, t) {
  t = Math.max(0, Math.min(TL.DURATION, t));
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, PIXEL_W, PIXEL_H);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, PIXEL_W, PIXEL_H);
  ctx.restore();

  const zoom = 1 + 0.038 * TL.crossingPulse(t, 0.24);
  withCamera(ctx, zoom, (g) => {
    rig.setPoseShiftX(0);
    const W = LOGICAL_W, v = TL.SCROLL_SPEED;
    if (t < TL.INTRO_END) {
      if (t >= TL.INTRO_END - 0.45) {
        // Intro → 版块 1：强拍前 0.45s 画框从左缘外框入，观者随鹈鹕穿入第 1 版块
        const xB = TL.STAGE_X + (TL.INTRO_END - t) * TL.SEAM_SPEED;
        drawSpecial(g, t, 'intro', LOGICAL_LEFT - 20, xB);
        drawEraPanel(g, t, 0, TL.panelShiftX(0, t), xB, LOGICAL_RIGHT + 20, 0);
        drawSeamFrame(g, xB, t, { T: TL.INTRO_END, boundary: 0 });
      } else {
        drawSpecial(g, t, 'intro', LOGICAL_LEFT - 20, LOGICAL_RIGHT + 20);
      }
      return;
    }
    if (t >= TL.OUTRO_START) {
      if (t < TL.OUTRO_START + 0.45) {
        // 最后一拍：s21 的右半版块随画框快速退场，Outro 展墙从右侧进入并完成交接
        const xB = TL.STAGE_X - (t - TL.OUTRO_START) * TL.SEAM_SPEED;
        drawEraPanel(g, t, TL.ERA_COUNT - 1, -TL.PANEL_WIDTH / 2, LOGICAL_LEFT - 20, xB, 6);
        drawSpecial(g, t, 'outro', xB, LOGICAL_RIGHT + 20);
        drawSeamFrame(g, xB, t, { T: TL.OUTRO_START, boundary: TL.ERA_COUNT });
      } else {
        drawSpecial(g, t, 'outro', LOGICAL_LEFT - 20, LOGICAL_RIGHT + 20);
      }
      return;
    }
    const i = Math.min(TL.ERA_COUNT - 1, Math.max(0, Math.floor((t - TL.INTRO_END) / TL.ERA_LEN)));
    const era = TL.ERAS[i];
    const tau = t - era.start;
    let splitX;
    let seamProps;
    if (tau < 3) {
      // 镜头刚进入版块 i：左侧旧版块（或 Intro）从屏幕左半退出，右侧新版块 i 填满
      splitX = TL.STAGE_X - v * tau;
      if (i === 0) drawSpecial(g, t, 'intro', LOGICAL_LEFT - 20, splitX);
      else drawEraPanel(g, t, i - 1, TL.panelShiftX(i - 1, t), LOGICAL_LEFT - 20, splitX, 6);
      drawEraPanel(g, t, i, TL.panelShiftX(i, t), splitX, LOGICAL_RIGHT + 20, clamp01(tau / 6) * 6);
      seamProps = { T: 5 + 6 * i, boundary: i };
    } else {
      // 版块 i 即将离开：下一版块（或 Outro）从右侧滑入，画框在 T=5+6(i+1) 抵达中心
      splitX = TL.STAGE_X + W - v * tau;
      drawEraPanel(g, t, i, TL.panelShiftX(i, t), LOGICAL_LEFT - 20, splitX, clamp01(tau / 6) * 6);
      if (i === TL.ERA_COUNT - 1) drawSpecial(g, t, 'outro', splitX, LOGICAL_RIGHT + 20);
      else drawEraPanel(g, t, i + 1, TL.panelShiftX(i + 1, t), splitX, LOGICAL_RIGHT + 20, 0);
      seamProps = { T: 5 + 6 * (i + 1), boundary: i + 1 };
    }
    if (t > 94.5 && t < 95.8 && Number.isFinite(splitX)) {
      // 15→16 通电叠加：把本帧真实的分隔线 splitX 交给叠加层，由 drawElectrifyOverlay 自己
      // 先 clip 到右侧（s16 一侧）再落笔，绿色轮廓/辉光/扫描线绝不越过画框染到左侧 s15。
      // 94.5–95.0：era15 τ≥3，splitX = 500+W−vτ；95.0–95.8：era16 τ<3，splitX = 500−vτ。
      rig.setPoseShiftX(0);
      drawElectrifyOverlay(g, t, splitX);
    }
    if (seamProps) drawSeamFrame(g, splitX, t, seamProps);
  });
  rig.setPoseShiftX(0);
}

export default { renderAt, renderPreview, loadScenes, SCENES, SCENE_IDS, MISSING };