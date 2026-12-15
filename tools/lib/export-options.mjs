// 导出选项的共享纯函数：4K 开关解析、输出与报告路径推导、H.264 level 选择和编码滤镜。
import path from 'node:path';
import { PROJECT_ROOT } from './fsutil.mjs';

export const OUTPUT_1080P = Object.freeze({ width: 1920, height: 1080 });
export const OUTPUT_4K = Object.freeze({ width: 3840, height: 2160 });

// 1080p 使用原尺寸 BT.709 滤镜；4K 仅在编码阶段用 lanczos 上采样到 3840×2160，并保留 BT.709 矩阵与 limited TV 范围。
export const VIDEO_FILTER_1080P = 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p';
export const VIDEO_FILTER_4K = 'scale=3840:2160:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p';

const TRUE_VALUES = new Set(['1', 'true', 'yes', 'on']);
const FALSE_VALUES = new Set(['0', 'false', 'no', 'off']);

// 解析 `-4k` / `-4K` / `--4k` / `--4K` 以及带 `=值` 的写法；不是 4K 开关时返回 undefined。
export function parse4kToken(token) {
  const match = /^(?:--?4k)(?:=(.*))?$/i.exec(String(token));
  if (!match) return undefined;
  if (match[1] === undefined) return true;
  const value = match[1].trim().toLowerCase();
  if (TRUE_VALUES.has(value)) return true;
  if (FALSE_VALUES.has(value)) return false;
  throw new Error('4K 开关取值无效：' + token + '（可用 true/false/1/0）');
}

export function outputResolution(is4k) {
  return is4k ? OUTPUT_4K : OUTPUT_1080P;
}

export function videoFilterFor(is4k) {
  return is4k ? VIDEO_FILTER_4K : VIDEO_FILTER_1080P;
}

// H.264 level 数值（ffprobe 的 stream.level）：1080p 用 4.2；4K 在 fps > 30 时用 5.2，fps ≤ 30 时用 5.1。
export function h264LevelNumber({ is4k = false, fps = 60 } = {}) {
  if (!is4k) return 42;
  return Number(fps) > 30 ? 52 : 51;
}

export function h264LevelLabel(level) {
  const value = Number(level);
  if (!Number.isFinite(value)) return String(level);
  return Math.floor(value / 10) + '.' + (value % 10);
}

// 默认输出：1080p 为 out/pelican-test-1080p.mp4；加 4K 为 out/pelican-test-4k.mp4；显式 --out 优先。
export function resolveVideoOutputPath({ is4k = false, out = null, root = PROJECT_ROOT } = {}) {
  if (out) return path.resolve(out);
  return path.join(root, 'out', is4k ? 'pelican-test-4k.mp4' : 'pelican-test-1080p.mp4');
}

// 导出报告：默认与成片同目录；1080p 为 export-report.json，4K 为 export-report-4k.json；显式 --report 优先。
export function resolveExportReportPath({ is4k = false, report = null, videoOut = null, root = PROJECT_ROOT } = {}) {
  if (report) return path.resolve(report);
  const baseDir = videoOut ? path.dirname(videoOut) : path.join(root, 'out');
  return path.join(baseDir, is4k ? 'export-report-4k.json' : 'export-report.json');
}

// 编码阶段的复核清单文件名：1080p 与 4K 互相独立，不覆盖对方的 encode-report。
export function encodeReportFileName(is4k = false) {
  return is4k ? 'encode-report-4k.json' : 'encode-report.json';
}
