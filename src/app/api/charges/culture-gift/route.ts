import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, badRequest, isShop, requireShop, unauthorized } from "@/lib/api";
import { submitGiftPin } from "@/lib/culture-gift";
import { getUserSession } from "@/lib/session-server";
import { getPointCharge, getShopSettings, initStore } from "@/lib/store";
import { withLock } from "@/lib/world/kv";

const schema = z.object({
  chargeId: z.string().uuid(),
  pin: z.string().min(10).max(30),
});

export async function POST(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  const session = await getUserSession(shop.slug);
  if (!session) return unauthorized();

  try {
    const json = await request.json();
    const parsed = schema.safeParse(json);
    if (!parsed.success) return badRequest("상품권 번호를 확인해 주세요.");

    const settings = getShopSettings(shop.id);
    if (!settings.cultureGiftEnabled) {
      return badRequest("문화상품권 충전이 설정되지 않았습니다.");
    }

    return await withLock(`culture-gift:${shop.id}`, async () => {
      await initStore({ force: true });
      const charge = getPointCharge(parsed.data.chargeId, shop.id);
      if (!charge || charge.userId !== session.user.id) {
        return badRequest("충전 요청을 찾을 수 없습니다.");
      }
      if (charge.method !== "culture_gift") return badRequest("문화상품권 충전 요청이 아닙니다.");
      if (charge.status !== "pending") {
        return NextResponse.json({ charge, alreadyDone: true });
      }
      if (charge.expiresAt && Date.now() > new Date(charge.expiresAt).getTime()) {
        return badRequest("충전 요청이 만료됐어요. 새로 신청해 주세요.");
      }
      if (charge.giftPending) return NextResponse.json({ charge, waiting: true });
      const error = await submitGiftPin(charge, parsed.data.pin);
      if (error) return badRequest(error);
      return NextResponse.json({ charge, waiting: true });
    });
  } catch (err) {
    console.error("[culture-gift]", err instanceof Error ? err.message : "error");
    return badRequest("번호를 접수하지 못했어요. 잠시 뒤 다시 시도해 주세요.");
  }
}
