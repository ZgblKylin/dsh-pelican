/**
 * 纯数学与二维几何辅助。除特别说明外，坐标均按屏幕坐标系（y 轴向下）处理，
 * 因此角度增大在视觉上表现为顺时针。
 */

export const TAU = Math.PI * 2;
export const HALF_PI = Math.PI / 2;
export const DEG = Math.PI / 180;

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function saturate(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, value) {
  return a === b ? 0 : (value - a) / (b - a);
}

export function remap(value, inMin, inMax, outMin, outMax) {
  return lerp(outMin, outMax, saturate(invLerp(inMin, inMax, value)));
}

export function smoothstep(edge0, edge1, value) {
  const t = saturate(invLerp(edge0, edge1, value));
  return t * t * (3 - 2 * t);
}

export function fract(value) {
  return value - Math.floor(value);
}

/** 始终返回 [0, modulus) 区间内的余数，负数输入也成立。 */
export function mod(value, modulus) {
  return ((value % modulus) + modulus) % modulus;
}

export function degToRad(degrees) {
  return degrees * DEG;
}

export function radToDeg(radians) {
  return radians / DEG;
}

/** 把角度折算到 [0, TAU)。 */
export function wrapAngle(angle) {
  return mod(angle, TAU);
}

/** 两角之间的最短有向差，结果落在 (-PI, PI]。 */
export function angleDelta(from, to) {
  return mod(to - from + Math.PI, TAU) - Math.PI;
}

export function point(x, y) {
  return { x, y };
}

export function polar(origin, radius, angle) {
  return { x: origin.x + Math.cos(angle) * radius, y: origin.y + Math.sin(angle) * radius };
}

export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(a, k) {
  return { x: a.x * k, y: a.y * k };
}

export function addScaled(a, b, k) {
  return { x: a.x + b.x * k, y: a.y + b.y * k };
}

export function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

/** 二维叉积的 z 分量；正值表示 b 在 a 的顺时针侧。 */
export function cross(a, b) {
  return a.x * b.y - a.y * b.x;
}

export function length(v) {
  return Math.hypot(v.x, v.y);
}

export function distance(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function normalize(v) {
  const len = Math.hypot(v.x, v.y);
  if (len < 1e-12) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

/** 逆时针旋转 90°（在 y 向下的屏幕坐标中指向行进方向的左侧）。 */
export function perp(v) {
  return { x: -v.y, y: v.x };
}

export function rotate(v, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

export function rotateAbout(p, origin, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  return { x: origin.x + dx * c - dy * s, y: origin.y + dx * s + dy * c };
}

export function midpoint(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function mixPoint(a, b, t) {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

export function angleOf(a, b) {
  return Math.atan2(b.y - a.y, b.x - a.x);
}

export function quadraticPoint(p0, p1, p2, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

export function cubicPoint(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

export function cubicDerivative(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
  };
}

export function sampleQuadratic(p0, p1, p2, segments = 16) {
  const out = [];
  for (let i = 0; i <= segments; i += 1) out.push(quadraticPoint(p0, p1, p2, i / segments));
  return out;
}

export function sampleCubic(p0, p1, p2, p3, segments = 24) {
  const out = [];
  for (let i = 0; i <= segments; i += 1) out.push(cubicPoint(p0, p1, p2, p3, i / segments));
  return out;
}

/** Catmull-Rom 插值点，曲线经过四个控制点中的中间两点。 */
export function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/** 按段采样经过所有控制点的平滑曲线，返回折线点列。 */
export function sampleCatmullRom(points, perSegment = 8, closed = false) {
  const n = points.length;
  if (n < 2) return points.map((p) => ({ x: p.x, y: p.y }));
  const out = [];
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i += 1) {
    const p0 = closed ? points[(i - 1 + n) % n] : points[Math.max(i - 1, 0)];
    const p1 = points[i % n];
    const p2 = points[(i + 1) % n];
    const p3 = closed ? points[(i + 2) % n] : points[Math.min(i + 2, n - 1)];
    for (let j = 0; j < perSegment; j += 1) {
      out.push(catmullRomPoint(p0, p1, p2, p3, j / perSegment));
    }
  }
  if (!closed) out.push({ x: points[n - 1].x, y: points[n - 1].y });
  return out;
}

export function polylineLength(points, closed = false) {
  let total = 0;
  const count = closed ? points.length : points.length - 1;
  for (let i = 0; i < count; i += 1) total += distance(points[i], points[(i + 1) % points.length]);
  return total;
}

/** 有符号多边形面积；y 向下的坐标中顺时针为负。 */
export function polygonArea(points) {
  let acc = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    acc += a.x * b.y - b.x * a.y;
  }
  return acc / 2;
}

export function polygonCentroid(points) {
  let acc = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const f = a.x * b.y - b.x * a.y;
    acc += f;
    cx += (a.x + b.x) * f;
    cy += (a.y + b.y) * f;
  }
  if (Math.abs(acc) < 1e-12) {
    const n = points.length || 1;
    return { x: points.reduce((s, p) => s + p.x, 0) / n, y: points.reduce((s, p) => s + p.y, 0) / n };
  }
  return { x: cx / (3 * acc), y: cy / (3 * acc) };
}

/** 奇偶规则的点在多边形内判定。 */
export function pointInPolygon(p, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const a = points[i];
    const b = points[j];
    const intersects = (a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** 两圆交点；无交点或重合时返回空数组。 */
export function circleCircleIntersections(c0, r0, c1, r1) {
  const dx = c1.x - c0.x;
  const dy = c1.y - c0.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-9 || d > r0 + r1 || d < Math.abs(r0 - r1)) return [];
  const a = (r0 * r0 - r1 * r1 + d * d) / (2 * d);
  const h2 = r0 * r0 - a * a;
  const h = h2 > 0 ? Math.sqrt(h2) : 0;
  const ux = dx / d;
  const uy = dy / d;
  const mx = c0.x + a * ux;
  const my = c0.y + a * uy;
  return [
    { x: mx - uy * h, y: my + ux * h },
    { x: mx + uy * h, y: my - ux * h },
  ];
}

/**
 * 两圆的两条外公切线。每条切线返回 { a, b, angle }，
 * a 位于第一个圆上，b 位于第二个圆上；两切点处半径方向相同。
 */
export function externalTangents(cA, rA, cB, rB) {
  const vx = cB.x - cA.x;
  const vy = cB.y - cA.y;
  const span = Math.hypot(vx, vy);
  if (span <= Math.abs(rA - rB) + 1e-9) return [];
  const base = Math.atan2(vy, vx);
  const alpha = Math.acos(clamp((rA - rB) / span, -1, 1));
  return [base + alpha, base - alpha].map((angle) => ({
    a: { x: cA.x + rA * Math.cos(angle), y: cA.y + rA * Math.sin(angle) },
    b: { x: cB.x + rB * Math.cos(angle), y: cB.y + rB * Math.sin(angle) },
    angle,
  }));
}

/** 圆弧上的采样点，按角度从 start 到 end（end 可以大于 TAU）。 */
export function sampleArc(center, radius, start, end, segments = 16) {
  const out = [];
  for (let i = 0; i <= segments; i += 1) {
    const angle = lerp(start, end, i / segments);
    out.push({ x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius });
  }
  return out;
}

/** 链轮、飞轮与齿轮的锯齿外轮廓点列。 */
export function gearPoints(center, radius, teeth, toothDepth = 3, angle = 0) {
  const points = [];
  const step = TAU / teeth;
  const root = radius - toothDepth;
  for (let i = 0; i < teeth; i += 1) {
    const a = angle + i * step;
    points.push({ x: center.x + Math.cos(a - step * 0.32) * root, y: center.y + Math.sin(a - step * 0.32) * root });
    points.push({ x: center.x + Math.cos(a - step * 0.17) * radius, y: center.y + Math.sin(a - step * 0.17) * radius });
    points.push({ x: center.x + Math.cos(a + step * 0.17) * radius, y: center.y + Math.sin(a + step * 0.17) * radius });
    points.push({ x: center.x + Math.cos(a + step * 0.32) * root, y: center.y + Math.sin(a + step * 0.32) * root });
  }
  return points;
}

/** 尖叶/羽毛轮廓：沿 base→tip 的渐变宽度曲线生成两侧边。 */
export function leafOutline(base, control, tip, width, segments = 14, bias = 0.45) {
  const left = [];
  const right = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const p = quadraticPoint(base, control, tip, t);
    const nxt = quadraticPoint(base, control, tip, Math.min(1, t + 0.01));
    const prv = quadraticPoint(base, control, tip, Math.max(0, t - 0.01));
    const tx = nxt.x - prv.x;
    const ty = nxt.y - prv.y;
    const tl = Math.hypot(tx, ty) || 1;
    const nx = -ty / tl;
    const ny = tx / tl;
    const profile = Math.sin(Math.PI * Math.pow(t, 0.78)) * Math.pow(1 - t, 0.28);
    const half = width * 0.5 * profile * 1.55;
    left.push({ x: p.x + nx * half * (1 + bias * (t - 0.5)), y: p.y + ny * half * (1 + bias * (t - 0.5)) });
    right.push({ x: p.x - nx * half * (1 - bias * (t - 0.5)), y: p.y - ny * half * (1 - bias * (t - 0.5)) });
  }
  return { left, right, polygon: left.concat(right.slice().reverse()) };
}
