#!/usr/bin/env node
/** 截图工具：node tools/shot.mjs --out shots/x.png [--t 12.3 | --scene s01_sahara --local 2.6] */
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from './serve.mjs';
import { launchBrowser } from './cdp.mjs';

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
if (!args.out) { console.error('用法: node tools/shot.mjs --out shots/x.png [--t 12.3 | --scene s01_sahara --local 2.6]'); process.exit(1); }
const outPath = path.resolve(args.out);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
const server = await startServer({ port: 0 });
const browser = await launchBrowser();
let page;
try {
  page = await browser.newPage({ width: 1920, height: 1080, url: 'http://127.0.0.1:' + server.port + '/index.html?frame=1' });
  await page.waitFor('window.__pelican && window.__pelican.ready === true', 60000);
  let data;
  if (args.scene || args.era) {
    const id = String(args.scene || args.era);
    const local = Number(args.local ?? 1.0);
    await page.evaluate('window.__pelican.renderPreview(' + JSON.stringify(id) + ',' + local + ')');
    data = await page.evaluate('window.__pelican.canvas.toDataURL("image/png")');
  } else {
    const t = Number(args.t ?? 0);
    await page.evaluate('window.__pelican.renderAt(' + t + ')');
    data = await page.evaluate('window.__pelican.canvas.toDataURL("image/png")');
  }
  const buf = Buffer.from(data.split(',')[1], 'base64');
  fs.writeFileSync(outPath, buf);
  console.log('saved ' + outPath + ' (' + buf.length + ' bytes)');
  if (args.missing) console.log('missing scenes:', await page.evaluate('JSON.stringify(window.__pelican.missing)'));
} catch (err) {
  console.error('shot failed:', err && err.stack || err);
  try { if (page) console.error('page error:', await page.evaluate('window.__pelican && window.__pelican.error ? String(window.__pelican.error.stack || window.__pelican.error) : "(none)"')); } catch {}
  process.exitCode = 1;
} finally {
  try { await browser.close(); } catch {}
  try { await server.close(); } catch {}
}
