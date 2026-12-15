#!/usr/bin/env node
// 核心骨架数值验收：确定性、IK、无打滑、起伏、位移去重与绘制冒烟。
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TAU = Math.PI * 2;
const EPS = 1e-9;

const HELP = [
  '用法：node tools/validate.mjs [--verbose]',
  '',
  '纯 Node 导入 src/rig/index.js，验证：',
  '  · 同 t 深度确定性、跨实例一致与相互独立',
  '  · 全部姿势数值有限、必需结构与 16 根辐条',
  '  · 曲柄 1 s 周期、双踏板相差 π、踏板水平且半径正确',
  '  · 车轮角增量 = ω·Δt、ω = SCROLL_SPEED / WHEEL_RADIUS、轮胎贴地',
  '  · 车身非零微起伏（约 ±0.5～1.6 px）且周期 1 s',
  '  · 双腿 IK 两段骨长误差 < 0.5 px、落点与踏板接触点一致、飞节朝后',
  '  · setPoseShiftX 的共享引用去重、补零、累加与恢复',
  '  · src 内渲染路径不使用 Math.random / Date.now / performance.now',
  '  · drawCoreScene 在模拟 Canvas 上无异常、无非有限参数且指令可复现'
].join('\n');

const options = { verbose: false, help: false };
for (const arg of process.argv.slice(2)) {
  if (arg === '--verbose' || arg === '-v') options.verbose = true;
  else if (arg === '--help' || arg === '-h') options.help = true;
  else { console.error('未知参数：' + arg + '（使用 --help 查看用法）'); process.exit(1); }
}
if (options.help) {
  console.log(HELP);
  process.exit(0);
}

// ───────────────────────── 结果记录 ─────────────────────────
const results = [];
let currentSection = '总览';
const sectionTitles = [];
function section(title) {
  currentSection = title;
  sectionTitles.push(title);
  console.log('\n' + title);
}
function check(label, condition, detail = '') {
  const ok = Boolean(condition);
  results.push({ section: currentSection, label, ok, detail: String(detail) });
  console.log((ok ? '  \u2713 ' : '  \u2717 ') + label + (detail ? '  \u2014 ' + detail : ''));
  return ok;
}
function info(text) {
  if (options.verbose) console.log('    · ' + text);
}
function summarizeAndExit(code = 0) {
  const failed = results.filter((item) => !item.ok);
  console.log('\n' + '\u2500'.repeat(64));
  if (failed.length === 0) {
    console.log('全部通过：' + results.length + ' 项检查');
  } else {
    console.log('未通过 ' + failed.length + ' / ' + results.length + ' 项：');
    for (const item of failed) console.log('  \u2717 [' + item.section + '] ' + item.label + (item.detail ? '  \u2014 ' + item.detail : ''));
  }
  process.exit(failed.length === 0 ? code : 1);
}

// ───────────────────────── 通用辅助 ─────────────────────────
function angleDiff(a, b) {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function getAt(object, dotted) {
  let cursor = object;
  for (const key of dotted.split('.')) {
    if (cursor === null || cursor === undefined) return undefined;
    cursor = cursor[key];
  }
  return cursor;
}
function resolvePath(root, pathText) {
  const parts = pathText.replace(/^pose\.?/, '').split('.').filter(Boolean);
  let cursor = root;
  for (const part of parts) {
    const match = /^([^\[]+)((?:\[\d+\])*)$/.exec(part);
    if (!match) return undefined;
    cursor = cursor?.[match[1]];
    for (const indexText of match[2].match(/\d+/g) || []) cursor = cursor?.[Number(indexText)];
  }
  return cursor;
}
function isPointLike(value) {
  return Boolean(value) && typeof value === 'object' && typeof value.x === 'number' && typeof value.y === 'number';
}
function fmt(value, digits = 3) {
  return Number.isFinite(value) ? value.toFixed(digits) : String(value);
}

function walkNumbers(value, visit, pathText = 'pose', seen = new WeakSet()) {
  if (value === null || value === undefined) return;
  if (typeof value === 'number') { visit(pathText, value); return; }
  if (typeof value !== 'object') return;
  if (seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index += 1) walkNumbers(value[index], visit, pathText + '[' + index + ']', seen);
    return;
  }
  for (const key of Object.keys(value)) walkNumbers(value[key], visit, pathText + '.' + key, seen);
}

// 所有带数值 x/y 的对象都视为点；同时收集其余标量用于核对“不修改角度/标量”。
function collectPointsAndScalars(pose) {
  const pointMap = new Map();
  const scalars = [];
  // 只对当前递归链去重以防止环；共享容器按其每条路径展开，使同一引用点出现在多个字段下。
  const active = new WeakSet();
  function visit(value, pathText) {
    if (value === null || value === undefined) return;
    if (typeof value !== 'object') {
      if (typeof value !== 'function') scalars.push({ path: pathText, value });
      return;
    }
    if (isPointLike(value)) {
      let entry = pointMap.get(value);
      if (!entry) {
        entry = { ref: value, x: value.x, y: value.y, paths: [] };
        pointMap.set(value, entry);
      }
      entry.paths.push(pathText);
      return;
    }
    if (active.has(value)) return;
    active.add(value);
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index += 1) visit(value[index], pathText + '[' + index + ']');
    } else {
      for (const key of Object.keys(value)) visit(value[key], pathText ? pathText + '.' + key : key);
    }
    active.delete(value);
  }
  visit(pose, 'pose');
  return { points: [...pointMap.values()], scalars };
}

// ───────────────────────── 源码静态扫描 ─────────────────────────
async function listSourceFiles(directory) {
  const found = [];
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...await listSourceFiles(full));
    else if (entry.isFile() && /\.(?:js|mjs|cjs)$/.test(entry.name)) found.push(full);
  }
  return found.sort();
}

// 去掉注释但保留字符串与换行，避免说明文字误报而真实调用仍能被发现。
function stripComments(source) {
  let out = '';
  let index = 0;
  let mode = 'code';
  let quote = '';
  while (index < source.length) {
    const character = source[index];
    const next = source[index + 1];
    if (mode === 'code') {
      if (character === '/' && next === '/') { mode = 'line'; out += '  '; index += 2; continue; }
      if (character === '/' && next === '*') { mode = 'block'; out += '  '; index += 2; continue; }
      if (character === '"' || character === "'" || character === '\x60') { mode = 'string'; quote = character; out += character; index += 1; continue; }
      out += character;
      index += 1;
      continue;
    }
    if (mode === 'line') {
      if (character === '\n') { mode = 'code'; out += '\n'; } else out += ' ';
      index += 1;
      continue;
    }
    if (mode === 'block') {
      if (character === '*' && next === '/') { mode = 'code'; out += '  '; index += 2; continue; }
      out += character === '\n' ? '\n' : ' ';
      index += 1;
      continue;
    }
    // string 模式
    out += character;
    if (character === '\\') { out += next ?? ''; index += 2; continue; }
    if (character === quote) mode = 'code';
    index += 1;
  }
  return out;
}

// ───────────────────────── 模拟 Canvas 2D ─────────────────────────
function createMockContext() {
  const ops = [];
  const violations = [];
  const state = {
    globalAlpha: 1,
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    lineDashOffset: 0,
    shadowBlur: 0,
    shadowColor: 'rgba(0, 0, 0, 0)',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    font: '10px sans-serif',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    direction: 'inherit',
    filter: 'none',
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'low',
    globalCompositeOperation: 'source-over',
    strokeStyle: '#000000',
    fillStyle: '#000000',
    letterSpacing: '0px',
    wordSpacing: '0px',
    fontKerning: 'auto',
    fontStretch: 'normal',
    fontVariantCaps: 'normal',
    textRendering: 'auto'
  };
  let stack = [];
  let gradientCounter = 0;
  let patternCounter = 0;

  function label(value) {
    if (value === null) return 'null';
    if (value === undefined) return 'undefined';
    if (typeof value === 'number') return Object.is(value, -0) ? '-0' : String(value);
    if (typeof value === 'string') return JSON.stringify(value);
    if (typeof value === 'boolean') return String(value);
    if (typeof value === 'function') return 'fn';
    if (typeof value === 'object') {
      if (value.__mockGradient) return 'gradient#' + value.__mockGradient;
      if (value.__mockPattern) return 'pattern#' + value.__mockPattern;
      return '[object]';
    }
    return String(value);
  }
  function screenNumbers(where, args) {
    for (const arg of args) {
      if (typeof arg === 'number') {
        if (!Number.isFinite(arg)) violations.push(where + ' 收到非有限数值：' + String(arg));
      } else if (Array.isArray(arg)) {
        for (const item of arg) if (typeof item === 'number' && !Number.isFinite(item)) violations.push(where + ' 数组含非有限数值：' + String(item));
      }
    }
  }
  function record(name, args) {
    screenNumbers(name, args);
    ops.push([name, args.map(label)]);
  }
  function makeGradient(kind, args) {
    record(kind, args);
    gradientCounter += 1;
    const id = gradientCounter;
    return {
      __mockGradient: id,
      addColorStop(offset, color) {
        if (typeof offset !== 'number' || !Number.isFinite(offset)) violations.push('addColorStop 偏移非有限：' + String(offset));
        else if (offset < 0 || offset > 1) violations.push('addColorStop 偏移越界：' + String(offset));
        ops.push(['addColorStop', ['gradient#' + id, label(offset), label(color)]]);
      }
    };
  }

  const methods = {
    save() { stack.push({ ...state }); ops.push(['save', []]); },
    restore() { if (stack.length > 0) { const restored = stack.pop(); for (const key of Object.keys(state)) delete state[key]; Object.assign(state, restored); } ops.push(['restore', []]); },
    reset() { stack = []; },
    createLinearGradient(...args) { return makeGradient('createLinearGradient', args); },
    createRadialGradient(...args) { return makeGradient('createRadialGradient', args); },
    createConicGradient(...args) { return makeGradient('createConicGradient', args); },
    createPattern(...args) {
      record('createPattern', args);
      patternCounter += 1;
      return { __mockPattern: patternCounter, setTransform() {} };
    },
    measureText(text) {
      record('measureText', [String(text)]);
      const width = String(text).length * 7;
      return { width, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width, fontBoundingBoxAscent: 10, fontBoundingBoxDescent: 3, emHeightAscent: 8, emHeightDescent: 2, alphabeticBaseline: 0, hangingBaseline: 8, ideographicBaseline: -2 };
    },
    getLineDash() { return []; },
    getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; },
    getImageData(...args) { record('getImageData', args); return { data: new Uint8ClampedArray(4), width: 1, height: 1 }; },
    createImageData(...args) { record('createImageData', args); return { data: new Uint8ClampedArray(4), width: 1, height: 1 }; },
    getContextAttributes() { return { alpha: true, desynchronized: false, colorSpace: 'srgb', willReadFrequently: false }; },
    isPointInPath() { return false; },
    isPointInStroke() { return false; }
  };

  const proxy = new Proxy({}, {
    get(_target, prop) {
      if (prop === '__ops') return { ops, violations };
      if (prop === 'canvas') return { width: 1920, height: 1080 };
      if (prop === 'then' || prop === 'toJSON' || prop === 'constructor' || typeof prop === 'symbol') return undefined;
      if (Object.prototype.hasOwnProperty.call(methods, prop)) return methods[prop];
      if (Object.prototype.hasOwnProperty.call(state, prop)) return state[prop];
      return (...args) => record(String(prop), args);
    },
    set(_target, prop, value) {
      if (prop === 'canvas') return true;
      if (typeof value === 'number') {
        if (!Number.isFinite(value)) violations.push('set ' + String(prop) + ' 为非有限数值：' + String(value));
        if (prop === 'globalAlpha' && (value < 0 || value > 1)) violations.push('globalAlpha 越界：' + String(value));
        if (prop === 'lineWidth' && !(value > 0)) violations.push('lineWidth 非正：' + String(value));
      }
      state[prop] = value;
      ops.push(['#' + String(prop), [label(value)]]);
      return true;
    },
    has() { return true; }
  });
  return proxy;
}

// ───────────────────────── 主流程 ─────────────────────────
console.log('鹈鹕 × 自行车 · 核心骨架数值验收');
console.log('工作目录：' + ROOT);

let namespace;
try {
  namespace = await import(pathToFileURL(path.join(ROOT, 'src', 'rig', 'index.js')).href + '?validate=1');
} catch (error) {
  console.error('\n无法导入 src/rig/index.js：' + (error && error.stack ? error.stack : error));
  console.error('请确认 src/rig/index.js 已就绪并导出 createRig、RIG、SCROLL_SPEED、drawCoreScene。');
  process.exit(1);
}

section('一、模块导出与契约常量');
const { createRig, RIG, SCROLL_SPEED, drawCoreScene } = namespace;
check('导出 createRig()', typeof createRig === 'function');
check('导出 drawCoreScene(ctx, pose, options)', typeof drawCoreScene === 'function');
check('导出 RIG 常量对象', Boolean(RIG) && typeof RIG === 'object');
check('导出 SCROLL_SPEED 数值', Number.isFinite(SCROLL_SPEED), 'SCROLL_SPEED = ' + fmt(SCROLL_SPEED, 4));
if (typeof createRig !== 'function' || !RIG || typeof RIG !== 'object' || typeof drawCoreScene !== 'function') {
  summarizeAndExit(1);
}

const rig = createRig();
check('createRig() 返回含 computePose/setPoseShiftX/getPose 的实例', Boolean(rig) && typeof rig.computePose === 'function' && typeof rig.setPoseShiftX === 'function' && typeof rig.getPose === 'function');
if (!rig || typeof rig.computePose !== 'function' || typeof rig.setPoseShiftX !== 'function' || typeof rig.getPose !== 'function') {
  summarizeAndExit(1);
}
check('RIG.anchor = (500, 842) 且 groundY = 842', Boolean(RIG.anchor) && RIG.anchor.x === 500 && RIG.anchor.y === 842 && RIG.groundY === 842, 'anchor=(' + RIG.anchor?.x + ', ' + RIG.anchor?.y + ') · groundY=' + RIG.groundY);
check('RIG.wheelRadius / crankRadius 为正数', RIG.wheelRadius > 0 && RIG.crankRadius > 0, 'wheelRadius=' + RIG.wheelRadius + ' · crankRadius=' + RIG.crankRadius + ' · wheelbase=' + RIG.wheelbase);
check('RIG.legs 给出大腿、跗跖骨长度与踝偏移', Boolean(RIG.legs) && RIG.legs.thigh > 0 && RIG.legs.shank > 0 && Number.isFinite(RIG.legs.ankleOffsetX) && Number.isFinite(RIG.legs.ankleOffsetY), 'thigh=' + RIG.legs?.thigh + ' · shank=' + RIG.legs?.shank + ' · ankleOffset=(' + RIG.legs?.ankleOffsetX + ', ' + RIG.legs?.ankleOffsetY + ')');
check('RIG.bobAmplitude 与 bobPeriod 已声明', RIG.bobAmplitude > 0 && Number.isFinite(RIG.bobPeriod), 'bobAmplitude=' + RIG.bobAmplitude + ' · bobPeriod=' + RIG.bobPeriod);
check('SCROLL_SPEED ≈ PANEL_WIDTH / 6（1777.78 / 6）', Math.abs(SCROLL_SPEED - 1777.78 / 6) < 0.01, 'SCROLL_SPEED = ' + fmt(SCROLL_SPEED, 4) + ' 逻辑 px/s');
check('RIG.wheelAngularSpeed = SCROLL_SPEED / wheelRadius', Math.abs(RIG.wheelAngularSpeed - SCROLL_SPEED / RIG.wheelRadius) < 1e-12, 'ω = ' + fmt(RIG.wheelAngularSpeed, 6) + ' rad/s');
if (Number.isFinite(namespace.PANEL_WIDTH)) check('PANEL_WIDTH = 1777.78', Math.abs(namespace.PANEL_WIDTH - 1777.78) < 1e-9, 'PANEL_WIDTH = ' + namespace.PANEL_WIDTH);
if (Number.isFinite(namespace.WHEEL_RADIUS)) check('WHEEL_RADIUS 与 RIG.wheelRadius 一致', namespace.WHEEL_RADIUS === RIG.wheelRadius, String(namespace.WHEEL_RADIUS));
if (typeof namespace.drawDebugOverlay === 'function') info('另导出 drawDebugOverlay');
if (typeof namespace.solveTwoBoneIK === 'function') info('另导出 solveTwoBoneIK');

section('二、确定性源码静态扫描');
const sourceFiles = await listSourceFiles(path.join(ROOT, 'src'));
const forbiddenPatterns = [
  { name: 'Math.random', regex: /\bMath\s*\.\s*random\b/g },
  { name: 'Date.now', regex: /\bDate\s*\.\s*now\b/g },
  { name: 'performance.now', regex: /\bperformance\s*\.\s*now\b/g },
  { name: 'new Date', regex: /\bnew\s+Date\b/g },
  { name: 'crypto.randomUUID', regex: /\bcrypto\s*\.\s*randomUUID\b/g },
  { name: 'crypto.getRandomValues', regex: /\bcrypto\s*\.\s*getRandomValues\b/g }
];
const forbiddenHits = [];
for (const file of sourceFiles) {
  const raw = await readFile(file, 'utf8');
  const code = stripComments(raw);
  const lines = code.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    for (const pattern of forbiddenPatterns) {
      pattern.regex.lastIndex = 0;
      if (pattern.regex.test(lines[index])) {
        forbiddenHits.push(path.relative(ROOT, file).replaceAll('\\', '/') + ':' + (index + 1) + ' [' + pattern.name + '] ' + lines[index].trim().slice(0, 120));
      }
    }
  }
}
check('src/ 渲染代码未使用 Math.random、Date.now、performance.now 等非确定性 API', forbiddenHits.length === 0, forbiddenHits.length === 0 ? '已扫描 ' + sourceFiles.length + ' 个 JS 文件（忽略注释）' : forbiddenHits.join(' | '));

section('三、姿势确定性');
const rigA = createRig();
const rigB = createRig();
const detTimes = [0, 1 / 60, 0.125, 0.25, 1 / 3, 0.5, 0.625, 0.75, 0.99, 1, 1.25, 2.5, 3.75, 5.99, 6, 7.5];
const sameMismatch = [];
const freshMismatch = [];
for (const t of detTimes) {
  const first = rigA.computePose(t);
  const second = rigA.computePose(t);
  if (!isDeepStrictEqual(first, second)) sameMismatch.push(t);
  const fresh = rigB.computePose(t);
  if (!isDeepStrictEqual(first, fresh)) freshMismatch.push(t);
}
check('同 t 连续两次 computePose 深度相等', sameMismatch.length === 0, sameMismatch.length ? '不一致 t = ' + sameMismatch.join(', ') : detTimes.length + ' 个时刻逐值相等');
check('两个独立 rig 实例在相同 t 深度相等', freshMismatch.length === 0, freshMismatch.length ? '不一致 t = ' + freshMismatch.join(', ') : '无实例间隐藏状态');
const interleavedA = rigA.computePose(0.375);
rigA.computePose(0.8);
const interleavedB = rigA.computePose(0.375);
check('穿插计算其他 t 后回到同一 t 深度相等', isDeepStrictEqual(interleavedA, interleavedB));
const mutatedTimes = [];
for (const t of [0.25, 0.5, 1.25]) {
  const held = rigA.computePose(t);
  const snapshot = JSON.stringify(held);
  rigA.computePose(t + 0.33);
  if (JSON.stringify(held) !== snapshot) mutatedTimes.push(t);
}
check('后续 computePose 不改写先前返回的 pose', mutatedTimes.length === 0, mutatedTimes.length ? '被改写 t = ' + mutatedTimes.join(', ') : '姿势实例互不共享可变状态');
const recentPose = rigA.computePose(0.625);
check('getPose() 返回最近计算的姿势', isDeepStrictEqual(rigA.getPose(), recentPose), rigA.getPose() === recentPose ? '同一引用' : '内容相等');

section('四、姿势结构与数值有限性');
const denseT = Array.from({ length: 241 }, (_, index) => index / 240);
const denseT2 = Array.from({ length: 481 }, (_, index) => (index / 240));
const requiredPaths = [
  't', 'crankAngle', 'wheelAngle', 'bob', 'groundY', 'anchor',
  'bike.rearWheel.center', 'bike.frontWheel.center', 'bike.rearWheel.spokes', 'bike.frontWheel.spokes',
  'bike.frame.bb', 'bike.frame.seatCluster', 'bike.frame.seatPostTop', 'bike.frame.headTop', 'bike.frame.headBottom',
  'bike.frame.topTube', 'bike.frame.downTube', 'bike.frame.seatTube', 'bike.frame.headTube', 'bike.frame.chainStay', 'bike.frame.seatStay', 'bike.frame.fork', 'bike.frame.stem',
  'bike.saddle.center', 'bike.handlebar.nearGrip', 'bike.handlebar.farGrip', 'bike.handlebar.points',
  'bike.chainring.center', 'bike.chainring.radius', 'bike.cog.center', 'bike.cog.radius', 'bike.chain.top.a', 'bike.chain.top.b', 'bike.chain.bottom.a', 'bike.chain.bottom.b', 'bike.chain.loop',
  'bike.crank.near', 'bike.crank.far',
  'crank.near.armStart', 'crank.near.armEnd', 'crank.near.pedal.center', 'crank.near.pedal.contact', 'crank.near.pedal.top', 'crank.near.pedal.bottom', 'crank.near.pedal.left', 'crank.near.pedal.right',
  'crank.far.armStart', 'crank.far.armEnd', 'crank.far.pedal.center', 'crank.far.pedal.contact', 'crank.far.pedal.top', 'crank.far.pedal.bottom', 'crank.far.pedal.left', 'crank.far.pedal.right',
  'pelican.hipNear', 'pelican.hipFar', 'pelican.hockNear', 'pelican.hockFar', 'pelican.ankleNear', 'pelican.ankleFar', 'pelican.footNear', 'pelican.footFar',
  'pelican.legs.near', 'pelican.legs.far', 'pelican.feet.near', 'pelican.feet.far',
  'pelican.footNear.ankle', 'pelican.footNear.contact', 'pelican.footNear.heel', 'pelican.footNear.sole', 'pelican.footNear.toe', 'pelican.footNear.instep', 'pelican.footNear.web', 'pelican.footNear.toes',
  'pelican.footFar.ankle', 'pelican.footFar.contact', 'pelican.footFar.heel', 'pelican.footFar.sole', 'pelican.footFar.toe', 'pelican.footFar.instep', 'pelican.footFar.web', 'pelican.footFar.toes',
  'pelican.pelvis', 'pelican.torso.center', 'pelican.torso.outline', 'pelican.neck.base', 'pelican.neck.head', 'pelican.neck.points', 'pelican.head.center',
  'pelican.eyes.near.center', 'pelican.eyes.far.center', 'pelican.eye.center', 'pelican.eye.radius',
  'pelican.beak.upperBase', 'pelican.beak.upperTip', 'pelican.beak.lowerBase', 'pelican.beak.lowerTip', 'pelican.beak.hookTip',
  'pelican.upperBeak', 'pelican.lowerBeak', 'pelican.pouch.bottom', 'pelican.pouch.outline', 'pelican.crest', 'pelican.tailFeathers',
  'pelican.wings.near.shoulder', 'pelican.wings.near.elbow', 'pelican.wings.near.wrist', 'pelican.wings.near.hand', 'pelican.wings.near.grip',
  'pelican.wings.far.shoulder', 'pelican.wings.far.elbow', 'pelican.wings.far.wrist', 'pelican.wings.far.hand', 'pelican.wings.far.grip'
];
const basePose = rig.computePose(0);
const missingPaths = requiredPaths.filter((pathText) => getAt(basePose, pathText) === undefined);
check('pose 包含契约要求的全部关键结构', missingPaths.length === 0, missingPaths.length ? '缺少：' + missingPaths.join(', ') : requiredPaths.length + ' 个字段或点');
const p0 = basePose.pelican;
const spokeCountCheck = basePose.bike.rearWheel.spokes.length === 16 && basePose.bike.frontWheel.spokes.length === 16;
check('前后轮各有 16 根辐条', spokeCountCheck, 'rear=' + basePose.bike.rearWheel.spokes.length + ' · front=' + basePose.bike.frontWheel.spokes.length);
const aliasesOk = p0.hipNear === p0.legs.near.hip && p0.hockNear === p0.legs.near.hock && p0.ankleNear === p0.legs.near.ankle
  && p0.footNear === p0.legs.near.foot && p0.footNear === p0.feet.near
  && p0.hipFar === p0.legs.far.hip && p0.hockFar === p0.legs.far.hock && p0.ankleFar === p0.legs.far.ankle
  && p0.footFar === p0.legs.far.foot && p0.footFar === p0.feet.far
  && basePose.crank === basePose.bike.crank && basePose.crank.near === basePose.bike.nearCrank;
check('pelican 别名、legs/feet 与 crank 共享引用保持一致', aliasesOk);
const arrayLengthsOk = p0.crest.length > 0 && p0.tailFeathers.length > 0 && p0.pouch.outline.length > 4 && p0.neck.points.length > 4
  && basePose.bike.chain.loop.length > 8 && basePose.bike.handlebar.points.length >= 3 && p0.footNear.toes.length >= 3;
check('冠羽、尾羽、喉囊、链条与蹼趾等动态结构非空', arrayLengthsOk, '冠羽 ' + p0.crest.length + ' · 尾羽 ' + p0.tailFeathers.length + ' · 喉囊轮廓 ' + p0.pouch.outline.length + ' · 链条 ' + basePose.bike.chain.loop.length + ' · 蹼趾 ' + p0.footNear.toes.length);

let finiteViolations = [];
let sampledNumbers = 0;
let sampledPoses = 0;
for (const t of denseT2) {
  let poseAtT;
  try {
    poseAtT = rig.computePose(t);
  } catch (error) {
    finiteViolations.push('t=' + t + ' 抛出异常：' + (error && error.message));
    if (finiteViolations.length > 8) break;
    continue;
  }
  sampledPoses += 1;
  walkNumbers(poseAtT, (pathText, value) => {
    sampledNumbers += 1;
    if (!Number.isFinite(value) && finiteViolations.length <= 12) finiteViolations.push('t=' + fmt(t, 4) + ' ' + pathText + '=' + String(value));
  });
}
check('全部采样姿势数值有限（无 NaN / Infinity）', finiteViolations.length === 0, finiteViolations.length ? finiteViolations.join(' ; ') : sampledPoses + ' 个时刻 · ' + sampledNumbers + ' 个数值');
let timeMetaOk = true;
let timeMetaDetail = '';
for (const t of [0, 0.25, 1.5, 3.7, 6]) {
  const poseAtT = rig.computePose(t);
  if (poseAtT.t !== t || poseAtT.groundY !== RIG.groundY || !poseAtT.anchor || poseAtT.anchor.x !== 500 || poseAtT.anchor.y !== 842) {
    timeMetaOk = false;
    timeMetaDetail = 't=' + t + ' → pose.t=' + poseAtT.t + ', groundY=' + poseAtT.groundY;
  }
}
check('pose.t 与请求时间一致，groundY 与锚点固定', timeMetaOk, timeMetaDetail || 'groundY=842 · anchor=(500, 842)');

section('五、曲柄、踏板与 1 s 周期');
const crankOffset = Number.isFinite(RIG.crankOffset) ? RIG.crankOffset : angleDiff(rig.computePose(0).crankAngle, 0);
let crankFormulaErr = 0;
let nearAngleErr = 0;
let phaseErr = 0;
let pedalVectorErr = 0;
let crankRadiusErr = 0;
let armEndErr = 0;
let armStartErr = 0;
let pedalLevelErr = 0;
let pedalWidthErr = 0;
let pedalThicknessErr = 0;
let pedalTopErr = 0;
let pedalContactOffsetErr = 0;
let pedalAngleErr = 0;
for (const t of denseT) {
  const poseAtT = rig.computePose(t);
  crankFormulaErr = Math.max(crankFormulaErr, Math.abs(angleDiff(poseAtT.crankAngle, TAU * t + crankOffset)));
  nearAngleErr = Math.max(nearAngleErr, Math.abs(angleDiff(poseAtT.crank.near.angle, poseAtT.crankAngle)));
  phaseErr = Math.max(phaseErr, Math.abs(angleDiff(poseAtT.crank.far.angle - poseAtT.crank.near.angle, Math.PI)));
  const near = poseAtT.crank.near;
  const far = poseAtT.crank.far;
  crankRadiusErr = Math.max(crankRadiusErr, Math.abs(distance(near.armStart, near.armEnd) - RIG.crankRadius), Math.abs(distance(far.armStart, far.armEnd) - RIG.crankRadius));
  armEndErr = Math.max(armEndErr, distance(near.armEnd, near.pedal.center), distance(far.armEnd, far.pedal.center));
  armStartErr = Math.max(armStartErr, distance(near.armStart, poseAtT.bike.frame.bb), distance(far.armStart, poseAtT.bike.frame.bb));
  pedalVectorErr = Math.max(pedalVectorErr, distance(far.pedal.center, { x: 2 * near.armStart.x - near.pedal.center.x, y: 2 * near.armStart.y - near.pedal.center.y }));
  for (const side of [near, far]) {
    const pedal = side.pedal;
    pedalLevelErr = Math.max(pedalLevelErr, Math.abs(pedal.left.y - pedal.right.y), Math.abs(pedal.left.x - pedal.center.x + pedal.width / 2), Math.abs(pedal.right.x - pedal.center.x - pedal.width / 2));
    pedalAngleErr = Math.max(pedalAngleErr, Math.abs(pedal.angle));
    pedalWidthErr = Math.max(pedalWidthErr, Math.abs(distance(pedal.left, pedal.right) - RIG.pedalWidth));
    pedalThicknessErr = Math.max(pedalThicknessErr, Math.abs(distance(pedal.top, pedal.bottom) - RIG.pedalThickness));
    pedalTopErr = Math.max(pedalTopErr, distance(pedal.top, pedal.contact));
    pedalContactOffsetErr = Math.max(pedalContactOffsetErr, Math.abs(pedal.contact.y - (pedal.center.y - RIG.pedalThickness / 2)), Math.abs(pedal.top.x - pedal.center.x), Math.abs(pedal.bottom.x - pedal.center.x));
  }
  const nvx = (near.armEnd.x - near.armStart.x) / RIG.crankRadius;
  const nvy = (near.armEnd.y - near.armStart.y) / RIG.crankRadius;
  const fvx = (far.armEnd.x - far.armStart.x) / RIG.crankRadius;
  const fvy = (far.armEnd.y - far.armStart.y) / RIG.crankRadius;
  pedalVectorErr = Math.max(pedalVectorErr, Math.abs(nvx * fvx + nvy * fvy + 1));
}
check('crankAngle = 2π·t + 偏移（整圈角速度 2π rad/s）', crankFormulaErr < 1e-9, '最大误差 ' + crankFormulaErr.toExponential(2) + ' rad');
check('近侧曲柄角与 crankAngle 一致', nearAngleErr < 1e-9, '最大误差 ' + nearAngleErr.toExponential(2) + ' rad');
check('双踏板相位差 π（曲柄向量反向）', phaseErr < 1e-9 && pedalVectorErr < 1e-9, '角度误差 ' + phaseErr.toExponential(2) + ' rad · 向量点积误差 ' + pedalVectorErr.toExponential(2));
check('曲柄臂长度恒为 RIG.crankRadius 且起于中轴', crankRadiusErr < 1e-6 && armStartErr < 1e-9 && armEndErr < 1e-9, '半径误差 ' + crankRadiusErr.toExponential(2) + ' · 中轴误差 ' + armStartErr.toExponential(2));
check('踏板平台保持水平且居中', pedalLevelErr < 1e-9 && pedalAngleErr < 1e-12, '左右高差 ' + pedalLevelErr.toExponential(2) + ' · angle=' + pedalAngleErr);
check('踏板宽/厚/上表面接触点符合 RIG 尺寸', pedalWidthErr < 1e-6 && pedalThicknessErr < 1e-6 && pedalTopErr < 1e-9 && pedalContactOffsetErr < 1e-9, '宽度误差 ' + pedalWidthErr.toExponential(2) + ' · 厚度误差 ' + pedalThicknessErr.toExponential(2));
let crankPeriodErr = 0;
let geometryPeriodErr = 0;
let bobPeriodErr = 0;
const periodPaths = ['crank.near.armEnd', 'crank.far.armEnd', 'crank.near.pedal.contact', 'crank.far.pedal.contact', 'pelican.hipNear', 'pelican.hockNear', 'pelican.ankleNear', 'pelican.footNear.toe', 'pelican.hipFar', 'pelican.hockFar', 'pelican.ankleFar', 'pelican.footFar.toe', 'pelican.torso.center', 'pelican.head.center', 'pelican.wings.near.grip'];
for (const t of [0, 0.2, 0.45, 0.8, 1.37, 2.9]) {
  const a = rig.computePose(t);
  const b = rig.computePose(t + 1);
  crankPeriodErr = Math.max(crankPeriodErr, Math.abs((b.crankAngle - a.crankAngle) - TAU));
  bobPeriodErr = Math.max(bobPeriodErr, Math.abs(b.bob - a.bob));
  for (const pathText of periodPaths) {
    const pa = getAt(a, pathText);
    const pb = getAt(b, pathText);
    geometryPeriodErr = Math.max(geometryPeriodErr, distance(pa, pb));
  }
}
check('曲柄角每 1 s 恰好增加 2π', crankPeriodErr < 1e-9, '最大误差 ' + crankPeriodErr.toExponential(2) + ' rad');
check('主要几何在 t 与 t+1 重合（曲柄 1 s 周期）', geometryPeriodErr < 1e-6, '最大坐标差 ' + geometryPeriodErr.toExponential(2) + ' 逻辑 px');

section('六、车轮无打滑、贴地与路面标记');
const expectedOmega = SCROLL_SPEED / RIG.wheelRadius;
const wheelOffsetBase = Number.isFinite(RIG.wheelOffset) ? RIG.wheelOffset : angleDiff(rig.computePose(0).wheelAngle, 0);
let wheelFormulaErr = 0;
let wheelDeltaErr = 0;
let wheelContactErr = 0;
let wheelRadiusErr = 0;
let wheelCenterDrift = 0;
let roadOffsetErr = 0;
let spokeRotErr = 0;
for (const t of denseT) {
  const poseAtT = rig.computePose(t);
  wheelFormulaErr = Math.max(wheelFormulaErr, Math.abs(angleDiff(poseAtT.wheelAngle, expectedOmega * t + wheelOffsetBase)));
  for (const wheel of [poseAtT.bike.rearWheel, poseAtT.bike.frontWheel]) {
    wheelRadiusErr = Math.max(wheelRadiusErr, Math.abs(wheel.radius - RIG.wheelRadius));
    wheelContactErr = Math.max(wheelContactErr, Math.abs(wheel.center.y + wheel.radius - RIG.groundY), Math.abs(wheel.contact.y - RIG.groundY), Math.abs(wheel.contact.x - wheel.center.x));
  }
  wheelCenterDrift = Math.max(wheelCenterDrift, Math.abs(poseAtT.bike.rearWheel.center.y - (RIG.groundY - RIG.wheelRadius)), Math.abs(poseAtT.bike.frontWheel.center.y - (RIG.groundY - RIG.wheelRadius)));
  if (Number.isFinite(poseAtT.roadOffset)) roadOffsetErr = Math.max(roadOffsetErr, Math.abs(poseAtT.roadOffset - (-SCROLL_SPEED * t)));
}
for (const dt of [1 / 60, 0.1, 0.25, 1]) {
  for (const t of [0, 0.13, 0.4, 1.1]) {
    const a = rig.computePose(t);
    const b = rig.computePose(t + dt);
    wheelDeltaErr = Math.max(wheelDeltaErr, Math.abs((b.wheelAngle - a.wheelAngle) - expectedOmega * dt));
    const spokeA = Math.atan2(a.bike.rearWheel.spokes[0].to.y - a.bike.rearWheel.center.y, a.bike.rearWheel.spokes[0].to.x - a.bike.rearWheel.center.x);
    const spokeB = Math.atan2(b.bike.rearWheel.spokes[0].to.y - b.bike.rearWheel.center.y, b.bike.rearWheel.spokes[0].to.x - b.bike.rearWheel.center.x);
    spokeRotErr = Math.max(spokeRotErr, Math.abs(angleDiff(spokeB - spokeA, expectedOmega * dt)));
  }
}
check('ω = SCROLL_SPEED / WHEEL_RADIUS 且 ω·R = v（无打滑关系）', Math.abs(expectedOmega * RIG.wheelRadius - SCROLL_SPEED) < 1e-9, 'ω=' + fmt(expectedOmega, 6) + ' rad/s · v=' + fmt(SCROLL_SPEED, 4) + ' 逻辑 px/s · 一圈 ' + fmt(TAU / expectedOmega, 4) + ' s');
check('wheelAngle(t) = ω·t + 偏移', wheelFormulaErr < 1e-9, '最大角度误差 ' + wheelFormulaErr.toExponential(2) + ' rad');
check('车轮转角增量 = ω·Δt（Δt = 1/60, 0.1, 0.25, 1）', wheelDeltaErr < 1e-9, '最大误差 ' + wheelDeltaErr.toExponential(2) + ' rad');
check('辐条随 wheelAngle 同步转动', spokeRotErr < 1e-9, '最大误差 ' + spokeRotErr.toExponential(2) + ' rad');
check('前后轮半径恒定并始终贴地（轮心 y + R = groundY）', wheelRadiusErr < 1e-9 && wheelContactErr < 1e-9 && wheelCenterDrift < 1e-9, '离地误差 ' + wheelContactErr.toExponential(2) + ' 逻辑 px');
if (Number.isFinite(basePose.roadOffset)) check('路面卷轴偏移 roadOffset = −SCROLL_SPEED·t', roadOffsetErr < 1e-9, '最大误差 ' + roadOffsetErr.toExponential(2) + ' 逻辑 px');

section('七、车身微起伏 bob');
let bobMin = Infinity;
let bobMax = -Infinity;
let bobFormulaErr = 0;
let bobFollowerErr = 0;
for (const t of denseT2) {
  const poseAtT = rig.computePose(t);
  bobMin = Math.min(bobMin, poseAtT.bob);
  bobMax = Math.max(bobMax, poseAtT.bob);
  if (Number.isFinite(RIG.bobAmplitude) && Number.isFinite(RIG.bobPhase)) {
    bobFormulaErr = Math.max(bobFormulaErr, Math.abs(poseAtT.bob - RIG.bobAmplitude * Math.sin(2 * poseAtT.crankAngle + RIG.bobPhase)));
  }
  if (RIG.frameBase && Number.isFinite(RIG.frameBase.bbY)) bobFollowerErr = Math.max(bobFollowerErr, Math.abs(poseAtT.bike.frame.bb.y - RIG.frameBase.bbY - poseAtT.bob));
  if (Number.isFinite(RIG.legs.hipNearY)) bobFollowerErr = Math.max(bobFollowerErr, Math.abs(poseAtT.pelican.hipNear.y - RIG.legs.hipNearY - poseAtT.bob));
  if (Number.isFinite(RIG.legs.hipFarY)) bobFollowerErr = Math.max(bobFollowerErr, Math.abs(poseAtT.pelican.hipFar.y - RIG.legs.hipFarY - poseAtT.bob));
}
const bobAbsMax = Math.max(Math.abs(bobMin), Math.abs(bobMax));
check('车身起伏非零且幅度约 ±0.5～1.6 逻辑 px', bobAbsMax >= 0.5 && bobAbsMax <= 1.6 && bobMax > 0 && bobMin < 0, 'bob 范围 [' + fmt(bobMin, 3) + ', ' + fmt(bobMax, 3) + '] · |bob|max=' + fmt(bobAbsMax, 3));
check('bob(t+1) = bob(t)（周期 1 s）', bobPeriodErr < 1e-9, '最大误差 ' + bobPeriodErr.toExponential(2));
if (Number.isFinite(RIG.bobAmplitude) && Number.isFinite(RIG.bobPhase)) check('bob = bobAmplitude·sin(2·crankAngle + bobPhase)', bobFormulaErr < 1e-9, '最大误差 ' + bobFormulaErr.toExponential(2));
check('车架五通与髋点由同一 bob 驱动', bobFollowerErr < 1e-9, '最大跟随误差 ' + bobFollowerErr.toExponential(2) + ' 逻辑 px');

section('八、双腿 IK：骨长、踏板接触点与反关节');
const legSides = [
  { key: 'near', Cap: 'Near' },
  { key: 'far', Cap: 'Far' }
];
let maxThighLengthErr = 0;
let maxShankLengthErr = 0;
let maxLegMetaErr = 0;
let maxIkResidual = 0;
let allReachable = true;
let maxBehindOffset = -Infinity;
let minBehindOffset = Infinity;
let fracMin = Infinity;
let fracMax = -Infinity;
let allBetween = true;
let maxAnkleOffsetErr = 0;
let ankleAboveMin = Infinity;
let ankleAboveMax = -Infinity;
let maxContactErr = 0;
let contactSharedCount = 0;
let contactSamples = 0;
let footAnkleRefErr = 0;
for (const t of denseT) {
  const poseAtT = rig.computePose(t);
  for (const { key, Cap } of legSides) {
    const leg = poseAtT.pelican.legs[key];
    const foot = poseAtT.pelican['foot' + Cap];
    const pedal = poseAtT.crank[key].pedal;
    if (leg.hip !== poseAtT.pelican['hip' + Cap] || leg.hock !== poseAtT.pelican['hock' + Cap] || leg.ankle !== poseAtT.pelican['ankle' + Cap]) footAnkleRefErr += 1;
    if (foot.ankle !== leg.ankle || leg.contact !== foot.contact) footAnkleRefErr += 1;
    const thighLength = distance(leg.hip, leg.hock);
    const shankLength = distance(leg.hock, leg.ankle);
    maxThighLengthErr = Math.max(maxThighLengthErr, Math.abs(thighLength - RIG.legs.thigh));
    maxShankLengthErr = Math.max(maxShankLengthErr, Math.abs(shankLength - RIG.legs.shank));
    if (Number.isFinite(leg.thighLength)) maxLegMetaErr = Math.max(maxLegMetaErr, Math.abs(leg.thighLength - RIG.legs.thigh));
    if (Number.isFinite(leg.shankLength)) maxLegMetaErr = Math.max(maxLegMetaErr, Math.abs(leg.shankLength - RIG.legs.shank));
    if (Number.isFinite(leg.ikError)) maxIkResidual = Math.max(maxIkResidual, Math.abs(leg.ikError));
    if (Number.isFinite(leg.contactError)) maxIkResidual = Math.max(maxIkResidual, Math.abs(leg.contactError));
    if (Number.isFinite(leg.stretchError)) maxIkResidual = Math.max(maxIkResidual, Math.abs(leg.stretchError));
    if (leg.reachable === false) allReachable = false;
    const frac = (leg.hock.y - leg.hip.y) / (leg.ankle.y - leg.hip.y);
    fracMin = Math.min(fracMin, frac);
    fracMax = Math.max(fracMax, frac);
    if (!(frac > 0 && frac < 1)) allBetween = false;
    const lineX = leg.hip.x + (leg.ankle.x - leg.hip.x) * frac;
    const behind = leg.hock.x - lineX;
    maxBehindOffset = Math.max(maxBehindOffset, behind);
    minBehindOffset = Math.min(minBehindOffset, behind);
    maxAnkleOffsetErr = Math.max(maxAnkleOffsetErr, Math.abs(leg.ankle.x - foot.contact.x - RIG.legs.ankleOffsetX), Math.abs(leg.ankle.y - foot.contact.y - RIG.legs.ankleOffsetY));
    const above = foot.contact.y - leg.ankle.y;
    ankleAboveMin = Math.min(ankleAboveMin, above);
    ankleAboveMax = Math.max(ankleAboveMax, above);
    maxContactErr = Math.max(maxContactErr, distance(foot.contact, pedal.contact));
    contactSamples += 1;
    if (foot.contact === pedal.contact) contactSharedCount += 1;
  }
}
check('两段 IK 骨长在整圈内保持恒定（误差 < 0.5 逻辑 px）', maxThighLengthErr < 0.5 && maxShankLengthErr < 0.5, '大腿最大误差 ' + maxThighLengthErr.toExponential(2) + ' · 跗跖骨最大误差 ' + maxShankLengthErr.toExponential(2) + ' · 长度 ' + RIG.legs.thigh + ' / ' + RIG.legs.shank);
check('IK 均可达，ikError / stretchError 为零', allReachable && maxIkResidual < 1e-6, '最大残差 ' + maxIkResidual.toExponential(2) + ' · 两段连续采样 ' + denseT.length + ' 个时刻');
check('飞节位于髋—踝连线后方（朝画面左侧）', maxBehindOffset < 0, '最近 ' + fmt(maxBehindOffset, 2) + ' px · 最远 ' + fmt(minBehindOffset, 2) + ' px（负值即在线左侧）');
check('飞节纵向位于髋与踝之间，弯折方向稳定', allBetween, '纵向比例范围 [' + fmt(fracMin, 3) + ', ' + fmt(fracMax, 3) + ']');
check('脚踝在踏点上方并按 RIG 偏移跟随落点', maxAnkleOffsetErr < 1e-9 && ankleAboveMin > 0 && ankleAboveMin >= 10 && ankleAboveMax <= 60, '踝在落点上方 ' + fmt(ankleAboveMin, 1) + '～' + fmt(ankleAboveMax, 1) + ' px · 偏移误差 ' + maxAnkleOffsetErr.toExponential(2));
check('双脚落点与踏板接触点重合（误差 < 0.01，且共享引用）', maxContactErr < 0.01 && contactSharedCount === contactSamples && footAnkleRefErr === 0, '最大坐标误差 ' + maxContactErr.toExponential(2) + ' · 共享引用 ' + contactSharedCount + '/' + contactSamples + ' · 别名不一致 ' + footAnkleRefErr);
check('legs 声明的骨长与 RIG 常量一致', maxLegMetaErr < 1e-9, '最大误差 ' + maxLegMetaErr.toExponential(2));

section('九、setPoseShiftX：共享引用去重、补零、累加与恢复');
let shiftMaxErr = 0;
let restoreMaxErr = 0;
let zeroMaxErr = 0;
let accumulateMaxErr = 0;
let freshMaxErr = 0;
let shiftScalarChanges = 0;
let shiftStructureIssues = 0;
let sharedStillShared = 0;
let sharedChecked = 0;
let maxUniquePoints = 0;
let maxSharedRefs = 0;
for (const t of [0, 0.37, 1, 2.75]) {
  for (const delta of [40, -123.456]) {
    const poseBefore = rig.computePose(t);
    const collected = collectPointsAndScalars(poseBefore);
    maxUniquePoints = Math.max(maxUniquePoints, collected.points.length);
    maxSharedRefs = Math.max(maxSharedRefs, collected.points.filter((entry) => entry.paths.length > 1).length);
    const sharedEntries = collected.points.filter((entry) => entry.paths.length > 1);

    rig.setPoseShiftX(-delta);
    if (rig.getPose() !== poseBefore) shiftStructureIssues += 1;
    for (const entry of collected.points) {
      shiftMaxErr = Math.max(shiftMaxErr, Math.abs(entry.ref.x - (entry.x - delta)), Math.abs(entry.ref.y - entry.y));
    }
    for (const entry of sharedEntries) {
      sharedChecked += 1;
      for (const pathText of entry.paths) {
        if (resolvePath(poseBefore, pathText) !== entry.ref) shiftStructureIssues += 1;
      }
      if (entry.paths.length > 1 && resolvePath(poseBefore, entry.paths[0]) === resolvePath(poseBefore, entry.paths[1])) sharedStillShared += 1;
    }
    const shiftedAgain = collectPointsAndScalars(poseBefore);
    if (shiftedAgain.scalars.length !== collected.scalars.length) shiftScalarChanges += 1;
    else {
      for (let index = 0; index < collected.scalars.length; index += 1) {
        if (collected.scalars[index].path !== shiftedAgain.scalars[index].path || !Object.is(collected.scalars[index].value, shiftedAgain.scalars[index].value)) {
          shiftScalarChanges += 1;
          break;
        }
      }
    }

    rig.setPoseShiftX(delta);
    for (const entry of collected.points) {
      restoreMaxErr = Math.max(restoreMaxErr, Math.abs(entry.ref.x - entry.x), Math.abs(entry.ref.y - entry.y));
    }

    const poseFresh = rig.computePose(t);
    const freshCollected = collectPointsAndScalars(poseFresh);
    rig.setPoseShiftX(0);
    for (const entry of freshCollected.points) {
      zeroMaxErr = Math.max(zeroMaxErr, Math.abs(entry.ref.x - entry.x), Math.abs(entry.ref.y - entry.y));
    }

    rig.setPoseShiftX(37.25);
    rig.setPoseShiftX(-91.5);
    for (const entry of freshCollected.points) {
      accumulateMaxErr = Math.max(accumulateMaxErr, Math.abs(entry.ref.x - (entry.x + 37.25 - 91.5)), Math.abs(entry.ref.y - entry.y));
    }
    const poseAfter = rig.computePose(t);
    const afterCollected = collectPointsAndScalars(poseAfter);
    for (const entry of afterCollected.points) {
      freshMaxErr = Math.max(freshMaxErr, Math.abs(entry.ref.x - entry.x), Math.abs(entry.ref.y - entry.y));
    }
    rig.setPoseShiftX(0);
  }
}
check('setPoseShiftX 对每个唯一点只平移一次（共享引用不重复平移）', shiftMaxErr < 1e-9, '最大坐标偏差 ' + shiftMaxErr.toExponential(2) + ' · 唯一点 ' + maxUniquePoints + ' · 共享引用 ' + maxSharedRefs);
check('平移保持 getPose() 引用、别名结构与共享引用关系', shiftStructureIssues === 0 && sharedStillShared === sharedChecked && sharedChecked > 0, '共享关系核对 ' + sharedStillShared + '/' + sharedChecked + ' · 结构问题 ' + shiftStructureIssues);
check('平移不改变角度与其余标量', shiftScalarChanges === 0, '标量变更批次 ' + shiftScalarChanges);
check('setPoseShiftX(−dx) 再 setPoseShiftX(+dx) 可恢复原位', restoreMaxErr < 1e-9, '最大恢复偏差 ' + restoreMaxErr.toExponential(2));
check('setPoseShiftX(0) 为空操作', zeroMaxErr === 0, '最大偏差 ' + String(zeroMaxErr));
check('连续多次 setPoseShiftX 按 dx 累加', accumulateMaxErr < 1e-9, '最大偏差 ' + accumulateMaxErr.toExponential(2));
check('重新 computePose 返回未平移的全新姿势', freshMaxErr < 1e-9, '最大偏差 ' + freshMaxErr.toExponential(2));

section('十、drawCoreScene 绘制冒烟与指令确定性');
let drawError = null;
let drawOpsCount = 0;
let drawViolations = [];
let drawPoseMutated = false;
let debugError = null;
let debugViolations = [];
let debugOpsCount = 0;
let detDrawError = null;
let drawLogsEqual = false;
try {
  const poseForDraw = rig.computePose(0.375);
  const snapshotBefore = JSON.stringify(poseForDraw);
  const mockA = createMockContext();
  drawCoreScene(mockA, poseForDraw, { debug: false });
  drawOpsCount = mockA.__ops.ops.length;
  drawViolations = mockA.__ops.violations.slice(0, 12);
  drawPoseMutated = JSON.stringify(poseForDraw) !== snapshotBefore;

  const mockB = createMockContext();
  try {
    drawCoreScene(mockB, rig.computePose(0.375), { debug: false });
    drawLogsEqual = JSON.stringify(mockA.__ops.ops) === JSON.stringify(mockB.__ops.ops);
  } catch (error) {
    detDrawError = error;
  }

  const mockDebug = createMockContext();
  try {
    drawCoreScene(mockDebug, poseForDraw, { debug: true });
    debugOpsCount = mockDebug.__ops.ops.length;
    debugViolations = mockDebug.__ops.violations.slice(0, 12);
  } catch (error) {
    debugError = error;
  }
} catch (error) {
  drawError = error;
}
check('drawCoreScene(ctx, pose, { debug: false }) 正常返回', drawError === null, drawError ? String(drawError.stack || drawError).split('\n').slice(0, 3).join(' | ') : '绘制指令 ' + drawOpsCount + ' 条');
check('绘制调用未传入 NaN / Infinity 等非有限数值', drawError === null && drawViolations.length === 0, drawViolations.join(' ; ') || '全部参数有限');
check('drawCoreScene 不修改传入的姿势', drawError === null && !drawPoseMutated);
let drawDeterministic = false;
if (drawError === null && detDrawError === null) {
  try {
    const mockA = createMockContext();
    const poseLocal = rig.computePose(0.375);
    drawCoreScene(mockA, poseLocal, { debug: false });
    const mockB = createMockContext();
    drawCoreScene(mockB, rig.computePose(0.375), { debug: false });
    drawDeterministic = JSON.stringify(mockA.__ops.ops) === JSON.stringify(mockB.__ops.ops);
  } catch { drawDeterministic = false; }
}
check('同 t 两次绘制产生完全一致的 Canvas 指令序列', drawDeterministic, detDrawError ? String(detDrawError.message) : '指令流逐项相等');
check('drawCoreScene(..., { debug: true }) 正常叠加调试层', debugError === null && debugViolations.length === 0 && debugOpsCount > drawOpsCount, debugError ? String(debugError.message) : 'debug 指令 ' + debugOpsCount + ' 条 > 常规 ' + drawOpsCount + ' 条');

summarizeAndExit(0);
