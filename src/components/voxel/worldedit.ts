/**
 * 월드에딧 — 나무 도끼(완드)로 두 점을 고르고 //set · //replace · //walls · //copy · //paste · //undo …
 * 블록은 불러온 청크 안에서만 바뀐다 (멀리 있는 곳은 가까이 가서 다시).
 */

export type WeWorld = {
  get(x: number, y: number, z: number): number;
  getMeta(x: number, y: number, z: number): number;
  set(x: number, y: number, z: number, id: number, meta: number): boolean;
};

export type Vec3 = [number, number, number];
type Change = [number, number, number, number, number]; // x y z before(id|meta<<8) after
type Clip = { size: Vec3; origin: Vec3; data: Uint16Array };

export const WE_LIMIT = 500_000;

export class WorldEdit {
  pos1: Vec3 | null = null;
  pos2: Vec3 | null = null;
  private undoStack: Change[][] = [];
  private redoStack: Change[][] = [];
  private clip: Clip | null = null;

  constructor(private w: WeWorld) {}

  box(): [Vec3, Vec3] | null {
    if (!this.pos1 || !this.pos2) return null;
    const a = this.pos1;
    const b = this.pos2;
    return [
      [Math.min(a[0], b[0]), Math.max(0, Math.min(a[1], b[1])), Math.min(a[2], b[2])],
      [Math.max(a[0], b[0]), Math.min(127, Math.max(a[1], b[1])), Math.max(a[2], b[2])],
    ];
  }

  volume() {
    const b = this.box();
    if (!b) return 0;
    return (b[1][0] - b[0][0] + 1) * (b[1][1] - b[0][1] + 1) * (b[1][2] - b[0][2] + 1);
  }

  private run(fn: (put: (x: number, y: number, z: number, v: number) => void) => void) {
    const changes: Change[] = [];
    const seen = new Set<string>();
    const put = (x: number, y: number, z: number, v: number) => {
      if (y < 0 || y > 127 || changes.length >= WE_LIMIT) return;
      const before = this.w.get(x, y, z) | (this.w.getMeta(x, y, z) << 8);
      if (before === v) return;
      const k = `${x},${y},${z}`;
      if (!this.w.set(x, y, z, v & 0xff, v >> 8)) return;
      if (!seen.has(k)) {
        seen.add(k);
        changes.push([x, y, z, before, v]);
      }
    };
    fn(put);
    if (changes.length) {
      this.undoStack.push(changes);
      if (this.undoStack.length > 20) this.undoStack.shift();
      this.redoStack = [];
    }
    return changes.length;
  }

  private each(fn: (x: number, y: number, z: number) => void) {
    const b = this.box()!;
    for (let y = b[0][1]; y <= b[1][1]; y++) for (let z = b[0][2]; z <= b[1][2]; z++) for (let x = b[0][0]; x <= b[1][0]; x++) fn(x, y, z);
  }

  /** 무작위 섞기: "stone,50%dirt" 같은 패턴 */
  static pick(pattern: { v: number; w: number }[]) {
    const total = pattern.reduce((s, p) => s + p.w, 0);
    return () => {
      let r = Math.random() * total;
      for (const p of pattern) if ((r -= p.w) <= 0) return p.v;
      return pattern[pattern.length - 1]!.v;
    };
  }

  set(v: () => number) {
    return this.run((put) => this.each((x, y, z) => put(x, y, z, v())));
  }

  replace(from: number | null, v: () => number) {
    return this.run((put) =>
      this.each((x, y, z) => {
        const id = this.w.get(x, y, z);
        if (from === null ? id !== 0 : id === from) put(x, y, z, v());
      }),
    );
  }

  walls(v: () => number, faces = false) {
    const [a, b] = this.box()!;
    return this.run((put) =>
      this.each((x, y, z) => {
        const side = x === a[0] || x === b[0] || z === a[2] || z === b[2];
        const cap = y === a[1] || y === b[1];
        if (side || (faces && cap)) put(x, y, z, v());
      }),
    );
  }

  count(id: number) {
    let n = 0;
    this.each((x, y, z) => {
      if (this.w.get(x, y, z) === id) n++;
    });
    return n;
  }

  copy(at: Vec3, cut: boolean) {
    const [a, b] = this.box()!;
    const size: Vec3 = [b[0] - a[0] + 1, b[1] - a[1] + 1, b[2] - a[2] + 1];
    const data = new Uint16Array(size[0] * size[1] * size[2]);
    let i = 0;
    this.each((x, y, z) => {
      data[i++] = this.w.get(x, y, z) | (this.w.getMeta(x, y, z) << 8);
    });
    this.clip = { size, origin: [a[0] - at[0], a[1] - at[1], a[2] - at[2]], data };
    if (cut) this.set(() => 0);
    return data.length;
  }

  paste(at: Vec3, skipAir: boolean) {
    const c = this.clip;
    if (!c) return -1;
    return this.run((put) => {
      let i = 0;
      for (let y = 0; y < c.size[1]; y++)
        for (let z = 0; z < c.size[2]; z++)
          for (let x = 0; x < c.size[0]; x++) {
            const v = c.data[i++]!;
            if (skipAir && (v & 0xff) === 0) continue;
            put(at[0] + c.origin[0] + x, at[1] + c.origin[1] + y, at[2] + c.origin[2] + z, v);
          }
    });
  }

  /** 클립보드를 Y축으로 90° 돌린다 */
  rotate(times: number) {
    const c = this.clip;
    if (!c) return false;
    for (let t = 0; t < ((times % 4) + 4) % 4; t++) {
      const [sx, sy, sz] = c.size;
      const out = new Uint16Array(c.data.length);
      for (let y = 0; y < sy; y++)
        for (let z = 0; z < sz; z++)
          for (let x = 0; x < sx; x++) {
            const nx = sz - 1 - z;
            const nz = x;
            out[y * sx * sz + nz * sz + nx] = c.data[y * sx * sz + z * sx + x]!;
          }
      c.data = out;
      c.size = [sz, sy, sx];
      c.origin = [-(c.origin[2] + sz - 1), c.origin[1], c.origin[0]];
    }
    return true;
  }

  sphere(at: Vec3, r: number, v: () => number, hollow: boolean) {
    return this.run((put) => {
      const R = Math.ceil(r);
      for (let dy = -R; dy <= R; dy++)
        for (let dz = -R; dz <= R; dz++)
          for (let dx = -R; dx <= R; dx++) {
            const d = Math.hypot(dx, dy, dz);
            if (d > r + 0.5) continue;
            if (hollow && d < r - 0.5) continue;
            put(at[0] + dx, at[1] + dy, at[2] + dz, v());
          }
    });
  }

  cyl(at: Vec3, r: number, h: number, v: () => number, hollow: boolean) {
    return this.run((put) => {
      const R = Math.ceil(r);
      for (let dy = 0; dy < h; dy++)
        for (let dz = -R; dz <= R; dz++)
          for (let dx = -R; dx <= R; dx++) {
            const d = Math.hypot(dx, dz);
            if (d > r + 0.5) continue;
            if (hollow && d < r - 0.5) continue;
            put(at[0] + dx, at[1] + dy, at[2] + dz, v());
          }
    });
  }

  pyramid(at: Vec3, size: number, v: () => number, hollow: boolean) {
    return this.run((put) => {
      for (let dy = 0; dy < size; dy++) {
        const r = size - 1 - dy;
        for (let dz = -r; dz <= r; dz++)
          for (let dx = -r; dx <= r; dx++) {
            if (hollow && Math.abs(dx) !== r && Math.abs(dz) !== r && dy !== 0) continue;
            put(at[0] + dx, at[1] + dy, at[2] + dz, v());
          }
      }
    });
  }

  /** 물 · 용암 빼기 */
  drain(at: Vec3, r: number, liquid: (id: number) => boolean) {
    return this.run((put) => {
      for (let dy = -r; dy <= r; dy++)
        for (let dz = -r; dz <= r; dz++)
          for (let dx = -r; dx <= r; dx++) if (liquid(this.w.get(at[0] + dx, at[1] + dy, at[2] + dz))) put(at[0] + dx, at[1] + dy, at[2] + dz, 0);
    });
  }

  /** 선택 영역을 늘린다 (방향: 바라보는 쪽 / up / down / 모든 방향) */
  expand(n: number, dir: Vec3 | "all" | "vert") {
    if (!this.pos1 || !this.pos2) return false;
    const lo = [Math.min(this.pos1[0], this.pos2[0]), Math.min(this.pos1[1], this.pos2[1]), Math.min(this.pos1[2], this.pos2[2])];
    const hi = [Math.max(this.pos1[0], this.pos2[0]), Math.max(this.pos1[1], this.pos2[1]), Math.max(this.pos1[2], this.pos2[2])];
    if (dir === "vert") {
      lo[1] = 0;
      hi[1] = 127;
    } else if (dir === "all")
      for (let i = 0; i < 3; i++) {
        lo[i]! -= n;
        hi[i]! += n;
      }
    else
      for (let i = 0; i < 3; i++) {
        if (dir[i]! > 0) hi[i]! += n;
        if (dir[i]! < 0) lo[i]! -= n;
      }
    this.pos1 = lo as Vec3;
    this.pos2 = hi as Vec3;
    return true;
  }

  /** 영역을 n 칸 옮긴다 */
  move(n: number, dir: Vec3) {
    const b = this.box();
    if (!b) return 0;
    const [a, c] = b;
    const data: [number, number, number, number][] = [];
    this.each((x, y, z) => data.push([x, y, z, this.w.get(x, y, z) | (this.w.getMeta(x, y, z) << 8)]));
    const done = this.run((put) => {
      for (const [x, y, z] of data) put(x, y, z, 0);
      for (const [x, y, z, v] of data) put(x + dir[0] * n, y + dir[1] * n, z + dir[2] * n, v);
    });
    this.pos1 = [a[0] + dir[0] * n, a[1] + dir[1] * n, a[2] + dir[2] * n];
    this.pos2 = [c[0] + dir[0] * n, c[1] + dir[1] * n, c[2] + dir[2] * n];
    return done;
  }

  /** 영역을 바라보는 쪽으로 n 번 쌓는다 */
  stack(n: number, dir: Vec3) {
    const b = this.box();
    if (!b) return 0;
    const [a, c] = b;
    const size = [c[0] - a[0] + 1, c[1] - a[1] + 1, c[2] - a[2] + 1];
    const data: [number, number, number, number][] = [];
    this.each((x, y, z) => data.push([x, y, z, this.w.get(x, y, z) | (this.w.getMeta(x, y, z) << 8)]));
    return this.run((put) => {
      for (let k = 1; k <= n; k++) for (const [x, y, z, v] of data) put(x + dir[0] * size[0]! * k, y + dir[1] * size[1]! * k, z + dir[2] * size[2]! * k, v);
    });
  }

  undo() {
    const c = this.undoStack.pop();
    if (!c) return -1;
    for (let i = c.length - 1; i >= 0; i--) {
      const [x, y, z, before] = c[i]!;
      this.w.set(x, y, z, before & 0xff, before >> 8);
    }
    this.redoStack.push(c);
    return c.length;
  }

  redo() {
    const c = this.redoStack.pop();
    if (!c) return -1;
    for (const [x, y, z, , after] of c) this.w.set(x, y, z, after & 0xff, after >> 8);
    this.undoStack.push(c);
    return c.length;
  }
}
