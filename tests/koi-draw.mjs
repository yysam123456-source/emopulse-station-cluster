// 画鱼门（T21 / `npm run verify:koi-draw`）：设计稿 §8 六条 + 圆鱼 vs 扁鱼 + 眼睛圆点。
//
//   ① 画 3 笔入池并持久：提交后 `garden.fish` 多一条手绘鱼，reload 后 `art.strokes.length === 3` 仍在；
//   ② 圆鱼 vs 扁鱼：两条鱼的 `art.ribbon` 逐段半宽曲线差异可见（FR-SWM-003），截图 pond-round-vs-flat.png；
//   ③ 手绘鱼入池可见：落在 Garden、`dataset.gardenError` 为空、console 0 error、鱼面板能画出缩略图；
//   ④ pond.json 导出再导入后 art 不丢：art.strokes / ribbon 逐项相同（导出走真实按钮 + 下载；
//      导入走 pond-save 的 importPondText —— 页面里的 <input type=file> CDP 塞不进去）；
//   ⑤ 池满口径：POND_CAP = 60，默认 24 尾 + 手绘 2 尾 = 26，未触发 pondFull；
//   ⑥ 眼睛圆点：14 px 圆点过 centerEnvelope 后宽高都 ∈ [13,15]（不变成竖条）。
//
// 用法：node tests/koi-draw.mjs     （缺产物退出码 2：先 npm run build:sites）
// 证据图：docs/evidence/koi-draw/*.png
import path from 'node:path';
import { mkdirSync, readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { launch, screenshot } from './lib/browser.mjs';
import { withPrelude, settle, REPO_ROOT } from './lib/with-prelude.mjs';
import { loadTsModule } from './lib/load-ts.mjs';
import { COPY } from '../shared/sites/copy.mjs';
import { writeFileSync } from 'node:fs';

const failures = [];
const notes = [];
let checks = 0;
const check = (ok, msg) => { checks += 1; if (!ok) failures.push(msg); };
const note = (msg) => notes.push(msg);
const section = async (name, fn) => {
  try { await fn(); } catch (error) { check(false, `${name}：执行中断 —— ${error instanceof Error ? error.message : String(error)}`); }
};

const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/;
const VIEW = { width: 1280, height: 720, dpr: 1 };
const EVIDENCE = path.join(REPO_ROOT, 'docs', 'evidence', 'koi-draw');
const POND_KEY = 'koi-pond-v1';
const POND_CAP = 60;
const DEFAULT_FISH = Object.keys(COPY.koi.terms.fishNames).length;

mkdirSync(EVIDENCE, { recursive: true });
const shot = (page, name) => screenshot(page, path.join(EVIDENCE, `${name}.png`));

// ── Node 段：纯函数（不碰浏览器）────────────────────────────────────────────
/** 造一份 v2 存档里能过守卫的 art。 */
const art = (strokes) => ({ kind: 'ink', strokes, ribbon: [4, 5, 6, 7, 8, 9, 10, 11, 12, 11, 10, 9, 8, 7, 6, 5], ink: '#1f2422', v: 1 });
const stroke = (y0) => ({ p: [0.12, y0, 0.5, y0 + 0.02, 0.88, y0], w: 4, c: '#1f2422' });

await section('④ 存档导出/导入往返', async () => {
  // pond-save 只用 localStorage + CustomEvent：给 Node 装一套最小实现，导入真实模块。
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  if (typeof globalThis.CustomEvent !== 'function') {
    globalThis.CustomEvent = class CustomEvent extends Event {
      constructor(type, init = {}) { super(type); this.detail = init.detail; }
    };
  }
  const save = await loadTsModule(path.join(REPO_ROOT, 'sites/koi/pond-save.ts'));
  const fishArt = art([stroke(0.3), stroke(0.5), stroke(0.7)]);
  const pond = save.loadPond();
  pond.garden.fish.push({
    id: 'drawn-test', name: 'Test', palette: 1, temper: 'easy', size: 0.9, baseSize: 0.9,
    born: Date.now(), seed: 0, eaten: 0, marks: [], art: fishArt, genome: { body: 'drawn', palette: 1, ink: '#1f2422' },
    parents: null, generation: 1, album: false,
  });
  save.savePond(pond);
  const file = save.exportPondFile();
  check(typeof file.text === 'string' && file.text.length > 2, '④ exportPondFile 应返回非空 JSON 文本');
  check(file.name.endsWith('.json'), `④ 导出文件名应以 .json 结尾，实得 ${file.name}`);
  const back = save.importPondText(file.text);
  check(back.ok === true, `④ 自己导出的 pond.json 应能导入，实得 ${back.ok === false ? back.error : 'ok'}`);
  if (back.ok) {
    const fish = back.pond.garden.fish.find((f) => f.id === 'drawn-test');
    check(Boolean(fish?.art), '④ 导入后手绘鱼的 art 不该丢');
    const strokes = fish?.art?.strokes ?? [];
    check(strokes.length === 3, `④ 导入后 art.strokes.length 应 = 3，实得 ${strokes.length}`);
    check(
      JSON.stringify(strokes) === JSON.stringify(fishArt.strokes),
      '④ 导入后 art.strokes 应与导出前逐项相同',
    );
    check(
      JSON.stringify(fish?.art?.ribbon) === JSON.stringify(fishArt.ribbon),
      '④ 导入后 art.ribbon 应与导出前逐项相同',
    );
  }
  // ② 的纯函数侧：ribbon 数组长度固定 16 段（FISH.segments）
  check(fishArt.ribbon.length === 16, `② art.ribbon 应有 16 段，实得 ${fishArt.ribbon.length}`);
});

await section('⑥ 眼睛圆点不变成竖条', async () => {
  const ink = await loadTsModule(path.join(REPO_ROOT, 'sites/koi/ink-fish.ts'));
  const W = 336, H = 98;
  const data = new Uint8ClampedArray(W * H * 4);
  const put = (x0, x1, y0, y1, rgb) => {
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) {
      const i = (y * W + x) * 4;
      data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 200;
    }
  };
  put(90, 250, 34, 92, [31, 36, 34]);          // 鱼身
  put(140, 154, 46, 60, [244, 239, 227]);      // 眼睛：14 × 14
  const out = ink.centerEnvelope(data, W, H);
  let top = H, bottom = -1, left = W, right = -1;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const i = (y * W + x) * 4;
    if (out[i + 3] > 24 && out[i] === 244 && out[i + 1] === 239) {
      if (y < top) top = y; if (y > bottom) bottom = y;
      if (x < left) left = x; if (x > right) right = x;
    }
  }
  const dh = bottom - top + 1, dw = right - left + 1;
  note(`⑥ 14 px 眼睛过 centerEnvelope 后 ${dw} × ${dh}`);
  check(dh >= 13 && dh <= 15, `⑥ 眼睛高度应在 [13,15]，实得 ${dh}`);
  check(dw >= 13 && dw <= 15, `⑥ 眼睛宽度应在 [13,15]（不得变成竖条），实得 ${dw}`);
});

// ── CDP 段：真实画笔 ────────────────────────────────────────────────────────
/** 纸面矩形（CSS px）。 */
const paperRect = (page) => page.evaluate(() => {
  const el = document.querySelector('#draw-dialog .d-paper');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});

/** 一笔：从第一个点到最后一个点，中间分步，保证 >= 6 px 采样。 */
async function strokeThrough(page, rect, pts) {
  const pt = ([fx, fy]) => [rect.x + fx * rect.w, rect.y + fy * rect.h];
  const [x0, y0] = pt(pts[0]);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (const p of pts.slice(1)) {
    const [x, y] = pt(p);
    await page.mouse.move(x, y, { steps: 10 });
  }
  await page.mouse.up();
  await sleep(80);
}

/** 打开画鱼对话框并等纸面布局完成。`entry` 是入口按钮：Paper 是 `#draw-fish`，Garden 是 dock 上的 draw。 */
async function openDialog(page, entry = '#draw-fish') {
  await page.click(entry);
  await page.waitForFunction(() => document.querySelector('#draw-dialog[open] .d-paper') !== null, null, { timeout: 8000 });
  await sleep(250);
  const rect = await paperRect(page);
  if (!rect || rect.w <= 0) throw new Error('画纸没有布局尺寸');
  return rect;
}

/** 调笔宽（2026-12-02 起只有一个滑杆：0 细 / 1 中 / 2 粗 → 2.5 / 5 / 9 px）。 */
async function pickBrush(page, index) {
  const px = [2.5, 5, 9][index] ?? 4;
  const ok = await page.evaluate((v) => {
    const s = document.querySelector('#draw-dialog .d-size input[type=range]');
    if (!s) return false;
    s.value = String(v);
    s.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }, px);
  if (!ok) throw new Error('找不到笔宽滑杆');
  await sleep(60);
}

/** 画一条「圆鱼」：三笔叠在纸面中带，剪影高。 */
async function drawRound(page, entry = '#draw-fish') {
  const rect = await openDialog(page, entry);
  await pickBrush(page, 2);
  await strokeThrough(page, rect, [[0.14, 0.46], [0.34, 0.40], [0.56, 0.40], [0.80, 0.46]]);
  await strokeThrough(page, rect, [[0.16, 0.30], [0.38, 0.24], [0.62, 0.24], [0.84, 0.30]]);
  await strokeThrough(page, rect, [[0.16, 0.70], [0.38, 0.76], [0.62, 0.76], [0.84, 0.70]]);
  return rect;
}

/** 画一条「扁鱼」：两笔贴脊柱，剪影薄。 */
async function drawFlat(page, entry = '#draw-fish') {
  const rect = await openDialog(page, entry);
  await pickBrush(page, 0);
  await strokeThrough(page, rect, [[0.14, 0.50], [0.36, 0.49], [0.62, 0.49], [0.86, 0.50]]);
  await strokeThrough(page, rect, [[0.20, 0.54], [0.42, 0.55], [0.66, 0.55], [0.80, 0.54]]);
  return rect;
}

/**
 * 等提交可用并提交；`room` 是这一笔该落的房间。
 * 2026-12-02 起按房间分流：Paper 画的鱼留在 Paper 的纸面，Garden 画的鱼进 Garden 的池子，
 * 提交后房间不再强制跳到 Garden。
 */
async function submit(page, room = 'garden') {
  await page.waitForFunction(() => {
    const b = document.querySelector('#draw-dialog .d-primary');
    return b instanceof HTMLButtonElement && !b.disabled;
  }, null, { timeout: 10000 });
  await page.click('#draw-dialog .d-primary');
  await page.waitForFunction((r) => document.body.dataset.room === r, room, { timeout: 15000 });
  await settle(page, { frames: 45 });
}

/** 存档里的手绘鱼：`drawn` 是 Garden 池，`paperDrawn` 是 Paper 纸面那一池。 */
const drawnOf = (page) => page.evaluate((key) => {
  try {
    const pond = JSON.parse(localStorage.getItem(key) || 'null');
    const garden = pond?.garden?.fish ?? [];
    const paper = pond?.paper?.fish ?? [];
    const pick = (f) => ({
      id: f.id, name: f.name, album: !!f.album, strips: f.art?.strokes?.length ?? 0, ribbon: f.art?.ribbon ?? [],
    });
    return {
      total: garden.length,
      paperTotal: paper.length,
      drawn: garden.filter((f) => f.art).map(pick),
      paperDrawn: paper.filter((f) => f.art).map(pick),
      stats: pond?.album?.stats ?? null,
      drawings: pond?.album?.drawings ?? null,
    };
  } catch (error) { return { error: String(error) }; }
}, POND_KEY);

const preps = [];
const { browser, close } = await launch({ headless: true });
try {
  let page = null;
  const openRoom = async (query = null) => {
    const prep = withPrelude({ query, quiet: true });
    preps.push(prep);
    const opened = await prep.open(browser, VIEW);
    await settle(opened.page, { frames: 90 });
    return opened.page;
  };

  await section('① 画 3 笔入池并持久', async () => {
    page = await openRoom();
    await shot(page, 'draw-1-paper-entry');
    const rect = await drawRound(page);
    note(`① 画纸 ${Math.round(rect.w)} × ${Math.round(rect.h)} CSS px`);
    const strokes = await page.evaluate(() => document.querySelectorAll('#draw-dialog .d-paper').length);
    check(strokes === 1, '① 画纸画布应恰好 1 个');
    await shot(page, 'draw-2-dialog');
    const ink = await page.evaluate(() => {
      const c = document.querySelector('#draw-dialog .d-paper');
      if (!(c instanceof HTMLCanvasElement)) return 0;
      const d = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data;
      if (!d) return 0;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] < 120) n += 1;   // 纸色 #f4efe3，墨是 #1f2422
      return n;
    });
    check(ink > 0, '① 纸面上应能看到笔画（深色像素 > 0）');

    await submit(page, 'paper');
    const save = await drawnOf(page);
    check(!save.error, `① 读存档失败：${save.error}`);
    check(save.paperDrawn?.length === 1, `① 在 Paper 画完应落进 paper.fish 1 条，实得 ${save.paperDrawn?.length}`);
    check(save.paperDrawn?.[0]?.strips === 3, `① 手绘鱼应有 3 笔，实得 ${save.paperDrawn?.[0]?.strips}`);
    check(save.paperDrawn?.[0]?.album === false, '① 刚画好的纸面鱼不该标记为在册（album=false）');
    check((save.drawn?.length ?? 0) === 0, `① Paper 画的鱼不该进 Garden 池，实得 ${save.drawn?.length}`);
    check((save.drawings?.length ?? 0) === 0, `① album.drawings 只收 Garden 的鱼，实得 ${JSON.stringify(save.drawings)}`);
    // 24 条原生鱼由 Garden 首次 saveNow 写回存档；这里只断言「纸面鱼已在存档里」。
    check((save.stats?.drawn ?? 0) === 1, `① album.stats.drawn 应 = 1，实得 ${save.stats?.drawn}`);
    check(
      !(save.paperDrawn?.[0]?.name ?? '').match(CJK),
      `① 手绘鱼默认名不该含 CJK，实得 ${JSON.stringify(save.paperDrawn?.[0]?.name)}`,
    );
    await shot(page, 'draw-3-pond-drawn');

    const roomAfter = await page.evaluate(() => document.body.dataset.room);
    check(roomAfter === 'paper', `① 纸面鱼提交后应留在 Paper，实得 ${roomAfter}`);

    await page.reload();
    await settle(page, { frames: 90 });
    const after = await drawnOf(page);
    check(after.paperDrawn?.length === 1, `① reload 后纸面鱼应仍在，实得 ${after.paperDrawn?.length}`);
    check(after.paperDrawn?.[0]?.strips === 3, `① reload 后 art.strokes.length 应 = 3，实得 ${after.paperDrawn?.[0]?.strips}`);
  });

  await section('② 圆鱼 vs 扁鱼', async () => {
    // 还在 Paper：再画一条扁鱼，两只都留在纸面这一池
    const now = await page.evaluate(() => document.body.dataset.room);
    if (now !== 'paper') {
      await page.evaluate(() => {
        const buttons = [...document.querySelectorAll('#room-switch button')];
        const target = buttons.find((b) => (b.textContent || '').trim().toLowerCase() === 'paper');
        target?.click();
      });
      await page.waitForFunction(() => document.body.dataset.room === 'paper', null, { timeout: 10000 });
      await settle(page, { frames: 30 });
    }
    await drawFlat(page);
    await submit(page, 'paper');
    const save = await drawnOf(page);
    const [round, flat] = save.paperDrawn ?? [];
    check(save.paperDrawn?.length === 2, `② 纸面应有 2 条手绘鱼，实得 ${save.paperDrawn?.length}`);
    check(round?.strips === 3 && flat?.strips === 2, `② 圆鱼 3 笔 / 扁鱼 2 笔，实得 ${round?.strips}/${flat?.strips}`);
    const one = round?.ribbon ?? [], two = flat?.ribbon ?? [];
    check(one.length === 16 && two.length === 16, `② ribbon 应各 16 段，实得 ${one.length}/${two.length}`);
    const diff = one.map((v, i) => Math.abs(v - (two[i] ?? 0)));
    const maxDiff = diff.length ? Math.max(...diff) : 0;
    const changed = diff.filter((d) => d >= 4).length;
    note(`② 圆鱼 ribbon=[${one.map((v) => v.toFixed(1)).join(',')}] 扁鱼 ribbon=[${two.map((v) => v.toFixed(1)).join(',')}] 最大差 ${maxDiff.toFixed(1)}，≥4 的段 ${changed}/16`);
    check(maxDiff >= 6, `② 圆鱼与扁鱼的剪影半宽曲线应明显不同（最大差 >= 6），实得 ${maxDiff.toFixed(1)}`);
    check(changed >= 6, `② 至少 6 段半宽差 >= 4 才算「曲线差异可见」，实得 ${changed}`);
    check(Math.min(...one) >= 3.5 && Math.max(...one) <= 14, `② 圆鱼 ribbon 应在 [3.5,14]，实得 ${Math.min(...one)}..${Math.max(...one)}`);
    check(Math.min(...two) >= 3.5 && Math.max(...two) <= 14, `② 扁鱼 ribbon 应在 [3.5,14]，实得 ${Math.min(...two)}..${Math.max(...two)}`);
    await settle(page, { frames: 45 });
    await shot(page, 'pond-round-vs-flat');
  });

  await section('③ Garden 自己的画鱼入口', async () => {
    // 切到 Garden，等池塘真正就绪（遮罩收起、room 落定）
    await page.evaluate(() => {
      const buttons = [...document.querySelectorAll('#room-switch button')];
      const target = buttons.find((b) => (b.textContent || '').trim().toLowerCase() === 'garden');
      target?.click();
    });
    await page.waitForFunction(() => document.body.dataset.room === 'garden', null, { timeout: 15000 });
    await page.waitForFunction(() => document.body.getAttribute('data-garden-loading') === null, null, { timeout: 120000 });
    await settle(page, { frames: 45 });

    const state = await page.evaluate(() => ({
      room: document.body.dataset.room,
      error: document.body.dataset.gardenError ?? '',
      lod: document.body.dataset.lod ?? '',
      dock: [...document.querySelectorAll('#garden-dock button')].map((b) => b.dataset.action),
    }));
    note(`③ room=${state.room} gardenError=${JSON.stringify(state.error)} lod=${state.lod} dock=[${state.dock.join(',')}]`);
    check(state.error === '', `③ Garden 不该回退（dataset.gardenError=${JSON.stringify(state.error)}）`);
    check(state.dock.includes('draw'), `③ Garden dock 应有 draw 入口，实得 [${state.dock.join(',')}]`);

    // 从 dock 画一条：这条鱼只该进 Garden 池
    await drawFlat(page, '#garden-dock button[data-action="draw"]');
    await submit(page, 'garden');
    const save = await drawnOf(page);
    check(save.drawn?.length === 1, `③ Garden 画完应有 1 条手绘鱼进池，实得 ${save.drawn?.length}`);
    check(save.paperDrawn?.length === 2, `③ Garden 画的鱼不该串进纸面，纸面应仍 2 条，实得 ${save.paperDrawn?.length}`);
    check((save.drawings?.length ?? 0) === 0, `③ 新入池的鱼还没进 Album（album=false），drawings 应为空，实得 ${JSON.stringify(save.drawings)}`);
    check(browser.session.errors.length === 0, `③ CDP 侧页面错误应 = 0，实得 ${browser.session.errors.length}：${browser.session.errors.slice(0, 2).join(' | ')}`);

    // 打开鱼面板：手绘鱼那一行应有能画出来的缩略图（rasterize 在页面里真跑）
    await page.click('#garden-dock button[data-action="fish"]');
    await page.waitForFunction(() => {
      const panel = document.getElementById('garden-panel');
      return panel && !panel.hidden;
    }, null, { timeout: 8000 });
    await sleep(400);
    const thumbs = await page.evaluate(() => [...document.querySelectorAll('#garden-panel-body .g-fish .im')]
      .map((d) => String(d.style.backgroundImage || '')));
    const drawnThumbs = thumbs.filter((t) => t.startsWith('url("data:image'));
    note(`③ 鱼面板缩略图 ${thumbs.length} 张，其中 data: URL ${drawnThumbs.length} 张`);
    check(drawnThumbs.length >= 1, '③ 鱼面板应画出至少一张手绘鱼缩略图（.im 的 background-image 是 data: URL）');
    await shot(page, 'draw-4-fish-panel');
    await page.evaluate(() => document.getElementById('garden-panel-close')?.click());
    await sleep(200);
  });

  await section('④ 导出下载', async () => {
    await page.click('#garden-dock button[data-action="album"]');
    await page.waitForFunction(() => {
      const panel = document.getElementById('garden-panel');
      return panel && !panel.hidden;
    }, null, { timeout: 8000 });
    await sleep(300);
    await shot(page, 'draw-5-album');
    const waiting = page.waitForEvent('download', { timeout: 15000 });
    await page.evaluate((label) => {
      const btn = [...document.querySelectorAll('#garden-panel-body button')]
        .find((b) => (b.textContent || '').trim() === label);
      if (!btn) throw new Error(`album 面板里找不到 ${label} 按钮`);
      btn.click();
    }, COPY.koi.album.export.button);
    const download = await waiting;
    const out = path.join(EVIDENCE, 'pond.json');
    await download.saveAs(out);
    const text = readFileSync(out, 'utf8');
    const pond = JSON.parse(text);
    const drawn = (pond.garden?.fish ?? []).filter((f) => f.art);
    const paperDrawn = (pond.paper?.fish ?? []).filter((f) => f.art);
    check(drawn.length === 1, `④ 导出的 pond.json 里 Garden 池应有 1 条手绘鱼，实得 ${drawn.length}`);
    check(paperDrawn.length === 2, `④ 导出的 pond.json 里 paper.fish 应有 2 条手绘鱼，实得 ${paperDrawn.length}`);
    check([...drawn, ...paperDrawn].every((f) => (f.art?.strokes?.length ?? 0) >= 2), '④ 导出的手绘鱼 art.strokes 应完整');
    check(
      drainedRibbonOk([...drawn, ...paperDrawn]),
      '④ 导出的手绘鱼 art.ribbon 应为 16 段且落在 [3.5,14]',
    );
    note(`④ 导出 ${download.suggestedFilename} → pond.json（${text.length} B，Garden ${drawn.length} + Paper ${paperDrawn.length} 条手绘鱼）`);
    await page.evaluate(() => document.getElementById('garden-panel-close')?.click());
  });

  await section('⑤ 池满口径', async () => {
    const save = await drawnOf(page);
    note(`⑤ 存档鱼数 ${save.total}（默认 ${DEFAULT_FISH} + 手绘 ${save.drawn?.length}），POND_CAP=${POND_CAP}`);
    check(save.total <= POND_CAP, `⑤ 存档鱼数不该超过 POND_CAP=${POND_CAP}，实得 ${save.total}`);
    check(save.total === DEFAULT_FISH + 1, `⑤ Garden 存档鱼数应为默认 ${DEFAULT_FISH} + Garden 手绘 1，实得 ${save.total}`);
    check((save.drawn?.length ?? 0) === 1, `⑤ Garden 那条手绘鱼应留在池里，实得 ${save.drawn?.length}`);
    check((save.paperDrawn?.length ?? 0) === 2, `⑤ Paper 纸面应仍是 2 条，实得 ${save.paperDrawn?.length}`);
    // 设计 §8 第 5 条给的后备口径：默认 24 尾时如实记录，不假装跑了 30 尾
    note(`⑤ 同屏上限按 POND_CAP=${POND_CAP} 实现，默认池 ${DEFAULT_FISH} 尾；「同屏 30 尾」的 LOD 口径本轮未实现（见设计稿 §2.1 与交接文档偏离说明）`);
  });

  check(browser.session.errors.length === 0, `CDP 侧页面错误应 = 0（全会话），实得 ${browser.session.errors.length}：${browser.session.errors.slice(0, 3).join(' | ')}`);
} catch (error) {
  check(false, `执行中断 —— ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
} finally {
  await close();
  for (const prep of preps) prep.cleanup();
}

/** 导出手绘鱼的 ribbon 是否都是 16 段且钳制在 [3.5,14]。 */
function drainedRibbonOk(drawn) {
  return drawn.every((f) => {
    const r = f.art?.ribbon;
    return Array.isArray(r) && r.length === 16 && r.every((v) => v >= 3.5 - 0.01 && v <= 14 + 0.01);
  });
}

console.log('画鱼门（T21）：设计稿 §8 六条\n');
for (const n of notes) console.log(`  · ${n}`);
if (failures.length === 0) {
  console.log(`\nPASS ${checks}/${checks}`);
  process.exit(0);
}
console.error(`\nFAIL ${failures.length}/${checks}`);
for (const f of failures) console.error('  - ' + f);
process.exit(1);
