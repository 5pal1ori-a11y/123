import { notFound } from "next/navigation";
import { findShopBySlug, initStore, MFA_SHOP_SLUG } from "@/lib/store";
import { initStoreKvOnly } from "@/lib/store-init";
import { ClientRedirect } from "@/components/ui/client-redirect";
import { ShopLanding } from "@/components/landing/shop-landing";
import { AdventLanding } from "@/components/landing/advent-landing";
import { getLandingData } from "@/lib/landing-data";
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
  // 1월 1일~7일은 새해 달력, 설 연휴 앞뒤 일주일은 설날 출석 달력이 첫 화면이다 (관리자가 끄면 원래 화면).
  // 크리스마스 대림절 달력은 첫 화면 위쪽 띠에서 들어간다.
  const season = activeSeason();
  if (season && season !== "christmas") {
    const cfg = await getSeasonConfig(shop.id).catch(() => null);
    if (cfg?.[season].enabled) return <AdventLanding shopName={shop.name} shopSlug={shop.slug} kind={season} />;
  }
  return <ShopLanding shopName={shop.name} shopSlug={shop.slug} data={await getLandingData(shop.id)} />;
}
