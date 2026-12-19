"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Noto_Serif_KR } from "next/font/google";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Lock } from "lucide-react";
import { shopHeaders } from "@/lib/shop-client";
import { shopPath, useShopBase } from "@/lib/shop-nav";

const serif = Noto_Serif_KR({ weight: ["500", "700"], display: "swap", preload: false, variable: "--font-serif-kr" });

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
  couponValidDays?: number;
};

const TONES = ["is-pine", "is-wine", "is-night"] as const;

function rewardText(r: Preview | Reward) {
  return r.kind === "points" ? `${r.amount.toLocaleString("ko-KR")}원 충전` : `${r.percent}% 할인 쿠폰`;
}

/**
 * 대림절 달력 — 첫 화면(landing)과 메뉴 탭(tab)이 같은 달력을 써요.
 * 12월에 결제된 주문이 있으면 그 주문 날부터 매일 그날의 문 하나를 열 수 있어요.
 */
export function AdventCalendar({
  shopSlug,
  variant,
  onPointsChange,
}: {
  shopSlug: string;
  variant: "landing" | "tab";
  onPointsChange?: (balance: number) => void;
}) {
  const base = useShopBase();
  const [data, setData] = useState<Advent | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string; code?: string } | null>(null);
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
    setNotice(null);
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
        setNotice({ ok: false, text: d.error ?? "문을 열지 못했어요. 잠시 뒤에 다시 시도해 주세요." });
        return;
      }
      const reward = d.reward;
      setData((a) => (a ? { ...a, opened: d.opened ?? { ...a.opened, [String(day)]: reward } } : a));
      if (d.balance != null) onPointsChange?.(d.balance);
      setNotice(
        reward.kind === "points"
          ? { ok: true, text: d.already ? "오늘의 문은 이미 열었어요." : `잔액에 ${reward.amount.toLocaleString("ko-KR")}원이 충전되었어요.` }
          : {
              ok: true,
              text: `${reward.percent}% 할인 쿠폰이 나왔어요. 장바구니에서 쿠폰 코드를 입력하면 쓸 수 있어요.`,
              code: reward.code,
            },
      );
    } finally {
      setBusy(null);
    }
  }

  const today = data?.today ?? 0;
  const openedCount = data ? Object.keys(data.opened).length : 0;
  const lastDay = data?.lastDay ?? 24;
  const loginHref = shopPath(base, "/dashboard?tab=advent");
  const shopHref = shopPath(base, "/dashboard?tab=products");

  let status: { tone: "warn" | "info" | "ok"; text: string; action?: { href: string; label: string } } | null = null;
  if (data) {
    if (!data.enabled) status = { tone: "info", text: "지금은 대림절 달력을 잠시 쉬고 있어요." };
    else if (!data.season) status = { tone: "info", text: `대림절 달력은 12월 1일부터 ${lastDay}일까지 열려요.` };
    else if (today > lastDay) status = { tone: "info", text: "올해 대림절 달력은 끝났어요. 함께해 주셔서 감사합니다." };
    else if (!data.loggedIn) status = { tone: "info", text: "로그인하시면 내 달력을 열 수 있어요.", action: { href: loginHref, label: "로그인하기" } };
    else if (data.unlockDay === null)
      status = {
        tone: "warn",
        text: "로그인한 계정에는 12월에 결제된 주문이 없어요. 오늘 주문하시면 오늘의 문부터 바로 열 수 있어요.",
        action: { href: shopHref, label: "제품 둘러보기" },
      };
    else status = { tone: "ok", text: `12월 ${data.unlockDay}일 주문이 확인되었어요. 매일 그날의 문을 열어 주세요.` };
  }

  return (
    <div className={`avx avx-${variant} ${serif.variable}`}>
      <div className="avx-snow" aria-hidden>
        {Array.from({ length: 36 }).map((_, i) => (
          <i
            key={i}
            style={{
              left: `${(i * 47 + 7) % 100}%`,
              animationDelay: `${-(i % 12) * 1.3}s`,
              animationDuration: `${14 + (i % 7) * 2}s`,
              width: `${2 + (i % 3)}px`,
              height: `${2 + (i % 3)}px`,
              opacity: 0.25 + (i % 4) * 0.12,
            }}
          />
        ))}
      </div>

      <section className="avx-hero">
        <p className="avx-eyebrow">
          <span />
          {data?.year ?? new Date().getFullYear()}년 12월 1일부터 {lastDay}일까지
          <span />
        </p>
        <h1 className="avx-serif">대림절 달력</h1>
        <p className="avx-lead">
          12월에 주문해 주신 분들께 드리는 작은 선물이에요.{" "}
          <br />
          주문하신 날부터 매일 문 하나씩, 잔액 충전과 할인 쿠폰이 기다리고 있어요.
        </p>
        <div className="avx-meter" aria-label={`열어 본 문 ${openedCount}개, 전체 ${lastDay}개`}>
          <span className="avx-serif">{openedCount}</span>
          <i />
          <span className="avx-serif">{lastDay}</span>
          <small>열어 본 문</small>
        </div>
      </section>

      {status ? (
        <div className={`avx-status is-${status.tone}`}>
          {status.tone === "warn" ? <Lock className="size-4 shrink-0" /> : null}
          <p>{status.text}</p>
          {status.action ? (
            <Link href={status.action.href} className="avx-status-btn">
              {status.action.label}
            </Link>
          ) : null}
        </div>
      ) : null}

      <AnimatePresence>
        {notice ? (
          <motion.div
            className={`avx-notice ${notice.ok ? "" : "is-err"}`}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <p>{notice.text}</p>
            {notice.code ? (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(notice.code!).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  });
                }}
              >
                <code>{notice.code}</code>
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copied ? "복사했어요" : "복사하기"}
              </button>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="avx-grid">
        {Array.from({ length: lastDay }, (_, i) => i + 1).map((day) => {
          const got = data?.opened[String(day)];
          const preview = data?.rewards[day - 1];
          const inSeason = Boolean(data?.season) && today <= lastDay;
          const isToday = inSeason && day === today;
          const missed = Boolean(data?.season) && (day < today || today > lastDay);
          const canOpen = Boolean(
            data?.enabled && data.loggedIn && isToday && !got && data.unlockDay !== null && data.unlockDay <= day,
          );
          const state = got ? "open" : isToday ? "today" : missed ? "missed" : "future";
          const isEve = day === lastDay;
          return (
            <motion.button
              key={day}
              type="button"
              className={`avx-door ${TONES[day % 3]} is-${state} ${canOpen ? "can-open" : ""} ${isEve ? "is-eve" : ""}`}
              disabled={!canOpen || busy !== null}
              onClick={() => void openDoor(day)}
              whileHover={canOpen ? { y: -4 } : undefined}
              whileTap={canOpen ? { scale: 0.97 } : undefined}
              aria-label={`12월 ${day}일`}
            >
              {got ? (
                <motion.span
                  className="avx-inside"
                  initial={{ rotateY: 80, opacity: 0 }}
                  animate={{ rotateY: 0, opacity: 1 }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                >
                  <small>12월 {day}일</small>
                  <b className="avx-serif">{rewardText(got)}</b>
                  {got.kind === "coupon" ? <code>{got.code}</code> : <em>잔액에 넣어 드렸어요</em>}
                </motion.span>
              ) : (
                <>
                  <span className="avx-ribbon" aria-hidden />
                  <span className={"avx-num avx-serif"}>{day}</span>
                  {isEve ? <span className="avx-eve">크리스마스 이브</span> : null}
                  <span className="avx-foot">
                    {state === "missed"
                      ? "놓쳤습니다"
                      : state === "today"
                        ? busy === day
                          ? "여는 중이에요"
                          : canOpen
                            ? "오늘의 문 열기"
                            : "오늘날"
                        : preview
                          ? rewardText(preview)
                          : ""}
                  </span>
                </>
              )}
            </motion.button>
          );
        })}
      </div>

      <section className="avx-how">
        <h2 className="avx-serif">이렇게 열 수 있어요</h2>
        <ol>
          <li>
            <span className="avx-serif">1</span>
            <p>12월 중 아무 날이나 상품을 주문해 주세요. 결제가 끝난 주문이면 충분해요.</p>
          </li>
          <li>
            <span className="avx-serif">2</span>
            <p>주문하신 날부터 매일 그날의 문 하나를 열 수 있어요. 지난 날의 문은 다시 열 수 없어요.</p>
          </li>
          <li>
            <span className="avx-serif">3</span>
            <p>
              문 안에는 잔액 충전이나 할인 쿠폰이 들어 있어요. 쿠폰은 장바구니에서 쓸 수 있고
              {data?.couponValidDays ? ` ${data.couponValidDays}일 동안` : ""} 한 번 쓸 수 있어요.
            </p>
          </li>
        </ol>
        <Link href={shopHref} className="avx-cta">
          제품 둘러보기
        </Link>
      </section>
    </div>
  );
}
