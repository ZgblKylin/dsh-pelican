import { parseQuery } from './config.js';
import { createPreviewController } from './controller.js';
import { initUi } from './ui.js';

const params = parseQuery(window.location.search);
const canvas = document.getElementById('rig-canvas');
const controller = createPreviewController({ canvas, params });
window.__RIG_PREVIEW__ = controller;
initUi({ api: controller, params });
