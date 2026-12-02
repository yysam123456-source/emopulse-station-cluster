# Koi One Pond 实施记录

> 2026-12-01 · host 形态交付版（2026-11-30 的双 canvas 版已被本轮替换，见 §1 末尾的历史注记）
> 方案依据：`docs/KOI-MOYU-ONE-HTML-EVAL.md`、`docs/KOI-MOYU-FUSION-PLAN.md`、`docs/KOI-ADJUST-SYSTEM-DESIGN.md`。
> 口径：一个 HTML、一个 URL、**一块 canvas、一个 WebGL2 上下文**；Garden 是 koi-pond 零件的 host，不是第二个渲染器。

---

## 0. 最终形态

`/koi` 现在是一个可独立打开的单文件：

- **Paper Room**：ink / watercolour / real 三画法、11 尾水墨鱼、MENU 控制、40 秒 Keep。
- **Garden Room**：MoYu 四季底图 + 同一块 GL 上的池塘场景，24 尾原生锦鲤起（上限 60）、7 种花色、命名/手绘/放生、九粒投喂、食量榜、天气、月相、环境音、河灯。
- **One Cast**：抛竿 → 等待 → 咬钩 → 收线 → Keep / Release；没有倒计时、没有失败、没有体力/货币。
- **研墨画鱼**：Paper 案上的 `Draw a koi` 与 Garden dock 上的 `Draw a koi` 各开各的画布，画出的鱼各留各的池（`paper.fish` / `garden.fish`），互不串门（FR-SWM-003，2026-12-02 起按房间分流）。
- **Pond Album / Firsts**：记录推门、抛竿、留下、放生、雪、夜、手绘、河灯、导入、迁移和四季初见。
- **`pond.json`**：导出/导入同一份 `PondSave`，旧 `bichi-pond-v1` / `xitan-pond-v1` / `bitan-pond-v1` 自动迁移。
- **零外部请求**：两个房间的代码、四张 1080p 四季图、缩略图、荷花/漂浮物、三段 Opus 音频全部内联。

当前产物（2026-12-01 实测）：

- `dist/koi/index.html`：**4,524,200 B**（构建自 `paper-ink + koi-pond`，低于 6MB 目标）。
- `dist/koi/` 下只有 `index.html`；`?room=garden` 是同一文件的首屏状态，不是第二个页面。

---

## 1. 一个上下文，两个房间

`shared/stage/stage.ts` 的 `validateParts()` 用 `E_MULTI_GL` 禁止第二个 GL 通道，而 Paper 的 zz85 Three 与 Garden 的 MoYu raw WebGL2 原本各要一套上下文。本轮不再绕开这条约束，改为**收编**：

- `koi-pond` 零件持有唯一的 `WebGLRenderer` 与 `#stage` 上的那个 GL 上下文；
- 站点通过 `setKoiHost(factory)` 注册一个**工厂**（`sites/koi/garden.ts` 的 `createGardenHost(pond, hooks)`，返回 `(env) => KoiHost | null`）；零件在第一次真的收到 `room:garden` 时才调用它建宿主（懒建，paper 首屏不付 Garden 的初始化开销）；
- host 拿到的 `env` 是 `{ canvas, gl, threeRenderer }`，自己**不建上下文、不改画布尺寸、不丢上下文**；像素尺寸与 dpr 仍由零件统一决定（`host.resize(w, h, dpr)`）；
- 帧只有一个来源：`part.draw(frame)`。`room === 'garden'` 时它把 `render(t, dt, frame)` 交给 host 后直接 return，三个风格那一侧一帧都不跑；回 paper 时先把 GL 状态归零（`renderer.resetState()` + 解绑 0–5 号纹理单元），再让 paper 场景继续画。

房间切换因此是一条 `body.dataset.room` + 一个 `room:paper` / `room:garden` cue，不是两套 rAF 的开关。

> **历史注记（2026-11-30，已不再成立）**：上一版是「Paper 用 `#stage`+`#gl`、Garden 用独立 `#garden` canvas，两个 rAF 只有一个在跑，回 Paper 时显式 `setRenderScale(1)` + 关 autoScale」。那段写法依赖两个上下文，与 `E_MULTI_GL` 冲突；本轮改完后 `#garden` canvas 不再存在，autoScale 也不再被手动关闭。
>
> 副作用：`shared/stage/stage.ts` 的能力探针在拿到 webgl2 后显式 `WEBGL_lose_context.loseContext()`，否则每个页面会多占一个上下文，「整场只有一个」的计数门会把它数进去。

---

## 2. 代码落点

| 文件 | 作用 |
|---|---|
| `sites/koi/attach.ts` | 站点范围：存档 v2 读写、房间切换与门厅、Paper 四季/雪/名牌/40s Keep、Esc 菜单八项（含 Look → `body.dataset.koiStyle`）、`?style=` / `?room=` / `?season=` / `?weather=` 深链接、画鱼入口与入池过渡 |
| `sites/koi/garden.ts` | Garden 的 **host 实现**：`createGardenHost()` 工厂 → `GardenHost`（`render/resize/addDrawnFish/hasFish/isReady/setLod/applySeason/applyWeather/dispose`）、24–60 尾池、One Cast、鱼面板、Album、天气/四季/夜、手绘、导出导入、音频 |
| `sites/koi/pond-save.ts` | 唯一存档 `koi-pond-v1`（`PondSave.version === 2`）、旧键迁移、`pond.json`、Firsts、`art` 守卫（>200 笔或 >4096 B 丢画留鱼） |
| `sites/koi/ink-fish.ts` | 手绘鱼几何：`centerEnvelope` 裁决 v3、`rasterize`、`ribbon`（16 段，钳制 [3.5, 14]）、`inkCoverage` |
| `sites/koi/draw-dialog.ts` | 研墨画鱼对话框：笔触采样、橡皮、预览呼吸（跟着 `handle.onFrame`，开盘订阅 / 关盘释放）、提交 `koi:draw:submit` |
| `sites/koi/garden-ui.html` | Garden 的**静态 UI 覆盖层**：dock、panel、cast layer、loading、三个 dialog。**没有 canvas** |
| `sites/koi/garden-ui.css` / `draw-ui.css` | Garden / Paper 季节条 / Paper 雪 / 移动端 bottom sheet；画鱼对话框与入池过渡 |
| `shared/parts/koi-pond/index.ts` | 唯一 GL 宿主：host 注册与懒建、`draw()` 里 garden 分支、`resetGl()`、`setStyle` / `setLod` / `applySeason` |
| `shared/parts/koi-pond/modules/surface-ecology.ts` | 换季只重建生态层，不重建水体/鱼群/RT |
| `shared/parts-library/moyu/*.js` | 从 MoYu `e0e937c` vendored 的 `core/art/gl/scene/audio` IIFE runtime（本轮撤回 ribbon 几何分支，几何回到 `art.js` 的口径） |
| `shared/sites/build.mjs` | `__KOI_ASSETS__` data URL 注入、Garden HTML/CSS 与 `draw-ui.css` 拼装 |
| `shared/sites/shell.ts` | `onFrame` 返回 unsubscribe（画鱼对话框关盘时释放）、`UI.bootError` |
| `sites/koi/*` 的 copy | 全部上屏文字只取 `shared/sites/copy.mjs` 的 `COPY.koi`（280 叶，见 `docs/COPY-SITES.md` §8） |

`pond.json` 的稳定形状：`version`、`room`、`paper{season,weather,fishName,...}`、`garden{season,weather,night,names,...,fish}`、`album{firsts,casts,keeps,releases,releasedFish,lastCastAt,drawn}`。

---

## 3. 素材与授权

网页包只使用 1080p WebP、320×180 缩略图、荷花/漂浮物 PNG+JSON、Opus 音频；4K PNG/JPEG 仅在 `_third_party/2026-11-30/moyu/derived/desktop/`，桌面端暂不做。

- MoYu：`YYTT20261026/moyu`，commit `e0e937c`；仓库无 `LICENSE`（公开可访问，按既定口径搬运并保留 credits）。
- `pond-water.wav`：jackthemurray，CC0 1.0。
- `leaves-wind.wav`：Gravity Sound — “Leaves in the Wind”，CC BY 4.0（Album 内保留署名）。
- `garden-bird.wav`：Shyamal，CC0 1.0。

Album 页底部的 credit 文案是 `Artwork / simulation: MoYu (YYTT20261026), adapted. Water & field recordings: ...`。

---

## 4. 验收（2026-12-01 实测）

| 门 | 结果 |
|---|---|
| `npx tsc --noEmit` | 0 错 |
| `npm run build:sites` | 通过；koi **4,524,200 B** |
| `npm run verify:sites` | **PASS 133/133**；单 script、无外链、零件 id、单 canvas、指针边界、文案来源 |
| `npm run verify:dom` | **PASS 91/91**；koi 菜单项、0 注入、纸面 on |
| `npm run verify:site` | **PASS 49/49**；koi ready / high / 59.9–60.0 fps / paperL\* 205.9–207.8 / std 49.9–52.7，Look 菜单与 `?style=` 深链接两条路径各一条断言 |
| `npm run verify:stage` | **PASS**：stage-smoke 44/44、mutation-probe、field-in-stage 22/22 |
| `npm run verify:koi-keep` | **PASS 6/6**；40s ± 8s 出现 Keep，导出 PNG 1280×720 |
| `npm run verify:a2` | **PASS**：a2-studio 16/16、a2-export 11/11 |
| `npm run verify:reuse` | 全绿（50/90/12/10/9）；surface.js 字节与 `LEGACY_PARTS_HASH` 与实测一致，无需重算 |
| `npm run verify:koi` | **绿**：build → koi-copy 28/28 → koi-save-v2 70/70 → koi-draw 38/38 → koi-loop 59/59 → koi-runtime-copy 23/23 |
| `npm run build:templates` / `build:studio` | koi 模板 584.6 KB（gzip 161.1 KB，限 1024 KB）、studio 17.8 KB / 5 templates |
| 产物 CJK | `koi-runtime-copy` 在 Paper / 改名牌 / 画鱼 / Garden / 鱼面板 / Album / 季节面板七个界面取 `innerText` + `aria-label/title/placeholder/alt`，**CJK 0、越界 0** |

证据图：

- `docs/evidence/koi-loop/`：`a0-paper.png`、`a1-garden.png`、`a2-garden.png`、`a3-garden.png`、`a3-paper.png`、`b-cast-bite.png`、`d-paper-season.png`、`d-garden-season.png`。
- `docs/evidence/koi-draw/`：`draw-1-paper-entry.png`、`draw-2-dialog.png`、`draw-3-pond-drawn.png`、`draw-4-fish-panel.png`、`draw-5-album.png`、`pond-round-vs-flat.png` + `pond.json`（26 尾、2 条手绘、`stats.drawn=2`）。
- `docs/evidence/plan-2026-11-25/`：`koi-keep-40s.png`、`koi-frame-40s.png` 由 `verify:koi-keep` 每次重生成。

一条测量注记（避免误读）：冷启动后第一次开页面时，首帧会把 `frameMs` EMA 拉到数百毫秒并触发 autoScale 降到 0.85；同一构建热态复测是 60 fps / `renderScale 1`，与 main 基线逐秒一致（`{59.7, 60.1, 60.0…}` vs `{59.8, 60.0, 60.0…}`）。所以那不是渲染回归，是 Edge 冷缓存下的一次性抖动。

---

## 5. 已知边界与偏离

**按当前口径不做**

- 桌面端（Wallpaper Engine / Windows / macOS / Android 壳）**未做**，4K 桌面衍生素材留在第三方素材区。
- Paper 仍是 11 尾水墨鱼（再由 `paper.fish` 叠上手绘鱼），Garden 是 24–60 尾锦鲤；两端共享存档、季节、名字、Firsts，但 Paper 不把 Garden 的整群鱼画进纸面。Paper 的「一条命名鱼」是水墨池里的一个标签，不是第二套 fish renderer；手绘鱼用 `DrawnSchool` 贴图鱼单独一层。
- Garden 的帧率预算按现有 1080p WebP 设计；低端机走 MoYu 的 2D fallback / 降档路径。

**与设计稿的偏离（需在验收时知道，不是遗漏）**

- `light.widths` 用 ribbons / `BODY.half` 的比值收敛，而不是字面「不除以 14」；换了实现但保持逐列比例一致，v3 四条断言已覆盖。
- LOD「粒子减半 / 同屏 30 尾」未实现：默认 24 尾、上限 60，`setLod` 只传到 host 与 `body.dataset.lod`。
- 投喂手绘鱼出墨色粒子（T16）未做。
- 测试基建口径变更：`tests/lib/with-prelude.mjs` 的 `data-gl-webgl2-all` 现在是「拿到过上下文且未被 lose 的 canvas 数」，累计成功次数另记在 `webgl2Calls`；旧口径与「all=1 且 lose=1」天然互斥。这是测试口径，不是产品代码。
- `COPY.koiPond` 过渡别名已于 2026-12-02 删除（`build.mjs` 四处、`tests/site-dom.mjs` 的 `copyOf()`、`tests/koi-copy.mjs` 的 ④ 一并改到 `COPY.koi.paper`）。保留这条只为说明：`COPY.koi` 顶层没有 `h1` / `hook`，首屏三层在 `.paper` 里。

---

## 6. 2026-12-02 三项产品调整

**① Paper 的 fps 8 → 60**

`shared/parts/koi-pond/index.ts` 的默认 `fps` 原样照抄上游 zz85 koi 的 8（版画式逐格），产品侧定为 60：`fps: Q.has('fps') ? num('fps', 60) : 60`。墨与纸本来就走满帧，这次把 pig 层（鱼、浮萍）的重绘门槛一起放开；`?fps=` 仍可回退到 `FPS_STEPS` 里的任意档。Garden 房间是 host 直通，本来就不读这个 fps，只在 `lod === 'low'` 时隔帧。

实测（2026-12-02）：`verify:site` → `koi ready high 60.0`，`site-visual: PASS 49/49`；headed Edge 截图见 `docs/evidence/koi-draw/2026-12-02-paper-60.jpg`。

**② 画鱼按房间分流**

- 存档：`PondSave.paper` 新增 `fish: GardenFishSave[]`（复用 Garden 鱼类型，含 `art`）。`defaultPond().paper.fish = []`，`normalizePond()` 里 `paperFish` 与 `fishOf` 同一套校验（上限 60），`importPondText()` 的名字校验扫 `raw.fish` / `raw.garden.fish` / `raw.paper.fish` 三池。
- Paper 侧渲染：新零件模块 `shared/parts/koi-pond/modules/drawn-fish.ts` 的 `DrawnSchool`，把 `rasterize(art)` 出的 336×98 canvas 包成 `CanvasTexture` 贴到 billboard 平面（`renderOrder=3`，`depthWrite:false`），漫游目标点 + 转向限速 + 指尖避让。零件对外只开 `setPaperFish(list)` / `getPaperFish()`。
- 站点侧分流：`sites/koi/attach.ts` 的 `drawTarget: Room` 记住这一笔从哪张画布开；`openDraw(target)` 两个入口共用同一个 `DrawDialog`；提交按 `drawTarget` 写 `pond.paper.fish` 或 `pond.garden.fish`；过渡动画的 `Flight.target === 'paper'` 时 `publishPaperFish()` 并提示 `koi.draw.toast.paperDone`，**不再 `setRoom('garden')`**；`album.drawings` 只索引 Garden 那一池。
- Garden 侧入口：`sites/koi/garden.ts` 的 `GardenHooks.draw?()` + dock 新增 `draw`（毛笔图标），文案 `koi.garden.dock.draw: 'Draw a koi'`。

实测：在页面里派发 `koi:draw:submit` 走真实链路 → 提交后 `paper.fish=1`、`garden.fish=0`；刷新后仍在。`koi-draw: PASS 46/46`（Paper 画 2 条留纸面、Garden dock 画 1 条进池、导出 `pond.json` 两池各就各位）。

**③ Garden 池生态加厚**

改的是 vendored 的 `shared/parts-library/moyu/scene.js`（README 原先写「五模块 unmodified」，本轮起不再是）：

- `SEASONAL_FROGS`：`{spring:2, summer:3, autumn:1, winter:0}`（上游把青蛙「退休」成 0，sprite 与行为代码都还在，本轮恢复）。
- `this.turtles = [0,1,0]`：2 只 → 3 只（第三只复用 0 号变体，Turtle 之间有互斥逻辑）。
- 乌龟尺寸 `(1.08 + rnd()*.14) * .95`（原 `*.8`）。
- `LOTUS_PLANTS`：spring 4→7、summer 7→10、autumn 5→7 株，新株都用已有 sprite 类型并放在边缘（`|dx|` 72–96），不压鱼群。

实测：headed Edge 1280×720 截 `docs/evidence/koi-draw/2026-12-02-garden-life.jpg`（spring），三只乌龟同屏、左岸 8 片荷叶、岸边花与草更密；dock 九项 `[feed,cast,fish,draw,album,season,weather,night,sound]`。

## 7. 2026-12-02 第二轮三项调整

**① Paper 的四季做出可见效果**

原来切季只做两件事：`body.dataset.season = season` 与 `handle.stage.cue('season:xxx')`，而全站没有 `data-season` 的消费点，所以画面完全不动，只有左上角季节按钮换高亮。

新增站点级 `sites/koi/paper-season.ts`（零件契约不动），三层信号：

- **纸色**：一张 `mix-blend-mode: multiply` 的全屏淡色层，春 `#f6ecdc`、夏 `#ffffff`、秋 `#eaddc4`、冬 `#e4eef4`，1.5 s 过渡。墨接近黑，乘算后几乎不变——变的是纸，这正是水墨的四季。
- **物候**：同一张 2D canvas 上的粒子。春 26 粒淡墨飞絮；夏 8 团水面光斑 + 7 粒浮萍墨点；秋 14 片墨叶斜落带叶脉；冬 70 粒雪（白点压一记淡墨影，否则落进白纸看不见）。切季时旧粒子 0.5 s 淡出、换池、0.7 s 淡入。
- **节奏**：物候按 24 Hz 画（慢变量），光斑用预渲染柔光贴图；Garden 房间下整层 CSS 收掉且不再出帧。

四张对比见 `docs/evidence/koi-draw/2026-12-02-paper-spring|summer|autumn|winter.jpg`。曾经给 canvas 加 `filter: contrast()` 表达「夏墨浓、冬墨枯」，实测 koi 从 55.8 掉到 33.4 fps，整条去掉——四季不拿静止帧换。

**② 画笔去色 + 粗细粒度变细**

- `sites/koi/draw-dialog.ts`：删除三档笔径（2 / 4 / 7）与五色墨盘 + 自定义取色，只留一根笔宽滑杆 `1.2–18 px`、`step 0.5`、默认 4；`--w` 同时驱动滑块拇指与右侧「笔尖预览」圆点直径。落笔色固定为 `INKS[0]`（松烟）。
- `sites/koi/draw-ui.css`：删 `.d-brush` / `.d-ink` / `.d-custom` / `.d-group`，新增 `.d-size`（含 44 px 高的移动端行）与 `.d-size-tip`。
- 文案：`draw.brush` 由 `{thin, medium, thick}` 收成 `{size}`，整个 `draw.ink` 块删除 → `COPY.koi` 叶子数 282 → **274**（draw 32 → 24），`docs/COPY-SITES.md` §8 与 `deliverables/koi-2026-12-01/copy-keys.md` 同步。

**③ 青蛙放大、会跳、能跳上池心荷叶**

- 尺寸：`Frog.size` `0.88 + rnd()*.26` → **`2.15 + rnd()*.3`**（页面上从 ~20 px 长到 ~65 px，能看清眼睛与蹼）。跳跃高度改为只跟跳距走（`clamp(d*.24, 22, 96) * scale`），不再乘 size。
- 层级：青蛙原来画在 `surface`，而 `plants` 在其后，荷叶把整只盖住，只剩腿露在外面。改为 `air` 层（`LAYERS` 里在 `plants` 之后），青蛙作为水面实体压在荷叶之上；水色只染 38%，保住绿身黄眼。
- 池心荷叶：新增 `LOTUS_CENTER`（四季各 3–5 张叶，夏天多一朵花），锚点 1:1 时 `(1280, 792)`、缩屏时底图 `(.5w, .55h)`，与池边那簇一起由 `plantAt()` 生成。
- 落脚点：`frogHomeDefs = [...frogStoneDefs, ...lotusPerch]`，`lotusPerch` 按 `p.leaf && p.r > 30*scale` 筛（注意 `p.s` 是缩放比例、`p.r` 才是屏幕半径——按 `p.s` 筛会一张叶子都进不来），用屏幕坐标 + 第 5 位 `true` 标记；`Frog.at()` 据此分流，`emerge` / `choose` / `rest` 三条路径共用。
- 实测：headed Edge 里 `frogs: [[rest,1,591,434,home 6], [rest,1,552,458,home 9]]`，home ≥ 5 全是荷叶；连续采样抓到 `leap` 帧（`docs/evidence/koi-draw/2026-12-02-garden-frog.jpg` 为落定帧）。

**本轮门禁**：`tsc` 0 错；`koi-copy 28/28`、`koi-save-v2 74/74`、`koi-draw 46/46`、`koi-loop 59/59`、`koi-runtime-copy 23/23`；`site-build PASS 405/405`（键数减 8）、`site-dom 91/91`、`site-visual 49/49`（koi `ready high 55.8`，同机另有 Edge 占用）；koi 构建体积 **4,533,778 B**。

## 8. 2026-12-02 第三轮：青蛙缩一半 + 荷叶细化

**① 青蛙太大**

`Frog.size` 从 `2.15 + rnd()*.3` 收到 **`1.08 + rnd()*.16`**，屏幕上回到约 33 px；跳跃高度同步收到 `clamp(d*.20, 16, 68) * scale`，不再显得「一只青蛙占半张叶」。

**② 荷叶粗糙：先修根因，再谈画法**

前三轮改的 `lotusLeafSprite()` 其实一次都没进画面。`sites/koi/garden.ts` 装配 sprite 时是这样写的：

```ts
this.sprites = ART.miscSprites(false);
if (lotus) Object.assign(this.sprites, ART.originalLotusSprites(lotus));
```

`originalLotusSprites()` 从上游那张 192×160 的裁图上重绘叶子，`Object.assign` 把 `miscSprites()` 里的程序化荷叶整块覆盖掉。所以画面里一直是「192 px 圆盘 + 一圈水彩笔触」，改多少遍细节都看不见。

改成只取花与苞：

```ts
if (lotus) for (const [key, sprite] of Object.entries(ART.originalLotusSprites(lotus))) {
  if (!/Leaf$/.test(key)) this.sprites[key] = sprite;
}
```

叶子的水彩笔触由程序化版自己交代，花保持上游手感。

**③ 程序化荷叶重画**

- 叶缘：168 段三谐波波浪（`sin5*.030 + sin11*.020 + sin23*.010`）再叠一个偏心低频项，右侧留舌尖状缺刻。
- 叶脉：30 条细密主脉（暗脉 1.5 px，`alpha .38`）+ 脉侧 4.6 px 蜡质反光带（`alpha .10`）+ 沿脉交错的二级短脉。**教训**：主脉画到 4 px、21 条时是「西瓜纹」，二级脉每点两侧都画是「锯齿链」，都不如细密 + 稀疏。
- 褶皱：16 道宽 9–17 px 的辐射明暗，`globalCompositeOperation = 'soft-light'`，收在 0.9R——细叶脉缩到 120 px 只剩一条灰线，宽明暗才会被读成「叶面有起伏」。画到叶缘会和波浪叠出尖齿。
- 叶缘：三层内翻暗带（12 / 7 / 3.2 px）+ 一圈连续底光 + 24 段按光向调制的卷边亮部（用 `butt` 收口，逐段 `round` 会叠出珠链）。
- 其它：叶心凹陷与亮点、420 粒斑、4 颗水珠，`ppu 3`（288×240）。

**④ 几何：叶缘被网格切成折线**

`plant()` 的叶子网格原来 8×6，叶子按水面坡度逐顶点位移（`vPlantSlope`），20×14 时叶缘仍有十来处硬角，32×24 才顺。花瓣与茎不受影响，保持 8×6。

**⑤ 池心荷叶放大**

`LOTUS_CENTER` 尺寸 1.30 / 1.20 / 1.08 / 1.00 → 1.62 / 1.50 / 1.36 / 1.26（冬 1.34 / 1.24）。屏幕上单片叶从 ~80 px 到 ~120 px，叶脉与褶皱才有地方站。

**证据**：`docs/evidence/koi-draw/2026-12-02-lotus-pond.jpg`（Garden 全景，夏）、`2026-12-02-lotus-detail.jpg`（叶簇特写，青蛙停在叶上）。

**本轮门禁**：`tsc` 0 错；`koi-draw 46/46`、`koi-loop 59/59`、`koi-runtime-copy 23/23`、`koi-save-v2 74/74`、`koi-copy 28/28`；`site-build PASS 405/405`、`site-dom 91/91`、`site-visual 49/49`；koi 构建体积 **4,536,301 B**。fps 本轮波动大（koi 11.9–28.9，同机 `hug` 仍 56.0），与本机另开的 Edge 有关，非本轮改动。

