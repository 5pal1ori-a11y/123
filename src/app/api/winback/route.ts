import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, badRequest, isShop, isShopAdmin, requireShop, unauthorized } from "@/lib/api";
import { hasInternalSecret } from "@/lib/internal-secret";
import { initStore } from "@/lib/store";
import { getWinbackConfig, getWinbackStats, runWinbackAll, setWinbackConfig, winbackCandidates } from "@/lib/winback";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** 관리자 — 설정 · 보낸 수 · 지금 쿠폰 대상 수 */
export async function GET(request: Request) {
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  const config = await getWinbackConfig(shop.id);
  return NextResponse.json({
    config,
    stats: await getWinbackStats(shop.id),
    candidates: winbackCandidates(shop.id, config.winback.days).length,
  });
}

const schema = z.object({
  winback: z
    .object({
      enabled: z.boolean().optional(),
      days: z.number().int().min(7).max(365).optional(),
      percent: z.number().int().min(1).max(50).optional(),
      validDays: z.number().int().min(1).max(60).optional(),
      cooldownDays: z.number().int().min(14).max(365).optional(),
    })
    .optional(),
  cart: z.object({ enabled: z.boolean().optional(), hours: z.number().int().min(1).max(168).optional() }).optional(),
});

export async function PUT(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("설정 값이 올바르지 않아요.");
  const config = await setWinbackConfig(shop.id, parsed.data);
  return NextResponse.json({ config, candidates: winbackCandidates(shop.id, config.winback.days).length });
}

/** 워커 cron — 켜 둔 상점마다 한 시간에 한 번 보내요 */
export async function POST(request: Request) {
  if (!(await hasInternalSecret(request))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  await initStore();
  return NextResponse.json(await runWinbackAll());
}
