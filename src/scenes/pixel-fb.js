/**
 * 私有像素帧缓冲：索引调色板 + 无抗锯齿的硬边栅格方法 + 5×7 点阵字模。
 * 版块 17（8-bit 像素游戏）与版块 18（GIF 动图）共用这一套低分辨率绘制底座；
 * 所有写入只依赖传入参数与固定坐标，不读时间、不加载外部资源。
 */

/** 把 #rrggbb 解析为 [r, g, b]。 */
export function hexToRgb(hex) {
  const h = String(hex).replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((ch) => ch + ch).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** 5×7 点阵字模（大写字母、数字与少量标点）。每行 5 个 0/1 字符对应一个字形像素。 */
const GLYPH_SOURCE = {
  A: '01110 10001 10001 11111 10001 10001 10001',
  B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01110 10001 10000 10000 10000 10001 01110',
  D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111',
  F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01111',
  H: '10001 10001 10001 11111 10001 10001 10001',
  I: '01110 00100 00100 00100 00100 00100 01110',
  J: '00111 00010 00010 00010 00010 10010 01100',
  K: '10001 10010 10100 11000 10100 10010 10001',
  L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001',
  N: '10001 11001 10101 10011 10001 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110',
  P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101',
  R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110',
  T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110',
  V: '10001 10001 10001 10001 10001 01010 00100',
  W: '10001 10001 10001 10101 10101 11011 10001',
  X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100',
  Z: '11111 00001 00010 00100 01000 10000 11111',
  0: '01110 10001 10011 10101 11001 10001 01110',
  1: '00100 01100 00100 00100 00100 00100 01110',
  2: '01110 10001 00001 00010 00100 01000 11111',
  3: '11111 00010 00100 00010 00001 10001 01110',
  4: '00010 00110 01010 10010 11111 00010 00010',
  5: '11111 10000 11110 00001 00001 10001 01110',
  6: '00110 01000 10000 11110 10001 10001 01110',
  7: '11111 00001 00010 00100 01000 01000 01000',
  8: '01110 10001 10001 01110 10001 10001 01110',
  9: '01110 10001 10001 01111 00001 00010 01100',
  ' ': '00000 00000 00000 00000 00000 00000 00000',
  '!': '00100 00100 00100 00100 00100 00000 00100',
  '.': '00000 00000 00000 00000 00000 01100 01100',
  ',': '00000 00000 00000 00000 00110 00100 01000',
  '-': '00000 00000 00000 11111 00000 00000 00000',
  '+': '00000 00100 00100 11111 00100 00100 00000',
  ':': '00000 01100 01100 00000 01100 01100 00000',
  '/': '00001 00001 00010 00100 01000 10000 10000',
  '?': '01110 10001 00001 00010 00100 00000 00100',
  "'": '00100 00100 01000 00000 00000 00000 00000',
  '>': '01000 00100 00010 00001 00010 00100 01000',
  '<': '00010 00100 01000 10000 01000 00100 00010',
  '(': '00010 00100 01000 01000 01000 00100 00010',
  ')': '01000 00100 00010 00010 00010 00100 01000',
  '%': '11001 11010 00010 00100 01000 01011 10011',
  '_': '00000 00000 00000 00000 00000 00000 11111',
  '=': '00000 00000 11111 00000 11111 00000 00000',
  '*': '00000 10101 01110 11111 01110 10101 00000',
  '#': '01010 01010 11111 01010 11111 01010 01010',
  '↑': '00100 01110 10101 00100 00100 00100 00100',
  '★': '00100 00100 11111 01110 01110 10001 00000',
};

const GLYPHS = {};
for (const [key, value] of Object.entries(GLYPH_SOURCE)) {
  GLYPHS[key] = value.split(' ');
}

export const GLYPH_W = 5;
export const GLYPH_H = 7;
export const GLYPH_ADVANCE = 6;

/** 按 5×7 字模测量文本宽度（像素）。 */
export function textWidth(text, scale = 1) {
  const s = String(text ?? '');
  if (!s.length) return 0;
  return (s.length * GLYPH_ADVANCE - 1) * scale;
}

function bayer4(x, y) {
  const xi = x & 3;
  const yi = y & 3;
  const row = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  return (row[yi * 4 + xi] + 0.5) / 16;
}

/** 有序抖动阈值（4×4 Bayer），供渐变分带与网点使用。 */
export function ditherThreshold(x, y) {
  return bayer4(Math.floor(x), Math.floor(y));
}

export class PixelBuffer {
  constructor(width, height, palette) {
    this.w = Math.max(1, Math.floor(width));
    this.h = Math.max(1, Math.floor(height));
    this.palette = palette.map(hexToRgb);
    this.data = new Uint8Array(this.w * this.h);
  }

  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  clear(c) {
    this.data.fill(c & 255);
  }

  px(x, y, c) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    if (xi < 0 || yi < 0 || xi >= this.w || yi >= this.h) return;
    this.data[yi * this.w + xi] = c;
  }

  /** 以像素中心为基准填充矩形 [x, x+w) × [y, y+h)。 */
  rect(x, y, w, h, c) {
    let x0 = Math.floor(x);
    let y0 = Math.floor(y);
    let x1 = Math.floor(x + w);
    let y1 = Math.floor(y + h);
    if (x0 < 0) x0 = 0;
    if (y0 < 0) y0 = 0;
    if (x1 > this.w) x1 = this.w;
    if (y1 > this.h) y1 = this.h;
    if (x1 <= x0 || y1 <= y0) return;
    const data = this.data;
    for (let yy = y0; yy < y1; yy += 1) {
      const row = yy * this.w;
      for (let xx = x0; xx < x1; xx += 1) data[row + xx] = c;
    }
  }

  box(x, y, w, h, c) {
    this.rect(x, y, w, 1, c);
    this.rect(x, y + h - 1, w, 1, c);
    this.rect(x, y, 1, h, c);
    this.rect(x + w - 1, y, 1, h, c);
  }

  hline(x0, x1, y, c) {
    if (x1 < x0) { const t = x0; x0 = x1; x1 = t; }
    this.rect(x0, y, x1 - x0 + 1, 1, c);
  }

  vline(x, y0, y1, c) {
    if (y1 < y0) { const t = y0; y0 = y1; y1 = t; }
    this.rect(x, y0, 1, y1 - y0 + 1, c);
  }

  /** 正方形笔刷粗线；thick 为奇数时以中心像素对齐。 */
  line(x0, y0, x1, y1, c, thick = 1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 1.4));
    const t = Math.max(1, Math.floor(thick));
    const off = Math.floor((t - 1) / 2);
    let lx = NaN;
    let ly = NaN;
    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const x = Math.round(x0 + dx * u) - off;
      const y = Math.round(y0 + dy * u) - off;
      if (x === lx && y === ly) continue;
      lx = x; ly = y;
      this.rect(x, y, t, t, c);
    }
  }

  polyLine(points, c, thick = 1, closed = true) {
    if (!points || points.length < 2) return;
    for (let i = 0; i + 1 < points.length; i += 1) {
      this.line(points[i].x, points[i].y, points[i + 1].x, points[i + 1].y, c, thick);
    }
    if (closed) this.line(points[points.length - 1].x, points[points.length - 1].y, points[0].x, points[0].y, c, thick);
  }

  /** 扫描线填充多边形（奇偶规则，无抗锯齿）。points 为 {x,y} 序列。 */
  poly(points, c) {
    if (!points || points.length < 3) return;
    const n = points.length;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i += 1) {
      if (points[i].y < minY) minY = points[i].y;
      if (points[i].y > maxY) maxY = points[i].y;
    }
    let y0 = Math.max(0, Math.floor(minY));
    let y1 = Math.min(this.h - 1, Math.ceil(maxY));
    if (y1 < y0) return;
    const xs = [];
    for (let y = y0; y <= y1; y += 1) {
      const sy = y + 0.5;
      xs.length = 0;
      for (let i = 0; i < n; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % n];
        if ((a.y <= sy && b.y > sy) || (b.y <= sy && a.y > sy)) {
          xs.push(a.x + ((sy - a.y) / (b.y - a.y)) * (b.x - a.x));
        }
      }
      if (xs.length < 2) continue;
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        let xa = Math.floor(xs[k] + 0.5);
        let xb = Math.floor(xs[k + 1] - 0.5);
        if (xa < 0) xa = 0;
        if (xb > this.w - 1) xb = this.w - 1;
        for (let x = xa; x <= xb; x += 1) this.data[y * this.w + x] = c;
      }
    }
  }

  /** 逐像素着色多边形：colorFn(x, y) 返回颜色索引，返回负数则跳过该像素。 */
  polyShaded(points, colorFn) {
    if (!points || points.length < 3) return;
    const n = points.length;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i += 1) {
      if (points[i].y < minY) minY = points[i].y;
      if (points[i].y > maxY) maxY = points[i].y;
    }
    const y0 = Math.max(0, Math.floor(minY));
    const y1 = Math.min(this.h - 1, Math.ceil(maxY));
    const xs = [];
    for (let y = y0; y <= y1; y += 1) {
      const sy = y + 0.5;
      xs.length = 0;
      for (let i = 0; i < n; i += 1) {
        const a = points[i];
        const b = points[(i + 1) % n];
        if ((a.y <= sy && b.y > sy) || (b.y <= sy && a.y > sy)) {
          xs.push(a.x + ((sy - a.y) / (b.y - a.y)) * (b.x - a.x));
        }
      }
      if (xs.length < 2) continue;
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        let xa = Math.max(0, Math.floor(xs[k] + 0.5));
        const xb = Math.min(this.w - 1, Math.floor(xs[k + 1] - 0.5));
        for (let x = xa; x <= xb; x += 1) {
          const col = colorFn(x, y);
          if (col >= 0) this.data[y * this.w + x] = col;
        }
      }
    }
  }

  /** 像素中心在圆内的实心圆。 */
  disc(cx, cy, r, c) {
    this.ellipse(cx, cy, r, r, c);
  }

  ellipse(cx, cy, rx, ry, c) {
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + ry));
    const irx = 1 / Math.max(0.001, rx * rx);
    const iry = 1 / Math.max(0.001, ry * ry);
    for (let y = y0; y <= y1; y += 1) {
      const dy = y + 0.5 - cy;
      const row = y * this.w;
      for (let x = x0; x <= x1; x += 1) {
        const dx = x + 0.5 - cx;
        if (dx * dx * irx + dy * dy * iry <= 1) this.data[row + x] = c;
      }
    }
  }

  ring(cx, cy, rIn, rOut, c) {
    const x0 = Math.max(0, Math.floor(cx - rOut));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rOut));
    const y0 = Math.max(0, Math.floor(cy - rOut));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + rOut));
    const ro2 = rOut * rOut;
    const ri2 = rIn * rIn;
    for (let y = y0; y <= y1; y += 1) {
      const dy = y + 0.5 - cy;
      const row = y * this.w;
      for (let x = x0; x <= x1; x += 1) {
        const dx = x + 0.5 - cx;
        const d = dx * dx + dy * dy;
        if (d <= ro2 && d > ri2) this.data[row + x] = c;
      }
    }
  }

  /** 像素半圆/弧形带（圆心角 a0→a1，顺时针，可用来画太阳光晕与轮胎高光）。 */
  arc(cx, cy, rIn, rOut, a0, a1, c) {
    const x0 = Math.max(0, Math.floor(cx - rOut));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rOut));
    const y0 = Math.max(0, Math.floor(cy - rOut));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + rOut));
    for (let y = y0; y <= y1; y += 1) {
      const dy = y + 0.5 - cy;
      const row = y * this.w;
      for (let x = x0; x <= x1; x += 1) {
        const dx = x + 0.5 - cx;
        const d = dx * dx + dy * dy;
        if (d > rOut * rOut || d <= rIn * rIn) continue;
        let a = Math.atan2(dy, dx);
        while (a < a0) a += Math.PI * 2;
        if (a <= a1) this.data[row + x] = c;
      }
    }
  }

  /** 两色有序抖动填充：mode = 'checker' | 'bayer' | 'sparse'。 */
  dither(x, y, w, h, cA, cB, mode = 'checker') {
    for (let yy = Math.max(0, Math.floor(y)); yy < Math.min(this.h, Math.floor(y + h)); yy += 1) {
      for (let xx = Math.max(0, Math.floor(x)); xx < Math.min(this.w, Math.floor(x + w)); xx += 1) {
        let useA;
        if (mode === 'checker') useA = ((xx + yy) & 1) === 0;
        else if (mode === 'bayer') useA = bayer4(xx, yy) < 0.5;
        else useA = ((xx & 3) === 0 && (yy & 3) === 0);
        this.data[yy * this.w + xx] = useA ? cA : cB;
      }
    }
  }

  /** 5×7 点阵字。shadow 为投影色索引（右下偏移 1 个字形像素），返回结束列。 */
  text(text, x, y, c, scale = 1, shadow = -1) {
    const s = String(text ?? '').toUpperCase();
    const sc = Math.max(1, Math.floor(scale));
    let cx = Math.floor(x);
    const cy = Math.floor(y);
    if (shadow >= 0) {
      let sx = cx + sc;
      for (const ch of s) {
        const g = GLYPHS[ch] || GLYPHS['?'];
        for (let row = 0; row < GLYPH_H; row += 1) {
          for (let col = 0; col < GLYPH_W; col += 1) {
            if (g[row][col] === '1') this.rect(sx + col * sc, cy + sc + row * sc, sc, sc, shadow);
          }
        }
        sx += GLYPH_ADVANCE * sc;
      }
    }
    for (const ch of s) {
      const g = GLYPHS[ch] || GLYPHS['?'];
      for (let row = 0; row < GLYPH_H; row += 1) {
        for (let col = 0; col < GLYPH_W; col += 1) {
          if (g[row][col] === '1') this.rect(cx + col * sc, cy + row * sc, sc, sc, c);
        }
      }
      cx += GLYPH_ADVANCE * sc;
    }
    return cx;
  }

  /** 带一整圈硬边描边的点阵字（用于叠在任何背景上都必须清楚的弹出字）。 */
  textOutlined(text, x, y, c, scale = 1, outline = 0) {
    const sc = Math.max(1, Math.floor(scale));
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      this.text(text, Math.floor(x) + ox * sc, Math.floor(y) + oy * sc, outline, sc, -1);
    }
    this.text(text, x, y, c, sc, -1);
  }

  /** 把索引缓冲展开为 RGBA（写入传入的 ImageData，尺寸须与本缓冲一致）。 */
  toImageData(imageData) {
    const out = imageData.data;
    const src = this.data;
    const pal = this.palette;
    const count = this.w * this.h;
    for (let i = 0; i < count; i += 1) {
      const rgb = pal[src[i]] || pal[0];
      const o = i * 4;
      out[o] = rgb[0];
      out[o + 1] = rgb[1];
      out[o + 2] = rgb[2];
      out[o + 3] = 255;
    }
  }
}
