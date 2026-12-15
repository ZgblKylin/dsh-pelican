#!/usr/bin/env node
/**
 * 一键离线成片管线：离线音频 WAV（若缺失）→ 逐帧渲染（若缺失）→ ffmpeg 合成 1080p MP4。
 * 用法：node tools/make-film.mjs [--fps 30] [--workers 4] [--force-audio] [--force-frames] [--crf 16] [-4k]
 * 产物：out/pelican-test-1080p.mp4（H.264 + AAC，带完整配乐与车铃）。
 * 加 -4k：先由 ffmpeg 用 lanczos 把每帧上采样到 3840×2160，再合成 out/pelican-test-4k.mp4。
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT_DIR } from './cdp.mjs';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-4k' || a === '-4K' || a === '--4k') { out['4k'] = true; }
    else if (a.startsWith('--')) {
      const k = a.slice(2);
      if (k.includes('=')) { const [kk, ...rest] = k.split('='); out[kk] = rest.join('='); }
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) out[k] = argv[++i];
      else out[k] = true;
    }
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
const fps = Number(args.fps || 30);
const workers = Number(args.workers || 4);
const crf = String(args.crf || 16);
const is4k = args['4k'] === true || args['4k'] === '1' || args['4k'] === 'true';
const wav = path.join(ROOT_DIR, 'audio', 'build', 'pelican_audio.wav');
const framesDir = path.join(ROOT_DIR, 'frames');
const outDir = path.join(ROOT_DIR, 'out');
const outFile = path.join(outDir, is4k ? 'pelican-test-4k.mp4' : 'pelican-test-1080p.mp4');
fs.mkdirSync(outDir, { recursive: true });

function run(cmd, cmdArgs, opts = {}) {
  console.log('$ ' + cmd + ' ' + cmdArgs.join(' '));
  const r = spawnSync(cmd, cmdArgs, { cwd: ROOT_DIR, stdio: 'inherit', ...opts });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(cmd + ' 退出码 ' + r.status);
}

// 1) 音频
const totalFrames = Math.round(143 * fps);
const lastJpg = path.join(framesDir, 'frame_' + String(totalFrames - 1).padStart(5, '0') + '.jpg');
const lastPng = path.join(framesDir, 'frame_' + String(totalFrames - 1).padStart(5, '0') + '.png');
let frameExt = fs.existsSync(lastJpg) ? 'jpg' : (fs.existsSync(lastPng) ? 'png' : null);
if (args['force-audio'] || !fs.existsSync(wav)) {
  console.log('== 渲染离线音频 ==');
  run(process.execPath, [path.join(ROOT_DIR, 'tools', 'render-audio.mjs')]);
} else {
  console.log('复用已有音频: ' + wav);
}

// 2) 帧
if (args['force-frames'] || !frameExt) {
  console.log('== 逐帧渲染 ==');
  const rargs = [path.join(ROOT_DIR, 'tools', 'render.mjs'), '--fps', String(fps), '--workers', String(workers), '--format', 'jpg', '--quality', '0.95'];
  run(process.execPath, rargs);
  frameExt = 'jpg';
} else {
  console.log('复用已有逐帧画面: ' + framesDir + '（frame_%05d.' + frameExt + '）');
}

// 3) 合成
const ff = process.env.FFMPEG_PATH || 'ffmpeg';
console.log('== ffmpeg 合成 MP4 ==');
if (is4k) console.log('4K 上采样: scale=3840:2160:flags=lanczos → pelican-test-4k.mp4 (H.264 High Level 5.1)');
run(ff, [
  '-y', '-hide_banner', '-loglevel', 'warning',
  '-framerate', String(fps), '-start_number', '0', '-i', path.join(framesDir, 'frame_%05d.' + (frameExt || 'jpg')),
  '-i', wav,
  '-map', '0:v:0', '-map', '1:a:0',
  ...(is4k ? ['-vf', 'scale=3840:2160:flags=lanczos'] : []),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', is4k ? '5.1' : '4.1',
  '-r', String(fps), '-g', String(fps * 2),
  '-c:a', 'aac', '-b:a', '256k', '-ar', '48000',
  '-movflags', '+faststart', '-shortest',
  '-metadata', 'title=鹈鹕测试 — 人类自古以来就痴迷于画鹈鹕骑自行车',
  outFile,
]);
console.log('成片已生成: ' + outFile);
