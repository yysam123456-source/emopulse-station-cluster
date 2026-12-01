# KOI × Drawquarium 融合改造方案

> 状态：**方案（待拍板，未动代码）**
> 日期：2026-12-01
> 对象：`/koi` 单 HTML（Paper 水墨房间 + Garden 池塘 + One Cast + PondAlbum/Firsts + `pond.json`）
> 结论一句话：**不重做一个水族箱，而是在现有池塘里补上"从零画一条鱼 → 它真的活在水里 → 有血缘与后代 → 能被带走"这条链路；渲染层几乎零成本，因为它已经是"任意 sprite 沿脊柱摆动"。**

---

## 0. 先说结论

1. 视频里的游戏是 **《画个水族馆：鱼你箱绘》（Drawquarium）**，Steam app `4045480`，byKaleb 开发、rokaplay 发行，2026-11-13 发售，国区 ¥38（首发八折约 ¥30.4），754 篇评测 98% 好评，支持简体中文，有免费 Demo，最低配置 GTX 1060。它卖的不是"养鱼模拟"，是 **"我画的东西活了"** 这一下。
2. 它的机制里，**只有三件值得抄**：画鱼成真、任意图片导入、关系与后代。**三件不能抄**：金色鱼鳞（货币）、计时器/待办（倒计时）、多缸收集（数量驱动）——全部与 `/koi` 现有"无货币、无失败、无倒计时、单池塘"的基调冲突。
3. GitHub 上 **没有** 与 Drawquarium 同形态的完整开源实现。最接近的是 **DrawAFish.com（`aldenhallak/fishes`）** 和 **`ReiKama414/drawquarium`**，两者都做到了"画 → 游"，但都没有血缘、没有桌面壁纸。所以这次融合的价值不是抄成品，而是 **把"画—活—传"三段接进 Koi 的水墨语汇**。
4. 技术上有一个决定性的便宜：Garden 的 GL 渲染器本来就把每尾鱼画成 **16 段脊柱切片**（`BODY.segments = 16`，`gl.fish()` 沿 pose 铺条带）。任何 336×98 的 sprite 丢进 atlas，都会自动摆尾游动。**画鱼不需要新渲染器，只需要"把笔迹变成 sprite"和"把轮廓变成逐段半宽"。**
5. 建议分三期：**P0 画鱼闭环（本期可做）**、**P1 关系与后代 + 纸绘拍照导入**、**P2 造景 + 全屏观池 + 动态明信片**。桌面端壳（Wallpaper Engine / macOS / Android）按既有口径 **明确不做**。

---

## 1. 这条视频里的游戏是什么

### 1.1 身份（事实，多源交叉）

| 项 | 内容 |
|---|---|
| 中文名 | 画个水族馆：鱼你箱绘 |
| 英文名 | **Drawquarium** |
| Steam | app **4045480**（`store.steampowered.com/app/4045480`） |
| 开发 / 发行 | byKaleb（电影行业 3D 美术师）/ rokaplay |
| 发售 | **2026-11-13**（有免费 Demo） |
| 价格 | 国区原价 ¥38，首发八折约 **¥30.4** |
| 口碑 | 754 篇评测，**98% 好评** |
| 语言 / 配置 | 支持简体中文；最低 GTX 1060 |
| 标签 | 设计与插画 / 温馨惬意 / 放松 / 模拟 / 沙盒 / **桌面伴侣** / 手绘 / 生物收集 / 装饰 / 水底 3D / 生活模拟 |

视频正文（抖音分享页）与商店页描述一致：自己画一条鱼，不管画得漂不漂亮，放进水族箱就会活过来；喂食、布置水草；多条鱼会建立友谊或伴侣关系，还能生小小鱼；整个水族箱可以设成动态桌面。

### 1.2 它到底在卖什么

不是"养鱼"，是 **"我的手变成造物主"**。拆成四层：

1. **零门槛创作**：不要求画得像鱼。画歪了也算，甚至可以直接选现成小鱼。
2. **即时复活**：从静止的纸面到会摆尾的水里，中间只隔一次"放进去"。这个 2 秒的转变就是全部情绪价值。
3. **关系涌现**：鱼自己交朋友、结对、生小鱼。玩家不操作，只看"它们自己发生了什么"。
4. **存在感外溢**：能当桌面壁纸——你不看它的时候，它还在你电脑上活着。

### 1.3 为什么它能 98% 好评

- **没有失败**：画得丑不会扣分，不会被判"这不是鱼"。
- **没有压力**：没有饥饿惩罚、没有倒计时、没有体力。
- **有惊喜**：关系与后代是玩家没设计的，属于"涌现"。
- **有归属**：桌面壁纸把"我的缸"变成"我的桌面"。

这四条，`/koi` 已经有三条（无失败、无压力、有涌现的友谊与聊天），**独缺"从零创造"和"存在感外溢"**。本方案补前者；后者用"全屏观池"折中，桌面壳仍不做。

---

## 2. 可借鉴 / 不可借鉴（逐条判断）

| # | Drawquarium 的做法 | 对 Koi 的价值 | 决策 |
|---|---|---|---|
| 1 | 自己画一条鱼，放进缸里活过来 | **核心**：把"选鱼/命名/在鱼身上点画"升级为"从零画一尾" | **抄（P0）** |
| 2 | 可以选现成小鱼，不强制画 | 降低门槛；Koi 已有"随机一尾" | **已有，保留** |
| 3 | 画水草、石头、装饰（甚至画水雷、摩天大楼） | 造景自由度高，但会破坏池塘这张固定画布的构图 | **缓（P2，且只做池边小物）** |
| 4 | 上传任意 PNG（把孩子画作导进缸） | 情绪价值极高，尤其对家庭用户 | **抄（P1）** |
| 5 | 喂食、照顾 | Koi 已有九粒投喂、食量榜、成长 | **已有，不重复** |
| 6 | 金色鱼鳞解锁装饰 | 本质是货币/解锁经济 | **不抄**：与"无货币"冲突，用 `Firsts` + 季节墨色替代 |
| 7 | 多条鱼建立友谊、对手、伴侣，生小小鱼 | Koi 已有 `bestFriend` 与"鱼聊天"，**缺配对与后代** | **抄一半（P1）**：补配对、卵、孵化、遗传 |
| 8 | 整个水族箱设为动态桌面壁纸 | 留存核心，但属桌面端 | **不做（按既有口径）**；用"全屏观池 + 动态明信片"替代 |
| 9 | 专注工具（计时器、待办清单） | 桌面伴侣场景 | **不抄**：与"没有倒计时"直接冲突 |
| 10 | 收集图鉴 / 多缸 | 数量驱动 | **不抄**：Koi 是单池塘 + 档案驱动 |

**一句话原则**：抄"创造与涌现"，不抄"经济与压力"。

---

## 3. GitHub 同类玩法调研

### 3.1 检索过程（含失败记录，避免下次重复）

- `general_search` + `site:github.com` 的三条自然语言查询 **全部 0 结果**，并收到"本对话不要再调用"的提示。**结论：GitHub 仓库搜索不吃中文长句。**
- 改用 GitHub 连接器 `search_repositories`：`doodle fish sketch animation`、`fish swimming simulation boids webgl` 均 `total_count: 0`；`aquarium fish drawing canvas game` 返回的全是无关高星仓库（melonJS 等）。
- **有效做法**：单个英文词 + `in:name` / `stars:>N` / `topic:`。例如 `fish in:name language:javascript stars:>30`、`imagetracer`、`potrace javascript`、`drawquarium`、`aquarium topic:webgl`。

### 3.2 找到的项目

| 项目 | 星 | 许可证 | 它是什么 | 对本次的价值 |
|---|---|---|---|---|
| [LingDong-/fishdraw](https://github.com/LingDong-/fishdraw) | 2,557 | **MIT** | 程序化生成鱼的线条画，单文件、零依赖，输出 polyline / SVG / CSV / JSON，seed 字符串就是鱼名 | **高**：鱼形参数化的现成参考；可用于"引导线""示例鱼""太抽象时补鳍补尾" |
| [aldenhallak/fishes](https://github.com/aldenhallak/fishes)（DrawAFish.com） | 467 | **无 LICENSE 文件** | 浏览器画鱼 + ONNX 分类 + 共享鱼缸；`src/js/tank.js` 是完整的画鱼→游动实现 | **最高**：`drawWigglingFish()` 的竖切片正弦摆动、`cropCanvasToContent()` 的去白边，可直接借鉴算法 |
| [ReiKama414/drawquarium](https://github.com/ReiKama414/drawquarium) | 0 | **MIT** | 离线手绘水族箱，React + PixiJS + GSAP + Dexie(IndexedDB) + JSZip + Zod，导出 `.drawquarium` 备份，PWA | **高**：`engine/animation/deform.ts` 的 rig 变形（root/tail/dorsal + 行波 + 尾鳍独立旋转）；"导出文件做备份"的产品决策 |
| [jankovicsandras/imagetracerjs](https://github.com/jankovicsandras/imagetracerjs) | 1,550 | **Unlicense** | 位图转 SVG（JS） | **中**：P2 把笔迹转矢量，缩放不糊、可换色 |
| [kilobtye/potrace](https://github.com/kilobtye/potrace) | 347 | GPL-2.0 | Potrace 的 JS 移植 | **不引入**：GPL 传染，需要走 imagetracerjs |
| [googlecreativelab/quickdraw-dataset](https://github.com/googlecreativelab/quickdraw-dataset) | 6,795 | 数据集 | Quick, Draw! 的 5000 万张涂鸦 | **只做参考**：需模型，离线单 HTML 不划算 |
| [tonychuhai/Cove](https://github.com/tonychuhai/Cove) | 63 | **AGPL-3.0** | macOS 桌面上的活场景：能钓鱼的水族箱 + 兔子，Three.js | **只做产品参照**（桌面 + 钓鱼的组合），代码不可并入 |
| [refteen/aquarium](https://github.com/refteen/aquarium) / [CircuitGhost/neuralaquarium](https://github.com/CircuitGhost/neuralaquarium) | 0 / 4 | 无 / MIT | boids 鱼群 + GPU 水光 + 程序化声 | **行为与水面参考**：Koi 已有更强的实现，不搬 |
| [SebLague/Boids](https://github.com/SebLague/Boids) / [beneater/boids](https://github.com/beneater/boids) | 951 / 396 | MIT / 无 | 经典 boids 教学实现 | **不需要**：Koi 的 `PondSimulation` 已超出 |

### 3.3 三个真正能拿的东西（算法级，不是代码级）

**A. 竖切片正弦摆动（DrawAFish `tank.js`）**

```js
// 每 1px 一列，尾部区域按 t 递增的正弦偏移
const tailEnd = Math.floor(w * fish.peduncle)   // peduncle ≈ 0.4
for (let i = 0; i < w; i++) {
  const isTail = i < tailEnd
  const t = isTail ? (tailEnd - i - 1) / (tailEnd - 1) : 0
  const wiggle = isTail ? Math.sin(time * 3 + phase + t * 2) * t * 12 : 0
  ctx.drawImage(src, i, 0, 1, h, x + i + wiggle, y, 1, h)
}
```
价值：**任何静态图都能游**，不需要骨骼、不需要建模。缺点：1px 一列，鱼多时是 `w × n` 次 `drawImage`，移动端吃不消。

**B. rig + 行波变形（`ReiKama414/drawquarium` `deform.ts`）**

```ts
const body  = Math.sin(phase - dx * 0.009) * Math.min(1, Math.abs(dx) / 300) * 2.5
const tail  = dx < 0 ? Math.min(1, -dx / ((tailLength * rig.tailSize) / 0.28)) : 0
const bend  = Math.sin(phase) * tail * 15 * speed
// layer 1（尾鳍）以尾根为轴单独旋转 ±0.22；layer 2（背鳍）小幅反向旋转
```
价值：**分层 + 行波**，身体是连续波、鳍是独立骨骼，比整体摆动自然。它证明"手绘鱼 + 自动 rig + mesh 变形"在浏览器里可行。

**C. 程序化鱼形（`fishdraw`）**

单文件、seed → 一条完整的鱼（体型、鳍、鳞、眼、拉丁名）。价值不在"生成鱼"，而在 **"鱼形先验"**：当用户只画了一条歪线，可以用它补出一个合理的鳍/尾结构；也可以作为画布上的"淡引导线"，不强制。

### 3.4 没有找到的东西（= 我们的差异化）

- 没有任何开源项目做到 **"画 → 活 → 关系 → 后代 → 带走"的完整闭环**。DrawAFish 有前两段，`drawquarium` 有前两段 + 本地备份，都没有血缘与遗传。
- 没有开源项目把"手绘鱼"接进 **有统一画风的水体**（水光、折射、焦散）。它们要么是贴纸式 2D，要么是独立 3D 缸。
- 没有开源项目做 **"笔迹遗传"**（子代的笔触来自父母双方）。

这三点正好是 Koi 的机会。

### 3.5 许可证处置

| 来源 | 用法 | 处置 |
|---|---|---|
| `fishdraw`（MIT） | 借鉴鱼形参数与生成逻辑 | 可在文件头注明来源与 MIT |
| `aldenhallak/fishes`（无 LICENSE） | 借鉴切片摆动与去白边算法 | 按项目既有口径（无 LICENSE 视为可参考），在 `docs` 与代码注释注明出处；**不整段复制**，按 Koi 的 GL 路径重写 |
| `ReiKama414/drawquarium`（MIT） | 借鉴 rig/行波思路 | 注明来源；不引入 React/Pixi 依赖 |
| `imagetracerjs`（Unlicense） | P2 可能内联 | 公共领域，最安全 |
| `potrace`（GPL-2.0） | **不用** | 避免 GPL 传染 |
| `Cove`（AGPL-3.0） | **只看产品** | 不复制任何代码 |

---

## 4. 产品规划

### 4.1 定位一句话

> **在 Paper 的案上研墨画一尾鱼，把它请进 Garden 的池塘；它会游、会交朋友、会有后代，也能被你装进 `pond.json` 带走。**

对外文案（避免"游戏化"）：
- 入口：**研墨画鱼**
- 画完：**请进池塘**
- 首次复活：**它动了**
- 档案：**画过的鱼**

### 4.2 核心循环

```
研墨（Paper 案上取纸、选笔、选墨）
  → 画（96×28 的纸面 = 鱼的身体盒；可开淡引导线）
  → 预览（鱼在纸上呼吸两下）
  → 请进池塘（墨迹化开 → 落水 → 一圈涟漪）
  → 活（沿脊柱游动，保留你的笔迹与轮廓）
  → 缘（投喂、结友、配对）
  → 传（产卵、孵化、子代继承笔迹与墨色）
  → 带（Album「画过的鱼」、pond.json 导出、全屏观池）
```

### 4.3 房间归属：为什么"Paper 画、Garden 活"

| 方案 | 优点 | 缺点 | 结论 |
|---|---|---|---|
| 在 Garden 里直接弹画布 | 一步到位 | 破坏"观池"的沉浸；池塘 UI 已很重 | 否 |
| 在 Paper 里画，再入池 | 水墨房间天然适合"研墨—落笔—钤印"；两个房间形成"因—果" | 需要一次房间切换 | **采用** |
| 新开第三个房间 | 干净 | 违反"双房间"的形态，成本最高 | 否 |

Paper 已有的"命名鱼"和"40 秒 Keep"正好可以复用：画完的鱼可以先在 Paper 的水里试游一次（小幅、半透明），再"请进池塘"。

### 4.4 画布规格

| 项 | 规格 | 理由 |
|---|---|---|
| 纸面比例 | **96 : 28**（约 3.43:1），与 `BODY.width × BODY.half*2` 一致 | 所见即所得：画进纸面的轮廓，就是水里摆动的轮廓 |
| 显示尺寸 | 桌面 720×210，移动端 92vw × 自适应 | 与现有 dialog 体系一致 |
| 笔 | 细 2 / 中 4 / 粗 7（本地单位），速度越快线越细（模拟提按） | 一笔就能出"毛笔感" |
| 墨色 | 松烟（#1f2422）、朱砂（#bc5036）、赭石（#9a6a3f）、花青（#3f5f6b）、藤黄（#c9a24a）+ 自定义 | 全部落在水墨色域，避免荧光色破坏画面 |
| 工具 | 撤销、清空、橡皮、**淡引导线开关**（默认关） | 不评判、不强制 |
| 提交校验 | 只有两条：① 墨迹面积 ≥ 纸面 3% ② 至少 2 笔 | **不做"这是不是鱼"的识别**，不打击人 |
| 署名 | 可选，默认"我"，最多 8 字 | 家庭场景（孩子的画）需要 |
| 命名 | 画完可命名，也可"先不命名"（入池后自动从 24 个名字里取一个） | 降低提交阻力 |

**明确不做**：AI 判断"像不像鱼"、置信度、评分、排行榜。Draw Alive 和 DrawAFish 都做了分类器，代价是"画得不像"会被提示；Koi 的基调不允许这件事。

### 4.5 入池

1. 点"请进池塘"→ 纸面上的鱼被"揭"起来（0.6s，纸色渐透）。
2. 墨迹化开（0.8s，边缘轻微扩散，用 canvas filter 或 3 帧噪声遮罩）。
3. 切到 Garden，鱼从水面落点入水，触发一圈涟漪（复用现有水面 ripple 的事件入口；若无公开入口，用一次 `setLook` 的临时扰动）。
4. 鱼摆两下尾，游向池心。
5. 首次触发 `Firsts.firstDrawnSwim`。

总时长控制在 **2.2s 内**，可跳过（点击任意处）。

### 4.6 关系与后代

现有：`PondSimulation.bestFriend()` 基于 `bonds`（两两同游计数，runtime only），`scene.spawnChat()` 让好友鱼冒对话气泡。**缺的是"配对 → 后代"。**

设计（P1）：

| 环节 | 规则 | 约束 |
|---|---|---|
| 结缘 | 两尾鱼连续同游累计 ≥ 90s，且都吃过食 → `bond` 升级为"伴" | 只在成年鱼之间（`koiAge().stage === 'adult'`） |
| 产卵 | 成为"伴"后，每 7 天一次，在荷叶边出现一枚"卵"（可视化小光点） | 全池同时最多 1 枚卵；池内 ≥ 55 尾时不产卵 |
| 孵化 | 下一次打开页面时孵化（不要求在线等待） | 卵有 24h 最短孵化时间，避免刷 |
| 子代 | 1 尾；`generation = max(父, 母) + 1`；`parents = [父id, 母id]` | 代数 ≥ 3 后不再繁殖（防止无限膨胀） |
| 遗传 | 轮廓：父母 ribbon 逐段加权插值 + 5% 扰动；墨色：父母主色混合 + 10% 偏移；笔迹：P1 只做"颜色 + 轮廓"，P2 再做"笔迹拼接" | 子代不可被"放生"，只能"收回纸页" |
| 记录 | `Firsts.firstOffspring`、`Firsts.generation3`；Album 显示家谱一行 | — |

**为什么不做"随机繁殖"**：Koi 没有失败与饥饿，随机繁殖会让池塘在几天内塞满 60 尾，把"稀有"变成"噪声"。用"结缘 + 冷却 + 代数上限"把后代变成事件，而不是流水线。

### 4.7 档案（Album / Firsts）

新增 Album 第三页 **「画过的鱼」**：缩略图网格（每条用 `fishPreview` 生成 116×68），显示名字、署名、生日、代数；操作：**放回池塘** / **收回纸页**。

新增 Firsts：

| key | 触发 | 文案 |
|---|---|---|
| `firstDrawn` | 第一次画完并提交 | 第一次研墨画鱼 |
| `firstDrawnSwim` | 第一次看它游起来 | 第一次看自己画的鱼游 |
| `firstImport` | 第一次导入纸绘照片（P1） | 第一次把纸上的鱼拍进来 |
| `firstOffspring` | 第一尾小鱼孵化（P1） | 第一次有小鱼 |
| `generation3` | 出现第三代（P2） | 第一次到第三代 |

### 4.8 红线（不做什么）

- 不做货币、不做"鱼鳞"、不做解锁商店。
- 不做倒计时、体力、饥饿惩罚、连续登录奖励。
- 不做"AI 判断你画得像不像"。
- 不做账号、上传、云同步；一切只在本机 `localStorage`。
- 不做多缸、图鉴数量、稀有度抽卡。
- **手绘鱼不能被"放生"删除**，只能"收回纸页"——避免误删用户唯一的情感资产。
- 桌面端壳（Wallpaper Engine / Windows / macOS / Android）**仍不做**。

### 4.9 与现有产品事实的对齐

| 现有事实 | 本方案如何处理 |
|---|---|
| 单 HTML、单 URL、零外部请求 | 新代码全部内联；不引入 npm 运行时依赖；图片仍走 data URL |
| 双 canvas、单活动渲染器 | 画布用 `<dialog>` + 离屏 canvas，不新增 rAF 循环 |
| `koi-pond-v1` 存档 | 升级到 `version: 2`，key 不变，`normalizePond` 兼容 v1 |
| `pond.json` 导出/导入 | 自动带上 `art` / `genome` / `parents`；旧文件可导入 |
| 无货币、无失败 | 新机制不引入任何经济与惩罚 |
| 60 尾上限 | 手绘鱼计入 60；卵/子代受 55 尾阈值约束 |
| 40 秒 Keep | 不冲突；画鱼入口不占 Keep 位 |

---

## 5. 技术方案

### 5.1 为什么渲染层几乎零成本

现状（`shared/parts-library/moyu/gl.js`）：

- `BODY = { nose: 34, tail: -58, length: 92, segments: 16, half: 14, width: 96 }`
- 每尾鱼是一张 `336 × 98` 的 sprite（`BODY.width × 3.5`，`BODY.half*2 × 3.5`），上传到 2048² atlas 的一个 cell（`CELL_W = 340`，`CELL_H = 98`，6 列 × 11 行 = 66 格）。
- `gl.fish()` 沿 `fishPose` 的 16 个脊柱点铺一条三角形带，UV 按鱼体长度线性映射 → **sprite 会自动摆尾、会随波光折射。**

这意味着：**"画鱼"在渲染层的全部工作 = 生成一张 336×98 的透明 sprite。**

### 5.2 关键改造：逐段半宽（ribbon），保住你画的轮廓

现状 `gl.fish()` 里：

```js
const hh = BODY.half * s * k;          // 全鱼统一半宽
... b.vert(X - nx * hh, Y - ny * hh, ...)
```

问题：如果直接把画塞进 96×28 的盒子，胖鱼、圆鱼、大尾鱼都会被压成同一根"面条"。

改法（**唯一需要动的渲染代码，约 20 行**）：

```js
// light.ribbons: Float32Array(16)，每段半宽（本地单位），缺省 = BODY.half
const hr = light && light.ribbons ? light.ribbons[Math.max(0, Math.min(n, i))] : BODY.half;
const hh = hr * s * k;
```

- `drawStrip2D()`（Canvas 2D 降级路径）同步加同样的逐段半宽，否则手机会看到被压扁的鱼。
- 采样方式：把 sprite 的 alpha 按 16 段切片，每段取"最上/最下非透明像素"，得到半宽；平滑两遍防止锯齿；限制在 `[0.25, 1.0] × BODY.half`。
- 这样 **圆鱼是圆的、扁鱼是扁的、大尾巴有肉**，但仍然走同一套脊柱波动与水光。

### 5.3 存 stroke，不存 PNG

| 方案 | 单鱼体积 | 清晰度 | 可重绘 / 可换色 | 结论 |
|---|---|---|---|---|
| 存 PNG dataURL | 20–60 KB | 固定 | 否 | 否 |
| 存 strokes（点列 + 线宽 + 颜色） | **2–4 KB** | 任意分辨率 | 是 | **采用** |
| 存 SVG path | 1–3 KB | 任意 | 是 | 次选（手写简化器即可） |

strokes 在加载时重绘成 sprite（一次性，缓存），因此：
- `localStorage` 压力小：20 尾手绘鱼 ≈ 60–80 KB。
- 换季/换风格时可以重绘（比如"冬墨"用更冷的墨色）。
- 遗传时可以只取父母的一部分 strokes 重新组合，而不是做位图拼接。

**纸绘拍照导入（P1）**走另一条：压缩到 ≤512×320 的 WebP（q0.75），单张约 15–30 KB，上限 12 张。

### 5.4 数据模型 v2

```ts
export interface PondSave {
  version: 2;                    // ← v1 自动升级
  ...
  garden: { ...; fish: GardenFishSave[] };
  album: { ...; drawings: string[] };   // 收回纸页的手绘鱼 id
}

export interface GardenFishSave {
  ...现有字段...
  art?: {
    kind: 'ink';
    strokes: Array<{ p: number[]; w: number; c: string }>;  // p = [x0,y0,x1,y1,...]，0..1 归一化
    ribbon?: number[];                                      // 16 段半宽，本地单位
    ink?: string;                                           // 主墨色
    by?: string;                                            // 署名，≤8 字
  } | {
    kind: 'png';
    png: string;                                            // data:image/webp;base64,...
    ribbon?: number[];
    by?: string;
  };
  genome?: { body: 'drawn' | 'koi'; palette?: number; ink?: string };
  parents?: [string, string] | null;
  generation?: number;
}
```

兼容策略：
- `normalizePond()` 里 `version: 2`，其余字段沿用现有兜底；`art` 缺失即普通锦鲤。
- `writeFish()` / `fishFromPond()` 增加 `art` / `genome` / `parents` / `generation` 四个字段的读写。
- `keyFor()` 把 `art` 的 hash 算进去，否则改笔迹后 sprite 缓存不刷新。
- 导入旧 `pond.json`：`normalizePond` 会补 `version: 2`，不报错。

### 5.5 文件落点表

| 文件 | 改动 | 性质 |
|---|---|---|
| `sites/koi/ink-fish.ts` | **新增**：strokes 模型、归一化、sprite 光栅化、ribbon 采样、hash、纸感后处理 | 新模块 |
| `shared/parts-library/moyu/art.js` | 新增 `drawnSprite(f, ppu)`：把 strokes 画进 336×98，叠纸纹与墨韵；导出 | 追加 |
| `shared/parts-library/moyu/gl.js` | `fish()` 与 `drawStrip2D()` 支持 `light.ribbons` 逐段半宽 | 约 20 行 |
| `sites/koi/garden.ts` | `fishSprite()` 分支、`keyFor()` 含 art、`writeFish()`/`fishFromPond()` 持久化、鱼面板"手绘"信息、`reloadFrom` 后重传 sprite | 约 120 行 |
| `sites/koi/attach.ts` | Paper 案上新增"研墨画鱼"入口、画布 dialog、入池过渡、Firsts | 约 250 行 |
| `sites/koi/garden-ui.html` / `.css` | 画布 dialog、Album 第三页、手绘标签样式 | 追加 |
| `sites/koi/pond-save.ts` | v2 schema、`drawings`、迁移、体积守卫 | 约 60 行 |
| `shared/sites/build.mjs` | 新模块打包（若按 entry 显式列出，需要加一行） | 1 行 |
| `scripts/verify-koi-draw.mjs` | **新增**验证门 | 新脚本 |
| `docs/KOI-ONE-POND-BUILD.md` | 落地后追加"画鱼"章节 | 文档 |

### 5.6 性能与体积预算

| 指标 | 预算 | 依据 |
|---|---|---|
| 单尾 sprite 生成 | ≤ 30 ms | 336×98 画布 + 16 段 alpha 扫描，一次性 |
| 60 尾 fps | ≥ 50 | 现有基线 ≈ 56.9；新增只是每段多一次乘法 |
| 单鱼存档 | ≤ 4 KB（strokes） | 约 200 个点 × 3 数 |
| 20 尾手绘 + 12 张导入 | ≤ 500 KB | 远低于 5 MB |
| 单 HTML 增量 | ≤ 40 KB（minify 后） | 新模块 + CSS |
| 首屏 | 不增加请求 | 全部内联 |

### 5.7 失败与降级

| 场景 | 处理 |
|---|---|
| `localStorage` 配额满 | 捕获异常 → 提示"这尾鱼先留在纸页里" → 不写入、不崩溃；保留内存态直到关闭 |
| WebGL 不可用 | 走 `drawStrip2D`，逐段半宽同样生效 |
| 移动端 | 画布改为全屏 dialog，笔触用 pointer events，`touch-action: none` |
| sprite 生成失败（空笔画） | 提交前校验墨迹面积 ≥ 3%，不通过则提示"再多画两笔" |
| 导入的 PNG 过大 | 先降采样到 512 长边，再压 WebP；失败回退 PNG q0.85 |
| 旧存档 | `normalizePond` 兜底；导入失败给出具体字段错误，不覆盖原池塘 |

---

## 6. 分阶段与验收

### P0 · 画鱼闭环（建议本期）

- [ ] Paper 案上"研墨画鱼"入口（笔架 + 宣纸）
- [ ] 画布：三档笔、五色墨、撤销、清空、淡引导线、署名
- [ ] strokes → 336×98 sprite（含纸纹/墨韵）
- [ ] 逐段 ribbon 采样 + `gl.fish()` / `drawStrip2D()` 支持
- [ ] 入池过渡（2.2s，可跳过）+ 涟漪
- [ ] 存档 v2：`art` / `genome` / `parents` / `generation`，v1 自动升级
- [ ] Album「画过的鱼」+ 收回纸页 / 放回池塘
- [ ] Firsts：`firstDrawn`、`firstDrawnSwim`
- [ ] 手绘鱼禁放生
- [ ] `verify:koi-draw`

**验收门（全部必须过）**

| 门 | 通过标准 |
|---|---|
| `npm run typecheck` | 0 error |
| `npm run verify:sites` | 132/132 |
| `npm run verify:dom` | 91/91 |
| `npm run verify:site` | 49/49，koi fps ≥ 50 |
| `npm run verify:koi-keep` | 6/6 |
| `npm run verify:koi-draw`（新） | 6/6：画 3 笔→入池→刷新仍在；导出→清空→导入仍在；60 尾 fps ≥ 50；单鱼存档 ≤ 4 KB；v1 存档可读；手绘鱼无"放生"按钮 |
| 视觉 | `docs/evidence/koi-draw/` 下 4 张：paper-draw.png、pond-drawn.png、album-drawn.png、mobile-draw.png |

### P1 · 关系与后代 + 纸绘导入

- [ ] 结缘（90s 同游 + 都进食）→ 伴
- [ ] 卵（7 天冷却、全池 1 枚、≥55 尾不产）
- [ ] 孵化（下次打开）+ 子代 `generation` / `parents`
- [ ] 遗传：ribbon 插值 + 墨色混合
- [ ] 纸绘拍照导入（阈值去白底 + 裁切 + 压缩）
- [ ] Firsts：`firstImport`、`firstOffspring`
- [ ] `verify:koi-lineage`

### P2 · 造景 + 带走

- [ ] 池边小物（荷叶/石/芦苇）手绘，限 6 件，不进入鱼群层
- [ ] 全屏观池（隐藏 UI，Esc 退出）——桌面壁纸的"可交付替代"
- [ ] 一分钟动态明信片（WebM，MediaRecorder 录 canvas）——分享用
- [ ] 笔迹遗传（父母 strokes 分区拼接）
- [ ] 可选：strokes → SVG（imagetracerjs）做高清导出
- [ ] 桌面端壳：**仍不做**（仅记录）

---

## 7. 风险与对策

| 风险 | 影响 | 对策 |
|---|---|---|
| 手绘与水墨画风割裂，像"贴纸" | 直接毁掉沉浸 | 纸纹叠加 + 墨色限定 + 边缘轻微洇开 + 只允许水墨色域；入池时做一次"墨迹化开" |
| 用户画得太抽象，入池后认不出 | 情绪落差 | 保留轮廓（ribbon）+ 淡引导线 + 画布上直接显示"入水后的预览" |
| 画布比例限制创作 | 圆鱼/高鱼被压 | P0 明确"纸面即鱼体盒"；P1 增加"原样游"模式（独立 2D 层 + 水色叠加） |
| 60 尾 + 手绘 sprite 导致掉帧 | 体验崩 | sprite 一次性生成并缓存；ribbon 预计算；fps 门 ≥ 50 |
| 存档膨胀 | 写不进去 | 存 strokes；PNG 导入限 12 张；配额异常降级为"留在纸页" |
| 后代失控 | 池塘塞满 | 结缘 + 7 天冷却 + 55 尾阈值 + 三代上限 |
| 误删亲手画的鱼 | 不可逆的情感损失 | 手绘鱼禁用"放生"，只允许"收回纸页"（可再放回） |
| 旧 pond.json 打不开 | 信任崩 | `normalizePond` 兜底 + 导入前校验 + 失败不覆盖 |
| 许可证 | 合规 | 只借鉴算法并注明；不引入 GPL/AGPL 代码 |

---

## 8. 待拍板（一个）

**P0 是否按本方案直接开工？**

- **A（默认）**：按上面 P0 清单做，做完跑六道门 + 截图，提交到 `main`。
- **B**：先只做"画布 + 入池 + 存档"三件，Album/Firsts 放 P1。
- **C**：先改产品方向（比如画鱼放在 Garden 而不是 Paper，或改成"原样游"优先），再开工。

---

## 附：主要来源

- 抖音分享页（视频原文）：`https://v.douyin.com/NCbOQzI_EG0/`
- Steam《Drawquarium》：`https://store.steampowered.com/app/4045480/Drawquarium/?l=schinese`
- Steam《Draw Alive: Fish》：`https://store.steampowered.com/app/5006170/Draw_Alive_Fish/`
- Dendera 收录页：`https://denderagames.com/zh/juego/drawquarium`
- GitHub：`LingDong-/fishdraw`、`aldenhallak/fishes`、`ReiKama414/drawquarium`、`jankovicsandras/imagetracerjs`、`kilobtye/potrace`、`tonychuhai/Cove`
