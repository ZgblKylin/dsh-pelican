/**
 * 实时 Web Audio 音频引擎：createAudioEngine() → AudioEngine。
 *
 * 说明：
 *  - prepare(): 创建 AudioContext（可在用户手势内同步创建）→ resume → 用 OfflineAudioContext
 *    预渲染蒸汽波磁带源缓冲 → 建好持久 monitorGain（本地监听/静音）与 streamDest（录音流）。
 *  - play(fromTime): 先停止旧会话，再以 AudioContext.currentTime 为锚点重新建立一张全片图。
 *    全片 3300+ 个事件的确定性事件表一次编译完成；Web Audio 节点按 AudioContext 时钟以 4s
 *    前瞻窗口流式创建（等价于按时钟调度全部事件，但避免一次性把上万个节点挂在实时图上）。
 *  - pause()/resume()/seek() 都通过重建会话实现；getStream() 返回的 MediaStream 自 prepare 起
 *    保持不变，不随暂停/拖动而更换。
 *  - setMuted() 只改 monitorGain，录音流仍完整输出。
 */
import { DURATION } from './score.js';
import { compileFilmEvents } from './arrange.js';
import { createFilmGraph, scheduleGraphEvent, makeRuntime } from './graph.js';
import { renderVaporwaveSource, scheduleVaporwave, VAPOR } from './vaporwave.js';

const LOOKAHEAD_SEC = 4.0;
const TICK_MS = 80;
const START_DELAY = 0.06;
// 仅在 seek 进入某段中段时补发“正在持续”的长音（不重触发车铃/短音/拨弦）
const SUSTAIN_INSTS = new Set([
  'lowStrings', 'cello', 'violinLead', 'tremoloStrings', 'tremoloLow', 'warmPad',
  'boneFlute', 'dizi', 'xiao', 'mayaOcarina', 'fmSax', 'tubeHum', 'churchOrgan',
  'electrify', 'screamCluster', 'introAmbience', 'fretlessBass', 'fmEPiano',
]);

function lowerBound(events, t) {
  let lo = 0, hi = events.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (events[mid].t < t) lo = mid + 1; else hi = mid; }
  return lo;
}

export class AudioEngine {
  constructor() {
    this.duration = DURATION;
    this._ctx = null;
    this._monitorGain = null;
    this._streamDest = null;
    this._prepPromise = null;
    this._prepared = false;
    this._vaporBuffer = null;
    this._events = null;
    this._playing = false;
    this._pausedAt = 0;
    this._anchorCtx = 0;
    this._anchorFilm = 0;
    this._session = null;
    this._timer = null;
    this._endTimer = null;
    this._token = 0;
    this._muted = false;
    this._disposed = false;
  }

  get isPlaying() { return !!this._playing; }
  get muted() { return !!this._muted; }
  get state() { return this._disposed ? 'disposed' : this._playing ? 'playing' : 'paused'; }

  _ensureContext() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) throw new Error('当前环境不支持 Web Audio API');
    let ctx;
    try { ctx = new AC({ sampleRate: 48000, latencyHint: 'playback' }); } catch { ctx = new AC(); }
    this._ctx = ctx;
    this._monitorGain = ctx.createGain(); this._monitorGain.gain.value = this._muted ? 0 : 1;
    this._monitorGain.connect(ctx.destination);
    if (typeof ctx.createMediaStreamDestination !== 'function') throw new Error('当前浏览器不支持 MediaStreamAudioDestinationNode');
    this._streamDest = ctx.createMediaStreamDestination();
  }

  /** 创建 AudioContext / 预渲染磁带源 / 建好监听与录音分路。可重复调用；第一次自动调用由 play 完成。 */
  prepare() {
    if (this._disposed) return Promise.reject(new Error('AudioEngine 已 dispose'));
    if (this._prepared) return Promise.resolve();
    if (!this._ctx) this._ensureContext();
    if (!this._prepPromise) {
      // 在用户手势的同步栈内尽量先触发一次 resume
      try { const p = this._ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch {}
      this._prepPromise = (async () => {
        try {
          if (this._ctx.state === 'suspended') {
            await Promise.race([this._ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 200))]);
          }
        } catch {}
        if (!this._vaporBuffer) this._vaporBuffer = await renderVaporwaveSource({ sampleRate: this._ctx.sampleRate });
        if (!this._events) this._events = compileFilmEvents();
        this._prepared = true;
      })().catch((err) => { this._prepPromise = null; throw err; });
    }
    return this._prepPromise;
  }

  async _resumeContext() {
    const ctx = this._ctx; if (!ctx) return;
    if (ctx.state === 'suspended') {
      try { await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 250))]); } catch {}
    }
  }

  /** 从全片时间 fromTime 开始/重新开始完整播放。 */
  async play(fromTime = 0) {
    if (this._disposed) throw new Error('AudioEngine 已 dispose');
    let t = Number(fromTime); if (!Number.isFinite(t)) t = 0;
    t = Math.max(0, Math.min(this.duration, t));
    const token = ++this._token;
    await this.prepare();
    if (token !== this._token || this._disposed) return;
    await this._resumeContext();
    if (token !== this._token || this._disposed) return;
    this._startAt(t);
  }

  _startAt(t) {
    const ctx = this._ctx, events = this._events;
    this._stopSession();
    const graph = createFilmGraph(ctx, [this._monitorGain, this._streamDest]);
    const anchorCtx = ctx.currentTime + START_DELAY;
    const anchorFilm = t;
    graph.scheduleOutroFade(t, anchorCtx);
    const s = { graph, sources: [], cleanup: [], cursor: lowerBound(events, t - 1e-4), R: null, tape: null };
    s.R = makeRuntime(ctx, (src) => { s.sources.push(src); });
    this._session = s; this._anchorCtx = anchorCtx; this._anchorFilm = anchorFilm; this._pausedAt = t; this._playing = true;
    // seek 进入长音中段：补发剩余时值，避免和弦/长音中途“消失”
    const lo = lowerBound(events, t - 2.6);
    for (let i = lo; i < s.cursor; i++) {
      const ev = events[i];
      if (!SUSTAIN_INSTS.has(ev.inst)) continue;
      const dur = ev.dur ?? 0;
      const remain = ev.t + dur - t;
      if (remain > 0.04) this._scheduleOne({ ...ev, dur: remain }, anchorCtx, s);
    }
    // 蒸汽波磁带：只要播放范围内还包含 113–119.6，就在会话建立时整体接入（仅 1 套磁带图）
    if (t < VAPOR.fadeEnd) {
      const startFilm = Math.max(t, VAPOR.start);
      if (startFilm < VAPOR.fadeEnd) {
        s.tape = scheduleVaporwave(ctx, graph.filmPre, {
          fromFilm: startFilm,
          filmToCtx: (ft) => anchorCtx + (ft - anchorFilm),
          sourceBuffer: this._vaporBuffer,
          sampleRate: ctx.sampleRate,
          track: s.R.track,
        });
      }
    }
    this._scheduleAhead();
    this._timer = setInterval(() => { try { this._scheduleAhead(); } catch (err) { console.error('[audio] lookahead error', err); } }, TICK_MS);
    const msToEnd = Math.max(0, (anchorCtx + (this.duration - t) - ctx.currentTime) * 1000);
    this._endTimer = setTimeout(() => { if (this._session === s) this._finish(); }, msToEnd + 40);
  }

  _scheduleOne(ev, when, s) {
    const ctx = this._ctx;
    const now = ctx.currentTime;
    if (when < now - 0.015) {
      // 轻微迟到的车铃仍立即触发，避免边界丢铃；其余过时事件丢弃，防止补发爆音
      if (ev.inst === 'bikeBell' && when > now - 0.3) when = now; else return;
    }
    const res = scheduleGraphEvent(ctx, s.graph, ev, when, s.R);
    s.cleanup.push({ endAt: (res.endTime || when) + 0.4, res });
  }

  _scheduleAhead() {
    const s = this._session; if (!s || !this._playing) return;
    const ctx = this._ctx, now = ctx.currentTime;
    const filmNow = Math.min(this.duration, this._anchorFilm + Math.max(0, now - this._anchorCtx));
    const horizon = Math.min(this.duration, filmNow + LOOKAHEAD_SEC);
    const events = this._events;
    while (s.cursor < events.length && events[s.cursor].t <= horizon + 1e-6) {
      const ev = events[s.cursor++];
      this._scheduleOne(ev, this._anchorCtx + (ev.t - this._anchorFilm), s);
    }
    // 清理已经结束的事件外接节点（换出 swap-pop），控制实时图规模
    for (let i = s.cleanup.length - 1; i >= 0; i--) {
      const c = s.cleanup[i];
      if (c.endAt <= now) {
        try { c.res.out.disconnect(); } catch {}
        for (const n of c.res.extras) { try { n.disconnect(); } catch {} }
        s.cleanup[i] = s.cleanup[s.cleanup.length - 1]; s.cleanup.pop();
      }
    }
    if (filmNow >= this.duration - 0.004) this._finish();
  }

  _finish() {
    if (!this._session) return;
    this._playing = false; this._pausedAt = this.duration; this._anchorFilm = this.duration;
    this._stopSession();
  }

  _stopSession() {
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    if (this._endTimer) { clearTimeout(this._endTimer); this._endTimer = null; }
    const s = this._session; this._session = null;
    if (!s) return;
    for (const src of s.sources) { try { src.stop(); } catch {} }
    s.sources.length = 0; s.cleanup.length = 0;
    try { s.graph.disconnectAll(); } catch {}
  }

  /** 冻结全片时间（同步方法）。 */
  pause() {
    if (this._disposed) return;
    this._token++;
    const t = this.getTime();
    this._stopSession();
    this._playing = false; this._pausedAt = t; this._anchorFilm = t;
  }

  /** 从暂停位置继续（若未播过则从 0 开始）。 */
  async resume() {
    if (this._disposed) throw new Error('AudioEngine 已 dispose');
    if (this._playing) return;
    await this.play(this._pausedAt);
  }

  /** 播放中：从新位置重新调度；暂停中：仅更新位置，resume 后从此处继续。 */
  async seek(fromTime = 0) {
    if (this._disposed) throw new Error('AudioEngine 已 dispose');
    let t = Number(fromTime); if (!Number.isFinite(t)) t = 0;
    t = Math.max(0, Math.min(this.duration, t));
    if (this._playing) { await this.play(t); }
    else { this._token++; this._stopSession(); this._pausedAt = t; this._anchorFilm = t; }
  }

  /** 当前全片播放时间（秒）：播放中跟随 AudioContext 时钟，暂停时冻结。 */
  getTime() {
    if (this._playing && this._ctx) {
      const raw = this._anchorFilm + Math.max(0, this._ctx.currentTime - this._anchorCtx);
      return Math.min(this.duration, Math.max(this._anchorFilm, raw));
    }
    return Math.max(0, Math.min(this.duration, this._pausedAt));
  }

  /** 只静音本地监听 monitorGain；getStream() 的录音流不受影响。 */
  setMuted(muted) {
    this._muted = !!muted;
    if (this._monitorGain && this._ctx) {
      const now = this._ctx.currentTime, p = this._monitorGain.gain, target = this._muted ? 0 : 1;
      try {
        const cur = p.value;
        p.cancelScheduledValues(now); p.setValueAtTime(cur, now); p.linearRampToValueAtTime(target, now + 0.012);
      } catch { try { p.value = target; } catch {} }
    }
  }

  /** 稳定的录音用 MediaStream（prepare 后可用；跨 play/pause/seek 不更换）。 */
  getStream() { return this._streamDest ? this._streamDest.stream : null; }

  async dispose() {
    if (this._disposed) return;
    this._disposed = true; this._token++;
    this._playing = false; this._pausedAt = 0;
    this._stopSession();
    try { if (this._monitorGain) this._monitorGain.disconnect(); } catch {}
    try { if (this._streamDest) for (const tr of this._streamDest.stream.getTracks()) tr.stop(); } catch {}
    const ctx = this._ctx;
    this._ctx = null; this._monitorGain = null; this._streamDest = null;
    this._vaporBuffer = null; this._events = null; this._prepPromise = null; this._prepared = false;
    if (ctx) { try { await ctx.close(); } catch {} }
  }
}

export async function createAudioEngine() {
  return new AudioEngine();
}

export default createAudioEngine;
