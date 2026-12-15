/**
 * 版块 19 · 蒸汽波：屏幕固定层的 VHS 扫描线、跟踪噪声撕裂、OSD 与霓虹标题卡。
 * 全部在 withScreenSpace 中调用（屏幕逻辑坐标 x∈[-388.89,1388.89]）。
 * 标题放在画框滑窗安全区 x∈[356,646]、顶部 y∈[18,208]，local 0.5–5.5 完整可读。
 */

import {
  clamp, smoothstep, seededRandom, traceRoundedRect,
  FONT_ZH_SANS, FONT_ZH_SERIF, FONT_EN_SANS, FONT_EN_SERIF, FONT_MONO,
} from '../kit/index.js';

function drawCrtPlate(ctx) {
  // 扫描线：逐条纯色 alpha 填充（实测比整屏缓存图/图案快 3 倍以上）
  ctx.save();
  ctx.fillStyle = 'rgba(5,2,22,0.155)';
  for (let y = 0; y < 1000; y += 4) ctx.fillRect(-392, y, 1784, 1.72);
  ctx.fillStyle = 'rgba(220,250,255,0.044)';
  for (let y = 2.05; y < 1000; y += 4) ctx.fillRect(-392, y, 1784, 0.95);
  // 上下暗角：10 级纯色半透明色带（近似径向暗角）
  for (let i = 0; i < 10; i += 1) {
    const u = i / 10;
    const at = 0.42 * Math.pow(1 - u, 1.8);
    ctx.fillStyle = 'rgba(4,1,22,' + at.toFixed(3) + ')';
    ctx.fillRect(-392, i * 11, 1784, 12);
    const ab = 0.5 * Math.pow(1 - u, 1.8);
    ctx.fillStyle = 'rgba(4,1,22,' + ab.toFixed(3) + ')';
    ctx.fillRect(-392, 1000 - (i + 1) * 11, 1784, 12);
  }
  // 左右色差边带（纯色窄条 + 两层渐弱色带）
  ctx.fillStyle = 'rgba(70,240,255,0.15)';
  ctx.fillRect(-392, 0, 30, 1000);
  ctx.fillStyle = 'rgba(70,240,255,0.06)';
  ctx.fillRect(-362, 0, 26, 1000);
  ctx.fillStyle = 'rgba(255,70,210,0.15)';
  ctx.fillRect(1362, 0, 30, 1000);
  ctx.fillStyle = 'rgba(255,70,210,0.06)';
  ctx.fillRect(1336, 0, 26, 1000);
  ctx.restore();
}

const NOISE_ROW = (() => {
  const rnd = seededRandom('vapor-tracking-noise-row');
  const arr = [];
  for (let i = 0; i < 34; i += 1) {
    arr.push({ x: -400 + rnd() * 1810, w: 16 + rnd() * 90, y: 930 + rnd() * 20, a: 0.15 + rnd() * 0.4 });
  }
  return arr;
})();

function crtBackground(ctx, state) {
  // 滚动亮带（模拟 VHS 磁头扫描）；扫描线/暗角/色差边带由 drawCrtPlate 的纯色填充承担
  const y = ((state.tDraw * 140) % 1260) - 110;
  const g = ctx.createLinearGradient(0, y, 0, y + 96);
  g.addColorStop(0, 'rgba(180,245,255,0)');
  g.addColorStop(0.42, 'rgba(180,245,255,0.055)');
  g.addColorStop(0.55, 'rgba(255,210,250,0.075)');
  g.addColorStop(1, 'rgba(180,245,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-400, y, 1800, 96);
}

function tearBands(ctx, state) {
  const I = state.intensity;
  if (I <= 0.02) return;
  ctx.save();
  for (let k = 0; k < state.tears.length; k += 1) {
    const tr = state.tears[k];
    const a = tr.strength * I;
    // 深色丢帧带
    ctx.fillStyle = 'rgba(5,1,24,' + (0.34 * a).toFixed(3) + ')';
    ctx.fillRect(-392, tr.y, 1784, tr.h);
    // 青色/品红色散条
    ctx.fillStyle = 'rgba(70,242,255,' + (0.32 * a).toFixed(3) + ')';
    ctx.fillRect(-392 + tr.dx, tr.y, 1784, Math.max(1.4, tr.h * 0.32));
    ctx.fillStyle = 'rgba(255,70,212,' + (0.32 * a).toFixed(3) + ')';
    ctx.fillRect(-392 - tr.dx * 0.75, tr.y + tr.h * 0.62, 1784, Math.max(1.3, tr.h * 0.32));
    // 白色噪声短线
    const rnd = seededRandom('vapor-tear-noise-' + state.glitchKey + '-' + k);
    for (let i = 0; i < 7; i += 1) {
      const nx = -390 + rnd() * 1780;
      const nw = 14 + rnd() * 110;
      ctx.fillStyle = 'rgba(240,252,255,' + ((0.28 + rnd() * 0.5) * a).toFixed(3) + ')';
      ctx.fillRect(nx, tr.y + rnd() * Math.max(1, tr.h - 1.4), nw, 1.5);
    }
  }
  ctx.restore();
}

function cornerMarks(ctx) {
  ctx.save();
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'square';
  const L = 26;
  const m = 20;
  const corners = [[-372, 22, 1, 1], [1372, 22, -1, 1], [-372, 978, 1, -1], [1372, 978, -1, -1]];
  for (const [x, y, sx, sy] of corners) {
    ctx.strokeStyle = 'rgba(130,247,255,0.6)';
    ctx.beginPath();
    ctx.moveTo(x + sx * L, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + sy * L);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,110,228,0.5)';
    ctx.beginPath();
    ctx.moveTo(x + sx * L * 0.45, y + sy * 3.5);
    ctx.lineTo(x + sx * 3.5, y + sy * 3.5);
    ctx.lineTo(x + sx * 3.5, y + sy * L * 0.45);
    ctx.stroke();
  }
  ctx.restore();
}

function shadowText(ctx, text, x, y, fill, opts = {}) {
  ctx.save();
  ctx.font = opts.font;
  ctx.textAlign = opts.align || 'left';
  ctx.textBaseline = opts.baseline || 'alphabetic';
  if (opts.letterSpacing !== undefined) ctx.letterSpacing = opts.letterSpacing;
  ctx.fillStyle = 'rgba(255,60,200,0.75)';
  ctx.fillText(text, x + 1.8, y + 1.2);
  ctx.fillStyle = 'rgba(70,240,255,0.75)';
  ctx.fillText(text, x - 1.3, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawOsd(ctx, state) {
  const local = state.local;
  ctx.save();
  ctx.globalAlpha = 0.94;
  // 左上：播放状态
  shadowText(ctx, '▶ PLAY', -334, 50, '#f2fdff', { font: '700 22px ' + FONT_MONO, letterSpacing: '2px' });
  ctx.save();
  ctx.fillStyle = 'rgba(130,247,255,0.9)';
  ctx.font = '700 13px ' + FONT_MONO;
  ctx.letterSpacing = '1.8px';
  ctx.fillText('SP  ·  TAPE 19  ·  HI-FI', -332, 72);
  ctx.restore();
  // 右上：时间码
  const secs = clamp(Math.floor(clamp(local, 0, 6)), 0, 6);
  shadowText(ctx, '0:19:' + String(secs).padStart(2, '0'), 1352, 50, '#f2fdff', { font: '700 22px ' + FONT_MONO, align: 'right', letterSpacing: '2px' });
  ctx.save();
  ctx.fillStyle = 'rgba(255,178,244,0.88)';
  ctx.font = '700 13px ' + FONT_MONO;
  ctx.textAlign = 'right';
  ctx.letterSpacing = '1.8px';
  ctx.fillText('STEREO  ·  PAL  ·  19', 1352, 72);
  ctx.restore();

  // 底部跟踪噪声行
  ctx.save();
  for (const n of NOISE_ROW) {
    ctx.fillStyle = 'rgba(235,252,255,' + n.a.toFixed(3) + ')';
    ctx.fillRect(n.x, n.y, n.w, 1.4);
  }
  ctx.restore();

  // 右下角小字
  ctx.save();
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(230,250,255,0.7)';
  ctx.font = '600 13px ' + FONT_MONO;
  ctx.letterSpacing = '1.5px';
  ctx.fillText('VHS-C  ·  SP  ·  TRACKING AUTO', 1352, 930);
  ctx.restore();

  // 底部居中：磁带状态胶囊
  let label = '▶ 正常播放 · RATE 1.0000×';
  let accent = 'rgba(140,246,255,0.95)';
  if (state.loopActive) {
    label = '▮▮ 跳针 LOOP ' + String(state.loopIndex + 1).padStart(2, '0') + '/04 · 0.25s';
    accent = 'rgba(255,180,244,0.98)';
  } else if (state.entryEnv > 0.04) {
    label = '▼ 磁带减速 TAPE SLOW · RATE 0.7937×';
    accent = 'rgba(140,246,255,0.98)';
  } else if (state.exitEnv > 0.04) {
    label = '▲ 磁带加速 TAPE FAST · RATE 1.0000×';
    accent = 'rgba(255,214,150,0.98)';
  }
  ctx.save();
  ctx.font = '700 17px ' + FONT_ZH_SANS;
  const tw = ctx.measureText(label).width;
  const w = tw + 46;
  const x = 500 - w / 2;
  const y = 934;
  const pulse = state.loopActive ? 0.75 + 0.25 * Math.sin(local * 38) : 1;
  ctx.globalAlpha = 0.9 * pulse;
  ctx.fillStyle = 'rgba(13,5,40,0.72)';
  ctx.beginPath();
  traceRoundedRect(ctx, x, y, w, 34, 8);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  traceRoundedRect(ctx, x, y, w, 34, 8);
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 500, y + 18.5);
  ctx.restore();

  ctx.restore();
}

export function drawVaporOverlay(ctx, state) {
  ctx.save();
  crtBackground(ctx, state);
  tearBands(ctx, state);
  drawCrtPlate(ctx);
  cornerMarks(ctx);
  drawOsd(ctx, state);
  ctx.restore();
}

export function drawVaporTitle(ctx, state) {
  const local = state.local;
  const aIn = smoothstep(0.02, 0.42, local);
  const aOut = 1 - smoothstep(5.58, 5.94, local);
  const alpha = clamp(aIn * aOut, 0, 1);
  if (alpha <= 0.004) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  // 轻微磁带抖动
  const j = state.loopActive ? Math.sin(local * 71 + 0.4) * 1.4 * state.loopPulse : 0;
  ctx.translate(500 + j, 0);

  // 背景柔光衬底，保证文字与天空/太阳边沿分离
  ctx.save();
  ctx.translate(0, 108);
  ctx.scale(1, 0.52);
  const bg = ctx.createRadialGradient(0, 0, 20, 0, 0, 235);
  bg.addColorStop(0, 'rgba(14,4,48,0.6)');
  bg.addColorStop(0.62, 'rgba(14,4,48,0.36)');
  bg.addColorStop(1, 'rgba(14,4,48,0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(0, 0, 235, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 顶部小标
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 10px ' + FONT_ZH_SANS;
  ctx.letterSpacing = '1.4px';
  ctx.fillStyle = 'rgba(255,232,255,0.82)';
  ctx.fillText('— 夜间放送 · NIGHT BROADCAST · CH.19 —', 1, 24);
  ctx.restore();

  // 主标题：蒸汽波（三层色散 + 铬金属渐变）
  const zh = '蒸汽波';
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '900 70px ' + FONT_ZH_SANS;
  ctx.letterSpacing = '2px';
  // 外发光
  ctx.save();
  ctx.shadowColor = 'rgba(255,70,215,0.95)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = 'rgba(255,180,248,0.55)';
  ctx.fillText(zh, 0, 103);
  ctx.restore();
  // 暗色描边打底
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(24,6,68,0.92)';
  ctx.lineWidth = 7;
  ctx.strokeText(zh, 0, 103);
  // 色散重影
  ctx.save();
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = '#ff3cc0';
  ctx.fillText(zh, 3.6, 105.2);
  ctx.fillStyle = '#3fefff';
  ctx.fillText(zh, -2.8, 102.6);
  ctx.restore();
  // 主渐变
  const zg = ctx.createLinearGradient(0, 48, 0, 108);
  zg.addColorStop(0, '#ffffff');
  zg.addColorStop(0.3, '#c5fbff');
  zg.addColorStop(0.56, '#e7e2ff');
  zg.addColorStop(0.8, '#ffd3f7');
  zg.addColorStop(1, '#ff9de8');
  ctx.fillStyle = zg;
  ctx.fillText(zh, 0, 103);
  // 上缘高光
  ctx.save();
  ctx.globalAlpha = 0.55;
  const hg = ctx.createLinearGradient(0, 50, 0, 76);
  hg.addColorStop(0, 'rgba(255,255,255,0.9)');
  hg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hg;
  ctx.fillText(zh, 0, 103);
  ctx.restore();
  ctx.restore();

  // 小星芒
  const star = (x, y, r, a) => {
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.fillStyle = '#fff8d6';
    ctx.beginPath();
    ctx.moveTo(x, y - r * 2);
    ctx.quadraticCurveTo(x + r * 0.2, y - r * 0.2, x + r * 2, y);
    ctx.quadraticCurveTo(x + r * 0.2, y + r * 0.2, x, y + r * 2);
    ctx.quadraticCurveTo(x - r * 0.2, y + r * 0.2, x - r * 2, y);
    ctx.quadraticCurveTo(x - r * 0.2, y - r * 0.2, x, y - r * 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  star(-127, 82, 5.2, 0.95);
  star(129, 72, 4.2, 0.85);
  star(-112, 58, 2.8, 0.7);
  star(122, 164, 3.4, 0.8);

  // 分隔霓虹线
  ctx.save();
  const lg = ctx.createLinearGradient(-128, 0, 128, 0);
  lg.addColorStop(0, 'rgba(130,246,255,0)');
  lg.addColorStop(0.25, 'rgba(130,246,255,0.9)');
  lg.addColorStop(0.5, 'rgba(255,255,255,0.95)');
  lg.addColorStop(0.75, 'rgba(255,155,238,0.9)');
  lg.addColorStop(1, 'rgba(255,155,238,0)');
  ctx.strokeStyle = lg;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-128, 121);
  ctx.lineTo(-10, 121);
  ctx.moveTo(10, 121);
  ctx.lineTo(128, 121);
  ctx.stroke();
  ctx.fillStyle = '#fff6ff';
  ctx.beginPath();
  ctx.moveTo(0, 115);
  ctx.lineTo(6, 121);
  ctx.lineTo(0, 127);
  ctx.lineTo(-6, 121);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 英文标题 Vaporwave
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 30px ' + FONT_EN_SANS;
  ctx.letterSpacing = '7px';
  ctx.save();
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = '#ff4ac6';
  ctx.fillText('Vaporwave', 2.4, 150.5);
  ctx.fillStyle = '#40ecff';
  ctx.fillText('Vaporwave', -1.8, 149.2);
  ctx.restore();
  const eg = ctx.createLinearGradient(-116, 0, 116, 0);
  eg.addColorStop(0, '#9df8ff');
  eg.addColorStop(0.45, '#ffffff');
  eg.addColorStop(1, '#ffd2fa');
  ctx.fillStyle = eg;
  ctx.fillText('Vaporwave', 0, 149.6);
  ctx.restore();

  // 年代胶囊 + 片假名装饰
  ctx.save();
  ctx.textBaseline = 'middle';
  const pillW = 86;
  const pillX = -123;
  const pillY = 182;
  ctx.save();
  ctx.globalAlpha = alpha * 0.9;
  const pg = ctx.createLinearGradient(pillX, 0, pillX + pillW, 0);
  pg.addColorStop(0, 'rgba(18,7,54,0.8)');
  pg.addColorStop(1, 'rgba(46,11,86,0.8)');
  ctx.fillStyle = pg;
  ctx.beginPath();
  traceRoundedRect(ctx, pillX, pillY, pillW, 27, 13);
  ctx.fill();
  ctx.strokeStyle = 'rgba(130,246,255,0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  traceRoundedRect(ctx, pillX, pillY, pillW, 27, 13);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,140,235,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  traceRoundedRect(ctx, pillX + 2.6, pillY + 2.6, pillW - 5.2, 21.8, 10);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '700 20px ' + FONT_MONO;
  ctx.letterSpacing = '1px';
  ctx.fillStyle = '#eafdff';
  ctx.fillText('2010s', pillX + pillW / 2 + 0.5, pillY + 14.6);
  ctx.restore();
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = '600 15px ' + FONT_ZH_SANS;
  ctx.letterSpacing = '1px';
  const kana = 'ヴェイパーウェイヴ';
  ctx.fillStyle = 'rgba(255,80,210,0.8)';
  ctx.fillText(kana, -24 + 1.2, 196.8);
  ctx.fillStyle = 'rgba(154,250,255,0.96)';
  ctx.fillText(kana, -24, 195.6);
  ctx.restore();

  ctx.restore();
}