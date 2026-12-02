// koi-pond —— L1 world 零件：zz85 锦鲤池的完整移植。
//
// 原件：https://github.com/zz85/random-sketches/tree/gh-pages/vibes/koi
// 源码：`shared/parts-library/koi/`（26 个上游文件，逐文件 git hash 与上游一致）。
//
// 为什么这次不再「只保留 ink」：
//   v1 的适配把 `main.js` 的三条渲染路径（real / paint / ink）压成了 ink 单条，
//   把原作最贵的东西（水面折射、焦散、三种相机、触摸模式、声音）留在了源码里。
//   用户看到的是一张「像墨但不像原作」的静态鱼图。这个文件现在按 `main.js`
//   的帧结构重新接：shadow → fish → composite → grade，另一条 pig → paint/ink。
//
// 与原件的关系：
//   · 着色器、鱼体、浮萍、焦散、水彩、水墨全部来自原件，没有重写；
//   · 只替换宿主：原件自己 `new WebGLRenderer(document.body)` + `requestAnimationFrame`，
//     这里改成 stage 给的 GL 画布 + `update/draw`；
//   · DOM 控件、localStorage、Wake Lock、PWA 留在站点层（见 sites/koi/attach.ts）。
//
// 坐标单位仍是米：短边 1.5（real）/ 0.8（paint/ink），池深 1.1。
//
// 两种形态（mode）：`paper` 是本文件自己的 three 渲染；`garden` 由站点层注册的 host（见 setKoiHost）
// 借同一个画布、同一个 WebGL2 上下文来画。没有注册 host 时只有 paper，行为与引入 host 之前一致。
import * as THREE from 'three';
import type { Lod, PartEnv, PartInstance, PartV2, Rect, StageSize, WorldFrame } from '../../stage/contract';
import { MAXR, makeShared } from '../../parts-library/koi/glsl.js';
import { makeCausticPass, makeBottom, makeComposite, makeGrade, mulberry32 } from '../../parts-library/koi/pond.js';
import { seasonNow } from '../../parts-library/koi/surface.js';
import { makePaint } from '../../parts-library/koi/paint.js';
import { FishSchool } from './modules/fish-school';
import { DrawnSchool, type DrawnFishInput } from './modules/drawn-fish';
import { SurfaceEcology } from './modules/surface-ecology';
import { CameraRig, FOV } from './modules/camera-rig';
import { makeInk, NF } from '../../parts-library/koi/ink.js';
import { makeAudio } from '../../parts-library/koi/audio.js';

/** 三条渲染路径。默认 ink：原件 `main.js` 的默认值也是 ink。 */
type KoiStyle = 'ink' | 'paint' | 'real';
type TouchMode = 'ripple' | 'feed' | 'call';
type CameraMode = 'top' | 'angle' | 'orbit';
type Floor = 'pebble' | 'sky' | 'dark';
/** Paper 的天气词（沿用旧名 rain）：snow 只保留状态，渲染同 dry。 */
type Rain = 'dry' | 'drizzle' | 'rain' | 'snow';
type Season = 'spring' | 'summer' | 'autumn' | 'winter';
type Music = 'off' | 'still' | 'flow';

/** 模板参数：只覆盖站点默认，不改变 `/koi` 现有的 URL query 行为。 */
export interface KoiOptions {
  readonly style?: KoiStyle;
  readonly mode?: TouchMode;
  readonly cam?: CameraMode;
  readonly floor?: Floor;
  readonly rain?: Rain;
  readonly season?: Season;
  readonly music?: Music;
  readonly seed?: number;
}

/** 房间形态。 */
export type KoiRoom = 'paper' | 'garden';

/** host 借用的东西：画布、上下文都由本零件的 three renderer 创建，host 只用不建。 */
export interface KoiHostEnv {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  threeRenderer: { resetState(): void };
}

/**
 * Garden 宿主。host 不得 `getContext`、不得写 `canvas.width/height`、不得开 `requestAnimationFrame`、
 * 不得 `loseContext`；时间只从 `render(t, dt, frame)` 来（世界时钟）。
 */
export interface KoiHost {
  render(t: number, dt: number, frame: WorldFrame): void;
  resize(w: number, h: number, dpr: number): void;
  setLod(lod: Lod): void;
  describe?(): Record<string, unknown>;
  dispose(): void;
}

/** 工厂在第一次进 garden 时才调用；返回 null（或抛错）= 这次进不去，零件留在 paper。 */
export type KoiHostFactory = (env: KoiHostEnv) => KoiHost | null;

/** 对外的运行形态快照：站点层据此写 `body.dataset.room/lod/season/weather`。 */
export interface KoiRuntimeState {
  mode: KoiRoom;
  lod: Lod;
  season: Season;
  /** 当前房间的词：paper 用 dry / drizzle / rain / snow，garden 用 sunny / cloudy / rain / snow。 */
  weather: string;
}

const STYLES: readonly KoiStyle[] = ['ink', 'paint', 'real'];
const MODES: readonly TouchMode[] = ['ripple', 'feed', 'call'];
const CAMS: readonly CameraMode[] = ['top', 'angle', 'orbit'];
const FLOORS: readonly Floor[] = ['pebble', 'sky', 'dark'];
const RAINS: readonly Rain[] = ['dry', 'drizzle', 'rain', 'snow'];
/** 两房间共用的天气词：Paper 词表 dry / drizzle / rain / snow，Garden 词表 sunny / cloudy / rain / snow，snow 两边同义。 */
type WeatherWord = Rain | 'sunny' | 'cloudy';
const WEATHER_WORDS: readonly WeatherWord[] = ['dry', 'drizzle', 'rain', 'snow', 'sunny', 'cloudy'];
const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
const MUSICS: readonly Music[] = ['off', 'still', 'flow'];
const FPS_STEPS: readonly number[] = [60, 24, 16, 12, 8, 4, 2, 1, 0.5, 0.25];

/** 原件实测：手机 9 条、桌面 11 条；stage low 再降到 7。 */
const FISH_HIGH = 11;
const FISH_LOW = 7;

/** 原件池塘底的三种配色（名字、floor id、uSigma、uScatter）。 */
const FLOOR_DEF: Readonly<Record<Floor, {
  label: string;
  id: number;
  sigma: readonly [number, number, number];
  scatter: readonly [number, number, number];
}>> = {
  pebble: { label: 'Pebble', id: 0, sigma: [0.42, 0.24, 0.26], scatter: [0.006, 0.008, 0.008] },
  sky: { label: 'Sky', id: 1, sigma: [0.70, 0.17, 0.09], scatter: [0.004, 0.012, 0.020] },
  dark: { label: 'Dark', id: 2, sigma: [0.55, 0.36, 0.36], scatter: [0.003, 0.004, 0.005] },
};

// snow 在 Paper 里没有对应的着色器：雨量 0，但状态词保留 snow，好让两个房间的 dataset.weather 一致。
const RAIN_DEF: Readonly<Record<Rain, { level: number; label: string }>> = {
  dry: { level: 0, label: 'Dry' },
  drizzle: { level: 0.3, label: 'Drizzle' },
  rain: { level: 0.9, label: 'Rain' },
  snow: { level: 0, label: 'Snow' },
};

interface Ripple {
  x: number;
  y: number;
  t0: number;
  a: number;
}

interface KoiState {
  style: KoiStyle;
  mode: TouchMode;
  cam: CameraMode;
  floor: Floor;
  rain: Rain;
  season: Season;
  music: Music;
  /** 水彩/水墨的「手绘帧率」；real 不看这个。 */
  fps: number;
  /** 水彩/水墨按住当前帧（原件 `still`）。 */
  still: boolean;
  /** 设备倾斜/摇晃（原件 `motion`）。 */
  motion: boolean;
}

/** 安全读 query：file:// 与 Node 预览都不会炸。 */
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

function clamp(x: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, x));
}

function next<T>(list: readonly T[], value: T): T {
  const i = list.indexOf(value);
  return list[(i + 1) % list.length] as T;
}

/** 共用天气词的校验；非法值返回 null。 */
function weatherOf(word: string | null | undefined): WeatherWord | null {
  return word && (WEATHER_WORDS as readonly string[]).includes(word) ? word as WeatherWord : null;
}

/** 共用词 → Paper 词：sunny / cloudy 是 Garden 词，Paper 没有，按 dry。 */
function paperWeather(word: WeatherWord): Rain {
  return word === 'sunny' || word === 'cloudy' ? 'dry' : word;
}

/** 共用词 → Garden 词：dry → sunny，drizzle → rain，其余同词。 */
function gardenWeather(word: WeatherWord): string {
  return word === 'dry' ? 'sunny' : word === 'drizzle' ? 'rain' : word;
}

// ── host 注册 ───────────────────────────────────────────────────────────────
let hostFactory: KoiHostFactory | null = null;
const koiState: KoiRuntimeState = { mode: 'paper', lod: 'high', season: 'spring', weather: 'dry' };

/**
 * 注册 Garden 宿主。站点层在 boot 时调用；零件在第一次收到 `room:garden` 时才调用工厂。
 * 传 null 撤销注册（此后进 garden 的 cue 被忽略）。
 */
export function setKoiHost(factory: KoiHostFactory | null): void {
  hostFactory = factory;
}

/** 最近一次对外形态快照（副本）。没有实例时返回注册表初值。 */
export function getKoiState(): KoiRuntimeState {
  return { ...koiState };
}

// ── Paper 自己的手绘鱼 ──────────────────────────────────────────────────────
// 2026-12-02 起两个房间各养各的鱼：Paper 画完留在 Paper，Garden 画完留在 Garden。
// 零件不认识画稿格式，只收已经栅格化好的画布；`setPaperFish` 可以早于实例调用。
type DrawnSink = (list: readonly DrawnFishInput[]) => void;
let drawnSink: DrawnSink | null = null;
let drawnWanted: readonly DrawnFishInput[] = [];

/** 交给当前零件实例；实例还没建（或正在重建）时先记住，建好后立刻补上。 */
export function setPaperFish(list: readonly DrawnFishInput[]): void {
  drawnWanted = Array.isArray(list) ? list : [];
  drawnSink?.(drawnWanted);
}

/** 零件还没就绪时暂存的那份（测试与站点层都能读到，避免「画了但没出现」）。 */
export function getPaperFish(): readonly DrawnFishInput[] {
  return drawnWanted;
}

// 站点与零件若被打成两个模块实例，setKoiHost 到不了零件这边：兜底读 globalThis.__koiHost，或听 koi:host。
if (typeof (globalThis as any).__koiHost === 'function') hostFactory = (globalThis as any).__koiHost;
if (typeof globalThis.addEventListener === 'function') {
  globalThis.addEventListener('koi:host', ((event: CustomEvent<{ factory?: unknown }>) => {
    const factory = event.detail?.factory;
    if (typeof factory === 'function') setKoiHost(factory as KoiHostFactory);
  }) as EventListener);
}

/** 创建一个完整 koi 池。 */
function create(env: PartEnv, opts: KoiOptions = {}): PartInstance {
  if (!env.canvas) throw new Error('koi-pond 需要 GL 画布');

  // Node 假 DOM 的 canvas 会禁止 addEventListener；three 构造期必须挂 contextlost。
  // 探不通 = 没有真实 GL 画布，按 unsupported 让装配器跳过，而不是伪装成运行期 bug。
  try {
    const probe = (): void => {};
    env.canvas.addEventListener('webglcontextlost', probe);
    env.canvas.removeEventListener('webglcontextlost', probe);
  } catch {
    throw Object.assign(new Error('koi-pond 需要真实 WebGL2 画布'), { code: 'E_UNSUPPORTED' });
  }

  const Q = query();
  const num = (key: string, fallback: number): number => {
    if (!Q.has(key)) return fallback;
    const value = Number.parseFloat(Q.get(key) ?? '');
    return Number.isFinite(value) ? value : fallback;
  };
  const MOBILE = (() => {
    try {
      return globalThis.matchMedia?.('(pointer: coarse)').matches === true
        || Math.min(globalThis.screen?.width ?? 9999, globalThis.screen?.height ?? 9999) < 600;
    } catch {
      return false;
    }
  })();

  // ?weather= 与 ?rain= 同义；?s= 与 ?seed= 同义。新名在前；非法值回退（不落到 opts）。
  const urlWeather = weatherOf(Q.get('weather') ?? Q.get('rain') ?? opts.rain ?? null) ?? 'dry';
  const S: KoiState = {
    style: pick(STYLES, Q.get('style') ?? opts.style ?? null, 'ink'),
    mode: pick(MODES, Q.get('mode') ?? opts.mode ?? null, 'ripple'),
    cam: pick(CAMS, Q.get('cam') ?? opts.cam ?? null, 'top'),
    floor: pick(FLOORS, Q.get('floor') ?? opts.floor ?? null, 'pebble'),
    rain: paperWeather(urlWeather),
    season: pick(SEASONS, Q.get('season') ?? opts.season ?? null, seasonNow() as Season),
    music: pick(MUSICS, Q.get('music') ?? opts.music ?? null, 'off'),
    // Paper 的墨稿节奏。上游默认 8（版画式的「刻」），产品侧 2026-12-02 定为 60：
    // 站上要的是连续游动，`?fps=` 仍可回退到 8 看原件的刻版感。
    fps: Q.has('fps') ? num('fps', 60) : 60,
    still: Q.has('still') && Q.get('still') !== '0',
    motion: Q.has('motion') && Q.get('motion') !== '0',
  };
  /** 最近一次生效的天气词（两房间共用词表），garden 形态下按它取 Garden 词。 */
  let weather: WeatherWord = urlWeather;
  const SEED = Q.has('s') || Q.has('seed') ? num(Q.has('s') ? 's' : 'seed', opts.seed ?? env.seed) : (opts.seed ?? env.seed);
  const rng = mulberry32(SEED);

  let w = Math.max(1, env.width);
  let h = Math.max(1, env.height);
  let dpr = Math.max(1, env.dpr);
  let lod: Lod = env.lod;
  let disposed = false;
  let ready = false;
  let dirty = true;
  let time = 0;
  let inkDt = 0;
  let frames = 0;
  /** 当前形态与 host。host 在第一次进 garden 时才建，切回 paper 不释放。 */
  let room: KoiRoom = 'paper';
  let host: KoiHost | null = null;

  // ── renderer ──────────────────────────────────────────────────────────────
  const renderer = new THREE.WebGLRenderer({
    canvas: env.canvas,
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
    // 与原件 `?shot` 同义：给 QA 抓原始 GL 帧用，平时关掉省带宽。
    preserveDrawingBuffer: Q.has('shot'),
  });
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  // 设备丢失不是「这一帧没画」：告诉装配器，让它落进 degraded，而不是假装 ready。
  env.canvas.addEventListener('webglcontextlost', (event) => {
    try { event.preventDefault(); } catch { /* 旧浏览器 */ }
    env.onError?.('WebGL context lost');
  });

  if (!renderer.capabilities.isWebGL2) {
    renderer.dispose();
    throw Object.assign(new Error('koi-pond 需要 WebGL2'), { code: 'E_UNSUPPORTED' });
  }

  const GL2 = true;
  const shared: any = makeShared();
  shared.uFloor = { value: 0 };
  const sun = shared.uSunDir.value as THREE.Vector3;
  shared.uShadowDir.value.set(-sun.x / sun.z, -sun.y / sun.z);

  const D = shared.uD.value as number;
  const painted = (): boolean => S.style === 'paint' || S.style === 'ink';
  const inky = (): boolean => S.style === 'ink';
  const halfShort = (): number => num('view', painted() ? 0.8 : 1.5);

  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  const ORTHO = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const shadowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
  const view = { w: 1, h: 1, hx: 1, hy: 1, H: 5, rect: new THREE.Vector4(), q: num('q', 1), pr: 1 };

  const comp: any = makeComposite(shared);
  const grade: any = makeGrade();
  const paint: any = makePaint(comp);
  const cpass: any = makeCausticPass(shared, comp);
  const ink: any = makeInk(renderer, comp);
  const audio: any = makeAudio();
  const announce = (name: string, detail: unknown): void => {
    try {
      if (typeof globalThis.dispatchEvent === 'function' && typeof globalThis.CustomEvent === 'function') {
        globalThis.dispatchEvent(new globalThis.CustomEvent(name, { detail }));
      }
    } catch { /* 非浏览器宿主 */ }
  };

  const compScene = new THREE.Scene(); compScene.add(comp.mesh);
  const gradeScene = new THREE.Scene(); gradeScene.add(grade.mesh);
  const paintScene = new THREE.Scene(); paintScene.add(paint.mesh);
  const fishScene = new THREE.Scene();
  const shadowScene = new THREE.Scene();
  const surfScene = new THREE.Scene();

  let bottomRT: THREE.WebGLRenderTarget | null = null;
  let fishRT: THREE.WebGLRenderTarget | null = null;
  let sceneRT: THREE.WebGLRenderTarget | null = null;
  let shadowRT: THREE.WebGLRenderTarget | null = null;
  let pigRT: THREE.WebGLRenderTarget | null = null;
  let causticRT: THREE.WebGLRenderTarget | null = null;

  const rt = (width: number, height: number, samples: number): THREE.WebGLRenderTarget =>
    new THREE.WebGLRenderTarget(width, height, { samples: GL2 ? samples : 0, depthBuffer: true });

  // ── 池里的居民：鱼群 / 浮萍生态各自一个模块 ─────────────────────────────
  const fishSchool = new FishSchool({
    scene: fishScene,
    shadowScene,
    shared,
    rng,
    count: clamp(Math.round(num('fish', MOBILE ? 9 : 11)), 1, 30),
  });
  const fish = fishSchool.fish;
  // 手绘鱼走独立通道：`FishSchool` 只造程序化的 Koi 网格，贴图鱼进不去。
  const drawnSchool = new DrawnSchool(fishScene, cam, rng);
  const myDrawnSink: DrawnSink = (list) => drawnSchool.sync(list, view);
  drawnSink = myDrawnSink;
  if (drawnWanted.length > 0) drawnSchool.sync(drawnWanted, view);
  const surfaceEcology = new SurfaceEcology({
    shared,
    scene: surfScene,
    shadowScene,
    seed: SEED,
    season: S.season,
  });

  // ── 涟漪 ────────────────────────────────────────────────────────────────
  const ripples: Ripple[] = [];
  function ripple(x: number, y: number, a = 1): void {
    if (ripples.length >= MAXR) ripples.shift();
    ripples.push({ x, y, t0: time, a });
  }
  function uploadRipples(): void {
    while (ripples.length > 0 && time - ripples[0]!.t0 > 7) ripples.shift();
    const U = comp.u.uRip.value as THREE.Vector4[];
    ripples.forEach((r, i) => U[i]!.set(r.x, r.y, r.t0, r.a * 0.0032));
    comp.u.uRipN.value = ripples.length;
  }

  // ── 布局 / RT ────────────────────────────────────────────────────────────
  function sizeTargets(): void {
    const scale = lod === 'low' ? Math.min(view.q, 0.72) : view.q;
    view.pr = Math.min(dpr, 2) * scale * (painted() ? 0.72 : 1);
    renderer.setPixelRatio(Math.min(dpr, 2) * Math.min(1, scale + 0.15));
    const W = Math.max(2, Math.round(w * view.pr));
    const H = Math.max(2, Math.round(h * view.pr));
    shared.uPaint.value = painted() ? 1 : 0;
    paint.u.uInk.value = inky() ? 1 : 0;
    fishSchool.setPainted(painted());
    paint.u.uGrain.value = h / 3.5;
    paint.u.uPx.value = H / 700;
    paint.u.uRes.value.set(W, H);
    ink.vu.uGrain.value = h / 3.5;
    if (inky()) ink.size(W, H); else ink.free();

    if (painted()) {
      fishRT?.dispose(); sceneRT?.dispose(); fishRT = null; sceneRT = null;
      if (pigRT && pigRT.width === W && pigRT.height === H) return;
      pigRT?.dispose();
      pigRT = rt(W, H, 4);
      pigRT.texture.minFilter = THREE.LinearMipmapLinearFilter;
      pigRT.texture.generateMipmaps = true;
      paint.u.uPig.value = pigRT.texture;
      ink.su.uPig.value = pigRT.texture;
      ink.vu.uPig.value = pigRT.texture;
      return;
    }

    pigRT?.dispose(); pigRT = null;
    if (sceneRT && sceneRT.width === W && sceneRT.height === H) return;
    fishRT?.dispose(); sceneRT?.dispose();
    fishRT = rt(W, H, 4);
    sceneRT = rt(W, H, 4);
    comp.u.uFish.value = fishRT.texture;
    grade.u.uScene.value = sceneRT.texture;
    grade.u.uRes.value.set(W, H);
  }

  // ── 镜头：球面轨道独立成 CameraRig ───────────────────────────────────────
  const rig = new CameraRig({ cam, view, depth: D, mode: S.cam, style: S.style });
  const VP = new THREE.Matrix4();

  function resize(): void {
    if (w <= 0) w = 1;
    if (h <= 0) h = 1;
    const aspect = w / h;
    view.w = w;
    view.h = h;
    dirty = true;
    const HS = halfShort();
    if (aspect < 1) { view.hx = HS; view.hy = HS / aspect; } else { view.hy = HS; view.hx = HS * aspect; }
    view.H = view.hy / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    cam.aspect = aspect;
    cam.updateProjectionMatrix();

    // 池底必须覆盖最斜视角能看到的范围；正上方只需要覆盖当前视口，再留 tilt 余量。
    const k = ((view.H + D) / view.H) * 1.18;
    let r = new THREE.Vector4(-view.hx * k, -view.hy * k, 2 * view.hx * k, 2 * view.hy * k);
    if (rig.angled) {
      const rho = rig.reach();
      r = new THREE.Vector4(-rho, -rho, 2 * rho, 2 * rho);
    }
    if (!bottomRT || Math.abs(r.z - view.rect.z) > 1e-3 || Math.abs(r.w - view.rect.w) > 1e-3) {
      view.rect.copy(r);
      bottomRT?.dispose();
      const maxT = Math.min(renderer.capabilities.maxTextureSize, MOBILE ? 2048 : 3072);
      bottomRT = makeBottom(renderer, shared, view.rect, maxT);
      comp.u.uBottom.value = bottomRT.texture;
      comp.u.uRect.value.copy(view.rect);
      Object.assign(shadowCam, { left: r.x, right: r.x + r.z, bottom: r.y, top: r.y + r.w });
      shadowCam.position.set(0, 0, 10);
      shadowCam.lookAt(0, 0, 0);
      shadowCam.updateProjectionMatrix();
      // 焦散 texel 约 1cm（太阳圆盘在这个深度下的模糊尺度）
      const cl = Math.min(MOBILE ? 1024 : 1536, Math.round(Math.max(r.z, r.w) / 0.009));
      const cw = r.z >= r.w ? cl : Math.round(cl * r.z / r.w);
      const ch = r.z >= r.w ? Math.round(cl * r.w / r.z) : cl;
      causticRT?.dispose();
      causticRT = new THREE.WebGLRenderTarget(cw, ch, {
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: true,
        depthBuffer: false,
      });
      causticRT.texture.wrapS = causticRT.texture.wrapT = THREE.ClampToEdgeWrapping;
      shared.uCaustic.value = causticRT.texture;
      shared.uCauRect.value.copy(r);
      const sl = rig.angled ? 1024 : 512;
      const sw = r.z >= r.w ? sl : Math.round(sl * r.z / r.w);
      const sh = r.z >= r.w ? Math.round(sl * r.w / r.z) : sl;
      shadowRT?.dispose();
      shadowRT = rt(sw, sh, 0);
      shadowRT.depthBuffer = false;
      comp.u.uShadow.value = shadowRT.texture;
      comp.u.uShadowTexel.value.set(1 / sw, 1 / sh);
      surfaceEcology.layout(view.hx, view.hy, halfShort() / 1.5);
    }
    const kx = Math.PI / (2 * view.hx * 1.15);
    const ky = Math.PI / (2 * view.hy * 1.15);
    comp.u.uSlosh.value.z = kx;
    comp.u.uSlosh.value.w = ky;
    renderer.setSize(w, h, false);
    sizeTargets();
    // 视口变了，手绘鱼的漫游目标也要跟着收进新池子。
    drawnSchool.layout({ hx: view.hx, hy: view.hy });
  }

  function setFloor(): void {
    const f = FLOOR_DEF[S.floor];
    shared.uFloor.value = f.id;
    shared.uSigma.value.set(...f.sigma);
    shared.uScatter.value.set(...f.scatter);
    if (bottomRT) {
      bottomRT.dispose();
      bottomRT = null;
      resize();
    }
    dirty = true;
  }
  function setRain(): void {
    const r = RAIN_DEF[S.rain];
    shared.uRain.value = r.level;
    audio.setRain(r.level);
    dirty = true;
  }
  function setCam(nextCam: CameraMode): void {
    S.cam = nextCam;
    rig.setMode(nextCam);
    resize();
    dirty = true;
  }
  function setStyle(nextStyle: KoiStyle): void {
    S.style = nextStyle;
    if (!painted()) S.still = false;
    // 换风格要让 glaze / target / 相机全部按新路径重建
    fishSchool.setPainted(painted());
    rig.setStyle(nextStyle);
    resize();
    dirty = true;
  }

  // ── host 形态 ────────────────────────────────────────────────────────────
  function syncState(): void {
    koiState.mode = room;
    koiState.lod = lod;
    koiState.season = S.season;
    koiState.weather = room === 'garden' ? gardenWeather(weather) : S.rain;
  }

  /** 懒建 host：只有注册了工厂、且真的要进 garden 时才调用。工厂抛错或返回 null 都算这次进不去。 */
  function hostOf(): KoiHost | null {
    if (!host && hostFactory) {
      try {
        // WebGL2 已在 create 开头校验过
        host = hostFactory({ canvas: env.canvas, gl: renderer.getContext() as WebGL2RenderingContext, threeRenderer: renderer });
      } catch {
        host = null;
      }
    }
    return host;
  }

  // 画布像素尺寸在本零件两种形态下都由自己的 three renderer 定（stage 只定 CSS 矩形，见 stage.ts 的 glCanvas.style），
  // host 不许写；像素比沿用 paper 侧 sizeTargets() 设的那个值。
  function gardenResize(): void {
    renderer.setSize(w, h, false);
    if (host) host.resize(w, h, dpr);
  }

  // 把上下文交给 host 之前先归零：three 的缓存状态全部作废重置（BLEND / DEPTH / STENCIL / SCISSOR 全关、
  // mask 复位、program 解绑、绑定它自己的空 VAO、viewport 回画布尺寸），host 拿到的是一个确定的 GL 状态。
  // 回 paper 时再调一次，把 host 改过的状态清回去；另外解掉 moyu 留在各纹理单元上的绑定（gl.js 用到 0–5 号）
  // 并还原像素存储开关。
  function resetGl(): void {
    const gl = renderer.getContext();
    renderer.resetState();
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    for (let unit = 0; unit < 6; unit += 1) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
    gl.activeTexture(gl.TEXTURE0);
  }

  function setRoom(nextRoom: KoiRoom): void {
    if (nextRoom === room) return;
    if (nextRoom === 'garden') {
      if (!hostOf()) return;
      room = 'garden';
      resetGl();
      gardenResize();
      host!.setLod(lod);
    } else {
      room = 'paper';
      resetGl();
      resize();
      dirty = true;
    }
    syncState();
  }

  // ── 输入 ────────────────────────────────────────────────────────────────
  const fingers = new Map<number, { x: number; y: number; lx: number; ly: number; lt: number; sx: number; sy: number }>();
  let lastPointer = { x: 0.5, y: 0.5, down: false };
  let wasDown = false;
  let pointerId = 1;
  let startle: { t: number; x: number; y: number; r: number } | null = null;
  const motion = {
    tilt: [0, 0] as [number, number],
    tiltT: [0, 0] as [number, number],
    base: null as [number, number] | null,
    sx: 0,
    sy: 0,
    vx: 0,
    vy: 0,
    lastShake: -9,
    enabled: S.motion,
  };

  function toWorld(cx: number, cy: number): [number, number] {
    const v = new THREE.Vector3((cx / view.w) * 2 - 1, -(cy / view.h) * 2 + 1, 0.5)
      .unproject(cam)
      .sub(cam.position)
      .normalize();
    const t = -cam.position.z / v.z;
    return [cam.position.x + v.x * t, cam.position.y + v.y * t];
  }

  function padAt(x: number, y: number): any | null {
    for (const p of surfaceEcology.pads) {
      if (Math.hypot(p.x - x, p.y - y) < p.r) return p;
    }
    return null;
  }

  /** 一次按下/拖动：与原件 main.js 的 touch 分支同义。 */
  function pointerDown(x: number, y: number): void {
    const pad = padAt(x, y);
    if (pad) {
      pad.vx += (pad.x - x) * 0.6;
      pad.vy += (pad.y - y) * 0.6;
      pad.vr += (Math.random() - 0.5) * 0.4;
    }
    if (S.mode === 'ripple') {
      ripple(x, y, 1);
      audio.plip(0.16);
    } else if (S.mode === 'feed') {
      surfaceEcology.dropPellets(x, y, 3 + Math.floor(Math.random() * 3), ripple);
      audio.plip(0.08, 900);
    } else {
      ripple(x, y, 0.35);
      audio.plip(0.06, 700);
    }
  }

  function pointerMove(x: number, y: number, f: { lx: number; ly: number; lt: number }): void {
    const moved = Math.hypot(x - f.lx, y - f.ly);
    if (S.mode === 'ripple' && moved > 0.07) {
      ripple(x, y, 0.4 + Math.min(0.6, moved * 2));
      f.lx = x; f.ly = y;
    } else if (S.mode === 'feed' && (moved > 0.12 || time - f.lt > 0.25) && moved > 0.02) {
      surfaceEcology.dropPellets(x, y, 1 + Math.floor(Math.random() * 2), ripple);
      f.lx = x; f.ly = y; f.lt = time;
    }
  }

  // ── 设备倾斜/摇晃（可选；必须由用户手势开启）────────────────────────────
  const motionHandlers: Array<[string, (event: any) => void]> = [];
  function screenAngle(): number {
    try {
      return (((globalThis.screen as any)?.orientation?.angle ?? (globalThis as any).orientation ?? 0) as number) * Math.PI / 180;
    } catch {
      return 0;
    }
  }
  function toScreen(dx: number, dy: number): [number, number] {
    const a = screenAngle(), c = Math.cos(a), s = Math.sin(a);
    return [dx * c - dy * s, dx * s + dy * c];
  }
  function attachMotion(): void {
    if (motion.enabled || typeof globalThis.addEventListener !== 'function') return;
    motion.enabled = true;
    const onOrientation = (e: any): void => {
      if (e.beta == null) return;
      if (!motion.base) motion.base = [e.beta, e.gamma];
      motion.base[0] += (e.beta - motion.base[0]) * 0.004;
      motion.base[1] += (e.gamma - motion.base[1]) * 0.004;
      const gx = clamp((e.gamma - motion.base[1]) / 28, -1, 1);
      const gy = clamp(-(e.beta - motion.base[0]) / 28, -1, 1);
      motion.tiltT = toScreen(gx, gy);
    };
    const onMotion = (e: any): void => {
      const a = e.acceleration && e.acceleration.x != null ? e.acceleration : null;
      if (!a) return;
      const [ax, ay] = toScreen(a.x || 0, a.y || 0);
      motion.vx -= ax * 0.0009;
      motion.vy -= ay * 0.0009;
      const mag = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
      if (mag > 13 && time - motion.lastShake > 1.2) {
        motion.lastShake = time;
        startle = { t: -1, x: 0, y: 0, r: 99 };
        for (let i = 0; i < 6; i += 1) ripple((Math.random() * 2 - 1) * view.hx, (Math.random() * 2 - 1) * view.hy, 1.2);
        audio.plip(0.16);
      }
    };
    globalThis.addEventListener('deviceorientation', onOrientation as any, true);
    globalThis.addEventListener('devicemotion', onMotion as any, true);
    motionHandlers.push(['deviceorientation', onOrientation], ['devicemotion', onMotion]);
  }
  async function enableMotion(): Promise<void> {
    try {
      for (const E of [(globalThis as any).DeviceOrientationEvent, (globalThis as any).DeviceMotionEvent]) {
        if (E && typeof E.requestPermission === 'function') {
          const r = await E.requestPermission();
          if (r !== 'granted') throw new Error(r);
        }
      }
      attachMotion();
      S.motion = true;
      dirty = true;
    } catch {
      S.motion = false;
      motion.enabled = false;
    }
  }

  // ── 模拟 ────────────────────────────────────────────────────────────────
  function simulate(dt: number): void {
    time += dt;
    shared.uTime.value = time;
    // tilt 缓入；slosh 是被倾斜/摇晃驱动的阻尼驻波
    const [tx, ty] = motion.enabled ? motion.tiltT : [0, 0];
    const ptx = motion.tilt[0], pty = motion.tilt[1];
    motion.tilt[0] += (tx - motion.tilt[0]) * Math.min(1, dt * 3);
    motion.tilt[1] += (ty - motion.tilt[1]) * Math.min(1, dt * 3);
    motion.vx += (-(motion.tilt[0] - ptx) * 0.02 - motion.sx * 5 * dt - motion.vx * 0.9 * dt);
    motion.vy += (-(motion.tilt[1] - pty) * 0.02 - motion.sy * 5 * dt - motion.vy * 0.9 * dt);
    motion.sx = clamp(motion.sx + motion.vx * dt * 6, -0.012, 0.012);
    motion.sy = clamp(motion.sy + motion.vy * dt * 6, -0.012, 0.012);
    comp.u.uSlosh.value.x = motion.sx;
    comp.u.uSlosh.value.y = motion.sy;
    if (!motion.enabled) { motion.tiltT[0] = 0; motion.tiltT[1] = 0; }

    if (startle && startle.t === -1) startle.t = time;
    const calls = S.mode === 'call' && lastPointer.down ? [{ x: toWorld(lastPointer.x * view.w, lastPointer.y * view.h)[0], y: toWorld(lastPointer.x * view.w, lastPointer.y * view.h)[1] }] : [];
    const fingersIn = S.mode === 'ripple' && lastPointer.down ? [{ x: toWorld(lastPointer.x * view.w, lastPointer.y * view.h)[0], y: toWorld(lastPointer.x * view.w, lastPointer.y * view.h)[1] }] : [];

    const W = {
      t: time, hx: view.hx, hy: view.hy, fish, pellets: surfaceEcology.pellets, calls, fingers: fingersIn, startle, ripple,
      onEat: (x: number, y: number) => { ripple(x, y, 0.7); audio.gulp(); },
    };
    fishSchool.update(dt, W);
    drawnSchool.update(dt, { hx: view.hx, hy: view.hy }, fingersIn);
    if (startle && startle.t !== time) startle = null;
    surfaceEcology.update({ dt, t: time, hx: view.hx, hy: view.hy, tilt: motion.tilt, ripples, ripple });
  }

  const _a = new THREE.Vector3();
  const _b = new THREE.Vector3();
  function inkStir(): void {
    const n = Math.min(NF, fish.length);
    ink.su.uFN.value = n;
    const toUV = (v: THREE.Vector3): [number, number] => {
      v.project(cam);
      return [v.x * 0.5 + 0.5, v.y * 0.5 + 0.5];
    };
    for (let i = 0; i < n; i += 1) {
      const k = fish[i];
      const dx = Math.cos(k.h), dy = Math.sin(k.h);
      const [hx, hy] = toUV(_a.set(k.x, k.y, k.z));
      const [fx, fy] = toUV(_b.set(k.x + dx * k.v, k.y + dy * k.v, k.z));
      const [tx2, ty2] = toUV(_a.set(k.x - dx * k.L * 0.85, k.y - dy * k.L * 0.85, k.z));
      const [ex] = toUV(_b.set(k.x + k.L, k.y, k.z));
      ink.su.uFP.value[i].set(hx, hy, fx - hx, fy - hy);
      ink.su.uFT.value[i].set(tx2, ty2, Math.abs(ex - hx) * 1.6, time * (5 + k.v * 12) + i * 1.7);
    }
  }

  // ── 渲染 ────────────────────────────────────────────────────────────────
  function render(key = true): void {
    uploadRipples();
    const [tx, ty] = motion.tilt;
    rig.place(rig.el, rig.az, tx, ty);
    VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    comp.u.uInvVP.value.copy(VP).invert();
    comp.u.uCam.value.copy(cam.position);
    comp.u.uVP.value.copy(VP);
    comp.u.uGlint.value.set(-tx * 0.45, -ty * 0.45);

    if (shadowRT) {
      renderer.setRenderTarget(shadowRT);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(shadowScene, shadowCam);
    }

    if (painted()) {
      paint.u.uBoil.value = Math.floor(time * Math.min(S.fps, 12));
      if (!pigRT) return;
      // 颜料在白纸上：深的鱼先画，浅的鱼盖上去，最后浮萍
      renderer.setRenderTarget(pigRT);
      renderer.setClearColor(0xffffff, 1);
      renderer.clear();
      renderer.setClearColor(0x000000, 1);
      if (!inky() || key) {
        renderer.render(fishScene, cam);
        renderer.render(surfScene, cam);
      }
      if (inky()) {
        inkStir();
        ink.step(inkDt, key, ORTHO);
        inkDt = 0;
        renderer.setRenderTarget(null);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        ink.show(ORTHO);
        return;
      }
      renderer.setRenderTarget(null);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(paintScene, ORTHO);
      return;
    }

    if (causticRT) {
      renderer.setRenderTarget(causticRT);
      renderer.render(cpass.scene, ORTHO);
    }
    if (fishRT) {
      renderer.setRenderTarget(fishRT);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(fishScene, cam);
    }
    if (sceneRT) {
      renderer.setRenderTarget(sceneRT);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(compScene, ORTHO);
      renderer.render(surfScene, cam);
    }
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(gradeScene, ORTHO);
  }

  // ── 公开状态（仅调试；不参与契约）───────────────────────────────────────
  function stateSnapshot(): unknown {
    return {
      style: S.style, mode: S.mode, cam: S.cam, floor: S.floor, rain: S.rain, season: S.season, music: audio.music,
      fish: fish.length, time, frames, size: { w, h, dpr, lod },
      volume: { ...view.rect }, orbit: { el: rig.el, az: rig.az },
      sound: audio.on, motion: motion.enabled, room, host: !!host,
    };
  }

  // ── 初始化 ──────────────────────────────────────────────────────────────
  setFloor();
  setRain();
  resize();
  // 原件在首帧前 warm 600 步：鱼先散开、脊线松弛，再让人看见。
  const warm = Math.max(0, Math.round(num('warm', 600)));
  for (let i = 0; i < warm; i += 1) simulate(1 / 30);
  // 600 步 warm 是让鱼脊松弛，不是让构图跑掉；出生斜线必须在 warm 之后才落位。
  fishSchool.arrange(view.hx, view.hy);
  for (let i = 0; i < num('t', 0) * 30; i += 1) simulate(1 / 30);
  ready = true;
  syncState();

  return {
    update(frame: WorldFrame): void {
      if (disposed) return;
      frames += 1;
      // garden：纸面的模拟与指针都不跑，帧在 draw() 里交给 host；只记住指针状态，回纸面时不错判一次按下。
      if (room === 'garden') {
        lastPointer = { x: frame.pointer.x, y: frame.pointer.y, down: frame.pointer.down };
        wasDown = frame.pointer.down;
        return;
      }
      const dt = clamp(Number.isFinite(frame.dt) ? frame.dt : 0, 0, 0.1);
      if (dt > 0 && !(S.still && painted())) simulate(dt);
      rig.step(dt, fingers.size > 0);
      if (inky()) inkDt += dt;

      lastPointer = { x: frame.pointer.x, y: frame.pointer.y, down: frame.pointer.down };
      const down = frame.pointer.down;
      const nx = frame.pointer.x * view.w;
      const ny = frame.pointer.y * view.h;
      const [wx, wy] = toWorld(nx, ny);

      if (down && !wasDown) {
        pointerDown(wx, wy);
        fingers.set(pointerId, { x: wx, y: wy, lx: wx, ly: wy, lt: time, sx: nx, sy: ny });
      } else if (down) {
        const f = fingers.get(pointerId);
        if (f) {
          f.sx = nx; f.sy = ny;
          pointerMove(wx, wy, f);
          f.x = wx; f.y = wy;
        }
      } else if (!down && wasDown) {
        fingers.delete(pointerId);
      }
      wasDown = down;
    },

    draw(frame: WorldFrame): void {
      if (disposed) return;
      // garden：host 画完，stage 紧接着把 #gl 合成到纸面；three 这一侧一帧都不跑。
      if (room === 'garden' && host) {
        host.render(frame.t, clamp(Number.isFinite(frame.dt) ? frame.dt : 0, 0, 0.1), frame);
        return;
      }
      if (!ready) {
        resize();
        ready = true;
      }
      if (S.still && painted() && !dirty) return;
      const shouldStamp = inky()
        ? (dirty || inkDt >= Math.max(0.0001, 1 / Math.max(0.25, S.fps)) - 0.004)
        : true;
      render(shouldStamp);
      if (inky() && shouldStamp) inkDt = 0;
      dirty = false;
    },

    resize(size: StageSize): void {
      w = Math.max(1, size.w);
      h = Math.max(1, size.h);
      dpr = Math.max(1, size.dpr);
      if (room === 'garden') gardenResize(); else resize();
    },

    setLod(nextLod: Lod): void {
      if (nextLod === lod) return;
      lod = nextLod;
      fishSchool.setCount(nextLod === 'low' ? FISH_LOW : FISH_HIGH);
      syncState();
      // host 记住档位（哪怕还没建，进 garden 时会补发）；纸面的 target 重建等回纸面再做。
      if (host) host.setLod(lod);
      if (room === 'paper') resize();
    },

    cue(verb: string): void {
      if (disposed) return;
      const [head, arg] = verb.split(':');
      if (head === 'room') {
        if (arg === 'paper' || arg === 'garden') setRoom(arg);
        return;
      }
      if (head === 'style' || head === 'look') {
        const nextStyle = arg && (STYLES as readonly string[]).includes(arg) ? arg as KoiStyle : next(STYLES, S.style);
        setStyle(nextStyle);
        return;
      }
      if (head === 'mode' || head === 'touch') {
        S.mode = arg && (MODES as readonly string[]).includes(arg) ? arg as TouchMode : next(MODES, S.mode);
        return;
      }
      if (head === 'cam' || head === 'camera') {
        setCam(arg && (CAMS as readonly string[]).includes(arg) ? arg as CameraMode : next(CAMS, S.cam));
        return;
      }
      if (head === 'floor' || head === 'bottom') {
        S.floor = arg && (FLOORS as readonly string[]).includes(arg) ? arg as Floor : next(FLOORS, S.floor);
        setFloor();
        return;
      }
      if (head === 'rain' || head === 'weather') {
        // 两个头同义，收两房间共用的词；缺省或非法时循环到 Paper 词表（dry → drizzle → rain → snow）的下一个。
        weather = weatherOf(arg) ?? next(RAINS, S.rain);
        S.rain = paperWeather(weather);
        setRain();
        syncState();
        return;
      }
      if (head === 'season') {
        const nextSeason = arg && (SEASONS as readonly string[]).includes(arg)
          ? arg as Season
          : next(SEASONS, S.season);
        if (nextSeason === S.season) return;
        S.season = nextSeason;
        surfaceEcology.rebuild(S.season);
        surfaceEcology.layout(view.hx, view.hy, halfShort() / 1.5);
        dirty = true;
        syncState();
        return;
      }
      if (head === 'music') {
        S.music = arg && (MUSICS as readonly string[]).includes(arg) ? arg as Music : next(MUSICS, S.music);
        void audio.setMusic(S.music).then(() => {
          announce('koi:music', { mode: S.music });
          announce('koi:sound', { on: audio.on });
        }).catch(() => { /* 自动播放策略拒绝 */ });
        return;
      }
      if (head === 'sound') {
        const shouldOn = arg === 'on' ? true : arg === 'off' ? false : !audio.on;
        if (shouldOn !== audio.on) {
          void audio.toggle().then((on: boolean) => {
            announce('koi:sound', { on });
            announce('koi:music', { mode: audio.music });
          }).catch(() => { /* AudioContext 不可用 */ });
        }
        return;
      }
      if (head === 'still') {
        S.still = arg === 'on' ? true : arg === 'off' ? false : !S.still;
        dirty = true;
        return;
      }
      if (head === 'fps') {
        S.fps = arg && Number.isFinite(Number(arg)) ? Number(arg) : next(FPS_STEPS, S.fps as any);
        dirty = true;
        return;
      }
      if (head === 'motion') {
        if (arg === 'off') { S.motion = false; motion.enabled = false; return; }
        void enableMotion();
        return;
      }
      if (verb === 'ripple') {
        ripple((rng() * 2 - 1) * view.hx * 0.7, (rng() * 2 - 1) * view.hy * 0.7, 1);
      } else if (verb === 'reset') {
        time = 0; ripples.length = 0; dirty = true;
      } else if (verb === 'release') {
        for (let i = 0; i < 6; i += 1) ripple((rng() * 2 - 1) * view.hx, (rng() * 2 - 1) * view.hy, 1.1);
      }
    },

    readiness(): number {
      return ready ? 1 : 0.85;
    },

    readinessInfo(): { value: number; label?: string; blocking?: boolean } {
      return ready
        ? { value: 1, blocking: false }
        : { value: 0.85, label: 'water', blocking: false };
    },

    describe(): { sheet: Rect | null } {
      return { sheet: null };
    },

    dispose(): void {
      disposed = true;
      for (const [name, fn] of motionHandlers) globalThis.removeEventListener(name, fn as any, true);
      motionHandlers.length = 0;
      if (audio.on) void audio.toggle().catch(() => { /* 已经关闭 */ });
      // host 先于 three 释放：host 只删自己的 program / texture / buffer，上下文由 three 一起收走。
      try { host?.dispose(); } catch { /* host 的清理失败不该拦住后面的释放 */ }
      host = null;
      room = 'paper';
      koiState.mode = 'paper';
      bottomRT?.dispose(); fishRT?.dispose(); sceneRT?.dispose();
      shadowRT?.dispose(); pigRT?.dispose(); causticRT?.dispose();
      bottomRT = fishRT = sceneRT = shadowRT = pigRT = causticRT = null;
      ink.free?.();
      surfaceEcology.dispose();
      drawnSchool.dispose();
      if (drawnSink === myDrawnSink) drawnSink = null;
      fishSchool.dispose();
      renderer.dispose();
    },

    // 调试钩子：只读快照 + 主动重画，不改变舞台契约。
    debug: stateSnapshot,
  } as PartInstance & { debug: () => unknown };
}

/**
 * 零件定义。
 *
 * costMs 取 real 路径（焦散 + 池底 + composite + grade）的申报值；
 * stage 仍会用实测 governor 决定 renderScale。`low` 下鱼 7 条、像素比降到 0.72。
 */
export const part: PartV2 = {
  id: 'koi-pond',
  layer: 'L1',
  blend: 'source-over',
  space: 'screen',
  costMs: 8.5,
  kb: 52,
  z: 0,
  channel: 'world',
  requires: ['webgl2'],
  expendable: false,
  /** 纸面先出、鱼后到：首帧后再同步编译 koi 的 renderer/shader。 */
  defer: 'after-first-frame',
  create,
};

/**
 * 工厂：模板注册表用 `makePart({ style:'ink', cam:'angle' })` 拿到一个固定参数的零件。
 * 不传 opts 时完全保持 `/koi` 的 URL query 行为。
 */
export function makePart(opts: KoiOptions = {}): PartV2 {
  return { ...part, create: (env) => create(env, opts) };
}

export default part;
