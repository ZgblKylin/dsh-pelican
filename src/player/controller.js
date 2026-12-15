/**
 * 成片播放控制器：持有唯一的时间、播放、静音、录制状态，并把画面、配乐与导出连起来。
 * 视觉时钟由 nowMs() 锚点推进；每次播放 / 续播 / 定位后等待音频 epoch 真正到达目标时刻，
 * 再按 engine.getTime() 重新锚定视觉时钟，使画面与实时配乐保持同一时间基准。
 */

import {
  FPS,
  DURATION_FALLBACK,
  RECORD_FPS,
  RECORD_FILENAME,
  RECORD_MIME_CANDIDATES,
  clamp,
  getChapters,
  describeMoment
} from './config.js';
import { nowMs } from './clock.js';
import { createAudioBridge } from './audio.js';

function toError(value) {
  return value instanceof Error ? value : new Error(String(value));
}

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 录制时先把音频推进一小段，抵掉 Web Audio 采集到 MediaRecorder 的固定流水线延迟，使音轨与容器时间线 0 对齐。 */
const RECORD_AUDIO_PREROLL_MS = 45;

function publicSummary(summary) {
  if (!summary) return null;
  return {
    size: summary.size,
    mimeType: summary.mimeType,
    duration: summary.duration,
    requestedDuration: summary.requestedDuration,
    filename: summary.filename,
    hasAudio: summary.hasAudio,
    reason: summary.reason,
    url: summary.url
  };
}

export function createFilmController({ canvas, params = {}, loadStage, loadTimeline, loadAudioModule } = {}) {
  const ctx = canvas && typeof canvas.getContext === 'function'
    ? canvas.getContext('2d', { alpha: false })
    : null;

  let renderAt = null;
  let timeline = null;
  let duration = DURATION_FALLBACK;
  let chapters = [];
  let ready = false;
  let booting = false;
  let bootPromise = null;
  let time = clamp(Number(params.time) || 0, 0, DURATION_FALLBACK);
  let playing = false;
  let ended = false;
  let muted = Boolean(params.muted);
  let rafId = 0;
  let anchorTime = 0;
  let anchorWall = 0;
  let clockHeld = false;
  let playToken = 0;
  let audioOp = 0;
  let pauseSeq = 0;
  let error = null;
  let renderError = null;
  let recordError = null;
  let recording = null;
  let lastRecording = null;
  let recordCounter = 0;
  let disposed = false;
  let autoplayWanted = Boolean(params.autoplay);

  const listeners = new Set();

  function createDeferred() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
    promise.catch(() => {});
    return { promise, resolve, reject };
  }

  let readyDeferred = createDeferred();

  function notify(type) {
    for (const listener of [...listeners]) {
      try {
        listener(type, api);
      } catch (listenerError) {
        console.error('[pelican-film] 状态监听器异常：', listenerError);
      }
    }
  }

  const audio = createAudioBridge({
    loadModule: loadAudioModule,
    onChange: () => notify('audio')
  });
  if (muted) audio.setMuted(true);

  function stopClock() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function clockLimit() {
    return recording && recording.phase === 'recording' ? recording.duration : duration;
  }

  /** 当前视觉影片时间：暂停 / 同步等待中取冻结值，否则按 nowMs() 锚点实时推出。 */
  function currentTime(now = nowMs()) {
    if (!playing || clockHeld) return time;
    return clamp(anchorTime + (now - anchorWall) / 1000, 0, clockLimit());
  }

  function safePaint() {
    if (!renderAt || !ctx) return false;
    ctx.save();
    try {
      renderAt(ctx, time);
      renderError = null;
      return true;
    } catch (paintError) {
      renderError = toError(paintError);
      console.error('[pelican-film] 画面渲染失败：', paintError);
      if (playing) {
        playing = false;
        clockHeld = false;
        playToken += 1;
        audioOp += 1;
        stopClock();
        audio.pause();
      }
      document.documentElement.dataset.filmState = 'error';
      notify('error');
      return false;
    } finally {
      ctx.restore();
    }
  }

  function endPlayback() {
    playing = false;
    clockHeld = false;
    ended = time >= duration - 1e-9;
    playToken += 1;
    audioOp += 1;
    pauseSeq += 1;
    stopClock();
    audio.pause();
    notify('time');
    notify('playing');
    if (ended) notify('ended');
  }

  function scheduleTick() {
    if (disposed || !playing || clockHeld) return;
    if (!rafId) rafId = requestAnimationFrame(tick);
  }

  function tick(now) {
    rafId = 0;
    if (!playing || disposed) return;
    if (clockHeld) return;
    const limit = clockLimit();
    const next = anchorTime + (now - anchorWall) / 1000;
    if (next >= limit) {
      time = limit;
      if (!safePaint()) return;
      if (recording && recording.phase === 'recording') {
        const session = recording;
        playing = false;
        clockHeld = false;
        ended = time >= duration - 1e-9;
        playToken += 1;
        audioOp += 1;
        pauseSeq += 1;
        audio.pause();
        notify('time');
        notify('playing');
        if (ended) notify('ended');
        stopRecorderSession(session, 'complete');
      } else {
        endPlayback();
      }
      return;
    }
    time = next;
    if (!safePaint()) return;
    notify('time');
    scheduleTick();
  }

  /* ---------- 视觉时钟与音频 epoch 对齐 ---------- */

  /** 把视觉时钟停在当前位置，等音频 epoch 到达后再从同一时刻继续走。 */
  function holdClock() {
    clockHeld = true;
    stopClock();
    if (renderAt) safePaint();
    notify('time');
  }

  /** 以引擎当前影片时间为锚点重启视觉时钟（anchorWall = now − engineTime）。 */
  function adoptAudioClock(engineTime, now = nowMs()) {
    const limit = clockLimit();
    const next = clamp(engineTime, 0, limit);
    clockHeld = false;
    anchorTime = next;
    anchorWall = now;
    time = next;
    if (renderAt) safePaint();
    notify('time');
    if (next >= limit - 1e-9 && !(recording && recording.phase === 'recording')) {
      endPlayback();
      return;
    }
    scheduleTick();
  }

  /** 等待一次音频操作（playFrom / seek(t,true)）；兑现时音频已真正到达目标时刻，再与视觉对齐。 */
  async function runAudioOp(op, starter) {
    let ok = false;
    try { ok = await starter(); } catch { ok = false; }
    if (disposed || !playing || op !== audioOp) return;
    if (ok) {
      const engineTime = audio.getTime();
      if (Number.isFinite(engineTime)) {
        adoptAudioClock(engineTime);
        return;
      }
    }
    // 配乐未能启动：从被按住的位置恢复纯视觉时钟。
    clockHeld = false;
    anchorTime = time;
    anchorWall = nowMs();
    scheduleTick();
  }

  /** 首次播放时音频尚未初始化：画面立即走，等配乐就绪后在当前画面时间对齐重新起播。 */
  async function startAudioWhenReady(token) {
    const ok = await audio.ensureReady();
    if (disposed || !ok) return;
    if (!playing || token !== playToken || recording) return;
    const target = clamp(currentTime(), 0, duration);
    if (target >= duration - 1e-9) return;
    time = target;
    anchorTime = target;
    anchorWall = nowMs();
    holdClock();
    const op = ++audioOp;
    await runAudioOp(op, () => audio.playFrom(target));
  }

  function play() {
    if (!ready || disposed) return false;
    if (recording) return false;
    if (playing) return true;
    if (ended || time >= duration - 1e-9) {
      time = 0;
      ended = false;
      if (!safePaint()) return false;
      notify('time');
    }
    playing = true;
    ended = false;
    clockHeld = false;
    anchorTime = time;
    anchorWall = nowMs();
    const token = ++playToken;
    const op = ++audioOp;
    pauseSeq += 1;
    notify('playing');
    if (audio.state === 'ready') {
      holdClock();
      void runAudioOp(op, () => audio.playFrom(time));
      return true;
    }
    scheduleTick();
    void startAudioWhenReady(token);
    return true;
  }

  function pause() {
    if (!playing) return false;
    if (!clockHeld) time = currentTime();
    playing = false;
    clockHeld = false;
    playToken += 1;
    audioOp += 1;
    pauseSeq += 1;
    stopClock();
    audio.pause();
    if (ready) safePaint();
    notify('time');
    notify('playing');
    void settlePausedTime(pauseSeq);
    return true;
  }

  /** 暂停后等音频上下文真正挂起，把冻结的画面时间对齐到引擎的冻结位置，续播时可直接恢复同一 epoch。 */
  async function settlePausedTime(seq) {
    if (audio.state !== 'ready') return;
    for (let i = 0; i < 30; i += 1) {
      await sleepMs(8);
      if (disposed || seq !== pauseSeq || playing || recording) return;
      const contextState = audio.getContextState();
      if (contextState === 'suspended' || contextState === 'closed') break;
    }
    if (disposed || seq !== pauseSeq || playing || recording) return;
    const contextState = audio.getContextState();
    if (contextState !== 'suspended' && contextState !== 'closed') return;
    const frozen = audio.getTime();
    if (!Number.isFinite(frozen)) return;
    if (Math.abs(frozen - time) > 0.25) return;
    const next = clamp(frozen, 0, duration);
    if (Math.abs(next - time) < 0.0005) return;
    time = next;
    ended = time >= duration - 1e-9;
    if (ready) safePaint();
    notify('time');
    notify('playing');
  }

  function togglePlay() {
    return playing ? pause() : play();
  }

  function setTime(value) {
    const next = Number(value);
    if (!Number.isFinite(next)) return null;
    const target = clamp(next, 0, duration);
    pauseSeq += 1;
    if (playing) {
      const op = ++audioOp;
      time = target;
      anchorTime = target;
      anchorWall = nowMs();
      if (ready) { if (!safePaint()) return null; }
      notify('time');
      if (recording && recording.phase === 'recording') {
        scheduleTick();
        return target;
      }
      if (target >= duration - 1e-9) {
        playToken += 1;
        endPlayback();
        return target;
      }
      if (audio.state === 'ready') {
        holdClock();
        void runAudioOp(op, () => audio.seek(target, true));
      } else {
        scheduleTick();
      }
      return target;
    }
    audioOp += 1;
    time = target;
    ended = time >= duration - 1e-9;
    if (audio.state === 'ready') audio.seek(target, false);
    if (ready) { if (!safePaint()) return null; }
    notify('time');
    notify('playing');
    return target;
  }

  function stepFrame(frames = 1) {
    if (!ready) return null;
    const delta = Number(frames);
    if (!Number.isFinite(delta)) return null;
    if (playing) pause();
    pauseSeq += 1;
    audioOp += 1;
    const totalFrames = Math.round(duration * FPS);
    const frame = Math.round(time * FPS) + Math.round(delta);
    time = clamp(clamp(frame, 0, totalFrames) / FPS, 0, duration);
    ended = time >= duration - 1e-9;
    if (!safePaint()) return null;
    if (audio.state === 'ready') audio.seek(time, false);
    notify('time');
    notify('playing');
    return time;
  }

  function reset() {
    if (playing) pause();
    return setTime(0);
  }

  function setMuted(value) {
    muted = Boolean(value);
    audio.setMuted(muted);
    notify('muted');
    return muted;
  }

  function toggleMuted() {
    return setMuted(!muted);
  }

  /* ---------- WebM 录制 ---------- */

  function pickRecorderMime() {
    const Recorder = window.MediaRecorder;
    if (!Recorder) return '';
    if (typeof Recorder.isTypeSupported === 'function') {
      for (const mime of RECORD_MIME_CANDIDATES) {
        try {
          if (Recorder.isTypeSupported(mime)) return mime;
        } catch { /* 某些实现对未知 MIME 直接抛错，继续尝试下一项 */ }
      }
    }
    return '';
  }

  function createRecorder(stream, mime) {
    const Recorder = window.MediaRecorder;
    const bits = { videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 };
    try {
      return new Recorder(stream, mime ? { ...bits, mimeType: mime } : bits);
    } catch (firstError) {
      try { return new Recorder(stream, { mimeType: '' }); } catch { /* 回退到实现默认 MIME */ }
      return new Recorder(stream);
    }
  }

  function stopCanvasStream(session) {
    if (!session || !session.canvasStream) return;
    try {
      for (const track of session.canvasStream.getTracks()) track.stop();
    } catch { /* 轨道可能已结束 */ }
  }

  function triggerDownload(url, filename) {
    if (!url) return false;
    try {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.rel = 'noopener';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      return true;
    } catch (downloadError) {
      recordError = toError(downloadError);
      console.error('[pelican-film] 无法触发下载：', downloadError);
      return false;
    }
  }

  function defaultRecordFilename(recordDuration) {
    if (Math.abs(recordDuration - duration) < 1e-6) return RECORD_FILENAME;
    return 'pelican-test-' + String(Math.round(recordDuration * 10) / 10).replace('.', '_') + 's.webm';
  }

  function stopRecorderSession(session, reason) {
    if (!session || session.phase !== 'recording') return;
    session.phase = 'stopping';
    session.stopReason = reason;
    session.stoppedAt = nowMs();
    notify('recording');
    try {
      session.mediaRecorder.stop();
    } catch (stopError) {
      handleRecorderFailure(session, stopError);
    }
  }

  function handleRecorderFailure(session, failure) {
    recordError = toError(failure);
    session.failed = true;
    if (recording === session) recording = null;
    if (playing) {
      playing = false;
      clockHeld = false;
      playToken += 1;
      audioOp += 1;
      stopClock();
      audio.pause();
    }
    stopCanvasStream(session);
    if (session.mediaRecorder && session.mediaRecorder.state !== 'inactive') {
      try { session.mediaRecorder.stop(); } catch { /* 录制器已失效 */ }
    }
    for (const resolve of session.stopResolvers.splice(0)) resolve(null);
    console.error('[pelican-film] 录制失败：', failure);
    notify('recording');
    notify('playing');
    notify('time');
  }

  function finalizeRecording(session) {
    if (session.failed) return;
    if (recording === session) recording = null;
    stopCanvasStream(session);
    const blob = new Blob(session.chunks, { type: session.mimeType || 'video/webm' });
    const size = blob.size;
    let url = '';
    if (size > 0) {
      try { url = URL.createObjectURL(blob); } catch { url = ''; }
    }
    if (lastRecording && lastRecording.url) {
      try { URL.revokeObjectURL(lastRecording.url); } catch { /* 旧地址可能已失效 */ }
    }
    const elapsed = session.stopReason === 'complete'
      ? session.duration
      : Math.max(0, Math.min(session.duration, time));
    const summary = {
      size,
      mimeType: blob.type || session.mimeType || 'video/webm',
      duration: elapsed,
      requestedDuration: session.duration,
      filename: session.filename,
      hasAudio: session.hasAudio,
      reason: session.stopReason || 'complete',
      url,
      blob
    };
    if (size === 0) {
      recordError = new Error('录制结果为空，未生成 WebM 文件。');
    } else {
      recordError = null;
      lastRecording = summary;
      if (session.shouldDownload) triggerDownload(summary.url, summary.filename);
    }
    const result = size > 0 ? publicSummary(summary) : null;
    for (const resolve of session.stopResolvers.splice(0)) resolve(result);
    notify('recorded');
    notify('recording');
    notify('playing');
  }

  function startRecording(options = {}) {
    if (!ready || disposed) return Promise.resolve(false);
    if (recording) return Promise.resolve(false);
    if (typeof window.MediaRecorder === 'undefined' || typeof window.MediaStream === 'undefined' || typeof canvas.captureStream !== 'function') {
      recordError = new Error('当前浏览器不支持 MediaRecorder 或 canvas.captureStream()，无法导出 WebM。请使用新版 Chrome 或 Edge。');
      notify('recording');
      return Promise.resolve(false);
    }
    const requested = Number(options.duration ?? params.recordSeconds ?? duration);
    const recordDuration = Number.isFinite(requested) && requested > 0 ? clamp(requested, 0.5, duration) : duration;
    const filename = typeof options.filename === 'string' && options.filename.trim()
      ? options.filename.trim()
      : defaultRecordFilename(recordDuration);
    const shouldDownload = options.download !== false;
    recordError = null;

    // 录制总是从片头开始：先停住当前播放并回到 0 秒。
    if (playing) {
      playing = false;
      clockHeld = false;
      playToken += 1;
      audioOp += 1;
      pauseSeq += 1;
      stopClock();
      audio.pause();
    }
    time = 0;
    ended = false;
    anchorTime = 0;
    anchorWall = nowMs();
    if (!safePaint()) {
      recordError = renderError || new Error('首帧渲染失败。');
      notify('recording');
      return Promise.resolve(false);
    }
    notify('time');
    notify('playing');

    const session = {
      id: ++recordCounter,
      phase: 'preparing',
      mediaRecorder: null,
      stream: null,
      canvasStream: null,
      chunks: [],
      duration: recordDuration,
      filename,
      shouldDownload,
      mimeType: '',
      hasAudio: false,
      startedAt: 0,
      stoppedAt: 0,
      stopReason: null,
      stopResolvers: [],
      failed: false,
      cancelled: false,
      startFilmTime: 0
    };
    recording = session;
    notify('recording');

    return (async () => {
      try {
        const audioOk = await audio.ensureReady();
        if (session.cancelled) {
          if (recording === session) recording = null;
          for (const resolve of session.stopResolvers.splice(0)) resolve(null);
          notify('recording');
          return false;
        }
        const canvasStream = canvas.captureStream(RECORD_FPS);
        session.canvasStream = canvasStream;
        const tracks = [...canvasStream.getVideoTracks()];
        if (!tracks.length) throw new Error('无法从画布取得视频轨道。');
        if (audioOk) {
          const audioStream = audio.getRecordingStream();
          if (audioStream && typeof audioStream.getAudioTracks === 'function') {
            for (const track of audioStream.getAudioTracks()) {
              if (track && track.readyState !== 'ended') {
                tracks.push(track);
                session.hasAudio = true;
              }
            }
          }
        }
        const stream = new window.MediaStream(tracks);
        session.stream = stream;
        const mime = pickRecorderMime();
        let recorder;
        try {
          recorder = createRecorder(stream, mime);
        } catch (ctorError) {
          throw new Error('无法创建 MediaRecorder：' + (ctorError && ctorError.message ? ctorError.message : ctorError));
        }
        session.mediaRecorder = recorder;
        session.mimeType = recorder.mimeType || mime || 'video/webm';
        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) session.chunks.push(event.data);
        };
        recorder.onerror = (event) => {
          const failure = (event && event.error) || new Error('MediaRecorder 运行中发生错误。');
          handleRecorderFailure(session, failure);
        };
        recorder.onstop = () => finalizeRecording(session);
        // 先让音频 epoch 真正到达 0 秒；音频采集链路有固定的流水线延迟，再让它先行一小段，
        // 然后才启动 MediaRecorder 与视觉时钟：容器时间 0 ↔ 音频内容 0 ↔ 画面 0。
        session.phase = 'starting';
        notify('recording');
        let audioAligned = false;
        if (session.hasAudio) {
          const started = await audio.playFrom(0);
          if (recording !== session || session.failed) return false;
          if (started) audioAligned = true;
        }
        if (audioAligned) {
          await sleepMs(RECORD_AUDIO_PREROLL_MS);
        }
        if (session.cancelled || recording !== session || session.failed) {
          audio.pause();
          if (recording === session) recording = null;
          stopCanvasStream(session);
          for (const resolve of session.stopResolvers.splice(0)) resolve(null);
          notify('recording');
          return false;
        }
        try {
          recorder.start(1000);
        } catch (startError) {
          throw new Error('MediaRecorder 无法开始录制：' + (startError && startError.message ? startError.message : startError));
        }
        const now = nowMs();
        // 画面从音频此刻的影片时间开始，与已经先行 preroll 的音频 epoch 对齐；
        // 录下的音轨相对容器时间线约超前 40–50 ms，与画面差控制在 60 ms 内。
        let startFilm = 0;
        if (audioAligned) {
          const et = audio.getTime();
          if (Number.isFinite(et)) startFilm = clamp(et, 0, 1);
        }
        session.startFilmTime = startFilm;
        time = startFilm;
        anchorTime = startFilm;
        anchorWall = now;
        ended = false;
        playing = true;
        clockHeld = false;
        playToken += 1;
        audioOp += 1;
        pauseSeq += 1;
        session.phase = 'recording';
        session.startedAt = now;
        notify('playing');
        notify('recording');
        notify('time');
        scheduleTick();
        return true;
      } catch (startFailure) {
        if (recording === session) recording = null;
        session.failed = true;
        playing = false;
        clockHeld = false;
        stopClock();
        stopCanvasStream(session);
        if (session.mediaRecorder && session.mediaRecorder.state !== 'inactive') {
          try { session.mediaRecorder.stop(); } catch { /* 录制器未成功启动 */ }
        }
        if (session.cancelled) {
          recordError = null;
        } else {
          recordError = toError(startFailure);
          console.error('[pelican-film] 录制启动失败：', startFailure);
        }
        for (const resolve of session.stopResolvers.splice(0)) resolve(null);
        notify('recording');
        notify('playing');
        return false;
      }
    })();
  }

  function stopRecording() {
    const session = recording;
    if (!session) return Promise.resolve(lastRecording ? publicSummary(lastRecording) : null);
    if (session.phase === 'preparing' || session.phase === 'starting') {
      session.cancelled = true;
      if (session.phase === 'starting') audio.pause();
      return new Promise((resolve) => { session.stopResolvers.push(resolve); });
    }
    if (session.phase === 'stopping') {
      return new Promise((resolve) => { session.stopResolvers.push(resolve); });
    }
    time = currentTime();
    stopClock();
    playing = false;
    clockHeld = false;
    ended = false;
    playToken += 1;
    audioOp += 1;
    pauseSeq += 1;
    audio.pause();
    safePaint();
    notify('playing');
    notify('time');
    const result = new Promise((resolve) => { session.stopResolvers.push(resolve); });
    stopRecorderSession(session, 'manual');
    return result;
  }

  /* ---------- 状态查询 ---------- */

  function getTime() {
    if (!ready) return clamp(time, 0, duration);
    return currentTime();
  }

  function getMoment() {
    const live = ready ? currentTime() : time;
    return describeMoment(timeline, chapters, live, duration);
  }

  function getState() {
    const live = ready ? currentTime() : clamp(time, 0, duration);
    const moment = describeMoment(timeline, chapters, live, duration);
    let recordingState = { active: false, phase: 'idle', duration: 0, filename: null, elapsed: 0, progress: 0, hasAudio: false };
    if (recording) {
      const elapsed = recording.phase === 'recording'
        ? Math.min(Math.max(0, live - recording.startFilmTime), recording.duration)
        : recording.phase === 'stopping' ? Math.min(Math.max(0, time - recording.startFilmTime), recording.duration) : 0;
      recordingState = {
        active: true,
        phase: recording.phase,
        duration: recording.duration,
        filename: recording.filename,
        elapsed,
        progress: recording.duration > 0 ? clamp(elapsed / recording.duration, 0, 1) : 0,
        hasAudio: recording.hasAudio
      };
    }
    const activeError = renderError || error;
    return {
      ready,
      playing,
      ended,
      time: live,
      duration,
      muted,
      fps: FPS,
      syncing: Boolean(playing && clockHeld),
      moment: {
        key: moment.key,
        kind: moment.kind,
        index: moment.index,
        order: moment.order,
        label: moment.label,
        titleZh: moment.titleZh,
        titleEn: moment.titleEn,
        era: moment.era,
        railIndex: moment.railIndex
      },
      error: activeError ? activeError.message : null,
      renderError: renderError ? renderError.message : null,
      audio: audio.info(),
      recording: recordingState,
      lastRecording: publicSummary(lastRecording),
      recordError: recordError ? recordError.message : null,
      canRecord: typeof window.MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function'
    };
  }

  /* ---------- 启动与生命周期 ---------- */

  function boot() {
    if (disposed) return Promise.reject(new Error('播放器已销毁。'));
    if (ready) return Promise.resolve(api);
    if (booting) return bootPromise;
    booting = true;
    error = null;
    document.documentElement.dataset.filmState = 'loading';
    bootPromise = (async () => {
      try {
        if (!ctx) throw new Error('浏览器未提供 Canvas 2D 上下文。');
        if (typeof loadStage !== 'function') throw new Error('缺少成片舞台加载器。');
        const stagePromise = loadStage();
        const timelinePromise = typeof loadTimeline === 'function'
          ? loadTimeline().catch((timelineError) => {
              console.warn('[pelican-film] 时间轴模块加载失败，使用内置回退文案：', timelineError);
              return null;
            })
          : Promise.resolve(null);
        const resolved = await Promise.all([stagePromise, timelinePromise]);
        const stageModule = resolved[0];
        const timelineModule = resolved[1];
        if (!stageModule || typeof stageModule.renderAt !== 'function') {
          throw new Error('src/main/index.js 未导出 renderAt(ctx, t)。');
        }
        renderAt = stageModule.renderAt;
        timeline = timelineModule && typeof timelineModule === 'object' ? timelineModule : null;
        const timelineDuration = Number(timeline && timeline.DURATION);
        const stageDuration = Number(stageModule.DURATION);
        duration = Number.isFinite(timelineDuration) && timelineDuration > 0
          ? timelineDuration
          : (Number.isFinite(stageDuration) && stageDuration > 0 ? stageDuration : DURATION_FALLBACK);
        chapters = getChapters(timeline);
        time = clamp(time, 0, duration);
        ended = time >= duration - 1e-9;
        ready = true;
        error = null;
        renderError = null;
        if (!safePaint()) throw renderError || new Error('首帧渲染失败。');
        document.documentElement.dataset.filmState = 'ready';
        readyDeferred.resolve(api);
        notify('ready');
        if (autoplayWanted && !disposed) {
          autoplayWanted = false;
          play();
        }
        return api;
      } catch (bootError) {
        const failure = toError(bootError);
        error = failure;
        ready = false;
        document.documentElement.dataset.filmState = 'error';
        console.error('[pelican-film] 成片初始化失败：', bootError);
        readyDeferred.reject(failure);
        notify('error');
        throw failure;
      } finally {
        booting = false;
      }
    })();
    bootPromise.catch(() => {});
    return bootPromise;
  }

  function retry() {
    if (ready) return Promise.resolve(api);
    if (booting) return bootPromise;
    error = null;
    renderError = null;
    bootPromise = null;
    readyDeferred = createDeferred();
    notify('boot');
    const attempt = boot();
    attempt.catch(() => {});
    return attempt;
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (playing) {
      playing = false;
      clockHeld = false;
      playToken += 1;
      audioOp += 1;
      stopClock();
    }
    if (recording) {
      const session = recording;
      session.failed = true;
      recording = null;
      stopCanvasStream(session);
      try {
        if (session.mediaRecorder && session.mediaRecorder.state !== 'inactive') session.mediaRecorder.stop();
      } catch { /* 页面卸载阶段忽略停止异常 */ }
    }
    audio.dispose();
    listeners.clear();
  }

  const api = {
    get ready() { return readyDeferred.promise; },
    get isReady() { return ready; },
    get isPlaying() { return playing; },
    get isRecording() { return Boolean(recording); },
    get error() { return renderError || error; },
    get duration() { return duration; },
    get FPS() { return FPS; },
    get muted() { return muted; },
    get audioState() { return audio.state; },
    get audioError() { return audio.error ? audio.error.message : null; },
    getState,
    getMoment,
    getChapters: () => chapters.map((chapter) => ({ ...chapter })),
    getTime,
    setTime,
    renderAt: setTime,
    play,
    pause,
    togglePlay,
    stepFrame,
    reset,
    setMuted,
    toggleMuted,
    startRecording,
    stopRecording,
    getLastRecording: () => (lastRecording ? { ...lastRecording } : null),
    retry,
    boot,
    subscribe,
    dispose
  };

  return api;
}
