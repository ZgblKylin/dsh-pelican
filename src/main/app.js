import * as TL from '../beat/timeline.js';
import * as stage from './stage.js';
import { recordWebM, downloadBlob } from './export-webm.js';

const params = new URLSearchParams(location.search);
const frameMode = params.has('frame') || params.has('preview');
if (frameMode) document.body.classList.add('frame-mode');

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d', { alpha: false });

const api = {
  canvas, ctx, timeline: TL, stage,
  duration: TL.DURATION, ready: false, error: null, mode: frameMode ? 'frame' : 'app',
  renderAt(t) { api.error = null; try { stage.renderAt(ctx, t); } catch (err) { api.error = err; throw err; } return true; },
  renderPreview(id, local = 1.0) { api.error = null; try { return stage.renderPreview(ctx, id, local); } catch (err) { api.error = err; throw err; } },
  get missing() { return stage.MISSING; },
  get scenes() { return stage.SCENES; },
};
window.__pelican = api;

await stage.loadScenes();

if (frameMode) {
  try {
    const only = params.get('only') || params.get('scene');
    if (only) {
      const local = parseFloat(params.get('local') ?? params.get('t') ?? '1.0');
      stage.renderPreview(ctx, only, local);
      api.mode = 'preview';
    } else {
      const t = parseFloat(params.get('t') || '0');
      stage.renderAt(ctx, t);
    }
  } catch (err) {
    api.error = err;
    try { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#200'; ctx.fillRect(0, 0, 1920, 1080); ctx.fillStyle = '#f88'; ctx.font = '32px monospace'; ctx.fillText('场景渲染失败: ' + err.message, 60, 120); } catch {}
  }
  api.ready = true;
} else {
  // ---------------- 交互播放模式 ----------------
  const $ = (id) => document.getElementById(id);
  const loading = $('loading'), playBtn = $('playBtn'), seek = $('seek'), timecode = $('timecode'), eraName = $('eraName'), muteBtn = $('muteBtn'), recordBtn = $('recordBtn'), statusLeft = $('statusLeft');
  let audioEngine = null;
  let usingFallback = false;
  let playing = false;
  let recording = false;
  let muted = false;
  let currentTime = 0;
  let resumeAfterScrub = false;
  let lastFrame = -1;

  // 无音频时的可视化回退时钟（正常环境使用 Web Audio 时钟）
  const fallback = (() => {
    let base = 0, started = 0, running = false;
    return {
      duration: TL.DURATION,
      async prepare() {},
      async play(from = 0) { base = from; started = performance.now(); running = true; },
      pause() { if (running) { base = this.getTime(); running = false; } },
      async resume() { started = performance.now(); running = true; },
      async seek(t) { base = t; started = performance.now(); },
      getTime() { return running ? Math.min(TL.DURATION, base + (performance.now() - started) / 1000) : base; },
      setMuted() {},
      getStream() { return null; },
      async dispose() {},
    };
  })();

  try {
    const mod = await import('../../audio/engine.js');
    audioEngine = await mod.createAudioEngine();
    window.__pelican.audioEngine = audioEngine;
  } catch (err) {
    console.warn('音频引擎载入失败，使用静音时钟回退：', err);
    usingFallback = true;
    audioEngine = fallback;
    statusLeft.textContent = '音频引擎不可用（' + (err && err.message || err) + '）';
  }

  const fmt = (s) => { s = Math.max(0, Math.min(TL.DURATION, s)); const m = Math.floor(s / 60), sec = Math.floor(s % 60); return m + ':' + String(sec).padStart(2, '0'); };

  function eraLabel(t) {
    const seam = TL.seamAt(t);
    const info = seam ? seam.ui : TL.infoAt(t);
    if (!info) return '';
    if (info.kind === 'intro' || info.kind === 'outro' || info.id === 'intro' || info.id === 'outro') return info.zh;
    const n = info.n || (TL.ERAS.findIndex(e => e.id === info.id) + 1);
    return '第 ' + n + ' / 21 章 · ' + info.zh + ' · ' + info.years;
  }

  function updateUI(t, force = false) {
    if (recording) return;
    if (force || Math.abs(t - Number(seek.value)) > 0.01) seek.value = String(Math.min(TL.DURATION, Math.max(0, t)));
    timecode.textContent = fmt(t) + ' / ' + fmt(TL.DURATION);
    const label = eraLabel(t);
    if (eraName.textContent !== label) eraName.textContent = label;
  }

  function drawAt(t) {
    if (t === lastFrame && !recording) return;
    lastFrame = t;
    try { stage.renderAt(ctx, t); } catch (err) {
      console.error(err); statusLeft.textContent = '渲染出错：' + (err && err.message || err);
    }
  }

  function setPlayingState(v) {
    playing = v;
    playBtn.textContent = playing ? '⏸ 暂停' : '▶ 播放';
    playBtn.disabled = recording;
  }

  async function play() {
    if (recording) return;
    if (currentTime >= TL.DURATION - 0.02) currentTime = 0;
    playBtn.disabled = true;
    try {
      if (!audioEngine) throw new Error('音频引擎不可用');
      statusLeft.textContent = '正在准备声音（首次合成约需数秒）…';
      await audioEngine.play(currentTime);
      if (audioEngine.setMuted) audioEngine.setMuted(muted);
      setPlayingState(true);
      if (usingFallback) statusLeft.textContent = '静音预览模式：音频引擎未载入';
      else statusLeft.textContent = '正在播放 · 过框时注意画框与车铃同步';
    } catch (err) {
      console.error(err);
      setPlayingState(false);
      statusLeft.textContent = '无法播放：' + (err && err.message || err);
    } finally {
      playBtn.disabled = recording;
    }
  }

  function pause() {
    if (recording) return;
    if (audioEngine) { try { audioEngine.pause(); currentTime = audioEngine.getTime(); } catch { currentTime = currentTime; } }
    setPlayingState(false);
    drawAt(currentTime); updateUI(currentTime, true);
    playBtn.textContent = '▶ 播放';
  }

  async function togglePlay() {
    if (recording) return;
    if (playing) pause(); else await play();
  }

  playBtn.addEventListener('click', togglePlay);

  seek.addEventListener('pointerdown', () => { if (recording) return; resumeAfterScrub = playing; if (playing) { try { audioEngine.pause(); } catch {} setPlayingState(false); } });
  seek.addEventListener('input', () => {
    if (recording) return;
    currentTime = parseFloat(seek.value);
    drawAt(currentTime);
    timecode.textContent = fmt(currentTime) + ' / ' + fmt(TL.DURATION);
    eraName.textContent = eraLabel(currentTime);
  });
  seek.addEventListener('change', async () => {
    if (recording) return;
    currentTime = Math.max(0, Math.min(TL.DURATION, parseFloat(seek.value)));
    if (resumeAfterScrub) {
      resumeAfterScrub = false;
      playBtn.disabled = true;
      try {
        await audioEngine.play(currentTime);
        if (audioEngine.setMuted) audioEngine.setMuted(muted);
        setPlayingState(true);
      } catch (err) { statusLeft.textContent = '跳转失败：' + (err && err.message || err); }
      playBtn.disabled = recording;
    } else {
      drawAt(currentTime); updateUI(currentTime, true);
    }
  });
  // 点击进度条轨道（不拖动）也生效
  seek.addEventListener('pointerup', () => { resumeAfterScrub = false; });

  muteBtn.addEventListener('click', () => {
    muted = !muted;
    muteBtn.textContent = muted ? '🔇 静音' : '🔊 声音';
    if (audioEngine && audioEngine.setMuted) audioEngine.setMuted(muted);
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.code === 'KeyM') { muteBtn.click(); }
    else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
      if (recording) return;
      e.preventDefault();
      resumeAfterScrub = playing;
      if (playing) { try { audioEngine.pause(); } catch {} setPlayingState(false); }
      currentTime = Math.max(0, Math.min(TL.DURATION, currentTime + (e.code === 'ArrowRight' ? 1 : -1)));
      seek.value = String(currentTime);
      if (resumeAfterScrub) { resumeAfterScrub = false; audioEngine.play(currentTime).then(() => { if (audioEngine.setMuted) audioEngine.setMuted(muted); setPlayingState(true); }); }
      else { drawAt(currentTime); updateUI(currentTime, true); }
    }
  });

  async function startRecording() {
    if (recording) return;
    let resumeWasPlaying = playing;
    if (playing) { try { audioEngine.pause(); } catch {} setPlayingState(false); }
    recording = true;
    resumeAfterScrub = false;
    playBtn.disabled = true; seek.disabled = true; muteBtn.disabled = true;
    recordBtn.classList.add('recording'); recordBtn.textContent = '● 录制中…';
    statusLeft.innerHTML = '准备录制完整成片（143 秒，实时捕获，请勿切换标签页）…';
    currentTime = 0; lastFrame = -1;
    try {
      const blob = await recordWebM({
        canvas, engine: audioEngine, from: 0, to: TL.DURATION, fps: 30,
        onProgress: (t) => {
          currentTime = t;
          drawAt(t);
          seek.value = String(Math.min(TL.DURATION, t));
          timecode.textContent = fmt(t) + ' / ' + fmt(TL.DURATION);
          eraName.textContent = eraLabel(t);
          const pct = Math.min(100, Math.round(t / TL.DURATION * 100));
          recordBtn.textContent = '● 录制中 ' + pct + '%';
          statusLeft.innerHTML = '正在录制带完整配乐与车铃的 WebM（' + fmt(t) + ' / 2:23）…请保持本标签页在前台，勿最小化或切换。';
        },
        onStatus: (s) => { statusLeft.textContent = s; },
      });
      const url = downloadBlob(blob, 'pelican-test-1080p.webm');
      statusLeft.innerHTML = '录制完成：' + (blob.size / 1048576).toFixed(1) + ' MB，已触发下载 <a href="' + url + '" download="pelican-test-1080p.webm">若未自动下载，点此保存 pelican-test-1080p.webm</a>';
      currentTime = TL.DURATION; drawAt(currentTime); updateUI(currentTime, true);
    } catch (err) {
      console.error(err);
      statusLeft.textContent = '录制失败：' + (err && err.message || err) + '（需要 Chrome / Edge 的 MediaRecorder 与 Web Audio 支持）';
      try { audioEngine.pause(); } catch {}
    } finally {
      recording = false;
      setPlayingState(false);
      playBtn.disabled = false; seek.disabled = false; muteBtn.disabled = false;
      recordBtn.classList.remove('recording'); recordBtn.textContent = '● 录制并导出 WebM';
    }
  }
  recordBtn.addEventListener('click', startRecording);

  api.play = play; api.pause = pause; api.seek = async (t) => { currentTime = t; await audioEngine.play(t); setPlayingState(true); };
  api.getTime = () => (playing ? audioEngine.getTime() : currentTime);

  // 预热尾声展墙的 21 个定格画面，避免实时播放到尾声时首次绘制卡顿
  try {
    if (stage.SCENES.outro && typeof stage.SCENES.outro.prewarm === 'function') {
      const sub = loading.querySelector('.sub'); if (sub) sub.textContent = '正在预热二十一份答卷…';
      await new Promise(r => setTimeout(r, 20));
      stage.SCENES.outro.prewarm();
    }
  } catch (err) { console.warn('预热尾声失败（不影响播放）:', err); }

  // 首帧
  drawAt(0); updateUI(0, true);
  loading.classList.add('hidden');
  api.ready = true;

  let lastShown = -1;
  function loop() {
    if (playing && !recording) {
      let t = 0;
      try { t = audioEngine.getTime(); } catch { t = currentTime; }
      if (t >= TL.DURATION) {
        t = TL.DURATION;
        try { audioEngine.pause(); } catch {}
        setPlayingState(false);
        currentTime = t;
      } else {
        currentTime = t;
      }
      drawAt(t);
      updateUI(t);
      if (!recording) {
        const label = eraLabel(t);
        if (label !== eraName.textContent) eraName.textContent = label;
        timecode.textContent = fmt(t) + ' / ' + fmt(TL.DURATION);
      }
    }
    if (recording) {
      // 录制时由 onProgress 驱动时间显示与绘制；仍需保持画面循环以更新 canvas 捕获流
      let t = 0; try { t = audioEngine.getTime(); } catch { t = currentTime; }
      if (t !== lastFrame) drawAt(t);
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}