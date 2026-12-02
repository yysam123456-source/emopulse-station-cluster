// /koi 存档 v2 单测（设计 docs/KOI-ADJUST-SYSTEM-DESIGN.md §2.4「tests/koi-save-v2.mjs」+ §5 存档 v2）。
// 纯 Node，不 build、不开浏览器：用 tests/lib/load-ts.mjs 把 sites/koi/pond-save.ts 打成 ESM 装进来。
//
// 断言：
//   1. v1 存档 → normalizePond → version === 2、season === paper.season、原生鱼逐字段相等。
//   2. 超限 art（> 200 笔 或 > 4096 B）被丢弃，鱼保留，genome.body 回到 'koi'；合法 art 保留。
//   3. 旧 firsts（`ISO|中文`）迁移后只剩 ISO 时间戳（以 ISO 日期开头，不断言长度）；坏值丢弃。
//   4. loadPond / savePond / mutatePond 往返一致（假 localStorage）；旧 MoYu 键迁移一次并落盘。
//
// 用法：node tests/koi-save-v2.mjs
import path from 'node:path';
import { loadTsModule, REPO_ROOT } from './lib/load-ts.mjs';

const failures = [];
let checks = 0;
const check = (ok, msg) => { checks += 1; if (!ok) failures.push(msg); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const mod = await loadTsModule(path.join(REPO_ROOT, 'sites', 'koi', 'pond-save.ts'));
const { normalizePond, loadPond, savePond, mutatePond, defaultPond, POND_KEY, POND_VERSION, normalizeArt } = mod;
const ink = await loadTsModule(path.join(REPO_ROOT, 'sites', 'koi', 'ink-fish.ts'));
const { artBytes, ART_MAX_BYTES, ART_MAX_STROKES } = ink;

// ── 夹具：def43a9 基线的 v1 存档（paper.season + garden.season、soundOn、`ISO|备注` 的 firsts）────
const NATIVE_FISH = {
  id: 'koi-7', name: 'Kohaku', palette: 3, temper: 'calm', size: 1.25, baseSize: 1, growthBase: 1.1,
  born: 1700000000000, lastMeal: 1700000500000, friend: 'koi-8', seed: 42, eaten: 7,
  marks: [{ x: 0.1, y: 0.2, r: 0.03, color: '#d8442a' }],
};
const V1 = {
  version: 1,
  updatedAt: 1700000600000,
  room: 'garden',
  paper: { season: 'autumn', weather: 'drizzle', fishName: 'Grainbud', fishPalette: 4, fishSeed: 2024 },
  garden: {
    season: 'summer', weather: 'rain', night: true, names: true, turtles: false, crabs: false, butterflies: true, sound: true,
    fish: [NATIVE_FISH, { name: 'Yamabuki', palette: 1, seed: 9 }],
  },
  album: {
    firsts: {
      visit: '2026-11-20T08:00:00.000Z|第一次来',
      firstCast: '2026-11-21T10:30:00.000Z|第一次抛竿',
      firstKeep: '不是日期',
      firstRelease: '2026-11-22T00:00:00Z|放走过一尾',
    },
    casts: 12, keeps: 3, releases: 1, releasedFish: 1, lastCastAt: 1700000550000,
  },
};

// ── 1. v1 → v2 ─────────────────────────────────────────────────────────────
const pond = normalizePond(V1);
check(POND_VERSION === 2, `POND_VERSION 应为 2，实得 ${POND_VERSION}`);
check(pond.version === 2, `version 应为 2，实得 ${pond.version}`);
check(pond.season === V1.paper.season, `season 应取 paper.season（${V1.paper.season}），实得 ${pond.season}`);
check(!('season' in pond.paper) && !('season' in pond.garden), 'v2 不该再有 paper.season / garden.season');
check(pond.updatedAt === V1.updatedAt && pond.room === V1.room, 'updatedAt / room 应原样保留');
// v2 起 paper 多了 fish（只装 Paper 手绘鱼），迁移时为空数组。
check(same(pond.paper, { weather: 'drizzle', fishName: 'Grainbud', fishPalette: 4, fishSeed: 2024, fish: [] }), `paper 应原样保留（另加空的 fish），实得 ${JSON.stringify(pond.paper)}`);
check(pond.garden.weather === 'rain' && pond.garden.night === true && pond.garden.names === true
  && pond.garden.turtles === false && pond.garden.crabs === false && pond.garden.butterflies === true
  && pond.garden.sound === true, `garden 设置应迁移（含 soundOn → sound），实得 ${JSON.stringify({ ...pond.garden, fish: undefined })}`);
check(pond.garden.fish.length === 2, `原生鱼应 2 尾都在，实得 ${pond.garden.fish.length}`);
for (const [key, value] of Object.entries(NATIVE_FISH)) {
  check(same(pond.garden.fish[0]?.[key], value), `原生鱼字段 ${key} 应逐字段相等：${JSON.stringify(pond.garden.fish[0]?.[key])} ≠ ${JSON.stringify(value)}`);
}
for (const key of ['art', 'genome', 'parents', 'generation', 'album']) {
  check(!(key in pond.garden.fish[0]), `原生鱼不该被塞进 ${key}`);
}
check(pond.album.casts === 12 && pond.album.keeps === 3 && pond.album.releases === 1 && pond.album.releasedFish === 1 && pond.album.lastCastAt === 1700000550000, 'album 计数应原样保留');
check(Array.isArray(pond.album.drawings) && same(pond.album.stats, {}), 'album.drawings / album.stats 应是新出现的空容器');

// v1 之前的 MoYu 存档形状：季节在 settings.season、鱼在顶层
const old = normalizePond({ settings: { season: 'winter', weather: 'snow', night: true, soundOn: true, names: true }, fish: [NATIVE_FISH] });
check(old.version === 2 && old.season === 'winter', `MoYu 旧存档：season 应取 settings.season（winter），实得 ${old.season}`);
check(old.garden.weather === 'snow' && old.garden.night === true && old.garden.sound === true && old.garden.names === true, `MoYu 旧存档：settings.* 应迁到 garden.*，实得 ${JSON.stringify({ ...old.garden, fish: undefined })}`);
check(old.garden.fish.length === 1 && same(old.garden.fish[0], NATIVE_FISH), 'MoYu 旧存档：顶层 fish 应迁到 garden.fish');

// ── 2. art 守卫 ────────────────────────────────────────────────────────────
const stroke = (points, w = 2, c = '#1f2422') => ({ p: points, w, c });
const wave = (n) => Array.from({ length: n * 2 }, (_, i) => Math.round((0.1 + 0.8 * (i / 2 / Math.max(1, n - 1))) * 1e4) / 1e4);
const makeArt = (strokes) => ({ kind: 'ink', strokes, ribbon: [], ink: '#1f2422', by: 'someone', v: 1 });

const artOk = makeArt([stroke(wave(30)), stroke(wave(24), 3, '#bc5036')]);
const artTooManyStrokes = makeArt(Array.from({ length: ART_MAX_STROKES + 1 }, (_, i) => stroke([0.1, 0.1 + i * 0.001, 0.2, 0.2], 1)));
const densePoints = (s) => wave(60).map((v, i) => Math.round(((v + (i % 7) * 0.0137 + s * 0.001) % 1) * 1e4) / 1e4);
const artTooBig = makeArt(Array.from({ length: 16 }, (_, s) => stroke(densePoints(s), 2.5)));

check(normalizeArt(artOk) !== null, `夹具自检：合法 art 应通过 normalizeArt（${artBytes(artOk)} B）`);
check(normalizeArt(artTooManyStrokes) === null, '夹具自检：201 笔的 art 应被 normalizeArt 拒绝');
check(artBytes(artTooBig) > ART_MAX_BYTES, `夹具自检：超限 art 夹具应 > ${ART_MAX_BYTES} B，实得 ${artBytes(artTooBig)} B`);
check(normalizeArt(artTooBig) === null, '夹具自检：超字节的 art 应被 normalizeArt 拒绝');

const withArt = normalizePond({
  ...V1,
  garden: {
    ...V1.garden,
    fish: [
      { name: 'Dense', palette: 0, seed: 1, art: artTooManyStrokes, genome: { body: 'drawn', palette: 2 }, parents: ['a', 'b'], generation: 2 },
      { name: 'Heavy', palette: 0, seed: 2, art: artTooBig, genome: { body: 'drawn' }, generation: 3 },
      { name: 'Sketch', palette: 0, seed: 3, art: artOk, genome: { body: 'drawn', palette: 1 }, parents: null, generation: 1, album: true },
    ],
  },
}).garden.fish;
const byName = Object.fromEntries(withArt.map((f) => [f.name, f]));
check(withArt.length === 3, `三条带 art 的鱼都应保留，实得 ${withArt.length}`);
for (const name of ['Dense', 'Heavy']) {
  const fish = byName[name];
  check(Boolean(fish), `鱼 ${name} 应保留`);
  if (!fish) continue;
  check(!('art' in fish), `鱼 ${name}：超限 art 应被删除`);
  check(fish.genome?.body === 'koi', `鱼 ${name}：genome.body 应回到 'koi'，实得 ${JSON.stringify(fish.genome)}`);
  check(fish.palette === 0 && fish.seed === (name === 'Dense' ? 1 : 2), `鱼 ${name}：原生字段应保留`);
}
check(byName.Sketch?.art?.strokes?.length === 2 && byName.Sketch?.genome?.body === 'drawn', `合法 art 应保留且 genome.body 仍为 'drawn'，实得 ${JSON.stringify(byName.Sketch?.genome)} art=${Boolean(byName.Sketch?.art)}`);
check(same(byName.Sketch?.parents, ['a', 'b']) || byName.Sketch?.parents === null, 'parents 应保留（数组或 null）');

// paper.fish：同一套 art 守卫，且与 garden.fish 分池 —— Paper 画的鱼留在纸面，不串门。
const paperKept = normalizePond({
  ...V1,
  paper: { ...V1.paper, fish: [{ name: 'Ink', palette: 2, seed: 5, art: artOk, genome: { body: 'drawn' } }, { name: 'Blob', palette: 1, seed: 6, art: artTooBig }] },
});
check(paperKept.paper.fish.length === 2, `paper.fish 应保留 2 尾，实得 ${paperKept.paper.fish.length}`);
check(Boolean(paperKept.paper.fish[0]?.art), 'paper.fish：合法 art 应保留');
check(!('art' in (paperKept.paper.fish[1] ?? {})), 'paper.fish：超限 art 应被丢弃');
check(paperKept.garden.fish.length === 2, `paper.fish 不应流进 garden.fish，实得 ${paperKept.garden.fish.length}`);
check(byName.Sketch?.generation === 1 && byName.Sketch?.album === true, 'generation / album 应保留');
check(same(byName.Dense?.parents, ['a', 'b']) && byName.Dense?.generation === 2, 'art 被丢弃不应动 parents / generation');

// ── 3. firsts 迁移 ──────────────────────────────────────────────────────────
const firsts = pond.album.firsts;
const ISO_HEAD = /^\d{4}-\d{2}-\d{2}T/;
check(ISO_HEAD.test(firsts.visit) && !firsts.visit.includes('|') && !/[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/.test(firsts.visit), `firsts.visit 应只剩 ISO 时间戳，实得 ${JSON.stringify(firsts.visit)}`);
check(firsts.visit.startsWith('2026-11-20'), `firsts.visit 应以原 ISO 日期开头（2026-11-20），实得 ${JSON.stringify(firsts.visit)}`);
check(ISO_HEAD.test(firsts.firstCast) && firsts.firstCast.startsWith('2026-11-21') && !firsts.firstCast.includes('|'), `firsts.firstCast 应迁移为 ISO 时间戳，实得 ${JSON.stringify(firsts.firstCast)}`);
check(ISO_HEAD.test(firsts.firstRelease) && firsts.firstRelease.startsWith('2026-11-22'), `firsts.firstRelease（无毫秒的 ISO）应迁移，实得 ${JSON.stringify(firsts.firstRelease)}`);
check(!('firstKeep' in firsts), `坏值 firstKeep 应被丢弃，实得 ${JSON.stringify(firsts.firstKeep)}`);
check(same(Object.keys(firsts).sort(), ['firstCast', 'firstRelease', 'visit']), `firsts 键集应为三个合法键，实得 ${JSON.stringify(Object.keys(firsts))}`);
for (const [key, value] of Object.entries(normalizePond(null).album.firsts)) check(false, `空存档不该有 firsts：${key}`);
check(same(normalizePond(null).album.firsts, {}), 'normalizePond(null) 的 firsts 应为空对象');
check(same(normalizePond('garbage'), defaultPond()) || normalizePond('garbage').version === 2, '非对象输入应得到 v2 默认存档');

// ── 4. loadPond / savePond / mutatePond 往返（假 localStorage）──────────────
const store = new Map();
const events = [];
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
  clear: () => store.clear(),
};
globalThis.dispatchEvent = (event) => { events.push(event); return true; };

const fresh = loadPond();
check(fresh.version === 2 && ISO_HEAD.test(fresh.album.firsts.visit), '空 localStorage：loadPond 应给 v2 默认存档并记 firsts.visit');
check(!store.has(POND_KEY), '空 localStorage：loadPond 不该主动落盘（只有迁移旧键才写）');

const drawn = { id: 'd1', name: 'Sketch', palette: 0, seed: 3, art: artOk, genome: { body: 'drawn', palette: 1 }, generation: 1, album: true };
const snapshot = mutatePond((p) => {
  p.season = 'winter';
  p.paper.fishName = 'Grainbud';
  p.garden.fish.push(NATIVE_FISH, drawn);
  p.album.casts += 1;
  p.album.drawings.push('d1');
  p.album.stats.feed = 4;
});
check(store.has(POND_KEY), `mutatePond 后 localStorage 应有 ${POND_KEY}`);
const stored = JSON.parse(store.get(POND_KEY));
check(stored.version === 2 && stored.season === 'winter', '落盘的应是 v2 且 season 在顶层');
check(events.length === 1 && events[0].type === 'koi:save' && events[0].detail === snapshot, `savePond 应发 koi:save 事件并带快照，实得 ${events.map((e) => e.type).join(',')}`);
check(snapshot.album.casts === 1 && snapshot.garden.fish.length === 2, 'mutatePond 返回的应是写入后的快照');

const reloaded = loadPond();
check(same(reloaded, snapshot), `loadPond 往返后应与快照一致：\n    got  ${JSON.stringify({ ...reloaded, garden: { ...reloaded.garden, fish: reloaded.garden.fish.map((f) => f.name) } })}\n    want ${JSON.stringify({ ...snapshot, garden: { ...snapshot.garden, fish: snapshot.garden.fish.map((f) => f.name) } })}`);
check(same(reloaded.garden.fish, [NATIVE_FISH, { ...drawn, art: normalizeArt(artOk) }]), '往返后原生鱼与手绘鱼应逐字段一致（art 为规范化形态）');
check(same(reloaded.album, { firsts: reloaded.album.firsts, casts: 1, keeps: 0, releases: 0, releasedFish: 0, lastCastAt: 0, drawings: ['d1'], stats: { feed: 4 } }), `往返后 album 应一致，实得 ${JSON.stringify(reloaded.album)}`);
check(same(loadPond(), reloaded), '再读一次应幂等');

// 旧 MoYu 键迁移：只在共享键不存在时读一次，并写回 koi-pond-v1
store.clear();
store.set('bichi-pond-v1', JSON.stringify(V1));
const migrated = loadPond();
check(store.has(POND_KEY) && JSON.parse(store.get(POND_KEY)).version === 2, '旧 MoYu 键应迁移并写回 koi-pond-v1（v2）');
check(migrated.version === 2 && migrated.season === 'autumn' && migrated.garden.fish.length === 2, '迁移结果应为 v2 且鱼都在');
check(ISO_HEAD.test(migrated.album.firsts.migrated) && ISO_HEAD.test(migrated.album.firsts.visit), `迁移应记 firsts.migrated / firsts.visit，实得 ${JSON.stringify(migrated.album.firsts)}`);
check(loadPond().album.firsts.visit === migrated.album.firsts.visit, '再次 loadPond 不应改写 firsts.visit');

console.log(`koi-save-v2：v1 夹具 ${V1.garden.fish.length} 尾 · art 夹具 ${artBytes(artOk)} B / ${ART_MAX_STROKES + 1} 笔 / ${artBytes(artTooBig)} B`);
if (failures.length === 0) {
  console.log(`koi-save-v2: PASS ${checks}/${checks}`);
  process.exit(0);
}
console.error(`koi-save-v2: FAIL ${failures.length}/${checks}`);
for (const failure of failures) console.error(`  - ${failure}`);
process.exit(1);
