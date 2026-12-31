import * as THREE from "three";

/** 첫 화면에 서 있는 마인크래프트 캐릭터 셋. 스킨은 여기서 직접 칠한다 (외부 그림 없음) */
type Look = {
  skin: string; hair: string; eye: string; brow: string;
  top: string; trim: string; string: string; pants: string; shoes: string;
  open?: boolean; bangs: string[];
};

const LOOKS: Look[] = [
  { skin: "#8a5a3c", hair: "#e9e4e8", eye: "#7a3fd0", brow: "#d8d0d8", top: "#6d3fc0", trim: "#cdb2ff", string: "#efe6ff", pants: "#33293f", shoes: "#ece9ee", open: true, bangs: ["XXXXXXXX", "XXXXXXXX", "X..XX..X"] },
  { skin: "#c98f68", hair: "#4a2f22", eye: "#2f8a55", brow: "#3a241a", top: "#23703f", trim: "#e8e4d4", string: "#f4f1e6", pants: "#34363d", shoes: "#dedacb", bangs: ["XXXXXXXX", "XXXXXXXX", "XXX...XX"] },
  { skin: "#9b6a48", hair: "#26212a", eye: "#3b6ea8", brow: "#1b171f", top: "#d9dedd", trim: "#1f9a97", string: "#1f9a97", pants: "#2c2f38", shoes: "#23a7a3", bangs: ["XXXXXXXX", "XX.XXXXX", "X...X.XX"] },
];

type Px = (x: number, y: number) => string;

function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** 한 면을 w x h 도트로 칠한다. 칸마다 밝기를 조금씩 달리해 천 느낌을 낸다 */
function face(w: number, h: number, px: Px, seed: number, grain = 0.09) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const r = rng(seed);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const col = new THREE.Color(px(x, y));
      col.multiplyScalar(1 - grain / 2 + r() * grain);
      g.fillStyle = `#${col.getHexString()}`;
      g.fillRect(x, y, 1, 1);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

/** 면 순서: 오른쪽, 왼쪽, 위, 아래, 앞, 뒤 */
function box(w: number, h: number, d: number, faces: [Px, Px, Px, Px, Px, Px], seed: number) {
  const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]] as const;
  const mats = faces.map((f, i) => new THREE.MeshLambertMaterial({ map: face(sizes[i]![0], sizes[i]![1], f, seed + i * 37) }));
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
}

type Rig = { root: THREE.Group; head: THREE.Group; armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group };

function person(k: Look, seed: number): Rig {
  const root = new THREE.Group();
  const limb = (w: number, h: number, d: number, faces: [Px, Px, Px, Px, Px, Px], x: number, y: number, s: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    const m = box(w, h, d, faces, s);
    m.position.y = -h / 2 + (h === 12 ? 1 : 0);
    if (w === 4 && y < 14) m.position.y = -h / 2;
    g.add(m);
    root.add(g);
    return g;
  };

  // 머리
  const front: Px = (x, y) => {
    if (y < 3) return k.bangs[y]![x] === "X" ? k.hair : k.skin;
    if (y === 3 && (x === 0 || x === 7)) return k.hair;
    if (y === 3 && (x === 1 || x === 2 || x === 5 || x === 6)) return k.brow;
    if (y === 4) {
      if (x === 0 || x === 7) return k.hair;
      if (x === 1 || x === 6) return "#f4f4f4";
      if (x === 2 || x === 5) return k.eye;
    }
    if (y === 5 && (x === 3 || x === 4)) return new THREE.Color(k.skin).multiplyScalar(0.82).getStyle();
    if (y === 6 && x > 2 && x < 5) return new THREE.Color(k.skin).lerp(new THREE.Color("#8a2f2a"), 0.55).getStyle();
    return k.skin;
  };
  const side = (flip: boolean): Px => (x, y) => {
    const fx = flip ? 7 - x : x; // 0 = 뒤통수 쪽
    if (y < 3 || fx < 4 || (y < 5 && fx < 6)) return y > 5 && fx > 1 ? k.skin : k.hair;
    return k.skin;
  };
  const head = new THREE.Group();
  head.position.y = 24;
  const hm = box(8, 8, 8, [side(true), side(false), () => k.hair, () => k.skin, front, (_x, y) => (y > 6 ? k.skin : k.hair)], seed);
  hm.position.y = 4;
  head.add(hm);
  // 머리카락 한 겹 더 (살짝 떠 있는 겉 층)
  const cap = new THREE.Mesh(new THREE.BoxGeometry(8.7, 2.7, 8.7), new THREE.MeshLambertMaterial({ map: face(9, 3, () => k.hair, seed + 5, 0.16) }));
  cap.position.set(0, 7.1, -0.05);
  head.add(cap);
  root.add(head);

  // 몸통
  const chest: Px = (x, y) => {
    if (k.open) {
      if (x === 3 || x === 4) return y > 10 ? k.pants : k.trim;
      return y === 11 ? k.trim : k.top;
    }
    if (y === 0 && x > 1 && x < 6) return x === 2 || x === 5 ? k.trim : k.skin;
    if ((x === 2 || x === 5) && y > 0 && y < 4) return k.string;
    if (y > 6 && y < 10 && x > 0 && x < 7) return new THREE.Color(k.top).multiplyScalar(0.72).getStyle();
    return y === 11 ? k.trim : k.top;
  };
  const plain: Px = (_x, y) => (y === 11 ? k.trim : k.top);
  const body = box(8, 12, 4, [plain, plain, () => k.top, () => k.pants, chest, plain], seed + 300);
  body.position.y = 18;
  root.add(body);

  const sleeve: Px = (_x, y) => (y > 9 ? k.skin : y === 9 ? k.trim : k.top);
  const arm: [Px, Px, Px, Px, Px, Px] = [sleeve, sleeve, () => k.top, () => k.skin, sleeve, sleeve];
  const armR = limb(4, 12, 4, arm, -6, 23, seed + 500);
  const armL = limb(4, 12, 4, arm, 6, 23, seed + 600);
  const leg: Px = (_x, y) => (y > 8 ? k.shoes : k.pants);
  const legs: [Px, Px, Px, Px, Px, Px] = [leg, leg, () => k.pants, () => k.shoes, leg, leg];
  const legR = limb(4, 12, 4, legs, -2, 12, seed + 700);
  const legL = limb(4, 12, 4, legs, 2, 12, seed + 800);
  return { root, head, armL, armR, legL, legR };
}

/** 자리: x, y(떠 있는 높이), z, 크기, 몸 방향 */
const SPOTS = [
  { x: -21, y: 1, z: -8, s: 0.78, ry: 0.42 },
  { x: 0, y: -1, z: 6, s: 1.16, ry: 0.36 },
  { x: 23, y: -8, z: -2, s: 0.84, ry: -0.5 },
];

export class CrewScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1, 1, 400);
  private rigs: Rig[];
  private raf = 0;
  private last = 0;
  private look = { x: 0, y: 0 };
  private aim = { x: 0, y: 0 };
  private ro: ResizeObserver;
  private still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(private host: HTMLElement, onReady: () => void) {
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x7fae92, 2.1));
    const sun = new THREE.DirectionalLight(0xfff3df, 2.3);
    sun.position.set(-30, 50, 60);
    this.scene.add(sun);
    this.rigs = LOOKS.map((k, i) => {
      const rig = person(k, 101 + i * 1000);
      const p = SPOTS[i]!;
      rig.root.position.set(p.x, p.y - 16 * p.s, p.z);
      rig.root.scale.setScalar(p.s);
      rig.root.rotation.y = p.ry;
      this.scene.add(rig.root);
      return rig;
    });
    this.ro = new ResizeObserver(() => this.size());
    this.ro.observe(host);
    this.size();
    addEventListener("pointermove", this.onMove, { passive: true });
    if (!this.still) this.raf = requestAnimationFrame(this.loop);
    onReady();
  }

  private onMove = (e: PointerEvent) => {
    const b = this.host.getBoundingClientRect();
    this.aim.x = Math.max(-1, Math.min(1, (e.clientX - b.left - b.width / 2) / innerWidth * 1.6));
    this.aim.y = Math.max(-1, Math.min(1, (e.clientY - b.top - b.height * 0.4) / innerHeight * 1.6));
  };

  private size() {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // 셋이 항상 다 들어오게 거리를 맞춘다
    const need = Math.max(50 / 2, 70 / 2 / this.camera.aspect);
    this.camera.position.set(0, 2, need / Math.tan((this.camera.fov * Math.PI) / 360) + 8);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
    this.pose(this.still ? 1.2 : performance.now() / 1000);
  }

  private pose(t: number) {
    this.look.x += (this.aim.x - this.look.x) * 0.08;
    this.look.y += (this.aim.y - this.look.y) * 0.08;
    this.rigs.forEach((r, i) => {
      const p = SPOTS[i]!;
      const ph = i * 2.1;
      r.root.position.y = p.y - 16 * p.s + Math.sin(t * 1.1 + ph) * 0.7;
      r.head.rotation.y = this.look.x * 0.55 - p.ry * 0.35 + Math.sin(t * 0.6 + ph) * 0.06;
      r.head.rotation.x = this.look.y * 0.3 + Math.sin(t * 0.8 + ph) * 0.03;
      const sway = Math.sin(t * 1.5 + ph) * 0.05;
      r.armR.rotation.set(0.12 + sway, 0, -0.1 - sway * 0.6);
      r.armL.rotation.set(-0.1 - sway, 0, 0.1 + sway * 0.6);
      r.legR.rotation.x = -0.14;
      r.legL.rotation.x = 0.16;
      if (i === 1) {
        // 가운데는 손을 흔든다
        r.armL.rotation.set(-0.25, 0, 2.72 + Math.sin(t * 5) * 0.16);
        r.legR.rotation.x = 0;
        r.legL.rotation.x = 0;
      } else {
        const w = Math.sin(t * 2.2 + ph) * 0.32;
        r.legR.rotation.x = w;
        r.legL.rotation.x = -w;
        r.armR.rotation.x = -w;
        r.armL.rotation.x = w;
      }
    });
    this.renderer.render(this.scene, this.camera);
  }

  /** 다른 화면을 보는 동안은 멈춘다 */
  setActive(on: boolean) {
    cancelAnimationFrame(this.raf);
    if (on && !this.still) this.raf = requestAnimationFrame(this.loop);
  }

  private loop = (ms: number) => {
    this.raf = requestAnimationFrame(this.loop);
    if (ms - this.last < 1000 / 62 || document.hidden) return;
    this.last = ms;
    this.pose(ms / 1000);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    removeEventListener("pointermove", this.onMove);
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        m.map?.dispose();
        m.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
