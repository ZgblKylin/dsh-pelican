/**
 * 离线渲染：renderFilmOffline({ sampleRate }) → 完整 143s 立体声 AudioBuffer。
 * 与实时引擎共用同一套 score → arrange → instruments 合成代码与同一张全片图 graph.js。
 * 流程：先另起 OfflineAudioContext 离线渲染蒸汽波源素材（151.2 BPM / E 大调）；
 *       再在 OfflineAudioContext(2, 143*sr, sr) 中用其自身 suspend/resume 时钟滚动排程全部事件 + 磁带图
 *       → startRendering()。滚动窗口只保留约 1.25s 内的节点，避免未来事件的 gain/filter 链提前活跃。
 * 不依赖实时时钟（不使用 Date.now、setInterval、requestAnimationFrame 计时）。
 */
import { DURATION } from './score.js';
import { compileFilmEvents } from './arrange.js';
import { createFilmGraph, scheduleGraphEvent, makeRuntime } from './graph.js';
import { renderVaporwaveSource, scheduleVaporwave, VAPOR } from './vaporwave.js';

const CHUNK = 1048576; // offline.html 的传输分块大小（1 MiB）

/**
 * @param {{ sampleRate?: number, onStatus?: (s:object)=>void, cleanup?: boolean }} opts
 * @returns {Promise<AudioBuffer>} length = round(143*sampleRate), numberOfChannels = 2
 */
export async function renderFilmOffline({ sampleRate = 48000, onStatus = null, cleanup = true } = {}) {
  const sr = Math.max(8000, Math.round(Number(sampleRate) || 48000));
  const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!OAC) throw new Error('当前环境不支持 OfflineAudioContext');
  const status = (o) => { try { if (onStatus) onStatus(o); } catch {} };

  status({ phase: 'vapor-source', message: 'rendering 151.2 BPM / E-major smooth-jazz tape source…' });
  const sourceBuffer = await renderVaporwaveSource({ sampleRate: sr });
  const frames = Math.round(DURATION * sr);
  const ctx = new OAC(2, frames, sr);
  const graph = createFilmGraph(ctx, [ctx.destination]);
  graph.scheduleOutroFade(0, 0);

  const events = compileFilmEvents();
  const R = makeRuntime(ctx, null);
  // 磁带的 6 段 buffer source + 卷积混响（约十余个节点）可以一开始就接好。
  scheduleVaporwave(ctx, graph.filmPre, { fromFilm: VAPOR.start, filmToCtx: (t) => t, sourceBuffer, sampleRate: sr, track: () => {} });
  status({ phase: 'scheduling', message: 'preparing rolling OfflineAudioContext scheduler for ' + events.length + ' events…', events: events.length });

  // 关键：不能把未来 143s 的 3300+ 个事件一次性接进 OfflineAudioContext——未来事件的
  // gain/filter 链即使源尚未 start 也会被持续处理，从而慢到 6 分钟以上。
  // 这里用 OfflineAudioContext.suspend(T) 回调按 AudioContext 时间滚动排程：
  // 只保留未来约 1.25s 的节点，并在每个挂起点断开已经结束的事件。完全由离线时钟驱动。
  const ROLL_LOOKAHEAD = 1.25, ROLL_STEP = 0.5;
  const pending = [];
  let cursor = 0;
  const cleanupAt = (T) => {
    for (let i = pending.length - 1; i >= 0; i--) {
      if (pending[i].endAt <= T) {
        const res = pending[i].res;
        try { res.out.disconnect(); } catch {}
        for (const n of res.extras) { try { n.disconnect(); } catch {} }
        pending[i] = pending[pending.length - 1]; pending.pop();
      }
    }
  };
  const scheduleUntil = (filmT) => {
    while (cursor < events.length && events[cursor].t < filmT) {
      const ev = events[cursor++];
      const res = scheduleGraphEvent(ctx, graph, ev, ev.t, R);
      pending.push({ endAt: (res.endTime || ev.t) + 0.45, res });
    }
  };

  const canSuspend = typeof ctx.suspend === 'function';
  const rolling = cleanup && canSuspend;
  if (rolling) {
    scheduleUntil(ROLL_LOOKAHEAD);
    for (let T = ROLL_STEP; T < DURATION - 1e-6; T += ROLL_STEP) {
      const Ts = Math.round(T * 1000) / 1000;
      ctx.suspend(Ts).then(() => {
        try {
          cleanupAt(Ts);
          scheduleUntil(Ts + ROLL_LOOKAHEAD);
          if (onStatus && (Math.abs((Ts % 10) - 0) < 1e-6 || Ts >= DURATION - 1)) {
            status({ phase: 'rendering', message: 'OfflineAudioContext rolling @ ' + Ts.toFixed(1) + 's (scheduled ' + cursor + '/' + events.length + ', pending ' + pending.length + ')', cleanupAt: Ts, scheduled: cursor });
          }
        } finally { ctx.resume(); }
      }).catch(() => {});
    }
  } else {
    // 未启用滚动（调试/兼容无 suspend 的环境）：一次性排入全部事件
    for (const ev of events) { const res = scheduleGraphEvent(ctx, graph, ev, ev.t, R); if (cleanup) pending.push({ endAt: (res.endTime || ev.t) + 0.45, res }); }
    if (cleanup && canSuspend) {
      for (let T = 2; T < DURATION; T += 2) ctx.suspend(T).then(() => { try { cleanupAt(T); } finally { ctx.resume(); } }).catch(() => {});
    }
  }

  status({ phase: 'rendering', message: 'OfflineAudioContext.startRendering()…' });
  const rendered = await ctx.startRendering();
  if (rolling && cursor !== events.length) throw new Error('offline rolling scheduler missed events: ' + cursor + '/' + events.length);
  status({ phase: 'rendered', message: 'film rendered', frames: rendered.length, sampleRate: rendered.sampleRate });
  return rendered;
}

/** 把 AudioBuffer 编码为 16-bit PCM 立体声 WAV（RIFF/WAVE）。 */
export function audioBufferToWav(audioBuffer) {
  if (!audioBuffer || typeof audioBuffer.getChannelData !== 'function') throw new Error('audioBufferToWav: invalid AudioBuffer');
  const sr = audioBuffer.sampleRate, frames = audioBuffer.length;
  const chCount = Math.min(2, Math.max(1, audioBuffer.numberOfChannels || 1));
  const channels = 2;
  const dataLen = frames * channels * 2;
  const buffer = new ArrayBuffer(44 + dataLen);
  const view = new DataView(buffer);
  const wstr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  wstr(0, 'RIFF'); view.setUint32(4, 36 + dataLen, true); wstr(8, 'WAVE');
  wstr(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels, true);
  view.setUint32(24, sr, true); view.setUint32(28, sr * channels * 2, true); view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true);
  wstr(36, 'data'); view.setUint32(40, dataLen, true);
  const c0 = audioBuffer.getChannelData(0);
  const c1 = chCount > 1 ? audioBuffer.getChannelData(1) : c0;
  let off = 44;
  for (let i = 0; i < frames; i++) {
    let s0 = c0[i], s1 = c1[i];
    if (!(s0 === s0)) s0 = 0; // NaN → 0
    if (!(s1 === s1)) s1 = 0;
    s0 = s0 > 1 ? 1 : s0 < -1 ? -1 : s0;
    s1 = s1 > 1 ? 1 : s1 < -1 ? -1 : s1;
    let q0 = Math.round(s0 * (s0 < 0 ? 32768 : 32767)); if (q0 > 32767) q0 = 32767; else if (q0 < -32768) q0 = -32768;
    let q1 = Math.round(s1 * (s1 < 0 ? 32768 : 32767)); if (q1 > 32767) q1 = 32767; else if (q1 < -32768) q1 = -32768;
    view.setInt16(off, q0, true); view.setInt16(off + 2, q1, true); off += 4;
  }
  return buffer;
}

export { DURATION, CHUNK };
export default { renderFilmOffline, audioBufferToWav };
