// Shared pond state for the two rooms in one HTML file.
//
// Paper and Garden are not two products with two saves: they are two views of
// one pond. The only persisted key is `koi-pond-v1`. The old MoYu key
// `bichi-pond-v1` is imported once, so a person who already kept koi in MoYu
// does not lose the pond when opening Garden.

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type GardenWeather = 'sunny' | 'cloudy' | 'rain' | 'snow';
export type PaperWeather = 'dry' | 'drizzle' | 'rain' | 'snow';
export type Room = 'paper' | 'garden';

export interface GardenFishSave {
  id?: string;
  name: string;
  palette?: number;
  temper?: string;
  size?: number;
  baseSize?: number;
  growthBase?: number;
  born?: number | null;
  lastMeal?: number | null;
  friend?: string | null;
  seed?: number;
  eaten?: number;
  marks?: Array<{ x: number; y: number; r: number; color: string }>;
}

export interface PondSave {
  version: 1;
  updatedAt: number;
  room: Room;
  paper: {
    season: Season;
    weather: PaperWeather;
    /** The one koi in the ink pond that carries a name. */
    fishName: string;
    fishPalette: number;
    fishSeed: number;
  };
  garden: {
    season: Season;
    weather: GardenWeather;
    night: boolean;
    names: boolean;
    turtles: boolean;
    crabs: boolean;
    butterflies: boolean;
    sound: boolean;
    fish: GardenFishSave[];
  };
  album: {
    firsts: Record<string, string>;
    casts: number;
    keeps: number;
    releases: number;
    releasedFish: number;
    lastCastAt: number;
  };
}

export const POND_KEY = 'koi-pond-v1';
export const POND_EVENT = 'koi:save';

const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const GARDEN_WEATHER: readonly GardenWeather[] = ['sunny', 'cloudy', 'rain', 'snow'];
const PAPER_WEATHER: readonly PaperWeather[] = ['dry', 'drizzle', 'rain', 'snow'];

export function defaultPond(): PondSave {
  return {
    version: 1,
    updatedAt: Date.now(),
    room: 'paper',
    paper: {
      season: 'spring',
      weather: 'dry',
      fishName: '小满',
      fishPalette: 0,
      fishSeed: 1087,
    },
    garden: {
      season: 'spring',
      weather: 'sunny',
      night: false,
      names: false,
      turtles: true,
      crabs: true,
      butterflies: true,
      sound: false,
      fish: [],
    },
    album: {
      firsts: {},
      casts: 0,
      keeps: 0,
      releases: 0,
      releasedFish: 0,
      lastCastAt: 0,
    },
  };
}

function seasonOf(value: unknown, fallback: Season): Season {
  return typeof value === 'string' && (SEASONS as readonly string[]).includes(value) ? value as Season : fallback;
}

function gardenWeatherOf(value: unknown, fallback: GardenWeather): GardenWeather {
  return typeof value === 'string' && (GARDEN_WEATHER as readonly string[]).includes(value)
    ? value as GardenWeather
    : fallback;
}

function paperWeatherOf(value: unknown, fallback: PaperWeather): PaperWeather {
  return typeof value === 'string' && (PAPER_WEATHER as readonly string[]).includes(value)
    ? value as PaperWeather
    : fallback;
}

function boolOf(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function nameOf(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 12) : fallback;
}

/** Coerce anything (old MoYu save, damaged JSON, imported file) into the current shape. */
export function normalizePond(raw: any): PondSave {
  const base = defaultPond();
  if (!raw || typeof raw !== 'object') return base;
  const source = raw as Record<string, any>;
  const paper = source.paper && typeof source.paper === 'object' ? source.paper : {};
  const garden = source.garden && typeof source.garden === 'object' ? source.garden : {};
  const album = source.album && typeof source.album === 'object' ? source.album : {};
  const migratedFish = Array.isArray(garden.fish)
    ? garden.fish
    : Array.isArray(source.fish)
      ? source.fish
      : [];
  const migratedSettings = garden.settings && typeof garden.settings === 'object'
    ? garden.settings
    : source.settings && typeof source.settings === 'object'
      ? source.settings
      : {};

  return {
    version: 1,
    updatedAt: Number.isFinite(source.updatedAt) ? source.updatedAt : Date.now(),
    room: source.room === 'garden' ? 'garden' : 'paper',
    paper: {
      season: seasonOf(paper.season, base.paper.season),
      weather: paperWeatherOf(paper.weather, base.paper.weather),
      fishName: nameOf(paper.fishName, base.paper.fishName),
      fishPalette: Number.isInteger(paper.fishPalette) ? Math.max(0, Math.min(6, paper.fishPalette)) : base.paper.fishPalette,
      fishSeed: Number.isFinite(paper.fishSeed) ? Math.floor(paper.fishSeed) : base.paper.fishSeed,
    },
    garden: {
      season: seasonOf(garden.season ?? migratedSettings.season, base.garden.season),
      weather: gardenWeatherOf(garden.weather ?? migratedSettings.weather, base.garden.weather),
      night: boolOf(garden.night ?? migratedSettings.night, base.garden.night),
      names: boolOf(garden.names ?? migratedSettings.names, base.garden.names),
      turtles: boolOf(garden.turtles ?? migratedSettings.turtles, base.garden.turtles),
      crabs: boolOf(garden.crabs ?? migratedSettings.crabs, base.garden.crabs),
      butterflies: boolOf(garden.butterflies ?? migratedSettings.butterflies, base.garden.butterflies),
      sound: boolOf(garden.sound ?? migratedSettings.soundOn, base.garden.sound),
      fish: migratedFish.filter((fish: any) => fish && typeof fish.name === 'string').slice(0, 60),
    },
    album: {
      firsts: album.firsts && typeof album.firsts === 'object' ? { ...album.firsts } : {},
      casts: Number.isFinite(album.casts) ? Math.max(0, Math.floor(album.casts)) : 0,
      keeps: Number.isFinite(album.keeps) ? Math.max(0, Math.floor(album.keeps)) : 0,
      releases: Number.isFinite(album.releases) ? Math.max(0, Math.floor(album.releases)) : 0,
      releasedFish: Number.isFinite(album.releasedFish) ? Math.max(0, Math.floor(album.releasedFish)) : 0,
      lastCastAt: Number.isFinite(album.lastCastAt) ? album.lastCastAt : 0,
    },
  } as PondSave;
}

/** Read the pond, preferring the shared key and migrating MoYu's old save once. */
export function loadPond(): PondSave {
  let raw: any = null;
  let migrated = false;
  try {
    const own = localStorage.getItem(POND_KEY);
    if (own) raw = JSON.parse(own);
    else {
      const old = localStorage.getItem('bichi-pond-v1')
        ?? localStorage.getItem('xitan-pond-v1')
        ?? localStorage.getItem('bitan-pond-v1');
      if (old) {
        raw = JSON.parse(old);
        migrated = true;
      }
    }
  } catch { /* localStorage can be unavailable in a locked-down WebView */ }
  const pond = normalizePond(raw);
  if (migrated) pond.album.firsts.migrated = `${new Date().toISOString()}|从 MoYu 的旧池塘搬过来`;
  if (!pond.album.firsts.visit) pond.album.firsts.visit = `${new Date().toISOString()}|第一次推门`;
  else if (!String(pond.album.firsts.visit).includes('|')) pond.album.firsts.visit = `${pond.album.firsts.visit}|第一次推门`;
  if (migrated) savePond(pond);
  return pond;
}

/** Write the pond and notify the other room in the same HTML. */
export function savePond(next: PondSave): PondSave {
  next.version = 1;
  next.updatedAt = Date.now();
  try { localStorage.setItem(POND_KEY, JSON.stringify(next)); } catch { /* keep the in-memory pond alive */ }
  try {
    globalThis.dispatchEvent?.(new CustomEvent(POND_EVENT, { detail: next }));
  } catch { /* non-browser host */ }
  return next;
}

/** Functional update; returns the written snapshot. */
export function mutatePond(fn: (pond: PondSave) => void): PondSave {
  const pond = loadPond();
  fn(pond);
  return savePond(pond);
}

/** Record a "first" without overwriting an earlier date. */
export function recordFirst(pond: PondSave, key: string, note: string, at = new Date()): boolean {
  if (pond.album.firsts[key]) return false;
  pond.album.firsts[key] = `${at.toISOString()}|${note}`;
  return true;
}

/** A stable, human-readable JSON export. */
export function exportPondFile(): { name: string; text: string } {
  const pond = loadPond();
  const stamp = new Date().toISOString().slice(0, 10);
  return { name: `koi-pond-${stamp}.json`, text: `${JSON.stringify(pond, null, 2)}\n` };
}

/** Import a pond.json. Returns an error string instead of replacing a good pond with bad data. */
export function importPondText(text: string): { ok: true; pond: PondSave } | { ok: false; error: string } {
  let raw: any;
  try { raw = JSON.parse(text); } catch { return { ok: false, error: 'JSON 格式无法解析' }; }
  if (!raw || typeof raw !== 'object') return { ok: false, error: '文件不是 pond.json 对象' };
  const fish = Array.isArray(raw.fish) ? raw.fish : raw.garden?.fish;
  if (Array.isArray(fish) && fish.some((f: any) => !f || typeof f.name !== 'string')) {
    return { ok: false, error: '鱼记录缺少名字' };
  }
  const pond = normalizePond(raw);
  recordFirst(pond, 'import', '从 pond.json 回来');
  savePond(pond);
  return { ok: true, pond };
}
