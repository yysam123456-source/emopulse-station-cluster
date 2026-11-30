# Koi × MoYu 融合改造方案 v2：一池四时，两个房间

> 2026-11-30 · 执行版
> 状态：方案已落地为单 HTML、双 canvas、单活动渲染器；实施细节、验证与已知边界见 `docs/KOI-ONE-POND-BUILD.md`。桌面端按用户口径暂不做。
> 对照：微信公众号文章提到的 `YYTT20261026/moyu`（commit `e0e937c`）与本仓库现有 `/koi`。
> 口径：仓库没有 `LICENSE`，按你的决定不再作为阻断条件；本方案按“可搬素材/资源”处理。来源与音频授权只做记录，不再用它推翻产品方向。
> 后续决策：`docs/KOI-MOYU-ONE-HTML-EVAL.md` 已把形态改为**单 HTML、双 canvas、单活动渲染器**；本文件 §2/§9 的 `/koi/garden` 独立路由以该评估为准。

---

## 0. v2 结论

1. **不再做 clean-room，也不再把“没有 LICENSE”当成方案前提。** MoYu 的 4K 四季底图、荷花/漂浮物图集、环境录音、程序化鱼/生态算法、桌面壳代码，能搬的都进入素材池；产品层只决定“放哪个房间、怎么用”。
2. **不做“两个整站拼成一个画布”。** MoYu 是 4K 插画池塘 + 自己的 WebGL 水体；`/koi` 是 zz85 三画法 + 单 GL 画布 + 619KB 单 HTML。硬拼会同时毁掉体积、12ms 预算和两边的气质。
3. **做成一个产品、两个房间、同一池鱼：**
   - **`/koi` Paper Room**：现有 ink / watercolour / real 三画法，11 尾，安静、克制、40 秒带走一帧。这里只补“四时/天气/一条记得你的鱼”。
   - **`/koi/garden` Garden Room**：MoYu 的四季 4K、24 尾起步/最多 60 尾、7 花色、命名/手绘/放生、9 粒投喂、食量榜、乌龟/螃蟹/蝴蝶/蜻蜓/萤火虫、月相、环境音。这里是“酷炫、好玩”的主场。
   - **`Koi Desk`**：Garden 的桌面壁纸壳。先 Wallpaper Engine，再 Windows/macOS 原生；这才是“能留存”的最强形态。
4. **两个房间共用一份 `PondSave`。** 名字、花色、年龄、食量、设置、季节、相册、Firsts 都只存一份；Paper 取其中 11 尾做“同一池鱼的纸面视角”，Garden 显示全部。不是两个 app，是同一座池塘的两种看法。
5. **保留 `/koi` 首屏三层**：`Koi Pond` + `Watch the fish. That is all.` + 画面。Paper 的克制不能让位；Garden 的首屏也保持三层，控制全部在 `MENU`，不放 MoYu 那种常驻大卡片。

**一句话：Paper 是“看鱼”，Garden 是“住在池塘边”，Desk 是“池塘一直在”。**

---

## 1. 素材已经搬到了哪里

### 1.1 全量源素材

- 源仓库：`https://github.com/YYTT20261026/moyu`，commit `e0e937c`。
- 全量源素材：`_third_party/2026-11-30/moyu/assets/`（20 个文件，约 **55.93MB**）。
- 源文档：`ARTWORK.md`、`audio/SOURCES.md`、`README.md`。
- 原生/构建参考：`_third_party/2026-11-30/moyu/source/native/`、`android/`、`scripts/`、`tests/`（共 56 个文件，约 1.03MB）。
- 截图参考：`_third_party/2026-11-30/moyu/ref/`。

> 注意：当前权威底图是 **3840×2160（4K）**，不是早前口述的 8K。`ARTWORK.md` 和 README 都写明“项目不再保留高于 4K 的底图”。之前的 8K 说法作废。

### 1.2 四张季节底图与两套衍生

| 源文件 | 原始尺寸 | 原始大小 | 网页 1920 WebP | 桌面 3840 JPEG |
|---|---:|---:|---:|---:|
| `pond-runtime.png`（春） | 3840×2160 | 10,828,510 | 406,822 | 1,594,941 |
| `pond-summer-runtime.png` | 3840×2160 | 10,981,968 | 362,504 | 1,445,153 |
| `pond-autumn-runtime.png` | 3840×2160 | 14,296,722 | 645,776 | 2,514,550 |
| `pond-winter-runtime.png` | 3840×2160 | 11,551,272 | 380,502 | 1,407,761 |

- 网页包合计 **1,795,604 B（约 1.8MB）**，四张全内嵌也不会把 Garden 单 HTML 撑爆。
- 桌面 4K JPEG 合计 **6,962,405 B（约 6.96MB）**，只给 `Koi Desk` / Wallpaper Engine，不进网页首包。
- 原始 PNG 共 47.66MB，留在 `_third_party`，不塞进网页构建。

### 1.3 音频、图集、缩略图、图标

| 类别 | 源文件 | 原始大小 | 产品衍生 | 用途 |
|---|---|---:|---|---|
| 环境音 | `assets/audio-data.js` | 3,857,524 | 3 个 Opus，共 222,857 B | Garden 水声/树叶/鸟鸣；默认静音 |
| 水声 | `audio/pond-water.wav` | 1,794,916 | `pond-water.opus` 132,358 | 池水轻漾 |
| 树叶风 | `audio/leaves-wind.wav` | 912,916 | `leaves-wind.opus` 64,103 | 四季风 |
| 鸟鸣 | `audio/garden-bird.wav` | 185,264 | `garden-bird.opus` 26,396 | 春/秋鸟鸣 |
| 荷花图集 | `lotus-original.png` | 134,515 | 原 PNG | Garden 荷花/荷叶 |
| 漂浮花叶 | `drifting-flora.png` + `.json` | 416,061 + 10,539 | 原 PNG+JSON | Garden 四季漂浮物 |
| 四季缩略图 | `pond-*-thumb.jpg` | 126,633（4 张合计） | 原 JPG | Paper 季节菜单、Garden 天气卡 |
| 图标 | `app-icon.png` | 79,162 | 原 PNG | Garden/PWA/Desk 图标 |
| 底图数据 | `pond-data.js` | 744,489 | 不直接使用 | 已用独立 PNG 图集替换 base64 |
| 音频数据 | `audio-data.js` | 3,857,524 | 不直接使用 | 已用 Opus 替换 base64 |
| `file://` 底图 | `pond-bed.js` | 仓库中不存在 | 不生成 | 桌面壳走 4K JPEG，不走 base64 |

### 1.4 可直接进产品的网页素材包

已在仓库新增 `assets/koi-moyu/`，只放会进 Garden 的 1080p 网页资产：

```
assets/koi-moyu/
  web/         4 张 1920×1080 WebP        1,795,604
  thumb/       4 张 320×180 季节缩略图      126,633
  sprites/     lotus-original.png + drifting-flora.png/json  561,115
  audio/       3 个 Opus                    222,857
  app-icon.png 1 张                         79,162
  CREDITS.md   素材来源/音频授权
```

合计约 **2.78MB**。这是“能搬的素材”里真正进网页包的部分；4K PNG 与 4K JPEG 留在 `_third_party`，给桌面包用。

### 1.5 哪些搬了、哪些不搬

**搬：**
- 四张 4K 季节底图（以及 1080p/4K 衍生）；
- 三个自然录音（Opus 化，保留授权署名）；
- 荷花、漂浮花叶图集与坐标；
- 四季缩略图、应用图标、`ARTWORK.md`/`SOURCES.md`；
- MoYu 的程序化鱼/生态/水体算法与桌面壳代码，作为 Garden/Desk 的源材料。

**不直接搬：**
- `app.js` 的中文常驻 UI、时间天气卡片、我的锦鲤面板布局——不是不能用，是和 Koi 的产品气质冲突；Garden 重做一套 Koi 的英文极简面板。
- `index.html` / `style.css` 的整页壳——同样重做。
- 8K/更高分辨率原图——仓库里已经没有；当前只有 4K。
- `pond-bed.js` 的 base64 内嵌方式——桌面用 4K JPEG，网页用 1080 WebP，不再复制 60–169MB 的内嵌脚本。

---

## 2. 为什么是两个房间，而不是一个画布

| | `/koi` Paper Room | `/koi/garden` Garden Room |
|---|---|---|
| 渲染 | zz85 完整移植，ink / paint / real 三条路径，单 GL | MoYu 的 4K 插画背景 + WebGL2 水体/焦散/折射 + 程序化鱼 |
| 画面 | 纸白、墨、水彩、卵石池底；11 尾；留白 | 四季插画、24–60 尾、荷叶/石头/岸线、生态密 |
| 体积 | 619KB 单 HTML；12ms 预算 | 约 4–5MB 单 HTML（含 1080p 素材）；30fps 目标 |
| 产品角色 | 前门、三分钟的房间、带走一帧 | 主池塘、养鱼/收集/回访、桌面壁纸 |
| 首次进入 | H1 + hook + 画面 | H1 + hook + 画面；控制全在 MENU |
| 数据 | `PondSave` 中 11 尾的纸面视角 | `PondSave` 全部 24–60 尾 |

**关键判断：** 不是“MoYu 不能搬”，而是“MoYu 的渲染器和 koi 的渲染器不能同画布共存”。硬塞第二套 GL 会破坏单画布、12ms 和首屏三层；拆成两个房间，反而能把 MoYu 的 4K、生态、命名、食量榜完整用上。

**跨房间的“同一池鱼”：**
- 两个房间读同一个 `localStorage` key `koi-pond-v1`；
- Paper 展示 `paperFishIds` 指定的 11 尾（默认取全池前 11 尾）；
- Garden 展示全部；改名/手绘/投喂/年龄/食量都写回同一份记录；
- 在 Garden 里改的名字，回到 Paper 仍能看到那条鱼的墨环与名字；
- 两边都调用同一个 `PondSave` / `PondAlbum` 模块，不各自维护一套。

**路由：**
- `/koi` 仍是主入口；
- MENU 增加 `Garden` 链接，进入 `/koi/garden`；
- Garden 的 MENU 有 `Paper` 返回；
- 不使用 iframe 嵌套，不把 MoYu 的 `app.js` 当外链；Garden 是同一个构建体系里的第二个站点。

> 如果你坚持“只能有一个 HTML / 一个 URL”，备选是把 Garden 做成 `/koi?room=garden` 的 canvas 切换；但那需要 `koi-room` 父零件管理两套 renderer，风险明显更高。本方案默认不这么做。

---

## 3. 体验：酷炫、好玩、能留存分别落在哪

### 3.1 Paper Room：先守住“看鱼”

- 首屏仍然只有 `Koi Pond`、`Watch the fish. That is all.`、画面；没有季节按钮、没有鱼名、没有数字。
- 季节默认按真实日期；Esc → `Season` 可手选春/夏/秋/冬。季节只改变水面生态、落花/落叶/雪意、光线和鱼的出生分布，不换渲染路径。
- 天气仍是 `Dry / Drizzle / Rain / Snow`；一次访问只走一个单向天气段，40 秒内能指出“云影压过来 / 雨线变密 / 第一片雪落水”。
- `Feed` 仍是 3–5 粒，不记分、不弹提示；`Keep this frame` 仍导出纯画面 PNG，文件名带季节/日期。
- 40 秒后，若用户打开 `My koi`，可标记并命名**一条**鱼；名字只在指针靠近时以极淡的墨字出现，手机上只留墨环。Paper 不加载 24 尾列表。

### 3.2 Garden Room：把 MoYu 的“活池塘”完整搬进来

首次进入：
- 24 尾初始锦鲤，7 种花色（红白、大正三色、黄金、白写、丹顶、墨鲤、纯红）；最多 60 尾。
- 初始季节按真实日期；四张 4K 底图对应春夏秋冬；切换时背景、岸线、荷花、漂浮物、鱼的色温一起过渡，不是换一张滤镜图。
- 天气：晴 / 多云 / 雨 / 雪；雨量、雪量可调；雨雾、闪电、荷叶积水、石头湿润、雪在荷叶/石头上积累再融化。
- 月相：按真实日期计算，夜间从东岸升、横过水面、天亮前沉入西岸；不查外部 API。
- 生态：乌龟、溪蟹/相手蟹、蝴蝶、蜻蜓、萤火虫；季节和天气决定谁出现；低画质时自动减。
- 声音：水声、树叶风、鸟鸣（默认静音；用户手势后开启）；虫鸣/雨雷/互动水声由 Web Audio 合成。
- 鱼：点水面投喂 9 粒；食物漂浮、有上限和过期；鱼有性格（贪吃/胆小/独行/亲人）、年龄（幼鱼/成鱼/老鱼）、食量累计；鱼会向食物聚拢，也会被轻点惊走。
- 我的锦鲤：创建、选花色、随机花纹、手绘花纹、命名/改名、放生（二次确认、至少留一尾）；食量榜按累计食量排序。
- 图鉴/食量榜不是首屏；在 `My Koi` / `Food board` 面板里。

### 3.3 留存：不靠签到，靠“它真的记得你”

1. **命名的鱼**：名字、花色、年龄、食量、手绘花纹都存本地；下次打开它还在。不是抽卡，不是每日任务。
2. **Pond Album**：Paper 的 `Keep this frame` 和 Garden 的 `Keep this postcard` 都进同一个本地相册；保存 1280px JPEG + 季节/天气/日期元数据；最多 30 张，存在 IndexedDB，不上传。
3. **Seasonal Firsts**：第一次春花瓣、第一次夏萤火、第一次秋枫、第一次冬雪、第一次月升、第一次看到乌龟/螃蟹；只记录“第一次”，不做连续签到、不发奖励。
4. **桌面常驻**：`Koi Desk` 把 Garden 铺在桌面壁纸层；点水面投喂，点卡片打开面板；被窗口遮挡/锁屏时停止绘制。这是最强的回访入口。
5. **季节/日期变化**：春天打开是春池，秋天再打开是秋池；不是同一个画面换标签。
6. **可带走**：Garden 的 `Keep this postcard` 是纯画面 + 可选 1 行极小日期；Paper 仍保持纯画面。相册可导出单张，不默认打包全部。

### 3.4 “酷炫 / 好玩 / 能留存”对照

| 目标 | 具体手段 |
|---|---|
| 酷炫 | 4K 四季插画池塘；4 种天气 + 月相 + 萤火虫；水面焦散/折射/鱼影；季节切换的整池过渡；Garden 的 24–60 尾密度；桌面壁纸常驻 |
| 好玩 | 投喂 9 粒、鱼群抢食；7 花色；随机/手绘花纹；命名/改名/放生；食量榜；乌龟/螃蟹/蝴蝶/蜻蜓/萤火虫；轻点惊鱼；隐藏 Firsts |
| 能留存 | 本地 `PondSave`；命名的鱼；Pond Album；Seasonal Firsts；桌面 `Koi Desk`；Wallpaper Engine；季节/日期自然变化；无账号、无云、无签到压力 |

### 3.5 明确不做

- 不做抽卡、货币、广告、连续签到、鱼饿死/死亡、强制每日任务。
- 不做 4 分钟四季快进；季节按真实日期，手选只作为菜单控制。
- 不在 `/koi` 首屏加按钮、数字、卡片、鱼名；Garden 首屏也不放常驻大卡片。
- 不默认请求定位/城市天气；Garden 的城市天气是显式 opt-in。
- 不把 MoYu 的中文 UI 文案原样搬进 Koi；保留 Koi 的英文极简口吻。
- 不把两套 renderer 塞进同一个 canvas；不叠第二个后处理。
- 不复制 MoYu 的品牌名做产品名；Garden 是 Koi 的房间。

---

## 4. 功能矩阵

| 能力 | Paper `/koi` | Garden `/koi/garden` | `Koi Desk` |
|---|---|---|---|
| 画法 | ink / watercolour / real | MoYu 4K 四季插画 | Garden |
| 鱼数 | 11（全池前 11 尾的纸面视角） | 24 起步，最多 60 | 同 Garden |
| 花色 | 现有 zz85 花色 | 7 种 MoYu 花色 | 同 Garden |
| 命名 | 1 条（P0） | 全池（P1） | 全池 |
| 手绘花纹 | 不做 | 做（P1） | 做 |
| 放生 | 不做 | 做（至少留 1 尾） | 做 |
| 投喂 | 3–5 粒 | 9 粒 | 点击水面 |
| 食量榜 | 不做 | 做（`Food board`） | 做 |
| 季节 | 真实日期 + 手选 | 真实日期 + 手选 | 同 Garden |
| 天气 | Dry / Drizzle / Rain / Snow | 晴/多云/雨/雪 + 雨雪量 | 同 Garden |
| 月相 | 不做（P0 不做） | 真实月相/月升月落 | 同 Garden |
| 生态 | 现有浮萍/落花 | 乌龟/蟹/蝶/蜓/萤火虫 | 同 Garden |
| 声音 | 现有程序化水声 | 3 段自然录音 + 合成 | 同 Garden |
| 相机 | Top / 2.5D / Orbit | 2.5D / 俯视（可缩） | 壁纸固定/轻交互 |
| 带走物 | `Keep this frame` | `Keep this postcard` | 相册/壁纸 |
| 存档 | `PondSave` | `PondSave` | `PondSave` |
| 外部请求 | 0 | 0（城市天气 opt-in 才请求） | 同 Garden |
| 首屏 UI | H1 + hook + 画面 | H1 + hook + 画面 | 无 UI（壁纸层） |

---

## 5. 技术方案

### 5.1 共享数据：`PondSave` / `PondAlbum`

新增 `shared/pond/save.ts`（在 Paper 和 Garden 都能 import）：

```ts
type KoiRecord = {
  id: string;
  name: string;
  palette: number;          // 0..6
  temper: 'greedy'|'timid'|'loner'|'tame';
  size: number;             // 当前体型
  baseSize: number;         // 初始体型
  growthBase: number;       // 进食成长基准
  born: number;             // 出生时间
  lastMeal?: number;
  eaten: number;            // 累计食量
  marks?: string;           // 手绘花纹（压缩后的笔画 JSON）
  seed: number;
};

type PondSaveV1 = {
  version: 1;
  fish: KoiRecord[];        // 24–60
  paperFishIds: string[];   // Paper 的 11 尾
  season: 'spring'|'summer'|'autumn'|'winter';
  weather: 'sunny'|'cloudy'|'rain'|'snow';
  settings: { sound: boolean; quality: 'high'|'eco'; feedMode: boolean; night: boolean; ... };
  daily: { date: string; feedCount: number };
  firsts: Record<string, number>; // firstSnow / firstFirefly / ...
  rev: number;
};
```

- key：`koi-pond-v1`；Paper 首次迁移时生成默认 11 尾 + `paperFishIds`；Garden 首次生成 24 尾。
- `PondAlbum`：IndexedDB `koi-album-v1`；记录 `{id, ts, season, weather, dataUrl}`；1280px JPEG；最多 30 张；不自动上传。
- 跨标签/跨房间同步：`storage` 事件 + `BroadcastChannel('koi-pond')`；`rev` 只增；改名/新增/放生取最新，食量取较大值（沿用 MoYu 的合并策略）。
- 导入/导出：P3 提供 `pond.json` 导出/导入；可选读取 MoYu 的 `bichi-pond-v1` 存档，把名字/花色/食量迁移进来。

### 5.2 Paper 的改动

| 文件/模块 | 改动 | 边界 |
|---|---|---|
| `shared/parts/koi-pond/index.ts` | `KoiState` 加 `season` / `weather`；`KoiOptions` 加同名参数；`cue('season:...')` / `cue('weather:...')` | 不新增第二个 renderer；不破 12ms |
| `shared/parts/koi-pond/modules/surface-ecology.ts` | 新增 `rebuild(season)`：移除旧 `Surface` 的 scene/shadow，按新季节重建；材质/几何手动释放 | 不修改 `parts-library/koi/surface.js` 的上游 hash |
| 新模块 `koi-snow.ts` | 只做简单雪粒子/雪意，不接 MoYu 的雪 shader | P0 只做“可辨认的雪”，不抢 Garden 的活 |
| `sites/koi/attach.ts` | Esc 加 `Season` / `Weather`；加 `My koi`（一条鱼）；`Keep this frame` 文件名带季节/日期 | 首屏 DOM 不增加 |
| `shared/pond/save.ts` | 新建；Paper 只读 `paperFishIds` | 不把全池 60 尾塞进 Paper 菜单 |
| `shared/sites/copy.mjs` | 加 `garden` 入口文案、`My koi` 文案 | 站内仍英文；Garden 单独 copy |

Paper 的季节实现细节：
- `SurfaceEcology` 当前构造时传 `season`；`Surface` 没有 `dispose()`，不能直接改 `season` 字段。
- 新增 `SurfaceEcology.rebuild(season)`：先 `scene.remove(surface.scene)`、`shadowScene.remove(surface.shadow)`，遍历 `surface.scene.children` 释放 `geometry/material/texture`，再 `new Surface(shared, {season, seed})`；`composePads()` 重新布局。
- `koi-pond` 用 `setSeason` 重建生态；`shared.uSunDir`、`uSky` 等光照参数只做轻微偏移，不重写三条渲染路径。
- `?season=` 仍可用；默认 `seasonNow()`；`?weather=` 默认 `dry`。

### 5.3 Garden 的改动

新增站点/零件：

```
sites/koi-garden/
  attach.ts             # 菜单、面板、存档、相册、入口
  template.html         # H1 + hook + canvas + menu
shared/parts/koi-garden/
  index.ts              # 世界件：背景、水体、鱼、生态、天气、声音
  modules/habitat.ts    # 岸线/水域/石头，来自 core.js POND_MAPS
  modules/fish.ts       # 24–60 尾、7 花色、性格/年龄/食量
  modules/scene.ts      # 乌龟/蟹/蝶/蜓/萤火虫/雨雪/月相
  modules/audio.ts      # 3 段 Opus + Web Audio 合成
shared/parts-library/moyu/
  core.* / art.* / gl.* / scene.* / audio.*  # 以 ESM 包装的 MoYu 源算法
```

- **搬什么**：`core.js` 的 `POND_MAPS`/`PondHabitat`/`PondSimulation`/`createFish`/`TEMPERS`/`koiAge`；`art.js` 的程序化鱼/鳍/龟/蝶/蟹；`gl.js` 的水体/焦散/折射/阴影；`scene.js` 的生态/天气/月相；`audio.js` 的录音与合成。
- **不搬什么**：`app.js` 的中文 UI/主循环；`style.css`；`index.html`。Garden 的 UI 由 `sites/koi-garden/attach.ts` 重做，文案英文。
- **包装方式**：优先把 MoYu 源文件改成 ESM / 可注入的工厂，不直接把 `window.PondCore` 全局脚本 eval 进单 HTML；如果时间不够，先用 IIFE 包装成 `shared/parts-library/moyu/*.js`，由 `koi-garden` 单点引入，别污染 Paper。
- **背景加载**：Garden 首屏只 decode 当前季节 1920 WebP；切换季节时 decode 下一张，旧图保留到过渡完成；内存上限 2 张。
- **鱼 sprite**：MoYu 的鱼是 `art.js` 程序绘制，不是 PNG；没有“鱼贴图”可搬。要么用 `art.js` 生成 sprite，要么用 zz85 的鱼体；Garden 选前者，保持 MoYu 的 7 花色和手绘花纹链路。
- **性能**：Garden `costMs` 申报 14–18ms，30fps 目标；桌面 60fps 可选；移动端 18 尾、1080p、30fps；`low` 降到 12 尾、无月相细节。
- **单 HTML 体积**：web 素材 2.78MB + Garden 代码/纹理约 1.5–2MB → 4.2–4.8MB；可接受；不把 4K PNG 内嵌。

### 5.4 `Koi Desk`（桌面）

优先级：
1. **Wallpaper Engine 包**（最快、最稳）：Garden 的 web 构建 + `project.json`；4K JPEG 外置；支持天气/雨量/雪量/速度/界面显隐/声音属性。先验证 Windows 桌面。
2. **Windows 原生**：参考 MoYu `native/windows` 的 WebView2 + 桌面层/点击层/托盘；Garden 页面作为 WebView；数据写 `%LOCALAPPDATA%\KoiDesk`。
3. **macOS 原生**：参考 `native/macos` 的 WKWebView 桌面层；多屏/空间；菜单栏。
4. **Android**：参考 `PondWallpaperService`；可后置，不是本期必须。

桌面不做：
- 不接管/修改系统壁纸设置；退出恢复原桌面。
- 不在壁纸层放常驻大面板；只保留一个可折叠的极小时间/季节胶囊，点开才出现 `My Koi`。
- 被最大化窗口遮挡/锁屏时停止绘制。

### 5.5 素材流水线与体积门

- 源素材：`_third_party/2026-11-30/moyu/`（被 `.gitignore` 忽略；本地全量，避免 57MB 进 git）。
- 网页包：`assets/koi-moyu/`（**入库**，2.78MB；Garden 构建的唯一素材来源）。
- 桌面 4K：`_third_party/2026-11-30/moyu/derived/desktop/`（6.96MB；P2 打进 Desk 包，不进网页）。
- 生成命令记录在 `docs/KOI-MOYU-ASSET-MANIFEST.md`；不靠“手工记得怎么压”。
- 体积门：
  - `/koi` 单 HTML ≤ 700KB；
  - Garden 单 HTML ≤ 5MB（含 1080p 素材）；
  - Desk 安装包 ≤ 25MB（含 4K JPEG，不含安装器冗余）；
  - 首屏不加载 Garden 素材；从 Paper 进 Garden 才加载。

### 5.6 隐私与外部请求

- Paper：零外部请求；`COPY.privacy` 保持 “Nothing here is sent anywhere.”。
- Garden：默认零外部请求；城市天气是显式 opt-in，只有用户输入城市并点“Use this weather”才请求 Open-Meteo；失败保留原天气，不伪造温度。
- 相册/存档全部本地；无账号、无云同步、无埋点。
- 音频默认静音；首次开启必须用户手势，符合自动播放策略。

### 5.7 音频授权记录

- `pond-water.wav`：CC0 1.0，jackthemurray。
- `leaves-wind.wav`：CC BY 4.0，Gravity Sound；**必须保留署名、来源、授权链接和处理说明**。
- `garden-bird.wav`：CC0 1.0，Shyamal。
- 上述授权独立于仓库代码；`assets/koi-moyu/CREDITS.md` 与 Garden 的 `Credits` 面板都要保留。授权不是阻断，只是发布时的署名义务。

---

## 6. 分期与验收

### P0 · 纸面四时（1–2 个工作日量级）

**交付**
- Paper 季节状态：真实日期默认 + Esc 手选；`SurfaceEcology.rebuild()` 生效；春/夏/秋/冬四张 1280×720 证据。
- Paper 天气：`Dry / Drizzle / Rain / Snow`；40 秒内单向天气段；雪粒子不抢 Garden。
- Paper `My koi`：标记一条鱼、命名、localStorage、刷新后仍在；名字只在指针靠近时出现。
- `Keep this frame` 文件名带季节/日期；仍为纯画面。
- 季节菜单使用 `assets/koi-moyu/thumb/` 的 4 张缩略图（不加载 4K）。

**不做**
- 不加首屏按钮/数字/卡片；
- 不做 24/60 尾、食量榜、手绘；
- 不接 Garden、不接 Open-Meteo。

**验收**
- 首屏 DOM 文本节点不增加；H1/hook 不变。
- 0s/40s 截图能一句话说出变化（云影/雨线/第一片雪），不是“整体滤镜”。
- 四季节能截图各一张；`npm run verify:koi-keep` 不回归；`/koi` ≤700KB；12ms 预算不被突破。
- 清空 localStorage 回到匿名池塘；无新增外部请求。

### P1 · Garden 开池（8–12 个工作日量级）

**交付**
- `/koi/garden` 可进入；四张 1080p 季节底图；24 尾起步、7 花色、最多 60 尾。
- 命名/改名、随机/手绘花纹、放生（至少留 1 尾）；食量榜；性格/年龄。
- 9 粒投喂；晴/多云/雨/雪；月相；乌龟/蟹/蝶/蜓/萤火虫；声音（默认静音）。
- `PondSave` 双向共享：Paper 改的名字在 Garden 可见，反之亦然；`PondAlbum` 可存 Paper/Garden 的带走帧。
- `MENU` 面板：`My Koi`、`Weather`、`Food board`、`Album`、`Settings`；首屏仍三层。

**不做**
- 不做 MoYu 的常驻大卡片/中文 UI；
- 不做账号/云同步；
- 不做 4K 底图进网页首包。

**验收**
- Garden 24 尾、四季节、四天气、月相、生态各有一张 1280×720 证据；手机 390×844 一张。
- 命名→刷新→仍在；Paper/Garden 互读；手绘花纹刷新后仍在；放生二次确认且至少留 1 尾。
- Garden 单 HTML ≤5MB；1080p 30fps 目标；移动端 18 尾/低画质不崩。
- Garden 首屏无大卡片；`MENU` 可滚动；不遮 H1/hook。
- 音频默认 Off；开启后水声/风声/鸟鸣可辨；Credits 可查。

### P2 · 池塘上桌面（8–12 个工作日量级）

**交付**
- Wallpaper Engine 包：Garden + 4K JPEG + `project.json`；Windows 桌面层；点击投喂；暂停/恢复。
- Windows 原生壳（WebView2）：桌面层、点击层、托盘、面板、开机启动；单屏/多屏/跨屏；退出恢复系统壁纸。
- macOS 原生壳：WKWebView 桌面层；菜单栏；多屏/空间。
- 数据目录：`%LOCALAPPDATA%\KoiDesk` / `~/Library/Application Support/KoiDesk`；与网页存档可导入/导出。

**不做**
- 不接管系统壁纸设置；
- 不在壁纸层放大面板；
- 不把 Desk 塞进 `/koi` 单 HTML。

**验收**
- 桌面层在图标下、普通窗口下；点击能投喂；最大化窗口遮挡/锁屏时停止绘制；退出恢复原壁纸。
- 4K 底图不爆显存；单季加载；切季过渡不黑屏。
- 多屏模式可用；数据不丢；安装包 ≤25MB（Wallpaper Engine 包另计）。

### P3 · 池塘的记忆（3–5 个工作日量级）

**交付**
- Pond Album：Paper/Garden 的带走帧统一入库；1280 JPEG；最多 30；可单张导出；不上传。
- Seasonal Firsts：春花瓣/夏萤火/秋枫/冬雪/月升/龟蟹首次；只记录第一次，不做签到。
- `pond.json` 导出/导入；可选导入 MoYu `bichi-pond-v1`（名字/花色/食量）。
- Koi card（可选）：每条鱼一张小卡，名字/花色/年龄/食量/手绘；可导出 PNG，不进入首屏。

**验收**
- 相册刷新后仍在；IndexedDB 配额不足有提示；导出单张与相册元数据一致。
- Firsts 只触发一次；清空存档可重置；不出现“连续签到/任务”。
- 导入 MoYu 存档不破坏现有 `PondSave`；失败有回滚。

---

## 7. 风险与待拍板

| 风险 | 级别 | 处理 |
|---|---|---|
| 两个房间像两个产品 | 高 | 同一 `PondSave`、同一 H1 体系、MENU 互链、Paper 只取 11 尾；先做 Paper→Garden 的 continuity 测试 |
| MoYu 单体脚本改 ESM 成本 | 高 | 先包装 `core/art/gl/scene/audio` 五个模块，`app.js` 不搬；P1 第一周先出“24 尾 + 一张季节底图”最小片，再扩生态 |
| 4K 显存/解码 | 中 | 网页只 1080p；桌面只当前季 4K JPEG；最多缓存 2 季；低显存降 1440 |
| Garden 单 HTML 4–5MB | 中 | 1080p WebP + Opus；首屏不预载 Garden；超过 5MB 就把音频/底图改外置 |
| 音频 CC BY 署名 | 低 | `CREDITS.md` + Credits 面板保留；不影响使用 |
| 许可证记录 | 记录项 | 仓库无 LICENSE 是事实；按你的口径不作为阻断；不在产品里宣称“开源许可”，只写来源 |
| UI 密度回潮 | 中 | Garden 首屏三层；面板只在 MENU；不做 MoYu 常驻卡片 |
| 城市天气隐私 | 中 | 默认关；显式输入城市才请求；Paper 零请求 |
| 移动端 24 尾性能 | 中 | 18 尾、1080p、30fps；低画质 12 尾；先测 390×844 |

**需要拍板的三件事（默认已给出）：**

1. **主形态**：两个房间（推荐）还是单页 `?room=garden`？默认两个房间。
2. **代码复用深度**：Garden 直接包装 MoYu 五模块（推荐）还是先 iframe 独立跑？默认包装五模块，`app.js` 不搬。
3. **桌面优先**：Wallpaper Engine 先行（推荐）还是直接 Windows 原生？默认 WE 先行，原生紧随。

---

## 8. v1 → v2 改了什么

| v1 | v2 |
|---|---|
| 没有 LICENSE 就 clean-room、不搬代码/底图 | 不再以许可证作阻断；素材全量搬入，产品层决定用法 |
| 8K 底图、169MB `pond-bed.js` | 当前是 4K 3840×2160；网页 1080 WebP，桌面 4K JPEG |
| 一个房间、一个 renderer | 两个房间：Paper（zz85）+ Garden（MoYu）；同一 `PondSave` |
| 只做 P0 四时 + 一条鱼 | P0 保留；P1 完整 Garden：24–60 尾、7 花色、命名/手绘/放生/食量榜/月相/生态 |
| 不做 60 尾/食量榜/桌面 | Garden 做；Desk 做；Paper 仍克制 |
| 不接 Open-Meteo | Garden 显式 opt-in；Paper 零请求 |
| 只有 `Keep this frame` | Paper 保持；Garden 加 `Keep this postcard`；统一 Pond Album |
| 没有留存设计 | 命名鱼、相册、Firsts、桌面常驻、季节变化 |
| 不做 4K/素材 | 4K 素材已拉取；1080p 网页包入库；4K 桌面包待 P2 |

---

## 9. 下一步

1. 默认按“两个房间 + P0→P1”推进；先做 P0，拿到四季节/雪/一条鱼的证据，再开 Garden。
2. 如果你更想先看 Garden 的“酷炫”，可以把 P1 提前，P0 只做季节/天气底座；但 `/koi` 的 Paper 体验会少一条“命名鱼”。
3. 如果你坚持单页单 HTML，告诉我；我会把 Garden 改成 `koi-room` 父零件的 canvas 切换方案，并重估 12ms/体积风险。
4. 本版没有改 `/koi` 代码；素材已落地，代码从 P0 开始。

> 融合的边界：**Paper 守住“看鱼”，Garden 把“池塘活着”完整搬进来，Desk 让它一直在。**
