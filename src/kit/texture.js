/**
 * 确定性纸纹与印刷纹理辅助。所有纹理由 seededRandom(seed) 生成，
 * 不依赖时间或外部图片。
 */

import { seededRandom } from './random.js';

/**
 * 生成一批纸纤维/斑点。
 * bounds 为 { x, y, width, height }；stretch > 1 时斑点变成有方向的短纤维。
 */
export function createSpeckles({
  seed = 1,
  count = 500,
  bounds = { x: 0, y: 0, width: 1000, height: 1000 },
  minRadius = 0.35,
  maxRadius = 1.3,
  minAlpha = 0.025,
  maxAlpha = 0.085,
  minStretch = 1,
  maxStretch = 1,
  minAngle = 0,
  maxAngle = Math.PI,
} = {}) {
  const random = seededRandom(seed);
  const list = [];
  for (let i = 0; i < count; i += 1) {
    list.push({
      x: bounds.x + random() * bounds.width,
      y: bounds.y + random() * bounds.height,
      radius: minRadius + random() * (maxRadius - minRadius),
      alpha: minAlpha + random() * (maxAlpha - minAlpha),
      stretch: minStretch + random() * (maxStretch - minStretch),
      angle: minAngle + random() * (maxAngle - minAngle),
    });
  }
  return list;
}

/** 绘制 createSpeckles 生成的斑点/纤维。 */
export function drawSpeckles(ctx, speckles, color = '#6b4d2b', alphaScale = 1) {
  ctx.save();
  ctx.fillStyle = color;
  for (const speck of speckles) {
    ctx.globalAlpha = speck.alpha * alphaScale;
    ctx.beginPath();
    ctx.ellipse(speck.x, speck.y, speck.radius * speck.stretch, speck.radius, speck.angle, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * 在裁剪到 bounds 的区域内绘制两组 30° 斜线组成的等距菱形格。
 * 调用方负责在此之前设置好整体裁剪区域。
 */
export function drawIsometricLattice(ctx, bounds, { spacing = 104, color = '#8a6a44', alpha = 0.06, lineWidth = 1 } = {}) {
  const slope = Math.tan(Math.PI / 6);
  const reach = bounds.height / slope;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  const cMin = Math.floor((bounds.x - reach) / spacing) * spacing;
  const cMax = bounds.x + bounds.width + reach;
  for (let c = cMin; c <= cMax; c += spacing) {
    ctx.moveTo(c, bounds.y);
    ctx.lineTo(c + reach, bounds.y + bounds.height);
    ctx.moveTo(c, bounds.y);
    ctx.lineTo(c - reach, bounds.y + bounds.height);
  }
  ctx.stroke();
  ctx.restore();
}

/** 在椭圆范围内生成按行列递减的网点（半调）数据。 */
export function createHalftone({
  x = 0,
  y = 0,
  width = 200,
  height = 200,
  spacing = 10,
  maxRadius = 3.2,
  direction = 'left',
} = {}) {
  const dots = [];
  const cols = Math.ceil(width / spacing);
  const rows = Math.ceil(height / spacing);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const u = cols <= 1 ? 0 : col / (cols - 1);
      const v = rows <= 1 ? 0 : row / (rows - 1);
      const fade = direction === 'left' ? 1 - u : direction === 'right' ? u : 1 - v;
      const weight = Math.max(0, Math.min(1, fade * (0.35 + 0.65 * (1 - v)))) * (1 - v * 0.45);
      const radius = maxRadius * weight;
      if (radius < 0.25) continue;
      dots.push({ x: x + col * spacing + (row % 2 ? spacing * 0.5 : 0), y: y + row * spacing, radius });
    }
  }
  return dots;
}

/** 绘制半调网点。 */
export function drawHalftone(ctx, dots, color = '#8a6a44', alpha = 0.14) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (const dot of dots) {
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
