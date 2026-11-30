# Koi One Pond 实施记录

> 2026-11-30 · 交付版
> 方案依据：`docs/KOI-MOYU-ONE-HTML-EVAL.md`、`docs/KOI-MOYU-FUSION-PLAN.md`。
> 口径：一个 HTML、一个 URL、两个 canvas、同一时刻只有一个渲染器；桌面端暂不做。

---

## 0. 最终形态

`/koi` 现在是一个可独立打开的单文件：

- **Paper Room**：保留原有 ink / watercolour / real 三画法、11 尾水墨鱼、MENU 控制、40 秒 Keep。
- **Garden Room**：MoYu 四季底图 + raw WebGL2 水体，24–60 尾锦鲤、7 种花色、命名/手绘/放生、九粒投喂、食量榜、天气、月相、环境音、河灯。
- **One Cast**：抛竿 → 等待 → 咬钩 → 收线 → Keep / Release；没有倒计时、没有失败、没有体力/货币。
- **Pond Album / Firsts**：记录推门、抛竿、留下、放生、雪、夜、手绘、河灯、导入、迁移和四季初见。
- **`pond.json`**：导出/导入同一份 `PondSave`，旧 `bichi-pond-v1` / `xitan-pond-v1` / `bitan-pond-v1` 自动迁移。
- **零外部请求**：Paper/Garden 代码、四张 1080p 四季图、缩略图、荷花/漂浮物、三段 Opus 音频全部内联。

当前产物：

- `dist/koi/index.html`：**4,487,158 B**（构建自 `paper-ink + koi-pond`，低于 6MB 目标）。
- `dist/koi/` 下只有 `index.html`，没有 `garden/index.html`；`?room=garden` 只是同一文件的首屏状态。

---

## 1. 为什么是双 canvas

现有 `shared/stage/stage.ts` 的 `validateParts()` 用 `E_MULTI_GL` 禁止第二个 GL 通道；Paper 的 zz85 Three 与 Garden 的 MoYu raw WebGL2 各自需要独立上下文。硬合并需要重写其中一套 renderer，预计多 8–12 天，并直接威胁 Paper 的 12ms 预算与 Garden 的 30fps。

因此：

- Paper 继续用 `#stage` + `#gl`；
- Garden 用独立的 `#garden` WebGL2 canvas；
- 房间切换时 `paper` 的 stage 与 Garden 的 rAF 只有一个在跑；
- 回 Paper 时显式 `setRenderScale(1)` + 关闭 autoScale，避免 Garden 暂停期间墙钟跳变把水墨掉到 0.55。

这不是“两个 app 并排”，是一个 HTML 里的两个房间。

---

## 2. 代码落点

| 文件 | 作用 |
|---|---|
| `sites/koi/attach.ts` | Paper 房间：四季、雪、命名鱼、房间切换、40s Keep、菜单接线 |
| `sites/koi/garden.ts` | Garden 房间：MoYu runtime 适配、24–60 尾池、One Cast、鱼面板、Album、天气/四季/夜、手绘、导出导入、音频 |
| `sites/koi/pond-save.ts` | 唯一存档 `koi-pond-v1`、旧键迁移、`pond.json`、Firsts |
| `sites/koi/garden-ui.html` | Garden 的静态空容器：`#garden`、dock、panel、cast layer、两个 dialog |
| `sites/koi/garden-ui.css` | Garden / Paper 季节条 / Paper 雪 / 移动端 bottom sheet |
| `shared/parts/koi-pond/index.ts` | Paper 的新增 `season`、`cue('season:...')`、dispose |
| `shared/parts/koi-pond/modules/surface-ecology.ts` | 换季只重建生态层，不重建水体/鱼群/RT |
| `shared/parts-library/koi/surface.js` | 补 `dispose()`，释放换季旧 pad geometry/material |
| `shared/parts-library/moyu/*.js` | 从 MoYu `e0e937c` vendored 的 `core/art/gl/scene/audio` IIFE runtime |
| `shared/sites/build.mjs` | `__KOI_ASSETS__` data URL 注入、Garden CSS/HTML 拼装 |
| `shared/sites/copy.mjs` | `menu-season`、`menu-name` 两个 Paper 菜单项 |
| `assets/koi-moyu/` | 1080p WebP / thumb / sprites / Opus / CREDITS |

`pond.json` 的稳定形状：`version`、`room`、`paper{season,weather,fishName,...}`、`garden{season,weather,night,names,turtles,crabs,butterflies,sound,fish}`、`album{firsts,casts,keeps,releases,releasedFish,lastCastAt}`。

---

## 3. 素材与授权

网页包只使用 1080p WebP、320×180 缩略图、荷花/漂浮物 PNG+JSON、Opus 音频；4K PNG/JPEG 仅在 `_third_party/2026-11-30/moyu/derived/desktop/`，桌面端暂不做。

- MoYu：`YYTT20261026/moyu`，commit `e0e937c`；仓库无 `LICENSE`（公开可访问，按既定口径搬运并保留 credits）。
- `pond-water.wav`：jackthemurray，CC0 1.0。
- `leaves-wind.wav`：Gravity Sound — “Leaves in the Wind”，CC BY 4.0（Album 内保留署名）。
- `garden-bird.wav`：Shyamal，CC0 1.0。

Album 页底部的 credit 文案是 `Artwork / simulation: MoYu (YYTT20261026), adapted. Water & field recordings: ...`。

---

## 4. 真机验证

全部在当前构建上跑过：

| 门 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `node shared/sites/build.mjs --only koi` | 通过；4,487,158 B |
| `npm run verify:sites` | PASS 132/132；单 script、无外链、零件 id、双 canvas、指针边界、文案来源 |
| `npm run verify:dom` | PASS 91/91；koi 14 个菜单项、0 注入、纸面 on |
| `npm run verify:site` | PASS 49/49；koi ready、fps 56.9、std 49.7 |
| `npm run verify:koi-keep` | PASS 6/6；38.9s 出现 Keep，PNG 1280×720，1,533,845 B |
| Garden 真机流程 | 24→25 尾 Keep、localStorage 4,850→5,094 B、toast “听雨 游进了池塘” |
| Paper 回房 | `drawn 2/2`、`degraded []`、`renderScale 1`、60fps |
| 移动端 | 390×844 Paper/Garden 首屏、8 项 dock 两行、Album bottom sheet |
| 迁移 | 旧 `bichi-pond-v1` 1 尾鱼、冬季、夜、settings 正确迁移，`migrated/visit/winter` 进 Firsts |

补充验证：

- Paper 命名：`#paper-name` → `name-dialog` → 存 `paper.fishName`，刷新后保留。
- Paper 四季/雪：`#paper-season` 冬 → `paper.season=winter`；三次天气菜单 → `paper.weather=snow`、52 个 DOM 雪粒；刷新保留。
- Garden 导出/导入：`pond.json` 24 尾、7,939 B；导入后 24 尾、`import` 与 `spring` 记录进入 Firsts、toast “pond.json 已导入，池塘重新接上”。
- 手绘：pointer 在鱼身落 1 笔，`marks=1`、`firstPaint=true`、toast “这几笔留在鱼身上了”。
- 音效：真实点击 dock sound → “声音”、`garden.sound=true`、toast “水声、风声和鸟鸣已经打开”；三段音频 base64 长度 176,480 / 85,472 / 35,196。
- 放生：鱼面板放生后 24→23，`releases=1`、`firstRelease=true`。

证据图在 `docs/evidence/koi-2026-11-30/`：

- `paper-winter-snow.png` / `paper-name-winter-snow.png`
- `garden-home.png` / `garden-cast.png`
- `garden-album-latest.png` / `garden-winter.png` / `garden-snow-night.png`
- `garden-fish-panel.png` / `paper-return.png`
- `garden-mobile.png` / `garden-mobile-album.png` / `paper-mobile.png`

---

## 5. 已知边界（按当前口径）

- 桌面端（Wallpaper Engine / Windows / macOS / Android 壳）**未做**，这是用户明确暂不做的范围；4K 桌面衍生素材已经留在第三方素材区。
- Paper 仍是原来的 11 尾水墨鱼，Garden 是 24–60 尾锦鲤；两端共享存档、季节、名字、Firsts，但 Paper 不把 Garden 的整群鱼画进纸面。Paper 的“一条命名鱼”是水墨池里的一个标签，不是第二套 fish renderer。
- Garden 的 30fps 移动端预算按现有 1080p WebP 设计；真机低端机若掉帧，会走 MoYu 的 2D fallback / 降档路径，不在此次验收机型范围内。
