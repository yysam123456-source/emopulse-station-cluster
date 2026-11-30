# Koi × MoYu 素材来源与授权记录

> 2026-11-30。此文件随 `assets/koi-moyu/` 一起发布，保留来源与音频署名。

## 1. 上游

- 项目：`https://github.com/YYTT20261026/moyu`
- 拉取 commit：`e0e937c`
- 仓库根目录没有 `LICENSE`；GitHub API 的 `license` 为 `null`。
- 本项目按“无 LICENSE 不作为阻断”的产品决定使用其素材；此记录只说明事实，不在产品中宣称存在开源许可证。

## 2. 四季池塘插画

- 来源：`assets/pond-runtime.png`、`pond-summer-runtime.png`、`pond-autumn-runtime.png`、`pond-winter-runtime.png`
- 原始尺寸：3840×2160；上游 `ARTWORK.md` 说明底图由用户提供，项目不再保留高于 4K 的版本。
- 本仓库衍生：
  - `assets/koi-moyu/web/*-1920.webp`：1920×1080，WebP q80，用于 Garden 网页；
  - `_third_party/2026-11-30/moyu/derived/desktop/*-3840.jpg`：3840×2160，JPEG q≈3，用于 `Koi Desk` / Wallpaper Engine。
- 原始 4K PNG 留在 `_third_party/2026-11-30/moyu/assets/`，不进入网页构建。

## 3. 自然录音

| 文件 | 原录音/作者 | 授权 | 本项目处理 |
|---|---|---|---|
| `pond-water.opus` | [Soft stream flowing water](https://commons.wikimedia.org/wiki/File:433589_jackthemurray_stream-river-water-up-close.wav)，jackthemurray | CC0 1.0 | 原录音 8–29 秒，95 Hz–3.2 kHz 柔和滤波；22050 Hz/16-bit WAV 转 48k mono Opus |
| `leaves-wind.opus` | [Leaves in the wind](https://commons.wikimedia.org/wiki/File:Leaves_in_the_wind_(Gravity_Sound).wav)，Gravity Sound | **CC BY 4.0** | 原录音 1–12 秒，180 Hz–5.5 kHz 柔和滤波、循环；转 48k mono Opus |
| `garden-bird.opus` | [Phylloscopus and tailorbird calls, Thiruvannamalai](https://commons.wikimedia.org/wiki/File:20191014_102654_phylloscopus_thiru.ogg)，Shyamal | CC0 1.0 | 原录音 2–6.2 秒，850 Hz–7.6 kHz 柔和滤波、淡入淡出；转 48k mono Opus |

**必须保留**：Gravity Sound 的署名、来源、CC BY 4.0 链接及处理说明。音频授权独立于仓库代码。

## 4. 其他素材

- `sprites/lotus-original.png`：上游从原画裁出的荷花/荷叶透明图集。
- `sprites/drifting-flora.png` + `.json`：上游从四季原画提取的漂浮花叶图集与坐标。
- `thumb/*.jpg`：上游 320×180 季节缩略图。
- `app-icon.png`：上游应用图标。
- 锦鲤、乌龟、螃蟹、蝴蝶、蜻蜓等没有独立 PNG 贴图；上游由 `art.js` 程序绘制。Garden 复用其绘制算法，不复制“鱼贴图”。

## 5. 衍生文件生成

- 网页底图：`ffmpeg -i <4K PNG> -vf scale=1920:1080:flags=lanczos -c:v libwebp -quality 80 <out.webp>`
- 桌面底图：`ffmpeg -i <4K PNG> -q:v 3 <out.jpg>`
- 音频：`ffmpeg -i <wav> -ac 1 -ar 48000 -c:a libopus -b:a 48k <out.opus>`

## 6. 使用边界

- `assets/koi-moyu/` 是本仓库的网页衍生包，随项目代码发布。
- 4K 原始 PNG 与 4K JPEG 只用于本地/桌面构建；是否随桌面安装包分发，由 P2 的发布决定。
- 不在产品文案中把 MoYu 称为“本项目的开源依赖”；只写“素材/算法来源”。

