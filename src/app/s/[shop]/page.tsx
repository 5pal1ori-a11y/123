import { notFound } from "next/navigation";
import { findShopBySlug, initStore, MFA_SHOP_SLUG } from "@/lib/store";
import { initStoreKvOnly } from "@/lib/store-init";
import { ClientRedirect } from "@/components/ui/client-redirect";
import { ShopLanding } from "@/components/landing/shop-landing";
import { AdventLanding } from "@/components/landing/advent-landing";
import { getAdventConfig, kstToday } from "@/lib/advent";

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
  // 12월에는 첫 화면이 대림절 달력이에요 (관리자가 달력을 끄면 원래 화면)
  const now = kstToday();
  const advent = now.month === 12 ? await getAdventConfig(shop.id).catch(() => null) : null;
  if (advent?.enabled) return <AdventLanding shopName={shop.name} shopSlug={shop.slug} />;
  return <ShopLanding shopName={shop.name} />;
}
