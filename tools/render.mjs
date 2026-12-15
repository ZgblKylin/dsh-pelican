#!/usr/bin/env node
/**
 * 高画质逐帧离线渲染（Chrome DevTools Protocol，无第三方依赖）。
 * 用法：node tools/render.mjs [--from 0] [--to 143] [--fps 30] [--workers 4] [--out frames] [--format jpg|png] [--quality 0.95]
 * 输出：<out>/frame_00000.jpg …（帧号 = t × fps，从 0 开始）。逐帧调用 window.__pelican.renderAt(t)。
 */
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from './serve.mjs';
import { launchBrowser, ROOT_DIR } from './cdp.mjs';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      if (k.includes('=')) { const [kk, ...rest] = k.split('='); out[kk] = rest.join('='); }
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) out[k] = argv[++i];
      else out[k] = true;
    }
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
const fps = Number(args.fps || 30);
const from = Number(args.from || 0);
const to = Number(args.to || 143);
const workers = Math.max(1, Number(args.workers || 4));
const outDir = path.resolve(ROOT_DIR, args.out || 'frames');
const format = String(args.format || 'jpg').toLowerCase() === 'png' ? 'png' : 'jpg';
const ext = format === 'png' ? 'png' : 'jpg';
const quality = Number(args.quality || 0.95);
const DURATION = 143;
fs.mkdirSync(outDir, { recursive: true });
const frames = [];
for (let f = Math.ceil(from * fps - 1e-9); f <= Math.floor(to * fps - 1e-9); f++) {
  const t = f / fps;
  if (t < 0 || t >= DURATION - 1e-7) continue;
  frames.push(f);
}
if (!frames.length) { console.error('没有可渲染的帧'); process.exit(1); }
console.log('离线渲染: ' + frames.length + ' 帧 @ ' + fps + 'fps → ' + outDir + '（' + workers + ' 个并行 Chrome）');
const t0 = Date.now();
const server = await startServer({ port: 0 });
const browsers = [];
let done = 0, failed = null, next = 0;
try {
  const pages = [];
  for (let i = 0; i < workers; i++) {
    const b = await launchBrowser({ width: 1920, height: 1080 });
    browsers.push(b);
    const p = await b.newPage({ width: 1920, height: 1080, url: 'http://127.0.0.1:' + server.port + '/index.html?frame=1' });
    await p.waitFor('window.__pelican && window.__pelican.ready === true', 90000);
    const missing = await p.evaluate('JSON.stringify(window.__pelican.missing || [])');
    if (missing !== '[]') throw new Error('场景尚未全部载入，缺少: ' + missing);
    pages.push(p);
  }
  const total = frames.length;
  let lastLog = Date.now();
  async function runWorker(page) {
    while (true) {
      if (failed) return;
      const idx = next++;
      if (idx >= total) return;
      const f = frames[idx];
      const t = f / fps;
      try {
        await page.evaluate('window.__pelican.renderAt(' + t + ')');
        const mime = format === 'png' ? 'png' : 'jpeg';
        const data = await page.evaluate('window.__pelican.canvas.toDataURL("image/' + mime + '", ' + quality + ')');
        if (!data.startsWith('data:image/' + mime)) throw new Error('canvas.toDataURL 返回了非预期格式: ' + data.slice(0, 32));
        const buf = Buffer.from(data.split(',')[1], 'base64');
        fs.writeFileSync(path.join(outDir, 'frame_' + String(f).padStart(5, '0') + '.' + ext), buf);
        done++;
        const now = Date.now();
        if (now - lastLog > 5000 || done === total) {
          lastLog = now;
          const el = (now - t0) / 1000, speed = done / Math.max(0.01, el), eta = (total - done) / Math.max(0.001, speed);
          console.log('  ' + done + '/' + total + ' (' + (done / total * 100).toFixed(1) + '%)  ' + speed.toFixed(1) + ' fps  ETA ' + Math.round(eta) + 's');
        }
      } catch (err) {
        failed = new Error('帧 ' + f + '（t=' + t.toFixed(3) + '）渲染失败: ' + (err && err.message || err));
        return;
      }
    }
  }
  await Promise.all(pages.map(p => runWorker(p)));
  if (failed) throw failed;
  console.log('完成: ' + done + ' 帧，用时 ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
} catch (err) {
  console.error('render failed:', err && err.stack || err);
  process.exitCode = 1;
} finally {
  for (const b of browsers) { try { await b.close(); } catch {} }
  try { await server.close(); } catch {}
}