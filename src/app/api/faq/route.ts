import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, badRequest, isShop, isShopAdmin, requireShop, unauthorized } from "@/lib/api";
import { FAQ_DEFAULT_TEXT, getFaqText, parseFaq, setFaqText } from "@/lib/faq";
import { initStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** 튜토리얼 문서 — 누구나 읽기, ?admin=1 이면 편집용 원문도 */
export async function GET(request: Request) {
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  const text = await getFaqText(shop.id);
  const admin = new URL(request.url).searchParams.get("admin") === "1" && isShopAdmin(request, shop);
  return NextResponse.json(
    { topics: parseFaq(text), ...(admin ? { text, isDefault: text === FAQ_DEFAULT_TEXT } : {}) },
    { headers: { "cache-control": "no-store" } },
  );
}

const putSchema = z.object({ text: z.string().max(40_000).nullable() });

/** 관리자 — 문서 저장 (null 이면 기본 문서로 되돌리기) */
export async function PUT(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  const parsed = putSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("내용이 올바르지 않아요.");
  if (parsed.data.text !== null && parseFaq(parsed.data.text).length === 0) {
    return badRequest("주제(# 제목)와 Q: / A: 줄이 하나 이상 있어야 해요.");
  }
  const text = await setFaqText(shop.id, parsed.data.text);
  return NextResponse.json({ text, topics: parseFaq(text) });
}
