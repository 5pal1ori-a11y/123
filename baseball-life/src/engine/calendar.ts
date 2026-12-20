// 일정 생성 (순수 함수)
const DAYMS = 86400000;
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const add = (d: Date, n: number) => new Date(d.getTime() + n * DAYMS);

export interface Fixture { date: Date; home: string; away: string; round: number }

/** 원형(circle) 라운드로빈: teams.length는 짝수 */
export function roundRobin(ids: string[]): [string, string][][] {
  const n = ids.length;
  const arr = [...ids];
  const rounds: [string, string][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) pairs.push([arr[i], arr[n - 1 - i]]);
    rounds.push(pairs);
    arr.splice(1, 0, arr.pop()!);
  }
  return rounds;
}

export const proSeasonStart = (year: number) => utc(year, 3, 28);
export const isAllStarBreak = (d: Date) => d.getUTCMonth() === 6 && d.getUTCDate() >= 13 && d.getUTCDate() <= 16;

/** KBO 정규시즌: 10개 구단, 팀당 144경기(상대 16경기). 월요일·올스타 휴식 제외 */
export function proSchedule(year: number, teamIds: string[]): Fixture[] {
  const rr = roundRobin(teamIds);
  const out: Fixture[] = [];
  let date = proSeasonStart(year);
  let round = 0;
  const total = 16 * rr.length;
  while (round < total) {
    const dow = date.getUTCDay();
    if (dow !== 1 && !isAllStarBreak(date)) {
      const cycle = Math.floor(round / rr.length);
      const r = round % rr.length;
      rr[r].forEach(([a, b], i) => {
        const flip = (cycle + r + i) % 2 === 0;
        out.push({ date, home: flip ? a : b, away: flip ? b : a, round });
      });
      round++;
    }
    date = add(date, 1);
  }
  return out;
}

/** 아마추어 리그: 토요일마다 한 라운드. 팀 수가 홀수/짝수 모두 허용(홀수는 부전승 제외) */
export function amateurSchedule(year: number, teamIds: string[], doubleRound: boolean): Fixture[] {
  const ids = teamIds.length % 2 ? [...teamIds, '__bye'] : [...teamIds];
  const rr = roundRobin(ids);
  const rounds = doubleRound ? [...rr, ...rr.map((r) => r.map(([a, b]) => [b, a] as [string, string]))] : rr;
  let date = utc(year, 3, 13);
  while (date.getUTCDay() !== 6) date = add(date, 1);
  const out: Fixture[] = [];
  rounds.forEach((pairs, idx) => {
    const d = add(date, idx * 7);
    for (const [a, b] of pairs) if (a !== '__bye' && b !== '__bye') out.push({ date: d, home: a, away: b, round: idx });
  });
  return out;
}

export const amateurTourneyStart = (year: number) => utc(year, 7, 10);
export const amateurTourneyRoundDate = (year: number, round: number) => add(amateurTourneyStart(year), round * 4);
export const draftDate = (year: number) => utc(year, 9, 15);
export const seasonCloseDate = (year: number) => utc(year, 11, 1);
export const salaryDeadline = (year: number) => utc(year, 12, 20);
export const newYearDate = (year: number) => utc(year, 1, 1);

export function proPhase(date: Date, postStage: string | null | undefined, regularDone: boolean): string {
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  if (postStage && postStage !== 'NONE' && postStage !== 'DONE') return '포스트시즌';
  if (m >= 11 || m === 1 || (m === 12)) return m === 1 ? '비시즌(개인훈련)' : '비시즌';
  if (m === 2 || (m === 3 && d < 28)) return '스프링캠프';
  if (regularDone) return postStage === 'DONE' ? '비시즌' : '포스트시즌 대기';
  return '정규시즌';
}
