/**
 * 版块 12 私有笔触工具：厚涂（Impasto）短笔触的确定性构造、批量描画与夜色调色板。
 * 只提供工具与常量，不保存任何随时间变化的动画状态。
 */

export const V = Object.freeze({
  outline: '#0c1930', ink: '#091326',
  navy0: '#0b1c3e', navy1: '#122b57', navy2: '#1a3c74', navy3: '#22498a',
  blueDeep: '#173669', blue: '#2454a0', cobalt: '#2f63b5', lightBlue: '#4a86cf',
  cerulean: '#6ea6df', sky: '#92bfe6', paleBlue: '#bdd8ef',
  ivory: '#f4eeda', cream: '#fbf4db', yellowPale: '#fff0b0', yellowLight: '#ffe173',
  yellow: '#f4c531', gold: '#e7ac2a', orange: '#e39228', orangeDeep: '#c5701c',
  brown: '#6e4420', brownDark: '#3e2b18',
  greenDark: '#0e2721', greenDeep: '#163a2c', green: '#245239', greenMid: '#356b42',
  greenLight: '#5a8a45', olive: '#93963f',
  road0: '#101f3f', road1: '#16294f', road2: '#1e3864', road3: '#28487a',
});

/** 一张笔触表：key = 颜色|线宽，value = { color, w, f: [x1,y1,cx,cy,x2,y2, ...] }。 */
export function createDabMap() {
  return new Map();
}

/** 追加一条二次曲线短笔触：中心 (x,y)，方向 ang，长度 len，线宽 w，弯曲量 bend（沿法向的偏移）。 */
export function addDab(map, x, y, ang, len, w, color, bend = 0) {
  const key = color + '|' + w;
  let b = map.get(key);
  if (!b) { b = { color, w, f: [] }; map.set(key, b); }
  const ca = Math.cos(ang); const sa = Math.sin(ang);
  const hx = ca * len * 0.5; const hy = sa * len * 0.5;
  b.f.push(x - hx, y - hy, x - sa * bend, y + ca * bend, x + hx, y + hy);
}

/** 追加一条由两端点与弯曲量决定的笔触。 */
export function addDabLine(map, x1, y1, x2, y2, w, color, bend = 0) {
  const key = color + '|' + w;
  let b = map.get(key);
  if (!b) { b = { color, w, f: [] }; map.set(key, b); }
  const mx = (x1 + x2) * 0.5; const my = (y1 + y2) * 0.5;
  const dx = x2 - x1; const dy = y2 - y1; const l = Math.hypot(dx, dy) || 1;
  b.f.push(x1, y1, mx - (dy / l) * bend, my + (dx / l) * bend, x2, y2);
}

/** 把可变的笔触表固化成长度固定的数组（静态图层用）。 */
export function bakeDabList(map) {
  const out = [];
  for (const b of map.values()) {
    if (b.f.length) out.push({ color: b.color, w: b.w, f: Float64Array.from(b.f) });
  }
  return out;
}

/** 批量描画笔触表或已固化数组：每个「颜色+线宽」桶只调用一次 stroke()。 */
export function strokeDabs(c, list, alpha = 1) {
  const baseAlpha = c.globalAlpha;
  c.lineCap = 'round'; c.lineJoin = 'round';
  const arr = Array.isArray(list) ? list : Array.from(list.values());
  for (let i = 0; i < arr.length; i += 1) {
    const b = arr[i];
    const f = b.f;
    if (!f || f.length === 0) continue;
    c.globalAlpha = baseAlpha * alpha;
    c.strokeStyle = b.color;
    c.lineWidth = b.w;
    c.beginPath();
    for (let j = 0; j < f.length; j += 6) {
      c.moveTo(f[j], f[j + 1]);
      c.quadraticCurveTo(f[j + 2], f[j + 3], f[j + 4], f[j + 5]);
    }
    c.stroke();
  }
  c.globalAlpha = baseAlpha;
}

/** 一个小型确定性抖动源（基于传入的随机函数）。 */
export function jitter(rnd, amount) {
  return (rnd() * 2 - 1) * amount;
}
