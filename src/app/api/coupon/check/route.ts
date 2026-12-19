import { NextResponse } from "next/server";
import { badRequest, isShop, requireShop } from "@/lib/api";
import { assertSameOrigin } from "@/lib/csrf";
import { getUserSession } from "@/lib/session-server";
import { checkShopCoupon, initStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/** 장바구니 쿠폰 확인 — 할인율만 알려주고, 실제 사용은 결제할 때 */
export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  const session = await getUserSession(shop.slug, request);
  if (!session) return NextResponse.json({ error: "로그인 후 쿠폰을 쓸 수 있어요." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { code?: string } | null;
  if (!body?.code?.trim()) return badRequest("쿠폰 코드를 입력해 주세요.");
  const r = checkShopCoupon(shop.id, body.code.slice(0, 40));
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ code: r.coupon.code, discountPercent: r.coupon.discountPercent });
}
