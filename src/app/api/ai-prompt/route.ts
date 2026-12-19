import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, badRequest, isShop, isShopAdmin, requireShop, unauthorized } from "@/lib/api";
import { getAiPrompts, setAiPrompts } from "@/lib/ai-prompts";
import { INQUIRY_PROMPT_DEFAULT } from "@/lib/shop-inquiry-ai";
import { DOSYA_PROMPT_DEFAULT, DOSYA_PROMPT_MILD } from "@/lib/discord/dosya";
import { initStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** 관리자 — AI 지시문 보기 (기본값 포함) */
export async function GET(request: Request) {
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  const cur = await getAiPrompts(shop.id);
  return NextResponse.json(
    { ...cur, defaults: { inquiry: INQUIRY_PROMPT_DEFAULT, dosya: DOSYA_PROMPT_DEFAULT }, presets: { dosyaMild: DOSYA_PROMPT_MILD } },
    { headers: { "cache-control": "no-store" } },
  );
}

const schema = z.object({
  inquiry: z.string().max(8000).nullable().optional(),
  dosya: z.string().max(8000).nullable().optional(),
});

/** 관리자 — AI 지시문 저장 (null 이면 기본으로 되돌리기) */
export async function PUT(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("내용이 너무 길거나 올바르지 않아요.");
  const next = await setAiPrompts(shop.id, parsed.data);
  return NextResponse.json(next);
}
