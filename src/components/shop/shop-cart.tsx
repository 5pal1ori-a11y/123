"use client";

import { pendingText } from "@/lib/pending-text";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus, ShoppingCart, X } from "lucide-react";
import { formatKRW } from "@/lib/utils";
import { calcProductPrice } from "@/lib/pricing";
import type { ProductWithStock, ShopEvent, ShopTier } from "@/lib/types";
import { shopHeaders } from "@/lib/shop-client";
import { TERMS_REQUIRED_MESSAGE } from "@/components/shop/terms-consent";

export type CartLine = { productId: string; quantity: number };

export const CART_ADD_EVENT = "vendix:cart-add";

function cartKey(shopSlug: string) {
  return `vendix-cart:${shopSlug}`;
}

export function loadCart(shopSlug: string): CartLine[] {
  try {
    const raw = localStorage.getItem(cartKey(shopSlug));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartLine[];
    return Array.isArray(parsed) ? parsed.filter((i) => i.productId && i.quantity > 0) : [];
  } catch {
    return [];
  }
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;

export function saveCart(shopSlug: string, items: CartLine[]) {
  localStorage.setItem(cartKey(shopSlug), JSON.stringify(items));
  // 로그인한 회원이면 서버에도 남겨요 (장바구니 알림용). 게스트는 401이라 조용히 무시돼요.
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    void fetch("/api/cart", {
      method: "PUT",
      credentials: "include",
      headers: shopHeaders(shopSlug),
      body: JSON.stringify({ items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })) }),
    }).catch(() => {});
  }, 1200);
}

export function emitCartAdd(detail?: { quantity?: number }) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CART_ADD_EVENT, { detail }));
}

export function ShopCartBar({
  shopSlug,
  products,
  eventByProduct,
  tier,
  userPoints,
  onPurchased,
}: {
  shopSlug: string;
  products: ProductWithStock[];
  eventByProduct: Map<string, ShopEvent>;
  tier: ShopTier | null;
  userPoints: number;
  /** pending: 아직 지급 중인 주문이 있을 때의 안내 문구 */
  onPurchased: (codes: string[], pending: string | null) => void;
}) {
  const [items, setItems] = useState<CartLine[]>([]);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bump, setBump] = useState(0);
  const [fly, setFly] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const agree = agreeTerms && agreePrivacy;
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<{ code: string; discountPercent: number } | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);

  useEffect(() => {
    setItems(loadCart(shopSlug));
  }, [shopSlug]);

  useEffect(() => {
    function onAdd() {
      setItems(loadCart(shopSlug));
      setBump((n) => n + 1);
      setFly(true);
      window.setTimeout(() => setFly(false), 650);
    }
    window.addEventListener(CART_ADD_EVENT, onAdd);
    return () => window.removeEventListener(CART_ADD_EVENT, onAdd);
  }, [shopSlug]);

  function update(next: CartLine[]) {
    setItems(next);
    saveCart(shopSlug, next);
  }

  const lines = useMemo(() => {
    return items
      .map((line) => {
        const product = products.find((p) => p.id === line.productId);
        if (!product) return null;
        const price = calcProductPrice(product, tier, eventByProduct.get(product.id) ?? null).finalPrice;
        return { ...line, product, price, subtotal: price * line.quantity };
      })
      .filter(Boolean) as {
      productId: string;
      quantity: number;
      product: ProductWithStock;
      price: number;
      subtotal: number;
    }[];
  }, [items, products, tier, eventByProduct]);

  const total = lines.reduce((s, l) => s + l.subtotal, 0);
  // 서버와 같은 방식: 상품마다 단가에 쿠폰 %를 적용하고 반올림
  const payTotal = coupon
    ? lines.reduce((s, l) => s + Math.max(0, Math.round(l.price * (1 - Math.min(90, coupon.discountPercent) / 100))) * l.quantity, 0)
    : total;

  async function applyCoupon() {
    const code = couponInput.trim();
    if (!code) return;
    setCouponBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/coupon/check", {
        method: "POST",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({ code }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string; discountPercent?: number };
      if (!res.ok || !data.code) {
        setError(data.error ?? "쿠폰을 적용하지 못했어요.");
        return;
      }
      setCoupon({ code: data.code, discountPercent: data.discountPercent ?? 0 });
    } finally {
      setCouponBusy(false);
    }
  }
  const count = lines.reduce((s, l) => s + l.quantity, 0);

  async function checkout() {
    if (!lines.length) return;
    if (!agree) {
      setError(TERMS_REQUIRED_MESSAGE);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/purchase/points", {
        method: "POST",
        headers: { ...shopHeaders(shopSlug), "Content-Type": "application/json" },
        body: JSON.stringify({
          items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
          agreeTerms: true,
          ...(coupon ? { couponCode: coupon.code } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        partialError?: string;
        orders?: { dispensedCode: string | null; status?: string; kk?: unknown }[];
      };
      if (!res.ok) throw new Error(data.error ?? "결제 실패");
      const codes = (data.orders ?? [])
        .map((o) => o.dispensedCode)
        .filter((c): c is string => Boolean(c));
      update([]);
      setAgreeTerms(false);
      setAgreePrivacy(false);
      setCoupon(null);
      setCouponInput("");
      setOpen(false);
      onPurchased(codes, pendingText(data.orders ?? []));
      if (data.partialError) window.alert(`${data.partialError}\n남은 상품은 다시 담아 구매해 주세요.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "결제 실패");
    } finally {
      setBusy(false);
    }
  }

  if (count === 0 && !open) return null;

  return (
    <>
      <AnimatePresence>
        {fly ? (
          <motion.div
            key={`fly-${bump}`}
            className="pointer-events-none fixed z-[45] size-3 rounded-full bg-emerald-400 shadow-[0_0_16px_rgba(52,211,153,0.8)]"
            initial={{ left: "50%", top: "55%", opacity: 1, scale: 1 }}
            animate={{ left: "calc(100% - 4.5rem)", top: "calc(100% - 4.5rem)", opacity: 0.2, scale: 0.4 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          />
        ) : null}
      </AnimatePresence>

      <motion.button
        type="button"
        onClick={() => setOpen(true)}
        key={bump}
        initial={false}
        animate={{ scale: bump ? [1, 1.18, 0.94, 1.06, 1] : 1 }}
        transition={{ duration: 0.48, ease: [0.22, 1.2, 0.36, 1] }}
        whileTap={{ scale: 0.94 }}
        className="cart-fab"
      >
        <motion.span
          animate={bump ? { rotate: [0, -18, 12, 0] } : { rotate: 0 }}
          transition={{ duration: 0.4 }}
        >
          <ShoppingCart className="size-4" />
        </motion.span>
        장바구니{" "}
        <motion.span
          key={count}
          initial={{ y: 6, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="tabular-nums"
        >
          {count}
        </motion.span>
      </motion.button>

      {mounted
        ? createPortal(
      <AnimatePresence>
        {open ? (
          <motion.div
            className="cart-scrim cx-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="cx-panel ux mfa-light"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="장바구니"
            >
              <header className="cx-head">
                <div>
                  <h2>장바구니</h2>
                  <p>담아 둔 상품을 한 번에 살 수 있어요.</p>
                </div>
                <span className="cx-count">{count}개 상품</span>
                <button type="button" onClick={() => setOpen(false)} className="cx-x" aria-label="닫기">
                  <X className="size-4" />
                </button>
              </header>

              <div className="cx-body">
                <div className="cx-list">
                  {lines.length === 0 ? (
                    <p className="cx-empty">장바구니가 비어 있어요</p>
                  ) : (
                    <AnimatePresence initial={false}>
                      {lines.map((line) => (
                        <motion.div
                          key={line.productId}
                          layout
                          initial={{ opacity: 0, x: 12 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -12, height: 0 }}
                          className="cx-line"
                        >
                          <span className="cx-thumb">
                            {line.product.thumbnail?.trim() ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={line.product.thumbnail.trim()} alt="" referrerPolicy="no-referrer" />
                            ) : line.product.productKind === "mc_account" ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={`/api/mc-account/${encodeURIComponent(line.product.id)}?asset=skin&v=${encodeURIComponent(line.product.mcVersion ?? "0")}`}
                                alt=""
                                style={{ imageRendering: "pixelated" }}
                                onError={(e) => (e.currentTarget.style.visibility = "hidden")}
                              />
                            ) : null}
                          </span>
                          <div className="cx-info">
                            <small>{kindOf(line.product)}</small>
                            <b>{line.product.mcMaskedName || line.product.name}</b>
                            <span>
                              {formatKRW(line.price)} · {unitOf(line.product)} {line.quantity}개
                            </span>
                          </div>
                          <div className="cx-qty">
                            <button
                              type="button"
                              aria-label="빼기"
                              onClick={() =>
                                update(
                                  items
                                    .map((i) =>
                                      i.productId === line.productId ? { ...i, quantity: Math.max(0, i.quantity - 1) } : i,
                                    )
                                    .filter((i) => i.quantity > 0),
                                )
                              }
                            >
                              <Minus className="size-3" />
                            </button>
                            <span>{line.quantity}개</span>
                            <button
                              type="button"
                              aria-label="더하기"
                              onClick={() =>
                                update(
                                  items.map((i) =>
                                    i.productId === line.productId ? { ...i, quantity: Math.min(20, i.quantity + 1) } : i,
                                  ),
                                )
                              }
                            >
                              <Plus className="size-3" />
                            </button>
                          </div>
                          <strong className="cx-sub">{formatKRW(line.subtotal)}</strong>
                          <button
                            type="button"
                            className="cx-del"
                            aria-label="빼기"
                            onClick={() => update(items.filter((i) => i.productId !== line.productId))}
                          >
                            <X className="size-3.5" />
                          </button>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  )}
                </div>

                <aside className="cx-sum">
                  <dl className="cx-rows">
                    <div>
                      <dt>상품 금액</dt>
                      <dd>{formatKRW(total)}</dd>
                    </div>
                    <div>
                      <dt>등급 할인</dt>
                      <dd className="is-muted">
                        {tier && tier.discountPercent > 0 ? `${tier.name} ${tier.discountPercent}% 적용됨` : "없음"}
                      </dd>
                    </div>
                  </dl>
                  <form
                    className="cx-coupon"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void applyCoupon();
                    }}
                  >
                    <input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="쿠폰 코드"
                      maxLength={40}
                      disabled={Boolean(coupon)}
                    />
                    {coupon ? (
                      <button type="button" onClick={() => { setCoupon(null); setCouponInput(""); }}>
                        취소
                      </button>
                    ) : (
                      <button type="submit" disabled={!couponInput.trim() || couponBusy}>
                        적용
                      </button>
                    )}
                  </form>
                  {coupon ? (
                    <p className="cx-coupon-ok">
                      {coupon.code} 쿠폰으로 {coupon.discountPercent}% 할인돼요 (-{formatKRW(total - payTotal)})
                    </p>
                  ) : null}
                  <dl className="cx-rows is-sep">
                    <div>
                      <dt>결제 금액</dt>
                      <dd className="is-strong">{formatKRW(payTotal)}</dd>
                    </div>
                    <div>
                      <dt>내 잔액</dt>
                      <dd>{formatKRW(userPoints)}</dd>
                    </div>
                  </dl>
                  <dl className="cx-rows is-sep">
                    <div>
                      <dt>구매 후 잔액</dt>
                      <dd className={`is-big ${userPoints - payTotal < 0 ? "is-neg" : ""}`}>{formatKRW(userPoints - payTotal)}</dd>
                    </div>
                  </dl>

                  <div className="cx-agree">
                    <label className="cx-check is-all">
                      <input
                        type="checkbox"
                        checked={agreeTerms && agreePrivacy}
                        onChange={(e) => {
                          setAgreeTerms(e.target.checked);
                          setAgreePrivacy(e.target.checked);
                          if (e.target.checked) setError(null);
                        }}
                      />
                      <span>모두 동의해요</span>
                    </label>
                    <label className="cx-check">
                      <input type="checkbox" checked={agreeTerms} onChange={(e) => setAgreeTerms(e.target.checked)} />
                      <em>필수</em>
                      <span>이용약관에 동의해요</span>
                      <a href="/terms" target="_blank" rel="noopener noreferrer">
                        보기
                      </a>
                    </label>
                    <label className="cx-check">
                      <input type="checkbox" checked={agreePrivacy} onChange={(e) => setAgreePrivacy(e.target.checked)} />
                      <em>필수</em>
                      <span>개인정보 처리방침에 동의해요</span>
                      <a href="/privacy" target="_blank" rel="noopener noreferrer">
                        보기
                      </a>
                    </label>
                    <p className="cx-fine">디지털 상품은 받은 뒤에는 환불이 어려워요. 자세한 내용은 이용약관을 확인해 주세요.</p>
                  </div>

                  {error && <p className="cx-error">{error}</p>}
                  <motion.button
                    type="button"
                    disabled={busy || !lines.length || !agree || payTotal > userPoints}
                    onClick={() => void checkout()}
                    whileTap={{ scale: 0.98 }}
                    className="cx-buy"
                  >
                    {busy ? "결제 중…" : payTotal > userPoints ? "포인트 부족" : `${formatKRW(payTotal)} 구매하기`}
                  </motion.button>
                  <p className="cx-hint">{agree ? "포인트로 바로 결제돼요." : "약관에 동의하면 구매할 수 있어요."}</p>
                </aside>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>,
            document.body,
          )
        : null}
    </>
  );
}

function kindOf(p: ProductWithStock) {
  if (p.productKind === "mc_account") return "계정";
  if (p.productKind === "mc_cape") return "망토";
  return p.category || "상품";
}

function unitOf(p: ProductWithStock) {
  return p.productKind === "mc_account" ? "계정" : p.productKind === "mc_cape" ? "코드" : "수량";
}

export function addToCart(shopSlug: string, productId: string, quantity = 1) {
  const items = loadCart(shopSlug);
  const idx = items.findIndex((i) => i.productId === productId);
  if (idx >= 0) {
    items[idx]!.quantity = Math.min(20, items[idx]!.quantity + quantity);
  } else {
    items.push({ productId, quantity });
  }
  saveCart(shopSlug, items);
  emitCartAdd({ quantity });
  return items;
}
