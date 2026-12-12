/** 주민 직업과 거래 (마인크래프트 자바 에디션 거래표에서 이 게임에 있는 아이템만 추린 것) */

import type { Stack } from "./items";

export type Offer = { give: Stack; give2?: Stack; get: Stack };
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

/** 주민마다 같은 직업이 나오도록 아이디로 고른다 */
export function professionOf(seed: number): Profession {
  return PROFESSIONS[Math.abs(seed) % PROFESSIONS.length]!;
}
