# 《鹈鹕测试》原创程序配乐（audio/）

143 秒、120 BPM、D 大调的原创轻快主题「骑车的鹈鹕」贯穿全片：Intro → 21 个时代版块 →
Outro 齐奏渐弱 → 最后一声车铃。全部声音由 Web Audio API 程序合成（无任何外部音频素材、
无采样、无第三方库）；实时与离线共用同一份总谱与同一组声部合成函数。

- 23 个段落（Intro + 21 版块 + Outro）全部手写编排，无占位、无 TODO。
- 22 个过框时刻车铃、链条律动、各时代关键音效全部取自 `src/beat/timeline.js` 的 `FILM_CUES`，不硬编码。
- 实时引擎为**窗口化实时调度**（不预渲染整片），`init()` 约 2 秒；离线 WAV 为 48 kHz / 16-bit 立体声 143.000 s。

## 目录

| 文件 | 作用 |
| --- | --- |
| `index.js` | 公共入口：`createAudioEngine` / `prepareAudioEngine` / `renderOfflineAudio` / `audioBufferToWav` / 分析工具与清单 |
| `engine.js` | 实时引擎：AudioContext、窗口化调度、暂停/续播/定位、扬声器与录音流两路输出 |
| `score.js` | 全片总谱：主题、和声、23 段编曲、全局车铃/链条/通电/末铃层、版块响度平衡 `SECTION_GAIN` |
| `vaporwave.js` | 第 19 版块「蒸汽波」五步规格：151.2 BPM / F# 大调源素材（OfflineAudioContext 渲染为 AudioBuffer）→ 0.7937 磁带处理 |
| `render.js` | 离线整片渲染 `renderOfflineAudio`、母带后处理 `finalizeBuffer`、统计 `analyzeAudioBuffer` |
| `wav.js` | 16-bit PCM WAV 编码 `audioBufferToWav` 与头解析 `parseWavHeader` |
| `dsp.js` | 确定性 PRNG、噪声缓冲、混响 IR、`connectOut`、离线声部收割器 `createReaper`、窗口门控 `voiceBlocked` |
| `mix.js` | 干声总线（music / perc / fx）+ 卷积混响发送总线 |
| `voices.js` | 弓弦、钢琴、木琴、甘美兰金属片琴、编钟、管风琴、吹管（骨笛/笛/箫/陶笛）、原始吟唱 |
| `plucked.js` | 埃及竖琴、琵琶（轮指）、古琴（散音/泛音）、三味线、西塔琴、FM 萨克斯、FM 电钢琴、无品贝斯 |
| `percussion.js` | 底鼓、手鼓、通鼓、木鼓、木块、沙锤、镲、军鼓、拍手、边击、塔布拉、甘美兰锣、小锣、定音鼓 |
| `synth.js` | 芯片音乐（两路脉冲 + 三角 + 噪声）、示波器正弦蜂鸣/李萨如扭曲音、现代脉冲、流行主音/贝斯、MIDI 铃、点赞与消息提示音 |
| `sfx.js` | 自行车铃、链条轻响、走调弦乐簇尖叫、闪光灯、通电、噪声扫频、风、掠过声、风铃 |
| `offline.html` | 无头 Chrome 离线渲染页：`window.__PELICAN_AUDIO_OFFLINE__`（由 `tools/render-audio.mjs` 驱动） |
| `../tools/render-audio.mjs` | 零依赖 CLI：无头 Chrome + OfflineAudioContext → WAV，附逐样本自检与报告 |

## 音乐设计

- **调性 / 速度**：D 大调五声音阶（D E F# A B），120 BPM（拍 0.5 s、八分 0.25 s、小节 2 s）；每版块 3 小节（6 s）。
- **主题「骑车的鹈鹕」**（`THEME_BARS`，MIDI 音高）：
  - 第 1 小节（呈示）：`A4 D5 F#5 A5 | B5 A5 F#5 D5`
  - 第 2 小节（高光）：`E5 F#5 E5 D5 | B4(2拍) D5 E5`，强拍 local 3.0 落在长音 B4 上
  - 第 3 小节（回转）：`B4 D5 E5 F#5 | A5 F#5 E5(2拍)`
  - Outro 追加 `: M3 / M4 / FINALE`（`D6` 高光与 D 大调收束）。
- **和声**（`CHORD_SEGMENTS`）：`D`（0–2 s）→ `Bm`（2–3 s）→ `G`（3–5 s）→ `Dadd9`（5–6 s）。
- **小调化**：《呐喊》《诺斯费拉图》把 F#→F、B→Bb（`minorize`），旋律轮廓与节奏不变，和声转为 Dm–Bb–Gm–Dm。
- **脚踏节奏**：链条轻响在每个版块的八分网格上轻重交替（留白版块 5 宋、9 八大山人与 19 蒸汽波不设）；22 个过框车铃精确落在 `FILM_CUES.bells` 的时刻（第一次击打 t+0.000 s，两击/三击「叮铃 / 叮铃铃」，2.4/2.5 kHz 非谐泛音 + 拍频 + 拨铃噪声）。

### 各版块配器与关键事件（全部读取 `FILM_CUES`）

| # | 版块（起–止 s） | 配器 / 编曲 | 关键事件 |
| --- | --- | --- | --- |
| – | Intro（0–5） | 低音弦乐组、大提琴主题低八度、定音鼓滚奏 | t=2.0 字幕强拍重音；4.0–4.94 滚奏渐强送向 5.0 首铃 |
| 1 | cave（5–11） | 低沉手鼓型、骨笛主题（低八度回声）、oh/ah 原始吟唱、种子沙锤 | local 3.0 大鼓重音 + 吟唱齐起 |
| 2 | egypt（11–17） | 埃及竖琴主题 + 八分分解和弦、五声刮奏、轻沙锤 | local 3.0 上扫和弦 |
| 3 | han（17–23） | 双八度青铜编钟旋律、低音编钟、大锣、磬、低弦垫底 | local 3.0 大钟重鸣 + 编钟和弦 |
| 4 | tang（23–29） | 琵琶旋律（长音轮指 22 次/秒、短音拨奏）、倚音、分解伴奏、木鱼、刮奏 | local 3.0 B4 轮指渐强 + 高八度轮指 |
| 5 | song（29–35） | 古琴散音/按音/泛音 + 箫（低八度主题）、风与低弦留白 | local 3.0 三声泛音叠响（极高区） |
| 6 | qingming（35–41） | 竹笛主题 + 倚音/尾音跑动、鼓/木鱼/锣/镲、弹拨与拨奏低音 | local 3.0 小锣 + 镲 + 鼓点重音 |
| 7 | maya（41–47） | 陶笛主题 + 附点回声、木鼓循环、种子沙锤、低弦持续音 | local 3.0 重木鼓 + 陶笛鸟鸣 |
| 8 | mughal（47–53） | 西塔琴（meend 滑音 + 波形折叠共鸣）、tanpura 持续音、塔布拉 theka / 加花 | local 3.0 大滑音 + 塔布拉花奏 |
| 9 | bada（53–59） | 独奏箫（低八度主题、长颤音、极轻高八度回声）+ 极轻风 | 无打击、无低音、大面积留白 |
| 10 | wayang（59–65） | 甘美兰金属片琴主题、bonang 穿插、大锣/kempul、肯当鼓 | local 3.0 大锣 + 金属片琴和弦 |
| 11 | ukiyoe（65–71） | 三味线主题 + 切分「チャ」和弦 + 空弦闷击、太鼓/木块、拨奏低音 | local 3.0 重拍太鼓 + 齐拨 |
| 12 | vangogh（71–77） | 弦乐琶音（左右交替）、小提琴节奏主题、大提琴和声与对位、风铃 | local 3.0 星光闪烁 + 定音鼓 + 噪声涌起 |
| 13 | scream（77–83） | 小调化震音弦乐和声/旋律 + 低音震音、定音鼓 | `scream` 79.6 渐强 → 80.0 走调弦乐簇（9 条微分音滑弦 + 噪声尖啸）持续到 80.8 |
| 14 | bauhaus（83–89） | 木琴爵士主题、行走低音、swing 踩镲/边击/软底鼓 | 85.0–85.8 木琴「零件四散」+ 木块；86.0 上扫刮奏 + 和弦/木块/低音吸附 |
| 15 | nosferatu（89–95） | D 小调管风琴持续和弦 + 加速钢琴分解和弦/八度顿音主题、定音鼓 | local 3.0 减和弦惊魂重击（管风琴 + 钢琴） |
| 16 | oscilloscope（95–101） | 纯正弦蜂鸣主题（轻回声）、50/100/150/200 Hz 电子管嗡鸣、CRT 底噪 | 95.0 通电升频 + 电弧；`oscKnob` 98.0–98.85 李萨如扭曲音，98.85 回升「叮」后回归正常 |
| 17 | pixel（101–107） | 方波 I 主题（25%）、方波 II 16 分琶音（12.5%）、三角波低音、噪声鼓、三角波底鼓 | `pixel`：103.4 起跳上扫；103.75 三连上行金币；104.0 五声七连 1UP；104.8 落地尘土 |
| 18 | chat（107–113） | FM MIDI 铃声主题/分解、低音、虚构消息提示音当打击乐（in/out/tick/pop） | `chatShake` 110.0–110.45：17 Hz 噪声震颤 + 12 连跳音 + 重拍 |
| 19 | vaporwave（113–119） | 见下节「蒸汽波五步规格」 | 113.0–113.8 减速；116.0–117.0 跳针 4 次；118.5–119.0 加速回原速 |
| 20 | shortvideo（119–125） | 四拍底鼓/拍手/16 分踩镲、合成贝斯、切分脉冲和弦、流行主音 + 八度铃、原创「点赞」上行小铃 | local 3.0 镲片 + 和弦重音 + 点赞连击；125.0 恰好过框 |
| 21 | svg（125–131） | 干净原声钢琴主题、逐段打开低通的 16 分合成器脉冲、心跳底鼓、轻踩镲、贝斯 | local 4.5 起暖色弦乐铺底 + 上行钢琴琶音 + 风铃 + 上行噪声（丝滑成稿） |
| – | Outro（131–143） | FM 萨克斯 / 竹笛 / 钢琴 / 主音 / 方波齐奏主题 M1→M4→FINALE；弦乐 + 管风琴和声；竖琴/琵琶/三味线/西塔琴/木琴/金属片琴/FM EP 拼贴；鼓组/塔布拉/手鼓/大锣 | 131 大锣+全奏；133–135 推镜渐弱；135/135.5/136 闪光灯咔嚓；137 定音鼓；141–142 掠过风声 + 渐弱至静；`outroLastBell` 142.0 单声长鸣，尾音收束到 143.0（末样本为 0） |

响度平衡：`SECTION_GAIN`（score.js）按整片实测逐版块校准；`connectOut` 在创建声部时统一套用，所以实时/离线完全一致。
全片 23 个区段 RMS 在 −22.96…−24.88 dBFS（均值 −23.90，极差 1.92 dB），主音量由总线压缩（阈值 −15 dB、比 2.6、补偿 0.75）统一控制。

## 蒸汽波五步规格（`audio/vaporwave.js`）

1. **原创源素材**：`renderVaporSource(sampleRate)` 用独立 `OfflineAudioContext` 渲染 4 小节 × 151.2 BPM 的 F# 大调（比主调 D 大调高 4 个半音）素材：
   - FM 电钢琴大七/小九和弦（`F#maj7 | D#m9 | Bmaj9 | C#13`，铺底 + 切分重击）、
   - 无品贝斯（滑音线条）、FM 萨克斯主旋律变奏（前三小节为 D 大调主题移高 4 半音后的下八度照应，第 4 小节回转句 + 倚音）、
   - 轻柔门限混响鼓（`gatedSnareTail`：噪声包络 0.17 s 后 28 ms 截断；轻踩镲/开镲/沙锤）→ AudioBuffer。
2. **磁带处理**（主混音中）：
   - `playbackRate = 0.7937`（速度与音高同降 4 半音：151.2×0.7937 = 120.007 BPM，回到 D 大调；`2^(-4/12)=0.7937`）；
   - 4.0 s 立体声长混响（`ConvolverNode`，湿 0.95 / 干 0.5，湿声为主）；
   - 约 4 kHz 低通（`BiquadFilter` lowpass）；
   - 0.5 Hz 正弦 LFO → 9 cents `detune`（磁带摇晃）；
   - 很轻的磁带底噪（白噪 1.7 kHz 高通，经过 4 kHz 低通）。
3. **进入/离开**：进入 local 0–0.8 s，`playbackRate` 线性 1.0→0.7937；离开 local 5.5–6.0 s 线性 0.7937→1.0。
   源位置按速率曲线积分（`describeVaporTape`）：local 3.0 → 2.4636 s；3.0–4.0 跳针；4.0 → 3.2573 s；6.0 → 4.8963 s（源长 7.349 s）。
4. **跳针**：local 3.0–4.0（`FILM_CUES.vaporwave.loopStart/loopEnd`）截取源素材 2.3810 s 处的一个八分音符（0.1984 s = 源半拍；慢放后正好 0.25 s = 当前半拍），以 0.7937 速率循环 4 次（`loopCount=4, loopPeriod=0.25`），随后在 local 4.0 从源位置 3.2573 s 接回正常播放。
   - 干声验证（`wet=0,dry=1,hiss=0`）：四次循环两两波形相关 **0.9289 / 0.9899 / 0.8084**，循环段 RMS 恒定（−22.62…−22.64 dBFS）；接回下一段后相关降到 0.0327。
   - 整片湿声（长混响 + 底噪）中相关约 0.12–0.41（混响尾音来自不同前文，会自然打散波形相关），`.artifacts/audio/audio-qa.md` 同时记录两者。
5. **实时复用**：源素材在 `engine.init()` 中按 ctx.sampleRate 渲染一次并按采样率缓存（同一页面多次 createAudioEngine 复用）；`scheduleVaporwave` 支持 `skipBefore`，从版块中段定位时按源位置/速率曲线接续。

## 实时引擎 API

```js
import { createAudioEngine, prepareAudioEngine } from './audio/index.js';

const engine = createAudioEngine();      // 同步返回，不创建 AudioContext
await engine.init();                     // 首次：建 AudioContext + 总线 + 录音流 + 预渲染蒸汽波源素材
await engine.playFrom(t);                // 从绝对秒 t 起播；Promise 在音频真正到达 t（短 lead 结束）时 resolve
engine.pause();                          // 暂停并冻结时间
await engine.resumeFrom(t);              // 等同 playFrom(t)
await engine.seek(t, playing);           // 播放中：等同 playFrom(t)（Promise 到锚点 resolve）；暂停态：仅定位、立即 resolve
engine.setMuted(true);                   // 只关扬声器，录音流不受影响
const stream = engine.getRecordingStream(); // MediaStream（init resolve 后同步可用，1 条 audio track）
engine.getContext(); engine.getTime(); engine.getDuration(); engine.isPlaying; engine.isReady;
engine.getEpochInfo();                   // { target, filmTime, delta, anchorCtxTime, leadMs, pendingLead, ctxState, playing, windowSize, lookahead } | null
engine.dispose();
```

### 音画同步（playFrom Promise 与 getEpochInfo）

- `playFrom(t)`（以及播放中的 `seek(t, true)` / `resumeFrom(t)`）保留 **0.16 s lead**（用于调度第一个窗口、避免起步爆音），但返回的 **Promise 在 `ctx.currentTime` 到达锚点 `anchorCtxTime = delta + t`（即音频真正开始播出 t 时刻）后才 resolve**；此时 `engine.getTime()` 与 `t` 的差 < 1 ms、`getEpochInfo().leadMs ≈ 0`、`pendingLead === false`。
  - 暂停态准时续播（`ctx.resume()`）时 Promise 在时钟真正恢复推进后（约 10–50 ms）resolve。
  - `playFrom` 在 `t ≥ 143` 时立即 resolve；被后续 `playFrom/seek` 取代时旧 Promise 也会尽快 resolve。
- **播放器集成方式**：
  1. 某处发起播放/续播/定位时，把 `engine.playFrom(t)`（或 `engine.seek(t, true)`）的 Promise **await**，然后才让视觉时钟从 `t` 起走 / 继续；或 await 后用 `engine.getTime()` 作为视觉时钟的新起点（≈t）。
     例：`await engine.seek(target, true); player.setClock(target);`  /  `await engine.playFrom(t); player.setClock(engine.getTime());`
  2. 若不想改成 await：调用后立刻读 `const i = engine.getEpochInfo()`，将视觉时钟的启动延后 `i.leadMs` 毫秒（或这段时间视觉先停在/回退到 `i.target`）；`i.pendingLead` 表示仍在 lead 内。
  3. 不 await、也不读 `getEpochInfo()` 的调用仍然有效且不报错；此时视觉时钟不会等待 lead，音频相对画面晚约 0.16 s 开始。
- `getEpochInfo()` 每帧也可读：`filmTime = ctx.currentTime − delta`（与 `getTime()` 相同，夹在 [0,143]）；无 epoch（未播放/已结束/已释放）返回 `null`。

### 窗口化实时调度（不预渲染整片）

- `init()`：`new AudioContext` → master（与离线相同的 DynamicsCompressor：阈值 −15 / knee 16 / 比 2.6 / attack 12 ms / release 220 ms → 补偿增益 0.75）→ 分两路：
  1. `speakerGain`（静音只改这一路）→ `ctx.destination`；
  2. `MediaStreamAudioDestinationNode`（录制流始终满音量）。
  然后 `await renderVaporSource(ctx.sampleRate)`（约 1.9–2.3 s，按采样率缓存）。**不合成整片**。
- `playFrom(t)`：先暂停时钟（`ctx.suspend()`）再建立映射 `ctxTime = filmTime + delta`（`delta = ctx.currentTime + 0.16 − t`），新建 buses + `createReaper()`，同步调度第 1 个 0.75 s 窗口，然后 `ctx.resume()`，并由 90 ms 定时器把后续窗口滚动调度到 `filmNow + 2.0 s`。
  - 每次只调用同一份 `scheduleScore(ctx, buses, { vaporSource, timeOffset: delta, window: {start,end}, firstWindow, vaporPlan })`；
    `buses.window` 会被所有声部函数入口的 `voiceBlocked(buses, t)` 检查，窗口外的音符直接跳过（不创建节点）。`FILM_CUES` 通过 `shiftCues(FILM_CUES, delta)` 平移到 ctx 时间域：只给**绝对时刻**数值加 delta；`local` 子树、`chatShake.duration` 以及蒸汽波的 `slowRate=0.7937 / loopCount=4 / loopPeriod=0.25` 等**非时间常量**原样保留（`UNSHIFTED_CUE_KEYS`）。若把这些非时间常量也加上 delta，实时蒸汽波的 `playbackRate` 会变成负数、循环 0 次而近乎无声。
  - `createReaper` 的 `update(ctx.currentTime, 0.9)` 在检查点才把即将发声的声部接上总线、把已结束的声部断开，实时音频线程只处理「此刻真正发声」的节点。
  - 片尾 / 音效等直接创建的节点（电子管嗡鸣、示波器回升音、像素底鼓、窗口抖动、蒸汽波）也按窗口门控或带 `skipBefore` 接续；Outro 渐弱曲线用 `applyGainCurve` 支持负时间起点（从中段/片尾起播时线性插值接续，不向 `AudioParam` 传负数）。
- `pause()`：`ctx.suspend()` 冻结同一份调度与时钟（不销毁已调度内容）。`playFrom(暂停时刻)`（±0.2 s 内）只需 `ctx.resume()`，不重建、不重排。
- 其它定位（暂停态 seek 后 playFrom、播放中 seek、跨段落 / 蒸汽波中段 / 片尾）会废弃旧 epoch（断开 sum、停止全部已创建 source）、按目标时刻重建起始窗口。重建代价只与 1–2 个窗口有关（约 50–130 ms），不是整片。
- 声音内容、编排、增益、总线压缩与离线整片渲染完全同源；差别只在于离线还有首尾 5/80 ms 淡变（`finalizeBuffer`）。

### 实测（本机无头 Chrome，--autoplay-policy=no-user-gesture-required）

完整证据：`.artifacts/audio/live-qa.json`（20 项检查全部通过）与 `.artifacts/audio/live-qa.md`。

| 项目 | 结果 |
| --- | --- |
| `init()` | **1.8–2.3 s**（48 kHz、ctx running、录制流 1 条 audio track） |
| `await playFrom(113)` | 调用→Promise resolve **299 ms**；resolve 当刻 getTime=113.000、leadMs=0、pendingLead=false |
| 113–119 s 实时输出（6.2 s / 31 采样） | mean RMS **0.0545**，min 0.0338，**silentCount=0**；6 个秒窗均值 0.048–0.060；离线同段 RMS 0.0662（−23.58 dBFS，实时/离线比 0.82，为 Analyser 读录音流的量级；无静音） |
| 蒸汽波 playbackRate 事件（实时捕获） | 全部为正：1.0 → 线性 0.7937（0.8 s）→ 0.7937 保持/4 次跳针成对事件 → 0.7937 保持 → 线性回 1.0（118.5–119.0 s） |
| `await playFrom(114.6)` | 286 ms resolve → getTime=114.600；1.4 s 采样 mean 0.0528 / min 0.0351 / silent 0 |
| `await playFrom(116.5)`（跳针中段） | 304 ms resolve → getTime=116.500；1.4 s 采样 mean 0.0398 / min 0.0211 / silent 0 |
| `await seek(80, true)` | 252 ms resolve → getTime=80.000；1.0 s 采样 mean 0.0772 / min 0.0440 / silent 0 |
| `await seek(142.8, true)` | 262 ms resolve → getTime=142.800；500 ms 后 t=143.000、playing=false；无异常 |
| `await playFrom(142.0)`（最后车铃） | 237 ms resolve → getTime=142.000；500 ms 采样 mean 0.0324 / min 0.0097 / silent 0 |
| pause → `playFrom(暂停点)` | 暂停时间冻结（30.320 → 30.320，playing=false）；恢复调用 **51 ms** resolve → t=30.331 继续推进；采样 mean 0.0547 / silent 0 |
| `setMuted(true)` | 录音流 RMS 仍 mean 0.0564 / min 0.0422 / silent 0（静音只影响扬声器） |
| dispose() | AudioContext closed，isReady=false |
| 浏览器异常 | `Runtime.exceptionThrown` 0 条 / `console.error` 0 条 |

> 注：表中"调用→Promise resolve"包含 0.16 s lead：Promise 在音频真正到达目标时刻后 resolve。不 await 的调用仍会正常起播，但视觉时钟不等待 lead，音频相对画面晚约 0.16 s；需要严格对齐时 await Promise，或按 `getEpochInfo().leadMs` 延后视觉时钟。

## 离线渲染

```js
import { renderOfflineAudio, audioBufferToWav } from './audio/index.js';
const buffer = await renderOfflineAudio({ duration: 143, sampleRate: 48000 }); // AudioBuffer
const wav = audioBufferToWav(buffer); // ArrayBuffer: 16-bit PCM 交织立体声
```

`renderOfflineAudio` 一次创建整片总谱的声部，并用「挂起—收割—恢复」（每 0.25 s `OfflineAudioContext.suspend` → `createReaper.update` → `resume`）把已结束声部从总线断开，避免数万节点 × 53,600 个渲染量子；
`finalizeBuffer` 清理非有限值、加 5 ms 淡入/80 ms 淡出；若峰值超过 0.89 才整体衰减。当前成片峰值 −1.07 dBFS，未触发衰减（`gainApplied=1`）。
母带链：buses（干声 + 2.8 s 卷积混响湿声）→ 压缩（阈值 −15 dB / knee 16 / 比 2.6 / attack 12 ms / release 220 ms）→ 补偿增益 0.75 → 2 声道 48 kHz Float32 → 后处理。

### CLI：`tools/render-audio.mjs`（零 npm 依赖）

```bash
node tools/render-audio.mjs --out .artifacts/audio/pelican-soundtrack.wav --sample-rate 48000
node tools/render-audio.mjs --help
```

- 用 `tools/serve.mjs` 启动临时静态服务器 → 无头 Chrome（`--autoplay-policy=no-user-gesture-required`）→ 打开 `audio/offline.html` → `OfflineAudioContext` 渲染 → 分块（每块 196,608 bytes，base64 无跨块填充）经 CDP 取回 → 写 16-bit PCM WAV。
- 选项：`--out`（默认 `.artifacts/audio/pelican-soundtrack.wav`）、`--sample-rate`（默认 48000）、`--duration`（默认 143，可短测）、`--chrome`、`--timeout`（默认 300000 ms）、`--base-url`、`--report`（默认与输出同目录的 `render-report.json`）、`--quiet`、`--help`。
- 写出后在 Node 侧逐样本自检：PCM、2 声道、16-bit、采样率、时长 143.000±0.001 s、文件大小、峰值 <0 dBFS 且削波样本 0、可听（peak>0.05 且 RMS>0.01）、左右声道都有信号、尾部未缺。任一项失败 → 退出码 1。
- 耗时（本机 headless）：整片约 **89–115 s**（CPU / 并行任务会波动），短测 8 s 约 12–13 s；建议导出工具超时 ≥180 s 或在后台运行。这是 Chrome OfflineAudioContext 在无声卡 headless 下的节点处理成本；收割器把 143 秒整片的节点处理保持在约 1.5 分钟量级。

### 成片 WAV 与实测（`.artifacts/audio/pelican-soundtrack.wav`）

- 27,456,044 bytes · 143.000 s · 48000 Hz · 16-bit PCM · 2 声道
- 峰值 **−1.07 dBFS** · RMS **−23.89 dBFS** · 削波样本 **0** · `gainApplied=1` · 末样本 = 0
- 左右声道 RMS −23.97 / −23.81 dBFS（峰值 −1.2 / −1.07），立体声相关 0.918
- 23 个区段 RMS：−22.96 … −24.88 dBFS（均值 −23.90，**极差 1.92 dB**）；最长连续静音（<−55 dBFS）无
- 22 个过框车铃：在对应铃频（2414 / 2516 Hz）的谐振带能量相对前 0.35 s 增强 **25.2–47.0 dB**；瞬态峰值时刻均在边界后 **7.6–11.5 ms**（车铃起音 + 音频块量化）
- 关键 cue：
  - t=2.0 Intro 字幕强拍：RMS −24.35→−19.40 dBFS
  - 13 尖叫 80.0–80.8：RMS −24.38→−17.94 dBFS；一阶差分 RMS −51.7→−38.1 dB；过零率 453→1286 /s
  - 14 包豪斯 86.0 吸附：瞬态峰值在 86.0093 s（0.243）
  - 16 旋钮 98.0–98.85：过零率 686→997→520 /s（扭曲→回归）
  - 17 像素：起跳 103.436、金币 103.867、1UP 104.066、落地 104.897 附近均有瞬态；1UP 窗口 RMS −21.6 dBFS
  - 18 聊天 110.0–110.45 抖动：峰值 0.50（−6.0 dBFS），同期峰值高于前后
  - 19 蒸汽波：114.5–115.5 慢放段 RMS −20.8 dBFS；118.5–119.0 加速段 −20.4 dBFS；跳针干声验证见上
  - 20 短视频 125.0 过框瞬态 125.0077
  - Outro 闪光灯 135/135.5/136：瞬态峰值 +0.008 s 处 0.12–0.135
  - 末段：141.0–141.85（掠过前）RMS −36.6 dBFS；142.0 最后车铃后 0.5 s RMS −23.4；142.5–142.95 尾音 −41.7；142.97–143.0 −60.3 dBFS；末样本 0
- 详细报告：`.artifacts/audio/render-report.json`、`.artifacts/audio/audio-qa.json`、`.artifacts/audio/audio-qa.md`（离线，含逐版块表、22 铃表、cue JSON、蒸汽波规格自检、全部检查项）与 `.artifacts/audio/live-qa.json` / `live-qa.md`（实时验证：蒸汽波 113–119 s 实时 RMS、rate/loop 事件、同步锚点、边界 seek、录音流静音不受影响）。

## 确定性 / 版权 / 约束

- 音频合成不使用 `Math.random` / 时间种子：噪声、混响 IR、磁带混响 IR 均由内置 `mulberry32` / LCG 固定种子生成；同一份代码、同一采样率下可复现逐样本一致（离线 WAV 与实时音频共用同一套合成函数与总谱）。
- 不使用任何外部音频文件、采样、第三方库或参考仓库素材；全部乐器为加法 / FM / 滤波 / 噪声 / 包络的原创合成。
- 所有过框、关键音效时间取自 `src/beat/timeline.js`（`FILM_CUES`、`GAG`、`PANELS`）；改 cue 后离线重渲染即可同步。
- 与契约的接口一致：`createAudioEngine` / `prepareAudioEngine` / `renderOfflineAudio` / `audioBufferToWav`，引擎方法 `init/playFrom/pause/resumeFrom/seek/setMuted/getRecordingStream/getContext/dispose/isReady`（另有 `getTime/getDuration/isPlaying/muted`）。

## 已知取舍

- 实时引擎的 `init()` 约 2 s 主要花在预渲染 5 秒蒸汽波源素材（`renderVaporSource`，OfflineAudioContext）。这是契约要求「先用 OfflineAudioContext 渲染成 AudioBuffer」的部分；按 sampleRate 缓存，同页二次创建引擎可复用。
- 实时播放依赖 90 ms 定时器滚动调度；`lookahead` 2.0 s、`windowSize` 0.75 s，正常前台/后台节流 1 s 内不会断音（若标签页被浏览器完全暂停定时器，恢复后从当前时间继续）。
- 离线整片渲染受 Chrome OfflineAudioContext 在 headless 下的节点处理成本限制（~1.5 分钟），仅在 `tools/render-audio.mjs` / 导出流程中发生，不阻塞播放器首播。
- 响度目标 −23.9 dBFS RMS（峰值 −1.07 dBFS）：留有较大动态余量的纪录片式混音；若需要更响可整体调高 `render.js` 的 makeup 与 `engine.js` 的同一值（两者必须一起改以保持对拍），或后续加限幅器。
