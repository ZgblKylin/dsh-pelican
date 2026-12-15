#!/usr/bin/env node
// 一键离线成片编排：音轨（audio/render-audio.mjs）→ 逐帧（render-video.mjs --no-encode）→ 编码混流（render-video.mjs --encode-only）。
// 每个阶段运行前检查已有产物：音轨校验 WAV 头/时长/采样格式并比对音频源码修改时间；帧阶段比对渲染清单的画面源指纹，
// 源一致则断点续跑只补缺失帧，源变化则自动重渲；最终把 ffprobe 复核结果写入 out/export-report.json。
import { spawn } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { computeFrameRange, scanFrames, readManifest, DURATION } from './lib/frames.mjs';
import { readWavInfo } from './lib/wav.mjs';
import { computeSourceStamp, newestMtimeMs, ensureDir, formatBytes, formatDuration, PROJECT_ROOT } from './lib/fsutil.mjs';
import { parse4kToken, resolveVideoOutputPath, resolveExportReportPath, encodeReportFileName, outputResolution, h264LevelNumber, h264LevelLabel, VIDEO_FILTER_4K } from './lib/export-options.mjs';

const HELP = [
  '用法：node tools/export-film.mjs [选项]',
  '',
  '一键输出 out/pelican-test-1080p.mp4；加 -4k 输出 out/pelican-test-4k.mp4；可分段导出到 --from/--to 指定的时间范围。',
  '',
  '阶段开关：',
  '  --skip-audio          跳过音轨渲染；已有有效 WAV 仍会混流，没有则输出无声成片',
  '  --no-audio            成片不含音轨（不渲染也不混流）',
  '  --skip-frames         跳过逐帧阶段，只使用已有且完整的 PNG 帧',
  '  --skip-encode         只执行前面的渲染阶段，不调用 ffmpeg',
  '  --force-audio         忽略已有 WAV，重新渲染音轨',
  '  --force-frames        忽略已有帧，全部重新渲染',
  '  --force               等同 --force-audio --force-frames',
  '',
  '范围与规格：',
  '  --fps <30|60>         帧率（默认 60）',
  '  --from <秒>           起始时间（含，默认 0）',
  '  --to <秒>             结束时间（不含，默认 143）',
  '  --workers <n>         逐帧阶段并行无头 Chrome 数量（默认交给 render-video 自动选择）',
  '  --crf <数值>          x264 CRF（默认 16）',
  '  --preset <名称>       x264 preset（默认 medium）',
  '  --audio-bitrate <值>  AAC 码率（默认 256k）',
  '  --method <方式>       取帧方式 canvas（默认）或 screenshot',
  '  --retries <n>         逐帧失败重试次数（默认 2）',
  '  --timeout <毫秒>      播放页就绪超时（默认 60000）',
  '',
  '4K 上采样（仅编码阶段；源帧仍为既有 1920×1080 PNG，不重渲）：',
  '  -4k, -4K, --4k, --4K  ffmpeg 用 lanczos 把每帧放大到 3840×2160 后编码',
  '                        默认输出 out/pelican-test-4k.mp4 与 out/export-report-4k.json（不覆盖 1080p 报告）',
  '                        保留 BT.709 / limited TV / yuv420p；H.264 High@L5.2（fps > 30）或 L5.1（fps ≤ 30）',
  '                        --4k=true / --4k=1 等价；--4k=false / --4k=0 关闭；上采样不增加原生细节，体积与耗时可能上升',
  '',
  '路径与工具：',
  '  --frames <目录>       PNG 帧目录（默认 .artifacts/frames/<fps>fps）',
  '  --audio-out <wav>     音轨输出（默认 .artifacts/audio/pelican-soundtrack.wav）',
  '  --out <文件.mp4>      成片输出（默认 out/pelican-test-1080p.mp4；加 -4k 默认 out/pelican-test-4k.mp4；显式 --out 优先）',
  '  --report <json>       导出报告（默认 <输出目录>/export-report.json；加 -4k 默认 export-report-4k.json）',
  '  --base-url <地址>     复用已启动的静态服务器（传给逐帧阶段）',
  '  --page <路径>         取帧页面（默认 index.html）',
  '  --chrome <路径>       Chrome 可执行文件',
  '  --ffmpeg <路径>       ffmpeg 可执行文件',
  '  --ffprobe <路径>      ffprobe 可执行文件',
  '  --quiet               渲染阶段静默进度，仅输出阶段横幅与最终摘要',
  '  --help                显示本说明',
  '',
  '示例：node tools/export-film.mjs --fps 60 --workers 4',
  '      node tools/export-film.mjs --skip-frames（沿用已有 PNG 重新编码）',
  '      node tools/export-film.mjs -4k --skip-frames（沿用已有 1920×1080 PNG，仅编码 4K 上采样成片）',
  '      npm run export -- -4k'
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
    fps: 60, from: 0, to: DURATION, workers: null, framesDir: null, out: null, report: null, audioOut: null, is4k: false,
    skipAudio: false, noAudio: false, skipFrames: false, skipEncode: false,
    forceAudio: false, forceFrames: false, force: false,
    crf: 16, preset: 'medium', audioBitrate: '256k', method: 'canvas', retries: 2, timeoutMs: null,
    baseUrl: null, page: null, chrome: null, ffmpeg: null, ffprobe: null, quiet: false, help: false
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
    else if (arg === '--report') options.report = path.resolve(process.cwd(), value());
    else if (arg === '--audio-out') options.audioOut = path.resolve(process.cwd(), value());
    else if (arg === '--skip-audio') options.skipAudio = true;
    else if (arg === '--no-audio') options.noAudio = true;
    else if (arg === '--skip-frames') options.skipFrames = true;
    else if (arg === '--skip-encode') options.skipEncode = true;
    else if (arg === '--force-audio') options.forceAudio = true;
    else if (arg === '--force-frames') options.forceFrames = true;
    else if (arg === '--force') options.force = true;
    else if (arg === '--crf') options.crf = parseIntStrict(value(), '--crf', { min: 0, max: 51 });
    else if (arg === '--preset') options.preset = value();
    else if (arg === '--audio-bitrate') options.audioBitrate = value();
    else if (arg === '--method') { options.method = value(); if (!['canvas', 'screenshot'].includes(options.method)) throw new Error('--method 只能是 canvas 或 screenshot'); }
    else if (arg === '--retries') options.retries = parseIntStrict(value(), '--retries', { min: 0, max: 20 });
    else if (arg === '--timeout') options.timeoutMs = parseIntStrict(value(), '--timeout', { min: 1000, max: 600000 });
    else if (arg === '--base-url') options.baseUrl = value();
    else if (arg === '--page') options.page = value();
    else if (arg === '--chrome') options.chrome = value();
    else if (arg === '--ffmpeg') options.ffmpeg = value();
    else if (arg === '--ffprobe') options.ffprobe = value();
    else if (arg === '--quiet') options.quiet = true;
    else throw new Error('未知参数：' + argv[i] + '（使用 --help 查看用法）');
  }
  return options;
}

function stamp() {
  return new Date().toISOString().replace('T', ' ').slice(11, 19);
}

function log(message, { always = true } = {}) {
  if (always || !quietMode) console.log('[export ' + stamp() + '] ' + message);
}
let quietMode = false;

function runNodeScript(scriptRelative, args) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(PROJECT_ROOT, scriptRelative);
    const child = spawn(process.execPath, [scriptPath, ...args], { cwd: PROJECT_ROOT, stdio: 'inherit', windowsHide: true });
    child.on('error', reject);
    child.on('exit', (code, signal) => resolve({ code, signal }));
  });
}

async function fileExists(filePath) {
  try { return (await stat(filePath)).isFile(); } catch { return false; }
}

// 校验 WAV 是否满足成片混流要求：PCM 16-bit、双声道、48 kHz，时长覆盖导出范围。
async function validateAudio(audioOut, range) {
  if (!(await fileExists(audioOut))) return { ok: false, reason: '文件不存在', info: null };
  try {
    const info = await readWavInfo(audioOut);
    if (info.channels !== 2) return { ok: false, reason: '不是双声道（channels=' + info.channels + '）', info };
    if (info.bitsPerSample !== 16) return { ok: false, reason: '不是 16-bit PCM（bits=' + info.bitsPerSample + '）', info };
    if (info.sampleRate !== 48000) return { ok: false, reason: '采样率不是 48000 Hz（' + info.sampleRate + '）', info };
    if (!(info.duration >= Math.min(DURATION, range.endTime) - 0.05)) return { ok: false, reason: '时长不足（' + info.duration.toFixed(3) + ' s）', info };
    return { ok: true, reason: null, info };
  } catch (error) {
    return { ok: false, reason: '无法解析 WAV：' + (error.message || error), info: null };
  }
}

function describeAudio(info) {
  return info ? info.sampleRate + ' Hz / ' + info.bitsPerSample + '-bit / ' + info.channels + ' 声道 / ' + info.duration.toFixed(3) + ' s' : '—';
}

export async function exportFilm(options) {
  quietMode = options.quiet;
  const is4k = Boolean(options.is4k);
  const outputSize = outputResolution(is4k);
  const levelNumber = h264LevelNumber({ is4k, fps: options.fps });
  const upscaleFilter = is4k ? VIDEO_FILTER_4K : null;
  const range = computeFrameRange({ fps: options.fps, from: options.from, to: options.to });
  const framesDir = options.framesDir || path.join(PROJECT_ROOT, '.artifacts', 'frames', options.fps + 'fps');
  const videoOut = resolveVideoOutputPath({ is4k, out: options.out });
  const reportPath = resolveExportReportPath({ is4k, report: options.report, videoOut });
  const audioOut = options.audioOut || path.join(PROJECT_ROOT, '.artifacts', 'audio', 'pelican-soundtrack.wav');
  const forceAudio = options.force || options.forceAudio;
  const forceFrames = options.force || options.forceFrames;
  const exportStarted = Date.now();
  const report = {
    tool: 'pelican-export-film', version: 1, startedAt: new Date().toISOString(),
    fps: range.fps, from: range.clampedFrom, to: range.clampedTo, startIndex: range.iStart, endIndex: range.iEnd, frameCount: range.frameCount,
    is4k, outputWidth: outputSize.width, outputHeight: outputSize.height, upscaleFilter,
    h264Profile: 'High', h264Level: levelNumber,
    paths: { framesDir, audio: audioOut, video: videoOut, report: reportPath }, stages: {}, warnings: []
  };
  const warn = (message) => { report.warnings.push(message); log('提示：' + message); };
  console.log('──────────────── 鹈鹕测试 · 离线成片编排 ────────────────');
  log('范围：' + range.startTime.toFixed(3) + '–' + range.endTime.toFixed(3) + ' s · ' + range.fps + ' fps · ' + range.frameCount + ' 帧（#' + range.iStart + '–#' + (range.iEnd - 1) + '）');
  log('输出：' + videoOut);
  if (is4k) log('4K 上采样：' + outputSize.width + '×' + outputSize.height + ' · H.264 High@L' + h264LevelLabel(levelNumber) + ' · 滤镜 ' + VIDEO_FILTER_4K + '（仅编码阶段；源帧仍为 1920×1080 PNG）');
  log('报告：' + reportPath);
  if (range.clamped) warn('时间范围超出 0–143 s，已截断为 ' + range.clampedFrom + '–' + range.clampedTo + ' s。');
  await ensureDir(framesDir);
  await ensureDir(path.dirname(videoOut));

  /* ---------- 阶段 1：音轨 ---------- */
  console.log('\n[阶段 1/3] 音轨');
  let audioState = null;
  if (options.noAudio) {
    log('--no-audio：跳过音轨阶段，成片不含音轨。');
    report.stages.audio = { status: 'skipped-no-audio' };
  } else {
    const before = await validateAudio(audioOut, range);
    let reuse = false;
    if (before.ok && !forceAudio && !options.skipAudio) {
      const wavMtime = (await stat(audioOut)).mtimeMs;
      const newestSource = await newestMtimeMs(path.join(PROJECT_ROOT, 'audio'));
      if (newestSource > wavMtime + 500) {
        log('audio/ 源码比 WAV 更新，需要重新渲染音轨。');
      } else {
        reuse = true;
        log('复用已有音轨：' + audioOut + '（' + describeAudio(before.info) + '）');
      }
    }
    if (reuse) {
      audioState = { status: 'reused', ...before };
    } else if (options.skipAudio) {
      log('--skip-audio：跳过音轨渲染阶段。' + (before.ok ? '沿用已有 WAV。' : '没有可用 WAV（' + before.reason + '），成片将为无声。'));
      if (!before.ok) warn('已跳过音轨渲染且没有有效 WAV，成片将不含音轨。');
      audioState = before.ok ? { status: 'reused-after-skip', ...before } : { status: 'skipped-missing', ok: false, reason: before.reason, info: null };
    } else {
      const renderAudioScript = path.join(PROJECT_ROOT, 'tools', 'render-audio.mjs');
      if (!(await fileExists(renderAudioScript))) {
        throw new Error('未找到 tools/render-audio.mjs，无法渲染音轨。可加 --no-audio 输出无声成片，或等音频脚本就绪后重跑。');
      }
      if (before.info) log('已有 WAV 不可用（' + before.reason + '），将重新渲染。');
      await ensureDir(path.dirname(audioOut));
      const args = [path.join('tools', 'render-audio.mjs'), '--out', audioOut, '--sample-rate', '48000'];
      if (options.chrome) args.push('--chrome', options.chrome);
      log('执行：node ' + args.join(' '));
      const audioStarted = Date.now();
      const audioResult = await runNodeScript('tools/render-audio.mjs', args.slice(1));
      if (audioResult.code !== 0) {
        throw new Error('音轨渲染失败（退出码 ' + audioResult.code + (audioResult.signal ? '，信号 ' + audioResult.signal : '') + '）。');
      }
      const after = await validateAudio(audioOut, range);
      if (!after.ok) throw new Error('音轨渲染后校验未通过：' + after.reason + '（' + audioOut + '）');
      log('音轨就绪：' + describeAudio(after.info) + ' · 用时 ' + formatDuration(Date.now() - audioStarted));
      audioState = { status: 'rendered', elapsedMs: Date.now() - audioStarted, ...after };
    }
    report.stages.audio = { status: audioState.status, path: audioOut, usable: Boolean(audioState.ok), info: audioState.info ? { sampleRate: audioState.info.sampleRate, bitsPerSample: audioState.info.bitsPerSample, channels: audioState.info.channels, duration: audioState.info.duration } : null, elapsedMs: audioState.elapsedMs ?? null };
  }
  const audioUsable = Boolean(audioState && audioState.ok);

  /* ---------- 阶段 2：逐帧 ---------- */
  console.log('\n[阶段 2/3] 逐帧渲染');
  if (is4k && !options.skipFrames) log('4K 模式不改变逐帧阶段：仍校验并复用 1920×1080 PNG 帧。');
  if (options.skipFrames) {
    const scan = await scanFrames(framesDir, range.iStart, range.iEnd);
    if (scan.missing.length || scan.invalid.length) {
      throw new Error('--skip-frames 需要已有完整 PNG 帧，但当前缺 ' + scan.missing.length + ' 帧、损坏 ' + scan.invalid.length + ' 帧。请去掉 --skip-frames 重新渲染。');
    }
    log('--skip-frames：复用已有完整帧 ' + range.frameCount + ' 帧。');
    report.stages.frames = { status: 'skipped', frameCount: range.frameCount };
  } else {
    const sourceStamp = await computeSourceStamp();
    const manifest = await readManifest(framesDir);
    let force = forceFrames;
    if (!force) {
      if (!manifest) {
        log('帧目录没有渲染清单，无法确认已有帧是否对应当前源码，将全量渲染。');
        force = true;
      } else if (manifest.sourceStamp !== sourceStamp || manifest.fps !== range.fps) {
        log('画面源或帧率与已有渲染清单不一致，将全量重新渲染。');
        force = true;
      } else {
        log('渲染清单与画面源指纹一致（' + sourceStamp.slice(0, 10) + '…），执行断点续跑。');
      }
    } else {
      log('--force：全部目标帧重新渲染。');
    }
    const args = [path.join('tools', 'render-video.mjs'), '--fps', String(range.fps), '--from', String(range.from), '--to', String(range.to), '--frames', framesDir, '--no-encode', '--no-audio', '--method', options.method, '--retries', String(options.retries)];
    if (options.workers) args.push('--workers', String(options.workers));
    if (options.timeoutMs) args.push('--timeout', String(options.timeoutMs));
    if (options.baseUrl) args.push('--base-url', options.baseUrl);
    if (options.page) args.push('--page', options.page);
    if (options.chrome) args.push('--chrome', options.chrome);
    if (force) args.push('--force');
    if (options.quiet) args.push('--quiet');
    log('执行：node ' + args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' '));
    const framesStarted = Date.now();
    const framesResult = await runNodeScript('tools/render-video.mjs', args.slice(1));
    if (framesResult.code !== 0) {
      throw new Error('逐帧渲染失败（退出码 ' + framesResult.code + '）。可重新运行以断点续跑。');
    }
    const afterManifest = await readManifest(framesDir);
    const scan = await scanFrames(framesDir, range.iStart, range.iEnd);
    if (scan.missing.length || scan.invalid.length) {
      throw new Error('逐帧阶段结束后仍有缺帧：缺 ' + scan.missing.length + ' 帧，损坏 ' + scan.invalid.length + ' 帧。');
    }
    const elapsedMs = Date.now() - framesStarted;
    log('逐帧阶段完成：' + range.frameCount + ' 帧齐备，用时 ' + formatDuration(elapsedMs));
    report.stages.frames = { status: 'rendered', elapsedMs, rendered: afterManifest?.rendered ?? null, reused: afterManifest?.reused ?? null, meanCaptureMs: afterManifest?.meanCaptureMs ?? null };
  }

  /* ---------- 阶段 3：编码混流 ---------- */
  console.log('\n[阶段 3/3] 编码与混流');
  let encodeReport = null;
  if (options.skipEncode) {
    log('--skip-encode：跳过编码阶段。');
    report.stages.encode = { status: 'skipped' };
  } else {
    const scan = await scanFrames(framesDir, range.iStart, range.iEnd);
    if (scan.missing.length || scan.invalid.length) {
      throw new Error('PNG 帧不完整，无法编码：缺 ' + scan.missing.length + ' 帧，损坏 ' + scan.invalid.length + ' 帧。');
    }
    let useAudio = false;
    if (options.noAudio) {
      log('成片不含音轨（--no-audio）。');
    } else if (audioUsable) {
      useAudio = true;
      log('混流音轨：' + audioOut);
    } else {
      warn('没有可用音轨，本次编码为无声成片。');
    }
    const args = [path.join('tools', 'render-video.mjs'), '--encode-only', '--fps', String(range.fps), '--from', String(range.from), '--to', String(range.to), '--frames', framesDir, '--out', videoOut, '--crf', String(options.crf), '--preset', options.preset, '--audio-bitrate', options.audioBitrate, '--retries', String(options.retries)];
    if (is4k) args.push('-4k');
    if (useAudio) args.push('--audio', audioOut); else args.push('--no-audio');
    if (options.quiet) args.push('--quiet');
    if (options.ffmpeg) args.push('--ffmpeg', options.ffmpeg);
    if (options.ffprobe) args.push('--ffprobe', options.ffprobe);
    log('执行：node ' + args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' '));
    const encodeStarted = Date.now();
    const encodeResult = await runNodeScript('tools/render-video.mjs', args.slice(1));
    if (encodeResult.code !== 0) {
      throw new Error('编码阶段失败（退出码 ' + encodeResult.code + '）。');
    }
    const encodeElapsed = Date.now() - encodeStarted;
    const encodeReportName = encodeReportFileName(is4k);
    try {
      encodeReport = JSON.parse(await readFile(path.join(framesDir, encodeReportName), 'utf8'));
    } catch { encodeReport = null; }
    if (!encodeReport) throw new Error('编码完成但未找到 ' + encodeReportName + '，无法复核成片元数据。');
    if (Boolean(encodeReport.is4k) !== is4k) throw new Error('编码报告的 4K 标记与请求不一致：' + encodeReportName);
    if (encodeReport.output !== videoOut) encodeReport.output = videoOut;
    if (encodeReport.problems && encodeReport.problems.length) {
      throw new Error('成片元数据复核未通过：' + encodeReport.problems.join('；'));
    }
    report.stages.encode = { status: 'complete', elapsedMs: encodeElapsed, ...encodeReport };
  }

  report.finishedAt = new Date().toISOString();
  report.elapsedMs = Date.now() - exportStarted;
  const allDone = !options.skipEncode && !options.skipFrames && !options.skipAudio;
  report.status = options.skipEncode ? 'frames-only' : 'complete';
  try {
    await ensureDir(path.dirname(reportPath));
    await (await import('node:fs/promises')).writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  } catch (error) {
    console.error('[export-film] 导出报告写入失败：' + (error && error.message || error));
  }

  console.log('\n──────────────── 导出摘要 ────────────────');
  console.log('范围：' + range.startTime.toFixed(3) + '–' + range.endTime.toFixed(3) + ' s · ' + range.fps + ' fps · ' + range.frameCount + ' 帧');
  console.log('音轨：' + (report.stages.audio ? report.stages.audio.status + (report.stages.audio.usable ? '（' + describeAudio(audioState.info) + '）' : '') : '—'));
  console.log('逐帧：' + (report.stages.frames ? report.stages.frames.status + (report.stages.frames.elapsedMs ? '（' + formatDuration(report.stages.frames.elapsedMs) + '）' : '') : '—'));
  if (report.stages.encode && report.stages.encode.status === 'complete') {
    const enc = report.stages.encode;
    const probe = enc.probe || {};
    console.log('编码：完成（' + formatDuration(enc.elapsedMs) + '）');
    console.log('成片：' + videoOut);
    if (is4k) console.log('  4K 上采样 ' + outputSize.width + '×' + outputSize.height + ' · ' + VIDEO_FILTER_4K + ' · H.264 High@L' + h264LevelLabel(levelNumber));
    if (probe.video) console.log('  视频 ' + probe.video.codec + ' / ' + (probe.video.profile || '?') + (probe.video.level != null ? '@L' + h264LevelLabel(probe.video.level) : '') + ' / ' + probe.video.width + '×' + probe.video.height + ' / ' + probe.video.pixFmt + ' / ' + probe.video.rFrameRate + ' fps / ' + (probe.video.bitRate ? (probe.video.bitRate / 1e6).toFixed(2) + ' Mbps' : '—'));
    if (probe.audio) console.log('  音频 ' + probe.audio.codec + ' / ' + probe.audio.sampleRate + ' Hz / ' + probe.audio.channels + ' 声道 / ' + (probe.audio.bitRate ? Math.round(probe.audio.bitRate / 1000) + ' kbps' : '—'));
    console.log('  时长 ' + Number(probe.format?.duration || 0).toFixed(3) + ' s · 文件大小 ' + formatBytes(enc.bytes || 0));
  } else {
    console.log('成片：未编码（--skip-encode）');
  }
  console.log('报告：' + reportPath);
  console.log('总用时：' + formatDuration(report.elapsedMs));
  if (report.warnings.length) console.log('提示：' + report.warnings.join('；'));
  return report;
}

const invokedDirectly = Boolean(process.argv[1])
  && path.resolve(process.argv[1]).toLowerCase() === path.resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (invokedDirectly) {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error('[export-film] ' + error.message);
    process.exit(1);
  }
  if (options.help) {
    console.log(HELP);
    process.exit(0);
  }
  try {
    await exportFilm(options);
  } catch (error) {
    console.error('[export-film] 失败：' + (error && error.message || error));
    process.exit(1);
  }
}
