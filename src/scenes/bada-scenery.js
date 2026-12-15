/**
 * 版块 9 · 八大山人写意：生宣纸纹、枯荷怪石、飞白路面、三两点寒鸟与竖题朱印。
 * 世界层（纸面、枯荷、怪石、路面、鸟）按居中版块坐标绘制并随舞台 dx 以 1.0× 卷走；
 * 暗角与题卡为屏幕固定层。全部随机量来自固定种子。
 */

import {
  TAU, clamp, lerp, smoothstep, seededRandom, noise1, hashSeed, sampleCatmullRom, tracePolyline, drawGrain,
} from '../kit/index.js';
import { strokeInk, strokeDryBrush } from '../kit/index.js';
import { BADA, brushStroke, inkWash, inkDot, inkEllipse, quadPts, arcPts, sealStamp, brushText, mixPt } from './bada-ink.js';

const WORLD_X0 = -1400;
const WORLD_X1 = 2400;
const WORLD_W = WORLD_X1 - WORLD_X0;

/* ------------------------------ 生宣纸 ------------------------------ */

function makeMottles() {
  const rnd = seededRandom('bada-paper-mottles-1690');
  const list = [];
  for (let i = 0; i < 14; i += 1) {
    list.push({
      x: -640 + rnd() * 2100, y: 40 + rnd() * 920,
      rx: 110 + rnd() * 240, ry: 60 + rnd() * 130,
      a: 0.03 + rnd() * 0.05, rot: rnd() * Math.PI, light: rnd() < 0.42,
    });
  }
  return list;
}
const MOTTLES = makeMottles();

function makeFibers() {
  const rnd = seededRandom('bada-paper-fibers-1690');
  const list = [];
  for (let i = 0; i < 240; i += 1) {
    const long = rnd() < 0.16;
    const len = long ? 26 + rnd() * 46 : 8 + rnd() * 22;
    const ang = rnd() * Math.PI;
    const cx = WORLD_X0 + rnd() * WORLD_W;
    const cy = -40 + rnd() * 1080;
    const bend = (rnd() - 0.5) * len * 0.5;
    list.push({
      cx, cy, ang, len, bend,
      w: long ? 1.3 + rnd() * 1.1 : 0.7 + rnd() * 0.8,
      a: long ? 0.09 + rnd() * 0.1 : 0.05 + rnd() * 0.09,
      dark: rnd() < 0.72,
    });
  }
  return list;
}
const FIBERS = makeFibers();

function paintBadaPaper(ctx) {
  // 底色：自上而下由暖白过渡到旧纸米黄
  const g = ctx.createLinearGradient(0, 0, 0, 1000);
  g.addColorStop(0, '#f8f3e7');
  g.addColorStop(0.42, '#f4eedf');
  g.addColorStop(0.78, '#efe7d4');
  g.addColorStop(1, '#e6dbc2');
  ctx.fillStyle = g;
  ctx.fillRect(WORLD_X0, -200, WORLD_W, 1400);

  // 中央暖光：像一束天光落在纸上
  const glow = ctx.createRadialGradient(520, 430, 60, 520, 430, 980);
  glow.addColorStop(0, 'rgba(255,253,242,0.6)');
  glow.addColorStop(0.5, 'rgba(255,251,236,0.22)');
  glow.addColorStop(1, 'rgba(206,186,146,0.2)');
  ctx.fillStyle = glow;
  ctx.fillRect(WORLD_X0, -200, WORLD_W, 1400);

  // 纸面云斑（大块深浅不匀的受潮痕）
  for (let i = 0; i < MOTTLES.length; i += 1) {
    const s = MOTTLES[i];
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.scale(s.rx, s.ry);
    const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    if (s.light) {
      rg.addColorStop(0, 'rgba(255,252,240,' + s.a.toFixed(4) + ')');
      rg.addColorStop(1, 'rgba(255,252,240,0)');
    } else {
      rg.addColorStop(0, 'rgba(140,112,64,' + s.a.toFixed(4) + ')');
      rg.addColorStop(0.62, 'rgba(140,112,64,' + (s.a * 0.42).toFixed(4) + ')');
      rg.addColorStop(1, 'rgba(140,112,64,0)');
    }
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // 纸筋 / 纤维
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < FIBERS.length; i += 1) {
    const f = FIBERS[i];
    const dx = Math.cos(f.ang) * f.len * 0.5;
    const dy = Math.sin(f.ang) * f.len * 0.5;
    const nx = -Math.sin(f.ang) * f.bend;
    const ny = Math.cos(f.ang) * f.bend;
    ctx.strokeStyle = f.dark ? 'rgba(132,108,68,' + f.a.toFixed(3) + ')' : 'rgba(255,252,242,' + (f.a * 1.9).toFixed(3) + ')';
    ctx.lineWidth = f.w;
    ctx.beginPath();
    ctx.moveTo(f.cx - dx, f.cy - dy);
    ctx.quadraticCurveTo(f.cx + nx, f.cy + ny, f.cx + dx, f.cy + dy);
    ctx.stroke();
  }
  ctx.restore();

  // 细颗粒
  drawGrain(ctx, { x: WORLD_X0, y: -200, width: WORLD_W, height: 1400 }, {
    seed: 9171, size: 180, alpha: 0.14, dark: [120, 96, 56], light: [255, 252, 242], threshold: 0.2,
  });

  // 纸的岁月水渍（底部边沿略深）
  const bottom = ctx.createLinearGradient(0, 900, 0, 1000);
  bottom.addColorStop(0, 'rgba(150,120,72,0)');
  bottom.addColorStop(1, 'rgba(150,120,72,0.1)');
  ctx.fillStyle = bottom;
  ctx.fillRect(WORLD_X0, 900, WORLD_W, 100);
}

let _paperCache = null;
let _paperTried = false;

function makeSurface(w, h) {
  try {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  } catch (e) { /* 无 Canvas 工厂时退回逐帧直绘 */ }
  return null;
}

/** 生宣纸底：整幅预渲染为只依赖固定种子的离屏缓存，逐帧只做一次 drawImage。 */
export function drawBadaPaper(ctx) {
  if (!_paperTried) {
    _paperTried = true;
    const surface = makeSurface(WORLD_W, 1400);
    if (surface) {
      const g = surface.getContext('2d');
      if (g) {
        g.setTransform(1, 0, 0, 1, -WORLD_X0, 200);
        paintBadaPaper(g);
        _paperCache = surface;
      }
    }
  }
  if (_paperCache) {
    ctx.drawImage(_paperCache, WORLD_X0, -200, WORLD_W, 1400);
    return;
  }
  paintBadaPaper(ctx);
}

/* ------------------------------ 残荷 ------------------------------ */

function stalk(ctx, pts, width, seed, alpha, color) {
  brushStroke(ctx, pts, {
    width, profile: [0.86, 1.02, 0.9, 0.68, 0.34], color: color || BADA.inkMid, alpha,
    jitter: 1.5, wobble: 0.14, wobbleFreq: 1.5, seed, smooth: true, perSegment: 8, step: 4,
  });
}

function drawLotusLeaf(ctx, t) {
  const cx = 1062;
  const cy = 532;
  const sway = Math.sin(t * 0.9 + 0.4) * 0.018;
  ctx.save();
  ctx.translate(1068, 552);
  ctx.rotate(sway);
  ctx.translate(-1068, -552);

  // 叶缘半径：参差残破的团扇形
  const rad = (a) => 126 + 24 * Math.sin(a * 3.15 + 0.5) + 12 * Math.sin(a * 6.3 + 1.2);
  const a0 = -3.04;
  const a1 = 0.26;
  const outer = [];
  const N = 30;
  for (let i = 0; i <= N; i += 1) {
    const a = a0 + ((a1 - a0) * i) / N;
    const rr = rad(a);
    outer.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * 0.93 });
  }
  // 一片破荷叶的淡墨底：中心深、边沿浅
  const wash = ctx.createRadialGradient(cx, cy, 6, cx, cy, 172);
  wash.addColorStop(0, 'rgba(38,34,29,0.64)');
  wash.addColorStop(0.55, 'rgba(62,56,48,0.44)');
  wash.addColorStop(1, 'rgba(94,86,73,0.22)');
  ctx.save();
  ctx.fillStyle = wash;
  ctx.beginPath();
  tracePolyline(ctx, outer, true);
  ctx.fill();
  ctx.restore();

  // 宽笔铺叶：从叶心向外的几大笔，彼此压叠成团扇
  const lobes = [-2.86, -2.34, -1.82, -1.3, -0.8, -0.33, 0.1];
  const widths = [44, 56, 54, 60, 56, 46, 34];
  for (let i = 0; i < lobes.length; i += 1) {
    const a = lobes[i];
    const dir = { x: Math.cos(a), y: Math.sin(a) };
    const perp = { x: -dir.y, y: dir.x };
    const len = rad(a) * 0.94;
    const bend = (i % 2 === 0 ? 1 : -1) * 11;
    const pts = [
      { x: cx + dir.x * 3, y: cy + dir.y * 3 },
      { x: cx + dir.x * len * 0.5 + perp.x * bend, y: cy + dir.y * len * 0.5 + perp.y * bend },
      { x: cx + dir.x * len, y: cy + dir.y * len },
    ];
    const dark = i % 2 === 0 ? 'rgba(32,29,25,0.52)' : 'rgba(74,67,58,0.32)';
    brushStroke(ctx, pts, {
      width: widths[i], profile: [0.58, 1.0, 0.95, 0.72, 0.3], color: dark, alpha: 0.92,
      jitter: 3.4, wobble: 0.2, wobbleFreq: 0.85, seed: 2100 + i, smooth: true, perSegment: 7, step: 5,
    });
  }
  // 叶脉：自叶心放射到叶缘
  for (let i = 0; i < 9; i += 1) {
    const a = -2.92 + i * 0.375;
    const rr = rad(a) * 0.93;
    const dir = { x: Math.cos(a), y: Math.sin(a) };
    const perp = { x: -dir.y, y: dir.x };
    const bend = (i % 2 === 0 ? -1 : 1) * 7;
    brushStroke(ctx, [
      { x: cx + dir.x * 8, y: cy + dir.y * 8 },
      { x: cx + dir.x * rr * 0.52 + perp.x * bend, y: cy + dir.y * rr * 0.52 + perp.y * bend },
      { x: cx + dir.x * (rr - 5), y: cy + dir.y * (rr - 5) },
    ], {
      width: 3.1, profile: [0.9, 1.0, 0.8, 0.22], color: BADA.inkDeep, alpha: 0.68,
      jitter: 1.1, wobble: 0.1, seed: 2120 + i, smooth: true, perSegment: 5, step: 4,
    });
  }
  // 叶内焦墨斑与飞白高光
  for (let i = 0; i < 4; i += 1) {
    const a = -2.58 + i * 0.62;
    const rr = 54 + (i % 2) * 18;
    inkEllipse(ctx, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.93, 24, 11, a + 0.35, 'rgba(18,16,14,0.3)', 0.8);
  }
  for (let i = 0; i < 3; i += 1) {
    const a = -2.2 + i * 0.68;
    strokeDryBrush(ctx, [
      { x: cx + Math.cos(a) * 34, y: cy + Math.sin(a) * 34 * 0.93 },
      { x: cx + Math.cos(a + 0.07) * 80, y: cy + Math.sin(a + 0.07) * 80 * 0.93 },
      { x: cx + Math.cos(a + 0.04) * 122, y: cy + Math.sin(a + 0.04) * 122 * 0.93 },
    ], {
      seed: 2140 + i, width: 5.4, color: 'rgba(240,233,217,0.72)', alpha: 0.36, bristles: 5, gap: 0.46,
      baseAlpha: 0.05, minWidth: 0.15, taperIn: 0.2, taperOut: 0.35, jitter: 1.3,
    });
  }
  // 残破的缺口：几道纸色裂口
  const cuts = [[-2.62, 20], [-1.72, 24], [-0.82, 18]];
  for (let i = 0; i < cuts.length; i += 1) {
    const a = cuts[i][0];
    const r = rad(a);
    brushStroke(ctx, [
      { x: cx + Math.cos(a) * (r - 34), y: cy + Math.sin(a) * (r - 34) * 0.93 },
      { x: cx + Math.cos(a + 0.03) * r, y: cy + Math.sin(a + 0.03) * r * 0.93 },
      { x: cx + Math.cos(a + 0.06) * (r + 10), y: cy + Math.sin(a + 0.06) * (r + 10) * 0.93 },
    ], { width: cuts[i][1], profile: [0.2, 1, 0.8, 0.1], color: 'rgba(241,234,219,0.9)', alpha: 0.86, jitter: 1.2, seed: 2160 + i, smooth: true, perSegment: 5, step: 3.5 });
  }
  // 垂向右下的一瓣枯叶
  brushStroke(ctx, [
    { x: cx + 30, y: cy + 6 }, { x: cx + 88, y: cy + 34 }, { x: cx + 122, y: cy + 86 }, { x: cx + 128, y: cy + 118 },
  ], { width: 31, profile: [0.5, 1, 0.84, 0.42, 0.12], color: 'rgba(38,34,29,0.6)', alpha: 0.92, jitter: 2.8, wobble: 0.18, seed: 2170, smooth: true, perSegment: 6, step: 5 });
  inkEllipse(ctx, cx + 2, cy + 4, 12, 8, 0.2, 'rgba(14,13,11,0.72)', 0.92);
  ctx.restore();
}

function drawSeedPod(ctx, t) {
  const sway = Math.sin(t * 0.8 + 1.6) * 0.028;
  ctx.save();
  ctx.translate(1206, 606);
  ctx.rotate(sway - 0.08);
  ctx.translate(-1206, -606);
  const px = 1210;
  const py = 576;
  // 莲蓬杯身
  const bodyGrad = ctx.createLinearGradient(px - 34, py, px + 34, py + 64);
  bodyGrad.addColorStop(0, 'rgba(82,75,65,0.82)');
  bodyGrad.addColorStop(0.55, 'rgba(52,47,40,0.88)');
  bodyGrad.addColorStop(1, 'rgba(30,27,23,0.9)');
  inkWash(ctx, [
    { x: px - 37, y: py }, { x: px - 27, y: py + 24 }, { x: px - 14, y: py + 50 },
    { x: px, y: py + 62 }, { x: px + 14, y: py + 50 }, { x: px + 27, y: py + 24 }, { x: px + 37, y: py },
    { x: px + 18, y: py - 12 }, { x: px, y: py - 15 }, { x: px - 18, y: py - 12 },
  ], { fill: bodyGrad, smooth: true, perSegment: 6 });
  // 杯口
  inkEllipse(ctx, px, py - 1, 36, 12, -0.05, 'rgba(64,58,50,0.95)', 0.95);
  const rim = arcPts(px, py - 1, 36, 0, TAU, 30).map((p, i) => ({ x: p.x, y: py - 1 + (p.y - (py - 1)) * 0.34 }));
  brushStroke(ctx, rim, { width: 5.4, profile: [0.6, 1, 0.9, 0.5, 0.4], color: BADA.inkDeep, alpha: 0.86, smooth: true, perSegment: 1, jitter: 1.1, seed: 2210, step: 3 });
  // 莲子：两圈
  const seeds = [
    [-22, -4], [-9, 1], [5, 2], [19, -2], [-14, -8], [0, -7], [13, -8],
  ];
  for (let i = 0; i < seeds.length; i += 1) {
    inkDot(ctx, px + seeds[i][0], py + seeds[i][1], 3.4, { color: BADA.inkDeep, alpha: 0.95 });
    inkDot(ctx, px + seeds[i][0] - 0.8, py + seeds[i][1] - 0.9, 1.1, { color: 'rgba(230,220,198,0.5)', alpha: 0.5 });
  }
  // 莲须：杯口外几笔干笔
  for (let i = 0; i < 7; i += 1) {
    const a = -2.82 + i * 0.44;
    const sx = px + Math.cos(a) * 35;
    const sy = py - 1 + Math.sin(a) * 11;
    brushStroke(ctx, [
      { x: sx, y: sy }, { x: sx + Math.cos(a) * 9, y: sy + Math.sin(a) * 9 - 3 },
      { x: sx + Math.cos(a) * 17 + (i % 2 ? 3 : -2), y: sy + Math.sin(a) * 19 - 9 },
    ], { width: 2.4, profile: [0.9, 0.8, 0.4, 0.1], color: BADA.inkMid, alpha: 0.58, jitter: 0.8, seed: 2220 + i, smooth: true, perSegment: 5, step: 3 });
  }
  // 杯身皴笔
  for (let i = 0; i < 3; i += 1) {
    strokeDryBrush(ctx, [
      { x: px - 20 + i * 15, y: py + 12 }, { x: px - 14 + i * 12, y: py + 34 }, { x: px - 6 + i * 8, y: py + 52 },
    ], { seed: 2230 + i, width: 3.8, color: 'rgba(230,220,200,0.5)', alpha: 0.32, bristles: 4, gap: 0.45, baseAlpha: 0.05, taperIn: 0.2, taperOut: 0.3 });
  }
  ctx.restore();
}

function drawCurledLeaf(ctx, t) {
  const sway = Math.sin(t * 0.7 + 2.2) * 0.03;
  ctx.save();
  ctx.translate(1300, 760);
  ctx.rotate(sway);
  ctx.translate(-1300, -760);
  // 卷叶：一笔由粗到细的螺旋
  const pts = [];
  const cx = 1312;
  const cy = 700;
  for (let i = 0; i <= 26; i += 1) {
    const u = i / 26;
    const ang = -1.9 + u * TAU * 1.12;
    const r = 40 * (1 - u * 0.82);
    pts.push({ x: cx + Math.cos(ang) * r * 1.06, y: cy + Math.sin(ang) * r * 0.86 });
  }
  strokeDryBrush(ctx, pts, {
    seed: 2310, width: 17, color: BADA.inkDeep, alpha: 0.82, bristles: 7, gap: 0.4, baseAlpha: 0.12,
    jitter: 1.8, pressure: 0.22, taperIn: 0.04, taperOut: 0.5, minWidth: 0.06, step: 4,
  });
  brushStroke(ctx, pts.slice(0, 14), {
    width: 9, profile: [0.7, 1, 0.82, 0.35], color: BADA.inkDeep, alpha: 0.7, jitter: 1.2,
    seed: 2312, smooth: false, step: 3.5,
  });
  ctx.restore();
  // 细梗：从台底到卷叶
  stalk(ctx, [{ x: 1288, y: 986 }, { x: 1298, y: 900 }, { x: 1302, y: 830 }, { x: 1312, y: 756 }], 7.6, 2316, 0.78, BADA.inkMid);
}

export function drawBadaLotus(ctx, t) {
  // 主叶梗
  stalk(ctx, [{ x: 1162, y: 986 }, { x: 1148, y: 870 }, { x: 1124, y: 758 }, { x: 1098, y: 650 }, { x: 1074, y: 560 }], 10.5, 2010, 0.86, BADA.inkDeep);
  // 梗上的小刺点
  const rng = seededRandom('bada-lotus-thorns-1');
  for (let i = 0; i < 9; i += 1) {
    const u = 0.18 + i * 0.085;
    const x = 1162 - 88 * u - Math.sin(u * 5) * 6;
    const y = 986 - 426 * u;
    inkEllipse(ctx, x + (rng() - 0.5) * 3, y, 2.4, 1.1, -0.4, BADA.inkDeep, 0.55);
  }
  drawLotusLeaf(ctx, t);
  // 莲蓬梗
  stalk(ctx, [{ x: 1240, y: 986 }, { x: 1232, y: 880 }, { x: 1220, y: 780 }, { x: 1206, y: 690 }, { x: 1208, y: 620 }], 9.2, 2014, 0.82, BADA.inkDeep);
  drawSeedPod(ctx, t);
  drawCurledLeaf(ctx, t);
  // 根部几笔杂草
  for (let i = 0; i < 6; i += 1) {
    const bx = 1100 + i * 38 + (i % 2) * 12;
    const h = 26 + (i * 37 % 30);
    brushStroke(ctx, [
      { x: bx, y: 986 }, { x: bx + 5 - i * 2, y: 986 - h * 0.6 }, { x: bx + 12 - i * 3, y: 986 - h },
    ], { width: 4.6, profile: [0.8, 0.8, 0.5, 0.12], color: BADA.inkMid, alpha: 0.56, jitter: 1.0, seed: 2050 + i, smooth: true, perSegment: 5, step: 3 });
  }
}

/* ------------------------------ 怪石 ------------------------------ */

export function drawBadaRock(ctx) {
  const outline = [
    { x: -362, y: 990 }, { x: -350, y: 924 }, { x: -360, y: 868 }, { x: -324, y: 812 },
    { x: -328, y: 760 }, { x: -286, y: 716 }, { x: -258, y: 678 }, { x: -224, y: 644 },
    { x: -198, y: 666 }, { x: -186, y: 716 }, { x: -148, y: 740 }, { x: -132, y: 794 },
    { x: -98, y: 820 }, { x: -90, y: 866 }, { x: -62, y: 900 }, { x: -54, y: 946 },
    { x: -44, y: 990 },
  ];
  // 淡墨大块
  const g = ctx.createLinearGradient(-280, 640, -140, 990);
  g.addColorStop(0, 'rgba(92,84,73,0.5)');
  g.addColorStop(0.48, 'rgba(56,51,44,0.42)');
  g.addColorStop(1, 'rgba(34,31,27,0.62)');
  inkWash(ctx, outline, { fill: g, smooth: true, perSegment: 7 });

  // 左上重墨轮廓：一波三折
  brushStroke(ctx, outline.slice(1, 9), {
    width: 12.5, profile: [0.28, 0.8, 1.0, 0.86, 0.5, 0.2], color: BADA.inkDeep, alpha: 0.9,
    jitter: 2.4, wobble: 0.13, wobbleFreq: 1.3, seed: 2501, smooth: true, perSegment: 7, step: 4.2,
  });
  // 右边缘干笔
  strokeDryBrush(ctx, outline.slice(9, 17), {
    seed: 2503, width: 11, color: BADA.inkDeep, alpha: 0.74, bristles: 7, gap: 0.42, baseAlpha: 0.08,
    jitter: 2.0, taperIn: 0.12, taperOut: 0.25, minWidth: 0.12,
  });
  // 底部压墨
  brushStroke(ctx, [{ x: -360, y: 978 }, { x: -250, y: 984 }, { x: -130, y: 980 }, { x: -52, y: 982 }], {
    width: 13, profile: [0.3, 0.9, 1.0, 0.72, 0.28], color: BADA.inkDeep, alpha: 0.78,
    jitter: 1.8, wobble: 0.1, seed: 2505, smooth: true, perSegment: 8, step: 4.5,
  });
  // 皴擦：沿石势的干笔短纹
  const cun = [
    [{ x: -300, y: 790 }, { x: -274, y: 752 }, { x: -252, y: 712 }],
    [{ x: -262, y: 824 }, { x: -232, y: 774 }, { x: -212, y: 716 }],
    [{ x: -222, y: 878 }, { x: -202, y: 832 }, { x: -182, y: 780 }],
    [{ x: -158, y: 902 }, { x: -150, y: 854 }, { x: -132, y: 808 }],
    [{ x: -320, y: 900 }, { x: -300, y: 858 }, { x: -290, y: 812 }],
    [{ x: -112, y: 934 }, { x: -106, y: 892 }, { x: -96, y: 848 }],
    [{ x: -246, y: 930 }, { x: -236, y: 886 }, { x: -214, y: 842 }],
  ];
  for (let i = 0; i < cun.length; i += 1) {
    strokeDryBrush(ctx, cun[i], {
      seed: 2520 + i, width: 7.5, color: 'rgba(22,20,17,0.88)', alpha: 0.5, bristles: 5, gap: 0.52,
      baseAlpha: 0.06, minWidth: 0.14, taperIn: 0.25, taperOut: 0.35, jitter: 1.4,
    });
  }
  // 石眼（一个墨洞）与苔点
  inkEllipse(ctx, -236, 838, 24, 13, -0.5, 'rgba(16,14,12,0.72)', 0.82);
  inkEllipse(ctx, -232, 834, 10, 5, -0.5, 'rgba(240,232,214,0.35)', 0.5);
  const moss = [[-258, 700], [-238, 668], [-216, 660], [-194, 686], [-172, 736], [-150, 756], [-136, 800], [-306, 806], [-282, 752]];
  for (let i = 0; i < moss.length; i += 1) {
    inkDot(ctx, moss[i][0] + (i % 3) * 2, moss[i][1], 3.4 + (i % 2) * 1.4, { color: BADA.inkDeep, alpha: 0.78 });
  }
  // 石后几茎细草
  for (let i = 0; i < 4; i += 1) {
    const bx = -210 + i * 20;
    brushStroke(ctx, [
      { x: bx, y: 670 + i * 4 }, { x: bx - 8 - i * 3, y: 618 - i * 9 }, { x: bx - 26 - i * 5, y: 586 - i * 10 },
    ], { width: 3.6, profile: [0.85, 0.8, 0.45, 0.1], color: BADA.inkMid, alpha: 0.52, jitter: 1.1, seed: 2560 + i, smooth: true, perSegment: 5, step: 3 });
  }
}

/* ------------------------------ 飞白路面 ------------------------------ */

export function drawBadaRoad(ctx) {
  const base = [];
  for (let x = WORLD_X0; x <= WORLD_X1; x += 96) {
    base.push({
      x,
      y: 856 + Math.sin(x * 0.0027 + 0.5) * 4.6 + Math.sin(x * 0.0074 + 1.4) * 1.9,
    });
  }
  // 一记横扫：先淡而宽的湿墨底，再压两道干湿相间的飞白，浓淡随笔势起伏
  strokeDryBrush(ctx, base, {
    seed: 3001, width: 42, color: 'rgba(56,51,43,0.95)', alpha: 0.42, bristles: 11, gap: 0.46,
    baseAlpha: 0.12, jitter: 2.6, pressure: 0.3, pressureFreq: 2.4, taperIn: 0.015, taperOut: 0.015,
    minWidth: 0.42, step: 11,
  });
  strokeDryBrush(ctx, base.map((p) => ({ x: p.x, y: p.y + 1.2 })), {
    seed: 3003, width: 19, color: BADA.inkDeep, alpha: 0.8, bristles: 8, gap: 0.36,
    baseAlpha: 0.12, jitter: 2.2, pressure: 0.34, pressureFreq: 3.2, taperIn: 0.02, taperOut: 0.02,
    minWidth: 0.36, step: 12,
  });
  // 笔肚中锋：略带波形的一线湿墨
  const wet = [];
  for (let x = WORLD_X0; x <= WORLD_X1; x += 96) {
    wet.push({ x, y: 853 + Math.sin(x * 0.0031 + 0.8) * 3.2 + Math.sin(x * 0.0089) * 1.2 });
  }
  brushStroke(ctx, wet, {
    width: 6.5, profile: [0.25, 0.7, 1.0, 0.82, 0.6, 0.3], color: BADA.inkDeep, alpha: 0.5,
    jitter: 1.6, wobble: 0.24, wobbleFreq: 4.6, seed: 3005, smooth: true, perSegment: 4, step: 8,
  });
  // 笔边散锋与少量矿粉点
  const rnd = seededRandom('bada-road-specks-1');
  for (let i = 0; i < 26; i += 1) {
    const x = -300 + rnd() * 1900;
    const y = 848 + (rnd() - 0.5) * 22;
    inkEllipse(ctx, x, y, 1.2 + rnd() * 2.2, 0.7 + rnd() * 0.8, rnd() * 0.5, BADA.inkMid, 0.22 + rnd() * 0.22);
  }
  // 车后一路淡去的尘点
  for (let i = 0; i < 12; i += 1) {
    const x = -380 + i * 155;
    inkEllipse(ctx, x, 842 - (i % 3) * 2, 3 + (i % 2), 1.6, 0, BADA.inkPale, 0.16);
  }
}

/* ------------------------------ 寒鸟 ------------------------------ */

export function drawBadaBirds(ctx) {
  const birds = [
    { x: 1118, y: 176, s: 1.0, flap: 0 },
    { x: 1172, y: 210, s: 0.72, flap: 1 },
    { x: 1216, y: 150, s: 0.56, flap: 0 },
    { x: -180, y: 168, s: 0.62, flap: 1 },
  ];
  for (let i = 0; i < birds.length; i += 1) {
    const b = birds[i];
    const w = 17 * b.s;
    const lift = b.flap ? 5 : 8;
    brushStroke(ctx, [{ x: b.x - w * 1.5, y: b.y - lift * b.s }, { x: b.x - w * 0.5, y: b.y - 1 }, { x: b.x, y: b.y + 2 }], {
      width: 4.6 * b.s + 1, profile: [0.15, 0.8, 0.9, 0.5], color: BADA.inkMid, alpha: 0.7, jitter: 0.7, seed: 2800 + i, smooth: true, perSegment: 5, step: 3,
    });
    brushStroke(ctx, [{ x: b.x, y: b.y + 2 }, { x: b.x + w * 0.55, y: b.y - 1.5 }, { x: b.x + w * 1.5, y: b.y - lift * b.s + 2 }], {
      width: 4.6 * b.s + 1, profile: [0.5, 0.9, 0.8, 0.15], color: BADA.inkMid, alpha: 0.7, jitter: 0.7, seed: 2810 + i, smooth: true, perSegment: 5, step: 3,
    });
  }
}

/* ------------------------------ 屏幕固定层 ------------------------------ */

function paintBadaAtmosphere(ctx) {
  ctx.save();
  const g = ctx.createRadialGradient(500, 430, 320, 500, 430, 1100);
  g.addColorStop(0, 'rgba(120,92,50,0)');
  g.addColorStop(0.72, 'rgba(120,92,50,0.07)');
  g.addColorStop(1, 'rgba(104,78,40,0.3)');
  ctx.fillStyle = g;
  ctx.fillRect(-388.89, 0, 1777.78, 1000);
  const top = ctx.createLinearGradient(0, 0, 0, 96);
  top.addColorStop(0, 'rgba(120,94,52,0.16)');
  top.addColorStop(1, 'rgba(120,94,52,0)');
  ctx.fillStyle = top;
  ctx.fillRect(-388.89, 0, 1777.78, 96);
  const bot = ctx.createLinearGradient(0, 904, 0, 1000);
  bot.addColorStop(0, 'rgba(110,84,44,0)');
  bot.addColorStop(1, 'rgba(110,84,44,0.2)');
  ctx.fillStyle = bot;
  ctx.fillRect(-388.89, 904, 1777.78, 96);
  ctx.restore();
}

let _vignetteCache = null;
let _vignetteTried = false;

/** 屏幕固定暗角：预渲染成 1920×1080 离屏缓存，逐帧 drawImage。 */
export function drawBadaAtmosphere(ctx) {
  if (!_vignetteTried) {
    _vignetteTried = true;
    const surface = makeSurface(1920, 1080);
    if (surface) {
      const g = surface.getContext('2d');
      if (g) {
        g.setTransform(1.08, 0, 0, 1.08, 388.89 * 1.08, 0);
        paintBadaAtmosphere(g);
        _vignetteCache = surface;
      }
    }
  }
  if (_vignetteCache) {
    ctx.drawImage(_vignetteCache, -388.89, 0, 1777.78, 1000);
    return;
  }
  paintBadaAtmosphere(ctx);
}

function drawFitted(ctx, text, x, y, weight, style, family, size, maxW, color) {
  let s = size;
  ctx.font = (style ? style + ' ' : '') + weight + ' ' + s + 'px ' + family;
  const w = ctx.measureText(text).width;
  if (w > maxW) {
    s = Math.floor(s * (maxW / w) * 10) / 10;
    ctx.font = (style ? style + ' ' : '') + weight + ' ' + s + 'px ' + family;
  }
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
  return s;
}

export function drawBadaTitle(ctx, local) {
  const alpha = smoothstep(0.06, 0.4, local) * (1 - smoothstep(5.56, 5.96, local));
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.globalAlpha = alpha;

  // —— 竖题「八大山人写意」：毛笔楷书，逐字错落
  const colX = 414;
  const chars = ['八', '大', '山', '人', '写', '意'];
  const rng = seededRandom('bada-title-9166');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < chars.length; i += 1) {
    const cy = 78 + i * 53.5;
    const jx = (rng() - 0.5) * 5;
    const rot = (rng() - 0.5) * 0.055;
    const sz = 50 + (rng() - 0.5) * 3;
    ctx.save();
    ctx.translate(colX + jx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = BADA.ink;
    ctx.font = '700 ' + sz.toFixed(1) + 'px ' + BADA.zhFont;
    ctx.fillText(chars[i], 0, 0);
    // 飞白：在字面轻轻擦过两道纸色干笔
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }
  // 界栏一线
  strokeDryBrush(ctx, [{ x: 447, y: 46 }, { x: 449, y: 206 }, { x: 447, y: 376 }], {
    seed: 9169, width: 3.4, color: BADA.inkMid, alpha: 0.5, bristles: 5, gap: 0.45, baseAlpha: 0.12,
    minWidth: 0.12, taperIn: 0.16, taperOut: 0.28, jitter: 1.2,
  });

  // —— 右侧：小引、英文名、年代与朱印
  const rx = 468;
  const maxW = 640 - rx;
  ctx.save();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = BADA.inkMid;
  ctx.font = '600 17px ' + BADA.zhFont;
  try { ctx.letterSpacing = '2px'; } catch (e) { /* ignore */ }
  ctx.fillText('水墨大写意 · 清初', rx, 62);
  try { ctx.letterSpacing = '0px'; } catch (e) { /* ignore */ }
  ctx.restore();

  ctx.save();
  drawFitted(ctx, 'Bada Shanren', rx, 104, 700, 'italic', BADA.enFont, 29, maxW, BADA.ink);
  drawFitted(ctx, 'Ink Improvisation', rx, 132, 600, 'italic', BADA.enFont, 22, maxW, BADA.ink);
  ctx.restore();

  // 分隔：一记飞白短横
  strokeDryBrush(ctx, [{ x: rx, y: 149 }, { x: rx + 44, y: 147 }, { x: rx + 96, y: 145 }], {
    seed: 9173, width: 4.6, color: BADA.inkMid, alpha: 0.6, bristles: 5, gap: 0.36, baseAlpha: 0.14,
    minWidth: 0.12, taperIn: 0.22, taperOut: 0.34, jitter: 0.9,
  });

  ctx.save();
  ctx.font = '700 23px ' + BADA.zhFont;
  ctx.fillStyle = BADA.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const era = '约 1690 年';
  ctx.fillText(era, rx, 183);
  const ew = ctx.measureText(era).width;
  ctx.restore();
  sealStamp(ctx, Math.min(626, rx + ew + 30), 173, 35, ['八', '大'], { rot: -0.035, alpha: 0.95, seed: 911, fontSize: 15.5 });

  // 竖题末的压角朱印「山人」
  sealStamp(ctx, colX - 1, 404, 35, ['山', '人'], { rot: 0.03, alpha: 0.93, seed: 933, fontSize: 15.5 });

  ctx.restore();
}
