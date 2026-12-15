// QA 接触表公共能力：统一版式 HTML 模板、静态服务 + 无头 Chrome 整页长截图。
import { writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { launchChrome, stopChrome, createPageClient, evaluate } from './cdp.mjs';
import { createStaticServer } from '../serve.mjs';
import { pngInfo } from './png.mjs';

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}

export const SHEET_CSS = `
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #0d1612; }
body { color: #f0e8d8; font-family: "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased; }
.sheet { position: relative; overflow: hidden; padding: 48px 52px 38px; background: radial-gradient(120% 55% at 50% 0%, #1c3028 0%, #101b16 55%, #0b1410 100%); }
.head { display: flex; align-items: flex-end; justify-content: space-between; gap: 32px; padding-bottom: 20px; margin-bottom: 26px; border-bottom: 1px solid rgba(240, 232, 216, 0.22); }
.eyebrow { margin: 0 0 10px; font-family: Consolas, "Cascadia Mono", Menlo, monospace; font-size: 12px; letter-spacing: 0.22em; text-transform: uppercase; color: #d8a760; }
h1 { margin: 0; font-family: "Palatino Linotype", "Book Antiqua", Palatino, Georgia, "Songti SC", "SimSun", "Noto Serif SC", serif; font-weight: 600; font-size: 44px; letter-spacing: 0.03em; line-height: 1.12; }
h1 em { font-style: italic; font-weight: 400; color: #e7c893; }
.meta { margin: 0; text-align: right; font-family: Consolas, "Cascadia Mono", Menlo, monospace; font-size: 13px; line-height: 1.8; color: rgba(240, 232, 216, 0.7); white-space: nowrap; }
.meta strong { color: #e7c893; font-weight: 600; }
.lede { margin: 0 0 22px; max-width: 1900px; font-size: 16px; line-height: 1.75; color: rgba(240, 232, 216, 0.8); }
.lede b { color: #f4ead4; font-weight: 600; }
.legend { display: flex; flex-wrap: wrap; gap: 10px 22px; align-items: center; margin: 0 0 22px; padding: 12px 18px; border: 1px solid rgba(216, 167, 96, 0.3); border-radius: 10px; background: rgba(216, 167, 96, 0.06); font-family: Consolas, "Cascadia Mono", Menlo, monospace; font-size: 13px; color: rgba(240, 232, 216, 0.78); }
.legend b { color: #e7c893; font-weight: 600; }
.cols { display: grid; gap: 26px 24px; }
.cols--3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.cols--2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.tile { margin: 0; border: 1px solid rgba(240, 232, 216, 0.2); border-radius: 10px; overflow: hidden; background: #15221d; box-shadow: 0 16px 32px -20px rgba(0, 0, 0, 0.8); }
.tile__img { display: block; width: 100%; height: auto; line-height: 0; background: #000; }
.tile__cap { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 10px; padding: 10px 14px 12px; font-family: Consolas, "Cascadia Mono", Menlo, monospace; font-size: 13px; line-height: 1.5; color: rgba(240, 232, 216, 0.72); }
.tile__zh { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; font-size: 15px; font-weight: 600; color: #f3ead7; letter-spacing: 0.01em; }
.tile__en { font-family: "Palatino Linotype", Georgia, serif; font-style: italic; font-size: 14px; color: rgba(240, 232, 216, 0.6); }
.tile__era { color: #e7c893; }
.tile__grow { flex: 1; }
a { color: #8fd5cc; text-decoration: none; }
a:hover { text-decoration: underline; }
.badge { display: inline-grid; place-items: center; min-width: 30px; height: 22px; padding: 0 7px; border: 1px solid rgba(216, 167, 96, 0.62); border-radius: 999px; color: #e7c893; font-size: 11px; letter-spacing: 0.05em; }
.mono { font-family: Consolas, "Cascadia Mono", Menlo, monospace; }
.muted { color: rgba(240, 232, 216, 0.5); }
.section-title { display: flex; align-items: baseline; gap: 14px; margin: 34px 0 16px; padding-bottom: 8px; border-bottom: 1px solid rgba(240, 232, 216, 0.14); font-family: "Palatino Linotype", Georgia, "Songti SC", "SimSun", serif; font-size: 24px; font-weight: 600; color: #f3ead7; }
.section-title small { font-family: Consolas, Menlo, monospace; font-size: 12px; font-weight: 400; letter-spacing: 0.12em; color: rgba(240, 232, 216, 0.48); text-transform: uppercase; }
.foot { display: flex; justify-content: space-between; gap: 24px; margin-top: 30px; padding-top: 14px; border-top: 1px solid rgba(240, 232, 216, 0.16); font-family: Consolas, "Cascadia Mono", Menlo, monospace; font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: rgba(240, 232, 216, 0.46); }
`;

// 生成统一的接触表 HTML 文档；width 为固定版面像素宽度，供整页长截图获得稳定的 PNG 尺寸。
export function sheetDocument({ title, width, eyebrow, heading, meta = [], lede = '', legend = '', body, footer = '', extraCss = '' }) {
  const metaHtml = meta.map((line) => escapeHtml(line)).join('<br>');
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    '  <title>' + escapeHtml(title) + '</title>',
    '  <style>',
    SHEET_CSS,
    '    .sheet { width: ' + width + 'px; }',
    extraCss,
    '  </style>',
    '</head>',
    '<body>',
    '  <main class="sheet">',
    '    <header class="head">',
    '      <div>',
    '        <p class="eyebrow">' + escapeHtml(eyebrow) + '</p>',
    '        <h1>' + heading + '</h1>',
    '      </div>',
    '      <p class="meta">' + metaHtml + '</p>',
    '    </header>',
    lede ? '    <p class="lede">' + lede + '</p>' : '',
    legend ? '    <div class="legend">' + legend + '</div>' : '',
    body,
    '    <footer class="foot">' + footer + '</footer>',
    '  </main>',
    '</body>',
    '</html>',
    ''
  ].filter((line, index, all) => line !== '' || index === all.length - 1).join('\n');
}

// 打开一次无头 Chrome 与输出目录静态服务，连续把多份接触表 HTML 截成整页 PNG。
export async function createSheetRenderer({ chromePath, root, timeoutMs = 60000 }) {
  const server = await createStaticServer({ root, port: 0 });
  let chrome = null;
  let client = null;
  try {
    chrome = await launchChrome(chromePath, { timeoutMs });
    client = await createPageClient(chrome.port, 'about:blank');
    await client.send('Page.enable');
    await client.send('Runtime.enable');
  } catch (error) {
    try { client?.close(); } catch { /* 忽略 */ }
    if (chrome) await stopChrome(chrome);
    await server.close();
    throw error;
  }
  const renderImage = async ({ htmlFile, pngPath, width, maxHeight = 16000 }) => {
    await client.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await client.send('Page.navigate', { url: server.url + encodeURI(htmlFile) });
    const state = await evaluate(client, [
      'new Promise(function (resolve) {',
      '  var started = Date.now();',
      '  function check() {',
      '    var imgs = Array.prototype.slice.call(document.images);',
      '    if (document.readyState === "complete" && imgs.length > 0 && imgs.every(function (img) { return img.complete; })) {',
      '      var broken = imgs.some(function (img) { return img.naturalWidth === 0; });',
      '      var finish = function () { resolve(broken ? "broken" : "ok"); };',
      '      if (document.fonts && document.fonts.ready) document.fonts.ready.then(finish); else finish();',
      '      return;',
      '    }',
      '    if (Date.now() - started > ' + Math.min(timeoutMs, 30000) + ') { resolve("timeout"); return; }',
      '    setTimeout(check, 40);',
      '  }',
      '  check();',
      '})'
    ].join('\n'), { awaitPromise: true, timeoutMs: timeoutMs + 2000 });
    if (state !== 'ok') throw new Error('接触表 ' + htmlFile + ' 未能完整载入图片（状态：' + state + '）。');
    const height = await evaluate(client, 'Math.max(1, Math.ceil(document.documentElement.scrollHeight))');
    if (height > maxHeight) throw new Error('接触表 ' + htmlFile + ' 高度 ' + height + ' px 超出单次截图上限 ' + maxHeight + ' px。');
    await delay(140);
    const shot = await client.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 } }, 60000);
    const buffer = Buffer.from(shot.data, 'base64');
    const size = pngInfo(buffer);
    if (!size || size.width !== width) throw new Error('接触表 PNG 尺寸异常：' + JSON.stringify(size));
    await writeFile(pngPath, buffer);
    return { width: size.width, height: size.height, bytes: buffer.length };
  };
  return {
    server,
    renderImage,
    async close() {
      try { client?.close(); } catch { /* 忽略 */ }
      if (chrome) await stopChrome(chrome);
      await server.close();
    }
  };
}
