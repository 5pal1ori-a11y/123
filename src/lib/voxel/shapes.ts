/**
 * 꽉 차지 않은 블록 (반 블록 · 계단 · 울타리 · 문 · 침대 …) 의 모양.
 * 상자는 1/16 칸 단위 [x0, y0, z0, x1, y1, z1]. 그리기 · 충돌 · 조준이 모두 이 상자를 쓴다.
 *
 * meta 규칙 (마인크래프트 블록 상태를 1바이트에 담음)
 *  - 방향(facing) 하위 2비트: 0 +z · 1 −z · 2 +x · 3 −x 가 "앞" (놓을 때 플레이어 쪽)
 *  - 반 블록: 0 아래 · 1 위 · 2 겹반블록
 *  - 계단: 방향 | 4 거꾸로
 *  - 울타리 문: 방향 | 4 열림
 *  - 문: 방향 | 4 열림 | 8 윗칸 | 16 경첩 오른쪽
 *  - 다락문: 방향 | 4 열림 | 8 위쪽에 붙음
 *  - 침대: 방향 | 4 머리 칸
 *  - 레일: 0 남북 · 1 동서
 */

import { BLOCKS, type BlockDef } from "./blocks";

export type Box = readonly [number, number, number, number, number, number];

/** 앞 방향 벡터 (x, z) */
export const FRONT: readonly (readonly [number, number])[] = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];

export const BOX_SHAPES = new Set(["slab", "stairs", "fence", "pane", "gate", "door", "trapdoor", "bed", "rail", "plate", "lantern"]);
export const isBoxShape = (id: number) => BOX_SHAPES.has(BLOCKS[id]?.shape ?? "none");

/** 반 블록 · 계단처럼 꽉 막혀 빛 · 충돌에서 단단한 것 */
export const COLLIDE_SHAPES = new Set(["slab", "stairs", "fence", "pane", "gate", "door", "trapdoor", "bed", "lantern"]);

const FULL: Box = [0, 0, 0, 16, 16, 16];

/** 얇은 판을 앞 방향 기준 뒤쪽 · 옆쪽에 붙인다 */
function panel(dir: number, side: "back" | "left" | "right" | "front", t: number, y0 = 0, y1 = 16): Box {
  const [fx, fz] = FRONT[dir & 3]!;
  // 앞이 +z 면 뒤는 z=0 쪽
  let vx = 0;
  let vz = 0;
  if (side === "back") [vx, vz] = [-fx, -fz];
  else if (side === "front") [vx, vz] = [fx, fz];
  else if (side === "left") [vx, vz] = [fz, -fx];
  else [vx, vz] = [-fz, fx];
  if (vx === 1) return [16 - t, y0, 0, 16, y1, 16];
  if (vx === -1) return [0, y0, 0, t, y1, 16];
  if (vz === 1) return [0, y0, 16 - t, 16, y1, 16];
  return [0, y0, 0, 16, y1, t];
}

export type Neighbor = (dx: number, dz: number) => number;

function connectsFence(id: number) {
  const d = BLOCKS[id];
  if (!d) return false;
  if (d.shape === "fence" || d.shape === "gate") return true;
  return d.opaque && d.shape === "cube";
}
function connectsPane(id: number) {
  const d = BLOCKS[id];
  if (!d) return false;
  if (d.shape === "pane") return true;
  return d.opaque && d.shape === "cube";
}

/**
 * 블록 모양 상자들. 상자 모양이 아니면 null.
 * collision=true 면 충돌용 (울타리는 1.5칸, 열린 문 · 레일 · 압력판은 비어 있음)
 */
export function shapeBoxes(def: BlockDef, meta: number, nb: Neighbor | null, collision = false): Box[] | null {
  const dir = meta & 3;
  switch (def.shape) {
    case "slab":
      if ((meta & 3) === 2) return [FULL];
      return [meta & 1 ? [0, 8, 0, 16, 16, 16] : [0, 0, 0, 16, 8, 16]];
    case "stairs": {
      const up = meta & 4;
      const base: Box = up ? [0, 8, 0, 16, 16, 16] : [0, 0, 0, 16, 8, 16];
      const step = panel(dir, "back", 8, up ? 0 : 8, up ? 8 : 16);
      return [base, step];
    }
    case "fence": {
      const top = collision ? 24 : 16;
      const out: Box[] = [[6, 0, 6, 10, top, 10]];
      const arms: [number, number, Box, Box][] = [
        [1, 0, [10, 12, 7, 16, 15, 9], [10, 6, 7, 16, 9, 9]],
        [-1, 0, [0, 12, 7, 6, 15, 9], [0, 6, 7, 6, 9, 9]],
        [0, 1, [7, 12, 10, 9, 15, 16], [7, 6, 10, 9, 9, 16]],
        [0, -1, [7, 12, 0, 9, 15, 6], [7, 6, 0, 9, 9, 6]],
      ];
      for (const [dx, dz, a, b] of arms) {
        if (!nb || !connectsFence(nb(dx, dz))) continue;
        if (collision) out.push(dx === 1 ? [10, 0, 6, 16, 24, 10] : dx === -1 ? [0, 0, 6, 6, 24, 10] : dz === 1 ? [6, 0, 10, 10, 24, 16] : [6, 0, 0, 10, 24, 6]);
        else out.push(a, b);
      }
      return out;
    }
    case "pane": {
      const out: Box[] = [[7, 0, 7, 9, 16, 9]];
      let any = false;
      const arms: [number, number, Box][] = [
        [1, 0, [9, 0, 7, 16, 16, 9]],
        [-1, 0, [0, 0, 7, 7, 16, 9]],
        [0, 1, [7, 0, 9, 9, 16, 16]],
        [0, -1, [7, 0, 0, 9, 16, 7]],
      ];
      for (const [dx, dz, a] of arms) {
        if (!nb || !connectsPane(nb(dx, dz))) continue;
        out.push(a);
        any = true;
      }
      if (!any) out.push([0, 0, 7, 16, 16, 9], [7, 0, 0, 9, 16, 16]);
      return out;
    }
    case "gate": {
      const open = meta & 4;
      const [fx] = FRONT[dir]!;
      const alongX = fx === 0;
      if (collision) {
        if (open) return [];
        return [alongX ? [0, 0, 6, 16, 24, 10] : [6, 0, 0, 10, 24, 16]];
      }
      // 기둥 두 개 + 닫히면 가로대 두 줄
      const posts: Box[] = alongX
        ? [
            [0, 5, 7, 2, 16, 9],
            [14, 5, 7, 16, 16, 9],
          ]
        : [
            [7, 5, 0, 9, 16, 2],
            [7, 5, 14, 9, 16, 16],
          ];
      if (open) {
        const [, fz] = FRONT[dir]!;
        const back = alongX ? (fz > 0 ? [0, 7] : [9, 16]) : fx > 0 ? [0, 7] : [9, 16];
        if (alongX)
          return [
            ...posts,
            [0, 6, back[0]!, 2, 9, back[1]!],
            [0, 12, back[0]!, 2, 15, back[1]!],
            [14, 6, back[0]!, 16, 9, back[1]!],
            [14, 12, back[0]!, 16, 15, back[1]!],
          ];
        return [
          ...posts,
          [back[0]!, 6, 0, back[1]!, 9, 2],
          [back[0]!, 12, 0, back[1]!, 15, 2],
          [back[0]!, 6, 14, back[1]!, 9, 16],
          [back[0]!, 12, 14, back[1]!, 15, 16],
        ];
      }
      return alongX
        ? [...posts, [2, 6, 7, 14, 9, 9], [2, 12, 7, 14, 15, 9], [6, 9, 7, 10, 12, 9]]
        : [...posts, [7, 6, 2, 9, 9, 14], [7, 12, 2, 9, 15, 14], [7, 9, 6, 9, 12, 10]];
    }
    case "door": {
      const open = meta & 4;
      const hingeRight = meta & 16;
      if (!open) return [panel(dir, "back", 3)];
      return [panel(dir, hingeRight ? "left" : "right", 3)];
    }
    case "trapdoor": {
      if (meta & 4) return [panel(dir, "back", 3)];
      return [meta & 8 ? [0, 13, 0, 16, 16, 16] : [0, 0, 0, 16, 3, 16]];
    }
    case "bed":
      return [[0, 3, 0, 16, 9, 16], ...(collision ? [] : bedLegs(dir, !!(meta & 4)))];
    case "rail":
      return collision ? [] : [[0, 0, 0, 16, 1, 16]];
    case "plate":
      return collision ? [] : [[1, 0, 1, 15, 1, 15]];
    case "lantern":
      if (def.key === "bell")
        return [
          [4, 4, 4, 12, 13, 12],
          [3, 3, 3, 13, 5, 13],
          [7, 13, 7, 9, 16, 9],
        ];
      return [
        [5, 0, 5, 11, 7, 11],
        [6, 7, 6, 10, 9, 10],
      ];
    default:
      return null;
  }
}

/** 침대 다리 — 머리 칸은 머리쪽 두 모서리, 발 칸은 발쪽 두 모서리 */
function bedLegs(dir: number, head: boolean): Box[] {
  const [fx, fz] = FRONT[dir]!;
  // 침대는 앞(플레이어 쪽)이 발, 뒤가 머리
  const sx = head ? -fx : fx;
  const sz = head ? -fz : fz;
  const legs: Box[] = [];
  for (const a of [0, 13]) {
    if (sx !== 0) {
      const x0 = sx > 0 ? 13 : 0;
      legs.push([x0, 0, a, x0 + 3, 3, a + 3]);
    } else {
      const z0 = sz > 0 ? 13 : 0;
      legs.push([a, 0, z0, a + 3, 3, z0 + 3]);
    }
  }
  return legs;
}

/** 상자 모양 블록의 면 텍스처 이름과 윗면 회전 (0~3) */
export function shapeTile(def: BlockDef, meta: number, face: number): { tile: string; rot: number } {
  const dir = meta & 3;
  if (def.shape === "door") {
    const w = def.key.replace("_door", "");
    return { tile: face === 2 || face === 3 ? `${w}_trapdoor` : meta & 8 ? `${w}_door_top` : `${w}_door_bottom`, rot: 0 };
  }
  if (def.shape === "bed") {
    const c = def.key.replace("_bed", "");
    const head = meta & 4;
    if (face === 2) return { tile: head ? `${c}_bed_head_top` : `${c}_bed_foot_top`, rot: BED_ROT[dir]! };
    if (face === 3) return { tile: "oak_planks", rot: 0 };
    return { tile: `${c}_bed_side`, rot: 0 };
  }
  if (def.shape === "rail") return { tile: "rail", rot: meta & 1 ? 1 : 0 };
  if (def.key === "lantern") return { tile: face === 2 || face === 3 ? "lantern_top" : "lantern_side", rot: 0 };
  if (def.key === "bell") return { tile: "bell_body", rot: 0 };
  return { tile: def.faces[face]!, rot: 0 };
}
/** 침대 윗면 텍스처(머리가 위쪽으로 그려짐)를 방향에 맞게 돌린다 */
const BED_ROT = [0, 2, 3, 1];

/** 아틀라스에 꼭 넣어야 하는 추가 타일 */
export const SHAPE_TILES = [
  "oak_door_top",
  "oak_door_bottom",
  "spruce_door_top",
  "spruce_door_bottom",
  "red_bed_head_top",
  "red_bed_foot_top",
  "red_bed_side",
  "white_bed_head_top",
  "white_bed_foot_top",
  "white_bed_side",
  "lantern_top",
  "lantern_side",
  "bell_body",
];
