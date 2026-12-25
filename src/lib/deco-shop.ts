/** 선택 장식 — 디스코드 프로필 꾸미기를 검색해서 골라 산다. 판매가 = 공급가 + 500원 */
import { getKingkongKey, kkCatalog, purchaseKingkong, type KkCatalogItem } from "@/lib/kingkong";
import { DECO_PICK_PRODUCT_ID, getProductById, setOrderBuyerInput } from "@/lib/store";

export const DECO_MARGIN = 500;
export const DECO_PAGE = 40;
export const DECO_CATEGORIES = ["deco", "nameplate", "profile", "frame", "bundle"] as const;
export type DecoCategory = (typeof DECO_CATEGORIES)[number];

/** 이름이 같은 장식이 종류별로 있어서 주문에는 종류도 함께 남긴다 */
const KIND: Record<string, string> = {
  deco: "프로필 장식",
  nameplate: "네임플레이트",
  profile: "프로필 효과",
  frame: "프로필 테두리",
  bundle: "번들",
};

export type DecoItem = {
  sku: string;
  name: string;
  category: string;
  /** 판매가 (공급가는 손님에게 보내지 않는다) */
  price: number;
  image: string | null;
  /** 프로필 테두리: 위 · 가운데 · 아래에 겹치는 그림 */
  layers?: { anchor: string; url: string; back: boolean }[];
};

const CDN = "https://cdn.discordapp.com/";
const saleImage = (url: string | null | undefined) => (url && url.startsWith(CDN) ? url : null);

function fromLive(it: KkCatalogItem): DecoItem {
  const layers = (it.preview?.frame?.layers ?? [])
    .filter((l) => saleImage(l.url))
    .map((l) => ({ anchor: l.anchor ?? "top", url: l.url!, back: Boolean(l.back) }));
  return {
    sku: it.sku,
    name: it.name,
    category: it.category ?? "deco",
    price: it.price + DECO_MARGIN,
    image: saleImage(it.image),
    ...(it.category === "frame" && layers.length ? { layers } : {}),
  };
}

type SavedRow = [sku: string, name: string, category: string, cost: number, image: string, layers?: [string, string, number, string][]];

/** API 키가 없거나 공급처가 응답하지 않을 때 쓰는 저장된 목록 (2026-12-25 기준) */
async function savedRows() {
  return (await import("@/data/deco-catalog.json")).default as unknown as SavedRow[];
}
function fromSaved([sku, name, category, cost, image, layers]: SavedRow): DecoItem {
  return {
    sku,
    name,
    category,
    price: cost + DECO_MARGIN,
    image: image ? CDN + image : null,
    ...(layers ? { layers: layers.map(([anchor, url, back]) => ({ anchor, url: CDN + url, back: Boolean(back) })) } : {}),
  };
}

const sellable = (it: KkCatalogItem) => it.purchasable !== false && Boolean(it.sku) && it.price > 0;

const cache = new Map<string, { at: number; data: { items: DecoItem[]; total: number } }>();
const CACHE_MS = 5 * 60_000;

export async function searchDeco(shopId: string, q: { q: string; category: DecoCategory | null; offset: number }) {
  const key = getKingkongKey(shopId);
  if (key) {
    const id = `${shopId}|${q.category ?? ""}|${q.offset}|${q.q}`;
    const hit = cache.get(id);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
    try {
      const r = await kkCatalog(key, { q: q.q || undefined, category: q.category ?? undefined, offset: q.offset, limit: DECO_PAGE });
      const data = { items: (r.items ?? []).filter(sellable).map(fromLive), total: r.total ?? 0 };
      if (cache.size > 200) cache.clear();
      cache.set(id, { at: Date.now(), data });
      return data;
    } catch (err) {
      console.warn("[deco] live catalog failed", err instanceof Error ? err.message : err);
    }
  }
  const word = q.q.toLowerCase().replace(/\s+/g, "");
  const rows = (await savedRows()).filter(
    (r) => (!q.category || r[2] === q.category) && (!word || r[1].toLowerCase().replace(/\s+/g, "").includes(word)),
  );
  return { items: rows.slice(q.offset, q.offset + DECO_PAGE).map(fromSaved), total: rows.length };
}

async function findDeco(shopId: string, sku: string): Promise<DecoItem | null> {
  const key = getKingkongKey(shopId);
  if (key) {
    try {
      const it = (await kkCatalog(key, { q: sku, limit: 5 })).items?.find((i) => i.sku === sku);
      return it && sellable(it) ? fromLive(it) : null;
    } catch (err) {
      console.warn("[deco] live item failed", err instanceof Error ? err.message : err);
    }
  }
  const row = (await savedRows()).find((r) => r[0] === sku);
  return row ? fromSaved(row) : null;
}

export function decoOnSale(shopId: string) {
  const p = getProductById(DECO_PICK_PRODUCT_ID);
  return p && p.shopId === shopId && p.active ? p : null;
}

export async function buyDeco(shopId: string, userId: string, sku: string, shownPrice: number) {
  const product = decoOnSale(shopId);
  if (!product) return { ok: false as const, error: "지금은 선택 장식을 판매하지 않아요." };
  const item = await findDeco(shopId, sku);
  if (!item) return { ok: false as const, error: "지금은 구매할 수 없는 장식이에요. 다른 장식을 골라 주세요." };
  if (item.price !== shownPrice) {
    return { ok: false as const, error: `가격이 ${item.price.toLocaleString("ko-KR")}원으로 바뀌었어요. 확인하고 다시 눌러 주세요.`, price: item.price };
  }
  const itemName = `${item.name} (${KIND[item.category] ?? "장식"})`;
  const result = await purchaseKingkong(
    shopId,
    userId,
    { ...product, name: `선택 장식: ${itemName}`, price: item.price, kingkong: { kind: "deco", sku } },
    { quantity: 1, unitPriceOverride: item.price, itemName },
  );
  if (!result.ok) return result;
  const input = { label: "고른 장식", value: itemName };
  setOrderBuyerInput(shopId, [result.order.id], input);
  return { ok: true as const, order: { ...result.order, buyerInput: input }, item };
}
