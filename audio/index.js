/**
 * 《鹈鹕测试》程序配乐 · 公共入口。
 *
 * 浏览器 / 播放器：import { createAudioEngine } from './audio/index.js'
 * 离线渲染 / 测试：  import { renderOfflineAudio, audioBufferToWav } from './audio/index.js'
 */

export { createAudioEngine, prepareAudioEngine } from './engine.js';
export {
  renderOfflineAudio,
  finalizeBuffer,
  analyzeAudioBuffer,
  DEFAULT_SAMPLE_RATE,
  DEFAULT_CEILING,
} from './render.js';
export { audioBufferToWav, parseWavHeader } from './wav.js';
export {
  getScoreManifest,
  THEME_BARS,
  THEME_KEY,
  THEME_NAME,
  CHORD_SEGMENTS,
} from './score.js';
export {
  renderVaporSource,
  scheduleVaporwave,
  describeVaporTape,
  VAPOR_META,
  VAPOR_SOURCE_BPM,
  VAPOR_SLOW_RATE,
  VAPOR_CHORDS,
  VAPOR_SOURCE_BARS,
} from './vaporwave.js';
