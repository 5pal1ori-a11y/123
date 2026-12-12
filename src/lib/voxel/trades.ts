/** 주민 직업과 거래 (마인크래프트 자바 에디션 거래표에서 이 게임에 있는 아이템만 추린 것) */

import type { Stack } from "./items";

export type Offer = { give: Stack; give2?: Stack; get: Stack; max?: number };
/** 거래 화면에 보이는 한 줄: 남은 횟수 · 잠김 */
export type OfferView = Offer & { i: number; uses: number; max: number; level: number; locked: boolean };
export type Profession = { key: string; name: string; offers: Offer[] };

const s = (id: string, count = 1): Stack => ({ id, count });
const E = (n: number) => s("emerald", n);

export const PROFESSIONS: Profession[] = [
  {
    key: "farmer",
    name: "농부",
    offers: [
      { give: s("wheat", 20), get: E(1) },
      { give: s("pumpkin", 6), get: E(1) },
      { give: E(1), get: s("bread", 6) },
      { give: E(1), get: s("apple", 4) },
      { give: E(1), get: s("pumpkin_pie", 4) },
      { give: E(1), get: s("cake", 1) },
      { give: E(3), get: s("golden_apple", 1) },
    ],
  },
  {
    key: "librarian",
    name: "사서",
    offers: [
      { give: s("paper", 24), get: E(1) },
      { give: s("book", 4), get: E(1) },
      { give: E(9), get: s("bookshelf", 1) },
      { give: E(1), get: s("lantern", 1) },
      { give: E(4), get: s("glass", 4) },
      { give: E(5), get: s("clock", 1) },
      { give: E(4), get: s("compass", 1) },
    ],
  },
  {
    key: "toolsmith",
    name: "도구 대장장이",
    offers: [
      { give: s("coal", 15), get: E(1) },
      { give: s("iron_ingot", 4), get: E(1) },
      { give: E(1), get: s("stone_pickaxe", 1) },
      { give: E(1), get: s("stone_axe", 1) },
      { give: E(1), get: s("stone_shovel", 1) },
      { give: E(4), get: s("iron_pickaxe", 1) },
      { give: E(17), get: s("diamond_pickaxe", 1) },
      { give: E(13), get: s("diamond_axe", 1) },
    ],
  },
  {
    key: "armorer",
    name: "갑옷 대장장이",
    offers: [
      { give: s("coal", 15), get: E(1) },
      { give: s("iron_ingot", 4), get: E(1) },
      { give: E(5), get: s("iron_helmet", 1) },
      { give: E(9), get: s("iron_chestplate", 1) },
      { give: E(7), get: s("iron_leggings", 1) },
      { give: E(4), get: s("iron_boots", 1) },
      { give: E(5), get: s("shield", 1) },
      { give: E(21), get: s("diamond_chestplate", 1) },
    ],
  },
  {
    key: "weaponsmith",
    name: "무기 대장장이",
    offers: [
      { give: s("coal", 15), get: E(1) },
      { give: s("iron_ingot", 4), get: E(1) },
      { give: E(3), get: s("iron_axe", 1) },
      { give: E(2), get: s("iron_sword", 1) },
      { give: s("diamond", 1), get: E(1) },
      { give: E(8), get: s("diamond_sword", 1) },
    ],
  },
  {
    key: "butcher",
    name: "도살업자",
    offers: [
      { give: s("chicken", 14), get: E(1) },
      { give: s("porkchop", 7), get: E(1) },
      { give: s("beef", 10), get: E(1) },
      { give: s("mutton", 7), get: E(1) },
      { give: E(1), get: s("cooked_porkchop", 5) },
      { give: E(1), get: s("cooked_chicken", 8) },
    ],
  },
  {
    key: "fletcher",
    name: "화살 제작인",
    offers: [
      { give: s("stick", 32), get: E(1) },
      { give: s("string", 14), get: E(1) },
      { give: s("feather", 24), get: E(1) },
      { give: E(1), get: s("arrow", 16) },
      { give: E(1), give2: s("gravel", 10), get: s("flint", 10) },
      { give: E(2), get: s("bow", 1) },
    ],
  },
  {
    key: "cleric",
    name: "성직자",
    offers: [
      { give: s("rotten_flesh", 32), get: E(1) },
      { give: E(1), get: s("redstone", 2) },
      { give: E(1), get: s("lapis_lazuli", 1) },
      { give: E(4), get: s("glowstone", 1) },
      { give: s("gold_ingot", 3), get: E(1) },
    ],
  },
  {
    key: "shepherd",
    name: "양치기",
    offers: [
      { give: s("white_wool", 18), get: E(1) },
      { give: s("brown_wool", 18), get: E(1) },
      { give: E(2), get: s("shears", 1) },
      { give: E(1), get: s("red_wool", 1) },
      { give: E(1), get: s("light_blue_wool", 1) },
      { give: E(3), get: s("white_bed", 1) },
      { give: E(1), get: s("white_carpet", 4) },
    ],
  },
  {
    key: "mason",
    name: "석공",
    offers: [
      { give: s("clay_ball", 10), get: E(1) },
      { give: E(1), get: s("bricks", 10) },
      { give: s("stone", 20), get: E(1) },
      { give: E(1), get: s("chiseled_stone_bricks", 4) },
      { give: E(1), get: s("polished_andesite", 4) },
      { give: E(1), get: s("terracotta", 1) },
    ],
  },
];

PROFESSIONS.push(
  {
    key: "cartographer",
    name: "지도 제작자",
    offers: [
      { give: s("paper", 24), get: E(1) },
      { give: s("glass_pane", 11), get: E(1) },
      { give: E(7), get: s("compass", 1) },
      { give: E(1), get: s("paper", 8) },
      { give: E(8), get: s("eye_of_ender", 1), max: 3 },
    ],
  },
  {
    key: "fisherman",
    name: "어부",
    offers: [
      { give: s("string", 20), get: E(1) },
      { give: s("coal", 10), get: E(1) },
      { give: E(1), get: s("cooked_chicken", 6) },
      { give: E(2), get: s("bucket", 1) },
      { give: E(1), get: s("sponge", 1), max: 4 },
    ],
  },
  {
    key: "leatherworker",
    name: "가죽 세공인",
    offers: [
      { give: s("leather", 6), get: E(1) },
      { give: E(3), get: s("leather_leggings", 1) },
      { give: E(7), get: s("leather_chestplate", 1) },
      { give: s("flint", 26), get: E(1) },
      { give: E(5), get: s("leather_helmet", 1) },
      { give: E(4), get: s("leather_boots", 1) },
    ],
  },
);
for (const p of PROFESSIONS) {
  if (p.key === "cleric") p.offers.push({ give: E(5), get: s("ender_pearl", 1), max: 4 }, { give: s("blaze_rod", 2), get: E(1) });
  if (p.key === "armorer") p.offers.push({ give: E(4), get: s("bell", 1) });
  if (p.key === "mason") p.offers.push({ give: s("quartz", 12), get: E(1) }, { give: E(1), get: s("quartz_block", 1) });
}

/** 일터 블록 → 직업 */
export const JOB_BLOCKS: Record<string, string> = {
  composter: "farmer",
  lectern: "librarian",
  blast_furnace: "armorer",
  grindstone: "weaponsmith",
  smithing_table: "toolsmith",
  smoker: "butcher",
  fletching_table: "fletcher",
  brewing_stand: "cleric",
  loom: "shepherd",
  stonecutter: "mason",
  cartography_table: "cartographer",
  barrel: "fisherman",
  cauldron: "leatherworker",
};

export const UNEMPLOYED: Profession = { key: "none", name: "무직", offers: [] };
export const professionByKey = (k: string) => PROFESSIONS.find((p) => p.key === k) ?? UNEMPLOYED;

/** 주민 등급: 초보자 · 견습생 · 숙련공 · 전문가 · 달인 (경험치 기준) */
export const LEVEL_NAMES = ["초보자", "견습생", "숙련공", "전문가", "달인"];
export const LEVEL_XP = [0, 10, 70, 150, 250];
/** 거래 한 번에 주민이 얻는 경험치 (거래 등급별) */
export const TRADE_XP = [2, 5, 10, 15, 30];
/** 거래 번호 → 그 거래가 열리는 등급 (0~4). 등급마다 두 개씩 열린다 */
export const offerLevel = (i: number) => Math.min(4, Math.floor(i / 2));
export const levelOf = (xp: number) => {
  let l = 0;
  while (l < 4 && xp >= LEVEL_XP[l + 1]!) l++;
  return l;
};

/** 주민마다 같은 직업이 나오도록 아이디로 고른다 (일터를 못 찾았을 때) */
export function professionOf(seed: number): Profession {
  return PROFESSIONS[Math.abs(seed) % PROFESSIONS.length]!;
}
