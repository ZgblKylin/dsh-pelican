# 《鹈鹕测试》制作规划

## 交付目标

一部 143 秒、1920×1080 的确定性 Canvas 2D 动画短片：Intro 5 秒，21 个时代版块各 6 秒，Outro 12 秒。浏览器打开即可播放、拖动、静音、录制导出 WebM；同时提供 Chrome + ffmpeg 离线逐帧渲染与 WAV 音频合成管线。

## 时间轴与卷轴世界（120 BPM，1 拍 0.5 秒，1 小节 2 秒）

- Intro：0–5 秒（2.5 小节）。
- 第 k 个版块（k = 1…21）：start = 5 + 6(k−1)，end = start + 6，共 3 小节。
- 过框强拍：5、11、17、…、125、131，共 22 道边界。
- 横向卷轴：21 个版块横向拼接，每块占一个可见逻辑宽 PANEL_WIDTH = 1777.78，镜头以 SCROLL_SPEED = 296.3 逻辑px/s 匀速向右推进（6 秒走完一个版块）。版块背景/人物/标题用 ctx.translate(dx,0) 向左滚动，dx = SCROLL_SPEED × (3 − local)；local=3s 时 dx=0，版块整幅居中。
- 鹈鹕/自行车始终位于屏幕中心 (500,842)：舞台在绘制每个版块前调用 rig.setPoseShiftX(−dx)，computePose(t) 的全部姿势点平移 −dx，正好抵消世界位移；相邻版块用同一全局 pose，因此边界经过中心时画框左右以同一身体位置由旧/新画风各自绘制，再由 Canvas clip() 按边界屏幕 X 拼接。边界每 6 秒经过屏幕中心一次（强拍过框），镜头轻微推近。
- Intro→版块1：4.55–5.0s 画框快速入框交接（Intro 铅笔鹈鹕居中，右侧岩画版块以世界位姿滑入）；5.0–8.0s 旧 Intro 页在左侧随卷轴退出。版块21→Outro：128–131s 展墙从右侧滑入，131.0s 起以 0.45s 快速 wipe 完成交接。

## 目录结构

- src/beat/timeline.js：节拍、版块元数据、边界、卷轴世界辅助（panelShiftX/cameraWorldX/worldBoundaryX）、quantizeTime。
- src/kit/：确定性随机、噪声、Canvas 与文字工具、水墨共用工具包。
- src/rig/：共享鹈鹕与自行车 2D IK 骨架、姿势数据、setPoseShiftX 卷轴平移抵消与轮廓路径。
- src/scenes/：intro.js、s01_sahara.js … s21_svg.js、outro.js，每块导出 render(ctx, t, env)。
- src/main/：横向卷轴舞台调度、Canvas clip() 过框拼接、Intro/Outro 衔接、控制条、WebM 录制。
- audio/：共享主旋律、各时代配器、实时调度与离线 WAV 合成、蒸汽波磁带规格。
- tools/：CDP 截图、接触表、卷轴 QA、离线逐帧渲染、音频导出、ffmpeg 合成与自动测试。

## 坐标与接口约定

- 所有版块在 1000×1000 逻辑舞台 [0,1000]×[0,1000] 内构图；为适配 1920×1080，可见逻辑区横向扩展为 x ∈ [−388.889, 1388.889]、y ∈ [0,1000]（等比缩放 1.08）。两侧是同一画风的出血延伸。
- 鹈鹕与自行车由 rig.computePose(t) 给出，标准锚点 (500,842)。卷轴模式下舞台用 setPoseShiftX(−dx) 平移姿势；场景只按 pose 坐标绘制即可保持主角居中。
- 场景签名：export default { id, render(ctx, t, env) }；t 为全片时间（秒），env.scrollDx 为当前版块屏幕横向偏移（屏幕x = 场景本地x + dx），env.scroll={dx,index,tau,speed}；相邻版块进场前/退场后 env.local 钳制为 0/6。
- 禁止 Math.random()、当前时间与外部图片/音频素材；随机必须来自 seededRandom(seed) 或哈希函数。

## 质量门禁

1. 静态扫描：Math.random 零命中（测试脚本自身除外）。
2. 确定性：同一 t 重复渲染像素一致。
3. 结构：所有版块导出合法、可被 renderAt(t) 调度；全片 0…143 秒无异常。
4. 画面：每个版块卷轴世界下本地 0.15/1.5/3.0/4.5/5.85s 五时刻表检查（背景滚动、主角居中完整）、22 过框表、Intro/Outro 表、成片抽帧。
5. 音频：离线 WAV 时长 143.0 秒，各版块非静音且音色有差异，过框铃铛与画面同步，结尾只余车铃。
6. 产物：页面可交互，WebM 录制按钮可用；离线 MP4 通过 ffprobe 检查 1920×1080、30fps、含音轨。

## 任务分工

- 主代理：基础工具包、骨架、卷轴舞台、页面与导出、Intro、Outro、特殊转场、整合与质检。
- 音频子代理：audio/** 与音频导出工具。
- 场景子代理：按分组的 src/scenes/sXX_*.js，每组独立文件互不重叠；卷轴返修由 scroll-b/ scroll-f/ scroll-g 子代理完成 s05、s16/s18、s20/s21。
