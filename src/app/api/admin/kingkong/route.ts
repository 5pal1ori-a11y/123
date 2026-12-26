import { NextResponse } from "next/server";
import { z } from "zod";
import {
  assertSameOrigin,
  badRequest,
  forbidden,
  isShop,
  isShopAdmin,
  isShopOwnerAdmin,
  requireShop,
  serverError,
  unauthorized,
} from "@/lib/api";
import { buyerInputPreset } from "@/lib/buyer-input";
import {
  getKingkongKey,
  KingkongError,
  kkBoostCatalog,
  kkCatalog,
  kkMe,
  kkNitroCatalog,
  pollKingkongAll,
  refreshKingkongStock,
} from "@/lib/kingkong";
import { secretLast4 } from "@/lib/security";
import {
  createProduct,
  getShopSettings,
  initStore,
  listKingkongProducts,
  listPendingKingkongOrders,
  listProductsAdmin,
  updateProduct,
  persistAsync,
  saveKingkongKey,
} from "@/lib/store";
import type { KingkongLink } from "@/lib/types";

export const dynamic = "force-dynamic";

function snapshot(shopId: string) {
  const pending = [...listPendingKingkongOrders().values()].filter((list) => list[0]?.shopId === shopId);
  return {
    keyHint: secretLast4(getShopSettings(shopId).kingkongApiKey),
    configured: Boolean(getKingkongKey(shopId)),
    pending: pending.map((list) => ({
      kkId: list[0]!.kk!.id,
      kind: list[0]!.kk!.kind,
      productId: list[0]!.productId,
      orders: list.length,
      at: list[0]!.kk!.at,
    })),
    products: listKingkongProducts(shopId).map((p) => ({
      id: p.id,
      name: p.name,
      price: p.price,
      active: p.active,
      thumbnail: p.thumbnail ?? null,
      kingkong: p.kingkong,
      stock: p.kingkongStock ?? null,
    })),
    // 아직 연동 안 된 상품 (기존 수동 상품을 자동지급으로 바꿀 때)
    others: listProductsAdmin(shopId)
      .filter((p) => !p.kingkong)
      .map((p) => ({ id: p.id, name: p.name, price: p.price, active: p.active, category: p.category ?? null, suggest: suggestLink(p.name) })),
  };
}

/** 상품 이름으로 연동 종류 짐작 (관리자가 고를 수 있게 기본값만) */
function suggestLink(name: string): KingkongLink | null {
  const n = name.replace(/\s+/g, "");
  if (/랜덤장식|랜장/.test(n)) return { kind: "rdeco", maxCost: 1900 };
  if (/니트로/.test(n)) return { kind: "nitro", nitro: /클래식/.test(n) ? "classic" : /베이직/.test(n) ? "basic" : "nitro" };
  if (/부스트/.test(n)) {
    const months = /3개월/.test(n) ? 3 : /2개월/.test(n) ? 2 : 1;
    const m = n.match(/(\d{1,3})개(?!월)/);
    return { kind: "boost", months, count: m ? Math.min(100, Math.max(1, Number(m[1]))) : 14 };
  }
  return null;
}

function kkMessage(err: unknown) {
  if (err instanceof KingkongError) return err.message;
  return err instanceof Error ? err.message : "연결 실패";
}

export async function GET(request: Request) {
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  return NextResponse.json(snapshot(shop.id));
}

const linkSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("deco"), sku: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/) }),
  z.object({ kind: z.literal("nitro"), nitro: z.enum(["nitro", "classic", "basic"]) }),
  z.object({ kind: z.literal("boost"), months: z.union([z.literal(1), z.literal(2), z.literal(3)]), count: z.number().int().min(1).max(100) }),
  z.object({ kind: z.literal("rdeco"), maxCost: z.number().int().min(1_000).max(20_000), category: z.enum(["nameplate", "profile", "frame"]).optional() }),
]);

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), key: z.string().max(200).nullable() }),
  z.object({ action: z.literal("test") }),
  z.object({
    action: z.literal("catalog"),
    q: z.string().max(60).optional(),
    category: z.enum(["deco", "nameplate", "profile", "frame", "bundle", "other"]).optional(),
    offset: z.number().int().min(0).max(10000).optional(),
  }),
  z.object({ action: z.literal("supply") }),
  z.object({
    action: z.literal("create"),
    link: linkSchema,
    name: z.string().trim().min(1).max(80),
    price: z.number().int().min(1).max(10_000_000),
    category: z.string().trim().max(40).optional(),
    thumbnail: z.string().url().max(500).nullable().optional(),
    description: z.string().max(2000).optional(),
  }),
  z.object({ action: z.literal("poll") }),
  z.object({ action: z.literal("starter") }),
  z.object({ action: z.literal("link"), productId: z.string().min(1).max(80), link: linkSchema.nullable() }),
]);

function slugFor(shopId: string, link: KingkongLink) {
  const base =
    link.kind === "deco"
      ? `kk-${link.sku.slice(-10)}`
      : link.kind === "nitro"
        ? `kk-${link.nitro}`
        : link.kind === "rdeco"
          ? `kk-random-deco-${link.maxCost}`
          : `kk-boost-${link.months}m-${link.count}`;
  const taken = new Set(listProductsAdmin(shopId).map((p) => p.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; i < 200; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${Date.now().toString(36)}`;
}

function categoryFor(link: KingkongLink) {
  return link.kind === "boost" ? "서버 부스트" : link.kind === "nitro" ? "니트로" : link.kind === "rdeco" ? "랜덤 장식" : "디스코드 장식";
}

const sameLink = (a: KingkongLink | null | undefined, b: KingkongLink) => JSON.stringify(a ?? null) === JSON.stringify(b);
/** 공급가에 30% 를 붙여 100원 단위로 올린 판매가 (관리자가 나중에 고칠 수 있다) */
const salePrice = (cost: number) => Math.max(100, Math.ceil((cost * 1.3) / 100) * 100);

/** 기본 상품 한 번에 만들기: 랜덤 장식 · 니트로 · 서버 부스트 (이미 같은 연동 상품이 있으면 건너뜀) */
async function createStarterProducts(shopId: string, key: string) {
  const [boost, nitro] = await Promise.all([kkBoostCatalog(key), kkNitroCatalog(key)]);
  const plan: { name: string; link: KingkongLink; cost: number; description: string }[] = [
    {
      name: "랜덤 장식",
      link: { kind: "rdeco", maxCost: 1900 },
      cost: 1900,
      description: "디스코드 프로필 장식 중 하나가 무작위로 지급돼요. 결제하면 바로 자동으로 보내 드려요.",
    },
  ];
  for (const n of nitro.items) {
    if (n.kind !== "nitro" && n.kind !== "classic" && n.kind !== "basic") continue;
    plan.push({
      name: n.name || "니트로",
      link: { kind: "nitro", nitro: n.kind },
      cost: n.price,
      description: "디스코드 니트로 1개월이에요. 결제하면 바로 자동으로 보내 드려요.",
    });
  }
  for (const b of boost.items) {
    if (b.months !== 1 && b.months !== 2 && b.months !== 3) continue;
    for (const count of [2, 14]) {
      plan.push({
        name: `서버 부스트 ${count}개 (${b.months}개월)`,
        link: { kind: "boost", months: b.months, count },
        cost: b.price * count,
        description: `서버에 부스트 ${count}개를 ${b.months}개월 동안 넣어 드려요.${count >= 14 ? " 14개면 서버 레벨 3이 돼요." : ""} 구매할 때 서버 초대 링크를 적어 주세요.`,
      });
    }
  }
  const existing = listProductsAdmin(shopId);
  const created: { id: string; name: string; price: number }[] = [];
  for (const item of plan) {
    if (existing.some((p) => sameLink(p.kingkong, item.link))) continue;
    const product = createProduct(shopId, {
      name: item.name,
      slug: slugFor(shopId, item.link),
      price: salePrice(item.cost),
      category: categoryFor(item.link),
      thumbnail: null,
      description: item.description,
      active: true,
      kingkong: item.link,
      fulfillment: "auto",
      buyerInput: item.link.kind === "boost" ? buyerInputPreset("invite") : null,
    });
    created.push({ id: product.id, name: product.name, price: product.price });
  }
  return created;
}

export async function POST(request: Request) {
  await initStore();
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();

  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return badRequest("잘못된 요청입니다.");
    const body = parsed.data;

    if (body.action === "save") {
      if (!isShopOwnerAdmin(request, shop)) return forbidden("상점 소유자만 가능합니다.");
      const key = body.key?.trim() || null;
      if (key && !/^kk_[A-Za-z0-9_-]{8,}$/.test(key)) return badRequest("KINGKONG API 키(kk_live_…) 형식이 아니에요.");
      saveKingkongKey(shop.id, key);
      await persistAsync();
      return NextResponse.json(snapshot(shop.id));
    }

    const key = getKingkongKey(shop.id);
    if (!key) return badRequest("API 키를 먼저 저장해 주세요.");

    try {
      if (body.action === "test") {
        const me = await kkMe(key);
        return NextResponse.json({ ok: true, balance: me.balance, name: me.name ?? null, reseller: me.is_reseller ?? false });
      }
      if (body.action === "catalog") {
        return NextResponse.json(await kkCatalog(key, { q: body.q, category: body.category, offset: body.offset, limit: 40 }));
      }
      if (body.action === "supply") {
        const [boost, nitro, me] = await Promise.all([kkBoostCatalog(key), kkNitroCatalog(key), kkMe(key)]);
        return NextResponse.json({ boost, nitro, balance: me.balance });
      }
      if (body.action === "link") {
        const product = listProductsAdmin(shop.id).find((p) => p.id === body.productId);
        if (!product) return badRequest("상품을 찾지 못했어요.");
        const link = body.link as KingkongLink | null;
        updateProduct(shop.id, product.id, {
          kingkong: link,
          // 연결하면 자동지급, 풀면 수동 지급으로 돌린다
          fulfillment: link ? "auto" : "manual",
          ...(link?.kind === "boost" ? { buyerInput: buyerInputPreset("invite") } : {}),
        });
        await refreshKingkongStock(shop.id).catch(() => null);
        await persistAsync();
        return NextResponse.json(snapshot(shop.id));
      }
      if (body.action === "starter") {
        const created = await createStarterProducts(shop.id, key);
        await refreshKingkongStock(shop.id).catch(() => null);
        await persistAsync();
        return NextResponse.json({ ...snapshot(shop.id), createdCount: created.length, created });
      }
      if (body.action === "poll") {
        const result = await pollKingkongAll();
        await refreshKingkongStock(shop.id);
        await persistAsync();
        return NextResponse.json({ ...snapshot(shop.id), result });
      }
    } catch (err) {
      return NextResponse.json({ error: kkMessage(err) }, { status: 502 });
    }

    // create
    const link = body.link as KingkongLink;
    const product = createProduct(shop.id, {
      name: body.name,
      slug: slugFor(shop.id, link),
      price: body.price,
      category: body.category || categoryFor(link),
      thumbnail: body.thumbnail ?? null,
      description: body.description ?? "",
      active: true,
      kingkong: link,
      fulfillment: "auto",
      buyerInput: link.kind === "boost" ? buyerInputPreset("invite") : null,
    });
    await refreshKingkongStock(shop.id).catch(() => null);
    await persistAsync();
    return NextResponse.json({ ...snapshot(shop.id), created: product.id });
  } catch (err) {
    return serverError(err);
  }
}
