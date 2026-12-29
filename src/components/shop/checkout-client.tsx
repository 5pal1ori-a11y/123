"use client";

import { pendingText } from "@/lib/pending-text";
import { useTierDiscount } from "@/components/shop/use-tier-discount";
import { DeliveredCodes, parseDelivered } from "./delivered-code";
import { useDarkTheme } from "./dash-theme";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { GeoPlaceholder } from "@/components/shop/geo";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Copy, Loader2, MessageSquarePlus } from "lucide-react";
import type { ProductWithStock } from "@/lib/types";
import { formatKRW } from "@/lib/utils";
import { productDiscountPercent } from "@/lib/pricing";
import { shopHeaders } from "@/lib/shop-client";
import { shopPath, useShopBase } from "@/lib/shop-nav";
import { useShopUser } from "@/components/shop/user-context";
import { UserAuthPanel } from "@/components/shop/user-auth-panel";
import { TERMS_REQUIRED_MESSAGE, TermsConsent } from "@/components/shop/terms-consent";
import { placeholderFor } from "@/lib/buyer-input";

type OrderPayload = { id?: string; dispensedCode: string | null; orderUuid?: string; status?: string; kk?: unknown };

export function CheckoutClient({
  product,
  shopSlug,
  quantity: initialQty,
  eventDiscountPercent = 0,
}: {
  product: ProductWithStock;
  shopSlug: string;
  quantity: number;
  eventDiscountPercent?: number;
}) {
  useDarkTheme();
  const router = useRouter();
  const base = useShopBase();
  const { user, loading: userLoading, refresh } = useShopUser();
  const [qty] = useState(Math.max(1, Math.min(initialQty, product.availableCount || 1)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewBody, setReviewBody] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewDone, setReviewDone] = useState(false);

  async function submitReview() {
    if (!orderId) return;
    setReviewBusy(true);
    setReviewError(null);
    try {
      const res = await fetch("/api/user/review", {
        method: "POST",
        credentials: "include",
        headers: { ...shopHeaders(shopSlug), "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, body: reviewBody.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "후기를 등록하지 못했어요.");
      setReviewDone(true);
      setReviewOpen(false);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : "후기를 등록하지 못했어요.");
    } finally {
      setReviewBusy(false);
    }
  }
  const [copied, setCopied] = useState(false);
  const [agree, setAgree] = useState(false);
  /** 서버부스트 → 서버 초대 링크, 유튜브 프리미엄 → 이메일 처럼 구매할 때 받는 정보 */
  const [extra, setExtra] = useState("");
  const needExtra = Boolean(product.buyerInput);
  const extraMissing = needExtra && !extra.trim();

  const { tierDiscount, tierName } = useTierDiscount(shopSlug);
  const discount = Math.max(0, Math.min(90, eventDiscountPercent + productDiscountPercent(product) + tierDiscount));
  const unit = discount > 0 ? Math.round(product.price * (1 - discount / 100)) : product.price;
  const total = unit * qty;
  const soldOut = product.stockStatus === "sold_out" || product.availableCount < qty;

  const imageUrl = useMemo(
    () => (product.thumbnail?.trim() ? product.thumbnail.trim() : null),
    [product.thumbnail],
  );

  function normalizeError(msg: string) {
    if (/unauthorized/i.test(msg)) return "로그인이 필요해요. 다시 로그인해 주세요.";
    if (/cross-origin/i.test(msg)) return "보안 검증에 실패했어요. 페이지를 새로고침 후 다시 시도해 주세요.";
    return msg;
  }

  async function payWithPoints() {
    if (!user) return;
    if (!agree) {
      setError(TERMS_REQUIRED_MESSAGE);
      return;
    }
    if (extraMissing) {
      setError(`${product.buyerInput!.label}을(를) 넣어 주세요.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const buyerInputs = needExtra ? { [product.id]: extra.trim() } : undefined;
      const body =
        qty === 1
          ? { productId: product.id, agreeTerms: true, buyerInputs }
          : { items: [{ productId: product.id, quantity: qty }], agreeTerms: true, buyerInputs };

      const res = await fetch("/api/purchase/points", {
        method: "POST",
        credentials: "include",
        headers: { ...shopHeaders(shopSlug), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        orders?: OrderPayload[];
        order?: OrderPayload | null;
      };
      if (!res.ok) throw new Error(normalizeError(data.error ?? "결제 실패"));

      const orders: OrderPayload[] =
        data.orders && data.orders.length > 0
          ? data.orders
          : data.order
            ? [data.order]
            : [];
      if (orders.length === 0) throw new Error("결제 응답이 비어 있어요. 다시 시도해 주세요.");

      const got = orders
        .map((o) => o.dispensedCode)
        .filter((c): c is string => Boolean(c?.trim()));
      setCodes(got);
      setPending(pendingText(orders));
      setOrderId(orders.find((o) => o.id)?.id ?? null);
      setDone(true);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "결제 실패");
    } finally {
      setBusy(false);
    }
  }

  async function payWithTransfer() {
    if (!user?.email) {
      setError("로그인 후 이용하거나, 마이페이지에서 구매해 주세요.");
      return;
    }
    if (!agree) {
      setError(TERMS_REQUIRED_MESSAGE);
      return;
    }
    if (extraMissing) {
      setError(`${product.buyerInput!.label}을(를) 넣어 주세요.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const createRes = await fetch("/api/orders", {
        method: "POST",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({
          productId: product.id,
          buyerEmail: user.email,
          paymentMethod: "transfer",
          quantity: qty,
          agreeTerms: true,
          buyerInputs: needExtra ? { [product.id]: extra.trim() } : undefined,
        }),
      });
      const created = await createRes.json();
      if (!createRes.ok) throw new Error(created.error ?? "주문 생성 실패");
      if (created.accessToken && created.order?.orderUuid) {
        sessionStorage.setItem(`vendix-order-${created.order.orderUuid}`, created.accessToken);
      }
      router.push(shopPath(base, `/payment/${created.order.orderUuid}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "주문 실패");
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="ck-screen ux mfa-light">
        <div className="ck-wrap">
          <p className="ck-eyebrow">주문 완료</p>
          <h1 className="ck-title">구매가 완료됐어요</h1>
          <p className="ck-sub">{codes.length > 0 ? `${codes.length}개 상품이 발급됐어요` : "주문이 접수됐어요"}</p>
          {pending ? <p className="ck-sub">{pending}</p> : null}

          {codes.length > 0 ? (
            <section className="ck-section">
              <header className="ck-head">
                <h2>발급 코드</h2>
                <i aria-hidden />
                <button
                  type="button"
                  className="ck-text-btn"
                  onClick={() => {
                    void navigator.clipboard.writeText(codes.flatMap((c) => parseDelivered(c).map((x) => x.code)).join("\n")).then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    });
                  }}
                >
                  {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copied ? "복사됨" : "전체 복사"}
                </button>
              </header>
              <div className="ck-codes">
                {codes.map((c) => (
                  <DeliveredCodes key={c} raw={c} />
                ))}
              </div>
            </section>
          ) : null}

          <div className="ck-cta">
            <Link href={shopPath(base, "/dashboard?tab=history")} className="ck-primary">
              구매 내역 보기
            </Link>
            <Link href={shopPath(base, "/dashboard?tab=products")} className="ck-text-btn">
              쇼핑 계속하기 <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {orderId ? (
            <section className="ck-section">
              <header className="ck-head">
                <h2>후기</h2>
                <i aria-hidden />
              </header>
              {reviewDone ? (
                <p className="py-4 text-sm text-emerald-400">후기를 등록했어요. 감사합니다!</p>
              ) : reviewOpen ? (
                <div className="space-y-3 pt-3">
                  <textarea
                    value={reviewBody}
                    onChange={(e) => setReviewBody(e.target.value.slice(0, 500))}
                    rows={3}
                    autoFocus
                    placeholder="제품에 대한 솔직한 후기를 남겨주세요. (5자 이상)"
                    className="ck-field resize-y py-3"
                  />
                  {reviewError ? <p className="text-xs text-red-400">{reviewError}</p> : null}
                  <div className="flex items-center gap-5">
                    <button
                      type="button"
                      disabled={reviewBusy || reviewBody.trim().length < 5}
                      onClick={() => void submitReview()}
                      className="ck-primary flex-1"
                    >
                      {reviewBusy ? "등록 중…" : "후기 등록"}
                    </button>
                    <button type="button" onClick={() => setReviewOpen(false)} className="ck-text-btn">
                      취소
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setReviewOpen(true)} className="ck-row-btn">
                  <MessageSquarePlus className="size-4" />
                  <span>후기 바로 작성하기</span>
                  <ArrowRight className="ml-auto size-4" />
                </button>
              )}
            </section>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="ck-screen ux mfa-light">
      <header className="ck-topbar">
        <Link href={shopPath(base, `/product/${product.slug}`)} className="ck-back" aria-label="뒤로">
          <ArrowLeft className="size-4" />
        </Link>
        <span>주문 / 결제</span>
        <span className="size-9" aria-hidden />
      </header>

      <div className="ck-wrap">
        <p className="ck-eyebrow">Checkout</p>
        <h1 className="ck-title">주문 확인</h1>

        <section className="ck-section">
          <header className="ck-head">
            <h2>주문 상품</h2>
            <i aria-hidden />
          </header>
          <div className="ck-item">
            <div className="ck-item-media">
              {imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imageUrl} alt="" referrerPolicy="no-referrer" />
              ) : (
                <GeoPlaceholder seed={product.id} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="ck-item-cat">{product.category}</p>
              <p className="ck-item-name">{product.name}</p>
              <p className="ck-item-qty">
                {formatKRW(unit)} · {qty}개
              </p>
            </div>
          </div>
        </section>

        <section className="ck-section">
          <header className="ck-head">
            <h2>결제 금액</h2>
            <i aria-hidden />
          </header>
          <dl className="ck-rows">
            <Row label="상품금액" value={formatKRW(unit * qty)} />
            {discount > 0 ? <Row label={tierName ? `할인 (${tierName} 등급 포함)` : "할인"} value={`-${discount}%`} accent /> : null}
            {user ? <Row label="보유 포인트" value={formatKRW(user.points)} /> : null}
            <Row label="총 결제금액" value={<AnimatedNumber value={total} format={formatKRW} intro={false} />} bold />
          </dl>
        </section>

        {userLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="size-5 animate-spin text-neutral-500" />
          </div>
        ) : !user ? (
          <section className="ck-section">
            <header className="ck-head">
              <h2>로그인</h2>
              <i aria-hidden />
            </header>
            <p className="pb-4 pt-3 text-sm text-neutral-500">결제하려면 로그인해 주세요.</p>
            <UserAuthPanel shopSlug={shopSlug} />
          </section>
        ) : (
          <>
            {product.buyerInput ? (
              <section className="ck-section">
                <header className="ck-head">
                  <h2>
                    {product.buyerInput.label} <span className="text-rose-400">*</span>
                  </h2>
                  <i aria-hidden />
                </header>
                <input
                  value={extra}
                  onChange={(e) => setExtra(e.target.value)}
                  type={product.buyerInput.kind === "email" ? "email" : product.buyerInput.kind === "url" ? "url" : "text"}
                  inputMode={product.buyerInput.kind === "email" ? "email" : product.buyerInput.kind === "url" ? "url" : "text"}
                  placeholder={placeholderFor(product.buyerInput)}
                  maxLength={300}
                  className="ck-field h-14"
                />
                <p className="pt-2 text-xs text-neutral-500">구매 후 이 정보로 처리해 드려요. 정확하게 적어 주세요.</p>
              </section>
            ) : null}

            <div className="ck-pay">
              {error ? <p key={error} className="ux-feedback is-err text-sm text-red-400">{error}</p> : null}
              {soldOut ? (
                <p className="border-l-2 border-red-500 pl-3 text-sm text-red-300">
                  재고가 부족해요. 수량을 줄이거나 다른 상품을 선택해 주세요.
                </p>
              ) : null}
              <TermsConsent
                checked={agree}
                onChange={(v) => {
                  setAgree(v);
                  if (v) setError(null);
                }}
                className="text-neutral-300"
              />
              <button
                type="button"
                disabled={busy || soldOut || !agree || extraMissing || user.points < total}
                onClick={() => void payWithPoints()}
                className="ck-primary w-full"
              >
                {busy ? <Loader2 className="size-4 animate-spin" /> : null}
                {user.points < total ? "포인트 부족" : `포인트로 ${formatKRW(total)} 결제`}
              </button>
              <button
                type="button"
                disabled={busy || soldOut || !agree}
                onClick={() => void payWithTransfer()}
                className="ck-text-btn mx-auto"
              >
                계좌이체로 결제하기 <ArrowRight className="size-3.5" />
              </button>
              <p className="ck-note">바로구매는 이 결제 화면에서만 확정됩니다.</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Row({ label, value, bold, accent }: { label: string; value: React.ReactNode; bold?: boolean; accent?: boolean }) {
  return (
    <div className={`ck-row ${bold ? "is-total" : ""}`}>
      <dt>{label}</dt>
      <dd className={accent ? "text-rose-400" : undefined}>{value}</dd>
    </div>
  );
}
