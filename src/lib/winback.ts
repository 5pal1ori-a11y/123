/**
 * 다시 오세요 쿠폰 · 장바구니 알림 — 디스코드 DM으로 보내요.
 *
 * 1) 다시 오세요 쿠폰: 예전에 산 적이 있지만 마지막 결제 뒤로 N일(기본 30일) 동안 사지 않은 회원에게
 *    1회용 할인 쿠폰을 만들어 보내요. 한 사람에게는 정해 둔 기간(기본 60일)에 한 번만.
 * 2) 장바구니 알림: 로그인한 회원이 장바구니에 담아 두고 N시간(기본 24시간) 동안 결제하지 않으면 한 번 알려요.
 *
 * 둘 다 관리자가 켜야 시작돼요. 한 번 돌 때 상점마다 최대 20통만 보내요 (디스코드 제한 보호).
 * 디스코드를 연동한 회원에게만 보내요.
 */
import { orderPayerId } from "@/lib/types";
import { randomBytes } from "node:crypto";
import { MFA_SITE_ORIGIN } from "@/lib/domain";
import { actionRow, button, container, MessageFlags, separator, textDisplay } from "@/lib/discord/components";
import { sendDiscordDm } from "@/lib/discord/dm";
import { createCoupon, getStoreForRead, MFA_SHOP_SLUG, persistAsync } from "@/lib/store";
import { formatKRW } from "@/lib/utils";
import { kvGetJson, kvPutJson, withLock } from "@/lib/world/kv";

export type WinbackConfig = {
  winback: { enabled: boolean; days: number; percent: number; validDays: number; cooldownDays: number };
  cart: { enabled: boolean; hours: number };
};
export const WINBACK_DEFAULT: WinbackConfig = {
  winback: { enabled: false, days: 30, percent: 10, validDays: 7, cooldownDays: 60 },
  cart: { enabled: false, hours: 24 },
};
const PER_RUN = 20;
const RUN_EVERY_MS = 55 * 60_000;
const PAID = new Set(["paid", "awaiting_fulfillment", "dispensed"]);

type Stats = { winbackSent: number; cartSent: number; lastRunAt: string | null };
type CartEntry = { items: { productId: string; quantity: number }[]; updatedAt: string; reminded: boolean };

const cfgKey = (shopId: string) => `winback:cfg:${shopId}`;
const statKey = (shopId: string) => `winback:stat:${shopId}`;
const sentKey = (shopId: string, userId: string) => `winback:sent:${shopId}:${userId}`;
const lastRunKey = (shopId: string) => `winback:last:${shopId}`;
const cartKey = (shopId: string, userId: string) => `cart:${shopId}:${userId}`;
const cartIdxKey = (shopId: string) => `cart:idx:${shopId}`;

const int = (n: unknown, lo: number, hi: number, d: number) => {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
};

export async function getWinbackConfig(shopId: string): Promise<WinbackConfig> {
  const raw = await kvGetJson<Partial<WinbackConfig>>(cfgKey(shopId));
  return {
    winback: { ...WINBACK_DEFAULT.winback, ...(raw?.winback ?? {}) },
    cart: { ...WINBACK_DEFAULT.cart, ...(raw?.cart ?? {}) },
  };
}

export async function setWinbackConfig(shopId: string, patch: { winback?: Partial<WinbackConfig["winback"]>; cart?: Partial<WinbackConfig["cart"]> }) {
  const cur = await getWinbackConfig(shopId);
  const w = { ...cur.winback, ...(patch.winback ?? {}) };
  const c = { ...cur.cart, ...(patch.cart ?? {}) };
  const next: WinbackConfig = {
    winback: {
      enabled: Boolean(w.enabled),
      days: int(w.days, 7, 365, 30),
      percent: int(w.percent, 1, 50, 10),
      validDays: int(w.validDays, 1, 60, 7),
      cooldownDays: int(w.cooldownDays, 14, 365, 60),
    },
    cart: { enabled: Boolean(c.enabled), hours: int(c.hours, 1, 168, 24) },
  };
  await kvPutJson(cfgKey(shopId), next);
  return next;
}

export async function getWinbackStats(shopId: string): Promise<Stats> {
  return (await kvGetJson<Stats>(statKey(shopId))) ?? { winbackSent: 0, cartSent: 0, lastRunAt: null };
}

async function bumpStats(shopId: string, patch: Partial<Record<"winbackSent" | "cartSent", number>>) {
  await withLock(statKey(shopId), async () => {
    const s = await getWinbackStats(shopId);
    s.winbackSent += patch.winbackSent ?? 0;
    s.cartSent += patch.cartSent ?? 0;
    s.lastRunAt = new Date().toISOString();
    await kvPutJson(statKey(shopId), s);
  });
}

function shopUrl(slug: string, tab: string) {
  if (slug === MFA_SHOP_SLUG) return `${MFA_SITE_ORIGIN}/dashboard?tab=${tab}`;
  const app = (process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://vendix.team").replace(/\/$/, "");
  return `${app}/s/${slug}/dashboard?tab=${tab}`;
}

/** 회원마다 마지막 결제 시각 */
function lastPaidByUser(shopId: string) {
  const map = new Map<string, number>();
  for (const o of getStoreForRead().orders) {
    if (o.shopId !== shopId || !orderPayerId(o) || !PAID.has(o.status)) continue;
    const t = new Date(o.paidAt ?? o.createdAt).getTime();
    if (t > (map.get(orderPayerId(o)!) ?? 0)) map.set(orderPayerId(o)!, t);
  }
  return map;
}

/** 지금 다시 오세요 쿠폰을 받을 회원 (쿨다운은 보내기 직전에 확인) */
export function winbackCandidates(shopId: string, days: number, now = Date.now()) {
  const lastPaid = lastPaidByUser(shopId);
  const cutoff = now - days * 86_400_000;
  return getStoreForRead().users.filter((u) => {
    if (u.shopId !== shopId || !u.discordId) return false;
    const t = lastPaid.get(u.id);
    return t !== undefined && t <= cutoff;
  });
}

// ─── 장바구니 동기화 ─────────────────────────────────────

export async function syncUserCart(shopId: string, userId: string, items: CartEntry["items"]) {
  const clean = items.filter((i) => i.productId && i.quantity > 0).slice(0, 30);
  await withLock(cartIdxKey(shopId), async () => {
    const idx = (await kvGetJson<Record<string, string>>(cartIdxKey(shopId))) ?? {};
    if (clean.length) {
      const at = new Date().toISOString();
      await kvPutJson(cartKey(shopId, userId), { items: clean, updatedAt: at, reminded: false } satisfies CartEntry, 14 * 86_400);
      idx[userId] = at;
    } else {
      await kvPutJson(cartKey(shopId, userId), null, 60);
      delete idx[userId];
    }
    await kvPutJson(cartIdxKey(shopId), idx);
  });
}

// ─── 보내기 ─────────────────────────────────────────────

function winbackMessage(shopName: string, percent: number, code: string, until: string, url: string) {
  return {
    flags: MessageFlags.IS_COMPONENTS_V2,
    components: [
      container(
        [
          textDisplay(`### ${shopName}에서 기다리고 있었어요\n한동안 들르지 않으셨네요. 다시 와 주시면 좋겠어서 할인 쿠폰을 하나 준비했어요.`),
          separator(true, 1),
          textDisplay(`**${percent}% 할인 쿠폰**\n\`${code}\`\n-# ${until}까지 한 번 쓸 수 있어요. 장바구니의 쿠폰 코드 칸에 넣어 주세요.`),
          actionRow(button({ label: "상점 둘러보기", url })),
        ],
        0x7257e8,
      ),
    ],
  };
}

function cartMessage(shopName: string, lines: string[], total: number, url: string) {
  return {
    flags: MessageFlags.IS_COMPONENTS_V2,
    components: [
      container(
        [
          textDisplay(`### 장바구니에 담아 둔 상품이 있어요\n${shopName} 장바구니에 아직 결제하지 않은 상품이 남아 있어요. 재고가 바뀌기 전에 확인해 보세요.`),
          separator(true, 1),
          textDisplay(`${lines.join("\n")}\n\n합계 **${formatKRW(total)}**`),
          actionRow(button({ label: "장바구니 보러 가기", url })),
        ],
        0x7257e8,
      ),
    ],
  };
}

function kstDate(ms: number) {
  const t = new Date(ms + 9 * 3_600_000);
  return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일`;
}

/** 상점 하나 처리 (cron에서 상점마다 한 시간에 한 번) */
export async function runWinbackForShop(shopId: string, opts: { force?: boolean } = {}) {
  const store = getStoreForRead();
  const shop = store.shops.find((s) => s.id === shopId);
  if (!shop) return { ok: false as const, error: "shop not found" };
  const cfg = await getWinbackConfig(shopId);
  if (!cfg.winback.enabled && !cfg.cart.enabled) return { ok: true as const, skipped: "off" };
  const now = Date.now();
  if (!opts.force) {
    const last = (await kvGetJson<number>(lastRunKey(shopId))) ?? 0;
    if (now - last < RUN_EVERY_MS) return { ok: true as const, skipped: "recent" };
  }
  await kvPutJson(lastRunKey(shopId), now, 2 * 86_400);

  let budget = PER_RUN;
  let winbackSent = 0;
  let cartSent = 0;

  // 1) 장바구니 알림 (먼저 — 결제로 이어지기 쉬워서)
  if (cfg.cart.enabled) {
    const idx = (await kvGetJson<Record<string, string>>(cartIdxKey(shopId))) ?? {};
    const lastPaid = lastPaidByUser(shopId);
    for (const [userId, at] of Object.entries(idx)) {
      if (budget <= 0) break;
      const atMs = new Date(at).getTime();
      if (now - atMs < cfg.cart.hours * 3_600_000) continue;
      const entry = await kvGetJson<CartEntry>(cartKey(shopId, userId));
      const user = store.users.find((u) => u.id === userId && u.shopId === shopId);
      const stale = !entry || entry.reminded || !entry.items.length || !user?.discordId || (lastPaid.get(userId) ?? 0) >= atMs;
      if (stale) {
        // 보낼 일이 없으면 목록에서 빼요
        await withLock(cartIdxKey(shopId), async () => {
          const cur = (await kvGetJson<Record<string, string>>(cartIdxKey(shopId))) ?? {};
          if (cur[userId] === at) {
            delete cur[userId];
            await kvPutJson(cartIdxKey(shopId), cur);
          }
        });
        continue;
      }
      const lines: string[] = [];
      let total = 0;
      for (const it of entry.items) {
        const p = store.products.find((x) => x.id === it.productId && x.shopId === shopId);
        if (!p) continue;
        lines.push(`- ${p.mcMaskedName || p.name} ${it.quantity}개`);
        total += p.price * it.quantity;
      }
      entry.reminded = true;
      await kvPutJson(cartKey(shopId, userId), entry, 14 * 86_400);
      if (!lines.length) continue;
      budget--;
      const r = await sendDiscordDm(user!.discordId!, cartMessage(shop.name, lines.slice(0, 8), total, shopUrl(shop.slug, "products")), shopId).catch(() => null);
      if (r?.ok) cartSent++;
    }
  }

  // 2) 다시 오세요 쿠폰
  if (cfg.winback.enabled && budget > 0) {
    for (const user of winbackCandidates(shopId, cfg.winback.days, now)) {
      if (budget <= 0) break;
      const key = sentKey(shopId, user.id);
      if (await kvGetJson<string>(key)) continue;
      // 먼저 기록해서 두 번 보내지 않게 해요 (DM이 막혀 있어도 쿨다운은 적용)
      await kvPutJson(key, new Date().toISOString(), cfg.winback.cooldownDays * 86_400);
      budget--;
      const code = `BACK-${randomBytes(4).toString("hex").toUpperCase()}`;
      const coupon = createCoupon(shopId, { code, discountPercent: cfg.winback.percent, maxUses: 1, days: cfg.winback.validDays });
      const until = kstDate(new Date(coupon.expiresAt ?? now + cfg.winback.validDays * 86_400_000).getTime());
      const r = await sendDiscordDm(
        user.discordId!,
        winbackMessage(shop.name, cfg.winback.percent, coupon.code, until, shopUrl(shop.slug, "products")),
        shopId,
      ).catch(() => null);
      if (r?.ok) winbackSent++;
    }
    await persistAsync();
  }

  if (winbackSent || cartSent) await bumpStats(shopId, { winbackSent, cartSent });
  return { ok: true as const, winbackSent, cartSent };
}

/** cron: 켜 둔 상점 전부 */
export async function runWinbackAll() {
  const out: Record<string, unknown> = {};
  for (const shop of getStoreForRead().shops) {
    try {
      out[shop.slug] = await runWinbackForShop(shop.id);
    } catch (err) {
      out[shop.slug] = { ok: false, error: String(err).slice(0, 120) };
    }
  }
  return out;
}
