// 帧序号规划、PNG 帧文件校验与渲染清单读写；render-video 与 export-film 共用。
import { open, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DURATION } from '../../src/beat/timeline.js';
import { ensureDir } from './fsutil.mjs';

export { DURATION };
export const FRAME_WIDTH = 1920;
export const FRAME_HEIGHT = 1080;

export function frameFileName(index) {
  return 'frame-' + String(index).padStart(6, '0') + '.png';
}

export function framePath(dir, index) {
  return path.join(dir, frameFileName(index));
}

// 把 [from, to) 秒换算成全局帧序号 [iStart, iEnd)：t = index / fps，末帧严格小于 to。
export function computeFrameRange({ fps, from = 0, to = DURATION, duration = DURATION }) {
  if (!Number.isInteger(fps) || fps < 1 || fps > 120) throw new Error('fps 必须是 1–120 的整数，收到：' + fps);
  const fromValue = Number(from);
  const toValue = Number(to);
  if (!Number.isFinite(fromValue) || fromValue < 0) throw new Error('--from 必须是非负有限秒数');
  if (!Number.isFinite(toValue) || toValue <= 0) throw new Error('--to 必须是正的有限秒数');
  const clampedFrom = Math.min(fromValue, duration);
  const clampedTo = Math.min(toValue, duration);
  let iStart = Math.ceil(clampedFrom * fps - 1e-9);
  let iEnd = Math.ceil(clampedTo * fps - 1e-9);
  const maxIndex = Math.round(duration * fps);
  iStart = Math.max(0, Math.min(maxIndex, iStart));
  iEnd = Math.max(0, Math.min(maxIndex, iEnd));
  if (iEnd <= iStart) {
    throw new Error('所选时间范围内没有整帧：' + clampedFrom + 's → ' + clampedTo + 's；可选范围 0–' + duration + 's');
  }
  return {
    fps, from: fromValue, to: toValue, clampedFrom, clampedTo,
    iStart, iEnd, frameCount: iEnd - iStart,
    startTime: iStart / fps, endTime: iEnd / fps,
    durationSeconds: (iEnd - iStart) / fps,
    clamped: clampedFrom !== fromValue || clampedTo !== toValue
  };
}

// 只读 PNG 前 24 字节，校验签名与尺寸，避免为扫描整帧读取图片内容。
export async function frameFileInfo(filePath) {
  let handle = null;
  try {
    const info = await stat(filePath);
    if (!info.isFile() || info.size < 24) return { valid: false, reason: 'empty', bytes: info.size };
    const header = Buffer.alloc(24);
    handle = await open(filePath, 'r');
    const { bytesRead } = await handle.read(header, 0, 24, 0);
    if (bytesRead < 24) return { valid: false, reason: 'short', bytes: info.size };
    if (header.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return { valid: false, reason: 'signature', bytes: info.size };
    const width = header.readUInt32BE(16);
    const height = header.readUInt32BE(20);
    if (width !== FRAME_WIDTH || height !== FRAME_HEIGHT) return { valid: false, reason: width + 'x' + height, bytes: info.size };
    return { valid: true, width, height, bytes: info.size };
  } catch (error) {
    return { valid: false, reason: error.code === 'ENOENT' ? 'missing' : String(error.message || error), bytes: 0 };
  } finally {
    if (handle) await handle.close().catch(() => {});
  }
}

export async function scanFrames(dir, iStart, iEnd) {
  const present = [];
  const missing = [];
  const invalid = [];
  for (let index = iStart; index < iEnd; index += 1) {
    const info = await frameFileInfo(framePath(dir, index));
    if (info.valid) present.push(index);
    else if (info.reason === 'missing') missing.push(index);
    else invalid.push({ index, reason: info.reason });
  }
  return { present, missing, invalid };
}

export function manifestPath(dir) {
  return path.join(dir, 'manifest.json');
}

export async function readManifest(dir) {
  try {
    return JSON.parse(await readFile(manifestPath(dir), 'utf8'));
  } catch {
    return null;
  }
}

export async function writeManifest(dir, data) {
  await ensureDir(dir);
  await writeFile(manifestPath(dir), JSON.stringify(data, null, 2) + '\n', 'utf8');
}

// 原子写入：先写同目录临时文件再改名，避免中断留下半张 PNG 被误当有效帧。
let atomicCounter = 0;
export async function writeFileAtomic(filePath, data) {
  atomicCounter += 1;
  const temp = filePath + '.tmp-' + process.pid + '-' + atomicCounter;
  await writeFile(temp, data);
  await rename(temp, filePath);
}
