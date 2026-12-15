#!/usr/bin/env node
// 离线逐帧渲染与编码：无头 Chrome 打开根播放页 capture=1，经 window.__PELICAN_FILM__ 按 index/fps 定帧取 1920×1080 PNG，
// 可选并行 workers、断点续跑与分段导出，最后把 PNG 序列与 WAV 交给 ffmpeg 编码为 H.264/AAC MP4。
import { createWriteStream } from 'node:fs';
import { readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createStaticServer } from './serve.mjs';
import { resolveChrome, killChromeSync } from './lib/cdp.mjs';
import { openFilmSession, buildFilmUrl } from './lib/film.mjs';
import { resolveFfmpeg, resolveFfprobe, encodeFilm, probeMedia, validateProbe } from './lib/ffmpeg.mjs';
import { parse4kToken, resolveVideoOutputPath, encodeReportFileName, outputResolution, h264LevelNumber, h264LevelLabel, VIDEO_FILTER_4K } from './lib/export-options.mjs';
import { readWavInfo } from './lib/wav.mjs';
import { framePath, frameFileName, computeFrameRange, frameFileInfo, scanFrames, readManifest, writeManifest, writeFileAtomic, FRAME_WIDTH, FRAME_HEIGHT, DURATION } from './lib/frames.mjs';
import { ensureDir, computeSourceStamp, formatBytes, formatDuration, PROJECT_ROOT } from './lib/fsutil.mjs';

const TOOL_VERSION = 1;
const DEFAULT_AUDIO = path.join(PROJECT_ROOT, '.artifacts', 'audio', 'pelican-soundtrack.wav');

const HELP = [
  '用法：node tools/render-video.mjs [选项]',
  '',
  '逐帧渲染根播放页并编码成片；默认 60 fps、全片 0–143 s、输出 out/pelican-test-1080p.mp4；加 -4k 输出 out/pelican-test-4k.mp4。',
  '',
  '选项：',
  '  --fps <30|60>           帧率（默认 60；接受 1–120 的整数）',
  '  --from <秒>             起始时间（含，默认 0）',
  '  --to <秒>               结束时间（不含，默认 143；超过片长按 143 截断）',
  '  --workers <n>           并行无头 Chrome 数量（默认自动，最多 4）',
  '  --frames <目录>         PNG 帧目录（默认 .artifacts/frames/<fps>fps）',
  '  --out <文件.mp4>        MP4 输出（默认 out/pelican-test-1080p.mp4；加 4K 时默认 out/pelican-test-4k.mp4；显式 --out 优先）',
  '',
  '4K 上采样（仅编码阶段，源 PNG 仍为 1920×1080）：',
  '  -4k, -4K, --4k, --4K   ffmpeg 用 lanczos 把每帧放大到 3840×2160 后编码；不重渲、不改动 PNG 帧',
  '  --4k=true / --4k=1      等价的显式取值；--4k=false / --4k=0 关闭',
  '                          滤镜保留 BT.709 色彩矩阵、limited TV 范围与 yuv420p',
  '                          H.264 High@L5.2（fps > 30）或 High@L5.1（fps ≤ 30）；1080p 保持 High@L4.2',
  '                          上采样不产生新的原生细节；码率、编码耗时与体积都会增加',
  '  --audio <wav>           音轨 WAV（默认 .artifacts/audio/pelican-soundtrack.wav）',
  '  --no-audio              忽略音轨，即使 WAV 存在也输出无声视频',
  '  --no-encode             只渲染 PNG 帧，不调用 ffmpeg',
  '  --encode-only           跳过渲染，直接使用已有完整帧编码',
  '  --force                 忽略已有有效帧，全部重新渲染',
  '  --crf <数值>            x264 CRF（默认 16，越小质量越高）',
  '  --preset <名称>         x264 preset（默认 medium）',
  '  --audio-bitrate <码率>  AAC 码率（默认 256k）',
  '  --gop <帧数>            关键帧间隔（默认 2 秒）',
  '  --method <方式>         取帧方式 canvas（默认，toDataURL）或 screenshot（CDP 截图）',
  '  --retries <n>           单帧失败后的重试次数（默认 2）',
  '  --timeout <毫秒>        页面就绪超时（默认 60000）',
  '  --base-url <地址>       复用已启动的静态服务器',
  '  --page <路径>           取帧页面（默认 index.html）',
  '  --chrome <路径>         Chrome 可执行文件（也可用环境变量 CHROME_PATH）',
  '  --ffmpeg <路径>         ffmpeg 可执行文件（也可用环境变量 FFMPEG_PATH）',
  '  --ffprobe <路径>        ffprobe 可执行文件',
  '  --log <文件>            日志文件（默认 <frames>/render.log）',
  '  --quiet                 仅在控制台输出告警与最终摘要（日志文件仍完整记录）',
  '  --help                  显示本说明',
  '',
  '续跑：默认跳过已有且为 1920×1080 的有效 PNG，只补缺失/损坏的帧；--force 覆盖重渲。',
  '分段：--from/--to 选择时间范围，帧文件名始终用全局帧序号 frame-<index>.png，可与全片帧目录共用。',
  '4K 只影响编码阶段与默认输出名：encode-report 写入 encode-report-4k.json，不覆盖 1080p 的 encode-report.json。',
  '示例：node tools/render-video.mjs -4k --encode-only --fps 60',
  '      node tools/render-video.mjs --encode-only --fps 30 --out out/clip-1080p30.mp4'
].join('\n');

function parseIntStrict(value, name, { min = -Infinity, max = Infinity } = {}) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new Error(name + ' 需要 ' + min + '–' + max + ' 的整数，收到：' + value);
  }
  return number;
}

function parseNumberStrict(value, name) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(name + ' 需要有限数值，收到：' + value);
  return number;
}

export function parseArgs(argv) {
  const options = {
    fps: 60, from: 0, to: DURATION, workers: null, framesDir: null, out: null, audio: null, audioExplicit: false,
    noAudio: false, noEncode: false, encodeOnly: false, force: false, is4k: false, crf: 16, preset: 'medium',
    audioBitrate: '256k', gop: null, method: 'canvas', retries: 2, timeoutMs: 60000,
    baseUrl: null, page: 'index.html', chrome: null, ffmpeg: null, ffprobe: null, logFile: null,
    quiet: false, help: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    const fourK = parse4kToken(argv[i]);
    if (fourK !== undefined) { options.is4k = fourK; continue; }
    let arg = argv[i];
    let inline = null;
    if (arg.startsWith('--') && arg.includes('=')) {
      inline = arg.slice(arg.indexOf('=') + 1);
      arg = arg.slice(0, arg.indexOf('='));
    }
    const value = () => {
      if (inline !== null) return inline;
      i += 1;
      if (i >= argv.length) throw new Error('参数缺少取值：' + arg);
      return argv[i];
    };
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--fps') options.fps = parseIntStrict(value(), '--fps', { min: 1, max: 120 });
    else if (arg === '--from') options.from = parseNumberStrict(value(), '--from');
    else if (arg === '--to') options.to = parseNumberStrict(value(), '--to');
    else if (arg === '--workers') options.workers = parseIntStrict(value(), '--workers', { min: 1, max: 16 });
    else if (arg === '--frames') options.framesDir = path.resolve(process.cwd(), value());
    else if (arg === '--out') options.out = path.resolve(process.cwd(), value());
    else if (arg === '--audio') { options.audio = path.resolve(process.cwd(), value()); options.audioExplicit = true; }
    else if (arg === '--no-audio') options.noAudio = true;
    else if (arg === '--no-encode') options.noEncode = true;
    else if (arg === '--encode-only') options.encodeOnly = true;
    else if (arg === '--force') options.force = true;
    else if (arg === '--crf') options.crf = parseIntStrict(value(), '--crf', { min: 0, max: 51 });
    else if (arg === '--preset') options.preset = value();
    else if (arg === '--audio-bitrate') options.audioBitrate = value();
    else if (arg === '--gop') options.gop = parseIntStrict(value(), '--gop', { min: 1, max: 3600 });
    else if (arg === '--method') { options.method = value(); if (!['canvas', 'screenshot'].includes(options.method)) throw new Error('--method 只能是 canvas 或 screenshot'); }
    else if (arg === '--retries') options.retries = parseIntStrict(value(), '--retries', { min: 0, max: 20 });
    else if (arg === '--timeout') options.timeoutMs = parseIntStrict(value(), '--timeout', { min: 1000, max: 600000 });
    else if (arg === '--base-url') options.baseUrl = value();
    else if (arg === '--page') options.page = value();
    else if (arg === '--chrome') options.chrome = value();
    else if (arg === '--ffmpeg') options.ffmpeg = value();
    else if (arg === '--ffprobe') options.ffprobe = value();
    else if (arg === '--log') options.logFile = path.resolve(process.cwd(), value());
    else if (arg === '--quiet') options.quiet = true;
    else throw new Error('未知参数：' + argv[i] + '（使用 --help 查看用法）');
  }
  return options;
}

// 自动并行度：按逻辑核数每 4 核 1 个 Chrome，上限 4；空闲内存不足时降低并发，避免软件光栅化抖动。
function defaultWorkers() {
  const cores = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
  const byCpu = Math.max(1, Math.min(4, Math.floor(cores / 4) || 1));
  const freeGb = os.freemem() / (1024 ** 3);
  if (freeGb < 2) return 1;
  if (freeGb < 4) return Math.min(2, byCpu);
  return byCpu;
}

function createLogger({ quiet, logPath }) {
  let stream = null;
  try {
    stream = createWriteStream(logPath, { flags: 'a' });
    stream.on('error', () => { stream = null; });
  } catch { stream = null; }
  const stamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
  return {
    line(message, { always = false } = {}) {
      const text = '[render-video ' + stamp() + '] ' + message;
      if (stream) stream.write(text + '\n');
      if (always || !quiet) console.log(text);
    },
    raw(message) { console.log(message); },
    async close() {
      if (!stream) return;
      await new Promise((resolve) => stream.end(resolve));
    }
  };
}

// 解析并校验可复用的 WAV 音轨；返回 null 表示没有可用音轨。
async function inspectAudio(options, range, log) {
  if (options.noAudio) return null;
  const audioPath = options.audio || DEFAULT_AUDIO;
  let exists = true;
  try { await stat(audioPath); } catch { exists = false; }
  if (!exists) {
    if (options.audioExplicit) throw new Error('指定的音轨不存在：' + audioPath);
    log.line('未找到音轨 WAV：' + audioPath + '。将只编码无声视频；可先运行 node tools/render-audio.mjs 生成。', { always: true });
    return null;
  }
  const info = await readWavInfo(audioPath);
  if (info.channels !== 2) throw new Error('音轨不是双声道：' + audioPath + '（channels=' + info.channels + '）');
  if (info.duration + 0.06 < range.endTime) throw new Error('音轨时长不足：' + info.duration.toFixed(3) + ' s < 所需 ' + range.endTime.toFixed(3) + ' s');
  return { path: audioPath, info, sampleRate: info.sampleRate };
}

async function encodeStage({ options, range, framesDir, videoOut, log }) {
  const is4k = Boolean(options.is4k);
  const outputSize = outputResolution(is4k);
  const levelNumber = h264LevelNumber({ is4k, fps: range.fps });
  const upscaleFilter = is4k ? VIDEO_FILTER_4K : null;
  const scan = await scanFrames(framesDir, range.iStart, range.iEnd);
  if (scan.missing.length || scan.invalid.length) {
    const sample = scan.missing.slice(0, 8).map((index) => '#' + index).join('、');
    throw new Error('PNG 帧不完整，无法编码：缺 ' + scan.missing.length + ' 帧，损坏 ' + scan.invalid.length + ' 帧' + (sample ? '（' + sample + '…）' : '') + '。');
  }
  const audio = await inspectAudio(options, range, log);
  const ffmpeg = resolveFfmpeg(options.ffmpeg);
  let ffprobe = null;
  try { ffprobe = resolveFfprobe(options.ffprobe, ffmpeg); } catch (error) { log.line('ffprobe 不可用，将跳过成片元数据复核：' + (error.message || error), { always: true }); }
  await ensureDir(path.dirname(videoOut));
  const tempOut = videoOut + '.part';
  try { await unlink(tempOut); } catch { /* 无残留临时文件 */ }
  log.line('开始编码：' + range.frameCount + ' 帧 → ' + videoOut + (audio ? '（含音轨 ' + audio.path + '）' : '（无声）') + (is4k ? ' · 4K 上采样 ' + outputSize.width + '×' + outputSize.height + '（lanczos）' : ''), { always: true });
  let lastPercent = -1;
  let lastAt = 0;
  const started = Date.now();
  await encodeFilm({
    ffmpeg, framesDir, fps: range.fps, startNumber: range.iStart, frameCount: range.frameCount, output: tempOut,
    audioPath: audio ? audio.path : null, audioStart: range.startTime, audioSampleRate: audio ? audio.sampleRate : 48000,
    crf: options.crf, preset: options.preset, audioBitrate: options.audioBitrate, gop: options.gop, is4k,
    onProgress: ({ time, done }) => {
      const percent = Math.min(100, Math.floor((time / range.durationSeconds) * 100));
      if (done || percent >= lastPercent + 10 || Date.now() - lastAt > 15000) {
        lastPercent = percent;
        lastAt = Date.now();
        log.line('编码进度 ' + String(percent).padStart(3) + '% · ' + time.toFixed(1) + '/' + range.durationSeconds.toFixed(1) + ' s');
      }
    }
  });
  await unlink(videoOut).catch(() => {});
  await rename(tempOut, videoOut);
  const bytes = (await stat(videoOut)).size;
  const result = { output: videoOut, bytes, videoSeconds: range.durationSeconds, crf: options.crf, preset: options.preset, audio: audio ? audio.path : null, elapsedMs: Date.now() - started, probe: null, problems: [] };
  if (ffprobe) {
    result.probe = await probeMedia(ffprobe, videoOut);
    result.problems = validateProbe(result.probe, { fps: range.fps, expectedAudio: Boolean(audio), is4k });
  }
  const summary = {
    tool: 'pelican-render-video', kind: 'encode-report', createdAt: new Date().toISOString(),
    output: videoOut, bytes, fps: range.fps, startIndex: range.iStart, endIndex: range.iEnd, frameCount: range.frameCount,
    crf: options.crf, preset: options.preset, audio: audio ? audio.path : null, elapsedMs: result.elapsedMs,
    is4k, outputWidth: outputSize.width, outputHeight: outputSize.height, upscaleFilter,
    h264Profile: 'High', h264Level: levelNumber, probe: result.probe, problems: result.problems
  };
  await writeFile(path.join(framesDir, encodeReportFileName(is4k)), JSON.stringify(summary, null, 2) + '\n', 'utf8');
  log.line('编码完成：' + videoOut + '（' + formatBytes(bytes) + '，用时 ' + formatDuration(result.elapsedMs) + '）', { always: true });
  log.line('  输出：' + outputSize.width + '×' + outputSize.height + (is4k ? '（4K 上采样：' + VIDEO_FILTER_4K + '）' : '（源帧分辨率，未上采样）') + ' · 期望 High@L' + h264LevelLabel(levelNumber), { always: true });
  if (result.probe) {
    const v = result.probe.video || {};
    const a = result.probe.audio || null;
    log.line('  视频：' + v.codec + ' / ' + (v.profile || '?') + (v.level != null ? '@L' + h264LevelLabel(v.level) : '') + ' / ' + v.width + '×' + v.height + ' / ' + v.pixFmt + ' / ' + v.rFrameRate + ' fps' + (v.bitRate ? ' / ' + (v.bitRate / 1e6).toFixed(2) + ' Mbps' : ''), { always: true });
    if (a) log.line('  音频：' + a.codec + ' / ' + a.sampleRate + ' Hz / ' + a.channels + ' 声道' + (a.bitRate ? ' / ' + Math.round(a.bitRate / 1000) + ' kbps' : ''), { always: true });
    log.line('  容器时长：' + Number(result.probe.format?.duration || 0).toFixed(3) + ' s · 文件大小 ' + formatBytes(bytes), { always: true });
  }
  if (result.problems.length) throw new Error('成片元数据复核未通过：\n  ' + result.problems.join('\n  '));
  return result;
}

export async function renderVideo(options) {
  const range = computeFrameRange({ fps: options.fps, from: options.from, to: options.to });
  const is4k = Boolean(options.is4k);
  const framesDir = options.framesDir || path.join(PROJECT_ROOT, '.artifacts', 'frames', options.fps + 'fps');
  const videoOut = resolveVideoOutputPath({ is4k, out: options.out });
  const workers = options.workers || defaultWorkers();
  await ensureDir(framesDir);
  await ensureDir(path.dirname(videoOut));
  const log = createLogger({ quiet: options.quiet, logPath: options.logFile || path.join(framesDir, 'render.log') });
  const stamp = new Date().toISOString();
  log.line('启动：fps=' + range.fps + '，范围 ' + range.startTime.toFixed(3) + '–' + range.endTime.toFixed(3) + ' s，共 ' + range.frameCount + ' 帧（序号 #' + range.iStart + '–#' + (range.iEnd - 1) + '），workers=' + workers + '，method=' + options.method + (is4k ? '，4K 上采样输出（3840×2160）' : ''), { always: true });
  if (range.clamped) log.line('时间范围超出 0–' + DURATION + ' s，已截断为 ' + range.clampedFrom + '–' + range.clampedTo + ' s。', { always: true });
  log.line('帧目录：' + framesDir, { always: true });

  const sourceStamp = await computeSourceStamp();
  const existingManifest = await readManifest(framesDir);
  if (existingManifest && existingManifest.sourceStamp && existingManifest.sourceStamp !== sourceStamp) {
    log.line('提示：画面源文件与上次渲染清单的指纹不同；默认续跑只补缺失帧，如需全部重渲请加 --force。', { always: true });
  }
  const baseManifest = {
    tool: 'pelican-render-video', version: TOOL_VERSION, fps: range.fps, width: FRAME_WIDTH, height: FRAME_HEIGHT,
    from: range.clampedFrom, to: range.clampedTo, iStart: range.iStart, iEnd: range.iEnd, frameCount: range.frameCount,
    sourceStamp, method: options.method, workers, status: 'rendering', startedAt: stamp
  };

  const sessions = new Set();
  let server = null;
  let interrupted = false;
  const onSignal = () => {
    if (interrupted) return;
    interrupted = true;
    try { log.line('收到中断信号，正在关闭 Chrome…', { always: true }); } catch { /* 忽略 */ }
    for (const session of sessions) { try { killChromeSync(session.chrome); } catch { /* 忽略 */ } }
    process.exit(130);
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
  try {
    await writeManifest(framesDir, baseManifest);
    let renderStats = { rendered: 0, reused: 0, failed: 0, failures: [], meanCaptureMs: 0 };
    if (!options.encodeOnly) {
      const scan = await scanFrames(framesDir, range.iStart, range.iEnd);
      const existing = new Set(scan.present);
      const invalidSet = new Set(scan.invalid.map((item) => item.index));
      const targets = [];
      for (let index = range.iStart; index < range.iEnd; index += 1) {
        if (!options.force && existing.has(index)) continue;
        targets.push(index);
      }
      const reused = range.frameCount - targets.length;
      log.line('已有有效帧 ' + reused + ' / ' + range.frameCount + '，本次需渲染 ' + targets.length + ' 帧' + (invalidSet.size && !options.force ? '（其中损坏 ' + invalidSet.size + ' 帧将覆盖）' : ''), { always: true });
      if (targets.length > 0) {
        if (options.baseUrl) {
          const probe = await fetch(new URL('/', options.baseUrl), { method: 'HEAD' });
          if (!probe.ok) throw new Error('无法连接 --base-url 指定的服务器：' + options.baseUrl);
        } else {
          server = await createStaticServer({ port: 0 });
        }
        const baseUrl = options.baseUrl || server.url;
        const pageUrl = buildFilmUrl(baseUrl, { page: options.page, t: 0 });
        const chromePath = resolveChrome(options.chrome);
        log.line('取帧页面：' + pageUrl, { always: true });
        log.line('Chrome：' + chromePath, { always: true });
        const state = { next: 0, done: 0, rendered: 0, reused, failed: 0, failures: [], captureMsSum: 0, firstRenderAt: 0, startedAt: Date.now(), lastReportAt: 0 };
        const totalToRender = targets.length;
        const report = (force = false) => {
          const now = Date.now();
          if (!force && now - state.lastReportAt < 5000) return;
          state.lastReportAt = now;
          const elapsed = Math.max(1, now - state.startedAt);
          const rate = state.rendered / (elapsed / 1000);
          const remaining = totalToRender - state.done;
          const eta = rate > 0 ? formatDuration((remaining / rate) * 1000) : '—';
          const percent = ((state.done / totalToRender) * 100).toFixed(1);
          log.line('进度 ' + state.done + '/' + totalToRender + '（' + percent + '%）· ' + rate.toFixed(2) + ' 帧/秒 · 平均 ' + (state.rendered ? Math.round(state.captureMsSum / state.rendered) : 0) + ' ms/帧 · 已用 ' + formatDuration(elapsed) + ' · 预计剩余 ' + eta, { always: false });
        };
        const nextFrame = () => (state.next < targets.length ? targets[state.next++] : null);
        const startedAtMs = Date.now();
        const worker = async (workerId) => {
          let session = null;
          const prefix = workers > 1 ? '[w' + workerId + '] ' : '';
          const wlog = (message) => log.line(prefix + message);
          const dispose = async () => {
            if (!session) return;
            sessions.delete(session);
            const current = session;
            session = null;
            try { await current.close(); } catch { /* 忽略关闭错误 */ }
          };
          const ensure = async () => {
            if (session) return session;
            let lastError = null;
            for (let attempt = 1; attempt <= 2; attempt += 1) {
              try {
                session = await openFilmSession({ chromePath, url: pageUrl, timeoutMs: options.timeoutMs });
                sessions.add(session);
                wlog('Chrome 就绪：canvas ' + (session.info.canvas ? session.info.canvas.width + '×' + session.info.canvas.height : '未知') + '，视口 ' + session.info.viewport.innerWidth + '×' + session.info.viewport.innerHeight);
                return session;
              } catch (error) {
                lastError = error;
                wlog('启动会话失败（第 ' + attempt + ' 次）：' + (error.message || error));
                await dispose();
                if (attempt < 2) await delay(600);
              }
            }
            throw lastError;
          };
          try {
            while (!interrupted) {
              const index = nextFrame();
              if (index === null) break;
              const t = index / options.fps;
              let captured = null;
              let lastError = null;
              for (let attempt = 1; attempt <= options.retries + 1; attempt += 1) {
                try {
                  const active = await ensure();
                  captured = await active.capture(t, { method: options.method });
                  await writeFileAtomic(framePath(framesDir, index), captured.buffer);
                  break;
                } catch (error) {
                  lastError = error;
                  wlog('帧 #' + index + '（t=' + t.toFixed(4) + '）第 ' + attempt + ' 次失败：' + (error.message || error));
                  await dispose();
                  if (attempt <= options.retries) await delay(300 * attempt);
                }
              }
              if (captured) {
                state.rendered += 1;
                state.captureMsSum += captured.ms;
                state.done += 1;
                report(false);
              } else {
                state.failed += 1;
                state.failures.push({ index, t, error: String(lastError && lastError.message || lastError) });
                state.done += 1;
                log.line('帧 #' + index + ' 重试 ' + options.retries + ' 次后仍失败，已记录并继续其他帧。', { always: true });
              }
            }
          } catch (error) {
            log.line((workers > 1 ? prefix : '') + 'worker 异常中止：' + (error.message || error), { always: true });
            state.failures.push({ index: null, error: String(error.message || error) });
          } finally {
            await dispose();
          }
        };
        report(true);
        const results = await Promise.allSettled(Array.from({ length: workers }, (_, k) => worker(k + 1)));
        report(true);
        for (const item of results) {
          if (item.status === 'rejected') state.failures.push({ index: null, error: String(item.reason && item.reason.message || item.reason) });
        }
        const elapsedMs = Date.now() - startedAtMs;
        renderStats = {
          rendered: state.rendered, reused: state.reused, failed: state.failed + state.failures.filter((item) => item.index === null).length,
          failures: state.failures, meanCaptureMs: state.rendered ? Math.round(state.captureMsSum / state.rendered) : 0,
          elapsedMs, framesPerSecond: state.rendered / Math.max(0.001, elapsedMs / 1000)
        };
        log.line('渲染阶段结束：新渲染 ' + renderStats.rendered + ' 帧，复用 ' + renderStats.reused + ' 帧，失败 ' + state.failed + ' 帧，用时 ' + formatDuration(elapsedMs) + '，均速 ' + renderStats.framesPerSecond.toFixed(2) + ' 帧/秒，平均 ' + renderStats.meanCaptureMs + ' ms/帧', { always: true });
        if (state.failures.length) {
          log.line('失败帧：' + state.failures.slice(0, 20).map((item) => item.index === null ? 'worker: ' + item.error : '#' + item.index + ' ' + item.error).join('；'), { always: true });
        }
      } else {
        renderStats.reused = reused;
        log.line('目标帧已全部存在，无需渲染。', { always: true });
      }
    } else {
      log.line('--encode-only：跳过渲染，直接校验已有帧并编码。', { always: true });
    }
    const status = renderStats.failures && renderStats.failures.length ? 'incomplete' : 'complete';
    await writeManifest(framesDir, { ...baseManifest, status, finishedAt: new Date().toISOString(), rendered: renderStats.rendered, reused: renderStats.reused, failed: renderStats.failed, meanCaptureMs: renderStats.meanCaptureMs, elapsedMs: renderStats.elapsedMs || 0 });
    if (renderStats.failures && renderStats.failures.length) {
      throw new Error('逐帧渲染存在 ' + renderStats.failures.length + ' 个失败项，未进行编码；修复后重新运行可续跑。');
    }
    let encodeResult = null;
    if (!options.noEncode) {
      encodeResult = await encodeStage({ options, range, framesDir, videoOut, log });
    } else {
      log.line('--no-encode：PNG 帧位于 ' + framesDir + '，未调用 ffmpeg。', { always: true });
    }
    return { range, framesDir, videoOut, renderStats, encodeResult };
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    if (server) await server.close().catch(() => {});
    await log.close();
  }
}

const invokedDirectly = Boolean(process.argv[1])
  && path.resolve(process.argv[1]).toLowerCase() === path.resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (invokedDirectly) {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error('[render-video] ' + error.message);
    process.exit(1);
  }
  if (options.help) {
    console.log(HELP);
    process.exit(0);
  }
  try {
    await renderVideo(options);
  } catch (error) {
    console.error('[render-video] 失败：' + (error && error.message || error));
    process.exit(1);
  }
}
