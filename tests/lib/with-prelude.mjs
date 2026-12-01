// CDP 前置脚本工具：把 dist/koi/index.html 复制到 OS 临时目录，并在 <head> 之后插入一段计数脚本。
//
// 为什么要复制而不是用 CDP 的 addScriptToEvaluateOnNewDocument：tests/lib/cdp.mjs 是最小 CDP 驱动，
// 不封装那条命令；改 HTML 副本最直观，且副本路径就是证据（可复核）。
//
// 前置脚本做什么（全部同步到 document.body.dataset 与 window.__prelude）：
//   1. HTMLCanvasElement.prototype.getContext 调用按类型计数（webgl2 / webgl / 2d），记录 canvas id
//      → data-gl-webgl2 / data-gl-webgl / data-gl-2d（另有 data-gl-webgl2-all / data-gl-webgl-all，见下）。
//   2. requestAnimationFrame：每个 vsync 内的注册数（「本帧待执行」累加；每帧开始时把待执行数存为 rafPerFrame）
//      → data-raf。
//   3. WEBGL_lose_context.loseContext() 调用数 → data-lose。
//   4. console.error 与未捕获异常条数 → data-errors。
//
// 不依赖 CDP 的 addScriptToEvaluateOnNewDocument；缺 dist/koi/index.html 时退出码 2。
//
// 两个口径（webgl2）：`data-gl-webgl2` 只数此刻挂在 DOM 上的画布；`data-gl-webgl2-all` 数全部拿到过上下文且未被 loseContext 的画布。
// 为什么要分：shared/stage/stage.ts 的 detectCapabilities 会用一次性离屏画布 getContext('webgl2') 探能力，
// 且不 loseContext —— 每个站点产物因此都多一个离屏 WebGL2 上下文（Paper 实测 all=2 / dom=1）。
// 门要数「页面上活着的渲染器」用 dom 口径；要抓离屏泄漏用 all 口径。
//
// 用法：
//   import { withPrelude, readPrelude, settle } from './lib/with-prelude.mjs';
//   const { launch } = await import('./lib/browser.mjs');
//   const { browser, close } = await launch({ headless: true });
//   const paper = withPrelude();                                   // Paper
//   const garden = withPrelude({ query: { room: 'garden' } });      // 查询串自动拼到副本 URL 上
//   const { page } = await garden.open(browser, { width: 1280, height: 720, dpr: 1 });
//   await settle(page);                                            // 等站点跑够 90 帧
//   const m = await readPrelude(page);                             // { webgl2, webgl, ctx2d, raf, rafMode, lose, errors, ... }
//   await close(); paper.cleanup(); garden.cleanup();
//
// 命令行自检（对当前产物跑 Paper / Garden 各一次并打印实测值）：
//   node tests/lib/with-prelude.mjs
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { openFile } from './browser.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** 仓库根（tests/lib → 仓库根）。 */
export const REPO_ROOT = path.resolve(HERE, '..', '..');
/** 默认产物路径。 */
export const DEFAULT_PRODUCT = path.join(REPO_ROOT, 'dist', 'koi', 'index.html');

/**
 * 前置脚本的主体。以源码文本（Function.prototype.toString）注入页面，运行在站点任何脚本之前。
 * 只用全局对象；不引入新依赖、不调用 rAF、不建上下文。
 */
function preludeMain() {
  const nativeRaf = window.requestAnimationFrame.bind(window);
  const nativeCancel = window.cancelAnimationFrame.bind(window);
  const nativeGetContext = HTMLCanvasElement.prototype.getContext;
  const nativeError = console.error;

  const rafRecords = new Map();
  let rafSeq = 0;
  let rafPending = 0; // 已注册、尚未被「帧开始」结算的回调数
  let rafLastTs = null;

  const losePatched = new Set();
  // 画布一旦被 loseContext 就从「全部口径」里扣掉：探针画布（detached）lose 后不再算活着的上下文。
  const lostCanvases = new WeakSet();

  const P = {
    getContext: { webgl2: 0, webgl: 0, '2d': 0, other: 0 },
    getContextOk: { webgl2: 0, webgl: 0, '2d': 0, other: 0 },
    getContextCalls: [], // 前 64 次 [{ type, id, ok }]，仅供诊断
    canvasRefs: [], // GL 类（webgl2 / webgl / 其它）每次一条 [{ type, id, ref: WeakRef<canvas> }]，上限 256；2d 只计数（Garden 会建几百个）
    raf: {
      registered: 0, // 累计注册数
      cancelled: 0,
      frames: 0, // 已观察到的 vsync 帧数
      rafPerFrame: 0, // 最近一帧开始时结算的「本帧待执行」数
      history: [], // 最近 120 帧的 rafPerFrame
    },
    loseContext: 0,
    restoreContext: 0,
    loseCalls: [], // [{ id }]，最多 16 条
    consoleError: 0,
    exceptions: 0,
    unhandledRejection: 0,
    errorSamples: [], // 最近 20 条错误文本
  };
  window.__prelude = P;

  const canvasId = (canvas) => (canvas && canvas.id) || `(anon:${canvas ? canvas.tagName.toLowerCase() : 'null'})`;

  // ── 1. getContext 按类型计数 ──
  HTMLCanvasElement.prototype.getContext = function patchedGetContext(type, ...rest) {
    const ctx = nativeGetContext.apply(this, arguments);
    const key = P.getContext[type] !== undefined ? type : 'other';
    const ok = ctx !== null && ctx !== undefined;
    P.getContext[key] += 1;
    if (ok) P.getContextOk[key] += 1;
    if (P.getContextCalls.length < 64) P.getContextCalls.push({ type: key, id: canvasId(this), ok });
    if (key !== '2d' && P.canvasRefs.length < 256) {
      P.canvasRefs.push({ type: key, id: canvasId(this), ref: new WeakRef(this) }); // WeakRef：不阻止探针画布被 GC
    }
    sync();
    return ctx;
  };

  // ── 2. requestAnimationFrame：每个 vsync 内的注册数 ──
  // 「本帧待执行」= 自上一帧开始以来注册的回调数；每帧第一个回调触发时把它结算为 rafPerFrame 并清零。
  window.requestAnimationFrame = function patchedRaf(callback) {
    const id = ++rafSeq;
    const record = { callback, settled: false, cancelled: false };
    rafRecords.set(id, record);
    P.raf.registered += 1;
    rafPending += 1;
    nativeRaf(function preludeTick(ts) {
      rafRecords.delete(id);
      if (record.cancelled) return;
      if (ts !== rafLastTs) {
        rafLastTs = ts;
        P.raf.frames += 1;
        P.raf.rafPerFrame = rafPending;
        P.raf.history.push(rafPending);
        if (P.raf.history.length > 120) P.raf.history.shift();
        for (const other of rafRecords.values()) other.settled = true;
        rafPending = 0;
      }
      record.settled = true;
      sync();
      return typeof callback === 'function' ? callback.call(window, ts) : undefined;
    });
    sync();
    return id;
  };
  window.cancelAnimationFrame = function patchedCancel(id) {
    const record = rafRecords.get(id);
    if (record && !record.cancelled) {
      record.cancelled = true;
      P.raf.cancelled += 1;
      if (!record.settled) rafPending = Math.max(0, rafPending - 1);
    }
    return nativeCancel(id);
  };

  // ── 3. WEBGL_lose_context.loseContext() 调用数 ──
  const patchLose = (extension, canvas) => {
    const proto = Object.getPrototypeOf(extension);
    const target = proto && typeof proto.loseContext === 'function' ? proto : extension;
    if (losePatched.has(target)) return;
    losePatched.add(target);
    const nativeLose = target.loseContext;
    target.loseContext = function patchedLoseContext() {
      P.loseContext += 1;
      if (canvas) lostCanvases.add(canvas);
      if (P.loseCalls.length < 16) P.loseCalls.push({ id: canvasId(canvas) });
      sync();
      return nativeLose.apply(this, arguments);
    };
    if (typeof target.restoreContext === 'function') {
      const nativeRestore = target.restoreContext;
      target.restoreContext = function patchedRestoreContext() {
        P.restoreContext += 1;
        if (canvas) lostCanvases.delete(canvas);
        sync();
        return nativeRestore.apply(this, arguments);
      };
    }
  };
  const patchGetExtension = (Ctor) => {
    if (!Ctor || typeof Ctor.prototype.getExtension !== 'function') return;
    const native = Ctor.prototype.getExtension;
    Ctor.prototype.getExtension = function patchedGetExtension(name) {
      const ext = native.call(this, name);
      if (ext && /WEBGL_lose_context/i.test(String(name)) && typeof ext.loseContext === 'function') {
        try { patchLose(ext, this.canvas); } catch { /* 只读宿主对象：计数失效但不影响页面 */ }
      }
      return ext;
    };
  };
  patchGetExtension(window.WebGL2RenderingContext);
  patchGetExtension(window.WebGLRenderingContext);

  // ── 4. console.error 与未捕获异常 ──
  const sample = (text) => {
    if (P.errorSamples.length < 20) P.errorSamples.push(String(text).slice(0, 200));
  };
  console.error = function patchedConsoleError() {
    P.consoleError += 1;
    sample(Array.prototype.map.call(arguments, (a) => (a instanceof Error ? a.message : String(a))).join(' '));
    sync();
    return nativeError.apply(this, arguments);
  };
  window.addEventListener('error', (event) => {
    P.exceptions += 1;
    sample(event.message || (event.error && event.error.message) || 'error');
    sync();
  });
  window.addEventListener('unhandledrejection', (event) => {
    P.unhandledRejection += 1;
    sample(event.reason instanceof Error ? event.reason.message : String(event.reason));
    sync();
  });

  // ── 同步到 body.dataset（body 尚未出现时跳过，下一次计数变化会再写） ──
  // webgl2 / webgl 分两个口径：
  //   data-gl-webgl2     = 拿到上下文、且此刻仍挂在 DOM 上的画布数（页面上「活的渲染器」）
  //   data-gl-webgl2-all = 拿到上下文、且未被 loseContext 的全部画布数（含离屏探针，如 shared/stage 的 detectCapabilities；
  //                      探针自毁后不再计数，所以 all 与 lose 可以同时为 1）
  const domCount = (type) => P.canvasRefs.reduce((n, c) => n + (c.type === type && (c.ref.deref()?.isConnected ?? false) ? 1 : 0), 0);
  const aliveCount = (type) => P.canvasRefs.reduce((n, c) => {
    if (c.type !== type) return n;
    const canvas = c.ref.deref();
    return n + (canvas && !lostCanvases.has(canvas) ? 1 : 0);
  }, 0);
  function sync() {
    const body = document.body;
    if (!body) return;
    const d = body.dataset;
    d.glWebgl2 = String(domCount('webgl2'));
    d.glWebgl = String(domCount('webgl'));
    d.glWebgl2All = String(aliveCount('webgl2'));
    d.glWebglAll = String(aliveCount('webgl'));
    d.gl2d = String(P.getContextOk['2d']);
    d.raf = String(P.raf.rafPerFrame);
    d.lose = String(P.loseContext);
    d.errors = String(P.consoleError + P.exceptions);
  }
  P.sync = sync;
  document.addEventListener('DOMContentLoaded', sync);
}

/** 注入用的脚本源码（已串行化）。 */
export const PRELUDE_SOURCE = `(${preludeMain.toString()})();`;

/**
 * 把前置脚本插到 <head …> 之后；没有 <head> 时插到 <!doctype …> / <html …> 之后，仍早于任何站点脚本。
 *
 * @param {string} html 产物 HTML
 * @param {string} [prelude] 自定义前置脚本源码（默认 PRELUDE_SOURCE）
 * @returns {string} 插好前置脚本的 HTML
 */
export function injectPrelude(html, prelude = PRELUDE_SOURCE) {
  if (/<\/script/i.test(prelude)) throw new Error('injectPrelude: 前置脚本不能含 </script');
  const tag = `<script>${prelude}</script>`;
  const head = /<head(?:\s[^>]*)?>/i.exec(html);
  if (head) return html.slice(0, head.index + head[0].length) + tag + html.slice(head.index + head[0].length);
  const htmlTag = /<html(?:\s[^>]*)?>/i.exec(html);
  if (htmlTag) return html.slice(0, htmlTag.index + htmlTag[0].length) + '<head>' + tag + '</head>' + html.slice(htmlTag.index + htmlTag[0].length);
  return tag + html;
}

/**
 * 读页面里的计数（配合 browser.mjs 的 page.evaluate）。
 * 返回扁平字段 + 原始对象；dataset 与 __prelude 都读，便于断言「同步是否生效」。
 *
 * @param {object} page browser.mjs / cdp-browser.mjs 的 page
 */
export async function readPrelude(page) {
  return page.evaluate(() => {
    const P = window.__prelude || null;
    const d = document.body ? { ...document.body.dataset } : {};
    if (!P) {
      return {
        present: false,
        webgl2: Number(d.glWebgl2 ?? NaN), webgl: Number(d.glWebgl ?? NaN), ctx2d: Number(d.gl2d ?? NaN),
        raf: Number(d.raf ?? NaN), lose: Number(d.lose ?? NaN), errors: Number(d.errors ?? NaN),
        dataset: d, raw: null,
      };
    }
    const mode = (values) => {
      const count = new Map();
      for (const v of values) count.set(v, (count.get(v) ?? 0) + 1);
      return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
    };
    P.sync();
    return {
      present: true,
      webgl2: Number(document.body?.dataset.glWebgl2 ?? 0), // DOM 上的 webgl2 画布数
      webgl: Number(document.body?.dataset.glWebgl ?? 0),
      webgl2All: Number(document.body?.dataset.glWebgl2All ?? 0), // 含离屏探针，扣除已 lose 的
      webglAll: Number(document.body?.dataset.glWebglAll ?? 0),
      ctx2d: P.getContextOk['2d'],
      webgl2Calls: P.getContext.webgl2, // 累计成功 getContext('webgl2') 次数（不减）
      glCanvases: P.canvasRefs.map((c) => `${c.type}:${c.id}${c.ref.deref()?.isConnected ? '' : '(detached)'}`),
      raf: P.raf.rafPerFrame,
      rafMode: mode(P.raf.history.slice(-60)), // 最近 60 帧的众数 = 稳态每 vsync 注册数
      rafMax: Math.max(0, ...P.raf.history),
      rafFrames: P.raf.frames,
      lose: P.loseContext,
      restore: P.restoreContext,
      errors: P.consoleError + P.exceptions,
      consoleError: P.consoleError,
      exceptions: P.exceptions,
      unhandledRejection: P.unhandledRejection,
      errorSamples: P.errorSamples,
      dataset: { ...document.body.dataset },
      raw: P,
    };
  });
}

/**
 * 复制产物到 OS 临时目录并插入前置脚本。
 * 缺产物时：quiet=false → 退出码 2（给门用）；quiet=true → 抛错（给调用方自己处理）。
 *
 * @param {object} [options]
 * @param {string} [options.product=dist/koi/index.html] 源产物
 * @param {string} [options.name=index.html] 临时文件名
 * @param {string} [options.prelude] 自定义前置脚本源码
 * @param {object} [options.query] 拼到临时文件 URL 上的查询参数（如 { room: 'garden' }）
 * @param {boolean} [options.quiet=false] 缺产物时抛错而不是退出
 * @returns {{ file: string, url: string, query: object, cleanup: () => void, open: (browser: object, options?: object) => Promise<object> }}
 */
export function withPrelude(options = {}) {
  const product = path.resolve(options.product ?? DEFAULT_PRODUCT);
  if (!existsSync(product)) {
    const hint = `[with-prelude] 缺产物：${product} —— 先跑 npm run build:sites`;
    if (options.quiet) throw new Error(hint);
    console.error(hint);
    process.exit(2);
  }
  const html = readFileSync(product, 'utf8');
  const dir = mkdtempSync(path.join(os.tmpdir(), 'koi-prelude-'));
  const file = path.join(dir, options.name ?? 'index.html');
  writeFileSync(file, injectPrelude(html, options.prelude ?? PRELUDE_SOURCE), 'utf8');

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    process.off('exit', cleanup);
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows 上 Edge 可能还占着，留给系统清理 */ }
  };
  // 测试常用 process.exit 收尾；不挂 exit 钩子会在临时目录留一份 4.5 MB 的副本。
  process.on('exit', cleanup);

  const query = options.query ?? null;
  const url = new URL(pathToFileURL(file).href);
  if (query) url.search = new URLSearchParams(query).toString();
  return {
    file,
    url: url.href,
    query,
    cleanup,
    /** 打开副本；query 自动带上。= openFile(browser, file, { ...openOptions, query })。 */
    open: (browser, openOptions = {}) => openFile(browser, file, { ...openOptions, query }),
  };
}

/** 等到站点跑了至少 frames 帧（默认沿用 browser.mjs 的 waitForPreview），再多留几帧让计数稳定。 */
export async function settle(page, { frames = 60, extra = 30 } = {}) {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    const done = await page.evaluate(
      (n) => Boolean(window.__prelude && window.__prelude.raf.frames >= n),
      frames + extra,
    );
    if (done) return;
    await sleep(100);
  }
  throw new Error(`settle: ${frames + extra} 帧内没有跑够（__prelude.raf.frames 未到达）`);
}

/** 命令行自检：Paper / Garden 各开一次，打印实测值。退出码：0 = 两个房间都读到了计数。 */
async function main() {
  const { launch } = await import('./browser.mjs');
  const rows = [];
  for (const query of [null, { room: 'garden' }]) {
    const prep = withPrelude({ query, quiet: true });
    const { browser, close } = await launch({ headless: true });
    try {
      const { page } = await prep.open(browser, { width: 1280, height: 720, dpr: 1 });
      await settle(page);
      const m = await readPrelude(page);
      await sleep(2000);
      const later = await readPrelude(page);
      rows.push({ room: query ? 'garden' : 'paper', ...m, ctx2dLater: later.ctx2d, rafLater: later.raf, cdpErrors: browser.session.errors });
    } finally {
      await close();
      prep.cleanup();
    }
  }
  for (const r of rows) {
    console.log(`${r.room.padEnd(6)} webgl2(dom)=${r.webgl2} webgl2(all)=${r.webgl2All} webgl=${r.webgl} 2d=${r.ctx2d}→${r.ctx2dLater}(/2s) raf=${r.raf} (mode ${r.rafMode}, max ${r.rafMax}, later ${r.rafLater}, ${r.rafFrames}f) lose=${r.lose} errors=${r.errors} | gl=[${r.glCanvases.join(',')}] | dataset room=${r.dataset.room} cdpErrors=${r.cdpErrors.length}`);
  }
  const ok = rows.every((r) => r.present && r.rafFrames > 0);
  console.log(ok ? 'with-prelude: OK' : 'with-prelude: FAIL（未读到计数）');
  process.exit(ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`[with-prelude] 失败：${error instanceof Error ? error.stack ?? error.message : String(error)}`);
    process.exit(1);
  });
}
