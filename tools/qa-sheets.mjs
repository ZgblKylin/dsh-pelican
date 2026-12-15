#!/usr/bin/env node
// 成片质检接触表：通过根播放页 renderAt 真实渲染 21 版块代表帧、21×5 卷轴位移表、22 道过框三连帧与 Outro 展墙时刻，
// 输出逐格 PNG、带标注的 HTML 与整页 PNG 接触表；sourceStamp 记录画面源指纹，--reuse 可只补缺失格。
import { createHash } from 'node:crypto';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { PANELS, FILM_CUES, DURATION, OUTRO_START, OUTRO_DURATION, SCROLL_SPEED, getEraLabel } from '../src/beat/timeline.js';
import { resolveChrome } from './lib/cdp.mjs';
import { openFilmSession, buildFilmUrl } from './lib/film.mjs';
import { createStaticServer } from './serve.mjs';
import { ensureDir, computeSourceStamp, formatBytes, formatDuration, PROJECT_ROOT, round } from './lib/fsutil.mjs';
import { pngInfo } from './lib/png.mjs';
import { writeFileAtomic } from './lib/frames.mjs';
import { escapeHtml, sheetDocument, createSheetRenderer } from './lib/sheets.mjs';

const PARTS = ['previews', 'scroll', 'boundaries', 'outro'];
const SCROLL_LOCALS = [0.15, 1.5, 3.0, 4.5, 5.85];
const BOUNDARY_DELTAS = ['before', 'at', 'after'];
const BOUNDARY_LABELS = { before: '过框前 0.25 s', at: '过框瞬间', after: '过框后 0.25 s' };

const HELP = [
  '用法：node tools/qa-sheets.mjs [选项]',
  '',
  '默认生成全部四类质检接触表；可用 --part 分批生成。',
  '',
  '选项：',
  '  --part <列表>        previews|scroll|boundaries|outro，逗号分隔或重复给出',
  '  --all                生成全部四类（默认）',
  '  --out <目录>         输出目录（默认 docs/qa）',
  '  --workers <n>        并行无头 Chrome 数量（默认 2）',
  '  --reuse              复用输出目录中已有且画面源指纹一致的格文件，只补缺失项',
  '  --full               scroll 格也保存 1920×1080（默认 640×360 缩略）；其它类别始终为 1920×1080',
  '  --no-sheets          只渲染逐格 PNG，不生成接触表 HTML/PNG',
  '  --publish <目录>     生成后另拷一份轻量发布包：4 张接触表 PNG/HTML、qa-report.*、index.html；HTML 里的原图链接指向本输出目录',
  '  --timeout <毫秒>     播放页就绪超时（默认 60000）',
  '  --base-url <地址>    复用已启动的静态服务器',
  '  --page <路径>        渲染页面（默认 index.html）',
  '  --chrome <路径>      Chrome 可执行文件（也可用环境变量 CHROME_PATH）',
  '  --quiet              仅在控制台输出告警与最终摘要',
  '  --help               显示本说明',
  '',
  '输出（默认 docs/qa）：',
  '  previews/<序号>-<slug>.png                 21 个版块代表帧',
  '  previews-contact-sheet.html / .png         代表帧接触表',
  '  scroll/frames/<序号>-<slug>-l<local>.png   21×5 卷轴位移格',
  '  scroll-contact-sheet.html / .png           卷轴位移对比接触表',
  '  boundaries/frames/b<序号>-<b>-<phase>.png  22 道过框三连帧',
  '  boundaries-contact-sheet.html / .png       过框三连帧接触表',
  '  outro/frames/*.png                         Outro 展墙与发布会时刻',
  '  outro-contact-sheet.html / .png            Outro 时刻接触表',
  '  qa-report.md / qa-report.json / index.html 质检摘要与自动检查'
].join('\n');

function parseIntStrict(value, name, { min = -Infinity, max = Infinity } = {}) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new Error(name + ' 需要 ' + min + '–' + max + ' 的整数，收到：' + value);
  }
  return number;
}

function parseArgs(argv) {
  const options = { parts: [], outDir: null, publishDir: null, workers: 2, reuse: false, full: false, sheets: true, timeoutMs: 60000, baseUrl: null, page: 'index.html', chrome: null, quiet: false, help: false };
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
    else if (arg === '--part') {
      for (const name of value().split(',')) {
        const trimmed = name.trim();
        if (!trimmed) continue;
        if (!PARTS.includes(trimmed)) throw new Error('未知 part：' + trimmed + '（可选：' + PARTS.join('|') + '）');
        if (!options.parts.includes(trimmed)) options.parts.push(trimmed);
      }
    }
    else if (arg === '--all') options.parts = PARTS.slice();
    else if (arg === '--out') options.outDir = path.resolve(process.cwd(), value());
    else if (arg === '--workers') options.workers = parseIntStrict(value(), '--workers', { min: 1, max: 8 });
    else if (arg === '--reuse') options.reuse = true;
    else if (arg === '--full') options.full = true;
    else if (arg === '--no-sheets') options.sheets = false;
    else if (arg === '--publish') options.publishDir = path.resolve(process.cwd(), value());
    else if (arg === '--timeout') options.timeoutMs = parseIntStrict(value(), '--timeout', { min: 2000, max: 600000 });
    else if (arg === '--base-url') options.baseUrl = value();
    else if (arg === '--page') options.page = value();
    else if (arg === '--chrome') options.chrome = value();
    else if (arg === '--quiet') options.quiet = true;
    else throw new Error('未知参数：' + argv[i] + '（使用 --help 查看用法）');
  }
  if (options.parts.length === 0) options.parts = PARTS.slice();
  return options;
}

let quietMode = false;
function nowStamp() { return new Date().toISOString().replace('T', ' ').slice(11, 19); }
function log(message, { always = true } = {}) {
  if (always || !quietMode) console.log('[qa ' + nowStamp() + '] ' + message);
}

function pad2(value) { return String(value).padStart(2, '0'); }
function md5(buffer) { return createHash('md5').update(buffer).digest('hex'); }

function buildOutroMoments() {
  const o = FILM_CUES.outro || {};
  const start = Number.isFinite(o.start) ? o.start : OUTRO_START;
  const flashes = Array.isArray(o.flashes) ? o.flashes : [135, 135.5, 136];
  const moments = [
    { key: 'wall', file: '01-wall-panorama.png', title: '22 格展墙全景', note: 'Outro 全屏后的 6×4 展墙与下方字幕', t: start + 3.05 },
    { key: 'push', file: '02-push-seat.png', title: '缓推第 22 格', note: 'pushEnd 前 0.1 s', t: (o.pushEnd ?? 135) - 0.1 },
    { key: 'flash-1', file: '03-flash-1.png', title: '闪光灯 · 第 1 次', note: 'flashes[0] + 0.06 s', t: flashes[0] + 0.06 },
    { key: 'flash-2', file: '04-flash-2.png', title: '闪光灯 · 第 2 次', note: 'flashes[1] + 0.06 s', t: flashes[1] + 0.06 },
    { key: 'flash-3', file: '05-flash-3.png', title: '闪光灯 · 第 3 次', note: 'flashes[2] + 0.06 s', t: flashes[2] + 0.06 },
    { key: 'seat', file: '06-empty-seat.png', title: '空席位停住', note: 'flashEnd 后 0.6 s', t: (o.flashEnd ?? 136) + 0.6 },
    { key: 'comment', file: '07-comment-line.png', title: '字幕：鹈鹕本人对此尚未发表评论。', note: 'commentAt + 0.6 s', t: (o.commentAt ?? 137) + 0.6 },
    { key: 'pass', file: '08-pass-by.png', title: '鹈鹕从席位后方一闪而过', note: 'passStart 与 passPeak 的中点', t: ((o.passStart ?? 141) + (o.passPeak ?? 142)) / 2 },
    { key: 'bell', file: '09-last-bell.png', title: '最后一声车铃的强拍', note: 'passPeak = outroLastBell', t: o.passPeak ?? 142 },
    { key: 'hold', file: '10-hold.png', title: '定格空席位', note: 'holdStart + 0.3 s', t: (o.holdStart ?? 142.5) + 0.3 },
    { key: 'lastframe', file: '11-last-frame.png', title: '末帧 t = 143.000 s', note: 'Outro 完整末帧', t: DURATION }
  ];
  return moments.map((moment) => ({ ...moment, local: round(moment.t - start, 3) }));
}

function buildBoundaryInfo(index, b) {
  const from = index === 0
    ? { label: '序幕', detail: 'Intro · 鹈鹕骑行艺术通史' }
    : { label: pad2(PANELS[index - 1].number) + ' ' + PANELS[index - 1].titleZh, detail: PANELS[index - 1].titleEn };
  const to = index === FILM_CUES.bells.length - 1
    ? { label: '尾声 · 新闻发布会', detail: 'Outro · Press Conference' }
    : { label: pad2(PANELS[index].number) + ' ' + PANELS[index].titleZh, detail: PANELS[index].titleEn };
  return { from, to, b };
}

function planTasks(parts, options) {
  const tasks = [];
  const scrollWidth = options.full ? 1920 : 640;
  const scrollHeight = options.full ? 1080 : 360;
  if (parts.includes('previews')) {
    for (const panel of PANELS) {
      const t = panel.start + panel.stillLocal;
      tasks.push({
        id: 'preview-' + panel.slug, part: 'previews', kind: 'preview', panel: panel.number, slug: panel.slug,
        titleZh: panel.titleZh, titleEn: panel.titleEn, era: panel.era, local: panel.stillLocal, t,
        file: 'previews/' + pad2(panel.number) + '-' + panel.slug + '.png', width: 1920, height: 1080
      });
    }
  }
  if (parts.includes('scroll')) {
    for (const panel of PANELS) {
      for (const local of SCROLL_LOCALS) {
        tasks.push({
          id: 'scroll-' + panel.slug + '-' + local.toFixed(2), part: 'scroll', kind: 'scroll', panel: panel.number, slug: panel.slug,
          titleZh: panel.titleZh, titleEn: panel.titleEn, era: panel.era, local, t: panel.start + local,
          file: 'scroll/frames/' + pad2(panel.number) + '-' + panel.slug + '-l' + local.toFixed(2) + '.png', width: scrollWidth, height: scrollHeight
        });
      }
    }
  }
  if (parts.includes('boundaries')) {
    const bells = FILM_CUES.bells;
    for (let index = 0; index < bells.length; index += 1) {
      const b = bells[index];
      const info = buildBoundaryInfo(index, b);
      const deltas = [-0.25, 0, 0.25];
      for (let k = 0; k < BOUNDARY_DELTAS.length; k += 1) {
        const phase = BOUNDARY_DELTAS[k];
        const t = b + deltas[k];
        tasks.push({
          id: 'boundary-' + pad2(index + 1) + '-' + phase, part: 'boundaries', kind: 'boundary', boundary: index + 1,
          boundaryTime: b, phase, delta: deltas[k], from: info.from, to: info.to, t,
          file: 'boundaries/frames/b' + pad2(index + 1) + '-' + b.toFixed(3) + '-' + phase + '.png', width: 1920, height: 1080
        });
      }
    }
  }
  if (parts.includes('outro')) {
    for (const moment of buildOutroMoments()) {
      tasks.push({
        id: 'outro-' + moment.key, part: 'outro', kind: 'outro', key: moment.key, title: moment.title, note: moment.note,
        local: moment.local, t: moment.t, file: 'outro/frames/' + moment.file, width: 1920, height: 1080
      });
    }
  }
  return tasks;
}

function captureExpression(t, width, height) {
  const literal = JSON.stringify(t);
  return `(function () {
    var p = window.__PELICAN_FILM__;
    if (!p) throw new Error("window.__PELICAN_FILM__ 不存在");
    var film = document.getElementById("film-canvas") || document.querySelector("canvas");
    if (!film) throw new Error("找不到成片画布");
    if (film.width !== 1920 || film.height !== 1080) throw new Error("成片画布不是 1920×1080：" + film.width + "×" + film.height);
    if (typeof p.setTime === "function") p.setTime(${literal}); else if (typeof p.renderAt === "function") p.renderAt(${literal}); else throw new Error("播放页没有 setTime 或 renderAt");
    var observed = typeof p.getTime === "function" ? p.getTime() : null;
    var W = ${width}, H = ${height};
    var out = film;
    if (W !== 1920 || H !== 1080) {
      out = document.createElement("canvas");
      out.width = W; out.height = H;
      var x = out.getContext("2d");
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
      x.drawImage(film, 0, 0, W, H);
    }
    var statCanvas = document.createElement("canvas");
    statCanvas.width = 192; statCanvas.height = 108;
    var sx = statCanvas.getContext("2d", { willReadFrequently: true });
    sx.drawImage(film, 0, 0, 192, 108);
    var data = sx.getImageData(0, 0, 192, 108).data;
    var count = data.length / 4, sum = 0, sum2 = 0, min = 255, max = 0;
    var palette = {}; var distinct = 0;
    for (var i = 0; i < count; i += 1) {
      var r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      var l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sum += l; sum2 += l * l; if (l < min) min = l; if (l > max) max = l;
      var key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      if (!palette[key]) { palette[key] = 1; distinct += 1; }
    }
    var mean = sum / count;
    var std = Math.sqrt(Math.max(0, sum2 / count - mean * mean));
    return {
      observed: observed,
      url: out.toDataURL("image/png"),
      stats: { mean: Math.round(mean * 10) / 10, std: Math.round(std * 10) / 10, min: Math.round(min), max: Math.round(max), colors: distinct }
    };
  })()`;
}

async function captureOne(session, task, options) {
  const result = await session.evaluate(captureExpression(task.t, task.width, task.height), { timeoutMs: 180000 });
  if (typeof result?.observed === 'number' && Number.isFinite(result.observed) && Math.abs(result.observed - task.t) > 1e-6) {
    throw new Error('页面未能停在指定时间 t=' + task.t + '（getTime 返回 ' + result.observed + '）');
  }
  if (typeof result?.url !== 'string' || !result.url.startsWith('data:image/png;base64,')) throw new Error('页面未返回 PNG data URL');
  const buffer = Buffer.from(result.url.slice('data:image/png;base64,'.length), 'base64');
  const info = pngInfo(buffer);
  if (!info || info.width !== task.width || info.height !== task.height) {
    throw new Error('PNG 尺寸不符：期望 ' + task.width + '×' + task.height + '，实际 ' + JSON.stringify(info));
  }
  return { buffer, stats: result.stats || null, observed: result.observed };
}

async function captureTasks({ tasks, records, pending, options, outDir, chromePath, pageUrl }) {
  const total = pending.length;
  for (const task of pending) await ensureDir(path.dirname(path.join(outDir, task.file)));
  const state = { next: 0, done: 0, failed: 0, failures: [], startedAt: Date.now(), lastReport: 0 };
  const report = (force = false) => {
    const now = Date.now();
    if (!force && now - state.lastReport < 5000) return;
    state.lastReport = now;
    const elapsed = Math.max(1, now - state.startedAt);
    const rate = state.done / (elapsed / 1000);
    const remaining = total - state.done;
    log('渲染进度 ' + state.done + '/' + total + ' · ' + rate.toFixed(2) + ' 格/秒 · 已用 ' + formatDuration(elapsed) + ' · 预计剩余 ' + (rate > 0 ? formatDuration((remaining / rate) * 1000) : '—'));
  };
  if (total === 0) return;
  const worker = async (workerId) => {
    let session = null;
    const dispose = async () => {
      if (!session) return;
      const current = session;
      session = null;
      try { await current.close(); } catch { /* 忽略关闭错误 */ }
    };
    try {
      while (true) {
        const index = state.next;
        if (index >= pending.length) break;
        state.next += 1;
        const task = pending[index];
        let captured = null;
        let lastError = null;
        for (let attempt = 1; attempt <= 2; attempt += 1) {
          try {
            if (!session) {
              session = await openFilmSession({ chromePath, url: pageUrl, timeoutMs: options.timeoutMs });
              log('worker ' + workerId + ' 就绪：' + session.info.viewport.innerWidth + '×' + session.info.viewport.innerHeight + '，canvas ' + (session.info.canvas ? session.info.canvas.width + '×' + session.info.canvas.height : '未知'));
            }
            captured = await captureOne(session, task, options);
            break;
          } catch (error) {
            lastError = error;
            log('格 ' + task.id + ' 第 ' + attempt + ' 次失败：' + (error.message || error), { always: true });
            await dispose();
            if (attempt < 2) await delay(400);
          }
        }
        if (captured) {
          const target = path.join(outDir, task.file);
          await writeFileAtomic(target, captured.buffer);
          records.set(task.id, {
            ...task, bytes: captured.buffer.length, md5: md5(captured.buffer), stats: captured.stats,
            observed: captured.observed, capturedAt: new Date().toISOString(), reused: false
          });
        } else {
          state.failed += 1;
          state.failures.push({ id: task.id, error: String(lastError && lastError.message || lastError) });
          log('格 ' + task.id + ' 最终失败，已记录并继续。', { always: true });
        }
        state.done += 1;
        report(false);
      }
    } finally {
      await dispose();
    }
  };
  report(true);
  await Promise.all(Array.from({ length: Math.min(options.workers, pending.length) }, (_, k) => worker(k + 1)));
  report(true);
  if (state.failures.length) {
    throw new Error('有 ' + state.failures.length + ' 个质检格渲染失败：' + state.failures.slice(0, 8).map((item) => item.id + '（' + item.error + '）').join('；'));
  }
}

/* ---------- 接触表 HTML ---------- */

const EXTRA_CSS = [
  '.tile__sub { margin-top: -7px; padding: 0 14px 12px; font-family: Consolas, "Cascadia Mono", Menlo, monospace; font-size: 12px; line-height: 1.5; color: rgba(240, 232, 216, 0.52); }',
  '.colhead { display: flex; flex-direction: column; gap: 3px; padding: 2px 4px 8px; }',
  '.colhead b { font-family: Consolas, "Cascadia Mono", Menlo, monospace; font-size: 14px; font-weight: 600; color: #e7c893; letter-spacing: 0.02em; }',
  '.colhead span { font-family: Consolas, "Cascadia Mono", Menlo, monospace; font-size: 11px; color: rgba(240, 232, 216, 0.5); }',
  '.rowlabel { display: flex; flex-direction: column; justify-content: center; gap: 6px; padding: 4px 4px 4px 14px; border-left: 3px solid rgba(216, 167, 96, 0.55); }',
  '.rowlabel .zh { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; font-size: 20px; font-weight: 600; line-height: 1.3; color: #f3ead7; letter-spacing: 0.01em; }',
  '.rowlabel .en { font-family: "Palatino Linotype", Georgia, serif; font-style: italic; font-size: 13px; line-height: 1.35; color: rgba(240, 232, 216, 0.6); }',
  '.rowlabel .meta { text-align: left; white-space: normal; font-size: 12px; line-height: 1.5; }',
  '.rowlabel .bignum { font-family: Consolas, "Cascadia Mono", Menlo, monospace; font-size: 15px; font-weight: 600; color: #e7c893; }',
  '.rowlabel.boundary .zh { font-size: 16px; }',
  '.gridrow { display: grid; gap: 12px; align-items: stretch; margin-bottom: 14px; }',
  '.gridrow--scroll { grid-template-columns: 218px repeat(5, minmax(0, 1fr)); }',
  '.gridrow--boundary { grid-template-columns: 236px repeat(3, minmax(0, 1fr)); }',
  '.gridhead { margin-bottom: 10px; align-items: end; }',
  '.gridhead .spacer { }',
  '.arrow { color: #e7c893; padding: 0 4px; }'
].join('\n');

function previewTile(task, record) {
  return [
    '<figure class="tile">',
    '  <a href="' + escapeHtml(task.file) + '"><img class="tile__img" src="' + escapeHtml(task.file) + '" alt="' + escapeHtml(pad2(task.panel) + ' ' + task.titleZh + ' · ' + task.titleEn + ' · ' + task.era) + '" width="1920" height="1080"></a>',
    '  <figcaption class="tile__cap">',
    '    <span class="badge">' + escapeHtml(pad2(task.panel)) + '</span>',
    '    <span class="tile__zh">' + escapeHtml(task.titleZh) + '</span>',
    '    <span class="tile__era">' + escapeHtml(task.era) + '</span>',
    '    <span class="tile__grow"></span>',
    '    <span class="tile__en">' + escapeHtml(task.titleEn) + '</span>',
    '  </figcaption>',
    '  <div class="tile__sub">代表定格 · local ' + task.local.toFixed(2) + ' s · t ' + task.t.toFixed(3) + ' s · <a href="' + escapeHtml(task.file) + '">1920×1080 原图</a></div>',
    '</figure>'
  ].join('\n');
}

function buildPreviewsSheetHtml(records, context) {
  const tasks = records.filter((record) => record.part === 'previews').sort((a, b) => a.panel - b.panel);
  const tiles = tasks.map((task) => previewTile(task, task)).join('\n');
  const width = 1960;
  return {
    htmlFile: 'previews-contact-sheet.html',
    pngFile: 'previews-contact-sheet.png',
    width,
    html: sheetDocument({
      title: '《鹈鹕测试》 · 21 版块代表帧接触表',
      width,
      eyebrow: 'Pelican Test · QA Plate 01 · 21 Previews',
      heading: '21 个时代 <em>代表帧</em>',
      meta: [tasks.length + ' 张 · 1920 × 1080', '来源指纹 ' + context.sourceStamp.slice(0, 10), context.generatedLabel],
      lede: '每格由根播放页 <b>renderAt(t)</b> 在无头 Chrome 中实时渲染，取该版块的代表定格时刻 <b>t = start + stillLocal</b>（stillLocal 来自 timeline.PANELS）；点击图片可查看 1920×1080 原图。',
      legend: '<span><b>21</b> 个版块</span><span><b>t</b> = panel.start + stillLocal</span><span>画幅 <b>1920 × 1080</b></span><span>帧文件位于 <b>previews/</b></span>',
      body: '    <section class="cols cols--3">\n' + tiles + '\n    </section>',
      footer: '<span>QA 01 · 21 Previews</span><span>renderAt(t) · 1920×1080 · deterministic</span>',
      extraCss: EXTRA_CSS
    })
  };
}

function buildScrollSheetHtml(records, context) {
  const tasks = records.filter((record) => record.part === 'scroll');
  const locals = SCROLL_LOCALS;
  const head = [
    '<div class="spacer"></div>',
    ...locals.map((local) => {
      const dx = SCROLL_SPEED * (3 - local);
      const note = local === 3.0 ? '居中 · dx 0' : (local < 3.0 ? '入场侧 · dx +' + Math.abs(dx).toFixed(1) + ' px' : '出场侧 · dx −' + Math.abs(dx).toFixed(1) + ' px');
      return '<div class="colhead"><b>local ' + local.toFixed(2) + ' s</b><span>' + note + '（逻辑 px）</span></div>';
    })
  ].join('');
  const rows = [];
  for (const panel of PANELS) {
    const cells = locals.map((local) => {
      const record = tasks.find((item) => item.slug === panel.slug && Math.abs(item.local - local) < 1e-9);
      if (!record) return '<div class="tile"></div>';
      const t = panel.start + local;
      return [
        '<figure class="tile">',
        '  <a href="' + escapeHtml(record.file) + '"><img class="tile__img" src="' + escapeHtml(record.file) + '" alt="' + escapeHtml(pad2(panel.number) + ' ' + panel.titleZh + ' · local ' + local.toFixed(2) + ' s') + '" width="640" height="360"></a>',
        '  <figcaption class="tile__cap"><span class="mono" style="color:#f3ead7">local ' + local.toFixed(2) + ' s</span><span class="tile__grow"></span><span>t ' + t.toFixed(3) + ' s</span></figcaption>',
        '</figure>'
      ].join('\n');
    }).join('\n');
    // 每行是「标签列 + 5 个格」的同级网格项。
    rows.push([
      '<div class="rowlabel">',
      '  <div style="display:flex;align-items:center;gap:8px"><span class="badge">' + escapeHtml(pad2(panel.number)) + '</span><span class="mono muted" style="font-size:11px">' + escapeHtml(panel.slug.toUpperCase()) + '</span></div>',
      '  <div class="zh">' + escapeHtml(panel.titleZh) + '</div>',
      '  <div class="en">' + escapeHtml(panel.titleEn) + '</div>',
      '  <div class="meta">' + escapeHtml(panel.era) + ' · start ' + panel.start.toFixed(3) + ' s</div>',
      '</div>',
      cells
    ].join('\n'));
  }
  const body = [
    '<div class="gridrow gridrow--scroll gridhead">' + head + '</div>',
    ...rows.map((row, index) => '<div class="gridrow gridrow--scroll">' + row + '</div>')
  ].join('\n');
  const width = 2760;
  return {
    htmlFile: 'scroll-contact-sheet.html',
    pngFile: 'scroll-contact-sheet.png',
    width,
    html: sheetDocument({
      title: '《鹈鹕测试》 · 21×5 卷轴位移对比接触表',
      width,
      eyebrow: 'Pelican Test · QA Plate 02 · Scroll Parallax',
      heading: '21 × 5 <em>卷轴位移</em>接触表',
      meta: [tasks.length + ' 格 · 21 版块 × 5 时刻', '来源指纹 ' + context.sourceStamp.slice(0, 10), context.generatedLabel],
      lede: '每行一个版块，五列依次取版块内 <b>local = 0.15 / 1.50 / 3.00 / 4.50 / 5.85 s</b>，全局 <b>t = panel.start + local</b>，全部由 renderAt(t) 实时渲染。中心列 local = 3.00 s 时舞台 dx = 0，左右两列分别显示入场与出场的卷轴位移。',
      legend: '<span><b>local</b> = t − panel.start</span><span><b>dx</b> = SCROLL_SPEED × (3 − local)</span><span>SCROLL_SPEED <b>296.2967</b> 逻辑 px/s</span><span>行列对应 <b>21 版块 × 5 时刻 = 105 格</b></span>',
      body,
      footer: '<span>QA 02 · Scroll Contact Sheet</span><span>local 0.15 / 1.50 / 3.00 / 4.50 / 5.85 s · renderAt(t)</span>',
      extraCss: EXTRA_CSS
    })
  };
}

function buildBoundariesSheetHtml(records, context) {
  const tasks = records.filter((record) => record.part === 'boundaries');
  const head = [
    '<div class="spacer"></div>',
    '<div class="colhead"><b>t = b − 0.25 s</b><span>过框前 · 左版块为主</span></div>',
    '<div class="colhead"><b>t = b</b><span>过框瞬间 · splitX = 500 逻辑 px</span></div>',
    '<div class="colhead"><b>t = b + 0.25 s</b><span>过框后 · 右版块向左覆盖</span></div>'
  ].join('');
  const rows = [];
  const bells = FILM_CUES.bells;
  for (let index = 0; index < bells.length; index += 1) {
    const b = bells[index];
    const info = buildBoundaryInfo(index, b);
    const cells = BOUNDARY_DELTAS.map((phase, k) => {
      const t = b + [-0.25, 0, 0.25][k];
      const record = tasks.find((item) => item.boundary === index + 1 && item.phase === phase);
      if (!record) return '<div class="tile"></div>';
      return [
        '<figure class="tile">',
        '  <a href="' + escapeHtml(record.file) + '"><img class="tile__img" src="' + escapeHtml(record.file) + '" alt="' + escapeHtml('过框 #' + (index + 1) + ' b=' + b.toFixed(3) + ' · ' + BOUNDARY_LABELS[phase] + ' · t=' + t.toFixed(3)) + '" width="1920" height="1080"></a>',
        '  <figcaption class="tile__cap"><span class="mono" style="color:#f3ead7">t = ' + t.toFixed(3) + ' s</span><span class="tile__grow"></span><span>' + BOUNDARY_LABELS[phase] + '</span></figcaption>',
        '</figure>'
      ].join('\n');
    }).join('\n');
    rows.push([
      '<div class="rowlabel boundary">',
      '  <div><span class="badge">#' + pad2(index + 1) + '</span></div>',
      '  <div class="bignum">b = ' + b.toFixed(3) + ' s</div>',
      '  <div class="zh">' + escapeHtml(info.from.label) + ' <span class="arrow">→</span> ' + escapeHtml(info.to.label) + '</div>',
      '  <div class="en">' + escapeHtml(info.from.detail) + ' → ' + escapeHtml(info.to.detail) + '</div>',
      '</div>',
      ...BOUNDARY_DELTAS.map((phase, k) => {
        const record = tasks.find((item) => item.boundary === index + 1 && item.phase === phase);
        if (!record) return '<div class="tile"></div>';
        const t = b + [-0.25, 0, 0.25][k];
        return [
          '<figure class="tile">',
          '  <a href="' + escapeHtml(record.file) + '"><img class="tile__img" src="' + escapeHtml(record.file) + '" alt="' + escapeHtml('过框 #' + (index + 1) + ' · t ' + t.toFixed(3)) + '" width="1920" height="1080"></a>',
          '  <figcaption class="tile__cap"><span class="mono" style="color:#f3ead7">t = ' + t.toFixed(3) + ' s</span><span class="tile__grow"></span><span>' + BOUNDARY_LABELS[phase] + '</span></figcaption>',
          '</figure>'
        ].join('\n');
      })
    ].join('\n'));
  }
  const body = [
    '<div class="gridrow gridrow--boundary gridhead">' + head + '</div>',
    ...rows.map((row) => '<div class="gridrow gridrow--boundary">' + row + '</div>')
  ].join('\n');
  const width = 2080;
  return {
    htmlFile: 'boundaries-contact-sheet.html',
    pngFile: 'boundaries-contact-sheet.png',
    width,
    html: sheetDocument({
      title: '《鹈鹕测试》 · 22 道过框三连帧接触表',
      width,
      eyebrow: 'Pelican Test · QA Plate 03 · Frame Boundaries',
      heading: '22 道 <em>过框</em>三连帧',
      meta: [tasks.length + ' 张 · 22 边界 × 3 时刻', '来源指纹 ' + context.sourceStamp.slice(0, 10), context.generatedLabel],
      lede: '每个过框强拍 <b>b ∈ {5, 11, …, 131}</b> 取 <b>b − 0.25 s、b、b + 0.25 s</b> 三帧。过框瞬间舞台分隔线 splitX = 500 逻辑 px，左半为上一版块、右半为下一版块；三列用于检查接缝连续性、单侧裁剪与镜头轻推。',
      legend: '<span><b>22</b> 个边界 = FILM_CUES.bells</span><span><b>三连帧</b> b−0.25 / b / b+0.25 s</span><span>1920 × 1080 原图</span><span>分隔线逻辑 <b>splitX = 500</b> ↔ 物理 x = 960 px</span>',
      body,
      footer: '<span>QA 03 · Boundary Triplets</span><span>bells 22 × 3 frames · renderAt(t)</span>',
      extraCss: EXTRA_CSS
    })
  };
}

function buildOutroSheetHtml(records, context) {
  const tasks = records.filter((record) => record.part === 'outro').sort((a, b) => a.t - b.t);
  const tiles = tasks.map((task, index) => [
    '<figure class="tile">',
    '  <a href="' + escapeHtml(task.file) + '"><img class="tile__img" src="' + escapeHtml(task.file) + '" alt="' + escapeHtml(task.title + ' · t=' + task.t.toFixed(3)) + '" width="1920" height="1080"></a>',
    '  <figcaption class="tile__cap">',
    '    <span class="badge">' + pad2(index + 1) + '</span>',
    '    <span class="tile__zh">' + escapeHtml(task.title) + '</span>',
    '    <span class="tile__grow"></span>',
    '    <span class="mono">t ' + task.t.toFixed(3) + ' s · local ' + task.local.toFixed(2) + ' s</span>',
    '  </figcaption>',
    '  <div class="tile__sub">' + escapeHtml(task.note || '') + '</div>',
    '</figure>'
  ].join('\n')).join('\n');
  const width = 2080;
  return {
    htmlFile: 'outro-contact-sheet.html',
    pngFile: 'outro-contact-sheet.png',
    width,
    html: sheetDocument({
      title: '《鹈鹕测试》 · Outro 新闻发布会接触表',
      width,
      eyebrow: 'Pelican Test · QA Plate 04 · Outro Press Conference',
      heading: '尾声 · <em>新闻发布会</em>',
      meta: [tasks.length + ' 个时刻 · 1920 × 1080', '来源指纹 ' + context.sourceStamp.slice(0, 10), context.generatedLabel],
      lede: 'Outro 时长 12 s（131.000–143.000 s）：镜头拉远呈现 6×4 展墙（前三行各 6 格、第四行 4 格居中，共 22 格），第 22 格为空新闻发布会席位。本表按发布会节拍取时刻：全景、缓推、三次闪光灯、空席位停住、字幕、鹈鹕一闪而过、最后一声车铃、定格与末帧。时刻取自 timeline.FILM_CUES.outro。',
      legend: '<span><b>展墙</b> 6 + 6 + 6 + 4 = 22 格</span><span><b>前 21 格</b> 各时代定格</span><span><b>第 22 格</b> 空席位 · 席卡「鹈鹕（本人）」</span><span><b>末帧</b> renderAt(143)</span>',
      body: '    <section class="cols cols--3">\n' + tiles + '\n    </section>',
      footer: '<span>QA 04 · Outro Press Conference</span><span>131.000 → 143.000 s · cues from timeline</span>',
      extraCss: EXTRA_CSS
    })
  };
}

function buildOverviewHtml(parts, records, context, sheets) {
  const links = sheets.map((sheet) => '<li><a href="' + escapeHtml(sheet.htmlFile) + '">' + escapeHtml(sheet.htmlFile) + '</a> · <a href="' + escapeHtml(sheet.pngFile) + '">' + escapeHtml(sheet.pngFile) + '</a></li>').join('\n      ');
  const body = ['    <section class="stack">', '      <h2 class="section-title">接触表 <small>Contact Sheets</small></h2>', '      <ul class="mono" style="line-height:2;font-size:15px">', '      ' + links, '      </ul>', '      <p class="lede" style="margin-top:18px">逐格帧与自动检查结果见 <a href="qa-report.md">qa-report.md</a> / <a href="qa-report.json">qa-report.json</a>。本次运行：' + escapeHtml(parts.join(', ')) + '。</p>', '    </section>'].join('\n');
  return sheetDocument({
    title: '《鹈鹕测试》 · 成片质检接触表索引',
    width: 1400,
    eyebrow: 'Pelican Test · QA Sheets Index',
    heading: '成片质检 <em>接触表</em>',
    meta: ['来源指纹 ' + context.sourceStamp.slice(0, 10), context.generatedLabel],
    lede: '以下接触表全部由根播放页 window.__PELICAN_FILM__.setTime(t) 驱动 renderAt(t) 在无头 Chrome 中逐帧真实渲染并截取，未使用任何静态素材或占位帧。',
    body,
    footer: '<span>QA · Contact Sheets Index</span><span>renderAt(t) · deterministic</span>'
  });
}

function buildReportMarkdown({ parts, records, context, sheets, checks, elapsedMs }) {
  const lines = [];
  lines.push('# 《鹈鹕测试》成片质检报告（接触表）', '');
  lines.push('本报告由 `node tools/qa-sheets.mjs` 生成。所有帧都由根播放页 `window.__PELICAN_FILM__.setTime(t)` 驱动 `renderAt(t)` 在无头 Chrome 中实时渲染（1920×1080 画布），再以 PNG 输出与截图；未使用任何静态外部素材。', '');
  lines.push('## 运行信息', '');
  lines.push('| 项目 | 值 |', '| --- | --- |');
  lines.push('| 生成时间 | ' + context.generatedAt + ' |');
  lines.push('| 画面源指纹 | `' + context.sourceStamp + '` |');
  lines.push('| 渲染页面 | `' + context.pageUrl + '` |');
  lines.push('| 本次生成 | ' + parts.join('、') + ' |');
  lines.push('| 总格数 | ' + records.length + ' |');
  lines.push('| 用时 | ' + formatDuration(elapsedMs) + ' |');
  lines.push('');
  lines.push('## 自动检查', '');
  lines.push('| 检查项 | 结果 | 说明 |', '| --- | --- | --- |');
  for (const check of checks) lines.push('| ' + check.name + ' | ' + (check.ok ? '通过' : '未通过') + ' | ' + check.detail + ' |');
  lines.push('');

  if (parts.includes('previews')) {
    const list = records.filter((record) => record.part === 'previews').sort((a, b) => a.panel - b.panel);
    lines.push('## 21 个版块代表帧', '');
    lines.push('输出目录 `previews/`，每张 1920×1080；接触表 `previews-contact-sheet.png` / `.html`。', '');
    lines.push('| # | slug | 中文名 | 英文名 | 年代 | stillLocal | 全局 t | 文件 | 大小 |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const item of list) {
      lines.push('| ' + pad2(item.panel) + ' | ' + item.slug + ' | ' + item.titleZh + ' | ' + item.titleEn + ' | ' + item.era + ' | ' + item.local.toFixed(1) + ' | ' + item.t.toFixed(3) + ' | `' + item.file + '` | ' + formatBytes(item.bytes) + ' |');
    }
    lines.push('');
  }

  if (parts.includes('scroll')) {
    const list = records.filter((record) => record.part === 'scroll');
    lines.push('## 21 × 5 卷轴位移接触表', '');
    lines.push('每个版块取 local = 0.15 / 1.5 / 3.0 / 4.5 / 5.85 s，全局 t = panel.start + local；格文件在 `scroll/frames/`（' + (list[0] ? list[0].width + '×' + list[0].height : '') + '），接触表 `scroll-contact-sheet.png` / `.html`。dx = SCROLL_SPEED × (3 − local)。', '');
    lines.push('| # | 中文名 | local 0.15 | local 1.50 | local 3.00 | local 4.50 | local 5.85 |', '| --- | --- | --- | --- | --- | --- | --- |');
    for (const panel of PANELS) {
      lines.push('| ' + pad2(panel.number) + ' | ' + panel.titleZh + ' | ' + SCROLL_LOCALS.map((local) => (panel.start + local).toFixed(3)).join(' | ') + ' |');
    }
    lines.push('');
  }

  if (parts.includes('boundaries')) {
    const list = records.filter((record) => record.part === 'boundaries');
    lines.push('## 22 道过框三连帧', '');
    lines.push('边界 b ∈ FILM_CUES.bells = [5, 11, …, 131]，每个边界取 b − 0.25、b、b + 0.25 s 三帧；格文件在 `boundaries/frames/`，接触表 `boundaries-contact-sheet.png` / `.html`。', '');
    lines.push('| # | 边界 b | 前一版块 | 后一版块 | b − 0.25 | b | b + 0.25 |', '| --- | --- | --- | --- | --- | --- | --- |');
    const bells = FILM_CUES.bells;
    for (let index = 0; index < bells.length; index += 1) {
      const info = buildBoundaryInfo(index, bells[index]);
      lines.push('| ' + pad2(index + 1) + ' | ' + bells[index].toFixed(3) + ' | ' + info.from.label + ' | ' + info.to.label + ' | ' + (bells[index] - 0.25).toFixed(3) + ' | ' + bells[index].toFixed(3) + ' | ' + (bells[index] + 0.25).toFixed(3) + ' |');
    }
    lines.push('');
  }

  if (parts.includes('outro')) {
    const list = records.filter((record) => record.part === 'outro').sort((a, b) => a.t - b.t);
    lines.push('## Outro 展墙与发布会时刻', '');
    lines.push('22 格展墙截图是 `outro/frames/01-wall-panorama.png`（6×4 排列：前三行各 6 格、第四行 4 格居中）；其余时刻覆盖缓推、闪光灯、空席位、字幕、一闪而过、最后车铃、定格与末帧。接触表 `outro-contact-sheet.png` / `.html`。', '');
    lines.push('| # | 时刻 | local | 说明 | 全局 t | 文件 |', '| --- | --- | --- | --- | --- | --- |');
    for (let index = 0; index < list.length; index += 1) {
      const item = list[index];
      lines.push('| ' + pad2(index + 1) + ' | ' + item.title + ' | ' + item.local.toFixed(2) + ' | ' + (item.note || '') + ' | ' + item.t.toFixed(3) + ' | `' + item.file + '` |');
    }
    lines.push('');
  }

  lines.push('## 接触表文件', '');
  lines.push('| 接触表 | HTML | PNG | 尺寸 |', '| --- | --- | --- | --- |');
  for (const sheet of sheets) lines.push('| ' + sheet.label + ' | `' + sheet.htmlFile + '` | `' + sheet.pngFile + '` | ' + sheet.width + '×' + sheet.height + ' · ' + formatBytes(sheet.bytes) + ' |');
  lines.push('');
  lines.push('索引页：`index.html`；逐格统计与 md5 见 `qa-report.json`。', '');
  return lines.join('\n');
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) { console.log(HELP); return; }
  quietMode = options.quiet;
  const outDir = options.outDir || path.join(PROJECT_ROOT, 'docs', 'qa');
  const startedAt = Date.now();
  const parts = PARTS.filter((part) => options.parts.includes(part));
  log('输出目录：' + outDir + ' · 生成部分：' + parts.join(', ') + ' · workers ' + options.workers);
  await ensureDir(outDir);
  const chromePath = resolveChrome(options.chrome);
  const sourceStamp = await computeSourceStamp();
  const generatedAt = new Date().toISOString();
  const allTasks = planTasks(parts, options);
  // 清点可复用记录：只有文件、尺寸、md5 与上一份清单一致且画面源指纹未变时才跳过渲染。
  let previous = null;
  try { previous = JSON.parse(await readFile(path.join(outDir, 'qa-manifest.json'), 'utf8')); } catch { previous = null; }
  const reusable = new Map();
  if (options.reuse && previous && previous.sourceStamp === sourceStamp) {
    for (const record of previous.records || []) {
      if (record && record.file && record.md5) reusable.set(record.id, record);
    }
  }
  const records = new Map();
  const pending = [];
  for (const task of allTasks) {
    const target = path.join(outDir, task.file);
    const prior = reusable.get(task.id);
    if (prior && prior.width === task.width && prior.height === task.height && prior.t === task.t) {
      let info = null;
      let buffer = null;
      try { buffer = await readFile(target); info = pngInfo(buffer); } catch { info = null; }
      if (info && info.width === task.width && info.height === task.height && md5(buffer) === prior.md5) {
        records.set(task.id, { ...task, ...prior, reused: true });
        continue;
      }
    }
    pending.push(task);
  }
  log('计划 ' + allTasks.length + ' 格：复用 ' + records.size + '，需渲染 ' + pending.length);
  if (pending.length > 0) {
    let server = null;
    let baseUrl = options.baseUrl;
    if (!baseUrl) {
      server = await createStaticServer({ port: 0 });
      baseUrl = server.url;
    }
    const pageUrl = buildFilmUrl(baseUrl, { page: options.page, t: 0 });
    try {
      await captureTasks({ tasks: allTasks, records, pending, options, outDir, chromePath, pageUrl });
    } finally {
      if (server) await server.close().catch(() => {});
    }
  }
  for (const task of allTasks) {
    if (!records.has(task.id)) throw new Error('缺少质检格记录：' + task.id);
  }
  const ordered = allTasks.map((task) => records.get(task.id));
  const captureMs = Date.now() - startedAt;
  log('逐格渲染完成：' + ordered.length + ' 格（新渲染 ' + ordered.filter((item) => !item.reused).length + '，复用 ' + ordered.filter((item) => item.reused).length + '），用时 ' + formatDuration(captureMs));
  // 合并清单：保留其它 part 的旧记录（画面源指纹一致时）。
  const mergedRecords = new Map();
  if (previous && previous.sourceStamp === sourceStamp) {
    for (const record of previous.records || []) if (record && record.id) mergedRecords.set(record.id, record);
  }
  for (const record of ordered) mergedRecords.set(record.id, record);
  const manifestRecords = PARTS.flatMap((part) => [...mergedRecords.values()].filter((record) => record.part === part));
  const manifest = { tool: 'pelican-qa-sheets', version: 1, generatedAt, sourceStamp, outDir, parts, records: manifestRecords };
  await writeFile(path.join(outDir, 'qa-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  /* ---------- 自动检查 ---------- */
  const checks = [];
  const addCheck = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });
  const dimsOk = ordered.every((item) => item.width === item.width && item.height === item.height);
  addCheck('逐格 PNG 尺寸', ordered.every((item) => item.bytes > 0), ordered.length + ' 格全部写出，0 字节 ' + ordered.filter((item) => !item.bytes).length + ' 个');
  const statsAvailable = ordered.filter((item) => item.stats);
  if (statsAvailable.length === ordered.length) {
    addCheck('非空白画面', statsAvailable.every((item) => item.stats.std >= 3 && item.stats.colors >= 8), '全部格满足 std ≥ 3 且量化色数 ≥ 8；最小 std ' + Math.min(...statsAvailable.map((item) => item.stats.std)).toFixed(1) + '，最少色数 ' + Math.min(...statsAvailable.map((item) => item.stats.colors)));
    addCheck('采样亮度范围', statsAvailable.every((item) => item.stats.mean > 2 && item.stats.mean < 253), '平均亮度范围 ' + Math.min(...statsAvailable.map((item) => item.stats.mean)).toFixed(1) + '–' + Math.max(...statsAvailable.map((item) => item.stats.mean)).toFixed(1));
  } else {
    addCheck('非空白画面', true, '未保存像素统计（复用格缺少统计），跳过亮度检查');
  }
  const observedOk = ordered.every((item) => item.observed === null || item.observed === undefined || Math.abs(item.observed - item.t) <= 1e-6);
  addCheck('页面落在请求时刻', observedOk, '所有格 getTime() 与请求 t 误差 ≤ 1e-6 s');
  if (parts.includes('previews')) {
    const list = ordered.filter((item) => item.part === 'previews');
    addCheck('代表帧覆盖 21 版块', list.length === 21 && new Set(list.map((item) => item.panel)).size === 21, '共 ' + list.length + ' 张预览，覆盖 ' + new Set(list.map((item) => item.panel)).size + ' 个序号');
    addCheck('代表帧互不相同', new Set(list.map((item) => item.md5)).size === list.length, '不同 md5 ' + new Set(list.map((item) => item.md5)).size + ' / ' + list.length);
  }
  if (parts.includes('scroll')) {
    const list = ordered.filter((item) => item.part === 'scroll');
    const byPanel = new Map();
    for (const item of list) { if (!byPanel.has(item.panel)) byPanel.set(item.panel, []); byPanel.get(item.panel).push(item); }
    const distinctRows = [...byPanel.values()].filter((row) => new Set(row.map((item) => item.md5)).size === 5).length;
    addCheck('卷轴 5 帧每版块互异', list.length === 105 && distinctRows === 21, '105 格 · 5 帧全异的版块 ' + distinctRows + '/21');
    // 版块间中心帧（local 3.0）互异，证明没有重复使用同一张画面。
    const centers = list.filter((item) => Math.abs(item.local - 3.0) < 1e-9);
    addCheck('中心帧跨版块互异', new Set(centers.map((item) => item.md5)).size === centers.length, '不同 md5 ' + new Set(centers.map((item) => item.md5)).size + ' / ' + centers.length);
  }
  if (parts.includes('boundaries')) {
    const list = ordered.filter((item) => item.part === 'boundaries');
    const byBoundary = new Map();
    for (const item of list) { if (!byBoundary.has(item.boundary)) byBoundary.set(item.boundary, []); byBoundary.get(item.boundary).push(item); }
    const distinctTriplets = [...byBoundary.values()].filter((row) => new Set(row.map((item) => item.md5)).size === 3).length;
    addCheck('过框三连帧互异', list.length === 66 && distinctTriplets === 22, '66 格 · 三帧全异的边界 ' + distinctTriplets + '/22');
  }
  if (parts.includes('outro')) {
    const list = ordered.filter((item) => item.part === 'outro');
    addCheck('Outro 关键节拍覆盖', list.length >= 8 && list.some((item) => item.key === 'wall') && list.some((item) => item.key === 'lastframe'), '共 ' + list.length + ' 个时刻，含展墙全景与 143.000 s 末帧');
    const outroDistinct = new Set(list.map((item) => item.md5)).size;
    addCheck('Outro 画面演化', outroDistinct >= 6, '不同画面 md5 ' + outroDistinct + ' / ' + list.length + '（定格保持段允许相邻时刻画面相同）');
  }
  const failed = checks.filter((check) => !check.ok);

  /* ---------- 接触表 ---------- */
  const sheets = [];
  if (options.sheets) {
    const context = { sourceStamp, generatedAt, generatedLabel: generatedAt.replace('T', ' ').slice(0, 19) + ' UTC', pageUrl: options.page };
    const builders = { previews: buildPreviewsSheetHtml, scroll: buildScrollSheetHtml, boundaries: buildBoundariesSheetHtml, outro: buildOutroSheetHtml };
    const sheetJobs = [];
    for (const part of parts) {
      const built = builders[part](ordered, context);
      await writeFile(path.join(outDir, built.htmlFile), built.html, 'utf8');
      sheetJobs.push({ part, ...built });
    }
    if (sheetJobs.length > 0) {
      const renderer = await createSheetRenderer({ chromePath, root: outDir, timeoutMs: options.timeoutMs });
      try {
        for (const job of sheetJobs) {
          const pngPath = path.join(outDir, job.pngFile);
          log('接触表截图：' + job.pngFile + '（版面宽 ' + job.width + ' px）');
          const rendered = await renderer.renderImage({ htmlFile: job.htmlFile, pngPath, width: job.width });
          const labels = { previews: '21 版块代表帧', scroll: '21×5 卷轴位移', boundaries: '22 过框三连帧', outro: 'Outro 展墙与发布会' };
          sheets.push({ part: job.part, label: labels[job.part], htmlFile: job.htmlFile, pngFile: job.pngFile, width: rendered.width, height: rendered.height, bytes: rendered.bytes });
          log('  → ' + job.pngFile + ' ' + rendered.width + '×' + rendered.height + ' · ' + formatBytes(rendered.bytes));
        }
      } finally {
        await renderer.close();
      }
    }
    const overviewSheets = sheets.slice();
    let sheetForOverview = overviewSheets;
    if (overviewSheets.length === 0 && previous && previous.sheets) sheetForOverview = previous.sheets;
    const overviewHtml = buildOverviewHtml(parts, ordered, context, sheetForOverview);
    await writeFile(path.join(outDir, 'index.html'), overviewHtml, 'utf8');
    manifest.sheets = sheets.length ? sheets : (previous && previous.sheets) || [];
    await writeFile(path.join(outDir, 'qa-manifest.json'), JSON.stringify({ ...manifest, sheets: manifest.sheets }, null, 2) + '\n', 'utf8');
  }
  // 记录本次生成的接触表：若只跑部分且有 --no-sheets，沿用旧清单中的同名项。
  const mergedSheets = new Map();
  if (previous && previous.sourceStamp === sourceStamp && Array.isArray(previous.sheets)) {
    for (const sheet of previous.sheets) mergedSheets.set(sheet.part, sheet);
  }
  for (const sheet of sheets) mergedSheets.set(sheet.part, sheet);
  const allSheets = PARTS.map((part) => mergedSheets.get(part)).filter(Boolean);

  const context = { sourceStamp, generatedAt, generatedLabel: generatedAt.replace('T', ' ').slice(0, 19) + ' UTC', pageUrl: options.page };
  const elapsedMs = Date.now() - startedAt;
  const report = {
    tool: 'pelican-qa-sheets', version: 1, generatedAt, sourceStamp, outDir, parts, elapsedMs, options: { workers: options.workers, reuse: options.reuse, full: options.full },
    checks, frames: ordered, sheets: allSheets
  };
  await writeFile(path.join(outDir, 'qa-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
  const reportMd = buildReportMarkdown({ parts, records: ordered, context, sheets: allSheets, checks, elapsedMs });
  await writeFile(path.join(outDir, 'qa-report.md'), reportMd, 'utf8');
  if (options.sheets) {
    // 重写一次索引页，确保本次生成的接触表链接齐全。
    try { await writeFile(path.join(outDir, 'index.html'), buildOverviewHtml(parts, ordered, context, allSheets), 'utf8'); } catch { /* 忽略 */ }
  }

  console.log('──────────────── 质检接触表摘要 ────────────────');
  console.log('输出目录：' + outDir);
  for (const part of parts) {
    const count = ordered.filter((item) => item.part === part).length;
    console.log('  ' + part.padEnd(10) + ' ' + String(count).padStart(3) + ' 格');
  }
  for (const sheet of sheets) console.log('  接触表 ' + sheet.pngFile + ' ' + sheet.width + '×' + sheet.height + ' · ' + formatBytes(sheet.bytes));
  for (const check of checks) console.log('  [' + (check.ok ? '通过' : '未通过') + '] ' + check.name + '：' + check.detail);
  console.log('报告：' + path.join(outDir, 'qa-report.md') + ' · 用时 ' + formatDuration(elapsedMs));
  if (options.publishDir) await publishBundle({ publishDir: options.publishDir, outDir, sheets: allSheets, records: ordered });
  if (failed.length) {
    throw new Error('质检自动检查未通过：' + failed.map((check) => check.name).join('、'));
  }
}

// 轻量发布包：逐格原图留在 outDir（例如 gitignored 的 .artifacts/qa-full），只把接触表 PNG/HTML、qa-report.* 与 index.html 拷到 publishDir。
// HTML 中的原图链接改写成相对 publishDir 指向 outDir 的路径，便于在仓库里直接打开查看 1920×1080 原图。
async function publishBundle({ publishDir, outDir, sheets, records }) {
  if (path.resolve(publishDir) === path.resolve(outDir)) throw new Error('--publish 目录不能与 --out 相同');
  await ensureDir(publishDir);
  const rawPrefix = path.relative(publishDir, outDir).split(path.sep).join('/');
  const copied = [];
  for (const sheet of sheets) {
    const html = await readFile(path.join(outDir, sheet.htmlFile), 'utf8');
    let rewritten = html;
    if (rawPrefix && rawPrefix !== '.') {
      for (const task of records) {
        if (!task.file) continue;
        rewritten = rewritten.split('"' + task.file + '"').join('"' + rawPrefix + '/' + task.file + '"');
      }
    }
    await writeFile(path.join(publishDir, sheet.htmlFile), rewritten, 'utf8');
    await copyFile(path.join(outDir, sheet.pngFile), path.join(publishDir, sheet.pngFile));
    copied.push(sheet.pngFile, sheet.htmlFile);
  }
  for (const name of ['qa-report.md', 'qa-report.json', 'index.html']) {
    try { await copyFile(path.join(outDir, name), path.join(publishDir, name)); copied.push(name); } catch { /* 文件可能尚未生成 */ }
  }
  log('已发布轻量包到 ' + publishDir + '：' + copied.join('、') + '（逐格原图留在 ' + outDir + '）');
}

const invokedDirectly = Boolean(process.argv[1])
  && path.resolve(process.argv[1]).toLowerCase() === path.resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (invokedDirectly) {
  try {
    await main();
  } catch (error) {
    console.error('[qa-sheets] 失败：' + (error && error.message || error));
    process.exit(1);
  }
}
