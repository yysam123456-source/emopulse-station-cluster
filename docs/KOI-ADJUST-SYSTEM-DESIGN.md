# /koi「按文档设计调整代码」系统设计 + 任务列表（架构师：高见远）

## 1. 方案总览

- 一句话：**Garden 不再是第二个渲染器，而是 koi-pond 零件的一种运行形态**；站点只保留 DOM/逻辑层，所有上屏文字走 `COPY.koi`，存档升 v2，画鱼按设计稿落在新模块，测试全部走 CDP。
- 不改 stage 契约（`E_MULTI_GL`、defer、budget、governor 全部原样），只改 koi-pond 零件 + moyu gl.js + 站点三处。
- 一条 rAF（shell tick）、一个 WebGL2 上下文（`#gl`）、一个时钟（`frame.t/dt`）；Garden 的 DOM 壳层（`garden-ui.html/css`）与菜单 14 项保持现状。
- 四个关键设计：(1) 单零件双形态；(2) `COPY.koi` 分区键 + 静态/运行时双门；(3) 画鱼 = 纯函数模块 + 对话框模块 + attach 过渡，接缝靠 `koi:draw:submit` 事件；(4) 新增 5 个测试文件，CDP 前置脚本做计数，One Cast 用真实等待。

## 2. 关键设计决定

### 2.1 Garden 收编 → 选 (b)「单零件双形态」

| 项 | 决定 | 理由 | 风险 | 兜底 |
|---|---|---|---|---|
| 路线 | Garden 作为 koi-pond 零件的 `host` 形态，共用 `#gl` 与 three 的上下文 | (a) 要改 stage（三道 stage 门 + 全站共用），且 Garden 进装配表会被 A2 模板带走；(c) 第二画布违反「删自建 renderer」 | three 与 raw GL2 状态互污 | Garden 画完后在 `room:paper` cue 时调 `renderer.resetState()`；moyu `createRenderer` 增加 `external gl` 入参，不再 `getContext` |
| 注册 | `koi-pond/index.ts` 导出 `setKoiHost(factory)`；`attach.ts` 在 boot 时调用（同一 esbuild 产物 = 同一模块实例） | 零件按 id 装配，站点无法传 opts | 站点与零件若被拆成两个模块实例则注册失效 | 兜底：`globalThis.dispatchEvent(CustomEvent('koi:host',{detail:{factory}}))`，零件在 `create` 时同步读 `globalThis.__koiHost` |
| 时钟 | host 收 `frame.t / frame.dt`（世界时钟，dt clamp 0.1）；Garden 内 `sim.step(dt)`、钓鱼计时全部 dt 累加；**不用 `onFrame`**（墙钟、永不停）；`onFrame` 只给画鱼预览与 Paper 名牌用 | 受 budget/LOD/governor 统一管理 | Garden 失去 30 fps 节流 | 低 LOD 隔帧跳画（见 2.1 LOD 表） |
| 季节共享 + cue 丢失 | 站点级 `whenPartReady('koi-pond')`：`handle.onFrame` 内轮询 `handle.snapshot()`，首次 ready 后重发 `season:/weather:/style:/mode:/cam:/floor:/music:` 一次；零件保留 URL 解析，无 cue 也能起 | 不碰 stage | `snapshot()` 无逐零件 ready 字段 | 用 `stage.order` + 零件 `readinessInfo()`；再不行按 `defer` 固定 1200 ms + 2 帧后重发 |
| renderScale | host 只收 `resize(w,h,dpr)` → moyu `renderer.viewport()`；**不写 `canvas.width/height`**（stage 写） | 契约 | moyu `resize()` 可能自写画布尺寸 | `external` 标志跳过尺寸写入（待核实） |
| GL 释放 | host 资源首次进 Garden 时建，切回 Paper 不释放；`pagehide`（`!persisted`）→ `handle.dispose()` → stage.dispose → 零件 `dispose()` → `host.dispose()` → three `dispose()` | 重进 Garden 零等待 | moyu `dispose()` 若调 `WEBGL_lose_context` 会连带杀掉 three | `external` 模式下禁止 loseContext（T06 必改） |
| costMs | 申报值不变 8.5；规则：申报 = max(Paper, Garden) 基准 × 1.1，但 paper-ink + 申报 ≤ 12，否则维持 8.5 交给 governor | 超预算会在 boot 时直接全体降 low | Garden 真实成本未知 | T22 测试采样 60 尾 fps，低于 50 再调 LOD 表 |

**Lod 降级表（Garden）**：`high` = 全量；`low` = 渲染比例 0.75、关焦散/阴影、粒子减半、同屏鱼上限 30（模拟仍全量）、隔帧跳画（奇数帧不画，保留上一帧）。

### 2.2 文案单一来源

| 项 | 决定 |
|---|---|
| 结构 | `COPY.koi = { paper:{...}, garden:{...}, cast:{...}, album:{...}, draw:{...}, terms:{...}, firsts:{...} }`；`COPY.koiPond` 旧 6 键迁入 `paper.*` 后删除（2026-12-02 已删） |
| 命名 | `<区>.<元素或用途>[.<状态>]`，小写 camelCase；占位 `{name}`；插值用 `fmt('garden.toast.released', {name})`；复数另立键，不做单复数逻辑 |
| 术语表 | Koi（原生）· Drawn koi（手绘）· Paper · Garden · One Cast · Keep · Release · Draw a koi · Album · Firsts · Spring/Summer/Autumn/Winter · Dry/Drizzle/Rain（Paper）Sunny/Cloudy/Rain/Snow（Garden）；默认鱼名 `Grainbud`（「小满」节气英译，可改） |
| 存档内文字 | Firsts 只存 `key → ISO 日期`，展示时 `fmt(COPY.koi.firsts.<key>, {date})`；v1 的 `日期|中文` 迁移时只留日期 |
| 静态门 `tests/koi-copy.mjs` | ① 去注释后 `sites/koi/**`、`shared/parts/koi-pond/**` 字符串字面量 0 CJK；② `copy.mjs` koi 节值全 ASCII；③ 键集与 `COPY-SITES.md` koi 表逐键相等（双向）；④ 代码引用但表里没有的键报错 |
| 运行时门 `tests/koi-runtime-copy.mjs` | Paper / Garden / Album / 各 dialog 打开后，`innerText + aria-label/title/placeholder/alt` 先解 `\uXXXX` 再 0 CJK，且每条 ∈ `COPY.koi` 值集（占位替成正则） |

### 2.3 画鱼 P0 落点

| 模块 | 职责 | 接缝 |
|---|---|---|
| `sites/koi/ink-fish.ts`（新） | 设计稿 §4.1 纯函数：`Stroke/Art`、`rasterize`、`sampleRibbons`、`inkOf`、`normalizeStrokes`、`artHash`、`artBytes`；无 rAF、无 DOM 依赖（除离屏 canvas） | 被 draw-dialog、pond-save（`normalizeArt`）、测试共用 |
| `sites/koi/draw-dialog.ts`（新）+ `draw-ui.css`（新） | `#draw-dialog` 结构由 TS 生成；pointer 事件；预览用 `handle.onFrame(t)` 呼吸（**不新增 rAF**，覆盖设计稿 §2.4 的局部 rAF 口径）；光栅化防抖 100 ms | 校验通过后 `dispatchEvent('koi:draw:submit', {detail:{art, name, by}})`，自己不碰存档、不切房间 |
| `attach.ts` | 入口 `#draw-fish`、首次墨晕脉冲、监听 `koi:draw:submit` → 写 v2 存档 → 过渡（CSS transform/filter ≤ 2.2 s）→ `setRoom('garden', {enterFish: id})` | 过渡层在 attach，复用现有切房 |
| `garden.ts`（host） | `addDrawnFish(save, at?)`：push `sim.fish` → `uploadSprites()` → 落点涟漪；鱼面板「收回纸页」；Album「画过的鱼」 | 依赖 T06 逐段半宽 |
| `shared/parts-library/moyu/gl.js` | `fish()` / `drawStrip2D()` 按 `light.ribbons[i]` 取半宽，空则回退 `BODY.half` | 原生鱼路径不变 |

#### 裁决 2026-12-01（v3 定稿）：条带几何固定 `BODY.half`；sprite 纸面原样 + 仅整体纵向平移到脊柱；ribbons 只作逐段受光遮罩

> v1「几何逐段半宽 + 逐列拉伸填满 98 px」与 v2「几何固定 + 逐列平滑居中」均已作废，原因见 §8.4。以本小节与 §8.4 为准。

| 项 | 口径 |
|---|---|
| 产品本意 | **用户画的轮廓决定池中剪影的胖瘦与大小**（PRD `docs/KOI-DRAW-FISH-PRD.md:79` FR-SWM-003 验收「圆鱼 vs 扁鱼半宽曲线差异可见」；设计稿 §1「纸面即鱼身，所画即所游」）。剪影由 sprite alpha 决定，不要求条带顶点逐段变宽。 |
| 为何几何固定、不缩放 | 条带 ±14 本地单位 = 98 sprite px，1 本地单位 = 3.5 px：sprite 纸面原样时池中显示半高 = 纸面墨迹半高，天然 1:1，眼睛 / 笔触 / 细尾全部保留，无设计稿 §10 的条带自交。**不做任何缩放**：逐列拉伸把点拉成竖条（C 包实测）；全局纵向缩放会把每条鱼都拉到满高，圆鱼扁鱼不再可辨（FR-SWM-003 必红）；全局等比缩放会把鱼横向放大到出格裁切。三者都破坏「纸面即鱼身」的 1:1 映射。 |
| 唯一保留的处理 | **整体纵向平移**（单一常数、无逐列差异）：取各列包络 `mid(x)` 按包络高度加权得 `midW`，`shift = clamp(49 − midW, −topMin, 97 − bottomMax)`，`y' = y + shift`。目的：画在纸面上半区 / 下半区的鱼不会绕脊柱外侧摆动；空列仍透明；横向不动。 |
| ribbons 的用途 | 仍按设计稿 §4.3 计算、存档（FR-SAV-002），钳制 [3.5, 14] 不变；**只喂 `light.widths[i] = ribbons[i]`（本地单位，不除以 14）做逐段受光**，以及 P1 血缘插值。gl.js 不读 `light.ribbons`。 |
| 小鱼备注 | 画得小的鱼入池就是小鱼（`sim` 的成长照常）。若产品日后要「最小入池尺寸」，另开 P1 做**等比**整体缩放并校验不出格；本轮不做。 |

**`rasterize()` 契约（C 包 `sites/koi/ink-fish.ts`，纯函数 `centerEnvelope(data, w, h) -> Uint8ClampedArray`）**

1. 输入：`inkCanvas()` 描边完成后的 336×98 RGBA（纸纹层一起平移，保持纸面原样）。
2. 每列 x 取 alpha > 24 的 `top`/`bottom`、`mid(x)`、`hgt(x) = bottom − top + 1`；空列不参与。
3. `midW = Σ mid·hgt / Σ hgt`；`shift = clamp(Math.round(49 − midW), −topMin, 97 − bottomMax)`——**shift 必须是整数**（亚像素平移会让边缘行出现半透明、包络高度 ±1），并保证没有任何墨迹被推出 cell。
4. 整列按整数 `shift` 直接拷贝（行级 `copyWithin`/memcpy，无插值）。无逐列差异、无缩放、无重采样模糊。
5. 之后再做设计稿 §4.2 第 4 步的轻微模糊；`ribbonsFromAlpha()` 对平移前或后的 alpha 计算均可（列内包络高度不变）。

输出契约（写进 `ink-fish.ts` 头注释）：**sprite = 纸面墨迹原样（大小、细节、相对位置不变），仅整体纵向平移到脊柱 y = 49；池中显示半高 = 纸面墨迹半高（条带 ±14 ↔ 98 px，1:1）**。

**接线**：A 包 `gl.js` 撤回 `ribbonHalf`/`light.ribbons` 几何分支，`fish()` 与 `drawStrip2D()` 的 `hh` 回到循环外 `BODY.half · s · k`，保留 `light.widths[i]` 逐段传入；B 包 `light = { widths: f.art.ribbon, metal: 0, gloss: 0.2, … }`，不传 `ribbons`。

### 2.4 测试策略

| 文件 | 类型 | 断言 |
|---|---|---|
| `tests/lib/with-prelude.mjs`（新） | 工具 | 把 `dist/koi/index.html` 复制到 OS 临时目录并在 `<head>` 后插入计数前置脚本：包 `HTMLCanvasElement.prototype.getContext`（按 canvas 计 webgl2 次数）、`requestAnimationFrame`（每 vsync 注册数）、`WEBGL_lose_context.loseContext` 调用数；返回临时路径。不依赖 CDP `addScriptToEvaluateOnNewDocument` |
| `tests/koi-copy.mjs` | node 静态 | 2.2 的 ①–④ |
| `tests/koi-save-v2.mjs` | node 单测 | v1 → v2：`version===2`、`season===paper.season`、原生鱼完整、art 守卫（>200 笔 / >4096 B 丢弃 art 保留鱼）、旧中文 firsts 只留日期 |
| `tests/koi-draw.mjs`（= `verify:koi-draw`） | CDP | 设计稿 §8 六条；截图到 `docs/evidence/koi-draw/` |
| `tests/koi-loop.mjs` | CDP | 进 Garden → 回 Paper ×3：webgl2 上下文数 = 1、loseContext = 0、Garden 每 vsync rAF 注册数 = Paper 时（Δ=0）；`snapshot().state !== 'degraded'`；`?s=`/`?weather=` 与旧名等价；`body.dataset.season` 两房间一致 |
| `tests/koi-runtime-copy.mjs` | CDP | 2.2 运行时门 |
| One Cast 等待 | **真实等待**：测试 `pointerdown` 后轮询 `body.dataset.cast`，上限 14 s，断言 `bite` 出现在 [3.5, 12.5] s；不提供测试加速参数（会进产物 URL 面） | 代价 1 条用例 ≈ 14 s |
| G3 门 | 先 `replace(/\\u([0-9a-fA-F]{4})/g, …)` 解码再数 `[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]`；同时断言 esbuild 保留的 legal comment 中 0 CJK | |
| 依赖 | 所有 CDP 测试显式依赖已构建产物：缺 `dist/koi/index.html` 退出码 2 并提示 `npm run build`；`verify:koi` 脚本串成 `build → 静态门 → CDP 门` | |

## 3. 任务列表（25 条，按实现顺序）

| ID | 包 | 目标 | 文件（N 新增 / M 修改） | 具体改什么 | 依赖 | 完成判定 | 串行 |
|---|---|---|---|---|---|---|---|
| T01 | A | 零件库登记与小修 | M `shared/parts-library/**/manifest.json`、`shared/sites/build.mjs`、`shared/parts/koi-pond/README.md`、`shared/parts/koi-pond/index.ts`、N `sites/koi/draw-ui.css`（空） | surface.js bytes 18,566→19,318；登记 `moyu/` 目录；build.mjs koi 样式表加 `draw-ui.css`；README:20 删「双指/右键旋转」；index.ts:67,73-75 删 symbol 中文键 | — | `verify-provenance`、`verify-parts-assembly` 绿 | — |
| T02 | D | 文案表冻结 | M `docs/COPY-SITES.md`、`shared/sites/copy.mjs` | 写满 koi 节 ≥ 285 叶（含 Snow、默认鱼名、cast 六态、draw 对话框、Album、firsts 说明）；导出 `fmt()`；删 `COPY.koiPond` 前先迁键 | — | `node -e "import('./shared/sites/copy.mjs')"` 成功；koi 叶值全 ASCII | — |
| T03 | E | G3 门修复 | M G3 门脚本（**待核实**具体文件） | 解码 `\uXXXX` 再数；legal comment 也纳入 | — | 构造含 `"\u4e2d"` 的样例 HTML 被判红 | — |
| T04 | C | 存档 v2 | M `sites/koi/pond-save.ts` | `version:2`；顶层 `season`；`GardenFishSave` + `art/genome/parents/generation/album`；`album.drawings/stats`；`normalizePond` v1→v2（season 取 paper.season）；`normalizeArt` 守卫；firsts 改 `key→ISO`；错误串改 copy 键 | — | `tests/koi-save-v2.mjs` 绿（T20） | — |
| T05 | C | ink-fish 纯函数 | N `sites/koi/ink-fish.ts` | 设计稿 §4.1–4.3 全部函数 | — | 节点下单测：`sampleRibbons` 16 段、钳制 [3.5,14]、`artBytes ≤ 4096`；**平移后断言四条（§2.3 裁决 v3 / §8.4）**：① 行 10..49、列 100..199 的 40 px 色块 → 平移到行 30..69（整体中心 49±1），高度仍 40，其余列 alpha 0，RGB 不变；② 60% 高鱼身内的 14×14 圆点 → 平移后宽高均 ∈ [13,15] 且与整体 shift 一致（无逐列错切）；③ 满高墨迹（行 0..97）→ shift = 0，输出与输入逐字节相同；④ 偏心鱼 + 贴边尾尖 → shift 被钳住，alpha 总和不变（无像素丢失） | — |
| T06 | A | moyu gl.js | M `shared/parts-library/moyu/gl.js`（必要时 `art.js`） | `createRenderer(canvas,…,opts)` 增 `opts.gl`（外部上下文：跳过 getContext、`resize` 不写画布尺寸、`dispose` 不 loseContext）；`fish()/drawStrip2D()` **撤回逐段几何半宽**，`hh` 回到循环外 `BODY.half·s·k`（原生路径）；**`widths[i] = ribbons[i]`（本地单位，不除以 14）逐段传入**（§2.3 裁决 v3 / §8.4） | — | 原生鱼（无 ribbons）截图与改前逐像素一致 | — |
| T07 | A | koi-pond 宿主模式 | M `shared/parts/koi-pond/index.ts` | `setKoiHost()`；`KoiHost`/`KoiHostEnv` 类型；`mode:'paper'|'garden'`；cue 新头 `room:`；`update/draw/resize/setLod/dispose` 分流；`describe()` 暴露 `{mode,lod,season,weather}`；URL 加 `?weather=` 别名 | T06 | A2 模板 koi（无 host）行为不变：`verify:a2`、`verify:stage` 绿 | — |
| T08 | B | Garden 宿主化 | M `sites/koi/garden.ts` | 删 `loop/raf/performance.now`、`:400` 自建 renderer 改 `GL.createRenderer(canvas,…,{gl})`、删 30 fps 节流；导出 `createGardenHost(env): KoiHost`；`render(t,dt)`、`resize(w,h,dpr)`、`setLod` 按 2.1 表、`enter/leave`、`dispose` 链；`pause()` 改名 `leave()` | T07, T04 | `sites/koi` 内 `grep requestAnimationFrame` 仅剩 attach 的 onFrame 用法 | — |
| T09 | B | attach 房间切换重写 | M `sites/koi/attach.ts` | `setRoom`：不再 `stage.stop()`，改 `cue('room:garden')` + 壳层显隐；删 `setRenderScale(1)/setAutoScale(false)` 两次硬重置；`whenPartReady()` + cue 重发；URL `?s=` `?weather=`（`?seed=` `?rain=` 兼容，`?weather=` 同时映射两房间词表）；共享季节写 `pond.season` | T07, T08 | `tests/koi-loop.mjs` 上下文/rAF 断言绿 | attach ① |
| T10 | B | attach E1 + Paper 文案 | M `sites/koi/attach.ts` | 名牌用 `onFrame` 的 t；cast 按钮 44px；`user-select:none`；dialog `aria-labelledby`；`:30-44` label 并入 `copy.mjs`；删 console 日志；Paper 所有串 → `COPY.koi.paper.*`；`pagehide` → `handle.dispose()` | T02, T09 | `tests/koi-copy.mjs` ① 对 attach.ts 绿 | attach ② |
| T11 | B | One Cast 重做 | M `sites/koi/garden.ts` | 六态机改 dt 计时；抛竿→咬钩 4–12 s；按住收线；删 2.6 s / 12 s 超时；`body.dataset.cast` | T02, T08 | `tests/koi-loop.mjs` 时间窗断言绿 | garden ① |
| T12 | B | 放生确认 + 季节 + Snow + Garden 文案 | M `sites/koi/garden.ts`、`garden-ui.html` | 放生二次确认 dialog；读 `pond.season`；Weather Snow 档接 `COPY.koi.terms.weather.snow`；`:32-72/:216-218/:268/:297-321/:641-666/:886/:1074/:1169-1195` 全部 → `COPY.koi.garden.*` | T02, T04, T11 | `tests/koi-copy.mjs` ① 对 garden.ts 绿 | garden ② |
| T13 | B | Album / Firsts / 导入 / 缓存 | M `sites/koi/garden.ts` | Firsts 展示 `fmt(firsts.<key>,{date})`；导入记当季 `import` First；食量榜；`backgroundCache` 限 2 + 预解码下一季；投喂/改名/放生 toast 走 copy | T12 | Garden 全流程截图 0 CJK | garden ③ |
| T14 | C | 画鱼对话框 | N `sites/koi/draw-dialog.ts`、M `sites/koi/draw-ui.css` | §2.3 对话框模块；pointer 采样 ≥ 6 px；两遍描边；橡皮；校验 ≥ 2 笔 & ≥ 3%；预览 onFrame + 100 ms 防抖；`aria-labelledby`；发 `koi:draw:submit` | T02, T05 | 打开对话框画 3 笔预览可见；关闭后 `onFrame` 回调注销 | — |
| T15 | B | 画鱼入口 + 入池过渡 | M `sites/koi/attach.ts`、`garden-ui.html` | `#draw-fish` 入口（桌面案上 / 移动 dock）；`firsts.visit` 刚写入时脉冲 2.5 s；监听 `koi:draw:submit` → `GardenFishSave{art,...}` 写入 → CSS 过渡 → `setRoom('garden',{enterFish})`；`firstDrawn/firstDrawnSwim` | T10, T14 | `tests/koi-draw.mjs` 用例 1 绿 | attach ③ |
| T16 | B | Garden 手绘鱼 + Album 页 | M `sites/koi/garden.ts`、`garden-ui.css` | `addDrawnFish`；`fishSprite/keyFor/writeFish/fishFromPond/openFishPanel`（收回纸页）；投喂墨色粒子；池满 60 含手绘；Album「画过的鱼」页 + 放回池塘 | T06, T13, T04 | `tests/koi-draw.mjs` 六条绿 | garden ④ |
| T17 | D | 文档口径 | M `docs/KOI-ONE-POND-BUILD.md`、`docs/COPY-SITES.md`（术语表节） | Garden 单零件口径、菜单 14 项现状、URL 新旧名、存档 v2 | T02 | 文内引用的键/参数与代码一致（`koi-copy.mjs` ④ 顺带校验） | — |
| T18 | E | CDP 前置脚本工具 | N `tests/lib/with-prelude.mjs` | §2.4 计数前置脚本；缺产物退出码 2 | — | 对现产物跑出 `webgl2=1` | — |
| T19 | E | 文案静态门 | N `tests/koi-copy.mjs` | §2.2 ①–④ | T02 | 绿 | — |
| T20 | E | 存档单测 | N `tests/koi-save-v2.mjs` | §2.4 | T04 | 绿 | — |
| T21 | E | 画鱼门 | N `tests/koi-draw.mjs` | 设计稿 §8 六条 + 「圆鱼 vs 扁鱼」截图用例（FR-SWM-003 验收原话：入池后剪影半宽曲线差异可见）+ 「眼睛圆点不变成竖条」断言（平移后 14 px 圆点宽高 ∈ [13,15]），用 `browser.mjs` 不用 Playwright | T16, T18 | 绿 + 5 张证据图（含 `pond-round-vs-flat.png`） | — |
| T22 | E | 循环/上下文/玩法门 | N `tests/koi-loop.mjs` | §2.4 koi-loop 行 + One Cast 时间窗 + URL 等价 + 季节共享 | T09, T11, T12, T18 | 绿 | — |
| T23 | E | 文案运行时门 | N `tests/koi-runtime-copy.mjs` | §2.2 运行时门 | T10, T12, T14, T18 | 绿 | — |
| T24 | E | 脚本接线 | M `package.json` | `verify:koi-draw`、`verify:koi-loop`、`verify:koi`（build → T19/T20 → T21/T22/T23） | T19–T23 | `npm run verify:koi` 绿 | — |
| T25 | E | 全量回归 + 证据 | — | `verify:sites` `verify:site`（koi 10 条）`verify:stage` `verify:koi-keep`（6 条）`verify:a2`；重截 koi 截图 | 全部 | 全绿；产物 CJK 可见字符 = 0 | — |

**并行分组**：第一波 T01–T06、T18 互不相干可并行；T07→T08 必须串行；之后 T09 ∥ T11 ∥ T14；T12 在 T11 后、T13 在 T12 后（同 garden.ts）；T10 在 T09 后、T15 在 T10 后（同 attach.ts）；T16 最后动 garden.ts；T19–T23 可在各自依赖满足后并行；T24/T25 收尾。

## 4. 工作包（按文件所有权）

| 包 | 文件清单 | 出口条件 |
|---|---|---|
| A 零件与渲染库 | `shared/parts/koi-pond/index.ts`、`README.md`、`shared/parts-library/moyu/gl.js`、`art.js`、`shared/parts-library/**/manifest.json`、`shared/sites/build.mjs` | T01/T06/T07 完成；无 host 时行为与改前一致 |
| B 站点 attach + Garden | `sites/koi/attach.ts`、`garden.ts`、`garden-ui.html`、`garden-ui.css` | T08–T13、T15、T16 完成；`grep -n "requestAnimationFrame\|getContext" sites/koi` 为 0 |
| C 存档 + 画鱼 | `sites/koi/pond-save.ts`、`ink-fish.ts`、`draw-dialog.ts`、`draw-ui.css` | T04/T05/T14 完成；`koi-save-v2` 绿 |
| D 文案 + 文档 | `docs/COPY-SITES.md`、`shared/sites/copy.mjs`、`docs/KOI-ONE-POND-BUILD.md` | T02 先于所有 B/C 任务交付；T17 收尾 |
| E 测试 + 门 + 脚本 | `tests/koi-*.mjs`、`tests/lib/with-prelude.mjs`、`package.json`、G3 门脚本 | T18–T25；`npm run verify:koi` 绿 |

跨包只读依赖：B/C 只**消费** D 的键（键集在 §5 冻结）；B 依赖 C 的 `PondSave v2` 字段名（§5）；E 依赖 B 的 `body.dataset.*`（§5）。

## 5. 共享约定（并行无需商量）

- **cue 动词（koi-pond）**：`season:<spring|summer|autumn|winter>`、`weather:<dry|drizzle|rain|snow|sunny|cloudy>`（旧 `rain:` 保留）、`room:<paper|garden>`、`style:/mode:/cam:/floor:/music:<现有枚举不变>`、`sound:toggle`、裸 `ripple|reset|release`。无 payload，幂等。
- **事件名**：`koi:sound`、`koi:music`（零件→站点，已有）、`koi:save`（已有）、`koi:draw:submit`（detail `{art: Art, name: string, by: string}`）、`koi:host`（仅注册兜底，detail `{factory}`）。
- **KoiHost 接口**：`{ render(t:number, dt:number, frame:WorldFrame):void; resize(w,h,dpr):void; setLod(lod:'low'|'high'):void; describe?():Record<string,unknown>; dispose():void }`；`KoiHostEnv = { canvas: HTMLCanvasElement; gl: WebGL2RenderingContext; threeRenderer: { resetState():void } }`。host **禁止**：`getContext`、写 `canvas.width/height`、`requestAnimationFrame`、`loseContext`。
- **存档 v2**：`PondSave{ version:2; season; paper{weather,fishName,fishPalette,fishSeed,fish:GardenFishSave[]}; garden{weather,night,names,turtles,crabs,butterflies,sound,fish[]}; album{ firsts:Record<key,ISO>, casts, keeps, releases, releasedFish, lastCastAt, drawings:string[], stats:Record<string,number> } }`；`GardenFishSave` 增 `art?, genome?{body:'drawn'|'koi'}, parents?:[id,id]|null, generation?, album?`；firsts 键：`visit, import, drawn, drawnSwim, migrated`。localStorage 键名仍为 `koi-pond-v1`。**2026-12-02 起 `paper.fish` 只装 Paper 纸面画出来的鱼**（与 `garden.fish` 同一套 `fishOf` 校验、上限 60），`album.drawings` 只索引 Garden 那一池；`importPondText()` 的名字校验扫 `fish` / `garden.fish` / `paper.fish` 三池。
- **copy 键前缀**：`paper.*`（菜单/季节条/名牌/按钮）、`garden.*`（dock/开关/toast/鱼面板/dialog）、`cast.*`（六态文案）、`album.*`、`draw.*`、`terms.*`（season/weather/room/fish 默认名）、`firsts.*`（说明句，含 `{date}`）。
- **测试可读状态**：`body.dataset.room | cast | season | weather | lod`（站点每帧/每次变化写）。
- **URL**：`?s=`（seed，`?seed=` 兼容）、`?weather=`（`?rain=` 兼容；Paper 词表 dry/drizzle/rain/snow，Garden 词表 sunny/cloudy/rain/snow，`snow` 两边同义，`sunny|cloudy` 映射 Paper `dry`，`drizzle` 映射 Garden `rain`）。

## 6. 风险与「待实现方核实」（≤ 10）

| # | 风险 / 待核实 | 兜底 |
|---|---|---|
| 1 | moyu `createRenderer` 请求的上下文属性（alpha/antialias/premultipliedAlpha）与 three 建的不一致，Garden 混合/透明异常 | 以 three 的属性为准调 moyu 的 clear alpha/blend；仍不行则 three 建上下文时按 moyu 属性建 |
| 2 | moyu `renderer.resize()` / `dispose()` 是否写画布尺寸、是否 loseContext —— **待核实** | T06 加 `external` 标志一律跳过 |
| 3 | 站点能否 import `shared/parts/koi-pond/index.ts` 并保证同一模块实例 —— **待核实** | `koi:host` 事件注册 |
| 4 | `handle.snapshot()` 是否含逐零件 ready —— **待核实** | `stage.order` + `readinessInfo()`，再退固定延时 |
| 5 | `?s=` 种子如何到达 stage（`shell.ts` 是否读 URL）—— **待核实** | 站点启动时 `handle.config.seed` / 重建 handle |
| 6 | G3 门脚本位置与 legal comment 中文 —— **待核实** | 若 legal comment 含 CJK，esbuild `legalComments:'none'` 或改注释 |
| 7 | 删 `setAutoScale(false)` 后 `verify:site` 若断言 renderScale=1 会红 | 断言改为 `state!=='degraded'` |
| 8 | Garden 真实 costMs > 8.5，弱机 fps 下降 | governor 自动降 renderScale + LOD 表；T22 采样不达 50 fps 再加「隔两帧」 |
| 9 | `ctx.filter` 不可用的 WebView | 设计稿 §10 能力检测跳过模糊 |
| 10 | 现有存档 Firsts 中文说明在 Album 可见 | T04 迁移只留日期；运行时门 T23 覆盖 Album 页 |
| 11 | 逐段半宽 ribbons²/14 双重压缩（sprite 原样 + 几何按 ribbons 压一次，A 包实测）；v1 修法「逐列拉伸填满 98」又把眼睛拉成竖条（C 包实测） | §2.3 裁决 v3：sprite 原样 + 整体纵向平移到脊柱（单一常数，不缩放、不逐列），条带几何固定 `BODY.half`，ribbons 只喂 `light.widths`；T05 三条断言 + T21 圆鱼 vs 扁鱼 / 圆点不变形 |

## 7. 本轮验收口径（机器/截图可判）

1. `npm run verify:koi` 绿（静态门 + 存档单测 + 画鱼门 + 循环门 + 运行时文案门）。
2. `tests/koi-loop.mjs`：进 Garden → 回 Paper ×3 后 webgl2 上下文 = 1、loseContext = 0、Garden 每 vsync rAF 注册数 − Paper = 0、`snapshot().state !== 'degraded'`。
3. `tests/koi-copy.mjs` ① + G3 门：产物解码 `\uXXXX` 后可见 CJK = 0；`sites/koi/**` 字符串字面量 0 CJK。
4. `tests/koi-runtime-copy.mjs`：Paper / Garden / Album / 三个 dialog 截图与 DOM 文本 0 CJK，且全部命中 `COPY.koi`。
5. One Cast：按住后 `bite` 在 [3.5, 12.5] s 出现；按住 20 s 不出现超时失败态。
6. 放生：点击 Release 出现确认 dialog，取消后鱼仍在 `garden.fish`。
7. `?s=7&weather=snow` 与 `?seed=7&rain=snow` 的 `body.dataset.season/weather` 相同；在 Garden 改季节回 Paper 后 `data-season` 一致。
8. `docs/evidence/koi-draw/` 4 张图存在，`tests/koi-draw.mjs` 六条绿；`verify:stage` `verify:a2` `verify:koi-keep` 不退化。

## 8. 实现期裁决与决定（2026-12-01，追加；与上文冲突时以本节为准）

### 8.1 架构师裁决：逐段半宽 = 几何半宽 + sprite 逐列纵向归一化

> ⚠️ **本小节（裁决 v1）已被架构师裁决 v3（定稿）取代**，以 §2.3 的裁决小节与 §8.4 为准：sprite 保持纸面原样（只做整体纵向平移，不缩放、不逐列），条带几何固定 `BODY.half`，gl.js 不再读 `light.ribbons`，`widths[i] = ribbons[i]` 仅作逐段受光遮罩。v1 的「逐列纵向归一化」实测会把身上的点、眼睛拉成竖条，故作废；保留在下文仅作根因记录。

- **结论**：`light.ribbons` 决定几何半宽（圆鱼 / 扁鱼入池后形状必须可辨）。依据：PRD FR-SWM-003（`docs/KOI-DRAW-FISH-PRD.md:79`）「逐段半宽（用户画的轮廓决定胖瘦）」，验收「画一条圆鱼与一条扁鱼，入池后半宽曲线差异可见」；设计稿 §1「纸面即鱼身，所画即所游」。
- **根因**：原实现 sprite 保留原始墨迹高度，几何又按 ribbons 压一次 → 乘两次（60% 高的鱼显示 8.4²/14 ≈ 5，细尾消失）。
- **改法（C 包 `sites/koi/ink-fish.ts` `rasterize()`）**：描边之后、返回之前做逐列纵向归一化——每列 x（步长 2 px）取 alpha > 24 的 top / bottom，`mid = (top + bottom) / 2`、`sc = 98 / (bottom - top)`，对 mid、sc 做 ±4 列平滑，空列保持透明；用 `drawImage(canvas, x, 0, 2, 98 → x', 49 + (y - mid) · sc)` 重采样，使每个有墨列的包络都填满 98 px。`sampleRibbons()` 仍对 warp 前的 alpha 计算，钳制 [3.5, 14] 不变。
- **核算**：几何 1 sprite px = 2·ribbons·sk / 98 世界单位 → 墨迹 98 px 显示 = 2·ribbons·sk = 纸面墨迹高 × sk（1:1）；60% 高的鱼显示 ±8.4（= 原生 60%），细尾钳到 3.5 仍可见。
- **T05 完成判定追加**：warp 后每个有墨列的包络高度 = 98 ± 2 px，空列 alpha = 0；warp 耗时 ≤ 10 ms。
- **T06 口径修正**：moyu `gl.js` 取 `widths[i] = ribbons[i]`（本地单位，**不除以 14**）；`hh = ribbons[i]·s·k`。索引口径以 C 包为准：`ribbons[i]` 对应脊柱点 i，i = 0 是鼻尖（sprite 右侧，鱼朝右），i = 15 尾根，第 16 个脊柱点复用 `ribbons[15]`；`[]` 或缺失回退 `BODY.half`。
- **T21 追加**：「圆鱼 vs 扁鱼」截图用例（FR-SWM-003 验收原话）。

### 8.2 主理人决定（依据 A 包报告）

- **koi 的 depth 钉不动**：manifest 保持 D1、`tests/verify-provenance.mjs:42` 保持 D3。理由：改钉放宽与 `docs/ARCHITECTURE-REUSE.md:506-517` 冲突；升 D3 需过 7a / 7c / 9，是 T-R03 的工作，不在本轮。达标口径 = 修掉 surface.js bytes 后两道门**退出码 0**（⏳ 预期红不计失败）。
- **moyu 不登记 manifest**：登记会牵动 `tests/verify-parts-assembly.mjs:569` 与 `tests/verify-reuse-wording.mjs:221` 的「L3 = 8」硬断言与「L3 恰好 8」的文档口径，且 moyu 无 LICENSE、无 `index.ts` 入口，不该由本轮自评等级。保持「⏳ 未登记目录 = [moyu]」预期红；manifest 草稿留在交付记录里，登记与定级另开任务。

### 8.3 主理人决定（事实由主理人 2026-12-01 实测）

- **事实**：① 仓库里没有自动的 CJK 门——`grep -rnE "CJK|cjk|u4e00" tests shared/sites tools package.json` 零命中，MANUAL-QA G3 只是人工条目；② 当前 `dist/koi/index.html`（未迁移版）脚本体内转义 CJK 1,965 个、字面 CJK 2 个；③ `shared/stage/stage.ts:239-260` `detectCapabilities` 建一次性离屏画布取 `webgl2` 上下文探测能力后不释放（该上下文只用于一次判断，没有被复用）。
- **G3 门口径（决定）**：由 `tests/koi-copy.mjs` 实现，硬断言三条——(a) 产物标记解码 `\uXXXX` 后 CJK = 0；(b) `sites/koi/**` 与 `shared/sites/copy.mjs` 的字符串字面量 0 CJK；(c) 运行时门 `tests/koi-runtime-copy.mjs`：各状态 DOM 可见文本 0 CJK 且全部命中 `COPY.koi`。`shared/stage`、`shared/sites/shell.ts` 等公共底座里的 throw / 降级明细文案（不上屏）在 T19 里**按来源分组报数、不断言**；要不要给公共底座报错文案去中文，另开任务由用户定。
- **stage 能力探针释放上下文（决定）**：`detectCapabilities` 探测后调 `getExtension('WEBGL_lose_context')?.loseContext()` 释放该离屏上下文（1 处改动，动到四站共用底座，收尾必须跑完整 `verify:stage`）。验收口径随之改为：启动后 `data-gl-webgl2-all = 1`，切房 ×3 仍为 1；`lose` 计数启动时为 1（探针），之后不再增加。

### 8.4 架构师定稿：画鱼 sprite 归一化路线 = 常量几何 + sprite 原样 + 整体纵向平移（不做任何缩放）

**结论**：在主理人给的三条路线里选 **(B) 的收紧版**——几何常量（条带按 `BODY.half`），sprite **不缩放**（既不逐列拉伸，也不做全局缩放），只做一次**整体**纵向平移把墨迹包络中心（按列包络高度加权）对到脊柱 y = 49；`ribbons[i]` 只作 `light.widths` 逐段受光遮罩。(A) 维持逐列 warp 否决；(C) 折中拉伸否决——两者都会改变纹理内部形状，而「不拉伸」已经同时满足 1:1 与 FR-SWM-003。

**依据**：① PRD:79 FR-SWM-003 验收「圆鱼 vs 扁鱼半宽曲线差异可见」；② 设计稿 §1「纸面即鱼身，所画即所游」；③ 条带 ±14 本地单位 = 98 px，所以 sprite 原样 + 常量几何 → 显示半高 = 纸面墨迹半高；④ 主理人提的「全局缩放（最大包络 → 98）」**不采用**：若只纵向缩放，每条鱼都被拉到满高，圆鱼扁鱼不再可辨；若等比缩放，鱼被横向放大到出格裁切（鼻尖 / 尾根）。⑤ 逐列平滑居中（v2）也不采用：`midS(x)` 有梯度时 14 px 的点会被错切成斜椭圆；单一常数平移零形变。

**改法（各包）**：
- A（`shared/parts-library/moyu/gl.js`）：`fish()` 删 `rb`/`ribbonHalf()` 几何分支，`hh` 回到循环外 `BODY.half * s * k`；`drawStrip2D()` 去掉 `ribbons` 形参，`hh` 常量；**保留** `light.widths[i]` 逐段传入。T06 完成判定不变（原生鱼逐像素一致 + external gl 三项）。
- C（`sites/koi/ink-fish.ts`）：`warpEnvelope` → `centerEnvelope(data,w,h)`：按 §2.3 算法 1–5 做**单一 shift**（`shift = clamp(49 − midW, −topMin, 97 − bottomMax)`），无逐列差异、无缩放；`rasterize()` = `inkCanvas()` → `centerEnvelope` → blur；`ribbonsFromAlpha()` 钳制 [3.5,14] 不变；头注释契约按 §2.3 写。T05 单测四条见 §3 T05 行。T14（对话框）不依赖本裁决，可先做。
- E（断言）：Node 四条 = T05 的 ①–④；CDP（`koi-draw.mjs`）= `rasterize()` 后按列包络高度加权的中心 ∈ [47,51]、「圆鱼 vs 扁鱼」截图（`pond-round-vs-flat.png`）、「14 px 圆点平移后宽高 ∈ [13,15]」。
- B（`garden.ts`）：`light = { widths: f.art.ribbon, metal: 0, gloss: 0.2, … }`，**不传 `ribbons`**；其余 `fishSprite / keyFor / writeFish / openFishPanel` 不变。

**取舍备注**：画得小的鱼入池就是小鱼（成长由 `sim` 负责）；「最小入池尺寸」若日后需要，另开 P1 做等比整体缩放并校验不出格。

