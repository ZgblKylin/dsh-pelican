// ffmpeg / ffprobe 调用封装：定位可执行文件、编码 H.264/AAC MP4、解析进度与探测成片元数据。
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { videoFilterFor, h264LevelNumber, h264LevelLabel, outputResolution } from './export-options.mjs';

function probeBinary(candidate, args = ['-version']) {
  if (!candidate) return false;
  try {
    const result = spawnSync(candidate, args, { encoding: 'utf8', timeout: 15000, windowsHide: true });
    return result.status === 0;
  } catch {
    return false;
  }
}

function commonDirs() {
  const dirs = [];
  if (process.platform === 'win32') {
    dirs.push('C:\\ffmpeg\\bin');
    dirs.push('C:\\Program Files\\ffmpeg\\bin');
    dirs.push('C:\\tools\\ffmpeg\\bin');
    if (process.env.LOCALAPPDATA) dirs.push(path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links'));
  }
  return dirs;
}

export function resolveFfmpeg(explicit) {
  const candidates = [];
  if (explicit) candidates.push({ value: explicit, required: true, label: '--ffmpeg' });
  if (process.env.FFMPEG_PATH) candidates.push({ value: process.env.FFMPEG_PATH, required: true, label: 'FFMPEG_PATH' });
  candidates.push({ value: 'ffmpeg', label: 'PATH 中的 ffmpeg' });
  for (const dir of commonDirs()) {
    const exe = path.join(dir, process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg');
    if (existsSync(exe)) candidates.push({ value: exe, label: exe });
  }
  const checked = [];
  for (const candidate of candidates) {
    checked.push(candidate.value);
    if (probeBinary(candidate.value)) return candidate.value;
    if (candidate.required) throw new Error('指定的 ffmpeg 不可用：' + candidate.value);
  }
  throw new Error('未找到可用的 ffmpeg。请安装 ffmpeg 或用 --ffmpeg <路径> / 环境变量 FFMPEG_PATH 指定。已检查：\n  ' + checked.join('\n  '));
}

export function resolveFfprobe(explicit, ffmpegPath = null) {
  const candidates = [];
  if (explicit) candidates.push({ value: explicit, required: true, label: '--ffprobe' });
  if (process.env.FFPROBE_PATH) candidates.push({ value: process.env.FFPROBE_PATH, required: true, label: 'FFPROBE_PATH' });
  candidates.push({ value: 'ffprobe', label: 'PATH 中的 ffprobe' });
  if (ffmpegPath && ffmpegPath !== 'ffmpeg') {
    const sibling = path.join(path.dirname(ffmpegPath), process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
    if (existsSync(sibling)) candidates.push({ value: sibling, label: sibling });
  }
  for (const dir of commonDirs()) {
    const exe = path.join(dir, process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe');
    if (existsSync(exe)) candidates.push({ value: exe, label: exe });
  }
  const checked = [];
  for (const candidate of candidates) {
    checked.push(candidate.value);
    if (probeBinary(candidate.value)) return candidate.value;
    if (candidate.required) throw new Error('指定的 ffprobe 不可用：' + candidate.value);
  }
  throw new Error('未找到可用的 ffprobe。请安装 ffmpeg（含 ffprobe）或用 --ffprobe <路径> / 环境变量 FFPROBE_PATH 指定。已检查：\n  ' + checked.join('\n  '));
}

// 运行外部程序并收集输出；onStdout / onStderr 逐块接收文本，stdout / stderr 同时完整保留。
export function runTool(command, args, { cwd = undefined, onStdout = null, onStderr = null, timeoutMs = 0, maxBuffer = 8 * 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = timeoutMs > 0 ? setTimeout(() => {
      timedOut = true;
      try { child.kill('SIGKILL'); } catch { /* 忽略 */ }
    }, timeoutMs) : null;
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      stdout = (stdout + chunk).slice(-maxBuffer);
      if (onStdout) onStdout(chunk);
    });
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-maxBuffer);
      if (onStderr) onStderr(chunk);
    });
    child.on('error', (error) => {
      if (timer) clearTimeout(timer);
      reject(new Error('无法启动 ' + command + '：' + (error.message || error)));
    });
    child.on('close', (code, signal) => {
      if (timer) clearTimeout(timer);
      resolve({ code, signal, timedOut, stdout, stderr });
    });
  });
}

function positiveIntOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : null;
}

export function buildEncodeArgs({
  pattern, fps, startNumber, frameCount, audioPath = null, audioStart = 0,
  crf = 16, preset = 'medium', audioBitrate = '256k', audioSampleRate = 48000,
  gop = null, title = '鹈鹕测试：人类自古以来就痴迷于画鹈鹕骑自行车', output, outputFormat = 'mp4',
  is4k = false
}) {
  const duration = frameCount / fps;
  const args = ['-hide_banner', '-nostdin', '-y', '-loglevel', 'error'];
  args.push('-progress', 'pipe:1', '-nostats');
  args.push('-f', 'image2', '-framerate', String(fps), '-start_number', String(startNumber), '-i', pattern);
  if (audioPath) {
    args.push('-ss', String(Math.max(0, audioStart)), '-t', String(duration), '-i', audioPath);
  }
  args.push('-map', '0:v:0');
  if (audioPath) args.push('-map', '1:a:0');
  const levelLabel = h264LevelLabel(h264LevelNumber({ is4k, fps }));
  args.push('-c:v', 'libx264', '-preset', String(preset), '-crf', String(crf), '-profile:v', 'high', '-level', levelLabel);
  args.push('-pix_fmt', 'yuv420p');
  args.push('-vf', videoFilterFor(is4k));
  args.push('-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv');
  const keyint = gop || Math.max(1, Math.round(fps * 2));
  args.push('-g', String(keyint), '-keyint_min', String(Math.max(1, Math.round(fps))));
  args.push('-r', String(fps));
  if (audioPath) {
    args.push('-c:a', 'aac', '-b:a', String(audioBitrate), '-ar', String(audioSampleRate), '-ac', '2');
  } else {
    args.push('-an');
  }
  args.push('-t', String(duration));
  args.push('-movflags', '+faststart', '-metadata', 'title=' + title);
  if (outputFormat === 'mp4') args.push('-f', 'mp4');
  args.push(output);
  return args;
}

// 编码 PNG 序列（可带 WAV 音轨）为 H.264/AAC MP4；进度由 ffmpeg -progress 的 key=value 流解析。
export async function encodeFilm({
  ffmpeg, framesDir, fps, startNumber, frameCount, output,
  audioPath = null, audioStart = 0, audioSampleRate = 48000,
  crf = 16, preset = 'medium', audioBitrate = '256k', gop = null,
  onProgress = null, timeoutMs = 0, is4k = false
}) {
  if (!Number.isInteger(frameCount) || frameCount <= 0) throw new Error('frameCount 必须为正整数');
  const pattern = path.join(framesDir, 'frame-%06d.png').split(path.sep).join('/');
  const args = buildEncodeArgs({
    pattern, fps, startNumber, frameCount, audioPath, audioStart, crf, preset, audioBitrate, audioSampleRate, gop, output, is4k
  });
  let pending = '';
  let lastFrame = -1;
  const startedAt = Date.now();
  const result = await runTool(ffmpeg, args, {
    timeoutMs,
    onStdout: (chunk) => {
      pending += chunk;
      let newline = pending.indexOf('\n');
      while (newline >= 0) {
        const line = pending.slice(0, newline).trim();
        pending = pending.slice(newline + 1);
        const match = /^([a-z_]+)=(.+)$/.exec(line);
        if (match) {
          const key = match[1];
          const value = match[2];
          if (key === 'out_time_us' || key === 'out_time_ms') {
            const time = Number(value) / 1e6;
            if (Number.isFinite(time) && onProgress) onProgress({ time, elapsedMs: Date.now() - startedAt, done: false });
          }
          if (key === 'frame') lastFrame = Number(value);
          if (key === 'progress' && value === 'end' && onProgress) {
            onProgress({ time: frameCount / fps, elapsedMs: Date.now() - startedAt, done: true });
          }
        }
        newline = pending.indexOf('\n');
      }
    }
  });
  if (result.code !== 0) {
    const tail = result.stderr.trim().split(/\r?\n/).slice(-12).join('\n');
    throw new Error('ffmpeg 编码失败（退出码 ' + result.code + (result.timedOut ? '，超时' : '') + '）：\n' + tail);
  }
  return { args, lastFrame, elapsedMs: Date.now() - startedAt };
}

export async function probeMedia(ffprobe, filePath) {
  const result = await runTool(ffprobe, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', filePath], { timeoutMs: 60000 });
  if (result.code !== 0) {
    throw new Error('ffprobe 失败：' + result.stderr.trim().split(/\r?\n/).slice(-6).join('\n'));
  }
  const data = JSON.parse(result.stdout);
  const video = (data.streams || []).find((stream) => stream.codec_type === 'video') || null;
  const audio = (data.streams || []).find((stream) => stream.codec_type === 'audio') || null;
  return {
    format: data.format || null,
    video: video ? {
      codec: video.codec_name, profile: video.profile || null, level: positiveIntOrNull(video.level), width: video.width, height: video.height,
      pixFmt: video.pix_fmt, rFrameRate: video.r_frame_rate, avgFrameRate: video.avg_frame_rate,
      colorRange: video.color_range || null, colorSpace: video.color_space || null,
      colorTransfer: video.color_transfer || null, colorPrimaries: video.color_primaries || null,
      nbFrames: positiveIntOrNull(video.nb_frames), duration: Number(video.duration) || null, bitRate: Number(video.bit_rate) || null
    } : null,
    audio: audio ? {
      codec: audio.codec_name, profile: audio.profile || null, sampleRate: Number(audio.sample_rate) || null,
      channels: audio.channels, channelLayout: audio.channel_layout || null, bitRate: Number(audio.bit_rate) || null,
      duration: Number(audio.duration) || null
    } : null
  };
}

// 校验 ffprobe 结果：1080p 期望 1920×1080 / High@L4.2；4K 期望 3840×2160 / High@L5.2（fps > 30）或 High@L5.1（fps ≤ 30）。
// 同时检查色度格式与 BT.709 / limited TV 色彩标记（ffprobe 读取得到时），以及可选的 AAC 双声道音轨。
export function validateProbe(probe, { fps, expectedAudio, is4k = false }) {
  const problems = [];
  const expectedSize = outputResolution(is4k);
  const expectedLevel = h264LevelNumber({ is4k, fps });
  if (!probe.video) problems.push('缺少视频流');
  else {
    const video = probe.video;
    if (video.codec !== 'h264') problems.push('视频编码不是 h264：' + video.codec);
    if (video.profile !== 'High') problems.push('视频 profile 不是 High：' + (video.profile ?? '未知'));
    if (video.width !== expectedSize.width || video.height !== expectedSize.height) problems.push('分辨率不是 ' + expectedSize.width + '×' + expectedSize.height + '：' + video.width + '×' + video.height);
    if (video.pixFmt !== 'yuv420p') problems.push('像素格式不是 yuv420p：' + video.pixFmt);
    const [num, den] = String(video.rFrameRate || '0/1').split('/').map(Number);
    const rate = den ? num / den : 0;
    if (Math.abs(rate - fps) > 0.01) problems.push('帧率不是 ' + fps + '：' + video.rFrameRate);
    if (video.level !== expectedLevel) problems.push('H.264 level 不是 High@L' + h264LevelLabel(expectedLevel) + '（' + expectedLevel + '）：' + (video.level ?? '未知'));
    if (video.colorRange && video.colorRange !== 'tv') problems.push('色彩范围不是 limited TV（tv）：' + video.colorRange);
    if (video.colorSpace && video.colorSpace !== 'bt709') problems.push('色彩矩阵不是 bt709：' + video.colorSpace);
  }
  if (expectedAudio) {
    if (!probe.audio) problems.push('缺少音频流');
    else {
      if (probe.audio.codec !== 'aac') problems.push('音频编码不是 aac：' + probe.audio.codec);
      if (probe.audio.channels !== 2) problems.push('音频不是双声道：' + probe.audio.channels);
    }
  }
  return problems;
}
