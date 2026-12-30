import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, badRequest, isShop, isShopAdmin, requireShop, serverError, unauthorized } from "@/lib/api";
import { hasInternalSecret } from "@/lib/internal-secret";
import { getShopBySlug, initStore, MFA_SHOP_SLUG } from "@/lib/store";
import { forgetLearned, learnAll, learnStatus, learnStep, teachLearned } from "@/lib/ticket-learn";

export const dynamic = "force-dynamic";

/** 관리자: 문의 AI가 지난 상담에서 배운 답 보기 */
export async function GET(request: Request) {
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  return NextResponse.json(await learnStatus(shop.id), { headers: { "cache-control": "no-store" } });
}

const schema = z.object({ op: z.enum(["learn", "forget", "teach"]), id: z.string().max(20).optional(), q: z.string().max(400).optional(), a: z.string().max(1200).optional() });

/** 워커 cron(5분) 또는 관리자: 새로 끝난 상담 배우기 / 틀린 답 지우기 */
export async function POST(request: Request) {
  try {
    if (await hasInternalSecret(request)) {
      await initStore();
      const shop = getShopBySlug(MFA_SHOP_SLUG);
      return NextResponse.json(shop ? await learnAll(shop.id) : { skipped: true });
    }
    const csrf = assertSameOrigin(request);
    if (csrf) return csrf;
    await initStore();
    const shop = requireShop(request);
    if (!isShop(shop)) return shop;
    if (!isShopAdmin(request, shop)) return unauthorized();
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return badRequest("올바르지 않은 요청이에요.");
    if (parsed.data.op === "forget") {
      if (!parsed.data.id) return badRequest("지울 답을 골라 주세요.");
      await forgetLearned(shop.id, parsed.data.id);
      return NextResponse.json(await learnStatus(shop.id));
    }
    if (parsed.data.op === "teach") {
      const taught = await teachLearned(shop.id, parsed.data.q ?? "", parsed.data.a ?? "");
      if (!taught.ok) return badRequest(taught.error);
      return NextResponse.json({ ...(await learnStatus(shop.id)), replaced: taught.replaced });
    }
    const step = await learnStep(shop.id);
    return NextResponse.json({ ...(await learnStatus(shop.id)), left: step.left });
  } catch (err) {
    return serverError(err);
  }
}
