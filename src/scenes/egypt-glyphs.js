/**
 * 2 · 古埃及壁画的私有象形符号库：全部为原创几何笔画的虚构“象形字”，
 * 用平涂 + 黑墨勾边绘制。仅供 src/scenes/egypt.js 使用。
 */

export const GLYPH_KEYS = [
  'ankh', 'eye', 'sun', 'water', 'reed', 'basket', 'feather', 'hand', 'loaf', 'bird', 'snake', 'scarab', 'stool', 'moon',
];

const PI = Math.PI;

/**
 * 绘制一个象形符号。x/y 为符号中心，size 为格子边长（符号约占 size 的 80%）。
 * color 为主线条/主色，accent 为平涂点缀色。
 */
export function drawGlyph(ctx, kind, x, y, size, color, accent = '#cf9a34', light = '#f6e8c4') {
  ctx.save();
  ctx.translate(x, y);
  const u = size / 40;
  ctx.scale(u, u);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;

  switch (kind) {
    case 'ankh': {
      ctx.beginPath(); ctx.ellipse(0, -9, 6.8, 8.4, 0, 0, PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -0.6); ctx.lineTo(0, 18); ctx.moveTo(-9.5, 3.5); ctx.lineTo(9.5, 3.5); ctx.stroke();
      break;
    }
    case 'eye': {
      ctx.beginPath();
      ctx.moveTo(-16, 0); ctx.quadraticCurveTo(0, -10, 16, 0); ctx.quadraticCurveTo(0, 9, -16, 0); ctx.closePath();
      ctx.fillStyle = light; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(1.5, 0, 4.2, 0, PI * 2); ctx.fillStyle = color; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-17, -10); ctx.quadraticCurveTo(-2, -19, 17, -11); ctx.lineWidth = 3.4; ctx.stroke();
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-15, 0.5); ctx.quadraticCurveTo(-20, 2, -23, 5); ctx.stroke();
      break;
    }
    case 'sun': {
      ctx.beginPath(); ctx.arc(0, 0, 9.4, 0, PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 3.1, 0, PI * 2); ctx.fillStyle = accent; ctx.fill(); ctx.stroke();
      for (let i = 0; i < 4; i += 1) {
        const a = i * PI / 2 + PI / 4;
        ctx.beginPath(); ctx.arc(Math.cos(a) * 14.2, Math.sin(a) * 14.2, 1.5, 0, PI * 2); ctx.fillStyle = color; ctx.fill();
      }
      break;
    }
    case 'water': {
      ctx.lineWidth = 2.4;
      for (const yy of [-7, 1, 9]) {
        ctx.beginPath();
        for (let i = 0; i <= 8; i += 1) {
          const px = -17 + i * 4.25;
          const py = yy + (i % 2 === 0 ? 0 : -4);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      break;
    }
    case 'reed': {
      ctx.beginPath();
      ctx.moveTo(-1, 18); ctx.quadraticCurveTo(-13, 2, 3, -19); ctx.quadraticCurveTo(13, 0, -1, 18); ctx.closePath();
      ctx.fillStyle = accent; ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-1, 16); ctx.quadraticCurveTo(1, 0, 3, -16); ctx.stroke();
      break;
    }
    case 'basket': {
      ctx.beginPath(); ctx.moveTo(-15, -3); ctx.lineTo(15, -3); ctx.quadraticCurveTo(13, 9, 0, 10); ctx.quadraticCurveTo(-13, 9, -15, -3); ctx.closePath();
      ctx.fillStyle = accent; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-10, -3); ctx.quadraticCurveTo(0, -17, 10, -3); ctx.lineWidth = 2.6; ctx.stroke();
      ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-11, 2); ctx.lineTo(11, 2); ctx.stroke();
      break;
    }
    case 'feather': {
      ctx.beginPath();
      ctx.moveTo(-3, 18); ctx.quadraticCurveTo(-13, 1, -1, -19); ctx.quadraticCurveTo(11, -2, 4, 16); ctx.quadraticCurveTo(0, 20, -3, 18); ctx.closePath();
      ctx.fillStyle = accent; ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-1, 15); ctx.quadraticCurveTo(1, 0, -1, -15); ctx.stroke();
      break;
    }
    case 'hand': {
      ctx.beginPath();
      ctx.moveTo(-18, 4); ctx.lineTo(-7, 3); ctx.lineTo(-6, -4); ctx.quadraticCurveTo(-2, -8, 3, -5); ctx.lineTo(8, -6);
      ctx.lineTo(18, -4); ctx.lineTo(19, 1); ctx.lineTo(9, 3); ctx.lineTo(15, 4); ctx.lineTo(14, 9); ctx.lineTo(2, 10); ctx.lineTo(-7, 13); ctx.lineTo(-18, 12); ctx.closePath();
      ctx.fillStyle = accent; ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-2, -3); ctx.lineTo(7, -2); ctx.moveTo(1, 2); ctx.lineTo(10, 2); ctx.stroke();
      break;
    }
    case 'loaf': {
      ctx.beginPath(); ctx.moveTo(-13, 8); ctx.arc(0, 8, 13, PI, 0); ctx.closePath();
      ctx.fillStyle = accent; ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-17, 8); ctx.lineTo(17, 8); ctx.stroke();
      break;
    }
    case 'bird': {
      ctx.beginPath(); ctx.ellipse(-2, 4, 12.5, 8.4, -0.15, 0, PI * 2); ctx.fillStyle = light; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(8.6, -7, 5.6, 0, PI * 2); ctx.fillStyle = light; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(13.5, -8.5); ctx.lineTo(26, -4.5); ctx.lineTo(14, -2.5); ctx.closePath(); ctx.fillStyle = accent; ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-2, 11); ctx.lineTo(-3, 18); ctx.moveTo(3, 11); ctx.lineTo(4, 18); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-13, 1); ctx.lineTo(-19, -2); ctx.lineTo(-13, 6); ctx.closePath(); ctx.fillStyle = accent; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(9.6, -8, 1.4, 0, PI * 2); ctx.fillStyle = color; ctx.fill();
      // 翅膀弧
      ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-3, 3, 8, -0.5, 0.9); ctx.stroke();
      break;
    }
    case 'snake': {
      ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(-18, 9); ctx.bezierCurveTo(-12, -5, -6, -5, 0, 4); ctx.bezierCurveTo(6, 13, 11, 3, 14, -5); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(16, -7, 4.6, 3.3, -0.35, 0, PI * 2); ctx.fillStyle = color; ctx.fill();
      ctx.beginPath(); ctx.arc(17, -8, 1.3, 0, PI * 2); ctx.fillStyle = light; ctx.fill();
      break;
    }
    case 'scarab': {
      ctx.beginPath(); ctx.ellipse(0, 2, 8.2, 11, 0, 0, PI * 2); ctx.fillStyle = accent; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -10.5, 5.2, PI, 0); ctx.fillStyle = color; ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2.4;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(s * 7, -4); ctx.lineTo(s * 16, -9); ctx.moveTo(s * 8, 2); ctx.lineTo(s * 17, 2); ctx.moveTo(s * 7, 8); ctx.lineTo(s * 15, 14); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, 12); ctx.lineWidth = 1.8; ctx.stroke();
      break;
    }
    case 'stool': {
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.rect(-15, -4, 30, 7); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.moveTo(-10, 3); ctx.lineTo(-11, 17); ctx.moveTo(10, 3); ctx.lineTo(11, 17); ctx.stroke();
      ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-11, 11); ctx.lineTo(11, 11); ctx.stroke();
      break;
    }
    case 'moon': {
      ctx.beginPath();
      ctx.moveTo(4, -13); ctx.quadraticCurveTo(-16, -8, -8, 8); ctx.quadraticCurveTo(0, 15, 11, 8);
      ctx.quadraticCurveTo(-3, 3, 4, -13); ctx.closePath();
      ctx.fillStyle = accent; ctx.fill(); ctx.stroke();
      break;
    }
    default: {
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, PI * 2); ctx.stroke();
    }
  }
  ctx.restore();
}
