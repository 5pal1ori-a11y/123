import { notFound } from "next/navigation";
import { getProductBySlug, getShopBySlug, listEvents, listProducts } from "@/lib/store";
import { ProductDetailView } from "@/components/catalog/product-detail-view";
import { ensureShopStore, shopSlugFromRequest } from "@/components/shop/shop-route-chrome";

export const dynamic = "force-dynamic";

export default async function HostProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await ensureShopStore();
  const shopSlug = await shopSlugFromRequest();
  if (!shopSlug) notFound();
  const shop = getShopBySlug(shopSlug);
  if (!shop) notFound();

  const { slug } = await params;
  const product = getProductBySlug(shop.id, slug);
  if (!product) notFound();

  const event = listEvents(shop.id).find((e) => e.productId === product.id && e.active);
  // 관련 상품: 같은 종류 · 같은 분류를 먼저, 판매 중인 것만
  const related = listProducts(shop.id)
    .filter((p) => p.id !== product.id && p.stockStatus !== "sold_out" && p.productKind !== "mc_cape")
    .sort(
      (a, b) =>
        Number(b.category === product.category) - Number(a.category === product.category) ||
        Number(b.productKind === product.productKind) - Number(a.productKind === product.productKind),
    )
    .slice(0, 4)
    .map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.mcMaskedName || p.name,
      price: p.price,
      category: p.category,
      thumbnail: p.thumbnail ?? null,
      productKind: p.productKind ?? null,
      mcVersion: p.mcVersion ?? null,
    }));

  return (
    <ProductDetailView
      product={product}
      shopSlug={shop.slug}
      backHref="/dashboard?tab=products"
      eventDiscountPercent={event?.discountPercent ?? 0}
      related={related}
    />
  );
}
