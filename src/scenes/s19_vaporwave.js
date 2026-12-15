/**
 * s19 蒸汽波 Vaporwave（2010 年代）
 * 粉紫落日 + 线框山脉 + 低多边形棕榈 + 悬浮棋盘格 + 大理石胸像 + 霓虹透视网格。
 * 专用重绘：镀铬渐变、霓虹描边、扫描线反射的鹈鹕与单车（完全由 pose 重塑）。
 * bar2 小梗：本地 2.0–3.0（CUES.vaporwaveLoop/End）磁带跳针，每 0.25s 回卷一次，共 4 次；
 * 世界动画与共享姿势一起采样 tLag，过框窗口内保持连续 t。
 */
import {
  getCached, makeCanvas, seededRandom, clamp, lerp, smoothstep, TAU,
  roundRectPath, traceSmooth, drawText, hash01,
} from '../kit/index.js';
import {
  computePose, bodyPath, headPath, wingPath, tailPath, pouchPath, upperBillPath, lowerBillPath,
  featherPath, spokeSegments,
} from '../rig/index.js';
import { CUES } from '../beat/timeline.js';

const VX = -389, VW = 1778, VH = 1000;
const HORIZON = 582;
const S19_START = 113;
/* 远景层（星空/落日光晕/横条落日/线框山/倒影）视差与横向出血。 */
const FAR_PAD = 520;
const FAR_L = VX - FAR_PAD;
const FAR_R = VX + VW + FAR_PAD;
const FAR_W = Math.round(FAR_R - FAR_L); // 2818
const FAR_F = 0.40;   // 远景层卷轴速度系数（0.40×）
const SKY_H = 604;    // 远景缓存高度：含山脚，地面底色（1.0×）随后覆盖 HORIZON 以下
const REF_H = 320;    // 落日倒影缓存高度（y = HORIZON … HORIZON+REF_H）
const CHROME = [[0, '#44f3ff'], [0.36, '#9180ff'], [0.68, '#ff5fd6'], [1, '#ffd66e']];
const CHROME_SLIM = [[0, '#36e6ff'], [0.5, '#a05cff'], [1, '#ff57c7']];
const C = {
  ink: '#190640', ink2: '#2a0b58', cyan: '#40f5ff', pink: '#ff4fd0', hot: '#ff2fa8',
  violet: '#8e63ff', yellow: '#ffe36e', orange: '#ff9b4f', white: '#fff6ff',
};

const clamp01 = (u) => (u < 0 ? 0 : u > 1 ? 1 : u);

function strokeSeg(ctx, a, b) {
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
}

function polyline(ctx, pts, close = false) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) { const p = pts[i]; if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }
  if (close) ctx.closePath();
}

/** 变宽 ribbon：pts 支持 {x,y} 或 [x,y]。 */
function ribbon(ctx, pts, widths, fill, stroke, lineWidth = 2) {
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
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.lineJoin = 'round'; ctx.stroke(); }
}

// ============================================================
// 静态缓存：夜空、落日、线框山、地面底色
// ============================================================
function drawRidge(g, o) {
  const rng = seededRandom(o.seed);
  const pts = [];
  const xEnd = o.x1 !== undefined ? o.x1 : VX + VW + 70;
  let x = o.x0 !== undefined ? o.x0 : VX - 30;
  while (x < xEnd) {
    const dx = Math.abs(x - 500) / 640;
    const dip = o.centerDip ? (o.minDip + (1 - o.minDip) * smoothstep(0.06, 0.66, dx)) : 1;
    const h = (o.hMin + rng() * (o.hMax - o.hMin)) * dip;
    pts.push([x, o.baseY - h]);
    x += o.step * (0.6 + rng() * 0.85);
  }
  g.save();
  g.beginPath(); g.moveTo(pts[0][0], o.baseY + 8);
  for (const p of pts) g.lineTo(p[0], p[1]);
  g.lineTo(pts[pts.length - 1][0], o.baseY + 8); g.closePath();
  g.fillStyle = o.fill; g.fill();
  const lg = g.createLinearGradient(VX, 0, VX + VW, 0);
  lg.addColorStop(0, o.lineA); lg.addColorStop(0.5, o.lineB); lg.addColorStop(1, o.lineA);
  g.strokeStyle = lg; g.lineWidth = o.lw || 1.8; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.stroke();
  // 低多边形三角网
  g.globalAlpha = o.triAlpha ?? 0.38; g.lineWidth = 1.05; g.strokeStyle = lg;
  g.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]; const q = pts[i + 1] || { 0: p[0] + 40 }; const qx = Array.isArray(q) ? q[0] : q[0];
    g.moveTo(p[0], p[1]); g.lineTo(p[0] + (qx - p[0]) * 0.5, o.baseY + 6);
    if (i + 1 < pts.length) { g.moveTo(p[0], p[1]); g.lineTo(pts[i + 1][0], o.baseY + 6); }
  }
  g.stroke();
  g.restore();
}

function paintFarSky(g) {
  // ---- 夜空渐变 ----
  const sky = g.createLinearGradient(0, 0, 0, HORIZON + 8);
  sky.addColorStop(0, '#090631'); sky.addColorStop(0.2, '#1c0e58'); sky.addColorStop(0.4, '#4a1190');
  sky.addColorStop(0.56, '#a41b98'); sky.addColorStop(0.72, '#ee3e8e'); sky.addColorStop(0.86, '#ff8858');
  sky.addColorStop(1, '#ffd274');
  g.fillStyle = sky; g.fillRect(FAR_L - 10, 0, FAR_W + 20, HORIZON + 12);

  // ---- 星星：原画幅 300 颗保持原序列，左右出血带独立种子补星 ----
  const rng = seededRandom(1989);
  const starField = (rr, xmin, xmax, count, seedOff) => {
    for (let i = 0; i < count; i++) {
      const x = xmin + rr() * (xmax - xmin), y = 8 + rr() * 400;
      const r = 0.5 + rr() * 1.8, a = 0.2 + rr() * 0.65;
      const idx = i + seedOff;
      g.globalAlpha = a * (1 - smoothstep(300, 460, y) * 0.75);
      g.fillStyle = idx % 11 === 0 ? '#a8f7ff' : (idx % 7 === 0 ? '#ffe0b0' : '#fff0ff');
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      if (idx % 19 === 0) {
        g.globalAlpha = a * 0.7; g.strokeStyle = '#ffe9ff'; g.lineWidth = 0.9;
        g.beginPath(); g.moveTo(x - r * 4.5, y); g.lineTo(x + r * 4.5, y); g.moveTo(x, y - r * 4.5); g.lineTo(x, y + r * 4.5); g.stroke();
      }
    }
  };
  starField(rng, VX, VX + VW, 300, 0);
  const rngFlankStars = seededRandom(19891);
  starField(rngFlankStars, FAR_L, VX, 90, 300);
  starField(rngFlankStars, VX + VW, FAR_R, 90, 600);
  g.globalAlpha = 1;

  // ---- 落日外晕 ----
  let gl = g.createRadialGradient(500, 430, 90, 500, 430, 520);
  gl.addColorStop(0, 'rgba(255,190,120,0.55)'); gl.addColorStop(0.35, 'rgba(255,90,170,0.28)');
  gl.addColorStop(0.7, 'rgba(200,60,230,0.10)'); gl.addColorStop(1, 'rgba(120,40,220,0)');
  g.fillStyle = gl; g.fillRect(VX, 60, VW, 600);

  // ---- 横条镂空落日 ----
  const sc = makeCanvas(520, 520), sg = sc.getContext('2d');
  const sd = sg.createLinearGradient(0, 45, 0, 475);
  sd.addColorStop(0, '#fffbb0'); sd.addColorStop(0.24, '#ffdc60'); sd.addColorStop(0.46, '#ff9a58');
  sd.addColorStop(0.68, '#ff4a9a'); sd.addColorStop(0.86, '#d63dce'); sd.addColorStop(1, '#8c42e6');
  sg.fillStyle = sd; sg.beginPath(); sg.arc(260, 260, 215, 0, TAU); sg.fill();
  // 内圈细光环
  sg.strokeStyle = 'rgba(255,249,190,0.45)'; sg.lineWidth = 2; sg.beginPath(); sg.arc(260, 260, 198, 0, TAU); sg.stroke();
  sg.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 10; i++) {
    const yy = 226 + i * 19 + i * i * 0.45;
    const th = 2.6 + i * 1.75;
    sg.fillRect(0, yy, 520, th);
  }
  // 细扫描纹
  sg.globalCompositeOperation = 'source-atop';
  sg.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 45; y < 475; y += 5) sg.fillRect(0, y, 520, 1.2);
  g.drawImage(sc, 240, 170);

  // ---- 线框山脉（两层）+ 左右出血延伸 ----
  const ridgeA = { baseY: 588, step: 66, hMin: 16, hMax: 72, centerDip: true, minDip: 0.28,
    fill: 'rgba(70,33,138,0.62)', lineA: 'rgba(148,90,255,0.7)', lineB: 'rgba(255,95,225,0.85)', lw: 1.6, triAlpha: 0.34 };
  const ridgeB = { baseY: 592, step: 72, hMin: 22, hMax: 104, centerDip: true, minDip: 0.12,
    fill: '#1b0a46', lineA: 'rgba(62,233,255,0.75)', lineB: 'rgba(255,92,222,0.9)', lw: 2.0, triAlpha: 0.4 };
  // 左右两翼用独立种子（不影响原画幅内两层山的原随机序列）
  drawRidge(g, { ...ridgeA, seed: 131, x0: FAR_L - 30, x1: VX - 30 });
  drawRidge(g, { ...ridgeB, seed: 157, x0: FAR_L - 30, x1: VX - 30 });
  drawRidge(g, { ...ridgeA, seed: 31 });
  drawRidge(g, { ...ridgeB, seed: 57 });
  drawRidge(g, { ...ridgeA, seed: 231, x0: VX + VW, x1: FAR_R + 30 });
  drawRidge(g, { ...ridgeB, seed: 257, x0: VX + VW, x1: FAR_R + 30 });
}

/* 地面底色 + 地平线光带 + 两侧暗角：1.0× 世界层（不参与视差） */
function paintGround(g) {
  // ---- 地面底色 ----
  const gr = g.createLinearGradient(0, HORIZON, 0, VH);
  gr.addColorStop(0, '#4a176c'); gr.addColorStop(0.18, '#321150'); gr.addColorStop(0.55, '#1a0a3b'); gr.addColorStop(1, '#070316');
  g.fillStyle = gr; g.fillRect(VX, HORIZON, VW, VH - HORIZON + 2);
  // 地平线光带
  const hb = g.createLinearGradient(0, HORIZON - 46, 0, HORIZON + 64);
  hb.addColorStop(0, 'rgba(255,130,190,0)'); hb.addColorStop(0.42, 'rgba(255,150,190,0.36)');
  hb.addColorStop(0.52, 'rgba(255,226,190,0.45)'); hb.addColorStop(1, 'rgba(120,80,255,0)');
  g.fillStyle = hb; g.fillRect(VX, HORIZON - 46, VW, 112);
  // 地面两侧冷色暗角
  const gl2 = g.createLinearGradient(VX, 0, VX + 300, 0);
  gl2.addColorStop(0, 'rgba(4,2,20,0.55)'); gl2.addColorStop(1, 'rgba(4,2,20,0)');
  g.fillStyle = gl2; g.fillRect(VX, HORIZON, 320, VH - HORIZON);
  const gr2 = g.createLinearGradient(VX + VW, 0, VX + VW - 300, 0);
  gr2.addColorStop(0, 'rgba(4,2,20,0.55)'); gr2.addColorStop(1, 'rgba(4,2,20,0)');
  g.fillStyle = gr2; g.fillRect(VX + VW - 320, HORIZON, 320, VH - HORIZON);
}

/* 落日倒影：与落日同系数（0.40×）的远景反射层，画在 1.0× 透视网格之下 */
function paintSunReflection(g) {
  // 落日倒影
  const rf = g.createLinearGradient(0, HORIZON, 0, 880);
  rf.addColorStop(0, 'rgba(255,200,130,0.5)'); rf.addColorStop(0.35, 'rgba(255,100,190,0.26)'); rf.addColorStop(1, 'rgba(255,90,220,0)');
  g.fillStyle = rf; g.beginPath(); g.moveTo(388, HORIZON); g.lineTo(612, HORIZON); g.lineTo(668, 890); g.lineTo(332, 890); g.closePath(); g.fill();
  // 倒影碎光
  for (let i = 0; i < 14; i++) {
    const u = i / 13; const y = HORIZON + 8 + u * u * 240; const w = (120 - u * 78) * (0.55 + 0.45 * hash01(i, 5));
    g.fillStyle = 'rgba(255,225,180,' + (0.3 * (1 - u * 0.8)).toFixed(3) + ')';
    g.fillRect(500 - w / 2 + (hash01(i, 9) - 0.5) * 30, y, w, 2.2 + u * 2.2);
  }
}

/* 背景三层缓存：远景星空/落日/线框山（0.40×，宽 2818 含出血）/ 地面底色（1.0×）/ 落日倒影（0.40×）。 */
function getFarSky() {
  return getCached('s19_far_sky_v3', FAR_W, SKY_H, (g) => {
    g.save(); g.translate(-FAR_L, 0);
    paintFarSky(g);
    g.restore();
  });
}
function getGround() {
  return getCached('s19_ground_v3', VW, VH, (g) => {
    g.save(); g.translate(-VX, 0);
    paintGround(g);
    g.restore();
  });
}
function getSunReflection() {
  return getCached('s19_sun_reflection_v3', VW, REF_H, (g) => {
    g.save(); g.translate(-VX, -HORIZON);
    paintSunReflection(g);
    g.restore();
  });
}

// ============================================================
// 低多边形棕榈（缓存）
// ============================================================
function buildPalm() {
  return getCached('s19_palm_v2', 360, 520, (g) => {
    const rng = seededRandom(7719);
    const baseX = 195, baseY = 500, topX = 165, topY = 150;
    // 树干：弯曲的 7 段，每段两片三角形
    const center = [];
    for (let i = 0; i <= 8; i++) {
      const u = i / 8;
      center.push({ x: lerp(baseX, topX, u) - Math.sin(u * Math.PI) * 16, y: lerp(baseY, topY, u), w: lerp(24, 12, u) });
    }
    const side = (p, sign, k = 1) => {
      const dx = topX - baseX, dy = topY - baseY, l = Math.hypot(dx, dy);
      return [p.x - (dy / l) * p.w * 0.5 * k * sign, p.y + (dx / l) * p.w * 0.5 * k * sign];
    };
    const tones = ['#160732', '#230b45', '#31105a', '#3f1269', '#2a0b4f', '#4c197b'];
    for (let i = 0; i < center.length - 1; i++) {
      const a = center[i], b = center[i + 1];
      const al = side(a, -1), ar = side(a, 1), bl = side(b, -1), br = side(b, 1);
      const k = i * 2;
      g.fillStyle = tones[(k + (i % 2)) % tones.length];
      g.beginPath(); g.moveTo(al[0], al[1]); g.lineTo(ar[0], ar[1]); g.lineTo(br[0], br[1]); g.closePath(); g.fill();
      g.fillStyle = tones[(k + 1 + (i % 2)) % tones.length];
      g.beginPath(); g.moveTo(al[0], al[1]); g.lineTo(bl[0], bl[1]); g.lineTo(br[0], br[1]); g.closePath(); g.fill();
      // 右侧霓虹边
      g.strokeStyle = 'rgba(255,92,222,0.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(ar[0], ar[1]); g.lineTo(br[0], br[1]); g.stroke();
      // 环纹
      g.strokeStyle = 'rgba(10,2,30,0.55)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(al[0], al[1]); g.lineTo(ar[0], ar[1]); g.stroke();
    }
    // 叶冠
    const crownX = topX, crownY = topY + 4;
    const frondCount = 9;
    for (let f = 0; f < frondCount; f++) {
      const ang = -Math.PI * (0.97 - f * (0.94 / (frondCount - 1)));
      const len = 128 + rng() * 46;
      const droop = 44 + rng() * 56 + (Math.abs(Math.cos(ang)) > 0.75 ? 20 : 0);
      const spine = [];
      for (let k = 0; k <= 6; k++) {
        const u = k / 6;
        const sx = crownX + Math.cos(ang) * len * u;
        const sy = crownY + Math.sin(ang) * len * u * 0.72 + droop * u * u;
        spine.push([sx, sy]);
      }
      const halfW = [];
      for (let k = 0; k <= 6; k++) halfW.push(13 * Math.sin((k / 6) * Math.PI * 0.92 + 0.12) + 1.2);
      // 每节两片三角叶瓣
      for (let k = 0; k < 6; k++) {
        const [ax, ay] = spine[k], [bx2, by2] = spine[k + 1];
        let tx = bx2 - ax, ty = by2 - ay; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        const nx = -ty, ny = tx;
        const wa = halfW[k], wb = halfW[k + 1];
        const al = [ax + nx * wa, ay + ny * wa], ar = [ax - nx * wa, ay - ny * wa];
        const bl = [bx2 + nx * wb, by2 + ny * wb], br = [bx2 - nx * wb, by2 - ny * wb];
        const shade = (k + f) % 3;
        g.fillStyle = ['#1a083a', '#250c4d', '#32115f'][shade];
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(al[0], al[1]); g.lineTo(bl[0], bl[1]); g.closePath(); g.fill();
        g.fillStyle = ['#2b0d55', '#3a136b', '#210a45'][shade];
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(ar[0], ar[1]); g.lineTo(br[0], br[1]); g.closePath(); g.fill();
        if ((k + f) % 3 === 0) {
          g.strokeStyle = 'rgba(88,235,255,0.36)'; g.lineWidth = 1.1;
          g.beginPath(); g.moveTo(ax, ay); g.lineTo(bl[0], bl[1]); g.stroke();
        } else {
          g.strokeStyle = 'rgba(255,90,220,0.34)'; g.lineWidth = 1.1;
          g.beginPath(); g.moveTo(ax, ay); g.lineTo(br[0], br[1]); g.stroke();
        }
      }
      // 主脉高光
      g.strokeStyle = 'rgba(255,150,245,0.42)'; g.lineWidth = 1.3;
      g.beginPath(); g.moveTo(spine[0][0], spine[0][1]); for (let k = 1; k < 7; k++) g.lineTo(spine[k][0], spine[k][1]); g.stroke();
      g.fillStyle = 'rgba(255,120,235,0.6)';
      g.beginPath(); g.arc(spine[6][0], spine[6][1], 2.2, 0, TAU); g.fill();
    }
    // 椰果
    for (const [ox, oy, r] of [[-8, 8, 7], [10, 6, 6.4], [1, 17, 5.8]]) {
      const cg = g.createRadialGradient(crownX + ox - 2, crownY + oy - 2, 1, crownX + ox, crownY + oy, r);
      cg.addColorStop(0, '#9a62d9'); cg.addColorStop(0.5, '#48207f'); cg.addColorStop(1, '#1a0838');
      g.fillStyle = cg; g.beginPath(); g.arc(crownX + ox, crownY + oy, r, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,120,235,0.45)'; g.lineWidth = 1; g.stroke();
    }
    // 底部草丛三角
    for (let i = 0; i < 8; i++) {
      const bx = baseX + (rng() - 0.5) * 74, bw = 6 + rng() * 9, bh = 16 + rng() * 26;
      g.fillStyle = i % 2 ? '#1e0a3f' : '#2b0e54';
      g.beginPath(); g.moveTo(bx - bw, baseY + 8); g.lineTo(bx + (rng() - 0.5) * 8, baseY - bh); g.lineTo(bx + bw, baseY + 8); g.closePath(); g.fill();
    }
  });
}

// ============================================================
// 古典大理石胸像（严肃旁观）
// ============================================================
function buildStatue() {
  return getCached('s19_statue_v3', 230, 460, (g) => {
    g.save();
    const marble = (x0, y0, x1, y1) => {
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, '#fff8fb'); gr.addColorStop(0.32, '#efe6fa'); gr.addColorStop(0.62, '#c7b8e5');
      gr.addColorStop(0.86, '#9a89c8'); gr.addColorStop(1, '#7c68b2');
      return gr;
    };
    // 底座阴影
    g.fillStyle = 'rgba(6,2,24,0.5)'; g.beginPath(); g.ellipse(115, 442, 98, 12, 0, 0, TAU); g.fill();
    // 底座台阶
    g.fillStyle = marble(40, 410, 190, 450);
    g.beginPath(); g.moveTo(34, 452); g.lineTo(196, 452); g.lineTo(186, 424); g.lineTo(44, 424); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(44, 424, 142, 3);
    g.fillStyle = marble(54, 388, 176, 428);
    g.beginPath(); g.moveTo(48, 428); g.lineTo(182, 428); g.lineTo(174, 402); g.lineTo(56, 402); g.closePath(); g.fill();
    // 底座铭牌
    g.fillStyle = 'rgba(36,18,70,0.82)'; g.beginPath(); roundRectPath(g, 62, 406, 106, 22, 3); g.fill();
    g.strokeStyle = 'rgba(243,222,255,0.75)'; g.lineWidth = 1.2; g.beginPath(); roundRectPath(g, 62, 406, 106, 22, 3); g.stroke();
    g.fillStyle = '#e7d5ff'; g.font = 'bold 10px Consolas, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('MEMENTO · VAPOR', 115, 418);
    // 柱颈
    const cg = marble(76, 350, 150, 405);
    g.fillStyle = cg; g.beginPath(); g.moveTo(78, 406); g.lineTo(152, 406); g.lineTo(142, 366); g.lineTo(88, 366); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(70,40,120,0.25)'; g.lineWidth = 2;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(94 + i * 12, 372); g.lineTo(90 + i * 12, 402); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(80, 367, 66, 4);

    // 肩胸与托加袍
    const bodyPts = [
      [88, 286], [62, 296], [34, 318], [22, 344], [28, 364], [44, 386], [70, 378], [78, 402],
      [162, 402], [170, 378], [192, 384], [208, 362], [206, 334], [186, 304], [158, 290], [136, 284],
    ];
    g.beginPath(); g.moveTo(bodyPts[0][0], bodyPts[0][1]);
    traceSmooth(g, bodyPts, true, 0.35);
    g.fillStyle = marble(40, 286, 206, 402); g.fill();
    g.strokeStyle = 'rgba(54,30,104,0.55)'; g.lineWidth = 2; g.stroke();
    // 袍褶
    g.save();
    g.beginPath(); g.moveTo(bodyPts[0][0], bodyPts[0][1]); traceSmooth(g, bodyPts, true, 0.35); g.clip();
    const fold = (pts, w, a) => { g.strokeStyle = 'rgba(96,68,152,' + a + ')'; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); traceSmooth(g, pts, false, 0.5); g.stroke(); };
    fold([[72, 330], [96, 346], [118, 372], [122, 400]], 3.4, 0.45);
    fold([[86, 316], [116, 334], [138, 360], [146, 400]], 2.6, 0.36);
    fold([[158, 300], [176, 326], [182, 358], [176, 392]], 3.2, 0.4);
    fold([[50, 326], [62, 352], [70, 382]], 2.4, 0.32);
    g.strokeStyle = 'rgba(255,255,255,0.42)'; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(70, 318); g.quadraticCurveTo(96, 334, 120, 362); g.stroke();
    g.restore();
    // 右侧霞光轮廓 / 左侧冷光
    g.strokeStyle = 'rgba(255,150,235,0.55)'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(186, 304); g.quadraticCurveTo(210, 332, 205, 360); g.stroke();
    g.strokeStyle = 'rgba(100,240,255,0.4)'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(62, 298); g.quadraticCurveTo(30, 322, 25, 348); g.stroke();

    // 颈
    g.fillStyle = marble(94, 240, 140, 300);
    g.beginPath(); g.moveTo(92, 290); g.lineTo(142, 290); g.quadraticCurveTo(140, 262, 130, 242); g.lineTo(98, 242); g.quadraticCurveTo(90, 262, 92, 290); g.closePath(); g.fill();
    g.fillStyle = 'rgba(76,48,120,0.32)'; g.beginPath(); g.ellipse(116, 262, 20, 10, 0.05, 0, TAU); g.fill();

    // 卷发（后层）
    const hairRng = seededRandom(4471);
    const hairBack = [];
    for (let i = 0; i < 22; i++) {
      const a = Math.PI * (1.02 + i * 0.088) + (hairRng() - 0.5) * 0.1;
      const rad = 54 + hairRng() * 10;
      hairBack.push([116 + Math.cos(a) * rad, 172 + Math.sin(a) * rad * 0.96, 13 + hairRng() * 7]);
    }
    // 两侧垂发
    hairBack.push([74, 186, 15], [69, 204, 13], [156, 186, 15], [163, 204, 13], [161, 222, 11], [73, 224, 11]);
    for (const [x, y, r] of hairBack) {
      const hg = g.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r);
      hg.addColorStop(0, '#fff7fc'); hg.addColorStop(0.5, '#cfbfe9'); hg.addColorStop(1, '#7f6ab3');
      g.fillStyle = hg; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(56,32,100,0.5)'; g.lineWidth = 1.6; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 1.6;
      g.beginPath(); g.arc(x - r * 0.1, y, r * 0.55, Math.PI * 1.05, Math.PI * 1.65); g.stroke();
    }

    // 脸
    const face = () => {
      g.beginPath();
      g.moveTo(116, 118);
      g.bezierCurveTo(142, 118, 160, 136, 162, 164);
      g.bezierCurveTo(163, 188, 154, 212, 136, 228);
      g.bezierCurveTo(128, 235, 122, 239, 116, 239);
      g.bezierCurveTo(109, 239, 100, 234, 92, 226);
      g.bezierCurveTo(75, 211, 68, 188, 69, 164);
      g.bezierCurveTo(70, 136, 91, 118, 116, 118);
      g.closePath();
    };
    face(); g.fillStyle = marble(86, 120, 162, 238); g.fill();
    g.save(); face(); g.clip();
    // 右颊与下颌阴影
    let sg = g.createLinearGradient(116, 150, 164, 214);
    sg.addColorStop(0, 'rgba(80,58,130,0)'); sg.addColorStop(1, 'rgba(76,52,126,0.48)');
    g.fillStyle = sg; g.fillRect(60, 110, 120, 140);
    // 额头高光
    let hg = g.createRadialGradient(102, 140, 2, 104, 146, 44);
    hg.addColorStop(0, 'rgba(255,255,255,0.62)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hg; g.fillRect(60, 110, 110, 100);
    // 鼻梁阴影
    g.strokeStyle = 'rgba(78,52,128,0.45)'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(124, 154); g.quadraticCurveTo(126, 174, 128, 193); g.stroke();
    // 鼻
    g.fillStyle = 'rgba(238,226,250,0.9)';
    g.beginPath(); g.moveTo(113, 148); g.quadraticCurveTo(109, 172, 103, 192); g.quadraticCurveTo(106, 200, 117, 199); g.quadraticCurveTo(125, 198, 126, 192); g.quadraticCurveTo(120, 174, 121, 150); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(84,56,132,0.55)'; g.lineWidth = 1.8;
    g.beginPath(); g.moveTo(113, 150); g.quadraticCurveTo(109, 174, 103, 192); g.stroke();
    g.fillStyle = 'rgba(78,50,122,0.55)'; g.beginPath(); g.ellipse(110, 197, 4, 2.2, 0.2, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(119, 197, 3.4, 2, -0.15, 0, TAU); g.fill();
    // 眉弓（严肃，内低外高）
    g.strokeStyle = 'rgba(72,46,118,0.7)'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(81, 156); g.quadraticCurveTo(95, 150, 107, 159); g.stroke();
    g.beginPath(); g.moveTo(122, 159); g.quadraticCurveTo(138, 150, 152, 155); g.stroke();
    // 眼
    const eye = (cx, cy) => {
      g.fillStyle = '#fdf7ff'; g.beginPath(); g.moveTo(cx - 10, cy); g.quadraticCurveTo(cx, cy - 7, cx + 10, cy + 0.5); g.quadraticCurveTo(cx, cy + 5.2, cx - 10, cy); g.fill();
      g.strokeStyle = 'rgba(56,34,96,0.85)'; g.lineWidth = 2.1; g.beginPath(); g.moveTo(cx - 11, cy); g.quadraticCurveTo(cx, cy - 8, cx + 11, cy + 0.4); g.stroke();
      g.fillStyle = '#3e2d63'; g.beginPath(); g.arc(cx + 2.6, cy - 0.6, 3.5, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + 3.8, cy - 1.8, 1.1, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(82,56,126,0.45)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx - 8, cy + 3); g.quadraticCurveTo(cx, cy + 6.2, cx + 8, cy + 2.8); g.stroke();
    };
    eye(94, 169); eye(133, 169);
    // 颧骨高光
    g.strokeStyle = 'rgba(255,255,255,0.32)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(87, 184); g.quadraticCurveTo(93, 190, 100, 191); g.stroke();
    // 嘴唇（严肃下撇）
    g.strokeStyle = 'rgba(84,52,124,0.78)'; g.lineWidth = 2.6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(98, 211); g.quadraticCurveTo(110, 214, 122, 211); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(103, 216.5); g.quadraticCurveTo(110, 219, 117, 216.5); g.stroke();
    // 下巴窝
    g.strokeStyle = 'rgba(86,58,128,0.3)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(106, 229); g.quadraticCurveTo(111, 232, 116, 229); g.stroke();
    // 大理石纹与裂纹
    g.strokeStyle = 'rgba(120,100,170,0.28)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(146, 128); g.quadraticCurveTo(154, 150, 148, 170); g.stroke();
    g.strokeStyle = 'rgba(70,44,112,0.42)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(139, 208); g.lineTo(146, 216); g.lineTo(142, 224); g.lineTo(149, 235); g.stroke();
    g.restore();
    // 脸部轮廓边（右侧霞光边）
    g.save(); g.strokeStyle = 'rgba(255,155,238,0.6)'; g.lineWidth = 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(150, 134); g.quadraticCurveTo(164, 160, 158, 192); g.stroke();
    g.strokeStyle = 'rgba(100,240,255,0.35)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(78, 136); g.quadraticCurveTo(67, 162, 72, 188); g.stroke(); g.restore();

    // 前额卷发与鬓角
    const curls = [[92, 137, 11], [106, 130, 12], [121, 131, 11], [136, 136, 10], [84, 149, 9], [146, 148, 9], [112, 122, 10], [128, 122, 9], [76, 168, 9], [153, 170, 9], [72, 186, 8], [158, 186, 8]];
    curls.forEach(([x, y, r], i) => {
      const cg = g.createRadialGradient(x - r * 0.35, y - r * 0.4, 1, x, y, r);
      cg.addColorStop(0, '#fff9fd'); cg.addColorStop(0.55, '#d5c5ec'); cg.addColorStop(1, '#8a74bc');
      g.fillStyle = cg; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(66,40,110,0.45)'; g.lineWidth = 1.4; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.4;
      g.beginPath(); g.arc(x, y, r * 0.52, Math.PI * 1.08, Math.PI * 1.7); g.stroke();
      if (i === 3) { g.strokeStyle = 'rgba(255,150,235,0.4)'; g.beginPath(); g.arc(x, y, r + 2, -1.2, 0.4); g.stroke(); }
    });
    // 耳朵
    g.fillStyle = '#e3d4f5'; g.beginPath(); g.ellipse(164, 180, 7, 12, 0.18, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(84,56,128,0.5)'; g.lineWidth = 1.6; g.stroke();
    g.beginPath(); g.moveTo(163, 174); g.quadraticCurveTo(169, 180, 162, 188); g.stroke();
    // 月桂叶冠（细枝）
    g.strokeStyle = 'rgba(236,205,255,0.55)'; g.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (1.12 + i * 0.115);
      const px = 116 + Math.cos(a) * 52, py = 162 + Math.sin(a) * 46;
      g.save(); g.translate(px, py); g.rotate(a + 1.3);
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(8, -4, 15, 0); g.quadraticCurveTo(8, 4, 0, 0); g.fillStyle = 'rgba(200,165,245,0.55)'; g.fill(); g.stroke();
      g.restore();
    }
    g.restore();
  });
}

// ============================================================
// 悬浮棋盘格 / 线框立方体 / 扫描线叠加
// ============================================================
function buildChecker() {
  return getCached('s19_checker_v1', 144, 144, (g) => {
    const n = 6, s = 144 / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const light = (i + j) % 2 === 0;
      g.fillStyle = light ? 'rgba(255,214,246,0.94)' : 'rgba(58,20,112,0.92)';
      g.fillRect(i * s, j * s, s + 0.5, s + 0.5);
    }
    g.strokeStyle = 'rgba(80,245,255,0.9)'; g.lineWidth = 2.4; g.strokeRect(1.2, 1.2, 141.6, 141.6);
  });
}

function buildOverlay() {
  return getCached('s19_scan_overlay_v2', VW, VH + 2, (g) => {
    // 扫描线
    g.fillStyle = 'rgba(10,2,30,0.16)';
    for (let y = 0; y < VH + 2; y += 3) g.fillRect(0, y, VW, 1);
    g.fillStyle = 'rgba(255,255,255,0.022)';
    for (let y = 1.5; y < VH + 2; y += 6) g.fillRect(0, y, VW, 1);
    // 暗角
    const vg = g.createRadialGradient(889 - 120, 460, 330, 889 - 120, 480, 1180);
    vg.addColorStop(0, 'rgba(8,2,30,0)'); vg.addColorStop(0.66, 'rgba(8,2,30,0.08)'); vg.addColorStop(1, 'rgba(5,1,22,0.62)');
    g.fillStyle = vg; g.fillRect(0, 0, VW, VH + 2);
    // 顶部/底部压暗
    let tg = g.createLinearGradient(0, 0, 0, 140);
    tg.addColorStop(0, 'rgba(5,2,24,0.5)'); tg.addColorStop(1, 'rgba(5,2,24,0)');
    g.fillStyle = tg; g.fillRect(0, 0, VW, 140);
    let bg = g.createLinearGradient(0, 880, 0, VH);
    bg.addColorStop(0, 'rgba(5,2,24,0)'); bg.addColorStop(1, 'rgba(5,2,24,0.5)');
    g.fillStyle = bg; g.fillRect(0, 880, VW, 122);
  });
}

function buildNoise() {
  return getCached('s19_noise_tile_v1', 160, 160, (g) => {
    const rng = seededRandom(88117), img = g.createImageData(160, 160);
    for (let i = 0; i < 160 * 160; i++) {
      const v = rng() * 255 | 0;
      img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 26 + (rng() * 40 | 0);
    }
    g.putImageData(img, 0, 0);
  });
}

// ============================================================
// 每帧：网格、棕榈、胸像、悬浮物
// ============================================================
function drawGrid(ctx, tA) {
  const phase = ((tA * 1.08) % 1 + 1) % 1;
  ctx.save();
  ctx.beginPath(); ctx.rect(VX, HORIZON, VW, VH - HORIZON); ctx.clip();
  // 横向扫描网格线（透视间距，向前滚动）
  const hp = new Path2D();
  for (let k = 0; k < 46; k++) {
    const z = 0.42 + (k - phase) * 0.25;
    if (z < 1.03) continue;
    const y = HORIZON + 420 / z;
    if (y > 1004) continue;
    hp.moveTo(VX, y); hp.lineTo(VX + VW, y);
  }
  // 纵向透视放射线
  const vp = new Path2D();
  for (let i = -17; i <= 17; i++) {
    const xb = 500 + i * 80;
    vp.moveTo(500, HORIZON); vp.lineTo(xb, VH + 4);
  }
  ctx.lineCap = 'butt';
  // 柔光层
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(255,70,215,0.11)'; ctx.lineWidth = 7; ctx.stroke(vp);
  ctx.strokeStyle = 'rgba(60,236,255,0.10)'; ctx.lineWidth = 6; ctx.stroke(hp);
  ctx.restore();
  // 主线
  ctx.strokeStyle = 'rgba(255,92,224,0.78)'; ctx.lineWidth = 1.45;
  const vg = ctx.createLinearGradient(0, HORIZON, 0, VH);
  vg.addColorStop(0, 'rgba(140,240,255,0.85)'); vg.addColorStop(0.22, 'rgba(255,105,232,0.85)'); vg.addColorStop(1, 'rgba(255,70,200,0.7)');
  ctx.strokeStyle = vg; ctx.stroke(vp);
  const hg = ctx.createLinearGradient(0, HORIZON, 0, VH);
  hg.addColorStop(0, 'rgba(130,248,255,0.56)'); hg.addColorStop(0.45, 'rgba(110,235,255,0.82)'); hg.addColorStop(1, 'rgba(255,110,230,0.72)');
  ctx.strokeStyle = hg; ctx.stroke(hp);
  ctx.restore();

  // 地平线发光
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const lg = ctx.createLinearGradient(VX, 0, VX + VW, 0);
  lg.addColorStop(0, 'rgba(80,240,255,0)'); lg.addColorStop(0.22, 'rgba(90,242,255,0.6)');
  lg.addColorStop(0.5, 'rgba(255,236,250,0.95)'); lg.addColorStop(0.78, 'rgba(255,120,235,0.6)'); lg.addColorStop(1, 'rgba(255,120,235,0)');
  ctx.strokeStyle = lg; ctx.lineWidth = 2.4; ctx.shadowColor = '#ff5bd6'; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.moveTo(VX, HORIZON + 1); ctx.lineTo(VX + VW, HORIZON + 1); ctx.stroke();
  ctx.restore();
}

function drawPalms(ctx, tA) {
  const palm = buildPalm();
  const list = [
    { x: 40, y: 812, s: 0.96, flip: 1, ph: 0.2 },
    { x: 905, y: 806, s: 1.04, flip: -1, ph: 2.1 },
    { x: -225, y: 800, s: 0.92, flip: 1, ph: 4.0 },
    { x: 1185, y: 802, s: 0.98, flip: -1, ph: 1.1 },
    { x: 1340, y: 792, s: 0.8, flip: 1, ph: 3.3 },
  ];
  for (const p of list) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.flip * 0.014 * Math.sin(tA * 0.85 + p.ph));
    ctx.scale(p.flip * p.s, p.s);
    ctx.drawImage(palm, -195, -500);
    ctx.restore();
  }
}

function drawStatue(ctx, tA) {
  // 底座落影与反光
  ctx.save();
  let g = ctx.createRadialGradient(134, 858, 6, 134, 858, 118);
  g.addColorStop(0, 'rgba(4,1,20,0.62)'); g.addColorStop(0.7, 'rgba(4,1,20,0.25)'); g.addColorStop(1, 'rgba(4,1,20,0)');
  ctx.save(); ctx.translate(134, 858); ctx.scale(1, 0.13); ctx.translate(-134, -858); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(134, 858, 118, 0, TAU); ctx.fill(); ctx.restore();
  ctx.restore();
  const st = buildStatue();
  ctx.save();
  ctx.drawImage(st, 20, 414);
  // 眼中一丝高光随呼吸
  const tw = 0.5 + 0.5 * Math.sin(tA * 2.1 + 0.6);
  ctx.fillStyle = 'rgba(255,236,255,' + (0.2 + 0.45 * tw).toFixed(3) + ')';
  ctx.beginPath(); ctx.arc(20 + 94 + 3.8, 414 + 169 - 1.8, 1.1, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawFloaters(ctx, tA) {
  const tile = buildChecker();
  const list = [
    { x: 795, y: 232, s: 1.06, rot: -0.22, ky: 0.30, kx: -0.42, ph: 0.3, bob: 9 },
    { x: 1040, y: 436, s: 0.62, rot: 0.2, ky: 0.24, kx: -0.36, ph: 2.4, bob: 7 },
    { x: 48, y: 402, s: 0.58, rot: 0.14, ky: -0.24, kx: -0.3, ph: 4.3, bob: 6 },
    { x: -190, y: 326, s: 0.82, rot: -0.15, ky: 0.26, kx: -0.36, ph: 1.4, bob: 8 },
    { x: 1232, y: 318, s: 0.88, rot: 0.18, ky: 0.26, kx: -0.3, ph: 3.3, bob: 8 },
    { x: 1160, y: 560, s: 0.46, rot: -0.28, ky: 0.22, kx: -0.3, ph: 5.1, bob: 5 },
  ];
  for (const p of list) {
    const yy = p.y + Math.sin(tA * 0.85 + p.ph) * p.bob;
    ctx.save();
    ctx.translate(p.x, yy); ctx.rotate(p.rot + Math.sin(tA * 0.5 + p.ph) * 0.06);
    ctx.transform(1, p.ky, p.kx, 0.78, 0, 0);
    ctx.globalAlpha = 0.9;
    ctx.shadowColor = 'rgba(255,90,220,0.7)'; ctx.shadowBlur = 16;
    ctx.drawImage(tile, -72 * p.s, -72 * p.s, 144 * p.s, 144 * p.s);
    ctx.restore();
  }
  // 线框立方体
  const cube = (cx, cy, s, rot, ph) => {
    const yy = cy + Math.sin(tA * 0.9 + ph) * 8;
    ctx.save(); ctx.translate(cx, yy); ctx.rotate(rot + Math.sin(tA * 0.4 + ph) * 0.1);
    const v = [[-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s], [-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s]];
    const pr = (p) => { const z = 1.6 / (1.6 + p[2] / s * 0.35); return [p[0] * z, p[1] * z]; };
    const E = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let pass = 0; pass < 2; pass++) {
      ctx.lineWidth = pass === 0 ? 4 : 1.4;
      ctx.strokeStyle = pass === 0 ? 'rgba(255,70,220,0.18)' : 'rgba(120,246,255,0.9)';
      ctx.beginPath();
      for (const [i, j] of E) { const a = pr(v[i]), b = pr(v[j]); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      ctx.stroke();
    }
    ctx.restore();
    for (const p of v) { const a = pr(p); ctx.fillStyle = 'rgba(255,225,255,0.95)'; ctx.beginPath(); ctx.arc(a[0], a[1], 1.8, 0, TAU); ctx.fill(); }
    ctx.restore();
  };
  cube(1082, 250, 26, 0.3, 0.4);
  cube(-150, 420, 20, 0.5, 2.3);
  cube(1290, 500, 22, 0.2, 1.4);
}

function drawGroundFx(ctx, pose) {
  const a = pose.anchor;
  // 霓虹光池
  ctx.save();
  ctx.translate(a.x, 852); ctx.scale(1, 0.085);
  let g = ctx.createRadialGradient(0, 0, 10, 0, 0, 290);
  g.addColorStop(0, 'rgba(255,90,225,0.5)'); g.addColorStop(0.45, 'rgba(150,70,255,0.25)'); g.addColorStop(1, 'rgba(60,60,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 290, 0, TAU); ctx.fill();
  ctx.restore();
  // 接触阴影
  ctx.save(); ctx.fillStyle = 'rgba(5,2,22,0.62)'; ctx.beginPath(); ctx.ellipse(a.x + 2, 853, 242, 15, 0, 0, TAU); ctx.fill(); ctx.restore();
  // 轮下倒影光斑
  for (const which of ['rear', 'front']) {
    const w = pose.wheels[which], hx = w.hub.x, yy = w.hub.y + w.r + 8;
    ctx.save(); ctx.translate(hx, yy); ctx.scale(1, 0.2);
    let rg = ctx.createRadialGradient(0, 0, 2, 0, 0, 78);
    rg.addColorStop(0, 'rgba(90,240,255,0.6)'); rg.addColorStop(0.45, 'rgba(255,90,230,0.34)'); rg.addColorStop(1, 'rgba(255,90,230,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, 78, 0, TAU); ctx.fill(); ctx.restore();
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,110,235,0.22)' : 'rgba(100,238,255,0.22)';
      ctx.beginPath(); ctx.ellipse(hx - i * 2 + 8, yy + i * 7, 34 - i * 5, 2.2, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
}

// ============================================================
// 镀铬霓虹主体
// ============================================================
function tube(ctx, a, b, w, stops, darkW = 4) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(16,4,46,0.96)'; ctx.lineWidth = w + darkW; strokeSeg(ctx, a, b);
  const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  for (const [u, c] of stops) g.addColorStop(u, c);
  ctx.strokeStyle = g; ctx.lineWidth = w; strokeSeg(ctx, a, b);
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  const off = -w * 0.24;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = Math.max(1, w * 0.15); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x + nx * off + dx * 0.13, a.y + ny * off + dy * 0.13);
  ctx.lineTo(b.x + nx * off - dx * 0.13, b.y + ny * off - dy * 0.13);
  ctx.stroke();
  ctx.restore();
}

function drawVaporWheel(ctx, pose, which) {
  const w = pose.wheels[which], hub = w.hub, r = w.r, rr = w.rimR;
  ctx.save();
  // 轮内极光
  let g = ctx.createRadialGradient(hub.x, hub.y, 8, hub.x, hub.y, r - 8);
  g.addColorStop(0, 'rgba(108,72,255,0.34)'); g.addColorStop(0.52, 'rgba(255,70,200,0.12)'); g.addColorStop(1, 'rgba(60,240,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 8, 0, TAU); ctx.fill();
  // 轮圈光晕
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(255,72,220,0.22)'; ctx.lineWidth = 15; ctx.beginPath(); ctx.arc(hub.x, hub.y, rr, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(70,235,255,0.14)'; ctx.lineWidth = 22; ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 5, 0, TAU); ctx.stroke();
  ctx.restore();
  // 轮胎
  ctx.strokeStyle = '#150532'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 6, 0, TAU); ctx.stroke();
  // 胎侧刻度
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 36; i++) {
    const a = w.angle * 1.0 + i * TAU / 36;
    ctx.beginPath(); ctx.moveTo(hub.x + Math.cos(a) * (r - 1.4), hub.y + Math.sin(a) * (r - 1.4));
    ctx.lineTo(hub.x + Math.cos(a) * (r - 3.4), hub.y + Math.sin(a) * (r - 3.4)); ctx.stroke();
  }
  ctx.restore();
  // 外胎霓虹边
  let lg = ctx.createLinearGradient(hub.x - r, hub.y - r, hub.x + r, hub.y + r);
  lg.addColorStop(0, '#49f5ff'); lg.addColorStop(0.45, '#9a8cff'); lg.addColorStop(0.75, '#ff62d8'); lg.addColorStop(1, '#ffe678');
  ctx.strokeStyle = lg; ctx.lineWidth = 2.3; ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 0.6, 0.25, TAU - 0.35); ctx.stroke();
  // 轮圈渐变环
  lg = ctx.createLinearGradient(hub.x - rr, hub.y - rr, hub.x + rr, hub.y + rr);
  lg.addColorStop(0, '#4cefff'); lg.addColorStop(0.32, '#a293ff'); lg.addColorStop(0.64, '#ff63d6'); lg.addColorStop(1, '#ffe77a');
  ctx.strokeStyle = 'rgba(17,5,46,0.95)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(hub.x, hub.y, rr, 0, TAU); ctx.stroke();
  ctx.strokeStyle = lg; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(hub.x, hub.y, rr, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(230,252,255,0.5)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(hub.x, hub.y, rr - 4.6, 0, TAU); ctx.stroke();
  // 刻度内环
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 1.1; ctx.beginPath();
  for (let i = 0; i < 32; i++) {
    const a = i * TAU / 32;
    ctx.moveTo(hub.x + Math.cos(a) * (rr - 12), hub.y + Math.sin(a) * (rr - 12));
    ctx.lineTo(hub.x + Math.cos(a) * (rr - 8), hub.y + Math.sin(a) * (rr - 8));
  }
  ctx.stroke(); ctx.restore();
  // 辐条
  const segs = spokeSegments(pose, which, 16);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(90,230,255,0.28)'; ctx.lineWidth = 3.2; ctx.beginPath();
  for (const s of segs) { ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); } ctx.stroke();
  ctx.restore();
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    ctx.strokeStyle = i % 2 ? 'rgba(255,128,236,0.9)' : 'rgba(120,246,255,0.92)';
    ctx.lineWidth = 1.45; ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
  }
  // 辐条帽亮点
  for (let i = 0; i < segs.length; i += 2) {
    const s = segs[i]; ctx.fillStyle = 'rgba(255,244,255,0.9)'; ctx.beginPath(); ctx.arc(s.x2, s.y2, 1.7, 0, TAU); ctx.fill();
  }
  // 花鼓
  ctx.fillStyle = '#22104c'; ctx.beginPath(); ctx.arc(hub.x, hub.y, 12, 0, TAU); ctx.fill();
  let hg = ctx.createRadialGradient(hub.x - 3.5, hub.y - 4, 1, hub.x, hub.y, 9.5);
  hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.4, '#8defff'); hg.addColorStop(1, '#6d3bd6');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hub.x, hub.y, 8, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(hub.x, hub.y, 11.5, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#1a083f'; ctx.beginPath(); ctx.arc(hub.x, hub.y, 2.6, 0, TAU); ctx.fill();
  // 反光片
  const ra = w.angle + 0.55, rx = hub.x + Math.cos(ra) * (rr - 22), ry = hub.y + Math.sin(ra) * (rr - 22);
  ctx.save(); ctx.translate(rx, ry); ctx.rotate(ra);
  ctx.fillStyle = 'rgba(18,5,46,0.95)'; ctx.beginPath(); roundRectPath(ctx, -11.5, -5, 23, 10, 3.5); ctx.fill();
  const rfg = ctx.createLinearGradient(-10, 0, 10, 0); rfg.addColorStop(0, '#ff5bd0'); rfg.addColorStop(1, '#ffe36e');
  ctx.fillStyle = rfg; ctx.beginPath(); roundRectPath(ctx, -10, -3.4, 20, 6.8, 2.6); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(-6, -2.2, 8, 1.6);
  ctx.restore();
  // 高光弧
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(hub.x, hub.y, rr - 0.6, -2.62, -1.5); ctx.stroke();
  ctx.strokeStyle = 'rgba(120,246,255,0.7)'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 5, 0.35, 1.15); ctx.stroke();
  ctx.restore();
}

function drawPedal(ctx, p, front) {
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.fillStyle = 'rgba(16,4,46,0.96)'; ctx.beginPath(); roundRectPath(ctx, -17.5, -6, 35, 12, 4.2); ctx.fill();
  const g = ctx.createLinearGradient(-15, 0, 15, 0);
  if (front) { g.addColorStop(0, '#46f3ff'); g.addColorStop(0.55, '#b17fff'); g.addColorStop(1, '#ff64d8'); }
  else { g.addColorStop(0, '#6f4bd0'); g.addColorStop(1, '#b843c0'); }
  ctx.fillStyle = g; ctx.beginPath(); roundRectPath(ctx, -15.4, -4.2, 30.8, 8.4, 3); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let x = -10; x <= 10; x += 5) ctx.fillRect(x, -3, 1.8, 6);
  ctx.restore();
}

function drawLegVapor(ctx, pose, side) {
  const leg = pose.legs[side], near = side === 'near';
  ctx.save();
  const lg = ctx.createLinearGradient(leg.hip.x, leg.hip.y, leg.foot.x, leg.foot.y);
  if (near) { lg.addColorStop(0, '#ffd0ff'); lg.addColorStop(0.35, '#ff9c73'); lg.addColorStop(0.72, '#ff5e9f'); lg.addColorStop(1, '#ffd76c'); }
  else { lg.addColorStop(0, '#7b4bd4'); lg.addColorStop(0.5, '#c64cc4'); lg.addColorStop(1, '#e7836b'); }
  ribbon(ctx, [leg.hip, leg.knee, leg.foot], [23, 18, 12.5], lg, 'rgba(18,5,52,0.96)', 2.6);
  // 高光
  ctx.strokeStyle = near ? 'rgba(255,255,255,0.48)' : 'rgba(255,220,255,0.22)'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(leg.hip.x - 5, leg.hip.y - 4); ctx.lineTo(leg.knee.x - 4, leg.knee.y - 5); ctx.lineTo(leg.foot.x - 3, leg.foot.y - 5); ctx.stroke();
  // 膝节
  const kg = ctx.createRadialGradient(leg.knee.x - 3, leg.knee.y - 3, 1, leg.knee.x, leg.knee.y, 10);
  if (near) { kg.addColorStop(0, '#fff7ff'); kg.addColorStop(0.45, '#ff9bd8'); kg.addColorStop(1, '#a741cd'); }
  else { kg.addColorStop(0, '#dcb8ff'); kg.addColorStop(1, '#7538ab'); }
  ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(leg.knee.x, leg.knee.y, 9.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(18,5,52,0.9)'; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(leg.knee.x - 2.8, leg.knee.y - 2.8, 2.1, 0, TAU); ctx.fill();
  // 蹼足
  const wp = new Path2D(); wp.moveTo(leg.web[0][0], leg.web[0][1]); traceSmooth(wp, leg.web.slice(1), true, 0.25);
  const fg = ctx.createLinearGradient(leg.foot.x, leg.foot.y, leg.toe.x, leg.toe.y);
  if (near) { fg.addColorStop(0, '#ffe779'); fg.addColorStop(0.5, '#ff9b58'); fg.addColorStop(1, '#ff4fa8'); }
  else { fg.addColorStop(0, '#d39a58'); fg.addColorStop(1, '#b64a9f'); }
  ctx.fillStyle = fg; ctx.fill(wp); ctx.strokeStyle = 'rgba(18,5,52,0.92)'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke(wp);
  ctx.strokeStyle = near ? 'rgba(60,20,90,0.35)' : 'rgba(30,10,60,0.3)'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(leg.foot.x + 2, leg.foot.y - 3); ctx.lineTo(leg.foot.x + 26, leg.foot.y + 0.5); ctx.moveTo(leg.foot.x + 1, leg.foot.y); ctx.lineTo(leg.foot.x + 30, leg.foot.y + 3); ctx.stroke();
  // 荧光脚环
  const ax = lerp(leg.knee.x, leg.foot.x, 0.83), ay = lerp(leg.knee.y, leg.foot.y, 0.83);
  const dx = leg.foot.x - leg.knee.x, dy = leg.foot.y - leg.knee.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  ctx.strokeStyle = near ? '#9df7ff' : 'rgba(150,170,255,0.5)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax - nx * 8, ay - ny * 8); ctx.lineTo(ax + nx * 8, ay + ny * 8); ctx.stroke();
  // 大腿羽毛
  const mx = lerp(leg.hip.x, leg.knee.x, 0.12), my = lerp(leg.hip.y, leg.knee.y, 0.12);
  ctx.beginPath(); ctx.ellipse(mx, my, 29, 23, Math.atan2(leg.knee.y - leg.hip.y, leg.knee.x - leg.hip.x), 0, TAU);
  const tg = ctx.createLinearGradient(mx - 26, my - 22, mx + 26, my + 24);
  if (near) { tg.addColorStop(0, '#ffffff'); tg.addColorStop(0.45, '#d7d0ff'); tg.addColorStop(1, '#9e7fff'); }
  else { tg.addColorStop(0, '#b7a6f2'); tg.addColorStop(1, '#6d4cb8'); }
  ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = 'rgba(18,5,52,0.9)'; ctx.lineWidth = 2.2; ctx.stroke();
  if (near) {
    ctx.strokeStyle = 'rgba(60,30,120,0.35)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(mx - 5 + i * 8, my + 2 + i * 3, 11, 0.2, 1.4); ctx.stroke(); }
  }
  ctx.restore();
}

function sparkle(ctx, x, y, r, color, alpha) {
  if (r <= 0.2 || alpha <= 0.01) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, rad = i % 2 ? r * 0.22 : r;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

function drawVaporRig(ctx, pose, tA) {
  const b = pose.bike, h = pose.head, w = pose.wings.near;
  ctx.save(); ctx.lineJoin = 'round';
  drawGroundFx(ctx, pose);

  // ---- 远侧翼 ----
  {
    const p = wingPath(pose, 'far');
    let g = ctx.createLinearGradient(w.shoulder.x - 30, w.shoulder.y - 10, w.grip.x, w.grip.y + 30);
    g.addColorStop(0, '#4f2bb0'); g.addColorStop(0.6, '#7c3ac4'); g.addColorStop(1, '#c54bc0');
    ctx.fillStyle = g; ctx.fill(p);
    ctx.strokeStyle = 'rgba(18,5,50,0.9)'; ctx.lineWidth = 2.2; ctx.stroke(p);
    ctx.strokeStyle = 'rgba(255,120,235,0.35)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(pose.wings.far.shoulder.x + 6, pose.wings.far.shoulder.y - 8); ctx.quadraticCurveTo(pose.wings.far.elbow.x + 8, pose.wings.far.elbow.y - 6, pose.wings.far.grip.x, pose.wings.far.grip.y - 3); ctx.stroke();
  }
  // ---- 远侧腿 ----
  drawLegVapor(ctx, pose, 'far');
  // ---- 远侧曲柄踏板 ----
  tube(ctx, b.bb, b.crankFar, 5.5, [[0, '#5632b0'], [1, '#b04bcf']], 3.2);
  drawPedal(ctx, b.pedalFar, false);

  // ---- 车轮 ----
  drawVaporWheel(ctx, pose, 'rear');
  drawVaporWheel(ctx, pose, 'front');

  // ---- 车架 ----
  for (const t of b.tubes) {
    if (t.kind === 'crankNear' || t.kind === 'crankFar') continue;
    const thin = t.kind === 'chainstay' || t.kind === 'seatstay' || t.kind === 'seatpost' || t.kind === 'stem';
    tube(ctx, t.a, t.b, t.w, thin ? CHROME_SLIM : CHROME, thin ? 3.4 : 4.4);
  }
  // 前叉
  {
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(16,4,46,0.96)'; ctx.lineWidth = 12.5; ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.stroke();
    const g = ctx.createLinearGradient(b.forkPts[0][0], b.forkPts[0][1], b.forkPts[b.forkPts.length - 1][0], b.forkPts[b.forkPts.length - 1][1]);
    g.addColorStop(0, '#54f2ff'); g.addColorStop(0.55, '#a186ff'); g.addColorStop(1, '#ff66d8');
    ctx.strokeStyle = g; ctx.lineWidth = 8.2; ctx.beginPath(); traceSmooth(ctx, b.forkPts, false, 0.45); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.7; ctx.beginPath(); traceSmooth(ctx, b.forkPts.map(([x, y]) => [x - 2, y]), false, 0.45); ctx.stroke();
    ctx.restore();
  }
  // 链条
  ctx.save(); ctx.lineCap = 'round';
  const chainGlow = [[b.chain.topA, b.chain.topB], [b.chain.bottomA, b.chain.bottomB]];
  ctx.strokeStyle = 'rgba(50,235,255,0.22)'; ctx.lineWidth = 6.5;
  for (const [a, c] of chainGlow) strokeSeg(ctx, a, c);
  ctx.strokeStyle = '#9af6ff'; ctx.lineWidth = 2.9; ctx.setLineDash([6.5, 4.5]); ctx.lineDashOffset = -b.chain.phase;
  for (const [a, c] of chainGlow) strokeSeg(ctx, a, c);
  ctx.restore();
  // 牙盘
  ctx.save(); ctx.translate(b.bb.x, b.bb.y);
  ctx.strokeStyle = 'rgba(255,80,225,0.3)'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.stroke();
  let cg = ctx.createLinearGradient(-b.chainringR, -b.chainringR, b.chainringR, b.chainringR);
  cg.addColorStop(0, '#4df3ff'); cg.addColorStop(0.55, '#b48fff'); cg.addColorStop(1, '#ff6ad9');
  ctx.strokeStyle = 'rgba(17,5,46,0.96)'; ctx.lineWidth = 8.4; ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.stroke();
  ctx.strokeStyle = cg; ctx.lineWidth = 5.4; ctx.beginPath(); ctx.arc(0, 0, b.chainringR, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(235,253,255,0.75)'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(0, 0, b.chainringR - 6, 0, TAU); ctx.stroke();
  ctx.save(); ctx.rotate(pose.crankAngle);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) { ctx.rotate(TAU / 5); ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(b.chainringR - 7.5, 0); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = '#22104c'; ctx.beginPath(); ctx.arc(0, 0, 8.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#9df6ff'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
  ctx.restore();
  // 飞轮
  ctx.save(); ctx.translate(b.rearHub.x, b.rearHub.y); ctx.rotate(pose.wheelAngle);
  ctx.strokeStyle = '#71e9ff'; ctx.lineWidth = 3.8; ctx.beginPath(); ctx.arc(0, 0, b.cogR, 0, TAU); ctx.stroke();
  ctx.restore();
  // 车座
  ctx.save();
  ctx.beginPath(); traceSmooth(ctx, b.saddlePath, true, 0.5);
  const sg = ctx.createLinearGradient(b.saddlePath[0][0], b.saddlePath[0][1], b.saddlePath[5][0], b.saddlePath[5][1]);
  sg.addColorStop(0, '#3a1684'); sg.addColorStop(0.55, '#7c37bb'); sg.addColorStop(1, '#ff58c8');
  ctx.fillStyle = sg; ctx.fill();
  ctx.strokeStyle = 'rgba(16,4,46,0.96)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,255,0.58)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(b.saddlePath[1][0] + 5, b.saddlePath[1][1] + 2); ctx.quadraticCurveTo(b.saddlePath[3][0], b.saddlePath[3][1] + 1, b.saddlePath[4][0] - 2, b.saddlePath[4][1] - 1); ctx.stroke();
  ctx.restore();
  // 车把
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(16,4,46,0.96)'; ctx.lineWidth = 11; ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.stroke();
  const hbg = ctx.createLinearGradient(b.handlebarPts[0][0], 0, b.handlebarPts[4][0], 0);
  hbg.addColorStop(0, '#ff6bd8'); hbg.addColorStop(0.5, '#a58bff'); hbg.addColorStop(1, '#4df3ff');
  ctx.strokeStyle = hbg; ctx.lineWidth = 6.8; ctx.beginPath(); traceSmooth(ctx, b.handlebarPts, false, 0.6); ctx.stroke();
  ctx.strokeStyle = '#ffe678'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(b.gripNear.x - 1, b.gripNear.y); ctx.lineTo(b.handlebarPts[0][0], b.handlebarPts[0][1] - 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.handlebarPts[4][0] + 1, b.handlebarPts[4][1]); ctx.lineTo(b.gripFar.x, b.gripFar.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(b.handlebarPts[1][0], b.handlebarPts[1][1] - 2.2); ctx.quadraticCurveTo(b.handlebarPts[2][0], b.handlebarPts[2][1] - 2.4, b.handlebarPts[3][0], b.handlebarPts[3][1] - 2.4); ctx.stroke();
  ctx.restore();
  // 车铃
  ctx.save();
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,225,120,0.3)'; ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 15, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  let bg = ctx.createRadialGradient(b.bell.x - 2, b.bell.y - 2.3, 0.5, b.bell.x, b.bell.y, 6.6);
  bg.addColorStop(0, '#fffbe0'); bg.addColorStop(0.5, '#ffe36c'); bg.addColorStop(1, '#ff8b4e');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(b.bell.x, b.bell.y, 6.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(16,4,46,0.95)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.arc(b.bell.x - 1.9, b.bell.y - 2.2, 1.8, 0, TAU); ctx.fill();
  ctx.restore();
  // 近侧曲柄 + 踏板
  tube(ctx, b.bb, b.pedalNear, 6.2, CHROME, 4.2);
  drawPedal(ctx, b.pedalNear, true);

  // ---- 尾羽 ----
  {
    const tp = tailPath(pose);
    const tg = ctx.createLinearGradient(pose.tail.base.x, pose.tail.base.y - 30, 270, 460);
    tg.addColorStop(0, '#8e7cff'); tg.addColorStop(0.45, '#d07dff'); tg.addColorStop(1, '#ff68cf');
    ctx.fillStyle = tg; ctx.fill(tp);
    ctx.save(); ctx.clip(tp);
    ctx.strokeStyle = 'rgba(32,10,86,0.45)'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(350 - i * 6, 414 + i * 9); ctx.lineTo(280 - i * 2, 406 + i * 15); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(340, 414); ctx.lineTo(290, 396); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(16,4,46,0.96)'; ctx.lineWidth = 2.6; ctx.stroke(tp);
  }
  // ---- 躯干 ----
  {
    const bp = bodyPath(pose);
    // 外发光
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(80,230,255,0.28)'; ctx.lineWidth = 8; ctx.stroke(bp); ctx.restore();
    const bg = ctx.createLinearGradient(pose.body.center.x - 110, pose.body.center.y - 96, pose.body.center.x + 86, pose.body.center.y + 104);
    bg.addColorStop(0, '#f1fdff'); bg.addColorStop(0.22, '#9fdcff'); bg.addColorStop(0.46, '#8e8bff'); bg.addColorStop(0.7, '#c85cff'); bg.addColorStop(0.88, '#ff5fd0'); bg.addColorStop(1, '#ff7a9d');
    ctx.fillStyle = bg; ctx.fill(bp);
    ctx.save(); ctx.clip(bp);
    // 落日反光带
    const band = ctx.createLinearGradient(0, pose.body.center.y + 6, 0, pose.body.center.y + 98);
    band.addColorStop(0, 'rgba(255,228,120,0)'); band.addColorStop(0.22, 'rgba(255,235,130,0.8)');
    band.addColorStop(0.52, 'rgba(255,150,90,0.74)'); band.addColorStop(0.82, 'rgba(255,80,170,0.64)'); band.addColorStop(1, 'rgba(255,80,170,0)');
    ctx.fillStyle = band; ctx.beginPath(); ctx.ellipse(pose.body.center.x - 12, pose.body.center.y + 56, 118, 54, -0.12, 0, TAU); ctx.fill();
    // 扫描线
    ctx.fillStyle = 'rgba(28,8,70,0.2)';
    for (let y = 300; y < 530; y += 6) ctx.fillRect(300, y, 320, 1.4);
    // 羽弧
    ctx.strokeStyle = 'rgba(36,10,86,0.42)'; ctx.lineWidth = 2.1; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(pose.body.center.x + 20 - i * 6, pose.body.center.y + 82 - i * 17, 35 - i * 3, 0.15, 1.5); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(pose.body.center.x + 20 - i * 6, pose.body.center.y + 80 - i * 17, 30 - i * 3, 0.25, 1.35); ctx.stroke(); }
    // 网格纹身（霓虹青）
    ctx.strokeStyle = 'rgba(110,246,255,0.48)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) { const yy = pose.body.center.y + 32 + i * 18; ctx.beginPath(); ctx.moveTo(pose.body.center.x - 88 + i * 9, yy); ctx.quadraticCurveTo(pose.body.center.x - 10, yy + 10, pose.body.center.x + 70, yy - 12); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(pose.body.center.x + 28, 330); ctx.quadraticCurveTo(pose.body.center.x + 14, 400, pose.body.center.x + 54, 480); ctx.stroke();
    // 高光
    let hg = ctx.createRadialGradient(pose.body.center.x - 66, pose.body.center.y - 64, 2, pose.body.center.x - 58, pose.body.center.y - 54, 78);
    hg.addColorStop(0, 'rgba(255,255,255,0.75)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(pose.body.center.x - 58, pose.body.center.y - 55, 68, 38, -0.42, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(16,4,46,0.97)'; ctx.lineWidth = 3.2; ctx.stroke(bp);
    // 内轮廓锐利白边
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.2; ctx.stroke(bp); ctx.restore();
  }
  // ---- 颈 ----
  {
    const npts = pose.neck.points;
    const ng = ctx.createLinearGradient(npts[0].x, npts[0].y, npts[npts.length - 1].x, npts[npts.length - 1].y);
    ng.addColorStop(0, '#b894ff'); ng.addColorStop(0.42, '#e3d7ff'); ng.addColorStop(0.76, '#fbf6ff'); ng.addColorStop(1, '#ffcbee');
    ribbon(ctx, npts, npts.map(p => p.w * 1.92), ng, 'rgba(16,4,46,0.97)', 2.8);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(npts[1].x - npts[1].w * 0.45, npts[1].y); ctx.quadraticCurveTo(npts[3].x - npts[3].w * 0.5, npts[3].y - 2, npts[5].x - npts[5].w * 0.4, npts[5].y - 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(92,50,160,0.34)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(npts[2].x + 8, npts[2].y + 3); ctx.quadraticCurveTo(npts[3].x + 10, npts[3].y + 1, npts[4].x + 8, npts[4].y + 3); ctx.stroke();
  }
  // ---- 头 ----
  {
    const hp = headPath(pose);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(80,230,255,0.24)'; ctx.lineWidth = 8; ctx.stroke(hp); ctx.restore();
    const hg = ctx.createLinearGradient(h.center.x - 70, h.center.y - 50, h.center.x + 80, h.center.y + 120);
    hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.3, '#e5f7ff'); hg.addColorStop(0.58, '#bcbcff'); hg.addColorStop(0.82, '#9c7ef3'); hg.addColorStop(1, '#e480e8');
    ctx.fillStyle = hg; ctx.fill(hp);
    ctx.save(); ctx.clip(hp);
    let sh = ctx.createLinearGradient(h.center.x - 20, h.center.y - 40, h.center.x + 50, h.center.y + 100);
    sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.55, 'rgba(160,150,255,0.25)'); sh.addColorStop(1, 'rgba(255,110,210,0.35)');
    ctx.fillStyle = sh; ctx.fillRect(500, 220, 380, 190);
    ctx.restore();
    ctx.strokeStyle = 'rgba(16,4,46,0.97)'; ctx.lineWidth = 2.9; ctx.stroke(hp);
    // 冠羽
    for (let j = 0; j < 3; j++) {
      const bx = h.crown.x + 2 + j * 2.6, by = h.crown.y + 2 + j * 1.5;
      ctx.strokeStyle = j === 0 ? '#ff8fe6' : (j === 1 ? '#9df5ff' : '#ffe78a'); ctx.lineWidth = 3.4 - j * 0.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx - 20 - j * 5, by - 28 - j * 2, bx - 46 - j * 6, by - 16 + j * 7 + Math.sin(pose.th * 2 + j) * 2.5); ctx.stroke();
    }
    // 喉囊
    const pp = pouchPath(pose);
    ctx.save();
    const pg = ctx.createLinearGradient(h.center.x + 18, h.center.y + 14, h.center.x + 150, h.center.y + 104);
    pg.addColorStop(0, '#ffe98a'); pg.addColorStop(0.4, '#ffae5c'); pg.addColorStop(0.78, '#ff5e9b'); pg.addColorStop(1, '#c84bd8');
    ctx.fillStyle = pg; ctx.fill(pp);
    ctx.save(); ctx.clip(pp);
    const ps = ctx.createLinearGradient(0, h.center.y + 20, 0, h.center.y + 106);
    ps.addColorStop(0, 'rgba(255,255,255,0.38)'); ps.addColorStop(0.5, 'rgba(255,255,255,0)'); ps.addColorStop(1, 'rgba(70,20,110,0.26)');
    ctx.fillStyle = ps; ctx.fillRect(620, 290, 300, 110);
    ctx.strokeStyle = 'rgba(90,30,90,0.3)'; ctx.lineWidth = 1.8;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(682 + i * 14, 316 + i * 5); ctx.quadraticCurveTo(694 + i * 14, 348 + i * 3, 728 + i * 16, 362 + i * 2); ctx.stroke(); }
    ctx.fillStyle = 'rgba(28,8,70,0.13)'; for (let y = 310; y < 390; y += 6) ctx.fillRect(630, y, 240, 1.3);
    ctx.restore();
    ctx.strokeStyle = 'rgba(16,4,46,0.96)'; ctx.lineWidth = 2.7; ctx.lineJoin = 'round'; ctx.stroke(pp);
    ctx.strokeStyle = 'rgba(255,248,210,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(674, 310); ctx.quadraticCurveTo(724, 326, 800, 344); ctx.stroke();
    ctx.restore();
    // 上下喙
    const lb = lowerBillPath(pose);
    const lbg = ctx.createLinearGradient(h.billBase.x, h.billBase.y, h.billTip.x, h.billTip.y);
    lbg.addColorStop(0, '#ffb75a'); lbg.addColorStop(0.6, '#ff6e86'); lbg.addColorStop(1, '#d43cba');
    ctx.fillStyle = lbg; ctx.fill(lb); ctx.strokeStyle = 'rgba(16,4,46,0.95)'; ctx.lineWidth = 2.2; ctx.stroke(lb);
    const ub = upperBillPath(pose);
    const ubg = ctx.createLinearGradient(h.billBase.x, h.billBase.y, h.billTip.x, h.billTip.y);
    ubg.addColorStop(0, '#fffbd0'); ubg.addColorStop(0.3, '#ffe36e'); ubg.addColorStop(0.66, '#ffa25a'); ubg.addColorStop(1, '#ff4eaa');
    ctx.fillStyle = ubg; ctx.fill(ub);
    ctx.save(); ctx.clip(ub);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.moveTo(660, 272); ctx.quadraticCurveTo(744, 280, 846, 316); ctx.lineTo(842, 322); ctx.quadraticCurveTo(744, 289, 660, 281); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(16,4,46,0.96)'; ctx.lineWidth = 2.7; ctx.lineJoin = 'round'; ctx.stroke(ub);
    ctx.strokeStyle = 'rgba(255,255,255,0.58)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(h.billBase.x + 5, h.billBase.y - 12); ctx.quadraticCurveTo(h.billBase.x + 94, h.billBase.y - 4, h.billTip.x - 14, h.billTip.y - 11); ctx.stroke();
    ctx.strokeStyle = 'rgba(86,30,100,0.5)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(h.billBase.x + 6, h.billBase.y - 2); ctx.quadraticCurveTo(h.billBase.x + 104, h.billBase.y + 12, h.billTip.x - 8, h.billTip.y + 0); ctx.stroke();
    // 鼻孔
    ctx.fillStyle = 'rgba(56,24,96,0.62)'; ctx.beginPath(); ctx.ellipse(h.billBase.x + 28, h.billBase.y - 10, 5.2, 1.8, 0.22, 0, TAU); ctx.fill();
    // 眼睛
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const eg = ctx.createRadialGradient(h.eye.x, h.eye.y, 1, h.eye.x, h.eye.y, 22);
    eg.addColorStop(0, 'rgba(255,240,150,0.75)'); eg.addColorStop(0.5, 'rgba(255,170,90,0.25)'); eg.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, 22, 0, TAU); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#fff9e0'; ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, h.eyeR + 2.6, 0, TAU); ctx.fill();
    const ig = ctx.createRadialGradient(h.eye.x - 1.6, h.eye.y - 1.6, 0.5, h.eye.x, h.eye.y, h.eyeR);
    ig.addColorStop(0, '#fffcd8'); ig.addColorStop(0.45, '#ffd950'); ig.addColorStop(0.82, '#ff7a5e'); ig.addColorStop(1, '#c3339e');
    ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(h.eye.x, h.eye.y, h.eyeR, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(16,4,46,0.9)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#1b0a3e'; ctx.beginPath(); ctx.arc(h.eye.x + 1.3, h.eye.y + 0.4, h.pupilR, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(h.eye.x - 0.8, h.eye.y - 1.4, 1.25, 0, TAU); ctx.fill();
    // 上眼睑（酷酷的半垂眼）
    ctx.strokeStyle = 'rgba(16,4,46,0.85)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(h.eye.x - 8.5, h.eye.y - 2.4); ctx.quadraticCurveTo(h.eye.x, h.eye.y - 8.2, h.eye.x + 9.5, h.eye.y - 4.5); ctx.stroke();
  }
  // ---- 近侧腿 ----
  drawLegVapor(ctx, pose, 'near');
  // ---- 近侧翼 + 飞羽 ----
  {
    for (const f of w.feathers) {
      const fp = featherPath(f);
      const fg = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]);
      fg.addColorStop(0, '#effeff'); fg.addColorStop(0.34, '#a4d6ff'); fg.addColorStop(0.68, '#a787ff'); fg.addColorStop(1, '#ff63d0');
      ctx.save(); ctx.shadowColor = 'rgba(255,90,225,0.45)'; ctx.shadowBlur = 8;
      ctx.fillStyle = fg; ctx.fill(fp); ctx.restore();
      ctx.strokeStyle = 'rgba(16,4,46,0.95)'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke(fp);
      ctx.save(); ctx.clip(fp);
      let sh = ctx.createLinearGradient(f.root[0], f.root[1], f.tip[0], f.tip[1]);
      sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.55, 'rgba(255,255,255,0.1)'); sh.addColorStop(1, 'rgba(35,8,90,0.36)');
      ctx.fillStyle = sh; ctx.fill(fp);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(f.root[0], f.root[1]); ctx.quadraticCurveTo(f.ctrlTop[0], f.ctrlTop[1], f.tip[0], f.tip[1]); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,242,255,0.85)'; ctx.beginPath(); ctx.arc(f.tip[0], f.tip[1], 2.1, 0, TAU); ctx.fill();
    }
    const wp = wingPath(pose, 'near');
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(90,232,255,0.25)'; ctx.lineWidth = 8; ctx.stroke(wp); ctx.restore();
    const wg = ctx.createLinearGradient(w.shoulder.x + 20, w.shoulder.y - 20, w.grip.x + 10, w.grip.y + 36);
    wg.addColorStop(0, '#f5feff'); wg.addColorStop(0.32, '#bcdcff'); wg.addColorStop(0.62, '#a68eff'); wg.addColorStop(0.86, '#e375f4'); wg.addColorStop(1, '#ff6bd2');
    ctx.fillStyle = wg; ctx.fill(wp);
    ctx.save(); ctx.clip(wp);
    // 覆羽弧
    ctx.strokeStyle = 'rgba(34,10,86,0.4)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(w.elbow.x + 2 + i * 8, w.elbow.y + 10 + i * 6, 16, 0.2, 1.35); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(w.shoulder.x + 4 + i * 9, w.shoulder.y - 6 + i * 6); ctx.quadraticCurveTo(w.elbow.x + 10 + i * 6, w.elbow.y - 14 + i * 4, w.wrist.x + 2, w.wrist.y - 30 + i * 6); ctx.stroke(); }
    // 反光带
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(w.shoulder.x + 36 + i * 22, w.shoulder.y - 12); ctx.lineTo(w.shoulder.x + 44 + i * 22, w.shoulder.y - 12); ctx.lineTo(w.grip.x - 6 + i * 4, w.grip.y + 22); ctx.lineTo(w.grip.x - 12 + i * 4, w.grip.y + 22); ctx.closePath(); ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = 'rgba(16,4,46,0.96)'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke(wp);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(w.shoulder.x + 2, w.shoulder.y - 13); ctx.quadraticCurveTo(w.elbow.x + 6, w.elbow.y - 15, w.wrist.x - 4, w.wrist.y - 12); ctx.stroke();
    // 手套
    ctx.fillStyle = 'rgba(16,4,46,0.96)'; ctx.beginPath(); ctx.arc(w.grip.x + 1, w.grip.y + 3, 10.5, 0, TAU); ctx.fill();
    const gg = ctx.createLinearGradient(w.grip.x - 8, w.grip.y - 4, w.grip.x + 8, w.grip.y + 12);
    gg.addColorStop(0, '#fff29a'); gg.addColorStop(0.5, '#ff9d77'); gg.addColorStop(1, '#ff58c6');
    ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(w.grip.x + 1, w.grip.y + 3, 8.2, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(w.grip.x - 1.4, w.grip.y + 0.6, 2.2, 0, TAU); ctx.fill();
  }
  // ---- 星芒 ----
  const sp = [
    [pose.body.center.x - 64, pose.body.center.y - 62, 14, '#e8fdff', 0.3],
    [pose.wheels.front.hub.x - 44, pose.wheels.front.hub.y - 62, 9, '#fff1ff', 1.6],
    [h.billTip.x - 36, h.billTip.y - 34, 8.5, '#fff6c7', 2.7],
    [pose.wheels.rear.hub.x + 38, pose.wheels.rear.hub.y - 64, 7.5, '#c9fbff', 4.2],
    [pose.tail.base.x - 12, pose.tail.base.y - 46, 7, '#ffe6ff', 5.0],
    [pose.body.center.x + 56, pose.body.center.y - 40, 6, '#d8faff', 3.4],
  ];
  for (const [x, y, r, col, ph] of sp) {
    const a = 0.45 + 0.5 * Math.sin(tA * 3.2 + ph);
    sparkle(ctx, x, y, r * (0.7 + 0.4 * a), col, 0.35 + 0.55 * Math.max(0, a));
  }
  ctx.restore();
}

// ============================================================
// 标题卡 / VHS OSD / 跳针故障叠加
// ============================================================
function drawTitle(ctx) {
  const x = 36, y = 22, w = 482, h = 168;
  ctx.save();
  // 斜切角面板
  ctx.beginPath();
  ctx.moveTo(x + 16, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - 18); ctx.lineTo(x + w - 18, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + 16); ctx.closePath();
  const pg = ctx.createLinearGradient(x, y, x + w, y + h);
  pg.addColorStop(0, 'rgba(18,6,56,0.88)'); pg.addColorStop(0.6, 'rgba(42,9,82,0.72)'); pg.addColorStop(1, 'rgba(12,8,48,0.86)');
  ctx.fillStyle = pg; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.035)'; for (let yy = y; yy < y + h; yy += 4) ctx.fillRect(x, yy, w, 1);
  ctx.restore();
  const border = ctx.createLinearGradient(x, y, x + w, y + h);
  border.addColorStop(0, '#3ef4ff'); border.addColorStop(0.5, '#ff56d2'); border.addColorStop(1, '#ffe37a');
  ctx.strokeStyle = border; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
  // 底部霓虹条
  ctx.fillStyle = border; ctx.fillRect(x + 16, y + h - 5, w - 34, 2.2);

  // 中文大标题（色差偏移）
  const tx = x + 26, ty = y + 76;
  const fg = ctx.createLinearGradient(tx, ty - 60, tx + 230, ty + 6);
  fg.addColorStop(0, '#ffffff'); fg.addColorStop(0.55, '#ffe8fb'); fg.addColorStop(1, '#bdf9ff');
  const off = 3;
  drawText(ctx, '蒸汽波', tx - off, ty, { size: 68, weight: '900', family: 'hei', color: 'rgba(44,244,255,0.82)', letterSpacing: 2 });
  drawText(ctx, '蒸汽波', tx + off, ty, { size: 68, weight: '900', family: 'hei', color: 'rgba(255,54,206,0.82)', letterSpacing: 2 });
  drawText(ctx, '蒸汽波', tx, ty, { size: 68, weight: '900', family: 'hei', color: fg, letterSpacing: 2 });
  // 英文名
  drawText(ctx, 'V A P O R W A V E', tx + 2, ty + 43, { size: 23, weight: '700', family: 'latinDisplay', color: '#ffe36e', letterSpacing: 1.2 });
  drawText(ctx, 'V A P O R W A V E', tx, ty + 41, { size: 23, weight: '700', family: 'latinDisplay', color: '#fff3a8', letterSpacing: 1.2 });
  // 年代
  drawText(ctx, '2010 年代  ·  霓虹黄昏 / NEON SUNSET', tx + 1, ty + 68, { size: 18.5, weight: '600', family: 'hei', color: '#a8f7ff', letterSpacing: 0.8 });

  // 面板右侧迷你落日徽标
  const ex = x + w - 68, ey = y + 82, er = 34;
  ctx.save();
  const eg = ctx.createLinearGradient(0, ey - er, 0, ey + er);
  eg.addColorStop(0, '#fff9a8'); eg.addColorStop(0.45, '#ffae5e'); eg.addColorStop(1, '#ff4fb0');
  ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(ex, ey, er, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(18,6,56,0.95)'; ctx.lineWidth = 3.2;
  for (let i = 0; i < 4; i++) { const yy = ey + 5 + i * 6.4; ctx.beginPath(); ctx.moveTo(ex - er, yy); ctx.lineTo(ex + er, yy); ctx.stroke(); }
  ctx.strokeStyle = '#3ef4ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ex, ey, er + 4, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,90,225,0.7)'; ctx.lineWidth = 1.2;
  for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(ex + i * 7, ey + er + 6); ctx.lineTo(ex + i * 20, ey + er + 28); ctx.stroke(); }
  ctx.restore();
  // 顶部小标签
  drawText(ctx, 'SIDE A — 19 / 21', x + w - 18, y + 27, { size: 13, weight: '700', family: 'mono', color: '#ffd5f3', align: 'right', letterSpacing: 1.4 });
  ctx.restore();
}

function drawOSD(ctx, local, inLoop, loopIdx, tA, start) {
  ctx.save();
  const x = 1354;
  const flip = inLoop && (loopIdx % 2 === 0);
  const mainOsd = inLoop ? '◀◀ REW' : 'PLAY ▶';
  drawText(ctx, mainOsd, x - 1.8, 64, { size: 30, weight: '700', family: 'mono', color: 'rgba(60,244,255,0.65)', align: 'right', letterSpacing: 2 });
  drawText(ctx, mainOsd, x + 1.8, 64, { size: 30, weight: '700', family: 'mono', color: 'rgba(255,70,210,0.6)', align: 'right', letterSpacing: 2 });
  drawText(ctx, mainOsd, x, 64, { size: 30, weight: '700', family: 'mono', color: flip ? '#ffe36e' : '#f5f8ff', align: 'right', letterSpacing: 2, shadowColor: inLoop ? '#ff52cf' : '#3bf0ff', shadowBlur: 13 });
  drawText(ctx, 'CH 19 · VAPORWAVE.TV', x, 92, { size: 15, weight: '600', family: 'mono', color: '#c3f7ff', align: 'right', letterSpacing: 1.4 });
  const sec = Math.max(0, Math.min(5, Math.floor((((tA - start) % 6) + 6) % 6)));
  drawText(ctx, 'SP  00:0' + sec + ':00', x, 118, { size: 20, weight: '700', family: 'mono', color: '#ffffff', align: 'right', letterSpacing: 1.2, shadowColor: 'rgba(0,0,0,0.7)', shadowBlur: 4 });
  drawText(ctx, 'TRACKING · AUTO', x, 140, { size: 12.5, weight: '600', family: 'mono', color: inLoop ? '#ffe36e' : 'rgba(195,247,255,0.62)', align: 'right', letterSpacing: 1.6 });

  // 底部角落的小字
  drawText(ctx, 'VHS  ·  2010s  ·  录 像 带', VX + 44, 962, { size: 15, weight: '600', family: 'mono', color: 'rgba(212,244,255,0.72)', letterSpacing: 1.6 });
  drawText(ctx, '「 世界很吵，磁带很慢。 」', VX + 44, 938, { size: 16, weight: '500', family: 'hei', color: 'rgba(255,214,246,0.72)', letterSpacing: 1.2 });
  ctx.restore();
}

function drawTapeFx(ctx, local, loopIdx, inLoop, glitch, start) {
  const noise = buildNoise();
  ctx.save();
  // 持续细颗粒
  const pat = ctx.createPattern(noise, 'repeat');
  ctx.globalAlpha = 0.09; ctx.fillStyle = pat;
  const shift = Math.floor(local * 30 + start * 30) % 160;
  ctx.translate(shift, shift % 97); ctx.fillRect(VX - 170, -170, VW + 340, VH + 340);
  ctx.restore();

  if (glitch <= 0.01) return;
  ctx.save();
  const seed = 9100 + loopIdx * 53 + Math.floor(local * 30);
  const rnd = seededRandom(seed);
  // 彩色切片条
  for (let i = 0; i < 7; i++) {
    const yy = 170 + rnd() * 700, hh = 2 + rnd() * 15;
    ctx.fillStyle = i % 2 ? 'rgba(255,74,220,' + (0.10 + 0.12 * glitch).toFixed(3) + ')' : 'rgba(80,246,255,' + (0.08 + 0.10 * glitch).toFixed(3) + ')';
    ctx.fillRect(VX, yy, VW, hh);
  }
  // 跟踪噪声带
  const by = 754 + rnd() * 90;
  ctx.save(); ctx.globalAlpha = 0.55 * glitch;
  const p2 = ctx.createPattern(noise, 'repeat');
  ctx.fillStyle = p2; ctx.translate(Math.floor(rnd() * 160), 0); ctx.fillRect(VX, by, VW + 160, 24);
  ctx.restore();
  ctx.fillStyle = 'rgba(235,253,255,' + (0.3 * glitch).toFixed(3) + ')'; ctx.fillRect(VX, by, VW, 1.3);
  ctx.fillStyle = 'rgba(255,90,225,' + (0.25 * glitch).toFixed(3) + ')'; ctx.fillRect(VX, by + 24, VW, 1.3);
  // 角落 "跳针" 小标
  if (inLoop) {
    const lx = 500, ly = 214;
    ctx.save();
    ctx.fillStyle = 'rgba(16,6,50,0.78)'; ctx.beginPath(); roundRectPath(ctx, lx - 150, ly - 25, 300, 42, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,227,110,0.9)'; ctx.lineWidth = 1.8; ctx.stroke();
    drawText(ctx, '磁 带 跳 针  ·  LOOP ' + (loopIdx + 1) + '/4', lx, ly + 4, { size: 20, weight: '700', family: 'hei', color: '#ffe36e', align: 'center', letterSpacing: 1.4 });
    ctx.restore();
  }
  ctx.restore();
}

// ============================================================
// 主渲染
// ============================================================
function draw(ctx, t, env) {
  const start = env.seg && Number.isFinite(env.seg.start) ? env.seg.start : S19_START;
  const local = Number.isFinite(env.local) ? env.local : t - start;
  const loopA = CUES.vaporwaveLoop - start, loopB = CUES.vaporwaveLoopEnd - start, loopLen = 0.25;
  const inLoop = !env.seam && local >= loopA - 1e-7 && local < loopB - 1e-7;
  const loopIdx = inLoop ? Math.max(0, Math.min(3, Math.floor((local - loopA) / loopLen + 1e-6))) : 3;
  const tLag = inLoop ? start + loopA + (((local - loopA) % loopLen) + loopLen) % loopLen : t;
  const pose = computePose(tLag);

  // 故障强度：跳针期间为 1；开始前一瞬与结束瞬间快速衰减
  let glitch = 0;
  if (inLoop) glitch = 1;
  else if (!env.seam) {
    if (local >= loopA - 0.08 && local < loopA) glitch = (local - (loopA - 0.08)) / 0.08 * 0.55;
    if (local >= loopB && local < loopB + 0.14) glitch = 1 - (local - loopB) / 0.14;
  }

  ctx.save();
  ctx.lineJoin = 'round';

  const dx = Number.isFinite(env.scrollDx) ? env.scrollDx : 0;
  // 1 独立远景层：星空 / 落日光晕 / 横条落日 / 线框山脉（0.40× 慢速视差）
  ctx.save(); ctx.translate(-dx * (1 - FAR_F), 0); ctx.drawImage(getFarSky(), FAR_L, 0); ctx.restore();
  // 2 地面底色 / 地平线光带 / 两侧暗角（1.0× 世界坐标）
  ctx.drawImage(getGround(), VX, 0);
  // 落日倒影与落日同系数慢移（0.40×），画在 1.0× 透视网格之下
  ctx.save(); ctx.translate(-dx * (1 - FAR_F), 0); ctx.drawImage(getSunReflection(), VX, HORIZON); ctx.restore();
  // 3 透视网格地面 / 悬浮棋盘格 / 棕榈 / 胸像 / 主角 / 标题：均保持 1.0× 世界坐标
  drawGrid(ctx, tLag);
  // 4 悬浮棋盘格 / 线框体
  drawFloaters(ctx, tLag);
  // 5 棕榈 + 雕像
  drawPalms(ctx, tLag);
  drawStatue(ctx, tLag);
  // 6 主体
  drawVaporRig(ctx, pose, tLag);
  // 7 故障条 + 颗粒
  drawTapeFx(ctx, local, loopIdx, inLoop, glitch, start);
  // 8 扫描线 + 暗角
  const ov = buildOverlay();
  ctx.drawImage(ov, VX, 0);
  // 9 标题 / OSD
  drawTitle(ctx);
  drawOSD(ctx, local, inLoop, loopIdx, tLag, start);
  ctx.restore();
}

export default {
  id: 's19_vaporwave',
  render(ctx, t, env) { draw(ctx, t, env || {}); },
};
