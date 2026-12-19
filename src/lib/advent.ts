/**
 * 대림절 달력 — 12월 1일~24일 (한국 시간 기준)
 *
 * 규칙
 * - 12월에 결제된 주문이 있어야 달력이 열려요. 그 달 첫 주문 날부터 문을 열 수 있어요.
 * - 문은 그날 당일에만 열 수 있어요. 지난 날짜는 "놓쳤습니다", 앞날짜는 잠겨 있어요.
 * - 보상은 잔액 충전(포인트) 또는 할인 쿠폰. 쿠폰 날짜는 관리자가 정해요.
 * 설정과 기록은 상점 JSON과 별개로 KV에 둬요.
 */
import { randomBytes } from "node:crypto";
import { addUserPoints, createCoupon, listUserOrders, persistAsync } from "@/lib/store";
import { kvGetJson, kvPutJson, withLock } from "@/lib/world/kv";

export type AdventConfig = {
  enabled: boolean;
  /** 평일 잔액 충전 보상 */
  points: number;
  /** 24일 보상 */
  bonusPoints: number;
  /** 쿠폰을 주는 날짜 */
  couponDays: number[];
  /** 쿠폰 할인율 (%) */
  couponPercent: number;
  /** 쿠폰 유효 기간 (일) */
  couponValidDays: number;
};
export const ADVENT_DEFAULT: AdventConfig = {
  enabled: true,
  points: 100,
  bonusPoints: 500,
  couponDays: [6, 13, 20],
  couponPercent: 5,
  couponValidDays: 14,
};
export const ADVENT_LAST_DAY = 24;
const BONUS_DAY = 24;

/** 결제가 끝난 주문으로 보는 상태 */
const PAID = new Set(["paid", "awaiting_fulfillment", "dispensed"]);

export type AdventReward = { kind: "points"; amount: number } | { kind: "coupon"; percent: number; code: string; expiresAt: string };
type Opened = Record<string, AdventReward | number>;

const cfgKey = (shopId: string) => `advent:cfg:${shopId}`;
const userKey = (shopId: string, year: number, userId: string) => `advent:${shopId}:${year}:${userId}`;

export function kstToday(d = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const n = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { year: n("year"), month: n("month"), day: n("day") };
}

export async function getAdventConfig(shopId: string): Promise<AdventConfig> {
  const raw = await kvGetJson<Partial<AdventConfig>>(cfgKey(shopId));
  return { ...ADVENT_DEFAULT, ...(raw ?? {}) };
}

export async function setAdventConfig(shopId: string, patch: Partial<AdventConfig>) {
  const next = { ...(await getAdventConfig(shopId)), ...patch };
  next.points = Math.max(0, Math.min(100_000, Math.floor(next.points)));
  next.bonusPoints = Math.max(0, Math.min(100_000, Math.floor(next.bonusPoints)));
  next.couponPercent = Math.max(1, Math.min(50, Math.floor(next.couponPercent)));
  next.couponValidDays = Math.max(1, Math.min(60, Math.floor(next.couponValidDays)));
  next.couponDays = [...new Set(next.couponDays.map((d) => Math.floor(d)).filter((d) => d >= 1 && d <= ADVENT_LAST_DAY))].sort((a, b) => a - b);
  await kvPutJson(cfgKey(shopId), next);
  return next;
}

/** 그날 받을 보상 종류 (쿠폰 코드는 열 때 만들어요) */
export function rewardPreview(cfg: AdventConfig, day: number): { kind: "points"; amount: number } | { kind: "coupon"; percent: number } {
  if (day !== BONUS_DAY && cfg.couponDays.includes(day)) return { kind: "coupon", percent: cfg.couponPercent };
  return { kind: "points", amount: day === BONUS_DAY ? cfg.bonusPoints : cfg.points };
}

/** 이번 12월에 결제된 주문이 처음 있는 날짜 (없으면 null) */
export function firstDecemberOrderDay(shopId: string, userId: string, year: number): number | null {
  let first: number | null = null;
  for (const o of listUserOrders(shopId, userId)) {
    if (!PAID.has(o.status)) continue;
    const t = kstToday(new Date(o.paidAt ?? o.createdAt));
    if (t.year !== year || t.month !== 12) continue;
    if (first === null || t.day < first) first = t.day;
  }
  return first;
}

function normalizeOpened(raw: Opened | null): Record<string, AdventReward> {
  const out: Record<string, AdventReward> = {};
  for (const [k, v] of Object.entries(raw ?? {})) out[k] = typeof v === "number" ? { kind: "points", amount: v } : v;
  return out;
}

export async function adventState(shopId: string, userId: string | null) {
  const cfg = await getAdventConfig(shopId);
  const today = kstToday();
  const season = today.month === 12;
  const opened = userId ? normalizeOpened(await kvGetJson<Opened>(userKey(shopId, today.year, userId))) : {};
  const unlockDay = userId && season ? firstDecemberOrderDay(shopId, userId, today.year) : null;
  const rewards = Array.from({ length: ADVENT_LAST_DAY }, (_, i) => rewardPreview(cfg, i + 1));
  return {
    enabled: cfg.enabled,
    season,
    year: today.year,
    today: season ? today.day : null,
    points: cfg.points,
    bonusPoints: cfg.bonusPoints,
    couponDays: cfg.couponDays,
    couponPercent: cfg.couponPercent,
    couponValidDays: cfg.couponValidDays,
    lastDay: ADVENT_LAST_DAY,
    unlockDay,
    rewards,
    opened,
  };
}

export async function openAdventDoor(shopId: string, userId: string, day: number) {
  const cfg = await getAdventConfig(shopId);
  if (!cfg.enabled) return { ok: false as const, error: "대림절 달력이 꺼져 있어요." };
  const today = kstToday();
  if (today.month !== 12 || today.day > ADVENT_LAST_DAY) {
    return { ok: false as const, error: `대림절 달력은 12월 1일~${ADVENT_LAST_DAY}일에만 열 수 있어요.` };
  }
  if (day !== today.day) {
    return { ok: false as const, error: day > today.day ? "아직 열 수 없는 날이에요." : "지난 날의 문은 열 수 없어요." };
  }
  const unlockDay = firstDecemberOrderDay(shopId, userId, today.year);
  if (unlockDay === null || unlockDay > day) {
    return { ok: false as const, error: "12월에 결제된 주문이 있어야 문을 열 수 있어요. 오늘 주문하면 바로 열려요." };
  }
  const key = userKey(shopId, today.year, userId);
  return withLock(key, async () => {
    const opened = normalizeOpened(await kvGetJson<Opened>(key));
    const prev = opened[String(day)];
    if (prev) return { ok: true as const, already: true, reward: prev, opened };

    const preview = rewardPreview(cfg, day);
    let reward: AdventReward;
    if (preview.kind === "coupon") {
      const code = `XMAS${day}-${randomBytes(4).toString("hex").toUpperCase()}`;
      const coupon = createCoupon(shopId, {
        code,
        discountPercent: preview.percent,
        maxUses: 1,
        days: cfg.couponValidDays,
      });
      reward = { kind: "coupon", percent: preview.percent, code: coupon.code, expiresAt: coupon.expiresAt ?? "" };
    } else {
      reward = { kind: "points", amount: preview.amount };
    }
    opened[String(day)] = reward;
    // 기록을 먼저 남겨서 두 번 받지 않게 해요
    await kvPutJson(key, opened, 60 * 86_400);
    if (reward.kind === "points" && reward.amount > 0) {
      const user = addUserPoints(shopId, userId, reward.amount, `대림절 달력 ${today.month}/${day}`);
      if (!user) return { ok: false as const, error: "사용자를 찾을 수 없어요." };
    }
    await persistAsync();
    return { ok: true as const, already: false, reward, opened };
  });
}
