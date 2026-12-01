// 文案运行时门（T23 / `npm run verify:koi-runtime`）：设计稿 §2.2 运行时门。
//
// 打开 Paper / Garden / Album / 鱼面板 / 季节面板 / 画鱼对话框 / 改名对话框，抓
// `innerText` + `aria-label` / `title` / `placeholder` / `alt`，先解 `\uXXXX`，然后：
//   ① 可见 CJK = 0（含 aria / title / placeholder / alt）；
//   ② 带字母的每条都命中 `COPY.koi` 的值集（模板里的 {占位} 按 .* 处理）；纯数字/符号不做值集判定；
//   ③ 页面里不出现 `undefined` / `null` / `[object` / `NaN` 这类漏文案的痕迹。
//
// 用法：node tests/koi-runtime-copy.mjs   （缺产物退出码 2：先 npm run build:sites）
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { launch } from './lib/browser.mjs';
import { withPrelude, settle } from './lib/with-prelude.mjs';
import { COPY, UI } from '../shared/sites/copy.mjs';

const failures = [];
const notes = [];
let checks = 0;
const check = (ok, msg) => { checks += 1; if (!ok) failures.push(msg); };
const note = (msg) => notes.push(msg);

const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/;
const DECODE = /\\u([0-9a-fA-F]{4})/g;
const decode = (text) => String(text).replace(DECODE, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
const flat = (text) => decode(text).replace(/\s+/g, ' ').trim();

/** `COPY.koi` 的全部叶子值。 */
function leaves(node, out = []) {
  if (typeof node === 'string') out.push(node);
  else if (node && typeof node === 'object') for (const value of Object.values(node)) leaves(value, out);
  return out;
}
/**
 * 全部文案叶子值：`COPY.koi.*` 加上壳层的 `COPY`（`ui.menuTitle` = MENU、`boot.*` 等由 build.mjs 注入）。
 * 两者同在 `shared/sites/copy.mjs`，仍是单一来源；判定目标是「页面上每个字都来自文案表」，不是硬编码。
 */
const VALUES = new Set([...leaves(COPY), ...leaves(UI)].map((value) => value.toLowerCase()));
const TEMPLATES = [...VALUES]
  .filter((value) => value.includes('{'))
  .map((value) => new RegExp(`^${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{[a-zA-Z]+\\\}/g, '.*')}$`, 'i'));

// CSS 的 text-transform: uppercase 会让 innerText 全大写，所以值集比对不区分大小写。
// 纯数据串（数字、日期、符号）不参与值集判定：它们由 fmtDate / 计数生成，不是文案。
const DATE = /^\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}$/;
const isData = (text) => !/[A-Za-z]/.test(text) || DATE.test(text);

const matchesCopy = (text) => VALUES.has(text.toLowerCase()) || TEMPLATES.some((re) => re.test(text));

/** 抓一个根节点下所有可见文本 + 四类属性。 */
const grab = (page, selector) => page.evaluate((sel) => {
  const root = sel ? document.querySelector(sel) : document.body;
  if (!root) return null;
  const out = [];
  const visible = (el) => {
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  if (visible(root)) {
    for (const line of String(root.innerText || '').split('\n')) if (line.trim()) out.push(line);
    for (const attr of ['aria-label', 'title', 'placeholder', 'alt']) {
      const nodes = [root, ...root.querySelectorAll(`[${attr}]`)];
      for (const el of nodes) {
        const value = el.getAttribute?.(attr);
        if (value && value.trim()) out.push(value);
      }
    }
    for (const el of root.querySelectorAll('input[type="text"], input:not([type])')) {
      const value = el.value;
      if (value && value.trim()) out.push(value);
    }
  }
  return [...new Set(out.map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean))];
}, selector);

/** 一个界面的完整判定。 */
function audit(label, lines) {
  if (!lines) { check(false, `${label}：抓不到界面（选择器不存在）`); return; }
  const cjk = lines.filter((line) => CJK.test(line));
  check(cjk.length === 0, `${label}：运行时应 0 CJK，实得 ${cjk.length} 条：${cjk.slice(0, 4).map((s) => JSON.stringify(s)).join(' / ')}`);
  const missing = lines.filter((line) => !isData(line) && !matchesCopy(line));
  check(missing.length === 0, `${label}：这些文字不在 COPY.koi 里：${missing.slice(0, 5).map((s) => JSON.stringify(s)).join(' / ')}`);
  const broken = lines.filter((line) => /\bundefined\b|\bnull\b|\[object |\bNaN\b/.test(line));
  check(broken.length === 0, `${label}：出现了漏文案痕迹：${broken.slice(0, 4).map((s) => JSON.stringify(s)).join(' / ')}`);
  note(`${label}：${lines.length} 条文本，CJK 0，越界 ${missing.length}`);
}

const preps = [];
const { browser, close } = await launch({ headless: true });
try {
  const prep = withPrelude({ quiet: true });
  preps.push(prep);
  const { page } = await prep.open(browser, { width: 1280, height: 720, dpr: 1 });
  await settle(page, { frames: 90 });

  audit('Paper', await grab(page, null));

  // 改名对话框（#paper-name）
  await page.click('#paper-name');
  await page.waitForFunction(() => document.getElementById('name-dialog')?.hasAttribute('open'), null, { timeout: 6000 });
  await sleep(200);
  audit('Name dialog', await grab(page, '#name-dialog'));
  await page.evaluate(() => document.getElementById('name-dialog')?.close());
  await sleep(150);

  // 画鱼对话框
  await page.click('#draw-fish');
  await page.waitForFunction(() => document.querySelector('#draw-dialog[open]') !== null, null, { timeout: 8000 });
  await sleep(300);
  audit('Draw dialog', await grab(page, '#draw-dialog'));
  await page.evaluate(() => document.getElementById('draw-dialog')?.close());
  await sleep(200);

  // Garden
  await page.evaluate((label) => {
    const target = [...document.querySelectorAll('#room-switch button')]
      .find((b) => (b.textContent || '').trim().toLowerCase() === label);
    if (!target) throw new Error('找不到 Garden 切房按钮');
    target.click();
  }, 'garden');
  await page.waitForFunction(() => document.body.dataset.room === 'garden', null, { timeout: 12000 });
  await settle(page, { frames: 60 });
  audit('Garden', await grab(page, null));

  // 三个面板
  for (const action of ['fish', 'album', 'season']) {
    await page.click(`#garden-dock button[data-action="${action}"]`);
    await page.waitForFunction(() => {
      const panel = document.getElementById('garden-panel');
      return panel && !panel.hidden;
    }, null, { timeout: 8000 });
    await sleep(350);
    audit(`Garden · ${action} panel`, await grab(page, '#garden-panel'));
    await page.evaluate(() => document.getElementById('garden-panel-close')?.click());
    await sleep(200);
  }

  // 池塘里的名字条（若开着）：跟着鱼面板一起出现的名字层
  const names = await page.evaluate(() => [...document.querySelectorAll('#garden-shell text, #garden-shell canvas')]
    .map((n) => (n.textContent || '').trim()));
  check(names.every((s) => !CJK.test(s)), `Garden SVG/文本层不该有 CJK：${names.filter((s) => CJK.test(s)).slice(0, 3).join(' / ')}`);

  check(browser.session.errors.length === 0, `CDP 侧页面错误应 = 0，实得 ${browser.session.errors.length}：${browser.session.errors.slice(0, 3).join(' | ')}`);
} catch (error) {
  check(false, `执行中断 —— ${error instanceof Error ? error.message : String(error)}`);
} finally {
  await close();
  for (const prep of preps) prep.cleanup();
}

console.log('文案运行时门（T23）：Paper / Garden / Album / 各 dialog\n');
for (const n of notes) console.log(`  · ${n}`);
if (failures.length === 0) {
  console.log(`\nPASS ${checks}/${checks}`);
  process.exit(0);
}
console.error(`\nFAIL ${failures.length}/${checks}`);
for (const f of failures) console.error('  - ' + f);
process.exit(1);
