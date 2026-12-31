/**
 * 디스코드 Component Embed — 사이트 링크를 붙여넣으면 기본 미리보기 대신 보이는 V2 카드.
 * 루트 레이아웃 <head>의 <link rel="discord:component-embed"> 가 /api/discord/component-embed 를 가리키고,
 * 그 API가 실제 재고와 가격을 넣은 JSON을 내려준다. 봇 없이 DM·서버 어디서나 동작한다.
 *
 * 규칙: https://github.com/discord/discord-api-docs/blob/main/developers/link-previews/component-embeds.mdx
 * - 최상위는 Container 하나, 컴포넌트 최대 40개, JSON 3,000바이트 이하
 * - 버튼은 링크 스타일(5)만, 키는 id/type/url/style/label/emoji/disabled 만 (다른 키가 있으면 통째로 무시됨)
 * - 실패하면 Open Graph 미리보기로 대체되므로 layout 의 openGraph 메타는 유지한다
 */
import { orderPayerId } from "@/lib/types";
import { MFA_SITE_ORIGIN, ASSET_ORIGIN } from "@/lib/domain";
import type { DbStore } from "@/lib/store";
import { fallbackEmoji, type AppEmojiName } from "@/lib/discord/app-emojis";

export const COMPONENT_EMBED_PATH = "/api/discord/component-embed";
export const COMPONENT_EMBED_URL = `${ASSET_ORIGIN}${COMPONENT_EMBED_PATH}`;

const SITE_URL = `${MFA_SITE_ORIGIN}`;
/** 관리자 상점 설정에 초대 링크가 없을 때 쓰는 주소 */
export const DEFAULT_INVITE_URL = "https://discord.gg/doesmc";

/** 관리자 상점 설정의 디스코드 초대 링크 (영구 링크를 넣어 두면 미리보기 버튼도 그 주소로 간다) */
export function shopInviteUrl(saved: string | null | undefined) {
  const v = (saved ?? "").trim();
  return /^https:\/\/(discord\.gg|discord(app)?\.com\/invite)\/[A-Za-z0-9-]{2,}$/i.test(v) ? v : DEFAULT_INVITE_URL;
}

const BANNER_URL = `${ASSET_ORIGIN}/brand/promo-link.gif`;
const MAX_BYTES = 3000;

const COUNTED = new Set(["dispensed", "paid", "awaiting_fulfillment"]);

export type ShopStats = { sold: number; buyers: number; reviews: number; avg: number; since?: string };

export function shopStats(store: DbStore, shopId: string, createdAt?: string): ShopStats {
  const orders = store.orders.filter((o) => o.shopId === shopId && COUNTED.has(o.status));
  const sold = orders.reduce((n, o) => n + (o.quantity || 1), 0);
  const buyers = new Set(orders.map((o) => orderPayerId(o)).filter(Boolean)).size;
  const reviews = store.reviews.filter((r) => r.shopId === shopId);
  const rated = reviews.filter((r) => r.rating > 0);
  const avg = rated.length ? rated.reduce((n, r) => n + r.rating, 0) / rated.length : 5;
  const d = createdAt ? new Date(createdAt) : null;
  const since = d && !Number.isNaN(d.getTime()) ? `${d.getFullYear()}년 ${d.getMonth() + 1}월부터 운영` : undefined;
  return { sold, buyers, reviews: reviews.length, avg, since };
}

const n = (v: number) => v.toLocaleString("ko-KR");

/** 커스텀 이모지 문자열(<:이름:ID>)을 버튼 emoji 객체로 */
function buttonEmojiObj(v: string) {
  const m = /^<(a?):(\w+):(\d+)>$/.exec(v);
  return m ? { id: m[3], name: m[2], ...(m[1] ? { animated: true } : {}) } : { name: v };
}

/** 미리보기에 적는 상품 한 줄 (실제 재고 · 최저가) */
export type EmbedGoods = { key: string; name: string; count: number; from: number };
const GOODS_KEYS: Record<string, AppEmojiName> = { account: "does_gem", boost: "does_rocket", deco: "does_sparkles" };

function goodsLine(g: EmbedGoods, e: (name: AppEmojiName) => string) {
  // 부스트는 상품 종류 수라서 개수를 적지 않는다
  const count = g.key === "boost" ? "" : `${n(g.count)}개, `;
  return `${e(GOODS_KEYS[g.key]!)} **${g.name}** ${count}${n(g.from)}원부터`;
}

/** GIF 한 장 · 제목 · 한 줄 소개 · 가격 / 보증 안내 / 버튼 두 개 */
export function buildComponentEmbed(
  goods: EmbedGoods[],
  e: (name: AppEmojiName) => string = fallbackEmoji,
  inviteUrl: string = DEFAULT_INVITE_URL,
) {
  const lines = goods.filter((g) => GOODS_KEYS[g.key]).map((g) => goodsLine(g, e));
  return {
    component: {
      type: 17,
      accent_color: 0x23854f,
      components: [
        { type: 12, items: [{ media: { url: BANNER_URL }, description: "DOES 마인크래프트 상점" }] },
        { type: 10, content: `## ${e("does_logo")} DOES\n마인크래프트 계정과 디스코드 상품을 바로 사는 곳` },
        ...(lines.length ? [{ type: 10, content: lines.join("\n") }] : []),
        { type: 14, divider: true, spacing: 1 },
        {
          type: 10,
          content: `${e("does_shield")} **마인크래프트 계정 30일 보증**\n입금하면 자동으로 충전되고 24시간 언제든 살 수 있어요.`,
        },
        {
          type: 1,
          components: [
            { type: 2, style: 5, url: SITE_URL, label: "구매하기", emoji: buttonEmojiObj(e("does_cart")) },
            { type: 2, style: 5, url: inviteUrl, label: "서버 입장하기", emoji: buttonEmojiObj(e("does_party")) },
          ],
        },
      ],
    },
  };
}

/** 3,000바이트를 넘으면 디스코드가 통째로 버리므로, 넘을 때는 짧게 줄여 보낸다. */
export function componentEmbedJson(goods: EmbedGoods[], e: (name: AppEmojiName) => string = fallbackEmoji, inviteUrl: string = DEFAULT_INVITE_URL): string {
  const fits = (j: string) => new TextEncoder().encode(j).length <= MAX_BYTES;
  for (const [g, em] of [[goods, e], [goods, fallbackEmoji], [[], fallbackEmoji]] as const) {
    const j = JSON.stringify(buildComponentEmbed([...g], em, inviteUrl));
    if (fits(j)) return j;
  }
  return JSON.stringify(buildComponentEmbed([]));
}
