/** 선택 장식 — 디스코드 프로필 꾸미기를 검색해서 골라 산다. 판매가 = 공급가 + 500원 */
import { decoCandidates, getKingkongKey, kkCatalog, purchaseKingkong, type KkCatalogItem } from "@/lib/kingkong";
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

/** 랜덤 장식 상품의 공급가 상한 (store.ts 의 랜덤 장식 상품과 같게) */
const RANDOM_MAX_COST = 1900;

/** 랜덤 장식에서 실제로 나올 수 있는 장식 10개 */
export async function randomDecoSamples(category: DecoCategory) {
  const pool = (await savedRows()).filter((r) => r[2] === category && r[3] <= RANDOM_MAX_COST && (r[4] || r[5]?.length));
  const out: DecoItem[] = [];
  while (out.length < 10 && pool.length) out.push(fromSaved(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]!));
  return out;
}

const MATCH_PAGE = 8;

function toLab(hex: string): [number, number, number] {
  const lin = [0, 2, 4].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92;
  }) as [number, number, number];
  const [r, g, b] = lin;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** 밝기보다 색감 차이를 더 크게 본다 */
const labDistance = (a: number[], b: number[]) => Math.sqrt(0.5 * (a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2 + (a[2]! - b[2]!) ** 2);

/** 프로필 사진의 대표 색과 가까운 프로필 장식 (장식 색은 그림에서 미리 뽑아 둔 값) */
export async function matchDeco(shopId: string, colors: string[], page: number): Promise<DecoItem[]> {
  const palette = (await import("@/data/deco-colors.json")).default as unknown as Record<string, string[]>;
  const mine = colors.map(toLab);
  const weight = [0.5, 0.3, 0.2];
  // 지금 파는 장식과 지금 가격 (공급처가 응답하지 않으면 저장된 목록)
  const key = getKingkongKey(shopId);
  const live = key ? new Map((await decoCandidates(key, "deco").catch(() => [])).map((i) => [i.sku, i.price])) : new Map<string, number>();
  const scored = (await savedRows())
    .filter((r) => r[2] === "deco" && palette[r[0]]?.length && (!live.size || live.has(r[0])))
    .map((row) => {
      const theirs = palette[row[0]]!.map((c) => ({ lab: toLab(c), share: Number(c.slice(6)) / 100 }));
      // 장식 색마다 내 사진에서 가장 가까운 색까지의 거리 + 내 주된 색이 장식에 있는지
      const fit = theirs.reduce((n, t) => n + t.share * Math.min(...mine.map((m) => labDistance(m, t.lab))), 0);
      const cover = mine.reduce((n, m, i) => n + (weight[i] ?? 0) * Math.min(...theirs.map((t) => labDistance(m, t.lab))), 0);
      return { row, score: fit + cover * 0.7 };
    })
    .sort((a, b) => a.score - b.score);
  return scored.slice(page * MATCH_PAGE, (page + 1) * MATCH_PAGE).map(({ row }) => {
    const it = fromSaved(row);
    const cost = live.get(row[0]);
    return cost ? { ...it, price: cost + DECO_MARGIN } : it;
  });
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
    { quantity: 1, unitPriceOverride: item.price, itemName, deco: { name: item.name, category: item.category, image: item.image ?? null } },
  );
  if (!result.ok) return result;
  const input = { label: "고른 장식", value: itemName };
  setOrderBuyerInput(shopId, [result.order.id], input);
  return { ok: true as const, order: { ...result.order, buyerInput: input }, item };
}
