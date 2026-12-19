import { NextResponse } from "next/server";
import { assertSameOrigin, isShop, isShopAdmin, requireShop, serverError, unauthorized } from "@/lib/api";
import { getStoreForRead, initStore } from "@/lib/store";
import { getChecklockDb, resolveChecklock, runChecklock } from "@/lib/checklock";

export const dynamic = "force-dynamic";

/** 체크락 상태 목록 */
export async function GET(request: Request) {
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  const db = await getChecklockDb(shop.id);
  const { listProducts } = await import("@/lib/store");
  const avail = new Set(listProducts(shop.id).filter((p) => p.availableCount > 0).map((p) => p.id));
  // 판매 중(재고 있음)이거나 체크락이 멈춘 상품만 보여 준다
  const products = getStoreForRead().products.filter(
    (p) => p.shopId === shop.id && p.productKind === "mc_account" && (avail.has(p.id) || db.entries[p.id]?.stopped),
  );
  const rows = products.map((p) => {
    const e = db.entries[p.id];
    return {
      productId: p.id,
      name: p.name,
      active: p.active,
      lastAt: e?.lastAt ?? null,
      issue: e?.issue ?? null,
      stopped: Boolean(e?.stopped),
      strikes: e?.strikes ?? 0,
    };
  });
  return NextResponse.json({ lastRun: db.lastRun, rows }, { headers: { "cache-control": "no-store" } });
}

/** 지금 점검 */
export async function POST(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  try {
    return NextResponse.json(await runChecklock(shop.id, true));
  } catch (err) {
    return serverError(err);
  }
}

/** 「문제 해결」 — 문제 기록을 지우고 판매를 다시 켠다 */
export async function PATCH(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  const body = (await request.json().catch(() => null)) as { productId?: unknown } | null;
  const productId = typeof body?.productId === "string" ? body.productId.slice(0, 80) : "";
  if (!productId) return NextResponse.json({ error: "상품을 골라 주세요." }, { status: 400 });
  try {
    const r = await resolveChecklock(shop.id, productId);
    return NextResponse.json(r, { status: r.ok ? 200 : 404 });
  } catch (err) {
    return serverError(err);
  }
}
