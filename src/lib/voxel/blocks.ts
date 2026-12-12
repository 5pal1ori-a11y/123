/**
 * 블록 정의 — 배열 순서가 곧 블록 ID 라서 저장된 월드와 맞도록 **끝에만 추가**한다.
 * 단단함 · 도구 · 등급 · 드롭은 마인크래프트 자바 에디션 값을 따른다.
 */

export type ToolKind = "pickaxe" | "axe" | "shovel" | "hoe" | "sword" | "shears";
/** 0 나무 · 금, 1 돌, 2 철, 3 다이아몬드 */
export type Tier = 0 | 1 | 2 | 3;
export type Shape =
  | "none"
  | "cube"
  | "cross"
  | "liquid"
  | "torch"
  | "layer"
  | "crop"
  | "cactus"
  | "farmland"
  | "ladder"
  /** 아래는 작은 상자 여러 개로 이뤄진 모양 (shapes.ts) */
  | "slab"
  | "stairs"
  | "fence"
  | "pane"
  | "gate"
  | "door"
  | "trapdoor"
  | "bed"
  | "rail"
  | "plate"
  | "lantern"
  /** 차원문 · 레드스톤 · 고정 상자 모양 */
  | "portal"
  | "wire"
  | "lever"
  | "button"
  | "repeater"
  | "piston"
  | "endportal"
  | "model";
export type Tint = "grass" | "foliage" | null;
export type Drop = { item: string; min: number; max: number; chance?: number };

export type BlockDef = {
  id: number;
  key: string;
  name: string;
  /** +x −x +y −y +z −z 순서 텍스처 */
  faces: [string, string, string, string, string, string];
  shape: Shape;
  /** 부딪히는지 */
  solid: boolean;
  /** 옆 면을 가리고 빛을 막는지 */
  opaque: boolean;
  /** 잎 · 유리처럼 구멍 있는 텍스처 */
  cutout?: boolean;
  light?: number;
  /** −1 은 부술 수 없음 */
  hardness: number;
  tool?: ToolKind;
  /** 있으면 그 도구 · 등급 이상이어야 드롭 */
  tier?: Tier;
  needsTool?: boolean;
  /** undefined 면 자기 자신 1개, [] 면 아무것도 안 나옴 */
  drops?: Drop[];
  replaceable?: boolean;
  gravity?: boolean;
  tint?: Tint;
  /** 윗면만 색을 입힌다 (잔디 블록) */
  tintTop?: boolean;
  /** 놓을 때 바라보는 방향을 meta 에 저장 */
  facing?: boolean;
  /** 원목처럼 축을 meta 에 저장 */
  axis?: boolean;
  /** 아래에 받칠 블록이 필요 */
  needsSupport?: "ground" | "sand" | "farmland" | "soul" | "any";
  liquid?: "water" | "lava";
  /** 우클릭으로 여는 화면 */
  gui?: "crafting" | "furnace" | "chest" | "enchanting";
  /** 묘목이 자라 될 나무 */
  sapling?: TreeKind;
  /** 반 블록 · 계단 · 울타리 등이 텍스처를 빌려 오는 블록 */
  base?: string;
  /** 거미줄처럼 지나갈 때 느려짐 (배수) */
  slow?: number;
  /** shape "model" 의 고정 상자들 (1/16 단위) */
  boxes?: number[][];
  /** 주민 직업을 정하는 일터 블록 */
  job?: string;
  /** 부술 때 나오는 아이템 키가 다를 때 (켜진 조명 → 조명) */
  item?: string;
};

export type TreeKind = "oak" | "birch" | "spruce" | "acacia" | "jungle";

const all = (t: string): BlockDef["faces"] => [t, t, t, t, t, t];
const column = (side: string, top: string, bottom = top): BlockDef["faces"] => [side, side, top, bottom, side, side];

type Spec = Omit<BlockDef, "id" | "faces" | "shape" | "solid" | "opaque" | "hardness"> &
  Partial<Pick<BlockDef, "faces" | "shape" | "solid" | "opaque" | "hardness">>;

const ore = (key: string, name: string, tier: Tier, drop: Drop, deep = false): Spec => ({
  key,
  name,
  faces: all(key),
  hardness: deep ? 4.5 : 3,
  tool: "pickaxe",
  tier,
  needsTool: true,
  drops: [drop],
});

const plant = (key: string, name: string, extra: Partial<Spec> = {}): Spec => ({
  key,
  name,
  faces: all(key),
  shape: "cross",
  solid: false,
  opaque: false,
  hardness: 0,
  replaceable: false,
  needsSupport: "ground",
  ...extra,
});

/** 마인크래프트 염료 16색 (양털 · 카펫 · 색유리) */
export const COLORS = [
  ["white", "하얀색", 0xf9fffe],
  ["orange", "주황색", 0xf9801d],
  ["magenta", "자홍색", 0xc74ebd],
  ["light_blue", "하늘색", 0x3ab3da],
  ["yellow", "노란색", 0xfed83d],
  ["lime", "연두색", 0x80c71f],
  ["pink", "분홍색", 0xf38baa],
  ["gray", "회색", 0x474f52],
  ["light_gray", "회백색", 0x9d9d97],
  ["cyan", "청록색", 0x169c9c],
  ["purple", "보라색", 0x8932b8],
  ["blue", "파란색", 0x3c44aa],
  ["brown", "갈색", 0x835432],
  ["green", "초록색", 0x5e7c16],
  ["red", "빨간색", 0xb02e26],
  ["black", "검은색", 0x1d1d21],
] as const;
export type ColorKey = (typeof COLORS)[number][0];

const stone = (key: string, name: string, extra: Partial<Spec> = {}): Spec => ({ key, name, hardness: 1.5, tool: "pickaxe", tier: 0, needsTool: true, ...extra });
const wood = (key: string, name: string, faces: BlockDef["faces"], extra: Partial<Spec> = {}): Spec => ({ key, name, faces, hardness: 2.5, tool: "axe", ...extra });

const SPECS: Spec[] = [
  { key: "air", name: "공기", faces: all("air"), shape: "none", solid: false, opaque: false, hardness: 0, replaceable: true, drops: [] },
  { key: "stone", name: "돌", hardness: 1.5, tool: "pickaxe", tier: 0, needsTool: true, drops: [{ item: "cobblestone", min: 1, max: 1 }] },
  {
    key: "grass_block",
    name: "잔디 블록",
    faces: column("grass_block_side", "grass_block_top", "dirt"),
    hardness: 0.6,
    tool: "shovel",
    drops: [{ item: "dirt", min: 1, max: 1 }],
    tint: "grass",
    tintTop: true,
  },
  { key: "dirt", name: "흙", hardness: 0.5, tool: "shovel" },
  { key: "cobblestone", name: "조약돌", hardness: 2, tool: "pickaxe", tier: 0, needsTool: true },
  { key: "oak_planks", name: "참나무 판자", hardness: 2, tool: "axe" },
  { key: "bedrock", name: "기반암", hardness: -1, drops: [] },
  { key: "sand", name: "모래", hardness: 0.5, tool: "shovel", gravity: true },
  {
    key: "gravel",
    name: "자갈",
    hardness: 0.6,
    tool: "shovel",
    gravity: true,
  },
  { key: "oak_log", name: "참나무 원목", faces: column("oak_log", "oak_log_top"), hardness: 2, tool: "axe", axis: true },
  {
    key: "oak_leaves",
    name: "참나무 잎",
    opaque: false,
    cutout: true,
    hardness: 0.2,
    tool: "hoe",
    tint: "foliage",
    drops: [
      { item: "oak_sapling", min: 1, max: 1, chance: 0.05 },
      { item: "stick", min: 1, max: 2, chance: 0.02 },
      { item: "apple", min: 1, max: 1, chance: 0.005 },
    ],
  },
  { key: "glass", name: "유리", opaque: false, cutout: true, hardness: 0.3, drops: [] },
  { key: "water", name: "물", shape: "liquid", solid: false, opaque: false, hardness: 100, drops: [], replaceable: true, liquid: "water" },
  { key: "lava", name: "용암", shape: "liquid", solid: false, opaque: false, hardness: 100, drops: [], replaceable: true, liquid: "lava", light: 15 },
  ore("coal_ore", "석탄 광석", 0, { item: "coal", min: 1, max: 1 }),
  ore("iron_ore", "철광석", 1, { item: "raw_iron", min: 1, max: 1 }),
  ore("copper_ore", "구리 광석", 1, { item: "raw_copper", min: 2, max: 5 }),
  ore("gold_ore", "금광석", 2, { item: "raw_gold", min: 1, max: 1 }),
  ore("redstone_ore", "레드스톤 광석", 2, { item: "redstone", min: 4, max: 5 }),
  ore("lapis_ore", "청금석 광석", 1, { item: "lapis_lazuli", min: 4, max: 9 }),
  ore("diamond_ore", "다이아몬드 광석", 2, { item: "diamond", min: 1, max: 1 }),
  ore("emerald_ore", "에메랄드 광석", 2, { item: "emerald", min: 1, max: 1 }),
  {
    key: "deepslate",
    name: "심층암",
    faces: column("deepslate", "deepslate_top"),
    hardness: 3,
    tool: "pickaxe",
    tier: 0,
    needsTool: true,
    axis: true,
    drops: [{ item: "cobbled_deepslate", min: 1, max: 1 }],
  },
  ore("deepslate_coal_ore", "심층암 석탄 광석", 0, { item: "coal", min: 1, max: 1 }, true),
  ore("deepslate_iron_ore", "심층암 철광석", 1, { item: "raw_iron", min: 1, max: 1 }, true),
  ore("deepslate_copper_ore", "심층암 구리 광석", 1, { item: "raw_copper", min: 2, max: 5 }, true),
  ore("deepslate_gold_ore", "심층암 금광석", 2, { item: "raw_gold", min: 1, max: 1 }, true),
  ore("deepslate_redstone_ore", "심층암 레드스톤 광석", 2, { item: "redstone", min: 4, max: 5 }, true),
  ore("deepslate_lapis_ore", "심층암 청금석 광석", 1, { item: "lapis_lazuli", min: 4, max: 9 }, true),
  ore("deepslate_diamond_ore", "심층암 다이아몬드 광석", 2, { item: "diamond", min: 1, max: 1 }, true),
  ore("deepslate_emerald_ore", "심층암 에메랄드 광석", 2, { item: "emerald", min: 1, max: 1 }, true),
  { key: "cobbled_deepslate", name: "심층암 조약돌", hardness: 3.5, tool: "pickaxe", tier: 0, needsTool: true },
  { key: "birch_log", name: "자작나무 원목", faces: column("birch_log", "birch_log_top"), hardness: 2, tool: "axe", axis: true },
  {
    key: "birch_leaves",
    name: "자작나무 잎",
    opaque: false,
    cutout: true,
    hardness: 0.2,
    tool: "hoe",
    drops: [
      { item: "birch_sapling", min: 1, max: 1, chance: 0.05 },
      { item: "stick", min: 1, max: 2, chance: 0.02 },
    ],
  },
  { key: "birch_planks", name: "자작나무 판자", hardness: 2, tool: "axe" },
  { key: "spruce_log", name: "가문비나무 원목", faces: column("spruce_log", "spruce_log_top"), hardness: 2, tool: "axe", axis: true },
  {
    key: "spruce_leaves",
    name: "가문비나무 잎",
    opaque: false,
    cutout: true,
    hardness: 0.2,
    tool: "hoe",
    drops: [
      { item: "spruce_sapling", min: 1, max: 1, chance: 0.05 },
      { item: "stick", min: 1, max: 2, chance: 0.02 },
    ],
  },
  { key: "spruce_planks", name: "가문비나무 판자", hardness: 2, tool: "axe" },
  { key: "acacia_log", name: "아카시아나무 원목", faces: column("acacia_log", "acacia_log_top"), hardness: 2, tool: "axe", axis: true },
  {
    key: "acacia_leaves",
    name: "아카시아나무 잎",
    opaque: false,
    cutout: true,
    hardness: 0.2,
    tool: "hoe",
    tint: "foliage",
    drops: [
      { item: "acacia_sapling", min: 1, max: 1, chance: 0.05 },
      { item: "stick", min: 1, max: 2, chance: 0.02 },
    ],
  },
  { key: "acacia_planks", name: "아카시아나무 판자", hardness: 2, tool: "axe" },
  { key: "jungle_log", name: "정글나무 원목", faces: column("jungle_log", "jungle_log_top"), hardness: 2, tool: "axe", axis: true },
  {
    key: "jungle_leaves",
    name: "정글나무 잎",
    opaque: false,
    cutout: true,
    hardness: 0.2,
    tool: "hoe",
    tint: "foliage",
    drops: [
      { item: "jungle_sapling", min: 1, max: 1, chance: 0.025 },
      { item: "stick", min: 1, max: 2, chance: 0.02 },
    ],
  },
  { key: "jungle_planks", name: "정글나무 판자", hardness: 2, tool: "axe" },
  {
    key: "snow_block",
    name: "눈 블록",
    hardness: 0.2,
    tool: "shovel",
    tier: 0,
    needsTool: true,
    drops: [{ item: "snowball", min: 4, max: 4 }],
  },
  {
    key: "snow",
    name: "눈",
    faces: all("snow_block"),
    shape: "layer",
    solid: false,
    opaque: false,
    hardness: 0.1,
    tool: "shovel",
    tier: 0,
    needsTool: true,
    replaceable: true,
    needsSupport: "any",
    drops: [{ item: "snowball", min: 1, max: 1 }],
  },
  { key: "ice", name: "얼음", opaque: false, hardness: 0.5, tool: "pickaxe", drops: [] },
  {
    key: "cactus",
    name: "선인장",
    faces: column("cactus_side", "cactus_top", "cactus_bottom"),
    shape: "cactus",
    opaque: false,
    hardness: 0.4,
    needsSupport: "sand",
  },
  plant("dead_bush", "마른 덤불", { needsSupport: "sand", replaceable: true, drops: [{ item: "stick", min: 0, max: 2 }] }),
  plant("short_grass", "잔디", { tint: "grass", replaceable: true, drops: [{ item: "wheat_seeds", min: 1, max: 1, chance: 0.125 }] }),
  plant("fern", "고사리", { tint: "grass", replaceable: true, drops: [{ item: "wheat_seeds", min: 1, max: 1, chance: 0.125 }] }),
  plant("dandelion", "민들레"),
  plant("poppy", "양귀비"),
  plant("cornflower", "수레국화"),
  plant("sugar_cane", "사탕수수", { needsSupport: "sand" }),
  { key: "sandstone", name: "사암", faces: column("sandstone", "sandstone_top", "sandstone_bottom"), hardness: 0.8, tool: "pickaxe", tier: 0, needsTool: true },
  { key: "clay", name: "점토", hardness: 0.6, tool: "shovel", drops: [{ item: "clay_ball", min: 4, max: 4 }] },
  { key: "mossy_cobblestone", name: "이끼 낀 조약돌", hardness: 2, tool: "pickaxe", tier: 0, needsTool: true },
  { key: "obsidian", name: "흑요석", hardness: 50, tool: "pickaxe", tier: 3, needsTool: true },
  {
    key: "crafting_table",
    name: "제작대",
    faces: ["crafting_table_side", "crafting_table_side", "crafting_table_top", "oak_planks", "crafting_table_front", "crafting_table_front"],
    hardness: 2.5,
    tool: "axe",
    gui: "crafting",
  },
  {
    key: "furnace",
    name: "화로",
    faces: ["furnace_side", "furnace_side", "furnace_top", "furnace_top", "furnace_front", "furnace_side"],
    hardness: 3.5,
    tool: "pickaxe",
    tier: 0,
    needsTool: true,
    facing: true,
    gui: "furnace",
  },
  {
    key: "lit_furnace",
    name: "화로",
    faces: ["furnace_side", "furnace_side", "furnace_top", "furnace_top", "furnace_front_on", "furnace_side"],
    hardness: 3.5,
    tool: "pickaxe",
    tier: 0,
    needsTool: true,
    facing: true,
    gui: "furnace",
    light: 13,
    drops: [{ item: "furnace", min: 1, max: 1 }],
  },
  {
    key: "chest",
    name: "상자",
    faces: ["chest_side", "chest_side", "chest_top", "chest_top", "chest_front", "chest_side"],
    opaque: false,
    hardness: 2.5,
    tool: "axe",
    facing: true,
    gui: "chest",
  },
  { key: "torch", name: "횃불", faces: all("torch"), shape: "torch", solid: false, opaque: false, hardness: 0, light: 14, needsSupport: "any" },
  { key: "stone_bricks", name: "석재 벽돌", hardness: 1.5, tool: "pickaxe", tier: 0, needsTool: true },
  { key: "bricks", name: "벽돌", hardness: 2, tool: "pickaxe", tier: 0, needsTool: true },
  { key: "bookshelf", name: "책장", faces: column("bookshelf", "oak_planks"), hardness: 1.5, tool: "axe", drops: [{ item: "book", min: 3, max: 3 }] },
  { key: "white_wool", name: "하얀색 양털", hardness: 0.8, tool: "shears" },
  {
    key: "farmland",
    name: "경작지",
    faces: column("dirt", "farmland", "dirt"),
    shape: "farmland",
    opaque: false,
    hardness: 0.6,
    tool: "shovel",
    drops: [{ item: "dirt", min: 1, max: 1 }],
  },
  {
    key: "wheat",
    name: "밀",
    faces: all("wheat_stage7"),
    shape: "crop",
    solid: false,
    opaque: false,
    hardness: 0,
    needsSupport: "farmland",
    drops: [],
  },
  { key: "granite", name: "화강암", hardness: 1.5, tool: "pickaxe", tier: 0, needsTool: true },
  { key: "diorite", name: "섬록암", hardness: 1.5, tool: "pickaxe", tier: 0, needsTool: true },
  { key: "andesite", name: "안산암", hardness: 1.5, tool: "pickaxe", tier: 0, needsTool: true },
  { key: "iron_block", name: "철 블록", hardness: 5, tool: "pickaxe", tier: 1, needsTool: true },
  { key: "gold_block", name: "금 블록", hardness: 3, tool: "pickaxe", tier: 2, needsTool: true },
  { key: "diamond_block", name: "다이아몬드 블록", hardness: 5, tool: "pickaxe", tier: 2, needsTool: true },
  { key: "emerald_block", name: "에메랄드 블록", hardness: 5, tool: "pickaxe", tier: 2, needsTool: true },
  {
    key: "pumpkin",
    name: "호박",
    faces: ["pumpkin_side", "pumpkin_side", "pumpkin_top", "pumpkin_top", "pumpkin_side", "pumpkin_side"],
    hardness: 1,
    tool: "axe",
  },
  plant("red_mushroom", "빨간 버섯", { needsSupport: "any" }),
  plant("brown_mushroom", "갈색 버섯", { needsSupport: "any", light: 1 }),
  plant("oak_sapling", "참나무 묘목", { sapling: "oak" }),
  plant("birch_sapling", "자작나무 묘목", { sapling: "birch" }),
  plant("spruce_sapling", "가문비나무 묘목", { sapling: "spruce" }),
  plant("acacia_sapling", "아카시아나무 묘목", { sapling: "acacia" }),
  plant("jungle_sapling", "정글나무 묘목", { sapling: "jungle" }),
  plant("blue_orchid", "파란색 난초"),
  { key: "smooth_stone", name: "매끄러운 돌", hardness: 2, tool: "pickaxe", tier: 0, needsTool: true },
  { key: "lapis_block", name: "청금석 블록", hardness: 3, tool: "pickaxe", tier: 1, needsTool: true },
  { key: "coal_block", name: "석탄 블록", hardness: 5, tool: "pickaxe", tier: 0, needsTool: true },
  { key: "glowstone", name: "발광석", hardness: 0.3, light: 15, drops: [{ item: "glowstone_dust", min: 2, max: 4 }] },
  {
    key: "grass_block_snow",
    name: "잔디 블록",
    faces: column("grass_block_snow", "snow_block", "dirt"),
    hardness: 0.6,
    tool: "shovel",
    drops: [{ item: "dirt", min: 1, max: 1 }],
  },
  { key: "tuff", name: "응회암", hardness: 1.5, tool: "pickaxe", tier: 0, needsTool: true },
  { key: "copper_block", name: "구리 블록", hardness: 3, tool: "pickaxe", tier: 1, needsTool: true },
  { key: "redstone_block", name: "레드스톤 블록", hardness: 5, tool: "pickaxe", tier: 0, needsTool: true },
  ...COLORS.filter(([c]) => c !== "white").map(([c, ko]): Spec => ({ key: `${c}_wool`, name: `${ko} 양털`, hardness: 0.8, tool: "shears" })),
  ...COLORS.map(
    ([c, ko]): Spec => ({
      key: `${c}_carpet`,
      name: `${ko} 카펫`,
      faces: all(`${c}_wool`),
      shape: "layer",
      solid: false,
      opaque: false,
      hardness: 0.1,
      needsSupport: "any",
    }),
  ),
  ...COLORS.map(([c, ko]): Spec => ({ key: `${c}_stained_glass`, name: `${ko} 색유리`, opaque: false, cutout: true, hardness: 0.3, drops: [] })),
  {
    key: "jack_o_lantern",
    name: "잭 오 랜턴",
    faces: ["pumpkin_side", "pumpkin_side", "pumpkin_top", "pumpkin_top", "jack_o_lantern", "pumpkin_side"],
    hardness: 1,
    tool: "axe",
    facing: true,
    light: 15,
  },
  { key: "hay_block", name: "건초 더미", faces: column("hay_block_side", "hay_block_top"), hardness: 0.5, tool: "hoe", axis: true },
  stone("bone_block", "뼈 블록", { faces: column("bone_block_side", "bone_block_top"), hardness: 2, axis: true }),
  stone("polished_granite", "윤나는 화강암"),
  stone("polished_diorite", "윤나는 섬록암"),
  stone("polished_andesite", "윤나는 안산암"),
  stone("cracked_stone_bricks", "금 간 석재 벽돌"),
  stone("chiseled_stone_bricks", "조각된 석재 벽돌"),
  stone("smooth_sandstone", "매끄러운 사암", { faces: all("sandstone_top"), hardness: 2 }),
  stone("cut_sandstone", "깎인 사암", { faces: column("cut_sandstone", "sandstone_top"), hardness: 0.8 }),
  stone("chiseled_sandstone", "조각된 사암", { faces: column("chiseled_sandstone", "sandstone_top"), hardness: 0.8 }),
  stone("terracotta", "테라코타", { hardness: 1.25 }),
  { key: "packed_ice", name: "단단한 얼음", hardness: 0.5, tool: "pickaxe", drops: [] },
  { key: "tnt", name: "TNT", faces: column("tnt_side", "tnt_top", "tnt_bottom"), hardness: 0 },
  stone("enchanting_table", "마법 부여대", {
    faces: ["enchanting_table_side", "enchanting_table_side", "enchanting_table_top", "obsidian", "enchanting_table_side", "enchanting_table_side"],
    hardness: 5,
    light: 7,
    gui: "enchanting",
  }),
  stone("polished_deepslate", "윤나는 심층암", { hardness: 3.5 }),
  stone("deepslate_bricks", "심층암 벽돌", { hardness: 3.5 }),
  stone("deepslate_tiles", "심층암 타일", { hardness: 3.5 }),
  stone("cut_copper", "깎인 구리", { hardness: 3, tier: 1 }),
  wood("barrel", "통", column("barrel_side", "barrel_top", "barrel_bottom"), { gui: "chest" }),
  wood("fletching_table", "화살 제작대", ["fletching_table_side", "fletching_table_side", "fletching_table_top", "birch_planks", "fletching_table_front", "fletching_table_front"]),
  wood("smithing_table", "대장장이 작업대", ["smithing_table_side", "smithing_table_side", "smithing_table_top", "smithing_table_bottom", "smithing_table_front", "smithing_table_front"]),
  wood("cartography_table", "지도 제작대", ["cartography_table_side", "cartography_table_side", "cartography_table_top", "spruce_planks", "cartography_table_side", "cartography_table_side"]),
  { key: "coarse_dirt", name: "거친 흙", hardness: 0.5, tool: "shovel" },
  stone("raw_iron_block", "철 원석 블록", { hardness: 5, tier: 1 }),
  stone("raw_gold_block", "금 원석 블록", { hardness: 5, tier: 2 }),
  stone("raw_copper_block", "구리 원석 블록", { hardness: 5, tier: 1 }),
  {
    key: "ladder",
    name: "사다리",
    faces: all("ladder"),
    shape: "ladder",
    solid: false,
    opaque: false,
    cutout: true,
    hardness: 0.4,
    tool: "axe",
    needsSupport: "any",
  },
  { key: "note_block", name: "소리 블록", faces: all("note_block"), hardness: 0.8, tool: "axe" },
  { key: "jukebox", name: "주크박스", faces: column("jukebox_side", "jukebox_top"), hardness: 2, tool: "axe" },
  { key: "redstone_lamp", name: "레드스톤 조명", faces: all("redstone_lamp"), hardness: 0.3 },  /* ───── 여기부터 구조물 · 기능 블록 (끝에만 추가) ───── */
  ...(
    [
      ["oak", "참나무"],
      ["spruce", "가문비나무"],
      ["birch", "자작나무"],
      ["acacia", "아카시아나무"],
    ] as const
  ).flatMap(([w, ko]): Spec[] => [
    { key: `${w}_slab`, name: `${ko} 반 블록`, base: `${w}_planks`, shape: "slab", opaque: false, hardness: 2, tool: "axe" },
    { key: `${w}_stairs`, name: `${ko} 계단`, base: `${w}_planks`, shape: "stairs", opaque: false, hardness: 2, tool: "axe", facing: true },
  ]),
  stone("cobblestone_slab", "조약돌 반 블록", { base: "cobblestone", shape: "slab", opaque: false, hardness: 2 }),
  stone("cobblestone_stairs", "조약돌 계단", { base: "cobblestone", shape: "stairs", opaque: false, hardness: 2, facing: true }),
  stone("smooth_stone_slab", "매끄러운 돌 반 블록", { base: "smooth_stone", shape: "slab", opaque: false, hardness: 2 }),
  stone("stone_brick_slab", "석재 벽돌 반 블록", { base: "stone_bricks", shape: "slab", opaque: false }),
  stone("stone_brick_stairs", "석재 벽돌 계단", { base: "stone_bricks", shape: "stairs", opaque: false, facing: true }),
  stone("sandstone_slab", "사암 반 블록", { base: "sandstone", shape: "slab", opaque: false, hardness: 2 }),
  stone("sandstone_stairs", "사암 계단", { base: "sandstone", shape: "stairs", opaque: false, hardness: 0.8, facing: true }),
  ...(
    [
      ["oak", "참나무"],
      ["spruce", "가문비나무"],
      ["acacia", "아카시아나무"],
    ] as const
  ).map(([w, ko]): Spec => ({ key: `${w}_fence`, name: `${ko} 울타리`, base: `${w}_planks`, shape: "fence", opaque: false, hardness: 2, tool: "axe" })),
  ...(
    [
      ["oak", "참나무"],
      ["spruce", "가문비나무"],
    ] as const
  ).flatMap(([w, ko]): Spec[] => [
    { key: `${w}_fence_gate`, name: `${ko} 울타리 문`, base: `${w}_planks`, shape: "gate", opaque: false, hardness: 2, tool: "axe", facing: true },
    {
      key: `${w}_door`,
      name: `${ko} 문`,
      faces: all(`${w}_door_item`),
      shape: "door",
      opaque: false,
      cutout: true,
      hardness: 3,
      tool: "axe",
      facing: true,
    },
    {
      key: `${w}_trapdoor`,
      name: `${ko} 다락문`,
      faces: all(`${w}_trapdoor`),
      shape: "trapdoor",
      opaque: false,
      cutout: true,
      hardness: 3,
      tool: "axe",
      facing: true,
    },
  ]),
  ...(
    [
      ["red", "빨간색"],
      ["white", "하얀색"],
    ] as const
  ).map(
    ([c, ko]): Spec => ({
      key: `${c}_bed`,
      name: `${ko} 침대`,
      faces: all(`${c}_bed_item`),
      shape: "bed",
      opaque: false,
      hardness: 0.2,
      facing: true,
    }),
  ),
  { key: "rail", name: "레일", faces: all("rail"), shape: "rail", solid: false, opaque: false, cutout: true, hardness: 0.7, tool: "pickaxe", needsSupport: "any" },
  { key: "cobweb", name: "거미줄", faces: all("cobweb"), shape: "cross", solid: false, opaque: false, cutout: true, hardness: 4, tool: "sword", slow: 0.25, drops: [{ item: "string", min: 1, max: 1 }] },
  stone("spawner", "몬스터 생성기", { opaque: false, cutout: true, hardness: 5, drops: [] }),
  { key: "glass_pane", name: "유리판", faces: all("glass"), base: "glass", shape: "pane", opaque: false, cutout: true, hardness: 0.3, drops: [] },
  stone("iron_bars", "철창", { faces: all("iron_bars"), base: "iron_bars", shape: "pane", opaque: false, cutout: true, hardness: 5 }),
  {
    key: "dirt_path",
    name: "흙길",
    faces: column("dirt_path_side", "dirt_path_top", "dirt"),
    shape: "farmland",
    opaque: false,
    hardness: 0.65,
    tool: "shovel",
    drops: [{ item: "dirt", min: 1, max: 1 }],
  },
  stone("mossy_stone_bricks", "이끼 낀 석재 벽돌"),
  stone("orange_terracotta", "주황색 테라코타", { hardness: 1.25 }),
  stone("blue_terracotta", "파란색 테라코타", { hardness: 1.25 }),
  stone("netherrack", "네더랙", { hardness: 0.4 }),
  stone("crying_obsidian", "우는 흑요석", { hardness: 50, tier: 3, light: 10 }),
  stone("magma_block", "마그마 블록", { hardness: 0.5, light: 3 }),
  stone("stone_pressure_plate", "돌 압력판", { faces: all("stone"), shape: "plate", solid: false, opaque: false, hardness: 0.5, needsSupport: "any" }),
  stone("lantern", "랜턴", { faces: all("lantern_item"), shape: "lantern", solid: false, opaque: false, cutout: true, hardness: 3.5, light: 15, needsSupport: "any" }),
  { key: "bell", name: "종", faces: all("bell_item"), shape: "lantern", opaque: false, hardness: 5, tool: "pickaxe" },
  /* ───── 네더 · 엔드 ───── */
  { key: "nether_portal", name: "네더 차원문", shape: "portal", solid: false, opaque: false, cutout: true, hardness: -1, light: 11, drops: [] },
  { key: "soul_sand", name: "영혼 모래", hardness: 0.5, tool: "shovel" },
  ore("nether_quartz_ore", "네더 석영 광석", 0, { item: "quartz", min: 1, max: 1 }),
  stone("nether_bricks", "네더 벽돌", { hardness: 2 }),
  stone("nether_brick_fence", "네더 벽돌 울타리", { base: "nether_bricks", shape: "fence", opaque: false, hardness: 2 }),
  stone("nether_brick_stairs", "네더 벽돌 계단", { base: "nether_bricks", shape: "stairs", opaque: false, hardness: 2, facing: true }),
  {
    key: "nether_wart",
    name: "네더 사마귀",
    faces: all("nether_wart_stage2"),
    shape: "crop",
    solid: false,
    opaque: false,
    hardness: 0,
    needsSupport: "soul",
  },
  stone("end_stone", "엔드 돌", { hardness: 3 }),
  {
    key: "end_portal_frame",
    name: "엔드 차원문 틀",
    faces: column("end_portal_frame_side", "end_portal_frame_top", "end_stone"),
    shape: "model",
    opaque: false,
    hardness: -1,
    light: 1,
    facing: true,
    drops: [],
    boxes: [[0, 0, 0, 16, 13, 16]],
  },
  { key: "end_portal", name: "엔드 차원문", shape: "endportal", solid: false, opaque: false, hardness: -1, light: 15, drops: [] },
  stone("end_stone_bricks", "엔드 돌 벽돌", { hardness: 3 }),
  {
    key: "dragon_egg",
    name: "드래곤 알",
    shape: "model",
    opaque: false,
    hardness: 3,
    light: 1,
    gravity: true,
    boxes: [
      [6, 15, 6, 10, 16, 10],
      [5, 14, 5, 11, 15, 11],
      [4, 13, 4, 12, 14, 12],
      [3, 11, 3, 13, 13, 13],
      [2, 8, 2, 14, 11, 14],
      [1, 3, 1, 15, 8, 15],
      [2, 1, 2, 14, 3, 14],
      [3, 0, 3, 13, 1, 13],
    ],
  },
  stone("purpur_block", "퍼퍼 블록"),
  /* ───── 레드스톤 ───── */
  { key: "redstone_wire", name: "레드스톤 가루", faces: all("redstone_dust_0"), shape: "wire", solid: false, opaque: false, cutout: true, hardness: 0, needsSupport: "any", item: "redstone" },
  { key: "redstone_torch", name: "레드스톤 횃불", shape: "torch", solid: false, opaque: false, hardness: 0, light: 7, needsSupport: "any" },
  { key: "redstone_torch_off", name: "레드스톤 횃불", shape: "torch", solid: false, opaque: false, hardness: 0, needsSupport: "any", item: "redstone_torch" },
  { key: "lever", name: "레버", faces: all("cobblestone"), shape: "lever", solid: false, opaque: false, hardness: 0.5, needsSupport: "any" },
  { key: "stone_button", name: "돌 버튼", faces: all("stone"), shape: "button", solid: false, opaque: false, hardness: 0.5, needsSupport: "any" },
  { key: "repeater", name: "레드스톤 중계기", faces: all("repeater"), shape: "repeater", opaque: false, hardness: 0, facing: true, needsSupport: "any" },
  stone("piston", "피스톤", { faces: all("piston_side"), shape: "piston", opaque: false, hardness: 1.5, needsTool: false }),
  stone("sticky_piston", "끈끈이 피스톤", { faces: all("piston_side"), shape: "piston", opaque: false, hardness: 1.5, needsTool: false }),
  stone("piston_head", "피스톤 머리", { faces: all("piston_side"), shape: "piston", opaque: false, hardness: 1.5, needsTool: false, drops: [] }),
  { key: "lit_redstone_lamp", name: "레드스톤 조명", faces: all("redstone_lamp_on"), hardness: 0.3, light: 15, item: "redstone_lamp" },
  stone("iron_door", "철문", { faces: all("iron_door_item"), shape: "door", opaque: false, cutout: true, hardness: 5, facing: true }),
  { key: "powered_rail", name: "전동 레일", faces: all("powered_rail"), shape: "rail", solid: false, opaque: false, cutout: true, hardness: 0.7, tool: "pickaxe", needsSupport: "any" },
  /* ───── 바다 ───── */
  stone("prismarine", "프리즈머린"),
  stone("prismarine_bricks", "프리즈머린 벽돌"),
  stone("dark_prismarine", "어두운 프리즈머린"),
  { key: "sea_lantern", name: "바다 랜턴", hardness: 0.3, light: 15, drops: [{ item: "prismarine_crystals", min: 2, max: 3 }] },
  { key: "sponge", name: "스펀지", hardness: 0.6, tool: "hoe" },
  { key: "wet_sponge", name: "젖은 스펀지", hardness: 0.6, tool: "hoe" },
  /* ───── 일터 블록 ───── */
  { key: "composter", name: "퇴비통", faces: column("composter_side", "composter_top", "composter_bottom"), hardness: 0.6, tool: "axe", job: "farmer" },
  {
    key: "lectern",
    name: "독서대",
    faces: column("lectern_side", "lectern_top", "oak_planks"),
    shape: "model",
    opaque: false,
    hardness: 2.5,
    tool: "axe",
    facing: true,
    job: "librarian",
    boxes: [
      [0, 0, 0, 16, 2, 16],
      [4, 2, 4, 12, 13, 12],
      [0, 13, 0, 16, 16, 16],
    ],
  },
  stone("blast_furnace", "용광로", { faces: ["blast_furnace_side", "blast_furnace_side", "blast_furnace_top", "blast_furnace_top", "blast_furnace_front", "blast_furnace_side"], hardness: 3.5, facing: true, job: "armorer", gui: "furnace" }),
  { key: "smoker", name: "훈연기", faces: ["smoker_side", "smoker_side", "smoker_top", "smoker_top", "smoker_front", "smoker_side"], hardness: 3.5, tool: "pickaxe", facing: true, job: "butcher", gui: "furnace" },
  stone("grindstone", "숫돌", {
    faces: all("grindstone_side"),
    shape: "model",
    opaque: false,
    hardness: 2,
    facing: true,
    job: "weaponsmith",
    boxes: [
      [4, 4, 2, 12, 16, 14],
      [0, 0, 6, 2, 13, 10],
      [14, 0, 6, 16, 13, 10],
      [2, 7, 7, 4, 10, 9],
      [12, 7, 7, 14, 10, 9],
    ],
  }),
  stone("brewing_stand", "양조기", {
    faces: column("brewing_stand", "brewing_stand_base"),
    shape: "model",
    opaque: false,
    cutout: true,
    hardness: 0.5,
    light: 1,
    job: "cleric",
    boxes: [
      [7, 0, 7, 9, 14, 9],
      [2, 0, 2, 7, 2, 7],
      [9, 0, 9, 14, 2, 14],
      [2, 0, 9, 7, 2, 14],
      [3, 2, 3, 6, 7, 6],
      [10, 2, 10, 13, 7, 13],
      [3, 2, 10, 6, 7, 13],
    ],
  }),
  { key: "loom", name: "베틀", faces: ["loom_side", "loom_side", "loom_top", "oak_planks", "loom_front", "loom_side"], hardness: 2.5, tool: "axe", facing: true, job: "shepherd" },
  stone("stonecutter", "석재 절단기", {
    faces: column("stonecutter_side", "stonecutter_top", "stonecutter_bottom"),
    shape: "model",
    opaque: false,
    hardness: 3.5,
    job: "mason",
    boxes: [
      [0, 0, 0, 16, 9, 16],
      [1, 9, 7, 15, 16, 9],
    ],
  }),
  stone("cauldron", "가마솥", {
    faces: column("cauldron_side", "cauldron_top", "cauldron_bottom"),
    shape: "model",
    opaque: false,
    hardness: 2,
    job: "leatherworker",
    boxes: [
      [0, 3, 0, 16, 4, 16],
      [0, 3, 0, 2, 16, 16],
      [14, 3, 0, 16, 16, 16],
      [2, 3, 0, 14, 16, 2],
      [2, 3, 14, 14, 16, 16],
      [0, 0, 0, 4, 3, 4],
      [12, 0, 0, 16, 3, 4],
      [0, 0, 12, 4, 3, 16],
      [12, 0, 12, 16, 3, 16],
    ],
  }),
  stone("quartz_block", "석영 블록", { hardness: 0.8, faces: column("quartz_block_side", "quartz_block_top") }),
  { key: "infested_stone_bricks", name: "벌레 먹은 석재 벽돌", faces: all("stonebrick_infested"), hardness: 0.75, drops: [] },
];

export const BLOCKS: BlockDef[] = SPECS.map((s, id) => ({
  shape: "cube",
  solid: true,
  opaque: true,
  hardness: 1,
  faces: all(s.key),
  ...s,
  id,
}));
/* 반 블록 · 계단 · 울타리는 바탕 블록 텍스처를 그대로 쓴다 */
for (const b of BLOCKS) {
  if (!b.base || b.shape === "pane") continue;
  const src = BLOCKS.find((x) => x.key === b.base);
  if (src) b.faces = [...src.faces];
}
if (BLOCKS.length > 255) throw new Error("block ids must fit in a byte");

const BY_KEY = new Map(BLOCKS.map((b) => [b.key, b]));

export function blockByKey(key: string) {
  return BY_KEY.get(key);
}

/** 키 → ID (없으면 빌드 때 바로 알 수 있게 throw) */
export function bid(key: string) {
  const b = BY_KEY.get(key);
  if (!b) throw new Error(`unknown block ${key}`);
  return b.id;
}

export const B = {
  air: 0,
  stone: bid("stone"),
  grass: bid("grass_block"),
  dirt: bid("dirt"),
  cobble: bid("cobblestone"),
  bedrock: bid("bedrock"),
  sand: bid("sand"),
  gravel: bid("gravel"),
  water: bid("water"),
  lava: bid("lava"),
  deepslate: bid("deepslate"),
  snow: bid("snow"),
  snowBlock: bid("snow_block"),
  ice: bid("ice"),
  sandstone: bid("sandstone"),
  clay: bid("clay"),
  obsidian: bid("obsidian"),
  torch: bid("torch"),
  farmland: bid("farmland"),
  wheat: bid("wheat"),
  furnace: bid("furnace"),
  litFurnace: bid("lit_furnace"),
  chest: bid("chest"),
  cactus: bid("cactus"),
  sugarCane: bid("sugar_cane"),
  grassSnow: bid("grass_block_snow"),
  tuff: bid("tuff"),
  granite: bid("granite"),
  diorite: bid("diorite"),
  andesite: bid("andesite"),
  tnt: bid("tnt"),
  ladder: bid("ladder"),
  bookshelf: bid("bookshelf"),
  noteBlock: bid("note_block"),
  spawner: bid("spawner"),
  cobweb: bid("cobweb"),
  rail: bid("rail"),
  path: bid("dirt_path"),
  plate: bid("stone_pressure_plate"),
  netherPortal: bid("nether_portal"),
  netherrack: bid("netherrack"),
  soulSand: bid("soul_sand"),
  glowstone: bid("glowstone"),
  endStone: bid("end_stone"),
  frame: bid("end_portal_frame"),
  endPortal: bid("end_portal"),
  wire: bid("redstone_wire"),
  rTorch: bid("redstone_torch"),
  rTorchOff: bid("redstone_torch_off"),
  lever: bid("lever"),
  button: bid("stone_button"),
  repeater: bid("repeater"),
  piston: bid("piston"),
  sticky: bid("sticky_piston"),
  pistonHead: bid("piston_head"),
  lamp: bid("redstone_lamp"),
  litLamp: bid("lit_redstone_lamp"),
  ironDoor: bid("iron_door"),
  poweredRail: bid("powered_rail"),
  redstoneBlock: bid("redstone_block"),
  sponge: bid("sponge"),
  wetSponge: bid("wet_sponge"),
  infested: bid("infested_stone_bricks"),
  dragonEgg: bid("dragon_egg"),
  netherWart: bid("nether_wart"),
} as const;

export const ORE_KEYS = ["coal", "iron", "copper", "gold", "redstone", "lapis", "diamond", "emerald"] as const;
export type OreKey = (typeof ORE_KEYS)[number];

export const ORE_INFO: Record<OreKey, { name: string; stone: number; deep: number; item: string }> = {
  coal: { name: "석탄", stone: bid("coal_ore"), deep: bid("deepslate_coal_ore"), item: "coal" },
  iron: { name: "철", stone: bid("iron_ore"), deep: bid("deepslate_iron_ore"), item: "raw_iron" },
  copper: { name: "구리", stone: bid("copper_ore"), deep: bid("deepslate_copper_ore"), item: "raw_copper" },
  gold: { name: "금", stone: bid("gold_ore"), deep: bid("deepslate_gold_ore"), item: "raw_gold" },
  redstone: { name: "레드스톤", stone: bid("redstone_ore"), deep: bid("deepslate_redstone_ore"), item: "redstone" },
  lapis: { name: "청금석", stone: bid("lapis_ore"), deep: bid("deepslate_lapis_ore"), item: "lapis_lazuli" },
  diamond: { name: "다이아몬드", stone: bid("diamond_ore"), deep: bid("deepslate_diamond_ore"), item: "diamond" },
  emerald: { name: "에메랄드", stone: bid("emerald_ore"), deep: bid("deepslate_emerald_ore"), item: "emerald" },
};

export function oreOf(id: number): OreKey | null {
  for (const k of ORE_KEYS) if (ORE_INFO[k].stone === id || ORE_INFO[k].deep === id) return k;
  return null;
}
