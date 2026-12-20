import { prisma } from './db';
import { Ctx, PRow, TRow, addPlayer, addTeam, flushCtx, uid, utc, addNews, SaveMeta } from './ctx';
import { Rng, clamp } from '@/engine/rng';
import { AMATEUR_SLOTS, PRO_SLOTS, amateurQuality, generatePlayer, proAge, proQuality } from '@/engine/generate';
import { HS_COLORS, HS_NAMES, HS_CITIES, PRO_TEAMS, UNI_NAMES } from '@/engine/names';
import { GrowthType, Hand, Personality, Position, RKey, StoredRatings, TRAINABLE } from '@/engine/types';
import { overall, ratingsOnly } from '@/engine/ratings';
import { scheduleSeason } from './season';

export interface CreateInput {
  name: string;
  birthDate: string;
  heightCm: number;
  weightKg: number;
  bats: Hand;
  throwsHand: 'R' | 'L';
  position: Position;
  schoolIndex: number;
  personality: Personality;
  growthType: GrowthType;
  /** -2(현재 기량 중시) ~ +2(잠재력 중시) */
  focus: number;
  alloc: Partial<Record<RKey, number>>;
  seed: number;
}
export const ALLOC_TOTAL = 24;
export const ALLOC_MAX = 10;
export const START_DATE = utc(2027, 3, 1);

export function buildUserRatings(inp: CreateInput): { ratings: StoredRatings; ovr: number } {
  const rng = new Rng(inp.seed >>> 0);
  const focus = clamp(Math.round(inp.focus), -2, 2);
  const potential = clamp(64 + focus * 5 + rng.normal(0, 5), 45, 92);
  const g = generatePlayer({ rng, age: 18, position: inp.position, quality: 51.5 - focus * 2.2 + rng.normal(0, 1.2), spread: 6, potential, growthType: inp.growthType, personality: inp.personality });
  let r = g.ratings;
  let left = ALLOC_TOTAL;
  for (const k of Object.keys(inp.alloc) as RKey[]) {
    if (!TRAINABLE.includes(k)) continue;
    const pts = Math.min(ALLOC_MAX, Math.max(0, Math.round(inp.alloc[k] ?? 0)), left);
    left -= pts;
    r = { ...r, [k]: Math.min(99, r[k] + pts), caps: { ...r.caps, [k]: Math.max(r.caps[k] ?? 0, r[k] + pts + 4) } };
  }
  return { ratings: r, ovr: overall(ratingsOnly(r), inp.position) };
}

function shiftTeam(players: PRow[], target: number) {
  const ones = players.filter((p) => p.level === 'ONE');
  const mean = ones.reduce((a, p) => a + overall(ratingsOnly(p.ratings), p.position), 0) / ones.length;
  const d = target - mean;
  for (const p of players) {
    const r = p.ratings;
    for (const k of TRAINABLE) {
      if (k === 'durability') continue;
      r[k] = clamp(r[k] + d * (p.position === 'SP' || p.position === 'RP' || p.position === 'CP' ? (['contact', 'power', 'eye', 'speed', 'defense', 'arm', 'clutch'].includes(k) ? 0 : 1) : (['velocity', 'stuff', 'command', 'breaking', 'stamina', 'composure', 'pressure'].includes(k) ? 0 : 1)), 3, 99);
      r.caps[k] = Math.max((r.caps[k] ?? r[k]) + d, r[k]);
    }
    r.potential = Math.max(r.potential, overall(ratingsOnly(r), p.position) + 1);
  }
}

export function basePlayerRow(ctx: Ctx, g: ReturnType<typeof generatePlayer>, over: Partial<PRow> & { birthDate: Date }): PRow {
  return {
    id: uid(), saveId: ctx.save.id, teamId: null, name: g.name, heightCm: g.heightCm, weightKg: g.weightKg, bats: g.bats, throwsHand: g.throwsHand,
    position: g.position, personality: g.personality, growthType: g.growthType, ratings: g.ratings, condition: 78 + Math.round(ctx.rng.range(0, 14)), fatigue: Math.round(ctx.rng.range(0, 14)),
    morale: 60, level: 'ONE', isUser: false, trust: 50, draftYear: null, schoolYear: null, jersey: null, retired: false, meta: {}, ...over,
  };
}

export function birthFor(ctx: Ctx, age: number, on: Date): Date {
  return new Date(Date.UTC(on.getUTCFullYear() - age, ctx.rng.int(0, 11), ctx.rng.int(1, 28)));
}

export function genProTeam(ctx: Ctx, team: TRow, on: Date, target?: number) {
  const rng = ctx.rng;
  const made: PRow[] = [];
  const nums = rng.shuffle(Array.from({ length: 99 }, (_, i) => i + 1));
  PRO_SLOTS.forEach((s, i) => {
    const age = proAge(rng, s.level);
    const g = generatePlayer({ rng, age, position: s.pos, quality: proQuality(rng, s.level) });
    const row = basePlayerRow(ctx, g, { teamId: team.id, level: s.level, birthDate: birthFor(ctx, age, on), jersey: nums[i], meta: { proYears: Math.max(0, age - 20 + rng.int(-1, 1)) } });
    made.push(row);
  });
  shiftTeam(made, target ?? 54.5);
  for (const p of made) addPlayer(ctx, p);
  return made;
}

export function genAmateurTeam(ctx: Ctx, team: TRow, kind: 'HS' | 'UNI', on: Date) {
  const rng = ctx.rng;
  const years = kind === 'HS' ? [3, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1] : [4, 4, 4, 4, 3, 3, 3, 3, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1];
  const ys = rng.shuffle([...years]);
  const nums = rng.shuffle(Array.from({ length: 30 }, (_, i) => i + 1));
  AMATEUR_SLOTS.forEach((pos, i) => {
    const sy = ys[i];
    const age = kind === 'HS' ? 15 + sy : 17 + sy;
    const g = generatePlayer({ rng, age, position: pos, quality: amateurQuality(rng, kind) });
    addPlayer(ctx, basePlayerRow(ctx, g, { teamId: team.id, level: 'AMATEUR', birthDate: birthFor(ctx, age, on), schoolYear: sy, jersey: nums[i], meta: {} }));
  });
}

export function makeTeamRow(ctx: Ctx, league: 'KBO' | 'HS' | 'UNI', name: string, city: string, short: string, color: string): TRow {
  const t: TRow = { id: uid(), saveId: ctx.save.id, league, name, city, short, color, wins: 0, losses: 0, draws: 0, runsFor: 0, runsAg: 0 };
  addTeam(ctx, t);
  return t;
}

export function schoolList() {
  return HS_NAMES.map((n, i) => ({ index: i, name: `${n}고등학교`, short: `${n}고`, city: HS_CITIES[i] }));
}

export async function createSave(userId: string, inp: CreateInput): Promise<string> {
  const saveId = uid();
  const seed = ((Math.random() * 4294967296) >>> 0) | 0;
  const meta: SaveMeta = { cash: 150, nutrition: 'BALANCED', hsActive: true, amateurKind: 'HS', post: null, announced: {}, userGameNo: 0 };
  await prisma.save.create({ data: { id: saveId, userId, currentDate: START_DATE, season: 2027, stage: 'AMATEUR', rngState: seed, meta: meta as object } });
  const ctx: Ctx = {
    save: { id: saveId, userId, currentDate: START_DATE, season: 2027, stage: 'AMATEUR', userPlayerId: null, rngState: seed, status: 'ACTIVE', liveMatch: null, meta },
    teams: new Map(), players: new Map(), stats: new Map(), games: new Map(), byDate: new Map(), rng: new Rng(seed),
    dirty: { players: new Set(), teams: new Set(), games: new Set(), stats: new Set(), save: true },
    created: { players: new Set(), teams: new Set(), games: new Set(), stats: new Set() },
    ins: { news: [], events: [], training: [], contracts: [], injuries: [], careerLogs: [] },
    upd: { injuryEnd: [], contractOff: [], eventResolve: [] }, deletes: { stats: [] },
  };
  // 프로 10개 구단
  for (const def of PRO_TEAMS) {
    const t = makeTeamRow(ctx, 'KBO', def.name, def.city, def.short, def.color);
    genProTeam(ctx, t, START_DATE, 54.5 + ctx.rng.normal(0, 1.1));
  }
  // 고교 16개
  const hsTeams: TRow[] = [];
  HS_NAMES.forEach((n, i) => {
    const t = makeTeamRow(ctx, 'HS', `${n}고등학교`, HS_CITIES[i], `${n}고`, HS_COLORS[i]);
    genAmateurTeam(ctx, t, 'HS', START_DATE);
    hsTeams.push(t);
  });
  // 사용자 선수
  const school = hsTeams[clamp(inp.schoolIndex, 0, 15)];
  const { ratings } = buildUserRatings(inp);
  const birth = new Date(inp.birthDate + 'T00:00:00Z');
  const user: PRow = {
    id: uid(), saveId, teamId: school.id, name: inp.name, birthDate: birth, heightCm: inp.heightCm, weightKg: inp.weightKg, bats: inp.bats, throwsHand: inp.throwsHand,
    position: inp.position, personality: inp.personality, growthType: inp.growthType, ratings, condition: 85, fatigue: 5, morale: 65, level: 'AMATEUR', isUser: true, trust: 50,
    draftYear: null, schoolYear: 3, jersey: 18, retired: false, meta: { fame: 1, scout: 0, proYears: 0 },
  };
  addPlayer(ctx, user);
  ctx.save.userPlayerId = user.id;
  scheduleSeason(ctx);
  addNews(ctx, 'PLAYER', `${school.short} ${user.name}, 고교 마지막 시즌 시작`, `${school.name} 3학년 ${user.name}(${inp.position}). 올해 가을 프로 드래프트를 향한 마지막 도전이 시작됩니다.`, true);
  addNews(ctx, 'LEAGUE', '2027 KBO 시즌 개막 준비', '10개 구단이 3월 28일 개막을 앞두고 막바지 담금질에 들어갔습니다.');
  await flushCtx(ctx);
  return saveId;
}
