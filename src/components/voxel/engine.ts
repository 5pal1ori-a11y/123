import * as THREE from "three";
import { B, BLOCKS, oreOf, type BlockDef } from "@/lib/voxel/blocks";
import { item, maxStack, type Stack } from "@/lib/voxel/items";
import { enchantCosts, enchLevel, enchName, rollEnchants } from "@/lib/voxel/enchant";
import { MINE_D, MINE_H, MINE_SPAWN, MINE_W, MineGen } from "@/lib/voxel/mine";
import { mulberry32 } from "@/lib/voxel/noise";
import { SMELT_SECONDS, SMELT_XP, SMELTING } from "@/lib/voxel/recipes";
import { COLLIDE_SHAPES, DIR6, FRONT, shapeBoxes } from "@/lib/voxel/shapes";
import { rollLoot, SPAWNER_MOBS, type LootTable } from "@/lib/voxel/structures";
import { JOB_BLOCKS, LEVEL_NAMES, levelOf, offerLevel, professionByKey, TRADE_XP, type OfferView } from "@/lib/voxel/trades";
import { DIM_BORDER, DIM_NAME, dimOf, END_OX, NETHER_OX, toNether, toOverworld, WORLD_BORDER, type Dim } from "@/lib/voxel/dims";
import { Redstone } from "./redstone";
import { EFFECT, EFFECTS, isEffect, roman, type Active, type EffectKey } from "@/lib/voxel/effects";
import { WorldEdit, type Vec3 } from "./worldedit";
import type { WildCfg, WildRegion } from "./wild-net";
import { tilePixels, T } from "@/lib/voxel/textures";
import { CS, H, idx, isLeaf, treeShape, WorldGen, type ChunkData, type MobKind } from "@/lib/voxel/worldgen";
import { buildFirstPersonArm, buildSteve, makeSkinTexture, poseSteve, type SteveLimbs } from "@/components/world/steve-model";
import { getAtlas, heldPixels } from "./atlas";
import { armorReduce, Inventory } from "./inventory";
import { animateMob, createMob, disposeMob, MOBS, setWoolColor, type Mob } from "./mobs";
import { BlockParticles } from "./particles";
import { RemotePlayers } from "./remotes";
import { createShadowStub, markCasters, SunShadow } from "./sun-shadow";
import { sfx, soundOf } from "./sound";
import type { WildSave } from "./wild-net";
import { ckey, isOpaque, isSolid, makeMaterials, VoxelWorld, type ChunkSource } from "./world";

export type Mode = "wild" | "mine";
export type GameMode = "survival" | "creative" | "adventure" | "spectator";
export const GAME_MODES: GameMode[] = ["survival", "creative", "adventure", "spectator"];
export const GAME_MODE_NAME: Record<GameMode, string> = { survival: "서바이벌", creative: "크리에이티브", adventure: "모험", spectator: "관전" };
export type ChatLine = { text: string; color?: string };
type Rules = {
  keepInventory: boolean;
  doDaylightCycle: boolean;
  doMobSpawning: boolean;
  doWeatherCycle: boolean;
  mobGriefing: boolean;
  naturalRegeneration: boolean;
  fallDamage: boolean;
  fireDamage: boolean;
  drowningDamage: boolean;
  showDeathMessages: boolean;
};
const DEFAULT_RULES: Rules = {
  keepInventory: false,
  doDaylightCycle: true,
  doMobSpawning: true,
  doWeatherCycle: true,
  mobGriefing: true,
  naturalRegeneration: true,
  fallDamage: true,
  fireDamage: true,
  drowningDamage: true,
  showDeathMessages: true,
};
export type Difficulty = "peaceful" | "easy" | "normal" | "hard";
const NV_KEY = "does-wild:night-vision";

export type HudState = {
  hp: number;
  food: number;
  air: number;
  armor: number;
  pos: [number, number, number];
  biome: string;
  facing: string;
  time: number;
  fps: number;
  chunks: number;
  light: number;
  underwater: boolean;
  dead: boolean;
  breaking: number;
  target: string | null;
  mobs: number;
  sneaking: boolean;
  sprinting: boolean;
  xpLevel: number;
  /** 0~1 다음 레벨까지 */
  xpProgress: number;
  /** 황금 사과 노란 하트 */
  absorb: number;
  /** 나침반 · 시계를 들면 보이는 글 */
  heldInfo: string | null;
  blocking: boolean;
  /** 지금 있는 차원 */
  dim: string;
  /** 보스 체력 막대 (엔더 드래곤) */
  boss: { name: string; frac: number } | null;
  gameMode: GameMode;
  flying: boolean;
  effects: { key: EffectKey; name: string; amp: number; t: number; color: string }[];
};

export type GuiOpen =
  | { kind: "inventory" }
  | { kind: "crafting" }
  | { kind: "furnace"; key: string }
  | { kind: "chest"; key: string }
  | { kind: "enchanting"; key: string }
  | { kind: "trade"; mob: number; job: string; level: string; xp: number; offers: OfferView[] };

export type Furnace = { input: Stack | null; fuel: Stack | null; output: Stack | null; burn: number; burnMax: number; cook: number };

export type EngineEvents = {
  hud: (h: HudState) => void;
  inv: () => void;
  gui: (g: GuiOpen) => void;
  death: (msg: string) => void;
  message: (text: string) => void;
  lock: (locked: boolean) => void;
  mined?: (cells: [number, number, number][]) => void;
  /** 채팅 창에 한 줄 */
  chat?: (line: ChatLine) => void;
};

export type MineInfo = { day: string; seed: number; ore: import("@/lib/voxel/blocks").OreKey; need: number };

/** 멀티 야생: 서버에서 받은 공유 월드 + 서버로 보내는 통로 */
export type WildMulti = {
  seed: number;
  t0: number;
  edits: number[];
  chests: Record<string, (Stack | null)[]>;
  state: WildSave | null;
  send: {
    edits: (flat: number[]) => void;
    chest: (key: string, slots: (Stack | null)[] | null) => void;
    pos: (p: number[], sneak: 0 | 1) => void;
    swing: () => void;
    save: (s: WildSave) => void;
    social?: (payload: Record<string, unknown>) => void;
  };
  op?: boolean;
  warps?: Record<string, number[]>;
  regions?: WildRegion[];
  cfg?: WildCfg;
  myName?: string;
};

/** 멀티 야생 랜덤 스폰 반경 */
const WILD_SPAWN_R = 1200;
/** 120fps 상한 — rAF 간격 편차를 감안해 살짝 여유를 둔다 */
const FRAME_MIN_MS = 1000 / 120 - 0.5;

type SaveData = {
  v: 1;
  seed: number;
  pos: [number, number, number];
  yaw: number;
  pitch: number;
  hp: number;
  food: number;
  sat: number;
  inv: ReturnType<Inventory["serialize"]>;
  spawn: [number, number, number];
  time: number;
  edits: Record<string, number[]>;
  chests: Record<string, (Stack | null)[]>;
  furnaces: Record<string, Furnace>;
  xp?: number;
  /** 리스폰 지점이 침대인지 */
  bed?: boolean;
  /** 광산 수레 위치 */
  carts?: number[][];
  /** 주민 직업 · 경험치 · 거래 횟수 */
  villagers?: Record<string, VillagerState>;
  gm?: GameMode;
  fx?: [string, number, number][];
  homes?: Record<string, number[]>;
  warps?: Record<string, number[]>;
  regions?: WildRegion[];
  worldSpawn?: number[];
  rules?: Partial<Rules>;
  difficulty?: Difficulty;
  weather?: "clear" | "rain" | "thunder";
};

type VillagerState = { job: string; xp: number; uses: number[]; restock: number; ws?: string };
type Cart = { pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Group; mats: THREE.MeshBasicMaterial[]; hurt: number };
type Fireball = { pos: THREE.Vector3; vel: THREE.Vector3; small: boolean; mesh: THREE.Mesh; life: number; fromPlayer?: boolean };
type Thrown = { kind: "pearl" | "eye"; pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Mesh; life: number; target?: THREE.Vector3 };

type Drop = { pos: THREE.Vector3; vel: THREE.Vector3; stack: Stack; age: number; obj: THREE.Mesh; mats: THREE.MeshBasicMaterial[]; spin: number };
type Orb = { pos: THREE.Vector3; vel: THREE.Vector3; value: number; age: number; sprite: THREE.Sprite };
type Tnt = { pos: THREE.Vector3; vel: THREE.Vector3; fuse: number; mesh: THREE.Mesh; mats: THREE.MeshBasicMaterial[] };
type Arrow = { pos: THREE.Vector3; vel: THREE.Vector3; fromPlayer: boolean; dmg: number; mesh: THREE.Mesh; stuck: number; life: number };

const GRAVITY = 32;
/** 마인크래프트처럼 최고 높이 약 1.25칸 → 한 칸 블록 위로 올라설 수 있다 */
const JUMP_V = 9.6;
/** 넉백: 마인크래프트 0.4칸/틱 */
const KNOCK_H = 8;
const KNOCK_V = 7.2;
const BREAK_DELAY = 0.25;
const WALK = 4.317;
const SPRINT = 5.612;
const SNEAK = 1.295;
const EYE = 1.62;
const SNEAK_EYE = 1.27;
const HALF = 0.3;
const REACH = 4.5;
const DAY_SECONDS = 1200;

const SOLID_SHAPES = new Set(["cube", "farmland", "cactus"]);
const NEIGHBORS7 = [
  [0, 0, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;
const solidAt = (id: number) => isSolid(id) && SOLID_SHAPES.has(BLOCKS[id]!.shape);
/** 광석을 캘 때 나오는 경험치 [최소, 최대] */
const ORE_XP: Record<string, [number, number]> = {
  coal_ore: [0, 2],
  diamond_ore: [3, 7],
  emerald_ore: [3, 7],
  lapis_ore: [2, 5],
  redstone_ore: [1, 5],
  spawner: [15, 43],
};
/** 마인크래프트 레벨당 필요 경험치 */
const xpNeed = (lvl: number) => (lvl >= 30 ? 9 * lvl - 158 : lvl >= 15 ? 5 * lvl - 38 : 2 * lvl + 7);
const SHIELD_SLOW = 0.3;

class MineSource implements ChunkSource {
  constructor(private gen: MineGen) {}
  generate(cx: number, cz: number): ChunkData | null {
    if (cx < 0 || cz < 0 || cx * CS >= MINE_W || cz * CS >= MINE_D) return null;
    const blocks = new Uint8Array(CS * CS * H);
    for (let y = 0; y < MINE_H; y++)
      for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) blocks[idx(x, y, z)] = this.gen.block(cx * CS + x, y, cz * CS + z);
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) blocks[idx(x, MINE_H, z)] = B.bedrock;
    const meta = new Uint8Array(CS * CS * H);
    for (const [x, y, z] of this.gen.torches()) {
      if (Math.floor(x / CS) === cx && Math.floor(z / CS) === cz) blocks[idx(x & 15, y, z & 15)] = B.torch;
    }
    return {
      cx,
      cz,
      blocks,
      meta,
      biomes: new Uint8Array(256),
      grass: new Uint32Array(256).fill(0x91bd59),
      foliage: new Uint32Array(256).fill(0x77ab2f),
      animals: [],
    };
  }
}

const SAVE_PREFIX = "does-wild:v1:";

export class VoxelEngine {
  readonly inv = new Inventory();
  readonly chests = new Map<string, (Stack | null)[]>();
  readonly furnaces = new Map<string, Furnace>();
  readonly mode: Mode;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private world: VoxelWorld;
  private gen: WorldGen | null = null;
  private mineGen: MineGen | null = null;
  private mats: ReturnType<typeof makeMaterials>;
  private container: HTMLElement;
  private raf = 0;
  private last = performance.now();
  private disposed = false;
  private cleanup: (() => void)[] = [];

  /* 플레이어 */
  pos = new THREE.Vector3();
  private vel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private onGround = false;
  private spawn = new THREE.Vector3();
  hp = 20;
  food = 20;
  private sat = 5;
  private exhaustion = 0;
  private air = 300;
  private regenT = 0;
  private starveT = 0;
  private hurtT = 0;
  private invulnT = 0;
  private fallStart = 0;
  private burnT = 0;
  private lavaT = 0;
  private drownT = 0;
  private cactusT = 0;
  dead = false;
  private sneaking = false;
  private sneakT = 0;
  private sprinting = false;
  private sprintLatch = false;
  private lastW = 0;
  private inWater = false;
  private headInWater = false;
  private inLava = false;

  /* 입력 */
  private keys = new Set<string>();
  private inputOn = true;
  private locked = false;
  private mouseL = false;
  private mouseR = false;
  private useCooldown = 0;
  private attackCharge = 0;
  private mobileMove = { x: 0, y: 0 };
  private mobileJump = false;
  private touch = false;
  /** 0 1인칭 · 1 뒤에서 · 2 앞에서 (F5) */
  private viewMode: 0 | 1 | 2 = 0;
  showDebug = false;

  /* 경험치 · 효과 */
  private xpTotal = 0;
  xpLevel = 0;
  private xpProg = 0;
  private orbs: Orb[] = [];
  private absorb = 0;
  private regenFx = 0;
  private regenTick = 0;
  /** 마법 부여대 결과를 정하는 씨앗 (부여할 때마다 바뀐다) */
  enchSeed = Math.floor(Math.random() * 2 ** 31);
  private tnts: Tnt[] = [];
  /** 아직 열지 않은 구조물 상자 → 전리품 표 */
  private lootChests = new Map<string, LootTable>();
  private spawners = new Map<string, { pos: [number, number, number]; kind: number; t: number }>();
  private onPlate = false;
  private bedSpawn = false;
  private blocking = false;
  private blockingOff = false;
  /** 먹기 · 활 당기기를 왼손으로 하는 중 */
  private useOff = false;
  private hitWall = false;
  private eggT = new WeakMap<Mob, number>();
  private noteMeta = new Map<string, number>();
  /* 레드스톤 · 광산 수레 · 차원 */
  private rs!: Redstone;
  private pressedPlates = new Set<string>();
  private carts: Cart[] = [];
  private riding: Cart | null = null;
  private fireballs: Fireball[] = [];
  private thrown: Thrown[] = [];
  private portalT = 0;
  private portalCool = 0;
  private villagerState = new Map<string, VillagerState>();
  /** 흐른 게임 시간 (초) — 주민 재입고 */
  private worldTime = 0;
  private beams = new Map<Mob, THREE.Line>();
  private dragonGone = false;
  private baseMinLight = 0;
  /* 게임 모드 · 효과 · 명령어 */
  gameMode: GameMode = "survival";
  private flying = false;
  private lastSpace = 0;
  private effects = new Map<EffectKey, Active>();
  private fxTick = new Map<EffectKey, number>();
  readonly we: WorldEdit;
  private wandHold = false;
  private homes = new Map<string, number[]>();
  private warps: Record<string, number[]> = {};
  private regions: WildRegion[] = [];
  private worldSpawn = new THREE.Vector3();
  private rules: Rules = { ...DEFAULT_RULES };
  difficulty: Difficulty = "normal";
  private isOp = true;
  private pvpOn = true;
  private backPos: number[] | null = null;
  private lastPm: string | null = null;
  private weather: "clear" | "rain" | "thunder" = "clear";
  private weatherT = 600 + Math.random() * 1200;
  private rain: THREE.LineSegments | null = null;
  private flashT = 0;
  private myName = "나";
  private regionWarnT = 0;

  /* 블록 부수기 */
  private breakCell: [number, number, number] | null = null;
  private breakProgress = 0;
  private breakDelay = 0;
  private breakTick = 0;
  private stepDist = 0;
  private eatSoundT = 0;
  private mobVoice = new WeakMap<Mob, number>();
  private particles: BlockParticles;
  private eatT = 0;
  private bowT = 0;

  /* 세계 */
  private time = 0.05;
  private renderDist: number;
  private mobs: Mob[] = [];
  private drops: Drop[] = [];
  private arrows: Arrow[] = [];
  private liquidQueue = new Map<string, number>();
  private spawnT = 0;
  private hudT = 0;
  private saveT = 0;
  private frames = 0;
  private fpsT = 0;
  private fps = 0;
  private seed: number;
  private events: EngineEvents;
  private mineInfo: MineInfo | null;
  private minedCells = new Map<string, [number, number, number]>();
  private shopKey: string;
  private animalsDone = new Set<string>();
  private multi: WildMulti | null;
  private remotes: RemotePlayers | null = null;
  private shadow: SunShadow | null = null;
  private shadowStub: THREE.WebGLRenderTarget;
  private shadowFrame = 0;
  private outbox: number[] = [];
  private applyingRemote = false;
  private lastSwing = 0;
  private needSettle = false;

  /* 그리기 */
  private outline: THREE.LineSegments;
  private crack: THREE.Mesh;
  private crackTex: THREE.Texture[] = [];
  private hand = new THREE.Group();
  private handL = new THREE.Group();
  private heldMesh: THREE.Object3D | null = null;
  private heldMeshL: THREE.Object3D | null = null;
  private heldKey = "";
  private heldKeyL = "";
  private tpKey = "";
  private tpKeyL = "";
  private tpHeld: THREE.Object3D | null = null;
  private tpHeldL: THREE.Object3D | null = null;
  private armMats: THREE.MeshLambertMaterial[] = [];
  private skin: THREE.Texture;
  /** poseSteve 가 root 위치를 덮어써서 월드 배치는 바깥 그룹으로 한다 */
  private steveHolder = new THREE.Group();
  private steve: { root: THREE.Group; limbs: SteveLimbs } | null = null;
  private steveMats: THREE.MeshLambertMaterial[] = [];
  private sun: THREE.Mesh;
  private moon: THREE.Mesh;
  private stars: THREE.Points;
  private clouds: THREE.Mesh;
  private skyGroup = new THREE.Group();
  private ambient = new THREE.AmbientLight(0xffffff, 1);
  private swingT = 0;

  constructor(
    container: HTMLElement,
    opts: { mode: Mode; seed?: number; shop: string; events: EngineEvents; mine?: MineInfo; skinUrl?: string; fresh?: boolean; multi?: WildMulti },
  ) {
    this.container = container;
    this.mode = opts.mode;
    this.events = opts.events;
    this.mineInfo = opts.mine ?? null;
    this.shopKey = opts.shop;
    this.multi = this.mode === "wild" ? (opts.multi ?? null) : null;
    this.touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    this.renderDist = this.mode === "mine" ? 3 : this.touch ? 4 : 6;

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.touch ? 1.5 : 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.touchAction = "none";

    this.camera = new THREE.PerspectiveCamera(70, container.clientWidth / container.clientHeight, 0.05, this.renderDist * 16 + 80);
    this.scene.add(this.camera);
    this.scene.add(this.ambient);

    this.mats = makeMaterials(getAtlas());
    this.baseMinLight = this.mats.uniforms.uMinLight.value;
    this.shadowStub = createShadowStub(this.renderer);
    this.mats.uniforms.uShadowMap.value = this.shadowStub.depthTexture;
    if (this.mode !== "mine") {
      this.shadow = new SunShadow(this.touch ? 1024 : 2048, this.touch ? 30 : 46, this.shadowStub.depthTexture!);
    }
    const group = new THREE.Group();
    this.scene.add(group);

    const saved = this.mode === "wild" && !opts.fresh && !this.multi ? this.readSave() : null;
    this.seed = this.multi?.seed ?? saved?.seed ?? opts.seed ?? Math.floor(Math.random() * 2 ** 31);
    if (this.mode === "mine") {
      this.mineGen = new MineGen(this.mineInfo!.seed);
      this.world = new VoxelWorld(new MineSource(this.mineGen), group, this.mats, B.bedrock);
    } else {
      this.gen = new WorldGen(this.seed);
      this.world = new VoxelWorld(this.gen, group, this.mats, 0);
    }

    this.we = new WorldEdit({
      get: (x, y, z) => this.world.get(x, y, z),
      getMeta: (x, y, z) => this.world.getMeta(x, y, z),
      set: (x, y, z, id, meta) => {
        if (!this.world.chunkAt(x, z)) return false;
        this.world.set(x, y, z, id, meta);
        this.scheduleLiquid(x, y, z);
        return true;
      },
    });
    this.rs = new Redstone({
      get: (x, y, z) => this.world.get(x, y, z),
      getMeta: (x, y, z) => this.world.getMeta(x, y, z),
      set: (x, y, z, id, meta) => {
        if (this.world.chunkAt(x, z)) this.world.set(x, y, z, id, meta);
      },
      actuate: (x, y, z, on) => this.actuate(x, y, z, on),
      plateDown: (x, y, z) => this.pressedPlates.has(`${x},${y},${z}`),
    });
    if (saved) this.applySave(saved);
    else if (this.multi) this.joinMulti(this.multi);
    else this.newGame();
    if (!saved && this.mode === "wild") this.worldSpawn.copy(this.pos);
    if (this.mode === "wild" && this.nightVisionPref() && !this.effects.has("night_vision")) this.effects.set("night_vision", { t: Infinity, amp: 0 });
    if (this.multi) {
      this.world.onRecord = (x, y, z, v) => {
        if (!this.applyingRemote) this.outbox.push(x, y, z, v);
      };
      this.remotes = new RemotePlayers(this.scene);
    }

    /* 선택 테두리 · 금 가는 효과 */
    const eg = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
    this.outline = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }));
    this.outline.visible = false;
    this.scene.add(this.outline);
    for (let i = 0; i < 10; i++) this.crackTex.push(canvasTex(tilePixels(`destroy_stage_${i}`)));
    this.crack = new THREE.Mesh(
      new THREE.BoxGeometry(1.006, 1.006, 1.006),
      new THREE.MeshBasicMaterial({ map: this.crackTex[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }),
    );
    this.crack.visible = false;
    this.scene.add(this.crack);
    this.particles = new BlockParticles(getAtlas(), (x, y, z) => solidAt(this.world.get(x, y, z)));
    this.scene.add(this.particles.points);
    this.syncParticleScale();

    /* 손 · 캐릭터 */
    this.skin = makeSkinTexture({ shirt: 0x2aa7b8, hair: 0x3b2414, pants: 0x3b3f9e, seed: 42 });
    this.buildHand();
    if (opts.skinUrl) this.loadSkin(opts.skinUrl);

    /* 하늘 */
    this.sun = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ map: sunTex(false), transparent: true, depthWrite: false, fog: false }));
    this.moon = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ map: sunTex(true), transparent: true, depthWrite: false, fog: false }));
    const starGeo = new THREE.BufferGeometry();
    const sp = new Float32Array(900 * 3);
    const rr = mulberry32(7);
    for (let i = 0; i < 900; i++) {
      const u = rr() * 2 - 1;
      const a = rr() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      sp.set([Math.cos(a) * s * 380, u * 380, Math.sin(a) * s * 380], i * 3);
    }
    starGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
    this.skyGroup.add(this.sun, this.moon, this.stars);
    this.sun.renderOrder = -10;
    this.moon.renderOrder = -10;
    this.stars.renderOrder = -11;
    this.scene.add(this.skyGroup);
    this.clouds = new THREE.Mesh(
      new THREE.PlaneGeometry(1600, 1600),
      new THREE.MeshBasicMaterial({ map: cloudTex(), transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    );
    this.clouds.rotation.x = -Math.PI / 2;
    this.clouds.position.y = 120;
    this.clouds.visible = this.mode === "wild";
    this.scene.add(this.clouds);
    this.scene.fog = new THREE.Fog(0x9fc7ff, 60, 90);

    if (this.mode === "mine") {
      this.mats.uniforms.uMinLight.value = 0.3;
      this.mats.uniforms.uDaylight.value = 0;
      this.mats.uniforms.uFogColor.value.set(0x040404).convertLinearToSRGB();
      this.mats.uniforms.uFogNear.value = 26;
      this.mats.uniforms.uFogFar.value = 48;
      this.scene.background = new THREE.Color(0x040404);
      // 지형은 셰이더에서 안개를 직접 입히므로, 몹 · 아이템도 같은 거리에서 어둠에 묻히게 맞춘다
      this.scene.fog = new THREE.Fog(0x040404, 26, 48);
      this.skyGroup.visible = false;
    }

    this.bindInput();
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(container);
    this.cleanup.push(() => ro.disconnect());

    /* 시작 위치 주변 청크를 미리 만든다 */
    const pcx = Math.floor(this.pos.x / CS);
    const pcz = Math.floor(this.pos.z / CS);
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) this.loadChunk(pcx + dx, pcz + dz);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const c = this.world.chunks.get(ckey(pcx + dx, pcz + dz));
        if (c && this.world.hasNeighbors(c.cx, c.cz)) this.world.rebuild(c);
      }
    if (!saved && this.mode === "wild") this.settleSpawn();
    this.loop();
  }

  /* ───────────── 저장 ───────────── */

  private saveKey() {
    return `${SAVE_PREFIX}${this.shopKey}`;
  }

  private readSave(): SaveData | null {
    try {
      const raw = localStorage.getItem(this.saveKey());
      if (!raw) return null;
      const d = JSON.parse(raw) as SaveData;
      return d?.v === 1 ? d : null;
    } catch {
      return null;
    }
  }

  save() {
    if (this.mode !== "wild" || this.disposed) return;
    if (this.multi) {
      this.flushOutbox();
      this.multi.send.save({
        inv: this.inv.serialize(),
        hp: this.dead ? 20 : this.hp,
        food: this.dead ? 20 : this.food,
        sat: this.sat,
        xp: this.xpTotal,
        homes: Object.fromEntries(this.homes),
        gm: GAME_MODES.indexOf(this.gameMode),
        fx: this.fxSave(),
      });
      return;
    }
    const edits: Record<string, number[]> = {};
    for (const [k, m] of this.world.edits) {
      if (!m.size) continue;
      const arr: number[] = [];
      for (const [i, v] of m) arr.push(i, v);
      edits[k] = arr;
    }
    const data: SaveData = {
      v: 1,
      seed: this.seed,
      pos: [this.pos.x, this.pos.y, this.pos.z],
      yaw: this.yaw,
      pitch: this.pitch,
      hp: this.hp,
      food: this.food,
      sat: this.sat,
      inv: this.inv.serialize(),
      spawn: [this.spawn.x, this.spawn.y, this.spawn.z],
      time: this.time,
      edits,
      chests: Object.fromEntries(this.chests),
      furnaces: Object.fromEntries(this.furnaces),
      xp: this.xpTotal,
      bed: this.bedSpawn,
      carts: this.carts.map((c) => [c.pos.x, c.pos.y, c.pos.z]),
      villagers: Object.fromEntries(this.villagerState),
      gm: this.gameMode,
      fx: this.fxSave(),
      homes: Object.fromEntries(this.homes),
      warps: this.warps,
      regions: this.regions,
      worldSpawn: [this.worldSpawn.x, this.worldSpawn.y, this.worldSpawn.z],
      rules: this.rules,
      difficulty: this.difficulty,
      weather: this.weather,
    };
    try {
      localStorage.setItem(this.saveKey(), JSON.stringify(data));
    } catch {
      this.events.message("저장 공간이 부족해서 월드를 저장하지 못했어요");
    }
  }

  static clearSave(shop: string) {
    try {
      localStorage.removeItem(`${SAVE_PREFIX}${shop}`);
    } catch {
      /* 무시 */
    }
  }

  static hasSave(shop: string) {
    try {
      return Boolean(localStorage.getItem(`${SAVE_PREFIX}${shop}`));
    } catch {
      return false;
    }
  }

  private applySave(d: SaveData) {
    this.pos.set(...d.pos);
    this.yaw = d.yaw;
    this.pitch = d.pitch;
    this.hp = d.hp > 0 ? d.hp : 20;
    this.food = d.food;
    this.sat = d.sat;
    this.inv.load(d.inv);
    this.spawn.set(...d.spawn);
    this.bedSpawn = !!d.bed;
    this.time = d.time;
    for (const [k, arr] of Object.entries(d.edits ?? {})) {
      const m = new Map<number, number>();
      for (let i = 0; i + 1 < arr.length; i += 2) m.set(arr[i]!, arr[i + 1]!);
      this.world.edits.set(k, m);
    }
    for (const [k, v] of Object.entries(d.chests ?? {})) this.chests.set(k, v);
    for (const [k, v] of Object.entries(d.furnaces ?? {})) this.furnaces.set(k, v);
    this.setXp(d.xp ?? 0);
    this.fallStart = this.pos.y;
    for (const [k, v] of Object.entries(d.villagers ?? {})) this.villagerState.set(k, v);
    for (const c of d.carts ?? []) if (c.length === 3) this.pendingCarts.push(c as [number, number, number]);
    if (d.gm && GAME_MODES.includes(d.gm)) this.gameMode = d.gm;
    this.fxLoad(d.fx);
    for (const [k, v] of Object.entries(d.homes ?? {})) this.homes.set(k, v);
    this.warps = d.warps ?? {};
    this.regions = d.regions ?? [];
    if (d.worldSpawn?.length === 3) this.worldSpawn.set(d.worldSpawn[0]!, d.worldSpawn[1]!, d.worldSpawn[2]!);
    else this.worldSpawn.copy(this.spawn);
    this.rules = { ...DEFAULT_RULES, ...(d.rules ?? {}) };
    if (d.difficulty) this.difficulty = d.difficulty;
    if (d.weather) this.weather = d.weather;
    this.flying = this.gameMode === "spectator";
  }

  private fxSave(): [string, number, number][] {
    return [...this.effects].map(([k, a]) => [k, Number.isFinite(a.t) ? Math.round(a.t) : -1, a.amp]);
  }
  private fxLoad(list?: [string, number, number][]) {
    this.effects.clear();
    for (const [k, t, amp] of list ?? []) if (isEffect(k)) this.effects.set(k, { t: t < 0 ? Infinity : t, amp });
  }
  private pendingCarts: [number, number, number][] = [];

  /* ───────────── 멀티 야생 ───────────── */

  /** 서버 월드(편집 · 상자 · 내 가방)를 덮고 아무 육지에서 시작한다 */
  private joinMulti(m: WildMulti) {
    this.storeEdits(m.edits);
    for (const [k, v] of Object.entries(m.chests)) this.chests.set(k, v);
    if (m.state) {
      this.inv.load(m.state.inv as Parameters<Inventory["load"]>[0]);
      this.hp = m.state.hp > 0 ? Math.min(20, m.state.hp) : 20;
      this.food = Math.min(20, Math.max(0, m.state.food));
      this.sat = Math.max(0, m.state.sat);
      this.setXp(typeof m.state.xp === "number" ? m.state.xp : 0);
      for (const [k, v] of Object.entries(m.state.homes ?? {})) this.homes.set(k, v);
      const gm = GAME_MODES[m.state.gm ?? 0];
      if (gm && (m.op || gm === "survival")) this.gameMode = gm;
      this.fxLoad(m.state.fx);
    }
    this.isOp = Boolean(m.op);
    this.warps = m.warps ?? {};
    this.regions = m.regions ?? [];
    this.pvpOn = m.cfg?.pvp ?? true;
    this.myName = m.myName ?? "나";
    this.flying = this.gameMode === "spectator";
    this.time = this.sharedTime();
    const cs = m.cfg?.spawn;
    const s = cs ? { x: cs[0] + 0.5, y: cs[1], z: cs[2] + 0.5 } : this.gen!.randomSpawn(WILD_SPAWN_R);
    if (cs) this.worldSpawn.set(cs[0] + 0.5, cs[1], cs[2] + 0.5);
    else this.worldSpawn.copy(this.gen!.findSpawn() as unknown as THREE.Vector3);
    this.pos.set(s.x, s.y, s.z);
    this.yaw = Math.random() * Math.PI * 2;
    this.spawn.copy(this.pos);
    this.fallStart = this.pos.y;
  }

  /** 아직 안 불러온 청크의 편집은 저장해 뒀다가 청크를 만들 때 덮는다 */
  private storeEdits(flat: number[]) {
    for (let i = 0; i + 3 < flat.length; i += 4) {
      const x = flat[i]!;
      const y = flat[i + 1]!;
      const z = flat[i + 2]!;
      const key = ckey(Math.floor(x / CS), Math.floor(z / CS));
      let m = this.world.edits.get(key);
      if (!m) this.world.edits.set(key, (m = new Map()));
      m.set(idx(x & 15, y, z & 15), flat[i + 3]!);
    }
  }

  private sharedTime() {
    const t0 = this.multi?.t0 ?? Date.now();
    return (((Date.now() - t0) / 1000 / DAY_SECONDS + 0.05) % 1 + 1) % 1;
  }

  /** 다른 사람이 바꾼 블록 */
  applyRemoteEdits(flat: number[]) {
    this.applyingRemote = true;
    try {
      const later: number[] = [];
      for (let i = 0; i + 3 < flat.length; i += 4) {
        const x = flat[i]!;
        const y = flat[i + 1]!;
        const z = flat[i + 2]!;
        const v = flat[i + 3]!;
        if (!this.world.chunkAt(x, z)) {
          later.push(x, y, z, v);
          continue;
        }
        const id = v & 0xff;
        const meta = v >> 8;
        const before = this.world.get(x, y, z);
        if (before === id && this.world.getMeta(x, y, z) === meta) continue;
        this.world.set(x, y, z, id, meta);
        const key = `${x},${y},${z}`;
        if (before === B.chest && id !== B.chest) this.chests.delete(key);
        if ((before === B.furnace || before === B.litFurnace) && id !== B.furnace && id !== B.litFurnace) this.furnaces.delete(key);
        if (id === 0 && before && !BLOCKS[before]!.liquid) this.particles.burst(before, x, y, z, this.lightBright(x, y, z));
      }
      if (later.length) this.storeEdits(later);
    } finally {
      this.applyingRemote = false;
    }
  }

  applyRemoteChest(key: string, slots: (Stack | null)[] | null) {
    if (slots) this.chests.set(key, slots);
    else this.chests.delete(key);
  }

  /** 상자 창을 닫을 때 내용을 서버에 올린다 */
  syncChest(key: string) {
    const c = this.chests.get(key);
    if (this.multi && c) this.multi.send.chest(key, c);
  }

  remoteKnow(id: string, name: string, skin?: string) {
    this.remotes?.know(id, name, skin);
  }

  remoteMove(id: string, p: number[], sneak: 0 | 1) {
    this.remotes?.move(id, p, sneak);
  }

  remoteSwing(id: string) {
    this.remotes?.swing(id);
  }

  remoteGone(id: string) {
    this.remotes?.remove(id);
  }

  get playersNearby() {
    return this.remotes?.count ?? 0;
  }

  private flushOutbox() {
    if (!this.multi || !this.outbox.length) return;
    this.multi.send.edits(this.outbox);
    this.outbox = [];
  }

  private tickMulti(dt: number) {
    const m = this.multi;
    if (!m) return;
    this.flushOutbox();
    const r = (n: number) => Math.round(n * 100) / 100;
    if (!this.dead && this.gameMode !== "spectator" && !this.effects.has("invisibility")) m.send.pos([r(this.pos.x), r(this.pos.y), r(this.pos.z), r(this.yaw), r(this.pitch)], this.sneaking ? 1 : 0);
    if (this.swingT > this.lastSwing + 0.01) m.send.swing();
    this.lastSwing = this.swingT;
    this.remotes?.update(dt, (x, y, z) => {
      const [s, b] = this.world.lightAt(Math.floor(x), Math.floor(y), Math.floor(z));
      return brightness(Math.max((s / 15) * this.daylight(), b / 15), this.mats.uniforms.uMinLight.value);
    });
  }

  private newGame() {
    if (this.mode === "mine") {
      this.pos.set(MINE_SPAWN.x, MINE_SPAWN.y, MINE_SPAWN.z);
      this.spawn.copy(this.pos);
      this.yaw = Math.PI;
      this.inv.slots[0] = { id: "diamond_pickaxe", count: 1 };
      this.inv.slots[1] = { id: "torch", count: 64 };
      this.inv.slots[2] = { id: "diamond_shovel", count: 1 };
      this.inv.changed();
      return;
    }
    const s = this.gen!.findSpawn();
    this.pos.set(s.x, s.y, s.z);
    this.spawn.copy(this.pos);
    this.fallStart = this.pos.y;
  }

  /** 스폰 기둥의 실제 지면 위로 올린다 */
  private settleSpawn() {
    const x = Math.floor(this.pos.x);
    const z = Math.floor(this.pos.z);
    let y = H - 2;
    while (y > 1 && !solidAt(this.world.get(x, y, z)) && !BLOCKS[this.world.get(x, y, z)]!.liquid) y--;
    this.pos.y = y + 1;
    this.spawn.copy(this.pos);
    this.fallStart = this.pos.y;
  }

  /* ───────────── 청크 ───────────── */

  private loadChunk(cx: number, cz: number) {
    const key = ckey(cx, cz);
    if (this.world.chunks.has(key)) return;
    const c = this.world.load(cx, cz, this.world.edits.get(key));
    if (!c) return;
    if (this.mode === "wild") {
      for (const l of c.loot ?? []) {
        const k = `${l.x},${l.y},${l.z}`;
        if (!this.chests.has(k) && BLOCKS[this.world.get(l.x, l.y, l.z)]!.gui === "chest") this.lootChests.set(k, l.table);
      }
      for (const [sx, sy, sz, kind] of c.spawners ?? []) this.spawners.set(`${sx},${sy},${sz}`, { pos: [sx, sy, sz], kind, t: 2 + Math.random() * 8 });
    }
    if (this.animalsDone.has(key)) return;
    this.animalsDone.add(key);
    if (this.mode !== "wild") return;
    for (const a of c.animals) {
      if (this.mobs.length > 80) break;
      this.addMob(a.kind, a.x, a.y, a.z, true);
    }
  }

  private updateChunks() {
    const pcx = Math.floor(this.pos.x / CS);
    const pcz = Math.floor(this.pos.z / CS);
    const R = this.renderDist;
    const start = performance.now();
    const want: [number, number, number][] = [];
    for (let dz = -R - 1; dz <= R + 1; dz++)
      for (let dx = -R - 1; dx <= R + 1; dx++) {
        const d = dx * dx + dz * dz;
        if (d > (R + 1.5) * (R + 1.5)) continue;
        want.push([pcx + dx, pcz + dz, d]);
      }
    want.sort((a, b) => a[2] - b[2]);
    // 생성(청크당 10ms 이상)이 예산을 다 써서 메시가 굶지 않도록, 매 프레임 메시·생성을 최소 1개씩 보장
    let meshed = 0;
    for (const [cx, cz, d] of want) {
      if (d > R * R + 1) continue;
      if (meshed >= 3 || (meshed > 0 && performance.now() - start > 8)) break;
      const c = this.world.chunks.get(ckey(cx, cz));
      if (c?.dirty && this.world.hasNeighbors(cx, cz)) {
        this.world.rebuild(c);
        meshed++;
      }
    }
    let made = 0;
    for (const [cx, cz] of want) {
      if (made >= 2 || (made > 0 && performance.now() - start > 10)) break;
      if (!this.world.chunks.has(ckey(cx, cz)) && !this.world.isVoid(cx, cz)) {
        this.loadChunk(cx, cz);
        made++;
      }
    }
    for (const [key, c] of this.world.chunks) {
      const dx = c.cx - pcx;
      const dz = c.cz - pcz;
      if (dx * dx + dz * dz > (R + 3) * (R + 3)) this.world.unload(key);
    }
  }

  /* ───────────── 입력 ───────────── */

  private bindInput() {
    const el = this.renderer.domElement;
    const isTyping = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return Boolean(t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable));
    };
    const keyDown = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      sfx.unlock();
      const k = e.code;
      if (k === "KeyE" && this.inputOn && !this.dead) {
        e.preventDefault();
        this.openGui({ kind: "inventory" });
        return;
      }
      if (!this.inputOn) return;
      if (["Space", "ArrowUp", "ArrowDown", "F3", "F5", "Tab"].includes(k)) e.preventDefault();
      if (e.ctrlKey && /^(Key[ASDFGHQZXC]|Space|Digit\d)$/.test(k)) e.preventDefault();
      if (k === "ControlLeft" || k === "ControlRight") this.sprintLatch = true;
      if (k === "KeyW" && !e.repeat) {
        const now = performance.now();
        if (now - this.lastW < 280) this.sprintLatch = true;
        this.lastW = now;
      }
      this.keys.add(k);
      if (k === "Space" && !e.repeat && this.gameMode === "creative") {
        const now = performance.now();
        if (now - this.lastSpace < 300) {
          this.flying = !this.flying;
          this.lastSpace = 0;
        } else this.lastSpace = now;
      }
      if (/^Digit[1-9]$/.test(k)) this.select(Number(k.slice(5)) - 1);
      if (k === "F5") this.viewMode = ((this.viewMode + 1) % 3) as 0 | 1 | 2;
      if (k === "F3") this.showDebug = !this.showDebug;
      if (k === "KeyQ") this.dropHeld(e.ctrlKey);
      if (k === "KeyF" && !e.repeat && !this.dead) this.swapHands();
    };
    const keyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
    const blur = () => {
      this.keys.clear();
      this.mouseL = false;
      this.mouseR = false;
      this.sprintLatch = false;
    };
    const beforeUnload = (e: BeforeUnloadEvent) => {
      this.save();
      if (this.keys.has("ControlLeft") || this.keys.has("ControlRight")) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const pageHide = () => this.save();
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", blur);
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("pagehide", pageHide);

    const lockChange = () => {
      this.locked = document.pointerLockElement === el;
      if (!this.locked) {
        this.mouseL = false;
        this.mouseR = false;
      }
      this.events.lock(this.locked);
    };
    document.addEventListener("pointerlockchange", lockChange);
    const mouseMove = (e: MouseEvent) => {
      if (!this.locked || !this.inputOn) return;
      this.yaw -= e.movementX * 0.0024;
      this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - e.movementY * 0.0024));
    };
    document.addEventListener("mousemove", mouseMove);
    const down = (e: MouseEvent) => {
      sfx.unlock();
      if (!this.inputOn || this.dead || this.touch) return;
      if (!this.locked) {
        this.lock();
        return;
      }
      if (e.button === 0) {
        this.mouseL = true;
        this.attack();
      } else if (e.button === 2) {
        this.mouseR = true;
        this.useCooldown = 0;
      } else if (e.button === 1) this.pickBlock();
    };
    const up = (e: MouseEvent) => {
      if (e.button === 0) {
        this.mouseL = false;
        this.wandHold = false;
        this.breakCell = null;
        this.breakProgress = 0;
      } else if (e.button === 2) {
        this.mouseR = false;
        this.releaseUse();
      }
    };
    const wheel = (e: WheelEvent) => {
      if (!this.inputOn || !this.locked) return;
      e.preventDefault();
      this.select((this.inv.selected + (e.deltaY > 0 ? 1 : 8)) % 9);
    };
    const ctx = (e: Event) => e.preventDefault();
    el.addEventListener("mousedown", down);
    window.addEventListener("mouseup", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("contextmenu", ctx);

    /* 터치: 오른쪽 화면 드래그 = 시점 */
    let lookId: number | null = null;
    let lx = 0;
    let ly = 0;
    const tStart = (e: TouchEvent) => {
      sfx.unlock();
      for (const t of Array.from(e.changedTouches)) {
        if (lookId === null && t.clientX > window.innerWidth * 0.35) {
          lookId = t.identifier;
          lx = t.clientX;
          ly = t.clientY;
        }
      }
    };
    const tMove = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier !== lookId || !this.inputOn) continue;
        this.yaw -= (t.clientX - lx) * 0.006;
        this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - (t.clientY - ly) * 0.006));
        lx = t.clientX;
        ly = t.clientY;
      }
      e.preventDefault();
    };
    const tEnd = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) if (t.identifier === lookId) lookId = null;
    };
    el.addEventListener("touchstart", tStart, { passive: true });
    el.addEventListener("touchmove", tMove, { passive: false });
    el.addEventListener("touchend", tEnd);
    el.addEventListener("touchcancel", tEnd);

    this.cleanup.push(() => {
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", blur);
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("pagehide", pageHide);
      document.removeEventListener("pointerlockchange", lockChange);
      document.removeEventListener("mousemove", mouseMove);
      el.removeEventListener("mousedown", down);
      window.removeEventListener("mouseup", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("contextmenu", ctx);
      el.removeEventListener("touchstart", tStart);
      el.removeEventListener("touchmove", tMove);
      el.removeEventListener("touchend", tEnd);
      el.removeEventListener("touchcancel", tEnd);
    });
  }

  lock() {
    if (this.touch || this.dead) return;
    const el = this.renderer.domElement as HTMLCanvasElement & { requestPointerLock(o?: unknown): Promise<void> | void };
    try {
      const r = el.requestPointerLock({ unadjustedMovement: true });
      if (r && typeof (r as Promise<void>).catch === "function") (r as Promise<void>).catch(() => el.requestPointerLock());
    } catch {
      el.requestPointerLock();
    }
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  setInputEnabled(on: boolean) {
    this.inputOn = on;
    if (!on) {
      this.keys.clear();
      this.mouseL = false;
      this.mouseR = false;
      this.breakCell = null;
      this.unlock();
    }
  }

  isTouch() {
    return this.touch;
  }

  setMobileMove(x: number, y: number) {
    this.mobileMove = { x, y };
  }

  setMobileJump(on: boolean) {
    this.mobileJump = on;
  }

  setMobileSneak(on: boolean) {
    if (on) this.keys.add("ShiftLeft");
    else this.keys.delete("ShiftLeft");
  }

  mobileBreak(on: boolean) {
    this.mouseL = on;
    if (on) this.attack();
    else {
      this.breakCell = null;
      this.breakProgress = 0;
    }
  }

  mobileUse(on: boolean) {
    this.mouseR = on;
    if (on) this.useCooldown = 0;
    else this.releaseUse();
  }

  select(i: number) {
    if (this.inv.selected === i) return;
    this.inv.selected = i;
    this.eatT = 0;
    this.bowT = 0;
    this.inv.changed();
    this.events.inv();
  }

  /** F: 주 손 ↔ 왼손 */
  swapHands() {
    this.inv.swapHands();
    this.eatT = 0;
    this.bowT = 0;
    this.swingT = Math.max(this.swingT, 0.12);
    this.events.inv();
  }

  openGui(g: GuiOpen) {
    this.setInputEnabled(false);
    this.events.gui(g);
  }

  /* ───────────── 상호작용 ───────────── */

  private eyePos() {
    const eye = EYE - (EYE - SNEAK_EYE) * this.sneakT;
    return new THREE.Vector3(this.pos.x, this.pos.y + eye, this.pos.z);
  }

  private lookDir() {
    return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  private targetBlock(liquid = false) {
    const e = this.eyePos();
    const d = this.lookDir();
    return this.world.raycast(e.x, e.y, e.z, d.x, d.y, d.z, REACH, liquid);
  }

  private targetMob(maxDist: number): { mob: Mob; dist: number } | null {
    const e = this.eyePos();
    const d = this.lookDir();
    let best: { mob: Mob; dist: number } | null = null;
    for (const m of this.mobs) {
      if (m.deadT > 0) continue;
      const hw = m.spec.w / 2;
      const t = rayBox(e, d, m.pos.x - hw, m.pos.y, m.pos.z - hw, m.pos.x + hw, m.pos.y + m.spec.h, m.pos.z + hw);
      if (t !== null && t <= maxDist && (!best || t < best.dist)) best = { mob: m, dist: t };
    }
    return best;
  }

  private attack() {
    if (this.dead) return;
    if (this.gameMode === "spectator") return;
    this.swingT = 0.3;
    if (this.deflectFireball()) return;
    if (this.inv.held()?.id === "wooden_axe" && this.weAllowed()) {
      const h = this.targetBlock();
      if (h) {
        this.we.pos1 = [h.x, h.y, h.z];
        this.wandHold = true;
        this.chat(`첫 번째 지점: (${h.x}, ${h.y}, ${h.z})${this.we.volume() ? ` · ${this.we.volume()}칸` : ""}`, "#d36bff");
        return;
      }
    }
    if (this.attackPlayer()) return;
    const hit = this.targetBlock();
    const mob = this.targetMob(3);
    const cart = this.targetCart(3);
    if (cart && (!hit || cart.dist < hit.dist) && (!mob || cart.dist < mob.dist)) {
      cart.cart.hurt += 1;
      cart.cart.vel.addScaledVector(this.lookDir().setY(0).normalize(), 2);
      sfx.attack(false);
      if (cart.cart.hurt >= 1.6) this.removeCart(cart.cart, this.mode === "wild");
      return;
    }
    if (mob && (!hit || mob.dist < hit.dist)) {
      const held = this.inv.held();
      const info = held ? item(held.id) : undefined;
      const base = info?.damage ?? 1;
      const cooldown = info?.tool ? ({ sword: 0.625, axe: 1.0, pickaxe: 0.83, shovel: 1, hoe: 0.5, shears: 0.25 } as const)[info.tool.kind] : 0.25;
      const charge = Math.min(1, this.attackCharge / cooldown);
      const sharp = enchLevel(held, "sharpness");
      let dmg = this.meleeBase(base) * (0.2 + 0.8 * charge * charge) + (sharp ? (0.5 * sharp + 0.5) * charge : 0);
      if (!this.onGround && this.vel.y < 0 && charge > 0.9) dmg *= 1.5;
      this.attackCharge = 0;
      // 달리면서 꽉 찬 공격: 넉백이 더 세지고 달리기가 풀린다
      const sprintHit = this.sprinting && charge > 0.9;
      sfx.attack(charge > 0.9);
      const fire = enchLevel(held, "fire_aspect");
      if (fire) mob.mob.burnT = Math.max(mob.mob.burnT, fire * 4);
      this.hurtMob(mob.mob, dmg, this.lookDir(), (sprintHit ? 2.25 : 1) + enchLevel(held, "knockback") * 1.2, enchLevel(held, "looting"));
      if (sprintHit) {
        this.sprintLatch = false;
        this.vel.x *= 0.6;
        this.vel.z *= 0.6;
      }
      this.exhaust(0.1);
      if (info?.tool && this.damageHeld(info.tool.kind === "sword" ? 1 : 2)) this.events.message("도구가 부서졌어요");
      this.events.inv();
    }
  }

  private hurtMob(m: Mob, dmg: number, dir: THREE.Vector3, knock = 1, looting = 0, byPlayer = true) {
    if (m.hurtT > 0 || m.deadT > 0) return;
    if (m.kind === "end_crystal") {
      // 엔드 수정은 맞으면 크게 터진다
      m.hp = 0;
      m.deadT = 0.85;
      m.model.root.visible = false;
      this.beam(m, null, m.pos, 0);
      this.explode(m.pos.x, m.pos.y + 0.5, m.pos.z, 6);
      const dragon = this.mobs.find((d) => d.kind === "ender_dragon" && d.deadT <= 0);
      if (dragon && dragon.pos.distanceTo(m.pos) < 40) this.hurtMob(dragon, 10, new THREE.Vector3(), 0, 0, false);
      return;
    }
    if (m.kind === "enderman" && byPlayer && dmg > 0.05 && Math.random() < 0.3 && this.endermanWarp(m)) return;
    m.hp -= dmg;
    m.hurtT = 0.5;
    m.fleeT = m.spec.hostile || m.spec.neutral ? 0 : 5;
    if (m.spec.neutral && byPlayer && dmg > 0.05) {
      m.anger = 30;
      m.foe = null;
      // 좀비 피글린은 주변 무리까지 화가 난다
      if (m.kind === "zombified_piglin")
        for (const o of this.mobs) if (o.kind === "zombified_piglin" && o.pos.distanceTo(m.pos) < 20) o.anger = 30;
    }
    if (m.spec.heavy) knock = 0;
    const flat = Math.hypot(dir.x, dir.z);
    if (flat > 1e-4 && knock > 0) {
      m.vel.x = m.vel.x / 2 + (dir.x / flat) * KNOCK_H * knock;
      m.vel.z = m.vel.z / 2 + (dir.z / flat) * KNOCK_H * knock;
      if (m.onGround) m.vel.y = Math.min(KNOCK_V, m.vel.y / 2 + KNOCK_V);
      m.onGround = false;
    }
    if (m.kind === "spider") m.attackT = 0;
    sfx.mobHurt(m.kind, this.volAt(m.pos), m.hp <= 0);
    if (m.hp <= 0) {
      m.deadT = 0.01;
      for (const d of m.spec.drops) {
        if (m.kind === "sheep" && d.item === "white_wool" && m.sheared) continue;
        const n = d.min + Math.floor(Math.random() * (d.max - d.min + 1 + looting));
        const id = m.kind === "sheep" && d.item === "white_wool" ? `${m.woolColor ?? "white"}_wool` : d.item;
        if (n > 0) this.spawnDrop({ id: m.burnT > 0 && item(`cooked_${id}`) ? `cooked_${id}` : id, count: n }, m.pos.x, m.pos.y + 0.5, m.pos.z);
      }
      if (this.mode === "wild" && m.kind !== "ender_dragon") this.spawnOrbs(m.spec.xp ?? (m.spec.hostile ? 5 : 1 + Math.floor(Math.random() * 3)), m.pos.x, m.pos.y + 0.5, m.pos.z);
      if (m.kind === "ender_dragon") this.dragonDied(m);
      this.beam(m, null, m.pos, 0);
    }
  }

  /** 엔더맨 순간 이동 (맞거나 물에 닿으면) */
  private endermanWarp(m: Mob) {
    for (let i = 0; i < 16; i++) {
      const x = Math.floor(m.pos.x + (Math.random() - 0.5) * 32);
      const z = Math.floor(m.pos.z + (Math.random() - 0.5) * 32);
      if (!this.world.chunkAt(x, z)) continue;
      for (let y = Math.floor(m.pos.y) + 8; y > Math.floor(m.pos.y) - 8; y--) {
        if (!solidAt(this.world.get(x, y - 1, z)) || this.world.get(x, y, z) || this.world.get(x, y + 1, z) || this.world.get(x, y + 2, z)) continue;
        this.particles.burst(B.endPortal, Math.floor(m.pos.x), Math.floor(m.pos.y + 1), Math.floor(m.pos.z), 1);
        m.pos.set(x + 0.5, y, z + 0.5);
        m.vel.set(0, 0, 0);
        m.fallStart = y;
        sfx.teleport();
        return true;
      }
    }
    return false;
  }

  private breakTime(def: BlockDef, held: Stack | null) {
    if (this.gameMode === "creative") return held && item(held.id)?.tool?.kind === "sword" ? Infinity : 0;
    if (def.hardness < 0) return Infinity;
    if (def.hardness === 0) return 0;
    const tool = held ? item(held.id)?.tool : undefined;
    let speed = 1;
    const right = tool && def.tool && tool.kind === def.tool;
    if (right) speed = tool!.speed;
    if (tool?.kind === "shears" && (isLeaf(def.id) || def.key.endsWith("_wool"))) speed = isLeaf(def.id) ? 15 : 5;
    if (tool?.kind === "sword" && isLeaf(def.id)) speed = 1.5;
    const canHarvest = this.canHarvest(def, held);
    const eff = enchLevel(held, "efficiency");
    if (eff && speed > 1 && canHarvest) speed += eff * eff + 1;
    const haste = this.effects.get("haste") ?? this.effects.get("conduit_power");
    if (haste) speed *= 1 + 0.2 * (haste.amp + 1);
    const fatigue = this.effects.get("mining_fatigue");
    if (fatigue) speed *= Math.pow(0.3, Math.min(4, fatigue.amp + 1));
    if (this.headInWater) speed /= 5;
    if (!this.onGround && !this.inWater) speed /= 5;
    const perTick = speed / def.hardness / (canHarvest ? 30 : 100);
    if (perTick >= 1) return 0;
    return Math.ceil(1 / perTick) / 20;
  }

  private canHarvest(def: BlockDef, held: Stack | null) {
    if (!def.needsTool) return true;
    const tool = held ? item(held.id)?.tool : undefined;
    if (!tool || tool.kind !== def.tool) return false;
    return tool.tier >= (def.tier ?? 0);
  }

  private updateBreaking(dt: number) {
    this.breakDelay = Math.max(0, this.breakDelay - dt);
    if (!this.mouseL || this.dead || !this.inputOn || this.wandHold || this.gameMode === "spectator" || this.gameMode === "adventure") {
      this.crack.visible = false;
      return;
    }
    const hit = this.targetBlock();
    if (!hit) {
      this.breakCell = null;
      this.crack.visible = false;
      return;
    }
    const mob = this.targetMob(3);
    if (mob && mob.dist < hit.dist) return;
    // 누르고 있는 동안 팔을 계속 휘두른다
    if (this.swingT <= 0) this.swingT = 0.3;
    // 마인크래프트처럼 블록 하나를 부순 뒤 5틱(0.25초) 쉬었다 다음 블록을 캔다
    if (this.breakDelay > 0) {
      this.crack.visible = false;
      return;
    }
    const same = this.breakCell && this.breakCell[0] === hit.x && this.breakCell[1] === hit.y && this.breakCell[2] === hit.z;
    if (!same) {
      this.breakCell = [hit.x, hit.y, hit.z];
      this.breakProgress = 0;
      this.breakTick = 0;
    }
    const def = BLOCKS[hit.id]!;
    const held = this.inv.held();
    const t = this.breakTime(def, held);
    if (t === Infinity) return;
    if (!this.canBuild(hit.x, hit.y, hit.z)) return;
    const bright = this.lightBright(hit.x + hit.face[0], hit.y + hit.face[1], hit.z + hit.face[2]);
    const ticksBefore = Math.floor(this.breakTick);
    this.breakTick += dt * 20;
    for (let k = ticksBefore; k < Math.floor(this.breakTick); k++) {
      if (k % 4 === 0) sfx.block(soundOf(def), "hit");
      this.particles.crack(hit.id, hit.x, hit.y, hit.z, hit.face, bright);
    }
    this.breakProgress += t === 0 ? 1 : dt / t;
    if (this.breakProgress >= 1) {
      this.breakBlock(hit.x, hit.y, hit.z, true);
      this.breakCell = null;
      this.breakProgress = 0;
      this.crack.visible = false;
      if (t > 0) this.breakDelay = BREAK_DELAY;
      else if (this.gameMode === "creative") this.breakDelay = 0.3;
      return;
    }
    if (this.breakProgress > 0) {
      const stage = Math.min(9, Math.floor(this.breakProgress * 10));
      (this.crack.material as THREE.MeshBasicMaterial).map = this.crackTex[stage]!;
      this.crack.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      this.crack.visible = true;
    }
  }

  /** 블록을 부수고 (byPlayer 면) 드롭 · 내구도 처리 */
  breakBlock(x: number, y: number, z: number, byPlayer: boolean) {
    const id = this.world.get(x, y, z);
    if (!id) return;
    const def = BLOCKS[id]!;
    const held = byPlayer ? this.inv.held() : null;
    const meta = this.world.getMeta(x, y, z);
    this.world.set(x, y, z, 0);
    if (id === B.pistonHead) {
      const [dx, dy, dz] = DIR6[meta & 7]!;
      const b = this.world.get(x - dx, y - dy, z - dz);
      if ((b === B.piston || b === B.sticky) && this.world.getMeta(x - dx, y - dy, z - dz) & 8) this.breakBlock(x - dx, y - dy, z - dz, false);
    } else if ((id === B.piston || id === B.sticky) && meta & 8) {
      const [dx, dy, dz] = DIR6[meta & 7]!;
      if (this.world.get(x + dx, y + dy, z + dz) === B.pistonHead) {
        this.world.set(x + dx, y + dy, z + dz, 0);
        this.afterChange(x + dx, y + dy, z + dz);
      }
    }
    if (id === B.infested && this.mode === "wild" && !(byPlayer && enchLevel(this.inv.held(), "silk_touch"))) this.addMob("silverfish", x + 0.5, y, z + 0.5, false);
    const partner = this.partnerOf(x, y, z, def, meta);
    if (partner && this.world.get(partner[0], partner[1], partner[2]) === id) {
      this.world.set(partner[0], partner[1], partner[2], 0);
      this.afterChange(partner[0], partner[1], partner[2]);
    }
    if (!def.liquid) {
      this.particles.burst(id, x, y, z, this.lightBright(x, y, z));
      sfx.block(soundOf(def), "break", this.volAt(new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5)));
    }
    if (byPlayer && this.mode === "mine" && this.mineInfo && this.mineGen?.isTarget(this.mineInfo.ore, x, y, z)) {
      const k = `${x},${y},${z}`;
      if (!this.minedCells.has(k)) {
        this.minedCells.set(k, [x, y, z]);
        this.events.mined?.([...this.minedCells.values()]);
      }
    }
    const creative = byPlayer && this.gameMode === "creative";
    if (!creative && (!byPlayer || this.canHarvest(def, held))) {
      for (const s of this.dropsOf(def, meta, held)) this.spawnDrop(s, x + 0.5, y + 0.3, z + 0.5);
      const xp = byPlayer && this.mode === "wild" && !enchLevel(held, "silk_touch") ? ORE_XP[def.key.replace("deepslate_", "")] : undefined;
      if (xp) this.spawnOrbs(xp[0] + Math.floor(Math.random() * (xp[1] - xp[0] + 1)), x + 0.5, y + 0.5, z + 0.5);
    }
    this.noteMeta.delete(`${x},${y},${z}`);
    const key = `${x},${y},${z}`;
    if (def.gui === "chest" && !this.chests.has(key)) {
      const loot = this.takeLoot(key);
      if (loot) this.chests.set(key, loot);
    }
    const chest = this.chests.get(key);
    if (chest) {
      for (const s of chest) if (s) this.spawnDrop(s, x + 0.5, y + 0.5, z + 0.5);
      this.chests.delete(key);
      this.multi?.send.chest(key, null);
    }
    const f = this.furnaces.get(key);
    if (f) {
      for (const s of [f.input, f.fuel, f.output]) if (s) this.spawnDrop(s, x + 0.5, y + 0.5, z + 0.5);
      this.furnaces.delete(key);
    }
    if (byPlayer) {
      this.exhaust(0.005);
      const tool = held ? item(held.id)?.tool : undefined;
      if (tool && def.hardness > 0 && this.mode !== "mine") {
        if (this.damageHeld(tool.kind === "sword" ? 2 : 1)) this.events.message("도구가 부서졌어요");
        this.events.inv();
      }
    }
    this.afterChange(x, y, z);
  }

  private dropsOf(def: BlockDef, meta: number, held: Stack | null): Stack[] {
    const tool = held ? item(held.id)?.tool : undefined;
    if (tool?.kind === "shears" && (isLeaf(def.id) || def.key === "short_grass" || def.key === "fern")) return [{ id: def.key, count: 1 }];
    if (enchLevel(held, "silk_touch") && item(def.item ?? def.key) && def.shape !== "crop" && def.id !== B.infested) return [{ id: def.item ?? def.key, count: 1 }];
    if (def.id === B.netherWart) return [{ id: "nether_wart", count: (meta & 3) >= 3 ? 2 + Math.floor(Math.random() * (3 + enchLevel(held, "fortune"))) : 1 }];
    if (def.id === B.infested) return [];
    const fortune = enchLevel(held, "fortune");
    if (fortune && oreOf(def.id) && def.drops?.length) {
      // 행운: 마인크래프트처럼 개수에 (0 ~ 레벨+1) 배를 곱하되 최소 1배
      const mult = Math.max(1, Math.floor(Math.random() * (fortune + 2)));
      const d = def.drops[0]!;
      const n = d.min + Math.floor(Math.random() * (d.max - d.min + 1));
      return [{ id: d.item, count: n * mult }];
    }
    if (def.key === "gravel") return [{ id: Math.random() < 0.1 + fortune * 0.05 ? "flint" : "gravel", count: 1 }];
    if (def.key === "wheat") {
      if ((meta & 7) >= 7) return [{ id: "wheat", count: 1 }, { id: "wheat_seeds", count: 1 + Math.floor(Math.random() * 3) }];
      return [{ id: "wheat_seeds", count: 1 }];
    }
    if (isLeaf(def.id) && meta & 1 && !def.drops) return [];
    if (!def.drops) return item(def.item ?? def.key) ? [{ id: def.item ?? def.key, count: 1 }] : [];
    const out: Stack[] = [];
    for (const d of def.drops) {
      if (d.chance !== undefined && Math.random() >= d.chance) continue;
      const n = d.min + Math.floor(Math.random() * (d.max - d.min + 1));
      if (n > 0) out.push({ id: d.item, count: n });
    }
    return out;
  }

  /** 블록이 바뀐 뒤: 받침 · 모래 떨어짐 · 물 흐름 */
  private afterChange(x: number, y: number, z: number) {
    this.rs.dirty(x, y, z);
    const up = this.world.get(x, y + 1, z);
    const upDef = BLOCKS[up]!;
    const upMeta = this.world.getMeta(x, y + 1, z);
    const wallMounted =
      upDef.shape === "ladder" || (upDef.shape === "torch" && upMeta >= 1) || ((upDef.shape === "lever" || upDef.shape === "button") && (upMeta & 7) !== 4);
    /* 레버 · 버튼: 붙어 있던 블록이 없어지면 떨어진다 */
    for (const [dx, dy, dz] of DIR6) {
      const ax = x + dx;
      const ay = y + dy;
      const az = z + dz;
      const aid = this.world.get(ax, ay, az);
      if (aid !== B.lever && aid !== B.button) continue;
      const base = this.attachedTo(ax, ay, az);
      if (base && base[0] === x && base[1] === y && base[2] === z && !solidAt(this.world.get(x, y, z))) this.breakBlock(ax, ay, az, false);
    }
    /* 차원문 틀이 깨지면 차원문이 사라진다 */
    const selfId = this.world.get(x, y, z);
    if (selfId !== B.obsidian && selfId !== B.netherPortal)
      for (const [dx, dy, dz] of DIR6) if (this.world.get(x + dx, y + dy, z + dz) === B.netherPortal) this.collapsePortal(x + dx, y + dy, z + dz);
    if (up && upDef.needsSupport && !wallMounted && !this.supports(x, y, z, upDef)) this.breakBlock(x, y + 1, z, false);
    if (up && upDef.gravity && !solidAt(this.world.get(x, y, z))) this.fall(x, y + 1, z);
    const self = this.world.get(x, y, z);
    if (self && BLOCKS[self]!.gravity && !solidAt(this.world.get(x, y - 1, z)) && !BLOCKS[this.world.get(x, y - 1, z)]!.liquid) this.fall(x, y, z);
    for (const [dx, dz, m] of [
      [0, 1, 1],
      [0, -1, 2],
      [1, 0, 3],
      [-1, 0, 4],
    ] as const) {
      const id = this.world.get(x + dx, y, z + dz);
      if ((id === B.torch || id === B.ladder || id === B.rTorch || id === B.rTorchOff) && this.world.getMeta(x + dx, y, z + dz) === m && !solidAt(this.world.get(x, y, z))) this.breakBlock(x + dx, y, z + dz, false);
    }
    for (const [dx, dy, dz] of [
      [0, 0, 0],
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ] as const)
      this.scheduleLiquid(x + dx, y + dy, z + dz);
  }

  private supports(x: number, y: number, z: number, def: BlockDef) {
    const below = this.world.get(x, y, z);
    if (def.needsSupport === "farmland") return below === B.farmland;
    if (def.needsSupport === "sand") return below === B.sand || below === B.grass || below === B.dirt || below === def.id;
    if (def.needsSupport === "soul") return below === B.soulSand;
    if (def.needsSupport === "ground") return below === B.grass || below === B.dirt || below === B.farmland || below === B.grassSnow || below === def.id;
    return solidAt(below);
  }

  private fall(x: number, y: number, z: number) {
    const id = this.world.get(x, y, z);
    const meta = this.world.getMeta(x, y, z);
    let ny = y;
    while (ny > 1) {
      const below = this.world.get(x, ny - 1, z);
      if (solidAt(below)) break;
      if (below && !BLOCKS[below]!.replaceable && !BLOCKS[below]!.liquid) break;
      ny--;
    }
    if (ny === y) return;
    this.world.set(x, y, z, 0);
    const replaced = this.world.get(x, ny, z);
    if (replaced && BLOCKS[replaced]!.needsSupport) this.breakBlock(x, ny, z, false);
    this.world.set(x, ny, z, id, meta);
    this.afterChange(x, y, z);
  }

  private pickBlock() {
    const hit = this.targetBlock();
    if (!hit) return;
    const key = hit.id === B.litFurnace ? "furnace" : BLOCKS[hit.id]!.key;
    const at = this.inv.slots.findIndex((s, i) => i < 9 && s?.id === key);
    if (at >= 0) this.select(at);
    else if (this.gameMode === "creative" && item(key)) {
      const free = this.inv.slots.findIndex((s, i) => i < 9 && !s);
      const slot = free >= 0 ? free : this.inv.selected;
      this.inv.slots[slot] = { id: key, count: 1 };
      this.select(slot);
      this.inv.changed();
      this.events.inv();
    }
  }

  /** 우클릭을 누르고 있는 동안 쓰는 것 (활 · 음식 · 우유 · 방패) */
  private holdUse(s: Stack | null) {
    if (!s) return false;
    if (s.id === "bow" || s.id === "crossbow") return this.inv.count("arrow") > 0;
    if (s.id === "shield" || s.id === "milk_bucket") return true;
    return Boolean(item(s.id)?.food) && (this.food < 20 || s.id === "golden_apple");
  }

  private consumeHeld(n = 1, off = false) {
    if (this.gameMode === "creative") return;
    this.inv.consumeHeld(n, off);
  }
  private damageHeld(amount = 1, off = false) {
    if (this.gameMode === "creative") return false;
    return this.inv.damageHeld(amount, off);
  }

  private handStack(off: boolean) {
    return off ? this.inv.offhand : this.inv.held();
  }

  private setHand(off: boolean, s: Stack | null) {
    if (off) this.inv.offhand = s;
    else this.inv.slots[this.inv.selected] = s;
    this.inv.changed();
  }

  private releaseUse() {
    const held = this.handStack(this.useOff);
    if ((held?.id === "bow" || held?.id === "crossbow") && this.bowT > 0.1) {
      const cross = held.id === "crossbow";
      if (cross && this.bowT < 1.25) {
        this.bowT = 0;
        return;
      }
      const charge = cross ? 1 : Math.min(1, this.bowT);
      if (this.inv.count("arrow") > 0) {
        if (!enchLevel(held, "infinity")) this.inv.take("arrow", 1);
        const e = this.eyePos();
        const d = this.lookDir();
        const power = enchLevel(held, "power");
        this.shootArrow(e.addScaledVector(d, 0.5), d.multiplyScalar((cross ? 60 : 48) * charge), true, cross ? 9 : Math.ceil(6 * charge * (power ? 1 + 0.25 * (power + 1) : 1)));
        sfx.bow();
        if (this.damageHeld(1, this.useOff)) this.events.message("활이 부서졌어요");
        this.events.inv();
      }
    }
    this.bowT = 0;
    this.eatT = 0;
    this.blocking = false;
  }

  private updateUse(dt: number) {
    this.useCooldown -= dt;
    this.blocking = false;
    if (!this.mouseR || this.dead || !this.inputOn) return;
    const main = this.inv.held();
    const off = this.inv.offhand;
    // 주 손이 먼저, 주 손으로 할 게 없으면 왼손 (마인크래프트 순서)
    if (this.eatT <= 0 && this.bowT <= 0) {
      const mainBlock = main ? item(main.id)?.block !== undefined : false;
      this.useOff = !this.holdUse(main) && this.holdUse(off) && !(mainBlock && this.targetBlock());
    }
    const hand = this.handStack(this.useOff);
    const info = hand ? item(hand.id) : undefined;
    if (hand?.id === "shield") {
      this.blocking = true;
      this.blockingOff = this.useOff;
      return;
    }
    if ((hand?.id === "bow" || hand?.id === "crossbow") && this.holdUse(hand)) {
      this.bowT += dt;
      return;
    }
    if (hand && this.holdUse(hand) && (info?.food || hand.id === "milk_bucket")) {
      this.eatT += dt;
      this.swingT = Math.max(this.swingT, 0.05);
      this.eatSoundT -= dt;
      if (this.eatT > 0.35 && this.eatSoundT <= 0) {
        this.eatSoundT = 0.2;
        if (hand.id === "milk_bucket") sfx.drink();
        else sfx.eat();
      }
      if (this.eatT >= 1.6) {
        this.eatT = 0;
        if (hand.id === "milk_bucket") {
          this.regenFx = 0;
          this.absorb = 0;
          for (const [k, a] of [...this.effects]) if (Number.isFinite(a.t)) this.effects.delete(k);
          this.setHand(this.useOff, { id: "bucket", count: 1 });
        } else {
          sfx.burp();
          this.food = Math.min(20, this.food + info!.food!.hunger);
          this.sat = Math.min(this.food, this.sat + info!.food!.saturation);
          this.consumeHeld(1, this.useOff);
          if (hand.id === "mushroom_stew") this.inv.add({ id: "bowl", count: 1 });
          if (hand.id === "golden_apple") {
            this.regenFx = 5;
            this.absorb = Math.max(this.absorb, 4);
          }
        }
        this.events.inv();
      }
      return;
    }
    if (this.useCooldown > 0) return;
    this.useCooldown = 0.25;
    if (!this.use(false)) this.use(true);
  }

  /** 우클릭 한 번 (off 면 왼손으로). 무언가 했으면 true */
  private use(off: boolean): boolean {
    if (this.gameMode === "spectator") return false;
    const held = this.handStack(off);
    if (!off && held?.id === "wooden_axe" && this.weAllowed()) {
      const h = this.targetBlock();
      if (h) {
        this.we.pos2 = [h.x, h.y, h.z];
        this.useCooldown = 0.3;
        this.chat(`두 번째 지점: (${h.x}, ${h.y}, ${h.z})${this.we.volume() ? ` · ${this.we.volume()}칸` : ""}`, "#d36bff");
        return true;
      }
    }
    const info = held ? item(held.id) : undefined;
    const mob = this.targetMob(3);
    const hit = this.targetBlock(held?.id === "bucket");
    const done = () => {
      this.swingT = 0.3;
      this.events.inv();
      return true;
    };
    const cart = this.targetCart(3);
    if (!off && cart && !this.riding && (!hit || cart.dist < hit.dist) && (!mob || cart.dist < mob.dist)) {
      this.riding = cart.cart;
      this.swingT = 0.3;
      this.events.message("광산 수레에 탔습니다 · 웅크리면 내려요");
      return true;
    }
    if (held?.id === "ender_pearl" && this.useCooldown <= 0.25) {
      this.throwThing("pearl");
      this.consumeHeld(1, off);
      this.useCooldown = 1;
      return done();
    }
    if (held?.id === "eye_of_ender" && (!hit || hit.id !== B.frame)) {
      if (this.dim() !== "overworld" || !this.gen) return false;
      this.throwThing("eye");
      this.consumeHeld(1, off);
      return done();
    }
    if (mob && (!hit || mob.dist < hit.dist)) {
      const m = mob.mob;
      if (m.kind === "villager" && !off) {
        const g = this.tradeGui(m);
        sfx.mobSay("villager", 1);
        if (!g) {
          this.events.message("이 주민은 아직 직업이 없어요 · 근처에 일터 블록(퇴비통 · 독서대 · 용광로 …)을 두세요");
          return true;
        }
        this.tradeTarget = m;
        this.openGui(g);
        return true;
      }
      if (held?.id === "shears" && m.kind === "sheep" && !m.sheared) {
        m.sheared = true;
        this.spawnDrop({ id: `${m.woolColor ?? "white"}_wool`, count: 1 + Math.floor(Math.random() * 3) }, m.pos.x, m.pos.y + 1, m.pos.z);
        this.damageHeld(1, off);
        return done();
      }
      if (held?.id === "bucket" && m.kind === "cow") {
        sfx.drink();
        if (held.count > 1) {
          this.consumeHeld(1, off);
          const left = this.inv.add({ id: "milk_bucket", count: 1 });
          if (left) this.spawnDrop({ id: "milk_bucket", count: 1 }, this.pos.x, this.pos.y + 1, this.pos.z);
        } else this.setHand(off, { id: "milk_bucket", count: 1 });
        return done();
      }
      if (held?.id.endsWith("_dye") && m.kind === "sheep" && !m.sheared) {
        const color = held.id.slice(0, -4);
        if (m.woolColor === color) return false;
        dyeSheep(m, color);
        this.consumeHeld(1, off);
        return done();
      }
      return false;
    }
    if (!hit) return false;
    const def = BLOCKS[hit.id]!;
    const key = `${hit.x},${hit.y},${hit.z}`;
    if (!off && def.gui && !this.sneaking) {
      if (def.gui === "crafting") this.openGui({ kind: "crafting" });
      else if (def.gui === "chest") {
        if (!this.chests.has(key)) {
          this.chests.set(key, this.takeLoot(key) ?? Array(27).fill(null));
          const c = this.chests.get(key)!;
          if (this.multi && c.some(Boolean)) this.multi.send.chest(key, c);
        }
        this.openGui({ kind: "chest", key });
      } else if (def.gui === "enchanting") this.openGui({ kind: "enchanting", key });
      else {
        if (!this.furnaces.has(key)) this.furnaces.set(key, { input: null, fuel: null, output: null, burn: 0, burnMax: 0, cook: 0 });
        this.openGui({ kind: "furnace", key });
      }
      return true;
    }
    if (!off && hit.id === B.noteBlock && !this.sneaking) {
      const n = ((this.noteMeta.get(key) ?? -1) + 1) % 25;
      this.noteMeta.set(key, n);
      sfx.note(n);
      this.particles.burst(hit.id, hit.x, hit.y + 0.6, hit.z, 1);
      this.swingT = 0.3;
      return true;
    }
    if (!off && !this.sneaking && this.interact(hit.x, hit.y, hit.z, def)) {
      this.swingT = 0.3;
      return true;
    }
    if (!held) return false;
    if (this.gameMode === "adventure" && held.id !== "ender_pearl") return false;
    if (!this.canBuild(hit.x, hit.y, hit.z) || !this.canBuild(hit.x + hit.face[0], hit.y + hit.face[1], hit.z + hit.face[2])) return false;
    const [fx, fy, fz] = hit.face;
    const nx = hit.x + fx;
    const ny = hit.y + fy;
    const nz = hit.z + fz;

    if (held.id === "flint_and_steel") {
      if (hit.id === B.obsidian || this.world.get(nx, ny - 1, nz) === B.obsidian) this.lightPortal(nx, ny, nz);
      if (hit.id === B.tnt) {
        this.world.set(hit.x, hit.y, hit.z, 0);
        this.afterChange(hit.x, hit.y, hit.z);
        this.primeTnt(hit.x, hit.y, hit.z, 4);
      }
      sfx.ignite();
      if (this.damageHeld(1, off)) this.events.message("부싯돌과 부시가 부서졌어요");
      return done();
    }
    if (held.id === "bucket") {
      if (def.liquid && (this.world.getMeta(hit.x, hit.y, hit.z) & 7) === 0) {
        this.world.set(hit.x, hit.y, hit.z, 0);
        this.afterChange(hit.x, hit.y, hit.z);
        sfx.splash(0.6);
        const full = def.liquid === "water" ? "water_bucket" : "lava_bucket";
        if (held.count > 1) {
          this.consumeHeld(1, off);
          const left = this.inv.add({ id: full, count: 1 });
          if (left) this.spawnDrop({ id: full, count: 1 }, this.pos.x, this.pos.y + 1, this.pos.z);
        } else this.setHand(off, { id: full, count: 1 });
        return done();
      }
      return false;
    }
    if (held.id === "water_bucket" || held.id === "lava_bucket") {
      const target = def.replaceable && !def.liquid ? [hit.x, hit.y, hit.z] : [nx, ny, nz];
      const cur = this.world.get(target[0]!, target[1]!, target[2]!);
      if (cur && !BLOCKS[cur]!.replaceable) return false;
      if (held.id === "water_bucket" && this.dim() === "nether") {
        sfx.ignite();
        this.particles.burst(B.snowBlock, target[0]!, target[1]!, target[2]!, 1);
        this.setHand(off, { id: "bucket", count: 1 });
        return done();
      }
      this.world.set(target[0]!, target[1]!, target[2]!, held.id === "water_bucket" ? B.water : B.lava, 0);
      sfx.splash(0.6);
      this.afterChange(target[0]!, target[1]!, target[2]!);
      this.setHand(off, { id: "bucket", count: 1 });
      return done();
    }
    if (info?.tool?.kind === "shovel" && (hit.id === B.grass || hit.id === B.dirt || hit.id === bidOf("coarse_dirt")) && fy !== -1 && !this.world.get(hit.x, hit.y + 1, hit.z)) {
      this.world.set(hit.x, hit.y, hit.z, B.path);
      sfx.block(soundOf(BLOCKS[B.path]!), "place");
      this.damageHeld(1, off);
      return done();
    }
    if (info?.tool?.kind === "hoe" && (hit.id === B.grass || hit.id === B.dirt) && fy === 1 && !this.world.get(hit.x, hit.y + 1, hit.z)) {
      this.world.set(hit.x, hit.y, hit.z, B.farmland);
      this.damageHeld(1, off);
      return done();
    }
    if (held.id === "minecart" && this.railAt(hit.x, hit.y, hit.z)) {
      this.makeCart(hit.x + 0.5, hit.y, hit.z + 0.5);
      this.consumeHeld(1, off);
      return done();
    }
    if (held.id === "eye_of_ender" && hit.id === B.frame) {
      const m = this.world.getMeta(hit.x, hit.y, hit.z);
      if (m & 4) return false;
      this.world.set(hit.x, hit.y, hit.z, B.frame, m | 4);
      sfx.portal(0.5);
      this.consumeHeld(1, off);
      this.fillFrames(hit.x, hit.y, hit.z);
      return done();
    }
    if (held.id === "bone_meal") {
      if (!this.boneMeal(hit.x, hit.y, hit.z)) return false;
      this.consumeHeld(1, off);
      return done();
    }
    if (info?.block === undefined) return false;
    const eye = this.eyePos();
    const look = this.lookDir();
    const hitFrac = eye.y + look.y * hit.dist - hit.y;
    if (BLOCKS[info.block]!.shape === "slab") {
      // 같은 반 블록에 겹쳐 대면 겹반블록
      const into = (x: number, y: number, z: number) => {
        if (this.world.get(x, y, z) !== info.block) return false;
        const m = this.world.getMeta(x, y, z) & 3;
        if (m === 2) return false;
        this.world.set(x, y, z, info.block!, 2);
        sfx.block(soundOf(BLOCKS[info.block!]!), "place");
        this.afterChange(x, y, z);
        this.consumeHeld(1, off);
        return true;
      };
      const m = this.world.getMeta(hit.x, hit.y, hit.z) & 3;
      if (hit.id === info.block && ((m === 0 && fy === 1) || (m === 1 && fy === -1)) && into(hit.x, hit.y, hit.z)) return done();
      if (into(nx, ny, nz)) return done();
    }

    let px = nx;
    let py = ny;
    let pz = nz;
    if (def.replaceable && !def.liquid && hit.id !== info.block) {
      px = hit.x;
      py = hit.y;
      pz = hit.z;
    }
    if (py < 1 || py >= H - 1) return false;
    const cur = this.world.get(px, py, pz);
    if (cur && !BLOCKS[cur]!.replaceable) return false;
    const place = BLOCKS[info.block]!;
    let meta = 0;
    if (place.shape === "lever" || place.shape === "button") {
      meta = fy === 1 ? 4 : fy === -1 ? 5 : fz === 1 ? 0 : fz === -1 ? 1 : fx === 1 ? 2 : 3;
      if (!solidAt(this.world.get(px - fx, py - fy, pz - fz))) return false;
    } else if (place.needsSupport) {
      if (place.shape === "torch" || place.shape === "ladder") {
        if (fy === 1 && place.shape === "torch") meta = 0;
        else if (fy !== 0) return false;
        else meta = fz === 1 ? 1 : fz === -1 ? 2 : fx === 1 ? 3 : 4;
        if (!solidAt(this.world.get(px - (meta === 3 ? 1 : meta === 4 ? -1 : 0), py - (meta === 0 ? 1 : 0), pz - (meta === 1 ? 1 : meta === 2 ? -1 : 0)))) return false;
      } else if (!this.supports(px, py - 1, pz, place)) return false;
      if (place.key === "sugar_cane" && this.world.get(px, py - 1, pz) !== place.id) {
        const wet = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([dx, dz]) => BLOCKS[this.world.get(px + dx!, py - 1, pz + dz!)]!.liquid === "water");
        if (!wet) return false;
      }
    }
    if (place.facing) {
      const a = ((this.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const q = Math.round(a / (Math.PI / 2)) % 4;
      meta = [0, 2, 1, 3][q]!;
    }
    if (place.axis) meta = fx !== 0 ? 1 : fz !== 0 ? 2 : 0;
    if (place.shape === "piston") {
      // 피스톤 얼굴은 플레이어 쪽을 본다 (위 · 아래 포함)
      const l = this.lookDir();
      const ax = Math.abs(l.x);
      const ay = Math.abs(l.y);
      const az = Math.abs(l.z);
      meta = ay > 0.7 && ay >= ax && ay >= az ? (l.y > 0 ? 5 : 4) : ax > az ? (l.x > 0 ? 3 : 2) : l.z > 0 ? 1 : 0;
    }
    if (place.id === B.frame) meta = (meta & 3);
    const frac = fy === 1 ? 0 : fy === -1 ? 1 : hitFrac - (py - hit.y);
    if (place.shape === "slab") meta = fy === -1 || (fy === 0 && frac > 0.5) ? 1 : 0;
    if (place.shape === "stairs" && (fy === -1 || (fy === 0 && frac > 0.5))) meta |= 4;
    if (place.shape === "trapdoor" && (fy === -1 || (fy === 0 && frac > 0.5))) meta |= 8;
    if (place.shape === "rail") {
      const a = ((this.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      meta = Math.round(a / (Math.PI / 2)) % 2 === 1 ? 1 : 0;
    }
    /* 두 칸짜리: 문은 위 칸, 침대는 머리 칸이 비어 있어야 한다 */
    let second: [number, number, number, number] | null = null;
    if (place.shape === "door") {
      if (!solidAt(this.world.get(px, py - 1, pz))) return false;
      const up = this.world.get(px, py + 1, pz);
      if (up && !BLOCKS[up]!.replaceable) return false;
      const [lx, lz] = [FRONT[meta & 3]![1], -FRONT[meta & 3]![0]];
      const leftDoor = BLOCKS[this.world.get(px + lx, py, pz + lz)]!.shape === "door";
      if (leftDoor) meta |= 16;
      second = [px, py + 1, pz, meta | 8];
    } else if (place.shape === "bed") {
      const [bfx, bfz] = FRONT[meta & 3]!;
      const hx = px - bfx;
      const hz = pz - bfz;
      const head = this.world.get(hx, py, hz);
      if (head && !BLOCKS[head]!.replaceable) return false;
      if (!solidAt(this.world.get(px, py - 1, pz)) || !solidAt(this.world.get(hx, py - 1, hz))) return false;
      second = [hx, py, hz, meta | 4];
    }
    if (isLeaf(place.id)) meta = 1;
    if (place.solid && (SOLID_SHAPES.has(place.shape) || COLLIDE_SHAPES.has(place.shape)) && this.intersectsPlayer(px, py, pz)) return false;
    if (second && place.solid && this.intersectsPlayer(second[0], second[1], second[2])) return false;
    for (const m of this.mobs) {
      if (!place.solid || m.deadT > 0) continue;
      const hw = m.spec.w / 2;
      if (px + 1 > m.pos.x - hw && px < m.pos.x + hw && pz + 1 > m.pos.z - hw && pz < m.pos.z + hw && py + 1 > m.pos.y && py < m.pos.y + m.spec.h) return false;
    }
    if (cur) this.breakBlock(px, py, pz, false);
    this.world.set(px, py, pz, place.id, meta);
    if (second) {
      const [sx, sy, sz, sm] = second;
      if (this.world.get(sx, sy, sz)) this.breakBlock(sx, sy, sz, false);
      this.world.set(sx, sy, sz, place.id, sm);
    }
    sfx.block(soundOf(place), "place");
    if (place.shape === "rail") {
      this.shapeRail(px, py, pz, meta);
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const)
        for (const dy of [0, 1, -1])
          if (this.railAt(px + dx, py + dy, pz + dz) && this.railLinks(px + dx, py + dy, pz + dz).length <= 2) {
            this.shapeRail(px + dx, py + dy, pz + dz, this.world.getMeta(px + dx, py + dy, pz + dz) & 15);
            break;
          }
    }
    if (place.id === B.sponge) this.soak(px, py, pz);
    if (place.key === "pumpkin" || place.key === "jack_o_lantern") this.checkGolem(px, py, pz);
    this.afterChange(px, py, pz);
    this.consumeHeld(1, off);
    return done();
  }

  /** 두 칸짜리 블록(문 · 침대)의 다른 칸 */
  private partnerOf(x: number, y: number, z: number, def: BlockDef, meta: number): [number, number, number] | null {
    if (def.shape === "door") return [x, meta & 8 ? y - 1 : y + 1, z];
    if (def.shape === "bed") {
      const [fx, fz] = FRONT[meta & 3]!;
      return meta & 4 ? [x + fx, y, z + fz] : [x - fx, y, z - fz];
    }
    return null;
  }

  /** 손에 든 것과 상관없이 우클릭으로 동작하는 블록. 했으면 true */
  private interact(x: number, y: number, z: number, def: BlockDef) {
    const meta = this.world.getMeta(x, y, z);
    if (def.id === B.ironDoor) return false;
    if (def.id === B.lever) {
      this.world.set(x, y, z, B.lever, meta ^ 8);
      sfx.click();
      this.rs.dirty(x, y, z);
      const base = this.attachedTo(x, y, z);
      if (base) this.rs.dirty(base[0], base[1], base[2]);
      return true;
    }
    if (def.id === B.button) {
      this.rs.pressButton(x, y, z);
      const base = this.attachedTo(x, y, z);
      if (base) this.rs.dirty(base[0], base[1], base[2]);
      sfx.click();
      return true;
    }
    if (def.id === B.repeater) {
      const d = (((meta >> 2) & 3) + 1) & 3;
      this.world.set(x, y, z, B.repeater, (meta & ~12) | (d << 2));
      sfx.click();
      return true;
    }
    if (def.shape === "door" || def.shape === "gate" || def.shape === "trapdoor") {
      const next = meta ^ 4;
      if (def.shape === "gate" && next & 4) {
        // 울타리 문은 플레이어 반대쪽으로 열린다
        const a = ((this.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const face = [0, 2, 1, 3][Math.round(a / (Math.PI / 2)) % 4]!;
        this.world.set(x, y, z, def.id, (next & ~3) | face);
      } else this.world.set(x, y, z, def.id, next);
      const p = this.partnerOf(x, y, z, def, meta);
      if (p && this.world.get(p[0], p[1], p[2]) === def.id) this.world.set(p[0], p[1], p[2], def.id, this.world.getMeta(p[0], p[1], p[2]) ^ 4);
      sfx.door(!!(next & 4), this.volAt(new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5)));
      return true;
    }
    if (def.shape === "bed") {
      this.sleep(x, y, z);
      return true;
    }
    if (def.key === "bell") {
      sfx.bell();
      return true;
    }
    return false;
  }

  /** 침대: 리스폰 지점을 정하고, 밤이면 아침까지 잔다 */
  private sleep(x: number, y: number, z: number) {
    if (this.mode !== "wild") return;
    if (this.dim() !== "overworld") {
      const meta = this.world.getMeta(x, y, z);
      const p = this.partnerOf(x, y, z, BLOCKS[this.world.get(x, y, z)]!, meta);
      this.world.set(x, y, z, 0);
      if (p) this.world.set(p[0], p[1], p[2], 0);
      this.explode(x + 0.5, y + 0.5, z + 0.5, 5);
      return;
    }
    this.spawn.set(x + 0.5, y + 1, z + 0.5);
    this.bedSpawn = true;
    const night = Math.sin(this.time * Math.PI * 2) < -0.04;
    if (!night) {
      this.events.message("리스폰 지점을 설정했습니다 · 밤에만 잘 수 있어요");
      return;
    }
    const near = this.mobs.some((m) => m.spec.hostile && m.deadT <= 0 && Math.abs(m.pos.y - y) < 5 && Math.hypot(m.pos.x - x, m.pos.z - z) < 8);
    if (near) {
      this.events.message("지금은 잘 수 없습니다. 주변에 몬스터가 있습니다");
      return;
    }
    if (this.multi) {
      this.events.message("리스폰 지점을 설정했습니다 · 여러 명이 함께하는 월드라 밤을 건너뛸 수 없어요");
      return;
    }
    this.time = 0.002;
    this.events.message("아침이 밝았습니다");
  }

  /** 압력판을 밟으면 아래 숨겨진 TNT 에 불이 붙는다 (사막 피라미드 함정) */
  private checkPlate() {
    const x = Math.floor(this.pos.x);
    const y = Math.floor(this.pos.y + 0.05);
    const z = Math.floor(this.pos.z);
    const on = this.world.get(x, y, z) === B.plate;
    const pk = `${x},${y},${z}`;
    if (on && !this.pressedPlates.has(pk)) {
      for (const k of this.pressedPlates) {
        const [a, b, c] = k.split(",").map(Number) as [number, number, number];
        this.rs.dirty(a, b, c);
      }
      this.pressedPlates.clear();
      this.pressedPlates.add(pk);
      this.rs.dirty(x, y, z);
    } else if (!on && this.pressedPlates.size) {
      for (const k of this.pressedPlates) {
        const [a, b, c] = k.split(",").map(Number) as [number, number, number];
        this.rs.dirty(a, b, c);
      }
      this.pressedPlates.clear();
    }
    if (on && !this.onPlate) {
      sfx.click();
      for (let dy = -4; dy <= -1; dy++)
        for (let dz = -2; dz <= 2; dz++)
          for (let dx = -2; dx <= 2; dx++) {
            if (this.world.get(x + dx, y + dy, z + dz) !== B.tnt) continue;
            this.world.set(x + dx, y + dy, z + dz, 0);
            this.afterChange(x + dx, y + dy, z + dz);
            this.primeTnt(x + dx, y + dy, z + dz, 4);
          }
    }
    this.onPlate = on;
  }

  /** 구조물 상자의 전리품을 한 번만 굴린다 (멀티에서도 같은 결과가 나오게 좌표로 씨앗) */
  private takeLoot(key: string): (Stack | null)[] | null {
    const table = this.lootChests.get(key);
    if (!table) return null;
    this.lootChests.delete(key);
    const [x, y, z] = key.split(",").map(Number) as [number, number, number];
    const seed = ((this.gen?.seed ?? 0) ^ Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0;
    return rollLoot(table, mulberry32(seed));
  }

  /** 몬스터 생성기: 16칸 안에 플레이어가 있으면 10~40초마다 주변에 몹을 1~4마리 만든다 */
  private updateSpawners(dt: number) {
    if (this.mode !== "wild") return;
    for (const [key, sp] of this.spawners) {
      const [x, y, z] = sp.pos;
      if (!this.world.chunkAt(x, z)) {
        this.spawners.delete(key);
        continue;
      }
      if (this.world.get(x, y, z) !== B.spawner) {
        this.spawners.delete(key);
        continue;
      }
      if (Math.hypot(this.pos.x - x - 0.5, this.pos.y - y, this.pos.z - z - 0.5) > 16) continue;
      if (Math.random() < dt * 6) this.particles.burst(B.spawner, x, y, z, 1);
      sp.t -= dt;
      if (sp.t > 0) continue;
      sp.t = 10 + Math.random() * 30;
      const kind = SPAWNER_MOBS[sp.kind] ?? "zombie";
      const near = this.mobs.filter((m) => m.kind === kind && m.deadT <= 0 && m.pos.distanceTo(new THREE.Vector3(x + 0.5, y, z + 0.5)) < 9).length;
      if (near >= 6) continue;
      let made = 0;
      for (let i = 0; i < 12 && made < 4; i++) {
        const sx = x + Math.floor((Math.random() - Math.random()) * 4);
        const sy = y + Math.floor(Math.random() * 3) - 1;
        const sz = z + Math.floor((Math.random() - Math.random()) * 4);
        if (!solidAt(this.world.get(sx, sy - 1, sz))) continue;
        if (this.world.get(sx, sy, sz) || this.world.get(sx, sy + 1, sz)) continue;
        if (this.world.lightAt(sx, sy, sz)[1] > 11) continue;
        const m = this.addMob(kind, sx + 0.5, sy, sz + 0.5, false);
        this.particles.burst(B.spawner, sx, sy, sz, 1);
        void m;
        made++;
      }
    }
  }

  private intersectsPlayer(x: number, y: number, z: number) {
    const h = this.sneaking ? 1.5 : 1.8;
    return x + 1 > this.pos.x - HALF && x < this.pos.x + HALF && z + 1 > this.pos.z - HALF && z < this.pos.z + HALF && y + 1 > this.pos.y && y < this.pos.y + h;
  }

  private boneMeal(x: number, y: number, z: number) {
    const id = this.world.get(x, y, z);
    const def = BLOCKS[id]!;
    if (id === B.wheat) {
      const age = this.world.getMeta(x, y, z) & 7;
      if (age >= 7) return false;
      this.world.set(x, y, z, id, Math.min(7, age + 2 + Math.floor(Math.random() * 4)));
      return true;
    }
    if (def.sapling) {
      if (Math.random() < 0.45) this.growTree(x, y, z, def.sapling);
      return true;
    }
    if (id === B.grass && !this.world.get(x, y + 1, z)) {
      const r = mulberry32((x * 73 + z * 31 + y) >>> 0);
      for (let i = 0; i < 24; i++) {
        const gx = x + Math.floor(r() * 7) - 3;
        const gz = z + Math.floor(r() * 7) - 3;
        if (this.world.get(gx, y, gz) === B.grass && !this.world.get(gx, y + 1, gz)) {
          const k = r();
          this.world.set(gx, y + 1, gz, k < 0.8 ? bidOf("short_grass") : k < 0.9 ? bidOf("dandelion") : bidOf("poppy"));
        }
      }
      return true;
    }
    return false;
  }

  private growTree(x: number, y: number, z: number, kind: import("@/lib/voxel/blocks").TreeKind) {
    const shape = treeShape(kind, mulberry32((x * 9283 + z * 113 + y) >>> 0));
    for (const [dx, dy, dz, raw] of shape) {
      if (dx === 0 && dz === 0 && dy > 0 && raw & 0x100) {
        const cur = this.world.get(x, y + dy, z);
        if (cur && !BLOCKS[cur]!.replaceable && !isLeaf(cur)) return;
      }
    }
    this.world.set(x, y, z, 0);
    for (const [dx, dy, dz, raw] of shape) {
      const tx = x + dx;
      const ty = y + dy;
      const tz = z + dz;
      const cur = this.world.get(tx, ty, tz);
      const isLog = raw & 0x100;
      if (isLog ? !cur || BLOCKS[cur]!.replaceable || isLeaf(cur) : !cur || BLOCKS[cur]!.replaceable) this.world.set(tx, ty, tz, raw & 0xff, 0);
    }
    if (this.world.get(x, y - 1, z) === B.grass) this.world.set(x, y - 1, z, B.dirt);
  }

  /* ───────────── 아이템 ───────────── */

  spawnDrop(stack: Stack, x: number, y: number, z: number, vel?: THREE.Vector3) {
    if (this.drops.length > 260) {
      const old = this.drops.shift()!;
      this.removeDrop(old);
    }
    const { obj, mats } = dropMesh(stack.id);
    markCasters(obj);
    this.scene.add(obj);
    this.drops.push({
      pos: new THREE.Vector3(x, y, z),
      vel: vel ?? new THREE.Vector3((Math.random() - 0.5) * 2.4, 3.5, (Math.random() - 0.5) * 2.4),
      stack: { ...stack },
      age: 0,
      obj,
      mats,
      spin: Math.random() * Math.PI * 2,
    });
  }

  private removeDrop(d: Drop) {
    this.scene.remove(d.obj);
    for (const m of d.mats) m.dispose();
  }

  private dropHeld(all: boolean) {
    const held = this.inv.held();
    if (!held) return;
    const n = all ? held.count : 1;
    const e = this.eyePos();
    const d = this.lookDir();
    this.spawnDrop({ ...held, count: n }, e.x + d.x * 0.4, e.y - 0.3, e.z + d.z * 0.4, d.clone().multiplyScalar(6).add(new THREE.Vector3(0, 1.5, 0)));
    const age = this.drops[this.drops.length - 1]!;
    age.age = -1.5;
    this.consumeHeld(n);
    this.events.inv();
  }

  /** GUI 에서 밖으로 버린 아이템 */
  throwStack(s: Stack) {
    const e = this.eyePos();
    const d = this.lookDir();
    this.spawnDrop(s, e.x + d.x * 0.4, e.y - 0.3, e.z + d.z * 0.4, d.clone().multiplyScalar(5).add(new THREE.Vector3(0, 1.5, 0)));
    this.drops[this.drops.length - 1]!.age = -1.5;
  }

  private updateDrops(dt: number) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]!;
      d.age += dt;
      d.vel.y -= 16 * dt;
      d.vel.x *= Math.pow(0.1, dt);
      d.vel.z *= Math.pow(0.1, dt);
      const np = d.pos.clone().addScaledVector(d.vel, dt);
      if (solidAt(this.world.get(Math.floor(np.x), Math.floor(np.y - 0.12), Math.floor(np.z)))) {
        np.y = Math.floor(np.y - 0.12) + 1.12;
        d.vel.y = 0;
        d.vel.x *= 0.6;
        d.vel.z *= 0.6;
      }
      if (solidAt(this.world.get(Math.floor(np.x), Math.floor(np.y), Math.floor(d.pos.z)))) {
        np.x = d.pos.x;
        d.vel.x = 0;
      }
      if (solidAt(this.world.get(Math.floor(d.pos.x), Math.floor(np.y), Math.floor(np.z)))) {
        np.z = d.pos.z;
        d.vel.z = 0;
      }
      if (BLOCKS[this.world.get(Math.floor(np.x), Math.floor(np.y), Math.floor(np.z))]!.liquid) d.vel.y = Math.max(d.vel.y, 1);
      d.pos.copy(np);
      // 마인크래프트처럼 천천히 돌면서 위아래로 둥실
      d.obj.position.set(d.pos.x, d.pos.y + 0.13 + Math.sin(d.age * 2 + d.spin) * 0.1, d.pos.z);
      d.obj.rotation.y = d.age + d.spin;
      const [s, b] = this.world.lightAt(Math.floor(d.pos.x), Math.floor(d.pos.y + 0.3), Math.floor(d.pos.z));
      const br = brightness(Math.max((s / 15) * this.daylight(), b / 15), this.mats.uniforms.uMinLight.value);
      for (const m of d.mats) {
        const base = m.userData.base as THREE.Color;
        m.color.setRGB(base.r * br, base.g * br, base.b * br);
      }
      if (d.age > 300 || d.pos.y < -10) {
        this.removeDrop(d);
        this.drops.splice(i, 1);
        continue;
      }
      if (d.age > 0.5 && !this.dead && this.gameMode !== "spectator") {
        const dx = d.pos.x - this.pos.x;
        const dy = d.pos.y - (this.pos.y + 0.6);
        const dz = d.pos.z - this.pos.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 1.6) {
          const left = this.inv.add(d.stack);
          if (left < d.stack.count) {
            sfx.pop();
            this.events.inv();
            if (left === 0) {
              this.removeDrop(d);
              this.drops.splice(i, 1);
              continue;
            }
            d.stack.count = left;
          }
        }
      }
    }
  }

  /* ───────────── 경험치 ───────────── */

  private setXp(total: number) {
    this.xpTotal = Math.max(0, Math.floor(total));
    let lvl = 0;
    let left = this.xpTotal;
    while (left >= xpNeed(lvl)) {
      left -= xpNeed(lvl);
      lvl++;
    }
    this.xpLevel = lvl;
    this.xpProg = left / xpNeed(lvl);
  }

  addXp(n: number) {
    if (n <= 0) return;
    const before = this.xpLevel;
    this.setXp(this.xpTotal + n);
    sfx.orb();
    if (this.xpLevel > before && this.xpLevel % 5 === 0) sfx.levelUp();
  }

  /** 레벨을 n 만큼 쓴다 (마법 부여) */
  spendLevels(n: number) {
    const target = Math.max(0, this.xpLevel - n);
    let total = 0;
    for (let l = 0; l < target; l++) total += xpNeed(l);
    this.setXp(total + Math.floor(this.xpProg * xpNeed(target)));
    this.events.inv();
  }

  /** 화로에서 꺼낸 결과물만큼 경험치 */
  smeltXp(id: string, count: number) {
    const per = SMELT_XP[id] ?? 0;
    const raw = per * count;
    const n = Math.floor(raw) + (Math.random() < raw - Math.floor(raw) ? 1 : 0);
    if (n > 0 && this.mode === "wild") this.spawnOrbs(n, this.pos.x, this.pos.y + 1, this.pos.z);
  }

  /** 마법 부여대 주변 책장 (마인크래프트: 한 칸 띄운 5×5 고리, 2층) */
  enchantShelves(key: string) {
    const [x, y, z] = key.split(",").map(Number) as [number, number, number];
    let n = 0;
    for (let dz = -2; dz <= 2; dz++)
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.abs(dx) < 2 && Math.abs(dz) < 2) continue;
        const gx = x + Math.sign(dx) * (Math.abs(dx) > 1 ? 1 : 0);
        const gz = z + Math.sign(dz) * (Math.abs(dz) > 1 ? 1 : 0);
        if (this.world.get(gx, y, gz) || this.world.get(gx, y + 1, gz)) continue;
        for (const dy of [0, 1]) if (this.world.get(x + dx, y + dy, z + dz) === B.bookshelf) n++;
      }
    return Math.min(15, n);
  }

  /** 마법 부여대: slot(0~2) 칸으로 부여. 성공하면 결과 아이템 */
  enchantWith(key: string, target: Stack, slot: number): Stack | null {
    const costs = enchantCosts(this.enchantShelves(key), this.enchSeed);
    const cost = costs[slot]!;
    if (this.xpLevel < cost) return null;
    const ench = rollEnchants(target.id, cost, this.enchSeed, slot);
    if (!Object.keys(ench).length) return null;
    this.spendLevels(slot + 1);
    this.enchSeed = Math.floor(Math.random() * 2 ** 31);
    sfx.enchant();
    return { ...target, ench };
  }

  private spawnOrbs(total: number, x: number, y: number, z: number) {
    // 마인크래프트처럼 큰 구슬부터 나눠 떨어뜨린다
    const sizes = [37, 17, 7, 3, 1];
    let left = Math.floor(total);
    while (left > 0 && this.orbs.length < 120) {
      const v = sizes.find((s) => s <= left) ?? 1;
      left -= v;
      const sprite = new THREE.Sprite(orbMaterial());
      const s = v >= 17 ? 0.32 : v >= 7 ? 0.26 : v >= 3 ? 0.2 : 0.16;
      sprite.scale.set(s, s, s);
      this.scene.add(sprite);
      this.orbs.push({
        pos: new THREE.Vector3(x, y, z),
        vel: new THREE.Vector3((Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3),
        value: v,
        age: 0,
        sprite,
      });
    }
  }

  private updateOrbs(dt: number) {
    const target = this.pos.clone().setY(this.pos.y + 0.9);
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i]!;
      o.age += dt;
      const to = target.clone().sub(o.pos);
      const d = to.length();
      if (!this.dead && d < 7.5 && o.age > 0.4) {
        const pull = (1 - d / 7.5) ** 2 * 60;
        o.vel.addScaledVector(to.normalize(), pull * dt);
      }
      o.vel.y -= 9 * dt;
      o.vel.multiplyScalar(Math.pow(0.4, dt));
      const np = o.pos.clone().addScaledVector(o.vel, dt);
      if (solidAt(this.world.get(Math.floor(np.x), Math.floor(np.y - 0.1), Math.floor(np.z)))) {
        np.y = Math.floor(np.y - 0.1) + 1.1;
        o.vel.y = Math.abs(o.vel.y) * 0.3;
      }
      o.pos.copy(np);
      o.sprite.position.set(o.pos.x, o.pos.y + Math.sin(o.age * 6) * 0.04, o.pos.z);
      (o.sprite.material as THREE.SpriteMaterial).rotation = Math.sin(o.age * 3) * 0.2;
      const pick = !this.dead && d < 1.1 && o.age > 0.4;
      if (pick) this.addXp(o.value);
      if (pick || o.age > 300) {
        this.scene.remove(o.sprite);
        o.sprite.material.dispose();
        this.orbs.splice(i, 1);
      }
    }
  }

  /* ───────────── TNT ───────────── */

  private primeTnt(x: number, y: number, z: number, fuse: number) {
    const mats = BLOCKS[B.tnt]!.faces.map((f, i) => {
      const m = new THREE.MeshBasicMaterial({ map: tileTexture(f) });
      m.userData.base = new THREE.Color().setScalar(FACE_SHADE[i]!);
      return m;
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.98, 0.98), mats);
    markCasters(mesh);
    this.scene.add(mesh);
    this.tnts.push({ pos: new THREE.Vector3(x + 0.5, y, z + 0.5), vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 2, (Math.random() - 0.5) * 0.4), fuse, mesh, mats });
    sfx.fuse(this.volAt(new THREE.Vector3(x, y, z)));
  }

  private updateTnts(dt: number) {
    for (let i = this.tnts.length - 1; i >= 0; i--) {
      const t = this.tnts[i]!;
      t.fuse -= dt;
      t.vel.y -= GRAVITY * dt;
      const ny = t.pos.y + t.vel.y * dt;
      if (solidAt(this.world.get(Math.floor(t.pos.x), Math.floor(ny), Math.floor(t.pos.z)))) {
        t.pos.y = Math.floor(ny) + 1;
        t.vel.set(t.vel.x * 0.7, 0, t.vel.z * 0.7);
      } else t.pos.y = ny;
      t.pos.x += t.vel.x * dt;
      t.pos.z += t.vel.z * dt;
      // 깜빡임 + 터지기 직전 살짝 부푼다
      const flash = Math.floor(t.fuse * 4) % 2 === 0;
      const swell = t.fuse < 0.3 ? 1 + (0.3 - t.fuse) * 0.5 : 1;
      t.mesh.scale.setScalar(swell);
      t.mesh.position.set(t.pos.x, t.pos.y + 0.49, t.pos.z);
      for (const m of t.mats) m.color.copy(m.userData.base as THREE.Color).lerp(new THREE.Color(1, 1, 1), flash ? 0.75 : 0);
      if (t.fuse <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        for (const m of t.mats) m.dispose();
        this.tnts.splice(i, 1);
        this.explode(t.pos.x, t.pos.y + 0.5, t.pos.z, 4);
      }
    }
  }

  /** 황금 사과 재생 효과 (0.6초마다 1) */
  private tickEffects(dt: number) {
    if (this.regenFx <= 0 || this.dead) return;
    this.regenFx -= dt;
    this.regenTick += dt;
    if (this.regenTick >= 0.6) {
      this.regenTick = 0;
      if (this.hp < 20) {
        this.hp = Math.min(20, this.hp + 1);
        this.events.inv();
      }
    }
  }

  /** 닭이 5~10분마다 달걀을 낳는다 */
  private layEggs(dt: number) {
    for (const m of this.mobs) {
      if (m.kind !== "chicken" || m.deadT > 0) continue;
      const t = (this.eggT.get(m) ?? 300 + Math.random() * 300) - dt;
      if (t <= 0) {
        this.spawnDrop({ id: "egg", count: 1 }, m.pos.x, m.pos.y + 0.3, m.pos.z);
        this.eggT.set(m, 300 + Math.random() * 300);
      } else this.eggT.set(m, t);
    }
  }

  /* ───────────── 화살 ───────────── */

  private shootArrow(from: THREE.Vector3, vel: THREE.Vector3, fromPlayer: boolean, dmg: number) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.6), new THREE.MeshBasicMaterial({ color: 0x8a6a3a }));
    this.scene.add(mesh);
    this.arrows.push({ pos: from.clone(), vel, fromPlayer, dmg, mesh, stuck: 0, life: 0 });
  }

  private updateArrows(dt: number) {
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i]!;
      a.life += dt;
      let remove = a.life > 30;
      if (!a.stuck) {
        a.vel.y -= 20 * dt;
        const step = a.vel.clone().multiplyScalar(dt);
        const len = step.length();
        const dir = step.clone().normalize();
        const hit = this.world.raycast(a.pos.x, a.pos.y, a.pos.z, dir.x, dir.y, dir.z, len);
        if (a.fromPlayer) {
          for (const m of this.mobs) {
            if (m.deadT > 0) continue;
            const hw = m.spec.w / 2;
            const t = rayBox(a.pos, dir, m.pos.x - hw, m.pos.y, m.pos.z - hw, m.pos.x + hw, m.pos.y + m.spec.h, m.pos.z + hw);
            if (t !== null && t <= len) {
              this.hurtMob(m, a.dmg, dir);
              remove = true;
              break;
            }
          }
        } else if (!this.dead) {
          const t = rayBox(a.pos, dir, this.pos.x - HALF, this.pos.y, this.pos.z - HALF, this.pos.x + HALF, this.pos.y + 1.8, this.pos.z + HALF);
          if (t !== null && t <= len) {
            this.damage(this.diffDmg(a.dmg), "화살에 맞았습니다", dir);
            remove = true;
          }
        }
        if (!remove && hit) {
          a.pos.set(a.pos.x + dir.x * hit.dist, a.pos.y + dir.y * hit.dist, a.pos.z + dir.z * hit.dist);
          a.stuck = 1;
        } else if (!remove) a.pos.add(step);
        a.mesh.position.copy(a.pos);
        a.mesh.lookAt(a.pos.clone().add(a.vel));
      } else if (a.fromPlayer && a.pos.distanceTo(this.pos.clone().setY(this.pos.y + 0.8)) < 1.4) {
        if (this.inv.add({ id: "arrow", count: 1 }) === 0) {
          sfx.pop();
          this.events.inv();
          remove = true;
        }
      }
      if (remove) {
        this.scene.remove(a.mesh);
        a.mesh.geometry.dispose();
        (a.mesh.material as THREE.Material).dispose();
        this.arrows.splice(i, 1);
      }
    }
  }

  /* ───────────── 몹 ───────────── */

  private addMob(kind: MobKind, x: number, y: number, z: number, persistent: boolean) {
    const m = createMob(kind, x, y, z, persistent);
    this.mobs.push(m);
    markCasters(m.model.root);
    this.scene.add(m.model.root);
    return m;
  }

  private removeMob(i: number) {
    const m = this.mobs[i]!;
    this.scene.remove(m.model.root);
    disposeMob(m);
    this.mobs.splice(i, 1);
  }

  private mobCollides(m: Mob, x: number, y: number, z: number) {
    const hw = m.spec.w / 2 - 0.01;
    return this.overlap(x - hw, y + 0.01, z - hw, x + hw, y + m.spec.h - 0.01, z + hw) !== null;
  }

  private canSee(from: THREE.Vector3, to: THREE.Vector3) {
    const d = to.clone().sub(from);
    const len = d.length();
    if (len > 40) return false;
    d.divideScalar(len);
    const hit = this.world.raycast(from.x, from.y, from.z, d.x, d.y, d.z, len);
    return !hit || !isOpaque(hit.id);
  }

  private updateMobs(dt: number) {
    const daylight = this.daylight();
    const player = this.pos;
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i]!;
      if ((m.kind === "ender_dragon" || m.kind === "end_crystal") && m.deadT <= 0) {
        if (m.kind === "ender_dragon") this.updateDragon(m, dt);
        else m.hurtT = Math.max(0, m.hurtT - dt);
        animateMob(m, dt, 1, this.time * DAY_SECONDS);
        continue;
      }
      const chunk = this.world.chunkAt(m.pos.x, m.pos.z);
      if (!chunk) {
        this.removeMob(i);
        continue;
      }
      const dist = m.pos.distanceTo(player);
      if (m.spec.hostile && !m.persistent && dist > 80) {
        this.removeMob(i);
        continue;
      }
      if (m.deadT > 0) {
        m.deadT += dt;
        animateMob(m, dt, 1, this.time * DAY_SECONDS);
        if (m.deadT > 0.9) this.removeMob(i);
        continue;
      }
      m.hurtT = Math.max(0, m.hurtT - dt);
      m.fleeT = Math.max(0, m.fleeT - dt);
      m.attackT = Math.max(0, m.attackT - dt);
      m.thinkT -= dt;
      const say = (this.mobVoice.get(m) ?? 3 + Math.random() * 10) - dt;
      if (say <= 0) {
        this.mobVoice.set(m, 8 + Math.random() * 14);
        if (dist < 16 && m.kind !== "creeper") sfx.mobSay(m.kind, this.volAt(m.pos));
      } else this.mobVoice.set(m, say);

      const cell = [Math.floor(m.pos.x), Math.floor(m.pos.y + m.spec.h * 0.8), Math.floor(m.pos.z)] as const;
      const [sky, blk] = this.world.lightAt(cell[0], cell[1], cell[2]);
      const feet = this.world.get(Math.floor(m.pos.x), Math.floor(m.pos.y + 0.2), Math.floor(m.pos.z));
      const inWater = BLOCKS[feet]!.liquid === "water";
      const inLava = BLOCKS[feet]!.liquid === "lava";

      if (m.spec.burns && daylight > 0.7 && sky >= 15 && !inWater && dimOf(m.pos.x) === "overworld") {
        m.burnT = 2;
      }
      if (m.spec.fireproof) m.burnT = 0;
      else if (inLava) m.burnT = 6;
      if (m.kind === "enderman" && inWater && Math.random() < dt * 3) this.endermanWarp(m);
      if (m.burnT > 0) {
        m.burnT -= dt;
        if (Math.floor((m.burnT + dt) * 1) !== Math.floor(m.burnT * 1)) {
          m.hp -= 1;
          m.hurtT = 0.3;
          if (m.hp <= 0) {
            this.hurtMob(m, 0.01, new THREE.Vector3());
            m.deadT = 0.01;
            continue;
          }
        }
      }

      let wantX = 0;
      let wantY = 0;
      let wantZ = 0;
      let speed = m.spec.speed;
      const toPlayer = new THREE.Vector3(player.x - m.pos.x, 0, player.z - m.pos.z);
      const flat = toPlayer.length();
      const eye = m.pos.clone().setY(m.pos.y + m.spec.h * 0.85);
      if (m.anger) m.anger = Math.max(0, m.anger - dt);
      /* 엔더맨: 머리를 똑바로 쳐다보면 화난다 */
      if (m.kind === "enderman" && !m.anger && !this.dead && dist < 64) {
        const head = m.pos.clone().setY(m.pos.y + 2.6).sub(this.eyePos());
        const hd = head.length();
        if (head.normalize().dot(this.lookDir()) > 1 - 0.025 / Math.max(1, hd / 4) && this.canSee(this.eyePos(), m.pos.clone().setY(m.pos.y + 2.6))) {
          m.anger = 30;
          sfx.mobSay("enderman", 1);
        }
      }
      /* 철 골렘: 주변 몬스터와 싸운다 */
      let foe: Mob | null = null;
      if (m.kind === "iron_golem" && !m.anger) {
        if (!m.foe || m.foe.deadT > 0 || m.foe.pos.distanceTo(m.pos) > 20) {
          m.foe = null;
          let bd = 16;
          for (const o of this.mobs)
            if (o.spec.hostile && o.kind !== "creeper" && o.deadT <= 0 && o.pos.distanceTo(m.pos) < bd) {
              bd = o.pos.distanceTo(m.pos);
              m.foe = o;
            }
        }
        foe = m.foe ?? null;
      }
      const range = m.kind === "ghast" ? 64 : m.spec.neutral ? 40 : m.kind === "guardian" ? 16 : 18;
      const angry =
        (m.spec.neutral ? (m.anger ?? 0) > 0 : m.spec.hostile) &&
        !this.dead &&
        this.mode === "wild" &&
        this.gameMode !== "creative" &&
        this.gameMode !== "spectator" &&
        dist < (this.effects.has("invisibility") ? range * 0.3 : range) &&
        (m.kind !== "spider" || daylight < 0.5 || sky * daylight < 9 || m.hp < m.spec.hp);
      const sees = angry && this.canSee(eye, this.eyePos());
      if (m.kind === "guardian" && !(angry && sees)) {
        m.shootT = 0;
        this.beam(m, null, m.pos, 0);
      }

      if (foe && !(angry && sees)) {
        const to = new THREE.Vector3(foe.pos.x - m.pos.x, 0, foe.pos.z - m.pos.z);
        const fd = to.length();
        to.normalize();
        wantX = to.x;
        wantZ = to.z;
        m.yaw = Math.atan2(to.x, to.z);
        if (fd < 1.2 + foe.spec.w / 2 && m.attackT <= 0) {
          m.attackT = 1.25;
          this.hurtMob(foe, 7 + Math.random() * 14, to, 0.6, 0, false);
          foe.vel.y = 8;
        }
      } else if (angry && sees) {
        m.target = null;
        toPlayer.normalize();
        if (m.kind === "ghast") {
          if (flat > 20) {
            wantX = toPlayer.x;
            wantZ = toPlayer.z;
          }
          wantY = Math.max(-1, Math.min(1, (player.y + 6 - m.pos.y) / 4));
          m.yaw = Math.atan2(toPlayer.x, toPlayer.z);
          if (m.attackT <= 0) {
            m.attackT = 3;
            const dir = this.eyePos().sub(eye).normalize();
            this.shootFireball(eye.clone().addScaledVector(dir, 2.6), dir.multiplyScalar(14), false);
            sfx.fireball(this.volAt(m.pos));
          }
        } else if (m.kind === "blaze") {
          if (flat > 8) {
            wantX = toPlayer.x;
            wantZ = toPlayer.z;
          } else if (flat < 4) {
            wantX = -toPlayer.x;
            wantZ = -toPlayer.z;
          }
          wantY = Math.max(-1, Math.min(1, player.y + 2 - m.pos.y));
          m.yaw = Math.atan2(toPlayer.x, toPlayer.z);
          if (m.attackT <= 0 && flat < 24) {
            m.attackT = 3.5;
            for (let k = 0; k < 3; k++) {
              const dir = this.eyePos().sub(eye).normalize();
              dir.x += (Math.random() - 0.5) * 0.15;
              dir.z += (Math.random() - 0.5) * 0.15;
              this.shootFireball(eye.clone().addScaledVector(dir, 0.8 + k * 0.4), dir.normalize().multiplyScalar(16), true);
            }
            sfx.fireball(this.volAt(m.pos) * 0.6);
          }
        } else if (m.kind === "guardian") {
          if (flat > 8) {
            wantX = toPlayer.x;
            wantZ = toPlayer.z;
          }
          wantY = Math.max(-1, Math.min(1, player.y + 0.5 - m.pos.y));
          m.yaw = Math.atan2(toPlayer.x, toPlayer.z);
          m.shootT = (m.shootT ?? 0) + dt;
          this.beam(m, eye, this.eyePos().setY(this.eyePos().y - 0.3), m.shootT > 1.6 ? 0xffe08a : 0x8ae0ff);
          if (m.shootT >= 2) {
            m.shootT = 0;
            sfx.beam(this.volAt(m.pos));
            this.damage(6, "수호자의 레이저에 맞았습니다");
          }
        } else if (m.kind === "skeleton" || m.kind === "pillager") {
          if (flat < 5) {
            wantX = -toPlayer.x;
            wantZ = -toPlayer.z;
          } else if (flat > 10) {
            wantX = toPlayer.x;
            wantZ = toPlayer.z;
          } else {
            wantX = -toPlayer.z * 0.6;
            wantZ = toPlayer.x * 0.6;
          }
          if (m.attackT <= 0 && flat < 15) {
            m.attackT = 1.6 + Math.random() * 0.8;
            const target = this.eyePos().add(new THREE.Vector3(0, -0.3 + flat * 0.025, 0));
            const dir = target.sub(eye).normalize();
            const xb = m.kind === "pillager";
            if (xb) m.attackT = 2.5;
            this.shootArrow(eye.clone().addScaledVector(dir, 0.6), dir.multiplyScalar(xb ? 32 : 26), false, (xb ? 3 : 2) + Math.floor(Math.random() * 3));
          }
          m.yaw = Math.atan2(toPlayer.x, toPlayer.z);
        } else if (m.kind === "creeper") {
          if (dist < 3) {
            if (m.fuse === 0) sfx.fuse(this.volAt(m.pos));
            m.fuse += dt;
            speed = 0;
            if (m.fuse >= 1.5) {
              this.explode(m.pos.x, m.pos.y + 0.8, m.pos.z, 3);
              m.hp = 0;
              m.deadT = 0.85;
              m.model.root.visible = false;
              continue;
            }
          } else {
            m.fuse = Math.max(0, m.fuse - dt);
            wantX = toPlayer.x;
            wantZ = toPlayer.z;
          }
          m.yaw = Math.atan2(toPlayer.x, toPlayer.z);
        } else {
          wantX = toPlayer.x;
          wantZ = toPlayer.z;
          m.yaw = Math.atan2(toPlayer.x, toPlayer.z);
          const reach = 0.8 + m.spec.w / 2;
          if (flat < reach && Math.abs(player.y - m.pos.y) < 1.6 && m.attackT <= 0) {
            m.attackT = 1;
            this.damage(this.diffDmg(m.spec.damage), `${m.spec.name}에게 죽었습니다`, toPlayer);
            if (m.kind === "iron_golem") this.vel.y += 9;
          }
          if (m.kind === "enderman" && flat > 12 && Math.random() < dt * 0.5) this.endermanWarp(m);
          if (m.kind === "spider" && flat < 4 && flat > 2 && m.onGround && Math.random() < dt * 2) {
            m.vel.y = 6;
            m.vel.x += toPlayer.x * 4;
            m.vel.z += toPlayer.z * 4;
          }
        }
      } else {
        m.fuse = Math.max(0, m.fuse - dt);
        if (m.fleeT > 0) {
          if (!m.target || m.thinkT <= 0) {
            const away = new THREE.Vector3(m.pos.x - player.x, 0, m.pos.z - player.z).normalize();
            m.target = m.pos.clone().addScaledVector(away, 8).add(new THREE.Vector3((Math.random() - 0.5) * 6, 0, (Math.random() - 0.5) * 6));
            m.thinkT = 1;
          }
          speed *= 2;
        } else if (m.thinkT <= 0) {
          m.thinkT = 3 + Math.random() * 6;
          m.target =
            Math.random() < 0.55
              ? m.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 16, 0, (Math.random() - 0.5) * 16))
              : null;
        }
        if (m.target) {
          const d = new THREE.Vector3(m.target.x - m.pos.x, 0, m.target.z - m.pos.z);
          if (d.length() < 0.6) m.target = null;
          else {
            d.normalize();
            wantX = d.x;
            wantZ = d.z;
            speed *= m.spec.hostile ? 0.5 : 0.7;
          }
        }
        if (wantX || wantZ) m.yaw = lerpAngle(m.yaw, Math.atan2(wantX, wantZ), Math.min(1, dt * 6));
        if (m.kind === "ghast") wantY = Math.sin(this.time * 400 + m.id) * 0.3;
        else if (m.kind === "blaze") wantY = -0.4;
        else if (m.kind === "guardian") wantY = Math.sin(this.time * 300 + m.id) * 0.4;
      }

      /* 물리 */
      const swimming = m.spec.swim && inWater;
      const accel = m.onGround || m.spec.fly || swimming ? 10 : 2;
      m.vel.x += (wantX * speed - m.vel.x) * Math.min(1, accel * dt);
      m.vel.z += (wantZ * speed - m.vel.z) * Math.min(1, accel * dt);
      if (m.spec.fly || swimming) {
        m.vel.y += (wantY * speed - m.vel.y) * Math.min(1, 3 * dt);
        m.fallStart = m.pos.y;
      } else if (inWater || inLava) {
        m.vel.y = Math.min(m.vel.y + 18 * dt, 2.2);
        m.fallStart = m.pos.y;
      } else m.vel.y -= GRAVITY * dt * (m.kind === "chicken" && m.vel.y < 0 ? 0.25 : 1);
      m.vel.y = Math.max(-60, m.vel.y);
      const nx = m.pos.x + m.vel.x * dt;
      let blocked = false;
      if (!this.mobCollides(m, nx, m.pos.y, m.pos.z)) m.pos.x = nx;
      else {
        blocked = true;
        m.vel.x = 0;
      }
      const nz = m.pos.z + m.vel.z * dt;
      if (!this.mobCollides(m, m.pos.x, m.pos.y, nz)) m.pos.z = nz;
      else {
        blocked = true;
        m.vel.z = 0;
      }
      const ny = m.pos.y + m.vel.y * dt;
      if (!this.mobCollides(m, m.pos.x, ny, m.pos.z)) {
        if (m.onGround) m.fallStart = m.pos.y;
        m.pos.y = ny;
        m.onGround = false;
      } else {
        if (m.vel.y < 0) {
          const hw = m.spec.w / 2 - 0.01;
          const o = this.overlap(m.pos.x - hw, ny, m.pos.z - hw, m.pos.x + hw, ny + m.spec.h, m.pos.z + hw);
          m.pos.y = o && o.top <= m.pos.y + 0.01 ? o.top : Math.floor(ny) + 1;
          if (!m.onGround) {
            const fall = m.fallStart - m.pos.y;
            if (fall > 3 && m.kind !== "chicken" && !m.spec.fly) {
              m.hp -= Math.floor(fall - 3);
              m.hurtT = 0.3;
              if (m.hp <= 0) this.hurtMob(m, 0.01, new THREE.Vector3());
            }
          }
          m.onGround = true;
          m.fallStart = m.pos.y;
        }
        m.vel.y = 0;
      }
      if (blocked && m.onGround && (wantX || wantZ) && !m.spec.fly && !swimming) m.vel.y = JUMP_V;
      if (m.pos.y < -20) {
        this.removeMob(i);
        continue;
      }
      const br = brightness(Math.max((sky / 15) * daylight, blk / 15), this.mats.uniforms.uMinLight.value);
      animateMob(m, dt, br, this.time * DAY_SECONDS);
      if (m.model.head && m.kind !== "spider") {
        const look = Math.atan2(player.x - m.pos.x, player.z - m.pos.z) - m.yaw;
        const w = Math.atan2(Math.sin(look), Math.cos(look));
        m.model.head.rotation.y = dist < 8 ? Math.max(-0.9, Math.min(0.9, w)) : 0;
      }
    }
  }

  private spawnHostiles(dt: number) {
    this.spawnT -= dt;
    if (this.spawnT > 0 || this.mode !== "wild") return;
    if (this.difficulty === "peaceful") {
      for (let i = this.mobs.length - 1; i >= 0; i--) {
        const m = this.mobs[i]!;
        if (m.spec.hostile && !m.spec.neutral && m.kind !== "ender_dragon" && m.deadT <= 0) this.removeMob(i);
      }
      return;
    }
    if (!this.rules.doMobSpawning) return;
    this.spawnT = 1;
    const hostile = this.mobs.filter((m) => m.spec.hostile || m.spec.neutral).length;
    if (hostile >= 16) return;
    const daylight = this.daylight();
    const dim = this.dim();
    if (dim !== "overworld") {
      this.spawnOtherDim(dim);
      return;
    }
    for (let attempt = 0; attempt < 4; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = 24 + Math.random() * 24;
      const x = Math.floor(this.pos.x + Math.cos(a) * r);
      const z = Math.floor(this.pos.z + Math.sin(a) * r);
      if (!this.world.chunkAt(x, z)) continue;
      for (let y = Math.min(H - 3, Math.floor(this.pos.y) + 20); y > Math.max(2, Math.floor(this.pos.y) - 30); y--) {
        if (this.world.get(x, y, z) || this.world.get(x, y + 1, z)) continue;
        const below = this.world.get(x, y - 1, z);
        if (!solidAt(below) || below === B.bedrock) continue;
        const [sky, blk] = this.world.lightAt(x, y, z);
        if (blk > 0 || sky * daylight > 7 * (15 / 15) * (daylight > 0.5 ? 0.5 : 1)) break;
        if (sky * daylight > 7) break;
        const roll = Math.random();
        const kind: MobKind = roll < 0.3 ? "zombie" : roll < 0.53 ? "skeleton" : roll < 0.76 ? "creeper" : roll < 0.96 ? "spider" : "enderman";
        if (kind === "enderman" && (this.world.get(x, y + 2, z) || this.mobs.some((m) => m.kind === "enderman"))) break;
        if (kind === "spider" && (this.world.get(x + 1, y, z) || this.world.get(x - 1, y, z))) break;
        this.addMob(kind, x + 0.5, y, z + 0.5, false);
        return;
      }
    }
  }

  /** 네더 · 엔드 몹 생성 (빛과 상관없이) */
  private spawnOtherDim(dim: Dim) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = 20 + Math.random() * 28;
      const x = Math.floor(this.pos.x + Math.cos(a) * r);
      const z = Math.floor(this.pos.z + Math.sin(a) * r);
      if (!this.world.chunkAt(x, z)) continue;
      const y0 = Math.floor(this.pos.y) + Math.floor((Math.random() - 0.3) * 30);
      for (let y = Math.min(H - 6, y0 + 10); y > Math.max(2, y0 - 20); y--) {
        if (this.world.get(x, y, z) || this.world.get(x, y + 1, z)) continue;
        const below = this.world.get(x, y - 1, z);
        if (!solidAt(below) || below === B.bedrock) continue;
        if (dim === "end") {
          if (this.world.get(x, y + 2, z) || this.mobs.filter((m) => m.kind === "enderman").length >= 8) break;
          this.addMob("enderman", x + 0.5, y, z + 0.5, false);
          return;
        }
        const fortress = BLOCKS[below]!.key.startsWith("nether_brick");
        const roll = Math.random();
        let kind: MobKind;
        if (fortress) kind = roll < 0.45 ? "blaze" : roll < 0.8 ? "skeleton" : "zombified_piglin";
        else if (roll < 0.12) {
          // 가스트는 넓은 빈 곳에만
          let open = true;
          for (let dy = 0; dy < 5 && open; dy++) for (const [dx, dz] of [[-2, -2], [2, 2], [2, -2], [-2, 2], [0, 0]] as const) if (this.world.get(x + dx, y + dy, z + dz)) open = false;
          if (!open) break;
          kind = "ghast";
        } else if (roll < 0.2) kind = "enderman";
        else kind = "zombified_piglin";
        if ((kind === "enderman" || kind === "ghast") && this.world.get(x, y + 2, z)) break;
        this.addMob(kind, x + 0.5, kind === "ghast" ? y + 1 : y, z + 0.5, false);
        if (kind === "zombified_piglin")
          for (let k = 0; k < 2; k++) if (!this.world.get(x + k + 1, y, z) && !this.world.get(x + k + 1, y + 1, z) && solidAt(this.world.get(x + k + 1, y - 1, z))) this.addMob(kind, x + k + 1.5, y, z + 0.5, false);
        return;
      }
    }
  }

  private explode(x: number, y: number, z: number, power: number) {
    sfx.explode(Math.max(0.15, 1 - this.pos.distanceTo(new THREE.Vector3(x, y, z)) / 40));
    const r = this.rules.mobGriefing && !this.regionAt(x, y, z, (g) => !g.build) ? power : -1;
    for (let dx = -r; dx <= r; dx++)
      for (let dy = -r; dy <= r; dy++)
        for (let dz = -r; dz <= r; dz++) {
          const d = Math.hypot(dx, dy, dz);
          if (d > r + 0.3 - Math.random() * 0.8) continue;
          const bx = Math.floor(x + dx);
          const by = Math.floor(y + dy);
          const bz = Math.floor(z + dz);
          const id = this.world.get(bx, by, bz);
          if (!id) continue;
          const def = BLOCKS[id]!;
          if (def.hardness < 0 || def.hardness >= 50 || def.liquid) continue;
          if (id === B.tnt) {
            this.world.set(bx, by, bz, 0);
            this.primeTnt(bx, by, bz, 0.5 + Math.random());
            continue;
          }
          if (Math.random() < 1 / power) for (const s of this.dropsOf(def, 0, null)) this.spawnDrop(s, bx + 0.5, by + 0.5, bz + 0.5);
          this.world.set(bx, by, bz, 0);
          this.afterChange(bx, by, bz);
        }
    const pd = this.pos.distanceTo(new THREE.Vector3(x, y, z));
    if (pd < power * 2) {
      const impact = 1 - pd / (power * 2);
      const dmg = Math.floor((impact * impact + impact) / 2 * 7 * power * 2 + 1);
      this.damage(dmg, "폭발했습니다", new THREE.Vector3(this.pos.x - x, 0, this.pos.z - z).normalize());
      this.vel.y += impact * 10;
    }
    for (const m of this.mobs) {
      const md = m.pos.distanceTo(new THREE.Vector3(x, y, z));
      if (md < power * 2 && m.deadT === 0) this.hurtMob(m, (1 - md / (power * 2)) * 20, new THREE.Vector3(m.pos.x - x, 0, m.pos.z - z).normalize());
    }
  }

  /* ───────────── 플레이어 ───────────── */

  private exhaust(n: number) {
    if (this.mode === "mine" || this.gameMode === "creative" || this.gameMode === "spectator" || this.difficulty === "peaceful") return;
    this.exhaustion += n;
    while (this.exhaustion >= 4) {
      this.exhaustion -= 4;
      if (this.sat > 0) this.sat = Math.max(0, this.sat - 1);
      else this.food = Math.max(0, this.food - 1);
    }
  }

  damage(amount: number, cause: string, dir?: THREE.Vector3) {
    if (this.dead || this.mode === "mine") return;
    const voidHit = cause.includes("세상 밖") || cause.includes("명령어");
    if (this.gameMode === "spectator" || (this.gameMode === "creative" && !voidHit)) return;
    if (this.invulnT > 0 && !cause.includes("명령어")) return;
    const fireCause = cause.includes("불") || cause.includes("용암") || cause.includes("화염");
    if (fireCause && (this.effects.has("fire_resistance") || !this.rules.fireDamage)) return;
    if (cause.includes("떨어") && !this.rules.fallDamage) return;
    if (cause.includes("익사") && !this.rules.drowningDamage) return;
    const res = this.effects.get("resistance");
    if (res && !voidHit) amount *= Math.max(0, 1 - 0.2 * (res.amp + 1));
    if (amount <= 0) return;
    // 방패: 앞에서 오는 공격은 막는다 (dir 은 맞은 쪽으로 밀리는 방향)
    if (this.blocking && dir && !cause.includes("떨어") && !cause.includes("익사") && !cause.includes("굶")) {
      const look = this.lookDir().setY(0).normalize();
      const flat = new THREE.Vector3(dir.x, 0, dir.z).normalize();
      if (look.dot(flat) < -0.2) {
        sfx.shield();
        if (this.damageHeld(Math.max(1, Math.floor(amount)), this.blockingOff)) this.events.message("방패가 부서졌어요");
        this.vel.x += flat.x * 2;
        this.vel.z += flat.z * 2;
        this.invulnT = 0.5;
        this.events.inv();
        return;
      }
    }
    const fall = cause.includes("떨어");
    const { def, tough } = this.inv.armorPoints();
    let real = fall || cause.includes("익사") || cause.includes("굶") ? amount : armorReduce(amount, def, tough);
    const epf = cause.includes("굶") ? 0 : this.inv.protection(fall);
    if (epf) real *= 1 - epf / 25;
    if (def > 0 && !fall) this.inv.damageArmor(amount);
    if (this.absorb > 0) {
      const soak = Math.min(this.absorb, real);
      this.absorb -= soak;
      real -= soak;
    }
    this.hp -= real;
    this.hurtT = 0.4;
    this.invulnT = 0.5;
    this.exhaust(0.1);
    sfx.hurt();
    const flat = dir ? Math.hypot(dir.x, dir.z) : 0;
    if (dir && flat > 1e-4) {
      this.vel.x = this.vel.x / 2 + (dir.x / flat) * KNOCK_H;
      this.vel.z = this.vel.z / 2 + (dir.z / flat) * KNOCK_H;
      if (this.onGround) {
        this.vel.y = Math.min(KNOCK_V, this.vel.y / 2 + KNOCK_V);
        this.onGround = false;
      }
      this.sprintLatch = false;
    }
    if (this.hp <= 0) this.die(cause);
    this.events.inv();
  }

  private die(cause: string) {
    this.hp = 0;
    this.dead = true;
    this.unlock();
    this.backPos = [this.pos.x, this.pos.y, this.pos.z, this.yaw];
    if (!this.rules.keepInventory) {
      for (const s of this.inv.clear()) this.spawnDrop(s, this.pos.x, this.pos.y + 1, this.pos.z, new THREE.Vector3((Math.random() - 0.5) * 6, 4, (Math.random() - 0.5) * 6));
      // 마인크래프트: 레벨×7 (최대 100) 만큼 구슬로 떨어지고 나머지는 사라진다
      this.spawnOrbs(Math.min(100, this.xpLevel * 7), this.pos.x, this.pos.y + 1, this.pos.z);
      this.setXp(0);
    }
    for (const [k, a] of [...this.effects]) if (Number.isFinite(a.t)) this.effects.delete(k);
    if (this.rules.showDeathMessages) {
      const line = `${this.myName} 님이 ${cause.replace(/습니다$/, "습니다")}`;
      if (this.multi?.send.social) this.multi.send.social({ t: "dead", m: line });
      else this.chat(line, "#ffffff");
    }
    this.regenFx = 0;
    this.absorb = 0;
    this.events.inv();
    this.events.death(cause);
    this.save();
  }

  respawn() {
    this.dead = false;
    this.hp = 20;
    this.food = 20;
    this.sat = 5;
    this.air = 300;
    this.burnT = 0;
    if (this.bedSpawn) {
      const bx = Math.floor(this.spawn.x);
      const by = Math.floor(this.spawn.y) - 1;
      const bz = Math.floor(this.spawn.z);
      if (this.world.chunkAt(bx, bz) && BLOCKS[this.world.get(bx, by, bz)]!.shape !== "bed") {
        this.bedSpawn = false;
        this.events.message("침대가 없거나 막혀 있습니다");
        if (!this.multi) {
          const s = this.gen?.findSpawn();
          if (s) this.spawn.set(s.x, s.y, s.z);
        }
      }
    }
    if (this.multi && !this.bedSpawn) {
      const s = this.gen!.randomSpawn(WILD_SPAWN_R);
      this.spawn.set(s.x, s.y, s.z);
      this.needSettle = true;
    }
    this.pos.copy(this.spawn);
    this.vel.set(0, 0, 0);
    this.riding = null;
    this.portalT = 0;
    for (let i = this.mobs.length - 1; i >= 0; i--) if (this.mobs[i]!.kind === "ender_dragon" || this.mobs[i]!.kind === "end_crystal") this.removeMob(i);
    this.clearBeams();
    this.fallStart = this.pos.y;
    this.invulnT = 3;
    if (this.nightVisionPref() && !this.effects.has("night_vision")) this.effects.set("night_vision", { t: Infinity, amp: 0 });
    this.events.inv();
    this.lock();
  }

  private stepSound(vol: number) {
    const x = Math.floor(this.pos.x);
    const z = Math.floor(this.pos.z);
    const at = this.world.get(x, Math.floor(this.pos.y + 0.01), z);
    const id = at === B.snow ? at : this.world.get(x, Math.floor(this.pos.y - 0.2), z);
    if (!id || BLOCKS[id]!.liquid) return;
    sfx.block(soundOf(BLOCKS[id]!), "step", vol);
  }

  /** 블록과 그 이웃 중 가장 밝은 빛 (방금 부순 칸은 아직 빛 계산 전이라) */
  private lightBright(x: number, y: number, z: number) {
    let s = 0;
    let b = 0;
    for (const [dx, dy, dz] of NEIGHBORS7) {
      const [ls, lb] = this.world.lightAt(x + dx, y + dy, z + dz);
      s = Math.max(s, ls);
      b = Math.max(b, lb);
    }
    return brightness(Math.max((s / 15) * this.daylight(), b / 15), this.mats.uniforms.uMinLight.value);
  }

  /** 거리에 따른 소리 크기 (16칸 밖은 안 들림) */
  private volAt(p: THREE.Vector3) {
    return Math.max(0, 1 - p.distanceTo(this.pos) / 16);
  }

  private syncParticleScale() {
    const v = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.particles.setViewport(v.y, this.camera.fov);
  }

  /** 인벤토리 미리보기용 현재 스킨 이미지 */
  skinImage(): CanvasImageSource | null {
    return (this.skin.image as CanvasImageSource | undefined) ?? null;
  }

  private collides(x: number, y: number, z: number, h: number) {
    return this.overlap(x - HALF, y, z - HALF, x + HALF, y + h, z + HALF) !== null;
  }

  /**
   * 상자 [x0,x1]×[y0,y1]×[z0,z1] 와 겹치는 단단한 블록 모양들의 가장 높은 윗면 · 가장 낮은 아랫면.
   * 꽉 찬 블록은 칸 전체, 반 블록 · 계단 · 울타리(1.5칸) · 닫힌 문 등은 실제 상자로 본다.
   */
  private overlap(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): { top: number; bottom: number } | null {
    const e = 1e-4;
    const ax0 = x0 + e;
    const ax1 = x1 - e;
    const ay0 = y0 + e;
    const ay1 = y1 - e;
    const az0 = z0 + e;
    const az1 = z1 - e;
    let top = -Infinity;
    let bottom = Infinity;
    const cy0 = Math.floor(ay0);
    for (let bx = Math.floor(ax0); bx <= Math.floor(ax1); bx++)
      for (let by = cy0 - 1; by <= Math.floor(ay1); by++)
        for (let bz = Math.floor(az0); bz <= Math.floor(az1); bz++) {
          const id = this.world.get(bx, by, bz);
          if (!id) continue;
          if (solidAt(id)) {
            if (by < cy0) continue;
            top = Math.max(top, by + 1);
            bottom = Math.min(bottom, by);
            continue;
          }
          const def = BLOCKS[id]!;
          if (!COLLIDE_SHAPES.has(def.shape)) continue;
          const list = shapeBoxes(def, this.world.getMeta(bx, by, bz), (dx, dz) => this.world.get(bx + dx, by, bz + dz), true);
          if (!list) continue;
          for (const b of list) {
            const bx0 = bx + b[0] / 16;
            const by0 = by + b[1] / 16;
            const bz0 = bz + b[2] / 16;
            const bx1 = bx + b[3] / 16;
            const by1 = by + b[4] / 16;
            const bz1 = bz + b[5] / 16;
            if (bx1 <= ax0 || bx0 >= ax1 || by1 <= ay0 || by0 >= ay1 || bz1 <= az0 || bz0 >= az1) continue;
            top = Math.max(top, by1);
            bottom = Math.min(bottom, by0);
          }
        }
    return top === -Infinity ? null : { top, bottom };
  }

  /** 반 블록 · 계단을 걸어서 오른다 (마인크래프트 0.6칸) */
  private tryStep(nx: number, nz: number, h: number) {
    if (!this.onGround) return false;
    const o = this.overlap(nx - HALF, this.pos.y, nz - HALF, nx + HALF, this.pos.y + h, nz + HALF);
    if (!o) return false;
    const rise = o.top - this.pos.y;
    if (rise <= 0 || rise > 0.6) return false;
    if (this.collides(nx, o.top, nz, h)) return false;
    this.pos.y = o.top;
    return true;
  }

  private stepPlayer(dt: number) {
    if (this.dead) return;
    const can = this.inputOn;
    const key = (k: string) => can && this.keys.has(k);
    const mm = can ? this.mobileMove : { x: 0, y: 0 };
    const fwd = (key("KeyW") || key("ArrowUp") ? 1 : 0) - (key("KeyS") || key("ArrowDown") ? 1 : 0) - mm.y;
    const side = (key("KeyD") || key("ArrowRight") ? 1 : 0) - (key("KeyA") || key("ArrowLeft") ? 1 : 0) + mm.x;
    const len = Math.hypot(fwd, side);
    const ctrl = key("ControlLeft") || key("ControlRight");
    this.sneaking = key("ShiftLeft") || key("ShiftRight");
    if (this.sneaking || fwd <= 0.1) this.sprintLatch = ctrl && !this.sneaking;
    const canSprint = this.food > 6 || this.mode === "mine";
    this.sprinting = canSprint && !this.sneaking && fwd > 0.1 && (this.sprintLatch || ctrl || (this.touch && len > 0.95 && mm.y < -0.9));
    this.sneakT += ((this.sneaking ? 1 : 0) - this.sneakT) * Math.min(1, dt * 14);
    if (this.riding) {
      this.sprinting = false;
      return;
    }
    if (this.gameMode === "spectator" || (this.flying && this.gameMode === "creative")) {
      this.stepFlying(dt, fwd, side, len, key("Space") || (can && this.mobileJump));
      return;
    }

    const feetId = this.world.get(Math.floor(this.pos.x), Math.floor(this.pos.y + 0.1), Math.floor(this.pos.z));
    const bodyId = this.world.get(Math.floor(this.pos.x), Math.floor(this.pos.y + 0.9), Math.floor(this.pos.z));
    const eye = this.eyePos();
    const headId = this.world.get(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z));
    const wasWater = this.inWater;
    this.inWater = BLOCKS[feetId]!.liquid === "water" || BLOCKS[bodyId]!.liquid === "water";
    if (!wasWater && this.inWater && this.vel.y < -3) sfx.splash(Math.min(1, -this.vel.y / 12));
    this.inLava = BLOCKS[feetId]!.liquid === "lava" || BLOCKS[bodyId]!.liquid === "lava";
    this.headInWater = BLOCKS[headId]!.liquid === "water";

    let speed = this.sneaking ? SNEAK : this.sprinting ? SPRINT : WALK;
    const spd = this.effects.get("speed");
    if (spd) speed *= 1 + 0.2 * (spd.amp + 1);
    const slow = this.effects.get("slowness");
    if (slow) speed *= Math.max(0, 1 - 0.15 * (slow.amp + 1));
    if (this.inWater && this.effects.has("dolphins_grace")) speed *= 2.2;
    if (this.inWater) speed *= 0.5;
    if (this.inLava) speed *= 0.35;
    if (this.eatT > 0 || this.bowT > 0) speed *= 0.3;
    if (this.blocking) speed *= SHIELD_SLOW;
    const webbed = BLOCKS[feetId]!.slow ?? BLOCKS[bodyId]!.slow;
    if (webbed) speed *= webbed;
    if (this.onGround && this.world.get(Math.floor(this.pos.x), Math.floor(this.pos.y - 0.2), Math.floor(this.pos.z)) === B.soulSand) speed *= 0.4;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let wx = 0;
    let wz = 0;
    if (len > 0.05) {
      const f = fwd / Math.max(1, len);
      const s = side / Math.max(1, len);
      wx = (-sin * f + cos * s) * speed;
      wz = (-cos * f - sin * s) * speed;
    }
    const accel = this.onGround ? 16 : this.inWater ? 6 : 3.2;
    this.vel.x += (wx - this.vel.x) * Math.min(1, accel * dt);
    this.vel.z += (wz - this.vel.z) * Math.min(1, accel * dt);
    const jump = key("Space") || (can && this.mobileJump);
    if (this.inWater || this.inLava) {
      if (jump) this.vel.y = Math.min(this.vel.y + 22 * dt, this.inLava ? 1.6 : 2.6);
      else if (this.sneaking) this.vel.y = Math.max(this.vel.y - 18 * dt, -3);
      else this.vel.y = Math.max(this.vel.y - 9 * dt, -1.8);
      this.fallStart = this.pos.y;
    } else {
      if (jump && this.onGround) {
        const jb = this.effects.get("jump_boost");
        this.vel.y = JUMP_V + (jb ? 2 * (jb.amp + 1) : 0);
        this.onGround = false;
        this.exhaust(this.sprinting ? 0.2 : 0.05);
        if (this.sprinting) {
          this.vel.x += -sin * 2;
          this.vel.z += -cos * 2;
        }
      }
      this.vel.y -= GRAVITY * dt;
      this.vel.y *= Math.pow(0.98, dt * 20);
      const lev = this.effects.get("levitation");
      if (lev) {
        this.vel.y += ((lev.amp + 1) * 0.9 - this.vel.y) * Math.min(1, dt * 4);
        this.fallStart = this.pos.y;
      } else if (this.effects.has("slow_falling") && this.vel.y < -1.2) {
        this.vel.y = -1.2;
        this.fallStart = this.pos.y;
      }
    }
    this.vel.y = Math.max(-78, this.vel.y);
    if (webbed) {
      // 거미줄: 떨어지는 속도도 확 줄고 낙하 피해가 없다
      this.vel.y = Math.max(-0.9, Math.min(this.vel.y, 0.9));
      this.fallStart = this.pos.y;
    }
    // 사다리: 앞으로 밀거나 점프하면 오르고, 웅크리면 멈춘다 (마인크래프트 초당 약 2.35칸)
    if ((feetId === B.ladder || bodyId === B.ladder) && !this.inWater) {
      this.fallStart = this.pos.y;
      this.vel.y = Math.max(this.vel.y, -2.35);
      if (this.sneaking && this.vel.y < 0) this.vel.y = 0;
      if (jump || this.hitWall) this.vel.y = 2.35;
    }

    const h = this.sneaking ? 1.5 : 1.8;
    const guard = this.sneaking && this.onGround;
    const supported = (x: number, z: number) => this.collides(x, this.pos.y - 0.12, z, h);
    this.hitWall = false;
    const nx = this.pos.x + this.vel.x * dt;
    let wallX = this.collides(nx, this.pos.y, this.pos.z, h);
    if (wallX && this.tryStep(nx, this.pos.z, h)) wallX = false;
    if (!wallX && (!guard || supported(nx, this.pos.z))) this.pos.x = nx;
    else {
      if (wallX && Math.abs(this.vel.x) > 0.05) this.hitWall = true;
      this.vel.x = 0;
      if (!guard) this.sprintLatch = false;
    }
    const nz = this.pos.z + this.vel.z * dt;
    let wallZ = this.collides(this.pos.x, this.pos.y, nz, h);
    if (wallZ && this.tryStep(this.pos.x, nz, h)) wallZ = false;
    if (!wallZ && (!guard || supported(this.pos.x, nz))) this.pos.z = nz;
    else {
      if (wallZ && Math.abs(this.vel.z) > 0.05) this.hitWall = true;
      this.vel.z = 0;
      if (!guard) this.sprintLatch = false;
    }
    const ny = this.pos.y + this.vel.y * dt;
    const wasGround = this.onGround;
    if (!this.collides(this.pos.x, ny, this.pos.z, h)) {
      this.pos.y = ny;
      // 프레임당 중력 이동이 충돌 오차(1e-4)보다 작으면 바닥 판정이 깜빡여 웅크리기 가드가 풀린다
      this.onGround = wasGround && this.vel.y <= 0 && this.collides(this.pos.x, ny - 0.002, this.pos.z, h);
      if (wasGround) this.fallStart = this.pos.y;
      this.fallStart = Math.max(this.fallStart, this.pos.y);
    } else {
      if (this.vel.y < 0) {
        const o = this.overlap(this.pos.x - HALF, ny, this.pos.z - HALF, this.pos.x + HALF, ny + h, this.pos.z + HALF);
        const landed = o && o.top <= this.pos.y + 0.01 ? o.top : Math.floor(ny) + 1;
        if (!this.collides(this.pos.x, landed, this.pos.z, h)) this.pos.y = landed;
        if (!wasGround) {
          const fall = this.fallStart - this.pos.y;
          if (fall > 1 && !this.inWater) this.stepSound(Math.min(1.4, 0.6 + fall * 0.15));
          const jbf = this.effects.get("jump_boost");
          const safe = 3 + (jbf ? jbf.amp + 1 : 0);
          if (fall > safe && !this.inWater && this.mode === "wild") this.damage(Math.ceil(fall - safe), "높은 곳에서 떨어졌습니다");
          if (fall > 0.6 && this.world.get(Math.floor(this.pos.x), Math.floor(this.pos.y - 0.5), Math.floor(this.pos.z)) === B.farmland && Math.random() < 0.5)
            this.world.set(Math.floor(this.pos.x), Math.floor(this.pos.y - 0.5), Math.floor(this.pos.z), B.dirt);
        }
        this.onGround = true;
        this.fallStart = this.pos.y;
      } else if (this.vel.y > 0) {
        const o = this.overlap(this.pos.x - HALF, ny, this.pos.z - HALF, this.pos.x + HALF, ny + h, this.pos.z + HALF);
        const ceil = (o && o.bottom >= this.pos.y + h - 0.01 ? o.bottom : Math.floor(ny + h)) - h - 0.001;
        if (!this.collides(this.pos.x, ceil, this.pos.z, h)) this.pos.y = ceil;
      }
      this.vel.y = 0;
    }

    this.checkPlate();

    const moved = Math.hypot(this.vel.x, this.vel.z) * dt;
    // 마인크래프트: 약 1.67칸마다 발소리, 웅크리면 조용히
    if (this.onGround && !this.sneaking && !this.inWater) {
      this.stepDist += moved;
      if (this.stepDist > 1.67) {
        this.stepDist = 0;
        this.stepSound(1);
      }
    }
    if (this.sprinting && this.onGround) this.exhaust(0.1 * moved);
    if (this.inWater) this.exhaust(0.01 * moved);

    /* 환경 피해 */
    if (this.mode !== "wild") return;
    if (this.headInWater && !this.effects.has("water_breathing") && !this.effects.has("conduit_power") && this.gameMode !== "creative") {
      this.air -= (dt * 20) / (1 + enchLevel(this.inv.armor[0], "respiration"));
      if (this.air <= -20) {
        this.air = 0;
        this.damage(2, "익사했습니다");
      }
    } else this.air = Math.min(300, this.air + dt * 100);
    if (this.inLava) {
      this.burnT = 8;
      this.lavaT -= dt;
      if (this.lavaT <= 0) {
        this.lavaT = 0.5;
        this.damage(4, "용암에서 수영하려고 했습니다");
      }
    }
    if (this.inWater) this.burnT = 0;
    if (this.burnT > 0) {
      const before = Math.floor(this.burnT);
      this.burnT -= dt;
      if (Math.floor(this.burnT) !== before && !this.inLava) this.damage(1, "불에 타 죽었습니다");
    }
    this.cactusT -= dt;
    if (this.cactusT <= 0) {
      for (const [dx, dz] of [
        [0.35, 0],
        [-0.35, 0],
        [0, 0.35],
        [0, -0.35],
      ] as const) {
        if (this.world.get(Math.floor(this.pos.x + dx), Math.floor(this.pos.y + 0.5), Math.floor(this.pos.z + dz)) === B.cactus) {
          this.damage(1, "선인장에 찔려 죽었습니다");
          this.cactusT = 0.5;
          break;
        }
      }
    }
    if (this.pos.y < -64) this.damage(4, "세상 밖으로 떨어졌습니다");

    /* 배고픔 · 회복 */
    this.regenT += dt;
    if (!this.rules.naturalRegeneration && this.difficulty !== "peaceful") {
      /* 자연 회복 꺼짐 */
    } else if (this.difficulty === "peaceful" && this.hp < 20) {
      if (this.regenT >= 2) {
        this.regenT = 0;
        this.hp = Math.min(20, this.hp + 1);
        this.food = Math.min(20, this.food + 1);
        this.events.inv();
      }
    } else if (this.food >= 20 && this.sat > 0 && this.hp < 20) {
      if (this.regenT >= 0.5) {
        this.regenT = 0;
        this.hp = Math.min(20, this.hp + 1);
        this.exhaust(6);
        this.events.inv();
      }
    } else if (this.food >= 18 && this.hp < 20) {
      if (this.regenT >= 4) {
        this.regenT = 0;
        this.hp = Math.min(20, this.hp + 1);
        this.exhaust(6);
        this.events.inv();
      }
    } else if (this.food <= 0) {
      this.starveT += dt;
      if (this.starveT >= 4) {
        this.starveT = 0;
        if (this.hp > 1) this.damage(1, "굶어 죽었습니다");
      }
    } else this.regenT = Math.min(this.regenT, 4);
  }

  /* ───────────── 물 · 용암 ───────────── */

  private scheduleLiquid(x: number, y: number, z: number) {
    const id = this.world.get(x, y, z);
    const def = BLOCKS[id]!;
    if (!def.liquid && id !== 0 && !def.replaceable) return;
    const k = `${x},${y},${z}`;
    if (this.liquidQueue.has(k)) return;
    const near = def.liquid ?? this.liquidNear(x, y, z);
    if (!near) return;
    this.liquidQueue.set(k, performance.now() + (near === "lava" ? 1500 : 250));
  }

  private liquidNear(x: number, y: number, z: number): "water" | "lava" | undefined {
    for (const [dx, dy, dz] of [
      [0, 1, 0],
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
    ] as const) {
      const l = BLOCKS[this.world.get(x + dx, y + dy, z + dz)]!.liquid;
      if (l) return l;
    }
    return undefined;
  }

  private updateLiquids() {
    const now = performance.now();
    let n = 0;
    for (const [k, at] of this.liquidQueue) {
      if (at > now) continue;
      this.liquidQueue.delete(k);
      const [x, y, z] = k.split(",").map(Number) as [number, number, number];
      this.flow(x, y, z);
      if (++n > 120) break;
    }
  }

  private flow(x: number, y: number, z: number) {
    const id = this.world.get(x, y, z);
    const def = BLOCKS[id]!;
    const H4: [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    if (!def.liquid) {
      /* 빈 칸: 옆이나 위에서 흘러 들어오는지 */
      let best: { kind: "water" | "lava"; level: number } | null = null;
      const up = this.world.get(x, y + 1, z);
      if (BLOCKS[up]!.liquid) best = { kind: BLOCKS[up]!.liquid!, level: 1 };
      let sources = 0;
      for (const [dx, dz] of H4) {
        const nid = this.world.get(x + dx, y, z + dz);
        const nd = BLOCKS[nid]!;
        if (!nd.liquid) continue;
        const nl = this.world.getMeta(x + dx, y, z + dz) & 7;
        if (nl === 0 && nd.liquid === "water") sources++;
        const below = this.world.get(x + dx, y - 1, z + dz);
        const canSpread = nl === 0 || solidAt(below) || (BLOCKS[below]!.liquid !== undefined && BLOCKS[below]!.liquid === nd.liquid && (this.world.getMeta(x + dx, y - 1, z + dz) & 7) === 0);
        if (!canSpread) continue;
        const max = nd.liquid === "water" ? 7 : 3;
        if (nl + 1 > max) continue;
        if (!best || nl + 1 < best.level) best = { kind: nd.liquid, level: nl + 1 };
      }
      if (sources >= 2 && (solidAt(this.world.get(x, y - 1, z)) || this.world.get(x, y - 1, z) === B.water)) best = { kind: "water", level: 0 };
      if (!best) return;
      if (id) this.breakBlock(x, y, z, false);
      this.world.set(x, y, z, best.kind === "water" ? B.water : B.lava, best.level);
      this.react(x, y, z);
      this.scheduleAround(x, y, z);
      return;
    }
    const level = this.world.getMeta(x, y, z) & 7;
    if (this.react(x, y, z)) return;
    if (level > 0) {
      /* 흐르는 물: 근원이 사라졌으면 줄어든다 */
      let want = 99;
      const up = this.world.get(x, y + 1, z);
      if (BLOCKS[up]!.liquid === def.liquid) want = 1;
      for (const [dx, dz] of H4) {
        const nid = this.world.get(x + dx, y, z + dz);
        if (BLOCKS[nid]!.liquid !== def.liquid) continue;
        const nl = this.world.getMeta(x + dx, y, z + dz) & 7;
        const below = this.world.get(x + dx, y - 1, z + dz);
        if (nl !== 0 && !solidAt(below) && BLOCKS[below]!.liquid !== def.liquid) continue;
        want = Math.min(want, nl + 1);
      }
      const max = def.liquid === "water" ? 7 : 3;
      if (want > max) {
        this.world.set(x, y, z, 0, 0);
        this.scheduleAround(x, y, z);
        return;
      }
      if (want !== level) {
        this.world.set(x, y, z, id, want);
        this.scheduleAround(x, y, z);
      }
    }
    const below = this.world.get(x, y - 1, z);
    if (!solidAt(below) && (BLOCKS[below]!.replaceable || !below) && BLOCKS[below]!.liquid !== def.liquid) this.scheduleLiquid(x, y - 1, z);
    for (const [dx, dz] of H4) this.scheduleLiquid(x + dx, y, z + dz);
  }

  /** 물 + 용암 → 흑요석 / 조약돌 */
  private react(x: number, y: number, z: number) {
    const id = this.world.get(x, y, z);
    if (id !== B.lava) return false;
    for (const [dx, dy, dz] of [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
      [0, 1, 0],
    ] as const) {
      if (this.world.get(x + dx, y + dy, z + dz) === B.water) {
        const src = (this.world.getMeta(x, y, z) & 7) === 0;
        this.world.set(x, y, z, src ? B.obsidian : B.cobble, 0);
        return true;
      }
    }
    return false;
  }

  private scheduleAround(x: number, y: number, z: number) {
    for (const [dx, dy, dz] of [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 0, 1],
      [0, 0, -1],
      [0, -1, 0],
      [0, 1, 0],
    ] as const)
      this.scheduleLiquid(x + dx, y + dy, z + dz);
  }

  /* ───────────── 무작위 틱 · 화로 ───────────── */

  private randomTicks() {
    if (this.mode !== "wild") return;
    const pcx = Math.floor(this.pos.x / CS);
    const pcz = Math.floor(this.pos.z / CS);
    for (let dz = -3; dz <= 3; dz++)
      for (let dx = -3; dx <= 3; dx++) {
        const c = this.world.chunks.get(ckey(pcx + dx, pcz + dz));
        if (!c) continue;
        for (let k = 0; k < 10; k++) {
          const lx = Math.floor(Math.random() * CS);
          const lz = Math.floor(Math.random() * CS);
          const y = Math.floor(Math.random() * (H - 1)) + 1;
          const id = c.blocks[idx(lx, y, lz)]!;
          if (!id) continue;
          const x = c.cx * CS + lx;
          const z = c.cz * CS + lz;
          const def = BLOCKS[id]!;
          const [sky, blk] = this.world.lightAt(x, y + 1, z);
          const light = Math.max(sky, blk);
          if (id === B.netherWart) {
            const age = c.meta[idx(lx, y, lz)]! & 3;
            if (age < 3 && Math.random() < 0.25) this.world.set(x, y, z, id, age + 1);
          } else if (id === B.wheat) {
            const age = c.meta[idx(lx, y, lz)]! & 7;
            if (age < 7 && light >= 9) this.world.set(x, y, z, id, age + 1);
          } else if (def.sapling) {
            if (light >= 9 && Math.random() < 0.15) this.growTree(x, y, z, def.sapling);
          } else if (id === B.dirt) {
            if (light >= 9 && !isOpaque(this.world.get(x, y + 1, z))) {
              for (let t = 0; t < 4; t++) {
                const gx = x + Math.floor(Math.random() * 3) - 1;
                const gy = y + Math.floor(Math.random() * 5) - 3;
                const gz = z + Math.floor(Math.random() * 3) - 1;
                if (this.world.get(gx, gy, gz) === B.grass) {
                  this.world.set(x, y, z, B.grass);
                  break;
                }
              }
            }
          } else if (id === B.grass && isOpaque(this.world.get(x, y + 1, z))) {
            this.world.set(x, y, z, B.dirt);
          } else if ((id === B.sugarCane || id === B.cactus) && !this.world.get(x, y + 1, z) && Math.random() < 0.3) {
            let hgt = 1;
            while (this.world.get(x, y - hgt, z) === id) hgt++;
            if (hgt < 3) this.world.set(x, y + 1, z, id);
          } else if (isLeaf(id) && !(c.meta[idx(lx, y, lz)]! & 1)) {
            if (!this.logNear(x, y, z)) {
              this.breakBlock(x, y, z, false);
            }
          }
        }
      }
  }

  private logNear(x: number, y: number, z: number) {
    for (let dy = -4; dy <= 4; dy++)
      for (let dz = -4; dz <= 4; dz++)
        for (let dx = -4; dx <= 4; dx++) {
          if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 6) continue;
          if (BLOCKS[this.world.get(x + dx, y + dy, z + dz)]!.key.endsWith("_log")) return true;
        }
    return false;
  }

  private tickFurnaces(dt: number) {
    for (const [key, f] of this.furnaces) {
      const [x, y, z] = key.split(",").map(Number) as [number, number, number];
      if (!this.world.chunkAt(x, z)) continue;
      const fk = BLOCKS[this.world.get(x, y, z)]!.key;
      let result = f.input ? SMELTING[f.input.id] : undefined;
      // 용광로는 광석 · 갑옷만, 훈연기는 음식만 (대신 두 배 빠르다)
      const blast = fk === "blast_furnace";
      const smoker = fk === "smoker";
      if (result && blast && !/(_ore$|^raw_|_ingot$|^ancient)/.test(f.input!.id) && !/_ingot$|_nugget$/.test(result)) result = undefined;
      if (result && smoker && !item(result)?.food) result = undefined;
      const cookTime = blast || smoker ? SMELT_SECONDS / 2 : SMELT_SECONDS;
      const canSmelt = Boolean(result && (!f.output || (f.output.id === result && f.output.count < maxStack(result))));
      if (f.burn <= 0 && canSmelt && f.fuel) {
        const fuel = item(f.fuel.id)?.fuel ?? 0;
        if (fuel > 0) {
          f.burn = f.burnMax = fuel;
          if (f.fuel.id === "lava_bucket") f.fuel = { id: "bucket", count: 1 };
          else {
            f.fuel.count--;
            if (f.fuel.count <= 0) f.fuel = null;
          }
        }
      }
      const was = this.world.get(x, y, z);
      if (f.burn > 0) {
        f.burn -= dt;
        if (canSmelt) {
          f.cook += dt;
          if (f.cook >= cookTime) {
            f.cook = 0;
            f.output = f.output ? { ...f.output, count: f.output.count + 1 } : { id: result!, count: 1 };
            f.input!.count--;
            if (f.input!.count <= 0) f.input = null;
          }
        } else f.cook = 0;
      } else f.cook = Math.max(0, f.cook - dt * 2);
      const lit = f.burn > 0;
      if (lit && was === B.furnace) this.world.set(x, y, z, B.litFurnace, this.world.getMeta(x, y, z));
      if (!lit && was === B.litFurnace) this.world.set(x, y, z, B.furnace, this.world.getMeta(x, y, z));
    }
  }

  /* ───────────── 레드스톤 ───────────── */

  /** 받는 쪽 블록 동작: 조명 · 문 · TNT · 소리 블록 · 전동 레일 · 피스톤 */
  private actuate(x: number, y: number, z: number, on: boolean) {
    const id = this.world.get(x, y, z);
    const def = BLOCKS[id]!;
    const meta = this.world.getMeta(x, y, z);
    const at = new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5);
    if (id === B.lamp && on) this.world.set(x, y, z, B.litLamp, 0);
    else if (id === B.litLamp && !on) this.world.set(x, y, z, B.lamp, 0);
    else if (def.shape === "door" || def.shape === "trapdoor" || def.shape === "gate") {
      if (!!(meta & 4) === on) return;
      this.world.set(x, y, z, id, meta ^ 4);
      const p = this.partnerOf(x, y, z, def, meta);
      if (p && this.world.get(p[0], p[1], p[2]) === id) this.world.set(p[0], p[1], p[2], id, this.world.getMeta(p[0], p[1], p[2]) ^ 4);
      sfx.door(on, this.volAt(at));
    } else if (id === B.tnt && on) {
      this.world.set(x, y, z, 0);
      this.primeTnt(x, y, z, 4);
    } else if (id === B.noteBlock && on) {
      sfx.note(this.noteMeta.get(`${x},${y},${z}`) ?? 0);
      this.particles.burst(id, x, y + 0.6, z, 1);
    } else if (id === B.poweredRail) {
      const want = on ? meta | 16 : meta & ~16;
      if (want !== meta) this.world.set(x, y, z, id, want);
    } else if (id === B.piston || id === B.sticky) this.pistonMove(x, y, z, on);
  }

  /** 피스톤이 밀 수 없는 블록 */
  private immovable(id: number, meta: number) {
    const def = BLOCKS[id]!;
    if (def.hardness < 0 || id === B.obsidian || id === B.pistonHead || def.gui || id === B.spawner) return true;
    if ((id === B.piston || id === B.sticky) && meta & 8) return true;
    return false;
  }

  private pistonMove(x: number, y: number, z: number, on: boolean) {
    const id = this.world.get(x, y, z);
    const meta = this.world.getMeta(x, y, z);
    const [dx, dy, dz] = DIR6[meta & 7]!;
    const ext = !!(meta & 8);
    const vol = this.volAt(new THREE.Vector3(x + 0.5, y + 0.5, z + 0.5));
    if (on && !ext) {
      const line: [number, number, number, number, number][] = [];
      let cx = x + dx;
      let cy = y + dy;
      let cz = z + dz;
      for (;;) {
        if (cy < 1 || cy >= H - 1) return;
        const bid = this.world.get(cx, cy, cz);
        const bd = BLOCKS[bid]!;
        if (!bid || bd.liquid || bd.replaceable) break;
        if (this.immovable(bid, this.world.getMeta(cx, cy, cz))) return;
        if (bd.needsSupport || !bd.solid || bd.shape === "door" || bd.shape === "bed") {
          this.breakBlock(cx, cy, cz, false);
          break;
        }
        if (line.length >= 12) return;
        line.push([cx, cy, cz, bid, this.world.getMeta(cx, cy, cz)]);
        cx += dx;
        cy += dy;
        cz += dz;
      }
      const end = this.world.get(cx, cy, cz);
      if (end && !BLOCKS[end]!.liquid) this.breakBlock(cx, cy, cz, false);
      for (let i = line.length - 1; i >= 0; i--) {
        const [lx, ly, lz, bid, bm] = line[i]!;
        this.world.set(lx + dx, ly + dy, lz + dz, bid, bm);
      }
      this.world.set(x + dx, y + dy, z + dz, B.pistonHead, (meta & 7) | (id === B.sticky ? 8 : 0));
      this.world.set(x, y, z, id, meta | 8);
      /* 밀린 칸에 있던 플레이어 · 몹도 함께 민다 */
      const moved = new Set(line.map(([a, b, c]) => `${a + dx},${b + dy},${c + dz}`));
      moved.add(`${x + dx},${y + dy},${z + dz}`);
      const cellOf = (p: THREE.Vector3, h: number) => [`${Math.floor(p.x)},${Math.floor(p.y + 0.1)},${Math.floor(p.z)}`, `${Math.floor(p.x)},${Math.floor(p.y + h * 0.6)},${Math.floor(p.z)}`];
      if (cellOf(this.pos, 1.8).some((k) => moved.has(k))) this.pos.add(new THREE.Vector3(dx, dy, dz));
      for (const m of this.mobs) if (cellOf(m.pos, m.spec.h).some((k) => moved.has(k))) m.pos.add(new THREE.Vector3(dx, dy, dz));
      for (const [lx, ly, lz] of line) this.afterChange(lx + dx, ly + dy, lz + dz);
      this.afterChange(cx, cy, cz);
      sfx.piston(true, vol);
    } else if (!on && ext) {
      const hx = x + dx;
      const hy = y + dy;
      const hz = z + dz;
      if (this.world.get(hx, hy, hz) === B.pistonHead) this.world.set(hx, hy, hz, 0);
      this.world.set(x, y, z, id, meta & ~8);
      if (id === B.sticky) {
        const fx = hx + dx;
        const fy = hy + dy;
        const fz = hz + dz;
        const bid = this.world.get(fx, fy, fz);
        const bd = BLOCKS[bid]!;
        if (bid && !bd.liquid && !bd.replaceable && bd.solid && !bd.needsSupport && bd.shape !== "door" && bd.shape !== "bed" && !this.immovable(bid, this.world.getMeta(fx, fy, fz))) {
          const bm = this.world.getMeta(fx, fy, fz);
          this.world.set(fx, fy, fz, 0);
          this.world.set(hx, hy, hz, bid, bm);
          this.afterChange(fx, fy, fz);
        }
      }
      this.afterChange(hx, hy, hz);
      sfx.piston(false, vol);
    }
  }

  /** 레버 · 버튼 · 레드스톤 횃불 · 중계기가 붙은 블록 */
  private attachedTo(x: number, y: number, z: number): [number, number, number] | null {
    const id = this.world.get(x, y, z);
    const meta = this.world.getMeta(x, y, z);
    if (id === B.lever || id === B.button) {
      const a = meta & 7;
      if (a === 4) return [x, y - 1, z];
      if (a === 5) return [x, y + 1, z];
      const [fx, fz] = FRONT[a & 3]!;
      return [x - fx, y, z - fz];
    }
    return null;
  }

  /** 레일 모양 자동 맞춤: 이웃 레일과 이어지게 (평지 · 경사 · 굽은 길) */
  private railAt(x: number, y: number, z: number) {
    const id = this.world.get(x, y, z);
    return id === B.rail || id === B.poweredRail;
  }
  private railLinks(x: number, y: number, z: number) {
    const out: { d: [number, number]; up: boolean }[] = [];
    for (const d of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as [number, number][]) {
      if (this.railAt(x + d[0], y, z + d[1]) || this.railAt(x + d[0], y - 1, z + d[1])) out.push({ d, up: false });
      else if (this.railAt(x + d[0], y + 1, z + d[1])) out.push({ d, up: true });
    }
    return out;
  }
  private shapeRail(x: number, y: number, z: number, fallback: number) {
    const id = this.world.get(x, y, z);
    const curve = id === B.rail;
    const links = this.railLinks(x, y, z);
    let shape = fallback;
    let a: (typeof links)[number] | undefined = links[0];
    let b: (typeof links)[number] | undefined = links[1];
    if (links.length >= 2) {
      // 마주 보는 짝이 있으면 곧은 길을 고른다
      const opp = links.find((l) => links.some((m) => m.d[0] === -l.d[0] && m.d[1] === -l.d[1]));
      if (opp) {
        a = opp;
        b = links.find((m) => m.d[0] === -opp.d[0] && m.d[1] === -opp.d[1]);
      }
    }
    if (a && b && a.d[0] !== -b.d[0] && curve) {
      const px = a.d[0] || b.d[0];
      const pz = a.d[1] || b.d[1];
      shape = px === 1 ? (pz === 1 ? 6 : 7) : pz === -1 ? 8 : 9;
    } else if (a) {
      const up = a.up ? a : b?.up ? b : null;
      if (up) shape = up.d[0] === 1 ? 2 : up.d[0] === -1 ? 3 : up.d[1] === -1 ? 4 : 5;
      else shape = a.d[0] !== 0 ? 1 : 0;
    }
    const meta = this.world.getMeta(x, y, z);
    if ((meta & 15) !== shape) this.world.set(x, y, z, id, (meta & 16) | shape);
  }
  private railExits(shape: number): [number, number][] {
    switch (shape) {
      case 1:
      case 2:
      case 3:
        return [
          [1, 0],
          [-1, 0],
        ];
      case 6:
        return [
          [1, 0],
          [0, 1],
        ];
      case 7:
        return [
          [1, 0],
          [0, -1],
        ];
      case 8:
        return [
          [-1, 0],
          [0, -1],
        ];
      case 9:
        return [
          [-1, 0],
          [0, 1],
        ];
      default:
        return [
          [0, 1],
          [0, -1],
        ];
    }
  }

  /* ───────────── 차원 ───────────── */

  private dim(): Dim {
    return this.mode === "wild" ? dimOf(this.pos.x) : "overworld";
  }

  /** 흑요석 틀 안에서 불을 붙이면 네더 차원문이 열린다 */
  private lightPortal(x: number, y: number, z: number) {
    for (const ax of [0, 1]) {
      const ux = ax === 0 ? 1 : 0;
      const uz = ax === 0 ? 0 : 1;
      const air = (a: number, b: number, c: number) => {
        const id = this.world.get(a, b, c);
        return !id || BLOCKS[id]!.replaceable;
      };
      if (!air(x, y, z)) return false;
      let by = y;
      while (by > y - 21 && air(x, by - 1, z)) by--;
      if (this.world.get(x, by - 1, z) !== B.obsidian) continue;
      let l = 0;
      while (l < 21 && air(x - ux * (l + 1), by, z - uz * (l + 1))) l++;
      const sx = x - ux * l;
      const sz = z - uz * l;
      if (this.world.get(sx - ux, by, sz - uz) !== B.obsidian) continue;
      let w = 0;
      while (w < 22 && air(sx + ux * w, by, sz + uz * w)) w++;
      if (w < 2 || w > 21 || this.world.get(sx + ux * w, by, sz + uz * w) !== B.obsidian) continue;
      let h = 0;
      for (; h < 22; h++) {
        let row = true;
        for (let i = 0; i < w; i++) if (!air(sx + ux * i, by + h, sz + uz * i)) row = false;
        if (!row) break;
      }
      if (h < 3 || h > 21) continue;
      let ok = true;
      for (let i = 0; i < w && ok; i++) {
        if (this.world.get(sx + ux * i, by - 1, sz + uz * i) !== B.obsidian) ok = false;
        if (this.world.get(sx + ux * i, by + h, sz + uz * i) !== B.obsidian) ok = false;
      }
      for (let j = 0; j < h && ok; j++) {
        if (this.world.get(sx - ux, by + j, sz - uz) !== B.obsidian) ok = false;
        if (this.world.get(sx + ux * w, by + j, sz + uz * w) !== B.obsidian) ok = false;
      }
      if (!ok) continue;
      for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) this.world.set(sx + ux * i, by + j, sz + uz * i, B.netherPortal, ax === 0 ? 1 : 2);
      sfx.portal(1);
      return true;
    }
    return false;
  }

  /** 차원문 틀이 깨지면 이어진 차원문 블록이 모두 사라진다 */
  private collapsePortal(x: number, y: number, z: number) {
    const seen = new Set<string>();
    const stack: [number, number, number][] = [[x, y, z]];
    while (stack.length && seen.size < 1000) {
      const [a, b, c] = stack.pop()!;
      const k = `${a},${b},${c}`;
      if (seen.has(k) || this.world.get(a, b, c) !== B.netherPortal) continue;
      seen.add(k);
      this.world.set(a, b, c, 0);
      for (const [dx, dy, dz] of DIR6) stack.push([a + dx, b + dy, c + dz]);
    }
  }

  private ensureChunks(x: number, z: number, r: number) {
    const cx = Math.floor(x / CS);
    const cz = Math.floor(z / CS);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) this.loadChunk(cx + dx, cz + dz);
  }

  /** 네더 차원문 이동: 반대편에서 가까운 차원문을 찾고, 없으면 새로 만든다 */
  private travelNether() {
    const from = this.dim();
    if (from === "end") return;
    let [tx, tz] = from === "overworld" ? toNether(this.pos.x, this.pos.z) : toOverworld(this.pos.x, this.pos.z);
    const ox = from === "overworld" ? NETHER_OX : 0;
    const lim = from === "overworld" ? DIM_BORDER - 16 : WORLD_BORDER - 16;
    tx = Math.max(ox - lim, Math.min(ox + lim, tx));
    tz = Math.max(-lim, Math.min(lim, tz));
    tx = Math.floor(tx);
    tz = Math.floor(tz);
    this.ensureChunks(tx, tz, 2);
    /* 1) 가까운 차원문 찾기 */
    let best: [number, number, number] | null = null;
    let bestD = Infinity;
    const R = from === "overworld" ? 16 : 32;
    for (let dz = -R; dz <= R; dz++)
      for (let dx = -R; dx <= R; dx++) {
        const x = tx + dx;
        const z = tz + dz;
        if (!this.world.chunkAt(x, z)) continue;
        for (let y = 2; y < H - 2; y++) {
          if (this.world.get(x, y, z) !== B.netherPortal || this.world.get(x, y - 1, z) === B.netherPortal) continue;
          const d = dx * dx + dz * dz + (y - 64) * (y - 64) * 0.1;
          if (d < bestD) {
            bestD = d;
            best = [x, y, z];
          }
        }
      }
    if (!best) best = this.buildPortal(tx, tz, from === "overworld" ? "nether" : "overworld");
    const [px, py, pz] = best;
    const axisX = (this.world.getMeta(px, py, pz) & 3) === 1;
    const cx = axisX && this.world.get(px + 1, py, pz) === B.netherPortal ? px + 1 : px;
    const cz = !axisX && this.world.get(px, py, pz + 1) === B.netherPortal ? pz + 1 : pz;
    this.arrive(new THREE.Vector3(axisX ? cx : cx + 0.5, py, axisX ? cz + 0.5 : cz), axisX ? 0 : Math.PI / 2);
    if (from === "overworld") this.events.message("네더에 들어왔습니다 · 네더 1칸은 오버월드 8칸이에요");
    else this.events.message("오버월드로 돌아왔습니다");
  }

  /** 새 차원문: 땅을 찾아 흑요석 4×5 틀을 세운다 */
  private buildPortal(x: number, z: number, dim: Dim): [number, number, number] {
    let spot: [number, number, number] | null = null;
    const fits = (sx: number, sy: number, sz: number) => {
      for (let i = -1; i <= 2; i++) {
        if (!solidAt(this.world.get(sx + i, sy - 1, sz))) return false;
        for (let j = 0; j < 4; j++) for (let k = -1; k <= 1; k++) if (this.world.get(sx + i, sy + j, sz + k) && !BLOCKS[this.world.get(sx + i, sy + j, sz + k)]!.replaceable) return false;
      }
      return true;
    };
    for (let r = 0; r <= 16 && !spot; r++)
      for (let dz = -r; dz <= r && !spot; dz++)
        for (let dx = -r; dx <= r && !spot; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const sx = x + dx;
          const sz = z + dz;
          if (!this.world.chunkAt(sx, sz)) continue;
          const top = dim === "nether" ? 100 : H - 6;
          const bot = dim === "nether" ? 32 : 40;
          for (let y = top; y >= bot; y--) {
            if (BLOCKS[this.world.get(sx, y - 1, sz)]!.liquid) continue;
            if (fits(sx, y, sz)) {
              spot = [sx, y, sz];
              break;
            }
          }
        }
    if (!spot) {
      // 공중에 흑요석 발판을 깔고 만든다 (마인크래프트와 같다)
      const y = dim === "nether" ? 70 : 70;
      spot = [x, y, z];
      for (let i = -1; i <= 2; i++)
        for (let k = -1; k <= 1; k++) {
          this.world.set(x + i, y - 1, z + k, B.obsidian);
          for (let j = 0; j < 4; j++) this.world.set(x + i, y + j, z + k, 0);
        }
    }
    const [sx, sy, sz] = spot;
    for (let i = -1; i <= 2; i++)
      for (let j = -1; j <= 3; j++) {
        const edge = i === -1 || i === 2 || j === -1 || j === 3;
        this.world.set(sx + i, sy + j, sz, edge ? B.obsidian : B.netherPortal, edge ? 0 : 1);
      }
    return [sx, sy, sz];
  }

  /** 다른 차원에 도착 */
  private arrive(p: THREE.Vector3, yaw?: number) {
    if (this.riding) this.riding = null;
    this.pos.copy(p);
    this.vel.set(0, 0, 0);
    this.fallStart = p.y;
    if (yaw !== undefined) this.yaw = yaw;
    this.portalT = 0;
    this.portalCool = 1;
    this.invulnT = Math.max(this.invulnT, 1);
    this.ensureChunks(p.x, p.z, 1);
    sfx.teleport();
    /* 떠난 차원의 드래그 · 수정은 지운다 */
    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const m = this.mobs[i]!;
      if ((m.kind === "ender_dragon" || m.kind === "end_crystal") && dimOf(p.x) !== "end") this.removeMob(i);
    }
    this.clearBeams();
    if (dimOf(p.x) === "end") this.startEnd();
  }

  /** 엔드 차원문으로 들어가면 흑요석 발판으로 간다 */
  private enterEnd() {
    if (this.dim() === "end") {
      this.arrive(this.spawn.clone());
      this.needSettle = !this.bedSpawn;
      this.events.message("오버월드로 돌아왔습니다");
      return;
    }
    const x = END_OX + 100;
    const y = 49;
    const z = 0;
    this.ensureChunks(x, z, 1);
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++) {
        this.world.set(x + dx, y - 1, z + dz, B.obsidian);
        for (let dy = 0; dy < 3; dy++) this.world.set(x + dx, y + dy, z + dz, 0);
      }
    this.arrive(new THREE.Vector3(x + 0.5, y, z + 0.5), Math.PI / 2);
    this.events.message("디 엔드에 들어왔습니다 · 엔더 드래곤을 물리치세요");
  }

  /** 엔드에 오면 드래곤과 엔드 수정을 둔다 (이미 잡았으면 출구 차원문이 열려 있다) */
  private startEnd() {
    const gen = this.gen!;
    this.ensureChunks(END_OX, 0, 1);
    const [c0x, c0y, c0z] = gen.end.portalCells()[0]!;
    this.dragonGone = this.world.get(c0x, c0y, c0z) === B.endPortal;
    if (this.dragonGone || this.mobs.some((m) => m.kind === "ender_dragon")) return;
    const d = this.addMob("ender_dragon", END_OX + 40, 90, 0, true);
    d.orbit = 0;
    d.phase = 0;
    d.thinkT = 8;
    for (const p of gen.end.pillars) this.addMob("end_crystal", p.x + 0.5, p.h + 2, p.z + 0.5, true);
  }

  private dragonDied(m: Mob) {
    const gen = this.gen!;
    this.ensureChunks(END_OX, 0, 1);
    for (const [x, y, z] of gen.end.portalCells()) this.world.set(x, y, z, B.endPortal);
    this.world.set(END_OX, gen.end.portalY + 5, 0, B.dragonEgg);
    this.dragonGone = true;
    this.events.message("엔더 드래곤을 물리쳤습니다! 출구 차원문이 열렸어요");
    this.spawnOrbs(500, m.pos.x, Math.max(m.pos.y, gen.end.portalY + 4), m.pos.z);
    this.clearBeams();
    for (let i = this.mobs.length - 1; i >= 0; i--) if (this.mobs[i]!.kind === "end_crystal") this.removeMob(i);
  }

  private clearBeams() {
    for (const l of this.beams.values()) {
      this.scene.remove(l);
      l.geometry.dispose();
      (l.material as THREE.Material).dispose();
    }
    this.beams.clear();
  }

  /** 두 점 사이 빛줄기 (수정 → 드래곤 · 수호자 레이저) */
  private beam(owner: Mob, from: THREE.Vector3 | null, to: THREE.Vector3, color: number) {
    let l = this.beams.get(owner);
    if (!from) {
      if (l) {
        this.scene.remove(l);
        l.geometry.dispose();
        (l.material as THREE.Material).dispose();
        this.beams.delete(owner);
      }
      return;
    }
    if (!l) {
      l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]), new THREE.LineBasicMaterial({ color, fog: false }));
      this.scene.add(l);
      this.beams.set(owner, l);
    } else l.geometry.setFromPoints([from, to]);
  }

  /** 엔더의 눈: 끼우면 차원문 틀이 채워지고, 던지면 요새 쪽으로 날아간다 */
  private fillFrames(x: number, y: number, z: number) {
    for (let cz = z - 3; cz <= z + 3; cz++)
      for (let cx = x - 3; cx <= x + 3; cx++) {
        let ok = true;
        for (let i = -1; i <= 1 && ok; i++)
          for (const [fx, fz] of [
            [cx + i, cz - 2],
            [cx + i, cz + 2],
            [cx - 2, cz + i],
            [cx + 2, cz + i],
          ] as const)
            if (this.world.get(fx, y, fz) !== B.frame || !(this.world.getMeta(fx, y, fz) & 4)) ok = false;
        if (!ok) continue;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.world.set(cx + dx, y, cz + dz, B.endPortal);
        sfx.portal(1);
        this.events.message("엔드 차원문이 열렸습니다");
        return;
      }
  }

  private throwThing(kind: "pearl" | "eye") {
    const e = this.eyePos();
    const d = this.lookDir();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.25), new THREE.MeshBasicMaterial({ color: kind === "pearl" ? 0x1f6e5c : 0x3f9a62 }));
    this.scene.add(mesh);
    const t: Thrown = { kind, pos: e.clone().addScaledVector(d, 0.4), vel: d.clone().multiplyScalar(kind === "pearl" ? 22 : 0), mesh, life: 0 };
    if (kind === "eye") {
      const [sx, sz] = this.gen!.structures.nearestStronghold(this.pos.x, this.pos.z);
      const to = new THREE.Vector3(sx - this.pos.x, 0, sz - this.pos.z);
      const dist = to.length();
      to.normalize();
      t.target = new THREE.Vector3(this.pos.x + to.x * Math.min(12, dist), this.pos.y + 8, this.pos.z + to.z * Math.min(12, dist));
    }
    this.thrown.push(t);
    sfx.bow();
  }

  private updateThrown(dt: number) {
    for (let i = this.thrown.length - 1; i >= 0; i--) {
      const t = this.thrown[i]!;
      t.life += dt;
      let done = false;
      if (t.kind === "eye") {
        t.pos.lerp(t.target!, Math.min(1, dt * 1.2));
        if (t.life > 2.2) {
          done = true;
          if (Math.random() < 0.8) this.spawnDrop({ id: "eye_of_ender", count: 1 }, t.pos.x, t.pos.y, t.pos.z);
          else this.particles.burst(B.endPortal, Math.floor(t.pos.x), Math.floor(t.pos.y), Math.floor(t.pos.z), 1);
        }
      } else {
        t.vel.y -= 20 * dt;
        const step = t.vel.clone().multiplyScalar(dt);
        const len = step.length();
        const dir = step.clone().normalize();
        const hit = this.world.raycast(t.pos.x, t.pos.y, t.pos.z, dir.x, dir.y, dir.z, len);
        let mobHit = false;
        for (const m of this.mobs) {
          if (m.deadT > 0) continue;
          const hw = m.spec.w / 2;
          const r = rayBox(t.pos, dir, m.pos.x - hw, m.pos.y, m.pos.z - hw, m.pos.x + hw, m.pos.y + m.spec.h, m.pos.z + hw);
          if (r !== null && r <= len) {
            this.hurtMob(m, 0.5, dir, 0.5);
            mobHit = true;
            break;
          }
        }
        if (hit || mobHit || t.life > 10) {
          done = true;
          if (hit) t.pos.set(hit.x + 0.5 + hit.face[0] * 0.8, hit.y + (hit.face[1] === 1 ? 1 : hit.face[1] === -1 ? -1.8 : 0), hit.z + 0.5 + hit.face[2] * 0.8);
          if ((hit || mobHit) && !this.dead) {
            if (this.riding) this.riding = null;
            this.pos.copy(t.pos);
            this.vel.set(0, 0, 0);
            this.fallStart = this.pos.y;
            sfx.teleport();
            this.damage(5, "엔더 진주를 던지다 떨어졌습니다");
          }
        } else t.pos.add(step);
      }
      t.mesh.position.copy(t.pos);
      t.mesh.rotation.y += dt * 4;
      if (done) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        (t.mesh.material as THREE.Material).dispose();
        this.thrown.splice(i, 1);
      }
    }
  }

  /** 차원문 · 영혼 모래 · 세계 경계 */
  private updateDimension(dt: number) {
    if (this.mode !== "wild" || this.dead) return;
    const x = Math.floor(this.pos.x);
    const z = Math.floor(this.pos.z);
    const feet = this.world.get(x, Math.floor(this.pos.y + 0.1), z);
    const body = this.world.get(x, Math.floor(this.pos.y + 0.9), z);
    if (feet === B.endPortal || body === B.endPortal) {
      if (this.portalCool <= 0) this.enterEnd();
      return;
    }
    const inPortal = feet === B.netherPortal || body === B.netherPortal;
    if (inPortal) {
      if (this.portalCool > 0) return;
      if (this.portalT === 0) sfx.portal(0.6);
      this.portalT += dt;
      if (this.portalT >= 4) this.travelNether();
    } else {
      this.portalT = Math.max(0, this.portalT - dt * 2);
      this.portalCool = Math.max(0, this.portalCool - dt);
    }
    /* 세계 경계 */
    const d = this.dim();
    const ox = d === "nether" ? NETHER_OX : d === "end" ? END_OX : 0;
    const lim = d === "overworld" ? WORLD_BORDER : DIM_BORDER;
    if (Math.abs(this.pos.x - ox) > lim || Math.abs(this.pos.z) > lim) {
      this.pos.x = Math.max(ox - lim, Math.min(ox + lim, this.pos.x));
      this.pos.z = Math.max(-lim, Math.min(lim, this.pos.z));
      this.vel.x = 0;
      this.vel.z = 0;
    }
    if (d === "end" && this.pos.y < -10 && !this.dead) this.damage(20, "세상 밖으로 떨어졌습니다");
  }

  /* ───────────── 광산 수레 ───────────── */

  private makeCart(x: number, y: number, z: number) {
    const g = new THREE.Group();
    const mats = [new THREE.MeshBasicMaterial({ color: 0x8a8d92 }), new THREE.MeshBasicMaterial({ color: 0x4a4c50 })];
    const part = (w: number, h: number, d: number, px: number, py: number, pz: number, m: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats[m]);
      mesh.position.set(px, py, pz);
      g.add(mesh);
    };
    part(0.9, 0.08, 0.7, 0, 0.12, 0, 1);
    part(0.9, 0.45, 0.06, 0, 0.35, 0.33, 0);
    part(0.9, 0.45, 0.06, 0, 0.35, -0.33, 0);
    part(0.06, 0.45, 0.7, 0.45, 0.35, 0, 0);
    part(0.06, 0.45, 0.7, -0.45, 0.35, 0, 0);
    markCasters(g);
    this.scene.add(g);
    const c: Cart = { pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), mesh: g, mats, hurt: 0 };
    this.carts.push(c);
    return c;
  }

  private removeCart(c: Cart, drop: boolean) {
    const i = this.carts.indexOf(c);
    if (i < 0) return;
    this.carts.splice(i, 1);
    if (this.riding === c) this.riding = null;
    this.scene.remove(c.mesh);
    c.mesh.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of c.mats) m.dispose();
    if (drop) this.spawnDrop({ id: "minecart", count: 1 }, c.pos.x, c.pos.y + 0.4, c.pos.z);
  }

  private targetCart(maxDist: number): { cart: Cart; dist: number } | null {
    const e = this.eyePos();
    const d = this.lookDir();
    let best: { cart: Cart; dist: number } | null = null;
    for (const c of this.carts) {
      if (c === this.riding) continue;
      const t = rayBox(e, d, c.pos.x - 0.49, c.pos.y, c.pos.z - 0.49, c.pos.x + 0.49, c.pos.y + 0.7, c.pos.z + 0.49);
      if (t !== null && t <= maxDist && (!best || t < best.dist)) best = { cart: c, dist: t };
    }
    return best;
  }

  private updateCarts(dt: number) {
    if (this.pendingCarts.length && this.world.chunkAt(this.pos.x, this.pos.z)) {
      for (const [x, y, z] of this.pendingCarts) this.makeCart(x, y, z);
      this.pendingCarts = [];
    }
    for (const c of [...this.carts]) {
      c.hurt = Math.max(0, c.hurt - dt * 0.5);
      if (!this.world.chunkAt(c.pos.x, c.pos.z)) {
        if (this.riding === c) continue;
        continue;
      }
      const riding = this.riding === c;
      /* 타고 있으면 W 로 살짝 민다 · 아니면 플레이어가 밀 수 있다 */
      if (riding && this.inputOn && (this.keys.has("KeyW") || this.mobileMove.y < -0.5)) {
        const look = this.lookDir().setY(0).normalize();
        c.vel.addScaledVector(look, dt * 3);
      } else if (!riding && !this.dead) {
        const dx = c.pos.x - this.pos.x;
        const dz = c.pos.z - this.pos.z;
        const dd = Math.hypot(dx, dz);
        if (dd < 0.8 && dd > 1e-3 && Math.abs(this.pos.y - c.pos.y) < 1.2) c.vel.addScaledVector(new THREE.Vector3(dx / dd, 0, dz / dd), dt * 12);
      }
      const rx = Math.floor(c.pos.x);
      let ry = Math.floor(c.pos.y + 0.05);
      const rz = Math.floor(c.pos.z);
      if (!this.railAt(rx, ry, rz) && this.railAt(rx, ry - 1, rz)) ry--;
      if (this.railAt(rx, ry, rz)) {
        const id = this.world.get(rx, ry, rz);
        const meta = this.world.getMeta(rx, ry, rz);
        const shape = meta & 15;
        const exits = this.railExits(shape);
        const hv = new THREE.Vector2(c.vel.x, c.vel.z);
        let speed = hv.length();
        const cx = rx + 0.5;
        const cz = rz + 0.5;
        let dir: [number, number];
        if (speed < 1e-3) {
          dir = exits[0]!;
          speed = 0;
        } else {
          const dots = exits.map((e) => e[0] * hv.x + e[1] * hv.y);
          const enter = dots[0]! < dots[1]! ? 0 : 1;
          const out = exits[1 - enter]!;
          const back = exits[enter]!;
          if (shape >= 6) {
            // 굽은 길: 칸 가운데를 지나면 방향을 꺾는다
            const t = (c.pos.x - cx) * (out[0] - back[0]) + (c.pos.z - cz) * (out[1] - back[1]);
            if (t < 0) {
              dir = [-back[0], -back[1]];
              if (back[0]) c.pos.z = cz;
              else c.pos.x = cx;
            } else {
              dir = out;
              c.pos.x = cx + out[0] * t;
              c.pos.z = cz + out[1] * t;
            }
          } else dir = out;
        }
        if (dir[0]) c.pos.z += (cz - c.pos.z) * Math.min(1, dt * 20);
        else c.pos.x += (cx - c.pos.x) * Math.min(1, dt * 20);
        /* 경사: 내리막으로 미끄러진다 */
        let rise = 0;
        if (shape >= 2 && shape <= 5) {
          const up: [number, number] = shape === 2 ? [1, 0] : shape === 3 ? [-1, 0] : shape === 4 ? [0, -1] : [0, 1];
          const along = up[0] * dir[0] + up[1] * dir[1];
          speed -= along * 9 * dt;
          if (speed < 0) {
            speed = -speed;
            dir = [-dir[0], -dir[1]];
          }
          rise = 1;
          const fx = c.pos.x - rx;
          const fz = c.pos.z - rz;
          const f = up[0] === 1 ? fx : up[0] === -1 ? 1 - fx : up[1] === 1 ? fz : 1 - fz;
          c.pos.y = ry + Math.max(0, Math.min(1, f));
        } else c.pos.y = ry;
        /* 전동 레일 */
        if (id === B.poweredRail) {
          if (meta & 16) {
            if (speed < 0.05) {
              // 멈춘 수레는 막힌 쪽 반대로 출발
              const [ex, ez] = exits[0]!;
              dir = solidAt(this.world.get(rx + ex, ry, rz + ez)) ? [-ex, -ez] : [ex, ez];
              speed = 0.5;
            }
            speed = Math.min(8, speed + 14 * dt);
          } else speed = Math.max(0, speed - 16 * dt);
        }
        speed *= 1 - (riding ? 0.08 : 0.25) * dt;
        speed = Math.min(8, speed);
        void rise;
        /* 앞이 막혔으면 멈춘다 */
        const nx = c.pos.x + dir[0] * speed * dt;
        const nz = c.pos.z + dir[1] * speed * dt;
        const ahead = this.world.get(Math.floor(nx + dir[0] * 0.45), Math.floor(c.pos.y + 0.3), Math.floor(nz + dir[1] * 0.45));
        if (solidAt(ahead) && !this.railAt(Math.floor(nx + dir[0] * 0.45), Math.floor(c.pos.y + 0.3), Math.floor(nz + dir[1] * 0.45))) speed = 0;
        else {
          c.pos.x = nx;
          c.pos.z = nz;
        }
        c.vel.set(dir[0] * speed, 0, dir[1] * speed);
        if (speed > 1 && Math.random() < dt * 2) sfx.rail(Math.min(1, speed / 8) * this.volAt(c.pos));
        c.mesh.rotation.y = Math.atan2(dir[0], dir[1]) + Math.PI / 2;
      } else {
        /* 레일 밖: 떨어지고 땅에서 미끄러지다 멈춘다 */
        c.vel.y -= GRAVITY * dt;
        const ny = c.pos.y + c.vel.y * dt;
        if (solidAt(this.world.get(Math.floor(c.pos.x), Math.floor(ny), Math.floor(c.pos.z)))) {
          c.pos.y = Math.floor(ny) + 1;
          c.vel.y = 0;
          c.vel.x *= 1 - Math.min(1, dt * 3);
          c.vel.z *= 1 - Math.min(1, dt * 3);
        } else c.pos.y = ny;
        const nx = c.pos.x + c.vel.x * dt;
        const nz = c.pos.z + c.vel.z * dt;
        if (!solidAt(this.world.get(Math.floor(nx), Math.floor(c.pos.y + 0.3), Math.floor(c.pos.z)))) c.pos.x = nx;
        else c.vel.x = 0;
        if (!solidAt(this.world.get(Math.floor(c.pos.x), Math.floor(c.pos.y + 0.3), Math.floor(nz)))) c.pos.z = nz;
        else c.vel.z = 0;
        if (c.pos.y < -20) {
          this.removeCart(c, false);
          continue;
        }
      }
      c.mesh.position.copy(c.pos);
      const br = this.lightBright(Math.floor(c.pos.x), Math.floor(c.pos.y + 0.5), Math.floor(c.pos.z));
      c.mats[0]!.color.setRGB(0.54 * br, 0.55 * br, 0.57 * br);
      c.mats[1]!.color.setRGB(0.29 * br, 0.3 * br, 0.31 * br);
      if (riding) {
        this.pos.set(c.pos.x, c.pos.y + 0.35, c.pos.z);
        this.vel.set(0, 0, 0);
        this.fallStart = this.pos.y;
        this.onGround = true;
        if (this.sneaking) {
          this.riding = null;
          this.pos.y = c.pos.y + 1;
        }
      }
    }
  }

  /* ───────────── 주민 ───────────── */

  private villagerKey(m: Mob) {
    return `${Math.floor(m.spawnX ?? m.pos.x)},${Math.floor(m.spawnZ ?? m.pos.z)}`;
  }

  /** 주민 상태: 가까운 빈 일터 블록으로 직업을 얻는다 */
  private villagerOf(m: Mob): VillagerState {
    const key = this.villagerKey(m);
    let st = this.villagerState.get(key);
    if (!st) {
      st = { job: "none", xp: 0, uses: [], restock: this.worldTime };
      this.villagerState.set(key, st);
    }
    /* 일터가 부서졌으면 (거래한 적 없을 때만) 직업을 잃는다 */
    if (st.ws && st.xp === 0) {
      const [x, y, z] = st.ws.split(",").map(Number) as [number, number, number];
      if (this.world.chunkAt(x, z) && JOB_BLOCKS[BLOCKS[this.world.get(x, y, z)]!.key] !== st.job) {
        st.job = "none";
        st.ws = undefined;
      }
    }
    if (st.job === "none") {
      const taken = new Set([...this.villagerState.values()].map((v) => v.ws).filter(Boolean));
      const bx = Math.floor(m.pos.x);
      const by = Math.floor(m.pos.y);
      const bz = Math.floor(m.pos.z);
      let best: [string, string, number] | null = null;
      for (let dy = -4; dy <= 4; dy++)
        for (let dz = -10; dz <= 10; dz++)
          for (let dx = -10; dx <= 10; dx++) {
            const job = JOB_BLOCKS[BLOCKS[this.world.get(bx + dx, by + dy, bz + dz)]!.key];
            if (!job) continue;
            const k = `${bx + dx},${by + dy},${bz + dz}`;
            if (taken.has(k)) continue;
            const d = dx * dx + dy * dy + dz * dz;
            if (!best || d < best[2]) best = [job, k, d];
          }
      if (best) {
        st.job = best[0];
        st.ws = best[1];
        st.uses = [];
        this.particles.burst(bidOf("emerald_block") || B.grass, bx, by + 2, bz, 1);
      }
    }
    /* 재입고: 하루에 두 번 */
    if (this.worldTime - st.restock > DAY_SECONDS / 2) {
      st.restock = this.worldTime;
      st.uses = [];
    }
    return st;
  }

  private tradeView(st: VillagerState): OfferView[] {
    const lvl = levelOf(st.xp);
    return professionByKey(st.job).offers.map((o, i) => ({ ...o, i, uses: st.uses[i] ?? 0, max: o.max ?? 12, level: offerLevel(i), locked: offerLevel(i) > lvl }));
  }

  private tradeGui(m: Mob): GuiOpen | null {
    const st = this.villagerOf(m);
    const prof = professionByKey(st.job);
    if (st.job === "none") return null;
    return { kind: "trade", mob: m.id, job: prof.name, level: LEVEL_NAMES[levelOf(st.xp)]!, xp: st.xp, offers: this.tradeView(st) };
  }

  /** 주민과 거래 한 번. 안 되면 그 이유를 돌려준다 */
  trade(offer: OfferView): string | null {
    const m = this.mobs.find((v) => v.kind === "villager" && this.tradeTarget === v);
    if (!m) return "주민이 없어요";
    const st = this.villagerOf(m);
    const view = this.tradeView(st)[offer.i];
    if (!view || view.locked) return "아직 열리지 않은 거래예요";
    if (view.uses >= view.max) return "품절이에요 · 주민이 일터에서 다시 채워요";
    const need = [view.give, view.give2].filter(Boolean) as Stack[];
    if (need.some((n) => this.inv.count(n.id) < n.count)) return "재료가 모자라요";
    for (const n of need) this.inv.take(n.id, n.count);
    const left = this.inv.add({ ...view.get });
    if (left) this.spawnDrop({ id: view.get.id, count: left }, this.pos.x, this.pos.y + 1, this.pos.z);
    st.uses[view.i] = view.uses + 1;
    const before = levelOf(st.xp);
    st.xp += TRADE_XP[view.level]!;
    if (this.mode === "wild") this.spawnOrbs(3 + Math.floor(Math.random() * 4), this.pos.x, this.pos.y + 1, this.pos.z);
    sfx.mobSay("villager", 1);
    if (levelOf(st.xp) > before) {
      this.events.message(`주민이 ${LEVEL_NAMES[levelOf(st.xp)]} 등급이 되었어요 · 새 거래가 열렸습니다`);
      m.hp = Math.min(m.spec.hp, m.hp + 4);
    }
    this.events.inv();
    const g = this.tradeGui(m);
    if (g) this.events.gui(g);
    return null;
  }
  private tradeTarget: Mob | null = null;

  /** 철 블록 T 자 위에 호박을 얹으면 철 골렘 */
  private checkGolem(x: number, y: number, z: number) {
    const iron = bidOf("iron_block");
    if (this.world.get(x, y - 1, z) !== iron || this.world.get(x, y - 2, z) !== iron) return false;
    for (const [ax, az] of [
      [1, 0],
      [0, 1],
    ] as const) {
      if (this.world.get(x + ax, y - 1, z + az) !== iron || this.world.get(x - ax, y - 1, z - az) !== iron) continue;
      for (const [a, b, c] of [
        [x, y, z],
        [x, y - 1, z],
        [x, y - 2, z],
        [x + ax, y - 1, z + az],
        [x - ax, y - 1, z - az],
      ] as const) {
        this.world.set(a, b, c, 0);
        this.particles.burst(iron, a, b, c, 1);
      }
      this.addMob("iron_golem", x + 0.5, y - 2, z + 0.5, true);
      return true;
    }
    return false;
  }

  /** 스펀지: 주변 물을 빨아들여 젖은 스펀지가 된다 */
  private soak(x: number, y: number, z: number) {
    let n = 0;
    const q: [number, number, number, number][] = [[x, y, z, 0]];
    const seen = new Set<string>([`${x},${y},${z}`]);
    while (q.length && n < 65) {
      const [a, b, c, d] = q.shift()!;
      for (const [dx, dy, dz] of DIR6) {
        const nx = a + dx;
        const ny = b + dy;
        const nz = c + dz;
        const k = `${nx},${ny},${nz}`;
        if (seen.has(k)) continue;
        seen.add(k);
        if (BLOCKS[this.world.get(nx, ny, nz)]!.liquid !== "water") continue;
        this.world.set(nx, ny, nz, 0);
        n++;
        if (d < 6) q.push([nx, ny, nz, d + 1]);
      }
    }
    if (n) {
      this.world.set(x, y, z, B.wetSponge);
      sfx.splash(0.5);
    }
  }

  /* ───────────── 엔더 드래곤 · 화염구 ───────────── */

  private updateDragon(m: Mob, dt: number) {
    const gen = this.gen!;
    const cx = END_OX + 0.5;
    const cz = 0.5;
    m.hurtT = Math.max(0, m.hurtT - dt);
    m.attackT = Math.max(0, m.attackT - dt);
    m.thinkT -= dt;
    const inEnd = this.dim() === "end" && !this.dead && this.gameMode !== "creative" && this.gameMode !== "spectator";
    let target: THREE.Vector3;
    if (m.phase === 1 && inEnd) {
      // 플레이어에게 돌진
      target = this.pos.clone().setY(this.pos.y + 1);
      if (m.pos.distanceTo(target) < 3 || m.thinkT < -7) {
        m.phase = 0;
        m.thinkT = 8 + Math.random() * 8;
      }
    } else if (m.phase === 2) {
      // 출구 차원문 위에 내려앉는다
      target = new THREE.Vector3(cx, gen.end.portalY + 6, cz);
      if (m.thinkT < -14) {
        m.phase = 0;
        m.thinkT = 10 + Math.random() * 6;
      }
    } else {
      m.phase = 0;
      m.orbit = (m.orbit ?? 0) + dt * 0.3;
      target = new THREE.Vector3(cx + Math.cos(m.orbit) * 50, 86 + Math.sin(m.orbit * 2) * 6, cz + Math.sin(m.orbit) * 50);
      if (m.thinkT <= 0 && inEnd) {
        m.phase = Math.random() < 0.7 ? 1 : 2;
        m.thinkT = 0;
        sfx.mobSay("ender_dragon", 1);
      }
    }
    const to = target.clone().sub(m.pos);
    const d = to.length();
    const speed = m.phase === 1 ? 17 : m.phase === 2 ? Math.min(10, d * 1.5) : 12;
    if (d > 0.05) m.vel.lerp(to.normalize().multiplyScalar(speed), Math.min(1, dt * 1.6));
    m.pos.addScaledVector(m.vel, dt);
    if (m.vel.lengthSq() > 0.5) m.yaw = lerpAngle(m.yaw, Math.atan2(m.vel.x, m.vel.z), Math.min(1, dt * 4));
    /* 몸에 부딪히면 크게 다치고 튕겨 난다 */
    const body = this.pos.clone().setY(this.pos.y + 0.9);
    if (inEnd && m.attackT <= 0 && m.pos.clone().setY(m.pos.y + 1.5).distanceTo(body) < 4.5) {
      m.attackT = 1.2;
      const push = body.clone().sub(m.pos).setY(0).normalize();
      this.damage(10, "엔더 드래곤에게 죽었습니다", push);
      this.vel.addScaledVector(push, 6);
      this.vel.y += 9;
      if (m.phase === 1) {
        m.phase = 0;
        m.thinkT = 8 + Math.random() * 8;
      }
    }
    /* 가장 가까운 엔드 수정이 체력을 채워 준다 */
    let healer: Mob | null = null;
    let hd = 48;
    for (const c of this.mobs) {
      if (c.kind !== "end_crystal" || c.deadT > 0) continue;
      const cd = c.pos.distanceTo(m.pos);
      if (cd < hd) {
        hd = cd;
        healer = c;
      }
    }
    for (const c of this.mobs) if (c.kind === "end_crystal" && c !== healer) this.beam(c, null, c.pos, 0);
    if (healer && m.hp < m.spec.hp) {
      m.hp = Math.min(m.spec.hp, m.hp + dt * 2);
      this.beam(healer, healer.pos.clone().setY(healer.pos.y + 1), m.pos.clone().setY(m.pos.y + 1.5), 0xff9cf2);
    } else if (healer) this.beam(healer, null, healer.pos, 0);
    if (Math.random() < dt * 0.15 && inEnd) sfx.mobSay("ender_dragon", Math.max(0.3, this.volAt(m.pos) * 2));
  }

  private shootFireball(from: THREE.Vector3, vel: THREE.Vector3, small: boolean) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(small ? 0.3 : 1, small ? 0.3 : 1, small ? 0.3 : 1),
      new THREE.MeshBasicMaterial({ color: small ? 0xffa020 : 0xff6a10 }),
    );
    this.scene.add(mesh);
    this.fireballs.push({ pos: from.clone(), vel, small, mesh, life: 0 });
  }

  private updateFireballs(dt: number) {
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const f = this.fireballs[i]!;
      f.life += dt;
      const step = f.vel.clone().multiplyScalar(dt);
      const len = step.length();
      const dir = step.clone().normalize();
      const hit = this.world.raycast(f.pos.x, f.pos.y, f.pos.z, dir.x, dir.y, dir.z, len);
      const r = f.small ? 0.15 : 0.5;
      let boom = !!hit || f.life > 8;
      let victim: Mob | null = null;
      if (!this.dead && !f.fromPlayer) {
        const t = rayBox(f.pos, dir, this.pos.x - HALF - r, this.pos.y - r, this.pos.z - HALF - r, this.pos.x + HALF + r, this.pos.y + 1.8 + r, this.pos.z + HALF + r);
        if (t !== null && t <= len) {
          boom = true;
          if (f.small) {
            this.damage(5, "블레이즈의 화염구에 맞았습니다", dir);
            if (!this.inWater) this.burnT = Math.max(this.burnT, 5);
          }
        }
      }
      if (f.fromPlayer)
        for (const m of this.mobs) {
          if (m.deadT > 0) continue;
          const hw = m.spec.w / 2;
          const t = rayBox(f.pos, dir, m.pos.x - hw, m.pos.y, m.pos.z - hw, m.pos.x + hw, m.pos.y + m.spec.h, m.pos.z + hw);
          if (t !== null && t <= len) {
            boom = true;
            victim = m;
            break;
          }
        }
      if (boom) {
        if (hit) f.pos.addScaledVector(dir, hit.dist);
        if (victim && !f.small) this.hurtMob(victim, 1000, dir);
        if (!f.small) this.explode(f.pos.x, f.pos.y, f.pos.z, 1);
        else this.particles.burst(B.lava, Math.floor(f.pos.x), Math.floor(f.pos.y), Math.floor(f.pos.z), 1);
        this.scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        (f.mesh.material as THREE.Material).dispose();
        this.fireballs.splice(i, 1);
        continue;
      }
      f.pos.add(step);
      f.mesh.position.copy(f.pos);
      f.mesh.rotation.x += dt * 3;
      f.mesh.rotation.y += dt * 2;
    }
  }

  /** 가스트 화염구를 때려 되돌려 보낸다 */
  private deflectFireball() {
    const e = this.eyePos();
    const d = this.lookDir();
    for (const f of this.fireballs) {
      if (f.small) continue;
      const t = rayBox(e, d, f.pos.x - 0.6, f.pos.y - 0.6, f.pos.z - 0.6, f.pos.x + 0.6, f.pos.y + 0.6, f.pos.z + 0.6);
      if (t !== null && t < 4) {
        f.vel.copy(d).multiplyScalar(18);
        f.fromPlayer = true;
        f.life = 0;
        sfx.attack(true);
        return true;
      }
    }
    return false;
  }

  /* ───────────── 게임 모드 · 비행 ───────────── */

  setGameMode(gm: GameMode, quiet = false) {
    this.gameMode = gm;
    this.flying = gm === "spectator" ? true : gm === "creative" ? this.flying : false;
    if (gm === "creative" || gm === "spectator") {
      this.hp = Math.max(this.hp, 1);
      this.burnT = 0;
    }
    if (this.riding && gm === "spectator") this.riding = null;
    this.multi?.send.social?.({ t: "gm", g: GAME_MODES.indexOf(gm) });
    if (!quiet) this.chat(`게임 모드를 ${GAME_MODE_NAME[gm]} 모드로 바꿨습니다`, "#aaaaaa");
    this.events.inv();
  }

  /** 크리에이티브 · 관전 비행 (관전은 벽을 통과한다) */
  private stepFlying(dt: number, fwd: number, side: number, len: number, up: boolean) {
    const spec = this.gameMode === "spectator";
    let speed = (this.sprinting ? 21.6 : 10.9) * (spec ? 1.2 : 1);
    const spd = this.effects.get("speed");
    if (spd) speed *= 1 + 0.2 * (spd.amp + 1);
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let wx = 0;
    let wz = 0;
    if (len > 0.05) {
      const f = fwd / Math.max(1, len);
      const sd = side / Math.max(1, len);
      wx = (-sin * f + cos * sd) * speed;
      wz = (-cos * f - sin * sd) * speed;
    }
    const wy = (up ? 1 : 0) * 7.5 - (this.sneaking ? 1 : 0) * 7.5;
    const k = Math.min(1, dt * 10);
    this.vel.x += (wx - this.vel.x) * k;
    this.vel.z += (wz - this.vel.z) * k;
    this.vel.y += (wy - this.vel.y) * k;
    this.fallStart = this.pos.y;
    this.inWater = false;
    this.inLava = false;
    if (spec) {
      this.pos.addScaledVector(this.vel, dt);
      this.pos.y = Math.max(-40, Math.min(400, this.pos.y));
      this.onGround = false;
      const eye = this.eyePos();
      this.headInWater = BLOCKS[this.world.get(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z))]!.liquid === "water";
      return;
    }
    const h = 1.8;
    const nx = this.pos.x + this.vel.x * dt;
    if (!this.collides(nx, this.pos.y, this.pos.z, h)) this.pos.x = nx;
    else this.vel.x = 0;
    const nz = this.pos.z + this.vel.z * dt;
    if (!this.collides(this.pos.x, this.pos.y, nz, h)) this.pos.z = nz;
    else this.vel.z = 0;
    const ny = this.pos.y + this.vel.y * dt;
    if (!this.collides(this.pos.x, ny, this.pos.z, h)) {
      this.pos.y = ny;
      this.onGround = false;
    } else {
      if (this.vel.y < 0) {
        // 땅에 닿으면 비행이 풀린다
        this.flying = false;
        this.onGround = true;
      }
      this.vel.y = 0;
    }
  }

  /* ───────────── 상태 효과 ───────────── */

  private nightVisionPref() {
    try {
      return localStorage.getItem(NV_KEY) !== "0";
    } catch {
      return true;
    }
  }

  /** 기본 야간 투시 켜기 · 끄기 (게임 메뉴) */
  setNightVision(on: boolean) {
    try {
      localStorage.setItem(NV_KEY, on ? "1" : "0");
    } catch {
      /* 무시 */
    }
    if (on) this.effects.set("night_vision", { t: Infinity, amp: 0 });
    else if (this.effects.get("night_vision")?.t === Infinity) this.effects.delete("night_vision");
  }
  get nightVision() {
    return this.effects.has("night_vision");
  }

  addEffect(key: EffectKey, seconds: number, amp: number) {
    const def = EFFECT.get(key)!;
    amp = Math.max(0, Math.min(255, Math.floor(amp)));
    if (def.instant) {
      if (key === "instant_health") this.hp = Math.min(20, this.hp + 4 * 2 ** Math.min(amp, 5));
      else if (key === "instant_damage") this.damage(6 * 2 ** Math.min(amp, 5), "마법으로 죽었습니다");
      else if (key === "saturation") {
        this.food = Math.min(20, this.food + amp + 1);
        this.sat = Math.min(this.food, this.sat + 2 * (amp + 1));
      }
      this.events.inv();
      return;
    }
    const cur = this.effects.get(key);
    if (cur && cur.amp > amp && cur.t > seconds) return;
    this.effects.set(key, { t: seconds, amp });
    if (key === "absorption") this.absorb = Math.max(this.absorb, 4 * (amp + 1));
  }

  /** 효과 시간 · 재생 · 독 · 시듦 · 허기 */
  private tickStatus(dt: number) {
    if (this.dead || this.mode !== "wild") return;
    for (const [k, a] of [...this.effects]) {
      a.t -= dt;
      if (a.t <= 0) {
        this.effects.delete(k);
        if (k === "absorption") this.absorb = 0;
        continue;
      }
      const tick = (period: number, fn: () => void) => {
        const left = (this.fxTick.get(k) ?? period) - dt;
        if (left <= 0) {
          this.fxTick.set(k, period);
          fn();
        } else this.fxTick.set(k, left);
      };
      if (k === "regeneration") tick(Math.max(0.05, 2.5 / 2 ** a.amp), () => this.hp < 20 && ((this.hp = Math.min(20, this.hp + 1)), this.events.inv()));
      else if (k === "poison") tick(Math.max(0.05, 1.25 / 2 ** a.amp), () => this.hp > 1 && this.magicDamage(1, "독으로 죽었습니다", 1));
      else if (k === "wither") tick(Math.max(0.05, 2 / 2 ** a.amp), () => this.magicDamage(1, "시들어 죽었습니다", 0));
      else if (k === "hunger") this.exhaust(0.1 * (a.amp + 1) * dt);
    }
  }

  /** 갑옷을 무시하는 피해 (독 · 시듦) */
  private magicDamage(n: number, cause: string, floor: number) {
    if (this.gameMode === "creative" || this.gameMode === "spectator") return;
    this.hp = Math.max(floor, this.hp - n);
    this.hurtT = 0.4;
    sfx.hurt();
    if (this.hp <= 0) this.die(cause);
    this.events.inv();
  }

  private meleeBase(base: number) {
    const str = this.effects.get("strength");
    const weak = this.effects.get("weakness");
    return Math.max(0, base + (str ? 3 * (str.amp + 1) : 0) - (weak ? 4 * (weak.amp + 1) : 0));
  }

  /** 난이도: 쉬움은 몹 공격이 약하고 어려움은 1.5배 */
  private diffDmg(d: number) {
    if (this.difficulty === "easy") return Math.min(d, d / 2 + 1);
    if (this.difficulty === "hard") return d * 1.5;
    return d;
  }

  /* ───────────── 보호 구역 · 권한 ───────────── */

  private regionAt(x: number, y: number, z: number, pred: (r: WildRegion) => boolean) {
    return this.regions.find((r) => x >= r.a[0] && x <= r.b[0] + 0.999 && y >= r.a[1] && y <= r.b[1] + 0.999 && z >= r.a[2] && z <= r.b[2] + 0.999 && pred(r)) ?? null;
  }

  /** 블록을 바꿀 수 있는지 (보호 구역 · 모험 · 관전) */
  private canBuild(x: number, y: number, z: number) {
    if (this.gameMode === "spectator" || this.gameMode === "adventure") return false;
    if (!this.multi || this.isOp) return true;
    const r = this.regionAt(x, y, z, (g) => !g.build && !g.own);
    if (!r) return true;
    if (performance.now() - this.regionWarnT > 2000) {
      this.regionWarnT = performance.now();
      this.chat(`'${r.n}' 보호 구역이라 블록을 바꿀 수 없어요`, "#ff5555");
    }
    return false;
  }

  /** 명령어로 세상을 바꿀 수 있는지 (혼자 하기는 항상 · 멀티는 관리자만) */
  private cheats() {
    return !this.multi || this.isOp;
  }
  private weAllowed() {
    return this.mode === "wild" && this.cheats() && (this.gameMode === "creative" || !this.multi);
  }

  /* ───────────── PvP ───────────── */

  private attackPlayer() {
    if (!this.remotes || !this.multi?.send.social) return false;
    const e = this.eyePos();
    const d = this.lookDir();
    const hit = this.remotes.hitTest(e, d, 3.2);
    if (!hit) return false;
    const block = this.targetBlock();
    if (block && block.dist < hit.dist) return false;
    const held = this.inv.held();
    const info = held ? item(held.id) : undefined;
    const base = info?.damage ?? 1;
    const cooldown = info?.tool ? ({ sword: 0.625, axe: 1.0, pickaxe: 0.83, shovel: 1, hoe: 0.5, shears: 0.25 } as const)[info.tool.kind] : 0.25;
    const charge = Math.min(1, this.attackCharge / cooldown);
    const sharp = enchLevel(held, "sharpness");
    let dmg = this.meleeBase(base) * (0.2 + 0.8 * charge * charge) + (sharp ? (0.5 * sharp + 0.5) * charge : 0);
    if (!this.onGround && this.vel.y < 0 && charge > 0.9) dmg *= 1.5;
    this.attackCharge = 0;
    sfx.attack(charge > 0.9);
    this.multi.send.social({ t: "hit", to: hit.id, d: Math.round(dmg * 10) / 10, dir: [Math.round(d.x * 100) / 100, Math.round(d.z * 100) / 100], f: enchLevel(held, "fire_aspect") * 4 });
    this.exhaust(0.1);
    if (info?.tool && this.damageHeld(info.tool.kind === "sword" ? 1 : 2)) this.events.message("도구가 부서졌어요");
    this.events.inv();
    return true;
  }

  /** 다른 플레이어에게 맞았다 (서버가 PvP 허용을 확인한 뒤 보낸다) */
  remoteHurt(by: string, d: number, dir: number[], fire: number) {
    if (this.regionAt(this.pos.x, this.pos.y, this.pos.z, (r) => !r.pvp)) return;
    this.damage(d, `${by}에게 죽었습니다`, new THREE.Vector3(dir[0] ?? 0, 0, dir[1] ?? 0));
    if (fire && !this.inWater) this.burnT = Math.max(this.burnT, fire);
  }

  /* ───────────── 날씨 ───────────── */

  private updateWeather(dt: number) {
    if (this.mode !== "wild") return;
    if (!this.multi && this.rules.doWeatherCycle) {
      this.weatherT -= dt;
      if (this.weatherT <= 0) {
        this.weather = this.weather === "clear" ? (Math.random() < 0.2 ? "thunder" : "rain") : "clear";
        this.weatherT = this.weather === "clear" ? 600 + Math.random() * 1200 : 300 + Math.random() * 400;
      }
    }
    const show = this.weather !== "clear" && this.dim() === "overworld";
    if (!show) {
      if (this.rain) this.rain.visible = false;
      return;
    }
    if (!this.rain) {
      const n = 900;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      this.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x9fb4d8, transparent: true, opacity: 0.55, fog: false }));
      this.rain.frustumCulled = false;
      (this.rain.userData as { drops: number[] }).drops = Array.from({ length: n * 3 }, (_, i) => (i % 3 === 1 ? Math.random() * 30 : (Math.random() - 0.5) * 36));
      this.scene.add(this.rain);
    }
    this.rain.visible = true;
    const drops = (this.rain.userData as { drops: number[] }).drops;
    const pos = this.rain.geometry.getAttribute("position") as THREE.BufferAttribute;
    const c = this.camera.position;
    for (let i = 0; i < drops.length / 3; i++) {
      let y = drops[i * 3 + 1]! - dt * 22;
      if (y < -12) {
        y += 30;
        drops[i * 3] = (Math.random() - 0.5) * 36;
        drops[i * 3 + 2] = (Math.random() - 0.5) * 36;
      }
      drops[i * 3 + 1] = y;
      const x = c.x + drops[i * 3]!;
      const z = c.z + drops[i * 3 + 2]!;
      // 지붕 아래에는 비가 안 온다
      const sky = this.world.lightAt(Math.floor(x), Math.floor(c.y + y), Math.floor(z))[0];
      const yy = sky >= 15 ? c.y + y : -9999;
      pos.setXYZ(i * 2, x, yy, z);
      pos.setXYZ(i * 2 + 1, x, yy - 0.7, z);
    }
    pos.needsUpdate = true;
    if (this.weather === "thunder" && Math.random() < dt * 0.08) {
      this.flashT = 0.25;
      setTimeout(() => sfx.explode(0.35), 600 + Math.random() * 1500);
    }
    this.flashT = Math.max(0, this.flashT - dt);
  }

  /* ───────────── 채팅 · 명령어 ───────────── */

  chat(text: string, color?: string) {
    this.events.chat?.({ text, color });
  }

  /** 채팅 창에서 보낸 글 */
  submitChat(raw: string) {
    const text = raw.trim().slice(0, 256);
    if (!text) return;
    if (text.startsWith("/")) {
      try {
        this.command(text.slice(1));
      } catch (err) {
        this.chat(`명령어를 실행하지 못했어요: ${(err as Error).message}`, "#ff5555");
      }
      return;
    }
    if (this.multi?.send.social) this.multi.send.social({ t: "chat", m: text });
    else this.chat(`<${this.myName}> ${text}`);
  }

  /** 다른 플레이어 이름 (탭 자동 완성 · /tp) */
  playerNames() {
    return this.remotes?.playerNames() ?? [];
  }

  static readonly COMMANDS = [
    "help", "gamemode", "gm", "gmc", "gms", "gma", "gmsp", "tp", "teleport", "give", "clear", "kill", "time", "day", "night", "weather",
    "effect", "enchant", "xp", "experience", "heal", "feed", "fly", "summon", "setblock", "fill", "seed", "locate", "spawnpoint",
    "setworldspawn", "spawn", "home", "sethome", "delhome", "homes", "warp", "setwarp", "delwarp", "warps", "tpa", "tpahere", "tpaccept",
    "tpdeny", "msg", "tell", "w", "r", "list", "me", "say", "pvp", "rg", "region", "gamerule", "difficulty", "back", "top", "suicide",
    "repair", "workbench", "craft", "nightvision", "nv", "butcher", "ping",
    "/wand", "/pos1", "/pos2", "/hpos1", "/hpos2", "/sel", "/desel", "/size", "/count", "/set", "/replace", "/walls", "/faces", "/outline",
    "/copy", "/cut", "/paste", "/rotate", "/undo", "/redo", "/sphere", "/hsphere", "/cyl", "/hcyl", "/pyramid", "/hpyramid", "/expand",
    "/move", "/stack", "/drain", "/up",
  ];

  /** 채팅 자동 완성용 명령어 목록 (쓸 수 있는 것만) */
  commandNames() {
    const cheat = this.cheats();
    const we = this.weAllowed();
    return VoxelEngine.COMMANDS.filter((c) => (c.startsWith("/") ? we : cheat || !VoxelEngine.OP_ONLY.has(c)));
  }

  private static readonly OP_ONLY = new Set([
    "gamemode", "gm", "gmc", "gms", "gma", "gmsp", "teleport", "give", "clear", "time", "day", "night", "weather", "effect", "enchant", "xp",
    "experience", "heal", "feed", "fly", "summon", "setblock", "fill", "setworldspawn", "setwarp", "delwarp", "pvp", "rg", "region", "gamerule",
    "difficulty", "repair", "butcher", "top",
  ]);

  private blockArg(name: string | undefined): number | null {
    if (!name) return null;
    const k = name.replace(/^minecraft:/, "").toLowerCase();
    if (k === "air") return 0;
    const b = BLOCKS.find((d) => d.key === k);
    return b ? b.id : null;
  }

  /** "stone" · "stone,dirt" · "70%stone,30%dirt" → 무작위 블록 */
  private patternArg(arg: string | undefined): (() => number) | null {
    if (!arg) return null;
    const parts: { v: number; w: number }[] = [];
    for (const p of arg.split(",")) {
      const m = /^(?:(\d+(?:\.\d+)?)%)?(.+)$/.exec(p);
      const id = this.blockArg(m?.[2]);
      if (id === null) return null;
      parts.push({ v: id, w: m?.[1] ? Number(m[1]) : 1 });
    }
    return WorldEdit.pick(parts);
  }

  /** "~" · "~5" · "12" → 좌표 */
  private coord(arg: string | undefined, base: number): number | null {
    if (arg === undefined) return null;
    if (arg.startsWith("~")) {
      const n = arg.length > 1 ? Number(arg.slice(1)) : 0;
      return Number.isFinite(n) ? base + n : null;
    }
    const n = Number(arg);
    return Number.isFinite(n) ? n : null;
  }

  private teleport(x: number, y: number, z: number, yaw?: number) {
    this.backPos = [this.pos.x, this.pos.y, this.pos.z, this.yaw];
    if (this.riding) this.riding = null;
    const before = this.dim();
    const p = new THREE.Vector3(x, y, z);
    if (dimOf(x) !== before || p.distanceTo(this.pos) > 64) this.arrive(p, yaw);
    else {
      this.pos.copy(p);
      this.vel.set(0, 0, 0);
      this.fallStart = y;
      if (yaw !== undefined) this.yaw = yaw;
      sfx.teleport();
    }
    this.ensureChunks(x, z, 1);
  }

  /** 땅 위로 (청크가 아직 없으면 높이 그대로) */
  private safeY(x: number, z: number, from = H - 2) {
    this.ensureChunks(x, z, 0);
    for (let y = Math.min(H - 2, from); y > 1; y--) {
      const id = this.world.get(Math.floor(x), y - 1, Math.floor(z));
      if ((solidAt(id) || BLOCKS[id]!.liquid) && !this.world.get(Math.floor(x), y, Math.floor(z)) && !this.world.get(Math.floor(x), y + 1, Math.floor(z))) return y;
    }
    return from;
  }

  private dirOfLook(): Vec3 {
    const l = this.lookDir();
    const ax = Math.abs(l.x);
    const ay = Math.abs(l.y);
    const az = Math.abs(l.z);
    if (ay > ax && ay > az) return [0, Math.sign(l.y), 0];
    return ax > az ? [Math.sign(l.x), 0, 0] : [0, 0, Math.sign(l.z)];
  }

  private feet(): Vec3 {
    return [Math.floor(this.pos.x), Math.floor(this.pos.y), Math.floor(this.pos.z)];
  }

  command(line: string): unknown {
    const parts = line.trim().split(/\s+/);
    const name = (parts.shift() ?? "").toLowerCase().replace(/^minecraft:/, "");
    const a = parts;
    const say = (t: string, c = "#aaaaaa") => this.chat(t, c);
    const err = (t: string) => this.chat(t, "#ff5555");
    const ok = (t: string) => this.chat(t, "#55ff55");
    if (this.mode !== "wild") return err("광산에서는 명령어를 쓸 수 없어요");
    if (VoxelEngine.OP_ONLY.has(name) && !this.cheats()) return err("이 명령어는 관리자만 쓸 수 있어요");
    if (name.startsWith("/")) {
      if (!this.weAllowed()) return err(this.multi ? "월드에딧은 관리자가 크리에이티브 모드에서만 쓸 수 있어요" : "월드에딧은 야생에서만 쓸 수 있어요");
      return this.weCommand(name.slice(1), a);
    }
    const social = this.multi?.send.social;
    const gmArg = (v: string | undefined): GameMode | null => {
      const t = (v ?? "").toLowerCase();
      const map: Record<string, GameMode> = { "0": "survival", s: "survival", survival: "survival", "1": "creative", c: "creative", creative: "creative", "2": "adventure", a: "adventure", adventure: "adventure", "3": "spectator", sp: "spectator", spectator: "spectator" };
      return map[t] ?? null;
    };
    switch (name) {
      case "help":
      case "?": {
        const pages = [
          "/gamemode <survival|creative|adventure|spectator> · /gmc /gms /gma /gmsp · /fly",
          "/tp <x y z | 플레이어> · /spawn · /back · /top · /home [이름] · /sethome [이름] · /delhome · /homes",
          "/warp <이름> · /warps · /setwarp · /delwarp · /tpa <플레이어> · /tpahere · /tpaccept · /tpdeny",
          "/give <아이템> [개수] · /clear · /kill · /heal · /feed · /repair · /enchant <마법> [레벨] · /xp <양> [levels]",
          "/effect give <효과> [초] [세기] · /effect clear · /nv (야간 투시) · /time set <day|night|숫자> · /weather <clear|rain|thunder>",
          "/summon <몹> · /setblock x y z 블록 · /fill x1 y1 z1 x2 y2 z2 블록 · /locate <구조물> · /seed · /butcher",
          "/gamerule <규칙> <true|false> · /difficulty <peaceful|easy|normal|hard> · /spawnpoint · /setworldspawn",
          "/msg <플레이어> <말> · /r <말> · /me · /list · /pvp <on|off> · /rg define|remove|flag|list|info",
          "월드에딧: //wand · //pos1 · //pos2 · //set · //replace · //walls · //faces · //copy · //cut · //paste · //rotate · //undo · //redo",
          "월드에딧: //sphere · //hsphere · //cyl · //hcyl · //pyramid · //expand · //move · //stack · //drain · //count · //size · //up",
        ];
        say("──── 도움말 ────", "#ffff55");
        for (const p of pages) say(p);
        return;
      }
      case "gmc":
      case "gms":
      case "gma":
      case "gmsp":
        return this.setGameMode(({ gmc: "creative", gms: "survival", gma: "adventure", gmsp: "spectator" } as const)[name]);
      case "gamemode":
      case "gm": {
        const gm = gmArg(a[0]);
        if (!gm) return err("사용법: /gamemode <survival|creative|adventure|spectator>");
        return this.setGameMode(gm);
      }
      case "fly":
        if (this.gameMode === "spectator") return err("관전 모드는 항상 날아요");
        if (this.gameMode !== "creative") this.setGameMode("creative", true);
        this.flying = !this.flying;
        return ok(this.flying ? "비행을 켰어요 (스페이스 두 번으로도 켜고 꺼요)" : "비행을 껐어요");
      case "tp":
      case "teleport": {
        if (a.length >= 3) {
          const x = this.coord(a[0], this.pos.x);
          const y = this.coord(a[1], this.pos.y);
          const z = this.coord(a[2], this.pos.z);
          if (x === null || y === null || z === null) return err("좌표가 올바르지 않아요");
          if (!this.cheats()) return err("좌표 이동은 관리자만 할 수 있어요 · /tpa 를 쓰세요");
          this.teleport(x, y, z);
          return ok(`${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)} 로 이동했어요`);
        }
        if (a.length === 1) {
          if (!this.cheats()) return err("관리자만 바로 이동할 수 있어요 · /tpa 를 쓰세요");
          const p = this.remotes?.find(a[0]!);
          if (!p) return err("그 플레이어가 보이지 않아요");
          this.teleport(p.pos.x, p.pos.y, p.pos.z);
          return ok(`${p.name} 님에게 이동했어요`);
        }
        return err("사용법: /tp <x y z> 또는 /tp <플레이어>");
      }
      case "give": {
        let rest = a;
        if (rest[0] && (rest[0].startsWith("@") || rest[0] === this.myName) && rest[1]) rest = rest.slice(1);
        const id = (rest[0] ?? "").replace(/^minecraft:/, "").toLowerCase();
        if (!item(id)) return err(`'${id}' 아이템이 없어요`);
        let n = Math.max(1, Math.min(6400, Math.floor(Number(rest[1] ?? 1)) || 1));
        const total = n;
        while (n > 0) {
          const c = Math.min(n, maxStack(id));
          n -= c;
          const left = this.inv.add({ id, count: c });
          if (left) this.spawnDrop({ id, count: left }, this.pos.x, this.pos.y + 1, this.pos.z);
        }
        this.events.inv();
        return ok(`${item(id)!.name} ${total}개를 받았어요`);
      }
      case "clear":
        this.inv.clear();
        this.events.inv();
        return ok("가방을 비웠어요");
      case "kill": {
        if (a[0]?.startsWith("@e")) {
          if (!this.cheats()) return err("관리자만 쓸 수 있어요");
          const type = /type=(?:minecraft:)?([a-z_]+)/.exec(a[0])?.[1];
          let n = 0;
          for (const m of this.mobs) if (m.deadT <= 0 && (!type || m.kind === type)) (this.hurtMob(m, 1e6, new THREE.Vector3(), 0, 0, false), n++);
          return ok(`${n}마리를 없앴어요`);
        }
        this.invulnT = 0;
        const gm = this.gameMode;
        if (gm === "creative" || gm === "spectator") this.gameMode = "survival";
        this.damage(1e6, "명령어로 죽었습니다");
        this.gameMode = gm;
        return;
      }
      case "suicide":
        this.invulnT = 0;
        if (this.gameMode === "creative" || this.gameMode === "spectator") return err("서바이벌 모드에서만 할 수 있어요");
        return this.damage(1e6, "명령어로 죽었습니다");
      case "butcher": {
        let n = 0;
        for (const m of this.mobs) if (m.spec.hostile && m.deadT <= 0 && m.kind !== "ender_dragon") (this.hurtMob(m, 1e6, new THREE.Vector3(), 0, 0, false), n++);
        return ok(`몬스터 ${n}마리를 없앴어요`);
      }
      case "day":
      case "night":
        return this.command(`time set ${name}`);
      case "time": {
        if (a[0] === "query") return say(`시간: ${Math.round((this.time * 24000))}`);
        const v = (a[1] ?? "").toLowerCase();
        const named: Record<string, number> = { day: 1000, noon: 6000, sunset: 12000, night: 13000, midnight: 18000, sunrise: 23000 };
        let ticks = named[v] ?? Number(v);
        if (!Number.isFinite(ticks)) return err("사용법: /time set <day|noon|night|midnight|숫자> · /time add <숫자>");
        const cur = this.time * 24000;
        if (a[0] === "add") ticks = cur + ticks;
        else if (a[0] !== "set") return err("사용법: /time set <day|night|숫자>");
        const t = (((ticks / 24000) % 1) + 1) % 1;
        if (this.multi && social) {
          // 공유 시계: 시작 시각을 옮긴다
          const t0 = Date.now() - ((t - 0.05 + 1) % 1) * DAY_SECONDS * 1000;
          social({ t: "cfg", t0 });
        }
        this.time = t;
        return ok(`시간을 ${Math.round(ticks) % 24000} 으로 바꿨어요`);
      }
      case "weather": {
        const w = a[0] as "clear" | "rain" | "thunder";
        if (!["clear", "rain", "thunder"].includes(w)) return err("사용법: /weather <clear|rain|thunder> [초]");
        this.weather = w;
        this.weatherT = Number(a[1]) || 600 + Math.random() * 600;
        return ok(`날씨를 ${{ clear: "맑음", rain: "비", thunder: "뇌우" }[w]} 으로 바꿨어요`);
      }
      case "nv":
      case "nightvision": {
        const on = !this.nightVision;
        this.setNightVision(on);
        return ok(on ? "야간 투시를 켰어요" : "야간 투시를 껐어요");
      }
      case "effect": {
        let sub = (a[0] ?? "").toLowerCase();
        let rest = a.slice(1);
        if (sub !== "give" && sub !== "clear" && a[0]) {
          sub = "give";
          rest = a;
        }
        if (rest[0] && (rest[0].startsWith("@") || rest[0] === this.myName)) rest = rest.slice(1);
        if (sub === "clear") {
          const k = rest[0]?.replace(/^minecraft:/, "");
          if (k && isEffect(k)) this.effects.delete(k);
          else this.effects.clear();
          this.absorb = 0;
          return ok("효과를 지웠어요");
        }
        const k = (rest[0] ?? "").replace(/^minecraft:/, "").toLowerCase();
        if (!isEffect(k)) return err(`효과 이름: ${EFFECTS.map((e) => e.key).join(", ")}`);
        const secs = rest[1] === "infinite" ? Infinity : Math.max(1, Number(rest[1] ?? 30) || 30);
        const amp = Math.max(0, Number(rest[2] ?? 0) || 0);
        this.addEffect(k, secs, amp);
        return ok(`${EFFECT.get(k)!.name} ${roman(amp)} 효과를 받았어요`);
      }
      case "enchant": {
        const held = this.inv.held();
        if (!held) return err("손에 아이템을 들어 주세요");
        const k = (a[0] ?? "").replace(/^minecraft:/, "").toLowerCase();
        if (!/^[a-z_]+$/.test(k) || !enchName(k, 1)) return err("마법 이름을 확인해 주세요");
        const lv = Math.max(1, Math.min(10, Number(a[1] ?? 1) || 1));
        held.ench = { ...(held.ench ?? {}), [k]: lv };
        this.inv.changed();
        this.events.inv();
        return ok(`${enchName(k, lv)} 를 부여했어요`);
      }
      case "xp":
      case "experience": {
        const rest = a[0] === "add" || a[0] === "give" ? a.slice(1) : a;
        const n = Number(rest[0]);
        if (!Number.isFinite(n)) return err("사용법: /xp <양> [levels]");
        if (rest[1]?.startsWith("level") || rest[0]?.endsWith("L")) {
          const target = this.xpLevel + Math.floor(parseFloat(rest[0]!));
          let total = 0;
          for (let l = 0; l < Math.max(0, target); l++) total += xpNeed(l);
          this.setXp(total);
        } else this.addXp(n);
        this.events.inv();
        return ok("경험치를 바꿨어요");
      }
      case "heal":
        this.hp = 20;
        this.food = 20;
        this.sat = 20;
        this.burnT = 0;
        for (const [k] of [...this.effects]) if (EFFECT.get(k)!.bad) this.effects.delete(k);
        this.events.inv();
        return ok("체력과 배고픔을 채웠어요");
      case "feed":
        this.food = 20;
        this.sat = 20;
        this.events.inv();
        return ok("배고픔을 채웠어요");
      case "repair": {
        const held = this.inv.held();
        if (!held?.dmg) return err("고칠 아이템을 손에 들어 주세요");
        delete held.dmg;
        this.inv.changed();
        this.events.inv();
        return ok("손에 든 아이템을 고쳤어요");
      }
      case "workbench":
      case "craft":
        this.openGui({ kind: "crafting" });
        return;
      case "summon": {
        const kind = (a[0] ?? "").replace(/^minecraft:/, "").toLowerCase() as MobKind;
        if (!(kind in MOBS)) return err(`몹 이름: ${Object.keys(MOBS).join(", ")}`);
        const x = this.coord(a[1], this.pos.x) ?? this.pos.x + this.lookDir().x * 2;
        const y = this.coord(a[2], this.pos.y) ?? this.pos.y;
        const z = this.coord(a[3], this.pos.z) ?? this.pos.z + this.lookDir().z * 2;
        this.addMob(kind, x, y, z, true);
        return ok(`${MOBS[kind].name}을(를) 소환했어요`);
      }
      case "setblock": {
        const x = this.coord(a[0], this.pos.x);
        const y = this.coord(a[1], this.pos.y);
        const z = this.coord(a[2], this.pos.z);
        const id = this.blockArg(a[3]);
        if (x === null || y === null || z === null || id === null) return err("사용법: /setblock <x> <y> <z> <블록>");
        if (!this.world.set(Math.floor(x), Math.floor(y), Math.floor(z), id, 0)) return err("불러오지 않은 곳이에요");
        this.afterChange(Math.floor(x), Math.floor(y), Math.floor(z));
        return ok("블록을 놓았어요");
      }
      case "fill": {
        const c = [0, 1, 2, 3, 4, 5].map((i) => this.coord(a[i], i % 3 === 0 ? this.pos.x : i % 3 === 1 ? this.pos.y : this.pos.z));
        const id = this.blockArg(a[6]);
        if (c.some((v) => v === null) || id === null) return err("사용법: /fill x1 y1 z1 x2 y2 z2 <블록> [hollow|outline|keep|replace <블록>]");
        const [x1, y1, z1, x2, y2, z2] = c.map((v) => Math.floor(v!)) as number[];
        const old1 = this.we.pos1;
        const old2 = this.we.pos2;
        this.we.pos1 = [x1!, y1!, z1!];
        this.we.pos2 = [x2!, y2!, z2!];
        if (this.we.volume() > 32768) {
          this.we.pos1 = old1;
          this.we.pos2 = old2;
          return err(`너무 넓어요 (${this.we.volume()}칸 > 32768칸)`);
        }
        const mode = a[7];
        const pick = () => id;
        const n =
          mode === "hollow" ? (this.we.set(() => 0), this.we.walls(pick, true)) :
          mode === "outline" ? this.we.walls(pick, true) :
          mode === "keep" ? this.we.replace(0, pick) :
          mode === "replace" && a[8] ? this.we.replace(this.blockArg(a[8]), pick) :
          this.we.set(pick);
        this.we.pos1 = old1;
        this.we.pos2 = old2;
        return ok(`${n}칸을 채웠어요`);
      }
      case "seed":
        return say(`시드: [${this.seed}]`, "#ffffff");
      case "locate": {
        const raw = (a[0] === "structure" ? a[1] : a[0]) ?? "";
        const k = raw.replace(/^minecraft:/, "").toLowerCase();
        const alias: Record<string, string> = { desert_pyramid: "pyramid", temple: "jungle_temple", witch_hut: "swamp_hut", pillager_outpost: "outpost", ocean_monument: "monument", fortress: "fortress", nether_fortress: "fortress" };
        const kind = alias[k] ?? k;
        let at: [number, number] | null = null;
        if (kind === "fortress") {
          const g = this.gen!.nether;
          const [nx, nz] = this.dim() === "nether" ? [this.pos.x, this.pos.z] : toNether(this.pos.x, this.pos.z);
          for (let r = 0; r <= 1200 && !at; r += 64)
            for (let t = 0; t < 16 && !at; t++) {
              const f = g.fortressNear(nx + Math.cos((t / 16) * Math.PI * 2) * r, nz + Math.sin((t / 16) * Math.PI * 2) * r);
              if (f) at = [Math.round((f.minX + f.maxX) / 2), Math.round((f.minZ + f.maxZ) / 2)];
            }
        } else at = this.gen!.structures.locate(kind, this.pos.x, this.pos.z);
        if (!at) return err(`가까운 곳에 '${raw}' 가 없어요 (village, pyramid, jungle_temple, igloo, swamp_hut, ruined_portal, mineshaft, stronghold, monument, shipwreck, ocean_ruin, outpost, well, fortress)`);
        return say(`가장 가까운 ${raw}: ${at[0]}, ~, ${at[1]} (${Math.round(Math.hypot(at[0] - this.pos.x, at[1] - this.pos.z))}칸)`, "#ffffff");
      }
      case "spawnpoint":
        this.spawn.copy(this.pos);
        this.bedSpawn = false;
        return ok("리스폰 지점을 여기로 정했어요");
      case "setworldspawn":
        this.worldSpawn.copy(this.pos);
        social?.({ t: "cfg", spawn: this.feet() });
        return ok("월드 스폰을 여기로 정했어요");
      case "spawn": {
        const s = this.worldSpawn;
        this.teleport(s.x, s.y, s.z);
        if (!this.multi || !this.multi.cfg?.spawn) this.pos.y = this.safeY(s.x, s.z);
        return ok("스폰으로 이동했어요");
      }
      case "back":
        if (!this.backPos) return err("돌아갈 곳이 없어요");
        this.teleport(this.backPos[0]!, this.backPos[1]!, this.backPos[2]!, this.backPos[3]);
        return ok("이전 위치로 돌아갔어요");
      case "top": {
        const y = this.safeY(this.pos.x, this.pos.z);
        this.teleport(this.pos.x, y, this.pos.z);
        return ok("맨 위로 올라왔어요");
      }
      case "sethome": {
        const n = (a[0] ?? "home").toLowerCase().slice(0, 24);
        if (!this.homes.has(n) && this.homes.size >= 10) return err("집은 10개까지 만들 수 있어요");
        this.homes.set(n, [this.pos.x, this.pos.y, this.pos.z, this.yaw]);
        this.save();
        return ok(`집 '${n}' 을(를) 정했어요`);
      }
      case "home": {
        const n = (a[0] ?? "home").toLowerCase();
        const h = this.homes.get(n) ?? (a[0] ? undefined : this.homes.values().next().value);
        if (!h) return err(this.homes.size ? `집 목록: ${[...this.homes.keys()].join(", ")}` : "집이 없어요 · /sethome 으로 정하세요");
        this.teleport(h[0]!, h[1]!, h[2]!, h[3]);
        return ok(`집 '${a[0] ?? "home"}' 으로 이동했어요`);
      }
      case "delhome": {
        const n = (a[0] ?? "home").toLowerCase();
        if (!this.homes.delete(n)) return err("그런 집이 없어요");
        this.save();
        return ok(`집 '${n}' 을(를) 지웠어요`);
      }
      case "homes":
        return say(this.homes.size ? `집: ${[...this.homes.keys()].join(", ")}` : "집이 없어요", "#ffffff");
      case "warps":
        return say(Object.keys(this.warps).length ? `워프: ${Object.keys(this.warps).join(", ")}` : "워프가 없어요", "#ffffff");
      case "warp": {
        const n = (a[0] ?? "").toLowerCase();
        const w = this.warps[n];
        if (!n) return this.command("warps");
        if (!w) return err("그런 워프가 없어요 · /warps");
        this.teleport(w[0]! + 0.5, w[1]!, w[2]! + 0.5, w[3]);
        return ok(`워프 '${n}' 으로 이동했어요`);
      }
      case "setwarp": {
        const n = (a[0] ?? "").toLowerCase();
        if (!/^[\p{L}\p{N}_-]{1,24}$/u.test(n)) return err("사용법: /setwarp <이름>");
        const p = [...this.feet(), Math.round(this.yaw * 100) / 100];
        if (social) social({ t: "warp", n, p });
        else {
          this.warps[n] = p;
          ok(`워프 '${n}' 을(를) 만들었어요`);
        }
        return;
      }
      case "delwarp": {
        const n = (a[0] ?? "").toLowerCase();
        if (social) social({ t: "warp", n, p: null });
        else {
          delete this.warps[n];
          ok(`워프 '${n}' 을(를) 지웠어요`);
        }
        return;
      }
      case "tpa":
      case "tpahere":
        if (!social) return err("멀티플레이에서만 쓸 수 있어요");
        if (!a[0]) return err(`사용법: /${name} <플레이어>`);
        return void social({ t: "tpa", to: a[0], here: name === "tpahere" ? 1 : 0 });
      case "tpaccept":
      case "tpdeny":
        if (!social) return err("멀티플레이에서만 쓸 수 있어요");
        return void social({ t: name === "tpaccept" ? "tpok" : "tpno" });
      case "msg":
      case "tell":
      case "w":
      case "r": {
        const to = name === "r" ? this.lastPm : a.shift();
        const m = a.join(" ");
        if (!to || !m) return err(name === "r" ? "답장할 사람이 없어요" : "사용법: /msg <플레이어> <말>");
        if (!social) return err("멀티플레이에서만 쓸 수 있어요");
        this.lastPm = to;
        return void social({ t: "pm", to, m });
      }
      case "me":
      case "say": {
        const m = a.join(" ");
        if (!m) return;
        const text = name === "me" ? `* ${this.myName} ${m}` : `[${this.myName}] ${m}`;
        if (social) social({ t: "chat", m: text.startsWith("*") ? `* ${m}` : m });
        else say(text, "#ffffff");
        return;
      }
      case "list": {
        const names = [this.myName, ...this.playerNames()];
        return say(`접속 중 ${names.length}명: ${names.join(", ")}`, "#ffffff");
      }
      case "ping":
        return say("퐁!", "#ffffff");
      case "pvp": {
        const on = a[0] === "on" || a[0] === "true" ? true : a[0] === "off" || a[0] === "false" ? false : !this.pvpOn;
        if (social) social({ t: "cfg", pvp: on });
        this.pvpOn = on;
        return ok(`PvP 를 ${on ? "켰어요" : "껐어요"}`);
      }
      case "rg":
      case "region":
        return this.regionCommand(a);
      case "gamerule": {
        const k = a[0] as keyof Rules | undefined;
        if (!k || !(k in this.rules)) return say(`규칙: ${Object.entries(this.rules).map(([r, v]) => `${r}=${v}`).join(", ")}`, "#ffffff");
        if (a[1] === undefined) return say(`${k} = ${this.rules[k]}`, "#ffffff");
        this.rules[k] = a[1] === "true";
        return ok(`${k} 을(를) ${this.rules[k]} 로 바꿨어요`);
      }
      case "difficulty": {
        const d = (a[0] ?? "") as Difficulty;
        if (!["peaceful", "easy", "normal", "hard"].includes(d)) return say(`난이도: ${this.difficulty}`, "#ffffff");
        this.difficulty = d;
        return ok(`난이도를 ${{ peaceful: "평화로움", easy: "쉬움", normal: "보통", hard: "어려움" }[d]} 으로 바꿨어요`);
      }
      default:
        return err(`알 수 없는 명령어예요: /${name} · /help 를 입력해 보세요`);
    }
  }

  private regionCommand(a: string[]) {
    const say = (t: string, c = "#aaaaaa") => this.chat(t, c);
    const err = (t: string) => this.chat(t, "#ff5555");
    const sub = (a[0] ?? "").toLowerCase();
    const n = (a[1] ?? "").toLowerCase();
    const social = this.multi?.send.social;
    const send = (r: Partial<WildRegion> | null) => {
      if (social) return social({ t: "rg", n, r });
      if (r === null) this.regions = this.regions.filter((x) => x.n !== n);
      else {
        const cur = this.regions.find((x) => x.n === n);
        const next: WildRegion = { n, a: r.a ?? cur!.a, b: r.b ?? cur!.b, on: this.myName, build: r.build ?? cur?.build ?? false, pvp: r.pvp ?? cur?.pvp ?? false, own: true };
        this.regions = [...this.regions.filter((x) => x.n !== n), next];
      }
      this.chat("보호 구역을 저장했어요", "#55ff55");
    };
    switch (sub) {
      case "define":
      case "create": {
        const box = this.we.box();
        if (!box || !n) return err("나무 도끼(//wand)로 두 점을 고른 뒤 /rg define <이름>");
        return send({ a: box[0], b: box[1], build: false, pvp: false });
      }
      case "redefine": {
        const box = this.we.box();
        if (!box || !n) return err("사용법: /rg redefine <이름>");
        return send({ a: box[0], b: box[1] });
      }
      case "remove":
      case "delete":
        if (!n) return err("사용법: /rg remove <이름>");
        return send(null);
      case "flag": {
        const flag = (a[2] ?? "").toLowerCase();
        const v = (a[3] ?? "").toLowerCase();
        if (!n || !["build", "pvp"].includes(flag) || !["allow", "deny"].includes(v)) return err("사용법: /rg flag <이름> <build|pvp> <allow|deny>");
        if (!this.regions.some((r) => r.n === n)) return err("그런 구역이 없어요");
        return send({ [flag]: v === "allow" });
      }
      case "list":
        return say(this.regions.length ? `구역: ${this.regions.map((r) => r.n).join(", ")}` : "보호 구역이 없어요", "#ffffff");
      case "info": {
        const r = n ? this.regions.find((x) => x.n === n) : this.regionAt(this.pos.x, this.pos.y, this.pos.z, () => true);
        if (!r) return say("여기는 보호 구역이 아니에요", "#ffffff");
        return say(`구역 '${r.n}' · ${r.a.join(",")} ~ ${r.b.join(",")} · 주인 ${r.on} · 건축 ${r.build ? "허용" : "금지"} · PvP ${r.pvp ? "허용" : "금지"}`, "#ffffff");
      }
      default:
        return err("사용법: /rg <define|redefine|remove|flag|list|info>");
    }
  }

  private weCommand(name: string, a: string[]) {
    const ok = (t: string) => this.chat(t, "#d36bff");
    const err = (t: string) => this.chat(t, "#ff5555");
    const we = this.we;
    const needSel = () => {
      if (!we.box()) {
        err("먼저 영역을 고르세요 (//wand 로 나무 도끼를 받아 좌클릭 · 우클릭)");
        return false;
      }
      return true;
    };
    const done = (n: number, what: string) => ok(n >= 0 ? `${n}칸을 ${what}` : "할 것이 없어요");
    switch (name) {
      case "wand":
        this.inv.add({ id: "wooden_axe", count: 1 });
        this.events.inv();
        return ok("나무 도끼: 좌클릭 = 첫 번째 지점 · 우클릭 = 두 번째 지점");
      case "pos1":
      case "pos2":
      case "hpos1":
      case "hpos2": {
        let p: Vec3 = this.feet();
        if (name.startsWith("h")) {
          const h = this.targetBlock();
          if (!h) return err("바라보는 블록이 없어요");
          p = [h.x, h.y, h.z];
        }
        if (name.endsWith("1")) we.pos1 = p;
        else we.pos2 = p;
        return ok(`${name.endsWith("1") ? "첫" : "두"} 번째 지점: (${p.join(", ")})`);
      }
      case "sel":
      case "desel":
        we.pos1 = null;
        we.pos2 = null;
        return ok("선택을 지웠어요");
      case "size":
        return needSel() ? ok(`선택 영역: ${we.volume()}칸 (${we.box()![0].join(",")} ~ ${we.box()![1].join(",")})`) : undefined;
      case "count": {
        if (!needSel()) return;
        const id = this.blockArg(a[0]);
        if (id === null) return err("사용법: //count <블록>");
        return ok(`${we.count(id)}칸`);
      }
      case "set":
      case "walls":
      case "faces":
      case "outline": {
        if (!needSel()) return;
        const p = this.patternArg(a[0]);
        if (!p) return err(`사용법: //${name} <블록>  (예: stone · 50%stone,50%dirt)`);
        if (we.volume() > 500_000) return err("너무 넓어요 (50만 칸까지)");
        return done(name === "set" ? we.set(p) : we.walls(p, name !== "walls"), "바꿨어요");
      }
      case "replace": {
        if (!needSel()) return;
        const from = a.length >= 2 ? this.blockArg(a[0]) : null;
        const p = this.patternArg(a.length >= 2 ? a[1] : a[0]);
        if (!p || (a.length >= 2 && from === null)) return err("사용법: //replace [바꿀 블록] <새 블록>");
        return done(we.replace(from, p), "바꿨어요");
      }
      case "copy":
      case "cut":
        if (!needSel()) return;
        return ok(`${we.copy(this.feet(), name === "cut")}칸을 ${name === "cut" ? "잘라" : "복사해"} 뒀어요`);
      case "paste": {
        const n = we.paste(this.feet(), a.includes("-a"));
        return n < 0 ? err("클립보드가 비었어요 · //copy 먼저") : done(n, "붙여 넣었어요");
      }
      case "rotate": {
        const deg = Number(a[0] ?? 90);
        return we.rotate(Math.round(deg / 90)) ? ok(`클립보드를 ${deg}° 돌렸어요`) : err("클립보드가 비었어요");
      }
      case "undo": {
        const n = we.undo();
        return n < 0 ? err("되돌릴 것이 없어요") : done(n, "되돌렸어요");
      }
      case "redo": {
        const n = we.redo();
        return n < 0 ? err("다시 할 것이 없어요") : done(n, "다시 했어요");
      }
      case "sphere":
      case "hsphere":
      case "cyl":
      case "hcyl":
      case "pyramid":
      case "hpyramid": {
        const p = this.patternArg(a[0]);
        const r = Math.min(64, Number(a[1]));
        if (!p || !(r > 0)) return err(`사용법: //${name} <블록> <반지름> ${name.includes("cyl") ? "[높이]" : ""}`);
        const at = this.feet();
        const hollow = name.startsWith("h");
        if (name.includes("sphere")) return done(we.sphere(at, r, p, hollow), "만들었어요");
        if (name.includes("cyl")) return done(we.cyl(at, r, Math.min(128, Number(a[2] ?? 1) || 1), p, hollow), "만들었어요");
        return done(we.pyramid(at, Math.round(r), p, hollow), "만들었어요");
      }
      case "expand": {
        if (!needSel()) return;
        if (a[0] === "vert") return we.expand(0, "vert") && ok("위아래 끝까지 늘렸어요");
        const n = Number(a[0]);
        if (!(n > 0)) return err("사용법: //expand <칸> [up|down|all]  · //expand vert");
        const dir = a[1] === "up" ? ([0, 1, 0] as Vec3) : a[1] === "down" ? ([0, -1, 0] as Vec3) : a[1] === "all" ? "all" : this.dirOfLook();
        we.expand(n, dir);
        return ok(`영역을 늘렸어요 (${we.volume()}칸)`);
      }
      case "move":
      case "stack": {
        if (!needSel()) return;
        const n = Math.max(1, Number(a[0] ?? 1) || 1);
        const dir = a[1] === "up" ? ([0, 1, 0] as Vec3) : a[1] === "down" ? ([0, -1, 0] as Vec3) : this.dirOfLook();
        return done(name === "move" ? we.move(n, dir) : we.stack(Math.min(64, n), dir), name === "move" ? "옮겼어요" : "쌓았어요");
      }
      case "drain": {
        const r = Math.min(32, Number(a[0] ?? 8) || 8);
        return done(we.drain(this.feet(), r, (id) => !!BLOCKS[id]!.liquid), "비웠어요");
      }
      case "up": {
        const n = Math.max(1, Number(a[0] ?? 1) || 1);
        const [x, y, z] = this.feet();
        if (y + n > H - 2) return err("너무 높아요");
        this.world.set(x, y + n - 1, z, bidOf("glass"));
        this.teleport(x + 0.5, y + n, z + 0.5);
        return ok("유리 위로 올라왔어요");
      }
      default:
        return err(`알 수 없는 월드에딧 명령어: //${name}`);
    }
  }

  /* ───────────── 멀티: 채팅 · 순간 이동 · 설정 ───────────── */

  onSocialChat(n: string | null, m: string) {
    if (n === null) this.chat(m, "#ffff55");
    else this.chat(`<${n}> ${m}`);
  }
  onPm(from: string | null, to: string | null, m: string) {
    if (from) {
      this.lastPm = from;
      this.chat(`${from} 님의 귓속말: ${m}`, "#aaaaaa");
    } else this.chat(`${to} 님에게 귓속말: ${m}`, "#aaaaaa");
  }
  onTpa(from: string, here: boolean) {
    this.chat(here ? `${from} 님이 자기에게 오라고 요청했어요` : `${from} 님이 나에게 오고 싶어 해요`, "#ffaa00");
    this.chat("/tpaccept 로 수락 · /tpdeny 로 거절 (2분)", "#ffaa00");
  }
  onTpGo(p: number[], n: string) {
    if (p[1] === undefined || p[1] < -100) return this.chat("상대 위치를 아직 모르겠어요", "#ff5555");
    this.teleport(p[0]!, p[1]!, p[2]!, p[3]);
    this.chat(`${n} 님에게 이동했어요`, "#55ff55");
  }
  setWarps(w: Record<string, number[]>) {
    this.warps = w;
  }
  setRegions(r: WildRegion[]) {
    this.regions = r;
  }
  setCfg(c: WildCfg) {
    this.pvpOn = c.pvp;
    if (this.multi) {
      this.multi.t0 = c.t0;
      this.multi.cfg = c;
    }
    if (c.spawn) this.worldSpawn.set(c.spawn[0] + 0.5, c.spawn[1], c.spawn[2] + 0.5);
  }

  /* ───────────── 그리기 ───────────── */

  private buildHand() {
    const arm = buildFirstPersonArm(this.skin, this.armMats as unknown as THREE.MeshLambertMaterial[]);
    arm.scale.setScalar(0.8);
    arm.name = "arm";
    this.hand.add(arm);
    this.hand.position.set(0.42, -0.42, -0.3);
    this.hand.rotation.set(0.12, 0.32, -0.08);
    this.camera.add(this.hand);
    this.handL.position.set(-0.42, -0.42, -0.3);
    this.camera.add(this.handL);
    const rig = buildSteve(this.skin, this.steveMats);
    this.steve = { root: rig.root, limbs: rig.limbs };
    this.steveHolder.add(rig.root);
    this.steveHolder.visible = false;
    this.scene.add(this.steveHolder);
  }

  private loadSkin(url: string) {
    new THREE.ImageLoader().load(url, (img) => {
      if (this.disposed || img.width !== 64 || (img.height !== 64 && img.height !== 32)) return;
      const c = document.createElement("canvas");
      c.width = 64;
      c.height = 64;
      const g = c.getContext("2d")!;
      g.drawImage(img, 0, 0);
      const tex = new THREE.CanvasTexture(c);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      this.skin = tex;
      for (const m of [...this.armMats, ...this.steveMats]) {
        m.map = tex;
        m.needsUpdate = true;
      }
    });
  }

  private updateHeld() {
    const stackKey = (s: Stack | null) => (s ? `${s.id}${s.ench ? "*" : ""}` : "");
    const isCube = (id: string) => {
      const b = heldPixels(id).block;
      return b !== null && CUBE_SHAPES.has(BLOCKS[b]!.shape);
    };
    /* 1인칭: 오른손 (빈손이면 팔), 왼손은 아이템만 */
    for (const off of [false, true]) {
      const s = off ? this.inv.offhand : this.inv.held();
      const key = stackKey(s);
      if (key === (off ? this.heldKeyL : this.heldKey)) continue;
      const group = off ? this.handL : this.hand;
      const old = off ? this.heldMeshL : this.heldMesh;
      if (old) {
        group.remove(old);
        disposeObj(old);
      }
      let mesh: THREE.Object3D | null = null;
      if (s) {
        const m = (off ? -1 : 1) as 1 | -1;
        mesh = itemMesh(s.id, true, Boolean(s.ench));
        if (s.id === "shield") {
          mesh.position.set(0.02 * m, -0.02, -0.42);
          mesh.rotation.set(0, 0.25 * -m, 0);
        } else if (isCube(s.id)) {
          mesh.position.set(0.05 * m, 0.02, -0.38);
          mesh.rotation.set(0.1, 0.75 * m, 0);
        } else {
          mesh.position.set(0.02 * m, 0.15, -0.42);
          mesh.rotation.set(0, -1.2 * m, 0.2 * m);
          if (off) mesh.scale.x = -1;
        }
        group.add(mesh);
      }
      if (off) {
        this.heldKeyL = key;
        this.heldMeshL = mesh;
      } else {
        this.heldKey = key;
        this.heldMesh = mesh;
        const arm = this.hand.getObjectByName("arm");
        if (arm) arm.visible = !s;
      }
    }
    /* 3인칭: 캐릭터 손에 쥐여 준다 */
    if (!this.steve) return;
    for (const off of [false, true]) {
      const s = off ? this.inv.offhand : this.inv.held();
      const key = stackKey(s);
      if (key === (off ? this.tpKeyL : this.tpKey)) continue;
      const arm = off ? this.steve.limbs.armL : this.steve.limbs.armR;
      const old = off ? this.tpHeldL : this.tpHeld;
      if (old) {
        arm.remove(old);
        disposeObj(old);
      }
      let mesh: THREE.Object3D | null = null;
      if (s) {
        mesh = itemMesh(s.id, false, Boolean(s.ench));
        if (s.id === "shield") {
          mesh.position.set(off ? 0.12 : -0.12, -0.5, 0.12);
          mesh.scale.setScalar(0.75);
        } else if (isCube(s.id)) {
          mesh.position.set(0, -0.72, 0.12);
          mesh.scale.setScalar(0.6);
          mesh.rotation.set(0.2, 0.75, 0);
        } else {
          mesh.position.set(0, -0.66, 0.16);
          mesh.rotation.set(Math.PI / 4, -Math.PI / 2, 0, "XYZ");
          mesh.scale.setScalar(0.8);
        }
        arm.add(mesh);
      }
      if (off) {
        this.tpKeyL = key;
        this.tpHeldL = mesh;
      } else {
        this.tpKey = key;
        this.tpHeld = mesh;
      }
    }
  }

  daylight() {
    if (this.mode === "mine") return 0;
    const dim = this.dim();
    if (dim === "nether") return 0.27;
    if (dim === "end") return 0.55;
    const sun = Math.sin(this.time * Math.PI * 2);
    return Math.max(0.27, Math.min(1, sun * 2.2 + 0.55));
  }

  private updateSky() {
    if (this.mode === "mine") return;
    const dim = this.dim();
    this.clouds.visible = dim === "overworld";
    this.skyGroup.visible = dim === "overworld";
    if (dim !== "overworld") {
      const col = new THREE.Color(dim === "nether" ? 0x3a0e08 : 0x140c1c);
      const near = dim === "nether" ? 14 : this.renderDist * 16 * 0.62;
      const far = dim === "nether" ? this.renderDist * 16 * 0.75 : this.renderDist * 16 * 0.95;
      this.mats.uniforms.uFogNear.value = this.headInWater ? 2 : near;
      this.mats.uniforms.uFogFar.value = this.headInWater ? 18 : far;
      this.mats.uniforms.uMinLight.value = dim === "nether" ? 0.42 : 0.3;
      this.scene.background = col;
      const sceneFog = this.scene.fog as THREE.Fog;
      sceneFog.color.copy(col);
      sceneFog.near = this.mats.uniforms.uFogNear.value;
      sceneFog.far = this.mats.uniforms.uFogFar.value;
      this.mats.uniforms.uFogColor.value.copy(col).convertLinearToSRGB();
      this.mats.uniforms.uDaylight.value = this.daylight();
      return;
    }
    this.mats.uniforms.uMinLight.value = this.baseMinLight;
    const t = this.time;
    const wet = this.weather === "clear" ? 0 : this.weather === "rain" ? 0.35 : 0.55;
    const sun = Math.sin(t * Math.PI * 2);
    const day = this.daylight();
    const dayCol = new THREE.Color(0x7ba4ff);
    const nightCol = new THREE.Color(0x0a0e1c);
    const sunset = new THREE.Color(0xf08a4a);
    const sky = nightCol.clone().lerp(dayCol, (day - 0.27) / 0.73);
    const dusk = Math.max(0, 1 - Math.abs(sun) * 5);
    const fog = sky.clone().lerp(new THREE.Color(0xc8dcff), 0.35 * day).lerp(sunset, dusk * 0.45);
    if (this.headInWater) {
      fog.set(0x1a3a8a).multiplyScalar(Math.max(0.3, day));
      this.mats.uniforms.uFogNear.value = 2;
      this.mats.uniforms.uFogFar.value = 18;
    } else {
      this.mats.uniforms.uFogNear.value = this.renderDist * 16 * 0.62;
      this.mats.uniforms.uFogFar.value = this.renderDist * 16 * 0.95;
    }
    this.scene.background = sky.lerp(sunset, dusk * 0.25);
    // 지형 셰이더와 같은 안개를 몹 · 아이템에도 — 안 그러면 지형이 안개에 묻힌 먼 곳에서 몹만 떠 보인다
    const sceneFog = this.scene.fog as THREE.Fog;
    sceneFog.color.copy(fog);
    sceneFog.near = this.mats.uniforms.uFogNear.value;
    sceneFog.far = this.mats.uniforms.uFogFar.value;
    // 셰이더는 sRGB 값 그대로 쓰므로 선형 색을 되돌려 넘긴다
    this.mats.uniforms.uFogColor.value.copy(fog).convertLinearToSRGB();
    if (wet) {
      const grey = new THREE.Color(0x5a6270).multiplyScalar(Math.max(0.25, day));
      (this.scene.background as THREE.Color).lerp(grey, wet * 1.4);
      sceneFog.color.lerp(grey, wet * 1.4);
      this.mats.uniforms.uFogColor.value.copy(sceneFog.color).convertLinearToSRGB();
    }
    this.mats.uniforms.uDaylight.value = day * (1 - wet * 0.45) + this.flashT * 2;
    this.skyGroup.position.copy(this.camera.position);
    const ang = t * Math.PI * 2;
    this.sun.position.set(0, Math.sin(ang) * 300, Math.cos(ang) * -300).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.2);
    this.sun.lookAt(this.camera.position);
    this.moon.position.copy(this.sun.position).multiplyScalar(-1);
    this.moon.lookAt(this.camera.position);
    this.sun.position.add(this.camera.position).sub(this.skyGroup.position);
    (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - (day - 0.27) * 3);
    this.clouds.position.set(this.camera.position.x, 120, this.camera.position.z);
    const cm = this.clouds.material as THREE.MeshBasicMaterial;
    cm.map!.offset.set((this.camera.position.x / 1600 + this.time * 2) % 1, -this.camera.position.z / 1600);
    cm.color.setScalar(Math.max(0.12, day * (1 - wet * 0.5)));
  }

  /** 야간 투시 · 실명 · 어둠 */
  private statusVisuals() {
    const u = this.mats.uniforms;
    if (this.effects.has("night_vision") && this.mode === "wild") u.uMinLight.value = Math.max(u.uMinLight.value, 0.82);
    const blind = this.effects.has("blindness");
    const dark = this.effects.get("darkness");
    if (blind || dark) {
      const far = blind ? 6 : 10 + Math.sin(performance.now() / 600) * 4;
      u.uFogNear.value = 1;
      u.uFogFar.value = far;
      u.uFogColor.value.set(0, 0, 0);
      const f = this.scene.fog as THREE.Fog;
      f.color.set(0, 0, 0);
      f.near = 1;
      f.far = far;
      this.scene.background = new THREE.Color(0);
    }
  }

  private render(dt: number) {
    const eye = this.eyePos();
    const dir = this.lookDir();
    const third = this.viewMode !== 0;
    if (third) {
      // 1: 뒤에서 · 2: 앞에서 나를 본다 (벽에 막히면 당겨 온다)
      const sgn = this.viewMode === 1 ? -1 : 1;
      let d = 4;
      for (let t = 0.3; t <= 4; t += 0.1) {
        const p = eye.clone().addScaledVector(dir, sgn * t);
        if (isOpaque(this.world.get(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)))) {
          d = Math.max(0.3, t - 0.3);
          break;
        }
      }
      this.camera.position.copy(eye).addScaledVector(dir, sgn * d);
      this.camera.lookAt(eye);
    } else {
      this.camera.position.copy(eye);
      if (this.hurtT > 0) this.camera.position.y -= Math.sin(this.hurtT * 20) * 0.03;
      this.camera.lookAt(eye.clone().add(dir));
    }
    if (this.effects.has("nausea")) this.camera.rotateZ(Math.sin(performance.now() / 500) * 0.12);
    const fovWant = 70 + (this.sprinting ? 8 : 0) - (this.bowT > 0 ? Math.min(1, this.bowT) * 12 : 0);
    if (Math.abs(this.camera.fov - fovWant) > 0.05) {
      this.camera.fov += (fovWant - this.camera.fov) * Math.min(1, dt * 10);
      this.camera.updateProjectionMatrix();
      this.syncParticleScale();
    }
    if (this.hurtT > 0) this.camera.rotateZ(Math.sin(this.hurtT * 25) * 0.04);

    /* 손 */
    this.hand.visible = !third && !this.dead;
    this.handL.visible = !third && !this.dead;
    this.updateHeld();
    const [s, b] = this.world.lightAt(Math.floor(eye.x), Math.floor(eye.y), Math.floor(eye.z));
    const br = brightness(Math.max((s / 15) * this.daylight(), b / 15), this.mats.uniforms.uMinLight.value);
    for (const m of this.armMats) m.color.setScalar(br);
    this.ambient.intensity = br * 2.4;
    const glint = 0.15 + 0.08 * Math.sin(performance.now() / 260);
    const shade = (root: THREE.Object3D | null, light: number) =>
      root?.traverse((o) => {
        const mm = (o as THREE.Mesh).material;
        if (!mm || o.name === "arm") return;
        for (const mt of Array.isArray(mm) ? mm : [mm]) {
          if (!(mt as THREE.MeshBasicMaterial).isMeshBasicMaterial) continue;
          if (o.name === "glint") {
            mt.opacity = glint;
            continue;
          }
          const base = mt.userData.base as THREE.Color | undefined;
          if (base) (mt as THREE.MeshBasicMaterial).color.setRGB(base.r * light, base.g * light, base.b * light);
          else (mt as THREE.MeshBasicMaterial).color.setScalar(light);
        }
      });
    shade(this.hand, br);
    shade(this.handL, br);
    this.swingT = Math.max(0, this.swingT - dt);
    // 마인크래프트 손 휘두르기 곡선 (ItemInHandRenderer)
    const p = this.swingT > 0 ? 1 - this.swingT / 0.3 : 0;
    const sq = Math.sqrt(p);
    const swH = Math.sin(sq * Math.PI);
    const swG = Math.sin(p * p * Math.PI);
    const speed = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / WALK) * (this.onGround ? 1 : 0.2);
    const bob = Math.sin(performance.now() / 120) * 0.02 * speed;
    const eat = this.eatT > 0 ? Math.sin(this.eatT * 18) * 0.04 : 0;
    const usingL = this.useOff && (this.eatT > 0 || this.bowT > 0);
    const eatR = this.eatT > 0 && !usingL;
    this.hand.position.set(
      0.42 + bob - 0.24 * swH - (eatR ? 0.2 : 0),
      -0.42 - Math.abs(bob) + (eatR ? eat + 0.12 : 0) + 0.12 * Math.sin(sq * Math.PI * 2),
      -0.3 - 0.12 * Math.sin(p * Math.PI),
    );
    this.hand.rotation.set(0.12 - swH * 1.1, 0.32 - swG * 0.35 + (eatR ? 0.6 : 0), -0.08 - swH * 0.35);
    // 방패를 들면 화면 가운데로 올린다
    const blockR = this.blocking && !this.blockingOff;
    const blockL = this.blocking && this.blockingOff;
    if (blockR) this.hand.position.set(0.22, -0.28, -0.3);
    this.handL.position.set(-0.42 - bob + (usingL && this.eatT > 0 ? 0.2 : 0) + (blockL ? 0.2 : 0), -0.42 - Math.abs(bob) + (usingL ? eat + 0.12 : 0) + (blockL ? 0.14 : 0), -0.3);
    this.handL.rotation.set(0.12, -0.32 - (usingL && this.eatT > 0 ? 0.6 : 0), 0.08);

    /* 3인칭 캐릭터 (F5) */
    if (this.steve) {
      this.steveHolder.visible = third && !this.dead;
      if (third) {
        this.steveHolder.position.copy(this.pos);
        this.steveHolder.rotation.y = this.yaw + Math.PI;
        const l = this.steve.limbs;
        poseSteve(l, {
          t: performance.now() / 1000,
          walk: (performance.now() / 1000) * Math.hypot(this.vel.x, this.vel.z) * 0.9,
          speed: Math.hypot(this.vel.x, this.vel.z) / 4.3,
          swing: this.swingT > 0 ? this.swingT * 0.9 : 0,
          pitch: -this.pitch,
          air: this.onGround ? 0 : 0.5,
          sneak: this.sneakT,
        });
        // 무언가 들고 있으면 팔을 살짝 앞으로 (마인크래프트 자세)
        if (this.inv.held() && this.swingT <= 0) l.armR.rotation.x = l.armR.rotation.x * 0.5 - 0.31;
        if (this.inv.offhand) l.armL.rotation.x = l.armL.rotation.x * 0.5 - 0.31;
        if (this.bowT > 0) {
          l.armR.rotation.set(-Math.PI / 2 + this.pitch, -0.1, 0);
          l.armL.rotation.set(-Math.PI / 2 + this.pitch, 0.5, 0);
        }
        if (this.eatT > 0) (usingL ? l.armL : l.armR).rotation.set(-1.2 + Math.sin(this.eatT * 18) * 0.1, usingL ? 0.4 : -0.4, 0);
        if (blockR) l.armR.rotation.set(-0.95, -0.5, 0);
        if (blockL) l.armL.rotation.set(-0.95, 0.5, 0);
        for (const m of this.steveMats) m.color.setScalar(br);
        shade(this.tpHeld, br);
        shade(this.tpHeldL, br);
      }
    }

    /* 선택 테두리 */
    const hit = this.inputOn && !this.dead && this.gameMode !== "spectator" ? this.targetBlock() : null;
    if (this.gameMode === "spectator") this.hand.visible = false;
    if (hit) {
      this.outline.visible = true;
      this.outline.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    } else this.outline.visible = false;

    this.mats.uniforms.uTime.value = performance.now() / 1000;
    this.updateShadow();
    this.renderer.render(this.scene, this.camera);
  }

  private updateShadow() {
    const u = this.mats.uniforms;
    if (!this.shadow || this.dim() !== "overworld") {
      u.uShadowStr.value = 0;
      return;
    }
    const ang = this.time * Math.PI * 2;
    const el = Math.sin(ang);
    const str = THREE.MathUtils.smoothstep(el, 0.03, 0.22) * (this.headInWater ? 0.2 : 0.4);
    u.uShadowStr.value = str;
    if (str <= 0) return;
    // 모바일은 그림자 맵을 두 프레임에 한 번 갱신 (맵이 월드 좌표라 지형 그림자는 그대로 맞는다)
    if (this.touch && this.shadowFrame++ % 2 === 1) return;
    SUN_DIR.set(0, el, -Math.cos(ang)).applyAxisAngle(Y_AXIS, 0.2).normalize();
    u.uSunDir.value.copy(SUN_DIR);
    if (this.steveHolder.visible) markCasters(this.steveHolder);
    if (this.remotes) markCasters(this.remotes.group);
    this.shadow.update(this.renderer, this.scene, this.pos, SUN_DIR, SUN_AXIS, u);
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.syncParticleScale();
  }

  /* ───────────── 루프 ───────────── */

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    if (now - this.last < FRAME_MIN_MS) return;
    let dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.frames++;
    this.fpsT += dt;
    if (this.fpsT >= 1) {
      this.fps = this.frames;
      this.frames = 0;
      this.fpsT = 0;
    }

    this.updateChunks();
    const pc = this.world.chunkAt(this.pos.x, this.pos.z);
    const ready = pc && !pc.dirty;
    if (this.mode === "wild" && this.rules.doDaylightCycle) this.time = this.multi ? this.sharedTime() : (this.time + dt / DAY_SECONDS) % 1;
    if (pc && !pc.dirty && this.needSettle && this.world.hasNeighbors(pc.cx, pc.cz)) {
      this.needSettle = false;
      this.settleSpawn();
    }
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.invulnT = Math.max(0, this.invulnT - dt);
    this.attackCharge += dt;

    if (ready) {
      while (dt > 0) {
        const step = Math.min(dt, 1 / 60);
        this.stepPlayer(step);
        dt -= step;
      }
    }
    const fdt = Math.min(0.05, (now - (this.lastWorld || now)) / 1000) || 0.016;
    this.lastWorld = now;
    this.updateBreaking(fdt);
    this.updateUse(fdt);
    this.updateMobs(fdt);
    this.spawnHostiles(fdt);
    this.updateDrops(fdt);
    this.particles.update(fdt);
    this.updateArrows(fdt);
    this.updateOrbs(fdt);
    this.updateTnts(fdt);
    this.updateSpawners(fdt);
    this.updateFireballs(fdt);
    this.updateThrown(fdt);
    this.updateCarts(fdt);
    this.updateDimension(fdt);
    this.rs.tick(fdt);
    this.worldTime += fdt;
    this.tickStatus(fdt);
    this.updateWeather(fdt);
    if (this.mode === "wild") this.layEggs(fdt);
    this.tickEffects(fdt);
    this.updateLiquids();
    this.randomTicks();
    this.tickFurnaces(fdt);
    this.tickMulti(fdt);
    this.updateSky();
    this.statusVisuals();
    this.render(fdt);

    this.hudT -= fdt;
    if (this.hudT <= 0) {
      this.hudT = 0.1;
      this.events.hud(this.hud());
    }
    this.saveT += fdt;
    if (this.saveT > 15) {
      this.saveT = 0;
      this.save();
    }
  };
  private lastWorld = 0;

  private hud(): HudState {
    const hit = this.targetBlock();
    const deg = ((((-this.yaw * 180) / Math.PI) % 360) + 360) % 360;
    const facing = deg < 45 || deg >= 315 ? "북쪽 (−Z)" : deg < 135 ? "동쪽 (+X)" : deg < 225 ? "남쪽 (+Z)" : "서쪽 (−X)";
    const [s, b] = this.world.lightAt(Math.floor(this.pos.x), Math.floor(this.pos.y + 0.5), Math.floor(this.pos.z));
    return {
      hp: this.hp,
      food: this.food,
      air: this.air,
      armor: this.inv.armorPoints().def,
      pos: [this.pos.x, this.pos.y, this.pos.z],
      biome: !this.gen ? "광산" : this.dim() === "nether" ? (this.gen.nether.fortressNear(this.pos.x, this.pos.z) ? "네더 요새" : "네더 황무지") : this.dim() === "end" ? "디 엔드" : this.gen.biomeAt(Math.floor(this.pos.x), Math.floor(this.pos.z)).name,
      facing,
      time: this.time,
      fps: this.fps,
      chunks: this.world.chunks.size,
      light: Math.max(Math.round(s * this.daylight()), b),
      underwater: this.headInWater,
      dead: this.dead,
      breaking: this.breakCell ? Math.max(0, this.breakProgress) : 0,
      target: hit ? BLOCKS[hit.id]!.name : null,
      mobs: this.mobs.length,
      sneaking: this.sneaking,
      sprinting: this.sprinting,
      xpLevel: this.xpLevel,
      xpProgress: this.xpProg,
      absorb: this.absorb,
      heldInfo: this.heldInfo(),
      blocking: this.blocking,
      dim: this.mode === "wild" ? DIM_NAME[this.dim()] : "광산",
      boss: this.bossBar(),
      gameMode: this.gameMode,
      flying: this.flying,
      effects: [...this.effects].map(([k, a]) => ({ key: k, name: EFFECT.get(k)!.name, amp: a.amp, t: a.t, color: EFFECT.get(k)!.color })),
    };
  }

  private bossBar(): HudState["boss"] {
    if (this.dim() !== "end") return null;
    const d = this.mobs.find((m) => m.kind === "ender_dragon" && m.deadT <= 0);
    return d ? { name: d.spec.name, frac: Math.max(0, d.hp / d.spec.hp) } : null;
  }

  /** 나침반·시계를 들면 액션바에 정보를 보여 준다 */
  private heldInfo(): string | null {
    const ids = [this.inv.held()?.id, this.inv.offhand?.id];
    if (ids.includes("compass")) {
      const dx = this.spawn.x - this.pos.x;
      const dz = this.spawn.z - this.pos.z;
      const dist = Math.round(Math.hypot(dx, dz));
      if (dist < 2) return "🧭 스폰 지점이에요";
      const look = this.lookDir();
      const rel = Math.atan2(look.x * dz - look.z * dx, look.x * dx + look.z * dz);
      const arrows = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];
      const i = (Math.round((rel / (Math.PI * 2)) * 8) + 8) % 8;
      return `🧭 스폰까지 ${arrows[i]} ${dist}칸`;
    }
    if (ids.includes("clock")) {
      const mins = Math.floor((((this.time * 24 + 6) % 24) * 60));
      const hh = Math.floor(mins / 60);
      const mm = mins % 60;
      const night = hh < 6 || hh >= 19;
      return `${night ? "🌙" : "☀️"} ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    }
    return null;
  }

  dispose() {
    this.save();
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    for (const f of this.cleanup) f();
    for (let i = this.mobs.length - 1; i >= 0; i--) this.removeMob(i);
    for (const d of this.drops) this.removeDrop(d);
    for (const o of this.orbs) this.scene.remove(o.sprite);
    for (const t of this.tnts) disposeObj(t.mesh);
    if (this.heldMesh) disposeObj(this.heldMesh);
    if (this.heldMeshL) disposeObj(this.heldMeshL);
    this.remotes?.dispose();
    this.particles.dispose();
    this.world.dispose();
    this.shadow?.dispose();
    this.shadowStub.depthTexture?.dispose();
    this.shadowStub.dispose();
    this.mats.solid.dispose();
    this.mats.water.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

/* ───────────── 도우미 ───────────── */

function bidOf(key: string) {
  return BLOCKS.find((b) => b.key === key)!.id;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const SUN_DIR = new THREE.Vector3();
/** 태양 궤도(YZ 평면을 Y 축으로 0.2 돌린 면)의 회전축 */
const SUN_AXIS = new THREE.Vector3(Math.cos(0.2), 0, -Math.sin(0.2));

function brightness(l: number, min: number) {
  const f = l / (4 - 3 * l);
  return Math.max(min, f + (1 - Math.pow(1 - f, 4) - f) * 0.6);
}

function lerpAngle(a: number, b: number, t: number) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * t;
}

function rayBox(o: THREE.Vector3, d: THREE.Vector3, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number | null {
  let tmin = 0;
  let tmax = Infinity;
  const os = [o.x, o.y, o.z];
  const ds = [d.x, d.y, d.z];
  const lo = [x0, y0, z0];
  const hi = [x1, y1, z1];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(ds[a]!) < 1e-9) {
      if (os[a]! < lo[a]! || os[a]! > hi[a]!) return null;
      continue;
    }
    let t0 = (lo[a]! - os[a]!) / ds[a]!;
    let t1 = (hi[a]! - os[a]!) / ds[a]!;
    if (t0 > t1) [t0, t1] = [t1, t0];
    tmin = Math.max(tmin, t0);
    tmax = Math.min(tmax, t1);
    if (tmin > tmax) return null;
  }
  return tmin;
}

function canvasTex(px: Uint8ClampedArray) {
  const c = document.createElement("canvas");
  c.width = T;
  c.height = T;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(px), T, T), 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const tileTexCache = new Map<string, THREE.Texture>();
function tileTexture(name: string) {
  let t = tileTexCache.get(name);
  if (!t) {
    t = canvasTex(tilePixels(name));
    tileTexCache.set(name, t);
  }
  return t;
}
const DROP_CUBE = new THREE.BoxGeometry(0.25, 0.25, 0.25);
const FACE_SHADE = [0.6, 0.6, 1, 0.5, 0.8, 0.8];
const CUBE_SHAPES = new Set(["cube", "cactus", "farmland"]);

/** 떨어진 아이템: 블록은 작은 정육면체, 나머지는 납작한 그림 */
function dropMesh(id: string): { obj: THREE.Mesh; mats: THREE.MeshBasicMaterial[] } {
  const { px, block } = heldPixels(id);
  const def = block !== null ? BLOCKS[block]! : null;
  if (def && CUBE_SHAPES.has(def.shape)) {
    const tint = def.tint ? new THREE.Color(def.tint === "grass" ? 0x91bd59 : 0x77ab2f).convertSRGBToLinear() : null;
    const mats = def.faces.map((f, i) => {
      const m = new THREE.MeshBasicMaterial({ map: tileTexture(f), transparent: Boolean(def.cutout), alphaTest: 0.3 });
      const base = new THREE.Color().setScalar(FACE_SHADE[i]!);
      if (tint && (!def.tintTop || i === 2)) base.multiply(tint);
      m.userData.base = base;
      return m;
    });
    return { obj: new THREE.Mesh(DROP_CUBE, mats), mats };
  }
  let geo = dropGeoCache.get(id);
  if (!geo) {
    geo = extrudeSprite(px, 0.5);
    dropGeoCache.set(id, geo);
  }
  const m = new THREE.MeshBasicMaterial({ vertexColors: true });
  m.userData.base = new THREE.Color(1, 1, 1);
  return { obj: new THREE.Mesh(geo, m), mats: [m] };
}
const dropGeoCache = new Map<string, THREE.BufferGeometry>();

let orbTex: THREE.Texture | null = null;
/** 경험치 구슬: 마크처럼 연두 · 노랑으로 반짝이는 작은 픽셀 구슬 */
function orbMaterial() {
  if (!orbTex) {
    const c = document.createElement("canvas");
    c.width = 8;
    c.height = 8;
    const g = c.getContext("2d")!;
    const rows = ["..1111..", ".1aabb1.", "1aaaabb1", "1aaccab1", "1abccaa1", "1bbaaaa1", ".1bbaa1.", "..1111.."];
    const pal: Record<string, string> = { "1": "#3d6b00", a: "#c4f53d", b: "#7cc61d", c: "#fbff9e" };
    rows.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (!pal[ch]) return;
        g.fillStyle = pal[ch]!;
        g.fillRect(x, y, 1, 1);
      }),
    );
    orbTex = new THREE.CanvasTexture(c);
    orbTex.magFilter = THREE.NearestFilter;
    orbTex.minFilter = THREE.NearestFilter;
    orbTex.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.SpriteMaterial({ map: orbTex, transparent: true, alphaTest: 0.3, fog: false });
}

/**
 * 마인크래프트 손 아이템: 16×16 그림을 1픽셀 두께로 뽑아 올린 입체.
 * 정점 색으로 그려서 밝기는 material.color 로 곱한다.
 */
function extrudeSprite(px: Uint8ClampedArray, size: number) {
  const pos: number[] = [];
  const col: number[] = [];
  const idxs: number[] = [];
  const s = size / T;
  const th = s;
  const alpha = (x: number, y: number) => x >= 0 && y >= 0 && x < T && y < T && px[(y * T + x) * 4 + 3]! > 76;
  const quad = (pts: number[][], r: number, g: number, b: number) => {
    const base = pos.length / 3;
    for (const p of pts) {
      pos.push(p[0]!, p[1]!, p[2]!);
      col.push(r, g, b);
    }
    idxs.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      if (!alpha(x, y)) continue;
      const i = (y * T + x) * 4;
      const lin = (v: number) => Math.pow(v / 255, 2.2);
      const r = lin(px[i]!);
      const g = lin(px[i + 1]!);
      const b = lin(px[i + 2]!);
      const x0 = (x - T / 2) * s;
      const x1 = x0 + s;
      const y1 = (T / 2 - y) * s;
      const y0 = y1 - s;
      const zf = th / 2;
      const zb = -th / 2;
      quad([[x0, y0, zf], [x1, y0, zf], [x1, y1, zf], [x0, y1, zf]], r, g, b);
      quad([[x1, y0, zb], [x0, y0, zb], [x0, y1, zb], [x1, y1, zb]], r * 0.8, g * 0.8, b * 0.8);
      if (!alpha(x - 1, y)) quad([[x0, y0, zb], [x0, y0, zf], [x0, y1, zf], [x0, y1, zb]], r * 0.7, g * 0.7, b * 0.7);
      if (!alpha(x + 1, y)) quad([[x1, y0, zf], [x1, y0, zb], [x1, y1, zb], [x1, y1, zf]], r * 0.7, g * 0.7, b * 0.7);
      if (!alpha(x, y - 1)) quad([[x0, y1, zf], [x1, y1, zf], [x1, y1, zb], [x0, y1, zb]], r * 0.9, g * 0.9, b * 0.9);
      if (!alpha(x, y + 1)) quad([[x0, y0, zb], [x1, y0, zb], [x1, y0, zf], [x0, y0, zf]], r * 0.6, g * 0.6, b * 0.6);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idxs);
  return geo;
}

/** 방패: 나무 판에 철 테두리 (12×22 픽셀 판) */
function shieldMesh(fp: boolean) {
  const front = canvasTex(spriteOr("shield"));
  const wood = new THREE.MeshBasicMaterial({ color: 0x8a6436, depthTest: !fp });
  const face = new THREE.MeshBasicMaterial({ map: front, depthTest: !fp, transparent: true, alphaTest: 0.3 });
  const g = new THREE.Group();
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.05), [wood, wood, wood, wood, face, wood]);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.1), wood);
  handle.position.z = -0.07;
  g.add(board, handle);
  for (const m of [board, handle]) {
    m.renderOrder = fp ? 60 : 0;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mt of mats) mt.userData.base = new THREE.Color(mt === wood ? 0x8a6436 : 0xffffff).convertSRGBToLinear();
  }
  return g;
}

function spriteOr(key: string) {
  return heldPixels(key).px;
}

/** 손 · 3인칭 · 떨어진 아이템 공통: 블록은 작은 정육면체, 나머지는 입체 그림 */
function itemMesh(key: string, fp: boolean, glint: boolean): THREE.Object3D {
  if (key === "shield") return shieldMesh(fp);
  const { px, block } = heldPixels(key);
  const def = block !== null ? BLOCKS[block]! : null;
  if (def && CUBE_SHAPES.has(def.shape)) {
    const tint = def.tint ? new THREE.Color(def.tint === "grass" ? 0x91bd59 : 0x77ab2f).convertSRGBToLinear() : null;
    const mats = def.faces.map((f, i) => {
      const m = new THREE.MeshBasicMaterial({ map: tileTexture(f), depthTest: !fp, transparent: Boolean(def.cutout), alphaTest: 0.3 });
      const base = new THREE.Color().setScalar(FACE_SHADE[i]!);
      if (tint && (!def.tintTop || i === 2)) base.multiply(tint);
      m.color.copy(base);
      m.userData.base = base;
      return m;
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), mats);
    mesh.renderOrder = fp ? 60 : 0;
    return mesh;
  }
  const geo = extrudeSprite(px, 0.62);
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: !fp });
  m.userData.base = new THREE.Color(1, 1, 1);
  const mesh = new THREE.Mesh(geo, m);
  mesh.renderOrder = fp ? 60 : 0;
  if (!glint) return mesh;
  const g = new THREE.Group();
  g.add(mesh);
  const shine = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: 0x8040ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthTest: !fp, depthWrite: false }),
  );
  shine.name = "glint";
  shine.scale.setScalar(1.02);
  shine.renderOrder = fp ? 61 : 1;
  g.add(shine);
  return g;
}

function disposeObj(o: THREE.Object3D) {
  o.traverse((n) => {
    const m = n as THREE.Mesh;
    if (n.name !== "glint") m.geometry?.dispose?.();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mt of mats) mt.dispose();
  });
}

/** 양 털 색 바꾸기 (염료 우클릭) */
function dyeSheep(m: Mob, color: string) {
  setWoolColor(m, color);
}

function sunTex(moon: boolean) {
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 32;
  const g = c.getContext("2d")!;
  if (moon) {
    g.fillStyle = "#dfe4ee";
    g.fillRect(8, 8, 16, 16);
    g.fillStyle = "#b9c0cc";
    g.fillRect(11, 11, 3, 3);
    g.fillRect(18, 15, 4, 3);
    g.fillRect(13, 19, 3, 2);
  } else {
    g.fillStyle = "rgba(255,240,170,0.35)";
    g.fillRect(4, 4, 24, 24);
    g.fillStyle = "#fff7c8";
    g.fillRect(8, 8, 16, 16);
    g.fillStyle = "#ffe066";
    g.fillRect(10, 10, 12, 12);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cloudTex() {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const g = c.getContext("2d")!;
  const r = mulberry32(99);
  g.fillStyle = "#ffffff";
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(r() * S);
    const y = Math.floor(r() * S);
    const w = 2 + Math.floor(r() * 9);
    const h = 2 + Math.floor(r() * 6);
    for (const [ox, oy] of [
      [0, 0],
      [-S, 0],
      [0, -S],
      [-S, -S],
    ])
      g.fillRect(x + ox!, y + oy!, w, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
