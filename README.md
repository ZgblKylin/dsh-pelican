# 鹈鹕测试

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

[在线观看](https://zgblkylin.github.io/dsh-pelican/single-shot/)

**人类自古以来就痴迷于画鹈鹕骑自行车。**

《鹈鹕测试》是一部片长 2:23（143.000 秒）的代码动画短片。一只白鹈鹕骑着现代自行车，沿一条贯穿全片的连续长卷匀速前行，依次穿过 21 个时代、地域与艺术风格各不相同的版块；每越过一道画框，同一个骑行姿势就换一种画风重新绘制。全片 120 BPM，过框落在强拍上；画面由 Canvas 2D 完全程序化绘制，配乐由 Web Audio API 完全程序化合成，不加载任何外部图片、视频、音频或字体素材，每一帧画面都是时间 t 的纯函数。

全片分为 Intro（0–5 秒）、21 个版块（各 6 秒，5–131 秒）与 Outro（131–143 秒）。22 次过框位于 5 + 6k 秒（k = 0…21），每次触发一声清脆的车铃。21 个版块首尾相接成一条横向长卷，每个版块宽 1777.78 逻辑像素，镜头以 296.2967 逻辑像素/秒匀速向右推进；版块交界处的画框固定在世界坐标上，随长卷一起左移，由 Canvas `clip()` 在分隔线两侧无缝拼接相邻两种画风。

## 目录

- [1. 项目介绍](#1-项目介绍)
- [2. 快速开始](#2-快速开始)
- [3. 播放器交互](#3-播放器交互)
- [4. 离线成片导出](#4-离线成片导出)
- [5. QA 工具](#5-qa-工具)
- [6. 目录结构](#6-目录结构)
- [7. 21 个版块清单](#7-21-个版块清单)
- [8. 关键实现](#8-关键实现)
- [9. 性能与兼容性](#9-性能与兼容性)
- [10. 版权与致谢](#10-版权与致谢)

## 1. 项目介绍

《鹈鹕测试》把「画鹈鹕骑自行车」当作一个贯穿艺术史的命题：同一只白鹈鹕（长喙、喉囊、羽翼、反关节双腿）与同一辆现代自行车（前后各 16 根辐条轮、车架、弯把、链条、踏板）由一套参数化 2D IK 骨架驱动，21 个时代则各自用所属时代的笔法、配色、材质、构图与标题卡，把这份姿势重新绘制一遍。每个版块还有一本正经的时代小梗；笑点来自版块内部，而不是画崩。

| 段落 | 时间 | 内容 |
| --- | --- | --- |
| 序幕 Intro | 0–5 秒 | 纸面纪录片风格：素描插图「图一 鹈鹕骑行图（摹本）」、两条字幕与虚构书名；末段居中的铅笔鹈鹕骑入第 1 版块 |
| 21 个时代版块 | 5–131 秒 | 每块 6 秒（3 小节）：第 1 小节进场，第 2 小节是这一版的小梗或高光，第 3 小节骑向下一道画框；各版块有中文名、English 名与年代的标题卡 |
| 尾声 Outro | 131–143 秒 | 新闻发布会：镜头拉远呈现 6×4 共 22 格的答卷展墙（前三行各 6 格、第四行 4 格居中）；前 21 格是各时代定格，第 22 格是「鹈鹕（本人）」空席位；最后鹈鹕一闪而过，只留一声车铃 |

全片 22 次过框都会轻推镜头并响起车铃。配乐以一段原创主题贯穿全片，按版块切换乐器与编曲，并在第 13、14、16、17、18、19 版块等位置与画面共用同一份高光时刻表：例如《呐喊》的走调尖叫、包豪斯的拆解吸附、示波器的旋钮拧错与蒸汽波的磁带跳针，均出自同一份 cue。

## 2. 快速开始

### 环境要求

- **Node.js 22 或更高版本**（`package.json` 的 `engines.node` 为 `>=22`）。工具使用 Node 内置模块（含内置 WebSocket 与 `fetch`），项目没有任何第三方 npm 依赖，**无需 `npm install`**。
- **Google Chrome 桌面版**：无头 Chrome 负责离线音频渲染、逐帧渲染与自动截图。可用 `--chrome <路径>` 或环境变量 `CHROME_PATH` 指定；默认会查找常见安装位置（如 `C:\Program Files\Google\Chrome\Application\chrome.exe`）。
- **ffmpeg 与 ffprobe（可选）**：仅在离线 MP4 编码与成片元数据复核时需要。默认从 `PATH` 查找，也可用 `--ffmpeg` / `--ffprobe` 或环境变量 `FFMPEG_PATH` / `FFPROBE_PATH` 指定。

### 打开成片

```powershell
npm run serve
```

在 Chrome 中打开 <http://127.0.0.1:4173/>。页面打开后停在片头第 0 秒的静帧，点击播放按钮或画面即开始播放，同时按需初始化配乐。请通过本地服务器访问：直接双击 `index.html` 会被浏览器对 ES 模块的限制拦截。

- 改端口：`node tools/serve.mjs --port 4180`，或设置环境变量 `PORT`；`--host` 可改监听地址（默认 `127.0.0.1`）。
- 骨架预览页：<http://127.0.0.1:4173/rig-preview.html>。它提供核心「鹈鹕 × 自行车」骨骼的 6 秒循环预览、调试叠层与预览控制条，说明见[骨架预览与调试说明](docs/acceptance/README.md)。
- 不开 Chrome 的数值校验：`npm run validate`（纯 Node，检查 IK、无打滑、确定性等）。

## 3. 播放器交互

成片播放页是 1920×1080 Canvas 的等比响应式界面，控制条位于画面下方，章节色条位于进度条上方。

| 操作 | 方式 |
| --- | --- |
| 播放 / 暂停 | 点击「播放 / 暂停」按钮、点击画面，或按 `空格` |
| 拖动进度 | 拖动时间轴滑块（`0–143 s`，步长 `0.001 s`）；按住时自动暂停，松开后若拖动前在播放则恢复播放 |
| 逐帧 | `←` / `→`，步进 `1/60 s` 并暂停 |
| 半秒步进 | `Shift` + `←` / `→`，步进 `±0.5 s` |
| 首尾 | `Home` 跳到 `0 s`；`End` 跳到片尾 `143 s` |
| 静音 | 点击「静音」按钮，或按 `M` |
| 章节跳转 | 点击章节色条：序幕跳到 `0 s`，第 1–21 章跳到该版块正中（局部 3.0 s），尾声跳到发布会（135 s） |
| 录制 WebM | 点击「录制并导出 WebM 视频」 |

时间读数显示为「当前时间 / 02:23.000」。当前章节显示编号（如「第 03 章 / 21」）、中文名、English 名与年代；序幕与尾声也有各自的状态文案与播放 / 配乐状态指示。播放到 143.000 秒时停在 Outro 末帧；再次点击播放会从 0 秒重新开始。拖动过程中章节读数会随 `t` 实时更新。

首次点击播放或录制时，播放器才创建 `AudioContext` 并初始化音轨引擎（约 2 秒，主要耗时在第 19 版块蒸汽波源素材的预渲染）。音频就绪前画面先开始播放，就绪后从当前时刻对齐接入；如果音频初始化失败，画面仍可继续，录制结果不含音轨。浏览器要求用户手势才能出声，因此默认不自动播放。静音只关闭扬声器输出，不影响内部录音流：录制得到的音轨始终为满音量。

### 录制并导出 WebM

点击「录制并导出 WebM 视频」后，播放器先回到 0 秒，再用 `canvas.captureStream(60)` 的画面流与音频引擎 `MediaStreamAudioDestinationNode` 的录音流组成 `MediaStream`，交给 `MediaRecorder` 实时录完整片 143 秒；结束后自动下载 `pelican-test.webm`，并保留「再次下载」链接。录制期间再次点击按钮可提前结束并保存已录部分。

- 录制按真实时间进行，整片约需 143 秒。请保持页面在前台，不要切换到其他标签页或最小化窗口：后台标签页会节流 `requestAnimationFrame`，可能导致画面卡顿或音画不同步。
- 浏览器按画质优先选择 MediaRecorder 支持的 MIME：`video/webm;codecs=vp9,opus` → `video/webm;codecs=vp8,opus` → `video/webm;codecs=vp9` → `video/webm;codecs=vp8` → `video/webm`；视频码率 10 Mbps，音频 192 kbps。需要浏览器支持 `MediaRecorder`、`canvas.captureStream()` 与 `MediaStream`；不支持时页面给出失败提示，可改用[离线成片导出](#4-离线成片导出)。
- 实时录制受机器性能与浏览器调度影响，不保证逐帧等于离线结果；需要精确帧率与最高画质时，请使用离线成片导出。

### 查询参数

| 参数 | 说明 |
| --- | --- |
| `t=<秒>` | 初始时间，范围限制在 `0–143`，停在指定时刻（不会自动播放） |
| `playing=1`、`autoplay=1` | 就绪后自动开始播放（二者等价；`0` 表示不自动播放） |
| `muted=1` | 初始静音（录制流不受影响） |
| `capture=1` | 捕获模式：隐藏页面装饰，只保留 1920×1080 的纯画布；不会自动播放（除非同时给 `playing=1`）；离线逐帧与 QA 截图工具会带上它 |
| `recordSeconds=<秒>` | 自动化测试用：把录制时长缩短到指定秒数（下限 0.5，上限 143）；此时文件名为 `pelican-test-<秒>s.webm` |

例如打开 <http://127.0.0.1:4173/?t=95&capture=1> 可以直接查看 15→16 的过框画面。以上参数可以用 `&` 组合。页面还暴露 `window.__PELICAN_FILM__`（`ready`、`setTime(t)`、`getTime()`、`play()`、`pause()`、`getState()`、`startRecording()` 等），供离线渲染与 QA 工具驱动。

### 骨架预览页

`rig-preview.html` 是共享骨架的 6 秒循环预览页（默认自动播放）：控制条提供播放 / 暂停、逐帧、±0.5 s、`Home` / `End`、重置（`R`）与调试叠层（`D`），并支持 `t`、`debug=1`、`capture=1`、`playing=0/1` 查询参数。`npm run capture` 默认打开的就是该页面。图版与预览说明见 [docs/acceptance/README.md](docs/acceptance/README.md)。

## 4. 离线成片导出

离线管线用无头 Chrome 逐帧调用 `renderAt(ctx, t)` 取 1920×1080 PNG，用 `OfflineAudioContext` 渲染整片 WAV，再由 ffmpeg 编码混流为 H.264/AAC MP4。它与实时播放共用 `src/main/stage.js`、`audio/` 与 `src/beat/timeline.js`，任意时刻的画面与声音只取决于 `t`。

### 一键导出

```powershell
npm run export -- --fps 60 --workers 4
```

默认按 0–143 秒、60 fps（8580 帧）、1920×1080 输出 `out/pelican-test-1080p.mp4`，同时写出 `out/export-report.json`（各阶段耗时、帧数、ffprobe 复核结果）。全流程分三阶段：

| 阶段 | 做什么 | 默认产物 |
| --- | --- | --- |
| 1/3 音轨 | 无头 Chrome 打开 `audio/offline.html`，用 `OfflineAudioContext` 渲染 143 秒整片配乐 | `.artifacts/audio/pelican-soundtrack.wav`（48 kHz、16-bit PCM、立体声）与 `render-report.json` |
| 2/3 逐帧 | 无头 Chrome 打开播放页的 `capture=1` 模式，逐帧 `setTime(t)` 后取 1920×1080 PNG；`--workers` 个 Chrome 并行 | `.artifacts/frames/<fps>fps/frame-000000.png` 起，以及 `manifest.json` 与 `render.log` |
| 3/3 编码 | ffmpeg 以 libx264（High@L4.2、`yuv420p`、BT.709、CRF 16、preset medium、GOP 2 s）编码，混入 AAC 256 kbit/s 的 48 kHz 双声道音轨，并启用 `+faststart`；加 `-4k` 时只在编码阶段用 lanczos 上采样到 3840×2160，并使用 High@L5.2 或 High@L5.1（见下） | `out/pelican-test-1080p.mp4`（加 `-4k` 为 `out/pelican-test-4k.mp4`） |

- `--workers <n>` 指定并行无头 Chrome 数量（`1–16`）；省略时由 `render-video` 按逻辑核数与可用内存自动决定（最多 4）。
- `--fps` 接受 1–120 的整数，常用 30 或 60（默认 60）；`--from` / `--to`（秒，左闭右开）可导出片段，分段时建议同时给出 `--out`，避免覆盖整片的默认输出。
- 重复运行默认断点续跑：通过校验的 WAV 与 PNG 帧会复用。`export-film` 会在画面源或帧率与渲染清单不一致时全量重渲；`--force`（等同 `--force-audio --force-frames`）可强制全部重做。另有 `--skip-audio`、`--skip-frames`、`--skip-encode`、`--no-audio`、`--force-audio`、`--force-frames` 等阶段开关，以及 `--crf`、`--preset`、`--audio-bitrate`、`--frames`、`--audio-out`、`--out`、`--report`、`--method`、`-4k`/`-4K`/`--4k`/`--4K` 等参数；完整列表见 `node tools/export-film.mjs --help`。
- 音轨阶段约需 **1–3 分钟**。逐帧与编码阶段的耗时取决于机器、并发数与编码参数，无法事先给出固定值；`out/export-report.json` 会记录各阶段的实际耗时。请预留足够的运行时间与磁盘空间（60 fps 的 8580 张 1920×1080 PNG 体积可观）。
- 中间产物都位于被 `.gitignore` 忽略的 `.artifacts/` 下；`out/` 中的成片与 `export-report.json` 是导出产物。ffmpeg 不可用时，可用 `--skip-encode` 只生成音轨与 PNG 帧。

### 4K 上采样输出

在编码阶段加 `-4k`（也可写 `-4K`、`--4k`、`--4K`，或显式取值 `--4k=true`、`--4k=1`；`--4k=false`、`--4k=0` 关闭）即可输出 4K 版本。上采样只发生在 ffmpeg 压制：输入仍是已渲染或已缓存的 1920×1080 PNG，滤镜为 `scale=3840:2160:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p`（3840×2160、lanczos、BT.709 矩阵、limited TV 范围、`yuv420p`），逐帧阶段与源帧都不变，也不会改动 `out/pelican-test-1080p.mp4`。上采样不会产生新的原生细节，4K 成片的码率、体积与编码耗时都会明显大于 1080p。

```powershell
npm run export -- -4k --workers 4                # 或 npm run export:4k
node tools/export-film.mjs -4k --skip-frames     # 沿用已有 1920×1080 PNG，只做编码；源码指纹一致的默认续跑同样复用已有帧
node tools/render-video.mjs -4k --encode-only    # 只用 render-video 对已有完整帧编码
```

- 默认输出 `out/pelican-test-4k.mp4`，导出报告默认 `out/export-report-4k.json`，不会覆盖 1080p 的 `out/pelican-test-1080p.mp4` 与 `out/export-report.json`。显式 `--out <文件.mp4>` 优先于 4K 默认文件名；`--report <json>` 可指定报告路径，省略时报告写在成片同目录并按 1080p / 4K 使用 `export-report.json` / `export-report-4k.json`。`render-video` 的编码复核清单在 4K 时写入 `encode-report-4k.json`，1080p 保持 `encode-report.json`。
- H.264 level 按输出与帧率选择：1080p 恒为 High@L4.2；4K 在 fps > 30 时为 High@L5.2（如 4K@60），fps ≤ 30 时为 High@L5.1。编码后的 `ffprobe` 校验项随 4K 切换为 3840×2160、High profile、对应 level、`yuv420p`、帧率、BT.709 / limited TV 色彩标记与 AAC 双声道，任一不通过即失败。
- `encode-report-4k.json` 与 `export-report-4k.json` 记录 `is4k`、`outputWidth`、`outputHeight`、`upscaleFilter`、`h264Profile`、`h264Level`；`probe.video` 含 `level` 与色彩标记；`export-report-4k.json` 的 `paths.report` 指向报告自身。`-4k --skip-encode` 只完成前面的阶段，不产生 4K 文件；`--no-encode` 不产生成片文件。
- `npm run test:4k`（`node tools/test-4k-export.mjs`）是纯 Node 的 4K 导出自检：检查默认 / 4K 的 `buildEncodeArgs` 滤镜与 level、4K 开关的所有写法、默认与显式输出 / 报告路径策略，以及 `validateProbe` 的分辨率、level、色彩与音轨判定，不启动 Chrome 或 ffmpeg。在当前 8580 张缓存帧上完整 4K 编码实测 8m 57s（编排总用时 9m 22s），产出 998,094,402 字节（951.9 MiB）、H.264 High@L5.2、55.56 Mbps 的 143.000 s 成片，并通过 ffprobe、全片解码与源帧未改动检查；短段与全片实测见 [docs/qa/4k-export-test.md](docs/qa/4k-export-test.md)。

### 导出实测

成片由 `node tools/export-film.mjs --fps 60 --workers 4 --quiet` 导出，实测数据取自 [out/export-report.json](out/export-report.json)：

| 项目 | 结果 |
| --- | --- |
| 成片 | [out/pelican-test-1080p.mp4](out/pelican-test-1080p.mp4)，409,034,781 字节（390.1 MiB），SHA-256 `B816C56B09CCB93027755F7B830B17A1E4D4FE8AB204B8A2611A9B632716E5BA` |
| 视频 | H.264 High、1920×1080、`yuv420p`、60/1 fps、8580 帧 / 143.000 s、约 22.61 Mbps；`ffprobe` 无问题项 |
| 音频 | AAC-LC、48 kHz、双声道立体声、约 261 kbps、143.000 s；平均响度约 −23.9 dB，最大约 −1.1 dB，无削波 |
| 阶段耗时 | 音轨复用已校验 WAV（该 WAV 渲染耗时 1m 30s）；逐帧 16m 16s（编排阶段 16m 53s；8580/8580 帧全部渲染，失败 0，平均约 442 ms/帧 / 8.79 帧/秒，4 个无头 Chrome）；编码混流 3m 57s；总用时 20m 57s |
| 成片复核 | 全片 `ffmpeg -v error -i ... -f null -` 解码退出码 0、无报错；从成片 MP4 在 27 个时刻抽帧制成接触表并目检，涵盖 Intro、21 个版块、宋代山坡与人物比例、清明上河图单层店铺与短桥、浮世绘前后分层斗笠、表现主义呐喊路人、聊天侧栏分组以及 15→16 通电、蒸汽波、竖屏、SVG、Outro |

逐帧阶段的速度与机器空闲程度相关；以上为实测值，不是预先估算。成片复核见 [最终成片验收报告](docs/qa/final-export.md)。

### 分步执行

```powershell
npm run render-audio                              # 只渲染音轨（约 1–3 分钟）
npm run render-video -- --fps 60 --workers 4      # 逐帧 + 编码混流（自动使用已有 WAV；没有 WAV 时输出无声视频）
npm run export:4k -- --skip-frames               # 复用已有 1920×1080 PNG，仅编码 4K 上采样成片
```

- `render-audio` 的常用参数：`--out <wav>`、`--sample-rate <Hz>`（默认 48000）、`--duration <秒>`（短测用，默认 143）、`--report <json>`、`--timeout <毫秒>`（默认 300000）、`--chrome <路径>`、`--base-url <地址>`、`--quiet`。写出后会逐样本自检 PCM、声道、采样率、时长、峰值、RMS 与尾部完整性，任一项失败则以非零状态码退出。
- `render-video` 默认也是「逐帧 + 编码」；`--no-encode` 只出 PNG 帧，`--encode-only` 复用已有完整帧直接编码，`--no-audio` 输出无声视频，`--force` 忽略已有帧全部重渲。它默认读取 `.artifacts/audio/pelican-soundtrack.wav`，WAV 不存在时只编码无声视频并给出提示。该脚本会校验成片元数据（H.264 High、1920×1080 或 4K 的 3840×2160、与输出匹配的 level（1080p 为 L4.2；4K 且 fps > 30 为 L5.2、fps ≤ 30 为 L5.1）、`yuv420p`、帧率、BT.709 / limited TV 色彩标记、AAC 双声道），不通过则报错。
- 只跑 `render-video` 时，如果源码有改动，请加 `--force` 清掉旧帧；`export-film` 会比对渲染清单中的源码指纹并自动全量重渲。

## 5. QA 工具

以下命令都在仓库根目录执行。`validate` 与 `qa:audio` 是纯 Node 计算；`qa:sheets` 与 `capture` 会自行启动临时静态服务器并调用本机 Chrome。

| 命令 | 作用 | 默认输出 |
| --- | --- | --- |
| `npm run validate` | 纯 Node 数值验收：姿势确定性、IK 骨长与踏板落点、车轮无打滑、车身起伏、`setPoseShiftX` 去重、源码不含非确定性调用、`drawCoreScene` 绘制冒烟 | 控制台；失败时以非零状态码退出；`--verbose` 查看细节 |
| `npm run qa:sheets` | 渲染全套画面质检：21 个版块代表帧、21×5 卷轴位移对比、22 道过框三连帧、Outro 展墙与发布会时刻 | `docs/qa/`（见下） |
| `npm run qa:audio` | 检查 WAV 格式、时长、峰值、RMS、非静音与 22 个过框车铃的高频能量 | `docs/qa/audio-report.md`、`docs/qa/audio-report.json` |
| `npm run qa` | 依次执行 `qa:sheets --all` 与 `qa:audio` | 上述结果的合集 |
| `npm run capture` | 骨架预览页的无头截图与 3 列接触表（属于 `rig-preview.html`，不是全片 QA） | `.artifacts/tmp/captures/` |

`qa:sheets` 可用 `--part previews|scroll|boundaries|outro`（逗号分隔或重复给出）分批生成，`--all` 生成全部四类（默认）；`--workers <n>` 默认 2；`--reuse` 复用指纹一致的已有格；`--full` 让 scroll 格也保存 1920×1080；`--no-sheets` 只渲染逐格 PNG；`--out <目录>` 改输出目录。默认 `docs/qa/` 下会生成：

- `previews/<序号>-<slug>.png` 等 21 张代表帧与 `previews-contact-sheet.png/.html`；
- `scroll/frames/<序号>-<slug>-l<local>.png`（每版块 local = 0.15 / 1.5 / 3.0 / 4.5 / 5.85 s）与 `scroll-contact-sheet.png/.html`；
- `boundaries/frames/b<序号>-<b>-<phase>.png`（每个过框时刻 b 的前 0.25 s、时刻、后 0.25 s 三帧）与 `boundaries-contact-sheet.png/.html`；
- `outro/frames/*.png` 与 `outro-contact-sheet.png/.html`；
- `qa-report.md`、`qa-report.json`、`qa-manifest.json` 与 `index.html`（摘要、自动检查与总览）。

`qa:audio` 默认读取 `.artifacts/audio/pelican-soundtrack.wav`，请先运行 `npm run render-audio`（或 `npm run export` 的阶段 1）。`--wav <路径>` 可检查其他 WAV，`--out` / `--report` / `--json` 改报告位置，`--no-fail` 让未通过的检查仍以 0 退出。退出码：0 通过，1 无法读取 WAV，2 自动检查未通过。

实测质检结果见 [docs/qa/](docs/qa/)：203 格（21 张代表帧、21×5 卷轴对比 105 格、22 道过框三连帧 66 格、Outro 11 个时刻）自动检查 11/11 通过；`qa-audio` 在 143.000 秒成片 WAV 上 8/8 通过，22 个过框车铃的 1900–3300 Hz 高频与宽带瞬态均检出，23 段配乐无静音段，峰值 −1.07 dBFS、无削波。为控制仓库体积，`docs/qa/` 只发布四张接触表（PNG/HTML）、[画面质检报告](docs/qa/qa-report.md)、[音频报告](docs/qa/audio-report.md)与索引页；其余逐格大图保存在被忽略的 `.artifacts/qa-full/`，接触表 HTML 内的原图链接指向该目录。最终成片本身的 ffprobe、全片解码、阶段耗时与 27 时刻抽帧目检见 [最终成片验收报告](docs/qa/final-export.md)。

`npm run capture` 的截图参数（`--times`、`--debug`、`--out`、`--page`、`--base-url`、`--chrome` 等）见 `node tools/capture.mjs --help` 或[骨架预览与调试说明](docs/acceptance/README.md)。

## 6. 目录结构

```text
.
├─ index.html                 成片播放页（根地址 /）
├─ rig-preview.html           核心骨架预览页（/rig-preview.html）
├─ src/
│  ├─ beat/timeline.js        120 BPM 时间轴、PANELS 元数据与 FILM_CUES 声画共用 cue
│  ├─ kit/                    共用绘图工具包：seededRandom、墨线、纸纹、排版、空间与视差辅助（见 src/kit/README.md）
│  ├─ rig/                    鹈鹕 × 自行车参数化 2D IK 骨架与基准绘制
│  ├─ scenes/                 intro.js、outro.js、21 个时代场景及私有绘制模块、panels.js 登记表
│  ├─ main/stage.js           1920×1080 输出映射、长卷 dx、过框 clip 与定格缩略图；index.js 为入口
│  ├─ player/                 播放控制器、音频桥、界面、样式与查询参数解析
│  └─ preview/                骨架预览页的控制器与界面
├─ audio/                     实时/离线程序配乐（engine、score、各乐器、vaporwave、render、wav 等；见 audio/README.md）
├─ tools/                     serve / validate / capture / render-audio / render-video / export-film / test-4k-export / qa-sheets / qa-audio 及 lib
├─ docs/
│  ├─ ARCHITECTURE.md         架构与实现细节
│  ├─ CREDITS.md              参考仓库、许可与第三方组件
│  ├─ acceptance/             核心骨架预览与调试说明
│  └─ qa/                     QA 工具输出（运行后生成）
├─ out/                       成片与导出报告：60fps 1080p pelican-test-1080p.mp4 与 export-report.json；可选的 4K 上采样 pelican-test-4k.mp4 与 export-report-4k.json
├─ .artifacts/                被 .gitignore 忽略的本地中间产物（WAV、PNG 帧、日志、截图）
├─ reference/meme67-art-history/  只读参考子模块（未复用其中的代码或素材）
├─ prompt.txt                 原始创意与制作要求
├─ package.json               脚本入口（无第三方依赖）
└─ LICENSE                    Unlicense
```

## 7. 21 个版块清单

第 i 个版块（i = 1…21）位于 `[5 + 6(i − 1), 5 + 6i)` 秒，每块占 3 小节。标题卡使用各版块自己的中文名、English 名与年代；下表的 `slug` 对应 `src/scenes/<slug>.js`（部分版块的绘制拆在同目录的私有模块中）。

| # | 中文名 | English | 年代 | slug | 小梗 / 高光 |
| --- | --- | --- | --- | --- | --- |
| 1 | 撒哈拉岩画 | Tassili Rock Art | 约前4000 | `cave` | 岩壁上的史前牧人与牛群停步回头，围观这位超前几千年的骑行者 |
| 2 | 古埃及壁画 | Egyptian Tomb Mural | 约前1300 | `egypt` | 王名圈里一本正经写着「鹈鹕测试」；第 2 小节定格，全员摆出标准埃及侧身像 |
| 3 | 汉画像石拓片 | Han Stone Relief Rubbing | 约100 | `han` | 汉代车马出行仪仗正中央，毫无违和地混进一辆奋力蹬车的鹈鹕自行车 |
| 4 | 唐代白描 | Tang Baimiao Line Drawing | 约750 | `tang` | 车架长飘带「天衣飞扬、满壁风动」，车轮带起卷云墨韵 |
| 5 | 宋代青绿水墨山水 | Song Blue-Green Landscape | 约1000 | `song` | 1.2 秒近景 → 3.6 秒巨峰远景（卷轴额外加速 +100 px/s）→ 1.2 秒近景；小鹈鹕沿山径爬上高坡，题注「山脚小径 · 奋力爬坡中」 |
| 6 | 清明上河图 | Along the River During Qingming | 约1100 | `qingming` | 双轮分别采样桥面高度，抬升、俯仰着骑过虹桥；桥上路人停步回头指点 |
| 7 | 玛雅抄本 | Maya Codex | 约1200 | `maya` | 右侧专栏用玛雅点（1）横（5）数字，实时记下踏板圈数 |
| 8 | 莫卧儿细密画 | Mughal Miniature | 约1600 | `mughal` | 宫廷宾客依多视点透视，同时从俯视、平视、侧视围观鹈鹕骑车 |
| 9 | 八大山人写意 | Bada Shanren Ink Improvisation | 约1690 | `bada` | 大片留白里，鹈鹕翻出「白眼」斜睨观众；竖题与朱印随头部同步，尾羽飞白取自 pose |
| 10 | 爪哇皮影戏 | Wayang Kulit Shadow Puppetry | 约1800 | `wayang` | 竹制操纵杆连着身体与踏板随主角同步前进，车轮带着皮影特有的卡顿 |
| 11 | 日本浮世绘 | Ukiyo-e: Tōkaidō Road | 1830s | `ukiyoe` | 骤雨里旅人被吹飞斗笠；戴斗笠的鹈鹕系紧颏带、半垂眼睑，淡定骑行东海道 |
| 12 | 梵高《星月夜》 | Van Gogh: The Starry Night | 1889 | `vangogh` | 主漩涡与星环以车轮同向同角速度（1:1）旋转，整片星空仿佛被鹈鹕蹬转 |
| 13 | 蒙克《呐喊》 | Munch: The Scream | 1893 | `scream` | 桥上路人被驶过的鹈鹕吓得双手抱头尖叫；第 2 小节弦乐走调尖叫与画面同步 |
| 14 | 包豪斯几何现代主义 | Bauhaus Geometric Modernism | 1919–1920s | `bauhaus` | 鹈鹕与单车短暂拆成标准圆、三角、矩形「形式追随功能」零件，强拍上精准吸附拼回 |
| 15 | 《诺斯费拉图》 | Nosferatu: Shadow Play | 1922 | `nosferatu` | 只把鹈鹕画成楼梯墙上的巨大黑影，贴地登阶；出框强拍「通电」化为示波器绿线 |
| 16 | 示波器矢量图 | Oscilloscope Vector Display | 1950s | `oscilloscope` | 整机钉屏；转错旋钮，鹈鹕与单车扭成高速旋转的李萨如图形，下一拍拧回 |
| 17 | 8-bit 复古像素游戏 | 8-bit Retro Pixel Game | 1980s | `pixel` | 起跳吃金币，强拍弹出「1UP」；金币、深坑、尘土与 1UP 全部实时绑定 pose |
| 18 | 早期聊天窗口 | Early Chat Messenger | 2000s | `chat` | 「对方正在输入…」的窗口里播放鹈鹕骑车动图；强拍窗口抖动，随后整窗钉屏 |
| 19 | 蒸汽波 | Vaporwave | 2010s | `vaporwave` | 大理石胸像冷眼旁观；磁带减速进场，第 2 小节半拍素材跳针循环 4 次，霓虹网格无限延伸 |
| 20 | 竖屏短视频 | Short-Form Vertical Video | 2020s | `shortvideo` | 画面收窄成 9:16 竖屏，点赞与评论弹幕上飘；进度条走完的一刻恰好过框 |
| 21 | 现代极简 SVG 矢量与代码线框 | Living SVG & Code Wireframe | 2020s | `svg` | SVG 源码逐行写出，鹈鹕与单车在青色贝塞尔控制点与切线手柄环绕下被一笔一画「写」出，渐成丝滑成稿 |

## 8. 关键实现

- **确定性**：`src/` 的渲染路径不使用 `Math.random`、`Date.now`、`performance.now` 或 `new Date`；所有纹理、笔触、颗粒与抖动由 `seededRandom(seed)`（`src/kit/random.js`）等确定性函数生成，同一个种子得到同一序列。`renderAt(ctx, t)` 不依赖跨帧状态，任意 `t`、任意顺序调用都得到同一帧；`npm run validate` 的静态扫描会检查这一点。播放器用 `performance.now()` 推进实时时钟（仅 `src/player/`），画面仍只按传入的 `t` 绘制。
- **时间轴**：`src/beat/timeline.js` 是唯一的时间来源：`BPM=120`、`BEAT=0.5`、`BAR=2`、`INTRO_END=5`、`PANEL_START=5`、`PANEL_DURATION=6`、`OUTRO_START=131`、`OUTRO_DURATION=12`、`DURATION=143`，21 个 `PANELS` 与 22 个 `FILM_CUES.bells`。各版块高光与音效时刻（如 `scream`、`bauhaus`、`oscKnob`、`pixel`、`chatShake`、`vaporwave`、`outroLastBell`）也集中在这里，舞台、音频、播放器与 QA 工具共同读取。
- **长卷与过框 clip**：`SCROLL_SPEED = PANEL_WIDTH / 6`；对版块局部时间 `local`，`dx = SCROLL_SPEED × (3 − local)`，舞台先对世界层 `ctx.translate(dx, 0)`，再用 `setPoseShiftX(−dx)` 反移同一份姿势，使主角落在屏幕逻辑坐标 `(500, 842)`。每帧由 `getStageFrame(t)` 给出分隔线 `splitX` 与绘制层：底层全屏画一侧，另一侧按 `x ≥ splitX` 在逻辑坐标中 `clip()` 后覆盖（右侧严格裁剪，跨框视觉不会染到左侧）；过框时刻前后 ±0.42 秒围绕主角锚点轻推镜头至 1.018 倍。完整分段公式见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。
- **同一套 IK 姿势**：`src/rig/` 的 `computePose(t)` 返回纯数据姿势：双腿两段解析 IK（大腿 110、跗跖骨 132 逻辑像素，飞节朝后），双脚落点与踏板接触点共享同一个点；踏板每 1.00 秒一圈（两拍），曲柄半径 40；前后轮各 16 辐条、半径 118，`ω = SCROLL_SPEED / 118 ≈ 2.511 rad/s`，满足无打滑条件 `ω·R = v`；车身随蹬踏 ±1.25 逻辑像素起伏。21 个场景只拿这一份 pose，用各自时代的笔法重绘，因此换画风时动作保持连续。
- **两套坐标**：`env.pose` 是经 `−dx` 平移后的世界层坐标（在舞台已 `translate(dx, 0)` 的 ctx 中直接画，即落回屏幕中心）；`env.screenPose` 是未平移的居中姿势，供 `withScreenSpace(ctx, env, fn)` 撤销平移后绘制钉屏层使用（示波器、竖屏短视频、聊天窗口后半段与 SVG 揭示窗）。远景用 `withParallax(ctx, env, 0.35–0.5, fn)` 做慢速视差；`env.dx` / `env.scrollDx`、`env.heroWorld` / `env.heroScreen` 等随环境传入。
- **实时音频**：`audio/engine.js` 不预渲染整片；`playFrom(t)` 用 0.75 秒窗口、2.0 秒预读与 90 ms 定时器滚动调度同一份总谱，`pause()` 以 `AudioContext.suspend()` 冻结；定位时只重建起始窗口。输出经与离线相同的总线压缩与补偿增益，静音只改扬声器增益，`MediaStreamAudioDestinationNode` 录音流不受影响。
- **离线音频**：`renderOfflineAudio()` 在 `OfflineAudioContext` 中渲染 143 秒，以每 0.25 秒 `suspend` 的方式收割已结束声部并恢复，`audioBufferToWav()` 写出 16-bit 立体声 WAV。实时与离线共用 `score.js` 的总谱与各乐器合成函数，噪声与混响 IR 由固定种子 PRNG 生成。
- **离线成片**：`tools/render-video.mjs` 经 CDP 打开播放页的 `capture=1` 模式，用 `window.__PELICAN_FILM__.setTime(t)` 逐帧取 1920×1080 PNG（默认 `canvas.toDataURL`，可换 CDP `screenshot`），再交给 ffmpeg 编码；`tools/export-film.mjs` 把音轨、逐帧与编码编排成一条命令，并通过渲染清单与源码指纹支持断点续跑。

更完整的常量、分段公式、模块职责与数据流见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)；音频设计见 [audio/README.md](audio/README.md)；场景共用绘图 API 见 [src/kit/README.md](src/kit/README.md)。

## 9. 性能与兼容性

- **实测环境**：Windows 上的 Google Chrome 159.0.8154.59（本机为 Intel Core i9-9900K、32 GB 内存、NVIDIA GeForce RTX 2080 Ti，Node.js v26.13.1）。Chrome 159 是当前的实测基准；其他较新的 Chrome、Edge 等 Chromium 浏览器通常可用，但未作为基准。
- **实时播放受 rAF 与机器性能影响**：有 GPU 的桌面 Chrome 是推荐用法。无 GPU 的 headless Chrome 使用软件光栅，实时播放与录制可能掉帧；这类环境更适合离线逐帧导出，每帧单独渲染，不受墙钟影响，只是耗时更长。
- **实时/录制/同步实测**：在 Chrome 159 无头软件光栅环境完成——真实 `AudioContext` 初始化约 1.8–5.3 秒（受负载影响）；播放/暂停/拖动/章节/静音正常；首次播放、播放中跳转（80.4、114.6、142.8 秒）与暂停续播后稳态 `|engineTime − playerTime| < 7 ms`；实时蒸汽波 113–119 秒全程有声；`MediaRecorder` 短录（1.2–6.4 秒）产出可解 WebM（VP9/Opus、1920×1080 画面 + 立体声，录制流不受静音影响，自动下载），录制音频相对容器时间约 +33 ms。在无头软件光栅环境中尝试完整 143 秒实时 WebM 录制时，录制约 128 秒（约 89%）处停滞、未生成完整 WebM（普通播放可越过该时刻）；因此完整成片请以离线 MP4 为准，无头环境中的短录（1.2–6.4 秒）均已验证自动下载且含画面与音轨。
- **录制依赖 WebM API**：`MediaRecorder`、`canvas.captureStream()` 与 Web Audio 的 `MediaStreamAudioDestinationNode` 缺失或不可用时会提示失败；离线 MP4 导出不依赖这些 API。录制期间请保持页面前台，后台节流会直接反映到录制结果。
- **离线耗时取决于机器**：音轨渲染约 1–3 分钟；逐帧阶段取决于 1920×1080 每帧的光栅开销与 `--workers` 并发数，编码阶段取决于 ffmpeg 与 CPU。实际数字记录在 `out/export-report.json` 与 `.artifacts/frames/<fps>fps/render.log`。`--workers` 并非越大越好：每个 Chrome 各自占用内存与 CPU，默认自动值（最多 4）是保守起点。
- **字体与渲染环境**：标题与字幕使用 `src/kit/typography.js` 的系统字体回退栈，不加载任何外部字体；不同操作系统实际可用的字体会造成字形细节略有差异，逐字节还原请以同一机器、同一 Chrome 版本为准。
- **自动播放策略**：页面默认暂停。用 `?playing=1` 无手势自动播放时，音频可能被浏览器策略拦下；工具通过 Chrome 的 `--autoplay-policy=no-user-gesture-required` 启动参数规避，手动使用点击一次播放即可。
- **文件体积**：60 fps 的 8580 张 PNG 中间帧与高码率成片占用较大磁盘空间；`.artifacts/` 已被 `.gitignore` 忽略，确认导出成功后可按需清理。

## 10. 版权与致谢

《鹈鹕测试》的画面、配乐、文字与全部源代码均为独立创作：

- 画面由 Canvas 2D 逐帧程序化绘制，配乐由 Web Audio API 逐音程序化合成；全片不使用任何外部图片、视频、音频、字体或第三方 JavaScript 库，项目也没有第三方 npm 依赖。
- 全片只对已进入公有领域的艺术风格与作品做致敬式重绘。早期聊天窗口、8-bit 复古像素游戏、竖屏短视频等界面与文案均为虚构，不使用任何真实软件图标、吉祥物、商标、受保护角色、真实 UI 截图或真实提示音；车铃、提示音效与主题旋律均为原创程序合成。
- 参考仓库《67：一部藝術史》只提供了工程组织思路上的启发；本项目没有复制其源代码，也没有使用或改编其影片、封面、渲染帧、音频或任何其他受版权保护的素材。详细许可摘要与第三方组件说明见 [docs/CREDITS.md](docs/CREDITS.md)。
- 本项目源代码以 [Unlicense](LICENSE) 发布（公有领域奉献）。

**参考与灵感来源**

- 参考仓库：[《67：一部藝術史》](https://github.com/Tunai-0511/meme67-art-history)（只读子模块 `reference/meme67-art-history`）
- 原始提示词：[【Opus5.5】震惊！人类已经画了6000多年的鹈鹕骑车？！](https://www.bilibili.com/opus/1261257433279365141)
- 需求细化：[震鲸瘫坐！！deepseek1214王者归来，鹈鹕顷刻炼化自行车穿越时代](https://www.bilibili.com/video/BV1riCRzEEoa)

基于第一组提示词，由 Gemini 4 Neon 合入第二组提示词，并对第二组中未提及的其他板块提示词进行细化。

**更多文档**

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)：时间轴、舞台分段、场景坐标、IK、音频与工具链的实现说明。
- [docs/CREDITS.md](docs/CREDITS.md)：参考仓库许可摘要、本项目原创性声明，以及 Node.js、Google Chrome、ffmpeg 等运行环境第三方组件的许可注意。
- [audio/README.md](audio/README.md)：配乐编排、实时调度与离线渲染细节。
- [src/kit/README.md](src/kit/README.md)：场景共用绘图工具包 API。
- [docs/acceptance/README.md](docs/acceptance/README.md)：核心骨架预览与调试说明。
- `docs/qa/`：QA 工具生成的报告与接触表；`out/export-report.json`：离线导出报告。
