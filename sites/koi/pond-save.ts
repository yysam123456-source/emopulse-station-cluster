// Shared pond state for the two rooms in one HTML file.
//
// Paper and Garden are not two products with two saves: they are two views of
// one pond. The only persisted key is `koi-pond-v1` (the key keeps its old name so
// an existing pond is found). The old MoYu keys `bichi-pond-v1` and friends are
// imported once, so a person who already kept koi in MoYu does not lose the pond.
//
// Save format v2 (docs/KOI-ADJUST-SYSTEM-DESIGN.md section 5):
//   PondSave { version: 2, season, paper { weather, fishName, fishPalette, fishSeed },
//              garden { weather, night, names, turtles, crabs, butterflies, sound, fish[] },
//              album  { firsts: Record<key, ISO>, casts, keeps, releases, releasedFish,
//                       lastCastAt, drawings: string[], stats: Record<string, number> } }
//   GardenFishSave gains art?, genome?, parents?, generation?, album?.
// `season` is shared by both rooms (v1 had paper.season and garden.season; v1 and older
// saves take it from paper.season). `firsts` values are ISO timestamps only: the v1
// `ISO|note` form is migrated by dropping the note, the note text now comes from copy keys.

import { COPY } from '../../shared/sites/copy.mjs';
import { normalizeArt, type Art } from './ink-fish';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type GardenWeather = 'sunny' | 'cloudy' | 'rain' | 'snow';
export type PaperWeather = 'dry' | 'drizzle' | 'rain' | 'snow';
export type Room = 'paper' | 'garden';

/** Body of a garden fish: bred koi or hand-drawn. `palette`/`ink` are optional placeholders for the lineage work. */
export interface FishGenome {
  body: 'drawn' | 'koi';
  palette?: number;
  ink?: string;
}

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
  /** Hand-drawn strokes; absent for a bred koi. Dropped (fish kept) when it fails normalizeArt(). */
  art?: Art;
  genome?: FishGenome;
  parents?: [string, string] | null;
  generation?: number;
  /** True while the drawn fish is back on its paper page and not swimming in the pond. */
  album?: boolean;
}

/** Firsts that this format defines. Older saves may carry other keys (season names, firstCast, ...); they are kept. */
export const FIRSTS_KEYS = ['visit', 'import', 'drawn', 'drawnSwim', 'migrated'] as const;
export type FirstKey = (typeof FIRSTS_KEYS)[number];

export interface PondSave {
  version: 2;
  updatedAt: number;
  room: Room;
  /** Shared by Paper and Garden. */
  season: Season;
  paper: {
    weather: PaperWeather;
    /** The one koi in the ink pond that carries a name. */
    fishName: string;
    fishPalette: number;
    fishSeed: number;
    /**
     * 手绘的鱼，只活在 Paper 这一池。程序化那十几尾仍由 `fishSeed` 决定，不在这里；
     * 这里只有用户按 Draw 画出来、并且选择留在这张纸上的鱼。
     * Garden 的鱼在 `garden.fish`，两边互不串门（2026-12-02 从「画完全飞进 Garden」改过来）。
     */
    fish: GardenFishSave[];
  };
  garden: {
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
    /** key -> ISO timestamp. */
    firsts: Record<string, string>;
    casts: number;
    keeps: number;
    releases: number;
    releasedFish: number;
    lastCastAt: number;
    /** ids of drawn fish that are back on their paper page (a redundant index over garden.fish[].album). */
    drawings: string[];
    stats: Record<string, number>;
  };
}

export const POND_KEY = 'koi-pond-v1';
export const POND_EVENT = 'koi:save';
export const POND_VERSION = 2;

const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const GARDEN_WEATHER: readonly GardenWeather[] = ['sunny', 'cloudy', 'rain', 'snow'];
const PAPER_WEATHER: readonly PaperWeather[] = ['dry', 'drizzle', 'rain', 'snow'];

export { normalizeArt };

export function defaultPond(): PondSave {
  return {
    version: POND_VERSION,
    updatedAt: Date.now(),
    room: 'paper',
    season: 'spring',
    paper: {
      weather: 'dry',
      fishName: COPY.koi.terms.fishNameDefault,
      fishPalette: 0,
      fishSeed: 1087,
      fish: [],
    },
    garden: {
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
      drawings: [],
      stats: {},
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

function countOf(value: unknown): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value as number)) : 0;
}

/** `2026-12-01T...|note` (v1) or a bare ISO timestamp -> ISO timestamp; anything else is dropped. */
function isoDateOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const head = value.split('|')[0].trim();
  if (!/^\d{4}-\d{2}-\d{2}T/.test(head) || !Number.isFinite(Date.parse(head))) return null;
  return new Date(head).toISOString();
}

function firstsOf(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const iso = isoDateOf(raw);
    if (iso) out[key] = iso;
  }
  return out;
}

function statsOf(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof raw === 'number' && Number.isFinite(raw)) out[key] = raw;
  }
  return out;
}

function stringsOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((v): v is string => typeof v === 'string' && v.length > 0))];
}

/**
 * Keep a fish record as it is (so every field the simulation knows about survives) and only
 * vet the v2 fields. A damaged `art` is dropped while the fish stays, as a bred koi.
 */
function fishOf(raw: unknown): GardenFishSave | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const fish = raw as Record<string, unknown>;
  if (typeof fish.name !== 'string') return null;
  const out = { ...(fish as Record<string, unknown>) } as unknown as GardenFishSave;
  // A fish without a usable art swims as a bred koi, whatever its genome claims.
  let drawn = false;
  if (fish.art !== undefined) {
    const art = normalizeArt(fish.art);
    if (art) { out.art = art; drawn = true; }
    else delete out.art;
  }
  const genome = fish.genome as Partial<FishGenome> | undefined;
  if (genome && typeof genome === 'object' && (genome.body === 'drawn' || genome.body === 'koi')) {
    out.genome = {
      body: drawn ? genome.body : 'koi',
      ...(Number.isInteger(genome.palette) ? { palette: genome.palette } : {}),
      ...(typeof genome.ink === 'string' ? { ink: genome.ink } : {}),
    };
  } else delete out.genome;
  const parents = fish.parents;
  if (Array.isArray(parents) && parents.length === 2 && parents.every((id) => typeof id === 'string')) {
    out.parents = [parents[0], parents[1]];
  } else if (parents === null) out.parents = null;
  else delete out.parents;
  const generation = fish.generation;
  if (typeof generation === 'number' && Number.isInteger(generation) && generation >= 0) out.generation = generation;
  else delete out.generation;
  if (typeof fish.album === 'boolean') out.album = fish.album;
  else delete out.album;
  return out;
}

/** Coerce anything (v1 save, old MoYu save, damaged JSON, imported file) into the v2 shape. */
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

  const fish: GardenFishSave[] = [];
  for (const item of migratedFish) {
    if (fish.length >= 60) break;
    const next = fishOf(item);
    if (next) fish.push(next);
  }

  // Paper 自己的手绘鱼。2026-12-02 之前的存档没有这个字段，一律读成空池。
  const paperFish: GardenFishSave[] = [];
  if (Array.isArray(paper.fish)) {
    for (const item of paper.fish) {
      if (paperFish.length >= 60) break;
      const next = fishOf(item);
      if (next) paperFish.push(next);
    }
  }

  return {
    version: POND_VERSION,
    updatedAt: Number.isFinite(source.updatedAt) ? source.updatedAt : Date.now(),
    room: source.room === 'garden' ? 'garden' : 'paper',
    // v1 keeps the season in paper.season; a pre-v1 MoYu save only has settings.season.
    season: seasonOf(source.season ?? paper.season ?? migratedSettings.season, base.season),
    paper: {
      weather: paperWeatherOf(paper.weather, base.paper.weather),
      fishName: nameOf(paper.fishName, base.paper.fishName),
      fishPalette: Number.isInteger(paper.fishPalette) ? Math.max(0, Math.min(6, paper.fishPalette)) : base.paper.fishPalette,
      fishSeed: Number.isFinite(paper.fishSeed) ? Math.floor(paper.fishSeed) : base.paper.fishSeed,
      fish: paperFish,
    },
    garden: {
      weather: gardenWeatherOf(garden.weather ?? migratedSettings.weather, base.garden.weather),
      night: boolOf(garden.night ?? migratedSettings.night, base.garden.night),
      names: boolOf(garden.names ?? migratedSettings.names, base.garden.names),
      turtles: boolOf(garden.turtles ?? migratedSettings.turtles, base.garden.turtles),
      crabs: boolOf(garden.crabs ?? migratedSettings.crabs, base.garden.crabs),
      butterflies: boolOf(garden.butterflies ?? migratedSettings.butterflies, base.garden.butterflies),
      sound: boolOf(garden.sound ?? migratedSettings.soundOn, base.garden.sound),
      fish,
    },
    album: {
      firsts: firstsOf(album.firsts),
      casts: countOf(album.casts),
      keeps: countOf(album.keeps),
      releases: countOf(album.releases),
      releasedFish: countOf(album.releasedFish),
      lastCastAt: Number.isFinite(album.lastCastAt) ? album.lastCastAt : 0,
      drawings: stringsOf(album.drawings),
      stats: statsOf(album.stats),
    },
  };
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
  const now = new Date().toISOString();
  if (migrated && !pond.album.firsts.migrated) pond.album.firsts.migrated = now;
  if (!pond.album.firsts.visit) pond.album.firsts.visit = now;
  if (migrated) savePond(pond);
  return pond;
}

/** Write the pond and notify the other room in the same HTML. */
export function savePond(next: PondSave): PondSave {
  next.version = POND_VERSION;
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

/** Record a "first" without overwriting an earlier date. The wording lives in the `firsts.<key>` copy key. */
export function recordFirst(pond: PondSave, key: string, at = new Date()): boolean {
  if (pond.album.firsts[key]) return false;
  pond.album.firsts[key] = at.toISOString();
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
  try { raw = JSON.parse(text); } catch { return { ok: false, error: COPY.koi.album.import.badJson }; }
  if (!raw || typeof raw !== 'object') return { ok: false, error: COPY.koi.album.import.notPond };
  // 两个池子的鱼都验一遍；旧导出（顶层 fish）也要认。
  const pools = [
    Array.isArray(raw.fish) ? raw.fish : null,
    Array.isArray(raw.garden?.fish) ? raw.garden.fish : null,
    Array.isArray(raw.paper?.fish) ? raw.paper.fish : null,
  ].filter((list): list is any[] => Array.isArray(list));
  for (const list of pools) {
    if (list.some((f: any) => !f || typeof f.name !== 'string')) {
      return { ok: false, error: COPY.koi.album.import.noName };
    }
  }
  const pond = normalizePond(raw);
  recordFirst(pond, 'import');
  savePond(pond);
  return { ok: true, pond };
}
