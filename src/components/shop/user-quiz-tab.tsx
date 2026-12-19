"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, HelpCircle, Loader2, MessageCircle, X } from "lucide-react";
import { shopHeaders } from "@/lib/shop-client";
import { EmptyVoxels } from "./brand";

type View = {
  quiz: {
    id: string;
    question: string;
    reward: number;
    dayKey: string;
    maxTries: number;
    answer: string | null;
  } | null;
  me: { tries: number; solved: boolean; left: number } | null;
  stats?: { solvers: number; tries: number };
  loggedIn: boolean;
};

/** 멤버십 → 퀴즈: 관리자가 낸 오늘의 퀴즈를 풀고 포인트 받기 (기회 2번) */
export function UserQuizTab({ shopSlug, onReward }: { shopSlug: string; onReward?: (balance: number | null, reward: number) => void }) {
  const [view, setView] = useState<View | null>(null);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ correct: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/quiz", { credentials: "include", headers: shopHeaders(shopSlug, false), cache: "no-store" });
    if (res.ok) setView((await res.json()) as View);
    else setView({ quiz: null, me: null, loggedIn: false });
  }, [shopSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!answer.trim() || busy) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({ answer: answer.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        correct?: boolean;
        reward?: number;
        left?: number;
        answer?: string | null;
        balance?: number | null;
      };
      if (!res.ok) {
        setResult({ correct: false, text: data.error ?? "답을 내지 못했어요." });
      } else if (data.correct) {
        setResult({ correct: true, text: `정답이에요! ${(data.reward ?? 0).toLocaleString()}P를 받았어요.` });
        onReward?.(data.balance ?? null, data.reward ?? 0);
      } else {
        setResult({
          correct: false,
          text: (data.left ?? 0) > 0 ? `틀렸어요. 남은 기회 ${data.left}번` : `기회를 모두 썼어요. 정답은 '${data.answer}'`,
        });
      }
      setAnswer("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (!view) {
    return (
      <div className="qz-wrap">
        <div className="ux-skel h-[220px] rounded-[22px]" />
      </div>
    );
  }

  if (!view.quiz) {
    return (
      <div className="qz-wrap">
        <section className="qz-empty">
          <EmptyVoxels />
          <b>지금 진행 중인 퀴즈가 없어요</b>
          <p>관리자가 퀴즈를 내면 여기와 디스코드에 올라와요. 맞히면 포인트를 받아요.</p>
        </section>
        <QuizHowTo />
      </div>
    );
  }

  const q = view.quiz;
  const me = view.me;
  const done = Boolean(me && (me.solved || me.left === 0));

  return (
    <div className="qz-wrap">
      <section className="qz-card">
        <header className="qz-head">
          <span className="qz-badge">
            <HelpCircle className="size-3.5" /> 오늘의 퀴즈
          </span>
          <span className="qz-date">{q.dayKey}</span>
        </header>
        <h2 className="qz-question">{q.question}</h2>
        <div className="qz-meta">
          <span>
            맞히면 <b>{q.reward.toLocaleString()}P</b>
          </span>
          <i aria-hidden />
          <span>기회 {q.maxTries}번</span>
          {view.stats ? (
            <>
              <i aria-hidden />
              <span>{view.stats.solvers.toLocaleString()}명 정답</span>
            </>
          ) : null}
        </div>

        {!view.loggedIn ? (
          <p className="qz-note">로그인하면 퀴즈를 풀 수 있어요.</p>
        ) : done ? (
          <div className={`qz-done ${me?.solved ? "is-ok" : "is-bad"}`}>
            {me?.solved ? <Check className="size-5" /> : <X className="size-5" />}
            <div>
              <b>{me?.solved ? "맞혔어요! 포인트를 받았어요" : "기회를 모두 썼어요"}</b>
              <span>정답: {q.answer}</span>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="qz-form">
            <input
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="정답을 입력하세요"
              maxLength={200}
              className="qz-input"
              autoComplete="off"
            />
            <button type="submit" className="ux-btn is-primary qz-submit" disabled={busy || !answer.trim()}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              정답 제출
            </button>
            <span className="qz-left">
              {Array.from({ length: q.maxTries }).map((_, i) => (
                <i key={i} className={i < (me?.left ?? q.maxTries) ? "is-on" : ""} />
              ))}
              남은 기회 {me?.left ?? q.maxTries}번
            </span>
          </form>
        )}

        <AnimatePresence>
          {result ? (
            <motion.p
              key={result.text}
              className={`ux-feedback ${result.correct ? "is-ok" : "is-err"} qz-result`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              {result.text}
            </motion.p>
          ) : null}
        </AnimatePresence>
      </section>
      <QuizHowTo />
    </div>
  );
}

function QuizHowTo() {
  return (
    <section className="qz-how">
      <MessageCircle className="size-4" />
      <p>
        디스코드에서도 풀 수 있어요. <code>/퀴즈</code> 로 문제를 보고 <code>/퀴즈 정답:답</code> 으로 답하면 돼요. 웹과 디스코드는
        기회 2번을 함께 써요 (디스코드 계정이 연결돼 있어야 해요).
      </p>
    </section>
  );
}
