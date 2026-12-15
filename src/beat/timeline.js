/**
 * 全片时间轴与节拍。120 BPM：1 拍 0.5s，1 小节 2s。
 * Intro 0–5s（2.5 小节），21 个版块各 6s（3 小节），Outro 131–143s（6 小节）。
 * 过框边界落在 5 + 6k，边界前后各 SEAM_HALF 秒为左右裁剪过渡窗。
 */

export const BPM = 120;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;
export const INTRO_START = 0;
export const INTRO_END = 5;
export const ERA_LEN = 6;
export const ERA_COUNT = 21;
export const OUTRO_START = 131;
export const OUTRO_END = 143;
export const DURATION = OUTRO_END;
export const FPS = 30;
export const SEAM_HALF = 0.45;
export const STAGE_X = 500;
export const STAGE_WIDTH = 1000;
export const STAGE_HEIGHT = 1000;
export const VIEW_LEFT = -3500 / 9;
export const VIEW_RIGHT = 12500 / 9;
export const SEAM_SPEED = (VIEW_RIGHT - STAGE_X) / SEAM_HALF;
/** 横向卷轴世界：每个时代版块宽 = 可见逻辑宽 1777.78，6 秒内镜头匀速推进一个版块宽。 */
export const PANEL_WIDTH = VIEW_RIGHT - VIEW_LEFT;
export const SCROLL_SPEED = PANEL_WIDTH / ERA_LEN;

/** 版块 index（0 起）在全局 t 的屏幕横向偏移：屏幕 x = 场景本地 x + dx。local=3s 时 dx=0（整版居中）。 */
export function panelShiftX(index, t) {
  const era = ERAS[Math.max(0, Math.min(ERA_COUNT - 1, index))];
  return SCROLL_SPEED * (3 - (t - era.start));
}

/** index 版块在全局 t 的本地时间（可为负：进场前）。 */
export function panelLocal(index, t) { return t - ERAS[index].start; }

/** 世界相机 X（版块 0 起点为世界 0；每个版块宽 PANEL_WIDTH）。 */
export function cameraWorldX(t) {
  if (t < INTRO_END) return 0;
  if (t >= OUTRO_START) return ERA_COUNT * PANEL_WIDTH;
  const k = Math.min(ERA_COUNT - 1, Math.max(0, Math.floor((t - INTRO_END) / ERA_LEN)));
  return k * PANEL_WIDTH + SCROLL_SPEED * (t - ERAS[k].start);
}

/** 第 j 道世界边界（j=0 为版块 1 入口，j=21 为版块 21 出口）在屏幕逻辑坐标的 X。 */
export function worldBoundaryX(j, t) {
  return STAGE_X + j * PANEL_WIDTH - cameraWorldX(t);
}

/** 21 个版块的元数据；顺序即年代顺序。 */
export const ERAS = [
  { id: 's01_sahara', n: 1, zh: '撒哈拉岩画', en: 'Saharan Rock Art', years: '约前 4000 年 · 塔西里', sound: '手鼓 · 骨笛 · 吟唱', start: 5, end: 11 },
  { id: 's02_egypt', n: 2, zh: '古埃及壁画', en: 'Ancient Egyptian Mural', years: '约前 1300 年', sound: '拨弦埃及竖琴', start: 11, end: 17 },
  { id: 's03_han', n: 3, zh: '汉画像石拓片', en: 'Han Stone Relief Rubbing', years: '约 100 年', sound: '汉代编钟', start: 17, end: 23 },
  { id: 's04_tang', n: 4, zh: '唐代白描', en: 'Tang Dynasty Baimiao', years: '约 750 年', sound: '唐代琵琶', start: 23, end: 29 },
  { id: 's05_song', n: 5, zh: '宋代青绿水墨山水', en: 'Song Blue-and-Green Landscape', years: '约 1000 年', sound: '古琴 · 箫', start: 29, end: 35 },
  { id: 's06_qingming', n: 6, zh: '清明上河图', en: 'Along the River During the Qingming Festival', years: '约 1100 年', sound: '竹笛 · 锣鼓', start: 35, end: 41 },
  { id: 's07_maya', n: 7, zh: '玛雅抄本', en: 'Maya Codex', years: '约 1200 年', sound: '玛雅陶笛 · 木鼓', start: 41, end: 47 },
  { id: 's08_mughal', n: 8, zh: '莫卧儿细密画', en: 'Mughal Miniature', years: '约 1600 年', sound: '西塔琴 · 塔布拉鼓', start: 47, end: 53 },
  { id: 's09_bada', n: 9, zh: '八大山人写意', en: 'Bada Shanren Freehand Ink', years: '约 1690 年', sound: '独奏箫', start: 53, end: 59 },
  { id: 's10_wayang', n: 10, zh: '爪哇皮影戏', en: 'Wayang Kulit', years: '约 1800 年', sound: '爪哇甘美兰', start: 59, end: 65 },
  { id: 's11_ukiyoe', n: 11, zh: '日本浮世绘', en: 'Ukiyo-e: Tōkaidō', years: '1830 年代', sound: '三味线', start: 65, end: 71 },
  { id: 's12_vangogh', n: 12, zh: '梵高《星月夜》', en: 'Van Gogh: The Starry Night', years: '1889 年', sound: '弦乐琶音 · 大提琴', start: 71, end: 77 },
  { id: 's13_munch', n: 13, zh: '蒙克《呐喊》', en: 'Munch: The Scream', years: '1893 年', sound: '弦乐震音 · 走调尖叫', start: 77, end: 83 },
  { id: 's14_bauhaus', n: 14, zh: '包豪斯几何现代主义', en: 'Bauhaus Geometric Modernism', years: '1919–1920 年代', sound: '木琴 · 极简爵士', start: 83, end: 89 },
  { id: 's15_nosferatu', n: 15, zh: '《诺斯费拉图》', en: 'Nosferatu', years: '1922 年', sound: '默片钢琴 · 管风琴', start: 89, end: 95 },
  { id: 's16_oscilloscope', n: 16, zh: '示波器矢量图', en: 'Oscilloscope Vector', years: '1950 年代', sound: '正弦蜂鸣 · 电子管嗡声', start: 95, end: 101 },
  { id: 's17_pixel', n: 17, zh: '8-bit 复古像素游戏', en: '8-bit Retro Pixel Game', years: '1980 年代', sound: '四声道 Chiptune', start: 101, end: 107 },
  { id: 's18_chat', n: 18, zh: '早期聊天窗口', en: 'Early Chat Window', years: '2000 年代', sound: 'MIDI 铃声 · 消息提示音', start: 107, end: 113 },
  { id: 's19_vaporwave', n: 19, zh: '蒸汽波', en: 'Vaporwave', years: '2010 年代', sound: '降速商场磁带 · 跳针', start: 113, end: 119 },
  { id: 's20_shortvideo', n: 20, zh: '竖屏短视频', en: 'Vertical Short Video', years: '2020 年代', sound: 'Pop Beat · 点赞音', start: 119, end: 125 },
  { id: 's21_svg', n: 21, zh: '现代极简 SVG 矢量', en: 'Modern Minimal SVG & Code', years: '2020 年代 · 大模型时代', sound: '合成器脉冲 · 钢琴', start: 125, end: 131 },
];

export const BOUNDARIES = Array.from({ length: ERA_COUNT + 1 }, (_, i) => INTRO_END + i * ERA_LEN);
export const BOUNDARY_COUNT = BOUNDARIES.length; // 22

export const INTRO_META = { id: 'intro', kind: 'intro', zh: '序幕：一本正经地胡说', en: 'Prologue', years: '—', start: 0, end: 5 };
export const OUTRO_META = { id: 'outro', kind: 'outro', zh: '尾声：新闻发布会', en: 'Press Conference', years: '至今', start: OUTRO_START, end: OUTRO_END };

/** 全片关键音画同步点（全局秒）。场景与音频共用这一份时间表。 */
export const CUES = {
  introLine1: 0.55,
  introLine2: 2.0,
  egyptFreeze: 13.0,          // 2 埃及：第 2 小节开场放慢定格
  songPush: 31.0,             // 5 宋：第 2 小节骤然推近
  munchScream: 79.0,          // 13 蒙克：第 2 小节起尖锐走调
  bauhausSplit: 85.0,         // 14 包豪斯：零件拆解
  bauhausSnap: 86.0,          // 14 包豪斯：强拍吸附拼回
  nosferatuElectrify: 95.0,   // 15→16：影子通电，化为绿色示波线
  scopeKnob: 97.0,            // 16 示波器：旋钮拧错
  scopeSnap: 98.0,            // 16 示波器：下一拍拧回
  pixelJump: 103.0,           // 17 像素：起跳
  pixelCoin: 103.5,           // 17 像素：吃到金币
  pixelOneUp: 104.0,          // 17 像素：强拍弹出 1UP
  chatShake: 110.0,           // 18 聊天：强拍窗口抖动
  vaporwaveLoop: 115.0,       // 19 蒸汽波：第 2 小节跳针开始
  vaporwaveLoopEnd: 116.0,    // 19 蒸汽波：跳针结束（4 次半拍循环）
  outroLine1: 131.5,
  outroPushStart: 134.0,
  outroLine2: 137.2,
  outroPassStart: 142.15,
  outroFinalBell: 142.5,
  outroFreeze: 142.8,
};

/** 返回 t 时刻所在版块（边界时刻归入新的一段）。 */
export function segmentAt(t) {
  if (t < INTRO_END) return INTRO_META;
  if (t >= OUTRO_START) return OUTRO_META;
  const idx = Math.min(ERA_COUNT - 1, Math.max(0, Math.floor((t - INTRO_END) / ERA_LEN)));
  return ERAS[idx];
}

/** t 时刻的版块信息：kind='intro'|'era'|'outro'，含 local、phase、index。 */
export function infoAt(t) {
  const seg = segmentAt(t);
  const kind = seg.kind || 'era';
  const start = seg.start;
  const local = t - start;
  let phase = 'bar1';
  if (kind === 'intro') phase = local < 2 ? 'bar1' : local < 4 ? 'bar2' : 'bar3';
  else if (kind === 'outro') phase = local < 2 ? 'bar1' : local < 4 ? 'bar2' : local < 6 ? 'bar3' : local < 9 ? 'bar4' : 'bar5';
  else phase = local < 2 ? 'bar1' : local < 4 ? 'bar2' : 'bar3';
  return { ...seg, kind, start, local, phase, index: kind === 'era' ? seg.n - 1 : -1 };
}

/** t 时刻位于哪个过框窗口；不在窗口内返回 null。 */
export function seamAt(t) {
  for (let b = 0; b < BOUNDARIES.length; b++) {
    const T = BOUNDARIES[b];
    const dt = t - T;
    if (Math.abs(dt) < SEAM_HALF) {
      const x = STAGE_X - dt * SEAM_SPEED;
      const oldSeg = b === 0 ? INTRO_META : (b - 1 < ERA_COUNT ? ERAS[b - 1] : OUTRO_META);
      const newSeg = b < ERA_COUNT ? ERAS[b] : OUTRO_META;
      return { boundary: b, T, dt, x, old: oldSeg, new: newSeg, ui: dt < 0 ? oldSeg : newSeg };
    }
  }
  return null;
}

/** 过框镜头轻推的强度（0…1），在边界时刻最大。 */
export function crossingPulse(t, width = 0.24) {
  let m = 0;
  for (const T of BOUNDARIES) {
    const d = (t - T) / width;
    const v = Math.exp(-d * d);
    if (v > m) m = v;
  }
  return m;
}

/**
 * 把时间量化为 fps 帧率的阶梯时间，用于皮影戏、8-bit、聊天动图的顿挫感。
 * 在过框窗口及其附近平滑回连续时间，保证左右两版块在接缝处姿势一致。
 */
export function quantizeTime(t, fps = 10) {
  let near = Infinity;
  for (const T of BOUNDARIES) near = Math.min(near, Math.abs(t - T));
  const d = near - (SEAM_HALF + 0.02);
  const blend = d <= 0 ? 0 : d >= 0.30 ? 1 : (d / 0.30) * (d / 0.30) * (3 - 2 * (d / 0.30));
  const q = (Math.floor(t * fps + 1e-7) + 0.5) / fps;
  return t * (1 - blend) + q * blend;
}

/** 版块本地时间映射为全局时间；用于 Outro 定格渲染。 */
export function eraGlobalTime(n, local) {
  return 5 + 6 * (n - 1) + local;
}

/** 全片所有需要触发的强拍时刻。 */
export function beatsBetween(t0, t1) {
  const out = [];
  const start = Math.ceil(t0 / BEAT - 1e-9);
  const end = Math.floor(t1 / BEAT + 1e-9);
  for (let k = start; k <= end; k++) out.push(k * BEAT);
  return out;
}

export default { BPM, BEAT, BAR, ERAS, BOUNDARIES, DURATION, SEAM_HALF, PANEL_WIDTH, SCROLL_SPEED, segmentAt, infoAt, seamAt, crossingPulse, quantizeTime, eraGlobalTime, beatsBetween, panelShiftX, panelLocal, cameraWorldX, worldBoundaryX };