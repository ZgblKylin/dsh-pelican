/**
 * 核心骨架的共享常量。所有坐标处于 1000 逻辑单位高的舞台坐标系，
 * 输出时经 SCALE 与 VIEW_OFFSET_X 映射到 1920×1080。
 */

import { TAU } from '../kit/math.js';

export const SCALE = 1.08;
export const LOGICAL_HEIGHT = 1000;
export const LOGICAL_WIDTH = 1777.78;
export const PANEL_WIDTH = 1777.78;
export const VIEW_OFFSET_X = 388.89;
export const GROUND_Y = 842;
export const HERO_X = 500;

/** 卷轴速度：每个 6 秒版块推进一个 PANEL_WIDTH。 */
export const SCROLL_SPEED = PANEL_WIDTH / 6;

export const WHEEL_RADIUS = 118;
export const REAR_HUB_X = 325;
export const FRONT_HUB_X = 675;
export const WHEELBASE = FRONT_HUB_X - REAR_HUB_X;

/** 车轮顺时针角速度；无打滑条件为 ω = v / R。 */
export const WHEEL_OMEGA = SCROLL_SPEED / WHEEL_RADIUS;
export const WHEEL_PERIOD = TAU / WHEEL_OMEGA;

export const CRANK_RADIUS = 40;
export const CRANK_PERIOD = 1;
export const CRANK_OFFSET = -0.45;
export const WHEEL_OFFSET = 0.22;
export const CRANK_TURNS_PER_SECOND = 1;
export const SPOKE_COUNT = 16;

export const CHAINRING_RADIUS = 34;
export const CHAINRING_TEETH = 36;
export const COG_RADIUS = 14;
export const COG_TEETH = 16;
export const PEDAL_WIDTH = 50;
export const PEDAL_THICKNESS = 8;

export const BOB_AMPLITUDE = 1.25;
export const BOB_PHASE = 0.6;
export const BOB_PERIOD = 1;

export const THIGH_LENGTH = 110;
export const SHANK_LENGTH = 132;
export const ANKLE_OFFSET_X = -9;
export const ANKLE_OFFSET_Y = -26;
export const LEG_BEND = 1;

/** 自行车与鹈鹕关节的基准坐标（起伏 bob 之前的逻辑坐标）。 */
export const RIG = Object.freeze({
  anchor: Object.freeze({ x: HERO_X, y: GROUND_Y }),
  anchorX: HERO_X,
  groundY: GROUND_Y,
  wheelbase: WHEELBASE,
  rearHubX: REAR_HUB_X,
  frontHubX: FRONT_HUB_X,
  rearHubY: GROUND_Y - WHEEL_RADIUS,
  frontHubY: GROUND_Y - WHEEL_RADIUS,
  wheelRadius: WHEEL_RADIUS,
  wheelAngularSpeed: WHEEL_OMEGA,
  omega: WHEEL_OMEGA,
  wheelPeriod: WHEEL_PERIOD,
  spokeCount: SPOKE_COUNT,
  crankRadius: CRANK_RADIUS,
  crankPeriod: CRANK_PERIOD,
  crankOffset: CRANK_OFFSET,
  wheelOffset: WHEEL_OFFSET,
  chainringRadius: CHAINRING_RADIUS,
  chainringTeeth: CHAINRING_TEETH,
  cogRadius: COG_RADIUS,
  cogTeeth: COG_TEETH,
  pedalWidth: PEDAL_WIDTH,
  pedalThickness: PEDAL_THICKNESS,
  bobAmplitude: BOB_AMPLITUDE,
  bobPeriod: BOB_PERIOD,
  bobPhase: BOB_PHASE,
  legs: Object.freeze({
    thigh: THIGH_LENGTH,
    shank: SHANK_LENGTH,
    ankleOffsetX: ANKLE_OFFSET_X,
    ankleOffsetY: ANKLE_OFFSET_Y,
    bend: LEG_BEND,
    hipNearX: 444,
    hipNearY: 526,
    hipFarX: 460,
    hipFarY: 524,
  }),
  frameBase: Object.freeze({
    bbX: 470,
    bbY: 748,
    seatClusterX: 426,
    seatClusterY: 592,
    seatPostTopX: 416,
    seatPostTopY: 557,
    headTopX: 610,
    headTopY: 536,
    headBottomX: 634,
    headBottomY: 598,
    topTubeFrontX: 615,
    topTubeFrontY: 552,
    downTubeFrontX: 630,
    downTubeFrontY: 589,
    steerTopX: 610,
    steerTopY: 522,
    stemClampX: 642,
    stemClampY: 512,
  }),
});
