/** 야생 · 광산용 16×16 절차 텍스처. 섬 텍스처에 있는 것은 그대로 가져다 쓴다 */

import { texturePixels as islandPixels, type TextureName } from "@/lib/island/textures";
import { COLORS } from "./blocks";
import { hashString, mulberry32 } from "./noise";

export const T = 16;
type RGB = [number, number, number];
export type Pixels = Uint8ClampedArray;

const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
const blank = () => new Uint8ClampedArray(T * T * 4);

function set(p: Pixels, x: number, y: number, c: RGB, a = 255) {
  if (x < 0 || y < 0 || x >= T || y >= T) return;
  const i = (y * T + x) * 4;
  p[i] = clamp(c[0]);
  p[i + 1] = clamp(c[1]);
  p[i + 2] = clamp(c[2]);
  p[i + 3] = a;
}
const shade = (c: RGB, f: number): RGB => [c[0] * f, c[1] * f, c[2] * f];
function noisy(p: Pixels, base: RGB, r: () => number, amount = 0.12) {
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) set(p, x, y, shade(base, 1 - amount + r() * amount * 2));
}
function speckle(p: Pixels, c: RGB, r: () => number, chance: number) {
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (r() < chance) set(p, x, y, shade(c, 0.9 + r() * 0.2));
}
function copy(src: Pixels) {
  return new Uint8ClampedArray(src);
}
function gray(src: Pixels, boost = 1.35) {
  const p = copy(src);
  for (let i = 0; i < p.length; i += 4) {
    const l = (p[i]! * 0.3 + p[i + 1]! * 0.59 + p[i + 2]! * 0.11) * boost;
    p[i] = p[i + 1] = p[i + 2] = clamp(l);
  }
  return p;
}
function recolor(src: Pixels, m: RGB) {
  const p = copy(src);
  for (let i = 0; i < p.length; i += 4) {
    p[i] = clamp(p[i]! * m[0]);
    p[i + 1] = clamp(p[i + 1]! * m[1]);
    p[i + 2] = clamp(p[i + 2]! * m[2]);
  }
  return p;
}
const island = (n: TextureName) => copy(islandPixels(n));

/** 바탕 텍스처 위에 광석 덩어리 */
function oreOn(base: Pixels, light: RGB, dark: RGB, seed: number) {
  const p = copy(base);
  const r = mulberry32(seed);
  const spots = 5 + Math.floor(r() * 2);
  for (let s = 0; s < spots; s++) {
    const cx = 2 + Math.floor(r() * 12);
    const cy = 2 + Math.floor(r() * 12);
    const cells = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
      [-1, 0],
      [0, -1],
    ].slice(0, 3 + Math.floor(r() * 4));
    for (const [dx, dy] of cells) set(p, cx + dx!, cy + dy!, r() < 0.45 ? light : dark);
    set(p, cx + 1, cy + 1, shade(dark, 0.7));
  }
  return p;
}

function logSide(bark: RGB, seed: number, stripes = true) {
  const p = blank();
  const r = mulberry32(seed);
  for (let x = 0; x < T; x++) {
    const stripe = stripes ? (x % 4 === 0 ? 0.74 : x % 4 === 2 ? 0.88 : 1) : 1;
    for (let y = 0; y < T; y++) set(p, x, y, shade(bark, stripe * (0.9 + r() * 0.18)));
  }
  return p;
}
function logTop(bark: RGB, wood: RGB, seed: number) {
  const p = blank();
  const r = mulberry32(seed);
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      if (d > 6.5) set(p, x, y, shade(bark, 0.9 + r() * 0.15));
      else set(p, x, y, shade(wood, Math.floor(d) % 2 ? 0.84 : 1 + r() * 0.05));
    }
  return p;
}
function planks(base: RGB, seed: number) {
  const p = blank();
  const r = mulberry32(seed);
  noisy(p, base, r, 0.06);
  for (let x = 0; x < T; x++) for (const y of [3, 7, 11, 15]) set(p, x, y, shade(base, 0.66));
  for (let row = 0; row < 4; row++) {
    const seam = (row * 7 + 3) % T;
    for (let y = row * 4; y < row * 4 + 3; y++) set(p, seam, y, shade(base, 0.7));
  }
  speckle(p, shade(base, 0.86), r, 0.05);
  return p;
}
function leaves(base: RGB, seed: number, holes = 0.2) {
  const p = blank();
  const r = mulberry32(seed);
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      if (r() < holes) continue;
      set(p, x, y, shade(base, 0.68 + r() * 0.5));
    }
  return p;
}
function rock(base: RGB, seed: number, spots: RGB[] = [], chance = 0.1) {
  const r = mulberry32(seed);
  // 점마다 무작위가 아니라 덩어리진 얼룩 + 약한 알갱이
  const p = cloudy(base, seed * 7 + 3, 0.07, 0.045);
  for (const c of spots) speckle(p, c, r, chance);
  return p;
}

/** 십자 식물: 줄기 + 꽃 */
function flower(stem: RGB, petal: RGB, center: RGB, seed: number) {
  const p = blank();
  const r = mulberry32(seed);
  for (let y = 8; y < 16; y++) set(p, 7 + (y % 3 === 0 ? 1 : 0), y, shade(stem, 0.9 + r() * 0.2));
  set(p, 6, 11, stem);
  set(p, 5, 10, stem);
  set(p, 9, 12, stem);
  set(p, 10, 11, stem);
  for (const [dx, dy] of [
    [0, -1],
    [-1, 0],
    [1, 0],
    [0, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
    [0, -2],
    [-2, 0],
    [2, 0],
  ])
    set(p, 7 + dx!, 6 + dy!, shade(petal, 0.85 + r() * 0.3));
  set(p, 7, 6, center);
  return p;
}
function grassBlades(seed: number, tall = 1, base: RGB = [200, 200, 200]) {
  const p = blank();
  const r = mulberry32(seed);
  for (let x = 0; x < T; x++) {
    if (r() < 0.25) continue;
    const h = Math.floor((4 + r() * 10) * tall);
    let bx = x;
    for (let y = 15; y > 15 - h && y >= 0; y--) {
      set(p, bx, y, shade(base, 0.6 + ((15 - y) / h) * 0.5));
      if (r() < 0.2) bx += r() < 0.5 ? -1 : 1;
    }
  }
  return p;
}
function sapling(trunk: RGB, leaf: RGB, seed: number) {
  const p = blank();
  const r = mulberry32(seed);
  for (let y = 9; y < 16; y++) set(p, 7, y, trunk);
  for (let y = 1; y < 11; y++)
    for (let x = 2; x < 14; x++) {
      const d = Math.hypot(x - 7.5, y - 5.5);
      if (d < 4.8 && r() < 0.8) set(p, x, y, shade(leaf, 0.7 + r() * 0.5));
    }
  return p;
}
function wheat(stage: number) {
  const p = blank();
  const r = mulberry32(900 + stage);
  const h = 3 + stage * 1.6;
  const ripe = stage / 7;
  const col: RGB = [lerp(40, 196, ripe), lerp(160, 160, ripe), lerp(30, 56, ripe)];
  for (const x of [1, 4, 7, 10, 13]) {
    for (let y = 15; y > 15 - h; y--) set(p, x + (y % 4 === 0 ? 1 : 0), y, shade(col, 0.8 + r() * 0.3));
    if (stage >= 5) for (let y = 16 - h; y < 16 - h + 3; y++) set(p, x + 1, y, shade([214, 180, 70], 0.85 + r() * 0.2));
  }
  return p;
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function furnaceFront(lit: boolean) {
  const p = rock([118, 118, 118], 77, [[90, 90, 90]], 0.15);
  for (let x = 3; x < 13; x++) {
    set(p, x, 2, [70, 70, 70]);
    set(p, x, 7, [70, 70, 70]);
  }
  for (let y = 9; y < 14; y++) for (let x = 4; x < 12; x++) set(p, x, y, lit ? (y > 11 ? [255, 190, 60] : [230, 110, 30]) : [28, 28, 28]);
  for (let x = 3; x < 13; x++) {
    set(p, x, 8, [60, 60, 60]);
    set(p, x, 14, [60, 60, 60]);
  }
  return p;
}

function crack(stage: number) {
  const p = blank();
  const r = mulberry32(4242);
  const lines: [number, number, number, number][] = [];
  for (let i = 0; i < 14; i++) lines.push([r() * 16, r() * 16, r() * Math.PI * 2, 2 + r() * 6]);
  const n = Math.round(((stage + 1) / 10) * lines.length);
  for (let i = 0; i < n; i++) {
    const line = lines[i]!;
    let [x, y, a] = line;
    for (let s = 0; s < line[3] + stage * 0.6; s++) {
      set(p, Math.floor(x), Math.floor(y), [20, 20, 20], 200);
      x += Math.cos(a);
      y += Math.sin(a);
      a += (r() - 0.5) * 0.9;
    }
  }
  return p;
}

const DEEP: RGB = [80, 80, 86];

const GEN: Record<string, () => Pixels> = {
  stone: () => island("stone"),
  cobblestone: () => island("cobble"),
  dirt: () => island("dirt"),
  grass_block_top: () => gray(island("grass_top"), 1.55),
  grass_block_side: () => island("grass_side"),
  oak_log: () => island("oak_log"),
  oak_log_top: () => island("oak_log_top"),
  oak_leaves: () => gray(island("oak_leaves"), 1.6),
  oak_planks: () => island("oak_planks"),
  glass: () => island("glass"),
  obsidian: () => island("obsidian"),
  sand: () => island("sand"),
  sandstone: () => island("sandstone"),
  sandstone_top: () => rock([218, 206, 160], 31, [[200, 186, 140]], 0.2),
  sandstone_bottom: () => rock([210, 196, 150], 32, [[190, 176, 130]], 0.25),
  bricks: () => island("bricks"),
  ice: () => recolor(island("ice"), [1, 1, 1]),
  crafting_table_top: () => island("crafting_top"),
  crafting_table_side: () => island("crafting_side"),
  crafting_table_front: () => island("crafting_front"),
  chest_front: () => island("chest_front"),
  chest_side: () => island("chest_side"),
  chest_top: () => island("chest_top"),
  bookshelf: () => island("bookshelf"),
  white_wool: () => island("wool_white"),
  diamond_block: () => island("diamond_block"),
  gold_block: () => island("gold_block"),
  emerald_block: () => island("emerald_block"),
  iron_block: () => island("iron"),
  smooth_stone: () => island("smooth_stone"),
  spruce_planks: () => island("spruce_planks"),
  andesite: () => island("andesite"),
  glowstone: () => island("glowstone"),
  pumpkin_side: () => island("pumpkin_side"),
  pumpkin_top: () => island("pumpkin_top"),
  stone_bricks: () => island("stonebrick"),
  mossy_cobblestone: () => {
    const p = island("cobble");
    const r = mulberry32(55);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (r() < 0.32 + (y < 5 ? 0.2 : 0)) set(p, x, y, shade([82, 118, 52], 0.8 + r() * 0.4));
    return p;
  },
  deepslate: () => {
    const p = rock(DEEP, 21, [[64, 64, 70]], 0.2);
    for (let y = 0; y < T; y += 4) for (let x = 0; x < T; x++) if ((x + y) % 7 !== 0) set(p, x, y, [66, 66, 72]);
    return p;
  },
  deepslate_top: () => rock(DEEP, 22, [[66, 66, 72], [96, 96, 100]], 0.15),
  cobbled_deepslate: () => {
    const p = recolor(island("cobble"), [0.62, 0.62, 0.68]);
    return p;
  },
  tuff: () => rock([108, 109, 102], 23, [[90, 92, 86], [130, 130, 120]], 0.2),
  granite: () => rock([149, 103, 85], 24, [[176, 126, 106], [120, 80, 66], [190, 160, 150]], 0.14),
  diorite: () => rock([188, 188, 188], 25, [[220, 220, 220], [150, 150, 150], [120, 120, 120]], 0.14),
  bedrock: () => rock([86, 86, 86], 26, [[40, 40, 40], [140, 140, 140], [20, 20, 20]], 0.22),
  gravel: () => rock([136, 126, 122], 27, [[100, 92, 90], [170, 164, 160], [80, 70, 70]], 0.25),
  clay: () => rock([160, 166, 179], 28, [[146, 152, 166]], 0.18),
  snow_block: () => rock([240, 250, 250], 29, [[226, 238, 242]], 0.12),
  grass_block_snow: () => {
    const p = island("dirt");
    const r = mulberry32(30);
    for (let x = 0; x < T; x++) {
      const d = 3 + Math.floor(r() * 3);
      for (let y = 0; y < d; y++) set(p, x, y, shade([240, 250, 250], 0.92 + r() * 0.08));
    }
    return p;
  },
  coal_block: () => rock([30, 30, 30], 33, [[50, 50, 50], [16, 16, 16]], 0.3),
  lapis_block: () => rock([38, 72, 160], 34, [[60, 100, 200], [24, 50, 120]], 0.3),
  copper_block: () => rock([192, 108, 80], 35, [[220, 140, 110], [160, 84, 60]], 0.3),
  redstone_block: () => rock([170, 26, 12], 36, [[210, 40, 20], [120, 14, 6]], 0.3),
  coal_ore: () => oreOn(island("stone"), [56, 56, 56], [30, 30, 30], 101),
  iron_ore: () => oreOn(island("stone"), [226, 192, 170], [176, 132, 104], 102),
  copper_ore: () => oreOn(island("stone"), [226, 128, 90], [110, 160, 120], 103),
  gold_ore: () => oreOn(island("stone"), [252, 238, 76], [210, 160, 30], 104),
  redstone_ore: () => oreOn(island("stone"), [255, 40, 30], [160, 10, 6], 105),
  lapis_ore: () => oreOn(island("stone"), [40, 90, 220], [24, 50, 140], 106),
  diamond_ore: () => oreOn(island("stone"), [140, 250, 240], [40, 190, 180], 107),
  emerald_ore: () => oreOn(island("stone"), [90, 240, 120], [20, 150, 60], 108),
  deepslate_coal_ore: () => oreOn(GEN.deepslate!(), [40, 40, 40], [20, 20, 20], 111),
  deepslate_iron_ore: () => oreOn(GEN.deepslate!(), [226, 192, 170], [176, 132, 104], 112),
  deepslate_copper_ore: () => oreOn(GEN.deepslate!(), [226, 128, 90], [110, 160, 120], 113),
  deepslate_gold_ore: () => oreOn(GEN.deepslate!(), [252, 238, 76], [210, 160, 30], 114),
  deepslate_redstone_ore: () => oreOn(GEN.deepslate!(), [255, 40, 30], [160, 10, 6], 115),
  deepslate_lapis_ore: () => oreOn(GEN.deepslate!(), [40, 90, 220], [24, 50, 140], 116),
  deepslate_diamond_ore: () => oreOn(GEN.deepslate!(), [140, 250, 240], [40, 190, 180], 117),
  deepslate_emerald_ore: () => oreOn(GEN.deepslate!(), [90, 240, 120], [20, 150, 60], 118),
  birch_log: () => {
    const p = blank();
    const r = mulberry32(41);
    noisy(p, [216, 215, 210], r, 0.05);
    for (let k = 0; k < 9; k++) {
      const y = Math.floor(r() * T);
      const x0 = Math.floor(r() * T);
      const len = 2 + Math.floor(r() * 4);
      for (let x = x0; x < x0 + len; x++) set(p, x % T, y, [40, 40, 36]);
    }
    return p;
  },
  birch_log_top: () => logTop([216, 215, 210], [200, 178, 120], 42),
  birch_leaves: () => leaves([118, 156, 80], 43),
  birch_planks: () => planks([196, 178, 122], 44),
  spruce_log: () => logSide([60, 42, 26], 45),
  spruce_log_top: () => logTop([60, 42, 26], [120, 88, 52], 46),
  spruce_leaves: () => leaves([86, 128, 86], 47, 0.15),
  acacia_log: () => logSide([104, 98, 90], 48),
  acacia_log_top: () => logTop([104, 98, 90], [176, 92, 52], 49),
  acacia_leaves: () => gray(leaves([90, 140, 50], 50), 1.6),
  acacia_planks: () => planks([168, 90, 50], 51),
  jungle_log: () => logSide([86, 66, 30], 52),
  jungle_log_top: () => logTop([86, 66, 30], [160, 116, 76], 53),
  jungle_leaves: () => gray(leaves([60, 150, 30], 54, 0.12), 1.6),
  jungle_planks: () => planks([160, 114, 80], 55),
  cactus_side: () => {
    const p = blank();
    const r = mulberry32(56);
    for (let y = 0; y < T; y++)
      for (let x = 1; x < 15; x++) set(p, x, y, shade([82, 132, 40], (x === 1 || x === 14 ? 0.7 : 1) * (0.9 + r() * 0.2)));
    for (let y = 1; y < T; y += 4) {
      set(p, 1, y, [220, 220, 180]);
      set(p, 14, y + 2, [220, 220, 180]);
      set(p, 7, y + 1, [40, 80, 20]);
    }
    return p;
  },
  cactus_top: () => {
    const p = rock([96, 150, 52], 57, [[70, 120, 36]], 0.2);
    for (let i = 0; i < T; i++) {
      set(p, i, 0, [60, 100, 30]);
      set(p, i, 15, [60, 100, 30]);
      set(p, 0, i, [60, 100, 30]);
      set(p, 15, i, [60, 100, 30]);
    }
    return p;
  },
  cactus_bottom: () => rock([150, 180, 100], 58),
  dead_bush: () => {
    const p = blank();
    const r = mulberry32(59);
    const branch = (x: number, y: number, dx: number, len: number) => {
      for (let i = 0; i < len; i++) {
        set(p, Math.round(x), Math.round(y), [128, 86, 40]);
        x += dx * (0.4 + r() * 0.6);
        y -= 1;
      }
    };
    branch(7, 15, 0, 6);
    branch(7, 11, 1, 6);
    branch(7, 12, -1, 6);
    branch(8, 9, 0.6, 5);
    branch(6, 10, -0.5, 6);
    return p;
  },
  short_grass: () => grassBlades(60, 0.7),
  fern: () => {
    const p = blank();
    const r = mulberry32(61);
    for (const [x0, lean] of [
      [4, -1],
      [8, 0],
      [11, 1],
    ] as const) {
      for (let y = 15; y > 3; y--) {
        const x = x0 + Math.round(((15 - y) / 12) * lean * 2);
        set(p, x, y, shade([190, 190, 190], 0.7 + r() * 0.3));
        if (y % 2 === 0) {
          set(p, x - 1, y, [170, 170, 170]);
          set(p, x + 1, y, [170, 170, 170]);
        }
      }
    }
    return p;
  },
  dandelion: () => flower([60, 130, 40], [250, 220, 40], [230, 150, 20], 62),
  poppy: () => flower([60, 130, 40], [220, 30, 30], [30, 20, 20], 63),
  cornflower: () => flower([60, 130, 40], [80, 110, 230], [40, 60, 160], 64),
  blue_orchid: () => flower([60, 130, 40], [40, 170, 230], [180, 230, 255], 65),
  sugar_cane: () => {
    const p = blank();
    const r = mulberry32(66);
    for (const x of [3, 7, 11]) {
      for (let y = 0; y < T; y++) set(p, x, y, shade([140, 196, 92], (y % 5 === 0 ? 0.7 : 1) * (0.9 + r() * 0.2)));
      for (let y = 0; y < T; y++) set(p, x + 1, y, shade([110, 168, 70], 0.9 + r() * 0.2));
      set(p, x + 2, 4, [110, 168, 70]);
      set(p, x - 1, 10, [110, 168, 70]);
    }
    return p;
  },
  red_mushroom: () => {
    const p = blank();
    for (let y = 9; y < 16; y++) {
      set(p, 7, y, [220, 210, 190]);
      set(p, 8, y, [200, 190, 170]);
    }
    for (let y = 4; y < 9; y++)
      for (let x = 3; x < 13; x++) if (Math.hypot(x - 7.5, (y - 8) * 1.4) < 5.2) set(p, x, y, (x + y) % 4 === 0 ? [240, 240, 240] : [210, 30, 30]);
    return p;
  },
  brown_mushroom: () => {
    const p = blank();
    for (let y = 10; y < 16; y++) {
      set(p, 7, y, [220, 210, 190]);
      set(p, 8, y, [200, 190, 170]);
    }
    for (let y = 6; y < 10; y++) for (let x = 3; x < 13; x++) if (Math.hypot(x - 7.5, (y - 9.5) * 1.6) < 5) set(p, x, y, [150, 110, 80]);
    return p;
  },
  oak_sapling: () => sapling([104, 82, 50], [70, 140, 40], 67),
  birch_sapling: () => sapling([216, 215, 210], [118, 156, 80], 68),
  spruce_sapling: () => sapling([60, 42, 26], [60, 100, 60], 69),
  acacia_sapling: () => sapling([104, 98, 90], [120, 140, 40], 70),
  jungle_sapling: () => sapling([86, 66, 30], [40, 140, 20], 71),
  torch: () => {
    const p = blank();
    for (let y = 6; y < 16; y++) {
      set(p, 7, y, [120, 90, 50]);
      set(p, 8, y, [96, 70, 40]);
    }
    set(p, 7, 5, [255, 230, 120]);
    set(p, 8, 5, [255, 200, 80]);
    set(p, 7, 4, [255, 250, 200]);
    set(p, 8, 4, [255, 220, 120]);
    set(p, 7, 3, [255, 170, 60]);
    return p;
  },
  furnace_side: () => rock([118, 118, 118], 72, [[96, 96, 96]], 0.15),
  furnace_top: () => recolor(island("smooth_stone"), [0.92, 0.92, 0.92]),
  furnace_front: () => furnaceFront(false),
  furnace_front_on: () => furnaceFront(true),
  farmland: () => {
    const p = recolor(island("dirt"), [0.8, 0.72, 0.66]);
    for (let y = 0; y < T; y += 4) for (let x = 0; x < T; x++) set(p, x, y, [80, 52, 34]);
    return p;
  },
  water: () => {
    const p = blank();
    const r = mulberry32(73);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const w = Math.sin((x + y * 0.5) * 0.8) * 0.5 + Math.cos((y - x * 0.3) * 0.6) * 0.5;
        const v = 190 + w * 22 + r() * 14;
        set(p, x, y, [v, v, v], 255);
      }
    return p;
  },
  lava: () => {
    const p = blank();
    const r = mulberry32(74);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const w = Math.sin((x * 0.9 + y * 0.4) * 0.9) * 0.5 + Math.cos((y * 0.8 - x * 0.3) * 0.7) * 0.5;
        set(p, x, y, w > 0.45 ? [255, 220, 90] : w > -0.1 ? [240, 120, 20] : [200, 70, 10]);
        if (r() < 0.05) set(p, x, y, [140, 40, 10]);
      }
    return p;
  },
};
for (let i = 0; i < 8; i++) GEN[`wheat_stage${i}`] = () => wheat(i);
for (let i = 0; i < 10; i++) GEN[`destroy_stage_${i}`] = () => crack(i);

/* ───────────── 추가 블록 ───────────── */

const rgb = (n: number): RGB => [(n >> 16) & 255, (n >> 8) & 255, n & 255];
function frame(p: Pixels, c: RGB, inset = 0) {
  for (let i = inset; i < T - inset; i++) {
    set(p, i, inset, c);
    set(p, i, T - 1 - inset, c);
    set(p, inset, i, c);
    set(p, T - 1 - inset, i, c);
  }
  return p;
}
/** 벽돌 · 타일 줄눈 */
function brickWall(base: RGB, mortar: RGB, rowH: number, brickW: number, seed: number, offset = true) {
  const p = rock(base, seed, [shade(base, 0.85), shade(base, 1.12)], 0.14);
  for (let y = 0; y < T; y++) {
    const row = Math.floor(y / rowH);
    if (y % rowH === rowH - 1) {
      for (let x = 0; x < T; x++) set(p, x, y, mortar);
      continue;
    }
    const shift = offset && row % 2 ? brickW / 2 : 0;
    for (let x = 0; x < T; x++) if ((x + shift) % brickW === brickW - 1) set(p, x, y, mortar);
  }
  return p;
}
function polished(base: RGB, seed: number) {
  const p = rock(base, seed, [shade(base, 0.92), shade(base, 1.06)], 0.12);
  frame(p, shade(base, 0.78));
  for (let i = 1; i < T - 1; i++) {
    set(p, i, 1, shade(base, 1.12));
    set(p, 1, i, shade(base, 1.12));
  }
  return p;
}
function plankBox(base: RGB, rim: RGB, seed: number) {
  const p = planks(base, seed);
  frame(p, rim);
  frame(p, shade(rim, 1.15), 1);
  return p;
}
function tableTop(wood: RGB, seed: number) {
  const p = planks(wood, seed);
  frame(p, shade(wood, 0.6));
  return p;
}

Object.assign(GEN, {
  jack_o_lantern: () => {
    const p = island("pumpkin_side");
    const glow: RGB = [255, 214, 72];
    const hot: RGB = [255, 244, 160];
    for (const [x, y] of [
      [3, 5],
      [4, 5],
      [4, 4],
      [11, 5],
      [12, 5],
      [11, 4],
    ])
      set(p, x!, y!, glow);
    for (let x = 3; x <= 12; x++) set(p, x, 10, glow);
    for (let x = 4; x <= 11; x++) set(p, x, 11, x % 3 === 0 ? [120, 60, 10] : hot);
    set(p, 3, 9, glow);
    set(p, 12, 9, glow);
    return p;
  },
  hay_block_side: () => {
    const p = blank();
    const r = mulberry32(201);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const band = y === 3 || y === 12 ? 0.55 : 1;
        set(p, x, y, band < 1 ? [140, 30, 20] : shade([206, 170, 40], (x % 2 ? 0.86 : 1) * (0.9 + r() * 0.2)));
      }
    return p;
  },
  hay_block_top: () => {
    const p = rock([200, 166, 40], 202, [[230, 196, 70], [160, 120, 26]], 0.3);
    frame(p, [140, 30, 20]);
    return p;
  },
  bone_block_side: () => {
    const p = rock([226, 222, 200], 203, [[240, 236, 214], [200, 196, 172]], 0.18);
    for (let x = 0; x < T; x++) {
      set(p, x, 0, [190, 186, 160]);
      set(p, x, 15, [190, 186, 160]);
    }
    return p;
  },
  bone_block_top: () => {
    const p = rock([226, 222, 200], 204, [[200, 196, 172]], 0.1);
    frame(p, [190, 186, 160]);
    for (const [x, y] of [
      [5, 5],
      [10, 5],
      [5, 10],
      [10, 10],
      [7, 7],
      [8, 8],
    ])
      set(p, x!, y!, [170, 166, 140]);
    return p;
  },
  polished_granite: () => polished([154, 106, 89], 205),
  polished_diorite: () => polished([194, 194, 196], 206),
  polished_andesite: () => polished([132, 134, 132], 207),
  cracked_stone_bricks: () => {
    const p = island("stonebrick");
    const r = mulberry32(208);
    for (let k = 0; k < 3; k++) {
      let x = Math.floor(r() * 16);
      let y = Math.floor(r() * 16);
      for (let s = 0; s < 9; s++) {
        set(p, x, y, [70, 70, 70]);
        x += r() < 0.5 ? 1 : 0;
        y += r() < 0.7 ? 1 : -1;
      }
    }
    return p;
  },
  chiseled_stone_bricks: () => {
    const p = polished([122, 122, 122], 209);
    for (let y = 3; y < 13; y++)
      for (let x = 3; x < 13; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5);
        if (d > 3.6 && d < 4.8) set(p, x, y, [88, 88, 88]);
        if (d < 1.6) set(p, x, y, [96, 96, 96]);
      }
    return p;
  },
  cut_sandstone: () => {
    const p = rock([218, 206, 160], 210, [[200, 186, 140]], 0.15);
    for (let x = 0; x < T; x++) {
      set(p, x, 0, [176, 160, 110]);
      set(p, x, 15, [176, 160, 110]);
      set(p, x, 7, [196, 180, 130]);
    }
    return p;
  },
  chiseled_sandstone: () => {
    const p = GEN.cut_sandstone!();
    for (let y = 4; y < 12; y++) for (let x = 4; x < 12; x++) if ((x + y) % 4 === 0 || Math.abs(x - 7.5) + Math.abs(y - 7.5) < 2.5) set(p, x, y, [176, 160, 110]);
    return p;
  },
  terracotta: () => rock([152, 94, 67], 211, [[140, 86, 60], [164, 102, 74]], 0.2),
  packed_ice: () => {
    const p = rock([140, 180, 250], 212, [[170, 205, 255], [120, 160, 236]], 0.22);
    for (let i = 0; i < T; i++) set(p, i, (i * 5) % T, [200, 225, 255]);
    return p;
  },
  tnt_side: () => {
    const p = blank();
    const r = mulberry32(213);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) set(p, x, y, x % 4 === 3 ? [120, 20, 14] : shade([220, 40, 30], 0.9 + r() * 0.15));
    for (let y = 5; y < 11; y++) for (let x = 0; x < T; x++) set(p, x, y, [236, 236, 228]);
    const font = ["###.#..#.###", ".#..##.#..#.", ".#..#.##..#.", ".#..#..#..#."];
    font.forEach((row, dy) => [...row].forEach((ch, dx) => ch === "#" && set(p, 2 + dx, 6 + dy, [30, 30, 30])));
    return p;
  },
  tnt_top: () => {
    const p = rock([220, 50, 36], 214, [[190, 36, 26]], 0.2);
    for (const [x, y] of [
      [4, 4],
      [11, 4],
      [4, 11],
      [11, 11],
      [7, 7],
      [8, 8],
    ]) {
      set(p, x!, y!, [60, 50, 40]);
      set(p, x! + 1, y!, [90, 80, 70]);
    }
    return p;
  },
  tnt_bottom: () => rock([200, 40, 30], 215, [[170, 30, 20]], 0.2),
  enchanting_table_top: () => {
    const p = blank();
    const r = mulberry32(216);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) set(p, x, y, shade([170, 30, 40], 0.85 + r() * 0.2));
    frame(p, [30, 18, 44]);
    for (const [x, y] of [
      [1, 1],
      [14, 1],
      [1, 14],
      [14, 14],
    ]) {
      set(p, x!, y!, [110, 236, 226]);
    }
    for (let i = 5; i < 11; i++) {
      set(p, i, 5, [60, 20, 30]);
      set(p, i, 10, [60, 20, 30]);
    }
    return p;
  },
  enchanting_table_side: () => {
    const p = island("obsidian");
    const r = mulberry32(217);
    for (let y = 0; y < 5; y++) for (let x = 0; x < T; x++) set(p, x, y, shade([170, 30, 40], 0.8 + r() * 0.25));
    for (let x = 0; x < T; x += 3) set(p, x, 5, [150, 24, 34]);
    for (const x of [2, 13]) set(p, x, 1, [110, 236, 226]);
    return p;
  },
  polished_deepslate: () => polished([72, 72, 78], 218),
  deepslate_bricks: () => brickWall([76, 76, 82], [44, 44, 50], 4, 8, 219),
  deepslate_tiles: () => brickWall([58, 58, 64], [34, 34, 38], 4, 4, 220, false),
  cut_copper: () => brickWall([196, 112, 82], [150, 80, 58], 8, 8, 221),
  barrel_side: () => {
    const p = logSide([120, 84, 46], 222, false);
    for (let x = 0; x < T; x++) {
      set(p, x, 2, [70, 70, 74]);
      set(p, x, 13, [70, 70, 74]);
    }
    for (let y = 0; y < T; y++) if (y !== 2 && y !== 13) set(p, 0, y, [88, 60, 32]);
    return p;
  },
  barrel_top: () => {
    const p = plankBox([150, 108, 62], [90, 62, 34], 223);
    for (let y = 5; y < 11; y++) for (let x = 5; x < 11; x++) set(p, x, y, x === 5 || x === 10 || y === 5 || y === 10 ? [70, 48, 26] : [104, 74, 40]);
    return p;
  },
  barrel_bottom: () => plankBox([140, 100, 56], [90, 62, 34], 224),
  fletching_table_top: () => {
    const p = tableTop([212, 196, 140], 225);
    for (let i = 3; i < 13; i++) set(p, i, 15 - i, [120, 90, 50]);
    set(p, 12, 3, [230, 230, 230]);
    set(p, 3, 12, [60, 60, 60]);
    return p;
  },
  fletching_table_side: () => {
    const p = planks([212, 196, 140], 226);
    for (let x = 0; x < T; x++) set(p, x, 0, [170, 150, 100]);
    return p;
  },
  fletching_table_front: () => {
    const p = GEN.fletching_table_side!();
    for (let y = 4; y < 12; y++) set(p, 7, y, [120, 90, 50]);
    for (const [x, y] of [
      [6, 4],
      [8, 4],
      [6, 11],
      [8, 11],
    ])
      set(p, x!, y!, [240, 240, 240]);
    return p;
  },
  smithing_table_top: () => {
    const p = rock([60, 60, 68], 227, [[46, 46, 54]], 0.2);
    frame(p, [36, 36, 42]);
    return p;
  },
  smithing_table_side: () => {
    const p = planks([96, 64, 40], 228);
    for (let y = 0; y < 4; y++) for (let x = 0; x < T; x++) set(p, x, y, [58, 58, 66]);
    return p;
  },
  smithing_table_bottom: () => planks([96, 64, 40], 229),
  smithing_table_front: () => {
    const p = GEN.smithing_table_side!();
    for (let y = 6; y < 12; y++) for (let x = 5; x < 11; x++) if (y === 6 || x === 5 || x === 10) set(p, x, y, [180, 180, 190]);
    return p;
  },
  cartography_table_top: () => {
    const p = tableTop([120, 84, 52], 230);
    for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) set(p, x, y, (x + y) % 5 === 0 ? [140, 120, 80] : [232, 222, 190]);
    for (let i = 4; i < 12; i++) set(p, i, 7 + Math.round(Math.sin(i) * 2), [60, 120, 200]);
    return p;
  },
  cartography_table_side: () => {
    const p = planks([120, 84, 52], 231);
    for (let x = 2; x < 14; x++) set(p, x, 1, [232, 222, 190]);
    return p;
  },
  coarse_dirt: () => {
    const p = island("dirt");
    const r = mulberry32(232);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (r() < 0.25) set(p, x, y, shade([110, 92, 80], 0.8 + r() * 0.4));
    return p;
  },
  raw_iron_block: () => rock([196, 160, 132], 233, [[226, 196, 172], [150, 116, 90]], 0.3),
  raw_gold_block: () => rock([222, 168, 44], 234, [[250, 214, 80], [170, 110, 20]], 0.3),
  raw_copper_block: () => rock([186, 102, 70], 235, [[220, 140, 100], [130, 66, 44]], 0.3),
  ladder: () => {
    const p = blank();
    const wood: RGB = [140, 104, 58];
    for (let y = 0; y < T; y++) {
      set(p, 2, y, wood);
      set(p, 3, y, shade(wood, 0.8));
      set(p, 12, y, wood);
      set(p, 13, y, shade(wood, 0.8));
    }
    for (const y of [2, 6, 10, 14]) for (let x = 4; x < 12; x++) set(p, x, y, x % 3 ? wood : shade(wood, 0.85));
    return p;
  },
  note_block: () => {
    const p = plankBox([110, 74, 50], [70, 46, 30], 236);
    for (let y = 5; y < 11; y++) for (let x = 5; x < 11; x++) if (x === 5 || x === 10 || y === 5 || y === 10) set(p, x, y, [40, 26, 18]);
    return p;
  },
  jukebox_side: () => plankBox([110, 74, 50], [70, 46, 30], 237),
  jukebox_top: () => {
    const p = plankBox([110, 74, 50], [70, 46, 30], 238);
    for (let x = 3; x < 13; x++) set(p, x, 7, [24, 20, 18]);
    for (let x = 3; x < 13; x++) set(p, x, 8, [50, 40, 34]);
    return p;
  },
  redstone_lamp_on: () => {
    const p = rock([214, 150, 74], 239, [[250, 206, 120], [170, 100, 40]], 0.3);
    frame(p, [96, 56, 30]);
    for (let i = 3; i < 13; i += 3) {
      set(p, i, 3, [255, 240, 190]);
      set(p, 3, i, [255, 240, 190]);
    }
    return p;
  },
} satisfies Record<string, () => Pixels>);

/* ───────────── 구조물 · 기능 블록 ───────────── */

const PLANK_RGB: Record<string, RGB> = { oak: [162, 130, 78], spruce: [114, 84, 48] };
function doorHalf(w: string, top: boolean) {
  const base = PLANK_RGB[w]!;
  const p = planks(base, top ? 301 : 302);
  frame(p, shade(base, 0.62));
  if (w === "oak" && top) {
    // 참나무 문 윗칸: 창 두 개
    for (const x0 of [2, 9])
      for (let y = 2; y < 8; y++) for (let x = x0; x < x0 + 5; x++) set(p, x, y, [0, 0, 0], 0);
  }
  if (w === "spruce") for (let y = 0; y < T; y += 5) for (let x = 1; x < T - 1; x++) set(p, x, y, shade(base, 0.7));
  if (!top) {
    set(p, 12, 1, [60, 60, 60]);
    set(p, 12, 2, [90, 90, 90]);
  }
  return p;
}
function doorItem(w: string) {
  const top = doorHalf(w, true);
  const bot = doorHalf(w, false);
  const p = blank();
  for (let y = 0; y < T; y++)
    for (let x = 4; x < 12; x++) {
      const src = y < 8 ? top : bot;
      const sy = (y % 8) * 2;
      const sx = (x - 4) * 2;
      const i = (sy * T + sx) * 4;
      if (src[i + 3]! > 0) set(p, x, y, [src[i]!, src[i + 1]!, src[i + 2]!]);
    }
  return p;
}
function trapdoor(w: string) {
  const base = PLANK_RGB[w]!;
  const p = planks(base, 303);
  frame(p, shade(base, 0.6));
  for (let y = 3; y < 13; y++) for (const x of [5, 10]) set(p, x, y, [0, 0, 0], 0);
  if (w === "oak") for (const [x, y] of [[3, 3], [12, 3], [3, 12], [12, 12]] as const) set(p, x, y, [0, 0, 0], 0);
  return p;
}
function bedTop(color: RGB, head: boolean) {
  const p = blank();
  const r = mulberry32(head ? 311 : 312);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) set(p, x, y, shade(color, 0.9 + r() * 0.15));
  if (head) for (let y = 1; y < 6; y++) for (let x = 2; x < 14; x++) set(p, x, y, shade([240, 240, 236], 0.92 + r() * 0.08));
  for (let x = 0; x < T; x++) {
    set(p, x, 0, shade(color, 0.7));
    set(p, x, T - 1, shade(color, 0.7));
  }
  return p;
}
function bedSide(color: RGB) {
  const p = blank();
  const r = mulberry32(313);
  for (let y = 7; y < 13; y++) for (let x = 0; x < T; x++) set(p, x, y, shade(color, 0.85 + r() * 0.12));
  for (let y = 13; y < T; y++) for (let x = 0; x < T; x++) set(p, x, y, shade([162, 130, 78], 0.8 + r() * 0.1));
  return p;
}
function bedItem(color: RGB) {
  const p = blank();
  for (let x = 1; x < 15; x++) {
    for (let y = 6; y < 10; y++) set(p, x, y, x < 4 ? [236, 236, 232] : shade(color, y === 6 ? 1.1 : 1));
    for (let y = 10; y < 12; y++) set(p, x, y, [140, 110, 66]);
  }
  for (const x of [1, 14]) for (let y = 12; y < 14; y++) set(p, x, y, [110, 84, 50]);
  return p;
}

Object.assign(GEN, {
  oak_door_top: () => doorHalf("oak", true),
  oak_door_bottom: () => doorHalf("oak", false),
  spruce_door_top: () => doorHalf("spruce", true),
  spruce_door_bottom: () => doorHalf("spruce", false),
  oak_door_item: () => doorItem("oak"),
  spruce_door_item: () => doorItem("spruce"),
  oak_trapdoor: () => trapdoor("oak"),
  spruce_trapdoor: () => trapdoor("spruce"),
  red_bed_head_top: () => bedTop([160, 39, 34], true),
  red_bed_foot_top: () => bedTop([160, 39, 34], false),
  red_bed_side: () => bedSide([160, 39, 34]),
  red_bed_item: () => bedItem([160, 39, 34]),
  white_bed_head_top: () => bedTop([226, 226, 222], true),
  white_bed_foot_top: () => bedTop([226, 226, 222], false),
  white_bed_side: () => bedSide([226, 226, 222]),
  white_bed_item: () => bedItem([226, 226, 222]),
  rail: () => {
    const p = blank();
    const r = mulberry32(320);
    for (let y = 1; y < T; y += 4) for (let x = 1; x < 15; x++) set(p, x, y, shade([118, 88, 52], 0.85 + r() * 0.2));
    for (let y = 0; y < T; y++)
      for (const x of [2, 3, 12, 13]) set(p, x, y, x === 3 || x === 12 ? [170, 170, 176] : [110, 110, 116]);
    return p;
  },
  cobweb: () => {
    const p = blank();
    const c: RGB = [232, 232, 236];
    for (let i = 0; i < T; i++) {
      set(p, i, i, c);
      set(p, T - 1 - i, i, c);
      set(p, 7, i, c);
      set(p, i, 8, c);
    }
    for (const rr of [3, 6]) for (let a = 0; a < 32; a++) set(p, Math.round(7.5 + Math.cos((a / 32) * Math.PI * 2) * rr), Math.round(7.5 + Math.sin((a / 32) * Math.PI * 2) * rr), c);
    return p;
  },
  spawner: () => {
    const p = blank();
    const dark: RGB = [26, 34, 44];
    const mid: RGB = [52, 64, 80];
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const grid = x % 4 === 0 || y % 4 === 0 || x === T - 1 || y === T - 1;
        if (grid) set(p, x, y, (x + y) % 3 ? dark : mid);
      }
    return p;
  },
  iron_bars: () => {
    const p = blank();
    for (let y = 0; y < T; y++) for (const x of [1, 2, 7, 8, 13, 14]) set(p, x, y, x % 2 ? [150, 150, 154] : [110, 110, 114]);
    for (const y of [0, 15]) for (let x = 0; x < T; x++) set(p, x, y, [120, 120, 124]);
    return p;
  },
  dirt_path_top: () => rock([148, 122, 66], 330, [[128, 104, 54], [166, 140, 80]], 0.25),
  dirt_path_side: () => {
    const p = island("dirt");
    const r = mulberry32(331);
    for (let x = 0; x < T; x++) for (let y = 0; y < 2 + Math.floor(r() * 2); y++) set(p, x, y, shade([148, 122, 66], 0.9 + r() * 0.15));
    for (let x = 0; x < T; x++) set(p, x, 0, [0, 0, 0], 0);
    return p;
  },
  mossy_stone_bricks: () => {
    const p = island("stonebrick");
    const r = mulberry32(332);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if (r() < 0.22 + (y > 10 ? 0.18 : 0)) set(p, x, y, shade([86, 112, 52], 0.8 + r() * 0.4));
    return p;
  },
  orange_terracotta: () => rock([162, 84, 38], 333, [[150, 76, 34], [172, 92, 44]], 0.2),
  blue_terracotta: () => rock([74, 60, 91], 334, [[66, 52, 82], [82, 68, 100]], 0.2),
  netherrack: () => rock([112, 44, 44], 335, [[90, 30, 30], [140, 60, 60], [70, 20, 24]], 0.3),
  crying_obsidian: () => {
    const p = island("obsidian");
    const r = mulberry32(336);
    for (let i = 0; i < 18; i++) set(p, Math.floor(r() * T), Math.floor(r() * T), r() < 0.5 ? [140, 40, 230] : [200, 110, 255]);
    return p;
  },
  magma_block: () => {
    const p = rock([120, 44, 16], 337, [[80, 26, 10]], 0.3);
    const r = mulberry32(338);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) if ((x * 3 + y * 5 + Math.floor(r() * 3)) % 9 === 0) set(p, x, y, [255, 140 + Math.floor(r() * 60), 30]);
    return p;
  },
  lantern_side: () => {
    const p = blank();
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const edge = x < 2 || x > 13 || y < 2 || y > 13;
        set(p, x, y, edge ? [60, 64, 74] : y > 4 && y < 12 && x > 3 && x < 12 ? [255, 214, 120] : [250, 170, 60]);
      }
    return p;
  },
  lantern_top: () => {
    const p = blank();
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) set(p, x, y, (x + y) % 3 ? [70, 74, 86] : [52, 56, 66]);
    return p;
  },
  lantern_item: () => {
    const p = blank();
    for (let y = 4; y < 14; y++) for (let x = 5; x < 11; x++) set(p, x, y, y === 4 || y === 13 || x === 5 || x === 10 ? [60, 64, 74] : [255, 200, 90]);
    for (let y = 1; y < 4; y++) set(p, 8, y, [80, 84, 96]);
    return p;
  },
  bell_body: () => rock([236, 190, 60], 339, [[250, 220, 100], [200, 150, 30]], 0.2),
  bell_item: () => {
    const p = blank();
    for (let y = 3; y < 13; y++) {
      const w = 2 + Math.floor((y - 3) / 2.2);
      for (let x = 8 - w; x < 8 + w; x++) set(p, x, y, x < 8 ? [250, 214, 90] : [216, 160, 40]);
    }
    for (let x = 3; x < 13; x++) set(p, x, 13, [190, 140, 30]);
    set(p, 8, 2, [90, 70, 40]);
    return p;
  },
});

/* ───────────── 네더 · 엔드 · 레드스톤 · 바다 · 일터 ───────────── */

function torchTile(head: RGB, glow: RGB, stick: RGB = [120, 90, 50]) {
  const p = blank();
  for (let y = 6; y < 16; y++) {
    set(p, 7, y, stick);
    set(p, 8, y, shade(stick, 0.8));
  }
  for (let y = 3; y < 6; y++) {
    set(p, 7, y, y === 4 ? glow : head);
    set(p, 8, y, head);
  }
  return p;
}
function dust(level: number) {
  const p = blank();
  const c: RGB = level === 0 ? [90, 10, 6] : [120 + level * 45, 10 + level * 8, 6];
  const r = mulberry32(400 + level);
  for (let i = 0; i < T; i++) {
    for (const o of [7, 8]) {
      if (r() < 0.85) set(p, i, o, shade(c, 0.85 + r() * 0.3));
      if (r() < 0.85) set(p, o, i, shade(c, 0.85 + r() * 0.3));
    }
  }
  for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) set(p, x, y, shade(c, 1.05));
  return p;
}
function railBase(power: boolean | null, curve = false) {
  const p = blank();
  const r = mulberry32(curve ? 321 : 322);
  for (let y = 1; y < T; y += 4) for (let x = 1; x < 15; x++) set(p, x, y, shade([118, 88, 52], 0.85 + r() * 0.2));
  const rail: RGB = power === null ? [170, 170, 176] : [226, 186, 60];
  if (curve) {
    // 남(+y 아래) 과 동(+x 오른쪽)을 잇는 굽은 길
    for (let a = 0; a <= 24; a++) {
      const t = (a / 24) * (Math.PI / 2);
      for (const rr of [3, 4, 12, 13]) set(p, Math.round(15.5 - Math.cos(t) * rr), Math.round(15.5 - Math.sin(t) * rr), rr === 4 || rr === 12 ? rail : [110, 110, 116]);
    }
    return p;
  }
  for (let y = 0; y < T; y++) for (const x of [2, 3, 12, 13]) set(p, x, y, x === 3 || x === 12 ? rail : [110, 110, 116]);
  if (power !== null) for (let y = 0; y < T; y += 3) for (const x of [6, 9]) set(p, x, y, power ? [255, 60, 40] : [100, 20, 14]);
  return p;
}
function prism(seed: number, dark = false) {
  const base: RGB = dark ? [52, 92, 76] : [98, 160, 146];
  const p = rock(base, seed, [shade(base, 0.8), [120, 190, 170], [70, 120, 130]], 0.25);
  return p;
}
function sponge(wet: boolean) {
  const base: RGB = wet ? [168, 160, 60] : [206, 196, 76];
  const p = rock(base, wet ? 341 : 342, [shade(base, 0.78)], 0.1);
  const r = mulberry32(wet ? 343 : 344);
  for (let i = 0; i < 20; i++) {
    const x = Math.floor(r() * 15);
    const y = Math.floor(r() * 15);
    set(p, x, y, shade(base, 0.55));
    set(p, x + 1, y, shade(base, 0.65));
  }
  return p;
}
function pistonTop(sticky: boolean) {
  const p = planks([162, 130, 78], 350);
  frame(p, [110, 84, 50]);
  if (sticky) for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) set(p, x, y, shade([120, 170, 90], 0.85 + ((x * 7 + y * 3) % 5) * 0.05));
  return p;
}
function stoneFace(seed: number) {
  return rock([122, 122, 122], seed, [[100, 100, 100], [140, 140, 140]], 0.15);
}
function eyeTile() {
  const p = blank();
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) set(p, x, y, (x - 7.5) ** 2 + (y - 7.5) ** 2 < 30 ? [36, 112, 84] : [26, 70, 60]);
  for (let y = 5; y < 11; y++) for (let x = 6; x < 10; x++) set(p, x, y, [10, 24, 20]);
  return p;
}

Object.assign(GEN, {
  nether_portal: () => {
    const p = blank();
    const r = mulberry32(360);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) {
        const w = Math.sin((x + y * 0.6) * 0.8 + Math.sin(y * 0.7) * 2) * 0.5 + 0.5;
        set(p, x, y, [110 + w * 90 + r() * 20, 20 + w * 40, 190 + w * 60], 200);
      }
    return p;
  },
  soul_sand: () => {
    const p = rock([84, 64, 50], 361, [[64, 48, 38], [104, 82, 64]], 0.3);
    for (const [x, y] of [[3, 4], [10, 3], [6, 10], [12, 11]] as const) {
      set(p, x, y, [44, 32, 26]);
      set(p, x + 2, y, [44, 32, 26]);
      set(p, x + 1, y + 2, [44, 32, 26]);
    }
    return p;
  },
  nether_quartz_ore: () => {
    const p = GEN.netherrack!();
    const r = mulberry32(362);
    for (let i = 0; i < 7; i++) {
      const x = 2 + Math.floor(r() * 11);
      const y = 2 + Math.floor(r() * 11);
      set(p, x, y, [236, 230, 222]);
      set(p, x + 1, y, [214, 206, 196]);
      set(p, x, y + 1, [250, 246, 240]);
    }
    return p;
  },
  nether_bricks: () => brickWall([46, 22, 26], [22, 10, 12], 4, 8, 363),
  nether_wart_stage0: () => {
    const p = blank();
    for (const [x, y] of [[5, 13], [6, 12], [10, 13], [9, 12], [7, 14]] as const) set(p, x, y, [150, 30, 30]);
    return p;
  },
  nether_wart_stage1: () => {
    const p = blank();
    for (let y = 9; y < 16; y++) for (const x of [4, 7, 11]) set(p, x + (y % 2), y, [140, 28, 26]);
    for (const x of [4, 7, 11]) set(p, x, 8, [180, 50, 40]);
    return p;
  },
  nether_wart_stage2: () => {
    const p = blank();
    const r = mulberry32(364);
    for (let y = 4; y < 16; y++) for (const x of [3, 7, 11]) set(p, x + Math.floor(r() * 2), y, [130, 24, 24]);
    for (const [x, y] of [[2, 3], [4, 4], [7, 2], [8, 4], [11, 3], [13, 5], [5, 7], [10, 7]] as const) {
      set(p, x, y, [190, 50, 44]);
      set(p, x + 1, y, [160, 34, 30]);
    }
    return p;
  },
  end_stone: () => rock([222, 222, 158], 365, [[200, 200, 140], [236, 236, 180], [180, 176, 120]], 0.25),
  end_stone_bricks: () => brickWall([224, 226, 170], [180, 178, 128], 8, 16, 366),
  end_portal_frame_side: () => {
    const p = rock([60, 92, 74], 367, [[44, 72, 58]], 0.2);
    for (let y = 0; y < 4; y++) for (let x = 0; x < T; x++) set(p, x, y, [0, 0, 0], 0);
    for (let y = 9; y < T; y++) for (let x = 0; x < T; x++) set(p, x, y, shade([222, 222, 158], 0.9 + ((x * 3 + y) % 4) * 0.04));
    return p;
  },
  end_portal_frame_top: () => {
    const p = rock([60, 92, 74], 368, [[44, 72, 58], [90, 130, 104]], 0.2);
    for (let y = 4; y < 12; y++) for (let x = 4; x < 12; x++) set(p, x, y, [24, 40, 34]);
    return p;
  },
  end_portal_frame_eye: eyeTile,
  end_portal_frame_eye_side: () => rock([32, 90, 70], 369, [[20, 60, 50]], 0.3),
  end_portal: () => {
    const p = blank();
    const r = mulberry32(370);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) set(p, x, y, [8 + r() * 10, 14 + r() * 14, 22 + r() * 16]);
    for (let i = 0; i < 14; i++) set(p, Math.floor(r() * T), Math.floor(r() * T), r() < 0.5 ? [120, 220, 200] : [200, 240, 255]);
    return p;
  },
  dragon_egg: () => rock([22, 10, 30], 371, [[60, 20, 80], [40, 10, 56]], 0.25),
  purpur_block: () => {
    const p = rock([168, 122, 168], 372, [[150, 104, 150], [186, 142, 186]], 0.2);
    frame(p, [130, 92, 130]);
    for (let i = 0; i < T; i++) set(p, i, 7, [140, 98, 140]);
    return p;
  },
  redstone_dust_0: () => dust(0),
  redstone_dust_1: () => dust(1),
  redstone_dust_2: () => dust(2),
  redstone_dust_3: () => dust(3),
  redstone_torch: () => torchTile([200, 20, 10], [255, 90, 60]),
  redstone_torch_off: () => torchTile([80, 14, 10], [100, 20, 14]),
  redstone_torch_tip: () => rock([230, 40, 20], 373, [[255, 120, 90]], 0.3),
  redstone_torch_off_tip: () => rock([90, 20, 14], 374, [[70, 14, 10]], 0.3),
  lever_handle: () => rock([120, 90, 50], 375, [[96, 70, 40]], 0.3),
  repeater: () => {
    const p = island("smooth_stone");
    for (let y = 2; y < 14; y++) set(p, 8, y, [120, 14, 10]);
    for (let i = 0; i < 4; i++) {
      set(p, 8 - i, 2 + i, [120, 14, 10]);
      set(p, 8 + i, 2 + i, [120, 14, 10]);
    }
    return p;
  },
  repeater_on: () => {
    const p = island("smooth_stone");
    for (let y = 2; y < 14; y++) set(p, 8, y, [250, 50, 30]);
    for (let i = 0; i < 4; i++) {
      set(p, 8 - i, 2 + i, [250, 50, 30]);
      set(p, 8 + i, 2 + i, [250, 50, 30]);
    }
    return p;
  },
  piston_side: () => {
    const p = stoneFace(376);
    for (let y = 0; y < 4; y++) for (let x = 0; x < T; x++) set(p, x, y, shade([162, 130, 78], 0.9 + ((x * 5 + y) % 3) * 0.05));
    for (let y = 4; y < T; y++) for (const x of [7, 8]) set(p, x, y, [110, 110, 110]);
    return p;
  },
  piston_top: () => pistonTop(false),
  piston_top_sticky: () => pistonTop(true),
  piston_inner: () => {
    const p = stoneFace(377);
    for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) set(p, x, y, [162, 130, 78]);
    return p;
  },
  piston_bottom: () => {
    const p = stoneFace(378);
    frame(p, [90, 90, 90]);
    return p;
  },
  redstone_lamp: () => {
    const p = rock([108, 64, 38], 379, [[84, 48, 28], [130, 80, 50]], 0.3);
    frame(p, [70, 40, 24]);
    return p;
  },
  iron_door_top: () => {
    const p = rock([206, 206, 206], 380, [[180, 180, 180]], 0.1);
    frame(p, [150, 150, 150]);
    for (const x0 of [3, 9]) for (let y = 3; y < 9; y++) for (let x = x0; x < x0 + 4; x++) set(p, x, y, [0, 0, 0], 0);
    return p;
  },
  iron_door_bottom: () => {
    const p = rock([206, 206, 206], 381, [[180, 180, 180]], 0.1);
    frame(p, [150, 150, 150]);
    for (let y = 3; y < 13; y += 3) for (let x = 3; x < 13; x++) set(p, x, y, [170, 170, 170]);
    return p;
  },
  iron_trapdoor: () => {
    const p = rock([206, 206, 206], 382, [[180, 180, 180]], 0.1);
    frame(p, [150, 150, 150]);
    return p;
  },
  iron_door_item: () => {
    const p = blank();
    for (let y = 1; y < 15; y++) for (let x = 4; x < 12; x++) set(p, x, y, x === 4 || x === 11 || y === 1 || y === 14 ? [150, 150, 150] : [210, 210, 210]);
    for (let y = 3; y < 6; y++) for (let x = 6; x < 10; x++) set(p, x, y, [90, 90, 90]);
    return p;
  },
  powered_rail: () => railBase(false),
  powered_rail_on: () => railBase(true),
  rail_corner: () => railBase(null, true),
  prismarine: () => prism(383),
  prismarine_bricks: () => {
    const p = brickWall([100, 170, 150], [60, 110, 100], 4, 8, 384, false);
    return p;
  },
  dark_prismarine: () => {
    const p = prism(385, true);
    frame(p, [36, 66, 54]);
    for (let i = 0; i < T; i++) set(p, i, 7, [36, 66, 54]);
    return p;
  },
  sea_lantern: () => {
    const p = blank();
    const r = mulberry32(386);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) set(p, x, y, shade([210, 230, 222], 0.9 + r() * 0.15));
    frame(p, [150, 190, 176]);
    for (let i = 3; i < 13; i++) {
      set(p, i, i, [250, 255, 250]);
      set(p, 15 - i, i, [250, 255, 250]);
    }
    return p;
  },
  sponge: () => sponge(false),
  wet_sponge: () => sponge(true),
  composter_side: () => {
    const p = planks([140, 100, 56], 387);
    frame(p, [96, 66, 36]);
    return p;
  },
  composter_top: () => {
    const p = planks([140, 100, 56], 388);
    for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) set(p, x, y, shade([90, 70, 40], 0.8 + ((x * 3 + y * 7) % 5) * 0.06));
    return p;
  },
  composter_bottom: () => planks([140, 100, 56], 389),
  lectern_side: () => tableTop([162, 130, 78], 390),
  lectern_top: () => {
    const p = tableTop([162, 130, 78], 391);
    for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) set(p, x, y, x === 8 ? [110, 80, 50] : [240, 232, 210]);
    return p;
  },
  lectern_front: () => {
    const p = planks([150, 118, 70], 392);
    for (let y = 0; y < T; y++) for (const x of [0, 15]) set(p, x, y, [100, 76, 44]);
    return p;
  },
  blast_furnace_side: () => {
    const p = rock([100, 100, 104], 393, [[80, 80, 84]], 0.2);
    frame(p, [70, 70, 74]);
    return p;
  },
  blast_furnace_top: () => polished([110, 110, 114], 394),
  blast_furnace_front: () => {
    const p = rock([100, 100, 104], 395, [[80, 80, 84]], 0.2);
    for (let y = 8; y < 14; y++) for (let x = 3; x < 13; x++) set(p, x, y, x % 3 === 0 ? [90, 90, 96] : [30, 30, 34]);
    frame(p, [70, 70, 74]);
    return p;
  },
  smoker_side: () => {
    const p = planks([110, 84, 56], 396);
    for (let y = 10; y < T; y++) for (let x = 0; x < T; x++) set(p, x, y, shade([80, 80, 80], 0.9 + ((x + y) % 3) * 0.05));
    return p;
  },
  smoker_top: () => polished([96, 92, 90], 397),
  smoker_front: () => {
    const p = GEN.smoker_side!();
    for (let y = 4; y < 11; y++) for (let x = 3; x < 13; x++) set(p, x, y, [36, 30, 28]);
    return p;
  },
  grindstone_side: () => rock([150, 150, 150], 398, [[130, 130, 130], [170, 170, 170]], 0.2),
  grindstone_round: () => {
    const p = rock([150, 150, 150], 399, [[130, 130, 130]], 0.2);
    for (let a = 0; a < 40; a++) set(p, Math.round(7.5 + Math.cos((a / 40) * Math.PI * 2) * 6), Math.round(7.5 + Math.sin((a / 40) * Math.PI * 2) * 6), [110, 110, 110]);
    return p;
  },
  grindstone_leg: () => planks([110, 80, 46], 400),
  brewing_stand: () => {
    const p = blank();
    for (let y = 2; y < T; y++) set(p, 7, y, [200, 170, 70]);
    for (let y = 2; y < T; y++) set(p, 8, y, [160, 130, 50]);
    return p;
  },
  brewing_stand_base: () => rock([110, 110, 110], 401, [[90, 90, 90]], 0.2),
  loom_side: () => planks([200, 160, 110], 402),
  loom_top: () => {
    const p = planks([200, 160, 110], 403);
    for (let x = 2; x < 14; x++) set(p, x, 7, [230, 230, 230]);
    return p;
  },
  loom_front: () => {
    const p = planks([200, 160, 110], 404);
    for (let y = 2; y < 12; y++) for (let x = 3; x < 13; x++) set(p, x, y, (x + y) % 2 ? [230, 230, 226] : [180, 60, 50]);
    return p;
  },
  stonecutter_side: () => {
    const p = rock([120, 120, 120], 405, [[100, 100, 100]], 0.15);
    for (let y = 0; y < 7; y++) for (let x = 0; x < T; x++) set(p, x, y, [0, 0, 0], 0);
    for (let x = 0; x < T; x++) set(p, x, 7, [150, 110, 60]);
    return p;
  },
  stonecutter_top: () => {
    const p = polished([130, 130, 130], 406);
    for (let x = 1; x < 15; x++) set(p, x, 7, [60, 60, 60]);
    return p;
  },
  stonecutter_bottom: () => polished([110, 110, 110], 407),
  stonecutter_saw: () => {
    const p = blank();
    for (let y = 9; y < 16; y++) for (let x = 1; x < 15; x++) set(p, x, y, (x + y) % 2 ? [200, 200, 204] : [160, 160, 166]);
    return p;
  },
  cauldron_side: () => {
    const p = rock([60, 60, 64], 408, [[44, 44, 48], [76, 76, 80]], 0.2);
    for (let y = 12; y < T; y++) for (let x = 4; x < 12; x++) set(p, x, y, [0, 0, 0], 0);
    return p;
  },
  cauldron_top: () => {
    const p = rock([60, 60, 64], 409, [[44, 44, 48]], 0.2);
    for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) set(p, x, y, [0, 0, 0], 0);
    return p;
  },
  cauldron_bottom: () => rock([50, 50, 54], 410, [[40, 40, 44]], 0.2),
  cauldron_inner: () => rock([40, 40, 44], 411, [[30, 30, 34]], 0.2),
  quartz_block_side: () => rock([236, 230, 222], 412, [[226, 220, 212], [246, 242, 236]], 0.2),
  quartz_block_top: () => polished([236, 230, 222], 413),
  stonebrick_infested: () => island("stonebrick"),
});

const WOOL_WHITE = () => gray(island("wool_white"), 1.05);
for (const [c, , hex] of COLORS) {
  const col = rgb(hex);
  if (c !== "white") GEN[`${c}_wool`] = () => recolor(WOOL_WHITE(), [col[0] / 235, col[1] / 235, col[2] / 235]);
  GEN[`${c}_stained_glass`] = () => {
    const p = blank();
    const r = mulberry32(hashString(c));
    frame(p, shade(col, 0.82));
    for (let i = 3; i < 9; i++) set(p, i, 12 - i, shade(col, 1.25), 255);
    for (let i = 9; i < 13; i++) set(p, i, 20 - i, shade(col, 1.25), 255);
    for (let k = 0; k < 4; k++) set(p, 2 + Math.floor(r() * 12), 2 + Math.floor(r() * 12), col);
    return p;
  };
}

/* ───────────── 다듬은 기본 텍스처 ─────────────
   점 하나하나 무작위인 노이즈 대신 덩어리 노이즈 · 돌 모양(보로노이) · 광맥을 써서
   멀리서도 블록끼리 잘 구분되게 한다. (16칸 안에서 이어지게 감싼다) */

/** 이어지는 값 노이즈: 셀 크기 8 · 4 · 2 를 섞는다 → 0..1 */
function cloud(seed: number, weights: [number, number, number] = [0.5, 0.33, 0.17]) {
  const r = mulberry32(seed);
  const grids = [8, 4, 2].map((cell) => {
    const n = T / cell;
    return { cell, n, v: Array.from({ length: n * n }, () => r()) };
  });
  const sm = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    let out = 0;
    grids.forEach((g, i) => {
      const gx = x / g.cell;
      const gy = y / g.cell;
      const x0 = Math.floor(gx);
      const y0 = Math.floor(gy);
      const tx = sm(gx - x0);
      const ty = sm(gy - y0);
      const at = (a: number, b: number) => g.v[(((b % g.n) + g.n) % g.n) * g.n + (((a % g.n) + g.n) % g.n)]!;
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
      const bot = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
      out += (top + (bot - top) * ty) * weights[i]!;
    });
    return out;
  };
}

/** 이어지는 보로노이: 칸마다 가까운 점 번호와 경계까지 거리 */
function cells(seed: number, count: number) {
  const r = mulberry32(seed);
  const pts = Array.from({ length: count }, () => [r() * T, r() * T, r()] as const);
  return (x: number, y: number) => {
    let best = 1e9;
    let second = 1e9;
    let id = 0;
    pts.forEach(([px, py], i) => {
      const dx = Math.min(Math.abs(x + 0.5 - px), T - Math.abs(x + 0.5 - px));
      const dy = Math.min(Math.abs(y + 0.5 - py), T - Math.abs(y + 0.5 - py));
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < best) {
        second = best;
        best = d;
        id = i;
      } else if (d < second) second = d;
    });
    return { id, tone: pts[id]![2], edge: second - best };
  };
}

/** 덩어리 노이즈로 칠한 바탕 */
function cloudy(base: RGB, seed: number, amount: number, grain = 0.04) {
  const p = blank();
  const n = cloud(seed);
  const r = mulberry32(seed ^ 0x9e37);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) set(p, x, y, shade(base, 1 + (n(x, y) - 0.5) * amount * 2 + (r() - 0.5) * grain * 2));
  return p;
}

/** 돌멩이 모양 (조약돌 · 자갈): 테두리는 어둡고 위왼쪽은 밝게 */
function stones(base: RGB, mortar: RGB, seed: number, count: number, toneVar: number, tints: RGB[] = [], gap = 0.6) {
  const p = blank();
  const v = cells(seed, count);
  const r = mulberry32(seed ^ 0x51ed);
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      const c = v(x, y);
      if (c.edge < gap) {
        set(p, x, y, shade(mortar, 0.9 + r() * 0.2));
        continue;
      }
      const up = v(x, y - 1);
      const left = v(x - 1, y);
      const down = v(x, y + 1);
      const right = v(x + 1, y);
      let f = 1 + (c.tone - 0.5) * toneVar * 2 + (r() - 0.5) * 0.08;
      if (up.id !== c.id || left.id !== c.id) f += 0.14;
      else if (down.id !== c.id || right.id !== c.id) f -= 0.12;
      const col = tints.length ? tints[c.id % tints.length]! : base;
      set(p, x, y, shade(col, f));
    }
  return p;
}

/** 광맥: 꼬불꼬불 이어진 2~3 톤 덩어리 */
function veins(base: Pixels, light: RGB, mid: RGB, dark: RGB, seed: number, count = 5) {
  const p = copy(base);
  const r = mulberry32(seed);
  const on = new Set<number>();
  for (let v = 0; v < count; v++) {
    // 2×2 덩어리에 이웃 몇 칸을 붙인 작은 광석 덩어리
    const cx = 1 + Math.floor(r() * 13);
    const cy = 1 + Math.floor(r() * 13);
    const shape = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [2, 1], [0, -1], [1, 2], [-1, 1], [2, 0]];
    const n = 4 + Math.floor(r() * 4);
    for (let k = 0; k < shape.length && k < n + 2; k++) {
      if (k >= 4 && r() < 0.45) continue;
      const x = cx + shape[k]![0]!;
      const y = cy + shape[k]![1]!;
      if (x >= 0 && y >= 0 && x < T && y < T) on.add(y * T + x);
    }
  }
  const has = (x: number, y: number) => on.has(y * T + x);
  for (const k of on) {
    const x = k % T;
    const y = Math.floor(k / T);
    const lit = !has(x, y - 1) || !has(x - 1, y);
    const shadow = !has(x, y + 1) || !has(x + 1, y);
    set(p, x, y, lit && !shadow ? light : shadow && !lit ? dark : mid);
    // 광맥 아래 · 오른쪽 바위에 그림자
    if (!has(x + 1, y + 1)) {
      const i = ((y + 1) * T + x + 1) * 4;
      if (x + 1 < T && y + 1 < T && !on.has((y + 1) * T + x + 1)) set(p, x + 1, y + 1, [p[i]! * 0.72, p[i + 1]! * 0.72, p[i + 2]! * 0.72]);
    }
  }
  return p;
}

const STONE_RGB: RGB = [125, 125, 125];
function stoneTile(base: RGB, seed: number) {
  const p = cloudy(base, seed, 0.11, 0.05);
  const r = mulberry32(seed + 1);
  // 짧은 금 · 얼룩
  for (let k = 0; k < 6; k++) {
    let x = Math.floor(r() * T);
    const y = Math.floor(r() * T);
    const len = 2 + Math.floor(r() * 4);
    for (let i = 0; i < len; i++, x++) set(p, x % T, y, shade(base, 0.8));
    set(p, x % T, (y + 1) % T, shade(base, 1.1));
  }
  return p;
}
function dirtTile(seed: number) {
  const base: RGB = [134, 96, 67];
  const p = cloudy(base, seed, 0.12, 0.06);
  const v = cells(seed + 7, 22);
  const r = mulberry32(seed + 3);
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      const c = v(x, y);
      if (c.edge < 0.7 && r() < 0.6) set(p, x, y, shade(base, 0.74));
      else if (c.tone > 0.9 && r() < 0.5) set(p, x, y, [168, 128, 92]);
    }
  return p;
}
const GRASS_RGB: RGB = [93, 155, 52];

Object.assign(GEN, {
  stone: () => stoneTile(STONE_RGB, 901),
  smooth_stone: () => {
    const p = cloudy([160, 160, 160], 902, 0.05, 0.03);
    frame(p, [118, 118, 118]);
    return p;
  },
  cobblestone: () => stones([128, 128, 128], [84, 84, 84], 903, 8, 0.16),
  mossy_cobblestone: () => {
    const p = stones([128, 128, 128], [84, 84, 84], 903, 8, 0.16);
    const n = cloud(904);
    const r = mulberry32(905);
    for (let y = 0; y < T; y++)
      for (let x = 0; x < T; x++) if (n(x, y) + (y < 5 ? 0.1 : 0) > 0.6) set(p, x, y, shade([82, 118, 52], 0.8 + r() * 0.35));
    return p;
  },
  cobbled_deepslate: () => stones([78, 78, 84], [46, 46, 52], 906, 10, 0.14),
  gravel: () => stones([132, 124, 120], [94, 86, 84], 907, 20, 0.22, [[132, 124, 120], [150, 146, 142], [116, 104, 98], [140, 130, 126]], 0.45),
  dirt: () => dirtTile(908),
  sand: () => {
    const p = cloudy([219, 207, 163], 909, 0.05, 0.05);
    speckle(p, [196, 180, 134], mulberry32(910), 0.06);
    return p;
  },
  grass_block_top: () => {
    // 회색으로 그리고 생물 군계 색이 입혀진다
    const p = cloudy([176, 176, 176], 913, 0.1, 0.12);
    const r = mulberry32(914);
    for (let k = 0; k < 40; k++) {
      const x = Math.floor(r() * T);
      const y = Math.floor(r() * T);
      set(p, x, y, shade([176, 176, 176], r() < 0.5 ? 0.78 : 1.16));
      set(p, x, (y + 1) % T, shade([176, 176, 176], 0.86));
    }
    return p;
  },
  grass_block_side: () => {
    const p = dirtTile(908);
    const r = mulberry32(915);
    for (let x = 0; x < T; x++) {
      const depth = 3 + (r() < 0.35 ? 1 : 0) + (r() < 0.15 ? 2 : 0);
      for (let y = 0; y < depth; y++) set(p, x, y, shade(GRASS_RGB, (y === depth - 1 ? 0.78 : 0.92) + r() * 0.2));
    }
    return p;
  },
  coal_ore: () => veins(GEN.stone!(), [70, 70, 70], [44, 44, 44], [22, 22, 22], 921),
  iron_ore: () => veins(GEN.stone!(), [236, 206, 186], [216, 172, 142], [156, 112, 86], 922),
  copper_ore: () => veins(GEN.stone!(), [236, 150, 110], [196, 106, 70], [92, 156, 116], 923),
  gold_ore: () => veins(GEN.stone!(), [255, 248, 120], [250, 210, 40], [190, 130, 20], 924),
  redstone_ore: () => veins(GEN.stone!(), [255, 90, 80], [230, 20, 14], [140, 8, 4], 925),
  lapis_ore: () => veins(GEN.stone!(), [90, 140, 240], [36, 84, 210], [20, 44, 130], 926),
  diamond_ore: () => veins(GEN.stone!(), [200, 255, 252], [96, 236, 224], [30, 160, 150], 927),
  emerald_ore: () => veins(GEN.stone!(), [150, 255, 170], [40, 210, 90], [14, 120, 50], 928),
  deepslate_coal_ore: () => veins(GEN.deepslate!(), [56, 56, 56], [34, 34, 34], [16, 16, 16], 931),
  deepslate_iron_ore: () => veins(GEN.deepslate!(), [236, 206, 186], [216, 172, 142], [156, 112, 86], 932),
  deepslate_copper_ore: () => veins(GEN.deepslate!(), [236, 150, 110], [196, 106, 70], [92, 156, 116], 933),
  deepslate_gold_ore: () => veins(GEN.deepslate!(), [255, 248, 120], [250, 210, 40], [190, 130, 20], 934),
  deepslate_redstone_ore: () => veins(GEN.deepslate!(), [255, 90, 80], [230, 20, 14], [140, 8, 4], 935),
  deepslate_lapis_ore: () => veins(GEN.deepslate!(), [90, 140, 240], [36, 84, 210], [20, 44, 130], 936),
  deepslate_diamond_ore: () => veins(GEN.deepslate!(), [200, 255, 252], [96, 236, 224], [30, 160, 150], 937),
  deepslate_emerald_ore: () => veins(GEN.deepslate!(), [150, 255, 170], [40, 210, 90], [14, 120, 50], 938),
  andesite: () => {
    const p = cloudy([136, 136, 138], 941, 0.1, 0.06);
    speckle(p, [112, 112, 114], mulberry32(942), 0.12);
    speckle(p, [160, 160, 162], mulberry32(943), 0.08);
    return p;
  },
  white_wool: () => woolTile([234, 236, 237], 950),
});

/** 양털: 실이 엮인 듯한 사선 무늬 */
function woolTile(base: RGB, seed: number) {
  const n = cloud(seed, [0.2, 0.4, 0.4]);
  const r = mulberry32(seed + 1);
  const p = blank();
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      const weave = (x + y * 2) % 4 === 0 ? -0.07 : (x - y + 16) % 4 === 0 ? 0.04 : 0;
      set(p, x, y, shade(base, 1 + (n(x, y) - 0.5) * 0.14 + weave + (r() - 0.5) * 0.04));
    }
  return p;
}
for (const [c, , hex] of COLORS) {
  const col = rgb(hex);
  GEN[`${c}_wool`] = () => woolTile(col, hashString(c));
}

const cache = new Map<string, Pixels>();

export function tilePixels(name: string): Pixels {
  const hit = cache.get(name);
  if (hit) return hit;
  const gen = GEN[name];
  let p: Pixels;
  if (gen) p = gen();
  else {
    p = blank();
    const r = mulberry32(hashString(name));
    noisy(p, [200, 0, 200], r, 0.1);
  }
  cache.set(name, p);
  return p;
}

export function hasTile(name: string) {
  return name in GEN;
}

/* ───────────── 아이템 스프라이트 ───────────── */

type Pal = Record<string, RGB | null>;

const MAT_PAL: Record<string, [RGB, RGB, RGB]> = {
  wooden: [[196, 160, 100], [150, 116, 66], [96, 72, 40]],
  stone: [[170, 170, 170], [128, 128, 128], [80, 80, 80]],
  iron: [[255, 255, 255], [216, 216, 216], [140, 140, 140]],
  golden: [[255, 255, 160], [248, 210, 60], [190, 130, 20]],
  diamond: [[200, 255, 250], [80, 226, 216], [24, 140, 130]],
  leather: [[196, 120, 80], [160, 92, 56], [110, 60, 36]],
};
const HANDLE: [RGB, RGB] = [[150, 110, 60], [92, 64, 34]];
const OUT: RGB = [30, 22, 18];

const TOOL: Record<string, string[]> = {
  pickaxe: [
    "................",
    "...1111111......",
    "..1aaabbbb1.....",
    "...111111bc1....",
    "........1hbc1...",
    ".......1hh1bc1..",
    "......1hh1.1bc1.",
    ".....1hh1...1c1.",
    "....1hh1.....11.",
    "...1hh1.........",
    "..1hh1..........",
    ".1hh1...........",
    "1hh1............",
    "1d1.............",
    ".1..............",
    "................",
  ],
  axe: [
    "................",
    "......111.......",
    ".....1aab1......",
    "....1aabbb1.....",
    "....1abbbc1.....",
    "....1bbcc1h1....",
    ".....111.1h1....",
    "........1hh1....",
    ".......1hh1.....",
    "......1hh1......",
    ".....1hh1.......",
    "....1hh1........",
    "...1hh1.........",
    "..1hh1..........",
    "..1d1...........",
    "...1............",
  ],
  shovel: [
    "................",
    "..........111...",
    ".........1aab1..",
    "........1aabbc1.",
    "........1abbcc1.",
    ".........1bcc1..",
    "........1h111...",
    ".......1hh1.....",
    "......1hh1......",
    ".....1hh1.......",
    "....1hh1........",
    "...1hh1.........",
    "..1hh1..........",
    ".1hh1...........",
    ".1d1............",
    "..1.............",
  ],
  hoe: [
    "................",
    "....111111......",
    "...1aaabbb1.....",
    "....11111hb1....",
    "........1hh1....",
    ".......1hh1.....",
    "......1hh1......",
    ".....1hh1.......",
    "....1hh1........",
    "...1hh1.........",
    "..1hh1..........",
    ".1hh1...........",
    ".1d1............",
    "..1.............",
    "................",
    "................",
  ],
  sword: [
    "...........111..",
    "..........1aa1..",
    ".........1aab1..",
    "........1aab1...",
    ".......1aab1....",
    "......1aab1.....",
    ".....1aab1......",
    "..11.1ab1.......",
    "..1c1bb1........",
    "...1cc1.........",
    "...1hc1c1.......",
    "..1hh1.11.......",
    ".1hh1...........",
    "1dd1............",
    "111.............",
    "................",
  ],
};

const ARMOR_T: Record<string, string[]> = {
  helmet: [
    "................",
    "................",
    "................",
    "....11111111....",
    "...1aaaaabbb1...",
    "...1abbbbbbc1...",
    "...1bc1111cc1...",
    "...1c1....1c1...",
    "...111....111...",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
  ],
  chestplate: [
    "................",
    "..111......111..",
    ".1ab1111111bc1..",
    ".1abbaaaabbbc1..",
    ".1abbbbbbbbbc1..",
    "..11abbbbbbc11..",
    "...1abbbbbbc1...",
    "...1abbbbbbc1...",
    "...1abbbbbbc1...",
    "...1abbbbbbc1...",
    "...1bbbbbbcc1...",
    "...1111111111...",
    "................",
    "................",
    "................",
    "................",
  ],
  leggings: [
    "................",
    "...1111111111...",
    "...1aaabbbbcc1..",
    "...1abbbbbbcc1..",
    "...1abbc11bcc1..",
    "...1abc1..1bc1..",
    "...1abc1..1bc1..",
    "...1abc1..1bc1..",
    "...1abc1..1bc1..",
    "...1abc1..1bc1..",
    "...1bcc1..1cc1..",
    "...1111...1111..",
    "................",
    "................",
    "................",
    "................",
  ],
  boots: [
    "................",
    "................",
    "................",
    "................",
    "................",
    "...1111..1111...",
    "...1ab1..1ab1...",
    "...1ab1..1bc1...",
    "...1ab1..1bc1...",
    "..1abb1..1bcc1..",
    ".1abbb1..1bccc1.",
    ".1111111111111..",
    "................",
    "................",
    "................",
    "................",
  ],
};

const SPR: Record<string, { rows: string[]; pal: Pal }> = {};

function def(key: string, rows: string[], pal: Pal) {
  SPR[key] = { rows, pal };
}

const INGOT = [
  "................",
  "................",
  "................",
  "................",
  "......11111111..",
  ".....1aaaaaab1..",
  "....1aaaaaabc1..",
  "...1bbbbbbbcc1..",
  "..1abbbbbbbc1...",
  "..1bbbbbbbcc1...",
  "..1ccccccc11....",
  "..111111111.....",
  "................",
  "................",
  "................",
  "................",
];
const GEM = [
  "................",
  "................",
  "....11111111....",
  "...1aaabbbbb1...",
  "..1aaaabbbbcc1..",
  ".1bbbbbbbbccc11.",
  ".1abbbbbbbccc1..",
  "..1abbbbbbcc1...",
  "...1abbbbcc1....",
  "....1abbcc1.....",
  ".....1bcc1......",
  "......1c1.......",
  ".......1........",
  "................",
  "................",
  "................",
];
const EMERALD = [
  "................",
  ".......11.......",
  "......1aa1......",
  ".....1aabb1.....",
  "....1aabbbc1....",
  "....1abbbbc1....",
  "...1abbbbbcc1...",
  "...1abbbbbcc1...",
  "...1abbbbbcc1...",
  "....1abbbcc1....",
  "....1bbbbcc1....",
  ".....1bbcc1.....",
  "......1cc1......",
  ".......11.......",
  "................",
  "................",
];
const LUMP = [
  "................",
  "................",
  "................",
  ".....111111.....",
  "....1aaabbb1....",
  "...1aabbbbbc1...",
  "..1abbbcbbbbc1..",
  "..1abbbbbbbcc1..",
  "..1bbbcbbbbbc1..",
  "..1abbbbbbcbc1..",
  "...1bbbbbbccc1..",
  "....1cccccc11...",
  ".....111111.....",
  "................",
  "................",
  "................",
];
const DUST = [
  "................",
  "................",
  "................",
  "................",
  ".......a........",
  "....a..bb.a.....",
  "...bbabbbab.....",
  "..abbbbbbbbba...",
  ".abbbbcbbbbbbb..",
  ".bbbbbbbbcbbbba.",
  "..bbcbbbbbbbb...",
  "...bbbbbcbbb....",
  ".....bbbbb......",
  "................",
  "................",
  "................",
];
const NUGGET = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "......1111......",
  ".....1aabb1.....",
  "....1abbbbc1....",
  "....1bbbbcc1....",
  ".....1bccc1.....",
  "......1111......",
  "................",
  "................",
  "................",
  "................",
  "................",
];
const CHOP = [
  "................",
  "................",
  ".......1111.....",
  ".....11aaab1....",
  "....1aaabbbb1...",
  "...1aabbbbbbc1..",
  "..1abbbbbbbbc1..",
  "..1abbbbcbbbc1..",
  "..1bbbbbbbbcc1..",
  "..1dbbbbbbccc1..",
  "..1ddbbbbccc1...",
  "...1dddccc11....",
  "....1111111.....",
  "................",
  "................",
  "................",
];
const DRUMSTICK = [
  "................",
  "................",
  "......1111......",
  ".....1aaab1.....",
  "....1aabbbb1....",
  "....1abbbbbc1...",
  "....1bbbbbbc1...",
  ".....1bbbbcc1...",
  "......1bbcc1....",
  ".......1dd1.....",
  "......1dd1......",
  ".....1dd1.......",
  "....1dd11.......",
  "...1dd1d1.......",
  "....11.1........",
  "................",
];
const STICK = [
  "................",
  "................",
  "............11..",
  "...........1a1..",
  "..........1ab1..",
  ".........1ab1...",
  "........1ab1....",
  ".......1ab1.....",
  "......1ab1......",
  ".....1ab1.......",
  "....1ab1........",
  "...1ab1.........",
  "..1bb1..........",
  "..111...........",
  "................",
  "................",
];
const BONE = [
  "................",
  "............11..",
  "...........1aa1.",
  "..........1aab1.",
  "...........1b1..",
  "..........1a1...",
  ".........1a1....",
  "........1a1.....",
  ".......1a1......",
  "......1a1.......",
  ".....1a1........",
  "..1.1b1.........",
  ".1ab1b1.........",
  ".1abb1..........",
  "..111...........",
  "................",
];
const APPLE = [
  "................",
  ".........1......",
  "........1d1.....",
  "........1d11....",
  "....1111d1ee1...",
  "...1aabb1beee1..",
  "..1aabbbbbb11...",
  "..1abbbbbbbbc1..",
  "..1abbbbbbbbc1..",
  "..1bbbbbbbbbc1..",
  "..1bbbbbbbbcc1..",
  "...1bbbbbbcc1...",
  "...1bbcc1bcc1...",
  "....111.1111....",
  "................",
  "................",
];
const BREAD = [
  "................",
  "................",
  "................",
  "................",
  ".......11111....",
  ".....11aaaab11..",
  "....1aabababbc1.",
  "...1abababbbbc1.",
  "..1abbbbbbbbcc1.",
  ".1abbbbbbbbcc1..",
  ".1bbbbbbbbcc1...",
  ".1cbbbbbccc1....",
  "..1ccccc111.....",
  "...11111........",
  "................",
  "................",
];
const BUCKET = [
  "................",
  "................",
  "................",
  "....11111111....",
  "...1aaaaaaab1...",
  "...1wwwwwwww1...",
  "...1abbbbbbc1...",
  "...1abbbbbbc1...",
  "....1abbbbc1....",
  "....1abbbbc1....",
  "....1abbbbc1....",
  "....1bbbbcc1....",
  ".....111111.....",
  "................",
  "................",
  "................",
];
const BALL = [
  "................",
  "................",
  "................",
  "................",
  "......1111......",
  ".....1aaab1.....",
  "....1aabbbc1....",
  "....1abbbbc1....",
  "....1abbbcc1....",
  "....1bbbccc1....",
  ".....1bccc1.....",
  "......1111......",
  "................",
  "................",
  "................",
  "................",
];
const SHEET = [
  "................",
  "................",
  "....1111111111..",
  "....1aaaaaaab1..",
  "...1aaaaaaab1...",
  "...1abbbbbbb1...",
  "..1aaaaaaab1....",
  "..1abbbbbbb1....",
  "..1aaaaaaab1....",
  "..1abbbbbbb1....",
  ".1aaaaaaab1.....",
  ".1bbbbbbbc1.....",
  ".1111111111.....",
  "................",
  "................",
  "................",
];
const BOOK = [
  "................",
  "................",
  "...11111111111..",
  "..1aaaaaaaaab1..",
  "..1abbbbbbbbb1..",
  "..1abbddddbbb1..",
  "..1abbbbbbbbb1..",
  "..1abbbbbbbbb1..",
  "..1abbbbbbbbb1..",
  "..1abbbbbbbbb1..",
  "..1abbbbbbbbc1..",
  "..1weeeeeeeee1..",
  "..11111111111...",
  "................",
  "................",
  "................",
];
const FEATHER = [
  "................",
  "...........11...",
  "..........1aa1..",
  ".........1aab1..",
  "........1aabb1..",
  ".......1aabb1...",
  "......1aabb1....",
  ".....1aabb1.....",
  "....1aabb1......",
  "....1abb1.......",
  "...1abb1........",
  "...1bb1.........",
  "..1d11..........",
  ".1d1............",
  "..1.............",
  "................",
];
const STRING = [
  "................",
  "................",
  "...........aa...",
  "..........a..a..",
  ".........a...a..",
  "........a...a...",
  ".......a...a....",
  "......a..aa.....",
  ".....a..a.......",
  "....a..a........",
  "...a..a.........",
  "..a.aa..........",
  "..aa............",
  "................",
  "................",
  "................",
];
const BOWL = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "..111111111111..",
  "..1eeeeeeeeee1..",
  "..1abbbbbbbbc1..",
  "...1abbbbbbc1...",
  "....1abbbbc1....",
  ".....111111.....",
  "................",
  "................",
  "................",
  "................",
];
const SEEDS = [
  "................",
  "................",
  "................",
  "................",
  "......a.....a...",
  "....a.b...a.....",
  "...b....a...b...",
  ".....a.....a....",
  "...a...b..b.....",
  ".....b...a...a..",
  "...a...a........",
  ".....b....b.....",
  "................",
  "................",
  "................",
  "................",
];
const WHEAT = [
  "................",
  "..........1.....",
  ".........1a1.1..",
  ".........1ab1a1.",
  "......1..1b1ab1.",
  ".....1a1.1b1b1..",
  ".....1ab1d1b1...",
  "......1bd1dd1...",
  ".......1dd1.....",
  "......1dd1......",
  ".....1dd1.......",
  "....1dd1........",
  "...1dd1.........",
  "..1dd1..........",
  "...11...........",
  "................",
];
const ARROW = [
  "................",
  "..........1111..",
  "..........1aa1..",
  "...........1a1..",
  "..........1b11..",
  ".........1d1....",
  "........1d1.....",
  ".......1d1......",
  "......1d1.......",
  ".....1d1........",
  "..1.1d1.........",
  ".1e1d1..........",
  "..1ee1..........",
  ".1ee1e1.........",
  "..11.1..........",
  "................",
];
const BOW = [
  "................",
  ".....1111.......",
  "....1dd1.a......",
  "...1d11..a......",
  "...1d1....a.....",
  "..1d1.....a.....",
  "..1d1......a....",
  "..1d1......a....",
  "..1d1......a....",
  "..1d1......a....",
  "..1d1.....a.....",
  "...1d1....a.....",
  "...1d11..a......",
  "....1dd1.a......",
  ".....1111.......",
  "................",
];
const SHEARS = [
  "................",
  "................",
  "...........11...",
  "..........1a1...",
  ".........1ab1...",
  "....11..1ab1....",
  "...1aa11ab1.....",
  "....1abbb1......",
  ".....1bb1.......",
  "....1d11d1......",
  "...1d1..1d1.....",
  "..1d1....1d1....",
  "..1d1....1d1....",
  "...11.....11....",
  "................",
  "................",
];

const p3 = (m: [RGB, RGB, RGB]): Pal => ({ "1": OUT, a: m[0], b: m[1], c: m[2] });

function addTools() {
  for (const [mat, m] of Object.entries(MAT_PAL)) {
    if (mat !== "leather")
      for (const [kind, rows] of Object.entries(TOOL)) def(`${mat}_${kind}`, rows, { ...p3(m), h: HANDLE[0], d: HANDLE[1] });
    if (mat === "leather" || mat === "iron" || mat === "golden" || mat === "diamond")
      for (const [slot, rows] of Object.entries(ARMOR_T)) def(`${mat}_${slot}`, rows, p3(m));
  }
}
addTools();

const sameRow = (rows: string[]) => rows;
def("iron_ingot", INGOT, p3(MAT_PAL.iron!));
def("gold_ingot", INGOT, p3(MAT_PAL.golden!));
def("copper_ingot", INGOT, p3([[240, 160, 120], [200, 110, 76], [140, 70, 46]]));
def("brick", INGOT, p3([[200, 110, 80], [160, 80, 56], [110, 50, 36]]));
def("diamond", GEM, p3(MAT_PAL.diamond!));
def("lapis_lazuli", GEM, p3([[90, 140, 240], [40, 80, 200], [20, 40, 120]]));
def("emerald", EMERALD, p3([[160, 255, 170], [40, 210, 90], [10, 130, 50]]));
def("coal", LUMP, p3([[80, 80, 80], [40, 40, 40], [20, 20, 20]]));
def("charcoal", LUMP, p3([[100, 86, 70], [60, 50, 40], [30, 24, 20]]));
def("raw_iron", LUMP, p3([[230, 200, 180], [190, 150, 120], [130, 96, 76]]));
def("raw_gold", LUMP, p3([[255, 240, 120], [230, 180, 40], [170, 110, 20]]));
def("raw_copper", LUMP, p3([[240, 150, 110], [200, 110, 70], [130, 70, 44]]));
def("flint", LUMP, p3([[110, 110, 110], [60, 60, 62], [30, 30, 32]]));
def("clay_ball", BALL, p3([[200, 206, 220], [160, 166, 180], [120, 124, 136]]));
def("snowball", BALL, p3([[255, 255, 255], [230, 240, 245], [190, 210, 220]]));
def("redstone", DUST, { a: [255, 80, 60], b: [200, 20, 10], c: [120, 10, 4] });
def("glowstone_dust", DUST, { a: [255, 250, 180], b: [240, 200, 100], c: [170, 120, 50] });
def("gunpowder", DUST, { a: [140, 140, 140], b: [90, 90, 90], c: [50, 50, 50] });
def("bone_meal", DUST, { a: [255, 255, 255], b: [230, 230, 220], c: [190, 190, 180] });
def("iron_nugget", NUGGET, p3(MAT_PAL.iron!));
def("gold_nugget", NUGGET, p3(MAT_PAL.golden!));
const RAW_MEAT = { ...p3([[240, 140, 140], [210, 90, 90], [150, 50, 50]]), d: [250, 240, 230] as RGB };
const COOKED = { ...p3([[200, 120, 70], [150, 80, 40], [100, 50, 24]]), d: [230, 210, 180] as RGB };
def("porkchop", CHOP, { ...p3([[255, 180, 180], [240, 130, 140], [190, 90, 100]]), d: [255, 240, 235] });
def("cooked_porkchop", CHOP, COOKED);
def("beef", CHOP, RAW_MEAT);
def("cooked_beef", CHOP, { ...p3([[150, 90, 50], [110, 60, 30], [70, 36, 18]]), d: [200, 170, 140] });
def("mutton", CHOP, { ...RAW_MEAT, d: [255, 255, 255] });
def("cooked_mutton", CHOP, { ...COOKED, d: [240, 230, 210] });
def("rotten_flesh", CHOP, { ...p3([[170, 120, 80], [120, 110, 50], [80, 70, 30]]), d: [110, 140, 60] });
def("chicken", DRUMSTICK, { ...p3([[255, 220, 210], [240, 190, 180], [200, 150, 140]]), d: [250, 245, 235] });
def("cooked_chicken", DRUMSTICK, { ...p3([[230, 170, 90], [200, 130, 60], [150, 90, 40]]), d: [250, 240, 220] });
def("stick", sameRow(STICK), { "1": OUT, a: HANDLE[0], b: HANDLE[1] });
def("bone", BONE, { "1": [120, 120, 110], a: [250, 250, 240], b: [210, 210, 200] });
def("apple", APPLE, { ...p3([[255, 120, 110], [220, 30, 40], [150, 10, 20]]), d: [100, 70, 40], e: [80, 170, 50] });
def("bread", BREAD, p3([[230, 180, 100], [190, 130, 60], [130, 80, 36]]));
def("bucket", BUCKET, { ...p3(MAT_PAL.iron!), w: [70, 70, 70] });
def("water_bucket", BUCKET, { ...p3(MAT_PAL.iron!), w: [60, 110, 230] });
def("lava_bucket", BUCKET, { ...p3(MAT_PAL.iron!), w: [250, 130, 20] });
def("paper", SHEET, p3([[255, 255, 255], [230, 230, 220], [180, 180, 170]]));
def("leather", SHEET, p3([[200, 120, 80], [160, 90, 56], [110, 60, 36]]));
def("book", BOOK, { ...p3([[150, 70, 40], [120, 50, 30], [80, 30, 20]]), d: [230, 200, 120], w: [240, 240, 230], e: [210, 210, 200] });
def("feather", FEATHER, { "1": [140, 140, 140], a: [255, 255, 255], b: [220, 220, 220], d: [160, 160, 160] });
def("string", STRING, { a: [240, 240, 240] });
def("bowl", BOWL, { ...p3([[170, 130, 80], [130, 96, 56], [90, 64, 36]]), e: [80, 56, 30] });
def("mushroom_stew", BOWL, { ...p3([[170, 130, 80], [130, 96, 56], [90, 64, 36]]), e: [200, 150, 100] });
def("wheat_seeds", SEEDS, { a: [90, 170, 60], b: [60, 120, 40] });
def("wheat", WHEAT, { "1": [110, 80, 20], a: [240, 210, 100], b: [210, 170, 60], d: [190, 160, 60] });
def("arrow", ARROW, { "1": OUT, a: [200, 200, 200], b: [140, 140, 140], d: HANDLE[0], e: [240, 240, 240] });
def("bow", BOW, { "1": OUT, d: HANDLE[0], a: [230, 230, 230] });
def("shears", SHEARS, { "1": OUT, a: [255, 255, 255], b: [200, 200, 200], d: [140, 140, 140] });

const DYE = [
  "................",
  "................",
  "................",
  "......1111......",
  ".....1aaab1.....",
  "....1aabbbc1....",
  "...1aabbbbbc1...",
  "...1abbbbbbc1...",
  "...1abbbbbcc1...",
  "...1bbbbbbcc1...",
  "....1bbbbcc1....",
  ".....1cccc1.....",
  "......1111......",
  "................",
  "................",
  "................",
];
const DIAL = [
  "................",
  "................",
  ".....111111.....",
  "....1aaaaaa1....",
  "...1abbbbbba1...",
  "..1abbbbrbbba1..",
  "..1abbbbrbbba1..",
  "..1abbbrrrbba1..",
  "..1abbbwwwbba1..",
  "..1abbbbwbbba1..",
  "..1abbbbwbbba1..",
  "...1abbbbbba1...",
  "....1aaaaaa1....",
  ".....111111.....",
  "................",
  "................",
];
const FLINT_STEEL = [
  "................",
  "................",
  "...........111..",
  "..........1aa1..",
  ".........1ab1...",
  "........1ab1....",
  ".......1ab1.....",
  "......1ab1......",
  "..111.1b1.......",
  ".1ddd111........",
  "1dddde1.........",
  "1ddeee1.........",
  ".1eee1..........",
  "..111...........",
  "................",
  "................",
];
const SHIELD = [
  "................",
  "..111111111111..",
  "..1aaaaaaaaaa1..",
  "..1abbbbbbbba1..",
  "..1abbbbbbbba1..",
  "..1abbbccbbba1..",
  "..1abbccccbba1..",
  "..1abbbccbbba1..",
  "..1abbbbbbbba1..",
  "..1abbbbbbbba1..",
  "...1abbbbbba1...",
  "...1abbbbbba1...",
  "....1abbbba1....",
  ".....1abba1.....",
  "......1111......",
  "................",
];
const EGG = [
  "................",
  "................",
  "................",
  "......1111......",
  ".....1aaab1.....",
  "....1aaaabb1....",
  "....1aaaabb1....",
  "...1aaaaabbb1...",
  "...1aaaabbbb1...",
  "...1aaabbbbc1...",
  "...1abbbbbcc1...",
  "....1bbbbcc1....",
  ".....1cccc1.....",
  "......1111......",
  "................",
  "................",
];
const PIE = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "......111111....",
  "....11aaaaaa11..",
  "..11aaaabaaaaa1.",
  ".1aaabaaaaabaaa1",
  ".1ddaaaaaaaaadd1",
  ".1dddddddddddd1.",
  "..1eeeeeeeeee1..",
  "...1111111111...",
  "................",
  "................",
  "................",
];
const CAKE = [
  "................",
  "................",
  "................",
  "................",
  ".......11.......",
  ".....11rr11.....",
  "...11aaaaaa11...",
  ".11aaaaaaaaaa11.",
  "1aaaaraaaaraaaa1",
  "1waaaaaaaaaaaaw1",
  "1wwaaaaaaaaaaww1",
  "1dwwwwaaaawwwwd1",
  "1ddddwwwwwwdddd1",
  ".11dddddddddd11.",
  "...1111111111...",
  "................",
];
for (const [c, , hex] of COLORS) {
  const col = rgb(hex);
  def(`${c}_dye`, DYE, p3([shade(col, 1.25), col, shade(col, 0.68)]));
}
def("sugar", DUST, { a: [255, 255, 255], b: [236, 236, 240], c: [200, 200, 210] });
def("compass", DIAL, { "1": OUT, a: [176, 176, 180], b: [70, 70, 76], r: [220, 30, 30], w: [230, 230, 230] });
def("clock", DIAL, { "1": OUT, a: [250, 210, 60], b: [90, 140, 220], r: [40, 40, 40], w: [40, 40, 40] });
def("flint_and_steel", FLINT_STEEL, { "1": OUT, a: [240, 240, 240], b: [170, 170, 170], d: [70, 70, 72], e: [40, 40, 42] });
def("shield", SHIELD, { "1": OUT, a: [190, 190, 196], b: [150, 108, 60], c: [210, 210, 216] });
def("egg", EGG, p3([[255, 250, 236], [232, 214, 180], [196, 170, 130]]));
def("pumpkin_pie", PIE, { "1": OUT, a: [230, 140, 50], b: [200, 100, 30], d: [220, 180, 110], e: [170, 120, 60] });
def("cake", CAKE, { "1": OUT, a: [250, 250, 250], r: [220, 30, 40], w: [240, 220, 200], d: [190, 120, 60] });
def("golden_apple", APPLE, { ...p3([[255, 250, 170], [248, 210, 60], [190, 130, 20]]), d: [100, 70, 40], e: [80, 170, 50] });
def("milk_bucket", BUCKET, { ...p3(MAT_PAL.iron!), w: [250, 250, 250] });

/* 코드로 그리는 아이템 그림 */
function orb(c: RGB, hi: RGB, r = 5.5) {
  const p = blank();
  for (let y = 0; y < T; y++)
    for (let x = 0; x < T; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d > r) continue;
      const lit = Math.hypot(x - 6, y - 6) < r * 0.45;
      set(p, x, y, d > r - 1 ? shade(c, 0.6) : lit ? hi : c);
    }
  return p;
}
function rodSprite(c: RGB, hi: RGB) {
  const p = blank();
  for (let i = 2; i < 14; i++) {
    set(p, i, 15 - i, c);
    set(p, i + 1, 15 - i, hi);
    set(p, i, 14 - i, shade(c, 0.7));
  }
  return p;
}
function shard(c: RGB, seed: number) {
  const p = blank();
  const r = mulberry32(seed);
  for (let y = 3; y < 13; y++) {
    const w = 1 + Math.floor((y < 8 ? y - 3 : 13 - y) * 0.9);
    for (let x = 8 - w; x <= 8 + w; x++) set(p, x + (y > 8 ? 1 : 0), y, shade(c, 0.75 + r() * 0.45));
  }
  return p;
}
const SPRITE_GEN: Record<string, () => Pixels> = {
  quartz: () => shard([236, 230, 222], 501),
  prismarine_shard: () => shard([100, 170, 150], 502),
  prismarine_crystals: () => {
    const p = blank();
    const r = mulberry32(503);
    for (let i = 0; i < 14; i++) {
      const x = 3 + Math.floor(r() * 10);
      const y = 3 + Math.floor(r() * 10);
      set(p, x, y, [200, 240, 220]);
      set(p, x + 1, y, [150, 210, 190]);
      set(p, x, y + 1, [120, 180, 170]);
    }
    return p;
  },
  ender_pearl: () => orb([20, 90, 80], [80, 200, 170]),
  eye_of_ender: () => {
    const p = orb([60, 130, 90], [140, 210, 150]);
    for (let y = 5; y < 11; y++) set(p, 7, y, [10, 20, 16]);
    for (let y = 6; y < 10; y++) set(p, 8, y, [10, 20, 16]);
    return p;
  },
  blaze_rod: () => rodSprite([230, 160, 30], [255, 230, 110]),
  blaze_powder: () => {
    const p = blank();
    const r = mulberry32(504);
    for (let i = 0; i < 40; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 5;
      set(p, Math.round(7.5 + Math.cos(a) * d), Math.round(9 + Math.sin(a) * d * 0.7), r() < 0.5 ? [255, 190, 40] : [230, 120, 20]);
    }
    return p;
  },
  ghast_tear: () => {
    const p = blank();
    for (let y = 3; y < 14; y++) {
      const w = y < 8 ? Math.floor((y - 3) / 2) : Math.max(0, 3 - Math.floor((y - 8) / 2));
      for (let x = 8 - w; x <= 8 + w; x++) set(p, x, y, x < 8 ? [250, 250, 255] : [200, 220, 230]);
    }
    return p;
  },
  nether_brick: () => {
    const p = blank();
    for (let y = 5; y < 11; y++) for (let x = 2; x < 14; x++) set(p, x, y, y === 5 ? [90, 40, 44] : y === 10 ? [30, 12, 16] : [60, 26, 30]);
    return p;
  },
  minecart: () => {
    const p = blank();
    for (let y = 5; y < 12; y++) for (let x = 1; x < 15; x++) set(p, x, y, y === 5 || x === 1 || x === 14 ? [80, 80, 86] : y > 9 ? [120, 120, 126] : [150, 150, 156]);
    for (let y = 6; y < 9; y++) for (let x = 3; x < 13; x++) set(p, x, y, [50, 50, 56]);
    for (const cx of [4, 11]) for (let y = 12; y < 15; y++) for (let x = cx - 1; x <= cx + 1; x++) set(p, x, y, [40, 40, 44]);
    return p;
  },
  crossbow: () => {
    const p = blank();
    for (let i = 3; i < 15; i++) set(p, i, 15 - i, [110, 80, 46]);
    for (let i = 0; i < 9; i++) {
      set(p, 2 + i, 6 - Math.floor(i / 3) + i, [70, 70, 76]);
    }
    for (let i = 2; i < 12; i++) set(p, i, 2 + Math.floor((i - 2) * 0.2), [130, 130, 136]);
    for (let i = 2; i < 12; i++) set(p, 13 - Math.floor((i - 2) * 0.2), i, [130, 130, 136]);
    for (let i = 3; i < 12; i++) set(p, i, i, [230, 230, 230]);
    return p;
  },
  lever: () => {
    const p = blank();
    for (let y = 11; y < 15; y++) for (let x = 4; x < 12; x++) set(p, x, y, [120, 120, 120]);
    for (let i = 0; i < 8; i++) set(p, 6 + Math.floor(i / 2), 10 - i, [120, 90, 50]);
    return p;
  },
  stone_button: () => {
    const p = blank();
    for (let y = 6; y < 10; y++) for (let x = 5; x < 11; x++) set(p, x, y, y === 6 ? [160, 160, 160] : [126, 126, 126]);
    return p;
  },
};

/** 아이템 스프라이트 픽셀 (16×16). 없으면 null */
export function spritePixels(key: string): Pixels | null {
  const g = SPRITE_GEN[key];
  if (g) return g();
  const s = SPR[key];
  if (!s) return null;
  const p = blank();
  s.rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const c = s.pal[ch];
      if (c) set(p, x, y, c);
    }),
  );
  return p;
}
