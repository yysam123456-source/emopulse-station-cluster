// /koi 循环 / 上下文 / 玩法门（设计 docs/KOI-ADJUST-SYSTEM-DESIGN.md §2.4「tests/koi-loop.mjs」、§5、§7-2/5/7、§8.3）。
// CDP（零依赖，走 tests/lib/browser.mjs），计数靠 tests/lib/with-prelude.mjs 的前置脚本。
//
// 断言：
//   A. 进 Garden → 回 Paper ×3：
//        webgl2 上下文数（全部口径，含离屏探针）启动后 = 1，切房过程中与之后仍是 1；
//        loseContext 启动时 = 1（stage 能力探针，§8.3），之后不再增加；
//        Garden 每 vsync 的 rAF 注册数 − Paper = 0；`snapshot().state !== 'degraded'`；无 console.error / 异常。
//   B. One Cast（真实等待，不提供测试加速参数）：pointerdown 后 `body.dataset.cast` 在 ≤ 14 s 内出现 `bite`，
//        且 bite 出现在 [3.5, 12.5] s；按住 20 s 期间 `data-cast` 只取六态枚举里的值。
//   C. URL 等价：`?s=7&weather=snow` 与 `?seed=7&rain=snow` 的 `data-season` / `data-weather` 相同；
//        `?weather=sunny` → Garden `sunny`，`?weather=drizzle` → Garden `rain`。
//   D. 季节共享：在 Garden 改季节 → 回 Paper 后 `data-season` 相同，Paper 季节条按下的那一项文案一致。
//
// 用法：node tests/koi-loop.mjs   （B 包落地前 A / B / D 会红：第二个渲染器、自持 rAF、data-cast / data-season 尚未写入）
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { launch, screenshot } from './lib/browser.mjs';
import { withPrelude, readPrelude, settle, REPO_ROOT } from './lib/with-prelude.mjs';
import { COPY } from '../shared/sites/copy.mjs';

const failures = [];
const notes = [];
let checks = 0;
const check = (ok, msg) => { checks += 1; if (!ok) failures.push(msg); };
const note = (msg) => notes.push(msg);
/** 某一段里抛出的异常记成一条失败，不让后面的段跑不到。 */
const section = async (name, fn) => {
  try { await fn(); } catch (error) { check(false, `${name}：执行中断 —— ${error instanceof Error ? error.message : String(error)}`); }
};

// §8.3 目标口径：A 包让 stage 探针释放上下文后，启动即 all = 1、lose = 1。
const EXPECT_WEBGL2 = 1;
const EXPECT_LOSE = 1;
const CAST_STATES = ['idle', 'cast', 'wait', 'bite', 'reel', 'caught'];
const BITE_WINDOW = [3.5, 12.5];
const BITE_LIMIT = 14;
const HOLD_TOTAL = 20;
const VIEW = { width: 1280, height: 720, dpr: 1 };
const evidence = path.join(REPO_ROOT, 'docs', 'evidence', 'koi-loop');

const preps = [];
/** 打开带前置脚本的产物副本；缺产物直接算失败（由调用方的 section 兜住）。 */
async function open(browser, query = null, { settleFrames = 90 } = {}) {
  const prep = withPrelude({ query, quiet: true });
  preps.push(prep);
  const { page } = await prep.open(browser, VIEW);
  await settle(page, { frames: settleFrames });
  return { page, prep };
}
const dataOf = (page) => page.evaluate(() => ({ ...document.body.dataset }));
const waitData = async (page, key, value, timeoutMs = 20000) => {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const d = await dataOf(page);
    if (d[key] === value) return d;
    await sleep(100);
  }
  throw new Error(`等 body.dataset.${key} === ${JSON.stringify(value)} 超时（${timeoutMs} ms），实得 ${JSON.stringify((await dataOf(page))[key])}`);
};
const snapshotState = (page) => page.evaluate(() => {
  const h = globalThis.__site;
  try { return h && typeof h.snapshot === 'function' ? (h.snapshot()?.state ?? null) : null; } catch { return null; }
});
/** 点 `#room-switch` 里文案等于 room 的那一个（真实鼠标）。 */
async function clickRoom(page, room) {
  const label = COPY.koi.terms.room[room];
  const index = await page.evaluate((text) => {
    const buttons = [...document.querySelectorAll('#room-switch button')];
    const i = buttons.findIndex((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim() === text);
    return i < 0 ? null : i + 1;
  }, label);
  if (!index) throw new Error(`#room-switch 里找不到文案为 ${JSON.stringify(label)} 的按钮`);
  await page.click(`#room-switch button:nth-child(${index})`);
}
const shot = (page, name) => screenshot(page, path.join(evidence, `${name}.png`));
const fmt = (m) => `webgl2 all=${m.webgl2All} dom=${m.webgl2} gl=[${m.glCanvases.join(',')}] raf=${m.rafMode} lose=${m.lose} errors=${m.errors}`;

const { browser, close } = await launch({ headless: true });
try {
  // ── A. 循环 + 上下文 ────────────────────────────────────────────────────
  let paperRaf = null;
  await section('A 循环', async () => {
    const { page } = await open(browser);
    const m = await readPrelude(page);
    const state = await snapshotState(page);
    paperRaf = m.rafMode;
    note(`A 启动（Paper）：${fmt(m)} state=${state} raf=${m.raf}/${m.rafMode}`);
    check(m.present, 'A 前置脚本没有注入（window.__prelude 不存在）');
    check(m.webgl2All === EXPECT_WEBGL2, `A 启动后 webgl2 上下文（全部口径）应 = ${EXPECT_WEBGL2}，实得 ${m.webgl2All}：${m.glCanvases.join(', ')}`);
    check(m.webgl2 === 1, `A 启动后 DOM 上的 webgl2 画布应 = 1，实得 ${m.webgl2}：${m.glCanvases.join(', ')}`);
    check(m.lose === EXPECT_LOSE, `A 启动后 loseContext 应 = ${EXPECT_LOSE}（stage 探针），实得 ${m.lose}`);
    check(state !== null && state !== 'degraded', `A 启动后 snapshot().state 不该是 degraded，实得 ${state}`);
    check(Number(m.dataset.raf) === m.raf, `A data-raf（${m.dataset.raf}）应与 __prelude.raf.rafPerFrame（${m.raf}）同步`);
    await shot(page, 'a0-paper');

    for (let round = 1; round <= 3; round += 1) {
      await clickRoom(page, 'garden');
      await waitData(page, 'room', 'garden');
      await settle(page, { frames: 60 });
      const g = await readPrelude(page);
      const gState = await snapshotState(page);
      note(`A 第 ${round} 轮 Garden：${fmt(g)} state=${gState}`);
      await shot(page, `a${round}-garden`);
      check(g.webgl2All === EXPECT_WEBGL2, `A 第 ${round} 轮 Garden：webgl2 上下文（全部口径）应仍 = ${EXPECT_WEBGL2}，实得 ${g.webgl2All}：${g.glCanvases.join(', ')}`);
      check(g.webgl2 === 1, `A 第 ${round} 轮 Garden：DOM 上的 webgl2 画布应 = 1，实得 ${g.webgl2}`);
      check(g.lose === EXPECT_LOSE, `A 第 ${round} 轮 Garden：loseContext 应仍 = ${EXPECT_LOSE}，实得 ${g.lose}`);
      check(g.rafMode === paperRaf, `A 第 ${round} 轮 Garden：每 vsync rAF 注册数应 = Paper（${paperRaf}），实得 ${g.rafMode}`);
      check(gState !== null && gState !== 'degraded', `A 第 ${round} 轮 Garden：snapshot().state 不该是 degraded，实得 ${gState}`);
      check(g.errors === 0, `A 第 ${round} 轮 Garden：console.error / 未捕获异常应 = 0，实得 ${g.errors}：${g.errorSamples.slice(0, 3).join(' | ')}`);

      await clickRoom(page, 'paper');
      await waitData(page, 'room', 'paper');
      await settle(page, { frames: 60 });
      const p = await readPrelude(page);
      const pState = await snapshotState(page);
      note(`A 第 ${round} 轮回 Paper：${fmt(p)} state=${pState}`);
      check(p.webgl2All === EXPECT_WEBGL2, `A 第 ${round} 轮回 Paper：webgl2 上下文（全部口径）应仍 = ${EXPECT_WEBGL2}，实得 ${p.webgl2All}`);
      check(p.webgl2 === 1, `A 第 ${round} 轮回 Paper：DOM 上的 webgl2 画布应 = 1，实得 ${p.webgl2}`);
      check(p.lose === EXPECT_LOSE, `A 第 ${round} 轮回 Paper：loseContext 应仍 = ${EXPECT_LOSE}，实得 ${p.lose}`);
      check(p.rafMode === paperRaf, `A 第 ${round} 轮回 Paper：每 vsync rAF 注册数应回到 ${paperRaf}，实得 ${p.rafMode}`);
      check(pState !== null && pState !== 'degraded', `A 第 ${round} 轮回 Paper：snapshot().state 不该是 degraded，实得 ${pState}`);
      check(p.errors === 0, `A 第 ${round} 轮回 Paper：console.error / 未捕获异常应 = 0，实得 ${p.errors}`);
    }
    await shot(page, 'a3-paper');
  });
  check(browser.session.errors.length === 0, `A CDP 侧页面错误应 = 0，实得 ${browser.session.errors.length}：${browser.session.errors.slice(0, 3).join(' | ')}`);

  // ── B. One Cast 真实等待 ─────────────────────────────────────────────────
  await section('B One Cast', async () => {
    const { page } = await open(browser, { room: 'garden' });
    await waitData(page, 'room', 'garden');
    const x = Math.round(VIEW.width * 0.25);
    const y = Math.round(VIEW.height * 0.55);
    await page.mouse.move(x, y);
    const t0 = Date.now();
    await page.mouse.down();
    let tBite = null;
    const seen = new Set();
    let last = null;
    while (Date.now() - t0 < BITE_LIMIT * 1000) {
      const cast = (await dataOf(page)).cast;
      if (cast === undefined) throw new Error('body.dataset.cast 没有写入（站点应每次状态变化写 data-cast）');
      last = cast; seen.add(cast);
      if (cast === 'bite') { tBite = (Date.now() - t0) / 1000; break; }
      await sleep(100);
    }
    await shot(page, 'b-cast-bite');
    check(tBite !== null, `B pointerdown 后 ${BITE_LIMIT} s 内没有出现 bite（最后 data-cast=${last}）`);
    if (tBite !== null) {
      check(tBite >= BITE_WINDOW[0] && tBite <= BITE_WINDOW[1], `B bite 出现在 ${tBite.toFixed(2)} s，应在 [${BITE_WINDOW[0]}, ${BITE_WINDOW[1]}] s`);
    }
    // 继续按住到 20 s：状态只能取六态枚举里的值
    while (Date.now() - t0 < HOLD_TOTAL * 1000) {
      seen.add((await dataOf(page)).cast);
      await sleep(100);
    }
    await page.mouse.up();
    note(`B bite @ ${tBite === null ? '未出现' : `${tBite.toFixed(2)} s`}；按住 20 s 内 data-cast 取值：${[...seen].join(' → ') || '(无)'}`);
    const stray = [...seen].filter((s) => !CAST_STATES.includes(s));
    check(stray.length === 0, `B 按住期间出现了六态之外的 data-cast 值：${stray.join(', ')}`);
    check(browser.session.errors.length === 0, `B CDP 侧页面错误应 = 0，实得 ${browser.session.errors.length}`);
  });

  // ── C. URL 等价 ─────────────────────────────────────────────────────────
  await section('C URL 等价', async () => {
    const read = async (query) => {
      const { page } = await open(browser, query, { settleFrames: 60 });
      const d = await dataOf(page);
      return { season: d.season, weather: d.weather, room: d.room, all: d };
    };
    const a = await read({ s: 7, weather: 'snow' });
    const b = await read({ seed: 7, rain: 'snow' });
    note(`C ?s=7&weather=snow → season=${a.season} weather=${a.weather}；?seed=7&rain=snow → season=${b.season} weather=${b.weather}`);
    for (const [label, r] of [['?s=7&weather=snow', a], ['?seed=7&rain=snow', b]]) {
      check(typeof r.season === 'string', `C ${label}：body.dataset.season 没有写入（站点应写 data-season）`);
      check(typeof r.weather === 'string', `C ${label}：body.dataset.weather 没有写入（站点应写 data-weather）`);
    }
    check(a.season === b.season && a.weather === b.weather, `C 新旧参数名应等价：${a.season}/${a.weather} ≠ ${b.season}/${b.weather}`);
    check(a.weather === 'snow', `C weather=snow 在 Paper 应是 snow，实得 ${a.weather}`);

    const sunny = await read({ room: 'garden', weather: 'sunny' });
    const drizzle = await read({ room: 'garden', weather: 'drizzle' });
    note(`C Garden ?weather=sunny → ${sunny.weather}；?weather=drizzle → ${drizzle.weather}`);
    check(sunny.room === 'garden' && sunny.weather === 'sunny', `C Garden ?weather=sunny 应是 sunny，实得 room=${sunny.room} weather=${sunny.weather}`);
    check(drizzle.room === 'garden' && drizzle.weather === 'rain', `C Garden ?weather=drizzle 应映射成 rain，实得 ${drizzle.weather}`);
  });

  // ── D. 季节共享 ─────────────────────────────────────────────────────────
  await section('D 季节共享', async () => {
    const { page } = await open(browser, { room: 'garden' });
    await waitData(page, 'room', 'garden');
    const before = (await dataOf(page)).season;
    check(typeof before === 'string', 'D Garden 里 body.dataset.season 没有写入');
    const target = before === 'winter' ? 'summer' : 'winter';
    const label = COPY.koi.terms.season[target];
    await page.click('#garden-dock button[data-action="season"]');
    await page.waitForFunction(() => !document.getElementById('garden-panel')?.hidden, null, { timeout: 8000 });
    const clicked = await page.evaluate((text) => {
      const nodes = [...document.querySelectorAll('#garden-panel-body button, #garden-panel-body [role="button"], #garden-panel-body [role="option"], #garden-panel-body [role="radio"]')];
      const hit = nodes.find((n) => (n.textContent ?? '').replace(/\s+/g, ' ').trim() === text);
      if (!hit) return false;
      hit.click();
      return true;
    }, label);
    check(clicked, `D 季节面板里找不到文案为 ${JSON.stringify(label)} 的选项`);
    if (clicked) {
      await waitData(page, 'season', target, 15000);
      await shot(page, 'd-garden-season');
      const close = await page.evaluate(() => { const b = document.getElementById('garden-panel-close'); if (!b) return false; b.click(); return true; });
      if (!close) throw new Error('找不到 #garden-panel-close');
      await clickRoom(page, 'paper');
      await waitData(page, 'room', 'paper');
      await settle(page, { frames: 30 });
      const d = await dataOf(page);
      const pressed = await page.evaluate(() => (document.querySelector('#paper-season [aria-pressed="true"]')?.textContent ?? '').replace(/\s+/g, ' ').trim());
      await shot(page, 'd-paper-season');
      note(`D Garden ${before} → ${target}；回 Paper 后 data-season=${d.season}，季节条按下项=${JSON.stringify(pressed)}`);
      check(d.season === target, `D 回 Paper 后 data-season 应 = ${target}，实得 ${d.season}`);
      check(pressed === label, `D Paper 季节条按下的那一项应是 ${JSON.stringify(label)}，实得 ${JSON.stringify(pressed)}`);
    }
  });
} finally {
  await close();
  for (const prep of preps) prep.cleanup();
}

console.log('koi-loop：循环 / 上下文 / 玩法门\n');
for (const line of notes) console.log(`  ${line}`);
console.log('');
if (failures.length === 0) {
  console.log(`koi-loop: PASS ${checks}/${checks}`);
  process.exit(0);
}
console.error(`koi-loop: FAIL ${failures.length}/${checks}`);
for (const failure of failures) console.error(`  - ${failure}`);
process.exit(1);
