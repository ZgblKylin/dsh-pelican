# 4K 上采样导出实测

本文件记录 4K 上采样编码在现有 1920×1080 PNG 帧缓存上的短段实测。4K 只发生在 ffmpeg 压制：输入仍是既有的 1920×1080 `frame-*.png`，滤镜为 `scale=3840:2160:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p`，源帧、逐帧流程与 1080p 成片均不改变。上采样不产生新的原生细节，码率、体积与编码耗时随之增加。

环境：Intel i9-9900K（16 逻辑线程）、32 GB 内存、Windows、Node v26.13.1、ffmpeg 8.1.2（libx264）、本机 Chrome 无关（测试不启动 Chrome）。测试时间 2026-12-16 03:23–03:27（本地）。

## 命令与结果

### 纯 Node 自检

```powershell
node tools/test-4k-export.mjs      # 4K 导出自检通过：23 / 23 项
node tools/validate.mjs            # 全部通过：62 项检查
```

`tools/test-4k-export.mjs` 校验：默认 1080p 的 `buildEncodeArgs` 含既有 BT.709 滤镜且不含 `3840`/`2160`/`lanczos`、level 为 4.2；4K@60 含 `scale=3840:2160:flags=lanczos` 与 level 5.2；4K@30 与 4K@25 为 level 5.1；4K@48/120 为 5.2；`parse4kToken` 与两个 CLI 的 `parseArgs` 识别 `-4k`/`-4K`/`--4k`/`--4K`/`--4k=true`/`--4k=1` 及 `=false`/`=0`/非法值；默认与显式输出、报告路径策略；`validateProbe` 对分辨率、level、色彩、音轨的判定。

### 真实 4K 短段：t = 30–32 s，60 fps，120 帧，含真实 WAV 音轨

```powershell
node tools/export-film.mjs -4k --skip-frames --skip-audio --fps 60 --from 30 --to 32 --out .artifacts/tmp/4k-test/export-4k-30-32.mp4 --quiet
```

| 项目 | 结果 |
| --- | --- |
| 输出 | `.artifacts/tmp/4k-test/export-4k-30-32.mp4`，14,564,973 字节（13.89 MiB） |
| 视频 | H.264 High@L5.2（ffprobe `profile=High`、`level=52`）、3840×2160、`yuv420p`、60/1 fps、120 帧、2.000 s、57.99 Mbps、`color_range=tv`、`color_space=bt709` |
| 音频 | AAC-LC、48 kHz、双声道（stereo）、约 242 kbps |
| 编码耗时 | 10,089 ms（120 帧，约 11.9 帧/秒） |
| 解码复核 | `ffmpeg -v error -i <mp4> -f null -` 退出码 0，无报错 |
| 复核 | `problems=[]`；`probeMedia().video` 含 `level: 52`、`colorRange: 'tv'`、`colorSpace: 'bt709'` |
| 报告 | `.artifacts/tmp/4k-test/export-report-4k.json`：`is4k=true`、`outputWidth=3840`、`outputHeight=2160`、`upscaleFilter`、`h264Profile='High'`、`h264Level=52`、`paths.report` 指向自身、`stages.frames.status='skipped'` |

### 4K@30 fps → High@L5.1

```powershell
node tools/render-video.mjs -4k --encode-only --fps 30 --from 30 --to 31 --frames .artifacts/frames/60fps --out .artifacts/tmp/4k-test/probe-4k-30fps.mp4 --no-audio --quiet
```

30 帧（1.000 s）编码用时 6 s，3.8 MiB，31.84 Mbps；ffprobe：`profile=High`、`level=51`、3840×2160、`yuv420p`、30/1 fps、30 帧。该命令复用 `.artifacts/frames/60fps` 中已有序号，仅用于验证 30 fps 的 level 选择。

### 4K@60 fps 更短片段（12 帧）

```powershell
node tools/render-video.mjs -4k --encode-only --fps 60 --from 30 --to 30.2 --out .artifacts/tmp/4k-test/probe-4k.mp4 --quiet
```

12 帧（0.200 s）用时 1,647 ms，1.5 MiB，61.31 Mbps；ffprobe `profile=High`、`level=52`、3840×2160、`yuv420p`、60/1 fps、12 帧；AAC 48 kHz 双声道约 251 kbps。`encode-report-4k.json` 记录 `is4k=true` 与上述字段。

### 默认 1080p 行为不变

```powershell
node tools/render-video.mjs --encode-only --fps 60 --from 30 --to 32 --out .artifacts/tmp/4k-test/probe-1080p.mp4 --quiet
```

120 帧编码用时 4 s，6.4 MiB；ffprobe：H.264 High@L4.2（`level=42`）、1920×1080、`yuv420p`、60/1 fps、120 帧、26.41 Mbps、`color_range=tv`、`color_space=bt709`；AAC 48 kHz 双声道约 242 kbps。默认输出名仍为 `out/pelican-test-1080p.mp4`，默认报告仍为 `out/export-report.json`（由自检与目录核对确认）。

### 默认路径、`--report` 与 `npm run export`

- `node tools/export-film.mjs --4k=true --skip-frames --skip-audio --fps 60 --from 30 --to 30.1 --quiet` 写出 `out/pelican-test-4k.mp4`（978,147 字节，0.100 s）与 `out/export-report-4k.json`。该短段验证产物位于 `.artifacts/tmp/4k-test/default-path/`；`out/pelican-test-1080p.mp4` 与 `out/export-report.json` 保持未改动（MD5 `33F56EF36C4023BD074919286D84BAAD` / `F0339C10FA1B1FD7FFAA8141ACE23538`）。
- `npm run export -- -4k --skip-frames --skip-audio --fps 60 --from 30 --to 30.1 --out .artifacts/tmp/4k-test/npm-4k.mp4 --report .artifacts/tmp/4k-test/npm-4k-report.json --quiet` 退出码 0；报告写入显式 `--report` 路径，`paths.video` 为显式 `--out`，H.264 High@L5.2、3840×2160、6 帧、955.2 KiB。
- `node tools/export-film.mjs -4k --skip-encode --skip-frames --skip-audio --fps 60 --from 30 --to 30.1 --out .artifacts/tmp/4k-test/skip-encode-4k.mp4 --report .artifacts/tmp/4k-test/skip-encode-4k-report.json --quiet` 退出码 0；不产生 `skip-encode-4k.mp4`，报告 `status=frames-only`、`stages.encode.status=skipped`、`is4k=true`。`node tools/render-video.mjs -4k --no-encode ...` 同样不产生 MP4。
- `node tools/export-film.mjs -4k --skip-audio --fps 60 --from 30 --to 30.1 --out .artifacts/tmp/4k-test/default-reuse.mp4 --report .artifacts/tmp/4k-test/default-reuse-report.json --quiet`：日志显示「渲染清单与画面源指纹一致……执行断点续跑」「已有有效帧 6 / 6，本次需渲染 0 帧」；报告 `stages.frames={status:'rendered', rendered:0, reused:6}`，随后仅编码 4K。

### 源 PNG 未改动

全部 8580 张 `frame-*.png` 的名称、大小、mtime 列表指纹（SHA-1）为 `596434fef555d91fe1141f70970f55b69b248337`，测试前后一致；用于编码的 `frame-001800.png` 至 `frame-001919.png`（120 张）逐文件 MD5 无变化。4K 编码只读取既有帧缓存；1080p 编码报告为 `encode-report.json`，4K 编码报告为 `encode-report-4k.json`，互不覆盖。

## 全片 4K 实测

```powershell
node tools/export-film.mjs -4k --skip-frames --skip-audio --out .artifacts/tmp/4k-test/full-film-4k/pelican-test-4k.mp4 --report .artifacts/tmp/4k-test/full-film-4k/export-report-4k.json --quiet
```

测试时间 2026-12-16 03:31–03:40（本地），复用既有 8580 张 1920×1080 PNG 与既有 WAV，不渲染、不修改源帧，也不改动 `out/pelican-test-1080p.mp4` 与 `out/export-report.json`。

| 项目 | 全片 4K 实测 |
| --- | --- |
| 输出（忽略目录内） | `.artifacts/tmp/4k-test/full-film-4k/pelican-test-4k.mp4` |
| 大小 | 998,094,402 字节（951.9 MiB） |
| 视频 | H.264 High@L5.2（`profile=High`、`level=52`）、3840×2160、`yuv420p`、60/1 fps、8580 帧、143.000 s、55.56 Mbps |
| 编码耗时 | ffmpeg 编码 8m 57s（536.8 s）；export-film 总用时 9m 22s（562.4 s） |
| 音频 | AAC-LC、48 kHz、双声道立体声、约 261 kbps、143.000 s |
| 元数据 / 解码 | `problems=[]`；全片 `ffmpeg -v error -i … -f null -` 退出码 0，解码耗时约 39 s，无错误输出 |
| 容器 | 起始 0.000 s、时长 143.000 s、平均码率 55.84 Mbps、`faststart` |
| SHA-256 | `8C850D907AC5845960826B916B74C29FDEF7FF768FF6D5A18A608E8E4C4135A8` |

全片 4K 只存在于编码阶段的 lanczos 上采样：滤镜 `scale=3840:2160:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p`，H.264 High@L5.2；源 PNG 与 1080p 成片保持原样。该全片文件保存于 `.artifacts/tmp/4k-test/full-film-4k/`；省略 `--out` / `--report` 运行 `npm run export:4k -- --skip-frames` 时默认写入 `out/pelican-test-4k.mp4` 与 `out/export-report-4k.json`。
