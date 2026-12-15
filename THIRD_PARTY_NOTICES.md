# 第三方声明与版权说明

本项目《鹈鹕测试》的全部源代码、画面、配乐与文本均为原创实现。仓库不包含任何第三方代码、库、图像、视频、字体文件或音频采样。

## 参考仓库（仅借鉴做法）

- Tunai-0511/meme67-art-history — 作为只读 git submodule 位于 reference/meme67-art-history。
- 开工前按要求通读了其 README.md、README_SHARE.md、LICENSE、LICENSE-MEDIA.md、NOTICE.md。
- 借鉴的做法：共用绘图工具包 + 节拍模块；每个版块一个场景文件，画面是纯函数 renderAt(t)；主调度切换；逐帧渲染 + 截图/接触表质检。
- 未复制：其任何代码片段、美术简报文字、场景构图、具体笑点、配音取样、影片、封面、渲染帧、音频素材。因此本项目不包含其 MIT 代码，也不受其媒体“保留所有权利”条款约束；其原始许可与媒体声明仍保留在只读子模块中。
- 呈现方式差异：本项目使用一条连续的路 + 竖直画框 + Canvas clip() 左右裁剪转场，不使用其百叶窗转场、年份计数器或博物馆标签卡。

## 运行环境与工具（未随仓库分发）

- Google Chrome / Microsoft Edge：页面渲染、Web Audio、MediaRecorder 与离线逐帧渲染的宿主；通过 Chrome DevTools Protocol（Node 内置 WebSocket / fetch，自行实现 tools/cdp.mjs）驱动，不依赖 Puppeteer。
- Node.js 20+：静态服务器、截图/接触表/逐帧渲染/测试/成片脚本。项目无 npm 依赖。
- ffmpeg：离线合成 MP4 时由本机调用，未随仓库分发。
- 系统字体：页面使用本机已安装字体进行 Canvas 排版（SimSun、STKaiti、STFangsong、Microsoft YaHei、Georgia、Times New Roman、Palatino、Consolas 等），不打包字体文件；无字体时按 CSS 回退到通用 serif/sans-serif。
- 浏览器原生 Web Audio API（OscillatorNode、BiquadFilterNode、ConvolverNode、DynamicsCompressorNode、OfflineAudioContext、MediaStreamAudioDestinationNode 等）、Canvas 2D API、MediaRecorder/MediaStream API。

## 致敬与公有领域

- 历史作品与风格：塔西里岩画（史前）、古埃及壁画（约前 1300）、汉画像石拓片（约 100）、唐代吴道子风格白描（约 750）、宋代青绿山水与《溪山行旅图》（约 1000）、张择端《清明上河图》（约 1100）、玛雅抄本（约 1200）、莫卧儿细密画（约 1600）、八大山人写意（约 1690）、爪哇皮影 Wayang Kulit（约 1800）、歌川广重东海道浮世绘（1830s）、梵高《星月夜》（1889）、蒙克《呐喊》（1893）、包豪斯（1919–1920s）、德国表现主义默片《诺斯费拉图》（1922）。以上历史作品均已进入公有领域；本项目为原创程序化重绘与致敬，未使用任何翻拍或扫描素材。
- 示波器矢量图、8-bit 像素游戏、千禧聊天窗口、蒸汽波、竖屏短视频、极简 SVG/IDE 等均为原创通用风格化表现；其中聊天软件、短视频 App、游戏界面、媒体麦克风等均为虚构名称与虚构界面，不包含任何真实公司、媒体、游戏、软件的图标、商标、吉祥物、角色、关卡或提示音。
- 配乐为原创旋律与原创编配，不引用任何现成歌曲、专辑封面或受版权保护的录音；全部由 Web Audio 代码合成。
- 历史常识与玩笑仅针对风格本身，不含真实人物、机构或品牌的诽谤/影射。

## 许可

- 本项目原创源代码与生成的画面/音频：由仓库持有人自行决定许可与发布方式；仓库当前未附加第三方限制。
- 参考仓库的代码（MIT, Copyright (c) 2026 Tunai-0511）与媒体（All rights reserved）继续分别适用其 LICENSE 与 LICENSE-MEDIA.md；只读子模块中完整保留其声明。
