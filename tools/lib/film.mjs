// 成片页面会话：打开根播放页 capture=1，等待 window.__PELICAN_FILM__ 就绪，按精确时间取 1920×1080 PNG。
import { setTimeout as delay } from 'node:timers/promises';
import { createPageClient, evaluate, launchChrome, stopChrome, killChromeSync } from './cdp.mjs';
import { pngInfo } from './png.mjs';

export const VIEWPORT = Object.freeze({ width: 1920, height: 1080 });

// 构造取帧地址：capture=1 要求播放页只保留 1920×1080 画布，playing=0 禁止自动播放，t=0 给定初始时刻。
export function buildFilmUrl(baseUrl, { page = 'index.html', t = 0 } = {}) {
  const url = new URL(page, baseUrl);
  url.searchParams.set('capture', '1');
  url.searchParams.set('playing', '0');
  url.searchParams.set('t', String(t));
  return url.href;
}

const READY_PROBE = `
(async function () {
  var p = window.__PELICAN_FILM__;
  if (!p) return { present: false, ready: false, error: null };
  var err = p.error || p.initError || p.fatalError || null;
  var settled = false;
  var r = p.ready;
  if (r && typeof r.then === "function") {
    try { await r; settled = true; } catch (e) { return { present: true, ready: false, error: String(e && e.message || e) }; }
  }
  var ready = r === true || p.isReady === true || settled;
  if (!ready && typeof p.getState === "function") {
    try { var s = p.getState(); if (s && s.ready === true) ready = true; } catch (e) {}
  }
  if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) {} }
  var canvas = document.querySelector("canvas");
  return {
    present: true,
    ready: Boolean(ready),
    error: err ? String(err && err.message || err) : null,
    hasSetTime: typeof p.setTime === "function",
    hasRenderAt: typeof p.renderAt === "function",
    hasGetTime: typeof p.getTime === "function",
    canvas: canvas ? { width: canvas.width, height: canvas.height, cssWidth: canvas.clientWidth, cssHeight: canvas.clientHeight } : null,
    viewport: { innerWidth: window.innerWidth, innerHeight: window.innerHeight, dpr: window.devicePixelRatio },
    title: document.title
  };
})()
`;

async function probeFilm(client) {
  try {
    return await evaluate(client, READY_PROBE, { awaitPromise: true, timeoutMs: 5000 });
  } catch (error) {
    return { present: false, ready: false, error: null, probeError: String(error && error.message || error) };
  }
}

export async function waitForFilmReady(client, { timeoutMs = 45000, errors = [], onWait = null } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last = { present: false, ready: false };
  let lastLog = 0;
  while (Date.now() < deadline) {
    last = await probeFilm(client);
    if (last.error) throw new Error('播放页初始化失败：' + last.error);
    if (last.ready) return last;
    if (onWait && Date.now() - lastLog > 3000) {
      lastLog = Date.now();
      onWait(last.present ? '已找到 window.__PELICAN_FILM__，等待 ready' : '等待 window.__PELICAN_FILM__ 暴露');
    }
    await delay(100);
  }
  const detail = errors.length ? '\n页面异常：\n  ' + errors.join('\n  ') : '';
  const probe = last.probeError ? '（最近一次探测错误：' + last.probeError + '）' : '';
  throw new Error('等待成片播放页就绪超时（' + timeoutMs + ' ms）' + probe + detail);
}

// 打开一个独立的无头 Chrome 并连接成片播放页；返回的会话负责关闭浏览器与临时用户目录。
export async function openFilmSession({ chromePath, url, timeoutMs = 45000, onLog = null, viewport = VIEWPORT } = {}) {
  const chrome = await launchChrome(chromePath, { timeoutMs, viewport });
  let client = null;
  const errors = [];
  let session = null;
  try {
    client = await createPageClient(chrome.port, 'about:blank');
    client.on('Runtime.exceptionThrown', (params) => {
      const details = params?.exceptionDetails;
      errors.push(details?.exception?.description || details?.text || '未捕获异常');
      if (errors.length > 30) errors.shift();
    });
    client.on('Runtime.consoleAPICalled', (params) => {
      if (params?.type !== 'error') return;
      const text = (params.args || []).map((arg) => arg.value ?? arg.description ?? '').join(' ');
      if (text) { errors.push(text); if (errors.length > 30) errors.shift(); }
    });
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Log.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: viewport.width, height: viewport.height,
      screenWidth: viewport.width, screenHeight: viewport.height,
      deviceScaleFactor: 1, mobile: false
    });
    await client.send('Page.navigate', { url });
    const info = await waitForFilmReady(client, { timeoutMs, errors, onWait: onLog });
    session = {
      client, chrome, info, errors, viewport,
      url,
      async evaluate(expression, options) { return evaluate(client, expression, options); },
      async setTime(t) {
        return setFilmTime(client, t);
      },
      async waitForPaint() {
        await evaluate(client, `new Promise(function (resolve) {
          var done = false;
          function finish() { if (!done) { done = true; resolve(true); } }
          requestAnimationFrame(function () { requestAnimationFrame(finish); });
          setTimeout(finish, 180);
        })`, { awaitPromise: true, timeoutMs: 5000 });
      },
      async capture(t, options = {}) {
        return captureFilmFrame(client, t, options);
      },
      async close() {
        try { client?.close(); } catch { /* 忽略关闭错误 */ }
        await stopChrome(chrome);
      }
    };
    return session;
  } catch (error) {
    try { client?.close(); } catch { /* 忽略 */ }
    await stopChrome(chrome);
    throw error;
  }
}

// 让页面停在指定时间：优先 setTime(t)，退回 renderAt(t)；若 getTime 可读则校验落点误差。
export async function setFilmTime(client, t) {
  const literal = JSON.stringify(t);
  const expression = `(function () {
    var p = window.__PELICAN_FILM__;
    if (!p) throw new Error("window.__PELICAN_FILM__ 不存在");
    if (typeof p.setTime === "function") p.setTime(${literal});
    else if (typeof p.renderAt === "function") p.renderAt(${literal});
    else throw new Error("播放页没有 setTime 或 renderAt");
    return typeof p.getTime === "function" ? p.getTime() : null;
  })()`;
  const observed = await evaluate(client, expression, { timeoutMs: 30000 });
  if (typeof observed === 'number' && Number.isFinite(observed) && Math.abs(observed - t) > 1e-6) {
    throw new Error('页面未能停在指定时间 t=' + t + '（getTime 返回 ' + observed + '）');
  }
  return observed;
}

async function currentFilmTime(client) {
  return evaluate(client, 'typeof window.__PELICAN_FILM__.getTime === "function" ? window.__PELICAN_FILM__.getTime() : null');
}

// 读取页面胶片画布并以 PNG 输出。canvas 走 toDataURL 直接取画布像素，默认一次页面求值完成 setTime + 编码；
// screenshot 走合成器截图（optimizeForSpeed 采用快速 PNG 压缩）。播放页的 setTime 同步调用 renderAt，
// waitForPaint=true 时在取帧前多等两帧 rAF，确保合成器提交最新画面。
export async function captureFilmFrame(client, t, { method = 'screenshot', timeoutMs = 30000, skipSetTime = false, optimizeForSpeed = true, waitForPaint = null } = {}) {
  const startedAt = Date.now();
  const shouldWait = waitForPaint === null ? method === 'screenshot' : Boolean(waitForPaint);
  if (method === 'canvas' && !shouldWait) {
    const literal = JSON.stringify(t);
    const result = await evaluate(client, `(function () {
      var p = window.__PELICAN_FILM__;
      if (!p) throw new Error("window.__PELICAN_FILM__ 不存在");
      var canvas = document.getElementById("film-canvas") || document.querySelector("canvas");
      if (!canvas) throw new Error("找不到画布");
      if (canvas.width !== ${VIEWPORT.width} || canvas.height !== ${VIEWPORT.height}) throw new Error("画布不是 1920×1080：" + canvas.width + "×" + canvas.height);
      ${skipSetTime ? "" : "if (typeof p.setTime === \"function\") p.setTime(" + literal + "); else if (typeof p.renderAt === \"function\") p.renderAt(" + literal + "); else throw new Error(\"播放页没有 setTime 或 renderAt\");"}
      var observed = typeof p.getTime === "function" ? p.getTime() : null;
      var url = canvas.toDataURL("image/png");
      return { observed: observed, url: url };
    })()`, { timeoutMs: timeoutMs + 30000 });
    if (typeof result?.observed === 'number' && Number.isFinite(result.observed) && Math.abs(result.observed - t) > 1e-6) {
      throw new Error('页面未能停在指定时间 t=' + t + '（getTime 返回 ' + result.observed + '）');
    }
    const dataUrl = result?.url;
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) throw new Error('画布未返回 PNG data URL');
    const buffer = Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');
    const size = pngInfo(buffer);
    if (!size || size.width !== VIEWPORT.width || size.height !== VIEWPORT.height) throw new Error('画布 PNG 尺寸不符：' + JSON.stringify(size));
    return { buffer, ...size, t, ms: Date.now() - startedAt };
  }
  if (!skipSetTime) await setFilmTime(client, t);
  if (shouldWait) {
    await evaluate(client, `new Promise(function (resolve) {
      var done = false;
      function finish() { if (!done) { done = true; resolve(true); } }
      requestAnimationFrame(function () { requestAnimationFrame(finish); });
      setTimeout(finish, 180);
    })`, { awaitPromise: true, timeoutMs: 5000 });
    const observed = await currentFilmTime(client);
    if (typeof observed === 'number' && Number.isFinite(observed) && Math.abs(observed - t) > 1e-6) {
      throw new Error('取帧前时间被改变：期望 t=' + t + '，实际 ' + observed);
    }
  }
  if (method === 'canvas') {
    const dataUrl = await evaluate(client, `(function () {
      var canvas = document.getElementById("film-canvas") || document.querySelector("canvas");
      if (!canvas) throw new Error("找不到画布");
      return canvas.toDataURL("image/png");
    })()`, { timeoutMs: timeoutMs + 30000 });
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) throw new Error('画布未返回 PNG data URL');
    const buffer = Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');
    const size = pngInfo(buffer);
    if (!size || size.width !== VIEWPORT.width || size.height !== VIEWPORT.height) throw new Error('画布 PNG 尺寸不符：' + JSON.stringify(size));
    return { buffer, ...size, t, ms: Date.now() - startedAt };
  }
  const shot = await client.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: false,
    optimizeForSpeed: Boolean(optimizeForSpeed),
    clip: { x: 0, y: 0, width: VIEWPORT.width, height: VIEWPORT.height, scale: 1 }
  }, timeoutMs);
  const buffer = Buffer.from(shot.data, 'base64');
  const size = pngInfo(buffer);
  if (!size || size.width !== VIEWPORT.width || size.height !== VIEWPORT.height) throw new Error('截图不是 1920×1080：' + JSON.stringify(size));
  return { buffer, ...size, t, ms: Date.now() - startedAt };
}

export { killChromeSync };
