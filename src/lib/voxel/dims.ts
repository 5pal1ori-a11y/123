/**
 * 네더 · 엔드 차원.
 * 세 차원은 한 월드 안의 서로 멀리 떨어진 x 구역에 있다 (오버월드 |x| < 20000 · 네더 x ≈ +40000 · 엔드 x ≈ −40000).
 * 그래서 블록 편집 · 멀티 서버 저장 · 청크 관리는 그대로 쓰고, 하늘 · 몹 · 규칙만 차원에 따라 바꾼다.
 */

import { B, bid } from "./blocks";
import { hash3, mulberry32, Simplex } from "./noise";
import { Build } from "./structures";
import { CS, H, idx, type ChunkData } from "./worldgen";

export type Dim = "overworld" | "nether" | "end";
export const NETHER_OX = 40000;
export const END_OX = -40000;
/** 오버월드 세계 경계 · 다른 차원의 경계 (중심에서) */
export const WORLD_BORDER = 20000;
export const DIM_BORDER = 9000;
export const LAVA_SEA = 31;

export const dimOf = (x: number): Dim => (x > 25000 ? "nether" : x < -25000 ? "end" : "overworld");
export const DIM_NAME: Record<Dim, string> = { overworld: "오버월드", nether: "네더", end: "디 엔드" };

/** 오버월드 ↔ 네더 좌표 (1:8) */
export const toNether = (x: number, z: number): [number, number] => [NETHER_OX + x / 8, z / 8];
export const toOverworld = (x: number, z: number): [number, number] => [(x - NETHER_OX) * 8, z * 8];

const ID = {
  bricks: bid("nether_bricks"),
  fence: bid("nether_brick_fence"),
  stairs: bid("nether_brick_stairs"),
  quartz: bid("nether_quartz_ore"),
  magma: bid("magma_block"),
  obsidian: bid("obsidian"),
  ironBars: bid("iron_bars"),
};

const filler = (blocks: Uint8Array) => {
  const biomes = new Uint8Array(CS * CS);
  return { biomes, grass: new Uint32Array(CS * CS).fill(0xbfb755), foliage: new Uint32Array(CS * CS).fill(0xaea42a), blocks };
};

/* ───────────── 네더 ───────────── */

export class NetherGen {
  private n1: Simplex;
  private n2: Simplex;
  private nPatch: Simplex;
  private cache = new Map<string, Build | null>();

  constructor(readonly seed: number) {
    this.n1 = new Simplex((seed ^ 0x6e7468) >>> 0);
    this.n2 = new Simplex((seed ^ 0x2b1f33) >>> 0);
    this.nPatch = new Simplex((seed ^ 0x51a7) >>> 0);
  }

  /** 지형 밀도 (> 0 이면 네더랙) */
  density(x: number, y: number, z: number) {
    let d = this.n1.fbm3(x / 90, y / 42, z / 90, 3) + this.n2.noise3(x / 26, y / 18, z / 26) * 0.32 - 0.02;
    if (y < 26) d += ((26 - y) / 26) * 1.6;
    if (y > 98) d += ((y - 98) / 26) * 1.9;
    return d;
  }

  solid(x: number, y: number, z: number) {
    if (y <= 0 || y >= H - 1) return true;
    return this.density(x, y, z) > 0;
  }

  generate(cx: number, cz: number): ChunkData {
    const blocks = new Uint8Array(CS * CS * H);
    const meta = new Uint8Array(CS * CS * H);
    const bx = cx * CS;
    const bz = cz * CS;
    /* 4×8×4 격자로 밀도를 재고 사이는 보간한다 */
    const NX = 5;
    const NY = H / 8 + 1;
    const grid = new Float32Array(NX * NY * NX);
    const g = (i: number, j: number, k: number) => (j * NX + k) * NX + i;
    for (let j = 0; j < NY; j++) for (let k = 0; k < NX; k++) for (let i = 0; i < NX; i++) grid[g(i, j, k)] = this.density(bx + i * 4, j * 8, bz + k * 4);
    for (let y = 0; y < H; y++) {
      const j = y >> 3;
      const ty = (y & 7) / 8;
      for (let z = 0; z < CS; z++) {
        const k = z >> 2;
        const tz = (z & 3) / 4;
        for (let x = 0; x < CS; x++) {
          const i = x >> 2;
          const tx = (x & 3) / 4;
          const c00 = grid[g(i, j, k)]! + (grid[g(i + 1, j, k)]! - grid[g(i, j, k)]!) * tx;
          const c10 = grid[g(i, j + 1, k)]! + (grid[g(i + 1, j + 1, k)]! - grid[g(i, j + 1, k)]!) * tx;
          const c01 = grid[g(i, j, k + 1)]! + (grid[g(i + 1, j, k + 1)]! - grid[g(i, j, k + 1)]!) * tx;
          const c11 = grid[g(i, j + 1, k + 1)]! + (grid[g(i + 1, j + 1, k + 1)]! - grid[g(i, j + 1, k + 1)]!) * tx;
          const c0 = c00 + (c10 - c00) * ty;
          const c1 = c01 + (c11 - c01) * ty;
          const d = c0 + (c1 - c0) * tz;
          const wx = bx + x;
          const wz = bz + z;
          let id = 0;
          if (y === 0 || y === H - 1) id = B.bedrock;
          else if (y < 5 && hash3(this.seed, wx, y, wz) < 1 - y / 5) id = B.bedrock;
          else if (y > H - 6 && hash3(this.seed, wx, y, wz) < (y - (H - 6)) / 5) id = B.bedrock;
          else if (d > 0) id = B.netherrack;
          else if (y <= LAVA_SEA) id = B.lava;
          blocks[idx(x, y, z)] = id;
        }
      }
    }
    this.decorate(blocks, cx, cz);
    const out = { loot: [] as NonNullable<ChunkData["loot"]>, spawners: [] as NonNullable<ChunkData["spawners"]> };
    this.fortresses(blocks, meta, cx, cz, out);
    return { cx, cz, meta, animals: [], loot: out.loot, spawners: out.spawners, ...filler(blocks) };
  }

  private decorate(blocks: Uint8Array, cx: number, cz: number) {
    const bx = cx * CS;
    const bz = cz * CS;
    const r = mulberry32((this.seed ^ Math.imul(cx, 0x51ed27) ^ Math.imul(cz, 0x2c9277) ^ 0x4e7) >>> 0);
    /* 영혼 모래 · 자갈 바닥 */
    for (let z = 0; z < CS; z++)
      for (let x = 0; x < CS; x++) {
        const wx = bx + x;
        const wz = bz + z;
        const soul = this.nPatch.noise2(wx / 24, wz / 24) > 0.32;
        const gravel = this.nPatch.noise2(wx / 18 + 100, wz / 18) > 0.55;
        if (!soul && !gravel) continue;
        for (let y = LAVA_SEA - 2; y < 44; y++) {
          const i = idx(x, y, z);
          if (blocks[i] !== B.netherrack || blocks[idx(x, y + 1, z)] !== 0) continue;
          for (let d = 0; d < 3; d++) if (blocks[idx(x, y - d, z)] === B.netherrack) blocks[idx(x, y - d, z)] = soul ? B.soulSand : B.gravel;
        }
      }
    /* 천장에 매달린 발광석 */
    for (let t = 0; t < 3; t++) {
      const x = 2 + Math.floor(r() * 12);
      const z = 2 + Math.floor(r() * 12);
      if (r() < 0.35) continue;
      for (let y = H - 8; y > 40; y--) {
        if (blocks[idx(x, y, z)] !== 0 || blocks[idx(x, y + 1, z)] !== B.netherrack) continue;
        const len = 3 + Math.floor(r() * 5);
        for (let dy = 0; dy < len; dy++) {
          const rad = Math.max(0, 2 - dy * 0.4);
          for (let dz = -2; dz <= 2; dz++)
            for (let dx = -2; dx <= 2; dx++) {
              if (Math.hypot(dx, dz) > rad + 0.3 || r() < 0.3) continue;
              const i = idx(x + dx, y - dy, z + dz);
              if (blocks[i] === 0) blocks[i] = B.glowstone;
            }
        }
        break;
      }
    }
    /* 석영 광석 */
    for (let t = 0; t < 16; t++) {
      let x = Math.floor(r() * CS);
      let y = 10 + Math.floor(r() * 108);
      let z = Math.floor(r() * CS);
      const n = 3 + Math.floor(r() * 6);
      for (let k = 0; k < n; k++) {
        const i = idx(x, y, z);
        if (blocks[i] === B.netherrack) blocks[i] = ID.quartz;
        x = Math.max(0, Math.min(15, x + Math.floor(r() * 3) - 1));
        y = Math.max(1, Math.min(H - 2, y + Math.floor(r() * 3) - 1));
        z = Math.max(0, Math.min(15, z + Math.floor(r() * 3) - 1));
      }
    }
    /* 용암 바다 가 마그마 블록 */
    for (let t = 0; t < 8; t++) {
      const x = Math.floor(r() * CS);
      const z = Math.floor(r() * CS);
      const y = LAVA_SEA - 3 + Math.floor(r() * 8);
      const i = idx(x, y, z);
      if (blocks[i] === B.netherrack) blocks[i] = ID.magma;
    }
  }

  /* ───── 네더 요새 ───── */

  private start(rx: number, rz: number) {
    const r = mulberry32((this.seed ^ Math.imul(rx, 341873128) ^ Math.imul(rz, 132897987) ^ 30084232) >>> 0);
    const cx = rx * 20 + Math.floor(r() * 14);
    const cz = rz * 20 + Math.floor(r() * 14);
    return { x: cx * CS + 8, z: cz * CS + 8, r };
  }

  private fortress(rx: number, rz: number) {
    const key = `${rx},${rz}`;
    if (this.cache.has(key)) return this.cache.get(key)!;
    const s = this.start(rx, rz);
    let b: Build | null = null;
    if (s.r() < 0.7) b = this.buildFortress(s.x, s.z, s.r);
    this.cache.set(key, b);
    if (this.cache.size > 32) this.cache.delete(this.cache.keys().next().value!);
    return b;
  }

  /** 가장 가까운 요새 중심 (몹 생성용) */
  fortressNear(x: number, z: number): Build | null {
    const rx = Math.floor(x / CS / 20);
    const rz = Math.floor(z / CS / 20);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const b = this.fortress(rx + dx, rz + dz);
        if (b && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return b;
      }
    return null;
  }

  private fortresses(blocks: Uint8Array, meta: Uint8Array, cx: number, cz: number, out: { loot: NonNullable<ChunkData["loot"]>; spawners: NonNullable<ChunkData["spawners"]> }) {
    const rx0 = Math.floor((cx - 6) / 20);
    const rx1 = Math.floor((cx + 6) / 20);
    const rz0 = Math.floor((cz - 6) / 20);
    const rz1 = Math.floor((cz + 6) / 20);
    const k = `${cx},${cz}`;
    for (let rz = rz0; rz <= rz1; rz++)
      for (let rx = rx0; rx <= rx1; rx++) {
        const s = this.start(rx, rz);
        if (Math.abs(Math.floor(s.x / CS) - cx) > 5 || Math.abs(Math.floor(s.z / CS) - cz) > 5) continue;
        const b = this.fortress(rx, rz);
        if (!b) continue;
        stamp(b, k, blocks, meta, cx, cz);
        out.loot.push(...(b.loot.get(k) ?? []));
        out.spawners.push(...(b.spawners.get(k) ?? []));
      }
  }

  private buildFortress(X: number, Z: number, r: () => number): Build {
    const b = new Build();
    const Y = 52 + Math.floor(r() * 18);
    const support = (x: number, z: number) => {
      for (let y = Y - 2; y > LAVA_SEA - 6; y--) {
        if (this.solid(x, y, z)) break;
        b.set(x, y, z, ID.bricks);
      }
    };
    /** 축을 따라 (along) a0~a1 · 가로 −2~2 인 다리. enclosed 면 지붕 · 벽이 있는 복도 */
    const span = (axis: "x" | "z", a0: number, a1: number, c: number, enclosed: boolean) => {
      const at = (t: number, w: number): [number, number] => (axis === "x" ? [t, c + w] : [c + w, t]);
      for (let t = Math.min(a0, a1); t <= Math.max(a0, a1); t++) {
        for (let w = -2; w <= 2; w++) {
          const [x, z] = at(t, w);
          b.set(x, Y, z, ID.bricks);
          b.set(x, Y - 1, z, ID.bricks);
          const edge = Math.abs(w) === 2;
          for (let y = Y + 1; y <= Y + 4; y++) {
            if (enclosed) {
              if (edge) b.set(x, y, z, y === Y + 2 && t % 3 === 0 ? ID.fence : ID.bricks);
              else b.set(x, y, z, 0);
            } else if (edge) {
              if (y === Y + 1) b.set(x, y, z, ID.bricks);
              else if (y === Y + 2 && t % 2 === 0) b.set(x, y, z, ID.fence);
              else b.set(x, y, z, 0);
            } else b.set(x, y, z, 0);
          }
          if (enclosed) b.set(x, Y + 5, z, ID.bricks);
        }
        if (t % 9 === 0)
          for (let w = -1; w <= 1; w++) {
            const [x, z] = at(t, w);
            support(x, z);
          }
      }
    };
    /** 방 (−n~n 정사각형, 높이 h) */
    const room = (cx: number, cz: number, n: number, h: number) => {
      for (let dz = -n; dz <= n; dz++)
        for (let dx = -n; dx <= n; dx++) {
          const x = cx + dx;
          const z = cz + dz;
          const wall = Math.abs(dx) === n || Math.abs(dz) === n;
          b.set(x, Y, z, ID.bricks);
          b.set(x, Y - 1, z, ID.bricks);
          for (let y = Y + 1; y < Y + h; y++) b.set(x, y, z, wall ? (y === Y + 3 && (dx + dz) % 3 === 0 ? ID.fence : ID.bricks) : 0);
          b.set(x, Y + h, z, ID.bricks);
          if ((Math.abs(dx) === n && Math.abs(dz) === n) || (dx === 0 && dz === 0)) support(x, z);
        }
    };
    const door = (x: number, z: number, alongX: boolean) => {
      for (let w = -1; w <= 1; w++) for (let y = Y + 1; y <= Y + 3; y++) b.set(alongX ? x : x + w, y, alongX ? z + w : z, 0);
    };

    /* 가운데 방 + 네 갈래 */
    room(X, Z, 5, 6);
    span("x", X + 6, X + 38, Z, false);
    span("x", X - 6, X - 22, Z, true);
    span("z", Z + 6, Z + 30, X, false);
    span("z", Z - 6, Z - 26, X, true);
    door(X + 5, Z, true);
    door(X - 5, Z, true);
    door(X, Z + 5, false);
    door(X, Z - 5, false);

    /* 블레이즈 생성기 단 (+x 끝) */
    const PX = X + 43;
    for (let dz = -5; dz <= 5; dz++)
      for (let dx = -5; dx <= 5; dx++) {
        const x = PX + dx;
        const z = Z + dz;
        b.set(x, Y, z, ID.bricks);
        b.set(x, Y - 1, z, ID.bricks);
        for (let y = Y + 1; y <= Y + 5; y++) b.set(x, y, z, 0);
        const edge = Math.abs(dx) === 5 || Math.abs(dz) === 5;
        if (edge) b.set(x, Y + 1, z, ID.fence);
        if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) b.set(x, Y + 1, z, ID.bricks);
        if (Math.abs(dx) === 2 && Math.abs(dz) <= 1) b.set(x, Y + 1, z, ID.stairs, dx > 0 ? 3 : 2);
        if (Math.abs(dz) === 2 && Math.abs(dx) <= 1) b.set(x, Y + 1, z, ID.stairs, dz > 0 ? 1 : 0);
        if ((Math.abs(dx) === 5 && Math.abs(dz) === 5) || (dx === 0 && dz === 0)) support(x, z);
      }
    for (let w = -1; w <= 1; w++) b.set(PX - 5, Y + 1, Z + w, 0);
    b.spawner(PX, Y + 2, Z, 4);

    /* 네더 사마귀 방 (−x 끝) */
    const WX = X - 29;
    room(WX, Z, 7, 7);
    door(WX + 7, Z, true);
    for (let dz = -5; dz <= 5; dz++)
      for (let dx = -5; dx <= 5; dx++) {
        if (Math.abs(dz) <= 1) continue;
        const x = WX + dx;
        const z = Z + dz;
        if (Math.abs(dz) === 5 || Math.abs(dx) === 5) {
          b.set(x, Y + 1, z, ID.stairs, Math.abs(dz) === 5 ? (dz > 0 ? 1 : 0) : dx > 0 ? 3 : 2);
          continue;
        }
        b.set(x, Y, z, B.soulSand);
        b.set(x, Y + 1, z, B.netherWart, Math.floor(r() * 4));
      }
    b.chest(WX - 6, Y + 1, Z, 2, "nether_fortress");

    /* 보물 상자 (−z 복도 끝 · +z 다리 끝) */
    b.chest(X + 1, Y + 1, Z - 25, 0, "nether_fortress");
    b.chest(X - 1, Y + 1, Z + 30, 1, "nether_fortress");
    /* +z 다리 끝 망루 */
    room(X, Z + 34, 3, 5);
    door(X, Z + 31, false);
    return b;
  }
}

/** Build 의 한 청크 몫을 블록 배열에 쓴다 */
function stamp(b: Build, k: string, blocks: Uint8Array, meta: Uint8Array, cx: number, cz: number) {
  const cells = b.cells.get(k);
  if (!cells) return;
  const bx = cx * CS;
  const bz = cz * CS;
  for (let i = 0; i < cells.length; i += 5) {
    const j = idx(cells[i]! - bx, cells[i + 1]!, cells[i + 2]! - bz);
    blocks[j] = cells[i + 3]!;
    meta[j] = cells[i + 4]!;
  }
}

/* ───────────── 엔드 ───────────── */

export type EndPillar = { x: number; z: number; h: number; r: number; caged: boolean };
export const END_ISLAND_R = 96;
export const END_TOP = 62;

export class EndGen {
  private n: Simplex;
  readonly pillars: EndPillar[];
  /** 출구 차원문 바닥 높이 */
  readonly portalY: number;

  constructor(readonly seed: number) {
    this.n = new Simplex((seed ^ 0xe7d) >>> 0);
    const r = mulberry32((seed ^ 0xe7d2) >>> 0);
    const order = Array.from({ length: 10 }, (_, i) => i).sort(() => r() - 0.5);
    this.pillars = order.map((k, i) => {
      const a = (i / 10) * Math.PI * 2;
      return { x: END_OX + Math.round(Math.cos(a) * 42), z: Math.round(Math.sin(a) * 42), h: 76 + k * 3, r: 2 + Math.floor(k / 3), caged: k === 1 || k === 2 };
    });
    this.portalY = this.top(END_OX, 0);
  }

  /** 섬 윗면 높이 (섬이 아니면 −1) */
  top(x: number, z: number) {
    const dx = x - END_OX;
    const d = Math.hypot(dx, z);
    const edge = END_ISLAND_R * (1 + this.n.noise2(Math.atan2(z, dx) * 2, 0.5) * 0.12);
    if (d > edge) return -1;
    const t = d / edge;
    return Math.round(END_TOP + this.n.noise2(x / 40, z / 40) * 2 - t * t * 4);
  }
  bottom(x: number, z: number) {
    const dx = x - END_OX;
    const d = Math.hypot(dx, z);
    const t = Math.min(1, d / END_ISLAND_R);
    return Math.round(END_TOP - (1 - t * t) * 38 * (0.85 + this.n.noise2(x / 30 + 50, z / 30) * 0.2) - 1);
  }

  generate(cx: number, cz: number): ChunkData {
    const blocks = new Uint8Array(CS * CS * H);
    const meta = new Uint8Array(CS * CS * H);
    const bx = cx * CS;
    const bz = cz * CS;
    for (let z = 0; z < CS; z++)
      for (let x = 0; x < CS; x++) {
        const wx = bx + x;
        const wz = bz + z;
        const top = this.top(wx, wz);
        if (top < 0) continue;
        const bot = Math.max(1, this.bottom(wx, wz));
        for (let y = bot; y <= top; y++) blocks[idx(x, y, z)] = B.endStone;
      }
    /* 흑요석 기둥 */
    for (const p of this.pillars) {
      if (p.x + p.r + 3 < bx || p.x - p.r - 3 >= bx + CS || p.z + p.r + 3 < bz || p.z - p.r - 3 >= bz + CS) continue;
      for (let z = 0; z < CS; z++)
        for (let x = 0; x < CS; x++) {
          const wx = bx + x;
          const wz = bz + z;
          const d = Math.hypot(wx - p.x, wz - p.z);
          if (d <= p.r + 0.5) for (let y = END_TOP - 12; y <= p.h; y++) blocks[idx(x, y, z)] = ID.obsidian;
          if (wx === p.x && wz === p.z) blocks[idx(x, p.h + 1, z)] = B.bedrock;
          if (p.caged) {
            const ax = Math.abs(wx - p.x);
            const az = Math.abs(wz - p.z);
            if (ax <= 2 && az <= 2)
              for (let y = p.h + 1; y <= p.h + 4; y++) {
                const side = ax === 2 || az === 2;
                if (side || y === p.h + 4) blocks[idx(x, y, z)] = ID.ironBars;
              }
          }
        }
    }
    /* 출구 차원문 (드래곤을 잡으면 열린다) */
    const py = this.portalY;
    for (let z = 0; z < CS; z++)
      for (let x = 0; x < CS; x++) {
        const dx = bx + x - END_OX;
        const dz = bz + z;
        const d = Math.hypot(dx, dz);
        if (d > 3.6) continue;
        blocks[idx(x, py, z)] = B.bedrock;
        if (d > 2.5) blocks[idx(x, py + 1, z)] = B.bedrock;
        else blocks[idx(x, py + 1, z)] = 0;
        for (let y = py + 2; y < py + 6; y++) if (blocks[idx(x, y, z)] === B.endStone) blocks[idx(x, y, z)] = 0;
        if (dx === 0 && dz === 0) for (let y = py + 1; y <= py + 4; y++) blocks[idx(x, y, z)] = B.bedrock;
        if (Math.abs(dx) + Math.abs(dz) === 1) {
          blocks[idx(x, py + 3, z)] = B.torch;
          meta[idx(x, py + 3, z)] = dz === 1 ? 1 : dz === -1 ? 2 : dx === 1 ? 3 : 4;
        }
      }
    return { cx, cz, meta, animals: [], ...filler(blocks) };
  }

  /** 출구 차원문 칸들 */
  portalCells(): [number, number, number][] {
    const out: [number, number, number][] = [];
    for (let dz = -2; dz <= 2; dz++)
      for (let dx = -2; dx <= 2; dx++) if (Math.hypot(dx, dz) <= 2.5 && (dx || dz)) out.push([END_OX + dx, this.portalY + 1, dz]);
    return out;
  }
}
