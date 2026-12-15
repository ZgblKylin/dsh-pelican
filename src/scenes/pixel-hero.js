/**
 * 版块 17·8-bit：从共享 pose 栅格化的像素精灵鹈鹕 × 自行车。
 * 所有部件都由 pose 的关节点、轮廓与羽片曲线实时换算到 480×270 低分辨率屏幕，
 * 以黑色像素描边 + 两阶明暗色块重绘：长喙与大喉囊、分层羽翼、尾羽、反关节双腿、蹼足、
 * 双轮辐条、曲柄、踏板、车架、链条与车把都随共享骨架逐帧变化。
 */

import { C, PX, OX, lrX, lrY } from './pixel-art.js';

/** 二次贝塞尔羽片轮廓（base→control→tip），两端收尖。坐标为低分辨率像素。 */
function featherPolygon(base, control, tip, width, segs = 7) {
  const left = [];
  const right = [];
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const v = 1 - t;
    const px = v * v * base.x + 2 * v * t * control.x + t * t * tip.x;
    const py = v * v * base.y + 2 * v * t * control.y + t * t * tip.y;
    const tx = 2 * v * (control.x - base.x) + 2 * t * (tip.x - control.x);
    const ty = 2 * v * (control.y - base.y) + 2 * t * (tip.y - control.y);
    const tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl;
    const ny = tx / tl;
    const half = width * 0.5 * Math.sin(Math.PI * Math.pow(t, 0.75)) * 1.15;
    left.push({ x: px + nx * half, y: py + ny * half });
    right.push({ x: px - nx * half, y: py - ny * half });
  }
  return left.concat(right.reverse());
}

/** 在低分辨率屏幕上画一只由 pose 驱动的像素鹈鹕与自行车。返回无需额外处理。 */
export function drawPixelHero(buf, pose, opts = {}) {
  const J = opts.jumpRows || 0;
  const X = (x) => lrX(x);
  const Y = (y) => lrY(y) - J;
  const P = (p) => ({ x: X(p.x), y: Y(p.y) });
  const A = (arr) => arr.map((p) => ({ x: X(p.x), y: Y(p.y) }));
  const pel = pose.pelican;
  const bike = pose.bike;
  const wheels = pose.wheels;

  // ---------- 远侧曲柄与远侧腿（在车体之后）
  const drawCrank = (crank, far) => {
    const a = P(crank.armStart);
    const b = P(crank.armEnd);
    buf.line(a.x, a.y, b.x, b.y, C.ink, 3);
    buf.line(a.x, a.y, b.x, b.y, far ? C.silverShade : C.silver, 2);
    const c = P(crank.pedal.center);
    buf.rect(c.x - 7, c.y - 1, 15, 3, C.ink);
    buf.rect(c.x - 6, c.y - 1, 13, 1, far ? C.silverShade : C.silver);
    if (!far) { buf.px(c.x - 5, c.y, C.gold); buf.px(c.x + 5, c.y, C.gold); }
  };

  const drawLeg = (leg, far) => {
    const col = far ? C.legShade : C.legOrange;
    const hi = far ? C.legShade : C.beakLight;
    const hip = P(leg.hip);
    const hock = P(leg.hock);
    const ankle = P(leg.ankle);
    buf.line(hip.x, hip.y, hock.x, hock.y, C.ink, 4);
    buf.line(hip.x, hip.y, hock.x, hock.y, col, 2);
    buf.line(hock.x, hock.y, ankle.x, ankle.y, C.ink, 3);
    buf.line(hock.x, hock.y, ankle.x, ankle.y, col, 1);
    const foot = A(leg.foot.outline);
    buf.poly(foot, col);
    buf.polyLine(foot, C.ink, 1, true);
    if (!far) {
      buf.line(ankle.x, ankle.y, ankle.x + 5, ankle.y + 1, hi, 1);
      buf.px(ankle.x + 1, ankle.y + 2, C.legShade);
    }
  };

  const drawWheel = (hub, angle) => {
    const cx = X(hub.x);
    const cy = Y(hub.y);
    const rO = 31.6;
    const rI = 28.6;
    // 辐条（8 根 + 随角度转动的气门亮点，看出车轮在转）
    for (let i = 0; i < 8; i += 1) {
      const a = angle + (i * Math.PI) / 4;
      buf.line(cx + Math.cos(a) * 3.4, cy + Math.sin(a) * 3.4, cx + Math.cos(a) * 26.6, cy + Math.sin(a) * 26.6, i % 2 === 0 ? C.spoke : C.rimShade, 1);
    }
    buf.arc(cx, cy, 26.6, 28.9, -2.65, -0.35, C.rim);
    buf.ring(cx, cy, 28.4, 32.0, C.tire);
    buf.arc(cx, cy, 29.2, 31.7, -2.55, -0.7, C.tireLight);
    buf.arc(cx, cy, 29.4, 31.8, 0.35, 1.15, C.tireLight);
    // 高光小块与气门芯
    const va = angle + 0.72;
    const vx = Math.round(cx + Math.cos(va) * 28.4);
    const vy = Math.round(cy + Math.sin(va) * 28.4);
    buf.rect(vx - 1, vy - 1, 2, 2, C.goldLight);
    // 花鼓
    buf.disc(cx, cy, 3.4, C.hub);
    buf.disc(cx, cy, 1.7, C.goldDark);
    buf.px(cx - 1, cy - 1, C.white);
  };

  const tube = (a, b, color, thick = 2, hi = null) => {
    buf.line(a.x, a.y, b.x, b.y, C.ink, thick + 1);
    buf.line(a.x, a.y, b.x, b.y, color, thick);
    if (hi) buf.line(a.x - 0.2, a.y - 1, b.x - 0.2, b.y - 1, hi, 1);
  };

  drawCrank(bike.crank.far, true);
  drawLeg(pel.legs.far, true);

  drawWheel(bike.rearHub, wheels.rear.angle);
  drawWheel(bike.frontHub, wheels.front.angle);

  // ---------- 链条、牙盘与飞轮
  const chain = bike.chain;
  buf.line(X(chain.top.a.x), Y(chain.top.a.y), X(chain.top.b.x), Y(chain.top.b.y), C.rimShade, 1);
  buf.line(X(chain.bottom.a.x), Y(chain.bottom.a.y), X(chain.bottom.b.x), Y(chain.bottom.b.y), C.tireLight, 1);
  const ringC = P(bike.chainring.center);
  buf.ring(ringC.x, ringC.y, 7.2, 9.2, C.silverShade);
  buf.arc(ringC.x, ringC.y, 7.2, 9.2, -2.5, -0.5, C.silver);
  buf.disc(ringC.x, ringC.y, 2.2, C.hub);
  buf.px(ringC.x, ringC.y, C.goldDark);
  const cogC = P(bike.cog.center);
  buf.disc(cogC.x, cogC.y, 3.8, C.rimShade);
  buf.disc(cogC.x, cogC.y, 1.6, C.silver);

  // ---------- 车架
  const fr = bike.frame;
  const bb = P(fr.bb);
  const seatCluster = P(fr.seatCluster);
  const seatPostTop = P(fr.seatPostTop);
  const headTop = P(fr.headTop);
  const headBottom = P(fr.headBottom);
  const topTubeFront = P(fr.topTubeFront);
  const downTubeFront = P(fr.downTubeFront);
  const steerTop = P(fr.steerTop);
  const stemClamp = P(fr.stemClamp);
  const forkCrown = P(fr.fork.crown);
  const rearHubP = P(bike.rearHub);
  const frontHubP = P(bike.frontHub);

  tube(bb, rearHubP, C.frameShade, 2);
  tube(seatCluster, rearHubP, C.frameShade, 2);
  // 前叉（沿 pose 的三次贝塞尔采样点）
  const forkPts = A(fr.fork.points);
  buf.polyLine(forkPts, C.ink, 3, false);
  buf.polyLine(forkPts, C.frame, 2, false);
  buf.polyLine(forkPts.map((p) => ({ x: p.x - 1, y: p.y })), C.frameLight, 1, false);

  tube(bb, seatCluster, C.frame, 2, C.frameLight);
  tube(seatCluster, seatPostTop, C.silverShade, 2);
  tube(bb, downTubeFront, C.frame, 2, C.frameLight);
  tube(seatCluster, topTubeFront, C.frame, 2, C.frameLight);
  tube(headTop, headBottom, C.frame, 3);
  tube(steerTop, stemClamp, C.silver, 2);

  // 车把：绕过把立的弯把，两端握把
  const hb = bike.handlebar;
  const hbPts = A(hb.points);
  buf.polyLine(hbPts, C.ink, 3, false);
  buf.polyLine(hbPts, C.silver, 2, false);
  buf.line(X(hb.gripStart.x), Y(hb.gripStart.y), X(hb.gripEnd.x), Y(hb.gripEnd.y), C.ink, 3);
  buf.line(X(hb.gripStart.x), Y(hb.gripStart.y), X(hb.gripEnd.x), Y(hb.gripEnd.y), C.saddle, 2);
  // 车铃
  const bell = P(hb.bell);
  buf.disc(bell.x, bell.y, 2.2, C.ink);
  buf.disc(bell.x, bell.y, 1.5, C.gold);
  buf.px(bell.x - 1, bell.y - 1, C.white);

  // 车座
  const saddlePts = A(bike.saddle.outline);
  buf.poly(saddlePts, C.saddle);
  buf.polyLine(saddlePts, C.ink, 1, true);
  buf.line(X(bike.saddle.topBack.x), Y(bike.saddle.topBack.y), X(bike.saddle.topFront.x), Y(bike.saddle.topFront.y), C.saddleLight, 1);

  // ---------- 近侧曲柄、踏板与近侧腿
  drawCrank(bike.crank.near, false);
  drawLeg(pel.legs.near, false);

  // ---------- 鹈鹕：远侧翼 → 尾羽 → 躯干 → 颈 → 头 → 喙 → 近侧翼
  const drawFeather = (f, fill, outline = C.ink) => {
    const poly = featherPolygon(P(f.base), P(f.control), P(f.tip), f.width * PX);
    buf.poly(poly, fill);
    buf.polyLine(poly, outline, 1, true);
  };

  const drawWing = (wing, far) => {
    for (let i = 0; i < wing.primaries.length; i += 1) {
      const f = wing.primaries[i];
      const poly = featherPolygon(P(f.base), P(f.control), P(f.tip), f.width * PX);
      buf.poly(poly, far ? C.wingMid : C.wingDark);
      buf.polyLine(poly, C.ink, 1, true);
      if (!far) {
        // 羽毛中轴的浅色羽轴
        const mid = { x: (X(f.base.x) + X(f.tip.x)) / 2, y: (Y(f.base.y) + Y(f.tip.y)) / 2 - 0.5 };
        buf.line(X(f.base.x) + 1, Y(f.base.y), mid.x, mid.y, C.wingLight, 1);
      }
    }
    const coverts = A(wing.covertsOutline);
    buf.poly(coverts, far ? C.featherShade : C.feather);
    buf.polyLine(coverts, C.ink, 1, true);
    if (!far) {
      // 覆羽的三两道明暗分层
      const c = wing.covertsOutline.map((p) => ({ x: X(p.x), y: Y(p.y) }));
      buf.line(c[4].x, c[4].y, c[5].x, c[5].y, C.featherShade, 1);
      buf.line(c[3].x, c[3].y + 2, c[9].x, c[9].y, C.featherShade, 1);
      buf.line(c[13].x, c[13].y, c[17].x, c[17].y, C.featherDeep, 1);
      buf.line(c[11].x, c[11].y, c[15].x, c[15].y, C.featherShade, 1);
    }
  };

  drawWing(pel.wings.far, true);

  for (let i = 0; i < pel.tailFeathers.length; i += 1) {
    drawFeather(pel.tailFeathers[i], i % 2 === 0 ? C.featherShade : C.featherDeep);
  }

  // 躯干：白色主羽毛 + 下腹两阶冷灰蓝，外加几笔小羽纹
  const torsoPts = A(pel.torso.outline);
  const torsoC = P(pel.torso.center);
  buf.polyShaded(torsoPts, (x, y) => {
    const dy = y + 0.5 - torsoC.y;
    const dx = x + 0.5 - torsoC.x;
    if (dy > 14 || (dy > 6 && dx > 14)) return C.featherDeep;
    if (dy > 7 || (dy > 1 && dx > 12)) return C.featherShade;
    return C.feather;
  });
  buf.line(torsoC.x - 9, torsoC.y + 3, torsoC.x - 3, torsoC.y + 8, C.featherDeep, 1);
  buf.line(torsoC.x - 3, torsoC.y + 8, torsoC.x - 1, torsoC.y + 5, C.featherDeep, 1);
  buf.line(torsoC.x + 3, torsoC.y + 10, torsoC.x + 9, torsoC.y + 6, C.featherShade, 1);
  buf.polyLine(torsoPts, C.ink, 1, true);

  // 颈部
  const neckPts = A(pel.neck.outline);
  buf.poly(neckPts, C.feather);
  buf.polyLine(neckPts, C.ink, 1, true);
  const nr = pel.neck.right.map((p) => ({ x: X(p.x), y: Y(p.y) }));
  for (let i = 3; i < nr.length - 2; i += 4) buf.px(nr[i].x - 1.2, nr[i].y, C.featherShade);

  // 冠羽（头后），再画头
  for (let i = 0; i < pel.crest.length; i += 1) {
    drawFeather(pel.crest[i], i % 2 === 0 ? C.cream : C.featherShade);
  }
  const hc = P(pel.head.center);
  const hrx = pel.head.rx * PX;
  const hry = pel.head.ry * PX;
  buf.ellipse(hc.x, hc.y, hrx + 1.35, hry + 1.35, C.ink);
  buf.ellipse(hc.x, hc.y, hrx, hry, C.feather);
  buf.arc(hc.x, hc.y, hrx - 1.7, hrx - 0.2, 0.2, 1.5, C.featherShade);
  buf.px(hc.x - 3, hc.y - 5, C.white);

  // 眼睛（眨眼 / 开心时变成一条线或弯月）
  const eye = P(pel.eyes.near.center);
  if (opts.happy) {
    buf.px(eye.x - 2, eye.y + 1, C.ink); buf.px(eye.x - 1, eye.y, C.ink);
    buf.px(eye.x, eye.y - 1, C.ink); buf.px(eye.x + 1, eye.y, C.ink); buf.px(eye.x + 2, eye.y + 1, C.ink);
  } else if (opts.blink) {
    buf.rect(Math.round(eye.x - 2), Math.round(eye.y), 4, 1, C.ink);
  } else {
    buf.disc(eye.x, eye.y, 2.15, C.ink);
    buf.px(eye.x - 1, eye.y - 1, C.white);
    buf.px(eye.x + 1, eye.y + 1, C.wingMid);
  }

  // 喉囊（下垂的大囊袋，底部深、上缘亮）
  const pouchPts = A(pel.pouch.outline);
  const pouchTop = Y(pel.beak.pouchBase.y);
  const pouchBottom = Y(pel.beak.pouchBottom.y);
  const pouchMid = pouchTop + (pouchBottom - pouchTop) * 0.6;
  buf.polyShaded(pouchPts, (x, y) => {
    if (y + 0.5 > pouchMid + 3) return C.pouchShade;
    if (y + 0.5 > pouchMid) return C.pouchShade;
    return C.pouch;
  });
  // 囊袋高光
  const pbase = P(pel.pouch.base);
  buf.ellipse(pbase.x + 5, pbase.y + 6, 3.2, 1.6, C.pouchLight);
  buf.polyLine(pouchPts, C.ink, 1, true);

  // 下喙、上喙与喙脊高光
  const lowerPts = A(pel.lowerBeak.outline);
  buf.poly(lowerPts, C.beakShade);
  buf.polyLine(lowerPts, C.ink, 1, true);
  const upperPts = A(pel.upperBeak.outline);
  buf.polyShaded(upperPts, (x, y) => {
    const ridge = Y(pel.upperBeak.outline[0].y);
    if (y + 0.5 > ridge + 5.2) return C.beakShade;
    return C.beak;
  });
  buf.polyLine(upperPts, C.ink, 1, true);
  const ridgePts = A(pel.upperBeak.ridge);
  buf.polyLine(ridgePts.slice(1, ridgePts.length - 1), C.beakLight, 1, false);
  const nostril = P(pel.beak.nostril);
  buf.rect(nostril.x - 2, nostril.y, 3, 1, C.beakDark);
  // 上喙尖端的小钩
  const hook = P(pel.upperBeak.hookTip);
  buf.px(hook.x - 1, hook.y, C.beakDark);

  // 近侧翼：先深色初级飞羽，再覆羽压在上面，一直伸到车把握把
  drawWing(pel.wings.near, false);
}

export default drawPixelHero;
