import { verifyWorldTicket } from "../src/lib/world/ticket-core";

type Env = { AUTH_SECRET?: string };

export const WILD_PATH = "/api/wild/ws";

/**
 * 야생 멀티플레이 방 — 상점마다 하나 (WorldRoom 의 `wild:<상점>` 인스턴스가 이 로직으로 돈다).
 * 월드는 초기화되지 않는다.
 *  - 시드 · 시작 시각은 처음 한 번 정해서 계속 쓴다 (모두 같은 지형 · 같은 낮밤)
 *  - 블록 편집 · 상자 내용 · 플레이어별 가방은 SQLite 에 영구 저장
 *  - 위치 · 휘두르기는 저장 없이 가까운 사람에게만 중계
 */

/** 야생 소켓은 첨부 상태에 w: 1 이 붙는다 */
type Pending = { w: 1; pending: true; since: number; room: string };
type Left = { w: 1; left: true };
type Player = {
  w: 1;
  id: string;
  u: string;
  n: string;
  k?: string;
  p: [number, number, number, number, number];
  s: 0 | 1;
  at: number;
  /** 편집 속도 제한 창 */
  ew: number;
  ec: number;
  /** 관리자 (상점 운영자) */
  op?: boolean;
  /** 게임 모드 0 서바이벌 1 크리에이티브 2 모험 3 관전 */
  gm?: number;
  /** 받은 순간 이동 요청 */
  tq?: { from: string; here: 0 | 1; at: number }[];
  /** 채팅 속도 제한 */
  cw?: number;
  cc?: number;
  /** 아직 닉네임을 정하지 않음 — 정하기 전엔 다른 사람에게 보이지 않는다 */
  nn?: boolean;
};

/** 닉네임: 한글 · 영문 · 숫자 · _ 2~16자 */
const NICK = /^[\p{L}\p{N}_]{2,16}$/u;
/** 이 닉네임은 OP. 상점 관리자로 로그인한 사람만 가질 수 있다 */
const OP_NICKS = new Set(["admin", "does"]);

/** 보호 구역: build=false 면 주인 · 관리자만 블록을 바꿀 수 있다 */
type Region = { n: string; a: [number, number, number]; b: [number, number, number]; o: string; on: string; build: boolean; pvp: boolean };
type Warp = [number, number, number, number];

const MAX_PLAYERS = 40;
const MAX_MSG = 48_000;
const VIEW = 220;
const EDIT_WINDOW = 5_000;
const EDIT_LIMIT = 2_500;
const WELCOME_BATCH = 12_000;
const COORD = 1_000_000;

const pub = (p: Player) => ({ id: p.id, n: p.n, k: p.k, p: p.p, s: p.s });
const int = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0);
const CHEST_KEY = /^-?\d{1,7},\d{1,3},-?\d{1,7}$/;
const ITEM_ID = /^[a-z0-9_]{1,40}$/;
const ENCH_ID = /^[a-z_]{1,24}$/;
const NAME = /^[\p{L}\p{N}_-]{1,24}$/u;
const inside = (r: Region, x: number, y: number, z: number) =>
  x >= r.a[0] && x <= r.b[0] && y >= r.a[1] && y <= r.b[1] && z >= r.a[2] && z <= r.b[2];
const vec3 = (v: unknown): [number, number, number] | null => {
  if (!Array.isArray(v) || v.length < 3) return null;
  const x = int(v[0], -COORD, COORD);
  const y = int(v[1], -64, 400);
  const z = int(v[2], -COORD, COORD);
  return x === null || y === null || z === null ? null : [x, y, z];
};
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, "").trim().slice(0, max) : "");

type Slot = { id: string; count: number; dmg?: number; ench?: Record<string, number> } | null;

function cleanSlots(v: unknown): Slot[] | null {
  if (!Array.isArray(v) || v.length > 27) return null;
  const out: Slot[] = [];
  for (const s of v) {
    if (s === null) {
      out.push(null);
      continue;
    }
    if (!s || typeof s !== "object") return null;
    const o = s as Record<string, unknown>;
    const count = int(o.count, 1, 64);
    if (typeof o.id !== "string" || !ITEM_ID.test(o.id) || count === null) return null;
    const dmg = int(o.dmg, 0, 10_000);
    const slot: NonNullable<Slot> = dmg === null ? { id: o.id, count } : { id: o.id, count, dmg };
    const ench = cleanEnch(o.ench);
    if (ench) slot.ench = ench;
    out.push(slot);
  }
  return out;
}

function cleanEnch(v: unknown): Record<string, number> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out: Record<string, number> = {};
  let n = 0;
  for (const [k, lv] of Object.entries(v as Record<string, unknown>)) {
    const level = int(lv, 1, 10);
    if (!ENCH_ID.test(k) || level === null || ++n > 8) return null;
    out[k] = level;
  }
  return n ? out : null;
}

export function isWildSocket(ws: WebSocket) {
  const a = ws.deserializeAttachment() as { w?: number } | null;
  return Boolean(a && a.w === 1);
}

export class WildRoomLogic {
  private sql: SqlStorage;

  constructor(
    private ctx: DurableObjectState,
    private env: Env,
  ) {
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS wild_edits (x INTEGER NOT NULL, y INTEGER NOT NULL, z INTEGER NOT NULL, v INTEGER NOT NULL, PRIMARY KEY (x, y, z)) WITHOUT ROWID`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS wild_chests (k TEXT PRIMARY KEY, s TEXT NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS wild_players (u TEXT PRIMARY KEY, s TEXT NOT NULL, at INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS wild_meta (k TEXT PRIMARY KEY, v INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS wild_kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS wild_names (k TEXT PRIMARY KEY, u TEXT NOT NULL UNIQUE, n TEXT NOT NULL, at INTEGER NOT NULL)`);
  }

  private kv<T>(key: string, fallback: T): T {
    const row = this.sql.exec<{ v: string }>("SELECT v FROM wild_kv WHERE k = ?", key).toArray()[0];
    if (!row) return fallback;
    try {
      return JSON.parse(row.v) as T;
    } catch {
      return fallback;
    }
  }
  private setKv(key: string, v: unknown) {
    this.sql.exec("INSERT INTO wild_kv (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", key, JSON.stringify(v));
  }
  private regions() {
    return this.kv<Region[]>("regions", []);
  }
  private warps() {
    return this.kv<Record<string, Warp>>("warps", {});
  }
  private cfg() {
    return { pvp: this.kv<boolean>("pvp", true), spawn: this.kv<[number, number, number] | null>("spawn", null), t0: this.meta("t0", () => Date.now()) };
  }
  /** 받는 사람마다 "내 구역인지" 를 붙여 보낸다 (주인 아이디는 보내지 않는다) */
  private regionsFor(p: Player) {
    return this.regions().map((r) => ({ n: r.n, a: r.a, b: r.b, on: r.on, build: r.build, pvp: r.pvp, own: r.o === p.u }));
  }
  private byName(name: string) {
    const lower = name.toLowerCase();
    const list = this.players().filter(([, p]) => !p.nn);
    return list.find(([, p]) => p.n.toLowerCase() === lower) ?? list.find(([, p]) => p.n.toLowerCase().startsWith(lower)) ?? null;
  }
  private byId(id: string) {
    return this.players().find(([, p]) => p.id === id) ?? null;
  }
  private sys(ws: WebSocket, m: string) {
    this.send(ws, { t: "sys", m });
  }

  fetch(request: Request) {
    const room = (new URL(request.url).searchParams.get("room") || "").toLowerCase();
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ w: 1, pending: true, since: Date.now(), room } satisfies Pending);
    return new Response(null, { status: 101, webSocket: client });
  }

  async message(ws: WebSocket, raw: string | ArrayBuffer) {
    if (typeof raw !== "string" || raw.length > MAX_MSG) return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }
    const state = ws.deserializeAttachment() as Player | Pending | Left | null;
    if (!state || "left" in state) return;
    if ("pending" in state) {
      if (Date.now() - state.since > 30_000) return void ws.close(4001, "slow hello");
      if (msg.t === "hello" && typeof msg.ticket === "string") await this.hello(ws, msg.ticket, state.room);
      return;
    }
    if (msg.t === "nick") return this.onNick(ws, state, msg);
    if (state.nn) return;
    switch (msg.t) {
      case "p":
        return this.onPos(ws, state, msg);
      case "e":
        return this.onEdits(ws, state, msg.e);
      case "ch":
        return this.onChest(ws, msg.k, msg.s);
      case "save":
        return this.onSave(state, msg.s);
      case "sw":
        return this.near(state, { t: "sw", id: state.id }, ws);
      case "chat":
        return this.onChat(ws, state, msg);
      case "pm":
        return this.onPm(ws, state, msg);
      case "tpa":
        return this.onTpa(ws, state, msg);
      case "tpok":
      case "tpno":
        return this.onTpAnswer(ws, state, msg.t === "tpok");
      case "hit":
        return this.onHit(ws, state, msg);
      case "dead":
        return this.all({ t: "chat", sys: 1, m: text(msg.m, 120) || `${state.n} 님이 죽었습니다` });
      case "gm": {
        const g = int(msg.g, 0, 3);
        if (g === null) return;
        state.gm = g;
        ws.serializeAttachment(state);
        return;
      }
      case "warp":
        return this.onWarp(ws, state, msg);
      case "rg":
        return this.onRegion(ws, state, msg);
      case "cfg":
        return this.onCfg(ws, state, msg);
    }
  }

  close(ws: WebSocket, code: number) {
    this.leave(ws);
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, "bye");
    } catch {
      /* closed */
    }
  }

  error(ws: WebSocket) {
    this.leave(ws);
  }

  /* ───────────── 내부 ───────────── */

  private meta(key: string, make: () => number) {
    const row = this.sql.exec<{ v: number }>("SELECT v FROM wild_meta WHERE k = ?", key).toArray()[0];
    if (row) return row.v;
    const v = make();
    this.sql.exec("INSERT INTO wild_meta (k, v) VALUES (?, ?)", key, v);
    return v;
  }

  private players(exclude?: WebSocket): [WebSocket, Player][] {
    const out: [WebSocket, Player][] = [];
    for (const s of this.ctx.getWebSockets()) {
      if (s === exclude || s.readyState !== WebSocket.OPEN) continue;
      const a = s.deserializeAttachment() as Player | Pending | Left | null;
      if (a && a.w === 1 && "id" in a) out.push([s, a]);
    }
    return out;
  }

  private send(ws: WebSocket, payload: unknown) {
    try {
      ws.send(typeof payload === "string" ? payload : JSON.stringify(payload));
    } catch {
      /* closing */
    }
  }

  private all(payload: unknown, exclude?: WebSocket) {
    const data = JSON.stringify(payload);
    for (const [s] of this.players(exclude)) this.send(s, data);
  }

  /** 가까이 있는 사람에게만 (멀리 있는 사람은 어차피 안 보인다) */
  private near(me: Player, payload: unknown, exclude?: WebSocket) {
    const data = JSON.stringify(payload);
    for (const [s, p] of this.players(exclude)) {
      if (Math.abs(p.p[0] - me.p[0]) > VIEW || Math.abs(p.p[2] - me.p[2]) > VIEW) continue;
      this.send(s, data);
    }
  }

  private async hello(ws: WebSocket, token: string, room: string) {
    const secret = this.env.AUTH_SECRET ?? "";
    const ticket = (await verifyWorldTicket(token, secret)) ?? (secret ? await verifyWorldTicket(token, `${secret}:wild-guest`) : null);
    if (!ticket || ticket.s.toLowerCase() !== room) {
      this.send(ws, { t: "denied" });
      ws.close(4001, "denied");
      return;
    }
    for (const [s, p] of this.players(ws)) {
      if (p.u !== ticket.u) continue;
      this.send(s, { t: "replaced" });
      try {
        s.close(4002, "replaced");
      } catch {
        /* gone */
      }
    }
    const active = this.players(ws).filter(([, p]) => p.u !== ticket.u && !p.nn);
    if (active.length >= MAX_PLAYERS) {
      this.send(ws, { t: "full" });
      ws.close(4003, "full");
      return;
    }
    const now = Date.now();
    const nick = this.sql.exec<{ n: string }>("SELECT n FROM wild_names WHERE u = ?", ticket.u).toArray()[0]?.n ?? null;
    const me: Player = {
      w: 1,
      id: crypto.randomUUID().slice(0, 8),
      u: ticket.u,
      n: nick ?? ticket.n.slice(0, 20),
      k: typeof ticket.k === "string" && /^[0-9a-f]{32}$/.test(ticket.k) ? ticket.k : undefined,
      p: [0, -999, 0, 0, 0],
      s: 0,
      at: 0,
      ew: now,
      ec: 0,
      op: (ticket as { op?: boolean }).op === true || (nick !== null && OP_NICKS.has(nick.toLowerCase())),
      gm: 0,
      nn: nick === null ? true : undefined,
    };
    ws.serializeAttachment(me);

    const seed = this.meta("seed", () => Math.floor(Math.random() * 2 ** 31));
    const t0 = this.meta("t0", () => now);
    const saved = this.sql.exec<{ s: string }>("SELECT s FROM wild_players WHERE u = ?", me.u).toArray()[0];
    const chests: Record<string, unknown> = {};
    for (const row of this.sql.exec<{ k: string; s: string }>("SELECT k, s FROM wild_chests")) {
      try {
        chests[row.k] = JSON.parse(row.s);
      } catch {
        /* 깨진 행 */
      }
    }
    let state: unknown = null;
    if (saved) {
      try {
        state = JSON.parse(saved.s);
      } catch {
        state = null;
      }
    }
    this.send(ws, {
      t: "welcome",
      id: me.id,
      name: me.n,
      seed,
      t0,
      now,
      state,
      chests,
      players: active.map(([, p]) => pub(p)),
      op: me.op ? 1 : 0,
      nick: me.nn ? 0 : 1,
      warps: this.warps(),
      regions: this.regionsFor(me),
      cfg: this.cfg(),
    });

    let batch: number[] = [];
    for (const row of this.sql.exec<{ x: number; y: number; z: number; v: number }>("SELECT x, y, z, v FROM wild_edits")) {
      batch.push(row.x, row.y, row.z, row.v);
      if (batch.length >= WELCOME_BATCH * 4) {
        this.send(ws, { t: "e", e: batch });
        batch = [];
      }
    }
    if (batch.length) this.send(ws, { t: "e", e: batch });
    this.send(ws, { t: "ready" });
    if (me.nn) return;
    this.all({ t: "join", ...pub(me) }, ws);
    this.all({ t: "chat", sys: 1, m: `${me.n} 님이 게임에 들어왔습니다` }, ws);
  }

  /** 처음 한 번만 닉네임을 정한다 — 이미 정했으면 바꿀 수 없고, 남이 쓰는 이름도 못 쓴다 */
  private onNick(ws: WebSocket, me: Player, msg: Record<string, unknown>) {
    const fail = (err: string) => this.send(ws, { t: "nick", ok: 0, err });
    if (!me.nn) return fail("닉네임은 한 번 정하면 바꿀 수 없어요");
    const n = typeof msg.n === "string" ? msg.n.trim() : "";
    if (!NICK.test(n)) return fail("닉네임은 한글 · 영문 · 숫자 · _ 로 2~16자여야 해요");
    const key = n.toLowerCase();
    if (OP_NICKS.has(key) && !me.op) return fail("이 닉네임은 관리자만 쓸 수 있어요");
    if (this.sql.exec("SELECT 1 FROM wild_names WHERE k = ?", key).toArray().length) return fail("이미 다른 플레이어가 쓰는 닉네임이에요");
    if (this.sql.exec("SELECT 1 FROM wild_names WHERE u = ?", me.u).toArray().length) return fail("닉네임은 한 번 정하면 바꿀 수 없어요");
    this.sql.exec("INSERT INTO wild_names (k, u, n, at) VALUES (?, ?, ?, ?)", key, me.u, n, Date.now());
    me.n = n;
    me.nn = undefined;
    if (OP_NICKS.has(key)) me.op = true;
    ws.serializeAttachment(me);
    this.send(ws, { t: "nick", ok: 1, n, op: me.op ? 1 : 0 });
    this.all({ t: "join", ...pub(me) }, ws);
    this.all({ t: "chat", sys: 1, m: `${me.n} 님이 게임에 처음 들어왔습니다` }, ws);
  }

  private onPos(ws: WebSocket, me: Player, msg: Record<string, unknown>) {
    const now = Date.now();
    if (now - me.at < 45) return;
    const arr = Array.isArray(msg.p) ? msg.p : [];
    me.p = [num(arr[0], -COORD, COORD), num(arr[1], -64, 400), num(arr[2], -COORD, COORD), num(arr[3], -100, 100), num(arr[4], -2, 2)];
    me.s = msg.s === 1 ? 1 : 0;
    me.at = now;
    ws.serializeAttachment(me);
    this.near(me, { t: "p", id: me.id, p: me.p, s: me.s }, ws);
  }

  private onEdits(ws: WebSocket, me: Player, raw: unknown) {
    if (!Array.isArray(raw) || raw.length % 4 !== 0 || raw.length === 0) return;
    const now = Date.now();
    if (now - me.ew > EDIT_WINDOW) {
      me.ew = now;
      me.ec = 0;
    }
    const n = raw.length / 4;
    if (me.ec + n > (me.op ? EDIT_LIMIT * 200 : EDIT_LIMIT)) return this.send(ws, { t: "slow" });
    const guarded = me.op ? [] : this.regions().filter((r) => !r.build && r.o !== me.u);
    let denied = 0;
    me.ec += n;
    ws.serializeAttachment(me);
    const ok: number[] = [];
    for (let i = 0; i < raw.length; i += 4) {
      const x = int(raw[i], -COORD, COORD);
      const y = int(raw[i + 1], 0, 127);
      const z = int(raw[i + 2], -COORD, COORD);
      const v = int(raw[i + 3], 0, 0xffff);
      if (x === null || y === null || z === null || v === null) continue;
      if (guarded.some((r) => inside(r, x, y, z))) {
        denied++;
        continue;
      }
      this.sql.exec("INSERT INTO wild_edits (x, y, z, v) VALUES (?, ?, ?, ?) ON CONFLICT (x, y, z) DO UPDATE SET v = excluded.v", x, y, z, v);
      ok.push(x, y, z, v);
    }
    if (ok.length) this.all({ t: "e", id: me.id, e: ok }, ws);
    if (denied) this.sys(ws, "보호 구역이라 블록을 바꿀 수 없어요");
  }

  /* ───────────── 채팅 · 순간 이동 · PvP · 워프 · 구역 ───────────── */

  private onChat(ws: WebSocket, me: Player, msg: Record<string, unknown>) {
    const m = text(msg.m, 256);
    if (!m) return;
    const now = Date.now();
    if (!me.cw || now - me.cw > 10_000) {
      me.cw = now;
      me.cc = 0;
    }
    me.cc = (me.cc ?? 0) + 1;
    ws.serializeAttachment(me);
    if (me.cc > 12) return this.sys(ws, "채팅을 너무 빨리 보내고 있어요");
    this.all({ t: "chat", n: me.n, m });
  }

  private onPm(ws: WebSocket, me: Player, msg: Record<string, unknown>) {
    const m = text(msg.m, 256);
    const to = this.byName(text(msg.to, 24));
    if (!to) return this.sys(ws, "그런 플레이어가 없어요");
    if (!m) return;
    this.send(to[0], { t: "pm", from: me.n, m });
    this.send(ws, { t: "pm", to: to[1].n, m });
  }

  private onTpa(ws: WebSocket, me: Player, msg: Record<string, unknown>) {
    const to = this.byName(text(msg.to, 24));
    if (!to || to[1].id === me.id) return this.sys(ws, "그런 플레이어가 없어요");
    const [tws, target] = to;
    const here: 0 | 1 = msg.here === 1 ? 1 : 0;
    const now = Date.now();
    target.tq = (target.tq ?? []).filter((q) => now - q.at < 120_000 && q.from !== me.id);
    target.tq.push({ from: me.id, here, at: now });
    if (target.tq.length > 8) target.tq.shift();
    tws.serializeAttachment(target);
    this.send(tws, { t: "tpa", from: me.n, here });
    this.sys(ws, `${target.n} 님에게 순간 이동 요청을 보냈어요 (2분 안에 수락)`);
  }

  private onTpAnswer(ws: WebSocket, me: Player, ok: boolean) {
    const now = Date.now();
    const q = (me.tq ?? []).filter((r) => now - r.at < 120_000).pop();
    me.tq = (me.tq ?? []).filter((r) => r !== q && now - r.at < 120_000);
    ws.serializeAttachment(me);
    if (!q) return this.sys(ws, "받은 순간 이동 요청이 없어요");
    const from = this.byId(q.from);
    if (!from) return this.sys(ws, "요청한 플레이어가 나갔어요");
    const [fws, fp] = from;
    if (!ok) {
      this.sys(fws, `${me.n} 님이 순간 이동 요청을 거절했어요`);
      return this.sys(ws, "요청을 거절했어요");
    }
    // tpa: 요청한 사람이 나에게 · tpahere: 내가 요청한 사람에게
    if (q.here) this.send(ws, { t: "tpgo", p: fp.p, n: fp.n });
    else this.send(fws, { t: "tpgo", p: me.p, n: me.n });
    this.sys(fws, `${me.n} 님이 요청을 수락했어요`);
  }

  private pvpAt(p: Player) {
    if (!this.kv<boolean>("pvp", true)) return false;
    return !this.regions().some((r) => !r.pvp && inside(r, Math.floor(p.p[0]), Math.floor(p.p[1]), Math.floor(p.p[2])));
  }

  private onHit(ws: WebSocket, me: Player, msg: Record<string, unknown>) {
    const t = this.byId(text(msg.to, 16));
    if (!t) return;
    const [tws, target] = t;
    const d = num(msg.d, 0, 40);
    const dist = Math.hypot(target.p[0] - me.p[0], target.p[1] - me.p[1], target.p[2] - me.p[2]);
    if (dist > 7 || !d) return;
    if ((target.gm ?? 0) % 2 === 1 || (me.gm ?? 0) === 3) return;
    if (!this.pvpAt(me) || !this.pvpAt(target)) return this.sys(ws, "여기서는 PvP 가 꺼져 있어요");
    const dir = Array.isArray(msg.dir) ? [num(msg.dir[0], -1, 1), num(msg.dir[1], -1, 1)] : [0, 0];
    this.send(tws, { t: "hurt", by: me.n, d, dir, f: int(msg.f, 0, 20) ?? 0 });
  }

  private onWarp(ws: WebSocket, me: Player, msg: Record<string, unknown>) {
    if (!me.op) return this.sys(ws, "관리자만 워프를 만들거나 지울 수 있어요");
    const n = text(msg.n, 24).toLowerCase();
    if (!NAME.test(n)) return this.sys(ws, "워프 이름은 글자 · 숫자 24자까지예요");
    const warps = this.warps();
    if (msg.p === null) delete warps[n];
    else {
      const v = vec3(msg.p);
      if (!v) return;
      if (Object.keys(warps).length >= 100 && !warps[n]) return this.sys(ws, "워프는 100개까지예요");
      warps[n] = [v[0], v[1], v[2], num(Array.isArray(msg.p) ? msg.p[3] : 0, -100, 100)];
    }
    this.setKv("warps", warps);
    this.all({ t: "warps", w: warps });
  }

  private onRegion(ws: WebSocket, me: Player, msg: Record<string, unknown>) {
    if (!me.op) return this.sys(ws, "관리자만 보호 구역을 정할 수 있어요");
    const n = text(msg.n, 24).toLowerCase();
    if (!NAME.test(n)) return this.sys(ws, "구역 이름은 글자 · 숫자 24자까지예요");
    let list = this.regions();
    const cur = list.find((r) => r.n === n);
    const r = msg.r as Record<string, unknown> | null;
    if (r === null) list = list.filter((x) => x.n !== n);
    else if (r && typeof r === "object") {
      const a = vec3(r.a) ?? cur?.a;
      const b = vec3(r.b) ?? cur?.b;
      if (!a || !b) return;
      const lo: [number, number, number] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])];
      const hi: [number, number, number] = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
      const next: Region = {
        n,
        a: lo,
        b: hi,
        o: cur?.o ?? me.u,
        on: cur?.on ?? me.n,
        build: typeof r.build === "boolean" ? r.build : (cur?.build ?? false),
        pvp: typeof r.pvp === "boolean" ? r.pvp : (cur?.pvp ?? false),
      };
      list = list.filter((x) => x.n !== n);
      if (list.length >= 200) return this.sys(ws, "보호 구역은 200개까지예요");
      list.push(next);
    } else return;
    this.setKv("regions", list);
    for (const [s, p] of this.players()) this.send(s, { t: "regions", r: this.regionsFor(p) });
  }

  private onCfg(ws: WebSocket, me: Player, msg: Record<string, unknown>) {
    if (!me.op) return this.sys(ws, "관리자만 바꿀 수 있어요");
    if (typeof msg.pvp === "boolean") this.setKv("pvp", msg.pvp);
    if (msg.spawn !== undefined) this.setKv("spawn", msg.spawn === null ? null : vec3(msg.spawn));
    if (typeof msg.t0 === "number" && Number.isFinite(msg.t0)) this.sql.exec("INSERT INTO wild_meta (k, v) VALUES ('t0', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", Math.round(msg.t0));
    this.all({ t: "cfg", ...this.cfg(), now: Date.now() });
  }

  private onChest(ws: WebSocket, k: unknown, s: unknown) {
    if (typeof k !== "string" || !CHEST_KEY.test(k)) return;
    if (s === null) {
      this.sql.exec("DELETE FROM wild_chests WHERE k = ?", k);
      this.all({ t: "ch", k, s: null }, ws);
      return;
    }
    const slots = cleanSlots(s);
    if (!slots) return;
    this.sql.exec("INSERT INTO wild_chests (k, s) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET s = excluded.s", k, JSON.stringify(slots));
    this.all({ t: "ch", k, s: slots }, ws);
  }

  /** 플레이어별 가방 · 체력 — 형식은 클라이언트가 정하고 서버는 크기만 본다 */
  private onSave(me: Player, s: unknown) {
    if (!s || typeof s !== "object") return;
    const json = JSON.stringify(s);
    if (json.length > 24_000) return;
    this.sql.exec("INSERT INTO wild_players (u, s, at) VALUES (?, ?, ?) ON CONFLICT (u) DO UPDATE SET s = excluded.s, at = excluded.at", me.u, json, Date.now());
  }

  private leave(ws: WebSocket) {
    const a = ws.deserializeAttachment() as Player | Pending | Left | null;
    if (!a || !("id" in a)) return;
    ws.serializeAttachment({ w: 1, left: true } satisfies Left);
    if (a.nn) return;
    this.all({ t: "gone", id: a.id }, ws);
    this.all({ t: "chat", sys: 1, m: `${a.n} 님이 게임에서 나갔습니다` }, ws);
  }
}
