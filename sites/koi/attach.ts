// /koi 的站内接线：Paper（水墨池）与 Garden（四季池塘）在同一个 HTML 里换房间。
//
// 单 HTML、单 URL、双 canvas、单活动渲染器：
//   · Paper 继续用壳的 `#stage + #gl`；
//   · Garden 用 `#garden`；
//   · 任一时刻只有一套 rAF 在跑（Paper 的 stage.stop / Garden.pause）。
// 这样既不违反 stage 的「GL 通道整场唯一」，也不把两套 renderer 拼进一个 canvas。
import type { SiteHandle } from '../../shared/sites/shell';
import { COPY } from '../../shared/sites/copy.mjs';
import { Garden } from './garden';
import {
  POND_EVENT,
  loadPond,
  savePond,
  type PaperWeather,
  type PondSave,
  type Season,
} from './pond-save';

const KEEP_SECONDS = 40;

type Look = 'ink' | 'paint' | 'real';
type Touch = 'ripple' | 'feed' | 'call';
type Camera = 'top' | 'angle' | 'orbit';
type Water = 'pebble' | 'sky' | 'dark';
type Weather = 'dry' | 'drizzle' | 'rain' | 'snow';
type Music = 'off' | 'still' | 'flow';

const LOOKS: readonly Look[] = ['ink', 'paint', 'real'];
const LOOK_LABEL: Record<Look, string> = { ink: 'Ink', paint: 'Watercolour', real: 'Real' };
const TOUCHES: readonly Touch[] = ['ripple', 'feed', 'call'];
const TOUCH_LABEL: Record<Touch, string> = { ripple: 'Ripple', feed: 'Feed', call: 'Call' };
const CAMERAS: readonly Camera[] = ['top', 'angle', 'orbit'];
const CAMERA_LABEL: Record<Camera, string> = { top: 'Top', angle: '2.5D', orbit: 'Orbit' };
const WATERS: readonly Water[] = ['pebble', 'sky', 'dark'];
const WATER_LABEL: Record<Water, string> = { pebble: 'Pebble', sky: 'Sky', dark: 'Dark' };
const WEATHERS: readonly Weather[] = ['dry', 'drizzle', 'rain', 'snow'];
const WEATHER_LABEL: Record<Weather, string> = { dry: 'Dry', drizzle: 'Drizzle', rain: 'Rain', snow: 'Snow' };
const MUSICS: readonly Music[] = ['off', 'still', 'flow'];
const MUSIC_LABEL: Record<Music, string> = { off: 'Off', still: 'Still', flow: 'Flow' };
const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const SEASON_LABEL: Record<Season, string> = {
  spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter',
};
const SEASON_GLYPH: Record<Season, string> = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };

declare const __KOI_ASSETS__: { readonly thumbs: Record<Season, string> };

function query(): URLSearchParams {
  try {
    return new URLSearchParams(globalThis.location?.search ?? '');
  } catch {
    return new URLSearchParams();
  }
}

function pick<T extends string>(list: readonly T[], value: string | null, fallback: T): T {
  return value && (list as readonly string[]).includes(value) ? value as T : fallback;
}

/** 改一个菜单项的可见值；模板里已有 .menu-value 就复用。 */
function setMenu(id: string, value: string): void {
  const button = document.getElementById(id);
  if (!button) return;
  let span = button.querySelector<HTMLElement>('.menu-value');
  if (!span) {
    span = document.createElement('span');
    span.className = 'menu-value';
    button.appendChild(span);
  }
  span.textContent = value;
  const label = button.dataset.label;
  if (label) button.setAttribute('aria-label', `${label} ${value}`);
}

function markBody(look: Look): void {
  if (!document.body) return;
  document.body.dataset.koiStyle = look;
}

function writePond(pond: PondSave): void {
  savePond(pond);
}

/**
 * 接线。
 *
 * @param handle 壳句柄
 */
export function attach(handle: SiteHandle): void {
  const Q = query();
  let pond = loadPond();
  let look = pick(LOOKS, Q.get('style'), 'ink');
  let touch = pick(TOUCHES, Q.get('mode'), 'ripple');
  let camera = pick(CAMERAS, Q.get('cam'), 'top');
  let water = pick(WATERS, Q.get('floor'), 'pebble');
  let weather: Weather = pick(WEATHERS, Q.get('rain'), pond.paper.weather as Weather);
  let music = pick(MUSICS, Q.get('music'), 'off');
  let season: Season = pick(SEASONS, Q.get('season'), pond.paper.season);
  let paperName = pond.paper.fishName || '小满';
  let room: 'paper' | 'garden' = pick(['paper', 'garden'] as const, Q.get('room'), pond.room);

  markBody(look);
  setMenu('menu-look', LOOK_LABEL[look]);
  setMenu('menu-touch', TOUCH_LABEL[touch]);
  setMenu('menu-camera', CAMERA_LABEL[camera]);
  setMenu('menu-water', WATER_LABEL[water]);
  setMenu('menu-weather', WEATHER_LABEL[weather]);
  setMenu('menu-music', MUSIC_LABEL[music]);
  setMenu('menu-season', SEASON_LABEL[season]);
  setMenu('menu-name', paperName);

  for (const [id, label] of [
    ['menu-look', 'Look'], ['menu-touch', 'Touch'], ['menu-camera', 'Camera'],
    ['menu-water', 'Water'], ['menu-weather', 'Weather'], ['menu-music', 'Music'],
    ['menu-season', 'Season'], ['menu-name', 'Named fish'],
  ] as const) {
    document.getElementById(id)?.setAttribute('data-label', label);
  }

  const cycle = <T extends string>(list: readonly T[], value: T): T =>
    list[(list.indexOf(value) + 1) % list.length] as T;

  // ── Paper: season / weather / named fish / snow layer / season thumbs ─────
  const paperSnow = document.getElementById('paper-snow');
  const seasonStrip = document.getElementById('paper-season');
  const nameTag = document.getElementById('paper-name');
  const nameSpan = nameTag?.querySelector('span') ?? null;

  const syncSeasonStrip = (): void => {
    if (!seasonStrip) return;
    seasonStrip.replaceChildren();
    for (const s of SEASONS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(s === season));
      b.setAttribute('aria-label', SEASON_LABEL[s]);
      const bg = document.createElement('div');
      bg.className = 'bg';
      try { bg.style.backgroundImage = `url("${__KOI_ASSETS__.thumbs[s]}")`; } catch { /* preview without assets */ }
      b.appendChild(bg);
      const label = document.createElement('span');
      label.textContent = SEASON_GLYPH[s];
      b.appendChild(label);
      b.addEventListener('click', () => {
        season = s;
        applyPaperSeason();
        syncSeasonStrip();
      });
      seasonStrip.appendChild(b);
    }
  };

  const syncSnow = (): void => {
    document.body.dataset.paperWeather = weather;
    if (!paperSnow) return;
    if (weather !== 'snow') { paperSnow.replaceChildren(); return; }
    if (paperSnow.childElementCount) return;
    for (let i = 0; i < 52; i += 1) {
      const flake = document.createElement('i');
      flake.style.setProperty('--x', `${Math.round(Math.random() * 100)}%`);
      flake.style.setProperty('--s', `${2 + Math.random() * 4}px`);
      flake.style.setProperty('--d', `${9 + Math.random() * 12}s`);
      flake.style.setProperty('--dl', `${-Math.random() * 18}s`);
      flake.style.setProperty('--drift', `${-4 + Math.random() * 9}vw`);
      flake.style.setProperty('--o', `${0.35 + Math.random() * 0.5}`);
      flake.style.left = `${Math.random() * 100}%`;
      paperSnow.appendChild(flake);
    }
  };

  const applyPaperSeason = (): void => {
    handle.stage.cue(`season:${season}`);
    pond.paper.season = season;
    writePond(pond);
    setMenu('menu-season', SEASON_LABEL[season]);
  };

  const applyPaperWeather = (): void => {
    handle.stage.cue(`rain:${weather === 'snow' ? 'dry' : weather}`);
    pond.paper.weather = weather as PaperWeather;
    writePond(pond);
    setMenu('menu-weather', WEATHER_LABEL[weather]);
    syncSnow();
  };

  applyPaperSeason();
  applyPaperWeather();
  syncSeasonStrip();

  const setPaperName = (name: string): void => {
    paperName = name;
    pond.paper.fishName = name;
    writePond(pond);
    setMenu('menu-name', name);
    if (nameSpan) nameSpan.textContent = name;
    if (nameTag) nameTag.setAttribute('aria-label', `${name}，点击改名`);
  };
  setPaperName(paperName);

  document.getElementById('menu-look')?.addEventListener('click', () => {
    look = cycle(LOOKS, look);
    markBody(look);
    setMenu('menu-look', LOOK_LABEL[look]);
    handle.stage.cue(`style:${look}`);
  });
  document.getElementById('menu-touch')?.addEventListener('click', () => {
    touch = cycle(TOUCHES, touch);
    setMenu('menu-touch', TOUCH_LABEL[touch]);
    handle.stage.cue(`mode:${touch}`);
  });
  document.getElementById('menu-camera')?.addEventListener('click', () => {
    camera = cycle(CAMERAS, camera);
    setMenu('menu-camera', CAMERA_LABEL[camera]);
    handle.stage.cue(`cam:${camera}`);
  });
  document.getElementById('menu-water')?.addEventListener('click', () => {
    water = cycle(WATERS, water);
    setMenu('menu-water', WATER_LABEL[water]);
    handle.stage.cue(`floor:${water}`);
  });
  document.getElementById('menu-weather')?.addEventListener('click', () => {
    weather = cycle(WEATHERS, weather);
    applyPaperWeather();
  });
  document.getElementById('menu-season')?.addEventListener('click', () => {
    season = cycle(SEASONS, season);
    applyPaperSeason();
    syncSeasonStrip();
  });
  document.getElementById('menu-music')?.addEventListener('click', () => {
    music = cycle(MUSICS, music);
    setMenu('menu-music', MUSIC_LABEL[music]);
    handle.stage.cue(`music:${music}`);
  });
  document.getElementById('menu-sound')?.addEventListener('click', () => {
    handle.stage.cue('sound:toggle');
  });

  // 零件是声音状态的唯一事实源：它 toggle 完会广播，菜单只负责显示。
  globalThis.addEventListener?.('koi:sound', (event: Event) => {
    const on = Boolean((event as CustomEvent<{ on: boolean }>).detail?.on);
    setMenu('menu-sound', on ? 'On' : 'Off');
  });
  globalThis.addEventListener?.('koi:music', (event: Event) => {
    const mode = (event as CustomEvent<{ mode: Music }>).detail?.mode;
    if (mode && (MUSICS as readonly string[]).includes(mode)) {
      music = mode;
      setMenu('menu-music', MUSIC_LABEL[mode]);
    }
  });

  // ── Room switch: one HTML, two canvases, one active renderer ─────────────
  const gardenCanvas = document.getElementById('garden') as HTMLCanvasElement | null;
  const gardenShell = document.getElementById('garden-shell') as HTMLElement | null;
  const roomSwitch = document.getElementById('room-switch');
  let garden: Garden | null = null;
  let entering = false;
  let keepShown = false;

  const syncRoomButtons = (): void => {
    if (!roomSwitch) return;
    roomSwitch.replaceChildren();
    for (const [id, label] of [['paper', 'Paper'], ['garden', 'Garden']] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-pressed', String(room === id));
      b.addEventListener('click', () => { void setRoom(id); });
      roomSwitch.appendChild(b);
    }
  };

  const setRoom = async (next: 'paper' | 'garden'): Promise<void> => {
    if (next === room && !entering) return;
    if (entering) return;
    room = next;
    pond.room = next;
    writePond(pond);
    syncRoomButtons();
    document.body.dataset.room = next;

    if (next === 'garden') {
      if (!gardenCanvas || !gardenShell) return;
      handle.stage.stop();
      gardenShell.hidden = false;
      const keepBtn = document.getElementById('keep');
      if (keepBtn) keepBtn.hidden = true;
      entering = true;
      try {
        if (!garden) garden = new Garden(gardenCanvas, gardenShell, pond);
        await garden.resume();
      } catch (error) {
        console.error('[koi] garden failed', error);
        gardenShell.hidden = true;
        handle.stage.start();
        room = 'paper';
        pond.room = 'paper';
        writePond(pond);
        document.body.dataset.room = 'paper';
        syncRoomButtons();
      } finally {
        entering = false;
        if (room === 'garden') gardenShell.hidden = false;
      }
    } else {
      garden?.pause();
      if (gardenShell) gardenShell.hidden = true;
      document.body.dataset.room = 'paper';
      handle.stage.start();
      handle.stage.setRenderScale(1);
      handle.stage.setAutoScale(false);
      handle.stage.resize(innerWidth, innerHeight, devicePixelRatio || 1);
      // Keep Paper at its native ink quality after a room switch. Re-enabling
      // auto-scale here would let the stopped-room clock spike drop it to 0.55.
      window.setTimeout(() => {
        handle.stage.setRenderScale(1);
        handle.stage.setAutoScale(false);
        handle.stage.resize(innerWidth, innerHeight, devicePixelRatio || 1);
      }, 700);
      const keepBtn = document.getElementById('keep');
      if (keepBtn && keepShown) keepBtn.hidden = false;
    }
  };

  const openName = (): void => {
    if (!garden && gardenCanvas && gardenShell) garden = new Garden(gardenCanvas, gardenShell, pond);
    void garden?.promptName(paperName, (name) => setPaperName(name));
  };
  nameTag?.addEventListener('click', openName);
  document.getElementById('menu-name')?.addEventListener('click', openName);

  syncRoomButtons();
  const initialRoom = room;
  room = 'paper';
  document.body.dataset.room = 'paper';
  applyPaperSeason();
  applyPaperWeather();
  if (initialRoom === 'garden') void setRoom('garden');

  // The named koi in the ink pond: a small printed nameplate that follows a
  // slow ellipse in the water. It is deliberately a label, not a second fish
  // renderer — the ink pond keeps its own 11 fish and its own GL context.
  let tagT = 0;
  handle.onFrame(() => {
    tagT += 1 / 60;
    if (!nameTag) return;
    const x = 50 + Math.sin(tagT * 0.16 + 1.3) * 15;
    const y = 62 + Math.sin(tagT * 0.095) * 5.5;
    nameTag.style.left = `${x.toFixed(2)}%`;
    nameTag.style.top = `${y.toFixed(2)}%`;
  });

  // Another room saved: keep the Paper menu values in sync without stealing
  // the Garden's in-memory fish list (Garden reads the pond on init).
  globalThis.addEventListener?.(POND_EVENT, (event: Event) => {
    const next = (event as CustomEvent<PondSave>).detail;
    if (!next || next === pond) return;
    pond = next;
    if (document.body.dataset.room === 'paper' && next.paper.season !== season) {
      season = next.paper.season;
      applyPaperSeason();
      syncSeasonStrip();
    }
    if (next.paper.weather !== weather) {
      weather = next.paper.weather as Weather;
      applyPaperWeather();
    }
    if (next.paper.fishName && next.paper.fishName !== paperName) {
      paperName = next.paper.fishName;
      if (nameSpan) nameSpan.textContent = paperName;
      setMenu('menu-name', paperName);
    }
  });

  // ── 带走物：停留 40s 后才出现，保存的是**当前这一帧** ──
  const keep = document.getElementById('keep');
  const canvas = document.getElementById('stage') as HTMLCanvasElement | null;
  let keepTimer = 0;
  handle.onFrame((t) => {
    if (keepShown || !keep || t < KEEP_SECONDS) return;
    keepShown = true;
    keep.hidden = false;
  });
  keep?.addEventListener('click', () => {
    if (!canvas) return;
    const previousScale = handle.stage.stats.renderScale;
    keep.textContent = COPY.koiPond.saveNote;
    window.clearTimeout(keepTimer);
    handle.stage.setRenderScale(1);
    requestAnimationFrame(() => {
      let url = '';
      try {
        url = canvas.toDataURL('image/png');
      } catch {
        handle.stage.setRenderScale(previousScale);
        return;
      }
      const a = document.createElement('a');
      a.href = url;
      const stamp = new Date().toISOString().slice(0, 10);
      a.download = `emopulse-koi-${season}-${stamp}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      handle.stage.setRenderScale(previousScale);
      pond.album.keeps += 1;
      writePond(pond);
      keepTimer = window.setTimeout(() => {
        keep.textContent = COPY.koiPond.keepLabel;
      }, 1800);
    });
  });
}
