/**
 * 成片播放页的共享常量与纯函数：查询参数、时间格式、章节刻度与当前时代文案。
 * 不访问 DOM，也不保存跨调用状态。
 */

export const CANVAS_WIDTH = 1920;
export const CANVAS_HEIGHT = 1080;
export const FPS = 60;
export const FRAME_STEP = 1 / FPS;
export const DURATION_FALLBACK = 143;
export const RECORD_FPS = 60;
export const RECORD_FILENAME = 'pelican-test.webm';

/** MediaRecorder 的候选 MIME，按画质优先排列；最终选择浏览器声明支持的第一项。 */
export const RECORD_MIME_CANDIDATES = Object.freeze([
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm'
]);

/** 时间轴章节色条的低饱和年代色，仅用于界面刻度，不进入成片画面。 */
export const RAIL_COLORS = Object.freeze([
  '#b46a44', '#4f76b8', '#9a978c', '#b9a98e', '#6fa091', '#b08a56', '#b5533f',
  '#3f9a7c', '#8f9591', '#c4903f', '#3f70aa', '#d1a637', '#c95c3c', '#c9463e',
  '#6c8580', '#5fbf6a', '#4fa6c9', '#5f86c4', '#c05aa8', '#e06879', '#59c9c4'
]);

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

const FALSY_FLAGS = new Set(['0', 'false', 'no', 'off']);

export function isTruthyFlag(searchParams, name) {
  if (!searchParams.has(name)) return false;
  return !FALSY_FLAGS.has(String(searchParams.get(name) ?? '').trim().toLowerCase());
}

/**
 * 解析播放页查询参数。
 * t=初始秒数；playing=1/0 控制初始播放；capture=1 只保留画布；muted=1 初始静音；
 * recordSeconds 仅作为自动化测试缩短录制时长的入口。
 */
export function parseQuery(search) {
  const query = new URLSearchParams(search || '');
  const capture = isTruthyFlag(query, 'capture');
  const muted = isTruthyFlag(query, 'muted');
  const rawT = query.has('t') ? String(query.get('t') ?? '').trim() : '';
  const parsedT = rawT === '' ? null : Number(rawT);
  const hasTime = parsedT !== null && Number.isFinite(parsedT);
  const time = hasTime ? Math.max(0, parsedT) : 0;
  let autoplay = false;
  if (query.has('playing')) autoplay = isTruthyFlag(query, 'playing');
  else if (query.has('autoplay')) autoplay = isTruthyFlag(query, 'autoplay');
  const rawRecord = query.get('recordSeconds');
  const parsedRecord = rawRecord === null ? Number.NaN : Number(rawRecord);
  const recordSeconds = Number.isFinite(parsedRecord) && parsedRecord > 0 ? parsedRecord : null;
  return { capture, muted, time, hasTime, autoplay, recordSeconds };
}

/** mm:ss.mmm 时间读数。 */
export function formatClock(seconds) {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const totalMs = Math.floor(safe * 1000 + 1e-6);
  const minutes = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return String(minutes).padStart(2, '0') + ':' + String(secs).padStart(2, '0') + '.' + String(ms).padStart(3, '0');
}

/** m:ss 简写，用于说明文案。 */
export function formatShortClock(seconds) {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const total = Math.round(safe);
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
}

/** 从 timeline.PANELS 派生 21 个可点击章节刻度；缺少时间轴时返回空数组。 */
export function getChapters(timeline) {
  if (!timeline || !Array.isArray(timeline.PANELS)) return [];
  const list = [];
  for (let i = 0; i < timeline.PANELS.length; i += 1) {
    const panel = timeline.PANELS[i];
    if (!panel) continue;
    const start = Number.isFinite(panel.start) ? panel.start : 5 + 6 * i;
    const end = Number.isFinite(panel.end) ? panel.end : start + 6;
    list.push({
      index: i,
      id: panel.id ?? panel.slug ?? String(i + 1),
      titleZh: panel.titleZh ?? '',
      titleEn: panel.titleEn ?? '',
      era: panel.era ?? '',
      start,
      end,
      center: (start + end) / 2
    });
  }
  return list;
}

/**
 * 汇总当前时刻在界面上的章节文案。label 必须来自 timeline.getEraLabel(t)；
 * 时间轴未加载时退回到 intro / 第 N 章 / outro 的本地描述。
 */
export function describeMoment(timeline, chapters, t, duration = DURATION_FALLBACK) {
  const time = clamp(Number.isFinite(t) ? t : 0, 0, duration);
  let info = null;
  if (timeline && typeof timeline.getEraInfo === 'function') {
    try { info = timeline.getEraInfo(time); } catch { info = null; }
  }
  let label = null;
  if (timeline && typeof timeline.getEraLabel === 'function') {
    try { label = timeline.getEraLabel(time); } catch { label = null; }
  }
  const first = chapters.length ? chapters[0] : null;
  const last = chapters.length ? chapters[chapters.length - 1] : null;
  const introEnd = first ? first.start : 5;
  const outroStart = last ? last.end : Math.max(0, duration - 12);
  if (info && info.kind === 'panel' && info.panel) {
    const index = info.index ?? info.panel.index ?? 0;
    const titleZh = info.titleZh ?? info.panel.titleZh ?? '';
    const titleEn = info.titleEn ?? info.panel.titleEn ?? '';
    return {
      key: 'panel:' + index,
      kind: 'panel',
      index,
      order: '第 ' + String(index + 1).padStart(2, '0') + ' 章 / ' + String(chapters.length || 21),
      label: label || (String(index + 1).padStart(2, '0') + ' · ' + titleZh + (info.era ? ' · ' + info.era : '')),
      titleZh,
      titleEn,
      era: info.era ?? '',
      railIndex: index + 1
    };
  }
  if (time >= outroStart || (info && info.kind === 'outro')) {
    return {
      key: 'outro',
      kind: 'outro',
      index: -1,
      order: '尾声 · EPILOGUE',
      label: label || '尾声 · 新闻发布会',
      titleZh: '新闻发布会',
      titleEn: 'Press Conference',
      era: '',
      railIndex: chapters.length + 1
    };
  }
  if (time < introEnd || (info && info.kind === 'intro')) {
    return {
      key: 'intro',
      kind: 'intro',
      index: -1,
      order: '序幕 · PROLOGUE',
      label: label || '序幕 · 鹈鹕骑行艺术通史',
      titleZh: '序幕',
      titleEn: 'The Pelican Test',
      era: '',
      railIndex: 0
    };
  }
  const index = Math.min(chapters.length - 1, Math.max(0, Math.floor((time - introEnd) / 6)));
  const chapter = chapters[index] ?? null;
  return {
    key: 'panel:' + index,
    kind: 'panel',
    index,
    order: '第 ' + String(index + 1).padStart(2, '0') + ' 章 / ' + String(chapters.length || 21),
    label: label || (chapter ? chapter.titleZh : '第 ' + (index + 1) + ' 章'),
    titleZh: chapter ? chapter.titleZh : '',
    titleEn: chapter ? chapter.titleEn : '',
    era: chapter ? chapter.era : '',
    railIndex: index + 1
  };
}
