/**
 * 《鹈鹕测试》程序配乐 · 确定性 DSP 工具。
 *
 * 所有噪声、混响脉冲与调制都来自固定种子的确定性伪随机数；
 * 同一份代码在 OfflineAudioContext 与实时引擎里产生完全一致的结果。
 */

export const TAU = Math.PI * 2;

/**
 * 实时窗口调度 / 中途定位用：当 buses.window 存在时，只允许起始时间落在
 * [window.start, window.end) 内的声部被创建；离线整片渲染不设 window。
 */
export function voiceBlocked(buses, t) {
  const w = buses && buses.window;
  if (!w) return false;
  return t < w.start - 1e-6 || t >= w.end - 1e-6;
}

/** 十二平均律 MIDI 音高转频率（A4 = 69 = 440 Hz）。 */
export function mtof(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

/** Mulberry32：轻量确定性 PRNG，返回 [0, 1)。 */
export function mulberry32(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const noiseCache = new WeakMap();

/** 按 AudioContext 缓存的确定性白/粉/褐噪声；同一上下文只生成一次。 */
export function noiseBuffer(ctx, { color = 'white', seed = 7, seconds = 3 } = {}) {
  let perContext = noiseCache.get(ctx);
  if (!perContext) {
    perContext = new Map();
    noiseCache.set(ctx, perContext);
  }
  const key = color + ':' + seed + ':' + seconds;
  if (perContext.has(key)) return perContext.get(key);
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(seconds * sampleRate));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  const rand = mulberry32(seed * 7919 + 17);
  if (color === 'pink') {
    let b0 = 0; let b1 = 0; let b2 = 0; let b3 = 0; let b4 = 0; let b5 = 0; let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = rand() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  } else if (color === 'brown') {
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = rand() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
  } else {
    for (let i = 0; i < length; i += 1) data[i] = rand() * 2 - 1;
  }
  perContext.set(key, buffer);
  return buffer;
}

/** 立体声混响脉冲响应：指数衰减噪声 + 预延迟，用于 ConvolverNode。 */
export function impulseResponse(ctx, { seconds = 2.8, decay = 2.8, seed = 101, preDelay = 0.012, smoothing = 0.45 } = {}) {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(seconds * sampleRate));
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const start = Math.max(0, Math.floor(preDelay * sampleRate));
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    const rand = mulberry32(seed + channel * 977);
    let lp = 0;
    for (let i = start; i < length; i += 1) {
      const x = i / length;
      const env = Math.pow(1 - x, decay);
      const white = rand() * 2 - 1;
      lp += (1 - smoothing) * (white - lp);
      data[i] = lp * env;
    }
  }
  return buffer;
}

/**
 * 把一个声部输出接到总线（可带 pan 与混响发送）。
 * buses: { music, perc, fx, reverbIn, reaper?, ... }
 *
 * 若 buses.reaper 存在且给出有限的 [start, end] 区间，则声部先只接好内部链路，
 * 由收割器在 start 前一个检查点再连上总线、在 end 后断开；这样离线渲染时
 * 只处理「此刻真正发声」的节点。没有 reaper 的实时上下文则立即接入总线。
 */
export function connectOut(ctx, buses, node, { start = 0, end = Infinity, bus = 'music', wet = 0, pan = 0 } = {}) {
  // 版块响度平衡：scheduleScore 在调度每个版块时给出 buses.outputGain，对声部输出级统一缩放。
  if (buses.outputGain !== undefined && buses.outputGain !== 1 && node && node.gain && typeof node.gain.value === 'number') {
    node.gain.value *= buses.outputGain;
  }
  let tail = node;
  if (pan) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = clamp(pan, -1, 1);
    tail.connect(panner);
    tail = panner;
  }
  const target = buses[bus] || buses.music;
  let send = null;
  if (wet > 0 && buses.reverbIn) {
    send = ctx.createGain();
    send.gain.value = wet;
    tail.connect(send);
  }
  const attach = () => {
    tail.connect(target);
    if (send) send.connect(buses.reverbIn);
  };
  const detach = () => {
    try { tail.disconnect(); } catch { /* 已断开 */ }
    if (send) {
      try { send.disconnect(); } catch { /* 已断开 */ }
    }
  };
  if (buses.reaper && Number.isFinite(end)) {
    buses.reaper.add(start, end, attach, detach);
  } else {
    attach();
  }
  return tail;
}

/**
 * 离线渲染用的声部收割器：
 * update(time, lead) 在渲染检查点调用，把 start <= time + lead 的待发声部接上总线、
 * 把已过 end 的声部断开，让离线渲染代价只与「同时发声的节点数」相关。
 */
export function createReaper() {
  const items = [];
  return {
    add(start, end, attach, detach) {
      items.push({ start: Number.isFinite(start) ? start : 0, end, attach, detach, state: 0 });
    },
    update(time, lead = 0.25) {
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.state === 0 && item.start <= time + lead + 1e-6) {
          item.state = 1;
          try { item.attach(); } catch { /* 忽略 */ }
        }
        if (item.state === 1 && item.end <= time + 1e-6) {
          item.state = 2;
          try { item.detach(); } catch { /* 忽略 */ }
        }
      }
    },
    stats() {
      let pending = 0;
      let active = 0;
      let done = 0;
      let total = 0;
      let voiceSeconds = 0;
      for (const item of items) {
        total += 1;
        voiceSeconds += Math.max(0, item.end - item.start);
        if (item.state === 0) pending += 1;
        else if (item.state === 1) active += 1;
        else done += 1;
      }
      return { total, pending, active, done, voiceSeconds: Math.round(voiceSeconds * 10) / 10 };
    },
  };
}

/** 指数衰减的增益包络（从 0.0001 起步，避免 exponentialRamp 的零值异常）。 */
export function decayEnvelope(param, t, peak, attack, decay, floor = 0.0001) {
  param.setValueAtTime(floor, t);
  param.linearRampToValueAtTime(peak, t + attack);
  param.exponentialRampToValueAtTime(floor, t + attack + decay);
  param.setValueAtTime(0, t + attack + decay + 0.001);
}

