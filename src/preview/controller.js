// 预览控制器：持有唯一时间状态，按 drawCoreScene(ctx, computePose(t), { debug }) 的约定逐帧重绘。
import { CANVAS_HEIGHT, CANVAS_WIDTH, FPS, LOOP_DURATION } from './config.js';

function toError(value) {
  return value instanceof Error ? value : new Error(String(value));
}

export function createPreviewController({ canvas, params }) {
  let rigModule = null;
  let rig = null;
  let pose = null;
  let ctx = null;
  let error = null;
  let isReady = false;
  let time = params.time;
  let queuedTime = null;
  let debug = Boolean(params.debug);
  let playing = false;
  let autoplayWanted = Boolean(params.autoplay);
  let rafId = 0;
  let lastTimestamp = null;

  const listeners = new Set();
  let resolveReady;
  let rejectReady;
  const ready = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  // 失败原因通过 api.error 与页面错误层报告；这里吸收拒绝，避免重复的未处理拒绝告警。
  ready.catch(() => {});

  function notify(type) {
    for (const listener of [...listeners]) {
      try {
        listener(type);
      } catch (listenerError) {
        console.error('[pelican-preview] 状态监听器异常：', listenerError);
      }
    }
  }

  function paint() {
    if (!rig || !rigModule || !ctx) return null;
    pose = rig.computePose(time);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    try {
      rigModule.drawCoreScene(ctx, pose, { debug });
    } finally {
      ctx.restore();
    }
    return pose;
  }

  function schedule() {
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  function tick(timestamp) {
    rafId = 0;
    if (!playing) return;
    if (lastTimestamp === null) {
      lastTimestamp = timestamp;
      schedule();
      return;
    }
    // 切换标签页或卡顿后限制单帧推进量，回到页面时不会跳过整段动画。
    const delta = Math.min(Math.max((timestamp - lastTimestamp) / 1000, 0), 0.1);
    lastTimestamp = timestamp;
    time = (time + delta) % LOOP_DURATION;
    try {
      paint();
    } catch (paintError) {
      playing = false;
      error = toError(paintError);
      document.documentElement.dataset.previewState = 'error';
      notify('error');
      notify('playing');
      return;
    }
    notify('time');
    schedule();
  }

  function play() {
    if (!isReady) {
      autoplayWanted = true;
      return false;
    }
    if (playing) return true;
    if (time >= LOOP_DURATION) time = time % LOOP_DURATION;
    playing = true;
    lastTimestamp = null;
    notify('playing');
    schedule();
    return true;
  }

  function pause() {
    autoplayWanted = false;
    if (!playing) return false;
    playing = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    lastTimestamp = null;
    notify('playing');
    return true;
  }

  function setTime(value) {
    const next = Number(value);
    if (!Number.isFinite(next)) return null;
    if (!isReady) {
      queuedTime = Math.max(0, next);
      return null;
    }
    time = Math.max(0, next);
    paint();
    notify('time');
    return pose;
  }

  function stepFrame(delta) {
    if (!isReady) return null;
    pause();
    const lastFrame = Math.round(LOOP_DURATION * FPS);
    const frame = Math.min(lastFrame, Math.max(0, Math.round(time * FPS) + delta));
    time = frame / FPS;
    paint();
    notify('time');
    return pose;
  }

  function reset() {
    pause();
    if (!isReady) {
      queuedTime = 0;
      return null;
    }
    time = 0;
    paint();
    notify('time');
    return pose;
  }

  function setDebug(value) {
    const next = Boolean(value);
    if (next === debug) return debug;
    debug = next;
    if (isReady) {
      paint();
      notify('debug');
    }
    return debug;
  }

  const api = {
    ready,
    LOOP_DURATION,
    FPS,
    CANVAS_WIDTH,
    CANVAS_HEIGHT,
    get isReady() { return isReady; },
    get isPlaying() { return playing; },
    get error() { return error; },
    get debug() { return debug; },
    get RIG() { return rigModule?.RIG ?? null; },
    get SCROLL_SPEED() { return rigModule?.SCROLL_SPEED ?? null; },
    get rig() { return rig; },
    getTime() { return isReady ? time : (queuedTime ?? time); },
    setTime,
    renderAt: setTime,
    getPose() { return pose; },
    pause,
    play,
    setDebug,
    stepFrame,
    reset,
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };

  async function boot() {
    try {
      rigModule = await import('../rig/index.js');
      const { createRig, drawCoreScene } = rigModule;
      if (typeof createRig !== 'function') throw new Error('src/rig/index.js 未导出 createRig()。');
      if (typeof drawCoreScene !== 'function') throw new Error('src/rig/index.js 未导出 drawCoreScene()。');
      ctx = ctx ?? canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('浏览器未提供 Canvas 2D 上下文。');
      rig = createRig();
      if (!rig || typeof rig.computePose !== 'function' || typeof rig.setPoseShiftX !== 'function' || typeof rig.getPose !== 'function') {
        throw new Error('createRig() 的返回值缺少 computePose、setPoseShiftX 或 getPose。');
      }
      if (queuedTime !== null) time = queuedTime;
      paint();
      isReady = true;
      document.documentElement.dataset.previewState = 'ready';
      notify('ready');
      resolveReady(api);
      if (autoplayWanted) play();
    } catch (bootError) {
      error = toError(bootError);
      document.documentElement.dataset.previewState = 'error';
      console.error('[pelican-preview] 预览初始化失败：', bootError);
      notify('error');
      rejectReady(error);
    }
  }

  void boot();
  return api;
}
