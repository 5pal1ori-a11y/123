/**
 * 상점 DB 패치 — 각 Worker 인스턴스가 DB 전체를 덮어쓰지 않고 "바뀐 부분만" 보내게 한다.
 *
 * 예전에는 인스턴스마다 DB 전체(JSON 한 덩어리)를 KV 에 통째로 썼다.
 * KV 는 최대 60초까지 옛 값을 돌려줄 수 있어서, 다른 인스턴스가 옛 DB 를 읽은 채로 저장하면
 * 방금 들어온 충전 · 구매 차감이 덮여 사라졌다 (충전 누락, 잔액이 그대로인 문제).
 *
 * 이제 diffDb(부모, 현재)로 바뀐 부분만 뽑아 DbStore(Durable Object)에 보내고,
 * DO 가 자기 최신 상태에 applyDbPatch 로 적용한다. 잔액(points)은 차액으로 더해서
 * 동시에 일어난 충전과 구매가 서로를 지우지 않는다.
 * 이 파일은 의존성이 없어야 한다 (worker/db-store.ts 에서도 불러 쓴다).
 */

type Json = unknown;
type Obj = Record<string, Json>;

export type DbOp =
  /** 배열에 새 항목 (front: 앞쪽에 넣기) */
  | { o: "add"; k: string; item: Obj; front?: boolean }
  /** id 항목의 필드 일부 바꾸기 (inc: 숫자 차액) */
  | { o: "set"; k: string; id: string; f?: Obj; del?: string[]; inc?: Record<string, number> }
  /** id 항목 지우기 */
  | { o: "del"; k: string; id: string }
  /** id 배열 순서 바꾸기 (정렬이 바뀐 경우) */
  | { o: "order"; k: string; ids: string[] }
  /** id 없는 배열: 값 그대로 더하기 / 빼기 */
  | { o: "push"; k: string; v: Json; front?: boolean }
  | { o: "pull"; k: string; v: Json }
  /** 최상위 값 통째로 바꾸기 (배열이 아닌 값) */
  | { o: "put"; k: string; v: Json }
  /** 객체(맵) 안의 키 하나 바꾸기 / 지우기 */
  | { o: "mput"; k: string; key: string; v: Json }
  | { o: "mdel"; k: string; key: string };

/** 차액으로 합칠 숫자 필드 (같은 항목을 두 곳에서 동시에 바꿔도 둘 다 반영) */
const DELTA_FIELDS = new Set(["points", "totalCharged"]);

const isObj = (v: Json): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const s = (v: Json) => JSON.stringify(v);

function idArray(arr: Json[]): arr is Obj[] {
  if (!arr.length) return true;
  const seen = new Set<string>();
  for (const it of arr) {
    if (!isObj(it) || typeof it.id !== "string" || seen.has(it.id)) return false;
    seen.add(it.id);
  }
  return true;
}

function diffItem(k: string, a: Obj, b: Obj, ops: DbOp[]) {
  const f: Obj = {};
  const del: string[] = [];
  const inc: Record<string, number> = {};
  let changed = false;
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const av = a[key];
    const bv = b[key];
    if (s(av) === s(bv)) continue;
    changed = true;
    if (bv === undefined) del.push(key);
    else if (DELTA_FIELDS.has(key) && typeof av === "number" && typeof bv === "number") inc[key] = bv - av;
    else f[key] = bv;
  }
  if (!changed) return;
  ops.push({
    o: "set",
    k,
    id: String(b.id),
    ...(Object.keys(f).length ? { f } : {}),
    ...(del.length ? { del } : {}),
    ...(Object.keys(inc).length ? { inc } : {}),
  });
}

function diffArray(k: string, a: Json[], b: Json[], ops: DbOp[]) {
  if (idArray(a) && idArray(b)) {
    const before = new Map(a.map((it) => [String(it.id), it]));
    const after = new Set(b.map((it) => String(it.id)));
    // 새 항목이 기존 항목들보다 앞에 있으면 앞쪽(unshift)으로 넣는다
    let sawOld = false;
    const adds: DbOp[] = [];
    for (const it of b) {
      const prev = before.get(String(it.id));
      if (!prev) adds.push({ o: "add", k, item: it, ...(sawOld ? {} : { front: true }) });
      else {
        sawOld = true;
        diffItem(k, prev, it, ops);
      }
    }
    // 앞쪽에 넣을 것은 거꾸로 넣어야 원래 순서가 된다
    const front = adds.filter((op) => op.o === "add" && op.front).reverse();
    const back = adds.filter((op) => !(op.o === "add" && op.front));
    ops.push(...front, ...back);
    for (const id of before.keys()) if (!after.has(id)) ops.push({ o: "del", k, id });
    // 기존 항목끼리의 순서가 바뀌었으면 순서도 보낸다
    const oldSeq = a.map((it) => String(it.id)).filter((id) => after.has(id));
    const newSeq = b.map((it) => String(it.id)).filter((id) => before.has(id));
    if (oldSeq.join("\u0000") !== newSeq.join("\u0000")) ops.push({ o: "order", k, ids: b.map((it) => String(it.id)) });
    return;
  }
  // id 가 없는 배열: 값(문자열로 비교) 단위로 더하고 뺀다
  const count = (arr: Json[]) => {
    const m = new Map<string, number>();
    for (const v of arr) m.set(s(v), (m.get(s(v)) ?? 0) + 1);
    return m;
  };
  const ca = count(a);
  const cb = count(b);
  for (const [key, n] of ca) {
    const left = n - (cb.get(key) ?? 0);
    for (let i = 0; i < left; i++) ops.push({ o: "pull", k, v: JSON.parse(key) as Json });
  }
  let sawOld = false;
  const used = new Map<string, number>();
  const front: DbOp[] = [];
  for (const v of b) {
    const key = s(v);
    const u = used.get(key) ?? 0;
    used.set(key, u + 1);
    if (u < (ca.get(key) ?? 0)) {
      sawOld = true;
      continue;
    }
    if (sawOld) ops.push({ o: "push", k, v });
    else front.push({ o: "push", k, v, front: true });
  }
  ops.push(...front.reverse());
}

/** 부모 상태 a 에서 현재 상태 b 로 가는 패치 */
export function diffDb(a: Obj, b: Obj): DbOp[] {
  const ops: DbOp[] = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const av = a[k];
    const bv = b[k];
    if (s(av) === s(bv)) continue;
    if (Array.isArray(av) && Array.isArray(bv)) diffArray(k, av, bv, ops);
    else if (isObj(av) && isObj(bv)) {
      for (const key of new Set([...Object.keys(av), ...Object.keys(bv)])) {
        if (s(av[key]) === s(bv[key])) continue;
        if (bv[key] === undefined) ops.push({ o: "mdel", k, key });
        else ops.push({ o: "mput", k, key, v: bv[key] });
      }
    } else ops.push({ o: "put", k, v: bv });
  }
  return ops;
}

/** 패치를 최신 상태 db 에 적용 (db 를 직접 바꾼다) */
export function applyDbPatch(db: Obj, ops: DbOp[]) {
  const arr = (k: string) => {
    if (!Array.isArray(db[k])) db[k] = [];
    return db[k] as Json[];
  };
  for (const op of ops) {
    switch (op.o) {
      case "add": {
        const list = arr(op.k);
        const at = list.findIndex((it) => isObj(it) && it.id === op.item.id);
        if (at >= 0) list[at] = op.item;
        else if (op.front) list.unshift(op.item);
        else list.push(op.item);
        break;
      }
      case "set": {
        const it = arr(op.k).find((x) => isObj(x) && x.id === op.id) as Obj | undefined;
        if (!it) break; // 다른 곳에서 이미 지워졌다
        if (op.f) Object.assign(it, op.f);
        for (const key of op.del ?? []) delete it[key];
        for (const [key, d] of Object.entries(op.inc ?? {})) {
          it[key] = (typeof it[key] === "number" ? (it[key] as number) : 0) + d;
        }
        break;
      }
      case "del": {
        const list = arr(op.k);
        const at = list.findIndex((it) => isObj(it) && it.id === op.id);
        if (at >= 0) list.splice(at, 1);
        break;
      }
      case "order": {
        const list = arr(op.k);
        const rank = new Map(op.ids.map((id, i) => [id, i]));
        const known = list.filter((it) => isObj(it) && rank.has(String(it.id)));
        known.sort((x, y) => rank.get(String((x as Obj).id))! - rank.get(String((y as Obj).id))!);
        let j = 0;
        for (let i = 0; i < list.length; i++) {
          const it = list[i];
          if (isObj(it) && rank.has(String(it.id))) list[i] = known[j++]!;
        }
        break;
      }
      case "push":
        if (op.front) arr(op.k).unshift(op.v);
        else arr(op.k).push(op.v);
        break;
      case "pull": {
        const list = arr(op.k);
        const key = s(op.v);
        const at = list.findIndex((x) => s(x) === key);
        if (at >= 0) list.splice(at, 1);
        break;
      }
      case "put":
        db[op.k] = op.v;
        break;
      case "mput": {
        if (!isObj(db[op.k])) db[op.k] = {};
        (db[op.k] as Obj)[op.key] = op.v;
        break;
      }
      case "mdel":
        if (isObj(db[op.k])) delete (db[op.k] as Obj)[op.key];
        break;
    }
  }
  return db;
}
