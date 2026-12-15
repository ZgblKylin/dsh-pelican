import { ERAS } from '../beat/timeline.js';

export const SCENE_IDS = ['intro', ...ERAS.map(e => e.id), 'outro'];
export const SCENES = {};
export const MISSING = [];

/** 动态载入各版块模块；某个版块尚未落盘时不影响其余版块预览。 */
export async function loadScenes() {
  for (const id of SCENE_IDS) {
    try {
      const mod = await import('./' + id + '.js');
      if (mod && mod.default && typeof mod.default.render === 'function') SCENES[id] = mod.default;
      else MISSING.push(id);
    } catch (err) {
      MISSING.push(id);
      try { console.warn('[scenes] ' + id + ' 未载入:', err && err.message); } catch {}
    }
  }
  return SCENES;
}
