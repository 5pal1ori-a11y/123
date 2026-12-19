"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ChevronRight, Layers } from "lucide-react";
import type { ProductWithStock } from "@/lib/types";
import { shopPath, useShopBase } from "@/lib/shop-nav";

/** 「MFA 상품」 으로 묶인 마크 계정들을 카드 하나로 보여 준다 — 누르면 상세에서 계정을 골라 산다 */
export function MfaGroupCard({ products, priceOf }: { products: ProductWithStock[]; priceOf: (p: ProductWithStock) => number }) {
  const base = useShopBase();
  if (!products.length) return null;
  const sorted = [...products].sort((a, b) => priceOf(a) - priceOf(b));
  const min = priceOf(sorted[0]);
  const faces = sorted.slice(0, 3);
  return (
    <motion.li layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="sc-card is-group">
      <Link href={shopPath(base, `/product/${sorted[0].slug}`)} className="flex flex-1 flex-col outline-none">
        <div className="sc-media">
          <div className="absolute inset-0 flex items-end justify-center">
            {faces.map((p, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={p.id}
                src={`/api/mc-account/${encodeURIComponent(p.id)}?asset=skin&v=${encodeURIComponent(p.mcVersion ?? "0")}`}
                alt=""
                loading="lazy"
                className="h-[90%] w-auto max-w-[42%] object-contain object-bottom"
                style={{
                  imageRendering: "pixelated",
                  marginLeft: i ? "-9%" : 0,
                  zIndex: 3 - Math.abs(i - 1),
                  transform: i === 1 ? "scale(1.04)" : "scale(0.9)",
                  transformOrigin: "bottom center",
                  filter: i === 1 ? undefined : "brightness(0.8)",
                }}
              />
            ))}
          </div>
          <span className="sc-status">
            <Layers className="size-3" /> MFA 묶음
          </span>
          <span className="sc-count">{products.length}개 계정</span>
        </div>
        <div className="sc-body">
          <p className="sc-kind">
            <span>마인크래프트 계정</span>
          </p>
          <p className="sc-title">MFA 계정 골라 사기</p>
          <p className="sc-meta">
            <span>상세에서 닉네임 · 망토를 보고 골라요</span>
          </p>
        </div>
        <div className="sc-foot">
          <div className="sc-price">
            <strong>
              <small>₩</small>
              {min.toLocaleString("ko-KR")}
              <small>~</small>
            </strong>
          </div>
          <span className="sc-view-btn">
            고르기 <ChevronRight className="size-3.5" />
          </span>
        </div>
      </Link>
    </motion.li>
  );
}
