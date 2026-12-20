import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from './db';
import { Rng } from '@/engine/rng';
import { BatLine, PitLine, StoredRatings, emptyBat, emptyPit, Position, Hand, GrowthType, Personality } from '@/engine/types';
import type { TrainPlan, Nutrition } from '@/engine/progression';

export const DAY = 86400000;
export const dayIdx = (d: Date) => Math.floor(d.getTime() / DAY);
export const dkey = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
export const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
export const uid = () => randomUUID();

export type Level = 'ONE' | 'TWO' | 'AMATEUR' | 'DRAFT' | 'FA' | 'RETIRED' | 'ABROAD';

export interface InjuryMeta { id: string; part: string; sev: number; start: number; until: number; text: string }
export interface PMeta {
  fd?: number; // fatigue 기준일(dayIdx)
  inj?: InjuryMeta | null;
  ret?: { until: number; pen: number } | null;
  slump?: { until: number; pen: number } | null;
  fame?: number;
  streak?: number;
  recent?: number[]; // 최근 경기 타격 결과(안타 여부)
  scout?: number; // 스카우트 평가 점수
  proYears?: number; // 프로 시즌 수
  oneDays?: number; // 올해 1군 등록 일수
  [k: string]: unknown;
}
export interface PRow {
  id: string; saveId: string; teamId: string | null; name: string; birthDate: Date; heightCm: number; weightKg: number;
  bats: Hand; throwsHand: 'R' | 'L'; position: Position; personality: Personality; growthType: GrowthType;
  ratings: StoredRatings; condition: number; fatigue: number; morale: number; level: Level; isUser: boolean; trust: number;
  draftYear: number | null; schoolYear: number | null; jersey: number | null; retired: boolean; meta: PMeta;
}
export interface TRow { id: string; saveId: string; league: 'KBO' | 'HS' | 'UNI'; name: string; city: string; short: string; color: string; wins: number; losses: number; draws: number; runsFor: number; runsAg: number }
export interface GRow {
  id: string; saveId: string; date: Date; season: number; kind: string; seriesKey: string | null;
  homeTeamId: string; awayTeamId: string; homeScore: number; awayScore: number; innings: number; played: boolean; userPlayed: boolean;
  log?: unknown; box?: unknown;
}
export interface SRow { id: string; playerId: string; saveId: string; season: number; teamName: string; scope: string; bat: BatLine; pit: PitLine }

export interface PostSeries { key: string; stage: 'WC' | 'SPO' | 'PO' | 'KS'; hi: string; lo: string; wHi: number; wLo: number; need: number; games: number; done: boolean }
export interface SaveMeta {
  cash: number; // 만원
  nutrition: Nutrition;
  lastPlan?: TrainPlan;
  dayPlan?: TrainPlan | null; // 진행 중인 하루(경기 대기)
  dayPhase?: 'MATCH' | null;
  hsActive?: boolean;
  uniActive?: boolean;
  amateurKind?: 'HS' | 'UNI';
  post?: { stage: 'NONE' | 'WC' | 'SPO' | 'PO' | 'KS' | 'DONE'; series: PostSeries[]; champion?: string; startedOn?: string } | null;
  amTour?: { rounds: string[][]; round: number } | null; // 아마추어 전국대회 진행
  draftDone?: number; // 드래프트가 진행된 시즌
  closedSeason?: number; // 시즌 결산이 끝난 시즌
  rolledYear?: number;
  lastStandings?: string[]; // 직전 시즌 순위(팀 id 순)
  userGameNo?: number;
  userTeamHistory?: string[];
  announced?: Record<string, boolean>;
  [k: string]: unknown;
}
export interface SaveRow {
  id: string; userId: string; currentDate: Date; season: number; stage: 'AMATEUR' | 'PRO'; userPlayerId: string | null;
  rngState: number; status: 'ACTIVE' | 'RETIRED'; liveMatch: unknown | null; meta: SaveMeta;
}

export interface NewsNew { id: string; saveId: string; date: Date; category: string; headline: string; body: string; important: boolean }
export interface EventNew {
  id: string; saveId: string; date: Date; kind: string; title: string; body: string; choices: unknown; payload: unknown; resolved: boolean; choiceId: string | null; result: string | null; expiresAt: Date | null;
}

export interface Ctx {
  save: SaveRow;
  teams: Map<string, TRow>;
  players: Map<string, PRow>;
  stats: Map<string, SRow>;
  games: Map<string, GRow>;
  byDate: Map<string, GRow[]>;
  rng: Rng;
  dirty: { players: Set<string>; teams: Set<string>; games: Set<string>; stats: Set<string>; save: boolean };
  created: { players: Set<string>; teams: Set<string>; games: Set<string>; stats: Set<string> };
  ins: {
    news: NewsNew[];
    events: EventNew[];
    training: { id: string; playerId: string; date: Date; action: string; intensity: number; delta: unknown; note: string }[];
    contracts: { id: string; playerId: string; teamName: string; startYear: number; years: number; salary: number; signingBonus: number; type: string; active: boolean }[];
    injuries: { id: string; playerId: string; part: string; severity: number; startDate: Date; expectedEnd: Date; endedAt: Date | null; description: string }[];
    careerLogs: { id: string; saveId: string; season: number; age: number; teamName: string; level: string; summary: string; data: unknown }[];
  };
  upd: { injuryEnd: { id: string; endedAt: Date }[]; contractOff: string[]; eventResolve: { id: string; choiceId: string; result: string }[]; contractNew?: never };
  deletes: { stats: string[] };
}

const num = (v: unknown, d = 0) => (typeof v === 'number' ? v : d);

export async function loadCtx(saveId: string, userId?: string): Promise<Ctx | null> {
  const s = await prisma.save.findUnique({ where: { id: saveId } });
  if (!s || (userId && s.userId !== userId)) return null;
  const [teams, players, stats, games] = await Promise.all([
    prisma.team.findMany({ where: { saveId } }),
    prisma.player.findMany({ where: { saveId, retired: false } }),
    prisma.seasonStat.findMany({ where: { saveId, season: s.season } }),
    prisma.game.findMany({ where: { saveId, season: s.season }, select: { id: true, saveId: true, date: true, season: true, kind: true, seriesKey: true, homeTeamId: true, awayTeamId: true, homeScore: true, awayScore: true, innings: true, played: true, userPlayed: true } }),
  ]);
  const meta = { cash: 0, nutrition: 'BALANCED', ...(s.meta as object) } as SaveMeta;
  const ctx: Ctx = {
    save: { id: s.id, userId: s.userId, currentDate: s.currentDate, season: s.season, stage: s.stage as 'AMATEUR' | 'PRO', userPlayerId: s.userPlayerId, rngState: s.rngState, status: s.status as 'ACTIVE' | 'RETIRED', liveMatch: s.liveMatch, meta },
    teams: new Map(teams.map((t) => [t.id, t as TRow])),
    players: new Map(),
    stats: new Map(),
    games: new Map(),
    byDate: new Map(),
    rng: new Rng(s.rngState),
    dirty: { players: new Set(), teams: new Set(), games: new Set(), stats: new Set(), save: false },
    created: { players: new Set(), teams: new Set(), games: new Set(), stats: new Set() },
    ins: { news: [], events: [], training: [], contracts: [], injuries: [], careerLogs: [] },
    upd: { injuryEnd: [], contractOff: [], eventResolve: [] },
    deletes: { stats: [] },
  };
  const today = dayIdx(s.currentDate);
  for (const p of players) {
    const row: PRow = { ...(p as unknown as PRow), ratings: p.ratings as unknown as StoredRatings, meta: (p.meta ?? {}) as PMeta, level: p.level as Level, bats: p.bats as Hand, throwsHand: p.throwsHand as 'R' | 'L', position: p.position as Position, personality: p.personality as Personality, growthType: p.growthType as GrowthType };
    // 지연 피로 회복(비사용자)
    if (!row.isUser && row.meta.fd !== undefined && row.meta.fd < today) {
      row.fatigue = Math.max(0, row.fatigue - (today - row.meta.fd) * 10.5);
      row.meta.fd = today;
    }
    ctx.players.set(row.id, row);
  }
  for (const st of stats) ctx.stats.set(`${st.playerId}|${st.scope}`, { ...(st as unknown as SRow), bat: { ...emptyBat(), ...(st.bat as object) }, pit: { ...emptyPit(), ...(st.pit as object) } });
  for (const g of games) { const row = g as unknown as GRow; ctx.games.set(g.id, row); indexGame(ctx, row); }
  return ctx;
}

export function indexGame(ctx: Ctx, g: GRow) {
  const k = dkey(g.date);
  const arr = ctx.byDate.get(k) ?? [];
  arr.push(g);
  ctx.byDate.set(k, arr);
}
export function addGame(ctx: Ctx, g: Omit<GRow, 'id' | 'saveId' | 'played' | 'userPlayed' | 'homeScore' | 'awayScore' | 'innings'> & Partial<GRow>): GRow {
  const row: GRow = { id: uid(), saveId: ctx.save.id, homeScore: 0, awayScore: 0, innings: 9, played: false, userPlayed: false, ...g } as GRow;
  ctx.games.set(row.id, row);
  indexGame(ctx, row);
  ctx.created.games.add(row.id);
  return row;
}
export function addPlayer(ctx: Ctx, p: PRow) { ctx.players.set(p.id, p); ctx.created.players.add(p.id); }
export function addTeam(ctx: Ctx, t: TRow) { ctx.teams.set(t.id, t); ctx.created.teams.add(t.id); }
export const markP = (ctx: Ctx, id: string) => { ctx.dirty.players.add(id); };
export const markT = (ctx: Ctx, id: string) => { ctx.dirty.teams.add(id); };
export const markG = (ctx: Ctx, id: string) => { ctx.dirty.games.add(id); };
export const markSave = (ctx: Ctx) => { ctx.dirty.save = true; };

export function statRow(ctx: Ctx, p: PRow, scope: string, teamName: string): SRow {
  const key = `${p.id}|${scope}`;
  let r = ctx.stats.get(key);
  if (!r) {
    r = { id: uid(), playerId: p.id, saveId: ctx.save.id, season: ctx.save.season, teamName, scope, bat: emptyBat(), pit: emptyPit() };
    ctx.stats.set(key, r);
    ctx.created.stats.add(r.id);
  }
  if (r.teamName !== teamName) { r.teamName = teamName; }
  ctx.dirty.stats.add(key);
  return r;
}

export function addNews(ctx: Ctx, category: string, headline: string, body = '', important = false, date?: Date) {
  ctx.ins.news.push({ id: uid(), saveId: ctx.save.id, date: date ?? ctx.save.currentDate, category, headline, body, important });
}

export const userPlayer = (ctx: Ctx): PRow | undefined => (ctx.save.userPlayerId ? ctx.players.get(ctx.save.userPlayerId) : undefined);
export const teamOf = (ctx: Ctx, p: PRow) => (p.teamId ? ctx.teams.get(p.teamId) : undefined);

export function roster(ctx: Ctx, teamId: string, level?: Level): PRow[] {
  const out: PRow[] = [];
  for (const p of ctx.players.values()) if (p.teamId === teamId && !p.retired && (!level || p.level === level)) out.push(p);
  return out;
}

const ser = (v: unknown) => JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;

export async function flushCtx(ctx: Ctx) {
  const ops: Prisma.PrismaPromise<unknown>[] = [];
  const sId = ctx.save.id;
  ctx.save.rngState = ctx.rng.state | 0;
  // 팀
  const newTeams = [...ctx.created.teams].map((id) => ctx.teams.get(id)!);
  if (newTeams.length) ops.push(prisma.team.createMany({ data: newTeams }));
  // 선수
  const newPlayers = [...ctx.created.players].map((id) => ctx.players.get(id)!).filter(Boolean);
  const pData = (p: PRow) => ({
    id: p.id, saveId: p.saveId, teamId: p.teamId, name: p.name, birthDate: p.birthDate, heightCm: p.heightCm, weightKg: p.weightKg, bats: p.bats, throwsHand: p.throwsHand,
    position: p.position, personality: p.personality, growthType: p.growthType, ratings: ser(p.ratings), condition: Math.round(p.condition), fatigue: Math.round(p.fatigue), morale: Math.round(p.morale),
    level: p.level, isUser: p.isUser, trust: Math.round(p.trust), draftYear: p.draftYear, schoolYear: p.schoolYear, jersey: p.jersey, retired: p.retired, meta: ser(p.meta),
  });
  // 세이브가 먼저 존재해야 하므로 신규 세이브 생성은 create.ts에서 처리
  if (newPlayers.length) {
    const BATCH = 400;
    for (let i = 0; i < newPlayers.length; i += BATCH) ops.push(prisma.player.createMany({ data: newPlayers.slice(i, i + BATCH).map(pData) }));
  }
  for (const id of ctx.dirty.players) {
    if (ctx.created.players.has(id)) continue;
    const p = ctx.players.get(id);
    if (!p) continue;
    const d = pData(p);
    const { id: _i, saveId: _s, ...rest } = d;
    void _i; void _s;
    ops.push(prisma.player.update({ where: { id }, data: rest }));
  }
  for (const id of ctx.dirty.teams) {
    if (ctx.created.teams.has(id)) continue;
    const t = ctx.teams.get(id);
    if (t) ops.push(prisma.team.update({ where: { id }, data: { wins: t.wins, losses: t.losses, draws: t.draws, runsFor: t.runsFor, runsAg: t.runsAg } }));
  }
  // 경기
  const gData = (g: GRow) => ({ id: g.id, saveId: g.saveId, date: g.date, season: g.season, kind: g.kind, seriesKey: g.seriesKey, homeTeamId: g.homeTeamId, awayTeamId: g.awayTeamId, homeScore: g.homeScore, awayScore: g.awayScore, innings: g.innings, played: g.played, userPlayed: g.userPlayed, log: g.log === undefined ? undefined : ser(g.log), box: g.box === undefined ? undefined : ser(g.box) });
  const newGames = [...ctx.created.games].map((id) => ctx.games.get(id)!).filter(Boolean);
  for (let i = 0; i < newGames.length; i += 800) ops.push(prisma.game.createMany({ data: newGames.slice(i, i + 800).map(gData) }));
  for (const id of ctx.dirty.games) {
    if (ctx.created.games.has(id)) continue;
    const g = ctx.games.get(id);
    if (!g) continue;
    ops.push(prisma.game.update({ where: { id }, data: { homeScore: g.homeScore, awayScore: g.awayScore, innings: g.innings, played: g.played, userPlayed: g.userPlayed, ...(g.log !== undefined ? { log: ser(g.log) } : {}), ...(g.box !== undefined ? { box: ser(g.box) } : {}) } }));
  }
  // 기록
  const newStats: SRow[] = [];
  for (const key of ctx.dirty.stats) {
    const r = ctx.stats.get(key);
    if (!r) continue;
    if (ctx.created.stats.has(r.id)) newStats.push(r);
    else ops.push(prisma.seasonStat.update({ where: { id: r.id }, data: { teamName: r.teamName, bat: ser(r.bat), pit: ser(r.pit) } }));
  }
  if (newStats.length) ops.push(prisma.seasonStat.createMany({ data: newStats.map((r) => ({ id: r.id, playerId: r.playerId, saveId: r.saveId, season: r.season, teamName: r.teamName, scope: r.scope, bat: ser(r.bat), pit: ser(r.pit) })) }));
  // 삽입 전용 행들
  if (ctx.ins.news.length) ops.push(prisma.newsItem.createMany({ data: ctx.ins.news }));
  if (ctx.ins.events.length) ops.push(prisma.careerEvent.createMany({ data: ctx.ins.events.map((e) => ({ ...e, choices: ser(e.choices), payload: ser(e.payload) })) }));
  if (ctx.ins.training.length) ops.push(prisma.trainingLog.createMany({ data: ctx.ins.training.map((t) => ({ ...t, delta: ser(t.delta) })) }));
  if (ctx.ins.contracts.length) ops.push(prisma.contract.createMany({ data: ctx.ins.contracts }));
  if (ctx.ins.injuries.length) ops.push(prisma.injury.createMany({ data: ctx.ins.injuries }));
  if (ctx.ins.careerLogs.length) ops.push(prisma.careerLog.createMany({ data: ctx.ins.careerLogs.map((c) => ({ ...c, data: ser(c.data) })) }));
  for (const u of ctx.upd.injuryEnd) ops.push(prisma.injury.update({ where: { id: u.id }, data: { endedAt: u.endedAt } }));
  for (const id of ctx.upd.contractOff) ops.push(prisma.contract.update({ where: { id }, data: { active: false } }));
  for (const u of ctx.upd.eventResolve) ops.push(prisma.careerEvent.update({ where: { id: u.id }, data: { resolved: true, choiceId: u.choiceId, result: u.result } }));
  ops.push(prisma.save.update({ where: { id: sId }, data: { currentDate: ctx.save.currentDate, season: ctx.save.season, stage: ctx.save.stage, userPlayerId: ctx.save.userPlayerId, rngState: ctx.save.rngState, status: ctx.save.status, liveMatch: ctx.save.liveMatch === null ? Prisma.DbNull : ser(ctx.save.liveMatch), meta: ser(ctx.save.meta) } }));
  await prisma.$transaction(ops);
  ctx.dirty = { players: new Set(), teams: new Set(), games: new Set(), stats: new Set(), save: false };
  ctx.created = { players: new Set(), teams: new Set(), games: new Set(), stats: new Set() };
  ctx.ins = { news: [], events: [], training: [], contracts: [], injuries: [], careerLogs: [] };
  ctx.upd = { injuryEnd: [], contractOff: [], eventResolve: [] };
  void num;
}
