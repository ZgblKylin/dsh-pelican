/**
 * 成片播放页的界面绑定：控制条、章节刻度、提示与键盘快捷键。
 * 只读取控制器状态并调用其公开方法，不直接触碰渲染或音频实现。
 */

import { FPS, RAIL_COLORS, RECORD_FILENAME, formatClock, formatBytes, formatShortClock } from './config.js';

function setText(element, text) {
  if (element && element.textContent !== text) element.textContent = text;
}

export function initFilmUi({ api, params = {} } = {}) {
  const byId = (id) => document.getElementById(id);
  const root = document.documentElement;
  const els = {
    veil: byId('veil'),
    veilTitle: byId('veilTitle'),
    veilDetail: byId('veilDetail'),
    veilRetry: byId('veilRetry'),
    eraIndex: byId('eraIndex'),
    eraEn: byId('eraEn'),
    eraTitle: byId('eraTitle'),
    timeCurrent: byId('timeCurrent'),
    timeTotal: byId('timeTotal'),
    chapterRail: byId('chapterRail'),
    slider: byId('scrubber'),
    playButton: byId('playButton'),
    playLabel: byId('playLabel'),
    muteButton: byId('muteButton'),
    muteLabel: byId('muteLabel'),
    audioChip: byId('audioChip'),
    audioNote: byId('audioNote'),
    playState: byId('playState'),
    playStateText: byId('playStateText'),
    recordButton: byId('recordButton'),
    recordLabel: byId('recordLabel'),
    downloadLink: byId('downloadLink'),
    recordNote: byId('recordNote'),
    recordMeter: byId('recordMeter'),
    recordMeterFill: byId('recordMeterFill'),
    canvas: byId('film-canvas'),
    screenMount: byId('screenMount')
  };

  let railButtons = [];
  let activeMomentKey = null;
  let scrubHeld = false;
  let resumeAfterScrub = false;
  let lastSliderValue = null;
  let lastTimeText = '';
  let retryReloadsPage = false;

  /* ---------- 章节刻度 ---------- */

  function buildRail() {
    const rail = els.chapterRail;
    if (!rail) return;
    const chapters = api.getChapters();
    rail.textContent = '';
    railButtons = [];
    if (!chapters.length) {
      rail.hidden = true;
      return;
    }
    rail.hidden = false;
    const total = Number(api.duration) || 143;
    const first = chapters[0];
    const last = chapters[chapters.length - 1];
    const spans = [Math.max(0.001, first.start), ...chapters.map((chapter) => Math.max(0.001, chapter.end - chapter.start)), Math.max(0.001, total - last.end)];
    rail.style.gridTemplateColumns = spans.map((span) => span + 'fr').join(' ');
    const add = (key, color, title, ariaLabel, onClick) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chapter';
      button.dataset.railKey = key;
      button.style.setProperty('--rail-color', color);
      button.title = title;
      button.setAttribute('aria-label', ariaLabel);
      button.addEventListener('click', (event) => {
        onClick();
        if (event.detail > 0) button.blur();
      });
      rail.appendChild(button);
      railButtons.push(button);
    };
    add('rail:0', 'rgba(240,231,211,.3)', '序幕 · 鹈鹕骑行艺术通史', '跳到序幕', () => api.setTime(0));
    chapters.forEach((chapter, index) => {
      const number = String(index + 1).padStart(2, '0');
      const era = chapter.era ? '（' + chapter.era + '）' : '';
      add('rail:' + (index + 1), RAIL_COLORS[index % RAIL_COLORS.length], number + ' · ' + chapter.titleZh + ' · ' + chapter.era, '跳到第 ' + (index + 1) + ' 章 ' + chapter.titleZh + era, () => api.setTime(chapter.center));
    });
    add('rail:' + (chapters.length + 1), 'rgba(240,231,211,.3)', '尾声 · 新闻发布会', '跳到尾声 新闻发布会', () => api.setTime(Math.min(total, last.end + 4)));
    activeMomentKey = null;
    syncMoment(true);
  }

  function syncMoment(force = false) {
    const moment = api.getMoment();
    if (!force && moment.key === activeMomentKey) return;
    const previous = activeMomentKey;
    activeMomentKey = moment.key;
    setText(els.eraIndex, moment.order);
    setText(els.eraEn, moment.titleEn || '');
    setText(els.eraTitle, moment.label);
    if (els.eraTitle && previous !== null) {
      els.eraTitle.classList.remove('is-swap');
      void els.eraTitle.offsetWidth;
      els.eraTitle.classList.add('is-swap');
    }
    const currentKey = 'rail:' + moment.railIndex;
    for (const button of railButtons) {
      if (button.dataset.railKey === currentKey) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
  }

  /* ---------- 时间与录制进度 ---------- */

  function syncTime() {
    const state = api.getState();
    const t = state.time;
    const clock = formatClock(t);
    if (clock !== lastTimeText) {
      lastTimeText = clock;
      setText(els.timeCurrent, clock);
    }
    if (els.slider) {
      const value = String(Math.round(t * 1000) / 1000);
      if (!scrubHeld && lastSliderValue !== value) {
        els.slider.value = value;
        lastSliderValue = value;
      } else if (scrubHeld) {
        lastSliderValue = null;
      }
      const progress = state.duration > 0 ? Math.min(100, Math.max(0, (t / state.duration) * 100)) : 0;
      els.slider.style.setProperty('--progress', progress.toFixed(3) + '%');
      els.slider.setAttribute('aria-valuetext', clock + ' · ' + state.moment.label);
    }
    syncMoment();
    if (state.recording.active) syncRecordProgress(state);
  }

  function syncRecordProgress(state) {
    const rec = state.recording;
    if (els.recordNote) els.recordNote.setAttribute('aria-live', rec.active && rec.phase === 'recording' ? 'off' : 'polite');
    if (els.recordMeter) {
      els.recordMeter.hidden = !rec.active;
      const pct = rec.active ? Math.round(rec.progress * 100) : 0;
      els.recordMeter.setAttribute('aria-valuenow', String(pct));
      if (els.recordMeterFill) els.recordMeterFill.style.width = (rec.active ? rec.progress * 100 : 0).toFixed(2) + '%';
    }
    syncRecordNote(state);
  }

  /* ---------- 播放状态 ---------- */

  function describeStatus(state) {
    if (!state.ready) {
      if (state.error) return { key: 'error', text: '载入失败' };
      return { key: 'loading', text: '载入中' };
    }
    if (state.recording.active) {
      if (state.recording.phase === 'preparing' || state.recording.phase === 'starting') return { key: 'preparing', text: '准备录制' };
      if (state.recording.phase === 'stopping') return { key: 'finalizing', text: '封装中' };
      return { key: 'recording', text: '录制中' };
    }
    if (state.error) return { key: 'error', text: '渲染异常' };
    if (state.ended) return { key: 'ended', text: '已结束' };
    if (state.playing) return { key: 'playing', text: '正在播放' };
    return { key: 'paused', text: '已暂停' };
  }

  function syncPlaying() {
    const state = api.getState();
    if (els.playButton) {
      els.playButton.dataset.playing = state.playing ? 'true' : 'false';
      const playAction = state.ended ? '重播' : state.playing ? '暂停' : '播放';
      const title = state.ended ? '从头重播（空格）' : state.playing ? '暂停（空格）' : '播放（空格）';
      els.playButton.setAttribute('aria-label', playAction);
      els.playButton.title = title;
      setText(els.playLabel, playAction);
    }
    const status = describeStatus(state);
    if (els.playState) els.playState.dataset.state = status.key;
    setText(els.playStateText, status.text);
  }

  function syncAudio() {
    const state = api.getState();
    const audioState = state.audio.state;
    const textMap = { idle: state.muted ? '配乐待启 · 已静音' : '配乐待启', loading: '配乐合成中…', ready: state.muted ? '配乐就绪 · 已静音' : '配乐就绪', error: '配乐不可用' };
    if (els.audioChip) {
      els.audioChip.dataset.state = audioState;
      els.audioChip.title = state.audio.error ? '配乐不可用：' + state.audio.error : '程序合成配乐状态';
    }
    setText(els.audioNote, textMap[audioState] || '配乐');
    if (els.muteButton) {
      els.muteButton.setAttribute('aria-pressed', state.muted ? 'true' : 'false');
      els.muteButton.setAttribute('aria-label', state.muted ? '取消静音' : '静音');
      els.muteButton.title = state.muted ? '取消静音（M）' : '静音（M）';
      setText(els.muteLabel, state.muted ? '取消静音' : '静音');
    }
  }

  /* ---------- 录制界面 ---------- */

  function syncRecordButton(state) {
    if (!els.recordButton) return;
    const rec = state.recording;
    let label = '录制并导出 WebM 视频';
    let disabled = !state.ready || Boolean(state.error && !state.ready);
    let ariaLabel = label;
    if (rec.active) {
      if (rec.phase === 'preparing' || rec.phase === 'starting') { label = '正在准备录制…'; disabled = true; }
      else if (rec.phase === 'stopping') { label = '正在封装 WebM…'; disabled = true; }
      else { label = '停止录制并保存'; ariaLabel = '停止录制并保存已录制的 WebM'; }
    } else if (state.ready && !state.canRecord) {
      label = '当前浏览器不支持 WebM 录制';
      disabled = true;
    }
    setText(els.recordLabel, label);
    els.recordButton.disabled = disabled;
    els.recordButton.dataset.recording = rec.active ? 'true' : 'false';
    els.recordButton.setAttribute('aria-label', ariaLabel);
    els.recordButton.title = rec.active && rec.phase === 'recording' ? '再次点击可提前结束并保存' : '';
    syncDownloadLink(state);
  }

  function syncDownloadLink(state) {
    const link = els.downloadLink;
    if (!link) return;
    const last = state.lastRecording;
    if (last && last.url && !state.recording.active) {
      link.hidden = false;
      link.href = last.url;
      link.setAttribute('download', last.filename);
      link.textContent = '再次下载 ' + last.filename;
      link.title = '浏览器未自动保存时，可点击这里再次下载';
    } else {
      link.hidden = true;
      link.removeAttribute('href');
      link.removeAttribute('download');
    }
  }

  function syncRecordNote(state = api.getState()) {
    if (!els.recordNote) return;
    const rec = state.recording;
    let text = '';
    let tone = 'idle';
    if (rec.active) {
      if (rec.phase === 'preparing') { text = '正在合成配乐并准备画布与音轨…'; tone = 'busy'; }
      else if (rec.phase === 'starting') { text = '正在等待配乐到达片头 0 秒并对齐画面起点…'; tone = 'busy'; }
      else if (rec.phase === 'stopping') { text = '正在封装 WebM 文件…'; tone = 'busy'; }
      else {
        text = '正在录制 ' + formatClock(rec.elapsed) + ' / ' + formatClock(rec.duration) + ' · ' + Math.round(rec.progress * 100) + '% · 请保持本页在前台';
        tone = 'recording';
      }
    } else if (state.recordError) {
      text = '导出失败：' + state.recordError;
      tone = 'error';
    } else if (state.lastRecording) {
      const last = state.lastRecording;
      text = '已导出 ' + last.filename + ' · ' + formatBytes(last.size) + ' · ' + (last.hasAudio ? '含配乐' : '仅画面') + (last.reason === 'manual' ? ' · 提前停止' : '');
      tone = 'ok';
    } else if (state.ready && state.error) {
      text = '画面渲染出现错误：' + state.error;
      tone = 'error';
    } else if (state.audio.state === 'error') {
      text = '配乐暂不可用，播放与录制将不含声音：' + (state.audio.error || '未知原因');
      tone = 'warn';
    } else if (state.audio.state === 'loading') {
      text = '正在合成配乐母带，完成后自动对齐当前画面…';
      tone = 'busy';
    } else {
      text = '从片头重新播放并实时录制全片 ' + formatShortClock(state.duration) + '：1920×1080 画面与程序合成配乐，完成后自动下载 ' + RECORD_FILENAME + '。';
      tone = 'idle';
    }
    setText(els.recordNote, text);
    els.recordNote.dataset.tone = tone;
  }

  /* ---------- 加载遮罩 ---------- */

  function showLoading(detail) {
    if (!els.veil) return;
    els.veil.dataset.state = 'loading';
    setText(els.veilTitle, '正在装帧成片');
    setText(els.veilDetail, detail || '载入长卷舞台、时间轴与 21 个时代…');
    if (els.veilRetry) els.veilRetry.hidden = true;
    retryReloadsPage = false;
  }

  function showError(message, pageReady) {
    if (!els.veil) return;
    els.veil.dataset.state = 'error';
    setText(els.veilTitle, pageReady ? '画面渲染出现错误' : '成片尚未就绪');
    setText(els.veilDetail, (message || '未知错误') + '　请通过本地静态服务器打开页面（node tools/serve.mjs），并确认成片模块已经就绪。');
    if (els.veilRetry) {
      els.veilRetry.hidden = false;
      els.veilRetry.textContent = pageReady ? '重新载入页面' : '重新载入成片';
    }
    retryReloadsPage = Boolean(pageReady);
  }

  function hideVeil() {
    if (els.veil) els.veil.dataset.state = 'hidden';
  }

  /* ---------- 控件绑定 ---------- */

  function enableControls(ready) {
    if (els.slider) els.slider.disabled = !ready;
    if (els.playButton) els.playButton.disabled = !ready;
    if (els.muteButton) els.muteButton.disabled = !ready;
  }

  function fullSync(force) {
    const state = api.getState();
    if (els.slider) els.slider.max = String(state.duration);
    setText(els.timeTotal, formatClock(state.duration));
    syncPlaying();
    syncAudio();
    syncTime();
    syncRecordButton(state);
    syncRecordNote(state);
    if (state.recording.active) syncRecordProgress(state);
    if (force) syncMoment(true);
  }

  function onEvent(type) {
    const state = api.getState();
    switch (type) {
      case 'boot':
        showLoading('重新载入成片舞台…');
        enableControls(false);
        break;
      case 'ready':
        enableControls(true);
        buildRail();
        hideVeil();
        fullSync(false);
        break;
      case 'error':
        if (!state.ready) {
          showError(state.error || '初始化失败。', false);
          enableControls(false);
        } else {
          showError(state.error || '渲染失败。', true);
        }
        fullSync(false);
        break;
      case 'time':
        syncTime();
        break;
      case 'playing':
        syncPlaying();
        syncRecordNote(state);
        break;
      case 'muted':
      case 'audio':
        syncAudio();
        syncRecordButton(state);
        syncRecordNote(state);
        break;
      case 'recording':
      case 'recorded':
        syncPlaying();
        syncRecordButton(state);
        syncRecordProgress(state);
        syncTime();
        break;
      case 'ended':
        syncPlaying();
        break;
      default:
        break;
    }
  }

  api.subscribe(onEvent);

  if (els.playButton) {
    els.playButton.addEventListener('click', () => { api.togglePlay(); });
  }
  if (els.muteButton) {
    els.muteButton.addEventListener('click', () => { api.toggleMuted(); });
  }
  if (els.recordButton) {
    els.recordButton.addEventListener('click', () => {
      if (!api.isReady) return;
      const state = api.getState();
      if (state.recording.active) {
        if (state.recording.phase === 'recording') api.stopRecording();
        return;
      }
      api.startRecording();
    });
  }
  if (els.veilRetry) {
    els.veilRetry.addEventListener('click', () => {
      if (retryReloadsPage) { window.location.reload(); return; }
      showLoading('重新载入成片舞台…');
      api.retry();
    });
  }
  if (els.canvas) {
    els.canvas.addEventListener('click', () => {
      if (!api.isReady || api.isRecording) return;
      api.togglePlay();
    });
  }

  // 指针点击后把焦点还给页面，空格始终是播放 / 暂停；键盘 Tab 聚焦时仍保留原生按钮行为。
  for (const button of [els.playButton, els.muteButton, els.recordButton, els.veilRetry]) {
    if (!button) continue;
    button.addEventListener('click', (event) => {
      if (event.detail > 0) button.blur();
    });
  }

  if (els.slider) {
    els.slider.addEventListener('pointerdown', () => {
      if (!api.isReady || scrubHeld) return;
      scrubHeld = true;
      resumeAfterScrub = api.isPlaying;
      if (resumeAfterScrub) api.pause();
    });
    els.slider.addEventListener('input', () => {
      if (!api.isReady) return;
      lastSliderValue = null;
      const value = Number(els.slider.value);
      if (Number.isFinite(value)) api.setTime(value);
    });
    const endScrub = () => {
      if (!scrubHeld) return;
      scrubHeld = false;
      const shouldResume = resumeAfterScrub;
      resumeAfterScrub = false;
      if (shouldResume && api.isReady && !api.isRecording) api.play();
    };
    window.addEventListener('pointerup', endScrub);
    window.addEventListener('pointercancel', endScrub);
    window.addEventListener('blur', endScrub);
  }

  function isTypingTarget(target) {
    if (!target || !target.tagName) return false;
    const tag = target.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT' && target.type !== 'range') return true;
    return Boolean(target.isContentEditable);
  }

  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (isTypingTarget(event.target)) return;
    const tag = event.target && event.target.tagName;
    const isButtonLike = tag === 'BUTTON' || tag === 'A' || (tag === 'INPUT' && event.target.type !== 'range');
    switch (event.key) {
      case ' ':
      case 'Spacebar':
        if (isButtonLike) return;
        event.preventDefault();
        if (api.isReady) api.togglePlay();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        api.stepFrame(event.shiftKey ? -Math.round(FPS * 0.5) : -1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        api.stepFrame(event.shiftKey ? Math.round(FPS * 0.5) : 1);
        break;
      case 'Home':
        event.preventDefault();
        if (api.isReady) api.setTime(0);
        break;
      case 'End':
        event.preventDefault();
        if (api.isReady) api.setTime(api.duration);
        break;
      case 'm':
      case 'M':
        event.preventDefault();
        if (api.isReady) api.toggleMuted();
        break;
      default:
        break;
    }
  });

  if (root.classList.contains('is-capture')) return { destroy() {} };

  showLoading();
  enableControls(false);
  syncPlaying();
  syncAudio();
  syncTime();
  syncRecordButton(api.getState());
  syncRecordNote();

  return {
    destroy() {
      api.dispose();
    }
  };
}
