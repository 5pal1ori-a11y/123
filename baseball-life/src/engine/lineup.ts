import { EPlayer, LineupSlot, TeamSetup } from './game';
import { FormState, batValue, effectiveRatings, overall } from './ratings';
import { FIELD_POSITIONS, Hand, isPitcherPos, Position, Ratings } from './types';

export interface RosterPlayer {
  id: string;
  name: string;
  pos: Position;
  bats: Hand;
  throws: 'R' | 'L';
  ratings: Ratings;
  form: FormState;
  healthy: boolean; // 부상 없음
  trust: number; // 감독 신뢰도 (사용자 선수 가산)
  isUser?: boolean;
}

const IF: Position[] = ['1B', '2B', '3B', 'SS'];
const OF: Position[] = ['LF', 'CF', 'RF'];
export function posFit(player: Position, target: Position): number {
  if (player === target) return 1;
  if (target === 'C' || player === 'C') return target === 'C' ? 0.55 : 0.8;
  if (IF.includes(player) && IF.includes(target)) return target === '1B' ? 0.96 : 0.9;
  if (OF.includes(player) && OF.includes(target)) return 0.93;
  if (target === '1B') return 0.9;
  return 0.84;
}

export function toEPlayer(p: RosterPlayer): EPlayer {
  return { id: p.id, name: p.name, pos: p.pos, bats: p.bats, throws: p.throws, r: effectiveRatings(p.ratings, p.form), isUser: p.isUser };
}

const score = (p: RosterPlayer, pos: Position) => {
  const base = overall(p.ratings, pos) * posFit(p.pos, pos);
  const form = (p.form.condition - 70) * 0.04 - Math.max(0, p.form.fatigue - 50) * 0.08;
  const fav = p.isUser ? (p.trust - 50) * 0.08 : (p.trust - 50) * 0.02;
  return base + form + fav;
};

export interface BuiltTeam {
  setup: TeamSetup;
  players: Record<string, EPlayer>;
  startingPitcher: string;
}

export function pickStarter(roster: RosterPlayer[], gameNo: number, rotationSize = 5): RosterPlayer | undefined {
  const sps = roster.filter((p) => p.pos === 'SP' && p.healthy).sort((a, b) => score(b, 'SP') - score(a, 'SP')).slice(0, rotationSize);
  if (!sps.length) {
    const any = roster.filter((p) => isPitcherPos(p.pos) && p.healthy).sort((a, b) => a.form.fatigue - b.form.fatigue);
    return any[0];
  }
  // 로테이션 순서는 id 정렬로 고정 → gameNo로 순환, 피로가 높으면 다음 투수
  const ordered = [...sps].sort((a, b) => a.id.localeCompare(b.id));
  for (let k = 0; k < ordered.length; k++) {
    const c = ordered[(gameNo + k) % ordered.length];
    if (c.form.fatigue <= 42) return c;
  }
  return [...ordered].sort((a, b) => a.form.fatigue - b.form.fatigue)[0];
}

export function buildTeam(info: { id: string; name: string; short: string }, roster: RosterPlayer[], gameNo: number, rotationSize = 5): BuiltTeam {
  let healthy = roster.filter((p) => p.healthy);
  // 부상자가 많아 경기를 구성할 수 없으면 가장 가벼운 부상자부터 강제 출전(규정상 최소 인원 보장)
  if (healthy.length < 13 || !healthy.some((p) => isPitcherPos(p.pos))) {
    const rest = roster.filter((p) => !p.healthy).sort((a, b) => a.form.fatigue - b.form.fatigue);
    healthy = [...healthy, ...rest.slice(0, Math.max(0, 14 - healthy.length))];
    if (!healthy.some((p) => isPitcherPos(p.pos))) { const pit = rest.find((p) => isPitcherPos(p.pos)); if (pit && !healthy.includes(pit)) healthy.push(pit); }
  }
  const starter = pickStarter(healthy, gameNo, rotationSize)!;
  const hitters = healthy.filter((p) => !isPitcherPos(p.pos) && p.form.fatigue <= 92);
  const used = new Set<string>();
  const assign: Partial<Record<Position, RosterPlayer>> = {};
  for (const pos of ['C', 'SS', 'CF', '2B', '3B', 'RF', 'LF', '1B'] as Position[]) {
    const cand = hitters.filter((h) => !used.has(h.id)).sort((a, b) => score(b, pos) - score(a, pos))[0];
    if (cand) { assign[pos] = cand; used.add(cand.id); }
  }
  // 야수가 부족하면 투수로 채우지 않고 남은 아무 선수 사용(극단적 경우)
  for (const pos of FIELD_POSITIONS) {
    if (!assign[pos]) {
      const any = healthy.find((p) => !used.has(p.id) && p.id !== starter.id);
      if (any) { assign[pos] = any; used.add(any.id); }
    }
  }
  const fielders = FIELD_POSITIONS.map((pos) => ({ pos, p: assign[pos]! }));
  const sorted = [...fielders].sort((a, b) => batValue(b.p.ratings) - batValue(a.p.ratings));
  const ord = [sorted[3], sorted[2], sorted[0], sorted[1], sorted[4], sorted[5], sorted[6], sorted[7]];
  const lineup: LineupSlot[] = ord.map((o) => ({ pid: o.p.id, pos: o.pos }));
  lineup.push({ pid: starter.id, pos: 'P' });
  const bench = healthy.filter((p) => !isPitcherPos(p.pos) && !used.has(p.id)).map((p) => p.id);
  const bullpenPl = healthy.filter((p) => isPitcherPos(p.pos) && p.id !== starter.id && p.form.fatigue <= 58);
  const roles: Record<string, 'SP' | 'RP' | 'CP'> = {};
  for (const p of healthy) if (isPitcherPos(p.pos)) roles[p.id] = p.pos as 'SP' | 'RP' | 'CP';
  const players: Record<string, EPlayer> = {};
  for (const p of healthy) players[p.id] = toEPlayer(p);
  return {
    setup: { id: info.id, name: info.name, short: info.short, lineup, bench, bullpen: bullpenPl.map((p) => p.id), roles },
    players,
    startingPitcher: starter.id,
  };
}
