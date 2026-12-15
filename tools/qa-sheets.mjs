#!/usr/bin/env node
/**
 * 全片接触表质检工具（单浏览器会话批量生成）：
 *   shots/qa/scene_<id>.png  每个版块 4 个本地时刻（0.8/2.6/3.2/5.0，2×2）
 *   shots/qa/seam_<k>.png    每道过框 T−0.32 / T / T+0.32（3×1）
 *   shots/qa/intro.png       序幕 6 个时刻
 *   shots/qa/outro.png       尾声 9 个时刻
 *   shots/qa/overview.png    21 版块本地 2.7s 总览
 *   shots/qa/scroll_<id>.png 横向卷轴世界下每个版块 5 个时刻（0.15/1.5/3.0/4.5/5.85s）
 * 用法：node tools/qa-sheets.mjs [--only scenes|seams|intro|outro|overview]
 */
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from './serve.mjs';
import { launchBrowser, ROOT_DIR } from './cdp.mjs';
import * as TL from '../src/beat/timeline.js';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith('--')) { const k = a.slice(2); if (k.includes('=')) out[k.split('=')[0]] = k.slice(k.indexOf('=') + 1); else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) out[k] = argv[++i]; else out[k] = true; } }
  return out;
}
const args = parseArgs(process.argv.slice(2));
const outDir = path.join(ROOT_DIR, 'shots', 'qa');
fs.mkdirSync(outDir, { recursive: true });
const only = args.only ? String(args.only) : null;
const tileW = Number(args.tile || 640), tileH = Math.round(tileW * 9 / 16), gap = 12, capH = 28, pad = 16;

const server = await startServer({ port: 0 });
const browser = await launchBrowser({ width: 1920, height: 1080 });
let page;
try {
  page = await browser.newPage({ width: 1920, height: 1080, url: 'http://127.0.0.1:' + server.port + '/index.html?frame=1' });
  await page.waitFor('window.__pelican && window.__pelican.ready === true', 90000);
  const missing = JSON.parse(await page.evaluate('JSON.stringify(window.__pelican.missing || [])'));
  if (missing.length && !only) console.warn('warning: missing scenes:', missing.join(','));

  async function renderShot(s) {
    if (s.type === 't') await page.evaluate('window.__pelican.renderAt(' + s.t + ')');
    else await page.evaluate('window.__pelican.renderPreview(' + JSON.stringify(s.id) + ',' + s.local + ')');
    const data = await page.evaluate('window.__pelican.canvas.toDataURL("image/jpeg", 0.9)');
    return { data, label: s.label };
  }
  async function makeSheet(name, shots, cols) {
    const images = [];
    for (const s of shots) images.push(await renderShot(s));
    const rows = Math.ceil(images.length / cols);
    const sheetW = cols * tileW + (cols + 1) * gap;
    const rowH = tileH + capH + gap;
    const sheetH = pad * 2 + rows * rowH;
    const esc = (v) => v.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const html = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' +
      'html,body{margin:0;padding:0;background:#101116;color:#e9e2d2;font-family:"Microsoft YaHei",Consolas,sans-serif;}' +
      '.grid{display:grid;grid-template-columns:repeat(' + cols + ',' + tileW + 'px);gap:' + gap + 'px;padding:' + pad + 'px;width:' + sheetW + 'px;box-sizing:border-box;}' +
      'figure{margin:0;}img{display:block;width:' + tileW + 'px;height:' + tileH + 'px;border-radius:4px;outline:1px solid rgba(255,255,255,0.12);}' +
      'figcaption{height:' + capH + 'px;line-height:' + capH + 'px;font-size:14px;color:#c9c0aa;letter-spacing:0.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '</style></head><body><div class="grid">' + images.map(im => '<figure><img src="' + im.data + '"><figcaption>' + esc(im.label) + '</figcaption></figure>').join('') + '</div></body></html>';
    await page.setViewport(sheetW, sheetH);
    await page.evaluate('document.open();document.write(' + JSON.stringify(html) + ');document.close();true');
    await page.evaluate('Promise.all(Array.from(document.images).map(im => im.complete ? Promise.resolve() : new Promise(r => { im.onload = r; im.onerror = r; }))).then(() => true)');
    const png = await page.screenshot({ format: 'png', clip: { x: 0, y: 0, width: sheetW, height: sheetH }, captureBeyondViewport: true });
    const file = path.join(outDir, name + '.png');
    fs.writeFileSync(file, png);
    console.log('saved ' + path.relative(ROOT_DIR, file) + ' (' + sheetW + 'x' + sheetH + ')');
    // 重新载入渲染页（document.write 覆盖了原页面）
    await page.goto('http://127.0.0.1:' + server.port + '/index.html?frame=1');
    await page.setViewport(1920, 1080);
    await page.waitFor('window.__pelican && window.__pelican.ready === true', 90000);
  }

  if (!only || only === 'scenes') {
    for (const era of TL.ERAS) {
      const shots = [0.8, 2.6, 3.2, 5.0].map(l => ({ type: 'preview', id: era.id, local: l, label: era.n + ' ' + era.zh + ' · 本地 ' + l.toFixed(1) + 's' }));
      await makeSheet('scene_' + era.id, shots, 2);
    }
  }
  if (!only || only === 'scroll') {
    const list = args.eras ? String(args.eras).split(',').map(s => s.trim()).filter(Boolean) : TL.ERAS.map(e => e.id);
    for (const id of list) {
      const era = TL.ERAS.find(e => e.id === id || e.id.startsWith(id));
      if (!era) { console.warn('unknown era', id); continue; }
      const shots = [0.15, 1.5, 3.0, 4.5, 5.85].map(l => ({ type: 't', t: era.start + l, label: era.n + ' ' + era.zh + ' · 滚动世界 t=' + (era.start + l).toFixed(2) + 's（本地 ' + l + 's）' }));
      await makeSheet('scroll_' + era.id, shots, 3);
    }
  }
  if (!only || only === 'seams') {
    for (let b = 0; b < TL.BOUNDARIES.length; b++) {
      const T = TL.BOUNDARIES[b];
      const oldL = b === 0 ? '序幕' : (b <= TL.ERA_COUNT ? TL.ERAS[b - 1].zh : '尾声');
      const newL = b < TL.ERA_COUNT ? TL.ERAS[b].zh : '尾声';
      const shots = [-0.32, 0, 0.32].map(d => ({ type: 't', t: T + d, label: '过框 ' + b + ' · t=' + (T + d).toFixed(2) + 's · ' + oldL + ' → ' + newL }));
      await makeSheet('seam_' + String(b).padStart(2, '0'), shots, 3);
    }
  }
  if (!only || only === 'intro') {
    const shots = [0.3, 1.0, 2.3, 3.1, 4.1, 4.8].map(t => ({ type: 't', t, label: 'Intro · t=' + t.toFixed(1) + 's' }));
    await makeSheet('intro', shots, 3);
  }
  if (!only || only === 'outro') {
    const shots = [0.4, 1.2, 2.6, 4.2, 5.0, 5.8, 7.0, 10.9, 11.55].map(l => ({ type: 'preview', id: 'outro', local: l, label: 'Outro · 本地 ' + l.toFixed(2) + 's（全局 ' + (131 + l).toFixed(2) + 's）' }));
    await makeSheet('outro', shots, 3);
  }
  if (!only || only === 'overview') {
    const shots = TL.ERAS.map((era, i) => ({ type: 'preview', id: era.id, local: 2.7, label: String(era.n).padStart(2, '0') + ' ' + era.zh }));
    await makeSheet('overview', shots, 4);
  }
} catch (err) {
  console.error('qa-sheets failed:', err && err.stack || err);
  process.exitCode = 1;
} finally {
  try { await browser.close(); } catch {}
  try { await server.close(); } catch {}
}