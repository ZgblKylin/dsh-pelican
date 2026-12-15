#!/usr/bin/env node
/**
 * 自动质检：
 * 1) 静态扫描：禁止 Math.random / 时间驱动画面 / TODO 占位；文件完整性。
 * 2) 无头 Chrome：23 个场景 × 多个时刻渲染无异常、非空白、确定性、耗时；全部 22 道过框窗口可渲染。
 * 3) 若存在 audio/build/pelican_audio.wav：校验采样率/声道/时长/峰值与每段 RMS。
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { startServer } from './serve.mjs';
import { launchBrowser, ROOT_DIR } from './cdp.mjs';
import * as TL from '../src/beat/timeline.js';

const errors = [], warnings = [], notes = [];
function walk(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name === 'node_modules' || e.name === 'build') continue; out.push(...walk(p, exts)); }
    else if (exts.some(x => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

// ---------- 1) 静态扫描 ----------
const codeFiles = [...walk(path.join(ROOT_DIR, 'src'), ['.js']), ...walk(path.join(ROOT_DIR, 'audio'), ['.js', '.html'])];
for (const f of codeFiles) {
  const rel = path.relative(ROOT_DIR, f).replace(/\\/g, '/');
  const txt = fs.readFileSync(f, 'utf8');
  const isMain = rel.startsWith('src/main/') || (rel.startsWith('audio/') && rel.endsWith('.html'));
  if (/Math\.random\s*\(/.test(txt)) errors.push('发现 Math.random: ' + rel);
  if (!isMain) {
    if (/\bDate\.now\s*\(/.test(txt) || /\bperformance\.now\s*\(/.test(txt) || /new\s+Date\s*\(/.test(txt)) errors.push('发现时间驱动（非纯函数）: ' + rel);
  }
  if (/\bTODO\b|\bFIXME\b|\bTBD\b/.test(txt)) errors.push('发现 TODO/FIXME 标记: ' + rel);
  if (/占位|placeholder/i.test(txt) && !rel.includes('outro')) {
    // 仅提示（注释中可能合法解释），不直接判失败
    warnings.push('文本含“占位/placeholder”字样，请人工确认非占位实现: ' + rel);
  }
}
const expected = ['intro', ...TL.ERAS.map(e => e.id), 'outro'];
for (const id of expected) if (!fs.existsSync(path.join(ROOT_DIR, 'src', 'scenes', id + '.js'))) errors.push('缺少场景文件: src/scenes/' + id + '.js');
notes.push('静态扫描文件数: ' + codeFiles.length);

// ---------- 2) 浏览器渲染 ----------
const results = [];
let browser = null, server = null;
try {
  server = await startServer({ port: 0 });
  browser = await launchBrowser({ width: 1920, height: 1080 });
  const page = await browser.newPage({ width: 1920, height: 1080, url: 'http://127.0.0.1:' + server.port + '/index.html?frame=1' });
  await page.waitFor('window.__pelican && window.__pelican.ready === true', 90000);
  const missing = JSON.parse(await page.evaluate('JSON.stringify(window.__pelican.missing || [])'));
  if (missing.length) errors.push('场景模块未全部载入，缺少: ' + missing.join(', '));
  const sceneIds = ['intro', ...TL.ERAS.map(e => e.id), 'outro'];
  // 逐个场景预览：本地 0.8 / 2.6 / 4.6
  for (const id of sceneIds) {
    for (const local of [0.8, 2.6, 4.6]) {
      try {
        await page.evaluate('window.__pelican.renderPreview(' + JSON.stringify(id) + ',' + local + ')');
        const stat = await page.evaluate('(() => { const c = window.__pelican.canvas, g = window.__pelican.ctx; const d = g.getImageData(0, 0, c.width, c.height).data; let sum=0,sum2=0,n=0; for (let i=0;i<d.length;i+=4096){ const l=(d[i]+d[i+1]+d[i+2])/3; sum+=l; sum2+=l*l; n++; } const m=sum/n; return {mean:m, std:Math.sqrt(Math.max(0,sum2/n-m*m))}; })()');
        if (!(stat.std > 4)) errors.push(id + ' @本地' + local + ' 画面近乎空白 (std=' + stat.std.toFixed(2) + ')');
        results.push({ id, local, std: +stat.std.toFixed(1) });
      } catch (err) { errors.push('渲染失败 ' + id + ' @本地' + local + ': ' + (err && err.message || err)); }
    }
  }
  await page.evaluate('window.__pelican.renderPreview("intro", 1.0);true');
  // 全片关键帧：过框窗口与首尾
  const keyTimes = [0.1, 2.5, 4.9, 5.0, 5.3, 10.7, 11.0, 11.3, 34.8, 35.0, 76.8, 77.0, 94.7, 95.0, 95.3, 100.7, 101.0, 130.7, 131.0, 131.3, 135.5, 136.2, 140.5, 142.5, 142.9, 142.99];
  for (const t of keyTimes) {
    try { await page.evaluate('window.__pelican.renderAt(' + t + ')'); } catch (err) { errors.push('全片渲染失败 t=' + t + ': ' + (err && err.message || err)); }
  }
  // 22 个边界窗口逐一检查
  for (const T of TL.BOUNDARIES) {
    for (const dt of [-0.3, 0, 0.3]) {
      try { await page.evaluate('window.__pelican.renderAt(' + (T + dt) + ')'); } catch (err) { errors.push('过框渲染失败 t=' + (T + dt) + ': ' + (err && err.message || err)); }
    }
  }
  // save/restore 配对检查：任何场景净泄漏都会破坏舞台裁剪
  await page.evaluate('(() => { const p = CanvasRenderingContext2D.prototype; if (window.__depthPatched) return true; window.__depthPatched = true; window.__depth = 0; const os = p.save, or = p.restore; p.save = function(){ window.__depth++; return os.call(this); }; p.restore = function(){ window.__depth--; return or.call(this); }; return true; })()');
  for (const id of sceneIds) {
    try {
      const dep = await page.evaluate('(() => { window.__depth = 0; window.__pelican.renderPreview(' + JSON.stringify(id) + ', 2.6); return window.__depth; })()');
      if (dep !== 0) errors.push(id + ' render 净 save/restore 不平衡: depth=' + dep);
    } catch (err) { errors.push('save 配对检查失败 ' + id + ': ' + (err && err.message || err)); }
  }
  for (const T of TL.BOUNDARIES) {
    try {
      const dep = await page.evaluate('(() => { window.__depth = 0; window.__pelican.renderAt(' + T + '); return window.__depth; })()');
      if (dep !== 0) errors.push('过框 t=' + T + ' 净 save/restore 不平衡: depth=' + dep);
    } catch (err) { errors.push('save 配对检查失败 t=' + T + ': ' + (err && err.message || err)); }
  }
  // 确定性：同 t 重复渲染 + 中间插一帧后再次渲染，比较 dataURL 哈希
  const detTimes = [3.3, 13.0, 31.2, 55.5, 79.1, 85.4, 95.02, 103.6, 110.1, 115.2, 131.2, 136.2];
  for (const t of detTimes) {
    await page.evaluate('window.__pelican.renderAt(' + t + ')');
    const a = await page.evaluate('window.__pelican.canvas.toDataURL("image/png")');
    await page.evaluate('window.__pelican.renderAt(' + (t + 0.37) + ')');
    await page.evaluate('window.__pelican.renderAt(' + t + ')');
    const b = await page.evaluate('window.__pelican.canvas.toDataURL("image/png")');
    const ha = crypto.createHash('sha1').update(a).digest('hex'), hb = crypto.createHash('sha1').update(b).digest('hex');
    if (ha !== hb) errors.push('确定性失败：t=' + t + ' 两次渲染不一致');
  }
  // 预热后每场景耗时
  const timings = {};
  for (const era of TL.ERAS) {
    try {
      const ms = await page.evaluate('(() => { const t0 = performance.now(); window.__pelican.renderPreview(' + JSON.stringify(era.id) + ', 2.6); const a = performance.now() - t0; const t1 = performance.now(); window.__pelican.renderPreview(' + JSON.stringify(era.id) + ', 2.8); const b = performance.now() - t1; return [a, b]; })()');
      timings[era.id] = { first: Math.round(ms[0]), warm: Math.round(ms[1]) };
      if (ms[1] > 2000) warnings.push(era.id + ' 单帧耗时偏高: ' + Math.round(ms[1]) + 'ms');
    } catch (err) { errors.push('耗时测试失败 ' + era.id + ': ' + (err && err.message || err)); }
  }
  notes.push('各版块渲染耗时(ms): ' + Object.entries(timings).map(([k, v]) => k.replace(/^s\d+_/, '') + ' warm=' + v.warm + '/first=' + v.first).join(', '));
  await page.close();
} catch (err) {
  errors.push('浏览器质检异常: ' + (err && err.stack || err));
} finally {
  try { if (browser) await browser.close(); } catch {}
  try { if (server) await server.close(); } catch {}
}

// ---------- 3) 音频 WAV 校验 ----------
const wavPath = path.join(ROOT_DIR, 'audio', 'build', 'pelican_audio.wav');
if (fs.existsSync(wavPath)) {
  const buf = fs.readFileSync(wavPath);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') errors.push('WAV 文件头无效');
  else {
    let off = 12, fmt = null, dataOff = -1, dataLen = 0;
    while (off + 8 <= buf.length) {
      const id = buf.toString('ascii', off, off + 4); const sz = buf.readUInt32LE(off + 4);
      if (id === 'fmt ') fmt = { format: buf.readUInt16LE(off + 8), channels: buf.readUInt16LE(off + 10), sr: buf.readUInt32LE(off + 12), bits: buf.readUInt16LE(off + 22) };
      else if (id === 'data') { dataOff = off + 8; dataLen = Math.min(sz, buf.length - dataOff); break; }
      off += 8 + sz + (sz & 1);
    }
    if (!fmt || dataOff < 0) errors.push('WAV 缺少 fmt/data 块');
    else {
      const dur = dataLen / (fmt.sr * fmt.channels * (fmt.bits / 8));
      notes.push('WAV: ' + fmt.sr + 'Hz ' + fmt.channels + 'ch ' + fmt.bits + 'bit 时长 ' + dur.toFixed(3) + 's');
      if (fmt.sr !== 48000 || fmt.channels !== 2 || fmt.bits !== 16) errors.push('WAV 规格不是 48kHz 立体声 16bit');
      if (Math.abs(dur - TL.DURATION) > 0.05) errors.push('WAV 时长不是 143s: ' + dur);
      const nSamples = Math.min(dataLen / 2, Math.floor(dur * fmt.sr) * fmt.channels);
      let peak = 0;
      let nan = 0;
      const segs = [{ name: 'intro', a: 0, b: 5 }, ...TL.ERAS.map(e => ({ name: e.id, a: e.start, b: e.end })), { name: 'outro', a: 131, b: 143 }];
      const report = [];
      for (const sg of segs) {
        const i0 = Math.floor(sg.a * fmt.sr) * fmt.channels, i1 = Math.min(nSamples, Math.floor(sg.b * fmt.sr) * fmt.channels);
        let sum = 0, cnt = 0, localPeak = 0;
        for (let i = i0; i < i1; i++) { const v = buf.readInt16LE(dataOff + i * 2) / 32768; if (!Number.isFinite(v)) nan++; sum += v * v; cnt++; if (Math.abs(v) > localPeak) localPeak = Math.abs(v); }
        const rms = Math.sqrt(sum / Math.max(1, cnt));
        if (localPeak > peak) peak = localPeak;
        report.push(sg.name + ':' + (20 * Math.log10(Math.max(1e-6, rms))).toFixed(1) + 'dB');
        if (sg.name !== 'outro' && rms < 0.002) errors.push('WAV 段落近乎静音: ' + sg.name + ' rms=' + rms.toFixed(5));
      }
      notes.push('WAV 分段 RMS(dBFS): ' + report.join(' '));
      if (nan) errors.push('WAV 含 NaN');
      if (peak >= 0.999) errors.push('WAV 峰值削波: ' + peak.toFixed(3));
      // 结尾 142.8–143.0 应明显低于尾声主体（只剩车铃余音）
      const tail0 = Math.floor(142.85 * fmt.sr) * fmt.channels, tail1 = Math.min(nSamples, Math.floor(142.98 * fmt.sr) * fmt.channels);
      let ts = 0, tc = 0; for (let i = tail0; i < tail1; i++) { const v = buf.readInt16LE(dataOff + i * 2) / 32768; ts += v * v; tc++; }
      const tailRms = Math.sqrt(ts / Math.max(1, tc));
      notes.push('WAV 尾声尾段 RMS=' + tailRms.toFixed(5) + ' 峰值=' + peak.toFixed(3));
    }
  }
} else {
  warnings.push('未找到 audio/build/pelican_audio.wav（跳过音频校验；请运行 node tools/render-audio.mjs）');
}

for (const n of notes) console.log('INFO ' + n);
for (const w of warnings) console.log('WARN ' + w);
if (errors.length) { console.log('FAIL ' + errors.length + ' 项:'); for (const e of errors) console.log('  - ' + e); process.exitCode = 1; }
else console.log('ALL CHECKS PASSED (' + results.length + ' 个场景预览采样)');