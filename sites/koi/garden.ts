// Garden room: the MoYu pond drawn as the `host` form of the koi-pond part (docs/KOI-ADJUST-SYSTEM-DESIGN.md 2.1).
//
// What changed from the standalone Garden:
//   · one WebGL2 context: the renderer is created with `env.gl` (the part's three context); this file never calls
//     getContext, never sizes the canvas, never loses the context;
//   · one clock: `render(t, dt, frame)` is the only heartbeat (no requestAnimationFrame, no performance.now for
//     timing); the simulation, One Cast and every throttle accumulate `dt`;
//   · one pond: `pond.season` is shared with Paper; the weather word is shared through the part's `weather:` cue;
//   · one wording source: every visible string is `COPY.koi.*` (static gate: tests/koi-copy.mjs, runtime gate:
//     tests/koi-runtime-copy.mjs). The vendored modules still carry Chinese names (core.js createFish, scene.js
//     moonPhase, PALETTES[].name); none of them reach the DOM.
//
// The vendored modules are IIFEs that publish `window.PondCore/Art/GL/Scene/Audio`; MoYu's app.js is not shipped.
import '../../shared/parts-library/moyu/core.js';
import '../../shared/parts-library/moyu/art.js';
import '../../shared/parts-library/moyu/gl.js';
import '../../shared/parts-library/moyu/scene.js';
import '../../shared/parts-library/moyu/audio.js';

import { COPY, fmt } from '../../shared/sites/copy.mjs';
import type { Lod } from '../../shared/stage/contract';
import type { KoiHost, KoiHostEnv } from '../../shared/parts/koi-pond/index';
import {
  exportPondFile, importPondText, recordFirst, savePond,
  type GardenFishSave, type GardenWeather, type PondSave, type Season,
} from './pond-save';
import { FISH, artHash, rasterize } from './ink-fish';

declare const __KOI_ASSETS__: {
  readonly web: Record<Season, string>;
  readonly thumbs: Record<Season, string>;
  readonly sprites: { readonly lotus: string; readonly flora: string; readonly floraJson: any };
  readonly audio: Record<string, string>;
};

type CastState = 'idle' | 'cast' | 'wait' | 'bite' | 'reel' | 'caught';
type WeatherWord = 'dry' | 'drizzle' | 'rain' | 'snow' | 'sunny' | 'cloudy';

const P: any = (globalThis as any).PondCore;
const ART: any = (globalThis as any).PondArt;
const GL: any = (globalThis as any).PondGL;
const SCENE: any = (globalThis as any).PondScene;
const AUDIO: any = (globalThis as any).PondAudio;

const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const GARDEN_WEATHER: readonly GardenWeather[] = ['sunny', 'cloudy', 'rain', 'snow'];
const MOON_KEYS = ['new', 'waxingCrescent', 'firstQuarter', 'waxingGibbous', 'full', 'waningGibbous', 'lastQuarter', 'waningCrescent'] as const;
const FISH_NAMES: readonly string[] = Object.values(COPY.koi.terms.fishNames);
const POND_CAP = 60;
const HOLD_TO_CAST = 0.35;
const CAST_FLIGHT = 0.68;
const BITE_MIN = 3.2;
const BITE_SPREAD = 5;
const REEL_RATE = 0.45;

function gardenWeatherOf(word: string): GardenWeather {
  if ((GARDEN_WEATHER as readonly string[]).includes(word)) return word as GardenWeather;
  return word === 'dry' ? 'sunny' : word === 'drizzle' ? 'rain' : 'sunny';
}

function seasonOf(value: unknown, fallback: Season): Season {
  return typeof value === 'string' && (SEASONS as readonly string[]).includes(value) ? value as Season : fallback;
}

function paletteLabel(f: any): string {
  const kind = P.PALETTES?.[f?.palette]?.kind as string | undefined;
  return (kind && (COPY.koi.terms.palette as Record<string, string>)[kind]) || COPY.koi.terms.palette.koi;
}

function temperLabel(f: any): string {
  return (COPY.koi.garden.temper as Record<string, string>)[String(f?.temper)] || COPY.koi.garden.temper.easy;
}

function moonLabel(): string {
  const moon = SCENE.moonPhase(new Date());
  const key = MOON_KEYS[Math.round(moon.age / 29.530588853 * 8) % 8];
  return (COPY.koi.terms.moon as Record<string, string>)[key] || COPY.koi.terms.moon.full;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function randomName(): string {
  return FISH_NAMES[Math.floor(Math.random() * FISH_NAMES.length)] || COPY.koi.terms.fishNameDefault;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function icon(name: string): SVGSVGElement {
  const paths: Record<string, string> = {
    feed: 'M5 13c0 5 3 8 7 8s7-3 7-8H5Z M3 13h18 M9 3v2 M15 5v2 M12 8v1',
    cast: 'M4 20 18 4 M14 4h4v4 M7 15c-2 2-3 4-3 6',
    fish: 'M3 12c4-7 11-8 16-3l3-4v14l-3-4C14 20 7 19 3 12Z M8 11h.01',
    album: 'M4 5h16v14H4z M8 5V3h8v2 M8 10h8 M8 14h6',
    season: 'M12 3v18 M3 12h18 M5.6 5.6l12.8 12.8 M18.4 5.6 5.6 18.4',
    weather: 'M7 18a5 5 0 1 1 1-10 6 6 0 0 1 11 3 3.5 3.5 0 0 1 0 7H7Z',
    sound: 'M11 4 5 9H2v6h3l6 5V4Z M15 8a6 6 0 0 1 0 8 M18 5a10 10 0 0 1 0 14',
    soundOff: 'M11 4 5 9H2v6h3l6 5V4Z M16 9l6 6 M22 9l-6 6',
    night: 'M20 14a8.5 8.5 0 1 1-10-11 7 7 0 0 0 10 11Z',
    import: 'M12 3v12 M7 10l5 5 5-5 M4 21h16',
    export: 'M12 21V9 M7 14l5-5 5 5 M4 3h16',
    // 毛笔：一支斜笔加一笔落下的墨点，跟 Paper 的 #draw-fish 同一个动作。
    draw: 'M5 19c2 0 3-1 4-3l7-7 2 2-7 7c-1 2-2 3-4 3H5Z M15 3l2-1 5 5-1 2-2 1-4-4V3Z',
  };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', paths[name] || paths.fish);
  svg.appendChild(p);
  return svg;
}

function button(label: string, iconName?: string, cls = 'g-pill'): HTMLButtonElement {
  const b = el('button', cls);
  b.type = 'button';
  if (iconName) b.appendChild(icon(iconName));
  b.appendChild(el('span', undefined, label));
  return b;
}

function openDialog(dialog: HTMLDialogElement): void {
  if (typeof dialog.showModal === 'function') {
    try { if (!dialog.open) dialog.showModal(); return; } catch { /* CEF sometimes refuses */ }
  }
  dialog.setAttribute('open', '');
}

/** What the site layer provides: cues for the part and a say in shared state. */
export interface GardenHooks {
  cue(verb: string): void;
  /** The host changed the shared season / weather; the site writes body.dataset and the pond. */
  seasonChanged(season: Season): void;
  weatherChanged(word: GardenWeather): void;
  /** The pond could not start; the site goes back to Paper. */
  failed(message: string): void;
  /** 打开的鱼稿间：站点层持有 DrawDialog 与它的存盘，所以由站点决定往哪一池落。 */
  draw?(): void;
}

interface Cast {
  state: CastState;
  rod: { x: number; y: number };
  target: { x: number; y: number };
  bob: { x: number; y: number };
  t: number;
  waitT: number;
  biteAt: number;
  progress: number;
  dropT: number;
  fish: any | null;
}

/** Per-spine relighting for a drawn koi: body half-width / strip half-height, i.e. ribbons over BODY.half. */
function drawnLight(f: any): any {
  const widths = new Float32Array(FISH.segments + 1);
  const ribbon: number[] = Array.isArray(f.art?.ribbon) && f.art.ribbon.length ? f.art.ribbon : [];
  for (let i = 0; i <= FISH.segments; i += 1) {
    const v = ribbon[Math.min(ribbon.length - 1, i)];
    widths[i] = ribbon.length && Number.isFinite(v) ? Math.min(1, Math.max(0, v / FISH.half)) : 0;
  }
  return { seed: f.seed, palette: f.palette, widths, metal: 0, gloss: 0.2 };
}

/**
 * The pond room as a koi-pond host. One instance per page; built on the first `room:garden`, kept when going back to Paper.
 */
export class GardenHost implements KoiHost {
  readonly pond: PondSave;
  private readonly env: KoiHostEnv;
  private readonly hooks: GardenHooks;
  private readonly assets = __KOI_ASSETS__;
  private readonly root: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly panelBody: HTMLElement;
  private readonly panelTitle: HTMLElement;
  private readonly panelKicker: HTMLElement;
  private readonly dock: HTMLElement;
  private readonly status: HTMLElement;
  private readonly castHud: HTMLElement;
  private readonly castLayer: SVGElement;
  private readonly castPath: SVGPathElement;
  private readonly castBobber: SVGGElement;

  private sim: any = null;
  private scene: any = null;
  private renderer: any = null;
  private sprites: any = null;
  private audio: any = null;
  private spriteCache = new Map<string, HTMLCanvasElement>();
  private backgroundCache = new Map<Season, Promise<{ image: HTMLImageElement; mask: HTMLCanvasElement }>>();
  private currentSeason: Season | null = null;
  private settings: any;
  private lod: Lod = 'high';
  private w = 1;
  private h = 1;
  private dpr = 1;
  private ready = false;
  private initStarted = false;
  private disposed = false;
  private active = true;
  private frameIndex = 0;
  private time = 0;
  private namesT = 0;
  private saveT = 0;
  private toastTimer = 0;
  private panelMode = '';
  private cast: Cast | null = null;
  private caught: any = null;
  private press: { x: number; y: number; t: number } | null = null;
  private pointerDown = false;
  private hudHold = false;
  private pulse = 0;
  private pendingDown: { x: number; y: number } | null = null;
  private labels: HTMLElement | null = null;
  private readonly cleanups: Array<() => void> = [];

  constructor(env: KoiHostEnv, pond: PondSave, hooks: GardenHooks) {
    this.env = env;
    this.pond = pond;
    this.hooks = hooks;
    this.root = document.getElementById('garden-shell') as HTMLElement;
    this.panel = document.getElementById('garden-panel') as HTMLElement;
    this.panelBody = document.getElementById('garden-panel-body') as HTMLElement;
    this.panelTitle = document.getElementById('garden-panel-title') as HTMLElement;
    this.panelKicker = document.getElementById('garden-panel-k') as HTMLElement;
    this.dock = document.getElementById('garden-dock') as HTMLElement;
    this.status = document.getElementById('garden-status') as HTMLElement;
    this.castHud = document.getElementById('cast-hud') as HTMLElement;
    this.castLayer = document.getElementById('cast-layer') as unknown as SVGElement;
    this.castPath = document.getElementById('cast-line') as unknown as SVGPathElement;
    this.castBobber = document.getElementById('cast-bobber') as unknown as SVGGElement;
    this.settings = this.settingsFromPond();
    this.buildStaticUi();
    this.setCastState('idle');
    void this.init();
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  get isReady(): boolean {
    return this.ready;
  }

  // ── KoiHost ──────────────────────────────────────────────────────────────

  render(t: number, dt: number, frame: any): void {
    if (this.disposed || !this.active) return;
    this.w = Math.max(1, this.w);
    this.h = Math.max(1, this.h);
    // Pointer edges come from the world frame: a press on the water starts a cast once it is held, a tap feeds.
    const down = Boolean(frame?.pointer?.down);
    const px = (frame?.pointer?.x ?? 0.5) * this.w;
    const py = (frame?.pointer?.y ?? 0.5) * this.h;
    if (down && !this.pointerDown) {
      if (this.ready) this.onPress(px, py);
      else this.pendingDown = { x: px, y: py };
    } else if (!down && this.pointerDown && this.press) {
      const p = this.press;
      this.press = null;
      if (this.ready && p.t < HOLD_TO_CAST) this.tapAt(p.x, p.y);
    }
    this.pointerDown = down;
    if (!this.ready) return;
    if (this.pendingDown && down) {
      this.pendingDown = null;
      this.onPress(px, py);
    } else this.pendingDown = null;
    if (this.pulse > 0) this.pulse = Math.max(0, this.pulse - dt);
    const step = Math.min(0.05, Math.max(0, dt));
    this.time += step;
    this.sim.step(step, 1);
    for (const e of this.sim.events) {
      if (e.type === 'eat') {
        this.scene.drop(e.x, e.y, 5 * this.scene.scale, 0.3);
        this.audio?.gulp?.();
      }
    }
    this.sim.events.length = 0;
    if (this.press) {
      this.press.t += step;
      if (this.press.t >= HOLD_TO_CAST) {
        this.press = null;
        this.startCast();
      }
    }
    this.updateCast(step, this.time);
    this.scene.setLook(this.settings.weather, this.settings.night, step, this.settings, this.settings.night ? 1 : 0);
    this.scene.update(step, this.settings);
    if (this.lod === 'low' && (this.frameIndex & 1)) {
      // Low LOD draws every other frame; the simulation and the cast still advance.
      this.frameIndex += 1;
      this.afterFrame(step, t);
      return;
    }
    this.frameIndex += 1;
    for (const f of this.sim.fish) if (f.art) f.light = drawnLight(f);
    this.scene.draw(this.settings);
    this.renderer.render(this.time, step, this.scene.look);
    this.afterFrame(step, t);
  }

  private afterFrame(dt: number, _t: number): void {
    this.namesT += dt;
    if (this.settings.names && this.namesT > 0.42) {
      this.namesT = 0;
      this.drawNames();
    }
    this.saveT += dt;
    if (this.saveT > 30) this.saveNow();
  }

  resize(w: number, h: number, dpr: number): void {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.dpr = Math.max(1, dpr);
    this.castLayer.setAttribute('viewBox', `0 0 ${this.w} ${this.h}`);
    this.applySize();
  }

  setLod(lod: Lod): void {
    if (lod === this.lod) return;
    this.lod = lod;
    this.applySize();
  }

  /** Read-only snapshot for the debug bar / tests. */
  describe(): Record<string, unknown> {
    return {
      fish: this.sim?.fish.length ?? 0,
      drawn: this.sim?.fish.filter((f: any) => f.art).length ?? 0,
      cast: this.cast?.state ?? 'idle',
      season: this.settings.season,
      weather: this.settings.weather,
      night: !!this.settings.night,
      lod: this.lod,
    };
  }

  dispose(): void {
    this.disposed = true;
    for (const fn of this.cleanups.splice(0)) {
      try { fn(); } catch { /* already gone */ }
    }
    try { if (this.audio?.active) void this.audio.setActive(false); } catch { /* no audio */ }
    this.labels?.remove();
    // External context: moyu's dispose() only frees its own programs, textures and buffers.
    try { this.renderer?.dispose?.(); } catch { /* context may already be gone */ }
    this.renderer = null;
  }

  /** The site left or re-entered the Garden room: sound, labels and the cast follow the room. */
  setRoomActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.saveNow();
      if (this.cast && this.cast.state !== 'caught') this.cancelCast(true);
      this.press = null;
      this.hudHold = false;
      this.labels?.remove();
      try { if (this.audio?.active) void this.audio.setActive(false); } catch { /* no audio */ }
      return;
    }
    this.saveT = 0;
    if (this.ready && this.settings.soundOn) void this.enableSound();
  }

  // ── Pond save <-> simulation ─────────────────────────────────────────────

  private settingsFromPond(): any {
    const g = this.pond.garden;
    return {
      season: this.pond.season,
      weather: gardenWeatherOf(g.weather),
      night: g.night,
      names: g.names,
      turtles: g.turtles,
      crabs: g.crabs,
      butterflies: g.butterflies,
      soundOn: g.sound,
      speed: 1,
      quality: 'high',
      displayMode: 'auto',
      water: true,
      waterType: 'lapping',
      waterVol: 0.2,
      weatherSound: true,
      weatherVol: 0.72,
      music: 'off',
      musicVol: 0,
      sfx: true,
      volume: 0.45,
      rainAmount: 0.5,
      snowAmount: 0.5,
    };
  }

  private async init(): Promise<void> {
    if (this.initStarted || this.disposed) return;
    this.initStarted = true;
    document.body.dataset.gardenLoading = 'on';
    try {
      await this.initPond();
      this.ready = true;
      delete document.body.dataset.gardenLoading;
      this.syncStatus();
      this.applySize();
      if (this.settings.soundOn) void this.enableSound();
    } catch (error) {
      delete document.body.dataset.gardenLoading;
      const reason = error instanceof MessageEvent ? COPY.koi.garden.error.assets : String(error instanceof Error ? error.message : error);
      document.body.dataset.gardenError = reason;
      console.warn('[garden] boot failed', error instanceof Error ? error.stack : error);
      this.toast(fmt('garden.toast.bootFailed', { error: reason }));
      this.hooks.failed(reason);
    }
  }

  private async initPond(): Promise<void> {
    (globalThis as any).POND_LOTUS_IMAGE = this.assets.sprites.lotus;
    (globalThis as any).POND_DRIFT_IMAGE = this.assets.sprites.flora;
    (globalThis as any).POND_DRIFTERS = this.assets.sprites.floraJson;
    (globalThis as any).POND_AUDIO = {
      lapping: this.assets.audio.lapping,
      leaves: this.assets.audio.leaves,
      bird: this.assets.audio.bird,
    };
    this.sprites = ART.miscSprites(false);
    const lotus = await this.loadImage(this.assets.sprites.lotus).catch(() => null);
    // 2026-12-02：上游那张裁图版的荷叶只有 192px、叶缘是一圈光滑圆盘，放大到池心就是一张绿饼。
    // 叶子改用程序化版（波浪叶缘、辐射褶皱、细脉、卷边），只从这里取花和苞，保住水彩笔触。
    if (lotus) {
      for (const [key, sprite] of Object.entries(ART.originalLotusSprites(lotus))) {
        if (!/Leaf$/.test(key)) (this.sprites as Record<string, unknown>)[key] = sprite;
      }
    }
    const flora = await this.loadImage(this.assets.sprites.flora).catch(() => null);
    if (flora) Object.assign(this.sprites, ART.driftingSprites(flora, this.assets.sprites.floraJson));

    const season = seasonOf(this.settings.season, 'spring');
    this.sim = new P.PondSimulation(this.fishFromPond(), Math.max(1, this.w || innerWidth), Math.max(1, this.h || innerHeight), Math.random);
    const { image, mask } = await this.ensureBackground(season);
    // External context: no getContext, no canvas sizing, no loseContext, no 2D fallback.
    this.renderer = GL.createRenderer(this.env.canvas, image, this.sprites, null, mask, { width: P.POND_MAP.width, height: P.POND_MAP.height }, false, { gl: this.env.gl });
    if (!this.renderer || this.renderer.kind !== 'webgl2') throw new Error(COPY.koi.garden.error.unsupported);
    this.scene = new SCENE.PondScene(this.renderer, this.sim, Math.random);
    this.scene.setSeason(season);
    this.currentSeason = season;
    if (this.settings.night) this.scene.setNightWindow?.(Date.now() - 1, Date.now() + 1);
    else this.scene.setNightWindow?.(null, null);
    // Size first: the renderer's imageToScreen is 1×1 until resize(), and layout() places every plant through it.
    if (this.w <= 1 && this.h <= 1) {
      this.w = Math.max(1, this.env.canvas.clientWidth || innerWidth);
      this.h = Math.max(1, this.env.canvas.clientHeight || innerHeight);
    }
    this.applySize();
    this.scene.update(0, this.settings);
    this.scene.setLook(this.settings.weather, this.settings.night, undefined, this.settings, this.settings.night ? 1 : 0);
    for (let i = 0; i < 18; i += 1) this.sim.step(1 / 30, 1);
    this.uploadSprites();
    this.audio = new AUDIO.PondAudio();
    this.audio.configure(this.settings);
  }

  private loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = async () => {
        try { if (image.decode) await image.decode(); resolve(image); } catch (error) { reject(error); }
      };
      image.onerror = () => reject(new Error('image'));
      image.src = src;
    });
  }

  private ensureBackground(season: Season): Promise<{ image: HTMLImageElement; mask: HTMLCanvasElement }> {
    let job = this.backgroundCache.get(season);
    if (job) return job;
    job = this.loadImage(this.assets.web[season]).then((image) => {
      const mask = SCENE.floatMask(1280, 720, season, image);
      return { image, mask };
    }).catch((error) => {
      this.backgroundCache.delete(season);
      throw error;
    });
    this.backgroundCache.set(season, job);
    return job;
  }

  /** Saved fish -> simulation fish. sanitizeSave keeps what the simulation knows; v2 fields ride along in `saved`. */
  private toSimFish(raw: GardenFishSave): any | null {
    const one = P.sanitizeSave({ fish: [raw], settings: {}, daily: {} });
    if (!one?.fish?.length) return null;
    const f = one.fish[0];
    if (typeof raw.id === 'string' && raw.id) f.id = raw.id.slice(0, 80);
    if (raw.art) {
      f.art = raw.art;
      f.name = raw.name.trim() ? raw.name.trim().slice(0, 12) : COPY.koi.terms.fishNameUnnamed;
      f.size = f.baseSize = Math.min(1, Math.max(0.6, Number(f.size) || 0.9));
    } else if (!raw.name.trim()) {
      f.name = COPY.koi.terms.fishNameUnnamed;
    }
    f.saved = raw;
    f.album = false;
    f.spriteReady = false;
    return f;
  }

  private fishFromPond(): any[] {
    const saved = (this.pond.garden.fish || []).filter((f) => !f.album);
    const out: any[] = [];
    for (const raw of saved) {
      const f = this.toSimFish(raw);
      if (f) out.push(f);
    }
    // The 24 native koi are seeded when the save carries none of its own. A save that only holds a koi
    // someone drew must NOT replace them: the first drawn fish arrives before the pond ever saved, so
    // "out.length > 0" alone would leave a one-fish pond.
    if (out.some((f) => !f.art)) return out;
    const seeded = Array.from({ length: 24 }, (_, i) => {
      const f = P.createFish(i, P.randomSeed(i * 7 + 3));
      f.id = `koi-${i + 1}`;
      f.name = FISH_NAMES[i % FISH_NAMES.length] || COPY.koi.terms.fishNameDefault;
      f.spriteReady = false;
      return f;
    });
    return [...seeded, ...out];
  }

  private writeFish(): GardenFishSave[] {
    return this.sim.fish.map((f: any) => {
      const saved = (f.saved && typeof f.saved === 'object' ? f.saved : {}) as GardenFishSave;
      const out: GardenFishSave = {
        ...saved,
        id: f.id,
        name: String(f.name || COPY.koi.terms.fishNameUnnamed).slice(0, 12),
        palette: f.palette,
        temper: f.temper,
        size: f.size,
        baseSize: f.baseSize,
        born: f.born,
        lastMeal: f.lastMeal,
        friend: f.friend,
        seed: f.seed,
        eaten: f.eaten,
        marks: Array.isArray(f.marks) ? f.marks.slice(0, 400) : [],
        album: false,
      };
      if (f.art) out.art = f.art;
      else delete out.art;
      if (saved.generation === undefined) delete out.generation;
      return out;
    });
  }

  /** Fish that are back on their paper page stay in the save as `album: true`. */
  private albumFish(): GardenFishSave[] {
    return (this.pond.garden.fish || []).filter((f) => f.album);
  }

  saveNow(): void {
    if (!this.sim) return;
    this.saveT = 0;
    this.pond.season = this.settings.season;
    this.pond.garden.weather = this.settings.weather;
    this.pond.garden.night = !!this.settings.night;
    this.pond.garden.names = !!this.settings.names;
    this.pond.garden.turtles = !!this.settings.turtles;
    this.pond.garden.crabs = !!this.settings.crabs;
    this.pond.garden.butterflies = !!this.settings.butterflies;
    this.pond.garden.sound = !!this.settings.soundOn;
    this.pond.garden.fish = [...this.writeFish(), ...this.albumFish()];
    this.pond.album.drawings = this.albumFish().map((f) => String(f.id ?? '')).filter(Boolean);
    savePond(this.pond);
  }

  // ── sizing / LOD ─────────────────────────────────────────────────────────

  private applySize(): void {
    if (!this.renderer) return;
    const w = this.w;
    const h = this.h;
    const low = this.lod === 'low';
    this.sim.width = w;
    this.sim.height = h;
    this.sim.scale = Math.max(0.62, Math.min(1.25, Math.min(w, h) / 720));
    // LOD table (design 2.1): low = 0.75 render scale, eco quality (no caustic / shadow passes), half the
    // frames. The default pond is 24 koi, under the 30-fish cap, so no fish is culled.
    this.renderer.resize(w, h, low ? this.dpr * 0.75 : this.dpr, low ? 'eco' : 'high', 'auto');
    this.scene?.layout(w, h);
    this.syncCastGeometry();
  }

  // ── sprites ──────────────────────────────────────────────────────────────

  private uploadSprites(): void {
    if (!this.renderer || !this.sim) return;
    for (let i = 0; i < this.sim.fish.length; i += 1) {
      const f = this.sim.fish[i];
      if (!f.spriteReady || f.spriteCell !== i) {
        this.renderer.setFish(i, this.fishSprite(f));
        f.spriteReady = true;
        f.spriteCell = i;
      }
    }
  }

  private keyFor(f: any): string {
    if (f.art) return `art:${artHash(f.art)}`;
    const marks = f.marks || [];
    let h = marks.length;
    for (const m of marks) h = (h * 31 + Math.round(m.x * 10) * 7 + Math.round(m.y * 10) * 13 + Math.round(m.r * 17) + parseInt(String(m.color).slice(1), 16)) | 0;
    return `${f.palette}:${f.seed}:${h}`;
  }

  private fishSprite(f: any): HTMLCanvasElement {
    const key = this.keyFor(f);
    let c = this.spriteCache.get(key);
    if (!c) {
      // v3 contract: the drawing is rasterized as drawn (paper -> spine shift only); geometry stays BODY.half.
      c = (f.art ? rasterize(f.art, GL.FISH_PPU || 3.5) : ART.fishSprite(f, GL.FISH_PPU || 3.5)) as HTMLCanvasElement;
      this.spriteCache.set(key, c);
      if (this.spriteCache.size > 120) {
        const first = this.spriteCache.keys().next().value;
        if (first) this.spriteCache.delete(first);
      }
    }
    return c;
  }

  /** A drawn koi enters the pond where the ink hit the water (design 2.3 / PRD FR-SWM-001). */
  addDrawnFish(save: GardenFishSave, at?: { x: number; y: number }): boolean {
    if (!this.sim) return false;
    if (this.sim.fish.length >= POND_CAP) return false;
    const f = this.toSimFish({ ...save, album: false });
    if (!f) return false;
    f.x = at ? Math.min(0.95, Math.max(0.05, at.x)) : 0.45 + Math.random() * 0.1;
    f.y = at ? Math.min(0.95, Math.max(0.05, at.y)) : 0.42 + Math.random() * 0.1;
    this.sim.fish.push(f);
    this.uploadSprites();
    this.scene?.drop(f.x * this.w, f.y * this.h, 14 * this.scene.scale, 0.9);
    recordFirst(this.pond, 'drawnSwim');
    this.saveNow();
    this.syncStatus();
    return true;
  }

  /** The site has a drawing the simulation has not seen yet (drawn while Paper was showing). */
  hasFish(id: string): boolean {
    return !!this.sim && this.sim.fish.some((f: any) => f.id === id);
  }

  // ── static UI ────────────────────────────────────────────────────────────

  private buildStaticUi(): void {
    const G = COPY.koi.garden;
    (document.getElementById('garden-eyebrow') as HTMLElement).textContent = G.eyebrow;
    (document.getElementById('garden-title') as HTMLElement).textContent = G.title;
    (document.getElementById('garden-sub') as HTMLElement).textContent = G.sub;
    (document.getElementById('garden-loading') as HTMLElement).textContent = G.loading;

    const close = document.getElementById('garden-panel-close') as HTMLButtonElement;
    close.textContent = '\u00d7';
    close.setAttribute('aria-label', G.panel.closeAria);
    close.addEventListener('click', () => this.closePanel());

    this.syncDock();
    this.syncStatus();
    this.buildCastHud();
  }

  private syncDock(): void {
    this.dock.replaceChildren();
    const D = COPY.koi.garden.dock;
    const defs: Array<[string, string, string, () => void]> = [
      ['feed', 'feed', D.feed, () => this.feedAtCenter()],
      ['cast', 'cast', D.cast, () => this.startCast()],
      ['fish', 'fish', D.fish, () => this.openPanel('fish')],
      // 画鱼：Garden 这一侧画出来的鱼直接进这口池子，和 Paper 那张纸上的鱼互不相通。
      ['draw', 'draw', D.draw, () => this.hooks.draw?.()],
      ['album', 'album', D.album, () => this.openPanel('album')],
      ['season', 'season', D.season, () => this.openPanel('season')],
      ['weather', 'weather', D.weather, () => this.openPanel('weather')],
      ['night', 'night', this.settings.night ? D.nightOff : D.nightOn, () => this.toggleNight()],
      ['sound', this.settings.soundOn ? 'sound' : 'soundOff', this.settings.soundOn ? D.soundOff : D.soundOn, () => { void this.toggleSound(); }],
    ];
    for (const [key, glyph, label, fn] of defs) {
      const b = button(label, glyph);
      b.dataset.action = key;
      if (key === 'night') b.setAttribute('aria-pressed', String(this.settings.night));
      if (key === 'sound') b.setAttribute('aria-pressed', String(this.settings.soundOn));
      b.addEventListener('click', fn);
      this.dock.appendChild(b);
    }
  }

  private syncStatus(): void {
    const S = COPY.koi.garden.status;
    this.status.replaceChildren();
    const line = (text: string) => {
      const row = el('div');
      row.appendChild(el('i', 'dot'));
      row.appendChild(el('b', undefined, text));
      return row;
    };
    const count = this.sim ? this.sim.fish.length : (this.pond.garden.fish.filter((f) => !f.album).length || 24);
    const season = (COPY.koi.terms.season as Record<string, string>)[this.settings.season] || this.settings.season;
    const weather = (COPY.koi.terms.weather as Record<string, string>)[this.settings.weather] || this.settings.weather;
    const day = this.settings.night ? COPY.koi.terms.daylight.night : COPY.koi.terms.daylight.day;
    this.status.appendChild(line(fmt('garden.status.scene', { season, weather, day })));
    this.status.appendChild(line(fmt('garden.status.count', { count, moon: moonLabel() })));
    this.status.appendChild(el('div', undefined, this.settings.night ? S.hintNight : S.hint));
  }

  private buildCastHud(): void {
    this.castHud.replaceChildren();
    this.castHud.appendChild(el('span', 'txt'));
    const bar = el('span', 'bar');
    bar.appendChild(el('i'));
    this.castHud.appendChild(bar);
    const act = el('button', undefined, COPY.koi.cast.button.idle) as HTMLButtonElement;
    act.id = 'cast-action';
    act.type = 'button';
    act.addEventListener('pointerdown', (event) => {
      // Hold on the button = hold on the water: the reel advances while the pointer is down.
      if (this.cast && (this.cast.state === 'bite' || this.cast.state === 'reel')) {
        event.preventDefault();
        this.hudHold = true;
      }
    });
    const release = () => { this.hudHold = false; };
    act.addEventListener('pointerup', release);
    act.addEventListener('pointercancel', release);
    act.addEventListener('pointerleave', release);
    act.addEventListener('click', (event) => {
      // Keyboard activation (detail 0) has no hold: give the reel a short pulse instead.
      if (event.detail === 0 && this.cast && (this.cast.state === 'bite' || this.cast.state === 'reel')) this.pulse = 0.6;
      this.onCastButton();
    });
    this.castHud.appendChild(act);
  }

  private setCastState(state: CastState): void {
    document.body.dataset.cast = state;
    const txt = this.castHud.querySelector('.txt') as HTMLElement | null;
    const bar = this.castHud.querySelector('.bar') as HTMLElement | null;
    const fill = this.castHud.querySelector('.bar i') as HTMLElement | null;
    const act = this.castHud.querySelector('#cast-action') as HTMLButtonElement | null;
    if (!txt || !act || !bar || !fill) return;
    const B = COPY.koi.cast.button;
    const T = COPY.koi.cast.text;
    bar.style.display = state === 'reel' ? 'block' : 'none';
    act.disabled = false;
    if (state === 'idle') { txt.textContent = ''; act.textContent = B.idle; }
    else if (state === 'cast') { txt.textContent = T.cast; act.textContent = B.cast; act.disabled = true; }
    else if (state === 'wait') { txt.textContent = T.wait; act.textContent = B.wait; }
    else if (state === 'bite') { txt.textContent = T.bite; act.textContent = B.reel; }
    else if (state === 'reel') { txt.textContent = T.reel; act.textContent = B.reel; fill.style.width = `${Math.round((this.cast?.progress || 0) * 100)}%`; }
    else { txt.textContent = T.caught; act.textContent = B.caught; }
  }

  private onCastButton(): void {
    if (!this.cast) { this.startCast(); return; }
    if (this.cast.state === 'wait') this.cancelCast(false);
    else if (this.cast.state === 'caught') this.showCastCard();
  }

  private toast(message: string): void {
    gardenToast(message);
  }

  // ── pond interactions ────────────────────────────────────────────────────

  private onPress(x: number, y: number): void {
    if (!this.cast) {
      this.press = { x, y, t: 0 };
      return;
    }
    if (this.cast.state === 'bite') this.beginReel();
  }

  /** A short tap (released before the cast hold): food, a lantern, or a koi that startles. */
  private tapAt(x: number, y: number): void {
    if (!this.sim || !this.scene) return;
    if (this.cast && this.cast.state !== 'caught') return;
    this.scene.glimmer?.(x, y, 1.1);
    if (this.scene.touchSeasons?.(x, y)) {
      this.audio?.tap?.();
      return;
    }
    if (this.settings.night && this.scene.moonLanternSpot?.(x, y)) {
      if (this.scene.releaseLantern?.(x, y)) {
        recordFirst(this.pond, 'firstLantern');
        this.saveNow();
        this.audio?.tap?.();
        this.toast(COPY.koi.garden.toast.lantern);
      }
      return;
    }
    const fish = this.fishAt(x, y);
    if (fish) {
      this.scene.startle?.(x, y);
      this.sim.scare(x, y, 170 * this.scene.scale, 1);
      this.scene.drop(x, y, 9 * this.scene.scale, 0.9);
      this.audio?.tap?.();
      this.toast(fmt('garden.toast.scared', { name: fish.name }));
      return;
    }
    this.feedAt(x, y, true);
  }

  private feedAtCenter(): void {
    this.feedAt(this.w * 0.52, this.h * 0.54, false);
  }

  private feedAt(x: number, y: number, viaTap: boolean): void {
    if (!this.sim || !this.scene) return;
    if (this.cast && this.cast.state !== 'idle' && this.cast.state !== 'caught') return;
    const T = COPY.koi.garden.toast;
    const p = this.sim.habitat?.project(x, y, 26 * this.scene.scale);
    if (!p || !this.sim.isWater(p[0], p[1], 4)) {
      if (viaTap) this.toast(T.shore);
      return;
    }
    if (this.sim.feed(p[0], p[1], 9)) {
      this.scene.drop(p[0], p[1], 7 * this.scene.scale, 0.5);
      for (const food of this.sim.food.slice(-9)) this.scene.drop(food.x, food.y, 3 * this.scene.scale, 0.22);
      this.audio?.plop?.();
      this.toast(T.fed);
      this.saveT = 29.5;
    } else {
      this.toast(T.foodLeft);
    }
  }

  private fishAt(x: number, y: number): any | null {
    let best: any = null;
    let bestD = Infinity;
    for (const f of this.sim.fish) {
      const d = Math.hypot(f.x * this.w - x, f.y * this.h - y);
      const r = 40 * (f.size || 0.8) * this.sim.scale;
      if (d < r && d < bestD) { bestD = d; best = f; }
    }
    return best;
  }

  private async enableSound(): Promise<void> {
    try {
      const active = await Promise.resolve(this.audio?.setActive(true));
      if (!active && this.settings.soundOn) {
        this.settings.soundOn = false;
        this.pond.garden.sound = false;
        this.saveNow();
        this.syncDock();
      }
    } catch {
      this.settings.soundOn = false;
      this.pond.garden.sound = false;
      this.saveNow();
      this.syncDock();
    }
  }

  private toggleNight(): void {
    this.settings.night = !this.settings.night;
    if (this.settings.night) this.scene?.setNightWindow?.(Date.now() - 1, Date.now() + 1);
    else this.scene?.setNightWindow?.(null, null);
    this.scene?.update(0, this.settings);
    if (this.settings.night) recordFirst(this.pond, 'firstNight');
    this.audio?.configure(this.settings);
    this.syncDock();
    this.syncStatus();
    this.toast(this.settings.night ? COPY.koi.garden.toast.nightOn : COPY.koi.garden.toast.nightOff);
    this.saveNow();
  }

  private async toggleSound(): Promise<void> {
    const T = COPY.koi.garden.toast;
    const wanted = !this.settings.soundOn;
    this.settings.soundOn = wanted;
    this.pond.garden.sound = wanted;
    this.audio?.configure(this.settings);
    try {
      const active = await this.audio?.setActive(wanted);
      if (wanted && !active) throw new Error('blocked');
      this.syncDock();
      this.saveNow();
      this.toast(wanted ? T.soundOn : T.soundOff);
    } catch {
      this.settings.soundOn = false;
      this.pond.garden.sound = false;
      this.audio?.configure(this.settings);
      this.syncDock();
      this.saveNow();
      this.toast(T.soundBlocked);
    }
  }

  private toggleNames(): void {
    this.settings.names = !this.settings.names;
    if (!this.settings.names) this.labels?.remove();
    this.saveNow();
    this.renderPanel();
  }

  /** Season is shared with Paper: the host repaints, the site tells the part and writes the pond. */
  async setSeason(season: Season): Promise<void> {
    if (!this.ready) { this.settings.season = season; return; }
    if (season === this.currentSeason) return;
    const previous = this.currentSeason ?? seasonOf(this.settings.season, 'spring');
    this.settings.season = season;
    try {
      const { image, mask } = await this.ensureBackground(season);
      this.renderer?.setBackground(image, mask, true);
      this.currentSeason = season;
      this.scene?.setSeason(season);
      this.scene?.layout(this.w, this.h);
      this.scene?.update(0, this.settings);
      this.scene?.setLook(this.settings.weather, this.settings.night, undefined, this.settings, this.settings.night ? 1 : 0);
      this.sim.fish.forEach((f: any) => { f.spriteReady = false; });
      this.uploadSprites();
      recordFirst(this.pond, season);
      this.audio?.configure(this.settings);
      this.syncStatus();
      this.hooks.seasonChanged(season);
      this.toast(fmt('garden.toast.season', { season: COPY.koi.terms.season[season] }));
    } catch {
      this.settings.season = previous;
      this.scene?.setSeason(previous);
      this.toast(COPY.koi.garden.toast.seasonFailed);
    }
  }

  /** Apply a season the site already decided on (Paper menu, cue replay): repaint only, no hook back. */
  async applySeason(season: Season): Promise<void> {
    if (!this.ready) { this.settings.season = season; return; }
    if (season === this.currentSeason) return;
    this.settings.season = season;
    try {
      const { image, mask } = await this.ensureBackground(season);
      this.renderer?.setBackground(image, mask, true);
      this.currentSeason = season;
      this.scene?.setSeason(season);
      this.scene?.layout(this.w, this.h);
      this.scene?.update(0, this.settings);
      this.scene?.setLook(this.settings.weather, this.settings.night, undefined, this.settings, this.settings.night ? 1 : 0);
      this.sim.fish.forEach((f: any) => { f.spriteReady = false; });
      this.uploadSprites();
      recordFirst(this.pond, season);
      this.audio?.configure(this.settings);
      this.syncStatus();
      this.saveNow();
    } catch {
      this.settings.season = this.currentSeason ?? seasonOf(this.settings.season, 'spring');
    }
  }

  /** Apply the shared weather word (from the part's state or the site). */
  applyWeather(word: string): void {
    const next = gardenWeatherOf(word);
    if (next === this.settings.weather) return;
    this.settings.weather = next;
    this.pond.garden.weather = next;
    if (next === 'snow') recordFirst(this.pond, 'firstSnow');
    this.scene?.setLook(next, this.settings.night, undefined, this.settings, this.settings.night ? 1 : 0);
    this.scene?.update(0, this.settings);
    this.audio?.configure(this.settings);
    this.syncStatus();
    this.saveNow();
  }

  private setWeather(next: GardenWeather): void {
    if (next === this.settings.weather) return;
    this.applyWeather(next);
    this.hooks.weatherChanged(next);
    this.toast(fmt('garden.toast.weather', { weather: COPY.koi.terms.weather[next] }));
  }

  // ── One Cast (design T11): dt-timed, hold to reel, no timeouts ──────────

  private holding(): boolean {
    return this.hudHold || this.pulse > 0;
  }

  startCast(): void {
    if (!this.ready || !this.sim) return;
    if (this.cast && this.cast.state !== 'caught') return;
    const target = this.pickCastTarget();
    if (!target) { this.toast(COPY.koi.cast.toast.noSpot); return; }
    const rod = { x: this.w * 0.82, y: this.h * 0.73 };
    this.cast = { state: 'cast', rod, target, bob: { ...rod }, t: 0, waitT: 0, biteAt: 0, progress: 0, dropT: 0, fish: null };
    this.pond.album.casts += 1;
    this.pond.album.lastCastAt = Date.now();
    recordFirst(this.pond, 'firstCast');
    this.saveNow();
    this.setCastState('cast');
    this.syncCastGeometry();
  }

  private pickCastTarget(): { x: number; y: number } | null {
    for (let i = 0; i < 40; i += 1) {
      const x = this.w * (0.2 + Math.random() * 0.62);
      const y = this.h * (0.22 + Math.random() * 0.52);
      const safe = this.sim.habitat?.project(x, y, 22 * this.sim.scale) || [x, y];
      if (this.sim.isWater(safe[0], safe[1], 12)) return { x: safe[0], y: safe[1] };
    }
    return { x: this.w * 0.5, y: this.h * 0.55 };
  }

  private cancelCast(quiet: boolean): void {
    this.cast = null;
    this.caught = null;
    this.setCastState('idle');
    this.syncCastGeometry();
    if (!quiet) this.toast(COPY.koi.cast.toast.cancelled);
  }

  private updateCast(dt: number, t: number): void {
    if (!this.cast || !this.scene) return;
    const c = this.cast;
    const scale = this.scene.scale;
    if (c.state === 'cast') {
      c.t += dt;
      const k = Math.min(1, c.t / CAST_FLIGHT);
      const e = 1 - (1 - k) * (1 - k);
      c.bob.x = c.rod.x + (c.target.x - c.rod.x) * e;
      c.bob.y = c.rod.y + (c.target.y - c.rod.y) * e - Math.sin(Math.PI * k) * 90;
      if (k >= 1) {
        c.bob.x = c.target.x;
        c.bob.y = c.target.y;
        c.state = 'wait';
        c.waitT = 0;
        // A fish comes in 3.2-8.2 s after the float lands (4-12 s after the cast, counted in dt).
        c.biteAt = BITE_MIN + Math.random() * BITE_SPREAD;
        this.scene.drop(c.target.x, c.target.y, 9 * scale, 0.55);
        this.setCastState('wait');
      }
    } else if (c.state === 'wait') {
      c.waitT += dt;
      c.bob.y = c.target.y + Math.sin(t * 1.6) * 2.2;
      if (c.waitT >= c.biteAt) {
        c.state = 'bite';
        c.waitT = 0; // bite has its own clock: it stays readable for >= 0.6 s even if the pointer never released
        this.scene.drop(c.target.x, c.target.y, 12 * scale, 0.75);
        this.audio?.tap?.();
        this.toast(COPY.koi.cast.toast.bite);
        this.setCastState('bite');
      }
    } else if (c.state === 'bite') {
      c.waitT += dt;
      c.bob.y = c.target.y + 4.5 + Math.sin(t * 11) * 1.4;
      // The bite is readable for at least 0.6 s before a hold that never released starts the reel.
      if (c.waitT >= 0.6 && (this.pointerDown || this.holding())) this.beginReel();
    } else if (c.state === 'reel') {
      c.bob.y = c.target.y + 3 + Math.sin(t * 15) * 2;
      const hold = this.pointerDown || this.holding();
      if (hold) {
        c.progress = Math.min(1, c.progress + dt * REEL_RATE);
        c.dropT += dt;
        if (c.dropT > 0.4) { c.dropT = 0; this.scene.drop(c.target.x, c.target.y, 10 * scale, 0.5); this.audio?.tap?.(); }
        const fill = this.castHud.querySelector('.bar i') as HTMLElement | null;
        if (fill) fill.style.width = `${Math.round(c.progress * 100)}%`;
        if (c.progress >= 1) {
          c.state = 'caught';
          this.caught = c.fish;
          this.setCastState('caught');
          this.showCastCard();
        }
      }
    }
    this.syncCastGeometry();
  }

  private beginReel(): void {
    const c = this.cast;
    if (!c || c.state !== 'bite') return;
    c.state = 'reel';
    c.progress = 0.08;
    c.dropT = 0;
    c.fish = P.createFish(this.sim.fish.length + 3, P.randomSeed(Date.now() & 0xffff));
    c.fish.palette = Math.floor(Math.random() * 7);
    c.fish.seed = Math.floor(Math.random() * 100000);
    c.fish.size = 0.78 + Math.random() * 0.22;
    c.fish.baseSize = c.fish.size;
    c.fish.name = randomName();
    this.scene.drop(c.target.x, c.target.y, 14 * this.scene.scale, 0.8);
    this.audio?.gulp?.();
    this.setCastState('reel');
  }

  private syncCastGeometry(): void {
    if (!this.cast) {
      this.castPath.setAttribute('d', '');
      this.castBobber.setAttribute('transform', 'translate(-100,-100)');
      return;
    }
    const { bob, rod } = this.cast;
    const cx = (rod.x + bob.x) / 2;
    const cy = Math.min(rod.y, bob.y) - 48;
    this.castPath.setAttribute('d', `M ${rod.x.toFixed(1)} ${rod.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${bob.x.toFixed(1)} ${bob.y.toFixed(1)}`);
    this.castBobber.setAttribute('transform', `translate(${bob.x.toFixed(1)},${bob.y.toFixed(1)})`);
  }

  private showCastCard(): void {
    if (!this.caught) return;
    const dialog = document.getElementById('cast-card') as HTMLDialogElement;
    const fish = this.caught;
    const C = COPY.koi.cast.card;
    const cc = el('div', 'cc');
    cc.appendChild(el('p', 'k', C.kicker));
    cc.appendChild(el('h2', undefined, fish.name));
    const stage = el('div', 'fish-stage');
    const img = el('div', 'fish-img');
    stage.appendChild(img);
    cc.appendChild(stage);
    const nameRow = el('div', 'row');
    const input = el('input') as HTMLInputElement;
    input.type = 'text';
    input.maxLength = 12;
    input.placeholder = C.namePlaceholder;
    input.setAttribute('aria-label', C.namePlaceholder);
    input.value = fish.name || '';
    const randomNameButton = button(C.randomName, undefined, 'secondary');
    randomNameButton.onclick = () => { input.value = randomName(); };
    nameRow.append(input, randomNameButton);
    cc.appendChild(nameRow);
    const pal = el('div', 'pal');
    const paint = () => { img.style.backgroundImage = `url("${this.fishPreview(fish, 560, 230)}")`; };
    for (let i = 0; i < 7; i += 1) {
      const sw = el('button', 'sw') as HTMLButtonElement;
      sw.type = 'button';
      sw.style.background = P.PALETTES[i].spot;
      sw.setAttribute('aria-pressed', String(fish.palette === i));
      sw.setAttribute('aria-label', fmt('cast.card.paletteAria', { name: paletteLabel({ palette: i }) }));
      sw.onclick = () => {
        fish.palette = i;
        for (const other of Array.from(pal.children)) other.setAttribute('aria-pressed', String(other === sw));
        paint();
      };
      pal.appendChild(sw);
    }
    cc.appendChild(pal);
    const actions = el('div', 'actions');
    const keep = button(C.keep, undefined, 'primary');
    keep.disabled = this.sim.fish.length >= POND_CAP;
    const release = button(C.release, undefined, 'secondary');
    keep.onclick = () => {
      if (this.sim.fish.length >= POND_CAP) { this.toast(COPY.koi.cast.toast.pondFull); return; }
      fish.name = (input.value.trim() || fish.name || COPY.koi.terms.fishNameUnnamed).slice(0, 12);
      fish.id = `koi-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      fish.born = Date.now();
      fish.spriteReady = false;
      this.sim.fish.push(fish);
      this.uploadSprites();
      this.pond.album.keeps += 1;
      recordFirst(this.pond, 'firstKeep');
      this.saveNow();
      this.cast = null;
      this.caught = null;
      dialog.close();
      this.setCastState('idle');
      this.syncCastGeometry();
      this.syncStatus();
      this.toast(fmt('cast.toast.kept', { name: fish.name }));
    };
    release.onclick = () => {
      this.openConfirm(
        COPY.koi.garden.confirm.releaseKicker,
        fmt('garden.confirm.releaseTitle', { name: fish.name }),
        COPY.koi.garden.confirm.releaseBody,
        COPY.koi.garden.confirm.releaseOk,
        COPY.koi.garden.confirm.cancel,
        () => {
          this.pond.album.releases += 1;
          this.pond.album.releasedFish += 1;
          recordFirst(this.pond, 'firstRelease');
          this.saveNow();
          this.cast = null;
          this.caught = null;
          dialog.close();
          this.setCastState('idle');
          this.syncCastGeometry();
          this.toast(COPY.koi.cast.toast.released);
        },
        () => this.showCastCard(),
      );
    };
    actions.append(keep, release);
    cc.appendChild(actions);
    cc.appendChild(el('p', 'note', fmt('cast.card.note', { count: this.sim.fish.length })));
    dialog.replaceChildren(cc);
    paint();
    openDialog(dialog);
  }

  // ── fish album / firsts / drawn koi ─────────────────────────────────────

  private openPanel(mode: string): void {
    this.panelMode = mode;
    this.panel.hidden = false;
    this.renderPanel();
  }

  private closePanel(): void {
    this.panel.hidden = true;
    this.panelMode = '';
  }

  private openHead(kicker: string, title: string): void {
    this.panelKicker.textContent = kicker;
    this.panelTitle.textContent = title;
  }

  private renderPanel(): void {
    if (this.panel.hidden) return;
    const Pn = COPY.koi.garden.panel;
    this.panelBody.replaceChildren();
    if (this.panelMode === 'fish') {
      const fish = this.sim?.fish || [];
      this.openHead(Pn.fishKicker, Pn.fishTitle);
      this.panelBody.appendChild(el('p', undefined, fmt('garden.panel.fishIntro', { count: fish.length })));
      const list = el('div', 'g-list');
      if (!fish.length) list.appendChild(el('div', 'g-empty', Pn.fishEmpty));
      for (const f of fish) list.appendChild(this.fishRow(f));
      this.panelBody.appendChild(list);
    } else if (this.panelMode === 'album') {
      this.openHead(Pn.albumKicker, Pn.albumTitle);
      this.panelBody.appendChild(el('p', undefined, Pn.albumIntro));
      const A = COPY.koi.album;
      const stats = el('div', 'g-stats');
      const count = this.sim?.fish.length ?? 0;
      const firsts = Object.keys(this.pond.album.firsts).length;
      for (const [n, label] of [
        [count, A.stat.fish], [this.pond.album.casts, A.stat.casts], [this.pond.album.keeps, A.stat.keeps],
        [this.pond.album.releases, A.stat.releases], [this.pond.album.releasedFish, A.stat.releasedFish], [firsts, A.stat.firsts],
      ] as Array<[number, string]>) {
        const s = el('div', 'g-stat');
        s.append(el('b', undefined, String(n)), el('span', undefined, label));
        stats.appendChild(s);
      }
      this.panelBody.appendChild(stats);
      this.panelBody.appendChild(el('h4', undefined, Pn.firstsHeading));
      const firstList = el('div', 'g-firsts');
      let index = 0;
      for (const [key, value] of Object.entries(this.pond.album.firsts)) {
        index += 1;
        const row = el('div', 'g-first');
        row.appendChild(el('div', 'no', String(index).padStart(2, '0')));
        const t = el('div');
        const known = (COPY.koi.firsts as Record<string, unknown>)[key];
        t.appendChild(el('div', 't', fmt(known ? `firsts.${key}` : 'firsts.unknown', { date: fmtDate(value) })));
        t.appendChild(el('div', 'd', fmtDate(value)));
        row.appendChild(t);
        firstList.appendChild(row);
      }
      if (!firstList.children.length) firstList.appendChild(el('div', 'g-empty', Pn.firstsEmpty));
      this.panelBody.appendChild(firstList);
      this.panelBody.appendChild(el('h4', undefined, Pn.rankHeading));
      const rank = [...(this.sim?.fish || [])].sort((a: any, b: any) => (b.eaten || 0) - (a.eaten || 0)).slice(0, 6);
      const rankList = el('div', 'g-list');
      for (const f of rank) rankList.appendChild(el('div', 'g-fish', fmt('album.rankRow', { name: f.name, eaten: f.eaten || 0 })));
      this.panelBody.appendChild(rankList);
      // Drawn koi: those back on their paper page are listed with a way back into the water.
      this.panelBody.appendChild(el('h4', undefined, A.drawn.heading));
      const drawn = (this.pond.garden.fish || []).filter((f) => f.art);
      const drawnList = el('div', 'g-list');
      if (!drawn.length) drawnList.appendChild(el('div', 'g-empty', A.drawn.empty));
      for (const d of drawn) {
        const row = el('div', 'g-fish');
        const meta = el('div', 'meta');
        meta.appendChild(el('div', 'nm', d.name || COPY.koi.terms.fishNameUnnamed));
        meta.appendChild(el('div', 'sub', fmt('album.drawn.born', { date: d.born ? fmtDate(new Date(d.born).toISOString()) : '' })));
        row.appendChild(meta);
        if (d.album) {
          const back = button(A.drawn.returnToPond, undefined, '');
          back.onclick = () => {
            const f = this.toSimFish({ ...d, album: false });
            if (!f || !this.addDrawnFish({ ...d, album: false })) { this.toast(COPY.koi.draw.toast.pondFull); return; }
            const i = (this.pond.garden.fish || []).findIndex((x) => x.id === d.id && x.album);
            if (i >= 0) this.pond.garden.fish.splice(i, 1);
            this.saveNow();
            this.renderPanel();
            this.syncStatus();
            this.toast(fmt('album.drawn.returnedToPond', { name: d.name }));
          };
          row.appendChild(back);
        }
        drawnList.appendChild(row);
      }
      this.panelBody.appendChild(drawnList);
      this.panelBody.appendChild(el('h4', undefined, Pn.portableHeading));
      const acts = el('div', 'g-panel-actions');
      const exp = button(A.export.button, 'export', 'g-action');
      exp.onclick = () => this.downloadPond();
      const imp = button(A.import.button, 'import', 'g-action ghost');
      const file = el('input') as HTMLInputElement;
      file.type = 'file';
      file.accept = 'application/json,.json';
      file.hidden = true;
      file.onchange = () => {
        const picked = file.files?.[0];
        if (!picked) return;
        const reader = new FileReader();
        reader.onload = () => {
          const res = importPondText(String(reader.result || ''));
          if (!res.ok) { this.toast(res.error); return; }
          this.reloadFrom(res.pond);
          this.toast(A.import.done);
        };
        reader.readAsText(picked);
      };
      imp.onclick = () => file.click();
      acts.append(exp, imp, file);
      this.panelBody.appendChild(acts);
      this.panelBody.appendChild(el('p', 'g-credit', A.credit));
    } else if (this.panelMode === 'season') {
      this.openHead(Pn.seasonKicker, Pn.seasonTitle);
      this.panelBody.appendChild(el('p', undefined, Pn.seasonIntro));
      const grid = el('div', 'g-season');
      for (const season of SEASONS) {
        const b = el('button') as HTMLButtonElement;
        b.type = 'button';
        b.setAttribute('aria-pressed', String(this.settings.season === season));
        const bg = el('div', 'bg');
        bg.style.backgroundImage = `url("${this.assets.thumbs[season]}")`;
        const sh = el('div', 'sh');
        const lb = el('div', 'lb', COPY.koi.terms.season[season]);
        b.append(bg, sh, lb);
        b.onclick = () => { void this.setSeason(season); this.renderPanel(); };
        grid.appendChild(b);
      }
      this.panelBody.appendChild(grid);
    } else if (this.panelMode === 'weather') {
      this.openHead(Pn.weatherKicker, Pn.weatherTitle);
      this.panelBody.appendChild(el('p', undefined, Pn.weatherIntro));
      const row = el('div', 'g-pill-row');
      for (const weather of GARDEN_WEATHER) {
        const b = button(COPY.koi.terms.weather[weather], undefined, 'g-pill');
        b.setAttribute('aria-pressed', String(this.settings.weather === weather));
        b.onclick = () => { this.setWeather(weather); this.renderPanel(); };
        row.appendChild(b);
      }
      this.panelBody.appendChild(row);
      const night = button(this.settings.night ? Pn.nightOff : Pn.nightOn, 'night', 'g-pill');
      night.setAttribute('aria-pressed', String(this.settings.night));
      night.onclick = () => { this.toggleNight(); this.renderPanel(); };
      this.panelBody.appendChild(night);
      const names = button(this.settings.names ? Pn.namesOff : Pn.namesOn, 'fish', 'g-pill');
      names.setAttribute('aria-pressed', String(this.settings.names));
      names.onclick = () => this.toggleNames();
      this.panelBody.appendChild(names);
    }
  }

  private fishRow(f: any): HTMLElement {
    const Pn = COPY.koi.garden.panel;
    const row = el('div', 'g-fish');
    const ph = el('div', 'ph');
    const im = el('div', 'im');
    im.style.backgroundImage = `url("${this.fishPreview(f, 116, 68)}")`;
    ph.appendChild(im);
    const meta = el('div', 'meta');
    const nm = el('div', 'nm', f.name);
    nm.title = f.name;
    nm.style.cursor = 'pointer';
    nm.onclick = () => this.openNameDialog(f.name, (name) => { f.name = name; this.saveNow(); this.renderPanel(); });
    const sub = f.art
      ? fmt('garden.panel.drawnMeta', { by: f.art.by || Pn.unsigned, n: f.saved?.generation ?? 0 })
      : fmt('garden.panel.fishMeta', { palette: paletteLabel(f), temper: temperLabel(f), eaten: f.eaten || 0 });
    meta.append(nm, el('div', 'sub', sub));
    const acts = el('div', 'acts');
    const paint = button(Pn.paint, undefined, '');
    paint.onclick = () => this.openPaintDialog(f);
    acts.appendChild(paint);
    if (f.art) {
      // A drawn koi is not released: it goes back onto its paper page (and can come back).
      const back = button(Pn.takeBack, undefined, '');
      back.onclick = () => this.takeBack(f);
      acts.appendChild(back);
    } else {
      const rand = button(Pn.reroll, undefined, '');
      rand.onclick = () => { f.seed = Math.floor(Math.random() * 100000); f.spriteReady = false; this.uploadSprites(); this.saveNow(); this.renderPanel(); };
      const out = button(Pn.release, undefined, '');
      out.onclick = () => {
        if (this.sim.fish.length <= 1) { this.toast(COPY.koi.garden.toast.lastKoi); return; }
        const name = f.name;
        this.openConfirm(
          COPY.koi.garden.confirm.releaseKicker,
          fmt('garden.confirm.releaseTitle', { name }),
          COPY.koi.garden.confirm.releaseBody,
          COPY.koi.garden.confirm.releaseOk,
          COPY.koi.garden.confirm.cancel,
          () => {
            const at = this.sim.fish.indexOf(f);
            if (at < 0) return;
            this.sim.fish.splice(at, 1);
            this.sim.fish.forEach((x: any, i: number) => { x.spriteCell = undefined; x.spriteReady = false; });
            this.uploadSprites();
            this.pond.album.releases += 1;
            this.pond.album.releasedFish += 1;
            recordFirst(this.pond, 'firstRelease');
            this.saveNow();
            this.renderPanel();
            this.syncStatus();
            this.toast(fmt('garden.toast.released', { name }));
          },
          () => this.closePanel(),
        );
      };
      acts.append(rand, out);
    }
    row.append(ph, meta, acts);
    return row;
  }

  /** Drawn koi -> its paper page: out of the simulation, kept in the save with `album: true`. */
  private takeBack(f: any): void {
    if (this.sim.fish.length <= 1) { this.toast(COPY.koi.garden.toast.lastKoi); return; }
    const at = this.sim.fish.indexOf(f);
    if (at < 0) return;
    const saved: GardenFishSave = { ...(f.saved || {}), id: f.id, name: f.name, palette: f.palette, temper: f.temper, size: f.size, baseSize: f.baseSize, born: f.born, lastMeal: f.lastMeal, friend: f.friend, seed: f.seed, eaten: f.eaten, marks: Array.isArray(f.marks) ? f.marks.slice(0, 400) : [], art: f.art, album: true };
    if (f.saved?.generation !== undefined) saved.generation = f.saved.generation;
    this.sim.fish.splice(at, 1);
    this.sim.fish.forEach((x: any, i: number) => { x.spriteCell = undefined; x.spriteReady = false; });
    this.uploadSprites();
    this.pond.garden.fish = [...this.writeFish(), ...this.albumFish(), saved];
    this.saveNow();
    this.renderPanel();
    this.syncStatus();
    this.toast(COPY.koi.draw.toast.returned);
  }

  private reloadFrom(pond: PondSave): void {
    // Keep the same PondSave object (the site holds a reference to it): copy the fields over.
    Object.assign(this.pond, pond);
    this.pond.garden = pond.garden;
    this.pond.album = pond.album;
    this.pond.paper = pond.paper;
    this.settings = this.settingsFromPond();
    this.settings.quality = this.lod === 'low' ? 'eco' : 'high';
    if (this.renderer && this.scene) {
      const fish = this.fishFromPond();
      this.sim.fish.splice(0, this.sim.fish.length, ...fish);
      this.sim.fish.forEach((x: any) => { x.spriteCell = undefined; x.spriteReady = false; });
      this.scene.sim = this.sim;
      this.scene.layout(this.w, this.h);
      this.scene.setSeason(this.settings.season);
      this.scene.setLook(this.settings.weather, this.settings.night, undefined, this.settings, this.settings.night ? 1 : 0);
      this.scene.update(0, this.settings);
      this.audio?.configure(this.settings);
      if (this.settings.season !== this.currentSeason) void this.applySeason(this.settings.season);
      this.uploadSprites();
      this.syncStatus();
      this.syncDock();
      this.renderPanel();
    }
  }

  private downloadPond(): void {
    this.saveNow();
    const { name, text } = exportPondFile();
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    this.toast(COPY.koi.album.export.done);
  }

  // ── dialogs / preview / hand-paint ────────────────────────────────────────

  private fishPreview(fish: any, width: number, height: number): string {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    const s = Math.min(width * 0.68 / 96, height * 0.7 / 40);
    const sprite = this.fishSprite(fish);
    SCENE.drawKoi2D(ctx, { ...fish, phase: 1 }, sprite, this.sprites, width * 0.52, height * 0.5, -0.10, s, 0.1);
    return c.toDataURL('image/png');
  }

  private drawNames(): void {
    if (!this.settings.names) { this.labels?.remove(); return; }
    let host = this.labels;
    if (!host) {
      host = el('div');
      host.id = 'garden-labels';
      this.labels = host;
      this.root.appendChild(host);
    }
    host.replaceChildren();
    for (const f of this.sim.fish) {
      const label = el('i', undefined, f.name);
      label.style.left = `${(f.x * 100).toFixed(2)}%`;
      label.style.top = `${(f.y * 100).toFixed(2)}%`;
      host.appendChild(label);
    }
  }

  private openConfirm(kicker: string, title: string, body: string, okLabel: string, cancelLabel: string, onOk: () => void, onCancel: () => void): void {
    const dialog = document.getElementById('cast-card') as HTMLDialogElement;
    const cc = el('div', 'cc');
    cc.appendChild(el('p', 'k', kicker));
    cc.appendChild(el('h2', undefined, title));
    cc.appendChild(el('p', undefined, body));
    const actions = el('div', 'actions');
    const ok = button(okLabel, undefined, 'primary');
    ok.onclick = () => { dialog.close(); onOk(); };
    const cancel = button(cancelLabel, undefined, 'secondary');
    cancel.onclick = () => { dialog.close(); onCancel(); };
    actions.append(ok, cancel);
    cc.appendChild(actions);
    dialog.replaceChildren(cc);
    openDialog(dialog);
  }

  private openNameDialog(initial: string, onSave: (name: string) => void): void {
    openNameDialog(initial, onSave);
  }

  private openPaintDialog(fish: any): void {
    const dialog = document.getElementById('paint-dialog') as HTMLDialogElement;
    const Pd = COPY.koi.garden.paintDialog;
    const cc = el('div', 'cc');
    cc.appendChild(el('p', 'k', Pd.kicker));
    cc.appendChild(el('h2', undefined, fmt('garden.paintDialog.title', { name: fish.name })));
    const stage = el('div', 'fish-stage');
    const img = el('div', 'fish-img');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'fish-svg');
    svg.setAttribute('viewBox', '0 0 1000 1000');
    stage.append(img, svg);
    cc.appendChild(stage);
    const marks: Array<{ x: number; y: number; r: number; color: string }> = Array.isArray(fish.marks) ? fish.marks.map((m: any) => ({ ...m })) : [];
    const draw = () => {
      fish.marks = marks;
      img.style.backgroundImage = `url("${this.fishPreview(fish, 520, 250)}")`;
      svg.replaceChildren();
      for (const m of marks) {
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c.setAttribute('cx', String(500 + m.x * 5.2));
        c.setAttribute('cy', String(500 + m.y * 5.2));
        c.setAttribute('r', String(Math.max(2, m.r * 2.6)));
        c.setAttribute('fill', m.color);
        c.setAttribute('opacity', '.82');
        svg.appendChild(c);
      }
    };
    let painting = false;
    const brush = (event: PointerEvent) => {
      if (!painting) return;
      const box = stage.getBoundingClientRect();
      const x = ((event.clientX - box.left) / box.width - 0.5) * 96;
      const y = ((event.clientY - box.top) / box.height - 0.5) * 46;
      if (Math.abs(x) > 48 || Math.abs(y) > 22) return;
      if (marks.length >= 400) return;
      marks.push({ x, y, r: 3, color: colorInput.value });
      draw();
    };
    stage.addEventListener('pointerdown', (e) => {
      painting = true;
      try { stage.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer / CEF */ }
      brush(e);
    });
    stage.addEventListener('pointermove', brush);
    stage.addEventListener('pointerup', () => { painting = false; });
    stage.addEventListener('pointercancel', () => { painting = false; });
    const row = el('div', 'row');
    const colorInput = el('input') as HTMLInputElement;
    colorInput.type = 'color';
    colorInput.value = '#bc5036';
    const clear = button(Pd.clear, undefined, 'secondary');
    clear.onclick = () => { marks.length = 0; draw(); };
    row.append(colorInput, clear);
    cc.appendChild(row);
    const actions = el('div', 'actions');
    const save = button(Pd.save, undefined, 'primary');
    save.onclick = () => {
      fish.marks = marks;
      fish.spriteReady = false;
      this.uploadSprites();
      recordFirst(this.pond, 'firstPaint');
      this.saveNow();
      dialog.close();
      this.renderPanel();
      this.toast(Pd.saved);
    };
    const cancel = button(Pd.cancel, undefined, 'secondary');
    cancel.onclick = () => dialog.close();
    actions.append(save, cancel);
    cc.appendChild(actions);
    cc.appendChild(el('p', 'note', Pd.note));
    dialog.replaceChildren(cc);
    draw();
    openDialog(dialog);
  }
}

let lastHost: GardenHost | null = null;

/** Rename a koi: the shared `#name-dialog` (also used by the site for the Paper name tag). */
export function openNameDialog(initial: string, onSave: (name: string) => void): void {
  const dialog = document.getElementById('name-dialog') as HTMLDialogElement;
  const N = COPY.koi.garden.nameDialog;
  const cc = el('div', 'cc');
  cc.appendChild(el('p', 'k', N.kicker));
  cc.appendChild(el('h2', undefined, N.title));
  const row = el('div', 'row');
  const input = el('input') as HTMLInputElement;
  input.type = 'text';
  input.maxLength = 12;
  input.value = initial;
  input.setAttribute('aria-label', N.title);
  const rand = button(N.randomName, undefined, 'secondary');
  rand.onclick = () => { input.value = randomName(); };
  row.append(input, rand);
  cc.appendChild(row);
  const actions = el('div', 'actions');
  const save = button(N.save, undefined, 'primary');
  save.onclick = () => {
    const name = input.value.trim().slice(0, 12);
    if (!name) return;
    onSave(name);
    dialog.close();
  };
  const cancel = button(N.cancel, undefined, 'secondary');
  cancel.onclick = () => dialog.close();
  actions.append(save, cancel);
  cc.appendChild(actions);
  cc.appendChild(el('p', 'note', N.note));
  dialog.replaceChildren(cc);
  openDialog(dialog);
}

/** One toast for both rooms (`#garden-toast` lives outside the Garden shell). */
export function gardenToast(message: string): void {
  const node = document.getElementById('garden-toast');
  if (!node) return;
  node.textContent = message;
  node.classList.add('on');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => node.classList.remove('on'), 3300);
}

let toastTimer = 0;

/**
 * Host factory for `setKoiHost()`. `pond` is the site's PondSave object (shared by reference); `hooks` carry
 * the cues and the shared-state notifications back to the site.
 */
export function createGardenHost(pond: PondSave, hooks: GardenHooks): (env: KoiHostEnv) => KoiHost | null {
  return (env: KoiHostEnv): KoiHost | null => {
    if (lastHost && !lastHost.isDisposed) return lastHost;
    lastHost = new GardenHost(env, pond, hooks);
    return lastHost;
  };
}

/** The site switched rooms: tell the living host so sound, labels and the cast follow. */
export function gardenRoomChanged(room: 'paper' | 'garden'): void {
  lastHost?.setRoomActive(room === 'garden');
}

/** The living host, for the draw transition (the site drops the new koi where the ink landed). */
export function gardenHost(): GardenHost | null {
  return lastHost;
}

export type { WeatherWord };
