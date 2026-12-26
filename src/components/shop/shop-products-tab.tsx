"use client";

import { AnimatedNumber } from "@/components/ui/animated-number";
import { ArrowDownUp, Check, Copy, Crown, Search, Gem, Handshake, LayoutGrid, Plus, Star, Tag, Trophy, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { MC_RESALE_CATEGORY, mcAccountCategory } from "@/lib/mc-account";
import { ResaleRequestModal } from "./resale-request-modal";
import type { ProductWithStock, ShopEvent, ShopTier, StockStatus } from "@/lib/types";
import { calcProductPrice } from "@/lib/pricing";
import { formatKRW } from "@/lib/utils";
import { shopPath, useShopBase } from "@/lib/shop-nav";
import { PanelPrimaryBtn } from "@/components/admin/admin-panel-ui";
import { McAccountCard } from "./mc-account-card";
import { MfaGroupCard } from "./mfa-group-card";
import { CapeGallery, type CapeStock } from "@/components/capes/cape-gallery";
import { VoxelCube } from "./brand";
import { CapeFilter } from "./cape-filter";

export type ProductSort = "default" | "price_asc" | "price_desc" | "popular";
export type ProductSection = "general" | "mc_account" | "mc_cape";
export type ShopListingSummary = { rating: number | null; reviewCount: number; sold: number };

const SECTIONS: { id: ProductSection; label: string; short: string }[] = [
  { id: "mc_account", label: "마인크래프트 계정", short: "마크 계정" },
  { id: "mc_cape", label: "마인크래프트 망토", short: "마크 망토" },
  { id: "general", label: "기타상품", short: "기타상품" },
];

const MC_TAB_ICON: Record<string, LucideIcon> = {
  all: LayoutGrid,
  "일반 계정": Tag,
  "OG 계정": Crown,
  Minecon: Trophy,
  Hypixel: Star,
  대리판매: Handshake,
  기타: Gem,
};

export function ShopProductsTab({
  products,
  eventByProduct,
  filteredProducts: matchedProducts,
  productQuery,
  productCategory,
  productSort,
  productCategories,
  productSection,
  sectionCounts,
  onSectionChange,
  shopName,
  salesCounts,
  shopSummary,
  liveStock,
  wishlistIds,
  tier,
  onQueryChange,
  onCategoryChange,
  onSortChange,
  onToggleWishlist,
  userPoints,
  buyBusyId,
  purchaseCode,
  purchasePending,
  purchaseError,
  copiedPurchase,
  onBuy,
  onCopyCode,
  onAddToCart,
  onGift,
  shopSlug,
}: {
  shopSlug: string;
  products: ProductWithStock[];
  eventByProduct: Map<string, ShopEvent>;
  filteredProducts: ProductWithStock[];
  productQuery: string;
  productCategory: string;
  productSort: ProductSort;
  productCategories: string[];
  productSection: ProductSection;
  sectionCounts: Record<ProductSection, number>;
  onSectionChange: (v: ProductSection) => void;
  shopName: string;
  salesCounts: Record<string, number>;
  shopSummary: ShopListingSummary | null;
  liveStock: Record<string, { count: number; status: StockStatus }>;
  wishlistIds: Set<string>;
  tier: ShopTier | null;
  onQueryChange: (v: string) => void;
  onCategoryChange: (v: string) => void;
  onSortChange: (v: ProductSort) => void;
  onToggleWishlist: (productId: string) => void;
  userPoints: number;
  buyBusyId: string | null;
  purchaseCode: string | null;
  purchasePending?: boolean;
  purchaseError: string | null;
  copiedPurchase: boolean;
  onBuy: (productId: string, name: string) => void;
  onCopyCode: () => void;
  onAddToCart?: (productId: string) => void;
  onGift?: (productId: string) => void;
}) {
  const base = useShopBase();
  const [resaleOpen, setResaleOpen] = useState(false);
  const mcCounts: Record<string, number> = { all: 0 };
  if (productSection === "mc_account") {
    for (const p of products) {
      if (p.productKind !== "mc_account") continue;
      if (!p.mcGroup && (liveStock[p.id]?.status ?? p.stockStatus) === "sold_out") continue;
      mcCounts.all += 1;
      const c = mcAccountCategory(p.category, productCategories.filter((x) => x !== "all"));
      mcCounts[c] = (mcCounts[c] ?? 0) + 1;
    }
  }
  const isSoldOut = (p: ProductWithStock) => (liveStock[p.id]?.status ?? p.stockStatus) === "sold_out";
  // 망토로 찾기: 지금 고른 분류에서 판매 중인 계정이 가진 망토만 센다
  const [capePick, setCapePick] = useState<string | null>(null);
  const capeCounts = new Map<string, number>();
  let capeTotal = 0;
  if (productSection === "mc_account") {
    for (const p of matchedProducts) {
      if (isSoldOut(p)) continue;
      capeTotal += 1;
      for (const c of new Set(p.mcCapes ?? [])) capeCounts.set(c, (capeCounts.get(c) ?? 0) + 1);
    }
  }
  const cape = productSection === "mc_account" ? capePick : null;
  const filteredProducts = cape ? matchedProducts.filter((p) => p.mcCapes?.includes(cape)) : matchedProducts;
  // MFA 상품으로 묶인 계정은 개별 카드 대신 묶음 카드 하나로 보여 준다
  const groupMc = productSection === "mc_account" ? filteredProducts.filter((p) => p.mcGroup && !isSoldOut(p)) : [];
  const onSaleMc = filteredProducts.filter((p) => !isSoldOut(p) && !(productSection === "mc_account" && p.mcGroup));
  // 마크 계정은 팔리면 목록에서 뺀다 (MFA 상품으로 묶인 계정만 Sold 에 남긴다)
  const soldMc = filteredProducts.filter((p) => isSoldOut(p) && (p.productKind !== "mc_account" || p.mcGroup));
  const capeStock: CapeStock = {};
  for (const p of products) {
    if (p.productKind !== "mc_cape" || !p.capeType) continue;
    const live = liveStock[p.id];
    const count = live?.count ?? p.availableCount;
    capeStock[p.capeType] = { count, price: calcProductPrice(p, tier, eventByProduct.get(p.id) ?? null).finalPrice, href: shopPath(base, `/product/${p.slug}`) };
  }

  const renderCard = (p: ProductWithStock, idx: number) => {
    const ev = eventByProduct.get(p.id);
    const live = liveStock[p.id];
    const stockStatus = live?.status ?? p.stockStatus;
    const { finalPrice, totalDiscountPercent } = calcProductPrice(p, tier, ev ?? null);
    return (
      <McAccountCard
        key={p.id}
        product={p}
        index={idx}
        shopName={shopName}
        priceText={finalPrice.toLocaleString("ko-KR")}
        originalPriceText={totalDiscountPercent > 0 ? p.price.toLocaleString("ko-KR") : null}
        discountPercent={totalDiscountPercent}
        stockStatus={stockStatus}
        sold={shopSummary?.sold ?? salesCounts[p.id] ?? 0}
        rating={shopSummary?.rating ?? null}
        wishlisted={wishlistIds.has(p.id)}
        onToggleWishlist={() => onToggleWishlist(p.id)}
        onAddToCart={() => onAddToCart?.(p.id)}
        onGift={onGift ? () => onGift(p.id) : undefined}
      />
    );
  };
  // 필터·검색이 없을 때만 보여 주는 진열: 실제 판매량 · 실제 할인만 쓴다
  const browsing = !cape && !productQuery.trim() && productCategory === "all";
  const popular = browsing
    ? onSaleMc.filter((p) => (salesCounts[p.id] ?? 0) > 0).sort((a, b) => (salesCounts[b.id] ?? 0) - (salesCounts[a.id] ?? 0)).slice(0, 4)
    : [];
  const onDeal = browsing
    ? onSaleMc.filter((p) => calcProductPrice(p, tier, eventByProduct.get(p.id) ?? null).totalDiscountPercent > 0).slice(0, 4)
    : [];

  return (
    <div className="sp-root">
      <section className="sp-hero">
        <div className="sp-hero-body">
          <p className="sp-hero-eyebrow">
            <span aria-hidden />
            {shopName} 스토어
          </p>
          <h2>필요한 계정과 아이템을 한곳에서</h2>
          <p className="sp-hero-lead">포인트로 바로 결제하고, 구매한 상품은 이용 내역에서 언제든 다시 확인해요.</p>
          <dl className="sp-hero-stats">
            <div>
              <dt>보유 포인트</dt>
              <dd><AnimatedNumber value={userPoints} format={formatKRW} /></dd>
            </div>
            <div>
              <dt>찜한 상품</dt>
              <dd><AnimatedNumber value={wishlistIds.size} />개</dd>
            </div>
            <div>
              <dt>전체 상품</dt>
              <dd><AnimatedNumber value={products.length} />개</dd>
            </div>
          </dl>
        </div>
        <span className="sp-hero-vox" aria-hidden>
          <VoxelCube tone="lilac" size={58} className="sv-1" />
          <VoxelCube tone="violet" size={58} className="sv-2" />
          <VoxelCube tone="violet" size={58} className="sv-3" />
          <VoxelCube tone="ink" size={58} className="sv-4" />
          <VoxelCube tone="mint" size={30} className="sv-5" />
        </span>
      </section>

      {purchasePending ? (
        <div className="sp-notice">
          <p className="text-sm font-semibold text-amber-200">지급대기</p>
          <p className="mt-2 text-sm text-neutral-300">
            {purchaseCode || "관리자가 확인 후 수동으로 지급합니다."}
          </p>
        </div>
      ) : purchaseCode ? (
        <div className="sp-notice">
          <p className="text-sm font-semibold text-white">상품 발급 완료</p>
          <code className="mt-3 block break-all font-mono text-sm text-white">
            {purchaseCode}
          </code>
          <PanelPrimaryBtn className="mt-4 px-5 py-2 text-sm" onClick={onCopyCode}>
            {copiedPurchase ? (
              <>
                <Check className="size-4" /> 복사됨
              </>
            ) : (
              <>
                <Copy className="size-4" /> 복사하기
              </>
            )}
          </PanelPrimaryBtn>
        </div>
      ) : null}

      {purchaseError ? <p className="text-sm text-red-400">{purchaseError}</p> : null}

      <div className="sp-panel">
        <nav className="sp-tabs" role="tablist">
          {SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={productSection === sec.id}
              onClick={() => onSectionChange(sec.id)}
              className={`sp-tab ${productSection === sec.id ? "is-on" : ""}`}
            >
              <span className="sm:hidden">{sec.short}</span>
              <span className="hidden sm:inline">{sec.label}</span>
              <em>{sectionCounts[sec.id]}</em>
            </button>
          ))}
        </nav>
        <div className="sp-panel-body">
        {productSection === "mc_cape" ? (
          <CapeGallery
            stock={capeStock}
            renderCard={(cape, open, idx) => {
              const p = products.find((x) => x.productKind === "mc_cape" && x.capeType === cape.type);
              const stub = {
                id: `cape-${cape.type}`,
                slug: "",
                name: `${cape.title} 망토`,
                price: 0,
                productKind: "mc_cape",
                capeType: cape.type,
                availableCount: 0,
                stockStatus: "sold_out",
                createdAt: new Date().toISOString(),
                tags: [],
              } as unknown as ProductWithStock;
              const prod = p ?? stub;
              const live = p ? liveStock[p.id] : undefined;
              const stockStatus = p ? (live?.status ?? p.stockStatus) : "sold_out";
              const { finalPrice, totalDiscountPercent } = p
                ? calcProductPrice(p, tier, eventByProduct.get(p.id) ?? null)
                : { finalPrice: 0, totalDiscountPercent: 0 };
              return (
                <McAccountCard
                  key={cape.type}
                  product={{ ...prod, name: `${cape.title} 망토` }}
                  index={idx}
                  shopName={shopName}
                  priceText={p ? finalPrice.toLocaleString("ko-KR") : "-"}
                  originalPriceText={p && totalDiscountPercent > 0 ? p.price.toLocaleString("ko-KR") : null}
                  discountPercent={totalDiscountPercent}
                  stockStatus={stockStatus}
                  sold={p ? (shopSummary?.sold ?? salesCounts[p.id] ?? 0) : 0}
                  rating={shopSummary?.rating ?? null}
                  wishlisted={p ? wishlistIds.has(p.id) : false}
                  onToggleWishlist={() => p && onToggleWishlist(p.id)}
                  onAddToCart={() => p && onAddToCart?.(p.id)}
                  onGift={p && onGift ? () => onGift(p.id) : undefined}
                  onView={open}
                />
              );
            }}
          />
        ) : (
        <>
        {productSection === "mc_account" ? (
          <div className="sp-chip-row">
            <div className="sp-chips">
            {productCategories.map((c) => {
              const Icon = MC_TAB_ICON[c] ?? Tag;
              const on = productCategory === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => onCategoryChange(c)}
                  className={`sp-chip ${on ? "is-on" : ""}`}
                >
                  <Icon className="size-3.5" />
                  {c === "all" ? "전체" : c}
                  <em>{mcCounts[c] ?? 0}</em>
                </button>
              );
            })}
            </div>
            <CapeFilter counts={capeCounts} total={capeTotal} value={capePick} onChange={setCapePick} />
            {productCategory === MC_RESALE_CATEGORY ? (
              <button
                type="button"
                onClick={() => setResaleOpen(true)}
                className="sp-resale-btn"
              >
                <Plus className="size-4" /> 대리판매 등록
              </button>
            ) : null}
          </div>
        ) : null}
        {resaleOpen ? (
          <ResaleRequestModal
            shopSlug={shopSlug}
            types={productCategories.filter((x) => x !== "all" && x !== MC_RESALE_CATEGORY)}
            onClose={() => setResaleOpen(false)}
          />
        ) : null}
        {productSection !== "mc_account" && productCategories.length > 1 ? (
          <div className="sp-chip-row">
            <div className="sp-chips">
              {productCategories.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onCategoryChange(c)}
                  className={`sp-chip ${productCategory === c ? "is-on" : ""}`}
                >
                  {c === "all" ? "전체" : c}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="sp-toolbar">
          <label className="sp-search">
            <Search className="size-4" />
            <input value={productQuery} onChange={(e) => onQueryChange(e.target.value)} placeholder="상품 이름으로 검색" />
          </label>
          <label className="sp-sort">
            <ArrowDownUp className="size-3.5" />
            <select value={productSort} onChange={(e) => onSortChange(e.target.value as ProductSort)}>
              <option value="default">기본순</option>
              <option value="price_asc">가격 낮은순</option>
              <option value="price_desc">가격 높은순</option>
              <option value="popular">인기순</option>
            </select>
          </label>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="sp-empty">
            <Search className="size-5" />
            <p>{cape ? "이 망토를 가진 계정이 지금은 없어요" : "검색 결과가 없어요"}</p>
            {cape ? (
              <button type="button" className="dc-more" onClick={() => setCapePick(null)}>
                망토 선택 풀기
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {popular.length > 0 ? (
              <section className="sp-feature">
                <header className="sp-group-head">
                  <h3>많이 팔린 상품</h3>
                  <em>인기</em>
                </header>
                <ul className="sp-grid">{popular.map((p, i) => renderCard(p, i))}</ul>
              </section>
            ) : null}
            {onDeal.length > 0 ? (
              <section className="sp-feature">
                <header className="sp-group-head">
                  <h3>지금 할인 중</h3>
                  <em className="is-sale">SALE</em>
                </header>
                <ul className="sp-grid">{onDeal.map((p, i) => renderCard(p, i))}</ul>
              </section>
            ) : null}
            {[
              { key: "on", title: popular.length || onDeal.length ? "전체 상품" : "판매중", list: onSaleMc, show: onSaleMc.length + groupMc.length },
              { key: "sold", title: "판매완료", list: soldMc, show: soldMc.length },
            ].map((grp) =>
              grp.show === 0 ? null : (
                <section key={grp.key} className="sp-group">
                  <header className="sp-group-head">
                    <h3>{grp.title}</h3>
                    <em>{grp.show}</em>
                  </header>
                  <ul className="sp-grid">
                    {grp.key === "on" && groupMc.length ? (
                      <MfaGroupCard products={groupMc} priceOf={(p) => calcProductPrice(p, tier, eventByProduct.get(p.id) ?? null).finalPrice} />
                    ) : null}
                    {grp.list.map((p, idx) => {
                      const ev = eventByProduct.get(p.id);
                      const live = liveStock[p.id];
                      const stockStatus = live?.status ?? p.stockStatus;
                      const { finalPrice, totalDiscountPercent } = calcProductPrice(p, tier, ev ?? null);
                      return (
                        <McAccountCard
                          key={p.id}
                          product={p}
                          index={idx}
                          shopName={shopName}
                          priceText={finalPrice.toLocaleString("ko-KR")}
                          originalPriceText={totalDiscountPercent > 0 ? p.price.toLocaleString("ko-KR") : null}
                          discountPercent={totalDiscountPercent}
                          stockStatus={stockStatus}
                          sold={shopSummary?.sold ?? salesCounts[p.id] ?? 0}
                          rating={shopSummary?.rating ?? null}
                          wishlisted={wishlistIds.has(p.id)}
                          onToggleWishlist={() => onToggleWishlist(p.id)}
                          onAddToCart={() => onAddToCart?.(p.id)}
                          onGift={onGift ? () => onGift(p.id) : undefined}
                        />
                      );
                    })}
                  </ul>
                </section>
              ),
            )}
          </>
        )}
        </>
        )}
        </div>
      </div>
    </div>
  );
}
