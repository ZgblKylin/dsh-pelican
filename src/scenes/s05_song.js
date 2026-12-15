/**
 * 5 · 宋代青绿水墨山水（约 1000，致敬范宽《溪山行旅图》）
 * 6s 版块按 1:3:1 分为三段（分界 1.2s / 4.8s，两侧各 0.32s 过渡居中跨分界）：
 *   0–1.04 标准近景（过框）→ 1.04–1.36 拉远 → 1.36–4.64 巨峰全景 → 4.64–4.96 骤然推近 → 4.96–6 标准近景。
 * 全景里小鹈鹕只是山间石径上的一个小点：镜头沿图卷山径（平台—石坡—平台）取景、图卷额外前滚并随
 * 爬高下移（songWideTrack），让它在屏幕中心一路沿石坡骑到高台；切回近景后仍配“山脚小径 · 奋力爬坡中”。
 * 横向卷轴世界：镜头始终围绕鹈鹕当前世界位姿 Q=(500-dx, 842)（场景本地坐标，dx=env.scrollDx）缩放，
 * 全景与近景都随 dx 向左滚动；鹈鹕在任何 local 都居中于屏幕 (500,842)；dx=0 的预览保持完整可用。
 */
import * as ink from "../kit/ink.js";
import {
  getCached, drawText, withAlpha, traceSmooth, seededRandom, clamp, lerp, smoothstep,
  window01, easeOutCubic, easeOutQuint, easeInOutCubic, easeOutBack, pulse, TAU,
} from "../kit/index.js";
import {
  computePose, spokeSegments, bodyPath, wingPath, tailPath, headPath, pouchPath,
  featherPath,
} from "../rig/index.js";
import { layer, drawLayer, dense, ribbon, ribbonEdges, inkCurl, spiralPts, VIEW_L, VIEW_R, VIEW_W } from "./s04_tang_kit.js";

const INK = "#1d2824";
const INK_SOFT = "#46574d";
const INK_PALE = "#7d8a7a";
const PAPER = "#f2e9d3";
const PAPER_HI = "#faf5e7";
const AZURITE = "#2c647a";
const MALACHITE = "#4d7f66";
const OCHRE = "#9c6d45";
const CINNABAR = "#a53b2b";

/* ============================== 通用山水笔法 ============================== */

function drawSongMountain(g, pts, o = {}) {
  const seed = o.seed || 1;
  const alpha = o.alpha ?? 0.7;
  const top = o.top || "#2e667c", mid = o.mid || "#4b8168", low = o.low || "#99774e";
  const dark = o.dark || "#1d2a2b";
  const path = new Path2D();
  traceSmooth(path, pts, true, 0.32);
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of pts) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  const W = maxX - minX, H = maxY - minY;
  g.save();
  g.fillStyle = withAlpha(o.ink || "#3c4a42", 0.26 * alpha);
  g.fill(path);
  g.save(); g.clip(path);
  const gr = g.createLinearGradient(0, minY, 0, maxY);
  const sp = o.split || [0.3, 0.68];
  gr.addColorStop(0, withAlpha(top, alpha));
  gr.addColorStop(sp[0], withAlpha(top, alpha * 0.9));
  gr.addColorStop(sp[1], withAlpha(mid, alpha * 0.86));
  gr.addColorStop(1, withAlpha(low, alpha * 0.78));
  g.fillStyle = gr; g.fillRect(minX - 4, minY - 4, W + 8, H + 8);
  // 大块青绿 / 淡墨晕染
  const rng = seededRandom(seed * 7 + 3);
  const nBlob = o.blobs ?? Math.round(10 + W * H / 18000);
  for (let i = 0; i < nBlob; i++) {
    const bx = minX + rng() * W, by = minY + (0.04 + rng() * 0.8) * H;
    ink.inkBlob(g, bx, by, W * (0.06 + rng() * 0.12), H * (0.05 + rng() * 0.10), {
      color: rng() < 0.5 ? (o.lightWash || "#e0e9d5") : (o.deepWash || "#1f3a42"), alpha: alpha * 0.20, seed: seed + i * 7, layers: 2, soft: 0.95, points: 12, wobble: 0.2,
    });
  }
  // 雨点皴：短促竖直的墨点与擦笔
  const nDots = o.dots ?? Math.round(150 * W * H / 130000);
  for (let i = 0; i < nDots; i++) {
    const x = minX + rng() * W;
    const yy = minY + (0.03 + Math.pow(rng(), 0.86) * 0.86) * H;
    const len = 4 + rng() * 11 * (0.65 + 0.5 * (1 - (yy - minY) / H));
    g.strokeStyle = withAlpha(dark, (o.dry ?? 0.34) * (0.35 + rng() * 0.85));
    g.lineWidth = 1.0 + rng() * 1.9;
    g.lineCap = "round";
    g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + (rng() - 0.5) * 3, yy + len * 0.5, x + (rng() - 0.5) * 4, yy + len); g.stroke();
  }
  // 淡墨竖擦
  const nWipes = o.wipes ?? Math.round(14 + W / 12);
  for (let i = 0; i < nWipes; i++) {
    const x = minX + rng() * W, yy = minY + rng() * H * 0.84, len = 14 + rng() * 36;
    g.strokeStyle = withAlpha(dark, 0.09 + rng() * 0.12);
    g.lineWidth = 2 + rng() * 4;
    g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + (rng() - 0.5) * 8, yy + len * 0.5, x + (rng() - 0.5) * 10, yy + len); g.stroke();
  }
  // 侧光苔青
  const lg = g.createLinearGradient(minX, 0, maxX, 0);
  lg.addColorStop(0, "rgba(230,238,214,0.16)"); lg.addColorStop(0.45, "rgba(230,238,214,0)"); lg.addColorStop(1, "rgba(18,36,38,0.22)");
  g.fillStyle = lg; g.fillRect(minX - 4, minY - 4, W + 8, H + 8);
  g.restore();
  // 轮廓：中锋兼飞白
  const loop = pts.concat([pts[0]]);
  ink.inkStroke(g, loop, { color: dark, width: o.lineW ?? 5.4, alpha: 0.82, seed: seed + 5, wobble: 1.2, taper: false, step: 7, passes: 2, pressure: (u) => 0.5 + 0.5 * Math.abs(Math.sin(u * 13 + seed)) });
  // 山石裂纹（披麻长皴）
  const fiss = o.fissures ?? 5;
  if (fiss > 0 && o.clipFissures) { g.save(); g.clip(path); }
  for (let i = 0; i < fiss; i++) {
    const fx = minX + (0.16 + rng() * 0.68) * W;
    const fy0 = minY + (0.1 + rng() * 0.28) * H;
    const fl = (0.24 + rng() * 0.36) * H;
    ink.inkStroke(g, [[fx, fy0], [fx + (rng() - 0.5) * W * 0.05, fy0 + fl * 0.4], [fx + (rng() - 0.5) * W * 0.08, fy0 + fl * 0.72], [fx + (rng() - 0.5) * W * 0.1, fy0 + fl]], { color: dark, width: 2.4 + rng() * 1.8, alpha: 0.42, seed: seed + 60 + i, wobble: 1.0, taper: true, step: 6, passes: 1, dry: 0.35 });
  }
  if (fiss > 0 && o.clipFissures) g.restore();
  g.restore();
}

function drawSongPine(g, x, y, h, lean, seed, o = {}) {
  const rng = seededRandom(seed);
  const dark = o.dark || "#27352e";
  const leaf = o.leaf || "#254b40";
  const trunk = o.trunk || "#3c2e22";
  const w0 = o.w || Math.max(4.5, h * 0.045);
  const top = { x: x + lean, y: y - h };
  const guide = [[x, y], [x + lean * 0.18 + 6, y - h * 0.3], [x + lean * 0.48 - 5, y - h * 0.58], [x + lean * 0.86 + 3, y - h * 0.8], [top.x, top.y]];
  ink.inkStroke(g, guide, { color: trunk, width: w0, alpha: o.alpha ?? 0.9, seed: seed + 1, wobble: 1.2, taper: false, step: 6, passes: 2, pressure: (u) => 0.45 + 0.55 * Math.pow(1 - u, 0.6), dry: 0.25 });
  const D = dense(guide, 9);
  for (let i = 0; i < 16; i++) {
    const u = 0.08 + rng() * 0.82;
    const p = D[Math.min(D.length - 1, Math.floor(u * (D.length - 1)))];
    const ww = w0 * (1 - u) * 0.9 + 2;
    g.strokeStyle = withAlpha(trunk, 0.62);
    g.lineWidth = 1.2 + rng() * 1.0; g.lineCap = "round";
    g.beginPath(); g.ellipse(p[0] + (rng() - 0.5) * ww, p[1], ww * 0.45, 3 + rng() * 3, 0, Math.PI * 0.1, Math.PI * 0.9); g.stroke();
  }
  const tiers = o.tiers || 7;
  for (let k = 0; k < tiers; k++) {
    const u = 0.3 + (k / (tiers - 1)) * 0.66;
    const p = D[Math.min(D.length - 1, Math.floor(u * (D.length - 1)))];
    const side = k % 2 === 0 ? -1 : 1;
    const bl = (0.18 + rng() * 0.2) * h * (1 - 0.35 * u) + 12;
    const ex = p[0] + side * bl, ey = p[1] - 4 + rng() * 12;
    const bg = [[p[0], p[1]], [p[0] + side * bl * 0.5, p[1] + 6], [ex, ey]];
    ink.inkStroke(g, bg, { color: trunk, width: Math.max(2.4, w0 * 0.42), alpha: 0.85, seed: seed + 20 + k, wobble: 0.8, taper: true, step: 5, passes: 1 });
    const clusters = [[ex, ey, 0.84 + rng() * 0.24], [ex + side * bl * 0.16, ey + 3, 0.58 + rng() * 0.16], [lerp(p[0], ex, 0.62), lerp(p[1], ey, 0.62) - 4, 0.64 + rng() * 0.18], [lerp(p[0], ex, 0.32), lerp(p[1], ey, 0.32) - 6, 0.52 + rng() * 0.18], [ex - side * bl * 0.14, ey - 7, 0.5 + rng() * 0.15]];
    for (const [cx0, cy0, cs] of clusters) {
      const R = (17 + rng() * 11) * cs * (o.leafScale || 1);
      ink.inkBlob(g, cx0, cy0 - R * 0.24, R * 1.35, R * 0.62, { color: leaf, alpha: 0.26, seed: seed + k * 37 + Math.round(cx0), layers: 2, soft: 0.9, points: 10 });
      // 底层浓针（压暗）
      for (let j = 0; j < 9; j++) {
        const ang = Math.PI * 1.08 + (j / 8) * Math.PI * 0.84;
        const len = R * (0.52 + rng() * 0.3);
        g.strokeStyle = withAlpha("#1e3c34", 0.5 + rng() * 0.25);
        g.lineWidth = 1.6 + rng() * 0.7; g.lineCap = "round";
        g.beginPath(); g.moveTo(cx0 + (rng() - 0.5) * 5, cy0 + 1); g.lineTo(cx0 + Math.cos(ang) * len, cy0 + Math.sin(ang) * len * 0.82); g.stroke();
      }
      // 上层细针扇
      const nn = 16;
      for (let j = 0; j < nn; j++) {
        const ang = Math.PI + (j / (nn - 1)) * Math.PI;
        const len = R * (0.8 + rng() * 0.45);
        g.strokeStyle = withAlpha(leaf, 0.5 + rng() * 0.4);
        g.lineWidth = 1.4 + rng() * 0.9; g.lineCap = "round";
        g.beginPath(); g.moveTo(cx0 + (rng() - 0.5) * 5, cy0); g.lineTo(cx0 + Math.cos(ang) * len, cy0 + Math.sin(ang) * len * 0.8); g.stroke();
      }
    }
  }
}

function drawSongRock(g, cx, cy, w, h, seed, o = {}) {
  const rng = seededRandom(seed);
  const alpha = o.alpha ?? 0.85;
  const base = [[-0.56, 0.36], [-0.55, 0.08], [-0.46, -0.2], [-0.33, -0.42], [-0.18, -0.3], [-0.06, -0.66], [0.08, -0.5], [0.24, -0.74], [0.36, -0.44], [0.5, -0.24], [0.57, 0.06], [0.56, 0.34], [0.34, 0.44], [0.02, 0.46], [-0.32, 0.44]];
  const pts = base.map(([ux, uy]) => [cx + ux * w * (0.9 + rng() * 0.2), cy + uy * h * (0.86 + rng() * 0.28)]);
  g.save();
  g.beginPath(); traceSmooth(g, pts, true, 0.3);
  const gr = g.createLinearGradient(cx, cy - h * 0.7, cx + w * 0.2, cy + h * 0.45);
  gr.addColorStop(0, withAlpha("#7f9d8e", 0.72 * alpha)); gr.addColorStop(0.5, withAlpha("#8d9271", 0.66 * alpha)); gr.addColorStop(1, withAlpha("#9c7c55", 0.74 * alpha));
  g.fillStyle = gr; g.fill();
  g.save(); g.clip();
  const sg = g.createLinearGradient(cx, cy - h * 0.5, cx + w * 0.6, cy + h * 0.3);
  sg.addColorStop(0, "rgba(30,48,44,0)"); sg.addColorStop(1, withAlpha("#1d2d2c", 0.42 * alpha));
  g.fillStyle = sg; g.fillRect(cx - w * 0.6, cy - h * 0.8, w * 1.2, h * 1.4);
  // 斧劈皴：斜向阔笔
  for (let i = 0; i < 8; i++) {
    const px = cx - w * 0.3 + rng() * w * 0.6, py = cy - h * 0.4 + rng() * h * 0.6;
    g.strokeStyle = withAlpha("#1f2f2c", 0.18 + rng() * 0.2); g.lineWidth = 5 + rng() * 8; g.lineCap = "round";
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + w * 0.08 + rng() * 8, py + h * 0.22 + rng() * 10); g.stroke();
  }
  g.restore(); g.restore();
  ink.inkStroke(g, pts.slice(1, 11), { color: INK, width: o.lineW ?? 4.2, alpha: 0.85 * alpha, seed: seed + 1, wobble: 1.1, taper: true, step: 5, passes: 2, pressure: (u) => 0.55 + 0.5 * Math.pow(Math.abs(Math.sin(u * 11 + seed)), 0.8) });
  ink.inkStroke(g, pts.slice(10).concat([pts[0], pts[1]]), { color: INK_SOFT, width: 3.2, alpha: 0.72 * alpha, seed: seed + 2, wobble: 1.1, taper: true, step: 5, passes: 1 });
  // 苔点与草
  for (let i = 0; i < 10; i++) {
    const px = cx - w * 0.38 + rng() * w * 0.76, py = cy - h * 0.62 + rng() * h * 0.26;
    g.fillStyle = withAlpha("#264538", 0.6 * alpha);
    g.beginPath(); g.ellipse(px, py, 2.3 + rng() * 2.6, 1.5 + rng() * 1.5, rng() * 1.2, 0, TAU); g.fill();
  }
  if (o.grass !== false) {
    for (let i = 0; i < 8; i++) {
      const bx = cx - w * 0.4 + rng() * w * 0.8, by = cy - h * 0.1 + rng() * h * 0.36;
      const bh = 10 + rng() * 16;
      ink.inkStroke(g, [[bx, by], [bx + (rng() - 0.5) * 8, by - bh * 0.55], [bx + (rng() - 0.5) * 16, by - bh]], { color: o.grassColor || "#345244", width: 2.1, alpha: 0.7 * alpha, seed: seed + 80 + i, wobble: 0.3, taper: true, step: 3, passes: 1 });
    }
  }
}

function drawSongWaterfall(g, pts, wTop, wBot, seed, o = {}) {
  const D = dense(pts, 8);
  const n = D.length;
  const wf = (u) => lerp(wTop, wBot, u) * (0.82 + 0.18 * Math.sin(u * 13 + seed));
  ribbon(g, D, wf, withAlpha(o.color || "#f2f3e6", 0.92));
  const E = ribbonEdges(D, wf);
  ink.inkStroke(g, E.left, { color: o.edge || "#2c4c50", width: 2.6, alpha: 0.56, seed, wobble: 0.6, taper: true, step: 4, passes: 1 });
  ink.inkStroke(g, E.right, { color: o.edge || "#2c4c50", width: 2.6, alpha: 0.56, seed: seed + 1, wobble: 0.6, taper: true, step: 4, passes: 1 });
  g.save(); g.strokeStyle = withAlpha("#6f9aa0", 0.6); g.lineWidth = 1.3; g.lineCap = "round";
  for (let k = 0; k < 3; k++) {
    const off = (k - 1) * 0.24;
    g.beginPath();
    for (let i = 0; i < n; i += 2) {
      const p = D[i]; const ww = wf(i / (n - 1)) * off;
      if (i === 0) g.moveTo(p[0] + ww, p[1]); else g.lineTo(p[0] + ww, p[1]);
    }
    g.stroke();
  }
  g.restore();
  // 落水白雾
  const last = D[n - 1];
  ink.inkBlob(g, last[0], last[1] + 6, wBot * 2.2, wBot * 1.0, { color: "#f6f2e2", alpha: 0.8, seed: seed + 9, layers: 3, soft: 0.95, points: 14, wobble: 0.2 });
}

/* ============================== 全景手卷：山径、地标与镜头轨道 ============================== */

// 全景图卷的设计坐标范围：比一屏逻辑窗大，镜头沿山径爬升时露出的上方与右侧都有画。
const WIDE_X0 = -420, WIDE_Y0 = -280, WIDE_X1 = 1760, WIDE_Y1 = 1000;
const WIDE_W = WIDE_X1 - WIDE_X0, WIDE_H = WIDE_Y1 - WIDE_Y0;

// 山径在图卷坐标里的中线：山脚平路 → 五段石坡（每段后接平台）。鹈鹕不钉死在图卷 y=842 上，
// 而是让镜头沿山径取样点 (cx, Py(cx)) 取景、把整幅图卷下移 842-Py；小鹈鹕的锚点始终压在路面上。
const WIDE_PATH = [
  [-420, 902], [-330, 881], [-230, 860], [-120, 846], [-30, 842], [40, 842], [80, 842],
  [230, 802], [420, 802],
  [600, 742], [800, 742],
  [1000, 672], [1190, 672],
  [1380, 592], [1560, 592],
  [1740, 522],
];
const WIDE_PATH_D = dense(WIDE_PATH, 12);
function widePathYatX(x) {
  const D = WIDE_PATH_D;
  if (x <= D[0][0]) return D[0][1];
  if (x >= D[D.length - 1][0]) return D[D.length - 1][1];
  let lo = 0, hi = D.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (D[mid][0] <= x) lo = mid; else hi = mid; }
  const a = D[lo], b = D[hi];
  const u = b[0] === a[0] ? 0 : (x - a[0]) / (b[0] - a[0]);
  return a[1] + (b[1] - a[1]) * u;
}

// 全景额外前滚（图卷 px/s）：在舞台卷轴的 296.3px/s 之上再推图卷，让 3.28s 的纯全景走完 842→约620 的爬升。
// 额外前滚自 local 1.2 起平滑加速，0.4s 后匀速；过渡窗内只缩放、不改取样点，所以小鹈鹕始终贴路。
const WIDE_EXTRA_V = 100, WIDE_EXTRA_T0 = 1.2, WIDE_EXTRA_EASE = 0.4;
function wideExtraRoll(local) {
  const u = Math.max(0, local - WIDE_EXTRA_T0), e = WIDE_EXTRA_EASE;
  return WIDE_EXTRA_V * (u < e ? (u * u) / (2 * e) : u - e / 2);
}
function songWideTrack(local, dx) {
  const Qx = 500 - dx;
  const cx = Qx + wideExtraRoll(local);
  const py = widePathYatX(cx);
  const slope = (widePathYatX(cx + 6) - widePathYatX(cx - 6)) / 12;
  return { Qx, cx, py, slope, shiftX: Qx - cx, shiftY: 842 - py };
}

function drawSongWideBg(g) {
  // 温润宣纸与大片留白：铺满整幅图卷（含镜头爬升后露出的上方与右侧）
  ink.xuanPaper(g, WIDE_X0, WIDE_Y0, WIDE_W, WIDE_H, { tone: "#f3ead4", shade: "#e7dabd", fiber: "#a99979", seed: 505, grain: 0.5, silk: false, vignette: 0.06, mottle: 0.5 });
  ink.inkBlob(g, 130, -50, 500, 230, { color: "#bac9bf", alpha: 0.11, seed: 51, layers: 2, soft: 0.96 });
  ink.inkBlob(g, 1130, -70, 520, 240, { color: "#b7c5bc", alpha: 0.12, seed: 52, layers: 2, soft: 0.96 });
  ink.inkBlob(g, 1620, -40, 380, 220, { color: "#c4bda6", alpha: 0.10, seed: 53, layers: 2, soft: 0.96 });
  ink.inkBlob(g, 420, 900, 680, 130, { color: "#b7a37f", alpha: 0.12, seed: 54, layers: 2, soft: 0.96 });
  ink.inkBlob(g, 1380, 880, 560, 120, { color: "#b7a37f", alpha: 0.12, seed: 55, layers: 2, soft: 0.96 });

  // 极淡远山：横贯整幅图卷的天际线
  drawSongMountain(g, [[-420, 556], [-340, 488], [-260, 444], [-180, 466], [-100, 426], [-20, 452], [70, 432], [160, 470], [260, 458], [350, 490], [450, 504], [560, 502], [660, 468], [760, 440], [860, 454], [960, 420], [1050, 448], [1150, 402], [1250, 434], [1340, 388], [1430, 418], [1520, 360], [1610, 398], [1700, 372], [1760, 386], [1760, 660], [-420, 660]], { seed: 11, clipFissures: true, alpha: 0.24, top: "#70929a", mid: "#8fa89e", low: "#b9b49a", dots: 70, lineW: 2.6, blobs: 9, wipes: 12 });
  drawSongMountain(g, [[-420, 666], [-350, 592], [-290, 566], [-230, 604], [-180, 634], [-120, 652], [-60, 640], [0, 656], [70, 676], [130, 670], [200, 700], [270, 706], [330, 702], [386, 736], [-420, 760]], { seed: 12, clipFissures: true, alpha: 0.32, top: "#5c8387", mid: "#7d9b86", low: "#a79978", dots: 70, lineW: 3.0, blobs: 6, wipes: 10 });
  drawSongMountain(g, [[900, 640], [960, 552], [1020, 512], [1080, 494], [1150, 466], [1220, 494], [1300, 466], [1380, 494], [1450, 446], [1540, 474], [1640, 426], [1760, 456], [1760, 760], [900, 760]], { seed: 13, clipFissures: true, alpha: 0.30, top: "#6c9195", mid: "#88a48f", low: "#b3a687", dots: 80, lineW: 3.0, blobs: 8, wipes: 12 });
  // 右侧高峰背后的叠嶂：镜头爬高后从峰腰与峰隙里露出
  drawSongMountain(g, [[980, 520], [1040, 440], [1090, 390], [1140, 410], [1190, 350], [1240, 372], [1290, 310], [1340, 340], [1390, 280], [1440, 318], [1500, 250], [1560, 290], [1620, 230], [1680, 268], [1740, 240], [1760, 250], [1760, 640], [980, 640]], { seed: 14, clipFissures: true, alpha: 0.36, top: "#5d8a98", mid: "#7ba08e", low: "#aa9f80", dots: 110, lineW: 3.2, blobs: 8, wipes: 14 });

  // 主峰——顶天立地的巨碑式山体（峰顶抬进图卷上方，爬高时峰尖才从画框上缘露出）
  drawSongMountain(g, [[486, 720], [498, 650], [516, 560], [510, 482], [532, 408], [526, 330], [548, 240], [560, 150], [572, 60], [566, -10], [582, -80], [606, -138], [636, -172], [666, -186], [700, -176], [734, -140], [758, -92], [776, -28], [790, 36], [802, 104], [806, 170], [798, 236], [814, 300], [812, 378], [826, 452], [824, 520], [842, 590], [864, 650], [880, 705], [868, 740], [486, 752]], { seed: 21, clipFissures: true, alpha: 0.86, dots: 980, lineW: 7.8, fissures: 14, blobs: 28, wipes: 50, split: [0.2, 0.62] });
  // 主峰右肩
  drawSongMountain(g, [[814, 700], [826, 610], [838, 530], [862, 470], [884, 410], [920, 384], [956, 398], [978, 446], [994, 512], [1016, 574], [1040, 630], [1060, 700], [1038, 745], [818, 745]], { seed: 22, clipFissures: true, alpha: 0.78, dots: 260, lineW: 6.0, fissures: 5, blobs: 10, wipes: 16, top: "#356c80", mid: "#547f67", low: "#967650", split: [0.26, 0.62] });
  // 左肩峰
  drawSongMountain(g, [[120, 710], [128, 620], [122, 540], [140, 470], [164, 410], [192, 372], [226, 352], [262, 364], [292, 402], [310, 460], [330, 520], [346, 590], [362, 650], [388, 710], [370, 748], [116, 748]], { seed: 23, clipFissures: true, alpha: 0.74, dots: 210, lineW: 5.4, fissures: 4, blobs: 9, wipes: 14, top: "#3c7181", mid: "#5a876b", low: "#9b7c55", split: [0.3, 0.68] });
  // 主峰左后侧的高岭
  drawSongMountain(g, [[-40, 690], [-16, 610], [10, 540], [42, 470], [72, 414], [102, 390], [138, 404], [164, 452], [184, 520], [206, 588], [226, 650], [246, 700], [230, 748], [-30, 748]], { seed: 24, clipFissures: true, alpha: 0.58, dots: 160, lineW: 4.8, fissures: 3, blobs: 8, wipes: 12, top: "#46788a", mid: "#659076", low: "#a18560", split: [0.34, 0.7] });
  // 左出血侧远峰
  drawSongMountain(g, [[-420, 700], [-390, 620], [-360, 548], [-326, 488], [-286, 448], [-250, 460], [-222, 510], [-198, 578], [-170, 646], [-140, 700], [-150, 748], [-420, 748]], { seed: 25, clipFissures: true, alpha: 0.6, dots: 150, lineW: 4.6, fissures: 3, blobs: 7, wipes: 10, top: "#44788a", mid: "#638f78", low: "#a0855e" });

  // 右侧第一座高峰——上坡尽头的主角山体
  drawSongMountain(g, [[1010, 760], [1032, 680], [1050, 600], [1070, 520], [1088, 440], [1116, 360], [1140, 290], [1166, 220], [1190, 150], [1208, 80], [1224, 20], [1248, -38], [1278, -78], [1310, -96], [1344, -84], [1370, -48], [1392, 10], [1408, 78], [1426, 150], [1440, 226], [1464, 300], [1478, 374], [1496, 448], [1520, 520], [1540, 600], [1560, 680], [1580, 760], [1550, 800], [1040, 800]], { seed: 27, clipFissures: true, alpha: 0.86, dots: 940, lineW: 7.4, fissures: 14, blobs: 28, wipes: 46, split: [0.22, 0.62] });
  // 最右高峰——高处云端的收束（峰顶在画框上方，爬到终点仍压在画框上缘）
  drawSongMountain(g, [[1430, 760], [1460, 680], [1484, 600], [1506, 520], [1532, 442], [1556, 364], [1580, 290], [1606, 218], [1632, 150], [1654, 88], [1670, 26], [1686, -40], [1702, -104], [1720, -158], [1740, -182], [1760, -190], [1760, 780], [1620, 800], [1470, 800]], { seed: 28, clipFissures: true, alpha: 0.82, dots: 620, lineW: 6.8, fissures: 9, blobs: 20, wipes: 32, top: "#336b80", mid: "#538169", low: "#977a55", split: [0.22, 0.62] });

  // 主峰顶的矾头与丛树（随峰顶抬到 y≈-180）
  for (let i = 0; i < 7; i++) {
    const bx = 610 + i * 20 + (i % 2) * 7, by = -148 + (i % 3) * 10;
    g.strokeStyle = withAlpha(INK, 0.5); g.lineWidth = 2.2; g.beginPath(); g.arc(bx, by + 14, 13 + (i % 3) * 4, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
  }
  const summitPines = [[608, -152], [620, -158], [631, -166], [643, -172], [654, -178], [668, -184], [680, -183], [692, -180], [704, -174], [716, -162], [728, -150], [740, -134]];
  for (let i = 0; i < summitPines.length; i++) {
    drawSongPine(g, summitPines[i][0], summitPines[i][1], 30 + (i % 3) * 8, (i % 2 ? 1 : -1) * 3, 200 + i, { w: 3.2, tiers: 3, leafScale: 0.52 });
  }
  const pines27 = [[1262, -66], [1274, -72], [1288, -82], [1302, -92], [1314, -94], [1328, -88], [1342, -82], [1354, -70]];
  for (let i = 0; i < pines27.length; i++) drawSongPine(g, pines27[i][0], pines27[i][1], 24 + (i % 3) * 7, (i % 2 ? 1 : -1) * 2.5, 240 + i, { w: 2.8, tiers: 3, leafScale: 0.48 });
  const pines28 = [[1688, -156], [1700, -160], [1712, -170], [1724, -180], [1736, -182], [1748, -180]];
  for (let i = 0; i < pines28.length; i++) drawSongPine(g, pines28[i][0], pines28[i][1], 22 + (i % 3) * 6, (i % 2 ? 1 : -1) * 2.5, 260 + i, { w: 2.8, tiers: 3, leafScale: 0.48 });

  // 山腰瀑布：主峰右肩裂谷、左肩细瀑、右侧高峰飞瀑
  drawSongWaterfall(g, [[780, 250], [784, 320], [778, 396], [786, 470], [782, 540], [788, 590]], 9, 18, 231);
  drawSongWaterfall(g, [[258, 392], [260, 432], [256, 470], [258, 505]], 4.5, 8, 237, { color: "#edf2e5" });
  drawSongWaterfall(g, [[1330, 196], [1324, 260], [1332, 326], [1326, 404], [1334, 472], [1328, 542]], 6.5, 15, 232);

  // 云雾：自山腰横过，遮断山脚
  ink.inkMist(g, WIDE_X0, 440, WIDE_W, 210, { color: "#f4eddb", alpha: 0.42, seed: 61, bands: 4 });
  ink.inkMist(g, 250, 520, 800, 180, { color: "#f8f2e4", alpha: 0.62, seed: 62, bands: 5 });
  ink.inkMist(g, WIDE_X0, 590, WIDE_W, 190, { color: "#f4eddb", alpha: 0.40, seed: 63, bands: 4 });
  ink.inkMist(g, 1010, 300, 760, 190, { color: "#f8f2e4", alpha: 0.46, seed: 64, bands: 4 });
  ink.inkMist(g, 960, 500, 800, 160, { color: "#f4eddb", alpha: 0.38, seed: 66, bands: 3 });
  // 云头小卷
  inkCurl(g, 360, 590, 26, 2.5, -1, 1.3, { color: "#6e8a84", width: 3.2, alpha: 0.34, seed: 71 });
  inkCurl(g, 420, 610, 20, 0.8, -1, 1.25, { color: "#6e8a84", width: 2.8, alpha: 0.3, seed: 72 });
  inkCurl(g, 880, 580, 24, 2.1, -1, 1.3, { color: "#6e8a84", width: 3.0, alpha: 0.32, seed: 73 });
  inkCurl(g, 1110, 418, 22, 0.5, 1, 1.25, { color: "#6e8a84", width: 2.8, alpha: 0.3, seed: 74 });
  inkCurl(g, 1450, 386, 24, 1.5, -1, 1.3, { color: "#6e8a84", width: 3.0, alpha: 0.3, seed: 75 });
  inkCurl(g, 1640, 330, 20, 0.4, 1, 1.25, { color: "#6e8a84", width: 2.8, alpha: 0.28, seed: 76 });

  // 山径脚下的山坡体：贴着山径中线以下填实，让山道坐在山体上而不是浮在纸面
  const under = [];
  for (let x = WIDE_X0; x <= WIDE_X1; x += 40) under.push([x, widePathYatX(x) + 14 + 6 * Math.sin(x * 0.013 + 1.2)]);
  under.push([WIDE_X1, WIDE_Y1], [WIDE_X0, WIDE_Y1]);
  drawSongMountain(g, under, { seed: 29, clipFissures: true, alpha: 0.58, top: "#6f8f7d", mid: "#9a9876", low: "#b29a72", dots: 260, lineW: 3.4, fissures: 3, blobs: 16, wipes: 24, split: [0.2, 0.56], dry: 0.26 });

  // 山径两侧的苍松怪石：上坡侧扎根在路沿（随后被路面盖住根脚），前景怪石压在路下
  const ay = widePathYatX;
  const upperRock = (x, w, h, seed, alpha = 0.9) => drawSongRock(g, x, ay(x) - 12 - 0.44 * h, w, h, seed, { alpha });
  const lowerRock = (x, w, h, seed, alpha = 0.82) => drawSongRock(g, x, ay(x) + 16 + 0.72 * h, w, h, seed, { alpha });
  const upperPine = (x, off, h, lean, seed, o = {}) => drawSongPine(g, x, ay(x) - off, h, lean, seed, o);
  // 左段山脚
  drawSongPine(g, -230, 800, 300, 20, 341, { w: 11 });
  drawSongPine(g, -120, 806, 220, -14, 342, { w: 8 });
  upperPine(18, 10, 210, -10, 343, { w: 7.5, tiers: 6 });
  upperRock(-34, 150, 78, 303, 0.84);
  // 第一段石坡与平台
  upperRock(170, 150, 84, 302);
  upperRock(300, 190, 92, 301, 0.92);
  upperRock(404, 120, 62, 304, 0.86);
  upperPine(262, 10, 285, -22, 311, { w: 11 });
  upperPine(345, 10, 240, 20, 312, { w: 9.5 });
  lowerRock(320, 220, 110, 321, 0.82);
  lowerRock(212, 150, 80, 322, 0.78);
  // 第二段石坡与平台（主瀑布下方）
  upperRock(500, 170, 86, 303);
  upperRock(690, 240, 100, 305, 0.92);
  upperPine(566, 10, 228, 16, 332, { w: 9 });
  upperPine(648, 10, 296, -22, 333, { w: 11 });
  upperPine(788, 10, 186, 14, 335, { w: 8, tiers: 5, leafScale: 0.9 });
  lowerRock(620, 200, 96, 323, 0.82);
  lowerRock(742, 150, 76, 324, 0.78);
  // 第三段石坡与平台
  upperRock(872, 172, 84, 306);
  upperRock(1090, 230, 96, 307, 0.92);
  upperPine(832, 10, 262, -18, 336, { w: 10.5 });
  upperPine(1030, 10, 290, 20, 338, { w: 11 });
  upperPine(1100, 10, 236, -16, 339, { w: 9 });
  lowerRock(1048, 220, 100, 325, 0.82);
  lowerRock(1164, 160, 78, 326, 0.78);
  // 第四段石坡与高台
  upperRock(1248, 180, 88, 308);
  upperRock(1430, 220, 98, 309, 0.92);
  upperPine(1218, 10, 250, -18, 341, { w: 10 });
  upperPine(1322, 10, 228, 16, 342, { w: 8.8 });
  upperPine(1390, 10, 286, 18, 343, { w: 10.5 });
  upperPine(1466, 10, 236, -16, 344, { w: 9 });
  lowerRock(1270, 200, 100, 327, 0.82);
  lowerRock(1454, 220, 104, 328, 0.82);
  lowerRock(1540, 150, 80, 329, 0.78);
  // 第五段石坡（终点）
  upperRock(1610, 170, 84, 310);
  upperRock(1720, 170, 80, 311);
  upperPine(1592, 10, 250, -18, 346, { w: 10 });
  upperPine(1680, 10, 208, 16, 347, { w: 8.5 });
  lowerRock(1610, 200, 96, 330, 0.82);
  lowerRock(1700, 180, 86, 331, 0.80);

  // 山径：蜿蜒青石路。中线即 WIDE_PATH_D，全程承托小鹈鹕的取样点 (cx, Py(cx))。
  const pd = WIDE_PATH_D;
  const pw = (u) => 24 + 18 * Math.sin(u * Math.PI * 1.15 + 0.25);
  ribbon(g, pd, pw, "rgba(214,196,158,0.92)");
  const Ep = ribbonEdges(pd, pw);
  ink.inkStroke(g, Ep.left, { color: "#4c5a4e", width: 2.6, alpha: 0.55, seed: 361, wobble: 1.3, taper: true, step: 6, passes: 1 });
  ink.inkStroke(g, Ep.right, { color: "#4c5a4e", width: 2.6, alpha: 0.5, seed: 362, wobble: 1.3, taper: true, step: 6, passes: 1 });
  // 青石阶缝
  g.save(); g.strokeStyle = withAlpha("#4a554a", 0.42); g.lineWidth = 1.7; g.lineCap = "round";
  for (let i = 6; i < pd.length - 6; i += 6) {
    const a = Ep.left[i], b = Ep.right[i];
    g.beginPath(); g.moveTo(lerp(a[0], b[0], 0.12), lerp(a[1], b[1], 0.12)); g.lineTo(lerp(a[0], b[0], 0.88), lerp(a[1], b[1], 0.88)); g.stroke();
  }
  g.restore();
  // 石面上的浅色高光
  g.save(); g.strokeStyle = "rgba(250,244,226,0.5)"; g.lineWidth = 2.2; g.lineCap = "round";
  for (let i = 8; i < pd.length - 8; i += 10) {
    const a = Ep.left[i], b = Ep.right[i];
    g.beginPath(); g.moveTo(lerp(a[0], b[0], 0.3), lerp(a[1], b[1], 0.3)); g.lineTo(lerp(a[0], b[0], 0.62), lerp(a[1], b[1], 0.62)); g.stroke();
  }
  g.restore();
  // 路沿苔点、草与小石
  const rngP = seededRandom(363);
  for (let i = 0; i < 100; i++) {
    const k = Math.floor(rngP() * (pd.length - 2)) + 1;
    const edge = rngP() < 0.5 ? Ep.left : Ep.right;
    const x = edge[k][0] + (rngP() - 0.5) * 12, y = edge[k][1] + (rngP() - 0.5) * 8;
    if (rngP() < 0.4) { g.fillStyle = withAlpha("#355442", 0.5); g.beginPath(); g.ellipse(x, y, 3 + rngP() * 3, 2 + rngP() * 2, rngP() * 2, 0, TAU); g.fill(); }
    else { ink.inkStroke(g, [[x, y], [x + (rngP() - 0.5) * 8, y - 8 - rngP() * 10]], { color: "#3d5b48", width: 1.9, alpha: 0.6, seed: 370 + i, wobble: 0.3, taper: true, step: 3, passes: 1 }); }
  }
  // 路下山涧：自岩隙里跌落的细流
  g.save();
  const stream2 = [[1226, 748], [1272, 786], [1310, 828], [1348, 874], [1384, 926], [1420, 982], [1444, 1010]];
  const ds2 = dense(stream2, 12);
  const sw2 = (u) => 8 + 46 * u * u;
  ribbon(g, ds2, sw2, "rgba(183,210,198,0.42)");
  const Es2 = ribbonEdges(ds2, sw2);
  ink.inkStroke(g, Es2.left, { color: "#40666a", width: 2.4, alpha: 0.4, seed: 351, wobble: 1.0, taper: true, step: 6, passes: 1 });
  ink.inkStroke(g, Es2.right, { color: "#40666a", width: 2.4, alpha: 0.4, seed: 352, wobble: 1.0, taper: true, step: 6, passes: 1 });
  const rngS = seededRandom(353);
  g.strokeStyle = withAlpha("#f8f5e8", 0.66); g.lineWidth = 2.0; g.lineCap = "round";
  for (let i = 0; i < 20; i++) {
    const u = 0.25 + rngS() * 0.7;
    const idx = Math.min(ds2.length - 2, Math.floor(u * (ds2.length - 1)));
    const p = ds2[idx];
    const len = 14 + rngS() * 24;
    g.beginPath(); g.moveTo(p[0] - 14 + rngS() * 28, p[1] + rngS() * 20 - 10); g.quadraticCurveTo(p[0], p[1] - 3, p[0] + len, p[1] + 4); g.stroke();
  }
  g.restore();
  // 前景底边坡脚
  drawSongRock(g, -250, 952, 300, 110, 381, { alpha: 0.82 });
  drawSongRock(g, 420, 986, 260, 100, 382, { alpha: 0.78 });
  drawSongRock(g, 900, 962, 280, 100, 383, { alpha: 0.76 });
  drawSongRock(g, 1330, 930, 260, 96, 384, { alpha: 0.78 });
  drawSongRock(g, 1600, 890, 250, 96, 385, { alpha: 0.8 });
  ink.inkMist(g, WIDE_X0, 820, WIDE_W, 170, { color: "#f3ecd9", alpha: 0.22, seed: 65, bands: 3 });
  ink.inkMist(g, WIDE_X0, 690, WIDE_W, 120, { color: "#f3ecd9", alpha: 0.14, seed: 67, bands: 2 });
}

/* ============================== 标题卡 ============================== */

function drawSongTitle(ctx) {
  const x = 40, y = 34, w = 504, h = 152;
  ctx.save();
  ctx.fillStyle = "rgba(40,54,46,0.18)";
  ctx.beginPath(); ctx.roundRect(x + 4, y + 5, w, h, 7); ctx.fill();
  ctx.fillStyle = "rgba(250,246,233,0.94)";
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill();
  ctx.strokeStyle = "#33473f"; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.strokeStyle = "rgba(51,71,63,0.7)"; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.roundRect(x + 5.5, y + 5.5, w - 11, h - 11, 3); ctx.stroke();
  // 青绿小印：山形
  ink.seal(ctx, x + 12, y + 20, 56, "宋", { color: CINNABAR, seed: 15, textColor: "#f8efd9" });
  drawText(ctx, "宋代青绿水墨山水", x + 80, y + 64, { size: 48, family: "kai", weight: "bold", color: "#1d2a25", letterSpacing: 2 });
  drawText(ctx, "Song Blue-and-Green Landscape", x + 82, y + 99, { size: 21.5, family: "latinDisplay", style: "italic", weight: "bold", color: "#3d5046", letterSpacing: 0.8 });
  drawText(ctx, "约 1000 年 · 致敬《溪山行旅图》", x + 82, y + 133, { size: 21, family: "kai", weight: "bold", color: "#2f5a55", letterSpacing: 1.2 });
  // 青绿山形小饰
  const bx = x + w - 46, by = y + 28;
  ctx.fillStyle = "rgba(44,100,122,0.75)"; ctx.beginPath(); ctx.moveTo(bx - 20, by + 16); ctx.lineTo(bx - 6, by - 8); ctx.lineTo(bx + 2, by + 3); ctx.lineTo(bx + 9, by - 2); ctx.lineTo(bx + 20, by + 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(77,127,102,0.75)"; ctx.beginPath(); ctx.moveTo(bx - 14, by + 16); ctx.lineTo(bx - 2, by + 4); ctx.lineTo(bx + 10, by + 16); ctx.closePath(); ctx.fill();
  ctx.restore();
}

/* ============================== 近景：山脚小径（推近后的标准机位） ============================== */

function groundTopAt(x) {
  const ctrl = [[VIEW_L, 874], [-180, 864], [0, 856], [140, 846], [300, 839], [420, 840], [520, 843], [650, 843], [760, 840], [880, 834], [1000, 824], [1120, 813], [1240, 804], [VIEW_R, 796]];
  for (let i = 0; i < ctrl.length - 1; i++) {
    if (x >= ctrl[i][0] && x <= ctrl[i + 1][0]) {
      const u = (x - ctrl[i][0]) / (ctrl[i + 1][0] - ctrl[i][0]);
      return lerp(ctrl[i][1], ctrl[i + 1][1], u);
    }
  }
  return ctrl[ctrl.length - 1][1];
}

function drawSongSign(g) {
  g.save();
  ink.inkStroke(g, [[944, 846], [943, 780], [945, 690]], { color: "#3c2e22", width: 7.2, alpha: 0.9, seed: 601, wobble: 0.6, taper: false, step: 5, passes: 2 });
  g.save(); g.translate(922, 672); g.rotate(-0.035);
  g.fillStyle = "rgba(245,233,205,0.97)"; g.strokeStyle = "#3a2c20"; g.lineWidth = 2.6;
  g.beginPath(); g.roundRect(0, 0, 46, 118, 5); g.fill(); g.stroke();
  g.strokeStyle = "rgba(58,44,32,0.5)"; g.lineWidth = 1; g.beginPath(); g.roundRect(3.5, 3.5, 39, 111, 3); g.stroke();
  const chars = "山脚小径";
  for (let i = 0; i < chars.length; i++) drawText(g, chars[i], 23, 25 + i * 25.5, { size: 21.5, family: "kai", weight: "bold", color: "#30241a", align: "center", baseline: "middle" });
  g.restore();
  // 檐头小盖与红穗
  g.strokeStyle = "#3a2c20"; g.lineWidth = 2.6; g.beginPath(); g.moveTo(912, 676); g.lineTo(978, 670); g.stroke();
  ctxLine(g, 970, 676, 974, 704, "#8f3a2c", 2.6); ctxLine(g, 974, 704, 972, 726, "#8f3a2c", 1.9);
  g.restore();
}

function ctxLine(g, x1, y1, x2, y2, color, lw) { g.strokeStyle = color; g.lineWidth = lw; g.lineCap = "round"; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }

function drawSongCloseBg(g) {
  ink.xuanPaper(g, VIEW_L, 0, VIEW_W, 1000, { tone: "#f3ead4", shade: "#e7dabd", fiber: "#a99979", seed: 505, grain: 0.5, silk: false, vignette: 0.22, mottle: 0.5 });
  ink.inkBlob(g, 180, 520, 380, 200, { color: "#bfc6ad", alpha: 0.12, seed: 56, layers: 2, soft: 0.96 });
  ink.inkBlob(g, 1150, 500, 380, 220, { color: "#b6c5bb", alpha: 0.12, seed: 57, layers: 2, soft: 0.96 });
  ink.inkBlob(g, 540, 720, 480, 130, { color: "#d8cba9", alpha: 0.16, seed: 58, layers: 2, soft: 0.96 });

  // 极淡远峰（留白中的远山）
  drawSongMountain(g, [[60, 390], [120, 352], [190, 326], [268, 334], [348, 356], [430, 338], [520, 354], [604, 332], [690, 352], [770, 380], [840, 412], [900, 470], [40, 480]], { seed: 501, alpha: 0.30, dots: 110, lineW: 3.2, blobs: 6, wipes: 6, fissures: 2 });
  drawSongMountain(g, [[620, 440], [700, 400], [770, 382], [840, 400], [900, 442], [980, 480], [560, 500]], { seed: 503, alpha: 0.24, dots: 60, lineW: 2.8, blobs: 4, wipes: 4, fissures: 1 });

  // 左上崖与右上大崖（青绿）
  drawSongMountain(g, [[VIEW_L, 430], [-330, 340], [-270, 280], [-200, 246], [-120, 206], [-60, 236], [10, 196], [70, 226], [130, 196], [200, 236], [260, 276], [310, 334], [342, 414], [300, 480], [VIEW_L, 480]], { seed: 511, alpha: 0.62, dots: 200, lineW: 5.0, fissures: 4, blobs: 9, wipes: 12, top: "#3b7083", mid: "#5b886d", low: "#9a815e", split: [0.3, 0.68] });
  drawSongMountain(g, [[870, 452], [884, 382], [906, 312], [946, 258], [996, 208], [1052, 158], [1120, 116], [1200, 82], [1290, 58], [VIEW_R, 50], [VIEW_R, 474], [870, 474]], { seed: 521, alpha: 0.78, dots: 360, lineW: 6.0, fissures: 6, blobs: 13, wipes: 20, top: "#2f6a80", mid: "#4e8168", low: "#927a56", split: [0.28, 0.64] });
  drawSongWaterfall(g, [[1096, 132], [1090, 192], [1098, 252], [1092, 322], [1098, 392], [1092, 452]], 11, 24, 531);
  drawSongPine(g, 1012, 220, 124, -12, 541, { w: 5.6, tiers: 4, leafScale: 0.82 });
  drawSongPine(g, 1200, 94, 154, 10, 542, { w: 6.2, tiers: 4, leafScale: 0.9 });
  drawSongPine(g, 172, 232, 124, 8, 543, { w: 5.6, tiers: 4, leafScale: 0.8 });
  // 崖间云雾
  ink.inkMist(g, VIEW_L, 300, VIEW_W, 170, { color: "#f4eddb", alpha: 0.46, seed: 551, bands: 3 });
  ink.inkMist(g, VIEW_L, 424, 1000, 180, { color: "#f8f2e4", alpha: 0.56, seed: 552, bands: 4 });

  // 清溪：自瀑布落下，绕右坡石
  g.save();
  const st = [[1094, 440], [1118, 520], [1150, 600], [1182, 682], [1216, 762], [1252, 832], [1292, 902], [1332, 972], [1360, 1012]];
  const ds = dense(st, 12);
  const sw = (u) => 20 + 74 * u * u;
  ribbon(g, ds, sw, "rgba(168,203,194,0.46)");
  const Es = ribbonEdges(ds, sw);
  ink.inkStroke(g, Es.left, { color: "#3e6367", width: 3.0, alpha: 0.46, seed: 561, wobble: 1.1, taper: true, step: 6, passes: 1 });
  ink.inkStroke(g, Es.right, { color: "#3e6367", width: 3.0, alpha: 0.46, seed: 562, wobble: 1.1, taper: true, step: 6, passes: 1 });
  g.strokeStyle = "rgba(250,247,235,0.75)"; g.lineWidth = 2.3; g.lineCap = "round";
  const rngW = seededRandom(563);
  for (let i = 0; i < 34; i++) {
    const u = rngW(); const k = Math.min(ds.length - 2, Math.floor(u * (ds.length - 1)));
    const p = ds[k]; const off = (rngW() - 0.5) * sw(u) * 0.7;
    const len = 12 + rngW() * 26;
    g.beginPath(); g.moveTo(p[0] + off, p[1]); g.quadraticCurveTo(p[0] + off + len * 0.5, p[1] - 4, p[0] + off + len, p[1] + 2); g.stroke();
  }
  g.restore();

  // 中景苍松与怪石（左右合围，中间留白给鹈鹕）
  drawSongRock(g, 54, 824, 214, 92, 611, { alpha: 0.9 });
  drawSongRock(g, 1086, 822, 236, 102, 612, { alpha: 0.9 });
  drawSongPine(g, -66, 822, 500, -24, 621, { w: 15 });
  drawSongPine(g, 56, 830, 390, -16, 622, { w: 12 });
  drawSongPine(g, -202, 832, 430, 14, 623, { w: 13 });
  drawSongPine(g, 1052, 822, 482, 24, 631, { w: 15 });
  drawSongPine(g, 1164, 830, 402, -10, 632, { w: 12 });
  drawSongPine(g, 1278, 826, 462, 16, 633, { w: 14 });
  drawSongPine(g, 912, 812, 172, -10, 634, { w: 6.5, tiers: 4, leafScale: 0.85 });
  // 前景坡石（压住底角）

  // 山径：青石铺地
  g.save();
  g.beginPath(); g.moveTo(VIEW_L, groundTopAt(VIEW_L) - 4);
  for (let x = VIEW_L; x <= VIEW_R; x += 24) g.lineTo(x, groundTopAt(x));
  g.lineTo(VIEW_R, 1000); g.lineTo(VIEW_L, 1000); g.closePath();
  const gg = g.createLinearGradient(0, 830, 0, 1000);
  gg.addColorStop(0, "rgba(224,208,172,0.94)"); gg.addColorStop(0.5, "rgba(206,188,150,0.92)"); gg.addColorStop(1, "rgba(160,139,103,0.9)");
  g.fillStyle = gg; g.fill();
  g.restore();
  // 石板
  const rng = seededRandom(571);
  for (let row = 0; row < 4; row++) {
    let x = VIEW_L - (row % 2) * 36;
    while (x < VIEW_R) {
      const wSlab = 62 + rng() * 64;
      const y0 = groundTopAt(x + 6) + row * 36 + 2;
      const y1 = y0 + 32 + (rng() - 0.5) * 6;
      const x2 = x + wSlab;
      const pts = [[x + 2 + rng() * 3, y0 + 1 + rng() * 3], [(x + x2) / 2 + (rng() - 0.5) * 10, y0 - 1 + rng() * 2], [x2 - 2 - rng() * 3, y0 + 1 + rng() * 3], [x2 - 3 - rng() * 4, y1 - 2], [(x + x2) / 2 + (rng() - 0.5) * 8, y1 + 1], [x + 3 + rng() * 3, y1 - 1]];
      g.beginPath(); traceSmooth(g, pts, true, 0.22);
      g.fillStyle = rng() < 0.5 ? "rgba(246,237,215,0.22)" : "rgba(112,94,66,0.10)";
      g.fill();
      g.strokeStyle = withAlpha("#4f4a3a", 0.42 + rng() * 0.18); g.lineWidth = 1.6 + rng() * 0.7; g.lineJoin = "round"; g.stroke();
      if (rng() < 0.5) { g.beginPath(); g.moveTo(lerp(x, x2, 0.3 + rng() * 0.4), y0 + 6); g.lineTo(lerp(x, x2, 0.4 + rng() * 0.3), y1 - 5); g.strokeStyle = withAlpha("#4f4a3a", 0.28); g.lineWidth = 1.2; g.stroke(); }
      if (rng() < 0.3) { g.fillStyle = withAlpha("#3b5c46", 0.32); g.beginPath(); g.ellipse(x + rng() * wSlab, y0 + 4 + rng() * 6, 5 + rng() * 7, 2 + rng() * 2, 0, 0, TAU); g.fill(); }
      x = x2;
    }
  }
  // 路缘石线
  const edge = [];
  for (let x = VIEW_L; x <= VIEW_R; x += 22) edge.push([x, groundTopAt(x) + 2 + 1.6 * Math.sin(x * 0.05)]);
  ink.inkStroke(g, edge, { color: "#3f463a", width: 3.8, alpha: 0.7, seed: 581, wobble: 0.8, taper: false, step: 6, passes: 2, pressure: (u) => 0.55 + 0.3 * Math.sin(u * 70) });
  // 轮下淡影
  ink.inkStroke(g, [[296, 848], [354, 852], [416, 848]], { color: "#3c4036", width: 9, alpha: 0.2, seed: 590, wobble: 1.2, taper: true, dry: 0.7, step: 4, passes: 1 });
  ink.inkStroke(g, [[590, 848], [650, 852], [712, 848]], { color: "#3c4036", width: 9, alpha: 0.2, seed: 591, wobble: 1.2, taper: true, dry: 0.7, step: 4, passes: 1 });
  drawSongRock(g, -236, 936, 330, 126, 641, { alpha: 0.86 });
  drawSongRock(g, 1216, 938, 300, 120, 642, { alpha: 0.86 });
  drawSongRock(g, 86, 952, 176, 74, 643, { alpha: 0.78 });
  drawSongRock(g, 880, 958, 138, 60, 644, { alpha: 0.72 });
  // 路沿草、苔、小花
  const rngG = seededRandom(595);
  for (const gx of [-340, -270, -140, -52, 36, 118, 196, 236, 792, 858, 1004, 1080, 1166, 1262, 1338]) {
    const gy = groundTopAt(gx) + 2;
    for (let k = 0; k < 6; k++) {
      const bx = gx + (rngG() - 0.5) * 44, bh = 10 + rngG() * 18;
      ink.inkStroke(g, [[bx, gy], [bx + (rngG() - 0.5) * 8, gy - bh * 0.6], [bx + (rngG() - 0.5) * 15, gy - bh]], { color: "#3b5844", width: 2.0 + rngG() * 1.2, alpha: 0.72, seed: 600 + Math.round(gx) + k * 7, wobble: 0.3, taper: true, step: 3, passes: 1 });
    }
    for (let k = 0; k < 3; k++) {
      const fx = gx + (rngG() - 0.5) * 40, fy = gy - 7 - rngG() * 9;
      g.fillStyle = k % 2 ? "rgba(197,138,72,0.8)" : "rgba(246,238,214,0.9)";
      g.beginPath(); g.arc(fx, fy, 2.0 + rngG() * 1.3, 0, TAU); g.fill();
      g.fillStyle = "rgba(60,80,50,0.5)"; g.beginPath(); g.arc(fx + 1, fy + 1, 0.9, 0, TAU); g.fill();
    }
  }
  // 木牌
  drawSongSign(g);
  // 薄雾
  ink.inkMist(g, VIEW_L, 690, VIEW_W, 150, { color: "#f4eddb", alpha: 0.28, seed: 66, bands: 2 });
  ink.inkMist(g, VIEW_L, 900, VIEW_W, 110, { color: "#efe6d0", alpha: 0.2, seed: 67, bands: 2 });
}

/* ============================== 近景动态：云雾、尘烟、鼻息、汗珠 ============================== */

function softPuff(ctx, x, y, r, alpha, rgb = "238,229,208") {
  if (alpha <= 0.004) return;
  const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, "rgba(" + rgb + "," + alpha.toFixed(3) + ")");
  gr.addColorStop(0.6, "rgba(" + rgb + "," + (alpha * 0.55).toFixed(3) + ")");
  gr.addColorStop(1, "rgba(" + rgb + ",0)");
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

function drawSongCloseMist(ctx, t) {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const y = 300 + i * 132 + 14 * Math.sin(t * 0.5 + i);
    const xoff = 70 * Math.sin(t * 0.32 + i * 2);
    const gr = ctx.createRadialGradient(520 + xoff, y, 20, 520 + xoff, y, 760);
    gr.addColorStop(0, "rgba(248,243,230," + (0.22 - i * 0.04).toFixed(3) + ")");
    gr.addColorStop(0.55, "rgba(248,243,230," + (0.12 - i * 0.02).toFixed(3) + ")");
    gr.addColorStop(1, "rgba(248,243,230,0)");
    ctx.fillStyle = gr; ctx.save(); ctx.translate(520 + xoff, y); ctx.scale(1, 0.16); ctx.translate(-(520 + xoff), -y); ctx.beginPath(); ctx.arc(520 + xoff, y, 760, 0, TAU); ctx.fill(); ctx.restore();
  }
  ctx.restore();
}

function drawSongCloseFx(ctx, pose, t, local, gust2) {
  const gy = pose.groundY;
  // 后轮尘烟（以后轮轴为基准，随 pose 一起被卷轴平移）
  const rearX = pose.wheels.rear.hub.x;
  for (let i = 0; i < 4; i++) {
    const ph = ((t * 1.25 + i * 0.27) % 1);
    const x = rearX - 58 - ph * 88 - i * 5, y = gy - 6 - ph * 20 - i * 2;
    const r = 8 + ph * 20;
    softPuff(ctx, x, y, r, (1 - ph) * 0.42 * (0.8 + 0.2 * gust2));
  }
  inkCurl(ctx, rearX - 96, gy - 5, 13, 2.2, -1, 1.2, { color: INK_SOFT, width: 2.4, alpha: 0.34, seed: 640 });
  // 鼻息小卷
  for (let i = 0; i < 2; i++) {
    const ph = ((t * 0.9 + i * 0.5) % 1);
    const bx = pose.head.billTip.x + 6 + ph * 38, by = pose.head.billTip.y - 8 - ph * 16 - i * 8;
    const a = Math.sin(ph * Math.PI) * 0.5;
    if (a > 0.02) {
      ctx.save(); ctx.strokeStyle = withAlpha(INK_SOFT, a); ctx.lineWidth = 2.2; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(bx, by, 6 + ph * 12, Math.PI * 1.05, Math.PI * 1.85); ctx.stroke();
      ctx.beginPath(); ctx.arc(bx + 9 + ph * 10, by + 3, 4 + ph * 8, Math.PI * 1.1, Math.PI * 1.8); ctx.stroke();
      ctx.restore();
    }
  }
  // 奋力爬坡：汗珠（bar2 高光时飞出）
  const sweat = window01(local, 2.34, 4.2, 0.2);
  if (sweat > 0.01) {
    for (let i = 0; i < 3; i++) {
      const ph = ((t * 1.1 + i * 0.37) % 1);
      const x = pose.head.crown.x - 12 - i * 13 - ph * (22 + i * 8);
      const y = pose.head.crown.y - 22 - Math.sin(ph * Math.PI) * (26 + i * 8) - i * 5;
      const a = Math.sin(ph * Math.PI) * 0.85 * sweat;
      if (a < 0.05) continue;
      ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.rotate(-0.5 - i * 0.15 + ph * 0.8);
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.quadraticCurveTo(5, 1, 0, 6); ctx.quadraticCurveTo(-5, 1, 0, -7); ctx.fillStyle = "#6e9a9c"; ctx.fill(); ctx.strokeStyle = withAlpha(INK, 0.6); ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore();
    }
  }
}

/* ============================== 主体：青绿山水笔法的鹈鹕与车 ============================== */

function songCircle(hub, r, n = 56) {
  const out = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; out.push([hub.x + Math.cos(a) * r, hub.y + Math.sin(a) * r]); }
  return out;
}

function drawSongWheel(ctx, pose, which, t) {
  const w = pose.wheels[which];
  const hub = w.hub;
  const seed = which === "rear" ? 800 : 840;
  // 外胎重墨 + 干笔飞白
  ink.inkStroke(ctx, songCircle(hub, w.r - 3.2), { color: INK, width: 6.6, alpha: 0.93, seed, wobble: 1.0, taper: false, step: 5, passes: 2, pressure: (u) => 0.8 + 0.2 * Math.sin(u * TAU * 5 + 0.5) });
  ink.feibaiStroke(ctx, songCircle(hub, w.r - 3.4), { color: "#9b917b", width: 3.6, alpha: 0.38, seed: seed + 11, wobble: 1.0, dry: 0.72, taper: false, step: 6 });
  ink.inkStroke(ctx, songCircle(hub, w.r - 9.4), { color: INK_SOFT, width: 2.0, alpha: 0.62, seed: seed + 1, wobble: 0.8, taper: false, step: 5, passes: 1 });
  // 轮圈：赭石环 + 墨线
  ctx.save(); ctx.strokeStyle = withAlpha("#8b6543", 0.62); ctx.lineWidth = 7.2; ctx.beginPath(); ctx.arc(hub.x, hub.y, w.rimR - 1.4, 0, TAU); ctx.stroke(); ctx.restore();
  ink.inkStroke(ctx, songCircle(hub, w.rimR - 1), { color: INK, width: 3.2, alpha: 0.9, seed: seed + 2, wobble: 0.9, taper: false, step: 5, passes: 2 });
  ink.inkStroke(ctx, songCircle(hub, w.rimR - 5.8), { color: INK_SOFT, width: 1.4, alpha: 0.66, seed: seed + 3, wobble: 0.6, taper: false, step: 5, passes: 1 });
  // 辐条：干湿浓淡的细笔
  const segs = spokeSegments(pose, which, 18);
  ctx.save(); ctx.lineCap = "round";
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    ctx.strokeStyle = withAlpha(INK, 0.46 + 0.32 * (((i * 7) % 5) / 4));
    ctx.lineWidth = 1.1 + ((i * 3) % 4) * 0.2;
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
  }
  ctx.restore();
  // 花鼓：赭石小鼓
  ctx.save(); ctx.beginPath(); ctx.arc(hub.x, hub.y, 10.2, 0, TAU); ctx.fillStyle = "#bd9663"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.9; ctx.stroke();
  ctx.beginPath(); ctx.arc(hub.x, hub.y, 3.7, 0, TAU); ctx.fillStyle = INK; ctx.fill();
  ctx.strokeStyle = withAlpha(INK_SOFT, 0.7); ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(hub.x, hub.y, 6.8, 0.4, 2.4); ctx.stroke(); ctx.restore();
  // 轮上溅苔
  ctx.save(); ctx.fillStyle = withAlpha("#335445", 0.5);
  for (const a of [seed * 0.13, seed * 0.31, seed * 0.57]) { ctx.beginPath(); ctx.ellipse(hub.x + Math.cos(a) * (w.rimR - 2.2), hub.y + Math.sin(a) * (w.rimR - 2.2), 3.4, 2.2, a, 0, TAU); ctx.fill(); }
  ctx.restore();
}

function songTube(ctx, a, b, width, seed, alpha = 0.92) {
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  ctx.save(); ctx.lineCap = "round";
  ctx.strokeStyle = withAlpha("#89603e", 0.66 * alpha); ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = withAlpha(INK, 0.9 * alpha); ctx.lineWidth = Math.max(1.8, width * 0.34);
  ctx.beginPath(); ctx.moveTo(a.x + nx * width * 0.16, a.y + ny * width * 0.16); ctx.lineTo(b.x + nx * width * 0.16, b.y + ny * width * 0.16); ctx.stroke();
  ctx.restore();
  // 飞白提亮
  ink.feibaiStroke(ctx, [[a.x - nx * width * 0.24 + dx * 0.1, a.y - ny * width * 0.24 + dy * 0.1], [(a.x + b.x) / 2 - nx * width * 0.26, (a.y + b.y) / 2 - ny * width * 0.26], [b.x - nx * width * 0.24 - dx * 0.1, b.y - ny * width * 0.24 - dy * 0.1]], { color: "#eadfc7", width: Math.max(1.5, width * 0.23), alpha: 0.5 * alpha, seed, wobble: 0.5, dry: 0.72, taper: true, step: 4 });
}

function drawSongPedal(ctx, p, scale = 1, alpha = 1) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.scale(scale, scale); ctx.globalAlpha *= alpha;
  ctx.beginPath(); ctx.roundRect(-17, -5, 34, 10, 3); ctx.fillStyle = "#b28a58"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = withAlpha(INK, 0.65); ctx.lineWidth = 1.2;
  for (let x = -10; x <= 10; x += 5) { ctx.beginPath(); ctx.moveTo(x, -3.4); ctx.lineTo(x, 3.4); ctx.stroke(); }
  ctx.restore();
}

function drawSongBike(ctx, pose, t) {
  const b = pose.bike;
  songTube(ctx, b.bb, b.pedalFar, 5.0, 901, 0.62);
  drawSongPedal(ctx, b.pedalFar, 0.92, 0.78);
  drawSongWheel(ctx, pose, "rear", t);
  drawSongWheel(ctx, pose, "front", t);
  // 前叉
  ink.inkStroke(ctx, b.forkPts, { color: INK, width: 7.6, alpha: 0.94, seed: 910, wobble: 0.6, taper: true, step: 5, passes: 2, pressure: (u) => 0.5 + 0.6 * Math.sin(Math.PI * (0.12 + 0.8 * u)) });
  ink.feibaiStroke(ctx, b.forkPts, { color: "#8a6b4b", width: 3.0, alpha: 0.42, seed: 911, wobble: 0.5, dry: 0.7, taper: true, step: 4 });
  // 车架管
  let ti = 0;
  for (const tb of b.tubes) {
    if (tb.kind === "crankNear" || tb.kind === "crankFar") continue;
    const thin = tb.kind === "chainstay" || tb.kind === "seatstay" || tb.kind === "seatpost" || tb.kind === "stem";
    songTube(ctx, tb.a, tb.b, thin ? tb.w * 0.92 : tb.w * 1.04, 920 + ti++, 0.94);
  }
  // 节点
  for (const p of [b.seatTop, b.headTop, b.headBottom, b.bb, b.rearHub, b.frontHub]) {
    ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, 5.4, 0, TAU); ctx.fillStyle = "#cbaa78"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke(); ctx.restore();
  }
  // 链条
  ctx.save(); ctx.strokeStyle = withAlpha(INK, 0.84); ctx.lineWidth = 2.3; ctx.lineCap = "round"; ctx.setLineDash([5.4, 3.5]); ctx.lineDashOffset = -b.chain.phase;
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke();
  ctx.restore();
  // 牙盘
  ctx.save(); ctx.translate(b.bb.x, b.bb.y);
  ctx.strokeStyle = withAlpha("#89603e", 0.7); ctx.lineWidth = 6.8; ctx.beginPath(); ctx.arc(0, 0, b.chainringR - 2.2, 0, TAU); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.stroke();
  ctx.strokeStyle = withAlpha(INK_SOFT, 0.8); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, 0, b.chainringR - 7, 0, TAU); ctx.stroke();
  ctx.save(); ctx.rotate(pose.crankAngle);
  ctx.strokeStyle = withAlpha(INK, 0.9); ctx.lineWidth = 1.6;
  for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (b.chainringR - 1), Math.sin(a) * (b.chainringR - 1)); ctx.lineTo(Math.cos(a) * (b.chainringR + 2.6), Math.sin(a) * (b.chainringR + 2.6)); ctx.stroke(); }
  ctx.strokeStyle = INK; ctx.lineWidth = 4.2;
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6); ctx.lineTo(Math.cos(a) * (b.chainringR - 7), Math.sin(a) * (b.chainringR - 7)); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(0, 0, 4.8, 0, TAU); ctx.fillStyle = INK; ctx.fill();
  ctx.restore();
  ctx.restore();
  // 飞轮
  ctx.save(); ctx.translate(b.rearHub.x, b.rearHub.y); ctx.rotate(pose.wheelAngle);
  ctx.strokeStyle = INK; ctx.lineWidth = 3.0; ctx.beginPath(); ctx.arc(0, 0, b.cogR, 0, TAU); ctx.stroke();
  ctx.lineWidth = 1.4; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (b.cogR + 0.8), Math.sin(a) * (b.cogR + 0.8)); ctx.lineTo(Math.cos(a) * (b.cogR + 3.4), Math.sin(a) * (b.cogR + 3.4)); ctx.stroke(); }
  ctx.restore();
  // 车座：赭皮鞍
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, b.saddlePath, true, 0.5); ctx.fillStyle = "#a06f45"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3.2; ctx.lineJoin = "round"; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.saddlePath[1][0] + 8, b.saddlePath[1][1] + 2.5); ctx.quadraticCurveTo(b.saddlePath[3][0], b.saddlePath[3][1] + 1, b.saddlePath[4][0] - 4, b.saddlePath[4][1] - 0.5); ctx.strokeStyle = withAlpha("#f0dcb4", 0.7); ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
  // 车把
  ink.inkStroke(ctx, b.handlebarPts, { color: INK, width: 6.6, alpha: 0.94, seed: 960, wobble: 0.5, taper: false, step: 5, passes: 2 });
  ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 8.8; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(b.gripNear.x - 3, b.gripNear.y + 1); ctx.lineTo(b.handlebarPts[0][0] + 3, b.handlebarPts[0][1]); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.handlebarPts[4][0] - 2, b.handlebarPts[4][1]); ctx.lineTo(b.gripFar.x + 3, b.gripFar.y + 1); ctx.stroke(); ctx.restore();
  // 车铃：赭铜小铃
  ctx.save(); ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 6.8, 0, TAU); ctx.fillStyle = "#c99755"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(b.bell.x - 1.8, b.bell.y - 2, 2.2, 0, TAU); ctx.strokeStyle = "rgba(250,240,214,0.8)"; ctx.lineWidth = 1.4; ctx.stroke(); ctx.restore();
  // 近侧曲柄和踏板
  songTube(ctx, b.bb, b.pedalNear, 5.6, 971, 0.94);
  drawSongPedal(ctx, b.pedalNear, 1, 1);
}

function drawSongLeg(ctx, pose, side, seed, mini) {
  const leg = pose.legs[side];
  const near = side === "near";
  // 线性加密 hip→knee→foot
  const pts = [];
  for (let i = 0; i < 2; i++) {
    const a = i === 0 ? leg.hip : leg.knee, bpt = i === 0 ? leg.knee : leg.foot;
    const n = Math.max(3, Math.ceil(Math.hypot(bpt.x - a.x, bpt.y - a.y) / 7));
    for (let k = 0; k < n; k++) pts.push([lerp(a.x, bpt.x, k / n), lerp(a.y, bpt.y, k / n)]);
  }
  pts.push([leg.foot.x, leg.foot.y]);
  const widthAt = (u) => { const v = u * 2; return v < 1 ? lerp(23, 16, v) : lerp(16, 9, v - 1); };
  const E = ribbonEdges(pts, widthAt);
  ribbon(ctx, pts, widthAt, near ? "rgba(222,171,104,0.94)" : "rgba(190,150,100,0.82)");
  const lw = near ? 3.0 : 2.1, a = near ? 0.92 : 0.62;
  ink.inkStroke(ctx, E.left, { color: INK, width: lw, alpha: a, seed: seed + 1, wobble: 0.55, taper: true, step: 4, passes: 1, pressure: (u) => 0.6 + 0.5 * Math.sin(Math.PI * u) });
  ink.inkStroke(ctx, E.right, { color: INK, width: lw, alpha: a, seed: seed + 2, wobble: 0.55, taper: true, step: 4, passes: 1, pressure: (u) => 0.6 + 0.5 * Math.sin(Math.PI * u) });
  ctx.save(); ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, near ? 8.8 : 7.2, 0, TAU); ctx.fillStyle = "#d19d62"; ctx.fill(); ctx.strokeStyle = withAlpha(INK, a); ctx.lineWidth = near ? 2.7 : 2.0; ctx.stroke(); ctx.restore();
  // 蹼足
  const web = leg.web.slice(1);
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, web, true, 0.3); ctx.fillStyle = near ? "#dba769" : "#c79a66"; ctx.fill(); ctx.strokeStyle = withAlpha(INK, a); ctx.lineWidth = near ? 2.8 : 2.0; ctx.lineJoin = "round"; ctx.stroke();
  ctx.strokeStyle = withAlpha(INK, a * 0.78); ctx.lineWidth = near ? 1.7 : 1.2; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(leg.foot.x - 2, leg.foot.y - 3); ctx.quadraticCurveTo(leg.foot.x + 12, leg.foot.y - 5, leg.foot.x + 27, leg.toe.y - 1); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(leg.foot.x, leg.foot.y + 1); ctx.quadraticCurveTo(leg.foot.x + 14, leg.foot.y + 1, leg.foot.x + 30, leg.toe.y + 2); ctx.stroke();
  ctx.restore();
  if (near && !mini) {
    // 大腿根蓬松羽（白羽覆根）
    for (let i = 0; i < 3; i++) {
      const bx = leg.hip.x - 6 - i * 3, by = leg.hip.y + 3 + i * 4;
      ink.inkStroke(ctx, [[bx, by], [bx - 15, by + 7], [bx - 23 + i * 2, by + 17 + i * 2]], { color: INK, width: 2.6, alpha: 0.8, seed: seed + 40 + i, wobble: 0.5, taper: true, step: 4, passes: 1 });
    }
  }
}

function drawSongHead(ctx, pose, t, local, mini) {
  const h = pose.head;
  ctx.save();
  ctx.beginPath(); traceSmooth(ctx, h.silhouette, true, 0.5); ctx.fillStyle = PAPER_HI; ctx.fill();
  ctx.save(); ctx.clip();
  // 喉囊：赭黄晕染
  ctx.beginPath(); traceSmooth(ctx, h.pouch, true, 0.5); ctx.fillStyle = "rgba(222,160,90,0.46)"; ctx.fill();
  const pg = ctx.createLinearGradient(h.center.x + 10, h.center.y + 20, h.center.x + 200, h.center.y + 100);
  pg.addColorStop(0, "rgba(194,128,64,0.06)"); pg.addColorStop(1, "rgba(160,96,44,0.46)");
  ctx.fillStyle = pg; ctx.beginPath(); traceSmooth(ctx, h.pouch, true, 0.5); ctx.fill();
  // 上喙：赭石
  ctx.beginPath(); ctx.moveTo(h.upperBill[0][0], h.upperBill[0][1]); for (let i = 1; i < h.upperBill.length; i++) ctx.lineTo(h.upperBill[i][0], h.upperBill[i][1]); ctx.closePath();
  ctx.fillStyle = "rgba(214,158,86,0.55)"; ctx.fill();
  const bg2 = ctx.createLinearGradient(h.billBase.x, h.billBase.y, h.billTip.x, h.billTip.y);
  bg2.addColorStop(0, "rgba(150,90,44,0)"); bg2.addColorStop(1, "rgba(132,76,36,0.4)");
  ctx.fillStyle = bg2; ctx.fill();
  // 头顶花青淡染
  const hg = ctx.createLinearGradient(h.center.x - 30, h.center.y - 44, h.center.x + 14, h.center.y + 70);
  hg.addColorStop(0, "rgba(58,96,100,0.32)"); hg.addColorStop(0.6, "rgba(80,120,110,0)"); hg.addColorStop(1, "rgba(120,100,70,0.18)");
  ctx.fillStyle = hg; ctx.fillRect(h.center.x - 143, h.center.y - 68, 240, 240);
  // 喉囊折纹
  const po = h.pouch;
  for (let i = 0; i < 3; i++) {
    const a = po[2 + i], b2 = po[8 + i], c2 = po[10 + i];
    ctx.beginPath(); ctx.moveTo(a[0], a[1] + 2); ctx.quadraticCurveTo(b2[0] - 12, b2[1] + 5 + i * 2, c2[0], c2[1] - 2 - i * 3); ctx.strokeStyle = withAlpha("#6a4726", 0.5); ctx.lineWidth = 1.8; ctx.lineCap = "round"; ctx.stroke();
  }
  ctx.restore();
  // 轮廓：苍劲中锋
  ink.inkStroke(ctx, dense(h.silhouette, 4, true), { color: INK, width: 5.4, alpha: 0.96, seed: 951, wobble: 0.85, taper: false, step: 4.5, passes: 2, pressure: (u) => 0.55 + 0.45 * Math.pow(Math.abs(Math.sin(u * Math.PI * 3.5 + 0.7)), 1.1) + 0.1 * Math.sin(u * TAU * 11) });
  ink.feibaiStroke(ctx, dense(h.silhouette, 5, true), { color: "#7f908a", width: 2.6, alpha: 0.36, seed: 952, wobble: 0.8, dry: 0.72, taper: false, step: 7 });
  ink.inkStroke(ctx, h.lowerBill.slice(0, 6), { color: INK, width: 2.8, alpha: 0.9, seed: 953, wobble: 0.45, taper: true, step: 4, passes: 1 });
  ink.inkStroke(ctx, h.lowerBill.slice(5), { color: INK, width: 2.3, alpha: 0.8, seed: 954, wobble: 0.45, taper: true, step: 4, passes: 1 });
  // 喙脊、鼻孔
  const ub = h.upperBill;
  ink.inkStroke(ctx, [[ub[0][0] + 10, ub[0][1] + 5], [(ub[2][0] + ub[3][0]) / 2, ub[2][1] + 5], [ub[5][0] - 12, ub[5][1] - 4]], { color: "#5c3d22", width: 2.0, alpha: 0.62, seed: 955, wobble: 0.45, taper: true, step: 4, passes: 1 });
  ctx.save(); ctx.beginPath(); ctx.ellipse(h.billBase.x + 29, h.billBase.y - 10, 5.8, 2.2, 0.22, 0, TAU); ctx.fillStyle = withAlpha(INK, 0.76); ctx.fill(); ctx.restore();
  // 颈羽短撇
  ctx.save(); ctx.strokeStyle = withAlpha(INK_SOFT, 0.56); ctx.lineWidth = 1.9; ctx.lineCap = "round";
  const nk = pose.neck.points;
  for (let i = 2; i < 6; i++) { const p = nk[i]; ctx.beginPath(); ctx.moveTo(p.x - p.w * 0.5, p.y - 2); ctx.quadraticCurveTo(p.x - p.w * 0.92, p.y + 6, p.x - p.w * 1.05, p.y + 14); ctx.stroke(); }
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(h.center.x - 26 + i * 6, h.center.y - 14 + i * 4); ctx.quadraticCurveTo(h.center.x - 16 + i * 6, h.center.y - 8 + i * 4, h.center.x - 6 + i * 6, h.center.y - 12 + i * 4); ctx.stroke(); }
  ctx.restore();
  // 冠羽三绺（赭墨）
  for (let k = 0; k < 3; k++) {
    const bx = h.crown.x - 3 + k * 3, by = h.crown.y - 3 + k * 2;
    const sw = Math.sin(t * 3.0 + k * 1.2) * 3.8;
    const guide = [[bx, by], [bx - 13 - k * 3, by - 16 - k * 4], [bx - 30 - k * 8, by - 24 - k * 5 + sw * 0.5], [bx - 46 - k * 10, by - 19 - k * 6 + sw], [bx - 55 - k * 10, by - 28 - k * 6 + sw * 0.7]];
    const D = dense(guide, 4);
    const wf = (u) => (7.6 - k * 1.1) * (0.3 + 0.7 * Math.pow(Math.sin(Math.PI * clamp(0.05 + u * 0.92, 0, 1)), 0.6));
    ribbon(ctx, D, wf, "#cfa36a");
    const E = ribbonEdges(D, wf);
    ink.inkStroke(ctx, E.left, { color: INK, width: 2.3, alpha: 0.88, seed: 960 + k * 3, wobble: 0.5, taper: true, step: 4, passes: 1 });

    ink.inkStroke(ctx, guide, { color: "#6f4d2c", width: 1.2, alpha: 0.55, seed: 962 + k * 3, wobble: 0.3, taper: true, step: 4, passes: 1 });
  }
  // 眼
  const ex = h.eye.x, ey = h.eye.y;
  const blink = Math.max(pulse(local, 0.6, 0.045), pulse(local, 3.28, 0.05));
  ctx.save();
  if (blink > 0.55) {
    ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(ex - 10, ey - 1); ctx.quadraticCurveTo(ex, ey + 5, ex + 10, ey - 2); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(ex, ey, h.eyeR + 3.4, 0, TAU); ctx.fillStyle = PAPER_HI; ctx.fill();
    ctx.beginPath(); ctx.arc(ex, ey, h.eyeR + 0.2, 0, TAU); ctx.fillStyle = "#e2b061"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.3; ctx.stroke();
    ctx.beginPath(); ctx.arc(ex + 1.4, ey + 0.4, h.pupilR + 0.8, 0, TAU); ctx.fillStyle = INK; ctx.fill();
    ctx.beginPath(); ctx.arc(ex - 0.4, ey - 1.7, 1.4, 0, TAU); ctx.fillStyle = PAPER_HI; ctx.fill();
    ctx.beginPath(); ctx.arc(ex, ey, h.eyeR + 6.6, Math.PI * 1.1, Math.PI * 1.88); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.stroke();
  }
  ctx.restore();
  // 颊羽
  ink.inkStroke(ctx, [[ex - 17, ey + 10], [ex - 15, ey + 19], [ex - 24, ey + 24]], { color: INK_SOFT, width: 2.0, alpha: 0.64, seed: 966, wobble: 0.3, taper: true, step: 4, passes: 1 });
  ink.inkStroke(ctx, [[ex - 7, ey + 13], [ex - 3, ey + 22], [ex - 11, ey + 28]], { color: INK_SOFT, width: 2.0, alpha: 0.58, seed: 967, wobble: 0.3, taper: true, step: 4, passes: 1 });
  ctx.restore();
}

function drawSongWingNear(ctx, pose, t, local, mini) {
  const w = pose.wings.near;
  // 披风羽：三片带青绿晕染的阔羽
  for (let k = 0; k < 3; k++) {
    const r0 = [w.shoulder.x - 12 - k * 5, w.shoulder.y + 15 + k * 9];
    const sw = Math.sin(t * 3.0 + k * 1.1) * (4.5 + 1.5 * Math.sin(t * 0.7 + k));
    const guide = [r0, [r0[0] - 36, r0[1] - 7 + k * 6], [r0[0] - 82 - k * 6, r0[1] + 3 + k * 11 + sw], [r0[0] - 124 - k * 6, r0[1] + 21 + k * 13 + sw * 1.25]];
    const D = dense(guide, 5);
    const wf = (u) => (18 - k * 2.8) * Math.pow(Math.sin(Math.PI * clamp(0.1 + 0.88 * u, 0, 1)), 0.55) * (1 - 0.24 * u) + 1.0;
    ribbon(ctx, D, wf, PAPER_HI);
    const E = ribbonEdges(D, wf);
    // 青绿洗染：沿羽身淡入羽尖
    const tip = D[D.length - 1], rt = D[0];
    const gr = ctx.createLinearGradient(rt[0], rt[1], tip[0], tip[1]);
    gr.addColorStop(0, "rgba(110,150,140,0)"); gr.addColorStop(0.62, "rgba(96,140,133,0.24)"); gr.addColorStop(1, "rgba(58,105,108,0.62)");
    ctx.save(); ctx.beginPath(); ctx.moveTo(E.left[0][0], E.left[0][1]); for (let i = 1; i < E.left.length; i++) ctx.lineTo(E.left[i][0], E.left[i][1]); for (let i = E.right.length - 1; i >= 0; i--) ctx.lineTo(E.right[i][0], E.right[i][1]); ctx.closePath(); ctx.fillStyle = gr; ctx.fill(); ctx.restore();
    ink.inkStroke(ctx, E.left, { color: INK, width: 2.9, alpha: 0.9, seed: 970 + k * 3, wobble: 0.6, taper: true, step: 4, passes: 1 });
    ink.inkStroke(ctx, E.right, { color: INK, width: 2.9, alpha: 0.9, seed: 971 + k * 3, wobble: 0.6, taper: true, step: 4, passes: 1 });
    ink.inkStroke(ctx, guide, { color: INK_SOFT, width: 1.5, alpha: 0.56, seed: 972 + k * 3, wobble: 0.4, taper: true, step: 4, passes: 1 });
    ctx.save(); ctx.strokeStyle = withAlpha(INK_SOFT, 0.42); ctx.lineWidth = 1.15; ctx.lineCap = "round";
    for (let j = 0; j < 5; j++) { const u = 0.38 + j * 0.11; const p = D[Math.floor(u * (D.length - 1))]; ctx.beginPath(); ctx.moveTo(p[0] + 3, p[1] - 4); ctx.lineTo(p[0] - 9, p[1] + 8); ctx.stroke(); }
    ctx.restore();
  }
  // 五根主飞羽：纸白→花青渐染
  for (let i = 0; i < w.feathers.length; i++) {
    const f = w.feathers[i];
    ctx.save();
    const fp = featherPath(f);
    const fg = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]);
    fg.addColorStop(0, "#faf5e6"); fg.addColorStop(0.5, "#e7e8d8"); fg.addColorStop(1, "#6a918c");
    ctx.fillStyle = fg; ctx.fill(fp);
    ctx.strokeStyle = withAlpha(INK, 0.9); ctx.lineWidth = 2.7; ctx.lineJoin = "round"; ctx.stroke(fp);
    const cm = [(f.ctrlTop[0] + f.ctrlBottom[0]) / 2, (f.ctrlTop[1] + f.ctrlBottom[1]) / 2];
    const rib = [];
    for (let k = 0; k <= 10; k++) { const u = k / 10, v = 1 - u; rib.push([v * v * f.root[0] + 2 * v * u * cm[0] + u * u * f.tip[0], v * v * f.root[1] + 2 * v * u * cm[1] + u * u * f.tip[1]]); }
    if (!mini) {
      ctx.strokeStyle = withAlpha("#274744", 0.42); ctx.lineWidth = 1.15; ctx.lineCap = "round";
      for (let k = 1; k < rib.length - 1; k++) {
        const p = rib[k], q = rib[k + 1];
        let tx = q[0] - p[0], ty = q[1] - p[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        let nx = -ty, ny = tx;
        if ((f.ctrlBottom[0] - f.root[0]) * nx + (f.ctrlBottom[1] - f.root[1]) * ny < 0) { nx = -nx; ny = -ny; }
        const bl = 6 + 8 * Math.sin((k / rib.length) * Math.PI);
        ctx.beginPath(); ctx.moveTo(p[0] + nx * 1.5, p[1] + ny * 1.5); ctx.lineTo(p[0] + nx * bl - tx * 4, p[1] + ny * bl - ty * 4); ctx.stroke();
      }
    }
    ink.inkStroke(ctx, rib, { color: INK_SOFT, width: 1.9, alpha: 0.7, seed: 980 + i, wobble: 0.35, taper: true, step: 4, passes: 1 });
    ctx.restore();
  }
  // 翼臂覆盖羽
  const path = wingPath(pose, "near");
  ctx.save(); ctx.fillStyle = PAPER_HI; ctx.fill(path);
  ctx.save(); ctx.clip(path);
  const cov = ctx.createLinearGradient(w.shoulder.x - 30, w.shoulder.y - 20, w.wrist.x + 10, w.wrist.y + 30);
  cov.addColorStop(0, "rgba(120,150,136,0.05)"); cov.addColorStop(0.6, "rgba(120,150,136,0.22)"); cov.addColorStop(1, "rgba(76,118,110,0.46)");
  let wx0 = Infinity, wy0 = Infinity, wx1 = -Infinity, wy1 = -Infinity;
  for (const q of w.outline) { wx0 = Math.min(wx0, q[0]); wy0 = Math.min(wy0, q[1]); wx1 = Math.max(wx1, q[0]); wy1 = Math.max(wy1, q[1]); }
  ctx.fillStyle = cov; ctx.fillRect(wx0 - 24, wy0 - 24, wx1 - wx0 + 48, wy1 - wy0 + 48);
  ctx.strokeStyle = withAlpha(INK_SOFT, 0.58); ctx.lineWidth = 2.0; ctx.lineCap = "round";
  for (let i = 0; i < 4; i++) {
    const bx = w.elbow.x - 6 + i * 8, by = w.elbow.y + 2 + i * 6;
    ctx.beginPath(); ctx.moveTo(bx - 10, by - 2); ctx.quadraticCurveTo(bx - 2, by + 12, bx + 14, by + 8); ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const u = i / 4;
    const px = lerp(w.shoulder.x - 6, w.wrist.x - 10, u), py = lerp(w.shoulder.y, w.wrist.y - 26, u);
    ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + 10, py + 12, px + 2, py + 22 + i * 2); ctx.stroke();
  }
  ctx.restore();
  ink.inkStroke(ctx, dense(w.outline, 5, true), { color: INK, width: 5.0, alpha: 0.96, seed: 981, wobble: 0.8, taper: false, step: 4.5, passes: 2, pressure: (u) => 0.57 + 0.46 * Math.pow(Math.abs(Math.sin(u * Math.PI * 2.2 + 0.3)), 1.2) });
  ink.feibaiStroke(ctx, dense(w.outline, 5, true), { color: "#7c9088", width: 2.4, alpha: 0.34, seed: 982, wobble: 0.7, dry: 0.72, taper: false, step: 7 });
  ctx.restore();
}

function drawSongRig(ctx, pose, t, local, mini) {
  const w = pose.wings;
  // 远侧翼：花青淡染
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, w.far.outline, true, 0.5); ctx.fillStyle = "rgba(72,110,108,0.34)"; ctx.fill(); ctx.restore();
  ink.inkStroke(ctx, dense(w.far.outline, 5, true), { color: INK_SOFT, width: 3.0, alpha: 0.66, seed: 801, wobble: 0.9, taper: false, step: 5, passes: 1 });
  ink.inkStroke(ctx, [[w.far.shoulder.x, w.far.shoulder.y], [w.far.elbow.x, w.far.elbow.y], [w.far.wrist.x, w.far.wrist.y]], { color: INK_SOFT, width: 2.0, alpha: 0.48, seed: 802, wobble: 0.5, taper: true, step: 5, passes: 1 });
  drawSongLeg(ctx, pose, "far", 810, mini);
  drawSongBike(ctx, pose, t);
  // 尾羽
  const tl = pose.tail;
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, tl.outline, true, 0.55); ctx.fillStyle = PAPER_HI; ctx.fill();
  ctx.save(); ctx.clip();
  const tb = tl.base;
  const tg = ctx.createLinearGradient(tb.x - 10, tb.y - 6, tb.x - 100, tb.y - 6);
  tg.addColorStop(0, "rgba(60,104,102,0)"); tg.addColorStop(1, "rgba(50,94,98,0.46)");
  ctx.fillStyle = tg; ctx.fillRect(tb.x - 112, tb.y - 56, 130, 110); ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 3.8; ctx.lineJoin = "round"; ctx.stroke(); ctx.restore();
  for (const idx of [2, 5, 7, 9]) {
    const tip = tl.outline[idx];
    ink.inkStroke(ctx, [[tl.base.x, tl.base.y], [(tl.base.x + tip[0]) / 2, (tl.base.y + tip[1]) / 2 - 3], tip], { color: INK_SOFT, width: 2.3, alpha: 0.62, seed: 840 + idx, wobble: 0.5, taper: true, step: 4, passes: 1 });
  }
  // 身体
  const body = bodyPath(pose);
  const cx = pose.body.center.x, cy = pose.body.center.y;
  ctx.save(); ctx.fillStyle = PAPER_HI; ctx.fill(body);
  ctx.save(); ctx.clip(body);
  // 赭石暖染 + 花青阴影
  const bg = ctx.createLinearGradient(cx - 100, cy - 70, cx + 70, cy + 100);
  bg.addColorStop(0, "rgba(200,170,120,0)"); bg.addColorStop(0.5, "rgba(196,160,104,0.16)"); bg.addColorStop(1, "rgba(154,112,68,0.42)");
  ctx.fillStyle = bg; ctx.fillRect(cx - 180, cy - 140, 360, 280);
  const bb = ctx.createLinearGradient(cx - 120, cy, cx - 10, cy + 80);
  bb.addColorStop(0, "rgba(60,104,108,0.38)"); bb.addColorStop(1, "rgba(70,116,110,0)");
  ctx.fillStyle = bb; ctx.fillRect(cx - 180, cy - 140, 360, 280);
  ink.inkBlob(ctx, cx + 20, cy + 60, 90, 44, { color: "#7b9a8a", alpha: 0.18, seed: 834, layers: 2, soft: 0.95, points: 12 });
  // 腹羽：短促撇笔
  for (let row = 0; row < 3; row++) {
    const n = 6 - row;
    for (let k = 0; k < n; k++) {
      const bx = cx - 58 + k * (112 / (n - 1)) + row * 7 + (row === 1 ? 4 : 0);
      const by = cy + 2 + row * 24 + 5 * Math.sin(k * 1.7 + row * 0.8);
      ctx.strokeStyle = withAlpha(INK_SOFT, 0.62); ctx.lineWidth = 2.6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(bx - 14, by - 6); ctx.quadraticCurveTo(bx + 1, by + 11, bx + 18, by - 5); ctx.stroke();
      ctx.strokeStyle = withAlpha("#f7f1df", 0.55); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(bx - 8, by - 3); ctx.quadraticCurveTo(bx + 1, by + 4, bx + 10, by - 1); ctx.stroke();
    }
  }
  // 背后飞白干笔
  ctx.globalAlpha *= 0.5;
  ink.feibaiStroke(ctx, [[cx - 88, cy - 46], [cx - 56, cy - 62], [cx - 18, cy - 66]], { color: "#5e7a72", width: 5, alpha: 0.5, seed: 835, wobble: 1.3, dry: 0.75, taper: true, step: 5 });
  ctx.globalAlpha /= 0.5;
  ctx.restore();
  ink.inkStroke(ctx, dense(pose.body.outline, 5, true), { color: INK, width: 5.8, alpha: 0.96, seed: 831, wobble: 0.95, taper: false, step: 5, passes: 2, pressure: (u) => 0.54 + 0.46 * Math.pow(Math.abs(Math.sin(u * Math.PI * 2.5 + 0.55)), 1.2) + 0.12 * Math.sin(u * TAU * 8) });
  ink.feibaiStroke(ctx, dense(pose.body.outline, 6, true), { color: "#82948c", width: 2.8, alpha: 0.32, seed: 832, wobble: 0.8, dry: 0.74, taper: false, step: 8 });
  ctx.restore();
  drawSongHead(ctx, pose, t, local, mini);
  drawSongLeg(ctx, pose, "near", 890, mini);
  drawSongWingNear(ctx, pose, t, local, mini);
}

/* ============================== 全景题款 · 高光字幕 · render ============================== */

function drawSongWideColophon(ctx, alpha) {
  if (alpha <= 0.01) return;
  ctx.save(); ctx.globalAlpha *= alpha;
  // 题款刻在图卷主峰右肩上方留白处，随图卷一起滚动/上移（全景观赏段滚入画框）
  const col = "溪山行旅";
  for (let i = 0; i < col.length; i++) drawText(ctx, col[i], 900, 148 + i * 38, { size: 32, family: "kai", weight: "bold", color: "#32463f", align: "center", baseline: "middle" });
  const col2 = "鹈鹕版";
  for (let i = 0; i < col2.length; i++) drawText(ctx, col2[i], 858, 160 + i * 31, { size: 25, family: "kai", weight: "bold", color: "#466057", align: "center", baseline: "middle" });
  ink.seal(ctx, 876, 312, 40, "行旅", { color: CINNABAR, seed: 91, textColor: "#f8efd9", cols: 1, rows: 2 });
  ctx.restore();
}

function drawSongCaption(ctx, local) {
  const a = window01(local, 1.9, 5.7, 0.28);
  if (a <= 0.01) return;
  ctx.save(); ctx.globalAlpha *= a;
  const x = 40, y = 926, w = 388, h = 48;
  ctx.fillStyle = "rgba(250,246,233,0.92)"; ctx.beginPath(); ctx.roundRect(x, y, w, h, 5); ctx.fill();
  ctx.strokeStyle = "#33473f"; ctx.lineWidth = 2.0; ctx.stroke();
  drawText(ctx, "山脚小径 · 奋力爬坡中", x + 18, y + 33, { size: 26, family: "kai", weight: "bold", color: "#24332c", letterSpacing: 1.5 });
  ctx.fillStyle = CINNABAR; ctx.beginPath(); ctx.arc(x + w - 22, y + 24, 7, 0, TAU); ctx.fill();
  ctx.restore();
}

const BG_WIDE = "s05_song_wide_v5_scroll";
const BG_CLOSE = "s05_song_close_v1";
const WIDE_S = 0.15;
// 镜头时间表（近景:全景:近景 = 1:3:1，6s → 1.2s / 3.6s / 1.2s）：
// 分界在 local 1.2 与 4.8，两侧过渡各 0.32s 居中跨在分界上：
//   0–1.04 标准近景 → 1.04–1.36 快速拉远 → 1.36–4.64 全景（沿山径上坡）→ 4.64–4.96 推近 → 4.96–6 标准近景。
// 过渡各按一半计入相邻镜头：近 1.04+0.16=1.20 / 全 3.28+0.32=3.60 / 近 1.04+0.16=1.20 = 1:3:1。
// 推近沿用 easeOutCubic 前快后缓的“骤然推近”，拉远沿用 easeInOutCubic。
const T_OUT0 = 1.04, T_OUT1 = 1.36, T_IN0 = 4.64, T_IN1 = 4.96;

function songCamK(local) {
  if (local <= T_OUT0) return 1;
  if (local < T_OUT1) return 1 - easeInOutCubic((local - T_OUT0) / (T_OUT1 - T_OUT0));
  if (local <= T_IN0) return 0;
  if (local < T_IN1) return easeOutCubic((local - T_IN0) / (T_IN1 - T_IN0));
  return 1;
}

function getSongWideLayer() {
  return getCached(BG_WIDE, WIDE_W, WIDE_H, (g) => {
    g.save(); g.translate(-WIDE_X0, -WIDE_Y0); drawSongWideBg(g); g.restore();
  });
}

export default {
  id: "s05_song",
  render(ctx, t, env) {
    const local = env.local;
    const pose = computePose(t);
    const wide = getSongWideLayer();
    const close = layer(BG_CLOSE, drawSongCloseBg);
    const k = songCamK(local);
    const gust2 = window01(local, 2.34, 4.15, 0.45);
    // 卷轴世界：舞台已把场景本地坐标平移 dx（屏幕 x = 本地 x + dx），并用 poseShiftX(-dx) 把
    // 所有 pose 点移到屏幕坐标；因此场景本地坐标里的鹈鹕锚点为 Q=(500-dx, 842)，加 dx 后恰是屏幕中心。
    const dx = Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
    const Qx = 500 - dx, Qy = 842;
    // 标题/题注：进场时随卷轴滑入，滑到屏幕左侧后钉住（不再滑出画外）；离场时在画框扫到前淡出
    const stickX = dx < 0 ? -dx : 0;
    if (k >= 0.9999) {
      drawLayer(ctx, close);
      drawSongCloseMist(ctx, t);
      drawSongRig(ctx, pose, t, local, false);
      drawSongCloseFx(ctx, pose, t, local, gust2);
    } else {
      const Z = Math.pow(1 / WIDE_S, k); // 全景 1 → 近景 6.667
      const rigS = Z * WIDE_S;           // 小鹈鹕与全景保持 0.15 的比例，k→1 时净尺度=1
      const track = songWideTrack(local, dx);
      const ca = smoothstep(0.34, 0.88, k);
      // 巨峰全景：围绕鹈鹕当前的世界锚点 Q 缩放；图卷按 songWideTrack 随山径上坡下移、随额外前滚平移
      ctx.save();
      ctx.translate(Qx, Qy); ctx.scale(Z, Z); ctx.translate(-Qx, -Qy);
      ctx.drawImage(wide, WIDE_X0 + track.shiftX, WIDE_Y0 + track.shiftY, WIDE_W, WIDE_H);
      if (k < 0.6) softPuff(ctx, Qx - 18, Qy - 2, 9, 0.26 * (1 - k));
      // 题款属于图卷，随图卷一起滚动/上移
      ctx.save(); ctx.translate(track.shiftX, track.shiftY);
      drawSongWideColophon(ctx, smoothstep(0.7, 0.97, 1 - k));
      ctx.restore();
      ctx.restore();
      // 推近后段：高清近景淡入（近景是世界层，不缩放、随 dx 原速滚动）
      if (ca > 0) drawLayer(ctx, close, ca);
      // 山脚的小鹈鹕：与全景共用缩放中心 Q，屏幕恒为 (500,842)；净尺度 k→1 时=1，与标准 pose 完全一致。
      // 石坡上按山径切线微微前倾（绕 Q 旋转，锚点不动；平台与近景旋转回 0）。
      ctx.save();
      const tiltK = 1 - smoothstep(0.86, 0.995, k);
      ctx.translate(Qx, Qy); ctx.rotate(Math.atan(track.slope) * tiltK); ctx.scale(rigS, rigS); ctx.translate(-Qx, -Qy);
      drawSongRig(ctx, pose, t, local, false);
      ctx.restore();
      // 近景尘烟（随镜头切换淡入淡出）
      const fxA = local >= T_IN0 ? smoothstep(0.88, 0.995, k) : smoothstep(0.9, 0.999, k);
      if (fxA > 0.01) { ctx.save(); ctx.globalAlpha *= fxA; drawSongCloseFx(ctx, pose, t, local, gust2); ctx.restore(); }
    }
    // 题注：爬坡段（全景 1.9s 起）淡入，跨过推近保持到后段近景，local 5.7 淡出；5.85 已干净
    ctx.save(); ctx.translate(stickX, 0); drawSongCaption(ctx, local); ctx.restore();
    const titleA = 1 - smoothstep(5.68, 5.83, local);
    if (titleA > 0.001) {
      ctx.save(); ctx.globalAlpha *= titleA; ctx.translate(stickX, 0); drawSongTitle(ctx); ctx.restore();
    }
  },
};
