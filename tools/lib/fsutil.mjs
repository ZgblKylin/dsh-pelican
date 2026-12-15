// 导出与质检工具共用的文件系统、源码指纹与格式化辅助。
import { createHash } from 'node:crypto';
import { mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { PROJECT_ROOT } from '../serve.mjs';

export { PROJECT_ROOT };

export async function ensureDir(dir) {
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function pathExists(target) {
  try { await stat(target); return true; } catch { return false; }
}

// 递归列出目录下的普通文件，返回绝对路径并按名称排序；目录不存在时返回空数组。
export async function walkFiles(dir, filter = null) {
  const result = [];
  const visit = async (current) => {
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await visit(full);
      else if (entry.isFile() && (!filter || filter(full, entry.name))) result.push(full);
    }
  };
  await visit(dir);
  return result;
}

// 画面源指纹：src/、audio/ 与根 index.html 的路径、大小与修改时间。导出阶段据此判断帧缓存是否过期。
export async function computeSourceStamp(root = PROJECT_ROOT) {
  const hash = createHash('sha1');
  const targets = ['src', 'audio', 'index.html', 'rig-preview.html'];
  for (const target of targets) {
    const full = path.join(root, target);
    let info;
    try { info = await stat(full); } catch { continue; }
    if (info.isFile()) {
      hash.update(target + '|' + info.size + '|' + Math.round(info.mtimeMs));
      hash.update('\n');
      continue;
    }
    const files = await walkFiles(full);
    for (const file of files) {
      const relative = path.relative(root, file).split(path.sep).join('/');
      const fileInfo = await stat(file);
      hash.update(relative + '|' + fileInfo.size + '|' + Math.round(fileInfo.mtimeMs));
      hash.update('\n');
    }
  }
  return hash.digest('hex');
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KiB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MiB';
  return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GiB';
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '—';
  const total = Math.round(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return hours + 'h ' + String(minutes).padStart(2, '0') + 'm ' + String(seconds).padStart(2, '0') + 's';
  if (minutes > 0) return minutes + 'm ' + String(seconds).padStart(2, '0') + 's';
  return seconds + 's';
}

export function formatClock(seconds) {
  const value = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const totalMs = Math.round(value * 1000);
  const minutes = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return String(minutes).padStart(2, '0') + ':' + String(secs).padStart(2, '0') + '.' + String(ms).padStart(3, '0');
}

export function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

// 目录或文件内最新的修改时间（毫秒）；路径不存在时返回 0。用于判断音轨缓存是否落后于音频源码。
export async function newestMtimeMs(target) {
  let info;
  try { info = await stat(target); } catch { return 0; }
  if (info.isFile()) return info.mtimeMs;
  let newest = 0;
  for (const file of await walkFiles(target)) {
    try {
      const fileInfo = await stat(file);
      if (fileInfo.mtimeMs > newest) newest = fileInfo.mtimeMs;
    } catch { /* 文件可能正被替换，忽略 */ }
  }
  return newest;
}
