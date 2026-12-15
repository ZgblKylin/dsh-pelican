# 场景共用绘图工具包

`src/kit/index.js` 是唯一入口。全部模块为原生 ESM，没有外部依赖，不使用外部图片、字体或音频资产；可以在 Node 中直接导入，模块顶层不访问 DOM。所有随机量只来自显式种子，代码中不使用 `Math.random`、`Date.now`、`performance.now` 或 `new Date`。`random.js`、`math.js`、`canvas.js`、`texture.js` 的导出保持稳定。

## 舞台空间（`space.js`）

- `withScreenSpace(ctx, env, fn)`：保存状态后 `translate(-env.dx, 0)` 再调用 `fn(ctx, screenPose)`，其中 `screenPose` 即 `env.screenPose`（缺失时为 `null`）。用于屏幕固定层、钉屏界面，以及按居中姿势绘制的英雄。舞台 ctx 已执行 `translate(env.dx, 0)`，`env.pose` 是平移后的世界坐标（raw − dx），直接在舞台 ctx 下绘制即居中；只有在本回调内（已撤销 dx）才使用居中的原始姿势 `env.screenPose`，不要在这里使用 `env.pose`。返回 `fn` 的返回值。
- `withParallax(ctx, env, factor, fn)`：保存状态后 `translate((factor - 1) * env.dx, 0)` 再调用 `fn(ctx)`，远景在屏幕上的实际位移为 `factor * dx`。`factor` 取 0.35～0.5。
- `inClip(ctx, rect, fn)`：按矩形裁剪后调用 `fn(ctx)`。`rect` 支持 `{ x, y, width, height }`、`{ x, y, w, h }`、`{ left, top, right, bottom }`、`[x, y, w, h]`，可附带 `radius` 做圆角裁剪。`clip()` 后函数会调用一次 `beginPath()`，回调内绘制前仍需自行 `beginPath()`。
- `fillLogical(ctx, fill, alpha = 1)`：用纯色、渐变或图案铺满 `LOGICAL_FILL_RECT`（x∈[-1400, 2400]、y∈[-200, 1200]），满足契约下限 x∈[-600, 1600]，并让视差层可以直接复用。绘制期间重置为 `source-over`、忽略阴影，透明度为当前 `globalAlpha * alpha`。
- `envScrollX(env)`：读取 `env.dx`，缺失时回退 `env.scrollDx`。`LOGICAL_FILL_RECT`、`LOGICAL_VIEW` 为逻辑画幅常量。

```js
import { fillLogical, withScreenSpace, withParallax, inClip, makePaperGradient } from '../kit/index.js';

export function renderAt(ctx, env) {
  fillLogical(ctx, makePaperGradient(ctx));
  withParallax(ctx, env, 0.4, (c) => drawFarMountains(c, env));
  inClip(ctx, { x: 40, y: 40, width: 520, height: 260 }, (c) => {
    c.beginPath();
    // 仅在逻辑坐标 (40, 40)–(560, 300) 内绘制
  });
  withScreenSpace(ctx, env, (c, screenPose) => {
    if (!screenPose) return;
    const head = screenPose.pelican.head.center;
    c.beginPath();
    c.arc(head.x, head.y, 18, 0, Math.PI * 2);
    c.fill();
  });
}
```

## 排版（`typography.js`）

字体常量 `FONT_ZH_SERIF`、`FONT_ZH_SANS`、`FONT_EN_SERIF`、`FONT_EN_SANS`、`FONT_MONO` 只是本机字体族回退栈，不加载外部字体文件。

`drawTitleCard(ctx, options)` 绘制中文名、英文名与年代三行标题，返回布局对象 `{ x, y, align, opacity, left, right, top, bottom, width, height, zh, en, era, ornament, backdrop? }`。`zh`、`en`、`era` 各自包含 `{ text, left, top, width, height, size }`。

- 定位：`x` 为对齐锚点（`align: 'left'` 为左缘，`'center'` 为中心，`'right'` 为右缘），`y` 为中文行顶缘。默认 `x = 96`、`y = 80`。
- 内容：`titleZh`、`titleEn`、`era`。
- 样式：`ink`（主墨色）、`accent`（强调色）、`zhFont`、`enFont`、`opacity`、`ornament`、`scale`、`zhSize`/`enSize`/`eraSize`（默认 48/22/18 乘以 `scale`）、`zhWeight`/`enWeight`/`eraWeight`、`gapZh`/`gapEn`、`enInk`/`eraInk`/`ornamentColor`、`letterSpacing`、`alphaZh`/`alphaEn`/`alphaEra`。
- 装饰：`ornament` 取 `'rule'`（默认，横线加圆点）、`'double'`、`'dot'`、`'brush'`、`'none'` 或 `false`，也可传回调 `(ctx, layout) => void`。
- 衬底与阴影：`backdrop` 为 `{ color, alpha, paddingX, paddingY, radius }`；`shadowColor`、`shadowBlur`、`shadowOffsetX`、`shadowOffsetY`。
- `opacity <= 0` 时只返回布局，不发出绘制调用。

`drawLabel(ctx, text, x, y, options)` 绘制单行文字，`options` 为 `{ font, size, weight, color, stroke, strokeWidth, align, baseline, alpha, letterSpacing, maxWidth }`，返回 `{ width, height, ascent, descent, x, y }`。

`drawPill(ctx, text, x, y, options)` 绘制带底色的药丸徽标，`options` 为 `{ font, size, weight, color, bg, stroke, strokeWidth, paddingX, paddingY, radius, align, valign, alpha, letterSpacing }`；`align` 为 `'left'`/`'center'`/`'right'`，`valign` 为 `'top'`/`'middle'`/`'bottom'`，返回 `{ x, y, width, height, right, bottom, textX, textY }`。

```js
drawTitleCard(ctx, {
  titleZh: '撒哈拉岩画', titleEn: 'Tassili Rock Art', era: '约前4000',
  x: 96, y: 72, ink: '#2a2118', accent: '#a5442a', ornament: 'brush',
});
drawPill(ctx, '图一 鹈鹕骑行图（摹本）', 64, 908, { size: 18, align: 'left' });
```

## 墨线笔触（`ink.js`）

- `buildInkStroke(points, options)`：只构造几何，返回 `{ centerline, normals, widths, left, right, outline, length, closed, width, bounds }`。输入点列不会被修改。
- `traceInkPath(ctx, points, options)`：把变宽墨线的带状轮廓追加到当前路径，不调用 `beginPath()`。开放笔触随后 `fill()` 即可；闭合环形笔触需 `fill('evenodd')` 才能镂空中心。返回笔触几何。
- `strokeInk(ctx, points, options)`：绘制带种子抖动和起收笔收窄的墨线，返回笔触几何。`options`：`seed`（默认 1）、`width`/`lineWidth`（默认 4）、`color`/`fill`、`alpha`、`jitter`（法向抖动 px，默认 0.8）、`pressure`、`pressureFreq`、`pressurePhase`、`taperIn`/`taperOut`（起收笔占弦长比例，默认 0.12/0.22）、`minWidth`（笔端相对宽度，默认 0.12）、`step`（重采样最大步长）、`closed`。
- `strokeDryBrush(ctx, points, options)`：飞白干笔，在变宽笔触内按刷毛方向绘制断续墨带，缺口透出下层纸张。`options`：`seed`、`width`/`lineWidth`（默认 12）、`color`、`alpha`、`bristles`（默认 7）、`gap`（0～1，默认 0.32；0 为连续实笔）、`baseAlpha`（淡墨底比例，默认 0.14），其余同 `buildInkStroke`。仅用于开放笔触。
- `fillPolygon(ctx, points, fill, options?)` 或 `fillPolygon(ctx, points, { fill, stroke, lineWidth, alpha, smooth, rule })`：填充多边形；`fill` 可为颜色、渐变或图案，`smooth: true` 先做 Catmull-Rom 平滑。
- `strokePolygon(ctx, points, optionsOrColor, lineWidth?)`：描边多边形，`options` 为 `{ stroke, lineWidth, alpha, smooth, closed, lineJoin, lineCap }`。
- `polygonBounds(points)`：返回 `{ minX, minY, maxX, maxY, x, y, width, height, cx, cy }`。
- `dashedSegments(points, options)`：沿折线切出可见虚线段，`options` 为 `{ dash = 14, gap = 10, offset = 0, closed = false, pattern = null }`；返回 `[{ a, b, points, start, end }]`，`points` 含中间顶点与精确端点。

墨线只重采样与抖动给定折线，不会自动平滑稀疏控制点；需要圆润曲线时请先用 `sampleCatmullRom` 采样。`points` 为 1 个点时不会生成有效带状轮廓。

```js
const curve = sampleCatmullRom([{ x: 80, y: 700 }, { x: 220, y: 640 }, { x: 380, y: 720 }], 8, false);
strokeInk(ctx, curve, { seed: 11, width: 9, color: '#1c1712', jitter: 1.4 });
strokeDryBrush(ctx, curve, { seed: 12, width: 24, gap: 0.55, color: '#1c1712' });
fillPolygon(ctx, [{ x: 620, y: 500 }, { x: 760, y: 520 }, { x: 680, y: 620 }], '#3b6b5a', { stroke: '#17342a', lineWidth: 2 });
for (const seg of dashedSegments(curve, { dash: 18, gap: 10, offset: 4 })) {
  ctx.beginPath(); ctx.moveTo(seg.a.x, seg.a.y);
  for (let i = 1; i < seg.points.length; i += 1) ctx.lineTo(seg.points[i].x, seg.points[i].y);
  ctx.stroke();
}
```

## 颗粒与纸纹（`grain.js`）

- `createGrainData(seed = 1, size = 160, options)`：生成 RGBA 颗粒数据 `{ width, height, data }`；`options` 为 `{ dark, light, threshold = 0.24, strength = 1 }`。
- `makeGrainTile(seed = 1, size = 160, options)`：创建可平铺的颗粒画布（`HTMLCanvasElement` 或 `OffscreenCanvas`），同一组参数返回同一缓存对象；没有 Canvas 工厂的环境（如 Node）返回 `null`。缓存只依赖种子与选项，与时间无关。
- `drawGrain(ctx, bounds?, options?)`：叠加颗粒。`bounds` 缺省为 `LOGICAL_FILL_RECT`，也支持 `drawGrain(ctx, options)`；`options` 为 `{ seed = 1, size = 160, alpha = 0.16, composite = 'source-over', scale = 1, tile, dark, light, threshold, strength }`。浏览器使用平铺图案，无法创建图案时退回同种子的确定性散点。
- `makePaperGradient(ctx, options)`：返回纸张底色线性渐变。`options` 为 `{ x, y, width, height, light = '#fbf5e6', base = '#f0e2c4', dark = '#d9c39c', angle = 90, stops }`；`angle` 为 90 时自上而下。

```js
fillLogical(ctx, makePaperGradient(ctx, { light: '#fbf3df', base: '#f1e2c1', dark: '#d5bb8c', angle: 115 }));
drawGrain(ctx, { seed: 42, alpha: 0.18, size: 160 });
```

## 缓动与颜色（`easing.js`、`color.js`）

- `easeInOutCubic(t)`、`easeOutCubic(t)`、`easeInCubic(t)`、`easeInOutQuad(t)`、`easeInOutSine(t)`：输入先限制到 [0, 1]。
- `easeOutBack(t, overshoot = 1.70158)`：越过 1 后回落，端点精确为 0 与 1。
- `stagger(index, count, progress, options)`：把整体进度 `progress` 映射为第 `index` 项（共 `count` 项）的局部进度；`options` 为 `{ spread = 0.6, rise = 0.4, reverse = false, ease = easeOutCubic }`，结果为 [0, 1]。
- `hexAlpha(color, alpha = 1)`：支持 `#rgb`、`#rgba`、`#rrggbb`、`#rrggbbaa`、`rgb()`/`rgba()`、`hsl()`/`hsla()`；已有 alpha 与传入值相乘，无法解析时原样返回。`parseHexColor(color)` 返回 `{ r, g, b, a }` 或 `null`；`mixColor(from, to, t)` 对两个十六进制颜色做线性混合。

## 约定与自测

- 所有公开绘制函数在内部 `save()`/`restore()`，并保持调用前的样式、变换与透明度；调用方点列不会被修改。Canvas 的当前路径不受 `save`/`restore` 保护，函数返回后继续绘制前请重新 `beginPath()`。
- 线条几何与颗粒只依赖种子和输入，参数不变时重复调用得到逐字节相同的结果；不要在场景模块顶层保存随 `t` 变化的动画状态。
