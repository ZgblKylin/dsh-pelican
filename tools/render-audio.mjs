#!/usr/bin/env node
// 离线渲染《鹈鹕测试》原创程序配乐：零 npm 依赖，用本机 Chrome 无头 + OfflineAudioContext
// 合成 143 s 母带并写出 48 kHz / 16-bit 立体声 WAV。与实时引擎共用 audio/ 中的同一份总谱。
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createStaticServer, PROJECT_ROOT } from './serve.mjs';
import { parseWavHeader } from '../audio/wav.js';

const DEFAULT_OUT = path.join(PROJECT_ROOT, '.artifacts', 'audio', 'pelican-soundtrack.wav');
const DEFAULT_SAMPLE_RATE = 48000;
const DEFAULT_DURATION = 143;
const DEFAULT_TIMEOUT_MS = 300000;

const HELP = [
  '用法：node tools/render-audio.mjs [选项]',
  '',
  '用无头 Chrome 的 OfflineAudioContext 离线渲染《鹈鹕测试》整片原创配乐，',
  '输出 16-bit PCM 立体声 WAV（默认 48 kHz / 143.000 s）。',
  '',
  '选项：',
  '  --out <路径>           输出 WAV（默认 .artifacts/audio/pelican-soundtrack.wav）',
  '  --sample-rate <Hz>     采样率（默认 48000）',
  '  --duration <秒>        渲染时长（默认 143；仅用于快速试听 / 测试）',
  '  --chrome <路径>        Chrome 可执行文件（也可用环境变量 CHROME_PATH）',
  '  --timeout <毫秒>       等待页面渲染的超时（默认 300000）',
  '  --base-url <地址>      复用已启动的静态服务器（默认自动启动临时服务器）',
  '  --report <路径>        渲染报告 JSON（默认 <out 同目录>/render-report.json）',
  '  --quiet                静默进度输出',
  '  --help                 显示本说明',
  '',
  '退出码：0 表示 WAV 已写出并通过头 / 时长 / 峰值 / RMS / 声道自检；非 0 为失败。',
].join('\n');

function parseArgs(argv) {
  const options = {
    out: DEFAULT_OUT,
    sampleRate: DEFAULT_SAMPLE_RATE,
    duration: DEFAULT_DURATION,
    chrome: null,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    baseUrl: null,
    report: null,
    quiet: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error('参数缺少取值：' + arg);
      return argv[++i];
    };
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--out' || arg === '-o') options.out = path.resolve(process.cwd(), next());
    else if (arg.startsWith('--out=')) options.out = path.resolve(process.cwd(), arg.slice('--out='.length));
    else if (arg === '--sample-rate') options.sampleRate = intInRange(next(), '--sample-rate', 8000, 192000);
    else if (arg.startsWith('--sample-rate=')) options.sampleRate = intInRange(arg.slice('--sample-rate='.length), '--sample-rate', 8000, 192000);
    else if (arg === '--duration') options.duration = positiveNumber(next(), '--duration');
    else if (arg.startsWith('--duration=')) options.duration = positiveNumber(arg.slice('--duration='.length), '--duration');
    else if (arg === '--chrome') options.chrome = next();
    else if (arg.startsWith('--chrome=')) options.chrome = arg.slice('--chrome='.length);
    else if (arg === '--timeout') options.timeoutMs = intInRange(next(), '--timeout', 1000, 1800000);
    else if (arg.startsWith('--timeout=')) options.timeoutMs = intInRange(arg.slice('--timeout='.length), '--timeout', 1000, 1800000);
    else if (arg === '--base-url') options.baseUrl = next();
    else if (arg.startsWith('--base-url=')) options.baseUrl = arg.slice('--base-url='.length);
    else if (arg === '--report') options.report = path.resolve(process.cwd(), next());
    else if (arg.startsWith('--report=')) options.report = path.resolve(process.cwd(), arg.slice('--report='.length));
    else if (arg === '--quiet' || arg === '-q') options.quiet = true;
    else throw new Error('未知参数：' + arg + '（使用 --help 查看用法）');
  }
  if (!options.report) options.report = path.join(path.dirname(options.out), 'render-report.json');
  return options;
}

function intInRange(text, name, min, max) {
  const value = Number(text);
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(name + ' 需要 ' + min + '–' + max + ' 的整数，收到：' + text);
  return value;
}

function positiveNumber(text, name) {
  const value = Number(text);
  if (!Number.isFinite(value) || value <= 0 || value > 3600) throw new Error(name + ' 需要 (0, 3600] 的秒数，收到：' + text);
  return value;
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
          try { handler(message.params); } catch { /* 监听器异常不影响主流程 */ }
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
    try { this.ws.close(); } catch { /* 连接可能已断开 */ }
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

async function createPageClient(port) {
  const response = await fetch('http://127.0.0.1:' + port + '/json/new?' + encodeURIComponent('about:blank'), { method: 'PUT' });
  if (!response.ok) throw new Error('无法创建 Chrome 页面目标（HTTP ' + response.status + '）');
  const info = await response.json();
  if (!info.webSocketDebuggerUrl) throw new Error('Chrome 未返回页面调试地址。');
  return connectWebSocket(info.webSocketDebuggerUrl);
}

async function evaluate(client, expression, { awaitPromise = false, returnByValue = true, timeoutMs = 30000 } = {}) {
  const result = await client.send('Runtime.evaluate', { expression, awaitPromise, returnByValue, userGesture: false }, timeoutMs);
  if (result.exceptionDetails) {
    const detail = result.exceptionDetails.exception?.description || result.exceptionDetails.text || '未知错误';
    throw new Error('页面求值失败：' + detail);
  }
  return result.result?.value;
}

async function launchChrome(chromePath, timeoutMs) {
  const profileDir = await mkdtemp(path.join(os.tmpdir(), 'pelican-audio-chrome-'));
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-dev-shm-usage',
    '--mute-audio',
    '--autoplay-policy=no-user-gesture-required',
    '--window-size=1280,720',
    '--user-data-dir=' + profileDir,
    '--remote-debugging-port=0',
    '--remote-allow-origins=*',
    'about:blank',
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
    await stopChrome(child, profileDir);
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

function describeException(params) {
  const details = params?.exceptionDetails;
  if (!details) return '未知页面异常';
  return details.exception?.description || details.text || JSON.stringify(details);
}

async function waitForPageReady(client, timeoutMs, pageErrors) {
  const deadline = Date.now() + timeoutMs;
  let lastMessage = '页面尚未暴露 window.__PELICAN_AUDIO_OFFLINE__';
  while (Date.now() < deadline) {
    if (pageErrors.length) throw new Error('离线渲染页抛出异常：\n' + pageErrors.join('\n'));
    try {
      const status = await evaluate(client, '(() => { const a = window.__PELICAN_AUDIO_OFFLINE__; return a && a.ready ? { ready: true } : { ready: false }; })()');
      if (status && status.ready) return;
    } catch (error) {
      lastMessage = error.message || String(error);
    }
    await delay(150);
  }
  throw new Error('等待离线渲染页就绪超时（' + timeoutMs + ' ms）：' + lastMessage + (pageErrors.length ? '\n' + pageErrors.join('\n') : ''));
}

/** Node 侧逐样本自检 WAV：时长、声道、峰值、RMS、削波、静音比例。 */
function inspectWav(buffer) {
  const header = parseWavHeader(buffer);
  if (header.bitsPerSample !== 16) throw new Error('仅支持 16-bit PCM WAV，收到 ' + header.bitsPerSample + '-bit');
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const { channels, frames, sampleRate, dataOffset } = header;
  const channelPeak = new Array(channels).fill(0);
  const channelSumSq = new Array(channels).fill(0);
  let peak = 0;
  let sumSq = 0;
  let clipped = 0;
  let nonzero = 0;
  let firstNonzero = -1;
  let lastNonzero = -1;
  let offset = dataOffset;
  for (let i = 0; i < frames; i += 1) {
    for (let c = 0; c < channels; c += 1) {
      const sample = view.getInt16(offset, true) / 32768;
      offset += 2;
      const a = sample < 0 ? -sample : sample;
      if (a > channelPeak[c]) channelPeak[c] = a;
      channelSumSq[c] += sample * sample;
      if (a >= 0.999) clipped += 1;
      if (a > 0) {
        nonzero += 1;
        if (firstNonzero < 0) firstNonzero = i;
        lastNonzero = i;
        if (a > peak) peak = a;
      }
      sumSq += sample * sample;
    }
  }
  const rms = Math.sqrt(sumSq / Math.max(1, frames * channels));
  const db = (v) => 20 * Math.log10(Math.max(1e-12, v));
  return {
    format: header.format,
    channels,
    bitsPerSample: header.bitsPerSample,
    sampleRate,
    frames,
    duration: header.duration,
    dataOffset,
    wavBytes: buffer.length,
    peak,
    peakDb: db(peak),
    rms,
    rmsDb: db(rms),
    clipped,
    channelPeak,
    channelRms: channelSumSq.map((s) => Math.sqrt(s / Math.max(1, frames))),
    nonzeroRatio: nonzero / Math.max(1, frames * channels),
    firstNonzeroTime: firstNonzero < 0 ? null : firstNonzero / sampleRate,
    lastNonzeroTime: lastNonzero < 0 ? null : lastNonzero / sampleRate,
  };
}

async function run(options) {
  if (typeof WebSocket === 'undefined') throw new Error('当前 Node 不提供全局 WebSocket；请使用 Node 22 及以上版本。');
  const chromePath = resolveChrome(options.chrome);
  await mkdir(path.dirname(options.out), { recursive: true });
  await mkdir(path.dirname(options.report), { recursive: true });
  const log = (text) => { if (!options.quiet) console.log('[render-audio] ' + text); };
  const startedAt = Date.now();
  let staticServer = null;
  let chrome = null;
  let client = null;
  try {
    let baseUrl;
    if (options.baseUrl) {
      baseUrl = options.baseUrl.endsWith('/') ? options.baseUrl : options.baseUrl + '/';
    } else {
      staticServer = await createStaticServer({ root: PROJECT_ROOT, port: 0, quiet: true });
      baseUrl = staticServer.url;
    }
    log('Chrome: ' + chromePath);
    log('页面: ' + baseUrl + 'audio/offline.html');
    chrome = await launchChrome(chromePath, 25000);
    client = await createPageClient(chrome.port);
    const pageErrors = [];
    client.on('Runtime.exceptionThrown', (params) => { pageErrors.push(describeException(params)); });
    client.on('Log.entryAdded', (params) => {
      const entry = params?.entry;
      // favicon 缺失等资源层 404 不影响渲染，仅提示；真正的脚本异常由 Runtime.exceptionThrown 捕获。
      if (entry && entry.level === 'error' && !(entry.url || '').endsWith('/favicon.ico')) {
        pageErrors.push('console: ' + entry.text + (entry.url ? ' @ ' + entry.url : ''));
      }
    });
    await client.send('Runtime.enable');
    await client.send('Page.enable');
    await client.send('Log.enable');
    await client.send('Page.navigate', { url: baseUrl + 'audio/offline.html' });
    await waitForPageReady(client, 45000, pageErrors);
    log('开始合成：' + options.duration + ' s @ ' + options.sampleRate + ' Hz（OfflineAudioContext）');
    const renderT0 = Date.now();
    await evaluate(client, 'window.__PELICAN_AUDIO_OFFLINE__.startRender(' + JSON.stringify({ duration: options.duration, sampleRate: options.sampleRate }) + ')');
    let lastReport = 0;
    for (;;) {
      await delay(400);
      const state = await evaluate(client, 'window.__PELICAN_AUDIO_OFFLINE__.getState()');
      if (state.phase === 'error') throw new Error('页面渲染失败：' + state.error);
      if (state.phase === 'done') break;
      if (pageErrors.length) throw new Error('渲染期间页面异常：\n' + pageErrors.join('\n'));
      const now = Date.now();
      if (now - renderT0 > options.timeoutMs) throw new Error('等待渲染超时（' + options.timeoutMs + ' ms，phase=' + state.phase + '）');
      if (now - lastReport > 5000) {
        lastReport = now;
        log('渲染中… 已等待 ' + ((now - renderT0) / 1000).toFixed(1) + ' s（phase=' + state.phase + '）');
      }
    }
    const renderElapsed = Date.now() - renderT0;
    const meta = await evaluate(client, 'window.__PELICAN_AUDIO_OFFLINE__.getMeta()');
    if (!meta) throw new Error('页面未返回渲染元数据');
    log('合成完成：' + renderElapsed + ' ms；开始取回 WAV（' + meta.wavBytes + ' 字节，' + meta.wavParts + ' 个 base64 分块）…');
    const pieces = [];
    for (let i = 0; i < meta.wavParts; i += 1) {
      const part = await evaluate(client, 'window.__PELICAN_AUDIO_OFFLINE__.getWavPart(' + i + ')');
      if (typeof part !== 'string' || part.length === 0) throw new Error('WAV 分块 ' + i + ' 读取失败');
      pieces.push(Buffer.from(part, 'base64'));
    }
    const wav = Buffer.concat(pieces);
    if (wav.length !== meta.wavBytes) throw new Error('WAV 字节数不一致：收到 ' + wav.length + '，预期 ' + meta.wavBytes);
    await writeFile(options.out, wav);
    const verification = inspectWav(wav);
    const expectedDuration = options.duration;
    const checks = {
      formatPcm: verification.format === 1,
      stereo: verification.channels === 2,
      bitDepth16: verification.bitsPerSample === 16,
      sampleRateMatches: verification.sampleRate === options.sampleRate,
      durationMatches: Math.abs(verification.duration - expectedDuration) <= 0.001,
      sizeMatches: verification.wavBytes === 44 + verification.frames * verification.channels * 2,
      notClipped: verification.peak < 0.999 && verification.clipped === 0,
      audible: verification.peak > 0.05 && verification.rms > 0.01,
      bothChannelsAlive: verification.channelRms.every((v) => v > 0.005),
      noLongTailMissing: verification.lastNonzeroTime !== null && verification.lastNonzeroTime > verification.duration - 2.0,
    };
    const ok = Object.values(checks).every(Boolean);
    const summary = {
      ok,
      out: options.out,
      report: options.report,
      sampleRate: verification.sampleRate,
      channels: verification.channels,
      bitsPerSample: verification.bitsPerSample,
      duration: verification.duration,
      frames: verification.frames,
      wavBytes: verification.wavBytes,
      peak: verification.peak,
      peakDb: verification.peakDb,
      rms: verification.rms,
      rmsDb: verification.rmsDb,
      clipped: verification.clipped,
      channelPeak: verification.channelPeak,
      channelRms: verification.channelRms,
      nonzeroRatio: verification.nonzeroRatio,
      firstNonzeroTime: verification.firstNonzeroTime,
      lastNonzeroTime: verification.lastNonzeroTime,
      renderMs: renderElapsed,
      pageRenderMs: meta.renderMs,
      totalMs: Date.now() - startedAt,
      checks,
      pageStats: {
        peak: meta.peak, peakDb: meta.peakDb, rms: meta.rms, rmsDb: meta.rmsDb,
        nonFinite: meta.nonFinite, clipped: meta.clipped, sections: meta.sections,
        gainApplied: meta.gainApplied ?? 1, reap: meta.reap ?? null,
      },
      manifest: meta.manifest,
      userAgent: meta.userAgent,
      chrome: chromePath,
      renderedAt: new Date().toISOString(),
    };
    await writeFile(options.report, JSON.stringify(summary, null, 2));
    console.log('[render-audio] WAV: ' + options.out + ' (' + verification.wavBytes + ' bytes)');
    console.log('[render-audio] ' + verification.duration.toFixed(3) + ' s · ' + verification.sampleRate + ' Hz · ' + verification.bitsPerSample + '-bit · ' + verification.channels + ' ch');
    console.log('[render-audio] peak ' + verification.peakDb.toFixed(2) + ' dBFS · RMS ' + verification.rmsDb.toFixed(2) + ' dBFS · clipped ' + verification.clipped + ' · channel RMS L/R ' + verification.channelRms.map((v) => v.toFixed(4)).join(' / '));
    console.log('[render-audio] 渲染 ' + renderElapsed + ' ms（总 ' + summary.totalMs + ' ms）· 自检 ' + (ok ? '通过' : '失败'));
    if (!ok) throw new Error('WAV 自检未通过：' + JSON.stringify(checks));
    return summary;
  } finally {
    if (client) client.close();
    if (chrome) await stopChrome(chrome.child, chrome.profileDir);
    if (staticServer) await staticServer.close();
  }
}

const invokedDirectly = Boolean(process.argv[1])
  && path.resolve(process.argv[1]).toLowerCase() === path.resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (invokedDirectly) {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error('[render-audio] ' + error.message);
    process.exit(1);
  }
  if (options.help) {
    console.log(HELP);
    process.exit(0);
  }
  try {
    await run(options);
    process.exit(0);
  } catch (error) {
    console.error('[render-audio] 失败：' + (error?.stack || error?.message || error));
    process.exit(1);
  }
}

export { run, parseArgs, inspectWav, resolveChrome, launchChrome, stopChrome, createPageClient, evaluate, waitForPageReady, describeException };
