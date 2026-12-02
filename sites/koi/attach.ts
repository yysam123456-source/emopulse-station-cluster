// /koi site scope: everything the two rooms (Paper + Garden) need that is not world and not part.
//
//   · the pond save (v2, sites/koi/pond-save.ts): one object for both rooms; Paper's koi, Garden's koi, the album;
//   · the room switch: `body.dataset.room` + the shell's show/hide + one cue (`room:garden` / `room:paper`);
//     the koi-pond part decides how to draw (its own three scene, or the Garden host registered below);
//   · Paper UI: title / hook / 40 s Keep / season swatches / name tag / Esc-menu cycles (look, touch, camera,
//     water, weather, season, name, music) -> cues;
//   · Draw a koi (PRD FR-DRAW-*): `#draw-fish` opens DrawDialog; `koi:draw:submit` writes the v2 save, flies the
//     fish into the Garden and cues `room:garden`.
//
// Rules kept from the architecture doc: no stage.stop()/start(), no render-scale resets, no own rAF / clocks
// (the name tag and the transition run on `handle.onFrame`), every visible string from `COPY.koi`.
import type { SiteHandle } from '../../shared/sites/shell';
import { COPY, fmt } from '../../shared/sites/copy.mjs';
import { getKoiState, setKoiHost, setPaperFish } from '../../shared/parts/koi-pond/index';
import { loadPond, recordFirst, savePond, type GardenFishSave, type PaperWeather, type PondSave, type Room, type Season } from './pond-save';
import { createGardenHost, gardenHost, gardenRoomChanged, gardenToast, openNameDialog } from './garden';
import { DRAW_SUBMIT_EVENT, DrawDialog, type DrawSubmitDetail } from './draw-dialog';
import { rasterize } from './ink-fish';
import { PaperSeason } from './paper-season';

declare const __KOI_ASSETS__: { readonly thumbs: Record<Season, string> };

const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const LOOKS = ['ink', 'paint', 'real'] as const;
type Look = (typeof LOOKS)[number];
const PAPER_WEATHER: readonly PaperWeather[] = ['dry', 'drizzle', 'rain', 'snow'];
const POND_CAP = 60;
const TRANSITION_SECONDS = 0.9;
const KEEP_AFTER_SECONDS = 40;

type Query = Record<string, string | undefined>;

function queryOf(): Query {
  const out: Query = {};
  try {
    for (const [key, value] of new URLSearchParams(window.location.search)) out[key] = value;
  } catch { /* no URL: defaults */ }
  return out;
}

function next<T>(list: readonly T[], value: T): T {
  const i = list.indexOf(value);
  return list[(i + 1) % list.length] as T;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

export function attach(handle: SiteHandle): void {
  const pond: PondSave = loadPond();
  const q = queryOf();
  const body = document.body;
  // Paper 的四季：纸色 + 墨浓 + 物候（春絮/夏光斑/秋叶/冬雪）。Garden 房间下 CSS 会把层收掉。
  const paperSeason = new PaperSeason(handle);
  let visitJustRecorded = false;

  // ── URL: room, season, weather, fish seed (old names `rain` / `s` kept) ──
  const seed = Number(q.s ?? q.seed);
  if (Number.isFinite(seed) && seed >= 0) pond.paper.fishSeed = Math.floor(seed);
  const weatherParam = q.weather ?? q.rain;
  // Both word sets are accepted: the Paper words (dry / drizzle / rain / snow) and the Garden-only
  // sunny / cloudy, which share the Paper word `dry`.
  const paperWords = PAPER_WEATHER as readonly string[];
  const gardenOnly: Record<string, PaperWeather> = { sunny: 'dry', cloudy: 'dry' };
  if (weatherParam && (paperWords.includes(weatherParam) || weatherParam in gardenOnly)) {
    const word = (paperWords.includes(weatherParam) ? weatherParam : gardenOnly[weatherParam]) as PaperWeather;
    pond.paper.weather = word;
    pond.garden.weather = word === 'dry' ? 'sunny' : word === 'drizzle' ? 'rain' : word as PondSave['garden']['weather'];
  }
  const seasonParam = q.season;
  if (seasonParam && (SEASONS as readonly string[]).includes(seasonParam)) pond.season = seasonParam as Season;
  const roomParam = q.room === 'garden' || q.room === 'paper' ? q.room : null;
  if (roomParam) pond.room = roomParam;
  if (!pond.album.firsts.visit) {
    recordFirst(pond, 'visit');
    visitJustRecorded = true;
  }
  savePond(pond);

  // ── Look: ink / paint / real ────────────────────────────────────────────
  // The part draws the three styles; the site only owns the body flag, because the CSS recolours
  // the paper text on it (`real` is deep water — an ink title would sink into it). `?style=` is a
  // first-class entry, not just the menu: a refresh has to stay on the style it was opened with.
  function markLook(value: Look): void {
    body.dataset.koiStyle = value;
  }
  const lookParam = q.style;
  const look: Look = (LOOKS as readonly string[]).includes(lookParam ?? '') ? (lookParam as Look) : 'ink';
  markLook(look);

  const gardenShell = document.getElementById('garden-shell') as HTMLElement;
  gardenShell.hidden = false;
  const roomSwitch = document.getElementById('room-switch') as HTMLElement;
  const seasonBar = document.getElementById('paper-season') as HTMLElement;
  const nameButton = document.getElementById('paper-name') as HTMLButtonElement;
  const snowLayer = document.getElementById('paper-snow') as HTMLElement;
  const keepButton = document.getElementById('keep') as HTMLButtonElement | null;

  // ── Paper: title / hook / keep ───────────────────────────────────────────
  (document.getElementById('h1') as HTMLElement | null)?.replaceChildren(document.createTextNode(COPY.koi.paper.h1));
  (document.getElementById('lead') as HTMLElement | null)?.replaceChildren(document.createTextNode(COPY.koi.paper.hook));
  let keepTimer = 0;
  if (keepButton) {
    keepButton.hidden = true;
    keepButton.textContent = COPY.koi.paper.keepLabel;
    keepButton.addEventListener('click', () => {
      const stage = document.getElementById('stage') as HTMLCanvasElement | null;
      if (!stage) return;
      const url = stage.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = 'koi-pond.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      keepButton.textContent = COPY.koi.paper.saveNote;
      window.setTimeout(() => { keepButton.textContent = COPY.koi.paper.keepLabel; }, 2400);
    });
  }

  // ── Room switch ─────────────────────────────────────────────────────────
  let room: Room = pond.room;
  const roomButtons = new Map<Room, HTMLButtonElement>();
  for (const r of ['paper', 'garden'] as const) {
    const b = el('button', undefined, COPY.koi.terms.room[r]);
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => setRoom(r, true));
    roomSwitch.appendChild(b);
    roomButtons.set(r, b);
  }

  function setRoom(next: Room, persist: boolean): void {
    room = next;
    pond.room = next;
    if (persist) savePond(pond);
    handle.stage.cue(next === 'garden' ? 'room:garden' : 'room:paper');
    body.dataset.room = next;
    for (const [r, b] of roomButtons) b.setAttribute('aria-pressed', String(r === next));
    gardenRoomChanged(next);
    if (next === 'garden') {
      const host = gardenHost();
      host?.setLod(handle.snapshot().lod);
      void host?.applySeason(pond.season);
      host?.applyWeather(getKoiState().weather);
      syncWeather();
    }
  }

  // ── Season (shared): Paper swatches + Esc menu; Garden changes arrive through the host hook ──
  function applySeason(season: Season, persist: boolean): void {
    pond.season = season;
    if (persist) savePond(pond);
    handle.stage.cue(`season:${season}`);
    body.dataset.season = season;
    paperSeason.setSeason(season);
    for (const b of Array.from(seasonBar.querySelectorAll('button'))) {
      b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.season === season));
    }
    setMenuValue('menu-season', COPY.koi.terms.season[season]);
    void gardenHost()?.applySeason(season);
  }

  for (const season of SEASONS) {
    const b = el('button') as HTMLButtonElement;
    b.type = 'button';
    b.dataset.season = season;
    b.setAttribute('aria-label', COPY.koi.terms.season[season]);
    const bg = el('span', 'bg');
    bg.style.backgroundImage = `url("${__KOI_ASSETS__.thumbs[season]}")`;
    const label = el('span', undefined, COPY.koi.terms.season[season]);
    b.append(bg, label);
    b.addEventListener('click', () => applySeason(season, true));
    seasonBar.appendChild(b);
  }

  // ── Weather (Paper menu): the shared word goes to the part; body.dataset follows the part's room word ──
  function syncWeather(): void {
    const word = getKoiState().weather;
    body.dataset.weather = word;
    const label = (COPY.koi.terms.weather as Record<string, string>)[word] ?? word;
    setMenuValue('menu-weather', label);
    if (snowLayer) snowLayer.style.display = room === 'paper' && word === 'snow' ? 'block' : 'none';
  }
  function applyWeather(word: PaperWeather): void {
    pond.paper.weather = word;
    savePond(pond);
    handle.stage.cue(`weather:${word}`);
    syncWeather();
  }
  if (snowLayer) {
    snowLayer.style.display = pond.room === 'paper' && pond.paper.weather === 'snow' ? 'block' : 'none';
    for (let i = 0; i < 26; i += 1) {
      const flake = el('i');
      flake.style.setProperty('--x', `${Math.round(Math.random() * 100)}%`);
      flake.style.setProperty('--s', `${(2 + Math.random() * 3).toFixed(1)}px`);
      flake.style.setProperty('--d', `${(9 + Math.random() * 9).toFixed(1)}s`);
      flake.style.setProperty('--dl', `${(-Math.random() * 18).toFixed(1)}s`);
      flake.style.setProperty('--o', (0.5 + Math.random() * 0.45).toFixed(2));
      snowLayer.appendChild(flake);
    }
  }

  // ── Paper name tag ──────────────────────────────────────────────────────
  const nameTag = nameButton.querySelector('span') as HTMLElement;
  nameTag.textContent = pond.paper.fishName || COPY.koi.terms.fishNameDefault;
  nameButton.setAttribute('aria-label', fmt('paper.nameTagAria', { name: nameTag.textContent }));
  nameButton.addEventListener('click', () => {
    openNameDialog(nameTag.textContent || COPY.koi.terms.fishNameDefault, (name) => {
      pond.paper.fishName = name;
      savePond(pond);
      nameTag.textContent = name;
      nameButton.setAttribute('aria-label', fmt('paper.nameTagAria', { name }));
      setMenuValue('menu-name', name);
      handle.stage.cue(`name:${name}`);
    });
  });

  // ── Esc menu cycles (look / touch / camera / water / weather / season / name / music) ──
  function setMenuValue(id: string, value: string | null): void {
    const item = document.getElementById(id);
    const slot = item?.querySelector('.menu-value');
    if (slot) slot.textContent = value ?? '';
    else if (item && value) item.appendChild(el('span', 'menu-value', value));
  }
  function cycle<T extends string>(id: string, list: readonly T[], labels: Record<string, string>, start: T, onPick: (value: T) => void): void {
    let value = start;
    const item = document.getElementById(id);
    if (!item) return;
    setMenuValue(id, labels[value] ?? value);
    item.addEventListener('click', () => {
      value = next(list, value);
      setMenuValue(id, labels[value] ?? value);
      onPick(value);
    });
  }
  cycle('menu-look', LOOKS, COPY.koi.paper.look, look, (v) => {
    markLook(v);
    handle.stage.cue(`look:${v}`);
  });
  cycle('menu-touch', ['ripple', 'feed', 'call'] as const, COPY.koi.paper.touch, 'ripple', (v) => handle.stage.cue(`touch:${v}`));
  cycle('menu-camera', ['top', 'angle', 'orbit'] as const, COPY.koi.paper.camera, 'top', (v) => handle.stage.cue(`camera:${v}`));
  cycle('menu-water', ['pebble', 'sky', 'dark'] as const, COPY.koi.paper.water, 'pebble', (v) => handle.stage.cue(`water:${v}`));
  cycle('menu-weather', PAPER_WEATHER, COPY.koi.terms.weather as Record<string, string>, pond.paper.weather, (v) => applyWeather(v));
  cycle('menu-season', SEASONS, COPY.koi.terms.season, pond.season, (v) => applySeason(v, true));
  cycle('menu-music', ['off', 'still', 'flow'] as const, COPY.koi.paper.music, 'off', (v) => handle.stage.cue(`music:${v}`));
  const nameItem = document.getElementById('menu-name');
  if (nameItem) {
    setMenuValue('menu-name', nameTag.textContent);
    nameItem.addEventListener('click', () => nameButton.click());
  }

  // 鱼稿间两个房间共用；`drawTarget` 记住这一笔是从 Paper 的纸上开的，还是从 Garden 的 dock 开的。
  const drawDialog = new DrawDialog({ frames: handle });
  let drawTarget: Room = 'paper';
  function openDraw(target: Room): void {
    drawTarget = target;
    drawDialog.open();
  }

  // ── Garden host: one pond object, cues and shared-state notifications back to the site ──
  setKoiHost(createGardenHost(pond, {
    cue: (verb) => handle.stage.cue(verb),
    seasonChanged: (season) => applySeason(season, true),
    weatherChanged: (word) => {
      pond.garden.weather = word;
      pond.paper.weather = word === 'sunny' ? 'dry' : word === 'cloudy' ? 'dry' : word;
      savePond(pond);
      handle.stage.cue(`weather:${word}`);
      syncWeather();
    },
    failed: (message) => {
      gardenToast(fmt('garden.toast.bootFailed', { error: message }));
      if (room === 'garden') setRoom('paper', true);
    },
    draw: () => openDraw('garden'),
  }));

  // ── Draw a koi：两个房间各画各的，画完留在自己那一池 ──
  // Paper 的入口是纸面上的 #draw-fish，Garden 的入口在池子的 dock 上（garden.ts 的 hooks.draw）。
  // 两边共用同一个 DrawDialog 与存盘，靠 `drawTarget` 记住这一笔是从哪张画布开的。
  const drawButton = document.getElementById('draw-fish') as HTMLButtonElement | null;

  /** 把 Paper 池里现有的手绘鱼交给零件；存盘里没有 art 的（坏档降级成程序化鱼）跳过。 */
  function publishPaperFish(): void {
    const list = pond.paper.fish
      .filter((fish) => fish.art && fish.id)
      .map((fish) => ({ id: String(fish.id), canvas: rasterize(fish.art!), length: 0.42 }));
    setPaperFish(list);
  }

  if (drawButton) {
    (drawButton.querySelector('span') as HTMLElement).textContent = COPY.koi.draw.entry;
    drawButton.setAttribute('aria-haspopup', 'dialog');
    drawButton.addEventListener('click', () => openDraw('paper'));
    if (visitJustRecorded) {
      // T15: the entry pulses once for 2.5 s on the very first visit.
      drawButton.classList.add('pulse');
      window.setTimeout(() => drawButton.classList.remove('pulse'), 2600);
    }
  }

  // 打开页面时纸面上已有的手绘鱼先入池，别等第一次存盘才出现。
  publishPaperFish();

  const transition = el('div');
  transition.id = 'draw-transition';
  transition.setAttribute('aria-hidden', 'true');
  const flyer = el('div', 'dt-fish');
  const ring = el('div', 'dt-ring');
  const skip = el('button', 'dt-skip', COPY.koi.draw.transition.skip) as HTMLButtonElement;
  skip.type = 'button';
  transition.append(flyer, ring, skip);
  document.body.appendChild(transition);

  interface Flight {
    fish: GardenFishSave;
    from: { x: number; y: number };
    to: { x: number; y: number };
    ctrl: { x: number; y: number };
    t: number;
    /** 这一笔落在哪一池：纸面上就留在纸面，别把人拽去 Garden。 */
    target: Room;
  }
  let flight: Flight | null = null;
  let pendingDrawn: { fish: GardenFishSave; at: { x: number; y: number } } | null = null;

  function land(): void {
    if (!flight) return;
    const { fish, to, target } = flight;
    flight = null;
    transition.classList.remove('on');
    ring.classList.remove('on');
    flyer.style.backgroundImage = '';
    if (target === 'paper') {
      // 鱼落纸：这一刻才交给零件，看上去就是它刚落进水里。
      publishPaperFish();
      gardenToast(COPY.koi.draw.toast.paperDone);
      return;
    }
    setRoom('garden', true);
    const at = { x: to.x / Math.max(1, window.innerWidth), y: to.y / Math.max(1, window.innerHeight) };
    const host = gardenHost();
    if (host?.isReady) {
      if (!host.hasFish(String(fish.id)) && !host.addDrawnFish(fish, at)) gardenToast(COPY.koi.draw.toast.pondFull);
    } else {
      pendingDrawn = { fish, at };
    }
  }
  skip.addEventListener('click', land);

  globalThis.addEventListener(DRAW_SUBMIT_EVENT, (event) => {
    const detail = (event as CustomEvent<DrawSubmitDetail>).detail;
    if (!detail?.art) return;
    const target: Room = drawTarget;
    const pool = target === 'garden' ? pond.garden.fish : pond.paper.fish;
    if (pool.length >= POND_CAP) { gardenToast(COPY.koi.draw.toast.pondFull); return; }
    const fish: GardenFishSave = {
      id: `drawn-${Date.now().toString(36)}`,
      name: detail.name || COPY.koi.terms.fishNameUnnamed,
      palette: 1,
      temper: 'easy',
      size: 0.9,
      baseSize: 0.9,
      born: Date.now(),
      seed: 0,
      eaten: 0,
      marks: [],
      art: detail.art,
      genome: { body: 'drawn', palette: 1, ink: detail.art.ink },
      parents: null,
      generation: 1,
      album: false,
    };
    pool.push(fish);
    // drawings 只是 Garden 那一池的索引，纸面上的鱼不该混进去。
    if (target === 'garden') {
      pond.album.drawings = pond.garden.fish.filter((f) => f.album).map((f) => String(f.id ?? ''));
    }
    pond.album.stats.drawn = (pond.album.stats.drawn ?? 0) + 1;
    recordFirst(pond, 'drawn');
    savePond(pond);
    const dialog = document.getElementById('draw-dialog');
    const box = dialog?.getBoundingClientRect();
    const from = box && box.width > 0
      ? { x: box.left + box.width * 0.5, y: box.top + box.height * 0.5 }
      : { x: window.innerWidth * 0.5, y: window.innerHeight * 0.4 };
    const to = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.55 };
    flight = {
      fish,
      from,
      to,
      ctrl: { x: (from.x + to.x) / 2 + window.innerWidth * 0.18, y: Math.min(from.y, to.y) - window.innerHeight * 0.22 },
      t: 0,
      target,
    };
    flyer.style.backgroundImage = `url("${rasterize(detail.art).toDataURL('image/png')}")`;
    ring.style.left = `${to.x}px`;
    ring.style.top = `${to.y}px`;
    transition.classList.add('on');
  });

  // ── Per frame: transition (world clock), the new fish once the host is ready, lod -> host / body ──
  let lastLod = '';
  handle.onFrame((_t, dt) => {
    if (flight) {
      flight.t += Math.max(0, Math.min(0.1, dt));
      const k = Math.min(1, flight.t / TRANSITION_SECONDS);
      const e = 1 - (1 - k) * (1 - k);
      const f = flight;
      const x = (1 - e) * (1 - e) * f.from.x + 2 * (1 - e) * e * f.ctrl.x + e * e * f.to.x;
      const y = (1 - e) * (1 - e) * f.from.y + 2 * (1 - e) * e * f.ctrl.y + e * e * f.to.y;
      flyer.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(1 - 0.45 * e).toFixed(3)})`;
      if (k >= 1) {
        ring.classList.add('on');
        land();
        return;
      }
    }
    if (pendingDrawn) {
      const host = gardenHost();
      if (host?.isReady) {
        const { fish, at } = pendingDrawn;
        pendingDrawn = null;
        if (!host.hasFish(String(fish.id)) && !host.addDrawnFish(fish, at)) gardenToast(COPY.koi.draw.toast.pondFull);
      }
    }
    const lod = handle.snapshot().lod;
    if (lod !== lastLod) {
      lastLod = lod;
      body.dataset.lod = lod;
      gardenHost()?.setLod(lod);
    }
  });

  // ── Ready protocol: cues sent before the part is mounted are dropped by the stage, so replay once ──
  let partReady = false;
  let waited = 0;
  const replay = (): void => {
    if (partReady) return;
    const snap = handle.snapshot();
    waited += 1;
    const ready = (snap.order.length > 0 && snap.drawn >= snap.order.length) || waited > 90;
    if (!ready) return;
    partReady = true;
    handle.stage.cue(room === 'garden' ? 'room:garden' : 'room:paper');
    handle.stage.cue(`season:${pond.season}`);
    handle.stage.cue(`weather:${pond.paper.weather}`);
    handle.stage.cue(`name:${nameTag.textContent}`);
    syncWeather();
    gardenRoomChanged(room);
    if (room === 'garden') {
      void gardenHost()?.applySeason(pond.season);
      gardenHost()?.applyWeather(getKoiState().weather);
    }
  };
  handle.onFrame(replay);

  // ── Keep after 40 s; first paint of the room; teardown ──────────────────
  keepTimer = window.setTimeout(() => { if (keepButton) keepButton.hidden = false; }, KEEP_AFTER_SECONDS * 1000);
  setRoom(pond.room, false);
  body.dataset.season = pond.season;
  paperSeason.setSeason(pond.season, true);
  syncWeather();
  window.addEventListener('pagehide', () => {
    window.clearTimeout(keepTimer);
    savePond(pond);
    drawDialog.destroy();
    handle.dispose();
  });
}
