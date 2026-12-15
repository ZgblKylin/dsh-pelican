#!/usr/bin/env node
/**
 * 离线 WAV 自检脚本（仅 Node 内置模块，无第三方依赖）。
 * 用法：node audio/verify.mjs [audio/build/pelican_audio.wav]
 * 校验：RIFF/PCM 格式、48000Hz 双声道 16-bit、样本数=143*48000、峰值<1、无削波；
 *       每段 RMS/峰值/频谱质心/过零率；22 个过框点高频能量跃升；Outro 淡出与末铃静默。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DURATION, ERAS, ERA_STARTS, BOUNDARIES, BELL_TIMES, FINAL_BELL, FADE_START, FADE_END } from './score.js';
import { compileFilmScore } from './arrange.js';
import { VAPOR, VAPOR_S1, VAPOR_BAR0, VAPOR_SOURCE_SECONDS } from './vaporwave.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_WAV = path.join(HERE, 'build', 'pelican_audio.wav');
export const DEFAULT_META = path.join(HERE, 'build', 'render-meta.json');

/** 判定阈值（可在此一处查看/调整）。 */
export const THRESHOLDS = {
  sampleRate: 48000,
  frames: DURATION * 48000,
  durations: { intro: 5.0, era: 6.0, outro: 12.0 },
  rmsIntro: 0.06,      // Intro RMS 下限（实测 0.0825）
  rmsEra: 0.08,        // 含过框铃尾的 6s 段 RMS 下限（实测最低 0.0882）
  rmsEraMusic: 0.065,  // 去掉开头 1.45s 车铃尾后的纯音乐 RMS 下限（实测最低 0.0770）
  rmsOutro: 0.08,      // Outro 12s 含末铃 RMS 下限（实测 0.1130）
  rmsVapor: 0.09,      // 蒸汽波段 RMS 下限（实测 0.1145）
  peakCeiling: 0.95,   // 全局峰值天花板（实测 0.8357）
  preFinalBellSilence: 0.0005, // 141.06–142.485 应低于的 RMS（实测 0）
  minDistinctCentroids: 16,   // 21 个时代至少 16 个质心互异（20Hz 分桶）；实测 19
  minCentroidSpread: 3.0,     // 最高/最低质心比；实测 8.19×
  minBoundaryHfUp: 22,        // 22 个过框点全部应出现高频跃升
  minBoundaryHfRatioDb: 8.0,  // 过框高频跃升下限；实测最低 +10.6 dB
};

export function parseWav(buf) {
  if (buf.length < 44) throw new Error('WAV 文件过短');
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('不是 RIFF/WAVE');
  let off = 12, fmt = null, dataOff = -1, dataLen = 0;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') {
      fmt = { audioFormat: buf.readUInt16LE(off + 8), channels: buf.readUInt16LE(off + 10), sampleRate: buf.readUInt32LE(off + 12), byteRate: buf.readUInt32LE(off + 16), blockAlign: buf.readUInt16LE(off + 20), bits: buf.readUInt16LE(off + 22) };
    } else if (id === 'data') { dataOff = off + 8; dataLen = size; }
    off += 8 + size + (size & 1);
  }
  if (!fmt || dataOff < 0) throw new Error('WAV 缺少 fmt/data 块');
  const frames = Math.floor(dataLen / (fmt.blockAlign || fmt.channels * fmt.bits / 8));
  return { ...fmt, frames, dataOff, dataLen, duration: frames / fmt.sampleRate, riffSize: buf.readUInt32LE(4), fileBytes: buf.length };
}

export function decodeWav(buf, info) {
  const frames = info.frames, ch = info.channels;
  const L = new Float32Array(frames), R = new Float32Array(frames);
  let off = info.dataOff;
  for (let i = 0; i < frames; i++) {
    L[i] = buf.readInt16LE(off) / 32768; off += 2;
    if (ch > 1) { R[i] = buf.readInt16LE(off) / 32768; off += 2; } else R[i] = L[i];
    if (ch > 2) off += (ch - 2) * 2;
  }
  return { L, R };
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const a = re[i]; re[i] = re[j]; re[j] = a; const b = im[i]; im[i] = im[j]; im[j] = b; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wlr = Math.cos(ang), wli = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wr = 1, wi = 0;
      for (let j = 0; j < len / 2; j++) {
        const a = i + j, b = a + len / 2;
        const vr = re[b] * wr - im[b] * wi, vi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - vr; im[b] = im[a] - vi; re[a] += vr; im[a] += vi;
        const nwr = wr * wlr - wi * wli; wi = wr * wli + wi * wlr; wr = nwr;
      }
    }
  }
}

/** 单段：RMS、峰值、过零率、平均频谱质心。 */
function sectionStats(L, R, sr, startFrame, endFrame) {
  const n = Math.max(0, endFrame - startFrame);
  let sum = 0, peak = 0;
  for (let i = startFrame; i < endFrame; i++) {
    const a = L[i], b = R[i];
    sum += a * a + b * b;
    const aa = a < 0 ? -a : a, bb = b < 0 ? -b : b;
    if (aa > peak) peak = aa; if (bb > peak) peak = bb;
  }
  const rms = Math.sqrt(sum / Math.max(1, n * 2));
  // 单声道混合：过零率
  const mono = new Float32Array(n);
  let zc = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    const v = (L[startFrame + i] + R[startFrame + i]) * 0.5; mono[i] = v;
    if (i > 0 && ((prev < 0 && v >= 0) || (prev >= 0 && v < 0))) zc++;
    prev = v;
  }
  const zcr = n > 1 ? zc / (n - 1) : 0;
  // 频谱质心：Hann 窗 4096 点，最多 64 帧均匀铺满
  const N = 4096, half = N / 2;
  let centroid = 0, magTotal = 0;
  if (n >= N) {
    const window = new Float64Array(N);
    for (let i = 0; i < N; i++) window[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
    const maxFrames = 64, step = Math.max(1, Math.floor((n - N) / maxFrames));
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let f = 0; f < maxFrames; f++) {
      const off = f * step; if (off + N > n) break;
      let mean = 0; for (let i = 0; i < N; i++) mean += mono[off + i]; mean /= N;
      for (let i = 0; i < N; i++) { re[i] = (mono[off + i] - mean) * window[i]; im[i] = 0; }
      fft(re, im);
      let wsum = 0, csum = 0;
      for (let k = 1; k < half; k++) {
        const mag = Math.hypot(re[k], im[k]);
        wsum += mag; csum += mag * (k * sr / N);
      }
      if (wsum > 1e-9) { centroid += csum; magTotal += wsum; }
    }
    centroid = magTotal > 1e-9 ? centroid / magTotal : 0;
  }
  return { frames: n, duration: n / sr, rms, rmsDb: 20 * Math.log10(Math.max(1e-12, rms)), peak, peakDb: 20 * Math.log10(Math.max(1e-12, peak)), zcr, zcrPerSec: zcr * sr, centroidHz: centroid };
}

/** 高频（一阶差分）能量：用于观察过框瞬间车铃带来的高频瞬态。 */
function hfRms(L, R, a, b) {
  const sr = L.length ? (DURATION * 48000 / L.length) : 48000; // not used; only frame indexes passed
  let s = 0, n = 0, prevL = 0, prevR = 0;
  for (let i = a; i < b; i++) {
    const dl = L[i] - (i > 0 ? L[i - 1] : L[i]), dr = R[i] - (i > 0 ? R[i - 1] : R[i]);
    s += dl * dl + dr * dr; n += 2;
  }
  return Math.sqrt(s / Math.max(1, n));
}

export function analyzeWavBuffer(buf, meta = null) {
  const info = parseWav(buf);
  const failures = [];
  const expectFrames = Math.round(THRESHOLDS.frames);
  if (info.sampleRate !== THRESHOLDS.sampleRate) failures.push('sampleRate ' + info.sampleRate + ' != 48000');
  if (info.channels !== 2) failures.push('channels ' + info.channels + ' != 2');
  if (info.bits !== 16 || info.audioFormat !== 1) failures.push('不是 16-bit PCM');
  if (info.frames !== expectFrames) failures.push('frames ' + info.frames + ' != ' + expectFrames);
  if (Math.abs(info.duration - DURATION) > 1e-9) failures.push('duration != 143.0');
  if (info.dataLen !== expectFrames * 2 * 2) failures.push('data length != frames*4');
  if (info.fileBytes !== 44 + info.dataLen) failures.push('WAV 文件字节数异常: ' + info.fileBytes);
  if (meta && meta.nonFinite != null && meta.nonFinite !== 0) failures.push('页面渲染缓冲出现 nonFinite: ' + meta.nonFinite);

  const { L, R } = decodeWav(buf, info);
  const sr = info.sampleRate;
  // 全片峰值 / 削波
  let globalPeak = 0, clipped = 0, finite = true;
  for (let i = 0; i < info.frames; i++) {
    for (const x of [L[i], R[i]]) {
      if (!Number.isFinite(x)) finite = false;
      const a = Math.abs(x); if (a > globalPeak) globalPeak = a;
      if (a >= 32767 / 32768) clipped++;
    }
  }
  if (!finite) failures.push('解码出现非有限值');
  if (globalPeak >= THRESHOLDS.peakCeiling) failures.push('峰值过高: ' + globalPeak);
  if (clipped > 0) failures.push('削波样本数: ' + clipped);

  const sections = [];
  const addSection = (kind, id, name, t0, t1) => {
    const st = sectionStats(L, R, sr, Math.round(t0 * sr), Math.round(t1 * sr));
    const row = { kind, id, name, start: t0, end: t1, ...st };
    sections.push(row);
    return row;
  };
  addSection('intro', 'intro', 'Intro', 0, 5);
  ERAS.forEach((e) => addSection('era', e.id, e.zh, e.start, e.end));
  addSection('outro', 'outro', 'Outro', 131, 143);
  // 纯音乐 RMS：去掉每个时代开头 1.45s（车铃在每道边界都会响，会显著抬高安静时代的整段数字）
  for (const s of sections) {
    if (s.kind !== 'era') continue;
    const m = sectionStats(L, R, sr, Math.round((s.start + 1.45) * sr), Math.round(s.end * sr));
    s.musicRms = m.rms; s.musicRmsDb = m.rmsDb; s.musicPeak = m.peak;
  }

  // RMS 阈值
  for (const s of sections) {
    const min = s.kind === 'intro' ? THRESHOLDS.rmsIntro : s.kind === 'era' ? THRESHOLDS.rmsEra : THRESHOLDS.rmsOutro;
    if (!(s.rms > min)) failures.push('RMS 低于阈值: ' + s.id + ' ' + s.rms.toFixed(4) + ' < ' + min);
  }
  for (const s of sections) {
    if (s.kind === 'era' && !(s.musicRms > THRESHOLDS.rmsEraMusic)) failures.push('去铃尾音乐 RMS 低于阈值: ' + s.id + ' ' + s.musicRms.toFixed(4) + ' < ' + THRESHOLDS.rmsEraMusic);
  }
  // 频谱质心 / 过零率差异（不是简单重复）
  const eras = sections.filter((s) => s.kind === 'era');
  for (const s of eras) {
    if (!(s.centroidHz > 0)) failures.push('无频谱质心: ' + s.id);
  }
  const centroids = eras.map((s) => s.centroidHz);
  const distinctCentroids = new Set(centroids.map((c) => Math.round(c / 20))).size;
  const spread = Math.max(...centroids) / Math.max(1e-9, Math.min(...centroids));
  const zcrSpread = Math.max(...eras.map((s) => s.zcrPerSec)) / Math.max(1e-9, Math.min(...eras.map((s) => s.zcrPerSec)));
  if (distinctCentroids < THRESHOLDS.minDistinctCentroids) failures.push('质心差异版块数不足: ' + distinctCentroids);
  if (spread < THRESHOLDS.minCentroidSpread) failures.push('质心跨度不足: ' + spread.toFixed(3));
  const vapor = eras.find((s) => s.id === 's19_vaporwave');
  if (vapor && !(vapor.rms > THRESHOLDS.rmsVapor)) failures.push('蒸汽波 RMS 低于阈值: ' + vapor.rms.toFixed(4));

  // 过框铃：22 个边界 + 142.5 末铃，检查高频差分能量与短窗 RMS
  const boundaries = [];
  let hfUpCount = 0;
  for (let b = 0; b < BOUNDARIES.length; b++) {
    const T = BOUNDARIES[b], iT = Math.round(T * sr);
    const beforeA = Math.round((T - 0.14) * sr), beforeB = Math.round((T - 0.015) * sr);
    const afterA = Math.round((T + 0.008) * sr), afterB = Math.round((T + 0.30) * sr);
    const hfBefore = hfRms(L, R, beforeA, beforeB), hfAfter = hfRms(L, R, afterA, afterB);
    const ratioDb = 20 * Math.log10(Math.max(1e-12, hfAfter) / Math.max(1e-12, hfBefore));
    if (ratioDb > THRESHOLDS.minBoundaryHfRatioDb) hfUpCount++;
    boundaries.push({ boundary: b, T, hfBefore, hfAfter, hfRatioDb: ratioDb, up: ratioDb > THRESHOLDS.minBoundaryHfRatioDb });
  }
  if (hfUpCount < THRESHOLDS.minBoundaryHfUp) failures.push('过框高频跃升数不足: ' + hfUpCount + '/22');
  // 末铃与静默
  const fb = FINAL_BELL, fi = Math.round(fb * sr);
  const hfFinal = hfRms(L, R, fi + Math.round(0.006 * sr), fi + Math.round(0.32 * sr));
  const hfBeforeFinal = hfRms(L, R, Math.round((fb - 0.9) * sr), Math.round((fb - 0.03) * sr));
  const finalRatioDb = 20 * Math.log10(Math.max(1e-12, hfFinal) / Math.max(1e-12, hfBeforeFinal));
  const preSilence = sectionStats(L, R, sr, Math.round((FADE_END + 0.06) * sr), Math.round((fb - 0.015) * sr));
  const tailAfterBell = sectionStats(L, R, sr, Math.round(142.96 * sr), info.frames);
  if (!(hfFinal > 0.01)) failures.push('142.5 末铃高频能量过低: ' + hfFinal);
  if (!(finalRatioDb > 20)) failures.push('142.5 末铃相对前静默区不显著: ' + finalRatioDb.toFixed(1) + 'dB');
  if (!(preSilence.rms < THRESHOLDS.preFinalBellSilence)) failures.push('141.0 后至末铃前未静音: RMS ' + preSilence.rms);
  if (!(tailAfterBell.peak < 0.05)) failures.push('末铃尾部在 143s 前未收干净: peak ' + tailAfterBell.peak);
  // Outro 渐弱趋势
  const fadeWindows = [[131, 134], [134, 136], [136, 138], [138, 140], [140, 141], [141, 142.45]].map(([a, b]) => {
    const st = sectionStats(L, R, sr, Math.round(a * sr), Math.round(b * sr));
    return { start: a, end: b, rms: st.rms, rmsDb: st.rmsDb };
  });
  if (!(fadeWindows[0].rms > fadeWindows[1].rms || fadeWindows[1].rms > 0)) failures.push('Outro 前段 RMS 异常');
  if (!(fadeWindows[4].rms < fadeWindows[0].rms * 0.15)) failures.push('Outro 渐弱不明显: ' + fadeWindows[4].rms.toFixed(4));
  if (!(fadeWindows[5].rms < THRESHOLDS.preFinalBellSilence)) failures.push('Outro 141.0–142.45 未接近静音: ' + fadeWindows[5].rms.toFixed(5));

  // 乐谱结构校验（与音频独立的确定性检查）
  const score = compileFilmScore();
  const bells = score.events.filter((e) => e.inst === 'bikeBell').map((e) => e.t);
  const expectBells = [...BELL_TIMES, FINAL_BELL];
  if (bells.length !== 23) failures.push('车铃事件数不是 23: ' + bells.length);
  for (let i = 0; i < expectBells.length; i++) if (Math.abs(bells[i] - expectBells[i]) > 1e-6) failures.push('车铃时刻不符: ' + i + ' ' + bells[i]);
  const musicAfter141 = score.events.filter((e) => e.inst !== 'bikeBell' && e.t >= FADE_END - 1e-6);
  if (musicAfter141.length) failures.push('141.0 后仍有乐器/链噪事件: ' + musicAfter141.length);
  const afterFinal = score.events.filter((e) => e.t > FINAL_BELL + 1e-6);
  if (afterFinal.length) failures.push('142.5 后仍有事件: ' + afterFinal.length);
  const vaporCheck = {
    rate: VAPOR.rate,
    sourceBpm: VAPOR.sourceBpm,
    filmBpm: VAPOR.sourceBpm * VAPOR.rate,
    keyShift: VAPOR.keyShift,
    sourceSeconds: VAPOR_SOURCE_SECONDS,
    bar0Start: VAPOR_BAR0,
    bar1StartAtFilm115: VAPOR_S1,
    loopCount: VAPOR.loopCount,
    loopLen: VAPOR.loopLen,
    warpShiftCentsFromLoop: Math.round(1200 * Math.log2(VAPOR.rate)),
  };
  if (Math.abs(vaporCheck.filmBpm - 120) > 0.05) failures.push('蒸汽波胶片速度不等于 120 BPM: ' + vaporCheck.filmBpm);
  if (Math.abs(vaporCheck.keyShift - 4) !== 0) failures.push('蒸汽波源调性不是 +4 半音');
  if (vaporCheck.loopCount !== 4 || Math.abs(vaporCheck.loopLen - 0.25) > 1e-9) failures.push('蒸汽波跳针参数不是 4×半拍');

  const report = {
    ok: failures.length === 0,
    failures,
    wav: { path: null, bytes: buf.length, sampleRate: info.sampleRate, channels: info.channels, bits: info.bits, frames: info.frames, duration: info.duration, globalPeak, clipped, finite },
    score: score.meta,
    thresholds: THRESHOLDS,
    sections,
    boundaries,
    finalBell: { t: fb, hfRatioDb: finalRatioDb, hfAfter: hfFinal, preSilenceRms: preSilence.rms, preSilencePeak: preSilence.peak, tailPeak: tailAfterBell.peak, tailRms: tailAfterBell.rms },
    fadeWindows,
    diversity: { distinctCentroids, centroidSpread: spread, zcrSpread },
    vaporCheck,
    meta: meta || null,
  };
  return report;
}

export function formatReport(r) {
  const lines = [];
  const f3 = (x) => (x >= 0 ? ' ' : '') + Number(x).toFixed(3);
  lines.push('=== 《鹈鹕测试》离线音频自检 ===');
  lines.push('WAV: ' + r.wav.bytes + ' bytes | ' + r.wav.sampleRate + 'Hz | ' + r.wav.channels + 'ch | ' + r.wav.bits + '-bit | ' + r.wav.frames + ' frames | ' + r.wav.duration.toFixed(4) + 's');
  lines.push('全局峰值: ' + r.wav.globalPeak.toFixed(5) + ' (削波样本 ' + r.wav.clipped + ') | finite=' + r.wav.finite + ' | 事件 ' + r.score.count + ' | 车铃 ' + r.score.bellCount + ' | 最后乐器事件 ' + r.score.lastMusicTime + 's');
  lines.push('');
  lines.push('段名                    时长s    RMS       dBFS    峰值      质心Hz   过零/秒');
  for (const s of r.sections) {
    lines.push((s.kind === 'era' ? ('E' + String(r.sections.filter(x => x.kind === 'era').indexOf(s) + 1).padStart(2, '0') + ' ') : '   ') + s.name.padEnd(20) + ' ' + s.duration.toFixed(2).padStart(5) + '   ' + s.rms.toFixed(4).padStart(7) + '  ' + f3(s.rmsDb).padStart(7) + '  ' + s.peak.toFixed(4).padStart(6) + '  ' + s.centroidHz.toFixed(0).padStart(7) + '  ' + s.zcrPerSec.toFixed(0).padStart(7));
  }
  lines.push('去铃尾纯音乐 RMS（各时代 start+1.45s..end）：' + r.sections.filter((s) => s.kind === 'era').map((s) => s.musicRms.toFixed(3)).join(' '));
  lines.push('');
  lines.push('过框高频跃升（一阶差分 RMS，前窗 T-0.14..-0.015 / 后窗 T+0.008..+0.30）：');
  lines.push(r.boundaries.map((b) => b.T + 's:' + (b.hfRatioDb >= 0 ? '+' : '') + b.hfRatioDb.toFixed(1) + 'dB' + (b.up ? '' : '(!)')).join('  '));
  lines.push('过框跃升数: ' + r.boundaries.filter((b) => b.up).length + '/22');
  lines.push('终铃: @' + r.finalBell.t + 's 跃升 ' + r.finalBell.hfRatioDb.toFixed(1) + ' dB | 141.06–142.485 静默 RMS ' + r.finalBell.preSilenceRms.toFixed(6) + ' (peak ' + r.finalBell.preSilencePeak.toFixed(5) + ') | 末尾 RMS ' + r.finalBell.tailRms.toFixed(5) + ' peak ' + r.finalBell.tailPeak.toFixed(5));
  lines.push('Outro 渐弱窗: ' + r.fadeWindows.map((w) => w.start + '-' + w.end + 's ' + w.rms.toFixed(4)).join(' | '));
  lines.push('时代差异: 质心 distinct=' + r.diversity.distinctCentroids + '/21, 跨度=' + r.diversity.centroidSpread.toFixed(2) + '×, ZCR 跨度=' + r.diversity.zcrSpread.toFixed(2) + '×');
  lines.push('蒸汽波: source ' + r.vaporCheck.sourceBpm + ' BPM × ' + r.vaporCheck.rate.toFixed(7) + ' = ' + r.vaporCheck.filmBpm.toFixed(3) + ' BPM, +' + r.vaporCheck.keyShift + ' 半音, loop ' + r.vaporCheck.loopCount + '×' + r.vaporCheck.loopLen + 's');
  if (r.failures.length) { lines.push(''); lines.push('FAILED (' + r.failures.length + '):'); for (const f of r.failures) lines.push('  ✗ ' + f); }
  else lines.push('全部校验通过 ✔');
  return lines.join('\n');
}

export function verifyWavFile(wavPath = DEFAULT_WAV, metaPath = DEFAULT_META) {
  const buf = fs.readFileSync(wavPath);
  let meta = null;
  try { if (metaPath && fs.existsSync(metaPath)) meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch {}
  const report = analyzeWavBuffer(buf, meta);
  report.wav.path = wavPath;
  return report;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const wavPath = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_WAV;
  const metaPath = path.join(path.dirname(wavPath), 'render-meta.json');
  let report;
  try {
    report = verifyWavFile(wavPath, metaPath);
  } catch (err) {
    console.error('校验失败（无法读取/解析）:', err && err.stack || err);
    process.exit(1);
  }
  console.log(formatReport(report));
  const outPath = path.join(path.dirname(wavPath), 'verification.json');
  try { fs.writeFileSync(outPath, JSON.stringify(report, null, 2)); console.log('报告已写入 ' + outPath); } catch {}
  if (!report.ok) process.exitCode = 1;
}
