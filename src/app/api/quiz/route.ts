import { NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, badRequest, isShop, isShopAdmin, requireShop, unauthorized } from "@/lib/api";
import { answerQuiz, createQuiz, endQuiz, parseAnswers, quizView } from "@/lib/quiz";
import { getUserSession } from "@/lib/session-server";
import { initStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** 오늘의 퀴즈 (관리자에겐 정답 포함) */
export async function GET(request: Request) {
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  const admin = new URL(request.url).searchParams.get("admin") === "1" && isShopAdmin(request, shop);
  const session = await getUserSession(shop.slug, request);
  const view = await quizView(shop.id, session?.user.id ?? null, admin);
  return NextResponse.json({ ...view, loggedIn: Boolean(session) }, { headers: { "cache-control": "no-store" } });
}

const answerSchema = z.object({ answer: z.string().min(1).max(200) });

/** 회원 — 답 내기 (기회 2번) */
export async function POST(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  const session = await getUserSession(shop.slug, request);
  if (!session) return unauthorized();
  const parsed = answerSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("답을 입력해 주세요.");
  const result = await answerQuiz(shop.id, session.user.id, parsed.data.answer);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json(result);
}

const createSchema = z.object({
  question: z.string().min(1).max(500),
  answers: z.string().min(1).max(1000),
  reward: z.number().int().min(0).max(100_000).optional(),
  /** 디스코드 채널에도 올리기 */
  announce: z.boolean().optional(),
});

/** 관리자 — 새 퀴즈 내기 (지금 퀴즈는 바뀌어요) */
export async function PUT(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("문제와 정답을 확인해 주세요.");
  const answers = parseAnswers(parsed.data.answers);
  if (!answers.length) return badRequest("정답을 하나 이상 넣어 주세요.");
  try {
    const quiz = await createQuiz(shop.id, { question: parsed.data.question, answers, reward: parsed.data.reward });
    let announced: string | null = null;
    if (parsed.data.announce) {
      const { announceQuiz } = await import("@/lib/discord/quiz-command");
      announced = await announceQuiz(shop, quiz).catch(() => null);
    }
    return NextResponse.json({ quiz, announced });
  } catch (e) {
    return badRequest(e instanceof Error ? e.message : "퀴즈를 만들지 못했어요.");
  }
}

/** 관리자 — 지금 퀴즈 끝내기 */
export async function DELETE(request: Request) {
  const csrf = assertSameOrigin(request);
  if (csrf) return csrf;
  await initStore();
  const shop = requireShop(request);
  if (!isShop(shop)) return shop;
  if (!isShopAdmin(request, shop)) return unauthorized();
  return NextResponse.json({ ended: Boolean(await endQuiz(shop.id)) });
}
