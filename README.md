# 《鹈鹕测试》——人类自古以来就痴迷于画鹈鹕骑自行车

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

[在线观看](https://zgblkylin.github.io/dsh-pelican/main/)

一支约 2:23（143 秒）、1920×1080 的代码动画短片。一只白鹈鹕骑着现代自行车，沿一条贯穿全片的路，依次穿过 21 个不同时代、不同地域、不同艺术风格的版块；每过一道画框就换一种画风。全部逐帧画面均由 Canvas 2D 程序绘制，配乐全部由 Web Audio 实时合成——没有任何外部图片、视频、字体或音频素材。

- 正片时长：Intro 5s（2.5 小节）+ 21 个版块 × 6s（各 3 小节）+ Outro 12s（6 小节）= 143.0s。
- 节拍：120 BPM，1 拍 0.5s，1 小节 2s；曲柄每 2 拍转一圈；过框强拍在 5、11、17、…、125、131 秒。
- 画面：每一帧都是时间 t 的纯函数 renderAt(t)；伪随机全部来自 seededRandom(seed)，可任意拖动进度条、逐帧复现。
- 配乐：21 个时代 21 套乐器音色（手鼓骨笛、埃及竖琴、汉代编钟、琵琶、古琴箫、竹笛锣鼓、玛雅陶笛、西塔琴塔布拉、独箫、甘美兰、三味线、弦乐、木琴、默片钢琴管风琴、示波器正弦、四声道 Chiptune、MIDI 铃声、降速商场磁带、Pop Beat、合成器钢琴…），每次过框一声车铃，结尾所有乐器齐奏后只剩一声车铃。
- 交互：页面底部极简控制条（播放/暂停、进度条拖动、当前时代名称、静音），以及【录制并导出 WebM 视频】按钮（canvas.captureStream() + Web Audio 音频流 + MediaRecorder，直接录下带完整配乐与铃声的 WebM）。

## 提示词

- 参考仓库：[《67：一部藝術史》](https://github.com/Tunai-0511/meme67-art-history)
- 原始提示词：[【Opus5.5】震惊！人类已经画了6000多年的鹈鹕骑车？！](https://www.bilibili.com/opus/1261257433279365141)
- 需求细化：[震鲸瘫坐！！deepseek1214王者归来，鹈鹕顷刻炼化自行车穿越时代](https://www.bilibili.com/video/BV1riCRzEEoa)

基于第一组提示词，由 Gemini 4 Neon 合入第二组提示词，并对第二组中未提及的其他板块提示词进行细化。

主分支为基于初始提示词，人工验收并提出bug修复意见，一共四轮的结果。
[single-shot分支](https://github.com/ZgblKylin/dsh-pelican/tree/single-shot)为使用最终版提示词一轮直出的结果。

## 立即观看

无需安装依赖、无需构建，浏览器打开即可播放（推荐 Chrome / Edge 最新版）：

```bash
node tools/serve.mjs
# 然后打开终端显示的地址，默认 http://127.0.0.1:5173/
```

也可以直接双击打开 index.html（ES 模块在部分浏览器 file:// 下会被 CORS 拦截，推荐用上面的本地服务）。页面会先加载并预热 21 个时代，点击「▶ 播放」后由 Web Audio 驱动画面与声音同步播放。快捷键：空格 播放/暂停；← → 后退/快进 1 秒；M 静音；进度条可任意拖动。声音需要用户点击后才启动（浏览器自动播放策略）。

### 导出 WebM

点击右下角「● 录制并导出 WebM」。页面会从片头开始以 30fps 为目标实时捕获 1920×1080 画面（实际帧率取决于本机渲染与编码性能），并把 Web Audio 的完整输出混入视频音轨；约 143 秒后自动停止、触发浏览器下载 `pelican-test-1080p.webm`。录制期间请保持标签页在前台，不要最小化或切换（实时录制依赖 requestAnimationFrame 与 Web Audio 时钟）。需要严格 30fps 恒定帧率时请使用下方离线管线。

### 离线成片（可选进阶管线）

需要 Node 20+、Google Chrome（或 Edge）与 ffmpeg 8+；无需 npm install（工具内置零依赖 CDP 驱动，等价于 Puppeteer 逐帧截图 + ffmpeg 合成）。

```bash
node tools/render-audio.mjs            # OfflineAudioContext 离线渲染 → audio/build/pelican_audio.wav（48kHz 立体声，143.0s）
node tools/render.mjs --workers 4      # 逐帧渲染 1920×1080 JPEG 到 frames/（30fps 共 4290 帧）
node tools/make-film.mjs               # 或一键：缺失则先渲染音频/帧，再 ffmpeg 合成
node tools/make-film.mjs -4k           # 同上，但 ffmpeg 先用 lanczos 把每帧上采样到 3840×2160 再合成
# 1080p 产物：out/pelican-test-1080p.mp4（H.264 High + AAC 256k，faststart）
# 4K 产物：out/pelican-test-4k.mp4（3840×2160，H.264 High Level 5.1 + AAC 256k，faststart）
```

可调参数：`node tools/render.mjs --fps 30 --workers 4 --from 0 --to 143 --quality 0.95`；`node tools/make-film.mjs --crf 16 --workers 4 --force-audio --force-frames`。加 `-4k`（也可写 `--4k`）会在 ffmpeg 编码前对每帧应用 `scale=3840:2160:flags=lanczos`，输出单独的 `out/pelican-test-4k.mp4`，H.264 level 升为 5.1。页面右上角/逐帧渲染都支持 30/60fps 的平移与过框裁剪；离线默认 30fps。

## 质检工具

```bash
node tools/shot.mjs --scene s05_song --local 2.6 --out shots/s05_2.6.png   # 单帧预览（本地时间）
node tools/shot.mjs --t 95.0 --out shots/t95.png                           # 全片全局时间帧（含过框裁剪）
node tools/sheet.mjs --out shots/sheet_s05.png --scene s05_song --locals 0.8,2.6,3.2,4.8
node tools/sheet.mjs --out shots/transitions.png --times 10.7,11.0,11.3 --cols 3
node tools/qa-sheets.mjs                                                    # 一键生成 shots/qa 下全部接触表（21 场景、21 卷轴世界时刻表、22 过框、Intro/Outro、总览）
node tools/qa-sheets.mjs --only scroll                                      # 只生成 21 张卷轴世界五时刻表（0.15/1.5/3.0/4.5/5.85s）
node tools/test.mjs                                                        # 静态扫描 + 23 场景渲染 + 确定性 + 过框窗口 + WAV 校验
```

- `--scene intro|outro` 预览首尾；不传 `--scene` 时用 `--t` 全局秒数渲染完整成片帧（会包含 clip 过框与镜头轻推）。
- 接触表 `--tile` 默认 640px、`--cols` 默认 3，支持 `--scenes a,b,c --local 2.6` 批量。
- 所有工具输出 PNG/JPEG 到 shots/ 或 frames/（均已在 .gitignore 中忽略）。

## 时间轴与版块

| # | 版块 | 英文 | 年代 | 配乐 |
|---|---|---|---|---|
| 序 | 序幕：一本正经地胡说 | Prologue | — | 纪录片低音弦乐 |
| 01 | 撒哈拉岩画 | Saharan Rock Art | 约前 4000 年 · 塔西里 | 手鼓 · 骨笛 · 吟唱 |
| 02 | 古埃及壁画 | Ancient Egyptian Mural | 约前 1300 年 | 拨弦埃及竖琴 |
| 03 | 汉画像石拓片 | Han Stone Relief Rubbing | 约 100 年 | 汉代编钟 |
| 04 | 唐代白描 | Tang Dynasty Baimiao | 约 750 年 | 唐代琵琶 |
| 05 | 宋代青绿水墨山水 | Song Blue-and-Green Landscape | 约 1000 年 | 古琴 · 箫 |
| 06 | 清明上河图 | Along the River During the Qingming Festival | 约 1100 年 | 竹笛 · 锣鼓 |
| 07 | 玛雅抄本 | Maya Codex | 约 1200 年 | 玛雅陶笛 · 木鼓 |
| 08 | 莫卧儿细密画 | Mughal Miniature | 约 1600 年 | 西塔琴 · 塔布拉鼓 |
| 09 | 八大山人写意 | Bada Shanren Freehand Ink | 约 1690 年 | 独奏箫 |
| 10 | 爪哇皮影戏 | Wayang Kulit | 约 1800 年 | 爪哇甘美兰 |
| 11 | 日本浮世绘 | Ukiyo-e: Tōkaidō | 1830 年代 | 三味线 |
| 12 | 梵高《星月夜》 | Van Gogh: The Starry Night | 1889 年 | 弦乐琶音 · 大提琴 |
| 13 | 蒙克《呐喊》 | Munch: The Scream | 1893 年 | 弦乐震音 · 走调尖叫 |
| 14 | 包豪斯几何现代主义 | Bauhaus Geometric Modernism | 1919–1920 年代 | 木琴 · 极简爵士 |
| 15 | 《诺斯费拉图》 | Nosferatu | 1922 年 | 默片钢琴 · 管风琴 |
| 16 | 示波器矢量图 | Oscilloscope Vector | 1950 年代 | 正弦蜂鸣 · 电子管嗡声 |
| 17 | 8-bit 复古像素游戏 | 8-bit Retro Pixel Game | 1980 年代 | 四声道 Chiptune |
| 18 | 早期聊天窗口 | Early Chat Window | 2000 年代 | MIDI 铃声 · 消息提示音 |
| 19 | 蒸汽波 | Vaporwave | 2010 年代 | 降速商场磁带 · 跳针 |
| 20 | 竖屏短视频 | Vertical Short Video | 2020 年代 | Pop Beat · 点赞音 |
| 21 | 现代极简 SVG 矢量 | Modern Minimal SVG & Code | 2020 年代 · 大模型时代 | 合成器脉冲 · 钢琴 |
| 尾 | 尾声：新闻发布会 | Press Conference | 至今 | 所有年代齐奏渐弱 + 单铃 |

每个版块 3 小节：第 1 小节进场，第 2 小节是该版一本正经的小梗/高光，第 3 小节骑向下一道画框。全片是一条横向拼接的卷轴世界：21 个版块各占一个可见宽度（1777.78 逻辑 px），镜头/鹈鹕以 296.3 逻辑 px/s 匀速向右推进，版块背景、人物与标题向左滚动，鹈鹕与自行车始终固定在屏幕中心；local=3s 时版块整幅居中，边界画框每 6 秒经过屏幕中心一次（强拍过框）。特殊过框：15→16 在 95.0 强拍上，诺斯费拉图墙上的鹈鹕影子“通电”化为示波器绿色发光线条；皮影戏（10）、8-bit（17）、聊天动图（18）内部动作量化为 8–12fps 顿挫，但过框窗口自动平滑回连续 pose。

## 目录结构

- `index.html`：页面与极简控制条；`src/main/app.js`：加载、播放时钟、拖动、静音、录制交互。
- `src/beat/timeline.js`：120 BPM 节拍、21 版块元数据、22 道过框边界、CUES 音画同步点、seamAt/quantizeTime，以及卷轴世界辅助（PANEL_WIDTH、SCROLL_SPEED、panelShiftX、cameraWorldX、worldBoundaryX）。
- `src/kit/`：`rng.js`（seededRandom、hash、值噪声、fbm、缓动）；`canvas.js`（缓存画布、颜色、路径、文字、排版工具）；`ink.js`（宣纸/绢本纹理、墨线、飞白、晕染、印章等水墨共用工具包）。
- `src/rig/`：`rig.js`（白鹈鹕 + 现代自行车的参数化 2D IK 骨架、pose 数据、Path2D 轮廓与剪影）；`draw.js`（现代扁平参考绘制/校验基准）。
- `src/scenes/`：`intro.js`、`s01_sahara.js` … `s21_svg.js`、`outro.js`，共 23 个版块文件；`registry.js` 动态载入。
- `src/main/`：`stage.js`（横向卷轴世界、相邻版块 Canvas clip() 过框拼接、镜头轻推、Intro/Outro 衔接）；`transitions.js`（画框立柱、15→16 通电叠加）；`export-webm.js`（MediaRecorder 录制）。
- `audio/`：`score.js`（原创共享主旋律与各时代编配）、`instruments.js`（各时代音色合成）、`dsp.js`（混响/滤波/磁带等）、`engine.js`（实时 AudioEngine）、`offline.js`（OfflineAudioContext 全片渲染）、`offline.html`；详见 audio/README.md。
- `tools/`：`serve.mjs`（静态服务器）、`cdp.mjs`（零依赖 Chrome DevTools Protocol 驱动）、`shot.mjs`、`sheet.mjs`、`render.mjs`、`make-film.mjs`、`render-audio.mjs`、`test.mjs`。
- `docs/`：`PLAN.md`（规划）、`SCENE_GUIDE.md`（场景接口/缝接契约/验收清单）、`progress.md`（过程记录）、`summary.md`（完成总结）。

## 共享骨架与过框裁剪

同一套姿势数据 `computePose(t)` 交给所有时代重绘：曲柄每 2 拍一圈（`2π(t−5)` 秒），双腿用 2 段 IK 从髋部解到向后弯的鸟类反关节，再把脚掌精准放到踏板顶面；双翼同样用 2 段 IK 握住车把；车身与头颈随蹬踏轻微起伏，喉囊、尾羽、飞羽随风轻摆。

卷轴镜头：`renderAt(t)` 把每个版块以 `ctx.translate(dx,0)` 画成世界层，`dx = SCROLL_SPEED × (3 − local)`；同时用 `rig.setPoseShiftX(−dx)` 把 `computePose(t)` 的全部姿势点平移 −dx，使场景内用 pose 绘制的鹈鹕/自行车恰好抵消世界位移、回到屏幕中心 (500, 842) 并保持同一姿势。于是背景、配角、标题随版块向左滚动（每版 6s 滚过一个版面宽），鹈鹕始终居中蹬车；local=3s 时 dx=0，版块整幅居中。

过框：边界 T 前后，画框只是世界中的竖立柱，按世界坐标匀速左移；T 时刻边界恰好经过屏幕中心 (500)，`renderAt(t)` 用 `ctx.clip()` 以画框屏幕 X 为分界，左侧画旧版块（或 Intro）、右侧画新版块（或 Outro），两侧由同一全局 pose 的平移副本分别按各自画风重绘，在画框处无缝拼接；过框时镜头轻推约 3.8%。Intro→第 1 版块用 0.45s 的快速入框交接（Intro 铅笔鹈鹕居中接上岩画鹈鹕），第 21 版块→Outro 由展墙从右侧滑入、强拍后完成交接。进入版块 15 秒内画框也会在画框边界处切开鹈鹕（左旧右新），每次过框正好一声车铃。

局部 UI 的处理：示波器（16）与竖屏手机（20）整幅画面钉在屏幕上（像跟拍摄影机），镜头位移成为画幅的滑动窗口，由舞台分隔线裁入/裁出；聊天窗口（18）在 local<3 保留图片进入窗口的入场，local≥3 起整窗（含 GIF 与主角）固定，随后由 19 沿分隔线左移覆盖；SVG（21）以世界轴/道路/刻度滚动配合固定的编辑器与 HUD；8-bit（17）整幅滚动。每个版块均保持“鹈鹕居中、背景相对运动”。

第 4 轮：s06 再放大建筑（主楼 782–812 高、1.26–1.30×鹈鹕高、轮底误差≤1.5px=bob）、s15 连续贴地登阶 12 级 + 渐远门洞缩放 1.65× + 通电叠加严格 clip 分隔线右侧、s01–s04/s07–s11/s13/s14/s19/s12/s17 共 14 个有独立远景的版块加入 0.38–0.46× 慢速视差（宽出血、无黑边、中景/路/标题1.0×）、车轮改为 ω=v/R 无打滑（曲柄节拍不变，s12 SKY_SYNC=1 实测 0.997–0.999×同频）、s17 跳跃阴影/金币/1UP 绑定 P(pose) 实时坐标并按1.0×世界滚动。

第 3 轮复看修正（历史）：s05 近/远/近为 1:3:1（约1.2/3.6/1.2s），远景手卷上坡且额外 +100px/s，之后才推近，题注对位；s06 重建道路/拱桥与放大比例，双轮按 roadY 贴地、过桥整体俯仰（局部误差≤1.5px）；s09 尾羽三笔改为 pose.tail 几何；s10 皮影操纵杆/插座随鹈鹕平移；s12 星空旋涡按 30fps 轮辐可见速度同频（skyAng=wheelAngle×29/104，实测 8.75 vs 8.70°/帧）；s15 后半段用 stairCamera 让影子逐级登上 11 级台阶并保持垂直居中，4.95 前回收标准位；s16/s18 转场按上述滑动窗口/固定窗方式修正。详见 docs/summary.md 与 docs/progress.md。

坐标：主舞台为 1000×1000 逻辑单位 `[0,1000]²`，16:9 可见逻辑区横向扩展为 x ∈ [−388.889, 1388.889]，等比 1.08 映射到 1920×1080；横向卷轴的世界坐标以版块为单位依次拼接。

## 音频

全部由 Web Audio API 程序合成，无外部音频素材与受版权保护旋律：

- 一条原创轻快主旋律贯穿全片，120 BPM，每版 3 小节，按时代切换音色/编配与节奏；所有音色由振荡器、FM、Karplus-Strong、噪声、滤波器与反馈延迟/卷积混响等合成。
- 过框车铃：22 道边界时刻各一次清脆车铃；全片另有轻声链条律动点缀。
- 蒸汽波（19，113–119s）按需求实现“放慢的 80 年代商场磁带”：先以 OfflineAudioContext 渲染 151.2 BPM、高 4 个半音的原创 smooth jazz 素材（FM 电钢琴大七/小九和弦、无品贝斯、FM 萨克斯、门限混响鼓），再以 playbackRate 0.7937 降速降调回 120 BPM 与主调；3–5s 混响、约 4kHz 低通、0.5Hz detune LFO、轻磁带底噪；进入时磁带减速、离开时在强拍加速回原速；第 2 小节半拍素材循环 4 次跳针后接回。
- 各时代小梗音效与 CUES 对齐：埃及定格、蒙克第 2 小节弦乐走调尖叫、包豪斯拆解/吸附、示波器 97.0–98.0 旋钮扭曲与弹回、8-bit 金币与 1UP、聊天窗口抖动重拍等。
- Outro 所有年代乐器齐奏主旋律，推镜时渐弱，最后只留 142.5s 一声车铃。

## 验证与质量

已执行并记录的检查（详见 docs/summary.md）：

- IK：遍历 0–143s 的 1431 个采样时刻，无 NaN；双腿两段 IK 长度误差 0；脚掌落点始终在踏板上方；踏板关于中轴点对称；每秒周期姿势一致。参考骨架渲染 shots/rig-test.png 已人工检视并迭代 2 轮。
- 场景：23 个场景均用 tools/shot.mjs 渲染并人工查看关键帧（包含小梗时刻与过框窗口），修过构图/遮挡/时间问题后复检。
- 确定性：tools/test.mjs 抽查 12 个时刻，渲染→插帧→重渲染的 PNG SHA-1 完全一致；静态扫描无 Math.random、无 TODO/FIXME、场景/音频无时间驱动。
- 卷轴：21 个版块逐张查看 `shots/qa/scroll_<id>.png` 的本地 0.15/1.5/3.0/4.5/5.85s 五格，确认背景/人物随版块向左滚动、鹈鹕始终居中完整（含 s05 全景上坡、s06 贴地过桥、s09 尾羽、s10 杆件、s12 转速、s15 登阶、s16 固定示波器、s18 固定聊天窗、s20 竖屏、s21 SVG 揭示）；Intro→版块 1 与版块 21→Outro 的过渡逐帧查看。
- 过框：22 道边界的 T−0.3 / T / T+0.3 帧全部可渲染；新卷轴下 22 张 seam 表逐一人工查看，画框两侧同一姿势对齐（含 15→16 通电、19→20 竖屏、20→21 SVG、21→Outro 展墙）。
- 音频：离线 WAV 为 48kHz/16bit/立体声、143.0s、峰值不削波、每段非静音，分段 RMS 记录在 docs/summary.md。
- 成片：离线渲染 30fps 1920×1080 MP4 并通过 ffprobe 检查（见 docs/summary.md）。

## 版权与声明

- 本项目全部代码、画面、音乐与文本为本项目原创；只借鉴参考仓库《67：一部艺术史》的做法（共享工具包 + 每版块一文件 + 纯函数 renderAt(t) + 逐帧渲染质检），未复制其代码、影片、封面、渲染帧、音频、美术简报文字、场景构图或具体笑点，也未使用任何其素材。
- 致敬对象均为公有领域作品或历史风格（塔西里岩画、古埃及壁画、汉画像石、唐代白描、宋代山水、《清明上河图》、玛雅抄本、莫卧儿细密画、八大山人、爪哇皮影、广重东海道、梵高《星月夜》、蒙克《呐喊》、包豪斯、1922《诺斯费拉图》等）。游戏、聊天软件、短视频平台均为虚构界面与名称，不含真实商标、图标、角色、关卡或提示音。
- 无第三方库、无外部字体/图像/音频/视频素材；运行依赖本机 Chrome/Edge、Node.js 与 ffmpeg（未随仓库分发）。详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- 参考仓库：https://github.com/Tunai-0511/meme67-art-history （只读子模块 reference/meme67-art-history，仅用于阅读做法；其影片、封面、渲染帧与音频保留所有权利，本项目未接触/使用其任何媒体文件）。示词进行细化。
示词进行细化。
