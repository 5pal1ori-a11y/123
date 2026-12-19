"use client";

import { useEffect, useState } from "react";
import { shopHeaders } from "@/lib/shop-client";
import { useShopUser } from "@/components/shop/user-context";

/** 로그인한 손님의 등급 할인 (서버 결제와 같은 pricingTier 값) */
export function useTierDiscount(shopSlug: string) {
  const { user } = useShopUser();
  const [tier, setTier] = useState<{ name: string; percent: number } | null>(null);
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!userId) {
      setTier(null);
      return;
    }
    let alive = true;
    void fetch("/api/user", { credentials: "include", headers: shopHeaders(shopSlug, false) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { tier?: { name?: string; discountPercent?: number } | null } | null) => {
        if (!alive) return;
        const percent = Math.max(0, d?.tier?.discountPercent ?? 0);
        setTier(percent > 0 ? { name: d?.tier?.name ?? "등급", percent } : null);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [userId, shopSlug]);
  return { tierDiscount: tier?.percent ?? 0, tierName: tier?.name ?? null };
}
