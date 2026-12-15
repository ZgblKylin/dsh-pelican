/**
 * 核心鹈鹕 × 自行车参数化骨架入口。
 *
 * 主要 API：
 *   createRig() → { computePose(t), setPoseShiftX(dx), getPose(), renderAt(ctx, t, options?) }
 *   RIG / SCROLL_SPEED 等常量、computePose(t)、solveTwoBoneIK(...)
 *   drawCoreScene(ctx, pose, { debug, showRoad })、drawDebugOverlay(ctx, pose)
 * 所有导出均为原生 ESM，无外部依赖，不读取 DOM、图片或字体文件。
 */

import { computePose } from './pose.js';
import { drawCoreScene } from './draw-scene.js';
import { drawDebugOverlay, paintDebugOverlay } from './draw-debug.js';
import { drawBike, drawBikeMain, drawFarCrank, drawNearCrank } from './draw-bike.js';
import { drawLeg, drawPelican, drawPelicanBody, drawWing } from './draw-pelican.js';
import { solveTwoBoneIK } from './ik.js';

export * from './constants.js';
export {
  computePose, solveTwoBoneIK, drawCoreScene, drawDebugOverlay, paintDebugOverlay,
  drawBike, drawBikeMain, drawFarCrank, drawNearCrank, drawPelican, drawPelicanBody, drawLeg, drawWing,
};

/**
 * 把 pose 中所有带数值 x/y 的对象（包括带半径、角度等额外字段的点）平移 dx。
 * 共享引用点通过 WeakSet 去重，只平移一次；角度与标量保持不变。
 */
export function shiftPosePoints(pose, dx) {
  if (typeof dx !== 'number' || !Number.isFinite(dx)) {
    throw new TypeError('setPoseShiftX(dx) 需要有限数值位移');
  }
  if (!pose || dx === 0) return;
  const shifted = new WeakSet();
  const visited = new WeakSet();
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i += 1) visit(node[i]);
      return;
    }
    if (visited.has(node)) return;
    visited.add(node);
    if (typeof node.x === 'number' && typeof node.y === 'number' && !shifted.has(node)) {
      if (Number.isFinite(node.x) && Number.isFinite(node.y)) {
        shifted.add(node);
        node.x += dx;
      }
    }
    for (const key of Object.keys(node)) {
      const value = node[key];
      if (value && typeof value === 'object') visit(value);
    }
  };
  visit(pose);
}

/**
 * 创建有状态的 rig 封装：持有最近一次 computePose 的姿势，供舞台按 dx 平移。
 * computePose 每次都返回全新的未平移姿势；渲染结果只取决于 t 与选项。
 */
export function createRig(options = {}) {
  let currentPose = null;
  return {
    computePose(t) {
      currentPose = computePose(t);
      return currentPose;
    },
    setPoseShiftX(dx) {
      if (typeof dx !== 'number' || !Number.isFinite(dx)) {
        throw new TypeError('setPoseShiftX(dx) 需要有限数值位移');
      }
      if (currentPose && dx !== 0) shiftPosePoints(currentPose, dx);
      return currentPose;
    },
    getPose() {
      return currentPose;
    },
    renderAt(ctx, t, renderOptions = {}) {
      currentPose = computePose(t);
      drawCoreScene(ctx, currentPose, renderOptions);
      return currentPose;
    },
  };
}
