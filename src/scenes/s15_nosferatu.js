/**
 * 15 《诺斯费拉图》— 1922 德国表现主义默片。
 * 全片 89–95s。本版块不直接画鹈鹕本体，只在古堡楼梯墙上投下骑行剪影。
 *
 * 世界路径（版块世界坐标，与舞台 dx 同一坐标系）：入口平地 y=842 → 12 级平滑石阶
 * （x 520→1100）→ 顶层平台 y=602 / 出口哥特门洞（中心 x≈1325）。影子按共享 pose
 * 的标准尺度画在屏幕 (500,842)；世界层由「贴地相机」跟随：
 *   世界点 (xa, stairProfile(xa)) → 场景点 (xa, 842)，其中 xa = 500 − dx
 * 于是 screen = dx + xa = 500，轮底始终压在 y=842 的阶面曲线上（只余骨架自带的
 * ±1.5px 蹬踏呼吸）。登阶期间（前轮触到第一级 → 后轮登上顶层）相机平滑变焦 1→1.65
 * （背景与门洞一起被拉大，影子本体不缩放）；影子绕自身锚点俯仰 −θ，使前后轮底同时
 * 压在同一阶面曲线上。登顶后 θ 自然归零、相机停在最终构图，不把 camX/camY 收回 0，
 * 所以不会「突然掉回地面」。local 6 以及之后沿分隔线让位的整段时间里，影子仍是
 * 标准 (500,842)（舞台的 pose 位移 −dx 继续把它钉在屏幕中心）。
 *
 * 接缝：相机只取可见带内 |dx| ≤ 3·SPEED 的部分，进场前等价于 local 0 的恒等构图、
 * 离场后冻结在 local 6 的最终构图，画面只由舞台按 dx 平移与 clip，边界内容固定。
 */
import * as kit from '../kit/index.js';
import {
  computePose, pelicanSilhouettePaths, bikeSilhouettePaths, spokeSegments,
} from '../rig/rig.js';

const { TAU, clamp, lerp, smoothstep, smootherstep, seededRandom, hash01, withAlpha, traceSmooth, drawText } = kit;
const LEFT = -3500 / 9;
const RIGHT = 12500 / 9;
const SPAN = RIGHT - LEFT;          // 1777.78
const SPEED = SPAN / 6;             // 296.296… 与 timeline.SCROLL_SPEED 一致
const BG_W = 1778, BG_H = 1000;
const INK = '#070909';

// —— 世界层（版块世界坐标；舞台整体 translate(dx)）——
// 横向范围覆盖舞台卷轴中本版块可能露出的全部区域（也覆盖 preview 的居中取景）。
const WX0 = -1250, WX1 = 1960, WY0 = -200, WY1 = 1010;
const WCW = WX1 - WX0, WCH = WY1 - WY0;
const BG_SS = 1.5;                  // 背景缓存超采样：登阶放大到 1.65 时仍清晰

const HALL_Y = 842;                 // 入口平地 & 共享骨架标准地面线
const SX0 = 520, SN = 12, SRUN = 580 / 12, SRISE = 20;
const SX1 = SX0 + SN * SRUN;        // 1100：最后一级阶沿 = 顶层平台起点
const TOP_Y = HALL_Y - SN * SRISE;  // 602：顶层平台地面
const BEV = 0.42;                   // 每个阶沿前 BEV×run 的圆角上升带（= 影子贴地曲线）
const ZOOM_END = 1.65;              // 登顶时背景/门洞的放大倍数
const DOOR = { cx: 1325, half: 195, top: TOP_Y - 475, spring: 156 };

/** 平滑阶面：每级在阶沿前 BEV×run 内圆滑升起，随后保持踏面水平直到下一个阶沿；末级恰在 SX1 收平。 */
function stairSum(u) {
  let s = 0;
  for (let k = 1; k <= SN; k++) s += smootherstep(k - BEV, k, u);
  return s;
}
function stairProfile(x) {
  if (x <= SX0) return HALL_Y;
  if (x >= SX1) return TOP_Y;
  return HALL_Y - SRISE * stairSum((x - SX0) / SRUN);
}

/**
 * 登阶相机。dx 取自舞台卷轴（env.scrollDx；预览没有卷轴时用 local 推算 3−local）。
 * 只取可见带内 |dx| ≤ 3·SPEED：进场前与 local=0 的恒等构图一致，离场后冻结在
 * local=6 的最终构图，于是 95→98 的让位只由舞台的分隔线裁切完成、旧画面不会滑动。
 * 返回 xa（影子锚点世界 x）与 s（背景缩放）。
 */
const CLIMB_X0 = SX0 + (1 - BEV) * SRUN - 150;   // 前轮初触第一级坡面（≈398）
const CLIMB_X1 = SX1 + 146;                      // 后轮登上顶层平台（≈1246）
function climbState(dx) {
  const dxc = clamp(dx, -3 * SPEED, 3 * SPEED);
  const xa = 500 - dxc;
  const p = clamp((xa - CLIMB_X0) / (CLIMB_X1 - CLIMB_X0), 0, 1);
  const s = 1 + (ZOOM_END - 1) * smootherstep(0, 1, p);
  return { xa, s, progress: p };
}

/**
 * 让刚性影子真正「贴阶」：共享 pose 是水平刚体（后轮底 x=500−146、前轮底 x=500+150，
 * 轮底同高），在斜阶上只有整体俯仰才能两轮同时落在阶面上。这里按当前帧的 bob 与世界
 * 缩放 s，数值求一个俯仰角 θ，使前后轮底都精确落在 stairProfile 曲线上（世界坐标），
 * 并返回此时影子锚点应有的世界 y（Yc）供相机对齐。θ=0 即标准水平姿态（入口平地、
 * 顶层平台与全部过框窗口都自然回到 0）。
 */
function groundPose(xa, s, bobX, bobY) {
  const chord = (th) => {
    const c = Math.cos(th);
    const yR = stairProfile(xa + (bobX - 146 * c) / s);
    const yF = stairProfile(xa + (bobX + 150 * c) / s);
    return s * (yR - yF) / 296 - Math.sin(th);
  };
  let th = 0;
  if (chord(0) > 0) {
    let lo = 0, hi = 0.75;
    for (let i = 0; i < 36; i++) {
      const mid = (lo + hi) / 2;
      if (chord(mid) > 0) lo = mid; else hi = mid;
    }
    th = (lo + hi) / 2;
  }
  const c = Math.cos(th);
  const yR = stairProfile(xa + (bobX - 146 * c) / s);
  return { theta: th, Yc: yR - (bobY + 146 * Math.sin(th)) / s, cos: c };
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

/* ============================================================ 世界层：石墙 / 尖拱窗 / 石阶 / 顶层门廊 */
function drawWall(g) {
  const base = g.createLinearGradient(0, WY0, 0, 1000);
  base.addColorStop(0, '#0d1413'); base.addColorStop(0.16, '#27312d'); base.addColorStop(0.46, '#4f5a53');
  base.addColorStop(0.72, '#3a453f'); base.addColorStop(1, '#161e1c');
  g.fillStyle = base; g.fillRect(WX0, WY0, WCW, WCH);

  // 石块与灰缝
  const rng = seededRandom(1922);
  const rowH = 58;
  for (let r = Math.floor(WY0 / rowH) - 1; r * rowH < 1010; r++) {
    const y = r * rowH;
    const off = (((r % 2) + 2) % 2) * 80 + (((r % 3) + 3) % 3) * 11;
    let x = WX0 - 90 - off;
    while (x < WX1 + 30) {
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
    for (let xx = WX0 - 60, k = 0; xx <= WX1 + 60; xx += 29, k++) {
      const yy = y + Math.sin(xx * 0.017 + r * 1.7) * 2.4;
      if (k) g.lineTo(xx, yy); else g.moveTo(xx, yy);
    }
    g.stroke();
    g.strokeStyle = 'rgba(206,202,180,0.1)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(WX0, y + 5); g.lineTo(WX1, y + 5); g.stroke();
  }
  // 裂隙
  for (let i = 0; i < 26; i++) {
    let x = WX0 + 60 + rng() * (WCW - 120), y = WY0 + 20 + rng() * 880;
    g.strokeStyle = 'rgba(4,7,7,' + (0.35 + rng() * 0.35) + ')'; g.lineWidth = 1.2 + rng() * 1.8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y);
    const n = 4 + Math.floor(rng() * 5);
    for (let k = 0; k < n; k++) { x += (rng() - 0.5) * 42 + 8; y += rng() * 30 - 6; g.lineTo(x, y); }
    g.stroke();
  }
  // 水渍垂痕
  for (let i = 0; i < 24; i++) {
    const x = WX0 + 80 + rng() * (WCW - 160), y0 = WY0 + 30 + rng() * 520, len = 150 + rng() * 400;
    const gr = g.createLinearGradient(0, y0, 0, y0 + len);
    gr.addColorStop(0, 'rgba(8,13,12,0.25)'); gr.addColorStop(1, 'rgba(8,13,12,0)');
    g.fillStyle = gr; g.fillRect(x, y0, 8 + rng() * 22, len);
  }

  // 锋利锯齿状光楔 / 暗带（表现主义切割）
  polyFill(g, [[60, 640], [210, 640], [640, 1000], [330, 1000]], 'rgba(238,231,204,0.11)');
  polyFill(g, [[112, 640], [150, 640], [470, 1000], [360, 1000]], 'rgba(240,233,206,0.12)');
  polyFill(g, [[270, 300], [322, 360], [322, 640], [300, 560], [286, 650], [268, 380]], 'rgba(10,16,15,0.2)');
  polyFill(g, [[-360, 620], [-320, 720], [-340, 820], [-306, 880], [-320, 1000], [-420, 1000], [-420, 620]], 'rgba(8,13,13,0.3)');
  polyFill(g, [[1560, WY0], [WX1, WY0], [WX1, 1000], [1710, 1000], [1640, 620], [1700, 430], [1590, 280], [1660, 90]], 'rgba(5,9,9,0.4)');
  polyFill(g, [[430, WY0], [510, WY0 + 110], [470, WY0 + 220], [560, WY0 + 340], [470, WY0 + 300], [420, WY0 + 180], [455, WY0 + 90]], 'rgba(8,13,13,0.24)');
}

/** 石板地面：顶沿受光的水平石板带 + 下方砌块与渐暗。 */
function drawFloorSlab(g, x0, x1, y, seed) {
  if (x1 <= x0) return;
  const grd = g.createLinearGradient(0, y, 0, WY1);
  grd.addColorStop(0, '#2e3833'); grd.addColorStop(0.1, '#1e2724'); grd.addColorStop(0.42, '#0b1110'); grd.addColorStop(1, '#040606');
  g.fillStyle = grd; g.fillRect(x0, y, x1 - x0, WY1 - y);
  const rng = seededRandom(seed);
  let x = x0 - rng() * 44;
  while (x < x1) {
    const w = 78 + rng() * 88;
    const tone = rng();
    const a = Math.max(x0, x), b = Math.min(x1, x + w);
    g.fillStyle = tone < 0.34 ? 'rgba(206,199,172,0.17)' : tone < 0.68 ? 'rgba(164,162,142,0.09)' : 'rgba(8,12,11,0.26)';
    if (b > a) g.fillRect(a + 1.6, y + 1.6, b - a - 3.2, 30);
    g.strokeStyle = 'rgba(3,6,6,0.7)'; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(x, y + 1); g.lineTo(x - 4 + rng() * 8, y + 32); g.stroke();
    x += w;
  }
  // 顶沿受光
  g.fillStyle = 'rgba(232,226,202,0.78)'; g.fillRect(x0, y - 1.4, x1 - x0, 2.8);
  g.fillStyle = 'rgba(240,234,210,0.18)'; g.fillRect(x0, y + 1.4, x1 - x0, 8);
  // 下方砌块
  for (let yy = y + 34, row = 0; yy < y + 130; yy += 26, row++) {
    g.fillStyle = 'rgba(3,6,6,0.5)'; g.fillRect(x0, yy, x1 - x0, 2.2);
    g.fillStyle = 'rgba(196,192,168,0.08)'; g.fillRect(x0, yy + 2.2, x1 - x0, 1.4);
    const rn = seededRandom(seed + row * 17 + 3);
    for (let xx = x0 + rn() * 70; xx < x1; xx += 120 + rn() * 80) {
      g.fillStyle = 'rgba(3,6,6,0.42)'; g.fillRect(xx, yy + 2, 2, 24);
    }
  }
  const sh = g.createLinearGradient(0, y + 26, 0, y + 150);
  sh.addColorStop(0, 'rgba(3,5,5,0)'); sh.addColorStop(1, 'rgba(3,5,5,0.72)');
  g.fillStyle = sh; g.fillRect(x0, y + 26, x1 - x0, 124);
}

function drawStairs(g) {
  // 实体：顶边严格等于 stairProfile（与影子轮底贴地曲线是同一条）
  g.beginPath();
  g.moveTo(SX0, WY1);
  for (let x = SX0; x <= SX1 + 0.01; x += 1.5) g.lineTo(Math.min(x, SX1), stairProfile(Math.min(x, SX1)));
  g.lineTo(SX1, WY1); g.closePath();
  const sg = g.createLinearGradient(SX0, TOP_Y, SX1, 1000);
  sg.addColorStop(0, '#2b342f'); sg.addColorStop(0.4, '#151d1b'); sg.addColorStop(1, '#040707');
  g.fillStyle = sg; g.fill();

  // 踏面斜光带（曲线下 11px）
  g.save();
  g.beginPath();
  for (let x = SX0; x <= SX1; x += 2) g.lineTo(x, stairProfile(x));
  for (let x = SX1; x >= SX0; x -= 2) g.lineTo(x, stairProfile(x) + 11);
  g.closePath(); g.fillStyle = 'rgba(208,204,180,0.20)'; g.fill();
  g.restore();

  // 每级：立面暗影 / 踏面受光边 / 阶沿竖线
  for (let k = 1; k <= SN; k++) {
    const ex = SX0 + k * SRUN, yt = HALL_Y - k * SRISE;
    const rg = g.createLinearGradient(0, yt, 0, yt + SRISE + 22);
    rg.addColorStop(0, 'rgba(3,6,6,0.55)'); rg.addColorStop(1, 'rgba(3,6,6,0)');
    g.fillStyle = rg; g.fillRect(ex - SRUN * BEV, yt, SRUN * BEV, SRISE + 22);
    const xl = ex + 2, xr = ex + SRUN * (1 - BEV) - 2;
    g.strokeStyle = 'rgba(238,232,206,0.62)'; g.lineWidth = 2.2; g.lineCap = 'butt';
    g.beginPath(); g.moveTo(xl, yt); g.lineTo(xr, yt); g.stroke();
    g.strokeStyle = 'rgba(4,7,7,0.5)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(ex, yt + 5); g.lineTo(ex, yt + 30); g.stroke();
    g.fillStyle = 'rgba(214,208,184,0.22)';
    g.fillRect(ex - 6, yt + 4, 6, 22);
    if (k % 2 === 0) { g.fillStyle = 'rgba(3,6,6,0.4)'; g.fillRect(ex + SRUN * (1 - BEV) * 0.5, yt + 3, 2, 24); }
  }

  // 整条阶面亮描边
  g.save();
  g.beginPath();
  for (let x = SX0; x <= SX1; x += 1.5) {
    const yy = stairProfile(x);
    if (x === SX0) g.moveTo(x, yy); else g.lineTo(x, yy);
  }
  g.strokeStyle = 'rgba(236,230,204,0.8)'; g.lineWidth = 3.2; g.lineJoin = 'round'; g.stroke();
  g.strokeStyle = 'rgba(252,248,226,0.34)'; g.lineWidth = 1.1; g.stroke();
  g.restore();

  // 阶梯主体石缝 + 底部压暗
  const rng = seededRandom(1505);
  for (let i = 0; i < 46; i++) {
    const x = SX0 + 20 + rng() * (SX1 - SX0 - 30);
    const surf = stairProfile(x) + 26;
    if (surf > WY1 - 20) continue;
    const len = 22 + rng() * 50;
    g.strokeStyle = 'rgba(3,6,6,' + (0.28 + rng() * 0.3) + ')'; g.lineWidth = 1.5 + rng() * 1.4;
    g.beginPath(); g.moveTo(x, surf); g.lineTo(x + (rng() - 0.5) * 10, surf + len); g.stroke();
  }
  const dk = g.createLinearGradient(0, 700, 0, WY1);
  dk.addColorStop(0, 'rgba(3,5,5,0)'); dk.addColorStop(0.6, 'rgba(3,5,5,0.45)'); dk.addColorStop(1, 'rgba(2,3,3,0.85)');
  g.fillStyle = dk; g.fillRect(SX0, 700, SX1 - SX0, WY1 - 700);
  g.fillStyle = 'rgba(5,8,8,0.5)'; g.fillRect(SX0, HALL_Y + 4, SX1 - SX0, 3);
  g.fillStyle = 'rgba(5,8,8,0.5)'; g.fillRect(SX1, TOP_Y + 4, 6, WY1 - TOP_Y);
}

function drawRailing(g) {
  // 阶沿连线（直线扶手）：从入口新柱到顶层新柱
  const railLine = (x) => HALL_Y + (x - SX0) / (SX1 - SX0) * (TOP_Y - HALL_Y);
  const railTop = (x) => railLine(x) - 126;
  // 栏杆在墙上的斜影
  g.save();
  g.beginPath();
  for (let x = SX0 + 6; x <= SX1 - 6; x += 6) g.lineTo(x, railTop(x) - 46);
  for (let x = SX1 - 6; x >= SX0 + 6; x -= 6) g.lineTo(x, railTop(x) + 8);
  g.closePath(); g.fillStyle = 'rgba(4,8,8,0.2)'; g.fill();
  g.restore();
  // 细立柱
  for (let x = SX0 + 26; x <= SX1 - 16; x += 43) {
    const yt = railTop(x) + 5, yb = stairProfile(x) + 3;
    g.strokeStyle = '#070b0a'; g.lineWidth = 6.4; g.lineCap = 'butt';
    g.beginPath(); g.moveTo(x, yt); g.lineTo(x, yb); g.stroke();
    g.strokeStyle = 'rgba(176,174,152,0.42)'; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(x - 2.1, yt + 4); g.lineTo(x - 2.1, yb - 4); g.stroke();
  }
  // 下横档
  g.strokeStyle = '#060909'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(SX0 + 12, railTop(SX0 + 12) + 62); g.lineTo(SX1 - 8, railTop(SX1 - 8) + 62); g.stroke();
  g.strokeStyle = 'rgba(178,176,153,0.34)'; g.lineWidth = 1.8;
  g.beginPath(); g.moveTo(SX0 + 12, railTop(SX0 + 12) + 58.5); g.lineTo(SX1 - 8, railTop(SX1 - 8) + 58.5); g.stroke();
  // 主扶手
  g.strokeStyle = '#050808'; g.lineWidth = 16; g.lineCap = 'round';
  g.beginPath(); g.moveTo(SX0 + 10, railTop(SX0 + 10)); g.lineTo(SX1 - 8, railTop(SX1 - 8)); g.stroke();
  g.strokeStyle = 'rgba(186,182,158,0.58)'; g.lineWidth = 2.8;
  g.beginPath(); g.moveTo(SX0 + 10, railTop(SX0 + 10) - 4.4); g.lineTo(SX1 - 8, railTop(SX1 - 8) - 4.4); g.stroke();
  // 新柱：入口 + 顶层
  for (const [x, base] of [[SX0 + 8, HALL_Y], [SX1 - 8, TOP_Y]]) {
    const top = railTop(x) - 6;
    g.fillStyle = '#060a09'; g.fillRect(x - 11, top, 22, base - top + 2);
    g.fillStyle = 'rgba(176,174,150,0.36)'; g.fillRect(x - 9.5, top + 4, 3, base - top - 8);
    g.beginPath(); g.arc(x, top - 9, 16, 0, TAU); g.fillStyle = '#070b0a'; g.fill();
    g.beginPath(); g.arc(x - 4, top - 13, 4.2, 0, TAU); g.fillStyle = 'rgba(190,188,162,0.46)'; g.fill();
  }
}

function drawWallLight(g) {
  // 中央月光池（打在墙面上；窗/楼梯/地面在其后绘制，保持自身明暗）
  const lr = g.createRadialGradient(430, 500, 40, 430, 500, 780);
  lr.addColorStop(0, 'rgba(238,230,202,0.82)'); lr.addColorStop(0.34, 'rgba(226,218,190,0.56)');
  lr.addColorStop(0.68, 'rgba(206,201,176,0.22)'); lr.addColorStop(1, 'rgba(190,186,160,0)');
  g.fillStyle = lr; g.fillRect(WX0, WY0, WCW, WCH);
  // 顶部沉入黑暗
  const top = g.createLinearGradient(0, WY0, 0, WY0 + 360);
  top.addColorStop(0, 'rgba(2,5,6,0.94)'); top.addColorStop(0.5, 'rgba(2,5,6,0.55)'); top.addColorStop(1, 'rgba(2,5,6,0)');
  g.fillStyle = top; g.fillRect(WX0, WY0, WCW, 360);
}

function drawDoorGlow(g) {
  const dr = g.createRadialGradient(DOOR.cx, 300, 30, DOOR.cx, 300, 780);
  dr.addColorStop(0, 'rgba(244,237,214,0.42)'); dr.addColorStop(0.4, 'rgba(232,226,204,0.20)'); dr.addColorStop(1, 'rgba(220,214,190,0)');
  g.fillStyle = dr; g.fillRect(WX0, WY0, WCW, WCH);
  // 窗/门的光楔
  g.save(); g.beginPath(); g.rect(WX0, WY0, WCW, WCH); g.clip();
  polyFill(g, [[96, 610], [240, 610], [700, 842], [430, 842]], 'rgba(244,238,214,0.13)');
  polyFill(g, [[650, 655], [760, 655], [980, 842], [800, 842]], 'rgba(244,238,214,0.09)');
  g.restore();
}

/** 顶层出口：哥特尖拱门洞，彼世的白光从门内溢出。 */
function drawDoor(g) {
  const cx = DOOR.cx, bottom = TOP_Y, w = DOOR.half * 2, hw = DOOR.half;
  const apex = DOOR.top, spring = DOOR.spring;
  // 石制门套：层层内收的尖拱线脚
  archPath(g, cx, bottom, w + 104, apex - 62, spring + 22);
  g.strokeStyle = '#0a100f'; g.lineWidth = 56; g.lineJoin = 'round'; g.stroke();
  archPath(g, cx, bottom, w + 68, apex - 38, spring + 12);
  g.strokeStyle = '#3a4640'; g.lineWidth = 34; g.stroke();
  archPath(g, cx, bottom, w + 34, apex - 16, spring + 5);
  g.strokeStyle = '#707a6f'; g.lineWidth = 15; g.stroke();
  archPath(g, cx, bottom, w + 12, apex - 4, spring + 1);
  g.strokeStyle = '#a3aa98'; g.lineWidth = 3; g.stroke();

  // 门洞内部：彼世的白光
  g.save();
  archPath(g, cx, bottom, w, apex, spring); g.clip();
  const lg = g.createLinearGradient(cx, apex, cx, bottom);
  lg.addColorStop(0, '#f6efdc'); lg.addColorStop(0.34, '#e6dfc7'); lg.addColorStop(0.7, '#b6b39a'); lg.addColorStop(1, '#666b5e');
  g.fillStyle = lg; g.fillRect(cx - hw, apex, w, bottom - apex);
  // 内侧透视：更远的门框
  for (const [k, al] of [[0.82, 0.16], [0.68, 0.2], [0.55, 0.24]]) {
    archPath(g, cx, bottom, w * k, apex + (bottom - apex) * (1 - k) * 0.45, spring + (bottom - spring) * (1 - k) * 0.3);
    g.strokeStyle = 'rgba(60,66,56,' + al + ')'; g.lineWidth = 8 + 5 * (1 - k); g.stroke();
  }
  // 哥特窗花：横档 + 竖棂 + 顶部玫瑰圆窗
  g.fillStyle = 'rgba(30,36,32,0.72)';
  g.fillRect(cx - hw, 228, w, 7);
  g.fillRect(cx - 4, 228, 8, bottom - 228);
  g.fillRect(cx - hw * 0.5 - 3, 228, 6, bottom - 228);
  g.fillRect(cx + hw * 0.5 - 3, 228, 6, bottom - 228);
  const rc = { x: cx, y: 122, r: 55 };
  g.strokeStyle = 'rgba(30,36,32,0.78)'; g.lineWidth = 7;
  g.beginPath(); g.arc(rc.x, rc.y, rc.r, 0, TAU); g.stroke();
  g.lineWidth = 4.5;
  g.beginPath(); g.arc(rc.x, rc.y, rc.r * 0.5, 0, TAU); g.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    g.beginPath(); g.moveTo(rc.x + Math.cos(a) * rc.r * 0.5, rc.y + Math.sin(a) * rc.r * 0.5);
    g.lineTo(rc.x + Math.cos(a) * rc.r, rc.y + Math.sin(a) * rc.r); g.stroke();
  }
  // 圆窗两侧的小尖拱
  g.lineWidth = 4;
  for (const sgn of [-1, 1]) {
    const sx = cx + sgn * hw * 0.62;
    g.beginPath(); g.moveTo(sx, 228); g.lineTo(sx, 170); g.quadraticCurveTo(sx, 140, sx + sgn * 34, 126); g.quadraticCurveTo(sx, 150, sx, 170); g.stroke();
  }
  // 门洞底部暗影
  const dg = g.createLinearGradient(0, bottom - 120, 0, bottom);
  dg.addColorStop(0, 'rgba(20,24,20,0)'); dg.addColorStop(1, 'rgba(20,24,20,0.55)');
  g.fillStyle = dg; g.fillRect(cx - hw, bottom - 120, w, 120);
  // 门内漂浮的尘埃
  const rng = seededRandom(1937);
  for (let i = 0; i < 26; i++) {
    const px = cx - hw + 20 + rng() * (w - 40), py = apex + 30 + rng() * (bottom - apex - 60);
    g.fillStyle = 'rgba(255,250,230,' + (0.25 + rng() * 0.4) + ')';
    g.beginPath(); g.arc(px, py, 0.9 + rng() * 1.6, 0, TAU); g.fill();
  }
  g.restore();

  // 门套两侧束柱 + 柱头
  for (const sgn of [-1, 1]) {
    const x = cx + sgn * (hw + 30);
    g.fillStyle = '#222b27'; g.fillRect(x - 15, spring, 30, bottom - spring);
    g.fillStyle = 'rgba(190,188,164,0.30)'; g.fillRect(x - 11, spring + 8, 3.4, bottom - spring - 16);
    g.fillStyle = 'rgba(4,7,7,0.55)'; g.fillRect(x + 7, spring, 5, bottom - spring);
    g.fillStyle = '#3e4a43'; g.fillRect(x - 21, spring - 18, 42, 20);
    g.fillStyle = 'rgba(198,196,170,0.4)'; g.fillRect(x - 21, spring - 18, 42, 3);
    g.fillRect(x - 18, bottom - 14, 36, 14);
  }
  // 门槛石阶
  g.fillStyle = '#3e4a43'; g.fillRect(cx - hw - 46, bottom - 5, w + 92, 15);
  g.fillStyle = 'rgba(226,220,196,0.66)'; g.fillRect(cx - hw - 46, bottom - 6, w + 92, 3);
  g.fillStyle = 'rgba(5,8,8,0.5)'; g.fillRect(cx - hw - 46, bottom + 10, w + 92, 5);
  // 门楣上方的小型四叶饰
  g.save(); g.strokeStyle = 'rgba(170,176,156,0.5)'; g.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    g.beginPath(); g.arc(cx + Math.cos(a) * 20, apex - 88 + Math.sin(a) * 20, 19, 0, TAU); g.stroke();
  }
  g.restore();
}

function drawWorld(g) {
  drawWall(g);
  drawWallLight(g);
  drawGothicWindow(g, -110, 720, 150, 310, 470, 0);
  drawGothicWindow(g, 158, 610, 180, 150, 330, 1);
  drawGothicWindow(g, 700, 655, 150, 140, 380, 2);
  drawGothicWindow(g, 1010, 470, 104, 170, 320, 3);
  drawFloorSlab(g, WX0, SX0 + 1, HALL_Y, 501);
  drawFloorSlab(g, SX1 - 1, WX1, TOP_Y, 502);
  drawStairs(g);
  drawRailing(g);
  drawDoorGlow(g);
  drawDoor(g);
}

function getBg() {
  return kit.getCached('scenes-e/s15/nosferatu-world/v7', WCW * BG_SS, WCH * BG_SS, (g) => {
    g.save();
    g.scale(BG_SS, BG_SS);
    g.translate(-WX0, -WY0);
    drawWorld(g);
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
  // 的标准位置/尺度画剪影（锚点 500,842；轮轴 354/748、650/748；身体中心≈472），恒等变换。
  // m=0 为标准姿态；m=1 为拉长的巨影：只做以地面线 y=842 为锚点的竖向拉伸与横向收窄，
  // 两轮最低点仍精确落在 y=842（只剩骨架自身 bob），不变形位置、不做斜切，绝不悬空。
  // 惊悚变形在 local 3.02 前完全回收，把 3.02 起让给「标准影子＋贴地爬阶」，
  // 也保证 94.5 起的绿色通电叠加逐线重合。
  const m = smoothstep(0.45, 1.80, local) * (1 - smoothstep(2.50, 3.02, local));
  const a = lerp(1, 0.90, m);
  const d = lerp(1, 1.15, m);
  const tx = 500, ty = 842;
  const c = 0;
  const snag = m;

  // 半影（双重错位，柔化边缘）
  for (const [ox, oy, al] of [[-7, -5, 0.08], [8, 5, 0.1], [0, 0, 0.2]]) {
    ctx.save();
    ctx.translate(tx + ox, ty + oy);
    ctx.transform(a, 0, 0, d, 0, 0);
    ctx.translate(-500, -842);
    ctx.fillStyle = 'rgba(6,9,9,' + al + ')';
    for (const p of pelicanSilhouettePaths(pose)) ctx.fill(p);
    for (const p of bikeSilhouettePaths(pose)) ctx.fill(p);
    ctx.restore();
  }

  // 核心黑色剪影（带竖向拉长）
  ctx.save();
  ctx.translate(tx, ty);
  ctx.transform(a, 0, 0, d, 0, 0);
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
    // 舞台卷轴 dx：真实渲染取 env.scrollDx；预览没有卷轴时用本地时间推回同一 dx。
    const hasScroll = env && Number.isFinite(env.scrollDx);
    const dx = hasScroll ? env.scrollDx : SPEED * (3 - local);
    const cam = climbState(dx);
    const bobX = pose.motion.bobX, bobY = pose.motion.bobY;
    // 相机/俯仰只由世界路径决定（不追骨架的蹬踏呼吸）：过框窗口的画面内容因此严格固定，
    // 轮底相对阶面只剩共享骨架自身的 ±1.5px bob（见 verify 报告）。
    const gp = groundPose(cam.xa, cam.s, 0, 0);
    const anchorX = hasScroll ? cam.xa : 500;   // 预览里 pose 未被舞台平移，锚点留在屏幕中心
    ctx.save();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // 世界层：贴地相机把影子脚下的世界点 (xa, Yc) 送到场景点 (xa, 842)。
    // screen = dx + xa = 500，所以影子始终居中。
    ctx.save();
    ctx.translate(anchorX, 842);
    ctx.scale(cam.s, cam.s);
    ctx.translate(-cam.xa, -gp.Yc);
    ctx.drawImage(getBg(), WX0, WY0, WCW, WCH);
    ctx.restore();
    // 影子：绕自身锚点俯仰 −θ，使前后轮底同时压在阶面曲线上（入口/顶层 θ=0 → 标准姿态）。
    ctx.save();
    ctx.translate(anchorX + bobX, 842 + bobY);
    ctx.rotate(-gp.theta);
    ctx.translate(-(anchorX + bobX), -(842 + bobY));
    drawRiderShadow(ctx, pose, local, t);
    ctx.restore();
    drawFilmOverlay(ctx, t);
    ctx.restore();

    // 字幕卡（压在胶片颗粒之上，保持清晰可读）
    drawTitleCard(ctx);
    drawIntertitle(ctx, local);
    drawText(ctx, '※ 本片中，鹈鹕仅以影子出演。', 36, 967, { size: 18, family: 'hei', weight: 'bold', color: 'rgba(234,228,206,0.95)', stroke: 'rgba(5,8,8,0.92)', lineWidth: 5, letterSpacing: 1.2 });
  },
};
