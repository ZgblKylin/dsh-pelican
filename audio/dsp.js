/**
 * 确定性 Web Audio 合成底层工具。
 * 所有随机数来自本文件的 seeded PRNG / 哈希，不使用 Math.random、Date.now。
 * 实时 AudioContext 与离线 OfflineAudioContext 共用这些函数。
 */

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

export function hash01(a, b = 0, c = 0, seed = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519) ^ Math.imul(seed | 0, 3266489917);
  h = (h ^ (h >>> 15)) >>> 0;
  h = Math.imul(h, 2246822519) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 3266489917) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
export const centsToRatio = (c) => Math.pow(2, c / 1200);

const _caches = new WeakMap();
export function ctxCache(ctx) {
  let c = _caches.get(ctx);
  if (!c) { c = { buffers: new Map(), waves: new Map(), ks: new Map() }; _caches.set(ctx, c); }
  return c;
}

/** 白噪声缓冲（单声道，默认 4s），缓存于上下文。offset 由仪器函数确定性选择。 */
export function getWhiteBuffer(ctx, seconds = 4, seed = 1) {
  const key = 'white:' + seconds + ':' + seed;
  const c = ctxCache(ctx);
  if (c.buffers.has(key)) return c.buffers.get(key);
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.round(seconds * sr));
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const rnd = mulberry32((seed * 2654435761 + 12345) >>> 0);
  for (let i = 0; i < len; i++) d[i] = rnd() * 2 - 1;
  c.buffers.set(key, buf);
  return buf;
}

/** 采样保持的低采样率噪声，用于 8-bit 噪声通道。 */
export function getLofiNoiseBuffer(ctx, seconds = 2, seed = 7, hold = 6) {
  const key = 'lofi:' + seconds + ':' + seed + ':' + hold;
  const c = ctxCache(ctx);
  if (c.buffers.has(key)) return c.buffers.get(key);
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.round(seconds * sr));
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const rnd = mulberry32((seed * 2246822519 + 99) >>> 0);
  let v = 0;
  for (let i = 0; i < len; i++) {
    if (i % hold === 0) v = rnd() < 0.5 ? -0.9 : 0.9;
    d[i] = v;
  }
  c.buffers.set(key, buf);
  return buf;
}

/** 周期脉冲波（可调占空比），用于 8-bit 两个方波通道与现代脉冲。 */
export function getPulseWave(ctx, duty = 0.25) {
  const key = 'pulse:' + duty;
  const c = ctxCache(ctx);
  if (c.waves.has(key)) return c.waves.get(key);
  const n = 96;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  for (let k = 1; k < n; k++) imag[k] = (2 / (k * Math.PI)) * Math.sin(Math.PI * k * duty);
  const w = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
  c.waves.set(key, w);
  return w;
}

/**
 * Karplus-Strong 拨弦：JS 逐样本合成 AudioBuffer（无外部素材），再由 BufferSource 播放。
 * 返回 {buffer, rate}；rate 补偿整数延迟线长度的音高误差。
 */
export function getKSRing(ctx, key, opts) {
  const c = ctxCache(ctx);
  if (c.ks.has(key)) return c.ks.get(key);
  const sr = ctx.sampleRate;
  const freq = opts.freq;
  const N = Math.max(2, Math.round(sr / freq));
  const rate = (freq * N) / sr;
  const t60 = opts.t60 ?? 1.0;
  const dur = Math.max(0.06, Math.min(4.0, opts.dur ?? 1.0));
  const bright = opts.bright ?? 0.5;
  const damp = opts.damp ?? 0.5;
  const seed = (opts.seed ?? 1) >>> 0;
  const total = Math.max(64, Math.ceil(sr * dur));
  const buf = ctx.createBuffer(1, total, sr);
  const data = buf.getChannelData(0);
  const rnd = mulberry32((seed * 2654435761 + N * 40503 + 17) >>> 0);
  const line = new Float32Array(N);
  const exA = 0.06 + 0.92 * bright;
  let lp = 0, sum = 0;
  for (let i = 0; i < N; i++) {
    const x = rnd() * 2 - 1;
    lp += exA * (x - lp);
    line[i] = lp; sum += lp;
  }
  const mean = sum / N;
  for (let i = 0; i < N; i++) line[i] -= mean;
  // 靠近琴桥的拨弦位置梳状激励
  const pick = Math.max(1, Math.round(N * 0.18));
  for (let i = 0; i < N; i++) line[i] -= 0.5 * line[(i + pick) % N];
  const decay = Math.pow(10, -3 / Math.max(0.05, t60 * sr));
  let idx = 0, max = 0;
  for (let n = 0; n < total; n++) {
    const cur = line[idx];
    data[n] = cur;
    const a = Math.abs(cur); if (a > max) max = a;
    const nxt = line[(idx + 1) % N];
    line[idx] = decay * (damp * cur + (1 - damp) * nxt);
    idx++; if (idx >= N) idx = 0;
  }
  if (max > 1e-9) { const g = 0.9 / max; for (let n = 0; n < total; n++) data[n] *= g; }
  // 尾部 12ms 淡出，杜绝截断爆音
  const fadeN = Math.min(total, Math.round(sr * 0.012));
  for (let i = 0; i < fadeN; i++) data[total - 1 - i] *= i / fadeN;
  const res = { buffer: buf, rate };
  c.ks.set(key, res);
  return res;
}

/** 线性 ADSR（峰值→缓降→保持→释放），所有事件始终非负。返回停止时间。 */
export function adsr(param, when, dur, o = {}) {
  const peak = o.peak ?? 1;
  let a = Math.max(0.0005, o.a ?? 0.005);
  let d = Math.max(0.0005, o.d ?? 0.08);
  const s = clamp(o.s ?? 0.7, 0, 1);
  const r = Math.max(0.002, o.r ?? 0.1);
  const relStart = when + Math.max(dur, 0.006);
  if (when + a >= relStart) a = Math.max(0.0003, (relStart - when) * 0.7);
  const end = relStart + r;
  param.setValueAtTime(0, when);
  param.linearRampToValueAtTime(peak, when + a);
  const decayEnd = when + a + d;
  if (relStart >= decayEnd) {
    param.linearRampToValueAtTime(peak * s, decayEnd);
    param.setValueAtTime(peak * s, relStart);
  } else {
    const u = clamp((relStart - (when + a)) / d, 0, 1);
    param.linearRampToValueAtTime(peak * (1 - (1 - s) * u), relStart);
  }
  param.linearRampToValueAtTime(0, end);
  return end;
}

/** 打击型指数衰减包络，返回停止时间。 */
export function perc(param, when, o = {}) {
  const a = Math.max(0.0003, o.a ?? 0.002);
  const d = Math.max(0.004, o.d ?? 0.2);
  const peak = o.peak ?? 1;
  const end = when + a + d;
  param.setValueAtTime(0, when);
  param.linearRampToValueAtTime(peak, when + a);
  param.exponentialRampToValueAtTime(Math.max(1e-5, peak * 1e-4), end);
  param.linearRampToValueAtTime(0, end + 0.004);
  return end + 0.004;
}

/** 确定性噪声脉冲。返回结束时间。 */
export function noiseBurst(ctx, out, R, when, o = {}) {
  const dur = Math.max(0.004, o.dur ?? 0.1);
  const src = ctx.createBufferSource();
  src.buffer = o.buffer || getWhiteBuffer(ctx, 4, o.bufSeed ?? 1);
  const maxOff = Math.max(0.01, src.buffer.duration - dur - 0.02);
  const off = (o.offset ?? hash01(Math.round(when * 1000) + 13, Math.round(dur * 1000), 17, o.seed ?? 3)) * maxOff;
  let node = src;
  if (o.type !== 'none') {
    const f = ctx.createBiquadFilter();
    f.type = o.type ?? 'bandpass';
    f.frequency.value = o.freq ?? 2000;
    f.Q.value = o.q ?? 0.8;
    if (o.gainDb) f.gain.value = o.freq ?? 2000;
    node.connect(f); node = f;
  }
  if (o.type2) {
    const f2 = ctx.createBiquadFilter();
    f2.type = o.type2; f2.frequency.value = o.freq2 ?? 6000; f2.Q.value = o.q2 ?? 0.7;
    node.connect(f2); node = f2;
  }
  const g = ctx.createGain();
  const end = perc(g.gain, when, { a: o.attack ?? 0.0015, d: dur, peak: o.gain ?? 0.5 });
  node.connect(g); g.connect(out);
  src.start(when, off, dur + 0.03);
  src.stop(when + dur + 0.04);
  R.track(src);
  return end;
}

/** 混响脉冲响应：指数衰减的有色噪声 + 少量早期反射（立体声）。由 ConvolverNode 使用。 */
export function makeReverbIR(ctx, o = {}) {
  const seconds = o.seconds ?? 2.4;
  const decay = o.decay ?? 2.6;
  const predelay = o.predelay ?? 0.02;
  const seed = o.seed ?? 11;
  const color = o.color ?? 0.32;
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.round(seconds * sr));
  const buf = ctx.createBuffer(2, len, sr);
  const pre = Math.round(predelay * sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const rnd = mulberry32((seed + ch * 1013) >>> 0);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / sr;
      const x = rnd() * 2 - 1;
      lp += color * (x - lp);
      const env = Math.exp(-decay * t) * (1 - Math.exp(-t * 90));
      d[i] = lp * env;
    }
    // 早期反射
    const refl = [0.013, 0.021, 0.034, 0.049, 0.067, 0.083, 0.103];
    for (let k = 0; k < refl.length; k++) {
      const p = pre + Math.round((refl[k] + ch * 0.003) * sr);
      if (p < len) d[p] += (0.28 - k * 0.03) * (k % 2 ? -1 : 1);
    }
    // 尾部淡出
    const fadeN = Math.min(len, Math.round(sr * 0.05));
    for (let i = 0; i < fadeN; i++) d[len - 1 - i] *= i / fadeN;
  }
  return buf;
}

export function dbToGain(db) { return Math.pow(10, db / 20); }
