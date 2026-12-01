// Drawn-fish ("ink fish") pure functions: stroke data, sprite rasterizing, per-segment half-widths.
//
// No rAF, no timers, no DOM besides an offscreen 2D canvas created inside rasterize() /
// buildArt() / sampleRibbons() read the canvas they are given. Everything else runs in Node.
//
// Exports
//   types    Stroke, Art
//   consts   FISH (body box, mirrors moyu PondCore.BODY), INKS (five preset inks), DEFAULT_INK,
//            ART_MAX_STROKES (200), ART_MAX_POINTS (400 numbers per stroke), ART_MAX_BYTES (4096)
//   clampInk(hex)                       custom colour -> ink domain (HSL s <= .55, l in [.18, .62]); null if unparsable
//   inkOf(strokes)                      dominant ink = colour with the largest painted area
//   normalizeStrokes(raw)               import guard -> Stroke[] | null
//   normalizeArt(raw)                   import guard -> Art | null (strokes + ribbon + byte limit)
//   artHash(art)                        FNV-1a over the canonical JSON, for sprite cache keys
//   artBytes(art)                       UTF-8 bytes of the canonical JSON (the 4096 B budget)
//   buildArt(strokes, by?)              strokes -> Art (ink + rasterize + ribbons); the caller still checks artBytes
//   traceStroke(ctx, stroke, w, h)      beginPath + midpoint-quadratic path, normalized points -> w x h box
//   paintStrokes(ctx, strokes, w, h)    two-pass ink rendering into a w x h box (paper or sprite)
//   distanceToStroke(stroke, nx, ny)    shortest distance from a normalized point to a stroke (eraser hit test)
//   rasterize(art, ppu = 3.5)           -> 336 x 98 transparent sprite canvas, centred on the spine (see below)
//   inkCanvas(art, ppu = 3.5)           the same ink before centring and blur, as drawn on the paper
//   ribbonsFromAlpha(data, w, h, ppu, segs = 16)   pixels -> half-widths (pure, testable in Node)
//   sampleRibbons(canvas, segs = 16)               canvas wrapper around ribbonsFromAlpha
//   inkCoverage(canvas)                 fraction of pixels with alpha > 0 (the dialog's ">= 3% of the paper" rule)
//   centerEnvelope(data, w, h)          pure pixels -> pixels: the whole ink moved by one integer row offset onto the spine
//   centerCanvas(canvas)                the same, in place
//
// Ribbons shape (Art.ribbon / light.ribbons)
//   number[16], half-widths in body-local units, each clamped to [3.5, 14].
//   Index i = spine point i of the 16-segment koi spine: 0 = nose, at the RIGHT edge of the
//   sprite (+x); 15 = tail root, at the LEFT edge (-x). The fish faces right in the sprite, so
//   the paper is drawn head-right. Same index as the spine points of moyu gl.js fish() /
//   drawStrip2D() (pose[i * 4]); ribbons feed light.widths (relighting), the strip geometry
//   stays at BODY.half for every fish (see the sprite contract below).
//   14 = native koi (BODY.half). [] = not measured. Column spans are measured around each spine point, not as an even 16-way split
//   of the 336 px width: the spine covers (nose - left) .. (tail - left) = 94 .. 2 px, not 0 .. 336.
//
// Sprite contract (rasterize)
//   The sprite is the paper ink as drawn (size, detail and relative positions unchanged),
//   only moved as a whole onto the spine row y = 49. The strip is +/- BODY.half = +/- 14 local
//   units = 98 sprite px, so in the pond the visible half-height is the paper ink half-height, 1:1.
//   A fish drawn 60% of the paper height swims 60% high; nothing scales the sprite, so a dot
//   stays a dot and the height is never applied twice.

export interface Stroke {
  /** Flat [x0, y0, x1, y1, ...] in paper coordinates, each 0..1. */
  p: number[];
  /** Base width in body-local units (fine 2 / medium 4 / broad 7); 1 unit = 3.5 sprite px. */
  w: number;
  /** Ink colour, #rrggbb. */
  c: string;
}

export interface Art {
  kind: 'ink';
  strokes: Stroke[];
  /** 16 half-widths in body-local units, see the header; [] = not measured. */
  ribbon: number[];
  /** Dominant ink = the colour covering the largest area. */
  ink: string;
  /** Signature, optional. */
  by?: string;
  v: 1;
}

/** Body box in local units. Mirrors `PondCore.BODY` in shared/parts-library/moyu/core.js (that file is an IIFE and cannot be imported). */
export const FISH = Object.freeze({ nose: 34, tail: -58, length: 92, segments: 16, left: -60, width: 96, half: 14 });

export const INKS = Object.freeze(['#1f2422', '#bc5036', '#9a6a3f', '#3f5f6b', '#c9a24a'] as const);
export const DEFAULT_INK = '#1f2422';
export const PAPER = '#f4efe3';

export const ART_MAX_STROKES = 200;
export const ART_MAX_POINTS = 400;
export const ART_MAX_BYTES = 4096;

export const RIBBON_MIN = FISH.half * 0.25;
export const RIBBON_MAX = FISH.half;

const ALPHA_THRESHOLD = 24;
const MAX_WIDTH = 28;
const HEX = /^#[0-9a-f]{6}$/i;

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX.test(value);
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const hue = (p: number, q: number, t: number) => {
    let x = t % 1;
    if (x < 0) x += 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue(p, q, h + 1 / 3) * 255, hue(p, q, h) * 255, hue(p, q, h - 1 / 3) * 255];
}

/** Keep a custom colour inside the ink domain: saturation <= .55, lightness in [.18, .62]. */
export function clampInk(hex: string): string | null {
  if (!isHexColor(hex)) return null;
  const [h, s, l] = rgbToHsl(...hexToRgb(hex));
  return rgbToHex(...hslToRgb(h, Math.min(s, 0.55), clamp(l, 0.18, 0.62)));
}

/** Approximate painted area per colour (length x width), largest wins; defaults to the soot ink. */
export function inkOf(strokes: Stroke[]): string {
  const area = new Map<string, number>();
  for (const s of strokes) {
    let len = 0;
    for (let i = 2; i < s.p.length; i += 2) len += Math.hypot(s.p[i] - s.p[i - 2], s.p[i + 1] - s.p[i - 1]);
    const key = s.c.toLowerCase();
    area.set(key, (area.get(key) ?? 0) + Math.max(len, s.w) * s.w);
  }
  let best = DEFAULT_INK, bestArea = -1;
  for (const [key, value] of area) {
    if (value > bestArea) { best = key; bestArea = value; }
  }
  return best;
}

function normalizeStroke(raw: unknown): Stroke | null {
  if (!raw || typeof raw !== 'object') return null;
  const { p, w, c } = raw as Record<string, unknown>;
  if (!Array.isArray(p) || p.length < 2 || p.length % 2 || p.length > ART_MAX_POINTS) return null;
  if (typeof w !== 'number' || !Number.isFinite(w) || w <= 0 || w > MAX_WIDTH) return null;
  if (!isHexColor(c)) return null;
  const points: number[] = new Array(p.length);
  for (let i = 0; i < p.length; i++) {
    const v = p[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) return null;
    points[i] = Math.round(clamp(v, 0, 1) * 1e4) / 1e4;
  }
  return { p: points, w: Math.round(w * 1e3) / 1e3, c: c.toLowerCase() };
}

/** Import guard for a stroke list. Any damaged stroke rejects the whole list. */
export function normalizeStrokes(raw: unknown): Stroke[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > ART_MAX_STROKES) return null;
  const out: Stroke[] = [];
  for (const item of raw) {
    const stroke = normalizeStroke(item);
    if (!stroke) return null;
    out.push(stroke);
  }
  return out;
}

function ribbonsOf(raw: unknown): number[] {
  if (!Array.isArray(raw) || raw.length !== FISH.segments) return [];
  const out: number[] = [];
  for (const v of raw) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return [];
    out.push(Math.round(clamp(v, RIBBON_MIN, RIBBON_MAX) * 1e3) / 1e3);
  }
  return out;
}

/**
 * Import guard for a whole Art. Returns a fresh canonical object (fixed key order, rounded
 * numbers) or null when anything is out of bounds, including the 4096 B budget.
 */
export function normalizeArt(raw: unknown): Art | null {
  if (!raw || typeof raw !== 'object') return null;
  const { kind, strokes, ribbon, ink, by, v } = raw as Record<string, unknown>;
  if (kind !== 'ink' || v !== 1) return null;
  const clean = normalizeStrokes(strokes);
  if (!clean) return null;
  const byText = typeof by === 'string' && by.trim() ? by.trim().slice(0, 64) : '';
  const art: Art = byText
    ? { kind: 'ink', strokes: clean, ribbon: ribbonsOf(ribbon), ink: inkOf(clean), by: byText, v: 1 }
    : { kind: 'ink', strokes: clean, ribbon: ribbonsOf(ribbon), ink: inkOf(clean), v: 1 };
  if (isHexColor(ink)) art.ink = ink.toLowerCase();
  return artBytes(art) <= ART_MAX_BYTES ? art : null;
}

/** UTF-8 bytes of the canonical JSON. */
export function artBytes(art: Art): number {
  return new TextEncoder().encode(JSON.stringify(art)).length;
}

/** FNV-1a, 32-bit, as an 8-char hex string. */
export function artHash(art: Art): string {
  const bytes = new TextEncoder().encode(JSON.stringify(art));
  let h = 0x811c9dc5;
  for (const b of bytes) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Midpoint quadratics between consecutive inputs, so a stroke never shows as a polyline.
 *  `scale` widens a single-point dot (lines are widened by the caller through lineWidth). */
export function traceStroke(ctx: CanvasRenderingContext2D, stroke: Stroke, w: number, h: number, scale = 1): void {
  const { p } = stroke;
  const px = (i: number) => p[i] * w;
  const py = (i: number) => p[i + 1] * h;
  ctx.beginPath();
  if (p.length === 2) {
    ctx.arc(px(0), py(0), (stroke.w * w / FISH.width) * scale / 2, 0, Math.PI * 2);
    return;
  }
  ctx.moveTo(px(0), py(0));
  for (let i = 2; i < p.length - 2; i += 2) {
    ctx.quadraticCurveTo(px(i), py(i), (px(i) + px(i + 2)) / 2, (py(i) + py(i + 2)) / 2);
  }
  ctx.lineTo(px(p.length - 2), py(p.length - 1));
}

/** Two passes per stroke: a wide faint bleed underneath, the ink line on top. */
export function paintStrokes(ctx: CanvasRenderingContext2D, strokes: Stroke[], w: number, h: number): void {
  const ppu = w / FISH.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const pass of [{ alpha: 0.35, scale: 1.6 }, { alpha: 0.95, scale: 1 }]) {
    for (const s of strokes) {
      ctx.globalAlpha = pass.alpha;
      ctx.strokeStyle = ctx.fillStyle = s.c;
      ctx.lineWidth = s.w * ppu * pass.scale;
      traceStroke(ctx, s, w, h, pass.scale);
      if (s.p.length === 2) ctx.fill();
      else ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

/** Shortest distance (in the same normalized units, x and y scaled to be comparable) from a point to a stroke. */
export function distanceToStroke(stroke: Stroke, nx: number, ny: number, aspect = FISH.width / (FISH.half * 2)): number {
  const { p } = stroke;
  const x = nx, y = ny * aspect;
  let best = Infinity;
  for (let i = 0; i < p.length; i += 2) {
    const ax = p[i], ay = p[i + 1] * aspect;
    const bx = p[i + 2] ?? ax, by = p[i + 3] ?? ay;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? clamp(((x - ax) * dx + (y - ay) * dy) / len2, 0, 1) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}

let grainPattern: CanvasPattern | null = null;

/** Deterministic 64 x 64 paper grain, shared by every sprite. */
function paperGrain(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (grainPattern) return grainPattern;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 64;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;
  const image = tctx.createImageData(64, 64);
  let seed = 1087;
  const next = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < image.data.length; i += 4) {
    const v = 180 + Math.floor(next() * 75);
    image.data[i] = v; image.data[i + 1] = v - 6; image.data[i + 2] = v - 16; image.data[i + 3] = 255;
  }
  tctx.putImageData(image, 0, 0);
  grainPattern = ctx.createPattern(tile, 'repeat');
  return grainPattern;
}

/** Strokes and grain as drawn: the ink keeps its paper height and position. Ribbons and coverage are measured on this. */
export function inkCanvas(art: Art, ppu = 3.5): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(FISH.width * ppu);
  canvas.height = Math.round(FISH.half * 2 * ppu);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  paintStrokes(ctx, art.strokes, canvas.width, canvas.height);
  // Paper grain only inside the ink (source-atop): a grain over the whole box would read as
  // ink in ribbonsFromAlpha (alpha .18 > the 24 threshold) and show as a paper rectangle in the pond.
  const grain = paperGrain(ctx);
  if (grain) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  return canvas;
}

/** Soften the ink by half a pixel; skipped where 2D filters are unsupported. */
function blurCanvas(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx || !('filter' in ctx)) return;
  const copy = document.createElement('canvas');
  copy.width = canvas.width; copy.height = canvas.height;
  copy.getContext('2d')?.drawImage(canvas, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.filter = 'blur(0.4px)';
  ctx.drawImage(copy, 0, 0);
  ctx.filter = 'none';
}

/**
 * Pure pixels -> pixels: the whole ink is moved up or down by ONE integer number of rows so
 * that its height-weighted centre sits on the spine row (height / 2). Nothing is scaled,
 * sheared or resampled: every column keeps its height and detail, and a sprite that already
 * fills the height comes out byte for byte identical.
 *
 * For each column carrying ink (alpha > 24): mid = (top + bottom) / 2, hgt = bottom - top + 1.
 * midW = sum(mid * hgt) / sum(hgt); shift = clamp(round(height / 2 - midW), -topMin, height - 1 - bottomMax),
 * so no ink row ever leaves the sprite. Empty columns stay transparent.
 */
export function centerEnvelope(data: ArrayLike<number>, width: number, height: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(width * height * 4));
  let weighted = 0, total = 0, topMin = height, bottomMax = -1;
  for (let x = 0; x < width; x++) {
    let top = -1, bottom = -1;
    for (let y = 0; y < height; y++) {
      if (data[(y * width + x) * 4 + 3] > ALPHA_THRESHOLD) { if (top < 0) top = y; bottom = y; }
    }
    if (top < 0) continue;
    const hgt = bottom - top + 1;
    weighted += (top + bottom) / 2 * hgt;
    total += hgt;
    if (top < topMin) topMin = top;
    if (bottom > bottomMax) bottomMax = bottom;
  }
  if (!total) return out;
  const shift = Math.max(-topMin, Math.min(height - 1 - bottomMax, Math.round(height / 2 - weighted / total)));
  if (shift === 0) return Uint8ClampedArray.from(data);
  // Whole rows are copied, so no edge ever gets a half-transparent interpolated row.
  const row = width * 4;
  for (let y = 0; y < height; y++) {
    const to = y + shift;
    if (to < 0 || to >= height) continue;
    for (let i = 0; i < row; i++) out[to * row + i] = data[y * row + i];
  }
  return out;
}

/** Render strokes into a 336 x 98 sprite (BODY.width x BODY.half*2 at ppu), centred on the spine; see the header. */
export function rasterize(art: Art, ppu = 3.5): HTMLCanvasElement {
  const canvas = centerCanvas(inkCanvas(art, ppu));
  blurCanvas(canvas);
  return canvas;
}

/** Move the ink of the canvas onto the spine row, in place. */
export function centerCanvas(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = canvas.getContext('2d');
  if (!ctx || !canvas.width || !canvas.height) return canvas;
  ctx.putImageData(new ImageData(centerEnvelope(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height), canvas.width, canvas.height), 0, 0);
  return canvas;
}

/**
 * Per-segment half-widths from an alpha channel. Empty segments take the nearest measured
 * value, then two smoothing passes, then the clamp to [3.5, 14].
 */
export function ribbonsFromAlpha(data: ArrayLike<number>, width: number, height: number, ppu: number, segs = FISH.segments): number[] {
  const seg = FISH.length / segs;
  const col = (i: number) => (FISH.nose - i * seg - FISH.left) * ppu;
  const half: number[] = new Array(segs).fill(NaN);
  for (let i = 0; i < segs; i++) {
    const x0 = Math.max(0, Math.round((col(i) + col(i + 1)) / 2));
    const x1 = Math.min(width, i === 0 ? width : Math.round((col(i - 1) + col(i)) / 2));
    let top = -1, bottom = -1;
    for (let x = x0; x < x1; x++) {
      for (let y = 0; y < height; y++) {
        if (data[(y * width + x) * 4 + 3] > ALPHA_THRESHOLD) {
          if (top < 0 || y < top) top = y;
          if (y > bottom) bottom = y;
        }
      }
    }
    // + 1 counts both edge rows: ink filling the 98 px height gives exactly 14 = native koi.
    if (top >= 0) half[i] = (bottom - top + 1) / 2 / ppu;
  }
  let last = NaN;
  for (let i = 0; i < segs; i++) { if (Number.isNaN(half[i])) half[i] = last; else last = half[i]; }
  last = NaN;
  for (let i = segs - 1; i >= 0; i--) { if (Number.isNaN(half[i])) half[i] = last; else last = half[i]; }
  if (Number.isNaN(half[0])) half.fill(0);
  for (let pass = 0; pass < 2; pass++) {
    const src = half.slice();
    for (let i = 0; i < segs; i++) {
      const a = src[Math.max(0, i - 1)], b = src[i], c = src[Math.min(segs - 1, i + 1)];
      half[i] = (a + 2 * b + c) / 4;
    }
  }
  return half.map((v) => Math.round(clamp(v, RIBBON_MIN, RIBBON_MAX) * 1e3) / 1e3);
}

/** sampleRibbons(canvas): half-widths of the sprite canvas as it is now. */
export function sampleRibbons(canvas: HTMLCanvasElement, segs = FISH.segments): number[] {
  const ctx = canvas.getContext('2d');
  if (!ctx || !canvas.width || !canvas.height) return [];
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return ribbonsFromAlpha(image.data, canvas.width, canvas.height, canvas.width / FISH.width, segs);
}

/** Fraction of pixels carrying any ink (alpha > 0). */
export function inkCoverage(canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext('2d');
  if (!ctx || !canvas.width || !canvas.height) return 0;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let inked = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) inked++;
  return inked / (canvas.width * canvas.height);
}

/** Strokes -> Art: dominant ink, ribbons measured on the ink as drawn (pre-warp). The caller checks artBytes()/normalizeArt() before storing. */
export function buildArt(strokes: Stroke[], by = ''): Art {
  const ink = inkOf(strokes);
  const ribbon = sampleRibbons(inkCanvas({ kind: 'ink', strokes, ribbon: [], ink, v: 1 }, 3.5));
  return by ? { kind: 'ink', strokes, ribbon, ink, by, v: 1 } : { kind: 'ink', strokes, ribbon, ink, v: 1 };
}
