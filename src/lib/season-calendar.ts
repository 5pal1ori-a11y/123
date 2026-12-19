/**
 * 시즌 달력 기간 (한국 시간 기준) — 서버와 화면이 같이 써요.
 * - 크리스마스: 12월 1일~25일 (문은 24일까지, 25일은 마무리 화면)
 * - 새해: 1월 1일~7일 출석 달력
 * - 설날: 설날 3일 전부터 3일 뒤까지 7일 출석 달력
 */

export type SeasonKind = "christmas" | "newyear" | "seollal";

/** 양력으로 본 설날 (음력 1월 1일) */
export const SEOLLAL: Record<number, string> = {
  2027: "2027-02-07",
  2028: "2028-01-26",
  2029: "2029-02-13",
  2030: "2030-02-03",
  2031: "2031-01-23",
  2032: "2032-02-11",
  2033: "2033-01-31",
  2034: "2034-02-19",
  2035: "2035-02-08",
};

export function kstParts(d = new Date()) {
  const t = new Date(d.getTime() + 9 * 3_600_000);
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
}

/** YYYY-MM-DD (한국 날짜) */
export function kstIso(d = new Date()) {
  const p = kstParts(d);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

function addDays(iso: string, n: number) {
  const t = new Date(`${iso}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export type CheckinSeason = {
  kind: "newyear" | "seollal";
  /** 기록을 나누는 이름 (예: newyear-2027) */
  id: string;
  title: string;
  /** 7일의 날짜 */
  days: string[];
  /** 보너스 날 (새해 첫날, 설날 당일) */
  bonusDate: string;
};

/** 오늘이 속한 출석 시즌 (새해 · 설날), 없으면 null */
export function checkinSeasonFor(d = new Date()): CheckinSeason | null {
  const today = kstIso(d);
  const { year } = kstParts(d);
  const ny = `${year}-01-01`;
  if (today >= ny && today <= addDays(ny, 6)) {
    return {
      kind: "newyear",
      id: `newyear-${year}`,
      title: "새해 달력",
      days: Array.from({ length: 7 }, (_, i) => addDays(ny, i)),
      bonusDate: ny,
    };
  }
  const sl = SEOLLAL[year];
  if (sl && today >= addDays(sl, -3) && today <= addDays(sl, 3)) {
    return {
      kind: "seollal",
      id: `seollal-${year}`,
      title: "설날 출석 달력",
      days: Array.from({ length: 7 }, (_, i) => addDays(sl, i - 3)),
      bonusDate: sl,
    };
  }
  return null;
}

/** 크리스마스 기간 (12월 1일~25일) */
export function isChristmasPeriod(d = new Date()) {
  const p = kstParts(d);
  return p.month === 12 && p.day <= 25;
}

/** 지금 첫 화면에 걸 시즌 */
export function activeSeason(d = new Date()): SeasonKind | null {
  if (isChristmasPeriod(d)) return "christmas";
  return checkinSeasonFor(d)?.kind ?? null;
}
