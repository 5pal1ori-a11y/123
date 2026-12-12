/**
 * 레드스톤 회로 — 레드스톤 가루(세기 0~15), 레드스톤 횃불(NOT), 레버 · 버튼 · 압력판 · 레드스톤 블록(전원),
 * 중계기(지연 · 한 방향), 그리고 받는 쪽(조명 · 문 · 피스톤 · TNT · 소리 블록 · 전동 레일).
 *
 * 블록이 바뀌면 그 주변 회로를 모아 0.1초(1 레드스톤 틱)마다 다시 계산한다.
 * 횃불 · 중계기는 다음 틱 이후에 바뀌므로 클럭 회로도 무한 반복 없이 돈다.
 */

import { B, BLOCKS } from "@/lib/voxel/blocks";
import { FRONT } from "@/lib/voxel/shapes";

export type RedstoneWorld = {
  get(x: number, y: number, z: number): number;
  getMeta(x: number, y: number, z: number): number;
  set(x: number, y: number, z: number, id: number, meta: number): void;
  /** 받는 쪽 블록 동작 (문 열기 · 피스톤 · TNT …). 블록을 바꿨으면 true */
  actuate(x: number, y: number, z: number, on: boolean): void;
  /** 압력판이 눌려 있는지 */
  plateDown(x: number, y: number, z: number): boolean;
};

const DIRS6 = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;
const H4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const K = (x: number, y: number, z: number) => `${x},${y},${z}`;
const P = (k: string) => k.split(",").map(Number) as [number, number, number];

/** 받는 쪽: 신호에 따라 동작하는 블록 */
const CONSUMER = new Set<number>();
for (const b of BLOCKS) {
  if (b.shape === "door" || b.shape === "trapdoor" || b.shape === "gate") CONSUMER.add(b.id);
}
for (const id of [B.lamp, B.litLamp, B.piston, B.sticky, B.tnt, B.noteBlock, B.poweredRail]) CONSUMER.add(id);

const COMPONENT = new Set<number>([B.wire, B.rTorch, B.rTorchOff, B.lever, B.button, B.repeater, B.redstoneBlock, B.plate, ...CONSUMER]);

export class Redstone {
  private dirtyCells = new Set<string>();
  /** 다음에 바뀔 횃불 · 중계기: 키 → 남은 틱 */
  private pending = new Map<string, { ticks: number; apply: () => void }>();
  /** 소리 블록 · TNT 처럼 켜지는 순간만 동작하는 것의 이전 상태 */
  private lastOn = new Map<string, boolean>();
  private acc = 0;
  /** 버튼: 키 → 남은 초 */
  readonly buttons = new Map<string, number>();

  constructor(private w: RedstoneWorld) {}

  static isComponent(id: number) {
    return COMPONENT.has(id);
  }

  dirty(x: number, y: number, z: number) {
    this.dirtyCells.add(K(x, y, z));
  }

  pressButton(x: number, y: number, z: number) {
    const m = this.w.getMeta(x, y, z);
    if (m & 8) return;
    this.w.set(x, y, z, B.button, m | 8);
    this.buttons.set(K(x, y, z), 1);
    this.dirtyAround(x, y, z);
  }

  private dirtyAround(x: number, y: number, z: number) {
    this.dirty(x, y, z);
    for (const [dx, dy, dz] of DIRS6) this.dirty(x + dx, y + dy, z + dz);
  }

  tick(dt: number) {
    for (const [k, t] of this.buttons) {
      const left = t - dt;
      if (left > 0) {
        this.buttons.set(k, left);
        continue;
      }
      this.buttons.delete(k);
      const [x, y, z] = P(k);
      if (this.w.get(x, y, z) === B.button) this.w.set(x, y, z, B.button, this.w.getMeta(x, y, z) & 7);
      this.dirtyAround(x, y, z);
    }
    this.acc += dt;
    if (this.acc < 0.1) return;
    this.acc = 0;
    for (const [k, p] of [...this.pending]) {
      p.ticks--;
      if (p.ticks > 0) continue;
      this.pending.delete(k);
      p.apply();
      const [x, y, z] = P(k);
      this.dirtyAround(x, y, z);
    }
    if (!this.dirtyCells.size) return;
    const seeds = [...this.dirtyCells].map(P);
    this.dirtyCells.clear();
    this.solve(seeds);
  }

  /* ───── 블록 판정 ───── */

  /** 횃불이 붙은 블록 */
  private torchBase(x: number, y: number, z: number, meta: number): [number, number, number] {
    switch (meta) {
      case 1:
        return [x, y, z - 1];
      case 2:
        return [x, y, z + 1];
      case 3:
        return [x - 1, y, z];
      case 4:
        return [x + 1, y, z];
      default:
        return [x, y - 1, z];
    }
  }
  /** 레버 · 버튼이 붙은 블록 */
  private switchBase(x: number, y: number, z: number, meta: number): [number, number, number] {
    const at = meta & 7;
    if (at === 4) return [x, y - 1, z];
    if (at === 5) return [x, y + 1, z];
    const [fx, fz] = FRONT[at & 3]!;
    return [x - fx, y, z - fz];
  }
  /** 중계기 출력 칸 */
  private repeaterOut(x: number, y: number, z: number, meta: number): [number, number, number] {
    const [fx, fz] = FRONT[meta & 3]!;
    return [x - fx, y, z - fz];
  }
  private repeaterIn(x: number, y: number, z: number, meta: number): [number, number, number] {
    const [fx, fz] = FRONT[meta & 3]!;
    return [x + fx, y, z + fz];
  }

  /** 스스로 신호를 내는 전원인지 (레드스톤 가루는 아님) */
  private sourceOn(x: number, y: number, z: number) {
    const id = this.w.get(x, y, z);
    if (id === B.rTorch || id === B.redstoneBlock) return true;
    if (id === B.lever || id === B.button) return (this.w.getMeta(x, y, z) & 8) !== 0;
    if (id === B.plate) return this.w.plateDown(x, y, z);
    return false;
  }

  private solidBlock(id: number) {
    const d = BLOCKS[id]!;
    return d.opaque && d.shape === "cube" && !CONSUMER.has(id) && id !== B.redstoneBlock;
  }

  /** 블록이 강하게 켜졌는지 (레버 · 버튼 · 중계기 · 아래 횃불) */
  private strong(x: number, y: number, z: number) {
    if (!this.solidBlock(this.w.get(x, y, z))) return false;
    for (const [dx, dy, dz] of DIRS6) {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      const id = this.w.get(nx, ny, nz);
      if ((id === B.lever || id === B.button) && this.w.getMeta(nx, ny, nz) & 8) {
        const [bx, by, bz] = this.switchBase(nx, ny, nz, this.w.getMeta(nx, ny, nz));
        if (bx === x && by === y && bz === z) return true;
      }
      if (id === B.repeater) {
        const m = this.w.getMeta(nx, ny, nz);
        if (m & 16) {
          const [ox, oy, oz] = this.repeaterOut(nx, ny, nz, m);
          if (ox === x && oy === y && oz === z) return true;
        }
      }
      if (id === B.rTorch && dy === -1) return true;
      if (id === B.plate && dy === 1 && this.w.plateDown(nx, ny, nz)) return true;
    }
    return false;
  }

  /** 레드스톤 가루가 가리키는 방향들 (연결된 방향 · 연결이 없으면 네 방향) */
  private wireDirs(x: number, y: number, z: number): [number, number][] {
    const out: [number, number][] = [];
    for (const [dx, dz] of H4) {
      const id = this.w.get(x + dx, y, z + dz);
      const below = this.w.get(x + dx, y - 1, z + dz);
      const above = this.w.get(x + dx, y + 1, z + dz);
      if (COMPONENT.has(id) || (id === 0 && below === B.wire) || (above === B.wire && !this.solidBlock(this.w.get(x, y + 1, z)))) out.push([dx, dz]);
    }
    if (out.length === 0) return H4.map(([a, b]) => [a, b] as [number, number]);
    if (out.length === 1) return [out[0]!, [-out[0]![0], -out[0]![1]]];
    return out;
  }

  /** 블록이 (약하게라도) 켜졌는지 */
  private weak(x: number, y: number, z: number, levels: Map<string, number>) {
    if (!this.solidBlock(this.w.get(x, y, z))) return false;
    if (this.strong(x, y, z)) return true;
    if ((levels.get(K(x, y + 1, z)) ?? 0) > 0) return true;
    for (const [dx, dz] of H4) {
      const k = K(x + dx, y, z + dz);
      const lv = levels.get(k) ?? 0;
      if (lv <= 0) continue;
      if (this.wireDirs(x + dx, y, z + dz).some(([a, c]) => a === -dx && c === -dz)) return true;
    }
    return false;
  }

  /** 칸 (x,y,z) 의 받는 쪽이 신호를 받는지 */
  private powered(x: number, y: number, z: number, levels: Map<string, number>, except?: [number, number, number]) {
    for (const [dx, dy, dz] of DIRS6) {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      if (except && except[0] === nx && except[1] === ny && except[2] === nz) continue;
      const id = this.w.get(nx, ny, nz);
      if (id === B.rTorch) {
        const [bx, by, bz] = this.torchBase(nx, ny, nz, this.w.getMeta(nx, ny, nz));
        if (!(bx === x && by === y && bz === z)) return true;
        continue;
      }
      if (this.sourceOn(nx, ny, nz)) return true;
      if (id === B.wire) {
        const lv = levels.get(K(nx, ny, nz)) ?? this.w.getMeta(nx, ny, nz) & 15;
        if (lv > 0 && (dy === 1 || (dy === 0 && this.wireDirs(nx, ny, nz).some(([a, c]) => a === -dx && c === -dz)))) return true;
        continue;
      }
      if (id === B.repeater) {
        const m = this.w.getMeta(nx, ny, nz);
        const [ox, oy, oz] = this.repeaterOut(nx, ny, nz, m);
        if (m & 16 && ox === x && oy === y && oz === z) return true;
        continue;
      }
      if (this.solidBlock(id) && this.weak(nx, ny, nz, levels)) return true;
    }
    return false;
  }

  /* ───── 회로 모으기 · 계산 ───── */

  private solve(seeds: [number, number, number][]) {
    const cells = new Map<string, [number, number, number]>();
    const queue: [number, number, number][] = [];
    const add = (x: number, y: number, z: number) => {
      if (y < 0 || y > 127) return;
      const k = K(x, y, z);
      if (cells.has(k) || cells.size > 3000) return;
      cells.set(k, [x, y, z]);
      queue.push([x, y, z]);
    };
    for (const [x, y, z] of seeds) {
      add(x, y, z);
      for (const [dx, dy, dz] of DIRS6) add(x + dx, y + dy, z + dz);
    }
    while (queue.length) {
      const [x, y, z] = queue.pop()!;
      const id = this.w.get(x, y, z);
      const comp = COMPONENT.has(id);
      if (!comp && !this.solidBlock(id)) continue;
      for (const [dx, dy, dz] of DIRS6) {
        const nx = x + dx;
        const ny = y + dy;
        const nz = z + dz;
        const nid = this.w.get(nx, ny, nz);
        if (COMPONENT.has(nid) || (comp && this.solidBlock(nid))) add(nx, ny, nz);
      }
      if (id === B.wire)
        for (const [dx, dz] of H4) {
          add(x + dx, y + 1, z + dz);
          add(x + dx, y - 1, z + dz);
        }
    }

    /* 1) 레드스톤 가루 세기: 전원에서 퍼지며 한 칸에 1씩 줄어든다 */
    const levels = new Map<string, number>();
    const wires: [number, number, number][] = [];
    for (const [k, c] of cells) if (this.w.get(...c) === B.wire) {
      wires.push(c);
      levels.set(k, 0);
    }
    const heap: [number, number, number, number][] = [];
    for (const [x, y, z] of wires) {
      let src = 0;
      for (const [dx, dy, dz] of DIRS6) {
        const nx = x + dx;
        const ny = y + dy;
        const nz = z + dz;
        const id = this.w.get(nx, ny, nz);
        if (this.sourceOn(nx, ny, nz)) src = 15;
        else if (id === B.repeater) {
          const m = this.w.getMeta(nx, ny, nz);
          const [ox, oy, oz] = this.repeaterOut(nx, ny, nz, m);
          if (m & 16 && ox === x && oy === y && oz === z) src = 15;
        } else if (dy !== 1 && this.strong(nx, ny, nz)) src = 15;
      }
      if (src) {
        levels.set(K(x, y, z), src);
        heap.push([x, y, z, src]);
      }
    }
    while (heap.length) {
      const [x, y, z, lv] = heap.pop()!;
      if (lv <= 1) continue;
      const upOpen = !this.solidBlock(this.w.get(x, y + 1, z));
      for (const [dx, dz] of H4) {
        const cand: [number, number, number][] = [[x + dx, y, z + dz]];
        if (upOpen) cand.push([x + dx, y + 1, z + dz]);
        if (!this.solidBlock(this.w.get(x + dx, y, z + dz))) cand.push([x + dx, y - 1, z + dz]);
        for (const [nx, ny, nz] of cand) {
          const k = K(nx, ny, nz);
          if (!levels.has(k)) continue;
          if (levels.get(k)! >= lv - 1) continue;
          levels.set(k, lv - 1);
          heap.push([nx, ny, nz, lv - 1]);
        }
      }
    }
    for (const [x, y, z] of wires) {
      const lv = levels.get(K(x, y, z))!;
      if ((this.w.getMeta(x, y, z) & 15) !== lv) this.w.set(x, y, z, B.wire, lv);
    }

    /* 2) 횃불 · 중계기 (다음 틱에 바뀐다) · 3) 받는 쪽 */
    for (const [k, [x, y, z]] of cells) {
      const id = this.w.get(x, y, z);
      if (id === B.rTorch || id === B.rTorchOff) {
        const m = this.w.getMeta(x, y, z);
        const [bx, by, bz] = this.torchBase(x, y, z, m);
        const off = this.weak(bx, by, bz, levels);
        const want = off ? B.rTorchOff : B.rTorch;
        if (want !== id && !this.pending.has(k))
          this.pending.set(k, {
            ticks: 1,
            apply: () => {
              const cur = this.w.get(x, y, z);
              if (cur === B.rTorch || cur === B.rTorchOff) this.w.set(x, y, z, want, m);
            },
          });
        continue;
      }
      if (id === B.repeater) {
        const m = this.w.getMeta(x, y, z);
        const [ix, iy, iz] = this.repeaterIn(x, y, z, m);
        const iid = this.w.get(ix, iy, iz);
        let on = this.sourceOn(ix, iy, iz) || (iid === B.wire && (levels.get(K(ix, iy, iz)) ?? this.w.getMeta(ix, iy, iz) & 15) > 0);
        if (!on && iid === B.repeater) {
          const im = this.w.getMeta(ix, iy, iz);
          const [ox, oy, oz] = this.repeaterOut(ix, iy, iz, im);
          on = !!(im & 16) && ox === x && oy === y && oz === z;
        }
        if (!on && this.solidBlock(iid)) on = this.weak(ix, iy, iz, levels);
        if (on !== !!(m & 16) && !this.pending.has(k))
          this.pending.set(k, {
            ticks: ((m >> 2) & 3) + 1,
            apply: () => {
              if (this.w.get(x, y, z) !== B.repeater) return;
              const cm = this.w.getMeta(x, y, z);
              this.w.set(x, y, z, B.repeater, on ? cm | 16 : cm & ~16);
            },
          });
        continue;
      }
      if (!CONSUMER.has(id)) continue;
      const def = BLOCKS[id]!;
      let on = this.powered(x, y, z, levels);
      if (def.shape === "door") {
        const m = this.w.getMeta(x, y, z);
        const oy = m & 8 ? y - 1 : y + 1;
        on = on || this.powered(x, oy, z, levels);
      }
      const prev = this.lastOn.get(k);
      this.lastOn.set(k, on);
      if (prev === on && id !== B.lamp && id !== B.litLamp && id !== B.poweredRail) continue;
      if (prev === undefined && !on && (def.shape === "door" || def.shape === "trapdoor" || def.shape === "gate")) continue;
      this.w.actuate(x, y, z, on);
    }
    if (this.lastOn.size > 4000) this.lastOn.clear();
  }
}
