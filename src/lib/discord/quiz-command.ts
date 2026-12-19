/**
 * 오늘의 퀴즈 — 디스코드
 * - /퀴즈출제 문제 정답 [보상] [채널] (관리자): 퀴즈를 내고 채널에 안내를 올려요
 * - /퀴즈 [정답]: 정답을 비우면 오늘 문제와 남은 기회를 보여주고, 넣으면 채점해요 (나만 보여요)
 * 웹(멤버십 → 퀴즈)과 같은 퀴즈 · 같은 기회(2번)를 써요. 디스코드 계정이 상점 회원과 연결돼 있어야 해요.
 */
import { container, errorPanel, MessageFlags, separator, textDisplay, v2Ephemeral, type DiscordInteraction } from "@/lib/discord/components";
import { isDiscordAdmin } from "@/lib/discord/handlers";
import { postChannelMessage } from "@/lib/discord/rest";
import { shopUrl } from "@/lib/domain";
import { answerQuiz, createQuiz, parseAnswers, QUIZ_MAX_TRIES, quizView, saveQuizMessage, type Quiz } from "@/lib/quiz";
import { getShopSettings, getUserByDiscordId } from "@/lib/store";
import type { Shop } from "@/lib/types";
import { kvGetJson, kvPutJson } from "@/lib/world/kv";

const ACCENT = 0x7257e8;
const channelKey = (shopId: string) => `quiz:channel:${shopId}`;

function strOpt(i: DiscordInteraction, name: string) {
  const v = i.data?.options?.find((o) => o.name === name)?.value;
  return typeof v === "string" ? v.trim() : "";
}
function intOpt(i: DiscordInteraction, name: string) {
  const v = i.data?.options?.find((o) => o.name === name)?.value;
  return typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : null;
}

function announcement(shop: Shop, quiz: Quiz) {
  return {
    flags: MessageFlags.IS_COMPONENTS_V2,
    components: [
      container(
        [
          textDisplay(`-# ${shop.name} · 오늘의 퀴즈 · ${quiz.dayKey}`),
          textDisplay(`## ❓ ${quiz.question}`),
          separator(true, 1),
          textDisplay(
            `맞히면 **${quiz.reward.toLocaleString("ko-KR")}P** · 기회는 **${QUIZ_MAX_TRIES}번**\n` +
              "`/퀴즈 정답:답` 으로 답하거나 웹사이트 **멤버십 → 퀴즈** 에서 풀 수 있어요.",
          ),
          textDisplay(`-# [웹에서 풀기](${shopUrl(shop.slug, "/dashboard?tab=quiz")})`),
        ],
        ACCENT,
      ),
    ],
    allowed_mentions: { parse: [] },
  };
}

/** 퀴즈 안내를 디스코드 채널에 올려요. 채널은 마지막으로 /퀴즈출제 한 채널 */
export async function announceQuiz(shop: Shop, quiz: Quiz, channelId?: string | null) {
  const ch = channelId || (await kvGetJson<string>(channelKey(shop.id)));
  if (!ch) return null;
  const res = await postChannelMessage(ch, announcement(shop, quiz), shop.id);
  const id = res.ok ? ((res.json as { id?: string } | null)?.id ?? null) : null;
  if (res.ok) await saveQuizMessage(shop.id, quiz.id, ch, id);
  return res.ok ? ch : null;
}

export async function handleQuizCreate(shop: Shop, interaction: DiscordInteraction, actor: { id: string; roles: string[] }) {
  if (!isDiscordAdmin(getShopSettings(shop.id), actor.roles, interaction.member?.permissions)) {
    return errorPanel("퀴즈는 관리자만 낼 수 있어요.", "권한 없음");
  }
  const question = strOpt(interaction, "문제");
  const answers = parseAnswers(strOpt(interaction, "정답"));
  if (!question || !answers.length) return errorPanel("문제와 정답을 넣어 주세요. 정답이 여러 개면 쉼표(,)로 나눠요.");
  const channelId = strOpt(interaction, "채널") || interaction.channel_id || "";
  const quiz = await createQuiz(shop.id, { question, answers, reward: intOpt(interaction, "보상") ?? undefined });
  if (channelId) await kvPutJson(channelKey(shop.id), channelId);
  const posted = channelId ? await announceQuiz(shop, quiz, channelId).catch(() => null) : null;
  return v2Ephemeral([
    container(
      [
        textDisplay("## 퀴즈를 냈어요"),
        textDisplay(`**문제** ${quiz.question}\n**정답** ${quiz.answers.join(", ")}\n**보상** ${quiz.reward.toLocaleString("ko-KR")}P · 기회 ${QUIZ_MAX_TRIES}번`),
        textDisplay(posted ? `-# <#${posted}> 에 안내를 올렸어요` : "-# 채널에 안내를 올리지 못했어요. 봇이 그 채널에 글을 쓸 수 있는지 확인해 주세요."),
      ],
      ACCENT,
    ),
  ]);
}

export async function handleQuizAnswer(shop: Shop, interaction: DiscordInteraction, actor: { id: string }) {
  const user = getUserByDiscordId(shop.id, actor.id);
  const text = strOpt(interaction, "정답");
  if (!user) {
    return errorPanel(
      `웹사이트 회원과 디스코드가 연결돼 있어야 해요. ${shopUrl(shop.slug, "/dashboard?tab=account")} 에서 디스코드로 로그인해 주세요.`,
      "계정 연결 필요",
    );
  }
  if (!text) {
    const view = await quizView(shop.id, user.id);
    if (!view.quiz) return errorPanel("지금 진행 중인 퀴즈가 없어요. 다음 퀴즈를 기다려 주세요.", "퀴즈 없음");
    const me = view.me!;
    return v2Ephemeral([
      container(
        [
          textDisplay(`-# 오늘의 퀴즈 · ${view.quiz.dayKey}`),
          textDisplay(`## ❓ ${view.quiz.question}`),
          textDisplay(
            me.solved
              ? `✅ 맞혔어요! 정답 **${view.quiz.answer}**`
              : me.left > 0
                ? `맞히면 **${view.quiz.reward.toLocaleString("ko-KR")}P** · 남은 기회 **${me.left}번**\n\`/퀴즈 정답:답\` 으로 답해 주세요.`
                : `기회를 모두 썼어요. 정답은 **${view.quiz.answer}**`,
          ),
        ],
        ACCENT,
      ),
    ]);
  }
  const r = await answerQuiz(shop.id, user.id, text);
  if (!r.ok) return errorPanel(r.error, "퀴즈");
  return v2Ephemeral([
    container(
      [
        textDisplay(r.correct ? "## ✅ 정답이에요!" : "## ❌ 틀렸어요"),
        textDisplay(
          r.correct
            ? `**${r.reward.toLocaleString("ko-KR")}P** 를 받았어요.${r.balance != null ? ` 보유 ${r.balance.toLocaleString("ko-KR")}P` : ""}`
            : r.left > 0
              ? `남은 기회 **${r.left}번**`
              : `기회를 모두 썼어요. 정답은 **${r.answer}**`,
        ),
      ],
      r.correct ? 0x20b989 : 0xe5484d,
    ),
  ]);
}
