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
 *  - 레일: 0 남북 · 1 동서 · 2~5 오르막(+x −x −z +z) · 6~9 굽은 길 | 16 전동 레일 켜짐
 *  - 차원문: 1 x 방향으로 펼침 · 2 z 방향
 *  - 레드스톤 가루: 신호 세기 0~15
 *  - 레버 · 버튼: 붙은 면 0~3 벽(앞 방향) · 4 바닥 · 5 천장 | 8 켜짐
 *  - 중계기: 방향 | 지연(0~3)<<2 | 16 켜짐 (방향은 입력 쪽, 출력은 반대)
 *  - 피스톤: 방향 0~5 (+z −z +x −x +y −y) | 8 밀어냄 (머리는 | 8 끈끈이)
 *  - 엔드 차원문 틀: 방향 | 4 엔더의 눈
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

export const BOX_SHAPES = new Set([
  "slab",
  "stairs",
  "fence",
  "pane",
  "gate",
  "door",
  "trapdoor",
  "bed",
  "rail",
  "plate",
  "lantern",
  "portal",
  "wire",
  "lever",
  "button",
  "repeater",
  "piston",
  "endportal",
  "model",
]);
export const isBoxShape = (id: number) => BOX_SHAPES.has(BLOCKS[id]?.shape ?? "none");

/** 반 블록 · 계단처럼 꽉 막혀 빛 · 충돌에서 단단한 것 */
export const COLLIDE_SHAPES = new Set(["slab", "stairs", "fence", "pane", "gate", "door", "trapdoor", "bed", "lantern", "repeater", "piston", "model"]);

/** 6방향 (피스톤): +z −z +x −x +y −y */
export const DIR6: readonly (readonly [number, number, number])[] = [
  [0, 0, 1],
  [0, 0, -1],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
];
/** 6방향 → 면 번호 (+x −x +y −y +z −z) */
export const FACE_OF_DIR6 = [4, 5, 0, 1, 2, 3];

/** 6방향 중 d 쪽으로 t 두께인 판 */
function slab6(d: number, t: number): Box {
  const [x, y, z] = DIR6[d]!;
  const lo = x + y + z > 0 ? 16 - t : 0;
  const hi = x + y + z > 0 ? 16 : t;
  if (x) return [lo, 0, 0, hi, 16, 16];
  if (y) return [0, lo, 0, 16, hi, 16];
  return [0, 0, lo, 16, 16, hi];
}
/** d 축을 따라 a~b, 단면은 c~e 인 막대 */
function rod6(d: number, a: number, b: number, c: number, e: number): Box {
  const [x, y, z] = DIR6[d]!;
  const pos = x + y + z > 0;
  const lo = pos ? a : 16 - b;
  const hi = pos ? b : 16 - a;
  if (x) return [lo, c, c, hi, e, e];
  if (y) return [c, lo, c, e, hi, e];
  return [c, c, lo, e, e, hi];
}

/** 바닥에 붙은 모양 (앞 +z) 을 레버 · 버튼이 붙은 면으로 돌린다 */
function attach(b: Box, at: number): Box {
  const [x0, y0, z0, x1, y1, z1] = b;
  if (at === 4) return b;
  if (at === 5) return [x0, 16 - y1, z0, x1, 16 - y0, z1];
  // 벽: 바닥에서의 높이(y) → 벽에서 떨어진 거리, z → 높이
  const [fx, fz] = FRONT[at & 3]!;
  if (fz === 1) return [x0, z0, y0, x1, z1, y1];
  if (fz === -1) return [16 - x1, z0, 16 - y1, 16 - x0, z1, 16 - y0];
  if (fx === 1) return [y0, z0, 16 - x1, y1, z1, 16 - x0];
  return [16 - y1, z0, x0, 16 - y0, z1, x1];
}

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
    case "rail": {
      if (collision) return [];
      const r = meta & 15;
      if (r >= 2 && r <= 5) {
        // 오르막은 계단처럼 네 조각으로 그린다
        const out: Box[] = [];
        for (let i = 0; i < 4; i++) {
          const y0 = i * 4;
          if (r === 2) out.push([i * 4, y0, 0, i * 4 + 4, y0 + 1, 16]);
          else if (r === 3) out.push([12 - i * 4, y0, 0, 16 - i * 4, y0 + 1, 16]);
          else if (r === 4) out.push([0, y0, 12 - i * 4, 16, y0 + 1, 16 - i * 4]);
          else out.push([0, y0, i * 4, 16, y0 + 1, i * 4 + 4]);
        }
        return out;
      }
      return [[0, 0, 0, 16, 1, 16]];
    }
    case "portal":
      return [(meta & 3) === 2 ? [6, 0, 0, 10, 16, 16] : [0, 0, 6, 16, 16, 10]];
    case "endportal":
      return collision ? [] : [[0, 11, 0, 16, 12, 16]];
    case "wire":
      return collision ? [] : [[0, 0, 0, 16, 1, 16]];
    case "lever": {
      if (collision) return [];
      const at = meta & 7;
      const on = meta & 8;
      return [attach([5, 0, 4, 11, 3, 12], at), attach(on ? [7, 3, 9, 9, 10, 11] : [7, 3, 5, 9, 10, 7], at)];
    }
    case "button":
      if (collision) return [];
      return [attach([5, 0, 6, 11, meta & 8 ? 1 : 2, 10], meta & 7)];
    case "repeater": {
      if (collision) return [[0, 0, 0, 16, 2, 16]];
      const [fx, fz] = FRONT[dir]!;
      // 입력 쪽(앞) 횃불은 지연에 따라 움직이고, 출력 쪽 횃불은 고정
      const delay = (meta >> 2) & 3;
      const at = (d: number): Box => {
        const cx = 8 + fx * d;
        const cz = 8 + fz * d;
        return [cx - 1, 2, cz - 1, cx + 1, 7, cz + 1];
      };
      return [[0, 0, 0, 16, 2, 16], at(-5), at(1 + delay * 2)];
    }
    case "piston": {
      const d = meta & 7;
      if (d > 5) return [FULL];
      if (def.key === "piston_head") return [slab6(d, 4), rod6(d ^ 1, 4, 16, 6, 10)].map(clip);
      if (!(meta & 8)) return [FULL];
      return [slab6(d ^ 1, 12)];
    }
    case "model":
      if (def.key === "end_portal_frame" && meta & 4 && !collision) return [[0, 0, 0, 16, 13, 16], [4, 13, 4, 12, 16, 12]];
      return (def.boxes ?? [[0, 0, 0, 16, 16, 16]]) as unknown as Box[];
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

/** 칸 밖으로 나간 상자는 잘라 낸다 */
function clip(b: Box): Box {
  const c = (v: number) => Math.max(0, Math.min(16, v));
  return [c(b[0]), c(b[1]), c(b[2]), c(b[3]), c(b[4]), c(b[5])];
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
export function shapeTile(def: BlockDef, meta: number, face: number, box = 0): { tile: string; rot: number } {
  const dir = meta & 3;
  switch (def.shape) {
    case "rail":
      if (def.key === "powered_rail") return { tile: meta & 16 ? "powered_rail_on" : "powered_rail", rot: (meta & 15) === 1 || (meta & 15) === 2 || (meta & 15) === 3 ? 1 : 0 };
      if ((meta & 15) >= 6) return { tile: "rail_corner", rot: (meta & 15) - 6 };
      return { tile: "rail", rot: (meta & 15) === 1 || (meta & 15) === 2 || (meta & 15) === 3 ? 1 : 0 };
    case "wire":
      return { tile: `redstone_dust_${Math.min(3, Math.ceil((meta & 15) / 5))}`, rot: 0 };
    case "repeater":
      if (box === 0) return { tile: face === 2 ? (meta & 16 ? "repeater_on" : "repeater") : "smooth_stone", rot: face === 2 ? BED_ROT[dir]! : 0 };
      return { tile: meta & 16 ? "redstone_torch_tip" : "redstone_torch_off_tip", rot: 0 };
    case "lever":
      return { tile: box === 0 ? "cobblestone" : "lever_handle", rot: 0 };
    case "piston": {
      const d = meta & 7;
      const front = FACE_OF_DIR6[d];
      const back = FACE_OF_DIR6[d ^ 1];
      const sticky = def.key === "sticky_piston" || (def.key === "piston_head" && meta & 8);
      if (def.key === "piston_head") {
        if (box === 0 && face === front) return { tile: sticky ? "piston_top_sticky" : "piston_top", rot: 0 };
        return { tile: box === 0 ? "piston_top" : "piston_side", rot: 0 };
      }
      if (face === front) return { tile: meta & 8 ? "piston_inner" : sticky ? "piston_top_sticky" : "piston_top", rot: 0 };
      if (face === back) return { tile: "piston_bottom", rot: 0 };
      return { tile: "piston_side", rot: 0 };
    }
    case "portal":
      return { tile: "nether_portal", rot: 0 };
    case "endportal":
      return { tile: "end_portal", rot: 0 };
    case "model":
      if (def.key === "end_portal_frame" && box === 1) return { tile: face === 2 ? "end_portal_frame_eye" : "end_portal_frame_eye_side", rot: 0 };
      if (def.key === "lectern" && face === 2) return { tile: "lectern_top", rot: BED_ROT[dir]! };
      if (def.key === "lectern" && box === 1) return { tile: "lectern_front", rot: 0 };
      if (def.key === "grindstone" && box === 0) return { tile: face === 2 || face === 3 ? "grindstone_round" : "grindstone_side", rot: 0 };
      if (def.key === "grindstone") return { tile: "grindstone_leg", rot: 0 };
      if (def.key === "stonecutter" && box === 1) return { tile: "stonecutter_saw", rot: 0 };
      if (def.key === "cauldron" && box === 0) return { tile: "cauldron_inner", rot: 0 };
      if (def.key === "brewing_stand" && box > 0) return { tile: box < 4 ? "brewing_stand_base" : "glass", rot: 0 };
      break;
  }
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
  "rail_corner",
  "powered_rail_on",
  "redstone_dust_0",
  "redstone_dust_1",
  "redstone_dust_2",
  "redstone_dust_3",
  "repeater_on",
  "redstone_torch_tip",
  "redstone_torch_off_tip",
  "lever_handle",
  "piston_top",
  "piston_top_sticky",
  "piston_inner",
  "piston_bottom",
  "end_portal_frame_eye",
  "end_portal_frame_eye_side",
  "lectern_front",
  "grindstone_round",
  "grindstone_leg",
  "stonecutter_saw",
  "cauldron_inner",
  "brewing_stand_base",
  "nether_wart_stage0",
  "nether_wart_stage1",
  "nether_wart_stage2",
];
