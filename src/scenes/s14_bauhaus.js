/**
 * 14 包豪斯几何现代主义 — 严格红 / 黄 / 蓝 / 黑 / 白，圆、三角、矩形。
 * 1919–1920 年代 · 全片 83–89s；local 2.0（85.0s）拆解为形式追随功能的零件阵列，local 3.0（86.0s）强拍吸附拼回。
 */
import * as kit from '../kit/index.js';
import { computePose } from '../rig/rig.js';

const { TAU, clamp, lerp, smoothstep, easeInOutCubic, easeInCubic, seededRandom, hash01, traceSmooth, drawText } = kit;
const LEFT = -3500 / 9;
const RIGHT = 12500 / 9;
const BG_W = 1778, BG_H = 1000;
/* 远景建筑层横向出血：可见画幅左右各多铺 520，0.42× 视差下不露边。 */
const FAR_PAD = 520;
const FAR_L = LEFT - FAR_PAD;
const FAR_R = RIGHT + FAR_PAD;
const FAR_W = Math.round(FAR_R - FAR_L); // 2818
const FAR_H = 1000;
const FAR_F = 0.42; // 构成主义建筑立面 / 远景几何的卷轴速度系数

const C = {
  paper: '#f1ead8', paperHi: '#faf6ea', paperLo: '#e6ddc4',
  ink: '#111111', red: '#d92f22', yellow: '#f2c218', blue: '#1f5fa8', white: '#fbf8ef',
};
const SANS = '"Arial Black", "Arial Bold", "Segoe UI Black", "Microsoft YaHei", sans-serif';

/* ---------------------------------------------------------- 几何基础形 */
function rectS(ctx, x, y, w, h, fill, sw = 0, sc = C.ink) {
  if (fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
  if (sw > 0) { ctx.strokeStyle = sc; ctx.lineWidth = sw; ctx.strokeRect(x, y, w, h); }
}
function circS(ctx, x, y, r, fill, sw = 0, sc = C.ink) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (sw > 0) { ctx.strokeStyle = sc; ctx.lineWidth = sw; ctx.stroke(); }
}
function triS(ctx, pts, fill, sw = 0, sc = C.ink) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (sw > 0) { ctx.strokeStyle = sc; ctx.lineWidth = sw; ctx.lineJoin = 'miter'; ctx.stroke(); }
}
function segS(ctx, x1, y1, x2, y2, color, lw, cap = 'butt') {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = cap; ctx.stroke();
}
/** 等宽矩形杆，沿 a→b，方形端头。outline 为黑色描边宽度。 */
function barS(ctx, a, b, w, fill, outline = 0, ext = 0) {
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  const ux = dx / l, uy = dy / l, nx = -uy, ny = ux;
  const ax = a.x - ux * ext, ay = a.y - uy * ext, bx = b.x + ux * ext, by = b.y + uy * ext;
  const quad = (hw, col) => {
    ctx.beginPath();
    ctx.moveTo(ax + nx * hw, ay + ny * hw); ctx.lineTo(bx + nx * hw, by + ny * hw);
    ctx.lineTo(bx - nx * hw, by - ny * hw); ctx.lineTo(ax - nx * hw, ay - ny * hw);
    ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  };
  if (outline > 0) quad(w / 2 + outline, C.ink);
  quad(w / 2, fill);
}

/* ============================================================ 背景分层：纸底局部网格（1.0×）+ 建筑远景（0.42×）+ 中景/标尺/路面（1.0×） */
function drawBauhausPaper(g) {
  // 温暖的米白胶印纸
  g.fillStyle = C.paper; g.fillRect(-400, -10, 1800, 1020);
  const pg = g.createLinearGradient(0, 0, 1400, 1000);
  pg.addColorStop(0, 'rgba(255,251,238,0.6)'); pg.addColorStop(0.45, 'rgba(255,251,238,0)'); pg.addColorStop(1, 'rgba(180,164,128,0.2)');
  g.fillStyle = pg; g.fillRect(-400, -10, 1800, 1020);

  // 细微胶印纸纹：颗粒 + 纤维 + 低频印刷网点
  const rng = seededRandom(1919);
  for (let i = 0; i < 6800; i++) {
    const x = -390 + rng() * 1780, y = rng() * 1000, r = 0.3 + rng() * 1.2;
    g.fillStyle = rng() < 0.5 ? 'rgba(70,55,30,' + (0.025 + rng() * 0.04) + ')' : 'rgba(255,252,240,' + (0.05 + rng() * 0.06) + ')';
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  for (let i = 0; i < 900; i++) {
    const x = -390 + rng() * 1760, y = rng() * 1000, len = 10 + rng() * 46;
    g.strokeStyle = 'rgba(120,102,68,' + (0.018 + rng() * 0.03) + ')'; g.lineWidth = 0.6 + rng() * 0.7;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (rng() - 0.5) * 2.4); g.stroke();
  }
  // 印刷网点（右下淡黄底纹）
  g.save();
  for (let yy = 760; yy < 990; yy += 9) for (let xx = 540 + ((Math.floor(yy / 9) % 2) * 4.5); xx < 930; xx += 9) {
    const d = Math.hypot(xx - 735, yy - 876) / 210;
    if (d > 1) continue;
    g.fillStyle = 'rgba(242,194,24,' + (0.22 * (1 - d)) + ')';
    g.beginPath(); g.arc(xx, yy, 1.8, 0, TAU); g.fill();
  }
  g.restore();

  // 底格：细网格 + 构图圆 + 对角辅助线
  g.save();
  for (let x = -350; x <= 1350; x += 50) {
    g.strokeStyle = (x % 100 === 0) ? 'rgba(17,17,17,0.075)' : 'rgba(17,17,17,0.035)';
    g.lineWidth = 1; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 1000); g.stroke();
  }
  for (let y = 50; y <= 950; y += 50) {
    g.strokeStyle = (y % 100 === 0) ? 'rgba(17,17,17,0.07)' : 'rgba(17,17,17,0.032)';
    g.lineWidth = 1; g.beginPath(); g.moveTo(-389, y); g.lineTo(1389, y); g.stroke();
  }
  g.strokeStyle = 'rgba(17,17,17,0.085)'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(500, 500, 422, 0, TAU); g.stroke();
  g.setLineDash([10, 8]); g.beginPath(); g.moveTo(-389, 878); g.lineTo(1389, 122); g.stroke();
  g.beginPath(); g.moveTo(-389, 122); g.lineTo(1389, 878); g.stroke();
  g.restore();
}

/* ---------- 远景：构成主义现代建筑立面与辅助线（仅此层随 0.42× 视差移动） ---------- */
function drawBauhausFar(g) {
  // 天幕上的大几何构成
  circS(g, 790, 98, 60, C.yellow, 0);
  circS(g, 1088, 96, 54, C.red, 0);
  triS(g, [[1120, 210], [1186, 96], [1252, 210]], C.blue, 5);
  rectS(g, -350, 110, 84, 300, C.blue, 0);
  rectS(g, -250, 190, 46, 220, C.yellow, 0);
  circS(g, -130, 430, 118, C.red, 5);
  g.beginPath(); g.moveTo(0, 500); g.lineTo(0, 1000); g.strokeStyle = C.ink; g.lineWidth = 1.2; g.globalAlpha = 0.4; g.stroke(); g.globalAlpha = 1;

  // 左侧白色厂房
  rectS(g, 10, 318, 312, 332, C.paperHi, 5);
  for (let r = 0; r < 4; r++) rectS(g, 34, 350 + r * 66, 264, 28, C.blue, 0);
  rectS(g, -6, 300, 348, 20, C.ink, 0);
  rectS(g, 276, 244, 50, 58, C.red, 5);
  circS(g, 88, 284, 56, C.yellow, 5);
  rectS(g, 130, 566, 44, 84, C.ink, 0);
  // 蓝色高楼（中后）
  rectS(g, 618, 238, 244, 412, C.blue, 5);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) rectS(g, 644 + c * 72, 272 + r * 70, 48, 38, '#f4eedc', 0);
  rectS(g, 858, 200, 64, 64, C.red, 5);
  // 黄色三角山墙 + 圆窗白楼
  triS(g, [[688, 402], [846, 286], [1004, 402]], C.red, 5);
  rectS(g, 710, 402, 272, 246, C.paperHi, 5);
  circS(g, 846, 516, 76, C.blue, 6);
  segS(g, 770, 516, 922, 516, C.ink, 6); segS(g, 846, 440, 846, 592, C.ink, 6);
  circS(g, 846, 516, 24, C.yellow, 5);
  // 红色方块楼 + 白窗
  rectS(g, 1012, 300, 190, 348, C.red, 5);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) rectS(g, 1038 + c * 78, 332 + r * 76, 52, 46, '#f4eedc', 0);
  rectS(g, 1216, 228, 54, 420, C.yellow, 5);
  rectS(g, 1284, 344, 120, 304, C.blue, 5);
  // 横向出血延伸：左右两翼的构成主义楼群
  rectS(g, FAR_L + 34, 196, 92, 454, C.blue, 5);
  for (let r = 0; r < 5; r++) rectS(g, FAR_L + 54, 228 + r * 76, 52, 44, '#f4eedc', 0);
  rectS(g, FAR_L + 154, 300, 72, 350, C.yellow, 5);
  triS(g, [[FAR_L + 244, 430], [FAR_L + 330, 248], [FAR_L + 416, 430]], C.red, 5);
  rectS(g, FAR_L + 270, 430, 160, 220, C.paperHi, 5);
  circS(g, FAR_L + 370, 520, 54, C.blue, 5);
  circS(g, FAR_L + 370, 520, 16, C.yellow, 4);
  rectS(g, FAR_L + 72, 104, 58, 92, C.red, 5);
  circS(g, FAR_L + 188, 180, 44, C.blue, 0);
  triS(g, [[FAR_L + 436, 650], [FAR_L + 470, 430], [FAR_L + 504, 650]], C.blue, 5);
  rectS(g, 1430, 276, 150, 374, C.paperHi, 5);
  triS(g, [[1430, 276], [1505, 178], [1580, 276]], C.yellow, 5);
  circS(g, 1505, 360, 46, C.red, 5);
  rectS(g, 1610, 306, 120, 344, C.blue, 5);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) rectS(g, 1632 + c * 46, 336 + r * 72, 32, 42, '#f4eedc', 0);
  rectS(g, 1752, 220, 64, 430, C.red, 5);
  circS(g, 1784, 170, 38, C.yellow, 0);
  rectS(g, 1836, 330, 66, 320, C.yellow, 5);
  triS(g, [[1836, 330], [1869, 250], [1902, 330]], C.blue, 5);
  // 地面横梁
  rectS(g, -389, 650, 720, 10, C.ink, 0);
  rectS(g, 618, 650, 780, 10, C.ink, 0);
  rectS(g, FAR_L, 650, -389 - FAR_L, 10, C.ink, 0);
  rectS(g, 1398, 650, FAR_R - 1398, 10, C.ink, 0);

  // 建筑上的网格辅助线
  g.save();
  for (let x = -900; x <= 1900; x += 100) { g.strokeStyle = 'rgba(17,17,17,0.2)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, 190); g.lineTo(x, 662); g.stroke(); }
  for (let y = 200; y <= 660; y += 50) { g.strokeStyle = 'rgba(17,17,17,0.16)'; g.lineWidth = 1; g.beginPath(); g.moveTo(FAR_L, y); g.lineTo(FAR_R, y); g.stroke(); }
  g.restore();
}

/* ---------- 中景圆弧 / 排版 / 标尺 / 路面 / 标题卡：保持 1.0× 世界坐标 ---------- */
function drawBauhausFront(g) {
  // ===== 中景：同心圆弧 =====
  const arcs = [[150, 748, 40, C.yellow, 10], [150, 748, 62, C.ink, 2.6], [150, 748, 84, C.blue, 2.6], [150, 748, 106, C.red, 2.2], [150, 748, 128, C.ink, 1.2]];
  for (const [x, y, r, col, lw] of arcs) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.strokeStyle = col; g.lineWidth = lw; g.stroke(); }
  // 比例垂线 + 刻度
  segS(g, 306, 656, 306, 842, C.ink, 1.6);
  for (let i = 0; i <= 10; i++) { const y = 656 + i * 18.6; segS(g, 306, y, 306 + (i % 5 === 0 ? 14 : 7), y, C.ink, 1.4); }
  // 右侧大弧
  g.beginPath(); g.arc(966, 842, 156, Math.PI, TAU); g.strokeStyle = C.ink; g.lineWidth = 3; g.stroke();
  g.beginPath(); g.arc(966, 842, 132, Math.PI, TAU); g.strokeStyle = C.blue; g.lineWidth = 2.4; g.stroke();
  g.beginPath(); g.arc(966, 842, 106, Math.PI, TAU); g.strokeStyle = C.red; g.lineWidth = 2; g.setLineDash([4, 6]); g.stroke(); g.setLineDash([]);
  // 中央十字准线
  segS(g, 500, 186, 500, 842, 'rgba(17,17,17,0.24)', 1.4);
  segS(g, 300, 470, 700, 470, 'rgba(17,17,17,0.16)', 1.2);

  // 右下：点线面三原语
  rectS(g, 824, 746, 36, 36, C.red, 4);
  circS(g, 890, 782, 21, C.blue, 4);
  triS(g, [[926, 800], [952, 754], [978, 800]], C.yellow, 4);
  drawText(g, 'PUNKT · LINIE · FLÄCHE', 900, 824, { size: 10.5, family: 'hei', weight: 'bold', color: C.ink, align: 'center', letterSpacing: 1.8 });

  // ===== 顶部字体构成 =====
  drawText(g, 'bauhaus', 968, 118, { size: 88, family: SANS, weight: '900', color: C.ink, align: 'right', letterSpacing: 3 });
  drawText(g, 'formen folgen funktion · 形式追随功能', 968, 152, { size: 16.5, family: 'hei', weight: 'bold', color: C.ink, align: 'right', letterSpacing: 1.5 });
  // 右侧出血区：竖排刻度
  segS(g, 1362, 150, 1362, 842, C.ink, 1.6);
  for (let i = 0; i <= 14; i++) { const y = 150 + i * 49.4; segS(g, 1362, y, 1362 - (i % 5 === 0 ? 16 : 8), y, C.ink, 1.5); }
  g.save(); g.translate(1376, 480); g.rotate(-Math.PI / 2);
  drawText(g, '1919', 0, 0, { size: 22, family: SANS, weight: '900', color: C.ink, align: 'center', letterSpacing: 3, alpha: 0.75 });
  g.restore();

  // ===== 路面：纯黑等宽基线与标尺 =====
  // 车底平面影
  g.save(); g.fillStyle = 'rgba(17,17,17,0.12)'; g.beginPath(); g.ellipse(502, 858, 238, 8, 0, 0, TAU); g.fill(); g.restore();
  rectS(g, LEFT, 842, BG_W, 8, C.ink, 0);
  for (let x = -380; x <= 1380; x += 10) {
    const major = x % 100 === 0, mid = x % 50 === 0;
    const len = major ? 22 : mid ? 12 : 5;
    g.fillStyle = C.ink; g.fillRect(x - 0.75, 850, 1.5, len);
  }
  for (let x = -300; x <= 1300; x += 100) {
    drawText(g, String(x), x, 890, { size: 12, family: 'mono', weight: 'bold', color: C.ink, align: 'center', alpha: 0.8 });
  }
  // 标尺说明
  drawText(g, 'MASSSTAB 1 : 1', 34, 940, { size: 15, family: 'mono', weight: 'bold', color: C.ink, letterSpacing: 2.2 });
  drawText(g, '比例 · 模块 · 网格', 34, 964, { size: 16, family: 'hei', weight: 'bold', color: C.ink, letterSpacing: 2.4 });
  rectS(g, 268, 929, 42, 14, C.red, 0);
  rectS(g, 316, 929, 42, 14, C.yellow, 0);
  rectS(g, 364, 929, 42, 14, C.blue, 0);
  drawText(g, '几何 / 功能 / 工业', 268, 968, { size: 14, family: 'hei', color: C.ink, letterSpacing: 2, alpha: 0.8 });

  // ===== 标题卡：包豪斯排印块 =====
  rectS(g, 34, 32, 454, 150, C.paperHi, 0);
  rectS(g, 34, 32, 454, 150, null, 3);
  rectS(g, 34, 32, 14, 150, C.blue, 0);
  rectS(g, 452, 134, 22, 22, C.red, 0);
  circS(g, 463, 58, 8, C.yellow, 2);
  drawText(g, '第 14 章 · 现代主义设计摇篮', 66, 57, { size: 14, family: 'hei', weight: 'bold', color: C.ink, letterSpacing: 1.8, alpha: 0.82 });
  drawText(g, '包豪斯几何现代主义', 64, 104, { size: 41, family: 'hei', weight: '900', color: C.ink, letterSpacing: 1.5 });
  drawText(g, 'Bauhaus Geometric Modernism', 66, 131, { size: 19.5, family: 'hei', weight: 'bold', color: C.ink, letterSpacing: 1.0 });
  drawText(g, '1919–1920 年代 · 德国', 66, 161, { size: 15.5, family: 'hei', weight: 'bold', color: C.blue, letterSpacing: 1.4 });
}
function getBase() {
  return kit.getCached('scenes-e/s14/bauhaus-paper/v7', BG_W, BG_H, (g) => {
    g.save(); g.translate(-LEFT, 0);
    drawBauhausPaper(g);
    g.restore();
  });
}
function getFar() {
  return kit.getCached('scenes-e/s14/bauhaus-far/v7', FAR_W, FAR_H, (g) => {
    g.save(); g.translate(-FAR_L, 0);
    drawBauhausFar(g);
    g.restore();
  });
}
function getFront() {
  return kit.getCached('scenes-e/s14/bauhaus-front/v7', BG_W, BG_H, (g) => {
    g.save(); g.translate(-LEFT, 0);
    drawBauhausFront(g);
    g.restore();
  });
}

/* ============================================================ 专属骨架零件：只用 圆 / 三角 / 矩形 */
function buildParts(pose) {
  const b = pose.bike, h = pose.head, w = pose.wings;
  const P = [];
  const add = (id, cat, zh, de, slot, z, center, hw, hh, draw) => {
    P.push({ id, cat, zh, de, slot, z, cx: center.x, cy: center.y, hw, hh, draw });
  };
  const bboxCenter = (pts) => {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2 };
  };

  /* ---- 远翼（三角） ---- */
  {
    const fw = w.far, S = fw.shoulder, E = fw.elbow, G = fw.grip;
    const pts = [[S.x - 20, S.y - 14], [E.x - 22, E.y + 28], [G.x + 12, G.y + 30]];
    const bc = bboxCenter(pts);
    add('farWing', 'tri', '远翼', 'FERNFLÜGEL', 10, 1, bc, bc.hw, bc.hh, (c) => {
      triS(c, pts, C.blue, 5.5);
      segS(c, lerp(pts[0][0], pts[1][0], 0.35), lerp(pts[0][1], pts[1][1], 0.35), lerp(pts[0][0], pts[2][0], 0.5), lerp(pts[0][1], pts[2][1], 0.5), C.paperHi, 3);
    });
  }

  /* ---- 双腿（矩形杆 + 圆膝 + 三角蹼足） ---- */
  const addLeg = (side, fill, slot, z) => {
    const leg = pose.legs[side], hp = leg.hip, kn = leg.knee, ft = leg.foot;
    const all = [[hp.x, hp.y], [kn.x, kn.y], [ft.x, ft.y], [leg.toe.x, leg.toe.y], [leg.heel.x, leg.heel.y]];
    const bc = bboxCenter(all);
    add(side + 'Leg', 'rect', side === 'near' ? '近侧腿' : '远侧腿', side === 'near' ? 'BEIN N.' : 'BEIN F.', slot, z, bc, Math.max(24, bc.hw), Math.max(30, bc.hh), (c) => {
      barS(c, hp, kn, 18, fill, 5, 6);
      barS(c, kn, ft, 13, fill, 5, 4);
      circS(c, kn.x, kn.y, 12, fill, 5);
      circS(c, kn.x, kn.y, 3.6, C.ink, 0);
      triS(c, [[leg.heel.x - 3, leg.heel.y - 5], [leg.toe.x + 2, leg.toe.y], [leg.foot.x + 5, leg.foot.y + 9]], fill, 5);
    });
  };
  addLeg('far', '#dcb014', 18, 2);
  addLeg('near', C.yellow, 17, 21);

  /* ---- 曲柄 / 踏板（矩形） ---- */
  const addCrank = (which, slot, z) => {
    const pedal = which === 'near' ? b.pedalNear : b.pedalFar;
    const c0 = { x: (b.bb.x + pedal.x) / 2, y: (b.bb.y + pedal.y) / 2 };
    add(which + 'Crank', 'rect', which === 'near' ? '近侧曲柄' : '远侧曲柄', which === 'near' ? 'KURBEL N.' : 'KURBEL F.', slot, z, c0, 32, 28, (c) => {
      barS(c, b.bb, pedal, which === 'near' ? 7 : 5, C.ink, 0);
      c.save(); c.translate(pedal.x, pedal.y);
      rectS(c, -18, -5, 36, 10, C.ink, 0);
      if (which === 'near') rectS(c, -18, -5, 8, 10, C.red, 0);
      c.restore();
    });
  };
  addCrank('far', 20, 3);
  addCrank('near', 19, 20);

  /* ---- 正圆车轮 ---- */
  const addWheel = (which, slot, z) => {
    const ww = pose.wheels[which], hub = ww.hub, R = ww.r;
    add(which + 'Wheel', 'circle', which === 'rear' ? '后轮' : '前轮', which === 'rear' ? 'RAD H.' : 'RAD V.', slot, z, hub, R + 6, R + 6, (c) => {
      circS(c, hub.x, hub.y, R - 8, C.paperHi, 0);
      circS(c, hub.x, hub.y, R - 7, null, 11, C.ink);
      circS(c, hub.x, hub.y, ww.rimR - 5, null, 3, C.ink);
      // 12 根直辐条
      c.save(); c.translate(hub.x, hub.y);
      for (let i = 0; i < 12; i++) {
        const a = ww.angle + i * TAU / 12;
        c.beginPath(); c.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
        c.lineTo(Math.cos(a) * (ww.rimR - 8), Math.sin(a) * (ww.rimR - 8));
        c.strokeStyle = C.ink; c.lineWidth = 2.5; c.stroke();
      }
      // 红色反光片
      c.rotate(ww.angle + 0.55);
      rectS(c, ww.rimR - 32, -3.8, 15, 7.6, C.red, 0);
      c.restore();
      circS(c, hub.x, hub.y, 11.5, C.ink, 0);
      circS(c, hub.x, hub.y, 4.2, C.red, 0);
    });
  };
  addWheel('rear', 2, 4);
  addWheel('front', 3, 5);

  /* ---- 三角车架 ---- */
  {
    const tb = (kind) => b.tubes.find(t => t.kind === kind);
    const st = tb('seattube'), ss = tb('seatstay'), cs = tb('chainstay');
    const pts = [[st.a.x, st.a.y], [st.b.x, st.b.y], [cs.b.x, cs.b.y]];
    const bc = bboxCenter(pts);
    add('frameRear', 'tri', '后车架', 'RAHMEN H.', 11, 6, bc, bc.hw + 8, bc.hh + 8, (c) => {
      for (const t of [st, ss, cs]) barS(c, t.a, t.b, 9, C.red, 5, 6);
      circS(c, st.a.x, st.a.y, 8, C.ink, 0);
      circS(c, st.b.x, st.b.y, 7, C.ink, 0);
      circS(c, cs.b.x, cs.b.y, 8, C.ink, 0);
    });
  }
  {
    const top = b.tubes.find(t => t.kind === 'toptube'), down = b.tubes.find(t => t.kind === 'downtube'), head = b.tubes.find(t => t.kind === 'headtube');
    const fk = b.forkPts;
    const all = [[top.a.x, top.a.y], [head.b.x, head.b.y], [fk[3][0], fk[3][1]], [down.a.x, down.a.y]];
    const bc = bboxCenter(all);
    add('frameFront', 'tri', '前车架', 'RAHMEN V.', 12, 7, bc, bc.hw + 10, bc.hh + 10, (c) => {
      for (const t of [top, down, head]) barS(c, t.a, t.b, 10, C.blue, 5, 6);
      for (let i = 0; i < fk.length - 1; i++) barS(c, { x: fk[i][0], y: fk[i][1] }, { x: fk[i + 1][0], y: fk[i + 1][1] }, 8, C.blue, 4.5, 3);
      circS(c, head.b.x, head.b.y, 8, C.ink, 0);
      circS(c, head.a.x, head.a.y, 7, C.ink, 0);
    });
  }

  /* ---- 传动：牙盘 + 链条 + 飞轮 ---- */
  {
    const mid = { x: (b.bb.x + b.rearHub.x) / 2, y: (b.bb.y + b.rearHub.y) / 2 };
    add('drivetrain', 'circle', '牙盘', 'KETTENRAD', 4, 8, mid, 140, 42, (c) => {
      c.save(); c.setLineDash([7, 5]); c.lineDashOffset = -b.chain.phase; c.lineCap = 'butt';
      c.strokeStyle = C.ink; c.lineWidth = 3;
      for (const [p, q] of [[b.chain.topA, b.chain.topB], [b.chain.bottomA, b.chain.bottomB]]) {
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke();
      }
      c.restore();
      circS(c, b.bb.x, b.bb.y, b.chainringR + 2, C.yellow, 6);
      circS(c, b.bb.x, b.bb.y, b.chainringR - 8, C.paperHi, 0);
      c.save(); c.translate(b.bb.x, b.bb.y); c.rotate(pose.crankAngle);
      for (let i = 0; i < 5; i++) { c.rotate(TAU / 5); segS(c, 7, 0, b.chainringR - 7, 0, C.ink, 4); }
      c.restore();
      circS(c, b.bb.x, b.bb.y, 8, C.ink, 0);
      circS(c, b.rearHub.x, b.rearHub.y, b.cogR + 4, C.ink, 0);
      circS(c, b.rearHub.x, b.rearHub.y, 5, C.paperHi, 0);
    });
  }

  /* ---- 车座 + 座管 ---- */
  {
    const sp = b.saddlePath;
    const xs = sp.map(p => p[0]), ys = sp.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const ctr = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 + 8 };
    add('saddle', 'rect', '车座', 'SATTEL', 15, 9, ctr, (x1 - x0) / 2 + 8, 44, (c) => {
      barS(c, { x: b.seatTop.x, y: b.seatTop.y }, { x: b.postTop.x, y: b.postTop.y }, 9, C.ink, 0, 4);
      triS(c, [[x0 + 6, y0 + 8], [x1 - 22, y0 + 1], [x1 + 2, y0 + 10], [x1 - 10, y1], [x0 + 8, y1 - 4]], C.ink, 0);
      segS(c, x0 + 16, (y0 + y1) / 2 + 2, x1 - 20, (y0 + y1) / 2 - 1, C.yellow, 4);
    });
  }

  /* ---- 车把 + 把立 ---- */
  {
    const hp = b.handlebarPts;
    add('handlebar', 'rect', '车把', 'LENKER', 16, 10, { x: 626, y: 512 }, 56, 46, (c) => {
      barS(c, { x: b.headTop.x, y: b.headTop.y }, { x: b.stemTop.x, y: b.stemTop.y }, 8, C.ink, 0, 4);
      for (let i = 0; i < hp.length - 1; i++) barS(c, { x: hp[i][0], y: hp[i][1] }, { x: hp[i + 1][0], y: hp[i + 1][1] }, 8, C.ink, 0, 4);
      barS(c, { x: hp[0][0], y: hp[0][1] }, b.gripNear, 12, C.ink, 0, 3);
      barS(c, { x: hp[4][0], y: hp[4][1] }, b.gripFar, 10, C.ink, 0, 3);
      circS(c, b.gripNear.x, b.gripNear.y, 6, C.yellow, 3);
    });
  }
  /* ---- 车铃（正圆） ---- */
  add('bell', 'circle', '车铃', 'GLOCKE', 6, 11, b.bell, 12, 12, (c) => {
    circS(c, b.bell.x, b.bell.y, 8.5, C.yellow, 3.5);
    circS(c, b.bell.x - 1.5, b.bell.y - 1.5, 2.4, C.paperHi, 0);
  });

  /* ---- 身体（大圆 + 色块） ---- */
  {
    const ctr = pose.body.center, R = 110;
    add('body', 'circle', '身体', 'KÖRPER', 0, 12, ctr, R + 8, R + 8, (c) => {
      circS(c, ctr.x, ctr.y, R, C.paperHi, 0);
      c.save(); c.beginPath(); c.arc(ctr.x, ctr.y, R - 3, 0, TAU); c.clip();
      // 蓝色下半圆
      c.beginPath(); c.arc(ctr.x - 20, ctr.y + 26, 86, 0, Math.PI); c.closePath(); c.fillStyle = C.blue; c.fill();
      // 黄色半圆（右侧）
      c.beginPath(); c.arc(ctr.x + 76, ctr.y + 2, 84, -Math.PI / 2, Math.PI / 2); c.closePath(); c.fillStyle = C.yellow; c.fill();
      // 红色小圆
      circS(c, ctr.x - 42, ctr.y - 46, 22, C.red, 0);
      // 白色高光小圆
      circS(c, ctr.x + 10, ctr.y - 56, 12, C.paperHi, 0);
      c.restore();
      circS(c, ctr.x, ctr.y, R, null, 8, C.ink);
    });
  }

  /* ---- 尾羽（三枚三角） ---- */
  {
    const o = pose.tail.outline;
    const tris = [
      [[o[0], o[2], o[4]], C.yellow],
      [[o[0], o[4], o[6]], C.blue],
      [[o[0], o[7], o[10]], C.red],
    ];
    const bc = bboxCenter([o[0], o[2], o[7], o[10]]);
    add('tail', 'tri', '尾羽', 'SCHWANZ', 8, 13, bc, bc.hw, bc.hh, (c) => {
      for (const [t, f] of tris) triS(c, t, f, 5);
    });
  }

  /* ---- 颈（白色矩形） ---- */
  {
    const a = pose.neck.base, e = pose.neck.end;
    add('neck', 'rect', '颈', 'HALS', 14, 14, { x: (a.x + e.x) / 2, y: (a.y + e.y) / 2 }, 70, 32, (c) => {
      barS(c, a, e, 32, C.paperHi, 6, 4);
      // 中段黑色环带
      const mx = lerp(a.x, e.x, 0.42), my = lerp(a.y, e.y, 0.42);
      const ang = Math.atan2(e.y - a.y, e.x - a.x);
      c.save(); c.translate(mx, my); c.rotate(ang); rectS(c, -6, -16, 12, 32, C.ink, 0); c.restore();
      circS(c, a.x, a.y, 23, C.ink, 0);
      circS(c, a.x, a.y, 12, C.red, 0);
    });
  }

  /* ---- 头（正圆） + 冠 + 圆点眼 ---- */
  {
    const ctr = h.center, R = 40;
    add('head', 'circle', '头', 'KOPF', 1, 15, ctr, R + 8, R + 10, (c) => {
      // 红色半圆冠（头后）
      c.beginPath(); c.arc(ctr.x - 4, ctr.y - 14, 32, Math.PI, TAU); c.closePath(); c.fillStyle = C.red; c.fill();
      c.strokeStyle = C.ink; c.lineWidth = 5; c.stroke();
      circS(c, ctr.x, ctr.y, R, C.paperHi, 6.5);
      // 圆点眼
      circS(c, h.eye.x, h.eye.y, 13, C.yellow, 4);
      circS(c, h.eye.x + 1, h.eye.y + 0.5, 5.4, C.ink, 0);
      circS(c, h.eye.x - 1.4, h.eye.y - 1.6, 1.9, C.paperHi, 0);
    });
  }

  /* ---- 长喙（黄色三角） ---- */
  {
    const ub = h.upperBill;
    let tip = ub[0];
    for (const p of ub) if (p[0] > tip[0]) tip = p;
    const pts = [ub[0], tip, ub[ub.length - 1]];
    const bc = bboxCenter(pts);
    add('bill', 'tri', '长喙', 'SCHNABEL', 7, 16, bc, bc.hw, bc.hh, (c) => {
      triS(c, pts, C.yellow, 5.5);
      // 黑色喙脊线
      segS(c, lerp(pts[0][0], tip[0], 0.08), lerp(pts[0][1], tip[1], 0.08) + 4, lerp(pts[0][0], tip[0], 0.86), lerp(pts[0][1], tip[1], 0.86) - 3, C.ink, 2.4);
      circS(c, lerp(pts[0][0], tip[0], 0.2), lerp(pts[0][1], tip[1], 0.2) - 3, 3.4, C.red, 0);
    });
  }

  /* ---- 半圆喉囊 ---- */
  {
    const a = h.billBase, tip = h.billTip;
    const ang = Math.atan2(tip.y - a.y, tip.x - a.x);
    const mid = { x: lerp(a.x, tip.x, 0.5), y: lerp(a.y, tip.y, 0.5) };
    const R = 48;
    const ctr = { x: mid.x, y: mid.y + 20 };
    add('pouch', 'circle', '喉囊', 'KEHLSACK', 5, 17, ctr, R + 8, R + 8, (c) => {
      c.beginPath(); c.arc(mid.x, mid.y, R, ang, ang + Math.PI, false); c.closePath();
      c.fillStyle = C.yellow; c.fill();
      c.strokeStyle = C.ink; c.lineWidth = 5.5; c.lineJoin = 'round'; c.stroke();
      c.beginPath(); c.arc(mid.x, mid.y, R - 13, ang + 0.25, ang + Math.PI - 0.25, false);
      c.strokeStyle = C.red; c.lineWidth = 4; c.stroke();
    });
  }

  /* ---- 近侧飞羽（5 枚三角色块） ---- */
  {
    const fs = w.near.feathers;
    const cols = [C.red, C.blue, C.yellow, C.ink, C.blue];
    const all = [];
    for (const f of fs) { all.push([f.root[0], f.root[1]], [f.tip[0], f.tip[1]]); }
    const bc = bboxCenter(all);
    add('nearFeathers', 'tri', '飞羽', 'FEDERN', 9, 19, bc, bc.hw, bc.hh, (c) => {
      for (let i = 0; i < fs.length; i++) {
        const f = fs[i];
        const dx = f.tip[0] - f.root[0], dy = f.tip[1] - f.root[1], l = Math.hypot(dx, dy) || 1;
        const nx = -dy / l, ny = dx / l, wd = f.width * 0.95;
        const b1 = [f.root[0] + nx * wd, f.root[1] + ny * wd], b2 = [f.root[0] - nx * wd, f.root[1] - ny * wd];
        triS(c, [b1, f.tip, b2], cols[i], 4.5);
      }
    });
  }

  /* ---- 近侧翼臂（白矩形 + 黄圆关节） ---- */
  {
    const ww = w.near, S = ww.shoulder, E = ww.elbow, G = ww.wrist;
    const all = [[S.x - 10, S.y - 10], [E.x + 20, E.y + 30], [G.x + 16, G.y + 20]];
    const bc = bboxCenter(all);
    add('nearWingArm', 'rect', '翼臂', 'FLÜGEL', 13, 22, bc, bc.hw, bc.hh, (c) => {
      barS(c, S, E, 30, C.paperHi, 6, 10);
      barS(c, E, G, 25, C.paperHi, 6, 10);
      // 蓝色条纹
      c.save(); c.translate(lerp(S.x, E.x, 0.52), lerp(S.y, E.y, 0.52));
      c.rotate(Math.atan2(E.y - S.y, E.x - S.x)); rectS(c, -6, -15, 12, 30, C.blue, 0); c.restore();
      circS(c, E.x, E.y, 17, C.yellow, 5);
      circS(c, G.x, G.y, 14, C.ink, 0);
    });
  }

  return P;
}

/* ---------------------------------------------------------- 渲染：零件 or 阵列 */
const SLOT_COL_X = [140, 260, 380, 500, 620, 740, 860];
const SLOT_ROW_Y = [336, 492, 648];   // icon centers (row top + 66)
const ROW_TOP = [270, 426, 582];

function partU(part, local) {
  if (local < 2.0 || local >= 3.0) return 0;
  const i = part.z;
  const outStart = 2.0 + (i % 7) * 0.010 + Math.floor(i / 7) * 0.014;
  const outEnd = outStart + 0.30;
  const outU = easeInOutCubic(clamp((local - outStart) / (outEnd - outStart)));
  const backStart = 2.76 + (part.slot % 5) * 0.016;
  const backU = easeInCubic(clamp((local - backStart) / (3.0 - backStart)));
  return outU * (1 - backU);
}
function partScale(part) { return clamp(46 / Math.max(part.hw, part.hh), 0.26, 1.9); }

function drawParts(ctx, parts, local) {
  // 阵列时按槽位顺序；组装时按遮挡顺序 z
  const assembled = local < 2.0 || local >= 3.0;
  const list = assembled ? parts.slice().sort((a, b2) => a.z - b2.z) : parts.slice().sort((a, b2) => a.slot - b2.slot);
  for (const p of list) {
    const u = partU(p, local);
    if (u <= 0.0001) { p.draw(ctx); continue; }
    const col = p.slot % 7, row = Math.floor(p.slot / 7);
    const tx = SLOT_COL_X[col], ty = SLOT_ROW_Y[row];
    const s = partScale(p);
    ctx.save();
    ctx.translate(lerp(p.cx, tx, u), lerp(p.cy, ty, u));
    ctx.rotate((hash01(p.slot, 71) - 0.5) * 0.5 * u);
    const sc = lerp(1, s, u);
    ctx.scale(sc, sc);
    ctx.translate(-p.cx, -p.cy);
    p.draw(ctx);
    ctx.restore();
  }
}

function drawPlate(ctx, parts, local) {
  const pin = smoothstep(2.0, 2.08, local);
  const a = pin * (1 - smoothstep(2.9, 2.995, local));
  if (a <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(0, (1 - pin) * 16);

  const PX = 80, PY = 236, PW = 840, PH = 566;
  // 套印错位的黄色底块 + 黑描边
  rectS(ctx, PX + 8, PY + 8, PW, PH, C.yellow, 0);
  rectS(ctx, PX, PY, PW, PH, C.paperHi, 0);
  rectS(ctx, PX, PY, PW, PH, null, 3);
  // 黑色页眉
  rectS(ctx, PX + 3, PY + 3, PW - 6, 32, C.ink, 0);
  drawText(ctx, '形式追随功能', PX + 18, PY + 25, { size: 20, family: 'hei', weight: '900', color: C.paperHi, letterSpacing: 2 });
  drawText(ctx, 'FORM FOLLOWS FUNCTION', PX + PW - 18, PY + 23, { size: 12, family: 'hei', weight: 'bold', color: C.paperHi, align: 'right', letterSpacing: 2.6 });

  // 3×7 格
  for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) {
    const x = PX + c * 120, y = PY + 34 + r * 156;
    if ((r + c) % 2 === 0) rectS(ctx, x + 1, y + 1, 118, 154, 'rgba(17,17,17,0.025)', 0);
    rectS(ctx, x, y, 120, 156, null, 1, 'rgba(17,17,17,0.26)');
    // 十字辅助线
    segS(ctx, x + 60, y + 16, x + 60, y + 118, 'rgba(17,17,17,0.08)', 1);
    segS(ctx, x + 16, y + 66, x + 104, y + 66, 'rgba(17,17,17,0.08)', 1);
  }
  // 各零件编号 / 色条 / 标签
  for (const p of parts) {
    const col = p.slot % 7, row = Math.floor(p.slot / 7);
    const x = PX + col * 120, y = PY + 34 + row * 156;
    const strip = p.cat === 'circle' ? C.blue : p.cat === 'tri' ? C.red : C.yellow;
    rectS(ctx, x + 1, y + 1, 118, 5, strip, 0);
    drawText(ctx, String(p.slot + 1).padStart(2, '0'), x + 8, y + 19, { size: 10, family: 'mono', weight: 'bold', color: C.ink, alpha: 0.62 });
    // 图形类别符号
    const gx = x + 104, gy = y + 14;
    if (p.cat === 'circle') circS(ctx, gx, gy, 4.5, C.blue, 0);
    else if (p.cat === 'tri') triS(ctx, [[gx - 5, gy + 4], [gx, gy - 5], [gx + 5, gy + 4]], C.red, 0);
    else rectS(ctx, gx - 4.5, gy - 4.5, 9, 9, C.yellow, 1.4, C.ink);
    drawText(ctx, p.zh, x + 60, y + 126, { size: 13.5, family: 'hei', weight: 'bold', color: C.ink, align: 'center', letterSpacing: 0.6 });
    drawText(ctx, p.de, x + 60, y + 142, { size: 9.5, family: 'mono', weight: 'bold', color: C.ink, align: 'center', letterSpacing: 0.9, alpha: 0.7 });
  }
  // 页脚
  rectS(ctx, PX + 3, PY + PH - 62, PW - 6, 59, C.ink, 0);
  circS(ctx, PX + 32, PY + PH - 33, 8, C.blue, 0);
  drawText(ctx, '○ 圆 KREIS', PX + 50, PY + PH - 28, { size: 13, family: 'hei', weight: 'bold', color: C.paperHi, letterSpacing: 0.8 });
  triS(ctx, [[PX + 204, PY + PH - 27], [PX + 214, PY + PH - 44], [PX + 224, PY + PH - 27]], C.red, 0);
  drawText(ctx, '△ 三角 DREIECK', PX + 236, PY + PH - 28, { size: 13, family: 'hei', weight: 'bold', color: C.paperHi, letterSpacing: 0.8 });
  rectS(ctx, PX + 424, PY + PH - 42, 16, 16, C.yellow, 0);
  drawText(ctx, '□ 矩形 RECHTECK', PX + 450, PY + PH - 28, { size: 13, family: 'hei', weight: 'bold', color: C.paperHi, letterSpacing: 0.8 });
  drawText(ctx, '包豪斯设计基础课 · VORKURS', PX + PW - 16, PY + PH - 27, { size: 12, family: 'hei', weight: 'bold', color: C.yellow, align: 'right', letterSpacing: 1.2 });

  // 比例标注（课徒式尺寸线）
  segS(ctx, PX, PY - 14, PX + PW, PY - 14, C.ink, 1.6);
  segS(ctx, PX, PY - 20, PX, PY - 8, C.ink, 1.6); segS(ctx, PX + PW, PY - 20, PX + PW, PY - 8, C.ink, 1.6);
  segS(ctx, PX + PW / 2, PY - 20, PX + PW / 2, PY - 8, C.ink, 1.2);
  rectS(ctx, PX + PW / 2 - 33, PY - 26, 66, 20, C.paperHi, 0);
  drawText(ctx, '840', PX + PW / 2, PY - 12, { size: 13, family: 'mono', weight: 'bold', color: C.ink, align: 'center', letterSpacing: 2 });
  segS(ctx, PX + PW + 14, PY, PX + PW + 14, PY + PH, C.ink, 1.6);
  segS(ctx, PX + PW + 8, PY, PX + PW + 20, PY, C.ink, 1.6); segS(ctx, PX + PW + 8, PY + PH, PX + PW + 20, PY + PH, C.ink, 1.6);
  ctx.save(); ctx.translate(PX + PW + 26, PY + PH / 2); ctx.rotate(-Math.PI / 2);
  rectS(ctx, -30, -18, 60, 20, C.paperHi, 0);
  drawText(ctx, '566', 0, -3, { size: 13, family: 'mono', weight: 'bold', color: C.ink, align: 'center', letterSpacing: 2 });
  ctx.restore();
  ctx.restore();
}

/* ---- 拍点指示方块（4 格） ---- */
function drawBeatLamps(ctx, t, local) {
  const bi = Math.floor(local * 2 + 1e-6) % 4;
  const cols = [C.red, C.yellow, C.blue, C.ink];
  for (let i = 0; i < 4; i++) {
    const x = 560 + i * 24, y = 170;
    if (i === bi) rectS(ctx, x, y, 18, 18, cols[i], 2.5);
    else rectS(ctx, x, y, 18, 18, null, 2, C.ink);
  }
  rectS(ctx, 560 + bi * 24 - 4, 164, 26, 2, cols[bi], 0);
}

/* ============================================================ 导出 */
export default {
  id: 's14_bauhaus',
  render(ctx, t, env) {
    const local = env.local;
    const dx = Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
    const pose = computePose(t);
    ctx.save();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(getBase(), LEFT, 0, BG_W, BG_H); // 胶印纸底 + 50px 局部网格/构图圆/对角线（与主角几何对齐，1.0×）
    // 仅远景建筑立面层做反向补偿平移（0.42×）；路面标尺、排版题字、标题卡与主体保持 1.0×。
    ctx.save(); ctx.translate(-dx * (1 - FAR_F), 0); ctx.drawImage(getFar(), FAR_L, 0); ctx.restore();
    ctx.drawImage(getFront(), LEFT, 0, BG_W, BG_H);

    drawBeatLamps(ctx, t, local);
    // 中景：绕中心缓慢公转的红色圆点
    {
      const a = local * 0.85 - 1.15;
      const ox = 500 + Math.cos(a) * 236, oy = 470 + Math.sin(a) * 236;
      circS(ctx, ox, oy, 8, C.red, 2.5);
    }

    const parts = buildParts(pose);

    if (local >= 2.0 && local < 3.0) {
      // 拆解：零件阵列
      drawPlate(ctx, parts, local);
      drawParts(ctx, parts, local);
    } else {
      // 标准组装态；3.0 强拍后短暂回弹抖动
      let shx = 0, shy = 0;
      if (local >= 3.0 && local < 3.24) {
        const d = local - 3.0;
        const e = Math.exp(-d * 22);
        shx = 4.0 * e * Math.sin(d * 86);
        shy = 2.2 * e * Math.sin(d * 71 + 0.8);
      }
      ctx.save(); ctx.translate(shx, shy);
      drawParts(ctx, parts, local);
      ctx.restore();

      // snap 冲击波
      if (local >= 3.0 && local < 3.46) {
        const k = (local - 3.0) / 0.46;
        ctx.save(); ctx.globalAlpha = 1 - k;
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * TAU + 0.08;
          const r0 = 205 + k * 70, r1 = r0 + 20 + 36 * (1 - k);
          segS(ctx, 500 + Math.cos(a) * r0, 506 + Math.sin(a) * r0, 500 + Math.cos(a) * r1, 506 + Math.sin(a) * r1, i % 3 === 0 ? C.red : C.ink, 4.2, 'butt');
        }
        ctx.beginPath(); ctx.arc(500, 506, 280 + k * 120, 0, TAU);
        ctx.strokeStyle = C.ink; ctx.lineWidth = 3.4 * (1 - k); ctx.stroke();
        ctx.save(); ctx.translate(810, 300); ctx.rotate(-0.1);
        rectS(ctx, -8, -32, 104, 48, C.yellow, 2.5);
        drawText(ctx, 'KLICK!', 4, 2, { size: 30, family: SANS, weight: '900', color: C.ink, letterSpacing: 1.5 });
        ctx.restore();
        ctx.restore();
      }
    }
    ctx.restore();
  },
};
