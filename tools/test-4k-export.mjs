#!/usr/bin/env node
// 4K 导出选项自检（纯 Node，不启动 Chrome 或 ffmpeg）：验证 buildEncodeArgs 的默认/4K 滤镜与 H.264 level、
// validateProbe 的分辨率/level 判定、两个 CLI 的 4K 开关解析，以及默认/显式输出与报告路径策略。
// 用法：node tools/test-4k-export.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildEncodeArgs, validateProbe } from './lib/ffmpeg.mjs';
import {
  parse4kToken, resolveVideoOutputPath, resolveExportReportPath, encodeReportFileName,
  outputResolution, videoFilterFor, h264LevelNumber, h264LevelLabel,
  VIDEO_FILTER_1080P, VIDEO_FILTER_4K, OUTPUT_1080P, OUTPUT_4K
} from './lib/export-options.mjs';
import { parseArgs as parseRenderArgs } from './render-video.mjs';
import { parseArgs as parseExportArgs } from './export-film.mjs';

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed += 1; console.log('  ✓ ' + name); }
  catch (error) { failures.push({ name, error }); console.log('  ✗ ' + name + '：' + (error && error.message || error)); }
}
function argAfter(args, flag) {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}
function assertArgsContain(args, sequence) {
  for (let i = 0; i + sequence.length <= args.length; i += 1) {
    let same = true;
    for (let k = 0; k < sequence.length; k += 1) if (args[i + k] !== sequence[k]) { same = false; break; }
    if (same) return true;
  }
  return false;
}
const baseArgs = {
  pattern: 'C:/frames/frame-%06d.png', fps: 60, startNumber: 1800, frameCount: 120,
  audioPath: 'C:/audio/pelican-soundtrack.wav', audioStart: 30, output: 'C:/out/clip.mp4'
};

console.log('buildEncodeArgs：默认 1080p 编码参数');
test('默认 fps=60 使用 High@L4.2、BT.709 滤镜且不含 3840/lanczos', () => {
  const args = buildEncodeArgs(baseArgs);
  assert.equal(argAfter(args, '-level'), '4.2');
  assert.equal(argAfter(args, '-profile:v'), 'high');
  assert.equal(argAfter(args, '-pix_fmt'), 'yuv420p');
  assert.equal(argAfter(args, '-vf'), VIDEO_FILTER_1080P);
  assert.equal(argAfter(args, '-vf'), 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p');
  assert.equal(argAfter(args, '-colorspace'), 'bt709');
  assert.equal(argAfter(args, '-color_trc'), 'bt709');
  assert.equal(argAfter(args, '-color_primaries'), 'bt709');
  assert.equal(argAfter(args, '-color_range'), 'tv');
  const joined = args.join(' ');
  assert.ok(!joined.includes('3840'), '默认参数不应出现 3840');
  assert.ok(!joined.includes('2160'), '默认参数不应出现 2160');
  assert.ok(!joined.includes('lanczos'), '默认参数不应出现 lanczos');
  assert.equal(argAfter(args, '-framerate'), '60');
  assert.equal(argAfter(args, '-start_number'), '1800');
  assert.equal(args[args.length - 1], 'C:/out/clip.mp4');
});
test('默认 fps=30 仍为 High@L4.2', () => {
  assert.equal(argAfter(buildEncodeArgs({ ...baseArgs, fps: 30 }), '-level'), '4.2');
});
console.log('buildEncodeArgs：4K 上采样参数');
test('4K + fps=60 使用 lanczos 3840×2160 滤镜与 High@L5.2', () => {
  const args = buildEncodeArgs({ ...baseArgs, is4k: true });
  assert.equal(argAfter(args, '-level'), '5.2');
  assert.equal(argAfter(args, '-profile:v'), 'high');
  assert.equal(argAfter(args, '-pix_fmt'), 'yuv420p');
  const vf = argAfter(args, '-vf');
  assert.equal(vf, VIDEO_FILTER_4K);
  assert.equal(vf, 'scale=3840:2160:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p');
  assert.ok(vf.includes('scale=3840:2160:flags=lanczos'));
  assert.ok(vf.includes('out_color_matrix=bt709'));
  assert.ok(vf.includes('out_range=tv'));
  assert.ok(vf.endsWith('format=yuv420p'));
  assert.equal(argAfter(args, '-colorspace'), 'bt709');
  assert.equal(argAfter(args, '-color_trc'), 'bt709');
  assert.equal(argAfter(args, '-color_primaries'), 'bt709');
  assert.equal(argAfter(args, '-color_range'), 'tv');
  assert.equal(argAfter(args, '-framerate'), '60');
  assert.equal(args[args.length - 1], 'C:/out/clip.mp4');
});
test('4K + fps=30 使用 High@L5.1，滤镜不变', () => {
  const args = buildEncodeArgs({ ...baseArgs, fps: 30, is4k: true });
  assert.equal(argAfter(args, '-level'), '5.1');
  assert.equal(argAfter(args, '-vf'), VIDEO_FILTER_4K);
});
test('4K + fps=25 使用 High@L5.1；4K + fps=48/120 使用 High@L5.2', () => {
  assert.equal(argAfter(buildEncodeArgs({ ...baseArgs, fps: 25, is4k: true }), '-level'), '5.1');
  assert.equal(argAfter(buildEncodeArgs({ ...baseArgs, fps: 48, is4k: true }), '-level'), '5.2');
  assert.equal(argAfter(buildEncodeArgs({ ...baseArgs, fps: 120, is4k: true }), '-level'), '5.2');
});
test('4K 输入仍是源 PNG 序列，仅编码阶段添加滤镜，不出现缩放输入选项', () => {
  const args = buildEncodeArgs({ ...baseArgs, is4k: true });
  assertArgsContain(args, ['-f', 'image2']);
  assert.equal(argAfter(args, '-framerate'), '60');
  assert.equal(args[args.indexOf('-i') + 1], baseArgs.pattern);
  assert.ok(!args.includes('3840x2160'));
  assert.ok(!args.includes('1920x1080'));
});
console.log('level / 滤镜 / 分辨率辅助函数');
test('h264LevelNumber 与 h264LevelLabel', () => {
  assert.equal(h264LevelNumber({ is4k: false, fps: 60 }), 42);
  assert.equal(h264LevelNumber({ is4k: true, fps: 60 }), 52);
  assert.equal(h264LevelNumber({ is4k: true, fps: 30 }), 51);
  assert.equal(h264LevelLabel(42), '4.2');
  assert.equal(h264LevelLabel(51), '5.1');
  assert.equal(h264LevelLabel(52), '5.2');
  assert.deepEqual(outputResolution(false), OUTPUT_1080P);
  assert.deepEqual(outputResolution(true), OUTPUT_4K);
  assert.equal(videoFilterFor(false), VIDEO_FILTER_1080P);
  assert.equal(videoFilterFor(true), VIDEO_FILTER_4K);
});
console.log('4K 开关解析');
test('parse4kToken 识别所有约定写法', () => {
  for (const token of ['-4k', '-4K', '--4k', '--4K', '--4k=true', '--4k=1', '--4K=TRUE', '-4K=1', '--4k=yes', '--4k=on']) {
    assert.equal(parse4kToken(token), true, token + ' 应为 true');
  }
  for (const token of ['--4k=false', '--4k=0', '-4K=off', '--4K=no']) {
    assert.equal(parse4kToken(token), false, token + ' 应为 false');
  }
  for (const token of ['--fps', '--4k-file', '-4', '4k', '--clr']) assert.equal(parse4kToken(token), undefined, token + ' 不应匹配');
  assert.throws(() => parse4kToken('--4k=maybe'));
});
test('render-video parseArgs：-4k/-4K/--4k/--4K 与 =true/1/0/false', () => {
  assert.equal(parseRenderArgs([]).is4k, false);
  assert.equal(parseRenderArgs([]).out, null);
  for (const flag of ['-4k', '-4K', '--4k', '--4K', '--4k=true', '--4k=1', '--4K=TRUE']) {
    const options = parseRenderArgs([flag]);
    assert.equal(options.is4k, true, flag);
  }
  assert.equal(parseRenderArgs(['--4k=false']).is4k, false);
  assert.equal(parseRenderArgs(['--4k=0']).is4k, false);
  assert.throws(() => parseRenderArgs(['--4k=maybe']));
  const options = parseRenderArgs(['-4k', '--fps', '60', '--from', '30', '--to', '32', '--out', path.resolve('tmp-4k/clip.mp4'), '--encode-only']);
  assert.equal(options.is4k, true);
  assert.equal(options.fps, 60);
  assert.equal(options.from, 30);
  assert.equal(options.to, 32);
  assert.equal(options.encodeOnly, true);
  assert.equal(options.out, path.resolve('tmp-4k/clip.mp4'));
  assert.equal(parseRenderArgs(['--4k', '--out', path.resolve('tmp-4k/clip.mp4')]).out, path.resolve('tmp-4k/clip.mp4'));
});
test('export-film parseArgs：4K 开关、--out、--report', () => {
  const defaults = parseExportArgs([]);
  assert.equal(defaults.is4k, false);
  assert.equal(defaults.out, null);
  assert.equal(defaults.report, null);
  for (const flag of ['-4k', '-4K', '--4k', '--4K', '--4k=true', '--4k=1']) assert.equal(parseExportArgs([flag]).is4k, true, flag);
  assert.equal(parseExportArgs(['--4k=false']).is4k, false);
  assert.equal(parseExportArgs(['--4k=0']).is4k, false);
  assert.throws(() => parseExportArgs(['--4k=maybe']));
  const options = parseExportArgs(['-4k', '--skip-frames', '--out', path.resolve('tmp-4k/custom.mp4'), '--report', path.resolve('tmp-4k/custom-report.json')]);
  assert.equal(options.is4k, true);
  assert.equal(options.skipFrames, true);
  assert.equal(options.out, path.resolve('tmp-4k/custom.mp4'));
  assert.equal(options.report, path.resolve('tmp-4k/custom-report.json'));
});
console.log('输出与报告路径策略');
const root = path.resolve('synthetic-root');
const default1080 = path.join(root, 'out', 'pelican-test-1080p.mp4');
const default4k = path.join(root, 'out', 'pelican-test-4k.mp4');
test('默认输出：1080p → pelican-test-1080p.mp4；4K → pelican-test-4k.mp4', () => {
  assert.equal(resolveVideoOutputPath({ root }), default1080);
  assert.equal(resolveVideoOutputPath({ is4k: false, root }), default1080);
  assert.equal(resolveVideoOutputPath({ is4k: true, root }), default4k);
});
test('显式 --out 优先于 4K 默认文件名', () => {
  const custom = path.join(root, 'custom', 'my-video.mp4');
  assert.equal(resolveVideoOutputPath({ is4k: true, out: custom, root }), custom);
  assert.equal(resolveVideoOutputPath({ is4k: false, out: custom, root }), custom);
});
test('默认报告：1080p → export-report.json；4K → export-report-4k.json（不互相覆盖）', () => {
  const r1080 = resolveExportReportPath({ is4k: false, videoOut: default1080, root });
  const r4k = resolveExportReportPath({ is4k: true, videoOut: default4k, root });
  assert.equal(r1080, path.join(root, 'out', 'export-report.json'));
  assert.equal(r4k, path.join(root, 'out', 'export-report-4k.json'));
  assert.notEqual(r1080, r4k);
  assert.equal(resolveExportReportPath({ is4k: true, root }), path.join(root, 'out', 'export-report-4k.json'));
});
test('显式 --report 优先；显式 --out 时默认报告落在成片同目录', () => {
  const customOut = path.join(root, 'custom', 'my-4k.mp4');
  const customReport = path.join(root, 'reports', 'four-k.json');
  assert.equal(resolveExportReportPath({ is4k: true, report: customReport, videoOut: customOut, root }), customReport);
  assert.equal(resolveExportReportPath({ is4k: true, videoOut: customOut, root }), path.join(root, 'custom', 'export-report-4k.json'));
  assert.equal(resolveExportReportPath({ is4k: false, videoOut: customOut, root }), path.join(root, 'custom', 'export-report.json'));
});
test('encode-report 文件名：1080p 与 4K 互相独立', () => {
  assert.equal(encodeReportFileName(false), 'encode-report.json');
  assert.equal(encodeReportFileName(true), 'encode-report-4k.json');
});
console.log('validateProbe：分辨率、H.264 level、色彩标记与音轨');
const valid1080Probe = { video: { codec: 'h264', profile: 'High', level: 42, width: 1920, height: 1080, pixFmt: 'yuv420p', rFrameRate: '60/1', colorRange: 'tv', colorSpace: 'bt709' }, audio: { codec: 'aac', channels: 2 } };
const valid4k60Probe = { video: { ...valid1080Probe.video, level: 52, width: 3840, height: 2160 }, audio: valid1080Probe.audio };
test('合法 1080p60 探针无问题', () => {
  assert.deepEqual(validateProbe(valid1080Probe, { fps: 60, expectedAudio: true, is4k: false }), []);
});
test('合法 4K60 探针要求 3840×2160 与 High@L5.2', () => {
  assert.deepEqual(validateProbe(valid4k60Probe, { fps: 60, expectedAudio: true, is4k: true }), []);
});
test('4K30：High@L5.1 合法，High@L5.2 报 level 错误', () => {
  const probe51 = { ...valid4k60Probe, video: { ...valid4k60Probe.video, level: 51, rFrameRate: '30/1' } };
  assert.deepEqual(validateProbe(probe51, { fps: 30, expectedAudio: true, is4k: true }), []);
  const problems = validateProbe(valid4k60Probe, { fps: 30, expectedAudio: true, is4k: true });
  assert.ok(problems.some((p) => p.includes('level')), problems.join('；'));
});
test('4K 探针 level=51 在 fps=60 下报错', () => {
  const probe = { ...valid4k60Probe, video: { ...valid4k60Probe.video, level: 51 } };
  const problems = validateProbe(probe, { fps: 60, expectedAudio: true, is4k: true });
  assert.equal(problems.length, 1);
  assert.ok(problems[0].includes('5.2') && problems[0].includes('51'), problems[0]);
});
test('4K 期望下 1920×1080 输出报分辨率错误；1080p 期望下 4K 输出报错', () => {
  const p1 = validateProbe(valid1080Probe, { fps: 60, expectedAudio: true, is4k: true });
  assert.ok(p1.some((p) => p.includes('3840×2160')), p1.join('；'));
  const p2 = validateProbe(valid4k60Probe, { fps: 60, expectedAudio: true, is4k: false });
  assert.ok(p2.some((p) => p.includes('1920×1080')), p2.join('；'));
});
test('1080p 探针 level=52 报 level 错误；缺失 level 也报错', () => {
  const bad = { ...valid1080Probe, video: { ...valid1080Probe.video, level: 52 } };
  assert.ok(validateProbe(bad, { fps: 60, expectedAudio: true, is4k: false }).some((p) => p.includes('level')));
  const missing = { ...valid1080Probe, video: { ...valid1080Probe.video, level: null } };
  assert.ok(validateProbe(missing, { fps: 60, expectedAudio: true, is4k: false }).some((p) => p.includes('level')));
});
test('4K 探针缺音频、帧率不符、像素格式/编码/profile 不符均报错', () => {
  assert.ok(validateProbe(valid4k60Probe, { fps: 60, expectedAudio: true, is4k: true }).length === 0);
  assert.ok(validateProbe({ video: valid4k60Probe.video }, { fps: 60, expectedAudio: true, is4k: true }).some((p) => p.includes('缺少音频流')));
  assert.ok(validateProbe(valid4k60Probe, { fps: 30, expectedAudio: true, is4k: true }).some((p) => p.includes('帧率')));
  const badPix = { ...valid4k60Probe, video: { ...valid4k60Probe.video, pixFmt: 'yuv444p' } };
  assert.ok(validateProbe(badPix, { fps: 60, expectedAudio: true, is4k: true }).some((p) => p.includes('yuv420p')));
  const badCodec = { ...valid4k60Probe, video: { ...valid4k60Probe.video, codec: 'hevc' } };
  assert.ok(validateProbe(badCodec, { fps: 60, expectedAudio: true, is4k: true }).some((p) => p.includes('h264')));
  const badProfile = { ...valid4k60Probe, video: { ...valid4k60Probe.video, profile: 'Main' } };
  assert.ok(validateProbe(badProfile, { fps: 60, expectedAudio: true, is4k: true }).some((p) => p.includes('High')));
});
test('色彩范围/矩阵不合规报错', () => {
  const full = { ...valid4k60Probe, video: { ...valid4k60Probe.video, colorRange: 'pc' } };
  assert.ok(validateProbe(full, { fps: 60, expectedAudio: true, is4k: true }).some((p) => p.includes('limited TV')));
  const bt601 = { ...valid4k60Probe, video: { ...valid4k60Probe.video, colorSpace: 'bt470bg' } };
  assert.ok(validateProbe(bt601, { fps: 60, expectedAudio: true, is4k: true }).some((p) => p.includes('bt709')));
});
console.log('');
if (failures.length) {
  console.error('4K 导出自检失败：' + failures.length + ' 项，通过 ' + passed + ' 项');
  for (const failure of failures) console.error('  - ' + failure.name + '：' + (failure.error && failure.error.stack || failure.error));
  process.exit(1);
}
console.log('4K 导出自检通过：' + passed + ' / ' + passed + ' 项');
