import { NextResponse } from "next/server";
import { isShop, requireShop, serverError, unauthorized } from "@/lib/api";
import { getUserSession } from "@/lib/session-server";
import { initStore, listGiftRecipients } from "@/lib/store";

export const dynamic = "force-dynamic";

/** GET /api/gift/recipients?q= → 선물 받을 수 있는 회원 (디스코드 연결한 사람만, 이름과 사진만) */
export async function GET(request: Request) {
  try {
    await initStore();
    const shop = requireShop(request);
    if (!isShop(shop)) return shop;
    const session = await getUserSession(shop.slug, request);
    if (!session) return unauthorized();
    const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 40);
    return NextResponse.json({ users: listGiftRecipients(shop.id, session.user.id, q) }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return serverError(err);
  }
}
