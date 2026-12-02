# COPY-SITES — 四站英文文案终稿

> 只放文案，不放议论。作者：产品。**消费者：`shared/sites/copy.mjs`（构建期逐字校验）；四座站；`/koi` 的两个房间 Paper / Garden、One Cast、Album、画鱼对话框（§8）。`**
>
> **这份文档现在是一条构建输入的单一来源**：`shared/sites/copy.mjs` 逐字照抄这里，`site-build` 断言每个值都能在本文找到原文（变异验证过：塞回旧句立刻红）。**所以改任何一个字都是协同改动**：先改这里，再改 `copy.mjs`，否则构建红。**不许为了过门去改本文——本文是标准，不是产物。** **`content/*.ts` 是未迁移的旧文案源**：虽被站点 TS 文件 import，但**不进构建产物**；现行门只校验 `copy.mjs`。§5/§6 的替换表是历史迁移记录，今天照它跑 grep 会在 content/ 上全红而构建全绿——这是"两套源并存"的已标注现状，**不是构建坏了**。
>
> **praise = 冻结 legacy**：仓库有 `sites/praise/`（源码完整、仍在注册表），但**无构建产物、不进 `copy.mjs`、不接入本期产品口径**。本文 §5/§6 里所有 `praise.ts` 行都是**历史句式规范**（给将来复用者看），**不是本站待办**。四站口径仍是 `/license` `/hug` `/still` `/koi`。
>

> **2026-11-25 现状（优先于本文历史迁移段）**：路由是 `/koi`（不是 `/koi-pond`），承载 zz85 完整锦鲤池的 ink / paint / real 三种 look。`/koi` 没有主按钮；停留 ≥40s 后出现 `Keep this frame`（保存当前帧 PNG），Look / Touch / Camera / Water / Weather / Music 仍只在 Esc 菜单里，`?style=` 是正式深链接。
>
> **2026-12-01 收口（优先于上面两段）**：Garden 已收编为 `koi-pond` 零件的 host，全场只剩 `#stage` 一块 canvas 与一个 WebGL2 上下文；`#garden` canvas 不存在了。本轮同时补上两件会影响上屏的东西：① 研墨画鱼对话框（§8.5）与入池过渡；② `?style=` 深链接与 Look 菜单重新写 `body.dataset.koiStyle`（`real` 是深水，CSS 因此把标题换成浅字）。Paper 的常驻文字仍是 §8.1 那两块（季节条、名牌）加房间切换。

> 三条铁律（每句都过了一遍）：**不声称任何健康/疗愈效果** · **不编造社交证据**（不出现"有人回赠""已送达""有人在等你"——零服务端不可能知道） · **不出现**消费引导、外部链接、注册入口、连续天数、打卡、进度成就、"你今天完成了"。
>
> 词数按 §2.1 的三层限制：H1 ≤ 2 词、hook ≤ 12 词、主按钮 ≤ 3 词。**以下全部是终稿，没有备选。**

---

## 1. 首屏三层

### `/license` · room

| 层 | 英文 | 词数 |
|---|---|---|
| H1 | `License` | 1 |
| hook | `A permit to simply be.` | 5 |
| 主按钮 | `Stamp it` | 2 |

### `/hug` · field

| 层 | 英文 | 词数 |
|---|---|---|
| H1 | `Hug` | 1 |
| hook | `Send a little warmth as a link.` | 7 |
| 主按钮 | `Let it go` | 3 |

### `/still` · tide

| 层 | 英文 | 词数 |
|---|---|---|
| H1 | `Still` | 1 |
| hook | `Nothing here needs an answer.` | 5 |
| 主按钮 | `Sit` | 1 |

### `/koi` · ink / paint / real

| 层 | 英文 | 词数 |
|---|---|---|
| H1 | `Koi Pond` | 2 |
| hook | `Watch the fish. That is all.` | 6 |
| 主按钮 | **无** | 0 |

> **2026-11-19 A1 裁决**：这一站是连续场，读位置不读「决定」；`cta = null`（代码里是 `COPY.koi.paper.cta`）。旧文档里的 `Watch` 按钮**不实现**——一个不改变任何东西的按钮会把「看鱼」降级成「任务」。
| 主按钮 | `Watch` | 1 |

**首屏除此之外一个字都没有。** 没有副标题、没有页脚、没有版本号、没有"向下滚动"、没有第二个按钮、没有跨站链接。

> **2026-12-01 已知偏差（`/koi`，待产品裁决，本文不自行改规则）**：`/koi` Paper 首屏目前另有三块常驻小 DOM——房间切换 `Paper / Garden`、四季缩略条、名牌（默认 `Grainbud`，点击改名）；Garden 首屏有 H2、一句副题、状态行与 8 个 dock 按钮。它们都不是主按钮，但确实超出了「三层」。文案已全部收进 §8；要不要把它们收进 Esc 菜单或手势，是 PRODUCT-FORM 的事，不在本文改。

---

## 2. Esc 二级菜单（四站共用一套，标签必须完全一致）

| 位置 | 标签 | 值 / 选项 | 默认 |
|---|---|---|---|
| 菜单标题 | `MENU` | — | — |
| 第 1 项 | `Sound` | `Off` / `On` | `Off` |
| 第 2 项 | `Motion` | `Full` / `Reduced` | 跟随系统；系统为 reduce 时 `Reduced` |
| 第 3 项 | `Quality` | `High` / `Normal` / `Low` | `High` |
| 第 4 项（仅 `/hug`） | `Wind` | `Off` / `On` | `Off` |
| 第 5 项 | `About` | 见下（每站一段，≤ 30 词） | — |
| 第 6 项 | `Credits` | `Parts are adapted from public demos or written here. Each part names its source in its README.` | — |
| 固定末行 | — | `Nothing here is sent anywhere.` | — |
| 关闭 | `Close` | — | — |
| 启动失败前缀（`#boot-error`，四站共用） | — | `Failed to start. `（末尾一个空格，后面拼具体原因） | 2026-12-01 补入 |

### `Wind` 打开后的固定提示（仅 `/hug`）

```
Microphone on. Nothing is recorded. Wind only.
```

关掉即消失。**不出现**"我们听到了你"、"正在聆听"、"吹一下试试"。

### `About` 正文（每站一段，≤ 30 词）

| 站 | 英文 |
|---|---|
| `/license` | `A desk, a sheet of paper, a stamp. The number on your card is the only copy.` |
| `/hug` | `A meadow at dusk. The link carries one thing: which page it came from.` |
| `/still` | `Water, and a light that goes down. No one is counting how long you stay.` |
| `/koi` | `A koi pond in ink, watercolour, or real water. Move the pointer to stir it. Nothing is sent anywhere.` |

### 2.1 每一项走哪条通道（审计结果：**全四站只有 1 处「世界注入」**）

四条通道的定义（来自 `PRODUCT-FORM` §2.3 与 HANDOFF A.3）：

| 通道 | 是什么 | 允许吗 |
|---|---|---|
| **纯 UI** | 只改 DOM / 排版，不触世界 | ✅ 随便加 |
| **世界参数** | 改世界的**持续状态**（LOD、reducedMotion、音频开关），不是事件 | ✅ 允许，但**不得带"决定"语义** |
| **世界输入（连续）** | 连续量（麦克风 level/bands），读的是"多少"，不是"哪一下" | ✅ 允许，只 `/hug` 一处 |
| **世界注入（决定/边沿）** | 一次**决定**，用 `stage.setPointer` 边沿表达 | ⚠️ 每站最多 1 处，且**只准在 UI 真的驱动世界时**用 |

| 站 | 菜单项 | 通道 | 备注 |
|---|---|---|---|
| 四站 | `MENU`（标题）/ `About` / `Credits` / `Close` | 纯 UI | — |
| 四站 | `Sound`（Off/On） | 纯 UI：音频**输出**开关 | 不改世界，只决定你有没有声音 |
| 四站 | `Motion`（Full/Reduced） | 世界参数 | 零件读它降速，是一次设定不是事件 |
| 四站 | `Quality`（High/Normal/Low） | 世界参数 | `setRenderScale` / 预算，同上 |
| `/hug` | `Wind`（Off/On） | 世界输入（连续） | 走 `stage.setAudio`，只有 level/bands，无"决定" |
| `/koi` | `Look`（Ink / Watercolour / Real） | 世界参数 | 切三条渲染路径，不是滤镜 |
| `/koi` | `Touch`（Ripple / Feed / Call） | 世界参数 | 改触摸模式，读位置不读"决定" |
| `/koi` | `Camera`（Top / 2.5D / Orbit） | 世界参数 | 相机档位，可连续转 |
| `/koi` | `Water`（Pebble / Sky / Dark） | 世界参数 | 池底材质 |
| `/koi` | `Weather`（Dry / Drizzle / Rain / Snow） | 世界参数 | 雨档；`Snow` 第四档 2026-12-01 补入（Garden 侧词表是 Sunny / Cloudy / Rain / Snow，见 §8.6） |
| `/koi` | `Season`（Spring / Summer / Autumn / Winter） | 世界参数 | 四季；只重建生态层 |
| `/koi` | `Named fish`（默认 `Grainbud`） | 纯 UI | 点一下打开改名对话框；名字只存本机 |
| `/koi` | `Music`（Off / Still / Flow） | 世界参数 | 音乐档，Sound 开关仍归零件 |
| — | — | — | **以上全部加起来，世界注入 = 0** |

**菜单之外的两处，也要分清**：

| 站 | 控件 | 通道 | 位置 |
|---|---|---|---|
| `/hug` | `Let it go` | **世界注入（决定）** — 全四站唯一一处 | 首屏 |
| `/license` | `Stamp it` | 纯 UI + 站点内时序 | 首屏（三段仪式由站点自己的 DOM 事件驱动，**不进世界**） |
| `/license` | `Stamp again` | 纯 UI + 站点内时序 | **在纸上，不在 Esc 菜单**——把一次仪式动作藏进菜单，它就不是仪式了 |
| `/license` | `Save it` / 复制编号 | 纯 UI（导出是裁切当前帧） | 纸下方 |
| `/still` | `Sit` | 纯 UI + 站点内状态切换 | 首屏 |
| `/still` | `Copy the line` | 纯 UI（已实现） | 停留 ≥40s 后；见 §开放项 |
| `/koi` | **无主按钮** | — | 首屏——连续场，读位置不读"决定"；`cta=null` |
| `/koi` Paper | — | 纯 UI（保存当前帧 PNG） | 停留 ≥40s 后出现 `Keep this frame`；不设主按钮，看鱼仍是主体验 |
| `/koi` Paper | 房间切换 / 季节条 / 名牌 | 纯 UI（`Named fish` 打开对话框） | 常驻的三块小 DOM，不是主按钮；文案见 §8.1 |
| `/koi` Garden | dock（Feed / One cast / My koi / Album / Seasons / Weather / Night / Sound） | 纯 UI 改 Garden 的设置（季节、天气、昼夜、声音）；One Cast 是站内小游戏 | Garden 房间；文案见 §8.2–8.3 |

**审计结论**：全四站 **1 处世界注入**（`/hug` 的 `Let it go`），且它不在任何菜单里。四站里三站完全不需要注入——**这个比例说明「站点是翻译层」是对的：默认不翻译，只在 UI 真的驱动世界时翻译一次。** 若将来算出多于一处，那不是文案问题，是有地方把 UI 当成了世界入口，要先改设计。

---

## 3. 沉浸期文案（随状态出现，其余时间不显示）

### `/license`

| 触发 | 英文 | 出现位置 |
|---|---|---|
| 盖章落下（章面） | `APPROVED` | 纸面，朱砂 |
| 章下副行（小字） | `NO COPY KEPT.` | 纸面，等宽 |
| 开票即印（盖章前后都在） | `No.` + `EMP-YYYYMMDD-NNN` | 纸面，等宽，**可选中**。编号是这张纸一出生就有的，不是盖章授予的 |
| 审批完成后的唯一按钮 | `Save it` | 纸下方 |
| 审批完成后（低对比，二级） | `Stamp again` | 纸角 |
| 审批完成后（低对比，二级） | `drag to move the light · f to fold the corner` | 纸角，`Stamp again` 下一行 |
| 折角按钮（纸角，可点） | `Fold the corner` / `Unfold the corner` | 纸角，与 `Stamp again` 同一行 |
| 保存完成 | `Saved.` | 按钮原位，2s 后回退为 `Save it` |

> **2026-11-19 A1 裁决**：三段状态机**不画进度条、不列三步**；只允许一个极小的状态词（`approved`）落在纸面底部，作为「章已落下」的回声。完整三段只在 Esc 的 About 里说明。

### `/hug`

| 状态 | 英文 |
|---|---|
| `ready`（首屏之后稳定态） | `Ready when the wind is.` |
| `drifting` | `It is on its way.` |
| `away`（种子离场 3s 后） | `Gone. Keep some for yourself.` |
| `away` 之后出现的按钮 | `Copy the link` |
| 从 `?from=hug` 进入时的 hook 下加一行 | `Someone sent you a little warmth.` |
| 从 `?from=hug` 进入时主按钮变为 | `Send one on` |
| 麦克风打开后（停留到关闭） | `Microphone on. Nothing is recorded. Wind only.` |

### `/still`

| 触发 | 英文 |
|---|---|
| 按下 `Sit` 后 10s | `Stay as long as you like.` |
| 停留 ≥ 40s 出现入口 | `Copy the line` |
| 复制完成 | `Copied.` |

五档由**光的状态**决定的句子（这就是带走物的正文，见 §4）：

| 光的状态 | 英文 |
|---|---|
| 1 · 光还满 | `The light is still on the water.` |
| 2 · 开始退 | `The light is leaving the surface.` |
| 3 · 过半 | `The light is thinner than when you sat down.` |
| 4 · 快没了 | `The light is almost under.` |
| 5 · 退完 | `The light is gone. The water is still here.` |

> 第 5 句是全站落点，**不要改**。五句都不含数字。

### `/koi`

| 触发 | 英文 |
|---|---|
| 停留 ≥ 40s 出现入口 | `Keep this frame` |
| 保存完成 | `Saved.` |

> 2026-12-01 起这一句只对 **Paper 房间** 成立：Paper 仍然除 `Keep this frame` / `Saved.` 之外没有状态文案。**Garden 房间**有自己的界面文字（dock、状态行、面板、toast、对话框）与 One Cast 的过程句，全部逐键在 **§8**。这些句子都是「说明眼前这一下」的短句（投喂、换季、放生、收线），不是提示语，也不催人回应——写法见 §8 开头的风格约束。

### 启动遮罩（四站共用）

| 触发 | 英文 |
|---|---|
| 首帧前且未超时 | `Preparing the world…` |
| 首帧已出但 readiness < 1，或超时 | `The world is taking longer than it should. The page is still usable.` |
| L1 世界申报 unsupported（如本机无 WebGPU） | `This browser cannot draw the world. Paper and text remain.` |

> 启动遮罩上的字只允许这三句；没有营销句、没有进度百分比。状态变为 `ready` 或只剩预算降档时，遮罩与这句一起消失。

---

## 4. 带走物文案

### `/license` 卡（**1410 × 1000**；与屏上纸同比例 1.41，等比例裁切）

| 字段 | 内容 | 格式 |
|---|---|---|
| 页眉（等宽，大写） | `PERMIT TO REST` | 常量 |
| 编号标签 | `No.` | 常量 |
| 编号值 | `EMP-20261118-317` | `EMP-YYYYMMDD-NNN`，日期为盖章当日，NNN 为 100–999 |
| 日期 | `2026.11.18` | `YYYY.MM.DD` |
| 宣言句（正文，≤ 2 句） | `This permit entitles the holder to rest, to stop explaining, and to take up space.` | 常量 |
| 章（朱砂，右下 1/6 处恒定） | 主 `APPROVED` · 副 `NO COPY KEPT.` | 常量 |
| 光带角度 | 由按下 `Stamp it` 那一刻的 `frame.t` 决定 | 不写字 |

> 编号在屏幕上**可选中**（这是它作为"主带走物"的唯一条件）。`No copy is kept.` 不进卡片正文，只在 Esc 的固定末行出现。

### `/hug` 链接与已寄出文案

| 项 | 内容 |
|---|---|
| 链接形状 | `https://<host>/hug?from=hug`（`from` 走白名单，非白名单值一律落回 `someone`，且**不回显**任意输入） |
| 复制入口 | `Copy the link` |
| 已寄出（屏幕） | `Gone. Keep some for yourself.` |
| 可复制短句（次载体，本地模板） | 见下方 `HUG_LINES` 终稿，一次给一句 |
| 收链接者看到 | `Someone sent you this link.` + 主按钮 `Send one on` |

`HUG_LINES` 终稿（六句，全部无人称或第二人称，**没有"我"**）：

```
May today be gentle with you.
This one is yours.
For whatever today was.
You do not have to carry it all.
Warmth, no questions asked.
No reply needed. None expected.
```

### `/still` 可复制短句

正文即 §3 那五档之一（按当前光的状态），**不含任何数字**：没有时长、没有米数、没有百分比、没有日期时间。复制范围只含那一句，不含站名、不含 URL。

### `/koi` 图与链接

| 项 | 规定 |
|---|---|
| 图 | PNG，一帧池面。**无边框、无标题、无水印、无任何文字**（含站名与编号） |
| 深链接 | `https://<host>/koi?style=ink|paint|real`；另有 `mode/cam/floor/music` 可组合。`rain=` 是旧名，`weather=` 是新名（Paper 词表 dry/drizzle/rain/snow，Garden 词表 sunny/cloudy/rain/snow）；另有 `season=` `room=paper|garden` `s=`（种子，`seed=` 兼容） |
| 链接说明 | 无。`Keep this frame` 按钮标签自解释；不另加提示语，也不做第二级“复制链接” |

---

## 5. 旧文案替换清单

> **两个节分工**：本节按**问题类型**归类，回答"为什么这句不能留"；执行请用 **§6**（按文件逐行，带行号与替换命令）。
>
> **权威口径：24 处改动 = 23 句替换 + 1 条删除**，其中硬违反 12、语体 7、与终稿冲突 4、删除 1。分布见下表（这张表是自洽的，可直接核对）：
>
> **其中 `praise.ts` 的 10 处是历史句式规范**（站不接入、不进 copy.mjs）；其余 14 处对应四站的旧源 `content/*.ts`。

| 文件 | 硬违反 H | 语体 V | 冲突 C | 删除 D | 小计 |
|---|---|---|---|---|---|
| `hug.ts` | 3 | 4 | 0 | 0 | **7** |
| `still.ts` | 0 | 0 | 2 | 1 | **3** |
| `license.ts` | 0 | 1 | 1 | 0 | **2** |
| `koi.ts` | 0 | 1 | 1 | 0 | **2** |
| `praise.ts` | 9 | 1 | 0 | 0 | **10** |
| **合计** | **12** | **7** | **4** | **1** | **24** |

（此前报过 21、22，都是漏计：`praise` 的 `exportedEn` 一度在脚注、`koi` 的 pond `description` 一度只在脚注。以本表为准。）

### 5.1 硬违反 · 必须改（编造社交证据 / 承诺）

| # | 文件 | 键 / 位置 | 旧 | 新 | 问题 |
|---|---|---|---|---|---|
| 1 | `hug.ts` | `hookEn` | `Send a hug. Someone will hug you back.` | `Send a little warmth as a link.` | 声称有人会回赠 |
| 2 | `hug.ts` | `awayEn` | `Delivered. Keep some for yourself.` | `Gone. Keep some for yourself.` | 声称已送达 |
| 3 | `hug.ts` | `HUG_LINES[3]` | `Take a breath. I am with you.` | `No reply needed. None expected.` | 编造一个陪伴者"我" |
| 4 | `praise.ts` | `OPENERS[2]` | `You made someone else feel lighter.` | `You got through the part nobody saw.` | 编造用户对他人的影响 |
| 5 | `praise.ts` | `MIDDLES[1]` | `Your effort has been seen, even when nobody said it.` | `The effort was real, whether or not it was noticed.` | 声称有人看见 |
| 6 | `praise.ts` | `CLOSERS[2]` | `Someone is glad you exist. That someone is here.` | `This page is glad you came by.` | 声称有人在场 |
| 7 | `praise.ts` | `CLOSERS[5]` | `Come back whenever you need to hear it again.` | `Nothing here expires.` | 留存话术 |
| 8 | `praise.ts` | `MIDDLES[4]` | `Your presence makes ordinary places better.` | `Ordinary places are better with someone in them.` | 编造影响 |
| 9 | `praise.ts` | `MIDDLES[2]` | `You turned a small moment into something warm.` | `Small moments count, even unlogged.` | 编造事件 |
| 10 | `praise.ts` | `MIDDLES[3]` | `You did not give up when it would have been easier.` | `Stopping was allowed, and you kept going anyway.` | 编造事实 |
| 11 | `praise.ts` | `MIDDLES[5]` | `You gave yourself permission to rest. That matters.` | `Rest needs no permission, and none was asked for.` | 编造事件 |
| 12 | `praise.ts` | `MIDDLES[0]` | `Even on the hard days, you found a way.` | `Hard days are hard. That is the whole of it.` | 编造事实 |

### 5.2 语体违反或与终稿冲突 · 应改

| # | 文件 | 键 | 旧 | 新 | 问题 |
|---|---|---|---|---|---|
| 13 | `hug.ts` | `backEn` | `Hug them back` | `Send one on` | 暗示有一个"对方"，且"回赠"不成立 |
| 14 | `hug.ts` | `HUG_LINES[1]` | `You deserve a really good hug.` | `This one is yours.` | `deserve` 是价值判断（夸夸专属，不扩散） |
| 15 | `hug.ts` | `HUG_LINES[2]` | `This one is for getting through it.` | `For whatever today was.` | 预设用户经历了某件事 |
| 16 | `hug.ts` | `HUG_LINES[0]` | `I hope today treats you gently.` | `May today be gentle with you.` | 第一人称 = 虚构一个作者 |
| 17 | `still.ts` | `hookEn` | `A quiet corner. Nothing to do here.` | `Nothing here needs an answer.` | "a quiet corner" 与满幅无轴的构图矛盾（全站没有角落） |
| 18 | `still.ts` | `touchHintEn` | `Hold to stay · slide to look around` | **删除** | 与"零动作"矛盾：没有可环顾的操作 |
| 19 | `still.ts` | `leavingEn` | `Take a little quiet with you.` | `Take the line.` | 带走物是一句话，不是一个氛围 |
| 20 | `license.ts` | `hookEn` | `A permit to simply be. No strings attached.` | `A permit to simply be.` | `No strings attached` 是推销腔 |
| 21 | `koi.ts` | `pond.hookEn` | `A pond you can sit beside, anytime.` | `Watch the fish. That is all.` | `anytime` 是承诺；且"坐"与本站的点触语义不符 |
| 22 | `koi.ts` | `pond.description` | `A quiet koi pond. Watch the fish drift and let the day slow down.` | `A koi pond drawn in characters. Slow water, a few fish, nothing to solve.` | `let the day slow down` 是软性功效暗示 |
| 23 | `license.ts` | `declarationEn` | `You are hereby permitted to rest, to begin again, and to take up space.` | `This permit entitles the holder to rest, to stop explaining, and to take up space.` | 与终稿不一致；"to begin again" 是励志腔，`to stop explaining` 才是这一站的情绪 |
| 24 | `praise.ts` | `exportedEn` | `Keep it. You earned it.` | `Keep it. Nothing here is counted.` | `You earned it` 是价值判断，且暗示有账本 |

附（随"站不做"一起消失，但复用前同规则）：`koi.ts` 的 `ink.description` 含 `meditative`（暗示冥想功效）、`watercolor` 整条不再上线——两段整块删（§6.4）。



### 5.3 中文清理（另计）

`content/*.ts` 的 `hookZh` / `noteZh` / `leavingZh` / `labelZh` / `stageZh` / `declarationZh` / `exportedZh` 等 `*Zh` 键、`controlLabel()` 的 `locale` 参数、`sites/*/override/template.html` 的 `#sub-zh`：**全删**。验收：产物内 `[\u4e00-\u9fff]` 计数 = 0。

---

## 6. `content/*.ts` 可执行替换表（24 处：23 句替换 + 1 条删除）

**怎么用**：行号按当前 HEAD 的 `content/*.ts`（`hug` 38 行 / `koi` 29 / `license` 28 / `praise` 66 / `still` 25）。**行号会随改动漂移，所以每条都给了原文——请用原文匹配（`sed`/编辑器查找替换），行号只用来对照。** 替换后跑 §6.7 的校验命令。

**本节编号按文件顺序，§5 的编号按问题类型——两套编号不同，别混用。** 两处条目数都是 24。

**类型**：`H` = 硬违反（编造社交证据/承诺，必须改）· `V` = 语体违反 · `C` = 与终稿冲突 · `D` = 删除。

### 6.1 `content/hug.ts`

| # | 行 | 类型 | 原文 | 新文 |
|---|---|---|---|---|
| 1 | 4 | **H** | `Send a hug. Someone will hug you back.` | `Send a little warmth as a link.` |
| 2 | 9 | V | `Hug them back` | `Send one on` |
| 3 | 15 | **H** | `Delivered. Keep some for yourself.` | `Gone. Keep some for yourself.` |
| 4 | 20 | V | `I hope today treats you gently.` | `May today be gentle with you.` |
| 5 | 21 | V | `You deserve a really good hug.` | `This one is yours.` |
| 6 | 22 | V | `This one is for getting through it.` | `For whatever today was.` |
| 7 | 23 | **H** | `Take a breath. I am with you.` | `No reply needed. None expected.` |

> 第 24–25 行（`You do not have to carry it all.` / `Warmth, no questions asked.`）**保留**。替换后 `HUG_LINES` 仍为 6 句。
> 第 34–38 行 `backHint()` 的白名单**保留**，但要加一条：`from` 非白名单值落回 `someone` 且**不回显**——现有实现已符合（`allowed.includes`），不动。

### 6.2 `content/still.ts`

| # | 行 | 类型 | 原文 | 新文 |
|---|---|---|---|---|
| 8 | 5 | C | `A quiet corner. Nothing to do here.` | `Nothing here needs an answer.` |
| 9 | 9 | C | `Take a little quiet with you.` | `Take the line.` |
| 10 | 16–17 | **D** | `Hold to stay · slide to look around` + 对应 `touchHintZh`（两行整块删） | — 与"零动作"矛盾：这站没有可环顾的操作 |

> 第 7 行 `noteEn: 'Stay as long as you like.'` **保留**（按 `Sit` 后 10s 出现）。
> 第 12–14 行 `controls` 里的 `labelEn` 保留（`Sit` / `Listen` / `Leave`），但 **`Listen` 与 `Leave` 移入 Esc 菜单**，首屏只留 `Sit`（§2.1 三层限制）。

### 6.3 `content/license.ts`

| # | 行 | 类型 | 原文 | 新文 |
|---|---|---|---|---|
| 11 | 4 | V | `A permit to simply be. No strings attached.` | `A permit to simply be.` |
| 12 | 10 | C | `You are hereby permitted to rest, to begin again, and to take up space.` | `This permit entitles the holder to rest, to stop explaining, and to take up space.` |

> 第 8 行 `stages` **保留**（`verifying` / `stamping` / `approved`），但**不画进度条/不列三步**；首屏只允许一个极小的 `approved` 状态词，完整说明在 Esc 的 About 里（§1.1 的形状裁决，2026-11-19 A1）。
> 第 13 行 `sealText: 'APPROVED'` 保留；章下副行 `NO COPY KEPT.` 是本轮新增，加在 `LICENSE_COPY` 里（键名建议 `sealSub`）。
> 第 14 行 `exportedEn: 'Your license is ready.'` 保留。

### 6.4 `content/koi.ts`

| # | 行 | 类型 | 原文 | 新文 |
|---|---|---|---|---|
| 13 | 6 | C | `A pond you can sit beside, anytime.` | `Watch the fish. That is all.` |
| 14 | 9 | V | `A quiet koi pond. Watch the fish drift and let the day slow down.` | `A koi pond drawn in characters. Slow water, a few fish, nothing to solve.` |

> **整块删除**：第 11–18 行（`ink`）与第 19–26 行（`watercolor`）——本期只做 `/koi-pond` 一条路由，风格切换器不存在（§4.1）。`KoiStyle` 类型收成 `'pond'`。
> 删除理由不只"站不做"：`ink.description` 里的 `meditative` 是**暗示冥想功效**的措辞。

### 6.5 `content/praise.ts` — **历史句式规范，非本站待办**（praise = 冻结 legacy，无产物、不进 `copy.mjs`）

| # | 行 | 类型 | 原文 | 新文 |
|---|---|---|---|---|
| 15 | 10 | V | `Keep it. You earned it.` | `Keep it. Nothing here is counted.` |
| 16 | 19 | **H** | `You made someone else feel lighter.` | `Warmth you gave away is still warmth.` |
| 17 | 26 | **H** | `Even on the hard days, you found a way.` | `Hard days are hard. That is the whole of it.` |
| 18 | 27 | **H** | `Your effort has been seen, even when nobody said it.` | `Effort does not need a witness to be real.` |
| 19 | 28 | **H** | `You turned a small moment into something warm.` | `Small moments are allowed to count.` |
| 20 | 29 | **H** | `You did not give up when it would have been easier.` | `Stopping was allowed. It still is.` |
| 21 | 30 | **H** | `Your presence makes ordinary places better.` | `Ordinary places are better with someone in them.` |
| 22 | 31 | **H** | `You gave yourself permission to rest. That matters.` | `Rest needs no permission, and none was asked for.` |
| 23 | 37 | **H** | `Someone is glad you exist. That someone is here.` | `This page is glad you came by.` |
| 24 | 40 | **H** | `Come back whenever you need to hear it again.` | `Nothing here expires.` |

> 这里实际是 **10 条**（上一版把第 15 条放在脚注）。第 17–24 行（`OPENERS[0..1]`、`OPENERS[3..5]`）本轮**不动**，但要登记它们的性质：
> - `You showed up today, and that counts.` —— **允许**："你在这儿"是本页可观测的事实。
> - 其余四条（`The way you keep going…` / `Your patience…` / `You notice things…` / `You are allowed to be proud…`）—— **若将来复用此站，必须重写**：它们对用户的经历下断言，而我们一无所知。

### 6.6 中文清理清单（逐行）

| 文件 | 删除行 |
|---|---|
| `hug.ts` | 5、7、10、12、14、16（`*Zh` 共 6 行）；文件头注释里的"英文主 + 中文副"一并改掉 |
| `still.ts` | 6、8、10、17，以及 12–14 的 `labelZh` 三个值；**并删 `controlLabel()` 的 `locale` 参数**（21–25 行收成 `controlLabel(id)`） |
| `license.ts` | 5、7、9（`stageZh`）、11、15 |
| `koi.ts` | 7、15、23（随 `ink`/`watercolor` 整块删除，18、26 一并消失） |
| `praise.ts` | 5、7、9、11 |

### 6.7 校验命令（**历史迁移记录，不是现行门**）

⚠️ `content/*.ts` 被站点 TS 文件 import，但**不参与构建**；产物文案只认 `shared/sites/copy.mjs`（已兑付终稿）。所以今天直接跑下面四条 grep，**会在 content/ 上全红而构建全绿**——这是"两套源并存"的真实状态，不是构建坏了。**别为让这些命令变绿去改 `copy.mjs`，也别删 content/**；如要消除并存，需主理人另立迁移任务。

```bash
# 1) 中文归零（产物级，dev 期可先只看 content/）
grep -rnP '[\x{4e00}-\x{9fff}]' content/ | grep -v '^content/[a-z]*\.ts:[0-9]*:\s*//' | wc -l   # 期望 0（注释除外）

# 2) 硬违反词归零
grep -rn 'will hug you back\|Delivered\.\|I am with you\|someone else feel\|has been seen\|glad you exist\|Come back whenever\|makes ordinary places\|turned a small moment\|did not give up\|gave yourself permission\|found a way' content/

# 3) 旧 hook 归零（确认新终稿已生效）
grep -rn "A quiet corner\|No strings attached\|sit beside, anytime\|let the day slow down" content/

# 4) 每站 hook 词数（人工核对，≤12）
grep -n "hookEn" content/*.ts
```

---

## 7. 可直接抄进 T13 的常量表

```ts
// L5 UI 共用文案（四站一致，不得逐站改写）
export const UI = {
  menuTitle: 'MENU',
  sound: { label: 'Sound', off: 'Off', on: 'On' },
  motion: { label: 'Motion', full: 'Full', reduced: 'Reduced' },
  quality: { label: 'Quality', low: 'Low', normal: 'Normal' },
  wind: { label: 'Wind', off: 'Off', on: 'On', onNote: 'Microphone on. Nothing is recorded. Wind only.' },
  credits: { label: 'Credits', value: 'Parts adapted from public demos. Each part names its source in its README.' },
  privacy: 'Nothing here is sent anywhere.',
  close: 'Close',
  // 启动失败前缀：`${bootError}${message}` 进 #boot-error。末尾空格是文案的一部分。
  bootError: 'Failed to start. ',
} as const;

// 每站三个入口（首屏三层 + 带走入口）
// `/koi` 的完整键表（COPY.koi，282 叶）见 §8；这里只列首屏三层，键名是 paper.*
export const ENTRY = {
  license:   { h1: 'License',  hook: 'A permit to simply be.',            cta: 'Stamp it' },
  hug:       { h1: 'Hug',      hook: 'Send a little warmth as a link.',   cta: 'Let it go' },
  still:     { h1: 'Still',    hook: 'Nothing here needs an answer.',     cta: 'Sit' },
  koi:       { h1: 'Koi Pond', hook: 'Watch the fish. That is all.',      cta: null },
} as const;
```

---

## 8. `/koi` 文案表（`COPY.koi`，逐键逐字）

> 2026-12-01 生效。`/koi` 的 Paper / Garden 两个房间、One Cast、Album、画鱼对话框的**全部**上屏文字只来自本节；`shared/sites/copy.mjs` 的 `COPY.koi` 逐字照抄这里。改字先改这里，再改 `copy.mjs`。
>
> **红线**：`/koi` 产物里 0 个 CJK 可见字符（先解 `\uXXXX` 再数）。所以本节每一行的英文值都是纯 ASCII——`·` `…` `“”` `—` `×` 一律不用；并列用 `, `，省略用 `...`。
>
> **结构**：`COPY.koi = { paper, garden, cast, album, draw, terms, firsts }`；键名 `<区>.<元素或用途>[.<状态>]`，小写 camelCase。共 **282** 个叶子键（paper 30 · garden 98 · cast 23 · album 22 · draw 32 · terms 58 · firsts 19）；`paper.cta` 是唯一的 `null`。
>
> **风格**：安静、短。按钮 ≤ 3 词，提示 ≤ 12 词，toast 一句一事；不用感叹号，不卖萌。Garden 的副题沿用 `/hug` `/still` 的口吻：陈述眼前的事，不劝、不承诺。英式拼写（watercolour / catalogue），与 §2 About 一致。「失败」不是玩法状态（没有倒计时、没有输、没有体力）；`failed` 只出现在真错误的提示里（启动、导入）。
>
> **占位**：动态串是模板，`{name}` `{count}` `{date}` `{error}` `{season}` `{weather}` `{day}` `{moon}` `{palette}` `{temper}` `{eaten}` `{by}` `{n}`；用 `fmt()` 插值：`fmt('garden.toast.released', { name })`。复数不另立键（koi 单复数同形）。日期一律 `YYYY-MM-DD`。
>
> **机器约定**（给 `tests/koi-copy.mjs` ③）：本节（从这一行到「## 9.」之前）每张表的每一行是「键 | 英文 | 上屏位置」三列；键是相对 `COPY.koi` 的完整点路径，英文与 `copy.mjs` 的值逐字相同（`null` 写成小写）。解析正则：

```
^\| `([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+)` \| `([^`]+)` \|
```

> 本节的键集与 `COPY.koi` 的叶子键集必须双向相等；本节之外（§1–§7、§9）出现 `/koi` 文字只是引用，不算键。
>
> **过渡别名已删除（2026-12-02）**：`COPY.koiPond` 不再存在。此前它是 `COPY.koi.paper` 的同一对象引用，只为三处旧引用保留；现在四处取键都已改成 `COPY.koi.paper.*`：`shared/sites/build.mjs`（`title` / `lead` / `__SITE_H1__` / `__KOI_KEEP__`）、`tests/site-dom.mjs`（`copyOf()` 取 `COPY.koi.paper`）、`tests/koi-copy.mjs` 的断言 ④（只扫 `COPY.koi.*`）。同一个对象的第二个名字不会同步出问题，但它会让读者以为 `COPY.koi` 顶层也有 `h1`。

### 8.1 `paper` · Paper 房间

Esc 菜单的取值、季节条、名牌、40 s 后的 Keep。`paper.menu.*` 是 `/koi` 专属八个菜单项的标签，`UI.items` 里那八项直接取这里，不再抄第二份。

| 键 | 英文 | 上屏位置 |
|---|---|---|
| `paper.h1` | `Koi Pond` | <title> 与 #h1 |
| `paper.hook` | `Watch the fish. That is all.` | #lead |
| `paper.cta` | `null` | 不挂主按钮（A1 裁决） |
| `paper.ctaCopy` | `Watch` | 历史键，不上屏 |
| `paper.keepLabel` | `Keep this frame` | #keep，停留 ≥ 40 s 后出现 |
| `paper.saveNote` | `Saved.` | #keep 点击后 1.8 s |
| `paper.look.ink` | `Ink` | Esc 菜单 #menu-look 值 |
| `paper.look.paint` | `Watercolour` | Esc 菜单 #menu-look 值 |
| `paper.look.real` | `Real` | Esc 菜单 #menu-look 值 |
| `paper.touch.ripple` | `Ripple` | Esc 菜单 #menu-touch 值 |
| `paper.touch.feed` | `Feed` | Esc 菜单 #menu-touch 值 |
| `paper.touch.call` | `Call` | Esc 菜单 #menu-touch 值 |
| `paper.camera.top` | `Top` | Esc 菜单 #menu-camera 值 |
| `paper.camera.angle` | `2.5D` | Esc 菜单 #menu-camera 值 |
| `paper.camera.orbit` | `Orbit` | Esc 菜单 #menu-camera 值 |
| `paper.water.pebble` | `Pebble` | Esc 菜单 #menu-water 值 |
| `paper.water.sky` | `Sky` | Esc 菜单 #menu-water 值 |
| `paper.water.dark` | `Dark` | Esc 菜单 #menu-water 值 |
| `paper.music.off` | `Off` | Esc 菜单 #menu-music 值 |
| `paper.music.still` | `Still` | Esc 菜单 #menu-music 值 |
| `paper.music.flow` | `Flow` | Esc 菜单 #menu-music 值 |
| `paper.nameTagAria` | `Rename {name}` | 名牌 #paper-name 的 aria-label |
| `paper.menu.look` | `Look` | Esc 菜单项标签 |
| `paper.menu.touch` | `Touch` | Esc 菜单项标签 |
| `paper.menu.camera` | `Camera` | Esc 菜单项标签 |
| `paper.menu.water` | `Water` | Esc 菜单项标签 |
| `paper.menu.weather` | `Weather` | Esc 菜单项标签 |
| `paper.menu.music` | `Music` | Esc 菜单项标签 |
| `paper.menu.season` | `Season` | Esc 菜单项标签 |
| `paper.menu.name` | `Named fish` | Esc 菜单项标签 |

### 8.2 `garden` · Garden 房间

标题、dock、状态行、四个面板、三个对话框、toast。Toast 一句一事，不带感叹号。

| 键 | 英文 | 上屏位置 |
|---|---|---|
| `garden.eyebrow` | `MoYu, one pond` | #garden-eyebrow（CSS 转大写） |
| `garden.title` | `Garden` | #garden-title（Garden 房间的 H2） |
| `garden.sub` | `One pond through the seasons. No countdown, nothing to lose.` | #garden-sub |
| `garden.loading` | `Preparing the pond...` | #garden-loading 遮罩（现为空节点，T08 接入） |
| `garden.error.assets` | `assets could not be read` | toast 的 {error}（素材读取失败） |
| `garden.error.unsupported` | `This browser cannot draw the pond.` | toast 的 {error}（无 WebGL2） |
| `garden.dock.feed` | `Feed` | dock 按钮 |
| `garden.dock.cast` | `One cast` | dock 按钮 |
| `garden.dock.fish` | `My koi` | dock 按钮 |
| `garden.dock.draw` | `Draw a koi` | dock 按钮（画鱼入口，画出的鱼留在 Garden 池） |
| `garden.dock.album` | `Album` | dock 按钮 |
| `garden.dock.season` | `Seasons` | dock 按钮 |
| `garden.dock.weather` | `Weather` | dock 按钮 |
| `garden.dock.nightOn` | `Moonlight` | dock 按钮（夜已开） |
| `garden.dock.nightOff` | `Night` | dock 按钮（夜未开） |
| `garden.dock.soundOn` | `Sound` | dock 按钮（声已开） |
| `garden.dock.soundOff` | `Muted` | dock 按钮（声未开） |
| `garden.status.scene` | `{season}, {weather}, {day}` | #garden-status 第 1 行 |
| `garden.status.count` | `{count} koi, {moon}` | #garden-status 第 2 行 |
| `garden.status.hint` | `Tap the water to drop nine grains of food` | #garden-status 提示行（昼） |
| `garden.status.hintNight` | `Tap the reflection of the moon to set a lantern adrift` | #garden-status 提示行（夜） |
| `garden.temper.greedy` | `Greedy` | 鱼列表信息行的 {temper} |
| `garden.temper.timid` | `Timid` | 鱼列表信息行的 {temper} |
| `garden.temper.loner` | `Loner` | 鱼列表信息行的 {temper} |
| `garden.temper.tame` | `Friendly` | 鱼列表信息行的 {temper} |
| `garden.temper.easy` | `Easygoing` | 鱼列表信息行的 {temper} 兜底 |
| `garden.temperNote.greedy` | `First to every meal` | 性格说明（现无读取方，鱼面板 T16 可接） |
| `garden.temperNote.timid` | `Darts off at the least stir` | 性格说明 |
| `garden.temperNote.loner` | `Likes its own company` | 性格说明 |
| `garden.temperNote.tame` | `Stays close to the others` | 性格说明 |
| `garden.panel.closeAria` | `Close` | #garden-panel-close 的 aria-label |
| `garden.panel.fishKicker` | `In the pond` | 鱼面板 kicker #garden-panel-k |
| `garden.panel.fishTitle` | `My koi` | 鱼面板标题 #garden-panel-title |
| `garden.panel.fishIntro` | `{count} koi in the pond. Tap a name to rename it, or Paint to mark it.` | 鱼面板首段 |
| `garden.panel.fishEmpty` | `No koi yet. Cast a line, or import pond.json.` | 鱼面板空态 |
| `garden.panel.fishMeta` | `{palette}, {temper}, {eaten} grains eaten` | 鱼列表每行副标题 |
| `garden.panel.paint` | `Paint` | 鱼列表「绘」按钮 |
| `garden.panel.reroll` | `New pattern` | 鱼列表「换」按钮（重掷花色种子） |
| `garden.panel.release` | `Release` | 鱼列表「放」按钮 |
| `garden.panel.takeBack` | `Back to the paper` | 手绘鱼在鱼列表里的按钮（替代 Release，T16 新增） |
| `garden.panel.drawnMeta` | `Drawn koi, {by}, generation {n}` | 手绘鱼信息行（T16 新增） |
| `garden.panel.unsigned` | `unsigned` | drawnMeta 的 {by} 兜底 |
| `garden.panel.albumKicker` | `Pond album` | Album kicker |
| `garden.panel.albumTitle` | `Album` | Album 标题 |
| `garden.panel.albumIntro` | `Not a catalogue, and nothing to collect. Only what has already happened.` | Album 首段 |
| `garden.panel.firstsHeading` | `Firsts` | Album 小节标题 |
| `garden.panel.firstsEmpty` | `No firsts yet. Cast a line, or wait for snow.` | Firsts 空态 |
| `garden.panel.rankHeading` | `Food rank` | Album 小节标题（食量榜） |
| `garden.panel.portableHeading` | `Portable pond` | Album 小节标题（导入导出） |
| `garden.panel.seasonKicker` | `Four seasons` | 四季面板 kicker |
| `garden.panel.seasonTitle` | `Change season` | 四季面板标题 |
| `garden.panel.seasonIntro` | `The picture, the light and the flowers change. The koi stay the same.` | 四季面板首段 |
| `garden.panel.weatherKicker` | `Weather without failure` | 天气面板 kicker |
| `garden.panel.weatherTitle` | `Weather` | 天气面板标题 |
| `garden.panel.weatherIntro` | `No countdown. Rain and snow take nothing away.` | 天气面板首段 |
| `garden.panel.nightOn` | `Watch by moonlight` | 天气面板「月下观鱼」按钮（夜未开） |
| `garden.panel.nightOff` | `End moonlight` | 天气面板「收起月色」按钮（夜已开） |
| `garden.panel.namesOn` | `Names: on` | 天气面板「名字：开」按钮 |
| `garden.panel.namesOff` | `Names: off` | 天气面板「名字：关」按钮 |
| `garden.nameDialog.kicker` | `A name for the pond` | 改名对话框 kicker #name-dialog .k |
| `garden.nameDialog.title` | `Give it a name` | 改名对话框 h2（aria-labelledby 指向它） |
| `garden.nameDialog.randomName` | `Another one` | 改名对话框「换一个」 |
| `garden.nameDialog.save` | `Keep this name` | 改名对话框主按钮 |
| `garden.nameDialog.cancel` | `Not now` | 改名对话框次按钮 |
| `garden.nameDialog.note` | `Names stay on this device. Nothing is uploaded; there is no account.` | 改名对话框脚注 |
| `garden.paintDialog.kicker` | `Hand-painted` | 点画对话框 kicker #paint-dialog .k |
| `garden.paintDialog.title` | `A few strokes on {name}` | 点画对话框 h2 |
| `garden.paintDialog.clear` | `Clear` | 点画对话框「清除」 |
| `garden.paintDialog.save` | `Done` | 点画对话框「画好了」 |
| `garden.paintDialog.saved` | `The strokes stay on the koi.` | 点画保存后的 toast |
| `garden.paintDialog.cancel` | `Not this time` | 点画对话框「不画了」 |
| `garden.paintDialog.note` | `The colour and strokes travel with pond.json.` | 点画对话框脚注 |
| `garden.confirm.releaseKicker` | `Release a koi` | 放生确认对话框 kicker（T12 新增） |
| `garden.confirm.releaseTitle` | `Release {name}?` | 放生确认对话框 h2 |
| `garden.confirm.releaseBody` | `It goes back into the water and leaves the pond.` | 放生确认对话框正文 |
| `garden.confirm.releaseOk` | `Release` | 放生确认对话框主按钮 |
| `garden.confirm.cancel` | `Keep it` | 放生确认对话框次按钮（取消后鱼仍在） |
| `garden.toast.bootFailed` | `Garden failed to start: {error}` | toast（Garden 初始化失败） |
| `garden.toast.contextLost` | `The water lost its context. Falling back to 2D.` | toast（WebGL 上下文丢失回调） |
| `garden.toast.lantern` | `The lantern drifts off along the moonlight.` | toast（放河灯） |
| `garden.toast.scared` | `{name} startles and flicks away.` | toast（点到鱼） |
| `garden.toast.shore` | `That is the bank. Drop the food on the water.` | toast（食落在岸上） |
| `garden.toast.fed` | `Nine grains land on the water. The koi drift over.` | toast（投喂成功） |
| `garden.toast.foodLeft` | `There is food left. Let them finish it.` | toast（上一次的食没吃完） |
| `garden.toast.nightOn` | `Moonlight. Tap its reflection to set a lantern adrift.` | toast（开夜） |
| `garden.toast.nightOff` | `Daylight returns.` | toast（关夜） |
| `garden.toast.soundOn` | `Water, wind and birds are on.` | toast（开声） |
| `garden.toast.soundOff` | `The pond is quiet again.` | toast（关声） |
| `garden.toast.soundBlocked` | `The browser held the sound back. Tap the page and try again.` | toast（浏览器拦住音频） |
| `garden.toast.season` | `Switched to {season}.` | toast（换季成功） |
| `garden.toast.seasonFailed` | `That season did not load. Staying with the pond as it was.` | toast（换季底图加载失败） |
| `garden.toast.artDropped` | `{name} has a damaged drawing. Kept as a plain koi.` | toast（存档守卫丢掉手绘笔画，鱼按锦鲤保留） |
| `garden.toast.weather` | `Weather: {weather}` | toast（换天气） |
| `garden.toast.lastKoi` | `At least one koi stays in the pond.` | toast（池里只剩一尾还要放） |
| `garden.toast.released` | `{name} is back in the water.` | toast（鱼列表放生） |
| `garden.toast.pair` | `They are partners now.` | toast（P1 血缘，本轮无代码） |
| `garden.toast.egg` | `An egg at the edge of a leaf.` | toast（P1 血缘，本轮无代码） |
| `garden.toast.hatch` | `A small koi has hatched.` | toast（P1 血缘，本轮无代码） |

### 8.3 `cast` · One Cast

六态 `idle / cast / wait / bite / reel / caught`。没有超时，所以没有「吐饵」「线松」两句：T11 删 2.6 s / 12 s 超时的同时把这两态一起删，不要为它们补键。

| 键 | 英文 | 上屏位置 |
|---|---|---|
| `cast.button.idle` | `Cast` | #cast-action（idle 时 HUD 隐藏） |
| `cast.button.cast` | `Wait` | #cast-action（抛竿中，disabled） |
| `cast.button.wait` | `Reel in` | #cast-action（等待中：收竿结束） |
| `cast.button.reel` | `Hold to reel` | #cast-action（咬钩 / 收线：按住收线） |
| `cast.button.caught` | `Look` | #cast-action（钓到） |
| `cast.text.cast` | `The float arcs out toward the water.` | #cast-hud .txt（抛竿） |
| `cast.text.wait` | `The float stands. Wait for a fish; there is no hurry.` | #cast-hud .txt（等待） |
| `cast.text.bite` | `A bite. Reel in now.` | #cast-hud .txt（咬钩） |
| `cast.text.reel` | `Keep holding. A little more line.` | #cast-hud .txt（收线） |
| `cast.text.caught` | `It came up.` | #cast-hud .txt（钓到） |
| `cast.toast.bite` | `The float dipped. Reel in.` | toast（咬钩瞬间） |
| `cast.toast.noSpot` | `No clear spot on the water.` | toast（找不到落点） |
| `cast.toast.cancelled` | `Reeled in. The water settles again.` | toast（收竿） |
| `cast.toast.pondFull` | `The pond is full at 60. This one can only be released.` | toast（池满仍点 Keep） |
| `cast.toast.kept` | `{name} swims into the pond.` | toast（Keep 成功） |
| `cast.toast.released` | `You put it back. It flicks its tail and swims off.` | toast（钓鱼卡 Release） |
| `cast.card.kicker` | `One cast. You brought one up.` | #cast-card .k |
| `cast.card.namePlaceholder` | `Give it a name` | #cast-card input 的 placeholder |
| `cast.card.randomName` | `Another name` | #cast-card「换个名字」 |
| `cast.card.keep` | `Keep` | #cast-card 主按钮 |
| `cast.card.release` | `Release` | #cast-card 次按钮（T12 起先弹确认） |
| `cast.card.note` | `Pond {count}/60. Nothing is locked, nothing is spent, no countdown.` | #cast-card .note |
| `cast.card.paletteAria` | `Pattern: {name}` | #cast-card .sw 七个花色圆点的 aria-label（现在没有） |

### 8.4 `album` · Album / Firsts 页 / pond.json

统计格、食量榜、「画过的鱼」页、导入导出与署名。导入错误串由 `pond-save.ts` 的 `importPondText().error` 带到 Garden 的 toast，所以放在这里而不是 `garden.*`。

| 键 | 英文 | 上屏位置 |
|---|---|---|
| `album.stat.fish` | `koi` | Album 统计格标签 |
| `album.stat.casts` | `casts` | Album 统计格标签 |
| `album.stat.keeps` | `kept` | Album 统计格标签 |
| `album.stat.releases` | `released` | Album 统计格标签 |
| `album.stat.releasedFish` | `returned` | Album 统计格标签 |
| `album.stat.firsts` | `firsts` | Album 统计格标签 |
| `album.rankRow` | `{name}, {eaten} grains` | 食量榜每行 |
| `album.credit` | `Artwork and simulation: MoYu (YYTT20261026), adapted. Water and field recordings: jackthemurray (CC0), Shyamal (CC0), Gravity Sound, "Leaves in the Wind", CC BY 4.0.` | Album 署名行 .g-credit |
| `album.drawn.heading` | `Drawn koi` | Album「画过的鱼」页标题（T16 新增） |
| `album.drawn.empty` | `No drawn koi yet. Grind some ink at the desk and draw one.` | 「画过的鱼」空态 |
| `album.drawn.returnToPond` | `Back to the pond` | 「画过的鱼」每条的操作 |
| `album.drawn.returnedToPond` | `{name} is back in the pond.` | toast（放回池塘后） |
| `album.drawn.born` | `Born {date}` | 「画过的鱼」缩略图下的生日 |
| `album.export.button` | `Export pond.json` | Album「导出」按钮 |
| `album.export.done` | `The pond is yours now. You can also pass it on.` | toast（导出后） |
| `album.import.button` | `Import pond.json` | Album「导入」按钮 |
| `album.import.badJson` | `The JSON could not be parsed.` | toast（导入：JSON 解析失败） |
| `album.import.notPond` | `The file is not a pond.json object.` | toast（导入：不是对象） |
| `album.import.noName` | `A koi record has no name.` | toast（导入：鱼记录缺名字） |
| `album.import.noFish` | `No usable koi records` | toast（导入：没有可用鱼） |
| `album.import.done` | `pond.json imported. The pond picks up where it left off.` | toast（导入成功） |
| `album.import.failed` | `Import failed: {error}` | toast（导入异常） |

### 8.5 `draw` · 研墨画鱼

Paper 案上入口与画鱼对话框。提交校验只有两条（≥ 2 笔、墨迹 ≥ 3%），对应 `hint.*` 两句；不做「像不像」的判断，也不为它写句子。

| 键 | 英文 | 上屏位置 |
|---|---|---|
| `draw.entry` | `Draw a koi` | Paper 案上入口 button#draw-fish（aria-label + 可见文字） |
| `draw.title` | `Draw a koi` | #draw-dialog 的 h2（aria-labelledby 指向它） |
| `draw.sub` | `It need not look like a koi. In water, it becomes one.` | #draw-dialog 副标题 |
| `draw.paperAria` | `Drawing paper` | 画布纸面的 aria-label |
| `draw.previewAria` | `Preview of the koi` | 预览小窗的 aria-label |
| `draw.close` | `Close` | draw 对话框 × 关闭键的 aria-label |
| `draw.brush.thin` | `Thin` | 笔三档按钮 |
| `draw.brush.medium` | `Medium` | 笔三档按钮 |
| `draw.brush.thick` | `Thick` | 笔三档按钮 |
| `draw.tool.undo` | `Undo` | 工具按钮 |
| `draw.tool.clear` | `Clear` | 工具按钮 |
| `draw.tool.eraser` | `Erase` | 工具按钮 |
| `draw.tool.guide` | `Faint guide` | 「淡引导线」开关 |
| `draw.ink.pineSoot` | `Pine soot` | 墨色圆点 aria-label |
| `draw.ink.cinnabar` | `Cinnabar` | 墨色圆点 aria-label |
| `draw.ink.ochre` | `Ochre` | 墨色圆点 aria-label |
| `draw.ink.indigo` | `Indigo` | 墨色圆点 aria-label |
| `draw.ink.gamboge` | `Gamboge` | 墨色圆点 aria-label |
| `draw.ink.custom` | `Custom` | 自定义取色的 aria-label |
| `draw.signPlaceholder` | `Sign it (optional)` | 署名输入框 placeholder |
| `draw.namePlaceholder` | `Name it (optional)` | 名字输入框 placeholder |
| `draw.submit` | `Into the pond` | 对话框主按钮（校验不过时 disabled） |
| `draw.cancel` | `Not now` | 对话框次按钮 |
| `draw.hint.oneStroke` | `One more stroke` | 校验提示（笔画 < 2） |
| `draw.hint.tooSmall` | `A few more strokes, a little larger` | 校验提示（墨迹 < 3%） |
| `draw.hint.tooMuchInk` | `That is a lot of ink. Clear a few strokes.` | 校验提示（画迹超出存档上限，提交禁用） |
| `draw.toast.swim` | `It moved.` | toast（手绘鱼入池） |
| `draw.toast.pondFull` | `The pond is full. Take one back to the paper, or release a koi.` | toast（入池时池满） |
| `draw.toast.quota` | `This one stays on the paper for now.` | toast（localStorage 配额异常） |
| `draw.toast.returned` | `Back on the paper. Bring it back whenever you like.` | toast（收回纸页） |
| `draw.toast.paperDone` | `It is in this paper's water now.` | toast（Paper 里画完，鱼留在纸面） |
| `draw.transition.skip` | `Tap anywhere to skip` | 入池过渡层的提示（点任意处跳过） |

### 8.6 `terms` · 术语

两个房间共用的一张词表：季节、天气、房间、花色、月相、昼夜、鱼名、开关。代码里不要再出现第二份枚举。

| 键 | 英文 | 上屏位置 |
|---|---|---|
| `terms.season.spring` | `Spring` | Esc #menu-season 值、季节条文字、Garden 状态行 / 四季面板 / toast |
| `terms.season.summer` | `Summer` | 同上 |
| `terms.season.autumn` | `Autumn` | 同上 |
| `terms.season.winter` | `Winter` | 同上 |
| `terms.weather.dry` | `Dry` | Esc #menu-weather 值 |
| `terms.weather.drizzle` | `Drizzle` | Esc #menu-weather 值 |
| `terms.weather.rain` | `Rain` | Esc #menu-weather 值 + Garden 天气面板 / 状态行 / toast |
| `terms.weather.snow` | `Snow` | Esc #menu-weather 第四档 + Garden 天气面板 |
| `terms.weather.sunny` | `Sunny` | Garden 天气面板 / 状态行 / toast |
| `terms.weather.cloudy` | `Cloudy` | Garden 天气面板 / 状态行 / toast |
| `terms.room.paper` | `Paper` | 房间切换 #room-switch 的 tab 文字 |
| `terms.room.garden` | `Garden` | 房间切换 tab 文字 |
| `terms.palette.kohaku` | `Kohaku` | 鱼列表 {palette}、钓鱼卡花色 aria-label |
| `terms.palette.sanke` | `Sanke` | 同上 |
| `terms.palette.ogon` | `Ogon` | 同上 |
| `terms.palette.utsuri` | `Shiro Utsuri` | 同上 |
| `terms.palette.tancho` | `Tancho` | 同上 |
| `terms.palette.karasu` | `Karasu` | 同上 |
| `terms.palette.benigoi` | `Benigoi` | 同上 |
| `terms.palette.koi` | `Koi` | 鱼列表 {palette} 兜底 |
| `terms.moon.new` | `new moon` | #garden-status 第 2 行的 {moon} |
| `terms.moon.waxingCrescent` | `waxing crescent` | 同上 |
| `terms.moon.firstQuarter` | `first quarter` | 同上 |
| `terms.moon.waxingGibbous` | `waxing gibbous` | 同上 |
| `terms.moon.full` | `full moon` | 同上 |
| `terms.moon.waningGibbous` | `waning gibbous` | 同上 |
| `terms.moon.lastQuarter` | `last quarter` | 同上 |
| `terms.moon.waningCrescent` | `waning crescent` | 同上 |
| `terms.daylight.day` | `day` | #garden-status 第 1 行的 {day} |
| `terms.daylight.night` | `night` | 同上 |
| `terms.fishNameDefault` | `Grainbud` | Esc #menu-name 默认值、Paper 名牌默认名 |
| `terms.fishNameUnnamed` | `Unnamed` | 存档里没有名字时的兜底名 |
| `terms.fishNames.fairday` | `Fairday` | 随机名单第 1 个 |
| `terms.fishNames.grainbud` | `Grainbud` | 随机名单第 2 个（= 默认名） |
| `terms.fishNames.cinnabar` | `Cinnabar` | 随机名单第 3 个 |
| `terms.fishNames.rainy` | `Rainy` | 随机名单第 4 个 |
| `terms.fishNames.whitedew` | `Whitedew` | 随机名单第 5 个 |
| `terms.fishNames.marigold` | `Marigold` | 随机名单第 6 个 |
| `terms.fishNames.seedling` | `Seedling` | 随机名单第 7 个 |
| `terms.fishNames.moongazer` | `Moongazer` | 随机名单第 8 个 |
| `terms.fishNames.firstleaf` | `Firstleaf` | 随机名单第 9 个 |
| `terms.fishNames.jadefloat` | `Jadefloat` | 随机名单第 10 个 |
| `terms.fishNames.moonmirror` | `Moonmirror` | 随机名单第 11 个 |
| `terms.fishNames.crimsondot` | `Crimsondot` | 随机名单第 12 个 |
| `terms.fishNames.springwater` | `Springwater` | 随机名单第 13 个 |
| `terms.fishNames.amber` | `Amber` | 随机名单第 14 个 |
| `terms.fishNames.pineink` | `Pineink` | 随机名单第 15 个 |
| `terms.fishNames.peachbud` | `Peachbud` | 随机名单第 16 个 |
| `terms.fishNames.longpeace` | `Longpeace` | 随机名单第 17 个 |
| `terms.fishNames.ripple` | `Ripple` | 随机名单第 18 个 |
| `terms.fishNames.gleanlight` | `Gleanlight` | 随机名单第 19 个 |
| `terms.fishNames.dawndew` | `Dawndew` | 随机名单第 20 个 |
| `terms.fishNames.minorheat` | `Minorheat` | 随机名单第 21 个 |
| `terms.fishNames.asyouwish` | `Asyouwish` | 随机名单第 22 个 |
| `terms.fishNames.roundy` | `Roundy` | 随机名单第 23 个 |
| `terms.fishNames.roamer` | `Roamer` | 随机名单第 24 个（只有上游名单有） |
| `terms.on` | `On` | Esc #menu-sound 的可见值 |
| `terms.off` | `Off` | 同上 |

### 8.7 `firsts` · Firsts 说明句

存档 `album.firsts` 只存 `key → ISO 日期`（设计 §5）。这里是展示句，每句都含 `{date}`；`date` 由调用方格式化成 `YYYY-MM-DD` 再传入。取键用 `COPY.koi.firsts[key] ?? COPY.koi.firsts.unknown`，未知键不要把裸键名上屏。

| 键 | 英文 | 上屏位置 |
|---|---|---|
| `firsts.visit` | `First visit on {date}.` | Album › Firsts |
| `firsts.firstCast` | `First cast on {date}.` | Album › Firsts |
| `firsts.firstKeep` | `First koi kept on {date}.` | Album › Firsts |
| `firsts.firstRelease` | `First release on {date}.` | Album › Firsts |
| `firsts.firstNight` | `First night by the pond on {date}.` | Album › Firsts |
| `firsts.firstSnow` | `First snow fell on {date}.` | Album › Firsts |
| `firsts.firstPaint` | `First koi painted on {date}.` | Album › Firsts |
| `firsts.firstLantern` | `First lantern set adrift on {date}.` | Album › Firsts |
| `firsts.drawn` | `First koi drawn on {date}.` | Album › Firsts（T15 新增） |
| `firsts.drawnSwim` | `A drawn koi swam for the first time on {date}.` | Album › Firsts（T15 新增） |
| `firsts.spring` | `First spring on {date}.` | Album › Firsts（存档键就是 spring） |
| `firsts.summer` | `First summer on {date}.` | Album › Firsts |
| `firsts.autumn` | `First autumn on {date}.` | Album › Firsts |
| `firsts.winter` | `First winter on {date}.` | Album › Firsts |
| `firsts.migrated` | `Moved over from the old MoYu pond on {date}.` | Album › Firsts |
| `firsts.import` | `Came back from pond.json on {date}.` | Album › Firsts |
| `firsts.unknown` | `A first, on {date}.` | Album › Firsts 的兜底（存档里出现表外键） |
| `firsts.firstOffspring` | `First offspring on {date}.` | P1 血缘，本轮无代码 |
| `firsts.generation3` | `Third generation on {date}.` | P1 血缘，本轮无代码 |


---

## 9. 术语表（`/koi`）

> 四站共用词沿用 §2；这里是 `/koi` 专属。英文以本表为准，代码里的枚举一律取 `COPY.koi.terms.*`，不再出现第二份词表。

| 中文 | 英文 | 键 | 备注 |
|---|---|---|---|
| 锦鲤（原生） | Koi | — | 单复数同形；不写 kois |
| 手绘鱼（研墨画出来的） | Drawn koi | `album.drawn.heading` | 鱼身上点画的叫 hand-painted（marks），不是 drawn koi |
| Paper 房间（水墨池） | Paper | `terms.room.paper` | |
| Garden 房间（四季池塘） | Garden | `terms.room.garden`、`garden.title` | |
| 抛一竿 / 钓鱼 | One Cast | `garden.dock.cast`、`cast.*` | 按钮写 `Cast` / `Reel in` / `Hold to reel` |
| 留下 | Keep | `cast.card.keep` | 钓到的鱼入池 |
| 放生 | Release | `cast.card.release`、`garden.panel.release`、`garden.confirm.releaseOk` | 二次确认；手绘鱼不可放生 |
| 研墨画鱼 | Draw a koi | `draw.entry`、`draw.title` | Paper 案上入口 |
| 图鉴 / 相册 | Album | `garden.dock.album`、`garden.panel.albumTitle` | 「不是图鉴」→ `Not a catalogue` |
| 第一次 | Firsts | `garden.panel.firstsHeading` | 说明句在 `firsts.*`；存档只存 key → ISO 日期 |
| 春 / 夏 / 秋 / 冬 | Spring / Summer / Autumn / Winter | `terms.season.*` | 英式 Autumn，不用 Fall |
| Paper 天气 | Dry / Drizzle / Rain / Snow | `terms.weather.*` | |
| Garden 天气 | Sunny / Cloudy / Rain / Snow | `terms.weather.*` | `snow` 两边同义 |
| 默认鱼名（小满） | Grainbud | `terms.fishNameDefault` | 节气「小满」英译，可改；改名先改这里 |
| 未命名 | Unnamed | `terms.fishNameUnnamed` | |
| 花色（红白 / 大正三色 / 黄金 / 白写 / 丹顶 / 墨鲤 / 纯红） | Kohaku / Sanke / Ogon / Shiro Utsuri / Tancho / Karasu / Benigoi | `terms.palette.*` | 键 = 上游 `PALETTES[i].kind`；兜底 `Koi` |
| 月相八档 | new moon … waning crescent | `terms.moon.*` | 小写，因为拼在状态行中间 |
| 性格（贪 / 怯 / 独 / 亲 / 随缘） | Greedy / Timid / Loner / Friendly / Easygoing | `garden.temper.*` | |
| 收回纸页 / 放回池塘 | Back to the paper / Back to the pond | `garden.panel.takeBack`、`album.drawn.returnToPond` | 手绘鱼专属 |
| 投喂 | Feed | `garden.dock.feed` | 九粒 → `nine grains` |
| 换色（花色） | Pattern | `cast.card.paletteAria` | 鱼列表的「换」按钮是 `New pattern` |
| 昼 / 夜 | day / night | `terms.daylight.*` | 小写，拼在状态行里 |
| 声音开关 | Sound / Muted | `garden.dock.soundOn` / `garden.dock.soundOff` | Esc 菜单的通用档位仍是 `On` / `Off` |
