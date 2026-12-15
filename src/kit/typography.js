/**
 * 排版辅助：跨平台字体栈、可配置的时代标题卡、标签与小药丸徽标。
 * 字体只引用本机已有的通用字体族与系统回退，不加载任何外部字体文件。
 */

import { traceRoundedRect } from './canvas.js';

export const FONT_ZH_SERIF = '"Noto Serif SC","Source Han Serif SC","Songti SC","STSong","SimSun",serif';
export const FONT_ZH_SANS = '"Noto Sans SC","Source Han Sans SC","PingFang SC","Microsoft YaHei","Heiti SC",sans-serif';
export const FONT_EN_SERIF = 'Georgia,"Times New Roman","Noto Serif","Songti SC","SimSun",serif';
export const FONT_EN_SANS = '"Helvetica Neue",Helvetica,Arial,"Noto Sans","Microsoft YaHei",sans-serif';
export const FONT_MONO = '"JetBrains Mono","SF Mono",Consolas,Menlo,"Liberation Mono",monospace';

function normalizeAlign(align, fallback = 'left') {
  return align === 'center' || align === 'right' || align === 'left' ? align : fallback;
}

function alignedLeft(anchor, width, align) {
  if (align === 'center') return anchor - width / 2;
  if (align === 'right') return anchor - width;
  return anchor;
}

function applyFont(ctx, weight, size, family, letterSpacing) {
  ctx.font = `${weight} ${size}px ${family}`;
  if (letterSpacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${letterSpacing}px`;
}

function measureWidth(ctx, text, weight, size, family, letterSpacing = 0) {
  if (!text) return 0;
  applyFont(ctx, weight, size, family, letterSpacing);
  if (typeof ctx.measureText === 'function') {
    const metrics = ctx.measureText(text);
    if (metrics && typeof metrics.width === 'number' && Number.isFinite(metrics.width)) return metrics.width;
  }
  return text.length * size * 0.92;
}

function ornamentMetrics(ornament, eraSize, scale) {
  const style = ornament === true ? 'rule' : typeof ornament === 'string' ? ornament : 'rule';
  if (style === 'dot') return { style, width: eraSize * 0.46, gap: 9 * scale };
  if (style === 'brush') return { style, width: 44 * scale, gap: 10 * scale };
  if (style === 'double') return { style, width: 40 * scale, gap: 11 * scale };
  return { style, width: 34 * scale, gap: 10 * scale };
}

function drawTitleOrnament(ctx, style, left, middleY, width, scale, eraSize, color) {
  ctx.fillStyle = color;
  if (style === 'dot') {
    const cx = left + width / 2;
    const r = Math.min(width, eraSize * 0.46) * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx, middleY - r);
    ctx.lineTo(cx + r, middleY);
    ctx.lineTo(cx, middleY + r);
    ctx.lineTo(cx - r, middleY);
    ctx.closePath();
    ctx.fill();
    return;
  }
  if (style === 'brush') {
    const h = Math.max(2.4, 3.4 * scale);
    ctx.beginPath();
    ctx.moveTo(left, middleY);
    ctx.quadraticCurveTo(left + width * 0.45, middleY - h * 1.15, left + width, middleY - h * 0.2);
    ctx.quadraticCurveTo(left + width * 0.52, middleY + h * 1.1, left, middleY + h * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(left + width + h * 0.4, middleY - h * 0.05, h * 0.5, h * 0.32, -0.12, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (style === 'double') {
    const thick = Math.max(1.6, 2.1 * scale);
    ctx.fillRect(left, middleY - thick - 2.4 * scale, width, thick);
    ctx.fillRect(left, middleY + 2.2 * scale, width * 0.68, Math.max(1.2, 1.5 * scale));
    return;
  }
  const thick = Math.max(2, 2.4 * scale);
  ctx.beginPath();
  traceRoundedRect(ctx, left, middleY - thick * 0.8, width, thick, thick * 0.5);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(left + width + thick * 0.85, middleY - thick * 0.3, thick * 0.52, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * 绘制风格可配置的基础标题卡：中文名、英文名与年代三行，自上而下排版。
 *
 * 定位契约：x 为对齐锚点（左对齐的左缘、居中/右对齐的中心或右缘），y 为中文行的顶缘。
 * 可选参数：ink（主墨色）、accent（强调色）、zhFont/enFont（字体栈）、opacity（整体透明度）、
 * ornament（'rule' | 'double' | 'dot' | 'brush' | 'none' | false | (ctx, layout) => void）、
 * scale、zhSize/enSize/eraSize、zhWeight/enWeight/eraWeight、gapZh/gapEn、
 * enInk/eraInk/ornamentColor、letterSpacing、backdrop { color, alpha, paddingX, paddingY, radius }、
 * shadowColor/shadowBlur/shadowOffsetX/shadowOffsetY。
 * 返回 { x, y, align, width, height, left, top, right, bottom, zh, en, era, ornament } 布局信息。
 */
export function drawTitleCard(ctx, options = {}) {
  const {
    titleZh = '',
    titleEn = '',
    era = '',
    x = 96,
    y = 80,
    align = 'left',
    ink = '#1b1916',
    accent = '#b23a2b',
    zhFont = FONT_ZH_SERIF,
    enFont = FONT_EN_SERIF,
    opacity = 1,
    ornament = 'rule',
    scale = 1,
    zhSize = 48 * scale,
    enSize = 22 * scale,
    eraSize = 18 * scale,
    zhWeight = 700,
    enWeight = 500,
    eraWeight = 500,
    gapZh = 10 * scale,
    gapEn = 7 * scale,
    enInk = null,
    eraInk = null,
    ornamentColor = accent,
    letterSpacing = 0,
    alphaZh = 1,
    alphaEn = 1,
    alphaEra = 1,
    backdrop = null,
    shadowColor = null,
    shadowBlur = 0,
    shadowOffsetX = 0,
    shadowOffsetY = 0,
  } = options;
  const alignMode = normalizeAlign(align);
  const alpha = Math.max(0, Math.min(1, typeof opacity === 'number' ? opacity : 1));
  const baseAlpha = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;

  const zhH = zhSize * 1.12;
  const enH = enSize * 1.22;
  const eraH = eraSize * 1.25;
  ctx.save();
  let zhW = 0;
  let enW = 0;
  let eraW = 0;
  try {
    zhW = measureWidth(ctx, titleZh, zhWeight, zhSize, zhFont, 0);
    enW = measureWidth(ctx, titleEn, enWeight, enSize, enFont, letterSpacing);
    eraW = measureWidth(ctx, era, eraWeight, eraSize, enFont, letterSpacing);
  } finally {
    ctx.restore();
  }

  const hasOrnament = Boolean(era) && ornament !== false && ornament !== null && ornament !== 'none' && ornament !== '';
  const ornamentShape = hasOrnament && typeof ornament !== 'function' ? ornamentMetrics(ornament, eraSize, scale) : null;
  const ruleW = ornamentShape ? ornamentShape.width : 0;
  const ruleGap = ornamentShape ? ornamentShape.gap : 0;
  const eraBlockW = eraW + (ruleW > 0 ? ruleW + ruleGap : 0);

  const zhTop = y;
  const enTop = zhTop + (titleZh ? zhH + gapZh : 0);
  const eraTop = enTop + (titleEn ? enH + gapEn : 0);
  const zhLeft = alignedLeft(x, zhW, alignMode);
  const enLeft = alignedLeft(x, enW, alignMode);
  const eraBlockLeft = alignedLeft(x, eraBlockW, alignMode);
  const eraLeft = eraBlockLeft + (ruleW > 0 ? ruleW + ruleGap : 0);
  const bottom = era ? eraTop + eraH : titleEn ? enTop + enH : titleZh ? zhTop + zhH : y;
  const widest = Math.max(titleZh ? zhW : 0, titleEn ? enW : 0, era ? eraBlockW : 0);
  const minLeft = Math.min(
    titleZh ? zhLeft : Infinity,
    titleEn ? enLeft : Infinity,
    era ? eraBlockLeft : Infinity,
    widest > 0 ? alignedLeft(x, widest, alignMode) : x,
  );
  const maxRight = Math.max(
    titleZh ? zhLeft + zhW : -Infinity,
    titleEn ? enLeft + enW : -Infinity,
    era ? eraBlockLeft + eraBlockW : -Infinity,
    widest > 0 ? alignedLeft(x, widest, alignMode) + widest : x,
  );

  const layout = {
    x,
    y,
    align: alignMode,
    opacity: alpha,
    left: minLeft,
    right: maxRight,
    top: y,
    bottom,
    width: maxRight - minLeft,
    height: bottom - y,
    zh: { text: titleZh, left: zhLeft, top: zhTop, width: zhW, height: zhH, size: zhSize },
    en: { text: titleEn, left: enLeft, top: enTop, width: enW, height: enH, size: enSize },
    era: { text: era, left: eraLeft, top: eraTop, width: eraW, height: eraH, size: eraSize },
    ornament: ornamentShape
      ? { style: ornamentShape.style, left: eraBlockLeft, top: eraTop, width: ruleW, height: eraH }
      : null,
  };
  if (alpha <= 0 || widest <= 0) return layout;

  ctx.save();
  try {
    if (shadowColor) {
      ctx.shadowColor = shadowColor;
      ctx.shadowBlur = shadowBlur;
      ctx.shadowOffsetX = shadowOffsetX;
      ctx.shadowOffsetY = shadowOffsetY;
    }
    if (backdrop) {
      const bd = typeof backdrop === 'string' ? { color: backdrop } : backdrop;
      const padX = bd.paddingX ?? 22 * scale;
      const padY = bd.paddingY ?? 14 * scale;
      const radius = bd.radius ?? 10 * scale;
      ctx.globalAlpha = baseAlpha * alpha * (bd.alpha ?? 1);
      ctx.fillStyle = bd.color ?? 'rgba(248, 242, 228, 0.86)';
      ctx.beginPath();
      traceRoundedRect(ctx, minLeft - padX, y - padY, maxRight - minLeft + padX * 2, bottom - y + padY * 2, radius);
      ctx.fill();
      layout.backdrop = { left: minLeft - padX, top: y - padY, width: maxRight - minLeft + padX * 2, height: bottom - y + padY * 2 };
    }
    if (ornamentShape) {
      ctx.globalAlpha = baseAlpha * alpha;
      const eraMid = eraTop + eraH * 0.52;
      drawTitleOrnament(ctx, ornamentShape.style, eraBlockLeft, eraMid, ruleW, scale, eraSize, ornamentColor);
    }
    ctx.textBaseline = 'top';
    if (titleZh) {
      applyFont(ctx, zhWeight, zhSize, zhFont, 0);
      ctx.globalAlpha = baseAlpha * alpha * alphaZh;
      ctx.fillStyle = ink;
      ctx.textAlign = alignMode;
      ctx.fillText(titleZh, x, zhTop);
    }
    if (titleEn) {
      applyFont(ctx, enWeight, enSize, enFont, letterSpacing);
      ctx.globalAlpha = baseAlpha * alpha * alphaEn;
      ctx.fillStyle = enInk || ink;
      ctx.textAlign = alignMode;
      ctx.fillText(titleEn, x, enTop);
    }
    if (era) {
      applyFont(ctx, eraWeight, eraSize, enFont, letterSpacing);
      ctx.globalAlpha = baseAlpha * alpha * alphaEra;
      ctx.fillStyle = eraInk || ink;
      ctx.textAlign = 'left';
      ctx.fillText(era, eraLeft, eraTop);
    }
    if (typeof ornament === 'function') {
      ctx.globalAlpha = baseAlpha * alpha;
      ornament(ctx, layout);
    }
  } finally {
    ctx.restore();
  }
  return layout;
}

/**
 * 绘制一段带可选描边、字距、对齐与透明度的文字，不改变调用方之后的 ctx 状态。
 * 返回 { width, height, ascent, descent, x, y }。
 */
export function drawLabel(ctx, text, x, y, options = {}) {
  const {
    font = FONT_ZH_SANS,
    size = 18,
    weight = 500,
    color = '#111111',
    stroke = null,
    strokeWidth = 2.5,
    align = 'left',
    baseline = 'alphabetic',
    alpha = 1,
    letterSpacing = 0,
    maxWidth = undefined,
  } = options;
  const baseAlpha = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;
  ctx.save();
  try {
    applyFont(ctx, weight, size, font, letterSpacing);
    ctx.textAlign = normalizeAlign(align);
    ctx.textBaseline = baseline;
    ctx.globalAlpha = baseAlpha * alpha;
    let metrics = null;
    if (typeof ctx.measureText === 'function') metrics = ctx.measureText(String(text ?? ''));
    const width = metrics && typeof metrics.width === 'number' ? metrics.width : String(text ?? '').length * size * 0.92;
    const ascent = metrics && typeof metrics.actualBoundingBoxAscent === 'number' ? metrics.actualBoundingBoxAscent : size * 0.82;
    const descent = metrics && typeof metrics.actualBoundingBoxDescent === 'number' ? metrics.actualBoundingBoxDescent : size * 0.22;
    if (stroke) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = strokeWidth;
      ctx.strokeStyle = stroke;
      if (maxWidth !== undefined) ctx.strokeText(String(text ?? ''), x, y, maxWidth);
      else ctx.strokeText(String(text ?? ''), x, y);
    }
    ctx.fillStyle = color;
    if (maxWidth !== undefined) ctx.fillText(String(text ?? ''), x, y, maxWidth);
    else ctx.fillText(String(text ?? ''), x, y);
    return { width, height: ascent + descent, ascent, descent, x, y };
  } finally {
    ctx.restore();
  }
}

/**
 * 绘制药丸形徽标：底色圆角矩形加居中文字，可另行描边。
 * (x, y) 为对齐锚点，align 控制水平方向，valign 控制垂直方向（默认药丸顶缘）。
 * 返回 { x, y, width, height, right, bottom, textX, textY }。
 */
export function drawPill(ctx, text, x, y, options = {}) {
  const {
    font = FONT_ZH_SANS,
    size = 18,
    weight = 600,
    color = '#ffffff',
    bg = 'rgba(20, 20, 20, 0.82)',
    stroke = null,
    strokeWidth = 1,
    paddingX = 14,
    paddingY = 7,
    radius = null,
    align = 'left',
    valign = 'top',
    alpha = 1,
    letterSpacing = 0,
  } = options;
  const baseAlpha = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;
  ctx.save();
  try {
    applyFont(ctx, weight, size, font, letterSpacing);
    let textWidth = String(text ?? '').length * size * 0.92;
    if (typeof ctx.measureText === 'function') {
      const metrics = ctx.measureText(String(text ?? ''));
      if (metrics && typeof metrics.width === 'number') textWidth = metrics.width;
    }
    const width = textWidth + paddingX * 2;
    const height = size + paddingY * 2;
    const left = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
    const top = valign === 'middle' ? y - height / 2 : valign === 'bottom' ? y - height : y;
    const corner = Math.min(radius ?? height / 2, height / 2, width / 2);
    ctx.globalAlpha = baseAlpha * alpha;
    if (bg) {
      ctx.fillStyle = bg;
      ctx.beginPath();
      traceRoundedRect(ctx, left, top, width, height, corner);
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeWidth;
      ctx.beginPath();
      traceRoundedRect(ctx, left, top, width, height, corner);
      ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text ?? ''), left + width / 2, top + height / 2 + size * 0.04);
    return {
      x: left,
      y: top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      textX: left + width / 2,
      textY: top + height / 2,
    };
  } finally {
    ctx.restore();
  }
}
