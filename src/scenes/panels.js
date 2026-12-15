/**
 * 21 个时代版块场景的静态登记表，顺序与 timeline.PANELS 一一对应。
 * 每个场景模块导出 renderAt(ctx, env)；加载时校验条目数量与时间轴一致。
 */

import { PANELS } from '../beat/timeline.js';
import * as cave from './cave.js';
import * as egypt from './egypt.js';
import * as han from './han.js';
import * as tang from './tang.js';
import * as song from './song.js';
import * as qingming from './qingming.js';
import * as maya from './maya.js';
import * as mughal from './mughal.js';
import * as bada from './bada.js';
import * as wayang from './wayang.js';
import * as ukiyoe from './ukiyoe.js';
import * as vangogh from './vangogh.js';
import * as scream from './scream.js';
import * as bauhaus from './bauhaus.js';
import * as nosferatu from './nosferatu.js';
import * as oscilloscope from './oscilloscope.js';
import * as pixel from './pixel.js';
import * as chat from './chat.js';
import * as vaporwave from './vaporwave.js';
import * as shortvideo from './shortvideo.js';
import * as svg from './svg.js';

/** 以下标 0..20 对应的场景命名空间（每个含 renderAt / 可选 meta）。 */
export const PANEL_SCENES = Object.freeze([
  cave,
  egypt,
  han,
  tang,
  song,
  qingming,
  maya,
  mughal,
  bada,
  wayang,
  ukiyoe,
  vangogh,
  scream,
  bauhaus,
  nosferatu,
  oscilloscope,
  pixel,
  chat,
  vaporwave,
  shortvideo,
  svg,
]);

/** 按 slug 索引的场景命名空间。 */
export const PANEL_SCENE_BY_SLUG = Object.freeze(
  Object.fromEntries(PANELS.map((panel, i) => [panel.slug, PANEL_SCENES[i]])),
);

if (PANEL_SCENES.length !== PANELS.length) {
  throw new Error('panels.js 场景数量与 timeline.PANELS 不一致');
}

/** 按 0-based 下标、slug 或 PANELS 条目取得场景命名空间；找不到返回 null。 */
export function getPanelScene(indexOrSlug) {
  if (typeof indexOrSlug === 'number' && Number.isInteger(indexOrSlug)) return PANEL_SCENES[indexOrSlug] || null;
  if (typeof indexOrSlug === 'string') return PANEL_SCENE_BY_SLUG[indexOrSlug] || null;
  if (indexOrSlug && typeof indexOrSlug === 'object') {
    if (Number.isInteger(indexOrSlug.index)) return PANEL_SCENES[indexOrSlug.index] || null;
    if (typeof indexOrSlug.slug === 'string') return PANEL_SCENE_BY_SLUG[indexOrSlug.slug] || null;
  }
  return null;
}

export default PANEL_SCENES;
