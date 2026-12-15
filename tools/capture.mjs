#!/usr/bin/env node
// 无头 Chrome 截图与接触表生成：使用 Chrome DevTools Protocol 与 Node 内置 WebSocket，零 npm 依赖。
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createStaticServer, PROJECT_ROOT } from './serve.mjs';

const VIEWPORT = { width: 1920, height: 1080 };
const FPS = 60;
const DEFAULT_TIMES = [0, 0.25, 0.5, 0.75, 1.0];
const DEFAULT_OUT = path.join(PROJECT_ROOT, '.artifacts', 'tmp', 'captures');
const DEFAULT_PAGE = '/rig-preview.html';

const HELP = [
  '用法：node tools/capture.mjs [选项]',
  '',
  '选项：',
  '  --page <路径>        骨架验收预览页路径（默认 /rig-preview.html；成片阶段的根 index.html 不暴露 __RIG_PREVIEW__）',
  '  --times <列表>       逗号分隔的秒数，例如 0,0.25,0.5,0.75,1（默认 0,0.25,0.5,0.75,1）',
  '  --debug              同时在画面上绘制骨架与落点叠层',
  '  --out <目录>         输出目录（默认 .artifacts/tmp/captures）',
  '  --prefix <名称>      截图文件名前缀（默认 frame）',
  '  --no-contact-sheet   只生成逐帧 PNG，不生成接触表',
  '  --base-url <地址>    复用已启动的静态服务器，例如 http://127.0.0.1:4173/（根地址自动拼接 --page）',
  '  --chrome <路径>      指定 Chrome 可执行文件（也可用环境变量 CHROME_PATH）',
  '  --timeout <毫秒>     等待页面就绪的单步超时（默认 45000）',
  '  --help               显示本说明',
  '',
  '输出：1920×1080 PNG；默认附带 3 列接触表 contact-sheet.png 与 contact-sheet.html。'
].join('\n');

function parseArgs(argv) {
  const options = {
    times: DEFAULT_TIMES.slice(),
    debug: false,
    out: DEFAULT_OUT,
    prefix: 'frame',
    contactSheet: true,
    baseUrl: null,
    page: DEFAULT_PAGE,
    pageExplicit: false,
    chrome: null,
    timeoutMs: 45000,
    help: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error('参数缺少取值：' + arg);
      return argv[++i];
    };
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--times') options.times = parseTimes(next());
    else if (arg.startsWith('--times=')) options.times = parseTimes(arg.slice('--times='.length));
    else if (arg === '--debug') options.debug = true;
    else if (arg === '--debug=1' || arg === '--debug=true') options.debug = true;
    else if (arg === '--debug=0' || arg === '--debug=false') options.debug = false;
    else if (arg === '--out' || arg === '-o') options.out = path.resolve(process.cwd(), next());
    else if (arg.startsWith('--out=')) options.out = path.resolve(process.cwd(), arg.slice('--out='.length));
    else if (arg === '--prefix') options.prefix = next();
    else if (arg.startsWith('--prefix=')) options.prefix = arg.slice('--prefix='.length);
    else if (arg === '--no-contact-sheet') options.contactSheet = false;
    else if (arg === '--page') { options.page = next(); options.pageExplicit = true; }
    else if (arg.startsWith('--page=')) { options.page = arg.slice('--page='.length); options.pageExplicit = true; }
    else if (arg === '--base-url') options.baseUrl = next();
    else if (arg.startsWith('--base-url=')) options.baseUrl = arg.slice('--base-url='.length);
    else if (arg === '--chrome') options.chrome = next();
    else if (arg.startsWith('--chrome=')) options.chrome = arg.slice('--chrome='.length);
    else if (arg === '--timeout') options.timeoutMs = positiveInt(next(), '--timeout');
    else if (arg.startsWith('--timeout=')) options.timeoutMs = positiveInt(arg.slice('--timeout='.length), '--timeout');
    else throw new Error('未知参数：' + arg + '（使用 --help 查看用法）');
  }
  if (!/^[A-Za-z0-9._-]+$/.test(options.prefix)) throw new Error('--prefix 只能包含字母、数字、点、下划线与连字符。');
  if (!String(options.page ?? '').trim()) throw new Error('--page 不能为空。');
  return options;
}

function positiveInt(value, name) {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) throw new Error(name + ' 需要正整数，收到：' + value);
  return number;
}

function parseTimes(text) {
  const parts = String(text).split(/[,\s]+/).filter(Boolean);
  if (parts.length === 0) throw new Error('--times 至少需要一个时间点。');
  return parts.map((part) => {
    const value = Number(part);
    if (!Number.isFinite(value) || value < 0) throw new Error('时间点必须是非负有限秒数，收到：' + part);
    return value;
  });
}

// 根地址自动打开骨架验收页；--base-url 已带具体页面路径且未显式指定 --page 时，沿用该地址。
function resolvePreviewUrl(baseUrl, page, pageExplicit, debug) {
  const base = new URL(baseUrl);
  const atRoot = base.pathname === '/' || base.pathname === '';
  let target;
  if (pageExplicit || atRoot) {
    const relative = String(page).trim();
    target = new URL(relative.startsWith('/') ? relative : '/' + relative, base.origin);
  } else {
    target = new URL(base.href);
  }
  target.search = '?capture=1&playing=0&debug=' + (debug ? '1' : '0');
  return target;
}

function resolveChrome(explicit) {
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

function pngDimensions(buffer) {
  const signature = '89504e470d0a1a0a';
  if (buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== signature) return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

class CdpClient {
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
          try { handler(message.params); } catch { /* 监听器错误不影响截图主流程 */ }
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
    try { this.ws.close(); } catch { /* 连接可能已经断开 */ }
  }
}

function connectWebSocket(url, timeoutMs = 10000) {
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

async function launchChrome(chromePath, timeoutMs) {
  const profileDir = await mkdtemp(path.join(os.tmpdir(), 'pelican-chrome-'));
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--mute-audio',
    '--window-size=' + VIEWPORT.width + ',' + VIEWPORT.height,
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
  const deadline = Date.now() + Math.min(timeoutMs, 25000);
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
    stopChrome(child, profileDir);
    throw new Error('等待 Chrome 调试端口超时。\n' + stderrTail);
  }
  return { child, port, profileDir, stderrTail: () => stderrTail };
}

function stopChrome(child, profileDir) {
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

async function createPageClient(port, targetUrl = 'about:blank') {
  const response = await fetch('http://127.0.0.1:' + port + '/json/new?' + encodeURIComponent(targetUrl), { method: 'PUT' });
  if (!response.ok) throw new Error('无法创建 Chrome 页面目标（HTTP ' + response.status + '）');
  const info = await response.json();
  if (!info.webSocketDebuggerUrl) throw new Error('Chrome 未返回页面调试地址。');
  return connectWebSocket(info.webSocketDebuggerUrl);
}

async function evaluate(client, expression, { awaitPromise = false, returnByValue = true, timeoutMs = 30000 } = {}) {
  const result = await client.send('Runtime.evaluate', { expression, awaitPromise, returnByValue, userGesture: true }, timeoutMs);
  if (result.exceptionDetails) {
    const detail = result.exceptionDetails.exception?.description || result.exceptionDetails.text || '未知错误';
    throw new Error('页面求值失败：' + detail);
  }
  return result.result?.value;
}

async function waitForPreview(client, timeoutMs, pageErrors, pageUrl) {
  const deadline = Date.now() + timeoutMs;
  let lastState = '页面尚未暴露 window.__RIG_PREVIEW__';
  while (Date.now() < deadline) {
    try {
      const state = await evaluate(client, '(function () { var p = window.__RIG_PREVIEW__; if (!p) return { present: false, ready: false, error: null }; return { present: true, ready: Boolean(p.isReady), error: p.error ? String(p.error.message || p.error) : null }; })()');
      if (state.error) throw new Error('预览初始化失败：' + state.error);
      if (state.ready) return;
      lastState = state.present ? '等待第一帧绘制' : '页面尚未暴露 window.__RIG_PREVIEW__';
    } catch (error) {
      if (String(error.message || error).startsWith('预览初始化失败')) throw error;
      lastState = '页面仍在加载：' + (error.message || error);
    }
    await delay(60);
  }
  const errorText = pageErrors.length ? '\n页面异常：\n  ' + pageErrors.join('\n  ') : '';
  throw new Error('等待预览就绪超时（' + timeoutMs + ' ms）：' + lastState + '\n页面：' + pageUrl + '\n请确认 --page 指向骨架验收预览页（默认 /rig-preview.html）；成片阶段的根 index.html 不暴露 window.__RIG_PREVIEW__。' + errorText);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}

function buildContactSheetHtml({ frames, debug }) {
  const count = frames.length;
  const columns = count <= 2 ? count : count === 3 ? 3 : count === 4 ? 2 : 3;
  const sheetWidth = count === 1 ? 1400 : 2000;
  const tiles = frames.map((frame, index) => {
    const number = String(index + 1).padStart(2, '0');
    const frameNo = String(Math.round(frame.t * FPS)).padStart(3, '0');
    return [
      '      <figure class="tile">',
      '        <div class="tile__frame"><img src="' + encodeURIComponent(frame.fileName) + '" alt="t = ' + frame.t.toFixed(3) + ' 秒的骨架验收画面" width="1920" height="1080"></div>',
      '        <figcaption class="tile__caption">',
      '          <span class="tile__number">' + number + '</span>',
      '          <span class="tile__time">t = ' + frame.t.toFixed(3) + ' s</span>',
      '          <span class="tile__frame-no">FRAME ' + frameNo + ' · 60 FPS</span>',
      '        </figcaption>',
      '      </figure>'
    ].join('\n');
  }).join('\n');
  const overlayLabel = debug ? '调试叠层 · 开' : '调试叠层 · 关';
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    '  <title>鹈鹕 × 自行车 · 骨架验收接触表</title>',
    '  <style>',
    '    * { box-sizing: border-box; }',
    '    html, body { margin: 0; padding: 0; background: #14201b; }',
    '    body { color: #f0e7d5; font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif; -webkit-font-smoothing: antialiased; }',
    '    .sheet { width: ' + sheetWidth + 'px; padding: 54px 56px 52px; background: radial-gradient(120% 80% at 50% 0%, #1d3229 0%, #14201b 55%, #101915 100%); }',
    '    .sheet__head { display: flex; align-items: flex-end; justify-content: space-between; gap: 32px; padding-bottom: 22px; margin-bottom: 30px; border-bottom: 1px solid rgba(240, 231, 213, 0.24); }',
    '    .eyebrow { margin: 0 0 10px; font-size: 12px; letter-spacing: 0.24em; text-transform: uppercase; color: #d7a45e; }',
    '    h1 { margin: 0; font-family: "Palatino Linotype", Palatino, Georgia, "Songti SC", "STSong", "SimSun", serif; font-weight: 600; font-size: 46px; letter-spacing: 0.04em; line-height: 1.1; }',
    '    h1 em { font-style: italic; font-weight: 400; color: #e7c998; }',
    '    .sheet__meta { margin: 0; text-align: right; font-family: Consolas, "Cascadia Mono", "SFMono-Regular", Menlo, monospace; font-size: 13px; line-height: 1.75; color: rgba(240, 231, 213, 0.72); white-space: nowrap; }',
    '    .sheet__meta strong { color: #e7c998; font-weight: 600; }',
    '    .grid { display: grid; gap: 30px 28px; }',
    '    .tile { margin: 0; }',
    '    .tile__frame { border: 1px solid rgba(240, 231, 213, 0.22); background: #efe7d6; line-height: 0; box-shadow: 0 18px 36px -18px rgba(0, 0, 0, 0.7); }',
    '    .tile__frame img { display: block; width: 100%; height: auto; }',
    '    .tile__caption { display: flex; align-items: baseline; gap: 12px; padding-top: 12px; font-family: Consolas, "Cascadia Mono", "SFMono-Regular", Menlo, monospace; font-size: 14px; color: rgba(240, 231, 213, 0.74); }',
    '    .tile__number { display: inline-grid; place-items: center; min-width: 28px; height: 22px; padding: 0 6px; border: 1px solid rgba(215, 164, 94, 0.6); border-radius: 999px; color: #e7c998; font-size: 11px; letter-spacing: 0.06em; }',
    '    .tile__time { color: #f0e7d5; font-size: 15px; }',
    '    .tile__frame-no { margin-left: auto; font-size: 11px; letter-spacing: 0.12em; color: rgba(240, 231, 213, 0.5); }',
    '    .sheet__foot { margin-top: 32px; padding-top: 16px; border-top: 1px solid rgba(240, 231, 213, 0.16); display: flex; justify-content: space-between; font-family: Consolas, "Cascadia Mono", "SFMono-Regular", Menlo, monospace; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: rgba(240, 231, 213, 0.46); }',
    '  </style>',
    '</head>',
    '<body>',
    '  <main class="sheet">',
    '    <header class="sheet__head">',
    '      <div>',
    '        <p class="eyebrow">Pelican × Bicycle · Rig Acceptance Plate</p>',
    '        <h1>核心骨架 <em>接触表</em></h1>',
    '      </div>',
    '      <p class="sheet__meta"><strong>' + count + '</strong> 帧 · 1920 × 1080 · ' + overlayLabel + '<br>120 BPM · 曲柄 1.00 s / 圈 · 卷轴 296.30 逻辑 px/s</p>',
    '    </header>',
    '    <section class="grid" style="grid-template-columns: repeat(' + columns + ', minmax(0, 1fr));">',
    tiles,
    '    </section>',
    '    <footer class="sheet__foot"><span>Phase 01 · Core Rig</span><span>renderAt(t) · pure function of t</span></footer>',
    '  </main>',
    '</body>',
    '</html>',
    ''
  ].join('\n');
}

async function captureContactSheet({ client, sheetServerUrl, htmlFileName, pngPath, sheetWidth, timeoutMs }) {
  await client.send('Emulation.setDeviceMetricsOverride', { width: sheetWidth, height: 800, deviceScaleFactor: 1, mobile: false });
  await client.send('Page.navigate', { url: sheetServerUrl + encodeURIComponent(htmlFileName) });
  const sheetState = await evaluate(client, [
    'new Promise(function (resolve) {',
    '  var started = Date.now();',
    '  function check() {',
    '    var imgs = Array.prototype.slice.call(document.images);',
    '    if (document.readyState === "complete" && imgs.length > 0 && imgs.every(function (img) { return img.complete; })) {',
    '      var broken = imgs.some(function (img) { return img.naturalWidth === 0; });',
    '      if (document.fonts && document.fonts.ready) { document.fonts.ready.then(function () { resolve(broken ? "broken" : "ok"); }); } else resolve(broken ? "broken" : "ok");',
    '      return;',
    '    }',
    '    if (Date.now() - started > ' + Math.min(timeoutMs, 15000) + ') { resolve("timeout"); return; }',
    '    setTimeout(check, 30);',
    '  }',
    '  check();',
    '})'
  ].join('\n'), { awaitPromise: true, timeoutMs: timeoutMs + 2000 });
  if (sheetState !== 'ok') throw new Error('接触表页面未能完整载入图片（状态：' + sheetState + '）。');
  await delay(120);
  const sheetHeight = await evaluate(client, 'Math.max(1, Math.ceil(document.documentElement.scrollHeight))');
  const shot = await client.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width: sheetWidth, height: sheetHeight, scale: 1 }
  }, 30000);
  const buffer = Buffer.from(shot.data, 'base64');
  await writeFile(pngPath, buffer);
  const size = pngDimensions(buffer);
  if (!size) throw new Error('接触表 PNG 数据无效。');
  return size;
}

async function run(options) {
  if (typeof WebSocket === 'undefined') {
    throw new Error('当前 Node 不提供全局 WebSocket；请使用 Node 22 及以上版本运行截图工具。');
  }
  const chromePath = resolveChrome(options.chrome);
  await mkdir(options.out, { recursive: true });

  const frames = options.times.map((t, index) => ({
    t,
    index,
    fileName: options.prefix + '-' + t.toFixed(3).padStart(7, '0') + (options.debug ? '-debug' : '') + '.png'
  }));

  let autoServer = null;
  let sheetServer = null;
  let chrome = null;
  let client = null;
  const pageErrors = [];
  try {
    let pageUrl;
    if (options.baseUrl) {
      pageUrl = resolvePreviewUrl(options.baseUrl, options.page, options.pageExplicit, options.debug).href;
      try {
        const probe = await fetch(new URL('/', options.baseUrl), { method: 'HEAD' });
        if (!probe.ok) throw new Error('HTTP ' + probe.status);
      } catch (error) {
        throw new Error('无法连接 --base-url 指定的服务器：' + options.baseUrl + '（' + (error.message || error) + '）');
      }
    } else {
      autoServer = await createStaticServer({ port: 0 });
      pageUrl = resolvePreviewUrl(autoServer.url, options.page, options.pageExplicit, options.debug).href;
    }

    chrome = await launchChrome(chromePath, options.timeoutMs);
    client = await createPageClient(chrome.port, 'about:blank');
    client.on('Runtime.exceptionThrown', (params) => {
      const details = params?.exceptionDetails;
      pageErrors.push(details?.exception?.description || details?.text || '未捕获异常');
    });
    client.on('Runtime.consoleAPICalled', (params) => {
      if (params?.type !== 'error') return;
      const text = (params.args || []).map((arg) => arg.value ?? arg.description ?? '').join(' ');
      if (text) pageErrors.push(text);
    });

    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Log.enable');
    await client.send('Emulation.setDeviceMetricsOverride', {
      width: VIEWPORT.width,
      height: VIEWPORT.height,
      screenWidth: VIEWPORT.width,
      screenHeight: VIEWPORT.height,
      deviceScaleFactor: 1,
      mobile: false
    });
    await client.send('Page.navigate', { url: pageUrl });
    await waitForPreview(client, options.timeoutMs, pageErrors, pageUrl);

    // capture=1 时页面只应保留 1920×1080 画布；任何装饰或滚动条都会让度量不满足。
    const layout = await evaluate(client, '(function () { var d = document.documentElement; return { innerWidth: window.innerWidth, innerHeight: window.innerHeight, dpr: window.devicePixelRatio, scrollWidth: d.scrollWidth, scrollHeight: d.scrollHeight, capture: d.classList.contains("is-capture") }; })()');
    if (!layout.capture) throw new Error('capture=1 时页面根元素缺少 is-capture 标记。');
    if (layout.innerWidth !== VIEWPORT.width || layout.innerHeight !== VIEWPORT.height || layout.dpr !== 1) {
      throw new Error('截图画布尺寸不符：inner=' + layout.innerWidth + '×' + layout.innerHeight + '，dpr=' + layout.dpr + '。');
    }
    if (layout.scrollWidth > VIEWPORT.width || layout.scrollHeight > VIEWPORT.height) {
      throw new Error('capture=1 页面出现滚动区域：' + layout.scrollWidth + '×' + layout.scrollHeight + '。');
    }

    await evaluate(client, 'window.__RIG_PREVIEW__.pause(); window.__RIG_PREVIEW__.setDebug(' + (options.debug ? 'true' : 'false') + '); true');

    const results = [];
    for (const frame of frames) {
      const tLiteral = JSON.stringify(frame.t);
      const observed = await evaluate(client, 'window.__RIG_PREVIEW__.renderAt(' + tLiteral + '); window.__RIG_PREVIEW__.getTime()');
      if (typeof observed !== 'number' || Math.abs(observed - frame.t) > 1e-9) {
        throw new Error('预览未能停在指定时间 t=' + frame.t + '（getTime 返回 ' + observed + '）。');
      }
      await evaluate(client, 'new Promise(function (resolve) { var done = false; function finish() { if (!done) { done = true; resolve(true); } } requestAnimationFrame(function () { requestAnimationFrame(finish); }); setTimeout(finish, 120); })', { awaitPromise: true });
      const shot = await client.send('Page.captureScreenshot', {
        format: 'png',
        fromSurface: true,
        captureBeyondViewport: false,
        clip: { x: 0, y: 0, width: VIEWPORT.width, height: VIEWPORT.height, scale: 1 }
      });
      const buffer = Buffer.from(shot.data, 'base64');
      const size = pngDimensions(buffer);
      if (!size || size.width !== VIEWPORT.width || size.height !== VIEWPORT.height) {
        throw new Error('截图不是 1920×1080：' + JSON.stringify(size));
      }
      const targetPath = path.join(options.out, frame.fileName);
      await writeFile(targetPath, buffer);
      results.push({ ...frame, path: targetPath, width: size.width, height: size.height, bytes: buffer.length });
    }

    let sheet = null;
    if (options.contactSheet) {
      const baseName = 'contact-sheet' + (options.debug ? '-debug' : '');
      const htmlFileName = baseName + '.html';
      const htmlPath = path.join(options.out, htmlFileName);
      const pngPath = path.join(options.out, baseName + '.png');
      const sheetWidth = frames.length === 1 ? 1400 : 2000;
      await writeFile(htmlPath, buildContactSheetHtml({ frames, debug: options.debug }), 'utf8');
      sheetServer = await createStaticServer({ root: options.out, port: 0 });
      const size = await captureContactSheet({ client, sheetServerUrl: sheetServer.url, htmlFileName, pngPath, sheetWidth, timeoutMs: options.timeoutMs });
      sheet = { path: pngPath, htmlPath, width: size.width, height: size.height };
    }

    if (pageErrors.length > 0) {
      throw new Error('页面报告了异常：\n  ' + pageErrors.join('\n  '));
    }

    console.log('截图完成（1920×1080 PNG，共 ' + results.length + ' 张）');
    for (const result of results) {
      console.log('  t=' + result.t.toFixed(3) + ' s  ' + result.path + '  (' + result.width + '×' + result.height + ', ' + (result.bytes / 1024).toFixed(1) + ' KiB)');
    }
    if (sheet) {
      console.log('接触表：' + sheet.path + '  (' + sheet.width + '×' + sheet.height + ')');
      console.log('接触表源：' + sheet.htmlPath);
    }
    return results.length;
  } finally {
    client?.close();
    if (chrome) await stopChrome(chrome.child, chrome.profileDir);
    if (sheetServer) await sheetServer.close();
    if (autoServer) await autoServer.close();
  }
}

const invokedDirectly = Boolean(process.argv[1])
  && path.resolve(process.argv[1]).toLowerCase() === path.resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (invokedDirectly) {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error('[capture] ' + error.message);
    process.exit(1);
  }
  if (options.help) {
    console.log(HELP);
    process.exit(0);
  }
  try {
    await run(options);
  } catch (error) {
    console.error('[capture] 失败：' + (error?.message ?? error));
    process.exit(1);
  }
}
