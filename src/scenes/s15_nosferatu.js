/**
 * 15 《诺斯费拉图》— 1922 德国表现主义默片。
 * 全片 89–95s。本版块不直接画鹈鹕本体，只在楼梯墙壁上投下巨大且拉长的骑行剪影；
 * local 2.0（91.0s）浮现默片字幕卡；local 2.7–4.95 镜头跟随鹈鹕世界 x 沿台阶抬升
 * （墙/窗/楼梯/前景等世界层整体做镜头平移，影子始终钉在屏幕 (500,842)），
 * 让每级台阶依次从轮下流过并在 local 5.0 前收回标准构图，95.0s 交由主调度“通电”。
 */
import * as kit from '../kit/index.js';
import {
  computePose, pelicanSilhouettePaths, bikeSilhouettePaths, spokeSegments,
} from '../rig/rig.js';

const { TAU, clamp, lerp, smoothstep, seededRandom, hash01, withAlpha, traceSmooth, drawText } = kit;
const LEFT = -3500 / 9;
const RIGHT = 12500 / 9;
const BG_W = 1778, BG_H = 1000;
const INK = '#070909';

// —— 登阶镜头 ——
// 墙/窗/楼梯/前景共用的世界层画布向四周出血：上摇时露出顶部墙面，镜头下探时露出底部石阶，
// 横向跟拍（camX<0）时右侧多留 300 的墙面与前景。原始 [-389,1389]×[0,1000] 内的画法不变。
const PAD_RIGHT = 300, PAD_TOP = 380, PAD_BOTTOM = 180;
const BG_CACHE_W = BG_W + PAD_RIGHT, BG_CACHE_H = BG_H + PAD_TOP + PAD_BOTTOM;
const STEP_X0 = 606, STEP_Y0 = 1000, STEP_RUN = 44, STEP_RISE = 46, STEP_COUNT = 11;
const CLIMB = { start: 2.70, end: 4.32, recover: 4.95, fade: 0.38, delta: 0.5 };

function smoother(a, b, x) {
  if (x <= a) return 0; if (x >= b) return 1;
  const t = (x - a) / (b - a); return t * t * t * (t * (t * 6 - 15) + 10);
}
/** 台阶剖面在 hero 世界 x 处的平滑高度：每级踏板中段精确停在该级高度，阶沿处平滑起跳。 */
function stairSmoothY(u) {
  let s = 0;
  for (let k = 0; k < STEP_COUNT; k++) s += smoother(k - CLIMB.delta, k + CLIMB.delta, u);
  return STEP_Y0 - STEP_RISE * s;
}
/**
 * 登阶镜头：返回世界层要叠加的 (x,y) 平移与当前踩到的台阶进度 u（0=第一级踏面，11=登顶）。
 * hero 的版块世界坐标 xa = 500 + speed·(local−3)（local=3 时与标准构图重合）。
 * local 2.7–4.32 之间把「hero 当前世界 x 处的台阶高度」送到锚点 y=842：y = 842 − 台阶高；
 * 同时 camX 让 hero 在画面里更早走过整段楼梯，留出 local 4.32–4.95 把 camX/camY 平滑收回 0。
 */
function stairCamera(local, speed) {
  const { start, end, recover, fade } = CLIMB;
  if (local <= start || local >= recover) return { x: 0, y: 0, u: STEP_COUNT };
  const u0 = (500 + speed * (start - 3) - STEP_X0) / STEP_RUN;
  const xEnd = (500 + speed * (end - 3)) - (STEP_X0 + STEP_COUNT * STEP_RUN);
  const yEnd = 842 - stairSmoothY(STEP_COUNT);
  if (local <= end) {
    const u = u0 + (STEP_COUNT - u0) * ((local - start) / (end - start));
    const xa = 500 + speed * (local - 3);
    return {
      x: xa - (STEP_X0 + u * STEP_RUN),
      y: smoother(start, start + fade, local) * (842 - stairSmoothY(u)),
      u,
    };
  }
  const k = 1 - smoother(end, recover, local);
  return { x: xEnd * k, y: yEnd * k, u: STEP_COUNT };
}

function polyFill(g, pts, fill) {
  g.beginPath();
  for (let i = 0; i < pts.length; i++) { if (i) g.lineTo(pts[i][0], pts[i][1]); else g.moveTo(pts[i][0], pts[i][1]); }
  g.closePath(); g.fillStyle = fill; g.fill();
}

/* ============================================================ 远景 + 中景 + 路面（缓存） */
function archPath(g, cx, bottom, w, apex, spring) {
  const half = w / 2, l = cx - half, r = cx + half;
  g.beginPath();
  g.moveTo(l, bottom); g.lineTo(l, spring);
  g.bezierCurveTo(l, spring - (spring - apex) * 0.56, cx - half * 0.44, apex + 16, cx, apex);
  g.bezierCurveTo(cx + half * 0.44, apex + 16, r, spring - (spring - apex) * 0.56, r, spring);
  g.lineTo(r, bottom); g.closePath();
}

function drawGothicWindow(g, cx, bottom, w, apex, spring, seed) {
  const half = w / 2, l = cx - half, r = cx + half;
  // 石框
  g.save();
  archPath(g, cx, bottom, w, apex, spring);
  g.strokeStyle = '#151c1a'; g.lineWidth = 32; g.lineJoin = 'round'; g.stroke();
  g.strokeStyle = '#46514c'; g.lineWidth = 18; g.stroke();
  g.strokeStyle = '#777e72'; g.lineWidth = 4; g.stroke();
  // 玻璃
  const gl = g.createLinearGradient(cx, apex, cx, bottom);
  gl.addColorStop(0, '#e6dfc2'); gl.addColorStop(0.4, '#b4bfb2'); gl.addColorStop(0.75, '#637873'); gl.addColorStop(1, '#2c3d3c');
  archPath(g, cx, bottom, w, apex, spring); g.fillStyle = gl; g.fill();
  g.restore();

  // 玻璃内：月亮、铅条格、破碎的暗影
  g.save();
  archPath(g, cx, bottom, w, apex, spring); g.clip();
  const moon = g.createRadialGradient(cx - 20, apex + 100, 4, cx - 20, apex + 100, 86);
  moon.addColorStop(0, 'rgba(248,242,218,0.95)'); moon.addColorStop(0.32, 'rgba(244,237,208,0.55)'); moon.addColorStop(1, 'rgba(240,232,200,0)');
  g.fillStyle = moon; g.fillRect(cx - half, apex, w, 220);
  g.beginPath(); g.arc(cx - 20, apex + 100, 26, 0, TAU); g.fillStyle = 'rgba(250,244,220,0.78)'; g.fill();
  // 铅条菱格
  g.strokeStyle = 'rgba(15,24,24,0.24)'; g.lineWidth = 1.6;
  for (let k = -10; k < 16; k++) {
    g.beginPath(); g.moveTo(cx + k * 26, apex); g.lineTo(cx + k * 26 + 180, bottom); g.stroke();
    g.beginPath(); g.moveTo(cx + k * 26, apex); g.lineTo(cx + k * 26 - 180, bottom); g.stroke();
  }
  // 几块破玻璃
  g.fillStyle = 'rgba(9,15,15,0.5)';
  polyFill(g, [[l + 16, bottom - 90], [l + 52, bottom - 130], [l + 40, bottom - 60], [l + 16, bottom - 46]], 'rgba(9,15,15,0.42)');
  polyFill(g, [[r - 22, spring + 40], [r - 54, spring + 76], [r - 22, spring + 112]], 'rgba(9,15,15,0.34)');
  g.restore();

  // 窗棂与花饰
  g.save();
  archPath(g, cx, bottom, w, apex, spring); g.clip();
  const transom = spring + 64;
  g.fillStyle = INK;
  g.fillRect(cx - 4.5, spring - 26, 9, bottom - spring + 26);
  g.fillRect(l, transom, w, 7);
  g.fillRect(l, bottom - 74, w, 5);
  // 尖拱花饰：左右小尖拱 + 中央四叶
  g.strokeStyle = INK; g.lineWidth = 5; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(cx - 4, transom); g.bezierCurveTo(cx - 18, spring + 22, cx - 40, spring + 6, cx - 52, spring - 22); g.stroke();
  g.beginPath(); g.moveTo(cx + 4, transom); g.bezierCurveTo(cx + 18, spring + 22, cx + 40, spring + 6, cx + 52, spring - 22); g.stroke();
  const ccx = cx, ccy = (apex + spring) / 2 + 14;
  g.beginPath(); g.arc(ccx, ccy, half * 0.3, 0, TAU); g.strokeStyle = INK; g.lineWidth = 5; g.stroke();
  g.beginPath(); g.arc(ccx, ccy, half * 0.14, 0, TAU); g.fillStyle = INK; g.fill();
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4;
    g.beginPath(); g.arc(ccx + Math.cos(a) * half * 0.18, ccy + Math.sin(a) * half * 0.18, half * 0.09, 0, TAU);
    g.fillStyle = 'rgba(226,222,200,0.7)'; g.fill();
  }
  g.restore();

  // 窗台
  g.fillStyle = '#2b3430'; g.fillRect(l - 20, bottom, w + 40, 16);
  g.fillStyle = '#7e8477'; g.fillRect(l - 20, bottom, w + 40, 3.5);
  g.fillStyle = 'rgba(4,6,6,0.6)'; g.fillRect(l - 22, bottom + 16, w + 44, 10);
  // 蜘蛛网（左上角）
  g.save(); g.strokeStyle = 'rgba(222,216,194,0.28)'; g.lineWidth = 1.2; g.lineCap = 'round';
  const wx = l - 12, wy = bottom - 12;
  for (let a = 0; a < 5; a++) { const ang = -Math.PI / 2 - a * 0.22; g.beginPath(); g.moveTo(wx, wy); g.lineTo(wx + Math.cos(ang) * 150, wy + Math.sin(ang) * 150); g.stroke(); }
  for (let k = 1; k <= 4; k++) {
    const rr = k * 28;
    g.beginPath(); g.moveTo(wx + Math.cos(-Math.PI / 2) * rr, wy + Math.sin(-Math.PI / 2) * rr);
    for (let a = 0; a < 5; a++) { const ang = -Math.PI / 2 - a * 0.22; g.lineTo(wx + Math.cos(ang) * rr * (1 - 0.1 * (a % 2)), wy + Math.sin(ang) * rr * (1 - 0.1 * (a % 2))); }
    g.stroke();
  }
  g.restore();
}

/** 与 drawWall 主循环同一种石材画法的一行石块（用于出血边的续画）。 */
function drawStoneRow(g, r, xFrom, xTo, rng, rowH = 58) {
  const y = r * rowH;
  const off = (((r % 2) + 2) % 2) * 80 + (((r % 3) + 3) % 3) * 11;
  let x = xFrom - off;
  const xs = x;
  while (x < xTo) {
    const w = 118 + Math.floor(rng() * 118);
    const tone = rng();
    g.fillStyle = tone < 0.3 ? 'rgba(14,22,20,0.26)' : tone < 0.6 ? 'rgba(196,194,170,0.085)' : tone < 0.85 ? 'rgba(10,16,15,0.16)' : 'rgba(224,214,184,0.07)';
    g.fillRect(x + 2, y + 2, w - 4, rowH - 4);
    if (rng() < 0.3) {
      g.fillStyle = 'rgba(12,18,17,0.2)'; g.fillRect(x + 8 + rng() * w * 0.3, y + 8 + rng() * 24, w * (0.2 + rng() * 0.3), 6 + rng() * 12);
    }
    g.strokeStyle = 'rgba(7,11,10,0.55)'; g.lineWidth = 3.6;
    g.beginPath(); g.moveTo(x + (rng() - 0.5) * 4, y + 3); g.lineTo(x + (rng() - 0.5) * 6, y + rowH - 3); g.stroke();
    x += w;
  }
  const xe = x + 24;
  g.strokeStyle = 'rgba(6,10,10,0.66)'; g.lineWidth = 4.4; g.lineCap = 'round';
  g.beginPath();
  for (let xx = xs, k = 0; xx <= xe; xx += 29, k++) { const yy = y + Math.sin(xx * 0.017 + r * 1.7) * 2.4; if (k) g.lineTo(xx, yy); else g.moveTo(xx, yy); }
  g.stroke();
  g.strokeStyle = 'rgba(206,202,180,0.1)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(xs, y + 5); g.lineTo(xe, y + 5); g.stroke();
}

function drawWall(g) {
  // 基础墙色
  const base = g.createLinearGradient(-389, 0, 1389, 1000);
  base.addColorStop(0, '#7e8276'); base.addColorStop(0.38, '#636b62'); base.addColorStop(0.72, '#38423d'); base.addColorStop(1, '#1a2220');
  g.fillStyle = base; g.fillRect(LEFT, -PAD_TOP, BG_CACHE_W, BG_CACHE_H);

  // 石块与灰缝
  const rng = seededRandom(1922);
  const rowH = 58;
  for (let r = 0; r < 18; r++) {
    const y = r * rowH;
    const off = (r % 2) * 80 + (r % 3) * 11;
    let x = -410 - off;
    while (x < 1410) {
      const w = 118 + Math.floor(rng() * 118);
      const tone = rng();
      g.fillStyle = tone < 0.3 ? 'rgba(14,22,20,0.26)' : tone < 0.6 ? 'rgba(196,194,170,0.085)' : tone < 0.85 ? 'rgba(10,16,15,0.16)' : 'rgba(224,214,184,0.07)';
      g.fillRect(x + 2, y + 2, w - 4, rowH - 4);
      if (rng() < 0.3) { // 石块内的斑驳
        g.fillStyle = 'rgba(12,18,17,0.2)'; g.fillRect(x + 8 + rng() * w * 0.3, y + 8 + rng() * 24, w * (0.2 + rng() * 0.3), 6 + rng() * 12);
      }
      // 竖缝
      g.strokeStyle = 'rgba(7,11,10,0.55)'; g.lineWidth = 3.6;
      g.beginPath(); g.moveTo(x + (rng() - 0.5) * 4, y + 3); g.lineTo(x + (rng() - 0.5) * 6, y + rowH - 3); g.stroke();
      x += w;
    }
    // 横缝（略起伏）
    g.strokeStyle = 'rgba(6,10,10,0.66)'; g.lineWidth = 4.4; g.lineCap = 'round';
    g.beginPath();
    for (let k = 0; k <= 62; k++) { const xx = -400 + k * 29; const yy = y + Math.sin(xx * 0.017 + r * 1.7) * 2.4; if (k) g.lineTo(xx, yy); else g.moveTo(xx, yy); }
    g.stroke();
    g.strokeStyle = 'rgba(206,202,180,0.1)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-400, y + 5); g.lineTo(1390, y + 5); g.stroke();
  }
  // 裂隙
  for (let i = 0; i < 18; i++) {
    let x = -380 + rng() * 1730, y = rng() * 900;
    g.strokeStyle = 'rgba(4,7,7,' + (0.35 + rng() * 0.35) + ')'; g.lineWidth = 1.2 + rng() * 1.8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y);
    const n = 4 + Math.floor(rng() * 5);
    for (let k = 0; k < n; k++) { x += (rng() - 0.5) * 42 + 8; y += rng() * 30; g.lineTo(x, y); }
    g.stroke();
  }
  // 水渍垂痕
  for (let i = 0; i < 15; i++) {
    const x = -360 + rng() * 1700, y0 = rng() * 500, len = 150 + rng() * 400;
    const gr = g.createLinearGradient(0, y0, 0, y0 + len);
    gr.addColorStop(0, 'rgba(8,13,12,0.25)'); gr.addColorStop(1, 'rgba(8,13,12,0)');
    g.fillStyle = gr; g.fillRect(x, y0, 8 + rng() * 22, len);
  }

  // 出血边：顶/底续画石行，右侧续画石行（只在登阶镜头平移世界层时进入画面）
  const exRng = seededRandom(1923);
  for (let rr = -Math.ceil(PAD_TOP / rowH); rr < 0; rr++) drawStoneRow(g, rr, -410, LEFT + BG_CACHE_W + 24, exRng, rowH);
  for (let rr = 18; rr * rowH < BG_H + PAD_BOTTOM; rr++) drawStoneRow(g, rr, -410, LEFT + BG_CACHE_W + 24, exRng, rowH);
  for (let rr = 0; rr < 18; rr++) drawStoneRow(g, rr, 1520, LEFT + BG_CACHE_W + 24, exRng, rowH);
  // 出血边的裂纹
  for (let i = 0; i < 10; i++) {
    let x = LEFT + 30 + exRng() * (BG_W + PAD_RIGHT - 80), y = -PAD_TOP + 24 + exRng() * (PAD_TOP - 48);
    g.strokeStyle = 'rgba(4,7,7,' + (0.3 + exRng() * 0.3) + ')'; g.lineWidth = 1.2 + exRng() * 1.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y);
    const n = 3 + Math.floor(exRng() * 4);
    for (let k = 0; k < n; k++) { x += (exRng() - 0.5) * 42 + 8; y += exRng() * 30 - 8; g.lineTo(x, y); }
    g.stroke();
  }

  // 月光 / 放映光：中央亮池（保证影子可读）
  const lr = g.createRadialGradient(468, 470, 40, 468, 470, 660);
  lr.addColorStop(0, 'rgba(236,228,200,0.82)'); lr.addColorStop(0.34, 'rgba(224,216,188,0.56)');
  lr.addColorStop(0.68, 'rgba(206,201,176,0.22)'); lr.addColorStop(1, 'rgba(190,186,160,0)');
  g.fillStyle = lr; g.fillRect(LEFT, -PAD_TOP, BG_CACHE_W, BG_CACHE_H);
  // 顶部出血区往上沉入黑暗（上摇时露出的高墙）
  const topShade = g.createLinearGradient(0, -PAD_TOP, 0, 0);
  topShade.addColorStop(0, 'rgba(2,5,6,0.88)'); topShade.addColorStop(0.55, 'rgba(2,5,6,0.42)'); topShade.addColorStop(1, 'rgba(2,5,6,0)');
  g.fillStyle = topShade; g.fillRect(LEFT, -PAD_TOP, BG_CACHE_W, PAD_TOP);

  // 锋利锯齿状光楔
  polyFill(g, [[96, 560], [236, 560], [790, 1000], [420, 1000]], 'rgba(238,231,204,0.15)');
  polyFill(g, [[128, 560], [188, 560], [520, 1000], [380, 1000]], 'rgba(240,233,206,0.17)');
  polyFill(g, [[288, 340], [340, 400], [330, 560], [312, 500], [300, 580], [284, 400]], 'rgba(10,16,15,0.2)');
  polyFill(g, [[60, 620], [100, 700], [78, 820], [110, 900], [90, 1000], [20, 1000]], 'rgba(8,13,13,0.3)');
  // 右侧锯齿暗带
  polyFill(g, [[1000, 0], [1389, 0], [1389, 1000], [1180, 1000], [1100, 700], [1170, 520], [1040, 360], [1100, 250]], 'rgba(5,9,9,0.42)');
  polyFill(g, [[760, 0], [820, 90], [800, 190], [860, 300], [790, 270], [730, 150], [770, 70]], 'rgba(8,13,13,0.26)');
}

function drawStairs(g) {
  const x0 = STEP_X0, y0 = STEP_Y0, run = STEP_RUN, rise = STEP_RISE, steps = STEP_COUNT;
  // 楼梯实体
  let sx = x0, sy = y0;
  g.beginPath(); g.moveTo(x0, y0);
  for (let i = 0; i < steps; i++) { sy -= rise; g.lineTo(sx, sy); sx += run; g.lineTo(sx, sy); }
  g.lineTo(sx, 1000); g.closePath();
  const sg = g.createLinearGradient(600, 480, 1100, 1000);
  sg.addColorStop(0, '#2c3530'); sg.addColorStop(0.45, '#151d1b'); sg.addColorStop(1, '#050808');
  g.fillStyle = sg; g.fill();

  // 踏板受光边 + 立面
  for (let i = 0; i < steps; i++) {
    const xl = x0 + i * run, yt = y0 - (i + 1) * rise;
    g.fillStyle = 'rgba(220,214,190,0.72)'; g.fillRect(xl, yt, run, 3.4);
    g.fillStyle = 'rgba(180,178,158,0.16)'; g.fillRect(xl, yt + 3.4, run, 7);
    g.fillStyle = 'rgba(5,8,8,0.8)'; g.fillRect(xl - 7, yt, 7.5, rise);
    g.fillStyle = 'rgba(180,178,158,0.26)'; g.fillRect(xl - 7, yt, 2, rise);
    g.fillStyle = 'rgba(6,9,9,0.45)'; g.fillRect(xl + 6, yt + 20, run - 12, 4);
  }
  // 栏杆阴影（在台阶上的斜向投影）
  for (let i = 0; i < 6; i++) {
    const xs = 642 + i * 62, ys = 930 - i * 60;
    g.strokeStyle = 'rgba(4,7,7,0.55)'; g.lineWidth = 13; g.lineCap = 'round';
    g.beginPath(); g.moveTo(xs + 180, ys - 80); g.lineTo(xs, ys + 100); g.stroke();
  }
  // 扶手栏杆
  const railY = (x) => 858 - (x - 588) * 0.9615;
  const stairY = (x) => (x < x0 ? y0 : (() => { const i = Math.min(steps - 1, Math.max(0, Math.floor((x - x0) / run))); return y0 - (i + 1) * rise; })());
  // 立柱
  for (let x = 612; x <= 1092; x += 32) {
    const yt = railY(x) + 6, yb = stairY(x) + 3;
    g.strokeStyle = '#070b0a'; g.lineWidth = 7; g.lineCap = 'butt';
    g.beginPath(); g.moveTo(x, yt); g.lineTo(x, yb); g.stroke();
    g.strokeStyle = 'rgba(168,168,148,0.42)'; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(x - 2.2, yt + 4); g.lineTo(x - 2.2, yb - 4); g.stroke();
  }
  // 下横档
  g.strokeStyle = '#060909'; g.lineWidth = 9; g.lineCap = 'butt';
  g.beginPath(); g.moveTo(588, railY(588) + 78); g.lineTo(1108, railY(1108) + 78); g.stroke();
  g.strokeStyle = 'rgba(178,176,153,0.38)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(588, railY(588) + 73); g.lineTo(1108, railY(1108) + 73); g.stroke();
  // 主扶手
  g.strokeStyle = '#050808'; g.lineWidth = 18; g.lineCap = 'round';
  g.beginPath(); g.moveTo(586, railY(586)); g.lineTo(1110, railY(1110)); g.stroke();
  g.strokeStyle = 'rgba(180,178,154,0.6)'; g.lineWidth = 3.2;
  g.beginPath(); g.moveTo(590, railY(590) - 5.5); g.lineTo(1108, railY(1108) - 5.5); g.stroke();
  // 新柱 + 圆球柱头
  g.fillStyle = '#060a09'; g.fillRect(582, 838, 22, 168);
  g.fillStyle = 'rgba(176,174,150,0.36)'; g.fillRect(583, 842, 3, 160);
  g.beginPath(); g.arc(593, 830, 17, 0, TAU); g.fillStyle = '#070b0a'; g.fill();
  g.beginPath(); g.arc(588, 825, 5, 0, TAU); g.fillStyle = 'rgba(190,188,162,0.45)'; g.fill();
  // 墙上的栏杆斜影
  g.save(); g.lineCap = 'round';
  g.strokeStyle = 'rgba(5,9,9,0.26)'; g.lineWidth = 16;
  g.beginPath(); g.moveTo(690, 700); g.lineTo(900, 498); g.stroke();
  for (let i = 0; i < 6; i++) {
    const xx = 710 + i * 34, yy = 700 - (xx - 690) * 0.96;
    g.lineWidth = 6; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx - 4, yy + 84); g.stroke();
  }
  g.restore();
}

function drawForeground(g) {
  // 倾斜阴暗的石阶斜坡
  let fx = -410, fy = 1000;
  const pts = [[fx, fy]];
  const run = 112, rise = 8;
  for (let i = 0; i < 24; i++) { fy -= rise; pts.push([fx, fy]); fx += run; pts.push([fx, fy]); }
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts) g.lineTo(p[0], p[1]);
  g.lineTo(fx, 1010); g.lineTo(-410, 1010); g.closePath();
  const fg = g.createLinearGradient(0, 860, 0, 1000);
  fg.addColorStop(0, '#232b28'); fg.addColorStop(0.5, '#101615'); fg.addColorStop(1, '#050707');
  g.fillStyle = fg; g.fill();
  // 阶沿高光与立面
  for (let i = 0; i < 24; i++) {
    const xl = -410 + i * run, yt = 1000 - (i + 1) * rise;
    g.fillStyle = 'rgba(196,192,168,0.46)'; g.fillRect(xl, yt, run, 2.4);
    g.fillStyle = 'rgba(6,9,9,0.8)'; g.fillRect(xl, yt, 3, 40);
    // 石板接缝
    g.fillStyle = 'rgba(4,6,6,0.5)'; g.fillRect(xl + run * 0.45 + (i % 3) * 13, yt + 6, 2, 40);
  }
  // 斜坡上的反光擦痕
  const rng = seededRandom(77);
  for (let i = 0; i < 16; i++) {
    const x = -380 + rng() * 1700, y = 905 + rng() * 85;
    g.strokeStyle = 'rgba(190,186,160,' + (0.06 + rng() * 0.12) + ')'; g.lineWidth = 1 + rng() * 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + rng() * 70, y - 2 - rng() * 3); g.stroke();
  }
}

/** 镜头下探（camY<0）时露出的底部暗石阶，与前景斜坡的 #050707 底部衔接。 */
function drawFloorBleed(g) {
  const grd = g.createLinearGradient(0, 1000, 0, 1000 + PAD_BOTTOM + 20);
  grd.addColorStop(0, '#050707'); grd.addColorStop(0.45, '#070b0b'); grd.addColorStop(1, '#020303');
  g.fillStyle = grd; g.fillRect(LEFT, 1000, BG_CACHE_W, PAD_BOTTOM + 20);
  for (let i = 0; i < 7; i++) {
    const y = 1022 + i * 25;
    g.fillStyle = 'rgba(4,6,6,0.7)'; g.fillRect(LEFT, y, BG_CACHE_W, 3);
    g.fillStyle = 'rgba(168,168,148,0.09)'; g.fillRect(LEFT, y + 3, BG_CACHE_W, 2);
    for (let x = LEFT + (i % 2) * 70; x < LEFT + BG_CACHE_W; x += 150) {
      g.fillStyle = 'rgba(4,6,6,0.5)'; g.fillRect(x + (i % 3) * 19, y + 5, 2.4, 22);
    }
  }
}

function getBg() {
  return kit.getCached('scenes-e/s15/nosferatu-bg/v6', BG_CACHE_W, BG_CACHE_H, (g) => {
    g.save(); g.translate(-LEFT, PAD_TOP);
    drawWall(g);
    // 左大尖拱窗 + 右侧出血区尖拱窗
    drawGothicWindow(g, 160, 602, 178, 204, 386, 1);
    drawGothicWindow(g, 1190, 500, 142, 108, 280, 2);
    drawStairs(g);
    drawForeground(g);
    drawFloorBleed(g);
    g.restore();
  });
}

/* ============================================================ 胶片底纹（缓存） */
function getGrain() {
  return kit.getCached('scenes-e/s15/grain/v2', 256, 256, (g) => {
    const img = g.createImageData(256, 256);
    const rng = seededRandom(1922);
    for (let i = 0; i < 256 * 256; i++) {
      const v = rng(), idx = i * 4;
      if (v < 0.14) { img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = 248; img.data[idx + 3] = Math.floor(26 + rng() * 90); }
      else if (v < 0.27) { img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = 0; img.data[idx + 3] = Math.floor(26 + rng() * 86); }
      else img.data[idx + 3] = 0;
    }
    g.putImageData(img, 0, 0);
  });
}
function getVignette() {
  return kit.getCached('scenes-e/s15/vignette/v2', BG_W, BG_H, (g) => {
    g.save(); g.translate(-LEFT, 0);
    const rg = g.createRadialGradient(500, 496, 250, 500, 496, 900);
    rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(0.46, 'rgba(0,0,0,0.06)'); rg.addColorStop(0.72, 'rgba(0,0,0,0.36)');
    rg.addColorStop(0.9, 'rgba(0,0,0,0.74)'); rg.addColorStop(1, 'rgba(0,0,0,0.95)');
    g.fillStyle = rg; g.fillRect(-400, -10, 1800, 1020);
    // 轻微冷暖分离：暗部泛青，亮部微褐
    const cg = g.createLinearGradient(-389, 0, 1389, 0);
    cg.addColorStop(0, 'rgba(28,50,50,0.12)'); cg.addColorStop(0.5, 'rgba(0,0,0,0)'); cg.addColorStop(1, 'rgba(78,54,26,0.1)');
    g.fillStyle = cg; g.fillRect(-400, -10, 1800, 1020);
    g.restore();
  });
}

/* ============================================================ 主体：墙上的巨大骑行影子 */
function drawRiderShadow(ctx, pose, local, t) {
  // 过框契约：入口窗 local ∈ [-0.45, +0.45] 与结尾 local ≥ 3.02 一律按共享 computePose(t)
  // 的标准位置/尺度画剪影（锚点 500,842；轮轴 354/748、650/748；身体中心≈472），恒等变换、
  // 不做拉长/斜切/上移，保证 88.55–89.45 的过框左右严丝合缝，也保证 95.0“通电”精确对位。
  // m=0 为标准姿态；m=1 为拉长变形的巨影。惊悚变形提前在 local 3.02 前完全回收，
  // 把 local 3.0–4.95 让给“标准影子＋镜头登阶”，也保证 94.5 起的绿色通电叠加逐线重合。
  const m = smoothstep(0.45, 1.80, local) * (1 - smoothstep(2.50, 3.02, local));
  const rise = -34 * m;
  const a = lerp(1, 0.82, m);
  const c = lerp(0, -0.17, m);
  const d = lerp(1, 1.10, m);
  const tx = lerp(500, 465, m), ty = 842 + rise;
  const snag = m;

  // 半影（双重错位，柔化边缘）
  for (const [ox, oy, al] of [[-7, -5, 0.08], [8, 5, 0.1], [0, 0, 0.2]]) {
    ctx.save();
    ctx.translate(tx + ox, ty + oy);
    ctx.transform(a, 0, c, d, 0, 0);
    ctx.translate(-500, -842);
    ctx.fillStyle = 'rgba(6,9,9,' + al + ')';
    for (const p of pelicanSilhouettePaths(pose)) ctx.fill(p);
    for (const p of bikeSilhouettePaths(pose)) ctx.fill(p);
    ctx.restore();
  }

  // 核心黑色剪影（带透视拉长/倾斜）
  ctx.save();
  ctx.translate(tx, ty);
  ctx.transform(a, 0, c, d, 0, 0);
  ctx.translate(-500, -842);
  ctx.fillStyle = 'rgba(5,7,7,0.965)';

  for (const p of pelicanSilhouettePaths(pose)) ctx.fill(p);
  for (const p of bikeSilhouettePaths(pose)) ctx.fill(p);

  const b = pose.bike, h = pose.head;
  // 辐条影子
  ctx.strokeStyle = 'rgba(5,7,7,0.95)'; ctx.lineCap = 'round';
  for (const which of ['rear', 'front']) {
    ctx.lineWidth = 2.6;
    for (const s of spokeSegments(pose, which, 16)) {
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
    }
    const w = pose.wheels[which];
    ctx.beginPath(); ctx.arc(w.hub.x, w.hub.y, 12, 0, TAU); ctx.fill();
  }
  // 牙盘、曲柄、踏板
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(b.bb.x, b.bb.y, b.chainringR, 0, TAU); ctx.stroke();
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(b.bb.x, b.bb.y); ctx.lineTo(b.pedalNear.x, b.pedalNear.y); ctx.stroke();
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(b.bb.x, b.bb.y); ctx.lineTo(b.pedalFar.x, b.pedalFar.y); ctx.stroke();
  for (const p of [b.pedalNear, b.pedalFar]) { ctx.save(); ctx.translate(p.x, p.y); ctx.fillRect(-17, -5, 34, 10); ctx.restore(); }
  // 链条
  ctx.lineWidth = 3;
  for (const [p, q] of [[b.chain.topA, b.chain.topB], [b.chain.bottomA, b.chain.bottomB]]) { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }

  if (snag > 0.01) {
    // 拉长锋利的刀锋长喙（从喙根一直刺出 138px）
    const tip = h.billTip, base = h.billBase;
    let dx = tip.x - base.x, dy = tip.y - base.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const nx = -dy, ny = dx;
    const ub0 = h.upperBill[0];
    const ext = 138 * snag;
    polyFill(ctx, [
      [ub0[0], ub0[1]],
      [tip.x + dx * ext, tip.y + dy * ext],
      [base.x + dx * 22 - nx * 13, base.y + dy * 22 - ny * 13],
    ], 'rgba(5,7,7,0.975)');
    // 下喙倒刺
    polyFill(ctx, [
      [tip.x - dx * 6 + nx * 15, tip.y - dy * 6 + ny * 15],
      [tip.x + dx * 50 * snag - nx * 28, tip.y + dy * 50 * snag - ny * 28],
      [tip.x - dx * 28 + nx * 6, tip.y - dy * 28 + ny * 6],
    ], 'rgba(5,7,7,0.96)');
    // 拉长的羽爪（破烂斗篷般向后扫）
    for (const f of pose.wings.near.feathers) {
      const fx = f.tip[0] - f.root[0], fy = f.tip[1] - f.root[1], fl = Math.hypot(fx, fy) || 1;
      const fnx = -fy / fl, fny = fx / fl;
      polyFill(ctx, [
        [f.root[0] + fnx * f.width * 0.85, f.root[1] + fny * f.width * 0.85],
        [f.root[0] + fx * (1 + 0.38 * snag) - fnx * 2 + fx * 0.05 * snag, f.root[1] + fy * (1 + 0.38 * snag) - fny * 2],
        [f.root[0] - fnx * f.width * 0.8, f.root[1] - fny * f.width * 0.8],
      ], 'rgba(5,7,7,0.97)');
      polyFill(ctx, [
        [f.root[0] - fnx * f.width * 0.55, f.root[1] - fny * f.width * 0.55],
        [f.root[0] + fx * (1 + 0.2 * snag) - fnx * 14 * snag, f.root[1] + fy * (1 + 0.2 * snag) - fny * 14 * snag],
        [f.root[0] - fx * 0.05, f.root[1] - fy * 0.05],
      ], 'rgba(5,7,7,0.95)');
    }
    // 给影子边缘加一点锯齿感：背部竖起的尖刺
    const bc = pose.body.center;
    for (let i = 0; i < 5; i++) {
      const bx = bc.x - 88 + i * 30, by = bc.y - 68 + i * 3;
      polyFill(ctx, [[bx - 12, by + 12], [bx - 28 + i * 5, by - (46 + (i % 2) * 14) * snag], [bx + 13, by + 5]], 'rgba(5,7,7,0.92)');
    }
  }
  ctx.restore();
}

/* ============================================================ 胶片划痕 / 颗粒 / 暗角 */
function drawFilmOverlay(ctx, t) {
  const fi = Math.floor(t * 24);
  const fl = hash01(fi, 9, 23) - 0.5;
  // 闪烁
  ctx.save();
  ctx.fillStyle = fl > 0 ? 'rgba(232,226,204,' + (fl * 0.09) + ')' : 'rgba(0,0,0,' + (-fl * 0.2) + ')';
  ctx.fillRect(LEFT, 0, BG_W, 1000);
  ctx.restore();

  // 颗粒（24fps 换位）
  ctx.save();
  const pat = ctx.createPattern(getGrain(), 'repeat');
  ctx.translate(Math.floor(hash01(fi, 3, 11) * 256), Math.floor(hash01(fi, 7, 13) * 256));
  ctx.fillStyle = pat; ctx.globalAlpha = 0.52;
  ctx.fillRect(LEFT - 256, -256, BG_W + 512, 1512);
  ctx.restore();

  // 划痕 / 尘点 / 毛发 / 光束中的浮尘
  ctx.save();
  for (let i = 0; i < 5; i++) {
    if (hash01(i, fi, 11) < 0.5) continue;
    const x = LEFT + hash01(i, fi, 23) * BG_W;
    const y0 = hash01(i, fi, 29) * 480;
    const len = 180 + hash01(i, fi, 31) * 820;
    const al = 0.07 + hash01(i, fi, 37) * 0.2;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(235,229,208,' + al + ')' : i % 3 === 1 ? 'rgba(222,216,192,' + (al * 0.7) + ')' : 'rgba(0,0,0,' + (al * 1.3) + ')';
    ctx.lineWidth = 0.8 + hash01(i, fi, 41) * 1.4;
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + (hash01(i, fi, 43) - 0.5) * 16, y0 + len); ctx.stroke();
  }
  // 常驻划痕
  const px = 1168 + Math.sin(t * 1.7) * 2.6;
  ctx.strokeStyle = 'rgba(234,228,204,0.17)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(px, 96); ctx.lineTo(px + 4, 760); ctx.stroke();
  ctx.strokeStyle = 'rgba(8,10,10,0.23)'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.moveTo(412 + Math.sin(t * 0.8) * 1.5, 60); ctx.lineTo(417, 940); ctx.stroke();
  // 随机尘点
  for (let i = 0; i < 16; i++) {
    const x = LEFT + hash01(i, fi, 51) * BG_W, y = hash01(i, fi, 53) * 1000;
    const r = 0.7 + hash01(i, fi, 59) * 2.5;
    ctx.fillStyle = i % 4 === 0 ? 'rgba(4,6,6,0.62)' : 'rgba(236,230,208,0.42)';
    ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.5 + hash01(i, fi, 61)), hash01(i, fi, 67) * 3, 0, TAU); ctx.fill();
  }
  if (hash01(fi, 5, 77) > 0.58) {
    const hx = LEFT + hash01(fi, 5, 79) * BG_W, hy = hash01(fi, 5, 83) * 1000;
    ctx.strokeStyle = 'rgba(5,8,8,0.52)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.bezierCurveTo(hx + 18, hy - 22, hx + 42, hy + 14, hx + 66, hy - 10); ctx.stroke();
  }
  // 光柱里的浮尘
  for (let i = 0; i < 12; i++) {
    const bx = 330 + i * 38 + Math.sin(t * 0.7 + i * 1.9) * 24;
    const by = 560 + ((i * 67 + t * 22) % 360);
    ctx.fillStyle = 'rgba(244,238,214,' + (0.12 + 0.16 * hash01(i, Math.floor(t * 6), 5)) + ')';
    ctx.beginPath(); ctx.arc(bx, by, 1.4 + (i % 3) * 0.8, 0, TAU); ctx.fill();
  }
  ctx.restore();

  // 暗角
  ctx.drawImage(getVignette(), LEFT, 0, BG_W, BG_H);
}

/* ============================================================ 默片字幕卡 */
function cardBase(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(2,4,4,0.55)'; ctx.fillRect(x + 7, y + 8, w, h);
  ctx.fillStyle = '#d8d1ba'; ctx.fillRect(x, y, w, h);
  const grd = ctx.createLinearGradient(x, y, x + w, y + h);
  grd.addColorStop(0, 'rgba(255,250,230,0.35)'); grd.addColorStop(0.5, 'rgba(255,250,230,0)'); grd.addColorStop(1, 'rgba(90,76,48,0.22)');
  ctx.fillStyle = grd; ctx.fillRect(x, y, w, h);
  // 做旧斑点
  const rng = seededRandom(Math.round(x * 7 + y * 13));
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = 'rgba(74,62,38,' + (0.04 + rng() * 0.08) + ')';
    ctx.beginPath(); ctx.arc(x + rng() * w, y + rng() * h, 0.6 + rng() * 1.8, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = '#090c0b'; ctx.lineWidth = 3.6; ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(9,12,11,0.82)'; ctx.lineWidth = 1.3; ctx.strokeRect(x + 7, y + 7, w - 14, h - 14);
  // 四角菱形
  for (const [cx, cy] of [[x + 7, y + 7], [x + w - 7, y + 7], [x + 7, y + h - 7], [x + w - 7, y + h - 7]]) {
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#0b0e0d'; ctx.fillRect(-3.6, -3.6, 7.2, 7.2); ctx.restore();
  }
  ctx.restore();
}

function drawBat(ctx, cx, cy, s, color) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s / 22, s / 22); ctx.fillStyle = color;
  // 身体与耳朵
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(4, -2); ctx.lineTo(3.5, 7); ctx.lineTo(0, 10); ctx.lineTo(-3.5, 7); ctx.lineTo(-4, -2); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-3, -5); ctx.lineTo(-4.5, -12); ctx.lineTo(-0.5, -7); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(3, -5); ctx.lineTo(4.5, -12); ctx.lineTo(0.5, -7); ctx.closePath(); ctx.fill();
  for (const sg of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sg * 3, -3);
    ctx.quadraticCurveTo(sg * 11, -12, sg * 22, -5);
    ctx.lineTo(sg * 18, 5);
    ctx.lineTo(sg * 14, -1);
    ctx.lineTo(sg * 10.5, 6);
    ctx.lineTo(sg * 6.5, 0);
    ctx.lineTo(sg * 3.5, 6);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawTitleCard(ctx) {
  const x = 32, y = 26, w = 474, h = 154;
  cardBase(ctx, x, y, w, h);
  drawText(ctx, '第 15 章 · 德国表现主义默片', x + 27, y + 31, { size: 14, family: 'hei', weight: 'bold', color: '#1c201b', letterSpacing: 2.2, alpha: 0.88 });
  drawText(ctx, '《诺斯费拉图》', x + 24, y + 82, { size: 42, family: 'serif', weight: 'bold', color: '#070909', letterSpacing: 2 });
  drawText(ctx, 'Nosferatu', x + 27, y + 113, { size: 27, family: 'latinSerif', style: 'italic', weight: 'bold', color: '#101312', letterSpacing: 0.8 });
  drawText(ctx, '1922 年', x + 28, y + 137, { size: 16, family: 'hei', weight: 'bold', color: '#1b1f1a', letterSpacing: 1.4 });
  drawText(ctx, 'Eine Symphonie des Grauens', x + w - 24, y + 137, { size: 12.5, family: 'latinSerif', style: 'italic', color: '#23261f', align: 'right', alpha: 0.82 });
  drawBat(ctx, x + w - 56, y + 68, 22, '#0b0e0d');
  drawBat(ctx, x + w - 102, y + 52, 12, '#0b0e0d');
}

function drawIntertitle(ctx, local) {
  const inA = smoothstep(2.0, 2.15, local), outA = 1 - smoothstep(4.02, 4.26, local);
  const a = inA * outA;
  if (a <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(0, (1 - inA) * 14);
  const x = 590, y = 20, w = 382, h = 104;
  cardBase(ctx, x, y, w, h);
  drawText(ctx, 'Ein Schatten steigt die Treppe hinauf …', x + 21, y + 31, { size: 15.5, family: 'latinSerif', style: 'italic', weight: 'bold', color: '#111511', letterSpacing: 0.2 });
  drawText(ctx, '一道影子，正蹬着车，缓缓爬上楼梯。', x + 21, y + 61, { size: 18.5, family: 'hei', weight: 'bold', color: '#0a0d0c', letterSpacing: 0.4 });
  drawText(ctx, '— 默片字幕卡 · 第 2 小节 —', x + w - 22, y + 87, { size: 12, family: 'hei', weight: 'bold', color: '#1c201b', align: 'right', letterSpacing: 1.4, alpha: 0.7 });
  ctx.restore();
}

/* ============================================================ 导出 */
export default {
  id: 's15_nosferatu',
  render(ctx, t, env) {
    const local = env.local;
    const pose = computePose(t);
    const cam = stairCamera(local, env.W / 6);
    ctx.save();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // 世界层（墙/窗/楼梯/前景）随登阶镜头整体平移；影子与字幕卡不跟随，始终留在画面标准位置。
    ctx.save();
    ctx.translate(cam.x, cam.y);
    ctx.drawImage(getBg(), LEFT, -PAD_TOP, BG_CACHE_W, BG_CACHE_H);
    ctx.restore();
    drawRiderShadow(ctx, pose, local, t);
    drawFilmOverlay(ctx, t);
    ctx.restore();

    // 字幕卡（压在胶片颗粒之上，保持清晰可读）
    drawTitleCard(ctx);
    drawIntertitle(ctx, local);
    drawText(ctx, '※ 本片中，鹈鹕仅以影子出演。', 36, 967, { size: 18, family: 'hei', weight: 'bold', color: 'rgba(234,228,206,0.95)', stroke: 'rgba(5,8,8,0.92)', lineWidth: 5, letterSpacing: 1.2 });
  },
};
