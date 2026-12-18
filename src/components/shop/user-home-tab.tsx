"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BellRing,
  CalendarCheck,
  Clock,
  Coins,
  Crown,
  Package,
  Percent,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatKRW, formatTimeAgo } from "@/lib/utils";
import type { ProductWithStock, ShopEvent, ShopTier } from "@/lib/types";
import type { UserOrder } from "./user-dashboard-types";
import { MypageBannerAds } from "@/components/shop/mypage-banner-ads";
import { McHero } from "@/components/shop/mc-hero";

type HomeTab = "products" | "charge" | "history" | "attendance";

const ease = [0.22, 1, 0.36, 1] as const;

export function UserHomeTab({
  userName,
  shopName,
  welcomeMessage,
  points,
  totalCharged,
  tier,
  tierLoading,
  recentOrders,
  ordersLoading,
  activeEvents,
  products,
  onSwitchTab,
  restockNotes = [],
  shopSlug,
  onPointsChange,
}: {
  userName: string;
  shopName: string;
  welcomeMessage: string;
  points: number;
  totalCharged: number;
  tier: ShopTier | null;
  tierLoading: boolean;
  recentOrders: UserOrder[];
  ordersLoading: boolean;
  activeEvents: ShopEvent[];
  products: ProductWithStock[];
  onSwitchTab: (tab: HomeTab) => void;
  restockNotes?: { id: string; title: string; body: string; productId: string | null }[];
  shopSlug: string;
  onPointsChange?: (points: number) => void;
}) {
  const reduce = useReducedMotion();
  const rise = (i: number) => ({
    initial: reduce ? false : ({ opacity: 0, y: 12 } as const),
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.6, ease, delay: 0.25 + i * 0.07 },
  });

  const fields = [
    { icon: Wallet, label: "보유 포인트", value: formatKRW(points) },
    { icon: TrendingUp, label: "누적 충전", value: formatKRW(totalCharged) },
    { icon: Crown, label: "회원 등급", value: tierLoading ? "…" : (tier?.name ?? "일반") },
    { icon: Receipt, label: "최근 구매", value: ordersLoading ? "…" : `${recentOrders.length}건` },
  ];

  const quick: { tab: HomeTab; icon: typeof Wallet; title: string; desc: string }[] = [
    { tab: "products", icon: ShoppingBag, title: "쇼핑하기", desc: "포인트로 바로 구매" },
    { tab: "charge", icon: Coins, title: "포인트 충전", desc: "계좌 · 상품권 · 코인" },
    { tab: "history", icon: Receipt, title: "이용 내역", desc: "구매 · 충전 기록" },
  ];

  return (
    <div className="mf-home">
      {shopSlug === "mfa" ? <McHero onShop={() => onSwitchTab("products")} /> : null}
      <MypageBannerAds shopSlug={shopSlug} points={points} onPointsChange={onPointsChange} />

      {restockNotes.length > 0 ? (
        <div className="grid gap-2">
          {restockNotes.slice(0, 3).map((n, i) => (
            <motion.button
              key={n.id}
              type="button"
              {...rise(i)}
              onClick={() => onSwitchTab("products")}
              className="mf-field is-button"
            >
              <span className="mf-field-icon">
                <BellRing />
              </span>
              <span className="mf-field-body">
                <span className="mf-field-label">재입고 알림</span>
                <span className="mf-field-value is-text">{n.title}</span>
              </span>
              <ArrowUpRight className="mf-arrow" />
            </motion.button>
          ))}
        </div>
      ) : null}

      {/* 인사 — 큰 제목 왼쪽, 행동 오른쪽 */}
      <header className="hx-hello">
        <div className="min-w-0">
          <p className="hx-eyebrow">
            {shopName}
            <i aria-hidden />
            {tierLoading ? "회원" : (tier?.name ?? "일반 회원")}
          </p>
          <h1>
            <Greeting />,<br className="sm:hidden" /> {userName}님
          </h1>
          <p className="hx-lead">{welcomeMessage || "포인트로 바로 사고, 출석으로 매일 포인트를 받아가세요."}</p>
        </div>
        <div className="hx-hello-cta">
          <button type="button" className="hx-btn" onClick={() => onSwitchTab("products")}>
            쇼핑하기 <ArrowRight className="size-4" />
          </button>
          <button type="button" className="hx-link" onClick={() => onSwitchTab("charge")}>
            포인트 충전
          </button>
        </div>
      </header>

      {/* 숫자 — 한 줄에 나란히, 세로선으로 나눔 */}
      <section className="hx-figures">
        <div className="hx-figure is-main">
          <span>보유 포인트</span>
          <strong>
            <CountUp value={points} />
          </strong>
        </div>
        {fields.slice(1).map((f, i) => (
          <motion.div key={f.label} className="hx-figure" {...rise(i)}>
            <span>{f.label}</span>
            <strong>{f.value}</strong>
          </motion.div>
        ))}
      </section>

      {/* 출석 — 한 줄 */}
      <motion.button type="button" className="hx-strip" onClick={() => onSwitchTab("attendance")} {...rise(4)}>
        <CalendarCheck className="size-4 shrink-0" />
        <b>오늘 출석체크 하셨나요?</b>
        <span className="hidden sm:inline">매일 한 번 다이아몬드를 캐고 최대 3,000원을 받아가세요.</span>
        <ArrowRight className="ml-auto size-4 shrink-0" />
      </motion.button>

      {/* 바로가기 — 4칸, 세로선 */}
      <motion.nav className="hx-quick" {...rise(5)}>
        {quick.map((q, i) => (
          <button key={q.tab} type="button" onClick={() => onSwitchTab(q.tab)}>
            <em>0{i + 1}</em>
            <b>{q.title}</b>
            <small>{q.desc}</small>
            <ArrowUpRight className="hx-quick-arrow" />
          </button>
        ))}
        <Link href="/verify">
          <em>04</em>
          <b>서버 인증</b>
          <small>인증봇 · 복구키</small>
          <ArrowUpRight className="hx-quick-arrow" />
        </Link>
      </motion.nav>

      <div className="hx-cols">
        <motion.section className="mf-card" {...rise(6)}>
          <CardHead icon={Receipt} title="최근 구매" action="전체 내역" onAction={() => onSwitchTab("history")} />
          {ordersLoading ? (
            <div className="grid gap-2">
              {[0, 1, 2].map((k) => (
                <div key={k} className="mf-skel" />
              ))}
            </div>
          ) : recentOrders.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              text="아직 구매 내역이 없어요"
              cta="쇼핑하러 가기"
              onCta={() => onSwitchTab("products")}
            />
          ) : (
            <ul className="grid gap-2">
              {recentOrders.map((order, i) => (
                <motion.li
                  key={order.id}
                  className="mf-row"
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, ease, delay: 0.5 + i * 0.06 }}
                >
                  <span className="mf-row-icon">
                    <Package />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{order.productName}</span>
                    <span className="mf-row-sub">
                      <Clock />
                      {formatTimeAgo(order.paidAt ?? order.createdAt)}
                    </span>
                  </span>
                  <span className="mf-mono shrink-0 text-[14px] font-semibold">{formatKRW(order.amount)}</span>
                </motion.li>
              ))}
            </ul>
          )}
        </motion.section>

        <motion.section className="mf-card" {...rise(7)}>
          <CardHead icon={Percent} title="진행 중 이벤트" action="제품 보기" onAction={() => onSwitchTab("products")} />
          {activeEvents.length === 0 ? (
            <EmptyState icon={Percent} text="진행 중인 이벤트가 없어요" />
          ) : (
            <ul className="grid gap-2">
              {activeEvents.slice(0, 5).map((ev, i) => {
                const product = products.find((p) => p.id === ev.productId);
                return (
                  <motion.li
                    key={ev.id}
                    className="mf-row"
                    initial={reduce ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, ease, delay: 0.55 + i * 0.06 }}
                  >
                    <span className="mf-row-icon">
                      <Percent />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{product?.name ?? ev.title}</span>
                      <span className="mf-row-sub">{ev.title}</span>
                    </span>
                    <span className="mf-chip is-dark">-{ev.discountPercent}%</span>
                  </motion.li>
                );
              })}
            </ul>
          )}
        </motion.section>
      </div>
    </div>
  );
}

function Greeting() {
  const [text, setText] = useState("안녕하세요");
  useEffect(() => {
    const h = Number(
      new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", hour: "numeric", hour12: false }).format(new Date()),
    );
    setText(h < 6 ? "늦은 밤이에요" : h < 12 ? "좋은 아침이에요" : h < 18 ? "좋은 오후예요" : "좋은 저녁이에요");
  }, []);
  return <>{text}</>;
}

function CountUp({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(value);
  useEffect(() => {
    if (reduce) {
      setN(value);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 900);
      setN(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce]);
  return <>{formatKRW(n)}</>;
}

function CardHead({
  icon: Icon,
  title,
  action,
  onAction,
}: {
  icon: typeof Wallet;
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="mf-card-head">
      <span className="mf-q-icon">
        <Icon />
      </span>
      <h3>{title}</h3>
      {action ? (
        <button type="button" onClick={onAction} className="mf-btn is-ghost is-sm ml-auto">
          {action}
          <ArrowRight className="mf-btn-arrow" />
        </button>
      ) : null}
    </div>
  );
}

function EmptyState({
  icon: Icon,
  text,
  cta,
  onCta,
}: {
  icon: typeof Wallet;
  text: string;
  cta?: string;
  onCta?: () => void;
}) {
  return (
    <div className="mf-empty">
      <span>
        <Icon />
      </span>
      <p>{text}</p>
      {cta ? (
        <button type="button" className="mf-btn is-primary is-sm mt-3" onClick={onCta}>
          {cta}
          <ArrowRight className="mf-btn-arrow" />
        </button>
      ) : null}
    </div>
  );
}
