import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, badRequest, isShop, isShopAdmin, requireShop, unauthorized } from "@/lib/api";
import { getSeasonConfig, seasonCheckin, seasonState, setSeasonConfig } from "@/lib/season-checkin";
import { getUserSession } from "@/lib/session-server";
import { getUserById, initStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** 새해 · 설날 출석 달력 상태 (?admin=1 이면 설정만) */
export async function GET(request: Request) {
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (new URL(request.url).searchParams.get("admin") === "1") {
    if (!isShopAdmin(request, shop)) return unauthorized();
    return NextResponse.json({ config: await getSeasonConfig(shop.id) });
  }
  const session = await getUserSession(shop.slug, request);
  const { season } = await seasonState(shop.id, session?.user.id ?? null);
  return NextResponse.json({ season, loggedIn: Boolean(session) }, { headers: { "cache-control": "no-store" } });
}

const postSchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

export async function POST(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  const session = await getUserSession(shop.slug, request);
  if (!session) return unauthorized();
  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("날짜가 올바르지 않아요.");
  const result = await seasonCheckin(shop.id, session.user.id, parsed.data.date);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ...result, balance: getUserById(session.user.id)?.points ?? session.user.points });
}

const part = z.object({
  enabled: z.boolean().optional(),
  points: z.number().int().min(0).max(100_000).optional(),
  bonusPoints: z.number().int().min(0).max(100_000).optional(),
});
const putSchema = z.object({ newyear: part.optional(), seollal: part.optional() });

/** 관리자 — 새해 · 설날 보상 설정 */
export async function PUT(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  const parsed = putSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("설정 값이 올바르지 않아요.");
  const cur = await getSeasonConfig(shop.id);
  return NextResponse.json({
    config: await setSeasonConfig(shop.id, {
      newyear: { ...cur.newyear, ...(parsed.data.newyear ?? {}) },
      seollal: { ...cur.seollal, ...(parsed.data.seollal ?? {}) },
    }),
  });
}
