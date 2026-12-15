/**
 * 《鹈鹕测试》全片程序配乐 · 总谱。
 *
 * 120 BPM、D 大调、五声音阶的原创主题「骑车的鹈鹕」贯穿 143 秒：
 * 每个版块 3 小节（6 s）= 主题第 1 小节（呈示）+ 第 2 小节（高光）+ 第 3 小节（回转），
 * 依据 src/beat/timeline.js 的 PANELS / FILM_CUES / GAG 排布配器与关键音效。
 * 所有时间均为全局秒；同一份总谱在离线 WAV 与实时引擎（离线渲染母带后播放）中完全一致。
 */

import {
  BPM, BEAT, PANEL_START, PANEL_DURATION, PANEL_COUNT, OUTRO_START, DURATION, GAG, PANELS, FILM_CUES,
} from '../src/beat/timeline.js';
import * as V from './voices.js';
import * as P from './plucked.js';
import * as D from './percussion.js';
import * as S from './synth.js';
import * as X from './sfx.js';
import { scheduleVaporwave, describeVaporTape, VAPOR_META, VAPOR_CHORDS } from './vaporwave.js';
import { noiseBuffer, connectOut } from './dsp.js';

const E = BEAT / 2; // 八分音符 0.25 s

// ---------------------------------------------------------------------------
// 原创主题「骑车的鹈鹕」：D 大调五声音阶（D E F# A B），每小节 8 个八分音符。
// 每条为 [八分音符槽位, MIDI 音高, 时值（八分音符数）]。
// ---------------------------------------------------------------------------
const M1 = [[0, 69, 1], [1, 74, 1], [2, 78, 1], [3, 81, 1], [4, 83, 1], [5, 81, 1], [6, 78, 1], [7, 74, 1]];
const M2 = [[0, 76, 1], [1, 78, 1], [2, 76, 1], [3, 74, 1], [4, 71, 2], [6, 74, 1], [7, 76, 1]];
const TURN = [[0, 71, 1], [1, 74, 1], [2, 76, 1], [3, 78, 1], [4, 81, 1], [5, 78, 1], [6, 76, 2]];
const M3 = [[0, 69, 1], [1, 74, 1], [2, 78, 1], [3, 81, 1], [4, 86, 1], [5, 83, 1], [6, 81, 1], [7, 78, 1]];
const M4 = [[0, 76, 1], [1, 78, 1], [2, 81, 1], [3, 83, 1], [4, 81, 1], [5, 78, 1], [6, 74, 2]];
const FINALE = [[0, 69, 2], [2, 74, 2], [4, 78, 2], [6, 81, 2]];

/** 供文档 / 测试使用的主题原始数据（D 大调，MIDI 音高）。 */
export const THEME_BARS = Object.freeze({
  main1: M1, main2: M2, turnaround: TURN, outro3: M3, outro4: M4, finale: FINALE,
});
export const THEME_KEY = 'D major';
export const THEME_NAME = '骑车的鹈鹕（Pelican Cycle）';

function expandBars(bars) {
  const events = [];
  bars.forEach((bar, barIndex) => {
    for (const [slot, midi, len] of bar) {
      events.push({ slot: barIndex * 8 + slot, t: (barIndex * 8 + slot) * E, dur: len * E, len, midi });
    }
  });
  return events;
}

const THEME3 = expandBars([M1, M2, TURN]);
const THEME_OUTRO = expandBars([M1, M2, M3, M4, FINALE]);

/** 每个版块 3 小节的 D 大调和声：D | Bm → G | G → Dadd9。 */
export const CHORD_SEGMENTS = Object.freeze([
  Object.freeze({ t: 0, len: 2, name: 'D', bass: 38, tones: Object.freeze([50, 57, 62, 66]) }),
  Object.freeze({ t: 2, len: 1, name: 'Bm', bass: 35, tones: Object.freeze([47, 54, 59, 62]) }),
  Object.freeze({ t: 3, len: 2, name: 'G', bass: 43, tones: Object.freeze([43, 50, 55, 59]) }),
  Object.freeze({ t: 5, len: 1, name: 'Dadd9', bass: 38, tones: Object.freeze([50, 57, 64, 66]) }),
]);

function chordAt(local) {
  for (const seg of CHORD_SEGMENTS) {
    if (local >= seg.t - 1e-9 && local < seg.t + seg.len - 1e-9) return seg;
  }
  return CHORD_SEGMENTS[CHORD_SEGMENTS.length - 1];
}

/** 小调化主题：F# → F、B → Bb，旋律轮廓与节奏完全保留（用于《呐喊》《诺斯费拉图》）。 */
function minorize(midi) {
  const pc = ((midi % 12) + 12) % 12;
  return pc === 6 || pc === 11 ? midi - 1 : midi;
}

// ---------------------------------------------------------------------------
// 序章（0–5 s）：纪录片式庄重低音弦乐。主题低八度由大提琴陈述，强拍 timpani 提示字幕。
// ---------------------------------------------------------------------------
function arrangeIntro(ctx, buses, t0, cues) {
  const D2 = 38; const A2 = 45; const D3 = 50; const A3 = 57;
  // 低弦持续和弦：D → Bm → G → D（4–5 s 为渐强持续音）
  const pads = [
    [0, 2.0, [38, 45, 50]],
    [2, 1.0, [35, 47, 54]],
    [3, 1.0, [43, 50, 55]],
    [4, 0.95, [38, 45, 50, 57]],
  ];
  for (const [dt, dur, notes] of pads) {
    notes.forEach((m, i) => V.bowedString(ctx, buses, t0 + dt, m, dur, {
      gain: 0.046 - i * 0.003, attack: 0.3, release: 0.24, cutoff: 620, q: 0.6,
      detune: 6, voices: 2, vibHz: 4.6, vibCents: 4, vibDelay: 0.3, wet: 0.32, sub: 0.5, pan: (i - 1) * 0.12,
    }));
  }
  // 大提琴：主题前两小节低两个八度
  for (const ev of expandBars([M1, M2])) {
    V.bowedString(ctx, buses, t0 + ev.t, ev.midi - 24, ev.dur * 0.95, {
      gain: 0.072, attack: 0.05, release: 0.2, cutoff: 920, q: 0.8, detune: 5, voices: 2,
      sub: 0.55, wet: 0.32, vibHz: 4.9, vibCents: 6, vibDelay: 0.2, pan: -0.04,
    });
  }
  // 4–5 s 上行渐强的弦乐叠层（引入 5.0 的第一个车铃与岩画版块）
  V.bowedString(ctx, buses, t0 + 4.0, 50, 0.9, { gain: 0.06, attack: 0.6, release: 0.08, cutoff: 1100, wet: 0.32, vibCents: 8, vibDelay: 0.1 });
  V.bowedString(ctx, buses, t0 + 4.15, 57, 0.78, { gain: 0.04, attack: 0.6, release: 0.08, cutoff: 1400, wet: 0.32, vibCents: 8, vibDelay: 0.1 });
  V.bowedString(ctx, buses, t0 + 4.3, 62, 0.64, { gain: 0.03, attack: 0.5, release: 0.07, cutoff: 1700, wet: 0.34, vibCents: 8, vibDelay: 0.1 });
  V.bowedString(ctx, buses, t0 + 4.42, 69, 0.52, { gain: 0.022, attack: 0.42, release: 0.06, cutoff: 2200, wet: 0.36, vibCents: 8, vibDelay: 0.1 });
  // 字幕强拍（t=2.0）的定音鼓重音与高空弦乐淡入
  D.timpani(ctx, buses, t0, D2, { gain: 0.17, decay: 1.0, wet: 0.3, pan: -0.1 });
  D.timpani(ctx, buses, t0 + cues.introSecondLine, D2, { gain: 0.3, decay: 1.3, wet: 0.32, pan: -0.08 });
  V.bowedString(ctx, buses, t0 + cues.introSecondLine, 62, 1.9, { gain: 0.02, attack: 0.5, release: 0.25, cutoff: 2300, wet: 0.4, vibCents: 7, vibDelay: 0.3, pan: 0.2 });
  V.bowedString(ctx, buses, t0 + cues.introSecondLine, 69, 1.9, { gain: 0.016, attack: 0.6, release: 0.25, cutoff: 2400, wet: 0.4, vibCents: 7, vibDelay: 0.3, pan: -0.2 });
  // 4.0–4.94 s 定音鼓滚奏，渐强送向 5.0 的过框
  let rollT = 3.95;
  let rollI = 0;
  while (rollT < 4.94) {
    const u = Math.min(1, (rollT - 3.95) / 0.99);
    D.timpani(ctx, buses, rollT, D2, { gain: 0.035 + u * u * 0.2, decay: 0.22, wet: 0.26, pan: -0.1 + rollI * 0.02 });
    rollT += 0.07 - u * 0.03;
    rollI += 1;
  }
  void A2; void D3; void A3;
}

// ---------------------------------------------------------------------------
// 1 撒哈拉岩画：低沉原始手鼓 + 骨笛 + 原始人声吟唱
// ---------------------------------------------------------------------------
function arrangeCave(ctx, buses, t0, cues) {
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    D.frameDrum(ctx, buses, b, { gain: 0.3, pan: -0.05 });
    D.frameDrum(ctx, buses, b + 0.5, { gain: 0.15, f0: 118, f1: 66, dur: 0.17 });
    D.frameDrum(ctx, buses, b + 0.75, { gain: 0.22, f0: 98, f1: 58 });
    D.frameDrum(ctx, buses, b + 1.0, { gain: 0.28, pan: 0.06 });
    D.frameDrum(ctx, buses, b + 1.25, { gain: 0.14, f0: 120, f1: 68, dur: 0.16 });
    D.frameDrum(ctx, buses, b + 1.5, { gain: 0.24, pan: -0.06 });
    D.frameDrum(ctx, buses, b + 1.75, { gain: 0.16, f0: 112, f1: 66, dur: 0.18, pan: 0.1 });
    for (const [o, g, p] of [[0.25, 0.03, -0.25], [0.75, 0.028, 0.2], [1.25, 0.03, -0.2], [1.75, 0.027, 0.25]]) {
      D.shaker(ctx, buses, b + o, { gain: g, freq: 4100, pan: p });
    }
  }
  // 骨笛：主题，带呼吸气声与小幅颤音
  for (const ev of THEME3) {
    V.boneFlute(ctx, buses, t0 + ev.t, ev.midi, ev.dur * 0.96, { gain: 0.11, pan: -0.08, wet: 0.4 });
  }
  // 骨笛低八度回声（只重复长音，制造洞穴回响）
  for (const ev of THEME3) {
    if (ev.dur < 0.45) continue;
    V.boneFlute(ctx, buses, t0 + ev.t + 0.125, ev.midi - 12, ev.dur * 0.8, { gain: 0.038, pan: 0.36, wet: 0.5, vibCents: 4 });
  }
  // 原始人声吟唱：oh / ah 交替的节奏动机
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    V.chantVoice(ctx, buses, b, 45, 0.55, { gain: 0.06, vowel: 'oh', pan: -0.26 });
    V.chantVoice(ctx, buses, b, 50, 0.55, { gain: 0.042, vowel: 'oh', pan: -0.1 });
    V.chantVoice(ctx, buses, b + 0.75, 45, 0.24, { gain: 0.052, vowel: 'ah', pan: 0.22 });
    V.chantVoice(ctx, buses, b + 1.0, 50, 0.34, { gain: 0.055, vowel: 'oh', pan: 0.1 });
    V.chantVoice(ctx, buses, b + 1.5, 45, 0.3, { gain: 0.048, vowel: 'ah', pan: -0.2 });
  }
  // 高光（local 3.0）：大鼓重音 + 原始「啊」声齐起
  D.frameDrum(ctx, buses, t0 + 3.0, { gain: 0.4, f0: 88, f1: 50, dur: 0.32 });
  D.tom(ctx, buses, t0 + 2.75, { gain: 0.12, f0: 175, f1: 92 });
  D.tom(ctx, buses, t0 + 2.875, { gain: 0.16, f0: 170, f1: 88 });
  V.chantVoice(ctx, buses, t0 + 3.0, 50, 0.55, { gain: 0.075, vowel: 'ah', pan: 0.16 });
  V.chantVoice(ctx, buses, t0 + 3.0, 57, 0.5, { gain: 0.04, vowel: 'ah', pan: 0.3 });
  void cues;
}

// ---------------------------------------------------------------------------
// 2 古埃及壁画：拨弦埃及竖琴五声音阶
// ---------------------------------------------------------------------------
function arrangeEgypt(ctx, buses, t0) {
  for (const ev of THEME3) {
    P.harpPluck(ctx, buses, t0 + ev.t, ev.midi, { gain: 0.13, decay: Math.max(0.5, ev.dur * 1.8), pan: 0.08, wet: 0.32, bright: 1.05 });
  }
  // 竖琴分解和弦（八分音符，低八度铺底）
  const pattern = [0, 1, 2, 3, 2, 1, 2, 1];
  for (let s = 0; s < 24; s += 1) {
    const tt = s * E;
    const seg = chordAt(tt);
    const m = seg.tones[pattern[s % 8] % 4] + (s % 8 === 3 ? 12 : 0);
    P.harpPluck(ctx, buses, t0 + tt, m, { gain: 0.046, decay: 0.8, pan: -0.2, bright: 0.82, wet: 0.3 });
  }
  for (const seg of CHORD_SEGMENTS) {
    P.harpPluck(ctx, buses, t0 + seg.t, seg.bass + 12, { gain: 0.13, decay: 1.2, pan: 0, bright: 0.8 });
  }
  // 五声音阶竖琴刮奏：乐句尾
  const gliss = (offset, notes, step, gain) => notes.forEach((m, i) => {
    P.harpPluck(ctx, buses, t0 + offset + i * step, m, { gain, decay: 0.5, pan: 0.18 + i * 0.015, wet: 0.32, bright: 0.95 });
  });
  gliss(1.72, [74, 76, 78, 81, 83, 86], 0.035, 0.04);
  gliss(3.7, [69, 74, 76, 78, 81, 83, 86], 0.032, 0.034);
  gliss(5.42, [62, 66, 69, 74, 78, 81, 86, 90], 0.05, 0.036);
  // 很轻的西斯特鲁姆沙沙声
  for (let k = 0; k < 24; k += 1) {
    D.shaker(ctx, buses, t0 + k * E, { gain: k % 2 ? 0.016 : 0.024, freq: 5100, pan: 0.26 });
  }
  // 高光：竖琴扫弦 + 低音
  [50, 57, 62, 66, 69, 71, 74].forEach((m, i) => {
    P.harpPluck(ctx, buses, t0 + 3.0 + i * 0.017, m, { gain: 0.066, decay: 1.5, pan: 0.16, wet: 0.34 });
  });
  D.frameDrum(ctx, buses, t0 + 3.0, { gain: 0.12, f0: 120, f1: 72, dur: 0.18, wet: 0.2 });
}

// ---------------------------------------------------------------------------
// 3 汉画像石拓片：浑厚庄重的汉代编钟合奏
// ---------------------------------------------------------------------------
function arrangeHan(ctx, buses, t0) {
  D.gong(ctx, buses, t0, { gain: 0.24, base: 57, decay: 4.4, wet: 0.4, splash: 0.5 });
  D.gong(ctx, buses, t0 + 2.0, { gain: 0.15, base: 57, decay: 3.4, wet: 0.4, splash: 0.34 });
  D.gong(ctx, buses, t0 + 4.0, { gain: 0.14, base: 57, decay: 3.2, wet: 0.4, splash: 0.34 });
  for (const ev of THEME3) {
    const long = ev.len >= 2;
    V.bronzeBell(ctx, buses, t0 + ev.t, ev.midi - 12, { gain: long ? 0.115 : 0.095, decay: long ? 2.3 : 1.5, pan: -0.12, wet: 0.36 });
    V.bronzeBell(ctx, buses, t0 + ev.t, ev.midi, { gain: 0.04, decay: 1.25, pan: 0.2, wet: 0.36 });
  }
  // 低音编钟（每小节 / 和弦根音）
  for (const [dt, m, g] of [[0, 38, 0.12], [2, 35, 0.095], [3, 43, 0.09], [5, 38, 0.105]]) {
    V.bronzeBell(ctx, buses, t0 + dt, m, { gain: g, decay: 2.8, wet: 0.38, pan: -0.05 });
  }
  // 和声编钟：小节起点的三度叠置
  for (const [dt, notes] of [[0, [50, 57]], [2, [47, 54]], [4, [43, 50]], [5, [50, 57]]]) {
    notes.forEach((m, i) => V.bronzeBell(ctx, buses, t0 + dt, m, { gain: 0.05, decay: 1.9, pan: i ? 0.18 : -0.16, wet: 0.36 }));
  }
  // 磬（石制高音打击）：「清」的标记
  for (const dt of [1.5, 3.5, 5.5]) {
    V.metallophone(ctx, buses, t0 + dt, 86, { gain: 0.045, decay: 0.7, pan: 0.28, shimmer: 0.8, wet: 0.38 });
  }
  // 低音拉弦垫底
  V.bowedString(ctx, buses, t0, 38, 5.9, { gain: 0.03, attack: 0.35, release: 0.4, cutoff: 480, vibCents: 0, wet: 0.26, sub: 0.5 });
  // 高光：大钟重鸣 + 编钟和弦
  D.gong(ctx, buses, t0 + 3.0, { gain: 0.22, base: 73, decay: 3.0, wet: 0.42, splash: 0.5 });
  [50, 57, 62, 66, 71].forEach((m, i) => V.bronzeBell(ctx, buses, t0 + 3.0 + i * 0.01, m, { gain: 0.07, decay: 1.7, pan: (i - 2) * 0.12, wet: 0.36 }));
}

// ---------------------------------------------------------------------------
// 4 唐代白描：清越灵动的唐代琵琶轮指与拨奏
// ---------------------------------------------------------------------------
function arrangeTang(ctx, buses, t0) {
  for (const ev of THEME3) {
    const t = t0 + ev.t;
    if (ev.len >= 2) {
      P.pipaTremolo(ctx, buses, t, ev.midi, ev.dur * 0.96, { gain: 0.105, wet: 0.24, pan: 0.05, rate: 22 });
    } else {
      P.pipaPluck(ctx, buses, t, ev.midi, { gain: 0.12, decay: ev.len > 1 ? 0.3 : 0.22, wet: 0.24, pan: 0.05, bright: 3900 });
    }
  }
  // 倚音：在几个强拍前点一笔上方邻音
  for (const [dt, m] of [[0.75, 83], [1.75, 86], [2.75, 83], [4.75, 84], [5.5, 81]]) {
    P.pipaPluck(ctx, buses, t0 + dt - 0.05, m, { gain: 0.045, decay: 0.08, wet: 0.22, pan: 0.22 });
  }
  // 分解和弦伴奏 + 木鱼
  for (let s = 0; s < 24; s += 1) {
    const tt = s * E;
    const seg = chordAt(tt);
    if (s % 2 === 0) {
      P.pipaPluck(ctx, buses, t0 + tt, seg.tones[(s / 2) % 4] - 12, { gain: 0.042, decay: 0.5, bright: 2200, pan: -0.2, wet: 0.22 });
    } else {
      D.woodblock(ctx, buses, t0 + tt, { gain: 0.032, pitch: 1280, pan: 0.24, wet: 0.14 });
    }
  }
  for (const seg of CHORD_SEGMENTS) {
    P.harpPluck(ctx, buses, t0 + seg.t, seg.bass + 12, { gain: 0.095, decay: 0.9, pan: -0.08, bright: 0.8 });
  }
  D.shaker(ctx, buses, t0 + 0.25, { gain: 0.02, freq: 5800, pan: 0.3 });
  // 高光：长音 B4 轮指渐强 + 高八度轮指
  P.pipaTremolo(ctx, buses, t0 + 3.0, 83, 0.46, { gain: 0.05, rate: 24, pan: 0.3, wet: 0.26 });
  // 收尾下行刮奏再上行，送向汉画像石
  [74, 78, 81, 83, 86, 90, 93].forEach((m, i) => {
    P.pipaPluck(ctx, buses, t0 + 5.42 + i * 0.066, m, { gain: 0.062, decay: 0.42, pan: 0.2, wet: 0.24 });
  });
}

// ---------------------------------------------------------------------------
// 5 宋代青绿水墨山水：古琴泛音 + 悠远箫声（留白）
// ---------------------------------------------------------------------------
function arrangeSong(ctx, buses, t0) {
  X.windSwell(ctx, buses, t0, 5.8, { gain: 0.022, f0: 300, f1: 700, color: 'pink', seed: 463 });
  // 低音古琴散音
  for (const [dt, m, g, dec] of [[0, 38, 0.15, 2.8], [2, 47, 0.12, 2.2], [3, 43, 0.12, 2.2], [4, 43, 0.1, 1.8], [5, 38, 0.13, 2.2]]) {
    P.guqinPluck(ctx, buses, t0 + dt, m, { gain: g, decay: dec, bendCents: dt === 0 || dt === 5 ? -25 : 0, wet: 0.36 });
  }
  // 古琴按音 / 走手
  for (const [dt, m, g] of [[1.0, 50, 0.085], [2.5, 50, 0.07], [3.5, 55, 0.075], [4.5, 50, 0.07], [5.5, 57, 0.06]]) {
    P.guqinPluck(ctx, buses, t0 + dt, m, { gain: g, decay: 1.8, bendCents: 30, wet: 0.38 });
  }
  // 古琴泛音：清泠散落
  for (const [dt, m, g] of [[0.5, 81, 0.07], [1.25, 78, 0.06], [1.75, 74, 0.055], [2.75, 74, 0.06], [3.25, 78, 0.06],
    [3.75, 81, 0.065], [4.25, 74, 0.06], [4.75, 83, 0.055], [5.25, 81, 0.055], [5.6, 78, 0.05]]) {
    P.guqinHarmonic(ctx, buses, t0 + dt, m, { gain: g, decay: 2.4, pan: 0.16, wet: 0.48 });
  }
  // 箫：主题低八度，悠远连绵
  for (const ev of THEME3) {
    V.xiao(ctx, buses, t0 + ev.t, ev.midi - 12, ev.dur * 1.02 + 0.03, { gain: 0.105, pan: 0.06, wet: 0.48, vibCents: 12 });
  }
  // 很轻的低音弦垫底（山间云气）
  V.bowedString(ctx, buses, t0, 38, 5.8, { gain: 0.024, attack: 1.0, release: 0.5, cutoff: 420, vibCents: 0, wet: 0.4, sub: 0.5 });
  V.bowedString(ctx, buses, t0 + 0.3, 45, 5.5, { gain: 0.018, attack: 1.0, release: 0.5, cutoff: 520, vibCents: 0, wet: 0.4 });
  // 高光：三声泛音叠响
  [74, 78, 81].forEach((m, i) => P.guqinHarmonic(ctx, buses, t0 + 3.0 + i * 0.03, m + 12, { gain: 0.05, decay: 2.2, pan: 0.2 - i * 0.15, wet: 0.5 }));
  // 远处一声极轻的磬
  V.metallophone(ctx, buses, t0 + 5.55, 86, { gain: 0.026, decay: 1.6, pan: 0.32, wet: 0.5 });
}

// ---------------------------------------------------------------------------
// 6 清明上河图：轻快市井竹笛 + 清脆锣鼓点
// ---------------------------------------------------------------------------
function arrangeQingming(ctx, buses, t0) {
  for (const ev of THEME3) {
    V.dizi(ctx, buses, t0 + ev.t, ev.midi, ev.dur * (ev.len >= 2 ? 0.98 : 0.88), { gain: 0.095, pan: 0.05, wet: 0.3 });
  }
  // 竹笛倚音 / 波音
  for (const [dt, m] of [[0.0, 83], [0.5, 83], [1.0, 81], [2.0, 79], [4.0, 83], [5.0, 83], [5.5, 78]]) {
    V.dizi(ctx, buses, t0 + Math.max(0.01, dt - 0.055), m, 0.055, { gain: 0.046, pan: 0.3, wet: 0.28 });
  }
  // 竹笛尾音小跑动
  [83, 81, 78, 76, 74].forEach((m, i) => V.dizi(ctx, buses, t0 + 1.76 + i * 0.045, m, 0.045, { gain: 0.05, pan: 0.22 }));
  [81, 83, 86, 83, 81].forEach((m, i) => V.dizi(ctx, buses, t0 + 3.72 + i * 0.045, m, 0.045, { gain: 0.05, pan: 0.22 }));
  // 锣鼓
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    D.kick(ctx, buses, b, { gain: 0.2, f0: 100, f1: 52, dur: 0.26, click: 0.22 });
    D.tom(ctx, buses, b + 0.5, { gain: 0.13, f0: 185, f1: 96 });
    D.kick(ctx, buses, b + 1.0, { gain: 0.16, f0: 100, f1: 54, dur: 0.24, click: 0.18 });
    D.tom(ctx, buses, b + 1.5, { gain: 0.16, f0: 180, f1: 92 });
    D.woodblock(ctx, buses, b + 0.25, { gain: 0.07, pitch: 1080, pan: 0.24 });
    D.woodblock(ctx, buses, b + 0.75, { gain: 0.075, pitch: 1250, pan: 0.24 });
    D.woodblock(ctx, buses, b + 1.25, { gain: 0.075, pitch: 1250, pan: 0.24 });
    D.woodblock(ctx, buses, b + 1.75, { gain: 0.07, pitch: 1080, pan: 0.24 });
    D.woodblock(ctx, buses, b + 0.5, { gain: 0.05, pitch: 1420, pan: -0.22 });
    D.woodblock(ctx, buses, b + 1.5, { gain: 0.05, pitch: 1420, pan: -0.22 });
    D.snare(ctx, buses, b + 0.5, { gain: 0.065, decay: 0.1, pan: -0.1 });
    D.snare(ctx, buses, b + 1.5, { gain: 0.08, decay: 0.12, pan: 0.08 });
    D.shaker(ctx, buses, b + 0.125, { gain: 0.02, freq: 6200, pan: -0.25 });
    D.shaker(ctx, buses, b + 0.375, { gain: 0.02, freq: 6200, pan: 0.25 });
    D.shaker(ctx, buses, b + 0.625, { gain: 0.02, freq: 6200, pan: -0.25 });
    D.shaker(ctx, buses, b + 0.875, { gain: 0.02, freq: 6200, pan: 0.25 });
  }
  D.kempul(ctx, buses, t0, { gain: 0.115, base: 330, decay: 1.6 });
  D.kempul(ctx, buses, t0 + 2.0, { gain: 0.08, base: 330, decay: 1.3 });
  D.kempul(ctx, buses, t0 + 4.0, { gain: 0.09, base: 330, decay: 1.4 });
  // 弹拨伴奏与低音
  for (let s = 0; s < 24; s += 1) {
    const tt = s * E;
    const seg = chordAt(tt);
    P.harpPluck(ctx, buses, t0 + tt, seg.tones[s % 4] + 12, { gain: 0.032, decay: 0.45, pan: -0.24, bright: 0.9, wet: 0.28 });
  }
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    V.pizzBass(ctx, buses, b, chordAt(bar * 2).bass, { gain: 0.115, decay: 0.32 });
    V.pizzBass(ctx, buses, b + 1.0, chordAt(bar * 2 + 1).bass, { gain: 0.09, decay: 0.28 });
  }
  // 高光：小锣 + 镲 + 鼓点重音
  D.gong(ctx, buses, t0 + 3.0, { gain: 0.15, base: 98, decay: 2.0, splash: 0.75, wet: 0.4 });
  S.chipNoise(ctx, buses, t0 + 3.0, { gain: 0.05, dur: 0.5, type: 'highpass', freq: 4300, q: 0.8, seed: 541, bus: 'perc', wet: 0.14, pan: 0.15 });
  D.kick(ctx, buses, t0 + 3.0, { gain: 0.24, f0: 105, f1: 50, dur: 0.26 });
  D.snare(ctx, buses, t0 + 2.875, { gain: 0.06, decay: 0.08 });
  D.snare(ctx, buses, t0 + 2.94, { gain: 0.075, decay: 0.08 });
  D.snare(ctx, buses, t0 + 3.0, { gain: 0.09, decay: 0.12 });
}

// ---------------------------------------------------------------------------
// 7 玛雅抄本：空灵神秘的玛雅陶笛与木鼓节奏
// ---------------------------------------------------------------------------
function arrangeMaya(ctx, buses, t0) {
  V.bowedString(ctx, buses, t0, 38, 5.9, { gain: 0.03, attack: 0.7, release: 0.45, cutoff: 420, vibCents: 0, wet: 0.38, sub: 0.5 });
  V.bowedString(ctx, buses, t0, 45, 5.9, { gain: 0.024, attack: 0.9, release: 0.45, cutoff: 520, vibCents: 0, wet: 0.38 });
  for (const ev of THEME3) {
    V.ocarina(ctx, buses, t0 + ev.t, ev.midi, ev.dur * 0.92, { gain: 0.105, pan: 0.08, wet: 0.42 });
    V.ocarina(ctx, buses, t0 + ev.t + 0.375, ev.midi, ev.dur * 0.72, { gain: 0.032, pan: -0.52, wet: 0.52, vibCents: 0 });
    V.ocarina(ctx, buses, t0 + ev.t + 0.75, ev.midi, ev.dur * 0.5, { gain: 0.014, pan: 0.55, wet: 0.56, vibCents: 0 });
  }
  // 木鼓：两小节型循环 + 种子沙锤
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    D.woodDrum(ctx, buses, b, { gain: 0.25 });
    D.woodDrum(ctx, buses, b + 0.5, { gain: 0.13, f0: 212, f1: 132, dur: 0.12 });
    D.woodDrum(ctx, buses, b + 0.75, { gain: 0.18 });
    D.woodDrum(ctx, buses, b + 1.0, { gain: 0.22 });
    D.woodDrum(ctx, buses, b + 1.25, { gain: 0.13, f0: 212, f1: 132, dur: 0.12 });
    D.woodDrum(ctx, buses, b + 1.5, { gain: 0.21 });
    D.woodDrum(ctx, buses, b + 1.75, { gain: 0.15, f0: 204, f1: 124, dur: 0.12 });
    for (const [o, g, p] of [[0.25, 0.03, 0.22], [0.75, 0.028, -0.18], [1.25, 0.03, 0.22], [1.75, 0.028, -0.18]]) {
      D.shaker(ctx, buses, b + o, { gain: g, freq: 3900, pan: p });
    }
  }
  // 高光：重木鼓 + 陶笛鸟鸣式装饰
  D.woodDrum(ctx, buses, t0 + 3.0, { gain: 0.32, f0: 142, f1: 78, dur: 0.28, knock: 0.65 });
  V.ocarina(ctx, buses, t0 + 3.02, 86, 0.07, { gain: 0.042, pan: 0.32, wet: 0.46 });
  V.ocarina(ctx, buses, t0 + 3.1, 90, 0.09, { gain: 0.04, pan: 0.42, wet: 0.46 });
  D.shaker(ctx, buses, t0 + 2.7, { gain: 0.045, freq: 3600, dur: 0.2, attack: 0.1, pan: -0.3 });
}

// ---------------------------------------------------------------------------
// 8 莫卧儿细密画：华丽绕指的西塔琴与塔布拉鼓
// ---------------------------------------------------------------------------
function arrangeMughal(ctx, buses, t0) {
  V.bowedString(ctx, buses, t0, 38, 5.95, { gain: 0.03, attack: 0.5, release: 0.35, cutoff: 480, vibCents: 4, vibHz: 4.4, tremHz: 0.6, tremDepth: 0.25, wet: 0.32, sub: 0.4 });
  V.bowedString(ctx, buses, t0, 45, 5.95, { gain: 0.026, attack: 0.6, release: 0.35, cutoff: 560, vibCents: 4, vibHz: 4.8, tremHz: 0.8, tremDepth: 0.22, wet: 0.32, sub: 0.4 });
  for (const ev of THEME3) {
    const long = ev.len >= 2;
    P.sitarPluck(ctx, buses, t0 + ev.t, ev.midi, {
      gain: long ? 0.105 : 0.09, decay: long ? 1.35 : 0.92, pan: -0.1, wet: 0.32,
      bendCents: long ? -150 : -110, bendTime: long ? 0.11 : 0.085,
    });
    if (long) {
      P.sitarPluck(ctx, buses, t0 + ev.t + 0.25, ev.midi, { gain: 0.048, decay: 0.55, pan: 0.22, wet: 0.3, bendCents: -60 });
    }
  }
  // 塔布拉 theka 与装饰加花
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    D.tablaDha(ctx, buses, b, { gain: 0.19 });
    D.tablaNa(ctx, buses, b + 0.25, { gain: 0.1 });
    D.tablaTin(ctx, buses, b + 0.5, { gain: 0.13 });
    D.tablaNa(ctx, buses, b + 0.75, { gain: 0.11 });
    D.tablaDha(ctx, buses, b + 1.0, { gain: 0.16 });
    D.tablaGe(ctx, buses, b + 1.25, { gain: 0.12 });
    D.tablaNa(ctx, buses, b + 1.5, { gain: 0.13 });
    D.tablaNa(ctx, buses, b + 1.625, { gain: 0.075 });
    D.tablaTin(ctx, buses, b + 1.75, { gain: 0.11 });
  }
  // 收尾 taan：快速上行再回落
  [78, 81, 83, 86, 90, 93, 90, 86, 83, 81].forEach((m, i) => {
    P.sitarPluck(ctx, buses, t0 + 5.42 + i * 0.056, m, { gain: 0.05, decay: 0.42, pan: 0.12, wet: 0.3, bendCents: -30, bendTime: 0.03 });
  });
  // 高光：西塔琴大幅 meend + 塔布拉花奏
  P.sitarPluck(ctx, buses, t0 + 3.0, 83, { gain: 0.07, decay: 1.0, bendCents: -260, bendTime: 0.17, pan: 0.26, wet: 0.32 });
  for (let k = 0; k < 4; k += 1) D.tablaNa(ctx, buses, t0 + 2.625 + k * 0.0625, { gain: 0.045 + k * 0.018 });
  D.tablaDha(ctx, buses, t0 + 3.0, { gain: 0.2 });
}

// ---------------------------------------------------------------------------
// 9 八大山人写意：孤高清冷、留白感极强的独奏箫声
// ---------------------------------------------------------------------------
function arrangeBada(ctx, buses, t0) {
  X.windSwell(ctx, buses, t0, 5.9, { gain: 0.012, f0: 260, f1: 540, color: 'pink', seed: 467 });
  for (const ev of THEME3) {
    V.xiao(ctx, buses, t0 + ev.t, ev.midi - 12, ev.dur * 1.06 + 0.02, { gain: 0.128, pan: 0.02, wet: 0.54, vibCents: 14, vibHz: 4.3 });
  }
  // 高光：极轻的高八度回声（白眼一瞥），仍只有箫声
  V.xiao(ctx, buses, t0 + 3.02, 71, 0.28, { gain: 0.04, pan: 0.26, wet: 0.58, vibCents: 10 });
  // 一个几乎听不见的低八度气声影子，给独奏留一点空间厚度
  V.xiao(ctx, buses, t0 + 0.01, 45, 1.4, { gain: 0.018, pan: -0.2, wet: 0.5, vibCents: 4 });
  V.xiao(ctx, buses, t0 + 4.0, 47, 1.3, { gain: 0.016, pan: -0.2, wet: 0.5, vibCents: 4 });
}

// ---------------------------------------------------------------------------
// 10 爪哇皮影戏：敲击感鲜明的甘美兰铜锣与金属片琴
// ---------------------------------------------------------------------------
function arrangeWayang(ctx, buses, t0) {
  D.gong(ctx, buses, t0, { gain: 0.24, base: 58, decay: 4.8, wet: 0.42 });
  D.gong(ctx, buses, t0 + 2.0, { gain: 0.14, base: 58, decay: 3.2, wet: 0.4 });
  D.gong(ctx, buses, t0 + 4.0, { gain: 0.17, base: 58, decay: 3.6, wet: 0.42 });
  for (const dt of [1.0, 3.0, 5.0]) D.kempul(ctx, buses, t0 + dt, { gain: 0.095, base: 294, decay: 1.4 });
  for (const ev of THEME3) {
    const long = ev.len >= 2;
    V.metallophone(ctx, buses, t0 + ev.t, ev.midi, { gain: long ? 0.115 : 0.1, decay: long ? 1.35 : 0.92, pan: 0.05, wet: 0.3 });
    if (long) V.metallophone(ctx, buses, t0 + ev.t + 0.25, ev.midi, { gain: 0.06, decay: 0.7, pan: -0.12, wet: 0.28 });
  }
  // bonang 穿插的音型（每拍后半拍）
  for (let k = 0; k < 12; k += 1) {
    const tt = k * 0.5 + 0.25;
    const seg = chordAt(tt);
    V.metallophone(ctx, buses, t0 + tt, seg.tones[k % 4] + 12, { gain: 0.034, decay: 0.5, pan: -0.25, shimmer: 1.7, wet: 0.3 });
  }
  // 肯当鼓轻点
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    D.woodDrum(ctx, buses, b, { gain: 0.15, f0: 182, f1: 104, dur: 0.14, knock: 0.4 });
    D.woodDrum(ctx, buses, b + 0.75, { gain: 0.1, f0: 182, f1: 104, dur: 0.1, knock: 0.3 });
    D.woodDrum(ctx, buses, b + 1.5, { gain: 0.12, f0: 182, f1: 104, dur: 0.12, knock: 0.35 });
  }
  // 高光：大锣 + 金属片琴绽放和弦
  D.gong(ctx, buses, t0 + 3.0, { gain: 0.2, base: 65, decay: 3.2, wet: 0.44 });
  [62, 66, 69, 74, 78].forEach((m, i) => {
    V.metallophone(ctx, buses, t0 + 3.0 + i * 0.018, m, { gain: 0.055, decay: 1.4, pan: (i - 2) * 0.15, wet: 0.3 });
  });
}

// ---------------------------------------------------------------------------
// 11 日本浮世绘：干脆利落、节奏鲜明的三味线节奏
// ---------------------------------------------------------------------------
function arrangeUkiyoe(ctx, buses, t0) {
  for (const ev of THEME3) {
    const t = t0 + ev.t;
    const long = ev.len >= 2;
    P.shamisenPluck(ctx, buses, t, ev.midi, { gain: long ? 0.13 : 0.115, decay: long ? 0.42 : 0.27, pan: 0.05, bendCents: long ? 70 : (ev.t > 4 ? -60 : 0) });
    if (long) P.shamisenPluck(ctx, buses, t + 0.25, ev.midi, { gain: 0.072, decay: 0.25, pan: 0.05 });
  }
  // 三味线「チャ」和弦切分
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    for (const o of [0.25, 0.75, 1.25, 1.75]) {
      const seg = chordAt(bar * 2 + o);
      P.shamisenPluck(ctx, buses, b + o, seg.tones[0] + 12, { gain: 0.045, decay: 0.14, pan: -0.22 });
      P.shamisenPluck(ctx, buses, b + o, seg.tones[2] + 12, { gain: 0.04, decay: 0.14, pan: -0.22 });
    }
    for (const o of [1.0, 1.5]) P.shamisenSlap(ctx, buses, b + o, { gain: 0.095 });
  }
  // 太鼓 / 木块
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    for (const [o, g, f0, f1, d] of [[0, 0.25, 152, 80, 0.22], [0.5, 0.13, 164, 90, 0.16], [0.75, 0.19, 152, 80, 0.18],
      [1.0, 0.22, 152, 80, 0.2], [1.25, 0.12, 164, 90, 0.15], [1.5, 0.21, 152, 80, 0.2], [1.75, 0.14, 164, 90, 0.15]]) {
      D.tom(ctx, buses, b + o, { gain: g, f0, f1, dur: d, wet: 0.16 });
    }
    D.woodblock(ctx, buses, b + 0.25, { gain: 0.065, pitch: 980, pan: 0.22 });
    D.woodblock(ctx, buses, b + 1.25, { gain: 0.055, pitch: 1100, pan: -0.22 });
  }
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    V.pizzBass(ctx, buses, b, chordAt(bar * 2).bass, { gain: 0.11, decay: 0.3 });
    V.pizzBass(ctx, buses, b + 1.0, chordAt(bar * 2 + 1).bass, { gain: 0.085, decay: 0.25 });
  }
  // 高光：重拍太鼓 + 三味线齐拨
  D.tom(ctx, buses, t0 + 3.0, { gain: 0.3, f0: 140, f1: 70, dur: 0.28 });
  P.shamisenSlap(ctx, buses, t0 + 3.0, { gain: 0.115 });
  D.woodblock(ctx, buses, t0 + 3.0, { gain: 0.085, pitch: 1200 });
}

// ---------------------------------------------------------------------------
// 12 梵高《星月夜》：温暖丰沛的弦乐琶音与大提琴和声
// ---------------------------------------------------------------------------
function arrangeVangogh(ctx, buses, t0) {
  for (let s = 0; s < 24; s += 1) {
    const tt = s * E;
    const seg = chordAt(tt);
    const tones = seg.tones;
    const seq = [tones[0], tones[1], tones[2], tones[3], tones[2] + 12, tones[3] + 12, tones[2] + 12, tones[1] + 12];
    V.bowedString(ctx, buses, t0 + tt, seq[s % 8], 0.21, {
      gain: 0.036, attack: 0.025, release: 0.16, cutoff: 1500, q: 0.5, detune: 5, voices: 2,
      vibCents: 3, vibDelay: 0.1, wet: 0.34, sub: 0.25, pan: s % 2 ? 0.3 : -0.3,
    });
  }
  // 小提琴旋律
  for (const ev of THEME3) {
    V.bowedString(ctx, buses, t0 + ev.t, ev.midi, ev.dur * 0.97, {
      gain: 0.074, attack: 0.05, release: 0.2, cutoff: 2500, q: 0.6, detune: 6, voices: 2,
      vibHz: 5.4, vibCents: 9, vibDelay: 0.16, wet: 0.36, pan: 0.06, sub: 0.25,
    });
  }
  // 大提琴声部：持续和声
  for (const [dt, dur, m] of [[0, 1.98, 38], [0, 1.98, 45], [2, 0.98, 47], [2, 0.98, 54], [3, 1.98, 43], [3, 1.98, 50], [5, 0.98, 38], [5, 0.98, 45]]) {
    V.bowedString(ctx, buses, t0 + dt, m, dur, { gain: 0.055, cutoff: 760, attack: 0.16, release: 0.25, detune: 4, voices: 2, vibCents: 4, vibDelay: 0.2, wet: 0.32, sub: 0.5 });
  }
  // 大提琴对位旋律（四分音符流动）
  for (const [dt, m] of [[0.5, 57], [1.0, 59], [1.5, 57], [2.5, 59], [3.0, 55], [3.5, 54], [4.0, 55], [4.5, 59], [5.0, 57], [5.5, 54]]) {
    V.bowedString(ctx, buses, t0 + dt, m, 0.42, { gain: 0.036, cutoff: 1200, attack: 0.06, release: 0.2, detune: 4, voices: 2, vibCents: 5, wet: 0.32, sub: 0.4 });
  }
  // 高光：星光般的竖琴泛音闪烁 + 轻柔定音鼓滚奏 + 和声涌起
  X.sparkle(ctx, buses, t0 + 3.0, [86, 90, 93, 98, 102, 98, 93, 90], { gain: 0.032, step: 0.055, decay: 0.85, wet: 0.44 });
  D.timpani(ctx, buses, t0 + 3.0, 38, { gain: 0.18, decay: 1.4, wet: 0.35 });
  X.noiseSweep(ctx, buses, t0 + 2.65, 0.9, { gain: 0.02, f0: 1200, f1: 4200, q: 0.8, peakAt: 0.45, attack: 0.3, wet: 0.4 });
}

// ---------------------------------------------------------------------------
// 13 蒙克《呐喊》：紧绷不安的弦乐震音，第 2 小节被吓瞬间（cue.scream.peak）走调尖叫
// ---------------------------------------------------------------------------
function arrangeScream(ctx, buses, t0, cues) {
  const sc = cues.scream;
  // 持续低音震音
  V.bowedString(ctx, buses, t0, 38, 5.9, { gain: 0.05, attack: 0.15, release: 0.15, cutoff: 600, tremHz: 11, tremDepth: 0.75, vibCents: 0, wet: 0.24, sub: 0.5 });
  // 小调化和声震音：Dm | Bb → Gm | Gm → Dm
  const minorSegs = [
    { t: 0, len: 2, tones: [50, 53, 57] },
    { t: 2, len: 1, tones: [46, 50, 53] },
    { t: 3, len: 2, tones: [43, 50, 55] },
    { t: 5, len: 1, tones: [50, 53, 57] },
  ];
  for (const seg of minorSegs) {
    seg.tones.forEach((m, i) => {
      V.bowedString(ctx, buses, t0 + seg.t, m, seg.len * 0.93, {
        gain: 0.047 - i * 0.004, attack: 0.07, release: 0.08, cutoff: 1500, tremHz: 12.5, tremDepth: 0.72,
        detune: 9, voices: 2, vibCents: 4, wet: 0.26, sub: 0.4, pan: (i - 1) * 0.25,
      });
    });
  }
  // 高音弦乐震音旋律（小调化），在尖叫窗口 [peak, end) 让位给走调弓弦簇
  for (const ev of THEME3) {
    const abs = t0 + ev.t;
    if (abs >= sc.peak - 1e-6 && abs < sc.end - 1e-6) continue;
    const m = minorize(ev.midi);
    V.bowedString(ctx, buses, abs, m, ev.dur * 0.94, {
      gain: 0.062, attack: 0.04, release: 0.12, cutoff: 2700, tremHz: 13.5, tremDepth: 0.6,
      detune: 8, voices: 2, vibHz: 5.8, vibCents: 10, wet: 0.3, pan: -0.06, sub: 0.2,
    });
    V.bowedString(ctx, buses, abs, m - 12, ev.dur * 0.9, {
      gain: 0.028, attack: 0.04, release: 0.1, cutoff: 1400, tremHz: 13.5, tremDepth: 0.55,
      detune: 6, voices: 2, vibCents: 6, wet: 0.28, pan: 0.16, sub: 0.3,
    });
  }
  // 79.6 → 80.0 的紧张上行噪声
  X.noiseSweep(ctx, buses, sc.start, sc.peak - sc.start, { gain: 0.036, f0: 800, f1: 4200, q: 1.6, attack: 0.45, peakAt: 0.97, wet: 0.3 });
  // 80.0 强拍：走调弦乐簇爆发，持续到 80.8
  X.screamCluster(ctx, buses, sc.peak, { dur: sc.end - sc.peak, gain: 0.13 });
  // 尖叫后的短暂下滑（惊魂未定），在 81.0 下一小节回归
  V.bowedString(ctx, buses, sc.end - 0.02, 82, 0.2, { gain: 0.05, attack: 0.02, release: 0.18, cutoff: 2600, glide: -7, vibCents: 18, tremHz: 15, tremDepth: 0.6, wet: 0.32, pan: 0.2 });
  // 定音鼓重音
  D.timpani(ctx, buses, t0, 38, { gain: 0.22, decay: 1.1, wet: 0.3 });
  D.timpani(ctx, buses, t0 + 2.0, 38, { gain: 0.16, decay: 0.9, wet: 0.3 });
  D.timpani(ctx, buses, t0 + 4.0, 38, { gain: 0.2, decay: 1.0, wet: 0.3 });
  D.timpani(ctx, buses, sc.peak, 38, { gain: 0.3, decay: 1.2, wet: 0.3 });
  void t0;
}

// ---------------------------------------------------------------------------
// 14 包豪斯几何现代主义：清脆木琴 + 极简爵士切分；2.0–2.8 拆解散布，3.0 强拍吸附
// ---------------------------------------------------------------------------
function arrangeBauhaus(ctx, buses, t0, cues) {
  const bh = cues.bauhaus;
  // 木琴主题（拆解窗口 [breakStart, snap) 让位给「零件飞散」）
  for (const ev of THEME3) {
    const abs = t0 + ev.t;
    if (abs >= bh.breakStart - 1e-6 && abs < bh.snap - 1e-6) continue;
    V.xylophone(ctx, buses, abs, ev.midi, { gain: ev.len >= 2 ? 0.155 : 0.17, decay: ev.len >= 2 ? 0.55 : 0.4, pan: -0.08, wet: 0.22 });
    if (ev.slot % 8 === 0) V.xylophone(ctx, buses, abs, ev.midi - 12, { gain: 0.075, decay: 0.5, pan: 0.18, wet: 0.2 });
  }
  // 行走低音：四分音符（拆解窗口停奏）
  const walking = [38, 42, 45, 47, 47, 50, 54, 43, 43, 47, 38, 45];
  walking.forEach((m, i) => {
    const abs = t0 + i * 0.5;
    if (abs >= bh.breakStart - 1e-6 && abs < bh.snap - 1e-6) return;
    V.pizzBass(ctx, buses, abs, m, { gain: i % 4 === 0 ? 0.17 : 0.145, decay: 0.34, cutoff: 820, pan: 0.02 });
  });
  // 极简爵士鼓：带轻 swing 的踩镲、边击、软底鼓
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    for (let k = 0; k < 8; k += 1) {
      const abs = b + k * E + (k % 2 ? 0.036 : 0);
      if (abs >= bh.breakStart - 1e-6 && abs < bh.snap - 1e-6) continue;
      D.hat(ctx, buses, abs, { gain: k % 2 ? 0.026 : 0.036, pan: 0.2 });
    }
    for (const [o, g] of [[0.5, 0.06], [1.5, 0.07]]) {
      const abs = b + o;
      if (abs >= bh.breakStart - 1e-6 && abs < bh.snap - 1e-6) continue;
      D.rim(ctx, buses, abs, { gain: g, pan: -0.2 });
      D.snare(ctx, buses, abs, { gain: 0.032, decay: 0.08, tone: 0.15, pan: 0.05 });
    }
    for (const [o, g] of [[0, 0.16], [1.5, 0.1]]) {
      const abs = b + o;
      if (abs >= bh.breakStart - 1e-6 && abs < bh.snap - 1e-6) continue;
      D.kick(ctx, buses, abs, { gain: g, f0: 95, f1: 50, dur: 0.2, click: 0.12 });
    }
  }
  // 拆解：木琴零件四散（音块跳来跳去，逐渐变轻、变稀）
  const scatter = [86, 78, 90, 74, 83, 71, 88, 81, 95, 83, 76, 88];
  for (let i = 0; i < scatter.length; i += 1) {
    const u = i / (scatter.length - 1);
    const abs = bh.breakStart + u * (bh.breakEnd - bh.breakStart - 0.05);
    V.xylophone(ctx, buses, abs, scatter[i], { gain: 0.11 - u * 0.055, decay: 0.24, pan: (i % 2 ? 1 : -1) * (0.25 + u * 0.25), wet: 0.24 });
    if (i % 2 === 0) D.woodblock(ctx, buses, abs + 0.03, { gain: 0.045 + u * 0.015, pitch: 900 + i * 45, pan: 0.3 - u * 0.3 });
  }
  // 拆解结束 → 吸附前的一拍：渐强滚点
  for (let k = 0; k < 3; k += 1) D.woodblock(ctx, buses, bh.breakEnd + 0.02 + k * 0.052, { gain: 0.04 + k * 0.014, pitch: 1250 + k * 90, pan: -0.1 });
  // 3.0 强拍：木琴上行刮奏「吸附」，精准落回强拍和弦 + 低音 + 木块
  const snapAbs = bh.snap;
  [74, 78, 81, 83, 86, 90, 93].forEach((m, i) => {
    V.xylophone(ctx, buses, snapAbs - 0.075 + i * 0.011, m, { gain: 0.075, decay: 0.2, pan: 0.1 - i * 0.03, wet: 0.22 });
  });
  [74, 81, 86].forEach((m) => V.xylophone(ctx, buses, snapAbs, m, { gain: 0.11, decay: 0.5, pan: 0.05, wet: 0.22 }));
  D.woodblock(ctx, buses, snapAbs, { gain: 0.1, pitch: 1320, pan: -0.15 });
  D.hat(ctx, buses, snapAbs, { gain: 0.05, open: true, pan: 0.2 });
  V.pizzBass(ctx, buses, snapAbs, 38, { gain: 0.19, decay: 0.4, cutoff: 820 });
  void t0;
}

// ---------------------------------------------------------------------------
// 15 《诺斯费拉图》：默片急促钢琴 + 阴沉教堂管风琴（D 小调化）
// ---------------------------------------------------------------------------
function arrangeNosferatu(ctx, buses, t0) {
  const organSegs = [
    { t: 0, len: 2, root: 38, tones: [50, 53, 57] },
    { t: 2, len: 1, root: 34, tones: [46, 50, 53] },
    { t: 3, len: 2, root: 43, tones: [43, 50, 55] },
    { t: 5, len: 1, root: 38, tones: [50, 53, 57] },
  ];
  for (const seg of organSegs) {
    V.churchOrgan(ctx, buses, t0 + seg.t, seg.root, seg.len * 0.96, { gain: 0.11, cutoff: 1600, attack: 0.06, release: 0.18, wet: 0.36 });
    seg.tones.forEach((m, i) => V.churchOrgan(ctx, buses, t0 + seg.t, m, seg.len * 0.96, {
      gain: 0.052, cutoff: 2100, attack: 0.07, release: 0.2, wet: 0.36, pan: (i - 1) * 0.18,
    }));
  }
  // 钢琴左手：快速分解和弦八分音符（断奏）
  const lh = [
    [50, 53, 57, 62, 57, 53, 57, 62],
    [46, 50, 53, 58, 53, 50, 53, 58],
    [43, 50, 55, 58, 55, 50, 55, 58],
  ];
  for (let bar = 0; bar < 3; bar += 1) {
    for (let k = 0; k < 8; k += 1) {
      V.piano(ctx, buses, t0 + bar * 2 + k * E, lh[bar][k], 0.1, { gain: 0.062, ring: 0.42, bright: 0.82, pan: -0.16, wet: 0.2 });
    }
  }
  // 钢琴右手：小调化主题八度齐奏（顿音）
  for (const ev of THEME3) {
    const m = minorize(ev.midi);
    V.piano(ctx, buses, t0 + ev.t, m, ev.dur, { gain: 0.104, ring: 0.62, pan: 0.12, wet: 0.24, bright: 1.1 });
    V.piano(ctx, buses, t0 + ev.t, m - 12, ev.dur, { gain: 0.054, ring: 0.55, pan: 0.04, wet: 0.22, bright: 0.9 });
  }
  // 定音鼓重音
  D.timpani(ctx, buses, t0, 38, { gain: 0.2, decay: 1.0, wet: 0.3 });
  D.timpani(ctx, buses, t0 + 2.0, 34, { gain: 0.15, decay: 0.9, wet: 0.3 });
  D.timpani(ctx, buses, t0 + 4.0, 43, { gain: 0.16, decay: 0.9, wet: 0.3 });
  // 高光（local 3.0）：减和弦惊悚重击 + 管风琴骤鸣
  [50, 53, 56, 59, 62].forEach((m, i) => V.churchOrgan(ctx, buses, t0 + 3.0, m, 0.65, { gain: 0.04, cutoff: 2400, attack: 0.02, release: 0.25, wet: 0.4, pan: (i - 2) * 0.12 }));
  [50, 53, 56, 62].forEach((m) => V.piano(ctx, buses, t0 + 3.0, m, 0.4, { gain: 0.07, ring: 0.85, pan: 0.2, wet: 0.24 }));
  V.bowedString(ctx, buses, t0, 38, 5.95, { gain: 0.03, attack: 0.3, cutoff: 520, tremHz: 10, tremDepth: 0.5, vibCents: 0, wet: 0.26, sub: 0.5 });
}

// ---------------------------------------------------------------------------
// 16 示波器矢量图：正弦波蜂鸣 + 电子管低频嗡嗡；cue.oscKnob 窗口内音高与调制随李萨如扭曲
// ---------------------------------------------------------------------------
function arrangeOscilloscope(ctx, buses, t0, cues) {
  const knob = cues.oscKnob;
  // 电子管 50 Hz 嗡鸣与泛音（窗口调度时：窗口须与 [t0, t0+5.97) 相交；中段起播则从窗口起点接入）
  const humEnd = t0 + 5.97;
  const humWindow = buses.window;
  const humStartsHere = !humWindow || (humWindow.start <= t0 && t0 < humWindow.end)
    || (buses.windowFirst && humWindow.start > t0 && humWindow.start < humEnd);
  if (humStartsHere) {
    const humStart = Math.max(t0, humWindow ? humWindow.start : t0);
    const humDur = humEnd - humStart;
    const hum = ctx.createGain();
    hum.gain.value = 1;
    connectOut(ctx, buses, hum, { start: humStart, bus: 'music', wet: 0.08, pan: 0, end: t0 + 6.05 });
    const wobble = ctx.createGain();
    wobble.gain.value = 0.82;
    wobble.connect(hum);
    const wobbleLfo = ctx.createOscillator();
    wobbleLfo.type = 'sine';
    wobbleLfo.frequency.value = 0.37;
    const wobbleGain = ctx.createGain();
    wobbleGain.gain.value = 0.18;
    wobbleLfo.connect(wobbleGain);
    wobbleGain.connect(wobble.gain);
    wobbleLfo.start(humStart);
    wobbleLfo.stop(humEnd + 0.02);
    for (const [freq, g] of [[50, 0.032], [100, 0.015], [150, 0.007], [200, 0.003]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gn = ctx.createGain();
      const atk = Math.min(0.15, humDur * 0.25);
      const tailLen = Math.min(0.17, humDur * 0.2);
      gn.gain.setValueAtTime(0.0001, humStart);
      gn.gain.linearRampToValueAtTime(g, humStart + atk);
      if (humEnd - tailLen > humStart + atk) gn.gain.setValueAtTime(g, humEnd - tailLen);
      gn.gain.linearRampToValueAtTime(0.0001, humEnd);
      osc.connect(gn);
      gn.connect(wobble);
      osc.start(humStart);
      osc.stop(humEnd + 0.04);
    }
  }
  // 主题：local < 3.0 的正常蜂鸣
  for (const ev of THEME3) {
    if (ev.t >= 3.0 - 1e-6) continue;
    S.sineBeep(ctx, buses, t0 + ev.t, ev.midi, ev.dur * 0.84, { gain: 0.115, pan: 0.05, wet: 0.24, echo: 0.26 });
  }
  // 旋钮拧错窗口：李萨如扭曲音
  S.warpedBeep(ctx, buses, knob.start, knob.restore - knob.start, { gain: 0.105, baseMidi: 74, wet: 0.24 });
  // 拧回瞬间：清亮的回升「叮—」正弦，落回原形（仅当当前调度窗口包含该时刻）
  const restoreVisible = !buses.window || (knob.restore >= buses.window.start - 1e-6 && knob.restore < buses.window.end - 1e-6);
  if (restoreVisible) {
    const restoreOsc = ctx.createOscillator();
    restoreOsc.type = 'sine';
    restoreOsc.frequency.setValueAtTime(660, knob.restore);
    restoreOsc.frequency.exponentialRampToValueAtTime(1320, knob.restore + 0.085);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.0001, knob.restore);
    rg.gain.linearRampToValueAtTime(0.08, knob.restore + 0.006);
    rg.gain.exponentialRampToValueAtTime(0.0001, knob.restore + 0.22);
    const rgOut = ctx.createGain();
    rgOut.gain.value = 1;
    restoreOsc.connect(rg);
    rg.connect(rgOut);
    connectOut(ctx, buses, rgOut, { start: knob.restore, bus: 'fx', wet: 0.22, pan: 0.1, end: knob.restore + 0.3 });
    restoreOsc.start(knob.restore);
    restoreOsc.stop(knob.restore + 0.25);
  }
  // 回到第 3 小节（local 4.0 起）的正常蜂鸣
  for (const ev of THEME3) {
    if (ev.t < 4.0 - 1e-6) continue;
    S.sineBeep(ctx, buses, t0 + ev.t, ev.midi, ev.dur * 0.84, { gain: 0.115, pan: 0.05, wet: 0.24, echo: 0.26 });
  }
  // 微微的 CRT 扫描底噪
  X.windSwell(ctx, buses, t0, 5.9, { gain: 0.008, f0: 2200, f1: 2600, color: 'white', seed: 471, peakAt: 0.5 });
  void t0;
}

// ---------------------------------------------------------------------------
// 17 8-bit 复古像素游戏：两个方波 + 一个三角波 + 一个噪声通道；原创金币 / 1UP 音效
// ---------------------------------------------------------------------------
function arrangePixel(ctx, buses, t0, cues) {
  const pk = cues.pixel;
  const inSfx = (abs) => abs >= pk.jump - 1e-6 && abs < pk.land + 0.05;
  // 方波 I：主旋律
  for (const ev of THEME3) {
    const abs = t0 + ev.t;
    S.chipNote(ctx, buses, abs, ev.midi, ev.dur * 0.92, { duty: 0.25, gain: inSfx(abs) ? 0.034 : 0.062, pan: 0.02, wet: 0.05, gate: 0.88 });
  }
  // 方波 II：分解和弦 16 分音符
  const arpIdx = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 3];
  for (let k = 0; k < 48; k += 1) {
    const tt = k * E / 2;
    const abs = t0 + tt;
    if (inSfx(abs)) continue;
    const seg = chordAt(tt);
    const m = seg.tones[arpIdx[k % 16] % 4] + 12;
    S.chipNote(ctx, buses, abs + 0.004, m, 0.105, { duty: 0.125, gain: 0.027, pan: -0.24, wet: 0.04, gate: 0.8 });
  }
  // 三角波：低音（根音 / 高八度交替）
  for (let k = 0; k < 24; k += 1) {
    const tt = k * E;
    const seg = chordAt(tt);
    const m = seg.bass + 12 + (k % 2 ? 12 : 0);
    S.chipBass(ctx, buses, t0 + tt, m, 0.22, { gain: 0.09 });
  }
  // 噪声通道：底鼓（低通噪声）/ 军鼓 / 踩镲
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    for (let e = 0; e < 8; e += 1) {
      const abs = b + e * E;
      if (inSfx(abs)) continue;
      S.chipNoise(ctx, buses, abs, { gain: e % 2 ? 0.022 : 0.03, dur: 0.028, type: 'highpass', freq: 5200, q: 0.8, seed: 601 + e });
    }
    for (const o of [0.5, 1.5]) {
      const abs = b + o;
      if (inSfx(abs)) continue;
      S.chipNoise(ctx, buses, abs, { gain: 0.068, dur: 0.085, type: 'bandpass', freq: 1900, q: 0.7, seed: 611 });
      S.chipNoise(ctx, buses, abs, { gain: 0.034, dur: 0.045, type: 'highpass', freq: 4500, q: 0.7, seed: 612 });
    }
    for (const o of [0, 1.0]) {
      const abs = b + o;
      if (inSfx(abs)) continue;
      S.chipNoise(ctx, buses, abs, { gain: 0.085, dur: 0.075, type: 'lowpass', freq: 190, q: 0.8, seed: 613 });
      if (!buses.window || (abs >= buses.window.start - 1e-6 && abs < buses.window.end - 1e-6)) {
        const thud = ctx.createOscillator();
        thud.type = 'triangle';
        thud.frequency.setValueAtTime(150, abs);
        thud.frequency.exponentialRampToValueAtTime(52, abs + 0.09);
        const tg = ctx.createGain();
        tg.gain.setValueAtTime(0.0001, abs);
        tg.gain.linearRampToValueAtTime(0.09, abs + 0.004);
        tg.gain.exponentialRampToValueAtTime(0.0001, abs + 0.12);
        const tout = ctx.createGain();
        tout.gain.value = 1;
        thud.connect(tg);
        tg.connect(tout);
        connectOut(ctx, buses, tout, { start: abs, bus: 'perc', wet: 0.03, end: abs + 0.2 });
        thud.start(abs);
        thud.stop(abs + 0.15);
      }
    }
  }
  // 原创 8-bit 音效：跳跃（上扫）、吃金币（A5→D6→F#6 三连上行）、1UP（D 大调五声七连上行）、落地尘土
  S.chipSweep(ctx, buses, pk.jump, { gain: 0.075, duty: 0.25, f0: 330, f1: 990, dur: 0.14, bus: 'fx' });
  const coinNotes = [[81, 0.0, 0.05], [86, 0.05, 0.05], [90, 0.1, 0.24]];
  for (const [m, off, d] of coinNotes) {
    S.chipNote(ctx, buses, pk.coin + off, m, d, { duty: 0.25, gain: 0.085, pan: 0.1, wet: 0.06 });
    S.chipNote(ctx, buses, pk.coin + off, m - 12, d, { duty: 0.5, gain: 0.03, pan: -0.1, wet: 0.06 });
  }
  const oneUp = [74, 78, 81, 86, 90, 93, 98];
  oneUp.forEach((m, i) => {
    const ts = pk.oneUp + i * 0.044;
    S.chipNote(ctx, buses, ts, m, i === oneUp.length - 1 ? 0.28 : 0.052, { duty: 0.25, gain: 0.088, pan: 0.06, wet: 0.08 });
    S.chipNote(ctx, buses, ts, m - 12, i === oneUp.length - 1 ? 0.24 : 0.046, { duty: 0.5, gain: 0.032, pan: -0.16, wet: 0.06 });
  });
  S.chipNoise(ctx, buses, pk.oneUp + oneUp.length * 0.044, { gain: 0.04, dur: 0.2, type: 'highpass', freq: 6500, q: 0.8, seed: 621, bus: 'fx' });
  S.chipDust(ctx, buses, pk.land, { gain: 0.055 });
  S.chipNoise(ctx, buses, pk.land, { gain: 0.07, dur: 0.09, type: 'lowpass', freq: 210, q: 0.8, seed: 622, bus: 'fx' });
  S.chipNoise(ctx, buses, pk.land + 0.07, { gain: 0.028, dur: 0.12, type: 'bandpass', freq: 1600, q: 0.9, seed: 623, bus: 'fx' });
  void t0;
}

// ---------------------------------------------------------------------------
// 18 早期聊天窗口：早期 MIDI 铃声风格；原创虚构消息提示音当作打击乐；强拍窗口抖动
// ---------------------------------------------------------------------------
function shakeRattle(ctx, buses, t, dur) {
  const out = ctx.createGain();
  out.gain.value = 1;
connectOut(ctx, buses, out, { start: t, bus: 'fx', wet: 0.16, pan: 0.08, end: t + dur + 0.08 });
  for (const [freq, q, gain, seed] of [[1350, 1.6, 0.085, 511], [2900, 1.8, 0.05, 512]]) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, { color: 'white', seed });
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    const cycles = Math.round(dur * 17);
    for (let i = 0; i < cycles; i += 1) {
      const a = t + (i / cycles) * dur;
      const level = gain * (1 - (i / cycles) * 0.35);
      g.gain.setValueAtTime(level, a);
      g.gain.linearRampToValueAtTime(level * 0.08, a + (dur / cycles) * 0.55);
    }
    g.gain.setValueAtTime(0.0001, t + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(t, 0.31);
    src.stop(t + dur + 0.02);
  }
  // 叮咚乱跳的短音（窗口被摇得消息乱飞）
  const pips = [98, 93, 98, 90, 98, 93, 98, 95, 98, 93, 98, 90];
  pips.forEach((m, i) => S.likeDing(ctx, buses, t + i * (dur / pips.length), m, { gain: 0.058, pan: i % 2 ? 0.5 : -0.4, wet: 0.12 }));
}

function arrangeChat(ctx, buses, t0, cues) {
  const sh = cues.chatShake;
  const inShake = (abs) => abs >= sh.start - 1e-6 && abs < sh.end + 0.04;
  // MIDI 铃声主旋律
  for (const ev of THEME3) {
    const abs = t0 + ev.t;
    if (inShake(abs)) continue;
    S.midiBell(ctx, buses, abs, ev.midi, ev.dur, { gain: 0.08, decay: ev.len >= 2 ? 0.62 : 0.4, pan: 0.06, wet: 0.28 });
  }
  // 轻巧的 MIDI 铃声分解八分音符
  for (let k = 0; k < 24; k += 1) {
    const tt = k * E;
    const abs = t0 + tt;
    if (inShake(abs)) continue;
    const seg = chordAt(tt);
    S.midiBell(ctx, buses, abs, seg.tones[k % 4] + 12, 0.2, { gain: 0.02, decay: 0.22, pan: -0.32, wet: 0.26 });
  }
  // 低音
  for (let k = 0; k < 12; k += 1) {
    const tt = k * 0.5;
    const abs = t0 + tt;
    if (inShake(abs)) continue;
    S.bassSynth(ctx, buses, abs, chordAt(tt).bass + 12, 0.34, { gain: 0.095, cutoff: 420, wet: 0.06 });
  }
  // 原创消息提示音当打击乐 + 轻底鼓
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    for (const [o, type, gain, pan] of [
      [0.0, 'pop', 0.05, 0.0], [0.5, 'pop', 0.046, -0.08], [1.0, 'pop', 0.05, 0.04], [1.5, 'pop', 0.048, -0.04],
      [0.25, 'tick', 0.032, 0.3], [0.75, 'tick', 0.03, -0.3], [1.25, 'tick', 0.032, 0.3], [1.75, 'tick', 0.03, -0.3],
      [1.75, 'in', 0.034, 0.24],
    ]) {
      const abs = b + o;
      if (inShake(abs)) continue;
      S.messagePip(ctx, buses, abs, { type, gain, pan, wet: 0.18 });
    }
    for (const o of [0, 1.0]) {
      const abs = b + o;
      if (inShake(abs)) continue;
      D.kick(ctx, buses, abs, { gain: 0.13, f0: 90, f1: 50, dur: 0.18, click: 0.1, wet: 0.04 });
    }
  }
  // 高光：窗口抖动 0.45 s —— 18 Hz 噪声震颤 + 跳音 + 重拍
  D.kick(ctx, buses, sh.start, { gain: 0.25, f0: 96, f1: 48, dur: 0.22 });
  D.snare(ctx, buses, sh.start, { gain: 0.115, decay: 0.12 });
  if (!buses.window || (sh.start >= buses.window.start - 1e-6 && sh.start < buses.window.end - 1e-6)) {
    shakeRattle(ctx, buses, sh.start, sh.end - sh.start);
  }
  S.messagePip(ctx, buses, sh.end, { type: 'alert', gain: 0.045, pan: 0.1, wet: 0.2 });
  // 收尾：一句「对方正在输入…」的轻响
  for (let k = 0; k < 3; k += 1) S.messagePip(ctx, buses, t0 + 5.82 + k * 0.045, { type: 'tick', gain: 0.025, pan: 0.26, wet: 0.16 });
}

// ---------------------------------------------------------------------------
// 20 竖屏短视频：短促抓耳的现代流行节拍 + 轻快点赞交互音
// ---------------------------------------------------------------------------
function arrangeShortvideo(ctx, buses, t0) {
  for (let bar = 0; bar < 3; bar += 1) {
    const b = t0 + bar * 2;
    for (const [o, g] of [[0, 0.34], [0.5, 0.28], [1.0, 0.34], [1.5, 0.29]]) {
      D.kick(ctx, buses, b + o, { gain: g, f0: 120, f1: 48, dur: 0.27, click: 0.24 });
    }
    D.clap(ctx, buses, b + 0.5, { gain: 0.145 });
    D.clap(ctx, buses, b + 1.5, { gain: 0.155 });
    D.snare(ctx, buses, b + 0.5, { gain: 0.055, decay: 0.12 });
    D.snare(ctx, buses, b + 1.5, { gain: 0.06, decay: 0.12 });
    for (let k = 0; k < 16; k += 1) {
      D.hat(ctx, buses, b + k * E / 2, { gain: k % 4 === 2 ? 0.046 : 0.026, open: k % 8 === 6, pan: 0.22 });
    }
    for (let k = 0; k < 8; k += 1) {
      const tt = k * E;
      const seg = chordAt(tt);
      const m = seg.bass + (k % 4 === 2 ? 12 : k % 4 === 3 ? 7 : 0);
      S.bassSynth(ctx, buses, b + tt, m, 0.21, { gain: 0.115, cutoff: 540, wet: 0.05 });
    }
    // 甜美的合成器拨弦和弦（后半拍切分）
    for (const o of [0.25, 0.75, 1.25, 1.75]) {
      const seg = chordAt(bar * 2 + o);
      seg.tones.slice(1).forEach((m, i) => {
        S.synthPulse(ctx, buses, b + o + i * 0.006, m + 12, 0.17, { gain: 0.024, cutoffStart: 4200, cutoffEnd: 900, pan: (i - 1) * 0.28, wet: 0.26, q: 1.4 });
      });
    }
  }
  // 主旋律：明亮流行合成器 + 八度钟琴闪烁
  for (const ev of THEME3) {
    S.popLead(ctx, buses, t0 + ev.t, ev.midi, ev.dur * 0.92, { gain: 0.074, pan: 0.05, cutoff: 3600 });
    S.midiBell(ctx, buses, t0 + ev.t, ev.midi + 12, ev.dur, { gain: 0.022, decay: 0.3, pan: 0.22, wet: 0.26 });
  }
  // 点赞交互音：短促上行的原创「叮」
  const likes = [
    [0.75, 86], [1.25, 90], [1.75, 93], [2.25, 86], [2.75, 90],
    [3.0, 98], [3.04, 93], [3.08, 98], [3.75, 90], [4.25, 93], [4.75, 86], [5.25, 90], [5.75, 93],
  ];
  for (const [dt, m] of likes) S.likeDing(ctx, buses, t0 + dt, m, { gain: 0.05, pan: 0.3, wet: 0.3 });
  // 强拍：镲片闪光 + 和弦重音 + 点赞连击
  D.kick(ctx, buses, t0 + 3.0, { gain: 0.36, f0: 120, f1: 46, dur: 0.3 });
  S.chipNoise(ctx, buses, t0 + 3.0, { gain: 0.05, dur: 0.55, type: 'highpass', freq: 4500, q: 0.8, seed: 641, bus: 'perc', wet: 0.12, pan: 0.12 });
  [62, 66, 69, 74].forEach((m, i) => S.popLead(ctx, buses, t0 + 3.0 + i * 0.008, m + 12, 0.4, { gain: 0.045, pan: (i - 1.5) * 0.25, wet: 0.3 }));
  X.sparkle(ctx, buses, t0 + 3.0, [98, 102, 105], { gain: 0.028, step: 0.04, decay: 0.5, wet: 0.34 });
  // 收尾鼓花
  D.snare(ctx, buses, t0 + 5.75, { gain: 0.045, decay: 0.07 });
  D.snare(ctx, buses, t0 + 5.875, { gain: 0.06, decay: 0.07 });
  D.snare(ctx, buses, t0 + 5.94, { gain: 0.07, decay: 0.08 });
  D.clap(ctx, buses, t0 + 5.94, { gain: 0.07 });
}

// ---------------------------------------------------------------------------
// 21 现代极简 SVG 矢量与代码线框：现代合成器脉冲叠合干净钢琴；4.5 后丝滑成稿
// ---------------------------------------------------------------------------
function arrangeSvg(ctx, buses, t0) {
  for (const ev of THEME3) {
    V.piano(ctx, buses, t0 + ev.t, ev.midi, ev.dur, { gain: 0.112, ring: 1.05, bright: 1.15, tone: 6000, pan: 0.05, wet: 0.28 });
  }
  // 合成器脉冲：16 分琶音，滤波器逐步打开（像代码一行行写出）
  const arpIdx = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 4, 3, 2, 1];
  for (let bar = 0; bar < 3; bar += 1) {
    for (let k = 0; k < 16; k += 1) {
      const tt = bar * 2 + k * E / 2;
      const seg = chordAt(tt);
      const tones = [seg.tones[0], seg.tones[1], seg.tones[2], seg.tones[3], seg.tones[1] + 12];
      const progress = tt / 6;
      S.synthPulse(ctx, buses, t0 + tt, tones[arpIdx[k]], 0.115, {
        gain: 0.028 + progress * 0.012, cutoffStart: 1100 + progress * 4300, cutoffEnd: 380 + progress * 320,
        q: 2.4, pan: k % 2 ? 0.28 : -0.28, wet: 0.26,
      });
    }
  }
  // 极简心跳般的地板脉冲
  for (let bar = 0; bar < 3; bar += 1) {
    for (let q = 0; q < 4; q += 1) {
      D.kick(ctx, buses, t0 + bar * 2 + q * 0.5, { gain: q === 0 ? 0.125 : 0.08, f0: 90, f1: 46, dur: 0.22, click: 0.08, wet: 0.06 });
    }
  }
  for (let k = 0; k < 48; k += 1) {
    if (k % 4 === 2) D.hat(ctx, buses, t0 + k * E / 2, { gain: 0.017, pan: 0.26 });
  }
  for (let bar = 0; bar < 3; bar += 1) {
    for (let q = 0; q < 4; q += 1) {
      const tt = bar * 2 + q * 0.5;
      S.bassSynth(ctx, buses, t0 + tt, chordAt(tt).bass, 0.45, { gain: 0.082, cutoff: 360, wet: 0.05 });
    }
  }
  // local 4.5（全局 129.5）：丝滑成稿的暖色弦乐铺底 + 上行钢琴闪亮琶音 + 风铃
  for (const [m, g] of [[62, 0.04], [69, 0.032], [74, 0.028], [78, 0.022]]) {
    V.bowedString(ctx, buses, t0 + 4.5, m, 1.42, { gain: g, attack: 0.6, release: 0.25, cutoff: 2300, wet: 0.44, vibCents: 5, vibDelay: 0.3, detune: 6, sub: 0.2, pan: (m - 70) * 0.012 });
  }
  X.sparkle(ctx, buses, t0 + 4.5, [86, 90, 93, 98, 102, 105, 110], { gain: 0.03, step: 0.05, decay: 0.8, wet: 0.46 });
  [74, 78, 81, 86, 90, 93, 98, 102].forEach((m, k) => {
    V.piano(ctx, buses, t0 + 4.5 + k * 0.0625, m, 0.1, { gain: 0.036 + k * 0.005, bright: 1.2, pan: 0.15, wet: 0.34 });
  });
  // 送向尾声（131.0）的柔和上行噪声
  X.noiseSweep(ctx, buses, t0 + 5.1, 0.88, { gain: 0.03, f0: 900, f1: 5200, q: 1.2, peakAt: 0.85, attack: 0.5, wet: 0.36 });
}

// ---------------------------------------------------------------------------
// Outro（131–143）：所有年代的乐器齐奏主题，推镜渐弱，最后只剩一声车铃
// ---------------------------------------------------------------------------
function curveValueAt(points, t) {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i += 1) {
    if (t <= points[i][0]) {
      const [ta, va] = points[i - 1];
      const [tb, vb] = points[i];
      return ta === tb ? vb : va + (vb - va) * ((t - ta) / (tb - ta));
    }
  }
  return points[points.length - 1][1];
}

/**
 * 安全地写入一条分段线性增益曲线（时间为 ctx 时间域，可能因实时定位而为负）。
 * 全程早于 0 时直接取末值；跨过 0 时从 0 处的线性插值开始，避免 setValueAtTime 收到负时间。
 */
function applyGainCurve(param, points) {
  if (points[points.length - 1][0] <= 0) {
    param.value = points[points.length - 1][1];
    return;
  }
  param.setValueAtTime(curveValueAt(points, 0), 0);
  for (const [t, v] of points) {
    if (t > 0) param.linearRampToValueAtTime(v, t);
  }
}

function arrangeOutro(ctx, buses, t0, cues) {
  const out = cues.outro;
  // 渐弱自动化：推镜（133–135）开始渐弱，137、139、141 分步收束，142.0 前清零（最后车铃走 fx 总线不受影响）
  // 每个实时 epoch 只写一次曲线；若从中段起播（曲线为负时间），applyGainCurve 会从 0 处的插值接续。
  if (!buses.outroCurveApplied) {
    buses.outroCurveApplied = true;
    applyGainCurve(buses.music.gain, [
      [out.start, 1], [out.pushStart, 1], [out.pushEnd, 0.64], [out.commentAt, 0.58],
      [out.commentAt + 2, 0.5], [out.passStart, 0.4], [out.passStart + 0.8, 0.26], [out.passPeak + 0.03, 0.0001],
    ]);
    applyGainCurve(buses.perc.gain, [
      [out.start, 1], [out.pushStart, 1], [out.pushEnd, 0.55], [out.commentAt, 0.48],
      [out.commentAt + 2, 0.38], [out.passStart, 0.26], [out.passPeak, 0.0001],
    ]);
  }

  // 主题五小节：M1 M2 M3 M4 FINALE（139–141），随后 141.0–141.9 的空席位余韵
  const melody = THEME_OUTRO;
  const inMain = (ev) => ev.slot < 32; // 前 4 小节
  // 主奏：FM 萨克斯（前三小节与第 4 小节强奏，第 5 小节轻收）
  for (const ev of melody) {
    const abs = t0 + ev.t;
    P.fmSax(ctx, buses, abs, ev.midi, ev.dur * (ev.slot < 32 ? 0.94 : 0.9), { gain: ev.slot < 32 ? 0.07 : 0.052, pan: 0.06, wet: 0.34 });
  }
  // 竹笛：与主旋律同度加花
  for (const ev of melody) {
    if (ev.slot >= 32) continue;
    V.dizi(ctx, buses, t0 + ev.t, ev.midi, ev.dur * 0.86, { gain: 0.058, pan: 0.18, wet: 0.3 });
  }
  // 钢琴：主题（全部五小节）
  for (const ev of melody) {
    V.piano(ctx, buses, t0 + ev.t, ev.midi, ev.dur, { gain: ev.slot < 32 ? 0.09 : 0.075, ring: 0.95, bright: 1.08, tone: 5600, pan: -0.08, wet: 0.28 });
    if (ev.slot % 8 === 0 && ev.slot < 32) V.piano(ctx, buses, t0 + ev.t, ev.midi - 12, ev.dur, { gain: 0.05, ring: 0.9, bright: 0.9, pan: 0.06, wet: 0.26 });
  }
  // 当代合成器主音 + 8-bit 方波：轻声叠加前 4 小节
  for (const ev of melody) {
    if (ev.slot >= 32) continue;
    S.popLead(ctx, buses, t0 + ev.t, ev.midi, ev.dur * 0.88, { gain: 0.032, pan: -0.16, cutoff: 3000, wet: 0.24 });
    S.chipNote(ctx, buses, t0 + ev.t, ev.midi, ev.dur * 0.78, { duty: 0.125, gain: 0.018, pan: 0.28, wet: 0.06, gate: 0.85 });
  }
  // 弦乐铺底 + 管风琴：和声骨架（前 4 小节），第 5 小节柔和 D 大调持续
  for (let bar = 0; bar < 4; bar += 1) {
    for (let half = 0; half < 2; half += 1) {
      const tt = bar * 2 + half;
      const seg = chordAt(tt);
      const len = Math.min(1, seg.t + seg.len - tt);
      if (len <= 0) continue;
      seg.tones.slice(0, 3).forEach((m, i) => {
        V.bowedString(ctx, buses, t0 + tt, m + 12, len * 0.96, { gain: 0.033 - i * 0.003, attack: 0.12, release: 0.2, cutoff: 1900, wet: 0.3, vibCents: 5, detune: 6, sub: 0.25, pan: (i - 1) * 0.3, vibDelay: 0.15 });
      });
      V.churchOrgan(ctx, buses, t0 + tt, seg.bass, len * 0.96, { gain: 0.058, cutoff: 1400, attack: 0.06, release: 0.2, wet: 0.3 });
    }
  }
  for (const [m, g] of [[50, 0.036], [57, 0.03], [62, 0.028], [66, 0.024], [69, 0.02]]) {
    V.bowedString(ctx, buses, t0 + 8.0, m, 1.9, { gain: g, attack: 0.3, release: 0.35, cutoff: 1900, wet: 0.34, vibCents: 5, detune: 5, sub: 0.25 });
  }
  // 竖琴 / 琵琶 / 西塔琴 / 三味线的音色拼贴（前 4 小节）
  for (let bar = 0; bar < 4; bar += 1) {
    const b = bar * 2;
    for (let k = 0; k < 8; k += 1) {
      const tt = b + k * E;
      const seg = chordAt(tt);
      const tones = seg.tones;
      if (bar < 2) {
        P.harpPluck(ctx, buses, t0 + tt, tones[k % 4] + 12, { gain: 0.04, decay: 0.55, pan: k % 2 ? 0.28 : -0.28, wet: 0.3, bright: 1.05 });
      } else {
        P.pipaPluck(ctx, buses, t0 + tt, tones[k % 4] + 12, { gain: 0.033, decay: 0.2, pan: k % 2 ? 0.3 : -0.3, wet: 0.24, bright: 3400 });
      }
    }
    for (const o of [0.25, 0.75, 1.25, 1.75]) {
      const seg = chordAt(b + o);
      P.shamisenPluck(ctx, buses, t0 + b + o, seg.tones[(o * 4) % 4] + 12, { gain: 0.03, decay: 0.15, pan: -0.3, wet: 0.14 });
      if (o === 0.75 || o === 1.75) P.shamisenSlap(ctx, buses, t0 + b + o, { gain: 0.04 });
    }
    // 西塔琴：每拍一个长音/滑音
    for (let q = 0; q < 4; q += 1) {
      const tt = b + q * 0.5;
      const seg = chordAt(tt);
      P.sitarPluck(ctx, buses, t0 + tt, seg.tones[q % 4] + 12, { gain: 0.034, decay: 0.62, pan: 0.24, wet: 0.3, bendCents: -70, bendTime: 0.05 });
    }
  }
  // 木琴 / 甘美兰 / FM 电钢琴：闪亮的高音点缀
  for (let bar = 0; bar < 4; bar += 1) {
    const b = bar * 2;
    for (const [o, idx] of [[0.5, 3], [1.0, 2], [1.5, 3]]) {
      const seg = chordAt(b + o);
      V.xylophone(ctx, buses, t0 + b + o, seg.tones[idx] + 24, { gain: 0.045, decay: 0.4, pan: 0.28, wet: 0.24 });
      V.metallophone(ctx, buses, t0 + b + o + 0.02, seg.tones[idx] + 12, { gain: 0.03, decay: 0.8, pan: -0.3, wet: 0.3 });
    }
    for (const m of VAPOR_CHORDS[bar % 4].tones) {
      P.fmEP(ctx, buses, t0 + b, m - 8, 1.8, { gain: 0.021, pan: ((m % 5) - 2) * 0.1, wet: 0.34 });
    }
    D.kempul(ctx, buses, t0 + b, { gain: bar === 0 ? 0.1 : 0.075, base: 294, decay: 1.4, wet: 0.34 });
  }
  // 低音：流行合成器 + 拨奏低音
  for (let k = 0; k < 16; k += 1) {
    const tt = k * E;
    const seg = chordAt(tt);
    const m = seg.bass + (k % 2 ? 12 : 0);
    S.bassSynth(ctx, buses, t0 + tt, m, 0.21, { gain: 0.082, cutoff: 480, wet: 0.05 });
    if (k % 2 === 0) V.pizzBass(ctx, buses, t0 + tt, seg.bass + 12, { gain: 0.075, decay: 0.28, wet: 0.12 });
  }
  // 第 5 小节（139–141）：双手琶音收束，渐弱留白
  [62, 66, 69, 74, 78, 81, 86, 90].forEach((m, k) => {
    P.harpPluck(ctx, buses, t0 + 8.0 + k * E, m, { gain: 0.042, decay: 0.9, pan: k % 2 ? 0.25 : -0.25, wet: 0.34 });
  });
  // 第 6 小节（141–141.9）：长弦乐 + 稀疏钢琴，最后一拍前归寂
  for (const [m, g] of [[62, 0.036], [69, 0.03], [74, 0.026]]) {
    V.bowedString(ctx, buses, t0 + 10.0, m, 0.82, { gain: g, attack: 0.25, release: 0.22, cutoff: 2000, wet: 0.34, vibCents: 5, detune: 5, sub: 0.2 });
  }
  V.xiao(ctx, buses, t0 + 10.0, 74, 0.82, { gain: 0.05, pan: 0.1, wet: 0.46, vibCents: 10 });
  V.piano(ctx, buses, t0 + 10.0, 74, 0.8, { gain: 0.06, ring: 0.8, bright: 1.0, pan: 0.08, wet: 0.3 });
  // 鼓组：前 4 小节温柔齐奏（底鼓 / 拍手 / 踩镲 / 塔布拉 / 手鼓）
  for (let bar = 0; bar < 4; bar += 1) {
    const b = bar * 2;
    D.kick(ctx, buses, t0 + b, { gain: 0.17, f0: 110, f1: 48, dur: 0.26 });
    D.kick(ctx, buses, t0 + b + 1.0, { gain: 0.13, f0: 110, f1: 48, dur: 0.24 });
    D.clap(ctx, buses, t0 + b + 0.5, { gain: 0.075 });
    D.clap(ctx, buses, t0 + b + 1.5, { gain: 0.08 });
    for (let k = 0; k < 8; k += 1) D.hat(ctx, buses, t0 + b + k * E, { gain: k % 2 ? 0.022 : 0.028, pan: 0.24 });
    D.frameDrum(ctx, buses, t0 + b, { gain: 0.095, pan: -0.2 });
    D.frameDrum(ctx, buses, t0 + b + 0.75, { gain: 0.07, f0: 110, f1: 64, dur: 0.18, pan: -0.15 });
    D.tablaDha(ctx, buses, t0 + b + 0.25, { gain: 0.06 });
    D.tablaNa(ctx, buses, t0 + b + 0.75, { gain: 0.05 });
    D.tablaTin(ctx, buses, t0 + b + 1.25, { gain: 0.055 });
    D.tablaNa(ctx, buses, t0 + b + 1.75, { gain: 0.055 });
    D.woodblock(ctx, buses, t0 + b + 0.5, { gain: 0.035, pitch: 1150, pan: 0.24 });
    D.shaker(ctx, buses, t0 + b + 0.25, { gain: 0.02, freq: 5800, pan: -0.24 });
    D.shaker(ctx, buses, t0 + b + 1.25, { gain: 0.02, freq: 5800, pan: 0.24 });
  }
  // 尾声的大锣与定音鼓
  D.gong(ctx, buses, t0, { gain: 0.2, base: 58, decay: 4.5, wet: 0.42, splash: 0.45 });
  D.timpani(ctx, buses, t0, 38, { gain: 0.2, decay: 1.4, wet: 0.32 });
  D.timpani(ctx, buses, out.commentAt, 38, { gain: 0.13, decay: 1.0, wet: 0.3 });
  // 闪光灯：咔嚓照亮空椅
  for (const t of out.flashes) X.cameraFlash(ctx, buses, t, { gain: 0.085, pan: 0.06 });
  // 141.0–142.0：鹈鹕从席位后方一闪而过的风声
  X.whoosh(ctx, buses, out.passStart, 0.92, { gain: 0.032, f0: 500, f1: 2600, q: 1.1, peakAt: 0.85, attack: 0.35, wet: 0.28, pan: -0.1 });
}

// ---------------------------------------------------------------------------
// 全局层：22 个过框车铃、最后的车铃、链条律动、通电与蒸汽波
// ---------------------------------------------------------------------------
/**
 * 版块响度平衡（线性倍数，由整片渲染后逐版块 RMS 测量校准；在 connectOut 处按声部缩放）。
 * 目标：各版块 RMS 尽量接近 −22 dBFS，同时保持车铃 / 音效层的相对突出。
 */
export const SECTION_GAIN = Object.freeze({
  intro: 1.45, cave: 0.89, egypt: 2.05, han: 0.9, tang: 4.4, song: 0.83, qingming: 0.9, maya: 0.96,
  mughal: 3.17, bada: 0.78, wayang: 0.89, ukiyoe: 2.13, vangogh: 1.4, scream: 1.68, bauhaus: 2.03,
  nosferatu: 1.3, oscilloscope: 1.11, pixel: 1.23, chat: 1.35, vaporwave: 1, shortvideo: 0.78, svg: 1.08,
  outro: 0.94,
});

const CHAIN_LEVELS = {
  cave: 0.5, egypt: 0.62, han: 0.42, tang: 0.68, song: 0, qingming: 0.62, maya: 0.48, mughal: 0.48,
  bada: 0, wayang: 0.42, ukiyoe: 0.62, vangogh: 0.32, scream: 0.28, bauhaus: 0.48, nosferatu: 0.42,
  oscilloscope: 0.22, pixel: 0.42, chat: 0.42, vaporwave: 0, shortvideo: 0.52, svg: 0.36,
};

function scheduleGlobalLayers(ctx, buses, cues, delta = 0) {
  // 22 个过框时刻的清脆车铃（第 0 次击打精确落在时刻上；两击 / 三击连响）
  cues.bells.forEach((t, i) => {
    X.bikeBell(ctx, buses, t, {
      base: i % 2 === 0 ? 2414 : 2516,
      strikes: i % 3 === 0 ? 3 : 2,
      gain: 0.29,
      pan: i % 2 === 0 ? -0.12 : 0.16,
      wet: 0.26,
      decay: 1.02,
    });
  });
  // 链条声：每个版块 24 个八分音符，轻重交替
  for (const panel of PANELS) {
    const level = CHAIN_LEVELS[panel.id] || 0;
    if (!level) continue;
    for (let k = 0; k < 24; k += 1) {
      X.chainTick(ctx, buses, panel.start + delta + k * E, {
        gain: 0.021 * level * (k % 2 ? 0.68 : 1),
        pan: k % 4 === 0 ? 0.24 : -0.18,
        seed: 411 + ((panel.index * 24 + k) % 7),
      });
    }
  }
  for (let k = 0; k < 16; k += 1) {
    X.chainTick(ctx, buses, cues.outro.start + k * E, { gain: 0.014 * (k % 2 ? 0.7 : 1), pan: 0.2, seed: 411 + (k % 5) });
  }
  // 15→16 过框强拍「通电」
  X.electrifyZap(ctx, buses, cues.electrify.t, { gain: 0.115, pan: 0.15, wet: 0.24 });
  // Outro 最后一声车铃：单声长鸣，之后只剩它的余音到 143.0
  X.bikeBell(ctx, buses, cues.outroLastBell, {
    base: 2500, strikes: 1, gain: 0.34, decay: 1.55, pan: -0.06, wet: 0.3, flutter: 1.25,
  });
}

const ARRANGERS = {
  cave: arrangeCave,
  egypt: arrangeEgypt,
  han: arrangeHan,
  tang: arrangeTang,
  song: arrangeSong,
  qingming: arrangeQingming,
  maya: arrangeMaya,
  mughal: arrangeMughal,
  bada: arrangeBada,
  wayang: arrangeWayang,
  ukiyoe: arrangeUkiyoe,
  vangogh: arrangeVangogh,
  scream: arrangeScream,
  bauhaus: arrangeBauhaus,
  nosferatu: arrangeNosferatu,
  oscilloscope: arrangeOscilloscope,
  pixel: arrangePixel,
  chat: arrangeChat,
  shortvideo: arrangeShortvideo,
  svg: arrangeSvg,
};

/**
 * 把整份总谱调度到给定的（离线）AudioContext 上。
 * options.vaporSource 必须是 renderVaporSource(ctx.sampleRate) 的结果。
 */
// FILM_CUES 中不是「绝对时间」的数值字段：平移时必须原样保留。
// local 是版块内相对秒；duration 是时长；蒸汽波的 slowRate/loopCount/loopPeriod 是速率/次数/周期常量。
export const UNSHIFTED_CUE_KEYS = Object.freeze(['local', 'duration', 'slowRate', 'loopCount', 'loopPeriod']);

/**
 * 把 FILM_CUES 平移到 ctx 时间域（所有绝对时刻 + delta；local 与速率/次数/时长等常量不变）。
 * 注意不能盲目给每个数字加 delta：蒸汽波 cue 的 slowRate=0.7937 / loopCount=4 / loopPeriod=0.25
 * 被误加后会变成负数，导致实时 playbackRate 为负、循环次数为 0。
 */
export function shiftCues(cues, delta) {
  const keep = new Set(UNSHIFTED_CUE_KEYS);
  const walk = (value, key) => {
    if (typeof value === 'number') return keep.has(key) ? value : value + delta;
    if (Array.isArray(value)) return value.map((item) => walk(item, key));
    if (value && typeof value === 'object') {
      const out = {};
      for (const k of Object.keys(value)) out[k] = k === 'local' ? value[k] : walk(value[k], k);
      return out;
    }
    return value;
  };
  return walk(cues, null);
}

/**
 * 把总谱调度到给定的 AudioContext 上。
 *
 * - 离线整片渲染：不传 window / timeOffset，一次创建整片全部声部（配合 reaper 分段接入）。
 * - 实时窗口调度：传 window（全局秒，[start, end)）与 timeOffset（ctxTime = filmTime + timeOffset），
 *   只创建起始时间落在窗口内的声部；vaporPlan='full'|'mid' 控制蒸汽波段落的接入。
 *   window 会同步写到 buses.window（ctx 时间域），各声部函数在入口处检查并跳过窗口外的音符。
 */
export async function scheduleScore(ctx, buses, options = {}) {
  const delta = Number.isFinite(options.timeOffset) ? options.timeOffset : 0;
  const cues = delta !== 0 ? shiftCues(FILM_CUES, delta) : FILM_CUES;
  if (options.window) {
    buses.window = { start: options.window.start + delta, end: options.window.end + delta };
    buses.windowFirst = Boolean(options.firstWindow);
  } else {
    delete buses.window;
    buses.windowFirst = false;
  }
  buses.outputGain = SECTION_GAIN.intro ?? 1;
  arrangeIntro(ctx, buses, delta, cues);
  buses.outputGain = 1;
  for (const panel of PANELS) {
    if (panel.id === 'vaporwave') continue; // 第 19 版块由 scheduleVaporwave 单独调度（磁带五步规格）
    const fn = ARRANGERS[panel.id];
    if (!fn) throw new Error('缺少版块编曲：' + panel.id);
    buses.outputGain = SECTION_GAIN[panel.id] ?? 1;
    fn(ctx, buses, panel.start + delta, cues, panel);
    buses.outputGain = 1;
  }
  buses.outputGain = SECTION_GAIN.outro ?? 1;
  arrangeOutro(ctx, buses, OUTRO_START + delta, cues);
  buses.outputGain = 1;
  scheduleGlobalLayers(ctx, buses, cues, delta);
  if (!options.vaporSource) throw new Error('scheduleScore 需要 options.vaporSource（先 await renderVaporSource）。');
  const plan = options.vaporPlan || (options.window ? 'none' : 'full');
  let vapor = null;
  if (plan === 'full') {
    vapor = scheduleVaporwave(ctx, buses, cues, options.vaporSource, options.vapor || {});
  } else if (plan === 'mid') {
    const skipBefore = options.window ? options.window.start + delta : undefined;
    vapor = scheduleVaporwave(ctx, buses, cues, options.vaporSource, { ...(options.vapor || {}), skipBefore });
  }
  return { vapor, delta, window: buses.window || null };
}

/** 乐谱摘要（供 README / QA 使用）。 */
export function getScoreManifest() {
  return {
    title: '《鹈鹕测试》原创程序配乐',
    bpm: BPM,
    beat: BEAT,
    duration: DURATION,
    key: THEME_KEY,
    theme: THEME_NAME,
    intro: { start: 0, end: PANEL_START, instruments: ['低音弦乐', '大提琴', '定音鼓滚奏'], secondLine: FILM_CUES.introSecondLine },
    panels: PANELS.map((p) => ({ index: p.index + 1, id: p.id, titleZh: p.titleZh, start: p.start, end: p.end, highlight: p.highlight })),
    outro: { start: OUTRO_START, end: DURATION, instruments: '全年代乐器齐奏，推镜渐弱，末拍车铃', lastBell: FILM_CUES.outroLastBell },
    bells: FILM_CUES.bells.slice(),
    vaporwave: VAPOR_META,
    vaporTape: (() => {
      const info = describeVaporTape(FILM_CUES);
      return {
        start: info.start, end: info.end, slow: info.slow, enterSourcePos: info.enterSourcePos,
        loopSourcePos: info.loopSourcePos, loopSegmentSource: info.loopSegmentSource,
        resumeSourcePos: info.resumeSourcePos, endSourcePos: info.endSourcePos,
      };
    })(),
    chainLevels: CHAIN_LEVELS,
  };
}
