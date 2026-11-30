# Koi × MoYu 单 HTML 与钓鱼玩法评估

> 2026-11-30 · 决策版
> 状态：结论已落地；实施记录与验证见 `docs/KOI-ONE-POND-BUILD.md`。
> 输入：现有 `/koi`、MoYu 素材/源码、微信公众号「像素垂钓」复盘文章。
> 文章：`https://mp.weixin.qq.com/s/FK8Bw8y4andTL_t1RDZSzg`
> 结论先行：**单 HTML 可以做，且是最优产品形态；但“单 HTML”不等于“单 canvas”。** 在现有舞台上，最优解是 **一个 HTML 文件、一个 URL、两个 canvas、任意时刻只有一个渲染器在跑**，而不是把 Paper 和 Garden 硬塞进同一个 GL 画布。

---

## 1. 先把“单 HTML”定义清楚

“一个 HTML”有三种不同强度的要求，代价差很大：

| 定义 | 内容 | 代价 | 是否推荐 |
|---|---|---|---|
| A. 单文件、单 URL、零外部请求 | 所有 JS/CSS/1080p 素材/音频都内联；一个 `index.html` 可独立打开 | 首包约 4.6–5.2MB；构建要加素材内联 | **推荐** |
| B. 单页面、单 URL，素材仍外置 | 一个 HTML + `assets/` 目录；Garden 素材切换时再加载 | 首包小，但不是“一个文件”，且破坏当前 `zero external request` 约束 | 备选 |
| C. 单 canvas | Paper 和 Garden 共用同一个 GL 画布/上下文 | 两套 renderer 必须合并；工期 +8–12 天，风险高 | **不推荐** |

本评估默认 **A**：一个可独立打开的 HTML 文件，符合仓库现有的单文件、零外部请求产品约束。

---

## 2. 现状约束：为什么不能“两个 world 零件并排”

这不是审美判断，是当前舞台的硬约束：

- `shared/stage/stage.ts` 的 `validateParts()` 明确禁止第二个 GL 通道：
  - `E_MULTI_GL`：`GL 通道整场唯一（gl 与 world 共用同一块画布/上下文）`。
- 现有 `/koi` 已经占用了唯一的 `world` 通道：`shared/parts/koi-pond/index.ts` 创建了一个 `THREE.WebGLRenderer`，跑 zz85 的三条路径。
- 当前 `/koi` 产物是一个单 HTML：`dist/koi/index.html` 618,924 B；`shared/sites/build.mjs` 明确要求 `dist/<slug>/index.html` 单文件、零外部请求。
- `shared/sites/build.mjs` 的站点装配是一次性 `boot(parts)`；没有“运行中替换 world 零件”的 API。

所以：

1. 把 `koi-pond` 和 `koi-garden` 作为两个 `world` 零件塞进同一个 `boot()` → 构造期直接 `E_MULTI_GL`，不是运行期卡顿。
2. 用 iframe 把 MoYu 原站嵌进来 → 是“一个 HTML 外壳 + 第二个文档”，不是单文件，也会带来焦点、指针、音频、存档和零请求问题。
3. 把两套 renderer 合进一个 canvas → 需要重写 MoYu 的 raw WebGL2 水体，或把 zz85 的 Three 管线改造成双场景；这是另一个工程，不是“加一个房间”。

---

## 3. 方案比较

| 方案 | 单文件 | 单 canvas | 复用现有代码 | 视觉上限 | 风险 | 结论 |
|---|---|---|---|---|---|---|
| **A. 单 HTML + 双 canvas + 单活动渲染器** | 是 | 否 | Paper 原样；Garden 原样跑 MoYu | 高 | 中 | **推荐** |
| B. 单 HTML + 单 canvas + 统一 renderer | 是 | 是 | 两套都要改 | 中高 | 高 | 不推荐 |
| C. 两 HTML（v2 的两个房间） | 否 | 否 | 最高 | 最高 | 低 | 仅在“单 HTML 不是硬要求”时保留 |
| D. 单 HTML + iframe 嵌 MoYu | 是（外壳） | 否 | 最高 | 高 | 中高 | 不做 |
| E. 单 HTML + Garden 只用 Canvas 2D 回退 | 是 | 是 | 中 | 低（失去水体/焦散） | 低 | 不做 |

**A 的核心：**
- 保留 `#stage`（2D 壳/纸面）和 `#gl`（Paper 的 world）不动；
- 在页面里新增一个 `#garden`（WebGL2）画布，默认隐藏；
- `sites/koi/room.ts` 做房间管理：
  - `paper`：`handle.stage.start()`，`garden.pause()`；显示 `#stage/#gl`，隐藏 `#garden`；
  - `garden`：`handle.stage.stop()`，`garden.start()`；隐藏 `#stage/#gl`，显示 `#garden`；
  - 同一时刻只有一个 `requestAnimationFrame` 在跑；
  - 切换时把指针、焦点、菜单状态收敛，不让两个输入系统同时响应。
- 这不是“两个 app 并排”，而是 **一个 HTML 里的两个房间**；共享 `PondSave`、`PondAlbum`、`Firsts`，H1/hook 仍是同一套产品语言。

**A 的代价：**
- 两个 WebGL 上下文（一个 Paper Three，一个 Garden raw WebGL2）。浏览器允许，但必须：
  - 非活动房间 `stop()`，不空转；
  - `#garden` 隐藏时释放或至少不保留大纹理；
  - 移动端低画质只保留一个季节图；
  - 切换回 Paper 时调用 `renderer.resetState()` 或重建 Paper renderer，避免 Garden 的 raw GL 状态污染 Three。
- 这些是可控的，但需要真机验证；比硬合并两套 renderer便宜得多。

---

## 4. 单 HTML 的体积账

### 4.1 素材

网页包当前是 `assets/koi-moyu/`：

| 类别 | 二进制 | Base64 后 |
|---|---:|---:|
| 4 张 1920×1080 WebP | 1,795,604 | 2,394,140 |
| 4 张 320×180 缩略图 | 126,633 | 168,844 |
| 荷花/漂浮花叶 PNG+JSON | 561,115 | 748,156 |
| 3 段 Opus | 222,857 | 297,144 |
| **合计** | **2,706,209** | **3,608,284（约 3.44MB）** |

加上 `app-icon.png` 约 0.10MB（可选 favicon），当前 Paper HTML 618,924 B，Garden 代码（MoYu 五模块 + 新 UI/房间管理，压缩后约 0.3–0.6MB）：

- **单 HTML 估算：约 4.6–5.2MB**；
- 目标门：**≤6MB**，不把 4K PNG/JPEG 放进 HTML；
- 4K 只在 `_third_party/derived/desktop/`，给 `Koi Desk`，不进网页。

### 4.2 首屏与解码

单 HTML 的代价是“所有字节先到”，但不是“所有图片先解码”：

- HTML 解析时只持有 base64 字符串；
- Paper 先启动，`#stage` 首屏不需要 Garden；
- 第一次切到 Garden 才 `Image.decode()` 当前季节 + 预解码下一季；
- 音频默认静音，首次用户手势后才解码；
- 最多缓存 2 张季节图，切季旧图保留到过渡完成。

这样可以做到：**单文件 5MB，但 Paper 首屏仍然是 619KB 级别的启动路径**（只多了字符串解析，没有多一次网络请求）。

### 4.3 构建方式

当前 `build.mjs` 只接受 `loader: 'ts'`；要单文件内联，需要二选一：

1. 给 `assets/koi-moyu` 生成一个 `assets.generated.ts`，导出 base64/data URL 常量；
2. 在 `esbuild` 里给 `.webp/.jpg/.png/.opus` 配 `dataurl` loader，并让 Garden 模块直接 import。

推荐 **1**：生成物可审查、可校验 hash；构建脚本不依赖 esbuild 的隐式 loader 行为，离线也能复现。

同时保留 `tests/site-build.mjs` 的零外部请求断言：HTML 里不允许出现 `src=`/`href=http`；所有素材都是 `data:`。

---

## 5. 钓鱼玩法拆解

文章里的「像素垂钓」不是 Koi 的竞品，它是一个**反游戏化的钓鱼小游戏**。它的真正卖点不是“钓鱼”，而是“没有压力”：

| 文章事实 | 对 Koi 的启发 | 是否照搬 |
|---|---|---|
| 没有倒计时，想钓多久钓多久 | 与 `/koi` 的“看鱼”一致 | **保留** |
| 没有失败，鱼跑了就再抛一竿 | 与“无失败”一致 | **保留** |
| 没有体力、没有强制广告、没有内购 | 与 Koi 的“无货币/无广告”一致 | **保留** |
| 钓上来可以卖金币，或放生攒功德/彩蛋 | 会引入经济与奖励循环 | **不搬** |
| 4 个钓点、21 种鱼 | 内容量/收集压力，且会分散“一个池塘” | **不搬** |
| 像素风小湖、白天黑夜、下雨 | 氛围可借，但画风与 4K 锦鲤池冲突 | **只借氛围，不搬像素** |

**判断：** 钓鱼值得融合，但只能是 **Garden 里的一个“单竿仪式”**，不能是第二个游戏、不能是抽卡/金币/图鉴系统。

---

## 6. 融合设计：`One Cast`（一竿）

### 6.1 产品规则

- **只在 Garden**：Paper 不出现鱼竿、浮漂、按钮；Paper 仍然是“看鱼”。
- **入口**：`MENU → Cast`；进入后水面出现一根竹竿/一缕线，不新增常驻 HUD。
- **一竿**：一次抛竿、一个浮漂、一条“访客鱼”；没有 4 个钓点、没有 21 种图鉴。
- **无计时/无体力/无失败**：不咬钩就再抛；鱼跑了不算失败，不扣任何东西。
- **无货币/无出售/无功德值**：钓到后只有两个选择：
  - `Keep`：如果池子 <60 尾，加入 `PondSave`，可命名；
  - `Release`：鱼跳回水里，只记录 `Firsts.firstRelease`，不给金币/积分/彩蛋。
- **访客鱼**：不是现有 24–60 尾居民；是 `core.js` 的 7 花色 + 当季限定色，钓到前不写入存档。
- **不做收集压力**：没有“图鉴全收集”，没有“每日一条”，没有“连续钓鱼奖励”。
- **视觉**：不搬像素风；用 MoYu 的程序化鱼 + Koi 的墨色浮漂/竹竿，水面涟漪沿用 Garden 的 WebGL2 水体。

### 6.2 互动

状态机：

```
idle
  → cast（按住/拖拽，线抛出，浮漂落水）
  → wait（浮漂轻晃；4–12s 随机；可随时收竿）
  → bite（浮漂下沉，水面圆环）
  → reel（按住收线；鱼会左右挣，松手放线；没有倒计时）
  → caught（鱼到岸边；Keep / Release）
  → idle
```

- **没有失败条件**：收线太早或线松，鱼游走，回到 `idle`；再抛即可。
- **手机**：整屏按住/松开，不需要精确点小鱼；44px 以上触控目标。
- **声音**：落水 `plop`、线紧 `tension`、鱼尾 ` splash`；默认静音，首次手势后开启。
- **相机**：Garden 的 2.5D/俯视；钓鱼时轻微推近，不切独立场景。

### 6.3 代码落点

```
sites/koi/
  room.ts                 # paper/garden 房间切换、共享 save、输入收敛
  garden/
    index.ts              # Garden app（独立 #garden canvas）
    fishing.ts            # One Cast 状态机（约 10–15KB）
    panels.ts             # My Koi / Food board / Album / Settings
shared/parts-library/moyu/
  core.js art.js gl.js scene.js audio.js   # ESM 包装，app.js 不搬
shared/pond/save.ts       # PondSave / PondAlbum
```

- `fishing.ts` 不新建 GL 通道，只操作 Garden 自己的 canvas 和 `PondSave`；
- 钓鱼只增加 1 个浮漂/1 条线/1 条访客鱼，性能开销可忽略；
- 与投喂共用指针时，`Cast` 激活期间暂停 `Feed`，退出后恢复。

### 6.4 分期

- **P1.5 · One Cast（2–3 个工作日量级）**：在 Garden 基线完成后加；先做“抛竿—等待—收线—Keep/Release”，再做季节访客和音效。
- 如果 P1 的 Garden 已经延期，钓鱼不能反过来拖 P1；它是增量，不是主路径。

---

## 7. 对 v2 方案的影响

| v2 | 本评估 |
|---|---|
| `/koi` + `/koi/garden` 两个 HTML | **一个 HTML `/koi`**；`?room=garden` 只是同一文件的初始状态 |
| 两个房间两个站点 | 一个站点、两个 canvas、一个活动渲染器 |
| Garden 单 HTML 4–5MB | 合并后单 HTML 约 4.6–5.2MB；门 ≤6MB |
| 只有 Paper/Garden | 增加 `One Cast`（P1.5） |
| `Koi Desk` 用 Garden 页面 | 不变；Desk 仍用 Garden 的 web 构建，4K 图外置 |

**不再做：**
- 不做 `/koi/garden` 独立路由；
- 不做两个 `world` 零件；
- 不做 iframe；
- 不做“一个 canvas 硬合并”；
- 不做钓鱼金币/功德/图鉴/4 钓点/21 种鱼/像素画风。

---

## 8. 风险与验收

| 风险 | 级别 | 处理 |
|---|---|---|
| 单 HTML 5MB 首包 | 中 | 只 1080p；Garden 资源延迟 decode；门 ≤6MB |
| 两个 GL 上下文 | 中 | 非活动房间 stop；切换时 resetState；移动端只留 1 季图 |
| 房间切换输入串扰 | 中 | `room.ts` 统一收敛 pointer/menu/focus；Garden 自己的 canvas 监听 |
| Garden raw GL 污染 Paper Three | 中 | 切换回 Paper 时 `renderer.resetState()`；必要时重建 renderer |
| 钓鱼变成“游戏” | 中 | 无货币/无图鉴/无每日；只有 Keep/Release + Firsts |
| 素材内联构建 | 低 | 生成 `assets.generated.ts`，hash 可校验；零外部请求断言 |
| 4K 误入 HTML | 高 | 构建门只允许 `assets/koi-moyu` 的 1080p/Opus；4K 路径在 `_third_party` |

**验收：**
- 一个 `dist/koi/index.html`，无外部 `src/href`；
- Paper 首屏仍是 H1 + hook + 画面；Garden 首屏仍是三层，控制只在 MENU；
- 切换 Paper/Garden 不黑屏、不双声、不双指针；
- Garden 24 尾、四季节、四天气、月相、生态有截图；
- 钓鱼：无倒计时/无失败/无货币；Keep/Release 都可用；刷新后 Keep 的鱼还在，Release 只记录 Firsts；
- 单 HTML ≤6MB；`verify:koi-keep` 不回归。

---

## 9. 结论

1. **最优解是 A：一个 HTML 文件、一个 URL、两个 canvas、一个活动渲染器。** 这满足“最好一个 HTML”，又不把两套 renderer 硬塞进一个 GL 上下文。
2. **单 canvas 不是更优，是更贵。** 它需要重写 MoYu 的 raw WebGL2 或 zz85 的 Three 管线，预计多 8–12 天，且同时威胁 Paper 的 12ms 与 Garden 的 30fps；除非你明确要求“物理上一个 canvas”，否则不建议。
3. **钓鱼值得加，但只做 `One Cast`。** 保留“无倒计时、无失败、无体力、可放生”；去掉金币、功德、4 钓点、21 种鱼、像素画风。它是 Garden 的 P1.5，2–3 天，不是第二个游戏。
4. **下一步**：先做 P0 的单 HTML 房间骨架 + Paper 四时；Garden 仍按 P1；钓鱼放 P1.5。若确认 A，我按这个结构开始改代码。

> 一句话：**一个 HTML 装两个房间，可以；一个 canvas 装两套 renderer，不值得。**
