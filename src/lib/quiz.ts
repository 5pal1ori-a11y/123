/**
 * 오늘의 퀴즈 — 관리자가 문제를 내면 회원이 웹(멤버십 → 퀴즈)이나 디스코드(/퀴즈)로 답해요.
 * 한 문제에 기회는 2번, 맞히면 보상 포인트(기본 50P)를 한 번 받아요.
 * 웹과 디스코드는 같은 회원 계정으로 기회를 함께 써요.
 */
import { addUserPoints, kstDayKey, persistAsync } from "@/lib/store";
import { kvGetJson, kvPutJson, withLock } from "@/lib/world/kv";

export const QUIZ_MAX_TRIES = 2;
export const QUIZ_DEFAULT_REWARD = 50;

export type Quiz = {
  id: string;
  question: string;
  /** 정답으로 인정할 답들 (띄어쓰기 · 대소문자 무시) */
  answers: string[];
  reward: number;
  dayKey: string;
  createdAt: string;
  endedAt?: string | null;
  /** 디스코드에 올린 안내 메시지 */
  channelId?: string | null;
  messageId?: string | null;
};

type Attempt = { tries: number; solved: boolean; at: string };
type Stats = { solvers: number; tries: number };

const curKey = (shopId: string) => `quiz:cur:${shopId}`;
const tryKey = (shopId: string, quizId: string, userId: string) => `quiz:try:${shopId}:${quizId}:${userId}`;
const statKey = (shopId: string, quizId: string) => `quiz:stat:${shopId}:${quizId}`;
const TTL = 30 * 86_400;

export function normalizeAnswer(s: string) {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\s.,!?~'"`·\-_/()[\]{}]+/g, "");
}

export function parseAnswers(raw: string) {
  return [...new Set(raw.split(/[,\n|]/).map((a) => a.trim()).filter(Boolean))].slice(0, 10);
}

export async function getQuiz(shopId: string) {
  const q = await kvGetJson<Quiz>(curKey(shopId));
  return q && !q.endedAt ? q : null;
}

export async function getQuizStats(shopId: string, quizId: string) {
  return (await kvGetJson<Stats>(statKey(shopId, quizId))) ?? { solvers: 0, tries: 0 };
}

export async function createQuiz(shopId: string, input: { question: string; answers: string[]; reward?: number }) {
  const quiz: Quiz = {
    id: crypto.randomUUID().slice(0, 12),
    question: input.question.trim().slice(0, 500),
    answers: input.answers.map((a) => a.slice(0, 100)),
    reward: Math.max(0, Math.min(100_000, Math.floor(input.reward ?? QUIZ_DEFAULT_REWARD))),
    dayKey: kstDayKey(),
    createdAt: new Date().toISOString(),
    endedAt: null,
  };
  if (!quiz.question || !quiz.answers.length) throw new Error("문제와 정답을 넣어 주세요.");
  await kvPutJson(curKey(shopId), quiz, TTL);
  return quiz;
}

export async function saveQuizMessage(shopId: string, quizId: string, channelId: string, messageId: string | null) {
  const q = await kvGetJson<Quiz>(curKey(shopId));
  if (!q || q.id !== quizId) return;
  q.channelId = channelId;
  q.messageId = messageId;
  await kvPutJson(curKey(shopId), q, TTL);
}

export async function endQuiz(shopId: string) {
  const q = await kvGetJson<Quiz>(curKey(shopId));
  if (!q || q.endedAt) return null;
  q.endedAt = new Date().toISOString();
  await kvPutJson(curKey(shopId), q, TTL);
  return q;
}

/** 회원 시점의 퀴즈 상태 (정답은 맞혔거나 기회를 다 쓴 뒤에만) */
export async function quizView(shopId: string, userId: string | null, admin = false) {
  const quiz = await getQuiz(shopId);
  if (!quiz) return { quiz: null };
  const [attempt, stats] = await Promise.all([
    userId ? kvGetJson<Attempt>(tryKey(shopId, quiz.id, userId)) : Promise.resolve(null),
    getQuizStats(shopId, quiz.id),
  ]);
  const tries = attempt?.tries ?? 0;
  const solved = attempt?.solved ?? false;
  const done = solved || tries >= QUIZ_MAX_TRIES;
  return {
    quiz: {
      id: quiz.id,
      question: quiz.question,
      reward: quiz.reward,
      dayKey: quiz.dayKey,
      createdAt: quiz.createdAt,
      maxTries: QUIZ_MAX_TRIES,
      answer: done || admin ? quiz.answers[0] : null,
      answers: admin ? quiz.answers : undefined,
    },
    me: userId ? { tries, solved, left: Math.max(0, QUIZ_MAX_TRIES - tries) } : null,
    stats,
  };
}

export type QuizAnswerResult =
  | { ok: true; correct: boolean; reward: number; left: number; solved: boolean; answer: string | null; balance: number | null }
  | { ok: false; error: string };

export async function answerQuiz(shopId: string, userId: string, text: string): Promise<QuizAnswerResult> {
  const quiz = await getQuiz(shopId);
  if (!quiz) return { ok: false, error: "지금 진행 중인 퀴즈가 없어요." };
  const guess = normalizeAnswer(text);
  if (!guess) return { ok: false, error: "답을 입력해 주세요." };
  const key = tryKey(shopId, quiz.id, userId);
  return withLock(key, async () => {
    const a = (await kvGetJson<Attempt>(key)) ?? { tries: 0, solved: false, at: "" };
    if (a.solved) return { ok: false as const, error: "이미 맞힌 퀴즈예요. 다음 퀴즈를 기다려 주세요." };
    if (a.tries >= QUIZ_MAX_TRIES) return { ok: false as const, error: `기회 ${QUIZ_MAX_TRIES}번을 모두 썼어요. 다음 퀴즈를 기다려 주세요.` };
    const correct = quiz.answers.some((x) => normalizeAnswer(x) === guess);
    a.tries += 1;
    a.solved = correct;
    a.at = new Date().toISOString();
    // 기록을 먼저 남겨서 두 번 받지 않게 해요
    await kvPutJson(key, a, TTL);
    await withLock(statKey(shopId, quiz.id), async () => {
      const st = await getQuizStats(shopId, quiz.id);
      st.tries += 1;
      if (correct) st.solvers += 1;
      await kvPutJson(statKey(shopId, quiz.id), st, TTL);
    });
    let balance: number | null = null;
    if (correct && quiz.reward > 0) {
      const user = addUserPoints(shopId, userId, quiz.reward, `퀴즈 정답 (${quiz.dayKey})`);
      balance = user?.points ?? null;
      await persistAsync();
    }
    const left = Math.max(0, QUIZ_MAX_TRIES - a.tries);
    return {
      ok: true as const,
      correct,
      reward: correct ? quiz.reward : 0,
      left,
      solved: correct,
      answer: correct || left === 0 ? quiz.answers[0]! : null,
      balance,
    };
  });
}
