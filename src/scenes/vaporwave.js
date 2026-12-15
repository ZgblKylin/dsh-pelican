/**
 * 版块 19 · 蒸汽波 / Vaporwave（2010s）
 *
 * 粉紫→品红→落日橙的夜幕、横条镂空的复古大日轮、紫青线框山脉、低多边形棕榈树剪影、
 * 悬浮棋盘格、古典大理石胸像与无限透视霓虹网格地面；镀铬霓虹的鹈鹕与单车。
 *
 * 时代小梗：严肃的大理石胸像「静观其变」目送鹈鹕骑过；第 2 小节 local 3.0–4.0 磁带跳针，
 * 画面按 FILM_CUES.vaporwave 的 0.25s 周期循环抽帧 4 次（英雄姿势用 computePose(panel.start + drawLocal)
 * 重新求解并按舞台 dx 平移），local=4 恢复真实时间；进入 0–0.8s 与离开 5.5–6.0s 有 VHS 减速/加速
 * 颤抖与拖影，全部在边界归零，保证过框接缝与标准居中构图。
 *
 * 纯函数 renderAt(ctx, env)：世界层在舞台 translate(dx,0) 下按居中版块坐标绘制（1.0× 卷走），
 * 远景（星/日/山/假名）以 0.45 视差；地面霓虹网格在屏幕空间围绕居中灭点绘制、格线相位由 dxDraw 驱动，
 * 主标题/OSD/扫描线等位于 withScreenSpace 屏幕固定层。
 */

import { computePose, shiftPosePoints, SCROLL_SPEED } from '../rig/index.js';
import { clamp, seededRandom, hashSeed } from '../kit/index.js';
import { drawVaporSky, drawVaporFar, drawVaporGround, drawVaporMid } from './vaporwave-world.js';
import { drawVaporwaveHero } from './vaporwave-hero.js';
import { drawVaporOverlay, drawVaporTitle } from './vaporwave-ui.js';

export const meta = {
  id: 'vaporwave',
  titleZh: '蒸汽波',
  titleEn: 'Vaporwave',
  era: '2010s',
};

function makeTears(key) {
  const rnd = seededRandom(hashSeed('vapor-tear-' + key));
  const arr = [];
  for (let i = 0; i < 5; i += 1) {
    arr.push({
      y: 40 + rnd() * 850,
      h: 3 + rnd() * 16,
      dx: (rnd() * 2 - 1) * 42,
      strength: 0.55 + rnd() * 0.45,
    });
  }
  return arr;
}

function buildState(env) {
  const local = Number.isFinite(env.local) ? env.local : 3;
  const start = env.panel && Number.isFinite(env.panel.start) ? env.panel.start : 113;
  const t = Number.isFinite(env.t) ? env.t : start + local;
  const dx = Number.isFinite(env.dx) ? env.dx : (Number.isFinite(env.scrollDx) ? env.scrollDx : 0);
  const cue = env.cues && env.cues.vaporwave && env.cues.vaporwave.local ? env.cues.vaporwave.local : {};
  const loopStart = Number.isFinite(cue.loopStart) ? cue.loopStart : 3;
  const loopEnd = Number.isFinite(cue.loopEnd) ? cue.loopEnd : 4;
  const loopPeriod = Number.isFinite(cue.loopPeriod) ? cue.loopPeriod : 0.25;
  const loopActive = local >= loopStart && local < loopEnd;

  let drawLocal = local;
  let loopIndex = -1;
  let loopPhase = 0;
  if (loopActive) {
    const rel = local - loopStart;
    loopIndex = Math.min(3, Math.floor(rel / loopPeriod));
    loopPhase = (rel % loopPeriod) / loopPeriod;
    drawLocal = loopStart + (rel % loopPeriod);
  }
  const loopShift = SCROLL_SPEED * (local - drawLocal);
  const dxDraw = dx + loopShift;
  const tDraw = t + (drawLocal - local);

  let entryEnv = 0;
  if (local >= 0 && local <= 0.8) entryEnv = Math.pow(Math.sin(Math.PI * clamp(local / 0.8, 0, 1)), 1.25);
  let exitEnv = 0;
  if (local >= 5.5 && local <= 6) exitEnv = Math.pow(Math.sin(Math.PI * clamp((local - 5.5) / 0.5, 0, 1)), 1.15);
  const loopPulse = loopActive ? Math.exp(-loopPhase * 11) : 0;
  const intensity = clamp(Math.max(entryEnv * 0.75, exitEnv * 0.9, loopActive ? 0.32 + 0.68 * loopPulse : 0), 0, 1);
  const jitterX = intensity * (Math.sin(local * 83 + 0.6) * 4.4 + Math.sin(local * 173 + 2.1) * 2.1);

  const glitchKey = loopActive ? 'loop-' + loopIndex : entryEnv > 0.02 && entryEnv >= exitEnv ? 'entry' : exitEnv > 0.02 ? 'exit' : 'none';
  const tears = makeTears(glitchKey);

  return {
    local, t, dx, drawLocal, tDraw, tLocal: drawLocal,
    loopActive, loopIndex, loopPhase, loopPulse, loopShift, dxDraw,
    entryEnv, exitEnv, intensity, jitterX, glitchKey, tears,
    heroWorldX: 500 - dxDraw,
  };
}

export function renderAt(ctx, env) {
  if (!ctx || !env) return;
  const state = buildState(env);

  // 主角：正常时段直接用舞台已平移 -dx 的 env.pose；跳针时段按 drawLocal 重新求解并平移 -dx。
  let pose = env.pose || null;
  if (state.loopShift !== 0 || !pose) {
    pose = computePose(state.tDraw);
    shiftPosePoints(pose, -state.dx);
  }

  // ---- 画面（世界 + 英雄），带极小的磁带水平抖动；边界处 jitterX 精确为 0
  ctx.save();
  try {
    ctx.translate(state.jitterX, 0);

    // 世界层：按 drawLocal 对应的卷轴位置（loopShift）绘制；舞台 translate(dx) 仍保留
    ctx.save();
    try {
      ctx.translate(state.loopShift, 0);
      drawVaporSky(ctx);

      // 远景视差 0.45（相对当前 drawLocal 的 dxDraw）
      ctx.save();
      try {
        ctx.translate((0.45 - 1) * state.dxDraw, 0);
        drawVaporFar(ctx, state);
      } finally { ctx.restore(); }

      // 地面透视网格：屏幕坐标（灭点居中），格线相位来自 dxDraw → 1.0× 世界滚动
      ctx.save();
      try {
        ctx.translate(-state.dxDraw, 0);
        drawVaporGround(ctx, state);
      } finally { ctx.restore(); }

      drawVaporMid(ctx, state);
    } finally { ctx.restore(); }

    drawVaporwaveHero(ctx, pose, state);
  } finally {
    ctx.restore();
  }

  // ---- 屏幕固定层：VHS 扫描线 / 撕裂 / OSD / 霓虹标题卡
  withScreenSpaceSafe(ctx, env, (c) => {
    drawVaporOverlay(c, state);
    drawVaporTitle(c, state);
  });
}

function withScreenSpaceSafe(ctx, env, fn) {
  const dx = Number.isFinite(env.dx) ? env.dx : (Number.isFinite(env.scrollDx) ? env.scrollDx : 0);
  ctx.save();
  try {
    ctx.translate(-dx, 0);
    return fn(ctx, env.screenPose || null);
  } finally {
    ctx.restore();
  }
}