/**
 * s21 现代极简 SVG 矢量与代码线框（2020 年代 · 大模型时代）
 * 深色 IDE：左侧高亮 SVG 源码逐行写出；暗青坐标网格 + 标尺；右侧 LAYERS / LIVE 参数面板；
 * 路面为带坐标节点的发光青色矢量水平基准线（y=842）。
 * 主体：先用青色贝塞尔控制点 / 切线手柄 / 线框结构 + 共享 pose 勾勒，
 * 再由扫描写线从左到右"写"出线条丝滑、明暗克制的极简矢量成稿；本地 4.15s 前写完，4.4 前完全复原标准位。
 */
import {
  getCached, seededRandom, clamp, lerp, smoothstep, TAU,
  roundRectPath, traceSmooth, drawText,
} from '../kit/index.js';
import {
  computePose, bodyPath, headPath, wingPath, tailPath, pouchPath, upperBillPath, lowerBillPath,
  featherPath, spokeSegments,
} from '../rig/index.js';

const VX = -389, VW = 1778, VH = 1000;
const ED_R = 62;
const S21_START = 125;

// ---------------- 极简调色：墨蓝 + 冰青 + 一点鎏金 ----------------
const P = {
  ink: '#031019', ink2: '#061623',
  ice: '#f0fdff', ice2: '#c4f3ff', pale: '#8ee9fb', cyan: '#52e3ff', cyan2: '#2daacb', teal: '#1b7696',
  azure: '#124b66', deep: '#0b3047', deeper: '#082234',
  gold: '#ffd98a', goldHi: '#fff2cc', amber: '#f0a55d', amberDeep: '#c97743',
};

const clamp01 = (u) => (u < 0 ? 0 : u > 1 ? 1 : u);
const easeInOutQuad = (u) => { u = clamp01(u); return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; };

// ============================================================
// 左侧 SVG 源码（真实 SVG 结构，逐行写出 + 语法高亮）
// ============================================================
const CODE = [
  '<svg viewBox="0 0 1000 1000" data-test="pelican">',
  '  <defs>',
  '    <linearGradient id="plume" x2="1" y2="1">',
  '      <stop offset="0" stop-color="#eafaff"/>',
  '      <stop offset=".5" stop-color="#74d9ef"/>',
  '      <stop offset="1" stop-color="#15506b"/>',
  '    </linearGradient>',
  '    <linearGradient id="beak" x2="1" y2="1">',
  '      <stop offset="0" stop-color="#ffd98a"/>',
  '      <stop offset="1" stop-color="#e5864d"/>',
  '    </linearGradient>',
  '    <filter id="glow">',
  '      <feGaussianBlur stdDeviation="3"/>',
  '    </filter>',
  '  </defs>',
  '  <!-- 鹈鹕测试：画一只骑自行车的鹈鹕 -->',
  '  <g id="pelican" data-testid="pelican">',
  '    <path id="tail" fill="url(#plume)"',
  '          d="M348 414 C324 398 296 390 268 399Z"/>',
  '    <path id="body" fill="url(#plume)"',
  '          d="M340 430 C336 398 352 360 390 328',
  '             440 310 492 308 540 324 C576 354',
  '             596 394 590 434 566 470 528 498',
  '             482 512 432 506 386 486Z"/>',
  '    <path id="wing" fill="url(#plume)"',
  '          d="M545 390 C556 410 590 470 600 499',
  '             590 512 556 500 535 470Z"/>',
  '    <path id="leg-near" fill="none" stroke="#f2a45f"',
  '          stroke-width="15"',
  '          d="M462 482 Q430 560 486 640"/>',
  '    <path id="bill" fill="url(#beak)"',
  '          d="M656 268 C692 266 744 275 800 293',
  '             842 314 856 330 849 339 836 328Z"/>',
  '    <path id="pouch" fill="url(#beak)"',
  '          d="M654 296 C716 314 764 324 810 331',
  '             840 334 844 344 822 362 790 375Z"/>',
  '    <circle id="eye" cx="644" cy="270" r="5.8"',
  '            fill="#fff3c4" stroke="#0b1d2c"/>',
  '  </g>',
  '  <g id="bicycle" fill="none" stroke="#58e7ff">',
  '    <circle id="wheel-rear" cx="354" cy="748" r="94"/>',
  '    <circle id="wheel-front" cx="650" cy="748" r="94"/>',
  '    <circle id="rim-rear" cx="354" cy="748" r="82"/>',
  '    <circle id="rim-front" cx="650" cy="748" r="82"/>',
  '    <path id="frame" d="M486 770 L354 748 L448 552Z"/>',
  '    <path id="frame2" d="M448 552 L617 552 628 618"/>',
  '    <circle id="chainring" cx="486" cy="770" r="27"/>',
  '    <path id="chain" d="M459 744 H352 M461 796 H354"/>',
  '  </g>',
  '  <animate attributeName="crank" dur="1s"',
  '           repeatCount="indefinite"/>',
  '</svg>',
];
// 把最长一行压进编辑区宽度
const CODE_TOP = 103, CODE_BOTTOM = 934;
const CODE_LH = (CODE_BOTTOM - CODE_TOP) / CODE.length;
const CODE_FS = CODE.length > 46 ? 13.2 : 14;

const TOKCOL = {
  tag: '#7de7ff', attr: '#b39dff', str: '#ffd580', num: '#ffb86c',
  punc: '#5f839c', comment: '#507a90', text: '#a7c1d4', kw: '#ff9ecb',
};

function tokenizeLine(line) {
  const out = [];
  let i = 0;
  while (i < line.length) {
    if (line.startsWith('<!--', i)) {
      const e = line.indexOf('-->', i); const end = e < 0 ? line.length : e + 3;
      out.push({ t: line.slice(i, end), c: TOKCOL.comment }); i = end; continue;
    }
    if (line[i] === '"') {
      let j = i + 1; while (j < line.length && line[j] !== '"') j++; j = Math.min(line.length, j + 1);
      out.push({ t: line.slice(i, j), c: TOKCOL.str }); i = j; continue;
    }
    if (line[i] === '<') {
      if (line[i + 1] === '/') { out.push({ t: '</', c: TOKCOL.punc }); i += 2; continue; }
      out.push({ t: '<', c: TOKCOL.punc }); i++;
      let j = i; while (j < line.length && /[\w:-]/.test(line[j])) j++;
      if (j > i) { out.push({ t: line.slice(i, j), c: TOKCOL.tag }); i = j; }
      continue;
    }
    if (line[i] === '/' && line[i + 1] === '>') { out.push({ t: '/>', c: TOKCOL.punc }); i += 2; continue; }
    if (line[i] === '>') { out.push({ t: '>', c: TOKCOL.punc }); i++; continue; }
    if (/[A-Za-z_]/.test(line[i])) {
      let j = i; while (j < line.length && /[\w:-]/.test(line[j])) j++;
      let k = j; while (k < line.length && line[k] === ' ') k++;
      if (line[k] === '=') { out.push({ t: line.slice(i, j), c: TOKCOL.attr }); i = j; continue; }
      out.push({ t: line.slice(i, j), c: TOKCOL.text }); i = j; continue;
    }
    let j = i; while (j < line.length && line[j] === ' ') j++;
    if (j > i) { out.push({ t: line.slice(i, j), c: TOKCOL.text }); i = j; continue; }
    out.push({ t: line[i], c: TOKCOL.punc }); i++;
  }
  return out;
}

let CODE_TOK = null, CODE_FONT_PX = 13.4;
function ensureCodeTokens(ctx) {
  if (CODE_TOK) return CODE_TOK;
  ctx.save(); ctx.font = '500 ' + CODE_FS + 'px Consolas, "Courier New", monospace';
  CODE_TOK = CODE.map(line => tokenizeLine(line).map(tk => ({ t: tk.t, c: tk.c, w: ctx.measureText(tk.t).width })));
  ctx.restore();
  return CODE_TOK;
}

function drawCodePanel(ctx, t, local) {
  const lines = ensureCodeTokens(ctx);
  const raw = clamp01((local - 0.08) / 4.02);
  const linesFloat = 2.2 + raw * (lines.length - 2.2);
  const full = Math.min(lines.length, Math.floor(linesFloat));
  const frac = linesFloat - full;
  const baseOf = (i) => CODE_TOP + i * CODE_LH + CODE_LH - 4.4;
  ctx.save();
  ctx.beginPath(); ctx.rect(VX, 98, 450, 838); ctx.clip();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const curLine = Math.min(lines.length - 1, full);
  // 当前行底带
  ctx.fillStyle = 'rgba(64,200,240,0.07)'; ctx.fillRect(VX + 1, CODE_TOP + curLine * CODE_LH, 449, CODE_LH);
  ctx.fillStyle = 'rgba(90,235,255,0.85)'; ctx.fillRect(VX + 1, CODE_TOP + curLine * CODE_LH, 2.2, CODE_LH);

  let cursorX = VX + 20, cursorY = baseOf(curLine) - 12;
  for (let i = 0; i < full && i < lines.length; i++) {
    ctx.font = '500 11px Consolas, monospace'; ctx.fillStyle = 'rgba(95,150,178,0.5)'; ctx.textAlign = 'right';
    ctx.fillText(String(i + 1).padStart(2, ' '), -350, baseOf(i));
    ctx.textAlign = 'left'; ctx.font = '500 ' + CODE_FS + 'px Consolas, "Courier New", monospace';
    let x = -338;
    for (const tk of lines[i]) { ctx.fillStyle = tk.c; ctx.fillText(tk.t, x, baseOf(i)); x += tk.w; }
    if (i === full - 1) { cursorX = x + 2; cursorY = baseOf(i) - 12.4; }
  }
  if (full < lines.length && frac > 0.002) {
    const i = full, toks = lines[i];
    const totalChars = toks.reduce((s, tk) => s + tk.t.length, 0);
    const nChars = Math.floor(totalChars * frac);
    ctx.font = '500 11px Consolas, monospace'; ctx.fillStyle = 'rgba(120,200,225,0.7)'; ctx.textAlign = 'right';
    ctx.fillText(String(i + 1).padStart(2, ' '), -350, baseOf(i));
    ctx.textAlign = 'left'; ctx.font = '500 ' + CODE_FS + 'px Consolas, "Courier New", monospace';
    let x = -338, remain = nChars;
    for (const tk of toks) {
      if (remain <= 0) break;
      const take = Math.min(tk.t.length, remain);
      ctx.fillStyle = tk.c;
      if (take === tk.t.length) { ctx.fillText(tk.t, x, baseOf(i)); x += tk.w; }
      else { const part = tk.t.slice(0, take); ctx.fillText(part, x, baseOf(i)); x += ctx.measureText(part).width; }
      remain -= take;
    }
    cursorX = x + 1.5; cursorY = baseOf(i) - 12.4;
  } else if (full >= lines.length) {
    const i = lines.length - 1;
    let x = -338; for (const tk of lines[i]) x += tk.w;
    cursorX = x + 2; cursorY = baseOf(i) - 12.4;
  }
  // 打字光标
  if ((t * 2.4) % 1 < 0.58) {
    ctx.fillStyle = 'rgba(110,240,255,0.85)'; ctx.fillRect(cursorX, cursorY, 7.2, CODE_LH - 3.2);
  }
  ctx.restore();
}

// ============================================================
// 背景缓存：深色网格、标尺、编辑区外壳、右侧面板底、标题卡底
// ============================================================
// 世界层背景：深色底 + 冷光 + 暗青坐标网格 + 十字节点 + 标尺 + 画布虚线框（随版块向左滚动）
function paintWorld21(g) {
  g.save(); g.translate(-VX, 0);
  const base = g.createLinearGradient(0, 0, 0, VH);
  base.addColorStop(0, '#03080f'); base.addColorStop(0.46, '#06131d'); base.addColorStop(1, '#040b13');
  g.fillStyle = base; g.fillRect(VX, 0, VW, VH);
  const glow = (x, y, r, col) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); };
  glow(560, 430, 560, 'rgba(36,156,210,0.16)'); glow(1040, 770, 430, 'rgba(40,110,220,0.08)'); glow(1200, 140, 350, 'rgba(80,210,240,0.05)');

  // 暗青坐标网格
  for (let x = Math.ceil(VX / 40) * 40; x <= 1389; x += 40) {
    const major = x % 200 === 0;
    g.strokeStyle = major ? 'rgba(80,210,240,0.13)' : 'rgba(80,190,220,0.055)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, VH); g.stroke();
  }
  for (let y = 0; y <= 1000; y += 40) {
    const major = y % 200 === 0;
    g.strokeStyle = major ? 'rgba(80,210,240,0.13)' : 'rgba(80,190,220,0.055)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(VX, y); g.lineTo(1389, y); g.stroke();
  }
  g.fillStyle = 'rgba(130,230,250,0.28)';
  for (let x = Math.ceil(VX / 100) * 100; x <= 1389; x += 100) for (let y = 100; y < 1000; y += 100) {
    g.beginPath(); g.arc(x, y, 1.5, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(110,220,245,0.28)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y); g.moveTo(x, y - 4); g.lineTo(x, y + 4); g.stroke();
  }
  // 世界坐标轴标注（每 200 一个，随版块滚动，提示镜头正沿 x 轴向右推进）
  g.font = '600 10.5px Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  for (let x = -200; x <= 1200; x += 200) {
    g.fillStyle = 'rgba(120,220,245,0.30)';
    g.fillText('x ' + (x >= 0 ? '+' : '') + x, x, 986);
  }

  // 顶部标尺
  g.strokeStyle = 'rgba(100,220,245,0.28)'; g.lineWidth = 1; g.beginPath(); g.moveTo(VX, 24); g.lineTo(1389, 24); g.stroke();
  g.font = '10px Consolas, monospace'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  for (let x = Math.ceil((VX + 8) / 10) * 10; x <= 1388; x += 10) {
    const len = x % 100 === 0 ? 11 : x % 50 === 0 ? 7 : 4;
    g.strokeStyle = x % 100 === 0 ? 'rgba(120,230,250,0.42)' : 'rgba(100,200,230,0.2)';
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, len); g.stroke();
    if (x % 100 === 0) { g.fillStyle = 'rgba(120,220,240,0.4)'; g.fillText(String(x - 500), x + 3, 21); }
  }
  // 右侧标尺
  g.strokeStyle = 'rgba(100,220,245,0.22)'; g.lineWidth = 1; g.beginPath(); g.moveTo(1368, 24); g.lineTo(1368, 1000); g.stroke();
  for (let y = 40; y <= 1000; y += 10) {
    const len = y % 100 === 0 ? 12 : y % 50 === 0 ? 8 : 4;
    g.strokeStyle = y % 100 === 0 ? 'rgba(120,230,250,0.35)' : 'rgba(100,200,230,0.17)';
    g.beginPath(); g.moveTo(1389, y); g.lineTo(1389 - len, y); g.stroke();
  }
  // 预览画布虚线框（无填充，世界坐标地标）
  g.strokeStyle = 'rgba(90,220,245,0.2)'; g.lineWidth = 1.2; g.setLineDash([6, 6]);
  g.strokeRect(240, 222, 638, 686); g.setLineDash([]);
  g.fillStyle = 'rgba(120,225,245,0.35)'; g.font = '600 10.5px Consolas, monospace'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillText('viewBox="0 0 1000 1000"', 244, 216);
  g.restore();
}

// 编辑器面板外壳（卷轴模式下作为屏幕 HUD，固定在屏幕左侧）
function paintEditor21(g) {
  g.save(); g.translate(-VX, 0);
  const ep = g.createLinearGradient(VX, 0, 62, 0); ep.addColorStop(0, '#06111b'); ep.addColorStop(0.65, '#071520'); ep.addColorStop(1, '#06111a');
  g.fillStyle = ep; g.fillRect(VX, 0, 451, 1000);
  g.fillStyle = '#081a28'; g.fillRect(VX, 0, 451, 96);
  g.fillStyle = 'rgba(80,215,245,0.2)'; g.fillRect(VX, 96, 451, 1.2);
  g.fillStyle = 'rgba(80,215,245,0.3)'; g.fillRect(61, 0, 1.4, 1000);
  // 窗口三色点
  [['#ff6b6b', -368], ['#ffd166', -351], ['#4fd1a5', -334]].forEach(([col, x]) => { g.globalAlpha = 0.76; g.fillStyle = col; g.beginPath(); g.arc(x, 23, 5.2, 0, TAU); g.fill(); });
  g.globalAlpha = 1;
  // 标签页
  g.fillStyle = '#0d2434'; g.beginPath(); roundRectPath(g, -286, 38, 142, 32, 8); g.fill();
  g.strokeStyle = 'rgba(90,225,250,0.35)'; g.lineWidth = 1.2; g.stroke();
  g.fillStyle = '#ffb86c'; g.beginPath(); g.moveTo(-274, 48); g.lineTo(-267, 52); g.lineTo(-267, 61); g.lineTo(-274, 65); g.lineTo(-281, 61); g.lineTo(-281, 52); g.closePath(); g.fill();
  g.fillStyle = '#d6f8ff'; g.font = '600 13px Consolas, "Courier New", monospace'; g.textAlign = 'left'; g.fillText('pelican.svg', -258, 59);
  g.fillStyle = 'rgba(170,215,235,0.55)'; g.fillText('×', -143, 59);
  g.fillStyle = 'rgba(150,200,220,0.5)'; g.font = '500 13px Consolas, monospace'; g.fillText('motion.ts', -117, 59);
  g.fillStyle = 'rgba(110,180,205,0.62)'; g.font = '500 11.5px Consolas, monospace'; g.fillText('benchmark / pelican.svg / g#pelican / path#body', -368, 87);
  // 行号槽
  g.fillStyle = 'rgba(3,10,16,0.4)'; g.fillRect(VX, 97, 42, 842);
  g.fillStyle = 'rgba(80,160,190,0.16)'; g.fillRect(-348, 97, 1, 842);
  // 底部状态栏
  g.fillStyle = '#06131d'; g.fillRect(VX, 940, 451, 60);
  g.fillStyle = 'rgba(80,215,245,0.18)'; g.fillRect(VX, 939, 451, 1.2);
  g.fillStyle = '#5ee4c0'; g.font = '600 12px Consolas, monospace'; g.textAlign = 'left'; g.fillText('● Benchmark 21 / 21 ✓', -368, 967);
  g.fillStyle = 'rgba(150,205,225,0.6)'; g.font = '500 11px Consolas, monospace'; g.textAlign = 'right'; g.fillText('UTF-8   SVG   Prettier ✓', 48, 967);
  g.textAlign = 'left'; g.fillStyle = 'rgba(120,170,190,0.5)'; g.fillText('Ln 38, Col 24   Spaces: 2   UTF-8   LF', -368, 986);
  // 滚动条
  g.fillStyle = 'rgba(80,200,230,0.22)'; g.beginPath(); roundRectPath(g, 53, 106, 3.4, 360, 1.7); g.fill();
  g.restore();
}

// 右侧 LAYERS / LIVE PARAMS 面板外壳（屏幕 HUD）
function paintSideShells21(g) {
  g.save(); g.translate(-VX, 0);
  const side = (yy, hh) => {
    g.fillStyle = 'rgba(5,14,23,0.66)'; g.beginPath(); roundRectPath(g, 1114, yy, 252, hh, 9); g.fill();
    g.strokeStyle = 'rgba(86,220,246,0.16)'; g.lineWidth = 1.2; g.stroke();
  };
  side(210, 304); side(532, 258);
  g.restore();
}

// ============================================================
// 道路：带坐标节点的发光青色水平基准线
// ============================================================
function drawRoad(ctx, t, pose) {
  const x0 = 86, x1 = 1364, y = 842;
  // 基线下的冷光带
  const gl = ctx.createLinearGradient(0, y - 26, 0, y + 96);
  gl.addColorStop(0, 'rgba(60,220,255,0)'); gl.addColorStop(0.28, 'rgba(60,220,255,0.13)'); gl.addColorStop(1, 'rgba(60,220,255,0)');
  ctx.fillStyle = gl; ctx.fillRect(x0, y - 26, x1 - x0, 122);
  // 主基准线（发光）
  ctx.save();
  ctx.shadowColor = '#40e7ff'; ctx.shadowBlur = 18;
  const lg = ctx.createLinearGradient(x0, 0, x1, 0);
  lg.addColorStop(0, 'rgba(90,230,255,0)'); lg.addColorStop(0.08, 'rgba(110,236,255,0.72)');
  lg.addColorStop(0.5, '#c5f9ff'); lg.addColorStop(0.92, 'rgba(110,236,255,0.72)'); lg.addColorStop(1, 'rgba(90,230,255,0)');
  ctx.strokeStyle = lg; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
  ctx.restore();
  // 次级线
  ctx.strokeStyle = 'rgba(70,210,240,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0 + 30, y + 8); ctx.lineTo(x1 - 30, y + 8); ctx.stroke();
  ctx.strokeStyle = 'rgba(70,210,240,0.14)'; ctx.beginPath(); ctx.moveTo(x0 + 70, y + 14); ctx.lineTo(x1 - 70, y + 14); ctx.stroke();

  // 刻度
  for (let x = 100; x <= 1350; x += 25) {
    const major = x % 100 === 0;
    ctx.strokeStyle = major ? 'rgba(120,232,250,0.6)' : 'rgba(100,210,235,0.25)';
    ctx.lineWidth = major ? 1.5 : 1;
    ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.lineTo(x, y + (major ? 11 : 5)); ctx.stroke();
    if (x % 200 === 0) drawText(ctx, String(x), x, y + 29, { size: 11, weight: '500', family: 'mono', color: 'rgba(120,215,235,0.48)', align: 'center' });
  }
  // 坐标节点
  const major = [354, 500, 650, 856];
  for (const nx of major) {
    ctx.save(); ctx.shadowColor = '#4ce8ff'; ctx.shadowBlur = 10;
    ctx.fillStyle = '#071724'; ctx.beginPath(); ctx.arc(nx, y, 6.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#a9f5ff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(nx, y, 6.2, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#d8fcff'; ctx.beginPath(); ctx.arc(nx, y, 2.2, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(100,230,250,0.35)'; ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(nx, y + 6); ctx.lineTo(nx, y + 34); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const nx of [114, 240, 448, 560, 748, 950, 1030, 1180, 1280, 1350]) {
    ctx.strokeStyle = 'rgba(110,225,245,0.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(nx - 4, y); ctx.lineTo(nx + 4, y); ctx.moveTo(nx, y - 4); ctx.lineTo(nx, y + 4); ctx.stroke();
  }
  // 主节点说明
  drawText(ctx, 'anchor (500, 842)', 500, y + 50, { size: 12.2, weight: '600', family: 'mono', color: 'rgba(150,238,252,0.85)', align: 'center', letterSpacing: 0.4 });
  // 道路透视小刻度（基准线之下的暗网格）
  ctx.strokeStyle = 'rgba(70,190,220,0.14)'; ctx.lineWidth = 1;
  const pp = (t * 0.25) % 1;
  for (let k = 0; k < 12; k++) {
    const yy = y + 62 + Math.pow((k + pp) / 12, 2) * 130;
    ctx.beginPath(); ctx.moveTo(x0 + 20, yy); ctx.lineTo(x1 - 20, yy); ctx.stroke();
  }
}

// 卷轴世界的矢量基准线：铺满整块世界面板；刻度/编号随版块向左滚动，坐标节点跟随主体当前位姿
function drawRoadScroll(ctx, t, pose) {
  const x0 = VX, x1 = 1389, y = 842;
  // 基线下冷光
  const gl = ctx.createLinearGradient(0, y - 26, 0, y + 96);
  gl.addColorStop(0, 'rgba(60,220,255,0)'); gl.addColorStop(0.28, 'rgba(60,220,255,0.13)'); gl.addColorStop(1, 'rgba(60,220,255,0)');
  ctx.fillStyle = gl; ctx.fillRect(x0, y - 26, x1 - x0, 122);
  // 主基准线（发光）
  ctx.save();
  ctx.shadowColor = '#40e7ff'; ctx.shadowBlur = 18;
  const lg = ctx.createLinearGradient(x0, 0, x1, 0);
  lg.addColorStop(0, 'rgba(90,230,255,0)'); lg.addColorStop(0.05, 'rgba(110,236,255,0.72)');
  lg.addColorStop(0.5, '#c5f9ff'); lg.addColorStop(0.95, 'rgba(110,236,255,0.72)'); lg.addColorStop(1, 'rgba(90,230,255,0)');
  ctx.strokeStyle = lg; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(70,210,240,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0 + 30, y + 8); ctx.lineTo(x1 - 30, y + 8); ctx.stroke();
  ctx.strokeStyle = 'rgba(70,210,240,0.14)'; ctx.beginPath(); ctx.moveTo(x0 + 70, y + 14); ctx.lineTo(x1 - 70, y + 14); ctx.stroke();

  // 随版块滚动的刻度 + 世界坐标编号
  for (let x = Math.ceil(x0 / 25) * 25; x <= x1; x += 25) {
    const major = x % 100 === 0;
    ctx.strokeStyle = major ? 'rgba(120,232,250,0.6)' : 'rgba(100,210,235,0.25)';
    ctx.lineWidth = major ? 1.5 : 1;
    ctx.beginPath(); ctx.moveTo(x, y + 1); ctx.lineTo(x, y + (major ? 11 : 5)); ctx.stroke();
    if (x % 200 === 0) drawText(ctx, String(x), x, y + 29, { size: 11, weight: '500', family: 'mono', color: 'rgba(120,215,235,0.48)', align: 'center' });
  }
  // 世界刻度节点（固定在世界坐标，随版块左移）
  for (let nx = Math.ceil(x0 / 100) * 100; nx <= x1; nx += 100) {
    ctx.strokeStyle = 'rgba(110,225,245,0.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(nx - 4, y); ctx.lineTo(nx + 4, y); ctx.moveTo(nx, y - 4); ctx.lineTo(nx, y + 4); ctx.stroke();
  }
  // 跟随主体的坐标节点（后轮 / 锚点 / 前轮 / 喙尖）
  const nodes = [
    { x: pose.wheels.rear.hub.x, r: 5.2, core: 1.7 },
    { x: pose.anchor.x, r: 6.2, core: 2.2, anchor: true },
    { x: pose.wheels.front.hub.x, r: 5.2, core: 1.7 },
    { x: pose.head.billTip.x, r: 4.4, core: 1.5 },
  ];
  for (const n of nodes) {
    ctx.save(); ctx.shadowColor = '#4ce8ff'; ctx.shadowBlur = 10;
    ctx.fillStyle = '#071724'; ctx.beginPath(); ctx.arc(n.x, y, n.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#a9f5ff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(n.x, y, n.r, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#d8fcff'; ctx.beginPath(); ctx.arc(n.x, y, n.core, 0, TAU); ctx.fill();
    ctx.restore();
    if (n.anchor) {
      ctx.strokeStyle = 'rgba(100,230,250,0.35)'; ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(n.x, y + 6); ctx.lineTo(n.x, y + 34); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  drawText(ctx, 'anchor (' + Math.round(pose.anchor.x) + ', 842)', pose.anchor.x, y + 50, { size: 12.2, weight: '600', family: 'mono', color: 'rgba(150,238,252,0.85)', align: 'center', letterSpacing: 0.4 });
  // 道路透视小刻度（基准线之下的暗网格）
  ctx.strokeStyle = 'rgba(70,190,220,0.14)'; ctx.lineWidth = 1;
  const pp = (t * 0.25) % 1;
  for (let k = 0; k < 12; k++) {
    const yy = y + 62 + Math.pow((k + pp) / 12, 2) * 130;
    ctx.beginPath(); ctx.moveTo(x0 + 20, yy); ctx.lineTo(x1 - 20, yy); ctx.stroke();
  }
}

// ============================================================
// 最终成稿：极简矢量鹈鹕 + 自行车（共享 pose）
// ============================================================
function ribbonPoly(ctx, pts, widths) {
  const n = pts.length; if (n < 2) return;
  const Pn = pts.map(p => Array.isArray(p) ? { x: p[0], y: p[1] } : p);
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const p = Pn[i], a = Pn[Math.max(0, i - 1)], b = Pn[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dy = b.y - a.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const w = (Array.isArray(widths) ? widths[i] : widths) / 2;
    L.push([p.x - dy * w, p.y + dx * w]); R.push([p.x + dy * w, p.y - dx * w]);
  }
  ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(L[i][0], L[i][1]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
  ctx.closePath();
}

function outline21(ctx, path, dark = 3.4, lw = 1.35, line = 'rgba(112,236,255,0.85)', glow = 0.2) {
  if (glow > 0) { ctx.strokeStyle = 'rgba(70,220,255,' + glow + ')'; ctx.lineWidth = dark + 6.5; ctx.lineJoin = 'round'; ctx.stroke(path); }
  ctx.strokeStyle = P.ink; ctx.lineWidth = dark; ctx.lineJoin = 'round'; ctx.stroke(path);
  ctx.strokeStyle = line; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(path);
}

function tube21(ctx, a, b, w, thin = false) {
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(46,200,235,0.14)'; ctx.lineWidth = w + 8; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = P.ink; ctx.lineWidth = w + 4.6; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  if (thin) { g.addColorStop(0, '#75e4fa'); g.addColorStop(0.5, '#2c93b2'); g.addColorStop(1, '#165170'); }
  else { g.addColorStop(0, '#e0fbff'); g.addColorStop(0.28, '#68dff8'); g.addColorStop(0.66, '#2a95b6'); g.addColorStop(1, '#15536f'); }
  ctx.strokeStyle = g; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, off = -w * 0.26;
  ctx.strokeStyle = thin ? 'rgba(210,248,255,0.25)' : 'rgba(236,252,255,0.58)'; ctx.lineWidth = Math.max(1, w * 0.15);
  ctx.beginPath(); ctx.moveTo(a.x + nx * off + dx * 0.16, a.y + ny * off + dy * 0.16); ctx.lineTo(b.x + nx * off - dx * 0.16, b.y + ny * off - dy * 0.16); ctx.stroke();
  ctx.restore();
}

function wheel21(ctx, pose, which) {
  const wh = pose.wheels[which], hub = wh.hub, r = wh.r, rr = wh.rimR;
  ctx.save();
  // 外辉光
  ctx.strokeStyle = 'rgba(70,225,255,0.14)'; ctx.lineWidth = 22; ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 5, 0, TAU); ctx.stroke();
  // 轮胎
  ctx.strokeStyle = '#05121d'; ctx.lineWidth = 12.4; ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 6.2, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(150,235,255,0.14)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 9.8, 0, TAU); ctx.stroke();
  // 胎侧亮弧
  let g = ctx.createLinearGradient(hub.x - r, hub.y - r, hub.x + r, hub.y + r);
  g.addColorStop(0, '#e9fdff'); g.addColorStop(0.4, '#5bdcf6'); g.addColorStop(0.75, '#1c6f90'); g.addColorStop(1, 'rgba(18,75,102,0.4)');
  ctx.lineCap = 'round'; ctx.strokeStyle = g; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 0.8, -2.82, -0.35); ctx.stroke();
  ctx.strokeStyle = 'rgba(120,232,255,0.25)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 1.2, 0.35, 1.05); ctx.stroke();
  // 深框轮圈
  ctx.strokeStyle = '#03101a'; ctx.lineWidth = 6.2; ctx.beginPath(); ctx.arc(hub.x, hub.y, rr, 0, TAU); ctx.stroke();
  let rg = ctx.createLinearGradient(hub.x - rr, hub.y - rr, hub.x + rr, hub.y + rr);
  rg.addColorStop(0, '#f0fdff'); rg.addColorStop(0.32, '#7be7fc'); rg.addColorStop(0.68, '#2590b1'); rg.addColorStop(1, '#103f58');
  ctx.strokeStyle = rg; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.arc(hub.x, hub.y, rr, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(160,238,255,0.32)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(hub.x, hub.y, rr - 6.8, 0, TAU); ctx.stroke();
  // 刻度
  ctx.strokeStyle = 'rgba(190,245,255,0.42)'; ctx.lineWidth = 1;
  for (let i = 0; i < 20; i++) { const a = i * TAU / 20; ctx.beginPath(); ctx.moveTo(hub.x + Math.cos(a) * (rr - 6.4), hub.y + Math.sin(a) * (rr - 6.4)); ctx.lineTo(hub.x + Math.cos(a) * (rr - 2.8), hub.y + Math.sin(a) * (rr - 2.8)); ctx.stroke(); }
  // 辐条
  const segs = spokeSegments(pose, which, 20);
  ctx.strokeStyle = 'rgba(104,220,245,0.42)'; ctx.lineWidth = 0.9; ctx.beginPath();
  for (const s of segs) { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); } ctx.stroke();
  ctx.strokeStyle = 'rgba(220,250,255,0.6)'; ctx.lineWidth = 1.4; ctx.beginPath();
  for (let i = 0; i < segs.length; i += 4) { const s = segs[i]; ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); } ctx.stroke();
  ctx.fillStyle = 'rgba(190,246,255,0.7)';
  for (let i = 0; i < segs.length; i += 2) { ctx.beginPath(); ctx.arc(segs[i].x2, segs[i].y2, 1.2, 0, TAU); ctx.fill(); }
  // 碟刹盘
  ctx.save(); ctx.translate(hub.x, hub.y); ctx.rotate(wh.angle * 0.5);
  ctx.strokeStyle = 'rgba(150,235,255,0.38)'; ctx.lineWidth = 1.2; ctx.setLineDash([10, 6]);
  ctx.beginPath(); ctx.arc(0, 0, 28, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(150,235,255,0.34)';
  for (let i = 0; i < 5; i++) { const a = i * TAU / 5; ctx.beginPath(); ctx.ellipse(Math.cos(a) * 24, Math.sin(a) * 24, 3.4, 1.6, a, 0, TAU); ctx.fill(); }
  ctx.restore();
  // 花鼓
  ctx.fillStyle = '#06141f'; ctx.beginPath(); ctx.arc(hub.x, hub.y, 10.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(150,240,255,0.85)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(hub.x, hub.y, 10.5, 0, TAU); ctx.stroke();
  let hg = ctx.createRadialGradient(hub.x - 2.4, hub.y - 2.6, 0.5, hub.x, hub.y, 8);
  hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.45, '#6fe5fb'); hg.addColorStop(1, '#176082');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hub.x, hub.y, 6.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#031019'; ctx.beginPath(); ctx.arc(hub.x, hub.y, 2.2, 0, TAU); ctx.fill();
  // 反光片
  const ra = wh.angle + 0.55, rx = hub.x + Math.cos(ra) * (rr - 21), ry = hub.y + Math.sin(ra) * (rr - 21);
  ctx.save(); ctx.translate(rx, ry); ctx.rotate(ra);
  ctx.fillStyle = P.ink; ctx.beginPath(); roundRectPath(ctx, -10.4, -4.2, 20.8, 8.4, 3); ctx.fill();
  let fg = ctx.createLinearGradient(-8, 0, 8, 0); fg.addColorStop(0, '#9deeff'); fg.addColorStop(1, '#ffd98a');
  ctx.fillStyle = fg; ctx.beginPath(); roundRectPath(ctx, -8.6, -2.6, 17.2, 5.2, 2.2); ctx.fill();
  ctx.restore();
  // 气阀
  const va = wh.angle + 2.4;
  ctx.strokeStyle = 'rgba(160,240,255,0.7)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hub.x + Math.cos(va) * (rr - 7), hub.y + Math.sin(va) * (rr - 7)); ctx.lineTo(hub.x + Math.cos(va) * (rr - 17), hub.y + Math.sin(va) * (rr - 17)); ctx.stroke();
  ctx.restore();
}

function drawLeg21(ctx, pose, side) {
  const leg = pose.legs[side], near = side === 'near';
  ctx.save();
  const lg = ctx.createLinearGradient(leg.hip.x, leg.hip.y, leg.foot.x, leg.foot.y);
  if (near) { lg.addColorStop(0, '#ffe3a6'); lg.addColorStop(0.45, '#ffbe72'); lg.addColorStop(1, '#e89052'); }
  else { lg.addColorStop(0, '#b58c68'); lg.addColorStop(0.55, '#9f765b'); lg.addColorStop(1, '#805b46'); }
  ribbonPoly(ctx, [leg.hip, leg.knee, leg.foot], [23, 18, 12.5]);
  ctx.fillStyle = lg; ctx.fill(); ctx.strokeStyle = P.ink; ctx.lineWidth = near ? 2.9 : 2.2; ctx.lineJoin = 'round'; ctx.stroke();
  if (near) { ctx.strokeStyle = 'rgba(120,238,255,0.4)'; ctx.lineWidth = 1.1; ctx.stroke(); }
  // 腿高光
  ctx.strokeStyle = near ? 'rgba(255,250,232,0.6)' : 'rgba(255,240,220,0.22)'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(leg.hip.x - 5, leg.hip.y - 4); ctx.lineTo(leg.knee.x - 4, leg.knee.y - 5); ctx.lineTo(leg.foot.x - 3, leg.foot.y - 5); ctx.stroke();
  // 膝
  const kg = ctx.createRadialGradient(leg.knee.x - 3.2, leg.knee.y - 3.4, 1, leg.knee.x, leg.knee.y, 10);
  if (near) { kg.addColorStop(0, '#fff7dd'); kg.addColorStop(0.45, '#ffc580'); kg.addColorStop(1, '#d88b52'); }
  else { kg.addColorStop(0, '#d9b18c'); kg.addColorStop(1, '#966f55'); }
  ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 8.8, 0, TAU); ctx.fill();
  ctx.strokeStyle = P.ink; ctx.lineWidth = 2.3; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(leg.knee.x - 2.6, leg.knee.y - 2.6, 2, 0, TAU); ctx.fill();
  // 蹼足
  const wp = new Path2D(); wp.moveTo(leg.web[0][0], leg.web[0][1]); traceSmooth(wp, leg.web.slice(1), true, 0.25);
  const fg = ctx.createLinearGradient(leg.foot.x, leg.foot.y, leg.toe.x, leg.toe.y);
  if (near) { fg.addColorStop(0, '#fff0c0'); fg.addColorStop(0.5, '#ffd08a'); fg.addColorStop(1, '#e69a5f'); }
  else { fg.addColorStop(0, '#b99174'); fg.addColorStop(1, '#8d6952'); }
  ctx.fillStyle = fg; ctx.fill(wp); ctx.strokeStyle = P.ink; ctx.lineWidth = near ? 2.4 : 1.9; ctx.lineJoin = 'round'; ctx.stroke(wp);
  ctx.strokeStyle = 'rgba(62,38,26,0.4)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(leg.foot.x + 2, leg.foot.y - 3); ctx.lineTo(leg.foot.x + 26, leg.foot.y + 0.5); ctx.moveTo(leg.foot.x + 1, leg.foot.y); ctx.lineTo(leg.foot.x + 30, leg.foot.y + 3); ctx.stroke();
  // 脚环
  const ax = lerp(leg.knee.x, leg.foot.x, 0.84), ay = lerp(leg.knee.y, leg.foot.y, 0.84);
  const dx = leg.foot.x - leg.knee.x, dy = leg.foot.y - leg.knee.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  if (near) {
    ctx.strokeStyle = 'rgba(90,235,255,0.85)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax - nx * 8, ay - ny * 8); ctx.lineTo(ax + nx * 8, ay + ny * 8); ctx.stroke();
    ctx.strokeStyle = 'rgba(235,252,255,0.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ax - nx * 7, ay - ny * 7 - 2); ctx.lineTo(ax + nx * 7, ay + ny * 7 - 2); ctx.stroke();
  }
  // 大腿羽毛
  const mx = lerp(leg.hip.x, leg.knee.x, 0.13), my = lerp(leg.hip.y, leg.knee.y, 0.13);
  ctx.beginPath(); ctx.ellipse(mx, my, 29, 23, Math.atan2(leg.knee.y - leg.hip.y, leg.knee.x - leg.hip.x), 0, TAU);
  const tg = ctx.createLinearGradient(mx - 26, my - 22, mx + 26, my + 24);
  if (near) { tg.addColorStop(0, '#f7feff'); tg.addColorStop(0.45, '#b4e7f8'); tg.addColorStop(1, '#4a9bb9'); }
  else { tg.addColorStop(0, '#6f9fb7'); tg.addColorStop(1, '#2c5d76'); }
  ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = P.ink; ctx.lineWidth = near ? 2.6 : 2; ctx.stroke();
  if (near) { ctx.strokeStyle = 'rgba(120,235,255,0.4)'; ctx.lineWidth = 1; ctx.stroke(); }
  ctx.strokeStyle = near ? 'rgba(12,52,74,0.42)' : 'rgba(8,30,44,0.35)'; ctx.lineWidth = 1.7;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(mx - 5 + i * 8, my + 2 + i * 3, 11, 0.2, 1.4); ctx.stroke(); }
  ctx.restore();
}

function spark21(ctx, x, y, r, alpha) {
  if (r <= 0.3 || alpha <= 0.01) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = '#eafdff';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rad = i % 2 ? r * 0.2 : r; const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

function drawFinalArt(ctx, pose, t) {
  const b = pose.bike, h = pose.head, w = pose.wings.near, wf = pose.wings.far;
  // 卷轴舞台把 pose 整体平移到屏幕中心；成稿里少量写死在本地坐标的裁切内阴影/纹路
  // 用同一位移 ox 跟随主体（预览时 ox≈0），保证滚动到任意位置时细节都贴着鸟身。
  const ox = pose.anchor.x - 500;

  // ---- 地面光池与落影 ----
  ctx.save();
  ctx.translate(pose.anchor.x, 850); ctx.scale(1, 0.085);
  let gg = ctx.createRadialGradient(0, 0, 16, 0, 0, 320);
  gg.addColorStop(0, 'rgba(70,220,255,0.26)'); gg.addColorStop(0.5, 'rgba(50,160,230,0.11)'); gg.addColorStop(1, 'rgba(50,160,230,0)');
  ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 0, 320, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.save(); ctx.fillStyle = 'rgba(1,7,14,0.68)'; ctx.beginPath(); ctx.ellipse(pose.anchor.x, 848, 234, 10, 0, 0, TAU); ctx.fill(); ctx.restore();

  // ---- 远侧翼 ----
  {
    const p = wingPath(pose, 'far');
    const g = ctx.createLinearGradient(wf.shoulder.x - 30, wf.shoulder.y - 10, wf.grip.x, wf.grip.y + 26);
    g.addColorStop(0, '#5b97b2'); g.addColorStop(0.55, '#397891'); g.addColorStop(1, '#1d4c63');
    ctx.fillStyle = g; ctx.fill(p);
    ctx.strokeStyle = P.ink; ctx.lineWidth = 2.2; ctx.stroke(p);
    ctx.strokeStyle = 'rgba(125,230,255,0.3)'; ctx.lineWidth = 1; ctx.stroke(p);
  }
  // ---- 远侧腿 ----
  drawLeg21(ctx, pose, 'far');
  // ---- 远侧曲柄 + 踏板 ----
  tube21(ctx, b.bb, b.crankFar, 5.4, true);
  {
    ctx.save(); ctx.translate(b.pedalFar.x, b.pedalFar.y);
    ctx.fillStyle = P.ink; ctx.beginPath(); roundRectPath(ctx, -17, -5.6, 34, 11.2, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(110,210,235,0.55)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = 'rgba(120,220,245,0.35)'; for (let x = -9; x <= 9; x += 6) ctx.fillRect(x, -3, 1.6, 6);
    ctx.restore();
  }

  // ---- 车轮 ----
  wheel21(ctx, pose, 'rear'); wheel21(ctx, pose, 'front');

  // ---- 车架 ----
  for (const tube of b.tubes) {
    if (tube.kind === 'crankNear' || tube.kind === 'crankFar') continue;
    const thin = tube.kind === 'chainstay' || tube.kind === 'seatstay' || tube.kind === 'seatpost' || tube.kind === 'stem';
    tube21(ctx, tube.a, tube.b, tube.w, thin);
  }
  // 前叉
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(46,200,235,0.16)'; ctx.lineWidth = 14; ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.stroke();
  ctx.strokeStyle = P.ink; ctx.lineWidth = 11.4; ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.stroke();
  const fg = ctx.createLinearGradient(b.forkPts[0][0], b.forkPts[0][1], b.forkPts[b.forkPts.length - 1][0], b.forkPts[b.forkPts.length - 1][1]);
  fg.addColorStop(0, '#bff7ff'); fg.addColorStop(0.5, '#49c9e5'); fg.addColorStop(1, '#1a6685');
  ctx.strokeStyle = fg; ctx.lineWidth = 7.2; ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.stroke();
  ctx.strokeStyle = 'rgba(236,252,255,0.55)'; ctx.lineWidth = 1.4; ctx.beginPath(); traceSmooth(ctx, b.forkPts.map(([x, y]) => [x - 1.8, y]), false, 0.45); ctx.stroke();
  // 叉肩小圆
  ctx.fillStyle = P.ink; ctx.beginPath(); ctx.arc(b.forkPts[0][0], b.forkPts[0][1], 6.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#c6f8ff'; ctx.beginPath(); ctx.arc(b.forkPts[0][0], b.forkPts[0][1], 2.2, 0, TAU); ctx.fill();
  ctx.restore();

  // ---- 链条 ----
  ctx.save(); ctx.lineCap = 'round';
  for (const [a, c] of [[b.chain.topA, b.chain.topB], [b.chain.bottomA, b.chain.bottomB]]) {
    ctx.strokeStyle = 'rgba(90,225,250,0.2)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(150,240,255,0.8)'; ctx.lineWidth = 2.2; ctx.setLineDash([5.5, 4.2]); ctx.lineDashOffset = -b.chain.phase;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
  }
  ctx.restore();
  // 牙盘
  ctx.save(); ctx.translate(b.bb.x, b.bb.y);
  let cg = ctx.createLinearGradient(-27, -27, 27, 27); cg.addColorStop(0, '#e9fcff'); cg.addColorStop(0.5, '#4bc8e6'); cg.addColorStop(1, '#175a79');
  ctx.strokeStyle = P.ink; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.stroke();
  ctx.strokeStyle = cg; ctx.lineWidth = 4.4; ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(190,246,255,0.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, b.chainringR - 6.5, 0, TAU); ctx.stroke();
  ctx.save(); ctx.rotate(pose.crankAngle);
  ctx.strokeStyle = 'rgba(190,246,255,0.8)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) { ctx.rotate(TAU / 5); ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(b.chainringR - 8, 0); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = '#06141f'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(150,240,255,0.85)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = '#c6f8ff'; ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, TAU); ctx.fill();
  ctx.restore();
  // 飞轮
  ctx.save(); ctx.translate(b.rearHub.x, b.rearHub.y); ctx.rotate(pose.wheelAngle);
  ctx.strokeStyle = '#39b4d3'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.arc(0, 0, b.cogR, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#bdf7ff'; ctx.beginPath(); ctx.arc(0, 0, 2.8, 0, TAU); ctx.fill();
  ctx.restore();
  // 车座
  ctx.save();
  ctx.beginPath(); traceSmooth(ctx, b.saddlePath, true, 0.5);
  const sg = ctx.createLinearGradient(b.saddlePath[0][0], b.saddlePath[0][1], b.saddlePath[5][0], b.saddlePath[5][1]);
  sg.addColorStop(0, '#1d5a78'); sg.addColorStop(0.5, '#0f3950'); sg.addColorStop(1, '#082334');
  ctx.fillStyle = sg; ctx.fill();
  ctx.strokeStyle = P.ink; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(135,236,255,0.8)'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.strokeStyle = 'rgba(230,252,255,0.55)'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(b.saddlePath[1][0] + 5, b.saddlePath[1][1] + 2); ctx.quadraticCurveTo(b.saddlePath[3][0], b.saddlePath[3][1] + 1, b.saddlePath[4][0] - 2, b.saddlePath[4][1] - 1); ctx.stroke();
  ctx.restore();
  // 车把
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = P.ink; ctx.lineWidth = 10.4; ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.stroke();
  const hbg = ctx.createLinearGradient(b.handlebarPts[0][0], 0, b.handlebarPts[4][0], 0);
  hbg.addColorStop(0, '#e9fcff'); hbg.addColorStop(0.5, '#55d4ee'); hbg.addColorStop(1, '#1b6c8c');
  ctx.strokeStyle = hbg; ctx.lineWidth = 5.8; ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.stroke();
  ctx.strokeStyle = 'rgba(236,252,255,0.6)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(b.handlebarPts[1][0], b.handlebarPts[1][1] - 2); ctx.quadraticCurveTo(b.handlebarPts[2][0], b.handlebarPts[2][1] - 2.2, b.handlebarPts[3][0], b.handlebarPts[3][1] - 2.2); ctx.stroke();
  ctx.fillStyle = P.ink; ctx.beginPath(); ctx.arc(b.gripNear.x, b.gripNear.y, 8.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(150,240,255,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.beginPath(); ctx.arc(b.gripFar.x, b.gripFar.y, 8, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.restore();
  // 车铃（一点暖金）
  ctx.save();
  let bg = ctx.createRadialGradient(b.bell.x - 2, b.bell.y - 2.2, 0.5, b.bell.x, b.bell.y, 6.6);
  bg.addColorStop(0, '#fffbe6'); bg.addColorStop(0.5, '#ffd98a'); bg.addColorStop(1, '#d9984f');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 6.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = P.ink; ctx.lineWidth = 1.7; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(b.bell.x - 1.8, b.bell.y - 2, 1.8, 0, TAU); ctx.fill();
  ctx.restore();
  // 近侧曲柄 + 踏板
  tube21(ctx, b.bb, b.pedalNear, 6.2, false);
  {
    ctx.save(); ctx.translate(b.pedalNear.x, b.pedalNear.y);
    ctx.fillStyle = P.ink; ctx.beginPath(); roundRectPath(ctx, -18, -6, 36, 12, 4.4); ctx.fill();
    const pg = ctx.createLinearGradient(-16, 0, 16, 0); pg.addColorStop(0, '#a9f3ff'); pg.addColorStop(0.5, '#2da6c8'); pg.addColorStop(1, '#ffd98a');
    ctx.fillStyle = pg; ctx.beginPath(); roundRectPath(ctx, -16, -3.8, 32, 7.6, 3); ctx.fill();
    ctx.fillStyle = 'rgba(4,20,30,0.55)'; for (let x = -10; x <= 10; x += 5) ctx.fillRect(x, -2.6, 1.6, 5.2);
    ctx.restore();
  }

  // ---- 尾羽 ----
  {
    const tp = tailPath(pose);
    const tg = ctx.createLinearGradient(pose.tail.base.x + 20, pose.tail.base.y - 30, 270 + ox, 462);
    tg.addColorStop(0, '#0c324a'); tg.addColorStop(0.45, '#247d9e'); tg.addColorStop(1, '#bdf3ff');
    ctx.fillStyle = tg; ctx.fill(tp);
    ctx.save(); ctx.clip(tp);
    ctx.strokeStyle = 'rgba(4,22,36,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(350 + ox - i * 6, 414 + i * 9); ctx.lineTo(280 + ox - i * 2, 406 + i * 15); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(225,250,255,0.42)'; ctx.lineWidth = 1.3;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(342 + ox - i * 7, 416 + i * 10); ctx.lineTo(286 + ox - i * 2, 410 + i * 14); ctx.stroke(); }
    ctx.restore();
    outline21(ctx, tp, 3.2, 1.3);
  }
  // ---- 躯干 ----
  {
    const bp = bodyPath(pose);
    const bg = ctx.createLinearGradient(pose.body.center.x - 120, pose.body.center.y - 96, pose.body.center.x + 104, pose.body.center.y + 108);
    bg.addColorStop(0, '#f4fdff'); bg.addColorStop(0.22, '#d2f3ff'); bg.addColorStop(0.46, '#83d6ee'); bg.addColorStop(0.72, '#327f9e'); bg.addColorStop(0.9, '#16506b'); bg.addColorStop(1, '#0c3248');
    ctx.fillStyle = bg; ctx.fill(bp);
    ctx.save(); ctx.clip(bp);
    // 腹部冷影
    const belly = ctx.createLinearGradient(0, pose.body.center.y - 10, 0, pose.body.center.y + 106);
    belly.addColorStop(0, 'rgba(8,45,66,0)'); belly.addColorStop(0.55, 'rgba(8,45,66,0.22)'); belly.addColorStop(1, 'rgba(4,25,40,0.62)');
    ctx.fillStyle = belly; ctx.fillRect(300 + ox, pose.body.center.y - 20, 340, 160);
    // 大块反光（左上）
    let hl = ctx.createRadialGradient(pose.body.center.x - 68, pose.body.center.y - 58, 2, pose.body.center.x - 56, pose.body.center.y - 50, 96);
    hl.addColorStop(0, 'rgba(255,255,255,0.8)'); hl.addColorStop(0.45, 'rgba(255,255,255,0.28)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl; ctx.beginPath(); ctx.ellipse(pose.body.center.x - 56, pose.body.center.y - 52, 86, 44, -0.4, 0, TAU); ctx.fill();
    // 羽弧：明暗两组
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const cx = pose.body.center.x + 24 - i * 5, cy = pose.body.center.y + 92 - i * 17, rr = 35 - i * 2.6;
      ctx.strokeStyle = 'rgba(5,32,50,0.45)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0.14, 1.48); ctx.stroke();
      ctx.strokeStyle = 'rgba(228,251,255,0.36)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(cx - 1.4, cy - 2, rr - 3.4, 0.26, 1.32); ctx.stroke();
    }
    // 细羽纹
    ctx.strokeStyle = 'rgba(225,250,255,0.22)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(pose.body.center.x - 76 + i * 20, pose.body.center.y + 18 + i * 7);
      ctx.quadraticCurveTo(pose.body.center.x - 36 + i * 20, pose.body.center.y + 42 + i * 4, pose.body.center.x + 4 + i * 18, pose.body.center.y + 38 + i * 8); ctx.stroke();
    }
    ctx.restore();
    outline21(ctx, bp, 3.6, 1.4);
  }
  // ---- 颈 ----
  {
    const npts = pose.neck.points;
    const ng = ctx.createLinearGradient(npts[0].x, npts[0].y, npts[npts.length - 1].x, npts[npts.length - 1].y);
    ng.addColorStop(0, '#1b6585'); ng.addColorStop(0.28, '#4db5d2'); ng.addColorStop(0.6, '#c9f2ff'); ng.addColorStop(0.86, '#f0fdff'); ng.addColorStop(1, '#d8f6ff');
    ribbonPoly(ctx, npts, npts.map(p => p.w * 1.9));
    ctx.fillStyle = ng; ctx.fill();
    ctx.strokeStyle = P.ink; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = 'rgba(125,235,255,0.55)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(240,253,255,0.55)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(npts[1].x - npts[1].w * 0.44, npts[1].y); ctx.quadraticCurveTo(npts[3].x - npts[3].w * 0.5, npts[3].y - 2, npts[5].x - npts[5].w * 0.4, npts[5].y - 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(8,45,66,0.32)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(npts[2].x + 8, npts[2].y + 3); ctx.quadraticCurveTo(npts[3].x + 10, npts[3].y + 1, npts[4].x + 8, npts[4].y + 3); ctx.stroke();
  }
  // ---- 头 ----
  {
    // 冠羽（背后先画）
    for (let j = 2; j >= 0; j--) {
      const bx = h.crown.x + 2 + j * 2.4, by = h.crown.y + 2 + j * 1.4;
      ctx.strokeStyle = j === 0 ? 'rgba(225,250,255,0.92)' : (j === 1 ? 'rgba(120,236,255,0.78)' : 'rgba(70,190,225,0.62)');
      ctx.lineWidth = 3.6 - j * 0.7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx - 20 - j * 5, by - 26 - j * 2, bx - 48 - j * 7, by - 15 + j * 8 + Math.sin(pose.th * 2 + j) * 2.4); ctx.stroke();
    }
    const hp = headPath(pose);
    const hg = ctx.createLinearGradient(h.center.x - 76, h.center.y - 48, h.center.x + 64, h.center.y + 96);
    hg.addColorStop(0, '#f8feff'); hg.addColorStop(0.28, '#e3f9ff'); hg.addColorStop(0.58, '#9bdef2'); hg.addColorStop(0.82, '#3e92b1'); hg.addColorStop(1, '#1a5875');
    ctx.fillStyle = hg; ctx.fill(hp);
    ctx.save(); ctx.clip(hp);
    const hsh = ctx.createLinearGradient(h.center.x - 30, h.center.y - 20, h.center.x + 56, h.center.y + 92);
    hsh.addColorStop(0, 'rgba(6,35,52,0)'); hsh.addColorStop(1, 'rgba(6,35,52,0.45)');
    ctx.fillStyle = hsh; ctx.fillRect(520 + ox, 225, 340, 190);
    let hh = ctx.createRadialGradient(h.center.x - 28, h.center.y - 24, 2, h.center.x - 22, h.center.y - 18, 44);
    hh.addColorStop(0, 'rgba(255,255,255,0.55)'); hh.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hh; ctx.beginPath(); ctx.ellipse(h.center.x - 22, h.center.y - 16, 36, 24, -0.3, 0, TAU); ctx.fill();
    ctx.restore();
    outline21(ctx, hp, 3.4, 1.35);

    // 喉囊
    const pp = pouchPath(pose);
    const pg = ctx.createLinearGradient(h.center.x + 16, h.center.y + 8, h.center.x + 136, h.center.y + 106);
    pg.addColorStop(0, '#fff3cd'); pg.addColorStop(0.34, '#ffdd9b'); pg.addColorStop(0.68, '#f2b06a'); pg.addColorStop(1, '#cc8349');
    ctx.fillStyle = pg; ctx.fill(pp);
    ctx.save(); ctx.clip(pp);
    const psh = ctx.createLinearGradient(0, h.center.y + 14, 0, h.center.y + 106);
    psh.addColorStop(0, 'rgba(255,255,255,0.36)'); psh.addColorStop(0.5, 'rgba(255,255,255,0)'); psh.addColorStop(1, 'rgba(95,45,25,0.34)');
    ctx.fillStyle = psh; ctx.fillRect(630 + ox, 290, 270, 110);
    ctx.strokeStyle = 'rgba(120,68,32,0.34)'; ctx.lineWidth = 1.7;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(680 + ox + i * 15, 316 + i * 5); ctx.quadraticCurveTo(694 + ox + i * 15, 348 + i * 3, 728 + ox + i * 16, 362 + i * 2); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(116,230,255,0.5)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(700 + ox, 362); ctx.quadraticCurveTo(780 + ox, 376, 838 + ox, 340); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(724 + ox, 328, 36, 7.5, 0.35, 0, TAU); ctx.fill();
    ctx.restore();
    outline21(ctx, pp, 3.1, 1.25);

    // 下喙
    const lb = lowerBillPath(pose);
    const lbg = ctx.createLinearGradient(h.billBase.x, h.billBase.y, h.billTip.x, h.billTip.y);
    lbg.addColorStop(0, '#ffd28a'); lbg.addColorStop(0.6, '#e8a45e'); lbg.addColorStop(1, '#b9713f');
    ctx.fillStyle = lbg; ctx.fill(lb); ctx.strokeStyle = P.ink; ctx.lineWidth = 2.3; ctx.lineJoin = 'round'; ctx.stroke(lb);
    // 上喙
    const ub = upperBillPath(pose);
    const ubg = ctx.createLinearGradient(h.billBase.x, h.billBase.y - 20, h.billTip.x, h.billTip.y);
    ubg.addColorStop(0, '#fff7d8'); ubg.addColorStop(0.32, '#ffdf9c'); ubg.addColorStop(0.68, '#f4b56c'); ubg.addColorStop(1, '#d68b4f');
    ctx.fillStyle = ubg; ctx.fill(ub);
    ctx.save(); ctx.clip(ub);
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.moveTo(660 + ox, 271); ctx.quadraticCurveTo(744 + ox, 279, 846 + ox, 314); ctx.lineTo(842 + ox, 320); ctx.quadraticCurveTo(744 + ox, 288, 660 + ox, 280); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(110,60,30,0.3)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(662 + ox, 281); ctx.quadraticCurveTo(744 + ox, 298, 840 + ox, 329); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = P.ink; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke(ub);
    ctx.strokeStyle = 'rgba(255,255,255,0.62)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(h.billBase.x + 6, h.billBase.y - 13); ctx.quadraticCurveTo(h.billBase.x + 92, h.billBase.y - 5, h.billTip.x - 16, h.billTip.y - 12); ctx.stroke();
    ctx.fillStyle = 'rgba(66,36,22,0.55)'; ctx.beginPath(); ctx.ellipse(h.billBase.x + 28, h.billBase.y - 10, 5.4, 1.9, 0.22, 0, TAU); ctx.fill();

    // 眼（冰蓝虹膜 + 金色内核，一点留白高光）
    ctx.save();
    const eg = ctx.createRadialGradient(h.eye.x, h.eye.y, 1, h.eye.x, h.eye.y, 20);
    eg.addColorStop(0, 'rgba(170,246,255,0.55)'); eg.addColorStop(0.5, 'rgba(90,220,250,0.16)'); eg.addColorStop(1, 'rgba(90,220,250,0)');
    ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, 20, 0, TAU); ctx.fill();
    ctx.fillStyle = '#04121c'; ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, h.eyeR + 3.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f3fdff'; ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, h.eyeR + 1.6, 0, TAU); ctx.fill();
    const ig = ctx.createRadialGradient(h.eye.x - 1.4, h.eye.y - 1.6, 0.4, h.eye.x, h.eye.y, h.eyeR);
    ig.addColorStop(0, '#fff5cd'); ig.addColorStop(0.38, '#ffd98a'); ig.addColorStop(0.72, '#4dc8e6'); ig.addColorStop(1, '#0e5d7e');
    ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, h.eyeR, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(4,22,34,0.85)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = '#04121c'; ctx.beginPath(); ctx.arc(h.eye.x + 1.2, h.eye.y + 0.3, h.pupilR, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(h.eye.x - 1, h.eye.y - 1.5, 1.4, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(4,18,28,0.9)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(h.eye.x - 9.5, h.eye.y - 3.2); ctx.quadraticCurveTo(h.eye.x, h.eye.y - 10, h.eye.x + 10, h.eye.y - 5.6); ctx.stroke();
    ctx.restore();
  }
  // ---- 近侧腿 ----
  drawLeg21(ctx, pose, 'near');

  // ---- 近侧翼 + 飞羽 ----
  {
    for (const f of w.feathers) {
      const fp = featherPath(f);
      const fg2 = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]);
      fg2.addColorStop(0, '#f2fdff'); fg2.addColorStop(0.38, '#b6e9fa'); fg2.addColorStop(0.72, '#4fb2d2'); fg2.addColorStop(1, '#1c6686');
      ctx.fillStyle = fg2; ctx.fill(fp);
      ctx.strokeStyle = P.ink; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke(fp);
      ctx.strokeStyle = 'rgba(130,238,255,0.55)'; ctx.lineWidth = 1; ctx.stroke(fp);
      ctx.save(); ctx.clip(fp);
      const sh = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]);
      sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.62, 'rgba(255,255,255,0.24)'); sh.addColorStop(1, 'rgba(6,45,66,0.42)');
      ctx.fillStyle = sh; ctx.fill(fp);
      ctx.strokeStyle = 'rgba(240,253,255,0.65)'; ctx.lineWidth = 1.45;
      ctx.beginPath(); ctx.moveTo(f.root[0], f.root[1]); ctx.quadraticCurveTo(f.ctrlTop[0], f.ctrlTop[1], f.tip[0], f.tip[1]); ctx.stroke();
      ctx.restore();
    }
    const wp = wingPath(pose, 'near');
    const wg = ctx.createLinearGradient(w.shoulder.x + 20, w.shoulder.y - 22, w.grip.x + 10, w.grip.y + 36);
    wg.addColorStop(0, '#f6feff'); wg.addColorStop(0.3, '#c6f1ff'); wg.addColorStop(0.62, '#69c5e3'); wg.addColorStop(0.86, '#2b86a6'); wg.addColorStop(1, '#17526e');
    ctx.fillStyle = wg; ctx.fill(wp);
    ctx.save(); ctx.clip(wp);
    ctx.strokeStyle = 'rgba(5,35,52,0.42)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(w.elbow.x + 2 + i * 8, w.elbow.y + 10 + i * 6, 16, 0.2, 1.35); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(236,252,255,0.55)'; ctx.lineWidth = 1.7;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(w.shoulder.x + 4 + i * 9, w.shoulder.y - 6 + i * 6); ctx.quadraticCurveTo(w.elbow.x + 10 + i * 6, w.elbow.y - 14 + i * 4, w.wrist.x + 2, w.wrist.y - 30 + i * 6); ctx.stroke(); }
    let whl = ctx.createRadialGradient(w.shoulder.x + 20, w.shoulder.y - 12, 2, w.shoulder.x + 26, w.shoulder.y - 6, 42);
    whl.addColorStop(0, 'rgba(255,255,255,0.62)'); whl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = whl; ctx.beginPath(); ctx.ellipse(w.shoulder.x + 26, w.shoulder.y - 6, 44, 22, 0.5, 0, TAU); ctx.fill();
    // 两条极细装饰线
    ctx.strokeStyle = 'rgba(235,252,255,0.3)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(w.shoulder.x + 24, w.shoulder.y + 8); ctx.quadraticCurveTo(w.elbow.x + 22, w.elbow.y + 2, w.wrist.x - 10, w.wrist.y - 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w.shoulder.x + 20, w.shoulder.y + 16); ctx.quadraticCurveTo(w.elbow.x + 20, w.elbow.y + 10, w.wrist.x - 12, w.wrist.y - 2); ctx.stroke();
    ctx.restore();
    outline21(ctx, wp, 3.3, 1.35);
    // 握手（小巧冰蓝手套）
    ctx.fillStyle = P.ink; ctx.beginPath(); ctx.arc(w.grip.x + 1, w.grip.y + 3, 10.4, 0, TAU); ctx.fill();
    let gg2 = ctx.createRadialGradient(w.grip.x - 2, w.grip.y, 0.5, w.grip.x + 1, w.grip.y + 3, 8.2);
    gg2.addColorStop(0, '#f5feff'); gg2.addColorStop(0.5, '#76dff6'); gg2.addColorStop(1, '#1a6a8c');
    ctx.fillStyle = gg2; ctx.beginPath(); ctx.arc(w.grip.x + 1, w.grip.y + 3, 8, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(w.grip.x - 1.4, w.grip.y + 0.4, 2, 0, TAU); ctx.fill();
  }
  // ---- 星芒 ----
  const sps = [
    [pose.body.center.x - 66, pose.body.center.y - 60, 12, '#eafdff', 0.4],
    [pose.wheels.front.hub.x - 44, pose.wheels.front.hub.y - 60, 8, '#dffbff', 1.8],
    [h.billTip.x - 36, h.billTip.y - 34, 7, '#fff1c8', 2.9],
    [pose.wheels.rear.hub.x + 32, pose.wheels.rear.hub.y - 62, 6.5, '#c6f8ff', 4.1],
  ];
  for (const [x, y, r, col, ph] of sps) {
    const a = 0.4 + 0.55 * Math.sin(t * 2.8 + ph);
    spark21(ctx, x, y, r * (0.72 + 0.34 * a), 0.32 + 0.5 * Math.max(0, a));
  }
}

// ============================================================
// 贝塞尔线框 + 锚点 + 切线手柄（呈现"被现场写出来"的过程）
// ============================================================
function drawWireframe(ctx, pose, t, alpha) {
  const b = pose.bike, h = pose.head, w = pose.wings.near;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  // 车轮线框
  for (const which of ['rear', 'front']) {
    const wh = pose.wheels[which], hub = wh.hub;
    ctx.strokeStyle = 'rgba(78,228,255,0.85)'; ctx.lineWidth = 1.25;
    ctx.beginPath(); ctx.arc(hub.x, hub.y, wh.r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(78,228,255,0.5)'; ctx.beginPath(); ctx.arc(hub.x, hub.y, wh.rimR, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(78,228,255,0.38)'; ctx.lineWidth = 0.85;
    const segs = spokeSegments(pose, which, 12); ctx.beginPath();
    for (const s of segs) { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); } ctx.stroke();
    ctx.strokeStyle = 'rgba(160,246,255,0.85)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(hub.x - 12, hub.y); ctx.lineTo(hub.x + 12, hub.y); ctx.moveTo(hub.x, hub.y - 12); ctx.lineTo(hub.x, hub.y + 12); ctx.stroke();
  }
  // 车架线框
  ctx.strokeStyle = 'rgba(95,232,255,0.78)'; ctx.lineWidth = 1.35;
  ctx.beginPath();
  for (const tube of b.tubes) { if (tube.kind === 'crankNear' || tube.kind === 'crankFar') continue; ctx.moveTo(tube.a.x, tube.a.y); ctx.lineTo(tube.b.x, tube.b.y); }
  for (let i = 0; i < b.forkPts.length - 1; i++) { ctx.moveTo(b.forkPts[i][0], b.forkPts[i][1]); ctx.lineTo(b.forkPts[i + 1][0], b.forkPts[i + 1][1]); }
  for (let i = 0; i < b.handlebarPts.length - 1; i++) { ctx.moveTo(b.handlebarPts[i][0], b.handlebarPts[i][1]); ctx.lineTo(b.handlebarPts[i + 1][0], b.handlebarPts[i + 1][1]); }
  ctx.stroke();
  // 链条与牙盘
  ctx.strokeStyle = 'rgba(95,232,255,0.45)'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y);
  ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(95,232,255,0.72)'; ctx.beginPath(); ctx.arc(b.bb.x, b.bb.y, b.chainringR, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(95,232,255,0.6)'; ctx.beginPath(); ctx.arc(b.bb.x, b.bb.y, b.cogR, 0, TAU); ctx.stroke();
  // 车座轮廓
  ctx.strokeStyle = 'rgba(95,232,255,0.72)'; ctx.lineWidth = 1.15; ctx.beginPath(); traceSmooth(ctx, b.saddlePath, true, 0.5); ctx.stroke();

  // 鸟体轮廓（Path2D）
  ctx.strokeStyle = 'rgba(126,240,255,0.8)'; ctx.lineWidth = 1.3;
  ctx.stroke(bodyPath(pose)); ctx.stroke(headPath(pose)); ctx.stroke(tailPath(pose)); ctx.stroke(wingPath(pose, 'near'));
  ctx.strokeStyle = 'rgba(126,240,255,0.45)'; ctx.lineWidth = 1.05; ctx.stroke(wingPath(pose, 'far'));
  ctx.strokeStyle = 'rgba(126,240,255,0.6)'; ctx.stroke(pouchPath(pose)); ctx.stroke(upperBillPath(pose));
  for (const f of w.feathers) ctx.stroke(featherPath(f));
  // 双腿
  ctx.strokeStyle = 'rgba(126,240,255,0.7)'; ctx.lineWidth = 1.25;
  for (const side of ['near', 'far']) {
    const leg = pose.legs[side];
    ctx.beginPath(); ctx.moveTo(leg.hip.x, leg.hip.y); ctx.lineTo(leg.knee.x, leg.knee.y); ctx.lineTo(leg.foot.x, leg.foot.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(126,240,255,0.4)'; ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 7, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(126,240,255,0.7)';
  }

  // 节点方块
  const nodes = [
    [b.rearHub.x, b.rearHub.y], [b.frontHub.x, b.frontHub.y], [b.bb.x, b.bb.y], [b.seatTop.x, b.seatTop.y], [b.postTop.x, b.postTop.y],
    [b.headTop.x, b.headTop.y], [b.headBottom.x, b.headBottom.y], [b.stemTop.x, b.stemTop.y], [b.gripNear.x, b.gripNear.y], [b.gripFar.x, b.gripFar.y],
    [h.eye.x, h.eye.y], [h.billTip.x, h.billTip.y], [h.crown.x, h.crown.y], [w.shoulder.x, w.shoulder.y], [w.elbow.x, w.elbow.y], [w.grip.x, w.grip.y],
    [pose.legs.near.hip.x, pose.legs.near.hip.y], [pose.legs.near.knee.x, pose.legs.near.knee.y], [pose.legs.near.foot.x, pose.legs.near.foot.y],
    [pose.legs.far.knee.x, pose.legs.far.knee.y], [pose.legs.far.foot.x, pose.legs.far.foot.y], [pose.anchors.saddle.x, pose.anchors.saddle.y],
    [pose.anchor.x, pose.anchor.y],
  ];
  for (const [x, y] of nodes) {
    ctx.fillStyle = '#06131d'; ctx.fillRect(x - 2.6, y - 2.6, 5.2, 5.2);
    ctx.strokeStyle = 'rgba(150,243,255,0.9)'; ctx.lineWidth = 1.05; ctx.strokeRect(x - 2.6, y - 2.6, 5.2, 5.2);
  }
  // 切线手柄
  const handle = (ax, ay, dx, dy, both = true) => {
    ctx.strokeStyle = 'rgba(130,238,255,0.58)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ax - dx, ay - dy); ctx.lineTo(ax + dx, ay + dy); ctx.stroke();
    for (const s of both ? [-1, 1] : [1]) {
      const px = ax + s * dx, py = ay + s * dy;
      ctx.fillStyle = '#06131d'; ctx.beginPath(); ctx.arc(px, py, 3.2, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(180,247,255,0.92)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
  };
  const bo = pose.body.outline;
  handle(bo[2][0], bo[2][1], -24, 4); handle(bo[3][0], bo[3][1], 20, -16);
  handle(pose.tail.base.x - 16, pose.tail.base.y - 10, -24, 8);
  handle(h.crown.x, h.crown.y, -18, -18, false);
  handle(w.elbow.x, w.elbow.y, 18, -22, false);
  handle(pose.legs.near.knee.x, pose.legs.near.knee.y, -20, -14, false);
  // 半径标线
  const fh = pose.wheels.front.hub;
  ctx.strokeStyle = 'rgba(140,240,255,0.5)'; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
  ctx.beginPath(); ctx.moveTo(fh.x, fh.y); ctx.lineTo(fh.x + 58, fh.y - 55); ctx.stroke(); ctx.setLineDash([]);
  handle(fh.x, fh.y, 30, -28, false);
  // 水平轮距参考线
  ctx.strokeStyle = 'rgba(140,240,255,0.32)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(b.rearHub.x, b.rearHub.y); ctx.lineTo(b.frontHub.x, b.frontHub.y); ctx.stroke(); ctx.setLineDash([]);

  // 线框文字
  const lab = (text, x, y, align = 'left', size = 10.6) => drawText(ctx, text, x, y, { size, weight: '500', family: 'mono', color: 'rgba(145,238,255,0.78)', align, letterSpacing: 0.2 });
  lab('body', pose.body.center.x - 70, pose.body.center.y - 84);
  lab('wing', w.shoulder.x + 26, w.shoulder.y + 30);
  lab('bill', h.billBase.x + 28, h.billBase.y - 28);
  lab('hub', b.rearHub.x - 12, b.rearHub.y - 28);
  lab('crank', b.bb.x + 12, b.bb.y + 36);
  lab('saddle', b.saddlePath[0][0] - 4, b.saddlePath[0][1] - 12, 'right');
  lab('r = 94', b.frontHub.x - 50, b.frontHub.y - 28);
  ctx.restore();
}

// ============================================================
// 浮动坐标标注 + 右侧面板 + 标题
// ============================================================
function drawAnnotations(ctx, t, local, pose, inkP, inScroll) {
  const h = pose.head, b = pose.bike;
  // 卷轴世界退场时主体标注会先被过框线裁到，故在 4.0–4.3s 提前收尾淡出（预览保持原样）
  const fade = (1 - 0.3 * smoothstep(4.05, 4.4, local)) * (inScroll ? 1 - smoothstep(3.98, 4.3, local) : 1);
  if (fade <= 0.004) return;
  ctx.save(); ctx.globalAlpha = fade;
  // 喙尖坐标
  {
    const tip = h.billTip, tx = tip.x + 46, ty = tip.y - 46;
    ctx.strokeStyle = 'rgba(110,235,255,0.72)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(tip.x, tip.y, 7, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tip.x - 11, tip.y); ctx.lineTo(tip.x + 11, tip.y); ctx.moveTo(tip.x, tip.y - 11); ctx.lineTo(tip.x, tip.y + 11); ctx.stroke();
    ctx.strokeStyle = 'rgba(110,235,255,0.42)'; ctx.beginPath(); ctx.moveTo(tip.x + 7, tip.y - 6); ctx.lineTo(tx - 12, ty - 4); ctx.lineTo(tx, ty - 4); ctx.stroke();
    drawText(ctx, 'billTip (' + tip.x.toFixed(0) + ', ' + tip.y.toFixed(0) + ')', tx + 4, ty, { size: 12.6, weight: '600', family: 'mono', color: '#a5f4ff', letterSpacing: 0.3 });
    drawText(ctx, 'C 842 314 856 330 849 339', tx + 4, ty + 17, { size: 10.8, weight: '500', family: 'mono', color: 'rgba(130,220,242,0.6)', letterSpacing: 0.2 });
  }
  // 轮心标注
  {
    const fh = b.frontHub, rh = b.rearHub;
    ctx.strokeStyle = 'rgba(110,235,255,0.52)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.arc(fh.x, fh.y, 4.4, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(fh.x + 32, fh.y + 46); ctx.lineTo(fh.x + 82, 878); ctx.lineTo(fh.x + 98, 878); ctx.stroke();
    drawText(ctx, 'frontHub (' + fh.x.toFixed(0) + ', ' + fh.y.toFixed(0) + ')   r=94', fh.x + 102, 882, { size: 12, weight: '600', family: 'mono', color: 'rgba(160,242,255,0.88)', letterSpacing: 0.2 });
    ctx.beginPath(); ctx.arc(rh.x, rh.y, 4.4, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(rh.x - 28, rh.y + 46); ctx.lineTo(rh.x - 86, 878); ctx.lineTo(rh.x - 104, 878); ctx.stroke();
    drawText(ctx, 'rearHub (' + rh.x.toFixed(0) + ', ' + rh.y.toFixed(0) + ')', rh.x - 108, 882, { size: 12, weight: '600', family: 'mono', color: 'rgba(160,242,255,0.88)', align: 'right', letterSpacing: 0.2 });
  }
  // 控制点标注
  {
    const p = pose.body.outline[2], p2 = pose.body.outline[3];
    ctx.strokeStyle = 'rgba(120,235,255,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(p[0] - 6, p[1] - 6); ctx.lineTo(p[0] - 42, p[1] - 44); ctx.stroke();
    drawText(ctx, 'M 340 430', p[0] - 48, p[1] - 50, { size: 11.2, weight: '500', family: 'mono', color: 'rgba(140,232,252,0.62)', align: 'right' });
    ctx.beginPath(); ctx.moveTo(p2[0] + 6, p2[1] - 8); ctx.lineTo(p2[0] + 26, p2[1] - 42); ctx.stroke();
    drawText(ctx, 'C 352 360', p2[0] + 30, p2[1] - 46, { size: 11.2, weight: '500', family: 'mono', color: 'rgba(140,232,252,0.62)' });
  }
  ctx.restore();
}

// 顶部实时参数条：与编辑器同一锚定（进场时随世界滑入，归位后固定）；卷轴模式下在
// 进场 wipe 尚未让出空位前淡入，并在标题卡向左滚入它的领地前淡出，避免 UI 相互压字。
function drawTopReadout(ctx, t, pose, inkP, local, inScroll) {
  const fade = 1 - 0.3 * smoothstep(4.05, 4.4, local);
  const scrollA = inScroll ? smoothstep(1.72, 1.95, local) * (1 - smoothstep(4.22, 4.42, local)) : 1;
  if (scrollA <= 0.004) return;
  ctx.save(); ctx.globalAlpha *= fade * scrollA;
  drawText(ctx, 't = ' + t.toFixed(2) + ' s', 96, 48, { size: 13, weight: '600', family: 'mono', color: 'rgba(140,235,252,0.78)', letterSpacing: 0.6 });
  drawText(ctx, 'frame ' + String(Math.round(t * 30)).padStart(4, '0'), 192, 48, { size: 13, weight: '600', family: 'mono', color: 'rgba(140,235,252,0.6)', letterSpacing: 0.6 });
  drawText(ctx, 'crank ' + ((pose.crankAngle * 180 / Math.PI) % 360).toFixed(1) + '°', 300, 48, { size: 13, weight: '600', family: 'mono', color: 'rgba(140,235,252,0.6)', letterSpacing: 0.6 });
  drawText(ctx, 'write ' + Math.round(inkP * 100) + '%', 414, 48, { size: 13, weight: '600', family: 'mono', color: inkP >= 1 ? '#8ff5c8' : 'rgba(140,235,252,0.78)', letterSpacing: 0.6 });
  ctx.restore();
}

function drawSidePanels(ctx, t, local, pose, inkP) {
  // ---- LAYERS ----
  drawText(ctx, 'LAYERS', 1130, 244, { size: 13, weight: '700', family: 'mono', color: '#7fe9ff', letterSpacing: 2.4 });
  drawText(ctx, 'pelican.svg', 1350, 244, { size: 11.5, weight: '500', family: 'mono', color: 'rgba(140,200,225,0.55)', align: 'right', letterSpacing: 0.4 });
  ctx.save();
  ctx.fillStyle = 'rgba(90,225,250,0.22)'; ctx.fillRect(1130, 254, 220, 1);
  const rows = [
    ['pelican', 0], ['body.path', 1], ['wing.path', 1], ['bill.path', 1], ['pouch.path', 1], ['leg.path', 1],
    ['bicycle', 0], ['wheel-rear', 1], ['wheel-front', 1], ['frame.path', 1], ['chain.path', 1],
  ];
  let gi = 0;
  for (let i = 0; i < rows.length; i++) {
    const [name, depth] = rows[i]; const yy = 281 + i * 21.5;
    const active = inkP > (gi + 0.5) / 11;
    if (i === 0 || i === 6) gi++;
    if (depth === 0) {
      drawText(ctx, i === 0 ? '▾' : '▾', 1131, yy, { size: 12, weight: '600', family: 'mono', color: '#7fe9ff' });
      drawText(ctx, name, 1149, yy, { size: 13.2, weight: '700', family: 'mono', color: '#d6f8ff', letterSpacing: 0.4 });
    } else {
      ctx.fillStyle = active ? '#63e7ff' : 'rgba(99,231,255,0.35)'; ctx.beginPath(); ctx.arc(1156, yy - 4, 2.7, 0, TAU); ctx.fill();
      drawText(ctx, name, 1168, yy, { size: 12.8, weight: '500', family: 'mono', color: active ? 'rgba(198,244,255,0.92)' : 'rgba(160,210,228,0.45)', letterSpacing: 0.3 });
      drawText(ctx, active ? '✓' : '…', 1344, yy, { size: 12.5, weight: '600', family: 'mono', color: active ? '#7df0bd' : 'rgba(140,200,220,0.4)', align: 'right' });
    }
  }
  ctx.restore();

  // ---- LIVE PARAMS ----
  drawText(ctx, 'LIVE PARAMS', 1130, 566, { size: 13, weight: '700', family: 'mono', color: '#7fe9ff', letterSpacing: 2.4 });
  ctx.fillStyle = 'rgba(90,225,250,0.22)'; ctx.fillRect(1130, 576, 220, 1);
  const deg = (v) => (((v * 180 / Math.PI) % 360) + 360) % 360;
  const params = [
    ['t', t.toFixed(2) + ' s'],
    ['frame', String(Math.round(t * 30))],
    ['crank', deg(pose.crankAngle).toFixed(1) + '°'],
    ['wheel', deg(pose.wheelAngle).toFixed(1) + '°'],
    ['bob', pose.motion.bobY.toFixed(2) + ' px'],
    ['ink', (inkP * 100).toFixed(0) + ' %'],
    ['nodes', '128 anchors'],
  ];
  for (let i = 0; i < params.length; i++) {
    const yy = 601 + i * 22.5;
    drawText(ctx, params[i][0], 1132, yy, { size: 12.6, weight: '500', family: 'mono', color: 'rgba(140,200,225,0.62)', letterSpacing: 0.4 });
    drawText(ctx, params[i][1], 1348, yy, { size: 13, weight: '600', family: 'mono', color: i === 5 ? '#a6f7ff' : 'rgba(200,245,255,0.92)', align: 'right', letterSpacing: 0.4 });
  }
  // 写入进度条
  const bx = 1130, by = 764, bw = 220;
  ctx.fillStyle = 'rgba(90,225,250,0.16)'; ctx.beginPath(); roundRectPath(ctx, bx, by, bw, 5, 2.5); ctx.fill();
  const pw = Math.max(3, bw * clamp01(inkP));
  let pg = ctx.createLinearGradient(bx, 0, bx + bw, 0); pg.addColorStop(0, '#3b9fc4'); pg.addColorStop(0.6, '#5de3ff'); pg.addColorStop(1, '#ffd98a');
  ctx.fillStyle = pg; ctx.beginPath(); roundRectPath(ctx, bx, by, pw, 5, 2.5); ctx.fill();
  ctx.save(); ctx.shadowColor = '#6feaff'; ctx.shadowBlur = 7; ctx.fillStyle = '#f3feff'; ctx.beginPath(); ctx.arc(bx + pw, by + 2.5, 3.6, 0, TAU); ctx.fill(); ctx.restore();
  drawText(ctx, 'PELICAN BENCHMARK // 21 OF 21', 1130, 782, { size: 10.5, weight: '600', family: 'mono', color: 'rgba(130,205,225,0.55)', letterSpacing: 1.4 });
}

function drawTitle21(ctx) {
  ctx.save();
  // 标题卡底（随标题一起移动）
  ctx.fillStyle = 'rgba(4,12,20,0.76)'; ctx.beginPath(); roundRectPath(ctx, 866, 20, 506, 176, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(90,225,250,0.2)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = 'rgba(88,231,255,0.85)'; ctx.fillRect(866, 42, 3, 120);
  drawText(ctx, 'FIG. 21 / 21   ·   BENCHMARK PASSED ✓', 1350, 42, { size: 12.8, weight: '700', family: 'mono', color: '#66f0ff', align: 'right', letterSpacing: 1.8 });
  const fg = ctx.createLinearGradient(1000, 46, 1350, 102);
  fg.addColorStop(0, '#ffffff'); fg.addColorStop(0.55, '#e9fbff'); fg.addColorStop(1, '#a9f0ff');
  drawText(ctx, '现代极简 SVG 矢量', 1350, 100, { size: 52, weight: '800', family: 'hei', color: fg, align: 'right', letterSpacing: 1.2, shadowColor: 'rgba(60,215,255,0.45)', shadowBlur: 18 });
  drawText(ctx, 'Modern Minimal SVG & Code', 1350, 133, { size: 21.5, weight: '600', family: 'hei', color: '#8ceeff', align: 'right', letterSpacing: 1.8 });
  drawText(ctx, '2020 年代 · 大模型时代', 1350, 161, { size: 20, weight: '600', family: 'hei', color: '#ffd98a', align: 'right', letterSpacing: 1.4 });
  const lg = ctx.createLinearGradient(1000, 0, 1350, 0);
  lg.addColorStop(0, 'rgba(90,230,255,0)'); lg.addColorStop(0.55, 'rgba(100,235,255,0.55)'); lg.addColorStop(1, '#8debff');
  ctx.fillStyle = lg; ctx.fillRect(1000, 174, 350, 1.8);
  ctx.fillStyle = '#8debff'; ctx.fillRect(1344, 171.6, 6, 6.6);
  ctx.restore();
}

// ============================================================
// 主渲染
// ============================================================
function draw(ctx, t, env) {
  const start = env.seg && Number.isFinite(env.seg.start) ? env.seg.start : S21_START;
  const local = Number.isFinite(env.local) ? env.local : t - start;
  const pose = computePose(t);
  const inScroll = Number.isFinite(env.scrollDx);
  const dx = inScroll ? env.scrollDx : 0;

  const rawP = clamp01((local - 0.2) / 3.95);
  const inkP = easeInOutQuad(rawP);
  // 写出揭示的裁切窗口与扫描线跟随主体当前的本地位姿（预览 anchor.x≈500，等价于原来的 238..886）
  const anchorX = pose.anchor.x;
  const front = anchorX + lerp(-262, 386, inkP);
  const revealLeft = anchorX - 408;

  ctx.save();
  ctx.lineJoin = 'round';

  // 1. 世界层背景：深色网格 / 标尺 / 画布虚线框（卷轴世界下随版块向左滚动）
  const bg = getCached('s21_world_v2', VW, VH, paintWorld21);
  ctx.drawImage(bg, VX, 0);

  // 2. 道路基准线（卷轴世界下铺满整块面板，刻度/编号随世界滚动，坐标节点跟随主体）
  if (inScroll) drawRoadScroll(ctx, t, pose); else drawRoad(ctx, t, pose);

  // 3. 编辑器面板 + 逐行源码：进场时随世界从过框线右侧滑入，local 3.0（dx=0）归位后固定为屏幕 HUD
  const edShift = inScroll ? Math.max(0, -dx) : 0;
  const edBg = getCached('s21_editor_v2', VW, VH, paintEditor21);
  ctx.save(); ctx.translate(edShift, 0);
  ctx.drawImage(edBg, VX, 0);
  drawCodePanel(ctx, t, local);
  drawTopReadout(ctx, t, pose, inkP, local, inScroll);
  ctx.restore();

  // 4. 线框先亮出，再由跟随主体的扫描线"写出"成稿（主体绘在编辑器之上，滚动经过编辑器时永不被遮住）
  const wireFade = 1 - 0.68 * smoothstep(3.55, 4.32, local);
  drawWireframe(ctx, pose, t, 0.94 * wireFade);

  if (inkP > 0.0008) {
    ctx.save();
    ctx.beginPath(); ctx.rect(revealLeft, 0, Math.max(0, front - revealLeft), VH); ctx.clip();
    drawFinalArt(ctx, pose, t);
    ctx.restore();
  }
  // 扫描前线
  const scanA = smoothstep(0.012, 0.09, rawP) * (1 - smoothstep(0.972, 1, rawP));
  if (scanA > 0.01) {
    ctx.save(); ctx.globalAlpha = scanA;
    // 前线光晕
    let hl = ctx.createLinearGradient(front - 56, 0, front + 2, 0);
    hl.addColorStop(0, 'rgba(70,225,255,0)'); hl.addColorStop(0.85, 'rgba(80,232,255,0.16)'); hl.addColorStop(1, 'rgba(160,247,255,0.3)');
    ctx.fillStyle = hl; ctx.fillRect(front - 56, 210, 58, 660);
    // 竖线
    let vl = ctx.createLinearGradient(0, 196, 0, 880);
    vl.addColorStop(0, 'rgba(120,240,255,0)'); vl.addColorStop(0.16, 'rgba(140,244,255,0.8)'); vl.addColorStop(0.84, 'rgba(160,250,255,0.95)'); vl.addColorStop(1, 'rgba(120,240,255,0)');
    ctx.strokeStyle = vl; ctx.lineWidth = 1.8; ctx.shadowColor = '#4fe8ff'; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.moveTo(front, 196); ctx.lineTo(front, 880); ctx.stroke();
    ctx.shadowBlur = 0;
    // 扫描头菱形
    ctx.save(); ctx.translate(front, 842); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#f1feff'; ctx.fillRect(-4.6, -4.6, 9.2, 9.2);
    ctx.restore();
    drawText(ctx, 'write(' + (inkP * 100).toFixed(0) + '%)', front + 9, 902, { size: 11.5, weight: '600', family: 'mono', color: 'rgba(160,244,255,0.9)', letterSpacing: 0.4 });
    ctx.restore();
  }

  // 5. 跟随主体的浮动坐标标注（世界层）
  drawAnnotations(ctx, t, local, pose, inkP, inScroll);

  // 6. 屏幕 HUD：右侧 LAYERS & LIVE PARAMS（固定在屏幕原位）
  ctx.save(); ctx.translate(-dx, 0);
  const shells = getCached('s21_sides_v2', VW, VH, paintSideShells21);
  ctx.drawImage(shells, VX, 0);
  drawSidePanels(ctx, t, local, pose, inkP);
  ctx.restore();

  // 7. 标题卡：进场 wipe 期间钉在屏幕右上；镜头越过中点（dx<=0）后随世界向左滚出，始终留在过框线内侧
  const titleShift = inScroll ? Math.min(0, -dx) : 0;
  ctx.save(); ctx.translate(titleShift, 0); drawTitle21(ctx); ctx.restore();

  ctx.restore();
}

export default {
  id: 's21_svg',
  render(ctx, t, env) { draw(ctx, t, env || {}); },
};
