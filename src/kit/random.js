/**
 * 确定性伪随机源。纹理、抖动与采样只依赖显式种子，同一种子产生同一序列。
 */

const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;
const FALLBACK_SEED = 0x9e3779b9;

/** 把数字或字符串种子归一为 32 位无符号整数。 */
export function hashSeed(seed) {
  if (typeof seed === 'number') {
    if (!Number.isFinite(seed)) return FALLBACK_SEED;
    let h = (Math.floor(seed) | 0) ^ FALLBACK_SEED;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h = (h ^ (h >>> 16)) >>> 0;
    return h === 0 ? FALLBACK_SEED : h;
  }
  const text = String(seed ?? '');
  let h = FNV_OFFSET;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, FNV_PRIME);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h = (h ^ (h >>> 16)) >>> 0;
  return h === 0 ? FALLBACK_SEED : h;
}

/**
 * 返回确定性 PRNG 函数，取值区间为 [0, 1)。
 * 采用 32 位 Weyl 序列加 Murmur 混合，状态完全封装在闭包内。
 */
export function seededRandom(seed = 1) {
  let state = hashSeed(seed);
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 从 PRNG 中取 [min, max) 区间的值。 */
export function randomRange(random, min, max) {
  return min + (max - min) * random();
}

/** 从 PRNG 中取 [min, max] 区间的整数。 */
export function randomInt(random, min, max) {
  return Math.floor(randomRange(random, min, max + 1));
}

/** 从 PRNG 中取数组元素；空数组返回 undefined。 */
export function randomPick(random, items) {
  if (!items || items.length === 0) return undefined;
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

/** 二维整数格点哈希，返回 [0, 1) 的值，用于世界坐标稳定的纹理采样。 */
export function hash2(x, y, seed = 0) {
  let h = (Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** 一维平滑值噪声，返回 [0, 1) 的值。 */
export function noise1(x, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const a = hash2(i, 0, seed);
  const b = hash2(i + 1, 0, seed);
  return a + (b - a) * u;
}
