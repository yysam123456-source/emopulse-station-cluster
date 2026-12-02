// 站点文案的**唯一代码来源**。
//
// ★ 为什么需要这个文件：`shared/sites/build.mjs` 里的 `lead` 曾经是我**手写编出来的**
//   （`A permit for a small, unreasonable thing.`），而 `docs/COPY-SITES.md` 的定稿是
//   `A permit to simply be.` —— **两份文案、且代码里那份是编的**。
//   这正是「一致不是目标，单一来源才是」那条规则被违反的样子：
//   当时两份不一样，三个月后只会更不一样。
//
// ★ 纪律：
//   1. 值**逐字**来自 `docs/COPY-SITES.md` 的常量表（文末那张 `UI` / `ENTRY` 表）；
//      `/koi` 的全部上屏文字逐字来自 `COPY-SITES.md` §8（`COPY.koi` 逐键表）。
//   2. `tests/site-build.mjs` 会断言**每个值都能在 COPY-SITES.md 里逐字找到** ——
//      所以这里不能悄悄改文案；改文案必须先改文档。
//   3. 这里只放**已经定稿**的文案。`About` / `Credits` 等长文案由 T13 按文档补，不在这里现编。
//
// ⚠️ 未定稿的一律留空字符串并在注释里写"待 PM"，**不许写占位句子** ——
//   占位句子会被当成真文案上屏，这正是本次事故的形态。

// ── /koi ─────────────────────────────────────────────────────────────────────
// `COPY.koi`：/koi 两个房间（Paper / Garden）、One Cast、Album、画鱼对话框的全部上屏文字。
// 逐键逐字来自 `docs/COPY-SITES.md` §8；键集与该表必须双向相等（`tests/koi-copy.mjs`）。
//
// 规则：
//   · 值全 ASCII（`·` `…` `“”` 一律不用；分隔用 `, ` 或 `...`）。
//   · 键名 `<区>.<元素或用途>[.<状态>]`，小写 camelCase。
//   · 动态串是模板：`{name}` `{count}` `{date}` `{error}` …，用 `fmt()` 插值；
//     复数不另立键（koi 单复数同形）。
//   · `firsts.*` 只在展示时用：存档里只存 `key → ISO 日期`，
//     `fmt(COPY.koi.firsts.<key> ?? COPY.koi.firsts.unknown, { date })`，`date` 由调用方格式化成 `YYYY-MM-DD`。
//   · Firsts 的说明句不再写进存档（v1 的 `日期|中文` 迁移时只留日期）。
//
// 本地化文件（不在文案表里）：下载文件名、localStorage 键、SVG 命名空间 URL、字体栈。
const KOI = {
  /** Paper 房间：Esc 菜单取值、季节条、名牌、40 s Keep。 */
  paper: {
    h1: 'Koi Pond',
    hook: 'Watch the fish. That is all.',
    /** A1 裁决：连续场不设主按钮（2026-11-19）。唯一的非字符串键，键集校验时照样计入。 */
    cta: null,
    /** 历史键：`Watch` 按钮不实现，保留只为旧引用不红。 */
    ctaCopy: 'Watch',
    keepLabel: 'Keep this frame',
    saveNote: 'Saved.',
    look: { ink: 'Ink', paint: 'Watercolour', real: 'Real' },
    touch: { ripple: 'Ripple', feed: 'Feed', call: 'Call' },
    camera: { top: 'Top', angle: '2.5D', orbit: 'Orbit' },
    water: { pebble: 'Pebble', sky: 'Sky', dark: 'Dark' },
    music: { off: 'Off', still: 'Still', flow: 'Flow' },
    /** 名牌 `#paper-name` 的 aria-label；`{name}` 是鱼名。 */
    nameTagAria: 'Rename {name}',
    /** Esc 菜单里 /koi 专属八项的标签；`UI.items` 里这八项的 label 直接取这里。 */
    menu: {
      look: 'Look', touch: 'Touch', camera: 'Camera', water: 'Water',
      weather: 'Weather', music: 'Music', season: 'Season', name: 'Named fish',
    },
  },

  /** Garden 房间：标题、dock、状态行、面板、对话框、toast。 */
  garden: {
    eyebrow: 'MoYu, one pond',
    title: 'Garden',
    sub: 'One pond through the seasons. No countdown, nothing to lose.',
    loading: 'Preparing the pond...',
    /** 启动失败与不可用；`{error}` 是 `error.*` 或异常文本。 */
    error: {
      assets: 'assets could not be read',
      unsupported: 'This browser cannot draw the pond.',
    },

    dock: {
      feed: 'Feed',
      cast: 'One cast',
      fish: 'My koi',
      draw: 'Draw a koi',
      album: 'Album',
      season: 'Seasons',
      weather: 'Weather',
      nightOn: 'Moonlight',
      nightOff: 'Night',
      soundOn: 'Sound',
      soundOff: 'Muted',
    },

    status: {
      /** `{season}` `{weather}` 取 `terms.*`，`{day}` 取 `terms.daylight.*`。 */
      scene: '{season}, {weather}, {day}',
      count: '{count} koi, {moon}',
      hint: 'Tap the water to drop nine grains of food',
      hintNight: 'Tap the reflection of the moon to set a lantern adrift',
    },

    temper: {
      greedy: 'Greedy', timid: 'Timid', loner: 'Loner', tame: 'Friendly',
      /** 花色/性格取不到时的兜底。 */
      easy: 'Easygoing',
    },
    temperNote: {
      greedy: 'First to every meal',
      timid: 'Darts off at the least stir',
      loner: 'Likes its own company',
      tame: 'Stays close to the others',
    },

    panel: {
      closeAria: 'Close',
      fishKicker: 'In the pond',
      fishTitle: 'My koi',
      fishIntro: '{count} koi in the pond. Tap a name to rename it, or Paint to mark it.',
      fishEmpty: 'No koi yet. Cast a line, or import pond.json.',
      /** `{palette}` 取 `terms.palette.*`，`{temper}` 取 `garden.temper.*`。 */
      fishMeta: '{palette}, {temper}, {eaten} grains eaten',
      paint: 'Paint',
      reroll: 'New pattern',
      release: 'Release',
      /** 手绘鱼专属：不显示 Release，显示这个。 */
      takeBack: 'Back to the paper',
      /** 手绘鱼信息行：`{by}` 是署名，未署名传 `garden.panel.unsigned`。 */
      drawnMeta: 'Drawn koi, {by}, generation {n}',
      unsigned: 'unsigned',
      albumKicker: 'Pond album',
      albumTitle: 'Album',
      albumIntro: 'Not a catalogue, and nothing to collect. Only what has already happened.',
      firstsHeading: 'Firsts',
      firstsEmpty: 'No firsts yet. Cast a line, or wait for snow.',
      rankHeading: 'Food rank',
      portableHeading: 'Portable pond',
      seasonKicker: 'Four seasons',
      seasonTitle: 'Change season',
      seasonIntro: 'The picture, the light and the flowers change. The koi stay the same.',
      weatherKicker: 'Weather without failure',
      weatherTitle: 'Weather',
      weatherIntro: 'No countdown. Rain and snow take nothing away.',
      nightOn: 'Watch by moonlight',
      nightOff: 'End moonlight',
      namesOn: 'Names: on',
      namesOff: 'Names: off',
    },

    nameDialog: {
      kicker: 'A name for the pond',
      title: 'Give it a name',
      randomName: 'Another one',
      save: 'Keep this name',
      cancel: 'Not now',
      note: 'Names stay on this device. Nothing is uploaded; there is no account.',
    },

    /** 鱼身点画（marks）。不是「研墨画鱼」——那个在 `draw.*`。 */
    paintDialog: {
      kicker: 'Hand-painted',
      title: 'A few strokes on {name}',
      clear: 'Clear',
      save: 'Done',
      saved: 'The strokes stay on the koi.',
      cancel: 'Not this time',
      note: 'The colour and strokes travel with pond.json.',
    },

    /** 放生二次确认（钓鱼卡与鱼列表共用）。 */
    confirm: {
      releaseKicker: 'Release a koi',
      releaseTitle: 'Release {name}?',
      releaseBody: 'It goes back into the water and leaves the pond.',
      releaseOk: 'Release',
      cancel: 'Keep it',
    },

    toast: {
      bootFailed: 'Garden failed to start: {error}',
      contextLost: 'The water lost its context. Falling back to 2D.',
      lantern: 'The lantern drifts off along the moonlight.',
      scared: '{name} startles and flicks away.',
      shore: 'That is the bank. Drop the food on the water.',
      fed: 'Nine grains land on the water. The koi drift over.',
      foodLeft: 'There is food left. Let them finish it.',
      nightOn: 'Moonlight. Tap its reflection to set a lantern adrift.',
      nightOff: 'Daylight returns.',
      soundOn: 'Water, wind and birds are on.',
      soundOff: 'The pond is quiet again.',
      soundBlocked: 'The browser held the sound back. Tap the page and try again.',
      season: 'Switched to {season}.',
      seasonFailed: 'That season did not load. Staying with the pond as it was.',
      /** 存档守卫丢掉了某尾鱼的 `art`、鱼按原生锦鲤保留（KOI-DRAW-FISH-DESIGN §10、FR-SAV-002）。 */
      artDropped: '{name} has a damaged drawing. Kept as a plain koi.',
      weather: 'Weather: {weather}',
      lastKoi: 'At least one koi stays in the pond.',
      released: '{name} is back in the water.',
      /** 以下三条是 PRD 的 P1（血缘），本轮无代码位置。 */
      pair: 'They are partners now.',
      egg: 'An egg at the edge of a leaf.',
      hatch: 'A small koi has hatched.',
    },
  },

  /** One Cast 六态：idle 不显示 HUD，只留按钮键。 */
  cast: {
    button: {
      idle: 'Cast',
      cast: 'Wait',
      /** wait 态的按钮是「收竿」= 结束这一竿。 */
      wait: 'Reel in',
      /** bite / reel 两态同一个按钮：按住收线。 */
      reel: 'Hold to reel',
      caught: 'Look',
    },
    text: {
      cast: 'The float arcs out toward the water.',
      wait: 'The float stands. Wait for a fish; there is no hurry.',
      bite: 'A bite. Reel in now.',
      reel: 'Keep holding. A little more line.',
      caught: 'It came up.',
    },
    toast: {
      bite: 'The float dipped. Reel in.',
      noSpot: 'No clear spot on the water.',
      cancelled: 'Reeled in. The water settles again.',
      pondFull: 'The pond is full at 60. This one can only be released.',
      kept: '{name} swims into the pond.',
      released: 'You put it back. It flicks its tail and swims off.',
    },
    card: {
      kicker: 'One cast. You brought one up.',
      namePlaceholder: 'Give it a name',
      randomName: 'Another name',
      keep: 'Keep',
      release: 'Release',
      note: 'Pond {count}/60. Nothing is locked, nothing is spent, no countdown.',
      /** 花色圆点的 aria-label；`{name}` 取 `terms.palette.*`。 */
      paletteAria: 'Pattern: {name}',
    },
  },

  /** Album：统计、Firsts、食量榜、画过的鱼、pond.json 导入导出、署名。 */
  album: {
    stat: {
      fish: 'koi', casts: 'casts', keeps: 'kept', releases: 'released', releasedFish: 'returned', firsts: 'firsts',
    },
    rankRow: '{name}, {eaten} grains',
    credit: 'Artwork and simulation: MoYu (YYTT20261026), adapted. Water and field recordings: jackthemurray (CC0), Shyamal (CC0), Gravity Sound, "Leaves in the Wind", CC BY 4.0.',
    /** 「画过的鱼」页。 */
    drawn: {
      heading: 'Drawn koi',
      empty: 'No drawn koi yet. Grind some ink at the desk and draw one.',
      returnToPond: 'Back to the pond',
      returnedToPond: '{name} is back in the pond.',
      born: 'Born {date}',
    },
    export: {
      button: 'Export pond.json',
      done: 'The pond is yours now. You can also pass it on.',
    },
    import: {
      button: 'Import pond.json',
      badJson: 'The JSON could not be parsed.',
      notPond: 'The file is not a pond.json object.',
      noName: 'A koi record has no name.',
      noFish: 'No usable koi records',
      done: 'pond.json imported. The pond picks up where it left off.',
      failed: 'Import failed: {error}',
    },
  },

  /** 研墨画鱼：入口、对话框、工具、墨色、校验、入池过渡。 */
  draw: {
    entry: 'Draw a koi',
    title: 'Draw a koi',
    sub: 'It need not look like a koi. In water, it becomes one.',
    paperAria: 'Drawing paper',
    previewAria: 'Preview of the koi',
    /** 对话框 × 关闭键的 aria-label（NFR-005）。 */
    close: 'Close',
    brush: { thin: 'Thin', medium: 'Medium', thick: 'Thick' },
    tool: { undo: 'Undo', clear: 'Clear', eraser: 'Erase', guide: 'Faint guide' },
    /** 五个预设墨色的名字（色值见 KOI-DRAW-FISH-PRD FR-DRW-004）+ 自定义。 */
    ink: {
      pineSoot: 'Pine soot', cinnabar: 'Cinnabar', ochre: 'Ochre', indigo: 'Indigo', gamboge: 'Gamboge', custom: 'Custom',
    },
    signPlaceholder: 'Sign it (optional)',
    namePlaceholder: 'Name it (optional)',
    submit: 'Into the pond',
    cancel: 'Not now',
    hint: {
      oneStroke: 'One more stroke',
      tooSmall: 'A few more strokes, a little larger',
      /** 画迹超出存档上限（> 200 笔或 > 4096 B，设计 §4.7 守卫）：提交只能禁用。 */
      tooMuchInk: 'That is a lot of ink. Clear a few strokes.',
    },
    toast: {
      swim: 'It moved.',
      pondFull: 'The pond is full. Take one back to the paper, or release a koi.',
      quota: 'This one stays on the paper for now.',
      returned: 'Back on the paper. Bring it back whenever you like.',
      /** Paper 的鱼留在纸面：画完的那一刻给一句，说明它没有跑去 Garden。 */
      paperDone: "It is in this paper's water now.",
    },
    transition: { skip: 'Tap anywhere to skip' },
  },

  /** 术语：季节、天气、房间、花色、月相、昼夜、鱼名、开关。两房间共用一张表。 */
  terms: {
    season: { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' },
    /** Paper 词表 dry/drizzle/rain/snow；Garden 词表 sunny/cloudy/rain/snow；`snow` 两边同义。 */
    weather: { dry: 'Dry', drizzle: 'Drizzle', rain: 'Rain', snow: 'Snow', sunny: 'Sunny', cloudy: 'Cloudy' },
    room: { paper: 'Paper', garden: 'Garden' },
    /** 键 = `P.PALETTES[i].kind`；`koi` 是取不到时的兜底。 */
    palette: {
      kohaku: 'Kohaku', sanke: 'Sanke', ogon: 'Ogon', utsuri: 'Shiro Utsuri',
      tancho: 'Tancho', karasu: 'Karasu', benigoi: 'Benigoi', koi: 'Koi',
    },
    /** 月相八档，按 `scene.js` `moonPhase` 的顺序 new … waningCrescent。 */
    moon: {
      new: 'new moon', waxingCrescent: 'waxing crescent', firstQuarter: 'first quarter', waxingGibbous: 'waxing gibbous',
      full: 'full moon', waningGibbous: 'waning gibbous', lastQuarter: 'last quarter', waningCrescent: 'waning crescent',
    },
    daylight: { day: 'day', night: 'night' },
    /** 默认鱼名（「小满」节气英译）；`fishNameUnnamed` 是存档里没有名字时的兜底。 */
    fishNameDefault: 'Grainbud',
    fishNameUnnamed: 'Unnamed',
    /** 24 个随机鱼名；顺序对应上游 `core.js` 的名单，`Object.values()` 可直接遍历。 */
    fishNames: {
      fairday: 'Fairday', grainbud: 'Grainbud', cinnabar: 'Cinnabar', rainy: 'Rainy', whitedew: 'Whitedew',
      marigold: 'Marigold', seedling: 'Seedling', moongazer: 'Moongazer', firstleaf: 'Firstleaf', jadefloat: 'Jadefloat',
      moonmirror: 'Moonmirror', crimsondot: 'Crimsondot', springwater: 'Springwater', amber: 'Amber', pineink: 'Pineink',
      peachbud: 'Peachbud', longpeace: 'Longpeace', ripple: 'Ripple', gleanlight: 'Gleanlight', dawndew: 'Dawndew',
      minorheat: 'Minorheat', asyouwish: 'Asyouwish', roundy: 'Roundy', roamer: 'Roamer',
    },
    on: 'On',
    off: 'Off',
  },

  /** Firsts：存档只存 `key → ISO 日期`，这里是展示句，都含 `{date}`。 */
  firsts: {
    visit: 'First visit on {date}.',
    firstCast: 'First cast on {date}.',
    firstKeep: 'First koi kept on {date}.',
    firstRelease: 'First release on {date}.',
    firstNight: 'First night by the pond on {date}.',
    firstSnow: 'First snow fell on {date}.',
    firstPaint: 'First koi painted on {date}.',
    firstLantern: 'First lantern set adrift on {date}.',
    drawn: 'First koi drawn on {date}.',
    drawnSwim: 'A drawn koi swam for the first time on {date}.',
    /** 四季：键名就是存档键 `spring` … `winter`。 */
    spring: 'First spring on {date}.',
    summer: 'First summer on {date}.',
    autumn: 'First autumn on {date}.',
    winter: 'First winter on {date}.',
    migrated: 'Moved over from the old MoYu pond on {date}.',
    import: 'Came back from pond.json on {date}.',
    /** 存档里出现表外键时的兜底。P1：firstOffspring / generation3 本轮无代码位置。 */
    unknown: 'A first, on {date}.',
    firstOffspring: 'First offspring on {date}.',
    generation3: 'Third generation on {date}.',
  },
};

export const COPY = Object.freeze({
  license: {
    h1: 'License',
    hook: 'A permit to simply be.',
    /** 定稿 CTA 文案（`ENTRY.license.cta`）。盖章交互整件在站点作用域（T12 已收缩），
     *  现在没有触发者，所以**不挂 CTA 节点** —— 挂一个点了没反应的按钮比没有更糟。 */
    cta: null,
    ctaCopy: 'Stamp it',
    // 许可证正文（COPY-SITES §1「/license 卡」+ §5 第 23 条终稿）。
    // 此前只画在导出 PNG 上、屏幕上没有 —— 纸看起来是空的，就是漏了这一层。
    cardTitle: 'PERMIT TO REST',
    serialLabel: 'No.',
    declaration: 'This permit entitles the holder to rest, to stop explaining, and to take up space.',
    sealSub: 'NO COPY KEPT.',
    /** 纸角二级提示里的两个动作词（COPY-SITES §3「审批完成后（低对比，二级）」）。
     *  ⚠️ 这两个动作必须**真的看得见**才配写在这儿：`tests/license-stay.mjs` 的像素段
     *  会量"拖光 / 折角"各自改变了多少像素，低于世界自身噪声就算失败。 */
    playNote: 'drag to move the light · f to fold the corner',
    /** 终态唯一按钮（COPY-SITES §3:130「审批完成后的唯一按钮 | Save it」）。
     *  此前模板里手写着 `Save this card`，与定稿不一致 —— 属于"代码自己编文案"的同一个洞。 */
    saveLabel: 'Save it',
    /** 保存完成后的原位反馈（COPY-SITES §3）；2s 后回退。 */
    saved: 'Saved.',
    /** 折角按钮；纸上可点，不是菜单里的死项。 */
    foldLabel: 'Fold the corner',
    unfoldLabel: 'Unfold the corner',
    /** 章面文字（COPY-SITES §3:127）。此前写在模板里，属于"屏幕上的字不都来自 COPY"。 */
    sealText: 'APPROVED',
    /** 纸角二级按钮（COPY-SITES §3:131）。同上。 */
    againLabel: 'Stamp again',
  },
  hug: {
    h1: 'Hug',
    hook: 'Send a little warmth as a link.',
    cta: 'Let it go',
    copyLink: 'Copy the link',
    copied: 'Copied.',
  },
  still: {
    h1: 'Still',
    hook: 'Nothing here needs an answer.',
    /** 定稿 CTA 是 'Sit' —— 现在真的把世界视角沉下去（cue('sit')）。 */
    cta: 'Sit',
    ctaCopy: 'Sit',
    copyLine: 'Copy the line',
    copied: 'Copied.',
    stayHint: 'Stay as long as you like.',
    /** 五档由光的状态决定；第 5 句是落点，不要改。 */
    lines: [
      'The light is still on the water.',
      'The light is leaving the surface.',
      'The light is thinner than when you sat down.',
      'The light is almost under.',
      'The light is gone. The water is still here.',
    ],
  },
  koi: KOI,
  // `koiPond` 别名已于 2026-12-02 删除：首屏三层的键只在 `COPY.koi.paper` 里，
  // 取法一律写 `COPY.koi.paper.h1` / `.hook` / `.keepLabel`。
  /** 启动遮罩与失败提示；只在状态真的需要时出现。 */
  boot: {
    preparing: 'Preparing the world…',
    slow: 'The world is taking longer than it should. The page is still usable.',
    unsupported: 'This browser cannot draw the world. Paper and text remain.',
  },
});

/**
 * 按键取 `/koi` 文案并插值。
 *
 * 第一个参数两种用法：
 *   · 键：相对 `COPY.koi` 的点路径，`fmt('garden.toast.released', { name })`；
 *   · 模板：已经是文案值，`fmt(COPY.koi.firsts.visit, { date })`。
 * 键找不到就抛错（`sites/koi/**` 里写错键在静态门就该红，不要在运行时静默吞掉）。
 * 模板里的占位 `{x}` 没有对应参数时原样保留，方便肉眼看出漏传。
 *
 * @param {string} key 键（相对 `COPY.koi`）或模板
 * @param {Record<string, string | number>} [params] 占位值
 * @returns {string}
 */
export function fmt(key, params) {
  let value = KOI;
  for (const part of key.split('.')) {
    value = value == null ? undefined : value[part];
  }
  if (typeof value !== 'string') {
    // 长得像键却取不到字符串 = 写错了键；文案值都含空格或占位，不会被误判。
    if (/^[A-Za-z_$][\w$]*(?:\.[\w$]+)+$/.test(key)) {
      throw new Error(`copy.mjs: COPY.koi.${key} does not exist or is not a string`);
    }
    value = key;
  }
  if (!params) return value;
  return value.replace(/\{(\w+)\}/g, (match, name) => (
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
  ));
}

/**
 * L5 UI 文案（四站一致，不得逐站改写）—— 逐字来自 `docs/COPY-SITES.md` 的 `UI` 表。
 *
 * `channel` 是**每个控件属于哪条通道**（`COPY-SITES.md` §通道四分类）：
 *   · `ui`          —— 纯 UI，不改世界
 *   · `world-param` —— 改世界的**持续状态**（LOD / reducedMotion / 音频输出），不是事件
 *   · `world-input` —— 世界输入（指针）
 *   · `world-inject`—— 世界**注入**（一次"决定"）
 * 四站合计只允许 **1 处 world-inject**（`#cta`）。`tests/site-dom.mjs` 会数。
 *
 * `/koi` 专属项的 label / 默认值直接取 `COPY.koi`（COPY-SITES §8），不在这里再抄一份。
 */
export const UI = Object.freeze({
  menuTitle: 'MENU',
  items: [
    { id: 'menu-sound', label: 'Sound', value: 'Off', channel: 'ui' },
    { id: 'menu-motion', label: 'Motion', value: 'Full', channel: 'world-param' },
    { id: 'menu-quality', label: 'Quality', value: 'High', channel: 'world-param' },
    // 只给 /hug：麦克风是**可选输入**，不是默认权限请求。build.mjs 按 slug 过滤。
    { id: 'menu-wind', label: 'Wind', value: 'Off', channel: 'world-input' },
    // /koi 的原作控制：都藏在 Esc 里，首屏仍然只有标题、引导和画面。
    { id: 'menu-look', label: KOI.paper.menu.look, value: KOI.paper.look.ink, channel: 'world-param', only: 'koi' },
    { id: 'menu-touch', label: KOI.paper.menu.touch, value: KOI.paper.touch.ripple, channel: 'world-param', only: 'koi' },
    { id: 'menu-camera', label: KOI.paper.menu.camera, value: KOI.paper.camera.top, channel: 'world-param', only: 'koi' },
    { id: 'menu-water', label: KOI.paper.menu.water, value: KOI.paper.water.pebble, channel: 'world-param', only: 'koi' },
    { id: 'menu-weather', label: KOI.paper.menu.weather, value: KOI.terms.weather.dry, channel: 'world-param', only: 'koi' },
    { id: 'menu-season', label: KOI.paper.menu.season, value: KOI.terms.season.spring, channel: 'world-param', only: 'koi' },
    { id: 'menu-name', label: KOI.paper.menu.name, value: KOI.terms.fishNameDefault, channel: 'ui', only: 'koi' },
    { id: 'menu-music', label: KOI.paper.menu.music, value: KOI.paper.music.off, channel: 'world-param', only: 'koi' },
    { id: 'menu-about', label: 'About', value: '', channel: 'ui' },
    { id: 'menu-credits', label: 'Credits', value: '', channel: 'ui' },
    { id: 'menu-close', label: 'Close', value: '', channel: 'ui' },
  ],
  creditsValue: 'Parts are adapted from public demos or written here. Each part names its source in its README.',
  privacy: 'Nothing here is sent anywhere.',
  /** 启动失败前缀（四站共用）：`${UI.bootError}${message}` 进 `#boot-error`。末尾空格是文案的一部分。 */
  bootError: 'Failed to start. ',
});

export default COPY;
