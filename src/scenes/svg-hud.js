/**
 * 版块 21 屏幕钉屏 HUD：
 *  - 顶部极简编辑器菜单栏 + 中文主标题卡（混排：中文无衬线 / 等宽 / 描边标签）
 *  - 左侧 LIVE INSPECTOR：实时 t、crank/wheel 角度、ω=v/R、IK 长度、部件写出进度
 *  - 右侧 pelican.svg 源码面板：逐字符写入、语法高亮、当前行指示、行号与状态
 *  - 主角周围的实时坐标标注（全部取自 screenPose）
 *  - 底部基准测试题注与暗角
 * 所有元素都画在屏幕逻辑坐标里（调用方已撤销舞台平移），纯函数、无跨帧状态。
 */

import {
  TAU, clamp, lerp, mod, smoothstep, easeOutCubic,
  FONT_ZH_SANS, FONT_EN_SANS, FONT_MONO, traceRoundedRect, tracePolyline,
} from '../kit/index.js';
import { PANELS, SCROLL_SPEED, FILM_CUES } from '../beat/timeline.js';
import { WHEEL_RADIUS, WHEEL_OMEGA, THIGH_LENGTH, SHANK_LENGTH } from '../rig/constants.js';
import {
  PART_GROUPS, groupProgress, heroScanCenter, heroScanRadius, COMMIT_LOCAL,
} from './svg-hero.js';

const HUD = Object.freeze({
  ivory: '#F4EFE5',
  ivoryDim: '#C9D5DD',
  muted: '#8AA6B8',
  faint: '#5C7B90',
  cyan: '#4DE8FF',
  cyanSoft: '#8FEDFF',
  cyanPale: '#C8FAFF',
  amber: '#FFC66B',
  amberSoft: '#FFE0AC',
  teal: '#2AAFC9',
  panel: 'rgba(5,13,24,0.66)',
  panelEdge: 'rgba(77,232,255,0.17)',
  hair: 'rgba(124,206,230,0.16)',
});

// ---------------------------------------------------------------------------
// SVG 源码文本与词法着色（原创、语法真实、贴合共享骨架常量）
// ---------------------------------------------------------------------------

export const CODE_LINES = Object.freeze([
  '<svg viewBox="0 0 1000 1000">',
  '  <defs>',
  '    <linearGradient id="plumage">',
  '      <stop offset="0" stop-color="#fffdf8"/>',
  '      <stop offset="1" stop-color="#b8c7cd"/>',
  '    </linearGradient>',
  '    <linearGradient id="pouch">',
  '      <stop offset="0" stop-color="#ffdca6"/>',
  '      <stop offset="1" stop-color="#d65b44"/>',
  '    </linearGradient>',
  '  </defs>',
  '  <!-- pelican-benchmark · 021 · 人类基准测试 -->',
  '  <g id="pelican" fill="url(#plumage)">',
  '    <path id="torso" d="M604 398 C…"/>',
  '    <path id="neck"  d="M596 394 C…"/>',
  '    <ellipse id="head" cx="658" cy="290"',
  '             rx="34" ry="30"/>',
  '    <path id="beak" fill="url(#pouch)"/>',
  '    <path id="wing" d="M570 403 C…"/>',
  '    <circle id="eye" cx="661" cy="287" r="7"/>',
  '  </g>',
  '  <g id="bicycle" stroke-linecap="round">',
  '    <circle id="wheel-rear"',
  '            cx="325" cy="724" r="118"/>',
  '    <circle id="wheel-front"',
  '            cx="675" cy="724" r="118"/>',
  '    <path id="frame" d="M426 592 L470 748',
  '         L634 598 L325 724 Z"/>',
  '    <circle id="chainring" cx="470"',
  '            cy="748" r="34"/>',
  '    <line id="crank" x1="470" y1="748"',
  '          x2="432" y2="761"/>',
  '    <path id="leg" d="M444 526 L372 609',
  '         L423 731"/>',
  '  </g>',
  '  <line id="road" x1="-389" y1="842"',
  '        x2="1389" y2="842"/>',
  '  <!-- renderAt(t) · deterministic · 60fps -->',
  '</svg>',
]);

const TOK = Object.freeze({
  base: '#B7C8D7',
  tag: '#66DDF2',
  attr: '#F1D38A',
  string: '#A9E6B5',
  number: '#FFA56A',
  comment: '#5E8999',
  punct: '#7E98AE',
});

function isWordChar(ch) {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9') || ch === ':' || ch === '_' || ch === '-' || ch === '.';
}

function tokenizeLine(line) {
  const tokens = [];
  const push = (t, c) => { if (t) tokens.push({ t, c }); };
  const commentAt = line.indexOf('<!--');
  if (commentAt >= 0) {
    push(line.slice(0, commentAt), TOK.punct);
    push(line.slice(commentAt), TOK.comment);
    return tokens;
  }
  let i = 0;
  let inTag = false;
  let expectTagName = false;
  let expectAttrName = false;
  while (i < line.length) {
    const ch = line[i];
    if (ch === '<') {
      let j = i + 1;
      if (line[j] === '/' || line[j] === '!') j += 1;
      push(line.slice(i, j), TOK.punct);
      i = j;
      inTag = true;
      expectTagName = true;
      continue;
    }
    if (inTag && ch === '/' && line[i + 1] === '>') { push('/>', TOK.punct); i += 2; inTag = false; continue; }
    if (inTag && ch === '>') { push('>', TOK.punct); i += 1; inTag = false; continue; }
    if (!inTag) {
      let j = i;
      while (j < line.length && line[j] !== '<') j += 1;
      push(line.slice(i, j), TOK.base);
      i = j;
      continue;
    }
    if (ch === ' ' || ch === '\t') {
      let j = i + 1;
      while (j < line.length && (line[j] === ' ' || line[j] === '\t')) j += 1;
      push(line.slice(i, j), TOK.punct);
      i = j;
      continue;
    }
    if (ch === '=') { push('=', TOK.punct); i += 1; expectAttrName = false; continue; }
    if (ch === '"') {
      let j = i + 1;
      while (j < line.length && line[j] !== '"') j += 1;
      if (j < line.length) j += 1;
      push(line.slice(i, j), TOK.string);
      i = j;
      continue;
    }
    if (expectTagName) {
      let j = i;
      while (j < line.length && isWordChar(line[j])) j += 1;
      if (j === i) { push(ch, TOK.punct); i += 1; continue; }
      push(line.slice(i, j), TOK.tag);
      i = j;
      expectTagName = false;
      expectAttrName = true;
      continue;
    }
    if (expectAttrName) {
      let j = i;
      while (j < line.length && isWordChar(line[j])) j += 1;
      if (j === i) { push(ch, TOK.punct); i += 1; continue; }
      push(line.slice(i, j), TOK.attr);
      i = j;
      expectAttrName = false;
      continue;
    }
    if ((ch >= '0' && ch <= '9') || ch === '-') {
      let j = i + 1;
      while (j < line.length && ((line[j] >= '0' && line[j] <= '9') || line[j] === '.')) j += 1;
      push(line.slice(i, j), TOK.number);
      i = j;
      continue;
    }
    push(ch, TOK.base);
    i += 1;
  }
  return tokens;
}

const TOKENIZED = CODE_LINES.map(tokenizeLine);
const TOTAL_CHARS = CODE_LINES.reduce((s, l) => s + l.length + 1, 0);
const TYPING_START = -0.05;
const TYPING_END = 4.16;

function codeState(local) {
  const p = clamp((local - TYPING_START) / (TYPING_END - TYPING_START), 0, 1);
  let remaining = Math.floor(TOTAL_CHARS * p);
  let lineIndex = 0;
  let chars = 0;
  while (lineIndex < CODE_LINES.length) {
    const len = CODE_LINES[lineIndex].length;
    if (remaining > len) { remaining -= len + 1; lineIndex += 1; } else { chars = remaining; break; }
  }
  return { p, lineIndex, chars, done: p >= 1 };
}

// ---------------------------------------------------------------------------
// 文本与面板基础
// ---------------------------------------------------------------------------

function setFont(ctx, weight, size, family, spacing) {
  ctx.font = weight + ' ' + size + 'px ' + family;
  ctx.letterSpacing = spacing ? spacing + 'px' : '0px';
}

function txt(ctx, str, x, y, o) {
  ctx.save();
  setFont(ctx, o.weight || 500, o.size || 14, o.font || FONT_MONO, o.spacing || 0);
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.baseline || 'alphabetic';
  ctx.fillStyle = o.fill || HUD.ivory;
  ctx.globalAlpha *= o.alpha === undefined ? 1 : o.alpha;
  ctx.fillText(str, x, y);
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}

function measure(ctx, str, weight, size, family, spacing) {
  ctx.save();
  setFont(ctx, weight, size, family, spacing);
  const w = ctx.measureText(str).width;
  ctx.restore();
  return w;
}

function panel(ctx, x, y, w, h, r, fill, edge) {
  ctx.save();
  ctx.beginPath();
  traceRoundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill || HUD.panel;
  ctx.fill();
  ctx.strokeStyle = edge || HUD.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function hairline(ctx, x0, x1, y, alpha) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0, y + 0.5);
  ctx.lineTo(x1, y + 0.5);
  ctx.strokeStyle = 'rgba(124,206,230,' + (alpha === undefined ? 0.16 : alpha) + ')';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function fmt(n, d) {
  return Number(n).toFixed(d === undefined ? 1 : d);
}

function pad(n, len) {
  let s = String(n);
  while (s.length < len) s = '0' + s;
  return s;
}

// ---------------------------------------------------------------------------
// 暗角
// ---------------------------------------------------------------------------

export function drawVignette(ctx) {
  ctx.save();
  let g = ctx.createRadialGradient(520, 520, 260, 520, 520, 1080);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.6, 'rgba(0,4,10,0.26)');
  g.addColorStop(1, 'rgba(0,3,8,0.66)');
  ctx.fillStyle = g;
  ctx.fillRect(-420, -40, 1850, 1100);
  g = ctx.createLinearGradient(0, 0, 0, 120);
  g.addColorStop(0, 'rgba(2,6,12,0.55)');
  g.addColorStop(1, 'rgba(2,6,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-420, 0, 1850, 130);
  g = ctx.createLinearGradient(0, 900, 0, 1000);
  g.addColorStop(0, 'rgba(2,6,12,0)');
  g.addColorStop(1, 'rgba(2,6,12,0.5)');
  ctx.fillStyle = g;
  ctx.fillRect(-420, 900, 1850, 120);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 顶部菜单栏
// ---------------------------------------------------------------------------

export function drawChrome(ctx, env, tl) {
  const a = tl.uiAlpha;
  const y0 = 0;
  const h = 30;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(3,9,17,0.88)';
  ctx.fillRect(-420, y0 - 10, 1860, h + 10);
  hairline(ctx, -420, 1440, h, 0.2);
  // 虚构品牌标记：旋转菱形 + 内点
  ctx.save();
  ctx.translate(-362, 15);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = HUD.cyan;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-4.6, -4.6, 9.2, 9.2);
  ctx.fillStyle = HUD.cyanPale;
  ctx.fillRect(-1.6, -1.6, 3.2, 3.2);
  ctx.restore();
  const wA = measure(ctx, 'living-svg', 700, 12.6, FONT_MONO, 0.5);
  const wB = measure(ctx, '  /  ', 500, 12.2, FONT_MONO, 0);
  const wC = measure(ctx, 'benchmarks', 500, 12.2, FONT_MONO, 0.4);
  const wD = measure(ctx, '  /  ', 500, 12.2, FONT_MONO, 0);
  const wE = measure(ctx, '021-pelican.svg', 600, 12.2, FONT_MONO, 0.4);
  const tabW = wA + wB + wC + wD + wE + 30;
  // 当前标签页高亮块
  ctx.fillStyle = 'rgba(77,232,255,0.075)';
  ctx.beginPath(); traceRoundedRect(ctx, -348, 3, tabW, 26, 6); ctx.fill();
  ctx.fillStyle = HUD.cyan;
  ctx.fillRect(-340, 28.2, tabW - 16, 1.5);
  let x = -332;
  x += txt(ctx, 'living-svg', x, 20.2, { weight: 700, size: 12.6, fill: HUD.ivory, spacing: 0.5 });
  x += txt(ctx, '  /  ', x, 20.2, { weight: 500, size: 12.2, fill: HUD.faint });
  x += txt(ctx, 'benchmarks', x, 20.2, { weight: 500, size: 12.2, fill: HUD.muted, spacing: 0.4 });
  x += txt(ctx, '  /  ', x, 20.2, { weight: 500, size: 12.2, fill: HUD.faint });
  txt(ctx, '021-pelican.svg', x, 20.2, { weight: 600, size: 12.2, fill: HUD.cyanSoft, spacing: 0.4 });
  txt(ctx, 'grid 25  ·  snap on  ·  renderAt(t)  ·  1920×1080', 1372, 19.8, {
    weight: 500, size: 11.4, fill: 'rgba(124,166,186,0.8)', align: 'right', spacing: 0.5,
  });
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 标题卡（混排 + 淡入）
// ---------------------------------------------------------------------------

export function drawTitle(ctx, env, tl) {
  const a = tl.uiAlpha;
  if (a <= 0.005) return;
  // 标题安全区：舞台 local=0.5 时 splitX≈351.85，local=5.5 时 splitX≈648.15。
  // 整张标题卡（眉题 / 中文两行 / 英文名 / 年代）排成多行窄版，严格落在 x∈[368, 634] 内，
  // 因此 local∈[0.5,5.5] 的任意舞台 clip 都不会裁到标题任何一个字。
  const x = 368;
  ctx.save();
  ctx.globalAlpha = a;
  // 眉题
  ctx.fillStyle = HUD.cyan;
  ctx.fillRect(x, 45, 3, 12);
  let cx = x + 11;
  cx += txt(ctx, 'BENCHMARK 021 / 21', cx, 55.8, { weight: 700, size: 11.5, fill: HUD.cyanSoft, spacing: 1.5 });
  txt(ctx, ' — SVG · CODE', cx, 55.8, { weight: 500, size: 11.5, fill: HUD.muted, spacing: 1.0 });

  // 中文主标题（两行窄版）：SVG 三字母用青色
  ctx.save();
  setFont(ctx, 700, 36, FONT_ZH_SANS, 0.8);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(77,232,255,0.25)';
  ctx.shadowBlur = 10;
  let tx = x;
  for (const p of [{ s: '现代极简 ', c: HUD.ivory }, { s: 'SVG', c: '#77EEFF' }]) {
    ctx.fillStyle = p.c;
    ctx.fillText(p.s, tx, 63);
    tx += ctx.measureText(p.s).width;
  }
  ctx.fillStyle = HUD.ivory;
  ctx.fillText('矢量与代码线框', x, 105);
  ctx.restore();

  // 标题下的细线（与标题块同宽 258）
  ctx.save();
  const lg = ctx.createLinearGradient(x, 0, x + 258, 0);
  lg.addColorStop(0, 'rgba(77,232,255,0.68)');
  lg.addColorStop(0.55, 'rgba(77,232,255,0.24)');
  lg.addColorStop(1, 'rgba(77,232,255,0.03)');
  ctx.fillStyle = lg;
  ctx.fillRect(x, 155, 258, 1.2);
  ctx.restore();

  // 英文名
  txt(ctx, 'Living SVG & Code Wireframe', x + 1, 178, {
    weight: 500, size: 19.2, font: FONT_EN_SANS, fill: 'rgba(226,236,242,0.9)', spacing: 0,
  });

  // 年代 + 说明
  const ew = txt(ctx, '2020s', x + 1, 203.5, { weight: 700, size: 15.5, fill: HUD.cyan, spacing: 1.2 });
  let ex = x + 1 + ew + 9;
  ctx.fillStyle = 'rgba(124,206,230,0.4)';
  ctx.fillRect(ex, 192, 1, 12.5);
  ex += 9;
  ex += txt(ctx, 'LARGE MODEL ERA', ex, 202.8, { weight: 500, size: 10.8, fill: HUD.muted, spacing: 1.1 });
  ex += 9;
  ctx.fillStyle = 'rgba(124,206,230,0.4)';
  ctx.fillRect(ex, 192, 1, 12.5);
  ex += 9;
  txt(ctx, '大模型时代', ex, 203, { weight: 500, size: 11.8, font: FONT_ZH_SANS, fill: HUD.muted, spacing: 0.8 });
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 左侧实时参数面板
// ---------------------------------------------------------------------------

export function drawInspector(ctx, env, tl, pose) {
  const a = tl.uiAlpha;
  if (a <= 0.005) return;
  const X = -368;
  const Y = 76;
  const W = 340;
  const H = 754;
  const x0 = X + 18;
  const x1 = X + W - 18;
  ctx.save();
  ctx.globalAlpha = a;
  panel(ctx, X, Y, W, H, 14, HUD.panel, HUD.panelEdge);
  // 顶部青色高光线
  const topLine = ctx.createLinearGradient(X + 14, 0, X + W - 14, 0);
  topLine.addColorStop(0, 'rgba(77,232,255,0)');
  topLine.addColorStop(0.3, 'rgba(77,232,255,0.6)');
  topLine.addColorStop(0.7, 'rgba(77,232,255,0.3)');
  topLine.addColorStop(1, 'rgba(77,232,255,0)');
  ctx.fillStyle = topLine;
  ctx.fillRect(X + 14, Y + 0.5, W - 28, 1.4);

  // 标题行
  ctx.fillStyle = HUD.cyan;
  ctx.fillRect(x0, Y + 20, 5, 5);
  txt(ctx, 'LIVE INSPECTOR', x0 + 13, Y + 26.5, { weight: 700, size: 11.8, fill: HUD.cyanSoft, spacing: 1.8 });
  const allWritten = PART_GROUPS.every((g) => groupProgress(tl, g) >= 0.999);
  const status = tl.committed ? 'COMMITTED' : tl.fillP > 0.001 ? 'RENDERING' : allWritten ? 'WIREFRAME' : tl.local > -0.2 ? 'WRITING' : 'READY';
  const statusColor = tl.committed ? HUD.cyan : tl.fillP > 0.001 ? HUD.amber : HUD.ivoryDim;
  const sw = txt(ctx, status, x1, Y + 26.5, { weight: 700, size: 10.8, fill: statusColor, align: 'right', spacing: 1.5 });
  ctx.beginPath();
  const sy = Y + 22.2;
  ctx.arc(x1 - sw - 10, sy, 3.1, 0, TAU);
  ctx.fillStyle = statusColor;
  ctx.globalAlpha = a * (0.55 + 0.45 * Math.sin(env.t * 5.2) ** 2);
  ctx.fill();
  ctx.globalAlpha = a;
  hairline(ctx, x0, x1, Y + 40, 0.18);

  // renderAt(t) 大时间
  txt(ctx, 'renderAt(t)', x0, Y + 62, { weight: 500, size: 12.4, fill: HUD.muted, spacing: 0.5 });
  const frameNo = Math.floor(env.t * 60);
  txt(ctx, 'f ' + pad(frameNo, 5), x1, Y + 62, { weight: 600, size: 12.0, fill: HUD.ivoryDim, align: 'right', spacing: 0.8 });
  const tstr = fmt(env.t, 2) + ' s';
  const tw = txt(ctx, tstr, x0 - 1, Y + 99, { weight: 700, size: 32, fill: HUD.ivory, spacing: 1.0 });
  txt(ctx, '@60fps', x1, Y + 99, { weight: 500, size: 12.2, fill: HUD.faint, align: 'right', spacing: 0.6 });

  // local 进度条
  const barY = Y + 118;
  const barW = x1 - x0;
  ctx.fillStyle = 'rgba(77,232,255,0.13)';
  ctx.fillRect(x0, barY, barW, 3);
  const lp = clamp(tl.local / 6, 0, 1);
  const barGrad = ctx.createLinearGradient(x0, 0, x0 + barW, 0);
  barGrad.addColorStop(0, '#2BB8D6');
  barGrad.addColorStop(1, '#9BF2FF');
  ctx.fillStyle = barGrad;
  ctx.fillRect(x0, barY, barW * lp, 3);
  for (let i = 0; i <= 6; i += 1) {
    const bx = x0 + (barW * i) / 6;
    ctx.fillStyle = 'rgba(7,19,28,0.9)';
    ctx.fillRect(bx - 0.5, barY - 1, 1.2, 5);
  }
  ctx.beginPath();
  ctx.arc(x0 + barW * lp, barY + 1.5, 3.6, 0, TAU);
  ctx.fillStyle = '#D9FCFF';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x0 + barW * lp, barY + 1.5, 7.2, 0, TAU);
  ctx.strokeStyle = 'rgba(77,232,255,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  txt(ctx, 'local ' + fmt(clamp(tl.local, 0, 6), 2) + ' / 6.00 s', x0, barY + 21, { weight: 500, size: 11.4, fill: HUD.muted });
  txt(ctx, tl.committed ? 'ACT III · COMMITTED' : tl.fillP > 0.001 ? 'ACT II · MATERIALIZING' : 'ACT I · WRITING', x1, barY + 21, { weight: 600, size: 10.4, fill: tl.committed ? HUD.cyanSoft : HUD.faint, align: 'right', spacing: 1.0 });
  hairline(ctx, x0, x1, Y + 160, 0.16);

  // KINEMATICS
  txt(ctx, 'KINEMATICS', x0, Y + 180, { weight: 700, size: 11.2, fill: HUD.cyanSoft, spacing: 1.9 });
  txt(ctx, 'env.pose → live', x1, Y + 180, { weight: 500, size: 10.6, fill: HUD.faint, align: 'right' });
  const crankA = mod(pose.crankAngle, TAU);
  const wheelA = mod(pose.wheelAngle, TAU);
  const legN = pose.pelican.legs.near;
  const legF = pose.pelican.legs.far;
  const thL = Math.hypot(legN.hock.x - legN.hip.x, legN.hock.y - legN.hip.y);
  const shL = Math.hypot(legN.ankle.x - legN.hock.x, legN.ankle.y - legN.hock.y);
  const residual = Math.max(legN.stretchError || 0, legF.stretchError || 0, legN.ikError || 0, legF.ikError || 0);
  const rows = [
    ['crank.angle', fmt(crankA, 3) + ' rad', true],
    ['wheel.angle', fmt(wheelA, 3) + ' rad', true],
    ['ω = v / R', fmt(WHEEL_OMEGA, 3) + ' rad/s', false],
    ['IK :: 110 + 132', fmt(thL, 1) + ' + ' + fmt(shL, 1), false],
    ['ik.residual', fmt(residual, 3) + ' px', false],
    ['bob', (pose.bob >= 0 ? '+' : '') + fmt(pose.bob, 2) + ' px', false],
  ];
  let ry = Y + 205;
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    txt(ctx, r[0], x0, ry, { weight: 500, size: 12.2, fill: 'rgba(154,196,214,0.84)' });
    txt(ctx, r[1], x1, ry, { weight: 600, size: 12.8, fill: i === 2 ? HUD.cyanSoft : HUD.ivory, align: 'right' });
    if (i < rows.length - 1) {
      ctx.save();
      ctx.setLineDash([1, 5]);
      ctx.beginPath();
      ctx.moveTo(x0, ry + 8.4); ctx.lineTo(x1, ry + 8.4);
      ctx.strokeStyle = 'rgba(124,206,230,0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
    ry += 25.4;
  }
  hairline(ctx, x0, x1, Y + 360, 0.16);

  // PARTS 清单
  txt(ctx, 'PARTS', x0, Y + 381, { weight: 700, size: 11.2, fill: HUD.cyanSoft, spacing: 1.9 });
  let doneCount = 0;
  for (const g of PART_GROUPS) if (groupProgress(tl, g) >= 0.999) doneCount += 1;
  txt(ctx, doneCount + ' / ' + PART_GROUPS.length + ' written', x1, Y + 381, { weight: 500, size: 10.8, fill: HUD.faint, align: 'right' });
  let py = Y + 405;
  for (let i = 0; i < PART_GROUPS.length; i += 1) {
    const g = PART_GROUPS[i];
    const p = clamp(groupProgress(tl, g), 0, 1);
    const cy = py - 4.2;
    if (p >= 0.999) {
      ctx.beginPath(); ctx.arc(x0 + 5, cy, 5.2, 0, TAU);
      ctx.fillStyle = 'rgba(77,232,255,0.92)'; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x0 + 2.2, cy + 0.1); ctx.lineTo(x0 + 4.4, cy + 2.4); ctx.lineTo(x0 + 8.0, cy - 2.4);
      ctx.strokeStyle = '#04121D'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
    } else if (p > 0.001) {
      ctx.beginPath(); ctx.arc(x0 + 5, cy, 4.3, 0, TAU);
      ctx.strokeStyle = 'rgba(77,232,255,0.22)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(x0 + 5, cy, 4.3, -Math.PI / 2, -Math.PI / 2 + TAU * p);
      ctx.strokeStyle = HUD.cyan; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(x0 + 5, cy, 3.0, 0, TAU);
      ctx.strokeStyle = 'rgba(124,164,186,0.44)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    const active = p > 0.001 && p < 0.999;
    txt(ctx, g.label, x0 + 20, py, { weight: active ? 700 : 500, size: 12.4, fill: active ? HUD.ivory : p >= 0.999 ? HUD.ivoryDim : 'rgba(133,160,178,0.66)' });
    const lw = measure(ctx, g.label, 500, 12.4, FONT_MONO, 0);
    txt(ctx, g.sub, x0 + 20 + lw + 7, py, { weight: 500, size: 10.2, fill: 'rgba(102,137,157,0.78)' });
    const pct = p >= 0.999 ? 100 : Math.floor(p * 100);
    txt(ctx, pct + '%', x1, py, { weight: 600, size: 11.2, fill: active ? HUD.amberSoft : p >= 0.999 ? 'rgba(110,218,238,0.5)' : 'rgba(133,160,178,0.6)', align: 'right' });
    py += 23.2;
  }
  // 底部提交徽标
  hairline(ctx, x0, x1, Y + H - 44, 0.16);
  ctx.save();
  if (tl.committed) {
    ctx.fillStyle = 'rgba(77,232,255,0.13)';
    ctx.beginPath(); traceRoundedRect(ctx, x0, Y + H - 33, x1 - x0, 22, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(77,232,255,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    txt(ctx, '✓  COMMITTED · 4.42s · 0 errors', x0 + 10, Y + H - 18, { weight: 700, size: 11.2, fill: HUD.cyanPale, spacing: 0.8 });
  } else {
    txt(ctx, '◌  file://benchmarks/021-pelican.svg', x0, Y + H - 18, { weight: 500, size: 10.8, fill: HUD.faint });
  }
  ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 右侧 SVG 源码面板
// ---------------------------------------------------------------------------

const CODE_X = 1004;
const CODE_Y = 54;
const CODE_W = 370;
const CODE_FONT = 12.2;
const CODE_LINE_H = 15.2;
const CODE_PAD_X = 16;
const CODE_NUM_W = 26;

export function drawCodePanel(ctx, env, tl) {
  const a = tl.uiAlpha;
  if (a <= 0.005) return;
  const n = CODE_LINES.length;
  const headerH = 36;
  const footerH = 28;
  const codeTop = CODE_Y + headerH + 10;
  const H = headerH + 10 + n * CODE_LINE_H + footerH + 6;
  ctx.save();
  ctx.globalAlpha = a;
  panel(ctx, CODE_X, CODE_Y, CODE_W, H, 14, 'rgba(4,11,21,0.74)', HUD.panelEdge);
  // 顶部高光
  const tl2 = ctx.createLinearGradient(CODE_X + 16, 0, CODE_X + CODE_W - 16, 0);
  tl2.addColorStop(0, 'rgba(255,198,107,0.0)');
  tl2.addColorStop(0.5, 'rgba(255,198,107,0.5)');
  tl2.addColorStop(1, 'rgba(255,198,107,0.0)');
  ctx.fillStyle = tl2;
  ctx.fillRect(CODE_X + 16, CODE_Y + 0.5, CODE_W - 32, 1.3);

  // 头部：文件图标 + tab + 状态
  ctx.save();
  ctx.translate(CODE_X + 20, CODE_Y + 18);
  ctx.beginPath();
  traceRoundedRect(ctx, -7, -8, 14, 16, 3);
  ctx.strokeStyle = HUD.cyanSoft; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-3.6, -1.5); ctx.lineTo(-1.4, 0.8); ctx.lineTo(-3.6, 3.1);
  ctx.moveTo(1.2, 0.8); ctx.lineTo(3.6, 0.8); ctx.moveTo(1.4, 3.1); ctx.lineTo(3.6, 3.1);
  ctx.strokeStyle = HUD.cyanSoft; ctx.lineWidth = 1.15; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
  txt(ctx, 'pelican.svg', CODE_X + 38, CODE_Y + 23.2, { weight: 700, size: 13.4, fill: HUD.ivory, spacing: 0.3 });
  const nw = measure(ctx, 'pelican.svg', 700, 13.4, FONT_MONO, 0.3);
  ctx.save();
  ctx.fillStyle = 'rgba(77,232,255,0.13)';
  ctx.beginPath(); traceRoundedRect(ctx, CODE_X + 45 + nw, CODE_Y + 11, 32, 15, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(77,232,255,0.3)'; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.restore();
  txt(ctx, 'SVG', CODE_X + 50 + nw, CODE_Y + 22.3, { weight: 700, size: 9.6, fill: HUD.cyanSoft, spacing: 1.0 });
  const st = codeState(tl.local);
  const doneTxt = st.done ? '✓ done' : '● typing';
  txt(ctx, doneTxt, CODE_X + CODE_W - 16, CODE_Y + 23.2, { weight: 600, size: 11.2, fill: st.done ? HUD.cyan : HUD.amberSoft, align: 'right', spacing: 0.4 });
  hairline(ctx, CODE_X + 1, CODE_X + CODE_W - 1, CODE_Y + headerH - 0.5, 0.17);

  // 代码行
  const codeX = CODE_X + CODE_PAD_X + CODE_NUM_W;
  ctx.save();
  setFont(ctx, 500, CODE_FONT, FONT_MONO, 0);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  for (let i = 0; i < n; i += 1) {
    const y = codeTop + i * CODE_LINE_H;
    const full = i < st.lineIndex;
    const active = i === st.lineIndex && !st.done;
    if (!full && !active) continue;
    if (active) {
      ctx.fillStyle = 'rgba(77,232,255,0.075)';
      ctx.beginPath(); traceRoundedRect(ctx, CODE_X + 4, y - 0.2, CODE_W - 8, CODE_LINE_H, 3.5); ctx.fill();
      ctx.fillStyle = HUD.cyan;
      ctx.fillRect(CODE_X + 1, y + 0.6, 2.2, CODE_LINE_H - 1.6);
    }
    // 行号
    ctx.font = '500 ' + CODE_FONT + 'px ' + FONT_MONO;
    ctx.textAlign = 'right';
    ctx.fillStyle = active ? 'rgba(143,237,255,0.95)' : 'rgba(94,130,154,0.5)';
    ctx.fillText(String(i + 1), CODE_X + CODE_PAD_X + CODE_NUM_W - 8, y + CODE_LINE_H / 2 + 0.6);
    // 词法着色
    ctx.textAlign = 'left';
    let budget = full ? Infinity : st.chars;
    let cx = codeX;
    const toks = TOKENIZED[i];
    for (let k = 0; k < toks.length && budget > 0; k += 1) {
      const tk = toks[k];
      const piece = tk.t.length <= budget ? tk.t : tk.t.slice(0, budget);
      ctx.fillStyle = tk.c;
      ctx.fillText(piece, cx, y + CODE_LINE_H / 2 + 0.6);
      cx += ctx.measureText(piece).width;
      budget -= piece.length;
    }
    if (active || (st.done && i === n - 1)) {
      const blink = st.done ? (Math.sin(env.t * 6.4) > -0.15 ? 1 : 0.25) : 1;
      ctx.globalAlpha = a * blink;
      ctx.fillStyle = HUD.cyanPale;
      ctx.fillRect(cx + 1.2, y + 1.5, 5.6, CODE_LINE_H - 3.2);
      ctx.globalAlpha = a;
    }
  }
  ctx.restore();

  // 底部状态栏
  const fy = CODE_Y + H - footerH - 6;
  hairline(ctx, CODE_X + 1, CODE_X + CODE_W - 1, fy, 0.17);
  const cx = st.done ? CODE_LINES.length : st.lineIndex + 1;
  const col = st.done ? 1 : st.chars + 1;
  txt(ctx, 'Ln ' + cx + ', Col ' + col, CODE_X + 16, fy + 18, { weight: 500, size: 10.8, fill: HUD.muted });
  txt(ctx, 'UTF-8  ·  SVG 1.1  ·  ' + Math.min(100, Math.round(st.p / 1 * 100)) + '%', CODE_X + CODE_W - 16, fy + 18, {
    weight: 500, size: 10.8, fill: st.done ? HUD.cyanSoft : HUD.faint, align: 'right',
  });
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 主角周围的实时坐标标注（由 screenPose 实时计算）
// ---------------------------------------------------------------------------

function leader(ctx, from, to, alpha) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = 'rgba(143,236,255,0.6)';
  ctx.lineWidth = 1.0;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(to.x, to.y, 5.6, 0, TAU);
  ctx.strokeStyle = 'rgba(143,236,255,0.55)';
  ctx.lineWidth = 1.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(to.x, to.y, 2.1, 0, TAU);
  ctx.fillStyle = '#BDF8FF'; ctx.fill();
  ctx.restore();
}

export function drawAnnotations(ctx, env, tl, pose) {
  const a = tl.labelsAlpha;
  if (a <= 0.01) return;
  const t = env.t;
  const p = pose.pelican;
  const labels = [
    { name: 'torso.back', value: fmt(p.torso.back.x, 1) + ', ' + fmt(p.torso.back.y, 1), x: 118, y: 248, anchor: p.torso.back, side: 'left', ph: 0.2 },
    { name: 'tail[2].tip', value: fmt(p.tailFeathers[2].tip.x, 1) + ', ' + fmt(p.tailFeathers[2].tip.y, 1), x: 14, y: 566, anchor: p.tailFeathers[2].tip, side: 'left', ph: 1.7 },
    { name: 'wheel.angle', value: fmt(mod(pose.wheelAngle, TAU), 3) + ' rad', x: 4, y: 684, anchor: { x: pose.bike.rearHub.x - pose.bike.wheels.rear.radius, y: pose.bike.rearHub.y }, side: 'left', ph: 3.1 },
    { name: 'upperBeak.tip', value: fmt(p.upperBeak.tip.x, 1) + ', ' + fmt(p.upperBeak.tip.y, 1), x: 888, y: 276, anchor: p.upperBeak.tip, side: 'right', ph: 0.9 },
    { name: 'pouch.bottom', value: fmt(p.pouch.bottom.x, 1) + ', ' + fmt(p.pouch.bottom.y, 1), x: 882, y: 452, anchor: p.pouch.bottom, side: 'right', ph: 2.4 },
    { name: 'frontHub', value: fmt(pose.bike.frontHub.x, 1) + ', ' + fmt(pose.bike.frontHub.y, 1), x: 892, y: 634, anchor: pose.bike.frontHub, side: 'right', ph: 4.0 },
  ];
  ctx.save();
  ctx.globalAlpha = a;
  for (const L of labels) {
    const fy = Math.sin(t * 1.25 + L.ph) * 2.4;
    const y = L.y + fy;
    const nw = measure(ctx, L.name, 600, 11.6, FONT_MONO, 0.5);
    const vw = measure(ctx, L.value, 600, 15.0, FONT_MONO, 0.3);
    const w = Math.max(nw + 12, vw);
    const left = L.x;
    const top = y;
    // 标签：小方点 + 名称 + 数值
    ctx.fillStyle = HUD.cyan;
    ctx.fillRect(left, top + 0.8, 4.5, 4.5);
    txt(ctx, L.name, left + 10, top + 6, { weight: 600, size: 11.6, fill: 'rgba(143,230,248,0.92)', spacing: 0.5 });
    txt(ctx, L.value, left, top + 25.6, { weight: 600, size: 15.0, fill: 'rgba(244,244,236,0.94)', spacing: 0.3 });
    // 下划线
    ctx.fillStyle = 'rgba(143,236,255,0.3)';
    ctx.fillRect(left, top + 30.4, w, 1);
    // 引线
    const from = L.side === 'left'
      ? { x: left + w + 10, y: top + 15 }
      : { x: left - 10, y: top + 15 };
    leader(ctx, from, L.anchor, 1);
  }
  ctx.restore();
}

// 锚点题注（始终跟随 ground anchor）
export function drawAnchorTag(ctx, env, tl) {
  const a = tl.uiAlpha;
  if (a <= 0.005) return;
  const t = env.t;
  ctx.save();
  ctx.globalAlpha = a * (0.75 + 0.25 * Math.sin(t * 2.4) ** 2);
  const label = 'anchor (500, 842)';
  const w = measure(ctx, label, 600, 11.8, FONT_MONO, 0.6);
  const x = 500 - w / 2 - 10;
  const y = 884;
  ctx.fillStyle = 'rgba(5,14,24,0.62)';
  ctx.beginPath(); traceRoundedRect(ctx, x - 8, y - 12, w + 36, 20, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(77,232,255,0.26)'; ctx.lineWidth = 1; ctx.stroke();
  txt(ctx, label, x + 13, y + 2.6, { weight: 600, size: 11.8, fill: 'rgba(190,247,255,0.93)', spacing: 0.6 });
  ctx.beginPath();
  ctx.moveTo(500, y - 12);
  ctx.lineTo(500, 851);
  ctx.strokeStyle = 'rgba(143,236,255,0.45)'; ctx.lineWidth = 1; ctx.setLineDash([2, 4]); ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 底部「人类基准测试」题注
// ---------------------------------------------------------------------------

export function drawCaption(ctx, env, tl) {
  const a = tl.uiAlpha;
  if (a <= 0.005) return;
  ctx.save();
  ctx.globalAlpha = a * (0.86 + 0.14 * smoothstep(COMMIT_LOCAL - 0.3, COMMIT_LOCAL + 0.15, tl.local));
  const zh = '人类基准测试：鹈鹕骑自行车';
  const en = 'HUMAN BENCHMARK  ·  1 / 1 PASSED';
  const zw = measure(ctx, zh, 600, 14.6, FONT_ZH_SANS, 1.0);
  const ew = measure(ctx, en, 600, 9.8, FONT_MONO, 1.3);
  // 两行窄版题注：总宽约 263，居中于 x=500 → 右侧 ≤ 632，local=5.5 的舞台 clip（648.15）不会裁到
  const inner = Math.max(23 + 8 + zw, ew);
  const total = inner + 28;
  const x = 500 - total / 2;
  const y = 904;
  const h = 40;
  ctx.fillStyle = 'rgba(4,12,22,0.76)';
  ctx.beginPath(); traceRoundedRect(ctx, x, y, total, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(77,232,255,0.22)'; ctx.lineWidth = 1; ctx.stroke();
  // 第一行：对勾圆章 + 中文题注（整体居中）
  const line1W = 23 + 8 + zw;
  const lx = 500 - line1W / 2;
  const cy = y + 15;
  ctx.beginPath(); ctx.arc(lx + 10.5, cy, 8.0, 0, TAU);
  ctx.fillStyle = tl.committed ? 'rgba(77,232,255,0.9)' : 'rgba(77,232,255,0.25)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(lx + 6.9, cy + 0.4); ctx.lineTo(lx + 9.6, cy + 3.2); ctx.lineTo(lx + 14.4, cy - 2.7);
  ctx.strokeStyle = tl.committed ? '#04121D' : 'rgba(220,250,255,0.85)'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
  txt(ctx, zh, lx + 31, y + 19.4, { weight: 600, size: 14.6, font: FONT_ZH_SANS, fill: HUD.ivory, spacing: 1.0 });
  // 第二行：英文小字（居中）
  txt(ctx, en, 500, y + 34.6, { weight: 600, size: 9.8, fill: tl.committed ? HUD.cyanSoft : HUD.muted, align: 'center', spacing: 1.3 });
  ctx.restore();
}