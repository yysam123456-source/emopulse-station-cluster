# KOI「研墨画鱼」设计方案

> 版本：v1 · 2026-12-01 · 探索版
> 上游：`docs/KOI-DRAW-FISH-PRD.md`（需求编号在本文以 `FR-*` 引用）
> 范围：交互、视觉、技术实现、数据、性能、验证脚本规格
> 代码口径：单 HTML 内联；不新增 rAF 循环；不新增渲染器；不引入运行时依赖

---

## 1. 设计总纲

| 原则 | 含义 | 落点 |
|---|---|---|
| 纸面即鱼身 | 画布比例 = 鱼体盒 96:28，所画即所游 | `BODY.width × BODY.half*2` |
| 存迹不存图 | 持久化 strokes，不持久化位图 | `art.strokes` |
| 一套脊柱 | 手绘鱼与原生锦鲤共用 `fishPose` + 16 段条带 | `gl.fish()` / `drawStrip2D()` |
| 轮廓逐段 | 用户画的胖瘦用逐段半宽表达，而不是统一半宽 | `light.ribbons[16]` |
| 墨色限定 | 只允许水墨色域，保证同框不突兀 | 五预设 + 自定义（HSL 限饱和度） |
| 过渡即仪式 | 揭纸 → 化开 → 落水 → 涟漪，≤ 2.2 s | `attach.ts` 过渡序列 |

---

## 2. 交互设计

### 2.1 入口（Paper 房间）

```
案上（桌面右侧 1/3）：
  ┌───────────────┐
  │  宣纸（卷边）    │  ← 悬停：纸角微微掀起，墨晕 1 圈
  │  笔架 · 三支笔   │  ← 入口本体（button#draw-fish）
  │  砚台           │
  └───────────────┘
移动端：底部 dock 一个"研墨画鱼"按钮（与房间切换同一栏）
```

- 入口 aria-label："研墨画鱼"。
- 第一次推门（`firsts.visit` 刚写入）时，入口上方出现一次 2.5 s 的墨晕脉冲，不重复。

### 2.2 画布对话框（`#draw-dialog`）

```
┌──────────────────────────────────────────────────────────────┐
│ 研墨画鱼                                              [×]    │
│ 画得像不像都不要紧；进了水，它就是鱼。                           │
├──────────────────────────────────────────┬───────────────────┤
│                                          │  入水后            │
│   宣纸 720×210（96:28）                    │  ┌───────────┐    │
│   · 背景纸纹（与 Paper 同源）                 │  │ 呼吸预览   │    │
│   · 淡引导线（开关，默认关）                   │  │ 280×110   │    │
│   · 笔迹实时渲染                             │  └───────────┘    │
│                                          │  名字 [______]     │
│                                          │  署名 [______]     │
├──────────────────────────────────────────┴───────────────────┤
│ [细][中][粗]  ●●●●●  [自定义]   [撤销][橡皮][清空]  [淡引导线 ○]  │
│                                                  [先不画了] [请进池塘] │
└──────────────────────────────────────────────────────────────┘
```

移动端（≤ 600 px）：竖版全屏；预览与命名折叠到顶部一行；工具栏吸底。

### 2.3 笔刷手感

| 参数 | 值 | 说明 |
|---|---|---|
| 基础宽度 | 细 2 / 中 4 / 粗 7（本地单位，1 单位 = 336/96 px） | 对应 sprite 像素 7 / 14 / 24.5 |
| 提按 | `w = base × (0.55 + 0.45 × clamp(1 − v/1.8, 0, 1))` | v = 指针速度（单位/ms）；快则细 |
| 平滑 | 每两个输入点之间用二次贝塞尔（中点法） | 不产生折线 |
| 采样 | pointermove 节流到 ≥ 6 px 位移才记点 | 控制点数 |
| 落点 | pointerdown 立即记一点；单击（无位移）落一个圆点 r = base | 保证"点一下也算一笔" |
| 墨韵 | 描边两遍：底层 `alpha .35, width ×1.6`，面层 `alpha .95, width` | 模拟洇开 |
| 橡皮 | 命中检测：点到笔画折线的最短距离 < max(6, w/2) → 删除整条 | 笔画级删除 |

### 2.4 预览

- 右侧"入水后"小窗：每帧用当前 strokes 光栅化一张 336×98 sprite（防抖 100 ms），用 `drawKoi2D` 以 `phase = sin(t)` 呼吸摆动（这是对话框内唯一的局部 rAF，关闭即停）。
- 预览叠 30% 水色，让用户提前看到"在水里"的感觉。

### 2.5 校验与提交

| 校验 | 规则 | 失败文案 |
|---|---|---|
| 笔画数 | ≥ 2 | 再多画一笔 |
| 墨迹面积 | alpha>0 像素 / 纸面 ≥ 3% | 再多画几笔，让它大一点 |

提交按钮在两项都通过时才 enabled。

### 2.6 入池过渡（`attach.ts`）

| 时间 | 画面 | 实现 |
|---|---|---|
| 0–0.6 s | 纸面"揭起"：纸色 alpha 1→0，鱼 sprite 上移 8 px 并放大 1.04 | CSS transform + opacity |
| 0.6–1.4 s | 墨迹化开：sprite 经 3 帧 `filter: blur(1.2px→0.3px)`，并叠一层 10% 噪声遮罩淡出 | CSS filter + canvas 噪声 |
| 1.4–1.6 s | 房间切换（`room=garden`），Garden 已预热则无等待 | 复用现有切换 |
| 1.6–2.2 s | 鱼从落点（0.5, 0.35）入水：涟漪一圈、鱼 scale 0.6→1、游向池心 | 复用 `scene` 涟漪入口；若无可调用入口，用 `setLook` 短扰动一次 |

- 点击任意处跳过：直接把鱼写入 `sim.fish`，定位到池心。
- 跳过与正常路径最终状态一致（由 `saveNow()` 保证）。

### 2.7 Garden 中的手绘鱼

- 鱼面板信息行：`手绘 · 署名 · 第 N 代`（原生锦鲤不显示）。
- 面板按钮：`留下`（One Cast 场景）/ `手绘`（在鱼身点画，照旧可用）/ **`收回纸页`**（替代"放生"）。
- 收回纸页：鱼从 `sim.fish` 移除，id 进入 `album.drawings`，Album 可见；toast"回到纸页了；想它的时候再放回来"。
- 投喂命中手绘鱼：在命中点生成 5–8 个墨色小粒子，0.5 s 淡出（复用现有 feeding effect 粒子，颜色取 `art.ink`）。

### 2.8 Album「画过的鱼」

```
┌ 画过的鱼 ────────────────────────────────┐
│ [img] 名字  署名  生日  第1代   [放回池塘]  │
│ [img] ...                                 │
│ 空态：还没有画过的鱼。案上研墨，画一尾。       │
└──────────────────────────────────────────┘
```

列表来源：`sim.fish.filter(f => f.art)` ∪ `album.drawings` 对应的存档记录（收回的鱼需要完整保存在 `garden.fish` 里并标记 `inAlbum: true`，否则无法放回）。

**存档决定**：收回的鱼**仍留在 `garden.fish` 数组**，加 `album: true` 标记，`fishFromPond()` 跳过 `album` 为真的鱼；`album.drawings` 只是冗余索引，便于 Album 页快速过滤。

---

## 3. 视觉规范

| 项 | 规格 |
|---|---|
| 纸 | 与 Paper 同源纸纹（已有 `paper-ink` 资源），色 #f4efe3 |
| 墨 | 松烟 #1f2422 / 朱砂 #bc5036 / 赭石 #9a6a3f / 花青 #3f5f6b / 藤黄 #c9a24a |
| 自定义色限制 | 转 HSL 后 `s = min(s, 0.55)`，`l = clamp(l, 0.18, 0.62)`；避免荧光 |
| 引导线 | #1f2422 alpha 0.12，1.5 px，虚线 |
| 预览水色 | rgba(78,112,118,.30) 叠加 |
| 按钮 | 沿用 Garden `button()` 的 primary/secondary |
| 字体 | 沿用 `ui-monospace, "PingFang SC"` 栈 |
| 动效 | 全部 ≤ 2.2 s；`prefers-reduced-motion` 时过渡压到 0.3 s 且无模糊 |

---

## 4. 技术方案

### 4.1 模块：`sites/koi/ink-fish.ts`（新增）

```ts
export interface Stroke { p: number[]; w: number; c: string }   // p: [x0,y0,x1,y1,...] 归一化 0..1（纸面坐标）
export interface Art {
  kind: 'ink';
  strokes: Stroke[];
  ribbon: number[];     // 16 段半宽，本地单位（14 = 原生锦鲤）
  ink: string;          // 主墨色 = 面积最大的颜色
  by?: string;
  v: 1;
}
export function artHash(art: Art): string            // FNV-1a，用于缓存键
export function rasterize(art: Art, ppu = 3.5): HTMLCanvasElement   // 336×98
export function sampleRibbons(canvas: HTMLCanvasElement, segs = 16): number[]
export function inkOf(strokes: Stroke[]): string
export function normalizeStrokes(raw: any): Stroke[] | null   // 导入守卫
export function artBytes(art: Art): number                    // 验证用
```

### 4.2 光栅化 `rasterize()`

1. 建离屏 canvas 336×98（`BODY.width×ppu`，`BODY.half*2×ppu`），透明底。
2. 叠纸纹：`globalAlpha .18` 画一张预生成的 64×64 纸纹 pattern（与 Paper 同源，或程序噪声）。
3. 逐笔画：把归一化点映射到像素；用中点法二次贝塞尔路径；先画底层（洇开），再画面层。
4. 轻微模糊：`ctx.filter = 'blur(0.4px)'` 画一遍副本（只在支持 filter 的浏览器；否则跳过）。
5. 返回 canvas；调用方上传到 atlas（`renderer.setFish(i, canvas)`）。

### 4.3 逐段半宽 `sampleRibbons()`

```
输入：336×98 的 alpha
对 i in 0..15：
  x0 = round(i * 336 / 16), x1 = round((i+1) * 336 / 16)
  在 [x0, x1) 列范围内找 top = 最小的 alpha>24 的行, bottom = 最大的
  half[i] = (bottom - top) / 2 / ppu                 // 转本地单位
  若该段无像素：half[i] = 相邻有像素段的值（首尾取最近）
平滑两遍：half[i] = (half[i-1] + 2*half[i] + half[i+1]) / 4
钳制：half[i] = clamp(half[i], 14*0.25, 14*1.0)   // 最细 3.5，最粗 14（与原生一致）
```

说明：上限取 `BODY.half`（14）是为了不撑破 atlas cell（CELL_H = 98）；如果用户画得比 14 更粗，sprite 会被裁切——这是"纸面即鱼身"的自然约束，PRD 已明示。

### 4.4 渲染改动 `shared/parts-library/moyu/gl.js`

```js
// fish(layer, cell, pose, s, cx, cy, k, color, fog, dx, dy, light)
const rb = light && light.ribbons;
...
for (let j = -1; j <= n + 1; j++) {
  const i = Math.max(0, Math.min(n, j));
  const hr = rb ? rb[Math.min(rb.length - 1, i)] : BODY.half;
  const hh = hr * s * k;          // ← 原来是 BODY.half * s * k（循环外）
  ...
}
```

`drawStrip2D()` 同步：`hh` 从循环外移入循环内，按 `ribbons[i]` 取值。

`garden.ts` 在调用 `scene.update()` 前为每尾手绘鱼准备 `light = { ribbons: f.art.ribbon, metal: 0, gloss: 0.2, widths: ... }`；原生锦鲤保持原路径（`ribbons` 为空 → 回退 `BODY.half`）。

### 4.5 Garden 接线 `sites/koi/garden.ts`

| 位置 | 改动 |
|---|---|
| `fishSprite(f)` | `if (f.art) return INK.rasterize(f.art)`（带缓存） |
| `keyFor(f)` | 加 `f.art ? 'art:' + artHash(f.art) : ''` |
| `writeFish()` | 写 `art / genome / parents / generation / album` |
| `fishFromPond()` | 读上述字段；`normalizeStrokes` 失败 → 丢弃 `art`，保留锦鲤 |
| `openFishPanel(f)` | 手绘：信息行 + "收回纸页" 替代 "放生" |
| `reloadFrom()` | 之后调用 `uploadSprites()`（已有） |
| 投喂命中 | 若 `f.art`，粒子颜色取 `art.ink` |
| 池满判断 | 60 尾含手绘 |

### 4.6 Paper 接线 `sites/koi/attach.ts`

| 位置 | 改动 |
|---|---|
| 桌面/移动端入口 | `button#draw-fish`，挂到 Paper 案上（复用 `#paper-season` 同级容器） |
| `#draw-dialog` | 在 `garden-ui.html` 新增 `<dialog id="draw-dialog">`；结构由 TS 生成（与现有 dialog 一致） |
| 画布事件 | pointerdown/move/up/cancel；`touch-action:none` |
| 局部 rAF | 仅对话框打开时运行预览；关闭 `cancelAnimationFrame` |
| 提交 | 组装 `Art` → `rasterize` → `sampleRibbons` → 组装 `GardenFishSave` → 写入 pond → 过渡 → 切 Garden |
| Firsts | `firstDrawn`、`firstDrawnSwim` |
| 统计 | `album.stats.*` |

### 4.7 存档 `sites/koi/pond-save.ts`

```ts
export interface GardenFishSave {
  ...;
  art?: Art | { kind: 'png'; png: string; ribbon: number[]; ink?: string; by?: string; v: 1 };
  genome?: { body: 'drawn' | 'koi'; palette?: number; ink?: string };
  parents?: [string, string] | null;
  generation?: number;
  album?: boolean;          // 收回纸页
}
export interface PondSave { version: 2; ...; album: { ...; drawings: string[]; stats: {...} } }
```

- `normalizePond()`：`version: 2`；`stats` 补默认；`drawings` 过滤非字符串。
- 守卫：`strokes.length ≤ 200`，每条 `p.length ≤ 400`，总 `artBytes ≤ 4096`，超限 → 丢弃 `art`。

### 4.8 血缘（P1）

```
bond(a,b) += dt  当 dist(a,b) < 130px 且两者 adult 且 lastMeal 非空
bond ≥ 90s → friend = 对方 id（"伴"）
egg: 若存在"伴"对 且 now - lastEggAt ≥ 7d 且 fish < 55 且 无卵 → 卵@荷叶边
hatch（loadPond 时）: 若 egg.age ≥ 24h → 子代
child.ribbon[i] = lerp(father.ribbon[i], mother.ribbon[i], 0.5) * (1 + N(0, 0.05))
child.ink      = mixLab(father.ink, mother.ink) 偏移 10%
child.strokes  = P1：生成一条沿 ribbon 的轮廓笔画（颜色 = child.ink）
child.generation = max(f, m) + 1；child.parents = [f.id, m.id]
generation ≥ 3 → 不再作为配对候选
```

### 4.9 纸绘导入（P1）

```
<input type=file accept=image/*> → createImageBitmap
→ 长边缩到 512 → getImageData
→ 去白底：alpha = clamp((240 - min(r,g,b)) / 60, 0, 1)（阈值可调 200..250）
→ 裁切到内容（参考 DrawAFish 的 cropCanvasToContent 思路，自写）
→ 等比缩放并居中到 96:28 透明画布（不拉伸）
→ toBlob('image/webp', .75)；失败回退 PNG .85；仍 > 60 KB → 再降采样
→ sampleRibbons → Art{kind:'png'}
```

---

## 5. 性能预算

| 项 | 预算 | 测量 |
|---|---|---|
| `rasterize()` 单次 | ≤ 30 ms | `performance.now()` 包裹 |
| `sampleRibbons()` | ≤ 3 ms | 同上 |
| 对话框预览 rAF | ≤ 4 ms/帧 | 防抖 100 ms 后才重栅格化；rAF 只做 draw |
| 60 尾 fps | ≥ 50 | `verify:site` |
| 存档写入 | 不增加次数 | 沿用 `scheduleSave()` 节流 |
| 体积 | ≤ +40 KB | 构建对比 |

---

## 6. 可访问性与移动端

- `<dialog>` 有 `aria-labelledby`；关闭按钮有文字"×"的 aria-label"关闭"。
- 开关类按钮用 `aria-pressed`。
- 移动端 390×844：画布宽 92vw，高按 96:28；工具栏吸底；`touch-action:none`；防止双击缩放（`touch-action` + `user-select:none`）。
- `prefers-reduced-motion`：过渡 0.3 s，无 blur。

---

## 7. 文件落点表

| 文件 | 改动 | 估算行数 |
|---|---|---|
| `sites/koi/ink-fish.ts` | 新增 | ~180 |
| `shared/parts-library/moyu/gl.js` | `fish()` / `drawStrip2D()` 逐段半宽 | ~20 |
| `shared/parts-library/moyu/art.js` | 导出 `canvas()` 工具（若需） | ~5 |
| `sites/koi/garden.ts` | sprite/hash/持久化/面板/粒子 | ~120 |
| `sites/koi/attach.ts` | 入口、画布、过渡、Firsts、统计 | ~260 |
| `sites/koi/garden-ui.html` | `#draw-dialog`、`#draw-fish` 容器 | ~6 |
| `sites/koi/garden-ui.css` | 画布、工具栏、Album 页、移动端 | ~140 |
| `sites/koi/pond-save.ts` | v2、守卫、stats、drawings | ~70 |
| `shared/sites/build.mjs` | 若 entry 显式列出则加一行 | 1 |
| `scripts/verify-koi-draw.mjs` | 新验证门 | ~160 |
| `package.json` | `verify:koi-draw` 脚本 | 1 |
| `docs/KOI-ONE-POND-BUILD.md` | 落地后追加章节 | — |

---

## 8. 验证脚本规格 `scripts/verify-koi-draw.mjs`

| # | 用例 | 步骤 | 通过标准 |
|---|---|---|---|
| 1 | 画 3 笔入池并持久 | 打开 → 入口 → 画 3 笔 → 提交 → 等 2.5 s → reload | 鱼在池中，`art.strokes.length === 3` |
| 2 | 导出/导入 | 导出 → 清空 localStorage → 导入 | 手绘鱼回来，名字/署名一致 |
| 3 | 60 尾 fps | 预置 60 尾（其中 20 手绘）→ 5 s 采样 | fps ≥ 50 |
| 4 | 单鱼体积 | 取 1 尾手绘鱼 JSON | ≤ 4096 B |
| 5 | v1 兼容 | 注入 v1 存档 → reload | `version === 2`，原生鱼完整 |
| 6 | 禁放生 | 打开手绘鱼面板 | 无"放生"，有"收回纸页" |

脚本沿用 `_third_party/2026-11-30/test-*.mjs` 的 Playwright 写法（起本地静态服务、`page.goto('/koi/')`、断言 + 截图到 `docs/evidence/koi-draw/`）。

---

## 9. 证据图清单

| 文件 | 内容 |
|---|---|
| `paper-draw.png` | 画布打开、画了 5 笔、预览呼吸 |
| `pond-drawn.png` | Garden：2 尾手绘 + 原生锦鲤同框，显示逐段半宽差异 |
| `album-drawn.png` | Album「画过的鱼」页 |
| `mobile-draw.png` | 390×844 画布全屏 |

---

## 10. 风险与技术对策

| 风险 | 对策 |
|---|---|
| 逐段半宽导致条带自交（极胖/极瘦相邻） | 平滑两遍 + 钳制；视觉评审含"胖瘦相间"用例 |
| `ctx.filter` 在部分 WebView 不可用 | 能力检测；不可用则跳过模糊，不影响功能 |
| 预览 rAF 与 Garden rAF 同时跑 | 画布只在 Paper 房间可用；切 Garden 前对话框已关闭 |
| 导入 WebP 编码失败 | 回退 PNG；仍超限再降采样 |
| 存档守卫过严误删合法 art | 守卫阈值按 §4.7，并在 toast 提示"这条鱼的画迹损坏，已按锦鲤保留" |
| GPL/AGPL 代码混入 | 只借鉴算法并注释出处；不复制 `potrace` / `Cove` 代码 |

---

## 11. 来源注释（代码头需保留）

- 竖切片正弦摆动、内容裁切思路：参考 `aldenhallak/fishes` `src/js/tank.js`（无 LICENSE，仅借鉴算法）。
- rig + 行波变形思路：参考 `ReiKama414/drawquarium` `src/engine/animation/deform.ts`（MIT）。
- 鱼形先验：参考 `LingDong-/fishdraw`（MIT），只借鉴形状参数，不引入代码。
