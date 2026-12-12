import * as THREE from "three";
import type { MobKind } from "@/lib/voxel/worldgen";
import { mulberry32 } from "@/lib/voxel/noise";
import { COLORS } from "@/lib/voxel/blocks";

export type MobSpec = {
  name: string;
  hp: number;
  w: number;
  h: number;
  speed: number;
  hostile: boolean;
  damage: number;
  drops: { item: string; min: number; max: number }[];
  burns?: boolean;
  /** 날아다님 (가스트 · 블레이즈 · 드래곤) */
  fly?: boolean;
  /** 물속에서 헤엄침 (수호자) */
  swim?: boolean;
  /** 불 · 용암에 다치지 않음 */
  fireproof?: boolean;
  /** 때리기 전에는 공격하지 않음 (좀비 피글린 · 엔더맨 · 철 골렘) */
  neutral?: boolean;
  /** 죽을 때 경험치 */
  xp?: number;
  /** 넉백을 거의 받지 않음 */
  heavy?: boolean;
};

/** 마인크래프트 자바 에디션 체력 · 크기 · 드롭 */
export const MOBS: Record<MobKind, MobSpec> = {
  pig: { name: "돼지", hp: 10, w: 0.9, h: 0.9, speed: 1.6, hostile: false, damage: 0, drops: [{ item: "porkchop", min: 1, max: 3 }] },
  cow: {
    name: "소",
    hp: 10,
    w: 0.9,
    h: 1.4,
    speed: 1.5,
    hostile: false,
    damage: 0,
    drops: [
      { item: "beef", min: 1, max: 3 },
      { item: "leather", min: 0, max: 2 },
    ],
  },
  sheep: {
    name: "양",
    hp: 8,
    w: 0.9,
    h: 1.3,
    speed: 1.5,
    hostile: false,
    damage: 0,
    drops: [
      { item: "white_wool", min: 1, max: 1 },
      { item: "mutton", min: 1, max: 2 },
    ],
  },
  chicken: {
    name: "닭",
    hp: 4,
    w: 0.4,
    h: 0.7,
    speed: 1.4,
    hostile: false,
    damage: 0,
    drops: [
      { item: "chicken", min: 1, max: 1 },
      { item: "feather", min: 0, max: 2 },
    ],
  },
  zombie: { name: "좀비", hp: 20, w: 0.6, h: 1.95, speed: 2.3, hostile: true, damage: 3, burns: true, drops: [{ item: "rotten_flesh", min: 0, max: 2 }] },
  skeleton: {
    name: "스켈레톤",
    hp: 20,
    w: 0.6,
    h: 1.99,
    speed: 2.5,
    hostile: true,
    damage: 3,
    burns: true,
    drops: [
      { item: "bone", min: 0, max: 2 },
      { item: "arrow", min: 0, max: 2 },
    ],
  },
  creeper: { name: "크리퍼", hp: 20, w: 0.6, h: 1.7, speed: 2.2, hostile: true, damage: 0, drops: [{ item: "gunpowder", min: 0, max: 2 }] },
  spider: { name: "거미", hp: 16, w: 1.4, h: 0.9, speed: 3.0, hostile: true, damage: 2, drops: [{ item: "string", min: 0, max: 2 }] },
  villager: { name: "주민", hp: 20, w: 0.6, h: 1.95, speed: 1.4, hostile: false, damage: 0, drops: [] },
  zombified_piglin: {
    name: "좀비 피글린",
    hp: 20,
    w: 0.6,
    h: 1.95,
    speed: 2.3,
    hostile: true,
    neutral: true,
    fireproof: true,
    damage: 8,
    xp: 5,
    drops: [
      { item: "rotten_flesh", min: 0, max: 1 },
      { item: "gold_nugget", min: 0, max: 1 },
    ],
  },
  ghast: {
    name: "가스트",
    hp: 10,
    w: 4,
    h: 4,
    speed: 2,
    hostile: true,
    fly: true,
    fireproof: true,
    damage: 0,
    xp: 5,
    drops: [
      { item: "ghast_tear", min: 0, max: 1 },
      { item: "gunpowder", min: 0, max: 2 },
    ],
  },
  blaze: { name: "블레이즈", hp: 20, w: 0.6, h: 1.8, speed: 2.3, hostile: true, fly: true, fireproof: true, damage: 6, xp: 10, drops: [{ item: "blaze_rod", min: 0, max: 1 }] },
  enderman: { name: "엔더맨", hp: 40, w: 0.6, h: 2.9, speed: 3, hostile: true, neutral: true, damage: 7, xp: 5, drops: [{ item: "ender_pearl", min: 0, max: 1 }] },
  ender_dragon: { name: "엔더 드래곤", hp: 200, w: 8, h: 4, speed: 10, hostile: true, fly: true, fireproof: true, heavy: true, damage: 10, xp: 12000, drops: [] },
  end_crystal: { name: "엔드 수정", hp: 1, w: 2, h: 2, speed: 0, hostile: false, fireproof: true, heavy: true, damage: 0, drops: [] },
  silverfish: { name: "좀벌레", hp: 8, w: 0.4, h: 0.3, speed: 2.6, hostile: true, damage: 1, xp: 5, drops: [] },
  guardian: {
    name: "수호자",
    hp: 30,
    w: 0.85,
    h: 0.85,
    speed: 2.4,
    hostile: true,
    swim: true,
    damage: 6,
    xp: 10,
    drops: [
      { item: "prismarine_shard", min: 0, max: 2 },
      { item: "prismarine_crystals", min: 0, max: 1 },
    ],
  },
  iron_golem: {
    name: "철 골렘",
    hp: 100,
    w: 1.4,
    h: 2.7,
    speed: 1.6,
    hostile: false,
    neutral: true,
    heavy: true,
    damage: 15,
    drops: [
      { item: "iron_ingot", min: 3, max: 5 },
      { item: "poppy", min: 0, max: 2 },
    ],
  },
  pillager: {
    name: "약탈자",
    hp: 24,
    w: 0.6,
    h: 1.95,
    speed: 2.3,
    hostile: true,
    damage: 4,
    xp: 5,
    drops: [
      { item: "arrow", min: 0, max: 2 },
      { item: "emerald", min: 0, max: 1 },
    ],
  },
};

type Part = { mesh: THREE.Mesh; base: THREE.Euler };

/* ───────────── 스킨 (마인크래프트 박스 UV 전개도) ─────────────
 * 박스 (w,h,d) 픽셀을 (u,v) 에 펼치면
 *   윗면 (u+d, v) w×d · 아랫면 (u+d+w, v) w×d
 *   오른쪽 (u, v+d) d×h · 앞 (u+d, v+d) w×h · 왼쪽 (u+d+w, v+d) d×h · 뒤 (u+2d+w, v+d) w×h
 * 몹은 +Z 를 바라보고, 오른쪽은 −X 다. */

const S = 1 / 16;

type Box = { u: number; v: number; w: number; h: number; d: number };
const bx = (u: number, v: number, w: number, h: number, d: number): Box => ({ u, v, w, h, d });

class Skin {
  readonly c: HTMLCanvasElement;
  readonly g: CanvasRenderingContext2D;
  private r: () => number;
  constructor(
    readonly W: number,
    readonly H: number,
    seed: number,
  ) {
    this.c = document.createElement("canvas");
    this.c.width = W;
    this.c.height = H;
    this.g = this.c.getContext("2d")!;
    this.r = mulberry32(seed);
  }
  rand() {
    return this.r();
  }
  /** 한 칸씩 밝기를 흔든 단색 */
  fill(x: number, y: number, w: number, h: number, hex: number, amount = 0.08) {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const f = 1 - amount + this.r() * amount * 2;
        this.p(x + i, y + j, hex, 1, 1, f);
      }
  }
  /** 여러 색 중 무작위로 골라 얼룩지게 */
  mottle(x: number, y: number, w: number, h: number, palette: number[], weights?: number[]) {
    const total = weights ? weights.reduce((a, b) => a + b, 0) : palette.length;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        let k = this.r() * total;
        let idx = 0;
        if (weights)
          while (idx < weights.length - 1 && k >= weights[idx]!) {
            k -= weights[idx]!;
            idx++;
          }
        else idx = Math.floor(k);
        this.p(x + i, y + j, palette[idx]!);
      }
  }
  p(x: number, y: number, hex: number, w = 1, h = 1, f = 1) {
    const r = Math.min(255, ((hex >> 16) & 255) * f) | 0;
    const g = Math.min(255, ((hex >> 8) & 255) * f) | 0;
    const b = Math.min(255, (hex & 255) * f) | 0;
    this.g.fillStyle = `rgb(${r},${g},${b})`;
    this.g.fillRect(x, y, w, h);
  }
  /** 전개도 전체 */
  box(b: Box, hex: number, amount = 0.08) {
    this.fill(b.u + b.d, b.v, b.w * 2, b.d, hex, amount);
    this.fill(b.u, b.v + b.d, b.d * 2 + b.w * 2, b.h, hex, amount);
  }
  boxMottle(b: Box, palette: number[], weights?: number[]) {
    this.mottle(b.u + b.d, b.v, b.w * 2, b.d, palette, weights);
    this.mottle(b.u, b.v + b.d, b.d * 2 + b.w * 2, b.h, palette, weights);
  }
  /** 앞면 기준 좌표로 칠하기 */
  front(b: Box, x: number, y: number, hex: number, w = 1, h = 1) {
    this.p(b.u + b.d + x, b.v + b.d + y, hex, w, h);
  }
  top(b: Box, x: number, y: number, hex: number, w = 1, h = 1) {
    this.p(b.u + b.d + x, b.v + y, hex, w, h);
  }
  back(b: Box, x: number, y: number, hex: number, w = 1, h = 1) {
    this.p(b.u + b.d * 2 + b.w + x, b.v + b.d + y, hex, w, h);
  }
  /** 네 옆면을 한 줄로 두르는 띠 (소매 · 신발 · 발굽) */
  band(b: Box, y: number, rows: number, hex: number, amount = 0.06) {
    this.fill(b.u, b.v + b.d + y, b.d * 2 + b.w * 2, rows, hex, amount);
  }
  texture() {
    const t = new THREE.CanvasTexture(this.c);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
}

/** 박스 UV + 면 밝기 (위 1 · 앞뒤 0.8 · 옆 0.6 · 아래 0.5) */
function cubeGeo(b: Box, W: number, H: number, inflate = 0) {
  const g = new THREE.BoxGeometry((b.w + inflate * 2) * S, (b.h + inflate * 2) * S, (b.d + inflate * 2) * S);
  const { u, v, w, h, d } = b;
  // BoxGeometry 면 순서: +X(왼쪽) −X(오른쪽) +Y −Y +Z(앞) −Z(뒤)
  const rects: [number, number, number, number][] = [
    [u + d + w, v + d, d, h],
    [u, v + d, d, h],
    [u + d, v, w, d],
    [u + d + w, v, w, d],
    [u + d, v + d, w, h],
    [u + d * 2 + w, v + d, w, h],
  ];
  const uv = g.attributes.uv as THREE.BufferAttribute;
  rects.forEach(([x, y, rw, rh], f) => {
    const u0 = x / W;
    const u1 = (x + rw) / W;
    const v0 = 1 - (y + rh) / H;
    const v1 = 1 - y / H;
    uv.setXY(f * 4, u0, v1);
    uv.setXY(f * 4 + 1, u1, v1);
    uv.setXY(f * 4 + 2, u0, v0);
    uv.setXY(f * 4 + 3, u1, v0);
  });
  uv.needsUpdate = true;
  const shades = [0.6, 0.6, 1, 0.5, 0.8, 0.8];
  const col = new Float32Array(24 * 3);
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) col.set([shades[f]!, shades[f]!, shades[f]!], (f * 4 + k) * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

/* ───────────── 몹별 스킨 ───────────── */

const PIG = { head: bx(0, 0, 8, 8, 8), snout: bx(32, 0, 4, 3, 1), body: bx(0, 16, 10, 8, 16), leg: bx(44, 0, 4, 6, 4) };
const COW = { head: bx(0, 0, 8, 8, 6), horn: bx(28, 0, 1, 3, 1), body: bx(0, 14, 12, 10, 18), leg: bx(0, 42, 4, 12, 4), udder: bx(16, 42, 4, 1, 6) };
const SHEEP = { head: bx(0, 0, 6, 6, 8), body: bx(0, 14, 8, 6, 16), leg: bx(0, 36, 4, 12, 4) };
const WOOL = { body: bx(0, 0, 8, 6, 16), head: bx(0, 22, 6, 6, 6), leg: bx(24, 22, 4, 6, 4) };
const CHICKEN = { head: bx(0, 0, 4, 6, 3), beak: bx(16, 0, 4, 2, 2), wattle: bx(28, 0, 2, 2, 2), body: bx(0, 10, 6, 6, 8), wing: bx(28, 10, 1, 4, 6), leg: bx(44, 10, 1, 5, 1), foot: bx(48, 10, 3, 1, 2) };
const HUMAN = { head: bx(0, 0, 8, 8, 8), body: bx(16, 16, 8, 12, 4), arm: bx(40, 16, 4, 12, 4), leg: bx(0, 16, 4, 12, 4), thinArm: bx(40, 16, 2, 12, 2), thinLeg: bx(0, 16, 2, 12, 2), bow: bx(56, 0, 1, 1, 1) };
const VILLAGER = {
  head: bx(0, 0, 8, 10, 8),
  nose: bx(24, 0, 2, 4, 2),
  body: bx(16, 20, 8, 12, 6),
  robe: bx(0, 38, 8, 18, 6),
  arms: bx(44, 22, 4, 8, 4),
  armMid: bx(40, 38, 8, 4, 4),
  leg: bx(0, 22, 4, 12, 4),
};
const ENDER = { head: bx(0, 0, 8, 8, 8), body: bx(32, 16, 8, 12, 4), limb: bx(56, 0, 2, 30, 2), jaw: bx(0, 16, 8, 2, 8) };
const GHAST = { body: bx(0, 0, 16, 16, 16), tent: bx(0, 32, 2, 12, 2) };
const BLAZE = { head: bx(0, 0, 8, 8, 8), rod: bx(0, 16, 2, 8, 2) };
const SILVER = { a: bx(0, 0, 3, 2, 2), b: bx(0, 4, 4, 3, 2), c: bx(0, 9, 6, 4, 3), d: bx(0, 16, 3, 3, 3), e: bx(0, 22, 2, 2, 3), f: bx(16, 0, 2, 1, 2), g: bx(16, 3, 1, 1, 2) };
const GUARD = { body: bx(0, 0, 12, 12, 16), eye: bx(8, 0, 2, 2, 1), spike: bx(0, 0, 2, 9, 2), tail1: bx(40, 0, 4, 4, 8), tail2: bx(0, 54, 3, 3, 7), fin: bx(41, 32, 6, 1, 6) };
const GOLEM = { head: bx(0, 0, 8, 10, 8), nose: bx(24, 0, 2, 4, 2), body: bx(0, 40, 18, 12, 11), waist: bx(0, 70, 9, 5, 6), arm: bx(60, 21, 4, 30, 6), leg: bx(37, 0, 6, 16, 5) };
const DRAGON = {
  body: bx(0, 0, 24, 24, 64),
  neck: bx(0, 90, 10, 10, 10),
  head: bx(0, 112, 16, 16, 16),
  snout: bx(64, 112, 12, 5, 16),
  jaw: bx(64, 140, 12, 4, 16),
  wing: bx(0, 160, 56, 4, 8),
  skin: bx(0, 176, 56, 1, 56),
  tail: bx(40, 90, 10, 10, 10),
  leg: bx(112, 0, 8, 24, 8),
  spine: bx(140, 0, 2, 6, 6),
};
const CRYSTAL = { core: bx(0, 0, 8, 8, 8), glass: bx(32, 0, 8, 8, 8), base: bx(0, 16, 12, 4, 12) };
const CREEPER = { head: bx(0, 0, 8, 8, 8), body: bx(16, 16, 8, 12, 4), leg: bx(0, 16, 4, 6, 4) };
const SPIDER = { head: bx(0, 0, 8, 8, 8), neck: bx(32, 0, 6, 6, 6), body: bx(0, 16, 10, 8, 12), leg: bx(0, 36, 16, 2, 2) };

function paintPig(s: Skin) {
  const pink = 0xf0a5a2;
  s.box(PIG.head, pink, 0.05);
  s.box(PIG.body, pink, 0.05);
  s.box(PIG.leg, pink, 0.05);
  s.box(PIG.snout, 0xf6b9b6, 0.03);
  // 연한 얼룩
  for (let i = 0; i < 14; i++) s.p(PIG.body.u + Math.floor(s.rand() * 52), PIG.body.v + 16 + Math.floor(s.rand() * 8), 0xe58f8d);
  const h = PIG.head;
  s.front(h, 0, 3, 0xffffff);
  s.front(h, 1, 3, 0x1a1a1a);
  s.front(h, 6, 3, 0x1a1a1a);
  s.front(h, 7, 3, 0xffffff);
  s.front(h, 2, 7, 0xe08f8c, 4, 1);
  s.front(PIG.snout, 0, 1, 0x8e4a4c);
  s.front(PIG.snout, 3, 1, 0x8e4a4c);
  s.front(PIG.snout, 1, 0, 0xfbc8c5, 2, 1);
  // 발굽
  s.band(PIG.leg, 5, 1, 0xb87a76);
}

function paintCow(s: Skin) {
  const brown = 0x433626;
  const white = 0xe8e6e2;
  s.box(COW.head, brown, 0.08);
  s.box(COW.body, brown, 0.08);
  s.box(COW.leg, white, 0.05);
  s.box(COW.horn, 0xd8d0bc, 0.04);
  s.top(COW.horn, 0, 0, 0x8c8473);
  s.box(COW.udder, 0xe59a9a, 0.04);
  // 흰 얼룩 무늬 (고정 배치)
  const b = COW.body;
  // 전개도 기준 (옆면 띠는 v+18 부터 10줄, 윗면은 v..v+18)
  const patches: [number, number, number, number][] = [
    [3, 20, 7, 5],
    [14, 23, 6, 4],
    [26, 19, 8, 6],
    [40, 22, 6, 5],
    [50, 19, 7, 5],
    [22, 2, 7, 6],
    [26, 11, 5, 5],
  ];
  for (const [x, y, w, h] of patches) s.fill(b.u + x, b.v + y, w, h, white, 0.04);
  // 다리: 위는 갈색, 발굽은 진회색
  s.band(COW.leg, 0, 5, brown);
  s.band(COW.leg, 11, 1, 0x4a4540);
  const h = COW.head;
  s.front(h, 3, 0, white, 2, 4);
  s.front(h, 1, 3, 0x111111);
  s.front(h, 0, 3, 0xffffff);
  s.front(h, 6, 3, 0x111111);
  s.front(h, 7, 3, 0xffffff);
  s.front(h, 2, 5, 0xb3a596, 4, 3);
  s.front(h, 2, 6, 0x5c4f45);
  s.front(h, 5, 6, 0x5c4f45);
}

function paintSheep(s: Skin) {
  const face = 0xdcc6af;
  s.box(SHEEP.head, face, 0.05);
  s.box(SHEEP.body, 0xd8d2c8, 0.05);
  s.box(SHEEP.leg, face, 0.05);
  s.band(SHEEP.leg, 11, 1, 0x8a7a6a);
  const h = SHEEP.head;
  s.front(h, 0, 2, 0xffffff);
  s.front(h, 1, 2, 0x1a1a1a);
  s.front(h, 4, 2, 0x1a1a1a);
  s.front(h, 5, 2, 0xffffff);
  s.front(h, 2, 4, 0xe6a1a1, 2, 1);
  s.front(h, 2, 5, 0xc9a993, 2, 1);
}

function paintWool(s: Skin) {
  const pal = [0xf4f4f4, 0xe9e9e9, 0xffffff, 0xdcdcdc];
  const w = [5, 3, 2, 1];
  s.boxMottle(WOOL.body, pal, w);
  s.boxMottle(WOOL.head, pal, w);
  s.boxMottle(WOOL.leg, pal, w);
}

function paintChicken(s: Skin) {
  const white = 0xf6f6f6;
  s.box(CHICKEN.head, white, 0.03);
  s.box(CHICKEN.body, white, 0.04);
  s.box(CHICKEN.wing, 0xebebeb, 0.04);
  s.box(CHICKEN.beak, 0xf9b233, 0.05);
  s.band(CHICKEN.beak, 1, 1, 0xe39a1c);
  s.box(CHICKEN.wattle, 0xc9302c, 0.05);
  s.box(CHICKEN.leg, 0xe8a33a, 0.04);
  s.box(CHICKEN.foot, 0xe8a33a, 0.04);
  s.front(CHICKEN.head, 0, 2, 0x111111);
  s.front(CHICKEN.head, 3, 2, 0x111111);
  // 꼬리 깃털 쪽 그림자
  s.back(CHICKEN.body, 0, 0, 0xdedede, 6, 2);
}

function paintZombie(s: Skin) {
  const skin = 0x5b9e47;
  const dark = 0x3f7232;
  const shirt = 0x2e9d9e;
  const pants = 0x463ea0;
  s.box(HUMAN.head, skin, 0.07);
  s.fill(HUMAN.head.u + 8, HUMAN.head.v, 8, 8, dark, 0.08);
  s.band(HUMAN.head, 0, 1, dark);
  const h = HUMAN.head;
  s.front(h, 0, 0, dark, 8, 2);
  s.front(h, 1, 4, 0x182016, 2, 1);
  s.front(h, 5, 4, 0x182016, 2, 1);
  s.front(h, 3, 5, 0x47803a, 2, 1);
  s.front(h, 2, 6, 0x325c28, 4, 1);
  s.box(HUMAN.body, shirt, 0.08);
  s.band(HUMAN.body, 10, 2, pants);
  s.box(HUMAN.arm, skin, 0.07);
  s.band(HUMAN.arm, 0, 4, shirt);
  s.box(HUMAN.leg, pants, 0.08);
  s.band(HUMAN.leg, 10, 2, 0x5a5a5a);
}

function paintVillager(s: Skin) {
  const skin = 0xb98a6b;
  const robe = 0x6b4a2f;
  const dark = 0x4e3420;
  s.box(VILLAGER.head, skin, 0.05);
  const h = VILLAGER.head;
  s.front(h, 0, 2, 0x5b3d26, 8, 1);
  s.front(h, 1, 4, 0xffffff, 2, 1);
  s.front(h, 5, 4, 0xffffff, 2, 1);
  s.front(h, 2, 4, 0x2e7d32, 1, 1);
  s.front(h, 5, 4, 0x2e7d32, 1, 1);
  s.front(h, 2, 8, 0x8a5e44, 4, 1);
  s.box(VILLAGER.nose, 0xa4765a, 0.05);
  s.box(VILLAGER.body, robe, 0.08);
  s.box(VILLAGER.robe, robe, 0.1);
  s.band(VILLAGER.robe, 16, 2, dark);
  s.box(VILLAGER.arms, robe, 0.08);
  s.box(VILLAGER.armMid, robe, 0.08);
  s.box(VILLAGER.leg, 0x5a4030, 0.08);
}

function paintSkeleton(s: Skin) {
  const bone = 0xbcbcbc;
  const light = 0xd6d6d6;
  const gap = 0x3c3c3c;
  s.box(HUMAN.head, bone, 0.06);
  const h = HUMAN.head;
  s.front(h, 1, 3, 0x1e1e1e, 2, 2);
  s.front(h, 5, 3, 0x1e1e1e, 2, 2);
  s.front(h, 3, 5, 0x5a5a5a, 2, 1);
  s.front(h, 1, 6, gap, 6, 1);
  for (let x = 1; x < 7; x += 2) s.front(h, x, 6, light);
  // 갈비뼈
  const b = HUMAN.body;
  s.box(b, gap, 0.04);
  for (let y = 0; y < 8; y += 2) s.band(b, y, 1, bone, 0.05);
  s.front(b, 3, 0, light, 2, 12);
  s.back(b, 3, 0, light, 2, 12);
  s.band(b, 9, 3, bone, 0.05);
  s.box(HUMAN.thinArm, bone, 0.06);
  s.box(HUMAN.thinLeg, bone, 0.06);
  s.box(HUMAN.bow, 0x6b4a28, 0.05);
}

function paintCreeper(s: Skin) {
  const pal = [0x5db443, 0x4ca33a, 0x8bd873, 0x3c8a2c, 0x6dc556, 0xbfe9b0, 0x2b6620];
  const w = [6, 4, 3, 2, 3, 1, 1];
  s.boxMottle(CREEPER.head, pal, w);
  s.boxMottle(CREEPER.body, pal, w);
  s.boxMottle(CREEPER.leg, pal, w);
  const h = CREEPER.head;
  const k = 0x0f0f0f;
  s.front(h, 1, 2, k, 2, 2);
  s.front(h, 5, 2, k, 2, 2);
  s.front(h, 3, 4, k, 2, 1);
  s.front(h, 2, 5, k, 4, 2);
  s.front(h, 2, 7, k);
  s.front(h, 5, 7, k);
  s.front(h, 3, 5, 0x262626, 2, 1);
}

function paintSpider(s: Skin) {
  const pal = [0x342c25, 0x2a231d, 0x433830, 0x1f1a16];
  s.boxMottle(SPIDER.head, pal);
  s.boxMottle(SPIDER.neck, pal);
  s.boxMottle(SPIDER.body, pal);
  s.box(SPIDER.leg, 0x2a231d, 0.1);
  // 배 등의 붉은 갈색 무늬
  const b = SPIDER.body;
  for (let y = 1; y < 12; y += 3) s.p(b.u + b.d + 2, b.v + y, 0x5a3424, 6, 1);
  s.p(b.u + b.d + 4, b.v + 1, 0x6b3e2b, 2, 10);
  const h = SPIDER.head;
  const red = 0xd81818;
  const red2 = 0x9e0f0f;
  s.front(h, 1, 4, red, 2, 1);
  s.front(h, 5, 4, red, 2, 1);
  s.front(h, 2, 3, red2);
  s.front(h, 5, 3, red2);
  s.front(h, 0, 5, red2);
  s.front(h, 7, 5, red2);
  s.front(h, 3, 2, red2);
  s.front(h, 4, 2, red2);
}

function paintPiglin(s: Skin) {
  const pink = 0xe3a3a0;
  const rot = 0x6f9a54;
  s.box(HUMAN.head, pink, 0.08);
  const h = HUMAN.head;
  for (let i = 0; i < 10; i++) s.front(h, Math.floor(s.rand() * 8), Math.floor(s.rand() * 8), rot);
  s.front(h, 1, 3, 0x2a1a10, 2, 1);
  s.front(h, 5, 3, 0xffd34a, 2, 1);
  s.front(h, 2, 5, 0xd18c88, 4, 2);
  s.front(h, 3, 6, 0x5a2e2a, 1, 1);
  s.front(h, 4, 6, 0x5a2e2a, 1, 1);
  s.box(HUMAN.body, pink, 0.08);
  for (let i = 0; i < 16; i++) s.p(HUMAN.body.u + Math.floor(s.rand() * 24), HUMAN.body.v + 4 + Math.floor(s.rand() * 12), rot);
  s.band(HUMAN.body, 8, 4, 0x6b4a2f);
  s.box(HUMAN.arm, pink, 0.08);
  s.box(HUMAN.leg, 0x6b4a2f, 0.08);
  s.band(HUMAN.leg, 6, 6, pink, 0.08);
  s.box(HUMAN.bow, 0xf5d142, 0.05);
}

function paintPillager(s: Skin) {
  const skin = 0x9a9a9a;
  s.box(HUMAN.head, skin, 0.05);
  const h = HUMAN.head;
  s.front(h, 0, 2, 0x3a3a3a, 8, 1);
  s.front(h, 1, 4, 0xffffff, 2, 1);
  s.front(h, 5, 4, 0xffffff, 2, 1);
  s.front(h, 2, 4, 0x2a6a3a);
  s.front(h, 5, 4, 0x2a6a3a);
  s.front(h, 3, 5, 0x7a7a7a, 2, 3);
  s.box(HUMAN.body, 0x4a5a6a, 0.08);
  s.band(HUMAN.body, 0, 2, 0x2a2e34);
  s.box(HUMAN.arm, 0x4a5a6a, 0.08);
  s.band(HUMAN.arm, 9, 3, skin);
  s.box(HUMAN.leg, 0x34383c, 0.08);
  s.box(HUMAN.bow, 0x5a3e22, 0.05);
}

function paintEnderman(s: Skin) {
  s.box(ENDER.head, 0x161616, 0.12);
  s.front(ENDER.head, 0, 4, 0xe079fa, 3, 1);
  s.front(ENDER.head, 5, 4, 0xe079fa, 3, 1);
  s.front(ENDER.head, 1, 4, 0xcc00fa, 1, 1);
  s.front(ENDER.head, 6, 4, 0xcc00fa, 1, 1);
  s.box(ENDER.jaw, 0x0d0d0d, 0.1);
  s.box(ENDER.body, 0x121212, 0.12);
  s.box(ENDER.limb, 0x0f0f0f, 0.12);
}

function paintGhast(s: Skin) {
  s.box(GHAST.body, 0xf0f0f0, 0.04);
  const b = GHAST.body;
  s.front(b, 2, 4, 0x9a9a9a, 4, 1);
  s.front(b, 10, 4, 0x9a9a9a, 4, 1);
  s.front(b, 5, 10, 0x8a8a8a, 6, 2);
  for (let i = 0; i < 30; i++) s.p(b.u + Math.floor(s.rand() * 64), b.v + 16 + Math.floor(s.rand() * 16), 0xd8d8d8);
  s.box(GHAST.tent, 0xe6e6e6, 0.05);
}

function paintBlaze(s: Skin) {
  s.boxMottle(BLAZE.head, [0xf6c04a, 0xe89a24, 0xfff07a], [4, 3, 1]);
  const h = BLAZE.head;
  s.front(h, 1, 3, 0x2a1a08, 2, 1);
  s.front(h, 5, 3, 0x2a1a08, 2, 1);
  s.front(h, 2, 5, 0x6a3a10, 4, 1);
  s.boxMottle(BLAZE.rod, [0xf7b52a, 0xffe170, 0xd8861a], [4, 2, 2]);
}

function paintSilverfish(s: Skin) {
  for (const b of Object.values(SILVER)) s.boxMottle(b, [0x7a7f86, 0x8e949b, 0x60656b]);
}

function paintGuardian(s: Skin) {
  s.boxMottle(GUARD.body, [0x5f9e8f, 0x4a8576, 0x77b5a3, 0xc27a43], [5, 3, 2, 1]);
  s.box(GUARD.eye, 0xf0f0e0, 0.02);
  s.front(GUARD.eye, 0, 0, 0x7a2a1a, 1, 1);
  s.box(GUARD.spike, 0xe4d7b0, 0.05);
  s.boxMottle(GUARD.tail1, [0x5f9e8f, 0x4a8576]);
  s.boxMottle(GUARD.tail2, [0x5f9e8f, 0x4a8576]);
  s.box(GUARD.fin, 0xc27a43, 0.08);
}

function paintGolem(s: Skin) {
  const iron = 0xd8d2c8;
  const pal = [iron, 0xc9c2b6, 0xe6e1d8, 0xb8b0a2];
  s.boxMottle(GOLEM.head, pal, [5, 3, 2, 1]);
  const h = GOLEM.head;
  s.front(h, 1, 4, 0x8a2a1a, 2, 1);
  s.front(h, 5, 4, 0x8a2a1a, 2, 1);
  s.front(h, 0, 3, 0x9a948a, 8, 1);
  s.box(GOLEM.nose, 0xb8b0a2, 0.05);
  s.boxMottle(GOLEM.body, pal, [5, 3, 2, 1]);
  for (let i = 0; i < 26; i++) s.p(GOLEM.body.u + Math.floor(s.rand() * 58), GOLEM.body.v + 11 + Math.floor(s.rand() * 12), i % 3 ? 0x4f8a2a : 0x3c6e1e);
  s.boxMottle(GOLEM.waist, pal);
  s.boxMottle(GOLEM.arm, pal, [5, 3, 2, 1]);
  s.boxMottle(GOLEM.leg, pal, [5, 3, 2, 1]);
}

function paintDragon(s: Skin) {
  const pal = [0x1a1a1f, 0x24242b, 0x2e2e36, 0x141418];
  for (const k of ["body", "neck", "head", "snout", "jaw", "tail", "leg", "wing"] as const) s.boxMottle(DRAGON[k], pal);
  s.box(DRAGON.skin, 0x3a3048, 0.15);
  s.box(DRAGON.spine, 0x5a5a66, 0.08);
  s.front(DRAGON.head, 3, 6, 0xcc66ff, 3, 2);
  s.front(DRAGON.head, 10, 6, 0xcc66ff, 3, 2);
}

function paintCrystal(s: Skin) {
  s.boxMottle(CRYSTAL.core, [0xf08cd8, 0xd060c0, 0xffb8ee]);
  s.box(CRYSTAL.glass, 0xbfe7ff, 0.1);
  s.boxMottle(CRYSTAL.base, [0x2a2a2a, 0x3a3a3a, 0x1a1a1a]);
}

const SKINS: Record<string, [number, number, (s: Skin) => void]> = {
  zombified_piglin: [64, 64, paintPiglin],
  pillager: [64, 64, paintPillager],
  enderman: [64, 32, paintEnderman],
  ghast: [64, 64, paintGhast],
  blaze: [64, 32, paintBlaze],
  silverfish: [32, 32, paintSilverfish],
  guardian: [64, 64, paintGuardian],
  iron_golem: [128, 128, paintGolem],
  ender_dragon: [256, 256, paintDragon],
  end_crystal: [64, 32, paintCrystal],
  pig: [64, 32, paintPig],
  cow: [64, 64, paintCow],
  sheep: [64, 64, paintSheep],
  wool: [64, 64, paintWool],
  chicken: [64, 32, paintChicken],
  zombie: [64, 64, paintZombie],
  skeleton: [64, 64, paintSkeleton],
  creeper: [64, 32, paintCreeper],
  spider: [64, 64, paintSpider],
  villager: [64, 64, paintVillager],
};

const texCache = new Map<string, { tex: THREE.Texture; W: number; H: number }>();
function skinTex(key: string) {
  let t = texCache.get(key);
  if (!t) {
    const [W, H, paint] = SKINS[key]!;
    const s = new Skin(W, H, key.length * 977 + key.charCodeAt(0));
    paint(s);
    t = { tex: s.texture(), W, H };
    texCache.set(key, t);
  }
  return t;
}

/* ───────────── 모델 ───────────── */

export type MobModel = {
  root: THREE.Group;
  mats: THREE.MeshBasicMaterial[];
  head: THREE.Object3D | null;
  legs: Part[];
  arms: Part[];
  body: THREE.Object3D;
  /** 털 깎으면 숨길 부분 */
  wool: THREE.Object3D[];
  woolMats: THREE.MeshBasicMaterial[];
  /** 블레이즈 막대 · 엔드 수정처럼 계속 도는 부분 */
  spin: THREE.Object3D[];
  /** 꼬리 · 촉수처럼 흔들리는 부분 */
  sway: THREE.Object3D[];
};

export function buildMob(kind: MobKind): MobModel {
  const root = new THREE.Group();
  const mats: THREE.MeshBasicMaterial[] = [];
  const legs: Part[] = [];
  const arms: Part[] = [];
  const wool: THREE.Object3D[] = [];
  const woolMats: THREE.MeshBasicMaterial[] = [];
  let head: THREE.Object3D | null = null;
  const spin: THREE.Object3D[] = [];
  const sway: THREE.Object3D[] = [];
  const body = new THREE.Group();
  root.add(body);

  const sk = skinTex(kind);
  const mat = new THREE.MeshBasicMaterial({ map: sk.tex, vertexColors: true });
  mats.push(mat);

  /** 픽셀 좌표 (중심) 에 박스 */
  const cube = (b: Box, x: number, y: number, z: number, parent: THREE.Object3D = body, m = mat, inflate = 0, W = sk.W, H = sk.H) => {
    const mesh = new THREE.Mesh(cubeGeo(b, W, H, inflate), m);
    mesh.position.set(x * S, y * S, z * S);
    parent.add(mesh);
    return mesh;
  };
  /** 관절(피벗) 아래로 매달린 팔다리. (ox,oy,oz) 는 피벗 기준 박스 중심 */
  const limb = (list: Part[], b: Box, px: number, py: number, pz: number, ox = 0, oy = -b.h / 2, oz = 0) => {
    const pivot = new THREE.Group();
    pivot.position.set(px * S, py * S, pz * S);
    cube(b, ox, oy, oz, pivot);
    body.add(pivot);
    list.push({ mesh: pivot as unknown as THREE.Mesh, base: pivot.rotation.clone() });
    return pivot;
  };
  const headAt = (px: number, py: number, pz: number) => {
    const g = new THREE.Group();
    g.position.set(px * S, py * S, pz * S);
    body.add(g);
    head = g;
    return g;
  };

  if (kind === "pig") {
    cube(PIG.body, 0, 10, 0);
    const hd = headAt(0, 12, 6);
    cube(PIG.head, 0, 0, 4, hd);
    cube(PIG.snout, 0, -1.5, 8.5, hd);
    for (const [x, z] of [
      [-3, 5],
      [3, 5],
      [-3, -7],
      [3, -7],
    ] as const)
      limb(legs, PIG.leg, x, 6, z);
  } else if (kind === "cow") {
    cube(COW.body, 0, 17, -1);
    cube(COW.udder, 0, 11.5, -7);
    const hd = headAt(0, 20, 8);
    cube(COW.head, 0, 0, 3, hd);
    cube(COW.horn, -4.5, 3.5, 3.5, hd);
    cube(COW.horn, 4.5, 3.5, 3.5, hd);
    for (const [x, z] of [
      [-4, 6],
      [4, 6],
      [-4, -7],
      [4, -7],
    ] as const)
      limb(legs, COW.leg, x, 12, z);
  } else if (kind === "sheep") {
    const wt = skinTex("wool");
    const wm = new THREE.MeshBasicMaterial({ map: wt.tex, vertexColors: true });
    woolMats.push(wm);
    cube(SHEEP.body, 0, 15, 0);
    wool.push(cube(WOOL.body, 0, 15, 0, body, wm, 1.75, wt.W, wt.H));
    const hd = headAt(0, 19, 6);
    cube(SHEEP.head, 0, 0, 4, hd);
    wool.push(cube(WOOL.head, 0, 0.4, 3, hd, wm, 0.6, wt.W, wt.H));
    for (const [x, z] of [
      [-3, 5],
      [3, 5],
      [-3, -7],
      [3, -7],
    ] as const) {
      const p = limb(legs, SHEEP.leg, x, 12, z);
      const w = new THREE.Mesh(cubeGeo(WOOL.leg, wt.W, wt.H, 0.5), wm);
      w.position.set(0, -3 * S, 0);
      p.add(w);
      wool.push(w);
    }
  } else if (kind === "chicken") {
    cube(CHICKEN.body, 0, 8, 0);
    const hd = headAt(0, 9, 3);
    cube(CHICKEN.head, 0, 3, 1.5, hd);
    cube(CHICKEN.beak, 0, 3, 4, hd);
    cube(CHICKEN.wattle, 0, 1, 3, hd);
    for (const x of [-1.5, 1.5]) {
      const p = limb(legs, CHICKEN.leg, x, 5, 0.5);
      cube(CHICKEN.foot, 0, -4.5, 1, p);
    }
    limb(arms, CHICKEN.wing, -3.5, 11, 0);
    limb(arms, CHICKEN.wing, 3.5, 11, 0);
  } else if (kind === "villager") {
    cube(VILLAGER.body, 0, 18, 0);
    cube(VILLAGER.robe, 0, 15, 0, body, mat, 0.5);
    const hd = headAt(0, 24, 0);
    cube(VILLAGER.head, 0, 5, 0, hd);
    cube(VILLAGER.nose, 0, 2, 5, hd);
    // 팔짱
    const arms0 = new THREE.Group();
    arms0.position.set(0, 21 * S, 1 * S);
    arms0.rotation.x = -0.75;
    cube(VILLAGER.arms, -6, -2, 0, arms0);
    cube(VILLAGER.arms, 6, -2, 0, arms0);
    cube(VILLAGER.armMid, 0, -4, 0, arms0);
    body.add(arms0);
    limb(legs, VILLAGER.leg, -2, 12, 0);
    limb(legs, VILLAGER.leg, 2, 12, 0);
  } else if (kind === "zombified_piglin" || kind === "pillager") {
    cube(HUMAN.body, 0, 18, 0);
    const hd = headAt(0, 24, 0);
    cube(HUMAN.head, 0, 4, 0, hd);
    if (kind === "zombified_piglin") {
      const snout = new THREE.Mesh(cubeGeo(bx(56, 4, 4, 3, 1), sk.W, sk.H), mat);
      snout.position.set(0, 2 * S, 4.5 * S);
      hd.add(snout);
    }
    limb(arms, HUMAN.arm, -6, 22, 0, 0, -4);
    limb(arms, HUMAN.arm, 6, 22, 0, 0, -4);
    limb(legs, HUMAN.leg, -1.9, 12, 0);
    limb(legs, HUMAN.leg, 1.9, 12, 0);
    // 손에 든 금 검 / 쇠뇌
    const hand = arms[1]!.mesh;
    const tool = new THREE.Group();
    tool.position.set(0, -10 * S, 1 * S);
    for (let i = 0; i < (kind === "pillager" ? 3 : 6); i++) {
      const m = new THREE.Mesh(cubeGeo(HUMAN.bow, sk.W, sk.H), mat);
      if (kind === "pillager") {
        m.scale.set(6, 1, 1);
        m.position.set(0, 0, (i - 1) * 2 * S);
      } else m.position.set(0, -i * S, (i + 1) * S);
      tool.add(m);
    }
    hand.add(tool);
  } else if (kind === "enderman") {
    cube(ENDER.body, 0, 36, 0);
    const hd = headAt(0, 42, 0);
    cube(ENDER.head, 0, 4, 0, hd);
    cube(ENDER.jaw, 0, 0.5, 0, hd, mat, -0.3);
    limb(arms, ENDER.limb, -5, 41, 0, 0, -14);
    limb(arms, ENDER.limb, 5, 41, 0, 0, -14);
    limb(legs, ENDER.limb, -2, 30, 0, 0, -15);
    limb(legs, ENDER.limb, 2, 30, 0, 0, -15);
  } else if (kind === "ghast") {
    cube(GHAST.body, 0, 8, 0);
    head = body;
    for (let i = 0; i < 9; i++) {
      const pv = new THREE.Group();
      pv.position.set(((i % 3) - 1) * 5 * S, 0, (Math.floor(i / 3) - 1) * 5 * S);
      const len = 8 + ((i * 7) % 6);
      const t = new THREE.Mesh(cubeGeo(GHAST.tent, sk.W, sk.H), mat);
      t.scale.y = len / 12;
      t.position.y = (-len / 2) * S;
      pv.add(t);
      body.add(pv);
      sway.push(pv);
    }
    body.scale.setScalar(4.5);
  } else if (kind === "blaze") {
    const hd = headAt(0, 20, 0);
    cube(BLAZE.head, 0, 4, 0, hd);
    for (let ring = 0; ring < 3; ring++) {
      const g = new THREE.Group();
      g.position.y = (16 - ring * 6) * S;
      const n = 4;
      const rad = [9, 7, 5][ring]!;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring * 0.6;
        cube(BLAZE.rod, Math.cos(a) * rad, 0, Math.sin(a) * rad, g);
      }
      body.add(g);
      spin.push(g);
    }
  } else if (kind === "silverfish") {
    const parts = [SILVER.a, SILVER.b, SILVER.c, SILVER.d, SILVER.e];
    let z = 4;
    parts.forEach((b, i) => {
      const seg = new THREE.Group();
      seg.position.set(0, (b.h / 2) * S, z * S);
      cube(b, 0, 0, 0, seg);
      body.add(seg);
      sway.push(seg);
      z -= (b.d + (parts[i + 1]?.d ?? 0)) / 2;
      if (i === 0) head = seg;
    });
  } else if (kind === "guardian") {
    cube(GUARD.body, 0, 7, 0);
    head = body;
    cube(GUARD.eye, 0, 7, 8.5);
    for (const [x, y, z, rx, rz] of [
      [-6, 13, 6, 0.6, 0.6],
      [6, 13, 6, 0.6, -0.6],
      [-6, 13, -6, -0.6, 0.6],
      [6, 13, -6, -0.6, -0.6],
      [-6, 1, 6, 2.5, 0.6],
      [6, 1, 6, 2.5, -0.6],
      [-6, 1, -6, -2.5, 0.6],
      [6, 1, -6, -2.5, -0.6],
    ] as const) {
      const m = cube(GUARD.spike, x, y, z);
      m.rotation.set(rx, 0, rz);
    }
    const t1 = new THREE.Group();
    t1.position.set(0, 7 * S, -8 * S);
    cube(GUARD.tail1, 0, 0, -4, t1);
    const t2 = new THREE.Group();
    t2.position.set(0, 0, -8 * S);
    cube(GUARD.tail2, 0, 0, -3.5, t2);
    cube(GUARD.fin, 0, 0, -6, t2);
    t1.add(t2);
    body.add(t1);
    sway.push(t1, t2);
  } else if (kind === "iron_golem") {
    cube(GOLEM.body, 0, 37, 0);
    cube(GOLEM.waist, 0, 28.5, 0);
    const hd = headAt(0, 43, -2);
    cube(GOLEM.head, 0, 5, 0, hd);
    cube(GOLEM.nose, 0, 2, 5, hd);
    limb(arms, GOLEM.arm, -11, 42, 0, 0, -15);
    limb(arms, GOLEM.arm, 11, 42, 0, 0, -15);
    limb(legs, GOLEM.leg, -4, 26, 0, 0, -8);
    limb(legs, GOLEM.leg, 4, 26, 0, 0, -8);
    // 다리 아래 (16px 다리 + 10px) 를 채운다
    for (const l of legs) l.mesh.scale.y = 26 / 16;
  } else if (kind === "ender_dragon") {
    const big = new THREE.Group();
    big.scale.setScalar(2);
    body.add(big);
    const dc = (b: Box, x: number, y: number, z: number, parent: THREE.Object3D = big) => cube(b, x, y, z, parent);
    dc(DRAGON.body, 0, 30, 0);
    for (let i = 0; i < 3; i++) dc(DRAGON.spine, 0, 44, -24 + i * 20);
    const hd = new THREE.Group();
    hd.position.set(0, 34 * S, 72 * S);
    big.add(hd);
    head = hd;
    for (let i = 0; i < 4; i++) dc(DRAGON.neck, 0, 34, 36 + i * 9);
    dc(DRAGON.head, 0, 0, 0, hd);
    dc(DRAGON.snout, 0, -3, 15, hd);
    dc(DRAGON.jaw, 0, -9, 13, hd);
    let parent: THREE.Object3D = big;
    for (let i = 0; i < 8; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? 30 * S : 0, i === 0 ? -36 * S : -10 * S);
      dc(DRAGON.tail, 0, 0, -5, seg);
      parent.add(seg);
      sway.push(seg);
      parent = seg;
    }
    for (const side of [-1, 1]) {
      const w = new THREE.Group();
      w.position.set(side * 12 * S, 38 * S, 16 * S);
      const bone = dc(DRAGON.wing, side * 28, 0, 0, w);
      bone.rotation.y = 0;
      const memb = dc(DRAGON.skin, side * 28, -2, -28, w);
      memb.scale.y = 1;
      big.add(w);
      arms.push({ mesh: w as unknown as THREE.Mesh, base: w.rotation.clone() });
      const leg = new THREE.Group();
      leg.position.set(side * 10 * S, 20 * S, side > 0 ? 14 * S : -14 * S);
      dc(DRAGON.leg, 0, -12, 0, leg);
      big.add(leg);
      legs.push({ mesh: leg as unknown as THREE.Mesh, base: leg.rotation.clone() });
    }
  } else if (kind === "end_crystal") {
    cube(CRYSTAL.base, 0, 2, 0);
    const g = new THREE.Group();
    g.position.y = 16 * S;
    const glass = cube(CRYSTAL.glass, 0, 0, 0, g, mat, 2);
    glass.rotation.set(0.6, 0, 0.6);
    const core = cube(CRYSTAL.core, 0, 0, 0, g);
    core.rotation.set(0.3, 0.8, 0);
    body.add(g);
    spin.push(g);
  } else if (kind === "zombie" || kind === "skeleton") {
    const zombie = kind === "zombie";
    cube(HUMAN.body, 0, 18, 0);
    const hd = headAt(0, 24, 0);
    cube(HUMAN.head, 0, 4, 0, hd);
    const arm = zombie ? HUMAN.arm : HUMAN.thinArm;
    const leg = zombie ? HUMAN.leg : HUMAN.thinLeg;
    limb(arms, arm, -5, 22, 0, zombie ? -1 : 0, -4);
    limb(arms, arm, 5, 22, 0, zombie ? 1 : 0, -4);
    limb(legs, leg, zombie ? -1.9 : -2, 12, 0);
    limb(legs, leg, zombie ? 1.9 : 2, 12, 0);
    if (!zombie) {
      // 활: 손끝에서 위아래로 휘어진 나무
      const hand = arms[1]!.mesh;
      const bow = new THREE.Group();
      bow.position.set(0, -10 * S, 1.5 * S);
      bow.rotation.x = Math.PI / 2;
      const seg = (y: number, z: number, len: number) => {
        const m = new THREE.Mesh(cubeGeo(HUMAN.bow, sk.W, sk.H), mat);
        m.scale.set(1, len, 1);
        m.position.set(0, y * S, z * S);
        bow.add(m);
      };
      seg(0, 0, 4);
      seg(4, -1, 4);
      seg(-4, -1, 4);
      seg(7, -2.5, 3);
      seg(-7, -2.5, 3);
      hand.add(bow);
    }
  } else if (kind === "creeper") {
    cube(CREEPER.body, 0, 12, 0);
    const hd = headAt(0, 18, 0);
    cube(CREEPER.head, 0, 4, 0, hd);
    for (const [x, z] of [
      [-2, 4],
      [2, 4],
      [-2, -4],
      [2, -4],
    ] as const)
      limb(legs, CREEPER.leg, x, 6, z);
  } else {
    cube(SPIDER.neck, 0, 9, 0);
    cube(SPIDER.body, 0, 9, -9);
    const hd = headAt(0, 9, 3);
    cube(SPIDER.head, 0, 0, 4, hd);
    // 마인크래프트 거미 다리 각도 (뒤 → 앞)
    const yRot = [0.785, 0.393, -0.393, -0.785];
    const zRot = [0.785, 0.58, 0.58, 0.785];
    const zs = [-2, -1, 0, 1];
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1;
      const k = i % 4;
      const pivot = new THREE.Group();
      pivot.position.set(side * 4 * S, 9 * S, zs[k]! * S);
      cube(SPIDER.leg, side * 7, 0, 0, pivot);
      pivot.rotation.z = -side * zRot[k]!;
      pivot.rotation.y = side * yRot[k]!;
      body.add(pivot);
      legs.push({ mesh: pivot as unknown as THREE.Mesh, base: pivot.rotation.clone() });
    }
  }
  return { root, mats, head, legs, arms, body, wool, woolMats, spin, sway };
}

/* ───────────── 상태 ───────────── */

export type Mob = {
  id: number;
  kind: MobKind;
  spec: MobSpec;
  model: MobModel;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  hp: number;
  onGround: boolean;
  hurtT: number;
  deadT: number;
  walk: number;
  /** 배회 목표 */
  target: THREE.Vector3 | null;
  thinkT: number;
  fleeT: number;
  attackT: number;
  fuse: number;
  burnT: number;
  sheared: boolean;
  persistent: boolean;
  fallStart: number;
  /** 양털 색 */
  woolColor?: string;
  /** 처음 생긴 자리 (주민 직업을 정할 때) */
  spawnX?: number;
  spawnZ?: number;
  /** 화난 시간 (중립 몹) */
  anger?: number;
  /** 싸우는 상대 몹 (철 골렘) */
  foe?: Mob | null;
  /** 원거리 공격 쿨다운 · 드래곤 행동 단계 */
  shootT?: number;
  phase?: number;
  /** 드래곤이 맴도는 각도 */
  orbit?: number;
};

let nextId = 1;

/** 자연 양털 색 (마인크래프트 확률) */
function naturalWool() {
  const r = Math.random() * 100;
  if (r < 5) return "black";
  if (r < 10) return "gray";
  if (r < 15) return "light_gray";
  if (r < 18) return "brown";
  if (r < 18.164) return "pink";
  return "white";
}

export function setWoolColor(m: Mob, color: string) {
  m.woolColor = color;
  const hex = COLORS.find(([c]) => c === color)?.[2] ?? 0xffffff;
  for (const mt of m.model.woolMats) mt.userData.tint = new THREE.Color(hex);
}

export function createMob(kind: MobKind, x: number, y: number, z: number, persistent: boolean): Mob {
  const spec = MOBS[kind];
  const m: Mob = {
    id: nextId++,
    kind,
    spec,
    model: buildMob(kind),
    pos: new THREE.Vector3(x, y, z),
    vel: new THREE.Vector3(),
    yaw: Math.random() * Math.PI * 2,
    hp: spec.hp,
    onGround: false,
    hurtT: 0,
    deadT: 0,
    walk: 0,
    target: null,
    thinkT: Math.random() * 3,
    fleeT: 0,
    attackT: 0,
    fuse: 0,
    burnT: 0,
    sheared: false,
    persistent,
    fallStart: y,
    spawnX: x,
    spawnZ: z,
  };
  if (kind === "sheep") setWoolColor(m, naturalWool());
  return m;
}

/** 걷기 · 다치기 · 죽기 · 크리퍼 부풀기 애니메이션 */
export function animateMob(m: Mob, dt: number, bright: number, time: number) {
  const md = m.model;
  const speed = Math.hypot(m.vel.x, m.vel.z);
  m.walk += speed * dt * 2.6;
  const swing = Math.sin(m.walk) * Math.min(1, speed / 1.5) * 0.7;
  md.legs.forEach((l, i) => {
    if (m.kind === "spider") {
      l.mesh.rotation.y = l.base.y + Math.sin(m.walk * 1.4 + i * 1.3) * 0.25 * Math.min(1, speed);
      l.mesh.rotation.z = l.base.z + Math.cos(m.walk * 1.4 + i * 1.3) * 0.12 * Math.min(1, speed);
    } else l.mesh.rotation.x = (i % 2 === 0) !== (i >= 2) ? swing : -swing;
  });
  md.arms.forEach((a, i) => {
    if (m.kind === "zombie") a.mesh.rotation.x = -Math.PI / 2 + Math.sin(time * 2 + i) * 0.05;
    else if (m.kind === "skeleton") a.mesh.rotation.x = -Math.PI / 2 + (i === 0 ? 0.15 : 0);
    else if (m.kind === "pillager") a.mesh.rotation.x = -1.2 + (i === 0 ? 0.25 : 0);
    else if (m.kind === "ender_dragon") return;
    else if (m.kind === "iron_golem") a.mesh.rotation.x = -swing * 0.8 - (m.attackT > 0.6 ? (m.attackT - 0.6) * 4 : 0);
    else if (m.kind === "chicken") a.mesh.rotation.z = (i === 0 ? -1 : 1) * (m.onGround ? 0 : Math.abs(Math.sin(time * 18)) * 0.9);
    else a.mesh.rotation.x = -swing;
  });
  for (const w of md.wool) w.visible = !m.sheared;
  md.spin.forEach((g, i) => (g.rotation.y = time * (m.kind === "end_crystal" ? 1.5 : 2.2) * (i % 2 ? -1 : 1)));
  md.sway.forEach((g, i) => {
    const t = time * 2.4 + i * 0.7;
    if (m.kind === "ghast") g.rotation.x = Math.sin(t) * 0.25;
    else g.rotation.y = Math.sin(t) * (m.kind === "ender_dragon" ? 0.12 : 0.35);
  });
  if (m.kind === "ender_dragon") md.arms.forEach((a, i) => (a.mesh.rotation.z = Math.sin(time * 3) * 0.55 * (i === 0 ? 1 : -1)));
  if (m.kind === "end_crystal" || m.kind === "blaze" || m.kind === "ghast") md.body.position.y = Math.sin(time * 2) * 0.15 + (m.kind === "ghast" ? 0 : 0);
  md.root.position.copy(m.pos);
  md.root.rotation.y = m.yaw;
  if (m.deadT > 0) md.root.rotation.z = Math.min(1, m.deadT * 2.5) * (Math.PI / 2);
  let r = bright;
  let g = bright;
  let b = bright;
  if (m.hurtT > 0 || m.deadT > 0) {
    g *= 0.45;
    b *= 0.45;
    r = Math.min(1, r * 1.4 + 0.2);
  }
  if (m.burnT > 0 && Math.sin(time * 30) > 0) {
    r = Math.min(1, r + 0.4);
    g = Math.min(1, g + 0.15);
  }
  if (m.fuse > 0) {
    const flash = Math.sin(m.fuse * 24) > 0 ? 1 : 0;
    r = g = b = Math.min(1.6, bright + flash * 0.8);
    md.body.scale.setScalar(1 + m.fuse * 0.12);
  } else md.body.scale.setScalar(1);
  for (const mt of md.mats) mt.color.setRGB(r, g, b);
  for (const mt of md.woolMats) {
    const t = mt.userData.tint as THREE.Color | undefined;
    mt.color.setRGB(r * (t?.r ?? 1), g * (t?.g ?? 1), b * (t?.b ?? 1));
  }
}

export function disposeMob(m: Mob) {
  m.model.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.());
  for (const mt of m.model.mats) mt.dispose();
  for (const mt of m.model.woolMats) mt.dispose();
}
