# 《鹈鹕测试》完成总结（横向卷轴镜头版）

## 交付物

- 离线成片：[out/pelican-test-1080p.mp4](<E:/Git/Pelican/out/pelican-test-1080p.mp4>)：H.264 High（1920×1080，30fps，4290 帧，约 17.8Mbps）+ AAC 48kHz 立体声 256kbps，时长 143.000s，文件 322,315,847 bytes（bit_rate≈18.0Mbps）。
- 浏览器实录：[out/pelican-test-1080p.webm](<E:/Git/Pelican/out/pelican-test-1080p.webm>)：由页面「● 录制并导出 WebM」完整实测产生（第 3 轮复看修正后重录），67,750,842 bytes，VP9 1920×1080 + Opus 48kHz 立体声。
- 离线音频：[audio/build/pelican_audio.wav](<E:/Git/Pelican/audio/build/pelican_audio.wav>)：48kHz 双声道 16-bit，143.0000s，27,456,044 bytes；峰值 0.83569，无削波。
- 可交互页面：[index.html](<E:/Git/Pelican/index.html>) + src/ + audio/（打开后点击播放、拖动、静音、录制导出 WebM）。
- 文档：[README.md](<E:/Git/Pelican/README.md>)、[docs/PLAN.md](<E:/Git/Pelican/docs/PLAN.md>)、[docs/SCENE_GUIDE.md](<E:/Git/Pelican/docs/SCENE_GUIDE.md>)、[docs/progress.md](<E:/Git/Pelican/docs/progress.md>)、[audio/README.md](<E:/Git/Pelican/audio/README.md>)、[THIRD_PARTY_NOTICES.md](<E:/Git/Pelican/THIRD_PARTY_NOTICES.md>)。
- 工具：tools/serve.mjs、cdp.mjs、shot.mjs、sheet.mjs、qa-sheets.mjs、render.mjs、render-audio.mjs、make-film.mjs、test.mjs、rig-check.mjs。

## 关键修正：镜头是匀速向右推进的横向卷轴

原实现把每个版块当作固定整屏画面，仅在边界处做裁剪，导致鹈鹕在版块内部与背景相对静止。现已按“21 个版块横向拼接、保持鹈鹕居中、板块卷轴式向左推进”的目标重构：

- 21 个版块各占一个可见逻辑宽 `PANEL_WIDTH = 1777.78`，横向拼接成卷轴世界。镜头以 `SCROLL_SPEED = 296.3 逻辑px/s` 匀速向右推进，6 秒走完一个版块宽；版块背景、配角、标题等世界层用 `ctx.translate(dx, 0)` 向左滚动，其中 `dx = SCROLL_SPEED × (3 − local)`。
- 鹈鹕/自行车始终在屏幕中心 `(500, 842)`：舞台绘制每个版块前调用 `rig.setPoseShiftX(−dx)`，`computePose(t)` 返回的全部姿势点（含共享引用点，WeakSet 去重）整体平移 −dx，恰好抵消世界位移。因此同一个 `computePose(t)` 在每个时刻都被场景绘制在屏幕中心；背景相对主角向左移动。
- `local = 3s` 时 `dx = 0`，该版块整幅居中；`local = 0.15 / 1.5 / 4.5 / 5.85s` 时 `dx ≈ +844 / +444 / −444 / −844`，当前版块从右侧滑入、居中、再向左退出，相邻版块始终在画框另一侧部分可见。
- 世界边界（竖直画框）是随世界坐标匀速左移的立柱；每 6 秒（强拍 5、11、…、131）经过屏幕中心。`renderAt(t)` 以画框屏幕 X 为界，左侧用旧版块（或 Intro）、右侧用新版块（或 Outro）分别按同一全局 pose 重绘，再以 `ctx.clip()` 拼接——画框穿过身体时左旧右新、严丝合缝。过框瞬间镜头轻推约 3.8%。
- Intro→版块 1：4.55s 起画框从左缘快速入框；Intro 新增居中铅笔鹈鹕（`drawHeroOnPage`，以共享 pose 绘制，4.42s 渐显），在 5.0s 强拍与右侧岩画鹈鹕在画框处拼接；5.0–8.0s 旧纸页随卷轴在左侧滑出。版块 21→Outro：128–131s 展墙预览从右滑入；131.0–131.45s 快速 wipe 完成交接（Outro 内部镜头/字幕/末拍不变）。
- 第二轮各场景适配（已被第 3 轮复看继续修正，见下节）：s05_song、s16_oscilloscope、s18_chat、s20_shortvideo、s21_svg 按 pose/scrollDx 适配局部裁切；s17_pixel 等其余场景按 pose 绘制即自动居中并随卷轴滚动；s01–s15、s17、s19 的标题与背景随版块实际左移。
- 音频不受影响（仍 120 BPM；每道世界边界经过屏幕中心时一声车铃，与视觉过框同一时刻）。

## 第 3 轮复看修正（最新）

用户复看后指出 8 处运镜/位置细节问题，已逐一修正（只改对应 scene 文件；stage/rig 未变）：

- **宋（s05）**：近景-远景-近景调整为 1:3:1（6s→约1.2/3.6/1.2s）。`T_OUT0=1.04,T_OUT1=1.36,T_IN0=4.64,T_IN1=4.96`，过渡各半计入后 1.20/3.60/1.20s。wide 手卷扩为 2180×1280，山径逐级抬升 `842→802→742→672→592→522`，wide 阶段额外 +100px/s 前滚（约 396.3px/s，+34%），小鹈鹕沿石坡前倾；纯全景末 local4.64 已在最高石坡段，之后才推近回近景。题注“山脚小径 · 奋力爬坡中”窗口改 1.9–5.7s（满显 2.18–5.42），在 wide 上坡段与近景都可见。
- **清明上河图（s06）**：重建路面/桥与比例。`ROAD_Y=842` 为平街基线，拱桥横跨世界 x∈[−137,1029]、桥顶 (446,752) 隆起 90；按前后轮轮底分别求 roadY，用整体旋转 `rot`（最大约12.3°）与位移 `dy`（最大约−76）贴地，0–6s 全程双轮轮底-路面最大误差 1.50px（等于共享骨架自身 bobY）；边界 local0/6（及±0.3窗口）`dy=rot=0` 保持标准 pose。桥、酒楼、远城、人群整体放大重排（桥宽1166、行人约125–132px、共28人），标题钉屏，4 句台词钉在安全区并指向路人。
- **八大山人（s09）**：尾巴上三笔由写死常量改为由 `pose.tail` 的 base/outline 构造（标称姿态重建误差<0.05px），随尾羽/body bob 轻动；白眼朱印与“白眼向人”竖题按 `-env.scrollDx` 随头。
- **皮影戏（s10）**：5 根竹杆的底部插座、敲击光环、幕底木台插座孔、“cak!”落点统一 `+ox=-env.scrollDx`，杆顶仍用 pose 点；整组杆件随鹈鹕居中前进，不再从场景中心拉长斜线。
- **星月夜（s12）**：实测 30fps 连续帧，改前旋涡可见 +31.25°/帧而 16 辐条车轮视觉 +8.70°/帧（3.59×）。引入 `skyAng = wheelAngle × 29/104` 驱动旋涡/星层/月晕（syncRings 仍随轮），改后旋涡 +8.75°/帧 vs 车轮 +8.70°/帧（1.006×，同向同频）。
- **诺斯费拉图（s15）**：后半段用 `stairCamera` 移动背景/镜头让影子真正登阶：2.70–4.32 逐级推进 11 级台阶（camY −112→+348、camX 最大 4.1px/帧、逐帧 camY≤27.4px），台阶相对固定影子向下流过 460px；影子锚点始终 (500,842) 居中；4.32–4.95 镜头回收、≤2.70 或 ≥4.95 为严格 (0,0)；m 巨影 0.45–2.5 并在 3.02 前回标准；94.7/95.0/95.3 的绿色通电叠加与影子差≤2/255。
- **示波器（s16）**：改回整幅钉屏（像 s20）：scrollMode 下 `ctx.translate(-dx,0)` + 临时 `setPoseShiftX(0)`，按 dx0 原构图绘制整台示波器/CRT/旋钮/手/线稿，镜头位移完全交给舞台 xB clip。进入 94.5–98s 分隔线左侧始终是 s15（不再透出示波器），右侧是完整固定示波器（CRT 圆与机身对齐、鹈鹕在 CRT 中央）；98.0 后全屏固定；退出 98–101s 由 s17 沿分隔线从右覆盖。
- **聊天窗口（s18）**：local<3 保留原“图片进入窗口”入场（与改前逐像素一致）；local≥3 起 `pinned` 整窗 `translate(-dx)` 固定（桌面/窗口/联系人/消息/GIF/标题/抖动一体），GIF buffer 仍用 scrollDx 补偿 pose，鹈鹕固定在窗内原位；此时正是 s19 沿分隔线左移覆盖进场的阶段（直到 local6 交棒），与 s20 的转场方式一致。

第 3 轮验证：重新生成 21 张 scroll 五时刻表与 22 张 seam 三连帧表并逐张查看修复相关边界（seam_04/05/06/09/14/15/17/18 等）；`node tools/test.mjs` → ALL CHECKS PASSED（69 场景预览采样）；`node tools/rig-check.mjs` 通过。最终 MP4 重新渲染 4290 帧并合成：143.000s，H.264 1920×1080 30fps + AAC 48k stereo，322,315,847 bytes / 18.03Mbps；抽帧核对 31.5/38.0/60.5/72.5/92.5/96.8/111.5/112.5s（shots/final3/）。

## 功能完成情况

- 时间轴：Intro 0–5s、21 版块各 6s、Outro 131–143s，共 143.0s。每个时代独立文件（src/scenes/intro.js、s01_sahara.js … s21_svg.js、outro.js，约 2 万行），含三层背景、时代专属鹈鹕/自行车重绘、清晰标题卡（中文名+英文名+年代）与小梗。
- 共享骨架：computePose(t) 纯函数给出曲柄/车轮/车架/头颈喙囊/双翼/双腿 2 段 IK 与脚掌、握把落点；tools/rig-check.mjs 在 0–143s（0.1s 步长，1431 个时刻）验证无 NaN、腿段长度误差 0、脚掌与踏板顶面对齐、两踏板关于中轴点对称、周期姿势一致。曲柄每 2 拍一圈。
- 量化场景：皮影戏（10）、8-bit（17）、聊天动图（18）用 quantizeTime 以 10fps 顿挫；过框附近自动平滑回连续时间，保证边界两侧姿态一致。
- Intro：纸张题页、页眉页脚页码、铅笔素描与“图一 鹈鹕骑行图（摹本）”图注、朱印、两条字幕（0.55s / 2.0s 淡入）、出处小字；素描鹈鹕蹬车驶出后，居中铅笔鹈鹕接上第 1 版块。
- Outro：6×4 展墙（前三行各 6 格、第四行 4 格居中，共 22 格，宽约 90%）；前 21 格为各版块定格缓存；第 22 格空席位（高背椅、6 支无标麦克风、席卡“鹈鹕（本人）”、水杯/纸张、虚构徽记）；134–137s 缓推第 22 格、135–137s 五次强拍闪光；两条字幕；142.15–142.8s 鹈鹕从席位后掠过、142.5s 车铃、142.8s 起定格。
- 音频：全部 Web Audio 程序合成，21 时代专属配器 + 共享原创主旋律；蒸汽波按规格（151.2BPM/E 大调 OfflineAudioContext 源 × 0.7937、3–5s 混响、约 4kHz 低通、0.5Hz detune LFO、磁带底噪、115–116s 半拍循环 4 次跳针）；蒙克走调尖叫、示波器旋钮扭曲、8-bit 金币/1UP、聊天抖动重拍等按 CUES 对齐。实时 AudioEngine 支持 prepare/play/pause/resume/seek/getTime/setMuted/getStream/dispose，4s 前瞻调度；离线与实时共用同一编排/合成代码。
- 交互与导出：控制条（播放/暂停、进度条任意拖动、当前时代名称、静音）+ 快捷键（空格/←→/M）；「● 录制并导出 WebM」实时录制并自动下载；离线管线 render-audio → render → make-film。

## 验证结果

### 自动质检（滚动版最终运行）

`node tools/test.mjs` → **ALL CHECKS PASSED (69 个场景预览采样)**：

- 静态扫描 48 个源文件：无 Math.random、无 TODO/FIXME、场景/音频无 Date/performance 时间驱动。
- 23 场景 × 本地 0.8/2.6/4.6 预览、26 个全片关键帧、22 道过框边界 ×3 时刻全部渲染成功且非空白；12 个时刻“渲染→插帧→重渲染”PNG SHA-1 一致；所有场景与 22 个过框帧 save/restore 净深度 0；warm 耗时 1–9ms。
- WAV：48000Hz/2ch/16bit/143.000s；各段 RMS 均 −18.8…−21.7dB；尾段 142.85–142.98s 仅余铃尾；audio/verify.mjs 深度校验通过（峰值 0.83569；22/22 过框高频跃升；141.06–142.485s 静音；末铃仅 142.5s；19/21 时代频谱质心互异）。
- `node tools/rig-check.mjs` 通过。

### 卷轴人工质检

- 21 张 `shots/qa/scroll_<id>.png`：每张 5 格 = 版块本地 0.15 / 1.5 / 3.0 / 4.5 / 5.85s 的全局 `renderAt(t)` 帧，全部逐张查看——背景/人物/标题随版块滚动，鹈鹕在全部时刻居中完整；第 3 轮后 s05 新时间表、s06 贴地桥面、s09 尾羽、s10 杆件、s12 星空转速、s15 登阶、s16 整机钉屏、s18 固定窗均已复检。
- 第 3 轮专项表：`shots/fix/s05_final_sheet.png`（12 时刻）、`s05_final_sheet` 过渡与裁切放大、`s06_contact_11.png`（11 时刻贴轮/桥面起伏）、`r3_zoom_bada_tail_t*.png`、`r3_zoom_wayang_rods_t*.png`、`r3_s12_rotation_before_after.png`（前后角速度测量）、`r3_s15_climb_sheet.png`（11 时刻登阶）、`s16_entry_sheet.png`、`s16_exit_sheet.png`、`s18_accept_sheet.png` 全部逐格查看。
- 22 张 `shots/qa/seam_00…21.png`：每张 T−0.32 / T / T+0.32s 三连帧，逐张查看：画框两侧共享 pose 对齐；含 Intro→撒哈拉、15→16 通电、19→20 竖屏、20→21 SVG、21→Outro 展墙。
- Intro 过渡表 `shots/scroll_intro_trans.png`（4.6…8.6s）与 Outro 过渡表 `shots/scroll_outro_trans.png`（128.2…131.6s）逐格查看。
- bar2 小梗时刻表 `shots/scroll_cues.png`（13.6/37.3/42.6/49.3/55.6/61.6/73.6/79.6/85.6/106.8/115.6/116.6）逐格查看。
- 成片抽帧：从最终 MP4 提取 6.5/24.5/30.5/48.5/51.5/89.15/95.0/104.0/108.5/120.5/126.5/131.0/142.5s（shots/final/scroll_t*.png）查看，确认卷轴、居中与风格切换进入最终成片。
- ffprobe 最终 MP4：duration 143.000000、4290 帧、30/1 fps、1920×1080 H.264、AAC 48kHz stereo，size 322,315,847 bytes、bit_rate≈18.0Mbps（第 3 轮重渲）；WebM 数据见下。

### WebM 实录（滚动版重录）

- 滚动版 UI 完整录制实测：out/pelican-test-1080p.webm 为 67,750,842 bytes（64.6MB），VP9 1920×1080 + Opus 48kHz stereo；ffmpeg 解码时长 143.02s、约 1359 帧（实时录制约 9.5fps，取决于本机软件编码性能），mean_volume −20.0dB、max_volume −1.2dB。

## 过程中发现并修复的问题

- 卷轴核心：computePose 的姿势对象大量共享引用点（bb、seatTop、hub 等），初版 shiftPoseInPlace 沿引用路径重复平移，造成车架/车轮等被平移多次产生横向拉伸；改为 WeakSet 去重后每个对象只平移一次，并校验所有 tubes/hubs/body 偏移一致。
- s05 自镜头围绕固定舞台中心缩放，卷轴下把巨峰全景里的小鹈鹕带偏出屏幕中心；改为绕当前 pose 锚点 Q=(500−dx,842) 缩放并按世界位姿把山径抬平，标题在滑入后钉住/淡出。
- s16 示波器 CRT 圆形 clip 按本地坐标固定，主角本地 x 扫到两侧时只剩碎片；拆为机身（世界滚动）与 CRT 圆屏（跟随主角居中平移）两层，CRT 内部 resetPoseShift 后再绘制，避免双平移。
- s18 聊天 GIF 气泡 clip 卡住主角；置顶气泡跟随主角（并补偿 pose 位移），窗口/桌面随世界滚动，抖动作用于整体。
- s20 竖屏手机框裁切主角；手机版式在滚动模式跟随主角居中，街景多视差 + 两侧 ticker；进场用手机顶部贴纸补位标题。
- s21 扫描揭示线按本地固定 x 裁切主角；揭示窗口/扫描线/标注跟随 pose 本地位置，背景/刻度世界层滚动，编辑器/参数面板混合锚定。
- 旧问题（保留修复）：s04/s05/s06 的 save/restore 泄漏导致过框黑屏；s02 的 setLineDash 抗锯齿非确定性改为显式短线；tools/cdp.mjs 加入 --disable-gpu/--disable-accelerated-2d-canvas 消除 GPU AA 像素差；离线音频滚动前瞻调度从 6 分钟降至约 27–29s 并修复峰值/末铃尾部；recordWebM 轮询片尾挂起改为 t≥to−0.01+墙钟兜底；render.mjs 的 image/jpg 笔误改为 image/jpeg 并断言。

## 已知限制

- WebM 为浏览器实时 MediaRecorder 捕获，帧率随本机性能浮动；离线 MP4 为严格 30fps 恒定帧率。Chrome MediaRecorder WebM 头部不写 duration，部分播放器需加载后显示时长（本次第 3 轮重录 ffmpeg 解码 143.02s、约 1359 帧（9.5fps）；离线 MP4 为 30fps）。
- s16/s18/s20 的屏幕画框（CRT 圆屏、置顶 GIF 气泡、竖屏手机）在滚动时跟随主角居中，其余世界层（机壳/旋钮、聊天窗口/桌面、街景/ticker）随版块滚动；这是为“鹈鹕始终居中完整且不被局部画框裁断”的取舍，仍保持主角与背景的相对运动。s21 编辑器/HUD 混合锚定，世界轴/道路/标注滚动。
- 音频实时为 4s 前瞻调度；seek 只补发白名单长音；首次点击播放需约 3.5s 准备（预渲染蒸汽波源）。
- 画面依赖本机系统字体排版；其他系统缺字时回退到通用 serif/sans-serif，字形宽度可能有细微差异。
- 15→16 绿色通电叠加由 transitions.js 负责（t∈(94.5,95.8) 居中绿色轮廓），s15 影子在过框窗口使用标准 pose 对位，bar2 才演出巨影上爬。

## 中间文件与清理建议

- frames/：4290 张真 JPEG（1920×1080，约 2.33GB），由 tools/render.mjs --workers 6 --format jpg 重新渲染；可重新生成。
- shots/：滚动版 QA 表与自检截图（shots/qa/、shots/final/、scenes-*、scroll_*、b_*、g_* 等）。
- audio/build/：pelican_audio.wav（27.5MB）、verification.json、render-meta.json、render.log、realtime-smoke*.webm/json。
- 以上中间文件均在 .gitignore 忽略范围内；可按需删除以释放空间。