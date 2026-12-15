> **2026-12-15 卷轴镜头更新**：成片已改为横向拼接的卷轴世界。每个版块占可见逻辑宽 1777.78；舞台对每个版块先 `ctx.translate(dx,0)` 绘制整幅场景，同时调用 `rig.setPoseShiftX(-dx)` 使 `computePose(t)` 返回的姿势整体平移 -dx（鹈鹕/自行车仍回到屏幕中心 (500,842)）。`dx = 296.3 × (3 − local)`：local=3s 时 dx=0、版面整幅居中；local 0.15/1.5/4.5/5.85s 时 dx≈+844/+444/−444/−844。相邻版块按世界边界屏幕 X 用 `ctx.clip()` 拼接，边界每 6 秒经屏幕中心一次（强拍过框）。
>
> 因此旧文中“边界前后 0.45s 才裁剪”的描述已过时：现在画框是随世界匀速左移的竖立柱，进场/退场阶段相邻版块始终同时可见；`seamAt(t)` 仅保留给 UI 与 s19 的旧节奏判断，布景与角色、标题会随版块整体滚动（它们的世界坐标由舞台 translate 处理）。新增 env：`scrollDx`（=dx）、`scroll={dx,index,tau,speed}`；相邻版块进场前/退场后 `env.local` 分别钳制为 0/6，`t` 始终为全局时间。场景只需按 `pose` 坐标绘制主角，主角自动居中；对于自带整屏画框/局部裁切的场景（示波器 CRT、聊天 GIF 气泡、竖屏手机、SVG 揭示遮罩等），须用 `env.scrollDx` 让画框、裁切/揭示窗口或其内部主体跟随居中的 pose（或把该画框钉在屏幕中心），保证任意 local 下鹈鹕完整居中且背景/世界层相对滚动。

# 场景开发指南（面向场景子代理）

本项目是《鹈鹕测试》——143 秒、1920×1080 的确定性 Canvas 2D 代码动画短片。完整需求见仓库根目录 prompt.txt；本文件说明共享代码的接口、时间约定、过框裁剪契约与质检方法。开始前请通读 prompt.txt 中你负责的版块条目，以及本文件。

## 1. 时间轴与卷轴过框

- 120 BPM：1 拍 0.5s，1 小节 2s。Intro 0–5s；第 n 个版块 start = 5 + 6(n−1)，end = start + 6；Outro 131–143s。全片时长 143s。
- 横向卷轴世界（现行）：21 个版块横向拼接，每块可见宽 1777.78，镜头/鹈鹕以 296.3 px/s 匀速右移，版块世界层（背景、配角、标题）向左滚动，鹈鹕固定在屏幕中心 (500,842)。舞台用 `ctx.translate(dx)` + `rig.setPoseShiftX(-dx)` 实现，local=3s 时 dx=0 整幅居中；边界画框每 6s 经过中心（强拍过框），左右以相邻版块的同一 pose 用 `ctx.clip()` 拼接。详见文首更新说明。下方旧“±0.45s 裁剪窗”段落仅保留说明历史与 `seamAt` 的 UI 用途。
- 每个版块 3 小节（6s）：本地 local = t − start。bar1 = [0,2)，bar2 = [2,4) 是小梗/高光，bar3 = [4,6) 骑向下一道画框。
- 过框边界 T = 5、11、…、125、131（共 22 道）。每道边界前后各 0.45s 是裁剪过渡窗：舞台用 Canvas clip() 按画框屏幕 X 把画面分成左侧旧时代、右侧新时代，画框在 T 时刻正好经过屏幕中心 x = 500（鹈鹕中心）。
- **缝接契约**：在任意相邻边界窗口内，两个版块会用同一个全局 t 同时渲染：左侧旧时代在 x < seamX 显示，右侧新时代在 x > seamX 显示。为了接缝“严丝合缝”：
  1. 必须从共享骨架 computePose(t) 取姿势，并保持鹈鹕/自行车在逻辑舞台的标准位置与尺度（锚点 (500, 842)，不要改变整个主体的缩放/平移/倾斜；风格化重绘可以改变笔触、轮廓、色块、羽毛/部件造型，但关节/车轮/车把/主体位置必须与 pose 对齐）。
  2. 在版块开始（local 0）和结束（local 6）——尤其是 local ∈ [5.5,6) 与 [0,0.5)——不要做会移动或消失主体的大变形/大推拉；所有 bar2 变形（拆解、李萨如、冻结变姿、推近镜头等）必须在 local 4.4 之前完全复原到标准构图。local 0 时画面必须已经完整（不能从黑场淡入到主体缺失）。
  3. 背景要画满整个可见逻辑区：x ∈ [−388.889, 1388.889]，y ∈ [0, 1000]。中间 [0,1000]×[0,1000] 是 1000×1000 主舞台（构图核心），左右两侧是同画风的出血延伸（例如岩壁、纸纹、天空、桌面继续铺满，不要留白边/纯色边）。
  4. 禁止调用 ctx.setTransform / resetTransform / 修改 canvas 尺寸（可以画到自己的离屏 canvas 上）；使用 ctx.save()/restore() 保护状态。
- env 对象（render 第三个参数）字段：t（全局秒）、local（版块本地秒）、kind（'era'|'intro'|'outro'）、seg（版块元数据：id,n,zh,en,years,start,end）、phase（'bar1'|'bar2'|'bar3'）、progress（local/6）、beat、beatPhase、bar、barPhase、W=1777.777…、H=1000、left=−388.888…、right=1388.888…、stage {x:0,y:0,w:1000,h:1000}、cx=500、groundY=842、pulse（过框推近强度）、seam（seamAt(t) 或 null；预览时为 null）。
- 全局 CUES（从 src/beat/timeline.js 导入 CUES）：
  - egyptFreeze = 13.0（埃及本地 2.0）；songPush = 31.0（宋本地 2.0）；munchScream = 79.0（蒙克本地 2.0）；bauhausSplit = 85.0 / bauhausSnap = 86.0（包豪斯本地 2.0 / 3.0）；
  - nosferatuElectrify = 95.0（诺斯费拉图→示波器边界）；scopeKnob = 97.0 / scopeSnap = 98.0（示波器本地 2.0 / 3.0）；
  - pixelJump = 103.0 / pixelCoin = 103.5 / pixelOneUp = 104.0（像素版本地 2.0 / 2.5 / 3.0）；
  - chatShake = 110.0（聊天本地 3.0）；vaporwaveLoop = 115.0 / vaporwaveLoopEnd = 116.0（蒸汽波本地 2.0–3.0）。
  音频按这些全局时刻同步，请严格使用相同时间点。

## 2. 场景模块接口

文件位置：src/scenes/<id>.js（id 见 src/beat/timeline.js 的 ERAS；例如 s01_sahara.js）。每个文件只默认导出：
```js
export default {
  id: 's01_sahara',
  render(ctx, t, env) { /* 在逻辑坐标中画完整帧 */ },
};
```
- 只能修改你负责的场景文件（必要时可在 src/scenes/ 下新增以你版块为前缀的辅助文件，如 s12_swirl.js）；不要修改 src/kit、src/rig、src/beat、src/main、tools、index.html 等共享文件。发现共享代码 bug 或缺少功能，发消息给 lead，不要自行改共享文件。
- 不要使用外部图片/视频/音频/字体文件；只用 Canvas 2D 绘图、系统字体、Web Audio 不归你管。
- **禁止 Math.random()、Date.now()、performance.now()、new Date()**；动画是 t 的纯函数。伪随机一律 seededRandom(seed)/hash01/fbm2D 等（src/kit/rng.js）。同一 t 重复渲染必须逐像素一致。图案纹理等静态内容用 kit.getCached(key,w,h,drawFn) 缓存到离屏画布；不要在每帧重复生成大面积像素噪声（可用 128–256 小噪点 tile 缓存后平铺/叠加）。
- 性能预算：每帧 < 150ms（Chrome headless），尽量 < 80ms。大背景缓存一次；逐帧只做位移/遮罩/少量叠加。
- 字体：优先用系统已装字体，通过 kit.canvas.FONTS 里的 family 键或直接 CSS font-family 字符串。可用：serif（Georgia/宋体）、song（SimSun）、kai（STKaiti/KaiTi）、fangsong（STFangsong）、hei（Microsoft YaHei/SimHei）、latinSerif（Georgia）、latinDisplay（Palatino）、mono（Consolas）、impact、comic、script（Bickham Script/Gabriola）等（详见 src/kit/canvas.js FONTS）。标题卡中文要清晰可读：1080p 下中文字号建议 ≥ 40 逻辑单位，英文 ≥ 19，年代 ≥ 17；有足够对比（底衬/描边/色块/描金等），不能融入背景看不清。

## 3. 共享骨架 rig（src/rig/rig.js、src/rig/draw.js）

```js
import * as rig from '../rig/index.js';
import { computePose, bodyPath, headPath, wingPath, tailPath, pouchPath, upperBillPath, lowerBillPath, featherPath, featherPaths, pelicanSilhouettePaths, bikeSilhouettePaths, spokeSegments, drawReferenceRig, PALETTE } from '../rig/index.js';
const pose = computePose(t); // 或 computePose(beat.quantizeTime(t, 10))
```
- computePose(t) 是纯函数；整个主体在逻辑坐标的 (500, 842) 地面锚点上，两轮半径 94，后轮轴 (≈354,748)，前轮轴 (≈650,748)，中轴 bb (≈486,770)。曲柄每 2 拍（1 秒）一圈；双腿 2 段 IK 的“膝/踝”向后弯（鸟类反关节），脚掌落在踏板上方 6px；双翼 IK 抓握把。蹬踏带轻微起伏。
- pose 主要字段（坐标会随 bob 轻微变化）：
  - pose.bike：rearHub, frontHub, bb, wheelR, rimR, tireW, wheelAngle（无打滑：SCROLL_SPEED·(t−5)/wheelR，R=94）, crankAngle/phi, crankNear, crankFar, pedalNear, pedalFar, seatTop, postTop, headTop, headBottom, stemTop, gripNear, gripFar, tubes[{a:{x,y},b:{x,y},w,kind}]（kind: chainstay/seatstay/seattube/downtube/toptube/headtube/seatpost/stem/crankNear/crankFar）, forkPts[[x,y]…], handlebarPts[[x,y]…], saddlePath[[x,y]…], chain{topA,topB,bottomA,bottomB,phase}, chainringR, cogR, bell{x,y}。
  - pose.wheels：rear/front {hub:{x,y}, r, rimR, angle}；spokeSegments(pose,'rear'|'front',16) 返回辐条线段。
  - pose.body：center{x,y}, rx, ry, rot, outline[[x,y]…]（闭合平滑轮廓，bodyPath(pose) 直接得 Path2D）。
  - pose.tail：outline、base；tailPath(pose)。
  - pose.neck：points[{x,y,w}…]、base、end。
  - pose.head：center, rx, ry, rot, eye{x,y}, eyeR, pupilR, crown{x,y}, crownRx/Ry, silhouette[[x,y]…]（颈+头+上喙+喉囊的整体闭合轮廓，headPath(pose)）, upperBill[[x,y]…]（upperBillPath）, lowerBill（lowerBillPath）, pouch[[x,y]…]（pouchPath）, billTip{x,y}, billBase{x,y}。
  - pose.wings.near / .far：shoulder, elbow, wrist, grip, outline[[x,y]…]（翼臂轮廓，wingPath(pose,side)）, feathers[]（仅近侧 5 根飞羽：{root, tip, ctrlTop, ctrlBottom, width}，用 featherPath(f) 或自绘曲线；随蹬踏飘动）, flap。
  - pose.legs.near / .far：hip, knee（向后弯的反关节）, ankle（=knee）, foot（踏板上的落点）, web[[x,y]…]（蹼足轮廓）, heel, toe, thigh{a,b,len}, shin{a,b,len,ux,uy}。两条腿都在 pose 里，场景自行决定遮挡/笔法。
  - pose.anchors：saddle, seatPost, barNear, barFar, stem, tail, chest, neckBase, crown, billTip, eye, rearAxle, frontAxle, bb, crankTop, crankBottom。适合挂飘带、画标签、计算装饰位置。
  - pose.motion：bobX, bobY, bodyDy, headDy, headDx, headRot, cradle。pose.anchor/groundY。
- 剪影工具：pelicanSilhouettePaths(pose) 返回 Path2D 数组（身体、尾、头颈喙、双翼、飞羽、双腿），bikeSilhouettePaths(pose) 返回车轮/车架/车座/车把子路径数组；可对每个路径 fill/stroke。用于投影、拓片白描底稿、示波器轮廓等。
- drawReferenceRig(ctx, pose, {palette}) 是现代扁平参考绘制（src/rig/draw.js），仅用于造型校验或作为你自定义重绘的对照；**每个时代必须有自己完整的鹈鹕/自行车重绘代码**（不同的轮廓、色块、线条与纹理），不能简单调 drawReferenceRig 换色了事。
- 绘制顺序通常建议：背景 → 远景/中景 → 地面 → 车/鹈鹕（先远侧腿/翼，再车轮车架，再躯干头颈，再近侧腿/翼/踏板）→ 前景 → 标题卡/装饰/梗。各版可根据画风重排（如诺斯费拉图只有影子；岩画为矿物质笔触；包豪斯为几何形）。

## 4. 共享工具（src/kit/index.js）

- rng：seededRandom(seed)、hash01(a,b,c,seed)、hashString、randRange、randInt、pick、clamp、lerp、invLerp、remap、smoothstep、smootherstep、easeInOutCubic、easeOutCubic、easeOutBack、pulse(v,center,width)、window01(t,a,b,fade)、noise1D、noise2D、fbm1D、fbm2D、TAU、PI。
- canvas：getCached(key,w,h,draw)、makeCanvas、parseColor、rgba、withAlpha、mixColor、shade、linearGradient、radialGradientColor、roundRectPath、fillRoundRect、strokeRoundRect、polygonPath、fillPolygon、strokePolygon、traceSmooth(ctxOrPath2D, pts, closed, tension)、pathFromPoints、fillSmooth、strokeSmooth、blobPoints、fillBlob、strokeBlob、line、clipped、withClipRect、withTransform、glowDot、starPath、FONTS、fontStr、drawText(ctx,str,x,y,opts)、fitFontSize、measureText、drawVerticalText、drawCover、speckle、dashed。
  - drawText opts: {size, family(键或 CSS 字符串), weight, style, color, align, baseline, alpha, letterSpacing, stroke, lineWidth, shadowColor, shadowBlur, shadowOffsetX/Y, maxWidth}。
- ink（水墨共用工具包，版块 3、4、5、6、9 必须实际使用它构建纸纹与墨线/晕染）：ink.xuanPaper(ctx,x,y,w,h,opts)（宣纸/绢本纹理，缓存）、ink.inkStroke(ctx,pts,{color,width,alpha,seed,wobble,taper,dry,pressure,step,passes})、ink.feibaiStroke(ctx,pts,{color,width,alpha,seed,wobble,dry,taper,bristles})、ink.inkBlob(ctx,cx,cy,rx,ry,{color,alpha,seed,layers,soft,rot,points,wobble})、ink.inkMass、ink.inkMist、ink.inkSplatter、ink.seal(ctx,x,y,size,text,opts)、ink.inkText（竖排）、ink.inkWashPath、ink.sampleCurve。其余版块也可用其中纹理/印章工具，但 3–6、9 必须明显使用 ink 工具包。
- 时间轴：import * as beat from '../beat/timeline.js'（ERAS、CUES、BOUNDARIES、quantizeTime(t,fps) 等）。quantizeTime 在过框窗口附近自动平滑回连续时间（保证缝接姿势连续）；皮影戏、8-bit、聊天动图内部动画用 quantizeTime(t, 10) 或 12。

## 5. 各版块必须达到的要点（详见 prompt.txt 原文；这是验收清单）

统一：独立的三层背景（远景 + 中景 + 路面/底纹材质，均需自绘且有细节与层次）、专属鹈鹕/自行车重绘笔法、一个一本正经的时代小梗/高光（bar2 发声）、风格化标题卡（中文名 + 英文名 + 年代，清晰可读）；画面不能是简单色块或火柴人，不能有 TODO/占位；要像“那个时代美术的一页”。
- s01 撒哈拉岩画（约前4000，塔西里）：粗糙风化赭石岩壁、确定性颗粒/裂隙、淡褪太阳图腾、停下回头的牧人与牛群岩画、赤褐岩层路面；炭黑/红褐/赭石矿粉粗犷抖动轮廓重绘鹈鹕与粗木轮感单车，矿粉斑驳。
- s02 古埃及壁画（约前1300）：莎草纸/石灰底、红色打格底稿、莲花纹与几何彩带上下边框、神庙柱廊与金色日轮、竖排象形文字与侧身侍者、平直赭黄石阶路面；金黄/青金石蓝/赤陶/黑墨勾边，正面律（正眼侧喙、分层羽翼）与几何平面单车；王名圈象形文字框里写“鹈鹕测试”；bar2（本地 2.0 = 全局 13.0）放慢定格摆出标准古埃及侧身姿势，再恢复蹬车（local 4.4 前复原）。
- s03 汉画像石拓片（约100）：浓墨拓片黑底、石花噪点/凿痕/墨色微差、上下回纹云气边饰、阴刻飞鸟流云、中景轺车/马匹/仪仗出行队列、刀刻石质横界线路面；黑底白线金石刀味，阴刻白线+短斜细纹羽纹与辐条；车马队列中混进鹈鹕自行车。
- s04 唐代白描（约750，吴带当风）：泛古黄熟宣/绢本经纬、重檐殿宇与祥云远景、垂柳与飘飞丝绸彩带中景、游丝描坡石线路面；纯墨线白描（兰叶描+高古游丝描提按顿挫），几乎不施重彩，鹈鹕蓬松羽翼与车身绑缚的长飘带猎猎翻飞，车轮带起卷云墨韵；动态飘带由 t 纯函数驱动。
- s05 宋代青绿水墨山水（约1000，致敬《溪山行旅图》）：温润宣纸留白、顶天巨峰主山与雨点皴青绿淡墨晕染、云雾、苍松怪石、垂瀑清溪、山脚林木、淡墨皴擦青石山径；石青石绿赭石五色水墨、苍劲飞白中锋；开场巨峰压顶、鹈鹕极小几乎看不见，bar2（本地 2.0 = 31.0）镜头骤然推近才在山脚小径找到奋力爬坡的它；到 local 约 4.4 必须回到标准构图（尺度/位置与共享 pose 对齐），不能影响过框。
- s06 清明上河图（约1100）：泛黄手卷绢本、汴京瓦肆酒旗柳岸漕船远景、经典虹桥木构与熙攘市井货摊中景、界画木桥板/土路路面；工谨界画线描+浅绛花青藤黄淡彩，细笔辐条与羽毛，散点透视；鹈鹕疾驰过虹桥桥顶，路人停步回头指点。
- s07 玛雅抄本（约1200）：树皮纸纤维、折页纵折痕、朱砂红分栏框线、阶梯神庙剪影与羽蛇纹、玛雅象形方块字与历法神符、红黑几何地平带路面；玛雅蓝/朱砂红/赭黄/炭黑平涂圆润等宽黑线；大眼羽冠奇鸟图腾+几何纹单车；右侧专栏用点(1)横(5)数字**实时递增记录踏板圈数**（与 crank 圈数同步，每 1 秒 +1，按 t 计算），一本正经地记录踏板圈数。
- s08 莫卧儿细密画（约1600）：象牙白纸底外华丽金色花卉纹边框、大理石穹顶宫殿/翠柏/金箔天际、对称四分宫廷花园/喷泉/华服宾客、嵌花大理石步道；高饱和孔雀绿朱红群青+鎏金、发丝工笔线、羽毛金线、车架鎏金藤蔓；宾客按多视点透视同时从俯视/平视/侧视围观。
- s09 八大山人写意（约1690）：生宣纤维、>80% 留白、虚空远景、一角斜出几笔枯荷/怪石、飞白枯笔横扫路面；纯粹水墨焦浓淡+飞白；极简传神鹈鹕轮廓与单车骨架；鹈鹕微微侧头，翻出八大山人标志性孤傲白眼，冷漠凝视屏幕外观众（bar2 强化）。
- s10 爪哇皮影戏（约1800）：暖黄油灯白棉布幕、确定性暗角与灯影、镂空生命之树 Gunungan 远景、两侧悬垂雕花皮影配角、幕底深色木台路面；黑褐/暗金镂空牛皮剪影+细密透光雕花孔+竹制操纵杆；拉长尖喙华丽造型；内部动画 8–12fps 顿挫（用 beat.quantizeTime(t, 10) 计算 pose 与动画；过框窗口自动平滑）；操纵杆一顿一顿拨动鹈鹕与踏板，车轮卡顿。
- s11 日本浮世绘（1830s 广重东海道）：和纸纤维、木版套印微错位、题签与朱红印章、靛蓝擦印渐变天空、积雪富士山、翻卷海浪、古松驿站木屋、木刻斜雨/风线、米褐驿路；普鲁士蓝朱红鹅黄草绿平涂+粗黑墨线+木纹；鹈鹕头戴旅人斗笠（或车把挂包袱）淡定骑行。
- s12 梵高《星月夜》（1889）：深蓝夜空钴蓝/靛青漩涡、明黄星月光晕、起伏山峦与尖顶教堂村庄、暗绿火焰般柏树、蓝黄短笔触流动小路；浓铬黄/钴蓝/普鲁士蓝/象牙白，**背景与主体全部由密集短促、顺形体方向的厚涂笔触堆叠**；巨大的星云漩涡与明黄星环和自行车轮**完全同频旋转**（用 pose.wheelAngle/全局 th 驱动）；是整片最浓烈的一版。
- s13 蒙克《呐喊》（1893）：血红/焦橙/硫黄扭曲条带天空、深暗峡湾、强斜透视木桥栏杆与路人、赭褐斜桥木板；表现主义长弧扭曲笔触、暗蓝黑与炽红橙碰撞、鹈鹕/单车略流动变形、高速掠过桥面；bar2 本地 2.0（79.0）原本呐喊者变成被鹈鹕吓到双手抱头张嘴尖叫的路人；local 4.4 前恢复主体标准姿势（可保留扭曲笔触但不影响过框对齐）。
- s14 包豪斯几何现代主义（1919–1920s）：温暖米白印刷纸底（细微胶印纸纹）、红黄蓝纯色几何建筑立面与网格辅助线远景、精准黑线/同心圆弧/极简无衬线网格中景、纯黑等宽水平基线+标尺刻度路面；严格限定红黄蓝黑白；标准圆/三角/矩形重构背景、车（正圆轮+三角车架）与鹈鹕（三角长喙/半圆喉囊/圆点眼/几何色块翼）；bar2：本地 2.0（85.0）短暂拆解成标准圆/三角/矩形“形式追随功能”零件阵列，本地 3.0（86.0）强拍精准吸附拼回继续蹬车；4.4 前复原。
- s15 《诺斯费拉图》（1922 德国表现主义默片）：高反差黑白微泛青/褐老胶片底纹、确定性划痕/颗粒/圆形暗角、哥特尖拱窗与古堡石墙远景、斜升楼梯墙面/栏杆阴影中景、倾斜阴暗石阶路面；**不直接画鹈鹕本体，只在楼梯墙壁上投射拉长变形、长喙锋利的巨大黑色骑行影子**；影子缓缓往上爬行把恐怖片演成骑行现场；影子位置要围绕标准主体位置（主代理会在 95.0 前后叠加绿色通电轮廓，影子与标准 pose 大致对齐：可用 pelicanSilhouettePaths/bikeSilhouettePaths 做斜投影/拉伸，但保持中心区域 x≈300..760 可见）；不要自己画绿色（主代理负责通电叠加）。
- s16 示波器矢量图（1950s）：圆形黑底 CRT 屏幕+仪器暗边框、暗绿精密刻度网格、玻璃反光、矢量绿色波形/频率参考线/虚构旋钮标尺、微幅高频抖动发光扫描基线路面；#39FF14 单色荧光绿多层辉光、余辉、确定性扫描抖动；纯发光示波线描鹈鹕与车；bar2：97.0 一只手轮廓伸来转错旋钮，鹈鹕/单车扭成高速旋转的李萨如图形，98.0 下一拍拧回弹回原形（98.6 前基本恢复），local 4.4 前完全复原；开头 local 0–0.7s 与主代理的绿色通电轮廓叠加兼容（画面本身已是绿色示波器场景，可保持高亮线条）。
- s17 8-bit 复古像素游戏（1980s）：强制低分辨率像素网格，最近邻硬边放大（可画到 320×180 或 384×216 离屏 canvas，imageSmoothingEnabled=false 放大），严禁平滑抗锯齿，有限复古 8-bit 调色板；阶梯像素蓝天/远山/云、横版悬浮砖块/虚构金币/顶部计分 HUD、重复拼接像素草坪砖块地面；黑色描边+两阶明暗像素精灵重绘鹈鹕与单车；内部动画 8–12fps 量化（pose 用 computePose(beat.quantizeTime(t,10))；注意过框窗口内自动连续）；bar2：103.0 起跳精准越过地面深坑，103.5 吃空中金币，104.0 强拍头顶弹出复古像素 “1UP”；坑、金币、跳跃弧线需在本地时间 2.0–3.3 间发生；local 4.4 前回到正常骑行姿势与标准位。
- s18 早期聊天窗口（2000s）：千禧灰蓝斜角边框桌面+虚构即时通讯窗口（无真实商标/图标），联系人栏/白底消息区/输入框；聊天气泡内嵌复古 GIF 动图画框；动图内 256 色渐变地平线路面；低帧率 8–12fps、2D 有序抖动（Dithering）/硬边锯齿千禧网页插画笔法；窗口直接命名为虚构软件（如“嘀嘀聊天 2003”之类，需包含版块标题卡中文+英文+年代，可与窗口标题栏/海报结合）；顶部状态栏持续“对方正在输入…”；GIF 内鹈鹕骑车主体必须位于标准 pose 位置（整屏构图围绕中间画框），pose 用 computePose(beat.quantizeTime(t,10))；110.0 强拍触发经典“窗口抖动”特效（整个窗口/画面小幅随机抖动一次，约 0.4s，随后恢复；使用确定性抖动函数，不要用 Math.random）。
- s19 蒸汽波（2010s）：粉紫/品红/落日橙/荧光青渐变夜空+轻微扫描线/色差偏移、横条镂空复古大落山、紫青线框山脉、低多边形棕榈剪影/悬浮棋盘格/古典大理石胸像、无限延伸发光霓虹透视网格地面；高饱和青粉紫霓虹+金属高光+发光轮廓；超现实复古未来鹈鹕与单车；路旁严肃大理石雕像旁观；bar2 本地 2.0–3.0（115.0–116.0）配合磁带跳针产生短促循环抽帧（例如把本地 2.0–2.2 的画面/动作冻结循环 4 次或重复一小段姿态，视觉上卡顿跳针；pose 仍可用连续 t 或重复采样的 t_lag，但过框窗口必须回到连续 t/标准姿势）；4.4 前恢复正常；复古 CRT/扫描线元素。
- s20 竖屏短视频（2020s）：过框进入本版块起，画面收窄为居中 9:16 竖屏（例如中间 x≈222..778 的竖屏画面，两侧黑边/深色），叠加完全虚构的短视频 App 界面（右侧点赞/评论/分享按钮、左下角虚构话题文案、底部进度条）；竖屏内明亮清爽现代街头楼宇/行道树/城市柏油标线马路；高饱和鲜亮现代扁平矢量/微质感数字插画、跟拍感、柔光滤镜；灵动现代网红骑行鹈鹕与时尚公路车（pose 横向位置需保持在舞台中心 x≈500，可整体按竖屏构图调整背景；不要缩小/平移 pose）；点赞红心与虚构搞笑评论弹幕不断上飘；底部短视频进度条走到尽头时恰好严丝合缝骑过画框（进度 = local/6，local 6 时 100%）；两侧黑边也要有设计（可放隐约的暗色留白/边框划痕，但标题卡需要清晰可读——中文名/英文/年代可放在视频顶部/左上角）。注意与前一版块过框时，local 0 时竖屏布局立即成立（因为右侧新场景在 local 0 就按完整竖屏显示，左侧旧版块在画框左边仍是它们自己的 16:9 内容——这是允许的，过框裁剪本身就呈现这种“收窄”）。
- s21 现代极简 SVG 矢量与代码线框（2020s 大模型时代）：深色极简 IDE/代码编辑器暗色网格背景，一侧优雅逐行浮现整洁高亮 SVG 源码文本；暗青色坐标网格与刻度标尺远景；中景漂浮少量精准代码坐标标注（贝塞尔路径点、实时帧参数等）；发光青色矢量水平基准线+坐标节点路面；深色画布+发光青色贝塞尔控制点/切线手柄/线框结构，逐渐过渡为线条极其丝滑、明暗克制的现代极简矢量成稿（全片最精致答卷）；源码逐行“写出”同时鹈鹕与车在青色控制点/坐标标注环绕下被一笔一划现场写出来（可以用路径描边进度/遮罩从左到右显现，但 local 0 时主体需基本呈现以免过框断裂：可以让左半边旧版块负责接缝，右侧的新场景在画框扫过时逐步出现——但 local 0 时主体标准轮廓需存在，建议用“已写好的淡线框 + 正在被高亮描出来”的方式）；标题卡：中文名、英文名、年代清晰；源码行内容可按真实 SVG 结构写，不要求可运行；使用 Canvas 2D 画所有内容。

## 6. 截图自检流程（必须执行）
1. 运行：`node tools/shot.mjs --scene sXX_name --local 2.6 --out shots/<yourprefix>_2.6.png`（不带 --scene 时用 --t 全局秒）。会启动本地服务器 + 无头 Chrome（约 2–4 秒）。
2. 用 read_image 查看 PNG，检查：构图、标题是否清晰可读、背景三层、鹈鹕/自行车重绘质量、小梗是否在正确时间出现、动作/文字是否错误/重叠出画、pose 是否在标准位置。
3. 接触表：`node tools/sheet.mjs --out shots/<name>_sheet.png --scene sXX --locals 0.8,2.6,3.1,4.8`；也可查过框：`node tools/sheet.mjs --out shots/<name>_seam.png --times 10.7,11.0,11.3 --cols 3`（过框需要相邻版块也存在；你的版块若相邻未完成，可先看自己本地 0 与 6.0 帧对齐情况）。
4. 至少对每个场景渲染并查看 3 个时刻（local 0.8、2.6、3.2，再加关键 cue 时刻与 4.9），迭代 2 轮以上打磨视觉；最后再跑一次确认无 JS error、无缺图、无明显闪烁/抖动（同一 t 两次截图应一致）。
5. 在完工消息中按版块汇报：文件、渲染耗时/异常、关键 cue 实现位置、自检截图路径、已知瑕疵（如有）。

## 7. 参考红线
- 只借鉴“共享工具包 + 每版一场景文件 + 纯函数 + 逐帧渲染”的做法；不复制参考仓库任何代码、文字、美术简报、构图、笑点、影片/封面/音频素材。历史公有领域作品可致敬（《溪山行旅图》、八大山人、广重东海道、梵高《星月夜》、蒙克《呐喊》、《诺斯费拉图》等），但不得使用任何现代受保护角色/商标/界面；游戏、聊天、短视频 App 必须虚构品牌与界面。
- 不写 TODO、不输出占位图、不做纯色方块背景。一次把负责的版块做到成片质量。