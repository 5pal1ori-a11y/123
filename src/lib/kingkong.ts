/**
 * KINGKONG 연동 — 디스코드 서버 부스트 · 장식 · 니트로를 포인트로 팔고 자동지급한다.
 *
 * 구매 순서: 견적(가격·재고 확인) → 공급처 잔액 확인 → 손님 포인트 차감(주문은 지급 대기)
 * → KINGKONG 주문(Idempotency-Key = 첫 주문 id) → 크론이 1분마다 상태를 보고 지급 · 실패면 포인트 환불.
 * API 키는 관리자 설정(서버)에만 저장한다.
 */

import { orderPayerId } from "@/lib/types";
import {
  changeUserPoints,
  completeExternalOrders,
  failExternalOrders,
  getProductById,
  getShopById,
  getShopSettings,
  getShopUserDiscordId,
  clearKingkongTags,
  getOrdersByIds,
  listKingkongShopIds,
  listKingkongProducts,
  listPendingKingkongOrders,
  purchasePrecheck,
  purchaseWithPoints,
  setKingkongStock,
  tagKingkongOrders, type GiftTarget } from "@/lib/store";
import type { KingkongLink, Order, OrderDeco, Product } from "@/lib/types";

export const KINGKONG_BASE = "https://api.kingkongs.xyz/api/v1";
const TIMEOUT_MS = 15_000;
/** 이 시간이 지나도 끝나지 않으면 관리자에게 알리고 자동 확인을 멈춘다 */
const GIVE_UP_MS = 3 * 24 * 60 * 60 * 1000;

export type KkError = { err?: string; code?: string; retryable?: boolean; retry_after?: number; needed?: number };

export class KingkongError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly retryable?: boolean,
  ) {
    super(message);
  }
}

export function getKingkongKey(shopId: string) {
  return getShopSettings(shopId).kingkongApiKey?.trim() || null;
}

export async function kkCall<T>(
  key: string,
  path: string,
  init?: { method?: string; body?: unknown; idempotencyKey?: string },
): Promise<T> {
  const res = await fetch(`${KINGKONG_BASE}${path}`, {
    method: init?.method ?? "GET",
    headers: {
      "X-API-Key": key,
      accept: "application/json",
      ...(init?.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(init?.idempotencyKey ? { "Idempotency-Key": init.idempotencyKey } : {}),
    },
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* 본문 없음 */
  }
  if (!res.ok) {
    const e = (data ?? {}) as KkError;
    throw new KingkongError(e.err || `KINGKONG 응답 오류 (HTTP ${res.status})`, res.status, e.code, e.retryable);
  }
  return data as T;
}

// ───────── 카탈로그 ─────────

export type KkCatalogItem = {
  sku: string;
  name: string;
  category?: string;
  price: number;
  regular_price?: number;
  image?: string;
  purchasable?: boolean;
  limited_until?: string;
  preview?: { frame?: { layers?: { anchor?: string; url?: string; back?: boolean; type?: string }[] } };
};

export function kkCatalog(key: string, q: { q?: string; category?: string; offset?: number; limit?: number }) {
  const sp = new URLSearchParams();
  if (q.q) sp.set("q", q.q);
  if (q.category) sp.set("category", q.category);
  sp.set("limit", String(Math.min(100, q.limit ?? 40)));
  sp.set("offset", String(Math.max(0, q.offset ?? 0)));
  return kkCall<{ items: KkCatalogItem[]; total?: number }>(key, `/catalog?${sp}`);
}

export function kkBoostCatalog(key: string) {
  return kkCall<{ items: { months: number; price: number; stock: number }[]; ordering_paused?: boolean }>(
    key,
    "/boost/stock/catalog",
  );
}

export function kkNitroCatalog(key: string) {
  return kkCall<{ items: { kind: string; name: string; price: number; stock: number }[]; max_per_order?: number }>(
    key,
    "/nitro/catalog",
  );
}

// ───────── 랜덤 장식 (랜장) ─────────

type DecoPick = { sku: string; name: string; price: number; image: string | null };
const decoPools = new Map<string, { at: number; items: DecoPick[] }>();
const DECO_POOL_TTL = 10 * 60_000;

/** 지금 살 수 있는 장식 목록 (종류별 10분 캐시) */
export async function decoCandidates(key: string, category: string) {
  const hit = decoPools.get(category);
  if (hit && Date.now() - hit.at < DECO_POOL_TTL && hit.items.length) return hit.items;
  const items: DecoPick[] = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const page = await kkCatalog(key, { category, offset, limit: 100 });
    for (const it of page.items ?? []) {
      if (it.purchasable === false || !it.sku || !(it.price > 0)) continue;
      if (it.category && it.category !== category) continue;
      items.push({ sku: it.sku, name: it.name, price: it.price, image: it.image ?? null });
    }
    if (!page.items?.length || page.items.length < 100 || (page.total != null && offset + 100 >= page.total)) break;
  }
  decoPools.set(category, { at: Date.now(), items });
  return items;
}

/** maxCost 원 이하 장식에서 quantity 개를 무작위로 (같은 장식이 겹칠 수 있음) */
async function pickRandomDecos(key: string, category: string, maxCost: number, quantity: number) {
  const pool = (await decoCandidates(key, category)).filter((i) => i.price <= maxCost);
  if (!pool.length) return null;
  const rnd = new Uint32Array(quantity);
  crypto.getRandomValues(rnd);
  return Array.from(rnd, (r) => pool[r % pool.length]!);
}

export function kkMe(key: string) {
  return kkCall<{ balance: number; name?: string; is_reseller?: boolean }>(key, "/me");
}

/** 부스트 · 니트로 재고를 연동 상품에 맞춘다 (장식은 재고 개념이 없음) */
export async function refreshKingkongStock(shopId: string) {
  const key = getKingkongKey(shopId);
  const products = listKingkongProducts(shopId).filter((p) => p.kingkong?.kind !== "deco" && p.kingkong?.kind !== "rdeco");
  if (!key || !products.length) return;
  const needBoost = products.some((p) => p.kingkong?.kind === "boost");
  const needNitro = products.some((p) => p.kingkong?.kind === "nitro");
  const [boost, nitro] = await Promise.all([
    needBoost ? kkBoostCatalog(key).catch(() => null) : null,
    needNitro ? kkNitroCatalog(key).catch(() => null) : null,
  ]);
  for (const p of products) {
    const link = p.kingkong!;
    if (link.kind === "boost" && boost) {
      const row = boost.items.find((i) => i.months === link.months);
      const stock = boost.ordering_paused || !row ? 0 : Math.floor(row.stock / link.count);
      setKingkongStock(p.id, stock);
    } else if (link.kind === "nitro" && nitro) {
      const row = nitro.items.find((i) => i.kind === link.nitro);
      setKingkongStock(p.id, row ? row.stock : 0);
    }
  }
}

// ───────── 구매 ─────────

type PurchaseResult = { ok: true; order: Order; orders: Order[] } | { ok: false; error: string };

/** 초대 링크에서 코드만 (discord.gg/abc → abc) */
export function inviteCode(value: string) {
  const m = value.trim().match(/(?:discord\.gg|discord(?:app)?\.com\/invite)\/([A-Za-z0-9-]{2,})/i);
  return m?.[1] ?? value.trim();
}

function linkLabel(link: KingkongLink) {
  if (link.kind === "boost") return `서버 부스트 ${link.count}개 (${link.months}개월)`;
  if (link.kind === "nitro") return link.nitro === "nitro" ? "니트로" : link.nitro === "classic" ? "니트로 클래식" : "니트로 베이직";
  if (link.kind === "rdeco") return link.category === "nameplate" ? "랜덤 네임플레이트" : link.category === "profile" ? "랜덤 프로필 효과" : link.category === "frame" ? "랜덤 프로필 테두리" : "랜덤 장식";
  return "장식";
}

/** 공급처 쪽 문제는 손님에게 자세히 보이지 않고 관리자 로그로 보낸다 */
async function notifyAdmin(shopId: string, title: string, lines: string[]) {
  try {
    const { postAdminLog } = await import("@/lib/discord/logs");
    postAdminLog(shopId, { title, lines });
  } catch (err) {
    console.error("[kingkong] admin log failed", err);
  }
}

export async function purchaseKingkong(
  shopId: string,
  userId: string,
  product: Product,
  opts: {
    quantity: number;
    suppressDiscordNotify?: boolean;
    unitPriceOverride?: number;
    buyerInput?: string | null;
    /** 손님이 고른 장식 이름 (선택 장식) */
    itemName?: string;
    /** 고른 장식의 이름 · 종류 · 그림 (이용 로그에 보인다) */
    deco?: Omit<OrderDeco, "random">;
    gift?: GiftTarget;
  },
): Promise<PurchaseResult> {
  const link = product.kingkong!;
  const quantity = Math.max(1, Math.floor(opts.quantity));
  /** 자동지급을 할 수 없을 때: 주문은 받고 관리자가 직접 지급한다 (공급처에는 주문하지 않음) */
  const acceptManually = async (reason: string[]) => {
    const r = purchaseWithPoints(shopId, userId, product.id, {
      quantity,
      suppressDiscordNotify: opts.suppressDiscordNotify,
      unitPriceOverride: opts.unitPriceOverride,
      gift: opts.gift,
      ...(opts.deco ? { decos: Array.from({ length: quantity }, () => ({ ...opts.deco!, random: false })) } : {}),
      manual: true,
    });
    if (r.ok) {
      await notifyAdmin(shopId, "자동지급 대신 수동지급으로 접수", [
        `상품: ${product.name} × ${quantity}`,
        `주문번호: ${r.order.orderUuid}`,
        ...(opts.itemName ? [`고른 장식: ${opts.itemName}${link.kind === "deco" ? ` (${link.sku})` : ""}`] : []),
        ...reason,
        "손님 주문은 지급 대기로 들어왔어요. 직접 지급해 주세요.",
      ]);
    }
    return r;
  };
  const key = getKingkongKey(shopId);
  if (!key) return acceptManually(["사유: KINGKONG API 키가 없어요."]);
  if (quantity > 20) return { ok: false, error: "한 번에 20개까지 구매할 수 있어요." };

  const precheck = purchasePrecheck(shopId, userId, product.id, quantity, opts.unitPriceOverride);
  if (precheck) return { ok: false, error: precheck };

  // 1) 견적 — 가격 · 재고 · 초대 링크를 결제 전에 확인
  let expectedTotal = 0;
  let boostQuoteId: string | null = null;
  // 랜덤 장식: 고른 장식 (같은 장식끼리 묶어 주문하고, 주문 순서대로 이름을 붙인다)
  let decoItems: { sku: string; quantity: number }[] = [];
  let picked: string[] | undefined;
  let decos: OrderDeco[] | undefined = opts.deco ? Array.from({ length: quantity }, () => ({ ...opts.deco!, random: false })) : undefined;
  try {
    if (link.kind === "rdeco") {
      const picks = await pickRandomDecos(key, link.category ?? "deco", link.maxCost, quantity);
      if (!picks) return { ok: false, error: "지금은 지급할 수 있는 장식이 없어요. 잠시 후 다시 시도해 주세요." };
      const order = new Map<string, { sku: string; name: string; image: string | null; n: number }>();
      for (const p of picks) {
        const row = order.get(p.sku);
        if (row) row.n++;
        else order.set(p.sku, { sku: p.sku, name: p.name, image: p.image, n: 1 });
      }
      decoItems = [...order.values()].map((x) => ({ sku: x.sku, quantity: x.n }));
      picked = [...order.values()].flatMap((x) => Array.from({ length: x.n }, () => x.name));
      decos = [...order.values()].flatMap((x) => Array.from({ length: x.n }, () => ({ name: x.name, category: link.category ?? "deco", image: x.image, random: true })));
      const q = await kkCall<{ total: number; errors?: unknown[] }>(key, "/quote", { method: "POST", body: { items: decoItems } });
      if ((q.errors && q.errors.length) || !q.total) {
        console.warn("[kingkong] random deco quote errors", product.id, JSON.stringify(q.errors ?? []).slice(0, 300));
        decoPools.clear();
        return { ok: false, error: "지금은 구매할 수 없는 상품이에요. 잠시 후 다시 시도해 주세요." };
      }
      expectedTotal = q.total;
    } else if (link.kind === "deco") {
      const q = await kkCall<{ total: number; errors?: unknown[]; items?: unknown[] }>(key, "/quote", {
        method: "POST",
        body: { items: [{ sku: link.sku, quantity }] },
      });
      if ((q.errors && q.errors.length) || !q.total) {
        console.warn("[kingkong] deco quote errors", product.id, JSON.stringify(q.errors ?? []).slice(0, 300));
        return { ok: false, error: "지금은 구매할 수 없는 상품이에요. 잠시 후 다시 시도해 주세요." };
      }
      expectedTotal = q.total;
      if (opts.itemName) picked = Array.from({ length: quantity }, () => opts.itemName!);
    } else if (link.kind === "nitro") {
      const cat = await kkNitroCatalog(key);
      const row = cat.items.find((i) => i.kind === link.nitro);
      if (!row || row.stock < quantity) return { ok: false, error: row && row.stock > 0 ? `재고 부족 (남은 ${row.stock}개)` : "품절" };
      expectedTotal = row.price * quantity;
    } else {
      const invite = opts.buyerInput ? inviteCode(opts.buyerInput) : "";
      if (!invite) return { ok: false, error: "부스트를 받을 서버 초대 링크를 적어 주세요." };
      const boosts = link.count * quantity;
      if (boosts > 100) return { ok: false, error: "부스트는 한 번에 100개까지 주문할 수 있어요." };
      const q = await kkCall<{ quote_id: string; total: number }>(key, "/boost/stock/quote", {
        method: "POST",
        body: { months: link.months, quantity: boosts, invite },
      });
      boostQuoteId = q.quote_id;
      expectedTotal = q.total;
    }
  } catch (err) {
    if (err instanceof KingkongError) {
      if (err.status === 400 || err.status === 422) {
        return {
          ok: false,
          error: err.message || (link.kind === "boost" ? "서버 초대 링크를 확인해 주세요." : "지금은 구매할 수 없는 상품이에요."),
        };
      }
      if (err.status === 409) return { ok: false, error: "재고가 부족해요. 잠시 후 다시 시도해 주세요." };
    }
    console.error("[kingkong] quote failed", err);
    return { ok: false, error: "자동지급 연결에 실패했어요. 잠시 후 다시 시도해 주세요." };
  }

  // 공급가가 판매가보다 비싸면 자동으로 주문하지 않는다
  if (expectedTotal > product.price * quantity) {
    return acceptManually([
      `사유: 공급가가 판매가보다 비싸요 (공급가 ${expectedTotal.toLocaleString()}원, 판매가 ${(product.price * quantity).toLocaleString()}원)`,
      "판매가를 올리면 다음 주문부터 자동으로 지급돼요.",
    ]);
  }

  // 2) 공급처 잔액 확인
  try {
    const me = await kkCall<{ balance: number }>(key, "/balance");
    if (me.balance < expectedTotal) {
      return acceptManually([
        `사유: KINGKONG 잔액 부족 (필요 ${expectedTotal.toLocaleString()}원, 잔액 ${me.balance.toLocaleString()}원)`,
        "잔액을 충전하면 다음 주문부터 자동으로 지급돼요.",
      ]);
    }
  } catch (err) {
    console.error("[kingkong] balance check failed", err);
    return { ok: false, error: "자동지급 연결에 실패했어요. 잠시 후 다시 시도해 주세요." };
  }

  // 3) 포인트 차감 — 주문은 지급 대기
  const result = purchaseWithPoints(shopId, userId, product.id, {
    quantity,
    suppressDiscordNotify: opts.suppressDiscordNotify,
    unitPriceOverride: opts.unitPriceOverride,
    gift: opts.gift,
    ...(decos ? { decos } : {}),
    external: { pending: true, codes: Array.from({ length: quantity }, () => ""), stockLeft: product.kingkongStock ?? 0 },
  });
  if (!result.ok) return result;
  const orderIds = result.orders.map((o) => o.id);

  // 4) KINGKONG 주문 (네트워크 오류면 같은 Idempotency-Key 로 한 번 더)
  const idem = `vendix-${orderIds[0]}`;
  let kkId: string | null = null;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2 && !kkId; attempt++) {
    try {
      if (link.kind === "deco" || link.kind === "rdeco") {
        const r = await kkCall<{ order_id: string }>(key, "/order", {
          method: "POST",
          body: { items: link.kind === "rdeco" ? decoItems : [{ sku: link.sku, quantity }], expected_total: expectedTotal },
          idempotencyKey: idem,
        });
        kkId = r.order_id;
      } else if (link.kind === "nitro") {
        const r = await kkCall<{ order_id?: string; id?: string }>(key, "/nitro/order", {
          method: "POST",
          body: { kind: link.nitro, quantity, expected_total: expectedTotal },
          idempotencyKey: idem,
        });
        kkId = r.order_id ?? r.id ?? null;
      } else {
        const r = await kkCall<{ order_id?: string; id?: string }>(key, "/boost/stock/order", {
          method: "POST",
          body: { quote_id: boostQuoteId },
          idempotencyKey: idem,
        });
        kkId = r.order_id ?? r.id ?? null;
      }
    } catch (err) {
      lastErr = err;
      // 응답을 받은 오류(가격 변경 · 잔액 부족 등)는 다시 보내지 않는다
      if (err instanceof KingkongError && !err.retryable) break;
    }
  }

  if (!kkId) {
    const msg = lastErr instanceof Error ? lastErr.message : "주문 실패";
    console.error("[kingkong] order failed", product.id, msg);
    failExternalOrders(shopId, orderIds, `자동지급 주문 실패: ${msg}`, true);
    await notifyAdmin(shopId, "KINGKONG 주문 실패", [`상품: ${product.name} × ${quantity}`, `사유: ${msg}`, "손님 포인트는 돌려줬어요."]);
    const priceChanged = lastErr instanceof KingkongError && lastErr.status === 409;
    return {
      ok: false,
      error: priceChanged
        ? "공급 가격이 바뀌어 주문하지 못했어요. 포인트는 돌려 드렸어요."
        : "자동지급 주문에 실패했어요. 포인트는 돌려 드렸어요. 잠시 후 다시 시도해 주세요.",
    };
  }

  // 랜덤 장식은 지급 확인을 일반 장식과 같은 길로 (공급처 주문 종류가 같다)
  tagKingkongOrders(shopId, orderIds, kkId, link.kind === "rdeco" ? "deco" : link.kind, link.kind === "boost" ? link.count : 1, picked);

  // 장식 · 니트로는 보통 몇 초 안에 끝나므로 잠깐 뒤에 한 번 확인한다
  void import("@/lib/discord/schedule").then(({ scheduleDiscordBackground }) =>
    scheduleDiscordBackground(
      new Promise((r) => setTimeout(r, 6000)).then(() => pollKingkongJob(shopId, kkId!)).catch(() => null),
    ),
  );

  const fresh = getOrdersByIds(orderIds);
  return { ok: true, order: fresh[0]!, orders: fresh };
}

// ───────── 지급 확인 ─────────

type KkOrderStatus = {
  status: string;
  codes?: string[];
  refunded?: number;
  delivered?: number;
  quantity?: number;
  no_refund_reason?: string;
  server_name?: string;
  needs_review?: boolean;
};

async function dmUser(shopId: string, userId: string | null, content: string) {
  if (!userId) return;
  const discordId = getShopUserDiscordId(shopId, userId);
  if (!discordId) return;
  try {
    const { sendDiscordDm } = await import("@/lib/discord/dm");
    await sendDiscordDm(discordId, { content: content.slice(0, 1900) }, shopId);
  } catch (err) {
    console.error("[kingkong] dm failed", err);
  }
}

/** KINGKONG 주문 하나의 상태를 보고 지급 대기 주문을 채우거나 환불한다 */
export async function pollKingkongJob(shopId: string, kkId: string) {
  const orders = listPendingKingkongOrders().get(kkId)?.filter((o) => o.shopId === shopId);
  if (!orders?.length) return "none";
  const key = getKingkongKey(shopId);
  if (!key) return "no-key";
  const kind = orders[0]!.kk!.kind;
  const path =
    kind === "boost" ? `/boost/stock/orders/${kkId}` : kind === "nitro" ? `/nitro/order/${kkId}` : `/order/${kkId}`;

  let st: KkOrderStatus;
  try {
    st = await kkCall<KkOrderStatus & { order?: KkOrderStatus }>(key, path).then((r) => r.order ?? r);
  } catch (err) {
    if (err instanceof KingkongError && err.status === 404) {
      failExternalOrders(shopId, orders.map((o) => o.id), "자동지급 주문을 찾지 못했어요.", true);
      await notifyAdmin(shopId, "KINGKONG 주문 없음", [`주문번호 ${kkId}`, "손님 포인트는 돌려줬어요."]);
      return "missing";
    }
    throw err;
  }

  const product = getProductById(orders[0]!.productId);
  const productName = product?.name ?? "상품";
  const shopName = getShopById(shopId)?.name ?? "상점";
  const userId = orders[0]!.userId;
  const status = st.status;
  // 선물이면 환불 소식은 값을 낸 사람에게, 지급 소식은 받은 사람에게 보낸다
  const gift = orders[0]!.gift ?? null;
  const tellPayer = (points: number) =>
    gift && points > 0
      ? dmUser(shopId, gift.fromUserId, `**${gift.toName}**님께 보낸 선물 「${productName}」을(를) 지급하지 못해 ${points.toLocaleString()}P를 돌려 드렸어요.`)
      : Promise.resolve();

  if (status === "paid" || status === "processing") {
    const age = Date.now() - new Date(orders[0]!.kk!.at).getTime();
    if (age > GIVE_UP_MS) {
      clearKingkongTags(orders.map((o) => o.id));
      await notifyAdmin(shopId, "KINGKONG 지급 지연", [
        `${productName} · 주문번호 ${kkId}`,
        "3일이 지나도 끝나지 않아 자동 확인을 멈췄어요. 주문 관리에서 직접 처리해 주세요.",
      ]);
      return "stale";
    }
    return "waiting";
  }

  if (kind !== "boost") {
    const codes = (st.codes ?? []).filter((c) => typeof c === "string" && c);
    const done = orders.slice(0, codes.length).map((o, i) => ({ orderId: o.id, code: codes[i]! }));
    const rest = orders.slice(codes.length).map((o) => o.id);
    if (status === "delivered" || status === "partial" || status === "failed") {
      const completed = completeExternalOrders(shopId, done);
      const failed = rest.length
        ? failExternalOrders(shopId, rest, "공급처에서 지급하지 못해 포인트를 돌려 드렸어요.", true)
        : { orders: [], refunded: 0 };
      const lines = [`**${shopName}** ${productName} 지급 결과`];
      // 랜덤 장식은 어떤 장식이 나왔는지 이름을 앞에 붙인다
      const pickedOf = new Map(orders.map((o) => [o.id, o.kk?.picked ?? null]));
      if (completed.length)
        lines.push(
          "",
          "아래 링크를 눌러 받아 주세요.",
          ...completed.map((o) => `${pickedOf.get(o.id) ? `**${pickedOf.get(o.id)}** ` : ""}${o.dispensedCode ?? ""}`),
        );
      if (gift) await tellPayer(failed.refunded);
      else if (failed.refunded) lines.push("", `${failed.orders.length}개는 지급하지 못해 ${failed.refunded.toLocaleString()}P를 돌려 드렸어요.`);
      if (!gift || completed.length) await dmUser(shopId, userId, lines.join("\n"));
      if (failed.orders.length) {
        await notifyAdmin(shopId, "KINGKONG 일부 실패", [`${productName} · 주문번호 ${kkId}`, `지급 ${completed.length}개 · 환불 ${failed.orders.length}개`]);
      }
      return status;
    }
    return "unknown";
  }

  // 부스트: delivered 개수를 주문마다 나눠서 본다
  if (status === "delivered" || status === "partial" || status === "failed" || status === "completed") {
    const delivered = Math.max(0, Math.floor(st.delivered ?? (status === "delivered" ? Infinity : 0)));
    const noRefund = status === "completed" && (st.no_refund_reason ?? "").trim();
    const server = st.server_name ? `, 서버: ${st.server_name}` : "";
    const months = product?.kingkong?.kind === "boost" ? product.kingkong.months : null;
    const label = months ? `${months}개월` : "";
    let refundedTotal = 0;
    let doneCount = 0;
    let failCount = 0;
    for (const o of orders) {
      const per = o.kk!.count;
      const got = Math.min(per, Math.max(0, delivered - o.kk!.idx * per));
      if (got >= per) {
        completeExternalOrders(shopId, [{ orderId: o.id, code: `서버 부스트 ${per}개 ${label} 적용 완료${server}` }]);
        doneCount++;
      } else if (noRefund) {
        // 손님 쪽 문제(초대 링크 만료 등)로 공급처도 환불하지 않은 경우
        completeExternalOrders(shopId, [
          { orderId: o.id, code: `서버 부스트 ${got}/${per}개 적용${server}\n적용되지 않은 부스트: ${noRefund}` },
        ]);
        failCount++;
      } else if (got > 0) {
        completeExternalOrders(shopId, [{ orderId: o.id, code: `서버 부스트 ${got}/${per}개 적용${server} (나머지는 환불)` }]);
        const back = Math.floor((o.amount * (per - got)) / per);
        if (back > 0 && o.userId) {
          const r = changeUserPoints(shopId, orderPayerId(o)!, back, "order.refund", { orderId: o.id, kk: kkId, partial: true });
          if (r.ok) refundedTotal += back;
        }
        failCount++;
      } else {
        const r = failExternalOrders(shopId, [o.id], "부스트를 적용하지 못해 포인트를 돌려 드렸어요.", true);
        refundedTotal += r.refunded;
        failCount++;
      }
    }
    const lines = [`**${shopName}** ${productName}`];
    if (doneCount && !failCount) lines.push(`서버 부스트 적용이 끝났어요${server}.`);
    else if (noRefund) lines.push(`부스트 일부를 적용하지 못했어요. 사유: ${noRefund}`, "초대 링크 문제는 환불되지 않아요. 문의는 티켓으로 남겨 주세요.");
    else lines.push(`부스트 일부를 적용하지 못했어요.${refundedTotal && !gift ? ` ${refundedTotal.toLocaleString()}P를 돌려 드렸어요.` : ""}`);
    await dmUser(shopId, userId, lines.join("\n"));
    await tellPayer(refundedTotal);
    if (failCount) {
      await notifyAdmin(shopId, "KINGKONG 부스트 일부 실패", [
        `${productName} · 주문번호 ${kkId}`,
        `적용 ${st.delivered ?? 0}/${st.quantity ?? "?"} · 상태 ${status}${noRefund ? ` · 환불 불가: ${noRefund}` : ""}`,
        refundedTotal ? `손님에게 ${refundedTotal.toLocaleString()}P 환불` : "",
      ].filter(Boolean));
    }
    return status;
  }
  return "unknown";
}

let lastStockAt = 0;

/** 크론(1분) — 지급 대기 중인 KINGKONG 주문을 모두 확인하고, 5분마다 재고도 맞춘다 */
export async function pollKingkongAll() {
  const groups = listPendingKingkongOrders();
  const results: Record<string, string> = {};
  for (const [kkId, orders] of groups) {
    try {
      results[kkId] = await pollKingkongJob(orders[0]!.shopId, kkId);
    } catch (err) {
      results[kkId] = `error: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
  if (Date.now() - lastStockAt > 5 * 60_000) {
    lastStockAt = Date.now();
    for (const sid of listKingkongShopIds()) await refreshKingkongStock(sid).catch((err) => console.error("[kingkong] stock", err));
  }
  return { pending: groups.size, results };
}
