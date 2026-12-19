/**
 * 새해 · 설날 출석 달력 — 기간 안에서 하루 한 번, 그날의 칸을 열면 잔액 충전을 받아요.
 * 지난 날은 다시 열 수 없어요. 설정과 기록은 KV에 둬요.
 */
import { addUserPoints, persistAsync } from "@/lib/store";
import { kvGetJson, kvPutJson, withLock } from "@/lib/world/kv";
import { checkinSeasonFor, kstIso, type CheckinSeason } from "@/lib/season-calendar";

export type SeasonCheckinConfig = {
  newyear: { enabled: boolean; points: number; bonusPoints: number };
  seollal: { enabled: boolean; points: number; bonusPoints: number };
};
export const SEASON_DEFAULT: SeasonCheckinConfig = {
  newyear: { enabled: true, points: 100, bonusPoints: 1000 },
  seollal: { enabled: true, points: 100, bonusPoints: 1000 },
};

/** 개발 서버에서만 SEASON_TEST_DATE 로 날짜를 바꿔 볼 수 있어요 (배포에서는 무시) */
function now() {
  const t = process.env.NODE_ENV !== "production" ? process.env.SEASON_TEST_DATE : undefined;
  return t ? new Date(t) : new Date();
}

const cfgKey = (shopId: string) => `season:cfg:${shopId}`;
const userKey = (shopId: string, seasonId: string, userId: string) => `season:${shopId}:${seasonId}:${userId}`;

export async function getSeasonConfig(shopId: string): Promise<SeasonCheckinConfig> {
  const raw = await kvGetJson<Partial<SeasonCheckinConfig>>(cfgKey(shopId));
  return {
    newyear: { ...SEASON_DEFAULT.newyear, ...(raw?.newyear ?? {}) },
    seollal: { ...SEASON_DEFAULT.seollal, ...(raw?.seollal ?? {}) },
  };
}

const clamp = (n: number) => Math.max(0, Math.min(100_000, Math.floor(n || 0)));

export async function setSeasonConfig(shopId: string, patch: Partial<SeasonCheckinConfig>) {
  const cur = await getSeasonConfig(shopId);
  const next: SeasonCheckinConfig = {
    newyear: { ...cur.newyear, ...(patch.newyear ?? {}) },
    seollal: { ...cur.seollal, ...(patch.seollal ?? {}) },
  };
  for (const k of ["newyear", "seollal"] as const) {
    next[k].points = clamp(next[k].points);
    next[k].bonusPoints = clamp(next[k].bonusPoints);
  }
  await kvPutJson(cfgKey(shopId), next);
  return next;
}

function rewardFor(season: CheckinSeason, cfg: SeasonCheckinConfig, date: string) {
  const c = cfg[season.kind];
  return date === season.bonusDate ? c.bonusPoints : c.points;
}

export async function seasonState(shopId: string, userId: string | null) {
  const season = checkinSeasonFor(now());
  const cfg = await getSeasonConfig(shopId);
  if (!season) return { season: null, config: cfg };
  const checked = userId ? ((await kvGetJson<Record<string, number>>(userKey(shopId, season.id, userId))) ?? {}) : {};
  return {
    season: {
      ...season,
      enabled: cfg[season.kind].enabled,
      today: kstIso(now()),
      rewards: season.days.map((d) => rewardFor(season, cfg, d)),
      checked,
    },
    config: cfg,
  };
}

export async function seasonCheckin(shopId: string, userId: string, date: string) {
  const season = checkinSeasonFor(now());
  if (!season) return { ok: false as const, error: "지금은 출석 달력 기간이 아니에요." };
  const cfg = await getSeasonConfig(shopId);
  if (!cfg[season.kind].enabled) return { ok: false as const, error: "지금은 출석 달력을 잠시 쉬고 있어요." };
  const today = kstIso(now());
  if (date !== today) {
    return { ok: false as const, error: date > today ? "아직 열 수 없는 날이에요." : "지난 날은 다시 열 수 없어요." };
  }
  const key = userKey(shopId, season.id, userId);
  return withLock(key, async () => {
    const checked = (await kvGetJson<Record<string, number>>(key)) ?? {};
    if (checked[date] !== undefined) return { ok: true as const, already: true, amount: checked[date]!, checked };
    const amount = rewardFor(season, cfg, date);
    checked[date] = amount;
    // 기록을 먼저 남겨서 두 번 받지 않게 해요
    await kvPutJson(key, checked, 60 * 86_400);
    if (amount > 0) {
      const label = season.kind === "newyear" ? "새해 달력" : "설날 출석";
      const user = addUserPoints(shopId, userId, amount, `${label} ${date}`);
      if (!user) return { ok: false as const, error: "사용자를 찾을 수 없어요." };
      await persistAsync();
    }
    return { ok: true as const, already: false, amount, checked };
  });
}
