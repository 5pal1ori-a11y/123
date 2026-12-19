import { notFound } from "next/navigation";
import { findShopBySlug, initStore, MFA_SHOP_SLUG } from "@/lib/store";
import { initStoreKvOnly } from "@/lib/store-init";
import { ClientRedirect } from "@/components/ui/client-redirect";
import { ShopLanding } from "@/components/landing/shop-landing";
import { AdventLanding } from "@/components/landing/advent-landing";
import { getAdventConfig } from "@/lib/advent";
import { activeSeason } from "@/lib/season-calendar";
import { getSeasonConfig } from "@/lib/season-checkin";

export const dynamic = "force-dynamic";

export default async function ShopHomePage({
  params,
}: {
  params: Promise<{ shop: string }>;
}) {
  try {
    await initStore();
  } catch {
    await initStoreKvOnly();
  }

  const { shop: slug } = await params;
  const shop = findShopBySlug(slug);
  if (!shop) notFound();

  if (shop.slug !== MFA_SHOP_SLUG) return <ClientRedirect href="/dashboard" />;
  // 시즌 첫 화면 (관리자가 끄면 원래 화면)
  // 크리스마스 기간(12월 1일~25일): 대림절 달력 / 1월 1일~7일: 새해 달력 / 설 연휴 앞뒤 일주일: 설날 출석 달력
  const season = activeSeason();
  if (season === "christmas") {
    const advent = await getAdventConfig(shop.id).catch(() => null);
    if (advent?.enabled) return <AdventLanding shopName={shop.name} shopSlug={shop.slug} kind="christmas" />;
  } else if (season) {
    const cfg = await getSeasonConfig(shop.id).catch(() => null);
    if (cfg?.[season].enabled) return <AdventLanding shopName={shop.name} shopSlug={shop.slug} kind={season} />;
  }
  return <ShopLanding shopName={shop.name} />;
}
