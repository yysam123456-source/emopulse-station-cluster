# Koi × MoYu 素材清单（2026-11-30）

> 与 `docs/KOI-MOYU-FUSION-PLAN.md` 配套。源仓库 `YYTT20261026/moyu`，commit `e0e937c`。
> 根目录没有 `LICENSE`；按本项目决定，许可证不作为阻断。此处只记录来源、体积、尺寸和用途。

## 1. 源素材包（本地、git 忽略）

路径：`_third_party/2026-11-30/moyu/`

| 路径/类别 | 文件数 | 体积 | 说明 |
|---|---:|---:|---|
| `assets/` | 20 | 55,928,149 B | 4 张 4K 底图、音频、图集、缩略图、图标、说明 |
| `source/` | 69 | 1,031,222 B | 根级 JS/HTML/CSS/README + `native/`/`android/`/`scripts/`/`tests/` 参考 |
| `ref/` | 3 | 1,508,837 B | macOS 春/多云/雨参考截图 |
| `derived/web1080/` | 4 | 1,795,604 B | 1920×1080 WebP q80 |
| `derived/desktop/` | 4 | 6,962,405 B | 3840×2160 JPEG q≈3 |
| `derived/audio/` | 3 | 222,857 B | 48k mono Opus |
| **合计** | 103 | **67,449,074 B（约 67.45MB）** | 全量本地素材 + 衍生 |

### 1.1 四张 4K 底图

| 源文件 | 尺寸 | 原始 PNG | 网页 WebP | 桌面 JPEG |
|---|---:|---:|---:|---:|
| `assets/pond-runtime.png`（春） | 3840×2160 | 10,828,510 | 406,822 | 1,594,941 |
| `assets/pond-summer-runtime.png` | 3840×2160 | 10,981,968 | 362,504 | 1,445,153 |
| `assets/pond-autumn-runtime.png` | 3840×2160 | 14,296,722 | 645,776 | 2,514,550 |
| `assets/pond-winter-runtime.png` | 3840×2160 | 11,551,272 | 380,502 | 1,407,761 |

> 当前权威底图是 4K，不是 8K。`ARTWORK.md` 说明项目不再保留高于 4K 的底图。

### 1.2 音频

| 源文件 | 原始 WAV | 衍生 Opus | 授权 |
|---|---:|---:|---|
| `assets/audio/pond-water.wav` | 1,794,916 | 132,358 | CC0 1.0 / jackthemurray |
| `assets/audio/leaves-wind.wav` | 912,916 | 64,103 | **CC BY 4.0 / Gravity Sound** |
| `assets/audio/garden-bird.wav` | 185,264 | 26,396 | CC0 1.0 / Shyamal |
| `assets/audio-data.js`（base64 总包） | 3,857,524 | 不直接使用 | 由上述 WAV/Opus 替代 |

### 1.3 图集、缩略图、图标

| 文件 | 体积 | 用途 |
|---|---:|---|
| `assets/lotus-original.png` | 134,515 | Garden 荷花/荷叶图集 |
| `assets/drifting-flora.png` | 416,061 | Garden 漂浮花叶图集 |
| `assets/drifting-flora.json` | 10,539 | 漂浮花叶坐标 |
| `assets/pond-spring-thumb.jpg` | 31,489 | Paper 季节菜单/Garden 天气卡 |
| `assets/pond-summer-thumb.jpg` | 31,230 | 同上 |
| `assets/pond-autumn-thumb.jpg` | 35,168 | 同上 |
| `assets/pond-winter-thumb.jpg` | 28,746 | 同上 |
| `assets/app-icon.png` | 79,162 | Garden/PWA/Desk 图标 |
| `assets/pond-data.js` | 744,489 | 上游 base64 荷花/花叶；已由独立 PNG 替代 |
| `assets/pond-bed.js` | 0（不存在） | 上游生成物，不入库；桌面不使用 |

### 1.4 代码参考

- `source/app.js`：100,010 B；中文 UI/主循环；**Garden 不直接搬 UI**。
- `source/core.js`：43,267 B；鱼群模拟/性格/年龄/食量/水域边界；**搬算法**。
- `source/gl.js`：69,896 B；WebGL2 水体/焦散/折射/阴影；**搬渲染**。
- `source/scene.js`：105,370 B；生态/天气/月相/背景标注；**搬生态**。
- `source/art.js`：75,794 B；程序化鱼/龟/蝶/蟹；**搬绘制**。
- `source/audio.js`：20,264 B；录音/合成调度；**搬音频**。
- `source/native/`、`source/android/`：桌面/壁纸壳参考；P2 用。
- `source/scripts/`：构建/嵌入/移动端脚本参考；不直接复用 Koi 构建。

## 2. 入库网页包

路径：`assets/koi-moyu/`（**会进 git**）

| 子目录/文件 | 内容 | 体积 |
|---|---|---:|
| `web/` | `pond-spring/summer/autumn/winter-1920.webp` | 1,795,604 |
| `thumb/` | 4 张 320×180 JPG | 126,633 |
| `sprites/` | `lotus-original.png`、`drifting-flora.png`、`.json` | 561,115 |
| `audio/` | `pond-water.opus`、`leaves-wind.opus`、`garden-bird.opus` | 222,857 |
| `app-icon.png` | 512px 图标 | 79,162 |
| `CREDITS.md` / `README.md` | 来源/授权/说明 | 文本 |
| **合计** | | **2,785,371 B（约 2.78MB）** |

用途：
- Garden 网页首屏/季节切换；
- Paper 季节菜单缩略图；
- Garden 声音（默认静音，用户手势后播放）；
- `Koi Desk` 图标（更高分辨率 4K/512 由桌面包另取）。

## 3. 桌面包（未入库）

路径：`_third_party/2026-11-30/moyu/derived/desktop/`

- 4 张 3840×2160 JPEG，共 6,962,405 B；
- P2 的 Wallpaper Engine / Windows / macOS 桌面壳使用；
- 不进入网页首包，避免 4K 解码和体积。

## 4. 生成方法

```sh
# 网页 1080p
ffmpeg -y -i <4K.png> -vf scale=1920:1080:flags=lanczos -c:v libwebp -quality 80 <out.webp>

# 桌面 4K JPEG
ffmpeg -y -i <4K.png> -q:v 3 <out.jpg>

# 音频 Opus
ffmpeg -y -i <wav> -ac 1 -ar 48000 -c:a libopus -b:a 48k <out.opus>
```

## 5. 不入库/不搬的原因

- 4K PNG 47.66MB：如果进 git，会让 clone、构建和 LFS 都变重；只留本地源包 + 桌面 JPEG。
- `pond-data.js` / `audio-data.js` 的 base64：网页已有独立 WebP/PNG/Opus，不需要再内嵌一份。
- `pond-bed.js`：上游 `file://` 内嵌产物，仓库本来就没有；桌面用 4K JPEG，不复制 60–169MB 的 base64。
- `app.js` / `style.css` / `index.html`：不是素材，是 MoYu 的 UI 壳；Garden 重做 Koi 的 UI，避免产品变成 MoYu 换皮。

## 6. 验收

- 四张 WebP 均为 1920×1080；四张 JPEG 均为 3840×2160。
- 三张 Opus 可解码，时长与上游 WAV 一致（处理段裁剪后）。
- `assets/koi-moyu/` 总大小 ≤3MB。
- `CREDITS.md` 含 Gravity Sound 的 CC BY 4.0 署名与链接。

