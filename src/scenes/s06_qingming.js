/**
 * 6 · 清明上河图（约 1100，张择端 · 绢本设色 · 界画）
 * 汴京瓦肆、酒旗、柳岸与漕船为远景；拱形木构虹桥与市井人物为中景；
 * 工谨界画的木桥板与土路为路面。鹈鹕疾驰过桥顶，路人停步回头指点（bar2，本地 2.0–4.2）。
 */
import * as ink from "../kit/ink.js";
import {
  drawText, withAlpha, traceSmooth, seededRandom, clamp, lerp, smoothstep,
  window01, easeOutCubic, easeOutBack, pulse, TAU,
} from "../kit/index.js";
import {
  computePose, spokeSegments, bodyPath, wingPath, tailPath, headPath, pouchPath,
  featherPath,
} from "../rig/index.js";
import { layer, drawLayer, dense, ribbon, ribbonEdges, inkCurl, spiralPts, VIEW_L, VIEW_R, VIEW_W } from "./s04_tang_kit.js";

const INK = "#29231b";
const INK_SOFT = "#564837";
const INK_PALE = "#8a7b65";
const PAPER = "#f0e4c6";
const PAPER_HI = "#f8f0d9";
const RUST = "#a66b4a";
const RUST_L = "#c89068";
const INDIGO = "#3f6472";
const INDIGO_L = "#7a99a0";
const GAMBOGE = "#bf9a4c";
const GREEN = "#6c8a68";
const VERM = "#9d4030";

/** 虹桥桥面曲线：中央桥顶 y=842（与共享锚点一致），两端落到 y=950。 */
function deckY(x) {
  if (x <= 30 || x >= 970) return 950;
  const u = (x - 500) / 470;
  return 842 + 108 * u * u;
}

/* ============================== 界画：屋顶、店面、彩楼欢门 ============================== */

function qRoof(g, cx, topY, topHalf, eaveY, eaveHalf, opt = {}) {
  const { tile = "#6b8084", seed = 1, upturn = 14, alpha = 1 } = opt;
  const h = eaveY - topY;
  const shape = new Path2D();
  shape.moveTo(cx - topHalf, topY);
  shape.quadraticCurveTo(cx - topHalf - (eaveHalf - topHalf) * 0.4, topY + h * 0.6, cx - eaveHalf, eaveY);
  shape.quadraticCurveTo(cx - eaveHalf - 12, eaveY - 1, cx - eaveHalf - 18, eaveY - upturn);
  shape.quadraticCurveTo(cx - eaveHalf * 0.5, eaveY + h * 0.1, cx, eaveY + h * 0.14);
  shape.quadraticCurveTo(cx + eaveHalf * 0.5, eaveY + h * 0.1, cx + eaveHalf + 18, eaveY - upturn);
  shape.quadraticCurveTo(cx + eaveHalf + 12, eaveY - 1, cx + eaveHalf, eaveY);
  shape.quadraticCurveTo(cx + topHalf + (eaveHalf - topHalf) * 0.4, topY + h * 0.6, cx + topHalf, topY);
  shape.closePath();
  g.save(); g.globalAlpha *= alpha;
  g.fillStyle = withAlpha(tile, 0.62); g.fill(shape);
  g.save(); g.clip(shape);
  const N = Math.max(8, Math.round(eaveHalf / 5.2));
  g.strokeStyle = "rgba(40,56,60,0.52)"; g.lineWidth = 1.05;
  for (let i = 0; i <= N; i++) {
    const u = (i / N) * 2 - 1;
    g.beginPath(); g.moveTo(cx + u * topHalf, topY + 1);
    g.quadraticCurveTo(cx + u * (topHalf + eaveHalf) * 0.5, topY + h * 0.56, cx + u * (eaveHalf + 14), eaveY + h * 0.05 * (1 - u * u));
    g.stroke();
  }
  for (let r = 1; r < 4; r++) {
    const yy = topY + h * (r / 4);
    g.strokeStyle = "rgba(40,56,60,0.22)"; g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(cx - eaveHalf, yy + h * 0.03); g.quadraticCurveTo(cx, yy + h * 0.09, cx + eaveHalf, yy + h * 0.03); g.stroke();
  }
  const lg = g.createLinearGradient(cx - eaveHalf, 0, cx + eaveHalf, 0);
  lg.addColorStop(0, "rgba(255,246,220,0.26)"); lg.addColorStop(0.5, "rgba(255,246,220,0)"); lg.addColorStop(1, "rgba(24,36,40,0.24)");
  g.fillStyle = lg; g.fillRect(cx - eaveHalf - 30, topY, eaveHalf * 2 + 60, h + 30);
  g.restore();
  g.strokeStyle = INK; g.lineWidth = 2.3; g.lineJoin = "round"; g.stroke(shape);
  g.strokeStyle = INK; g.lineWidth = 3.4; g.lineCap = "round";
  g.beginPath(); g.moveTo(cx - eaveHalf - 18, eaveY - upturn); g.quadraticCurveTo(cx - eaveHalf - 8, eaveY + 1, cx - eaveHalf, eaveY);
  g.quadraticCurveTo(cx - eaveHalf * 0.5, eaveY + h * 0.13, cx, eaveY + h * 0.16);
  g.quadraticCurveTo(cx + eaveHalf * 0.5, eaveY + h * 0.13, cx + eaveHalf, eaveY);
  g.quadraticCurveTo(cx + eaveHalf + 8, eaveY + 1, cx + eaveHalf + 18, eaveY - upturn); g.stroke();
  // 正脊与鸱吻
  g.strokeStyle = INK; g.lineWidth = 3.8; g.beginPath(); g.moveTo(cx - topHalf - 3, topY); g.lineTo(cx + topHalf + 3, topY); g.stroke();
  g.lineWidth = 2.5;
  g.beginPath(); g.moveTo(cx - topHalf - 2, topY); g.quadraticCurveTo(cx - topHalf - 10, topY - 4, cx - topHalf - 7, topY - 12); g.stroke();
  g.beginPath(); g.moveTo(cx + topHalf + 2, topY); g.quadraticCurveTo(cx + topHalf + 10, topY - 4, cx + topHalf + 7, topY - 12); g.stroke();
  // 檐下斗栱带
  g.strokeStyle = withAlpha(INK, 0.72); g.lineWidth = 1.1;
  for (let i = 0; i <= 10; i++) { const u = (i / 10) * 2 - 1; const xx = cx + u * eaveHalf * 0.92; const yy = eaveY + h * 0.14 * (1 - u * u) + 2; g.beginPath(); g.moveTo(xx - 2.5, yy + 5); g.lineTo(xx + 2.5, yy + 5); g.moveTo(xx, yy); g.lineTo(xx, yy + 8); g.stroke(); }
  g.restore();
}

function qWallPanel(g, x0, x1, y0, y1, kind, opt = {}) {
  const { seed = 1, cloth = RUST_L } = opt;
  g.save();
  if (kind === "lattice") {
    g.fillStyle = "rgba(243,231,203,0.9)"; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.strokeStyle = withAlpha(INK, 0.7); g.lineWidth = 1.1; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    g.strokeStyle = withAlpha(INK, 0.52); g.lineWidth = 1.0;
    const cols = Math.max(2, Math.round((x1 - x0) / 8));
    for (let i = 1; i < cols; i++) { const xx = x0 + ((x1 - x0) * i) / cols; g.beginPath(); g.moveTo(xx, y0 + 2); g.lineTo(xx, y1 - 2); g.stroke(); }
    for (let j = 1; j < 3; j++) { const yy = y0 + ((y1 - y0) * j) / 3; g.beginPath(); g.moveTo(x0 + 2, yy); g.lineTo(x1 - 2, yy); g.stroke(); }
  } else if (kind === "open") {
    g.fillStyle = "rgba(88,64,44,0.82)"; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, "rgba(46,32,22,0.4)"); gr.addColorStop(1, "rgba(120,86,52,0.1)");
    g.fillStyle = gr; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.strokeStyle = "rgba(240,224,192,0.5)"; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x0 + 3, y1 - 16); g.lineTo(x1 - 3, y1 - 16); g.stroke();
    g.fillStyle = "rgba(210,180,130,0.65)"; g.strokeStyle = withAlpha(INK, 0.5); g.lineWidth = 0.9;
    const rng = seededRandom(seed);
    for (let k = 0; k < 4; k++) { const jx = x0 + 5 + rng() * (x1 - x0 - 12), jy = y1 - 22; g.beginPath(); g.ellipse(jx, jy, 3.4 + rng() * 2, 4.6 + rng() * 2, 0, 0, TAU); g.fill(); g.stroke(); }
  } else if (kind === "cloth") {
    g.fillStyle = withAlpha(cloth, 0.86);
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1 + 3, y1 - 6);
    const n = 5; for (let i = 0; i <= n; i++) { const xx = x1 + 3 - ((x1 - x0 + 6) * i) / n; g.quadraticCurveTo(xx + 4, y1 + 3, xx, y1 - 6 + (i % 2 ? 5 : 0)); }
    g.closePath(); g.fill(); g.strokeStyle = withAlpha(INK, 0.7); g.lineWidth = 1.2; g.stroke();
    g.strokeStyle = "rgba(250,240,216,0.45)"; g.lineWidth = 1;
    for (let i = 1; i < 4; i++) { const xx = x0 + ((x1 - x0) * i) / 4; g.beginPath(); g.moveTo(xx, y0 + 3); g.lineTo(xx, y1 - 8); g.stroke(); }
  } else if (kind === "door") {
    g.fillStyle = "rgba(238,224,194,0.95)"; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.strokeStyle = withAlpha(INK, 0.8); g.lineWidth = 1.4; g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    g.beginPath(); g.moveTo((x0 + x1) / 2, y0); g.lineTo((x0 + x1) / 2, y1); g.stroke();
    g.strokeStyle = withAlpha(INK, 0.45); g.lineWidth = 1; g.strokeRect(x0 + 4, y0 + 4, (x1 - x0) / 2 - 6, y1 - y0 - 8); g.strokeRect((x0 + x1) / 2 + 2, y0 + 4, (x1 - x0) / 2 - 6, y1 - y0 - 8);
    g.fillStyle = withAlpha(INK, 0.8); g.beginPath(); g.arc((x0 + x1) / 2 - 4, (y0 + y1) / 2, 1.8, 0, TAU); g.arc((x0 + x1) / 2 + 4, (y0 + y1) / 2, 1.8, 0, TAU); g.fill();
  }
  g.restore();
}

function qFloor(g, cx, yTop, yBot, width, bays, kinds, opt = {}) {
  const { post = "#6f4b31", seed = 1, cloth = RUST_L, alpha = 1 } = opt;
  const xL = cx - width / 2, xR = cx + width / 2;
  g.save(); g.globalAlpha *= alpha;
  // 粉壁
  g.fillStyle = "rgba(238,224,192,0.94)"; g.fillRect(xL, yTop, width, yBot - yTop);
  const wg = g.createLinearGradient(0, yTop, 0, yBot); wg.addColorStop(0, "rgba(255,245,216,0.22)"); wg.addColorStop(1, "rgba(126,94,58,0.2)");
  g.fillStyle = wg; g.fillRect(xL, yTop, width, yBot - yTop);
  // 门窗
  const innerY = yTop + 12, innerBot = yBot - 12;
  for (let i = 0; i < bays; i++) {
    const x0 = xL + (width * i) / bays + 5, x1 = xL + (width * (i + 1)) / bays - 5;
    if (x1 - x0 < 8) continue;
    qWallPanel(g, x0, x1, innerY, innerBot, kinds[i % kinds.length], { seed: seed + i * 11, cloth });
  }
  // 木柱与阑额
  g.strokeStyle = post; g.lineCap = "butt";
  for (let i = 0; i <= bays; i++) { const xx = xL + (width * i) / bays; g.lineWidth = i === 0 || i === bays ? 5.2 : 3.8; g.beginPath(); g.moveTo(xx, yTop); g.lineTo(xx, yBot); g.stroke(); }
  g.strokeStyle = INK; g.lineWidth = 3.0; g.beginPath(); g.moveTo(xL - 4, yTop + 5); g.lineTo(xR + 4, yTop + 5); g.stroke();
  g.strokeStyle = withAlpha(post, 0.95); g.lineWidth = 4.2; g.beginPath(); g.moveTo(xL - 2, yTop + 12); g.lineTo(xR + 2, yTop + 12); g.stroke();
  g.strokeStyle = withAlpha(INK, 0.64); g.lineWidth = 1.8; g.beginPath(); g.moveTo(xL, yBot); g.lineTo(xR, yBot); g.stroke();
  g.restore();
}

/** 重檐酒楼 / 脚店。o: {cx, baseY, w, h, roofH, twoStory, bays, kinds, sign, cloth, tile, seed, awning} */
function qHouse(g, o) {
  const { cx, baseY, w, h, roofH = 56, twoStory = false, bays = 5, kinds = ["lattice", "open", "lattice", "door", "lattice"], sign = "", signColor = "#e8d8b2", cloth = RUST_L, tile = "#6b8084", seed = 1 } = o;
  g.save();
  if (twoStory) {
    const h1 = h * 0.46, h2 = h * 0.34;
    qFloor(g, cx, baseY - h1, baseY, w * 0.86, bays, kinds, { seed, cloth });
    // 腰檐
    qRoof(g, cx, baseY - h1 - h * 0.10, w * 0.36, baseY - h1 + 7, w * 0.52, { tile, seed: seed + 1, upturn: 11 });
    qFloor(g, cx, baseY - h1 - h2 - h * 0.02, baseY - h1 - h * 0.08, w * 0.66, Math.max(3, bays - 1), ["lattice", "lattice", "door", "lattice"], { seed: seed + 5, cloth });
    // 上层回廊栏杆
    g.strokeStyle = withAlpha(INK, 0.8); g.lineWidth = 1.5;
    for (let i = 0; i <= 14; i++) { const xx = cx - w * 0.4 + (w * 0.8 * i) / 14; g.beginPath(); g.moveTo(xx, baseY - h1 - h * 0.08); g.lineTo(xx, baseY - h1 - h * 0.08 - 9); g.stroke(); }
    g.beginPath(); g.moveTo(cx - w * 0.4, baseY - h1 - h * 0.08 - 7); g.lineTo(cx + w * 0.4, baseY - h1 - h * 0.08 - 7); g.stroke();
    qRoof(g, cx, baseY - h - roofH, w * 0.22, baseY - h + 6, w * 0.54, { tile, seed: seed + 2, upturn: 16 });
    // 底层遮阳篷
    const ay = baseY - h1 + 14;
    g.fillStyle = withAlpha(cloth, 0.8); g.beginPath(); g.moveTo(cx - w * 0.44, ay); g.lineTo(cx + w * 0.44, ay); g.lineTo(cx + w * 0.49, ay + 20); g.lineTo(cx - w * 0.49, ay + 20); g.closePath(); g.fill();
    g.strokeStyle = INK; g.lineWidth = 1.8; g.stroke();
    g.strokeStyle = withAlpha(INK, 0.4); g.lineWidth = 1;
    for (let i = 1; i < 10; i++) { const xx = cx - w * 0.44 + (w * 0.88 * i) / 10; g.beginPath(); g.moveTo(xx, ay + 1); g.lineTo(xx + (i - 5) * 1.2, ay + 19); g.stroke(); }
    if (sign) {
      g.fillStyle = signColor; g.strokeStyle = INK; g.lineWidth = 2.2;
      g.beginPath(); g.roundRect(cx - 36, baseY - h1 - 12, 72, 26, 3); g.fill(); g.stroke();
      drawText(g, sign, cx, baseY - h1 + 8, { size: 19, family: "kai", weight: "bold", color: "#35281a", align: "center", letterSpacing: 5 });
    }
  } else {
    qFloor(g, cx, baseY - h, baseY, w, bays, kinds, { seed, cloth });
    qRoof(g, cx, baseY - h - roofH, w * 0.3, baseY - h + 6, w * 0.58, { tile, seed: seed + 2, upturn: 14 });
    if (sign) {
      g.fillStyle = signColor; g.strokeStyle = INK; g.lineWidth = 2.0;
      g.beginPath(); g.roundRect(cx - 32, baseY - h - 4, 64, 23, 3); g.fill(); g.stroke();
      drawText(g, sign, cx, baseY - h + 14, { size: 17, family: "kai", weight: "bold", color: "#35281a", align: "center", letterSpacing: 4 });
    }
  }
  g.restore();
}

/** 彩楼欢门：竹木扎成的节庆牌楼门架，悬彩帛小幡。 */
function qCaiLou(g, cx, baseY, w, h, seed = 1) {
  const rng = seededRandom(seed);
  g.save();
  const pole = "#7b5a38";
  const H = baseY - h;
  g.strokeStyle = pole; g.lineCap = "round";
  // 立柱
  for (const dx of [-w * 0.5, -w * 0.22, w * 0.22, w * 0.5]) { g.lineWidth = 3.6; g.beginPath(); g.moveTo(cx + dx, baseY); g.lineTo(cx + dx, H + (Math.abs(dx) / (w * 0.5)) * 18); g.stroke(); }
  // 横梁与斜撑
  g.lineWidth = 3.0;
  g.beginPath(); g.moveTo(cx - w * 0.56, H + 22); g.lineTo(cx + w * 0.56, H + 22); g.moveTo(cx - w * 0.36, H + 2); g.lineTo(cx + w * 0.36, H + 2); g.stroke();
  g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(cx - w * 0.5, baseY - h * 0.45); g.lineTo(cx - w * 0.22, H + 22); g.moveTo(cx + w * 0.5, baseY - h * 0.45); g.lineTo(cx + w * 0.22, H + 22); g.stroke();
  g.beginPath(); g.moveTo(cx - w * 0.34, H + 22); g.lineTo(cx, H - 22); g.lineTo(cx + w * 0.34, H + 22); g.stroke();
  g.beginPath(); g.moveTo(cx, H - 22); g.lineTo(cx, H + 2); g.stroke();
  // 顶部宝盖
  g.beginPath(); g.moveTo(cx - 18, H - 16); g.lineTo(cx, H - 40); g.lineTo(cx + 18, H - 16); g.stroke();
  g.fillStyle = withAlpha(VERM, 0.8); g.beginPath(); g.arc(cx, H - 44, 5, 0, TAU); g.fill();
  // 彩帛小幡
  const cols = ["#b75b48", "#c9a24e", "#5e8e8f", "#d7b65b", "#7d9b76"];
  for (let i = 0; i < 9; i++) {
    const px = cx - w * 0.48 + (w * 0.96 * i) / 8 + (rng() - 0.5) * 6;
    const py = H + 22 + (i % 2) * 7;
    const fl = 16 + rng() * 18;
    g.fillStyle = withAlpha(cols[i % cols.length], 0.82);
    g.beginPath(); g.moveTo(px - 5, py); g.lineTo(px + 5, py); g.lineTo(px + 2 + (rng() - 0.5) * 5, py + fl); g.lineTo(px - 3 + (rng() - 0.5) * 5, py + fl); g.closePath(); g.fill();
    g.strokeStyle = withAlpha(INK, 0.45); g.lineWidth = 1; g.stroke();
  }
  // 悬灯
  for (const dx of [-w * 0.30, w * 0.30]) {
    const lx = cx + dx, ly = H + 34;
    g.strokeStyle = withAlpha(INK, 0.7); g.lineWidth = 1.2; g.beginPath(); g.moveTo(lx, H + 22); g.lineTo(lx, ly); g.stroke();
    g.fillStyle = withAlpha(VERM, 0.88); g.beginPath(); g.ellipse(lx, ly + 8, 6.5, 9, 0, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.3; g.stroke();
    g.beginPath(); g.moveTo(lx, ly + 17); g.lineTo(lx, ly + 26); g.strokeStyle = withAlpha(VERM, 0.85); g.lineWidth = 1.8; g.stroke();
  }
  g.restore();
}

function qWillow(g, x0, y0, h, lean, seed, opt = {}) {
  const rng = seededRandom(seed);
  const { leaf = "#4e6d4c", leafAlpha = 0.72, trunk = "#5a4130", alpha = 0.94 } = opt;
  const guide = [[x0, y0], [x0 + lean * 0.2 + 8, y0 - h * 0.32], [x0 + lean * 0.52 - 6, y0 - h * 0.64], [x0 + lean, y0 - h * 0.9]];
  ink.inkStroke(g, guide, { color: trunk, width: 13, alpha, seed: seed + 1, wobble: 1.6, taper: false, step: 5, passes: 2, pressure: (u) => 0.36 + 0.64 * Math.pow(1 - u, 0.55) });
  const D = dense(guide, 10);
  for (let i = 0; i < 14; i++) {
    const si = 3 + Math.floor(rng() * (D.length - 10));
    const p = D[si];
    g.strokeStyle = withAlpha(trunk, 0.5); g.lineWidth = 1.2 + rng(); g.lineCap = "round";
    g.beginPath(); g.moveTo(p[0] + (rng() - 0.5) * 8, p[1]); g.lineTo(p[0] + (rng() - 0.5) * 9, p[1] + 8 + rng() * 12); g.stroke();
  }
  const nB = 8;
  for (let b = 0; b < nB; b++) {
    const u = 0.56 + 0.44 * (b / (nB - 1));
    const si = Math.min(D.length - 1, Math.floor(u * (D.length - 1)));
    const sx = D[si][0], sy = D[si][1];
    const dir = b % 2 === 0 ? 1 : -1;
    const reach = dir * h * (0.17 + rng() * 0.22);
    const up = h * (0.05 + rng() * 0.08);
    const drop = h * (0.34 + rng() * 0.34);
    const peak = { x: sx + reach * 0.82, y: sy - up };
    const end = { x: sx + reach * 1.05, y: sy - up + drop };
    const bg = [[sx, sy], [sx + reach * 0.4, sy - up * 0.85], [peak.x, peak.y], [end.x - reach * 0.03, peak.y + drop * 0.4], [end.x, end.y]];
    ink.inkStroke(g, bg, { color: trunk, width: 2.6, alpha: alpha * 0.74, seed: seed + 20 + b, wobble: 1.4, taper: true, step: 5, passes: 1 });
    const Dg = dense(bg, 5);
    for (let i = Math.floor(Dg.length * 0.36); i < Dg.length; i++) {
      const p = Dg[i];
      for (let k = 0; k < 2; k++) {
        if (rng() < 0.25) continue;
        const len = 6 + rng() * 8;
        const ang = (rng() - 0.4) * 0.95;
        g.strokeStyle = withAlpha(leaf, leafAlpha * (0.5 + rng() * 0.5)); g.lineWidth = 1.5 + rng() * 1.1; g.lineCap = "round";
        g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[0] + Math.sin(ang) * len * 0.5 + 2, p[1] + len * 0.5, p[0] + Math.sin(ang) * len, p[1] + len); g.stroke();
      }
    }
  }
  ink.inkBlob(g, x0 + lean * 0.9, y0 - h * 0.82, h * 0.34, h * 0.16, { color: "#6b8658", alpha: 0.12, seed: seed + 5, layers: 2, soft: 0.95, points: 14 });
}

/* ============================== 漕船、虹桥、河岸、远景 ============================== */

function qBoat(g, x, y, s, o = {}) {
  const { mast = true, cabin = true, crew = 3, flag = "#b4563f" } = o;
  g.save(); g.translate(x, y); g.scale(s, s);
  // 船身
  g.beginPath(); g.moveTo(-150, -18); g.quadraticCurveTo(-138, 16, -96, 26); g.lineTo(92, 26); g.quadraticCurveTo(140, 18, 166, -22); g.lineTo(138, -12); g.lineTo(104, -10); g.lineTo(-116, -10); g.closePath();
  g.fillStyle = "#6c4f36"; g.fill(); g.strokeStyle = INK; g.lineWidth = 3.2; g.lineJoin = "round"; g.stroke();
  g.strokeStyle = withAlpha(INK, 0.55); g.lineWidth = 1.3;
  for (const yy of [-3, 8, 17]) { g.beginPath(); g.moveTo(-112, yy); g.quadraticCurveTo(-20, yy + 4, 128, yy - 2); g.stroke(); }
  g.fillStyle = "#c7af82"; g.fillRect(-112, -19, 226, 12); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(-112, -19, 226, 12);
  if (cabin) {
    g.beginPath(); g.moveTo(-78, -19); g.quadraticCurveTo(-70, -70, -6, -76); g.quadraticCurveTo(58, -70, 70, -19); g.closePath();
    g.fillStyle = "#b7a177"; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.8; g.stroke();
    g.save(); g.clip();
    g.strokeStyle = "rgba(70,54,36,.5)"; g.lineWidth = 1.1;
    for (let i = -60; i <= 60; i += 10) { g.beginPath(); g.moveTo(i, -19); g.quadraticCurveTo(i * 0.8, -60, i * 0.5, -77); g.stroke(); }
    for (let j = 0; j < 4; j++) { g.beginPath(); g.moveTo(-80, -29 - j * 12); g.quadraticCurveTo(0, -37 - j * 14, 80, -29 - j * 12); g.stroke(); }
    g.restore();
    g.fillStyle = "rgba(58,42,28,.8)"; g.beginPath(); g.roundRect(-14, -48, 28, 30, 12); g.fill();
    g.fillStyle = "#b9583e"; g.beginPath(); g.ellipse(28, -40, 3, 5, 0, 0, TAU); g.fill();
  }
  if (mast) {
    g.strokeStyle = "#5a4130"; g.lineWidth = 5; g.lineCap = "round";
    g.beginPath(); g.moveTo(34, -22); g.lineTo(34, -248); g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = withAlpha(INK, 0.65);
    g.beginPath(); g.moveTo(34, -246); g.lineTo(160, -24); g.moveTo(34, -246); g.lineTo(-146, -24); g.stroke();
    g.fillStyle = "#d6c39a"; g.strokeStyle = INK; g.lineWidth = 1.8; g.beginPath(); g.roundRect(12, -214, 20, 86, 8); g.fill(); g.stroke();
    g.strokeStyle = withAlpha(INK, 0.42); g.lineWidth = 1.1;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(14, -204 + i * 15); g.lineTo(30, -204 + i * 15); g.stroke(); }
    g.fillStyle = withAlpha(flag, 0.88); g.beginPath(); g.moveTo(36, -250); g.quadraticCurveTo(56, -248, 76, -236); g.quadraticCurveTo(54, -236, 36, -230); g.closePath(); g.fill();
    g.strokeStyle = withAlpha(INK, 0.6); g.lineWidth = 1.2; g.stroke();
  }
  for (let i = 0; i < crew; i++) {
    const px = -96 + i * 54 + (i % 2) * 14;
    const py = -19;
    g.fillStyle = i % 2 ? "#d8c49e" : "#9bb0ac"; g.strokeStyle = INK; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(px - 8, py); g.lineTo(px - 6, py - 22); g.lineTo(px + 6, py - 22); g.lineTo(px + 8, py); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#d9b285"; g.beginPath(); g.arc(px, py - 27, 6.5, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = "#b59b6c"; g.beginPath(); g.moveTo(px - 13, py - 29); g.lineTo(px, py - 40); g.lineTo(px + 13, py - 29); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = "#6b4f33"; g.lineWidth = 2.4; g.lineCap = "round";
    const dir = i % 2 ? 1 : -1;
    g.beginPath(); g.moveTo(px + dir * 6, py - 26); g.lineTo(px + dir * 34, py + 26); g.stroke();
  }
  g.restore();
}

function qWater(g) {
  g.save();
  const gr = g.createLinearGradient(0, 830, 0, 1000);
  gr.addColorStop(0, "rgba(136,172,172,0.78)"); gr.addColorStop(0.5, "rgba(158,188,180,0.7)"); gr.addColorStop(1, "rgba(170,188,166,0.76)");
  g.fillStyle = gr; g.fillRect(VIEW_L, 830, VIEW_W, 170);
  const rng = seededRandom(611);
  for (let i = 0; i < 80; i++) {
    const yy = 844 + rng() * 152; const xx = VIEW_L + rng() * VIEW_W; const len = 14 + rng() * 38;
    g.strokeStyle = withAlpha(rng() < 0.52 ? "#f5eedb" : "#476a6c", 0.2 + rng() * 0.28); g.lineWidth = 1.3 + rng(); g.lineCap = "round";
    g.beginPath(); g.moveTo(xx, yy); g.quadraticCurveTo(xx + len * 0.5, yy - 3 - rng() * 2, xx + len, yy); g.stroke();
  }
  g.restore();
}

function qBridge(g) {
  g.save();
  // 拱骨：五道贯木拱
  const ribY = (x, k) => 842 + 104 * Math.pow((x - 500) / 462, 2) + 24 + k * 13;
  // 拱腹淡木色
  g.save();
  g.beginPath(); g.moveTo(46, deckY(46) + 18);
  for (let x = 46; x <= 954; x += 12) g.lineTo(x, deckY(x) + 18);
  for (let x = 954; x >= 46; x -= 12) g.lineTo(x, ribY(x, 4));
  g.closePath(); g.fillStyle = "rgba(150,112,72,0.26)"; g.fill();
  g.restore();
  for (let k = 4; k >= 0; k--) {
    const pts = [];
    for (let x = 44; x <= 956; x += 16) pts.push([x, ribY(x, k)]);
    ink.inkStroke(g, pts, { color: k === 0 ? INK : "#4b3826", width: 6.2 - k * 0.25, alpha: 0.9, seed: 700 + k, wobble: 0.55, taper: false, step: 9, passes: 2 });
    g.strokeStyle = withAlpha("#d0a46a", 0.42); g.lineWidth = 1.2; g.beginPath();
    for (let i = 0; i < pts.length; i++) { if (i === 0) g.moveTo(pts[i][0], pts[i][1] - 1.7); else g.lineTo(pts[i][0], pts[i][1] - 1.7); } g.stroke();
  }
  // 立木
  for (let x = 80; x <= 920; x += 42) {
    ink.inkStroke(g, [[x, deckY(x) + 19], [x, ribY(x, 4)]], { color: "#3b2c1e", width: 2.3, alpha: 0.85, seed: 720 + x, wobble: 0.4, taper: false, step: 5, passes: 1 });
  }
  // 剪刀撑
  g.strokeStyle = withAlpha("#3b2c1e", 0.62); g.lineWidth = 1.9;
  for (let x = 80; x <= 878; x += 84) {
    g.beginPath(); g.moveTo(x, deckY(x) + 21); g.lineTo(x + 42, ribY(x + 42, 4)); g.moveTo(x + 42, deckY(x + 42) + 21); g.lineTo(x, ribY(x, 4)); g.stroke();
  }
  // 桥面板
  g.save();
  g.beginPath(); g.moveTo(30, deckY(30));
  for (let x = 30; x <= 970; x += 8) g.lineTo(x, deckY(x));
  for (let x = 970; x >= 30; x -= 8) g.lineTo(x, deckY(x) + 21);
  g.closePath();
  const dg = g.createLinearGradient(0, 836, 0, 972);
  dg.addColorStop(0, "rgba(226,203,160,0.98)"); dg.addColorStop(0.5, "rgba(198,171,126,0.98)"); dg.addColorStop(1, "rgba(164,134,92,0.98)");
  g.fillStyle = dg; g.fill();
  g.save(); g.clip();
  // 木板缝（界画尺规）
  g.strokeStyle = "rgba(70,54,36,0.46)"; g.lineWidth = 1.4;
  for (let x = 34; x <= 966; x += 13) { g.beginPath(); g.moveTo(x, deckY(x) - 2); g.lineTo(x + 1.5, deckY(x) + 23); g.stroke(); }
  g.strokeStyle = "rgba(70,54,36,0.32)"; g.lineWidth = 1.1;
  for (let x = 30; x <= 970; x += 8) { g.beginPath(); g.moveTo(x, deckY(x) + 10.5); g.lineTo(x + 8, deckY(x + 8) + 10.5); g.stroke(); }
  g.restore();
  // 桥面上下缘墨线
  ink.inkStroke(g, (() => { const p = []; for (let x = 30; x <= 970; x += 12) p.push([x, deckY(x)]); return p; })(), { color: INK, width: 3.8, alpha: 0.92, seed: 731, wobble: 0.5, taper: false, step: 8, passes: 2 });
  ink.inkStroke(g, (() => { const p = []; for (let x = 30; x <= 970; x += 12) p.push([x, deckY(x) + 21]); return p; })(), { color: INK, width: 3.2, alpha: 0.86, seed: 732, wobble: 0.5, taper: false, step: 8, passes: 2 });
  g.restore();
  // 远侧栏杆：望柱、栏板、斜撑
  g.save();
  g.strokeStyle = withAlpha(INK, 0.7); g.lineWidth = 1.2;
  for (let i = 0; i < 22; i++) {
    const xa = 48 + i * 42, xb = xa + 42;
    g.beginPath(); g.moveTo(xa, deckY(xa) - 8); g.lineTo(xb, deckY(xb) - 26); g.moveTo(xa, deckY(xa) - 26); g.lineTo(xb, deckY(xb) - 8); g.stroke();
  }
  for (let x = 40; x <= 960; x += 42) {
    g.strokeStyle = INK; g.lineWidth = 3.2; g.beginPath(); g.moveTo(x, deckY(x)); g.lineTo(x, deckY(x) - 32); g.stroke();
    g.fillStyle = "#c9b48b"; g.strokeStyle = INK; g.lineWidth = 1.8; g.beginPath(); g.ellipse(x, deckY(x) - 35, 4.2, 5.2, 0, 0, TAU); g.fill(); g.stroke();
  }
  for (const oy of [-30, -17]) {
    const rail = []; for (let x = 36; x <= 964; x += 12) rail.push([x, deckY(x) + oy]);
    ink.inkStroke(g, rail, { color: INK, width: oy === -30 ? 3.2 : 2.0, alpha: oy === -30 ? 0.88 : 0.72, seed: 740 + oy, wobble: 0.4, taper: false, step: 8, passes: 2 });
  }
  g.restore();
  // 桥头望柱与大灯
  for (const x of [22, 978]) {
    const y = 950;
    g.save();
    g.fillStyle = "#c1ad86"; g.strokeStyle = INK; g.lineWidth = 2.6;
    g.beginPath(); g.roundRect(x - 8, y - 84, 16, 118, 3); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(x, y - 90, 10, 9, 0, 0, TAU); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x, y - 99); g.lineTo(x, y - 112); g.stroke(); g.fillStyle = "#b4573e"; g.beginPath(); g.ellipse(x, y - 116, 5, 7, 0, 0, TAU); g.fill(); g.stroke();
    // 挑杆与灯笼
    const dir = x < 500 ? 1 : -1;
    g.strokeStyle = INK; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x, y - 72); g.lineTo(x + dir * 30, y - 82); g.stroke();
    g.strokeStyle = withAlpha(INK, 0.8); g.lineWidth = 1.4; g.beginPath(); g.moveTo(x + dir * 28, y - 82); g.lineTo(x + dir * 28, y - 62); g.stroke();
    g.fillStyle = "#b84d36"; g.beginPath(); g.ellipse(x + dir * 28, y - 48, 10.5, 14, 0, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 2.0; g.stroke();
    g.strokeStyle = withAlpha("#f3e0b0", 0.6); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x + dir * 28 - 5, y - 57); g.lineTo(x + dir * 28 - 5, y - 39); g.moveTo(x + dir * 28 + 5, y - 57); g.lineTo(x + dir * 28 + 5, y - 39); g.stroke();
    g.strokeStyle = "#9d4030"; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x + dir * 28, y - 34); g.lineTo(x + dir * 28, y - 22); g.stroke();
    g.restore();
  }
  g.restore();
}

function qBanks(g) {
  g.save();
  for (const side of [0, 1]) {
    const x0 = side ? 970 : VIEW_L, x1 = side ? VIEW_R : 30;
    const gr = g.createLinearGradient(0, 950, 0, 1006);
    gr.addColorStop(0, "rgba(208,186,144,0.97)"); gr.addColorStop(1, "rgba(152,126,88,0.97)");
    g.fillStyle = gr; g.fillRect(x0, 950, x1 - x0, 58);
    ink.inkStroke(g, [[x0, 950], [(x0 + x1) / 2, 951.5], [x1, 950]], { color: INK, width: 3.4, alpha: 0.82, seed: 800 + side, wobble: 0.8, taper: false, step: 8, passes: 2 });
    g.strokeStyle = "rgba(60,48,32,0.34)"; g.lineWidth = 1.5;
    for (let x = x0 + 12; x < x1; x += 46) { g.beginPath(); g.moveTo(x, 952); g.lineTo(x - 4, 1008); g.stroke(); }
    g.strokeStyle = "rgba(60,48,32,0.22)"; g.lineWidth = 1.1;
    for (let j = 0; j < 2; j++) { g.beginPath(); g.moveTo(x0, 968 + j * 16); g.lineTo(x1, 967 + j * 16); g.stroke(); }
  }
  g.restore();
}

function qFarRoof(g, cx, topY, hw, hh, alpha) {
  g.save(); g.globalAlpha *= alpha;
  g.fillStyle = "rgba(214,196,158,0.62)"; g.fillRect(cx - hw * 0.72, topY + 6, hw * 1.44, 46);
  g.strokeStyle = withAlpha(INK_SOFT, 0.5); g.lineWidth = 1.4; g.strokeRect(cx - hw * 0.72, topY + 6, hw * 1.44, 46);
  g.strokeStyle = withAlpha(INK_SOFT, 0.3); g.lineWidth = 1;
  for (let i = 0; i < 4; i++) { const xx = cx - hw * 0.5 + i * hw * 0.3; g.strokeRect(xx, topY + 16, hw * 0.2, 16); }
  g.beginPath(); g.moveTo(cx - hw * 0.30, topY); g.quadraticCurveTo(cx - hw * 0.68, topY + hh * 0.3, cx - hw, topY + hh * 0.55);
  g.lineTo(cx + hw, topY + hh * 0.55); g.quadraticCurveTo(cx + hw * 0.68, topY + hh * 0.3, cx + hw * 0.30, topY); g.closePath();
  g.fillStyle = "rgba(100,120,124,0.55)"; g.fill(); g.strokeStyle = withAlpha(INK, 0.62); g.lineWidth = 1.9; g.stroke();
  g.strokeStyle = withAlpha(INK, 0.28); g.lineWidth = 0.9;
  for (let i = 0; i <= 10; i++) { const u = i / 10 * 2 - 1; g.beginPath(); g.moveTo(cx + u * hw * 0.28, topY + 1); g.lineTo(cx + u * hw * 0.96, topY + hh * 0.52); g.stroke(); }
  g.restore();
}

function qFarCity(g) {
  g.save();
  // 天际淡树（烟柳）
  const rng = seededRandom(621);
  for (let i = 0; i < 28; i++) {
    const bx = -370 + i * 64 + rng() * 20, by = 520 + rng() * 22, r = 16 + rng() * 14;
    g.fillStyle = withAlpha(rng() < 0.5 ? "#5e7b5c" : "#738a6a", 0.25 + rng() * 0.16);
    g.beginPath(); g.ellipse(bx, by - r * 0.3, r, r * 0.72, 0, 0, TAU); g.fill();
    g.strokeStyle = withAlpha(INK_SOFT, 0.35); g.lineWidth = 1.6; g.beginPath(); g.moveTo(bx, by + 26); g.lineTo(bx, by); g.stroke();
  }
  // 远排屋顶
  const roofs = [[-330, 512, 74, 56], [-210, 496, 62, 48], [-88, 516, 80, 56], [90, 492, 78, 58], [236, 514, 70, 52], [372, 502, 84, 58], [520, 494, 74, 54], [660, 508, 84, 56], [798, 498, 70, 52], [932, 494, 78, 56]];
  for (let i = 0; i < roofs.length; i++) { const [cx, ty, hw, hh] = roofs[i]; qFarRoof(g, cx, ty, hw, hh, 0.86); }
  // 城楼与城墙（右侧远景）
  g.save(); g.globalAlpha *= 0.72;
  g.fillStyle = "rgba(196,176,136,0.9)"; g.fillRect(1104, 356, 290, 120);
  g.strokeStyle = withAlpha(INK, 0.6); g.lineWidth = 2.2; g.strokeRect(1104, 356, 290, 120);
  for (let i = 0; i < 14; i++) { g.fillStyle = "rgba(196,176,136,0.95)"; g.strokeStyle = withAlpha(INK, 0.55); g.lineWidth = 1.6; g.beginPath(); g.rect(1108 + i * 21, 344, 12, 12); g.fill(); g.stroke(); }
  g.fillStyle = "rgba(70,54,36,0.8)"; g.beginPath(); g.moveTo(1200, 476); g.lineTo(1200, 420); g.quadraticCurveTo(1228, 386, 1256, 420); g.lineTo(1256, 476); g.closePath(); g.fill();
  g.fillStyle = "rgba(214,196,158,0.86)"; g.fillRect(1184, 322, 108, 38); g.strokeStyle = withAlpha(INK, 0.6); g.lineWidth = 1.8; g.strokeRect(1184, 322, 108, 38);
  g.restore();
  g.save(); g.globalAlpha *= 0.74; qRoof(g, 1238, 264, 46, 324, 96, { tile: "#6b8084", seed: 77, upturn: 14 }); g.restore();
  g.restore();
}

function drawQmBg(g) {
  ink.xuanPaper(g, VIEW_L, 0, VIEW_W, 1000, { tone: "#eadcb7", shade: "#d6c193", fiber: "#9b865f", seed: 606, grain: 0.55, silk: true, vignette: 0.26, mottle: 0.55 });
  ink.inkBlob(g, 260, 200, 420, 170, { color: "#c6ae7c", alpha: 0.12, seed: 61, layers: 2, soft: 0.96 });
  ink.inkBlob(g, 1080, 190, 380, 170, { color: "#c0a878", alpha: 0.10, seed: 62, layers: 2, soft: 0.96 });
  ink.inkBlob(g, 540, 960, 500, 80, { color: "#a39070", alpha: 0.10, seed: 63, layers: 2, soft: 0.96 });
  // 绢本经线（细密）
  g.save(); g.strokeStyle = "rgba(110,86,52,0.05)"; g.lineWidth = 1;
  for (let x = VIEW_L; x < VIEW_R; x += 22) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, 1000); g.stroke(); }
  g.restore();
  // 淡云与暖霞
  ink.inkBlob(g, 830, 120, 210, 40, { color: "#f8f0da", alpha: 0.5, seed: 64, layers: 2, soft: 0.95 });
  ink.inkBlob(g, 420, 96, 170, 30, { color: "#f8f0da", alpha: 0.45, seed: 65, layers: 2, soft: 0.95 });
  // 淡日与归雁（留白处的生气）
  g.save();
  g.beginPath(); g.arc(884, 152, 42, 0, TAU); g.fillStyle = "rgba(250,238,206,0.65)"; g.fill();
  g.strokeStyle = withAlpha(INK_SOFT, 0.3); g.lineWidth = 2.0; g.stroke();
  g.beginPath(); g.arc(884, 152, 51, 0, TAU); g.strokeStyle = withAlpha(INK_SOFT, 0.14); g.lineWidth = 1.1; g.stroke();
  g.restore();
  const birds = [[706, 150, 1.0], [668, 166, 0.8], [742, 172, 0.82], [630, 184, 0.66], [774, 190, 0.68], [592, 200, 0.52], [804, 204, 0.54], [470, 150, 0.62], [440, 164, 0.5], [500, 166, 0.5], [1000, 210, 0.55], [972, 224, 0.46], [1028, 224, 0.46]];
  for (const [bx, by, bs] of birds) {
    g.strokeStyle = withAlpha(INK_SOFT, 0.44); g.lineWidth = 2.3 * bs; g.lineCap = "round";
    g.beginPath(); g.moveTo(bx - 14 * bs, by - 4 * bs); g.quadraticCurveTo(bx - 6 * bs, by - 8 * bs, bx, by); g.quadraticCurveTo(bx + 6 * bs, by - 8 * bs, bx + 14 * bs, by - 4 * bs); g.stroke();
  }
  qFarCity(g);
  // 河水与漕船
  qWater(g);
  qBoat(g, 792, 958, 1.02, { crew: 4, flag: "#b4563f" });
  qBoat(g, 182, 980, 0.56, { crew: 2, flag: "#587f84" });
  qBoat(g, 516, 992, 0.36, { crew: 1, mast: false });
  qBoat(g, -196, 972, 0.68, { crew: 2, flag: "#bf9a4c" });
  // 两岸酒楼（左：正店；右：脚店与茶坊）
  qHouse(g, { cx: -196, baseY: 950, w: 336, h: 250, roofH: 64, twoStory: true, bays: 5, kinds: ["lattice", "open", "lattice", "open", "lattice"], sign: "正店", cloth: RUST_L, seed: 41 });
  qHouse(g, { cx: -356, baseY: 950, w: 112, h: 126, roofH: 44, bays: 3, kinds: ["open", "lattice", "open"], sign: "香铺", cloth: INDIGO_L, seed: 47 });
  qCaiLou(g, -92, 950, 132, 182, 51);
  qHouse(g, { cx: 1196, baseY: 950, w: 360, h: 252, roofH: 66, twoStory: true, bays: 5, kinds: ["lattice", "open", "lattice", "open", "lattice"], sign: "脚店", cloth: "#8fa69a", seed: 43 });
  qHouse(g, { cx: 1030, baseY: 950, w: 108, h: 124, roofH: 44, bays: 3, kinds: ["open", "lattice", "open"], sign: "茶坊", cloth: GAMBOGE, seed: 49 });
  qCaiLou(g, 1284, 950, 142, 190, 53);
  // 酒旗旗杆（旗面为动态层）
  for (const f of FLAGS) {
    ink.inkStroke(g, [[f.px, 950], [f.px - 3, 720], [f.px + 2, f.top - 26]], { color: "#4a3725", width: 5.0, alpha: 0.92, seed: f.seed, wobble: 0.6, taper: false, step: 6, passes: 2 });
    g.fillStyle = "#c3a15d"; g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.arc(f.px + 2, f.top - 28, 4.2, 0, TAU); g.fill(); g.stroke();
    g.strokeStyle = "#4a3725"; g.lineWidth = 3.0; g.beginPath(); g.moveTo(f.px + 2, f.top); g.lineTo(f.px + f.w + 8, f.top - 5); g.stroke();
  }
  // 柳岸
  qWillow(g, 10, 946, 258, 28, 631, {});
  qWillow(g, 1000, 946, 272, -18, 632, {});
  qWillow(g, 1352, 946, 250, -26, 633, {});
  qWillow(g, -286, 944, 230, 22, 634, {});
  // 虹桥
  qBridge(g);
  qBanks(g);
  // 桥头伞摊与货担
  qStall(g, 74, deckY(74), 0.9);
  qStall(g, 914, deckY(914), 0.9);
  // 飘落的柳絮
  const rngS = seededRandom(661);
  for (let i = 0; i < 26; i++) { g.fillStyle = withAlpha("#f6f0de", 0.5 + rngS() * 0.3); g.beginPath(); g.ellipse(50 + rngS() * 1100, 360 + rngS() * 420, 1.5 + rngS() * 1.6, 1 + rngS(), rngS() * 3, 0, TAU); g.fill(); }
}

function qStall(g, x, y, s = 1) {
  g.save(); g.translate(x, y); g.scale(s, s);
  // 大伞
  g.strokeStyle = "#5a4130"; g.lineWidth = 3.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -56); g.stroke();
  g.fillStyle = "#d6c193"; g.strokeStyle = INK; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(-42, -54); g.quadraticCurveTo(-16, -82, 0, -86); g.quadraticCurveTo(16, -82, 42, -54); g.quadraticCurveTo(0, -62, -42, -54); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = withAlpha(INK, 0.4); g.lineWidth = 1;
  for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(0, -84); g.lineTo(i * 12, -56); g.stroke(); }
  // 案桌与货物
  g.fillStyle = "#a0764c"; g.strokeStyle = INK; g.lineWidth = 2.2; g.beginPath(); g.roundRect(-30, -24, 60, 8, 2); g.fill(); g.stroke();
  g.strokeStyle = "#6a4a30"; g.lineWidth = 3; g.beginPath(); g.moveTo(-25, -16); g.lineTo(-25, 0); g.moveTo(25, -16); g.lineTo(25, 0); g.stroke();
  g.fillStyle = "#c49058"; g.beginPath(); g.arc(-14, -29, 5.2, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = "#94a26f"; g.beginPath(); g.arc(0, -30, 5.2, 0, TAU); g.fill(); g.stroke();
  g.fillStyle = "#c66a52"; g.beginPath(); g.arc(14, -29, 5.2, 0, TAU); g.fill(); g.stroke();
  g.restore();
}

/* 酒旗（旗面随本地时间飘动） */
const FLAGS = [
  { px: -34, top: 430, w: 40, h: 78, text: "酒", color: "#efe4c6", textColor: "#3a2a1b", seed: 811, phase: 0.4 },
  { px: 1004, top: 424, w: 44, h: 86, text: "酒", color: "#efe4c6", textColor: "#3a2a1b", seed: 812, phase: 1.7 },
  { px: 1326, top: 470, w: 34, h: 64, text: "新酒", color: "#e6d6b0", textColor: "#4a3320", seed: 813, phase: 2.6 },
];

function drawQmFlags(ctx, t) {
  for (const f of FLAGS) {
    const sw = Math.sin(t * 2.6 + f.phase) * 0.5 + 0.5;
    const w = f.w, h = f.h;
    ctx.save();
    ctx.translate(f.px + 6, f.top - 3);
    const topPts = [], botPts = [];
    for (let i = 0; i <= 6; i++) {
      const u = i / 6;
      const wave = Math.sin(t * 3.1 + f.phase - u * 3.2) * (2 + u * 6) * (0.55 + 0.45 * sw);
      topPts.push([u * w, wave * 0.2 - u * 4]);
      botPts.push([u * w + wave * 0.7, h - u * 6 + wave]);
    }
    ctx.beginPath(); ctx.moveTo(topPts[0][0], topPts[0][1]);
    for (let i = 1; i <= 6; i++) ctx.lineTo(topPts[i][0], topPts[i][1]);
    for (let i = 6; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1]);
    ctx.closePath();
    ctx.fillStyle = withAlpha(f.color, 0.94); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.0; ctx.lineJoin = "round"; ctx.stroke();
    ctx.strokeStyle = "rgba(157,64,48,0.7)"; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(2, 2); ctx.lineTo(2, h - 5); ctx.stroke();
    // 字（随笔势略摆）
    const fs = f.text.length > 1 ? 24 : 38;
    for (let i = 0; i < f.text.length; i++) {
      const cy = h * 0.32 + i * fs * 1.08 + (f.text.length > 1 ? 0 : 0);
      const wave = Math.sin(t * 3.1 + f.phase - 0.45 * 3.2) * (2 + 0.45 * 6) * (0.55 + 0.45 * sw);
      ctx.save(); ctx.translate(w * 0.5 + wave * 0.5, cy); ctx.rotate(Math.sin(t * 2.6 + f.phase) * 0.07);
      drawText(ctx, f.text[i], 0, 0, { size: fs, family: "kai", weight: "bold", color: f.textColor, align: "center", baseline: "middle" });
      ctx.restore();
    }
    ctx.restore();
  }
}

/* ============================== 标题卡 ============================== */

function drawQmTitle(ctx) {
  const x = 40, y = 34, w = 544, h = 154;
  ctx.save();
  ctx.fillStyle = "rgba(50,36,18,0.2)"; ctx.beginPath(); ctx.roundRect(x + 4, y + 5, w, h, 7); ctx.fill();
  ctx.fillStyle = "rgba(251,244,226,0.95)"; ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill();
  ctx.strokeStyle = "#33281a"; ctx.lineWidth = 2.8; ctx.stroke();
  ctx.strokeStyle = "rgba(51,40,26,0.7)"; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.roundRect(x + 5.5, y + 5.5, w - 11, h - 11, 3); ctx.stroke();
  // 朱印
  ink.seal(ctx, x + 13, y + 21, 58, "清", { color: VERM, seed: 17, textColor: "#f8efd9" });
  drawText(ctx, "清明上河图", x + 88, y + 68, { size: 64, family: "kai", weight: "bold", color: "#261c12", letterSpacing: 7 });
  drawText(ctx, "Along the River During the Qingming Festival", x + 93, y + 103, { size: 19.5, family: "latinDisplay", style: "italic", weight: "bold", color: "#4a3523", letterSpacing: 0.5 });
  drawText(ctx, "约 1100 年 · 张择端（传）· 绢本设色", x + 93, y + 134, { size: 20.5, family: "kai", weight: "bold", color: "#7a3c28", letterSpacing: 1.3 });
  // 虹桥小纹饰
  const bx = x + w - 40, by = y + 26;
  ctx.strokeStyle = "rgba(63,100,114,0.85)"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(bx - 18, by + 14); ctx.quadraticCurveTo(bx, by - 12, bx + 18, by + 14); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx - 24, by + 14); ctx.lineTo(bx + 24, by + 14); ctx.stroke();
  ctx.restore();
}

/* ============================== 市井人物（程序动画：驻足、回头、指点） ============================== */

const ROBES = ["#c9b58f", "#8ba3a3", "#bb8b6d", "#bfa55e", "#93a582", "#cba69c", "#6f8b99", "#d9c49b"];
const PEOPLE = [
  { x: -338, y: 964, s: 0.94, type: "merchant", c: 2, d: 1, react: 2.22, ph: 0.4 },
  { x: -290, y: 966, s: 1.0, type: "woman", c: 5, d: 1, react: 2.34, ph: 1.3 },
  { x: -240, y: 962, s: 0.92, type: "porter", c: 3, d: 1, react: 2.2, ph: 2.1 },
  { x: -170, y: 964, s: 1.0, type: "scholar", c: 1, d: 1, react: 2.12, ph: 0.9 },
  { x: -112, y: 962, s: 0.92, type: "merchant", c: 6, d: 1, react: 2.28, ph: 3.2 },
  { x: -62, y: 962, s: 1.02, type: "woman", c: 2, d: 1, react: 2.05, ph: 1.7 },
  { x: -12, y: 956, s: 1.04, type: "merchant", c: 7, d: 1, react: 2.16, ph: 4.1 },
  { x: 48, y: deckY(48) + 3, s: 1.0, type: "elder", c: 0, d: 1, react: 2.0, ph: 2.8 },
  { x: 104, y: deckY(104) + 3, s: 1.0, type: "scholar", c: 4, d: 1, react: 2.1, ph: 0.2 },
  { x: 152, y: deckY(152) + 3, s: 0.74, type: "child", c: 2, d: 1, react: 1.86, ph: 1.1 },
  { x: 190, y: deckY(190) + 3, s: 1.0, type: "woman", c: 1, d: 1, react: 2.18, ph: 3.4 },
  { x: 224, y: deckY(224) + 3, s: 0.96, type: "porter", c: 0, d: 1, react: 2.28, ph: 4.7 },
  { x: 792, y: deckY(792) + 3, s: 0.72, type: "child", c: 4, d: -1, react: 1.9, ph: 2.2 },
  { x: 836, y: deckY(836) + 3, s: 1.0, type: "woman", c: 3, d: -1, react: 2.14, ph: 0.7 },
  { x: 874, y: deckY(874) + 3, s: 1.02, type: "scholar", c: 6, d: -1, react: 2.06, ph: 1.5 },
  { x: 912, y: deckY(912) + 3, s: 0.98, type: "merchant", c: 2, d: -1, react: 2.2, ph: 3.9 },
  { x: 944, y: deckY(944) + 3, s: 1.04, type: "woman", c: 5, d: -1, react: 2.28, ph: 2.6 },
  { x: 1002, y: 958, s: 1.0, type: "merchant", c: 1, d: -1, react: 2.12, ph: 4.4 },
  { x: 1044, y: 960, s: 0.9, type: "porter", c: 3, d: -1, react: 2.3, ph: 0.5 },
  { x: 1090, y: 962, s: 1.04, type: "scholar", c: 0, d: -1, react: 2.18, ph: 1.9 },
  { x: 1138, y: 960, s: 0.96, type: "elder", c: 7, d: -1, react: 2.24, ph: 3.0 },
  { x: 1212, y: 962, s: 1.02, type: "woman", c: 4, d: -1, react: 2.34, ph: 1.2 },
  { x: 1264, y: 962, s: 0.98, type: "child", c: 3, d: -1, react: 2.02, ph: 2.9 },
  { x: 1336, y: 962, s: 1.0, type: "merchant", c: 5, d: -1, react: 2.28, ph: 0.1 },
  { x: -356, y: 964, s: 1.0, type: "elder", c: 4, d: 1, react: 2.3, ph: 1.6 },
  // 前景两位稍大的看客（收边、增层次）
  { x: -72, y: 1008, s: 1.3, type: "scholar", c: 1, d: 1, react: 2.12, ph: 2.4, fg: true },
  { x: 1036, y: 1008, s: 1.26, type: "elder", c: 0, d: -1, react: 2.22, ph: 4.0, fg: true },
];

function drawPerson(ctx, p, t, local) {
  const s = p.s, dir = p.d;
  const watch = smoothstep(p.react, p.react + 0.36, local) * (1 - smoothstep(3.7, 4.5, local));
  const walk = 1 - watch;
  const stride = Math.sin(t * 5.2 + p.ph) * 2.4 * walk * s;
  const bob = Math.abs(Math.sin(t * 5.2 + p.ph)) * 1.3 * walk * s;
  const robe = ROBES[p.c % ROBES.length];
  const robeDk = "rgba(60,46,32,0.24)";
  const H = 66 * s;
  const hw = 11 * s;
  const headR = 7.6 * s;
  const topY = -H * 0.78;
  const botY = p.type === "child" ? -H * 0.16 : -H * 0.07;
  ctx.save();
  ctx.translate(p.x, p.y - bob);
  ctx.rotate(dir * watch * 0.05 + Math.sin(t * 5.2 + p.ph) * 0.012 * walk);
  // 鞋
  ctx.fillStyle = "#3c2e22";
  ctx.beginPath(); ctx.ellipse(-4.5 * s + stride, -1.8 * s, 5 * s, 2.5 * s, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(4.5 * s - stride, -1.8 * s, 5 * s, 2.5 * s, 0, 0, TAU); ctx.fill();
  // 长袍
  ctx.beginPath();
  ctx.moveTo(-hw * 0.82, topY);
  ctx.quadraticCurveTo(-hw * 1.2, topY + H * 0.25, -hw * 1.3, botY);
  ctx.quadraticCurveTo(0, botY + H * 0.06, hw * 1.3, botY);
  ctx.quadraticCurveTo(hw * 1.2, topY + H * 0.25, hw * 0.82, topY);
  ctx.quadraticCurveTo(0, topY - 3.2 * s, -hw * 0.82, topY);
  ctx.closePath();
  ctx.fillStyle = robe; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.85 * s; ctx.lineJoin = "round"; ctx.stroke();
  // 袍下方阴影与衣褶
  ctx.save(); ctx.clip();
  ctx.fillStyle = "rgba(60,44,28,0.14)"; ctx.fillRect(hw * 0.25, topY, hw * 1.6, H);
  ctx.strokeStyle = withAlpha(INK, 0.42); ctx.lineWidth = 1.1 * s; ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) { const px = (-0.55 + i * 0.5) * hw; ctx.beginPath(); ctx.moveTo(px, topY + H * 0.38); ctx.quadraticCurveTo(px + (i - 1) * 2 * s, topY + H * 0.6, px + (i - 1) * 5 * s, botY - 3 * s); ctx.stroke(); }
  ctx.restore();
  // 交领与腰带
  ctx.strokeStyle = inkCol(robe, -0.38); ctx.lineWidth = 2.0 * s; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-hw * 0.55, topY + 1); ctx.lineTo(0, topY + H * 0.2); ctx.lineTo(hw * 0.42, topY + 2); ctx.stroke();
  ctx.fillStyle = inkCol(robe, -0.25); ctx.strokeStyle = INK; ctx.lineWidth = 1.1 * s;
  const beltY = topY + H * 0.22;
  ctx.beginPath(); ctx.roundRect(-hw * 0.95, beltY, hw * 1.9, 4.4 * s, 1.5 * s); ctx.fill(); ctx.stroke();
  // 后臂（垂袖）或道具
  const shX = -dir * hw * 0.7, shY = topY + 5 * s;
  ctx.strokeStyle = inkCol(robe, -0.3); ctx.lineWidth = 5.2 * s; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(shX, shY); ctx.quadraticCurveTo(shX - dir * 4 * s, shY + H * 0.18, shX - dir * 2 * s, shY + H * 0.36); ctx.stroke();
  ctx.fillStyle = "#e2ba8e"; ctx.beginPath(); ctx.arc(shX - dir * 2 * s, shY + H * 0.37, 2.4 * s, 0, TAU); ctx.fill();
  // 指点/招手的前臂
  const pshX = dir * hw * 0.68, pshY = topY + 5 * s;
  const hangX = dir * hw * 1.26, hangY = topY + H * 0.32;
  const vary = (p.ph * 0.37) % 1;
  const ptX = dir * (20 + vary * 12 + 4 * Math.sin(t * 6.2 + p.ph)) * s, ptY = topY - 2 * s - (3 + vary * 13) * s;
  const ex = lerp(hangX, ptX, watch), ey = lerp(hangY, ptY, watch);
  ctx.strokeStyle = INK; ctx.lineWidth = 6.4 * s; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(pshX, pshY); ctx.lineTo((pshX + ex) / 2 + dir * 2 * s, (pshY + ey) / 2 - 2 * s); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.strokeStyle = robe; ctx.lineWidth = 4.0 * s; ctx.beginPath(); ctx.moveTo(pshX, pshY); ctx.lineTo((pshX + ex) / 2 + dir * 2 * s, (pshY + ey) / 2 - 2 * s); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.fillStyle = "#e8c098"; ctx.strokeStyle = INK; ctx.lineWidth = 1.2 * s;
  ctx.beginPath(); ctx.arc(ex, ey, 2.9 * s, 0, TAU); ctx.fill(); ctx.stroke();
  if (watch > 0.5) {
    ctx.strokeStyle = withAlpha("#e8c098", 0.9); ctx.lineWidth = 1.6 * s;
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + dir * 4 * s, ey - 3 * s); ctx.stroke();
  }
  // 道具
  if (p.type === "scholar") {
    // 折扇
    ctx.save(); ctx.translate(-dir * 7 * s, topY + H * 0.24); ctx.rotate(dir * (0.3 + watch * 0.25));
    ctx.fillStyle = "#f3ead0"; ctx.strokeStyle = INK; ctx.lineWidth = 1.2 * s;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 12 * s, -0.85, -0.25); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  } else if (p.type === "elder") {
    // 竹杖
    ctx.strokeStyle = "#6a4d33"; ctx.lineWidth = 2.0 * s; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-dir * 13 * s, topY + H * 0.3); ctx.lineTo(-dir * 16 * s - dir * watch * 3 * s, -1 * s); ctx.stroke();
    // 白须
    ctx.strokeStyle = "rgba(246,240,226,0.92)"; ctx.lineWidth = 2.2 * s;
    ctx.beginPath(); ctx.moveTo(dir * 1.5 * s, -H * 0.8); ctx.lineTo(dir * 3.2 * s, -H * 0.72); ctx.stroke();
  } else if (p.type === "porter") {
    // 肩上担子与两只筐
    ctx.save(); ctx.translate(0, topY + 2 * s); ctx.rotate(-0.06 * dir);
    ctx.strokeStyle = "#6a4b30"; ctx.lineWidth = 2.6 * s; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-30 * s, 0); ctx.quadraticCurveTo(0, -4 * s, 30 * s, 0); ctx.stroke();
    for (const dx of [-27, 27]) {
      ctx.strokeStyle = withAlpha(INK, 0.7); ctx.lineWidth = 1.0 * s;
      ctx.beginPath(); ctx.moveTo(dx * s, 1 * s); ctx.lineTo(dx * s - 4 * s, 15 * s); ctx.moveTo(dx * s, 1 * s); ctx.lineTo(dx * s + 4 * s, 15 * s); ctx.stroke();
      ctx.fillStyle = "#b59762"; ctx.strokeStyle = INK; ctx.lineWidth = 1.6 * s;
      ctx.beginPath(); ctx.moveTo((dx - 8) * s, 15 * s); ctx.lineTo((dx + 8) * s, 15 * s); ctx.lineTo((dx + 6) * s, 27 * s); ctx.lineTo((dx - 6) * s, 27 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = withAlpha(INK, 0.45); ctx.lineWidth = 0.9 * s; ctx.beginPath(); ctx.moveTo((dx - 7) * s, 20 * s); ctx.lineTo((dx + 7) * s, 20 * s); ctx.stroke();
    }
    ctx.restore();
  } else if (p.type === "woman") {
    // 竹篮
    ctx.save(); ctx.translate(-dir * 8 * s, topY + H * 0.36);
    ctx.fillStyle = "#c3a66e"; ctx.strokeStyle = INK; ctx.lineWidth = 1.4 * s;
    ctx.beginPath(); ctx.arc(0, 0, 7 * s, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(-8 * s, 0, 16 * s, 11 * s, 3 * s); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // 头
  const hx = dir * watch * 1.6 * s, hy = -H * 0.9;
  ctx.fillStyle = "#e8c49b"; ctx.strokeStyle = INK; ctx.lineWidth = 1.8 * s;
  ctx.beginPath(); ctx.ellipse(hx, hy, headR, headR * 1.08, 0, 0, TAU); ctx.fill(); ctx.stroke();
  // 发
  ctx.fillStyle = "#2f261e";
  ctx.beginPath(); ctx.arc(hx, hy - headR * 0.2, headR * 1.02, Math.PI * 1.04, Math.PI * 1.96); ctx.closePath(); ctx.fill();
  if (p.type === "scholar" || p.type === "elder") {
    ctx.fillStyle = "#2c2620"; ctx.beginPath(); ctx.roundRect(hx - headR * 0.9, hy - headR * 1.62, headR * 1.8, headR * 0.85, 2 * s); ctx.fill();
    ctx.strokeStyle = "#2c2620"; ctx.lineWidth = 1.8 * s; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(hx - headR * 0.85, hy - headR * 1.2); ctx.lineTo(hx - headR * 1.9, hy - headR * 0.7 - dir * 1 * s); ctx.moveTo(hx - headR * 0.6, hy - headR * 1.15); ctx.lineTo(hx - headR * 1.6, hy - headR * 0.3 - dir * 1 * s); ctx.stroke();
  } else if (p.type === "merchant" || p.type === "porter") {
    ctx.fillStyle = "#7a5a3c"; ctx.beginPath(); ctx.ellipse(hx, hy - headR * 1.12, headR * 0.95, headR * 0.55, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5 * s; ctx.stroke();
  } else if (p.type === "woman") {
    ctx.fillStyle = "#2f261e"; ctx.beginPath(); ctx.ellipse(hx - headR * 0.5, hy - headR * 1.15, headR * 0.6, headR * 0.5, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx + headR * 0.5, hy - headR * 1.15, headR * 0.6, headR * 0.5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = "#c39a4a"; ctx.lineWidth = 1.4 * s; ctx.beginPath(); ctx.moveTo(hx - headR * 0.9, hy - headR * 1.0); ctx.lineTo(hx + headR * 1.25, hy - headR * 1.3); ctx.stroke();
  } else if (p.type === "child") {
    ctx.fillStyle = "#2f261e"; ctx.beginPath(); ctx.arc(hx - headR * 0.75, hy - headR * 1.05, headR * 0.48, 0, TAU); ctx.arc(hx + headR * 0.75, hy - headR * 1.05, headR * 0.48, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(186,86,64,0.85)"; ctx.beginPath(); ctx.arc(hx - headR * 0.75, hy - headR * 1.05, headR * 0.2, 0, TAU); ctx.arc(hx + headR * 0.75, hy - headR * 1.05, headR * 0.2, 0, TAU); ctx.fill();
  }
  // 五官
  const fx = hx + dir * (watch * 1.5 + 0.8) * s;
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(fx - 2.5 * s, hy - 0.4 * s, 1.05 * s, 0, TAU); ctx.arc(fx + 2.5 * s, hy - 0.4 * s, 1.05 * s, 0, TAU); ctx.fill();
  ctx.strokeStyle = withAlpha(INK, 0.7); ctx.lineWidth = 0.95 * s; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(fx - 4.2 * s, hy - 2.6 * s); ctx.lineTo(fx - 1.6 * s, hy - 3.1 * s); ctx.moveTo(fx + 1.6 * s, hy - 3.1 * s); ctx.lineTo(fx + 4.2 * s, hy - 2.6 * s); ctx.stroke();
  if (watch > 0.45) {
    ctx.fillStyle = "#7a3d2c"; ctx.beginPath(); ctx.ellipse(fx, hy + 3.4 * s, 1.6 * s, 2.1 * s, 0, 0, TAU); ctx.fill();
  } else {
    ctx.strokeStyle = "#7a3d2c"; ctx.lineWidth = 1.1 * s; ctx.beginPath(); ctx.moveTo(fx - 1.6 * s, hy + 3.4 * s); ctx.lineTo(fx + 1.6 * s, hy + 3.4 * s); ctx.stroke();
  }
  ctx.restore();
}

function inkCol(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const k = amt < 0 ? 0 : 255, u = Math.abs(amt);
  r = Math.round(r + (k - r) * u); g = Math.round(g + (k - g) * u); b = Math.round(b + (k - b) * u);
  return "rgb(" + r + "," + g + "," + b + ")";
}

function drawQmCrowd(ctx, t, local) {
  for (const p of PEOPLE) if (!p.fg) drawPerson(ctx, p, t, local);
  for (const p of PEOPLE) if (p.fg) drawPerson(ctx, p, t, local);
}

/* ============================== 市井对白气泡 ============================== */

const BUBBLES = [
  { x: 24, y: 544, w: 296, h: 46, text: "奇哉，此鸟竟能骑行！", t0: 2.08, t1: 4.42, ax: 150 },
  { x: 22, y: 478, w: 178, h: 42, text: "我也要学！", t0: 2.0, t1: 4.28, ax: 150 },
  { x: 770, y: 594, w: 302, h: 46, text: "这车……竟不用牛拉？", t0: 2.26, t1: 4.42, ax: 846 },
  { x: 876, y: 430, w: 312, h: 46, text: "快看桥顶！鹈鹕骑车！", t0: 2.42, t1: 4.42, ax: 940 },
];

function drawQmBubbles(ctx, local) {
  for (const b of BUBBLES) {
    const appear = clamp((local - b.t0) / 0.28, 0, 1);
    const out = 1 - smoothstep(b.t1 - 0.32, b.t1, local);
    const a = smoothstep(0, 0.5, appear) * out;
    if (a <= 0.01) continue;
    const sc = 0.82 + 0.18 * easeOutBack(appear);
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
    // 指向小尾巴
    const tx = clamp(b.ax, b.x + 26, b.x + b.w - 26);
    ctx.fillStyle = "rgba(252,245,226,0.96)"; ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(tx - 10, b.y + b.h - 2); ctx.lineTo(tx + 3, b.y + b.h + 15); ctx.lineTo(tx + 12, b.y + b.h - 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 9); ctx.fill(); ctx.stroke();
    // 盖住尾巴与气泡边框的接缝
    ctx.fillStyle = "rgba(252,245,226,0.96)"; ctx.fillRect(tx - 8, b.y + b.h - 4, 18, 6);
    // 朱点
    ctx.fillStyle = VERM; ctx.beginPath(); ctx.arc(b.x + 16, b.y + b.h / 2, 4.6, 0, TAU); ctx.fill();
    drawText(ctx, b.text, b.x + 28, b.y + b.h / 2 + 1, { size: 23.5, family: "kai", weight: "bold", color: "#2b2118", baseline: "middle", letterSpacing: 1.0 });
    ctx.restore();
  }
}

/* ============================== 动态：尘土、速度线、飘絮 ============================== */

function qmPuff(ctx, x, y, r, alpha) {
  if (alpha <= 0.004) return;
  const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, "rgba(236,222,190," + alpha.toFixed(3) + ")");
  gr.addColorStop(0.6, "rgba(236,222,190," + (alpha * 0.55).toFixed(3) + ")");
  gr.addColorStop(1, "rgba(236,222,190,0)");
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

function drawQmFx(ctx, pose, t, local) {
  const gy = pose.groundY;
  // 后轮尘土
  for (let i = 0; i < 4; i++) {
    const ph = ((t * 1.35 + i * 0.25) % 1);
    const x = 300 - ph * 76 - i * 4, y = gy - 4 - ph * 15 - i * 2;
    qmPuff(ctx, x, y, 7 + ph * 15, (1 - ph) * 0.4);
  }
  // 速度线（细毫飞白）
  const sp = 0.65 + 0.35 * window01(local, 1.9, 4.2, 0.4);
  ctx.save(); ctx.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    const y = 704 + i * 23 + 3 * Math.sin(t * 6 + i);
    const len = (26 + 12 * Math.sin(t * 7.2 + i * 1.3)) * sp;
    ctx.strokeStyle = "rgba(86,72,55," + (0.24 - i * 0.02).toFixed(3) + ")"; ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.moveTo(282 - i * 3, y); ctx.lineTo(282 - i * 3 - len, y - 2); ctx.stroke();
  }
  ctx.restore();
  // 飘絮
  for (let i = 0; i < 16; i++) {
    const px = VIEW_L + ((t * (20 + (i % 4) * 5) + i * 137 + 50) % VIEW_W);
    const py = 250 + ((i * 71) % 470) + 14 * Math.sin(t * 0.9 + i);
    ctx.fillStyle = "rgba(250,246,232," + (0.5 + 0.25 * Math.sin(t + i)) + ")";
    ctx.beginPath(); ctx.ellipse(px, py, 2.1, 1.2, i + t * 0.2, 0, TAU); ctx.fill();
  }
}

/* ============================== 主体：界画工笔的鹈鹕与自行车 ============================== */

function qmCircle(hub, r, n = 60) {
  const out = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; out.push([hub.x + Math.cos(a) * r, hub.y + Math.sin(a) * r]); }
  return out;
}

function qmDenseLinear(pts, step) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
    for (let k = 0; k < n; k++) out.push([lerp(a.x, b.x, k / n), lerp(a.y, b.y, k / n)]);
  }
  out.push([pts[pts.length - 1].x, pts[pts.length - 1].y]);
  return out;
}

function qmTube(ctx, a, b, w, seed) {
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  ctx.save(); ctx.lineCap = "butt";
  ctx.strokeStyle = INK; ctx.lineWidth = w + 2.2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = INDIGO; ctx.lineWidth = Math.max(1.6, w - 0.2); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = withAlpha("#9db9b8", 0.58); ctx.lineWidth = Math.max(0.9, w * 0.22); ctx.beginPath();
  ctx.moveTo(a.x + nx * (w * 0.22) + dx * 0.07, a.y + ny * (w * 0.22) + dy * 0.07); ctx.lineTo(b.x + nx * (w * 0.22) - dx * 0.07, b.y + ny * (w * 0.22) - dy * 0.07); ctx.stroke();
  ctx.restore();
}

function qmWheel(ctx, pose, which, t) {
  const w = pose.wheels[which]; const hub = w.hub;
  const seed = which === "rear" ? 1000 : 1040;
  // 外胎：工谨双线
  ink.inkStroke(ctx, qmCircle(hub, w.r - 2.4), { color: INK, width: 3.8, alpha: 0.95, seed, wobble: 0.5, taper: false, step: 4.5, passes: 2 });
  ink.inkStroke(ctx, qmCircle(hub, w.r - 7.2), { color: INK_SOFT, width: 1.4, alpha: 0.72, seed: seed + 1, wobble: 0.4, taper: false, step: 5, passes: 1 });
  ctx.save(); ctx.strokeStyle = "rgba(41,35,27,0.5)"; ctx.lineWidth = 1.0; ctx.lineCap = "round";
  for (let i = 0; i < 36; i++) { const a = w.angle + (i / 36) * TAU; ctx.beginPath(); ctx.moveTo(hub.x + Math.cos(a) * (w.r - 7.6), hub.y + Math.sin(a) * (w.r - 7.6)); ctx.lineTo(hub.x + Math.cos(a + 0.03) * (w.r - 3.8), hub.y + Math.sin(a + 0.03) * (w.r - 3.8)); ctx.stroke(); }
  ctx.restore();
  // 轮圈双线
  ink.inkStroke(ctx, qmCircle(hub, w.rimR), { color: INK, width: 2.7, alpha: 0.93, seed: seed + 2, wobble: 0.45, taper: false, step: 4.5, passes: 2 });
  ink.inkStroke(ctx, qmCircle(hub, w.rimR - 3.4), { color: INK_SOFT, width: 1.15, alpha: 0.72, seed: seed + 3, wobble: 0.35, taper: false, step: 5, passes: 1 });
  // 二十四根细辐条
  const segs = spokeSegments(pose, which, 24);
  ctx.save(); ctx.lineCap = "round";
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    ctx.strokeStyle = withAlpha(INK, 0.5 + 0.28 * (((i * 5) % 4) / 3));
    ctx.lineWidth = 0.95;
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
  }
  ctx.restore();
  // 花鼓：鎏金小毂
  ctx.save(); ctx.beginPath(); ctx.arc(hub.x, hub.y, 8.6, 0, TAU); ctx.fillStyle = "#c69a5e"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.0; ctx.stroke();
  ctx.translate(hub.x, hub.y); ctx.rotate(w.angle); ctx.strokeStyle = withAlpha(INK, 0.72); ctx.lineWidth = 1.0;
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; ctx.beginPath(); ctx.arc(Math.cos(a) * 4.4, Math.sin(a) * 4.4, 1.7, 0, TAU); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, TAU); ctx.fillStyle = INK; ctx.fill();
  ctx.restore();
  // 轮上一点朱砂小饰
  const ra = w.angle + 1.15; const rx = hub.x + Math.cos(ra) * (w.rimR - 26), ry = hub.y + Math.sin(ra) * (w.rimR - 26);
  ctx.save(); ctx.translate(rx, ry); ctx.rotate(ra);
  ctx.fillStyle = withAlpha(VERM, 0.9); ctx.strokeStyle = INK; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(0, -3.6); ctx.lineTo(7, 0); ctx.lineTo(0, 3.6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function qmPedal(ctx, p, scale = 1, alpha = 1) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.scale(scale, scale); ctx.globalAlpha *= alpha;
  ctx.beginPath(); ctx.roundRect(-15, -4.2, 30, 8.4, 2.4); ctx.fillStyle = "#bf9760"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.9; ctx.stroke();
  ctx.strokeStyle = withAlpha(INK, 0.6); ctx.lineWidth = 1.0;
  for (let x = -9; x <= 9; x += 4.5) { ctx.beginPath(); ctx.moveTo(x, -2.8); ctx.lineTo(x, 2.8); ctx.stroke(); }
  ctx.restore();
}

function qmBike(ctx, pose, t) {
  const b = pose.bike;
  ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = INK_SOFT; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.moveTo(b.bb.x, b.bb.y); ctx.lineTo(b.pedalFar.x, b.pedalFar.y); ctx.stroke(); ctx.restore();
  qmPedal(ctx, b.pedalFar, 0.9, 0.82);
  qmWheel(ctx, pose, "rear", t);
  qmWheel(ctx, pose, "front", t);
  // 前叉
  ink.inkStroke(ctx, b.forkPts, { color: INK, width: 5.4, alpha: 0.95, seed: 1060, wobble: 0.4, taper: true, step: 5, passes: 2 });
  ink.inkStroke(ctx, b.forkPts, { color: INDIGO, width: 2.8, alpha: 0.95, seed: 1061, wobble: 0.4, taper: true, step: 5, passes: 1 });
  // 车架管：靛青主色 + 墨边
  let ti = 0;
  for (const tb of b.tubes) {
    if (tb.kind === "crankNear" || tb.kind === "crankFar") continue;
    const thin = tb.kind === "chainstay" || tb.kind === "seatstay" || tb.kind === "seatpost" || tb.kind === "stem";
    qmTube(ctx, tb.a, tb.b, thin ? tb.w * 0.78 : tb.w * 0.86, 1070 + ti++);
  }
  // 接头
  for (const p of [b.seatTop, b.headTop, b.headBottom, b.bb, b.rearHub, b.frontHub]) {
    ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, 4.4, 0, TAU); ctx.fillStyle = "#d2a663"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.7; ctx.stroke(); ctx.restore();
  }
  // 链条：细链节
  ctx.save(); ctx.strokeStyle = withAlpha(INK, 0.82); ctx.lineWidth = 1.7; ctx.lineCap = "round"; ctx.setLineDash([4.4, 3.0]); ctx.lineDashOffset = -b.chain.phase;
  ctx.beginPath(); ctx.moveTo(b.chain.topA.x, b.chain.topA.y); ctx.lineTo(b.chain.topB.x, b.chain.topB.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.chain.bottomA.x, b.chain.bottomA.y); ctx.lineTo(b.chain.bottomB.x, b.chain.bottomB.y); ctx.stroke();
  ctx.restore();
  // 牙盘：镂空花齿
  ctx.save(); ctx.translate(b.bb.x, b.bb.y);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.stroke();
  ctx.strokeStyle = withAlpha(INK_SOFT, 0.85); ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(0, 0, b.chainringR - 5.4, 0, TAU); ctx.stroke();
  ctx.save(); ctx.rotate(pose.crankAngle);
  ctx.strokeStyle = withAlpha(INK, 0.9); ctx.lineWidth = 1.15;
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (b.chainringR - 0.4), Math.sin(a) * (b.chainringR - 0.4)); ctx.lineTo(Math.cos(a) * (b.chainringR + 2.2), Math.sin(a) * (b.chainringR + 2.2)); ctx.stroke(); }
  ctx.strokeStyle = withAlpha("#c69a5e", 0.95); ctx.lineWidth = 2.8;
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.25; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 6.5, Math.sin(a) * 6.5); ctx.lineTo(Math.cos(a) * (b.chainringR - 7), Math.sin(a) * (b.chainringR - 7)); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, TAU); ctx.fillStyle = "#c69a5e"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore(); ctx.restore();
  // 飞轮
  ctx.save(); ctx.translate(b.rearHub.x, b.rearHub.y); ctx.rotate(pose.wheelAngle);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, 0, b.cogR, 0, TAU); ctx.stroke();
  ctx.lineWidth = 1.1; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (b.cogR + 0.6), Math.sin(a) * (b.cogR + 0.6)); ctx.lineTo(Math.cos(a) * (b.cogR + 2.9), Math.sin(a) * (b.cogR + 2.9)); ctx.stroke(); }
  ctx.restore();
  // 鞍：藤黄锦垫
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, b.saddlePath, true, 0.5); ctx.fillStyle = "#a66e45"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.lineJoin = "round"; ctx.stroke();
  ctx.save(); ctx.clip(); ctx.strokeStyle = "rgba(240,214,160,0.35)"; ctx.lineWidth = 0.9;
  for (let i = 0; i < 6; i++) { const xx = 404 + i * 13; ctx.beginPath(); ctx.moveTo(xx, 498); ctx.lineTo(xx + 5, 528); ctx.stroke(); }
  ctx.restore(); ctx.restore();
  // 车把
  ink.inkStroke(ctx, b.handlebarPts, { color: INK, width: 4.8, alpha: 0.95, seed: 1090, wobble: 0.35, taper: false, step: 5, passes: 2 });
  ctx.save(); ctx.strokeStyle = "#6b4c32"; ctx.lineWidth = 7.4; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(b.gripNear.x - 3, b.gripNear.y + 1); ctx.lineTo(b.handlebarPts[0][0] + 2, b.handlebarPts[0][1]); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.handlebarPts[4][0] - 2, b.handlebarPts[4][1]); ctx.lineTo(b.gripFar.x + 3, b.gripFar.y + 1); ctx.stroke(); ctx.restore();
  // 车铃
  ctx.save(); ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 5.8, 0, TAU); ctx.fillStyle = "#d8ad5e"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.0; ctx.stroke();
  ctx.beginPath(); ctx.arc(b.bell.x - 1.6, b.bell.y - 1.8, 1.8, 0, TAU); ctx.strokeStyle = "rgba(250,244,224,0.8)"; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
  // 车把上的朱红小穗（风动）
  const sw = Math.sin(t * 4.2) * 3.5;
  ctx.save(); ctx.strokeStyle = VERM; ctx.lineWidth = 2.2; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(b.gripNear.x - 4, b.gripNear.y + 3); ctx.quadraticCurveTo(b.gripNear.x - 10 + sw, b.gripNear.y + 13, b.gripNear.x - 9 + sw * 1.5, b.gripNear.y + 23); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(b.gripNear.x - 9 + sw * 1.5, b.gripNear.y + 23); ctx.lineTo(b.gripNear.x - 13 + sw, b.gripNear.y + 30); ctx.moveTo(b.gripNear.x - 9 + sw * 1.5, b.gripNear.y + 23); ctx.lineTo(b.gripNear.x - 5 + sw, b.gripNear.y + 30); ctx.stroke();
  ctx.restore();
  // 近侧曲柄与踏板
  ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 5.2; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(b.bb.x, b.bb.y); ctx.lineTo(b.pedalNear.x, b.pedalNear.y); ctx.stroke();
  ctx.strokeStyle = "#8ea8a8"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(b.bb.x, b.bb.y); ctx.lineTo(b.pedalNear.x, b.pedalNear.y); ctx.stroke(); ctx.restore();
  qmPedal(ctx, b.pedalNear, 1, 1);
}

function qmLeg(ctx, pose, side, seed) {
  const leg = pose.legs[side];
  const near = side === "near";
  const pts = qmDenseLinear([leg.hip, leg.knee, leg.foot], 6);
  const widthAt = (u) => { const v = u * 2; return v < 1 ? lerp(20, 14, v) : lerp(14, 8, v - 1); };
  ribbon(ctx, pts, widthAt, near ? "rgba(227,184,120,0.95)" : "rgba(196,166,122,0.86)");
  const E = ribbonEdges(pts, widthAt);
  const lw = near ? 2.3 : 1.65, a = near ? 0.94 : 0.64;
  ink.inkStroke(ctx, E.left, { color: INK, width: lw, alpha: a, seed: seed + 1, wobble: 0.4, taper: true, step: 4, passes: 1, pressure: (u) => 0.7 + 0.3 * Math.sin(Math.PI * u) });
  ink.inkStroke(ctx, E.right, { color: INK, width: lw, alpha: a, seed: seed + 2, wobble: 0.4, taper: true, step: 4, passes: 1, pressure: (u) => 0.7 + 0.3 * Math.sin(Math.PI * u) });
  // 胫上细鳞（工笔小弧）
  ctx.save(); ctx.strokeStyle = withAlpha(INK_SOFT, near ? 0.5 : 0.32); ctx.lineWidth = 0.95; ctx.lineCap = "round";
  for (let i = 0; i < 5; i++) { const u = 0.52 + i * 0.085; const p = pts[Math.min(pts.length - 1, Math.floor(u * (pts.length - 1)))]; ctx.beginPath(); ctx.moveTo(p[0] - 4.5, p[1] - 1); ctx.quadraticCurveTo(p[0], p[1] + 3.4, p[0] + 4.5, p[1] - 1); ctx.stroke(); }
  ctx.restore();
  // 膝节
  ctx.save(); ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, near ? 7.4 : 6.2, 0, TAU); ctx.fillStyle = near ? "#e0b176" : "#c8a274"; ctx.fill(); ctx.strokeStyle = withAlpha(INK, a); ctx.lineWidth = near ? 2.2 : 1.6; ctx.stroke(); ctx.restore();
  // 蹼足
  const web = leg.web.slice(1);
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, web, true, 0.3); ctx.fillStyle = near ? "#e3b77b" : "#cfa877"; ctx.fill(); ctx.strokeStyle = withAlpha(INK, a); ctx.lineWidth = near ? 2.2 : 1.7; ctx.lineJoin = "round"; ctx.stroke();
  ctx.strokeStyle = withAlpha(INK, a * 0.8); ctx.lineWidth = near ? 1.35 : 1.0; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(leg.foot.x - 2, leg.foot.y - 3); ctx.quadraticCurveTo(leg.foot.x + 12, leg.foot.y - 5, leg.foot.x + 27, leg.toe.y - 1); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(leg.foot.x, leg.foot.y + 1); ctx.quadraticCurveTo(leg.foot.x + 14, leg.foot.y + 1, leg.foot.x + 30, leg.toe.y + 2); ctx.stroke();
  ctx.strokeStyle = withAlpha(INK, a * 0.5); ctx.lineWidth = 0.85;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(leg.foot.x + 2 + i * 6, leg.foot.y - 5); ctx.lineTo(leg.foot.x + 5 + i * 6, leg.foot.y + 4); ctx.stroke(); }
  ctx.restore();
  if (near) {
    for (let i = 0; i < 3; i++) {
      const bx = leg.hip.x - 7 - i * 3, by = leg.hip.y + 3 + i * 4;
      ink.inkStroke(ctx, [[bx, by], [bx - 15, by + 7], [bx - 22 + i * 2, by + 17 + i * 2]], { color: INK, width: 2.2, alpha: 0.8, seed: seed + 40 + i, wobble: 0.45, taper: true, step: 4, passes: 1 });
    }
  }
}

function qmHead(ctx, pose, t, local) {
  const h = pose.head;
  ctx.save();
  ctx.beginPath(); traceSmooth(ctx, h.silhouette, true, 0.5); ctx.fillStyle = PAPER_HI; ctx.fill();
  ctx.save(); ctx.clip();
  // 喉囊：淡赭藤黄
  ctx.beginPath(); traceSmooth(ctx, h.pouch, true, 0.5); ctx.fillStyle = "rgba(224,176,108,0.42)"; ctx.fill();
  const pg = ctx.createLinearGradient(h.center.x + 6, h.center.y + 16, h.center.x + 190, h.center.y + 100);
  pg.addColorStop(0, "rgba(198,140,72,0.05)"); pg.addColorStop(1, "rgba(168,104,52,0.42)");
  ctx.fillStyle = pg; ctx.beginPath(); traceSmooth(ctx, h.pouch, true, 0.5); ctx.fill();
  // 上喙：藤黄赭
  ctx.beginPath(); ctx.moveTo(h.upperBill[0][0], h.upperBill[0][1]); for (let i = 1; i < h.upperBill.length; i++) ctx.lineTo(h.upperBill[i][0], h.upperBill[i][1]); ctx.closePath();
  ctx.fillStyle = "rgba(216,168,98,0.54)"; ctx.fill();
  const bg2 = ctx.createLinearGradient(h.billBase.x, h.billBase.y, h.billTip.x, h.billTip.y);
  bg2.addColorStop(0, "rgba(160,98,46,0)"); bg2.addColorStop(1, "rgba(136,78,38,0.42)");
  ctx.fillStyle = bg2; ctx.fill();
  // 冠部藤黄、颈侧花青
  const hg = ctx.createLinearGradient(h.center.x - 26, h.center.y - 42, h.center.x + 12, h.center.y + 60);
  hg.addColorStop(0, "rgba(198,164,84,0.48)"); hg.addColorStop(0.55, "rgba(198,164,84,0)"); hg.addColorStop(1, "rgba(86,126,124,0.34)");
  ctx.fillStyle = hg; ctx.fillRect(490, 206, 250, 250);
  // 喉囊细折纹
  const po = h.pouch;
  for (let i = 0; i < 4; i++) {
    const a = po[1 + i], b2 = po[7 + i], c2 = po[10 + i];
    ctx.beginPath(); ctx.moveTo(a[0], a[1] + 2); ctx.quadraticCurveTo(b2[0] - 10, b2[1] + 4 + i, c2[0], c2[1] - 2 - i * 2.4); ctx.strokeStyle = withAlpha("#6d4a28", 0.42); ctx.lineWidth = 1.25; ctx.lineCap = "round"; ctx.stroke();
  }
  ctx.restore();
  // 外轮廓：工谨匀细
  ink.inkStroke(ctx, dense(h.silhouette, 4, true), { color: INK, width: 3.9, alpha: 0.96, seed: 1111, wobble: 0.55, taper: false, step: 4.5, passes: 2, pressure: (u) => 0.82 + 0.18 * Math.pow(Math.abs(Math.sin(u * Math.PI * 4 + 0.6)), 1.4) });
  ink.inkStroke(ctx, h.lowerBill.slice(0, 6), { color: INK, width: 2.2, alpha: 0.9, seed: 1112, wobble: 0.35, taper: true, step: 4, passes: 1 });
  ink.inkStroke(ctx, h.lowerBill.slice(5), { color: INK, width: 1.8, alpha: 0.84, seed: 1113, wobble: 0.35, taper: true, step: 4, passes: 1 });
  const ub = h.upperBill;
  ink.inkStroke(ctx, [[ub[0][0] + 10, ub[0][1] + 5], [(ub[2][0] + ub[3][0]) / 2, ub[2][1] + 5], [ub[5][0] - 12, ub[5][1] - 4]], { color: "#5c3d22", width: 1.5, alpha: 0.62, seed: 1114, wobble: 0.4, taper: true, step: 4, passes: 1 });
  ctx.save(); ctx.beginPath(); ctx.ellipse(h.billBase.x + 29, h.billBase.y - 10, 5.4, 1.9, 0.22, 0, TAU); ctx.fillStyle = withAlpha(INK, 0.78); ctx.fill(); ctx.restore();
  // 喙尖小钩线
  ink.inkStroke(ctx, [[h.billTip.x - 8, h.billTip.y - 17], [h.billTip.x - 3, h.billTip.y - 8], [h.billTip.x - 7, h.billTip.y - 1]], { color: INK_SOFT, width: 1.5, alpha: 0.66, seed: 1115, wobble: 0.25, taper: true, step: 3, passes: 1 });
  // 头颈细羽
  ctx.save(); ctx.strokeStyle = withAlpha(INK_SOFT, 0.56); ctx.lineWidth = 1.3; ctx.lineCap = "round";
  for (let i = 0; i < 6; i++) { const p = pose.neck.points[2 + (i % 4)]; const yy = p.y + 5 + Math.floor(i / 4) * 10; ctx.beginPath(); ctx.moveTo(p.x - p.w * 0.45, yy); ctx.quadraticCurveTo(p.x - p.w * 0.9, yy + 5, p.x - p.w * 1.02, yy + 11); ctx.stroke(); }
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(h.center.x - 27 + i * 5, h.center.y - 13 + i * 4); ctx.quadraticCurveTo(h.center.x - 19 + i * 5, h.center.y - 8 + i * 4, h.center.x - 10 + i * 5, h.center.y - 12 + i * 4); ctx.stroke(); }
  ctx.restore();
  // 冠羽三绺（细而飘）
  for (let k = 0; k < 3; k++) {
    const bx = h.crown.x - 3 + k * 3, by = h.crown.y - 3 + k * 2;
    const sw = Math.sin(t * 3.1 + k * 1.2) * 3.2;
    const guide = [[bx, by], [bx - 12 - k * 3, by - 15 - k * 4], [bx - 29 - k * 8, by - 23 - k * 5 + sw * 0.5], [bx - 45 - k * 10, by - 18 - k * 6 + sw], [bx - 55 - k * 10, by - 27 - k * 6 + sw * 0.7]];
    const D = dense(guide, 4);
    const wf = (u) => (6.2 - k * 1.0) * (0.28 + 0.72 * Math.pow(Math.sin(Math.PI * clamp(0.05 + u * 0.92, 0, 1)), 0.6));
    ribbon(ctx, D, wf, "#d8b476");
    const E = ribbonEdges(D, wf);
    ink.inkStroke(ctx, E.left, { color: INK, width: 1.7, alpha: 0.9, seed: 1120 + k * 3, wobble: 0.4, taper: true, step: 4, passes: 1 });
    ink.inkStroke(ctx, E.right, { color: INK, width: 1.7, alpha: 0.9, seed: 1121 + k * 3, wobble: 0.4, taper: true, step: 4, passes: 1 });
    ink.inkStroke(ctx, guide, { color: "#6f4d2c", width: 0.95, alpha: 0.55, seed: 1122 + k * 3, wobble: 0.25, taper: true, step: 4, passes: 1 });
  }
  // 眼
  const ex = h.eye.x, ey = h.eye.y;
  const blink = Math.max(pulse(local, 0.7, 0.045), pulse(local, 2.86, 0.055));
  ctx.save();
  if (blink > 0.55) {
    ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(ex - 9, ey - 1); ctx.quadraticCurveTo(ex, ey + 5, ex + 9, ey - 2); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(ex, ey, h.eyeR + 3.2, 0, TAU); ctx.fillStyle = PAPER_HI; ctx.fill();
    ctx.beginPath(); ctx.arc(ex, ey, h.eyeR + 0.3, 0, TAU); ctx.fillStyle = "#dcae62"; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.9; ctx.stroke();
    ctx.beginPath(); ctx.arc(ex + 1.3, ey + 0.4, h.pupilR + 0.6, 0, TAU); ctx.fillStyle = INK; ctx.fill();
    ctx.beginPath(); ctx.arc(ex - 0.7, ey - 1.7, 1.15, 0, TAU); ctx.fillStyle = PAPER_HI; ctx.fill();
    ctx.beginPath(); ctx.arc(ex, ey, h.eyeR + 6.2, Math.PI * 1.1, Math.PI * 1.88); ctx.strokeStyle = INK; ctx.lineWidth = 2.0; ctx.lineCap = "round"; ctx.stroke();
  }
  ctx.restore();
  ink.inkStroke(ctx, [[ex - 16, ey + 10], [ex - 15, ey + 18], [ex - 23, ey + 22]], { color: INK_SOFT, width: 1.7, alpha: 0.66, seed: 1126, wobble: 0.25, taper: true, step: 4, passes: 1 });
  ink.inkStroke(ctx, [[ex - 7, ey + 13], [ex - 3, ey + 21], [ex - 10, ey + 27]], { color: INK_SOFT, width: 1.7, alpha: 0.6, seed: 1127, wobble: 0.25, taper: true, step: 4, passes: 1 });
  ctx.restore();
}

function qmWingNear(ctx, pose, t, local) {
  const w = pose.wings.near;
  // 披风羽三片：淡青绿染尖
  for (let k = 0; k < 3; k++) {
    const r0 = [w.shoulder.x - 12 - k * 5, w.shoulder.y + 15 + k * 9];
    const sw = Math.sin(t * 3.1 + k * 1.1) * (3.6 + 0.8 * Math.sin(t * 0.8 + k));
    const guide = [r0, [r0[0] - 36, r0[1] - 7 + k * 6], [r0[0] - 82 - k * 6, r0[1] + 3 + k * 11 + sw], [r0[0] - 124 - k * 6, r0[1] + 21 + k * 13 + sw * 1.25]];
    const D = dense(guide, 5);
    const wf = (u) => (16 - k * 2.4) * Math.pow(Math.sin(Math.PI * clamp(0.1 + 0.88 * u, 0, 1)), 0.55) * (1 - 0.24 * u) + 0.8;
    const rt = D[0], tip = D[D.length - 1];
    const fg = ctx.createLinearGradient(rt[0], rt[1], tip[0], tip[1]);
    fg.addColorStop(0, "#f8f1dd"); fg.addColorStop(0.6, "#dfe6d5"); fg.addColorStop(1, "#79a09a");
    ribbon(ctx, D, wf, fg);
    const E = ribbonEdges(D, wf);
    ink.inkStroke(ctx, E.left, { color: INK, width: 2.1, alpha: 0.92, seed: 1130 + k * 3, wobble: 0.45, taper: true, step: 4, passes: 1 });
    ink.inkStroke(ctx, E.right, { color: INK, width: 2.1, alpha: 0.92, seed: 1131 + k * 3, wobble: 0.45, taper: true, step: 4, passes: 1 });
    ink.inkStroke(ctx, guide, { color: INK_SOFT, width: 1.1, alpha: 0.56, seed: 1132 + k * 3, wobble: 0.3, taper: true, step: 4, passes: 1 });
    ctx.save(); ctx.strokeStyle = withAlpha(INK_SOFT, 0.4); ctx.lineWidth = 0.85; ctx.lineCap = "round";
    for (let j = 0; j < 7; j++) { const u = 0.34 + j * 0.085; const p = D[Math.floor(u * (D.length - 1))]; ctx.beginPath(); ctx.moveTo(p[0] + 2.5, p[1] - 3); ctx.lineTo(p[0] - 6, p[1] + 6); ctx.stroke(); }
    ctx.restore();
  }
  // 五根主飞羽：纸白染花青
  for (let i = 0; i < w.feathers.length; i++) {
    const f = w.feathers[i];
    ctx.save();
    const fp = featherPath(f);
    const fg = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]);
    fg.addColorStop(0, "#fbf5e4"); fg.addColorStop(0.52, "#e6e8d9"); fg.addColorStop(1, "#7da29d");
    ctx.fillStyle = fg; ctx.fill(fp);
    ctx.strokeStyle = withAlpha(INK, 0.92); ctx.lineWidth = 2.0; ctx.lineJoin = "round"; ctx.stroke(fp);
    const cm = [(f.ctrlTop[0] + f.ctrlBottom[0]) / 2, (f.ctrlTop[1] + f.ctrlBottom[1]) / 2];
    const rib = [];
    for (let k = 0; k <= 12; k++) { const u = k / 12, v = 1 - u; rib.push([v * v * f.root[0] + 2 * v * u * cm[0] + u * u * f.tip[0], v * v * f.root[1] + 2 * v * u * cm[1] + u * u * f.tip[1]]); }
    ctx.strokeStyle = withAlpha("#264540", 0.42); ctx.lineWidth = 0.95; ctx.lineCap = "round";
    for (let k = 1; k < rib.length - 1; k++) {
      const p = rib[k], q = rib[k + 1];
      let tx = q[0] - p[0], ty = q[1] - p[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      let nx = -ty, ny = tx;
      if ((f.ctrlBottom[0] - f.root[0]) * nx + (f.ctrlBottom[1] - f.root[1]) * ny < 0) { nx = -nx; ny = -ny; }
      const bl = 5 + 7 * Math.sin((k / rib.length) * Math.PI);
      ctx.beginPath(); ctx.moveTo(p[0] + nx * 1.2, p[1] + ny * 1.2); ctx.lineTo(p[0] + nx * bl - tx * 3.4, p[1] + ny * bl - ty * 3.4); ctx.stroke();
    }
    ink.inkStroke(ctx, rib, { color: INK_SOFT, width: 1.4, alpha: 0.72, seed: 1140 + i, wobble: 0.3, taper: true, step: 4, passes: 1 });
    ctx.restore();
  }
  // 翼臂覆羽
  const path = wingPath(pose, "near");
  ctx.save(); ctx.fillStyle = PAPER_HI; ctx.fill(path);
  ctx.save(); ctx.clip(path);
  const cov = ctx.createLinearGradient(w.shoulder.x - 30, w.shoulder.y - 20, w.wrist.x + 10, w.wrist.y + 30);
  cov.addColorStop(0, "rgba(196,182,132,0.08)"); cov.addColorStop(0.55, "rgba(122,152,146,0.18)"); cov.addColorStop(1, "rgba(72,118,124,0.42)");
  ctx.fillStyle = cov; ctx.fillRect(430, 350, 280, 240);
  // 覆羽鳞片小弧（工笔排线）
  ctx.strokeStyle = withAlpha(INK_SOFT, 0.58); ctx.lineWidth = 1.35; ctx.lineCap = "round";
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 4; i++) {
      const u = 0.12 + i * 0.2 + r * 0.06;
      const px = lerp(w.shoulder.x - 6, w.wrist.x - 12, u) + r * 4, py = lerp(w.shoulder.y + 20, w.wrist.y - 14, u) + r * 11;
      ctx.beginPath(); ctx.moveTo(px - 9, py - 3); ctx.quadraticCurveTo(px + 1, py + 8, px + 12, py - 2); ctx.stroke();
    }
  }
  ctx.strokeStyle = withAlpha(INK_SOFT, 0.42); ctx.lineWidth = 1.0;
  for (let i = 0; i < 7; i++) { const u = i / 6; const px = lerp(w.shoulder.x - 8, w.wrist.x - 6, u), py = lerp(w.shoulder.y + 4, w.wrist.y - 18, u); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 4, py + 15); ctx.stroke(); }
  ctx.restore();
  ink.inkStroke(ctx, dense(w.outline, 5, true), { color: INK, width: 3.7, alpha: 0.96, seed: 1151, wobble: 0.55, taper: false, step: 4.5, passes: 2, pressure: (u) => 0.8 + 0.2 * Math.pow(Math.abs(Math.sin(u * Math.PI * 2.4 + 0.3)), 1.3) });
  ctx.restore();
}

function qmRig(ctx, pose, t, local) {
  const w = pose.wings;
  // 远侧翼
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, w.far.outline, true, 0.5); ctx.fillStyle = "rgba(90,124,124,0.42)"; ctx.fill(); ctx.restore();
  ink.inkStroke(ctx, dense(w.far.outline, 5, true), { color: INK_SOFT, width: 2.2, alpha: 0.72, seed: 1201, wobble: 0.65, taper: false, step: 5, passes: 1 });
  ink.inkStroke(ctx, [[w.far.shoulder.x, w.far.shoulder.y], [w.far.elbow.x, w.far.elbow.y], [w.far.wrist.x, w.far.wrist.y]], { color: INK_SOFT, width: 1.6, alpha: 0.52, seed: 1202, wobble: 0.4, taper: true, step: 5, passes: 1 });
  qmLeg(ctx, pose, "far", 1210);
  qmBike(ctx, pose, t);
  // 尾羽
  const tl = pose.tail;
  ctx.save(); ctx.beginPath(); traceSmooth(ctx, tl.outline, true, 0.55); ctx.fillStyle = PAPER_HI; ctx.fill();
  ctx.save(); ctx.clip(); const tg = ctx.createLinearGradient(340, 430, 250, 430); tg.addColorStop(0, "rgba(64,108,110,0)"); tg.addColorStop(1, "rgba(58,100,104,0.5)"); ctx.fillStyle = tg; ctx.fillRect(238, 380, 130, 110); ctx.restore();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineJoin = "round"; ctx.stroke(); ctx.restore();
  for (const idx of [2, 4, 6, 8, 10]) {
    const tip = tl.outline[Math.min(12, idx)];
    ink.inkStroke(ctx, [[tl.base.x, tl.base.y], [(tl.base.x + tip[0]) / 2, (tl.base.y + tip[1]) / 2 - 2.5], tip], { color: INK_SOFT, width: 1.55, alpha: 0.62, seed: 1240 + idx, wobble: 0.35, taper: true, step: 4, passes: 1 });
  }
  // 身体
  const body = bodyPath(pose);
  const cx = pose.body.center.x, cy = pose.body.center.y;
  ctx.save(); ctx.fillStyle = PAPER_HI; ctx.fill(body);
  ctx.save(); ctx.clip(body);
  const bg = ctx.createLinearGradient(cx - 100, cy - 70, cx + 70, cy + 100);
  bg.addColorStop(0, "rgba(214,186,134,0)"); bg.addColorStop(0.55, "rgba(202,172,118,0.14)"); bg.addColorStop(1, "rgba(160,122,78,0.38)");
  ctx.fillStyle = bg; ctx.fillRect(cx - 180, cy - 140, 360, 280);
  const bb = ctx.createLinearGradient(cx - 120, cy, cx - 10, cy + 80);
  bb.addColorStop(0, "rgba(70,112,118,0.36)"); bb.addColorStop(1, "rgba(70,116,110,0)");
  ctx.fillStyle = bb; ctx.fillRect(cx - 180, cy - 140, 360, 280);
  // 细羽：四排鱼鳞小弧
  for (let row = 0; row < 4; row++) {
    const n = 7 - row;
    for (let k = 0; k < n; k++) {
      const bx = cx - 62 + k * (116 / (n - 1)) + row * 5 + (row === 1 ? 3 : 0);
      const by = cy - 10 + row * 19 + 4 * Math.sin(k * 1.7 + row * 0.8);
      ctx.strokeStyle = withAlpha(INK_SOFT, 0.58); ctx.lineWidth = 1.35; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(bx - 10, by - 4); ctx.quadraticCurveTo(bx + 1, by + 8, bx + 12, by - 3); ctx.stroke();
      ctx.strokeStyle = withAlpha(INK_SOFT, 0.28); ctx.lineWidth = 0.85;
      ctx.beginPath(); ctx.moveTo(bx - 4, by + 0); ctx.quadraticCurveTo(bx + 1, by + 4, bx + 6, by); ctx.stroke();
    }
  }
  // 腹侧细毛
  ctx.strokeStyle = withAlpha(INK_SOFT, 0.32); ctx.lineWidth = 0.9;
  for (let k = 0; k < 10; k++) { const bx = cx - 84 + k * 15; ctx.beginPath(); ctx.moveTo(bx, cy + 62 + (k % 3) * 3); ctx.lineTo(bx + 2, cy + 76 + (k % 3) * 3); ctx.stroke(); }
  ctx.restore();
  ink.inkStroke(ctx, dense(pose.body.outline, 5, true), { color: INK, width: 4.0, alpha: 0.96, seed: 1231, wobble: 0.6, taper: false, step: 5, passes: 2, pressure: (u) => 0.8 + 0.2 * Math.pow(Math.abs(Math.sin(u * Math.PI * 3 + 0.55)), 1.3) });
  ctx.restore();
  qmHead(ctx, pose, t, local);
  qmLeg(ctx, pose, "near", 1290);
  qmWingNear(ctx, pose, t, local);
}

/* ============================== render ============================== */
const BG_QM = "s06_qm_bg_v2";
export default {
  id: "s06_qingming",
  render(ctx, t, env) {
    const local = env.local;
    const pose = computePose(t);
    drawLayer(ctx, layer(BG_QM, drawQmBg));
    drawQmFlags(ctx, t);
    drawQmCrowd(ctx, t, local);
    drawQmFx(ctx, pose, t, local);
    qmRig(ctx, pose, t, local);
    drawQmBubbles(ctx, local);
    drawQmTitle(ctx);
  },
};




