// 验收控制台：时间轴、播放控制、读数、键盘与图版等比适配。
import { formatAngle, formatClock } from './config.js';

function byId(id) {
  const node = document.getElementById(id);
  if (!node) throw new Error('预览页面缺少元素 #' + id);
  return node;
}

function px(value) {
  return Number.parseFloat(value) || 0;
}

function isTextEntry(target) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return true;
  if (target.tagName === 'INPUT') return target.type !== 'range' && target.type !== 'checkbox';
  return false;
}

function isNativeSpaceTarget(target) {
  return target instanceof Element && Boolean(target.closest('button, a[href], input[type="checkbox"], input[type="radio"], select, summary'));
}

export function initUi({ api, params }) {
  const el = {
    page: document.querySelector('.page'),
    viewer: byId('viewer'),
    plate: byId('plate'),
    plateFrame: byId('plateFrame'),
    caption: document.querySelector('.plate__caption'),
    canvas: byId('rig-canvas'),
    veil: byId('veil'),
    veilTitle: byId('veilTitle'),
    veilDetail: byId('veilDetail'),
    veilRetry: byId('veilRetry'),
    playPause: byId('playPause'),
    playLabel: byId('playLabel'),
    stepBack: byId('stepBack'),
    stepForward: byId('stepForward'),
    resetButton: byId('resetButton'),
    scrubber: byId('scrubber'),
    transportState: byId('transportState'),
    timeCurrent: byId('timeCurrent'),
    frameReadout: byId('frameReadout'),
    debugToggle: byId('debugToggle'),
    telemetryCrank: byId('telemetryCrank'),
    telemetryWheel: byId('telemetryWheel'),
    telemetryBob: byId('telemetryBob'),
    plateSpec: byId('plateSpec')
  };
  const debugLabel = el.debugToggle.closest('label');

  el.scrubber.min = '0';
  el.scrubber.max = String(api.LOOP_DURATION);
  el.scrubber.step = '0.001';

  function syncTransport() {
    const playing = api.isPlaying;
    el.playPause.dataset.playing = String(playing);
    el.playLabel.textContent = playing ? '暂停' : '播放';
    el.playPause.setAttribute('aria-label', playing ? '暂停播放' : '播放动画');
    el.playPause.title = playing ? '暂停（空格）' : '播放（空格）';
    el.transportState.textContent = playing ? '播放中' : '已暂停';
    el.transportState.dataset.playing = String(playing);
  }

  function syncDebug() {
    el.debugToggle.checked = Boolean(api.debug);
  }

  function syncReadouts() {
    const t = api.getTime();
    el.timeCurrent.textContent = formatClock(t);
    const frame = Math.max(0, Math.round(t * api.FPS));
    el.frameReadout.textContent = 'FRAME ' + String(frame).padStart(3, '0') + ' · ' + api.FPS + ' FPS';
    el.scrubber.value = String(Math.min(api.LOOP_DURATION, Math.max(0, t)));
    const progress = Math.min(1, Math.max(0, t / api.LOOP_DURATION));
    el.scrubber.style.setProperty('--progress', (progress * 100).toFixed(2) + '%');
    el.scrubber.setAttribute('aria-valuetext', t.toFixed(3) + ' 秒');
    const pose = api.getPose();
    if (!pose) {
      el.telemetryCrank.textContent = '—';
      el.telemetryWheel.textContent = '—';
      el.telemetryBob.textContent = '—';
      return;
    }
    el.telemetryCrank.textContent = formatAngle(pose.crankAngle) + '°';
    el.telemetryWheel.textContent = formatAngle(pose.wheelAngle) + '°';
    const bob = Number(pose.bob);
    el.telemetryBob.textContent = Number.isFinite(bob) ? (bob >= 0 ? '+' : '−') + Math.abs(bob).toFixed(2) + ' px' : '—';
  }

  function syncSpec() {
    const RIG = api.RIG;
    const speed = api.SCROLL_SPEED;
    if (!RIG || !Number.isFinite(speed)) return;
    const parts = ['卷轴 ' + speed.toFixed(2) + ' 逻辑 px/s'];
    if (Number.isFinite(RIG.wheelRadius)) {
      parts.push('轮半径 ' + RIG.wheelRadius);
      parts.push('ω ' + (speed / RIG.wheelRadius).toFixed(3) + ' rad/s');
    }
    el.plateSpec.textContent = parts.join(' · ');
  }

  function setEnabled(enabled) {
    for (const control of [el.playPause, el.stepBack, el.stepForward, el.resetButton, el.scrubber, el.debugToggle]) {
      control.disabled = !enabled;
    }
  }

  function showError(error) {
    const message = error && error.message ? error.message : String(error ?? '未知错误');
    el.veil.hidden = false;
    el.veil.dataset.state = 'error';
    el.veil.setAttribute('role', 'alert');
    el.veil.setAttribute('aria-live', 'assertive');
    el.veilTitle.textContent = '图版暂未就绪';
    el.veilDetail.textContent = '参数化骨架载入失败：' + message + '\n请确认 src/rig/index.js 已导出 createRig 与 drawCoreScene，并运行 npm run validate 查看细节。';
    el.veilRetry.hidden = false;
    document.body.dataset.state = 'error';
  }

  function showReady() {
    el.veil.hidden = true;
    el.veil.dataset.state = 'ready';
    document.body.dataset.state = 'ready';
    setEnabled(true);
    syncSpec();
    syncTransport();
    syncDebug();
    syncReadouts();
    scheduleFit();
  }

  function onState(type) {
    if (type === 'ready') {
      showReady();
    } else if (type === 'error') {
      setEnabled(false);
      showError(api.error);
    } else if (type === 'time') {
      syncReadouts();
    } else if (type === 'playing') {
      syncTransport();
      syncReadouts();
    } else if (type === 'debug') {
      syncDebug();
    }
  }

  api.subscribe(onState);

  // ── 播放控制 ─────────────────────────────────────────────
  function bindButton(node, action) {
    node.addEventListener('click', (event) => {
      if (node.disabled) return;
      action();
      // 指针点击后归还焦点，使空格始终回到全局播放键；键盘激活保留焦点与原生行为。
      if (event.detail > 0) node.blur();
    });
  }
  bindButton(el.playPause, () => {
    if (api.isPlaying) api.pause();
    else api.play();
  });
  bindButton(el.stepBack, () => api.stepFrame(-1));
  bindButton(el.stepForward, () => api.stepFrame(1));
  bindButton(el.resetButton, () => api.reset());
  el.veilRetry.addEventListener('click', () => window.location.reload());

  let pointerOnSwitch = false;
  debugLabel?.addEventListener('pointerdown', () => { pointerOnSwitch = true; });
  el.debugToggle.addEventListener('change', () => {
    api.setDebug(el.debugToggle.checked);
    if (pointerOnSwitch) {
      pointerOnSwitch = false;
      el.debugToggle.blur();
    }
  });
  window.addEventListener('pointerup', () => { pointerOnSwitch = false; });

  // ── 进度条：按住拖动时暂停，松开后恢复原来的播放状态 ───
  let scrubbing = false;
  let resumeAfterScrub = false;
  el.scrubber.addEventListener('pointerdown', () => {
    scrubbing = true;
    resumeAfterScrub = api.isPlaying;
    if (resumeAfterScrub) api.pause();
  });
  function finishScrub() {
    if (!scrubbing) return;
    scrubbing = false;
    const shouldResume = resumeAfterScrub;
    resumeAfterScrub = false;
    if (shouldResume && api.isReady) api.play();
  }
  window.addEventListener('pointerup', finishScrub);
  window.addEventListener('pointercancel', finishScrub);
  el.scrubber.addEventListener('input', () => {
    const value = Number(el.scrubber.value);
    if (Number.isFinite(value)) api.setTime(value);
  });

  // ── 键盘：空格播放/暂停，方向键逐帧，Shift+方向键 ±0.5 s ─
  function onKeyDown(event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (isTextEntry(target)) return;
    const ready = api.isReady;
    switch (event.code) {
      case 'Space': {
        if (isNativeSpaceTarget(target)) return;
        event.preventDefault();
        if (ready) {
          if (api.isPlaying) api.pause();
          else api.play();
        }
        return;
      }
      case 'ArrowLeft':
      case 'ArrowRight':
      case 'ArrowUp':
      case 'ArrowDown': {
        event.preventDefault();
        if (!ready) return;
        const direction = (event.code === 'ArrowLeft' || event.code === 'ArrowDown') ? -1 : 1;
        if (event.shiftKey) {
          api.pause();
          const next = Math.round(api.getTime() * 1000) / 1000 + direction * 0.5;
          api.setTime(Math.min(api.LOOP_DURATION, Math.max(0, next)));
        } else {
          api.stepFrame(direction);
        }
        return;
      }
      case 'Home': {
        event.preventDefault();
        if (ready) {
          api.pause();
          api.setTime(0);
        }
        return;
      }
      case 'End': {
        event.preventDefault();
        if (ready) {
          api.pause();
          api.setTime(api.LOOP_DURATION);
        }
        return;
      }
      case 'KeyR': {
        if (ready && !event.repeat) api.reset();
        return;
      }
      case 'KeyD': {
        if (ready && !event.repeat) api.setDebug(!api.debug);
        return;
      }
      default:
        return;
    }
  }
  window.addEventListener('keydown', onKeyDown);

  // ── 图版等比适配：在可用区域内同时受宽高约束 ────────────
  const scrollModeQuery = window.matchMedia('(max-width: 900px), (max-height: 620px)');
  let fitQueued = false;
  function setPlateWidth(width) {
    const rounded = Math.max(240, Math.floor(width));
    el.plate.style.width = rounded + 'px';
    el.plateFrame.style.width = rounded + 'px';
  }
  function fitStage() {
    fitQueued = false;
    if (params.capture) return;
    if (scrollModeQuery.matches) {
      const available = el.viewer.clientWidth;
      if (available > 0) setPlateWidth(Math.min(available, 1200));
      return;
    }
    const viewerStyle = getComputedStyle(el.viewer);
    const frameStyle = getComputedStyle(el.plateFrame);
    const plateStyle = getComputedStyle(el.plate);
    const padX = px(frameStyle.paddingLeft) + px(frameStyle.paddingRight) + px(frameStyle.borderLeftWidth) + px(frameStyle.borderRightWidth);
    const padY = px(frameStyle.paddingTop) + px(frameStyle.paddingBottom) + px(frameStyle.borderTopWidth) + px(frameStyle.borderBottomWidth);
    const viewerPadX = px(viewerStyle.paddingLeft) + px(viewerStyle.paddingRight);
    const viewerPadY = px(viewerStyle.paddingTop) + px(viewerStyle.paddingBottom);
    const gap = px(plateStyle.rowGap) || px(plateStyle.columnGap);
    const captionHeight = el.caption ? el.caption.offsetHeight : 0;
    const availableWidth = el.viewer.clientWidth - viewerPadX;
    const availableHeight = el.viewer.clientHeight - viewerPadY;
    if (availableWidth <= 0 || availableHeight <= 0) return;
    const maxByHeight = Math.max(0, availableHeight - captionHeight - gap - padY) * (16 / 9) + padX;
    setPlateWidth(Math.min(availableWidth, maxByHeight));
  }
  function scheduleFit() {
    if (fitQueued) return;
    fitQueued = true;
    requestAnimationFrame(fitStage);
  }
  window.addEventListener('resize', scheduleFit);
  scrollModeQuery.addEventListener('change', scheduleFit);
  window.addEventListener('load', scheduleFit);
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(scheduleFit);
    observer.observe(el.viewer);
    observer.observe(el.plate);
  }

  // ── 初始同步 ─────────────────────────────────────────────
  el.debugToggle.checked = Boolean(params.debug);
  syncTransport();
  syncReadouts();
  if (api.isReady) showReady();
  else if (api.error) showError(api.error);
  fitStage();

  return { fitStage, scheduleFit };
}
