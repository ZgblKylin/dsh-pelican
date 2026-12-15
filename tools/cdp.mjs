import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT_DIR = ROOT;

export function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('Chrome not found; set CHROME_PATH');
}

export function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
  });
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export async function launchBrowser({ width = 1920, height = 1080, headless = true, extraArgs = [], log = false } = {}) {
  const port = await freePort();
  const profileDir = path.join(ROOT, 'tmp', 'chrome-profile-' + process.pid + '-' + Date.now().toString(36) + '-' + Math.floor(performance.now() * 1000));
  fs.mkdirSync(profileDir, { recursive: true });
  const args = [
    '--remote-debugging-port=' + port,
    '--user-data-dir=' + profileDir,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--force-device-scale-factor=1', '--window-size=' + width + ',' + height,
    // 关闭 GPU Canvas2D 加速，避免抗锯齿在重复渲染同 t 时产生少量非确定性像素差
    '--disable-gpu', '--disable-accelerated-2d-canvas',
    '--disable-features=Translate,MediaRouter,OptimizationHints',
    '--allow-running-insecure-content',
  ];
  if (headless) args.push('--headless=new');
  args.push('about:blank');
  const exe = chromePath();
  const proc = spawn(exe, args.concat(extraArgs), { stdio: ['ignore', 'ignore', log ? 'inherit' : 'ignore'], windowsHide: true });
  let wsUrl = null;
  for (let i = 0; i < 200; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + port + '/json/version');
      if (r.ok) { const j = await r.json(); wsUrl = j.webSocketDebuggerUrl; break; }
    } catch {}
    await sleep(100);
  }
  if (!wsUrl) { try { proc.kill(); } catch {} throw new Error('Chrome DevTools endpoint did not start'); }

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();
  ws.addEventListener('message', (ev) => {
    let msg; try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8')); } catch { return; }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message + ' ' + JSON.stringify(msg.error.data || ''))); else resolve(msg.result);
    } else if (msg.method) {
      const arr = listeners.get(msg.method);
      if (arr) for (const fn of arr.slice()) { try { fn(msg.params, msg.sessionId); } catch {} }
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const on = (method, fn) => { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); return () => { const a = listeners.get(method) || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); }; };

  const browser = {
    proc, port, ws,
    send, on,
    async newPage({ width: w = width, height: h = height, url = 'about:blank' } = {}) {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const s = (method, params) => send(method, params, sessionId);
      await s('Page.enable');
      await s('Runtime.enable');
      await s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      await s('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 1 } });
      const page = {
        targetId, sessionId, s,
        async goto(u) {
          await s('Page.navigate', { url: u });
          for (let i = 0; i < 300; i++) {
            try {
              const r = await s('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
              if (r.result && r.result.value === 'complete') break;
            } catch {}
            await sleep(50);
          }
        },
        async evaluate(expression, { awaitPromise = true, returnByValue = true } = {}) {
          const r = await s('Runtime.evaluate', { expression, awaitPromise, returnByValue });
          if (r.exceptionDetails) throw new Error('evaluate failed: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
          return r.result ? r.result.value : undefined;
        },
        async waitFor(expression, timeoutMs = 30000) {
          const t0 = Date.now();
          while (Date.now() - t0 < timeoutMs) {
            try { if (await page.evaluate(expression)) return true; } catch {}
            await sleep(80);
          }
          throw new Error('waitFor timeout: ' + expression);
        },
        async screenshot({ format = 'png', clip, captureBeyondViewport = false } = {}) {
          const params = { format, captureBeyondViewport };
          if (clip) params.clip = { ...clip, scale: 1 };
          if (format === 'jpeg') params.quality = 92;
          const r = await s('Page.captureScreenshot', params);
          return Buffer.from(r.data, 'base64');
        },
        async setViewport(w2, h2) {
          await s('Emulation.setDeviceMetricsOverride', { width: w2, height: h2, deviceScaleFactor: 1, mobile: false });
        },
        async close() { try { await send('Target.closeTarget', { targetId }); } catch {} },
      };
      if (url && url !== 'about:blank') await page.goto(url);
      return page;
    },
    async close() {
      try { await send('Browser.close'); } catch {}
      try { ws.close(); } catch {}
      await sleep(120);
      try { proc.kill(); } catch {}
      try { fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch {}
    },
  };
  return browser;
}

export const fmt = (n, d = 2) => Number(n).toFixed(d);