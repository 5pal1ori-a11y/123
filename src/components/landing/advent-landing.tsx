"use client";

import Link from "next/link";
import { useShopUser } from "@/components/shop/user-context";
import { AdventCalendar } from "@/components/shop/advent-calendar";
import { VendixLogo } from "@/components/ui/vendix-logo";
import { shopPath, useShopBase } from "@/lib/shop-nav";

/** 12월 첫 화면 — 마인크래프트 월드 소개 대신 대림절 달력 */
export function AdventLanding({ shopName, shopSlug }: { shopName: string; shopSlug: string }) {
  const { user } = useShopUser();
  const base = useShopBase();
  return (
    <div className="avx-page">
      <header className="avx-top">
        <Link href={shopPath(base, "/dashboard")} className="avx-brand">
          <VendixLogo size={30} priority />
          <span>{shopName}</span>
        </Link>
        <nav>
          <Link href={shopPath(base, "/dashboard?tab=products")}>상점으로 가기</Link>
          {user ? null : (
            <Link href={shopPath(base, "/dashboard?tab=advent")} className="is-solid">
              로그인
            </Link>
          )}
        </nav>
      </header>
      <AdventCalendar shopSlug={shopSlug} variant="landing" />
      <footer className="avx-bottom">
        <p>
          {shopName}의 대림절 달력은 12월 한 달 동안만 열려요. 궁금한 점은 상점의 문의하기에서 물어봐 주세요.
        </p>
      </footer>
    </div>
  );
}
