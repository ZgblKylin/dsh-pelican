# 《鹈鹕测试》完成总结

## 交付物

- 离线成片：[out/pelican-test-1080p.mp4](<E:/Git/Pelican/out/pelican-test-1080p.mp4>)：H.264 High（1920×1080，30fps，4290 帧，约 12.5Mbps）+ AAC 48kHz 立体声 256kbps，时长 143.000s，文件 229,133,895 bytes。
- 浏览器实录：[out/pelican-test-1080p.webm](<E:/Git/Pelican/out/pelican-test-1080p.webm>)：由页面「● 录制并导出 WebM」完整实测产生，VP9 1920×1080 + Opus 48kHz 立体声，80,938,458 bytes，ffmpeg 解码时长 142.86s，mean_volume −20.0dB、max_volume −1.4dB。
- 离线音频：[audio/build/pelican_audio.wav](<E:/Git/Pelican/audio/build/pelican_audio.wav>)：48kHz 双声道 16-bit，143.0000s，27,456,044 bytes；峰值 0.83569，无削波。
- 可交互页面：[index.html](<E:/Git/Pelican/index.html>) + src/ + audio/（打开后点击播放即可看完整成片、拖动、静音、录制导出 WebM）。
- 文档：[README.md](<E:/Git/Pelican/README.md>)、[docs/PLAN.md](<E:/Git/Pelican/docs/PLAN.md>)、[docs/SCENE_GUIDE.md](<E:/Git/Pelican/docs/SCENE_GUIDE.md>)、[docs/progress.md](<E:/Git/Pelican/docs/progress.md>)、[audio/README.md](<E:/Git/Pelican/audio/README.md>)、[THIRD_PARTY_NOTICES.md](<E:/Git/Pelican/THIRD_PARTY_NOTICES.md>)。
- 工具：tools/serve.mjs、cdp.mjs、shot.mjs、sheet.mjs、qa-sheets.mjs、render.mjs、render-audio.mjs、make-film.mjs、test.mjs、rig-check.mjs。

代码规模：23 个场景文件（intro、21 版块、outro，共约 20,000 行）、共享 kit/rig/beat/main 约 1,700 行、audio 约 2,900 行、tools 约 830 行、index.html 66 行。无 npm 依赖、无外部素材。

## 功能完成情况

- 时间轴：120 BPM，Intro 0–5s（2.5 小节）、21 版块各 6s（各 3 小节，start=5+6(k−1)）、Outro 131–143s（6 小节），全片 143.0s。
- 21 版块全部独立完整实现（每块一个 src/scenes 文件）：三层背景、时代专属鹈鹕/自行车重绘、可读标题卡（中文名 + 英文名 + 年代）与各自的小梗；详见 docs/SCENE_GUIDE.md 第 5 节与 shots/qa/scene_*.png。
- 共享骨架：computePose(t) 纯函数给出曲柄、车轮、车架、头颈喙囊、双翼、双腿 2 段 IK 与脚掌/握把落点；tools/rig-check.mjs 遍历 0–143s（0.1s 步长，1431 个时刻）验证无 NaN、腿段长度误差 0、脚掌距踏板目标 0（踏板上方 6px 处）、两踏板关于中轴点对称、t=5 与 t=11 姿势周期一致；曲柄每 2 拍一圈。
- 过框裁剪：22 道边界（5、11、…、131），前后各 0.45s 用 Canvas clip() 按画框屏幕 X 精确左右分割，画框在 T 时刻经过 x=500；主舞台 1000×1000、可见 16:9 逻辑区 x∈[−388.889,1388.889]；过框时镜头轻微推近（crossingPulse）。10（皮影）、17（8-bit）、18（聊天 GIF）用 quantizeTime 量化 10fps，过框窗口自动平滑回连续 pose。
- 特殊转场：15→16（t=95.0）由 transitions.js 叠加绿色通电轮廓与磷光，s15 影子在 94.85s 已收拢对位，s16 保持高亮线稿，合帧检查通过（shots/qa/seam_15.png）。
- Intro：纸张题页、页眉/页脚/页码、右上角铅笔素描（用共享骨架重绘 + 排线）与“图一 鹈鹕骑行图（摹本）”图注、朱印；两条字幕 0.55s / 2.0s 淡入；出处小字；3.78s 起素描鹈鹕蹬车驶出画框，4.55s 起裁剪进入撒哈拉。
- Outro：6×4 展墙（前三行各 6 格、第四行 4 格居中，共 22 格，宽 1600/1777.8≈90%）；前 21 格为各版块定格（按各版块本地约 3.2–3.5s 渲染并缓存）；第 22 格空席位（高背椅、6 支无标麦克风、席卡“鹈鹕（本人）”、水杯/纸张、虚构鹈鹕通讯徽记）；134.0–137.0 缓推、135.0–137.0 五次强拍闪光；字幕“截至目前，人类共提交了 21 份答卷。”“鹈鹕本人对此尚未发表评论。”；142.15–142.8 鹈鹕从席位后掠过，142.5 车铃，142.8 起完全定格。
- 音频：全部 Web Audio 程序合成。原创主旋律 120 BPM 贯穿 21 时代，每代独立音色与编配；22 次过框车铃 + 结尾单铃（142.5s）；链条律动；Intro 低弦；Outro 各时代齐奏渐弱至静音；蒸汽波按规格先以 OfflineAudioContext 渲染 151.2 BPM/E 大调原创源，再以 0.7937 播放速率、3–5s 湿混响、约 4kHz 低通、0.5Hz detune LFO、磁带底噪与 115–116s 半拍循环 4 次跳针实现；蒙克走调尖叫、示波器旋钮扭曲、8-bit 金币/1UP、聊天抖动重拍等按 CUES 对齐。实时引擎支持 prepare/play/pause/resume/seek/getTime/setMuted/getStream/dispose，流式 4s 前瞻调度；离线与实时共用同一编排/合成代码。详见 audio/README.md。
- 交互控制条：播放/暂停、进度条任意拖动、当前时代名称、静音、快捷键（空格/←→/M）；【● 录制并导出 WebM】实时录制并自动下载。首次播放前预热 Outro 展墙缓存，首次 prepare 约 3.5s（含蒸汽波源离线渲染）。

## 验证结果

### 自动质检（最终运行）

`node tools/test.mjs` → **ALL CHECKS PASSED (69 个场景预览采样)**：

- 静态扫描 48 个源文件：无 Math.random、无 TODO/FIXME、场景/音频无 Date/performance 时间驱动。
- 23 个场景 × 本地 0.8/2.6/4.6s 全部渲染成功且非空白；全片 26 个关键帧、22 道过框边界 ×3 时刻全部可渲染；12 个时刻“渲染→插帧→重渲染”PNG SHA-1 一致；所有场景与 22 个过框帧 save/restore 净深度 0。
- 各版块 warm 耗时 1–7ms；首帧 1–7ms（Outro 展墙首次缓存构建另计）。
- WAV：48000Hz/2ch/16bit/143.000s；各段 RMS 见上，Intro −21.7dB、21 时代 −18.8…−21.1dB、Outro −18.9dB；尾段 142.85–142.98s 仅余铃尾（峰值约 0.836）。
- 另由 audio/verify.mjs 深度校验通过：峰值 0.83569，无削波/NaN；22/22 过框高频跃升 +10.6…+42.2dB；Outro 渐弱窗 134–136s 0.138→136–138s 0.110→138–140s 0.0355→140–141s 0.0039→141–142.45s 0；141.06–142.485s 静音，末铃仅 142.5s；21 时代频谱质心 19/21 互异、跨度 8.19×；蒸汽波 151.2×0.7937005=120.008 BPM、+4 半音、循环 4×0.25s。

### 人工视觉质检

- 接触表（shot/sheet/qa-sheets 生成，位于 shots/qa/）：overview.png（21 版块总览）、21 张 scene_<id>.png（各 0.8/2.6/3.2/5.0s）、22 张 seam_00…seam_21.png（T−0.32/T/T+0.32s 三连帧）、intro.png（6 帧）、outro.png（9 帧）。全部逐张查看；各版块的三层背景、标题卡、鹈鹕/车重绘、小梗时间点与构图均符合 prompt.txt 对应条目。
- 逐项确认：s02 定格“正面律”与王名圈“鹈鹕测试”；s05 0–0.44s 标准近景→0.44–1.06s 拉远巨峰极小鹈鹕→2.0–2.45s 推近；s07 点/横记数实时递增（0.8s→36、2.6s→38）；s10 10fps 操纵杆与 cak!；s12 星云/星环随 wheelAngle 同频；s13 2.6s 改名牌“被鹈鹕吓到”+抱头尖叫；s14 2.6s 零件阵列、3.2s KLICK 吸附；s15 仅影子（0.8/2.6/3.2/5.0），94.68/94.85/95.0/95.2/95.32 通电衔接；s16 2.6s 李萨如+错旋钮手、3.2s 拧回；s17 2.6s 越坑吃币、3.2s “1UP”；s18 3.2s 窗口抖动；s19 2.6s REW/LOOP 3/4 跳针；s20 竖屏收窄+红心评论上飘+进度条；s21 源码逐行+青色控制点→矢量成稿。
- 过框：22 张 seam 表显示画框匀速扫过、左右在画框处对齐；15→16 通电、19→20 收窄竖屏、21→Outro 展墙揭幕、Outro 末拍均单独核对。
- 成片抽帧：从最终 MP4 提取 t=40/89/95/136/142.5s 帧（shots/final/）查看，s15 入口影子已对齐共享 pose；142.5s 末拍可见鹈鹕从空席后方掠过与铃响弧线、字幕“鹈鹕本人对此尚未发表评论。”。
- ffprobe 最终 MP4：duration 143.000000、4290 帧、30/1 fps、1920×1080 H.264、AAC 48kHz stereo，size 229,133,895 bytes；WebM ffprobe/ffmpeg 解码：VP9 1920×1080 + Opus 48kHz stereo，解码时长 142.86s，mean −20.0dB / max −1.4dB。

## 过程中发现并修复的问题

- save/restore 泄漏：s06_qingming 的 qmHead、s04_tang 的 drawTangHead、s05_song 的 drawSongHead 各漏 1 层 restore，导致过框时旧 clip 残留、右侧新场景被裁黑；补齐配对后在 test.mjs 增加全场景/过框净深度检查（现均为 0）。
- s05 开场构图与缝接冲突：最初 local 0 即巨峰全景+极小鹈鹕，会使 s04→s05 过框断裂；改为 0–0.44s 标准近景、0.44–1.06s 拉远全景、2.0–2.45s 推近、2.45s 起标准近景至结束。
- s15 入口影子错位：初版影子在 local 0 已是上移/变形状态，89.0s 画框右侧与包豪斯左半不吻合；改为变形包络 smoothstep(0.45,2.35)×(1−smoothstep(3.35,4.35))，m=0 时影子严格使用 computePose(t) 原坐标，local∈[−0.45,0.45] 与 ≥4.35 均标准对位；0.45–2.35 渐拉到巨影并上爬 34px、长喙 138px。
- s02 确定性：Skia 在软件 2D 下对 setLineDash 的抗锯齿依赖前帧画布内容产生微差；将网格/眼线/链条虚线改为显式短实线后，连续重复渲染逐像素一致。
- GPU 抗锯齿非确定性：无头 Chrome 默认 GPU Canvas2D 在重复渲染同 t 时有 2–2174 字节微差；tools/cdp.mjs 默认加入 --disable-gpu 与 --disable-accelerated-2d-canvas 后所有场景/全片确定性检查通过（说明：用户真实 GPU 浏览器可能有亚像素级 AA 微差，几何/颜色完全由 t 决定）。
- 离线音频调度慢：最初离线把 3300+ 事件同时挂入图导致 6 分钟以上；audio 改为与实时一致的滚动前瞻（suspend 回调分批接入/断开），整片渲染降至约 27–29s，并修正峰值（压限后 0.83569）与末铃尾部收干净。
- recordWebM 片尾挂起：轮询等待 t≥143.12，但引擎时钟在 143 被钳制，永不满足；改为 t≥to−0.01 且加墙钟兜底，实测完整录制成功。
- 离线渲染 MIME：tools/render.mjs 原先把 image/jpg 传给 toDataURL（非法 MIME 回退 PNG 却存成 .jpg），已改为 image/jpeg 并断言返回类型（复测输出 FFD8/mjpeg 1920×1080）；本次最终 MP4 由无损 PNG 帧序列（10.4GB）经 tools/make-film.mjs 合成，make-film 已支持复用 jpg 或 png 帧序列。

## 已知限制

- WebM 为浏览器实时 MediaRecorder 捕获，帧率随本机性能浮动（本次无头软件编码实测约 13.4fps、77.2MB）；离线 MP4 为严格 30fps 恒定帧率。Chrome 的 MediaRecorder WebM 头部不写 duration，部分播放器需加载后显示时长（ffmpeg 解码实测 142.86s）。
- 音频实时为 4s 前瞻调度；seek 只补发白名单长音（不重触发过去短音），不影响连续观看；首次点击播放需约 3.5s 准备时间。
- 画面依赖本机系统字体的排版（Windows 的 SimSun/STKaiti/STFangsong/Microsoft YaHei/Georgia 等）；其他系统缺字时回退到通用 serif/sans-serif，字形宽度可能有细微差异。
- 15→16 的绿色通电叠加由主代理 transitions.js 负责，s15 自身不画绿；其影子在过框窗口使用标准 pose 对位，bar2 才演出巨影上爬。

## 中间文件与清理建议

- frames/：4290 张 1920×1080 无损 PNG（10.4GB），最终 MP4 的画面源；可重新由 tools/render.mjs 生成。
- shots/：217 张 QA/自检截图与接触表（shots/qa/ 为最终总览、各场景、各过框、Intro/Outro；shots/final/ 为成片抽帧）。
- audio/build/：pelican_audio.wav（27.5MB）、verification.json、render-meta.json、render.log、realtime-smoke*.webm/json。
- tmp/、out/webm-test、out/webm-final 为临时产物，已清理；out/ 保留最终 MP4 与 WebM。
- 上述中间文件均在 .gitignore 忽略范围内；可按需删除以释放约 11GB 空间。
