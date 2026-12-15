/**
 * 《鹈鹕测试》程序配乐 · 实时音频引擎（窗口化实时调度）。
 *
 * init() 只创建 AudioContext / 总线 / 录音流，并预渲染约 5 秒的「蒸汽波」磁带源素材（一次，可复用），
 * 不预先合成整片。playFrom(t) 从 t 起按约 0.75 s 的窗口滚动调度同一份总谱（scheduleScore + 各声部函数）
 * 到实时 AudioContext；createReaper 在每个检查点接上即将发声的声部、断开已结束的声部，控制节点数量。
 * 输出分两路：master → speakerGain → destination（静音只关这一路）；
 *             master → MediaStreamAudioDestinationNode（录制流始终满音量）。
 *
 * playFrom(t) / seek(t,true) 返回的 Promise 在音频真正到达 t（短 lead 结束）时 resolve；另有 getEpochInfo()
 * 暴露 target / filmTime / anchorCtxTime / leadMs，供播放器在不 await 时自行设置视觉锚点。
 * 离线整片 WAV 仍走 renderOfflineAudio（同样的总谱/合成函数，一次创建全部声部 + 收割器）。
 */

import { DURATION, FILM_CUES } from '../src/beat/timeline.js';
import { renderOfflineAudio } from './render.js';
import { renderVaporSource } from './vaporwave.js';
import { createBuses } from './mix.js';
import { createReaper } from './dsp.js';
import { scheduleScore } from './score.js';

const DEFAULT_WINDOW = 0.75; // 每个调度窗口覆盖的全局秒数
const DEFAULT_LOOKAHEAD = 2.0; // 提前调度多少秒（后台标签页计时器被节流时仍留有余量）
const DEFAULT_REAPER_LEAD = 0.9; // 提前多少秒把待发声部接上总线
const TICK_MS = 90;

const vaporSourceCache = new Map();
function getVaporSource(sampleRate) {
  if (!vaporSourceCache.has(sampleRate)) {
    const promise = renderVaporSource(sampleRate).catch((error) => {
      vaporSourceCache.delete(sampleRate);
      throw error;
    });
    vaporSourceCache.set(sampleRate, promise);
  }
  return vaporSourceCache.get(sampleRate);
}

function clampNumber(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function createAudioEngine(options = {}) {
  const duration = Number.isFinite(options.duration) ? options.duration : DURATION;
  const Ace = globalThis.AudioContext || globalThis.webkitAudioContext;
  const initialMuted = Boolean(options.muted);
  const volume = Number.isFinite(options.volume) ? options.volume : 1;
  const windowSize = Number.isFinite(options.windowSize) && options.windowSize >= 0.2 ? options.windowSize : DEFAULT_WINDOW;
  const lookahead = Number.isFinite(options.lookahead) && options.lookahead > windowSize ? options.lookahead : Math.max(DEFAULT_LOOKAHEAD, windowSize + 0.6);
  const reaperLead = Math.max(DEFAULT_REAPER_LEAD, windowSize + 0.2);

  let ctx = null;
  let master = null;
  let speakerGain = null;
  let recordingDest = null;
  let vaporSource = null;
  let ready = false;
  let disposed = false;
  let initPromise = null;
  let muted = initialMuted;
  let playing = false;
  let position = 0;
  let epoch = null;

  function ensureRunning() {
    if (!ctx || ctx.state === 'running' || typeof ctx.resume !== 'function') return;
    try {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch { /* 自动播放策略或设备不可用时不阻塞播放逻辑 */ }
  }

  function installTracking(ep) {
    for (const name of ['createOscillator', 'createBufferSource', 'createConstantSource']) {
      if (typeof ctx[name] !== 'function') continue;
      const original = ctx[name].bind(ctx);
      ep.saved[name] = ctx[name];
      ctx[name] = (...args) => {
        const node = original(...args);
        ep.sources.push(node);
        return node;
      };
    }
  }

  function uninstallTracking(ep) {
    if (!ctx) return;
    for (const name of Object.keys(ep.saved)) {
      try { ctx[name] = ep.saved[name]; } catch { /* 忽略 */ }
    }
    ep.saved = {};
  }

  function teardownEpoch() {
    const ep = epoch;
    epoch = null;
    if (!ep) return;
    if (ep.timer) {
      clearInterval(ep.timer);
      ep.timer = null;
    }
    uninstallTracking(ep);
    try { ep.buses.sum.disconnect(); } catch { /* 忽略 */ }
    for (const src of ep.sources) {
      try { src.onended = null; src.stop(); } catch { /* 已结束 */ }
      try { src.disconnect(); } catch { /* 忽略 */ }
    }
    ep.sources.length = 0;
  }

  function vaporPlanFor(filmStart, filmEnd, first) {
    const v = FILM_CUES.vaporwave;
    if (filmStart <= v.start && v.start < filmEnd) return 'full';
    if (first && filmStart > v.start && filmStart < v.end) return 'mid';
    return 'none';
  }

  function scheduleWindow(ep, filmStart, filmEnd, first) {
    if (ep.error) return;
    try {
      const promise = scheduleScore(ctx, ep.buses, {
        vaporSource,
        timeOffset: ep.delta,
        window: { start: filmStart, end: filmEnd },
        firstWindow: first,
        vaporPlan: vaporPlanFor(filmStart, filmEnd, first),
      });
      if (promise && typeof promise.catch === 'function') {
        promise.catch((error) => { ep.error = error; console.error('[audio] 实时调度窗口失败：', error); });
      }
    } catch (error) {
      ep.error = error;
      console.error('[audio] 实时调度窗口失败：', error);
    }
  }

  /** 轻量轮询：等待某个条件成立或超时（8 ms 间隔；仅用于 playFrom 的音频起始对齐）。 */
  function pollUntil(predicate, timeoutMs) {
    return new Promise((resolve) => {
      const started = Date.now();
      const check = () => {
        let ok = false;
        try { ok = Boolean(predicate()); } catch { ok = false; }
        if (ok || Date.now() - started >= timeoutMs) {
          resolve(ok);
          return;
        }
        setTimeout(check, 8);
      };
      check();
    });
  }

  function tick(ep) {
    if (ep !== epoch || !ctx) return;
    const now = ctx.currentTime;
    if (ctx.state === 'running') {
      const nowFilm = now - ep.delta;
      while (!ep.error && ep.nextFilm < duration && ep.nextFilm < nowFilm + lookahead) {
        const start = ep.nextFilm;
        const end = Math.min(duration, start + windowSize);
        scheduleWindow(ep, start, end, false);
        ep.nextFilm = end;
      }
      ep.reaper.update(now, reaperLead);
      if (nowFilm >= duration + 0.05) {
        playing = false;
        position = duration;
        teardownEpoch();
      }
    } else {
      ep.reaper.update(now, reaperLead);
    }
  }

  async function rebuildEpoch(target) {
    teardownEpoch();
    // 先冻结时钟再计算映射：ctxTime = filmTime + delta，target 在 lead 秒后发声（无漂移）。
    if (ctx.state === 'running') {
      try { await ctx.suspend(); } catch { /* 忽略 */ }
    }
    if (disposed) return;
    const lead = 0.16;
    const delta = ctx.currentTime + lead - target;
    const buses = createBuses(ctx, { reverbSeconds: 2.8, reverbDecay: 2.6, reverbSeed: 101, reverbWet: 0.95 });
    const reaper = createReaper();
    buses.reaper = reaper;
    buses.sum.connect(master);
    const ep = {
      buses, reaper, delta, target, anchorCtxTime: delta + target, nextFilm: target, windowSize, lookahead, reaperLead,
      timer: null, sources: [], saved: {}, error: null,
    };
    epoch = ep;
    installTracking(ep);
    const firstEnd = Math.min(duration, target + windowSize);
    scheduleWindow(ep, target, firstEnd, true);
    ep.nextFilm = firstEnd;
    ep.reaper.update(ctx.currentTime, reaperLead + lead);
    playing = true;
    ensureRunning();
    ep.timer = setInterval(() => tick(ep), TICK_MS);
    tick(ep);
    // playFrom 的 Promise 在音频真正到达 target（lead 之后）的时刻才 resolve：
    // 调用方 await 之后启动 / 重新锚定视觉时钟，即可与音频对齐，无需预留固定的 0.16 s 滞后。
    await pollUntil(() => disposed || ep !== epoch || !ctx || (ctx.state === 'running' && ctx.currentTime >= ep.anchorCtxTime - 0.004), 2500);
    return engine;
  }

  function init() {
    if (initPromise) return initPromise;
    if (disposed) return Promise.reject(new Error('音频引擎已释放'));
    if (!Ace) return Promise.reject(new Error('当前环境不支持 Web Audio AudioContext'));
    initPromise = (async () => {
      const contextOptions = {};
      if (Number.isFinite(options.sampleRate)) contextOptions.sampleRate = options.sampleRate;
      if (options.latencyHint) contextOptions.latencyHint = options.latencyHint;
      ctx = new Ace(contextOptions);
      // 立刻在用户手势调用栈内尝试解锁（不等待渲染）。
      ensureRunning();
      // 与离线渲染相同的总线压缩 + 补偿增益，保证实时录音与离线 WAV 的音色 / 响度一致。
      master = ctx.createGain();
      master.gain.value = 1;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -15;
      comp.knee.value = 16;
      comp.ratio.value = 2.6;
      comp.attack.value = 0.012;
      comp.release.value = 0.22;
      const makeup = ctx.createGain();
      makeup.gain.value = 0.75; // 与 render.js 离线母带完全相同的补偿增益
      master.connect(comp);
      comp.connect(makeup);
      speakerGain = ctx.createGain();
      speakerGain.gain.value = muted ? 0 : volume;
      speakerGain.connect(ctx.destination);
      makeup.connect(speakerGain);
      recordingDest = ctx.createMediaStreamDestination();
      makeup.connect(recordingDest);
      // 只预渲染蒸汽波源素材（约 5 s 的磁带素材，一次且可跨引擎复用），不合成整片。
      vaporSource = await getVaporSource(ctx.sampleRate);
      if (disposed) {
        try { await ctx.close(); } catch { /* 忽略 */ }
        throw new Error('音频引擎在初始化期间被释放');
      }
      ready = true;
      ensureRunning();
      return engine;
    })();
    initPromise.catch(() => { initPromise = null; });
    return initPromise;
  }

  function playFrom(t) {
    if (disposed) return Promise.reject(new Error('音频引擎已释放'));
    const target = clampNumber(Number.isFinite(t) ? t : 0, 0, duration);
    const run = () => {
      if (target >= duration - 0.001) {
        teardownEpoch();
        playing = false;
        position = duration;
        return Promise.resolve(engine);
      }
      if (epoch && ctx) {
        const epochFilm = ctx.currentTime - epoch.delta;
        // 暂停后准时续播：直接恢复被挂起的同一份调度；Promise 在时钟真正恢复推进后 resolve。
        if (ctx.state === 'suspended' && Math.abs(target - epochFilm) <= 0.2) {
          const ep = epoch;
          playing = true;
          const frozenAt = ctx.currentTime;
          ensureRunning();
          if (!ep.timer) ep.timer = setInterval(() => tick(ep), TICK_MS);
          return pollUntil(() => disposed || !ctx || epoch !== ep || (ctx.state === 'running' && ctx.currentTime > frozenAt + 0.001), 1500).then(() => engine);
        }
        // 播放中重复以同一时刻起播：视为无操作，避免重建。
        if (ctx.state === 'running' && Math.abs(target - epochFilm) <= 0.1) {
          playing = true;
          return Promise.resolve(engine);
        }
      }
      return rebuildEpoch(target);
    };
    if (!ready) return init().then(() => playFrom(target));
    return run();
  }

  function pause() {
    if (!ready || !epoch) {
      playing = false;
      if (epoch && ctx) position = clampNumber(ctx.currentTime - epoch.delta, 0, duration);
      return;
    }
    if (!playing && ctx.state !== 'running') return;
    position = clampNumber(ctx.currentTime - epoch.delta, 0, duration);
    playing = false;
    if (epoch.timer) {
      clearInterval(epoch.timer);
      epoch.timer = null;
    }
    if (ctx.state === 'running') {
      try {
        const p = ctx.suspend();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch { /* 忽略 */ }
    }
  }

  function resumeFrom(t) {
    return playFrom(t);
  }

  function seek(t, shouldPlay) {
    if (disposed) return Promise.reject(new Error('音频引擎已释放'));
    const target = clampNumber(Number.isFinite(t) ? t : 0, 0, duration);
    const play = shouldPlay === undefined ? playing : Boolean(shouldPlay);
    if (!ready) return init().then(() => seek(target, play));
    if (play) return playFrom(target);
    teardownEpoch();
    playing = false;
    position = target;
    return Promise.resolve(engine);
  }

  function setMuted(flag) {
    muted = Boolean(flag);
    if (!speakerGain || !ctx) return;
    const now = ctx.currentTime;
    const target = muted ? 0 : volume;
    try {
      if (typeof speakerGain.gain.cancelAndHoldAtTime === 'function') speakerGain.gain.cancelAndHoldAtTime(now);
      else speakerGain.gain.cancelScheduledValues(now);
      speakerGain.gain.linearRampToValueAtTime(target, now + 0.02);
    } catch {
      speakerGain.gain.value = target;
    }
  }

  function getRecordingStream() {
    return recordingDest ? recordingDest.stream : null;
  }

  function getContext() {
    return ctx;
  }

  function getTime() {
    if (ready && ctx && epoch) return clampNumber(ctx.currentTime - epoch.delta, 0, duration);
    return position;
  }

  function getDuration() {
    return duration;
  }

  /**
   * 音画同步信息（供播放器设置视觉 anchor，而无需 await playFrom）：
   * - target：本次 playFrom 请求的全局秒；
   * - filmTime：此刻的音频影片时间（= ctx.currentTime − delta，可小于 target：仍在 lead 内）；
   * - anchorCtxTime：音频到达 target 时的 ctx.currentTime；leadMs = 距锚点剩余毫秒；
   * - pendingLead：是否仍在 lead 区间（尚未到 target）。
   * 推荐用法 A：await engine.playFrom(t) / await engine.seek(t, true) 后，再从 t（或 engine.getTime()）启动视觉时钟。
   * 推荐用法 B（不 await）：调用后读 const i = engine.getEpochInfo(); 让视觉晚 i.leadMs 毫秒从 t 起走 / 以 i.filmTime 对齐。
   */
  function getEpochInfo() {
    if (!ready || !ctx || !epoch) return null;
    const anchorCtxTime = epoch.anchorCtxTime ?? (epoch.delta + (epoch.target ?? 0));
    return {
      target: epoch.target ?? 0,
      filmTime: clampNumber(ctx.currentTime - epoch.delta, 0, duration),
      delta: epoch.delta,
      anchorCtxTime,
      leadMs: Math.max(0, (anchorCtxTime - ctx.currentTime) * 1000),
      pendingLead: ctx.currentTime < anchorCtxTime - 0.004,
      ctxState: ctx.state,
      playing,
      windowSize,
      lookahead,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    ready = false;
    teardownEpoch();
    playing = false;
    try { master && master.disconnect(); } catch { /* 忽略 */ }
    try { speakerGain && speakerGain.disconnect(); } catch { /* 忽略 */ }
    try { recordingDest && recordingDest.disconnect(); } catch { /* 忽略 */ }
    const current = ctx;
    ctx = null;
    master = null;
    speakerGain = null;
    recordingDest = null;
    vaporSource = null;
    if (current && current.state !== 'closed') {
      try {
        const p = current.close();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch { /* 忽略 */ }
    }
  }

  const engine = {
    init,
    playFrom,
    pause,
    resumeFrom,
    seek,
    setMuted,
    getRecordingStream,
    getContext,
    dispose,
    getTime,
    getDuration,
    getEpochInfo,
    get isReady() { return ready; },
    get isPlaying() { return playing; },
    get muted() { return muted; },
  };
  return engine;
}

/** 创建并初始化引擎（await 后可直接 playFrom）。 */
export async function prepareAudioEngine(options = {}) {
  const engine = createAudioEngine(options);
  await engine.init();
  return engine;
}
