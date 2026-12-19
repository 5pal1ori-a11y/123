"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Gift, Lock, Timer, X } from "lucide-react";
import { calcProductPrice } from "@/lib/pricing";
import { shopHeaders } from "@/lib/shop-client";
import { shopPath, useShopBase } from "@/lib/shop-nav";
import type { ProductWithStock, ShopEvent, ShopTier } from "@/lib/types";
import { formatKRW } from "@/lib/utils";
import { GeoPlaceholder } from "./geo";

type Advent = {
  enabled: boolean;
  season: boolean;
  year: number;
  today: number | null;
  points: number;
  bonusPoints: number;
  lastDay: number;
  opened: Record<string, number>;
  loggedIn: boolean;
};

function useCountdown(endsAt: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [endsAt]);
  if (!endsAt) return null;
  const left = Math.max(0, new Date(endsAt).getTime() - now);
  const h = Math.floor(left / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const s = Math.floor((left % 60_000) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h >= 48 ? `${Math.floor(h / 24)}일 ${h % 24}시간` : `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/**
 * 홈 맨 위 — 대림절 달력(12월) + 오늘의 딜(관리자가 상품을 지정한 진행 중 이벤트).
 * 둘 다 없으면 아무것도 그리지 않아요.
 */
export function HomePromos({
  shopSlug,
  products,
  activeEvents,
  tier,
  onPointsChange,
}: {
  shopSlug: string;
  products: ProductWithStock[];
  activeEvents: ShopEvent[];
  tier: ShopTier | null;
  onPointsChange?: (points: number) => void;
}) {
  const base = useShopBase();
  const [advent, setAdvent] = useState<Advent | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/advent", { credentials: "include", headers: shopHeaders(shopSlug, false), cache: "no-store" });
      if (res.ok) setAdvent((await res.json()) as Advent);
    } catch {
      /* 달력은 없어도 홈은 보여요 */
    }
  }, [shopSlug]);
  useEffect(() => {
    void load();
  }, [load]);

  // 오늘의 딜: 시작된 상품 이벤트 중 판매중인 상품, 곧 끝나는 순
  const deal = useMemo(() => {
    const now = Date.now();
    const list = activeEvents
      .filter((e) => e.productId && new Date(e.startsAt).getTime() <= now)
      .map((e) => ({ ev: e, product: products.find((p) => p.id === e.productId) }))
      .filter((x): x is { ev: ShopEvent; product: ProductWithStock } => Boolean(x.product))
      .sort(
        (a, b) =>
          Number(b.product.availableCount > 0) - Number(a.product.availableCount > 0) ||
          new Date(a.ev.endsAt).getTime() - new Date(b.ev.endsAt).getTime(),
      );
    return list[0] ?? null;
  }, [activeEvents, products]);

  const countdown = useCountdown(deal?.ev.endsAt ?? null);
  const showAdvent = Boolean(advent?.enabled && advent.season && advent.today && advent.today <= advent.lastDay);
  if (!showAdvent && !deal) return null;

  const price = deal ? calcProductPrice(deal.product, tier, deal.ev) : null;
  const openedToday = advent?.today ? advent.opened[String(advent.today)] !== undefined : false;

  return (
    <>
      <section className={`hp-row ${showAdvent && deal ? "" : "is-single"}`}>
        {showAdvent && advent ? (
          <motion.button
            type="button"
            className="hp-advent"
            onClick={() => setOpen(true)}
            whileTap={{ scale: 0.985 }}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="hp-advent-sky" aria-hidden>
              {Array.from({ length: 26 }).map((_, i) => (
                <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.6}s`, animationDuration: `${6 + (i % 5)}s` }} />
              ))}
            </span>
            <span className="hp-advent-hills" aria-hidden />
            <span className="hp-advent-house" aria-hidden>
              <i className="roof" />
              <i className="wall">
                <b />
                <b />
              </i>
            </span>
            <span className="hp-advent-copy">
              <small>
                {advent.year}년 12월 1일~{advent.lastDay}일
              </small>
              <strong>대림절 달력</strong>
              <em>매일 그날의 문을 열고 {advent.points.toLocaleString()}P를 받아가세요. 24·25일은 {advent.bonusPoints.toLocaleString()}P!</em>
              <span className={`hp-advent-cta ${openedToday ? "is-done" : ""}`}>
                {openedToday ? `오늘(${advent.today}일) 문 열었어요` : `오늘의 문 열기 · ${advent.today}일`}
                <ArrowRight className="size-3.5" />
              </span>
            </span>
          </motion.button>
        ) : null}

        {deal && price ? (
          <motion.div
            className="hp-deal"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
          >
            <Link href={shopPath(base, `/product/${deal.product.slug}`)} className="hp-deal-link">
              <span className="hp-deal-head">
                <span className="hp-deal-tag">오늘의 딜</span>
                {countdown ? (
                  <span className="hp-deal-time">
                    <Timer className="size-3.5" />
                    {countdown}
                  </span>
                ) : null}
              </span>
              <span className="hp-deal-media">
                {deal.product.thumbnail?.trim() ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={deal.product.thumbnail.trim()} alt="" loading="lazy" referrerPolicy="no-referrer" />
                ) : (
                  <GeoPlaceholder seed={deal.product.id} />
                )}
              </span>
              <span className="hp-deal-body">
                <small>{deal.ev.title || deal.product.category || "특가"}</small>
                <b>{deal.product.name}</b>
                <span className="hp-deal-price">
                  <strong>{formatKRW(price.finalPrice)}</strong>
                  {price.totalDiscountPercent > 0 ? (
                    <>
                      <s>{formatKRW(deal.product.price)}</s>
                      <em>-{price.totalDiscountPercent}%</em>
                    </>
                  ) : null}
                  <ArrowUpRight className="hp-deal-arrow" />
                </span>
                {deal.product.availableCount <= 0 ? <span className="hp-deal-soldout">품절</span> : null}
              </span>
            </Link>
          </motion.div>
        ) : null}
      </section>

      <AnimatePresence>
        {open && advent ? (
          <AdventModal
            advent={advent}
            shopSlug={shopSlug}
            onClose={() => setOpen(false)}
            onOpened={(next, balance) => {
              setAdvent((a) => (a ? { ...a, opened: next } : a));
              if (balance != null) onPointsChange?.(balance);
            }}
          />
        ) : null}
      </AnimatePresence>
    </>
  );
}

function AdventModal({
  advent,
  shopSlug,
  onClose,
  onOpened,
}: {
  advent: Advent;
  shopSlug: string;
  onClose: () => void;
  onOpened: (opened: Record<string, number>, balance: number | null) => void;
}) {
  const reduce = useReducedMotion();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [popped, setPopped] = useState<number | null>(null);
  const today = advent.today ?? 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function openDoor(day: number) {
    if (busy) return;
    if (!advent.loggedIn) {
      setMsg({ ok: false, text: "로그인하면 문을 열 수 있어요." });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/advent", {
        method: "POST",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({ day }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        amount?: number;
        already?: boolean;
        opened?: Record<string, number>;
        balance?: number;
      };
      if (!res.ok) {
        setMsg({ ok: false, text: data.error ?? "문을 열지 못했어요." });
        return;
      }
      setPopped(day);
      onOpened(data.opened ?? { ...advent.opened, [String(day)]: data.amount ?? 0 }, data.balance ?? null);
      setMsg({
        ok: true,
        text: data.already ? "오늘 문은 이미 열었어요." : `${(data.amount ?? 0).toLocaleString()}P를 받았어요!`,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <motion.div
      className="hp-modal"
      role="dialog"
      aria-modal="true"
      aria-label="대림절 달력"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        className="hp-modal-panel"
        onClick={(e) => e.stopPropagation()}
        initial={reduce ? false : { opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      >
        <header className="hp-modal-head">
          <div>
            <small>{advent.year}년 12월</small>
            <h2>대림절 달력</h2>
          </div>
          <button type="button" className="hp-modal-x" onClick={onClose} aria-label="닫기">
            <X className="size-4" />
          </button>
        </header>
        <p className="hp-modal-lead">
          오늘 날짜의 문만 열 수 있어요. 하루 {advent.points.toLocaleString()}P, 24·25일은 {advent.bonusPoints.toLocaleString()}P.
        </p>
        <ol className="hp-doors">
          {Array.from({ length: advent.lastDay }, (_, i) => i + 1).map((day) => {
            const got = advent.opened[String(day)];
            const isToday = day === today;
            const state = got !== undefined ? "open" : isToday ? "today" : day < today ? "past" : "locked";
            return (
              <li key={day}>
                <button
                  type="button"
                  className={`hp-door is-${state} ${day >= 24 ? "is-bonus" : ""} ${popped === day ? "is-pop" : ""}`}
                  disabled={state !== "today" || busy}
                  onClick={() => void openDoor(day)}
                  aria-label={`${day}일 ${state === "open" ? "열림" : state === "today" ? "오늘 열기" : state === "past" ? "지남" : "잠김"}`}
                >
                  <span className="hp-door-day">{day}</span>
                  {state === "open" ? (
                    <span className="hp-door-got">
                      <Gift className="size-3.5" />+{got!.toLocaleString()}
                    </span>
                  ) : state === "locked" ? (
                    <Lock className="hp-door-ic" />
                  ) : state === "today" ? (
                    <span className="hp-door-open">열기</span>
                  ) : (
                    <span className="hp-door-past">지남</span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
        {msg ? (
          <p key={msg.text} className={`ux-feedback ${msg.ok ? "is-ok" : "is-err"} hp-modal-msg`}>
            {msg.text}
          </p>
        ) : null}
      </motion.div>
    </motion.div>
  );
}
