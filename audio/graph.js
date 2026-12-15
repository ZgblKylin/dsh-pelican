/**
 * 全片音频图：实时 AudioContext 与离线 OfflineAudioContext 共用。
 * 信号流：
 *   乐器事件 → 事件 out（干声 → filmPre；room → hallIn→卷积→hallReturn→filmPre）
 *   filmPre → filmFade（Outro 134→141 渐弱）→ mixIn
 *   bikeBell（过框/末铃）→ bellBus → mixIn（绕过 filmFade，所以 142.5 仍清晰）
 *   mixIn → 母线压缩 → master → 目标（离线 ctx.destination / 实时 monitorGain + streamDest）
 */
import { makeReverbIR, clamp } from './dsp.js';
import { scheduleInstrument } from './instruments.js';
import { outroFade, FADE_START, FADE_END, DURATION } from './score.js';

export const MASTER = {
  gain: 0.76,
  thresholdDb: -15,
  kneeDb: 16,
  ratio: 3.3,
  attack: 0.006,
  release: 0.22,
  hallReturn: 0.9,
};

/** 在 gain AudioParam 上安排 Outro 淡出：从 filmStart 播放时 ctxStart 开始。 */
export function scheduleOutroFade(param, filmStart, ctxStart) {
  const f = outroFade(filmStart);
  param.setValueAtTime(f, ctxStart);
  if (filmStart >= FADE_END) return;
  if (filmStart < FADE_START) param.setValueAtTime(1, ctxStart + (FADE_START - filmStart));
  const gridStart = Math.max(FADE_START, filmStart);
  let k = Math.floor((gridStart - FADE_START) / 0.1 + 1e-9) + 1;
  for (; k <= 70; k++) {
    const tt = FADE_START + k * 0.1;
    if (tt <= filmStart + 1e-6) continue;
    param.linearRampToValueAtTime(outroFade(tt), ctxStart + (tt - filmStart));
  }
  param.linearRampToValueAtTime(0, ctxStart + (FADE_END - filmStart));
}

/** 建立一条全片音频图。destinations 可以是 [ctx.destination] 或实时 [monitorGain, streamDest]。 */
export function createFilmGraph(ctx, destinations) {
  const mixIn = ctx.createGain(); mixIn.gain.value = 1;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = MASTER.thresholdDb;
  comp.knee.value = MASTER.kneeDb;
  comp.ratio.value = MASTER.ratio;
  comp.attack.value = MASTER.attack;
  comp.release.value = MASTER.release;
  const master = ctx.createGain(); master.gain.value = MASTER.gain;
  mixIn.connect(comp); comp.connect(master);
  for (const d of destinations) master.connect(d);

  const filmPre = ctx.createGain(); filmPre.gain.value = 1;
  const filmFade = ctx.createGain(); filmFade.gain.value = 1;
  filmPre.connect(filmFade); filmFade.connect(mixIn);
  const bellBus = ctx.createGain(); bellBus.gain.value = 1; bellBus.connect(mixIn);

  // 全片轻厅堂混响（2.4s），由每个事件的 room 参数送量
  const hallIn = ctx.createGain(); hallIn.gain.value = 1;
  const hallConv = ctx.createConvolver();
  hallConv.buffer = makeReverbIR(ctx, { seconds: 2.4, decay: 2.6, predelay: 0.02, seed: 11, color: 0.32 });
  const hallReturn = ctx.createGain(); hallReturn.gain.value = MASTER.hallReturn;
  hallIn.connect(hallConv); hallConv.connect(hallReturn); hallReturn.connect(filmPre);

  const graph = {
    ctx, destinations, mixIn, comp, master, filmPre, filmFade, bellBus, hallIn, hallConv, hallReturn,
    scheduleOutroFade(filmStart, ctxStart) { scheduleOutroFade(filmFade.gain, filmStart, ctxStart); },
    disconnectAll() {
      for (const n of [bellBus, hallReturn, hallConv, hallIn, filmFade, filmPre, master, comp, mixIn]) {
        try { n.disconnect(); } catch {}
      }
      for (const d of destinations) { /* 不断开持久目标节点本身 */ }
    },
  };
  return graph;
}

/**
 * 调度单个乐谱事件到全片图。返回 { out, extras, endTime }，其中 out/extras 可在结束后断开以节省节点。
 * 车铃事件绕过 filmFade 与前级混响，保证 142.5 末铃不受渐弱影响。
 */
export function scheduleGraphEvent(ctx, graph, ev, when, R) {
  const out = ctx.createGain(); out.gain.value = 1;
  const extras = [];
  const isBell = ev.inst === 'bikeBell';
  if (isBell) {
    out.connect(graph.bellBus);
  } else {
    out.connect(graph.filmPre);
    if (ev.room) {
      const send = ctx.createGain(); send.gain.value = Math.max(0, Math.min(1.5, ev.room));
      out.connect(send); send.connect(graph.hallIn); extras.push(send);
    }
  }
  let dest = out;
  if (ev.pan && typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner(); p.pan.value = clamp(ev.pan, -1, 1);
    p.connect(out); dest = p;
  }
  let endTime = when;
  try {
    const r = scheduleInstrument(ctx, dest, when, ev, R);
    if (typeof r === 'number' && Number.isFinite(r)) endTime = r;
  } catch (err) {
    console.error('[audio] 调度失败', ev, err);
    throw err;
  }
  return { out, extras, endTime };
}

/** 构造离线/实时通用的运行环境 R。 */
export function makeRuntime(ctx, track) {
  return { sr: ctx.sampleRate, track: track || (() => {}) };
}

export { DURATION };
