/**
 * 全片配乐编曲：把共享主旋律 MELODY 分发到 21 个时代 + Intro + Outro。
 * 输出是确定性的普通事件数组（纯数据，不依赖实时时钟），实时的前瞻调度与离线全量调度
 * 消费的是同一份 compileFilmScore()。
 * 事件字段：{ t: 全片秒, inst: 乐器名, midi?, dur(秒), vel, pan?, room?, ...乐器专属参数 }。
 */
import {
  MELODY, BEAT, BAR, CHORDS, PROGRESSION, chordAtBeat, chordTone, pentatonicize,
  CUES, BOUNDARIES, BELL_EVENTS, FINAL_BELL, FADE_START, FADE_END, ERAS, ERA_STARTS, DURATION,
} from './score.js';
import { hash01 } from './dsp.js';

/** 各段电平微调（由离线 WAV 的 RMS/峰值迭代得到；只影响 vel，不改音色/时点）。 */
export const LEVEL_TRIMS = {
  intro: 1.10,
  eras: [1.0, 0.9, 2.95, 0.95, 0.92, 1.12, 1.0, 1.12, 1.0, 5.2, 0.95, 1.0, 1.14, 0.98, 0.98, 1.08, 1.55, 1.0, 1.0, 0.85, 1.78],
  outro: 0.70,
};

/** 生成共享主旋律在某个时代（或片段）的音符表。 */
export function melodyAt(start, opt = {}) {
  const { transpose = 0, map = null, durScale = 1, durMin = 0.08 } = opt;
  return MELODY.map((n, i) => {
    let m = n.m + transpose;
    if (map) m = map(m);
    return { t: start + n.b * BEAT, dur: Math.max(durMin, n.d * BEAT * durScale), midi: m, idx: i, b: n.b, d: n.d };
  });
}

/** 6 个半小节和弦槽：{ t, dur, chord, beat }，beat 为 0..10。 */
function chordSlots(start) {
  const out = [];
  for (let s = 0; s < 6; s++) {
    out.push({ t: start + s * BEAT * 2, dur: BEAT * 2, chord: PROGRESSION[s].chord, beat: PROGRESSION[s].b });
  }
  return out;
}

const r6 = (x) => Math.round(x * 1e6) / 1e6;

// ───────────────────────────── Intro：纪录片式低弦 ─────────────────────────────
function composeIntro(add) {
  add(0, 'introAmbience', { dur: 5.0, vel: 0.7 });
  // 0–2s：C 低弦持续，缓慢呼吸
  for (const m of [36, 43, 48, 52, 55]) add(0, 'lowStrings', { midi: m, dur: 1.72, vel: 0.6, pan: -0.22 + ((m % 5) * 0.1), room: 0.2 });
  add(0.0, 'lowStrings', { midi: 60, dur: 1.7, vel: 0.24, pan: 0.28, room: 0.2 });
  // 2.0s 第二条字幕：F 低弦重音 + 定音鼓（庄重重音）
  for (const m of [36, 41, 48, 53, 57, 60]) add(2.0, 'lowStrings', { midi: m, dur: 0.92, vel: 0.7, pan: -0.24 + ((m % 5) * 0.1), room: 0.22 });
  add(2.0, 'timpani', { midi: 36, dur: 1.0, vel: 0.82, pan: 0, room: 0.2 });
  add(2.0, 'lowStrings', { midi: 36, dur: 0.42, vel: 0.46, pan: -0.05, room: 0.2 });
  add(2.0, 'cello', { midi: 41, dur: 0.9, vel: 0.35, pan: -0.15, room: 0.25 });
  // 3.0s：G 低弦
  for (const m of [43, 50, 55, 59, 62]) add(3.0, 'lowStrings', { midi: m, dur: 0.9, vel: 0.6, pan: -0.22 + ((m % 5) * 0.1), room: 0.2 });
  // 4.0s：G7sus 引出下一段
  for (const m of [43, 50, 55, 60, 65]) add(4.0, 'lowStrings', { midi: m, dur: 0.93, vel: 0.66, pan: -0.22 + ((m % 5) * 0.1), room: 0.2 });
  // 大提琴轻轻预告主旋律前三个音（不满奏）
  add(3.5, 'cello', { midi: 55, dur: 0.42, vel: 0.42, pan: 0.15, room: 0.3 });
  add(4.0, 'cello', { midi: 60, dur: 0.42, vel: 0.46, pan: 0.15, room: 0.3 });
  add(4.5, 'cello', { midi: 64, dur: 0.48, vel: 0.5, pan: 0.15, room: 0.3 });
  add(4.76, 'cello', { midi: 67, dur: 0.22, vel: 0.34, pan: 0.22, room: 0.3 });
}

// ───────────────────────────── 1 撒哈拉岩画：骨笛 + 手鼓 + 吟唱 ─────────────────────────────
function composeSahara(add, s) {
  const map = (m) => pentatonicize(m, 7, 9);
  const notes = melodyAt(s, { map });
  notes.forEach((n, i) => {
    add(n.t, 'boneFlute', { midi: n.midi, dur: n.dur * 0.88, vel: 0.72, pan: 0.08, room: 0.22 });
    if ([3, 10, 18, 22].includes(i)) add(Math.max(s, n.t - 0.0625), 'boneFlute', { midi: n.midi - 2, dur: 0.055, vel: 0.26, pan: -0.16, room: 0.22 });
  });
  const pat = [[0, 'low', 0.66], [0.5, 'mid', 0.4], [0.75, 'hi', 0.32], [1.25, 'mid', 0.36], [1.5, 'low', 0.5], [2, 'low', 0.62], [2.5, 'mid', 0.4], [2.75, 'hi', 0.32], [3.25, 'hi', 0.28], [3.5, 'low', 0.48]];
  for (let k = 0; k < 3; k++) {
    const base = s + k * 2;
    for (const [b, kind, v] of pat) add(base + b * BEAT, 'handDrum', { kind, vel: v * (k === 2 ? 1.08 : 1), pan: kind === 'hi' ? 0.3 : kind === 'mid' ? -0.18 : 0, room: 0.14 });
    if (k === 2) add(base + 3.75 * BEAT, 'handDrum', { kind: 'hi', vel: 0.26, pan: 0.3, room: 0.12 });
  }
  const vv = ['o', 'a', 'u'];
  for (let k = 0; k < 3; k++) {
    const base = s + k * 2;
    add(base, 'chant', { midi: 48, dur: 1.8, vel: 0.4, vowel: vv[k], pan: -0.28, room: 0.3 });
    add(base + 0.04, 'chant', { midi: 55, dur: 1.55, vel: 0.22, vowel: vv[k], pan: 0.22, room: 0.3 });
    add(base + 1.0, 'chant', { midi: 57, dur: 0.38, vel: 0.25, vowel: 'a', pan: 0.05, room: 0.28 });
    add(base + 1.5, 'chant', { midi: 52, dur: 0.4, vel: 0.22, vowel: 'o', pan: -0.05, room: 0.28 });
  }
}

// ───────────────────────────── 2 古埃及壁画：拨弦竖琴五声音阶 + 13.0s 放慢定格 ─────────────────────────────
function composeEgypt(add, s) {
  const map = (m) => pentatonicize(m, 4, 9);
  const notes = melodyAt(s, { map });
  // 第 2 小节（本地 2.0–4.0s）刻意拉宽：前四音正常，后四音逐渐放慢并留出定格空隙
  const warpT = [2.0, 2.25, 2.5, 2.75, 3.12, 3.42, 3.68, 3.86];
  const warpD = [0.23, 0.23, 0.23, 0.27, 0.25, 0.2, 0.14, 0.11];
  notes.forEach((n, i) => {
    let t = n.t, dur = n.dur * 0.9;
    if (i >= 8 && i <= 15) { t = s + warpT[i - 8]; dur = warpD[i - 8]; }
    add(t, 'egyptHarp', { midi: n.midi, dur: dur + 0.15, vel: 0.72, pan: 0.05, room: 0.28 });
    if (i % 4 === 0) add(t + 0.012, 'egyptHarp', { midi: n.midi + 12, dur: dur + 0.2, vel: 0.28, pan: 0.35, room: 0.32 });
    if ([2, 10, 17, 22].includes(i)) add(Math.max(s, t - 0.061), 'egyptHarp', { midi: map(n.midi - 2), dur: 0.08, vel: 0.3, pan: -0.2, room: 0.24 });
  });
  // 竖琴分解和弦伴奏（八分音符），第 2 小节中间让位给定格滚奏
  const arpIdx = [0, 2, 3, 4, 3, 2, 1, 2];
  for (let k = 0; k < 3; k++) {
    const base = s + k * 2;
    const limit = k === 1 ? 4 : 8;
    for (let i = 0; i < limit; i++) {
      const b = k * 4 + i * 0.5;
      const chord = chordAtBeat(b).chord;
      add(base + i * 0.25, 'egyptHarp', { midi: pentatonicize(chordTone(chord, arpIdx[i], 0), 4, 9), dur: 0.32, vel: i % 2 ? 0.29 : 0.35, pan: -0.3, room: 0.3 });
    }
  }
  // 13.0s（本地 2.0s）：定格式起拍 —— 轻框鼓 + 叉铃，随后 3.12s 一个滚奏和弦并拉宽
  add(s + 2.0, 'frameDrum', { vel: 0.52, pan: 0, room: 0.25 });
  add(s + 2.0, 'sistrum', { vel: 0.36, pan: 0.32, room: 0.3 });
  for (const [b, v] of [[0.0, 0.32], [0.5, 0.28], [1.0, 0.3], [1.5, 0.26]]) add(s + b, 'frameDrum', { vel: v, pan: 0, room: 0.2 });
  for (const [b, v] of [[4.0, 0.3], [4.5, 0.28], [5.0, 0.3], [5.5, 0.26]]) add(s + b, 'frameDrum', { vel: v, pan: 0, room: 0.2 });
  add(s + 2.5, 'frameDrum', { vel: 0.3, pan: 0, room: 0.2 });
  for (const [t0, vel] of [[0.0, 0.34], [1.0, 0.3], [2.0, 0.36], [4.0, 0.32], [5.0, 0.3]]) add(s + t0, 'sistrum', { vel, pan: 0.3, room: 0.3 });
  const frozen = [57, 60, 64, 67, 72, 76];
  frozen.forEach((m, i) => add(s + 3.12 + i * 0.04, 'egyptHarp', { midi: pentatonicize(m, 4, 9), dur: 0.66, vel: 0.38 - i * 0.012, pan: -0.3 + i * 0.12, room: 0.38 }));
  add(s + 3.12, 'frameDrum', { vel: 0.42, pan: 0, room: 0.25 });
  add(s + 3.12, 'sistrum', { vel: 0.42, pan: 0.3, room: 0.32 });
}

// ───────────────────────────── 3 汉画像石拓片：浑厚庄重的汉代编钟 ─────────────────────────────
function composeHan(add, s) {
  const notes = melodyAt(s, {});
  notes.forEach((n, i) => {
    add(n.t, 'bianzhong', { midi: n.midi - 12, dur: Math.max(0.45, n.dur + 0.35), vel: 0.6, pan: -0.06, room: 0.3 });
    add(n.t + 0.006, 'bianzhong', { midi: n.midi, dur: Math.max(0.35, n.dur + 0.25), vel: 0.28, pan: 0.27, room: 0.3 });
    if (i % 4 === 0) add(n.t, 'bianzhong', { midi: n.midi - 24, dur: 0.9, vel: 0.26, pan: -0.25, room: 0.3 });
  });
  for (let k = 0; k < 3; k++) {
    for (let h = 0; h < 2; h++) {
      const beat = k * 4 + h * 2;
      const chord = chordAtBeat(beat).chord, c = CHORDS[chord];
      add(s + beat * BEAT, 'bianzhong', { midi: c.bass, dur: 1.45, vel: 0.55, pan: -0.15, room: 0.3 });
      add(s + (beat + 0.05) * BEAT, 'bianzhong', { midi: c.bass + 7, dur: 1.25, vel: 0.36, pan: 0.2, room: 0.3 });
      add(s + beat * BEAT, 'bianzhong', { midi: c.tones[2], dur: 1.2, vel: 0.25, pan: 0.05, room: 0.3 });
    }
  }
  add(s, 'bianzhong', { midi: 36, dur: 2.0, vel: 0.5, pan: 0, room: 0.24 });
  add(s + 4.0, 'bianzhong', { midi: 43, dur: 2.0, vel: 0.45, pan: 0, room: 0.24 });
}

// ───────────────────────────── 4 唐代白描：清越灵动的琵琶轮指 + 拨奏 ─────────────────────────────
function composeTang(add, s) {
  const notes = melodyAt(s, {});
  notes.forEach((n, i) => {
    const from = [2, 7, 11, 15, 19, 22].includes(i) && i > 0 ? notes[i - 1].midi : undefined;
    add(n.t, 'pipa', { midi: n.midi, dur: Math.max(0.14, n.dur * 0.95), vel: 0.72, pan: 0.06, room: 0.26, fromMidi: from });
    if ([4, 8, 12, 16, 20].includes(i)) add(n.t - 0.0625, 'pipa', { midi: n.midi - 2, dur: 0.07, vel: 0.32, pan: -0.25, room: 0.22 });
    if (n.dur >= 0.33) {
      const end = n.t + n.dur * 0.92;
      let tt = n.t + 0.075, k = 0;
      while (tt < end - 0.02) {
        add(tt, 'pipa', { midi: n.midi, dur: 0.085, vel: k % 2 ? 0.3 : 0.4, pan: 0.12, room: 0.24 });
        tt += k > 2 ? 0.058 : 0.068; k++;
      }
    }
  });
  const arpIdx = [0, 2, 3, 4, 3, 2, 1, 2];
  for (let k = 0; k < 3; k++) {
    const base = s + k * 2;
    for (let i = 0; i < 8; i++) {
      const chord = chordAtBeat(k * 4 + i * 0.5).chord;
      add(base + i * 0.25, 'pipa', { midi: chordTone(chord, arpIdx[i], 0), dur: 0.3, vel: i % 2 ? 0.28 : 0.34, pan: -0.32, room: 0.3 });
    }
    add(base, 'pipa', { midi: chordTone(chordAtBeat(k * 4).chord, 0, 0) - 12, dur: 0.8, vel: 0.36, pan: -0.4, room: 0.32 });
    add(base + 1.0, 'pipa', { midi: chordTone(chordAtBeat(k * 4 + 2).chord, 0, 0) - 12, dur: 0.8, vel: 0.3, pan: -0.4, room: 0.32 });
  }
}

// ───────────────────────────── 5 宋代青绿水墨：古琴泛音 + 悠远箫声（31.0s 推近加花） ─────────────────────────────
function composeSong(add, s) {
  const map = (m) => pentatonicize(m, 4, 9);
  const notes = melodyAt(s, { map });
  notes.forEach((n, i) => {
    const prev = i > 0 ? notes[i - 1] : null;
    const glide = prev && n.b - (prev.b + prev.d) < 0.01 && [1, 3, 4, 6, 8, 10, 12, 13, 15, 16, 18, 20, 22, 23].includes(i);
    add(n.t, 'xiao', { midi: n.midi, dur: n.dur * 0.95, vel: 0.68, pan: 0.06, room: 0.44, fromMidi: glide ? prev.midi : undefined });
  });
  for (let sl = 0; sl < 6; sl++) {
    const t0 = s + sl, chord = PROGRESSION[sl].chord, tones = CHORDS[chord].tones;
    const picks = [[4, 5, 7], [3, 5, 6], [4, 5, 7], [3, 4, 6], [4, 5, 7], [3, 5, 6]][sl];
    picks.forEach((ix, j) => add(t0 + j * 0.25, 'guqinHarm', { midi: map(tones[ix % tones.length]) + 12, dur: 0.45, vel: 0.34 - 0.04 * j, pan: j % 2 ? 0.28 : -0.28, room: 0.52 }));
  }
  for (let k = 0; k < 3; k++) {
    add(s + k * 2, 'guqin', { midi: CHORDS[chordAtBeat(k * 4).chord].bass, dur: 1.4, vel: 0.42, pan: -0.25, room: 0.46 });
    add(s + k * 2 + 1.0, 'guqin', { midi: CHORDS[chordAtBeat(k * 4 + 2).chord].bass + 7, dur: 1.0, vel: 0.3, pan: -0.3, room: 0.46 });
  }
  // 31.0s songPush：古琴泛音上行刮奏 + 低弦古琴重音
  const gl = [60, 64, 67, 72, 76, 79, 84, 88];
  gl.forEach((m, i) => add(s + 2.0 + i * 0.042, 'guqinHarm', { midi: map(m), dur: 0.5, vel: 0.25 + i * 0.02, pan: -0.4 + i * 0.1, room: 0.52 }));
  add(s + 2.0, 'guqin', { midi: 36, dur: 1.0, vel: 0.45, pan: 0, room: 0.42 });
}

// ───────────────────────────── 6 清明上河图：轻快市井竹笛 + 锣鼓点 ─────────────────────────────
function composeQingming(add, s) {
  const map = (m) => pentatonicize(m, 7, 9);
  const notes = melodyAt(s, { map });
  notes.forEach((n, i) => {
    add(n.t, 'dizi', { midi: n.midi, dur: n.dur * 0.8, vel: 0.68, pan: 0.05, room: 0.28 });
    if ([2, 6, 10, 14, 17, 21, 23].includes(i)) add(Math.max(s, n.t - 0.061), 'dizi', { midi: map(n.midi + 2), dur: 0.052, vel: 0.3, pan: -0.2, room: 0.22 });
  });
  const last = notes[23];
  add(last.t + 0.13, 'dizi', { midi: last.midi + 2, dur: 0.095, vel: 0.34, pan: 0.15, room: 0.26 });
  add(last.t + 0.26, 'dizi', { midi: last.midi, dur: 0.12, vel: 0.42, pan: 0.15, room: 0.26 });
  for (let k = 0; k < 3; k++) {
    const base = s + k * 2;
    for (const [b, v] of [[0, 0.62], [2, 0.5]]) add(base + b * BEAT, 'chineseDrum', { kind: 'dagu', vel: v, pan: 0, room: 0.2 });
    if (k === 2) add(base + 3.5 * BEAT, 'chineseDrum', { kind: 'dagu', vel: 0.36, pan: 0, room: 0.2 });
    const xg = [[0.5, 0.36], [1.0, 0.46], [1.5, 0.38], [2.5, 0.4], [3.0, 0.45], [3.25, 0.28], [3.5, 0.4]];
    if (k === 1) xg.push([3.75, 0.3]);
    for (const [b, v] of xg) add(base + b * BEAT, 'chineseDrum', { kind: 'xiaogu', vel: v, pan: k % 2 ? 0.2 : -0.2, room: 0.18 });
    const gongs = k === 1 ? [[0.75, 0.5], [2.75, 0.46]] : [[1.0, 0.5], [3.0, 0.48]];
    for (const [b, v] of gongs) add(base + b * BEAT, 'smallGong', { midi: (b === 3.0 || b === 2.75) ? 66 : 64, vel: v, pan: 0.28, room: 0.32 });
    if (k === 2) add(base + 3.5 * BEAT, 'smallGong', { midi: 69, vel: 0.42, pan: 0.25, room: 0.32 });
    add(base, 'chineseCymbal', { vel: 0.32 + (k === 2 ? 0.06 : 0), pan: -0.2, room: 0.26 });
    if (k === 1) add(base + 2.5 * BEAT, 'chineseCymbal', { vel: 0.22, pan: 0.25, room: 0.26 });
  }
}

// ───────────────────────────── 7 玛雅抄本：空灵陶笛 + 木鼓 ─────────────────────────────
function composeMaya(add, s) {
  const map = (m) => pentatonicize(m, 7, 9);
  const notes = melodyAt(s, { map });
  notes.forEach((n, i) => {
    const prev = i > 0 ? notes[i - 1] : null;
    const glide = prev && n.b - (prev.b + prev.d) < 0.01 && [1, 3, 4, 6, 8, 10, 11, 12, 13, 15, 16, 18, 20, 22].includes(i);
    add(n.t, 'mayaOcarina', { midi: n.midi, dur: n.dur * 0.93, vel: 0.68, pan: -0.08, room: 0.44, fromMidi: glide ? prev.midi : undefined });
    if (i % 4 === 0 || i === 23) add(n.t + 0.375, 'mayaOcarina', { midi: n.midi, dur: n.dur * 0.55, vel: 0.22, pan: 0.35, room: 0.5 });
  });
  for (let k = 0; k < 3; k++) {
    const base = s + k * 2;
    const lowPat = [[0, 0.62], [0.75, 0.36], [1.5, 0.44], [2, 0.58], [2.75, 0.36], [3.5, 0.48]];
    const hiPat = [[0.5, 0.4], [1.25, 0.32], [1.75, 0.38], [2.5, 0.38], [3.25, 0.32]];
    if (k === 2) hiPat.push([3.75, 0.3]);
    for (const [b, v] of lowPat) add(base + b * BEAT, 'logDrum', { kind: 'low', vel: v, pan: -0.1, room: 0.22 });
    for (const [b, v] of hiPat) add(base + b * BEAT, 'logDrum', { kind: 'high', vel: v, pan: 0.3, room: 0.22 });
    add(base, 'templeDrum', { vel: 0.5, pan: 0, room: 0.26 });
    add(base + 1.0, 'templeDrum', { vel: 0.42, pan: 0, room: 0.26 });
    for (let i = 0; i < 8; i++) add(base + (i + 0.5) * 0.25, 'vaporShaker', { vel: i % 2 ? 0.2 : 0.28, pan: 0.4, room: 0.14 });
  }
}

// ───────────────────────────── 8 莫卧儿细密画：西塔琴 + 塔布拉鼓 ─────────────────────────────
function composeMughal(add, s) {
  const notes = melodyAt(s, {});
  notes.forEach((n, i) => {
    const prev = i > 0 ? notes[i - 1] : null;
    const glide = [1, 3, 6, 11, 12, 15, 19, 22].includes(i) && prev ? prev.midi : undefined;
    add(n.t, 'sitar', { midi: n.midi, dur: Math.max(0.22, n.dur * 0.9), vel: 0.68, pan: -0.06, room: 0.36, fromMidi: glide });
    if ([2, 5, 9, 14, 17, 22].includes(i)) add(Math.max(s, n.t - 0.062), 'sitar', { midi: n.midi - 1, dur: 0.07, vel: 0.3, pan: 0.25, room: 0.25 });
  });
  // tanpura 持续低鸣（C–G 主属循环，不随和弦换根）
  for (let k = 0; k < 3; k++) {
    const base = s + k * 2;
    add(base, 'tanpura', { midi: 36, dur: 1.4, vel: 0.42, pan: -0.28, room: 0.4 });
    add(base + 0.98, 'tanpura', { midi: 43, dur: 0.9, vel: 0.3, pan: 0.28, room: 0.4 });
    add(base + 1.45, 'tanpura', { midi: 36, dur: 0.5, vel: 0.24, pan: -0.2, room: 0.4 });
  }
  const bars = [
    [[0, 'dha', 0.62], [0.5, 'na', 0.36], [0.75, 'na', 0.3], [1, 'tin', 0.46], [1.5, 'na', 0.34], [2, 'dha', 0.58], [2.5, 'ge', 0.46], [2.75, 'na', 0.3], [3, 'tin', 0.46], [3.25, 'na', 0.28], [3.5, 'na', 0.34], [3.75, 'tin', 0.38]],
    [[0, 'dha', 0.62], [0.5, 'na', 0.36], [0.75, 'tin', 0.38], [1, 'na', 0.34], [1.25, 'na', 0.28], [1.5, 'tin', 0.4], [2, 'dha', 0.58], [2.5, 'ge', 0.46], [2.75, 'na', 0.3], [3, 'tin', 0.44], [3.25, 'na', 0.28], [3.5, 'tin', 0.38], [3.75, 'na', 0.32]],
    [[0, 'dha', 0.62], [0.5, 'na', 0.36], [0.75, 'na', 0.32], [1, 'tin', 0.44], [1.5, 'na', 0.36], [1.75, 'tin', 0.32], [2, 'dha', 0.58], [2.5, 'ge', 0.46], [2.75, 'na', 0.32], [3, 'na', 0.34], [3.25, 'tin', 0.38], [3.5, 'na', 0.32], [3.75, 'tin', 0.42], [3.875, 'na', 0.3]],
  ];
  for (let k = 0; k < 3; k++) {
    const base = s + k * 2;
    for (const [b, kind, v] of bars[k]) add(base + b * BEAT, 'tabla', { kind, midi: 62, vel: v, pan: 0.2, room: 0.24 });
  }
}

// ───────────────────────────── 9 八大山人写意：孤清独奏箫声（留白，无伴奏） ─────────────────────────────
function composeBada(add, s) {
  const map = (m) => pentatonicize(m, 4, 9);
  const notes = melodyAt(s, { map });
  const vels = [0.62, 0.68, 0.64, 0.6, 0.58, 0.62, 0.66, 0.56, 0.64, 0.68, 0.62, 0.58, 0.56, 0.6, 0.66, 0.6, 0.64, 0.68, 0.64, 0.58, 0.56, 0.52, 0.54, 0.62];
  notes.forEach((n, i) => {
    const prev = i > 0 ? notes[i - 1] : null;
    const glide = prev && n.b - (prev.b + prev.d) < 0.01 && i % 2 === 1;
    add(n.t + 0.018, 'xiao', { midi: n.midi, dur: n.dur * 1.02, vel: vels[i], pan: 0.02, room: 0.58, fromMidi: glide ? prev.midi : undefined });
  });
}

// ───────────────────────────── 10 爪哇皮影戏：甘美兰铜琴与铜锣 ─────────────────────────────
function gamelanTune(m, fTarget = 7, bTarget = 9) {
  const p = pentatonicize(m, fTarget, bTarget);
  const centsMap = { 0: 0, 2: 18, 4: -6, 7: 10, 9: -12 };
  const pc = ((p % 12) + 12) % 12;
  return p + (centsMap[pc] ?? 0) / 100;
}
function composeWayang(add, s) {
  const notes = melodyAt(s, { map: (m) => gamelanTune(m, 7, 9) });
  notes.forEach((n, i) => {
    add(n.t, 'gamelanBar', { kind: 'saron', midi: n.midi, dur: Math.max(0.16, n.dur * 0.78), vel: 0.74, pan: -0.12, room: 0.32 });
    add(n.t + 0.004, 'gamelanBar', { kind: 'peking', midi: n.midi + 12, dur: 0.16, vel: 0.38, pan: 0.28, room: 0.3 });
  });
  const bonIdx = [[3, 4, 5, 4], [4, 5, 6, 5], [3, 4, 5, 4], [4, 5, 6, 5], [3, 4, 5, 4], [2, 3, 4, 3]];
  for (let sl = 0; sl < 6; sl++) {
    const t0 = s + sl, chord = PROGRESSION[sl].chord, tones = CHORDS[chord].tones;
    bonIdx[sl].forEach((ix, j) => add(t0 + 0.125 + j * 0.25, 'gamelanBar', { kind: 'bonang', midi: gamelanTune(tones[ix % tones.length]) + 12, dur: 0.3, vel: 0.35, pan: 0.34, room: 0.34 }));
  }
  add(s, 'gamelanGong', { kind: 'gong', midi: 36, vel: 0.5, pan: 0, room: 0.32 });
  add(s + 4.0, 'gamelanGong', { kind: 'gong', midi: 36, vel: 0.45, pan: 0, room: 0.32 });
  for (let k = 0; k < 3; k++) {
    const base = s + k * 2;
    add(base + 1.0, 'gamelanGong', { kind: 'kenong', midi: gamelanTune(64), vel: 0.36, pan: -0.22, room: 0.32 });
    add(base + 3.0, 'gamelanGong', { kind: 'kenong', midi: gamelanTune(67), vel: 0.32, pan: 0.22, room: 0.32 });
    add(base + 0.5, 'gamelanGong', { kind: 'kempul', midi: 43, vel: 0.3, pan: -0.3, room: 0.32 });
    add(base + 2.5, 'gamelanGong', { kind: 'kempul', midi: 43, vel: 0.32, pan: 0.3, room: 0.32 });
    add(base + 1.5, 'gamelanGong', { kind: 'kempul', midi: 43, vel: 0.2, pan: -0.25, room: 0.32 });
    add(base + 3.5, 'gamelanGong', { kind: 'kempul', midi: 43, vel: 0.2, pan: 0.25, room: 0.32 });
  }
  for (let i = 0; i < 8; i++) {
    const m = [79, 81, 79, 76, 79, 81, 84, 81][i];
    add(s + 5.5 + i * 0.0625, 'gamelanBar', { kind: 'peking', midi: gamelanTune(m), dur: 0.1, vel: i % 2 ? 0.28 : 0.38, pan: i % 2 ? 0.38 : -0.38, room: 0.3 });
  }
}

// ───────────────────────────── 11 日本浮世绘：干脆利落的三味线节奏 ─────────────────────────────
function composeUkiyoe(add, s) {
  const map = (m) => pentatonicize(m, 7, 9);
  const notes = melodyAt(s, { map });
  notes.forEach((n, i) => {
    const prev = i > 0 ? notes[i - 1] : null;
    const bend = [2, 7, 10, 15, 18, 23].includes(i) && prev ? prev.midi : undefined;
    add(n.t, 'shamisen', { midi: n.midi, dur: Math.max(0.12, n.dur * 0.7), vel: 0.72, pan: 0.04, room: 0.24, fromMidi: bend });
    if (n.dur >= 0.45) add(n.t + 0.16, 'shamisen', { midi: n.midi, dur: 0.12, vel: 0.32, pan: -0.15, room: 0.2 });
  });
  for (let k = 0; k < 3; k++) {
    const base = s + k * 2;
    const r0 = CHORDS[chordAtBeat(k * 4).chord].bass, r1 = CHORDS[chordAtBeat(k * 4 + 2).chord].bass;
    const ost = [[0, r0, 0.62], [0.75, r0 + 7, 0.44], [1.5, r1, 0.52], [2.0, r1, 0.58], [2.75, r1 + 7, 0.42], [3.5, r0 + 12, 0.38]];
    for (const [b, m, v] of ost) add(base + b * BEAT, 'shamisen', { midi: m, dur: 0.14, vel: v, pan: -0.3, room: 0.22 });
    for (const [t0, v] of [[0, 0.48], [1.0, 0.28], [1.75, 0.32]]) add(base + t0, 'hyoshigi', { vel: v, pan: 0.34, room: 0.2 });
    add(base, 'chineseDrum', { kind: 'dagu', vel: 0.42, pan: 0, room: 0.2 });
    add(base + 1.0, 'chineseDrum', { kind: 'dagu', vel: 0.32, pan: 0, room: 0.2 });
    add(base + 1.5, 'chineseDrum', { kind: 'xiaogu', vel: 0.3, pan: 0.18, room: 0.18 });
    add(base + 0.5, 'chineseDrum', { kind: 'xiaogu', vel: 0.26, pan: -0.18, room: 0.18 });
  }
}

// ───────────────────────────── 12 梵高《星月夜》：温暖丰沛的弦乐琶音 + 大提琴 ─────────────────────────────
function composeStarryNight(add, s) {
  const notes = melodyAt(s, {});
  notes.forEach((n, i) => {
    add(n.t, 'violinLead', { midi: n.midi, dur: n.dur * 0.97, vel: 0.68, pan: 0.02, room: 0.48 });
    if (i % 4 === 0) add(n.t + 0.004, 'violinLead', { midi: n.midi - 12, dur: n.dur * 0.97, vel: 0.28, pan: -0.28, room: 0.46 });
  });
  const slots = chordSlots(s);
  for (const sl of slots) {
    const c = CHORDS[sl.chord];
    add(sl.t, 'cello', { midi: c.bass, dur: 0.94, vel: 0.54, pan: -0.32, room: 0.4 });
    add(sl.t + 0.01, 'cello', { midi: c.tones[2], dur: 0.94, vel: 0.36, pan: 0.28, room: 0.4 });
    add(sl.t, 'warmPad', { midi: c.tones[4], dur: 0.96, vel: 0.3, pan: -0.15, room: 0.45 });
    add(sl.t, 'warmPad', { midi: c.tones[5], dur: 0.96, vel: 0.26, pan: 0.25, room: 0.45 });
  }
  const pat = [0, 1, 2, 3, 2, 1, 2, 3];
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 16; i++) {
      const beat = k * 4 + i * 0.25;
      const chord = chordAtBeat(beat).chord;
      const midi = chordTone(chord, pat[i % 8] + 1, 0) + 12;
      add(s + k * 2 + i * 0.125, 'stringArp', { midi, dur: 0.17, vel: i % 4 === 0 ? 0.42 : 0.33, pan: i % 2 ? -0.38 : 0.38, room: 0.4 });
    }
  }
  add(s, 'timpani', { vel: 0.25, pan: 0, room: 0.35 });
  add(s + 4.0, 'timpani', { vel: 0.22, pan: 0, room: 0.35 });
}

// ───────────────────────────── 13 蒙克《呐喊》：震音弦乐 + 79.0s 约 1 秒走调尖叫 ─────────────────────────────
function composeMunch(add, s) {
  const notes = melodyAt(s, {});
  notes.forEach((n, i) => {
    if (i >= 8 && i <= 11) add(n.t, 'tremoloStrings', { midi: n.midi + 1, dur: n.dur * 1.02, vel: 0.74, pan: 0.08, room: 0.28 });
    else add(n.t, 'tremoloStrings', { midi: n.midi, dur: n.dur * 1.02, vel: i >= 12 && i < 16 ? 0.7 : 0.66, pan: 0.08, room: 0.28 });
  });
  const clusters = { C: [36, 37, 43, 48, 49], Am: [33, 34, 40, 45, 46], F: [41, 42, 47, 53, 54], Dm: [38, 39, 45, 50, 51], G7: [43, 44, 50, 55, 56] };
  const slots = chordSlots(s);
  slots.forEach((sl, si) => {
    if (si === 2) return; // 79.0–80.0 让位给走调尖叫
    for (const m of clusters[sl.chord]) add(sl.t, 'tremoloLow', { midi: m, dur: 0.93, vel: sl.chord === 'G7' ? 0.48 : 0.4, pan: ((m % 3) - 1) * 0.25, room: 0.3 });
  });
  for (const t of [s, s + 1.0, s + 4.0, s + 5.0]) add(t, 'timpani', { vel: 0.4, pan: 0, room: 0.25 });
  add(s + 2.0, 'screamCluster', { dur: 1.05, vel: 0.86, room: 0.3, pan: 0.05 });
  add(s + 2.0, 'timpani', { vel: 0.8, pan: 0, room: 0.3 });
  add(s + 2.0, 'chineseCymbal', { vel: 0.42, pan: -0.15, room: 0.3 });
}

// ───────────────────────────── 14 包豪斯几何现代主义：木琴 + 极简爵士（85.0 拆解 / 86.0 吸附） ─────────────────────────────
function composeBauhaus(add, s) {
  const notes = melodyAt(s, {});
  notes.forEach((n, i) => {
    if (i >= 8 && i <= 15) return; // 第 2 小节单独编排
    add(n.t, 'xylophone', { midi: n.midi, dur: 0.2, vel: 0.7, pan: 0, room: 0.24 });
    if (i % 4 === 0) add(n.t + 0.006, 'xylophone', { midi: n.midi + 12, dur: 0.16, vel: 0.3, pan: 0.25, room: 0.24 });
  });
  // 85.0 拆解：A4 C5 F5 E5 被拆到不同八度/声像，随后一串上行“零件”短音与木尺点击
  add(85.0, 'xylophone', { midi: 69, dur: 0.2, vel: 0.62, pan: -0.35, room: 0.24 });
  add(85.125, 'xylophone', { midi: 72, dur: 0.2, vel: 0.56, pan: 0.35, room: 0.24 });
  add(85.3125, 'xylophone', { midi: 77, dur: 0.2, vel: 0.58, pan: -0.12, room: 0.24 });
  add(85.5, 'xylophone', { midi: 76, dur: 0.2, vel: 0.52, pan: 0.3, room: 0.24 });
  const gl = [64, 68, 72, 76, 80, 84, 88, 92];
  gl.forEach((m, i) => add(85.625 + i * 0.0625, 'xylophone', { midi: m, dur: 0.09, vel: 0.22 + i * 0.018, pan: i % 2 ? 0.42 : -0.42, room: 0.22 }));
  for (let i = 0; i < 8; i++) add(85.0 + i * 0.125, 'hyoshigi', { vel: 0.2 + (i % 2 ? 0.04 : 0), pan: i % 2 ? 0.34 : -0.34, room: 0.15 });
  // 86.0 吸附：强拍和弦/低音/镲/木块，D5 主旋律音加八度强调
  add(86.0, 'xylophone', { midi: 74, dur: 0.26, vel: 0.86, pan: 0, room: 0.25 });
  add(86.0, 'xylophone', { midi: 86, dur: 0.2, vel: 0.5, pan: 0.22, room: 0.25 });
  add(86.0, 'xylophone', { midi: 79, dur: 0.2, vel: 0.38, pan: -0.22, room: 0.25 });
  add(86.0, 'jazzBass', { midi: 38, dur: 0.52, vel: 0.72, pan: 0, room: 0.22 });
  add(86.0, 'rideCymbal', { vel: 0.55, pan: 0.3, room: 0.22 });
  add(86.0, 'hyoshigi', { vel: 0.55, pan: -0.25, room: 0.2 });
  add(86.0, 'popKick', { vel: 0.55, pan: 0, room: 0.1 });
  for (const [m, v] of [[50, 0.28], [57, 0.25], [60, 0.24], [64, 0.22], [65, 0.2]]) add(86.0, 'fmEPiano', { midi: m, dur: 0.14, vel: v, pan: 0.1, room: 0.22, index: 1.8, r: 0.15 });
  add(86.25, 'xylophone', { midi: 77, dur: 0.18, vel: 0.64, pan: 0, room: 0.24 });
  add(86.5, 'xylophone', { midi: 81, dur: 0.18, vel: 0.64, pan: 0, room: 0.24 });
  add(86.75, 'xylophone', { midi: 79, dur: 0.2, vel: 0.62, pan: 0, room: 0.24 });
  // 正常小节（1、3）：行走低音、swing ride、切分 EP 和弦
  for (const k of [0, 2]) {
    const base = s + k * 2;
    for (let beat = 0; beat < 4; beat++) {
      const c = CHORDS[chordAtBeat(k * 4 + beat).chord];
      add(base + beat * 0.5, 'jazzBass', { midi: [c.bass, c.bass + 4, c.bass + 7, c.bass + 12][beat], dur: 0.36, vel: beat === 0 ? 0.62 : 0.5, pan: 0, room: 0.22 });
    }
    for (const [sec, v] of [[0, 0.36], [0.333, 0.28], [0.5, 0.34], [0.833, 0.28], [1.0, 0.36], [1.333, 0.28], [1.5, 0.34], [1.833, 0.3]]) add(base + sec, 'rideCymbal', { vel: v, pan: 0.3, room: 0.24 });
    for (const sec of [0.375, 0.875, 1.125, 1.625]) {
      const chord = chordAtBeat(k * 4 + sec / 0.5).chord;
      const ep = CHORDS[chord].ep.slice(-3);
      ep.forEach((m, i) => add(base + sec, 'fmEPiano', { midi: m, dur: 0.11, vel: 0.24, pan: 0.12 - i * 0.1, room: 0.25, index: 1.7, r: 0.14, s: 0.25 }));
    }
  }
  // 86.0–87.0 吸附后的半个小节继续 swing 律动
  add(86.5, 'jazzBass', { midi: 41, dur: 0.34, vel: 0.52, pan: 0, room: 0.22 });
  for (const [sec, v] of [[0.333, 0.28], [0.5, 0.34], [0.833, 0.28]]) add(86.0 + sec, 'rideCymbal', { vel: v, pan: 0.3, room: 0.24 });
  for (const m of [60, 64, 65]) add(86.375, 'fmEPiano', { midi: m, dur: 0.11, vel: 0.24, pan: 0.1, room: 0.25, index: 1.7, r: 0.14, s: 0.25 });
}

// ───────────────────────────── 15 《诺斯费拉图》：默片急促钢琴 + 阴沉教堂管风琴（95.0 通电） ─────────────────────────────
function composeNosferatu(add, s) {
  const notes = melodyAt(s, {});
  notes.forEach((n, i) => {
    add(n.t, 'tackPiano', { midi: n.midi, dur: Math.max(0.12, n.dur * 0.9), vel: 0.72, pan: 0.05, room: 0.3, ring: Math.max(0.32, n.dur + 0.16) });
    if (i % 4 === 0) add(n.t + 0.005, 'tackPiano', { midi: n.midi - 12, dur: n.dur * 0.9, vel: 0.32, pan: -0.2, room: 0.3, ring: 0.45 });
  });
  const dark = [
    { root: 38, tones: [50, 53, 57, 62] },
    { root: 38, tones: [50, 53, 56, 62] },
    { root: 34, tones: [46, 50, 53, 58, 62] },
    { root: 33, tones: [45, 49, 52, 55, 58] },
    { root: 38, tones: [50, 53, 57, 62, 65] },
    { root: 33, tones: [45, 49, 52, 55, 58] },
  ];
  const pat = [0, 1, 2, 1, 2, 3, 2, 1];
  for (let sl = 0; sl < 6; sl++) {
    const t0 = s + sl, d = dark[sl], dur = sl === 5 ? 0.78 : 0.94;
    d.tones.slice(0, 4).forEach((m, j) => add(t0 + (j % 2) * 0.01, 'churchOrgan', { midi: m, dur, vel: 0.42, pan: -0.25 + j * 0.17, room: 0.42 }));
    add(t0, 'churchOrgan', { midi: d.root, kind: 'pedal', dur, vel: 0.55, pan: 0, room: 0.36 });
    if (sl % 2 === 0) add(t0 + 0.01, 'churchOrgan', { midi: d.root - 12, kind: 'pedal', dur: 0.95, vel: 0.32, pan: 0, room: 0.36 });
    for (let i = 0; i < 8; i++) {
      if (sl === 5 && i === 7) break;
      add(t0 + i * 0.125, 'tackPiano', { midi: d.tones[pat[i] % d.tones.length] - 12, dur: 0.12, vel: i % 4 === 0 ? 0.42 : 0.34, pan: -0.28, room: 0.26, ring: 0.26 });
    }
  }
  for (const t of [s, s + 2.0, s + 4.0]) add(t, 'timpani', { vel: 0.34, pan: 0, room: 0.28 });
  // 95.0 影子通电：升频电弧 + 电容啸叫（与 95.0 过框车铃叠加）
  add(CUES.nosferatuElectrify, 'electrify', { dur: 1.0, vel: 0.85, pan: 0, room: 0.25 });
}

// ───────────────────────────── 16 示波器：正弦蜂鸣 + 电子管嗡声（97.0–98.0 旋钮拧错） ─────────────────────────────
function composeOscilloscope(add, s) {
  const notes = melodyAt(s, {});
  notes.forEach((n, i) => {
    if (i >= 8 && i <= 11) {
      add(n.t, 'scopeWarp', { midi: n.midi, dur: n.dur * 1.02, vel: 0.78, pan: i % 2 ? 0.18 : -0.18, room: 0.24 });
    } else {
      add(n.t, 'sineBeep', { midi: n.midi, dur: n.dur * 0.86, vel: 0.68, pan: -0.05, room: 0.22 });
      add(n.t + 0.004, 'sineBeep', { midi: n.midi - 12, dur: n.dur * 0.8, vel: 0.22, pan: 0.3, room: 0.2 });
    }
  });
  // 98.0 瞬间弹回：一声干净的机械开关 + 高八度轻点
  add(CUES.scopeSnap, 'hyoshigi', { vel: 0.26, pan: 0, room: 0.15 });
  add(CUES.scopeSnap, 'sineBeep', { midi: 86, dur: 0.07, vel: 0.32, pan: 0.2, room: 0.2 });
  // 电子管低频嗡声：0.5s 一块，重叠淡入淡出，seek 任意位置都可续上
  for (let t = 0; t < 6.0 - 1e-6; t += 0.5) add(s + t, 'tubeHum', { dur: t > 5.4 ? 0.48 : 0.52, vel: 0.05, room: 0.05 });
}

// ───────────────────────────── 17 8-bit：两方波 + 三角波 + 噪声（四声道）+ 原创金币/1UP ─────────────────────────────
function composePixel(add, s) {
  const notes = melodyAt(s, {});
  notes.forEach((n, i) => {
    const inSfx = n.t >= CUES.pixelCoin - 0.001 && n.t < CUES.pixelOneUp + 0.75;
    add(n.t, 'chipPulse', { midi: n.midi, dur: n.dur * 0.8, vel: inSfx ? 0.5 : 0.7, duty: 0.25, pan: -0.05, room: 0.1 });
    if ([3, 7, 15, 23].includes(i)) add(n.t - 0.0625, 'chipPulse', { midi: n.midi + 12, dur: 0.05, vel: 0.25, duty: 0.125, pan: 0.25, room: 0.1 });
  });
  // pulse 2：16 分琶音和声
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 16; i++) {
      const t = s + k * 2 + i * 0.125;
      if (t >= CUES.pixelCoin - 0.001 && t < CUES.pixelOneUp + 0.75) continue;
      const chord = chordAtBeat(k * 4 + i * 0.25).chord;
      const midi = chordTone(chord, [0, 1, 2, 3][i % 4], 0) + 12;
      add(t, 'chipPulse', { midi, dur: 0.11, vel: 0.28, duty: 0.5, pan: 0.35, room: 0.1 });
    }
  }
  // triangle：8 分贝斯
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 8; i++) {
      const chord = chordAtBeat(k * 4 + i * 0.5).chord, r = CHORDS[chord].bass;
      const midi = [r, r, r + 12, r, r, r, r + 12, r + 7][i];
      add(s + k * 2 + i * 0.25, 'chipTriangle', { midi, dur: 0.21, vel: 0.68, pan: 0, room: 0.08 });
    }
  }
  // noise：鼓
  for (let k = 0; k < 3; k++) {
    const base = s + k * 2;
    for (const [t0, v] of [[0, 0.72], [0.75, 0.4], [1.0, 0.62], [1.75, 0.36]]) add(base + t0, 'chipKick', { vel: v, pan: 0, room: 0.08 });
    for (const [t0, v] of [[0.5, 0.5], [1.5, 0.52]]) add(base + t0, 'chipNoise', { kind: 'snare', vel: v, pan: 0, room: 0.1 });
    for (let i = 0; i < 8; i++) add(base + i * 0.25, 'chipNoise', { kind: i === 7 ? 'openhat' : 'hat', vel: i % 2 ? 0.3 : 0.22, pan: 0.26, room: 0.08 });
  }
  // 原创 8-bit 音效（全部由脉冲/三角/噪声通道合成，非任何现成游戏提示音）
  add(CUES.pixelJump, 'chipJump', { dur: 0.18, vel: 0.62, pan: -0.15, room: 0.1 });
  add(CUES.pixelCoin, 'chipCoin', { vel: 0.95, pan: 0.12, room: 0.12 });
  add(CUES.pixelOneUp, 'chipOneUp', { vel: 0.92, pan: -0.08, room: 0.12 });
}

// ───────────────────────────── 18 早期聊天窗口：MIDI 铃声 + 原创消息提示音打击乐（110.0 窗口抖动） ─────────────────────────────
function composeChat(add, s) {
  const notes = melodyAt(s, {});
  notes.forEach((n, i) => {
    add(n.t, 'midiLead', { midi: n.midi, dur: n.dur * 0.82, vel: 0.68, pan: 0.02, room: 0.24 });
    if (i % 2 === 0) add(n.t + 0.1875, 'midiLead', { midi: n.midi, dur: n.dur * 0.55, vel: 0.2, pan: i % 4 ? -0.28 : 0.28, room: 0.26 });
  });
  for (let k = 0; k < 3; k++) {
    const base = s + k * 2;
    for (let i = 0; i < 16; i++) {
      const chord = chordAtBeat(k * 4 + i * 0.25).chord;
      const midi = chordTone(chord, [0, 1, 2, 3][i % 4], 0) + 12;
      add(base + i * 0.125, 'midiArp', { midi, dur: 0.08, vel: 0.26, decay: 0.1, ratio: 3.0, index: 1.5, pan: i % 2 ? 0.32 : -0.32, room: 0.26 });
    }
    for (let i = 0; i < 8; i++) {
      const chord = chordAtBeat(k * 4 + i * 0.5).chord, r = CHORDS[chord].bass;
      add(base + i * 0.25, 'midiBass', { midi: r + (i === 2 || i === 6 ? 12 : 0), dur: 0.2, vel: i % 2 ? 0.5 : 0.62, pan: 0, room: 0.14 });
    }
    for (const [t0, v] of [[0, 0.68], [0.75, 0.38], [1.0, 0.6], [1.75, 0.34]]) add(base + t0, 'midiKick', { vel: v, pan: 0, room: 0.14 });
    add(base + 0.5, 'midiSnare', { vel: 0.55, pan: 0, room: 0.18 });
    add(base + 1.5, 'midiSnare', { vel: 0.58, pan: 0, room: 0.18 });
    for (let i = 0; i < 8; i++) add(base + i * 0.25 + 0.125, 'midiHat', { vel: i % 2 ? 0.3 : 0.45, pan: 0.25, room: 0.16 });
    const pops = [[0.375, 0.52, 1.0], [0.625, 0.42, 1.18], [1.125, 0.5, 0.89], [1.625, 0.44, 1.26], [1.875, 0.38, 1.0]];
    for (const [t0, v, tr] of pops) add(base + t0, 'msgPop', { vel: v, transpose: tr, pan: Math.floor(t0 * 10) % 2 ? 0.25 : -0.25, room: 0.22 });
  }
  // 110.0 强拍窗口抖动：交替声像的低频撞击 + 金属噪声 + 和弦/低音重拍
  add(CUES.chatShake, 'chatShake', { vel: 0.9, room: 0.26, pan: 0 });
  add(CUES.chatShake, 'midiKick', { vel: 0.8, pan: 0, room: 0.15 });
  add(CUES.chatShake, 'midiSnare', { vel: 0.5, pan: 0, room: 0.2 });
  add(CUES.chatShake, 'midiBass', { midi: 36, dur: 0.3, vel: 0.7, pan: 0, room: 0.14 });
  [72, 76, 79, 84, 88].forEach((m, j) => add(CUES.chatShake, 'midiArp', { midi: m, dur: 0.22, vel: 0.36, decay: 0.25, ratio: 2.0, index: 2.0, pan: -0.3 + j * 0.15, room: 0.26 }));
}

// 19 蒸汽波：全段由 vaporwave.js 的磁带系统发声（无普通乐谱事件）；此处保持空实现。
function composeVaporwave() {}

// ───────────────────────────── 20 竖屏短视频：Pop Beat + 点赞交互音 ─────────────────────────────
function composePop(add, s) {
  const notes = melodyAt(s, {});
  notes.forEach((n, i) => {
    add(n.t, 'popLead', { midi: n.midi, dur: n.dur * 0.85, vel: 0.68, pan: 0.02, room: 0.2 });
    if ([0, 8, 16].includes(i)) add(n.t + 0.004, 'popLead', { midi: n.midi + 12, dur: n.dur * 0.7, vel: 0.22, pan: 0.28, room: 0.22 });
  });
  for (let k = 0; k < 3; k++) {
    const base = s + k * 2;
    for (const [idx, sec] of [0.25, 0.75, 1.25, 1.75].entries()) {
      const chord = chordAtBeat(k * 4 + sec * 2).chord;
      const ep = CHORDS[chord].ep.slice(-3);
      ep.forEach((m, j) => add(base + sec, 'popChord', { midi: m + 12, dur: 0.1, vel: idx % 2 ? 0.36 : 0.3, pan: idx % 2 ? 0.3 : -0.3, room: 0.22 }));
    }
    for (let i = 0; i < 8; i++) {
      if (k === 0 && i === 0) continue; // 119.0 强拍让给过框车铃
      const chord = chordAtBeat(k * 4 + i * 0.5).chord;
      const midi = chordTone(chord, [0, 2, 4, 3, 5, 4, 2, 3][i], 0) + 12;
      add(base + i * 0.25, 'popPluck', { midi, dur: 0.14, vel: i % 2 ? 0.3 : 0.4, pan: i % 2 ? 0.42 : -0.42, room: 0.24 });
    }
    for (let i = 0; i < 8; i++) {
      const chord = chordAtBeat(k * 4 + i * 0.5).chord, r = CHORDS[chord].bass;
      const oct = i === 2 || i === 6 ? 12 : 0, fifth = i === 5 || i === 7 ? 7 : 0;
      add(base + i * 0.25, 'popBass', { midi: r + oct + fifth, dur: 0.19, vel: i % 2 ? 0.55 : 0.68, pan: 0, room: 0.1 });
    }
    for (let beat = 0; beat < 4; beat++) add(base + beat * 0.5, 'popKick', { vel: beat === 0 ? 0.8 : 0.68, pan: 0, room: 0.12 });
    for (const t0 of [0.5, 1.5]) add(base + t0, 'popClap', { vel: 0.6, pan: 0, room: 0.24 });
    for (let i = 0; i < 8; i++) { if (k === 0 && i === 0) continue; const open = i === 3 || i === 7; add(base + i * 0.25, 'popHat', { vel: open ? 0.36 : 0.3, open, pan: 0.25, room: 0.16 }); }
    const likePat = [[0.375, [88, 93], 0.42], [0.875, [86, 91], 0.34], [1.125, [88, 93], 0.38], [1.625, [90, 95], 0.4]];
    if (k === 1) likePat.push([1.875, [88, 93], 0.32]);
    for (const [t0, ns, v] of likePat) add(base + t0, 'likeChime', { notes: ns, vel: v, pan: Math.floor(t0 * 10) % 2 ? 0.3 : -0.3, room: 0.28 });
  }
}

// ───────────────────────────── 21 现代极简 SVG：合成器脉冲 + 干净清澈的现代钢琴 ─────────────────────────────
function composeSvg(add, s) {
  const notes = melodyAt(s, {});
  const vels = [0.76, 0.8, 0.74, 0.7, 0.68, 0.74, 0.8, 0.72, 0.74, 0.78, 0.72, 0.68, 0.66, 0.72, 0.78, 0.7, 0.72, 0.76, 0.72, 0.68, 0.64, 0.66, 0.7, 0.76];
  notes.forEach((n, i) => {
    add(n.t, 'modernPiano', { midi: n.midi, dur: n.dur * 0.98, vel: vels[i], pan: 0.02, room: 0.4, ring: Math.max(0.8, n.dur + 0.45) });
    if (i % 8 === 0) add(n.t + 0.01, 'modernPiano', { midi: n.midi - 12, dur: n.dur * 0.98, vel: 0.25, pan: -0.25, room: 0.38, ring: 0.8 });
  });
  const pat = [0, 2, 4, 3, 2, 4, 5, 3];
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 16; i++) {
      const chord = chordAtBeat(k * 4 + i * 0.25).chord;
      const midi = chordTone(chord, pat[i % 8], 0) + 12;
      add(s + k * 2 + i * 0.125, 'svgPulse', { midi, dur: 0.1, vel: i % 4 === 0 ? 0.5 : 0.4, pan: i % 2 ? 0.4 : -0.4, room: 0.32 });
    }
  }
  const slots = chordSlots(s);
  for (const sl of slots) {
    const c = CHORDS[sl.chord];
    add(sl.t, 'warmPad', { midi: c.tones[1] + 12, dur: 0.95, vel: 0.36, pan: -0.22, room: 0.42 });
    add(sl.t, 'warmPad', { midi: c.tones[3] + 12, dur: 0.95, vel: 0.34, pan: 0.22, room: 0.42 });
    add(sl.t, 'popBass', { midi: c.bass, dur: 0.7, vel: 0.32, pan: 0, room: 0.12 });
    add(sl.t + 0.02, 'modernPiano', { midi: c.bass + 12, dur: 0.6, vel: 0.38, pan: -0.2, room: 0.38, ring: 1.0 });
  }
  for (const [t0, m, v] of [[0, 88, 0.17], [2, 91, 0.15], [4, 88, 0.17], [5, 95, 0.12]]) add(s + t0, 'fmBell', { midi: m, dur: 0.1, vel: v, decay: 0.7, ratio: 2.4, index: 1.0, pan: 0.3, room: 0.45 });
}

// ───────────────────────────── Outro：全时代乐器齐奏，134.0 起随推镜渐弱，141.0 后静音，142.5 只余车铃 ─────────────────────────────
const OUTRO_LEADS = [
  { inst: 'boneFlute', vel: 0.5, pan: -0.42, room: 0.28 },
  { inst: 'egyptHarp', vel: 0.5, pan: 0.36, room: 0.28 },
  { inst: 'bianzhong', vel: 0.33, pan: -0.2, room: 0.28 },
  { inst: 'pipa', vel: 0.46, pan: 0.2, room: 0.24 },
  { inst: 'xiao', vel: 0.48, pan: -0.3, room: 0.38 },
  { inst: 'dizi', vel: 0.38, pan: 0.28, room: 0.3 },
  { inst: 'mayaOcarina', vel: 0.46, pan: -0.14, room: 0.35 },
  { inst: 'sitar', vel: 0.4, pan: 0.4, room: 0.28 },
  { inst: 'xiao', vel: 0.4, pan: 0.14, room: 0.38 },
  { inst: 'gamelanBar', kind: 'saron', vel: 0.46, pan: -0.4, room: 0.3 },
  { inst: 'shamisen', vel: 0.44, pan: 0.28, room: 0.24 },
  { inst: 'violinLead', vel: 0.3, pan: -0.24, room: 0.36 },
  { inst: 'tremoloStrings', vel: 0.26, pan: 0.24, room: 0.3 },
  { inst: 'xylophone', vel: 0.52, pan: -0.36, room: 0.26 },
  { inst: 'tackPiano', vel: 0.38, pan: 0.34, room: 0.24, ring: 0.34 },
  { inst: 'sineBeep', vel: 0.5, pan: -0.12, room: 0.18 },
  { inst: 'chipPulse', duty: 0.25, vel: 0.38, pan: 0.18, room: 0.12 },
  { inst: 'midiLead', vel: 0.48, pan: -0.3, room: 0.24 },
  { inst: 'fmSax', vel: 0.3, pan: 0.3, room: 0.3 },
  { inst: 'popLead', vel: 0.3, pan: -0.14, room: 0.22 },
  { inst: 'modernPiano', vel: 0.46, pan: 0.1, room: 0.32, ring: 0.7 },
  { inst: 'cello', vel: 0.34, pan: -0.45, room: 0.32 },
];

function composeOutro(add, s) {
  // pass 1：131.0–137.0 三小节全员齐奏；pass 2：137.0–141.0 前两小节齐奏（随 filmFade 渐弱，141.0 归零）
  for (let pass = 0; pass < 2; pass++) {
    const passStart = s + pass * 6;
    const fac = pass === 0 ? 1.0 : 0.8;
    const notes = melodyAt(passStart, {});
    for (const lead of OUTRO_LEADS) {
      for (const n of notes) {
        if (pass === 1 && n.idx >= 16) continue; // 第二遍只到 141.0（本地第 8 拍）
        const ev = { midi: n.midi, dur: n.dur * (lead.inst === 'bianzhong' ? 1.25 : 0.92), vel: lead.vel * fac, pan: lead.pan, room: lead.room };
        if (lead.kind) ev.kind = lead.kind;
        if (lead.duty != null) ev.duty = lead.duty;
        if (lead.ring != null) ev.ring = lead.ring;
        add(n.t, lead.inst, ev);
      }
    }
  }
  // 齐奏律动：轻量 pop 鼓组 + 爵士贝斯 + 手鼓 + 低弦铺底，全部在 141.0 前起音
  for (let pass = 0; pass < 2; pass++) {
    const pStart = s + pass * 6;
    const pLen = pass === 0 ? 6.0 : 3.9;
    const fac = pass === 0 ? 1.0 : 0.78;
    for (let barT = pStart; barT < pStart + pLen - 1e-6; barT += 2) {
      const barEnd = Math.min(pStart + pLen, barT + 2);
      const localBar = Math.round((barT - pStart) / 2) % 3;
      for (const [off, v] of [[0, 0.5], [1.0, 0.42]]) if (barT + off < barEnd) add(barT + off, 'popKick', { vel: v * fac, pan: 0, room: 0.14 });
      for (const [off, v] of [[0.5, 0.3], [1.5, 0.32]]) if (barT + off < barEnd) add(barT + off, 'popClap', { vel: v * fac, pan: 0, room: 0.24 });
      for (let i = 0; i < 8; i++) { const tt = barT + i * 0.25; if (tt >= barEnd) break; add(tt, 'popHat', { vel: (i % 2 ? 0.2 : 0.26) * fac, open: i === 7, pan: 0.25, room: 0.16 }); }
      for (const [off, kind, v] of [[0.25, 'mid', 0.26], [0.75, 'hi', 0.22], [1.25, 'mid', 0.22], [1.75, 'hi', 0.2]]) if (barT + off < barEnd) add(barT + off, 'handDrum', { kind, vel: v * fac, pan: off < 1 ? -0.25 : 0.25, room: 0.16 });
      for (let b = 0; b < 4; b++) {
        const tt = barT + b * 0.5;
        if (tt >= barEnd - 0.03) break;
        const chord = chordAtBeat((localBar * 4 + b) % 12).chord, root = CHORDS[chord].bass;
        add(tt, 'jazzBass', { midi: root + (b % 2 ? 7 : 0), dur: 0.3, vel: 0.38 * fac, pan: 0, room: 0.2 });
      }
      const c0 = CHORDS[chordAtBeat((localBar * 4) % 12).chord];
      for (const [m, v] of [[c0.bass, 0.3], [c0.bass + 7, 0.26]]) {
        if (barT < barEnd - 1.0) add(barT, 'lowStrings', { midi: m, dur: Math.min(1.85, barEnd - barT - 0.05), vel: v * fac, pan: m % 2 ? -0.2 : 0.2, room: 0.3 });
      }
    }
  }
  // 两遍齐奏交界 / 尾声结构点：甘美兰大锣轻轻点题（不是车铃）
  add(s + 6.0, 'gamelanGong', { kind: 'gong', midi: 36, vel: 0.32, pan: 0, room: 0.35 });
}

// ───────────────────────────── 链条/齿轮轻声律动（全片律动，情绪留白处让位） ─────────────────────────────
export const CHAIN_LEVEL = [0.58, 0.5, 0.46, 0.52, 0.34, 0.58, 0.46, 0.46, 0.0, 0.46, 0.54, 0.36, 0.36, 0.5, 0.34, 0.24, 0.56, 0.52, 0.0, 0.52, 0.34];

const ERA_COMPOSERS = [
  composeSahara, composeEgypt, composeHan, composeTang, composeSong, composeQingming, composeMaya,
  composeMughal, composeBada, composeWayang, composeUkiyoe, composeStarryNight, composeMunch, composeBauhaus,
  composeNosferatu, composeOscilloscope, composePixel, composeChat, composeVaporwave, composePop, composeSvg,
];

let _cached = null;

/** 编译全片事件（带缓存）。只做纯计算：不触碰 DOM / Web Audio / 时钟。 */
export function compileFilmScore() {
  if (_cached) return _cached;
  const events = [];
  const add = (t, inst, o = {}) => {
    if (!Number.isFinite(t)) throw new Error('非法的音频事件时间: ' + t + ' / ' + inst);
    events.push({ t: r6(t), inst, ...o });
  };
  composeIntro(add);
  for (let i = 0; i < ERA_COMPOSERS.length; i++) ERA_COMPOSERS[i](add, ERA_STARTS[i]);
  composeOutro(add, 131.0);
  // 链条 / 齿轮：16 分反拍轻点；9（独箫）与 19（蒸汽波）保持纯静/磁带，不加
  for (let i = 0; i < CHAIN_LEVEL.length; i++) {
    const lvl = CHAIN_LEVEL[i]; if (!lvl) continue;
    const start = ERA_STARTS[i];
    for (let k = 0; k < 24; k++) {
      const t = start + (k + 0.5) * 0.25;
      add(t, 'chainTick', { vel: lvl * (k % 2 ? 0.34 : 0.42), tone: 5000 + ((k + i) % 3) * 650, ring: 880 + ((k + i) % 4) * 60, pan: (k + i) % 2 ? 0.28 : -0.24 });
    }
  }
  // 23 声车铃：22 个过框边界（精确 BOUNDARIES）+ 142.5 尾声末铃；只在这里出现
  for (const b of BELL_EVENTS) {
    add(b.t, 'bikeBell', { variant: b.kind === 'final' ? 'final' : 'frame', vel: b.kind === 'final' ? 0.96 : 0.88, dur: 0.5 });
  }
  // 分段电平微调（车铃不参与 trim）
  for (const ev of events) {
    if (ev.inst === 'bikeBell') continue;
    let factor = 1;
    if (ev.t < 5) factor = LEVEL_TRIMS.intro;
    else if (ev.t >= 131) factor = LEVEL_TRIMS.outro;
    else factor = LEVEL_TRIMS.eras[Math.min(20, Math.floor((ev.t - 5) / 6))];
    if (factor !== 1) { ev.vel = (ev.vel ?? 0.7) * factor; }
  }
  events.sort((a, b) => a.t - b.t || (a.inst < b.inst ? -1 : a.inst > b.inst ? 1 : 0) || ((a.midi ?? 0) - (b.midi ?? 0)) || ((a.dur ?? 0) - (b.dur ?? 0)));
  const bells = events.filter((e) => e.inst === 'bikeBell').map((e) => e.t);
  const meta = {
    count: events.length,
    bells,
    bellCount: bells.length,
    lastMusicTime: Math.max(...events.filter((e) => e.inst !== 'bikeBell').map((e) => e.t)),
    lastEventTime: events[events.length - 1].t,
    chainTicks: events.filter((e) => e.inst === 'chainTick').length,
  };
  _cached = { events, meta };
  return _cached;
}

/** 仅取事件数组（实时/离线/校验脚本共用）。 */
export function compileFilmEvents() { return compileFilmScore().events; }


