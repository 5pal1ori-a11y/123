type KvBinding = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
};

export const DB_KV_KEY = "vendix:db";

export async function getKvBinding(): Promise<KvBinding | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = await getCloudflareContext({ async: true });
    const kv = (env as { VENDIX_KV?: KvBinding }).VENDIX_KV;
    return kv ?? null;
  } catch {
    return null;
  }
}

type DbDoStub = { fetch(url: string, init?: RequestInit): Promise<Response> };
type DbDoNs = { idFromName(name: string): unknown; get(id: unknown): DbDoStub };

/** 상점 DB 의 단일 원본(DbStore Durable Object). 바인딩이 없으면(로컬) null */
async function getDbDo(): Promise<DbDoStub | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = await getCloudflareContext({ async: true });
    const ns = (env as { DB_STORE?: DbDoNs }).DB_STORE;
    return ns ? ns.get(ns.idFromName("main")) : null;
  } catch {
    return null;
  }
}

const gDb = globalThis as unknown as { __dbLineage?: WeakMap<object, string> };
function lineageMap() {
  return (gDb.__dbLineage ??= new WeakMap<object, string>());
}

/** 이 메모리 DB 객체가 어떤 원본에서 왔는지 (다음 저장 때 이것과 비교해 바뀐 부분만 보낸다) */
export function setDbLineage(store: object | null | undefined, raw: string) {
  if (store) lineageMap().set(store, raw);
}
export function getDbLineage(store: object | null | undefined) {
  return store ? (lineageMap().get(store) ?? null) : null;
}

export async function loadDbJsonFromKv(): Promise<string | null> {
  const stub = await getDbDo();
  if (stub) {
    for (let i = 0; i < 2; i++) {
      try {
        const res = await stub.fetch("https://db/get");
        if (res.status === 204) break;
        if (res.ok) return await res.text();
      } catch (err) {
        console.error("[vendix] DB DO read failed", err);
      }
    }
  }
  const kv = await getKvBinding();
  if (!kv) return null;
  return kv.get(DB_KV_KEY);
}

export async function saveDbJsonToKv(json: string): Promise<boolean> {
  try {
    const kv = await getKvBinding();
    if (!kv) return false;
    await kv.put(DB_KV_KEY, json);
    // DO 가 비어 있을 때만 들어간다 (이미 있으면 무시)
    const stub = await getDbDo();
    if (stub) {
      await stub
        .fetch("https://db/init", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ raw: json }) })
        .catch(() => null);
    }
    return true;
  } catch (err) {
    console.error("[vendix] KV put failed", err);
    return false;
  }
}

/**
 * DB 저장: parent(불러온 원본)와 json(지금 상태)을 비교해 바뀐 부분만 DO 에 보낸다.
 * DO 를 못 쓰면 예전처럼 KV 에 통째로 쓴다.
 */
export async function writeDbChange(parent: string | null, json: string): Promise<boolean> {
  const stub = await getDbDo();
  if (!stub) return saveDbJsonToKv(json);
  if (parent === null) {
    // 원본을 모르면 비교할 수 없다 — 비어 있을 때만 통째로 넣고, 아니면 덮어쓰지 않는다
    const res = await stub
      .fetch("https://db/init", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ raw: json }) })
      .catch(() => null);
    if (!res?.ok) console.error("[vendix] DB write skipped: unknown parent");
    return true;
  }
  const { diffDb } = await import("@/lib/db-patch");
  let ops;
  try {
    ops = diffDb(JSON.parse(parent) as Record<string, unknown>, JSON.parse(json) as Record<string, unknown>);
  } catch (err) {
    console.error("[vendix] DB diff failed", err);
    return saveDbJsonToKv(json);
  }
  if (!ops.length) return true;
  const body = JSON.stringify({ ops });
  for (let i = 0; i < 3; i++) {
    try {
      const res = await stub.fetch("https://db/patch", { method: "POST", headers: { "content-type": "application/json" }, body });
      if (res.ok) return true;
      if (res.status === 409) {
        const init = await stub.fetch("https://db/init", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ raw: json }) });
        if (init.ok) return true;
      }
    } catch (err) {
      console.error("[vendix] DB DO patch failed", i, err);
    }
    await new Promise((r) => setTimeout(r, 150 * (i + 1)));
  }
  console.error("[vendix] DB DO patch gave up — writing KV");
  return saveDbJsonToKv(json);
}

/** Workers는 응답을 보낸 뒤 기다리지 않은 작업을 끊을 수 있어서 waitUntil에 걸어 둔다 */
export function keepAlive(pending: Promise<unknown>) {
  void import("@opennextjs/cloudflare")
    .then(({ getCloudflareContext }) => {
      try {
        getCloudflareContext().ctx.waitUntil(pending);
      } catch {
        /* local / outside request */
      }
    })
    .catch(() => {});
}

/** Read-after-write check that discord link code survived KV put */
export async function verifyLinkCodeInKv(shopId: string, code: string): Promise<boolean> {
  const raw = await loadDbJsonFromKv();
  if (!raw) return false;
  try {
    const db = JSON.parse(raw) as { discordLinkCodes?: { shopId: string; code: string; expiresAt: string }[] };
    const list = Array.isArray(db.discordLinkCodes) ? db.discordLinkCodes : [];
    const now = Date.now();
    return list.some(
      (c) =>
        c.shopId === shopId &&
        c.code === code &&
        new Date(c.expiresAt).getTime() > now,
    );
  } catch {
    return false;
  }
}
