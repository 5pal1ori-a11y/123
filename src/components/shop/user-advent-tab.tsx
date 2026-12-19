"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Gift, Lock, ShoppingBag, Ticket, Wallet } from "lucide-react";
import { shopHeaders } from "@/lib/shop-client";

type Reward = { kind: "points"; amount: number } | { kind: "coupon"; percent: number; code: string; expiresAt: string };
type Preview = { kind: "points"; amount: number } | { kind: "coupon"; percent: number };

type Advent = {
  enabled: boolean;
  season: boolean;
  year: number;
  today: number | null;
  lastDay: number;
  unlockDay: number | null;
  rewards: Preview[];
  opened: Record<string, Reward>;
  loggedIn: boolean;
};

/** 카테고리 → 대림절 달력. 12월에 주문하면 그날부터 매일 그날의 문을 열 수 있어요. */
export function UserAdventTab({
  shopSlug,
  onShop,
  onPointsChange,
}: {
  shopSlug: string;
  onShop: () => void;
  onPointsChange?: (balance: number) => void;
}) {
  const [data, setData] = useState<Advent | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [toast, setToast] = useState<{ ok: boolean; text: string; code?: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/advent", { credentials: "include", headers: shopHeaders(shopSlug, false), cache: "no-store" });
    if (res.ok) setData((await res.json()) as Advent);
  }, [shopSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openDoor(day: number) {
    if (busy) return;
    setBusy(day);
    setToast(null);
    try {
      const res = await fetch("/api/advent", {
        method: "POST",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({ day }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        error?: string;
        reward?: Reward;
        already?: boolean;
        opened?: Record<string, Reward>;
        balance?: number | null;
      };
      if (!res.ok || !d.reward) {
        setToast({ ok: false, text: d.error ?? "문을 열지 못했어요." });
        return;
      }
      setData((a) => (a ? { ...a, opened: d.opened ?? { ...a.opened, [String(day)]: d.reward! } } : a));
      if (d.balance != null) onPointsChange?.(d.balance);
      const r = d.reward;
      setToast(
        r.kind === "points"
          ? { ok: true, text: d.already ? "오늘 문은 이미 열었어요." : `잔액 ${r.amount.toLocaleString()}원이 충전됐어요!` }
          : { ok: true, text: `${r.percent}% 할인 쿠폰을 받았어요! 장바구니에서 쓸 수 있어요.`, code: r.code },
      );
    } finally {
      setBusy(null);
    }
  }

  if (!data) return <div className="adv-page is-loading" />;

  const openedCount = Object.keys(data.opened).length;
  const locked = data.loggedIn && data.season && data.unlockDay === null;
  const today = data.today ?? 0;

  return (
    <div className="adv-page">
      <div className="adv-snow" aria-hidden>
        {Array.from({ length: 40 }).map((_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 53) % 100}%`,
              animationDelay: `${(i % 11) * 0.7}s`,
              animationDuration: `${7 + (i % 6)}s`,
              opacity: 0.35 + (i % 4) * 0.15,
            }}
          />
        ))}
      </div>

      <header className="adv-head">
        <div>
          <p className="adv-kicker">{data.year}년 12월 1일 ~ {data.lastDay}일</p>
          <h2>대림절 달력</h2>
        </div>
        <span className="adv-count">
          <Gift className="size-4" />
          {openedCount} / {data.lastDay} 개봉
        </span>
      </header>

      <p className="adv-info">
        달력은 12월 고객들을 위한 것입니다. 이번 달 어떤 날 주문이든 하시면 그날부터 매일 그날의 문을 열어 드려요. 문을 열면 잔액 충전 또는 할인 쿠폰을 받아요.
      </p>

      {!data.enabled ? (
        <p className="adv-warn">지금은 대림절 달력이 쉬고 있어요.</p>
      ) : !data.loggedIn ? (
        <p className="adv-warn">로그인하면 달력을 열 수 있어요.</p>
      ) : !data.season ? (
        <p className="adv-warn">대림절 달력은 12월 1일부터 {data.lastDay}일까지 열려요.</p>
      ) : locked ? (
        <p className="adv-warn">
          <Lock className="size-4" />
          로그인한 계정에는 12월에 결제된 주문이 없습니다. 오늘 주문하시면 오늘 문부터 바로 열 수 있어요.
        </p>
      ) : null}

      <AnimatePresence>
        {toast ? (
          <motion.div
            className={`adv-toast ${toast.ok ? "" : "is-err"}`}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <span>{toast.text}</span>
            {toast.code ? (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(toast.code!).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  });
                }}
              >
                <code>{toast.code}</code>
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              </button>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="adv-grid">
        {Array.from({ length: data.lastDay }, (_, i) => i + 1).map((day) => {
          const got = data.opened[String(day)];
          const preview = data.rewards[day - 1];
          const isToday = data.season && day === today;
          const past = data.season && day < today;
          const canOpen =
            data.enabled && data.loggedIn && isToday && !got && data.unlockDay !== null && data.unlockDay <= day;
          const state = got ? "open" : isToday ? "today" : past || (data.season && today > data.lastDay) ? "missed" : "future";
          return (
            <motion.button
              key={day}
              type="button"
              className={`adv-door is-${state} ${canOpen ? "can-open" : ""} ${day === data.lastDay ? "is-big" : ""}`}
              disabled={!canOpen || busy !== null}
              onClick={() => void openDoor(day)}
              whileTap={canOpen ? { scale: 0.95 } : undefined}
            >
              {state === "future" ? <span className="adv-cap" aria-hidden /> : null}
              <span className="adv-day">{day}</span>
              {got ? (
                <span className="adv-got">
                  {got.kind === "points" ? <Wallet className="size-4" /> : <Ticket className="size-4" />}
                  {got.kind === "points" ? `+${got.amount.toLocaleString()}원` : `${got.percent}% 쿠폰`}
                  {got.kind === "coupon" ? <code>{got.code}</code> : null}
                </span>
              ) : state === "missed" ? (
                <span className="adv-tag">놓쳤습니다</span>
              ) : state === "today" ? (
                <span className="adv-tag is-today">{busy === day ? "여는 중…" : canOpen ? "오늘날 · 열기" : "오늘날"}</span>
              ) : preview ? (
                <span className="adv-hint">
                  {preview.kind === "coupon" ? `${preview.percent}% 쿠폰` : `${preview.amount.toLocaleString()}원`}
                </span>
              ) : null}
            </motion.button>
          );
        })}
      </div>

      <div className="adv-foot">
        <button type="button" className="adv-shop" onClick={onShop}>
          <ShoppingBag className="size-4" /> 제품 탐색하기
        </button>
      </div>
    </div>
  );
}
