/**
 * 确定性随机与噪声。全片禁用非确定性随机数；所有纹理、笔触、噪点由此生成。
 */

export const TAU = Math.PI * 2;
export const PI = Math.PI;

export function hashString(str) {
  let h = 2166136261 >>> 0;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** seededRandom(seed) → () => [0,1)。seed 可以是数字或字符串。 */
export function seededRandom(seed = 1) {
  let s = seed;
  if (typeof s === 'string') s = hashString(s);
  else s = (Number(s) | 0) ^ 0x9E3779B9;
  return mulberry32(s);
}

/** 整数坐标哈希 → [0,1)。 */
export function hashInt(x, y = 0, z = 0) {
  let h = (x | 0) * 374761393 + (y | 0) * 668265263 + (z | 0) * 2147483647;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

export function hash01(a, b = 0, c = 0, seed = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519) ^ Math.imul(seed | 0, 3266489917);
  h = (h ^ (h >>> 15)) >>> 0;
  h = Math.imul(h, 2246822519) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 3266489917) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

export function randRange(rng, min, max) { return min + (max - min) * rng(); }
export function randInt(rng, min, max) { return Math.floor(min + (max - min + 1) * rng()); }
export function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }

export function clamp(v, a = 0, b = 1) { return v < a ? a : v > b ? b : v; }
export function lerp(a, b, u) { return a + (b - a) * u; }
export function invLerp(a, b, v) { return a === b ? 0 : clamp((v - a) / (b - a)); }
export function remap(v, a, b, c, d) { return c + (d - c) * clamp((v - a) / (b - a)); }
export function smoothstep(a, b, v) { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); }
export function smootherstep(a, b, v) { const u = clamp((v - a) / (b - a)); return u * u * u * (u * (u * 6 - 15) + 10); }
export function easeInOutQuad(u) { u = clamp(u); return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; }
export function easeInOutCubic(u) { u = clamp(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }
export function easeOutCubic(u) { u = clamp(u); return 1 - Math.pow(1 - u, 3); }
export function easeInCubic(u) { u = clamp(u); return u * u * u; }
export function easeOutQuint(u) { u = clamp(u); return 1 - Math.pow(1 - u, 5); }
export function easeOutBack(u, c = 1.70158) { u = clamp(u); const u1 = u - 1; return 1 + (c + 1) * u1 * u1 * u1 + c * u1 * u1; }
export function easeInOutSine(u) { u = clamp(u); return -(Math.cos(Math.PI * u) - 1) / 2; }
/** 在 center 附近 width 宽度内的钟形脉冲，返回值 0…1。 */
export function pulse(v, center, width = 0.25) { const d = (v - center) / width; return Math.exp(-d * d); }
/** 0→1→0 的窗口包络。 */
export function window01(t, a, b, fade = 0.2) { return smoothstep(a, a + fade, t) * (1 - smoothstep(b - fade, b, t)); }

function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }

/** 一维确定性值噪声，输出 [0,1]。 */
export function noise1D(x, seed = 0) {
  const i = Math.floor(x), f = x - i;
  const a = hash01(i, seed), b = hash01(i + 1, seed);
  return lerp(a, b, fade(f));
}

/** 二维确定性值噪声，输出 [0,1]。 */
export function noise2D(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const v00 = hash01(ix, iy, 0, seed), v10 = hash01(ix + 1, iy, 0, seed);
  const v01 = hash01(ix, iy + 1, 0, seed), v11 = hash01(ix + 1, iy + 1, 0, seed);
  const ux = fade(fx), uy = fade(fy);
  return lerp(lerp(v00, v10, ux), lerp(v01, v11, ux), uy);
}

export function fbm1D(x, seed = 0, octaves = 4, lacunarity = 2, gain = 0.5) {
  let amp = 0.5, sum = 0, norm = 0, f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise1D(x * f, seed + o * 101);
    norm += amp; amp *= gain; f *= lacunarity;
  }
  return sum / norm;
}

export function fbm2D(x, y, seed = 0, octaves = 4, lacunarity = 2, gain = 0.5) {
  let amp = 0.5, sum = 0, norm = 0, f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise2D(x * f, y * f, seed + o * 131);
    norm += amp; amp *= gain; f *= lacunarity;
  }
  return sum / norm;
}

/** 生成一条确定性的抖动点列表，用于笔触颗粒。 */
export function jitterPoints(points, amount, seed = 0) {
  const rng = seededRandom(seed);
  return points.map(([x, y]) => [x + (rng() - 0.5) * 2 * amount, y + (rng() - 0.5) * 2 * amount]);
}