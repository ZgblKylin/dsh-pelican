#!/usr/bin/env node
/**
 * 实时引擎冒烟测试：真实 AudioContext + MediaRecorder 录下 engine.getStream()，用 ffmpeg 解码验证非静音。
 * 运行：node audio/smoke-realtime.mjs   （产出 audio/build/realtime-smoke-1.webm / -2.webm）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { startServer } from '../tools/serve.mjs';
import { launchBrowser } from '../tools/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(ROOT, 'audio', 'build');
fs.mkdirSync(BUILD, { recursive: true });

function decodeWithFfmpeg(file) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-ac', '2', '-ar', '48000', '-f', 'f32le', 'pipe:1'], { maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error('ffmpeg 解码失败: ' + (r.stderr ? r.stderr.toString().slice(0, 800) : r.status));
  const buf = Buffer.from(r.stdout);
  const n = Math.floor(buf.length / 4);
  let peak = 0, sum = 0, nz = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    const v = buf.readFloatLE(i * 4);
    const a = Math.abs(v); if (a > peak) peak = a; sum += v * v; if (a > 0.001) nz++;
  }
  return { frames: n / 2, seconds: n / 2 / 48000, rms: Math.sqrt(sum / Math.max(1, n)), peak, nonzeroFrac: nz / Math.max(1, n) };
}

const server = await startServer({ port: 0, quiet: true });
let browser = null;
try {
  browser = await launchBrowser({ width: 900, height: 600, headless: true });
  const page = await browser.newPage({ width: 900, height: 600, url: server.url + '/audio/engine-test.html' });
  await page.waitFor('window.__smokeReady === true', 30000);
  console.log('[smoke] realtime engine test running in headless Chrome (autoplay allowed)…');
  const res = await page.evaluate('window.__smokeRun()');
  for (const line of res.log || []) console.log('  · ' + line);
  if (res.error) throw new Error(res.error);
  console.log('[smoke] checks:', JSON.stringify(res.checks));
  fs.writeFileSync(path.join(BUILD, 'realtime-smoke-1.webm'), Buffer.from(res.audio1, 'base64'));
  fs.writeFileSync(path.join(BUILD, 'realtime-smoke-2.webm'), Buffer.from(res.audio2, 'base64'));
  const a1 = decodeWithFfmpeg(path.join(BUILD, 'realtime-smoke-1.webm'));
  const a2 = decodeWithFfmpeg(path.join(BUILD, 'realtime-smoke-2.webm'));
  console.log('[smoke] MediaStream recording 1: ' + a1.seconds.toFixed(2) + 's, rms=' + a1.rms.toFixed(5) + ', peak=' + a1.peak.toFixed(4) + ', nonzero=' + (a1.nonzeroFrac * 100).toFixed(1) + '%');
  console.log('[smoke] MediaStream recording 2 (final bell window from 142.3s): ' + a2.seconds.toFixed(2) + 's, rms=' + a2.rms.toFixed(5) + ', peak=' + a2.peak.toFixed(4) + ', nonzero=' + (a2.nonzeroFrac * 100).toFixed(1) + '%');
  const checks = res.checks || {};
  const allChecks = Object.entries(checks).filter(([k]) => k !== 'elapsedMs').every(([, v]) => v === true);
  const recOk = a1.rms > 0.003 && a1.peak > 0.02 && a2.rms > 0.001 && a2.peak > 0.01;
  const report = { ok: !!(res.ok && allChecks && recOk), checks, rec1: a1, rec2: a2, log: res.log };
  fs.writeFileSync(path.join(BUILD, 'realtime-smoke.json'), JSON.stringify(report, null, 2));
  if (!report.ok) { console.error('[smoke] FAILED'); process.exitCode = 1; } else console.log('[smoke] PASS: 实时引擎 API 与 MediaStream 录音均有效。');
} catch (err) {
  console.error('[smoke] FAILED:', err && err.stack || err);
  process.exitCode = 1;
} finally {
  try { if (browser) await browser.close(); } catch {}
  try { await server.close(); } catch {}
}
