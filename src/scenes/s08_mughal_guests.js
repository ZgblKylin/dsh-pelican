/**
 * s08 莫卧儿细密画：三位多视点宾客的离屏精灵（俯视 / 平视 / 侧视）。
 * 每个函数在已 translate(110,130) 的 220×260 画布上作画（局部坐标原点为人物视觉中心）。
 * 纯确定性矢量笔触：宝石色平涂 + 金线 + 发丝勾边。
 */
const TAU_ = Math.PI * 2;
const INK = '#2b1a0e';
const GOLD = '#c8962f', GOLD_L = '#f2d27a', GOLD_D = '#8e621b';
const IVORY = '#fbf3df', IVORY_D = '#e8d8b5';
const SKIN = '#edc696', SKIN_D = '#d5a570';
const VERM = '#c13a23', VERM_D = '#8f2818', LAPIS = '#234485';
const PEACOCK = '#0f5a4b', EMER = '#1b7654', TURQ = '#2e9aa3', SAFFRON = '#e7b44f', ROSE = '#d37f88';

function disc(g, x, y, r, fill, stroke, lw) { g.beginPath(); g.arc(x, y, r, 0, TAU_); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); } }
function ell(g, x, y, rx, ry, rot, fill, stroke, lw) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU_); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1; g.stroke(); } }
function flower(g, x, y, r, pc, cc, n) { n = n || 5; for (let i = 0; i < n; i++) { const a = (i / n) * TAU_ - Math.PI / 2; disc(g, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.48, pc, INK, Math.max(0.7, r * 0.12)); } disc(g, x, y, r * 0.36, cc, INK, Math.max(0.6, r * 0.1)); }
function rosette(g, x, y, r, n, ca, cb, cc) { n = n || 10; for (let i = 0; i < n; i++) { const a = (i / n) * TAU_; ell(g, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.42, r * 0.2, a, i % 2 ? ca : cb, INK, 0.9); } disc(g, x, y, r * 0.27, cc, INK, 1.2); disc(g, x - r * 0.08, y - r * 0.08, r * 0.1, 'rgba(255,245,220,0.75)'); }
function leafShape(g, bx, by, tx, ty, w) { const dx = tx - bx, dy = ty - by, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + dx * 0.38 + nx * w, by + dy * 0.38 + ny * w, tx, ty); g.quadraticCurveTo(bx + dx * 0.42 - nx * w, by + dy * 0.42 - ny * w, bx, by); g.closePath(); }
function ribbon(g, pts, widths, fill, stroke, lw) { const n = pts.length; const L = [], R = []; for (let i = 0; i < n; i++) { const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const w = (Array.isArray(widths) ? widths[i] : widths) / 2; L.push([p[0] - dy * w, p[1] + dx * w]); R.push([p[0] + dy * w, p[1] - dx * w]); } g.beginPath(); g.moveTo(L[0][0], L[0][1]); for (let i = 1; i < n; i++) g.lineTo(L[i][0], L[i][1]); for (let i = n - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.stroke(); }
function goldVine(g, pts, amp) { // 沿折线做细金藤
  g.strokeStyle = GOLD; g.lineWidth = 1.3; g.beginPath();
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const n = Math.max(2, Math.floor(l / 8));
    for (let k = 0; k <= n; k++) { const u = k / n; const off = Math.sin((i + u) * 2.4) * (amp || 1.8); const x = a[0] + dx * u + nx * off, y = a[1] + dy * u + ny * off; if (i === 0 && k === 0) g.moveTo(x, y); else g.lineTo(x, y); }
  }
  g.stroke();
}

/* ============================ 俯视：从头顶看下去的贵人 ============================ */
export function drawGuestTop(g) {
  // 坐毯
  ell(g, 0, 70, 82, 28, 0, '#8f2f24', INK, 1.6);
  ell(g, 0, 70, 82, 28, 0, null, GOLD, 3);
  ell(g, 0, 70, 71, 21, 0, null, GOLD_L, 1.3);
  for (let i = -3; i <= 3; i++) { g.save(); g.translate(i * 18, 84 - Math.abs(i) * 1.3); g.rotate(Math.PI / 4); g.fillStyle = GOLD_L; g.fillRect(-2.6, -2.6, 5.2, 5.2); g.restore(); }
  g.strokeStyle = GOLD_L; g.lineWidth = 1.2; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 18 - 6, 59); g.lineTo(i * 18, 56); g.lineTo(i * 18 + 6, 59); g.stroke(); }
  // 盘腿（俯视的缠头下装）
  g.beginPath(); g.moveTo(-46, 42); g.bezierCurveTo(-74, 50, -72, 86, -34, 93); g.quadraticCurveTo(0, 102, 34, 93); g.bezierCurveTo(72, 86, 74, 50, 46, 42); g.closePath();
  g.fillStyle = SAFFRON; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.4; g.stroke();
  g.save(); g.clip(); g.strokeStyle = GOLD_D; g.lineWidth = 1.5; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 22 - 8, 50); g.quadraticCurveTo(i * 26, 76, i * 18 + 14, 96); g.stroke(); } g.fillStyle = VERM; for (let i = -2; i <= 2; i++) disc(g, i * 24, 85, 2.3, VERM); g.restore();
  // 袍身（俯视的椭圆肩膀）
  ell(g, 0, 24, 51, 42, 0, PEACOCK, INK, 2.8);
  g.save(); g.beginPath(); g.ellipse(0, 24, 51, 42, 0, 0, TAU_); g.clip();
  g.strokeStyle = 'rgba(242,210,122,0.8)'; g.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(-34 + i * 15, 34, 9, 0.3, 2.5); g.stroke(); }
  for (let i = 0; i < 14; i++) { const a = i * 2.3, rr = 12 + (i % 4) * 7; disc(g, Math.cos(a) * rr * 1.4, 16 + Math.sin(a) * rr, 1.7, GOLD_L); }
  // 斜披朱红绶带
  g.save(); g.rotate(-0.5); g.fillStyle = VERM; g.fillRect(-64, 4, 128, 13); g.strokeStyle = GOLD_L; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-64, 8); g.lineTo(64, 8); g.moveTo(-64, 13); g.lineTo(64, 13); g.stroke(); g.restore();
  g.restore();
  ell(g, 0, 24, 51, 42, 0, null, INK, 2.8);
  // 肩臂与手
  for (const s of [-1, 1]) {
    g.save(); g.scale(s, 1);
    ribbon(g, [[-30, 0], [-52, 18], [-60, 48], [-52, 64]], [22, 20, 17, 15], '#0d4d41', INK, 2.4);
    g.save(); g.translate(-56, 61); g.rotate(0.2); g.fillStyle = GOLD; g.fillRect(-10, -4, 20, 8); g.strokeStyle = INK; g.lineWidth = 1.6; g.strokeRect(-10, -4, 20, 8); g.restore();
    ell(g, -48, 73, 11, 10, 0, SKIN, INK, 2);
    g.strokeStyle = INK; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-55, 72); g.lineTo(-45, 74); g.moveTo(-54, 76); g.lineTo(-44, 78); g.stroke();
    disc(g, -44, 74, 2.4, GOLD, INK, 0.9);
    g.restore();
  }
  // 脸（俯视，缩短）
  ell(g, 0, -12, 20, 17, 0, SKIN, INK, 2.2);
  g.beginPath(); g.moveTo(-15, -8); g.quadraticCurveTo(-20, 6, 0, 14); g.quadraticCurveTo(20, 6, 15, -8); g.quadraticCurveTo(0, -1, -15, -8); g.closePath(); g.fillStyle = '#2a1a10'; g.fill();
  g.beginPath(); g.moveTo(-3, -22); g.lineTo(-5, -8); g.quadraticCurveTo(0, -4, 5, -8); g.lineTo(3, -22); g.closePath(); g.fillStyle = SKIN_D; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.3; g.stroke();
  for (const s of [-1, 1]) { g.strokeStyle = INK; g.lineWidth = 2.2; g.beginPath(); g.moveTo(s * 6 - 4, -15); g.quadraticCurveTo(s * 7.5, -18.5, s * 6 + 4, -15.5); g.stroke(); disc(g, s * 7, -14.6, 1.5, INK); g.beginPath(); g.moveTo(s * 4, -21); g.quadraticCurveTo(s * 8, -23.5, s * 12, -21); g.lineWidth = 1.5; g.stroke(); }
  // 头巾（俯视大圆）
  ell(g, 0, -44, 37, 33, 0, IVORY, INK, 2.8);
  g.save(); g.beginPath(); g.ellipse(0, -44, 37, 33, 0, 0, TAU_); g.clip();
  g.strokeStyle = GOLD; g.lineWidth = 2; for (let i = 0; i < 18; i++) { const a = i * 0.36, rr = 3 + i * 1.6; g.beginPath(); g.arc(0, -44, rr, a, a + 1.1); g.stroke(); }
  g.strokeStyle = VERM; g.lineWidth = 5; g.beginPath(); g.moveTo(-40, -32); g.quadraticCurveTo(0, -54, 40, -32); g.stroke();
  g.strokeStyle = GOLD_L; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-40, -28); g.quadraticCurveTo(0, -50, 40, -28); g.stroke();
  g.restore();
  ell(g, 0, -44, 37, 33, 0, null, INK, 2.8);
  ell(g, 0, -44, 40, 36, 0, null, GOLD, 2.4);
  // 头巾顶珠
  rosette(g, 0, -44, 12, 10, VERM, IVORY, TURQ);
  disc(g, 0, -44, 3.2, GOLD_L, INK, 1);
  // 插在头巾正面（下方）的翎羽
  leafShape(g, -3, -18, -12, 6, 6); g.fillStyle = '#f4ecd5'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.8; g.stroke();
  g.strokeStyle = GOLD_D; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-3, -18); g.lineTo(-12, 6); g.stroke();
  ell(g, -10, -1, 4.6, 5.6, 0.15, TURQ, INK, 1.5); ell(g, -10, -1, 2.4, 3, 0.15, LAPIS); disc(g, -10, -1, 1.2, GOLD_L);
  // 头巾正面宝石
  g.save(); g.translate(0, -20); g.fillStyle = GOLD; g.beginPath(); g.moveTo(-10, 0); g.quadraticCurveTo(0, 10, 10, 0); g.lineTo(0, -6); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); disc(g, 0, 1, 3.6, VERM, INK, 1); disc(g, -1, 0, 1, '#ffe3c2'); g.restore();
}

/* ============================ 平视：正面朝向观者的贵人 ============================ */
export function drawGuestEye(g) {
  // 长袍
  g.beginPath(); g.moveTo(-30, -34); g.quadraticCurveTo(-48, -28, -46, -4); g.quadraticCurveTo(-56, 44, -61, 96); g.lineTo(61, 96); g.quadraticCurveTo(56, 44, 46, -4); g.quadraticCurveTo(48, -28, 30, -34); g.closePath();
  g.fillStyle = VERM; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.8; g.stroke();
  g.save(); g.clip();
  // 金线花卉提花
  for (let r = 0; r < 7; r++) for (let c = 0; c < 6; c++) { const x = -44 + c * 18 + (r % 2) * 9, y = -20 + r * 18; if (c % 2 === 0) { flower(g, x, y, 4.2, 'rgba(242,210,122,0.9)', 'rgba(242,210,122,0.9)', 5); } else { leafShape(g, x, y, x + 7, y - 6, 2.4); g.fillStyle = 'rgba(242,210,122,0.8)'; g.fill(); leafShape(g, x, y, x - 7, y + 6, 2.4); g.fill(); } }
  // 前襟金边与纽扣
  g.strokeStyle = GOLD; g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, -34); g.quadraticCurveTo(3, 20, 11, 96); g.stroke();
  g.strokeStyle = GOLD_L; g.lineWidth = 1.1; g.beginPath(); g.moveTo(-2, -34); g.quadraticCurveTo(1, 20, 8, 96); g.stroke();
  for (let i = 0; i < 7; i++) disc(g, 2 + i * 1.2, -14 + i * 14, 2.5, GOLD_L, INK, 0.8);
  g.restore();
  // 腰带（锦缎帕特卡）
  g.beginPath(); g.rect(-46, 26, 93, 18); g.fillStyle = TURQ; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.2; g.stroke();
  g.strokeStyle = GOLD_L; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-44, 31); g.lineTo(45, 31); g.moveTo(-44, 39); g.lineTo(45, 39); g.stroke();
  for (let i = -3; i <= 3; i++) { g.save(); g.translate(i * 12, 35); g.rotate(Math.PI / 4); g.fillStyle = i % 2 ? VERM : GOLD; g.fillRect(-2.8, -2.8, 5.6, 5.6); g.restore(); }
  // 腰带结与穗子
  ell(g, 41, 35, 7, 8, 0, GOLD, INK, 1.8);
  g.strokeStyle = GOLD; g.lineWidth = 2; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(42 + i * 2, 42); g.quadraticCurveTo(48 + i * 4, 58, 44 + i * 5, 70); g.stroke(); }
  for (let i = 0; i < 3; i++) disc(g, 44 + i * 5, 72, 2.6, VERM, INK, 0.8);
  // 双袖与交叠的手
  for (const s of [-1, 1]) {
    g.save(); g.scale(s, 1);
    ribbon(g, [[-38, -24], [-52, 4], [-30, 26], [-15, 31]], [22, 19, 15, 12], '#a52f1e', INK, 2.4);
    g.save(); g.translate(-20, 29); g.rotate(0.5); g.fillStyle = GOLD; g.fillRect(-6, -7, 12, 14); g.strokeStyle = INK; g.lineWidth = 1.6; g.strokeRect(-6, -7, 12, 14); g.restore();
    g.restore();
  }
  ell(g, -7, 33, 10, 7, 0.1, SKIN, INK, 1.9); ell(g, 8, 33, 10, 7, -0.1, SKIN, INK, 1.9);
  g.strokeStyle = INK; g.lineWidth = 1.1; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-13 + i * 4, 31); g.lineTo(-12 + i * 4, 36); g.stroke(); }
  // 手中莲花
  g.strokeStyle = '#2c6c47'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(0, 30); g.quadraticCurveTo(4, 14, 0, 2); g.stroke();
  for (let i = 0; i < 3; i++) { ell(g, -1 + (i - 1) * 6, 2 + Math.abs(i - 1) * 1.5, 4.4, 9, (i - 1) * 0.5, i === 1 ? '#f7efe0' : ROSE, INK, 1.4); }
  disc(g, 0, 2, 3, GOLD, INK, 1);
  // 颈与项链
  g.fillStyle = SKIN; g.fillRect(-10, -45, 20, 14); g.strokeStyle = INK; g.lineWidth = 1.8; g.strokeRect(-10, -45, 20, 14);
  for (let row = 0; row < 2; row++) { for (let i = 0; i < 13; i++) { const u = i / 12; const x = -23 + u * 46, y = -34 + row * 4 + Math.sin(u * Math.PI) * (8 - row * 2); disc(g, x, y, 2.5, row ? GOLD_L : '#fffaf0', INK, 0.8); } }
  g.save(); g.translate(0, -18); g.fillStyle = GOLD; g.beginPath(); g.moveTo(-6, -4); g.quadraticCurveTo(0, 12, 6, -4); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); disc(g, 0, 1, 3.4, VERM, INK, 1); g.restore();
  // 头与双耳
  ell(g, -22, -64, 4.6, 7, 0, SKIN, INK, 1.9); ell(g, 22, -64, 4.6, 7, 0, SKIN, INK, 1.9);
  ell(g, 0, -64, 21, 25, 0, SKIN, INK, 2.5);
  // 络腮胡
  g.beginPath(); g.moveTo(-19, -58); g.quadraticCurveTo(-22, -40, 0, -32); g.quadraticCurveTo(22, -40, 19, -58); g.quadraticCurveTo(11, -48, 4, -50); g.quadraticCurveTo(-4, -50, -11, -49); g.closePath(); g.fillStyle = '#2a1a10'; g.fill();
  g.strokeStyle = '#2a1a10'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-13, -55); g.quadraticCurveTo(-7, -50, -2, -54); g.moveTo(13, -55); g.quadraticCurveTo(7, -50, 2, -54); g.stroke();
  // 眼（杏仁形 + 眼线），目光斜向鹈鹕
  for (const s of [-1, 1]) {
    ell(g, s * 8.5, -68, 5.6, 3.6, 0, '#fffaf0', INK, 1.7);
    disc(g, s * 8.5 - 1.6, -67.6, 2.4, '#4a2c13', INK, 0.7); disc(g, s * 8.5 - 2.3, -68.3, 0.8, '#fff');
    g.strokeStyle = INK; g.lineWidth = 2.2; g.beginPath(); g.moveTo(s * 15, -69.5); g.quadraticCurveTo(s * 8.5, -73.5, s * 3, -69.5); g.stroke();
    g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(s * 14.6, -69.8); g.lineTo(s * 19, -72.4); g.stroke();
    g.strokeStyle = INK; g.lineWidth = 1.7; g.beginPath(); g.moveTo(s * 3.5, -76); g.quadraticCurveTo(s * 8.5, -79.5, s * 14, -76.5); g.stroke();
  }
  // 鼻与唇
  g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-1, -70); g.quadraticCurveTo(-3, -60, -3.5, -57); g.quadraticCurveTo(0, -55, 3.5, -57); g.stroke();
  g.strokeStyle = '#7a2a22'; g.lineWidth = 2; g.beginPath(); g.moveTo(-5, -51); g.quadraticCurveTo(0, -48.5, 5, -51); g.stroke();
  // 额间朱砂点
  disc(g, 0, -84, 2.6, VERM); disc(g, 0, -84, 1, GOLD_L);
  // 头巾
  ell(g, 0, -90, 35, 25, 0, IVORY, INK, 2.7);
  g.save(); g.beginPath(); g.ellipse(0, -90, 35, 25, 0, 0, TAU_); g.clip();
  g.strokeStyle = GOLD; g.lineWidth = 2; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 11 - 14, -116); g.quadraticCurveTo(i * 12, -92, i * 13 + 8, -62); g.stroke(); }
  g.strokeStyle = VERM; g.lineWidth = 5.5; g.beginPath(); g.moveTo(-40, -84); g.quadraticCurveTo(0, -99, 40, -84); g.stroke();
  g.strokeStyle = GOLD_L; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-40, -80); g.quadraticCurveTo(0, -95, 40, -80); g.stroke();
  g.restore();
  ell(g, 0, -90, 35, 25, 0, null, INK, 2.7);
  // 头巾飘带（右侧）
  g.beginPath(); g.moveTo(26, -96); g.quadraticCurveTo(50, -84, 42, -62); g.quadraticCurveTo(34, -70, 26, -80); g.closePath(); g.fillStyle = VERM; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
  // 头巾宝石与孔雀翎
  leafShape(g, 2, -100, 10, -124, 5); g.fillStyle = '#f6efdb'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.8; g.stroke();
  g.strokeStyle = GOLD; g.lineWidth = 1.2; g.beginPath(); g.moveTo(2, -100); g.lineTo(10, -124); g.stroke();
  ell(g, 7.6, -115, 4, 5, 0.3, TURQ, INK, 1.5); ell(g, 7.6, -115, 2.1, 2.8, 0.3, LAPIS); disc(g, 7.6, -115, 1.1, GOLD_L);
  rosette(g, -4, -88, 12, 10, GOLD, IVORY, VERM);
  g.strokeStyle = GOLD; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-14, -83); g.quadraticCurveTo(-4, -78, 6, -83); g.stroke();
  for (let i = -1; i <= 1; i++) disc(g, i * 6 - 1, -81 + Math.abs(i) * 2.5, 2.2, '#fffaf0', INK, 0.8);
  // 耳坠
  for (const s of [-1, 1]) { disc(g, s * 22, -55, 4.6, GOLD, INK, 1.4); disc(g, s * 22, -48, 3.4, '#fffaf0', INK, 1); }
}

/* ============================ 侧视：严格侧脸、面向左侧的贵人 ============================ */
export function drawGuestProfile(g) {
  // 尖头鞋
  g.beginPath(); g.moveTo(-46, 97); g.quadraticCurveTo(-30, 90, -8, 96); g.lineTo(32, 96); g.quadraticCurveTo(40, 103, 24, 104); g.lineTo(-38, 104); g.quadraticCurveTo(-48, 103, -46, 97); g.closePath(); g.fillStyle = '#7d4221'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
  // 长袍侧面
  g.beginPath(); g.moveTo(-22, -36); g.quadraticCurveTo(-36, -28, -35, -2); g.quadraticCurveTo(-45, 40, -51, 96); g.lineTo(54, 96); g.quadraticCurveTo(52, 40, 41, 2); g.quadraticCurveTo(44, -30, 23, -36); g.closePath();
  g.fillStyle = PEACOCK; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.8; g.stroke();
  g.save(); g.clip();
  for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) { const x = -44 + c * 16 + (r % 2) * 8, y = -18 + r * 17; if ((c + r) % 3 === 0) flower(g, x, y, 4, 'rgba(242,210,122,0.9)', 'rgba(242,210,122,0.9)', 5); else { g.strokeStyle = 'rgba(242,210,122,0.6)'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, 4, 0.4, 2.2); g.stroke(); } }
  g.strokeStyle = GOLD; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-18, -34); g.quadraticCurveTo(-25, 20, -40, 96); g.stroke();
  g.strokeStyle = GOLD_L; g.lineWidth = 1.1; g.beginPath(); g.moveTo(-15, -34); g.quadraticCurveTo(-22, 20, -36, 96); g.stroke();
  for (let i = 0; i < 7; i++) disc(g, -22 - i * 2.4, -18 + i * 14, 2.5, GOLD_L, INK, 0.8);
  g.restore();
  // 腰带与佩刀
  g.beginPath(); g.rect(-40, 26, 87, 18); g.fillStyle = SAFFRON; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.2; g.stroke();
  g.strokeStyle = VERM; g.lineWidth = 4; g.beginPath(); g.moveTo(-38, 35); g.lineTo(44, 35); g.stroke();
  for (let i = 0; i < 8; i++) disc(g, -32 + i * 10.5, 35, 2, GOLD_L);
  g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); g.moveTo(30, 36); g.quadraticCurveTo(48, 60, 42, 86); g.stroke();
  g.strokeStyle = GOLD; g.lineWidth = 4.4; g.beginPath(); g.moveTo(30, 36); g.quadraticCurveTo(48, 60, 42, 86); g.stroke();
  ell(g, 30, 32, 7, 10, -0.5, VERM, INK, 1.8); disc(g, 30, 30, 2.4, GOLD_L);
  // 抬起的手与莲花
  ribbon(g, [[-12, -24], [-34, 4], [-42, -26]], [22, 18, 14], '#0c5040', INK, 2.4);
  g.save(); g.translate(-43, -32); g.rotate(-0.7); g.fillStyle = GOLD; g.fillRect(-8, -4, 16, 8); g.strokeStyle = INK; g.lineWidth = 1.6; g.strokeRect(-8, -4, 16, 8); g.restore();
  ell(g, -45, -38, 9, 8, 0, SKIN, INK, 1.9);
  g.strokeStyle = '#2c6c47'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-49, -41); g.quadraticCurveTo(-62, -52, -58, -68); g.stroke();
  for (let i = 0; i < 3; i++) { ell(g, -60 + (i - 1) * 6, -70 - Math.abs(i - 1) * 2, 4.4, 9, (i - 1) * 0.55, i === 1 ? '#f7efe0' : ROSE, INK, 1.4); }
  disc(g, -59, -69, 3, GOLD, INK, 1);
  // 颈
  g.fillStyle = SKIN; g.beginPath(); g.moveTo(-14, -46); g.lineTo(16, -46); g.lineTo(14, -30); g.lineTo(-10, -30); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.8; g.stroke();
  // 侧脸
  g.beginPath();
  g.moveTo(-8, -86); g.quadraticCurveTo(-24, -84, -23, -70);
  g.quadraticCurveTo(-29, -64, -33, -58); g.quadraticCurveTo(-25, -55, -25, -51);
  g.quadraticCurveTo(-28, -48, -24, -45); g.quadraticCurveTo(-24, -38, -12, -36);
  g.quadraticCurveTo(10, -34, 18, -50); g.quadraticCurveTo(26, -68, 14, -86); g.closePath();
  g.fillStyle = SKIN; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.4; g.stroke();
  // 耳朵与耳坠
  ell(g, 9, -64, 5.2, 8, 0.2, SKIN, INK, 1.9); ell(g, 9, -65, 2.6, 4.6, 0.2, SKIN_D);
  disc(g, 9, -53, 4.6, GOLD, INK, 1.4); disc(g, 9, -46.5, 3.2, '#fffaf0', INK, 1);
  // 胡须
  g.beginPath(); g.moveTo(-15, -55); g.quadraticCurveTo(-18, -43, -11, -36); g.quadraticCurveTo(8, -34, 16, -48); g.quadraticCurveTo(8, -46, 3, -52); g.quadraticCurveTo(-5, -43, -10, -44); g.closePath(); g.fillStyle = '#2a1a10'; g.fill();
  g.strokeStyle = '#2a1a10'; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(-24, -52); g.quadraticCurveTo(-18, -50, -19, -46); g.stroke();
  // 眼与眉（侧脸杏仁眼，望向左方）
  ell(g, -13, -67, 6.4, 3.8, 0.06, '#fffaf0', INK, 1.7);
  disc(g, -15.4, -66.6, 2.5, '#4a2c13', INK, 0.7); disc(g, -16.2, -67.4, 0.8, '#fff');
  g.strokeStyle = INK; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-20, -69); g.quadraticCurveTo(-13, -73.5, -6.5, -69); g.stroke();
  g.lineWidth = 1.6; g.beginPath(); g.moveTo(-19.6, -68.6); g.lineTo(-24.5, -70); g.stroke();
  g.beginPath(); g.moveTo(-20, -77); g.quadraticCurveTo(-12, -81, -4, -77); g.lineWidth = 1.8; g.stroke();
  // 头巾（侧视）
  ell(g, 2, -93, 28, 23, 0, SAFFRON, INK, 2.7);
  g.save(); g.beginPath(); g.ellipse(2, -93, 28, 23, 0, 0, TAU_); g.clip();
  g.strokeStyle = GOLD_D; g.lineWidth = 1.9; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 11 - 4, -120); g.quadraticCurveTo(i * 12, -94, i * 12 + 8, -66); g.stroke(); }
  g.strokeStyle = VERM; g.lineWidth = 5; g.beginPath(); g.moveTo(-28, -88); g.quadraticCurveTo(2, -102, 32, -86); g.stroke();
  g.restore();
  ell(g, 2, -93, 28, 23, 0, null, INK, 2.7);
  // 头巾垂带
  g.beginPath(); g.moveTo(22, -100); g.quadraticCurveTo(46, -86, 42, -62); g.quadraticCurveTo(32, -72, 24, -82); g.closePath(); g.fillStyle = IVORY; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
  g.strokeStyle = GOLD; g.lineWidth = 1.5; g.beginPath(); g.moveTo(29, -94); g.quadraticCurveTo(42, -82, 39, -68); g.stroke();
  // 翎羽与宝石
  leafShape(g, 0, -104, -12, -127, 5); g.fillStyle = '#f6efdb'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.8; g.stroke();
  g.strokeStyle = GOLD; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, -104); g.lineTo(-12, -127); g.stroke();
  ell(g, -9, -119, 4, 5, -0.35, TURQ, INK, 1.5); ell(g, -9, -119, 2.1, 2.8, -0.35, LAPIS); disc(g, -9, -119, 1.1, GOLD_L);
  rosette(g, -8, -94, 11, 10, GOLD, IVORY, VERM);
  for (let i = -1; i <= 1; i++) disc(g, i * 6 - 10, -85 + Math.abs(i) * 2.5, 2.2, '#fffaf0', INK, 0.8);
}
