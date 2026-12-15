// 预览时间轴以一块逻辑版面的卷轴时长为一卷：PANEL_WIDTH / SCROLL_SPEED = 6 s。
export const LOOP_DURATION = 6;
export const FPS = 60;
export const FRAME_STEP = 1 / FPS;
export const CANVAS_WIDTH = 1920;
export const CANVAS_HEIGHT = 1080;
export const TAU = Math.PI * 2;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

const FALSY_FLAG = new Set(['0', 'false', 'no', 'off']);

export function isTruthyFlag(searchParams, name) {
  if (!searchParams.has(name)) return false;
  return !FALSY_FLAG.has(String(searchParams.get(name) ?? '').trim().toLowerCase());
}

// 查询参数：t（初始秒数）、debug、capture、playing。
// capture=1、playing=0 或提供有效 t 时不自动播放。
export function parseQuery(search) {
  const query = new URLSearchParams(search);
  const capture = isTruthyFlag(query, 'capture');
  const debug = isTruthyFlag(query, 'debug');
  const rawT = query.has('t') ? String(query.get('t') ?? '').trim() : '';
  const parsedT = rawT === '' ? null : Number(rawT);
  const hasTime = parsedT !== null && Number.isFinite(parsedT);
  const time = hasTime ? Math.max(0, parsedT) : 0;
  let autoplay = !capture;
  if (query.has('playing')) autoplay = isTruthyFlag(query, 'playing') && !capture;
  if (hasTime) autoplay = false;
  return { capture, debug, time, hasTime, autoplay };
}

export function formatClock(seconds) {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const totalMs = Math.floor(safe * 1000 + 1e-6);
  const minutes = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return String(minutes).padStart(2, '0') + ':' + String(secs).padStart(2, '0') + '.' + String(ms).padStart(3, '0');
}

export function formatAngle(radians) {
  if (!Number.isFinite(radians)) return '—';
  const degrees = ((radians % TAU) + TAU) % TAU * (180 / Math.PI);
  return degrees.toFixed(1).padStart(5, '0');
}
