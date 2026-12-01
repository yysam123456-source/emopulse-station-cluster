// Draw-a-koi dialog (`#draw-dialog`): the paper, the brushes, the preview and the submit event.
//
// The dialog owns nothing but the drawing. It never touches the pond save and never switches
// rooms: a valid drawing leaves as one event, and the caller (attach.ts) stores it and plays
// the pond transition.
//
//   const dialog = new DrawDialog({ frames: handle });   // handle = the site's shell handle
//   drawFishButton.onclick = () => dialog.open();
//   globalThis.addEventListener(DRAW_SUBMIT_EVENT, (event) => { const { art, name, by } = event.detail; ... });
//
// Exports
//   DRAW_SUBMIT_EVENT   'koi:draw:submit'
//   DrawSubmitDetail    { art: Art; name: string; by: string }  (name/by may be '')
//   DrawFrameSource     anything with `onFrame(fn: (t, dt) => void)`, i.e. the site handle
//   DrawDialog          open() / close() / isOpen / strokeCount / destroy()
//
// Clocks: no requestAnimationFrame here. The preview breathes on `frames.onFrame(t)`; the hook is
// registered when the dialog opens and released when it closes (when the frame source returns an
// unsubscribe function; otherwise the callback returns at once while the dialog is closed). The
// only other timer is the 100 ms debounce before the sprite is re-rasterized.
//
// Rules (docs/KOI-DRAW-FISH-DESIGN.md 2.3 / 2.5): a point is sampled every >= 6 px; a tap leaves
// a dot; fast strokes come out thinner than slow ones; the eraser removes whole strokes; submit
// needs >= 2 strokes and ink over >= 3% of the paper, and the art must pass normalizeArt().

import { COPY } from '../../shared/sites/copy.mjs';
import {
  ART_MAX_POINTS, ART_MAX_STROKES, FISH, INKS, PAPER, buildArt, distanceToStroke, inkCanvas,
  inkCoverage, normalizeArt, paintStrokes, rasterize, type Art, type Stroke,
} from './ink-fish';

export const DRAW_SUBMIT_EVENT = 'koi:draw:submit';

export interface DrawSubmitDetail {
  art: Art;
  name: string;
  by: string;
}

export interface DrawFrameSource {
  onFrame(fn: (t: number, dt: number) => void): unknown;
}

export interface DrawDialogOptions {
  /** The site handle (`SiteHandle`); only `onFrame` is needed. */
  frames: DrawFrameSource;
  /** Replace the default breathing preview: draw `sprite` into `ctx` (CSS px, already scaled for dpr). */
  renderPreview?: (ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, t: number) => void;
}

const D = COPY.koi.draw;
const SAMPLE_PX = 6;
const DEBOUNCE_MS = 100;
const MIN_COVERAGE = 0.03;
const PREVIEW_W = 280;
const PREVIEW_H = 110;
const BRUSHES: ReadonlyArray<{ key: 'thin' | 'medium' | 'thick'; base: number }> = [
  { key: 'thin', base: 2 }, { key: 'medium', base: 4 }, { key: 'thick', base: 7 },
];
const INK_NAMES = ['pineSoot', 'cinnabar', 'ochre', 'indigo', 'gamboge'] as const;

interface ActiveStroke {
  p: number[];
  w: number;
  c: string;
  lastX: number;
  lastY: number;
  lastT: number;
  speed: number;
  samples: number;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function toggle(label: string, cls: string): HTMLButtonElement {
  const b = el('button', cls, label);
  b.type = 'button';
  b.setAttribute('aria-pressed', 'false');
  return b;
}

function ctx2d(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D | null {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  const ctx = canvas.getContext('2d');
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/** Faint fish outline, head to the right like the sprite. */
function drawGuide(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const x = (u: number) => u * w, y = (v: number) => v * h;
  ctx.save();
  ctx.strokeStyle = '#1f2422';
  ctx.globalAlpha = 0.12;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(x(0.92), y(0.5));
  ctx.bezierCurveTo(x(0.86), y(0.22), x(0.5), y(0.16), x(0.3), y(0.42));
  ctx.lineTo(x(0.1), y(0.2));
  ctx.quadraticCurveTo(x(0.16), y(0.5), x(0.1), y(0.8));
  ctx.lineTo(x(0.3), y(0.58));
  ctx.bezierCurveTo(x(0.5), y(0.84), x(0.86), y(0.78), x(0.92), y(0.5));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(x(0.82), y(0.44), Math.max(2, w * 0.012), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export class DrawDialog {
  readonly dialog: HTMLDialogElement;
  private readonly options: DrawDialogOptions;
  private readonly paper = el('canvas', 'd-paper');
  private readonly preview = el('canvas', 'd-preview');
  private readonly nameInput = el('input') as HTMLInputElement;
  private readonly signInput = el('input') as HTMLInputElement;
  private readonly hint = el('p', 'd-hint');
  private submit!: HTMLButtonElement;
  private readonly brushButtons = new Map<string, HTMLButtonElement>();
  private readonly inkButtons = new Map<string, HTMLButtonElement>();
  private readonly customInk = el('input') as HTMLInputElement;
  private eraserButton!: HTMLButtonElement;
  private guideButton!: HTMLButtonElement;
  private strokes: Stroke[] = [];
  private size = { w: 1, h: 1 };
  private active: ActiveStroke | null = null;
  private base = 4;
  private ink: string = INKS[0];
  private erasing = false;
  private guide = false;
  private art: Art | null = null;
  private sprite: HTMLCanvasElement | null = null;
  private timer = 0;
  private offFrame: (() => void) | null = null;
  private open_ = false;
  private readonly reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(options: DrawDialogOptions) {
    this.options = options;
    this.dialog = el('dialog', 'draw-dialog');
    this.dialog.id = 'draw-dialog';
    this.dialog.setAttribute('aria-labelledby', 'draw-title');
    this.build();
    document.body.appendChild(this.dialog);
    this.dialog.addEventListener('close', () => this.closed());
    this.dialog.addEventListener('cancel', () => this.cancelStroke());
    window.addEventListener('resize', () => { if (this.open_) { this.layout(); this.paint(); } });
  }

  get isOpen(): boolean { return this.open_; }
  get strokeCount(): number { return this.strokes.length; }

  open(): void {
    if (this.open_) return;
    this.open_ = true;
    if (typeof this.dialog.showModal === 'function') {
      try { this.dialog.showModal(); } catch { this.dialog.setAttribute('open', ''); }
    } else this.dialog.setAttribute('open', '');
    const off = this.options.frames.onFrame((t) => this.frame(t));
    if (typeof off === 'function') this.offFrame = off as () => void;
    this.layout();
    this.paint();
    this.refresh();
    this.paper.focus();
  }

  close(): void {
    this.cancelStroke();
    if (typeof this.dialog.close === 'function') this.dialog.close();
    else { this.dialog.removeAttribute('open'); this.closed(); }
  }

  destroy(): void {
    this.close();
    this.dialog.remove();
  }

  private build(): void {
    const head = el('header', 'd-head');
    const title = el('h2', undefined, D.title);
    title.id = 'draw-title';
    head.append(title, el('p', 'd-sub', D.sub));

    this.paper.tabIndex = 0;
    this.paper.setAttribute('role', 'img');
    this.paper.setAttribute('aria-label', D.paperAria);
    this.paper.addEventListener('pointerdown', (e) => this.down(e));
    this.paper.addEventListener('pointermove', (e) => this.move(e));
    this.paper.addEventListener('pointerup', () => this.up());
    this.paper.addEventListener('pointercancel', () => this.cancelStroke());

    this.preview.setAttribute('role', 'img');
    this.preview.setAttribute('aria-label', D.previewAria);
    const side = el('aside', 'd-side');
    const nameWrap = el('label', 'd-field');
    this.nameInput.type = 'text';
    this.nameInput.maxLength = 12;
    this.nameInput.placeholder = D.namePlaceholder;
    this.nameInput.setAttribute('aria-label', D.namePlaceholder);
    const signWrap = el('label', 'd-field');
    this.signInput.type = 'text';
    this.signInput.maxLength = 8;
    this.signInput.placeholder = D.signPlaceholder;
    this.signInput.setAttribute('aria-label', D.signPlaceholder);
    nameWrap.appendChild(this.nameInput);
    signWrap.appendChild(this.signInput);
    side.append(this.preview, nameWrap, signWrap);

    const body = el('div', 'd-body');
    body.append(this.paper, side);

    const tools = el('div', 'd-tools');
    const brushes = el('div', 'd-group');
    brushes.setAttribute('role', 'group');
    for (const { key, base } of BRUSHES) {
      const b = toggle(D.brush[key], 'd-brush');
      b.addEventListener('click', () => { this.base = base; this.syncToggles(); });
      this.brushButtons.set(key, b);
      brushes.appendChild(b);
    }
    const inks = el('div', 'd-group');
    inks.setAttribute('role', 'group');
    INKS.forEach((hex, i) => {
      const b = toggle('', 'd-ink');
      b.style.setProperty('--ink', hex);
      b.setAttribute('aria-label', D.ink[INK_NAMES[i]]);
      b.title = D.ink[INK_NAMES[i]];
      b.addEventListener('click', () => { this.ink = hex; this.customInk.value = hex; this.syncToggles(); });
      this.inkButtons.set(hex, b);
      inks.appendChild(b);
    });
    const custom = el('label', 'd-custom');
    this.customInk.type = 'color';
    this.customInk.value = this.ink;
    this.customInk.setAttribute('aria-label', D.ink.custom);
    this.customInk.addEventListener('input', () => { this.ink = this.customInk.value; this.syncToggles(); });
    custom.append(this.customInk, el('span', undefined, D.ink.custom));
    inks.appendChild(custom);

    const undo = el('button', 'd-tool', D.tool.undo);
    undo.type = 'button';
    undo.addEventListener('click', () => this.undo());
    this.eraserButton = toggle(D.tool.eraser, 'd-tool');
    this.eraserButton.addEventListener('click', () => { this.erasing = !this.erasing; this.syncToggles(); });
    const clear = el('button', 'd-tool', D.tool.clear);
    clear.type = 'button';
    clear.addEventListener('click', () => { this.strokes = []; this.paint(); this.refresh(); });
    this.guideButton = toggle(D.tool.guide, 'd-tool');
    this.guideButton.addEventListener('click', () => { this.guide = !this.guide; this.syncToggles(); this.paint(); });
    tools.append(brushes, inks, undo, this.eraserButton, clear, this.guideButton);

    const foot = el('footer', 'd-foot');
    this.hint.setAttribute('aria-live', 'polite');
    const cancel = el('button', 'd-btn', D.cancel);
    cancel.type = 'button';
    cancel.addEventListener('click', () => this.close());
    this.submit = el('button', 'd-btn d-primary', D.submit);
    this.submit.type = 'button';
    this.submit.disabled = true;
    this.submit.addEventListener('click', () => this.send());
    const actions = el('div', 'd-actions');
    actions.append(cancel, this.submit);
    foot.append(this.hint, actions);

    this.dialog.replaceChildren(head, body, tools, foot);
    this.syncToggles();
  }

  private syncToggles(): void {
    for (const { key, base } of BRUSHES) this.brushButtons.get(key)?.setAttribute('aria-pressed', String(base === this.base));
    for (const [hex, b] of this.inkButtons) b.setAttribute('aria-pressed', String(hex === this.ink));
    this.eraserButton.setAttribute('aria-pressed', String(this.erasing));
    this.guideButton.setAttribute('aria-pressed', String(this.guide));
    this.paper.classList.toggle('is-erasing', this.erasing);
  }

  /** Backing store size follows the laid-out CSS size. */
  private layout(): void {
    const rect = this.paper.getBoundingClientRect();
    this.size = { w: Math.max(1, Math.round(rect.width)), h: Math.max(1, Math.round(rect.height)) };
    ctx2d(this.paper, this.size.w, this.size.h);
    ctx2d(this.preview, PREVIEW_W, PREVIEW_H);
  }

  private point(e: PointerEvent): { x: number; y: number } {
    const r = this.paper.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    };
  }

  private down(e: PointerEvent): void {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try { this.paper.setPointerCapture(e.pointerId); } catch { /* capture is best effort */ }
    const { x, y } = this.point(e);
    if (this.erasing) { this.eraseAt(x, y); return; }
    this.active = { p: [x, y], w: this.base, c: this.ink, lastX: x, lastY: y, lastT: e.timeStamp, speed: 0, samples: 0 };
    this.paint();
  }

  private move(e: PointerEvent): void {
    const a = this.active;
    if (!a) return;
    const r = this.paper.getBoundingClientRect();
    const { x, y } = this.point(e);
    const dx = (x - a.lastX) * r.width, dy = (y - a.lastY) * r.height;
    if (Math.hypot(dx, dy) < SAMPLE_PX) return;
    // Speed in CSS px per ms, averaged over the stroke: fast strokes dry thin.
    a.speed += Math.hypot(dx, dy) / Math.max(1, e.timeStamp - a.lastT);
    a.samples += 1;
    const v = a.speed / a.samples;
    a.w = Math.round(this.base * (0.55 + 0.45 * Math.max(0, Math.min(1, 1 - v / 1.8))) * 100) / 100;
    a.p.push(x, y);
    a.lastX = x; a.lastY = y; a.lastT = e.timeStamp;
    this.paint();
  }

  private up(): void {
    const a = this.active;
    if (!a) return;
    this.active = null;
    if (a.p.length > ART_MAX_POINTS) a.p.length = ART_MAX_POINTS;
    if (this.strokes.length < ART_MAX_STROKES) this.strokes.push({ p: a.p, w: a.w, c: a.c });
    this.paint();
    this.refresh();
  }

  private cancelStroke(): void {
    this.active = null;
  }

  private eraseAt(nx: number, ny: number): void {
    const r = this.paper.getBoundingClientRect();
    const ppu = r.width / FISH.width;
    for (let i = this.strokes.length - 1; i >= 0; i--) {
      const s = this.strokes[i];
      const reach = Math.max(6, s.w * ppu / 2) / r.width;
      if (distanceToStroke(s, nx, ny, r.width / r.height) < reach) {
        this.strokes.splice(i, 1);
        this.paint();
        this.refresh();
        return;
      }
    }
  }

  private undo(): void {
    this.strokes.pop();
    this.paint();
    this.refresh();
  }

  /** Paper as the person sees it: paper colour, optional guide, finished strokes and the one in hand. */
  private paint(): void {
    const { w, h } = this.size;
    const ctx = ctx2d(this.paper, w, h);
    if (!ctx) return;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, w, h);
    if (this.guide) drawGuide(ctx, w, h);
    const live: Stroke[] = this.active ? [...this.strokes, { p: this.active.p, w: this.active.w, c: this.active.c }] : this.strokes;
    paintStrokes(ctx, live, w, h);
  }

  /** Debounced: sprite, ribbons, coverage, hint and submit state. */
  private refresh(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      if (!this.open_) return;
      const candidate = buildArt(this.strokes, this.sign());
      const coverage = inkCoverage(inkCanvas(candidate));
      const clean = normalizeArt(candidate);
      this.art = clean && this.strokes.length >= 2 && coverage >= MIN_COVERAGE ? clean : null;
      this.sprite = clean ? rasterize(clean) : null;
      this.hint.textContent = this.strokes.length < 2 ? D.hint.oneStroke : coverage < MIN_COVERAGE ? D.hint.tooSmall : '';
      this.submit.disabled = !this.art;
    }, DEBOUNCE_MS);
  }

  private frame(t: number): void {
    if (!this.open_ || !this.sprite) return;
    const ctx = ctx2d(this.preview, PREVIEW_W, PREVIEW_H);
    if (!ctx) return;
    if (this.options.renderPreview) { this.options.renderPreview(ctx, this.sprite, t); return; }
    const breathe = this.reduced ? 0 : Math.sin(t * Math.PI * 2 / 2.4);
    ctx.fillStyle = '#4e7076';
    ctx.fillRect(0, 0, PREVIEW_W, PREVIEW_H);
    const grad = ctx.createRadialGradient(PREVIEW_W / 2, PREVIEW_H / 2, 8, PREVIEW_W / 2, PREVIEW_H / 2, PREVIEW_W * 0.6);
    grad.addColorStop(0, 'rgba(255,255,255,.10)');
    grad.addColorStop(1, 'rgba(0,0,0,.18)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, PREVIEW_W, PREVIEW_H);
    const scale = Math.min(PREVIEW_W * 0.78 / this.sprite.width, PREVIEW_H * 0.7 / this.sprite.height) * (1 + breathe * 0.04);
    const w = this.sprite.width * scale, h = this.sprite.height * scale;
    ctx.drawImage(this.sprite, (PREVIEW_W - w) / 2, (PREVIEW_H - h) / 2 + breathe * 1.5, w, h);
    // 30% water over the ink, so the preview reads as "in the pond".
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(78,112,118,.30)';
    ctx.fillRect(0, 0, PREVIEW_W, PREVIEW_H);
    ctx.globalCompositeOperation = 'source-over';
  }

  private sign(): string {
    return this.signInput.value.trim().slice(0, 8);
  }

  private send(): void {
    const art = this.art;
    if (!art) return;
    const detail: DrawSubmitDetail = { art, name: this.nameInput.value.trim().slice(0, 12), by: this.sign() };
    globalThis.dispatchEvent(new CustomEvent<DrawSubmitDetail>(DRAW_SUBMIT_EVENT, { detail }));
    this.strokes = [];
    this.art = null;
    this.sprite = null;
    this.nameInput.value = '';
    this.close();
  }

  private closed(): void {
    this.open_ = false;
    this.active = null;
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.offFrame?.();
    this.offFrame = null;
  }
}
