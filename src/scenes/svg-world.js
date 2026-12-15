/**
 * 版块 21 世界层（1.0× 随舞台卷轴滚动）：深色 IDE 画布网格、克制的蓝图弧线、
 * 发光青色矢量水平基线（带坐标节点与标尺刻度）以及底部 world.x 标尺。
 * 远景仅一层 0.42× 的柔光天气团，不承载坐标与路面，因此分界线边缘内容始终固定。
 */

import { TAU, clamp, seededRandom, withParallax, FONT_MONO, tracePolyline } from '../kit/index.js';

const ROAD_Y = 842;
const WX0 = -1400;
const WX1 = 3320;
const WW = WX1 - WX0;

// 固定的远景柔光斑（只依赖常量种子）
const ORBS = (() => {
  const rnd = seededRandom('svg-world-orbs-021');
  const out = [];
  for (let i = 0; i < 16; i += 1) {
    const x = -1300 + (i / 15) * 3600 + (rnd() - 0.5) * 220;
    out.push({
      x, y: 160 + rnd() * 600, r: 360 + rnd() * 320,
      hue: rnd() < 0.3 ? 'warm' : 'cool', a: 0.055 + rnd() * 0.06,
    });
  }
  return out;
})();

// 漂移光脉冲（世界坐标 + t 相位）
const PULSES = (() => {
  const rnd = seededRandom('svg-world-pulses-021');
  const out = [];
  for (let i = 0; i < 15; i += 1) out.push({ off: rnd() * WW, len: 46 + rnd() * 90, sp: 1.3 + rnd() * 0.7, w: 1.2 + rnd() * 1.5 });
  return out;
})();

function drawBase(ctx) {
  const g = ctx.createLinearGradient(0, -200, 0, 1200);
  g.addColorStop(0, '#040911');
  g.addColorStop(0.32, '#07131F');
  g.addColorStop(0.6, '#0A1A29');
  g.addColorStop(0.84, '#071220');
  g.addColorStop(1, '#030A12');
  ctx.fillStyle = g;
  ctx.fillRect(WX0, -200, WW, 1400);
}

function drawFarAmbience(ctx, t) {
  for (const o of ORBS) {
    const dx = Math.sin(t * 0.22 + o.x * 0.011) * 26;
    const dy = Math.cos(t * 0.18 + o.x * 0.008) * 18;
    const g = ctx.createRadialGradient(o.x + dx, o.y + dy, 10, o.x + dx, o.y + dy, o.r);
    if (o.hue === 'warm') {
      g.addColorStop(0, 'rgba(255,158,96,' + o.a.toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,158,96,0)');
    } else {
      g.addColorStop(0, 'rgba(48,158,196,' + o.a.toFixed(3) + ')');
      g.addColorStop(1, 'rgba(48,158,196,0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(o.x - o.r + dx, o.y - o.r + dy, o.r * 2, o.r * 2);
  }
}

function drawGrid(ctx) {
  ctx.save();
  ctx.lineWidth = 1;
  const minor = 25;
  const major = 100;
  const superStep = 500;
  // 细网格
  ctx.beginPath();
  for (let x = Math.ceil(WX0 / minor) * minor; x <= WX1; x += minor) {
    if (x % major === 0) continue;
    ctx.moveTo(x + 0.5, -40); ctx.lineTo(x + 0.5, 1040);
  }
  for (let y = 0; y <= 1000; y += minor) {
    if (y % major === 0) continue;
    ctx.moveTo(WX0, y + 0.5); ctx.lineTo(WX1, y + 0.5);
  }
  ctx.strokeStyle = 'rgba(84,203,232,0.034)';
  ctx.stroke();
  // 主网格
  ctx.beginPath();
  for (let x = Math.ceil(WX0 / major) * major; x <= WX1; x += major) {
    if (x % superStep === 0) continue;
    ctx.moveTo(x + 0.5, -40); ctx.lineTo(x + 0.5, 1040);
  }
  for (let y = 0; y <= 1000; y += major) {
    ctx.moveTo(WX0, y + 0.5); ctx.lineTo(WX1, y + 0.5);
  }
  ctx.strokeStyle = 'rgba(90,210,238,0.072)';
  ctx.stroke();
  // 超网格（每 500）
  ctx.beginPath();
  for (let x = Math.ceil(WX0 / superStep) * superStep; x <= WX1; x += superStep) {
    ctx.moveTo(x + 0.5, -40); ctx.lineTo(x + 0.5, 1040);
  }
  ctx.strokeStyle = 'rgba(104,226,248,0.115)';
  ctx.stroke();
  // 200 间隔的十字交点
  ctx.fillStyle = 'rgba(140,232,250,0.26)';
  for (let x = Math.ceil(WX0 / 200) * 200; x <= WX1; x += 200) {
    for (let y = 200; y <= 800; y += 200) {
      ctx.fillRect(x - 3.2, y - 0.5, 6.4, 1);
      ctx.fillRect(x - 0.5, y - 3.2, 1, 6.4);
    }
  }
  ctx.restore();
}

function arcPath(ctx, cx, cy, r, a0, a1) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a1);
}

function drawArcs(ctx, t) {
  const cx = 500;
  const cy = ROAD_Y;
  ctx.save();
  const radii = [300, 470, 660, 830, 1010];
  for (let i = 0; i < radii.length; i += 1) {
    const r = radii[i];
    const alpha = 0.1 - i * 0.014;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI, TAU);
    ctx.strokeStyle = 'rgba(80,206,235,' + alpha.toFixed(3) + ')';
    ctx.lineWidth = i % 2 === 0 ? 1.3 : 1.0;
    ctx.setLineDash(i % 2 === 0 ? [] : [3, 10]);
    ctx.lineDashOffset = -((t * 12 + i * 5) % 13);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // 外弧刻度（量角器）
  const r = 830;
  for (let d = 180; d <= 360; d += 3) {
    const a = (d * Math.PI) / 180;
    const major = d % 15 === 0;
    const len = major ? 15 : 6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.lineTo(cx + Math.cos(a) * (r - len), cy + Math.sin(a) * (r - len));
    ctx.strokeStyle = major ? 'rgba(132,228,248,0.36)' : 'rgba(100,205,230,0.17)';
    ctx.lineWidth = major ? 1.25 : 0.9;
    ctx.stroke();
  }
  // 放射参考线
  for (const deg of [210, 240, 300, 330]) {
    const a = (deg * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 300, cy + Math.sin(a) * 300);
    ctx.lineTo(cx + Math.cos(a) * 1010, cy + Math.sin(a) * 1010);
    ctx.strokeStyle = 'rgba(84,205,232,0.075)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 12]);
    ctx.lineDashOffset = -((t * 16) % 14);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // 圆心基准点
  ctx.beginPath();
  ctx.arc(cx, cy, 3.4, 0, TAU);
  ctx.fillStyle = 'rgba(160,240,255,0.55)';
  ctx.fill();
  ctx.restore();
}

function bezierPoints(p0, c1, c2, p3, n) {
  const out = [];
  for (let i = 0; i <= n; i += 1) {
    const u = i / n;
    const v = 1 - u;
    out.push({
      x: v * v * v * p0.x + 3 * v * v * u * c1.x + 3 * v * u * u * c2.x + u * u * u * p3.x,
      y: v * v * v * p0.y + 3 * v * v * u * c1.y + 3 * v * u * u * c2.y + u * u * u * p3.y,
    });
  }
  return out;
}

const GHOST_CURVES = [
  { p0: { x: -1180, y: 140 }, c1: { x: -760, y: 30 }, c2: { x: -330, y: 330 }, p3: { x: -30, y: 130 } },
  { p0: { x: 1420, y: 120 }, c1: { x: 1720, y: 40 }, c2: { x: 1800, y: 430 }, p3: { x: 2260, y: 320 } },
  { p0: { x: 1320, y: 900 }, c1: { x: 1620, y: 1000 }, c2: { x: 2100, y: 770 }, p3: { x: 2620, y: 890 } },
  { p0: { x: -1020, y: 780 }, c1: { x: -720, y: 640 }, c2: { x: -520, y: 910 }, p3: { x: -210, y: 810 } },
  { p0: { x: 2760, y: 560 }, c1: { x: 2900, y: 360 }, c2: { x: 3160, y: 900 }, p3: { x: 3260, y: 660 } },
];

function drawGhostCurves(ctx, t) {
  ctx.save();
  for (let i = 0; i < GHOST_CURVES.length; i += 1) {
    const G = GHOST_CURVES[i];
    const pts = bezierPoints(G.p0, G.c1, G.c2, G.p3, 46);
    ctx.beginPath();
    tracePolyline(ctx, pts, false);
    ctx.strokeStyle = 'rgba(84,208,236,0.17)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([]);
    ctx.stroke();
    // 控制手柄
    ctx.strokeStyle = 'rgba(84,208,236,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(G.p0.x, G.p0.y); ctx.lineTo(G.c1.x, G.c1.y);
    ctx.moveTo(G.p3.x, G.p3.y); ctx.lineTo(G.c2.x, G.c2.y);
    ctx.stroke();
    for (const p of [G.c1, G.c2]) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, TAU);
      ctx.strokeStyle = 'rgba(110,226,247,0.26)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(110,226,247,0.26)';
    for (const p of [G.p0, G.p3]) ctx.fillRect(p.x - 2.2, p.y - 2.2, 4.4, 4.4);
  }
  ctx.restore();
}

function drawRoad(ctx, t) {
  ctx.save();
  // 路面底光
  let g = ctx.createLinearGradient(0, ROAD_Y, 0, 1000);
  g.addColorStop(0, 'rgba(64,205,236,0.13)');
  g.addColorStop(0.32, 'rgba(46,160,200,0.055)');
  g.addColorStop(1, 'rgba(16,70,100,0)');
  ctx.fillStyle = g;
  ctx.fillRect(WX0, ROAD_Y, WW, 158);

  // 发光矢量基线（多层描边模拟柔和辉光）
  const layers = [
    [18, 'rgba(77,232,255,0.05)'],
    [8, 'rgba(77,232,255,0.13)'],
    [3.0, 'rgba(77,232,255,0.72)'],
    [1.25, 'rgba(220,252,255,0.95)'],
  ];
  ctx.lineCap = 'butt';
  for (const l of layers) {
    ctx.beginPath();
    ctx.moveTo(WX0, ROAD_Y);
    ctx.lineTo(WX1, ROAD_Y);
    ctx.strokeStyle = l[1];
    ctx.lineWidth = l[0];
    ctx.stroke();
  }

  // 沿基线流动的光脉冲
  ctx.lineCap = 'round';
  for (let i = 0; i < PULSES.length; i += 1) {
    const p = PULSES[i];
    const x = WX0 + ((p.off + t * 296.296667 * p.sp) % WW);
    const grad = ctx.createLinearGradient(x - p.len, ROAD_Y, x, ROAD_Y);
    grad.addColorStop(0, 'rgba(200,250,255,0)');
    grad.addColorStop(0.72, 'rgba(180,246,255,0.5)');
    grad.addColorStop(1, 'rgba(240,255,255,0.95)');
    ctx.beginPath();
    ctx.moveTo(x - p.len, ROAD_Y);
    ctx.lineTo(x, ROAD_Y);
    ctx.strokeStyle = grad;
    ctx.lineWidth = p.w;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, ROAD_Y, p.w * 1.1, 0, TAU);
    ctx.fillStyle = 'rgba(235,254,255,0.9)';
    ctx.fill();
  }

  // 路面刻度（每 20 / 100 / 500 一档）
  for (let x = Math.ceil(WX0 / 20) * 20; x <= WX1; x += 20) {
    let len = 4;
    let alpha = 0.24;
    let w = 1;
    if (x % 500 === 0) { len = 17; alpha = 0.68; w = 1.3; }
    else if (x % 100 === 0) { len = 9; alpha = 0.46; }
    ctx.beginPath();
    ctx.moveTo(x, ROAD_Y - 2);
    ctx.lineTo(x, ROAD_Y - 2 - len);
    ctx.strokeStyle = 'rgba(126,224,245,' + alpha + ')';
    ctx.lineWidth = w;
    ctx.stroke();
  }

  // 坐标节点
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 11.5px ' + FONT_MONO;
  for (let x = Math.ceil(WX0 / 100) * 100; x <= WX1; x += 100) {
    const major = x % 500 === 0;
    const s = major ? 5.4 : 3.3;
    ctx.save();
    ctx.translate(x, ROAD_Y);
    ctx.beginPath();
    ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.lineTo(-s, 0); ctx.closePath();
    ctx.fillStyle = '#06111C';
    ctx.fill();
    ctx.strokeStyle = major ? 'rgba(200,250,255,0.95)' : 'rgba(110,228,250,0.7)';
    ctx.lineWidth = major ? 1.5 : 1.1;
    ctx.stroke();
    if (major) {
      ctx.beginPath();
      ctx.arc(0, 0, s + 4.6, 0, TAU);
      ctx.strokeStyle = 'rgba(96,226,250,0.34)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.restore();
    if (x % 200 === 0) {
      ctx.fillStyle = 'rgba(130,206,224,0.68)';
      ctx.fillText(String(x), x, ROAD_Y + 21);
    }
  }
  ctx.restore();
}

function drawRuler(ctx, t) {
  ctx.save();
  // 底部标尺：world.x
  const baseY = 950;
  ctx.beginPath();
  ctx.moveTo(WX0, baseY + 0.5);
  ctx.lineTo(WX1, baseY + 0.5);
  ctx.strokeStyle = 'rgba(88,196,224,0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (let x = Math.ceil(WX0 / 20) * 20; x <= WX1; x += 20) {
    let len = 5;
    let alpha = 0.24;
    if (x % 500 === 0) { len = 16; alpha = 0.66; }
    else if (x % 100 === 0) { len = 10; alpha = 0.44; }
    ctx.beginPath();
    ctx.moveTo(x + 0.5, baseY);
    ctx.lineTo(x + 0.5, baseY + len);
    ctx.strokeStyle = 'rgba(112,214,238,' + alpha + ')';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.font = '600 11.5px ' + FONT_MONO;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(118,190,210,0.62)';
  for (let x = Math.ceil(WX0 / 200) * 200; x <= WX1; x += 200) {
    ctx.fillText(String(x), x, baseY + 21);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(94,170,194,0.5)';
  ctx.font = '600 10.5px ' + FONT_MONO;
  ctx.fillText('WORLD.X / LOGICAL PX  ·  SCROLL 1.0×', -1300, baseY + 22);

  // 顶部刻度（位于钉屏菜单栏之下）
  for (let x = Math.ceil(WX0 / 100) * 100; x <= WX1; x += 100) {
    const major = x % 500 === 0;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 30);
    ctx.lineTo(x + 0.5, 30 + (major ? 12 : 6));
    ctx.strokeStyle = major ? 'rgba(112,214,238,0.42)' : 'rgba(112,214,238,0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

/** 世界层入口：舞台已 translate(dx)，此处所有坐标都是居中版块世界坐标。 */
export function drawWorld(ctx, env) {
  const t = env && Number.isFinite(env.t) ? env.t : 0;
  drawBase(ctx);
  withParallax(ctx, env, 0.42, (c) => drawFarAmbience(c, t));
  drawGrid(ctx);
  drawArcs(ctx, t);
  drawGhostCurves(ctx, t);
  drawRoad(ctx, t);
  drawRuler(ctx, t);
}