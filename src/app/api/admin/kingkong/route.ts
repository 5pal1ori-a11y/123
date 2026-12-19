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
  };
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
]);

function slugFor(shopId: string, link: KingkongLink) {
  const base =
    link.kind === "deco" ? `kk-${link.sku.slice(-10)}` : link.kind === "nitro" ? `kk-${link.nitro}` : `kk-boost-${link.months}m-${link.count}`;
  const taken = new Set(listProductsAdmin(shopId).map((p) => p.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; i < 200; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${Date.now().toString(36)}`;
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
      category: body.category || (link.kind === "boost" ? "서버 부스트" : link.kind === "nitro" ? "니트로" : "디스코드 장식"),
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
