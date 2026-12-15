/**
 * 版块 18·早期聊天窗口：千禧年代灰蓝斜角桌面、虚构即时通讯窗口、联系人栏、聊天消息区、
 * 输入条、任务栏与桌面图标。全部几何与文案原创虚构；不使用任何真实软件图标、商标或截图。
 * 这里只画屏幕逻辑坐标（1777.78×1000）下的 UI；卷轴/钉屏/抖动由 chat.js 负责。
 */

export const UI = Object.freeze({
  WINDOW: { x: 16, y: 10, w: 1354, h: 934 },
  TITLE: { x: 20, y: 14, w: 1346, h: 52 },
  MENU: { x: 20, y: 66, w: 1346, h: 24 },
  CHAT: { x: 20, y: 90, w: 1080, h: 850 },
  SIDEBAR: { x: 1100, y: 90, w: 266, h: 850 },
  HEADER: { x: 20, y: 90, w: 1080, h: 46 },
  MSG: { x: 20, y: 136, w: 1080, h: 748 },
  INPUT: { x: 20, y: 884, w: 1080, h: 56 },
  BUBBLE: { x: 154, y: 172, w: 792, h: 704 },
  GIF: { x: 168, y: 188, w: 764, h: 672 },
  GIF_INNER: { x: 176, y: 196, w: 748, h: 656 },
  AVATAR: { x: 28, y: 180, w: 58, h: 58 },
  TASK: { y: 948, h: 52 },
});

const FZH = '"Microsoft YaHei", "Noto Sans SC", "Source Han Sans SC", "PingFang SC", sans-serif';
const FEN = '"Segoe UI", "Helvetica Neue", Arial, "Microsoft YaHei", sans-serif';
const FMONO = '"Consolas", "Courier New", monospace';

const INK = '#12203A';

// ---------------------------------------------------------------------------
// 基础绘制辅助
// ---------------------------------------------------------------------------

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function raisedRect(ctx, x, y, w, h, face) {
  ctx.fillStyle = face;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y, 1, h);
  ctx.fillStyle = '#E4E4E4';
  ctx.fillRect(x + 1, y + 1, w - 2, 1); ctx.fillRect(x + 1, y + 1, 1, h - 2);
  ctx.fillStyle = '#8A8A8A';
  ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x + w - 1, y, 1, h);
  ctx.fillStyle = '#3A3A3A';
  ctx.fillRect(x + 1, y + h - 2, w - 2, 1); ctx.fillRect(x + w - 2, y + 1, 1, h - 2);
}

function sunkenRect(ctx, x, y, w, h, face) {
  ctx.fillStyle = face;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#7A7A7A';
  ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y, 1, h);
  ctx.fillStyle = '#3A3A3A';
  ctx.fillRect(x + 1, y + 1, w - 2, 1); ctx.fillRect(x + 1, y + 1, 1, h - 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x + w - 1, y, 1, h);
  ctx.fillStyle = '#DFDFDF';
  ctx.fillRect(x + 1, y + h - 2, w - 2, 1); ctx.fillRect(x + w - 2, y + 1, 1, h - 2);
}

function text(ctx, str, x, y, font, color, align = 'left', baseline = 'alphabetic') {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = baseline;
  ctx.fillText(str, x, y);
}

// ---------------------------------------------------------------------------
// 桌面壁纸、图标与任务栏
// ---------------------------------------------------------------------------

const DESKTOP_BANDS = [
  { to: 120, c: '#8FB3D8' }, { to: 240, c: '#7CA2CC' }, { to: 360, c: '#688FBC' },
  { to: 480, c: '#567FAD' }, { to: 600, c: '#476FA0' }, { to: 720, c: '#3B6294' },
  { to: 840, c: '#315786' }, { to: 1000, c: '#284B78' },
];

function drawWallpaper(ctx) {
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, 1000);
  g.addColorStop(0, '#93B7DA');
  g.addColorStop(0.45, '#5E88B5');
  g.addColorStop(1, '#254672');
  ctx.fillStyle = g;
  ctx.fillRect(-388.89, 0, 1777.78, 1000);
  // 阶梯抖动条：让渐变带上 256 色网页按钮的网点味
  for (let i = 0; i < DESKTOP_BANDS.length; i += 1) {
    const b = DESKTOP_BANDS[i];
    const y1 = b.to;
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    for (let k = 0; k < 3; k += 1) {
      for (let x = -388; x < 1392; x += 8) ctx.fillRect(x + ((k + i) % 2) * 4, y1 - 14 + k * 4, 4, 2);
    }
  }
  // 大弧线飘带（抽象壁纸图案）
  ctx.beginPath();
  ctx.moveTo(-388.89, 232);
  ctx.bezierCurveTo(180, 40, 780, 500, 1388.89, 150);
  ctx.lineTo(1388.89, 250);
  ctx.bezierCurveTo(760, 560, 160, 190, -388.89, 352);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-388.89, 660);
  ctx.bezierCurveTo(300, 520, 900, 840, 1388.89, 590);
  ctx.lineTo(1388.89, 664);
  ctx.bezierCurveTo(900, 912, 300, 610, -388.89, 742);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  // 右下角的淡色“2002”水印感大字
  ctx.font = '900 180px ' + FMONO;
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('2002', 1362, 902);
  ctx.restore();
}

// ---- 桌面图标（全部程序绘制的通用小图标）

function iconPicture(ctx, x, y) {
  ctx.fillStyle = '#F8FBFF'; ctx.fillRect(x - 19, y - 17, 38, 34);
  ctx.strokeStyle = '#1B2B50'; ctx.lineWidth = 2; ctx.strokeRect(x - 19, y - 17, 38, 34);
  ctx.fillStyle = '#6FC8F8'; ctx.fillRect(x - 15, y - 13, 30, 16);
  ctx.fillStyle = '#FFE45A'; ctx.beginPath(); ctx.arc(x + 7, y - 8, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4CC872'; ctx.beginPath(); ctx.moveTo(x - 15, y + 3); ctx.lineTo(x - 4, y - 3); ctx.lineTo(x + 5, y + 3); ctx.lineTo(x + 15, y - 2); ctx.lineTo(x + 15, y + 3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1B2B50'; ctx.fillRect(x - 8, y - 5, 10, 5); ctx.fillRect(x - 11, y - 4, 3, 2);
  ctx.beginPath(); ctx.moveTo(x - 1, y - 5); ctx.lineTo(x + 6, y - 4); ctx.lineTo(x + 2, y - 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x - 13, y - 11, 3, 3);
}
function iconDoc(ctx, x, y) {
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x - 15, y - 19, 30, 38);
  ctx.strokeStyle = '#1B2B50'; ctx.lineWidth = 2; ctx.strokeRect(x - 15, y - 19, 30, 38);
  ctx.fillStyle = '#3A7CE8'; ctx.fillRect(x - 15, y - 19, 30, 8);
  ctx.fillStyle = '#FFFFFF'; ctx.font = '700 9px ' + FEN; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('DOC', x, y - 14.5);
  ctx.fillStyle = '#7C93B8'; for (let i = 0; i < 5; i += 1) ctx.fillRect(x - 10, y - 6 + i * 5, i === 4 ? 12 : 20, 2);
}
function iconGlobe(ctx, x, y) {
  ctx.fillStyle = '#2C78D8'; ctx.beginPath(); ctx.arc(x, y - 1, 19, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#C8F0FF'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y - 1, 8, 19, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 19, y - 1); ctx.lineTo(x + 19, y - 1); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(x, y - 1, 17, 7, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#58C878'; ctx.beginPath(); ctx.ellipse(x - 7, y - 7, 6, 4, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FFE45A'; ctx.beginPath(); ctx.ellipse(x + 8, y + 6, 5, 3, 0.3, 0, Math.PI * 2); ctx.fill();
}
function iconChat(ctx, x, y) {
  ctx.fillStyle = '#1B2B50'; roundRectPath(ctx, x - 21, y - 17, 42, 29, 8); ctx.fill();
  ctx.fillStyle = '#5AB8F8'; roundRectPath(ctx, x - 19, y - 15, 38, 25, 6); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 10, y + 8); ctx.lineTo(x - 15, y + 17); ctx.lineTo(x - 1, y + 10); ctx.closePath(); ctx.fillStyle = '#1B2B50'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 9, y + 7); ctx.lineTo(x - 13, y + 14); ctx.lineTo(x - 2, y + 9); ctx.closePath(); ctx.fillStyle = '#5AB8F8'; ctx.fill();
  ctx.fillStyle = '#FFFFFF'; for (let i = 0; i < 3; i += 1) ctx.beginPath(), ctx.arc(x - 9 + i * 9, y - 3, 2.6, 0, Math.PI * 2), ctx.fill();
}
function iconFolder(ctx, x, y) {
  ctx.fillStyle = '#B8860E'; roundRectPath(ctx, x - 20, y - 12, 40, 28, 3); ctx.fill();
  ctx.fillStyle = '#FFD43C'; roundRectPath(ctx, x - 19, y - 15, 20, 12, 3); ctx.fill();
  ctx.fillStyle = '#FFE37A'; roundRectPath(ctx, x - 20, y - 8, 40, 25, 3); ctx.fill();
  ctx.strokeStyle = '#8C6408'; ctx.lineWidth = 1.5; roundRectPath(ctx, x - 20, y - 8, 40, 25, 3); ctx.stroke();
  ctx.fillStyle = '#FFF4C0'; ctx.fillRect(x - 15, y - 4, 30, 3);
}
function iconGif(ctx, x, y) {
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x - 17, y - 17, 34, 34);
  ctx.strokeStyle = '#1B2B50'; ctx.lineWidth = 2; ctx.strokeRect(x - 17, y - 17, 34, 34);
  ctx.fillStyle = '#FFE45A'; ctx.fillRect(x - 15, y - 15, 30, 12);
  ctx.fillStyle = '#C81E3C'; ctx.font = '900 10px ' + FMONO; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('GIF', x, y - 8.5);
  ctx.fillStyle = '#6FC8F8'; ctx.fillRect(x - 13, y + 2, 26, 10);
  ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo(x - 12, y + 11); ctx.lineTo(x - 4, y + 4); ctx.lineTo(x + 2, y + 8); ctx.lineTo(x + 8, y + 5); ctx.lineTo(x + 13, y + 11); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1B2B50'; ctx.beginPath(); ctx.arc(x + 8, y + 5, 2, 0, Math.PI * 2); ctx.fill();
}
function iconHeart(ctx, x, y) {
  ctx.fillStyle = '#1B2B50';
  const cols = ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
  for (let r = 0; r < cols.length; r += 1) for (let c = 0; c < cols[r].length; c += 1) if (cols[r][c] === 'X') ctx.fillRect(x - 21 + c * 6, y - 18 + r * 6, 6, 6);
  ctx.fillStyle = '#FF4C7C';
  for (let r = 0; r < cols.length; r += 1) for (let c = 0; c < cols[r].length; c += 1) if (cols[r][c] === 'X') ctx.fillRect(x - 19 + c * 6 - 1, y - 17 + r * 6 - 1, 4, 4);
  ctx.fillStyle = '#FFC0D4'; ctx.fillRect(x - 13, y - 13, 4, 4);
}
function iconGamepad(ctx, x, y) {
  ctx.fillStyle = '#1B2B50'; roundRectPath(ctx, x - 22, y - 12, 44, 22, 9); ctx.fill();
  ctx.fillStyle = '#8C6CE8'; roundRectPath(ctx, x - 20, y - 10, 40, 18, 8); ctx.fill();
  ctx.fillStyle = '#1B2B50'; ctx.fillRect(x - 15, y - 3, 10, 3); ctx.fillRect(x - 11.5, y - 6.5, 3, 10);
  ctx.fillStyle = '#FFE45A'; ctx.beginPath(); ctx.arc(x + 9, y - 3, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FF6C9C'; ctx.beginPath(); ctx.arc(x + 14, y + 2, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5AE0FF'; ctx.beginPath(); ctx.arc(x + 4, y + 2, 2.4, 0, Math.PI * 2); ctx.fill();
}
function iconRecycle(ctx, x, y) {
  ctx.fillStyle = '#1B2B50'; ctx.fillRect(x - 17, y - 11, 34, 29); ctx.fillRect(x - 20, y - 16, 40, 5); ctx.fillRect(x - 8, y - 20, 16, 4);
  ctx.fillStyle = '#C8D4E0'; ctx.fillRect(x - 15, y - 9, 30, 25);
  ctx.fillStyle = '#8C9CB0'; for (let i = 0; i < 3; i += 1) ctx.fillRect(x - 10 + i * 9, y - 6, 3, 19);
  ctx.strokeStyle = '#2C78D8'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(x, y + 3, 7, -0.6, 1.8); ctx.stroke();
  ctx.fillStyle = '#2C78D8'; ctx.beginPath(); ctx.moveTo(x + 8, y - 1); ctx.lineTo(x + 3, y - 7); ctx.lineTo(x + 1, y + 1); ctx.closePath(); ctx.fill();
}
function iconTxt(ctx, x, y) {
  ctx.fillStyle = '#FFFDE8'; ctx.fillRect(x - 15, y - 19, 30, 38);
  ctx.strokeStyle = '#1B2B50'; ctx.lineWidth = 2; ctx.strokeRect(x - 15, y - 19, 30, 38);
  ctx.fillStyle = '#5A6A88'; for (let i = 0; i < 5; i += 1) ctx.fillRect(x - 10, y - 12 + i * 6, i === 4 ? 11 : 20, 2);
}

const DESK_ICONS = [
  { x: -326, y: 52, draw: iconPicture, lines: ['我的鹈鹕.gif'], selected: true },
  { x: -222, y: 52, draw: iconRecycle, lines: ['回收站'] },
  { x: -326, y: 150, draw: iconDoc, lines: ['作业.doc'] },
  { x: -222, y: 150, draw: iconFolder, lines: ['新建文件夹'] },
  { x: -326, y: 248, draw: iconGlobe, lines: ['上网导航'] },
  { x: -222, y: 248, draw: iconGif, lines: ['鹈鹕动图.gif'] },
  { x: -326, y: 346, draw: iconChat, lines: ['鹈鹕聊天室'] },
  { x: -222, y: 346, draw: iconHeart, lines: ['收藏夹'] },
  { x: -326, y: 444, draw: iconGamepad, lines: ['游戏厅'] },
  { x: -222, y: 444, draw: iconTxt, lines: ['readme.txt'] },
];

function drawDesktopIcons(ctx) {
  ctx.save();
  for (let i = 0; i < DESK_ICONS.length; i += 1) {
    const it = DESK_ICONS[i];
    if (it.selected) {
      ctx.fillStyle = 'rgba(12,66,160,0.55)';
      ctx.fillRect(it.x - 48, it.y - 26, 96, 78);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(it.x - 47.5, it.y - 25.5, 95, 77);
    }
    ctx.save();
    ctx.shadowColor = 'rgba(10,24,48,0.35)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
    it.draw(ctx, it.x, it.y);
    ctx.restore();
    ctx.font = '600 14px ' + FZH; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let k = 0; k < it.lines.length; k += 1) {
      const yy = it.y + 34 + k * 17;
      ctx.fillStyle = 'rgba(6,16,36,0.7)'; ctx.fillText(it.lines[k], it.x + 1, yy + 1);
      ctx.fillStyle = '#FFFFFF'; ctx.fillText(it.lines[k], it.x, yy);
    }
  }
  ctx.restore();
}

function drawTrayIcon(ctx, kind, x, y) {
  ctx.save();
  if (kind === 'speaker') {
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x + 5, y - 4); ctx.lineTo(x + 10, y - 8); ctx.lineTo(x + 10, y + 8); ctx.lineTo(x + 5, y + 4); ctx.lineTo(x, y + 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x + 10, y, 5, -0.9, 0.9); ctx.stroke(); ctx.beginPath(); ctx.arc(x + 10, y, 9, -0.9, 0.9); ctx.stroke();
  } else if (kind === 'net') {
    ctx.fillStyle = '#1E64C8'; roundRectPath(ctx, x - 8, y - 6, 16, 12, 2); ctx.fill();
    ctx.fillStyle = '#7CE0FF'; ctx.fillRect(x - 6, y - 4, 12, 6);
    ctx.fillStyle = '#FFE45A'; ctx.fillRect(x - 2, y - 2, 3, 3);
  } else if (kind === 'shield') {
    ctx.fillStyle = '#2FA070'; ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 8, y - 5); ctx.lineTo(x + 7, y + 4); ctx.lineTo(x, y + 9); ctx.lineTo(x - 7, y + 4); ctx.lineTo(x - 8, y - 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x - 1, y - 4, 2, 6); ctx.fillRect(x - 1, y + 3, 2, 2);
  }
  ctx.restore();
}

function drawTaskbar(ctx, local, ql) {
  const y = UI.TASK.y; const h = UI.TASK.h;
  ctx.save();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#F0EEE8'); g.addColorStop(0.1, '#DAD7CF'); g.addColorStop(0.78, '#C2BEB4'); g.addColorStop(1, '#A8A49A');
  ctx.fillStyle = g; ctx.fillRect(-388.89, y, 1777.78, h);
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-388.89, y, 1777.78, 1);
  ctx.fillStyle = '#9A968C'; ctx.fillRect(-388.89, y + 1, 1777.78, 1);

  // 开始按钮（绿色圆角 + 像素星徽）
  const sx = -382, sy = y + 5, sw = 126, sh = h - 10;
  const sg = ctx.createLinearGradient(0, sy, 0, sy + sh);
  sg.addColorStop(0, '#56C266'); sg.addColorStop(0.5, '#2F9E44'); sg.addColorStop(1, '#1B7430');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(sx + 12, sy); ctx.lineTo(sx + sw - 8, sy); ctx.quadraticCurveTo(sx + sw, sy, sx + sw, sy + 10);
  ctx.lineTo(sx + sw, sy + sh - 10); ctx.quadraticCurveTo(sx + sw, sy + sh, sx + sw - 8, sy + sh);
  ctx.lineTo(sx + 12, sy + sh); ctx.quadraticCurveTo(sx, sy + sh, sx, sy + sh - 12);
  ctx.lineTo(sx, sy + 12); ctx.quadraticCurveTo(sx, sy, sx + 12, sy); ctx.closePath();
  const g2 = ctx.createLinearGradient(0, sy, 0, sy + sh); g2.addColorStop(0, '#6AD47A'); g2.addColorStop(0.5, '#2F9E44'); g2.addColorStop(1, '#1B7430');
  ctx.fillStyle = g2; ctx.fill();
  ctx.strokeStyle = 'rgba(8,50,20,0.65)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(sx + 12, sy + 2.5); ctx.lineTo(sx + sw - 10, sy + 2.5); ctx.stroke();
  ctx.restore();
  // 像素羽星徽标
  const star = ['.XXX.', 'XXXXX', '.XXX.', '..X..', '.XXX.'];
  for (let r = 0; r < star.length; r += 1) for (let c = 0; c < star[r].length; c += 1) if (star[r][c] === 'X') { ctx.fillStyle = r < 2 ? '#FFF09A' : '#FFB428'; ctx.fillRect(sx + 14 + c * 4.4, sy + 11 + r * 4.4, 4.4, 4.4); }
  text(ctx, '开始', sx + 54, sy + 27, 'italic 800 23px ' + FZH, '#FFFFFF', 'left');
  ctx.strokeStyle = 'rgba(0,40,16,0.6)'; ctx.lineWidth = 1.2; ctx.strokeText('开始', sx + 54, sy + 27);

  // 快速启动图标
  const qx = sx + sw + 12;
  raisedRect(ctx, qx, y + 9, 30, 32, '#D4D0C8');
  ctx.fillStyle = '#2C78D8'; roundRectPath(ctx, qx + 7, y + 16, 16, 12, 3); ctx.fill(); ctx.fillStyle = '#7CE0FF'; roundRectPath(ctx, qx + 9, y + 18, 12, 6, 2); ctx.fill();
  raisedRect(ctx, qx + 34, y + 9, 30, 32, '#D4D0C8');
  ctx.fillStyle = '#8C6CE8'; ctx.beginPath(); ctx.arc(qx + 49, y + 25, 9, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo(qx + 46, y + 20); ctx.lineTo(qx + 54, y + 25); ctx.lineTo(qx + 46, y + 30); ctx.closePath(); ctx.fill();
  raisedRect(ctx, qx + 68, y + 9, 30, 32, '#D4D0C8');
  ctx.fillStyle = '#FFB428'; roundRectPath(ctx, qx + 76, y + 16, 15, 15, 2); ctx.fill(); ctx.fillStyle = '#7A4808'; ctx.fillRect(qx + 79, y + 20, 9, 2); ctx.fillRect(qx + 79, y + 24, 6, 2);

  // 任务按钮
  const buttons = [
    { x: -150, w: 318, label: '鹈鹕即时通 - 与 海洋学小王 聊天中', active: true, icon: 'chat' },
    { x: 176, w: 206, label: '我的鹈鹕.gif - 画图', icon: 'gif' },
    { x: 390, w: 168, label: '鹈鹕游戏厅', icon: 'game' },
    { x: 566, w: 180, label: '鹈鹕曲 · 播放器', icon: 'music' },
  ];
  for (let i = 0; i < buttons.length; i += 1) {
    const b = buttons[i];
    const by = y + 7; const bh = h - 14;
    if (b.active) sunkenRect(ctx, b.x, by, b.w, bh, '#E4E0D6'); else raisedRect(ctx, b.x, by, b.w, bh, '#D4D0C8');
    ctx.save();
    if (b.icon === 'chat') { ctx.fillStyle = '#3C8CE8'; roundRectPath(ctx, b.x + 10, by + 10, 20, 15, 4); ctx.fill(); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(b.x + 14, by + 15, 3, 3); ctx.fillRect(b.x + 19, by + 15, 3, 3); ctx.fillRect(b.x + 24, by + 15, 3, 3); }
    else if (b.icon === 'gif') { ctx.fillStyle = '#FFE45A'; ctx.fillRect(b.x + 10, by + 8, 22, 22); ctx.strokeStyle = '#1B2B50'; ctx.lineWidth = 1.5; ctx.strokeRect(b.x + 10, by + 8, 22, 22); ctx.fillStyle = '#C81E3C'; ctx.font = '900 9px ' + FMONO; ctx.textAlign = 'center'; ctx.fillText('GIF', b.x + 21, by + 25); }
    else if (b.icon === 'game') { ctx.fillStyle = '#8C6CE8'; roundRectPath(ctx, b.x + 9, by + 12, 25, 14, 6); ctx.fill(); ctx.fillStyle = '#FFE45A'; ctx.beginPath(); ctx.arc(b.x + 28, by + 18, 2.5, 0, Math.PI * 2); ctx.fill(); }
    else { ctx.fillStyle = '#B86CE8'; ctx.beginPath(); ctx.arc(b.x + 21, by + 19, 11, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(b.x + 19, by + 11, 4, 16); }
    ctx.restore();
    const col = b.active ? '#16294A' : '#2A2A2A';
    ctx.font = '600 15px ' + FZH; ctx.fillStyle = col; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + 44, by + bh / 2 + 1, b.w - 52);
  }

  // 托盘
  sunkenRect(ctx, 1228, y + 6, 154, h - 12, '#D4D0C8');
  drawTrayIcon(ctx, 'speaker', 1248, y + 26);
  drawTrayIcon(ctx, 'net', 1278, y + 26);
  drawTrayIcon(ctx, 'shield', 1306, y + 26);
  text(ctx, '中', 1322, y + 20, '700 13px ' + FZH, INK, 'left');
  const blinkColon = Math.floor(local * 2) % 2 === 0;
  text(ctx, blinkColon ? '23:59' : '23 59', 1334, y + 36, '700 17px ' + FEN, INK, 'left');
  ctx.restore();
}

/** 绘制整张静态桌面（壁纸、图标、任务栏）。只依赖固定代码，可离屏缓存。 */
function paintDesktop(ctx) {
  ctx.save();
  drawWallpaper(ctx);
  drawDesktopIcons(ctx);
  drawTaskbar(ctx, 0, 0);
  ctx.restore();
}

let DESKTOP_CACHE = null;

function getDesktopCache() {
  if (DESKTOP_CACHE) return DESKTOP_CACHE;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = 1920; cv.height = 1080;
  const c = cv.getContext('2d');
  if (!c) return null;
  c.setTransform(1.08, 0, 0, 1.08, 388.89 * 1.08, 0);
  paintDesktop(c);
  DESKTOP_CACHE = cv;
  return cv;
}

export function drawDesktop(ctx, local, ql) {
  // 壁纸/桌面图标/任务栏与时间无关：首次渲染时烘焙到 1920×1080 离屏画布，之后 1:1 贴回。
  const cache = getDesktopCache();
  if (cache) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(cache, -388.89, 0, 1777.78, 1000);
    ctx.restore();
    return;
  }
  paintDesktop(ctx);
}

// ---------------------------------------------------------------------------
// 联系人头像
// ---------------------------------------------------------------------------

function drawAvatarBlock(ctx, cx, cy, size, c1, c2, char, charColor = '#FFFFFF') {
  const x = cx - size / 2; const y = cy - size / 2;
  ctx.save();
  ctx.beginPath(); roundRectPath(ctx, x, y, size, size, size * 0.18); ctx.clip();
  const g = ctx.createLinearGradient(x, y, x + size, y + size);
  g.addColorStop(0, c1); g.addColorStop(1, c2);
  ctx.fillStyle = g; ctx.fillRect(x, y, size, size);
  // 斜向高光
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.moveTo(x, y + size * 0.55); ctx.lineTo(x + size * 0.55, y); ctx.lineTo(x + size * 0.75, y); ctx.lineTo(x, y + size * 0.75); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = Math.max(1.5, size * 0.05);
  ctx.beginPath(); roundRectPath(ctx, x, y, size, size, size * 0.18); ctx.stroke();
  ctx.strokeStyle = 'rgba(20,40,90,0.5)'; ctx.lineWidth = 1;
  ctx.beginPath(); roundRectPath(ctx, x - 0.5, y - 0.5, size + 1, size + 1, size * 0.19); ctx.stroke();
  ctx.font = '800 ' + Math.round(size * 0.5) + 'px ' + FZH; ctx.fillStyle = charColor; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(char, cx, cy + size * 0.03);
}

function drawBubbleAvatar(ctx) {
  const A = UI.AVATAR;
  const cx = A.x + A.w / 2; const cy = A.y + A.h / 2;
  // 头像：海洋学小王（蓝绿海洋 + 小鲸鱼 + 水波）
  ctx.save();
  ctx.beginPath(); roundRectPath(ctx, A.x, A.y, A.w, A.h, 12); ctx.clip();
  const g = ctx.createLinearGradient(A.x, A.y, A.x, A.y + A.h);
  g.addColorStop(0, '#B8F0FF'); g.addColorStop(0.5, '#58C8F0'); g.addColorStop(1, '#1C78C8');
  ctx.fillStyle = g; ctx.fillRect(A.x, A.y, A.w, A.h);
  // 波浪
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  for (let k = 0; k < 2; k += 1) {
    ctx.beginPath();
    ctx.moveTo(A.x, A.y + 42 + k * 9);
    for (let i = 0; i <= 58; i += 8) ctx.quadraticCurveTo(A.x + i + 4, A.y + 38 + k * 9, A.x + i + 8, A.y + 42 + k * 9);
    ctx.lineTo(A.x + A.w, A.y + A.h); ctx.lineTo(A.x, A.y + A.h); ctx.closePath(); ctx.fill();
  }
  // 小鲸鱼
  ctx.fillStyle = '#1B3A78';
  ctx.beginPath(); ctx.ellipse(cx - 2, cy - 2, 17, 11, -0.12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx + 10, cy - 6); ctx.lineTo(cx + 22, cy - 15); ctx.lineTo(cx + 21, cy - 3); ctx.lineTo(cx + 25, cy + 2); ctx.lineTo(cx + 12, cy + 5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#E8F8FF'; ctx.beginPath(); ctx.ellipse(cx - 4, cy + 4, 12, 5, -0.1, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(cx - 8, cy - 5, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#12203A'; ctx.beginPath(); ctx.arc(cx - 7, cy - 5, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7CE0FF'; ctx.fillRect(cx - 16, cy - 19, 2, 7); ctx.fillRect(cx - 21, cy - 21, 2, 6); ctx.fillRect(cx - 11, cy - 20, 2, 5);
  ctx.restore();
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3; ctx.beginPath(); roundRectPath(ctx, A.x, A.y, A.w, A.h, 12); ctx.stroke();
  ctx.strokeStyle = '#2566B8'; ctx.lineWidth = 1.5; ctx.beginPath(); roundRectPath(ctx, A.x - 1.5, A.y - 1.5, A.w + 3, A.h + 3, 13); ctx.stroke();
  // 在线小绿点
  ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(A.x + A.w - 2, A.y + A.h - 2, 8.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2FBE52'; ctx.beginPath(); ctx.arc(A.x + A.w - 2, A.y + A.h - 2, 6, 0, Math.PI * 2); ctx.fill();
}

// ---------------------------------------------------------------------------
// 窗口外框、标题栏、菜单栏与聊天头部
// ---------------------------------------------------------------------------

function drawTitleBar(ctx) {
  const T = UI.TITLE;
  const g = ctx.createLinearGradient(T.x, 0, T.x + T.w, 0);
  g.addColorStop(0, '#0B2A78'); g.addColorStop(0.45, '#1C4AA8'); g.addColorStop(1, '#3F7BD8');
  ctx.fillStyle = g; ctx.fillRect(T.x, T.y, T.w, T.h);
  ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(T.x, T.y, T.w, 2);
  ctx.fillStyle = 'rgba(0,10,40,0.35)'; ctx.fillRect(T.x, T.y + T.h - 1, T.w, 1);
  // 应用图标：青色聊天气泡 + 白羽
  const ix = T.x + 13; const iy = T.y + 8;
  ctx.fillStyle = '#101A44'; roundRectPath(ctx, ix - 1.5, iy - 1.5, 39, 39, 10); ctx.fill();
  const ig = ctx.createLinearGradient(ix, iy, ix + 36, iy + 36);
  ig.addColorStop(0, '#8CF0FF'); ig.addColorStop(1, '#2C9CE8');
  ctx.fillStyle = ig; roundRectPath(ctx, ix, iy, 36, 36, 9); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.font = '900 21px ' + FZH; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('聊', ix + 18, iy + 17);
  ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo(ix + 6, iy + 33); ctx.lineTo(ix + 9, iy + 43); ctx.lineTo(ix + 18, iy + 35); ctx.closePath(); ctx.fill();

  const baseY = T.y + 35;
  let x = T.x + 62;
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.font = '800 33px ' + FZH; ctx.fillStyle = '#FFFFFF';
  ctx.fillText('早期聊天窗口', x, baseY);
  const w1 = ctx.measureText('早期聊天窗口').width;
  x += w1 + 18;
  ctx.font = '600 23px ' + FEN; ctx.fillStyle = '#D6E8FF'; ctx.fillText('Early Chat Messenger', x, baseY - 1);
  const w2 = ctx.measureText('Early Chat Messenger').width;
  x += w2 + 16;
  // 年代金色小徽标
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1;
  ctx.fillStyle = '#FFE066'; roundRectPath(ctx, x, T.y + 11, 84, 28, 7); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#9C6408'; ctx.lineWidth = 1.5; roundRectPath(ctx, x, T.y + 11, 84, 28, 7); ctx.stroke();
  ctx.font = '800 19px ' + FMONO; ctx.fillStyle = '#2A1A00'; ctx.textAlign = 'center'; ctx.fillText('2000s', x + 42, baseY - 2);
  // 题卡到此结束（中文名 + 英文名 + 年代）：整块落在 x∈[82, 623]，
  // 入框时随窗口滑入，local=0.5 起整卡都在可见窗内；钉屏后 local≤5.5 也不会被右侧 clip 裁到。

  // 右侧按钮区
  const right = T.x + T.w - 8;
  ctx.font = '600 16px ' + FZH; ctx.fillStyle = '#D6E8FF'; ctx.textAlign = 'right';
  ctx.fillText('与 海洋学小王 聊天中', right - 112, baseY);
  const btnY = T.y + 12; const btnH = 27;
  const bx = [right - 28, right - 62, right - 96];
  raisedRect(ctx, bx[0], btnY, 28, btnH, '#E85A48');
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(bx[0] + 8, btnY + 7); ctx.lineTo(bx[0] + 20, btnY + 19); ctx.moveTo(bx[0] + 20, btnY + 7); ctx.lineTo(bx[0] + 8, btnY + 19); ctx.stroke();
  raisedRect(ctx, bx[1], btnY, 28, btnH, '#D8D8E0');
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(bx[1] + 7.5, btnY + 7.5, 13, 12); ctx.beginPath(); ctx.moveTo(bx[1] + 7.5, btnY + 10); ctx.lineTo(bx[1] + 20.5, btnY + 10); ctx.stroke();
  raisedRect(ctx, bx[2], btnY, 28, btnH, '#D8D8E0');
  ctx.fillStyle = INK; ctx.fillRect(bx[2] + 7, btnY + 19, 14, 3);
}

function drawMenuBar(ctx) {
  const M = UI.MENU;
  ctx.fillStyle = '#E9EDF4'; ctx.fillRect(M.x, M.y, M.w, M.h);
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(M.x, M.y, M.w, 1);
  ctx.fillStyle = '#A8B4C8'; ctx.fillRect(M.x, M.y + M.h - 1, M.w, 1);
  const items = ['文件(F)', '编辑(E)', '查看(V)', '聊天(C)', '帮助(H)'];
  let x = M.x + 16;
  ctx.textBaseline = 'middle'; ctx.font = '500 15px ' + FZH; ctx.textAlign = 'left';
  for (let i = 0; i < items.length; i += 1) {
    if (i === 3) { ctx.fillStyle = '#C8DCF6'; roundRectPath(ctx, x - 7, M.y + 3, 62, 18, 3); ctx.fill(); }
    ctx.fillStyle = '#16264A'; ctx.fillText(items[i], x, M.y + M.h / 2 + 1);
    x += ctx.measureText(items[i]).width + 27;
  }
  ctx.textAlign = 'right'; ctx.fillStyle = '#62769A'; ctx.font = '500 14px ' + FZH;
  ctx.fillText('鹈鹕即时通 2002 · 千禧聊天版 Build 2002.11', M.x + M.w - 16, M.y + M.h / 2 + 1);
}

function drawChatHeader(ctx, local, ql, dots) {
  const Hd = UI.HEADER;
  const g = ctx.createLinearGradient(0, Hd.y, 0, Hd.y + Hd.h);
  g.addColorStop(0, '#F2F7FE'); g.addColorStop(1, '#D8E6F8');
  ctx.fillStyle = g; ctx.fillRect(Hd.x, Hd.y, Hd.w, Hd.h);
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(Hd.x, Hd.y, Hd.w, 1);
  ctx.fillStyle = '#A8BADD'; ctx.fillRect(Hd.x, Hd.y + Hd.h - 1, Hd.w, 1);
  drawAvatarBlock(ctx, Hd.x + 30, Hd.y + Hd.h / 2, 32, '#8CE8FF', '#2C8CE0', '王', '#FFFFFF');
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '800 21px ' + FZH; ctx.fillStyle = '#102A5E'; ctx.fillText('海洋学小王', Hd.x + 56, Hd.y + Hd.h / 2 + 1);
  const nw = ctx.measureText('海洋学小王').width;
  ctx.fillStyle = '#2FA84A'; ctx.beginPath(); ctx.arc(Hd.x + 56 + nw + 16, Hd.y + Hd.h / 2, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.font = '600 15px ' + FZH; ctx.fillStyle = '#2E7A3A'; ctx.fillText('在线', Hd.x + 56 + nw + 28, Hd.y + Hd.h / 2 + 1);
  // 状态栏：对方正在输入…（小铅笔图标 + 动态点数）
  const tx = Hd.x + 56 + nw + 84;
  ctx.fillStyle = '#FFE8C8'; roundRectPath(ctx, tx - 10, Hd.y + 9, 258, 28, 8); ctx.fill();
  ctx.strokeStyle = '#E8B878'; ctx.lineWidth = 1.5; roundRectPath(ctx, tx - 10, Hd.y + 9, 258, 28, 8); ctx.stroke();
  // 小铅笔
  ctx.save(); ctx.translate(tx + 6, Hd.y + 23); ctx.rotate(-0.7);
  ctx.fillStyle = '#E8A030'; ctx.fillRect(-3, -8, 6, 12); ctx.fillStyle = '#F8D8A0'; ctx.beginPath(); ctx.moveTo(-3, 4); ctx.lineTo(0, 9); ctx.lineTo(3, 4); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#303060'; ctx.fillRect(-3, -10, 6, 3);
  ctx.restore();
  ctx.font = '800 20px ' + FZH; ctx.fillStyle = '#C84A00'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('对方正在输入' + '·'.repeat(dots), tx + 22, Hd.y + Hd.h / 2 + 1);
  // 右侧装饰按钮
  const rb = Hd.x + Hd.w - 126;
  raisedRect(ctx, rb, Hd.y + 8, 50, 30, '#E8EEF8'); text(ctx, '表情', rb + 25, Hd.y + 24, '600 13px ' + FZH, '#1C3A70', 'center', 'middle');
  raisedRect(ctx, rb + 56, Hd.y + 8, 50, 30, '#E8EEF8'); text(ctx, '传图', rb + 81, Hd.y + 24, '600 13px ' + FZH, '#1C3A70', 'center', 'middle');
}

// ---------------------------------------------------------------------------
// 聊天消息区顶部文字、消息气泡底与 GIF 外框
// ---------------------------------------------------------------------------

function drawMessageTopLine(ctx) {
  const M = UI.MSG;
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(M.x, M.y, M.w, M.h);
  ctx.fillStyle = '#F4F8FE'; ctx.fillRect(M.x, M.y, M.w, 34);
  ctx.fillStyle = '#E4ECF8'; ctx.fillRect(M.x, M.y + 34, M.w, 1);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  let x = M.x + 18; const y = M.y + 18;
  ctx.font = '500 15px ' + FEN; ctx.fillStyle = '#8894A8'; ctx.fillText('23:52', x, y + 1); x += ctx.measureText('23:52').width + 12;
  ctx.font = '800 17px ' + FZH; ctx.fillStyle = '#1C55B8'; ctx.fillText('海洋学小王', x, y); x += ctx.measureText('海洋学小王').width + 5;
  ctx.font = '500 18px ' + FZH; ctx.fillStyle = '#1C2438'; ctx.fillText('：在吗？我刚在旧货市场淘到一张超酷的动图，快看——', x, y + 1);
}

/** 聊天气泡底（白色圆角 + 指向头像的尾巴 + 头像）。在 GIF 内容之前绘制。 */
export function drawBubbleBack(ctx) {
  const B = UI.BUBBLE;
  // 气泡尾巴
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(B.x + 4, 206); ctx.lineTo(B.x - 28, 232); ctx.lineTo(B.x + 4, 252); ctx.closePath();
  ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.strokeStyle = '#6FA0E0'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(B.x + 2, 207); ctx.lineTo(B.x - 28, 232); ctx.lineTo(B.x + 2, 251); ctx.stroke();
  ctx.restore();
  // 气泡主体：两层硬边偏移投影（不用模糊，保留千禧网页的硬朗边）
  ctx.fillStyle = 'rgba(10,28,70,0.13)'; roundRectPath(ctx, B.x + 9, B.y + 12, B.w, B.h, 20); ctx.fill();
  ctx.fillStyle = 'rgba(10,28,70,0.16)'; roundRectPath(ctx, B.x + 4, B.y + 6, B.w, B.h, 20); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; roundRectPath(ctx, B.x, B.y, B.w, B.h, 20); ctx.fill();
  ctx.strokeStyle = '#6FA0E0'; ctx.lineWidth = 3; roundRectPath(ctx, B.x, B.y, B.w, B.h, 20); ctx.stroke();
  ctx.strokeStyle = 'rgba(150,190,240,0.6)'; ctx.lineWidth = 1.2; roundRectPath(ctx, B.x + 5, B.y + 5, B.w - 10, B.h - 10, 16); ctx.stroke();
  // 遮住尾巴与气泡边框的重叠处，让尾巴自然接到气泡上
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(B.x - 1, 210, 10, 38);
  // 头像
  drawBubbleAvatar(ctx);
}

/** GIF 画框的外框底色与斜面（先画它，再把 374×328 动图贴进 GIF_INNER）。 */
export function drawGifFrameBack(ctx, ql) {
  const G = UI.GIF; const I = UI.GIF_INNER;
  ctx.fillStyle = '#0E1238';
  ctx.fillRect(G.x, G.y, G.w, G.h);
  // 外框高光斜面
  ctx.fillStyle = '#3A4FB0'; ctx.fillRect(G.x + 2, G.y + 2, G.w - 4, G.h - 4);
  ctx.fillStyle = '#8CA8F0'; ctx.fillRect(G.x + 4, G.y + 4, G.w - 8, 2); ctx.fillRect(G.x + 4, G.y + 4, 2, G.h - 8);
  ctx.fillStyle = '#1A1F60'; ctx.fillRect(G.x + 4, G.y + G.h - 6, G.w - 8, 2); ctx.fillRect(G.x + G.w - 6, G.y + 4, 2, G.h - 8);
  // 内框暗边
  ctx.fillStyle = '#060820'; ctx.fillRect(I.x - 2, I.y - 2, I.w + 4, 2); ctx.fillRect(I.x - 2, I.y - 2, 2, I.h + 4);
  ctx.fillRect(I.x - 2, I.y + I.h, I.w + 4, 2); ctx.fillRect(I.x + I.w, I.y - 2, 2, I.h + 4);
}

/** GIF 画框上的角标：GIF 徽标、规格小字与眨眼星点。 */
export function drawGifFrameTrim(ctx, local, ql) {
  const G = UI.GIF; const I = UI.GIF_INNER;
  // 左上角 GIF 徽标
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#1A1444'; roundRectPath(ctx, I.x + 8, I.y + 8, 56, 26, 8); ctx.fill();
  ctx.fillStyle = '#FFE066'; roundRectPath(ctx, I.x + 10, I.y + 10, 52, 22, 6); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#1A1444'; ctx.font = '900 17px ' + FMONO; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('GIF', I.x + 36, I.y + 23);
  // 左下角规格小字
  ctx.font = '600 13px ' + FMONO; ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(10,14,50,0.85)'; ctx.lineWidth = 3;
  ctx.strokeText('374×328 · 256 COLORS · 10 FPS', I.x + 12, I.y + I.h - 14);
  ctx.fillText('374×328 · 256 COLORS · 10 FPS', I.x + 12, I.y + I.h - 14);
  // 右下角作者签名
  ctx.textAlign = 'right'; ctx.font = '600 13px ' + FZH;
  ctx.strokeText('—— 海洋学小王 的网页作品 · 2002 ——', I.x + I.w - 12, I.y + I.h - 14);
  ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.fillText('—— 海洋学小王 的网页作品 · 2002 ——', I.x + I.w - 12, I.y + I.h - 14);
}

const STAR_POINTS = [];
for (let i = 0; i < 20; i += 1) {
  const r = i % 2 === 0 ? 38 : 24;
  const a = -Math.PI / 2 + (i * Math.PI) / 10;
  STAR_POINTS.push([Math.cos(a) * r, Math.sin(a) * r]);
}

/** 贴在 GIF 右上角的 NEW! 爆炸贴纸（local≥1.8 弹出）。 */
export function drawSticker(ctx, local) {
  if (local < 1.8) return;
  const pop = Math.min(1, (local - 1.8) / 0.26);
  const s = pop < 1 ? 0.4 + 0.6 * (1 - Math.pow(1 - pop, 3)) + 0.15 * Math.sin(pop * Math.PI) : 1;
  const wob = Math.sin((local - 1.8) * 3.2) * 0.05;
  ctx.save();
  ctx.translate(902, 206);
  ctx.rotate(-0.22 + wob);
  ctx.scale(s, s);
  ctx.beginPath();
  for (let i = 0; i < STAR_POINTS.length; i += 1) {
    const p = STAR_POINTS[i];
    if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
  }
  ctx.closePath();
  ctx.fillStyle = '#FFE84A'; ctx.fill();
  ctx.strokeStyle = '#1A1444'; ctx.lineWidth = 3.5; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < STAR_POINTS.length; i += 1) {
    const p = STAR_POINTS[i];
    if (i === 0) ctx.moveTo(p[0] * 0.8, p[1] * 0.8); else ctx.lineTo(p[0] * 0.8, p[1] * 0.8);
  }
  ctx.closePath(); ctx.strokeStyle = '#FF9A2A'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.font = '900 23px ' + FEN; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1A1444'; ctx.fillText('NEW!', 1.5, 3.5);
  ctx.fillStyle = '#D01E44'; ctx.fillText('NEW!', 0, 2);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// 输入区与联系人侧栏
// ---------------------------------------------------------------------------

function drawInputArea(ctx, local, ql) {
  const P = UI.INPUT;
  ctx.fillStyle = '#E6ECF5'; ctx.fillRect(P.x, P.y, P.w, P.h);
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(P.x, P.y, P.w, 1);
  ctx.fillStyle = '#A8B8D0'; ctx.fillRect(P.x, P.y + 1, P.w, 1);
  // 工具小按钮
  const toolY = P.y + 12;
  const tools = [['☺', '#FFE066', '#C88A18'], ['图', '#8CE0FF', '#1C6CA8'], ['GIF', '#FFE066', '#C84A1C'], ['抖', '#FFB0D0', '#A82668']];
  for (let i = 0; i < tools.length; i += 1) {
    const bx = P.x + 10 + i * 40;
    raisedRect(ctx, bx, toolY, 34, 32, '#DCE6F4');
    if (i === 0) { ctx.fillStyle = '#FFE066'; ctx.beginPath(); ctx.arc(bx + 17, toolY + 16, 10, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#8C6408'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.fillStyle = '#5A3A08'; ctx.beginPath(); ctx.arc(bx + 13, toolY + 13, 1.6, 0, Math.PI * 2); ctx.arc(bx + 21, toolY + 13, 1.6, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#5A3A08'; ctx.beginPath(); ctx.arc(bx + 17, toolY + 17, 5, 0.2, Math.PI - 0.2); ctx.stroke(); }
    else if (i === 1) { ctx.fillStyle = '#6FC8F8'; ctx.fillRect(bx + 7, toolY + 8, 20, 16); ctx.fillStyle = '#4CC872'; ctx.beginPath(); ctx.moveTo(bx + 7, toolY + 22); ctx.lineTo(bx + 14, toolY + 14); ctx.lineTo(bx + 19, toolY + 19); ctx.lineTo(bx + 23, toolY + 15); ctx.lineTo(bx + 27, toolY + 22); ctx.closePath(); ctx.fill(); }
    else { ctx.font = '900 13px ' + FMONO; ctx.fillStyle = '#B83818'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tools[i][0], bx + 17, toolY + 17); }
  }
  // 输入框
  const ibx = P.x + 180; const ibw = 746; const iby = P.y + 10; const ibh = 36;
  sunkenRect(ctx, ibx, iby, ibw, ibh, '#FFFFFF');
  const msg = '哈哈哈，这也太酷了吧！快发给我！';
  ctx.font = '500 18px ' + FZH; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#1C2438';
  ctx.fillText(msg, ibx + 10, iby + ibh / 2 + 1);
  const mw = ctx.measureText(msg).width;
  if (Math.floor(local * 2) % 2 === 0) { ctx.fillStyle = '#1C3A8C'; ctx.fillRect(ibx + 13 + mw, iby + 8, 2, 20); }
  // 发送按钮
  const sbx = ibx + ibw + 10; const sbw = P.x + P.w - sbx - 10;
  const sg = ctx.createLinearGradient(0, iby, 0, iby + ibh);
  sg.addColorStop(0, '#6CB0FF'); sg.addColorStop(0.5, '#2C78E0'); sg.addColorStop(1, '#1C56B8');
  ctx.save();
  roundRectPath(ctx, sbx, iby, sbw, ibh, 6); ctx.fillStyle = sg; ctx.fill();
  ctx.strokeStyle = '#0E3A8C'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(sbx + 8, iby + 2.5); ctx.lineTo(sbx + sbw - 8, iby + 2.5); ctx.stroke();
  ctx.restore();
  ctx.font = '800 18px ' + FZH; ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('发送(S)', sbx + sbw / 2 - 6, iby + ibh / 2 + 1);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.moveTo(sbx + sbw - 22, iby + 15); ctx.lineTo(sbx + sbw - 16, iby + 21); ctx.lineTo(sbx + sbw - 10, iby + 15); ctx.closePath(); ctx.fill();
}

const CONTACTS = [
  { name: '海洋学小王', status: 'online', note: '输入中…', c1: '#8CE8FF', c2: '#2C8CE0', ch: '王', selected: true },
  { name: '海鸥邮差_阿飞', status: 'online', c1: '#B8E0FF', c2: '#3C88D8', ch: '鸥' },
  { name: '老池塘的龟爷爷', status: 'away', c1: '#B8E8B0', c2: '#3C9C58', ch: '龟' },
  { name: '鹈鹕后援会会长', status: 'busy', c1: '#FFC0D8', c2: '#D8488C', ch: '鹈' },
  { name: '热带鱼_007', status: 'offline', c1: '#C8D4E0', c2: '#8C9CB0', ch: '鱼' },
  { name: '单车修理铺·老周', status: 'online', c1: '#FFE0A0', c2: '#D88C2C', ch: '周' },
];
const CONTACTS2 = [
  { name: '像素游戏厅老板', status: 'online', c1: '#C8B0FF', c2: '#6C48D8', ch: '店' },
  { name: '像素少年 1987', status: 'offline', c1: '#C8D4E0', c2: '#8C9CB0', ch: '像' },
  { name: '同桌小张', status: 'away', c1: '#B8E8B0', c2: '#3C9C58', ch: '张', note: '补作业' },
];

function statusInfo(st) {
  if (st === 'online') return { color: '#2FBE52', label: '在线', text: '#2E7A3A' };
  if (st === 'away') return { color: '#E8B020', label: '离开', text: '#8A6A10' };
  if (st === 'busy') return { color: '#E04838', label: '忙碌', text: '#A02A20' };
  return { color: '#9AA4B4', label: '离线', text: '#7A8698' };
}

function drawContactRow(ctx, x, y, w, c) {
  const h = 34;
  // 每次画联系人行都保存/恢复绘图状态：行内会把 textAlign 切到 right，
  // 不让它泄漏到后面的分组标题（“同学”“群聊”）。
  ctx.save();
  if (c.selected) {
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, '#2A62C8'); g.addColorStop(1, '#6C9EE8');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }
  const cy = y + h / 2;
  drawAvatarBlock(ctx, x + 22, cy, 26, c.c1, c.c2, c.ch, '#FFFFFF');
  const si = statusInfo(c.status);
  ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x + 34, cy + 9, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = si.color; ctx.beginPath(); ctx.arc(x + 34, cy + 9, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = c.selected ? '800 16px ' + FZH : '600 16px ' + FZH;
  ctx.fillStyle = c.selected ? '#FFFFFF' : (c.status === 'offline' ? '#7A8698' : '#16294A');
  ctx.fillText(c.name, x + 44, cy + 1);
  ctx.textAlign = 'right'; ctx.font = '500 13px ' + FZH;
  ctx.fillStyle = c.selected ? '#FFE066' : si.text;
  ctx.fillText(c.note || si.label, x + w - 10, cy + 1);
  ctx.restore();
}

/** 分组树的折叠三角：展开=向下实心三角，折叠=向右实心三角；以 (cx, cy) 为中心。 */
function drawChevron(ctx, cx, cy, expanded, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  if (expanded) {
    ctx.moveTo(cx - 5, cy - 3); ctx.lineTo(cx + 5, cy - 3); ctx.lineTo(cx, cy + 3.8);
  } else {
    ctx.moveTo(cx - 3, cy - 5); ctx.lineTo(cx + 3.8, cy); ctx.lineTo(cx - 3, cy + 5);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 联系人树的分组标题行：折叠三角 + 组名 + (已显示/总数)。
 * 每组标题都在这里显式重设 textAlign='left' / textBaseline='middle'，
 * 不依赖调用前 ctx 的对齐状态；三角与文字共用同一行中线，垂直居中。
 */
function drawGroupHeader(ctx, S, y, label, expanded) {
  const rowH = 24;
  ctx.save();
  // 轻量行底色 + 下沿细线，让分组成为联系人树的“行头”
  ctx.fillStyle = 'rgba(255,255,255,0.46)';
  ctx.fillRect(S.x + 9, y, S.w - 18, rowH);
  ctx.fillStyle = 'rgba(160,184,220,0.5)';
  ctx.fillRect(S.x + 9, y + rowH - 1, S.w - 18, 1);
  drawChevron(ctx, S.x + 19, y + rowH / 2 + 0.3, expanded, '#1B3A72');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '700 15px ' + FZH;
  ctx.fillStyle = '#1B3A72';
  ctx.fillText(label, S.x + 32, y + rowH / 2 + 0.5);
  ctx.restore();
  return y + rowH;
}

/** 分组之间的细分隔线（1px 深线 + 1px 亮线）。 */
function drawGroupSeparator(ctx, S, y) {
  ctx.fillStyle = '#9CB0D0';
  ctx.fillRect(S.x + 12, y, S.w - 24, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.58)';
  ctx.fillRect(S.x + 12, y + 1, S.w - 24, 1);
}

/** 群聊条目的 18×18 小群徽标（与联系人头像中心同一条缩进线）。 */
function drawGroupBadge(ctx, cx, cy, size) {
  const x = cx - size / 2;
  const y = cy - size / 2;
  ctx.save();
  const g = ctx.createLinearGradient(x, y, x + size, y + size);
  g.addColorStop(0, '#8CD8FF');
  g.addColorStop(1, '#3C88DC');
  ctx.fillStyle = g;
  roundRectPath(ctx, x, y, size, size, 5);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.4;
  roundRectPath(ctx, x, y, size, size, 5);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(20,50,110,0.45)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, x - 0.5, y - 0.5, size + 1, size + 1, 5.5);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 11px ' + FZH;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('群', cx, cy + 0.5);
  ctx.restore();
}

function drawSidebar(ctx, local, ql) {
  const S = UI.SIDEBAR;
  ctx.save();
  const g = ctx.createLinearGradient(S.x, 0, S.x + S.w, 0);
  g.addColorStop(0, '#DCE8F9'); g.addColorStop(1, '#C4D8F2');
  ctx.fillStyle = g; ctx.fillRect(S.x, S.y, S.w, S.h);
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(S.x, S.y, 1, S.h);
  ctx.fillStyle = '#98AAC8'; ctx.fillRect(S.x + 1, S.y, 1, S.h);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = '800 20px ' + FZH; ctx.fillStyle = '#163B7A'; ctx.fillText('好友列表', S.x + 14, S.y + 30);
  ctx.font = '600 14px ' + FMONO; ctx.fillStyle = '#4A6A9A'; ctx.textAlign = 'right'; ctx.fillText('12 / 48', S.x + S.w - 12, S.y + 29);
  // 搜索框
  sunkenRect(ctx, S.x + 12, S.y + 40, S.w - 24, 26, '#FFFFFF');
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '500 14px ' + FZH; ctx.fillStyle = '#8C98AA'; ctx.fillText('查找联系人…', S.x + 22, S.y + 53.5);

  // —— 联系人树：三个分组共用 drawGroupHeader（三角与文字同一中线、同一左内边距 S.x+32）；
  //    列表项统一缩进：头像/群徽标中心 S.x+42，昵称/群名从 S.x+64 起。
  const rowX = S.x + 20;
  const rowW = S.w - 32;
  let y = S.y + 76;

  // 分组 1：我的好友
  y = drawGroupHeader(ctx, S, y, '我的好友 (6/24)', true);
  for (let i = 0; i < CONTACTS.length; i += 1) drawContactRow(ctx, rowX, y + i * 34, rowW, CONTACTS[i]);
  y += CONTACTS.length * 34 + 6;
  drawGroupSeparator(ctx, S, y);
  y += 9;

  // 分组 2：同学
  y = drawGroupHeader(ctx, S, y, '同学 (3/18)', true);
  for (let i = 0; i < CONTACTS2.length; i += 1) drawContactRow(ctx, rowX, y + i * 34, rowW, CONTACTS2[i]);
  y += CONTACTS2.length * 34 + 6;
  drawGroupSeparator(ctx, S, y);
  y += 9;

  // 分组 3：群聊（展开的树节点；群徽标与头像是同一条缩进线）
  y = drawGroupHeader(ctx, S, y, '群聊 (2)', true);
  const groups = [['鹈鹕后援会', '36/100'], ['复古像素同好会', '12/50']];
  for (let i = 0; i < groups.length; i += 1) {
    const cy = y + 12 + i * 24;
    drawGroupBadge(ctx, rowX + 22, cy, 18);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '600 14px ' + FZH; ctx.fillStyle = '#24446E';
    ctx.fillText(groups[i][0], rowX + 44, cy + 0.5);
    ctx.textAlign = 'right'; ctx.font = '500 12px ' + FMONO; ctx.fillStyle = '#5A78A0';
    ctx.fillText(groups[i][1], rowX + rowW - 10, cy + 0.5);
  }
  y += groups.length * 24 + 8;

  // 列表结尾的小字（清楚收束联系人树）
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '500 12px ' + FZH; ctx.fillStyle = '#8496B6';
  ctx.fillText('— 已显示全部 9 位联系人 —', S.x + S.w / 2, y + 12);

  // 签名框
  const sy = S.y + S.h - 168;
  sunkenRect(ctx, S.x + 12, sy, S.w - 24, 92, '#F4F8FF');
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.font = '700 14px ' + FZH; ctx.fillStyle = '#1B3A72'; ctx.fillText('我的签名', S.x + 22, sy + 22);
  ctx.font = '500 14px ' + FZH; ctx.fillStyle = '#3A4C68';
  ctx.fillText('今天也要骑车上路～', S.x + 22, sy + 46);
  ctx.fillStyle = '#7A8CA8'; ctx.fillText('（离线勿扰，画画中）', S.x + 22, sy + 68);
  // 底部按钮
  const by = S.y + S.h - 60;
  raisedRect(ctx, S.x + 12, by, 114, 36, '#DCE6F4');
  text(ctx, '添加好友', S.x + 69, by + 19, '700 15px ' + FZH, '#12305E', 'center', 'middle');
  raisedRect(ctx, S.x + 134, by, 118, 36, '#DCE6F4');
  text(ctx, '语音通话', S.x + 193, by + 19, '700 15px ' + FZH, '#12305E', 'center', 'middle');
  ctx.restore();
}

function drawScrollbar(ctx) {
  const M = UI.MSG;
  const sx = M.x + M.w - 18;
  ctx.fillStyle = '#E6ECF6'; ctx.fillRect(sx, M.y, 18, M.h);
  ctx.fillStyle = '#B8C6DC'; ctx.fillRect(sx, M.y, 1, M.h);
  raisedRect(ctx, sx + 2, M.y + 3, 14, 16, '#DCE4F0');
  raisedRect(ctx, sx + 2, M.y + M.h - 19, 14, 16, '#DCE4F0');
  ctx.fillStyle = '#4A5A78'; ctx.beginPath(); ctx.moveTo(sx + 9, M.y + 8); ctx.lineTo(sx + 14, M.y + 14); ctx.lineTo(sx + 4, M.y + 14); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(sx + 9, M.y + M.h - 8); ctx.lineTo(sx + 14, M.y + M.h - 14); ctx.lineTo(sx + 4, M.y + M.h - 14); ctx.closePath(); ctx.fill();
  raisedRect(ctx, sx + 2, M.y + 230, 14, 120, '#C8D4E6');
  ctx.fillStyle = '#6C7E9C'; for (let i = 0; i < 3; i += 1) ctx.fillRect(sx + 6, M.y + 250 + i * 16, 6, 2);
}

// ---------------------------------------------------------------------------
// 窗口总装（不含 GIF 内容）：标题、菜单、头部、消息区、输入区、侧栏
// ---------------------------------------------------------------------------

export function drawWindowBase(ctx, state) {
  const { local = 3, ql = 0, dots = 3 } = state || {};
  const W = UI.WINDOW;
  ctx.save();
  // 窗口投影与灰蓝斜角外框
  ctx.fillStyle = 'rgba(8,20,46,0.30)'; ctx.fillRect(W.x + 9, W.y + 11, W.w, W.h);
  raisedRect(ctx, W.x, W.y, W.w, W.h, '#C9D6EA');
  ctx.fillStyle = '#F6F9FE'; ctx.fillRect(W.x + 3, W.y + 3, W.w - 6, 1);
  ctx.fillStyle = '#E4ECF8'; ctx.fillRect(W.x + 3, W.y + 3, 1, W.h - 6);
  // 内衬底色
  ctx.fillStyle = '#DDE6F4'; ctx.fillRect(W.x + 4, W.y + 4, W.w - 8, W.h - 8);
  drawTitleBar(ctx);
  drawMenuBar(ctx);
  drawChatHeader(ctx, local, ql, dots);
  // 消息区
  const M = UI.MSG;
  drawMessageTopLine(ctx);
  ctx.strokeStyle = '#9FB2CE'; ctx.lineWidth = 1; ctx.strokeRect(M.x + 0.5, M.y + 0.5, M.w - 1, M.h - 1);
  drawScrollbar(ctx);
  drawInputArea(ctx, local, ql);
  drawSidebar(ctx, local, ql);
  ctx.restore();
}

export default { UI, drawDesktop, drawWindowBase, drawBubbleBack, drawGifFrameBack, drawGifFrameTrim, drawSticker };
