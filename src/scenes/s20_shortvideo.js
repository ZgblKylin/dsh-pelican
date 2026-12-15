/**
 * s20 竖屏短视频 Vertical Short Video（2020 年代）
 * 画面收窄为居中 9:16 竖屏（x 221..779, y 4..996），两侧深色编辑式黑边承载清晰标题卡。
 * 竖屏内为明亮现代街区跟拍：动态远景楼群、中景店铺与行道树、柏油标线与绿色骑行道，
 * 整屏由共享 pose 重绘为现代网红骑行鹈鹕与时尚公路车；叠加完全虚构的「瞬映」App 界面、
 * 点赞红心、评论弹幕与底部播放进度（= local/6，本地 6s 走满）。
 */
import {
  getCached, makeCanvas, seededRandom, clamp, lerp, smoothstep, TAU,
  roundRectPath, traceSmooth, drawText, hash01, starPath,
} from '../kit/index.js';
import {
  computePose, bodyPath, headPath, wingPath, tailPath, pouchPath, upperBillPath, lowerBillPath,
  featherPath, spokeSegments,
} from '../rig/index.js';

const VX = -389, VW = 1778, VH = 1000;
const PX = 221, PY = 4, PW = 558, PH = 992, PR = 28;
const S20_START = 119;
const C = {
  ink: '#16263f', ink2: '#243a5a', white: '#ffffff', cream: '#fff8ec', blueShade: '#b7d8f0', blueDeep: '#7fb1dc',
  bill: '#ffb347', billHi: '#ffe08a', billDeep: '#ff8644', pouch: '#ffbb4f', pouchShade: '#ff9643', pouchDeep: '#ff7546',
  leg: '#ff9d3d', legShade: '#e47e2d', legHi: '#ffd07a',
  coral: '#ff6b6b', orange: '#ff9d62', yellow: '#ffd166', teal: '#22cdc5', aqua: '#5fe1e6', sky: '#3f9ff0', violet: '#8b7cff',
  tire: '#1e2b40', rimA: '#52e3e6', rimB: '#2f8fea', rimC: '#9a83ff', frameDark: '#1a3050',
  pink: '#ff5e8a', red: '#ff4d6d', gold: '#ffcf4a',
};
const clamp01 = (u) => (u < 0 ? 0 : u > 1 ? 1 : u);

// ============================================================
// 通用缓存与绘制小工具
// ============================================================
function heartShape(ctx, cx, cy, s, rot = 0) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, s * 0.92);
  ctx.bezierCurveTo(-s * 1.3, s * 0.1, -s * 1.08, -s * 0.86, -s * 0.42, -s * 0.55);
  ctx.bezierCurveTo(-s * 0.16, -s * 0.4, 0, -s * 0.18, 0, -s * 0.04);
  ctx.bezierCurveTo(0, -s * 0.18, s * 0.16, -s * 0.4, s * 0.42, -s * 0.55);
  ctx.bezierCurveTo(s * 1.08, -s * 0.86, s * 1.3, s * 0.1, 0, s * 0.92);
  ctx.closePath(); ctx.restore();
}

function ribbonPath(ctx, pts, widths) {
  const n = pts.length; if (n < 2) return;
  const P = pts.map(p => Array.isArray(p) ? { x: p[0], y: p[1] } : p);
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const p = P[i], a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dy = b.y - a.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const w = (Array.isArray(widths) ? widths[i] : widths) / 2;
    L.push([p.x - dy * w, p.y + dx * w]); R.push([p.x + dy * w, p.y - dx * w]);
  }
  ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(L[i][0], L[i][1]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
  ctx.closePath();
}

// ============================================================
// 两侧黑边：深色渐变 + 光晕 + 细点阵 + 胶片划痕
// ============================================================
function paintWings(g) {
  g.save(); g.translate(-VX, 0);
  const bg = g.createLinearGradient(0, 0, 0, VH);
  bg.addColorStop(0, '#05050b'); bg.addColorStop(0.5, '#0d0c17'); bg.addColorStop(1, '#06060e');
  g.fillStyle = bg; g.fillRect(VX, 0, VW, VH);
  const blob = (x, y, r, col) => { const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2); };
  blob(-60, 850, 470, 'rgba(255,62,140,0.22)'); blob(155, 120, 300, 'rgba(120,90,255,0.16)');
  blob(1110, 820, 470, 'rgba(45,205,255,0.16)'); blob(1290, 120, 350, 'rgba(255,185,80,0.10)');
  blob(-200, 260, 320, 'rgba(255,110,180,0.10)');
  // 细点阵
  g.fillStyle = 'rgba(255,255,255,0.055)';
  for (let y = 20; y < VH; y += 34) for (let x = -380 + (Math.round(y / 34) % 2) * 17; x < 1389; x += 34) {
    if (x > 195 && x < 805) continue;
    g.beginPath(); g.arc(x, y, 1.1, 0, TAU); g.fill();
  }
  // 斜线
  g.strokeStyle = 'rgba(255,255,255,0.026)'; g.lineWidth = 1;
  for (let i = -10; i < 24; i++) { g.beginPath(); g.moveTo(-389 + i * 72, 0); g.lineTo(-389 + i * 72 + 380, 1000); g.stroke(); }
  // 划痕与颗粒
  const rng = seededRandom(20201);
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : 0;
    const x = side ? 800 + rng() * 580 : VX + rng() * 600;
    const y = rng() * 860, len = 30 + rng() * 200;
    g.strokeStyle = i % 3 === 0 ? 'rgba(255,120,180,' + (0.05 + rng() * 0.1).toFixed(3) + ')' : 'rgba(255,255,255,' + (0.03 + rng() * 0.07).toFixed(3) + ')';
    g.lineWidth = 0.6 + rng() * 0.9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - 0.5) * 10, y + len); g.stroke();
  }
  for (let i = 0; i < 520; i++) {
    const side = rng() < 0.5;
    const x = side ? VX + rng() * 600 : 795 + rng() * 590;
    g.fillStyle = 'rgba(255,255,255,' + (0.03 + rng() * 0.06).toFixed(3) + ')';
    g.fillRect(x, rng() * VH, 1.2 + rng(), 1.2 + rng());
  }
  // 竖排胶片边码
  g.save(); g.translate(806, 0); g.rotate(0); g.restore();
  g.restore();
}

function drawLeftWing(ctx, t, local) {
  const cx = -82;
  ctx.save();
  // 巨大描边底纹 20
  ctx.font = '900 330px Impact, "Arial Black", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(255,255,255,0.055)';
  ctx.strokeText('20', cx + 8, 590);
  // 顶部小标签
  drawText(ctx, 'CHAPTER 20 / 21', cx, 292, { size: 16, weight: '700', family: 'mono', color: '#ff86b6', align: 'center', letterSpacing: 4 });
  ctx.save();
  ctx.strokeStyle = 'rgba(255,134,182,0.55)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(cx - 26, 314); ctx.lineTo(cx - 150, 314); ctx.moveTo(cx + 26, 314); ctx.lineTo(cx + 150, 314); ctx.stroke();
  ctx.restore();
  const dotg = ctx.createLinearGradient(cx - 5, 0, cx + 5, 0); dotg.addColorStop(0, '#ff5d8a'); dotg.addColorStop(1, '#ffd166');
  ctx.fillStyle = dotg; ctx.beginPath(); ctx.arc(cx, 314, 4, 0, TAU); ctx.fill();

  // 中文大标题
  const fg = ctx.createLinearGradient(cx - 190, 386, cx + 190, 476);
  fg.addColorStop(0, '#ffffff'); fg.addColorStop(0.55, '#fff0f7'); fg.addColorStop(1, '#bff7ff');
  drawText(ctx, '竖屏短视频', cx, 462, { size: 74, weight: '900', family: 'hei', color: fg, align: 'center', letterSpacing: 2, shadowColor: 'rgba(255,75,155,0.55)', shadowBlur: 26, shadowOffsetY: 4 });
  // 彩色下划线
  const ul = ctx.createLinearGradient(cx - 250, 0, cx + 250, 0);
  ul.addColorStop(0, 'rgba(255,93,138,0)'); ul.addColorStop(0.18, '#ff5d8a'); ul.addColorStop(0.5, '#ffd166'); ul.addColorStop(0.82, '#4fe7ff'); ul.addColorStop(1, 'rgba(79,231,255,0)');
  ctx.fillStyle = ul; ctx.fillRect(cx - 250, 488, 500, 3.2);
  // 英文名 + 年代
  drawText(ctx, 'VERTICAL SHORT VIDEO', cx, 530, { size: 23, weight: '700', family: 'hei', color: '#84f3ff', align: 'center', letterSpacing: 4.2, shadowColor: 'rgba(50,220,255,0.35)', shadowBlur: 12 });
  drawText(ctx, '2020 年代 · 移动影像时代', cx, 575, { size: 27, weight: '700', family: 'hei', color: '#ffd166', align: 'center', letterSpacing: 1.4 });
  drawText(ctx, '9:16 竖屏  ·  60 FPS  ·  算法推荐  ·  跟拍镜头', cx, 616, { size: 16.5, weight: '500', family: 'hei', color: 'rgba(230,240,255,0.62)', align: 'center', letterSpacing: 0.8 });

  // 下方元信息
  const metaY = 878;
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(cx - 200, metaY - 34, 400, 1);
  drawText(ctx, '第 20 份答卷 / 21', cx, metaY, { size: 18, weight: '600', family: 'mono', color: 'rgba(255,255,255,0.55)', align: 'center', letterSpacing: 2.4 });
  drawText(ctx, '竖屏之内，世界跟着你走。', cx, metaY + 36, { size: 18, weight: '500', family: 'hei', color: 'rgba(255,214,232,0.62)', align: 'center', letterSpacing: 1.6 });
  ctx.restore();
}

function drawRightWing(ctx, t, local) {
  const cx = 1084;
  ctx.save();
  // 巨大描边 9:16
  ctx.save();
  ctx.font = '900 150px Impact, "Arial Black", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(120,240,255,0.2)';
  ctx.strokeText('9:16', cx, 392);
  ctx.fillStyle = 'rgba(120,240,255,0.04)'; ctx.fillText('9:16', cx, 392);
  ctx.restore();
  drawText(ctx, 'FEED 20  ·  FOR YOU', cx, 118, { size: 16, weight: '700', family: 'mono', color: '#7ff0ff', align: 'center', letterSpacing: 4.2 });
  drawText(ctx, '竖屏 · 沉浸 · 一滑到底', cx, 470, { size: 26, weight: '700', family: 'hei', color: 'rgba(255,255,255,0.88)', align: 'center', letterSpacing: 2.2 });
  drawText(ctx, '「 一屏之内，世界跟着你走。 」', cx, 512, { size: 18, weight: '500', family: 'hei', color: 'rgba(220,235,255,0.58)', align: 'center', letterSpacing: 1.2 });

  // 随节拍跳动的均衡器
  const bars = 30, bw = 7, gap = 5.4, total = bars * bw + (bars - 1) * gap;
  const x0 = cx - total / 2, baseY = 670;
  for (let i = 0; i < bars; i++) {
    const u = i / (bars - 1);
    const env = 0.35 + 0.65 * Math.sin(Math.PI * u);
    const a = Math.abs(Math.sin(t * 5.2 + i * 0.72)) * 0.7 + Math.abs(Math.sin(t * 2.3 + i * 0.31)) * 0.3;
    const hh = 8 + 72 * a * env;
    const col = u < 0.33 ? '#ff5d8a' : u < 0.66 ? '#ffd166' : '#4fe7ff';
    ctx.fillStyle = col;
    ctx.beginPath(); roundRectPath(ctx, x0 + i * (bw + gap), baseY - hh, bw, hh, 3.5); ctx.fill();
    ctx.globalAlpha = 0.16;
    ctx.beginPath(); roundRectPath(ctx, x0 + i * (bw + gap), baseY + 8, bw, hh * 0.45, 3.5); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fillRect(x0, baseY + 4, total, 1.3);
  drawText(ctx, '12.8 万赞  ·  2046 评论  ·  8721 分享', cx, 742, { size: 19, weight: '600', family: 'hei', color: '#ff9fbe', align: 'center', letterSpacing: 1.4 });
  drawText(ctx, 'UP NEXT  →  现代极简 SVG 矢量', cx, 790, { size: 16, weight: '600', family: 'mono', color: 'rgba(160,236,255,0.65)', align: 'center', letterSpacing: 2.4 });

  // 取景框角标
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  const bx0 = cx - 262, bx1 = cx + 262, by0 = 250, by1 = 900, L = 28;
  for (const [x, y, sx, sy] of [[bx0, by0, 1, 1], [bx1, by0, -1, 1], [bx0, by1, 1, -1], [bx1, by1, -1, -1]]) {
    ctx.beginPath(); ctx.moveTo(x + sx * L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * L); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.font = '600 13px Consolas, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('REC ●  00:0' + Math.max(0, Math.min(6, Math.floor(local))) + ' / 00:06', bx0 + 4, by0 - 12);
  ctx.textAlign = 'right'; ctx.fillText('9:16 · 1080 × 1920 · 60fps', bx1 - 4, by0 - 12);
  ctx.restore();
}

// ============================================================
// 竖屏内：天空缓存
// ============================================================
function cloud(g, x, y, s, a = 1) {
  g.save(); g.globalAlpha *= a;
  g.fillStyle = 'rgba(170,218,245,0.85)';
  g.beginPath();
  g.ellipse(x + 2, y + 8 * s, 62 * s, 15 * s, 0, 0, TAU); g.fill();
  g.fillStyle = '#ffffff';
  for (const [ox, oy, r] of [[-36, 4, 22], [-12, -10, 27], [18, -12, 25], [40, 2, 20], [4, 8, 24]]) {
    g.beginPath(); g.arc(x + ox * s, y + oy * s, r * s, 0, TAU); g.fill();
  }
  g.restore();
}

function buildSky20() {
  return getCached('s20_sky_v2', 558, 800, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 720);
    sky.addColorStop(0, '#4ec8ff'); sky.addColorStop(0.32, '#86e2ff'); sky.addColorStop(0.62, '#c9f4ff');
    sky.addColorStop(0.86, '#fff0d2'); sky.addColorStop(1, '#ffe5c0');
    g.fillStyle = sky; g.fillRect(0, 0, 558, 800);
    // 太阳
    let rg = g.createRadialGradient(486, 166, 10, 486, 166, 190);
    rg.addColorStop(0, 'rgba(255,247,190,0.85)'); rg.addColorStop(0.3, 'rgba(255,235,160,0.35)'); rg.addColorStop(1, 'rgba(255,235,160,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(486, 166, 190, 0, TAU); g.fill();
    const sg = g.createLinearGradient(0, 120, 0, 214);
    sg.addColorStop(0, '#fffbd0'); sg.addColorStop(0.55, '#ffe26a'); sg.addColorStop(1, '#ffb45c');
    g.fillStyle = sg; g.beginPath(); g.arc(486, 166, 46, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2.2; g.beginPath(); g.arc(486, 166, 58, 0, TAU); g.stroke();
    // 云
    cloud(g, 100, 160, 1.18); cloud(g, 355, 250, 0.82, 0.95); cloud(g, 44, 345, 0.62, 0.9);
    cloud(g, 470, 390, 0.74, 0.9); cloud(g, 296, 102, 0.56, 0.92); cloud(g, 180, 470, 0.42, 0.8);
    // 地平线薄雾
    const hz = g.createLinearGradient(0, 560, 0, 720);
    hz.addColorStop(0, 'rgba(255,247,224,0)'); hz.addColorStop(1, 'rgba(255,243,215,0.78)');
    g.fillStyle = hz; g.fillRect(0, 560, 558, 240);
    // 飞鸟剪影
    g.strokeStyle = 'rgba(60,120,160,0.55)'; g.lineWidth = 2; g.lineCap = 'round';
    for (const [x, y, s] of [[214, 208, 1], [240, 184, 0.72], [262, 220, 0.55], [412, 140, 0.7]]) {
      g.beginPath(); g.moveTo(x - 9 * s, y); g.quadraticCurveTo(x - 4 * s, y - 6 * s, x, y); g.quadraticCurveTo(x + 4 * s, y - 6 * s, x + 9 * s, y); g.stroke();
    }
  });
}

// ============================================================
// 远景天际线缓存（浅蓝粉彩）
// ============================================================
function buildFar20() {
  return getCached('s20_farsky_v2', 840, 380, (g) => {
    const rng = seededRandom(20202), base = 380;
    const pal = ['#9bd9f4', '#86cfee', '#b6e6fb', '#a4dbf4', '#c3eafb', '#8dd3f0', '#d0eefa'];
    let x = -8;
    let idx = 0;
    while (x < 840) {
      const w = 44 + rng() * 54, h = 120 + rng() * 195;
      const col = pal[idx % pal.length];
      g.fillStyle = col; g.globalAlpha = 0.88;
      const top = base - h;
      // 楼体
      g.beginPath(); roundRectPath(g, x, top, w, h + 10, 4); g.fill();
      // 右侧暗面
      g.fillStyle = 'rgba(70,130,180,0.14)'; g.fillRect(x + w * 0.62, top + 4, w * 0.38, h + 4);
      // 屋顶造型
      const style = idx % 5;
      if (style === 0) { g.fillStyle = col; g.beginPath(); g.moveTo(x + 4, top); g.lineTo(x + w / 2, top - 26); g.lineTo(x + w - 4, top); g.closePath(); g.fill(); }
      else if (style === 1) { g.fillRect(x + w / 2 - 2, top - 24, 4, 24); g.beginPath(); g.arc(x + w / 2, top - 25, 4, 0, TAU); g.fill(); }
      else if (style === 2) { g.fillStyle = '#a9dff5'; g.beginPath(); g.ellipse(x + w / 2, top, w * 0.28, 16, 0, Math.PI, 0); g.fill(); }
      else if (style === 3) { g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(x + 8, top - 12, w - 16, 14); }
      // 窗格
      g.fillStyle = 'rgba(255,255,255,0.38)';
      const cols = Math.max(2, Math.floor(w / 16));
      for (let r = 0; r < Math.floor(h / 18); r++) for (let c = 0; c < cols; c++) {
        if ((r * 7 + c * 3 + idx) % 5 === 0) continue;
        g.fillRect(x + 7 + c * ((w - 14) / cols), top + 12 + r * 18, Math.max(3, (w - 14) / cols - 5), 7);
      }
      x += w + 2 + rng() * 8; idx++;
    }
    g.globalAlpha = 1;
    // 天际线薄雾
    const hz = g.createLinearGradient(0, 230, 0, 380);
    hz.addColorStop(0, 'rgba(213,244,255,0)'); hz.addColorStop(1, 'rgba(226,247,255,0.8)');
    g.fillStyle = hz; g.fillRect(0, 220, 840, 170);
  });
}

// ============================================================
// 中景店铺缓存
// ============================================================
function windowGrid(g, x, top, w, h, cols, rows, ww, wh, gx, gy) {
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const wx = x + gx + c * (ww + (w - gx * 2 - cols * ww) / Math.max(1, cols - 1)) * 1;
    const wy = top + gy + r * (wh + (h - gy - 100 - rows * wh) / Math.max(1, rows - 1));
    // 玻璃
    const gg = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
    gg.addColorStop(0, '#e9fcff'); gg.addColorStop(0.55, '#a9e4fb'); gg.addColorStop(1, '#6fc5ee');
    g.fillStyle = gg; g.beginPath(); roundRectPath(g, wx, wy, ww, wh, 4); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2; g.stroke();
    // 窗中框
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(wx + ww * 0.5, wy + 2); g.lineTo(wx + ww * 0.5, wy + wh - 2); g.moveTo(wx + 2, wy + wh * 0.52); g.lineTo(wx + ww - 2, wy + wh * 0.52); g.stroke();
    // 玻璃斜高光
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.moveTo(wx + 3, wy + wh - 4); g.lineTo(wx + ww * 0.42, wy + 3); g.lineTo(wx + ww * 0.62, wy + 3); g.lineTo(wx + ww * 0.2, wy + wh - 4); g.closePath(); g.fill();
    // 窗台
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(wx - 3, wy + wh + 1, ww + 6, 3.5);
    if ((r + c) % 3 === 0) { // 花箱
      g.fillStyle = '#c97a58'; g.beginPath(); roundRectPath(g, wx - 1, wy + wh + 4, ww + 2, 8, 2.5); g.fill();
      g.fillStyle = '#45b88a'; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(wx + 4 + k * (ww - 8) / 3, wy + wh + 2 - (k % 2) * 3, 4.4, 0, TAU); g.fill(); }
      g.fillStyle = '#ffde6a'; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(wx + 7 + k * (ww - 12) / 2, wy + wh + 1 - (k % 2) * 2, 2, 0, TAU); g.fill(); }
    }
  }
}

function drawBuilding20(g, s) {
  const { x, w, h, wall, shade, signBg, signFg, name, accent } = s;
  const base = 500, top = base - h;
  g.save();
  // 主体
  g.fillStyle = wall; g.beginPath(); roundRectPath(g, x, top, w, h + 10, 10); g.fill();
  // 侧影
  g.fillStyle = shade; g.globalAlpha = 0.55; g.fillRect(x + w - 16, top + 10, 16, h - 4); g.globalAlpha = 1;
  // 顶部女儿墙
  g.fillStyle = shade; g.beginPath(); roundRectPath(g, x - 5, top - 10, w + 10, 20, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.45)'; g.fillRect(x + 6, top - 4, w - 12, 3.5);
  // 顶部设施
  if (s.roof === 'tank') {
    g.fillStyle = shade; g.fillRect(x + 34, top - 44, 38, 36); g.beginPath(); g.ellipse(x + 53, top - 44, 19, 7, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.32)'; g.fillRect(x + 39, top - 40, 5, 28);
    g.fillStyle = shade; g.fillRect(x + 36, top - 10, 4, 12); g.fillRect(x + 66, top - 10, 4, 12);
  } else if (s.roof === 'antenna') {
    g.strokeStyle = shade; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + w * 0.68, top - 8); g.lineTo(x + w * 0.68, top - 62); g.stroke();
    g.lineWidth = 2.4; g.beginPath(); g.moveTo(x + w * 0.68 - 16, top - 40); g.lineTo(x + w * 0.68 + 16, top - 40); g.moveTo(x + w * 0.68 - 11, top - 50); g.lineTo(x + w * 0.68 + 11, top - 50); g.stroke();
    g.fillStyle = accent; g.beginPath(); g.arc(x + w * 0.68, top - 65, 5, 0, TAU); g.fill();
  } else if (s.roof === 'garden') {
    for (let i = 0; i < 7; i++) {
      const bx = x + 26 + i * ((w - 52) / 6), br = 11 + (i % 3) * 4;
      g.fillStyle = i % 2 ? '#3fbf8a' : '#58d59a'; g.beginPath(); g.arc(bx, top - 12 - (i % 2) * 4, br, 0, TAU); g.fill();
      g.fillStyle = '#a7efb9'; g.beginPath(); g.arc(bx - 3, top - 16 - (i % 2) * 4, br * 0.35, 0, TAU); g.fill();
    }
    g.fillStyle = accent; g.fillRect(x + 22, top - 16, w - 44, 7); g.beginPath(); roundRectPath(g, x + 22, top - 20, w - 44, 9, 3); g.fill();
  } else if (s.roof === 'sign') {
    g.fillStyle = accent; g.beginPath(); roundRectPath(g, x + w - 86, top - 46, 70, 36, 8); g.fill();
    g.fillStyle = '#fff'; g.font = '800 17px "Microsoft YaHei","SimHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('OPEN', x + w - 51, top - 27);
  }

  // 上层窗
  const cols = Math.max(2, Math.floor((w - 36) / 48));
  const rows = Math.max(1, Math.floor((h - 216) / 74));
  windowGrid(g, x, top + 16, w - 22, h - 170, cols, rows, 30, 38, 16, 14);

  // 底层店面
  const shopTop = base - 132;
  g.fillStyle = '#fff8ee'; g.beginPath(); roundRectPath(g, x + 8, shopTop + 18, w - 16, 118, 8); g.fill();
  // 招牌
  g.fillStyle = signBg; g.beginPath(); roundRectPath(g, x + 14, shopTop - 4, w - 28, 32, 8); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = signFg; g.font = '800 19px "Microsoft YaHei","SimHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(name, x + w / 2, shopTop + 13);
  // 遮阳棚
  const awnY = shopTop + 36, awnH = 22;
  const stripes = Math.ceil((w - 28) / 18);
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? accent : '#fff9f0';
    g.fillRect(x + 14 + i * 18, awnY, 18, awnH);
    g.fillStyle = i % 2 ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.05)'; g.fillRect(x + 14 + i * 18, awnY, 18, 3);
    g.beginPath(); g.arc(x + 14 + i * 18 + 9, awnY + awnH, 9, 0, Math.PI); g.fillStyle = i % 2 ? accent : '#fff9f0'; g.fill();
  }
  g.fillStyle = 'rgba(40,60,90,0.12)'; g.fillRect(x + 14, awnY + awnH, w - 28, 4);
  // 橱窗
  const winY = awnY + awnH + 10, winH = 58;
  const doorW = 46;
  const wx = x + 18, ww = w - 18 - 14 - doorW - 8;
  const wg = g.createLinearGradient(wx, winY, wx + ww, winY + winH);
  wg.addColorStop(0, '#d8f6ff'); wg.addColorStop(0.55, '#91d8f4'); wg.addColorStop(1, '#59b7e8');
  g.fillStyle = wg; g.beginPath(); roundRectPath(g, wx, winY, ww, winH, 5); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.32)'; g.beginPath(); g.moveTo(wx + 6, winY + winH - 5); g.lineTo(wx + ww * 0.42, winY + 4); g.lineTo(wx + ww * 0.62, winY + 4); g.lineTo(wx + ww * 0.22, winY + winH - 5); g.closePath(); g.fill();
  // 店内陈列剪影
  g.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 3; i++) g.fillRect(wx + 14 + i * (ww / 3.4), winY + winH - 24, 12, 20);
  // 门
  const dx = x + w - 14 - doorW;
  g.fillStyle = '#d7a36a'; g.beginPath(); roundRectPath(g, dx, winY - 2, doorW, winH + 14, 5); g.fill();
  g.fillStyle = '#a8e4fa'; g.beginPath(); roundRectPath(g, dx + 6, winY + 4, doorW - 12, winH - 10, 3); g.fill();
  g.fillStyle = '#ffe8a8'; g.beginPath(); g.arc(dx + doorW - 10, winY + winH * 0.55, 2.6, 0, TAU); g.fill();
  // 店前花盆
  g.fillStyle = '#d4815e'; g.beginPath(); roundRectPath(g, x + w - 12, base - 24, 18, 22, 4); g.fill();
  g.fillStyle = '#46c38c'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x + w - 4 + (i - 1) * 6, base - 30 - (i % 2) * 6, 8, 0, TAU); g.fill(); }

  // 阳台（部分楼）
  if (s.balcony) {
    const by = top + 96;
    g.fillStyle = 'rgba(255,255,255,0.82)'; g.fillRect(x + 10, by, w - 20, 6);
    g.strokeStyle = 'rgba(255,255,255,0.72)'; g.lineWidth = 2;
    g.beginPath(); for (let i = 0; i <= 12; i++) { const bx = x + 12 + i * (w - 24) / 12; g.moveTo(bx, by - 22); g.lineTo(bx, by); } g.stroke();
    g.beginPath(); g.moveTo(x + 10, by - 22); g.lineTo(x + w - 10, by - 22); g.stroke();
    g.fillStyle = '#4bc58f'; g.beginPath(); g.arc(x + 24, by - 2, 8, 0, TAU); g.fill(); g.beginPath(); g.arc(x + w - 28, by - 4, 10, 0, TAU); g.fill();
  }
  // 立面细线（层次）
  g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(x + 2, top + 54); g.lineTo(x + w - 18, top + 54); g.stroke();
  g.restore();
}

function buildMid20() {
  return getCached('s20_midcity_v2', 1060, 500, (g) => {
    drawBuilding20(g, { x: 0, w: 230, h: 388, wall: '#ff9b85', shade: '#e87a66', accent: '#ffd166', signBg: '#fff6e8', signFg: '#c4473b', name: '橘光咖啡', roof: 'tank', balcony: true });
    drawBuilding20(g, { x: 240, w: 180, h: 298, wall: '#ffd774', shade: '#eeb952', accent: '#ff7b6b', signBg: '#1f8a7c', signFg: '#fff8e6', name: '花间小铺', roof: 'garden' });
    drawBuilding20(g, { x: 430, w: 210, h: 426, wall: '#63d7bd', shade: '#3ec2a7', accent: '#ff7b6b', signBg: '#fff4d9', signFg: '#186a5b', name: 'PELI 单车', roof: 'antenna', balcony: true });
    drawBuilding20(g, { x: 650, w: 190, h: 328, wall: '#67c2f3', shade: '#459dd6', accent: '#ffd166', signBg: '#fff2c9', signFg: '#1d5e91', name: '云朵面包', roof: 'garden' });
    drawBuilding20(g, { x: 850, w: 200, h: 368, wall: '#bda0ff', shade: '#9b7dea', accent: '#5fe1e1', signBg: '#fff5fd', signFg: '#563598', name: '小满茶事', roof: 'tank', balcony: true });
  });
}

// ============================================================
// 中景行道树缓存
// ============================================================
function buildTrees20() {
  return getCached('s20_trees_v2', 760, 310, (g) => {
    const base = 305;
    const tree = (x, sc, hue) => {
      const topY = base - 172 * sc;
      // 树坑
      g.fillStyle = '#b8a487'; g.beginPath(); g.ellipse(x, base + 2, 28 * sc, 6, 0, 0, TAU); g.fill();
      // 树干
      const tg = g.createLinearGradient(x - 10, 0, x + 14, 0);
      tg.addColorStop(0, '#c08a60'); tg.addColorStop(0.5, '#9a6a45'); tg.addColorStop(1, '#7a5235');
      g.fillStyle = tg; g.beginPath(); g.moveTo(x - 11 * sc, base); g.lineTo(x - 4 * sc, topY); g.lineTo(x + 6 * sc, topY); g.lineTo(x + 13 * sc, base); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,238,210,0.36)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x - 5 * sc, base - 10); g.lineTo(x + 2 * sc, topY + 12); g.stroke();
      // 枝
      g.strokeStyle = '#8b5d3d'; g.lineWidth = 5 * sc; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, topY + 14 * sc); g.lineTo(x - 26 * sc, topY - 14 * sc); g.moveTo(x + 2 * sc, topY + 16 * sc); g.lineTo(x + 28 * sc, topY - 12 * sc); g.stroke();
      // 树冠：分层圆团
      const blobs = [
        [-36, -32, 38, '#2f9e78'], [32, -36, 40, '#2f9e78'], [0, -64, 48, '#34aa80'],
        [-20, -40, 34, '#45c491'], [22, -42, 34, '#45c491'], [0, -54, 42, '#52d19a'],
        [-22, -64, 22, '#7be3a6'], [12, -70, 26, '#86e7ad'], [30, -46, 16, '#7be3a6'],
      ];
      for (const [ox, oy, r, col] of blobs) {
        g.fillStyle = col; g.beginPath(); g.arc(x + ox * sc, topY + oy * sc, r * sc, 0, TAU); g.fill();
      }
      // 高光叶
      g.fillStyle = '#b9f4bd';
      for (const [ox, oy, r] of [[-34, -52, 7], [-8, -80, 8], [20, -66, 7], [42, -50, 6], [-16, -42, 5], [10, -46, 5]]) {
        g.beginPath(); g.arc(x + ox * sc, topY + oy * sc, r * sc, 0, TAU); g.fill();
      }
      // 小果/花
      for (const [ox, oy, col] of [[-40, -36, '#ffd166'], [24, -56, '#ff9fb0'], [46, -32, '#ffd166'], [-12, -70, '#ff9fb0'], [2, -30, '#ffd166']]) {
        g.fillStyle = col; g.beginPath(); g.arc(x + ox * sc, topY + oy * sc, 3.2 * sc, 0, TAU); g.fill();
      }
    };
    tree(70, 1.04); tree(262, 0.9); tree(445, 1.1); tree(640, 0.94);
  });
}

// ============================================================
// 路面纹理缓存 + 道路与街道物件
// ============================================================
function buildAsphalt20() {
  return getCached('s20_asphalt_v2', 558, 214, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 214);
    gr.addColorStop(0, '#5d6a80'); gr.addColorStop(0.35, '#4a5569'); gr.addColorStop(1, '#2b3446');
    g.fillStyle = gr; g.fillRect(0, 0, 558, 214);
    const rng = seededRandom(20203);
    for (let i = 0; i < 950; i++) {
      const x = rng() * 558, y = rng() * 214, r = 0.6 + rng() * 1.8;
      g.fillStyle = rng() < 0.45 ? 'rgba(255,255,255,' + (0.03 + rng() * 0.08).toFixed(3) + ')' : 'rgba(5,10,22,' + (0.06 + rng() * 0.13).toFixed(3) + ')';
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    g.strokeStyle = 'rgba(16,24,40,0.25)'; g.lineWidth = 1.4; g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      let x = 40 + rng() * 440, y = 20 + rng() * 170;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += 14 + rng() * 20; y += (rng() - 0.5) * 14; g.lineTo(x, y); }
      g.stroke();
    }
    const sheen = g.createLinearGradient(0, 0, 558, 214);
    sheen.addColorStop(0, 'rgba(255,240,200,0.10)'); sheen.addColorStop(0.45, 'rgba(255,240,200,0)'); sheen.addColorStop(1, 'rgba(120,220,255,0.06)');
    g.fillStyle = sheen; g.fillRect(0, 0, 558, 214);
  });
}

function drawStreetLayer(ctx, t, local) {
  // 人行道
  const sw = ctx.createLinearGradient(0, 738, 0, 786);
  sw.addColorStop(0, '#f6efe2'); sw.addColorStop(0.6, '#ece2d1'); sw.addColorStop(1, '#dcd0bd');
  ctx.fillStyle = sw; ctx.fillRect(0, 738, 558, 48);
  // 人行道砖缝（随跟拍滚动）
  const so = (local * 140) % 82;
  ctx.strokeStyle = 'rgba(160,142,116,0.34)'; ctx.lineWidth = 1.4;
  for (let x = -so; x < 580; x += 82) { ctx.beginPath(); ctx.moveTo(x, 740); ctx.lineTo(x - 6, 784); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(0, 754); ctx.lineTo(558, 754); ctx.stroke();
  // 盲道
  ctx.fillStyle = '#ffd166'; ctx.globalAlpha = 0.85; ctx.fillRect(0, 772, 558, 8);
  ctx.fillStyle = 'rgba(180,120,30,0.36)';
  const to = (local * 140) % 20;
  for (let x = -to; x < 570; x += 20) ctx.fillRect(x, 773.5, 9, 5);
  ctx.globalAlpha = 1;
  // 路缘
  const cb = ctx.createLinearGradient(0, 783, 0, 796);
  cb.addColorStop(0, '#ffe49a'); cb.addColorStop(0.45, '#f7c65f'); cb.addColorStop(1, '#c9923a');
  ctx.fillStyle = cb; ctx.fillRect(0, 783, 558, 13);
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(0, 784, 558, 2);
  ctx.fillStyle = 'rgba(60,40,20,0.35)'; ctx.fillRect(0, 795, 558, 2.4);

  // 沥青
  const asp = buildAsphalt20();
  ctx.drawImage(asp, 0, 795, 558, 205);
  // 绿色骑行道
  const bg = ctx.createLinearGradient(0, 814, 0, 946);
  bg.addColorStop(0, 'rgba(52,216,200,0.94)'); bg.addColorStop(0.55, 'rgba(36,193,209,0.94)'); bg.addColorStop(1, 'rgba(30,166,196,0.94)');
  ctx.fillStyle = bg; ctx.fillRect(0, 814, 558, 132);
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, 814, 558, 16);
  ctx.fillStyle = 'rgba(8,40,70,0.12)'; ctx.fillRect(0, 930, 558, 16);
  // 车道白边线
  ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillRect(0, 812, 558, 4.2); ctx.fillRect(0, 944, 558, 4.2);
  // 自行车图标 + 导向箭头（滚动）
  const bo = (local * 250) % 240;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 818, 558, 126); ctx.clip();
  for (let k = -1; k < 4; k++) {
    const bx = k * 240 - bo + 100;
    drawBikeGlyph(ctx, bx, 884, 1.0, 'rgba(255,255,255,0.86)');
    // 箭头
    const ax = bx + 112;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(ax - 16, 866); ctx.lineTo(ax + 6, 884); ctx.lineTo(ax - 16, 902); ctx.stroke();
  }
  ctx.restore();
  // 分道虚线
  const lo = (local * 430) % 104;
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  for (let x = -lo; x < 600; x += 104) { ctx.beginPath(); roundRectPath(ctx, x, 968, 54, 6, 3); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, 988, 558, 3);
  ctx.fillStyle = 'rgba(10,16,30,0.3)'; ctx.fillRect(0, 994, 558, 8);
}

function drawBikeGlyph(ctx, cx, cy, s, color) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.arc(-22, 10, 12, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(22, 10, 12, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-22, 10); ctx.lineTo(-6, -10); ctx.lineTo(12, -10); ctx.lineTo(22, 10); ctx.moveTo(-6, -10); ctx.lineTo(2, 10); ctx.lineTo(12, -10); ctx.moveTo(2, 10); ctx.lineTo(22, 10); ctx.moveTo(-14, -14); ctx.lineTo(-4, -14); ctx.moveTo(8, -16); ctx.lineTo(18, -16); ctx.stroke();
  ctx.beginPath(); ctx.arc(4, -22, 4.6, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawStreetFurniture(ctx, t, local) {
  // 周期 600，滚动速度 140
  const period = 600, off = (local * 140) % period;
  const items = [
    { x: 34, kind: 'lamp' }, { x: 186, kind: 'bus' }, { x: 366, kind: 'hydrant' }, { x: 500, kind: 'bench' }, { x: 566, kind: 'lamp' },
  ];
  for (const it of items) {
    for (let k = -1; k <= 1; k++) {
      let x = it.x - off + k * period;
      if (x < -40 || x > 610) continue;
      drawOneProp(ctx, it.kind, x, 764, t, it.x);
    }
  }
}

function drawOneProp(ctx, kind, x, baseY, t, seed) {
  ctx.save();
  if (kind === 'lamp') {
    // 灯杆
    ctx.strokeStyle = '#41546d'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, baseY); ctx.lineTo(x, baseY - 246); ctx.stroke();
    ctx.strokeStyle = '#6a829f'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(x - 2, baseY - 6); ctx.lineTo(x - 2, baseY - 230); ctx.stroke();
    ctx.strokeStyle = '#41546d'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, baseY - 246); ctx.quadraticCurveTo(x + 6, baseY - 276, x + 48, baseY - 272); ctx.stroke();
    // 灯头
    ctx.fillStyle = '#2e415b'; ctx.beginPath(); roundRectPath(ctx, x + 34, baseY - 282, 36, 14, 7); ctx.fill();
    ctx.fillStyle = '#fff2b8'; ctx.beginPath(); roundRectPath(ctx, x + 38, baseY - 268, 28, 6, 3); ctx.fill();
    const a = 0.35 + 0.25 * Math.sin(t * 2.1);
    let g = ctx.createRadialGradient(x + 52, baseY - 260, 2, x + 52, baseY - 260, 52);
    g.addColorStop(0, 'rgba(255,241,180,' + a.toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,241,180,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + 52, baseY - 260, 52, 0, TAU); ctx.fill();
    ctx.fillStyle = '#41546d'; ctx.beginPath(); roundRectPath(ctx, x - 8, baseY - 10, 16, 10, 3); ctx.fill();
  } else if (kind === 'bus') {
    // 公交站牌
    ctx.fillStyle = '#4c627d'; ctx.beginPath(); roundRectPath(ctx, x - 4, baseY - 186, 8, 186, 3); ctx.fill();
    ctx.fillStyle = '#2b9de0'; ctx.beginPath(); roundRectPath(ctx, x - 24, baseY - 222, 48, 48, 9); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '900 24px "Microsoft YaHei","Arial",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('B', x, baseY - 197);
    ctx.fillStyle = '#fffdf3'; ctx.beginPath(); roundRectPath(ctx, x - 28, baseY - 166, 56, 68, 5); ctx.fill();
    ctx.strokeStyle = '#4c627d'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#6c8199'; for (let i = 0; i < 4; i++) ctx.fillRect(x - 19, baseY - 154 + i * 13, 38, 3.6);
    ctx.fillStyle = '#ff6b6b'; ctx.fillRect(x - 19, baseY - 116, 22, 4.2);
  } else if (kind === 'hydrant') {
    ctx.fillStyle = '#ff5d5d'; ctx.beginPath(); roundRectPath(ctx, x - 12, baseY - 42, 24, 42, 5); ctx.fill();
    ctx.fillStyle = '#ff8585'; ctx.fillRect(x - 8, baseY - 38, 5, 30);
    ctx.fillStyle = '#ff5d5d'; ctx.beginPath(); roundRectPath(ctx, x - 17, baseY - 30, 34, 9, 4); ctx.fill(); ctx.beginPath(); roundRectPath(ctx, x - 10, baseY - 49, 20, 9, 4); ctx.fill();
    ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(x, baseY - 50, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#9f2f36'; ctx.beginPath(); roundRectPath(ctx, x - 15, baseY - 5, 30, 6, 2); ctx.fill();
  } else if (kind === 'bench') {
    // 长椅
    ctx.fillStyle = '#9a6b45'; ctx.beginPath(); roundRectPath(ctx, x - 40, baseY - 38, 80, 9, 3); ctx.fill();
    ctx.beginPath(); roundRectPath(ctx, x - 40, baseY - 60, 80, 8, 3); ctx.fill();
    ctx.beginPath(); roundRectPath(ctx, x - 40, baseY - 48, 80, 7, 3); ctx.fill();
    ctx.fillStyle = '#5c7792'; ctx.fillRect(x - 34, baseY - 30, 5, 30); ctx.fillRect(x + 29, baseY - 30, 5, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x - 37, baseY - 59, 74, 2);
  }
  ctx.restore();
}

// ============================================================
// 竖屏内容总装（在 translate(PX,0) 之后调用）
// ============================================================
function drawVideoBackdrop(ctx, t, local) {
  const sky = buildSky20();
  ctx.drawImage(sky, 0, 0);
  // 远景天际线（慢速视差）
  const far = buildFar20();
  const fo = (local * 11) % 840;
  ctx.drawImage(far, -fo, 660 - 380);
  ctx.drawImage(far, -fo + 840, 660 - 380);
  // 中景店铺（中速）
  const mid = buildMid20();
  const mo = (local * 43) % 1060;
  ctx.drawImage(mid, -mo, 742 - 500);
  ctx.drawImage(mid, -mo + 1060, 742 - 500);
  // 行道树（较快）
  const trees = buildTrees20();
  const to = (local * 78) % 760;
  ctx.drawImage(trees, -to, 760 - 305);
  ctx.drawImage(trees, -to + 760, 760 - 305);
  // 街道物件
  drawStreetFurniture(ctx, t, local);
  // 路面
  drawStreetLayer(ctx, t, local);
}

// ============================================================
// 共享 pose 的现代扁平重绘
// ============================================================
function tube20(ctx, a, b, w, stops, outline = C.ink, ow = 2.4, hi = true) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = outline; ctx.lineWidth = w + ow * 2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  for (const [u, c] of stops) g.addColorStop(u, c);
  ctx.strokeStyle = g; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  if (hi) {
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, off = -w * 0.25;
    ctx.strokeStyle = 'rgba(255,255,255,0.58)'; ctx.lineWidth = Math.max(1.1, w * 0.17); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a.x + nx * off + dx * 0.15, a.y + ny * off + dy * 0.15); ctx.lineTo(b.x + nx * off - dx * 0.15, b.y + ny * off - dy * 0.15); ctx.stroke();
  }
  ctx.restore();
}

function drawWheel20(ctx, pose, which) {
  const w = pose.wheels[which], hub = w.hub, r = w.r, rr = w.rimR;
  ctx.save();
  // 轮胎
  ctx.strokeStyle = C.tire; ctx.lineWidth = 12.5; ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 6, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 9.4, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#4c6685'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 0.6, 0, TAU); ctx.stroke();
  // 胎侧刻度
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.26)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  for (let i = 0; i < 28; i++) {
    const a = w.angle * 1.0 + i * TAU / 28;
    ctx.beginPath(); ctx.moveTo(hub.x + Math.cos(a) * (r - 1.4), hub.y + Math.sin(a) * (r - 1.4));
    ctx.lineTo(hub.x + Math.cos(a) * (r - 3.8), hub.y + Math.sin(a) * (r - 3.8)); ctx.stroke();
  }
  ctx.restore();
  // 高框碳刀轮圈
  let g = ctx.createLinearGradient(hub.x - rr, hub.y - rr, hub.x + rr, hub.y + rr);
  g.addColorStop(0, '#69eef0'); g.addColorStop(0.3, '#2f93eb'); g.addColorStop(0.62, '#8a81ff'); g.addColorStop(1, '#ff8fc2');
  ctx.strokeStyle = C.ink; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(hub.x, hub.y, rr - 4, 0, TAU); ctx.stroke();
  ctx.strokeStyle = g; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(hub.x, hub.y, rr - 4, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(hub.x, hub.y, rr + 1.4, -2.72, -1.28); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(hub.x, hub.y, rr - 10.4, 0, TAU); ctx.stroke();
  // 内圈（刹车边）
  ctx.strokeStyle = 'rgba(170,230,255,0.8)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(hub.x, hub.y, rr - 13.5, 0, TAU); ctx.stroke();
  // 气动辐条
  for (let i = 0; i < 14; i++) {
    const a = w.angle + i * TAU / 14;
    const r1 = 9, r2 = rr - 14;
    ctx.strokeStyle = i % 2 ? 'rgba(255,255,255,0.9)' : 'rgba(180,243,250,0.9)';
    ctx.lineWidth = i % 2 ? 2.6 : 1.8;
    ctx.beginPath(); ctx.moveTo(hub.x + Math.cos(a) * r1, hub.y + Math.sin(a) * r1);
    ctx.quadraticCurveTo(hub.x + Math.cos(a + 0.1) * (r2 * 0.6), hub.y + Math.sin(a + 0.1) * (r2 * 0.6), hub.x + Math.cos(a) * r2, hub.y + Math.sin(a) * r2); ctx.stroke();
  }
  // 碟刹盘
  ctx.save(); ctx.translate(hub.x, hub.y); ctx.rotate(w.angle * 0.5);
  ctx.strokeStyle = 'rgba(220,244,255,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([14, 6]);
  ctx.beginPath(); ctx.arc(0, 0, 31, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(220,244,255,0.45)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, 23, 0, TAU); ctx.stroke();
  for (let i = 0; i < 5; i++) { const a = i * TAU / 5; ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(Math.cos(a) * 27, Math.sin(a) * 27, 3.2, 1.7, a, 0, TAU); ctx.fill(); }
  ctx.restore();
  // 反光片
  const ra = w.angle + 0.55, rx = hub.x + Math.cos(ra) * (rr - 24), ry = hub.y + Math.sin(ra) * (rr - 24);
  ctx.save(); ctx.translate(rx, ry); ctx.rotate(ra);
  ctx.fillStyle = C.ink; ctx.beginPath(); roundRectPath(ctx, -11.5, -4.6, 23, 9.2, 3.2); ctx.fill();
  ctx.fillStyle = '#ffc166'; ctx.beginPath(); roundRectPath(ctx, -9.6, -3, 19.2, 6, 2.4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(-6, -2, 8, 1.6);
  ctx.restore();
  // 花鼓
  let hg = ctx.createRadialGradient(hub.x - 3, hub.y - 3.5, 1, hub.x, hub.y, 12);
  hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.4, '#9cecf2'); hg.addColorStop(1, '#2e80d2');
  ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(hub.x, hub.y, 12.5, 0, TAU); ctx.fill();
  ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hub.x, hub.y, 10, 0, TAU); ctx.fill();
  ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(hub.x, hub.y, 3.2, 0, TAU); ctx.fill();
  // 气阀
  const va = w.angle + 2.4;
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hub.x + Math.cos(va) * (rr - 10), hub.y + Math.sin(va) * (rr - 10)); ctx.lineTo(hub.x + Math.cos(va) * (rr - 22), hub.y + Math.sin(va) * (rr - 22)); ctx.stroke();
  ctx.restore();
}

function drawPedal20(ctx, p, front) {
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.fillStyle = C.ink; ctx.beginPath(); roundRectPath(ctx, -18, -6, 36, 12, 4.5); ctx.fill();
  const g = ctx.createLinearGradient(-16, 0, 16, 0);
  if (front) { g.addColorStop(0, '#5fe1e6'); g.addColorStop(0.5, '#3b9ff0'); g.addColorStop(1, '#ff9d62'); }
  else { g.addColorStop(0, '#537f9d'); g.addColorStop(1, '#7c8da8'); }
  ctx.fillStyle = g; ctx.beginPath(); roundRectPath(ctx, -16, -4.2, 32, 8.4, 3.2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; for (let x = -10; x <= 10; x += 5) ctx.fillRect(x, -3, 1.8, 6);
  ctx.restore();
}

function drawLeg20(ctx, pose, side) {
  const leg = pose.legs[side], near = side === 'near';
  ctx.save();
  // 腿
  const lg = ctx.createLinearGradient(leg.hip.x, leg.hip.y, leg.foot.x, leg.foot.y);
  if (near) { lg.addColorStop(0, '#ffcb6e'); lg.addColorStop(0.42, '#ffa44c'); lg.addColorStop(1, '#ff8640'); }
  else { lg.addColorStop(0, '#dca264'); lg.addColorStop(0.55, '#ce8a50'); lg.addColorStop(1, '#c17a42'); }
  ribbonPath(ctx, [leg.hip, leg.knee, leg.foot], [24, 19, 13]);
  ctx.fillStyle = lg; ctx.fill(); ctx.strokeStyle = near ? C.ink : 'rgba(22,38,63,0.8)'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke();
  // 腿高光
  ctx.strokeStyle = near ? 'rgba(255,247,220,0.55)' : 'rgba(255,240,215,0.25)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(leg.hip.x - 5, leg.hip.y - 4); ctx.lineTo(leg.knee.x - 4, leg.knee.y - 5); ctx.lineTo(leg.foot.x - 3, leg.foot.y - 5); ctx.stroke();
  // 膝
  const kg = ctx.createRadialGradient(leg.knee.x - 3.4, leg.knee.y - 3.6, 1, leg.knee.x, leg.knee.y, 10.5);
  if (near) { kg.addColorStop(0, '#fff6d8'); kg.addColorStop(0.45, '#ffbd70'); kg.addColorStop(1, '#f18a43'); }
  else { kg.addColorStop(0, '#f2c594'); kg.addColorStop(1, '#c6844e'); }
  ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 9.6, 0, TAU); ctx.fill();
  ctx.strokeStyle = near ? C.ink : 'rgba(22,38,63,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(leg.knee.x - 2.8, leg.knee.y - 2.8, 2.2, 0, TAU); ctx.fill();
  // 蹼足（运动鞋感的白底）
  const wp = new Path2D(); wp.moveTo(leg.web[0][0], leg.web[0][1]); traceSmooth(wp, leg.web.slice(1), true, 0.25);
  const fg = ctx.createLinearGradient(leg.foot.x, leg.foot.y, leg.toe.x, leg.toe.y);
  if (near) { fg.addColorStop(0, '#ffe07a'); fg.addColorStop(0.55, '#ffb54e'); fg.addColorStop(1, '#ff8d55'); }
  else { fg.addColorStop(0, '#ddb674'); fg.addColorStop(1, '#c7935c'); }
  ctx.fillStyle = fg; ctx.fill(wp); ctx.strokeStyle = near ? C.ink : 'rgba(22,38,63,0.8)'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke(wp);
  ctx.strokeStyle = 'rgba(80,45,20,0.3)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(leg.foot.x + 2, leg.foot.y - 3); ctx.lineTo(leg.foot.x + 26, leg.foot.y + 0.5); ctx.moveTo(leg.foot.x + 1, leg.foot.y); ctx.lineTo(leg.foot.x + 30, leg.foot.y + 3); ctx.stroke();
  // 运动鞋底
  ctx.strokeStyle = near ? '#ffffff' : 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(leg.foot.x - 6, leg.foot.y + 4.6); ctx.quadraticCurveTo(leg.foot.x + 14, leg.foot.y + 7.6, leg.toe.x + 1, leg.toe.y + 4.6); ctx.stroke();
  // 运动袜
  const ax = lerp(leg.knee.x, leg.foot.x, 0.82), ay = lerp(leg.knee.y, leg.foot.y, 0.82);
  const ang = Math.atan2(leg.foot.y - leg.knee.y, leg.foot.x - leg.knee.x);
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang + Math.PI / 2);
  ctx.fillStyle = near ? '#ffffff' : 'rgba(240,246,252,0.8)'; ctx.beginPath(); roundRectPath(ctx, -13.5, -9, 27, 18, 5); ctx.fill();
  ctx.strokeStyle = near ? C.ink : 'rgba(22,38,63,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = near ? '#22cdc5' : 'rgba(50,190,196,0.7)'; ctx.fillRect(-13, -3, 26, 3.6); ctx.fillRect(-13, 2.6, 26, 2.4);
  ctx.restore();
  // 大腿羽毛
  const mx = lerp(leg.hip.x, leg.knee.x, 0.14), my = lerp(leg.hip.y, leg.knee.y, 0.14);
  ctx.beginPath(); ctx.ellipse(mx, my, 29, 23, Math.atan2(leg.knee.y - leg.hip.y, leg.knee.x - leg.hip.x), 0, TAU);
  const tg = ctx.createLinearGradient(mx - 26, my - 22, mx + 26, my + 24);
  if (near) { tg.addColorStop(0, '#ffffff'); tg.addColorStop(0.5, '#deefff'); tg.addColorStop(1, '#a9d4f4'); }
  else { tg.addColorStop(0, '#c9e0f3'); tg.addColorStop(1, '#8db8dc'); }
  ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = near ? C.ink : 'rgba(22,38,63,0.8)'; ctx.lineWidth = 2.4; ctx.stroke();
  if (near) {
    ctx.strokeStyle = 'rgba(80,130,180,0.45)'; ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(mx - 5 + i * 8, my + 2 + i * 3, 11, 0.2, 1.4); ctx.stroke(); }
  }
  ctx.restore();
}

function drawPelican20(ctx, pose, t) {
  const b = pose.bike, h = pose.head, w = pose.wings.near, wf = pose.wings.far;
  // 卷轴舞台会把 pose 整体平移到屏幕中心；画面里少数写死在本地坐标系的装饰/裁切内阴影
  // 需要跟随 pose 的位移量 ox（预览时 ox≈0），才能在任意滚动位置都贴着主体。
  const ox = pose.anchor.x - 500;

  // ---- 车速线（主体之后） ----
  ctx.save(); ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const yy = 664 + i * 44, len = 40 + (i % 3) * 28;
    const ph = ((t * 2.1 + i * 0.37) % 1 + 1) % 1;
    ctx.globalAlpha = 0.38 * (1 - ph);
    ctx.strokeStyle = i % 2 ? '#ffffff' : '#8ff4ff'; ctx.lineWidth = 4;
    const x = pose.anchor.x - 262 - ph * 100;
    ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + len, yy); ctx.stroke();
  }
  ctx.restore();

  // ---- 落地软影 ----
  ctx.save();
  ctx.translate(pose.anchor.x, 852); ctx.scale(1, 0.088);
  let shg = ctx.createRadialGradient(0, 0, 20, 0, 0, 280);
  shg.addColorStop(0, 'rgba(12,38,62,0.52)'); shg.addColorStop(0.55, 'rgba(12,38,62,0.28)'); shg.addColorStop(1, 'rgba(12,38,62,0)');
  ctx.fillStyle = shg; ctx.beginPath(); ctx.arc(0, 0, 280, 0, TAU); ctx.fill();
  ctx.restore();

  // ---- 远侧翼 ----
  {
    const p = wingPath(pose, 'far');
    const g = ctx.createLinearGradient(w.shoulder.x - 30, w.shoulder.y - 10, w.grip.x, w.grip.y + 26);
    g.addColorStop(0, '#cfe7fa'); g.addColorStop(0.55, '#9bc6e9'); g.addColorStop(1, '#6fa4d3');
    ctx.fillStyle = g; ctx.fill(p); ctx.strokeStyle = 'rgba(22,38,63,0.85)'; ctx.lineWidth = 2.4; ctx.stroke(p);
  }
  // ---- 远侧腿 ----
  drawLeg20(ctx, pose, 'far');
  // ---- 远侧曲柄 + 踏板 ----
  tube20(ctx, b.bb, b.crankFar, 5.6, [[0, '#5b88ae'], [1, '#86a9c9']], C.ink, 2.2);
  drawPedal20(ctx, b.pedalFar, false);

  // ---- 车轮 ----
  drawWheel20(ctx, pose, 'rear');
  drawWheel20(ctx, pose, 'front');

  // ---- 车架主三角 ----
  for (const tube of b.tubes) {
    if (tube.kind === 'crankNear' || tube.kind === 'crankFar') continue;
    const thin = tube.kind === 'chainstay' || tube.kind === 'seatstay' || tube.kind === 'seatpost' || tube.kind === 'stem';
    if (thin) tube20(ctx, tube.a, tube.b, tube.w, [[0, '#4fe0de'], [0.55, '#2bb6d6'], [1, '#338de2']], C.ink, 2.4, false);
    else tube20(ctx, tube.a, tube.b, tube.w, [[0, '#ff6b6b'], [0.5, '#ff9a62'], [1, '#ffd166']], C.ink, 2.6, true);
  }
  // 上管与下管高光小装饰
  ctx.save();
  const down = b.tubes.find(x => x.kind === 'downtube');
  if (down) {
    const mx = (down.a.x + down.b.x) / 2, my = (down.a.y + down.b.y) / 2;
    const ang = Math.atan2(down.b.y - down.a.y, down.b.x - down.a.x);
    ctx.translate(mx, my); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.font = '900 12px "Arial Black","Microsoft YaHei",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('P E L I', 0, 0.5);
    ctx.restore();
  } else ctx.restore();

  // ---- 前叉 ----
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = C.ink; ctx.lineWidth = 13; ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.stroke();
  const fg = ctx.createLinearGradient(b.forkPts[0][0], b.forkPts[0][1], b.forkPts[b.forkPts.length - 1][0], b.forkPts[b.forkPts.length - 1][1]);
  fg.addColorStop(0, '#57e2e2'); fg.addColorStop(0.55, '#36a9e8'); fg.addColorStop(1, '#7b8dff');
  ctx.strokeStyle = fg; ctx.lineWidth = 8.4; ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.8; ctx.beginPath(); traceSmooth(ctx, b.forkPts.map(([x, y]) => [x - 2, y]), false, 0.45); ctx.stroke();
  ctx.restore();

  // ---- 链条 ----
  ctx.save(); ctx.lineCap = 'round';
  for (const [a, c] of [[b.chain.topA, b.chain.topB], [b.chain.bottomA, b.chain.bottomB]]) {
    ctx.strokeStyle = C.ink; ctx.lineWidth = 4.8; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
    ctx.strokeStyle = '#8ff0f0'; ctx.lineWidth = 2.4; ctx.setLineDash([5.5, 4.5]); ctx.lineDashOffset = -b.chain.phase;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
  }
  ctx.restore();
  // 牙盘
  ctx.save(); ctx.translate(b.bb.x, b.bb.y);
  let cg = ctx.createLinearGradient(-27, -27, 27, 27); cg.addColorStop(0, '#6cf0ee'); cg.addColorStop(0.5, '#369ce9'); cg.addColorStop(1, '#ff8fc6');
  ctx.strokeStyle = C.ink; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.stroke();
  ctx.strokeStyle = cg; ctx.lineWidth = 5.6; ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(0, 0, b.chainringR - 6.2, 0, TAU); ctx.stroke();
  ctx.save(); ctx.rotate(pose.crankAngle);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) { ctx.rotate(TAU / 5); ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(b.chainringR - 8, 0); ctx.stroke(); }
  ctx.strokeStyle = '#d9fbff'; ctx.lineWidth = 2.6;
  for (let i = 0; i < 5; i++) { ctx.rotate(TAU / 5); ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(b.chainringR - 10, 0); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(0, 0, 8.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
  ctx.restore();
  // 飞轮
  ctx.save(); ctx.translate(b.rearHub.x, b.rearHub.y); ctx.rotate(pose.wheelAngle);
  ctx.strokeStyle = '#2b9fcc'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, b.cogR, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#8fe9f0'; ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, TAU); ctx.fill();
  ctx.restore();
  // 车座
  ctx.save();
  ctx.beginPath(); traceSmooth(ctx, b.saddlePath, true, 0.5);
  const sg = ctx.createLinearGradient(b.saddlePath[0][0], b.saddlePath[0][1], b.saddlePath[5][0], b.saddlePath[5][1]);
  sg.addColorStop(0, '#25456d'); sg.addColorStop(0.6, '#1f7f9f'); sg.addColorStop(1, '#22cdc5');
  ctx.fillStyle = sg; ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(b.saddlePath[1][0] + 5, b.saddlePath[1][1] + 2); ctx.quadraticCurveTo(b.saddlePath[3][0], b.saddlePath[3][1] + 1, b.saddlePath[4][0] - 2, b.saddlePath[4][1] - 1); ctx.stroke();
  ctx.restore();
  // 弯把
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = C.ink; ctx.lineWidth = 11.5; ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.stroke();
  const hbg = ctx.createLinearGradient(b.handlebarPts[0][0], 0, b.handlebarPts[4][0], 0);
  hbg.addColorStop(0, '#ff6b6b'); hbg.addColorStop(0.5, '#ff9d62'); hbg.addColorStop(1, '#ffd166');
  ctx.strokeStyle = hbg; ctx.lineWidth = 7; ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(b.handlebarPts[1][0], b.handlebarPts[1][1] - 2.2); ctx.quadraticCurveTo(b.handlebarPts[2][0], b.handlebarPts[2][1] - 2.4, b.handlebarPts[3][0], b.handlebarPts[3][1] - 2.4); ctx.stroke();
  // 下弯把弧
  ctx.strokeStyle = C.ink; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(b.handlebarPts[0][0] - 1, b.handlebarPts[0][1] + 2); ctx.quadraticCurveTo(b.handlebarPts[0][0] - 17, b.handlebarPts[0][1] + 22, b.gripNear.x + 3, b.gripNear.y + 33); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.handlebarPts[4][0] + 1, b.handlebarPts[4][1] + 2); ctx.quadraticCurveTo(b.handlebarPts[4][0] + 17, b.handlebarPts[4][1] + 22, b.gripFar.x + 3, b.gripFar.y + 33); ctx.stroke();
  ctx.strokeStyle = '#ff8d6c'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(b.handlebarPts[0][0] - 1, b.handlebarPts[0][1] + 2); ctx.quadraticCurveTo(b.handlebarPts[0][0] - 17, b.handlebarPts[0][1] + 22, b.gripNear.x + 3, b.gripNear.y + 33); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.handlebarPts[4][0] + 1, b.handlebarPts[4][1] + 2); ctx.quadraticCurveTo(b.handlebarPts[4][0] + 17, b.handlebarPts[4][1] + 22, b.gripFar.x + 3, b.gripFar.y + 33); ctx.stroke();
  ctx.restore();
  // 车铃
  ctx.save();
  let bg = ctx.createRadialGradient(b.bell.x - 2, b.bell.y - 2.3, 0.5, b.bell.x, b.bell.y, 7);
  bg.addColorStop(0, '#fffce0'); bg.addColorStop(0.5, '#ffd95a'); bg.addColorStop(1, '#ffae43');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 6.8, 0, TAU); ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.9; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(b.bell.x - 2, b.bell.y - 2.2, 1.9, 0, TAU); ctx.fill();
  ctx.restore();
  // 腕带 / 水壶架小装饰（上管）
  ctx.save(); ctx.translate(b.bb.x + 74, b.bb.y - 207); ctx.rotate(-0.07);
  ctx.fillStyle = C.ink; ctx.beginPath(); roundRectPath(ctx, -15, -6, 30, 15, 4); ctx.fill();
  const bg2 = ctx.createLinearGradient(-12, 0, 12, 0); bg2.addColorStop(0, '#63e5e1'); bg2.addColorStop(1, '#3fa3f3');
  ctx.fillStyle = bg2; ctx.beginPath(); roundRectPath(ctx, -12.5, -3.6, 25, 10, 3); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(-5, -1, 10, 2);
  ctx.restore();
  // 近侧曲柄 + 踏板
  tube20(ctx, b.bb, b.pedalNear, 6.4, [[0, '#ff6b6b'], [0.5, '#ff9a62'], [1, '#ffd166']], C.ink, 2.6, true);
  drawPedal20(ctx, b.pedalNear, true);

  // ---- 尾羽 ----
  {
    const tp = tailPath(pose);
    const tg = ctx.createLinearGradient(340 + ox, 400, 270 + ox, 460);
    tg.addColorStop(0, '#ffffff'); tg.addColorStop(0.55, '#d7ebfc'); tg.addColorStop(1, '#8ec7ed');
    ctx.fillStyle = tg; ctx.fill(tp);
    ctx.save(); ctx.clip(tp);
    ctx.strokeStyle = 'rgba(70,120,170,0.4)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(350 + ox - i * 6, 416 + i * 9); ctx.lineTo(280 + ox - i * 2, 408 + i * 15); ctx.stroke(); }
    ctx.fillStyle = 'rgba(34,205,197,0.5)'; ctx.beginPath(); ctx.ellipse(282 + ox, 438, 18, 30, 0.5, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke(tp);
  }
  // ---- 躯干 ----
  {
    const bp = bodyPath(pose);
    const bg = ctx.createLinearGradient(pose.body.center.x - 105, pose.body.center.y - 92, pose.body.center.x + 110, pose.body.center.y + 100);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.35, '#f6fcff'); bg.addColorStop(0.68, '#d4ecfb'); bg.addColorStop(1, '#9bc9ee');
    ctx.fillStyle = bg; ctx.fill(bp);
    ctx.save(); ctx.clip(bp);
    // 腰腹冷影
    const belly = ctx.createLinearGradient(0, pose.body.center.y + 6, 0, pose.body.center.y + 104);
    belly.addColorStop(0, 'rgba(140,190,235,0)'); belly.addColorStop(1, 'rgba(110,165,220,0.42)');
    ctx.fillStyle = belly; ctx.fillRect(300 + ox, pose.body.center.y - 10, 330, 140);
    // 羽弧
    ctx.strokeStyle = 'rgba(80,130,185,0.5)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(pose.body.center.x + 22 - i * 5, pose.body.center.y + 88 - i * 17, 34 - i * 3, 0.15, 1.45); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.7;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(pose.body.center.x + 22 - i * 5, pose.body.center.y + 85 - i * 17, 29 - i * 3, 0.25, 1.3); ctx.stroke(); }
    // 青色科技感侧纹
    ctx.strokeStyle = 'rgba(34,205,197,0.55)'; ctx.lineWidth = 3.2;
    for (let i = 0; i < 2; i++) { const yy = pose.body.center.y + 22 + i * 17; ctx.beginPath(); ctx.moveTo(pose.body.center.x - 96 + i * 8, yy); ctx.quadraticCurveTo(pose.body.center.x - 10, yy + 9, pose.body.center.x + 74, yy - 12); ctx.stroke(); }
    // 高光
    let hg = ctx.createRadialGradient(pose.body.center.x - 62, pose.body.center.y - 60, 2, pose.body.center.x - 54, pose.body.center.y - 52, 76);
    hg.addColorStop(0, 'rgba(255,255,255,0.9)'); hg.addColorStop(0.6, 'rgba(255,255,255,0.25)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(pose.body.center.x - 55, pose.body.center.y - 52, 68, 36, -0.42, 0, TAU); ctx.fill();
    // 20 号号码牌（左腹侧，避开手臂与近侧翼）
    ctx.save(); ctx.translate(pose.body.center.x - 54, pose.body.center.y + 40); ctx.rotate(-0.16);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); roundRectPath(ctx, -19, -14, 38, 28, 7); ctx.fill();
    ctx.strokeStyle = C.pink; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.fillStyle = C.pink; ctx.font = '900 18px "Arial Black","Microsoft YaHei",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('20', 0, 1.5);
    ctx.restore();
    ctx.restore();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3.2; ctx.lineJoin = 'round'; ctx.stroke(bp);
  }
  // ---- 颈 ----
  {
    const npts = pose.neck.points;
    const ng = ctx.createLinearGradient(npts[0].x, npts[0].y, npts[npts.length - 1].x, npts[npts.length - 1].y);
    ng.addColorStop(0, '#cfe7fb'); ng.addColorStop(0.45, '#f2fbff'); ng.addColorStop(1, '#ffffff');
    ribbonPath(ctx, npts, npts.map(p => p.w * 1.92));
    ctx.fillStyle = ng; ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.9; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(npts[1].x - npts[1].w * 0.45, npts[1].y); ctx.quadraticCurveTo(npts[3].x - npts[3].w * 0.5, npts[3].y - 2, npts[5].x - npts[5].w * 0.4, npts[5].y - 2); ctx.stroke();
    // 珊瑚色领巾
    const p0 = npts[2], pa = npts[1], pb = npts[3];
    const tx = pb.x - pa.x, ty = pb.y - pa.y, tl = Math.hypot(tx, ty) || 1;
    const ang = Math.atan2(ty, tx) + Math.PI / 2;
    ctx.save(); ctx.translate(p0.x, p0.y); ctx.rotate(ang);
    ctx.fillStyle = C.ink; ctx.beginPath(); roundRectPath(ctx, -p0.w * 1.04 - 2, -8, p0.w * 2.08 + 4, 16, 6); ctx.fill();
    const bandg = ctx.createLinearGradient(-20, 0, 20, 0); bandg.addColorStop(0, '#ff6b6b'); bandg.addColorStop(1, '#ffd166');
    ctx.fillStyle = bandg; ctx.beginPath(); roundRectPath(ctx, -p0.w * 1.04, -6.2, p0.w * 2.08, 12.4, 4.5); ctx.fill();
    ctx.fillStyle = '#fff8e8'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(i * 11, 0, 2.3, 0, TAU); ctx.fill(); }
    // 领巾飘带
    ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.moveTo(-8, 6); ctx.quadraticCurveTo(-34, 18, -30, 40); ctx.quadraticCurveTo(-14, 30, -2, 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
  // ---- 头 ----
  {
    const hp = headPath(pose);
    const hg = ctx.createLinearGradient(h.center.x - 70, h.center.y - 50, h.center.x + 70, h.center.y + 96);
    hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.42, '#f0faff'); hg.addColorStop(0.72, '#cbe7fa'); hg.addColorStop(1, '#a4cfee');
    ctx.fillStyle = hg; ctx.fill(hp);
    ctx.save(); ctx.clip(hp);
    let sh = ctx.createLinearGradient(h.center.x - 20, h.center.y - 30, h.center.x + 70, h.center.y + 100);
    sh.addColorStop(0, 'rgba(120,175,225,0)'); sh.addColorStop(1, 'rgba(120,175,225,0.42)');
    ctx.fillStyle = sh; ctx.fillRect(510 + ox, 230, 360, 180);
    // 腮红
    ctx.fillStyle = 'rgba(255,140,150,0.25)'; ctx.beginPath(); ctx.ellipse(h.center.x - 26, h.center.y + 20, 16, 9, -0.2, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke(hp);

    // 喉囊
    const pp = pouchPath(pose);
    const pg = ctx.createLinearGradient(h.center.x + 20, h.center.y + 12, h.center.x + 130, h.center.y + 104);
    pg.addColorStop(0, '#ffe79a'); pg.addColorStop(0.42, '#ffc15a'); pg.addColorStop(0.8, '#ff9a4f'); pg.addColorStop(1, '#ff7a59');
    ctx.fillStyle = pg; ctx.fill(pp);
    ctx.save(); ctx.clip(pp);
    ctx.strokeStyle = 'rgba(190,95,40,0.32)'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(684 + ox + i * 14, 318 + i * 5); ctx.quadraticCurveTo(696 + ox + i * 14, 350 + i * 3, 730 + ox + i * 16, 363 + i * 2); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,0.34)'; ctx.beginPath(); ctx.ellipse(712 + ox, 323, 40, 10, 0.32, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.8; ctx.stroke(pp);
    // 上下喙
    const lb = lowerBillPath(pose);
    const lbg = ctx.createLinearGradient(h.billBase.x, h.billBase.y, h.billTip.x, h.billTip.y);
    lbg.addColorStop(0, '#ffbd5e'); lbg.addColorStop(0.65, '#ff9251'); lbg.addColorStop(1, '#ff6b59');
    ctx.fillStyle = lbg; ctx.fill(lb); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.4; ctx.stroke(lb);
    const ub = upperBillPath(pose);
    const ubg = ctx.createLinearGradient(h.billBase.x, h.billBase.y, h.billTip.x, h.billTip.y);
    ubg.addColorStop(0, '#fff7bf'); ubg.addColorStop(0.38, '#ffd36a'); ubg.addColorStop(0.78, '#ff9f4c'); ubg.addColorStop(1, '#ff7759');
    ctx.fillStyle = ubg; ctx.fill(ub);
    ctx.save(); ctx.clip(ub);
    ctx.fillStyle = 'rgba(255,255,255,0.42)'; ctx.beginPath(); ctx.moveTo(660 + ox, 270); ctx.quadraticCurveTo(744 + ox, 278, 846 + ox, 314); ctx.lineTo(842 + ox, 322); ctx.quadraticCurveTo(744 + ox, 288, 660 + ox, 281); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke(ub);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(h.billBase.x + 5, h.billBase.y - 12); ctx.quadraticCurveTo(h.billBase.x + 94, h.billBase.y - 4, h.billTip.x - 14, h.billTip.y - 11); ctx.stroke();
    ctx.fillStyle = 'rgba(70,40,30,0.55)'; ctx.beginPath(); ctx.ellipse(h.billBase.x + 28, h.billBase.y - 10, 5.4, 2, 0.22, 0, TAU); ctx.fill();

    // ---- 运动头盔 ----
    const ex = h.eye.x - 644, ey = h.eye.y - 270;
    const hx = h.eye.x, hy = h.eye.y;
    // 后飘的小冠羽
    for (let j = 0; j < 3; j++) {
      ctx.strokeStyle = j === 0 ? '#ffb14e' : (j === 1 ? '#43d9d4' : '#ffffff'); ctx.lineWidth = 4.2 - j * 0.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hx - 40, hy - 16 + j * 6);
      ctx.quadraticCurveTo(hx - 64 - j * 4, hy - 34 - j * 3, hx - 86 - j * 5, hy - 18 + j * 9 + Math.sin(pose.th * 2 + j) * 2.4); ctx.stroke();
    }
    // 头盔壳
    const shell = () => {
      ctx.beginPath();
      ctx.moveTo(hx - 48, hy - 8);
      ctx.bezierCurveTo(hx - 46, hy - 34, hx - 20, hy - 50, hx + 4, hy - 47);
      ctx.bezierCurveTo(hx + 26, hy - 44, hx + 46, hy - 28, hx + 50, hy - 12);
      ctx.bezierCurveTo(hx + 38, hy - 2, hx + 16, hy - 2, hx - 2, hy - 6);
      ctx.bezierCurveTo(hx - 18, hy - 9, hx - 34, hy - 2, hx - 48, hy - 8);
      ctx.closePath();
    };
    ctx.save();
    const shg = ctx.createLinearGradient(hx - 40, hy - 46, hx + 44, hy - 2);
    shg.addColorStop(0, '#66f0e2'); shg.addColorStop(0.45, '#2bb8df'); shg.addColorStop(0.8, '#3d8dee'); shg.addColorStop(1, '#8f7dff');
    shell(); ctx.fillStyle = shg; ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.save(); shell(); ctx.clip();
    // 高光
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.ellipse(hx - 16, hy - 34, 26, 7, -0.46, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.beginPath(); ctx.ellipse(hx + 22, hy - 24, 20, 5, 0.5, 0, TAU); ctx.fill();
    // 通风孔
    ctx.strokeStyle = 'rgba(16,40,64,0.62)'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const vx = hx - 28 + k * 15, vy = hy - 33 - k * 1.5;
      ctx.beginPath(); ctx.moveTo(vx, vy + 4); ctx.quadraticCurveTo(vx + 8, vy - 7, vx + 19, vy + 1); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(hx - 20 + k * 18, hy - 14, 2.2, 0, TAU); ctx.fill(); }
    ctx.restore();
    // 帽檐/风镜
    ctx.beginPath(); ctx.moveTo(hx + 26, hy - 26); ctx.quadraticCurveTo(hx + 52, hy - 20, hx + 58, hy - 6); ctx.quadraticCurveTo(hx + 42, hy - 8, hx + 24, hy - 13); ctx.closePath();
    const vg = ctx.createLinearGradient(hx + 26, hy - 26, hx + 58, hy - 6); vg.addColorStop(0, '#ffd166'); vg.addColorStop(1, '#ff7b6b');
    ctx.fillStyle = vg; ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.moveTo(hx + 32, hy - 22); ctx.quadraticCurveTo(hx + 44, hy - 20, hx + 52, hy - 10); ctx.lineTo(hx + 48, hy - 12); ctx.quadraticCurveTo(hx + 42, hy - 18, hx + 32, hy - 22); ctx.closePath(); ctx.fill();
    // 系带
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx - 42, hy - 4); ctx.quadraticCurveTo(hx - 48, hy + 14, hx - 34, hy + 26); ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(hx - 33, hy + 27, 3.6, 0, TAU); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();

    // ---- 炫彩运动墨镜 ----
    ctx.save();
    const sg2 = () => {
      ctx.beginPath();
      ctx.moveTo(hx - 16, hy - 8);
      ctx.quadraticCurveTo(hx + 2, hy - 16, hx + 26, hy - 13);
      ctx.quadraticCurveTo(hx + 35, hy - 8, hx + 30, hy + 0);
      ctx.quadraticCurveTo(hx + 10, hy + 10, hx - 8, hy + 6);
      ctx.quadraticCurveTo(hx - 17, hy + 2, hx - 16, hy - 8);
      ctx.closePath();
    };
    const glg = ctx.createLinearGradient(hx - 16, hy - 10, hx + 30, hy + 6);
    glg.addColorStop(0, '#ff5f8a'); glg.addColorStop(0.5, '#ff9364'); glg.addColorStop(1, '#ffd166');
    sg2(); ctx.fillStyle = glg; ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.save(); sg2(); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.58)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx - 8, hy + 6); ctx.lineTo(hx + 8, hy - 14); ctx.moveTo(hx + 2, hy + 6); ctx.lineTo(hx + 17, hy - 13); ctx.stroke();
    ctx.fillStyle = 'rgba(95,225,235,0.45)'; ctx.beginPath(); ctx.ellipse(hx + 20, hy + 2, 10, 4, -0.25, 0, TAU); ctx.fill();
    ctx.restore();
    // 镜腿
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx - 16, hy - 7); ctx.lineTo(hx - 27, hy - 4); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(hx + 22, hy - 8, 2, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // ---- 近侧腿 ----
  drawLeg20(ctx, pose, 'near');

  // ---- 近侧翼 + 飞羽 + 手套 ----
  {
    for (const f of w.feathers) {
      const fp = featherPath(f);
      const fg2 = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]);
      fg2.addColorStop(0, '#ffffff'); fg2.addColorStop(0.45, '#d7ecfc'); fg2.addColorStop(0.8, '#8cd4f3'); fg2.addColorStop(1, '#34bfd8');
      ctx.fillStyle = fg2; ctx.fill(fp); ctx.strokeStyle = C.ink; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke(fp);
      ctx.save(); ctx.clip(fp);
      const sh = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]);
      sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.62, 'rgba(255,255,255,0.2)'); sh.addColorStop(1, 'rgba(60,150,210,0.32)');
      ctx.fillStyle = sh; ctx.fill(fp);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.moveTo(f.root[0], f.root[1]); ctx.quadraticCurveTo(f.ctrlTop[0], f.ctrlTop[1], f.tip[0], f.tip[1]); ctx.stroke();
      ctx.restore();
    }
    const wp = wingPath(pose, 'near');
    const wg = ctx.createLinearGradient(w.shoulder.x + 20, w.shoulder.y - 20, w.grip.x + 10, w.grip.y + 36);
    wg.addColorStop(0, '#ffffff'); wg.addColorStop(0.4, '#e3f4ff'); wg.addColorStop(0.75, '#b1dcf7'); wg.addColorStop(1, '#7fc5ef');
    ctx.fillStyle = wg; ctx.fill(wp);
    ctx.save(); ctx.clip(wp);
    // 覆羽
    ctx.strokeStyle = 'rgba(70,120,175,0.4)'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(w.elbow.x + 2 + i * 8, w.elbow.y + 10 + i * 6, 16, 0.2, 1.35); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(w.shoulder.x + 4 + i * 9, w.shoulder.y - 6 + i * 6); ctx.quadraticCurveTo(w.elbow.x + 10 + i * 6, w.elbow.y - 14 + i * 4, w.wrist.x + 2, w.wrist.y - 30 + i * 6); ctx.stroke(); }
    // 袖口彩条
    ctx.strokeStyle = 'rgba(255,107,107,0.8)'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(w.shoulder.x - 8, w.shoulder.y + 6); ctx.quadraticCurveTo(w.shoulder.x + 2, w.shoulder.y + 18, w.shoulder.x + 16, w.shoulder.y + 20); ctx.stroke();
    ctx.strokeStyle = 'rgba(34,205,197,0.8)'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(w.shoulder.x - 4, w.shoulder.y + 14); ctx.quadraticCurveTo(w.shoulder.x + 6, w.shoulder.y + 26, w.shoulder.x + 22, w.shoulder.y + 28); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke(wp);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(w.shoulder.x + 2, w.shoulder.y - 13); ctx.quadraticCurveTo(w.elbow.x + 6, w.elbow.y - 15, w.wrist.x - 4, w.wrist.y - 12); ctx.stroke();
    // 手套
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(w.grip.x + 1, w.grip.y + 3, 11, 0, TAU); ctx.fill();
    const gg = ctx.createLinearGradient(w.grip.x - 8, w.grip.y - 4, w.grip.x + 8, w.grip.y + 12);
    gg.addColorStop(0, '#ffd166'); gg.addColorStop(0.55, '#ff9d62'); gg.addColorStop(1, '#ff6b6b');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(w.grip.x + 1, w.grip.y + 3, 8.6, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(w.grip.x - 1.4, w.grip.y + 0.4, 2.3, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(w.grip.x + 1, w.grip.y + 3, 5.2, 0.3, 1.6); ctx.stroke();
  }
}

// ============================================================
// 竖屏后期：柔光、颗粒、暗角
// ============================================================
function buildGrain20() {
  return getCached('s20_grain_v1', 160, 160, (g) => {
    const rng = seededRandom(202020), img = g.createImageData(160, 160);
    for (let i = 0; i < 160 * 160; i++) {
      const v = 255 * rng();
      img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 14 + (rng() * 18 | 0);
    }
    g.putImageData(img, 0, 0);
  });
}

function drawPostFx(ctx, t) {
  // 暖色日光柔光
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  let g = ctx.createRadialGradient(486, 160, 10, 486, 160, 320);
  g.addColorStop(0, 'rgba(255,246,204,0.46)'); g.addColorStop(0.45, 'rgba(255,226,170,0.16)'); g.addColorStop(1, 'rgba(255,226,170,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 558, 600);
  ctx.restore();
  // 上下通透柔光
  let hz = ctx.createLinearGradient(0, 0, 0, 420);
  hz.addColorStop(0, 'rgba(255,255,255,0.14)'); hz.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hz; ctx.fillRect(0, 0, 558, 420);
  // 颗粒
  ctx.save(); ctx.globalAlpha = 0.085; ctx.fillStyle = ctx.createPattern(buildGrain20(), 'repeat');
  const sh = Math.floor(t * 30) % 160; ctx.translate(sh, sh % 89); ctx.fillRect(-160, -160, 720, 1160); ctx.restore();
  // 内暗角
  const vg = ctx.createRadialGradient(279, 450, 240, 279, 470, 720);
  vg.addColorStop(0, 'rgba(12,30,52,0)'); vg.addColorStop(0.72, 'rgba(12,30,52,0.06)'); vg.addColorStop(1, 'rgba(12,30,52,0.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, 558, 1000);
}

// ============================================================
// 弹幕、红心与 App 界面
// ============================================================
const FLOAT_COMMENTS = [
  '这路我熟！', '已被鹈鹕种草', '链条：我谢谢你', '建议纳入科目三', '刚刷到，已经第 20 集了', '这车是碳纤维吧？',
  '点赞 = 投喂小鱼干', '骑慢点，等等我的外卖', '头盔在哪买的？', '请保持车距（物理）', '喙：我先走一步', '第 20 份答卷，满分',
];
const FLOATERS = (() => {
  const rng = seededRandom(2020202), arr = [];
  for (let i = 0; i < 8; i++) {
    arr.push({
      comment: false, phase: (i / 8 + rng() * 0.1) % 1, cycle: 3.5 + rng() * 1.2,
      x: 20 + rng() * 502, rise: 470 + rng() * 190, drift: (rng() - 0.5) * 70,
      size: 7.5 + rng() * 5.2, hue: rng(), rot: (rng() - 0.5) * 0.16,
    });
  }
  for (let i = 0; i < 6; i++) {
    arr.push({
      comment: true, text: FLOAT_COMMENTS[i % FLOAT_COMMENTS.length], phase: (i / 6 + rng() * 0.12) % 1,
      cycle: 4.8 + rng() * 1.2, x: 26 + rng() * 104, rise: 450 + rng() * 150,
      drift: (rng() - 0.5) * 18, size: 13, hue: rng(), rot: (rng() - 0.5) * 0.12,
    });
  }
  return arr;
})();

function drawFloaters(ctx, local, t) {
  ctx.save();
  for (const f of FLOATERS) {
    const u = (((local / f.cycle + f.phase) % 1) + 1) % 1;
    if (u < 0.02 || u > 0.97) continue;
    const a = smoothstep(0.02, 0.14, u) * (1 - smoothstep(f.comment ? 0.62 : 0.78, f.comment ? 0.86 : 0.97, u));
    const y = 916 - u * f.rise;
    const x = f.x + Math.sin(u * 5 + f.phase * 6) * 10 + f.drift * u;
    ctx.save(); ctx.globalAlpha = a * (f.comment ? 0.95 : 0.9); ctx.translate(x, y); ctx.rotate(f.rot + Math.sin(u * 4 + f.phase) * 0.05);
    if (f.comment) {
      const fs = 13.2, text = f.text;
      ctx.font = '700 ' + fs + 'px "Microsoft YaHei","SimHei",sans-serif';
      const tw = ctx.measureText(text).width;
      const w = tw + 24, h = 26;
      ctx.fillStyle = 'rgba(14,26,44,0.46)'; ctx.beginPath(); roundRectPath(ctx, -w / 2, -h / 2, w, h, 13); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 0, 0.5);
    } else {
      const s = f.size;
      ctx.shadowColor = 'rgba(255,80,130,0.5)'; ctx.shadowBlur = 6;
      ctx.fillStyle = f.hue > 0.5 ? '#ff5f86' : '#ff84a7';
      heartShape(ctx, 0, 0, s); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.beginPath(); ctx.arc(-s * 0.38, -s * 0.3, s * 0.15, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();

  // 节拍点赞爆发：每次拍点从心形按钮向上冒小爱心
  const bp = ((t / 0.5) % 1 + 1) % 1;
  const lx = 529, ly = 534;
  for (let k = 0; k < 3; k++) {
    const bu = ((bp + k * 0.28) % 1 + 1) % 1;
    const a = (1 - bu) * 0.9;
    const y = ly - 22 - bu * (74 + k * 14);
    const x = lx - 10 + k * 12 + Math.sin(bu * 5 + k) * 12;
    ctx.save(); ctx.globalAlpha = a * 0.85; ctx.fillStyle = k === 1 ? '#ff84a7' : '#ff5f86';
    heartShape(ctx, x, y, 7 - k * 1.4, Math.sin(bu * 3 + k) * 0.25); ctx.fill(); ctx.restore();
  }
}

function drawAvatar(ctx, cx, cy) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, 21, 0, TAU); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = '#fff3d6'; ctx.fillRect(cx - 22, cy - 22, 44, 44);
  ctx.fillStyle = '#8ddfe8'; ctx.beginPath(); ctx.arc(cx + 4, cy - 10, 20, 0, TAU); ctx.fill();
  // 迷你鹈鹕
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(cx - 4, cy + 4, 15, 13, -0.2, 0, TAU); ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(cx + 7, cy + 1); ctx.lineTo(cx + 23, cy + 5); ctx.lineTo(cx + 8, cy + 10); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(cx + 5, cy - 1, 2, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(cx, cy, 21, 0, TAU); ctx.stroke();
  // 关注 +
  ctx.fillStyle = '#ff4d6d'; ctx.beginPath(); ctx.arc(cx, cy + 20, 9, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx - 4, cy + 20); ctx.lineTo(cx + 4, cy + 20); ctx.moveTo(cx, cy + 16); ctx.lineTo(cx, cy + 24); ctx.stroke();
  ctx.restore();
}

function drawRailIconLabel(ctx, text, cx, y) {
  drawText(ctx, text, cx, y, { size: 13, weight: '700', family: 'hei', color: '#ffffff', align: 'center', shadowColor: 'rgba(8,20,40,0.65)', shadowBlur: 4 });
}

function drawAppUI(ctx, t, local, progress, beatPhase) {
  const RX = 529;
  // 顶部压暗
  let tg = ctx.createLinearGradient(0, 0, 0, 116);
  tg.addColorStop(0, 'rgba(10,24,42,0.5)'); tg.addColorStop(0.55, 'rgba(10,24,42,0.24)'); tg.addColorStop(1, 'rgba(10,24,42,0)');
  ctx.fillStyle = tg; ctx.fillRect(0, 0, 558, 116);
  // 右侧压暗（给按钮让路）
  let rg = ctx.createLinearGradient(440, 0, 558, 0);
  rg.addColorStop(0, 'rgba(8,20,38,0)'); rg.addColorStop(1, 'rgba(8,20,38,0.34)');
  ctx.fillStyle = rg; ctx.fillRect(440, 90, 118, 800);
  // 底部压暗
  let bg = ctx.createLinearGradient(0, 780, 0, 996);
  bg.addColorStop(0, 'rgba(8,18,34,0)'); bg.addColorStop(0.55, 'rgba(8,18,34,0.42)'); bg.addColorStop(1, 'rgba(8,18,34,0.68)');
  ctx.fillStyle = bg; ctx.fillRect(0, 780, 558, 220);

  // ---- 状态栏 ----
  drawText(ctx, '9:41', 20, 30, { size: 14.5, weight: '700', family: 'hei', color: '#ffffff' });
  for (let i = 0; i < 4; i++) { ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.95; ctx.fillRect(472 + i * 5.5, 28 - i * 2.4, 3.6, 5 + i * 2.4); }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(506, 30, 3 + i * 3.4, -Math.PI * 0.78, -Math.PI * 0.22); ctx.stroke(); }
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(506, 30, 1.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.beginPath(); roundRectPath(ctx, 528, 22, 22, 11, 3.2); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); roundRectPath(ctx, 530.4, 24.4, 14.4, 6.2, 1.6); ctx.fill();
  ctx.fillRect(551, 25.4, 2, 4.2);

  // ---- App 顶栏 ----
  const ix = 18, iy = 50;
  const ig = ctx.createLinearGradient(ix, iy, ix + 25, iy + 25); ig.addColorStop(0, '#ff5d8a'); ig.addColorStop(1, '#ffd166');
  ctx.fillStyle = ig; ctx.beginPath(); roundRectPath(ctx, ix, iy, 25, 25, 8); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(ix + 10, iy + 7); ctx.lineTo(ix + 18.5, iy + 12.5); ctx.lineTo(ix + 10, iy + 18); ctx.closePath(); ctx.fill();
  drawText(ctx, '瞬映', 51, 70, { size: 19, weight: '900', family: 'hei', color: '#ffffff', shadowColor: 'rgba(8,20,40,0.5)', shadowBlur: 4 });
  drawText(ctx, 'SHUNYING', 91, 69, { size: 9.5, weight: '700', family: 'mono', color: 'rgba(255,255,255,0.72)', letterSpacing: 1.8 });
  drawText(ctx, '关注', 246, 70, { size: 16, weight: '600', family: 'hei', color: 'rgba(255,255,255,0.76)', align: 'center' });
  drawText(ctx, '推荐', 318, 70, { size: 17.5, weight: '800', family: 'hei', color: '#ffffff', align: 'center' });
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); roundRectPath(ctx, 303, 78, 30, 3.4, 1.7); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(336, 79.7, 2.2, 0, TAU); ctx.fill();
  // 搜索
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(528, 65, 6.4, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(533, 70); ctx.lineTo(540, 77); ctx.stroke();

  // ---- 右侧操作栏 ----
  drawAvatar(ctx, RX, 464);
  // 点赞（心）
  const pulse = Math.exp(-Math.pow(beatPhase / 0.18, 2));
  const hs = 1 + 0.22 * pulse;
  ctx.save(); ctx.translate(RX, 534); ctx.scale(hs, hs);
  ctx.shadowColor = 'rgba(20,20,50,0.4)'; ctx.shadowBlur = 6;
  ctx.fillStyle = '#ff4d6d'; heartShape(ctx, 0, 0, 14 + 1.5 * pulse); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(-5.4, -4.2, 2.3, 0, TAU); ctx.fill();
  ctx.restore();
  if (pulse > 0.15) {
    const pr = 18 + (1 - pulse) * 26;
    ctx.strokeStyle = 'rgba(255,95,134,' + (pulse * 0.65).toFixed(3) + ')'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(RX, 534, pr, 0, TAU); ctx.stroke();
  }
  drawRailIconLabel(ctx, '12.8 万', RX, 568);
  // 评论
  ctx.save(); ctx.fillStyle = '#ffffff';
  ctx.beginPath(); roundRectPath(ctx, RX - 15, 592, 30, 23, 8); ctx.fill();
  ctx.beginPath(); ctx.moveTo(RX - 8, 611); ctx.lineTo(RX - 12, 620); ctx.lineTo(RX + 1, 614); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1c3858'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(RX + i * 7, 603.5, 2, 0, TAU); ctx.fill(); }
  ctx.restore();
  drawRailIconLabel(ctx, '2046', RX, 640);
  // 收藏（星）
  ctx.save(); ctx.translate(RX, 680);
  ctx.fillStyle = '#ffcf4a'; starPath(ctx, 0, 0, 15, 7, 5, -Math.PI / 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.restore();
  drawRailIconLabel(ctx, '1.2 万', RX, 712);
  // 分享
  ctx.save(); ctx.translate(RX, 756); ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-15, 8); ctx.quadraticCurveTo(-14, -12, 12, -9); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, -18); ctx.lineTo(15, -9); ctx.lineTo(4, 0); ctx.stroke();
  ctx.restore();
  drawRailIconLabel(ctx, '8721', RX, 790);
  // 旋转唱片
  ctx.save(); ctx.translate(RX, 866); ctx.rotate(t * 2.6);
  ctx.fillStyle = 'rgba(10,24,44,0.75)'; ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.fill();
  const dg = ctx.createLinearGradient(-22, -22, 22, 22); dg.addColorStop(0, '#ff7b9c'); dg.addColorStop(0.5, '#ffd166'); dg.addColorStop(1, '#5fe1e6');
  ctx.strokeStyle = dg; ctx.lineWidth = 5.5; ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ff5d8a'; ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(RX, 866, 26 + 1.5 * pulse, 0, TAU); ctx.stroke();

  // ---- 左下角信息 ----
  // 地点胶囊
  ctx.fillStyle = 'rgba(10,26,46,0.5)'; ctx.beginPath(); roundRectPath(ctx, 16, 788, 156, 24, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#7ff0e6'; ctx.beginPath(); ctx.arc(28, 800.2, 3.4, 0, TAU); ctx.fill();
  drawText(ctx, '滨江绿道 · 晴 24°C', 38, 805.2, { size: 12.8, weight: '600', family: 'hei', color: 'rgba(255,255,255,0.94)' });
  // 用户名
  drawText(ctx, '@鹈鹕测试', 16, 836, { size: 18.5, weight: '900', family: 'hei', color: '#ffffff', shadowColor: 'rgba(6,18,36,0.6)', shadowBlur: 5 });
  ctx.fillStyle = '#2fd4ff'; ctx.beginPath(); ctx.arc(103, 829.5, 7.2, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(99.5, 829.5); ctx.lineTo(102.3, 832.2); ctx.lineTo(107, 827.2); ctx.stroke();
  // 文案
  drawText(ctx, '今天的风，适合骑车。', 16, 861, { size: 15.5, weight: '600', family: 'hei', color: '#ffffff', shadowColor: 'rgba(6,18,36,0.55)', shadowBlur: 4 });
  drawText(ctx, '#骑行日常 #城市漫游 #鹈鹕测试', 16, 883, { size: 14, weight: '700', family: 'hei', color: '#b8f6ff', shadowColor: 'rgba(6,18,36,0.55)', shadowBlur: 4 });
  drawText(ctx, '#第20份答卷 #人类早期驯服单车珍贵影像', 16, 903, { size: 13.2, weight: '600', family: 'hei', color: 'rgba(196,244,255,0.9)', shadowColor: 'rgba(6,18,36,0.55)', shadowBlur: 3 });
  // 音乐信息（滚动）
  const noteX = 25, noteY = 924;
  ctx.save(); ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(noteX - 3, noteY, 4.2, 3, -0.3, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(noteX + 8, noteY - 2, 4.2, 3, -0.3, 0, TAU); ctx.fill();
  ctx.fillRect(noteX + 0.2, noteY - 9, 2, 9); ctx.fillRect(noteX + 11, noteY - 11, 2, 9);
  ctx.beginPath(); ctx.moveTo(noteX + 0.2, noteY - 9); ctx.lineTo(noteX + 13, noteY - 12); ctx.lineTo(noteX + 13, noteY - 8); ctx.lineTo(noteX + 0.2, noteY - 5); ctx.closePath(); ctx.fill();
  ctx.restore();
  const marquee = '原声 · 轻快流行节拍 Pop Beat  ·  瞬映音乐  ·  ';
  const mw = 232, mtext = marquee + marquee;
  ctx.save(); ctx.beginPath(); ctx.rect(42, 911, mw, 22); ctx.clip();
  ctx.font = '600 13.2px "Microsoft YaHei","SimHei",sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const tw = ctx.measureText(marquee).width;
  const moff = (local * 38) % tw;
  ctx.fillText(mtext, 42 - moff, 924);
  ctx.restore();

  // ---- 底部进度条 ----
  const trackX = 16, trackW = 526, ty = 972;
  ctx.fillStyle = 'rgba(255,255,255,0.34)'; ctx.beginPath(); roundRectPath(ctx, trackX, ty - 2, trackW, 4, 2); ctx.fill();
  const pw = Math.max(5, trackW * clamp01(progress));
  const pg = ctx.createLinearGradient(trackX, 0, trackX + trackW, 0); pg.addColorStop(0, '#ff5d8a'); pg.addColorStop(0.6, '#ffb45c'); pg.addColorStop(1, '#ffe36e');
  ctx.fillStyle = pg; ctx.beginPath(); roundRectPath(ctx, trackX, ty - 2.4, pw, 4.8, 2.4); ctx.fill();
  ctx.save(); ctx.shadowColor = 'rgba(255,220,130,0.9)'; ctx.shadowBlur = 9;
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(trackX + pw, ty, 5.4, 0, TAU); ctx.fill(); ctx.restore();
  drawText(ctx, '00:0' + Math.max(0, Math.min(6, Math.floor(local))), 16, 956, { size: 11, weight: '600', family: 'mono', color: 'rgba(255,255,255,0.85)', letterSpacing: 0.6 });
  drawText(ctx, '00:06', 542, 956, { size: 11, weight: '600', family: 'mono', color: 'rgba(255,255,255,0.7)', align: 'right', letterSpacing: 0.6 });
}

// ============================================================
// 竖屏外框
// ============================================================
function drawPortraitFrame(ctx, env, t) {
  ctx.save();
  // 外发光
  ctx.save();
  ctx.shadowColor = 'rgba(255,90,160,0.6)'; ctx.shadowBlur = 26 + (env.pulse || 0) * 24;
  ctx.strokeStyle = 'rgba(255,150,200,0.45)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); roundRectPath(ctx, PX - 2, PY - 2, PW + 4, PH + 4, PR + 2); ctx.stroke();
  ctx.restore();
  // 渐变边
  const g = ctx.createLinearGradient(PX, PY, PX + PW, PY + PH);
  g.addColorStop(0, '#ff6b9d'); g.addColorStop(0.35, '#ffd166'); g.addColorStop(0.68, '#5fe1e6'); g.addColorStop(1, '#7b8dff');
  ctx.strokeStyle = g; ctx.lineWidth = 2.8; ctx.beginPath(); roundRectPath(ctx, PX, PY, PW, PH, PR); ctx.stroke();
  // 内侧细线
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.2; ctx.beginPath(); roundRectPath(ctx, PX + 4, PY + 4, PW - 8, PH - 8, PR - 4); ctx.stroke();
  // 外框三角指示（左右两侧小缺口）
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  for (const sy of [200, 500, 800]) {
    ctx.beginPath(); ctx.moveTo(PX - 12, sy - 8); ctx.lineTo(PX - 2, sy); ctx.lineTo(PX - 12, sy + 8); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(PX + PW + 12, sy - 8); ctx.lineTo(PX + PW + 2, sy); ctx.lineTo(PX + PW + 12, sy + 8); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// 卷轴模式下两侧黑边底部的一条匀速滚动条：角速度与 296.3px/s 的卷轴镜头一致，
// 让画框外的固定版式也带有"世界正在向左流动"的动势（纯 local 函数，仍为确定性动画）。
function drawWingTicker(ctx, local) {
  const seg = '2020s · 竖屏短视频 · VERTICAL SHORT VIDEO · 瞬映 · 9:16 · 60 FPS · 算法推荐 · 跟拍镜头 · ';
  ctx.save();
  ctx.beginPath(); ctx.rect(VX, 940, VW, 54); ctx.clip();
  ctx.font = '700 14.5px "Microsoft YaHei","SimHei",sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(seg).width;
  const period = w + 70;
  const off = (local * 296.3) % period;
  for (let x = VX + 16 - off; x < 1389 + 20; x += period) {
    ctx.fillStyle = 'rgba(150,228,255,0.30)'; ctx.fillText(seg, x, 968);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.09)'; ctx.fillRect(VX, 942, VW, 1); ctx.fillRect(VX, 994, VW, 1);
  ctx.restore();
}

// ============================================================
// 主渲染
// ============================================================
// 卷轴进场时的临时标题贴纸（画在竖屏画框上沿）：
// 进场 wipe 会把左侧黑边上的主标题卡暂时压在旧版块下面，local≈2.6 后主标题完全露出，
// 这张贴纸随之淡出；仅在滚动世界（env.scrollDx 存在）且本地 0.2–2.7s 出现，预览不受影响。
function drawEntranceTitle(ctx, local) {
  const a = smoothstep(0.18, 0.45, local) * (1 - smoothstep(2.05, 2.5, local));
  if (a <= 0.004) return;
  ctx.save();
  ctx.globalAlpha *= a;
  const cx = 279, y = 106, w = 414, h = 106;
  ctx.translate(0, (1 - a) * -10);
  // 深色半透明背板
  ctx.save();
  ctx.shadowColor = 'rgba(6,20,44,0.55)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.fillStyle = 'rgba(8,22,44,0.62)';
  ctx.beginPath(); roundRectPath(ctx, cx - w / 2, y, w, h, 20); ctx.fill();
  ctx.restore();
  // 渐变描边
  const bg = ctx.createLinearGradient(cx - w / 2, y, cx + w / 2, y + h);
  bg.addColorStop(0, 'rgba(255,107,157,0.92)'); bg.addColorStop(0.45, 'rgba(255,209,102,0.72)'); bg.addColorStop(1, 'rgba(95,225,230,0.92)');
  ctx.strokeStyle = bg; ctx.lineWidth = 1.8; ctx.beginPath(); roundRectPath(ctx, cx - w / 2, y, w, h, 20); ctx.stroke();
  drawText(ctx, 'CHAPTER 20 / 21  ·  NOW STREAMING', cx, y + 22, { size: 11.2, weight: '700', family: 'mono', color: '#ff9ec2', align: 'center', letterSpacing: 2 });
  drawText(ctx, '竖屏短视频', cx, y + 54, { size: 40, weight: '900', family: 'hei', color: '#ffffff', align: 'center', letterSpacing: 2, shadowColor: 'rgba(255,75,155,0.5)', shadowBlur: 14 });
  drawText(ctx, 'VERTICAL SHORT VIDEO  ·  2020 年代', cx, y + 84, { size: 13.5, weight: '700', family: 'hei', color: '#9af1ff', align: 'center', letterSpacing: 1.4 });
  ctx.restore();
}

function draw(ctx, t, env) {
  const start = env.seg && Number.isFinite(env.seg.start) ? env.seg.start : S20_START;
  const local = Number.isFinite(env.local) ? env.local : t - start;
  const progress = clamp01((Number.isFinite(env.local) ? local : t - start) / 6);
  const beatPhase = ((t / 0.5) % 1 + 1) % 1;
  const pose = computePose(t);
  const inScroll = Number.isFinite(env.scrollDx);
  const dx = inScroll ? env.scrollDx : 0;
  // 卷轴世界：屏幕 x = 世界本地 x + dx。把原“本地 3.0”的竖屏版式整体平移 follow=-dx，
  // 让 9:16 画框、两侧黑边与虚构 App UI 像跟拍摄影机一样固定在屏幕原位；
  // 竖屏内的街景本身按 local 做多速度视差向左滚动，主体 pose 已由舞台平移到屏幕中心。
  const follow = -dx;

  ctx.save();
  ctx.lineJoin = 'round';

  // 两侧黑边版式（固定在屏幕原位）
  ctx.save(); ctx.translate(follow, 0);
  const wings = getCached('s20_wings_v2', VW, VH, paintWings);
  ctx.drawImage(wings, VX, 0);
  drawLeftWing(ctx, t, local);
  drawRightWing(ctx, t, local);
  if (inScroll) drawWingTicker(ctx, local);
  ctx.restore();

  // 竖屏内容（严格裁剪到 9:16 圆角框）
  ctx.save();
  ctx.translate(follow, 0);
  ctx.beginPath(); roundRectPath(ctx, PX, PY, PW, PH, PR); ctx.clip();   // 裁切区域固定在设备坐标的屏幕画框上
  ctx.save(); ctx.translate(PX, 0);
  drawVideoBackdrop(ctx, t, local);
  ctx.restore();
  // 主体使用共享 pose 的世界本地坐标（pose 已被舞台平移 -dx，落在屏幕中心）；
  // 临时撤掉 follow 平移，把主体放回世界本地坐标即可，画框裁切不受影响。
  ctx.save(); ctx.translate(-follow, 0); drawPelican20(ctx, pose, t); ctx.restore();
  ctx.save(); ctx.translate(PX, 0);
  drawPostFx(ctx, t);
  drawFloaters(ctx, local, t);
  drawAppUI(ctx, t, local, progress, beatPhase);
  if (inScroll && local < 2.9) drawEntranceTitle(ctx, local);
  ctx.restore();
  ctx.restore();

  ctx.save(); ctx.translate(follow, 0); drawPortraitFrame(ctx, env, t); ctx.restore();

  // 破屏而出：长喙与喉囊探出 9:16 竖屏，进入右侧黑边（同一 pose、同一画法，仅裁框外）
  ctx.save();
  ctx.translate(follow, 0);
  ctx.beginPath(); ctx.rect(PX + PW - 1.6, 0, 150, VH); ctx.clip();
  ctx.translate(-follow, 0);
  drawPelican20(ctx, pose, t);
  ctx.restore();
  ctx.restore();
}

export default {
  id: 's20_shortvideo',
  render(ctx, t, env) { draw(ctx, t, env || {}); },
};
