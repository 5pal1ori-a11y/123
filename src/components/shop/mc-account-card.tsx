"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, Check, Heart, Gift, ShoppingCart, Star, User } from "lucide-react";
import { GeoPlaceholder } from "./geo";
import type { ProductWithStock, StockStatus } from "@/lib/types";
import type { McAccountInfo, McCapeInfo } from "@/lib/mc-account";
import { useCapeFace } from "@/components/capes/cape-face";
import { CAPE_BY_TYPE } from "@/lib/capes-data";

/** 카드를 누르면 그 카드에만 윤곽선 (한 번에 하나) */
const SELECT_EVENT = "does-card-select";
import { shopPath, useShopBase } from "@/lib/shop-nav";

/** 망토 텍스처에서 앞면(10x16)만 잘라서 픽셀 그대로 보여준다 */
export function CapeIcon({ src, cape }: { src: string; cape: McCapeInfo }) {
  const faceSrc = useCapeFace(cape.hash);
  if (cape.hash && faceSrc) {
    return (
      <span
        title={cape.title}
        className="flex h-[26px] w-[20px] items-center justify-center rounded-[4px] bg-[rgba(255,255,255,0.06)] ring-1 ring-[rgba(255,255,255,0.1)]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={faceSrc} alt={cape.title ?? ""} className="h-[22.4px] w-[14px]" style={{ imageRendering: "pixelated" }} />
      </span>
    );
  }
  return <CapeIconLegacy src={src} cape={cape} />;
}

function CapeIconLegacy({ src, cape }: { src: string; cape: McCapeInfo }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const img = new Image();
    img.onload = () => alive && setSize({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => alive && setFailed(true);
    img.src = src;
    return () => {
      alive = false;
    };
  }, [src]);

  if (failed) return null;

  const label = cape.title || (cape.source === "optifine" ? "OptiFine" : "Minecraft Cape");

  // capes.me 이미지는 이미 앞면만 그려져 있어 그대로 줄여서 보여준다
  if (cape.front) {
    return (
      <span
        title={label}
        className="flex h-[26px] w-[20px] items-center justify-center rounded-[4px] bg-[rgba(255,255,255,0.06)] ring-1 ring-[rgba(255,255,255,0.1)]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={label} className="h-[22.4px] w-[14px]" style={{ imageRendering: "pixelated" }} />
      </span>
    );
  }

  const W = 14; // 표시 폭(px) — 앞면 10px 기준
  let style: React.CSSProperties = {};
  if (size) {
    const texScale = size.w / cape.baseWidth; // HD 망토 대응
    const k = W / (10 * texScale);
    style = {
      backgroundImage: `url(${src})`,
      backgroundSize: `${size.w * k}px ${size.h * k}px`,
      backgroundPosition: `${-texScale * k}px ${-texScale * k}px`,
      imageRendering: "pixelated",
    };
  }

  return (
    <span
      title={label}
      className="flex h-[26px] w-[20px] items-center justify-center rounded-[4px] bg-[rgba(255,255,255,0.06)] ring-1 ring-[rgba(255,255,255,0.1)]"
    >
      <span className="block h-[22.4px] w-[14px] bg-no-repeat" style={style} />
    </span>
  );
}

export function McAccountCard({
  product,
  index,
  shopName,
  priceText,
  originalPriceText,
  discountPercent = 0,
  stockStatus,
  sold,
  rating,
  wishlisted,
  onToggleWishlist,
  onAddToCart,
  onGift,
  onView,
}: {
  product: ProductWithStock;
  index: number;
  shopName: string;
  priceText: string;
  originalPriceText?: string | null;
  discountPercent?: number;
  stockStatus: StockStatus;
  sold: number;
  rating: number | null;
  wishlisted: boolean;
  onToggleWishlist: () => void;
  onAddToCart?: () => void;
  /** 선물하기 — 넘기면 장바구니 옆에 선물 버튼이 보인다 */
  onGift?: () => void;
  /** 있으면 이미지 · 상세보기 를 눌렀을 때 이동 대신 이 동작 (망토 3D 보기) */
  onView?: () => void;
}) {
  const base = useShopBase();
  const isMc = product.productKind === "mc_account";
  const isCape = product.productKind === "mc_cape";
  const capeHash = isCape && product.capeType ? CAPE_BY_TYPE[product.capeType]?.hash ?? null : null;
  const capeSrc = useCapeFace(capeHash);
  const [selected, setSelected] = useState(false);
  useEffect(() => {
    // 상세 페이지에서 돌아와도 마지막으로 누른 계정에 윤곽선을 남긴다
    try {
      if (sessionStorage.getItem("mc-card-selected") === product.id) setSelected(true);
    } catch {
      /* storage blocked */
    }
    const on = (e: Event) => setSelected((e as CustomEvent<string>).detail === product.id);
    window.addEventListener(SELECT_EVENT, on);
    return () => window.removeEventListener(SELECT_EVENT, on);
  }, [product.id]);
  const select = () => {
    try {
      sessionStorage.setItem("mc-card-selected", product.id);
    } catch {
      /* storage blocked */
    }
    window.dispatchEvent(new CustomEvent(SELECT_EVENT, { detail: product.id }));
  };
  const href = shopPath(base, `/product/${product.slug}`);
  const soldOut = stockStatus === "sold_out";
  const [info, setInfo] = useState<McAccountInfo | null>(null);
  const [skinFailed, setSkinFailed] = useState(false);
  const ver = encodeURIComponent(product.mcVersion ?? "0");

  useEffect(() => {
    if (!isMc) return;
    let alive = true;
    fetch(`/api/mc-account/${encodeURIComponent(product.id)}?v=${ver}`)
      .then((r) => (r.ok ? (r.json() as Promise<McAccountInfo>) : null))
      .then((d) => alive && setInfo(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [product.id, ver, isMc]);

  const skinSrc = product.thumbnail?.trim() || `/api/mc-account/${encodeURIComponent(product.id)}?asset=skin&v=${ver}`;
  const capes = info?.capes ?? [];
  const shownCapes = capes.slice(0, 6);
  const moreCapes = capes.length - shownCapes.length;
  const title = product.mcMaskedName || product.name;
  const tag = product.tags?.[0];

  const isNew = isMc && Date.now() - new Date(product.createdAt).getTime() < 60 * 60_000;
  // 누르면 카드가 살짝 튀어오르고 테두리가 빛난 뒤 상세로 이동해요
  const router = useRouter();
  const [pressed, setPressed] = useState(false);
  const pressGo = (e: React.MouseEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    setPressed(true);
    router.prefetch(href);
    window.setTimeout(() => router.push(href), 260);
  };
  void shopName;
  const kindLabel = isMc ? "마인크래프트 계정" : isCape ? "망토 리딤 코드" : product.category || "기타상품";

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.03, 0.24), duration: 0.32 }}
      onClickCapture={select}
      className={`sc-card ${selected ? "is-selected" : ""} ${soldOut ? "is-sold" : ""} ${pressed ? "is-pressed" : ""}`}
    >
      {/* 미디어 */}
      <div className="sc-media">
        <ViewWrap href={href} onView={onView} onGo={pressGo} className="sc-media-link">
          {isMc ? (
            !skinFailed ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={skinSrc}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="sc-skin"
                style={{ imageRendering: "pixelated" }}
                onError={() => setSkinFailed(true)}
              />
            ) : (
              <User className="sc-placeholder" />
            )
          ) : isCape ? (
            capeSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={capeSrc} alt={product.name} className="sc-cape" style={{ imageRendering: "pixelated" }} />
            ) : (
              <GeoPlaceholder seed={product.id} className="sc-placeholder" />
            )
          ) : product.thumbnail?.trim() ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.thumbnail.trim()} alt="" loading="lazy" referrerPolicy="no-referrer" className="sc-thumb" />
          ) : (
            <GeoPlaceholder seed={product.id} className="sc-placeholder" />
          )}
        </ViewWrap>

        <span className={`sc-status ${soldOut ? "is-sold" : ""}`}>
          <i />
          {soldOut ? "판매완료" : "판매중"}
        </span>
        <button
          type="button"
          aria-label="찜하기"
          aria-pressed={wishlisted}
          onClick={onToggleWishlist}
          className={`sc-wish ${wishlisted ? "is-on" : ""}`}
        >
          <Heart className="size-3.5" />
        </button>

        {info?.hypixel?.rank || isNew || discountPercent > 0 ? (
          <span className="sc-flags">
            {discountPercent > 0 ? <span className="sc-flag is-sale">-{discountPercent}%</span> : null}
            {isNew ? <span className="sc-flag is-new">PASS+ 선공개</span> : null}
            {info?.hypixel?.rank ? (
              <span className="sc-flag" style={{ color: info.hypixel.rankColor }} title="Hypixel 랭크">
                [{info.hypixel.rank}]
              </span>
            ) : null}
          </span>
        ) : null}
      </div>

      {/* 본문 */}
      <div className="sc-body">
        <p className="sc-kind">
          <span className="sc-kind-dot" aria-hidden />
          <span className="truncate">{kindLabel}</span>
          {tag ? <span className="sc-kind-tag">{tag}</span> : null}
          {rating != null && rating > 0 ? (
            <span className="sc-rate" title={`리뷰 평점 · ${sold.toLocaleString("ko-KR")}개 판매`}>
              <Star className="sc-rate-star" />
              {rating.toFixed(1)}
            </span>
          ) : null}
        </p>
        <Link href={href} className="sc-title" onClick={pressGo}>
          {title}
        </Link>
        {shownCapes.length ? (
          <div className="sc-capes">
            {shownCapes.map((c, i) => (
              <CapeIcon
                key={`${c.source}-${i}`}
                cape={c}
                src={`/api/mc-account/${encodeURIComponent(product.id)}?asset=cape&i=${i}&v=${ver}`}
              />
            ))}
            {moreCapes > 0 ? <span className="sc-capes-more">+{moreCapes}</span> : null}
          </div>
        ) : null}
      </div>

      {/* 가격 · 버튼 */}
      <div className="sc-foot">
        <div className="sc-price">
          {originalPriceText ? <s>₩{originalPriceText}</s> : null}
          <strong>
            <small>₩</small>
            {priceText}
          </strong>
        </div>
        <div className="sc-actions">
          <CartIconButton disabled={soldOut} onAdd={onAddToCart} />
          {onGift ? (
            <button type="button" className="sc-icon-btn" disabled={soldOut} onClick={onGift} aria-label="선물하기" title="선물하기">
              <Gift className="size-4" />
            </button>
          ) : null}
          <ViewWrap href={href} onView={onView} onGo={pressGo} className="sc-view-btn" label={soldOut ? "상세 보기" : "구매하기"}>
            <span className="sc-view-txt">{soldOut ? "보기" : "구매"}</span>
            <ArrowUpRight className="size-4" />
          </ViewWrap>
        </div>
      </div>
    </motion.li>
  );
}

function ViewWrap({
  href,
  onView,
  onGo,
  className,
  label,
  children,
}: {
  href: string;
  onView?: () => void;
  onGo?: (e: React.MouseEvent) => void;
  className: string;
  label?: string;
  children: React.ReactNode;
}) {
  if (onView) {
    return (
      <button type="button" onClick={onView} className={className} aria-label={label}>
        {children}
      </button>
    );
  }
  return (
    <Link href={href} className={className} onClick={onGo} aria-label={label}>
      {children}
    </Link>
  );
}

/** 장바구니 담기 — 누르면 잠깐 체크로 바뀌어 담긴 걸 알려줘요 */
function CartIconButton({ disabled, onAdd }: { disabled?: boolean; onAdd?: () => void }) {
  const [added, setAdded] = useState(false);
  useEffect(() => {
    if (!added) return;
    const t = window.setTimeout(() => setAdded(false), 1200);
    return () => window.clearTimeout(t);
  }, [added]);
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={added ? "장바구니에 담았어요" : "장바구니 담기"}
      onClick={() => {
        onAdd?.();
        setAdded(true);
      }}
      className={`sc-icon-btn ${added ? "is-added" : ""}`}
    >
      {added ? <Check key="ok" className="ux-check-pop size-4" /> : <ShoppingCart key="cart" className="size-4" />}
    </button>
  );
}
