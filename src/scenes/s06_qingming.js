/**
 * 6 · 清明上河图（约 1100，张择端 · 绢本设色 · 界画）
 * 卷轴世界（世界宽 1777.78，主角世界 x=500−dx 从 −388.9 扫到 1388.9）：
 * 汴京瓦肆、酒旗、柳岸与漕船为远景；放大到真实建筑尺度的三重檐酒楼、虹桥与市井人物为中景；
 * 工谨界画的桥板与石板街为路面。全部布景使用 1.0× 世界坐标，随舞台 translate(dx) 同步卷动。
 * 桥面以 y=842 为街面基线：x=−150 / 1150 两端与街面齐平且切线归零（local 0/6 过框窗口主角
 * 仍在标准 (500,842)/1），中段为高度 100 的缓和拱线（跨度 1300、桥板厚 40，较上一版加宽加高）。
 * 每帧按主角世界 x 解出前后轮同时贴住桥面的整体抬升 dy 与俯仰角；沿街楼群跨越桥跨的部分以桥面
 * 为遮挡边界（桥后楼阁），标题与对白框钉在镜头前，
 * 对白尾巴逐帧指向画面里正在回头的路人。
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

/* ===== 卷轴世界路面：桥面拱线（世界 x ∈ [VIEW_L, VIEW_R]） ===== */
const ROAD_Y = 842;                 // 平坦街面 / 过框基线
const BR_X0 = -150;                 // 桥左端（两端留平路，画框扫过主体时 dy=rot=0）
const BR_X1 = 1150;                 // 桥右端
const BR_LEN = BR_X1 - BR_X0;       // 1300
const BR_H = 100;                   // 桥顶相对街面的隆起
const BR_DECK = 40;                 // 桥面板厚度（界画木构层次）

function roadY(x) {
  if (x <= BR_X0 || x >= BR_X1) return ROAD_Y;
  const s = Math.sin(Math.PI * ((x - BR_X0) / BR_LEN));
  return ROAD_Y - BR_H * s * s;
}
function roadSlope(x) {
  if (x <= BR_X0 || x >= BR_X1) return 0;
  return -(BR_H * Math.PI / BR_LEN) * Math.sin(2 * Math.PI * ((x - BR_X0) / BR_LEN));
}

/**
 * 双轮贴地解：把整只鹈鹕+车绕两轮轮底中点 A 旋转 rot、竖直平移 dy，
 * 使前后轮轮底（hub.y + r）分别落在 roadY(x) + pose 自身的地面呼吸（groundY−842）上。
 * 桥外直接返回 dy=0 / rot=0，保证 local 0/6 与相邻版块的标准 pose 完全一致。
 */
function rigContact(pose, heroX) {
  const wr = pose.wheels.rear, wf = pose.wheels.front;
  const r = wr.r;
  const ax = (wr.hub.x + wf.hub.x) / 2;
  const ay = wr.hub.y + r;                 // 两轮轮底基线（= 842 + bobY）
  const bob = ay - ROAD_Y;
  const half = (wf.hub.x - wr.hub.x) / 2;  // 148
  const base = {
    ax, ay, bob, r, half, dy: 0, rot: 0,
    xr: wr.hub.x, yr: wr.hub.y + r, xf: wf.hub.x, yf: wf.hub.y + r,
  };
  // 不平移时也要检查：前后轮跨在桥端外时，可能一只轮已上桥、另一只还在街面。
  const surf = (x) => roadY(x) + bob;
  let th = 0;
  for (let i = 0; i < 5; i++) {
    const c = Math.cos(th), s = Math.sin(th);
    const xr = ax - half * c + r * s;
    const xf = ax + half * c + r * s;
    th = Math.asin(clamp((surf(xf) - surf(xr)) / (2 * half), -0.5, 0.5));
  }
  const c = Math.cos(th), s = Math.sin(th);
  const xr = ax - half * c + r * s;
  const xf = ax + half * c + r * s;
  const dy = surf(xr) - ay + half * s - r * (1 - c);
  return { ax, ay, bob, r, half, dy, rot: th, xr, yr: surf(xr), xf, yf: surf(xf) };
}

/* ============================== 界画：屋顶、店面、彩楼欢门 ============================== */

function qRoof(g, cx, topY, topHalf, eaveY, eaveHalf, opt = {}) {
  const { tile = "#6b8084", seed = 1, upturn = 14, alpha = 1, bells = false } = opt;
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
  // 檐角风铃（顶层大屋顶）
  if (bells) {
    for (const sgn of [-1, 1]) {
      const bx = cx + sgn * (eaveHalf + 22), by = eaveY - upturn + 2;
      g.strokeStyle = withAlpha(INK, 0.8); g.lineWidth = 1.7; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by + 12); g.stroke();
      g.fillStyle = withAlpha(GAMBOGE, 0.92); g.strokeStyle = INK; g.lineWidth = 1.4;
      g.beginPath(); g.ellipse(bx, by + 17, 4.6, 6.0, 0, 0, TAU); g.fill(); g.stroke();
      g.strokeStyle = withAlpha(VERM, 0.85); g.lineWidth = 1.6; g.beginPath(); g.moveTo(bx, by + 23); g.lineTo(bx, by + 34); g.stroke();
    }
  }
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
    const rows = Math.max(3, Math.round((y1 - y0) / 30));
    for (let j = 1; j < rows; j++) { const yy = y0 + ((y1 - y0) * j) / rows; g.beginPath(); g.moveTo(x0 + 2, yy); g.lineTo(x1 - 2, yy); g.stroke(); }
  } else if (kind === "open") {
    g.fillStyle = "rgba(88,64,44,0.82)"; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, "rgba(46,32,22,0.4)"); gr.addColorStop(1, "rgba(120,86,52,0.1)");
    g.fillStyle = gr; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    // 柜台与酒坛（随开间尺度放大）
    const z = clamp((x1 - x0) / 64, 0.8, 2.0);
    g.strokeStyle = "rgba(240,224,192,0.5)"; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x0 + 3, y1 - 17 * z); g.lineTo(x1 - 3, y1 - 17 * z); g.stroke();
    g.fillStyle = "rgba(210,180,130,0.65)"; g.strokeStyle = withAlpha(INK, 0.5); g.lineWidth = 0.9;
    const rng = seededRandom(seed);
    const nJ = Math.max(3, Math.min(6, Math.round((x1 - x0) / 34)));
    for (let k = 0; k < nJ; k++) { const jx = x0 + 6 * z + rng() * Math.max(4, x1 - x0 - 12 * z), jy = y1 - 23 * z; g.beginPath(); g.ellipse(jx, jy, (3.4 + rng() * 2) * z, (4.6 + rng() * 2) * z, 0, 0, TAU); g.fill(); g.stroke(); }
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
      g.beginPath(); g.roundRect(cx - 46, baseY - h1 - 19, 92, 36, 4); g.fill(); g.stroke();
      g.strokeStyle = withAlpha(INK, 0.45); g.lineWidth = 1.1; g.beginPath(); g.roundRect(cx - 42, baseY - h1 - 15, 84, 28, 3); g.stroke();
      drawText(g, sign, cx, baseY - h1 + 1, { size: 26, family: "kai", weight: "bold", color: "#35281a", align: "center", baseline: "middle", letterSpacing: 6 });
    }
  } else {
    qFloor(g, cx, baseY - h, baseY, w, bays, kinds, { seed, cloth });
    qRoof(g, cx, baseY - h - roofH, w * 0.3, baseY - h + 6, w * 0.58, { tile, seed: seed + 2, upturn: 14 });
    if (sign) {
      g.fillStyle = signColor; g.strokeStyle = INK; g.lineWidth = 2.0;
      g.beginPath(); g.roundRect(cx - 40, baseY - h - 8, 80, 32, 4); g.fill(); g.stroke();
      g.strokeStyle = withAlpha(INK, 0.45); g.lineWidth = 1.1; g.beginPath(); g.roundRect(cx - 36, baseY - h - 4, 72, 24, 3); g.stroke();
      drawText(g, sign, cx, baseY - h + 8, { size: 22, family: "kai", weight: "bold", color: "#35281a", align: "center", baseline: "middle", letterSpacing: 5 });
    }
  }
  g.restore();
}

/** 匾额：界画朱框、楷书大字。 */
function qPlaque(g, cx, cy, w, h, text, opt = {}) {
  const { color = "#e8d8b2", textColor = "#35281a" } = opt;
  g.save();
  g.fillStyle = color; g.strokeStyle = INK; g.lineWidth = Math.max(2.0, h * 0.055); g.lineJoin = "round";
  g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, Math.max(3, h * 0.12)); g.fill(); g.stroke();
  g.strokeStyle = withAlpha(INK, 0.45); g.lineWidth = Math.max(1.1, h * 0.03);
  g.beginPath(); g.roundRect(cx - w / 2 + h * 0.12, cy - h / 2 + h * 0.12, w - h * 0.24, h - h * 0.24, 3); g.stroke();
  const size = h * 0.66;
  drawText(g, text, cx, cy + size * 0.04, { size, family: "kai", weight: "bold", color: textColor, align: "center", baseline: "middle", letterSpacing: Math.max(2, size * 0.16) });
  g.restore();
}

/**
 * 三层重檐酒楼：底层敞厅 + 两道腰檐回廊 + 顶层歇山式大屋顶。
 * o: {cx, baseY, w, h, roofH, bays, kinds, sign, sideSign, signColor, cloth, tile, seed, alpha}
 */
function qTavern(g, o) {
  const {
    cx, baseY, w, h, roofH = 112, bays = 5,
    kinds = ["lattice", "open", "lattice", "open", "lattice"],
    sign = "", sideSign = "", signColor = "#e8d8b2", cloth = RUST_L, tile = "#6b8084",
    seed = 1, alpha = 1,
  } = o;
  g.save(); g.globalAlpha *= alpha;
  const h1 = h * 0.40, h2 = h * 0.32;
  const w1 = w * 0.98, w2 = w * 0.80, w3 = w * 0.64;
  const y1 = baseY - h1, y2 = y1 - h2, y3 = baseY - h;
  const t1 = y1 - h * 0.085, e1 = y1 + 8;         // 腰檐一
  const t2 = y2 - h * 0.075, e2 = y2 + 8;         // 腰檐二
  // 底层敞厅
  qFloor(g, cx, y1, baseY, w1, bays, kinds, { seed, cloth });
  // 腰檐一、二层
  qRoof(g, cx, t1, w * 0.32, e1, w * 0.56, { tile, seed: seed + 1, upturn: 13 });
  qFloor(g, cx, y2, t1 + h * 0.03, w2, Math.max(3, bays - 1), ["lattice", "door", "lattice", "lattice", "door", "lattice"], { seed: seed + 5, cloth });
  // 腰檐二、三层
  qRoof(g, cx, t2, w * 0.25, e2, w * 0.46, { tile, seed: seed + 2, upturn: 12 });
  qFloor(g, cx, y3, t2 + h * 0.03, w3, Math.max(3, bays - 2), ["lattice", "lattice", "door", "lattice"], { seed: seed + 9, cloth });
  // 顶层大屋顶（檐角悬风铃）
  qRoof(g, cx, baseY - h - roofH, w * 0.22, baseY - h + 8, w * 0.56, { tile, seed: seed + 3, upturn: 17, bells: true });
  // 两层回廊栏杆
  for (const [yy, rr, n] of [[t1 + h * 0.03, w * 0.485, 24], [t2 + h * 0.03, w * 0.405, 20]]) {
    g.strokeStyle = withAlpha(INK, 0.82); g.lineWidth = 1.7; g.lineCap = "butt";
    for (let i = 0; i <= n; i++) { const xx = cx - rr + (2 * rr * i) / n; g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx, yy - 12); g.stroke(); }
    g.lineWidth = 2.3; g.beginPath(); g.moveTo(cx - rr, yy - 11); g.lineTo(cx + rr, yy - 11); g.stroke();
  }
  // 底层遮阳布篷（挂在腰檐之下）
  const ay = e1 + 9, ah = h * 0.036;
  g.fillStyle = withAlpha(cloth, 0.85);
  g.beginPath(); g.moveTo(cx - w1 * 0.455, ay); g.lineTo(cx + w1 * 0.455, ay); g.lineTo(cx + w1 * 0.50, ay + ah); g.lineTo(cx - w1 * 0.50, ay + ah); g.closePath(); g.fill();
  g.strokeStyle = INK; g.lineWidth = 1.9; g.stroke();
  g.strokeStyle = withAlpha(INK, 0.4); g.lineWidth = 1.0;
  for (let i = 1; i < 12; i++) { const xx = cx - w1 * 0.455 + (w1 * 0.91 * i) / 12; g.beginPath(); g.moveTo(xx, ay + 1); g.lineTo(xx + (i - 6) * 1.2, ay + ah - 1); g.stroke(); }
  // 匾额
  if (sign) {
    const sw = Math.max(100, w * 0.36), sh = sw * 0.38;
    qPlaque(g, cx, y3 + h * 0.105, sw, sh, sign, { color: signColor, seed: seed + 31 });
  }
  // 侧面竖招（挂在腰檐一侧）
  if (sideSign) {
    const sw = Math.max(30, w * 0.105), sh = sw * (1.0 + sideSign.length * 0.86);
    const sx = cx + w1 * 0.37, sy = e1 + 16;
    g.strokeStyle = INK; g.lineWidth = 2.2; g.beginPath(); g.moveTo(sx, e1); g.lineTo(sx, sy); g.stroke();
    g.fillStyle = signColor; g.strokeStyle = INK; g.lineWidth = 2.2; g.lineJoin = "round";
    g.beginPath(); g.roundRect(sx - sw / 2, sy, sw, sh, 3); g.fill(); g.stroke();
    g.strokeStyle = withAlpha(INK, 0.4); g.lineWidth = 1; g.strokeRect(sx - sw / 2 + 3, sy + 3, sw - 6, sh - 6);
    const fs = sw * 0.72;
    for (let i = 0; i < sideSign.length; i++) {
      drawText(g, sideSign[i], sx, sy + sw * 0.34 + i * fs * 1.08, { size: fs, family: "kai", weight: "bold", color: "#35281a", align: "center", baseline: "middle" });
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
  const k = clamp(h / 180, 0.8, 1.7);
  g.strokeStyle = pole; g.lineCap = "round";
  // 立柱
  for (const dx of [-w * 0.5, -w * 0.22, w * 0.22, w * 0.5]) { g.lineWidth = 3.6 * k; g.beginPath(); g.moveTo(cx + dx, baseY); g.lineTo(cx + dx, H + (Math.abs(dx) / (w * 0.5)) * 18); g.stroke(); }
  // 横梁与斜撑
  g.lineWidth = 3.0 * k;
  g.beginPath(); g.moveTo(cx - w * 0.56, H + 22); g.lineTo(cx + w * 0.56, H + 22); g.moveTo(cx - w * 0.36, H + 2); g.lineTo(cx + w * 0.36, H + 2); g.stroke();
  g.lineWidth = 2.2 * k;
  g.beginPath(); g.moveTo(cx - w * 0.5, baseY - h * 0.45); g.lineTo(cx - w * 0.22, H + 22); g.moveTo(cx + w * 0.5, baseY - h * 0.45); g.lineTo(cx + w * 0.22, H + 22); g.stroke();
  g.beginPath(); g.moveTo(cx - w * 0.34, H + 22); g.lineTo(cx, H - 22); g.lineTo(cx + w * 0.34, H + 22); g.stroke();
  g.beginPath(); g.moveTo(cx, H - 22); g.lineTo(cx, H + 2); g.stroke();
  // 顶部宝盖
  g.beginPath(); g.moveTo(cx - 18 * k, H - 16); g.lineTo(cx, H - 40 * k); g.lineTo(cx + 18 * k, H - 16); g.stroke();
  g.fillStyle = withAlpha(VERM, 0.8); g.beginPath(); g.arc(cx, H - 44 * k, 5 * k, 0, TAU); g.fill();
  // 彩帛小幡
  const cols = ["#b75b48", "#c9a24e", "#5e8e8f", "#d7b65b", "#7d9b76"];
  for (let i = 0; i < 9; i++) {
    const px = cx - w * 0.48 + (w * 0.96 * i) / 8 + (rng() - 0.5) * 6;
    const py = H + 22 + (i % 2) * 7;
    const fl = (16 + rng() * 18) * k;
    g.fillStyle = withAlpha(cols[i % cols.length], 0.82);
    g.beginPath(); g.moveTo(px - 5 * k, py); g.lineTo(px + 5 * k, py); g.lineTo(px + (2 + (rng() - 0.5) * 5) * k, py + fl); g.lineTo(px + (-3 + (rng() - 0.5) * 5) * k, py + fl); g.closePath(); g.fill();
    g.strokeStyle = withAlpha(INK, 0.45); g.lineWidth = 1; g.stroke();
  }
  // 悬灯
  for (const dx of [-w * 0.30, w * 0.30]) {
    const lx = cx + dx, ly = H + 34 * k;
    g.strokeStyle = withAlpha(INK, 0.7); g.lineWidth = 1.2; g.beginPath(); g.moveTo(lx, H + 22); g.lineTo(lx, ly); g.stroke();
    g.fillStyle = withAlpha(VERM, 0.88); g.beginPath(); g.ellipse(lx, ly + 8 * k, 6.5 * k, 9 * k, 0, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.3; g.stroke();
    g.beginPath(); g.moveTo(lx, ly + 17 * k); g.lineTo(lx, ly + 26 * k); g.strokeStyle = withAlpha(VERM, 0.85); g.lineWidth = 1.8; g.stroke();
  }
  g.restore();
}

function qWillow(g, x0, y0, h, lean, seed, opt = {}) {
  const rng = seededRandom(seed);
  const { leaf = "#4e6d4c", leafAlpha = 0.72, trunk = "#5a4130", alpha = 0.94 } = opt;
  const wk = clamp(h / 300, 0.85, 1.65);
  const guide = [[x0, y0], [x0 + lean * 0.2 + 8, y0 - h * 0.32], [x0 + lean * 0.52 - 6, y0 - h * 0.64], [x0 + lean, y0 - h * 0.9]];
  ink.inkStroke(g, guide, { color: trunk, width: 13 * wk, alpha, seed: seed + 1, wobble: 1.6, taper: false, step: 5, passes: 2, pressure: (u) => 0.36 + 0.64 * Math.pow(1 - u, 0.55) });
  const D = dense(guide, 10);
  for (let i = 0; i < 14; i++) {
    const si = 3 + Math.floor(rng() * (D.length - 10));
    const p = D[si];
    g.strokeStyle = withAlpha(trunk, 0.5); g.lineWidth = (1.2 + rng()) * wk; g.lineCap = "round";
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
    ink.inkStroke(g, bg, { color: trunk, width: 2.6 * Math.sqrt(wk), alpha: alpha * 0.74, seed: seed + 20 + b, wobble: 1.4, taper: true, step: 5, passes: 1 });
    const Dg = dense(bg, 5);
    for (let i = Math.floor(Dg.length * 0.36); i < Dg.length; i++) {
      const p = Dg[i];
      for (let k = 0; k < 2; k++) {
        if (rng() < 0.25) continue;
        const len = (6 + rng() * 8) * Math.sqrt(wk);
        const ang = (rng() - 0.4) * 0.95;
        g.strokeStyle = withAlpha(leaf, leafAlpha * (0.5 + rng() * 0.5)); g.lineWidth = (1.5 + rng() * 1.1) * Math.sqrt(wk); g.lineCap = "round";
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
  const gr = g.createLinearGradient(0, 820, 0, 1000);
  gr.addColorStop(0, "rgba(136,172,172,0.78)"); gr.addColorStop(0.5, "rgba(158,188,180,0.7)"); gr.addColorStop(1, "rgba(170,188,166,0.76)");
  g.fillStyle = gr; g.fillRect(VIEW_L, 820, VIEW_W, 190);
  const rng = seededRandom(611);
  for (let i = 0; i < 150; i++) {
    const yy = 838 + rng() * 158; const xx = VIEW_L + rng() * VIEW_W; const len = 18 + rng() * 54;
    g.strokeStyle = withAlpha(rng() < 0.52 ? "#f5eedb" : "#476a6c", 0.2 + rng() * 0.28); g.lineWidth = 1.6 + rng() * 1.2; g.lineCap = "round";
    g.beginPath(); g.moveTo(xx, yy); g.quadraticCurveTo(xx + len * 0.5, yy - 3 - rng() * 2, xx + len, yy); g.stroke();
  }
  g.restore();
}

function qBridge(g) {
  const X0 = BR_X0, X1 = BR_X1;
  const ribY = (x, k) => roadY(x) + BR_DECK + 2 + k * 15;
  g.save();
  // 石砌桥台（压住拱脚与水岸交界）
  for (const side of [0, 1]) {
    const xa = side ? X1 - 64 : X0, xb = side ? X1 : X0 + 64;
    g.save();
    g.beginPath(); g.moveTo(xa, roadY(xa) + 9); g.lineTo(xb, roadY(xb) + 9); g.lineTo(xb, 1004); g.lineTo(xa, 1004); g.closePath();
    const gr = g.createLinearGradient(0, 848, 0, 1000);
    gr.addColorStop(0, "rgba(200,180,144,0.98)"); gr.addColorStop(1, "rgba(120,100,74,0.98)");
    g.fillStyle = gr; g.fill(); g.clip();
    g.strokeStyle = "rgba(60,48,32,0.42)"; g.lineWidth = 1.9;
    for (let r = 0; r < 8; r++) {
      const yy = 858 + r * 24;
      g.beginPath(); g.moveTo(xa, yy); g.lineTo(xb, yy); g.stroke();
      for (let xx = xa + ((r % 2) ? 17 : 3); xx < xb; xx += 31) { g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx, yy + 24); g.stroke(); }
    }
    g.restore();
    g.strokeStyle = INK; g.lineWidth = 3.8; g.lineJoin = "round";
    g.beginPath(); g.moveTo(xa, roadY(xa) + 9); g.lineTo(xb, roadY(xb) + 9); g.stroke();
  }
  // 拱腹淡木色 + 五道贯木拱
  g.save();
  g.beginPath(); g.moveTo(X0 + 10, roadY(X0 + 10) + BR_DECK - 4);
  for (let x = X0 + 10; x <= X1 - 10; x += 12) g.lineTo(x, roadY(x) + BR_DECK - 4);
  for (let x = X1 - 10; x >= X0 + 10; x -= 12) g.lineTo(x, ribY(x, 4));
  g.closePath(); g.fillStyle = "rgba(150,112,72,0.30)"; g.fill();
  g.restore();
  for (let k = 4; k >= 0; k--) {
    const pts = [];
    for (let x = X0 + 12; x <= X1 - 12; x += 14) pts.push([x, ribY(x, k)]);
    ink.inkStroke(g, pts, { color: k === 0 ? INK : "#4b3826", width: 7.4 - k * 0.30, alpha: 0.9, seed: 700 + k, wobble: 0.55, taper: false, step: 9, passes: 2 });
    g.strokeStyle = withAlpha("#d0a46a", 0.42); g.lineWidth = 1.6; g.beginPath();
    for (let i = 0; i < pts.length; i++) { if (i === 0) g.moveTo(pts[i][0], pts[i][1] - 2); else g.lineTo(pts[i][0], pts[i][1] - 2); } g.stroke();
  }
  // 立木
  for (let x = X0 + 44; x <= X1 - 42; x += 50) {
    ink.inkStroke(g, [[x, roadY(x) + BR_DECK + 3], [x, ribY(x, 4)]], { color: "#3b2c1e", width: 3.0, alpha: 0.85, seed: 720 + Math.round(x), wobble: 0.4, taper: false, step: 5, passes: 1 });
  }
  // 剪刀撑
  g.strokeStyle = withAlpha("#3b2c1e", 0.56); g.lineWidth = 2.5;
  for (let x = X0 + 44; x <= X1 - 140; x += 100) {
    g.beginPath(); g.moveTo(x, roadY(x) + BR_DECK + 3); g.lineTo(x + 50, ribY(x + 50, 4)); g.moveTo(x + 50, roadY(x + 50) + BR_DECK + 3); g.lineTo(x, ribY(x, 4)); g.stroke();
  }
  // 桥面板（厚 BR_DECK=40）：上缘 = 路面 roadY
  g.save();
  g.beginPath(); g.moveTo(X0, roadY(X0));
  for (let x = X0; x <= X1; x += 8) g.lineTo(x, roadY(x));
  for (let x = X1; x >= X0; x -= 8) g.lineTo(x, roadY(x) + BR_DECK);
  g.closePath();
  const dg = g.createLinearGradient(0, 730, 0, 886);
  dg.addColorStop(0, "rgba(234,212,170,0.98)"); dg.addColorStop(0.5, "rgba(206,180,136,0.98)"); dg.addColorStop(1, "rgba(166,136,94,0.98)");
  g.fillStyle = dg; g.fill();
  g.save(); g.clip();
  // 木板缝（界画尺规线，沿桥面法向下切）
  g.strokeStyle = "rgba(70,54,36,0.42)"; g.lineWidth = 1.7;
  for (let x = X0 + 6; x <= X1 - 4; x += 18) { const kk = roadSlope(x); g.beginPath(); g.moveTo(x + kk * 2, roadY(x) - 2); g.lineTo(x - kk * (BR_DECK - 2), roadY(x) + BR_DECK + 1); g.stroke(); }
  g.strokeStyle = "rgba(70,54,36,0.30)"; g.lineWidth = 1.3;
  for (let x = X0; x <= X1; x += 8) { g.beginPath(); g.moveTo(x, roadY(x) + 20); g.lineTo(x + 8, roadY(x + 8) + 20); g.stroke(); }
  // 中段压暗，给轮子压出一条路感
  const rg = g.createLinearGradient(0, 730, 0, 886);
  rg.addColorStop(0, "rgba(92,68,42,0)"); rg.addColorStop(0.7, "rgba(92,68,42,0.12)"); rg.addColorStop(1, "rgba(92,68,42,0.05)");
  g.fillStyle = rg; g.fillRect(X0, 730, X1 - X0, 170);
  g.restore();
  // 桥面上下缘墨线
  const topLine = [], botLine = [];
  for (let x = X0; x <= X1; x += 10) { topLine.push([x, roadY(x)]); botLine.push([x, roadY(x) + BR_DECK]); }
  ink.inkStroke(g, topLine, { color: INK, width: 5.0, alpha: 0.95, seed: 731, wobble: 0.45, taper: false, step: 8, passes: 2 });
  ink.inkStroke(g, botLine, { color: INK, width: 4.0, alpha: 0.9, seed: 732, wobble: 0.45, taper: false, step: 8, passes: 2 });
  g.restore();
  // 远侧栏杆：望柱高 RH、上下横栏、栏板竖栱与斜撑
  g.save();
  const RH = 118;
  g.strokeStyle = withAlpha(INK, 0.58); g.lineWidth = 1.8;
  for (let x = X0 + 24; x <= X1 - 22; x += 15) { g.beginPath(); g.moveTo(x, roadY(x) - 6); g.lineTo(x, roadY(x) - 56); g.stroke(); }
  g.strokeStyle = withAlpha(INK, 0.4); g.lineWidth = 1.6;
  for (let i = 0; i < 17; i++) {
    const xa = X0 + 30 + i * 74, xb = Math.min(X1 - 24, xa + 64);
    g.beginPath(); g.moveTo(xa, roadY(xa) - 8); g.lineTo(xb, roadY(xb) - 58); g.moveTo(xa, roadY(xa) - 58); g.lineTo(xb, roadY(xb) - 8); g.stroke();
  }
  for (const oy of [-104, -62]) {
    const rail = []; for (let x = X0 + 10; x <= X1 - 10; x += 12) rail.push([x, roadY(x) + oy]);
    ink.inkStroke(g, rail, { color: INK, width: oy === -104 ? 5.4 : 3.4, alpha: oy === -104 ? 0.92 : 0.8, seed: 740 + oy, wobble: 0.4, taper: false, step: 8, passes: 2 });
    if (oy === -104) {
      g.strokeStyle = "rgba(214,176,120,0.6)"; g.lineWidth = 1.8; g.beginPath();
      rail.forEach(([x, y], i) => { if (i === 0) g.moveTo(x, y - 2.8); else g.lineTo(x, y - 2.8); }); g.stroke();
    }
  }
  for (let x = X0 + 24; x <= X1 - 22; x += 76) {
    const y = roadY(x);
    ink.inkStroke(g, [[x, y + 2], [x, y - RH]], { color: INK, width: 5.6, alpha: 0.92, seed: 760 + Math.round(x), wobble: 0.35, taper: false, step: 6, passes: 2 });
    g.fillStyle = "#cdb78e"; g.strokeStyle = INK; g.lineWidth = 2.6;
    g.beginPath(); g.ellipse(x, y - RH - 6, 8.6, 10.4, 0, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = "rgba(214,176,120,0.7)"; g.beginPath(); g.ellipse(x - 2.4, y - RH - 9.4, 2.8, 3.8, 0, 0, TAU); g.fill();
    // 望柱上铜箍
    g.strokeStyle = withAlpha(GAMBOGE, 0.85); g.lineWidth = 2.0; g.beginPath(); g.moveTo(x - 5.6, y - RH + 12); g.lineTo(x + 5.6, y - RH + 12); g.stroke();
  }
  g.restore();
  // 桥头望柱与挂灯（随桥加宽放大）
  for (const x of [X0 + 8, X1 - 8]) {
    const y = roadY(x);
    g.save();
    g.fillStyle = "#c1ad86"; g.strokeStyle = INK; g.lineWidth = 3.6;
    g.beginPath(); g.roundRect(x - 13, y - 182, 26, 200, 5); g.fill(); g.stroke();
    g.fillStyle = "#d0bc95"; g.beginPath(); g.roundRect(x - 17, y - 200, 34, 22, 5); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(x, y - 214, 16, 13, 0, 0, TAU); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x, y - 227); g.lineTo(x, y - 250); g.stroke();
    const dir = x < 500 ? 1 : -1;
    g.strokeStyle = INK; g.lineWidth = 3.8; g.beginPath(); g.moveTo(x, y - 176); g.lineTo(x + dir * 54, y - 194); g.stroke();
    g.strokeStyle = withAlpha(INK, 0.8); g.lineWidth = 2.2; g.beginPath(); g.moveTo(x + dir * 52, y - 192); g.lineTo(x + dir * 52, y - 154); g.stroke();
    g.fillStyle = "#b84d36"; g.beginPath(); g.ellipse(x + dir * 52, y - 122, 20, 28, 0, 0, TAU); g.fill();
    g.strokeStyle = INK; g.lineWidth = 3.0; g.stroke();
    g.strokeStyle = withAlpha("#f3e0b0", 0.6); g.lineWidth = 2.2; g.beginPath();
    g.moveTo(x + dir * 52 - 9, y - 140); g.lineTo(x + dir * 52 - 9, y - 104); g.moveTo(x + dir * 52 + 9, y - 140); g.lineTo(x + dir * 52 + 9, y - 104); g.stroke();
    g.strokeStyle = "#9d4030"; g.lineWidth = 3.6;
    for (const sx of [-10, 0, 10]) { g.beginPath(); g.moveTo(x + dir * 52 + sx, y - 93); g.lineTo(x + dir * 52 + sx * 1.4, y - 66); g.stroke(); }
    g.restore();
  }
  g.restore();
}

function qBankStreet(g) {
  for (const side of [0, 1]) {
    const xa = side ? BR_X1 : VIEW_L, xb = side ? VIEW_R : BR_X0;
    const w = xb - xa;
    g.save();
    // 街面：顶缘 y=842 与轮底基线一致
    const gr = g.createLinearGradient(0, 842, 0, 1000);
    gr.addColorStop(0, "rgba(214,192,150,0.98)"); gr.addColorStop(0.35, "rgba(196,172,130,0.98)"); gr.addColorStop(1, "rgba(142,118,84,0.98)");
    g.fillStyle = gr; g.fillRect(xa, 842, w, 158);
    // 石板路：横缝 + 错缝竖线，向画面下方略微展开
    g.strokeStyle = "rgba(66,52,34,0.38)"; g.lineWidth = 1.8;
    const rows = [842, 868, 900, 938, 980, 1010];
    for (let r = 0; r < rows.length; r++) { g.beginPath(); g.moveTo(xa, rows[r]); g.lineTo(xb, rows[r]); g.stroke(); }
    g.strokeStyle = "rgba(66,52,34,0.28)"; g.lineWidth = 1.5;
    for (let r = 0; r < rows.length - 1; r++) {
      const step = 62 + r * 20, y0 = rows[r], y1 = rows[r + 1];
      for (let x = xa + ((r % 2) ? step * 0.5 : 8); x < xb; x += step) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x - (x - 500) * 0.004, y1); g.stroke(); }
    }
    // 路缘石
    ink.inkStroke(g, [[xa, 842], [(xa + xb) / 2, 842.6], [xb, 842]], { color: INK, width: 4.6, alpha: 0.86, seed: 800 + side, wobble: 0.6, taper: false, step: 8, passes: 2 });
    g.strokeStyle = withAlpha("#f4e8cc", 0.5); g.lineWidth = 1.8; g.beginPath(); g.moveTo(xa, 845.8); g.lineTo(xb, 845.8); g.stroke();
    g.restore();
  }
}

function qFarRoof(g, cx, topY, hw, hh, alpha) {
  const bodyH = hh * 0.82;
  g.save(); g.globalAlpha *= alpha;
  g.fillStyle = "rgba(214,196,158,0.62)"; g.fillRect(cx - hw * 0.72, topY + 6, hw * 1.44, bodyH);
  g.strokeStyle = withAlpha(INK_SOFT, 0.5); g.lineWidth = 1.8; g.strokeRect(cx - hw * 0.72, topY + 6, hw * 1.44, bodyH);
  g.strokeStyle = withAlpha(INK_SOFT, 0.28); g.lineWidth = 1.1;
  for (let i = 0; i < 4; i++) { const xx = cx - hw * 0.5 + i * hw * 0.3; g.strokeRect(xx, topY + 18, hw * 0.2, bodyH * 0.38); }
  g.beginPath(); g.moveTo(cx - hw * 0.30, topY); g.quadraticCurveTo(cx - hw * 0.68, topY + hh * 0.3, cx - hw, topY + hh * 0.55);
  g.lineTo(cx + hw, topY + hh * 0.55); g.quadraticCurveTo(cx + hw * 0.68, topY + hh * 0.3, cx + hw * 0.30, topY); g.closePath();
  g.fillStyle = "rgba(100,120,124,0.58)"; g.fill(); g.strokeStyle = withAlpha(INK, 0.62); g.lineWidth = 2.2; g.stroke();
  g.strokeStyle = withAlpha(INK, 0.28); g.lineWidth = 1.0;
  for (let i = 0; i <= 10; i++) { const u = i / 10 * 2 - 1; g.beginPath(); g.moveTo(cx + u * hw * 0.28, topY + 1); g.lineTo(cx + u * hw * 0.96, topY + hh * 0.52); g.stroke(); }
  g.restore();
}

function qFarPagoda(g, cx, baseY, topY, hw, alpha) {
  g.save(); g.globalAlpha *= alpha;
  const n = 4, th = (baseY - topY) / n;
  for (let i = 0; i < n; i++) {
    const yb = baseY - i * th, yt = yb - th, ww = hw * (1 - i * 0.15);
    g.fillStyle = "rgba(216,198,160,0.55)"; g.fillRect(cx - ww * 0.56, yt + th * 0.36, ww * 1.12, th * 0.64);
    g.strokeStyle = withAlpha(INK_SOFT, 0.42); g.lineWidth = 1.5; g.strokeRect(cx - ww * 0.56, yt + th * 0.36, ww * 1.12, th * 0.64);
    g.strokeStyle = withAlpha(INK_SOFT, 0.3); g.lineWidth = 1.1;
    for (let k = -1; k <= 1; k++) { g.strokeRect(cx + k * ww * 0.3 - ww * 0.09, yt + th * 0.48, ww * 0.18, th * 0.34); }
    g.beginPath(); g.moveTo(cx - ww * 0.3, yt + th * 0.06); g.quadraticCurveTo(cx - ww * 0.68, yt + th * 0.24, cx - ww, yt + th * 0.36); g.lineTo(cx - ww * 1.03, yt + th * 0.32);
    g.lineTo(cx + ww * 1.03, yt + th * 0.32); g.lineTo(cx + ww, yt + th * 0.36); g.quadraticCurveTo(cx + ww * 0.68, yt + th * 0.24, cx + ww * 0.3, yt + th * 0.06); g.closePath();
    g.fillStyle = "rgba(100,120,124,0.52)"; g.fill(); g.strokeStyle = withAlpha(INK_SOFT, 0.58); g.lineWidth = 1.8; g.stroke();
  }
  g.strokeStyle = withAlpha(INK_SOFT, 0.62); g.lineWidth = 2.0; g.beginPath(); g.moveTo(cx, topY); g.lineTo(cx, topY - 20); g.stroke();
  g.fillStyle = withAlpha(INK_SOFT, 0.5); g.beginPath(); g.ellipse(cx, topY - 12, 3.5, 7, 0, 0, TAU); g.fill();
  g.restore();
}

function qFarCity(g) {
  g.save();
  // 天际淡树（烟柳长堤）
  const rng = seededRandom(621);
  for (let i = 0; i < 44; i++) {
    const bx = VIEW_L + 14 + i * 41 + rng() * 18, by = 512 + rng() * 30, r = 24 + rng() * 20;
    g.fillStyle = withAlpha(rng() < 0.5 ? "#5e7b5c" : "#738a6a", 0.20 + rng() * 0.16);
    g.beginPath(); g.ellipse(bx, by - r * 0.3, r, r * 0.7, 0, 0, TAU); g.fill();
    g.strokeStyle = withAlpha(INK_SOFT, 0.30); g.lineWidth = 2.4; g.beginPath(); g.moveTo(bx, by + 56); g.lineTo(bx, by); g.stroke();
  }
  // 更远一重屋脊（淡墨剪影）
  const farRoofs = [[-250, 372, 140, 82], [-10, 352, 156, 88], [250, 370, 138, 82], [520, 350, 152, 88], [790, 368, 140, 82], [1030, 352, 156, 88], [1290, 370, 140, 82]];
  for (const [cx, ty, hw, hh] of farRoofs) qFarRoof(g, cx, ty, hw, hh, 0.42);
  // 近一重远排屋顶（放大到与主角同一世界比例）
  const roofs = [[-320, 438, 172, 102], [-72, 468, 148, 90], [168, 442, 164, 98], [418, 470, 150, 92], [662, 444, 172, 102], [904, 468, 152, 94], [1138, 440, 172, 102], [1362, 468, 144, 90]];
  for (const [cx, ty, hw, hh] of roofs) qFarRoof(g, cx, ty, hw, hh, 0.8);
  // 城楼与城墙（右侧远景）
  g.save(); g.globalAlpha *= 0.8;
  g.fillStyle = "rgba(196,176,136,0.92)"; g.fillRect(1120, 392, 292, 118);
  g.strokeStyle = withAlpha(INK, 0.6); g.lineWidth = 2.4; g.strokeRect(1120, 392, 292, 118);
  for (let i = 0; i < 13; i++) { g.fillStyle = "rgba(196,176,136,0.95)"; g.strokeStyle = withAlpha(INK, 0.55); g.lineWidth = 1.8; g.beginPath(); g.rect(1124 + i * 22, 378, 13, 14); g.fill(); g.stroke(); }
  g.fillStyle = "rgba(70,54,36,0.82)"; g.beginPath(); g.moveTo(1222, 510); g.lineTo(1222, 448); g.quadraticCurveTo(1252, 410, 1282, 448); g.lineTo(1282, 510); g.closePath(); g.fill();
  g.fillStyle = "rgba(214,196,158,0.88)"; g.fillRect(1204, 348, 112, 42); g.strokeStyle = withAlpha(INK, 0.6); g.lineWidth = 2.0; g.strokeRect(1204, 348, 112, 42);
  g.restore();
  g.save(); g.globalAlpha *= 0.78; qRoof(g, 1260, 282, 52, 350, 112, { tile: "#6b8084", seed: 77, upturn: 16 }); g.restore();
  // 寺塔（左侧楼群与中央酒楼之间的天际缺口）
  qFarPagoda(g, 462, 540, 178, 34, 0.66);
  g.restore();
}

function drawQmBg(g) {
  ink.xuanPaper(g, VIEW_L, 0, VIEW_W, 1000, { tone: "#eadcb7", shade: "#d6c193", fiber: "#9b865f", seed: 606, grain: 0.55, silk: true, vignette: 0.26, mottle: 0.55 });
  ink.inkBlob(g, 250, 190, 430, 170, { color: "#c6ae7c", alpha: 0.12, seed: 61, layers: 2, soft: 0.96 });
  ink.inkBlob(g, 1090, 180, 390, 170, { color: "#c0a878", alpha: 0.10, seed: 62, layers: 2, soft: 0.96 });
  ink.inkBlob(g, 540, 960, 520, 90, { color: "#a39070", alpha: 0.10, seed: 63, layers: 2, soft: 0.96 });
  // 绢本经线
  g.save(); g.strokeStyle = "rgba(110,86,52,0.05)"; g.lineWidth = 1;
  for (let x = VIEW_L; x < VIEW_R; x += 22) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, 1000); g.stroke(); }
  g.restore();
  // 淡云暖霞（挪到放大后楼群之上的天际缺口）
  ink.inkBlob(g, 286, 84, 230, 38, { color: "#f8f0da", alpha: 0.5, seed: 64, layers: 2, soft: 0.95 });
  ink.inkBlob(g, 660, 22, 150, 20, { color: "#f8f0da", alpha: 0.42, seed: 65, layers: 2, soft: 0.95 });
  ink.inkBlob(g, 1228, 14, 170, 22, { color: "#f8f0da", alpha: 0.4, seed: 66, layers: 2, soft: 0.95 });
  // 淡日与归雁
  g.save();
  g.beginPath(); g.arc(430, 112, 44, 0, TAU); g.fillStyle = "rgba(250,238,206,0.68)"; g.fill();
  g.strokeStyle = withAlpha(INK_SOFT, 0.3); g.lineWidth = 2.2; g.stroke();
  g.beginPath(); g.arc(430, 112, 54, 0, TAU); g.strokeStyle = withAlpha(INK_SOFT, 0.14); g.lineWidth = 1.2; g.stroke();
  g.restore();
  const birds = [[128, 128, 1.1], [90, 146, 0.86], [166, 152, 0.86], [250, 118, 0.7], [214, 138, 0.72], [302, 128, 0.56], [342, 112, 0.56], [58, 92, 0.68], [28, 110, 0.54], [88, 102, 0.54], [386, 88, 0.6], [356, 134, 0.5], [408, 122, 0.5]];
  for (const [bx, by, bs] of birds) {
    g.strokeStyle = withAlpha(INK_SOFT, 0.44); g.lineWidth = 2.3 * bs; g.lineCap = "round";
    g.beginPath(); g.moveTo(bx - 14 * bs, by - 4 * bs); g.quadraticCurveTo(bx - 6 * bs, by - 8 * bs, bx, by); g.quadraticCurveTo(bx + 6 * bs, by - 8 * bs, bx + 14 * bs, by - 4 * bs); g.stroke();
  }
  qFarCity(g);
  qWater(g);
  // 漕船（放大后的远景船队，桅杆探出桥面）
  qBoat(g, 796, 980, 1.68, { crew: 4, flag: "#b4563f" });
  qBoat(g, 238, 986, 1.12, { crew: 3, flag: "#587f84" });
  qBoat(g, 476, 996, 0.78, { crew: 1, mast: false });
  qBoat(g, -22, 988, 1.0, { crew: 2, flag: "#bf9a4c" });
  qBoat(g, 990, 992, 0.68, { crew: 2, mast: false });
  // ===== 放大后的沿街楼群（世界坐标 1.0×；跨桥处以桥面为遮挡边界） =====
  g.save();
  const sky = new Path2D();
  sky.rect(VIEW_L - 40, -40, VIEW_W + 80, 1080);
  sky.moveTo(BR_X0, roadY(BR_X0));
  for (let x = BR_X0; x <= BR_X1; x += 10) sky.lineTo(x, roadY(x));
  sky.lineTo(BR_X1, 1040); sky.lineTo(BR_X0, 1040); sky.closePath();
  g.clip(sky, "evenodd");
  // 左：脚店（三重檐）
  qTavern(g, { cx: -196, baseY: 858, w: 376, h: 680, roofH: 118, bays: 4, kinds: ["lattice", "open", "lattice", "open"], sign: "脚店", sideSign: "美酒", cloth: RUST_L, tile: "#5f7c82", seed: 41 });
  // 左中：茶坊（两层，间奏）
  qHouse(g, { cx: 388, baseY: 856, w: 250, h: 470, roofH: 88, twoStory: true, bays: 4, kinds: ["lattice", "open", "lattice", "open"], sign: "茶坊", cloth: GAMBOGE, seed: 49, tile: "#6b8084" });
  // 中：酒楼（三重檐，鹈鹕身后的天际线）
  qTavern(g, { cx: 713, baseY: 858, w: 340, h: 690, roofH: 113, bays: 4, kinds: ["lattice", "open", "lattice", "open"], sign: "酒楼", sideSign: "新酒", cloth: "#8fa69a", tile: "#5c7a80", seed: 45 });
  // 右：正店（三重檐，全场最高）
  qTavern(g, { cx: 1118, baseY: 858, w: 436, h: 698, roofH: 130, bays: 5, kinds: ["lattice", "open", "lattice", "open", "lattice"], sign: "正店", sideSign: "酒", cloth: RUST_L, tile: "#5f7c82", seed: 43 });
  // 酒旗旗杆（旗面为动态层）
  for (const f of FLAGS) {
    ink.inkStroke(g, [[f.px, 842], [f.px - 3, (842 + f.top) / 2], [f.px + 2, f.top - 26]], { color: "#4a3725", width: 6.4, alpha: 0.92, seed: f.seed, wobble: 0.6, taper: false, step: 6, passes: 2 });
    g.fillStyle = "#c3a15d"; g.strokeStyle = INK; g.lineWidth = 1.8; g.beginPath(); g.arc(f.px + 2, f.top - 28, 5.6, 0, TAU); g.fill(); g.stroke();
    g.strokeStyle = "#4a3725"; g.lineWidth = 3.6; g.beginPath(); g.moveTo(f.px + 2, f.top); g.lineTo(f.px + f.w + 8, f.top - 6); g.stroke();
  }
  g.restore();
  // 彩楼欢门（桥头两侧街面）
  qCaiLou(g, -246, 854, 116, 286, 51);
  qCaiLou(g, 1320, 856, 108, 304, 53);
  // 街面
  qBankStreet(g);
  // 虹桥（含桥台、拱骨、桥板、栏杆、桥头灯）
  qBridge(g);
  // 桥头垂柳与摊担（放大）
  qWillow(g, -146, 848, 430, 30, 631, {});
  qWillow(g, 1148, 848, 448, -26, 632, {});
  qWillow(g, 1368, 848, 404, -28, 633, {});
  qWillow(g, -374, 848, 396, 24, 634, {});
  qStall(g, -270, 848, 2.8);
  qStall(g, 1272, 848, 2.8);
  // 飘落的柳絮
  const rngS = seededRandom(661);
  for (let i = 0; i < 40; i++) { g.fillStyle = withAlpha("#f6f0de", 0.5 + rngS() * 0.3); g.beginPath(); g.ellipse(VIEW_L + rngS() * VIEW_W, 360 + rngS() * 420, 1.5 + rngS() * 1.6, 1 + rngS(), rngS() * 3, 0, TAU); g.fill(); }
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
  { px: -120, top: 272, w: 72, h: 136, text: "酒", color: "#efe4c6", textColor: "#3a2a1b", seed: 811, phase: 0.4 },
  { px: 884, top: 292, w: 64, h: 120, text: "酒", color: "#efe4c6", textColor: "#3a2a1b", seed: 812, phase: 1.7 },
  { px: 1288, top: 344, w: 56, h: 112, text: "新酒", color: "#e6d6b0", textColor: "#4a3320", seed: 813, phase: 2.6 },
  { px: 218, top: 300, w: 66, h: 124, text: "茶", color: "#efe4c6", textColor: "#3a2a1b", seed: 814, phase: 1.1 },
];

function drawQmFlags(ctx, t) {
  for (const f of FLAGS) {
    const sw = Math.sin(t * 2.6 + f.phase) * 0.5 + 0.5;
    const w = f.w, h = f.h, k = h / 96;
    ctx.save();
    ctx.translate(f.px + 6, f.top - 3);
    const topPts = [], botPts = [];
    for (let i = 0; i <= 6; i++) {
      const u = i / 6;
      const wave = Math.sin(t * 3.1 + f.phase - u * 3.2) * (2 + u * 6) * (0.55 + 0.45 * sw) * k;
      topPts.push([u * w, wave * 0.2 - u * 4 * k]);
      botPts.push([u * w + wave * 0.7, h - u * 6 * k + wave]);
    }
    ctx.beginPath(); ctx.moveTo(topPts[0][0], topPts[0][1]);
    for (let i = 1; i <= 6; i++) ctx.lineTo(topPts[i][0], topPts[i][1]);
    for (let i = 6; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1]);
    ctx.closePath();
    ctx.fillStyle = withAlpha(f.color, 0.94); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.0 + 0.5 * k; ctx.lineJoin = "round"; ctx.stroke();
    ctx.strokeStyle = "rgba(157,64,48,0.7)"; ctx.lineWidth = 2.2 * k;
    ctx.beginPath(); ctx.moveTo(2 * k, 2 * k); ctx.lineTo(2 * k, h - 5 * k); ctx.stroke();
    // 字（随笔势略摆）
    const fs = f.text.length > 1 ? f.h * 0.27 : f.w * 0.8;
    for (let i = 0; i < f.text.length; i++) {
      const cy = f.h * 0.30 + i * fs * 1.06;
      const wave = Math.sin(t * 3.1 + f.phase - 0.45 * 3.2) * (2 + 0.45 * 6) * (0.55 + 0.45 * sw) * k;
      ctx.save(); ctx.translate(w * 0.5 + wave * 0.5, cy); ctx.rotate(Math.sin(t * 2.6 + f.phase) * 0.07);
      drawText(ctx, f.text[i], 0, 0, { size: fs, family: "kai", weight: "bold", color: f.textColor, align: "center", baseline: "middle" });
      ctx.restore();
    }
    ctx.restore();
  }
}

/* ============================== 标题卡 ============================== */

function drawQmTitle(ctx) {
  const x = 16, y = 18, w = 504, h = 142;
  ctx.save();
  ctx.fillStyle = "rgba(50,36,18,0.2)"; ctx.beginPath(); ctx.roundRect(x + 4, y + 5, w, h, 7); ctx.fill();
  ctx.fillStyle = "rgba(251,244,226,0.95)"; ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill();
  ctx.strokeStyle = "#33281a"; ctx.lineWidth = 2.8; ctx.stroke();
  ctx.strokeStyle = "rgba(51,40,26,0.7)"; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.roundRect(x + 5.5, y + 5.5, w - 11, h - 11, 3); ctx.stroke();
  // 朱印
  ink.seal(ctx, x + 12, y + 18, 54, "清", { color: VERM, seed: 17, textColor: "#f8efd9" });
  drawText(ctx, "清明上河图", x + 80, y + 64, { size: 60, family: "kai", weight: "bold", color: "#261c12", letterSpacing: 6 });
  drawText(ctx, "Along the River During the Qingming Festival", x + 85, y + 97, { size: 18.5, family: "latinDisplay", style: "italic", weight: "bold", color: "#4a3523", letterSpacing: 0.4 });
  drawText(ctx, "约 1100 年 · 张择端（传）· 绢本设色", x + 85, y + 126, { size: 19.5, family: "kai", weight: "bold", color: "#7a3c28", letterSpacing: 1.2 });
  // 虹桥小纹饰
  const bx = x + w - 34, by = y + 24;
  ctx.strokeStyle = "rgba(63,100,114,0.85)"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(bx - 18, by + 14); ctx.quadraticCurveTo(bx, by - 12, bx + 18, by + 14); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx - 24, by + 14); ctx.lineTo(bx + 24, by + 14); ctx.stroke();
  ctx.restore();
}

/* ============================== 市井人物（程序动画：驻足、回头、指点） ============================== */

const ROBES = ["#c9b58f", "#8ba3a3", "#bb8b6d", "#bfa55e", "#93a582", "#cba69c", "#6f8b99", "#d9c49b"];
const PEOPLE_DEF = [
  // 左岸街市（放大后的成人 s≈2.66–2.72，身高约 176–180；脚底贴路面 y=roadY(x)+3）
  { x: -364, s: 2.70, type: "scholar", c: 1, d: 1, react: 2.22 },
  { x: -324, s: 1.92, type: "child", c: 4, d: 1, react: 1.9 },
  { x: -184, s: 2.68, type: "woman", c: 5, d: 1, react: 2.34 },
  // 虹桥近排（间距拉开，留出车轮所在的路面；s≈2.45–2.56，身高约 162–169）
  { x: -112, s: 2.52, type: "scholar", c: 4, d: 1, react: 2.1 },
  { x: 46, s: 2.48, type: "woman", c: 1, d: 1, react: 2.26 },
  { x: 148, s: 1.92, type: "child", c: 2, d: 1, react: 1.86 },
  { x: 206, s: 2.56, type: "elder", c: 0, d: 1, react: 2.18 },
  { x: 362, s: 2.50, type: "merchant", c: 7, d: 1, react: 2.06 },
  { x: 522, s: 2.45, type: "scholar", c: 4, d: 1, react: 2.0 },
  { x: 692, s: 2.50, type: "woman", c: 3, d: 1, react: 2.18 },
  { x: 766, s: 1.9, type: "child", c: 6, d: 1, react: 1.9 },
  { x: 852, s: 2.52, type: "scholar", c: 4, d: 1, react: 2.0 },
  { x: 1004, s: 2.50, type: "merchant", c: 7, d: 1, react: 2.06 },
  { x: 1108, s: 2.48, type: "porter", c: 0, d: 1, react: 2.3 },
  // 虹桥远排（桥的另一侧，稍小、略高，s≈1.94–2.02，身高约 128–133）
  { x: -64, s: 2.0, type: "scholar", c: 1, d: 1, react: 2.2, back: true },
  { x: 112, s: 2.02, type: "porter", c: 3, d: 1, react: 2.12, back: true },
  { x: 196, s: 1.96, type: "woman", c: 5, d: 1, react: 2.16, back: true },
  { x: 286, s: 1.94, type: "woman", c: 3, d: 1, react: 2.06, back: true },
  { x: 372, s: 1.86, type: "child", c: 4, d: 1, react: 2.15, back: true },
  { x: 462, s: 2.02, type: "merchant", c: 6, d: 1, react: 2.24, back: true },
  { x: 552, s: 1.86, type: "child", c: 1, d: 1, react: 2.0, back: true },
  { x: 640, s: 1.98, type: "scholar", c: 0, d: 1, react: 1.98, back: true },
  { x: 806, s: 2.0, type: "woman", c: 4, d: 1, react: 2.14, back: true },
  { x: 878, s: 1.96, type: "elder", c: 5, d: 1, react: 2.1, back: true },
  { x: 956, s: 1.94, type: "elder", c: 7, d: 1, react: 2.22, back: true },
  // 右岸街市（s≈2.72–2.78，身高约 180–184）
  { x: 1178, s: 2.76, type: "merchant", c: 1, d: -1, react: 2.08 },
  { x: 1212, s: 1.92, type: "child", c: 3, d: -1, react: 1.9 },
  { x: 1352, s: 2.74, type: "elder", c: 7, d: -1, react: 2.0 },
];
const PEOPLE = PEOPLE_DEF.map((p, i) => ({ ...p, y: p.y ?? roadY(p.x) + (p.back ? -22 : 3), ph: p.ph ?? ((i * 1.73) % 5) }));

function drawPerson(ctx, p, t, local) {
  const s = p.s, dir = p.d;
  const watch = smoothstep(p.react, p.react + 0.36, local) * (1 - smoothstep(4.12, 4.62, local));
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
  ctx.save(); ctx.globalAlpha *= 0.82;
  for (const p of PEOPLE) if (p.back) drawPerson(ctx, p, t, local);
  ctx.restore();
  for (const p of PEOPLE) if (!p.back && !p.fg) drawPerson(ctx, p, t, local);
  for (const p of PEOPLE) if (p.fg) drawPerson(ctx, p, t, local);
}

/* ============================== 市井对白气泡 ============================== */

/* 对白框钉在镜头前（屏幕逻辑坐标），不随世界卷走；尾巴逐帧指向画面里正在回头的路人。 */
const BUBBLES = [
  { x: 916, y: 480, w: 312, h: 48, lines: ["这车……竟不用牛拉？"], size: 24, t0: 1.84, t1: 3.42, tailX: 1012 },
  { x: 932, y: 536, w: 312, h: 48, lines: ["快看桥顶！鹈鹕骑车！"], size: 24, t0: 1.92, t1: 3.42, tailX: 1060 },
  { x: 8, y: 438, w: 160, h: 44, lines: ["我也要学！"], size: 22.5, t0: 2.1, t1: 4.44, tailX: 96 },
  { x: 8, y: 490, w: 160, h: 76, lines: ["奇哉，此鸟", "竟能骑行！"], size: 22.5, t0: 2.2, t1: 4.44, tailX: 96 },
];

function drawQmBubbles(ctx, local, dx, t) {
  ctx.save(); ctx.translate(-dx, 0);
  for (const b of BUBBLES) {
    const appear = clamp((local - b.t0) / 0.22, 0, 1);
    const out = 1 - smoothstep(b.t1 - 0.3, b.t1, local);
    const a = smoothstep(0, 0.6, appear) * out;
    if (a <= 0.01) continue;
    const sc = 0.84 + 0.16 * easeOutBack(appear);
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
    // 尾巴指向：屏幕里离 tailX 最近、正在回头看的路人
    let tgt = null, best = 1e9;
    for (const p of PEOPLE) {
      if (p.fg) continue;
      const sx = p.x + dx;
      if (sx < -380 || sx > 1380) continue;
      const hy = p.y - 66 * p.s * 0.92;
      if (hy < b.y + b.h + 10) continue;
      const watch = smoothstep(p.react, p.react + 0.36, local) * (1 - smoothstep(4.12, 4.62, local));
      if (watch < 0.45) continue;
      const dd = Math.abs(sx - b.tailX);
      if (dd < best) { best = dd; tgt = { x: sx, y: hy }; }
    }
    const tw = clamp(tgt ? tgt.x : b.tailX, b.x + 26, b.x + b.w - 26);
    const by = b.y + b.h - 2;
    let tx = tw, ty = by + 22;
    if (tgt) {
      const ux = tgt.x - tw, uy = tgt.y - by;
      const L = Math.hypot(ux, uy) || 1;
      const tl = Math.min(L * 0.62, 48);
      tx = tw + (ux / L) * tl; ty = by + (uy / L) * tl;
    }
    ctx.fillStyle = "rgba(252,245,226,0.96)"; ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.lineJoin = "round";
    ctx.beginPath(); ctx.moveTo(tw - 10, by); ctx.lineTo(tx, ty); ctx.lineTo(tw + 11, by); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 9); ctx.fill(); ctx.stroke();
    // 盖住尾巴与气泡边框的接缝
    ctx.fillStyle = "rgba(252,245,226,0.96)"; ctx.fillRect(tw - 8, b.y + b.h - 4, 18, 6);
    // 朱点
    ctx.fillStyle = VERM; ctx.beginPath(); ctx.arc(b.x + 14, b.y + b.h / 2, 4.3, 0, TAU); ctx.fill();
    const lh = b.size * 1.32;
    const x0 = b.x + 26;
    for (let i = 0; i < b.lines.length; i++) {
      const yy = cy + 1 - ((b.lines.length - 1) * lh) / 2 + i * lh;
      drawText(ctx, b.lines[i], x0, yy, { size: b.size, family: "kai", weight: "bold", color: "#2b2118", baseline: "middle", letterSpacing: 0.6 });
    }
    ctx.restore();
  }
  ctx.restore();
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

function drawQmFx(ctx, pose, t, local, ct) {
  // 车轮与桥面接触的软影（随路面高度与坡度走）
  ctx.save();
  for (const [wx, wy] of [[ct.xr, ct.yr], [ct.xf, ct.yf]]) {
    ctx.fillStyle = "rgba(54,40,24,0.15)";
    ctx.beginPath(); ctx.ellipse(wx + 8, wy + 2.5, 64, 8.5, ct.rot, 0, TAU); ctx.fill();
    ctx.fillStyle = "rgba(54,40,24,0.09)";
    ctx.beginPath(); ctx.ellipse(wx + 14, wy + 3.5, 88, 5.5, ct.rot, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // 后轮扬尘（贴着桥面随高度起伏）
  for (let i = 0; i < 5; i++) {
    const ph = ((t * 1.35 + i * 0.21) % 1);
    const x = ct.xr - 18 - ph * 92 - i * 5;
    const y = roadY(x) + ct.bob - 4 - ph * 20 - i * 2;
    qmPuff(ctx, x, y, 8 + ph * 20, (1 - ph) * 0.36);
  }
  // 速度线（细毫飞白）
  const sp = 0.65 + 0.35 * window01(local, 1.9, 4.2, 0.4);
  ctx.save(); ctx.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    const y = 704 + i * 23 + ct.dy + 3 * Math.sin(t * 6 + i);
    const len = (26 + 12 * Math.sin(t * 7.2 + i * 1.3)) * sp;
    ctx.strokeStyle = "rgba(86,72,55," + (0.24 - i * 0.02).toFixed(3) + ")"; ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.moveTo(282 - i * 3, y); ctx.lineTo(282 - i * 3 - len, y - 2); ctx.stroke();
  }
  ctx.restore();
  // 飘絮
  for (let i = 0; i < 22; i++) {
    const px = VIEW_L + ((t * (20 + (i % 4) * 5) + i * 137 + 50) % VIEW_W);
    const py = 250 + ((i * 71) % 470) + 14 * Math.sin(t * 0.9 + i);
    ctx.fillStyle = "rgba(250,246,232," + (0.5 + 0.25 * Math.sin(t + i)) + ")";
    ctx.beginPath(); ctx.ellipse(px, py, 2.1, 1.2, i + t * 0.2, 0, TAU); ctx.fill();
  }
}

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
const BG_QM = "s06_qm_bg_v4";
export default {
  id: "s06_qingming",
  render(ctx, t, env) {
    const local = env.local;
    const dx = Number.isFinite(env.scrollDx) ? env.scrollDx : 0;   // --scene 预览无 scrollDx：dx=0，主角在 500
    const heroX = 500 - dx;                                       // 主角当前世界 x（舞台已把 pose 平移 −dx）
    const pose = computePose(t);
    const ct = rigContact(pose, heroX);                           // 前后轮同时贴住桥面的整体 dy / 俯仰
    drawLayer(ctx, layer(BG_QM, drawQmBg));
    drawQmFlags(ctx, t);
    drawQmCrowd(ctx, t, local);
    drawQmFx(ctx, pose, t, local, ct);
    ctx.save();
    ctx.translate(ct.ax, ct.ay + ct.dy); ctx.rotate(ct.rot); ctx.translate(-ct.ax, -ct.ay);
    qmRig(ctx, pose, t, local);
    ctx.restore();
    drawQmBubbles(ctx, local, dx, t);
    const titleA = 1 - smoothstep(5.86, 5.98, local);
    if (titleA > 0.001) {
      // 入场时标题贴在版块左缘（画框）随卷轴滑到屏幕左上，之后钉住；离场前淡出
      const titleX = dx > 0 ? Math.max(16, dx - 372.9) : 16;
      ctx.save(); ctx.translate(titleX - 16 - dx, 0); ctx.globalAlpha *= titleA; drawQmTitle(ctx); ctx.restore();
    }
  },
};
