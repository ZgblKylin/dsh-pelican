/**
 * 《鹈鹕测试》主舞台：1920×1080 输出映射、长卷卷轴、过框分隔线裁剪与灯光轻推。
 *
 * renderAt(ctx, t) 只依赖 t；每次调用都重新计算版块层、姿势与裁剪，不保存跨帧状态。
 * 舞台按「底层全屏 + 右侧严格 clip」叠加相邻两幅画面。
 *
 * 场景在舞台已经 translate(dx, 0) 的 ctx 中绘制：
 *   env.pose        computePose(t) 经 setPoseShiftX(-dx) 平移后的舞台世界坐标，直接按此坐标绘制即落在屏幕居中位置。
 *   env.screenPose  computePose(t) 的原始居中姿势（未平移），供 withScreenSpace 等撤销舞台平移的屏幕逻辑层使用。
 *   env.heroWorld   英雄锚点在当前世界层坐标中的位置 (500 - dx, 842)。
 *   env.heroScreen  英雄锚点在屏幕逻辑坐标中的位置，恒为 (500, 842)。
 */

import { createRig, SCALE, VIEW_OFFSET_X } from '../rig/index.js';
import * as introScene from '../scenes/intro.js';
import * as outroScene from '../scenes/outro.js';
import { PANEL_SCENES, getPanelScene } from '../scenes/panels.js';
import {
  DURATION,
  PANEL_START,
  PANEL_DURATION,
  PANEL_COUNT,
  OUTRO_START,
  PANEL_WIDTH,
  VIEW_LEFT,
  VIEW_RIGHT,
  VIEW_CENTER_X,
  GROUND_Y,
  SCROLL_SPEED,
  VIEW,
  GAG,
  PANELS,
  FILM_CUES,
  BEAT,
  getPanelByTime,
} from '../beat/timeline.js';

export const OUTPUT_WIDTH = 1920;
export const OUTPUT_HEIGHT = 1080;
export const OUTPUT_SCALE = SCALE;
export const LOGICAL_HEIGHT = 1000;

/** 过框轻推镜头：过框时刻放大 1.018 倍，±0.42 s 内平滑回落到 1。 */
export const CAMERA_PUSH = 0.018;
export const CAMERA_PUSH_WINDOW = 0.42;

/** 过框时刻（全局秒）：5 + 6k，k = 0..21。 */
const CROSSING_TIMES = FILM_CUES.bells;

/** 英雄锚点在屏幕逻辑坐标中的固定位置。 */
const HERO_SCREEN = Object.freeze({ x: VIEW_CENTER_X, y: GROUND_Y });

function normalizeTime(t) {
  if (typeof t !== 'number' || !Number.isFinite(t)) {
    throw new TypeError('renderAt(ctx, t) 需要有限数值时间');
  }
  if (t <= 0) return 0;
  if (t >= DURATION) return DURATION;
  return t;
}

/** 某时刻围绕英雄锚点 (500, 842) 的全局镜头放大倍率，与细分隔线无关。 */
export function getCameraZoom(t) {
  const time = normalizeTime(t);
  let strength = 0;
  for (let i = 0; i < CROSSING_TIMES.length; i += 1) {
    const d = Math.abs(time - CROSSING_TIMES[i]);
    if (d >= CAMERA_PUSH_WINDOW) continue;
    const u = 1 - d / CAMERA_PUSH_WINDOW;
    const s = u * u * (3 - 2 * u);
    if (s > strength) strength = s;
  }
  return 1 + CAMERA_PUSH * strength;
}

function panelLayer(index, local) {
  const dx = SCROLL_SPEED * (3 - local);
  return {
    kind: 'panel',
    index,
    slug: PANELS[index].slug,
    local,
    dx,
    clip: null,
  };
}

function introLayer(local) {
  return { kind: 'intro', index: null, slug: 'intro', local, dx: 0, clip: null };
}

function outroLayer(local) {
  return { kind: 'outro', index: null, slug: 'outro', local, dx: 0, clip: null };
}

function clipRight(layer, splitX) {
  return { ...layer, clip: { x0: splitX, x1: VIEW_RIGHT } };
}

/**
 * 返回 t 时刻的舞台分镜描述（纯数据，便于验证与 QA）：
 *   { t, zoom, phase, splitX, layers: [{ kind, index, slug, local, dx, clip }] }
 * layers 按绘制顺序排列；clip 非空表示只允许绘制逻辑坐标 x ∈ [clip.x0, clip.x1]。
 */
export function getStageFrame(t) {
  const time = normalizeTime(t);
  const zoom = getCameraZoom(time);

  if (time < 2) {
    return { t: time, zoom, phase: 'intro', splitX: null, layers: [introLayer(time)] };
  }

  if (time < PANEL_START) {
    const splitX = VIEW_RIGHT - SCROLL_SPEED * (time - 2);
    const current = clipRight(panelLayer(0, time - PANEL_START), splitX);
    return {
      t: time,
      zoom,
      phase: 'intro-to-panel',
      splitX,
      layers: [introLayer(time), current],
    };
  }

  if (time < OUTRO_START) {
    const k = Math.min(PANEL_COUNT - 1, Math.floor((time - PANEL_START) / PANEL_DURATION));
    const L = time - (PANEL_START + PANEL_DURATION * k);

    if (L < 3) {
      const splitX = VIEW_CENTER_X - SCROLL_SPEED * L;
      const previous = k === 0 ? introLayer(time) : panelLayer(k - 1, time - PANELS[k - 1].start);
      const current = clipRight(panelLayer(k, L), splitX);
      return { t: time, zoom, phase: 'panels', splitX, layers: [previous, current] };
    }

    const splitX = VIEW_RIGHT - SCROLL_SPEED * (L - 3);
    const current = panelLayer(k, L);
    const next = k === PANEL_COUNT - 1
      ? outroLayer(time - OUTRO_START)
      : panelLayer(k + 1, time - PANELS[k + 1].start);
    return { t: time, zoom, phase: 'panels', splitX, layers: [current, clipRight(next, splitX)] };
  }

  if (time < OUTRO_START + 3) {
    const splitX = VIEW_CENTER_X - SCROLL_SPEED * (time - OUTRO_START);
    const last = panelLayer(PANEL_COUNT - 1, time - PANELS[PANEL_COUNT - 1].start);
    const outro = clipRight(outroLayer(time - OUTRO_START), splitX);
    return { t: time, zoom, phase: 'panel-21-to-outro', splitX, layers: [last, outro] };
  }

  return { t: time, zoom, phase: 'outro', splitX: null, layers: [outroLayer(time - OUTRO_START)] };
}

function resolveScene(layer) {
  if (layer.kind === 'intro') return introScene;
  if (layer.kind === 'outro') return outroScene;
  const scene = getPanelScene(layer.index);
  if (!scene) throw new Error('未登记的版块场景: index ' + layer.index);
  return scene;
}

function buildEnv(layer, time) {
  const rig = createRig();
  // setPoseShiftX 会原地平移 rig 当前的 pose，因此先单独保留一份未平移的居中结果。
  const screenPose = rig.computePose(time);
  const pose = rig.computePose(time);
  rig.setPoseShiftX(-layer.dx);
  const panel = layer.kind === 'panel' ? PANELS[layer.index] : null;
  return {
    t: time,
    local: layer.local,
    dx: layer.dx,
    scrollDx: layer.dx,
    pose,
    screenPose,
    heroWorld: { x: VIEW_CENTER_X - layer.dx, y: GROUND_Y },
    heroScreen: HERO_SCREEN,
    rig,
    panel,
    index: layer.index,
    view: VIEW,
    gag: GAG,
    highlight: panel ? panel.highlight : GAG,
    cues: FILM_CUES,
    kind: layer.kind,
    slug: layer.slug,
  };
}

function drawLayer(ctx, layer, time, zoom) {
  const scene = resolveScene(layer);
  if (typeof scene.renderAt !== 'function') {
    throw new TypeError('场景 ' + layer.slug + ' 缺少 renderAt(ctx, env)');
  }
  if (layer.clip && layer.clip.x1 <= layer.clip.x0) return; // 零宽揭示区无需绘制
  const env = buildEnv(layer, time);

  ctx.save();
  try {
    if (layer.clip) {
      // 裁剪在未缩放的逻辑坐标中完成，分隔线不随轻推镜头漂移。
      ctx.beginPath();
      ctx.rect(layer.clip.x0, 0, layer.clip.x1 - layer.clip.x0, LOGICAL_HEIGHT);
      ctx.clip();
    }
    if (zoom !== 1) {
      ctx.translate(VIEW_CENTER_X, GROUND_Y);
      ctx.scale(zoom, zoom);
      ctx.translate(-VIEW_CENTER_X, -GROUND_Y);
    }
    ctx.translate(layer.dx, 0);
    scene.renderAt(ctx, env);
  } finally {
    ctx.restore();
  }
}

/**
 * 渲染 t 时刻的 1920×1080 完整画面。会重置 transform 并填黑，绘制完成后恢复调用前的 ctx 状态。
 */
export function renderAt(ctx, t) {
  if (!ctx || typeof ctx.save !== 'function' || typeof ctx.fillRect !== 'function') {
    throw new TypeError('renderAt(ctx, t) 需要 CanvasRenderingContext2D');
  }
  const frame = getStageFrame(t);

  ctx.save();
  try {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, OUTPUT_WIDTH, OUTPUT_HEIGHT);
    // 逻辑画幅 1777.78×1000 经 1.08 倍缩放后恰好铺满 1920×1080。
    ctx.setTransform(OUTPUT_SCALE, 0, 0, OUTPUT_SCALE, VIEW_OFFSET_X * OUTPUT_SCALE, 0);
    for (let i = 0; i < frame.layers.length; i += 1) {
      drawLayer(ctx, frame.layers[i], frame.t, frame.zoom);
    }
  } finally {
    ctx.restore();
  }
  return frame;
}

// ---------------------------------------------------------------------------
// 离屏定格缩略图（供 Outro 展墙使用）
// ---------------------------------------------------------------------------

export const STILL_WIDTH = 480;
export const STILL_HEIGHT = 270;

const stillCache = new Map();

function resolvePanel(panelSlug) {
  if (typeof panelSlug === 'number' && Number.isInteger(panelSlug)) {
    return PANELS[panelSlug] || null;
  }
  if (typeof panelSlug === 'string') {
    for (let i = 0; i < PANELS.length; i += 1) {
      if (PANELS[i].slug === panelSlug || PANELS[i].id === panelSlug) return PANELS[i];
    }
    return null;
  }
  if (panelSlug && typeof panelSlug === 'object') {
    for (let i = 0; i < PANELS.length; i += 1) {
      if (PANELS[i].slug === panelSlug.slug || PANELS[i].slug === panelSlug.id) return PANELS[i];
    }
  }
  return null;
}

function createStillCanvas(width, height) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(width, height);
  }
  return null;
}

/**
 * 渲染单个版块的居中定格缩略图。
 *
 * 与舞台中该版块居中时（dx = 0）的构图一致：场景收到 local 指定的时刻与居中 pose（env.pose 与 env.screenPose
 * 均为未平移的居中值，heroWorld 与 heroScreen 同为 (500, 842)），全局时间取版块起点 + local，踏板相位仍与成片一致。
 * local 缺省时使用 panel.stillLocal。浏览器中返回可 drawImage 的 canvas（同参数命中缓存，调用方只读）；无 DOM 时返回 null。
 */
export function renderPanelStill(panelSlug, local, width = STILL_WIDTH, height = STILL_HEIGHT) {
  const panel = resolvePanel(panelSlug);
  if (!panel) return null;
  const localTime = typeof local === 'number' && Number.isFinite(local) ? local : panel.stillLocal;
  const w = Math.max(1, Math.round(Number.isFinite(width) ? width : STILL_WIDTH));
  const h = Math.max(1, Math.round(Number.isFinite(height) ? height : STILL_HEIGHT));
  const key = panel.slug + '|' + localTime + '|' + w + 'x' + h;
  const cached = stillCache.get(key);
  if (cached) return cached;

  const scene = getPanelScene(panel.index) || PANEL_SCENES[panel.index];
  if (!scene || typeof scene.renderAt !== 'function') return null;
  const canvas = createStillCanvas(w, h);
  if (!canvas) return null;
  const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!ctx) return null;

  const time = panel.start + localTime;
  const rig = createRig();
  const screenPose = rig.computePose(time);
  const pose = rig.computePose(time);
  const env = {
    t: time,
    local: localTime,
    dx: 0,
    scrollDx: 0,
    pose,
    screenPose,
    heroWorld: { x: VIEW_CENTER_X, y: GROUND_Y },
    heroScreen: HERO_SCREEN,
    rig,
    panel,
    index: panel.index,
    view: VIEW,
    gag: GAG,
    highlight: panel.highlight,
    cues: FILM_CUES,
    kind: 'panel',
    slug: panel.slug,
  };

  const sx = w / PANEL_WIDTH;
  const sy = h / LOGICAL_HEIGHT;
  ctx.save();
  try {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(sx, 0, 0, sy, -VIEW_LEFT * sx, 0);
    ctx.beginPath();
    ctx.rect(VIEW_LEFT, 0, PANEL_WIDTH, LOGICAL_HEIGHT);
    ctx.clip();
    scene.renderAt(ctx, env);
  } finally {
    ctx.restore();
  }
  stillCache.set(key, canvas);
  return canvas;
}

/** 清空定格缩略图缓存（测试或显存回收时使用）。 */
export function clearPanelStillCache() {
  stillCache.clear();
}

export { introScene, outroScene };
