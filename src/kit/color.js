/**
 * 颜色辅助：把十六进制、rgb()/rgba()、hsl()/hsla() 颜色与透明度组合成 rgba()/hsla() 字符串。
 */

import { clamp } from './math.js';

function formatNumber(value, digits = 4) {
  return String(Number(value.toFixed(digits)));
}

/** 把 #rgb、#rgba、#rrggbb、#rrggbbaa 解析为 { r, g, b, a }（0～255 与 0～1）；失败返回 null。 */
export function parseHexColor(color) {
  if (typeof color !== 'string') return null;
  const match = /^#([0-9a-f]{3,8})$/i.exec(color.trim());
  if (!match) return null;
  let hex = match[1];
  if (hex.length === 3 || hex.length === 4) hex = hex.split('').map((ch) => ch + ch).join('');
  if (hex.length === 6) hex += 'ff';
  if (hex.length !== 8) return null;
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
    a: parseInt(hex.slice(6, 8), 16) / 255,
  };
}

function splitColorArgs(body) {
  const parts = body.includes(',') ? body.split(',') : body.split(/\s+/);
  return parts.flatMap((part) => part.split('/')).map((part) => part.trim()).filter(Boolean);
}

/**
 * 给颜色叠加透明度并输出 CSS 颜色字符串。支持 #hex、rgb()/rgba()、hsl()/hsla()；
 * 已有的 alpha 会与传入 alpha 相乘。无法解析的颜色在 alpha 为 1 时原样返回。
 */
export function hexAlpha(color, alpha = 1) {
  if (typeof color !== 'string') return color;
  const factor = clamp(typeof alpha === 'number' && Number.isFinite(alpha) ? alpha : 1, 0, 1);
  const text = color.trim();
  const hex = parseHexColor(text);
  if (hex) {
    return `rgba(${hex.r},${hex.g},${hex.b},${formatNumber(hex.a * factor)})`;
  }
  const rgbMatch = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (rgbMatch) {
    const parts = splitColorArgs(rgbMatch[1]);
    if (parts.length >= 3) {
      const [r, g, b] = parts.slice(0, 3).map((part) => Math.round(Number.parseFloat(part)));
      const rawAlpha = parts.length >= 4 ? parts[3] : null;
      const own = rawAlpha === null
        ? 1
        : rawAlpha.endsWith('%') ? clamp(Number.parseFloat(rawAlpha) / 100, 0, 1) : clamp(Number.parseFloat(rawAlpha), 0, 1);
      if ([r, g, b, own].every(Number.isFinite)) {
        return `rgba(${r},${g},${b},${formatNumber(own * factor)})`;
      }
    }
  }
  const hslMatch = /^hsla?\(([^)]+)\)$/i.exec(text);
  if (hslMatch) {
    const parts = splitColorArgs(hslMatch[1]);
    if (parts.length >= 3) {
      const rawAlpha = parts.length >= 4 ? parts[3] : null;
      const own = rawAlpha === null
        ? 1
        : rawAlpha.endsWith('%') ? clamp(Number.parseFloat(rawAlpha) / 100, 0, 1) : clamp(Number.parseFloat(rawAlpha), 0, 1);
      if (Number.isFinite(own)) {
        return `hsla(${parts[0]},${parts[1]},${parts[2]},${formatNumber(own * factor)})`;
      }
    }
  }
  return text;
}

/** 两个十六进制颜色按 t∈[0,1] 线性混合，返回 rgb() 字符串。 */
export function mixColor(from, to, t = 0.5) {
  const a = parseHexColor(from);
  const b = parseHexColor(to);
  if (!a || !b) return t < 0.5 ? from : to;
  const k = clamp(t, 0, 1);
  const r = Math.round(a.r + (b.r - a.r) * k);
  const g = Math.round(a.g + (b.g - a.g) * k);
  const bl = Math.round(a.b + (b.b - a.b) * k);
  return `rgb(${r},${g},${bl})`;
}
