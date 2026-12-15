#!/usr/bin/env node
// 音轨质检：读取程序合成的 WAV，核对格式/时长/峰值/RMS/声道/非静音，并在每个过框时刻分析高频车铃能量，
// 输出 Markdown 与 JSON 报告（默认 docs/qa/audio-report.md / .json）。
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { PANELS, FILM_CUES, DURATION, OUTRO_START } from '../src/beat/timeline.js';
import { decodeWav } from './lib/wav.mjs';
import { ensureDir, formatBytes, PROJECT_ROOT } from './lib/fsutil.mjs';

const HELP = [
  '用法：node tools/qa-audio.mjs [选项]',
  '',
  '检查 WAV 的格式、时长、峰值、RMS、非静音与 22 个过框车铃时刻的高频能量，输出 Markdown / JSON 报告。',
  '',
  '选项：',
  '  --wav <路径>       待检查 WAV（默认 .artifacts/audio/pelican-soundtrack.wav）',
  '  --out <目录>       报告输出目录（默认 docs/qa）',
  '  --report <路径>    Markdown 报告（默认 <out>/audio-report.md）',
  '  --json <路径>      JSON 报告（默认 <out>/audio-report.json）',
  '  --no-fail          自动检查未通过时仍以退出码 0 结束',
  '  --quiet            仅输出最终摘要',
  '  --help             显示本说明',
  '',
  '退出码：0 表示报告已生成且检查全部通过（或使用 --no-fail）；1 表示无法读取 WAV；2 表示自动检查未通过。'
].join('\n');

const BELL_BAND = [1900, 3300];
// 阈值按 143 s 成品音轨的实测余量校准：22 个过框车铃的 1.9–3.3 kHz 频段能量上升为 +15.06…+60.74 dB，宽带 RMS 上升最低 +2.54 dB。
const BELL_RISE_DB = 6;
const BELL_MIN_DETECTED = 22;
const BELL_RMS_RISE_DB = 1.5;
const BELL_RMS_MIN_DETECTED = 22;

function parseArgs(argv) {
  const options = { wav: null, outDir: null, report: null, json: null, noFail: false, quiet: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    let arg = argv[i];
    let inline = null;
    if (arg.startsWith('--') && arg.includes('=')) {
      inline = arg.slice(arg.indexOf('=') + 1);
      arg = arg.slice(0, arg.indexOf('='));
    }
    const value = () => {
      if (inline !== null) return inline;
      i += 1;
      if (i >= argv.length) throw new Error('参数缺少取值：' + arg);
      return argv[i];
    };
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--wav') options.wav = path.resolve(process.cwd(), value());
    else if (arg === '--out') options.outDir = path.resolve(process.cwd(), value());
    else if (arg === '--report') options.report = path.resolve(process.cwd(), value());
    else if (arg === '--json') options.json = path.resolve(process.cwd(), value());
    else if (arg === '--no-fail') options.noFail = true;
    else if (arg === '--quiet') options.quiet = true;
    else throw new Error('未知参数：' + argv[i] + '（使用 --help 查看用法）');
  }
  return options;
}

let quietMode = false;
function log(message) { if (!quietMode) console.log('[qa-audio] ' + message); }

const DB_FLOOR = 1e-12;
function toDb(value) { return 10 * Math.log10(Math.max(value, DB_FLOOR)); }
function round(value, digits = 2) { const factor = 10 ** digits; return Math.round(value * factor) / factor; }

// 原地基 2 FFT，长度必须是 2 的幂。
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const tr = re[i]; re[i] = re[j]; re[j] = tr; const ti = im[i]; im[i] = im[j]; im[j] = ti; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = -2 * Math.PI / len;
    const wRe = Math.cos(angle), wIm = Math.sin(angle);
    for (let i = 0; i < n; i += len) {
      let curRe = 1, curIm = 0;
      for (let j = 0; j < len / 2; j += 1) {
        const uRe = re[i + j], uIm = im[i + j];
        const vRe = re[i + j + len / 2] * curRe - im[i + j + len / 2] * curIm;
        const vIm = re[i + j + len / 2] * curIm + im[i + j + len / 2] * curRe;
        re[i + j] = uRe + vRe; im[i + j] = uIm + vIm;
        re[i + j + len / 2] = uRe - vRe; im[i + j + len / 2] = uIm - vIm;
        const nextRe = curRe * wRe - curIm * wIm; curIm = curRe * wIm + curIm * wRe; curRe = nextRe;
      }
    }
  }
}

const FFT_SIZE = 2048;
const HANN = (() => { const w = new Float64Array(FFT_SIZE); for (let i = 0; i < FFT_SIZE; i += 1) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (FFT_SIZE - 1)); return w; })();

// 在 [startSec, endSec] 内按 20 ms 步长逐帧加 Hann 窗做 FFT，返回指定频带的平均功率（dB）。
function bandPowerDb(mono, sampleRate, startSec, endSec, loHz, hiHz) {
  const first = Math.max(0, Math.round(startSec * sampleRate));
  const last = Math.min(mono.length, Math.round(endSec * sampleRate));
  const hop = Math.max(1, Math.round(0.02 * sampleRate));
  let frames = 0;
  let bandSum = 0;
  const re = new Float64Array(FFT_SIZE);
  const im = new Float64Array(FFT_SIZE);
  for (let start = first; start + FFT_SIZE <= last; start += hop) {
    for (let i = 0; i < FFT_SIZE; i += 1) { re[i] = mono[start + i] * HANN[i]; im[i] = 0; }
    fft(re, im);
    let band = 0;
    for (let k = 1; k < FFT_SIZE / 2; k += 1) {
      const freq = k * sampleRate / FFT_SIZE;
      if (freq >= loHz && freq <= hiHz) band += re[k] * re[k] + im[k] * im[k];
    }
    bandSum += band / (FFT_SIZE * FFT_SIZE);
    frames += 1;
  }
  if (frames === 0) return -120;
  return 10 * Math.log10(Math.max(bandSum / frames, DB_FLOOR));
}

function rmsOverSamples(samples, start, end) {
  const a = Math.max(0, start);
  const b = Math.min(samples.length, end);
  if (b <= a) return 0;
  let sum = 0;
  for (let i = a; i < b; i += 1) { const v = samples[i]; sum += v * v; }
  return sum / (b - a);
}
function windowRmsDb(mono, sampleRate, startSec, endSec) {
  return toDb(rmsOverSamples(mono, Math.round(startSec * sampleRate), Math.round(endSec * sampleRate)));
}

function buildBellAnalysis(mono, sampleRate) {
  const rows = [];
  for (const b of FILM_CUES.bells) {
    const preBand = bandPowerDb(mono, sampleRate, b - 0.30, b - 0.02, BELL_BAND[0], BELL_BAND[1]);
    const postBand = bandPowerDb(mono, sampleRate, b, b + 0.24, BELL_BAND[0], BELL_BAND[1]);
    const bandRise = postBand - preBand;
    const preRms = windowRmsDb(mono, sampleRate, b - 0.14, b - 0.02);
    const postRms = windowRmsDb(mono, sampleRate, b, b + 0.08);
    const rmsRise = postRms - preRms;
    rows.push({
      boundary: b, preBandDb: round(preBand, 2), postBandDb: round(postBand, 2), bandRiseDb: round(bandRise, 2),
      preRmsDb: round(preRms, 2), postRmsDb: round(postRms, 2), rmsRiseDb: round(rmsRise, 2),
      detected: bandRise >= BELL_RISE_DB
    });
  }
  return rows;
}

function cueEvents() {
  const rows = [];
  const push = (label, t, span = 0.22) => { if (Number.isFinite(t)) rows.push({ label, t, start: t, end: t + span }); };
  if (FILM_CUES.scream) push('13 呐喊 · 走调尖叫', FILM_CUES.scream.peak);
  if (FILM_CUES.bauhaus) push('14 包豪斯 · 吸附强拍', FILM_CUES.bauhaus.snap);
  if (FILM_CUES.oscKnob) { push('16 示波器 · 拧错旋钮', FILM_CUES.oscKnob.twist); push('16 示波器 · 拧回复原', FILM_CUES.oscKnob.restore); }
  if (FILM_CUES.pixel) { push('17 像素 · 吃金币', FILM_CUES.pixel.coin, 0.2); push('17 像素 · 1UP 强拍', FILM_CUES.pixel.oneUp); }
  if (FILM_CUES.chatShake) push('18 聊天 · 抖动开始', FILM_CUES.chatShake.start);
  if (FILM_CUES.vaporwave) push('19 蒸汽波 · 跳针开始', FILM_CUES.vaporwave.loopStart, 1.0);
  if (Number.isFinite(FILM_CUES.shortvideoEnd)) push('20 短视频 · 进度走完', Math.max(0, FILM_CUES.shortvideoEnd - 0.1), 0.2);
  if (Number.isFinite(FILM_CUES.outroLastBell)) push('Outro · 最后一声车铃', FILM_CUES.outroLastBell, 0.3);
  return rows;
}

function analyze(buffer) {
  const { info, samples } = decodeWav(buffer);
  const { channels, frames, sampleRate } = info;
  const mono = new Float32Array(frames);
  let peakL = 0, peakR = 0, sumL = 0, sumR = 0, sumMono = 0, clipped = 0, nearClip = 0;
  let cross = 0, sumLL = 0, sumRR = 0, totalL = 0, totalR = 0;
  for (let i = 0; i < frames; i += 1) {
    const l = samples[i * channels];
    const r = channels > 1 ? samples[i * channels + 1] : l;
    const m = (l + r) / 2;
    mono[i] = m;
    const al = Math.abs(l), ar = Math.abs(r);
    if (al > peakL) peakL = al;
    if (ar > peakR) peakR = ar;
    if (al >= 0.999 || ar >= 0.999) clipped += 1;
    if (al >= 0.98 || ar >= 0.98) nearClip += 1;
    sumL += l * l; sumR += r * r; sumMono += m * m;
    cross += l * r; sumLL += l * l; sumRR += r * r; totalL += l; totalR += r;
  }
  const rmsL = Math.sqrt(sumL / frames), rmsR = Math.sqrt(sumR / frames), rmsMono = Math.sqrt(sumMono / frames);
  const dcL = totalL / frames, dcR = totalR / frames;
  const correlation = sumLL > 0 && sumRR > 0 ? cross / Math.sqrt(sumLL * sumRR) : 0;
  // 10 ms 步长、20 ms 窗的短时 RMS：统计静音占比与最长连续静音。
  const windowSize = Math.round(sampleRate * 0.02);
  const hop = Math.round(sampleRate * 0.01);
  const SILENCE_DB = -60;
  let windows = 0, silent = 0, longestSilent = 0, run = 0;
  for (let start = 0; start + windowSize <= frames; start += hop) {
    const level = toDb(rmsOverSamples(mono, start, start + windowSize));
    windows += 1;
    if (level < SILENCE_DB) { silent += 1; run += 1; if (run > longestSilent) longestSilent = run; } else run = 0;
  }
  const sections = [];
  const pushSection = (label, start, end, kind) => {
    const level = windowRmsDb(mono, sampleRate, start, end);
    sections.push({ label, kind, start, end, rmsDb: round(level, 2) });
  };
  pushSection('序幕 Intro', 0, 5, 'intro');
  for (const panel of PANELS) pushSection(String(panel.number).padStart(2, '0') + ' ' + panel.titleZh, panel.start, panel.end, 'panel');
  pushSection('尾声 Outro', OUTRO_START, DURATION, 'outro');
  const bells = buildBellAnalysis(mono, sampleRate);
  const events = cueEvents().map((event) => {
    const rms = windowRmsDb(mono, sampleRate, event.start, event.end);
    const before = windowRmsDb(mono, sampleRate, event.start - 0.25, event.start - 0.02);
    return { ...event, rmsDb: round(rms, 2), beforeDb: round(before, 2), deltaDb: round(rms - before, 2) };
  });
  return {
    info,
    global: {
      peakL: round(peakL, 5), peakR: round(peakR, 5), peakDb: round(toDb(Math.max(peakL, peakR) ** 2), 2),
      rmsLdb: round(toDb(rmsL ** 2), 2), rmsRdb: round(toDb(rmsR ** 2), 2), rmsMonoDb: round(toDb(rmsMono ** 2), 2),
      dcL: round(dcL, 6), dcR: round(dcR, 6), correlation: round(correlation, 4),
      clippedSamples: clipped, nearClipSamples: nearClip,
      silenceWindowRatio: round(silent / Math.max(1, windows), 4), silentWindows: silent, windows,
      longestSilentMs: round(longestSilent * 10, 1)
    },
    sections, bells, events
  };
}

function buildChecks(result) {
  const { info, global, sections, bells } = result;
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });
  add('WAV 格式', info.formatTag === 1 && info.bitsPerSample === 16 && info.channels === 2 && info.sampleRate === 48000, 'PCM ' + info.bitsPerSample + '-bit / ' + info.sampleRate + ' Hz / ' + info.channels + ' 声道（formatTag ' + info.formatTag + '）');
  add('时长', Math.abs(info.duration - DURATION) <= 0.05, info.duration.toFixed(3) + ' s（期望 143.000 s ± 0.05 s；' + info.frames + ' 帧）');
  add('非静音', global.rmsMonoDb > -35 && global.silenceWindowRatio <= 0.05, '整体 RMS ' + global.rmsMonoDb + ' dBFS；低于 -60 dBFS 的 20 ms 窗占比 ' + (global.silenceWindowRatio * 100).toFixed(1) + '%；最长连续静音 ' + global.longestSilentMs + ' ms');
  add('峰值与削波', global.peakDb <= -0.5 && global.clippedSamples === 0, '峰值 ' + global.peakDb + ' dBFS（L ' + global.peakL + ' / R ' + global.peakR + '）；满刻度采样 ' + global.clippedSamples + '；≥ 0.98 采样 ' + global.nearClipSamples);
  add('声道健康', Math.abs(global.rmsLdb - global.rmsRdb) <= 1.5 && global.correlation > 0.2, 'L ' + global.rmsLdb + ' dBFS / R ' + global.rmsRdb + ' dBFS；左右相关系数 ' + global.correlation.toFixed(3) + '；DC L ' + global.dcL + ' / R ' + global.dcR);
  const quietSections = sections.filter((section) => section.rmsDb <= -35);
  add('分段非静音', quietSections.length === 0, '23 段（Intro + 21 版块 + Outro）RMS 最低 ' + Math.min(...sections.map((section) => section.rmsDb)).toFixed(1) + ' dBFS（阈值 -35 dBFS）' + (quietSections.length ? '；过静段落：' + quietSections.map((section) => section.label).join('、') : ''));
  const detected = bells.filter((row) => row.detected).length;
  add('过框车铃高频能量', detected >= BELL_MIN_DETECTED, detected + ' / ' + bells.length + ' 个过框时刻在 ' + BELL_BAND[0] + '–' + BELL_BAND[1] + ' Hz 频段较前窗上升 ≥ ' + BELL_RISE_DB + ' dB（要求全部 ' + BELL_MIN_DETECTED + ' 个）');
  const transient = bells.filter((row) => row.rmsRiseDb >= BELL_RMS_RISE_DB).length;
  add('过框车铃宽带瞬态', transient >= BELL_RMS_MIN_DETECTED, transient + ' / ' + bells.length + ' 个过框时刻 [b, b + 0.08 s] 的 RMS 较 [b − 0.14, b − 0.02 s] 上升 ≥ ' + BELL_RMS_RISE_DB + ' dB（要求全部 ' + BELL_RMS_MIN_DETECTED + ' 个）');
  return checks;
}

function buildMarkdown(result, checks, wavPath, buffer) {
  const { info, global, sections, bells, events } = result;
  const lines = [];
  lines.push('# 《鹈鹕测试》音轨质检报告', '');
  lines.push('本报告由 `node tools/qa-audio.mjs` 生成，读取 `' + path.relative(PROJECT_ROOT, wavPath).split(path.sep).join('/') + '`（' + formatBytes(buffer.length) + '）并做确定性数值分析；过框时刻取自 `timeline.FILM_CUES.bells`。', '');
  lines.push('## 结论', '');
  lines.push('| 检查项 | 结果 | 说明 |', '| --- | --- | --- |');
  for (const check of checks) lines.push('| ' + check.name + ' | ' + (check.ok ? '通过' : '未通过') + ' | ' + check.detail + ' |');
  lines.push('');
  lines.push('## 文件与全局电平', '');
  lines.push('| 项目 | 值 |', '| --- | --- |');
  lines.push('| 编码 | PCM ' + info.bitsPerSample + '-bit · ' + info.sampleRate + ' Hz · ' + info.channels + ' 声道（formatTag ' + info.formatTag + '） |');
  lines.push('| 时长 | ' + info.duration.toFixed(3) + ' s · ' + info.frames + ' 帧 |');
  lines.push('| 峰值 | ' + global.peakDb + ' dBFS（L ' + global.peakL + ' · R ' + global.peakR + '） |');
  lines.push('| RMS | mono ' + global.rmsMonoDb + ' dBFS · L ' + global.rmsLdb + ' dBFS · R ' + global.rmsRdb + ' dBFS |');
  lines.push('| 声道 | L/R 相关 ' + global.correlation.toFixed(3) + ' · DC L ' + global.dcL + ' / R ' + global.dcR + ' |');
  lines.push('| 削波 | 满刻度 ' + global.clippedSamples + ' 采样 · ≥ 0.98 ' + global.nearClipSamples + ' 采样 |');
  lines.push('| 静音 | 低于 -60 dBFS 的 20 ms 窗 ' + global.silentWindows + ' / ' + global.windows + '（' + (global.silenceWindowRatio * 100).toFixed(2) + '%）· 最长连续静音 ' + global.longestSilentMs + ' ms |');
  lines.push('');
  lines.push('## 分段 RMS（Intro + 21 版块 + Outro）', '');
  lines.push('| 段落 | 起止（s） | RMS dBFS |', '| --- | --- | --- |');
  for (const section of sections) lines.push('| ' + section.label + ' | ' + section.start.toFixed(1) + ' – ' + section.end.toFixed(1) + ' | ' + section.rmsDb + ' |');
  lines.push('');
  lines.push('## 22 个过框时刻车铃能量分析', '');
  lines.push('前窗为 b − 0.30–0.02 s，后窗为 b–b+0.24 s；分析 ' + BELL_BAND[0] + '–' + BELL_BAND[1] + ' Hz 频段（车铃 2.3–2.6 kHz 非谐泛音所在区域）内加 Hann 窗 FFT 的平均功率，同时给出宽带 RMS 变化。判定阈值：频段上升 ≥ ' + BELL_RISE_DB + ' dB 且宽带 RMS 上升 ≥ ' + BELL_RMS_RISE_DB + ' dB。实测频段上升 ' + Math.min(...bells.map((row) => row.bandRiseDb)).toFixed(2) + '…+' + Math.max(...bells.map((row) => row.bandRiseDb)).toFixed(2) + ' dB，宽带 RMS 上升 ' + Math.min(...bells.map((row) => row.rmsRiseDb)).toFixed(2) + '…+' + Math.max(...bells.map((row) => row.rmsRiseDb)).toFixed(2) + ' dB。', '');
  lines.push('| # | 过框 b（s） | 前窗频段 dB | 后窗频段 dB | 频段上升 dB | 前窗 RMS dBFS | 后窗 RMS dBFS | RMS 上升 dB | 判定 |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (let index = 0; index < bells.length; index += 1) {
    const row = bells[index];
    lines.push('| ' + String(index + 1).padStart(2, '0') + ' | ' + row.boundary.toFixed(3) + ' | ' + row.preBandDb + ' | ' + row.postBandDb + ' | ' + (row.bandRiseDb >= 0 ? '+' : '') + row.bandRiseDb + ' | ' + row.preRmsDb + ' | ' + row.postRmsDb + ' | ' + (row.rmsRiseDb >= 0 ? '+' : '') + row.rmsRiseDb + ' | ' + (row.detected ? '检出' : '—') + ' |');
  }
  lines.push('');
  lines.push('## 关键 cue 窗口能量', '');
  lines.push('| 事件 | 时刻（s） | 窗口 RMS dBFS | 前 0.25 s RMS dBFS | 变化 dB |', '| --- | --- | --- | --- | --- |');
  for (const event of events) lines.push('| ' + event.label + ' | ' + event.t.toFixed(3) + ' | ' + event.rmsDb + ' | ' + event.beforeDb + ' | ' + (event.deltaDb >= 0 ? '+' : '') + event.deltaDb + ' |');
  lines.push('');
  lines.push('说明：本报告只验证音频文件的客观指标与节拍位置能量，不对音乐主观听感或版权归属作判断；实时 Web Audio 路径与离线渲染共用同一份记谱数据，详见 audio/。', '');
  return lines.join('\n');
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) { console.log(HELP); return 0; }
  quietMode = options.quiet;
  const wavPath = options.wav || path.join(PROJECT_ROOT, '.artifacts', 'audio', 'pelican-soundtrack.wav');
  const outDir = options.outDir || path.join(PROJECT_ROOT, 'docs', 'qa');
  const reportPath = options.report || path.join(outDir, 'audio-report.md');
  const jsonPath = options.json || path.join(outDir, 'audio-report.json');
  let buffer;
  try {
    buffer = await readFile(wavPath);
  } catch (error) {
    console.error('[qa-audio] 无法读取 WAV：' + wavPath + '（' + (error.message || error) + '）');
    console.error('[qa-audio] 请先运行 node tools/render-audio.mjs 生成音轨。');
    return 1;
  }
  log('读取 ' + wavPath + '（' + formatBytes(buffer.length) + '）…');
  const result = analyze(buffer);
  const checks = buildChecks(result);
  const report = {
    tool: 'pelican-qa-audio', version: 1, generatedAt: new Date().toISOString(), wav: wavPath, bytes: buffer.length,
    info: result.info, global: result.global, sections: result.sections, bells: result.bells, events: result.events, checks
  };
  await ensureDir(path.dirname(reportPath));
  await ensureDir(path.dirname(jsonPath));
  await writeFile(reportPath, buildMarkdown(result, checks, wavPath, buffer) + '\n', 'utf8');
  await writeFile(jsonPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  const g = result.global;
  console.log('──────────────── 音轨质检摘要 ────────────────');
  console.log('WAV：' + wavPath);
  console.log('格式：PCM ' + result.info.bitsPerSample + '-bit / ' + result.info.sampleRate + ' Hz / ' + result.info.channels + ' 声道 · ' + result.info.duration.toFixed(3) + ' s · ' + formatBytes(buffer.length));
  console.log('电平：峰值 ' + g.peakDb + ' dBFS · RMS ' + g.rmsMonoDb + ' dBFS（L ' + g.rmsLdb + ' / R ' + g.rmsRdb + '）· 相关 ' + g.correlation + ' · 最长静音 ' + g.longestSilentMs + ' ms');
  console.log('车铃：高频段上升 ≥ ' + BELL_RISE_DB + ' dB 的过框时刻 ' + result.bells.filter((row) => row.detected).length + ' / ' + result.bells.length + ' · 宽带 RMS 上升 ≥ ' + BELL_RMS_RISE_DB + ' dB 的过框时刻 ' + result.bells.filter((row) => row.rmsRiseDb >= BELL_RMS_RISE_DB).length + ' / ' + result.bells.length);
  for (const check of checks) console.log('  [' + (check.ok ? '通过' : '未通过') + '] ' + check.name + '：' + check.detail);
  console.log('报告：' + reportPath + ' · ' + jsonPath);
  const failed = checks.filter((check) => !check.ok);
  if (failed.length && !options.noFail) return 2;
  return 0;
}

const invokedDirectly = Boolean(process.argv[1])
  && path.resolve(process.argv[1]).toLowerCase() === path.resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (invokedDirectly) {
  try {
    process.exitCode = await main();
  } catch (error) {
    console.error('[qa-audio] 失败：' + (error && error.message || error));
    process.exitCode = 1;
  }
}
