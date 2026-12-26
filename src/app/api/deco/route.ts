import { NextResponse } from "next/server";
import { z } from "zod";
import { evaluateShopVisitorAccess } from "@/lib/access-guard";
import { assertSameOrigin, badRequest, isShop, requireShop, serverError, unauthorized } from "@/lib/api";
import { buyDeco, DECO_CATEGORIES, decoOnSale, matchDeco, randomDecoSamples, searchDeco, type DecoCategory } from "@/lib/deco-shop";
import { DISCORD_LINK_REQUIRED, isMfaShopSlug } from "@/lib/discord/does-env";
import { getUserSession } from "@/lib/session-server";
import { getShopSettings, initStore, persistAsync } from "@/lib/store";

export const dynamic = "force-dynamic";

/** 선택 장식 검색 */
export async function GET(request: Request) {
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!decoOnSale(shop.id)) return NextResponse.json({ closed: true, items: [], total: 0 });
  const sp = new URL(request.url).searchParams;
  const cat = sp.get("category") as DecoCategory | null;
  const offset = Math.min(10_000, Math.max(0, Math.floor(Number(sp.get("offset")) || 0)));
  try {
    // 프로필 사진 색과 어울리는 장식
    const match = /^[0-9a-f]{6}(,[0-9a-f]{6}){0,2}$/.exec(sp.get("match") ?? "")?.[0];
    if (match) {
      const page = Math.min(4, Math.max(0, Math.floor(Number(sp.get("page")) || 0)));
      return NextResponse.json({ items: await matchDeco(shop.id, match.split(","), page) });
    }
    // 랜덤 장식에서 나올 수 있는 장식 미리보기
    if (sp.get("pool") === "random") {
      return NextResponse.json({ items: await randomDecoSamples(cat && DECO_CATEGORIES.includes(cat) ? cat : "deco") });
    }
    return NextResponse.json(
      await searchDeco(shop.id, {
        q: (sp.get("q") ?? "").trim().slice(0, 60),
        category: cat && DECO_CATEGORIES.includes(cat) ? cat : null,
        offset,
      }),
    );
  } catch (err) {
    return serverError(err);
  }
}

const schema = z.object({
  sku: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  price: z.number().int().positive(),
  agreeTerms: z.literal(true),
});

/** 고른 장식 구매 (포인트) */
export async function POST(request: Request) {
  await initStore();
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  const session = await getUserSession(shop.slug, request);
  if (!session) return unauthorized();
  if (isMfaShopSlug(shop.slug) && !session.user.discordId) {
    return NextResponse.json({ error: DISCORD_LINK_REQUIRED, code: "discord_link_required" }, { status: 403 });
  }
  const access = await evaluateShopVisitorAccess(request, getShopSettings(shop.id));
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: 403 });

  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return badRequest("장식을 고르고 약관에 동의해 주세요.");
    const result = await buyDeco(shop.id, session.user.id, parsed.data.sku, parsed.data.price);
    await persistAsync();
    if (!result.ok) return NextResponse.json(result, { status: 409 });
    return NextResponse.json({ order: result.order });
  } catch (err) {
    return serverError(err);
  }
}
