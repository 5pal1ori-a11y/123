"use client";

import { EmptyVoxels } from "@/components/shop/brand";
import { AnimatedNumber } from "@/components/ui/animated-number";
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
  ShieldCheck,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { isFestive } from "@/lib/festive";
import { formatKRW, formatTimeAgo } from "@/lib/utils";
import type { ProductWithStock, ShopEvent, ShopTier } from "@/lib/types";
import type { UserOrder } from "./user-dashboard-types";
import { MypageBannerAds } from "@/components/shop/mypage-banner-ads";
import { McHero } from "@/components/shop/mc-hero";
import { GeoPlaceholder } from "@/components/shop/geo";
import { Geo3D } from "@/components/shop/brand";
import { HomePromos } from "@/components/shop/home-promos";
import { shopPath, useShopBase } from "@/lib/shop-nav";

type HomeTab = "products" | "charge" | "history" | "attendance" | "advent";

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


  const quick: { tab: HomeTab; icon: typeof Wallet; title: string; desc: string }[] = [
    { tab: "products", icon: ShoppingBag, title: "쇼핑하기", desc: "포인트로 바로 구매" },
    { tab: "charge", icon: Coins, title: "포인트 충전", desc: "계좌이체, 상품권, 코인" },
    { tab: "attendance", icon: CalendarCheck, title: "출석체크", desc: "매일 최대 3,000원" },
    { tab: "history", icon: Receipt, title: "이용 내역", desc: "구매와 충전 기록" },
  ];
  const base = useShopBase();
  const recommended = products
    .filter((p) => p.stockStatus !== "sold_out" && p.productKind !== "mc_cape")
    .slice(0, 4);

  return (
    <div className="mf-home">
      <HomePromos
        shopSlug={shopSlug}
        products={products}
        activeEvents={activeEvents}
        tier={tier}
        onPointsChange={onPointsChange}
        onOpenAdvent={() => onSwitchTab("advent")}
      />
      {shopSlug === "mfa" ? <McHero onShop={() => onSwitchTab("products")} /> : null}
      <MypageBannerAds shopSlug={shopSlug} points={points} onPointsChange={onPointsChange} />

      {/* 1행: 환영 + 포인트 */}
      <div className="hx-top">
        <section className="hx-welcome">
          <div className="hx-welcome-body">
            <p className="hx-eyebrow">
              <span className="hx-dot" aria-hidden />
              {shopName}
              <i aria-hidden />
              {tierLoading ? "회원" : (tier?.name ?? "일반 회원")}
            </p>
            <h1>
              <Greeting />, {userName}님
            </h1>
            <p className="hx-lead">{welcomeMessage || "포인트로 바로 사고, 출석으로 매일 포인트를 받아가세요."}</p>
            <div className="hx-actions">
              <button type="button" className="ux-btn is-primary" onClick={() => onSwitchTab("products")}>
                <ShoppingBag className="size-4" />
                쇼핑하기
              </button>
              <button type="button" className="ux-btn" onClick={() => onSwitchTab("attendance")}>
                <CalendarCheck className="size-4" />
                출석체크
              </button>
            </div>
          </div>
          <Geo3D />
        </section>

        <section className="hx-wallet">
          <div className="hx-wallet-head">
            <span>보유 포인트</span>
            <Wallet className="size-4" />
          </div>
          <strong className="hx-wallet-amount">
            <AnimatedNumber value={points} format={formatKRW} />
          </strong>
          <dl className="hx-wallet-meta">
            <div>
              <dt>누적 충전</dt>
              <dd><AnimatedNumber value={totalCharged} format={formatKRW} /></dd>
            </div>
          </dl>
          <button type="button" className="ux-btn is-accent w-full" onClick={() => onSwitchTab("charge")}>
            <Coins className="size-4" />
            포인트 충전
          </button>
        </section>
      </div>

      {/* 2행: 핵심 통계 — 카드 하나 안에 세로선으로 */}
      <section className="hx-stats">
        {[
          { icon: Crown, label: "회원 등급", value: tierLoading ? "…" : (tier?.name ?? "일반") },
          { icon: TrendingUp, label: "누적 충전", value: <AnimatedNumber value={totalCharged} format={formatKRW} /> },
          { icon: Receipt, label: "최근 구매", value: ordersLoading ? "…" : <><AnimatedNumber value={recentOrders.length} />건</> },
          { icon: Percent, label: "진행 중 이벤트", value: <><AnimatedNumber value={activeEvents.length} />개</> },
        ].map((f, i) => {
          const Icon = f.icon;
          return (
            <motion.div key={f.label} className="hx-stat" {...rise(i)}>
              <span className="hx-stat-label">
                <Icon className="size-3.5" />
                {f.label}
              </span>
              <strong>{f.value}</strong>
            </motion.div>
          );
        })}
      </section>

      {/* 3행: 주요 서비스 */}
      <motion.nav className="hx-quick" {...rise(4)}>
        {quick.map((q) => {
          const Icon = q.icon;
          return (
            <button key={q.tab} type="button" onClick={() => onSwitchTab(q.tab)}>
              <span className="hx-quick-ico">
                <Icon className="size-[18px]" />
              </span>
              <span className="min-w-0">
                <b>{q.title}</b>
                <small>{q.desc}</small>
              </span>
              <ArrowUpRight className="hx-quick-arrow" />
            </button>
          );
        })}
        <Link href="/verify">
          <span className="hx-quick-ico">
            <ShieldCheck className="size-[18px]" />
          </span>
          <span className="min-w-0">
            <b>서버 인증</b>
            <small>인증봇과 복구키</small>
          </span>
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
          <CardHead icon={BellRing} title="공지와 이벤트" action="상품 보기" onAction={() => onSwitchTab("products")} />
          {activeEvents.length === 0 && restockNotes.length === 0 ? (
            <EmptyState icon={BellRing} text="새 소식이 없어요" />
          ) : (
            <ul className="grid gap-1">
              {restockNotes.slice(0, 3).map((n) => (
                <li key={n.id}>
                  <button type="button" className="mf-row w-full text-left" onClick={() => onSwitchTab("products")}>
                    <span className="hx-tag is-accent">재입고</span>
                    <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{n.title}</span>
                    <ArrowRight className="size-4 shrink-0 opacity-40" />
                  </button>
                </li>
              ))}
              {activeEvents.slice(0, 4).map((ev) => {
                const product = products.find((p) => p.id === ev.productId);
                return (
                  <li key={ev.id} className="mf-row">
                    <span className="hx-tag">이벤트</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium">{product?.name ?? ev.title}</span>
                      <span className="mf-row-sub">{ev.title}</span>
                    </span>
                    <span className="hx-off">-{ev.discountPercent}%</span>
                  </li>
                );
              })}
            </ul>
          )}
        </motion.section>
      </div>

      {recommended.length > 0 ? (
        <section className="hx-rec">
          <header className="hx-sec-head">
            <h2>추천 상품</h2>
            <button type="button" onClick={() => onSwitchTab("products")}>
              전체 보기 <ArrowRight className="size-3.5" />
            </button>
          </header>
          <ul className="hx-rec-grid">
            {recommended.map((p) => (
              <li key={p.id}>
                <Link href={shopPath(base, `/product/${p.slug}`)} className="hx-rec-card">
                  <span className="hx-rec-media">
                    {p.thumbnail?.trim() ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.thumbnail.trim()} alt="" loading="lazy" referrerPolicy="no-referrer" />
                    ) : (
                      <GeoPlaceholder seed={p.id} />
                    )}
                  </span>
                  <span className="hx-rec-body">
                    <small>{p.category || "상품"}</small>
                    <b>{p.name}</b>
                    <em>{formatKRW(p.price)}</em>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Greeting() {
  const [text, setText] = useState("안녕하세요");
  useEffect(() => {
    if (isFestive()) {
      setText("메리 크리스마스");
      return;
    }
    const h = Number(
      new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", hour: "numeric", hour12: false }).format(new Date()),
    );
    setText(h < 6 ? "늦은 밤이에요" : h < 12 ? "좋은 아침이에요" : h < 18 ? "좋은 오후예요" : "좋은 저녁이에요");
  }, []);
  return <>{text}</>;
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
  text,
  cta,
  onCta,
}: {
  /** 예전 아이콘 지정 — 이제 공통 복셀 일러스트를 써요 */
  icon?: typeof Wallet;
  text: string;
  cta?: string;
  onCta?: () => void;
}) {
  return (
    <div className="mf-empty">
      <EmptyVoxels />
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
