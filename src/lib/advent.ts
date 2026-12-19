/**
 * 대림절 달력 — 12월 1일~25일, 하루에 그날 문 하나만 열 수 있고 열면 포인트를 받아요.
 * 지난 날짜는 다시 열 수 없고, 앞날짜는 아직 잠겨 있어요. (한국 시간 기준)
 * 설정과 기록은 상점 JSON과 별개로 KV에 둬요.
 */
import { addUserPoints, persistAsync } from "@/lib/store";
import { kvGetJson, kvPutJson, withLock } from "@/lib/world/kv";

export type AdventConfig = { enabled: boolean; points: number; bonusPoints: number };
export const ADVENT_DEFAULT: AdventConfig = { enabled: true, points: 100, bonusPoints: 500 };
export const ADVENT_LAST_DAY = 25;
/** 24일 · 25일은 보너스 */
const BONUS_DAYS = new Set([24, 25]);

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
  await kvPutJson(cfgKey(shopId), next);
  return next;
}

export function rewardFor(cfg: AdventConfig, day: number) {
  return BONUS_DAYS.has(day) ? cfg.bonusPoints : cfg.points;
}

type Opened = Record<string, number>;

export async function adventState(shopId: string, userId: string | null) {
  const cfg = await getAdventConfig(shopId);
  const today = kstToday();
  const season = today.month === 12;
  const opened: Opened = userId ? ((await kvGetJson<Opened>(userKey(shopId, today.year, userId))) ?? {}) : {};
  return {
    enabled: cfg.enabled,
    season,
    year: today.year,
    today: season ? today.day : null,
    points: cfg.points,
    bonusPoints: cfg.bonusPoints,
    lastDay: ADVENT_LAST_DAY,
    opened,
  };
}

export async function openAdventDoor(shopId: string, userId: string, day: number) {
  const cfg = await getAdventConfig(shopId);
  if (!cfg.enabled) return { ok: false as const, error: "대림절 달력이 꺼져 있어요." };
  const today = kstToday();
  if (today.month !== 12 || today.day > ADVENT_LAST_DAY) return { ok: false as const, error: "대림절 달력은 12월 1일~25일에만 열 수 있어요." };
  if (day !== today.day) {
    return { ok: false as const, error: day > today.day ? "아직 열 수 없는 날이에요." : "지난 날의 문은 열 수 없어요." };
  }
  const key = userKey(shopId, today.year, userId);
  return withLock(key, async () => {
    const opened = (await kvGetJson<Opened>(key)) ?? {};
    if (opened[String(day)] !== undefined) {
      return { ok: true as const, already: true, amount: opened[String(day)]!, opened };
    }
    const amount = rewardFor(cfg, day);
    opened[String(day)] = amount;
    // 기록을 먼저 남겨서 두 번 받지 않게 해요
    await kvPutJson(key, opened, 60 * 86_400);
    if (amount > 0) {
      const user = addUserPoints(shopId, userId, amount, `대림절 달력 ${today.month}/${day}`);
      if (!user) return { ok: false as const, error: "사용자를 찾을 수 없어요." };
      await persistAsync();
    }
    return { ok: true as const, already: false, amount, opened };
  });
}
