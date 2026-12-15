# 《鹈鹕测试》音频子系统

143 秒、120 BPM、全部 Web Audio API 程序化合成；不使用任何外部音频文件、不引用任何现成旋律，也不使用 Math.random() / Date.now() 影响声音。实时引擎与离线渲染共用同一份乐谱、同一套音色合成代码与同一张混音图。

- **交付状态**：21 个时代（每段 3 小节 = 6s）、Intro（0–5s）、Outro（131–143s）全部完成；无 TODO、无占位音。
- **正式产物**：audio/build/pelican_audio.wav（48 kHz 立体声 16-bit PCM，143.0000s）。audio/build/ 已在 .gitignore 中，不随提交；重新运行工具即可生成。
- **验证**：node audio/verify.mjs 全部通过（2026-12-15 实测；详见下文「验证结果」）。
- **实时冒烟**：node audio/smoke-realtime.mjs 全部通过（真实 AudioContext + MediaRecorder 录音 + ffmpeg 解码分析）。

## 1. 模块结构

| 文件 | 职责 |
| --- | --- |
| audio/score.js | 共享原创主旋律 MELODY（24 音、3 小节）、和声 CHORDS / PROGRESSION、时间轴常量、23 声车铃时刻、Outro 淡出曲线 outroFade(t)。 |
| audio/arrange.js | 21 个时代 + Intro + Outro 的编曲；compileFilmScore() / compileFilmEvents() 输出确定性纯数据事件表（3305 条，含 456 条链条轻点、23 条车铃）；LEVEL_TRIMS 电平微调表。 |
| audio/dsp.js | 确定性 PRNG、Karplus-Strong 拨弦缓冲、周期脉冲波、噪声缓冲、ADSR、卷积混响 IR、音高换算等底层工具。 |
| audio/instruments.js | 70+ 个程序化音色函数（INSTRUMENTS 注册表）与 scheduleInstrument()；全部分音色在实时/离线共用。 |
| audio/vaporwave.js | 蒸汽波：renderVaporwaveSource()（OfflineAudioContext 渲染 151.2 BPM / E 大调源素材）+ scheduleVaporwave()（磁带低速播放、跳针、混响、低通、LFO、底噪）。 |
| audio/graph.js | 全片混音图：事件路由、2.4s 厅堂卷积、filmFade 淡出、独立 bellBus、母线压缩、master；scheduleGraphEvent() 供实时与离线共用。 |
| audio/engine.js | 实时 AudioEngine 与 createAudioEngine()；接口约定见下。 |
| audio/offline.js | renderFilmOffline()（OfflineAudioContext 滚动排程渲染完整 143s）+ audioBufferToWav()。 |
| audio/offline.html | 无头 Chrome 离线渲染桥：window.__audioReady、window.__startRender()、window.__getStatus()、window.__getAudioMeta()、window.__getWavChunk()。 |
| audio/verify.mjs | Node 无依赖 WAV 自检：格式、峰值、分段 RMS/峰值、FFT 频谱质心、过零率、过框高频跃升、Outro 淡出/末铃、乐谱结构断言；输出 verification.json。 |
| audio/engine-test.html + audio/smoke-realtime.mjs | 保留的实时引擎冒烟测试页与 Node 驱动（CDP + MediaRecorder + ffmpeg 解码）。 |
| audio/README.md | 本文件。 |
| tools/render-audio.mjs | 一键离线渲染 CLI：本地静态服务器 + 无头 Chrome（tools/cdp.mjs）→ 分块取回 WAV → 写文件 → 自检并打印报告。 |

## 2. API 契约

### 2.1 audio/engine.js —— 实时播放

~~~js
import { createAudioEngine } from './audio/engine.js';
const engine = await createAudioEngine();
await engine.prepare();                 // 可在用户手势内调用；play() 也会自动调用
await engine.play(0);                   // 从全片 fromTime 秒开始/重新开始
engine.pause();                         // 同步，冻结 getTime()
await engine.resume();                  // 从暂停位置继续
await engine.seek(79);                  // 播放中：从新位置重排；暂停中：仅更新位置
engine.getTime();                       // 全片播放时间（秒），跟随 AudioContext 时钟，暂停冻结
engine.setMuted(true);                  // 只静音 monitorGain；不影响 getStream()
const stream = engine.getStream();      // 稳定 MediaStream（prepare 后可用），供 MediaRecorder
await engine.dispose();                 // 停播、释放图、关闭 AudioContext；之后 getStream() === null
engine.duration;                        // 143
~~~

- **createAudioEngine()**：async 工厂，返回 AudioEngine 实例。
- **prepare()**：在尚未创建时同步 new AudioContext({ sampleRate: 48000, latencyHint: 'playback' })（失败则退回 new AudioContext()），立即尝试 resume()；用 OfflineAudioContext 预渲染蒸汽波磁带源（7.66s，约 2–3s 完成）；建立持久 monitorGain（→ ctx.destination）与 streamDest（MediaStreamAudioDestinationNode）。可重复/并发调用（共享同一个 Promise）；完成后 getStream() 返回稳定流。
- **play(fromTime = 0)**：先 await prepare()；若已有旧播放在播则停止并清理；以 AudioContext.currentTime + 0.06s 为锚点新建全片图；从 fromTime 起播放至 143.0s，结束自动停在 143。**调度语义**：3305 个事件的确定性事件表一次编译完成，Web Audio 节点按 AudioContext 时钟立即开始并以 4s 前瞻窗口持续调度（每 80ms 补窗），不是等事件到点才临时计算；这样既满足「fromTime 之后的全部事件由引擎自行调度」，又避免实时图一次性挂上万级节点。车铃若因主线程卡顿略迟（<0.3s）会立即补响，不丢边界铃。
- **pause()**：同步；记录当前 getTime() 并停止本次会话的所有 source / 断开图；getStream() 的流与轨道保持不变。
- **resume()**：async；从记录位置重建会话继续；未播过则从 0 开始。若播放已到 143，保持结束状态。
- **seek(fromTime)**：async；夹到 [0, 143]。播放中 = 重建会话并重排；未播放 = 只更新 paused 位置，resume 后从新位置继续。进入长音/和弦中段时会为白名单内的持续音色补发「剩余时值」的续音；拨弦、打击乐、车铃等瞬态不会重触发。
- **getTime()**：播放中 = anchorFilm + max(0, ctx.currentTime − anchorCtx)，夹在 [anchorFilm, 143]；未播放 = 暂停位置。
- **setMuted(muted)**：只对持久 monitorGain 做 12ms 线性斜坡；录音流（streamDest 支路）不受影响。
- **getStream()**：prepare 前返回 null；之后始终返回同一个 MediaStream（1 条 audio track），跨 play/pause/seek/resume 不更换。
- **dispose()**：清除定时器、停止所有已登记的 source、断开会话图、停止流轨道、关闭 AudioContext，并清空缓冲。之后实例不可复用。
- 额外只读属性：engine.isPlaying、engine.muted、engine.state（'playing' | 'paused' | 'disposed'）。
- 自动播放策略：AudioContext 在 prepare() 内同步创建并调用 resume()；play() 在 await 之后再次尝试 resume()。在点击等手势中调用 prepare() 或直接调用 play() 均可在 Chrome/Edge 启动。

### 2.2 audio/offline.js —— 离线渲染 / WAV 编码

~~~js
import { renderFilmOffline, audioBufferToWav } from './audio/offline.js';
const audioBuffer = await renderFilmOffline({ sampleRate: 48000 }); // 2ch, round(143*sr) 帧
const wavArrayBuffer = audioBufferToWav(audioBuffer);              // 16-bit PCM 立体声 WAV
~~~

- **renderFilmOffline({ sampleRate = 48000, onStatus?, cleanup? })**：先另起 OfflineAudioContext 渲染 7.66s 蒸汽波源素材（151.2 BPM、E 大调，+4 半音）；再建 OfflineAudioContext(2, round(143×sr), sr) 与完整全片图，调度全部事件与磁带系统，await startRendering() 返回渲染好的 AudioBuffer。**不依赖实时时钟**：主渲染用 OfflineAudioContext 自身的 suspend(T)/resume() 时钟滚动排程，只保留未来约 1.25s 的节点，每 0.5s 挂起时断开已结束事件（见「性能」）。sampleRate 可传 44100 等；render-audio.mjs 固定 48000。
- **audioBufferToWav(audioBuffer)**：同步返回 ArrayBuffer：RIFF/WAVE、PCM、16-bit、强制双声道，首通道/右通道交错写；源码直接可读。NaN 样本按 0 处理。
- 额外导出：DURATION（143）、CHUNK（1048576）。
- **性能说明**：早期把所有未来事件一次性接入 OfflineAudioContext 时，未来事件的 gain/filter 链也会被持续处理，整片耗时 >6 分钟；现改为 OfflineAudioContext 自身 suspend/resume 滚动排程后，全片渲染约 27–29s（无头 Chrome、48 kHz，2026-12-15 本机）。cleanup=false 时退回一次性排程，仅供调试。

### 2.3 audio/offline.html —— CDP 离线桥

页面加载后（ES module）：

| 成员 | 含义 |
| --- | --- |
| window.__audioReady | Promise；模块与 API 就绪后 resolve(true)。tools/render-audio.mjs 等待它。 |
| window.__startRender({sampleRate}) | 启动渲染（不等待）；结果存到 window.__renderPromise。 |
| window.__renderAudio(opts) | 可直接 await 的同一入口。 |
| window.__getStatus() | { phase, message, elapsedMs, ... }；phase: loading → vapor-source → scheduling → rendering → encoding → done / error。 |
| window.__getAudioMeta() | { sampleRate, channels, frames, seconds, wavBytes, chunkSize(=1048576), chunkCount, peak, rms, nonFinite, elapsedMs }。 |
| window.__getWavChunk(index, sizeBytes?) | 返回该分块的 base64 字符串（默认 1 MiB）；按 index 0..chunkCount−1 拼接即完整 WAV（27 块，27,456,044 字节，避开一次传 36MB base64）。 |
| window.__audioApi | 上面方法的对象入口；另有 renderFilmOffline、audioBufferToWav、release()。 |

### 2.4 tools/render-audio.mjs

~~~powershell
node tools/render-audio.mjs
~~~

- 启动 tools/serve.mjs 的临时静态服务器（随机端口，不占用主应用的 5173）。
- 启动无头 Chrome（tools/cdp.mjs 的 launchBrowser；含 --autoplay-policy=no-user-gesture-required 等）。
- 打开 audio/offline.html → 等 window.__audioReady → 调 __startRender({sampleRate:48000}) → 轮询 __getStatus 并打印进度。
- 分块调用 __getWavChunk 取回 base64 → Buffer → 校验字节数/RIFF 头 → 写 audio/build/pelican_audio.wav。
- 写 audio/build/render-meta.json（页面实际 AudioBuffer 峰值/RMS/nonFinite 等）；调用 audio/verify.mjs 的 verifyWavFile() 逐样本自检并打印表格；写 audio/build/verification.json。
- 失败时退出码非 0。整片离线渲染实测约 27–29s；取块+校验约 2s。

## 3. 乐谱与原创主题

**BPM 120，1 拍 = 0.5s，1 小节 = 2s，八分 = 0.25s，十六分 = 0.125s。** 全片唯一主旋律 **The Pelican Parade**（C 大调，3 小节，24 音）定义在 audio/score.js 的 MELODY 中；每个时代完整走完 3 小节（6s），并叠加该时代专属配器/节奏/音色处理。所有旋律音高/节奏均为本项目原创，不引用任何现成作品旋律。

~~~text
Bar 1 (beats 0–4):   G4  C5  E5(0.75) D5(0.25)  C5  E5  G5  E5
Bar 2 (beats 4–8):   A4  C5  F5(0.75) E5(0.25)  D5  F5  A5  G5
Bar 3 (beats 8–12):  E5  G5  A5  G5  F5(0.25) E5(0.25) D5  C5(1.0)
~~~

- 和声（每 2 拍一个）：**C → Am → F → Dm → C → G7**，实际铺陈为 Cmaj9 / Am9 / Fmaj9 / Dm9 / Cmaj9 / G9 的音色配置；CHORDS 中给出根音、低音区声部与 8 音琶音音池。
- 时代改编手段：五声音阶化 pentatonicize()（F→G 或 F→E、B→A，按地域风味）；甘美兰 gamelanTune() 在每个五声音级上加非均律音分（C 0、D +18、E −6、G +10、A −12）；埃及第 2 小节时间拉宽；蒙克第 2 小节前 4 音升半音 + 独立尖叫簇；示波器 97–98s 用 scopeWarp；8-bit 保留全音阶；蒸汽波用 +4 半音源 × 0.7937 变速回 C 大调与 120 BPM；Outro 全员齐奏并按 134→141 渐弱。
- 踏板一圈两拍与 120 BPM 的节拍网格对齐：每时代 3 小节，事件表时间以全局秒表示，边界严格为 5 + 6k。

## 4. 各段配器与音效（全部已实现）

| 段 | 时间 | 主导音色与编配 | 关键点（t 为全局秒） |
| --- | --- | --- | --- |
| Intro | 0–5 | 大提琴/低音提琴低弦长音（lowStrings 双锯齿低通群、cello 中低音；“C–F–G–G7sus”缓慢和声）+ introAmbience（48/96/144Hz 放映机低鸣、走片气声、纸页翻动）。大提琴 3.5–5.0 轻预告 G3–C4–E4–G4 动机。 | 2.0s 第二条字幕：F 低弦重音 + timpani 定音鼓 + 低音提琴/大提琴加厚；4.0s G7sus 推向撒哈拉。 |
| 1 撒哈拉岩画 | 5–11 | boneFlute 骨笛（气噪带通 + 正弦/泛音 + 滑入 + 颤音；F→G 五声化 + 倚音）；handDrum 低/中/高三种皮膜鼓；chant 原始吟唱（锯齿声源 + 三个元音共振峰 + 气声 + 颤音，o/a/u 交替，双声部）。 | 手鼓 3 小节递进加花；末声铃在 11.0。 |
| 2 古埃及壁画 | 11–17 | egyptHarp 拨弦埃及竖琴（KS 明亮短衰减）、五声化 F→E；八分分解和弦；frameDrum 轻框鼓；sistrum 叉铃（4 连击铃片噪声）。 | 13.0 egyptFreeze：框鼓+叉铃定格式起拍；第 2 小节后四音拉宽到 14.12/14.42/14.68/14.86（原为 14.0/14.25/14.5/14.75）；14.12s 起滚奏 Am7 和弦并拉宽；竖琴分解伴奏在 13.75–15.0 让位。 |
| 3 汉画像石拓片 | 17–23 | bianzhong 编钟（青铜合瓦体非谐分音 1 / 2 / 2.76 / 4.08 / 5.45、拍频 ±2 音分、金属敲击噪声；低八度与高八度三重叠加）；半小节根音/五度/和弦音低钟合奏。 | 浑厚庄重；17.0 与 21.0 长鸣低钟。 |
| 4 唐代白描 | 23–29 | pipa 琵琶（明亮 KS 拨弦 + 拨片噪声）；长音用 16 分轮指（每 0.058–0.068s 一拨）；装饰倚音、上滑 fromMidi；低八度分解和弦伴奏。 | 清越灵动；6s 内完整主题（含 1 拍长音轮指）。 |
| 5 宋代青绿水墨 | 29–35 | xiao 箫（气声 + 滑音连奏 + 颤音）；guqin 古琴 KS 低音；guqinHarm 泛音（正弦分音叠层）；大 room 卷积。 | 31.0 songPush：guqin 低弦重音 + 8 音泛音上行刮奏（60→88→高八度），箫同拍进入第 2 小节。 |
| 6 清明上河图 | 35–41 | dizi 竹笛（亮泛音 + 气噪 + 快速颤音 + 上邻倚音、尾音 trill）；chineseDrum dagu/xiaogu；smallGong 小锣（非谐分音 + 上滑音高）；chineseCymbal 镲；锣鼓切分点。 | 35/37/39 每小节“咚–锵”轻重变化，第 2 小节后半加 16 分鼓花。 |
| 7 玛雅抄本 | 41–47 | mayaOcarina 陶笛（空灵气声、滑音连奏、8 音分颤音）；logDrum 高低木鼓（3+3+2 切分）；templeDrum 低神庙鼓；vaporShaker 轻沙锤；陶笛每 4 音有 0.375s 延迟回声。 | 41.0/45.0 回声进入；无外来音色。 |
| 8 莫卧儿细密画 | 47–53 | sitar 西塔琴（KS + 高频 detune 叠层 + 0.5 低八度 + jawari 噪声；meend 滑音 fromMidi；半音倚音）；tanpura 坦布拉低鸣（C–G 循环）；tabla 塔布拉（dha=ge+na、tin、na、ge 各型，3 小节递进 tirakita 花奏）。 | 47.0 强拍 dha；52–53s 花奏收束。 |
| 9 八大山人写意 | 53–59 | **独奏 xiao 箫** 贯穿 24 音（五声化 F→E；留白，无任何伴奏/链条噪声）；长厅堂混响（room 0.58）；力度随字句轻微起伏。 | 孤高清冷；链条轻点在 9 与 19 版块直接静默。 |
| 10 爪哇皮影戏 | 59–65 | gamelanBar 铜片琴（saron/peking/bonang，不同分音与包络；非均律音分）；gamelanGong 大锣/kempul/kenong（长衰减拍频）；bonang 反拍固定音型；saron 主旋律 + peking 高八度叠加 + 末尾 imbal 16 分花奏。 | 59.0 与 63.0 大锣；收尾 5.5–5.94s peking 快速交错；3 小节中每小节 4 面 kempul/kenong 加厚。 |
| 11 日本浮世绘 | 65–71 | shamisen 三味线（干脆 KS 短衰减 + 拨片噪声 + 滑音 fromMidi）；低音区切分拨弦 ostinato；hyoshigi 木尺拍子；chineseDrum dagu/xiaogu 轻节奏。 | 干脆利落；65/67/69 强拍三味线+木尺。 |
| 12 梵高《星月夜》 | 71–77 | violinLead 暖弦乐主旋律（3 声部锯齿失谐 + 颤音）；stringArp 16 分弦乐琶音（每小节 16 音，左右声像）；cello 大提琴和声根/三度；warmPad 弦乐铺底；大 room。 | 71.0 定音鼓极轻推入；每小节 16 音的上下翻飞琶音。 |
| 13 蒙克《呐喊》 | 77–83 | tremoloStrings 震音弦乐主旋律（11.5Hz 振幅颤音 + 3 声部）；tremoloLow 低弦不协和音簇（每和弦一组：C/C#、A/Bb、F/F#、D/Eb…）；定音鼓心跳；chineseCymbal 噪声重音。 | 79.0–约80.05 screamCluster：5 个高音锯齿声部上滑/下滑（+55%…+92%）、6.5–9.4Hz 颤音、27Hz 抖动、气噪 + 定音鼓 + 镲；79.0–79.75 主旋律前 4 音整体升半音，80.0 起回到调内（D5–F5–A5–G5），低弦音簇 80.0 恢复。 |
| 14 包豪斯几何现代主义 | 83–89 | xylophone 木琴（1 / 3 / 6.2 非谐分音 + 木槌噪声）；jazzBass 拨奏行走低音；rideCymbal swing 点；fmEPiano 切分和弦；hyoshigi/popKick 作几何点击。 | 85.0 bauhausSplit：A4→C5→F5→E5 被分散到不同声像/八度，随后 8 个上行“零件”短音 + 8 记木尺 16 分点击；86.0 bauhausSnap：D5+D6 木琴、D2 贝斯、和弦堆、ride、hyoshigi、kick 同拍吸附，随后 F5–A5–G5 接回正常律动。 |
| 15 《诺斯费拉图》 | 89–95 | tackPiano 默片钢琴（加法 6 分音、+7 音分微走音、击弦噪声；右手急促主题、左手 16 分分解和弦）；churchOrgan 教堂管风琴（additive 拉杆 1/2/3/4/6/8，双失谐合唱；D 小调 / 减五 / 降B / A7♭9 阴暗和声，低音踏板管风琴）；timpani。 | 95.0 electrify：升频锯齿带通扫频 + 电容啸叫 + 电弧噼啪 + 55/110/165Hz 电源低鸣（与 95.0 过框铃叠加）；管风琴/钢琴最后一组在 94.8 前收束。 |
| 16 示波器矢量图 | 95–101 | sineBeep 纯正弦蜂鸣（+ 轻二次谐波，低八度垫音）；tubeHum 电子管 55Hz + 谐波 + 0.63Hz 摆动 + 15.7kHz 极轻啸叫（0.5s 块重叠，可任意 seek 续上）。 | 97.0–98.0 scopeKnob：主旋律 A4-C5-F5-E5 改为 scopeWarp（音高指数滑动 ×1.9→×0.62→×1.35→回、2.414 比例 FM 调制 + 23Hz 摆动 + 三角次谐波）；98.0 scopeSnap：木鱼开关“咔”、高八度正弦轻点，D5 起回到干净正弦。 |
| 17 8-bit 复古像素游戏 | 101–107 | 四声道：chipPulse 方波 1（25% 占空主旋律，周期脉冲波表）、chipPulse 方波 2（50% 占空 16 分琶音和声）、chipTriangle 三角波贝斯（8 分；并兼任低频鼓 kick）、chipNoise 噪声（采样保持 LFSR 风格，snare/hat/openhat）。 | 103.0 chipJump 上滑；103.5 chipCoin 原创三连上行 E6–G#6–B6 + 噪声闪点；104.0 chipOneUp 原创 7 音上升琶音 C5-E5-G5-C6-E6-G6-C7 + 低八度叠层。103.5–104.75 临时降低主旋律、暂停 pulse2 琶音让音效清晰。 |
| 18 早期聊天窗口 | 107–113 | midiLead FM 铃声主旋律（2:1 FM，附点 8 分 0.1875s 延迟回声）；midiArp=FM 铃声 16 分琶音；midiBass 方波+三角低音；midiKick/Snare/Hat；msgPop 原创“啵嘀”两段上滑正弦消息提示音当打击乐（每小节 5 个切分位，移调 0.89–1.26）。 | 110.0 chatShake：0.42s 内 14 次左右交替（StereoPanner ±0.62）低频撞击+带通噪声，加 midiKick、midiSnare、低音、FM 铃声和弦重拍。 |
| 19 蒸汽波 | 113–119 | **不排普通乐谱事件**，整段由 vaporwave.js 磁带系统发声（详见第 5 节）。 | 113.0 磁带减速滑入；115.0–116.0 跳针 4×0.25s；119.0 强拍加速回原速并 119.6 前淡出；119.0 起 Pop Beat 同时进入。 |
| 20 竖屏短视频 | 119–125 | popLead 锯齿+方波合成主音（滤波包络）；popPluck 三角波+二次谐波 8 分闪亮拨奏；popChord 锯齿失谐切分和弦；popBass 锯齿+三角+正弦；popKick/popClap/popHat 四拍舞曲；likeChime 原创点赞上滑双音（E6–A6 等，90ms 内完成，不模仿任何现成提示音）。 | 119.0 车铃让出高频（首拍 popHat/popPluck 让位），四拍 kick 119.0/119.5/…；点赞音 0.375/0.875/1.125/1.625s 等位置，每小节不等。 |
| 21 现代极简 SVG | 125–131 | modernPiano 清澈现代钢琴（7 分音双弦微失谐 −1.3/+1.3 音分、指数衰减、击弦噪声；主旋律 + 低八度加厚 + 左手根音）；svgPulse 合成器脉冲（锯齿+32% 脉冲波表、低通滤波包络、16 分固定音型，左右声像交替）；warmPad 和声铺底；popBass 低音；fmBell 高音点光。 | 125/127/129 强拍 fmBell 轻点；全段无打击乐噪声，收束干净交棒 Outro。 |
| Outro | 131–143 | **全时代 21 种主导音色 + FM 萨克斯/大提琴** 齐奏同一主旋律：boneFlute、egyptHarp、bianzhong、pipa、xiao、dizi、mayaOcarina、sitar、xiao、gamelanBar(saron)、shamisen、violinLead、tremoloStrings、xylophone、tackPiano、sineBeep、chipPulse、midiLead、fmSax(蒸汽波代表)、popLead、modernPiano、cello，共 22 个主奏声部。每声部固定声像/room/缩放力度；轻量 popKick/Clap/Hat + handDrum + jazzBass + lowStrings 铺底；137.0 甘美兰大锣。 | 131.0–137.0 第一遍全员齐奏（3 小节）；134.0 推镜开始 cosine 渐弱，141.0 精确归零；137.0 起第二遍较轻（×0.8）只排前两小节（至 141.0）；140.75 后无任何非铃事件；142.5s 末铃后无任何事件。 |
| 过框车铃 | 每道边界 + 142.5 | bikeBell 独立缓冲：8 个非谐金属分音、每个分音双失谐拍频、±声像、两下敲击（T 与 T+0.158s，第二下 0.82），敲击噪声 12ms；基频 1920Hz，48k 上下文各自缓存；边界版 1.35s；终铃版为 2075Hz 单下 0.48s（尾部 80ms 淡出）。 | 22 个 BOUNDARIES（5,11,…,125,131）+ 142.5 终铃 = 23 个 bikeBell 事件；不用于其它任何位置，也不与 likeChime/msgPop/chipCoin 共用缓冲。 |
| 链条/齿轮 | 除 9、19 外的 19 个时代 | chainTick：带通噪声（约 5–6.3kHz，Q=2.4）22ms + 极短三角波共振（约 880–1060Hz），每时代 24 个 16 分反拍，共 456 个轻点。 | 独箫（9）与蒸汽波（19）静默让位；Intro/Outro 不加；全部在 131 前。 |

## 5. 蒸汽波规格（19，113–119s）

源码在 audio/vaporwave.js；实时与离线调用同一对函数：renderVaporwaveSource() + scheduleVaporwave()。

**A. 离线合成源素材（151.2 BPM、E 大调 = 主调 +4 半音，7.66s）**

- 新建 OfflineAudioContext(2, round(7.66×sr), sr)；先于全片渲染执行（prepare() 在实时里也只做这一次）。
- 源速度 151.2 BPM：一拍 0.396825s，一小节 1.58730s；主旋律整条 +4 半音，位于源素材的第 0/1/2 小节（每小节 = 正片的 2s 磁带时间）；第 3 小节为 E 大调 turnaround/sax 即兴小句。
- **FM 电钢琴**：每个半小节 5 音 voicing（E/C#m/A/F#m/E/B，均为大七/小九色彩，取自 CHORDS.ep +4），1:1 FM 调制指数 2.3 递减 + 4 倍频 tine 短音；每半小节末有一次切分轻击。
- **无品贝斯**：每半小节根音 + 高八度 + 五度 + 小节末半音接近音，三角+锯齿+正弦经 520Hz 低通；具滑入/fromMidi 滑音。
- **FM 萨克斯**：1:1 FM 铜管主音 + 锯齿簧片层 + 气噪 + 5.3Hz 延迟颤音；主旋律变奏含第 2/3 小节前 16 分下方邻音倚音、第 3 小节长音上的回转 E5→F#5→E5，以及第 4 小节 turnaround。
- **门限混响鼓**：vaporKick（118→46Hz）、vaporSnare（带通噪声 + 三角形鼓腔）、vaporHat、vaporShaker（16 分）；snare 另送 0.8s 脉冲卷积后经过门限 GainNode（每个军鼓开启 0.22s 后 8ms 内关闭）→ 轻柔 gated reverb。
- **暖 pad**：每个半小节 3 个和声音 + 轻微失谐锯齿，1.1kHz 低通；另加很轻的 FM 风铃点缀（每小节 2 次）。
- 源内混音：混响 1.9s（wet return 0.55）+ 压缩（−14 dB / ratio 2.6 / attack 8ms / release 0.22s）+ master 0.86；源渲染结果由 scheduleVaporwave 直接作为 AudioBuffer 使用。首次源渲染约 2–4s。

**B. 磁带阶段（实时/离线相同；在 113.0–119.6 生效）**

- **playbackRate** = 2^(−4/12) = 0.7937005259840998（151.2×0.7937 = 120.008 BPM，降 4 半音回主调）。
- **进入 113.0**：playbackRate 1.0 → 0.7937005 指数斜坡 0.6s；源偏移按曲线积分对齐，使源素材第 1 小节起点（t=115.0）恰好落在全片 115.0；此前约 0.06s 处进入源的小节 0。20ms 总闸淡入；LFO 从 113.0 起振。
- **115.0–116.0 跳针**：截取源第 2 小节开头半个正片拍（0.25s 磁带时间 = 0.198425s 源素材）连续重复 4 次（115.0/115.25/115.5/115.75），每段 3ms/4ms 边缘防爆音；116.0 跳回正常位置（源偏移 s1 + 0.7937005s = 该小节第 2 拍）继续播放，117.0 到达源第 2 小节起点（对应全片第 3 小节）。s1 = 1.6469097s；VAPOR_BAR0 = 0.0596082s。
- **119.0 强拍**：playbackRate 从 0.7937005 指数加速回 1.0（0.35s）；总闸从 119.0 到 119.6 线性淡出至 0（同时磁带回响尾音被切干净）。Pop Beat 在 119.0 同时起音。
- **音色链**：tapeIn → Biquad lowpass 4000Hz (Q 0.55) → 干声 0.6 / 3.8s 立体声卷积混响（指数 decay 1.15、predelay 32ms、seed 190、色噪 0.42）湿声 1.12 → tanh soft-saturation WaveShaper (oversample 2x) → tapeMaster 包络 → tapeTrim 0.195 → filmPre。
- **抖晃**：0.5Hz 正弦 LFO ±6.5 cents（wow）+ 2.3Hz ±1.5 cents（flutter）接到每个 BufferSource.detune。
- **底噪**：3s 循环立体声嘶声缓冲（确定性 PRNG，经 1.4kHz 高通，电平 0.0075）进 tapeIn，随总闸淡出。
- **段落电平**：全段只有 1 套磁带系统，另有 113/119 两个过框铃（旁路 filmFade/bellBus 但不经 tapeTrim）；无普通乐谱事件；无链条轻点。

## 6. 车铃、混音与确定性

- **23 声车铃 = 22 个过框边界 + 142.5 末铃**；由 audio/score.js 的 BELL_EVENTS 统一生成；verify.mjs 会断言事件表中的车铃时刻恰为 [5,11,…,131,142.5]。
- **混音图**（graph.js）：事件 out → filmPre；room 送出 → hallIn → 2.4s Convolver（decay 2.6、predelay 20ms、seed 11、色噪 0.32）→ hallReturn 0.9 → filmPre；filmPre → filmFade（Outro 淡出）→ mixIn；bikeBell → bellBus → mixIn（绕过 filmFade 与厅堂，所以 142.5 仍全量）；mixIn → DynamicsCompressor（threshold −15dB、knee 16、ratio 3.3、attack 6ms、release 220ms）→ master 0.76 → 离线 destination / 实时 monitorGain + streamDest。
- **Outro 淡出**：134.0 起 cosine 曲线（outroFade(t)=0.5·(1+cos(π·(t−134)/7))），每 0.1s 一个线性补点，141.0 精确为 0；实时/离线都会随 anchor 从头或中途安排同一曲线（中途起播按剩余曲线）。140.75 之后无任何非铃事件；141.0 后 filmFade=0，142.5 车铃在 bellBus 直通，142.98 前铃尾收完。
- **确定性**：audio/ 与 tools/render-audio.mjs 不使用 Math.random()、Date.now() 影响声音；噪声/抖动全部来自 dsp.js 的 mulberry32 / hash01 与固定 seed；KS 缓冲、脉冲波表、混响 IR、车铃缓冲都按上下文缓存，重复渲染 RMS/峰值一致；页面统计只用于进度显示，不参与声音计算。
- **电平微调**（LEVEL_TRIMS，在编译事件时乘在 vel 上；车铃不参与）：intro 1.10；eras = [1.0, 0.9, 2.95, 0.95, 0.92, 1.12, 1.0, 1.12, 1.0, 5.2, 0.95, 1.0, 1.14, 0.98, 0.98, 1.08, 1.55, 1.0, 1.0, 0.85, 1.78]（对应 E01…E21；E19 由磁带 outputGain 0.195 控制）；outro 0.70。高推动时代（Wayang、Han 等）在母线压缩前被推高会带来额外压缩着色，属于有意的「厚实」处理。

## 7. 运行与复现

~~~powershell
# 完整离线渲染 + 自检（约 30–35s；产物 audio/build/pelican_audio.wav）
node tools/render-audio.mjs

# 只重新校验已有 WAV（约 5–10s，重算 FFT/RMS 并写 verification.json）
node audio/verify.mjs

# 实时引擎冒烟（需要 ffmpeg 在 PATH；约 15s；写 realtime-smoke-*.webm / .json）
node audio/smoke-realtime.mjs

# 页面/应用调试（主应用入口）
node tools/serve.mjs
~~~

- 依赖仅 Node 内置模块、Chrome/Edge（tools/cdp.mjs 自动找 Chrome；失败时设 CHROME_PATH）、ffmpeg（仅 smoke 解码用）。无需 npm install。
- 渲染完成后可查看：audio/build/verification.json、audio/build/render-meta.json、audio/build/render.log、audio/build/realtime-smoke.json。
- 自检阈值集中在 audio/verify.mjs 的 THRESHOLDS；当前阈值（实测值均通过）：Intro RMS ≥ 0.06（0.0825）、含铃段 RMS ≥ 0.08（最低 0.0882）、去铃尾纯音乐 RMS ≥ 0.065（最低 0.0770）、Outro RMS ≥ 0.08（0.1130）、蒸汽波 RMS ≥ 0.09（0.1145）、全局峰值 < 0.95（0.83569）、141.06–142.485 RMS < 0.0005（实测 0）、质心 distinct ≥ 16（19）、质心跨度 ≥ 3×（8.19×）、22/22 过框高频跃升且每条 ≥ +8dB（最低 +10.6dB）。

## 8. 验证结果（2026-12-15，audio/build/pelican_audio.wav）

**容器/全局**：27,456,044 字节；RIFF/WAVE PCM 16-bit；48000 Hz；双声道；6,864,000 帧；143.0000s；data 长度 = 6,864,000×4；全局峰值 **0.83569**（归一化满刻度；削波样本 0）；WAV 解码 NaN/Inf = 0；页面渲染缓冲 nonFinite = 0；原始 AudioBuffer 峰值 0.83573、RMS 0.09828；事件总数 3305（非铃 3282 + 车铃 23；链条 456）；最后非铃事件 140.75s；最后事件 142.5s。

**分段统计**（RMS 为 16-bit WAV 解码后双声道合并能量；峰值归一化；频谱质心 = 4096 点 Hann 窗 FFT 平均；ZCR = 单声道过零次数/秒）：

| 段 | 时长 s | RMS | dBFS | 峰值 | 质心 Hz | 过零/秒 | 去铃尾纯音乐 RMS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Intro | 5.00 | 0.0825 | −21.67 | 0.4422 | 1112 | 698 | — |
| E01 撒哈拉岩画 | 6.00 | 0.1033 | −19.72 | 0.7249 | 3662 | 1768 | 0.0947 |
| E02 古埃及壁画 | 6.00 | 0.1074 | −19.38 | 0.7268 | 4309 | 3404 | 0.1002 |
| E03 汉画像石拓片 | 6.00 | 0.0936 | −20.57 | 0.7924 | 1029 | 1174 | 0.0803 |
| E04 唐代白描 | 6.00 | 0.0956 | −20.39 | 0.7467 | 5541 | 4588 | 0.0844 |
| E05 宋代青绿水墨 | 6.00 | 0.1109 | −19.10 | 0.6466 | 3020 | 2305 | 0.1041 |
| E06 清明上河图 | 6.00 | 0.0882 | −21.09 | 0.6979 | 5137 | 2461 | 0.0770 |
| E07 玛雅抄本 | 6.00 | 0.0986 | −20.12 | 0.6829 | 3029 | 1671 | 0.0893 |
| E08 莫卧儿细密画 | 6.00 | 0.0901 | −20.91 | 0.7370 | 4460 | 3148 | 0.0803 |
| E09 八大山人写意 | 6.00 | 0.1026 | −19.78 | 0.6150 | 3320 | 1723 | 0.0923 |
| E10 爪哇皮影戏 | 6.00 | 0.0894 | −20.97 | 0.7916 | 1789 | 1644 | 0.0790 |
| E11 日本浮世绘 | 6.00 | 0.0959 | −20.36 | 0.7686 | 5977 | 5428 | 0.0846 |
| E12 梵高《星月夜》 | 6.00 | 0.0952 | −20.43 | 0.6626 | 1485 | 2203 | 0.0843 |
| E13 蒙克《呐喊》 | 6.00 | 0.0898 | −20.93 | 0.7118 | 1749 | 2314 | 0.0786 |
| E14 包豪斯几何现代主义 | 6.00 | 0.0963 | −20.33 | 0.6853 | 3691 | 3899 | 0.0849 |
| E15 《诺斯费拉图》 | 6.00 | 0.0984 | −20.14 | 0.6916 | 730 | 779 | 0.0894 |
| E16 示波器矢量图 | 6.00 | 0.0923 | −20.70 | 0.6776 | 1472 | 1604 | 0.0789 |
| E17 8-bit 复古像素游戏 | 6.00 | 0.0969 | −20.27 | 0.6887 | 2053 | 1008 | 0.0860 |
| E18 早期聊天窗口 | 6.00 | 0.0928 | −20.65 | 0.7498 | 1766 | 747 | 0.0824 |
| E19 蒸汽波 | 6.00 | 0.1145 | −18.83 | 0.5968 | 1112 | 1327 | 0.1086 |
| E20 竖屏短视频 | 6.00 | 0.0959 | −20.36 | 0.8323 | 1899 | 1102 | 0.0863 |
| E21 现代极简 SVG | 6.00 | 0.0913 | −20.79 | 0.7209 | 1040 | 1208 | 0.0799 |
| Outro | 12.00 | 0.1130 | −18.94 | 0.8357 | 4585 | 2550 | — |

- 21 个时代含铃段 RMS 全部落在 **0.0882–0.1145**（约 −21.1 至 −18.8 dBFS）；去铃尾音乐 RMS 全部落在 **0.0770–0.1086**。无静音段。
- 时代差异：21 个时代频谱质心 **19 个不同（20Hz 分桶）**，最高/最低 **8.19×**（730Hz 诺斯费拉图 → 5977Hz 日本浮世绘）；过零率最高/最低 7.27×。各时代音色与节奏确实不同，不是简单重复。
- **过框高频跃升**（一阶差分 RMS，前窗 T−0.14…−0.015s / 后窗 T+0.008…+0.30s）：5s +21.8、11 +17.8、17 +14.9、23 +37.4、29 +10.6、35 +17.7、41 +15.5、47 +18.3、53 +19.5、59 +17.5、65 +20.8、71 +13.0、77 +16.8、83 +19.6、89 +15.0、95 +42.2、101 +24.3、107 +27.9、113 +29.7、119 +15.7、125 +27.2、131 +29.9 dB；**22/22 全部为正跃升**，最低 +10.6 dB。119.0 处通过让 Pop 第一个 popHat/popPluck 让位，铃的跃升从 +3.8 提升到 +15.7dB。
- **末铃**：142.5 窗口相对前静默区高频跃升 216.6 dB（前静默区实测 RMS 0.000000、peak 0.00000）；141.06–142.485s RMS 0；142.96–143.00s 峰值 0.02747（<0.05 阈值），末铃在 142.98 前收完。
- **Outro 淡出窗 RMS**：131–134s 0.1615；134–136s 0.1355；136–138s 0.1077；138–140s 0.0346；140–141s 0.0038；141–142.45s 0.0000。
- **蒸汽波结构断言**：151.2 × 0.7937005 = 120.0075 BPM（≈120）；源 +4 半音（−4 半音回主调）；跳针 = 4 × 0.25s；源 7.66s；s1=1.6469097s；bar0=0.0596082s。

**实时引擎冒烟**（audio/smoke-realtime.mjs，headless Chrome，autoplay 允许）：

- duration=true；streamOk=true（prepare 后即有 1 条音轨）；prepare 可重复；ctx=running @48000Hz；vaporBuffer=7.66s；play 1.6s 后 getTime=1.620；pause 后 400ms getTime 仍=1.620（冻结）；resume 后 0.5s getTime=2.099；setMuted(true) 时 monitorGain=0.0000 且 stream 同一对象/同一 track；setMuted(false) 恢复 1.0；seek(119.0) 后 0.7s getTime=119.711；dispose 后 getStream()=null；全部 checks=true。
- MediaRecorder(audio/webm;codecs=opus) 从 getStream() 实录：第 1 段 3.66s，ffmpeg 解码 RMS=0.0991、峰值=0.7248、非零样本 90.7%；第 2 段（142.3s 起 1.15s，验证末铃）0.84s、RMS=0.0930、峰值=0.3958。证明实时 getStream() 确有非静音录音音频（不只是空轨）。
- 实时 prepare 首次需 ~3s 离线索渲染；之后 play/seek 只需重建图（毫秒级）。

**离线性能**：全片主渲染 27–29s（第二次滚动实现后），vaporwave 源约 2–4s，取块 + 校验约 2s；对比：未滚动时 >400s 仍未完成（已废弃）。

## 9. 已知限制与说明

1. **实时前瞻 vs「立即全部调度」字面**：play(fromTime) 时 3305 条事件已全部编译确定，Web Audio 节点按 AudioContext 时钟以 4s 窗口立即开始并持续滚动排入（每 80ms tick）。没有逐条事件等待到点再计算的逻辑；但不能字面上在 play() 同步调用内把未来 143s 的所有节点一次性挂上（那会让实时图有 2 万+ 节点、必然卡顿）。如需验证可按 README 的 API/冒烟脚本实测。
2. **seek 的持续音处理**：seek 后所有旧 source 停止、旧图断开；白名单中的长音/和弦/氛围音以剩余时值从新位置重新进入（从起音包络重新开始，而非相位连续的淡入）；拨弦/鼓/铃/短音不重触发，因此 seek 到一个短音的中间时只会听到下一事件。播放中 seek 与 play(t) 都有约 60ms 的 AudioContext 锚点延迟，getTime 在锚点前显示 fromTime。
3. **实时/离线微小差异**：两者共用事件表、混音图与全部合成函数，理论同一信号；但实时输出经过浏览器实际采样率/设备时钟（请求 48kHz，Chrome 实测 48000Hz）和 MediaRecorder 的 Opus 编码；离线为精确 48kHz PCM 渲染。实时音量/听感与离线一致，音轨为有损 WebM/Opus 封装。
4. **依赖**：实时需要 AudioContext、MediaStreamAudioDestinationNode、MediaRecorder（Chrome/Edge 完整支持）；离线滚动排程依赖 OfflineAudioContext.suspend(T)/resume()（桌面 Chrome/Edge 支持；cleanup=false 可退回一次性排程，但无头 Chrome 上很慢）。不支持 IE/旧 Safari。
5. **音色保真度**：全部为程序化合成（振荡器/FM/加法/Karplus-Strong/共振峰/噪声/卷积），是风格化「可辨识」的音色而非真实采样；笛、箫、萨克斯、甘美兰、西塔琴等为物理/加法近似，与真实乐器录音存在音色差异。无任何外部音频素材。
6. **车铃计数**：每个过框车铃含两次极快敲击（T 与 T+0.158s）作为“一声车铃”的铃音；终铃为单下。23 个车铃事件 = 22 个过框 + 142.5 终铃。其他位置没有使用 bikeBell 缓冲；likeChime（点赞气泡音）、msgPop（消息啵嘀）、chipCoin/chipOneUp 均在音色、时长和音高上与车铃区分。
7. **8-bit 四声道**：两个 pulse（25% 主旋律 + 50% 琶音）、triangle（低音贝斯；另用同三角波音色做短 kick 式低频点）、noise（snare/hat/openhat）；属于四通道音色体系，不是硬件 register 级模拟（无 4-bit 量化/限幅），但听感与结构为该风格。
8. **电平推动**：为让各时代主旋律与配器听感接近，少数轻体量时代（Wayang、Han 等）在母线压缩器前被 LEVEL_TRIMS 推高；会带来额外的压缩/密度着色，不是纯线性增益。
9. **页面/测试文件**：audio/engine-test.html 与 audio/smoke-realtime.mjs 是保留的可重复测试；临时性能探针文件已删除。没有修改 src/、index.html、tools/cdp.mjs、tools/serve.mjs；只新增/修改了 audio/** 与 tools/render-audio.mjs。未执行 git commit。
10. **音画同步**：CUES 直接取自 src/beat/timeline.js 的 CUES/BOUNDARIES/ERAS；若时间轴后续改动，重新运行 render 即可同步。引擎以 AudioContext 时钟推进 getTime，主应用可用它驱动 renderAt(t)。当前 timeline.js 完整版本含 ERAS/BOUNDARIES/CUES/DURATION=143。

## 10. 交付清单

- audio/score.js, audio/arrange.js, audio/dsp.js, audio/instruments.js, audio/vaporwave.js, audio/graph.js, audio/engine.js, audio/offline.js, audio/offline.html, audio/README.md, audio/verify.mjs, audio/smoke-realtime.mjs, audio/engine-test.html
- tools/render-audio.mjs
- 生成产物（audio/build/，gitignored）：pelican_audio.wav、verification.json、render-meta.json、render.log、realtime-smoke-1.webm、realtime-smoke-2.webm、realtime-smoke.json
