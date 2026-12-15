# 进度记录

## 2026-12-15 第 1 轮：启动与规划

- 输入：prompt.txt 全文、参考仓库 README/README_SHARE/LICENSE/LICENSE-MEDIA/NOTICE 与目录结构。
- 决策：只借鉴“共享工具包 + 每版块一文件 + 纯函数 renderAt(t) + 逐帧渲染质检”的做法；全部代码、构图、笑点、音乐均自行设计。
- 环境：Node v26.13.1、Chrome、ffmpeg 8.1.2；pnpm 不可用，使用 npm/原生 Node。
- 时间轴：Intro 0–5，era k = 5+6(k−1)，Outro 131–143；过框窗 ±0.45s，屏幕中心 x=500。
- 待办：基础工具包与骨架 → 音频/场景并行 → Intro/Outro → 整合 → 全片质检。
## 第 2 轮：共享基础与任务并行

- 基础设施：src/beat/timeline.js（完整 21 ERAS、22 BOUNDARIES、CUES、quantizeTime、seamAt）；src/kit（rng、canvas、ink 水墨包）；src/rig（computePose IK、轮廓 Path2D、参考绘制）；src/main（stage clip 过框、transitions 画框与 15→16 通电、app、export-webm）；index.html。
- 校验：tools/rig-check.mjs 遍历 0–143s 的 1431 个时刻：无 NaN，双腿两段 IK 长度误差 0，脚掌落点与踏板顶面对齐，曲柄两踏板关于中轴点对称，t=5 与 t=11 姿势周期一致。参考绘制截图 shots/rig-test.png 已人工查看并迭代（放大躯干、重做翼与飞羽、修复轮廓数组）。
- 工具：tools/serve.mjs、cdp.mjs、shot.mjs、sheet.mjs、render.mjs、make-film.mjs、test.mjs。已用 intro 截图验证 shot。
- 任务并行：Team 任务板 task-1 audio（子代理 audio）；task-2…task-8 对应 scenes-a…scenes-g 七组场景子代理，各负责 3 个版块；全部已领取/分配。
- Intro（src/scenes/intro.js）：完成纸张题页、页眉页脚、铅笔素描（共享 rig 重绘 + 排线）、图注“图一 鹈鹕骑行图（摹本）”与朱印、两条字幕（0.55s / 2.0s 淡入）、出处小字；查看 shots/intro_1.2.png、intro_3.0.png。
- Outro（src/scenes/outro.js）：完成 6×4 展墙布局（90% 宽，22 格）、21 个时代定格格缓存、第 22 格空席位（高背椅、6 支无标麦克风、席卡“鹈鹕（本人）”、水杯/纸张）、推镜（134.0→137.0）、5 次强拍闪光（135.0–137.0）、两条字幕、末拍鹈鹕从席位后掠过（142.15–142.8）与定格；初版 shots/outro_1.0.png、outro_6.8.png 已看（待全部场景完成后重渲染）。
- 下一步：等待场景/音频子代理产出；联调实时播放与 WebM；全片接触表与过框质检；离线 MP4。
## 第 3 轮：并行交付、联调与质检

- 场景：7 组子代理全部交付 21 个版块（文件与截图见 shots/scenes-*、shots/qa/*）。主代理生成并人工检视：overview.png（21 版块 2.7s 总览）、scene_<id>.png ×21（0.8/2.6/3.2/5.0）、seam_00…seam_21.png（22 过框 T±0.32）、intro.png、outro.png。
- 修复记录：s06/s04/s05 的 ctx.save/restore 泄漏（导致 41s 右侧黑屏）；s05 开场 0–0.44s 改标准构图、0.44–1.06 拉远巨峰全景、2.0–2.45 推近；s02 将 setLineDash 改为显式短实线以消除 Skia 虚线抗锯齿非确定性；tools/cdp.mjs 默认加 --disable-gpu/--disable-accelerated-2d-canvas；tools/test.mjs 增加 save/restore 净深度检查。
- 音频：audio 子代理交付 score/arrange/instruments/vaporwave/dsp/graph/engine/offline/verify 与 tools/render-audio.mjs；优化离线播放图调度后，WAV（48kHz/16bit/立体声/143.000s）于 11:14:45 生成且 audio/verify.mjs 全部校验通过（22/22 过框跃升、Outro 渐弱、末铃 142.5s、19/21 质心互异）。
- 实时联调：浏览器加载 23 场景并预热 Outro 展墙；播放由 AudioContext 时钟驱动；实测点击播放后 0.5s 内进入 playing（prepare 约 3.5s 首次合成）；WebM 录制全片实测成功（VP9 1920×1080 + Opus 48k 立体声，80,938,458 bytes，ffmpeg 解码 142.86s，mean -20.0dB，max -1.4dB），保存 out/pelican-test-1080p.webm。修复了 recordWebM 等待片尾超过钳制时钟导致挂起的问题。
- 自动质检：node tools/test.mjs 输出 ALL CHECKS PASSED (69 个场景预览采样)：静态扫描 49 文件、无 Math.random/TODO/时间驱动、23 场景×3 时刻渲染无异常/非空白、12 个时刻确定性哈希一致、save/restore 净 0、22 过框窗口可渲染、WAV 规格与每段 RMS 通过；各版块 warm 1–7ms。
- 离线成片：启动 node tools/render.mjs --workers 6（4290 帧 @30fps, 1920×1080 JPEG 0.95），随后 make-film 合成 H.264/AAC MP4。
## 第 4 轮：最终质检与成片

- s15 入口影子返修完成并合帧复检（89.0 左右对齐），重渲染 t=88.5–95.7 共 216 帧（覆盖 s15 与 89/95 两道过框），并更新 shots/qa/seam_14、seam_15。
- 离线逐帧：node tools/render.mjs --workers 6 于 279.9s 渲染 4290 帧；发现并修复 render.mjs 的 image/jpg MIME 笔误（改为 image/jpeg 并断言），现有帧实为无损 PNG，已改名为 frame_*.png 并由 tools/make-film.mjs（新增 png 序列复用）合成最终 MP4：out/pelican-test-1080p.mp4（229,133,895 bytes，143.000s，H.264 1920×1080 30fps 4290 帧 + AAC 48k 立体声）。
- 完整 UI 实测：浏览器实时播放并点击「录制并导出 WebM」录完整片，得到 out/pelican-test-1080p.webm（80,938,458 bytes，VP9+Opus，142.86s，mean −20.0dB/max −1.4dB）。
- 最终 node tools/test.mjs：ALL CHECKS PASSED (69 个场景预览采样)；node tools/rig-check.mjs 通过；docs/summary.md 记录完成情况、验证数据、修复与限制。
- 交付前 git add 暂存源代码与文档（未 git commit，留给用户签名提交）。
