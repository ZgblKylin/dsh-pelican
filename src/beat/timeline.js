/**
 * 《鹈鹕测试》全片时间轴、版块元数据与声画共用 cue。
 *
 * 纯 ES 模块，不依赖 DOM、Canvas 或状态：播放器、音频、舞台、导出工具都从这里取时刻。
 * 时间单位为全局秒；版块内的 `local` 为相对该版块起点的时间。
 */

export const BPM = 120;
export const BEAT = 0.5;
export const BAR = 2;
export const INTRO_END = 5;
export const PANEL_START = 5;
export const PANEL_DURATION = 6;
export const PANEL_COUNT = 21;
export const OUTRO_START = 131;
export const OUTRO_DURATION = 12;
export const DURATION = 143;

export const PANEL_WIDTH = 1777.78;
export const VIEW_LEFT = -388.89;
export const VIEW_RIGHT = 1388.89;
export const VIEW_CENTER_X = 500;
export const GROUND_Y = 842;
export const SCROLL_SPEED = PANEL_WIDTH / 6;

/** 版块签名高光的默认窗口（版块 local 秒）：第二小节强拍。 */
export const GAG = Object.freeze({ start: 2.6, peak: 3.0, end: 3.8 });

/** 逻辑可视区的统一描述，舞台通过 env.view 传给场景。 */
export const VIEW = Object.freeze({
  left: VIEW_LEFT,
  right: VIEW_RIGHT,
  width: PANEL_WIDTH,
  height: 1000,
  centerX: VIEW_CENTER_X,
  groundY: GROUND_Y,
});

const PANEL_SPECS = [
  { slug: 'cave', titleZh: '撒哈拉岩画', titleEn: 'Tassili Rock Art', era: '约前4000', stillLocal: 3.0 },
  { slug: 'egypt', titleZh: '古埃及壁画', titleEn: 'Egyptian Tomb Mural', era: '约前1300', stillLocal: 3.0 },
  { slug: 'han', titleZh: '汉画像石拓片', titleEn: 'Han Stone Relief Rubbing', era: '约100', stillLocal: 3.0 },
  { slug: 'tang', titleZh: '唐代白描', titleEn: 'Tang Baimiao Line Drawing', era: '约750', stillLocal: 3.0 },
  { slug: 'song', titleZh: '宋代青绿水墨山水', titleEn: 'Song Blue-Green Landscape', era: '约1000', stillLocal: 2.0 },
  { slug: 'qingming', titleZh: '清明上河图', titleEn: 'Along the River During Qingming', era: '约1100', stillLocal: 3.0 },
  { slug: 'maya', titleZh: '玛雅抄本', titleEn: 'Maya Codex', era: '约1200', stillLocal: 3.0 },
  { slug: 'mughal', titleZh: '莫卧儿细密画', titleEn: 'Mughal Miniature', era: '约1600', stillLocal: 3.0 },
  { slug: 'bada', titleZh: '八大山人写意', titleEn: 'Bada Shanren Ink Improvisation', era: '约1690', stillLocal: 3.0 },
  { slug: 'wayang', titleZh: '爪哇皮影戏', titleEn: 'Wayang Kulit Shadow Puppetry', era: '约1800', stillLocal: 3.0 },
  { slug: 'ukiyoe', titleZh: '日本浮世绘', titleEn: 'Ukiyo-e: Tōkaidō Road', era: '1830s', stillLocal: 3.0 },
  { slug: 'vangogh', titleZh: '梵高《星月夜》', titleEn: 'Van Gogh: The Starry Night', era: '1889', stillLocal: 3.0 },
  { slug: 'scream', titleZh: '蒙克《呐喊》', titleEn: 'Munch: The Scream', era: '1893', stillLocal: 3.0 },
  { slug: 'bauhaus', titleZh: '包豪斯几何现代主义', titleEn: 'Bauhaus Geometric Modernism', era: '1919–1920s', stillLocal: 1.5 },
  { slug: 'nosferatu', titleZh: '《诺斯费拉图》', titleEn: 'Nosferatu: Shadow Play', era: '1922', stillLocal: 3.0 },
  { slug: 'oscilloscope', titleZh: '示波器矢量图', titleEn: 'Oscilloscope Vector Display', era: '1950s', stillLocal: 1.5 },
  { slug: 'pixel', titleZh: '8-bit 复古像素游戏', titleEn: '8-bit Retro Pixel Game', era: '1980s', stillLocal: 3.0 },
  { slug: 'chat', titleZh: '早期聊天窗口', titleEn: 'Early Chat Messenger', era: '2000s', stillLocal: 4.5 },
  { slug: 'vaporwave', titleZh: '蒸汽波', titleEn: 'Vaporwave', era: '2010s', stillLocal: 2.0 },
  { slug: 'shortvideo', titleZh: '竖屏短视频', titleEn: 'Short-Form Vertical Video', era: '2020s', stillLocal: 3.0 },
  { slug: 'svg', titleZh: '现代极简 SVG 矢量与代码线框', titleEn: 'Living SVG & Code Wireframe', era: '2020s', stillLocal: 4.5 },
];

/** 各版块精确高光窗口（local 秒）。未列出的版块使用 GAG。 */
const HIGHLIGHT_SPECS = {
  bauhaus: { start: 2.0, peak: 3.0, end: 3.8 },
  oscilloscope: { start: 3.0, peak: 3.0, end: 3.85 },
  pixel: { start: 2.4, peak: 3.0, end: 3.8 },
  chat: { start: 3.0, peak: 3.0, end: 3.45 },
  vaporwave: { start: 3.0, peak: 3.0, end: 4.0 },
};

export const PANELS = Object.freeze(
  PANEL_SPECS.map((spec, i) => {
    const start = PANEL_START + PANEL_DURATION * i;
    const highlight = HIGHLIGHT_SPECS[spec.slug] || GAG;
    return Object.freeze({
      index: i,
      number: i + 1,
      id: spec.slug,
      ...spec,
      start,
      end: start + PANEL_DURATION,
      duration: PANEL_DURATION,
      gag: GAG,
      highlight: highlight === GAG ? GAG : Object.freeze({ ...highlight }),
    });
  }),
);

/** 22 个过框时刻：5 + 6k，k = 0..21。每个时刻触发一次车铃。 */
const BELLS = Object.freeze(Array.from({ length: PANEL_COUNT + 1 }, (_, k) => PANEL_START + PANEL_DURATION * k));

/**
 * 全片声画共用 cue。所有时间字段均为全局秒（`local` 子对象除外）。
 * 各 cue 的 `local` 保存同一时刻相对所属版块起点的换算值，避免两边各自硬编码。
 */
export const FILM_CUES = Object.freeze({
  bells: BELLS,

  /** 13 呐喊：local 3.0 惊恐走调爆发（77 + 3.0 = 80.0）。 */
  scream: Object.freeze({
    start: 79.6,
    peak: 80.0,
    t: 80.0,
    end: 80.8,
    local: Object.freeze({ start: 2.6, peak: 3.0, end: 3.8 }),
  }),

  /** 14 包豪斯：local 2.0–2.8 拆解，3.0 强拍吸附，3.8 前稳定（版块起点 83）。 */
  bauhaus: Object.freeze({
    start: 85.0,
    breakStart: 85.0,
    breakEnd: 85.8,
    snap: 86.0,
    peak: 86.0,
    end: 86.8,
    local: Object.freeze({ start: 2.0, breakEnd: 2.8, snap: 3.0, end: 3.8 }),
  }),

  /** 16 示波器：local 3.0 转错旋钮开始李萨如扭曲，local 3.85 下一拍拧回（版块起点 95）。 */
  oscKnob: Object.freeze({
    start: 98.0,
    twist: 98.0,
    restore: 98.85,
    end: 98.85,
    local: Object.freeze({ start: 3.0, restore: 3.85 }),
  }),

  /** 17 像素：local 2.4 起跳、2.75 吃金币、3.0 强拍 1UP、3.8 落地（版块起点 101）。 */
  pixel: Object.freeze({
    start: 103.4,
    jump: 103.4,
    coin: 103.75,
    oneUp: 104.0,
    land: 104.8,
    end: 104.8,
    local: Object.freeze({ jump: 2.4, coin: 2.75, oneUp: 3.0, land: 3.8 }),
  }),

  /** 18 聊天窗口：local 3.0 强拍窗口抖动约 0.45 s（版块起点 107）。 */
  chatShake: Object.freeze({
    start: 110.0,
    peak: 110.0,
    end: 110.45,
    duration: 0.45,
    local: Object.freeze({ start: 3.0, end: 3.45 }),
  }),

  /**
   * 19 蒸汽波（版块起点 113）：
   * 进入 0–0.8 s 减速至 0.7937；local 3.0–4.0 半拍素材跳针循环 4 次；
   * 离开 local 5.5–6.0 加速回原速。
   */
  vaporwave: Object.freeze({
    start: 113.0,
    decelStart: 113.0,
    decelEnd: 113.8,
    loopStart: 116.0,
    loopEnd: 117.0,
    loopCount: 4,
    loopPeriod: 0.25,
    accelStart: 118.5,
    accelEnd: 119.0,
    end: 119.0,
    slowRate: 0.7937,
    local: Object.freeze({
      decelStart: 0,
      decelEnd: 0.8,
      loopStart: 3.0,
      loopEnd: 4.0,
      loopCount: 4,
      loopPeriod: 0.25,
      accelStart: 5.5,
      accelEnd: 6.0,
    }),
  }),

  /** 20 短视频：进度在 local 6.0（全局 125.0）恰好走完，同刻过框。 */
  shortvideoEnd: 125.0,
  shortvideo: Object.freeze({ start: 119.0, end: 125.0 }),

  /** 15→16 过框（全局 95.0，15 的 local 6.0）强拍通电。 */
  electrify: Object.freeze({ t: 95.0, local: 6.0 }),

  /** Intro 第二条字幕在 t=2.0 强拍完全呈现，同刻 P1 从右侧进入。 */
  introSecondLine: 2.0,

  /** Outro 发布会节拍（起点 131，共 12 s）。 */
  outro: Object.freeze({
    start: 131.0,
    end: 143.0,
    pushStart: 133.0,
    pushEnd: 135.0,
    flashStart: 135.0,
    flashEnd: 136.0,
    flashes: Object.freeze([135.0, 135.5, 136.0]),
    commentAt: 137.0,
    passStart: 141.0,
    passPeak: 142.0,
    holdStart: 142.5,
    local: Object.freeze({
      pushStart: 2.0,
      pushEnd: 4.0,
      flashStart: 4.0,
      flashEnd: 5.0,
      flashes: Object.freeze([4.0, 4.5, 5.0]),
      commentAt: 6.0,
      passStart: 10.0,
      passPeak: 11.0,
      holdStart: 11.5,
    }),
  }),

  /** Outro 最后一声车铃（local 11.0）；镜头保持到 143.0。 */
  outroLastBell: 142.0,
});

/** 返回 t 时刻所处版块（PANELS 中的冻结条目）；Intro/Outro 时段返回 null。 */
export function getPanelByTime(t) {
  if (!Number.isFinite(t) || t < PANEL_START || t >= OUTRO_START) return null;
  const i = Math.min(PANEL_COUNT - 1, Math.floor((t - PANEL_START) / PANEL_DURATION));
  return PANELS[i];
}

/** 返回 t 时刻的完整时代信息，供播放器显示当前章节。 */
export function getEraInfo(t) {
  const time = Number.isFinite(t) ? Math.min(DURATION, Math.max(0, t)) : 0;
  if (time < INTRO_END) {
    return { kind: 'intro', index: -1, panel: null, local: time, titleZh: '序幕', titleEn: 'Prologue', era: '', label: '序幕 · 鹈鹕骑行艺术通史' };
  }
  if (time >= OUTRO_START) {
    const local = time - OUTRO_START;
    const clamped = Math.min(OUTRO_DURATION, local);
    return { kind: 'outro', index: PANEL_COUNT, panel: null, local: clamped, titleZh: '新闻发布会', titleEn: 'Press Conference', era: '', label: '尾声 · 新闻发布会' };
  }
  const panel = getPanelByTime(time);
  const local = time - panel.start;
  const num = String(panel.index + 1).padStart(2, '0');
  return {
    kind: 'panel',
    index: panel.index,
    panel,
    local,
    titleZh: panel.titleZh,
    titleEn: panel.titleEn,
    era: panel.era,
    label: num + ' · ' + panel.titleZh + ' · ' + panel.era,
  };
}

/** 当前时代名称：Intro 为序幕，21 个版块为「序号 · 中文名 · 年代」，Outro 为尾声。 */
export function getEraLabel(t) {
  return getEraInfo(t).label;
}
