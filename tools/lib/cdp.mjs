// 零依赖 Chrome DevTools Protocol 客户端：连接本机无头 Chrome，驱动页面取帧或截图接触表。
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';

export class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
    ws.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
      } catch {
        return;
      }
      if (message.id) {
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        clearTimeout(pending.timer);
        if (message.error) pending.reject(new Error('CDP ' + message.error.message + '（' + pending.method + '）'));
        else pending.resolve(message.result);
        return;
      }
      if (message.method) {
        for (const handler of this.listeners.get(message.method) || []) {
          try { handler(message.params); } catch { /* 监听器错误不影响主流程 */ }
        }
      }
    });
    ws.addEventListener('close', () => {
      this.closed = true;
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(new Error('Chrome DevTools 连接已关闭'));
      }
      this.pending.clear();
    });
    ws.addEventListener('error', () => {});
  }

  on(method, handler) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(handler);
    return () => this.listeners.get(method)?.delete(handler);
  }

  send(method, params = {}, timeoutMs = 30000) {
    if (this.closed) return Promise.reject(new Error('Chrome DevTools 连接已关闭'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('CDP 调用超时：' + method));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, method });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(error);
      }
    });
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try { this.ws.close(); } catch { /* 连接可能已经断开 */ }
  }
}

export function connectWebSocket(url, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    let ws;
    try {
      ws = new WebSocket(url);
    } catch (error) {
      reject(error);
      return;
    }
    const timer = setTimeout(() => {
      try { ws.close(); } catch { /* 忽略 */ }
      reject(new Error('连接 Chrome DevTools 超时：' + url));
    }, timeoutMs);
    ws.addEventListener('open', () => {
      clearTimeout(timer);
      resolve(new CdpClient(ws));
    }, { once: true });
    ws.addEventListener('error', () => {
      clearTimeout(timer);
      reject(new Error('无法连接 Chrome DevTools WebSocket：' + url));
    }, { once: true });
  });
}

// 定位本机 Chrome：显式参数优先，其次环境变量 CHROME_PATH，再检查各平台常见安装位置。
export function resolveChrome(explicit) {
  const checked = [];
  const candidates = [];
  if (explicit) candidates.push({ value: explicit, required: true, label: '--chrome' });
  if (process.env.CHROME_PATH) candidates.push({ value: process.env.CHROME_PATH, required: true, label: 'CHROME_PATH' });
  if (process.platform === 'win32') {
    candidates.push({ value: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' });
    candidates.push({ value: 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe' });
    if (process.env.LOCALAPPDATA) candidates.push({ value: path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe') });
  } else if (process.platform === 'darwin') {
    candidates.push({ value: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
  } else {
    candidates.push({ value: '/usr/bin/google-chrome' });
    candidates.push({ value: '/usr/bin/google-chrome-stable' });
    candidates.push({ value: '/usr/bin/chromium' });
    candidates.push({ value: '/usr/bin/chromium-browser' });
  }
  for (const candidate of candidates) {
    if (!candidate.value) continue;
    checked.push(candidate.value);
    if (existsSync(candidate.value)) return candidate.value;
    if (candidate.required) throw new Error('未找到 ' + candidate.label + ' 指向的 Chrome：' + candidate.value);
  }
  throw new Error('未找到 Chrome。请用 --chrome <路径> 或环境变量 CHROME_PATH 指定。已检查：\n  ' + checked.join('\n  '));
}

const VIEWPORT = { width: 1920, height: 1080 };

// 启动独立用户目录的无头 Chrome；DevToolsActivePort 给出实际调试端口，避免端口冲突。
export async function launchChrome(chromePath, { timeoutMs = 30000, viewport = VIEWPORT } = {}) {
  const profileDir = await mkdtemp(path.join(os.tmpdir(), 'pelican-film-chrome-'));
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--force-color-profile=srgb',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--mute-audio',
    '--autoplay-policy=no-user-gesture-required',
    '--window-size=' + viewport.width + ',' + viewport.height,
    '--user-data-dir=' + profileDir,
    '--remote-debugging-port=0',
    '--remote-allow-origins=*',
    'about:blank'
  ];
  const child = spawn(chromePath, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  let stderrTail = '';
  let exitInfo = null;
  child.stderr.on('data', (chunk) => { stderrTail = (stderrTail + chunk.toString()).slice(-6000); });
  child.on('error', (error) => { exitInfo = { error }; });
  child.on('exit', (code, signal) => { exitInfo = { code, signal }; });
  const portFile = path.join(profileDir, 'DevToolsActivePort');
  const deadline = Date.now() + Math.min(timeoutMs, 30000);
  let port = 0;
  while (Date.now() < deadline) {
    if (exitInfo) {
      const detail = exitInfo.error ? exitInfo.error.message : '退出码 ' + exitInfo.code + (exitInfo.signal ? '，信号 ' + exitInfo.signal : '');
      await rm(profileDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => {});
      throw new Error('Chrome 提前退出（' + detail + '）。\n' + stderrTail);
    }
    try {
      const text = await readFile(portFile, 'utf8');
      const first = text.trim().split(/\r?\n/)[0];
      const parsed = Number(first);
      if (Number.isInteger(parsed) && parsed > 0) { port = parsed; break; }
    } catch { /* 端口文件尚未写入 */ }
    await delay(100);
  }
  if (!port) {
    await stopChrome({ child, profileDir });
    throw new Error('等待 Chrome 调试端口超时。\n' + stderrTail);
  }
  return { child, port, profileDir, stderrTail: () => stderrTail };
}

export function stopChrome(handle) {
  if (!handle) return Promise.resolve();
  const { child, profileDir } = handle;
  return new Promise((resolve) => {
    let settled = false;
    const finish = async () => {
      if (settled) return;
      settled = true;
      if (profileDir) {
        for (let attempt = 0; attempt < 5; attempt += 1) {
          try {
            await rm(profileDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
            break;
          } catch {
            await delay(250);
          }
        }
      }
      resolve();
    };
    if (!child || child.exitCode !== null || child.killed) {
      finish();
      return;
    }
    let done = false;
    const markDone = () => { if (!done) { done = true; finish(); } };
    child.once('exit', markDone);
    try {
      if (process.platform === 'win32') {
        spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
      } else {
        child.kill('SIGTERM');
      }
    } catch { /* 进程可能已退出 */ }
    setTimeout(() => {
      try { child.kill('SIGKILL'); } catch { /* 忽略 */ }
      markDone();
    }, 2500);
    setTimeout(markDone, 5000);
  });
}

export async function createPageClient(port, targetUrl = 'about:blank') {
  const response = await fetch('http://127.0.0.1:' + port + '/json/new?' + encodeURIComponent(targetUrl), { method: 'PUT' });
  if (!response.ok) throw new Error('无法创建 Chrome 页面目标（HTTP ' + response.status + '）');
  const info = await response.json();
  if (!info.webSocketDebuggerUrl) throw new Error('Chrome 未返回页面调试地址。');
  return connectWebSocket(info.webSocketDebuggerUrl);
}

export async function evaluate(client, expression, { awaitPromise = false, returnByValue = true, timeoutMs = 30000, userGesture = false } = {}) {
  const result = await client.send('Runtime.evaluate', { expression, awaitPromise, returnByValue, userGesture }, timeoutMs);
  if (result.exceptionDetails) {
    const detail = result.exceptionDetails.exception?.description || result.exceptionDetails.text || '未知错误';
    throw new Error('页面求值失败：' + detail);
  }
  return result.result?.value;
}

// 退出前同步结束所有仍在运行的 Chrome 进程（仅用于信号处理路径）。
export function killChromeSync(handle) {
  if (!handle || !handle.child || handle.child.exitCode !== null) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(handle.child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    } else {
      handle.child.kill('SIGKILL');
    }
  } catch { /* 忽略清理失败 */ }
}
