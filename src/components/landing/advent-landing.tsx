"use client";

import Link from "next/link";
import { useShopUser } from "@/components/shop/user-context";
import { AdventCalendar } from "@/components/shop/advent-calendar";
import { SeasonCheckinCalendar } from "@/components/shop/season-checkin-calendar";
import { VendixLogo } from "@/components/ui/vendix-logo";
import { shopPath, useShopBase } from "@/lib/shop-nav";
import type { SeasonKind } from "@/lib/season-calendar";

/** 시즌 첫 화면 — 크리스마스에는 대림절 달력, 새해 첫 주에는 새해 달력, 설 연휴에는 설날 출석 달력 */
export function AdventLanding({ shopName, shopSlug, kind = "christmas" }: { shopName: string; shopSlug: string; kind?: SeasonKind }) {
  const { user } = useShopUser();
  const base = useShopBase();
  const loginTab = kind === "christmas" ? "advent" : "holiday";
  return (
    <div className={`avx-page avx-page-${kind}`}>
      <header className="avx-top">
        <Link href={shopPath(base, "/dashboard")} className="avx-brand">
          <VendixLogo size={30} priority />
          <span>{shopName}</span>
        </Link>
        <nav>
          <Link href={shopPath(base, "/dashboard?tab=products")}>상점으로 가기</Link>
          {user ? null : (
            <Link href={shopPath(base, `/dashboard?tab=${loginTab}`)} className="is-solid">
              로그인
            </Link>
          )}
        </nav>
      </header>
      {kind === "christmas" ? (
        <AdventCalendar shopSlug={shopSlug} variant="landing" />
      ) : (
        <SeasonCheckinCalendar shopSlug={shopSlug} variant="landing" />
      )}
      <footer className="avx-bottom">
        <p>
          {kind === "christmas"
            ? `${shopName}의 대림절 달력은 크리스마스까지만 열려요.`
            : kind === "newyear"
              ? `${shopName}의 새해 달력은 1월 7일까지 열려요.`
              : `${shopName}의 설날 출석 달력은 설 연휴 앞뒤 일주일 동안 열려요.`}{" "}
          궁금한 점은 상점의 문의하기에서 물어봐 주세요.
        </p>
      </footer>
    </div>
  );
}
