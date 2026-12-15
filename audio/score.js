/**
 * 《鹈鹕测试》音频乐谱：全片唯一主旋律、和声进行与时间轴常量。
 * 120 BPM：1 拍 0.5s，1 小节 2s，1 个八分音符步进 = 0.25s。
 * 21 个时代都从这份 MELODY 出发，按时代更换音色、音阶与节奏处理。
 */
import {
  BPM, BEAT, BAR, DURATION, INTRO_END, ERA_LEN, ERA_COUNT,
  OUTRO_START, OUTRO_END, ERAS, BOUNDARIES, CUES,
} from '../src/beat/timeline.js';

export { BPM, BEAT, BAR, DURATION, INTRO_END, ERA_LEN, ERA_COUNT, OUTRO_START, OUTRO_END, ERAS, BOUNDARIES, CUES };

/** 全片 143 秒。 */
export const FILM = {
  introStart: 0,
  introEnd: INTRO_END,          // 5
  outroStart: OUTRO_START,      // 131
  outroEnd: OUTRO_END,          // 143
  duration: DURATION,
  eraStarts: ERAS.map((e) => e.start),
};
export const ERA_STARTS = ERAS.map((e) => e.start);
export const DURATION_S = DURATION;
export const TOTAL_BEATS = Math.round(DURATION / BEAT); // 286
export const MELODY_BARS = 3;
export const MELODY_BEATS = 12;

/** 过框 22 个边界 + 尾声末铃 = 23 声车铃。 */
export const BELL_TIMES = BOUNDARIES.slice();
export const FINAL_BELL = CUES.outroFinalBell;

/** 尾声渐弱：134.0 推镜开始，141.0 归零；142.5 只有独立车铃。 */
export const FADE_START = CUES.outroPushStart;
export const FADE_END = 141.0;
export function outroFade(t) {
  if (t <= FADE_START) return 1;
  if (t >= FADE_END) return 0;
  const u = (t - FADE_START) / (FADE_END - FADE_START);
  return 0.5 * (1 + Math.cos(Math.PI * u));
}

/**
 * 共享原创主旋律 “The Pelican Parade”（C 大调，3 小节）。
 * 每条 { b: 起始拍（0…12）, d: 时值（拍）, m: MIDI 音高 }。
 * b=0 为时代起点；每 4 拍换一小节。
 * 音名：G4 C5 E5 D5 | C5 E5 G5 E5 ‖ A4 C5 F5 E5 | D5 F5 A5 G5 ‖ E5 G5 A5 G5 | F5 E5 D5 C5。
 */
export const MELODY = Object.freeze([
  // bar 1 (beats 0–4)
  { b: 0.0, d: 0.5, m: 67 }, { b: 0.5, d: 0.5, m: 72 }, { b: 1.0, d: 0.75, m: 76 }, { b: 1.75, d: 0.25, m: 74 },
  { b: 2.0, d: 0.5, m: 72 }, { b: 2.5, d: 0.5, m: 76 }, { b: 3.0, d: 0.5, m: 79 }, { b: 3.5, d: 0.5, m: 76 },
  // bar 2 (beats 4–8)
  { b: 4.0, d: 0.5, m: 69 }, { b: 4.5, d: 0.5, m: 72 }, { b: 5.0, d: 0.75, m: 77 }, { b: 5.75, d: 0.25, m: 76 },
  { b: 6.0, d: 0.5, m: 74 }, { b: 6.5, d: 0.5, m: 77 }, { b: 7.0, d: 0.5, m: 81 }, { b: 7.5, d: 0.5, m: 79 },
  // bar 3 (beats 8–12)
  { b: 8.0, d: 0.5, m: 76 }, { b: 8.5, d: 0.5, m: 79 }, { b: 9.0, d: 0.5, m: 81 }, { b: 9.5, d: 0.5, m: 79 },
  { b: 10.0, d: 0.25, m: 77 }, { b: 10.25, d: 0.25, m: 76 }, { b: 10.5, d: 0.5, m: 74 }, { b: 11.0, d: 1.0, m: 72 },
]);

/** 和声进行：每 2 拍一个和弦。Cmaj9 | Am9 | Fmaj9 | Dm9 | Cmaj9 | G9。 */
export const CHORDS = Object.freeze({
  C:  { root: 36, bass: 36, tones: [48, 55, 60, 64, 67, 71, 74, 76], ep: [52, 55, 59, 64, 67], symbol: 'Cmaj7' },
  Am: { root: 33, bass: 33, tones: [45, 52, 57, 60, 64, 67, 71, 72], ep: [57, 60, 64, 67, 71], symbol: 'Am9' },
  F:  { root: 41, bass: 41, tones: [41, 48, 53, 57, 60, 64, 67, 69], ep: [53, 57, 60, 64, 67], symbol: 'Fmaj9' },
  Dm: { root: 38, bass: 38, tones: [38, 45, 50, 53, 57, 60, 64, 65], ep: [50, 57, 60, 64, 65], symbol: 'Dm9' },
  G7: { root: 43, bass: 43, tones: [43, 50, 55, 59, 62, 65, 69, 71], ep: [50, 55, 59, 62, 65], symbol: 'G9' },
});

export const PROGRESSION = Object.freeze([
  { b: 0, d: 2, chord: 'C' }, { b: 2, d: 2, chord: 'Am' },
  { b: 4, d: 2, chord: 'F' }, { b: 6, d: 2, chord: 'Dm' },
  { b: 8, d: 2, chord: 'C' }, { b: 10, d: 2, chord: 'G7' },
]);

/** 取某拍所在的乐句和弦段（0 ≤ beat < 12，越界则回绕）。 */
export function chordAtBeat(beat) {
  const bb = ((beat % 12) + 12) % 12;
  for (const seg of PROGRESSION) if (bb >= seg.b && bb < seg.b + seg.d) return seg;
  return PROGRESSION[0];
}

/** 取和弦音（按音级从低到高循环），用于各时代琶音/伴奏。 */
export function chordTone(chordName, index, octave = 0) {
  const t = CHORDS[chordName].tones;
  const i = ((index % t.length) + t.length) % t.length;
  return t[i] + 12 * (octave + Math.floor(index / t.length));
}

/** 键位移调。 */
export function transpose(midi, semitones) { return midi + semitones; }

/**
 * 五声音阶化：把主旋律中的 F（pc 5）与 B（pc 11）映射到 C 大调五声音阶 {C,D,E,G,A}。
 * fTarget/bTarget 可选择不同地域味道（例如 F→G 或 F→E）。
 */
export function pentatonicize(midi, fTarget = 7, bTarget = 9) {
  const pc = ((midi % 12) + 12) % 12;
  const base = midi - pc;
  if (pc === 5) return base + fTarget;
  if (pc === 11) return base + bTarget;
  return midi;
}

export const PENTA = Object.freeze([0, 2, 4, 7, 9]);

/** 全片 23 个车铃时刻（22 个过框 + 尾声末铃 142.5）。 */
export const BELL_EVENTS = Object.freeze([
  ...BELL_TIMES.map((t, i) => ({ t, kind: 'frame', index: i })),
  { t: FINAL_BELL, kind: 'final', index: BELL_TIMES.length },
]);

/** 各时代元数据（直接取共享时间轴）与配器标签。 */
export const ERA_META = ERAS.map((e, i) => ({
  ...e, index: i,
  lead: ['boneFlute', 'egyptHarp', 'bianzhong', 'pipa', 'xiao', 'dizi', 'mayaOcarina', 'sitar', 'xiao', 'gamelanBar', 'shamisen', 'violinLead', 'tremoloStrings', 'xylophone', 'tackPiano', 'sineBeep', 'chipPulse', 'midiLead', 'tape', 'popLead', 'modernPiano'][i],
  label: e.sound,
}));

/** Intro 与 Outro 的时间边界（方便其他模块做断言）。 */
export const SECTION_TIMES = Object.freeze([
  { id: 'intro', start: 0, end: 5 },
  ...ERAS.map((e) => ({ id: e.id, start: e.start, end: e.end })),
  { id: 'outro', start: 131, end: 143 },
]);
