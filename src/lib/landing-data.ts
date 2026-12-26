/** 첫 화면에 쓰는 실제 데이터 (서버에서만 부른다). 없는 값은 비워 두고 화면에서 그 칸을 뺀다. */
import { getAdventConfig } from "@/lib/advent";
import { HIDDEN_TABS } from "@/lib/hidden-features";
import { DECO_MARGIN, decoOnSale } from "@/lib/deco-shop";
import { FAQ_DEFAULT_TEXT, getFaqText, parseFaq } from "@/lib/faq";
import { activeSeason } from "@/lib/season-calendar";
import { getStoreForRead, listProducts } from "@/lib/store";

export type LandingGoods = { key: string; icon: string; name: string; desc: string; count: number; from: number; href: string };
export type LandingData = {
  goods: LandingGoods[];
  /** 첫 화면 구매 카드에 보여 줄 실제 상품 */
  sample: { name: string; price: number; kind: string; icon: string } | null;
  tiers: { name: string; min: number; percent: number }[];
  faq: { q: string; a: string }[];
  decoOpen: boolean;
  adventOpen: boolean;
};

const FAQ_PICK = 6;

export async function getLandingData(shopId: string): Promise<LandingData> {
  const products = listProducts(shopId).filter((p) => p.price > 0 && p.availableCount > 0);
  const goods: LandingGoods[] = [];
  const add = (g: Omit<LandingGoods, "count" | "from">, list: { price: number }[]) => {
    if (list.length) goods.push({ ...g, count: list.length, from: Math.min(...list.map((p) => p.price)) });
  };
  const accounts = products.filter((p) => p.productKind === "mc_account");
  add({ key: "account", icon: "acc", name: "마인크래프트 계정", desc: "닉네임, 보유 망토, 서버 밴 여부를 보고 골라요", href: "/dashboard?tab=products" }, accounts);
  add({ key: "cape", icon: "cape", name: "망토", desc: "내 계정에 적용하는 마인크래프트 망토", href: "/dashboard?tab=products" }, products.filter((p) => p.productKind === "mc_cape"));
  const kk = (kind: string) => products.filter((p) => p.kingkong?.kind === kind);
  for (const [kind, icon, name, desc] of [
    ["nitro", "nitro", "디스코드 니트로", "결제하면 선물 링크로 받아요"],
    ["boost", "boost", "서버 부스트", "초대 링크를 적으면 내 서버에 넣어 드려요"],
  ] as const) {
    const list = kk(kind);
    add({ key: kind, icon, name, desc, href: list[0] ? `/product/${list[0].slug}` : "/dashboard?tab=products" }, list);
  }
  const decoOpen = Boolean(decoOnSale(shopId));
  if (decoOpen) {
    const rows = (await import("@/data/deco-catalog.json")).default as unknown as [string, string, string, number][];
    add(
      { key: "deco", icon: "deco", name: "프로필 장식", desc: "이름으로 검색해서 원하는 장식만 골라요", href: "/dashboard?tab=deco" },
      rows.map((r) => ({ price: r[3] + DECO_MARGIN })),
    );
  }

  const first = accounts[0] ?? products[0] ?? null;
  const tiers = getStoreForRead()
    .tiers.filter((t) => t.shopId === shopId && t.discountPercent > 0)
    .sort((a, b) => a.minTotalCharged - b.minTotalCharged)
    .slice(0, 6)
    .map((t) => ({ name: t.name, min: t.minTotalCharged, percent: t.discountPercent }));
  const topics = parseFaq(await getFaqText(shopId).catch(() => FAQ_DEFAULT_TEXT));
  // 주제마다 앞에서부터 하나씩 골라 골고루 보여 준다
  const faq: { q: string; a: string }[] = [];
  for (let i = 0; faq.length < FAQ_PICK && topics.some((t) => t.items[i]); i++) {
    for (const t of topics) if (t.items[i] && faq.length < FAQ_PICK) faq.push(t.items[i]!);
  }
  const advent = !HIDDEN_TABS.has("advent") && activeSeason() === "christmas" ? await getAdventConfig(shopId).catch(() => null) : null;
  return {
    goods,
    sample: first ? { name: first.name, price: first.price, kind: first.productKind === "mc_account" ? "마인크래프트 계정" : first.category, icon: goods[0]?.icon ?? "chest" } : null,
    tiers,
    faq,
    decoOpen,
    adventOpen: Boolean(advent?.enabled),
  };
}
