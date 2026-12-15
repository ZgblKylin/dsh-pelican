/**
 * 舞台调度：镜头、Canvas clip() 过框无缝裁剪、21 版块与 Intro/Outro 调度。
 * renderAt(ctx, t) 对任意 t 都是确定性的纯函数。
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

/** 只渲染一个版块（预览用，不带裁剪与镜头推近）。local 为版块本地时间。 */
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
  withCamera(ctx, 1, (g) => {
    const env = makeEnv(t, seg, { preview: true, seam: null, pulse: 0 });
    sc.render(g, t, env);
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
  const seam = TL.seamAt(t);
  withCamera(ctx, zoom, (g) => {
    if (seam) {
      const sx = seam.x;
      // 左侧：旧时代
      g.save();
      g.beginPath(); g.rect(LOGICAL_LEFT - 20, -20, sx - (LOGICAL_LEFT - 20), 1040); g.clip();
      const oldSc = sceneFor(seam.old);
      oldSc.render(g, t, makeEnv(t, seam.old, { seam }));
      g.restore();
      // 右侧：新时代
      g.save();
      g.beginPath(); g.rect(sx, -20, LOGICAL_RIGHT + 20 - sx, 1040); g.clip();
      const newSc = sceneFor(seam.new);
      newSc.render(g, t, makeEnv(t, seam.new, { seam }));
      g.restore();
      drawSeamFrame(g, sx, t, seam);
      if (t > 94.5 && t < 95.8) drawElectrifyOverlay(g, t);
    } else {
      const seg = TL.segmentAt(t);
      const sc = sceneFor(seg);
      sc.render(g, t, makeEnv(t, seg, { seam: null }));
    }
  });
}

export default { renderAt, renderPreview, loadScenes, SCENES, SCENE_IDS, MISSING };
