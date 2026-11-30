// Garden room: the MoYu pond adapted to the same single HTML as Paper.
//
// The vendored modules are IIFEs that publish `window.PondCore/Art/GL/Scene/Audio`.
// We deliberately do not ship MoYu's `app.js`: it owns `#world`, panels and a
// 100 KB DOM UI. Garden keeps the simulation, sprite painter, WebGL2 water and
// seasonal scene, and builds a much smaller room UI on top.
import '../../shared/parts-library/moyu/core.js';
import '../../shared/parts-library/moyu/art.js';
import '../../shared/parts-library/moyu/gl.js';
import '../../shared/parts-library/moyu/scene.js';
import '../../shared/parts-library/moyu/audio.js';

import { exportPondFile, importPondText, recordFirst, savePond, type GardenFishSave, type PondSave, type Season } from './pond-save';

declare const __KOI_ASSETS__: {
  readonly web: Record<Season, string>;
  readonly thumbs: Record<Season, string>;
  readonly sprites: { readonly lotus: string; readonly flora: string; readonly floraJson: any };
  readonly audio: Record<string, string>;
};

type GardenWeather = 'sunny' | 'cloudy' | 'rain' | 'snow';
type CastState = 'idle' | 'cast' | 'wait' | 'bite' | 'reel' | 'caught';

const P: any = (globalThis as any).PondCore;
const ART: any = (globalThis as any).PondArt;
const GL: any = (globalThis as any).PondGL;
const SCENE: any = (globalThis as any).PondScene;
const AUDIO: any = (globalThis as any).PondAudio;

const SEASON_LABEL: Record<Season, string> = {
  spring: '春 · 新叶',
  summer: '夏 · 荷风',
  autumn: '秋 · 红叶',
  winter: '冬 · 素池',
};
const WEATHER_LABEL: Record<GardenWeather, string> = {
  sunny: '晴',
  cloudy: '多云',
  rain: '雨',
  snow: '雪',
};
const TEMPER_LABEL: Record<string, string> = {
  greedy: '贪',
  timid: '怯',
  loner: '独',
  tame: '亲',
};
const TEMPER_NOTE: Record<string, string> = {
  greedy: '总第一个冲到食',
  timid: '一点动静就躲开',
  loner: '喜欢自己待着',
  tame: '爱凑在鱼群里',
};
const PALETTE_NAMES = ['红白', '大正三色', '黄金', '白写', '丹顶', '墨鲤', '纯红'];
const FIRST_LABEL: Record<string, string> = {
  visit: '第一次推门',
  firstCast: '第一次抛竿',
  firstKeep: '第一次留下一条鱼',
  firstRelease: '第一次放生',
  firstNight: '第一次月下观鱼',
  firstSnow: '第一次看雪落进池塘',
  firstPaint: '第一次给鱼手绘',
  firstImport: '第一次导入 pond.json',
  firstLantern: '第一次放河灯',
  spring: '春 · 新叶',
  summer: '夏 · 荷风',
  autumn: '秋 · 红叶',
  winter: '冬 · 素池',
  migrated: '从 MoYu 的旧池塘搬来',
  import: '从 pond.json 回来',
};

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

function fmtDate(raw: string | undefined): string {
  if (!raw) return '';
  const [iso, note] = raw.split('|');
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return note || raw;
  return `${d.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })} · ${note || ''}`;
}

/** The pond room. One renderer at a time; Paper is stopped by `attach.ts` when this runs. */
export class Garden {
  readonly canvas: HTMLCanvasElement;
  readonly pond: PondSave;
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
  private currentMask: HTMLCanvasElement | null = null;
  private settings: any;
  private active = false;
  private ready = false;
  private disposed = false;
  private raf = 0;
  private time = 0;
  private lastPaint = 0;
  private lastFrame = 0;
  private lastNames = 0;
  private lastSave = 0;
  private toastTimer = 0;
  private panelMode = '';
  private cast: any = null;
  private caught: any = null;
  private marksTarget: any = null;
  private marksCallback: ((marks: any[]) => void) | null = null;

  constructor(canvas: HTMLCanvasElement, root: HTMLElement, pond: PondSave) {
    this.canvas = canvas;
    this.root = root;
    this.pond = pond;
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
    this.canvas.addEventListener('pointerdown', (event) => {
      if (!this.active || !this.ready) return;
      if ((event.target as HTMLElement)?.closest?.('#garden-dock,#garden-panel,#cast-hud,button')) return;
      this.feedAt(event.clientX, event.clientY);
    });
  }

  private settingsFromPond(): any {
    const g = this.pond.garden;
    return {
      season: g.season,
      weather: g.weather,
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

  private buildStaticUi(): void {
    const title = document.getElementById('garden-eyebrow') as HTMLElement;
    title.textContent = 'MOYU · ONE POND';
    (document.getElementById('garden-title') as HTMLElement).textContent = 'Garden';
    (document.getElementById('garden-sub') as HTMLElement).textContent = '一池水，四时景，二十四尾锦鲤。没有倒计时，也没有失败。';

    const close = document.getElementById('garden-panel-close') as HTMLButtonElement;
    close.textContent = '×';
    close.addEventListener('click', () => this.closePanel());

    this.syncDock();
    this.syncStatus();
    this.buildCastHud();
    this.setCastState('idle');
    this.renderPanel();
  }

  private syncDock(): void {
    this.dock.replaceChildren();
    const defs: Array<[string, string, string, () => void]> = [
      ['feed', 'feed', '投喂', () => this.feedAtCenter()],
      ['cast', 'cast', '抛一竿', () => this.startCast()],
      ['fish', 'fish', '我的鱼', () => this.openPanel('fish')],
      ['album', 'album', 'Album', () => this.openPanel('album')],
      ['season', 'season', '四季', () => this.openPanel('season')],
      ['weather', 'weather', '天气', () => this.openPanel('weather')],
      ['night', 'night', this.settings.night ? '月色' : '夜色', () => this.toggleNight()],
      ['sound', this.settings.soundOn ? 'sound' : 'soundOff', this.settings.soundOn ? '声音' : '静音', () => this.toggleSound()],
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
    this.status.replaceChildren();
    const line = (text: string) => {
      const row = el('div');
      row.appendChild(el('i', 'dot'));
      const b = el('b', undefined, text);
      row.appendChild(b);
      return row;
    };
    const moon = SCENE.moonPhase(new Date());
    const count = this.sim ? this.sim.fish.length : (this.pond.garden.fish.length || 24);
    const season = this.settings.season as Season;
    const weather = this.settings.weather as GardenWeather;
    this.status.appendChild(line(`${SEASON_LABEL[season]} · ${WEATHER_LABEL[weather]} · ${this.settings.night ? '夜' : '昼'}`));
    this.status.appendChild(line(`${count} 尾锦鲤 · ${moon.name}`));
    const hint = el('div', undefined, this.settings.night ? '轻点月亮倒影，放一盏河灯' : '轻点水面，投下九粒鱼食');
    this.status.appendChild(hint);
  }

  private buildCastHud(): void {
    this.castHud.replaceChildren();
    const txt = el('span', 'txt');
    this.castHud.appendChild(txt);
    const bar = el('span', 'bar');
    const fill = el('i');
    bar.appendChild(fill);
    this.castHud.appendChild(bar);
    const act = button('抛竿', undefined, '') as HTMLButtonElement;
    act.id = 'cast-action';
    this.castHud.appendChild(act);
  }

  private setCastState(state: CastState): void {
    document.body.dataset.cast = state;
    const txt = this.castHud.querySelector('.txt') as HTMLElement | null;
    const bar = this.castHud.querySelector('.bar') as HTMLElement | null;
    const fill = this.castHud.querySelector('.bar i') as HTMLElement | null;
    const act = this.castHud.querySelector('#cast-action') as HTMLButtonElement | null;
    if (!txt || !act || !bar || !fill) return;
    this.castHud.style.display = state === 'idle' ? 'none' : 'flex';
    bar.style.display = state === 'reel' ? 'block' : 'none';
    act.disabled = false;
    if (state === 'idle') {
      txt.textContent = '';
      act.textContent = '抛竿';
      act.onclick = () => this.startCast();
      return;
    }
    if (state === 'cast') {
      txt.textContent = '竿梢一送，浮漂落向水面';
      act.textContent = '等';
      act.disabled = true;
    } else if (state === 'wait') {
      txt.textContent = '浮漂立住了。等一条鱼来，不必着急';
      act.textContent = '收竿';
      act.onclick = () => this.cancelCast();
    } else if (state === 'bite') {
      txt.textContent = '咬钩了。现在收线';
      act.textContent = '收线';
      act.onclick = () => this.reelOnce();
    } else if (state === 'reel') {
      txt.textContent = '别松手，再收两下';
      act.textContent = '收线';
      act.onclick = () => this.reelOnce();
      fill.style.width = `${Math.round((this.cast?.progress || 0) * 100)}%`;
    } else if (state === 'caught') {
      txt.textContent = '它上来了';
      act.textContent = '看看';
      act.onclick = () => this.showCastCard();
    }
  }

  /** Paper delegates its own name dialog to the same component. */
  async promptName(initial: string, onSave: (name: string) => void): Promise<void> {
    this.openNameDialog(initial, onSave);
  }

  async resume(): Promise<void> {
    if (this.disposed) return;
    this.active = true;
    if (!this.ready) {
      document.body.dataset.gardenLoading = 'on';
      try { await this.init(); } catch (error) {
        delete document.body.dataset.gardenLoading;
        this.toast(`Garden 启动失败：${error instanceof MessageEvent ? '素材读取失败' : String(error)}`);
        throw error;
      }
      delete document.body.dataset.gardenLoading;
    }
    this.ready = true;
    if (recordFirst(this.pond, this.settings.season, `第一次看见${SEASON_LABEL[this.settings.season as Season]}`)) this.saveNow();
    this.audio?.configure(this.settings);
    if (this.settings.soundOn) {
      void Promise.resolve(this.audio?.setActive(true)).then((active) => {
        if (!active) {
          this.settings.soundOn = false;
          this.pond.garden.sound = false;
          this.saveNow();
          this.syncDock();
        }
      }).catch(() => {
        this.settings.soundOn = false;
        this.pond.garden.sound = false;
        this.saveNow();
        this.syncDock();
      });
    }
    this.resize();
    this.lastPaint = 0;
    this.loop(performance.now());
  }

  pause(): void {
    this.active = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.audio?.active) void this.audio.setActive(false);
    this.saveNow();
  }

  dispose(): void {
    this.disposed = true;
    this.pause();
    try { this.renderer?.dispose?.(); } catch { /* context may already be gone */ }
    this.renderer = null;
  }

  private async init(): Promise<void> {
    if (this.ready) return;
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
    if (lotus) Object.assign(this.sprites, ART.originalLotusSprites(lotus));
    const flora = await this.loadImage(this.assets.sprites.flora).catch(() => null);
    if (flora) Object.assign(this.sprites, ART.driftingSprites(flora, this.assets.sprites.floraJson));

    const fish = this.fishFromPond();
    this.sim = new P.PondSimulation(fish, Math.max(1, this.canvas.clientWidth || innerWidth), Math.max(1, this.canvas.clientHeight || innerHeight), Math.random);
    const { image, mask } = await this.ensureBackground(this.settings.season);
    this.renderer = GL.createRenderer(this.canvas, image, this.sprites, () => {
      this.toast('水面上下文丢失，正在回到 2D 兜底');
    }, mask, { width: P.POND_MAP.width, height: P.POND_MAP.height }, false);
    if (!this.renderer) throw new Error('当前浏览器无法绘制池塘');
    this.scene = new SCENE.PondScene(this.renderer, this.sim, Math.random);
    this.scene.setSeason(this.settings.season);
    this.currentSeason = this.settings.season;
    this.currentMask = mask;
    this.resize();
    if (this.settings.night) this.scene.setNightWindow?.(Date.now() - 1, Date.now() + 1);
    else this.scene.setNightWindow?.(null, null);
    this.scene.update(0, this.settings);
    this.scene.setLook(this.settings.weather, this.settings.night, undefined, this.settings, this.settings.night ? 1 : 0);
    for (let i = 0; i < 18; i += 1) this.sim.step(1 / 30, 1);
    this.scene.layout(this.width, this.height);
    this.uploadSprites();
    this.audio = new AUDIO.PondAudio();
    this.audio.configure(this.settings);
    this.ready = true;
    this.syncStatus();
  }

  private fishFromPond(): any[] {
    const saved = this.pond.garden.fish;
    if (Array.isArray(saved) && saved.length) {
      const sanitized = P.sanitizeSave({ fish: saved, settings: {}, daily: {} });
      if (sanitized?.fish?.length) return sanitized.fish;
    }
    return Array.from({ length: 24 }, (_, i) => {
      const f = P.createFish(i, P.randomSeed(i * 7 + 3));
      f.id = `koi-${i + 1}`;
      return f;
    });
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

  private get width(): number { return Math.max(1, this.canvas.clientWidth || this.canvas.width || innerWidth); }
  private get height(): number { return Math.max(1, this.canvas.clientHeight || this.canvas.height || innerHeight); }

  resize(): void {
    if (!this.renderer) return;
    const w = this.width;
    const h = this.height;
    const dpr = Math.min(2, Math.max(1, devicePixelRatio || 1));
    this.sim.width = w;
    this.sim.height = h;
    this.sim.scale = Math.max(0.62, Math.min(1.25, Math.min(w, h) / 720));
    this.renderer.resize(w, h, dpr, 'high', 'auto');
    if (this.scene) this.scene.layout(w, h);
    this.castLayer.setAttribute('viewBox', `0 0 ${w} ${h}`);
    this.syncCastGeometry();
  }

  private loop(now: number): void {
    if (!this.active || this.disposed) return;
    this.raf = requestAnimationFrame((t) => this.loop(t));
    const interval = (innerWidth < 760 ? 1000 / 30 : 1000 / 60);
    if (now - this.lastPaint < interval - 1) return;
    this.lastPaint = now;
    this.paint(now);
  }

  private paint(now: number): void {
    if (!this.ready || !this.renderer || !this.scene || document.hidden) return;
    const dt = this.lastFrame ? Math.min(0.05, (now - this.lastFrame) / 1000) : 0.016;
    this.lastFrame = now;
    this.time += dt;
    const eaten = this.sim.totalEaten;
    this.sim.step(dt, 1);
    const events = this.sim.events;
    for (const e of events) {
      if (e.type === 'eat') {
        this.scene.drop(e.x, e.y, 5 * this.scene.scale, 0.3);
        if (this.audio?.active) this.audio.gulp();
      }
    }
    events.length = 0;
    this.scene.setLook(this.settings.weather, this.settings.night, dt, this.settings, this.settings.night ? 1 : 0);
    this.scene.update(dt, this.settings);
    this.scene.draw(this.settings);
    this.renderer.render(this.time, dt, this.scene.look);
    if (eaten !== this.sim.totalEaten) this.scheduleSave();
    this.updateCast(now);
    if (this.settings.names && now - this.lastNames > 420) {
      this.lastNames = now;
      this.drawNames();
    }
    if (now - this.lastSave > 30000) this.saveNow();
  }

  private drawNames(): void {
    // Names are painted by CSS labels over the water, not into the GL texture.
    // Remove stale labels is cheap; rebuild only when a koi moves enough to matter.
    const old = document.getElementById('garden-labels');
    if (!this.settings.names) { old?.remove(); return; }
    let host = old as HTMLElement | null;
    if (!host) {
      host = el('div');
      host.id = 'garden-labels';
      host.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:3';
      this.root.appendChild(host);
    }
    host.replaceChildren();
    for (const f of this.sim.fish) {
      const label = el('i', undefined, f.name);
      label.style.cssText = `position:absolute;left:${f.x * 100}%;top:${f.y * 100}%;transform:translate(-50%,-140%);font:10px/1 ui-monospace,Menlo,"PingFang SC",monospace;color:#f8f4df;background:rgba(12,18,16,.58);border:1px solid rgba(245,240,220,.18);border-radius:999px;padding:3px 6px;white-space:nowrap;letter-spacing:.04em;text-shadow:0 1px 3px rgba(0,0,0,.4)`;
      host.appendChild(label);
    }
  }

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
    const marks = f.marks || [];
    let h = marks.length;
    for (const m of marks) h = (h * 31 + Math.round(m.x * 10) * 7 + Math.round(m.y * 10) * 13 + Math.round(m.r * 17) + parseInt(String(m.color).slice(1), 16)) | 0;
    return `${f.palette}:${f.seed}:${h}`;
  }

  private fishSprite(f: any): HTMLCanvasElement {
    const key = this.keyFor(f);
    let c = this.spriteCache.get(key);
    if (!c) {
      c = ART.fishSprite(f, GL.FISH_PPU || 3.5) as HTMLCanvasElement;
      this.spriteCache.set(key, c);
      if (this.spriteCache.size > 120) {
        const first = this.spriteCache.keys().next().value;
        if (first) this.spriteCache.delete(first);
      }
    }
    return c;
  }

  private scheduleSave(): void {
    if (this.lastSave && performance.now() - this.lastSave < 500) return;
    window.setTimeout(() => this.saveNow(), 350);
  }

  private writeFish(): GardenFishSave[] {
    return this.sim.fish.map((f: any) => ({
      id: f.id,
      name: String(f.name || '未名').slice(0, 12),
      palette: f.palette,
      temper: f.temper,
      size: f.size,
      baseSize: f.baseSize,
      growthBase: f.growthBase,
      born: f.born,
      lastMeal: f.lastMeal,
      friend: f.friend,
      seed: f.seed,
      eaten: f.eaten,
      marks: Array.isArray(f.marks) ? f.marks.slice(0, 400) : [],
    }));
  }

  saveNow(): void {
    if (!this.sim) return;
    this.lastSave = performance.now();
    this.pond.garden.season = this.settings.season;
    this.pond.garden.weather = this.settings.weather;
    this.pond.garden.night = !!this.settings.night;
    this.pond.garden.names = !!this.settings.names;
    this.pond.garden.turtles = !!this.settings.turtles;
    this.pond.garden.crabs = !!this.settings.crabs;
    this.pond.garden.butterflies = !!this.settings.butterflies;
    this.pond.garden.sound = !!this.settings.soundOn;
    this.pond.garden.fish = this.writeFish();
    savePond(this.pond);
  }

  // ── pond interactions ─────────────────────────────────────────────────────
  private fishAt(x: number, y: number): any | null {
    let best: any = null;
    let bestD = Infinity;
    for (const f of this.sim.fish) {
      const d = Math.hypot(f.x * this.width - x, f.y * this.height - y);
      const r = 40 * (f.size || 0.8) * this.sim.scale;
      if (d < r && d < bestD) { bestD = d; best = f; }
    }
    return best;
  }

  private feedAtCenter(): void {
    if (!this.sim) return;
    const x = this.width * 0.52;
    const y = this.height * 0.54;
    this.feedAt(x, y);
  }

  private feedAt(x: number, y: number): void {
    if (!this.sim || !this.scene) return;
    if (this.cast && this.cast.state !== 'idle' && this.cast.state !== 'caught') {
      if (this.cast.state === 'bite') this.reelOnce();
      return;
    }
    this.scene.glimmer?.(x, y, 1.1);
    if (this.scene.touchSeasons?.(x, y)) {
      if (this.audio?.active) this.audio.tap();
      return;
    }
    if (this.settings.night && this.scene.moonLanternSpot?.(x, y)) {
      if (this.scene.releaseLantern?.(x, y)) {
        recordFirst(this.pond, 'firstLantern', '第一次放河灯');
        this.saveNow();
        if (this.audio?.active) this.audio.tap();
        this.toast('河灯顺着月光漂出去了');
      }
      return;
    }
    const fish = this.fishAt(x, y);
    if (fish) {
      this.scene.startle?.(x, y);
      this.sim.scare(x, y, 170 * this.scene.scale, 1);
      this.scene.drop(x, y, 9 * this.scene.scale, 0.9);
      if (this.audio?.active) this.audio.tap();
      this.toast(`${fish.name} 被吓了一跳，摆尾游开了`);
      return;
    }
    const p = this.sim.habitat?.project(x, y, 26 * this.scene.scale);
    if (!p || !this.sim.isWater(p[0], p[1], 4)) {
      this.toast('那里是岸。把鱼食落在水里。');
      return;
    }
    if (this.sim.feed(p[0], p[1], 9)) {
      this.scene.drop(p[0], p[1], 7 * this.scene.scale, 0.5);
      for (const food of this.sim.food.slice(-9)) this.scene.drop(food.x, food.y, 3 * this.scene.scale, 0.22);
      if (this.audio?.active) this.audio.plop();
      this.toast('九粒鱼食落在水面，鱼儿慢慢围过来');
      this.scheduleSave();
    } else {
      this.toast('鱼食还没吃完，让小鱼慢慢享用吧');
    }
  }

  private toggleNight(): void {
    this.settings.night = !this.settings.night;
    if (this.settings.night) this.scene?.setNightWindow?.(Date.now() - 1, Date.now() + 1);
    else this.scene?.setNightWindow?.(null, null);
    this.scene?.update(0, this.settings);
    if (this.settings.night) recordFirst(this.pond, 'firstNight', '月色落进池塘');
    this.audio?.configure(this.settings);
    this.syncDock();
    this.syncStatus();
    this.toast(this.settings.night ? '月色上来了。轻点月亮倒影，可以放一盏河灯' : '天光回来了');
    this.saveNow();
  }

  private async toggleSound(): Promise<void> {
    const wanted = !this.settings.soundOn;
    this.settings.soundOn = wanted;
    this.pond.garden.sound = wanted;
    this.audio?.configure(this.settings);
    try {
      await this.audio?.setActive(wanted);
      this.syncDock();
      this.saveNow();
      this.toast(wanted ? `水声、风声和鸟鸣已经打开` : '池塘安静下来了');
    } catch {
      this.settings.soundOn = !wanted;
      this.pond.garden.sound = !wanted;
      this.audio?.configure(this.settings);
      this.toast('浏览器没有放行声音。点一下页面再试，或继续无声看水。');
    }
  }

  async setSeason(season: Season): Promise<void> {
    if (!this.ready) { this.settings.season = season; this.pond.garden.season = season; return; }
    if (season === this.currentSeason) return;
    const previous = this.currentSeason;
    this.settings.season = season;
    this.pond.garden.season = season;
    try {
      const { image, mask } = await this.ensureBackground(season);
      this.renderer?.setBackground(image, mask, true);
      this.currentSeason = season;
      this.currentMask = mask;
      this.scene?.setSeason(season);
      this.scene?.layout(this.width, this.height);
      this.scene?.update(0, this.settings);
      this.scene?.setLook(this.settings.weather, this.settings.night, undefined, this.settings, this.settings.night ? 1 : 0);
      this.sim.fish.forEach((f: any) => { f.spriteReady = false; });
      this.uploadSprites();
      recordFirst(this.pond, season, `第一次看见${SEASON_LABEL[season]}`);
      this.audio?.configure(this.settings);
      this.syncStatus();
      this.saveNow();
      this.toast(`换上了${SEASON_LABEL[season]}`);
    } catch {
      this.settings.season = previous ?? 'spring';
      this.pond.garden.season = previous ?? 'spring';
      this.scene?.setSeason(previous ?? 'spring');
      this.toast('这一季景色没有加载出来，先留在原来的池塘');
    }
  }

  setWeather(weather: GardenWeather): void {
    this.settings.weather = weather;
    this.pond.garden.weather = weather;
    if (weather === 'snow') recordFirst(this.pond, 'firstSnow', '雪落进池塘');
    this.scene?.setLook(weather, this.settings.night, undefined, this.settings, this.settings.night ? 1 : 0);
    this.scene?.update(0, this.settings);
    this.audio?.configure(this.settings);
    this.syncStatus();
    this.saveNow();
    this.toast(`天气：${WEATHER_LABEL[weather]}`);
  }

  // ── One Cast ───────────────────────────────────────────────────────────────
  startCast(): void {
    if (!this.ready || !this.sim) return;
    if (this.cast && ['cast', 'wait', 'bite', 'reel'].includes(this.cast.state)) return;
    const target = this.pickCastTarget();
    if (!target) { this.toast('水面上找不到一个合适的落点'); return; }
    const rod = { x: this.width * 0.82, y: this.height * 0.73 };
    this.cast = { state: 'cast', rod, target, t0: performance.now(), progress: 0, bob: { ...rod }, fish: null, bites: 0 };
    this.pond.album.casts += 1;
    this.pond.album.lastCastAt = Date.now();
    recordFirst(this.pond, 'firstCast', '第一次把竿送出去');
    this.saveNow();
    this.setCastState('cast');
    this.syncCastGeometry();
  }

  private pickCastTarget(): { x: number; y: number } | null {
    for (let i = 0; i < 40; i += 1) {
      const x = this.width * (0.2 + Math.random() * 0.62);
      const y = this.height * (0.22 + Math.random() * 0.52);
      const safe = this.sim.habitat?.project(x, y, 22 * this.sim.scale) || [x, y];
      if (this.sim.isWater(safe[0], safe[1], 12)) return { x: safe[0], y: safe[1] };
    }
    return { x: this.width * 0.5, y: this.height * 0.55 };
  }

  private cancelCast(): void {
    this.cast = null;
    this.setCastState('idle');
    this.castPath.setAttribute('d', '');
    this.castBobber.setAttribute('transform', 'translate(-100,-100)');
    this.toast('收竿了。水面又静下来。');
  }

  private updateCast(now: number): void {
    if (!this.cast || !this.scene) return;
    const c = this.cast;
    if (c.state === 'cast') {
      const t = Math.min(1, (now - c.t0) / 680);
      const e = 1 - (1 - t) * (1 - t);
      c.bob.x = c.rod.x + (c.target.x - c.rod.x) * e;
      c.bob.y = c.rod.y + (c.target.y - c.rod.y) * e - Math.sin(Math.PI * t) * 90;
      if (t >= 1) {
        c.bob.x = c.target.x;
        c.bob.y = c.target.y;
        c.state = 'wait';
        c.biteAt = now + 2400 + Math.random() * 4800;
        this.scene.drop(c.target.x, c.target.y, 9 * this.scene.scale, 0.55);
        this.setCastState('wait');
      }
    } else if (c.state === 'wait') {
      c.bob.y = c.target.y + Math.sin(now / 620) * 2.2;
      if (now >= c.biteAt) {
        c.state = 'bite';
        c.biteUntil = now + 2600;
        this.scene.drop(c.target.x, c.target.y, 12 * this.scene.scale, 0.75);
        if (this.audio?.active) this.audio.tap();
        this.toast('浮漂沉了一下。收线。');
        this.setCastState('bite');
      }
    } else if (c.state === 'bite') {
      c.bob.y = c.target.y + 4.5 + Math.sin(now / 90) * 1.4;
      if (now >= c.biteUntil) {
        this.cast = null;
        this.setCastState('idle');
        this.toast('它把饵吐了。没关系，再抛一竿。');
      }
    } else if (c.state === 'reel') {
      c.bob.y = c.target.y + 3 + Math.sin(now / 65) * 2;
      if (now - c.reelAt > 12000) {
        this.cast = null;
        this.setCastState('idle');
        this.toast('线松了，它溜走了。没有损失，再抛一竿。');
      }
    }
    this.syncCastGeometry();
  }

  private syncCastGeometry(): void {
    if (!this.cast) {
      this.castPath.setAttribute('d', '');
      this.castBobber.setAttribute('transform', 'translate(-100,-100)');
      return;
    }
    const c = this.cast;
    const bob = c.bob;
    const rod = c.rod;
    const cx = (rod.x + bob.x) / 2;
    const cy = Math.min(rod.y, bob.y) - 48;
    this.castPath.setAttribute('d', `M ${rod.x.toFixed(1)} ${rod.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${bob.x.toFixed(1)} ${bob.y.toFixed(1)}`);
    this.castBobber.setAttribute('transform', `translate(${bob.x.toFixed(1)},${bob.y.toFixed(1)})`);
  }

  private reelOnce(): void {
    if (!this.cast || this.cast.state !== 'bite' && this.cast.state !== 'reel') return;
    const c = this.cast;
    if (c.state === 'bite') {
      c.state = 'reel';
      c.progress = 0.08;
      c.reelAt = performance.now();
      c.fish = P.createFish(c.fishIndex || this.sim.fish.length + 3, P.randomSeed(Date.now() & 0xffff));
      c.fish.palette = Math.floor(Math.random() * 7);
      c.fish.seed = Math.floor(Math.random() * 100000);
      c.fish.size = 0.78 + Math.random() * 0.22;
      c.fish.baseSize = c.fish.size;
      c.fish.name = c.fish.name || '一尾';
      this.scene.drop(c.target.x, c.target.y, 14 * this.scene.scale, 0.8);
      if (this.audio?.active) this.audio.gulp();
      this.setCastState('reel');
    } else {
      c.progress = Math.min(1, c.progress + 0.46);
      const fill = this.castHud.querySelector('.bar i') as HTMLElement | null;
      if (fill) fill.style.width = `${Math.round(c.progress * 100)}%`;
      this.scene.drop(c.target.x, c.target.y, 10 * this.scene.scale, 0.5);
      if (this.audio?.active) this.audio.tap();
      if (c.progress >= 1) {
        c.state = 'caught';
        this.caught = c.fish;
        this.setCastState('caught');
        this.showCastCard();
      }
    }
  }

  private showCastCard(): void {
    if (!this.caught) return;
    const dialog = document.getElementById('cast-card') as HTMLDialogElement;
    const fish = this.caught;
    const cc = el('div', 'cc');
    cc.appendChild(el('p', 'k', 'ONE CAST · 你钓上来一条'));
    cc.appendChild(el('h2', undefined, fish.name || '一尾锦鲤'));
    const stage = el('div', 'fish-stage');
    const img = el('div', 'fish-img');
    stage.appendChild(img);
    cc.appendChild(stage);
    const nameRow = el('div', 'row');
    const input = el('input') as HTMLInputElement;
    input.type = 'text';
    input.maxLength = 12;
    input.placeholder = '给它起个名字';
    input.value = fish.name || '';
    const randomName = button('换个名字', undefined, 'secondary');
    randomName.onclick = () => {
      const names = ['小满', '锦时', '丹朱', '听雨', '白露', '金盏', '青禾', '望舒', '知秋', '浮玉', '映月', '点绛', '春水', '琥珀', '松墨', '桃夭', '长安', '涟漪', '拾光', '朝露', '小暑', '如意', '团团'];
      input.value = names[Math.floor(Math.random() * names.length)];
    };
    nameRow.append(input, randomName);
    cc.appendChild(nameRow);
    const pal = el('div', 'pal');
    for (let i = 0; i < 7; i += 1) {
      const sw = el('button', 'sw') as HTMLButtonElement;
      sw.type = 'button';
      sw.style.background = P.PALETTES[i].spot;
      sw.setAttribute('aria-pressed', String(fish.palette === i));
      sw.onclick = () => {
        fish.palette = i;
        for (const other of Array.from(pal.children)) other.setAttribute('aria-pressed', String(other === sw));
        img.style.backgroundImage = `url("${this.fishPreview(fish, 560, 230)}")`;
      };
      pal.appendChild(sw);
    }
    cc.appendChild(pal);
    const actions = el('div', 'actions');
    const keep = button('留在池塘', undefined, 'primary');
    keep.disabled = this.sim.fish.length >= 60;
    const release = button('放生', undefined, 'secondary');
    keep.onclick = () => {
      if (this.sim.fish.length >= 60) { this.toast('池塘最多容纳 60 尾锦鲤；这一尾只能放生'); return; }
      fish.name = (input.value.trim() || fish.name || '一尾').slice(0, 12);
      fish.id = `koi-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      fish.born = Date.now();
      this.sim.fish.push(fish);
      this.uploadSprites();
      this.pond.album.keeps += 1;
      recordFirst(this.pond, 'firstKeep', `${fish.name} 留了下来`);
      this.saveNow();
      this.cast = null;
      this.caught = null;
      dialog.close();
      this.setCastState('idle');
      this.syncStatus();
      this.toast(`${fish.name} 游进了池塘`);
    };
    release.onclick = () => {
      this.pond.album.releases += 1;
      this.pond.album.releasedFish += 1;
      recordFirst(this.pond, 'firstRelease', '第一次把鱼放回水里');
      this.saveNow();
      this.cast = null;
      this.caught = null;
      dialog.close();
      this.setCastState('idle');
      this.toast('你把它放回水里。它摆了一下尾，游远了。');
    };
    actions.append(keep, release);
    cc.appendChild(actions);
    const note = el('p', 'note', `池塘 ${this.sim.fish.length}/60 尾 · 不上锁，不扣体力，也没有倒计时。`);
    cc.appendChild(note);
    dialog.replaceChildren(cc);
    img.style.backgroundImage = `url("${this.fishPreview(fish, 560, 230)}")`;
    this.openDialog(dialog);
  }

  // ── fish album / firsts ───────────────────────────────────────────────────
  private openPanel(mode: string): void {
    this.panelMode = mode;
    this.panel.hidden = false;
    this.renderPanel();
  }

  private closePanel(): void {
    this.panel.hidden = true;
    this.panelMode = '';
  }

  private renderPanel(): void {
    if (this.panel.hidden) return;
    this.panelBody.replaceChildren();
    if (this.panelMode === 'fish') {
      this.panelKicker.textContent = 'MY LITTLE FRIENDS';
      this.panelTitle.textContent = '我的鱼';
      this.panelBody.appendChild(el('p', undefined, `池塘里现在有 ${this.sim?.fish.length ?? 0} 尾锦鲤。点名字可以改名，点“绘”可以在鱼身上画几笔。`));
      const list = el('div', 'g-list');
      const fish = this.sim?.fish || [];
      if (!fish.length) list.appendChild(el('div', 'g-empty', '还没有鱼。去抛一竿，或者从 pond.json 导入。'));
      for (const f of fish) {
        const row = el('div', 'g-fish');
        const ph = el('div', 'ph');
        const im = el('div', 'im');
        im.style.backgroundImage = `url("${this.fishPreview(f, 116, 68)}")`;
        ph.appendChild(im);
        const meta = el('div', 'meta');
        const nm = el('div', 'nm', f.name);
        nm.title = f.name;
        nm.style.cursor = 'pointer';
        nm.onclick = () => this.openNameDialog(f.name, (name) => { f.name = name; this.saveNow(); this.renderPanel(); this.syncStatus(); });
        const sub = el('div', 'sub', `${PALETTE_NAMES[f.palette] || '锦鲤'} · ${TEMPER_LABEL[f.temper] || '随缘'} · 吃过 ${f.eaten || 0} 粒`);
        meta.append(nm, sub);
        const acts = el('div', 'acts');
        const draw = button('绘', undefined, '');
        draw.className = '';
        draw.style.cssText = 'appearance:none;border:0;background:rgba(55,73,64,.07);border-radius:6px;padding:5px 6px;color:rgba(38,51,45,.7);font:10px/1 ui-monospace,Menlo,"PingFang SC",monospace;cursor:pointer';
        draw.onclick = () => this.openPaintDialog(f);
        const rand = button('换', undefined, '');
        rand.style.cssText = draw.style.cssText;
        rand.onclick = () => { f.seed = Math.floor(Math.random() * 100000); f.spriteReady = false; this.uploadSprites(); this.saveNow(); this.renderPanel(); };
        const out = button('放', undefined, '');
        out.style.cssText = draw.style.cssText;
        out.onclick = () => {
          if (this.sim.fish.length <= 1) { this.toast('至少留一尾鱼在池塘里'); return; }
          this.sim.fish.splice(this.sim.fish.indexOf(f), 1);
          this.sim.fish.forEach((x: any, i: number) => { x.spriteCell = undefined; });
          this.uploadSprites();
          this.pond.album.releases += 1;
          this.pond.album.releasedFish += 1;
          recordFirst(this.pond, 'firstRelease', '第一次把鱼放回水里');
          this.saveNow(); this.renderPanel(); this.syncStatus();
          this.toast(`${f.name} 回到了水里`);
        };
        acts.append(draw, rand, out);
        row.append(ph, meta, acts);
        list.appendChild(row);
      }
      this.panelBody.appendChild(list);
    } else if (this.panelMode === 'album') {
      this.panelKicker.textContent = 'POND ALBUM';
      this.panelTitle.textContent = 'Album';
      this.panelBody.appendChild(el('p', undefined, '不是图鉴，也不催你收集。这里只记下已经发生的事。'));
      const stats = el('div', 'g-stats');
      for (const [n, label] of [[this.sim?.fish.length ?? 0, '尾鱼'], [this.pond.album.casts, '次抛竿'], [this.pond.album.keeps, '次留下'], [this.pond.album.releases, '次放生'], [this.pond.album.releasedFish, '尾放回'], [Object.keys(this.pond.album.firsts).length, '个第一次']] as Array<[number, string]>) {
        const s = el('div', 'g-stat');
        s.append(el('b', undefined, String(n)), el('span', undefined, label));
        stats.appendChild(s);
      }
      this.panelBody.appendChild(stats);
      this.panelBody.appendChild(el('h4', undefined, 'FIRSTS'));
      const firsts = el('div', 'g-firsts');
      let firstIndex = 0;
      for (const [key, value] of Object.entries(this.pond.album.firsts)) {
        firstIndex += 1;
        const row = el('div', 'g-first');
        row.appendChild(el('div', 'no', String(firstIndex).padStart(2, '0')));
        const t = el('div');
        t.appendChild(el('div', 't', FIRST_LABEL[key] || key));
        t.appendChild(el('div', 'd', fmtDate(value)));
        row.appendChild(t);
        firsts.appendChild(row);
      }
      if (!firsts.children.length) firsts.appendChild(el('div', 'g-empty', '还没有第一次。抛一竿，或等一场雪。'));
      this.panelBody.appendChild(firsts);
      this.panelBody.appendChild(el('h4', undefined, 'FOOD RANK'));
      const rank = [...(this.sim?.fish || [])].sort((a, b) => (b.eaten || 0) - (a.eaten || 0)).slice(0, 6);
      const rankList = el('div', 'g-list');
      for (const f of rank) {
        const row = el('div', 'g-fish');
        row.appendChild(el('div', 'nm', `${f.name} · ${f.eaten || 0} 粒`));
        rankList.appendChild(row);
      }
      this.panelBody.appendChild(rankList);
      this.panelBody.appendChild(el('h4', undefined, 'PORTABLE POND'));
      const acts = el('div', 'g-panel-actions');
      const exp = button('导出 pond.json', 'export', 'g-action');
      exp.onclick = () => this.downloadPond();
      const imp = button('导入 pond.json', 'import', 'g-action ghost');
      const file = el('input') as HTMLInputElement;
      file.type = 'file';
      file.accept = 'application/json,.json';
      file.style.display = 'none';
      file.onchange = () => {
        const f = file.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          const text = String(reader.result || '');
          try {
            const obj = JSON.parse(text);
            const normal = P.sanitizeSave({ fish: obj.garden?.fish || obj.fish || [], settings: {}, daily: {} });
            if (!normal?.fish?.length) throw new Error('没有可用的鱼记录');
            const res = importPondText(text);
            if (!res.ok) { this.toast(res.error); return; }
            this.reloadFrom(res.pond);
            this.toast('pond.json 已导入，池塘重新接上');
          } catch (error) {
            this.toast(`导入失败：${String(error)}`);
          }
        };
        reader.readAsText(f);
      };
      imp.onclick = () => file.click();
      acts.append(exp, imp, file);
      this.panelBody.appendChild(acts);
      const credit = el('p', 'g-credit', 'Artwork / simulation: MoYu (YYTT20261026), adapted. Water & field recordings: jackthemurray (CC0), Shyamal (CC0), Gravity Sound — “Leaves in the Wind”, CC BY 4.0.');
      this.panelBody.appendChild(credit);
    } else if (this.panelMode === 'season') {
      this.panelKicker.textContent = 'FOUR SEASONS';
      this.panelTitle.textContent = '换一季';
      this.panelBody.appendChild(el('p', undefined, '季节只换画、换光、换水里的花叶；鱼还是同一池鱼。'));
      const grid = el('div', 'g-season');
      for (const season of ['spring', 'summer', 'autumn', 'winter'] as Season[]) {
        const b = el('button') as HTMLButtonElement;
        b.type = 'button';
        b.setAttribute('aria-pressed', String(this.settings.season === season));
        const bg = el('div', 'bg');
        bg.style.backgroundImage = `url("${this.assets.thumbs[season]}")`;
        const sh = el('div', 'sh');
        const lb = el('div', 'lb', SEASON_LABEL[season]);
        b.append(bg, sh, lb);
        b.onclick = () => { void this.setSeason(season); this.renderPanel(); };
        grid.appendChild(b);
      }
      this.panelBody.appendChild(grid);
    } else if (this.panelMode === 'weather') {
      this.panelKicker.textContent = 'WEATHER WITHOUT FAILURE';
      this.panelTitle.textContent = '天气';
      this.panelBody.appendChild(el('p', undefined, '没有倒计时，也不会因为下雨或下雪扣掉什么。只是换一种看水的方式。'));
      const row = el('div', 'g-pill-row');
      for (const weather of ['sunny', 'cloudy', 'rain', 'snow'] as GardenWeather[]) {
        const b = button(WEATHER_LABEL[weather], undefined, 'g-pill');
        b.setAttribute('aria-pressed', String(this.settings.weather === weather));
        b.onclick = () => { this.setWeather(weather); this.renderPanel(); };
        row.appendChild(b);
      }
      this.panelBody.appendChild(row);
      const night = button(this.settings.night ? '收起月色' : '月下观鱼', 'night', 'g-pill');
      night.setAttribute('aria-pressed', String(this.settings.night));
      night.onclick = () => { this.toggleNight(); this.renderPanel(); };
      this.panelBody.appendChild(night);
      const names = button(this.settings.names ? '名字：开' : '名字：关', 'fish', 'g-pill');
      names.setAttribute('aria-pressed', String(this.settings.names));
      names.onclick = () => { this.settings.names = !this.settings.names; this.pond.garden.names = this.settings.names; this.saveNow(); this.renderPanel(); };
      this.panelBody.appendChild(names);
    }
  }

  private reloadFrom(pond: PondSave): void {
    Object.assign(this.pond, pond);
    Object.assign(this.pond.garden, pond.garden);
    Object.assign(this.pond.album, pond.album);
    this.settings = this.settingsFromPond();
    // Rebuilding the scene is safest after an import; the old renderer is kept but re-pointed.
    if (this.renderer && this.scene) {
      this.scene.sim = this.sim;
      const fish = this.fishFromPond();
      this.sim.fish.splice(0, this.sim.fish.length, ...fish);
      this.scene.layout(this.width, this.height);
      this.scene.setSeason(this.settings.season);
      this.scene.setLook(this.settings.weather, this.settings.night, undefined, this.settings, this.settings.night ? 1 : 0);
      this.scene.update(0, this.settings);
      this.audio?.configure(this.settings);
      if (this.ready && this.settings.season !== this.currentSeason) void this.setSeason(this.settings.season);
      this.uploadSprites();
      this.syncStatus();
      this.syncDock();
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
    this.toast('pond.json 已经带到你手里');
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

  private openNameDialog(initial: string, onSave: (name: string) => void): void {
    const dialog = document.getElementById('name-dialog') as HTMLDialogElement;
    const cc = el('div', 'cc');
    cc.appendChild(el('p', 'k', 'A NAME FOR THE POND'));
    cc.appendChild(el('h2', undefined, '给它一个名字'));
    const row = el('div', 'row');
    const input = el('input') as HTMLInputElement;
    input.type = 'text';
    input.maxLength = 12;
    input.value = initial;
    const rand = button('换一个', undefined, 'secondary');
    rand.onclick = () => {
      const names = ['小满', '听雨', '白露', '金盏', '青禾', '望舒', '知秋', '浮玉', '映月', '点绛', '春水', '琥珀', '松墨', '桃夭', '长安', '涟漪', '拾光', '朝露', '小暑', '如意', '团团'];
      input.value = names[Math.floor(Math.random() * names.length)];
    };
    row.append(input, rand);
    cc.appendChild(row);
    const actions = el('div', 'actions');
    const save = button('就叫这个名字', undefined, 'primary');
    save.onclick = () => {
      const name = input.value.trim().slice(0, 12);
      if (!name) return;
      onSave(name);
      dialog.close();
    };
    const cancel = button('先不改', undefined, 'secondary');
    cancel.onclick = () => dialog.close();
    actions.append(save, cancel);
    cc.appendChild(actions);
    cc.appendChild(el('p', 'note', '名字只留在这台设备上。不会上传，也不做账号。'));
    dialog.replaceChildren(cc);
    this.openDialog(dialog);
  }

  private openPaintDialog(fish: any): void {
    const dialog = document.getElementById('paint-dialog') as HTMLDialogElement;
    const cc = el('div', 'cc');
    cc.appendChild(el('p', 'k', 'HAND-PAINTED'));
    cc.appendChild(el('h2', undefined, `给 ${fish.name} 画几笔`));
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
    colorInput.style.cssText = 'width:42px;height:34px;border:0;background:transparent;padding:0';
    const clear = button('清除', undefined, 'secondary');
    clear.onclick = () => { marks.length = 0; draw(); };
    row.append(colorInput, clear);
    cc.appendChild(row);
    const actions = el('div', 'actions');
    const save = button('画好了', undefined, 'primary');
    save.onclick = () => {
      fish.marks = marks;
      fish.spriteReady = false;
      this.uploadSprites();
      this.pond.album.firsts.firstPaint = this.pond.album.firsts.firstPaint || `${new Date().toISOString()}|第一次给鱼手绘`;
      this.saveNow();
      dialog.close();
      this.renderPanel();
      this.toast('这几笔留在鱼身上了');
    };
    const cancel = button('不画了', undefined, 'secondary');
    cancel.onclick = () => dialog.close();
    actions.append(save, cancel);
    cc.appendChild(actions);
    cc.appendChild(el('p', 'note', '画的颜色和笔画会随 pond.json 一起带走。'));
    dialog.replaceChildren(cc);
    draw();
    this.openDialog(dialog);
  }

  private openDialog(dialog: HTMLDialogElement): void {
    if (typeof dialog.showModal === 'function') {
      try { dialog.showModal(); return; } catch { /* CEF sometimes refuses */ }
    }
    dialog.setAttribute('open', '');
  }

  private toast(message: string): void {
    const node = document.getElementById('garden-toast');
    if (!node) return;
    node.textContent = message;
    node.classList.add('on');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => node.classList.remove('on'), 3300);
  }
}
