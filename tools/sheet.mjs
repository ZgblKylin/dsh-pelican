#!/usr/bin/env node
/**
 * 接触表工具：把多个时刻/多个版块的画面拼成一张带标签的总览图。
 * 例：node tools/sheet.mjs --out shots/sheet_s01.png --scene s01_sahara --locals 0.8,2.6,4.6
 *     node tools/sheet.mjs --out shots/transitions.png --times 4.7,5.0,5.3 --cols 3
 *     node tools/sheet.mjs --out shots/all.png --scenes s01_sahara,s02_egypt --local 2.6 --cols 2
 */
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
if (!args.out) { console.error('用法: node tools/sheet.mjs --out shots/sheet.png --scene s01_sahara --locals 0.8,2.6,4.6'); process.exit(1); }
const outPath = path.resolve(args.out);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
const cols = Number(args.cols || 3);
const tileW = Number(args.tile || 640);
const tileH = Math.round(tileW * 9 / 16);
const shots = [];
if (args.times) {
  for (const t of String(args.times).split(',').map(s => s.trim()).filter(Boolean)) shots.push({ type: 't', t: Number(t), label: 't = ' + Number(t).toFixed(2) + 's' });
} else if (args.scenes) {
  const ids = String(args.scenes).split(',').map(s => s.trim()).filter(Boolean);
  const locals = args.locals ? String(args.locals).split(',').map(Number) : [args.local !== undefined ? Number(args.local) : 2.6];
  for (const id of ids) for (const l of locals) shots.push({ type: 'scene', id, local: l, label: id + ' · 本地 ' + l.toFixed(2) + 's' });
} else if (args.scene) {
  const locals = args.locals ? String(args.locals).split(',').map(Number) : [args.local !== undefined ? Number(args.local) : 2.6];
  for (const l of locals) shots.push({ type: 'scene', id: String(args.scene), local: l, label: String(args.scene) + ' · 本地 ' + l.toFixed(2) + 's' });
} else {
  console.error('需要 --times 或 --scene/--scenes'); process.exit(1);
}
const server = await startServer({ port: 0 });
const browser = await launchBrowser();
try {
  const page = await browser.newPage({ width: 1920, height: 1080, url: 'http://127.0.0.1:' + server.port + '/index.html?frame=1' });
  await page.waitFor('window.__pelican && window.__pelican.ready === true', 60000);
  const images = [];
  for (const s of shots) {
    if (s.type === 't') await page.evaluate('window.__pelican.renderAt(' + s.t + ')');
    else await page.evaluate('window.__pelican.renderPreview(' + JSON.stringify(s.id) + ',' + s.local + ')');
    const data = await page.evaluate('window.__pelican.canvas.toDataURL("image/jpeg", 0.9)');
    images.push({ data, label: (args.caption ? args.caption + ' · ' : '') + s.label });
  }
  const rows = Math.ceil(images.length / cols);
  const gap = 12, capH = 28, pad = 16;
  const sheetW = cols * tileW + (cols + 1) * gap;
  const rowH = tileH + capH + gap;
  const sheetH = pad * 2 + rows * rowH;
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' +
    'html,body{margin:0;padding:0;background:#101116;color:#e9e2d2;font-family:"Microsoft YaHei",Consolas,sans-serif;}' +
    '.grid{display:grid;grid-template-columns:repeat(' + cols + ',' + tileW + 'px);gap:' + gap + 'px;padding:' + pad + 'px;width:' + sheetW + 'px;box-sizing:border-box;}' +
    'figure{margin:0;}img{display:block;width:' + tileW + 'px;height:' + tileH + 'px;border-radius:4px;outline:1px solid rgba(255,255,255,0.12);}' +
    'figcaption{height:' + capH + 'px;line-height:' + capH + 'px;font-size:14px;color:#c9c0aa;letter-spacing:0.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '</style></head><body><div class="grid">' + images.map(im => '<figure><img src="' + im.data + '"><figcaption>' + im.label.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])) + '</figcaption></figure>').join('') + '</div></body></html>';
  await page.setViewport(sheetW, sheetH);
  await page.evaluate('document.open();document.write(' + JSON.stringify(html) + ');document.close();true');
  await page.evaluate('Promise.all(Array.from(document.images).map(im => im.complete ? Promise.resolve() : new Promise(r => { im.onload = r; im.onerror = r; }))).then(() => true)');
  const png = await page.screenshot({ format: 'png', clip: { x: 0, y: 0, width: sheetW, height: sheetH }, captureBeyondViewport: true });
  fs.writeFileSync(outPath, png);
  console.log('saved sheet ' + outPath + ' (' + sheetW + 'x' + sheetH + ', ' + images.length + ' tiles)');
} catch (err) {
  console.error('sheet failed:', err && err.stack || err);
  process.exitCode = 1;
} finally {
  try { await browser.close(); } catch {}
  try { await server.close(); } catch {}
}
