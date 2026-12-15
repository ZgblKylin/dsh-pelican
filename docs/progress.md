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
## 第 5 轮：横向卷轴镜头重构（用户指正）

- 用户指正：21 个版块应横向拼接，保持鹈鹕居中的情况下版块卷轴式向左推进（镜头向右推进），而不是每版固定显示、鹈鹕与背景相对静止。
- 舞台重构：21 个版块各占可见逻辑宽 PANEL_WIDTH=1777.78 横向拼接；镜头/鹈鹕以 SCROLL_SPEED=296.3 逻辑px/s 匀速右移（6s 走完一个版面）；每个可见版块先 ctx.translate(dx,0) 绘制世界层（dx=v*(3-local)），同时 rig.setPoseShiftX(-dx) 把 computePose(t) 的所有姿势点平移 -dx，使鹈鹕/车抵消世界位移回到屏幕中心 (500,842)；相邻版块按世界边界屏幕 X 用 ctx.clip() 拼接，边界画框每 6s 经过中心（强拍）。local=3s 时 dx=0，版块整幅居中；进场(0.15s)/退场(5.85s)时相邻版块部分可见、背景滚动。
- rig.js 新增 setPoseShiftX/getPoseShiftX 与 shiftPoseInPlace（先遇到共享引用重复平移导致车架/车轮错位，改为 WeakSet 去重后正确）。timeline.js 新增 PANEL_WIDTH、SCROLL_SPEED、panelShiftX、panelLocal、cameraWorldX、worldBoundaryX。
- Intro→版块1：4.55s 起画框从左缘快速入框，Intro 新增居中铅笔鹈鹕（drawHeroOnPage，4.42s 渐显）接上岩画鹈鹕；5.0 起旧 Intro 页随卷轴在左侧退出，8.0s 后续由正常滚动。版块21→Outro：128–131s 展墙预览从右滑入；131.0–131.45s 快速 wipe 完成交接，Outro 内镜头/字幕/末拍保持原设计。
- 场景适配：多数场景按 pose 绘制即可自动居中滚动（已逐张查看 21 张 shots/qa/scroll_<id>.png）；s05_song 自镜头改为绕当前 pose 锚点 Q=(500-dx,842) 缩放（巨峰全景小鹈鹕居中）、宽景山径按世界位姿抬平、标题钉住滑入；s16_oscilloscope 将 CRT 圆屏/描迹/读数跟随主角，机身旋钮仍随世界滚动，电亮叠加保持重合；s18_chat 将 GIF 气泡置顶跟随主角，窗口/桌面/联系人/消息滚动；s20_shortvideo 将 9:16 版式钉屏跟随主角、街景多视差+两侧滚动 ticker、标题贴纸补位；s21_svg 揭示窗口/扫描线/道路刻度随 pose 居中滚动、编辑器/LAYER 面板混合锚定；s17_pixel 本身已验证卷轴正确（无需改）。
- 质检：重新生成 21 张 scroll 五时刻表（0.15/1.5/3.0/4.5/5.85）与 22 张新 seam 表（T−0.32/T/T+0.32），人工查看关键及全部修补场景；bar2 cue 表（13.6/37.3/42.6/49.3/55.6/61.6/73.6/79.6/85.6/106.8/115.6/116.6）核对小梗；node tools/test.mjs 在卷轴版下 ALL CHECKS PASSED (69 samples)；rig-check 通过。
- 成片重渲：清空旧帧，node tools/render.mjs --workers 6 --format jpg --quality 0.95 于 139.3s 渲染 4290 张真 JPEG（2.33GB，验证 FFD8/mjpeg）；node tools/make-film.mjs --crf 16 合成新 MP4（318,411,002 bytes，143.000s，H.264 1920×1080 30fps 4290 帧 + AAC 48k 立体声，bitrate≈17.8Mbps）；抽帧核对 6.5/24.5/30.5/48.5/51.5/89.15/95.0/104.0/108.5/120.5/126.5/131.0/142.5s（shots/final/scroll_*.png）。
- 浏览器重新实录滚动版 WebM 完成：70,600,805 bytes（VP9 1920×1080 + Opus 48kHz stereo，ffmpeg 解码 142.96s、约 1430 帧、mean −20.0dB/max −1.1dB）；out/pelican-test-1080p.mp4 与 out/pelican-test-1080p.webm 均为滚动版最终产物。
## 第 6 轮：按第二轮反馈修正运镜、位置与细节（用户复看）

- 用户反馈（原话要点）：宋拉远太短、未到山路上坡就切近景，应 1:3:1 并提高远景推进速度；清明上河图尺寸不匹配、要真的走在路/桥上并随路面起伏；八大山人尾巴几笔没跟模型；皮影戏操纵杆应跟鹈鹕；星月夜星空旋转像轮速两倍，应同速；诺斯费拉图后半段没上楼梯，应移动镜头+背景让鹈鹕登阶且垂直居中；示波器应整台固定、滑动窗口转场、进入后半段左侧被裁成示波器样式有问题；聊天窗口进入后应固定在窗口内，下一幕随分隔线左移覆盖。
- 决策：6 个并行子代理（fix-s05 / fix-s06 / fix-bada-wayang / fix-stars-stairs / fix-s16 / fix-s18）各自只修改对应场景文件：s05；s06；s09+s10；s12+s15；s16；s18。主代理负责验收、文档、重渲与 staging。
- 具体验收口径：s05 近/远/近≈1.2/3.6/1.2s 且远景结束前已上坡；s06 轮底贴路面/桥面、过桥有纵向起伏、尺寸/布局协调、边界仍标准位；s09 尾羽随 pose；s10 杆/插座/回响环随主角平移无长斜线；s12 星空视觉转速与轮同频（连续帧测量）；s15 后半段阶梯相对背景下移、主角标准居中，94.5 前回标准位且 94.5–95.8 通电叠加对齐；s16 整台示波器钉屏（像 s20），分隔线左侧始终 s15、右侧固定示波器，CRT 与鹈鹕中心对齐，98–101 由 s17 沿分隔线覆盖；s18 local<3 保留图片进窗口入场，local≥3 整窗固定在窗内、s19 沿分隔线左移覆盖。
### 第 6 轮完成结果（各子代理）

- fix-s05：时间表 T_OUT0=1.04/T_OUT1=1.36/T_IN0=4.64/T_IN1=4.96；过渡各半计入后 1.20 / 3.60 / 1.20s。wide 手卷扩为 2180×1280，山径 842→802→742→672→592→522 逐级抬升，额外 +100px/s 前滚（约396.3），小鹈鹕沿石坡前倾；题注 1.9–5.7s。
- fix-s06：ROAD_Y=842，拱桥横跨 x∈[-137,1029]、桥顶(446,752)隆起90；按双轮轮底用整体 rot/dy（最大12.3°、dy −76）贴地，0–6s 最大误差1.50px(=bobY)；背景桥/酒楼/行人整体放大重排（桥宽1166、行人约125–132px），标题钉屏，台词气泡按安全区排布；边界35/41处 dy=rot=0，无缝。
- fix-bada-wayang：s09 尾羽三笔改由 pose.tail 几何生成（标称姿态重建误差<0.05px），白眼朱印/竖题按 -dx 随头；s10 5 个杆插座、敲击光环、木台插座孔、cak! 落点统一 +ox=-scrollDx，杆顶用 pose 点，无长斜线。
- fix-stars-stairs：s12 改为 skyAng=wheelAngle×29/104；30fps 实测旋涡 +8.75°/帧、车轮16辐条 +8.70°/帧（改前 +31.25°/帧，3.59×）；syncRings 仍随轮。s15 增加楼梯相机 stairCamera：2.70–4.32 逐阶推进11级（camY −112→+348、camX最大4.1px/帧），cam 4.32–4.95 回收、≤2.70或≥4.95为0；m巨影 0.45–2.5 回收到3.02；影子锚点不动 (500,842)，94.7/95.0/95.3 通电叠加差≤2/255。
- fix-s16：改回整幅钉屏（scrollMode: translate(-dx,0)+setPoseShiftX(0) 后按 dx0 原构图绘制；删掉 CRT 部分钉屏/双平移）。进入 94.5–98 分隔线左侧始终是 s15，右侧为完整固定示波器（CRT/机身/鹈鹕都在原位），98.0 分隔线出左缘后整屏固定；退出 98–101 由 s17 沿分隔线左移覆盖；五时刻表、通电三帧、确定性全通过。
- fix-s18：local<3 保持原入场（与改前逐帧像素一致）；local≥3 pinned 整窗 translate(-dx) 固定（桌面/窗口/联系人/消息/GIF/标题/抖动），drawGifFrame 仍传 scrollDx 补偿 pose，GIF 在窗内原位；s19 沿分隔线左移覆盖；111.5/112.5 等14时刻表通过。
- 主代理复检：重新生成 21 张 scroll 表 + 22 张 seam 表；查看 s05/s06/s09/s10/s12/s15 新表与 seam_04/05/06/09/14/15/17/18 等；运行 node tools/test.mjs → ALL CHECKS PASSED (69 场景预览采样)，node tools/rig-check.mjs 通过。
### 第 6 轮最终产物与校验

- 重渲 4290 帧（jpg，144.0s），make-film --crf 16 → out/pelican-test-1080p.mp4 322,315,847 bytes，143.000s，H.264 1920×1080 30fps 4290 帧 + AAC 48k stereo，bit_rate≈18.03Mbps；抽帧 shots/final3/ t31.5/38.0/60.5/72.5/92.5/96.8/111.5/112.5 并查看。
- 重录 WebM：out/pelican-test-1080p.webm 67,750,842 bytes（VP9 1920×1080 + Opus 48k stereo），ffmpeg 解码 143.02s / 1359 帧，mean −20.0dB / max −1.2dB。
- node tools/test.mjs ALL CHECKS PASSED (69)；rig-check通过；README/docs/summary 已同步第 3 轮修正与最新数字；最终 git add 后提醒用户手动 commit。
