import * as THREE from 'three';

/**
 * Paper 池里的手绘鱼。
 *
 * 为什么不复用 `FishSchool`（程序化的 `Koi`）：`Koi` 是一套带脊线、鳍片和鳞纹的 3D 网格，
 * 它的参数是品种 + 长度 + 随机种子，没有「贴一张自己画的稿」这条通道。手绘稿是笔迹，
 * 只能栅格化成一张透明底的图，按平面贴图挂进 `fishScene`，再让同一条 ink/paint 后处理把它
 * 化进墨里 —— 这样画出来的鱼和被程序化出来的鱼在同一种纸面上。
 *
 * 约定：
 *   · 这里的鱼只在 Paper 的池子里游；Garden 的鱼归 moyu 的 `PondScene` 管，两边不共用。
 *   · part 不认识 `Art` 类型，只收已经栅格化好的画布 —— 栅格化在站点层（`sites/koi/ink-fish`），
 *     因为那是画稿格式的知识，不该沉到共享零件里。
 */

export interface DrawnFishInput {
  readonly id: string;
  /** 已经画好的手绘稿，透明底；宽高比按「体长 : 体高 = 1 : 0.34」来的图最准。 */
  readonly canvas: HTMLCanvasElement | ImageBitmap;
  /** 体长（世界单位）。Paper 的程序化鱼在 0.3–0.5 之间，这里默认取中间。 */
  readonly length?: number;
}

interface DrawnFish {
  id: string;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  texture: THREE.Texture;
  x: number;
  y: number;
  z: number;
  h: number;
  v: number;
  L: number;
  /** 漫游目标点；到了就换一个，避免一条鱼沿着圆周打转。 */
  tx: number;
  ty: number;
  phase: number;
}

/** 体高 / 体长：画稿多是横向长条，贴图按这个比例压扁才不会显得臃肿。 */
const GIRTH = 0.34;
/** 鱼离池沿的最小距离，按半宽/半高的比例算。 */
const MARGIN = 0.82;
/** 转向角速度上限（弧度/秒）。 */
const TURN_RATE = 2.2;
/** 指尖靠近多少体长以内会避让。 */
const AVOID = 1.8;

interface View {
  readonly hx: number;
  readonly hy: number;
}

interface Finger {
  readonly x: number;
  readonly y: number;
}

const AXIS_Z = new THREE.Vector3(0, 0, 1);
const _spin = new THREE.Quaternion();

function shortestTurn(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class DrawnSchool {
  readonly fish: DrawnFish[] = [];
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;
  private readonly rng: () => number;

  constructor(scene: THREE.Scene, camera: THREE.Camera, rng: () => number) {
    this.scene = scene;
    this.camera = camera;
    this.rng = rng;
  }

  /**
   * 用一整张表覆盖当前的手绘鱼：同一个 id 保留（不会因为每次存盘重建贴图），
   * 表里没有的移除。`view` 用来给新鱼一个出生点。
   */
  sync(list: readonly DrawnFishInput[], view: View): void {
    const keep = new Set(list.map((item) => item.id));
    for (let i = this.fish.length - 1; i >= 0; i -= 1) {
      if (!keep.has(this.fish[i]!.id)) this.drop(i);
    }
    for (const item of list) {
      if (this.fish.some((f) => f.id === item.id)) continue;
      this.add(item, view);
    }
  }

  private add(item: DrawnFishInput, view: View): void {
    const texture = new THREE.CanvasTexture(item.canvas as HTMLCanvasElement);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;

    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      // 画稿是纸上的一层墨，别被池水的水色压暗。
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    mesh.renderOrder = 3;

    const L = item.length && item.length > 0 ? item.length : 0.42;
    const hx = view.hx * MARGIN;
    const hy = view.hy * MARGIN;
    const x = (this.rng() * 2 - 1) * hx * 0.7;
    const y = (this.rng() * 2 - 1) * hy * 0.7;

    const fish: DrawnFish = {
      id: item.id,
      mesh,
      texture,
      x,
      y,
      z: 0.04,
      h: this.rng() * Math.PI * 2,
      v: L * 0.16,
      L,
      tx: x,
      ty: y,
      phase: this.rng() * 10,
    };
    this.pickTarget(fish, { hx, hy });
    this.place(fish);
    this.fish.push(fish);
    this.scene.add(mesh);
  }

  private drop(index: number): void {
    const fish = this.fish[index]!;
    this.scene.remove(fish.mesh);
    fish.mesh.geometry.dispose();
    fish.mesh.material.dispose();
    fish.texture.dispose();
    this.fish.splice(index, 1);
  }

  private pickTarget(fish: DrawnFish, view: View): void {
    fish.tx = (this.rng() * 2 - 1) * view.hx * MARGIN;
    fish.ty = (this.rng() * 2 - 1) * view.hy * MARGIN;
  }

  /** 位置 + 朝向写回网格：billboard 到当前相机，再绕视线轴转向。 */
  private place(fish: DrawnFish): void {
    const { mesh } = fish;
    mesh.position.set(fish.x, fish.y, fish.z);
    _spin.setFromAxisAngle(AXIS_Z, fish.h);
    mesh.quaternion.copy(this.camera.quaternion).multiply(_spin);
    // 鱼头转到朝左时，贴图会跟着上下颠倒；压一下 Y 把它翻回来。
    const flip = Math.cos(fish.h) < 0 ? -1 : 1;
    mesh.scale.set(fish.L, fish.L * GIRTH * flip, 1);
  }

  /** `fingers` 与 Paper 的指针同源：点下去时鱼会让开，和程序化鱼的手感一致。 */
  update(dt: number, view: View, fingers: readonly Finger[] = []): void {
    if (this.fish.length === 0) return;
    const hx = view.hx * MARGIN;
    const hy = view.hy * MARGIN;
    for (const fish of this.fish) {
      fish.phase += dt;

      // 指尖比目标点更优先：先算有没有东西要躲。
      let avoiding = false;
      for (const finger of fingers) {
        const dx = fish.x - finger.x;
        const dy = fish.y - finger.y;
        const d = Math.hypot(dx, dy);
        if (d < fish.L * AVOID && d > 1e-4) {
          avoiding = true;
          fish.tx = fish.x + (dx / d) * fish.L * 4;
          fish.ty = fish.y + (dy / d) * fish.L * 4;
          break;
        }
      }

      const dx = fish.tx - fish.x;
      const dy = fish.ty - fish.y;
      const dist = Math.hypot(dx, dy);
      if (!avoiding && dist < fish.L) {
        this.pickTarget(fish, { hx, hy });
      } else if (dist > 1e-4) {
        const want = Math.atan2(dy, dx);
        const turn = shortestTurn(fish.h, want);
        const cap = TURN_RATE * dt;
        fish.h += Math.max(-cap, Math.min(cap, turn));
      }

      // 越界时把目标拉回池内，避免鱼贴着池沿来回蹭。
      if (fish.x > hx || fish.x < -hx || fish.y > hy || fish.y < -hy) {
        fish.tx = fish.x * 0.6;
        fish.ty = fish.y * 0.6;
      }

      const speed = fish.v * (avoiding ? 2.6 : 1);
      fish.x += Math.cos(fish.h) * speed * dt;
      fish.y += Math.sin(fish.h) * speed * dt;
      fish.x = Math.max(-hx * 1.04, Math.min(hx * 1.04, fish.x));
      fish.y = Math.max(-hy * 1.04, Math.min(hy * 1.04, fish.y));

      // 轻微起伏，别让所有手绘鱼咬在同一个 z 上。
      fish.z = 0.04 + Math.sin(fish.phase * 0.6) * 0.012;

      this.place(fish);
    }
  }

  /** 视口变了：把目标点重新约束到新的池子里。 */
  layout(view: View): void {
    const hx = view.hx * MARGIN;
    const hy = view.hy * MARGIN;
    for (const fish of this.fish) {
      fish.x = Math.max(-hx, Math.min(hx, fish.x));
      fish.y = Math.max(-hy, Math.min(hy, fish.y));
      this.pickTarget(fish, { hx, hy });
      this.place(fish);
    }
  }

  dispose(): void {
    while (this.fish.length > 0) this.drop(this.fish.length - 1);
  }
}
