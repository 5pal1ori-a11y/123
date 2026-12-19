import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, badRequest, isShop, requireShop, unauthorized } from "@/lib/api";
import { getUserSession } from "@/lib/session-server";
import { initStore } from "@/lib/store";
import { syncUserCart } from "@/lib/winback";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const schema = z.object({
  items: z.array(z.object({ productId: z.string().min(1).max(80), quantity: z.number().int().min(0).max(99) })).max(50),
});

/** 로그인한 회원의 장바구니를 서버에도 남겨요 (장바구니 알림용) */
export async function PUT(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  const session = await getUserSession(shop.slug, request);
  if (!session) return unauthorized();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("장바구니 내용이 올바르지 않아요.");
  await syncUserCart(shop.id, session.user.id, parsed.data.items);
  return NextResponse.json({ ok: true });
}
