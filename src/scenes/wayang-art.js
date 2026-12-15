/**
 * 版块 10 · 爪哇皮影戏 私有美术模块：暖油灯棉布幕、镂空生命之树 Gunungan、
 * 雕花皮影题签与通用金线/透光孔洞笔法。所有缓存画布只依赖固定种子与代码版本。
 */

import {
  TAU, clamp, lerp, smoothstep, seededRandom, hashSeed, noise1, sampleCatmullRom,
  tracePolyline, traceSmoothClosed, traceSmoothOpen, drawGrain,
} from '../kit/index.js';

export const WY = Object.freeze({
  clothHi: '#fff2c0',
  cloth: '#f5df9e',
  clothMid: '#e8c879',
  clothLo: '#c79a52',
  clothDark: '#5d3818',
  leather: '#26130a',
  leatherDeep: '#150a05',
  leatherMid: '#3e2110',
  leatherLight: '#63351a',
  gold: '#e4b05a',
  goldHi: '#ffe09a',
  goldDim: '#a97634',
  goldDeep: '#765021',
  glow: '#fff0be',
  glowSoft: '#ffe6a2',
  red: '#8c3318',
  ember: '#d98a2e',
  zhFont: '"Noto Serif SC","STSong","SimSun","Songti SC",serif',
  kaiFont: '"STKaiti","KaiTi","Kaiti SC","Noto Serif SC","SimSun",serif',
  enFont: 'Georgia,"Times New Roman","Noto Serif",serif',
});

export const CLOTH_X0 = -1400;
export const CLOTH_X1 = 2400;
export const CLOTH_W = CLOTH_X1 - CLOTH_X0;

export function makeSurface(w, h) {
  try {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  } catch (e) { /* ignore */ }
  return null;
}

/* ------------------------------ 基础笔法 ------------------------------ */

/** 金线：用于皮影的鎏金勾线、卷草、雕花细部。 */
export function gLine(g, pts, options = {}) {
  const { color = WY.gold, width = 2.4, alpha = 1, closed = false, smooth = true, perSegment = 6 } = options;
  if (!pts || pts.length < 2) return;
  g.save();
  g.globalAlpha *= alpha;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.beginPath();
  if (smooth) {
    if (closed) traceSmoothClosed(g, pts, perSegment);
    else traceSmoothOpen(g, pts, perSegment);
  } else {
    tracePolyline(g, pts, closed);
  }
  g.stroke();
  g.restore();
}

/** 皮影皮胎：深褐渐层填色 + 鎏金缘线。 */
export function leatherShape(g, pts, options = {}) {
  const {
    fill = null, alpha = 1, smooth = true, rim = WY.gold, rimW = 2.4, rimAlpha = 0.82, perSegment = 8,
  } = options;
  if (!pts || pts.length < 3) return;
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = fill || 'rgba(38,19,10,0.96)';
  g.beginPath();
  if (smooth) traceSmoothClosed(g, pts, perSegment);
  else tracePolyline(g, pts, true);
  g.fill();
  if (rim) {
    g.globalAlpha *= rimAlpha;
    g.strokeStyle = rim;
    g.lineWidth = rimW;
    g.lineJoin = 'round';
    g.stroke();
  }
  g.restore();
}

/** 透光孔：灯从背后打穿牛皮雕孔，呈暖亮色。 */
export function pierce(g, x, y, r, options = {}) {
  const { alpha = 0.9, color = WY.glow } = options;
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.restore();
}

export function pierceEllipse(g, x, y, rx, ry, rot, options = {}) {
  const { alpha = 0.88, color = WY.glow } = options;
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
  g.fill();
  g.restore();
}

/** 渐细的皮胎肢体 / 车杆：返回中心线与宽度。 */
export function leatherBand(g, pts, w0, w1, options = {}) {
  const {
    fill = WY.leather, alpha = 1, rim = WY.gold, rimW = 2.2, rimAlpha = 0.78, perSegment = 6, smooth = true,
  } = options;
  if (!pts || pts.length < 2) return null;
  const center = smooth && pts.length >= 3 ? sampleCatmullRom(pts, perSegment, false) : pts;
  const m = center.length;
  const left = new Array(m);
  const right = new Array(m);
  for (let i = 0; i < m; i += 1) {
    const prev = center[i === 0 ? 0 : i - 1];
    const next = center[i === m - 1 ? m - 1 : i + 1];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;
    const u = m > 1 ? i / (m - 1) : 0;
    const half = lerp(w0, w1, u) * 0.5;
    left[i] = { x: center[i].x + nx * half, y: center[i].y + ny * half };
    right[i] = { x: center[i].x - nx * half, y: center[i].y - ny * half };
  }
  g.save();
  g.globalAlpha *= alpha;
  g.beginPath();
  tracePolyline(g, left.concat(right.slice().reverse()), true);
  g.fillStyle = fill;
  g.fill();
  if (rim) {
    g.globalAlpha *= rimAlpha;
    g.strokeStyle = rim;
    g.lineWidth = rimW;
    g.lineJoin = 'round';
    g.stroke();
  }
  g.restore();
  return { center, left, right };
}

/** 铜色/金色关节铆钉。 */
export function jointRivet(g, x, y, r, options = {}) {
  const { fill = WY.leather, rim = WY.gold, alpha = 1, dot = true } = options;
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.strokeStyle = rim;
  g.lineWidth = Math.max(1.6, r * 0.24);
  g.stroke();
  if (dot) {
    g.fillStyle = WY.glow;
    g.beginPath();
    g.arc(x, y, Math.max(1.2, r * 0.28), 0, TAU);
    g.fill();
  }
  g.restore();
}

/* ------------------------------ 油灯棉布幕（离屏缓存） ------------------------------ */

function makeClothStains() {
  const rnd = seededRandom('wayang-cloth-stains-1800');
  const list = [];
  for (let i = 0; i < 26; i += 1) {
    list.push({
      x: CLOTH_X0 + rnd() * CLOTH_W,
      y: 40 + rnd() * 900,
      rx: 60 + rnd() * 180, ry: 30 + rnd() * 100,
      a: 0.03 + rnd() * 0.06, rot: rnd() * Math.PI, dark: rnd() < 0.62,
    });
  }
  return list;
}

function makeWeaveTile() {
  const surface = makeSurface(144, 144);
  if (!surface) return null;
  const g = surface.getContext('2d');
  if (!g) return null;
  const rnd = seededRandom('wayang-weave-tile');
  g.clearRect(0, 0, 144, 144);
  // 棉布经纬：略有粗细与断线
  for (let y = 0; y < 144; y += 4) {
    g.fillStyle = 'rgba(92,56,22,' + (0.035 + rnd() * 0.05).toFixed(3) + ')';
    g.fillRect(0, y, 144, 1.2 + rnd() * 1.2);
    g.fillStyle = 'rgba(255,250,225,' + (0.035 + rnd() * 0.05).toFixed(3) + ')';
    g.fillRect(0, y + 2, 144, 1);
  }
  for (let x = 0; x < 144; x += 6) {
    g.fillStyle = 'rgba(110,68,30,' + (0.02 + rnd() * 0.034).toFixed(3) + ')';
    g.fillRect(x, 0, 1.1 + rnd() * 0.8, 144);
  }
  for (let i = 0; i < 90; i += 1) {
    g.fillStyle = 'rgba(255,244,205,' + (0.05 + rnd() * 0.08).toFixed(3) + ')';
    g.fillRect(rnd() * 144, rnd() * 144, 1 + rnd() * 1.4, 1 + rnd() * 1.4);
  }
  return surface;
}

function paintCloth(g) {
  // 暖黄灯底：中央亮、边缘渐暖褐
  const base = g.createLinearGradient(0, 0, 0, 1000);
  base.addColorStop(0, '#e9ce8b');
  base.addColorStop(0.3, '#f3dd9c');
  base.addColorStop(0.62, '#efd693');
  base.addColorStop(1, '#d9b671');
  g.fillStyle = base;
  g.fillRect(CLOTH_X0, 0, CLOTH_W, 1000);

  // 横向受光：画面中段亮、两侧暗（油灯在幕布中央背后）
  const hg = g.createLinearGradient(CLOTH_X0, 0, CLOTH_X1, 0);
  hg.addColorStop(0, 'rgba(72,40,14,0.42)');
  hg.addColorStop(0.24, 'rgba(72,40,14,0.12)');
  hg.addColorStop(0.42, 'rgba(255,246,206,0.16)');
  hg.addColorStop(0.55, 'rgba(255,246,206,0.2)');
  hg.addColorStop(0.72, 'rgba(72,40,14,0.08)');
  hg.addColorStop(1, 'rgba(72,40,14,0.44)');
  g.fillStyle = hg;
  g.fillRect(CLOTH_X0, 0, CLOTH_W, 1000);

  // 灯晕：幕中央偏上的油灯亮斑
  const lamp = g.createRadialGradient(500, 470, 30, 500, 470, 900);
  lamp.addColorStop(0, 'rgba(255,247,208,0.62)');
  lamp.addColorStop(0.34, 'rgba(255,240,180,0.3)');
  lamp.addColorStop(0.7, 'rgba(255,230,160,0.07)');
  lamp.addColorStop(1, 'rgba(60,32,10,0.14)');
  g.fillStyle = lamp;
  g.fillRect(CLOTH_X0, 0, CLOTH_W, 1000);

  // 布面挂垂的纵向暗褶
  const folds = [
    { x: -820, w: 190, a: 0.2 }, { x: -310, w: 150, a: 0.16 }, { x: 160, w: 120, a: 0.1 },
    { x: 900, w: 160, a: 0.12 }, { x: 1420, w: 180, a: 0.2 }, { x: 1960, w: 170, a: 0.22 },
  ];
  for (let i = 0; i < folds.length; i += 1) {
    const f = folds[i];
    const fg = g.createLinearGradient(f.x - f.w, 0, f.x + f.w, 0);
    fg.addColorStop(0, 'rgba(86,50,20,0)');
    fg.addColorStop(0.45, 'rgba(86,50,20,' + f.a.toFixed(3) + ')');
    fg.addColorStop(0.55, 'rgba(86,50,20,' + (f.a * 0.8).toFixed(3) + ')');
    fg.addColorStop(1, 'rgba(86,50,20,0)');
    g.fillStyle = fg;
    g.fillRect(f.x - f.w, 0, f.w * 2, 1000);
    const hl = g.createLinearGradient(f.x - f.w * 0.8, 0, f.x, 0);
    hl.addColorStop(0, 'rgba(255,244,205,0)');
    hl.addColorStop(1, 'rgba(255,244,205,' + (f.a * 0.55).toFixed(3) + ')');
    g.fillStyle = hl;
    g.fillRect(f.x - f.w * 0.8, 0, f.w * 0.8, 1000);
  }

  // 水渍 / 旧布斑
  const stains = makeClothStains();
  for (let i = 0; i < stains.length; i += 1) {
    const s = stains[i];
    g.save();
    g.translate(s.x, s.y);
    g.rotate(s.rot);
    g.scale(s.rx, s.ry);
    const sg = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    if (s.dark) {
      sg.addColorStop(0, 'rgba(112,68,28,' + s.a.toFixed(4) + ')');
      sg.addColorStop(1, 'rgba(112,68,28,0)');
    } else {
      sg.addColorStop(0, 'rgba(255,248,215,' + s.a.toFixed(4) + ')');
      sg.addColorStop(1, 'rgba(255,248,215,0)');
    }
    g.fillStyle = sg;
    g.beginPath();
    g.arc(0, 0, 1, 0, TAU);
    g.fill();
    g.restore();
  }

  // 棉布织纹
  const tile = makeWeaveTile();
  if (tile) {
    const pat = g.createPattern(tile, 'repeat');
    if (pat) {
      g.save();
      g.fillStyle = pat;
      g.fillRect(CLOTH_X0, 0, CLOTH_W, 1000);
      g.restore();
    }
  }
  drawGrain(g, { x: CLOTH_X0, y: 0, width: CLOTH_W, height: 1000 }, {
    seed: 18001, size: 170, alpha: 0.1, dark: [88, 52, 22], light: [255, 247, 214], threshold: 0.22,
  });
}

let _clothCache = null;
let _clothTried = false;
export function drawCloth(ctx) {
  if (!_clothTried) {
    _clothTried = true;
    const surface = makeSurface(CLOTH_W, 1000);
    if (surface) {
      const g = surface.getContext('2d');
      if (g) {
        g.setTransform(1, 0, 0, 1, -CLOTH_X0, 0);
        paintCloth(g);
        _clothCache = surface;
      }
    }
  }
  if (_clothCache) {
    ctx.drawImage(_clothCache, CLOTH_X0, 0, CLOTH_W, 1000);
    return;
  }
  paintCloth(ctx);
}

/* ------------------------------ 生命之树 Gunungan ------------------------------ */

export const GUN_W = 620;
export const GUN_H = 852;

function gununganOutline() {
  const right = [
    [310, 12], [322, 40], [325, 72], [318, 102], [338, 118], [345, 144], [326, 160],
    [358, 174], [406, 192], [438, 232], [462, 278], [492, 308], [520, 350], [534, 398],
    [530, 450], [552, 496], [568, 550], [560, 604], [540, 658], [512, 706], [482, 748],
    [446, 788], [404, 818], [360, 838], [310, 846],
  ];
  const left = right.slice(1, -1).reverse().map(([x, y]) => [620 - x, y]);
  return right.concat(left);
}

function paintGunungan(g) {
  const outline = gununganOutline();
  const pts = outline.map(([x, y]) => ({ x, y }));

  // 皮胎剪影：远层略淡，留出灯透过棉布的柔光
  const grad = g.createLinearGradient(0, 0, 0, GUN_H);
  grad.addColorStop(0, 'rgba(74,42,19,0.62)');
  grad.addColorStop(0.45, 'rgba(86,50,23,0.56)');
  grad.addColorStop(1, 'rgba(52,29,12,0.7)');
  g.save();
  g.fillStyle = grad;
  g.beginPath();
  traceSmoothClosed(g, pts, 4);
  g.fill();
  g.globalAlpha = 0.62;
  g.strokeStyle = 'rgba(48,26,11,0.9)';
  g.lineWidth = 10;
  g.lineJoin = 'round';
  g.stroke();
  g.restore();

  // 内缘鎏金细线
  const inset = pts.map((p) => ({ x: 310 + (p.x - 310) * 0.972, y: 430 + (p.y - 430) * 0.972 }));
  gLine(g, inset, { color: 'rgba(250,208,124,0.4)', width: 2.4, closed: true, smooth: true, perSegment: 4 });

  // 边缘一排透光圆孔
  const perim = pts.slice(1, -1);
  for (let i = 2; i < perim.length - 2; i += 1) {
    const p = perim[i];
    const q = perim[i + 1];
    for (let k = 0; k < 3; k += 1) {
      const u = (k + 0.5) / 3;
      const x = lerp(p.x, q.x, u);
      const y = lerp(p.y, q.y, u);
      pierce(g, 310 + (x - 310) * 0.922, 430 + (y - 430) * 0.922, 3.1, { alpha: 0.52, color: 'rgba(255,232,168,1)' });
    }
  }
  // 边缘小三角镂空（tumpal）
  for (let i = 3; i < perim.length - 2; i += 2) {
    const p = perim[i];
    const x = 310 + (p.x - 310) * 0.86;
    const y = 430 + (p.y - 430) * 0.86;
    g.save();
    g.fillStyle = 'rgba(255,230,164,0.4)';
    g.beginPath();
    g.moveTo(x, y - 5);
    g.lineTo(x + 4.2, y + 3);
    g.lineTo(x - 4.2, y + 3);
    g.closePath();
    g.fill();
    g.restore();
  }

  // 中轴：生命之树的树干与层叠叶片
  gLine(g, [{ x: 310, y: 172 }, { x: 310, y: 820 }], { color: 'rgba(46,25,10,0.62)', width: 12, smooth: false });
  gLine(g, [{ x: 310, y: 180 }, { x: 310, y: 330 }], { color: 'rgba(255,214,132,0.38)', width: 2.4, smooth: false });
  for (let i = 0; i < 15; i += 1) {
    const y = 210 + i * 40;
    if (i % 2 === 0) {
      pierceEllipse(g, 310, y, 7.5, 12, 0, { alpha: 0.62 });
    } else {
      pierce(g, 310, y, 4.6, { alpha: 0.58 });
    }
  }

  // 两侧对称的枝蔓与叶形镂孔
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 8; i += 1) {
      const baseY = 790 - i * 68;
      const reach = 86 + i * 13;
      const rise = 44 + i * 2.5;
      const ptsB = [
        { x: 310, y: baseY }, { x: 310 + side * reach * 0.42, y: baseY - rise * 0.3 },
        { x: 310 + side * reach * 0.78, y: baseY - rise * 0.78 },
        { x: 310 + side * reach, y: baseY - rise * 1.24 },
      ];
      gLine(g, ptsB, { color: 'rgba(48,27,11,0.62)', width: 5.2 - i * 0.22, perSegment: 5 });
      gLine(g, ptsB, { color: 'rgba(250,208,124,0.3)', width: 1.5, perSegment: 5, alpha: 0.8 });
      const sampled = sampleCatmullRom(ptsB, 6, false);
      for (let k = 0; k < 5; k += 1) {
        const idx = Math.floor((sampled.length - 1) * (0.22 + k * 0.17));
        const p = sampled[Math.min(sampled.length - 1, idx)];
        const ang = Math.atan2(sampled[Math.min(sampled.length - 1, idx + 3)].y - p.y, sampled[Math.min(sampled.length - 1, idx + 3)].x - p.x) + (k % 2 === 0 ? -0.95 : 0.8);
        const len = 13 + (k % 3) * 3;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(ang);
        g.fillStyle = 'rgba(255,228,160,0.56)';
        g.beginPath();
        g.ellipse(len * 0.55, 0, len * 0.62, 3.3, 0, 0, TAU);
        g.fill();
        g.restore();
      }
      // 枝头卷涡
      const ex = 310 + side * reach;
      const ey = baseY - rise * 1.24;
      gLine(g, [
        { x: ex, y: ey }, { x: ex + side * 12, y: ey - 12 }, { x: ex + side * 6, y: ey - 24 },
        { x: ex - side * 4, y: ey - 18 }, { x: ex, y: ey - 10 },
      ], { color: 'rgba(255,216,136,0.52)', width: 3 });
      pierce(g, ex - side * 2, ey - 16, 3.2, { alpha: 0.6 });
    }
  }

  // 肩部与头冠的太阳纹、云纹圆章
  for (const side of [-1, 1]) {
    const cx = 310 + side * 92;
    const cy = 196;
    gLine(g, Array.from({ length: 17 }, (_, i) => {
      const a = (i / 16) * TAU;
      return { x: cx + Math.cos(a) * 26, y: cy + Math.sin(a) * 26 };
    }), { color: 'rgba(255,220,144,0.6)', width: 3, closed: true });
    pierce(g, cx, cy, 10.5, { alpha: 0.66 });
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * TAU;
      pierce(g, cx + Math.cos(a) * 18, cy + Math.sin(a) * 18, 2.2, { alpha: 0.55 });
    }
    // 肩头的小叶簇
    for (let k = 0; k < 3; k += 1) {
      pierceEllipse(g, 310 + side * (48 + k * 26), 246 + k * 6, 11, 4, side * (0.5 - k * 0.3), { alpha: 0.46 });
    }
  }
  // 头冠尖顶的三颗透光孔
  pierce(g, 310, 40, 5, { alpha: 0.62 });
  pierce(g, 310, 62, 3.4, { alpha: 0.55 });
  pierce(g, 310, 86, 4.4, { alpha: 0.55 });

  // 下部：一排小尖塔孔（candi）
  for (let i = 0; i < 5; i += 1) {
    const bx = 310 + (i - 2) * 42;
    const by = 812 - Math.abs(i - 2) * 8;
    g.save();
    g.fillStyle = 'rgba(255,228,162,0.46)';
    g.beginPath();
    g.moveTo(bx, by - 26);
    g.lineTo(bx + 12, by);
    g.lineTo(bx - 12, by);
    g.closePath();
    g.fill();
    g.restore();
    pierce(g, bx, by + 9, 2.6, { alpha: 0.5 });
  }
}

let _gunCache = null;
let _gunTried = false;
export function getGunungan() {
  if (!_gunTried) {
    _gunTried = true;
    const surface = makeSurface(GUN_W, GUN_H);
    if (surface) {
      const g = surface.getContext('2d');
      if (g) {
        paintGunungan(g);
        _gunCache = surface;
      }
    }
  }
  return _gunCache;
}

/* ------------------------------ 屏幕固定氛围 ------------------------------ */

let _vignetteCache = null;
let _vignetteTried = false;
function paintVignette(g) {
  // 四周油灯照不到的暖褐暗角
  const rg = g.createRadialGradient(500, 470, 300, 500, 470, 1080);
  rg.addColorStop(0, 'rgba(48,24,8,0)');
  rg.addColorStop(0.52, 'rgba(48,24,8,0.02)');
  rg.addColorStop(0.78, 'rgba(40,20,6,0.22)');
  rg.addColorStop(1, 'rgba(26,12,4,0.6)');
  g.fillStyle = rg;
  g.fillRect(-388.89, 0, 1777.78, 1000);
  const top = g.createLinearGradient(0, 0, 0, 130);
  top.addColorStop(0, 'rgba(36,18,6,0.42)');
  top.addColorStop(1, 'rgba(36,18,6,0)');
  g.fillStyle = top;
  g.fillRect(-388.89, 0, 1777.78, 130);
  const bot = g.createLinearGradient(0, 760, 0, 1000);
  bot.addColorStop(0, 'rgba(30,14,5,0)');
  bot.addColorStop(1, 'rgba(30,14,5,0.34)');
  g.fillStyle = bot;
  g.fillRect(-388.89, 760, 1777.78, 240);
  // 中央灯晕的微亮呼吸
  const bl = g.createRadialGradient(500, 440, 0, 500, 440, 520);
  bl.addColorStop(0, 'rgba(255,240,190,0.18)');
  bl.addColorStop(0.6, 'rgba(255,236,170,0.05)');
  bl.addColorStop(1, 'rgba(255,236,170,0)');
  g.fillStyle = bl;
  g.fillRect(-388.89, 0, 1777.78, 1000);
}
export function drawWayangVignette(ctx) {
  if (!_vignetteTried) {
    _vignetteTried = true;
    const surface = makeSurface(1920, 1080);
    if (surface) {
      const g = surface.getContext('2d');
      if (g) {
        g.setTransform(1.08, 0, 0, 1.08, 388.89 * 1.08, 0);
        paintVignette(g);
        _vignetteCache = surface;
      }
    }
  }
  if (_vignetteCache) {
    ctx.drawImage(_vignetteCache, -388.89, 0, 1777.78, 1000);
    return;
  }
  paintVignette(ctx);
}

/* ------------------------------ 皮影题签（雕花暗金） ------------------------------ */

function plaqueOutline(cx, top, halfW, height) {
  // 两侧内收的皮影叶形题签：顶有尖冠、底部收尖
  const pts = [
    [0, 0], [14, 11], [26, 12], [40, 22], [halfW * 0.62, 26], [halfW * 0.9, 34],
    [halfW, 52], [halfW - 2, height * 0.52], [halfW - 6, height * 0.66], [halfW * 0.78, height * 0.82],
    [halfW * 0.46, height * 0.94], [10, height], [0, height + 4],
  ];
  const right = pts.map(([x, y]) => ({ x: cx + x, y: top + y }));
  const left = pts.slice(1, -1).reverse().map(([x, y]) => ({ x: cx - x, y: top + y }));
  return right.concat(left);
}

export function drawWayangPlaque(ctx, cx, top, halfW, height) {
  const pts = plaqueOutline(cx, top, halfW, height);
  // 皮质底：由暗褐到近黑，顶部微亮
  const g = ctx.createLinearGradient(0, top, 0, top + height);
  g.addColorStop(0, '#3d2110');
  g.addColorStop(0.45, '#2a1509');
  g.addColorStop(1, '#190c05');
  leatherShape(ctx, pts, { fill: g, smooth: true, perSegment: 6, rim: WY.gold, rimW: 4, rimAlpha: 0.92 });
  // 内圈金线
  const inset = pts.map((p) => ({ x: cx + (p.x - cx) * 0.93, y: top + height * 0.5 + (p.y - top - height * 0.5) * 0.92 }));
  gLine(ctx, inset, { color: 'rgba(255,216,136,0.72)', width: 1.8, closed: true, smooth: true, perSegment: 5 });
  // 边缘雕孔
  for (const side of [-1, 1]) {
    for (let k = 0; k < 6; k += 1) {
      const y = top + 56 + k * 22;
      const x = cx + side * (halfW - 11);
      pierceEllipse(ctx, x, y, 2.3, 4.4, 0, { alpha: 0.72 });
    }
  }
  // 顶冠小卷草
  for (const side of [-1, 1]) {
    gLine(ctx, [
      { x: cx + side * 6, y: top + 8 }, { x: cx + side * 18, y: top + 4 },
      { x: cx + side * 22, y: top + 14 }, { x: cx + side * 13, y: top + 17 },
    ], { color: WY.goldHi, width: 2.6, alpha: 0.9 });
    pierce(ctx, cx + side * 14, top + 12, 2.6, { alpha: 0.85 });
    // 两侧垂饰卷云
    gLine(ctx, [
      { x: cx + side * (halfW - 8), y: top + 44 }, { x: cx + side * (halfW + 2), y: top + 40 },
      { x: cx + side * (halfW + 6), y: top + 52 }, { x: cx + side * (halfW - 2), y: top + 56 },
    ], { color: WY.gold, width: 2.4, alpha: 0.9 });
  }
  // 底部中央一颗菱形宝石状雕孔
  const by = top + height - 12;
  gLine(ctx, [{ x: cx - 16, y: by }, { x: cx, y: by - 7 }, { x: cx + 16, y: by }, { x: cx, y: by + 7 }], { color: WY.goldHi, width: 2.2, alpha: 0.9, closed: true, smooth: false });
  pierce(ctx, cx, by, 3.4, { alpha: 0.95 });
  // 内部淡淡的暗纹，让金漆文字更醒目
  const inner = ctx.createLinearGradient(0, top + 30, 0, top + height - 20);
  inner.addColorStop(0, 'rgba(255,214,130,0.09)');
  inner.addColorStop(0.5, 'rgba(255,214,130,0.02)');
  inner.addColorStop(1, 'rgba(0,0,0,0.15)');
  ctx.save();
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.ellipse(cx, top + height * 0.5, halfW * 0.74, height * 0.36, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}
