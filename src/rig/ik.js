/**
 * 两段骨骼解析 IK。飞节（中间关节）由弯折方向 bend 选择，
 * bend = 1 时位于 origin→target 连线的顺时针侧，即自上而下的鸟腿落在画面左侧。
 */

import { clamp, distance } from '../kit/math.js';

export function solveTwoBoneIK(origin, target, upperLength, lowerLength, bend = 1) {
  if (!(upperLength > 0) || !(lowerLength > 0)) {
    throw new RangeError('IK 骨段长度必须为正数');
  }
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const rawDistance = Math.hypot(dx, dy);
  const minReach = Math.abs(upperLength - lowerLength) + 1e-6;
  const maxReach = upperLength + lowerLength - 1e-6;
  const reach = clamp(rawDistance, minReach, maxReach);
  const baseAngle = rawDistance > 1e-9 ? Math.atan2(dy, dx) : 0;
  const cosUpper = clamp(
    (upperLength * upperLength + reach * reach - lowerLength * lowerLength) / (2 * upperLength * reach),
    -1,
    1,
  );
  const upperAngle = Math.acos(cosUpper);
  const middleAngle = baseAngle + bend * upperAngle;
  const middle = {
    x: origin.x + Math.cos(middleAngle) * upperLength,
    y: origin.y + Math.sin(middleAngle) * upperLength,
  };
  const reachable = rawDistance >= minReach - 1e-9 && rawDistance <= maxReach + 1e-9;
  const end = reachable
    ? { x: target.x, y: target.y }
    : { x: origin.x + Math.cos(baseAngle) * reach, y: origin.y + Math.sin(baseAngle) * reach };
  const upperActual = distance(origin, middle);
  const lowerActual = distance(middle, end);
  return {
    middle,
    end,
    reach,
    rawDistance,
    reachable,
    bend,
    error: distance(end, target),
    stretchError: Math.abs(upperActual - upperLength) + Math.abs(lowerActual - lowerLength),
    upperLength,
    lowerLength,
    upperAngle: Math.atan2(middle.y - origin.y, middle.x - origin.x),
    lowerAngle: Math.atan2(end.y - middle.y, end.x - middle.x),
  };
}
