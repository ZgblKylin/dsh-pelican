/**
 * 版块 9 · 八大山人写意：以共享 pose 几何现场写出的水墨鹈鹕与单车。
 * 焦墨、浓墨、淡墨与飞白全部由关节/轮廓点生成；尾羽三记飞白直接取自 pose.pelican.tailFeathers。
 * 时代小梗：微微抬头、翻出八大山人式的孤傲白眼，白眼印与竖题随头部同步。
 */

import {
  TAU, clamp, lerp, smoothstep, seededRandom, sampleCatmullRom, sampleArc,
} from '../kit/index.js';
import { strokeInk, strokeDryBrush } from '../kit/index.js';
import {
  BADA, brushStroke, inkWash, inkDot, inkEllipse, quadPts, arcPts, sealStamp, brushText, mixPt,
} from './bada-ink.js';

/** 白眼 / 侧头的时间权重：local 0 与 6 必须精确归零以保持过框接缝。 */
export function badaRoll(local, gag) {
  const start = gag && Number.isFinite(gag.start) ? gag.start : 2.6;
  const end = gag && Number.isFinite(gag.end) ? gag.end : 3.8;
  const rise = smoothstep(start - 0.6, start + 0.3, local);
  const fall = 1 - smoothstep(end + 0.55, end + 1.5, local);
  return clamp(rise * fall, 0, 1);
}

function headTransform(pivot, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return (p) => ({
    x: pivot.x + (p.x - pivot.x) * c - (p.y - pivot.y) * s,
    y: pivot.y + (p.x - pivot.x) * s + (p.y - pivot.y) * c,
  });
}

function fillEllipse(ctx, cx, cy, rx, ry, rot, fillStyle, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = (typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1) * alpha;
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, rot || 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function tube(ctx, a, b, width, seed, alpha = 0.92, color = BADA.inkDeep) {
  brushStroke(ctx, [a, b], {
    width, profile: [0.78, 1.04, 0.98, 0.7], color, alpha,
    jitter: 1.0, wobble: 0.09, wobbleFreq: 0.9, seed, smooth: false, step: 3.2, wobblePhase: 0,
  });
}

/* ------------------------------ 车轮 ------------------------------ */

function drawWheel(ctx, wheel, seedBase, front) {
  const c = wheel.center;
  const R = wheel.radius;
  const gapStart = wheel.angle + (front ? 0.65 : -0.35);
  // 主墨圈：一笔绕行、留一点起收笔的搭接
  const ring = arcPts(c.x, c.y, R, gapStart, gapStart + TAU * 0.966, 44);
  brushStroke(ctx, ring, {
    width: 14.5, profile: [0.56, 0.96, 1.04, 0.82, 0.42], color: BADA.inkDeep, alpha: 0.93,
    jitter: 1.7, wobble: 0.09, wobbleFreq: 0.9, seed: seedBase + 1, smooth: false, step: 4.2,
  });
  // 干笔补一道内圈飞白，像一笔未蘸满的焦墨
  const inner = arcPts(c.x, c.y, R - 11.5, gapStart + 2.3, gapStart + 2.3 + TAU * 0.55, 20);
  strokeDryBrush(ctx, inner, {
    seed: seedBase + 2, width: 7.4, color: BADA.inkMid, alpha: 0.5, bristles: 6, gap: 0.5,
    baseAlpha: 0.07, minWidth: 0.12, taperIn: 0.12, taperOut: 0.45, jitter: 1.2,
  });
  // 辐条：按轮相实转的 16 根细墨线
  const spokeCount = 16;
  for (let i = 0; i < spokeCount; i += 1) {
    const a = wheel.angle + (i * TAU) / spokeCount;
    const odd = i % 2 === 1;
    const r0 = 15;
    const r1 = 99.5;
    const p0 = { x: c.x + Math.cos(a) * r0, y: c.y + Math.sin(a) * r0 };
    const p1 = { x: c.x + Math.cos(a) * r1, y: c.y + Math.sin(a) * r1 };
    brushStroke(ctx, [p0, p1], {
      width: odd ? 1.7 : 2.7, profile: [0.5, 1, 0.85, 0.35], color: odd ? BADA.inkMid : BADA.inkDeep,
      alpha: odd ? 0.42 : 0.62, jitter: 0.5, seed: seedBase + 20 + i, smooth: false, step: 4,
    });
  }
  // 花鼓一圈 + 墨点
  const hub = arcPts(c.x, c.y, 14, 0, TAU * 0.93, 18);
  brushStroke(ctx, hub, { width: 5.4, profile: [0.55, 1, 0.9, 0.45], color: BADA.inkDeep, alpha: 0.88, jitter: 0.8, seed: seedBase + 5, smooth: false, step: 3 });
  inkDot(ctx, c.x, c.y, 5.2, { color: BADA.inkDeep, alpha: 0.95 });
  // 气门嘴的小墨点
  const va = wheel.angle + 0.72;
  inkDot(ctx, c.x + Math.cos(va) * (R - 12.5), c.y + Math.sin(va) * (R - 12.5), 2.6, { color: BADA.inkDeep, alpha: 0.8 });
}

/* ------------------------------ 车架 ------------------------------ */

function drawBikeInk(ctx, pose, wheelSpin) {
  const bike = pose.bike;
  const f = bike.frame;
  // 链条：两段极浅的细线
  const chain = bike.chain;
  brushStroke(ctx, [chain.top.a, chain.top.b], { width: 2.6, profile: [0.6, 1, 0.9, 0.5], color: BADA.inkMid, alpha: 0.5, jitter: 0.6, seed: 301, smooth: false, step: 5 });
  brushStroke(ctx, [chain.bottom.a, chain.bottom.b], { width: 2.6, profile: [0.5, 0.9, 1, 0.6], color: BADA.inkMid, alpha: 0.45, jitter: 0.6, seed: 302, smooth: false, step: 5 });

  // 后下叉 / 后上叉（细）
  tube(ctx, f.chainStay.front, f.chainStay.rear, 5.6, 311, 0.8);
  tube(ctx, f.seatStay.front, f.seatStay.rear, 5.2, 312, 0.78);

  // 车架主三角：顿挫有力
  tube(ctx, f.seatCluster, f.topTubeFront, 9.2, 313, 0.93);
  tube(ctx, f.bb, f.downTubeFront, 10.4, 314, 0.94);
  tube(ctx, f.seatCluster, f.bb, 8.6, 315, 0.9);
  tube(ctx, f.headTop, f.headBottom, 9.4, 316, 0.92);

  // 座管 + 座垫
  tube(ctx, f.seatCluster, f.seatPostTop, 7.2, 317, 0.88);
  inkWash(ctx, bike.saddle.outline, { fill: 'rgba(25,22,19,0.92)', smooth: true, perSegment: 7 });
  brushStroke(ctx, bike.saddle.outline.slice(0, 7), { width: 6.5, profile: [0.4, 0.9, 1, 0.65, 0.25], color: BADA.inkDeep, alpha: 0.8, jitter: 1.2, seed: 318 });

  // 前叉：用 pose 的三次贝塞尔采样点
  brushStroke(ctx, f.fork.points, {
    width: 8.4, profile: [1.0, 0.9, 0.8, 0.42], color: BADA.inkDeep, alpha: 0.9,
    jitter: 1.1, wobble: 0.1, wobbleFreq: 0.8, seed: 319, perSegment: 3, smooth: true, step: 3.4,
  });

  // 把立与车把
  tube(ctx, f.steerTop, f.stemClamp, 7.4, 320, 0.9);
  brushStroke(ctx, bike.handlebar.points, {
    width: 8.6, profile: [0.72, 1.05, 0.9, 0.62, 0.34], color: BADA.inkDeep, alpha: 0.92,
    jitter: 1.1, wobble: 0.08, seed: 321, perSegment: 6, smooth: true, step: 3.2,
  });
  // 车铃小黑点
  inkDot(ctx, bike.handlebar.bell.x, bike.handlebar.bell.y, 3.4, { color: BADA.inkDeep, alpha: 0.9 });

  // 牙盘：干湿两圈
  const bb = f.bb;
  const ring = arcPts(bb.x, bb.y, 27, wheelSpin + 0.4, wheelSpin + 0.4 + TAU * 0.97, 26);
  brushStroke(ctx, ring, { width: 6.4, profile: [0.5, 0.95, 1.05, 0.6], color: BADA.inkDeep, alpha: 0.9, jitter: 1.2, seed: 330, smooth: false, step: 3.2 });
  for (let i = 0; i < 12; i += 1) {
    const a = wheelSpin + (i * TAU) / 12;
    const p0 = { x: bb.x + Math.cos(a) * 25, y: bb.y + Math.sin(a) * 25 };
    const p1 = { x: bb.x + Math.cos(a) * 35.5, y: bb.y + Math.sin(a) * 35.5 };
    brushStroke(ctx, [p0, p1], { width: 3.4, profile: [0.7, 1, 0.5], color: BADA.inkDeep, alpha: 0.72, jitter: 0.4, seed: 331 + i, smooth: false, step: 3 });
  }
  // 远侧曲柄（淡）
  brushStroke(ctx, [f.bb, bike.crank.far.center], { width: 6.4, profile: [0.8, 1, 0.85, 0.6], color: BADA.inkMid, alpha: 0.55, jitter: 0.8, seed: 340, smooth: false, step: 3 });
  brushStroke(ctx, [bike.crank.far.pedal.left, bike.crank.far.pedal.right], { width: 6, profile: [0.7, 1, 0.7], color: BADA.inkMid, alpha: 0.55, jitter: 0.7, seed: 341, smooth: false, step: 4 });
  // 近侧曲柄与踏板
  brushStroke(ctx, [f.bb, bike.crank.near.center], { width: 7.4, profile: [0.8, 1.05, 0.85, 0.62], color: BADA.inkDeep, alpha: 0.9, jitter: 0.8, seed: 342, smooth: false, step: 3 });
  brushStroke(ctx, [bike.crank.near.pedal.left, bike.crank.near.pedal.right], { width: 8.4, profile: [0.65, 1.05, 0.72], color: BADA.inkDeep, alpha: 0.93, jitter: 0.9, seed: 343, smooth: false, step: 4 });
  inkDot(ctx, bb.x, bb.y, 4.6, { color: BADA.inkDeep, alpha: 0.95 });
}

/* ------------------------------ 鹈鹕 ------------------------------ */

/** 一记飞白笔：先以浓墨写出羽形，再沿笔锋方向留出断续的纸色刷毛痕，根浓梢散。 */
function flyingFeather(ctx, pts, width, seed) {
  const geom = brushStroke(ctx, pts, {
    width, profile: [0.46, 0.94, 1.0, 0.74, 0.44, 0.14], color: BADA.inkDeep, alpha: 0.92,
    jitter: 2.0, wobble: 0.17, wobbleFreq: 1.1, seed, smooth: false, step: 3.2,
  });
  if (!geom) return;
  const { centerline, normals, arc, total, widths } = geom;
  const m = centerline.length;
  if (m < 4 || total <= 0) return;
  const rng = seededRandom(seed + 131);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(245,239,225,0.88)';
  const streaks = 6;
  for (let s = 0; s < streaks; s += 1) {
    const lateral = -0.68 + (s / (streaks - 1)) * 1.36 + (rng() - 0.5) * 0.1;
    let u = 0.12 + rng() * 0.15;
    const endU = 0.84 + rng() * 0.14;
    while (u < endU) {
      const u1 = Math.min(endU, u + 0.1 + rng() * 0.26);
      ctx.lineWidth = 1.1 + rng() * 2.5;
      ctx.globalAlpha = 0.44 + rng() * 0.44;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < m; i += 1) {
        const uu = arc[i] / total;
        if (uu < u || uu > u1) continue;
        const px = centerline[i].x + normals[i].x * widths[i] * 0.5 * lateral;
        const py = centerline[i].y + normals[i].y * widths[i] * 0.5 * lateral;
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
      if (started) ctx.stroke();
      u = u1 + 0.035 + rng() * 0.07;
    }
  }
  ctx.restore();
  // 根部压一笔焦墨，梢部再收一个干笔尖
  brushStroke(ctx, pts.slice(0, Math.ceil(pts.length * 0.36)), {
    width: width * 0.5, profile: [0.42, 1, 0.84, 0.22], color: BADA.inkDeep, alpha: 0.82,
    jitter: 1.4, wobble: 0.1, seed: seed + 3, smooth: false, step: 3.4,
  });
}

function drawTailFeathers(ctx, pose) {
  const tf = pose.pelican.tailFeathers;
  // 两笔淡墨衬羽（第 2、4 根）
  for (const k of [1, 3]) {
    const f = tf[k];
    const pts = quadPts(f.base, f.control, f.tip, 10, 1.12);
    brushStroke(ctx, pts, {
      width: 18, profile: [0.55, 1, 0.78, 0.12], color: BADA.inkMid, alpha: 0.38,
      jitter: 1.5, wobble: 0.12, seed: 400 + k, smooth: false, step: 4,
    });
  }
  // 三记飞白：严格由 pose.tailFeathers[0,2,4] 生成
  const picks = [0, 2, 4];
  for (let j = 0; j < picks.length; j += 1) {
    const f = tf[picks[j]];
    const pts = quadPts(f.base, f.control, f.tip, 15, 1.38);
    flyingFeather(ctx, pts, f.width * 1.64 + (j === 1 ? 8 : 0), 420 + j * 7);
  }
}

function drawFarWing(ctx, pose) {
  const w = pose.pelican.wings.far;
  inkWash(ctx, w.covertsOutline, { fill: 'rgba(58,52,45,0.4)', smooth: true, perSegment: 8 });
  for (let i = 0; i < w.primaries.length; i += 1) {
    const f = w.primaries[i];
    const pts = quadPts(f.base, f.control, f.tip, 9, 1.12);
    brushStroke(ctx, pts, {
      width: 13.5, profile: [0.5, 1, 0.72, 0.1], color: BADA.inkMid, alpha: 0.52,
      jitter: 1.2, wobble: 0.08, seed: 470 + i, smooth: false, step: 4,
    });
  }
}

function drawTorso(ctx, pose) {
  const t = pose.pelican.torso;
  const grad = ctx.createLinearGradient(t.center.x - 70, t.center.y - 80, t.center.x + 60, t.center.y + 90);
  grad.addColorStop(0, 'rgba(78,71,62,0.72)');
  grad.addColorStop(0.42, 'rgba(43,39,33,0.9)');
  grad.addColorStop(1, 'rgba(19,17,15,0.96)');
  inkWash(ctx, t.outline, { fill: grad, smooth: true, perSegment: 10 });

  // 背脊重墨：从胸到臀
  brushStroke(ctx, t.outline.slice(14).concat(t.outline.slice(0, 7)), {
    width: 13.5, profile: [0.25, 0.7, 0.95, 1, 0.72, 0.3], color: BADA.inkDeep, alpha: 0.85,
    jitter: 2.1, wobble: 0.1, wobbleFreq: 1.2, seed: 501, perSegment: 8, smooth: true, step: 4,
  });
  // 腹底一笔干笔
  strokeDryBrush(ctx, t.outline.slice(7, 13), {
    seed: 502, width: 10, color: BADA.inkDeep, alpha: 0.62, bristles: 7, gap: 0.44,
    baseAlpha: 0.08, jitter: 1.4, taperIn: 0.18, taperOut: 0.3, minWidth: 0.15,
  });
  // 留白：背部几笔淡色羽光
  const u = { x: Math.cos(t.angle), y: Math.sin(t.angle) };
  const v = { x: -Math.sin(t.angle), y: Math.cos(t.angle) };
  for (let i = 0; i < 3; i += 1) {
    const bx = t.center.x + u.x * (-52 + i * 34) + v.x * (-22 + i * 6);
    const by = t.center.y + u.y * (-52 + i * 34) + v.y * (-22 + i * 6);
    strokeDryBrush(ctx, [
      { x: bx - 18, y: by + 2 }, { x: bx - 2, y: by - 5 }, { x: bx + 16, y: by - 3 },
    ], {
      seed: 510 + i, width: 5.6, color: 'rgba(238,229,210,0.6)', alpha: 0.5, bristles: 5, gap: 0.42,
      baseAlpha: 0.05, minWidth: 0.2, taperIn: 0.3, taperOut: 0.3,
    });
  }
  // 羽纹小笔：背侧几组短弧
  for (let i = 0; i < 5; i += 1) {
    const px = t.center.x + u.x * (-64 + i * 26) + v.x * (2 + (i % 2) * 13);
    const py = t.center.y + u.y * (-64 + i * 26) + v.y * (2 + (i % 2) * 13);
    brushStroke(ctx, [
      { x: px - 8, y: py - 2 }, { x: px, y: py + 3 }, { x: px + 9, y: py - 1 },
    ], {
      width: 3.4, profile: [0.25, 0.9, 0.5, 0.12], color: 'rgba(16,14,12,0.72)', alpha: 0.62,
      jitter: 0.6, seed: 520 + i, smooth: true, perSegment: 5, step: 3,
    });
  }
}

function drawNeck(ctx, pose) {
  const n = pose.pelican.neck;
  const grad = ctx.createLinearGradient(n.base.x - 20, n.base.y, n.head.x + 12, n.head.y);
  grad.addColorStop(0, 'rgba(44,40,34,0.9)');
  grad.addColorStop(0.6, 'rgba(33,30,26,0.93)');
  grad.addColorStop(1, 'rgba(20,18,15,0.96)');
  inkWash(ctx, n.outline, { fill: grad, smooth: true, perSegment: 6 });
  // 颈侧一线重墨，起于肩止于颌下
  const left = n.left.slice(1, 16);
  brushStroke(ctx, left, {
    width: 7.5, profile: [0.3, 0.9, 1, 0.62, 0.22], color: BADA.inkDeep, alpha: 0.72,
    jitter: 1.3, wobble: 0.1, seed: 540, smooth: true, perSegment: 5, step: 4,
  });
  // 颈中几粒碎羽点
  for (const k of [4, 7, 10, 13]) {
    const p = n.points[k];
    inkDot(ctx, p.x - 2, p.y + 1, 2.2, { color: 'rgba(232,222,202,0.55)', alpha: 0.5 });
  }
}

function drawNearWing(ctx, pose) {
  const w = pose.pelican.wings.near;
  inkWash(ctx, w.covertsOutline, { fill: 'rgba(30,27,23,0.58)', smooth: true, perSegment: 8 });
  // 翼缘主线：肩→肘→腕→握把
  const s = w.covertsOutline;
  const lead = [w.shoulder, w.elbow, s[4], s[5], s[6], s[7], w.hand];
  brushStroke(ctx, lead, {
    width: 11.5, profile: [0.42, 0.88, 1.0, 0.78, 0.34], color: BADA.inkDeep, alpha: 0.86,
    jitter: 1.6, wobble: 0.11, wobbleFreq: 1.2, seed: 560, smooth: true, perSegment: 6, step: 4,
  });
  // 翼面覆羽：三道干笔鳞次
  for (let i = 0; i < 3; i += 1) {
    const a = s[4 + i];
    const b = s[5 + i];
    strokeDryBrush(ctx, [
      { x: a.x + 8, y: a.y + 12 + i * 7 }, { x: (a.x + b.x) / 2 + 18, y: (a.y + b.y) / 2 + 16 + i * 8 }, { x: b.x - 2, y: b.y + 18 + i * 7 },
    ], {
      seed: 565 + i, width: 10, color: BADA.inkDeep, alpha: 0.5, bristles: 6, gap: 0.5, baseAlpha: 0.06,
      minWidth: 0.2, taperIn: 0.25, taperOut: 0.3,
    });
  }
  // 初级飞羽五笔：从腕部向后拖曳
  for (let i = 0; i < w.primaries.length; i += 1) {
    const f = w.primaries[i];
    const pts = quadPts(f.base, f.control, f.tip, 10, 1.16);
    strokeDryBrush(ctx, pts, {
      seed: 570 + i * 3, width: f.width * 1.05, color: BADA.inkDeep, alpha: 0.82, bristles: 7,
      gap: 0.3, baseAlpha: 0.14, jitter: 1.6, pressure: 0.16, taperIn: 0.08, taperOut: 0.46, minWidth: 0.05,
    });
  }
  // 握把的爪尖
  inkDot(ctx, w.hand.x + 3, w.hand.y + 2, 5.2, { color: BADA.inkDeep, alpha: 0.95 });
  brushStroke(ctx, [
    { x: w.hand.x - 3, y: w.hand.y + 1 }, { x: w.hand.x + 11, y: w.hand.y + 7 }, { x: w.hand.x + 18, y: w.hand.y + 12 },
  ], { width: 5.2, profile: [0.8, 0.9, 0.5, 0.16], color: BADA.inkDeep, alpha: 0.9, jitter: 0.7, seed: 575, smooth: true, perSegment: 5, step: 3 });
}

function drawLeg(ctx, leg, near) {
  const color = near ? BADA.inkDeep : BADA.inkMid;
  const alpha = near ? 0.93 : 0.62;
  const w1 = near ? 11.5 : 10;
  const w2 = near ? 8.2 : 7.4;
  // 大腿
  brushStroke(ctx, [leg.hip, leg.hock], {
    width: w1, profile: [0.95, 1.02, 0.74, 0.46], color, alpha, jitter: 1.0,
    wobble: 0.1, seed: near ? 601 : 611, smooth: false, step: 3.4,
  });
  // 小腿
  brushStroke(ctx, [leg.hock, leg.ankle], {
    width: w2, profile: [0.62, 0.92, 0.86, 0.55], color, alpha, jitter: 0.9,
    wobble: 0.1, seed: near ? 602 : 612, smooth: false, step: 3.4,
  });
  // 关节小墨点
  inkDot(ctx, leg.hock.x, leg.hock.y, near ? 5.4 : 4.6, { color, alpha });
  inkDot(ctx, leg.ankle.x, leg.ankle.y, near ? 4.4 : 3.8, { color, alpha });
  // 蹼足：pose.foot.outline 平滑成掌形
  inkWash(ctx, leg.foot.outline, { fill: near ? 'rgba(24,21,18,0.9)' : 'rgba(60,54,47,0.7)', alpha: near ? 1 : 0.85, smooth: true, perSegment: 5 });
  // 脚趾三笔
  for (let i = 0; i < leg.foot.toes.length; i += 1) {
    const toe = leg.foot.toes[i];
    brushStroke(ctx, [toe.base, toe.mid, toe.tip], {
      width: 4.4, profile: [0.7, 0.9, 0.62, 0.22], color, alpha: near ? 0.8 : 0.55,
      jitter: 0.5, seed: (near ? 620 : 630) + i, smooth: true, perSegment: 4, step: 3,
    });
  }
}

function drawHeadAndBeak(ctx, pose, H, roll) {
  const p = pose.pelican;
  const hc = H(p.head.center);
  const headAngle = p.head.angle + (H.angle || 0);

  // 冠羽：四笔，从后脑扫出（跟随头部旋转）
  for (let i = 0; i < p.crest.length; i += 1) {
    const c = p.crest[i];
    const pts = quadPts(H(c.base), H(c.control), H(c.tip), 9, 1.15 + i * 0.04);
    brushStroke(ctx, pts, {
      width: c.width * 1.05, profile: [0.8, 1.0, 0.62, 0.12], color: BADA.inkDeep, alpha: 0.9,
      jitter: 1.3, wobble: 0.1, seed: 700 + i, smooth: false, step: 3.6,
    });
  }
  // 头：一团浓墨
  const hg = ctx.createRadialGradient(hc.x - 10, hc.y - 12, 4, hc.x, hc.y, 40);
  hg.addColorStop(0, 'rgba(70,64,56,0.95)');
  hg.addColorStop(0.55, 'rgba(32,29,25,0.96)');
  hg.addColorStop(1, 'rgba(18,16,13,0.98)');
  fillEllipse(ctx, hc.x, hc.y, p.head.rx + 1.5, p.head.ry + 1.5, p.head.angle + (H.angle || 0), hg, 1);
  // 头顶一笔
  const topArc = arcPts(hc.x, hc.y, 32, -2.72, -0.62, 16);
  brushStroke(ctx, topArc, { width: 8.5, profile: [0.3, 0.9, 1, 0.55, 0.16], color: BADA.inkDeep, alpha: 0.9, jitter: 1.1, seed: 705, smooth: false, step: 3.4 });

  // 喉囊：淡墨大袋
  const pouch = p.pouch.outline.map(H);
  const pg = ctx.createLinearGradient(hc.x + 40, hc.y + 30, hc.x + 100, hc.y + 130);
  pg.addColorStop(0, 'rgba(72,66,57,0.46)');
  pg.addColorStop(0.55, 'rgba(44,39,33,0.34)');
  pg.addColorStop(1, 'rgba(36,32,27,0.2)');
  inkWash(ctx, pouch, { fill: pg, smooth: true, perSegment: 10 });
  // 囊底轮廓：一笔转过来的湿墨
  brushStroke(ctx, pouch.slice(0, 9), {
    width: 9.6, profile: [0.28, 0.86, 1.0, 0.78, 0.24], color: BADA.inkDeep, alpha: 0.86,
    jitter: 1.6, wobble: 0.12, wobbleFreq: 1.1, seed: 710, smooth: true, perSegment: 7, step: 3.6,
  });
  // 囊内两道淡弧，写体积
  const pcx = (p.pouch.base.x + p.pouch.tip.x) / 2 + 12;
  const pcy = (p.pouch.base.y + p.pouch.bottom.y) / 2 - 6;
  for (let k = 0; k < 2; k += 1) {
    const inner = pouch.slice(1, 8).map((q) => ({
      x: lerp(q.x, pcx + 30, 0.22 + k * 0.2), y: lerp(q.y, pcy + 6, 0.22 + k * 0.2),
    }));
    strokeDryBrush(ctx, inner.map(H), {
      seed: 715 + k, width: 5.4, color: BADA.inkMid, alpha: 0.34, bristles: 5, gap: 0.46,
      baseAlpha: 0.05, minWidth: 0.15, taperIn: 0.25, taperOut: 0.4, jitter: 1.2,
    });
  }
  // 下喙
  const lb = p.lowerBeak.outline.map(H);
  inkWash(ctx, lb, { fill: 'rgba(26,23,19,0.9)', smooth: true, perSegment: 8 });
  // 上喙：长刃重墨
  const ub = p.upperBeak.outline.map(H);
  inkWash(ctx, ub, { fill: 'rgba(22,20,17,0.94)', smooth: true, perSegment: 8 });
  brushStroke(ctx, p.upperBeak.ridge.map(H), {
    width: 14.5, profile: [0.7, 1.0, 0.92, 0.8, 0.34], color: BADA.inkDeep, alpha: 0.94,
    jitter: 1.9, wobble: 0.1, wobbleFreq: 1.0, seed: 720, smooth: true, perSegment: 8, step: 3.6,
  });
  // 喙尖小钩
  brushStroke(ctx, [H(p.upperBeak.tip), H(p.upperBeak.hookTip)], {
    width: 7.2, profile: [0.95, 1.0, 0.5, 0.14], color: BADA.inkDeep, alpha: 0.95,
    jitter: 0.6, seed: 721, smooth: false, step: 3,
  });
  // 鼻孔一点
  const ns = H(p.beak.nostril);
  inkEllipse(ctx, ns.x, ns.y + 1, p.beak.nostril.rx * 0.72, p.beak.nostril.ry * 0.85, 0.2, 'rgba(240,232,214,0.55)', 0.6);

  // 白眼：从眼窝里翻出来
  const ec = H(p.eyes.near.center);
  const R = lerp(11.2, 17.0, roll);
  // 眼眶底：先压一圈深墨让眼白更亮
  fillEllipse(ctx, ec.x, ec.y, R + 6.2, R + 6.2, 0, 'rgba(12,11,10,0.55)', 1);
  // 眼白
  fillEllipse(ctx, ec.x, ec.y, R, R * 0.97, 0, '#fbf6e9', 1);
  // 眼白底部一抹淡影
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(ec.x, ec.y, R, R * 0.97, 0, 0, TAU);
  ctx.clip();
  const sh = ctx.createRadialGradient(ec.x + R * 0.3, ec.y + R * 0.5, R * 0.2, ec.x + R * 0.3, ec.y + R * 0.5, R * 1.1);
  sh.addColorStop(0, 'rgba(150,135,105,0.24)');
  sh.addColorStop(1, 'rgba(150,135,105,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(ec.x - R - 2, ec.y - R - 2, R * 2 + 4, R * 2 + 4);
  ctx.restore();

  // 瞳孔：斜睨（向右上翻）
  const pu = lerp(0.24, 0.55, roll);
  const pv = lerp(0.16, -0.52, roll);
  const px = ec.x + R * pu;
  const py = ec.y + R * pv;
  const pr = lerp(4.7, 5.5, roll);
  // 虹膜淡环
  ctx.save();
  ctx.globalAlpha = 0.32;
  ctx.strokeStyle = BADA.inkDeep;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.arc(px, py, pr + 2.6, 0, TAU);
  ctx.stroke();
  ctx.restore();
  inkDot(ctx, px, py, pr, { color: BADA.inkDeep, alpha: 0.97 });
  // 眼中高光小点
  fillEllipse(ctx, px - pr * 0.32, py - pr * 0.34, pr * 0.3, pr * 0.28, 0, '#fdf8ec', 0.92);

  // 眼眶墨圈：上重下轻
  const ringPts = arcPts(ec.x, ec.y, R + 2.6, -2.95, -2.95 + TAU * 0.97, 34);
  brushStroke(ctx, ringPts, {
    width: 5.4, profile: [0.4, 1.0, 0.92, 0.55, 0.26], color: BADA.inkDeep, alpha: 0.95,
    jitter: 1.0, wobble: 0.1, seed: 730, smooth: false, step: 3.2,
  });
  // 上眼睑重笔（随白眼抬起）
  const lift = -3.4 * roll;
  const lid = arcPts(ec.x, ec.y + lift * 0.4, R + 6.4, -2.62, -0.52, 16);
  brushStroke(ctx, lid, {
    width: 7.6, profile: [0.22, 0.72, 1.05, 0.86, 0.4, 0.14], color: BADA.inkDeep, alpha: 0.95,
    jitter: 1.2, wobble: 0.08, seed: 734, smooth: false, step: 3.2,
  });
  // 下眼睑一小笔：倨傲的半闭感
  const low = arcPts(ec.x, ec.y, R + 2.2, 0.45, 2.1, 10);
  brushStroke(ctx, low, {
    width: 3.4, profile: [0.3, 0.9, 0.7, 0.2], color: BADA.inkDeep, alpha: 0.8,
    jitter: 0.7, seed: 736, smooth: false, step: 3,
  });
  // 眉：一条淡墨干笔，随白眼上挑
  const browY = ec.y - R - 15 + lift * 1.8;
  strokeDryBrush(ctx, [
    { x: ec.x - 20, y: browY + 4 }, { x: ec.x - 4, y: browY - 1 }, { x: ec.x + 18, y: browY - 5 - roll * 3 },
  ], {
    seed: 738, width: 6.2, color: BADA.inkDeep, alpha: 0.72, bristles: 5, gap: 0.36, baseAlpha: 0.12,
    taperIn: 0.25, taperOut: 0.35, minWidth: 0.12,
  });

  return { hc, ec };
}

function drawTrailDust(ctx, pose) {
  // 后轮扬起的三两点墨尘，随卷轴后退散（取自轮底接触点）
  const c = pose.bike.rearWheel.contact;
  const a = pose.crankAngle;
  for (let i = 0; i < 4; i += 1) {
    const k = ((a / (TAU * 2)) + i * 0.27) % 1;
    const x = c.x - 30 - k * 78 - i * 9;
    const y = c.y - 6 - k * 26 - i * 3;
    inkDot(ctx, x, y, (1 - k) * (2.6 + i * 0.6) + 0.8, { color: BADA.inkMid, alpha: 0.34 * (1 - k) + 0.08 });
  }
}

/**
 * 主绘制：env.pose 是已平移 -dx 的世界坐标，直接按 pose 绘制即居中。
 * 返回白眼/侧头权重供外层绘制题跋与朱印。
 */
export function drawBadaHero(ctx, pose, local, gag) {
  const roll = badaRoll(local, gag);
  const tilt = -0.172 * roll;
  const pivot = pose.pelican.neck.head;
  const H = headTransform(pivot, tilt);
  H.angle = tilt;

  ctx.save();
  drawTrailDust(ctx, pose);

  // 轮组
  drawWheel(ctx, pose.bike.rearWheel, 100, false);
  drawWheel(ctx, pose.bike.frontWheel, 140, true);

  // 远侧腿、远翼（在车架/躯干之后）
  drawLeg(ctx, pose.pelican.legs.far, false);
  drawFarWing(ctx, pose);

  // 自行车
  drawBikeInk(ctx, pose, pose.wheelAngle);

  // 尾羽：三记飞白
  drawTailFeathers(ctx, pose);

  // 躯干、颈
  drawTorso(ctx, pose);
  drawNeck(ctx, pose);

  // 头、喙、喉囊、白眼
  drawHeadAndBeak(ctx, pose, H, roll);

  // 近侧翼与握把
  drawNearWing(ctx, pose);

  // 近侧腿（踏在踏板上）
  drawLeg(ctx, pose.pelican.legs.near, true);

  ctx.restore();
  return { roll, tilt, eyeCenter: H(pose.pelican.eyes.near.center), headCenter: H(pose.pelican.head.center), tiltFn: H };
}

/** 随头部同步的竖题「白眼向人」、小款「八大山人」与「白眼」朱印（位置全部取自 pose.head/eye）。 */
export function drawBadaInscription(ctx, pose, local, roll, tilt, headCenter) {
  const inAlpha = smoothstep(0.85, 1.45, local) * (1 - smoothstep(5.42, 5.85, local));
  if (inAlpha <= 0.004) return;
  const hc = headCenter || pose.pelican.head.center;
  const rot = tilt * 0.72;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  // 头部右侧的竖题排布（相对头顶中心的偏移随头部侧倾一起转动）
  const off = (dx, dy) => ({ x: hc.x + dx * c - dy * s, y: hc.y + dx * s + dy * c });

  const mainTop = off(136, -196);
  ctx.save();
  ctx.translate(mainTop.x, mainTop.y);
  ctx.rotate(rot);
  brushText(ctx, '白眼向人', 0, 0, 30, {
    color: BADA.ink, alpha: inAlpha * 0.95, step: 34, weight: 700, seed: 911, jitterX: 1.7, jitterRot: 0.035,
  });
  ctx.restore();

  const sigTop = off(100, -188);
  ctx.save();
  ctx.translate(sigTop.x, sigTop.y);
  ctx.rotate(rot);
  brushText(ctx, '八大山人', 0, 0, 16.5, {
    color: BADA.inkMid, alpha: inAlpha * 0.88, step: 18.6, weight: 500, seed: 913, jitterX: 1.0, jitterRot: 0.02,
  });
  ctx.restore();

  // 朱印「白眼」：于高光窗口啪地按下
  const sealRise = smoothstep(2.18, 2.52, local);
  const sealFall = 1 - smoothstep(4.9, 5.35, local);
  const sealAlpha = sealRise * sealFall;
  if (sealAlpha > 0.004) {
    const sp = off(136, -63);
    const pop = 1 + 0.32 * (1 - smoothstep(2.2, 2.62, local));
    const scale = pop * (0.86 + 0.14 * sealRise);
    sealStamp(ctx, sp.x, sp.y, 39 * scale, ['白', '眼'], {
      rot: rot - 0.045, alpha: sealAlpha, seed: 517, fontSize: 17.6 * scale,
    });
    // 落印的朱色回响环
    const burst = clamp((local - 2.32) / 0.55, 0, 1);
    if (burst > 0 && burst < 1) {
      ctx.save();
      ctx.globalAlpha = (1 - burst) * 0.6 * sealAlpha;
      ctx.strokeStyle = BADA.seal;
      ctx.lineWidth = 2.6 * (1 - burst) + 0.8;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 20 + burst * 30, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha *= 0.5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 15 + burst * 52, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }
}
