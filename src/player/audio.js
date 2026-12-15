/**
 * 配乐引擎适配层：按需加载 audio/index.js，只在用户手势触发的路径里创建并初始化引擎。
 * 引擎不可用时返回 false，播放器据此降级为静音播放或纯画面录制，而不是让页面抛错。
 * playFrom(t) / seek(t, true) 返回的 Promise 在音频 epoch 真正到达 t 后兑现，播放器据此对齐视觉时钟。
 */

const AUDIO_MODULE = '../../audio/index.js';

function toError(value) {
  return value instanceof Error ? value : new Error(String(value));
}

export function createAudioBridge({ loadModule, onChange } = {}) {
  const loader = typeof loadModule === 'function' ? loadModule : () => import(AUDIO_MODULE);
  let engine = null;
  let state = 'idle';
  let error = null;
  let muted = false;
  let pending = null;
  let disposed = false;

  function engineStatus() {
    if (state !== 'ready' || !engine) return { engineTime: null, enginePlaying: null };
    let engineTime = null;
    let enginePlaying = null;
    try {
      if (typeof engine.getTime === 'function') {
        const value = Number(engine.getTime());
        if (Number.isFinite(value)) engineTime = value;
      }
    } catch { /* 仅用于状态观察，读取失败不影响播放 */ }
    try {
      if (typeof engine.isPlaying === 'function') enginePlaying = Boolean(engine.isPlaying());
      else if (typeof engine.isPlaying === 'boolean') enginePlaying = engine.isPlaying;
      else if ('isPlaying' in engine) enginePlaying = Boolean(engine.isPlaying);
    } catch { /* 仅用于状态观察，读取失败不影响播放 */ }
    return { engineTime, enginePlaying };
  }

  function info() {
    return { state, error: error ? error.message : null, muted, ...engineStatus() };
  }

  function notify() {
    if (typeof onChange !== 'function') return;
    try {
      onChange(info());
    } catch (listenerError) {
      console.error('[pelican-film] 配乐状态回调异常：', listenerError);
    }
  }

  function settle(result) {
    if (result && typeof result.catch === 'function') {
      result.catch((err) => {
        if (!disposed) console.warn('[pelican-film] 配乐操作异常：', err && err.message ? err.message : err);
      });
    }
    return result;
  }

  function fail(err) {
    error = toError(err);
    const failed = engine;
    engine = null;
    if (failed && typeof failed.dispose === 'function') {
      try { failed.dispose(); } catch { /* 引擎已进入不可用状态，忽略清理异常 */ }
    }
    state = 'error';
    notify();
  }

  /** 创建并初始化引擎；多次调用共享同一次初始化。成功返回 true，失败返回 false。 */
  function ensureReady() {
    if (disposed) return Promise.resolve(false);
    if (state === 'ready' && engine) return Promise.resolve(true);
    if (pending) return pending;
    state = 'loading';
    error = null;
    notify();
    pending = (async () => {
      try {
        let target = engine;
        if (!target) {
          const module = await loader();
          const factory = module && (module.createAudioEngine ?? module.prepareAudioEngine);
          if (typeof factory !== 'function') throw new Error('audio/index.js 未导出 createAudioEngine()。');
          target = factory();
          if (!target || typeof target.init !== 'function') throw new Error('配乐引擎缺少 init()。');
          engine = target;
        }
        await target.init();
        if (disposed) return false;
        if (typeof target.setMuted === 'function') target.setMuted(Boolean(muted));
        state = 'ready';
        error = null;
        notify();
        return true;
      } catch (err) {
        fail(err);
        return false;
      } finally {
        pending = null;
      }
    })();
    return pending;
  }

  /** 把引擎方法的结果规范为 Promise<boolean>：兑现即音频已到达目标时刻，拒绝则标记配乐不可用。 */
  function settleResult(result) {
    if (result && typeof result.then === 'function') {
      return result.then(
        () => true,
        (err) => {
          if (!disposed) fail(err);
          return false;
        }
      );
    }
    return Promise.resolve(true);
  }

  /** 从绝对秒 t 起播；Promise 在引擎 epoch 真正到达 t（lead 结束）后兑现为 true。 */
  function playFrom(t) {
    if (state !== 'ready' || !engine) return Promise.resolve(false);
    try {
      if (typeof engine.playFrom === 'function') return settleResult(engine.playFrom(t));
      if (typeof engine.resumeFrom === 'function') return settleResult(engine.resumeFrom(t));
      return Promise.resolve(false);
    } catch (err) {
      fail(err);
      return Promise.resolve(false);
    }
  }

  function pause() {
    if (state !== 'ready' || !engine || typeof engine.pause !== 'function') return false;
    try {
      engine.pause();
      return true;
    } catch (err) {
      fail(err);
      return false;
    }
  }

  /** 定位到 t；playing=true 时 Promise 在音频 epoch 到达 t 后兑现，false 时仅定位不起播。 */
  function seek(t, playing) {
    if (state !== 'ready' || !engine) return Promise.resolve(false);
    try {
      if (typeof engine.seek === 'function') return settleResult(engine.seek(t, Boolean(playing)));
      if (playing) return playFrom(t);
      if (typeof engine.pause === 'function') engine.pause();
      return Promise.resolve(true);
    } catch (err) {
      fail(err);
      return Promise.resolve(false);
    }
  }


  function setMuted(value) {
    const next = Boolean(value);
    muted = next;
    if (state === 'ready' && engine && typeof engine.setMuted === 'function') {
      try {
        engine.setMuted(next);
      } catch (err) {
        fail(err);
      }
    }
    notify();
    return muted;
  }

  function getRecordingStream() {
    if (state !== 'ready' || !engine || typeof engine.getRecordingStream !== 'function') return null;
    try {
      return engine.getRecordingStream() || null;
    } catch (err) {
      error = toError(err);
      notify();
      return null;
    }
  }

  /** 引擎当前音频影片时间（秒）；未就绪或读取失败返回 null。 */
  function getTime() {
    if (state !== 'ready' || !engine) return null;
    try {
      if (typeof engine.getTime !== 'function') return null;
      const value = Number(engine.getTime());
      return Number.isFinite(value) ? value : null;
    } catch {
      return null;
    }
  }

  /** 引擎的 epoch 同步信息；引擎未提供该接口时返回 null。 */
  function getEpochInfo() {
    if (state !== 'ready' || !engine || typeof engine.getEpochInfo !== 'function') return null;
    try {
      return engine.getEpochInfo() || null;
    } catch {
      return null;
    }
  }

  function getContextState() {
    if (state !== 'ready' || !engine || typeof engine.getContext !== 'function') return null;
    try {
      const context = engine.getContext();
      return context && typeof context.state === 'string' ? context.state : null;
    } catch {
      return null;
    }
  }

  function dispose() {
    disposed = true;
    pending = null;
    const current = engine;
    engine = null;
    state = 'idle';
    if (current && typeof current.dispose === 'function') {
      try { current.dispose(); } catch { /* 页面卸载阶段忽略清理异常 */ }
    }
  }

  return {
    ensureReady,
    playFrom,
    pause,
    seek,
    setMuted,
    getRecordingStream,
    getTime,
    getEpochInfo,
    getContextState,
    dispose,
    info,
    get state() { return state; },
    get error() { return error; },
    get muted() { return muted; },
    get engine() { return engine; }
  };
}
