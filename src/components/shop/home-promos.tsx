"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Timer } from "lucide-react";
import { calcProductPrice } from "@/lib/pricing";
import { shopHeaders } from "@/lib/shop-client";
import { shopPath, useShopBase } from "@/lib/shop-nav";
import type { ProductWithStock, ShopEvent, ShopTier } from "@/lib/types";
import { formatKRW } from "@/lib/utils";
import { HIDDEN_TABS } from "@/lib/hidden-features";
import { GeoPlaceholder } from "./geo";

type Advent = {
  enabled: boolean;
  season: boolean;
  year: number;
  today: number | null;
  points: number;
  bonusPoints: number;
  lastDay: number;
  opened: Record<string, unknown>;
  unlockDay: number | null;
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
  onOpenAdvent,
}: {
  shopSlug: string;
  products: ProductWithStock[];
  activeEvents: ShopEvent[];
  tier: ShopTier | null;
  onPointsChange?: (points: number) => void;
  onOpenAdvent?: () => void;
}) {
  const base = useShopBase();
  const [advent, setAdvent] = useState<Advent | null>(null);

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
  const showAdvent = !HIDDEN_TABS.has("advent") && Boolean(advent?.enabled && advent.season && advent.today && advent.today <= advent.lastDay);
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
            onClick={() => onOpenAdvent?.()}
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
              <em>12월에 한 번 주문하시면 그날부터 매일 문을 열고 잔액 충전과 할인 쿠폰을 받아요.</em>
              <span className={`hp-advent-cta ${openedToday ? "is-done" : ""}`}>
                {openedToday
                  ? `오늘(${advent.today}일) 문 열었어요`
                  : advent.unlockDay
                    ? `12월 ${advent.today}일의 문 열기`
                    : "달력 보러 가기"}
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

    </>
  );
}
