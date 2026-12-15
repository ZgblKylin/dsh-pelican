# 架构与实现说明

本文说明《鹈鹕测试》的时间与空间约定、舞台分镜、场景接口、共享骨架、音频与工具链的内部机制。使用方式见 [README](../README.md)，配乐设计见 [audio/README.md](../audio/README.md)，共用绘图 API 见 [src/kit/README.md](../src/kit/README.md)。

## 1. 模块与数据流

```text
src/beat/timeline.js   常量 / PANELS / FILM_CUES / getEraInfo
        |
        +-- src/main/stage.js -- src/scenes/panels.js -- src/scenes/<slug>.js
        |       renderAt(ctx, t)        （21 个场景命名空间）
        |       getStageFrame(t)                   +-- src/rig（姿势与 IK）
        |       renderPanelStill(...)               +-- src/kit（共用绘图工具）
        +-- src/player/* -- index.html、rig-preview.html
        +-- audio/*      -- 实时引擎（播放器内）与离线渲染（audio/offline.html）
        +-- tools/*      -- 静态服务、校验、音频、逐帧、编码与 QA
```

- `src/beat/timeline.js` 是时间与 cue 的唯一来源，舞台、播放器、音频、导出与 QA 工具都从这里导入；不存在另一份并列的时间表。
- `src/main/stage.js` 是完整画面的唯一入口：播放器、离线逐帧与 QA 都调用同一个 `renderAt(ctx, t)`；`src/main/index.js` 重导出时间轴与舞台接口。
- `src/scenes/panels.js` 按 `PANELS` 顺序静态登记 21 个场景命名空间，`getPanelScene(indexOrSlug)` 接受 0-based 下标或 slug；Intro 与 Outro 由舞台直接导入。场景只读取 `env`、只做绘制，不持有随 `t` 变化的状态。
- `src/rig` 提供共享姿势、IK 与基准绘制；`src/kit` 提供确定性的笔触、纹理、排版与空间工具。两者都不依赖外部资源。
- `src/player` 负责交互、实时时钟、音频桥与录制；`audio/` 负责全部声音；`tools/` 只驱动浏览器、编码或读取产物，不生成画面与声音。

## 2. 时间与常量

| 常量 | 值 | 说明 |
| --- | --- | --- |
| `BPM` / `BEAT` / `BAR` | 120 / 0.5 s / 2 s | 一拍 0.5 秒，一小节 2 秒 |
| `INTRO_END` / `PANEL_START` | 5 s | Intro 结束，第 1 版块开始 |
| `PANEL_DURATION` / `PANEL_COUNT` | 6 s / 21 | 每版块 3 小节 |
| `OUTRO_START` / `OUTRO_DURATION` | 131 s / 12 s | Outro 共 6 小节 |
| `DURATION` | 143 s | 全片长度（2:23） |
| `PANEL_WIDTH` | 1777.78 | 每版块占用的逻辑宽度，也是可视逻辑宽度 |
| `VIEW_LEFT` / `VIEW_RIGHT` | −388.89 / 1388.89 | 可视逻辑 x 范围 |
| `VIEW_CENTER_X` / `GROUND_Y` | 500 / 842 | 主角锚点（屏幕逻辑坐标） |
| `SCROLL_SPEED` | `PANEL_WIDTH / 6` ≈ 296.296667 逻辑 px/s | 镜头匀速右推的速度 |

第 i 个版块（从 0 编号）的起点为 `start = 5 + 6i`，`local = t − start ∈ [0, 6)`。过框时相邻版块也会被绘制：上一版块可收到 `local ∈ [6, 9)`，下一版块可收到 `local ∈ [−3, 0)`，因此场景必须对连续 `local` 稳健，并在 `local = 0` 与 `local = 6` 回到标准居中构图。所有版块的高光窗口按 `local` 定义；全局 cue 定义在 `FILM_CUES`。

`FILM_CUES` 的主要字段（全局秒）：

| cue | 时刻 | 含义 |
| --- | --- | --- |
| `bells` | 5, 11, …, 131 | 22 个过框时刻，每次触发车铃 |
| `introSecondLine` | 2.0 | Intro 第二条字幕完全呈现（强拍） |
| `scream` | 79.6 → 80.0 → 80.8 | 《呐喊》渐强、走调尖叫爆发与结束 |
| `bauhaus` | 85.0–85.8 拆解，86.0 吸附 | 包豪斯零件拆解与强拍吸附 |
| `electrify` | 95.0 | 15→16 过框通电 |
| `oscKnob` | 98.0 拧错，98.85 拧回 | 示波器李萨如扭曲 |
| `pixel` | 103.4 起跳，103.75 金币，104.0 1UP，104.8 落地 | 像素版块的动作时刻 |
| `chatShake` | 110.0–110.45 | 聊天窗口抖动 |
| `vaporwave` | 113.0–113.8 减速，116.0–117.0 跳针，118.5–119.0 加速 | 磁带降速、4 次循环与恢复，`slowRate = 0.7937` |
| `shortvideoEnd` | 125.0 | 短视频进度条走完，与过框同刻 |
| `outro` | 133.0–135.0 推镜，135.0 / 135.5 / 136.0 闪光，137.0 字幕，141.0–142.0 闪过，142.5 保持 | 发布会节拍 |
| `outroLastBell` | 142.0 | 最后一声车铃，定格至 143.0 |

场景与音频对这些时刻取用同一份数据。`getEraInfo(t)` 返回当前段落信息（`kind`、`index`、`panel`、`local`、`label` 等），播放器用它显示章节；`getEraLabel(t)` 返回 `序幕`、`NN · 中文名 · 年代` 或 `尾声 · 新闻发布会`。

## 3. 逻辑坐标与输出映射

逻辑画幅高 1000、可视宽 1777.78，x 从 −388.89 到 1388.89；主角锚点为 (500, 842)，其中 842 是路面基准线。舞台先填黑并以 `setTransform(1.08, 0, 0, 1.08, 388.89 × 1.08, 0)` 映射到 1920×1080，即 `x_px = (x + 388.89) × 1.08`、`y_px = y × 1.08`。

`renderAt(ctx, t)` 会先保存画布状态，重置 `transform` 与合成状态并填黑，绘制完成后恢复调用前的状态；`t ≤ 0` 归一到 `0`，`t ≥ 143` 归一到 `143`，非有限数值抛出 `TypeError`。每个过框时刻（`FILM_CUES.bells`）前后 0.42 秒内，镜头以平滑曲线放大到 1.018 倍再回落，缩放中心是主角锚点 `(500, 842)`：

```text
d = |t − crossing|，u = 1 − d / 0.42，s = u²(3 − 2u)
zoom(t) = 1 + 0.018 × max(s)
```

过框缩放施加在裁剪之后、`dx` 平移之前，`getCameraZoom(t)` 与 `getStageFrame(t)` 都导出供验证与 QA 使用。

## 4. 舞台分镜与过框裁剪

`getStageFrame(t)` 返回纯数据分镜 `{ t, zoom, phase, splitX, layers }`，其中每个 layer 为 `{ kind, index, slug, local, dx, clip }`；`phase` 取 `intro`、`intro-to-panel`、`panels`、`panel-21-to-outro` 或 `outro`。分段的 `splitX` 与图层顺序如下（`k = min(20, floor((t − 5) / 6))`，`L = t − (5 + 6k)`）：

| 时间 | `splitX` | 底层（全屏） | 顶层（右侧 `x ≥ splitX` 裁剪） |
| --- | --- | --- | --- |
| `0 ≤ t < 2` | 无 | Intro | 无 |
| `2 ≤ t < 5` | `VIEW_RIGHT − SCROLL_SPEED·(t − 2)` | Intro | 第 1 版块（`local = t − 5`） |
| `5 ≤ t < 131`，`L < 3` | `500 − SCROLL_SPEED·L` | 上一版块（`k = 0` 时为 Intro） | 当前版块 `k` |
| `5 ≤ t < 131`，`L ≥ 3` | `VIEW_RIGHT − SCROLL_SPEED·(L − 3)` | 当前版块 `k` | 下一版块（`k = 20` 时为 Outro） |
| `131 ≤ t < 134` | `500 − SCROLL_SPEED·(t − 131)` | 第 21 版块（`local = t − 125`） | Outro（`local = t − 131`） |
| `t ≥ 134` | 无 | Outro | 无 |

绘制每个图层时，舞台按「逻辑坐标裁剪 → 过框轻推缩放 → `translate(dx, 0)` → `scene.renderAt(ctx, env)`」的顺序设置画布；`dx = SCROLL_SPEED × (3 − local)`（Intro/Outro 的 `dx = 0`）。裁剪发生在缩放之前，因此分隔线不随轻推镜头漂移；底层全屏绘制、顶层只画右侧，接缝不会出现缺口，跨框的视觉叠加（例如 15→16 的绿色通电轮廓）也被严格限制在右侧新画面内，不会染到左侧相邻版块。`renderAt` 的调用顺序与 `layers` 一致，并且每个图层各自 `save()` / `restore()`。

`renderPanelStill(panelSlug, local?, width = 480, height = 270)` 为 Outro 展墙生成某版块的居中定格：`local` 缺省时使用 `panel.stillLocal`，全局时间取 `panel.start + local`，`dx = 0`、姿势未平移。按 `slug + local + 尺寸` 缓存；没有 DOM 时返回 `null`。`clearPanelStillCache()` 可清空缓存。

## 5. 场景接口与坐标空间

每个 `src/scenes/<slug>.js` 具名导出 `renderAt(ctx, env)`，可选导出 `meta = { id, titleZh, titleEn, era }`。进入 `renderAt` 时，`ctx` 已完成逻辑映射、当前图层的裁剪、轻推缩放与 `translate(dx, 0)`；场景负责把当前版块画满可视逻辑画幅。`env` 的字段：

| 字段 | 含义 |
| --- | --- |
| `t`、`local` | 全局秒、当前图层相对自身版块起点的局部秒（可为负或大于 6，见 §2） |
| `dx`、`scrollDx` | 本图层舞台平移量 `SCROLL_SPEED × (3 − local)`；两者数值相同 |
| `pose` | `computePose(t)` 经 `setPoseShiftX(−dx)` 平移后的世界坐标；在舞台 ctx 中直接绘制即落在屏幕中心 |
| `screenPose` | `computePose(t)` 的未平移居中姿势（英雄在 `(500, 842)`），供屏幕固定层使用 |
| `rig` | 本图层的 rig 实例（`createRig()`，其当前姿势即 `pose`） |
| `heroWorld`、`heroScreen` | 英雄锚点的世界坐标 `(500 − dx, 842)` 与屏幕逻辑坐标 `(500, 842)` |
| `panel`、`index` | 当前 `PANELS` 条目与 0-based 下标；Intro / Outro 时为 `null` |
| `view` | 可视逻辑区 `{ left, right, width, height, centerX, groundY }` |
| `gag`、`highlight` | 默认高光窗口与当前版块的精确高光窗口（含 `start` / `peak` / `end`，局部秒） |
| `cues` | `FILM_CUES`（全局秒，含各 `local` 子对象） |
| `kind`、`slug` | 图层类型（`intro` / `panel` / `outro`）与 slug |

坐标约定与辅助函数（`src/kit/space.js`）：

- **世界层**：直接在当前 ctx 中用「版块居中时」的坐标绘制背景、路面与配角；舞台的 `translate(dx, 0)` 会让它们向左卷走。英雄用 `env.pose` 直接绘制，不要再调用 `withScreenSpace` 或额外 `translate(−dx)`。
- **屏幕固定层**：`withScreenSpace(ctx, env, (c, screenPose) => ...)` 会在内部 `translate(−dx, 0)`，撤销舞台平移；此时必须用 `env.screenPose`，不能用 `env.pose`。示波器（16）、竖屏短视频（20）整幅钉屏；聊天窗口（18）在 `local ≥ 3` 后整窗钉屏；SVG（21）的揭示窗跟随居中主角，外围坐标轴与路面仍按世界层滚动。
- **远景视差**：`withParallax(ctx, env, factor, fn)` 额外平移 `(factor − 1) × dx`，使远景在屏幕上的实际位移为 `factor × dx`，`factor` 取 0.35–0.5。远景画稿须铺满 `LOGICAL_FILL_RECT`（x∈[−1400, 2400]、y∈[−200, 1200]，可用 `fillLogical`），以免邻接绘制时露边。
- **缩放与抬升**：宋代山水（5）、清明上河图（6）与《诺斯费拉图》（15）等自带推拉或位移的场景，须围绕当前英雄世界锚点 `heroWorld = (500 − dx, 842)` 做变换（或切到屏幕层围绕 `(500, 842)` 变换），并保证 `local = 0` 与 `local = 6` 回到标准构图；背景缩放与舞台 `dx` 同拍，分界线两侧的内容才不漂移。
- **标题卡**：各版块自己绘制「中文名 + English 名 + 年代」的标题卡（`src/kit/typography.js` 的 `drawTitleCard` 可复用），在 1080p 下清晰可读，并避开主角；可读窗口为 `local ∈ [0.5, 5.5]`，两端可淡出。
- **Intro / Outro**：Intro 收到 `dx = 0`、`local = t`（过渡期可到 8 s）；Outro 收到 `dx = 0`、`local = t − 131`（预进场可为负值，动画从 `local ≥ 0` 起算）。

场景禁止使用 `Math.random`、`Date.now`、`performance.now`、`new Date` 或外部图片、视频、字体、音频素材；静态纹理/离屏缓存只能依赖固定种子与代码版本，不能依赖 `t` 或调用顺序。`src/kit` 的 `withScreenSpace` / `withParallax` / `inClip` / `fillLogical`、墨线、颗粒与排版 API 详见 [src/kit/README.md](../src/kit/README.md)。

## 6. 鹈鹕 × 自行车骨架（src/rig）

`src/rig/pose.js` 的 `computePose(t)` 每次返回全新的纯数据姿势，包含车架、曲柄、双踏板、前后轮与 16 根辐条、链条、鹈鹕头颈喙囊冠羽、双翼、尾羽、双腿与蹼足等关节和轮廓；`createRig()` 在其上维护「当前姿势」，供舞台 `computePose(t)` / `setPoseShiftX(dx)` 使用。

| 参数 | 值 | 说明 |
| --- | --- | --- |
| 轮半径 / 轮轴 | 118 / 后 325、前 675 | 轮心 y = 842 − 118，两轮始终贴地 |
| `WHEEL_OMEGA` | `SCROLL_SPEED / 118` ≈ 2.510989 rad/s | 无打滑条件 `ω = v / R`，`wheelAngle = ω·t + WHEEL_OFFSET` |
| 曲柄 | 半径 40，周期 1 s（`CRANK_OFFSET`） | 120 BPM 下两拍一圈；双踏板相差 π、平台保持水平 |
| 双腿 | 大腿 110、跗跖骨 132；踝偏移 (−9, −26) | `solveTwoBoneIK(origin, target, upper, lower, bend = 1)`，飞节位于髋—踝连线后方（画面左侧） |
| 车身起伏 | `BOB_AMPLITUDE = 1.25`、周期 1 s | 由曲柄相位驱动的微起伏，车架与髋点共用 |
| 路面 | `roadOffset = −SCROLL_SPEED·t` | 路面刻度与车轮线速度一致 |

两段 IK 是解析解：`solveTwoBoneIK` 以给定骨长和 `bend` 求中间关节（飞节）与末端，超出可达范围时夹到最近可达点并回报 `reachable`。脚掌落点与踏板接触点是同一个对象引用，因此脚不会离开踏板；`npm run validate` 会验证骨长误差、残差、落点重合、反关节方向与共享引用。

`setPoseShiftX(dx)` 调用 `shiftPosePoints(pose, dx)`：遍历姿势图中所有带有限 `x`/`y` 的点，以 `WeakSet` 对共享点去重，只平移一次；共享引用关系保持不变，角度与标量不动，`dx = 0` 为空操作，可累加，重新 `computePose(t)` 返回未平移的新姿势。舞台先调用一次 `computePose(t)` 保留为 `screenPose`，再调用一次并对第二个实例 `setPoseShiftX(−dx)` 得到 `pose`。

`src/rig/draw-pelican.js`、`draw-bike.js`、`draw-utils.js` 与 `palette.js` 导出基准绘制（`drawPelican`、`drawBike`、`drawLeg` 等）；`draw-scene.js` 的 `drawCoreScene(ctx, pose, { debug })` 是骨架预览页与 `validate` 绘制冒烟使用的基准场景。时代场景以自己的笔法重画 `pose` 的几何，不复用基准场景的成品画面。曲柄 1 s/圈与轮速 `ω = v/R` 分别由节拍与无打滑定义；牙盘 36 齿、飞轮 16 齿及链条属于造型与视觉联动，不是物理传动仿真。

## 7. 共用绘图工具包（src/kit）

`src/kit/index.js` 为唯一入口，全部为原生 ESM、无外部依赖；模块顶层不访问 DOM，可在 Node 中导入。主要模块：

| 模块 | 内容 |
| --- | --- |
| `random.js` | `seededRandom(seed)`（32 位 Weyl 序列 + Murmur 混合）、`hashSeed`、`hash2`、`noise1` 等确定性随机源 |
| `space.js` | `withScreenSpace`、`withParallax`、`inClip`、`fillLogical`、`envScrollX`、`LOGICAL_VIEW`、`LOGICAL_FILL_RECT` |
| `ink.js` | `buildInkStroke`、`traceInkPath`、`strokeInk`、`strokeDryBrush`、`fillPolygon`、`strokePolygon`、`dashedSegments` 等比宽/变宽墨线与飞白 |
| `grain.js` | 确定性颗粒、平铺颗粒画布、纸纹渐变：`drawGrain`、`makeGrainTile`、`makePaperGradient` 等 |
| `typography.js` | 系统字体栈常量、`drawTitleCard`、`drawLabel`、`drawPill` |
| `easing.js`、`color.js`、`math.js`、`canvas.js`、`texture.js` | 缓动、颜色混合、几何与画布/纹理辅助 |

所有带随机性的绘制只从显式种子取数；缓存只依赖种子与参数，与 `t` 无关。每个函数的参数、返回值与示例见 [src/kit/README.md](../src/kit/README.md)。

## 8. 音频系统（audio/）

`audio/index.js` 导出 `createAudioEngine` / `prepareAudioEngine`、`renderOfflineAudio`、`audioBufferToWav`、`parseWavHeader` 与总谱、蒸汽波相关常量。全片为 D 大调、120 BPM 的原创主题，Intro、21 个版块与 Outro 各有独立编曲；实时与离线调用同一份 `score.js` 总谱和同一组声部合成函数（`voices.js`、`plucked.js`、`percussion.js`、`synth.js`、`sfx.js`）。

**实时引擎（`engine.js`）**：

- `init()` 创建 `AudioContext`、与离线相同的总线压缩（阈值 −15 dB、knee 16、比率 2.6、attack 12 ms、release 220 ms）与补偿增益 0.75，然后分成 `speakerGain → destination` 与 `MediaStreamAudioDestinationNode` 两路；静音只改 `speakerGain`，录音流始终为原始音量。初始化还预渲染蒸汽波源素材（约 2 秒）。
- `playFrom(t)` 先暂停时钟，建立 `ctxTime = filmTime + delta` 的映射，同步调度第一个 0.75 秒窗口，然后由 90 ms 定时器在 `filmNow + 2.0 s` 以内继续滚动调度；`scheduleScore` 只创建落在窗口内的声部，`createReaper` 在检查点把即将发声的声部接上总线、把已结束的断开。
- `pause()` 用 `ctx.suspend()` 冻结当前调度；暂停后原位恢复不重建。其它定位会废弃旧 epoch、停止已创建的源并按目标时刻重建起始窗口。`getRecordingStream()` 在 `init()` 完成后返回带一条音轨的 `MediaStream`。
- 全部节拍、车铃与关键音效时刻取自 `FILM_CUES`；噪声、混响 IR 与磁带底噪来自固定种子 PRNG，不使用 `Math.random` 或时间种子。

**离线渲染（`render.js`、`wav.js`、`offline.html`）**：

`renderOfflineAudio({ duration = 143, sampleRate = 48000 })` 用 `OfflineAudioContext` 一次建立整片总谱，并以每 0.25 秒 `suspend` → 收割 → `resume` 的方式断开已结束的声部，避免数万节点参与全部渲染量子。`finalizeBuffer` 清理非有限值、加 5 ms 淡入与 80 ms 淡出，必要时整体衰减。`audioBufferToWav` 输出 16-bit PCM、交织立体声 WAV；`tools/render-audio.mjs` 驱动 `audio/offline.html` 并在 Node 侧逐样本自检，默认生成 48 kHz / 143.000 s 的 `.artifacts/audio/pelican-soundtrack.wav`。

**第 19 版块蒸汽波（`vaporwave.js`）**：先用独立 `OfflineAudioContext` 渲染 4 小节、151.2 BPM、F# 大调（比主调高 4 个半音）的原创源素材（FM 电钢琴大七/小九和弦、无品贝斯、FM 萨克斯、门限混响鼓），再以 `playbackRate = 0.7937` 同时降速降调回 120 BPM 与主调；经 4 秒长混响（湿声为主）、约 4 kHz 低通、0.5 Hz 的 9 cents `detune` 摇晃与很轻的磁带底噪。进入 0–0.8 秒由 1.0 滑到 0.7937，离开 5.5–6.0 秒滑回；`local 3.0–4.0` 截取半拍素材循环 4 次（跳针）。实时引擎复用同一 `renderVaporSource`，按 `AudioContext.sampleRate` 缓存；从版块中段定位时按 `describeVaporTape` 的速率曲线接续。

乐器、逐版块编排、响度校准与离线渲染的实测数据见 [audio/README.md](../audio/README.md)。实时与离线的差别主要在于：离线多出首尾淡变，并以 48 kHz 固定采样率渲染。

## 9. 播放器（index.html、src/player/）

`index.html` 只有 1920×1080 的 `#film-canvas` 与界面骨架；`src/player/main.js` 解析查询参数后创建控制器与界面，并把控制器挂到 `window.__PELICAN_FILM__`。控制器（`controller.js`）持有唯一的时间、播放、静音与录制状态；`clock.js` 的 `nowMs()` 取 `performance.now()`，`requestAnimationFrame` 每帧按墙钟差值推进 `t` 并调用 `renderAt(ctx, t)`。暂停、拖动、逐帧（`stepFrame`）与章节跳转都只改 `t`，画面仍由纯函数给出。

`audio.js` 是配乐适配层：首次播放或录制才动态 `import('../../audio/index.js')` 并 `init()`；就绪后调用 `playFrom(currentTime())` 从当前画面时刻对齐，暂停与定位分别转发给引擎；初始化失败时控制器继续走静音画面，录制则不含音轨。`ui.js` 绑定控制条、章节色条、键盘、录制进度与状态文案；`config.js` 负责查询参数、时间格式化与章节派生。

录制由 `startRecording()` 发起：先把 `t` 归零，等待音频就绪，取 `canvas.captureStream(60)` 的视频轨与 `audio.getRecordingStream()` 的音频轨合成 `MediaStream`，按 `RECORD_MIME_CANDIDATES` 选择 `MediaRecorder` 支持的 MIME（视频 10 Mbps、音频 192 kbps）；`ondataavailable` 累积分块，结束后合成 `Blob`、生成对象 URL 并触发下载。整片文件名 `pelican-test.webm`；用 `recordSeconds` 缩短时文件名为 `pelican-test-<时长>s.webm`。`stopRecording()` 可提前结束并保存。

`window.__PELICAN_FILM__` 提供 `ready`、`isReady`、`isPlaying`、`isRecording`、`duration`、`FPS`、`muted`、`audioState`、`error`、`getState()`、`getMoment()`、`getChapters()`、`getTime()`、`setTime(t)`（别名 `renderAt`）、`play()`、`pause()`、`togglePlay()`、`stepFrame(n)`、`reset()`、`setMuted(bool)`、`toggleMuted()`、`startRecording(options)`、`stopRecording()`、`getLastRecording()`、`retry()`、`subscribe(fn)` 与 `dispose()`。离线逐帧与 QA 工具通过它 `await ready` 后调用 `setTime(t)` 定帧。

查询参数：`t`（初始秒数，钳制在 0–143，给定后不自动播放）、`playing` / `autoplay`（就绪后自动播放）、`muted`、`capture`（隐藏装饰仅留画布，不自动播放）、`recordSeconds`（自动化缩短录制时长）；布尔参数接受 `1/true/yes/on` 等非假值。`src/preview/` 与 `rig-preview.html` 是独立的核心骨架预览页，不经过成片控制器。

## 10. 离线导出与 QA 工具链（tools/）

| 文件 | 职责 |
| --- | --- |
| `serve.mjs` | 零依赖静态服务器（默认 127.0.0.1:4173；MIME 表、防目录穿越、.git 访问限制） |
| `validate.mjs` | 纯 Node 骨架数值验收：确定性、IK、无打滑、`setPoseShiftX`、源码静态扫描与 `drawCoreScene` 绘制冒烟 |
| `capture.mjs` | 骨架预览页的无头截图与接触表（默认 `/rig-preview.html`） |
| `render-audio.mjs` | 起临时服务器 → 无头 Chrome 打开 `audio/offline.html` → CDP 取回 PCM 分块 → 写 WAV、自检并写 `render-report.json` |
| `render-video.mjs` | 逐帧取 PNG（可并行、可续跑、可分段）→ 可选的 ffmpeg 编码混流（`-4k` 时只在编码阶段上采样到 3840×2160）→ 探针校验 → `encode-report.json` / `encode-report-4k.json` |
| `export-film.mjs` | 三阶段编排：音轨 → 逐帧 → 编码，检查并复用已有产物；写 `out/export-report.json`，加 `-4k` 时写 `out/export-report-4k.json` 并输出 `out/pelican-test-4k.mp4` |
| `test-4k-export.mjs` | 4K 导出选项的纯 Node 自检：`buildEncodeArgs` 滤镜与 level、4K 开关解析、输出/报告路径、`validateProbe` 规则 |
| `qa-sheets.mjs` | 通过页面渲染 21 张代表帧、21×5 卷轴格、22×3 过框格、Outro 时刻格，生成接触表与 `qa-report.md/json`、`index.html` |
| `qa-audio.mjs` | 读取 WAV，检查 PCM 格式、时长、峰值、RMS、非静音与 22 个过框车铃频带能量，写 `audio-report.md/json` |
| `lib/` | `cdp.mjs`（启动无头 Chrome 与 DevTools 连接）、`film.mjs`（打开 `capture=1` 页面、`setTime` 定帧取图）、`ffmpeg.mjs`（查找与调用 ffmpeg/ffprobe、编码参数、探针校验）、`export-options.mjs`（4K 开关、滤镜、level、输出与报告路径的纯函数）、`frames.mjs`（帧编号与完整性扫描）、`sheets.mjs`、`wav.mjs` 等 |

**逐帧**：`render-video.mjs` 为每个 worker 启动一个无头 Chrome，打开 `index.html?capture=1&playing=0&t=0`，等待 `window.__PELICAN_FILM__.ready`，对每一帧调用 `setTime(frame / fps)`，从页面的 `getTime()` 确认已停在该时刻后取图。缺省取图方式是 `canvas.toDataURL('image/png')`，`--method screenshot` 改用 CDP 截图。帧文件为 `frame-<全局帧序号>.png`（序号补零到 6 位，`t = index / fps`）；已存在且为有效的 1920×1080 PNG 默认复用，`--force` 覆盖；帧目录写 `manifest.json`（含帧率、范围、源指纹、渲染统计）与 `render.log`。

**编码**：`lib/ffmpeg.mjs` 以 `libx264`、`-preset medium`、`-crf 16`、High profile、`yuv420p` 与 BT.709 色彩标记编码，GOP 默认 2 秒；有音轨时以 AAC 256 kbit/s、48 kHz、双声道混流，`-movflags +faststart`。1080p 使用 High@L4.2 与滤镜 `scale=out_color_matrix=bt709:out_range=tv,format=yuv420p`；`-4k` 只在编码阶段把滤镜换成 `scale=3840:2160:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p`，level 按帧率选择为 High@L5.2（fps > 30）或 High@L5.1（fps ≤ 30），输入仍是 1920×1080 的 PNG 序列。上采样不会增加原生细节，码率、体积与编码耗时随之上升。编码后 ffprobe 校验 H.264 High、与请求匹配的分辨率（1920×1080 或 3840×2160）、对应 level、`yuv420p`、帧率、色彩标记（`tv` / `bt709`，可读取时）与 AAC 双声道；任一项不通过即失败。`probeMedia` 的视频结果包含 `profile`、`level` 与色彩字段。

**编排**：`export-film.mjs` 的 `--skip-audio` / `--skip-frames` / `--skip-encode` / `--no-audio` 等阶段开关见 `--help`。逐帧阶段开始前会比较当前 `computeSourceStamp()` 与帧目录 `manifest.json` 的 `sourceStamp` 和 `fps`：不一致则全量重渲，一致则只补缺失帧；音轨阶段同样校验已有 WAV 的格式、时长与源码时间。`-4k`（`-4K` / `--4k` / `--4K`，可带 `=true|false|1|0`）只影响编码阶段与默认路径：成片默认 `out/pelican-test-4k.mp4`、报告默认 `out/export-report-4k.json`；1080p 默认仍是 `out/pelican-test-1080p.mp4` 与 `out/export-report.json`。显式 `--out` / `--report` 优先，报告默认写在成片同目录。导出与编码报告记录 `is4k`、`outputWidth`、`outputHeight`、`upscaleFilter`、`h264Profile`、`h264Level`，`paths.report` 指向报告文件。4K 的逐帧阶段与 1080p 共用同一套 1920×1080 PNG 缓存，`--skip-frames` 或指纹一致的默认续跑不会重新渲染帧。

**QA 画面**：`qa-sheets.mjs` 也通过 `capture=1` 页面取图，默认写入 `docs/qa/`：`previews/`（21 个版块代表帧）、`scroll/frames/`（每版块 local = 0.15 / 1.5 / 3.0 / 4.5 / 5.85 s 的 21×5 格）、`boundaries/frames/`（`FILM_CUES.bells` 中每个 b 的 b − 0.25、b、b + 0.25 三帧）、`outro/frames/`（展墙与发布会时刻），以及四类 `*-contact-sheet.png/.html`、`qa-report.md/json`、`qa-manifest.json` 与 `index.html`。`--part` 可分批生成，`--reuse` 按画面源指纹复用格文件。

## 11. 确定性与边界条件

- 画面路径的确定性由三层保证：`src/` 不使用 `Math.random`、`Date.now`、`performance.now`、`new Date`（`validate` 静态扫描）；场景与 `kit` 的随机量全部来自显式种子；`renderAt`、场景与姿势均不保存随 `t` 变化的状态。播放器的 `performance.now()` 只决定下一帧传入的 `t`，不进入画面函数。
- 同一 `t` 的重复渲染在同一浏览器、同一环境中应得到一致像素；不同平台的字体回退与抗锯齿可能带来字形或像素级差异，因此逐字节复现以同一机器与同一 Chrome 版本为准。
- 实时播放与实时录制按墙钟推进，受显示器刷新、机器性能与后台标签页节流影响；离线导出按固定帧序号逐帧渲染，不受此影响但耗时取决于机器。
- WebM 录制依赖 `MediaRecorder`、`canvas.captureStream()` 与 `MediaStreamAudioDestinationNode`；离线 MP4 导出不依赖它们，但编码需要含 `libx264` 与 `aac` 的 ffmpeg 构建。
- 音轨渲染受 Chrome `OfflineAudioContext` 的节点处理成本约束（约 1–3 分钟）；实时引擎的 `init()` 约 2 秒，主要花在第 19 版块源素材的预渲染。
