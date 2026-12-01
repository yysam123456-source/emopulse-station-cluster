// /koi 文案静态门（设计 docs/KOI-ADJUST-SYSTEM-DESIGN.md §2.2 静态门 + §8.3 G3 门口径）。只读，不 build。
//
// 硬断言（退出码 1）：
//   [b] `sites/koi/**` 与 `shared/sites/copy.mjs` 去注释后的字符串字面量（含模板串）解码转义后 0 CJK。
//       `sites/koi/**` 的范围 = 显式白名单 KOI_WHITELIST + 这些文件里指向 `sites/koi/` 的一层相对导入；
//       另断言 `shared/sites/build.mjs` 里 koi 站的 attach 入口在白名单里。
//   [c] `COPY.koi` 的字符串值全 ASCII。
//   [d] docs/COPY-SITES.md §8 的 koi 逐键表与 copy.mjs 的 `COPY.koi`：键集双向相等、键值逐字相等；
//       deliverables/koi-2026-12-01/copy-keys.md 主表行数 = 叶子键数（文件不在时跳过，不算失败）。
//   [④] 代码里写死的键必须存在：`COPY.koi.<路径>`、`COPY.koiPond.<路径>`、`fmt('<路径>'`。
// 只报数、不断言：[a] 产物（dist/koi/index.html）解码 `\uXXXX` 与数字实体后的 CJK 总数，含 legal comment，
//   按来源分组（koi / moyu / 公共底座 / 其它）。moyu 的中文上屏串是否被原样透传做不到静态判定，交给 T23 运行时门。
//   另有 6 条计数器自检（含 `"\u4e2d"` 的样例必须被判红），是硬断言。
//
// 用法：node tests/koi-copy.mjs        （B 包迁完文案后 [a][b] 才会转绿；此前应红并给出命中数）
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COPY } from '../shared/sites/copy.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '..');

// ── 计数口径 ────────────────────────────────────────────────────────────────
/** CJK 与日文假名 / 韩文 / 全角标点。 */
const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/g;
/** 文本里的 `\uXXXX`（6 个字符）。★ 正则必须写在文件里：`\\u` 两个反斜杠。 */
const UESCAPE = /\\u([0-9a-fA-F]{4})/g;
/** 数字实体：`&#20013;` / `&#x4e2d;`。 */
const NUM_ENTITY = /&#(?:x([0-9a-fA-F]+)|([0-9]+));/g;
/** esbuild `legalComments` 会保留的注释。 */
const LEGAL_COMMENT = /\/\*![\s\S]*?\*\/|\/\*[\s\S]*?@(?:license|preserve)[\s\S]*?\*\//g;

const count = (text) => (text.match(CJK) ?? []).length;

/** 解 `\uXXXX`（设计 §2.4 G3 门口径）。 */
export function decodeUnicodeEscapes(text) {
  return text.replace(UESCAPE, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

/** 解数字实体（浏览器会把它们渲染成可见字符）。 */
export function decodeEntities(text) {
  return text.replace(NUM_ENTITY, (_, hx, dn) => {
    try { return String.fromCodePoint(parseInt(hx ?? dn, hx ? 16 : 10)); } catch { return ''; }
  });
}

const cjkTotal = (text) => count(decodeEntities(decodeUnicodeEscapes(text)));

/** HTML / CSS 文件：去注释后整段数（解码 `\uXXXX` 与实体）。 */
function cjkInMarkup(text) {
  const code = text.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...decodeEntities(decodeUnicodeEscapes(code)).matchAll(CJK)].map((r) => ({ line: code.slice(0, r.index).split('\n').length, text: r[0] }));
}

function sampleContext(text, run, width = 36) {
  const a = Math.max(0, run.index - width);
  const b = Math.min(text.length, run.index + run[0].length + width);
  return text.slice(a, b).replace(/\s+/g, ' ');
}

// ── 源码词法：去注释 + 取字符串字面量 ───────────────────────────────────────
const KEYWORD_BEFORE_REGEX = /^(?:return|typeof|instanceof|in|of|new|delete|void|throw|case|do|else|yield|await)$/;
const REGEX_BEFORE_CHARS = '(,=:[!&|?{};+-*%<>~^';

/** 解 JS 字符串 / 模板串里的转义（`\n` `\x41` `\u4e2d` `\u{1F600}`）。`\x00` 是模板里 `${…}` 的占位。 */
export function decodeLiteral(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const c = raw[i];
    if (c !== '\\') { out += c; continue; }
    const n = raw[i + 1];
    i += 1;
    if (n === undefined) { out += '\\'; break; }
    if (n === 'n') out += '\n';
    else if (n === 't') out += '\t';
    else if (n === 'r') out += '\r';
    else if (n === 'x') { out += String.fromCharCode(parseInt(raw.slice(i + 1, i + 3), 16) || 0); i += 2; }
    else if (n === 'u') {
      if (raw[i + 1] === '{') {
        const end = raw.indexOf('}', i + 2);
        out += String.fromCodePoint(parseInt(raw.slice(i + 2, end < 0 ? i + 2 : end), 16) || 0);
        i = end < 0 ? i : end;
      } else {
        out += String.fromCharCode(parseInt(raw.slice(i + 1, i + 5), 16) || 0);
        i += 4;
      }
    } else out += n; // \' \" \` \\ \$ 等：取本字
  }
  return out;
}

/**
 * 扫一遍源码：注释、字符串内容、正则字面量在 `code` 里换成空格（保留换行，列位置不变）；
 * 字符串与模板串收进 `literals`（已解码）。
 *
 * @param {string} src
 * @returns {{ code: string, literals: Array<{ start: number, line: number, text: string, prefix: string, kind: 'string'|'template' }> }}
 */
export function lexSource(src) {
  const out = src.split('');
  const literals = [];
  const lineStarts = [0];
  for (let k = 0; k < src.length; k += 1) if (src[k] === '\n') lineStarts.push(k + 1);
  const lineOf = (pos) => {
    let lo = 0; let hi = lineStarts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lineStarts[mid] <= pos) lo = mid; else hi = mid - 1; }
    return lo + 1;
  };
  const blank = (a, b) => { for (let k = a; k < b && k < out.length; k += 1) if (out[k] !== '\n' && out[k] !== '\r') out[k] = ' '; };
  const codeBefore = (pos) => out.slice(Math.max(0, pos - 24), pos).join('').trimEnd();
  const prevSig = (pos) => { let k = pos - 1; while (k >= 0 && /\s/.test(out[k])) k -= 1; return k >= 0 ? out[k] : ''; };
  const tpl = []; // 打开中的模板串 { buf, start, prefix }
  const expr = []; // 模板里 `${…}` 的花括号深度

  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const d = src[i + 1];

    // 模板文本态
    if (expr.length === 0 && tpl.length > 0) {
      const frame = tpl[tpl.length - 1];
      if (c === '\\') { frame.buf += src.slice(i, i + 2); blank(i, i + 2); i += 2; continue; }
      if (c === '`') {
        tpl.pop();
        literals.push({ start: frame.start, line: lineOf(frame.start), text: decodeLiteral(frame.buf), prefix: frame.prefix, kind: 'template' });
        blank(i, i + 1); i += 1; continue;
      }
      if (c === '$' && d === '{') { expr.push(0); frame.buf += '\x00'; blank(i, i + 2); i += 2; continue; }
      frame.buf += c;
      if (c !== '\n' && c !== '\r') out[i] = ' ';
      i += 1;
      continue;
    }

    // 代码态（含模板内的表达式）
    if (c === '/' && d === '/') { const e = src.indexOf('\n', i); const end = e < 0 ? src.length : e; blank(i, end); i = end; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); const end = e < 0 ? src.length : e + 2; blank(i, end); i = end; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j += 1; j += 1; }
      const close = j < src.length && src[j] === c ? j : j - 1;
      literals.push({ start: i, line: lineOf(i), text: decodeLiteral(src.slice(i + 1, close)), prefix: codeBefore(i), kind: 'string' });
      blank(i, close + 1); i = close + 1; continue;
    }
    if (c === '`') { tpl.push({ buf: '', start: i, prefix: codeBefore(i) }); blank(i, i + 1); i += 1; continue; }
    if (expr.length > 0) {
      if (c === '{') expr[expr.length - 1] += 1;
      else if (c === '}') {
        if (expr[expr.length - 1] === 0) { expr.pop(); blank(i, i + 1); i += 1; continue; }
        expr[expr.length - 1] -= 1;
      }
      i += 1; continue;
    }
    if (c === '/') {
      const prev = prevSig(i);
      let isRegex = prev === '' || REGEX_BEFORE_CHARS.includes(prev);
      if (!isRegex && /[A-Za-z_$]/.test(prev)) {
        const word = /[A-Za-z_$][\w$]*$/.exec(out.slice(Math.max(0, i - 10), i).join(''));
        isRegex = Boolean(word && KEYWORD_BEFORE_REGEX.test(word[0]));
      }
      if (isRegex) {
        let j = i + 1; let inClass = false;
        while (j < src.length && src[j] !== '\n') {
          if (src[j] === '\\') { j += 2; continue; }
          if (src[j] === '[') inClass = true;
          else if (src[j] === ']') inClass = false;
          else if (src[j] === '/' && !inClass) break;
          j += 1;
        }
        blank(i, Math.min(j + 1, src.length)); i = j + 1; continue;
      }
    }
    i += 1;
  }
  for (const frame of tpl) {
    literals.push({ start: frame.start, line: lineOf(frame.start), text: decodeLiteral(frame.buf), prefix: frame.prefix, kind: 'template' });
  }
  return { code: out.join(''), literals };
}

// ── 文件与键的工具 ─────────────────────────────────────────────────────────
const SKIP_DIR = /(?:^|[\\/])(?:node_modules|dist|upstream|archive|preview)(?:[\\/]|$)/;
const SOURCE_EXT = /\.(?:ts|mts|js|mjs|cjs|html)$/;

function walk(dir, filter = SOURCE_EXT, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (!SKIP_DIR.test(file)) walk(file, filter, out); }
    else if (filter.test(entry.name)) out.push(file);
  }
  return out;
}

const rel = (file) => path.relative(REPO_ROOT, file).split(path.sep).join('/');
const read = (file) => readFileSync(file, 'utf8');

/** 来源分组（主理人 2026-12-01 口径）：koi = `sites/koi/**` + `copy.mjs`；moyu；base = stage / shell / contract / build 等公共底座；other。 */
const scopeOf = (file) => {
  if (file === 'shared/sites/copy.mjs') return { label: 'koi', rank: 1 };
  if (file.startsWith('sites/koi/')) return { label: 'koi', rank: 0 };
  if (file.startsWith('shared/parts-library/moyu/')) return { label: 'moyu', rank: 2 };
  // 同一句话多处都有时，不进 /koi 产物的（bench / verify 脚本、别的站）排后面
  const sidelines = /(?:^|\/)(?:bench|verify|probe|tests?)[^/]*\.\w+$/.test(file)
    || (file.startsWith('sites/') && !file.startsWith('sites/koi/'));
  if (/^shared\/(?:stage|sites|contract|build)\//.test(file) && !sidelines) return { label: 'base', rank: 3 };
  return { label: 'other', rank: sidelines ? 5 : 4 };
};

const CHEAP_STRING = /"(?:[^"\\\n]|\\[\s\S])*"|'(?:[^'\\\n]|\\[\s\S])*'|`(?:[^`\\]|\\[\s\S])*`/g;

/** 快而粗的字面量抽取（只给「按来源报数」用；硬断言走 lexSource）。返回解码后含 CJK 的字面量。 */
function cheapCjkLiterals(src) {
  const code = src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
  const out = [];
  for (const m of code.matchAll(CHEAP_STRING)) {
    const raw = m[0];
    const body = raw.slice(1, -1);
    const parts = raw[0] === '`' ? body.split(/\$\{[\s\S]*?\}/) : [body];
    for (const part of parts) {
      const text = decodeLiteral(part);
      if (count(text) > 0) out.push(text);
    }
  }
  return out;
}

/** 递归到非对象为止的叶子：`{ 'paper.h1': 'Koi Pond', 'paper.cta': null }`。 */
export function flattenLeaves(object, prefix = '', out = new Map()) {
  for (const [key, value] of Object.entries(object)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) flattenLeaves(value, full, out);
    else out.set(full, value);
  }
  return out;
}

const resolvePath = (root, dotted) => {
  let node = root;
  for (const part of dotted.split('.')) {
    if (node === null || node === undefined || typeof node !== 'object' || !(part in Object(node))) return { ok: false };
    node = node[part];
  }
  return { ok: true, value: node };
};

const DOC_ROW = /^\| `([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9]+)+)` \| `([^`]+)` \|/;

/** docs/COPY-SITES.md §8（`## 8.` 到 `## 9.` 之前）的逐键表：Map<键, { value, line }>。 */
export function parseCopyDoc(docText) {
  const lines = docText.split('\n');
  const start = lines.findIndex((l) => /^## 8\./.test(l));
  if (start < 0) return null;
  let end = lines.findIndex((l, idx) => idx > start && /^## 9\./.test(l));
  if (end < 0) end = lines.length;
  const rows = new Map();
  for (let idx = start + 1; idx < end; idx += 1) {
    const match = DOC_ROW.exec(lines[idx]);
    if (!match) continue;
    rows.set(match[1], { value: match[2], line: idx + 1, dup: rows.has(match[1]) });
  }
  return rows;
}

/** copy-keys.md 主表（第一张表，到下一个 `## ` 之前）的行。 */
export function parseCopyKeysDoc(text) {
  const lines = text.split('\n');
  const header = lines.findIndex((l) => /^\|\s*键\s*\|/.test(l));
  if (header < 0) return null;
  const rows = [];
  for (let idx = header + 2; idx < lines.length && !/^## /.test(lines[idx]); idx += 1) {
    const match = /^\| `([^`]+)` \| `([^`]*)` \|/.exec(lines[idx]);
    if (match) rows.push({ key: match[1], value: match[2], line: idx + 1 });
  }
  return rows;
}

// ── 断言框架（与 site-build.mjs 同风格）────────────────────────────────────
const failures = [];
const notes = [];
let checks = 0;
const check = (ok, msg) => { checks += 1; if (!ok) failures.push(msg); };
const note = (msg) => notes.push(msg);

// ── 0. 计数器自检（T03 完成判定：含 `"\u4e2d"` 的样例必须被判红）──────────────
{
  const html = '<!doctype html><head><title>T</title><script>const s="\\u4e2d";</script></head><body><p>a &#20013; b</p></body>';
  const markup = html.replace(/<script\b[\s\S]*?<\/script>/gi, '');
  check(cjkTotal(markup) === 1, `自检：标记里的数字实体 &#20013; 应计 1，实得 ${cjkTotal(markup)}`);
  check(cjkTotal('<p>\\u4e2d\\u6587</p>') === 2, '自检：标记里的 \\u4e2d\\u6587 应解码后计 2');
  check(count((html.match(LEGAL_COMMENT) ?? []).join('')) === 0, '自检：无 legal comment 时计 0');
  check(cjkTotal('/*! \\u4e2d */') === 1 && count('/*! 中文 */') === 2, '自检：legal comment 里的 CJK（转义 / 字面）应被数到');
  const lex = lexSource([
    '// 注释里的 中文 不算',
    'const a = "\\u4e2d"; const b = `模板 ${x} \\u6587`; const c = \'字面\';',
    'const re = /[\\u4e00-\\u9fff]/g; const d = (a + b) / 2; // /除号',
    'const e = "ok";',
  ].join('\n'));
  const hits = lex.literals.filter((l) => count(l.text) > 0);
  check(hits.length === 3 && hits.every((l) => l.line === 2), `自检：词法应命中第 2 行的 3 个字面量，实得 ${JSON.stringify(hits.map((l) => [l.line, l.text]))}`);
  check(count(lex.code) === 0 && lex.code.includes('/ 2;'), '自检：去注释后的代码应 0 CJK，且除号不被当正则吞掉');
}

// ── [a] G3：产物解码后 CJK —— 只报数、不断言（主理人 2026-12-01 口径）──────────
// 公共底座的 throw / 降级明细文案本轮不处理，总数到不了 0；「零可见中文」由 [b] 源码门 + T23 运行时门守住。
const PRODUCT = path.join(REPO_ROOT, 'dist', 'koi', 'index.html');
const koiLeaves = flattenLeaves(COPY.koi ?? {});

if (!existsSync(PRODUCT)) {
  note('[a] 缺产物 dist/koi/index.html（先跑 npm run build:sites），跳过产物报数');
} else {
  const html = read(PRODUCT);
  const scriptBlocks = html.match(/<script\b[\s\S]*?<\/script>/gi) ?? [];
  const markup = html.replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '');
  const decoded = decodeEntities(decodeUnicodeEscapes(markup));
  const markupCjk = count(decoded);
  const legal = html.match(LEGAL_COMMENT) ?? [];
  const legalCjk = legal.reduce((n, block) => n + cjkTotal(block), 0);
  const total = cjkTotal(html);
  note(`[a] 产物解码后 CJK 总数 = ${total}（只报数）：标记 ${markupCjk} · legal comment ${legal.length} 条 / CJK ${legalCjk} · 脚本体 ${total - markupCjk - legalCjk}`);
  for (const r of [...decoded.matchAll(CJK)].slice(0, 6)) note(`[a]   标记命中：${JSON.stringify(sampleContext(markup, r, 30))}`);

  // 脚本体按来源分组
  const scriptDecoded = scriptBlocks.map((b) => decodeUnicodeEscapes(b));
  const scriptChars = scriptDecoded.reduce((n, b) => n + count(b), 0);
  note(`[a] 脚本体解码后 CJK = ${scriptChars}，按来源分组（近似：源文件里含 CJK 的字面量在脚本体内的出现次数）：`);
  if (scriptChars > 0) {
    const sources = [
      ...walk(path.join(REPO_ROOT, 'sites')),
      ...walk(path.join(REPO_ROOT, 'shared')),
      ...walk(path.join(REPO_ROOT, 'content')),
      path.join(REPO_ROOT, 'build.mjs'),
    ].filter((f) => existsSync(f));
    // 去掉内联 base64 资源
    const haystack = scriptDecoded.join('\n').replace(/[A-Za-z0-9+/=]{200,}/g, '');
    const candidates = new Map(); // literal -> { cjk, files[] }
    for (const file of sources) {
      for (const text of cheapCjkLiterals(read(file))) {
        const entry = candidates.get(text) ?? { cjk: count(text), files: [] };
        entry.files.push(file);
        candidates.set(text, entry);
      }
    }
    const preference = (a, b) => scopeOf(rel(a)).rank - scopeOf(rel(b)).rank;
    const byFile = new Map();
    const buckets = new Map();
    let attributed = 0;
    for (const [text, entry] of candidates) {
      let occurrences = 0;
      for (let at = haystack.indexOf(text); at >= 0; at = haystack.indexOf(text, at + text.length)) occurrences += 1;
      if (occurrences === 0) continue;
      const best = rel([...entry.files].sort(preference)[0]);
      const chars = occurrences * entry.cjk;
      attributed += chars;
      byFile.set(best, (byFile.get(best) ?? 0) + chars);
      const label = scopeOf(best).label;
      buckets.set(label, (buckets.get(label) ?? 0) + chars);
    }
    for (const label of ['koi', 'moyu', 'base', 'other']) {
      note(`[a]   ${String(buckets.get(label) ?? 0).padStart(5)}  ${label}${buckets.has(label) ? '' : '（无命中）'}`);
    }
    note(`[a]   ${String(Math.max(0, scriptChars - attributed)).padStart(5)}  未归属（已删注释、拼接串、运行时生成；归属数可能略超总数）`);
    for (const [file, n] of [...byFile].sort((a, b) => b[1] - a[1]).slice(0, 12)) {
      note(`[a]      ${String(n).padStart(5)}  ${file}  (${scopeOf(file).label})`);
    }
  }
}

// ── [b] 字符串字面量：显式白名单 + 一层传递（主理人 2026-12-01 口径）────────────
// `sites/koi/` 下除新产物用到的文件外都是 v1 旧站的桥接代码（shared/、bridge.ts、state.ts、glue.ts、ink/、pond/ …），
// 不进新产物，不扫。白名单里的文件若相对导入了 `sites/koi/` 下的别的文件，那些文件也要扫（防止把中文挪进新文件）。
const KOI_DIR = path.join(REPO_ROOT, 'sites', 'koi');
const KOI_WHITELIST = ['attach.ts', 'garden.ts', 'pond-save.ts', 'ink-fish.ts', 'draw-dialog.ts', 'garden-ui.html', 'draw-ui.css'];
const MARKUP_EXT = /\.(?:html|css)$/;

function resolveKoiImport(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  for (const candidate of [base, `${base}.ts`, `${base}.mts`, `${base}.js`, `${base}.mjs`, path.join(base, 'index.ts')]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

const literalFiles = [];
for (const name of KOI_WHITELIST) {
  const file = path.join(KOI_DIR, name);
  check(existsSync(file), `[b] 白名单文件不存在：sites/koi/${name}`);
  if (existsSync(file)) literalFiles.push(file);
}
const imported = [];
for (const file of [...literalFiles]) {
  if (MARKUP_EXT.test(file)) continue;
  for (const lit of lexSource(read(file)).literals) {
    if (!/^\.{1,2}\//.test(lit.text) || !/(?:\bfrom|\bimport)\s*\(?\s*$/.test(lit.prefix)) continue;
    const target = resolveKoiImport(file, lit.text);
    if (!target || !target.startsWith(KOI_DIR + path.sep) || literalFiles.includes(target)) continue;
    literalFiles.push(target);
    imported.push(`${rel(file)} → ${rel(target)}`);
  }
}
for (const line of imported) note(`[b] 一层传递：${line}`);

let literalTotal = 0;
for (const file of literalFiles) {
  const hits = MARKUP_EXT.test(file)
    ? cjkInMarkup(read(file))
    : lexSource(read(file)).literals.filter((l) => count(l.text) > 0).map((l) => ({ line: l.line, text: l.text }));
  const chars = hits.reduce((n, l) => n + count(l.text), 0);
  literalTotal += chars;
  if (hits.length > 0) {
    const show = hits.slice(0, 4).map((l) => `${rel(file)}:${l.line} ${JSON.stringify(l.text.replaceAll('\x00', '${…}').slice(0, 28))}`).join(' | ');
    check(false, `[b] ${rel(file)}：${hits.length} 处含 ${chars} 个 CJK：${show}${hits.length > 4 ? ' …' : ''}`);
  }
}
note(`[b] 字符串字面量 CJK 合计 = ${literalTotal}（sites/koi 白名单 + 一层传递 + copy.mjs）`);

// build.mjs 里 koi 站的 attach 入口必须在白名单里
{
  const { STATIONS } = await import('../shared/sites/build.mjs');
  const entry = STATIONS?.koi?.attach;
  check(typeof entry === 'string', `[b] shared/sites/build.mjs 的 STATIONS.koi.attach 应是路径，实得 ${JSON.stringify(entry)}`);
  if (typeof entry === 'string') {
    check(KOI_WHITELIST.includes(path.relative(KOI_DIR, path.join(REPO_ROOT, entry)).split(path.sep).join('/')),
      `[b] koi 的 attach 入口 ${entry} 不在白名单里：${KOI_WHITELIST.join(', ')}`);
  }
}

// copy.mjs 整文件扫描（四站英文文案的唯一来源，里面不该有任何中文字符串字面量）
{
  const file = path.join(REPO_ROOT, 'shared', 'sites', 'copy.mjs');
  check(existsSync(file), '[b] 缺 shared/sites/copy.mjs');
  if (existsSync(file)) {
    const hits = lexSource(read(file)).literals.filter((l) => count(l.text) > 0);
    const chars = hits.reduce((n, l) => n + count(l.text), 0);
    literalTotal += chars;
    if (hits.length > 0) {
      const show = hits.slice(0, 4).map((l) => `${rel(file)}:${l.line} ${JSON.stringify(l.text.replaceAll('\x00', '${…}').slice(0, 28))}`).join(' | ');
      check(false, `[b] ${rel(file)}：${hits.length} 个字面量含 ${chars} 个 CJK：${show}${hits.length > 4 ? ' …' : ''}`);
    }
  }
}

// ── [c] COPY.koi 值全 ASCII ────────────────────────────────────────────────
{
  let ascii = 0; let nonAscii = []; let nulls = [];
  for (const [key, value] of koiLeaves) {
    if (value === null) { nulls.push(key); continue; }
    if (typeof value !== 'string') { nonAscii.push(`${key}（非字符串：${typeof value}）`); continue; }
    if (/^[\x00-\x7f]*$/.test(value)) ascii += 1;
    else nonAscii.push(`${key}=${JSON.stringify(value)}`);
  }
  check(nonAscii.length === 0, `[c] COPY.koi 有 ${nonAscii.length} 个非 ASCII / 非字符串值：${nonAscii.slice(0, 6).join(' | ')}`);
  note(`[c] COPY.koi：${ascii} 个 ASCII 字符串 · ${nulls.length} 个 null（${nulls.join(', ') || '-'}）· 共 ${koiLeaves.size} 个叶子`);
  check(koiLeaves.size > 0, '[c] COPY.koi 为空或不存在');
}

// ── [d] 文档 §8 ↔ copy.mjs 双向相等 ────────────────────────────────────────
{
  const docFile = path.join(REPO_ROOT, 'docs', 'COPY-SITES.md');
  check(existsSync(docFile), '[d] 缺 docs/COPY-SITES.md');
  if (existsSync(docFile)) {
    const rows = parseCopyDoc(read(docFile));
    check(rows !== null, '[d] COPY-SITES.md 里找不到 `## 8.` 节');
    if (rows) {
      const docKeys = [...rows.keys()];
      check(docKeys.length === rows.size, `[d] §8 有重复键：${docKeys.filter((k, i) => docKeys.indexOf(k) !== i).slice(0, 6).join(', ')}`);
      const onlyDoc = docKeys.filter((k) => !koiLeaves.has(k));
      const onlyCode = [...koiLeaves.keys()].filter((k) => !rows.has(k));
      check(onlyDoc.length === 0, `[d] §8 有、copy.mjs 没有（${onlyDoc.length}）：${onlyDoc.slice(0, 8).join(', ')}${onlyDoc.length > 8 ? ' …' : ''}`);
      check(onlyCode.length === 0, `[d] copy.mjs 有、§8 没有（${onlyCode.length}）：${onlyCode.slice(0, 8).join(', ')}${onlyCode.length > 8 ? ' …' : ''}`);
      const diff = [];
      for (const [key, { value, line }] of rows) {
        const code = koiLeaves.get(key);
        const expect = code === null ? 'null' : code;
        if (koiLeaves.has(key) && expect !== value) diff.push(`${key} §8:${line} doc=${JSON.stringify(value)} code=${JSON.stringify(expect)}`);
      }
      check(diff.length === 0, `[d] §8 与 copy.mjs 值不同（${diff.length}）：${diff.slice(0, 4).join(' | ')}${diff.length > 4 ? ' …' : ''}`);
      note(`[d] §8 行数 ${rows.size} · COPY.koi 叶子 ${koiLeaves.size}`);
    }
  }
  const keysFile = path.resolve(REPO_ROOT, '..', 'deliverables', 'koi-2026-12-01', 'copy-keys.md');
  if (!existsSync(keysFile)) {
    note('[d] copy-keys.md 不在（deliverables 目录只在主理人机器上），跳过行数核对');
  } else {
    const rows = parseCopyKeysDoc(read(keysFile));
    check(rows !== null, '[d] copy-keys.md 里找不到主表');
    if (rows) {
      check(rows.length === koiLeaves.size, `[d] copy-keys.md 主表 ${rows.length} 行 ≠ COPY.koi 叶子 ${koiLeaves.size}`);
      const only = rows.filter((r) => !koiLeaves.has(r.key)).map((r) => r.key);
      note(`[d] copy-keys.md 主表 ${rows.length} 行；表里有而 copy.mjs 没有的键：${only.slice(0, 6).join(', ') || '无'}`);
    }
  }
}

// ── [④] 代码里写死的键必须存在 ────────────────────────────────────────────
{
  const files = [
    ...walk(path.join(REPO_ROOT, 'sites', 'koi'), /\.(?:ts|mts|js|mjs|cjs)$/),
    ...walk(path.join(REPO_ROOT, 'shared', 'sites'), /\.(?:mjs|js|ts)$/),
    ...walk(path.join(REPO_ROOT, 'shared', 'parts', 'koi-pond'), /\.(?:ts|mts|js|mjs)$/),
  ];
  const refFiles = files.filter((f) => existsSync(f));
  const KEY_LIKE = /^[A-Za-z_$][\w$]*(?:\.[\w$]+)+$/;
  let refs = 0;
  const bad = [];
  for (const file of refFiles) {
    const { code, literals } = lexSource(read(file));
    const seen = new Set();
    const test = (prefix, dotted, where) => {
      const id = `${prefix}${dotted}`;
      if (seen.has(id)) return;
      seen.add(id);
      refs += 1;
      // 解得到就行：字符串 / null（paper.cta）/ 分区对象（如 `const D = COPY.koi.draw` 再 `D.title`）都算合法引用。
      if (!resolvePath(COPY.koi, prefix ? `${prefix}.${dotted}` : dotted).ok) bad.push(`${rel(file)}:${where} ${id}`);
    };
    for (const m of code.matchAll(/COPY\.koiPond((?:\.[A-Za-z_$][\w$]*)+)/g)) test('paper', m[1].slice(1), m[0]);
    for (const m of code.matchAll(/COPY\.koi((?:\.[A-Za-z_$][\w$]*)+)/g)) test('', m[1].slice(1), m[0]);
    for (const lit of literals) {
      if (lit.kind === 'string' && KEY_LIKE.test(lit.text) && /\bfmt\(\s*$/.test(lit.prefix)) test('', lit.text, `${lit.line} fmt('${lit.text}')`);
    }
  }
  check(refFiles.length > 0, '[④] 找不到要扫的源文件');
  check(bad.length === 0, `[④] 代码引用了 COPY.koi 里不存在的键（${bad.length}）：${bad.slice(0, 8).join(' | ')}${bad.length > 8 ? ' …' : ''}`);
  note(`[④] 扫了 ${refFiles.length} 个文件，写死的键引用 ${refs} 处，失效 ${bad.length} 处`);
}

// ── 输出 ────────────────────────────────────────────────────────────────────
console.log('koi-copy：/koi 文案静态门\n');
for (const line of notes) console.log(`  ${line}`);
console.log('');
if (failures.length === 0) {
  console.log(`koi-copy: PASS ${checks}/${checks}`);
  process.exit(0);
}
console.error(`koi-copy: FAIL ${failures.length}/${checks}`);
for (const failure of failures) console.error(`  - ${failure}`);
process.exit(1);
