import { DurableObject } from "cloudflare:workers";
import { applyDbPatch, type DbOp } from "../src/lib/db-patch";

type Kv = { get(key: string): Promise<string | null>; put(key: string, value: string): Promise<void> };
type Env = { VENDIX_KV?: Kv };

const KV_KEY = "vendix:db";
/** 한 칸에 넣는 글자 수 (한글은 글자당 3바이트 → 칸당 1.5MB 안쪽) */
const CHUNK = 500_000;
/** 바뀐 DB 를 KV 에도 복사해 두는 간격 (백업 · 예비 경로용) */
const KV_SYNC_MS = 15_000;

/**
 * 상점 DB(vendix:db)의 단일 원본.
 * DO 는 요청을 하나씩 처리하고 읽기가 항상 최신이라, KV 처럼 옛 값을 읽고 덮어쓰는 일이 없다.
 * GET  /get    → DB JSON (비어 있으면 204)
 * POST /patch  { ops } → 바뀐 부분만 적용
 * POST /init   { raw } → 비어 있을 때만 통째로 넣기
 */
export class DbStore extends DurableObject<Env> {
  private raw: string | null = null;
  private db: Record<string, unknown> | null = null;
  private loading: Promise<void> | null = null;

  private async load() {
    if (this.raw !== null) return;
    if (!this.loading) {
      this.loading = (async () => {
        const meta = await this.ctx.storage.get<{ n: number }>("meta");
        if (meta && meta.n > 0) {
          const keys = Array.from({ length: meta.n }, (_, i) => `c${i}`);
          const parts = await this.ctx.storage.get<string>(keys);
          this.raw = keys.map((k) => parts.get(k) ?? "").join("");
        } else {
          // 처음 켜질 때: 지금까지 쓰던 KV 의 DB 를 그대로 가져온다
          const fromKv = (await this.env.VENDIX_KV?.get(KV_KEY)) ?? null;
          if (fromKv) await this.save(fromKv);
          else this.raw = "";
        }
      })().finally(() => {
        this.loading = null;
      });
    }
    await this.loading;
  }

  private async save(raw: string) {
    const n = Math.max(1, Math.ceil(raw.length / CHUNK));
    const entries: Record<string, unknown> = { meta: { n, at: Date.now() } };
    for (let i = 0; i < n; i++) entries[`c${i}`] = raw.slice(i * CHUNK, (i + 1) * CHUNK);
    const prev = await this.ctx.storage.get<{ n: number }>("meta");
    await this.ctx.storage.put(entries);
    if (prev && prev.n > n) {
      await this.ctx.storage.delete(Array.from({ length: prev.n - n }, (_, i) => `c${n + i}`));
    }
    this.raw = raw;
    this.db = null;
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + KV_SYNC_MS);
  }

  async fetch(request: Request) {
    const { pathname } = new URL(request.url);
    await this.load();
    if (request.method === "GET" && pathname === "/get") {
      if (!this.raw) return new Response(null, { status: 204 });
      return new Response(this.raw, { headers: { "content-type": "application/json" } });
    }
    if (request.method === "POST" && pathname === "/patch") {
      if (!this.raw) return Response.json({ ok: false, error: "empty" }, { status: 409 });
      const body = (await request.json().catch(() => null)) as { ops?: DbOp[] } | null;
      const ops = Array.isArray(body?.ops) ? body!.ops : [];
      if (!ops.length) return Response.json({ ok: true, applied: 0 });
      if (!this.db) this.db = JSON.parse(this.raw) as Record<string, unknown>;
      applyDbPatch(this.db, ops);
      const db = this.db;
      await this.save(JSON.stringify(db));
      this.db = db;
      return Response.json({ ok: true, applied: ops.length });
    }
    if (request.method === "POST" && pathname === "/init") {
      const body = (await request.json().catch(() => null)) as { raw?: string } | null;
      if (this.raw) return Response.json({ ok: false, error: "not_empty" }, { status: 409 });
      if (!body?.raw) return Response.json({ ok: false, error: "raw" }, { status: 400 });
      JSON.parse(body.raw);
      await this.save(body.raw);
      return Response.json({ ok: true });
    }
    return new Response("not found", { status: 404 });
  }

  async alarm() {
    await this.load();
    if (this.raw && this.env.VENDIX_KV) await this.env.VENDIX_KV.put(KV_KEY, this.raw);
  }
}
