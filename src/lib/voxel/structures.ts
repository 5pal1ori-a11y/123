/**
 * 구조물 생성 — 마을 · 사막 피라미드 · 이글루 · 마녀의 오두막 · 폐허가 된 차원문 · 사막 우물 · 폐광 · 던전.
 * 마인크래프트처럼 지역 격자(spacing)마다 한 번 시작 위치를 굴리고, 그 지역의 생물군계가 맞으면 짓는다.
 * 구조물은 여러 청크에 걸치므로 통째로 한 번 만들어 청크별로 나눠 두고(캐시), 청크를 만들 때 자기 몫만 쓴다.
 */

import { B, bid } from "./blocks";
import { hash3, mulberry32 } from "./noise";
import { item, type Stack } from "./items";
import { FRONT } from "./shapes";
import { CS, H, idx, SEA, type BiomeKey, type MobKind, type WorldGen } from "./worldgen";

/* ───────────── 전리품 ───────────── */

export type LootTable =
  | "village_house"
  | "village_smith"
  | "village_desert"
  | "village_taiga"
  | "desert_pyramid"
  | "dungeon"
  | "mineshaft"
  | "igloo"
  | "ruined_portal"
  | "swamp_hut"
  | "nether_fortress"
  | "stronghold_corridor"
  | "stronghold_library"
  | "shipwreck_supply"
  | "shipwreck_treasure"
  | "underwater_ruin"
  | "pillager_outpost"
  | "ocean_monument";

type LootEntry = [item: string, weight: number, min: number, max: number];
const LOOT: Record<LootTable, { rolls: [number, number]; entries: LootEntry[] }> = {
  village_house: {
    rolls: [3, 8],
    entries: [
      ["bread", 10, 1, 4],
      ["apple", 10, 1, 5],
      ["wheat_seeds", 10, 1, 6],
      ["wheat", 8, 1, 7],
      ["emerald", 2, 1, 2],
      ["oak_sapling", 5, 1, 2],
      ["dandelion", 3, 1, 1],
      ["poppy", 3, 1, 1],
      ["torch", 4, 1, 4],
    ],
  },
  village_taiga: {
    rolls: [3, 8],
    entries: [
      ["iron_nugget", 1, 1, 5],
      ["fern", 2, 1, 1],
      ["bread", 10, 1, 4],
      ["spruce_sapling", 5, 1, 5],
      ["spruce_log", 10, 1, 5],
      ["emerald", 1, 1, 1],
      ["pumpkin_pie", 1, 1, 1],
    ],
  },
  village_desert: {
    rolls: [3, 8],
    entries: [
      ["clay_ball", 1, 1, 1],
      ["green_dye", 1, 1, 1],
      ["cactus", 10, 1, 4],
      ["wheat", 10, 1, 7],
      ["bread", 10, 1, 4],
      ["dead_bush", 2, 1, 3],
      ["emerald", 1, 1, 3],
    ],
  },
  village_smith: {
    rolls: [3, 8],
    entries: [
      ["diamond", 3, 1, 3],
      ["iron_ingot", 10, 1, 5],
      ["gold_ingot", 5, 1, 3],
      ["bread", 15, 1, 3],
      ["apple", 15, 1, 3],
      ["iron_pickaxe", 5, 1, 1],
      ["iron_sword", 5, 1, 1],
      ["iron_chestplate", 5, 1, 1],
      ["iron_helmet", 5, 1, 1],
      ["iron_leggings", 5, 1, 1],
      ["iron_boots", 5, 1, 1],
      ["obsidian", 5, 3, 7],
      ["oak_sapling", 5, 3, 7],
    ],
  },
  desert_pyramid: {
    rolls: [2, 4],
    entries: [
      ["diamond", 5, 1, 3],
      ["iron_ingot", 15, 1, 5],
      ["gold_ingot", 15, 2, 7],
      ["emerald", 15, 1, 3],
      ["bone", 25, 4, 6],
      ["rotten_flesh", 16, 3, 7],
      ["golden_apple", 20, 1, 1],
      ["gunpowder", 10, 1, 8],
      ["sand", 10, 1, 8],
      ["string", 10, 1, 8],
      ["golden_chestplate", 5, 1, 1],
      ["iron_sword", 5, 1, 1],
    ],
  },
  dungeon: {
    rolls: [3, 6],
    entries: [
      ["bread", 20, 1, 1],
      ["wheat", 20, 1, 4],
      ["bucket", 10, 1, 1],
      ["redstone", 15, 1, 4],
      ["coal", 15, 1, 4],
      ["golden_apple", 15, 1, 1],
      ["iron_ingot", 10, 1, 4],
      ["gold_ingot", 5, 1, 4],
      ["bone", 10, 1, 8],
      ["gunpowder", 10, 1, 8],
      ["rotten_flesh", 10, 1, 8],
      ["string", 10, 1, 8],
      ["diamond", 2, 1, 1],
    ],
  },
  mineshaft: {
    rolls: [3, 6],
    entries: [
      ["golden_apple", 20, 1, 1],
      ["iron_ingot", 10, 1, 5],
      ["gold_ingot", 5, 1, 3],
      ["redstone", 5, 4, 9],
      ["lapis_lazuli", 5, 4, 9],
      ["diamond", 3, 1, 2],
      ["coal", 10, 3, 8],
      ["bread", 15, 1, 3],
      ["iron_pickaxe", 1, 1, 1],
      ["rail", 20, 4, 8],
      ["torch", 15, 1, 16],
      ["wheat_seeds", 10, 2, 4],
    ],
  },
  igloo: {
    rolls: [2, 8],
    entries: [
      ["apple", 15, 1, 3],
      ["coal", 15, 1, 4],
      ["gold_nugget", 10, 1, 3],
      ["stone_axe", 2, 1, 1],
      ["rotten_flesh", 10, 1, 1],
      ["emerald", 1, 1, 1],
      ["wheat", 10, 2, 3],
      ["golden_apple", 1, 1, 1],
    ],
  },
  ruined_portal: {
    rolls: [4, 8],
    entries: [
      ["obsidian", 40, 1, 2],
      ["flint", 40, 1, 4],
      ["iron_nugget", 40, 9, 18],
      ["flint_and_steel", 40, 1, 1],
      ["gold_nugget", 15, 4, 24],
      ["golden_apple", 15, 1, 1],
      ["golden_axe", 15, 1, 1],
      ["golden_hoe", 15, 1, 1],
      ["golden_pickaxe", 15, 1, 1],
      ["golden_shovel", 15, 1, 1],
      ["golden_sword", 15, 1, 1],
      ["golden_helmet", 15, 1, 1],
      ["golden_chestplate", 15, 1, 1],
      ["golden_boots", 15, 1, 1],
      ["gold_ingot", 5, 2, 8],
      ["clock", 5, 1, 1],
      ["gold_block", 1, 1, 2],
    ],
  },
  swamp_hut: {
    rolls: [2, 5],
    entries: [
      ["glowstone_dust", 10, 1, 4],
      ["redstone", 10, 1, 4],
      ["sugar", 10, 1, 4],
      ["string", 10, 1, 4],
      ["brown_mushroom", 10, 1, 2],
      ["red_mushroom", 10, 1, 2],
      ["bone", 10, 1, 4],
    ],
  },
  nether_fortress: {
    rolls: [2, 4],
    entries: [
      ["diamond", 5, 1, 3],
      ["iron_ingot", 5, 1, 5],
      ["gold_ingot", 15, 1, 3],
      ["golden_sword", 5, 1, 1],
      ["golden_chestplate", 5, 1, 1],
      ["flint_and_steel", 5, 1, 1],
      ["nether_wart", 5, 3, 7],
      ["obsidian", 2, 2, 4],
      ["iron_horse_armor", 5, 1, 1],
    ],
  },
  stronghold_corridor: {
    rolls: [2, 3],
    entries: [
      ["ender_pearl", 10, 1, 1],
      ["diamond", 3, 1, 3],
      ["iron_ingot", 10, 1, 5],
      ["gold_ingot", 5, 1, 3],
      ["redstone", 5, 4, 9],
      ["bread", 15, 1, 3],
      ["apple", 15, 1, 3],
      ["iron_pickaxe", 5, 1, 1],
      ["iron_sword", 5, 1, 1],
      ["iron_chestplate", 5, 1, 1],
      ["iron_helmet", 5, 1, 1],
      ["golden_apple", 1, 1, 1],
    ],
  },
  stronghold_library: {
    rolls: [2, 10],
    entries: [
      ["book", 20, 1, 3],
      ["paper", 20, 2, 7],
      ["compass", 1, 1, 1],
      ["emerald", 2, 1, 2],
    ],
  },
  shipwreck_supply: {
    rolls: [3, 10],
    entries: [
      ["paper", 8, 1, 12],
      ["potato", 7, 2, 6],
      ["coal", 6, 2, 8],
      ["wheat", 7, 8, 21],
      ["rotten_flesh", 5, 5, 24],
      ["gunpowder", 3, 1, 5],
      ["pumpkin", 2, 1, 3],
      ["leather_helmet", 3, 1, 1],
      ["leather_boots", 3, 1, 1],
      ["bamboo", 2, 1, 3],
    ],
  },
  shipwreck_treasure: {
    rolls: [3, 6],
    entries: [
      ["iron_ingot", 90, 1, 5],
      ["gold_ingot", 10, 1, 5],
      ["emerald", 40, 1, 5],
      ["diamond", 5, 1, 1],
      ["lapis_lazuli", 20, 1, 10],
      ["gold_nugget", 50, 1, 10],
      ["iron_nugget", 50, 1, 10],
    ],
  },
  underwater_ruin: {
    rolls: [2, 8],
    entries: [
      ["coal", 10, 1, 4],
      ["wheat", 10, 2, 3],
      ["stone_axe", 2, 1, 1],
      ["rotten_flesh", 5, 1, 1],
      ["emerald", 1, 1, 1],
      ["gold_nugget", 5, 1, 3],
      ["golden_helmet", 1, 1, 1],
      ["leather_chestplate", 1, 1, 1],
    ],
  },
  pillager_outpost: {
    rolls: [2, 4],
    entries: [
      ["crossbow", 1, 1, 1],
      ["wheat", 7, 3, 5],
      ["potato", 5, 2, 5],
      ["carrot", 5, 3, 5],
      ["dark_oak_log", 10, 2, 3],
      ["string", 4, 1, 6],
      ["arrow", 4, 2, 7],
      ["tripwire_hook", 3, 1, 3],
      ["iron_ingot", 3, 1, 3],
      ["emerald", 1, 1, 3],
    ],
  },
  ocean_monument: {
    rolls: [1, 1],
    entries: [["gold_block", 1, 1, 1]],
  },
};

/** 표를 굴려 27칸 상자 내용을 만든다 (빈칸에 흩어 놓음) */
export function rollLoot(table: LootTable, rnd: () => number, valid: (id: string) => boolean = (id) => !!item(id)): (Stack | null)[] {
  const t = LOOT[table];
  const slots: (Stack | null)[] = Array(27).fill(null);
  const entries = t.entries.filter((e) => e[1] > 0 && valid(e[0]));
  const total = entries.reduce((a, e) => a + e[1], 0);
  const rolls = t.rolls[0] + Math.floor(rnd() * (t.rolls[1] - t.rolls[0] + 1));
  for (let i = 0; i < rolls; i++) {
    let r = rnd() * total;
    const e = entries.find((x) => (r -= x[1]) < 0) ?? entries[0]!;
    const count = e[2] + Math.floor(rnd() * (e[3] - e[2] + 1));
    let slot = Math.floor(rnd() * 27);
    for (let k = 0; k < 27 && slots[slot]; k++) slot = (slot + 1) % 27;
    if (!slots[slot]) slots[slot] = { id: e[0], count };
  }
  return slots;
}

/** 몬스터 생성기 meta → 몹 */
export const SPAWNER_MOBS: MobKind[] = ["zombie", "skeleton", "spider", "silverfish", "blaze"];

/* ───────────── 지은 결과 ───────────── */

export type StructureOut = {
  loot: { x: number; y: number; z: number; table: LootTable }[];
  spawners: [number, number, number, number][];
  animals: { x: number; y: number; z: number; kind: MobKind }[];
};

/** 구조물 하나를 지으며 블록을 청크별로 모은다 */
export class Build {
  readonly cells = new Map<string, number[]>();
  readonly loot = new Map<string, StructureOut["loot"]>();
  readonly spawners = new Map<string, StructureOut["spawners"]>();
  readonly animals = new Map<string, StructureOut["animals"]>();
  minX = Infinity;
  maxX = -Infinity;
  minZ = Infinity;
  maxZ = -Infinity;

  private bucket<T>(m: Map<string, T[]>, x: number, z: number) {
    const k = `${Math.floor(x / CS)},${Math.floor(z / CS)}`;
    let a = m.get(k);
    if (!a) m.set(k, (a = []));
    return a;
  }
  set(x: number, y: number, z: number, id: number, meta = 0) {
    if (y < 1 || y >= H) return;
    (this.bucket(this.cells, x, z) as number[]).push(x, y, z, id, meta);
    if (x < this.minX) this.minX = x;
    if (x > this.maxX) this.maxX = x;
    if (z < this.minZ) this.minZ = z;
    if (z > this.maxZ) this.maxZ = z;
  }
  chest(x: number, y: number, z: number, dir: number, table: LootTable) {
    this.set(x, y, z, B.chest, dir);
    this.bucket(this.loot, x, z).push({ x, y, z, table });
  }
  spawner(x: number, y: number, z: number, kind: number) {
    this.set(x, y, z, B.spawner, kind);
    this.bucket(this.spawners, x, z).push([x, y, z, kind]);
  }
  animal(x: number, y: number, z: number, kind: MobKind) {
    this.bucket(this.animals, x, z).push({ x: x + 0.5, y, z: z + 0.5, kind });
  }
}

/** 지역 좌표계 (lx, ly, lz) 로 짓고 회전해 월드에 놓는다. 앞(문 쪽)은 지역 −z */
export class Piece {
  constructor(
    readonly b: Build,
    readonly ox: number,
    readonly oy: number,
    readonly oz: number,
    readonly r: number,
  ) {}
  /** 지역 (lcx, lcz) 가 월드 (cx, cz) 에 오도록 놓는다 */
  static centered(b: Build, cx: number, y: number, cz: number, r: number, lcx: number, lcz: number) {
    const t = new Piece(b, 0, y, 0, r);
    const [dx, dz] = t.at(lcx, lcz);
    return new Piece(b, cx - dx, y, cz - dz, r);
  }
  at(lx: number, lz: number): [number, number] {
    switch (this.r & 3) {
      case 0:
        return [this.ox + lx, this.oz + lz];
      case 1:
        return [this.ox - lz, this.oz + lx];
      case 2:
        return [this.ox - lx, this.oz - lz];
      default:
        return [this.ox + lz, this.oz - lx];
    }
  }
  /** 지역 방향(FRONT 번호) → 월드 방향 */
  dir(d: number) {
    let [x, z] = FRONT[d & 3]!;
    for (let i = 0; i < (this.r & 3); i++) [x, z] = [-z, x];
    return FRONT.findIndex(([a, c]) => a === x && c === z);
  }
  /** 원목 축: 1 x · 2 z */
  axis(a: number) {
    return a === 0 || !(this.r & 1) ? a : a === 1 ? 2 : 1;
  }
  set(lx: number, ly: number, lz: number, id: number, meta = 0) {
    const [x, z] = this.at(lx, lz);
    this.b.set(x, this.oy + ly, z, id, meta);
  }
  fill(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, id: number, meta = 0) {
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, id, meta);
  }
  /** 방향 있는 블록 (계단 · 문 · 상자 등) — 위쪽 비트는 extra */
  face(lx: number, ly: number, lz: number, id: number, d: number, extra = 0) {
    this.set(lx, ly, lz, id, this.dir(d) | extra);
  }
  door(lx: number, ly: number, lz: number, id: number, d: number) {
    const m = this.dir(d);
    this.set(lx, ly, lz, id, m);
    this.set(lx, ly + 1, lz, id, m | 8);
  }
  /** 침대: (lx, lz) 가 발, 머리는 d 의 반대쪽 */
  bed(lx: number, ly: number, lz: number, id: number, d: number) {
    const m = this.dir(d);
    const [fx, fz] = FRONT[d]!;
    this.set(lx, ly, lz, id, m);
    this.set(lx - fx, ly, lz - fz, id, m | 4);
  }
  chest(lx: number, ly: number, lz: number, d: number, table: LootTable) {
    const [x, z] = this.at(lx, lz);
    this.b.chest(x, this.oy + ly, z, this.dir(d), table);
  }
  world(lx: number, ly: number, lz: number): [number, number, number] {
    const [x, z] = this.at(lx, lz);
    return [x, this.oy + ly, z];
  }
}

/* ───────────── 마을 팔레트 ───────────── */

type Palette = {
  log: number;
  planks: number;
  stairs: number;
  slab: number;
  fence: number;
  door: number;
  base: number;
  wall: number;
  roofFlat: boolean;
  snowy: boolean;
  table: LootTable;
};

const ID = {
  oakLog: bid("oak_log"),
  oakPlanks: bid("oak_planks"),
  oakStairs: bid("oak_stairs"),
  oakSlab: bid("oak_slab"),
  oakFence: bid("oak_fence"),
  oakGate: bid("oak_fence_gate"),
  oakDoor: bid("oak_door"),
  spruceLog: bid("spruce_log"),
  sprucePlanks: bid("spruce_planks"),
  spruceStairs: bid("spruce_stairs"),
  spruceSlab: bid("spruce_slab"),
  spruceFence: bid("spruce_fence"),
  spruceDoor: bid("spruce_door"),
  spruceTrap: bid("spruce_trapdoor"),
  acaciaLog: bid("acacia_log"),
  acaciaPlanks: bid("acacia_planks"),
  acaciaStairs: bid("acacia_stairs"),
  acaciaSlab: bid("acacia_slab"),
  acaciaFence: bid("acacia_fence"),
  cobble: B.cobble,
  cobbleStairs: bid("cobblestone_stairs"),
  cobbleSlab: bid("cobblestone_slab"),
  mossy: bid("mossy_cobblestone"),
  stoneBricks: bid("stone_bricks"),
  mossyBricks: bid("mossy_stone_bricks"),
  crackedBricks: bid("cracked_stone_bricks"),
  brickSlab: bid("stone_brick_slab"),
  brickStairs: bid("stone_brick_stairs"),
  smoothSlab: bid("smooth_stone_slab"),
  smoothStone: bid("smooth_stone"),
  sandstone: B.sandstone,
  cutSandstone: bid("cut_sandstone"),
  chiseledSandstone: bid("chiseled_sandstone"),
  smoothSandstone: bid("smooth_sandstone"),
  sandstoneStairs: bid("sandstone_stairs"),
  sandstoneSlab: bid("sandstone_slab"),
  orangeTerracotta: bid("orange_terracotta"),
  blueTerracotta: bid("blue_terracotta"),
  terracotta: bid("terracotta"),
  glassPane: bid("glass_pane"),
  ironBars: bid("iron_bars"),
  redBed: bid("red_bed"),
  whiteBed: bid("white_bed"),
  craftingTable: bid("crafting_table"),
  furnace: B.furnace,
  bookshelf: B.bookshelf,
  torch: B.torch,
  lantern: bid("lantern"),
  bell: bid("bell"),
  hay: bid("hay_block"),
  ladder: B.ladder,
  water: B.water,
  lava: B.lava,
  farmland: B.farmland,
  wheat: B.wheat,
  path: B.path,
  obsidian: B.obsidian,
  cryingObsidian: bid("crying_obsidian"),
  netherrack: bid("netherrack"),
  magma: bid("magma_block"),
  goldBlock: bid("gold_block"),
  snowBlock: B.snowBlock,
  snow: B.snow,
  ice: B.ice,
  packedIce: bid("packed_ice"),
  whiteCarpet: bid("white_carpet"),
  redCarpet: bid("red_carpet"),
  rail: B.rail,
  cobweb: B.cobweb,
  tnt: B.tnt,
  plate: B.plate,
  smithing: bid("smithing_table"),
  barrel: bid("barrel"),
  pumpkin: bid("pumpkin"),
  composterLike: bid("composter"),
  lectern: bid("lectern"),
  blastFurnace: bid("blast_furnace"),
  smoker: bid("smoker"),
  grindstone: bid("grindstone"),
  brewing: bid("brewing_stand"),
  loom: bid("loom"),
  stonecutter: bid("stonecutter"),
  cauldron: bid("cauldron"),
  frame: bid("end_portal_frame"),
  infested: bid("infested_stone_bricks"),
  ironDoor: bid("iron_door"),
  button: bid("stone_button"),
  prismarine: bid("prismarine"),
  prismBricks: bid("prismarine_bricks"),
  darkPrism: bid("dark_prismarine"),
  seaLantern: bid("sea_lantern"),
  wetSponge: bid("wet_sponge"),
  sand: B.sand,
  gravel: B.gravel,
  birchPlanks: bid("birch_planks"),
  fletching: bid("fletching_table"),
  cartography: bid("cartography_table"),
  dandelion: bid("dandelion"),
  poppy: bid("poppy"),
  grass: B.grass,
  dirt: B.dirt,
};

const PALETTES: Record<"plains" | "desert" | "savanna" | "taiga" | "snowy", Palette> = {
  plains: {
    log: ID.oakLog,
    planks: ID.oakPlanks,
    stairs: ID.oakStairs,
    slab: ID.oakSlab,
    fence: ID.oakFence,
    door: ID.oakDoor,
    base: ID.cobble,
    wall: ID.oakPlanks,
    roofFlat: false,
    snowy: false,
    table: "village_house",
  },
  desert: {
    log: ID.cutSandstone,
    planks: ID.smoothSandstone,
    stairs: ID.sandstoneStairs,
    slab: ID.sandstoneSlab,
    fence: ID.oakFence,
    door: ID.oakDoor,
    base: ID.sandstone,
    wall: ID.smoothSandstone,
    roofFlat: true,
    snowy: false,
    table: "village_desert",
  },
  savanna: {
    log: ID.acaciaLog,
    planks: ID.acaciaPlanks,
    stairs: ID.acaciaStairs,
    slab: ID.acaciaSlab,
    fence: ID.acaciaFence,
    door: ID.oakDoor,
    base: ID.terracotta,
    wall: ID.acaciaPlanks,
    roofFlat: false,
    snowy: false,
    table: "village_house",
  },
  taiga: {
    log: ID.spruceLog,
    planks: ID.sprucePlanks,
    stairs: ID.spruceStairs,
    slab: ID.spruceSlab,
    fence: ID.spruceFence,
    door: ID.spruceDoor,
    base: ID.cobble,
    wall: ID.sprucePlanks,
    roofFlat: false,
    snowy: false,
    table: "village_taiga",
  },
  snowy: {
    log: ID.spruceLog,
    planks: ID.sprucePlanks,
    stairs: ID.spruceStairs,
    slab: ID.spruceSlab,
    fence: ID.spruceFence,
    door: ID.spruceDoor,
    base: ID.cobble,
    wall: ID.snowBlock,
    roofFlat: false,
    snowy: true,
    table: "village_taiga",
  },
};

const VILLAGE_BIOMES: Partial<Record<BiomeKey, keyof typeof PALETTES>> = {
  plains: "plains",
  sunflower_plains: "plains",
  desert: "desert",
  savanna: "savanna",
  taiga: "taiga",
  snowy_plains: "snowy",
  snowy_taiga: "snowy",
};

/* ───────────── 배치 규칙 ───────────── */

type Kind =
  | "village"
  | "pyramid"
  | "igloo"
  | "swamp_hut"
  | "ruined_portal"
  | "well"
  | "mineshaft"
  | "jungle_temple"
  | "stronghold"
  | "monument"
  | "shipwreck"
  | "ocean_ruin"
  | "outpost";
/** [격자 크기(청크), 시작점이 움직일 수 있는 범위(청크), 소금] — 마인크래프트 spacing/separation 을 따른다 */
export const RULES: Record<Kind, [number, number, number]> = {
  village: [26, 18, 10387312],
  pyramid: [24, 16, 14357617],
  jungle_temple: [24, 16, 14357619],
  igloo: [24, 16, 14357618],
  swamp_hut: [24, 16, 14357620],
  ruined_portal: [22, 15, 34222645],
  well: [10, 8, 40552],
  mineshaft: [9, 7, 2047],
  stronghold: [64, 40, 0x5717],
  monument: [32, 27, 10387313],
  shipwreck: [24, 20, 165745295],
  ocean_ruin: [20, 12, 14357621],
  outpost: [32, 24, 165745296],
};

/** 위에 나무가 자라면 안 되는 구조물 */
const TREE_FREE: Kind[] = ["village", "pyramid", "jungle_temple", "igloo", "swamp_hut", "well", "outpost"];
/** 구조물이 걸칠 수 있는 최대 반경 (블록) */
const REACH: Record<Kind, number> = {
  village: 104,
  pyramid: 16,
  jungle_temple: 12,
  igloo: 12,
  swamp_hut: 10,
  ruined_portal: 12,
  well: 6,
  mineshaft: 92,
  stronghold: 56,
  monument: 32,
  shipwreck: 14,
  ocean_ruin: 10,
  outpost: 20,
};

export class Structures {
  private cache = new Map<string, Build | null>();

  constructor(private gen: WorldGen) {}

  private start(kind: Kind, rx: number, rz: number) {
    const [spacing, sep, salt] = RULES[kind];
    const r = mulberry32((this.gen.seed ^ Math.imul(rx, 341873128) ^ Math.imul(rz, 132897987) ^ salt) >>> 0);
    const cx = rx * spacing + Math.floor(r() * sep);
    const cz = rz * spacing + Math.floor(r() * sep);
    return { x: cx * CS + 8, z: cz * CS + 8, r };
  }

  private built(kind: Kind, rx: number, rz: number): Build | null {
    const key = `${kind}:${rx},${rz}`;
    if (this.cache.has(key)) {
      const v = this.cache.get(key)!;
      this.cache.delete(key);
      this.cache.set(key, v);
      return v;
    }
    const s = this.start(kind, rx, rz);
    let b: Build | null = null;
    try {
      b = this.make(kind, s.x, s.z, s.r);
    } catch {
      b = null;
    }
    this.cache.set(key, b);
    if (this.cache.size > 96) this.cache.delete(this.cache.keys().next().value!);
    return b;
  }

  private make(kind: Kind, x: number, z: number, r: () => number): Build | null {
    const col = this.gen.column(x, z);
    const biome = this.gen.biomeAt(x, z).key;
    switch (kind) {
      case "village": {
        const pal = VILLAGE_BIOMES[biome];
        if (!pal || col.h <= SEA + 1) return null;
        // 마을 터는 비교적 평평해야 한다
        let lo = Infinity;
        let hi = -Infinity;
        for (let a = 0; a < 12; a++)
          for (const d of [12, 26]) {
            const h = this.ground(x + Math.round(Math.cos((a / 12) * Math.PI * 2) * d), z + Math.round(Math.sin((a / 12) * Math.PI * 2) * d));
            lo = Math.min(lo, h);
            hi = Math.max(hi, h);
          }
        if (hi - lo > 11 || lo < SEA - 1) return null;
        return this.village(x, z, PALETTES[pal], r);
      }
      case "pyramid": {
        if (biome !== "desert") return null;
        for (const [dx, dz] of [
          [-10, -10],
          [10, -10],
          [-10, 10],
          [10, 10],
          [0, 0],
        ] as const)
          if (this.ground(x + dx, z + dz) <= SEA) return null;
        return this.pyramid(x, z, r);
      }
      case "jungle_temple":
        return biome === "jungle" && col.h > SEA ? this.jungleTemple(x, z, r) : null;
      case "igloo":
        return (biome === "snowy_plains" || biome === "snowy_taiga") && col.h > SEA ? this.igloo(x, z, r) : null;
      case "swamp_hut":
        return biome === "swamp" ? this.swampHut(x, z, r) : null;
      case "ruined_portal":
        return col.h > SEA && !biome.includes("ocean") && !biome.includes("river") && r() < 0.7 ? this.ruinedPortal(x, z, r) : null;
      case "well":
        return biome === "desert" && col.h > SEA && r() < 0.35 ? this.well(x, z) : null;
      case "mineshaft":
        return r() < 0.45 ? this.mineshaft(x, z, r) : null;
      case "stronghold":
        return this.stronghold(x, z, r);
      case "monument": {
        if (biome !== "deep_ocean") return null;
        for (const [dx, dz] of [
          [-29, -29],
          [29, -29],
          [-29, 29],
          [29, 29],
        ] as const)
          if (this.ground(x + dx, z + dz) > SEA - 10) return null;
        return this.monument(x, z, r);
      }
      case "shipwreck":
        return (biome.includes("ocean") && col.h < SEA - 4) || (biome === "beach" && r() < 0.4) ? this.shipwreck(x, z, r) : null;
      case "ocean_ruin":
        return biome.includes("ocean") && col.h < SEA - 3 ? this.oceanRuin(x, z, r, col.temp > 0.2) : null;
      case "outpost": {
        if (!["plains", "desert", "savanna", "taiga", "snowy_plains", "sunflower_plains", "snowy_taiga"].includes(biome) || col.h <= SEA) return null;
        if (this.villageNear(x, z)) return null;
        return this.outpost(x, z, r);
      }
    }
  }

  private villageNear(x: number, z: number) {
    const sp = RULES.village[0];
    const cx = Math.floor(x / CS / sp);
    const cz = Math.floor(z / CS / sp);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const s = this.start("village", cx + dx, cz + dz);
        if (Math.hypot(s.x - x, s.z - z) < 200 && this.built("village", cx + dx, cz + dz)) return true;
      }
    return false;
  }

  /** /locate — 가장 가까운 구조물의 가운데 (반경 안에 없으면 null) */
  locate(kind: string, x: number, z: number): [number, number] | null {
    if (!(kind in RULES)) return null;
    const k = kind as Kind;
    const sp = RULES[k][0];
    const rx = Math.floor(x / CS / sp);
    const rz = Math.floor(z / CS / sp);
    let best: [number, number] | null = null;
    let bd = Infinity;
    for (let r = 0; r <= 6; r++) {
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const b = this.built(k, rx + dx, rz + dz);
          if (!b) continue;
          const cx = Math.round((b.minX + b.maxX) / 2);
          const cz = Math.round((b.minZ + b.maxZ) / 2);
          const d = Math.hypot(cx - x, cz - z);
          if (d < bd) {
            bd = d;
            best = [cx, cz];
          }
        }
      if (best && r >= 1) break;
    }
    return best;
  }

  /** 엔더의 눈이 날아갈 가장 가까운 요새의 차원문 방 */
  nearestStronghold(x: number, z: number): [number, number] {
    const sp = RULES.stronghold[0];
    const rx = Math.floor(x / CS / sp);
    const rz = Math.floor(z / CS / sp);
    let best: [number, number] = [0, 0];
    let bd = Infinity;
    for (let dz = -2; dz <= 2; dz++)
      for (let dx = -2; dx <= 2; dx++) {
        const s = this.start("stronghold", rx + dx, rz + dz);
        const d = Math.hypot(s.x - x, s.z - z);
        if (d < bd) {
          bd = d;
          best = [s.x, s.z];
        }
      }
    return best;
  }

  /** 이 청크와 겹칠 수 있는 구조물들 */
  private near(cx: number, cz: number) {
    const out: Build[] = [];
    for (const kind of Object.keys(RULES) as Kind[]) {
      const spacing = RULES[kind][0];
      const reachChunks = Math.ceil(REACH[kind] / CS) + RULES[kind][1];
      const rx0 = Math.floor((cx - reachChunks) / spacing);
      const rx1 = Math.floor((cx + reachChunks) / spacing);
      const rz0 = Math.floor((cz - reachChunks) / spacing);
      const rz1 = Math.floor((cz + reachChunks) / spacing);
      for (let rz = rz0; rz <= rz1; rz++)
        for (let rx = rx0; rx <= rx1; rx++) {
          const s = this.start(kind, rx, rz);
          const scx = Math.floor(s.x / CS);
          const scz = Math.floor(s.z / CS);
          const reach = Math.ceil(REACH[kind] / CS);
          if (Math.abs(scx - cx) > reach || Math.abs(scz - cz) > reach) continue;
          const b = this.built(kind, rx, rz);
          if (b) out.push(b);
        }
    }
    return out;
  }

  /** 나무가 마을 · 이글루 · 사원 위에 자라지 않게 */
  blocksTrees(wx: number, wz: number) {
    for (const kind of TREE_FREE) {
      const spacing = RULES[kind][0];
      const cx = Math.floor(wx / CS);
      const cz = Math.floor(wz / CS);
      for (let rz = Math.floor(cz / spacing) - 1; rz <= Math.floor(cz / spacing) + 1; rz++)
        for (let rx = Math.floor(cx / spacing) - 1; rx <= Math.floor(cx / spacing) + 1; rx++) {
          const s = this.start(kind, rx, rz);
          if (Math.abs(s.x - wx) > REACH[kind] + 4 || Math.abs(s.z - wz) > REACH[kind] + 4) continue;
          const b = this.built(kind, rx, rz);
          if (b && wx >= b.minX - 3 && wx <= b.maxX + 3 && wz >= b.minZ - 3 && wz <= b.maxZ + 3) return true;
        }
    }
    return false;
  }

  /** 청크에 구조물 블록을 쓴다 */
  apply(blocks: Uint8Array, meta: Uint8Array, cx: number, cz: number, out: StructureOut) {
    const k = `${cx},${cz}`;
    const bx = cx * CS;
    const bz = cz * CS;
    for (const b of this.near(cx, cz)) {
      const cells = b.cells.get(k);
      if (cells)
        for (let i = 0; i < cells.length; i += 5) {
          const lx = cells[i]! - bx;
          const lz = cells[i + 2]! - bz;
          const j = idx(lx, cells[i + 1]!, lz);
          blocks[j] = cells[i + 3]!;
          meta[j] = cells[i + 4]!;
        }
      out.loot.push(...(b.loot.get(k) ?? []));
      out.spawners.push(...(b.spawners.get(k) ?? []));
      out.animals.push(...(b.animals.get(k) ?? []));
    }
    this.dungeons(blocks, meta, cx, cz, out);
  }

  /* ───────────── 마을 ───────────── */

  private ground(x: number, z: number) {
    return this.gen.column(x, z).h;
  }

  private village(x0: number, z0: number, pal: Palette, r: () => number): Build | null {
    const b = new Build();
    const used: [number, number, number, number][] = [];
    const free = (ax: number, az: number, bx: number, bz: number) =>
      !used.some(([ux0, uz0, ux1, uz1]) => ax <= ux1 && bx >= ux0 && az <= uz1 && bz >= uz0);
    const reserve = (ax: number, az: number, bx: number, bz: number) => used.push([Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)]);

    /* 길: 중심에서 네 방향, 일부는 곁가지 */
    type Road = { x: number; z: number; dx: number; dz: number; len: number };
    const roads: Road[] = [];
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      if (r() < 0.15) continue;
      const len = 22 + Math.floor(r() * 26);
      roads.push({ x: x0 + dx * 4, z: z0 + dz * 4, dx, dz, len });
      if (r() < 0.6) {
        const at = 10 + Math.floor(r() * (len - 12));
        const side = r() < 0.5 ? 1 : -1;
        roads.push({ x: x0 + dx * (4 + at) + dz * side * 2, z: z0 + dz * (4 + at) + dx * side * 2, dx: dz * side, dz: dx * side, len: 12 + Math.floor(r() * 14) });
      }
    }
    if (!roads.length) roads.push({ x: x0 + 4, z: z0, dx: 1, dz: 0, len: 30 });

    const pathAt = (x: number, z: number) => {
      const h = this.ground(x, z);
      if (h < SEA) {
        b.set(x, SEA, z, pal.planks);
        return;
      }
      b.set(x, h, z, pal === PALETTES.desert ? ID.smoothSandstone : ID.path);
      for (let y = h + 1; y <= h + 3; y++) b.set(x, y, z, 0);
    };
    for (const rd of roads)
      for (let i = 0; i < rd.len; i++) {
        const cx = rd.x + rd.dx * i;
        const cz = rd.z + rd.dz * i;
        for (let w = -1; w <= 1; w++) pathAt(cx + rd.dz * w, cz + rd.dx * w);
        reserve(cx - 1, cz - 1, cx + 1, cz + 1);
      }

    /* 가운데: 우물 + 종 */
    this.meetingPoint(b, x0, z0, pal);
    reserve(x0 - 4, z0 - 4, x0 + 4, z0 + 4);

    /* 길가 집터 */
    const kinds = ["small", "small", "house", "house", "farm", "farm", "smith", "library", "pen", "lamp", "big"] as const;
    let smithDone = false;
    let villagers = 0;
    for (const rd of roads) {
      for (let i = 4; i < rd.len - 2; i += 9 + Math.floor(r() * 4)) {
        for (const side of [1, -1]) {
          if (r() < 0.2) continue;
          let kind: (typeof kinds)[number] = kinds[Math.floor(r() * kinds.length)]!;
          if (kind === "smith" && smithDone) kind = "house";
          const [W, D] = SIZES[kind];
          // 길 한쪽(side) 에서 앞이 길을 보도록 회전
          const px = rd.x + rd.dx * i;
          const pz = rd.z + rd.dz * i;
          const nx = rd.dz * side;
          const nz = rd.dx * side;
          const gap = 3;
          // 지역 앞(−z) 이 길 쪽(−n) 을 보도록: n 이 +z 면 회전 0
          const rot = nz === 1 ? 0 : nz === -1 ? 2 : nx === 1 ? 3 : 1;
          const half = Math.floor(W / 2);
          let ox: number;
          let oz: number;
          if (rot === 0) [ox, oz] = [px - half, pz + gap];
          else if (rot === 2) [ox, oz] = [px + half, pz - gap];
          else if (rot === 3) [ox, oz] = [px + gap, pz + half];
          else [ox, oz] = [px - gap, pz - half];
          const probe = new Piece(b, ox, 0, oz, rot);
          const [ax, az] = probe.at(-1, -1);
          const [bx2, bz2] = probe.at(W, D);
          if (!free(Math.min(ax, bx2), Math.min(az, bz2), Math.max(ax, bx2), Math.max(az, bz2))) continue;
          // 집터가 너무 가파르거나 물이면 건너뜀
          let lo = Infinity;
          let hi = -Infinity;
          for (const [lx, lz] of [
            [0, 0],
            [W - 1, 0],
            [0, D - 1],
            [W - 1, D - 1],
            [half, Math.floor(D / 2)],
          ] as const) {
            const [wx, wz] = probe.at(lx, lz);
            const h = this.ground(wx, wz);
            lo = Math.min(lo, h);
            hi = Math.max(hi, h);
          }
          if (lo <= SEA || hi - lo > 5) continue;
          const [cwx, cwz] = probe.at(half, Math.floor(D / 2));
          const floor = Math.max(lo + 1, Math.min(hi, this.ground(cwx, cwz)));
          reserve(Math.min(ax, bx2), Math.min(az, bz2), Math.max(ax, bx2), Math.max(az, bz2));
          const p = new Piece(b, ox, floor, oz, rot);
          this.foundation(p, W, D, pal, kind === "farm" || kind === "pen" || kind === "lamp");
          if (kind !== "farm" && kind !== "pen" && kind !== "lamp") {
            // 문 앞 → 길까지 흙길
            const doorX = DOORS[kind] ?? half;
            for (let lz = -1; lz >= -gap + 1; lz--) {
              const [wx, wz] = p.at(doorX, lz);
              const h = this.ground(wx, wz);
              b.set(wx, h, wz, pal === PALETTES.desert ? ID.smoothSandstone : ID.path);
              for (let y = h + 1; y <= h + 3; y++) b.set(wx, y, wz, 0);
            }
          }
          switch (kind) {
            case "small":
              this.smallHouse(p, pal, r);
              break;
            case "house":
              this.house(p, pal, r);
              break;
            case "big":
              this.bigHouse(p, pal, r);
              break;
            case "farm":
              this.farm(p, pal, r);
              break;
            case "smith":
              smithDone = true;
              this.smith(p, pal, r);
              break;
            case "library":
              this.library(p, pal, r);
              break;
            case "pen":
              this.pen(p, pal, r);
              break;
            case "lamp":
              this.lamp(p, pal);
              break;
          }
          if ((kind === "small" || kind === "house" || kind === "big" || kind === "smith" || kind === "library") && villagers < 12) {
            const [vx, vy, vz] = p.world(half, 1, Math.floor(D / 2));
            b.animal(vx, vy, vz, "villager");
            villagers++;
            if (kind === "big") {
              const [wx, wy, wz] = p.world(half, 1, -1);
              b.animal(wx, wy, wz, "villager");
              villagers++;
            }
          }
        }
      }
    }
    if (villagers === 0) {
      b.animal(x0 + 2, this.ground(x0 + 2, z0 + 3) + 1, z0 + 3, "villager");
    }
    return b;
  }

  /** 집터 다지기: 바닥 아래는 받침 블록으로 채우고 위는 비운다 */
  private foundation(p: Piece, W: number, D: number, pal: Palette, open: boolean) {
    for (let lz = -1; lz <= D; lz++)
      for (let lx = -1; lx <= W; lx++) {
        const [wx, wz] = p.at(lx, lz);
        const g = this.ground(wx, wz);
        const edge = lx < 0 || lz < 0 || lx >= W || lz >= D;
        for (let y = p.oy + 1; y <= p.oy + 10; y++) p.b.set(wx, y, wz, 0);
        if (edge) {
          // 주변은 땅을 바닥 높이에 맞춘다
          for (let y = Math.min(g, p.oy); y <= p.oy; y++) p.b.set(wx, y, wz, y === p.oy ? (pal.snowy ? B.grassSnow : pal === PALETTES.desert ? B.sand : B.grass) : B.dirt);
          continue;
        }
        for (let y = Math.min(g, p.oy - 1); y < p.oy; y++) p.b.set(wx, y, wz, open ? B.dirt : pal.base);
        p.b.set(wx, p.oy, wz, open ? (pal === PALETTES.desert ? B.sand : B.grass) : pal.planks === ID.smoothSandstone ? ID.smoothSandstone : pal.base === ID.terracotta ? ID.terracotta : ID.cobble);
      }
  }

  /** 벽 (모서리 기둥 + 판자 + 창문) */
  private walls(p: Piece, W: number, D: number, h: number, pal: Palette, r: () => number) {
    for (let y = 1; y <= h; y++)
      for (let lz = 0; lz < D; lz++)
        for (let lx = 0; lx < W; lx++) {
          const edgeX = lx === 0 || lx === W - 1;
          const edgeZ = lz === 0 || lz === D - 1;
          if (!edgeX && !edgeZ) continue;
          const corner = edgeX && edgeZ;
          let id = corner ? pal.log : pal.wall;
          if (!corner && y === 2 && ((edgeZ && lx % 2 === 0 && lx > 1 && lx < W - 2) || (edgeX && lz % 2 === 0 && lz > 1 && lz < D - 2))) id = ID.glassPane;
          p.set(lx, y, lz, id, corner && pal.log !== ID.cutSandstone ? 0 : 0);
        }
    void r;
  }

  /** 박공 지붕 (용마루가 x 축) */
  private roof(p: Piece, W: number, D: number, top: number, pal: Palette) {
    if (pal.roofFlat) {
      for (let lz = -1; lz <= D; lz++) for (let lx = -1; lx <= W; lx++) p.set(lx, top + 1, lz, lx < 0 || lz < 0 || lx >= W || lz >= D ? pal.slab : pal.planks);
      return;
    }
    const layers = Math.ceil(D / 2) + 1;
    for (let i = 0; i < layers; i++) {
      const y = top + 1 + i;
      const zf = -1 + i;
      const zb = D - i;
      for (let lx = -1; lx <= W; lx++) {
        if (zf < zb) {
          p.face(lx, y, zf, pal.stairs, 1);
          p.face(lx, y, zb, pal.stairs, 0);
          if (pal.snowy) {
            p.set(lx, y + 1, zf, B.snow);
            p.set(lx, y + 1, zb, B.snow);
          }
        } else if (zf === zb) {
          p.set(lx, y, zf, pal.slab, 0);
          if (pal.snowy) p.set(lx, y + 1, zf, B.snow);
        }
      }
      // 박공 벽
      for (let lz = zf + 1; lz < zb; lz++)
        for (const lx of [0, W - 1]) if (lz >= 0 && lz < D) p.set(lx, y, lz, pal.planks);
    }
  }

  private interiorLight(p: Piece, lx: number, ly: number, lz: number) {
    p.set(lx, ly, lz, ID.torch, 0);
  }

  private smallHouse(p: Piece, pal: Palette, r: () => number) {
    const [W, D] = SIZES.small;
    this.walls(p, W, D, 3, pal, r);
    p.door(2, 1, 0, pal.door, 1);
    this.roof(p, W, D, 3, pal);
    p.bed(1, 1, 2, r() < 0.5 ? ID.redBed : ID.whiteBed, 0);
    p.set(3, 1, 3, ID.craftingTable);
    this.workstation(p, 1, 1, 3, r);
    this.interiorLight(p, 3, 1, 1);
  }

  private house(p: Piece, pal: Palette, r: () => number) {
    const [W, D] = SIZES.house;
    this.walls(p, W, D, 3, pal, r);
    p.door(3, 1, 0, pal.door, 1);
    this.roof(p, W, D, 3, pal);
    p.bed(1, 1, 3, ID.redBed, 0);
    p.bed(5, 1, 3, ID.whiteBed, 0);
    p.chest(1, 1, 5, 0, pal.table);
    p.face(5, 1, 5, ID.furnace, 0);
    p.set(3, 1, 5, ID.craftingTable);
    this.workstation(p, 5, 1, 1, r);
    this.interiorLight(p, 3, 1, 3);
    if (r() < 0.5) p.set(1, 1, 1, ID.whiteCarpet + 0);
  }

  private bigHouse(p: Piece, pal: Palette, r: () => number) {
    const [W, D] = SIZES.big;
    this.walls(p, W, D, 6, pal, r);
    p.door(4, 1, 0, pal.door, 1);
    // 2층 바닥 + 사다리
    for (let lz = 1; lz < D - 1; lz++) for (let lx = 1; lx < W - 1; lx++) if (!(lx === 1 && lz === D - 2)) p.set(lx, 4, lz, pal.planks);
    for (let y = 1; y <= 4; y++) p.set(1, y, D - 2, ID.ladder, ladderMeta(p, 0));
    for (const lx of [2, 6]) p.set(lx, 5, 0, ID.glassPane);
    this.roof(p, W, D, 6, pal);
    p.bed(3, 5, 3, ID.redBed, 0);
    p.bed(6, 5, 3, ID.redBed, 0);
    p.chest(4, 5, D - 2, 0, pal.table);
    p.set(6, 1, D - 2, ID.craftingTable);
    p.face(7, 1, D - 2, ID.furnace, 0);
    p.set(7, 1, 2, ID.bookshelf);
    p.set(7, 2, 2, ID.bookshelf);
    this.workstation(p, 2, 1, 2, r);
    this.interiorLight(p, 4, 1, 3);
    this.interiorLight(p, 4, 5, 4);
  }

  private smith(p: Piece, pal: Palette, r: () => number) {
    const [W, D] = SIZES.smith;
    // 돌 바닥, 앞이 트인 대장간
    for (let lz = 0; lz < D; lz++) for (let lx = 0; lx < W; lx++) p.set(lx, 0, lz, ID.cobble);
    for (let y = 1; y <= 4; y++)
      for (let lz = 0; lz < D; lz++)
        for (let lx = 0; lx < W; lx++) {
          const wall = lx === 0 || lx === W - 1 || lz === D - 1 || (lz === 4 && lx > 3);
          const pillar = (lx === 0 || lx === W - 1 || lx === 4) && lz === 0;
          if (pillar) p.set(lx, y, lz, pal.log);
          else if (wall) p.set(lx, y, lz, y === 4 ? pal.planks : ID.cobble);
        }
    for (let lz = -1; lz <= D; lz++) for (let lx = -1; lx <= W; lx++) p.set(lx, 5, lz, ID.cobbleSlab);
    // 용암 화덕
    p.set(1, 1, D - 2, ID.cobble);
    p.set(2, 1, D - 2, ID.cobble);
    p.set(1, 0, D - 3, ID.lava);
    p.set(2, 0, D - 3, ID.lava);
    p.set(1, 1, D - 3, ID.ironBars);
    p.set(2, 1, D - 3, ID.ironBars);
    p.face(3, 1, D - 2, ID.blastFurnace, 0);
    p.face(3, 2, D - 2, ID.furnace, 0);
    p.set(1, 1, 1, ID.smithing);
    p.face(2, 1, 1, ID.grindstone, 0);
    p.chest(5, 1, 3, 1, "village_smith");
    p.door(5, 1, 4, pal.door, 1);
    p.bed(5, 1, D - 2, ID.redBed, 2);
    this.interiorLight(p, 2, 1, 1);
    void r;
  }

  private library(p: Piece, pal: Palette, r: () => number) {
    const [W, D] = SIZES.library;
    this.walls(p, W, D, 4, pal, r);
    p.door(4, 1, 0, pal.door, 1);
    this.roof(p, W, D, 4, pal);
    for (let lx = 1; lx < W - 1; lx++) {
      p.set(lx, 1, D - 2, ID.bookshelf);
      p.set(lx, 2, D - 2, ID.bookshelf);
    }
    for (let lz = 2; lz < D - 2; lz++) p.set(1, 1, lz, ID.bookshelf);
    p.set(W - 2, 1, 2, ID.craftingTable);
    p.set(W - 2, 1, 3, ID.cartography);
    p.face(W - 2, 1, 4, ID.lectern, 3);
    p.bed(W - 3, 1, 5, ID.redBed, 2);
    this.interiorLight(p, 4, 1, 2);
    this.interiorLight(p, 2, 1, D - 3);
  }

  private farm(p: Piece, pal: Palette, r: () => number) {
    const [W, D] = SIZES.farm;
    const crop = r();
    for (let lz = 0; lz < D; lz++)
      for (let lx = 0; lx < W; lx++) {
        const border = lx === 0 || lz === 0 || lx === W - 1 || lz === D - 1;
        if (border) {
          p.set(lx, 0, lz, pal.log === ID.cutSandstone ? ID.cutSandstone : pal.log, pal.log === ID.cutSandstone ? 0 : p.axis(lz === 0 || lz === D - 1 ? 1 : 2));
          continue;
        }
        if (lx === Math.floor(W / 2)) {
          p.set(lx, 0, lz, ID.water);
          continue;
        }
        p.set(lx, 0, lz, ID.farmland);
        if (crop < 0.85) p.set(lx, 1, lz, ID.wheat, Math.floor(r() * 8));
        else p.set(lx, 1, lz, ID.pumpkin);
      }
    p.set(0, 1, 0, ID.composterLike);
  }

  private pen(p: Piece, pal: Palette, r: () => number) {
    const [W, D] = SIZES.pen;
    for (let lz = 0; lz < D; lz++)
      for (let lx = 0; lx < W; lx++) {
        const border = lx === 0 || lz === 0 || lx === W - 1 || lz === D - 1;
        if (!border) continue;
        if (lz === 0 && lx === Math.floor(W / 2)) p.face(lx, 1, lz, ID.oakGate, 1);
        else p.set(lx, 1, lz, pal.fence);
      }
    p.set(1, 1, D - 2, ID.hay);
    const kinds: MobKind[] = ["cow", "sheep", "pig"];
    const kind = kinds[Math.floor(r() * kinds.length)]!;
    for (let i = 0; i < 3; i++) {
      const [x, y, z] = p.world(2 + i, 1, 3);
      p.b.animal(x, y, z, kind);
    }
  }

  private lamp(p: Piece, pal: Palette) {
    p.set(1, 1, 1, pal.fence);
    p.set(1, 2, 1, pal.fence);
    p.set(1, 3, 1, pal.fence);
    p.set(1, 4, 1, ID.lantern);
  }

  private meetingPoint(b: Build, x: number, z: number, pal: Palette) {
    const g = this.ground(x, z);
    const p = new Piece(b, x - 2, g, z - 2, 0);
    for (let lz = -2; lz <= 5; lz++)
      for (let lx = -2; lx <= 5; lx++) {
        const [wx, wz] = p.at(lx, lz);
        const h = this.ground(wx, wz);
        for (let y = Math.min(h, g); y < g; y++) b.set(wx, y, wz, ID.cobble);
        b.set(wx, g, wz, lx >= 0 && lx <= 3 && lz >= 0 && lz <= 3 ? ID.cobble : pal === PALETTES.desert ? ID.smoothSandstone : ID.path);
        for (let y = g + 1; y <= g + 6; y++) b.set(wx, y, wz, 0);
      }
    // 우물: 테두리 조약돌, 가운데 물
    for (let lz = 0; lz <= 3; lz++)
      for (let lx = 0; lx <= 3; lx++) {
        const inner = lx > 0 && lx < 3 && lz > 0 && lz < 3;
        for (let y = -8; y <= 0; y++) p.set(lx, y, lz, inner ? (y < 0 ? ID.water : ID.water) : ID.cobble);
        if (!inner) p.set(lx, 1, lz, ID.cobble);
        if (inner) p.set(lx, 1, lz, 0);
      }
    for (const [lx, lz] of [
      [0, 0],
      [3, 0],
      [0, 3],
      [3, 3],
    ] as const) {
      p.set(lx, 2, lz, pal.fence);
      p.set(lx, 3, lz, pal.fence);
    }
    for (let lz = 0; lz <= 3; lz++) for (let lx = 0; lx <= 3; lx++) p.set(lx, 4, lz, ID.cobbleSlab);
    p.set(5, 1, 1, ID.bell);
    const [gx, gy, gz] = p.world(5, 1, 4);
    b.animal(gx, gy, gz, "iron_golem");
  }

  /** 집 안 일터 블록 하나 (주민 직업이 여기서 정해진다) */
  private workstation(p: Piece, lx: number, ly: number, lz: number, r: () => number) {
    const list = [ID.smoker, ID.loom, ID.stonecutter, ID.cauldron, ID.brewing, ID.fletching, ID.barrel, ID.composterLike, ID.lectern, ID.cartography];
    const id = list[Math.floor(r() * list.length)]!;
    p.face(lx, ly, lz, id, 0);
  }

  /* ───────────── 사막 피라미드 ───────────── */

  private pyramid(x: number, z: number, r: () => number): Build {
    const b = new Build();
    const S = 21;
    let base = Infinity;
    for (const [dx, dz] of [
      [-10, -10],
      [10, -10],
      [-10, 10],
      [10, 10],
      [0, 0],
    ] as const)
      base = Math.min(base, this.ground(x + dx, z + dz));
    const p = Piece.centered(b, x, base, z, Math.floor(r() * 4), 10, 10);
    // 아래를 받친다
    for (let lz = 0; lz < S; lz++)
      for (let lx = 0; lx < S; lx++) {
        const [wx, wz] = p.at(lx, lz);
        const g = this.ground(wx, wz);
        for (let y = base - 4; y <= base; y++) b.set(wx, y, wz, ID.sandstone);
        for (let y = base + 1; y <= Math.max(g, base + 1) + 2; y++) b.set(wx, y, wz, 0);
      }
    // 계단식 피라미드 껍데기
    for (let i = 0; i <= 10; i++)
      for (let lz = i; lz < S - i; lz++)
        for (let lx = i; lx < S - i; lx++) {
          const shell = lx === i || lz === i || lx === S - 1 - i || lz === S - 1 - i;
          p.set(lx, i + 1, lz, shell ? ID.sandstone : 0);
        }
    p.set(10, 11, 10, ID.sandstone);
    // 넓은 방
    for (let y = 1; y <= 7; y++) for (let lz = 5; lz <= 15; lz++) for (let lx = 5; lx <= 15; lx++) if (y <= Math.min(lx, lz, 20 - lx, 20 - lz) - 3) p.set(lx, y, lz, 0);
    // 앞 탑 두 개
    for (const tx of [0, 16]) {
      for (let y = 1; y <= 10; y++)
        for (let lz = 0; lz < 5; lz++)
          for (let lx = tx; lx < tx + 5; lx++) {
            const shell = lx === tx || lz === 0 || lx === tx + 4 || lz === 4;
            let id = shell ? ID.sandstone : 0;
            if (shell && lz === 0 && (y === 7 || y === 9)) id = ID.orangeTerracotta;
            if (shell && lz === 0 && y === 8 && lx === tx + 2) id = ID.blueTerracotta;
            if (y === 10) id = shell ? ID.cutSandstone : 0;
            p.set(lx, y, lz, id);
          }
      for (let lz = 0; lz < 5; lz++) for (let lx = tx; lx < tx + 5; lx++) p.set(lx, 11, lz, lx === tx || lx === tx + 4 || lz === 0 || lz === 4 ? ID.sandstoneSlab : 0);
      // 탑 꼭대기로 오르는 사다리 자리
      for (let y = 1; y <= 9; y++) p.set(tx + 2, y, 2, 0);
    }
    // 입구
    for (let y = 1; y <= 3; y++) for (let lx = 9; lx <= 11; lx++) for (let lz = 0; lz <= 6; lz++) p.set(lx, y, lz, 0);
    for (let lx = 8; lx <= 12; lx++) p.set(lx, 4, 0, ID.cutSandstone);
    p.set(10, 5, 0, ID.chiseledSandstone);
    // 바닥 무늬: 가운데 파란 테라코타, 둘레 주황
    for (let dz = -2; dz <= 2; dz++)
      for (let dx = -2; dx <= 2; dx++) {
        const d = Math.abs(dx) + Math.abs(dz);
        p.set(10 + dx, 0, 10 + dz, d === 0 ? ID.blueTerracotta : d <= 2 ? ID.orangeTerracotta : ID.sandstone);
      }
    // 숨은 보물방: 가운데 아래 수직 통로 → 방
    const top = -1;
    const roomY = -13;
    for (let y = roomY + 3; y <= top; y++) p.set(10, y, 10, 0);
    for (let y = roomY - 3; y <= roomY + 3; y++)
      for (let lz = 6; lz <= 14; lz++)
        for (let lx = 6; lx <= 14; lx++) {
          const inside = lx > 7 && lx < 13 && lz > 7 && lz < 13 && y >= roomY && y <= roomY + 2;
          p.set(lx, y, lz, inside ? 0 : ID.cutSandstone);
        }
    for (let y = roomY; y <= roomY + 2; y++) p.set(10, y, 10, 0);
    // 각 벽 가운데 움푹한 자리에 상자 4개
    for (const [lx, lz, d] of [
      [10, 7, 0],
      [10, 13, 1],
      [7, 10, 2],
      [13, 10, 3],
    ] as const) {
      p.set(lx, roomY + 1, lz, 0);
      p.set(lx, roomY + 2, lz, 0);
      p.chest(lx, roomY, lz, d, "desert_pyramid");
    }
    // 함정: 압력판 + 아래 TNT 3×3
    p.set(10, roomY, 10, ID.plate);
    for (let lz = 9; lz <= 11; lz++) for (let lx = 9; lx <= 11; lx++) p.set(lx, roomY - 2, lz, ID.tnt);
    p.set(10, roomY - 1, 10, ID.sandstone);
    return b;
  }

  /* ───────────── 정글 사원 ───────────── */

  private jungleTemple(x: number, z: number, r: () => number): Build {
    const b = new Build();
    const W = 12;
    const D = 15;
    const g = this.ground(x, z);
    const p = Piece.centered(b, x, g, z, Math.floor(r() * 4), 6, 7);
    const stone = () => (r() < 0.6 ? ID.mossy : ID.cobble);
    for (let lz = 0; lz < D; lz++)
      for (let lx = 0; lx < W; lx++) {
        const [wx, wz] = p.at(lx, lz);
        const h = this.ground(wx, wz);
        for (let y = Math.min(h, g) - 4; y <= g; y++) b.set(wx, y, wz, stone());
        for (let y = g + 1; y <= g + 14; y++) b.set(wx, y, wz, 0);
      }
    for (let y = 1; y <= 10; y++) {
      const inset = y > 7 ? 2 : y > 4 ? 1 : 0;
      for (let lz = inset; lz < D - inset; lz++)
        for (let lx = inset; lx < W - inset; lx++) {
          const shell = lx === inset || lz === inset || lx === W - 1 - inset || lz === D - 1 - inset;
          const floor = y === 4 || y === 7;
          p.set(lx, y, lz, shell || floor ? stone() : 0);
        }
    }
    for (let lz = 2; lz < D - 2; lz++) for (let lx = 2; lx < W - 2; lx++) p.set(lx, 11, lz, stone());
    // 입구 + 위층으로 가는 구멍
    for (let y = 1; y <= 2; y++) {
      p.set(5, y, 0, 0);
      p.set(6, y, 0, 0);
    }
    p.set(5, 4, 5, 0);
    p.set(5, 7, 5, 0);
    for (let y = 1; y <= 7; y++) p.set(5, y, 6, ID.ladder, ladderMeta(p, 1));
    // 아래층: 상자 두 개 (하나는 숨은 방)
    p.chest(2, 1, D - 2, 1, "desert_pyramid");
    p.chest(W - 3, 5, D - 3, 1, "dungeon");
    // 화살 함정 대신 거미줄 + 생성기 없음
    p.set(4, 1, 8, ID.cobweb);
    p.set(7, 1, 9, ID.cobweb);
    p.set(5, 8, 7, ID.torch);
    return b;
  }

  /* ───────────── 이글루 ───────────── */

  private igloo(x: number, z: number, r: () => number): Build {
    const b = new Build();
    const g = this.ground(x, z);
    const p = new Piece(b, x, g, z, Math.floor(r() * 4));
    const R = 3.6;
    for (let lz = -4; lz <= 4; lz++)
      for (let lx = -4; lx <= 4; lx++) {
        const [wx, wz] = p.at(lx, lz);
        const h = this.ground(wx, wz);
        for (let y = Math.min(h, g); y <= g; y++) b.set(wx, y, wz, ID.snowBlock);
        for (let y = 1; y <= 5; y++) {
          const d = Math.hypot(lx, (y - 0.5) * 1.15, lz);
          if (d > R + 0.5) continue;
          p.set(lx, y, lz, d > R - 0.6 ? ID.snowBlock : 0);
        }
      }
    // 입구 (앞, −z)
    for (let lz = -5; lz <= -3; lz++)
      for (let lx = -1; lx <= 1; lx++)
        for (let y = 1; y <= 3; y++) {
          const wall = lx !== 0 || y === 3;
          p.set(lx, y, lz, wall ? ID.snowBlock : 0);
        }
    p.set(0, 1, -3, 0);
    p.set(0, 2, -3, 0);
    p.set(-2, 2, 0, ID.ice);
    p.set(2, 2, 0, ID.ice);
    // 안: 침대 · 화로 · 작업대 · 카펫
    for (let lz = -2; lz <= 2; lz++) for (let lx = -2; lx <= 2; lx++) p.set(lx, 0, lz, ID.snowBlock);
    p.bed(-2, 1, 0, ID.redBed, 1);
    p.face(2, 1, 1, ID.furnace, 3);
    p.set(2, 1, -1, ID.craftingTable);
    p.set(0, 1, 0, ID.whiteCarpet);
    p.set(-2, 1, -1, ID.torch, 0);
    p.set(-1, 1, -2, ID.redCarpet);
    // 절반은 지하실: 다락문 + 사다리 + 돌 벽돌 방
    if (r() < 0.5) {
      const depth = 4 + Math.floor(r() * 6);
      p.face(1, 0, 1, ID.spruceTrap, 1, 8);
      for (let y = -depth; y < 0; y++) {
        p.set(1, y, 1, ID.ladder, ladderMeta(p, 0));
        p.set(1, y, 2, ID.stoneBricks);
        p.set(0, y, 1, ID.stoneBricks);
        p.set(2, y, 1, ID.stoneBricks);
        p.set(1, y, 0, ID.stoneBricks);
      }
      const ry = -depth - 3;
      for (let y = ry - 1; y <= ry + 3; y++)
        for (let lz = -3; lz <= 3; lz++)
          for (let lx = -2; lx <= 6; lx++) {
            const shell = y === ry - 1 || y === ry + 3 || lx === -2 || lx === 6 || lz === -3 || lz === 3;
            const id = shell ? (r() < 0.25 ? ID.mossyBricks : r() < 0.15 ? ID.crackedBricks : ID.stoneBricks) : 0;
            p.set(lx, y, lz, id);
          }
      for (let y = ry; y < -depth; y++) p.set(1, y, 1, ID.ladder, ladderMeta(p, 0));
      p.set(1, ry + 3, 1, 0);
      p.chest(-1, ry, -2, 0, "igloo");
      // 철창 우리 두 칸
      for (const cz of [-2, 1])
        for (let y = ry; y <= ry + 2; y++) {
          for (const cx of [3, 4, 5]) p.set(cx, y, cz === -2 ? -1 : 1, ID.ironBars);
          p.set(3, y, cz === -2 ? -2 : 2, ID.ironBars);
        }
      p.set(-1, ry, 2, ID.cobweb);
      p.set(0, ry + 2, 0, ID.torch, 0);
      p.set(-1, ry + 1, 0, ID.redCarpet);
    }
    return b;
  }

  /* ───────────── 마녀의 오두막 ───────────── */

  private swampHut(x: number, z: number, r: () => number): Build {
    const b = new Build();
    const p = Piece.centered(b, x, SEA + 2, z, Math.floor(r() * 4), 3, 4);
    const W = 7;
    const D = 9;
    // 기둥
    for (const [lx, lz] of [
      [1, 2],
      [5, 2],
      [1, 7],
      [5, 7],
    ] as const) {
      const [wx, wz] = p.at(lx, lz);
      for (let y = this.ground(wx, wz) + 1; y <= SEA + 2; y++) b.set(wx, y, wz, ID.oakLog);
    }
    for (let lz = 1; lz < D; lz++) for (let lx = 0; lx < W; lx++) p.set(lx, 1, lz, ID.sprucePlanks);
    for (let y = 2; y <= 4; y++)
      for (let lz = 2; lz < D; lz++)
        for (let lx = 1; lx < W - 1; lx++) {
          const edge = lx === 1 || lx === W - 2 || lz === 2 || lz === D - 1;
          const corner = (lx === 1 || lx === W - 2) && (lz === 2 || lz === D - 1);
          p.set(lx, y, lz, corner ? ID.oakLog : edge ? ID.sprucePlanks : 0);
        }
    p.set(3, 2, 2, 0);
    p.set(3, 3, 2, 0);
    p.set(1, 3, 5, ID.glassPane);
    p.set(5, 3, 5, ID.glassPane);
    // 지붕
    for (let lz = 0; lz <= D; lz++) {
      for (let lx = 0; lx < W; lx++) p.set(lx, 5, lz, ID.sprucePlanks);
      p.face(-1, 5, lz, ID.spruceStairs, 3);
      p.face(W, 5, lz, ID.spruceStairs, 2);
    }
    for (let lz = 1; lz <= D - 1; lz++) for (let lx = 1; lx < W - 1; lx++) p.set(lx, 6, lz, ID.sprucePlanks);
    p.set(2, 2, 7, ID.craftingTable);
    p.chest(4, 2, 7, 1, "swamp_hut");
    p.set(4, 2, 3, ID.torch);
    return b;
  }

  /* ───────────── 폐허가 된 차원문 ───────────── */

  private ruinedPortal(x: number, z: number, r: () => number): Build {
    const b = new Build();
    const g = this.ground(x, z);
    const buried = r() < 0.3 ? -2 : 0;
    const p = new Piece(b, x - 2, g + buried, z, Math.floor(r() * 4));
    // 주변 네더랙 · 마그마 얼룩
    for (let lz = -5; lz <= 5; lz++)
      for (let lx = -4; lx <= 8; lx++) {
        const d = Math.hypot(lx - 2, lz);
        if (d > 5.5 || r() < d / 7) continue;
        const [wx, wz] = p.at(lx, lz);
        const h = this.ground(wx, wz);
        b.set(wx, h, wz, r() < 0.12 ? ID.magma : r() < 0.25 ? ID.stoneBricks : ID.netherrack);
      }
    // 4×5 흑요석 틀 (일부 빠지거나 우는 흑요석)
    for (let ly = 0; ly <= 4; ly++)
      for (let lx = 0; lx <= 3; lx++) {
        const frame = lx === 0 || lx === 3 || ly === 0 || ly === 4;
        if (!frame) {
          p.set(lx, ly + 1, 0, 0);
          continue;
        }
        const roll = r();
        if (roll < 0.22) continue;
        p.set(lx, ly + 1, 0, roll < 0.34 ? ID.cryingObsidian : ID.obsidian);
      }
    for (let lx = -1; lx <= 4; lx++) {
      const [wx, wz] = p.at(lx, 0);
      for (let y = this.ground(wx, wz) + 1; y <= p.oy; y++) b.set(wx, y, wz, ID.netherrack);
    }
    if (r() < 0.6) p.set(5, 1, 1, ID.goldBlock);
    p.chest(-2, 1, 2, 1, "ruined_portal");
    p.set(4, 1, -2, ID.stoneBricks);
    p.set(4, 2, -2, ID.brickSlab);
    return b;
  }

  /* ───────────── 사막 우물 ───────────── */

  private well(x: number, z: number): Build {
    const b = new Build();
    const g = this.ground(x, z);
    const p = new Piece(b, x - 2, g, z - 2, 0);
    for (let lz = 0; lz <= 4; lz++)
      for (let lx = 0; lx <= 4; lx++) {
        p.set(lx, 0, lz, ID.sandstone);
        p.set(lx, -1, lz, ID.sandstone);
        const edge = lx === 0 || lz === 0 || lx === 4 || lz === 4;
        p.set(lx, 1, lz, edge ? ID.sandstoneSlab : 0);
      }
    for (let lz = 1; lz <= 3; lz++) for (let lx = 1; lx <= 3; lx++) p.set(lx, 1, lz, ID.sandstone);
    p.set(2, 1, 2, ID.water);
    p.set(2, 0, 2, ID.water);
    p.set(2, -1, 2, ID.water);
    for (const [lx, lz] of [
      [1, 1],
      [3, 1],
      [1, 3],
      [3, 3],
    ] as const) {
      p.set(lx, 2, lz, ID.sandstone);
      p.set(lx, 3, lz, ID.sandstone);
    }
    for (let lz = 1; lz <= 3; lz++) for (let lx = 1; lx <= 3; lx++) p.set(lx, 4, lz, ID.sandstoneSlab);
    p.set(2, 4, 2, ID.sandstone);
    return b;
  }

  /* ───────────── 폐광 ───────────── */

  private mineshaft(x: number, z: number, r: () => number): Build {
    const b = new Build();
    const y0 = 18 + Math.floor(r() * 26);
    // 가운데 방
    for (let y = y0; y <= y0 + 4; y++)
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) b.set(x + dx, y, z + dz, 0);
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) b.set(x + dx, y0 - 1, z + dz, B.dirt);
    let budget = 26;
    const corridor = (sx: number, sy: number, sz: number, dx: number, dz: number, depth: number) => {
      if (budget-- <= 0 || depth > 4) return;
      const len = 12 + Math.floor(r() * 4) * 5;
      const rails = r() < 0.6;
      const webby = r() < 0.2;
      let spawnerPlaced = !webby;
      for (let i = 0; i < len; i++) {
        const cx = sx + dx * i;
        const cz = sz + dz * i;
        if (Math.abs(cx - x) > 85 || Math.abs(cz - z) > 85) return;
        const px = dz;
        const pz = dx;
        for (let w = -1; w <= 1; w++) {
          const wx = cx + px * w;
          const wz = cz + pz * w;
          for (let y = sy; y <= sy + 2; y++) b.set(wx, y, wz, 0);
          // 바닥이 비어 있으면 판자 다리 (청크 생성 순서 때문에 항상 놓되 무늬만 바꾼다)
          if (r() < 0.25) b.set(wx, sy - 1, wz, ID.oakPlanks);
          if (webby && r() < 0.25) b.set(wx, sy + (r() < 0.5 ? 2 : 1), wz, ID.cobweb);
        }
        if (rails && r() < 0.85) b.set(cx, sy, cz, ID.rail, dx !== 0 ? 1 : 0);
        // 4칸마다 버팀목: 울타리 두 개 + 판자 세 개
        if (i % 4 === 2) {
          b.set(cx - px, sy, cz - pz, ID.oakFence);
          b.set(cx - px, sy + 1, cz - pz, ID.oakFence);
          b.set(cx + px, sy, cz + pz, ID.oakFence);
          b.set(cx + px, sy + 1, cz + pz, ID.oakFence);
          for (let w = -1; w <= 1; w++) b.set(cx + px * w, sy + 2, cz + pz * w, ID.oakPlanks);
          if (r() < 0.1) b.set(cx + px, sy + 1, cz + pz, ID.torch, 0);
        }
        if (r() < 0.012) b.chest(cx + px, sy, cz + pz, dz !== 0 ? (dz > 0 ? 3 : 2) : dx > 0 ? 1 : 0, "mineshaft");
        if (!spawnerPlaced && i > len / 2) {
          b.spawner(cx, sy, cz, 2);
          spawnerPlaced = true;
        }
      }
      const ex = sx + dx * len;
      const ez = sz + dz * len;
      // 갈림길
      for (let y = sy; y <= sy + 2; y++) for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) b.set(ex + a, y, ez + c, 0);
      const ny = sy + (r() < 0.3 ? (r() < 0.5 ? -4 : 4) : 0);
      const nyc = Math.max(8, Math.min(60, ny));
      if (nyc !== sy) for (let y = Math.min(sy, nyc); y <= Math.max(sy, nyc) + 2; y++) for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) b.set(ex + a, y, ez + c, 0);
      if (r() < 0.8) corridor(ex + dx * 2, nyc, ez + dz * 2, dx, dz, depth + 1);
      if (r() < 0.6) corridor(ex + dz * 2, nyc, ez + dx * 2, dz, dx, depth + 1);
      if (r() < 0.6) corridor(ex - dz * 2, nyc, ez - dx * 2, -dz, -dx, depth + 1);
    };
    corridor(x + 5, y0, z, 1, 0, 0);
    corridor(x - 5, y0, z, -1, 0, 0);
    if (r() < 0.7) corridor(x, y0, z + 5, 0, 1, 0);
    if (r() < 0.7) corridor(x, y0, z - 5, 0, -1, 0);
    return b;
  }

  /* ───────────── 던전 (청크 안에서만) ───────────── */

  /* ───────────── 요새 (엔드 차원문) ───────────── */

  private stronghold(x: number, z: number, r: () => number): Build {
    const b = new Build();
    const Y = 18 + Math.floor(r() * 12);
    const p = Piece.centered(b, x, Y, z, Math.floor(r() * 4), 0, 0);
    const brick = () => {
      const v = r();
      return v < 0.6 ? ID.stoneBricks : v < 0.8 ? ID.mossyBricks : v < 0.95 ? ID.crackedBricks : ID.infested;
    };
    /** 벽돌 껍데기 + 안은 비운 상자 */
    const shell = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
      for (let y = y0; y <= y1; y++)
        for (let lz = z0; lz <= z1; lz++)
          for (let lx = x0; lx <= x1; lx++) {
            const edge = lx === x0 || lx === x1 || lz === z0 || lz === z1 || y === y0 || y === y1;
            p.set(lx, y, lz, edge ? brick() : 0);
          }
    };
    const open = (x0: number, z0: number, x1: number, z1: number, h = 3) => {
      for (let y = 1; y <= h; y++) for (let lz = z0; lz <= z1; lz++) for (let lx = x0; lx <= x1; lx++) p.set(lx, y, lz, 0);
    };

    /* 차원문 방 */
    shell(-6, 0, -9, 6, 8, 9);
    for (let lz = 0; lz <= 7; lz++) for (let lx = -3; lx <= 3; lx++) p.set(lx, 1, lz, ID.stoneBricks);
    for (let lz = 2; lz <= 4; lz++) for (let lx = -1; lx <= 1; lx++) p.set(lx, 1, lz, ID.lava);
    for (let lx = -1; lx <= 1; lx++) p.face(lx, 1, -1, ID.brickStairs, 1);
    for (let lx = -3; lx <= 3; lx++) if (Math.abs(lx) > 1) p.set(lx, 1, -1, ID.stoneBricks);
    const eye = () => (r() < 0.1 ? 4 : 0);
    for (let lz = 2; lz <= 4; lz++) {
      p.face(-2, 2, lz, ID.frame, 2, eye());
      p.face(2, 2, lz, ID.frame, 3, eye());
    }
    for (let lx = -1; lx <= 1; lx++) {
      p.face(lx, 2, 1, ID.frame, 0, eye());
      p.face(lx, 2, 5, ID.frame, 1, eye());
    }
    // 양옆 용암 웅덩이 · 철창 창문
    for (const lx of [-5, 5]) for (let lz = 4; lz <= 7; lz++) p.set(lx, 0, lz, ID.lava);
    for (const lx of [-6, 6]) for (let lz = -6; lz <= 6; lz += 3) for (let y = 3; y <= 4; y++) p.set(lx, y, lz, ID.ironBars);
    b.spawner(...p.world(0, 1, -5), 3);
    open(-1, -9, 1, -9);

    /* 긴 복도 */
    shell(-2, 0, -42, 2, 4, -10);
    open(-1, -10, 1, -9);
    for (let lz = -40; lz <= -12; lz += 7) p.set(-1, 2, lz, ID.torch, ladderMeta(p, 3));
    for (let lz = -40; lz <= -12; lz++) if (r() < 0.05) p.set(r() < 0.5 ? -1 : 1, 1, lz, ID.cobweb);
    /* 갈림길 */
    shell(-25, 0, -27, -3, 4, -23);
    shell(3, 0, -27, 25, 4, -23);
    open(-3, -26, 3, -24);
    open(-24, -26, -3, -24);
    open(3, -26, 24, -24);

    /* 서재 (+x) */
    shell(25, 0, -34, 39, 9, -16);
    open(25, -26, 25, -24);
    for (let lz = -33; lz <= -17; lz++)
      for (let lx = 26; lx <= 38; lx++) {
        const wallSide = lx === 26 || lx === 38 || lz === -33 || lz === -17;
        if (!wallSide) continue;
        if (lx === 26 && lz >= -26 && lz <= -24) continue;
        for (let y = 1; y <= 4; y++) p.set(lx, y, lz, ID.bookshelf);
      }
    for (const lz of [-30, -26, -22, -19]) for (let lx = 29; lx <= 35; lx++) for (let y = 1; y <= 3; y++) p.set(lx, y, lz, lx === 32 ? 0 : ID.bookshelf);
    for (let lz = -32; lz <= -18; lz++) for (let lx = 27; lx <= 37; lx++) if (r() < 0.04) p.set(lx, 4 + Math.floor(r() * 4), lz, ID.cobweb);
    p.chest(37, 1, -18, 3, "stronghold_library");
    if (r() < 0.6) p.chest(37, 1, -32, 3, "stronghold_library");
    for (const lz of [-30, -22]) p.set(31, 4, lz, ID.lantern);

    /* 창고 (−x) : 철문 + 버튼 */
    shell(-33, 0, -29, -25, 5, -21);
    open(-25, -25, -25, -25, 2);
    p.door(-25, 1, -25, ID.ironDoor, 2);
    p.set(-24, 2, -24, ID.button, p.dir(2));
    p.set(-26, 2, -26, ID.button, p.dir(3));
    p.chest(-32, 1, -28, 2, "stronghold_corridor");
    p.chest(-32, 1, -22, 2, "stronghold_corridor");
    p.set(-29, 2, -28, ID.torch, ladderMeta(p, 1));

    /* 감옥 (−z 끝) */
    shell(-6, 0, -52, 6, 6, -43);
    open(-1, -43, 1, -42);
    for (let y = 1; y <= 3; y++)
      for (let lz = -51; lz <= -48; lz++) {
        p.set(-2, y, lz, ID.stoneBricks);
        p.set(2, y, lz, ID.stoneBricks);
      }
    for (let lx = -5; lx <= 5; lx++) if (Math.abs(lx) !== 2) for (let y = 1; y <= 3; y++) p.set(lx, y, -48, ID.ironBars);
    p.door(-4, 1, -48, ID.ironDoor, 0);
    p.door(4, 1, -48, ID.ironDoor, 0);
    p.set(0, 3, -44, ID.torch, ladderMeta(p, 0));
    return b;
  }

  /* ───────────── 해저 유적 ───────────── */

  private monument(x: number, z: number, r: () => number): Build {
    const b = new Build();
    const Y = SEA - 24;
    const set = (dx: number, y: number, dz: number, id: number) => b.set(x + dx, Y + y, z + dz, id);
    // 터 고르기: 물로 채우고 바닥 받침
    for (let dz = -29; dz <= 29; dz++)
      for (let dx = -29; dx <= 29; dx++) {
        const g = this.ground(x + dx, z + dz);
        for (let y = Y + 1; y <= SEA; y++) b.set(x + dx, y, z + dz, ID.water);
        set(dx, 0, dz, ID.prismBricks);
        if ((dx % 7 === 0 && dz % 7 === 0) || Math.abs(dx) === 29 || Math.abs(dz) === 29) for (let y = Math.min(g, Y); y < Y; y++) b.set(x + dx, y, z + dz, ID.prismarine);
      }
    /** 속이 물로 찬 상자 껍데기 */
    const shell = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, top = true) => {
      for (let y = y0; y <= y1; y++)
        for (let dz = z0; dz <= z1; dz++)
          for (let dx = x0; dx <= x1; dx++) {
            const side = dx === x0 || dx === x1 || dz === z0 || dz === z1;
            const roof = y === y1 && top;
            if (!side && !roof) continue;
            const corner = (dx === x0 || dx === x1) && (dz === z0 || dz === z1);
            let id = y === y1 || y === y0 ? ID.darkPrism : ID.prismBricks;
            if (corner && y === y1) id = ID.seaLantern;
            else if (side && !roof && y === y0 + 3 && (dx + dz) % 6 === 0) id = ID.seaLantern;
            else if (side && !roof && r() < 0.25) id = ID.prismarine;
            set(dx, y, dz, id);
          }
    };
    shell(-22, 1, -22, 22, 8, 22);
    shell(-14, 9, -14, 14, 15, 14);
    shell(-7, 16, -7, 7, 21, 7);
    // 위층으로 뚫린 구멍
    for (let dz = -12; dz <= 12; dz++) for (let dx = -12; dx <= 12; dx++) set(dx, 8, dz, ID.water);
    for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) set(dx, 15, dz, ID.water);
    // 양 날개 탑
    for (const side of [-1, 1]) {
      shell(side < 0 ? -29 : 23, 1, -14, side < 0 ? -23 : 29, 12, 14);
      for (let dz = -2; dz <= 2; dz++) for (let y = 2; y <= 5; y++) set(side * 22, y, dz, ID.water);
    }
    // 정문
    for (let dx = -2; dx <= 2; dx++) for (let y = 1; y <= 5; y++) set(dx, y, -22, ID.water);
    for (const dx of [-3, 3]) for (let y = 1; y <= 7; y++) for (let dz = -27; dz <= -22; dz++) set(dx, y, dz, y === 7 ? ID.seaLantern : ID.prismBricks);
    for (let dx = -3; dx <= 3; dx++) for (let dz = -27; dz <= -22; dz++) set(dx, 7, dz, ID.darkPrism);
    // 안쪽 칸막이
    for (const dz of [-8, 8])
      for (let dx = -21; dx <= 21; dx++) {
        if (Math.abs(dx) < 3 || Math.abs(dx) % 9 === 0) continue;
        for (let y = 1; y <= 4; y++) set(dx, y, dz, ID.prismBricks);
      }
    // 금 블록 8개를 감싼 핵
    for (let dz = -3; dz <= 2; dz++)
      for (let dx = -3; dx <= 2; dx++)
        for (let y = 1; y <= 5; y++) {
          const edge = dx === -3 || dx === 2 || dz === -3 || dz === 2 || y === 1 || y === 5;
          set(dx, y, dz, edge ? ID.darkPrism : ID.water);
        }
    for (let dz = -1; dz <= 0; dz++) for (let dx = -1; dx <= 0; dx++) for (let y = 2; y <= 3; y++) set(dx, y, dz, ID.goldBlock);
    for (let y = 2; y <= 3; y++) set(-1, y, -3, ID.water);
    // 스펀지 방 천장
    for (let i = 0; i < 10; i++) set(-12 + Math.floor(r() * 24), 14, -12 + Math.floor(r() * 24), ID.wetSponge);
    // 수호자
    for (let i = 0; i < 7; i++) {
      const a = r() * Math.PI * 2;
      const d = 6 + r() * 20;
      b.animal(x + Math.round(Math.cos(a) * d), Y + 2 + Math.floor(r() * 12), z + Math.round(Math.sin(a) * d), "guardian");
    }
    return b;
  }

  /* ───────────── 난파선 ───────────── */

  private shipwreck(x: number, z: number, r: () => number): Build {
    const b = new Build();
    const g = this.ground(x, z);
    const beached = g > SEA;
    const p = Piece.centered(b, x, g - 1, z, Math.floor(r() * 4), 0, 8);
    const plank = r() < 0.5 ? ID.sprucePlanks : ID.oakPlanks;
    const log = plank === ID.sprucePlanks ? ID.spruceLog : ID.oakLog;
    const empty = (wy: number) => (wy <= SEA && !beached ? ID.water : 0);
    const put = (lx: number, ly: number, lz: number, id: number) => {
      if (id !== 0 && r() < 0.12) id = empty(p.oy + ly);
      p.set(lx, ly, lz, id);
    };
    for (let lz = 0; lz <= 17; lz++) {
      const narrow = lz < 3 ? 3 - lz : lz > 15 ? lz - 15 : 0;
      const half = 3 - Math.min(2, narrow);
      for (let ly = 0; ly <= 4; ly++) {
        const w = ly === 0 ? Math.max(0, half - 2) : ly === 1 ? half - 1 : half;
        for (let lx = -half; lx <= half; lx++) {
          if (Math.abs(lx) > w) continue;
          const hull = ly === 0 || Math.abs(lx) === w || lz === 0 || lz === 17;
          if (ly === 4) put(lx, ly, lz, Math.abs(lx) === w ? log : r() < 0.7 ? plank : empty(p.oy + ly));
          else if (hull) put(lx, ly, lz, plank);
          else p.set(lx, ly, lz, empty(p.oy + ly));
        }
      }
    }
    // 선실
    for (let lz = 12; lz <= 16; lz++)
      for (let lx = -2; lx <= 2; lx++)
        for (let ly = 5; ly <= 8; ly++) {
          const wall = Math.abs(lx) === 2 || lz === 12 || lz === 16 || ly === 8;
          if (lz === 12 && lx === 0 && ly <= 6) p.set(lx, ly, lz, empty(p.oy + ly));
          else if (wall) put(lx, ly, lz, plank);
          else p.set(lx, ly, lz, empty(p.oy + ly));
        }
    // 돛대
    const mast = 5 + Math.floor(r() * 8);
    for (let ly = 5; ly < 5 + mast; ly++) p.set(0, ly, 7, log, p.axis(0));
    p.chest(0, 1, 4, 0, "shipwreck_supply");
    p.chest(0, 5, 15, 0, "shipwreck_treasure");
    if (r() < 0.5) p.chest(-1, 1, 10, 3, "shipwreck_supply");
    return b;
  }

  /* ───────────── 바다 폐허 ───────────── */

  private oceanRuin(x: number, z: number, r: () => number, warm: boolean): Build {
    const b = new Build();
    const big = r() < 0.3;
    const n = big ? 9 : 5;
    const g = this.ground(x, z);
    const p = Piece.centered(b, x, g, z, Math.floor(r() * 4), Math.floor(n / 2), Math.floor(n / 2));
    const stone = () => {
      if (warm) return r() < 0.5 ? ID.sandstone : r() < 0.5 ? ID.cutSandstone : ID.chiseledSandstone;
      const v = r();
      return v < 0.5 ? ID.stoneBricks : v < 0.75 ? ID.mossyBricks : ID.crackedBricks;
    };
    for (let lz = 0; lz < n; lz++)
      for (let lx = 0; lx < n; lx++) {
        p.set(lx, 0, lz, r() < 0.8 ? stone() : warm ? ID.sand : ID.gravel);
        const wall = lx === 0 || lz === 0 || lx === n - 1 || lz === n - 1;
        const h = wall ? 1 + Math.floor(r() * (big ? 5 : 3)) : 0;
        for (let y = 1; y <= h; y++) if (r() < 0.8) p.set(lx, y, lz, stone());
        if (!wall) for (let y = 1; y <= 4; y++) p.set(lx, y, lz, p.oy + y <= SEA ? ID.water : 0);
      }
    p.chest(1, 1, 1, 0, "underwater_ruin");
    return b;
  }

  /* ───────────── 약탈자 전초기지 ───────────── */

  private outpost(x: number, z: number, r: () => number): Build {
    const b = new Build();
    const g = this.ground(x, z);
    const p = Piece.centered(b, x, g, z, Math.floor(r() * 4), 0, 0);
    const wall = ID.birchPlanks;
    for (let lz = -5; lz <= 5; lz++)
      for (let lx = -5; lx <= 5; lx++) {
        const [wx, wz] = p.at(lx, lz);
        const h = this.ground(wx, wz);
        for (let y = h; y < g; y++) b.set(wx, y, wz, ID.cobble);
        for (let y = g + 1; y <= g + 24; y++) b.set(wx, y, wz, 0);
      }
    for (let lz = -4; lz <= 4; lz++) for (let lx = -4; lx <= 4; lx++) p.set(lx, 0, lz, ID.cobble);
    for (let y = 1; y <= 17; y++)
      for (let lz = -3; lz <= 3; lz++)
        for (let lx = -3; lx <= 3; lx++) {
          const corner = Math.abs(lx) === 3 && Math.abs(lz) === 3;
          const side = Math.abs(lx) === 3 || Math.abs(lz) === 3;
          if (corner) p.set(lx, y, lz, ID.spruceLog);
          else if (side) {
            const win = (y % 6 === 3 || y % 6 === 4) && (lx === 0 || lz === 0);
            const door = lz === -3 && lx === 0 && y <= 2;
            p.set(lx, y, lz, win || door ? 0 : y === 1 ? ID.cobble : wall);
          } else if (y % 6 === 0) p.set(lx, y, lz, lx === 2 && lz === 2 ? 0 : ID.sprucePlanks);
        }
    for (let y = 1; y <= 18; y++) p.set(2, y, 2, ID.ladder, ladderMeta(p, 0));
    // 꼭대기 망루
    for (let lz = -5; lz <= 5; lz++)
      for (let lx = -5; lx <= 5; lx++) {
        if (!(lx === 2 && lz === 2)) p.set(lx, 18, lz, ID.sprucePlanks);
        const edge = Math.abs(lx) === 5 || Math.abs(lz) === 5;
        if (edge) p.set(lx, 19, lz, ID.spruceFence);
        if (Math.abs(lx) === 4 && Math.abs(lz) === 4) for (let y = 19; y <= 22; y++) p.set(lx, y, lz, ID.spruceLog);
      }
    for (let lz = -5; lz <= 5; lz++) for (let lx = -5; lx <= 5; lx++) p.set(lx, 23, lz, ID.spruceSlab);
    p.chest(-3, 19, 3, 1, "pillager_outpost");
    p.set(0, 19, -4, ID.torch, 0);
    for (const [lx, ly, lz] of [
      [0, 19, 0],
      [-2, 19, -2],
      [4, 1, -7],
      [-5, 1, -8],
      [6, 1, 3],
    ] as const) {
      const [wx, wy, wz] = p.world(lx, ly, lz);
      b.animal(wx, wy, wz, "pillager");
    }
    // 철 골렘 우리
    if (r() < 0.6) {
      const ox = 11;
      for (let lz = -2; lz <= 2; lz++)
        for (let lx = ox - 2; lx <= ox + 2; lx++) {
          const [wx, wz] = p.at(lx, lz);
          const h = this.ground(wx, wz);
          for (let y = h + 1; y <= h + 4; y++) b.set(wx, y, wz, 0);
          const edge = Math.abs(lx - ox) === 2 || Math.abs(lz) === 2;
          if (edge) for (let y = h + 1; y <= h + 3; y++) b.set(wx, y, wz, ID.spruceFence);
          b.set(wx, h + 4, wz, ID.spruceSlab);
        }
      const [wx, wz] = p.at(ox, 0);
      b.animal(wx, this.ground(wx, wz) + 1, wz, "iron_golem");
    }
    return b;
  }

  private dungeons(blocks: Uint8Array, meta: Uint8Array, cx: number, cz: number, out: StructureOut) {
    const rnd = mulberry32((this.gen.seed ^ Math.imul(cx, 0x2f6b) ^ Math.imul(cz, 0x1a3d) ^ 0xd0d) >>> 0);
    const solid = (id: number) => id !== 0 && id !== B.water && id !== B.lava && id !== B.cobweb;
    for (let attempt = 0; attempt < 8; attempt++) {
      const rx = rnd() < 0.5 ? 2 : 3;
      const rz = rnd() < 0.5 ? 2 : 3;
      const x = rx + 1 + Math.floor(rnd() * (CS - 2 * rx - 2));
      const z = rz + 1 + Math.floor(rnd() * (CS - 2 * rz - 2));
      const y = 6 + Math.floor(rnd() * 50);
      if (rnd() > 0.5) continue;
      let openings = 0;
      let ok = true;
      for (let dx = -rx - 1; dx <= rx + 1 && ok; dx++)
        for (let dz = -rz - 1; dz <= rz + 1 && ok; dz++)
          for (let dy = -1; dy <= 4; dy++) {
            const id = blocks[idx(x + dx, y + dy, z + dz)]!;
            if ((dy === -1 || dy === 4) && !solid(id)) ok = false;
            const wall = Math.abs(dx) === rx + 1 || Math.abs(dz) === rz + 1;
            if (wall && dy === 0 && id === 0 && blocks[idx(x + dx, y + 1, z + dz)] === 0) openings++;
            if (id === B.water || id === B.lava) ok = false;
          }
      if (!ok || openings < 1 || openings > 5) continue;
      for (let dx = -rx - 1; dx <= rx + 1; dx++)
        for (let dz = -rz - 1; dz <= rz + 1; dz++)
          for (let dy = -1; dy <= 4; dy++) {
            const i = idx(x + dx, y + dy, z + dz);
            const wall = Math.abs(dx) === rx + 1 || Math.abs(dz) === rz + 1;
            if (dy === -1) blocks[i] = rnd() < 0.25 ? ID.cobble : ID.mossy;
            else if (dy === 4) {
              if (solid(blocks[i]!)) blocks[i] = ID.cobble;
            } else if (wall) {
              if (dy < 4 && solid(blocks[i]!) && blocks[idx(x + dx, y - 1, z + dz)] !== 0) blocks[i] = ID.cobble;
            } else blocks[i] = 0;
            meta[i] = 0;
          }
      const kind = rnd() < 0.5 ? 0 : rnd() < 0.5 ? 1 : 2;
      blocks[idx(x, y, z)] = B.spawner;
      meta[idx(x, y, z)] = kind;
      out.spawners.push([cx * CS + x, y, cz * CS + z, kind]);
      let chests = 0;
      for (let t = 0; t < 12 && chests < 2; t++) {
        const dx = Math.floor(rnd() * (rx * 2 + 1)) - rx;
        const dz = Math.floor(rnd() * (rz * 2 + 1)) - rz;
        const byWall = Math.abs(dx) === rx || Math.abs(dz) === rz;
        if (!byWall || (dx === 0 && dz === 0)) continue;
        const i = idx(x + dx, y, z + dz);
        if (blocks[i] !== 0) continue;
        blocks[i] = B.chest;
        meta[i] = Math.abs(dz) === rz ? (dz > 0 ? 1 : 0) : dx > 0 ? 3 : 2;
        out.loot.push({ x: cx * CS + x + dx, y, z: cz * CS + z + dz, table: "dungeon" });
        chests++;
      }
      return;
    }
  }
}

const SIZES = {
  small: [5, 5],
  house: [7, 7],
  big: [9, 7],
  smith: [8, 8],
  library: [9, 8],
  farm: [7, 9],
  pen: [7, 7],
  lamp: [3, 3],
} as const;
const DOORS: Partial<Record<keyof typeof SIZES, number>> = { small: 2, house: 3, big: 4, smith: 5, library: 4 };

/** 사다리 meta (1 +z 벽 · 2 −z · 3 +x · 4 −x): 지역 방향 d 쪽 벽에 붙임 */
function ladderMeta(p: Piece, d: number) {
  const w = p.dir(d);
  // FRONT: 0 +z, 1 −z, 2 +x, 3 −x → 사다리는 붙은 벽의 반대쪽을 본다
  return [2, 1, 4, 3][w]!;
}

/** 시드 고정 난수 (외부에서 쓸 일 있으면) */
export const structureHash = (seed: number, x: number, z: number) => hash3(seed, x, 77, z);
