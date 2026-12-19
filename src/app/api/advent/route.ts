import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, badRequest, isShop, isShopAdmin, requireShop, unauthorized } from "@/lib/api";
import { adventState, openAdventDoor, setAdventConfig } from "@/lib/advent";
import { getUserSession } from "@/lib/session-server";
import { getUserById, initStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  const session = await getUserSession(shop.slug, request);
  const state = await adventState(shop.id, session?.user.id ?? null);
  return NextResponse.json(
    { ...state, loggedIn: Boolean(session), balance: session?.user.points ?? null },
    { headers: { "cache-control": "no-store" } },
  );
}

const openSchema = z.object({ day: z.number().int().min(1).max(31) });

export async function POST(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  const session = await getUserSession(shop.slug, request);
  if (!session) return unauthorized();
  const parsed = openSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("날짜가 올바르지 않아요.");
  const result = await openAdventDoor(shop.id, session.user.id, parsed.data.day);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ...result, balance: getUserById(session.user.id)?.points ?? session.user.points });
}

const cfgSchema = z.object({
  enabled: z.boolean().optional(),
  points: z.number().int().min(0).max(100_000).optional(),
  bonusPoints: z.number().int().min(0).max(100_000).optional(),
  couponDays: z.array(z.number().int().min(1).max(24)).max(24).optional(),
  couponPercent: z.number().int().min(1).max(50).optional(),
  couponValidDays: z.number().int().min(1).max(60).optional(),
});

/** 관리자 — 켜기/끄기 · 하루 보상 포인트 */
export async function PUT(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  const parsed = cfgSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("설정 값이 올바르지 않아요.");
  return NextResponse.json({ config: await setAdventConfig(shop.id, parsed.data) });
}

