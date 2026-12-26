"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Rocket, Sparkles, Shuffle } from "lucide-react";
import type { DecoItem } from "@/lib/deco-shop";
import { calcProductPrice } from "@/lib/pricing";
import { shopHeaders } from "@/lib/shop-client";
import { shopPath, useShopBase } from "@/lib/shop-nav";
import type { ProductWithStock, ShopEvent, ShopTier } from "@/lib/types";
import { formatKRW } from "@/lib/utils";

export type DiscordGoodsKind = "nitro" | "boost" | "rdeco";

/** 자동지급 상품은 id 앞부분이 정해져 있다 (store.ts 에서 한 번만 만든다) */
const PREFIX: Record<DiscordGoodsKind, string> = { nitro: "prod_kknitro", boost: "prod_kkboost", rdeco: "prod_kkrdeco" };
const RDECO_CATEGORY: Record<string, string> = { "random-deco": "deco", "random-nameplate": "nameplate", "random-profile": "profile", "random-frame": "frame" };

const sizeOf = (p: ProductWithStock) => Number(/(\d+)개/.exec(p.name)?.[1] ?? 0);

/** 니트로 · 서버부스트 · 랜덤 장식 — 종류를 고르면 상품 상세(정보 입력 · 결제)로 이어진다 */
export function UserDiscordGoodsTab({
  kind,
  shopSlug,
  products,
  tier,
  eventByProduct,
}: {
  kind: DiscordGoodsKind;
  shopSlug: string;
  products: ProductWithStock[];
  tier: ShopTier | null;
  eventByProduct: Map<string, ShopEvent>;
}) {
  const base = useShopBase();
  const list = useMemo(() => {
    const mine = products.filter((p) => p.id.startsWith(PREFIX[kind]));
    return kind === "boost" ? mine.sort((a, b) => sizeOf(a) - sizeOf(b)) : mine.sort((a, b) => Object.keys(RDECO_CATEGORY).indexOf(a.slug) - Object.keys(RDECO_CATEGORY).indexOf(b.slug));
  }, [products, kind]);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = list.find((p) => p.id === pickedId) ?? list[0] ?? null;

  if (!picked) {
    return (
      <div className="vf-empty">
        <p>지금은 판매하는 상품이 없어요.</p>
      </div>
    );
  }
  const priceOf = (p: ProductWithStock) => calcProductPrice(p, tier, eventByProduct.get(p.id) ?? null);
  const soldOut = picked.stockStatus === "sold_out";
  const price = priceOf(picked);

  return (
    <div className="dg-wrap">
      <section className="dg-pick">
        {kind === "rdeco" ? <RandomSamples shopSlug={shopSlug} category={RDECO_CATEGORY[picked.slug] ?? "deco"} /> : null}
        {list.length > 1 || kind === "boost" ? (
          <>
            <h2>{kind === "boost" ? "부스트 개수" : "받을 장식 종류"}</h2>
            <ul className={`dg-opts is-${kind}`}>
              {list.map((p) => {
                const on = p.id === picked.id;
                const out = p.stockStatus === "sold_out";
                return (
                  <li key={p.id}>
                    <button type="button" className={on ? "is-on" : ""} aria-pressed={on} onClick={() => setPickedId(p.id)}>
                      <b>{kind === "boost" ? `${sizeOf(p)}개` : p.name.replace(/^랜덤 장식$/, "프로필 장식").replace(/^랜덤 /, "")}</b>
                      <span>{out ? "품절" : formatKRW(priceOf(p).finalPrice)}</span>
                      {on ? <Check className="size-4" aria-hidden /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <div className="dg-one">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {picked.thumbnail ? <img src={picked.thumbnail} alt="" /> : <Sparkles className="size-10" aria-hidden />}
            <b>{picked.name}</b>
          </div>
        )}
      </section>

      <section className="dg-buy">
        <span className="dg-ico" aria-hidden>
          {kind === "boost" ? <Rocket className="size-5" /> : kind === "nitro" ? <Sparkles className="size-5" /> : <Shuffle className="size-5" />}
        </span>
        <h3>{picked.name}</h3>
        <p className="dg-price">
          {price.totalDiscountPercent > 0 ? <s>{formatKRW(picked.price)}</s> : null}
          <strong>{formatKRW(price.finalPrice)}</strong>
        </p>
        <p className="dg-desc">{picked.description}</p>
        {soldOut ? (
          <button type="button" className="dc-buy" disabled>
            품절
          </button>
        ) : (
          <Link href={shopPath(base, `/product/${picked.slug}`)} className="dc-buy">
            구매하러 가기 <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </section>
    </div>
  );
}

/** 고른 종류에서 실제로 나올 수 있는 장식 몇 개 */
function RandomSamples({ shopSlug, category }: { shopSlug: string; category: string }) {
  const [items, setItems] = useState<DecoItem[]>([]);
  useEffect(() => {
    let alive = true;
    setItems([]);
    void fetch(`/api/deco?category=${category}&pool=random`, { credentials: "include", headers: shopHeaders(shopSlug, false) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: DecoItem[] } | null) => alive && setItems((d?.items ?? []).slice(0, 10)))
      .catch(() => null);
    return () => {
      alive = false;
    };
  }, [shopSlug, category]);
  return (
    <div className="dg-samples">
      <h2>이런 장식이 무작위로 나와요</h2>
      <ul>
        {items.length
          ? items.map((it) => (
              <li key={it.sku} className={`dc-art is-${it.category}`} title={it.name}>
                {it.layers?.length ? (
                  <div className="dc-frame" aria-hidden>
                    {it.layers.map((l, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={i} src={l.url} alt="" loading="lazy" className={`is-${l.anchor}`} />
                    ))}
                  </div>
                ) : it.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.image} alt={it.name} loading="lazy" />
                ) : null}
              </li>
            ))
          : Array.from({ length: 10 }, (_, i) => <li key={i} className="dc-art" />)}
      </ul>
    </div>
  );
}
