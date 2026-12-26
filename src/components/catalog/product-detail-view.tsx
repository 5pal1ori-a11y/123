"use client";

import { useDarkTheme } from "@/components/shop/dash-theme";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { GeoPlaceholder } from "@/components/shop/geo";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  BadgeCheck,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Gift,
  Headphones,
  Minus,
  Plus,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Zap,
} from "lucide-react";
import type { ProductWithStock } from "@/lib/types";
import { PRODUCT_SELLER_LABEL } from "@/lib/types";
import { formatKRW } from "@/lib/utils";
import { productDiscountPercent } from "@/lib/pricing";
import { McAccountTriple, McCapeChips, McSkinHero, useMcAccountInfo } from "@/components/catalog/mc-account-extras";
import { StockBadge } from "@/components/ui/stock-badge";
import { CapeFaceImg } from "@/components/capes/cape-face";
import { MfaGroupPicker } from "@/components/catalog/mfa-group-picker";
import { CAPE_BY_TYPE } from "@/lib/capes-data";
import { WishHeartButton } from "@/components/ui/wish-heart-button";
import { shopHeaders } from "@/lib/shop-client";
import { shopPath, useShopBase } from "@/lib/shop-nav";
import { fadeUp, vxTransition } from "@/lib/motion";
import { addToCart, CART_ADD_EVENT, loadCart } from "@/components/shop/shop-cart";
import { useShopUser } from "@/components/shop/user-context";
import { GiftModal } from "@/components/shop/gift";
import { useTierDiscount } from "@/components/shop/use-tier-discount";

export type RelatedProduct = {
  id: string;
  slug: string;
  name: string;
  price: number;
  category: string;
  thumbnail: string | null;
  productKind: string | null;
  mcVersion: string | null;
};

export function ProductDetailView({
  product,
  shopSlug,
  backHref,
  eventDiscountPercent = 0,
  related = [],
}: {
  product: ProductWithStock;
  shopSlug: string;
  backHref: string;
  eventDiscountPercent?: number;
  related?: RelatedProduct[];
}) {
  useDarkTheme();
  const router = useRouter();
  const base = useShopBase();
  const { user, refresh: refreshUser } = useShopUser();
  const [giftOpen, setGiftOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [descOpen, setDescOpen] = useState(true);
  const [wishlisted, setWishlisted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [cartBump, setCartBump] = useState(0);

  useEffect(() => {
    const sync = () => {
      const n = loadCart(shopSlug).reduce((s, i) => s + i.quantity, 0);
      setCartCount(n);
    };
    sync();
    const onAdd = () => {
      sync();
      setCartBump((k) => k + 1);
    };
    window.addEventListener(CART_ADD_EVENT, onAdd);
    return () => window.removeEventListener(CART_ADD_EVENT, onAdd);
  }, [shopSlug]);

  const soldOut = product.stockStatus === "sold_out";
  const isMc = product.productKind === "mc_account";
  const title = isMc && product.mcMaskedName ? product.mcMaskedName : product.name;
  const mcInfo = useMcAccountInfo(product.id, product.mcVersion, isMc);
  const maxQty = Math.min(Math.max(product.availableCount, 1), 99);
  // 로그인한 손님의 등급 할인 (목록에서 보이던 할인가와 같게, 서버 결제와 같은 계산)
  const { tierDiscount, tierName } = useTierDiscount(shopSlug);
  const discount = Math.max(0, Math.min(90, eventDiscountPercent + productDiscountPercent(product) + tierDiscount));
  const finalPrice = discount > 0 ? Math.round(product.price * (1 - discount / 100)) : product.price;
  const total = finalPrice * quantity;

  const imageUrl = useMemo(() => {
    if (product.thumbnail?.trim()) return product.thumbnail.trim();
    return null;
  }, [product.thumbnail]);

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  }

  function changeQty(delta: number) {
    setQuantity((q) => Math.min(Math.max(q + delta, 1), maxQty));
  }

  async function toggleWish() {
    if (!user) {
      flash("로그인 후 찜할 수 있어요");
      return;
    }
    try {
      const res = await fetch("/api/wishlist", {
        method: "POST",
        headers: { ...shopHeaders(shopSlug), "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id }),
      });
      const data = (await res.json()) as { wishlisted?: boolean };
      if (res.ok) {
        setWishlisted(Boolean(data.wishlisted));
        flash(data.wishlisted ? "찜 목록에 추가했어요" : "찜을 해제했어요");
      }
    } catch {
      flash("찜 처리에 실패했어요");
    }
  }

  function handleAddCart() {
    if (soldOut) return;
    addToCart(shopSlug, product.id, quantity);
    flash(`장바구니에 ${quantity}개 담았어요`);
  }

  function handleBuyNow() {
    if (soldOut) return;
    router.push(
      shopPath(base, `/checkout?product=${encodeURIComponent(product.slug)}&qty=${quantity}`),
    );
  }

  async function share() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, url });
      } else {
        await navigator.clipboard.writeText(url);
        flash("링크를 복사했어요");
      }
    } catch {
      /* ignore */
    }
  }

  const manual = product.fulfillment === "manual";
  const specs: { label: string; value: React.ReactNode }[] = [
    {
      label: "재고",
      value: (
        <span className="flex items-center gap-2">
          <StockBadge status={product.stockStatus} />
          {!soldOut && !manual && product.availableCount > 0 ? <span className="tabular-nums text-neutral-400">{product.availableCount}개 남음</span> : null}
        </span>
      ),
    },
    { label: "지급 방식", value: manual ? <span className="text-amber-300">관리자 확인 후 지급</span> : <span>결제 즉시 자동 발급</span> },
    ...(user ? [{ label: "내 포인트", value: <span className="tabular-nums">{formatKRW(user.points)}</span> }] : []),
  ];

  const media = isMc && !imageUrl ? (
    <McSkinHero productId={product.id} version={product.mcVersion} alt={title} />
  ) : !imageUrl && product.productKind === "mc_cape" && product.capeType && CAPE_BY_TYPE[product.capeType] ? (
    <div className="pd-media-empty">
      <CapeFaceImg hash={CAPE_BY_TYPE[product.capeType].hash} width={120} alt={product.name} />
    </div>
  ) : imageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={imageUrl} alt={product.name} referrerPolicy="no-referrer" className="pd-media-img" />
  ) : (
    <div className="pd-media-empty">
      <GeoPlaceholder seed={product.id} />
    </div>
  );

  const actions = (
    <div className="pd-actions has-gift">
      <motion.button
        type="button"
        disabled={soldOut}
        onClick={() => (user ? setGiftOpen(true) : flash("로그인 후 선물할 수 있어요"))}
        whileTap={{ scale: 0.97 }}
        className="pd-btn-ghost pd-btn-gift"
        aria-label="선물하기"
        title="선물하기"
      >
        <Gift className="size-[18px]" />
      </motion.button>
      <motion.button type="button" disabled={soldOut} onClick={handleAddCart} whileTap={{ scale: 0.97 }} className="pd-btn-ghost">
        <ShoppingCart className="size-4" />
        장바구니
      </motion.button>
      <motion.button type="button" disabled={soldOut} onClick={handleBuyNow} whileTap={{ scale: 0.98 }} className="pd-btn-primary">
        {soldOut ? "품절" : `${formatKRW(total)} 바로구매`}
      </motion.button>
    </div>
  );

  return (
    <div className="pd-screen ux mfa-light">
      {user && giftOpen ? (
        <GiftModal shopSlug={shopSlug} product={product} price={finalPrice} points={user.points} onClose={() => setGiftOpen(false)} onSent={() => void refreshUser()} />
      ) : null}
      <AnimatePresence>
        {toast ? (
          <motion.div
            key={toast}
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            className="fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-full border border-white/10 bg-neutral-900/90 px-4 py-2 text-xs text-white shadow-xl backdrop-blur"
          >
            {toast}
          </motion.div>
        ) : null}
      </AnimatePresence>

      {cartCount > 0 ? (
        <motion.button
          type="button"
          key={cartBump}
          initial={false}
          animate={{ scale: cartBump ? [1, 1.16, 0.95, 1.05, 1] : 1 }}
          transition={{ duration: 0.45 }}
          whileTap={{ scale: 0.94 }}
          onClick={() => router.push(shopPath(base, "/dashboard?tab=products"))}
          className="pd-cart-fab"
        >
          <ShoppingCart className="size-3.5" />
          장바구니 <b key={cartCount} className="ux-bump tabular-nums">{cartCount}</b>
        </motion.button>
      ) : null}

      <header className="pd-topbar">
        <div className="pd-topbar-in">
          <Link href={shopPath(base, backHref)} className="pd-icon-btn" aria-label="뒤로">
            <ArrowLeft className="size-[18px]" />
          </Link>
          <span className="truncate text-[13px] font-medium text-neutral-400">{product.category || "상품"}</span>
          <button type="button" onClick={() => void share()} className="pd-icon-btn" aria-label="공유">
            <Share2 className="size-4" />
          </button>
        </div>
      </header>

      <main className="pd-main">
        <motion.section className="pd-media" initial={fadeUp.initial} animate={fadeUp.animate} transition={vxTransition}>
          <div className="pd-media-frame">
            {media}
            {discount > 0 ? <span className="pd-sale-tag">{discount}% OFF</span> : null}
          </div>
        </motion.section>

        <motion.section
          className="pd-info"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...vxTransition, delay: 0.06 }}
        >
          {/* 머리말 */}
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="pd-eyebrow">
                <span>{product.category || "상품"}</span>
                {manual ? <span className="pd-eyebrow-tag">수동지급</span> : null}
                {product.seller ? <span className="pd-eyebrow-tag">판매자 {PRODUCT_SELLER_LABEL[product.seller]}</span> : null}
              </p>
              <h1 className="pd-title">{title}</h1>
            </div>
            <WishHeartButton active={wishlisted} onToggle={() => void toggleWish()} />
          </div>

          <div className="pd-price-row">
            {discount > 0 ? (
              <div className="flex items-center gap-2">
                <span className="pd-discount">{discount}%</span>
                <span className="text-sm text-neutral-500 line-through tabular-nums">{formatKRW(product.price)}</span>
              </div>
            ) : null}
            <p className="pd-price"><AnimatedNumber value={finalPrice} format={formatKRW} intro={false} /></p>
            {tierDiscount > 0 && tierName ? (
              <p className="text-[12px] text-neutral-400">{tierName} 등급 할인 {tierDiscount}%가 들어간 가격이에요</p>
            ) : null}
          </div>


          {isMc ? <McAccountTriple status={product.mcStatus} info={mcInfo} /> : null}

          {/* 상품 정보 표 */}
          <dl className="pd-specs">
            {specs.map((r) => (
              <div key={r.label} className="pd-spec">
                <dt>{r.label}</dt>
                <dd>{r.value}</dd>
              </div>
            ))}
          </dl>

          {isMc ? (
            <div className="pd-block">
              {product.mcGroup ? <MfaGroupPicker current={product} shopSlug={shopSlug} tierDiscount={tierDiscount} /> : null}
              <McCapeChips productId={product.id} version={product.mcVersion} info={mcInfo} />
              <div className="pd-links">
                <Link
                  href={`/main?try=${encodeURIComponent(product.id)}&slug=${encodeURIComponent(product.slug)}&name=${encodeURIComponent(title)}`}
                  className="pd-link"
                >
                  <span className="pd-link-ico text-violet-300">
                    <Sparkles className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b>웹마크에서 체험하기</b>
                    <small>이 계정의 스킨과 망토를 입고 직접 돌아다녀 볼 수 있어요</small>
                  </span>
                  <ChevronRight className="size-4 text-neutral-600" />
                </Link>
                <Link href={`/passport/p/${product.id}`} className="pd-link">
                  <span className="pd-link-ico text-amber-300">
                    <BadgeCheck className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b>계정 여권 보기</b>
                    <small>이력과 밴 점검, 보증 상태, 진위 여부를 확인해요</small>
                  </span>
                  <ChevronRight className="size-4 text-neutral-600" />
                </Link>
              </div>
            </div>
          ) : null}

          {/* 주문 요약 */}
          <div className="pd-order">
            <div className="pd-order-row">
              <span>수량</span>
              <div className="pd-qty">
                <motion.button type="button" whileTap={{ scale: 0.88 }} onClick={() => changeQty(-1)} disabled={quantity <= 1 || soldOut} aria-label="수량 줄이기">
                  <Minus className="size-3.5" />
                </motion.button>
                <motion.span key={quantity} initial={{ scale: 0.85, opacity: 0.5 }} animate={{ scale: 1, opacity: 1 }}>
                  {quantity}
                </motion.span>
                <motion.button type="button" whileTap={{ scale: 0.88 }} onClick={() => changeQty(1)} disabled={quantity >= maxQty || soldOut} aria-label="수량 늘리기">
                  <Plus className="size-3.5" />
                </motion.button>
              </div>
            </div>
            <div className="pd-order-row is-total">
              <span>총 결제금액</span>
              <b><AnimatedNumber value={total} format={formatKRW} intro={false} /></b>
            </div>
            <div className="pd-actions-inline">{actions}</div>
          </div>

          <ul className="pd-trust">
            <li>
              <ShieldCheck className="size-4" />
              안전 결제
            </li>
            <li>
              <Zap className="size-4" />
              {manual ? "확인 후 지급" : "즉시 발급"}
            </li>
            <li>
              <Headphones className="size-4" />
              1:1 문의
            </li>
          </ul>

          {/* 상세 설명 */}
          <button type="button" className="pd-section-head" onClick={() => setDescOpen((v) => !v)} aria-expanded={descOpen}>
            <span>상품 정보</span>
            <i aria-hidden />
            {descOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </button>
          <AnimatePresence initial={false}>
            {descOpen ? (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="pd-desc"
              >
                {product.description || "상세 설명이 없습니다."}
              </motion.div>
            ) : null}
          </AnimatePresence>

          {/* 구매 안내 */}
          <div className="pd-section-head is-static">
            <span>구매 안내</span>
            <i aria-hidden />
          </div>
          <dl className="pd-guide">
            <div>
              <dt>
                <Zap className="size-4" />
                지급
              </dt>
              <dd>{manual ? "결제 후 관리자가 확인하고 지급해요." : "결제가 끝나면 바로 자동으로 발급돼요."}</dd>
            </div>
            <div>
              <dt>
                <BadgeCheck className="size-4" />
                확인
              </dt>
              <dd>구매한 상품은 이용 내역에서 언제든 다시 확인할 수 있어요.</dd>
            </div>
            <div>
              <dt>
                <Headphones className="size-4" />
                문의
              </dt>
              <dd>문제가 있으면 1:1 문의로 알려 주세요.</dd>
            </div>
          </dl>
        </motion.section>
      </main>

      {related.length > 0 ? (
        <section className="pd-related">
          <header>
            <h2>함께 보면 좋은 상품</h2>
            <Link href={shopPath(base, backHref)}>
              전체 보기 <ChevronRight className="size-3.5" />
            </Link>
          </header>
          <ul>
            {related.map((r) => {
              const img =
                r.thumbnail?.trim() ||
                (r.productKind === "mc_account"
                  ? `/api/mc-account/${encodeURIComponent(r.id)}?asset=skin&v=${encodeURIComponent(r.mcVersion ?? "0")}`
                  : null);
              return (
                <li key={r.id}>
                  <Link href={shopPath(base, `/product/${r.slug}`)} className="pd-related-card">
                    <span className={`pd-related-media ${r.productKind === "mc_account" ? "is-skin" : ""}`}>
                      {img ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={img} alt="" loading="lazy" referrerPolicy="no-referrer" />
                      ) : (
                        <GeoPlaceholder seed={r.id} />
                      )}
                    </span>
                    <span className="pd-related-body">
                      <small>{r.category || "상품"}</small>
                      <b>{r.name}</b>
                      <em>{formatKRW(r.price)}</em>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* 모바일 하단 구매 바 */}
      <div className="pd-bottom-bar">{actions}</div>
    </div>
  );
}
