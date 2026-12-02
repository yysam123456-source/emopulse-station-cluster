// Paper 的四季（2026-12-02）：水墨里没有颜色可调，四季靠两样东西说话——
//   1) 纸色：一层极淡的乘算色（春偏暖、夏最亮、秋偏米、冬偏冷）。墨本身接近黑，
//      乘上去几乎不变，所以「纸变了、墨没变」，正好是水墨的四季。
//   2) 物候：春絮 / 夏水面光斑与浮萍 / 秋落叶 / 冬雪，全是墨与白，不引入第二种颜色。
// 全部挂在站点层，零件契约（paper-ink / koi-pond）不动。
// 性能：物候按 24Hz 画（慢变量），光斑用预渲染贴图，别在每帧建径向渐变 ——
// 目标是纸面的 60fps 不掉，四季不能靠牺牲静止帧换。

export interface PaperSeasonFrames {
  onFrame(fn: (t: number, dt: number) => void): unknown;
}

type Season = 'spring' | 'summer' | 'autumn' | 'winter';
type MoteKind = 'catkin' | 'glint' | 'duckweed' | 'leaf' | 'snow';

interface Mote {
  kind: MoteKind;
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  sway: number;
  alpha: number;
}

/** 乘到纸上的季节色。冬的冷白让纸偏青，秋的米黄偏暖，夏保持原纸（最清亮）。 */
const TINT: Record<Season, string> = {
  spring: '#f6ecdc',
  summer: '#ffffff',
  autumn: '#eaddc4',
  winter: '#e4eef4',
};

const COUNT: Record<Season, number> = { spring: 26, summer: 22, autumn: 14, winter: 70 };
const KIND: Record<Season, MoteKind> = { spring: 'catkin', summer: 'glint', autumn: 'leaf', winter: 'snow' };

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** 一张 64×64 的白色柔光，夏季水面光斑和冬雪都用它贴。 */
function glowSprite(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const x = c.getContext('2d');
  if (x) {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
  }
  return c;
}

export class PaperSeason {
  private readonly tint: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly glow = glowSprite();
  private readonly frames: PaperSeasonFrames;
  private season: Season = 'spring';
  private motes: Mote[] = [];
  private w = 0;
  private h = 0;
  private dpr = 1;
  /** 切季时的交叉淡入淡出：1 → 0 换池 → 1。 */
  private fade = 1;
  private pending: Season | null = null;
  private acc = 0;

  constructor(frames: PaperSeasonFrames) {
    this.frames = frames;
    this.tint = document.createElement('div');
    this.tint.id = 'paper-season-tint';
    this.tint.setAttribute('aria-hidden', 'true');
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'paper-season-motes';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    document.body.append(this.tint, this.canvas);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    frames.onFrame((_t, dt) => this.step(dt));
    this.seed(this.season);
  }

  /** 切季：先淡出旧物候，再换成新的一季；纸色按 CSS transition 慢慢染过去。 */
  setSeason(season: Season, instant = false): void {
    if (season === this.season && !instant) return;
    this.season = season;
    this.tint.style.backgroundColor = TINT[season];
    document.body.dataset.paperSeason = season;
    if (instant) {
      this.fade = 1;
      this.pending = null;
      this.seed(season);
      return;
    }
    this.pending = season;
    this.fade = 1;
  }

  private resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    if (this.ctx) this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // 换尺寸后旧粒子可能落到画外，按当前季节补一轮。
    this.seed(this.season);
  }

  private seed(season: Season): void {
    const kind = KIND[season];
    const n = COUNT[season];
    const motes: Mote[] = [];
    for (let i = 0; i < n; i += 1) {
      // 夏季拆成两种笔触：水面光斑 + 浮萍，别让整屏都是同一种点。
      const k: MoteKind = season === 'summer' && i % 3 === 0 ? 'duckweed' : kind;
      motes.push(this.spawn(k, true));
    }
    this.motes = motes;
  }

  private spawn(kind: MoteKind, anywhere: boolean): Mote {
    const w = this.w || window.innerWidth;
    const h = this.h || window.innerHeight;
    const y = anywhere ? rnd(-40, h) : rnd(-60, -10);
    switch (kind) {
      case 'catkin':
        return { kind, x: rnd(-40, w), y, r: rnd(1.6, 3.4), vx: rnd(6, 15), vy: rnd(4, 10), rot: rnd(0, 6.28), vr: rnd(-.4, .4), sway: rnd(0, 6.28), alpha: rnd(.35, .7) };
      case 'glint':
        return { kind, x: rnd(0, w), y: rnd(h * .1, h * .9), r: rnd(18, 46), vx: rnd(-3, 3), vy: rnd(-1.5, 1.5), rot: 0, vr: 0, sway: rnd(0, 6.28), alpha: rnd(.05, .11) };
      case 'duckweed':
        return { kind, x: rnd(0, w), y: rnd(h * .15, h), r: rnd(1.4, 2.6), vx: rnd(-2, 2), vy: rnd(-1, 1), rot: rnd(0, 6.28), vr: rnd(-.2, .2), sway: rnd(0, 6.28), alpha: rnd(.3, .55) };
      case 'leaf':
        return { kind, x: rnd(-40, w + 40), y, r: rnd(4.5, 9), vx: rnd(10, 26), vy: rnd(14, 30), rot: rnd(0, 6.28), vr: rnd(-1.2, 1.2), sway: rnd(0, 6.28), alpha: rnd(.25, .5) };
      default:
        return { kind: 'snow', x: rnd(-20, w + 20), y, r: rnd(1.2, 2.8), vx: rnd(-8, 8), vy: rnd(24, 52), rot: 0, vr: 0, sway: rnd(0, 6.28), alpha: rnd(.5, .9) };
    }
  }

  private step(dt: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    // Garden 房间下整层被 CSS 收掉，别再花帧画。
    if (document.body.dataset.room === 'garden') return;
    // 物候是慢变量：24Hz 足够，省下的帧留给 60fps 的水面。
    this.acc += dt;
    if (this.acc < 1 / 24) return;
    const d = Math.min(this.acc, 0.12);
    this.acc = 0;

    if (this.fade > 0 && this.pending) {
      this.fade -= d / 0.5;
      if (this.fade <= 0) {
        this.fade = 0;
        this.seed(this.pending);
        this.pending = null;
      }
    } else if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + d / 0.7);
    }

    ctx.clearRect(0, 0, this.w, this.h);
    const vis = this.pending ? Math.max(0, this.fade) : this.fade;
    if (vis <= 0.01) return;
    const w = this.w;
    const h = this.h;

    for (const m of this.motes) {
      m.sway += d;
      m.rot += m.vr * d;
      m.x += (m.vx + Math.sin(m.sway * 0.9) * 6) * d;
      m.y += m.vy * d;

      if (m.kind === 'glint') {
        if (m.x < -60) m.x = w + 60;
        if (m.x > w + 60) m.x = -60;
        if (m.y < h * .05) m.y = h * .95;
        if (m.y > h * .95) m.y = h * .05;
      } else if (m.kind === 'duckweed') {
        if (m.x < 0) m.x = w;
        if (m.x > w) m.x = 0;
        if (m.y < h * .05) m.y = h;
        if (m.y > h) m.y = h * .05;
      } else if (m.y > h + 40 || m.x > w + 60 || m.x < -60) {
        // 飘出画面就从顶上重来，保持密度稳定。
        const next = this.spawn(m.kind, false);
        Object.assign(m, next, { x: rnd(-40, w + 40) });
      }

      ctx.save();
      ctx.translate(m.x, m.y);
      if (m.kind === 'leaf') {
        ctx.rotate(m.rot);
        ctx.globalAlpha = m.alpha * vis;
        ctx.fillStyle = '#20241f';
        ctx.beginPath();
        ctx.ellipse(0, 0, m.r, m.r * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        // 一片叶子一道叶脉，像一笔扫出来的。
        ctx.globalAlpha = m.alpha * vis * 0.7;
        ctx.strokeStyle = '#12150f';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-m.r * 0.8, 0);
        ctx.lineTo(m.r * 0.9, 0);
        ctx.stroke();
      } else if (m.kind === 'glint') {
        ctx.globalAlpha = m.alpha * vis;
        ctx.drawImage(this.glow, -m.r, -m.r, m.r * 2, m.r * 2);
      } else if (m.kind === 'snow') {
        // 白点压一记淡墨影，否则落进白纸里就看不见了。
        ctx.globalAlpha = m.alpha * vis * 0.32;
        ctx.fillStyle = '#3a423c';
        ctx.beginPath();
        ctx.arc(0.8, 1, m.r + 0.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = m.alpha * vis;
        ctx.fillStyle = 'rgba(255,255,255,.96)';
        ctx.beginPath();
        ctx.arc(0, 0, m.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (m.kind === 'catkin') {
        // 絮是几粒淡墨叠在一起，边缘毛一点。
        ctx.rotate(m.rot);
        ctx.globalAlpha = m.alpha * vis;
        ctx.fillStyle = '#8f958f';
        for (let i = 0; i < 4; i += 1) {
          const a = (i / 4) * Math.PI * 2 + m.sway;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * m.r * 0.7, Math.sin(a) * m.r * 0.7, m.r * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // 浮萍：一粒墨点，随水轻轻漂。
        ctx.rotate(m.rot);
        ctx.globalAlpha = m.alpha * vis;
        ctx.fillStyle = '#20241f';
        ctx.beginPath();
        ctx.arc(0, 0, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
