/** 선물하기 — 디엠으로 선물 상자를 보내고, 받은 사람이 버튼을 누르면 상자가 열리며 내용이 나온다 */
import { addGuildMemberRole, sendDiscordDm } from "@/lib/discord/dm";
import { actionRow, button, ButtonStyle, cid, InteractionResponseType, mediaGallery, sectionText, separator, textDisplay, thumbnail, v2Message } from "@/lib/discord/components";
import { ASSET_ORIGIN, shopUrl } from "@/lib/domain";
import { CAPE_BY_TYPE } from "@/lib/capes-data";
import {
  getProductById,
  getShopBySlug,
  getShopSettings,
  getStoreForRead,
  getUserById,
  markGiftOpened,
  persistAsync,
} from "@/lib/store";
import type { Order, PointGift, Shop } from "@/lib/types";

const GIF = {
  closed: `${ASSET_ORIGIN}/brand/gift/closed.gif`,
  open: `${ASSET_ORIGIN}/brand/gift/open.gif`,
  opened: `${ASSET_ORIGIN}/brand/gift/opened.gif`,
};
/** 상자가 열리는 그림 길이만큼 보여 준 뒤 내용을 보여 준다 */
export const GIFT_OPENING = { title: "선물을 여는 중이에요", gif: GIF.open, ms: 3300, note: "잠시만 기다려 주세요" };

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const plain = (s: string) => s.replace(/([*_`~|\\<>@#[\]()])/g, "\\$1");
const quote = (m?: string | null) => (m ? `> ${plain(m)}` : null);
const siteButton = (slug: string, tab: string, label: string) => button({ label, url: shopUrl(slug, `/dashboard?tab=${tab}`), style: ButtonStyle.LINK });

function closedBox(shopSlug: string, from: string, message: string | null | undefined, payload: string) {
  return v2Message([
    mediaGallery([GIF.closed]),
    textDisplay("## 선물이 왔어요!"),
    textDisplay([`**${plain(from)}**님이 선물을 보냈어요.`, quote(message)].filter(Boolean).join("\n")),
    actionRow(button({ customId: cid(shopSlug, "gift_open", payload), label: "선물 열기" })),
  ]);
}

/** 상품 선물 알림 — 디엠이 막혀 있으면 false (선물은 이용 내역에 그대로 있다) */
export async function sendProductGiftDm(shop: Pick<Shop, "id" | "slug">, order: Order): Promise<boolean> {
  const to = order.userId ? getUserById(order.userId) : null;
  if (!order.gift || !to?.discordId) return false;
  const sent = await sendDiscordDm(to.discordId, closedBox(shop.slug, order.gift.fromName, order.gift.message, `o:${order.id}`), shop.id).catch(() => ({ ok: false }));
  const role = getProductById(order.productId)?.discordRoleId;
  const guildId = getShopSettings(shop.id).discordGuildId;
  if (role && guildId) await addGuildMemberRole(guildId, to.discordId, role, shop.id).catch(() => null);
  return sent.ok;
}

export async function sendPointGiftDm(shop: Pick<Shop, "id" | "slug">, gift: PointGift): Promise<boolean> {
  const to = getUserById(gift.toUserId);
  if (!to?.discordId) return false;
  const sent = await sendDiscordDm(to.discordId, closedBox(shop.slug, gift.fromName, gift.message, `p:${gift.id}`), shop.id).catch(() => ({ ok: false }));
  return sent.ok;
}

const update = (kids: unknown[]) => ({ type: InteractionResponseType.UPDATE_MESSAGE, data: v2Message(kids) });

/** 디엠의 '선물 열기' 버튼 */
export async function openGift(shopSlug: string, discordId: string, payload: string) {
  const shop = getShopBySlug(shopSlug);
  const me = shop ? getStoreForRead().users.find((u) => u.shopId === shop.id && u.discordId === discordId) : null;
  const [kind, id] = [payload.slice(0, 1), payload.slice(2)];
  const missing = update([textDisplay("선물을 찾을 수 없어요. 사이트의 이용 내역을 확인해 주세요."), actionRow(siteButton(shopSlug, "history", "이용 내역 보기"))]);
  if (!shop || !me || !id) return missing;

  if (kind === "p") {
    const gift = getStoreForRead().pointGifts.find((g) => g.id === id && g.shopId === shop.id && g.toUserId === me.id);
    if (!gift) return missing;
    if (markGiftOpened(shop.id, "points", gift.id)) await persistAsync();
    return update([
      mediaGallery([GIF.opened]),
      textDisplay(`## ${won(gift.amount)} 포인트를 받았어요`),
      textDisplay([`**${plain(gift.fromName)}**님이 보낸 선물이에요. 잔액에 이미 들어가 있어요.`, quote(gift.message)].filter(Boolean).join("\n")),
      actionRow(siteButton(shopSlug, "products", "쇼핑하러 가기")),
    ]);
  }

  const order = getStoreForRead().orders.find((o) => o.id === id && o.shopId === shop.id && o.userId === me.id && o.gift);
  if (!order?.gift) return missing;
  const product = getProductById(order.productId);
  const from = `**${plain(order.gift.fromName)}**님이 보낸 선물이에요.`;

  if (order.status === "failed") {
    return update([
      textDisplay("## 선물을 지급하지 못했어요"),
      textDisplay(`${from}\n공급 문제로 지급이 취소됐고, 보낸 분에게 포인트를 돌려 드렸어요.`),
    ]);
  }
  if (order.status !== "dispensed" || !order.dispensedCode) {
    return update([
      mediaGallery([GIF.closed]),
      textDisplay(`## ${product?.name ?? "선물"}`),
      textDisplay(`${from}\n지금 지급을 준비하고 있어요. 준비가 끝나면 디엠으로 알려 드려요.`),
      actionRow(button({ customId: cid(shop.slug, "gift_check", payload), label: "다시 확인하기" })),
    ]);
  }

  if (markGiftOpened(shop.id, "order", order.id)) await persistAsync();
  const capes = (product?.mcCapes ?? []).map((t) => CAPE_BY_TYPE[t]?.title).filter(Boolean);
  const head = [`## ${product?.name ?? "선물"}`, from, quote(order.gift.message), capes.length ? `**보유 망토** ${capes.join(", ")}` : null].filter(Boolean).join("\n");
  const isAccount = product?.productKind === "mc_account" && product.active;
  const link = /https?:\/\/\S+/.exec(order.dispensedCode)?.[0];
  return update([
    mediaGallery([GIF.opened]),
    isAccount
      ? sectionText({ text: head, accessory: thumbnail(`${ASSET_ORIGIN}/api/mc-account/${product.id}?asset=skin&v=${encodeURIComponent(product.mcVersion ?? "0")}`) })
      : textDisplay(head),
    separator(true, 1),
    textDisplay(`**상품 정보**\n||${order.dispensedCode.slice(0, 3000)}||`),
    textDisplay("-# 이 정보는 나만 볼 수 있어요. 다른 사람에게 보여 주지 마세요."),
    actionRow(
      ...(link && link.length < 500 ? [button({ label: isAccount ? "계정 정보 확인하기" : "선물 받기", url: link, style: ButtonStyle.LINK })] : []),
      siteButton(shopSlug, "history", "이용 내역 보기"),
    ),
  ]);
}

/** 포인트 선물 화면 아래의 주고받은 기록 (상품 선물 포함) */
export function giftHistory(shopId: string, userId: string, limit = 40) {
  const store = getStoreForRead();
  const rows = [
    ...store.pointGifts
      .filter((g) => g.shopId === shopId && (g.fromUserId === userId || g.toUserId === userId))
      .map((g) => ({
        id: g.id,
        kind: "points" as const,
        sent: g.fromUserId === userId,
        name: g.fromUserId === userId ? g.toName : g.fromName,
        title: `포인트 ${won(g.amount)}`,
        message: g.message,
        at: g.createdAt,
        opened: Boolean(g.openedAt),
        failed: false,
      })),
    ...store.orders
      .filter((o) => o.shopId === shopId && o.gift && (o.gift.fromUserId === userId || o.userId === userId))
      .map((o) => ({
        id: o.id,
        kind: "product" as const,
        sent: o.gift!.fromUserId === userId,
        name: o.gift!.fromUserId === userId ? o.gift!.toName : o.gift!.fromName,
        title: store.products.find((p) => p.id === o.productId)?.name ?? "상품",
        message: o.gift!.message ?? null,
        at: o.createdAt,
        opened: Boolean(o.gift!.openedAt),
        failed: o.status === "failed",
      })),
  ];
  return rows.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
