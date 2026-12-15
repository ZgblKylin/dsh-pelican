#!/usr/bin/env node
// 纯 Node 校验共享 IK 骨架：无 NaN、腿段长度、脚掌与踏板对位、曲柄对称、周期姿势一致。
import { computePose, RIG } from '../src/rig/rig.js';
import * as TL from '../src/beat/timeline.js';
let maxErr = 0, minReach = 1e9, maxReach = 0;
for (let i = 0; i <= 1430; i++) {
  const t = i / 10;
  const p = computePose(t);
  const vals = [p.bike.rearHub.x, p.bike.frontHub.x, p.bike.bb.x, p.body.center.x, p.head.center.x, p.head.billTip.x, p.wings.near.elbow.x, p.wings.far.elbow.x, p.legs.near.knee.x, p.legs.near.knee.y, p.legs.far.knee.x, p.legs.far.knee.y];
  if (vals.some(v => !Number.isFinite(v))) throw new Error('NaN at t=' + t);
  for (const side of ['near', 'far']) {
    const l = p.legs[side];
    const e1 = Math.abs(Math.hypot(l.knee.x - l.hip.x, l.knee.y - l.hip.y) - RIG.legUpper);
    const e2 = Math.abs(Math.hypot(l.foot.x - l.knee.x, l.foot.y - l.knee.y) - RIG.legLower);
    maxErr = Math.max(maxErr, e1, e2);
    const pedal = side === 'near' ? p.bike.pedalNear : p.bike.pedalFar;
    const d = Math.hypot(l.foot.x - (pedal.x + 1), l.foot.y - (pedal.y - 6));
    if (d > 0.01) throw new Error('foot not aligned ' + side + ' t=' + t + ' d=' + d);
    maxReach = Math.max(maxReach, Math.hypot(l.foot.x - l.hip.x, l.foot.y - l.hip.y));
    minReach = Math.min(minReach, Math.hypot(l.foot.x - l.hip.x, l.foot.y - l.hip.y));
  }
}
console.log('pose OK; max segment error', maxErr.toFixed(6), 'reach min/max', minReach.toFixed(1), maxReach.toFixed(1), 'sum', RIG.legUpper + RIG.legLower);
// crank opposite
const p = computePose(5.37);
const mx = (p.bike.pedalNear.x + p.bike.pedalFar.x) / 2 - p.bike.bb.x, my = (p.bike.pedalNear.y + p.bike.pedalFar.y) / 2 - p.bike.bb.y;
console.log('pedal midpoint offset', mx.toFixed(4), my.toFixed(4));
// boundary symmetry
const a = computePose(11.0), b = computePose(5.0);
console.log('periodic crank pose equal:', Math.abs(a.legs.near.knee.x - b.legs.near.knee.x) < 1e-9, 'crank near equal:', Math.abs(a.bike.pedalNear.x - b.bike.pedalNear.x) < 1e-9);
console.log('timeline ERAS', TL.ERAS.length, 'boundaries', TL.BOUNDARIES.join(','));
console.log('seam at 11:', TL.seamAt(11).x, 'at 10.55:', TL.seamAt(10.55).x.toFixed(2), 'at 11.45:', TL.seamAt(11.45).x.toFixed(2));