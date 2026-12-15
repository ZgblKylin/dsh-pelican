/**
 * 确定性颗粒、纸纹与纸张渐变。颗粒瓦片由种子逐像素生成，首次在浏览器中调用时创建并缓存，
 * 缓存只依赖种子与选项，不依赖时间；Node 环境导入模块不会访问 DOM。
 */

import { hash2, hashSeed, seededRandom } from './random.js';
import { parseHexColor } from './color.js';
import { LOGICAL_FILL_RECT } from './space.js';

const TILE_CACHE_LIMIT = 24;
const tileCache = new Map();

function toRgbTriplet(value, fallback) {
  if (Array.isArray(value) && value.length >= 3) return [value[0], value[1], value[2]];
  const parsed = typeof value === 'string' ? parseHexColor(value) : null;
  if (parsed) return [parsed.r, parsed.g, parsed.b];
  return fallback;
}

function clampThreshold(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(0.49, value)) : 0.24;
}

/**
 * 生成 RGBA 颗粒像素数据：透明底上分布深色与浅色细点，可直接 putImageData 或作为图案源。
 * options：dark（深色点 RGB 数组或十六进制）、light（浅色点）、threshold（深/浅点各占的比例，默认 0.24）、
 * strength（颗粒透明度的倍率，默认 1）。返回 { width, height, data: Uint8ClampedArray }。
 */
export function createGrainData(seed = 1, size = 160, options = {}) {
  const dimension = Math.max(2, Math.min(1024, Math.floor(Number.isFinite(size) ? size : 160)));
  const dark = toRgbTriplet(options.dark, [26, 22, 18]);
  const light = toRgbTriplet(options.light, [255, 250, 238]);
  const threshold = clampThreshold(options.threshold);
  const strength = Math.max(0, Math.min(2, typeof options.strength === 'number' ? options.strength : 1));
  const data = new Uint8ClampedArray(dimension * dimension * 4);
  const numericSeed = hashSeed(seed);
  for (let y = 0; y < dimension; y += 1) {
    for (let x = 0; x < dimension; x += 1) {
      const v = hash2(x, y, numericSeed);
      const offset = (y * dimension + x) * 4;
      if (v < threshold) {
        const alpha = ((threshold - v) / threshold) * 255 * strength;
        data[offset] = dark[0];
        data[offset + 1] = dark[1];
        data[offset + 2] = dark[2];
        data[offset + 3] = alpha;
      } else if (v > 1 - threshold) {
        const alpha = ((v - (1 - threshold)) / threshold) * 255 * strength;
        data[offset] = light[0];
        data[offset + 1] = light[1];
        data[offset + 2] = light[2];
        data[offset + 3] = alpha;
      }
    }
  }
  return { width: dimension, height: dimension, data };
}

function createTileCanvas(size) {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    return canvas;
  }
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      return new OffscreenCanvas(size, size);
    } catch {
      return null;
    }
  }
  return null;
}

function grainDataKey(seed, size, options) {
  return JSON.stringify([seed, size, options.dark ?? null, options.light ?? null, options.threshold ?? null, options.strength ?? null]);
}

/**
 * 创建可重复平铺的颗粒瓦片（HTMLCanvasElement 或 OffscreenCanvas），供 ctx.createPattern 使用。
 * 浏览器外没有 Canvas 工厂时返回 null。options 同 createGrainData；同一组参数返回同一缓存对象。
 */
export function makeGrainTile(seed = 1, size = 160, options = {}) {
  const dimension = Math.max(2, Math.min(1024, Math.floor(Number.isFinite(size) ? size : 160)));
  const key = grainDataKey(seed, dimension, options);
  if (tileCache.has(key)) return tileCache.get(key);
  const canvas = createTileCanvas(dimension);
  if (!canvas) return null;
  const context = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!context) return null;
  const grain = createGrainData(seed, dimension, options);
  const image = context.createImageData(dimension, dimension);
  image.data.set(grain.data);
  context.putImageData(image, 0, 0);
  if (tileCache.size >= TILE_CACHE_LIMIT) {
    const oldest = tileCache.keys().next().value;
    tileCache.delete(oldest);
  }
  tileCache.set(key, canvas);
  return canvas;
}

function isRectLike(value) {
  if (!value || typeof value !== 'object') return false;
  return ['x', 'y', 'width', 'height', 'w', 'h', 'left', 'top', 'right', 'bottom'].some((key) => typeof value[key] === 'number');
}

function rectFromBounds(bounds) {
  if (!bounds) return LOGICAL_FILL_RECT;
  if (Array.isArray(bounds)) return { x: bounds[0], y: bounds[1], width: bounds[2], height: bounds[3] };
  if (typeof bounds.left === 'number' && typeof bounds.top === 'number' && typeof bounds.right === 'number' && typeof bounds.bottom === 'number') {
    return { x: bounds.left, y: bounds.top, width: bounds.right - bounds.left, height: bounds.bottom - bounds.top };
  }
  const x = bounds.x ?? bounds.left ?? 0;
  const y = bounds.y ?? bounds.top ?? 0;
  const width = bounds.width ?? bounds.w ?? 0;
  const height = bounds.height ?? bounds.h ?? 0;
  return { x, y, width, height };
}

/**
 * 在指定逻辑区域叠加确定性颗粒纹理。drawGrain(ctx)、drawGrain(ctx, bounds, options)、
 * drawGrain(ctx, options) 均可；bounds 缺省为 LOGICAL_FILL_RECT。
 * options：seed、size（瓦片边长，默认 160）、alpha（默认 0.16）、composite（默认 'source-over'）、
 * scale（图案放大倍率）、tile（复用已有瓦片）、dark/light/threshold/strength（同 createGrainData）。
 * 浏览器优先使用平铺图案；没有 Canvas 工厂或 createPattern 时退回同种子的散点。
 */
export function drawGrain(ctx, boundsOrOptions = null, maybeOptions = undefined) {
  let bounds = boundsOrOptions;
  let options = maybeOptions ?? {};
  if (bounds !== null && bounds !== undefined && !Array.isArray(bounds) && !isRectLike(bounds)) {
    options = bounds;
    bounds = null;
  }
  const area = rectFromBounds(bounds);
  if (!(area.width > 0) || !(area.height > 0)) return false;
  const { seed = 1, size = 160, alpha = 0.16, composite = 'source-over', scale = 1, tile = null } = options;
  const baseAlpha = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;
  const grainOptions = {};
  for (const key of ['dark', 'light', 'threshold', 'strength']) {
    if (options[key] !== undefined) grainOptions[key] = options[key];
  }
  let pattern = null;
  try {
    const source = tile || makeGrainTile(seed, size, grainOptions);
    if (source && typeof ctx.createPattern === 'function') {
      pattern = ctx.createPattern(source, 'repeat');
      if (pattern && scale !== 1 && typeof pattern.setTransform === 'function' && typeof DOMMatrix !== 'undefined') {
        pattern.setTransform(new DOMMatrix().scale(scale));
      }
    }
  } catch {
    pattern = null;
  }
  ctx.save();
  try {
    ctx.globalAlpha = baseAlpha * alpha;
    ctx.globalCompositeOperation = composite;
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(area.x, area.y, area.width, area.height);
      return true;
    }
    const random = seededRandom(seed);
    const count = Math.max(24, Math.min(6000, Math.round((area.width * area.height) / 420)));
    const dot = Math.max(0.8, 1.6 * Math.max(0.4, Math.min(3, scale)));
    for (let pass = 0; pass < 2; pass += 1) {
      ctx.fillStyle = pass === 0 ? 'rgb(26,22,18)' : 'rgb(255,250,238)';
      for (let i = 0; i < count; i += 1) {
        const x = area.x + random() * area.width;
        const y = area.y + random() * area.height;
        const strength = 0.3 + random() * 0.7;
        ctx.globalAlpha = baseAlpha * alpha * strength;
        ctx.fillRect(x, y, dot, dot);
      }
    }
  } finally {
    ctx.restore();
  }
  return true;
}

/**
 * 生成纸张底色的线性渐变：以 light→base→dark 三段模拟受光与边缘泛黄。
 * options：x、y、width、height（默认覆盖 LOGICAL_FILL_RECT）、light、base、dark、
 * angle（度，默认 90 表示自上而下）、stops（自定义 [[offset, color], ...]）。
 */
export function makePaperGradient(ctx, options = {}) {
  const {
    x = LOGICAL_FILL_RECT.x,
    y = LOGICAL_FILL_RECT.y,
    width = LOGICAL_FILL_RECT.width,
    height = LOGICAL_FILL_RECT.height,
    light = '#fbf5e6',
    base = '#f0e2c4',
    dark = '#d9c39c',
    angle = 90,
    stops = null,
  } = options;
  const radians = (angle * Math.PI) / 180;
  let dx = Math.cos(radians);
  let dy = Math.sin(radians);
  if (Math.abs(dx) < 1e-12) dx = 0;
  if (Math.abs(dy) < 1e-12) dy = 0;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const half = (Math.abs(dx) * width + Math.abs(dy) * height) / 2;
  const gradient = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half);
  const colorStops = Array.isArray(stops) && stops.length > 0 ? stops : [[0, light], [0.52, base], [1, dark]];
  for (const stop of colorStops) gradient.addColorStop(stop[0], stop[1]);
  return gradient;
}
