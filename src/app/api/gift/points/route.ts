import { NextResponse } from "next/server";
import { z } from "zod";
import { evaluateShopVisitorAccess } from "@/lib/access-guard";
import { badRequest, isShop, requireShop, serverError, unauthorized } from "@/lib/api";
import { DISCORD_LINK_REQUIRED, isMfaShopSlug } from "@/lib/discord/does-env";
import { giftHistory, sendPointGiftDm } from "@/lib/gift";
import { getUserSession } from "@/lib/session-server";
import { getShopSettings, initStore, persistAsync, sendPointGift } from "@/lib/store";

export const dynamic = "force-dynamic";

const schema = z.object({
  toUserId: z.string().min(1).max(80),
  amount: z.number().int(),
  message: z.string().max(300).optional(),
});

/** 주고받은 선물 기록 */
export async function GET(request: Request) {
  try {
    await initStore();
    const shop = requireShop(request);
    if (!isShop(shop)) return shop;
    const session = await getUserSession(shop.slug, request);
    if (!session) return unauthorized();
    return NextResponse.json({ gifts: giftHistory(shop.id, session.user.id) }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return serverError(err);
  }
}

/** 포인트 선물 보내기 */
export async function POST(request: Request) {
  try {
    await initStore();
    const shop = requireShop(request);
    if (!isShop(shop)) return shop;
    const session = await getUserSession(shop.slug, request);
    if (!session) return unauthorized();
    if (isMfaShopSlug(shop.slug) && !session.user.discordId) {
      return NextResponse.json({ error: DISCORD_LINK_REQUIRED, code: "discord_link_required" }, { status: 403 });
    }
    const access = await evaluateShopVisitorAccess(request, getShopSettings(shop.id));
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: 403 });
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return badRequest("받는 사람과 금액을 확인해 주세요.");
    const result = sendPointGift(shop.id, session.user.id, parsed.data);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 409 });
    await persistAsync();
    const dmSent = await sendPointGiftDm(shop, result.gift);
    return NextResponse.json({ ok: true, balance: result.balance, toName: result.gift.toName, dmSent });
  } catch (err) {
    return serverError(err);
  }
}
