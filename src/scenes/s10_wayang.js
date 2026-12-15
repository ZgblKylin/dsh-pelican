/**
 * s10 爪哇皮影戏 Wayang Kulit（约 1800）
 * 油灯背光的白棉布幕（kelir）、镂空生命之树 Gunungan、两侧雕花皮影配角、
 * 幕底木台与香蕉木栓；主角与单车完全以暗金镂空牛皮剪影重绘。
 * 内部动画以 10fps 量化（beat.quantizeTime），竹制操纵杆与踏板同频顿挫；
 * bar2（本地 2.0–4.0s）加强关节敲击光环与操偶师“cak!”节拍。
 */
import * as kit from '../kit/index.js';
import * as beat from '../beat/timeline.js';
import {
  computePose, bodyPath, headPath, wingPath, tailPath, pouchPath,
  upperBillPath, lowerBillPath, featherPath, spokeSegments,
} from '../rig/index.js';

const { TAU, clamp, lerp, smoothstep, seededRandom, hash01, window01 } = kit;
const { getCached, drawText, withAlpha, traceSmooth, roundRectPath, linearGradient } = kit;

const LEFT = -3500 / 9;
const WIDTH = 16000 / 9;
// 远景（棉布幕/光晕/Gunungan）视差 0.42×，横向出血 ±600
const FAR_F = 0.42, FAR_PAD = 600;
const FAR_LEFT = LEFT - FAR_PAD, FAR_W = WIDTH + FAR_PAD * 2, FAR_RIGHT = FAR_LEFT + FAR_W;
const INK = '#251206';
const INK2 = '#3a1e0c';
const GOLD = '#e8b562';
const GOLD_HI = '#ffe7ad';
const HOLE = '#ffe2a6';

// ---------------------------------------------------------------- 小工具
function rng(seed) { return seededRandom(seed); }
function ellipse(g, x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, TAU); }
function fillEllipse(g, x, y, rx, ry, rot, col) { ellipse(g, x, y, rx, ry, rot); g.fillStyle = col; g.fill(); }
function strokePts(g, pts, w, col) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
}
function smoothStroke(g, pts, w, col, close = false, tension = 0.5) {
  g.beginPath(); traceSmooth(g, pts, close, tension); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
}
function smoothFill(g, pts, col, tension = 0.5) {
  g.beginPath(); traceSmooth(g, pts, true, tension); g.fillStyle = col; g.fill();
}
function spiralPts(cx, cy, r0, r1, turns, dir = 1, rot = 0, steps = 40) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps; const a = rot + dir * u * turns * TAU; const r = lerp(r0, r1, u);
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}
function bez(p0, p1, p2, u) {
  const v = 1 - u;
  return [v * v * p0[0] + 2 * v * u * p1[0] + u * u * p2[0], v * v * p0[1] + 2 * v * u * p1[1] + u * u * p2[1]];
}
function bezTan(p0, p1, p2, u) {
  return [2 * (1 - u) * (p1[0] - p0[0]) + 2 * u * (p2[0] - p1[0]), 2 * (1 - u) * (p1[1] - p0[1]) + 2 * u * (p2[1] - p1[1])];
}

// ---------------------------------------------------------------- 棉布幕布（缓存）
function getCloth() {
  return getCached('s10_cloth_v5_far', FAR_W, 1000, (g, w, h) => {
    g.save(); g.translate(-FAR_LEFT, 0); // 以逻辑坐标作画，铺满 ±600 出血
    g.fillStyle = '#e9c07d'; g.fillRect(FAR_LEFT, 0, FAR_W, h);
    // 油灯中心的暖光与四周暗角（灯芯位置保持原构图 LEFT+510）
    const lx = LEFT + 510, ly = 470;
    const bg = g.createRadialGradient(lx, ly, 30, lx, ly, 1120);
    bg.addColorStop(0, '#fff6d8'); bg.addColorStop(0.18, '#ffedbe'); bg.addColorStop(0.38, '#ffe0a1');
    bg.addColorStop(0.58, '#efc27c'); bg.addColorStop(0.78, '#c18f52'); bg.addColorStop(0.92, '#8b5a2d'); bg.addColorStop(1, '#5c3618');
    g.fillStyle = bg; g.fillRect(FAR_LEFT, 0, FAR_W, h);
    // 灯芯热斑与油灯不匀的明暗层次
    const r = seededRandom(1800);
    for (let i = 0; i < 16; i++) {
      const x = LEFT + 140 + r() * 1500, y = 120 + r() * 760;
      const rad = 130 + r() * 240;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      const warm = r() > 0.4;
      gr.addColorStop(0, warm ? 'rgba(255,244,205,0.20)' : 'rgba(122,70,26,0.13)');
      gr.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // 两侧出血区的灯斑（确定性补画）
    for (let i = 0; i < 22; i++) {
      const x = FAR_LEFT + 40 + r() * (FAR_W - 80), y = 100 + r() * 800;
      const rad = 150 + r() * 260;
      if (x > LEFT + 20 && x < LEFT + WIDTH + 20) continue;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, r() > 0.5 ? 'rgba(255,244,205,0.10)' : 'rgba(122,70,26,0.10)');
      gr.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // 棉布经纬织纹：细密的横竖线 + 偶发粗节
    g.save();
    g.lineWidth = 1;
    for (let y = 0; y < h; y += 3) {
      const a = 0.018 + 0.035 * r();
      g.strokeStyle = 'rgba(96,58,20,' + a.toFixed(3) + ')';
      g.beginPath(); g.moveTo(FAR_LEFT, y + 0.5); g.lineTo(FAR_LEFT + FAR_W, y + 0.5); g.stroke();
    }
    for (let x = FAR_LEFT; x < FAR_RIGHT; x += 3.2) {
      const a = 0.012 + 0.028 * r();
      g.strokeStyle = 'rgba(96,58,20,' + a.toFixed(3) + ')';
      g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke();
    }
    for (let i = 0; i < 4500; i++) {
      const x = FAR_LEFT + r() * FAR_W, y = r() * h, len = 6 + r() * 32;
      const light = r() > 0.5;
      g.strokeStyle = light ? 'rgba(255,248,225,' + (0.05 + r() * 0.08).toFixed(3) + ')' : 'rgba(90,52,18,' + (0.04 + r() * 0.07).toFixed(3) + ')';
      g.lineWidth = 0.7 + r() * 1.1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y + len * (0.6 + r() * 0.8)); g.stroke();
    }
    // 布的垂坠褶痕：柔和的亮暗带
    for (let i = 0; i < 13; i++) {
      const fx = FAR_LEFT + 80 + i * ((FAR_W - 160) / 12) + r() * 60;
      const fg = g.createLinearGradient(fx - 46, 0, fx + 46, 0);
      fg.addColorStop(0, 'rgba(72,38,10,0)');
      fg.addColorStop(0.42, 'rgba(72,38,10,0.06)');
      fg.addColorStop(0.5, 'rgba(255,242,206,0.08)');
      fg.addColorStop(0.62, 'rgba(255,238,195,0.03)');
      fg.addColorStop(1, 'rgba(72,38,10,0)');
      g.fillStyle = fg;
      g.beginPath(); g.moveTo(fx - 46, 0);
      g.bezierCurveTo(fx - 22 + r() * 44, 300, fx - 50 + r() * 70, 660, fx - 20 + r() * 50, 1000);
      g.lineTo(fx + 40, 1000); g.bezierCurveTo(fx + 30, 660, fx + 40, 300, fx + 52, 0); g.closePath(); g.fill();
    }
    // 细小的棉籽壳斑点
    for (let i = 0; i < 900; i++) {
      const x = FAR_LEFT + r() * FAR_W, y = r() * h;
      g.fillStyle = r() > 0.35 ? 'rgba(103,62,24,' + (0.08 + r() * 0.14).toFixed(3) + ')' : 'rgba(255,246,220,' + (0.1 + r() * 0.22).toFixed(3) + ')';
      g.beginPath(); g.arc(x, y, 0.6 + r() * 1.6, 0, TAU); g.fill();
    }
    g.restore();
    // 四周暖褐暗角
    const vg = g.createRadialGradient(lx - 5, ly, 330, lx - 5, ly, 1120);
    vg.addColorStop(0, 'rgba(26,10,2,0)'); vg.addColorStop(0.55, 'rgba(26,10,2,0.12)');
    vg.addColorStop(0.8, 'rgba(20,8,1,0.42)'); vg.addColorStop(1, 'rgba(12,5,0,0.78)');
    g.fillStyle = vg; g.fillRect(FAR_LEFT, 0, FAR_W, h);
    g.restore();
  });
}

// ---------------------------------------------------------------- 生命之树 Gunungan（缓存）
const GUN_W = 600, GUN_H = 780, GUN_CX = 300;
const GUN_PROF = [[102, 14], [128, 32], [160, 58], [196, 92], [240, 132], [292, 168], [350, 196], [415, 210], [480, 214], [550, 206], [610, 186], [660, 156], [690, 118]];
function gunHw(y) {
  if (y <= GUN_PROF[0][0]) return GUN_PROF[0][1] * Math.max(0, (y - 70) / 32);
  for (let i = 0; i < GUN_PROF.length - 1; i++) {
    const a = GUN_PROF[i], b = GUN_PROF[i + 1];
    if (y <= b[0]) return lerp(a[1], b[1], (y - a[0]) / (b[0] - a[0]));
  }
  return 118;
}
function punchFlower(g, x, y, r, petals = 5, rot = 0) {
  for (let i = 0; i < petals; i++) {
    const a = rot + (i / petals) * TAU;
    ellipse(g, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.42, r * 0.34, a);
    g.fill();
  }
  ellipse(g, x, y, r * 0.24, r * 0.24, 0); g.fill();
}
function punchSpiral(g, cx, cy, r0, r1, turns, dir, rot, w) {
  const pts = spiralPts(cx, cy, r0, r1, turns, dir, rot, 36);
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.lineWidth = w; g.lineCap = 'round'; g.stroke();
}
function punchBird(g, x, y, s, dir) {
  g.save(); g.translate(x, y); g.scale(dir * s, s);
  ellipse(g, 0, 0, 17, 7, -0.16); g.fill();
  ellipse(g, 14, -6, 5.5, 5.5, 0); g.fill();
  g.beginPath(); g.moveTo(18, -8); g.lineTo(32, -5); g.lineTo(18, -2); g.closePath(); g.fill();
  ellipse(g, -3, -5, 10, 4, -0.55); g.fill();
  for (let i = 0; i < 3; i++) {
    g.beginPath(); g.moveTo(-12, 0); g.lineTo(-30, -8 + i * 6); g.lineWidth = 3.6; g.lineCap = 'round'; g.stroke();
  }
  g.restore();
}

function getGunungan() {
  return getCached('s10_gunungan_v4', GUN_W, GUN_H, (g) => {
    const cx = GUN_CX;
    const right = GUN_PROF.map(([y, hw]) => [cx + hw, y]);
    const pts = [[cx, 70], ...right, [cx, 704], ...right.slice().reverse().map(([x, y]) => [cx - (x - cx), y])];
    const leaf = new Path2D(); traceSmooth(leaf, pts, true, 0.5);
    const ped = [[cx - 122, 682], [cx + 122, 682], [cx + 102, 706], [cx + 84, 720], [cx + 66, 726], [cx + 70, 744], [cx + 96, 752], [cx + 58, 764], [cx - 58, 764], [cx - 96, 752], [cx - 70, 744], [cx - 66, 726], [cx - 84, 720], [cx - 102, 706]];
    const pedPath = new Path2D(); traceSmooth(pedPath, ped, true, 0.35);
    const lg = g.createLinearGradient(0, 70, 0, 770);
    lg.addColorStop(0, '#5d3814'); lg.addColorStop(0.4, '#7d4b1c'); lg.addColorStop(0.75, '#633712'); lg.addColorStop(1, '#3e210b');
    g.fillStyle = lg; g.fill(leaf); g.fill(pedPath);
    g.save(); g.clip(leaf);
    const sh = g.createRadialGradient(cx, 470, 30, cx, 470, 390);
    sh.addColorStop(0, 'rgba(255,214,130,0.24)'); sh.addColorStop(0.55, 'rgba(255,190,100,0.05)'); sh.addColorStop(1, 'rgba(16,6,1,0.45)');
    g.fillStyle = sh; g.fillRect(0, 60, GUN_W, 660);
    g.restore();

    // ---------- 镂空雕刻（destination-out）----------
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.strokeStyle = '#000';
    // 中央生命树干：交替的叶形孔与圆点
    for (let y = 642; y >= 250; y -= 22) {
      const k = Math.round((642 - y) / 22);
      const off = k % 2 ? 5 : -5;
      ellipse(g, cx + off, y, 4.2, 9.2, 0); g.fill();
      if (k % 2 === 0) { ellipse(g, cx - off * 1.6, y + 9, 2.3, 2.3, 0); g.fill(); }
    }
    // 中央宝门（gapura）叶形大孔
    smoothFill(g, [[cx, 486], [cx + 22, 520], [cx + 20, 576], [cx + 9, 598], [cx, 606], [cx - 9, 598], [cx - 20, 576], [cx - 22, 520]], '#000', 0.45);
    // 枝桠：两侧成对的卷枝与叶孔
    for (let k = 0; k < 7; k++) {
      const y0 = 640 - k * 48;
      for (const s of [-1, 1]) {
        const out = Math.max(0, gunHw(y0 - 48) - 26);
        if (out < 16) continue;
        const p0 = [cx + s * 8, y0], p1 = [cx + s * out * 0.52, y0 + 2], p2 = [cx + s * out, y0 - 50];
        g.beginPath(); g.moveTo(p0[0], p0[1]); g.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]); g.lineWidth = 4.6; g.stroke();
        for (const u of [0.38, 0.66, 0.9]) {
          const B = bez(p0, p1, p2, u); const T = bezTan(p0, p1, p2, u);
          const ang = Math.atan2(T[1], T[0]);
          ellipse(g, B[0], B[1] - 7, 11.5, 4.6, ang - 0.55 * s); g.fill();
          ellipse(g, B[0] + s * 3, B[1] + 8, 2.6, 2.6, 0); g.fill();
        }
        // 枝头卷须
        punchSpiral(g, cx + s * (out - 8), y0 - 62, 2, 10, 0.9, s, s > 0 ? 0.6 : Math.PI - 0.6, 3.8);
      }
    }
    // 边缘珠饰：两圈
    for (let y = 112; y <= 666; y += 20) {
      const hw = gunHw(y);
      if (hw < 26) continue;
      for (const s of [-1, 1]) {
        ellipse(g, cx + s * (hw - 11), y, 4.2, 4.2, 0); g.fill();
        ellipse(g, cx + s * (hw - 22), y + 10, 1.9, 1.9, 0); g.fill();
      }
    }
    // 花团：五瓣花
    for (const s of [-1, 1]) {
      punchFlower(g, cx + s * 118, 592, 22, 6, 0.3);
      punchFlower(g, cx + s * 138, 420, 17, 5, 0.9);
      punchFlower(g, cx + s * 70, 300, 14, 5, 0.2);
      punchFlower(g, cx + s * 34, 222, 9, 5, 0.5);
    }
    // 云卷（底部两侧）
    for (const s of [-1, 1]) {
      punchSpiral(g, cx + s * 108, 652, 3, 24, 1.25, s, s > 0 ? 0.2 : Math.PI - 0.2, 5.2);
      punchSpiral(g, cx + s * 150, 634, 2, 14, 1.1, -s, s > 0 ? 1.4 : Math.PI - 1.4, 4.2);
      punchSpiral(g, cx + s * 76, 608, 2, 14, 1.1, s, s > 0 ? 2.6 : Math.PI - 2.6, 4.2);
    }
    // 鸟：树枝上的两只神鸟
    punchBird(g, cx - 96, 356, 1.05, 1);
    punchBird(g, cx + 96, 356, 1.05, -1);
    // 底部流苏孔
    for (let x = -88; x <= 88; x += 16) { ellipse(g, cx + x, 742, 3.2, 5.4, 0); g.fill(); }
    for (let x = -42; x <= 42; x += 14) { ellipse(g, cx + x, 758, 2.4, 3.2, 0); g.fill(); }
    g.restore();

    // ---------- 暗金勾边与顶饰 ----------
    g.save();
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(244,203,128,0.78)'; g.lineWidth = 2.4; g.stroke(leaf);
    g.strokeStyle = 'rgba(244,203,128,0.55)'; g.lineWidth = 1.8; g.stroke(pedPath);
    g.strokeStyle = 'rgba(255,227,160,0.35)'; g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(cx, 128); g.lineTo(cx, 446); g.stroke();
    // 顶部 finial（生命树火焰宝顶）
    g.fillStyle = '#7d4b1c'; g.strokeStyle = '#f3cb80'; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(cx, 74); g.bezierCurveTo(cx - 16, 58, cx - 8, 46, cx, 30); g.bezierCurveTo(cx + 10, 46, cx + 16, 60, cx, 74); g.closePath(); g.fill(); g.stroke();
    ellipse(g, cx, 56, 7, 7, 0); g.stroke();
    punchSpiral(g, cx - 28, 72, 2, 15, 0.8, -1, -0.2, 3.4);
    punchSpiral(g, cx + 28, 72, 2, 15, 0.8, 1, Math.PI + 0.2, 3.4);
    g.restore();
  });
}

// ---------------------------------------------------------------- 配角皮影（缓存）
function figRods(g, list) {
  g.save(); g.lineCap = 'round';
  for (const [x1, y1, x2, y2] of list) {
    g.strokeStyle = 'rgba(210,160,88,0.5)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.strokeStyle = 'rgba(255,225,165,0.35)'; g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(x1 - 0.5, y1); g.lineTo(x2 - 0.5, y2); g.stroke();
  }
  g.restore();
}
function figPunchDot(g, x, y, r) { ellipse(g, x, y, r, r, 0); g.fill(); }
function figFlower(g, x, y, r, petals = 5, rot = 0) { punchFlower(g, x, y, r, petals, rot); }
function figPupil(g, x, y, r) { ellipse(g, x, y, r, r, 0); g.fillStyle = '#1c0d04'; g.fill(); }
function figRim(g, pts, alpha = 0.6, width = 1.5, tension = 0.5) {
  g.save(); g.strokeStyle = 'rgba(236,188,108,' + alpha + ')'; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); traceSmooth(g, pts, true, tension); g.stroke(); g.restore();
}

function drawPrince(g) {
  const D = '#2a1407';
  figRods(g, [[4, -260, 12, 12], [94, -332, 130, 16]]);
  // 沙笼（sarong）
  smoothFill(g, [[-20, -214], [22, -214], [34, -180], [30, -120], [30, -48], [38, -14], [16, -4], [-6, -8], [-20, -24], [-28, -70], [-26, -130], [-24, -180]], D, 0.4);
  // 脚
  smoothFill(g, [[12, -10], [30, -14], [54, -6], [55, 0], [30, 2], [12, 0]], D, 0.4);
  smoothFill(g, [[-12, -10], [6, -12], [26, -4], [24, 2], [0, 2], [-14, -2]], D, 0.4);
  // 后臂（垂在身后）
  strokePts(g, [[-18, -342], [-42, -304]], 12, D);
  strokePts(g, [[-42, -304], [-34, -252]], 11, D);
  ellipse(g, -34, -246, 8, 6, 0.3); g.fillStyle = D; g.fill();
  // 躯干
  smoothFill(g, [[-20, -214], [-16, -240], [-22, -275], [-26, -318], [-18, -352], [10, -360], [24, -340], [26, -308], [16, -270], [22, -226], [20, -210], [-8, -204]], D, 0.5);
  // 脖颈
  smoothFill(g, [[-8, -352], [-7, -384], [9, -388], [15, -358]], D, 0.4);
  // 头（侧面朝右）
  smoothFill(g, [[-22, -410], [-24, -432], [-12, -449], [4, -452], [16, -444], [18, -434], [34, -418], [38, -412], [22, -408], [23, -402], [16, -398], [16, -388], [4, -384], [-10, -390], [-16, -402], [-22, -408]], D, 0.48);
  // 后发髻
  fillEllipse(g, -24, -428, 14, 15, 0.1, D);
  // 王冠（mahkota）
  smoothFill(g, [[-18, -440], [-26, -462], [-10, -476], [-22, -500], [-2, -492], [2, -522], [12, -494], [28, -504], [24, -476], [34, -464], [22, -446], [10, -452]], D, 0.32);
  // garuda mungkur 后翎
  smoothFill(g, [[-18, -444], [-42, -456], [-58, -474], [-48, -486], [-60, -500], [-46, -504], [-42, -486], [-28, -470], [-12, -456]], D, 0.35);
  // 前臂：肩 → 肘 → 腕 → 点指手势
  strokePts(g, [[20, -342], [52, -298]], 12, D);
  strokePts(g, [[52, -298], [86, -328]], 10, D);
  fillEllipse(g, 96, -334, 11, 8, -0.35, D);
  strokePts(g, [[103, -337], [127, -332]], 4.6, D);
  strokePts(g, [[99, -330], [106, -320]], 4, D);
  // shoulder epaulet 卷翅
  smoothStroke(g, [[10, -346], [22, -364], [38, -356], [36, -342]], 5.5, D);

  // ---------- 镂空 ----------
  g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.strokeStyle = '#000';
  // 王冠孔
  ellipse(g, 6, -478, 4, 8, 0.08); g.fill();
  for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.45; ellipse(g, 4 + Math.cos(a) * 26, -478 + Math.sin(a) * 26, 2.3, 2.3, 0); g.fill(); }
  ellipse(g, -36, -478, 3.2, 6.5, -0.5); g.fill();
  // 眼孔（杏仁形）+ 眉线
  ellipse(g, 8, -426, 7.2, 3.2, -0.16); g.fill();
  smoothStroke(g, [[-2, -435], [8, -439], [18, -433]], 2, '#000');
  // 耳饰花
  figFlower(g, -8, -407, 8.5, 5, 0.3);
  // 发髻螺旋
  punchSpiral(g, -24, -427, 2, 11, 0.95, 1, 0.4, 3);
  // 颈链
  for (const yy of [-360, -368]) { smoothStroke(g, [[-8, yy], [2, yy + 4], [12, yy - 1]], 2.2, '#000'); }
  // 胸饰
  figFlower(g, 0, -302, 12, 4, 0.78);
  figPunchDot(g, 0, -270, 2.6); figPunchDot(g, 0, -252, 2.2);
  // 腰带
  for (let x = -14; x <= 16; x += 7) figPunchDot(g, x, -236, 2.2);
  // 沙笼花纹：三列点阵 + 菱形
  for (let i = 0; i < 8; i++) {
    const y = -192 + i * 20;
    for (let j = 0; j < 3; j++) { ellipse(g, -12 + j * 17 + (i % 2 ? 5 : 0), y, 2.1, 2.1, 0); g.fill(); }
  }
  for (const [dx, dy] of [[10, -148], [2, -76]]) { smoothFill(g, [[dx, dy - 11], [dx + 7, dy], [dx, dy + 11], [dx - 7, dy]], '#000', 0.1); }
  for (let x = -20; x <= 28; x += 8) figPunchDot(g, x, -26, 2);
  // 臂钏孔
  for (let i = 0; i < 3; i++) { figFlower(g, 52 + i * 14 - 12, -298 + i * 8, 0, 1); }
  figPunchDot(g, 34, -323, 2.2); figPunchDot(g, 60, -312, 2.2); figPunchDot(g, 74, -321, 2.2);
  // 后臂点
  figPunchDot(g, -34, -280, 2.1); figPunchDot(g, -39, -268, 1.8);
  g.restore();

  // ---------- 暗金细节 ----------
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(236,188,108,0.62)'; g.lineWidth = 1.7;
  g.beginPath(); traceSmooth(g, [[-22, -410], [-24, -432], [-12, -449], [4, -452], [16, -444], [18, -434], [34, -418]], false, 0.48); g.stroke();
  g.beginPath(); traceSmooth(g, [[-18, -440], [-26, -462], [-10, -476], [-22, -500], [2, -522], [28, -504], [34, -464], [22, -446]], false, 0.32); g.stroke();
  g.strokeStyle = 'rgba(232,181,98,0.8)'; g.lineWidth = 3.4;
  g.beginPath(); g.moveTo(22, -350); g.quadraticCurveTo(50, -310, 54, -296); g.stroke();
  g.beginPath(); g.moveTo(58, -296); g.quadraticCurveTo(74, -306, 86, -326); g.stroke();
  g.strokeStyle = 'rgba(232,181,98,0.7)'; g.lineWidth = 4.5;
  g.beginPath(); g.moveTo(-20, -238); g.lineTo(20, -238); g.stroke();
  g.beginPath(); g.moveTo(-15, -362); g.quadraticCurveTo(0, -352, 18, -360); g.stroke();
  // 手镯
  ellipse(g, 82, -324, 5, 7, 0.8); g.strokeStyle = 'rgba(255,225,160,0.8)'; g.lineWidth = 1.6; g.stroke();
  // 眉与瞳
  g.strokeStyle = 'rgba(255,215,140,0.85)'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(0, -432); g.quadraticCurveTo(8, -436, 17, -431); g.stroke();
  g.fillStyle = '#1a0b03'; ellipse(g, 9, -426, 2.3, 2.7, 0); g.fill();
  g.restore();
}

function drawOgre(g) {
  const D = '#2a1407';
  figRods(g, [[2, -150, 10, 12], [98, -290, 140, 16]]);
  // 腿与脚
  strokePts(g, [[-40, -116], [-36, -16]], 34, D);
  strokePts(g, [[22, -116], [28, -16]], 32, D);
  smoothFill(g, [[-58, -8], [-28, -14], [-8, -2], [-16, 5], [-66, 5]], D, 0.4);
  smoothFill(g, [[8, -8], [42, -14], [72, -2], [64, 5], [8, 5]], D, 0.4);
  // 大肚与胸
  fillEllipse(g, 0, -166, 74, 66, 0, D);
  smoothFill(g, [[-62, -210], [-74, -240], [-42, -274], [0, -286], [48, -274], [74, -242], [62, -214], [30, -196], [-30, -196]], D, 0.5);
  fillEllipse(g, -62, -244, 20, 20, 0, D);
  fillEllipse(g, 62, -246, 22, 22, 0, D);
  // 头
  smoothFill(g, [[-34, -304], [-30, -338], [-6, -356], [24, -358], [50, -344], [64, -316], [60, -288], [42, -266], [12, -258], [-12, -270], [-28, -288]], D, 0.48);
  // 耳朵
  fillEllipse(g, -30, -304, 13, 17, -0.25, D);
  // 头发火焰
  smoothFill(g, [[-30, -342], [-48, -374], [-22, -364], [-20, -402], [-2, -368], [8, -410], [20, -374], [40, -402], [40, -372], [62, -386], [52, -342], [30, -344]], D, 0.3);
  // 大鼻球
  fillEllipse(g, 60, -294, 14, 15, 0, D);
  // 后臂叉腰
  strokePts(g, [[-62, -244], [-94, -202]], 24, D);
  strokePts(g, [[-94, -202], [-58, -172]], 22, D);
  fillEllipse(g, -50, -164, 15, 14, 0, D);
  for (let i = 0; i < 3; i++) strokePts(g, [[-50, -156], [-46 + i * 9, -140]], 6.5, D);
  // 前臂高举（朝鹈鹕）
  strokePts(g, [[64, -248], [98, -278]], 25, D);
  strokePts(g, [[98, -278], [108, -328]], 21, D);
  fillEllipse(g, 112, -340, 16, 15, 0, D);
  const fing = [[123, -364], [112, -370], [100, -364], [92, -352]];
  for (let i = 0; i < fing.length; i++) strokePts(g, [[108 + i * 2, -346], fing[i]], 7, D);

  // ---------- 镂空 ----------
  g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.strokeStyle = '#000';
  // 大眼与瞳孔（后补）
  ellipse(g, 25, -315, 12, 12.5, 0); g.fill();
  ellipse(g, 52, -316, 9, 9.5, 0); g.fill();
  figPunchDot(g, 61, -292, 3.2);
  ellipse(g, -30, -304, 7, 10, -0.25); g.fill();
  // 嘴裂
  smoothStroke(g, [[14, -280], [36, -270], [66, -280]], 7.5, '#000');
  // 头发孔
  for (const [x, y] of [[-28, -366], [-6, -378], [10, -384], [28, -374], [46, -368], [-38, -356], [12, -352], [36, -350]]) figPunchDot(g, x, y, 2.4);
  // 肚皮：kawung 四瓣大花 + 点环 + 卷纹
  punchFlower(g, 0, -166, 30, 4, 0.78);
  for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; figPunchDot(g, Math.cos(a) * 56, -166 + Math.sin(a) * 48, 2.6); }
  punchSpiral(g, -38, -146, 2, 14, 1.0, 1, 0.3, 3.4);
  punchSpiral(g, 38, -148, 2, 14, 1.0, -1, Math.PI - 0.3, 3.4);
  // 胸饰
  figFlower(g, 0, -238, 15, 5, 0.2);
  for (let i = 0; i < 5; i++) { const x = -32 + i * 16; figPunchDot(g, x, -206, 2.3); figPunchDot(g, x, -262, 2); }
  // 腰带与沙笼点阵
  for (let x = -50; x <= 50; x += 12) figPunchDot(g, x, -120, 2.5);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) figPunchDot(g, -36 + j * 14 + (i % 2) * 6, -104 + i * 13, 2);
  // 臂钏孔
  for (let i = 0; i < 3; i++) { figPunchDot(g, 78 + i * 5, -268 - i * 12, 2.2); figPunchDot(g, -76 - i * 4, -216 + i * 8, 2.1); }
  g.restore();

  // ---------- 暗金与獠牙 ----------
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  // 眼白高光（布色）已在孔里；画瞳孔
  figPupil(g, 27, -314, 4.8); figPupil(g, 53, -316, 3.8);
  g.fillStyle = '#ffe7b0'; g.beginPath(); g.moveTo(28, -283); g.lineTo(25, -260); g.lineTo(37, -276); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(50, -282); g.lineTo(49, -260); g.lineTo(59, -277); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(14, -279); g.lineTo(12, -268); g.lineTo(20, -276); g.closePath(); g.fill();
  // 金眉与胡须卷
  g.strokeStyle = 'rgba(255,215,140,0.85)'; g.lineWidth = 2.6;
  g.beginPath(); g.moveTo(10, -331); g.quadraticCurveTo(26, -342, 42, -326); g.stroke();
  g.beginPath(); g.moveTo(42, -328); g.quadraticCurveTo(58, -338, 68, -322); g.stroke();
  g.strokeStyle = 'rgba(232,181,98,0.8)'; g.lineWidth = 2.6;
  g.beginPath(); g.moveTo(48, -278); g.quadraticCurveTo(74, -270, 74, -292); g.stroke();
  g.beginPath(); g.moveTo(20, -270); g.quadraticCurveTo(8, -258, -4, -270); g.stroke();
  // 轮廓金线
  g.strokeStyle = 'rgba(236,188,108,0.55)'; g.lineWidth = 1.8;
  g.beginPath(); traceSmooth(g, [[-34, -304], [-30, -338], [-6, -356], [24, -358], [50, -344], [64, -316], [60, -288]], false, 0.48); g.stroke();
  g.beginPath(); traceSmooth(g, [[-40, -116], [-36, -20]], false); g.stroke();
  g.beginPath(); traceSmooth(g, [[22, -116], [28, -20]], false); g.stroke();
  // 手镯与臂环
  g.strokeStyle = 'rgba(255,220,150,0.85)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(88, -270); g.lineTo(105, -292); g.stroke();
  g.beginPath(); g.moveTo(100, -326); g.lineTo(116, -332); g.stroke();
  g.beginPath(); g.moveTo(-80, -220); g.lineTo(-70, -232); g.stroke();
  g.restore();
}

function drawClown(g) {
  const D = '#2a1407';
  figRods(g, [[0, -120, 8, 12]]);
  // 短腿
  strokePts(g, [[-24, -56], [-26, -12]], 22, D);
  strokePts(g, [[22, -56], [26, -12]], 22, D);
  fillEllipse(g, -26, -5, 22, 8, 0, D); fillEllipse(g, 40, -5, 22, 8, 0, D);
  // 圆滚滚的身体
  fillEllipse(g, 0, -128, 68, 92, 0, D);
  // 手臂：一臂前伸，一臂后垂
  strokePts(g, [[50, -184], [80, -158]], 20, D);
  strokePts(g, [[80, -158], [100, -182]], 17, D);
  fillEllipse(g, 104, -190, 12, 11, 0, D);
  strokePts(g, [[-50, -190], [-80, -156]], 20, D);
  strokePts(g, [[-80, -156], [-68, -118]], 17, D);
  fillEllipse(g, -66, -110, 11, 10, 0, D);
  // 头与发髻
  fillEllipse(g, 6, -256, 46, 44, 0, D);
  fillEllipse(g, 10, -304, 17, 15, 0, D);
  smoothFill(g, [[-8, -314], [-4, -332], [12, -326], [20, -312]], D, 0.5);
  // 小鼻
  fillEllipse(g, 42, -250, 10, 10, 0, D);

  g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.strokeStyle = '#000';
  ellipse(g, 22, -264, 7.5, 3.4, -0.14); g.fill();
  smoothStroke(g, [[14, -238], [28, -230], [44, -236]], 3.6, '#000');
  smoothStroke(g, [[0, -252], [14, -262], [20, -246]], 2, '#000'); // 笑纹
  // 发髻螺旋 + 头巾孔
  punchSpiral(g, 10, -304, 2, 10, 0.9, 1, 0.3, 3);
  for (let i = 0; i < 7; i++) { const a = -2.7 + i * 0.3; figPunchDot(g, 6 + Math.cos(a) * 34, -256 + Math.sin(a) * 32, 2.4); }
  // 肚皮大花
  punchFlower(g, 0, -130, 30, 5, 0.2);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; figPunchDot(g, Math.cos(a) * 48, -128 + Math.sin(a) * 68, 2.5); }
  punchSpiral(g, -22, -88, 2, 14, 0.9, 1, 0.2, 3.4);
  punchSpiral(g, 22, -88, 2, 14, 0.9, -1, Math.PI - 0.2, 3.4);
  // 腰带
  for (let x = -40; x <= 40; x += 11) figPunchDot(g, x, -60, 2.4);
  g.restore();

  g.save();
  figPupil(g, 22, -264, 2.8);
  g.strokeStyle = 'rgba(255,215,140,0.85)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(10, -272); g.quadraticCurveTo(22, -277, 34, -268); g.stroke();
  g.strokeStyle = 'rgba(236,188,108,0.55)'; g.lineWidth = 1.7;
  g.beginPath(); g.ellipse(6, -256, 46, 44, 0, 3.5, 5.2); g.stroke();
  g.beginPath(); g.moveTo(48, -190); g.lineTo(56, -180); g.stroke();
  g.beginPath(); g.moveTo(94, -184); g.lineTo(102, -194); g.stroke();
  g.restore();
}

function getFigure(kind) {
  return getCached('s10_figure_' + kind + '_v4', 340, 640, (g) => {
    g.save(); g.translate(170, 606);
    if (kind === 'prince') drawPrince(g);
    else if (kind === 'ogre') drawOgre(g);
    else drawClown(g);
    g.restore();
  });
}

// ---------------------------------------------------------------- 顶幔与底部木台（缓存）
function getValance() {
  return getCached('s10_valance_v3', 1778, 62, (g, w) => {
    // 顶部深色木梁
    const lg = g.createLinearGradient(0, 0, 0, 18);
    lg.addColorStop(0, '#2a1407'); lg.addColorStop(0.6, '#4b2810'); lg.addColorStop(1, '#1e0d04');
    g.fillStyle = lg; g.fillRect(0, 0, w, 18);
    g.fillStyle = 'rgba(232,181,98,0.75)'; g.fillRect(0, 17, w, 1.6);
    g.fillStyle = 'rgba(255,231,170,0.35)'; g.fillRect(0, 4, w, 1.1);
    // 连续扇贝垂幔
    const step = 44, depth = 24;
    g.fillStyle = '#3c200d'; g.beginPath(); g.moveTo(0, 18);
    for (let x = 0; x < w; x += step) { g.quadraticCurveTo(x + step / 2, 18 + depth * 1.55, x + step, 18); }
    g.lineTo(w, 18); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(240,196,120,0.8)'; g.lineWidth = 1.6; g.beginPath();
    for (let x = 0; x < w; x += step) { g.moveTo(x, 18); g.quadraticCurveTo(x + step / 2, 18 + depth * 1.55, x + step, 18); }
    g.stroke();
    // 每片垂幔的透光小孔与卷草
    g.fillStyle = '#ffe2a6';
    for (let x = 0; x < w; x += step) {
      ellipse(g, x + step / 2, 28, 4.6, 5.6, 0); g.fill();
      ellipse(g, x + 9, 23, 1.6, 1.6, 0); g.fill();
      ellipse(g, x + step - 9, 23, 1.6, 1.6, 0); g.fill();
    }
    // 木梁金钉
    g.fillStyle = 'rgba(255,220,150,0.8)';
    for (let x = 22; x < w; x += 88) { ellipse(g, x, 10, 3, 3, 0); g.fill(); }
  });
}

function getBeam() {
  return getCached('s10_beam_v4', 1778, 132, (g, w, h) => {
    const r = seededRandom(4410);
    const lg = g.createLinearGradient(0, 0, 0, h);
    lg.addColorStop(0, '#3d200c'); lg.addColorStop(0.22, '#2d1507'); lg.addColorStop(0.6, '#241005'); lg.addColorStop(1, '#120702');
    g.fillStyle = lg; g.fillRect(0, 0, w, h);
    // 顶部圆润木棱与高光
    g.fillStyle = 'rgba(240,196,120,0.85)'; g.fillRect(0, 6, w, 2);
    g.fillStyle = 'rgba(255,235,190,0.35)'; g.fillRect(0, 12, w, 1.2);
    g.fillStyle = 'rgba(10,4,1,0.55)'; g.fillRect(0, 20, w, 3);
    // 木纹
    for (let i = 0; i < 90; i++) {
      const y = 24 + r() * (h - 34);
      g.strokeStyle = r() > 0.5 ? 'rgba(110,62,26,' + (0.12 + r() * 0.2).toFixed(3) + ')' : 'rgba(8,3,1,' + (0.14 + r() * 0.22).toFixed(3) + ')';
      g.lineWidth = 0.8 + r() * 1.8;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= w; x += 80) g.lineTo(x, y + Math.sin(x * 0.012 + i) * 2.4 + (r() - 0.5) * 2.2);
      g.stroke();
    }
    // 上缘连续雕花（kawung 四瓣花 + 菱形 + 珠点）
    for (let x = 30; x < w; x += 56) {
      const cy = 43;
      g.save(); g.translate(x, cy);
      g.strokeStyle = 'rgba(232,181,98,0.82)'; g.lineWidth = 2;
      for (let k = 0; k < 4; k++) { g.save(); g.rotate(Math.PI / 4 + k * Math.PI / 2); ellipse(g, 0, 13, 7.5, 12, 0); g.stroke(); g.restore(); }
      ellipse(g, 0, 0, 4, 4, 0); g.fillStyle = 'rgba(255,227,160,0.92)'; g.fill();
      ellipse(g, 28, 0, 2.1, 2.1, 0); g.fill();
      // 两侧小卷草
      g.strokeStyle = 'rgba(200,148,74,0.6)'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(-19, 0, 5, 0.4, 4.2); g.stroke();
      g.beginPath(); g.arc(19, 0, 5, 5.2, 9.0); g.stroke();
      g.restore();
    }
    g.fillStyle = 'rgba(232,181,98,0.5)'; g.fillRect(0, 66, w, 1.5);
    // 下层：波状 "parang" 刻线
    g.save(); g.globalAlpha = 0.5; g.strokeStyle = '#b98846'; g.lineWidth = 2.4;
    for (let x = -40; x < w + 40; x += 38) {
      g.beginPath(); g.moveTo(x, 122); g.quadraticCurveTo(x + 16, 94, x + 36, 70); g.stroke();
      g.beginPath(); g.moveTo(x + 14, 124); g.quadraticCurveTo(x + 28, 100, x + 46, 80); g.stroke();
    }
    g.restore();
    // 底部暗渐变
    const dg = g.createLinearGradient(0, 70, 0, h);
    dg.addColorStop(0, 'rgba(8,3,1,0)'); dg.addColorStop(1, 'rgba(6,2,0,0.85)');
    g.fillStyle = dg; g.fillRect(0, 70, w, h - 70);
  });
}

// ---------------------------------------------------------------- 主体：鹈鹕与单车（动态）
function leatherGrad(ctx) {
  const lg = ctx.createLinearGradient(320, 220, 720, 880);
  lg.addColorStop(0, '#3c200c'); lg.addColorStop(0.45, '#281307'); lg.addColorStop(1, '#1c0c04');
  return lg;
}
function rim(ctx, path, w, a) {
  ctx.save(); ctx.strokeStyle = 'rgba(255,212,132,' + a + ')'; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(path); ctx.restore();
}
function goldStroke(ctx, pts, w, a, closed = false, tension = 0.5) {
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, pts, closed, tension); ctx.strokeStyle = 'rgba(255,214,140,' + a + ')'; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); ctx.restore();
}
function holeDot(c, x, y, r, a = 0.95) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = 'rgba(255,226,164,' + a + ')'; c.fill(); }
function holeEllipse(c, x, y, rx, ry, rot, a = 0.95) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fillStyle = 'rgba(255,226,164,' + a + ')'; c.fill(); }
function holeStroke(c, pts, w, a = 0.9) {
  c.save(); c.beginPath(); traceSmooth(c, pts, false, 0.5); c.strokeStyle = 'rgba(255,224,158,' + a + ')'; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); c.restore();
}
function spiralHole(c, cx, cy, r0, r1, turns, dir, rot, w, a = 0.85) {
  holeStroke(c, spiralPts(cx, cy, r0, r1, turns, dir, rot, 28), w, a);
}
function petalFlower(c, x, y, r, petals, rot, a = 0.9) {
  for (let i = 0; i < petals; i++) {
    const ang = rot + (i / petals) * TAU;
    holeEllipse(c, x + Math.cos(ang) * r * 0.62, y + Math.sin(ang) * r * 0.62, r * 0.42, r * 0.32, ang, a);
  }
  holeDot(c, x, y, r * 0.24, a);
}

function drawSpokeWheel(ctx, pose, which, tq, isFar) {
  const w = pose.wheels[which];
  const hub = w.hub, r = w.r, rimR = w.rimR, angle = w.angle;
  // 皮革外胎（环）
  ctx.beginPath(); ctx.arc(hub.x, hub.y, r, 0, TAU); ctx.arc(hub.x, hub.y, rimR - 2, 0, TAU, true);
  ctx.fillStyle = isFar ? '#1b0c05' : leatherGrad(ctx); ctx.fill();
  // 金边
  ctx.save(); ctx.strokeStyle = 'rgba(255,214,140,0.85)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(hub.x, hub.y, r + 0.6, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(232,181,98,0.6)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(hub.x, hub.y, rimR - 4, 0, TAU); ctx.stroke(); ctx.restore();
  // 轮辋透光小孔（随轮旋转）——皮影卡顿的关键视觉
  for (let i = 0; i < 16; i++) {
    const a = angle + (i / 16) * TAU;
    const rr = rimR - 12;
    holeEllipse(ctx, hub.x + Math.cos(a) * rr, hub.y + Math.sin(a) * rr, 4.2, 2.2, a + Math.PI / 2, 0.86);
  }
  // 辐条：12 根皮革条 + 金线
  const n = 12;
  ctx.save(); ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const a = angle + (i / n) * TAU;
    const sx = hub.x + Math.cos(a + 0.14) * 9, sy = hub.y + Math.sin(a + 0.14) * 9;
    const ex = hub.x + Math.cos(a) * (rimR - 8), ey = hub.y + Math.sin(a) * (rimR - 8);
    ctx.strokeStyle = '#1b0b04'; ctx.lineWidth = 4.6; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,192,112,0.7)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(sx + 1, sy); ctx.lineTo(ex + 1, ey); ctx.stroke();
    // 辐条上的小水滴孔
    const mx = hub.x + Math.cos(a) * (rimR - 34), my = hub.y + Math.sin(a) * (rimR - 34);
    holeEllipse(ctx, mx, my, 5, 2.2, a, 0.82);
  }
  ctx.restore();
  // 花鼓：金环 + 花形孔
  fillEllipse(ctx, hub.x, hub.y, 12, 12, 0, '#1b0b04');
  ctx.save(); ctx.strokeStyle = 'rgba(255,214,140,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hub.x, hub.y, 12.5, 0, TAU); ctx.stroke(); ctx.restore();
  petalFlower(ctx, hub.x, hub.y, 8.5, 5, angle, 0.92);
  // 反光片：小铜锣
  const ra = angle + 0.55;
  const gx = hub.x + Math.cos(ra) * (rimR - 30), gy = hub.y + Math.sin(ra) * (rimR - 30);
  holeEllipse(ctx, gx, gy, 6, 4.2, ra, 0.96);
  ctx.save(); ctx.strokeStyle = 'rgba(255,214,140,0.8)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(gx, gy, 6.4, 0, TAU); ctx.stroke(); ctx.restore();
}

function drawRod(ctx, x1, y1, x2, y2, opts) {
  const { width = 4.2, alpha = 1, glow = 0 } = opts || {};
  ctx.save(); ctx.globalAlpha *= alpha; ctx.lineCap = 'round';
  if (glow > 0) { ctx.shadowColor = 'rgba(255,223,150,' + (0.9 * glow) + ')'; ctx.shadowBlur = 14 * glow; }
  ctx.strokeStyle = '#2e1908'; ctx.lineWidth = width + 2.8;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#e8b96c'; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,232,176,0.85)'; ctx.lineWidth = Math.max(1, width * 0.3);
  ctx.beginPath(); ctx.moveTo(x1 - width * 0.2, y1); ctx.lineTo(x2 - width * 0.2, y2); ctx.stroke();
  // 竹节
  const len = Math.hypot(x2 - x1, y2 - y1); const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const nx = -uy, ny = ux;
  const step = 64;
  for (let d = 26; d < len - 6; d += step) {
    const px = x1 + ux * d, py = y1 + uy * d;
    ctx.strokeStyle = '#6d4318'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(px - nx * (width * 0.72), py - ny * (width * 0.72)); ctx.lineTo(px + nx * (width * 0.72), py + ny * (width * 0.72)); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,236,185,0.6)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px - nx * (width * 0.62) - ux, py - ny * (width * 0.62) - uy); ctx.lineTo(px + nx * (width * 0.62) - ux, py + ny * (width * 0.62) - uy); ctx.stroke();
  }
  ctx.restore();
}
function jointPin(ctx, x, y, r = 5) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r + 1.6, 0, TAU); ctx.fillStyle = 'rgba(255,214,140,0.9)'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = '#2a1407'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, TAU); ctx.fillStyle = '#ffe2a6'; ctx.fill();
  ctx.restore();
}
function knockRing(ctx, x, y, r, alpha) {
  ctx.save(); ctx.strokeStyle = 'rgba(255,226,160,' + alpha.toFixed(3) + ')'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,200,' + (alpha * 0.6).toFixed(3) + ')'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x, y, r + 5, 0, TAU); ctx.stroke();
  ctx.restore();
}

function drawWayangRider(ctx, pose, tq, t, local, ox = 0) {
  const b = pose.bike, h = pose.head;
  const rimA = 0.85;
  const leather = leatherGrad(ctx);
  ctx.save();
  // 落地软影
  ctx.fillStyle = 'rgba(58,28,8,0.28)';
  ctx.beginPath(); ctx.ellipse(pose.anchor.x + 4, b.rearHub.y + b.wheelR + 4, 238, 15, 0, 0, TAU); ctx.fill();

  // ---------- 远侧翼、远侧腿 ----------
  const farWing = wingPath(pose, 'far');
  ctx.fillStyle = '#1e0e05'; ctx.fill(farWing); rim(ctx, farWing, 2, 0.55);
  // 远侧腿
  const farLeg = pose.legs.far;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(224,170,88,0.75)'; ctx.lineWidth = 19; ctx.beginPath(); ctx.moveTo(farLeg.hip.x, farLeg.hip.y); ctx.lineTo(farLeg.knee.x, farLeg.knee.y); ctx.lineTo(farLeg.foot.x, farLeg.foot.y); ctx.stroke();
  ctx.strokeStyle = '#1e0e05'; ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(farLeg.hip.x, farLeg.hip.y); ctx.lineTo(farLeg.knee.x, farLeg.knee.y); ctx.lineTo(farLeg.foot.x, farLeg.foot.y); ctx.stroke();
  ctx.restore();
  fillEllipse(ctx, farLeg.knee.x, farLeg.knee.y, 9, 9, 0, '#1e0e05');
  ctx.save(); ctx.strokeStyle = 'rgba(232,181,98,0.7)'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(farLeg.knee.x, farLeg.knee.y, 10, 0, TAU); ctx.stroke(); ctx.restore();
  ctx.beginPath(); ctx.moveTo(farLeg.web[0][0], farLeg.web[0][1]); traceSmooth(ctx, farLeg.web.slice(1), true, 0.25);
  ctx.fillStyle = '#1e0e05'; ctx.fill(); ctx.strokeStyle = 'rgba(224,170,88,0.6)'; ctx.lineWidth = 2; ctx.stroke();

  // ---------- 单车 ----------
  // 远侧曲柄/踏板
  ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = '#3a210c'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(b.bb.x, b.bb.y); ctx.lineTo(b.pedalFar.x, b.pedalFar.y); ctx.stroke(); ctx.restore();
  ctx.save(); ctx.translate(b.pedalFar.x, b.pedalFar.y);
  roundRectPath(ctx, -14, -4, 28, 8, 3); ctx.fillStyle = '#1e0e05'; ctx.fill(); ctx.strokeStyle = 'rgba(232,181,98,0.65)'; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();

  drawSpokeWheel(ctx, pose, 'rear', tq, false);
  drawSpokeWheel(ctx, pose, 'front', tq, false);

  // 车架管
  for (const tube of b.tubes) {
    if (tube.kind === 'crankNear' || tube.kind === 'crankFar') continue;
    const isThin = tube.kind === 'chainstay' || tube.kind === 'seatstay' || tube.kind === 'seatpost' || tube.kind === 'stem';
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,214,140,0.82)'; ctx.lineWidth = tube.w * 1.15 + 4.2;
    ctx.beginPath(); ctx.moveTo(tube.a.x, tube.a.y); ctx.lineTo(tube.b.x, tube.b.y); ctx.stroke();
    ctx.strokeStyle = leather; ctx.lineWidth = tube.w * 1.15 + 1.4;
    ctx.beginPath(); ctx.moveTo(tube.a.x, tube.a.y); ctx.lineTo(tube.b.x, tube.b.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,226,168,0.38)'; ctx.lineWidth = 1.15;
    ctx.beginPath(); ctx.moveTo(tube.a.x - 1.2, tube.a.y - 1.6); ctx.lineTo(tube.b.x - 1.2, tube.b.y - 1.6); ctx.stroke();
    ctx.restore();
  }
  // 前叉
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.strokeStyle = 'rgba(255,214,140,0.82)'; ctx.lineWidth = 11.5; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.strokeStyle = leather; ctx.lineWidth = 8; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.strokeStyle = 'rgba(255,226,168,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
  // 链条
  ctx.save(); ctx.strokeStyle = 'rgba(232,181,98,0.75)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.setLineDash([6, 4.5]); ctx.lineDashOffset = -(b.chain.phase);
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke();
  ctx.restore();
  // 牙盘（5 瓣花孔随曲柄转）
  ctx.save(); ctx.translate(b.bb.x, b.bb.y);
  ellipse(ctx, 0, 0, b.chainringR + 2.5, b.chainringR + 2.5, 0); ctx.fillStyle = '#1b0b04'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.86)'; ctx.lineWidth = 2.2; ellipse(ctx, 0, 0, b.chainringR + 3.4, b.chainringR + 3.4, 0); ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const a = pose.crankAngle + i * TAU / 5;
    holeEllipse(ctx, Math.cos(a) * 17.5, Math.sin(a) * 17.5, 6.5, 3.4, a, 0.92);
  }
  fillEllipse(ctx, 0, 0, 8.5, 8.5, 0, '#1b0b04'); ctx.strokeStyle = 'rgba(255,214,140,0.9)'; ctx.lineWidth = 1.8; ellipse(ctx, 0, 0, 8.5, 8.5, 0); ctx.stroke();
  ctx.restore();
  // 飞轮
  ctx.save(); ctx.translate(b.rearHub.x, b.rearHub.y);
  ctx.strokeStyle = 'rgba(232,181,98,0.8)'; ctx.lineWidth = 3.8; ellipse(ctx, 0, 0, b.cogR, b.cogR, 0); ctx.stroke();
  ctx.restore();
  // 车座
  const saddle = new Path2D(); traceSmooth(saddle, b.saddlePath, true, 0.5);
  ctx.fillStyle = leather; ctx.fill(saddle); rim(ctx, saddle, 2.2, rimA);
  ctx.save(); ctx.fillStyle = 'rgba(255,226,164,0.85)'; for (const i of [1, 3, 5]) holeDot(ctx, b.saddlePath[i][0] + 6, b.saddlePath[i][1] + 4 + (i === 1 ? 2 : 0), 2.1); ctx.restore();
  // 车把
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.strokeStyle = 'rgba(255,214,140,0.82)'; ctx.lineWidth = 10.5; ctx.stroke();
  ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.strokeStyle = leather; ctx.lineWidth = 7; ctx.stroke();
  ctx.strokeStyle = leather; ctx.lineWidth = 9.5;
  ctx.beginPath(); ctx.moveTo(b.gripNear.x - 3, b.gripNear.y); ctx.lineTo(b.handlebarPts[0][0], b.handlebarPts[0][1]); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.handlebarPts[4][0] - 2, b.handlebarPts[4][1]); ctx.lineTo(b.gripFar.x, b.gripFar.y); ctx.stroke();
  ctx.restore();
  // 车铃：小铜锣
  fillEllipse(ctx, b.bell.x, b.bell.y, 7.4, 7.4, 0, '#1b0b04');
  ctx.strokeStyle = 'rgba(255,220,150,0.95)'; ctx.lineWidth = 2; ellipse(ctx, b.bell.x, b.bell.y, 7.4, 7.4, 0); ctx.stroke();
  holeDot(ctx, b.bell.x, b.bell.y, 2.7, 0.95);
  // 车头小卷草（ukiran）
  ctx.save(); ctx.strokeStyle = 'rgba(255,214,140,0.85)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(b.stemTop.x - 2, b.stemTop.y + 2); ctx.bezierCurveTo(b.stemTop.x - 22, b.stemTop.y - 18, b.stemTop.x - 42, b.stemTop.y - 12, b.stemTop.x - 44, b.stemTop.y + 6); ctx.stroke();
  ctx.beginPath(); ctx.arc(b.stemTop.x - 42, b.stemTop.y + 8, 5, -0.4, 3.6); ctx.stroke();
  ctx.restore();

  // ---------- 尾羽 ----------
  const tailP = tailPath(pose);
  ctx.fillStyle = leather; ctx.fill(tailP); rim(ctx, tailP, 2.2, rimA);
  ctx.save(); ctx.clip(tailP);
  const tb = pose.tail.base;
  for (let i = 0; i < 4; i++) {
    const tip = pose.tail.outline[2 + i * 2] || pose.tail.outline[pose.tail.outline.length - 1];
    const ex = lerp(tb.x, tip.x, 0.8), ey = lerp(tb.y, tip.y, 0.8);
    const mx = lerp(tb.x, tip.x, 0.45), my = lerp(tb.y, tip.y, 0.45) - 6;
    holeStroke(ctx, [[tb.x - 6, tb.y + i * 5 - 4], [mx, my], [ex, ey]], 3.4, 0.9);
    holeDot(ctx, lerp(tb.x, tip.x, 0.66), lerp(tb.y, tip.y, 0.66) - 2, 2.4, 0.9);
  }
  ctx.restore();

  // ---------- 身体 ----------
  const bodyP = bodyPath(pose);
  ctx.fillStyle = leather; ctx.fill(bodyP);
  ctx.save(); ctx.clip(bodyP);
  ctx.translate(pose.body.center.x, pose.body.center.y); ctx.rotate(-0.16);
  // 胸腹大卷草纹（lung-lungan）
  spiralHole(ctx, -58, -16, 4, 27, 1.05, 1, 0.6, 4.2, 0.92);
  spiralHole(ctx, 58, -16, 4, 27, 1.05, -1, Math.PI - 0.6, 4.2, 0.92);
  spiralHole(ctx, -44, 34, 3, 18, 0.95, -1, 0.5, 3.6, 0.88);
  spiralHole(ctx, 44, 34, 3, 18, 0.95, 1, Math.PI - 0.5, 3.6, 0.88);
  // 中央叶形透光孔链
  for (let i = 0; i < 5; i++) {
    const yy = -48 + i * 21, ww = i === 0 ? 5 : 7 - Math.abs(i - 2) * 1.2;
    holeEllipse(ctx, 0, yy, ww, 11.5, 0, 0.95);
    holeDot(ctx, 0, yy + 12, 1.8, 0.85);
  }
  // 左右 kawung 四瓣花
  petalFlower(ctx, -85, -34, 20, 4, 0.78, 0.9);
  petalFlower(ctx, 85, -34, 20, 4, 0.78, 0.9);
  // 下腹的层叠羽弧（透光弧线）
  for (let i = 0; i < 4; i++) {
    ctx.save(); ctx.beginPath(); ctx.arc(-20 + i * 14, 66 - i * 4, 46 - i * 4, 0.2, 1.36); ctx.strokeStyle = 'rgba(255,224,158,0.8)'; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.stroke(); ctx.restore();
  }
  // 边缘珠饰两圈
  for (let i = 0; i < 52; i++) {
    const a = (i / 52) * TAU;
    holeDot(ctx, Math.cos(a) * 116, Math.sin(a) * 78, 2.5, 0.82);
  }
  for (let i = 0; i < 38; i++) {
    const a = (i / 38) * TAU + 0.08;
    holeDot(ctx, Math.cos(a) * 104, Math.sin(a) * 68, 1.5, 0.65);
  }
  ctx.restore();
  rim(ctx, bodyP, 2.6, rimA);
  ctx.save(); ctx.strokeStyle = 'rgba(255,213,132,0.52)'; ctx.lineWidth = 1.2; ctx.stroke(bodyP); ctx.restore();

  // ---------- 颈、头、喙 ----------
  const headP = headPath(pose);
  ctx.fillStyle = leather; ctx.fill(headP);
  ctx.save(); ctx.clip(headP);
  // 颈部珠链
  for (let k = 1; k < pose.neck.points.length - 1; k++) {
    const p = pose.neck.points[k];
    if (k % 2 === 0) holeDot(ctx, p.x - p.w * 0.2, p.y, 3.4, 0.92);
    if (k % 2 === 0) holeDot(ctx, p.x + p.w * 0.35, p.y + 3, 2, 0.8);
  }
  // 喉囊：透光肋线与滴孔
  ctx.save();
  const pouchP = pouchPath(pose);
  ctx.fillStyle = 'rgba(255,220,150,0.09)'; ctx.fill(pouchP);
  ctx.strokeStyle = 'rgba(255,214,140,0.55)'; ctx.lineWidth = 2; ctx.stroke(pouchP);
  for (let i = 0; i < 4; i++) {
    const x0 = h.billBase.x + 22 + i * 26, y0 = h.billBase.y + 14 + i * 6;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + 8 + i * 2, y0 + 44 - i * 4, x0 + 42, y0 + 66 - i * 5);
    ctx.strokeStyle = 'rgba(255,222,156,0.6)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
    holeDot(ctx, x0 + 24, y0 + 34, 2.6, 0.9);
  }
  for (let i = 0; i < 9; i++) {
    const pt = pose.head.pouch[7 + (i % 5)];
    if (pt) holeEllipse(ctx, pt[0] + (i % 3) * 8 - 4, pt[1] - 12 - Math.floor(i / 5) * 7, 3.6, 2.4, 0.3, 0.85);
  }
  ctx.restore();
  // 上喙：透光孔链
  ctx.save();
  for (let i = 0; i < 5; i++) {
    const x = lerp(h.upperBill[0][0] + 48, h.billTip.x - 34, i / 4);
    const y = lerp(h.upperBill[0][1] + 5, h.billTip.y - 9, i / 4);
    holeEllipse(ctx, x, y, 6.5, 2.6, 0.36, 0.88);
  }
  ctx.restore();
  // 头顶饰孔
  for (let i = 0; i < 4; i++) holeDot(ctx, h.crown.x - 12 + i * 9, h.crown.y - 2 + Math.abs(i - 1.5) * 3, 2.4, 0.9);
  ctx.restore();
  rim(ctx, headP, 2.6, rimA);

  // 额冠：garuda mungkur 火焰卷冠
  ctx.save();
  const cr = h.crown;
  const crest = [
    [cr.x - 26, cr.y + 10], [cr.x - 40, cr.y - 16], [cr.x - 24, cr.y - 10],
    [cr.x - 28, cr.y - 40], [cr.x - 8, cr.y - 20],
    [cr.x - 4, cr.y - 58], [cr.x + 6, cr.y - 26], [cr.x + 22, cr.y - 44],
    [cr.x + 22, cr.y - 16], [cr.x + 40, cr.y - 18], [cr.x + 28, cr.y + 8], [cr.x + 10, cr.y - 2],
  ];
  smoothFill(ctx, crest, leather, 0.35);
  ctx.strokeStyle = 'rgba(255,214,140,0.9)'; ctx.lineWidth = 2.1; ctx.lineJoin = 'round';
  ctx.beginPath(); traceSmooth(ctx, crest, true, 0.35); ctx.stroke();
  holeEllipse(ctx, cr.x - 4, cr.y - 34, 2.8, 8, 0.1, 0.9);
  holeDot(ctx, cr.x - 24, cr.y - 22, 2.4, 0.85); holeDot(ctx, cr.x + 20, cr.y - 26, 2.4, 0.85);
  // 喙尖延长：华丽尖喙（keris 风格）
  const tx = h.billTip.x, ty = h.billTip.y;
  const billExt = [
    [tx - 34, ty - 30], [tx - 8, ty - 40], [tx + 22, ty - 46], [tx + 62, ty - 50],
    [tx + 48, ty - 34], [tx + 66, ty - 28], [tx + 38, ty - 22], [tx + 48, ty - 10],
    [tx + 16, ty - 8], [tx + 8, ty + 6], [tx - 8, ty + 8],
  ];
  smoothFill(ctx, billExt, leather, 0.32);
  ctx.strokeStyle = 'rgba(255,214,140,0.92)'; ctx.lineWidth = 2.3; ctx.beginPath(); traceSmooth(ctx, billExt, true, 0.32); ctx.stroke();
  holeStroke(ctx, [[tx - 4, ty - 24], [tx + 22, ty - 32], [tx + 44, ty - 38]], 3, 0.9);
  holeDot(ctx, tx + 14, ty - 22, 3, 0.9); holeDot(ctx, tx + 34, ty - 20, 2.2, 0.85);
  ctx.restore();

  // 眼睛：杏仁形透光眼孔 + 金眼线 + 黑瞳
  ctx.save();
  ctx.translate(h.eye.x, h.eye.y); ctx.rotate(-0.18);
  ctx.beginPath(); ctx.ellipse(0, 0, h.eyeR + 3.4, h.eyeR + 1.6, 0, 0, TAU); ctx.fillStyle = '#1a0b03'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0, h.eyeR + 2, h.eyeR + 0.6, 0, 0, TAU); ctx.fillStyle = 'rgba(255,232,182,0.97)'; ctx.fill();
  ctx.beginPath(); ctx.arc(1.2, 0.2, h.pupilR + 0.5, 0, TAU); ctx.fillStyle = '#1a0b03'; ctx.fill();
  holeDot(ctx, -1.2, -1.6, 1.1, 0.95);
  ctx.beginPath(); ctx.ellipse(0, 0, h.eyeR + 4, h.eyeR + 2.2, 0, Math.PI * 1.06, Math.PI * 1.9); ctx.strokeStyle = 'rgba(255,214,140,0.9)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  // 耳饰花
  petalFlower(ctx, h.center.x - 32, h.center.y + 2, 11, 5, 0.3, 0.9);
  ctx.save(); ctx.strokeStyle = 'rgba(255,214,140,0.7)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(h.center.x - 32, h.center.y + 2, 13, 0, TAU); ctx.stroke(); ctx.restore();

  // ---------- 近侧腿 ----------
  const leg = pose.legs.near;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // 金边
  ctx.strokeStyle = 'rgba(255,214,140,0.88)'; ctx.lineWidth = 25;
  ctx.beginPath(); ctx.moveTo(leg.hip.x, leg.hip.y); ctx.lineTo(leg.knee.x, leg.knee.y); ctx.stroke();
  ctx.lineWidth = 19; ctx.beginPath(); ctx.moveTo(leg.knee.x, leg.knee.y); ctx.lineTo(leg.foot.x, leg.foot.y); ctx.stroke();
  // 皮革内芯
  ctx.strokeStyle = leather; ctx.lineWidth = 20.5;
  ctx.beginPath(); ctx.moveTo(leg.hip.x, leg.hip.y); ctx.lineTo(leg.knee.x, leg.knee.y); ctx.stroke();
  ctx.lineWidth = 14.5; ctx.beginPath(); ctx.moveTo(leg.knee.x, leg.knee.y); ctx.lineTo(leg.foot.x, leg.foot.y); ctx.stroke();
  ctx.restore();
  // 大腿侧透光孔
  for (let i = 0; i < 3; i++) {
    const u = 0.24 + i * 0.19;
    holeEllipse(ctx, lerp(leg.hip.x, leg.knee.x, u), lerp(leg.hip.y, leg.knee.y, u), 3.4, 6.4, Math.atan2(leg.knee.y - leg.hip.y, leg.knee.x - leg.hip.x), 0.9);
  }
  // 蹼足
  ctx.beginPath(); ctx.moveTo(leg.web[0][0], leg.web[0][1]); traceSmooth(ctx, leg.web.slice(1), true, 0.25);
  ctx.fillStyle = leather; ctx.fill(); ctx.strokeStyle = 'rgba(255,214,140,0.9)'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.save(); ctx.strokeStyle = 'rgba(255,226,164,0.8)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(leg.foot.x + 2, leg.foot.y - 4); ctx.lineTo(leg.foot.x + 26, leg.foot.y + 1); ctx.moveTo(leg.foot.x + 1, leg.foot.y + 1); ctx.lineTo(leg.foot.x + 28, leg.foot.y + 4); ctx.stroke(); ctx.restore();
  jointPin(ctx, leg.knee.x, leg.knee.y, 8.2);
  jointPin(ctx, leg.hip.x, leg.hip.y, 6.4);

  // ---------- 近侧翼与飞羽 ----------
  const wing = pose.wings.near;
  for (const f of wing.feathers) {
    const fp = featherPath(f);
    ctx.fillStyle = leather; ctx.fill(fp);
    ctx.save(); ctx.strokeStyle = 'rgba(255,214,140,0.88)'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke(fp); ctx.restore();
    ctx.save(); ctx.clip(fp);
    const mx = lerp(f.root[0], f.tip[0], 0.55), my = lerp(f.root[1], f.tip[1], 0.55) - 3;
    const ang = Math.atan2(f.tip[1] - f.root[1], f.tip[0] - f.root[0]);
    holeEllipse(ctx, mx, my, 18, 3.8, ang, 0.88);
    holeDot(ctx, lerp(f.root[0], f.tip[0], 0.8), lerp(f.root[1], f.tip[1], 0.8), 2.2, 0.85);
    ctx.restore();
  }
  const wingP = wingPath(pose, 'near');
  ctx.fillStyle = leather; ctx.fill(wingP);
  ctx.save(); ctx.clip(wingP);
  // 翼面：卷草 + 羽鳞点
  for (let i = 0; i < 4; i++) {
    const u = 0.2 + i * 0.18;
    const px = lerp(wing.shoulder.x, wing.elbow.x, u) + 6, py = lerp(wing.shoulder.y, wing.elbow.y, u) + 18;
    spiralHole(ctx, px, py, 2, 11, 0.85, i % 2 ? 1 : -1, i * 0.6, 3, 0.9);
  }
  for (let i = 0; i < 5; i++) {
    holeDot(ctx, lerp(wing.elbow.x, wing.wrist.x, i / 4), lerp(wing.elbow.y, wing.wrist.y, i / 4) - 6, 2.5, 0.85);
  }
  ctx.restore();
  rim(ctx, wingP, 2.5, rimA);

  // 近侧曲柄与踏板（洞眼）
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,214,140,0.85)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(b.bb.x, b.bb.y); ctx.lineTo(b.pedalNear.x, b.pedalNear.y); ctx.stroke();
  ctx.strokeStyle = leather; ctx.lineWidth = 6.6; ctx.beginPath(); ctx.moveTo(b.bb.x, b.bb.y); ctx.lineTo(b.pedalNear.x, b.pedalNear.y); ctx.stroke();
  ctx.restore();
  ctx.save(); ctx.translate(b.pedalNear.x, b.pedalNear.y); ctx.rotate(0.08);
  roundRectPath(ctx, -16, -4.6, 32, 9.2, 3.2); ctx.fillStyle = leather; ctx.fill(); ctx.strokeStyle = 'rgba(255,214,140,0.9)'; ctx.lineWidth = 1.9; ctx.stroke();
  holeDot(ctx, -7, 0.3, 1.8, 0.9); holeDot(ctx, 0, 0.3, 1.8, 0.9); holeDot(ctx, 7, 0.3, 1.8, 0.9);
  ctx.restore();

  // 关节铆钉
  jointPin(ctx, b.bb.x, b.bb.y, 7);
  jointPin(ctx, b.seatTop.x, b.seatTop.y, 5);
  jointPin(ctx, b.headTop.x, b.headTop.y, 5.2);
  jointPin(ctx, b.headBottom.x, b.headBottom.y, 4.6);
  jointPin(ctx, b.stemTop.x, b.stemTop.y, 4.2);

  // ---------- 竹制操纵杆（最前层，随量化姿势一顿一顿）----------
  const cue = smoothstep(1.95, 2.15, local) * (1 - smoothstep(4.0, 4.2, local));
  const stepPhase = (t * 10) - Math.floor(t * 10);
  const kAlpha = cue * (1 - stepPhase);
  const wob = 0; // 量化姿态本身产生顿挫
  const rods = [
    { sx: 505 + ox, sy: 892, ax: pose.anchors.saddle.x - 4, ay: pose.anchors.saddle.y - 10, w: 5.4 },
    { sx: 648 + ox, sy: 892, ax: h.center.x - 8, ay: h.center.y + 18, w: 4.7 },
    { sx: 760 + ox, sy: 892, ax: b.gripNear.x + 2, ay: b.gripNear.y + 2, w: 4.5 },
    { sx: 454 + ox, sy: 892, ax: b.pedalNear.x, ay: b.pedalNear.y, w: 4.2 },
    { sx: 548 + ox, sy: 892, ax: b.pedalFar.x, ay: b.pedalFar.y, w: 3.4 },
  ];
  // 敲击光环（在每个关节后）——bar2 高光
  if (kAlpha > 0.01) {
    for (const rr of rods.slice(0, 4)) {
      knockRing(ctx, rr.ax, rr.ay, 9 + stepPhase * 20, kAlpha * 0.85);
    }
    for (const sx of [505, 648, 760, 454]) knockRing(ctx, sx + ox, 892, 9 + stepPhase * 14, kAlpha * 0.6);
  }
  for (const rr of rods) {
    drawRod(ctx, rr.sx, rr.sy, rr.ax, rr.ay, { width: rr.w, alpha: 0.97, glow: cue * 0.9 });
  }
  jointPin(ctx, pose.anchors.saddle.x - 4, pose.anchors.saddle.y - 10, 4.4);
  jointPin(ctx, h.center.x - 8, h.center.y + 18, 4);
  jointPin(ctx, b.gripNear.x + 2, b.gripNear.y + 2, 4.2);
  jointPin(ctx, b.pedalNear.x, b.pedalNear.y, 3.6);

  // “cak!” 操偶师节拍拟声（bar2）
  if (cue > 0.02) {
    const spots = [[812, 640, -0.18], [862, 700, 0.14], [806, 756, 0.05], [866, 600, -0.26]];
    const idx = Math.floor(t * 10 + 1e-6) % spots.length;
    const [cx0, cy0, rot0] = spots[idx];
    const a = cue * Math.max(0, 1 - stepPhase * 1.15);
    ctx.save(); ctx.translate(cx0 + ox, cy0 + (1 - stepPhase) * 5); ctx.rotate(rot0);
    ctx.font = 'italic bold 30px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(34,17,6,' + (a * 0.85).toFixed(3) + ')'; ctx.strokeText('cak!', 0, 0);
    ctx.fillStyle = 'rgba(255,226,160,' + a.toFixed(3) + ')'; ctx.fillText('cak!', 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- 标题卡
function drawTitle(ctx) {
  const x = 26, y = 30, w = 404, h = 148;
  ctx.save();
  // 皮革匾额（两端卷云尖角）
  ctx.shadowColor = 'rgba(20,8,2,0.55)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
  const plaque = () => {
    ctx.beginPath();
    ctx.moveTo(x + 22, y);
    ctx.lineTo(x + w - 22, y);
    ctx.quadraticCurveTo(x + w + 2, y + h / 2, x + w - 22, y + h);
    ctx.lineTo(x + 22, y + h);
    ctx.quadraticCurveTo(x - 2, y + h / 2, x + 22, y);
    ctx.closePath();
  };
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#3b1f0c'); g.addColorStop(0.45, '#2a1408'); g.addColorStop(1, '#1c0c04');
  plaque(); ctx.fillStyle = g; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  // 金色双线边框
  ctx.save(); plaque(); ctx.clip();
  ctx.strokeStyle = 'rgba(232,181,98,0.95)'; ctx.lineWidth = 3; plaque(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,224,158,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(x + 9, y + 9, w - 18, h - 18);
  // 左侧生命树小纹章
  ctx.strokeStyle = 'rgba(255,215,140,0.75)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(x + 44, y + h / 2, 22, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 44, y + h / 2 + 14); ctx.quadraticCurveTo(x + 36, y + h / 2, x + 44, y + h / 2 - 16); ctx.quadraticCurveTo(x + 52, y + h / 2, x + 44, y + h / 2 + 14); ctx.stroke();
  for (const dy of [-9, 0, 9]) { ctx.beginPath(); ctx.moveTo(x + 44, y + h / 2 + dy); ctx.quadraticCurveTo(x + 51, y + h / 2 + dy - 5, x + 57, y + h / 2 + dy - 8); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + 44, y + h / 2 + dy); ctx.quadraticCurveTo(x + 37, y + h / 2 + dy - 5, x + 31, y + h / 2 + dy - 8); ctx.stroke(); }
  ctx.restore();
  // 文字
  const tx = x + 82;
  drawText(ctx, '爪哇皮影戏', tx, y + 62, { size: 48, family: 'kai', weight: 'bold', color: '#ffe2a0', letterSpacing: 2, shadowColor: 'rgba(0,0,0,0.8)', shadowBlur: 5, shadowOffsetY: 2 });
  drawText(ctx, 'Wayang Kulit', tx + 2, y + 92, { size: 23, family: 'latinDisplay', weight: 'bold', color: '#f1c87a', letterSpacing: 1.4 });
  drawText(ctx, '约 1800 年 · 爪哇日惹', tx + 2, y + 124, { size: 19, family: 'serif', weight: 'normal', color: '#e9c687', letterSpacing: 1 });
  // 右下角的“10 帧”小刻印
  ctx.save(); ctx.translate(x + w - 42, y + h - 30); ctx.rotate(-0.06);
  roundRectPath(ctx, -30, -13, 62, 26, 5); ctx.fillStyle = 'rgba(255,220,150,0.92)'; ctx.fill();
  drawText(ctx, '10 fps', 1, 1, { size: 16, family: 'mono', weight: 'bold', color: '#2a1407', align: 'center', baseline: 'middle' });
  ctx.restore();
  ctx.restore();
}

// ---------------------------------------------------------------- 渲染入口
function drawFigureOn(ctx, kind, x, baseY, facing, scale, sway) {
  const sprite = getFigure(kind);
  ctx.save();
  ctx.translate(x, baseY); ctx.rotate(sway); ctx.scale(facing * scale, scale);
  ctx.drawImage(sprite, -170, -606);
  ctx.restore();
}

export default {
  id: 's10_wayang',
  render(ctx, t, env) {
    const local = env.local;
    const tq = beat.quantizeTime(t, 10);
    const lq = tq - env.seg.start;
    const pose = computePose(tq);
    const ox = Number.isFinite(env.scrollDx) ? -env.scrollDx : 0; // 皮影操纵杆与插座随鹈鹕居中所需的世界层补偿
    const dx = Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
    const cloth = getCloth();
    const gun = getGunungan();
    ctx.save();
    ctx.lineJoin = 'round';
    // 1) 远景：棉布幕 + 幕后光晕 + Gunungan 生命之树（独立视差 0.42×，横向出血 ±600）
    ctx.save();
    ctx.translate(-dx * (1 - FAR_F), 0);
    ctx.drawImage(cloth, FAR_LEFT, 0, FAR_W, 1000);
    const halo = ctx.createRadialGradient(500, 470, 60, 500, 470, 430);
    halo.addColorStop(0, 'rgba(255,232,170,0.30)'); halo.addColorStop(0.55, 'rgba(255,210,130,0.10)'); halo.addColorStop(1, 'rgba(255,200,110,0)');
    ctx.fillStyle = halo; ctx.fillRect(120, 100, 760, 760);
    ctx.save();
    ctx.globalAlpha = 0.86;
    ctx.drawImage(gun, 500 - GUN_CX, 82);
    ctx.restore();
    ctx.restore();

    // 3) 中景：两侧悬垂的皮影配角（随量化时间轻摆，1.0× 世界坐标）
    const swayA = 0.014 * Math.sin(lq * Math.PI * 2 / 2.2 + 0.3);
    const swayB = 0.012 * Math.sin(lq * Math.PI * 2 / 2.0 + 1.7);
    const swayC = 0.016 * Math.sin(lq * Math.PI * 2 / 2.4 + 2.4);
    drawFigureOn(ctx, 'clown', -168, 889, 1, 1.07, swayC);
    drawFigureOn(ctx, 'prince', 118, 888, 1, 1.05, swayA);
    drawFigureOn(ctx, 'ogre', 928, 888, -1, 1.0, swayB);
    drawFigureOn(ctx, 'prince', 1168, 888, -1, 1.02, -swayA * 0.8);

    // 4) 主角：皮影鹈鹕与单车
    drawWayangRider(ctx, pose, tq, t, local, ox);

    // 5) 幕底木台（路面）+ 操纵杆插座
    const beam = getBeam();
    ctx.drawImage(beam, LEFT, 868, WIDTH, 132);
    for (const sx of [505, 648, 760, 454, 548]) {
      const hx = sx + ox;
      fillEllipse(ctx, hx, 892, 9, 6.5, 0, '#1a0b04');
      ctx.save(); ctx.strokeStyle = 'rgba(255,220,150,0.9)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(hx, 892, 9.4, 6.8, 0, 0, TAU); ctx.stroke(); ctx.restore();
      fillEllipse(ctx, hx, 892, 4.2, 3, 0, '#5d3411');
    }

    // 6) 顶部雕花木梁与扇贝垂幔
    ctx.drawImage(getValance(), LEFT, 0, WIDTH, 62);

    // 7) 标题卡（左上，压暗背景保证可读）
    drawTitle(ctx);

    // 8) 油灯边缘柔和暗角（进一步聚焦中心）
    const edge = ctx.createLinearGradient(LEFT, 0, LEFT + 150, 0);
    edge.addColorStop(0, 'rgba(10,4,0,0.45)'); edge.addColorStop(1, 'rgba(10,4,0,0)');
    ctx.fillStyle = edge; ctx.fillRect(LEFT, 0, 150, 1000);
    const edge2 = ctx.createLinearGradient(1000, 0, LEFT + WIDTH, 0);
    edge2.addColorStop(0, 'rgba(10,4,0,0)'); edge2.addColorStop(1, 'rgba(10,4,0,0.45)');
    ctx.fillStyle = edge2; ctx.fillRect(1000, 0, LEFT + WIDTH - 1000, 1000);
    ctx.restore();
  },
};
