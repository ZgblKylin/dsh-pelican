/**
 * 成片播放页入口：解析查询参数，创建控制器与界面，并挂出自动化接口 window.__PELICAN_FILM__。
 */

import { parseQuery } from './config.js';
import { createFilmController } from './controller.js';
import { initFilmUi } from './ui.js';

const params = parseQuery(window.location.search);
const canvas = document.getElementById('film-canvas');

const controller = createFilmController({
  canvas,
  params,
  loadStage: () => import('../main/index.js'),
  loadTimeline: () => import('../beat/timeline.js')
});

window.__PELICAN_FILM__ = controller;

initFilmUi({ api: controller, params });

window.addEventListener('beforeunload', () => {
  try { controller.dispose(); } catch { /* 页面卸载阶段忽略清理异常 */ }
});

controller.boot().catch((error) => {
  console.warn('[pelican-film] 成片启动未完成：', error && error.message ? error.message : error);
});
