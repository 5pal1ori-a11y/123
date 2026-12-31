/**
 * 문화상품권 충전 — 손님이 넣은 번호를 암호화해 보관하고, 관리자에게 바로 알려 한 번에 승인하게 한다.
 * 컬쳐랜드에는 상점이 쓸 수 있는 공식 등록 API 가 없어서 번호 등록은 관리자가 직접 한다.
 * 번호는 KV 에 암호화해서만 두고 로그 · DB · 디스코드 채널에는 남기지 않는다.
 */
import { createHmac } from "crypto";
import { actionRow, button, ButtonStyle, cid, container, MessageFlags, separator, textDisplay } from "@/lib/discord/components";
import { postChannelMessage } from "@/lib/discord/rest";
import { getShopById, getShopSettings, getUserById, persistAsync } from "@/lib/store";
import { pushAdminNotification } from "@/lib/store-ext";
import type { PointCharge } from "@/lib/types";
import { decryptSecret, encryptSecret } from "@/lib/verify-bot/crypto";
import { kvGetJson, kvPutJson } from "@/lib/world/kv";

const KEEP_DAYS = 14;
const pinKey = (chargeId: string) => `gift-pin:${chargeId}`;
/** 같은 번호를 두 번 신청하지 못하게 남기는 표시 (번호로 되돌릴 수 없는 값) */
const usedKey = (pin: string) => `gift-used:${createHmac("sha256", process.env.AUTH_SECRET || "vendix-dev-secret-change-me").update(pin).digest("hex")}`;

/** 상품권 번호를 네 칸으로 나눈 글자. 없는 형식이면 null */
export function formatGiftPin(raw: string): string | null {
  const d = raw.replace(/\D/g, "");
  if (d.length !== 16 && d.length !== 18) return null;
  const mobile = d.length === 16;
  const ok = /^(416|4180)/.test(d) ? mobile : /^41/.test(d) ? false : mobile ? /^31[1-9]/.test(d) : /^[2-5]/.test(d);
  return ok ? [d.slice(0, 4), d.slice(4, 8), d.slice(8, 12), d.slice(12)].join("-") : null;
}

/** 번호 접수 → 보관하고 관리자에게 알린다. 오류면 안내 문구를 돌려준다 */
export async function submitGiftPin(charge: PointCharge, raw: string): Promise<string | null> {
  const pin = formatGiftPin(raw);
  if (!pin) return "상품권 번호를 다시 확인해 주세요. 16자리 또는 18자리 숫자예요.";
  const shop = getShopById(charge.shopId);
  if (!shop) return "상점을 찾을 수 없어요.";
  const used = usedKey(pin);
  if (await kvGetJson(used)) return "이미 접수된 상품권 번호예요.";
  const ttl = KEEP_DAYS * 86_400;
  await kvPutJson(used, { chargeId: charge.id }, ttl);
  await kvPutJson(pinKey(charge.id), { pin: encryptSecret(pin), used }, ttl);
  charge.giftPending = true;
  // 관리자가 확인할 때까지 10분 만료에 걸리지 않게 한다
  charge.expiresAt = new Date(Date.now() + ttl * 1000).toISOString();

  const user = getUserById(charge.userId);
  const amount = `${charge.amount.toLocaleString("ko-KR")}원`;
  pushAdminNotification(shop.id, "charge", `문화상품권 충전 ${amount}`, "결제 메뉴의 대기충전에서 번호를 확인하고 승인해 주세요.", { chargeId: charge.id });
  await persistAsync();

  const s = getShopSettings(shop.id);
  const channelId = s.discordChargeLogChannelId ?? s.discordAdminLogChannelId;
  if (channelId) {
    const posted = await postChannelMessage(
      channelId,
      {
        flags: MessageFlags.IS_COMPONENTS_V2,
        components: [
          container([
            textDisplay("## 문화상품권 충전 요청"),
            separator(true, 1),
            textDisplay(`**요청자**\n${user?.discordId ? `<@${user.discordId}>` : "웹 회원"}`),
            textDisplay(`**충전 금액**\n${amount}`),
            textDisplay("-# 번호는 관리자에게만 보여요. 컬쳐랜드에 등록한 뒤 승인해 주세요."),
            actionRow(
              button({ customId: cid(shop.slug, "gift_pin", charge.id), label: "번호 보기", style: ButtonStyle.PRIMARY }),
              button({ customId: cid(shop.slug, "chg_ok", charge.id), label: "승인", style: ButtonStyle.SUCCESS }),
              button({ customId: cid(shop.slug, "chg_no", charge.id), label: "거절", style: ButtonStyle.DANGER }),
            ),
          ]),
        ],
        allowed_mentions: { parse: [] },
      },
      shop.id,
    ).catch(() => null);
    const id = posted?.ok ? (posted.json as { id?: string } | null)?.id : null;
    if (id) {
      charge.discordLogChannelId = channelId;
      charge.discordLogMessageId = String(id);
      await persistAsync();
    }
  }
  return null;
}

/** 관리자 확인용 번호 */
export async function readGiftPin(chargeId: string) {
  const row = await kvGetJson<{ pin: string }>(pinKey(chargeId));
  return row ? decryptSecret(row.pin) : null;
}

/** 거절했을 때: 번호를 지우고, 같은 번호로 다시 신청할 수 있게 푼다 */
export async function releaseGiftPin(chargeId: string) {
  const row = await kvGetJson<{ used: string }>(pinKey(chargeId));
  if (!row) return;
  await kvPutJson(row.used, null, 60);
  await kvPutJson(pinKey(chargeId), null, 60);
}
