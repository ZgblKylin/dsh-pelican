#!/usr/bin/env node
/**
 * 运行：node tools/render-audio.mjs
 * 通过本地静态服务器 + 无头 Chrome (tools/cdp.mjs) 打开 audio/offline.html，
 * 在 OfflineAudioContext 中渲染 143s 全片，随后分块取回 WAV 并写入
 * audio/build/pelican_audio.wav（48kHz 立体声 16-bit）。最后自动调用 audio/verify.mjs 的校验，
 * 打印每段时长、RMS、峰值、频谱质心、过零率及过框铃检查。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';
import { launchBrowser } from './cdp.mjs';
import { verifyWavFile, formatReport, DEFAULT_META } from '../audio/verify.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'audio', 'build');
const OUT = path.join(OUT_DIR, 'pelican_audio.wav');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STAMP = () => new Date().toISOString().slice(11, 19);

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const server = await startServer({ port: 0, quiet: true });
  let browser = null;
  try {
    console.log('[' + STAMP() + '] audio: launching headless Chrome…');
    browser = await launchBrowser({ width: 900, height: 640, headless: true });
    const page = await browser.newPage({ width: 900, height: 640, url: server.url + '/audio/offline.html' });
    await page.waitFor('window.__audioReady !== undefined', 30000);
    await page.evaluate('window.__audioReady.then(() => true)');
    console.log('[' + STAMP() + '] audio: offline.html ready. Starting OfflineAudioContext render (143 s film)…');
    await page.evaluate('window.__startRender({ sampleRate: 48000 })');
    const t0 = Date.now();
    let status = null, lastLine = '';
    for (;;) {
      await sleep(1000);
      try { status = await page.evaluate('window.__getStatus()'); } catch (err) { /* page busy: poll again */ }
      if (status && status.phase === 'done') break;
      if (status && status.phase === 'error') throw new Error('页面离线渲染错误: ' + (status.message || 'unknown'));
      if (Date.now() - t0 > 20 * 60 * 1000) throw new Error('离线渲染超时（20 分钟）');
      const line = '[' + STAMP() + '] audio: ' + (status ? status.phase : '…') + (status && status.message ? ' — ' + status.message : '') + ' (' + Math.round((Date.now() - t0) / 1000) + 's)';
      if (line !== lastLine) { console.log(line); lastLine = line; }
    }
    const meta = await page.evaluate('window.__getAudioMeta()');
    console.log('[' + STAMP() + '] audio: rendered in ' + ((meta.elapsedMs / 1000).toFixed(1)) + 's; page peak≈' + meta.peak + ', rms≈' + (meta.rms ?? meta.rmsApprox) + ', nonFinite=' + (meta.nonFinite ?? 'n/a') + ', WAV ' + meta.wavBytes + ' bytes in ' + meta.chunkCount + ' chunks');
    if (meta.wavBytes !== 44 + 143 * 48000 * 4) throw new Error('页面报告的 WAV 字节数异常: ' + meta.wavBytes);
    // 分块读取，避免一次通过 CDP 传回 27MB base64
    const chunkSize = meta.chunkSize, chunkCount = meta.chunkCount;
    const parts = [];
    for (let i = 0; i < chunkCount; i++) {
      const b64 = await page.evaluate('window.__getWavChunk(' + i + ',' + chunkSize + ')');
      const part = Buffer.from(b64, 'base64');
      parts.push(part);
      if ((i + 1) % 4 === 0 || i === chunkCount - 1) console.log('[' + STAMP() + '] audio: received chunk ' + (i + 1) + '/' + chunkCount + ' (' + part.length + ' bytes)');
    }
    const wav = Buffer.concat(parts);
    if (wav.length !== meta.wavBytes) throw new Error('传输字节数不符: ' + wav.length + ' vs ' + meta.wavBytes);
    if (wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') throw new Error('接收到的数据不是 WAV');
    fs.writeFileSync(OUT, wav);
    const renderMeta = { ...meta, transferredBytes: wav.length, outPath: OUT, producer: 'tools/render-audio.mjs', finishedAt: new Date().toISOString() };
    fs.writeFileSync(DEFAULT_META, JSON.stringify(renderMeta, null, 2));
    console.log('[' + STAMP() + '] audio: wrote ' + OUT + ' (' + (wav.length / 1048576).toFixed(2) + ' MiB)');
    // 自检（逐样本读 WAV）
    const report = verifyWavFile(OUT, DEFAULT_META);
    report.wav.path = OUT;
    console.log(formatReport(report));
    fs.writeFileSync(path.join(OUT_DIR, 'verification.json'), JSON.stringify(report, null, 2));
    if (!report.ok) { console.error('[' + STAMP() + '] audio: 自检未通过，请查看上方失败项。'); process.exitCode = 1; }
    else console.log('[' + STAMP() + '] audio: 自检通过。');
    try { await page.evaluate('window.__audioApi.release()'); } catch {}
  } finally {
    try { if (browser) await browser.close(); } catch {}
    try { await server.close(); } catch {}
  }
}

main().catch((err) => { console.error('[render-audio] FAILED:', err && err.stack || err); process.exit(1); });
