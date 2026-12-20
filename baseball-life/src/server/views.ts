import { prisma } from './db';
import { Ctx, GRow, PRow, dayIdx, dkey, userPlayer } from './ctx';
import { ACTION_INFO, LESSON_COST, blockedActions, PART_LABEL, SEVERITY_LABEL, TrainAction } from '@/engine/progression';
import { overall, ratingsOnly, velocityKmh, ageOn, grade } from '@/engine/ratings';
import { BatLine, PitLine, POSITION_LABEL, RATING_LABEL, GROWTH_LABEL, PERSONALITY_LABEL, PERSONALITY_DESC, RKey, avg, obp, slg, ops, era, whip, innings, emptyBat, emptyPit, isPitcherPos, addInto, BAT_KEYS, PIT_KEYS } from '@/engine/types';
import { KIND_LABEL, kindLevel } from './sim';
import { proTeams, standings, qualifiedBatters, qualifiedPitchers, scoutValue, regularDone } from './season';
import { marketSalary, fmtWon } from '@/engine/contracts';
import { proPhase } from '@/engine/calendar';
import { LiveMatch } from './day';
import { GameState, basesText, currentBatterId, currentPitcherId, userRole } from '@/engine/game';

const ovrOf = (p: PRow) => overall(ratingsOnly(p.ratings), p.position);
const r1 = (n: number) => Math.round(n * 10) / 10;

export function phaseLabel(ctx: Ctx): string {
  const d = ctx.save.currentDate;
  const m = ctx.save.meta;
  const mo = d.getUTCMonth() + 1, da = d.getUTCDate();
  const u = userPlayer(ctx);
  if (ctx.save.status === 'RETIRED') return '은퇴';
  if (u?.level === 'AMATEUR') {
    if (mo >= 7 && (mo < 8 || (mo === 8 && da <= 31)) && m.amTour) return m.hsActive ? '전국 고교야구 대회' : '전국 대학야구 대회';
    if (mo === 9 && da >= 10 && m.draftDone !== ctx.save.season) return '드래프트 시즌';
    if (mo >= 3 && mo <= 6) return m.hsActive ? '고교야구 리그' : '대학야구 리그';
    if (mo === 7 || mo === 8) return m.hsActive ? '전국대회·여름훈련' : '여름훈련';
    return '시즌 후 · 훈련기간';
  }
  return proPhase(d, m.post?.stage, regularDone(ctx));
}

export function ratingRows(p: PRow) {
  const r = p.ratings;
  const pitcher = isPitcherPos(p.position);
  const mk = (k: RKey) => ({ key: k, label: RATING_LABEL[k], value: r1(r[k]), cap: r1(r.caps[k] ?? r[k]) });
  return {
    bat: BAT_KEYS.map(mk), pit: PIT_KEYS.map(mk),
    common: (['mental', 'durability', 'potential', 'growth'] as RKey[]).map(mk),
    primary: pitcher ? 'pit' : 'bat',
  };
}

export function profile(ctx: Ctx, p: PRow) {
  const team = ctx.teams.get(p.teamId ?? '');
  const today = dayIdx(ctx.save.currentDate);
  const r = ratingsOnly(p.ratings);
  const inj = p.meta.inj && p.meta.inj.until > today ? { part: PART_LABEL[p.meta.inj.part as keyof typeof PART_LABEL] ?? p.meta.inj.part, sev: SEVERITY_LABEL[p.meta.inj.sev], text: p.meta.inj.text, daysLeft: Math.max(1, Math.ceil(p.meta.inj.until - today)), severity: p.meta.inj.sev } : null;
  const levelLabel = p.level === 'ONE' ? '1군' : p.level === 'TWO' ? '2군' : p.level === 'AMATEUR' ? (ctx.save.meta.hsActive ? `고교 ${p.schoolYear}학년` : `대학 ${p.schoolYear}학년`) : p.level === 'ABROAD' ? '해외' : p.level === 'RETIRED' ? '은퇴' : p.level;
  return {
    id: p.id, name: p.name, age: ageOn(p.birthDate, ctx.save.currentDate), birth: dkey(p.birthDate), heightCm: p.heightCm, weightKg: p.weightKg,
    bats: p.bats, throws: p.throwsHand, position: p.position, positionLabel: POSITION_LABEL[p.position], jersey: p.jersey,
    team: team ? { id: team.id, name: team.name, short: team.short, color: team.color } : null, level: p.level, levelLabel,
    personality: p.personality, personalityLabel: PERSONALITY_LABEL[p.personality], personalityDesc: PERSONALITY_DESC[p.personality], growthType: GROWTH_LABEL[p.growthType],
    ovr: r1(overall(r, p.position)), grade: grade(overall(r, p.position)), potential: r1(p.ratings.potential),
    condition: Math.round(p.condition), fatigue: Math.round(p.fatigue), morale: Math.round(p.morale), trust: Math.round(p.trust), fame: Math.round((p.meta.fame as number) ?? 0),
    velocityKmh: isPitcherPos(p.position) ? velocityKmh(p.ratings.velocity) : null,
    injury: inj, slump: p.meta.slump && p.meta.slump.until > today ? { daysLeft: Math.ceil(p.meta.slump.until - today) } : null,
    returning: p.meta.ret && p.meta.ret.until > today ? { daysLeft: Math.ceil(p.meta.ret.until - today) } : null,
    ratings: ratingRows(p),
  };
}

function gameLine(ctx: Ctx, g: GRow, myTeam?: string | null) {
  const h = ctx.teams.get(g.homeTeamId), a = ctx.teams.get(g.awayTeamId);
  return { id: g.id, date: dkey(g.date), kind: g.kind, kindLabel: KIND_LABEL[g.kind] ?? g.kind, seriesKey: g.seriesKey, home: h?.short, away: a?.short, homeId: g.homeTeamId, awayId: g.awayTeamId, homeScore: g.homeScore, awayScore: g.awayScore, played: g.played, innings: g.innings, mine: !!myTeam && (g.homeTeamId === myTeam || g.awayTeamId === myTeam) };
}

export function statLines(bat: BatLine, pit: PitLine) {
  return {
    bat: { g: bat.g, pa: bat.pa, ab: bat.ab, r: bat.r, h: bat.h, d2: bat.d2, d3: bat.d3, hr: bat.hr, rbi: bat.rbi, sb: bat.sb, cs: bat.cs, bb: bat.bb + bat.hbp, so: bat.so, avg: avg(bat), obp: obp(bat), slg: slg(bat), ops: ops(bat) },
    pit: { g: pit.g, gs: pit.gs, w: pit.w, l: pit.l, sv: pit.sv, hd: pit.hd, ip: innings(pit.outs), outs: pit.outs, h: pit.h, hr: pit.hr, bb: pit.bb + pit.hbp, so: pit.so, er: pit.er, era: era(pit), whip: whip(pit), np: pit.np },
  };
}

export function userGames(ctx: Ctx, p: PRow, n = 8) {
  const mine = [...ctx.games.values()].filter((g) => (g.homeTeamId === p.teamId || g.awayTeamId === p.teamId) && kindLevel(g.kind) === p.level);
  const upcoming = mine.filter((g) => !g.played).sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, n).map((g) => gameLine(ctx, g, p.teamId));
  const recent = mine.filter((g) => g.played).sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, n).map((g) => gameLine(ctx, g, p.teamId));
  return { upcoming, recent };
}

export async function dashboardView(ctx: Ctx) {
  const p = userPlayer(ctx)!;
  const pf = profile(ctx, p);
  const { upcoming, recent } = userGames(ctx, p, 5);
  const today = (ctx.byDate.get(dkey(ctx.save.currentDate)) ?? []).map((g) => gameLine(ctx, g, p.teamId));
  const scopes = p.level === 'AMATEUR' ? [ctx.save.meta.hsActive ? 'HS' : 'UNI'] : ['KBO', 'KBO2'];
  const seasonStats = scopes.map((sc) => {
    const r = ctx.stats.get(`${p.id}|${sc}`);
    return { scope: sc, ...statLines(r?.bat ?? emptyBat(), r?.pit ?? emptyPit()) };
  });
  const [news, events] = await Promise.all([
    prisma.newsItem.findMany({ where: { saveId: ctx.save.id }, orderBy: [{ date: 'desc' }, { id: 'desc' }], take: 6 }),
    prisma.careerEvent.findMany({ where: { saveId: ctx.save.id, resolved: false }, orderBy: { date: 'desc' } }),
  ]);
  const alerts: { level: 'danger' | 'warn' | 'info'; text: string; href?: string }[] = [];
  if (pf.injury) alerts.push({ level: 'danger', text: `${pf.injury.part} ${pf.injury.text} — 약 ${pf.injury.daysLeft}일 결장`, href: '/training' });
  if (pf.fatigue >= 70) alerts.push({ level: 'warn', text: `피로도가 ${pf.fatigue}입니다. 휴식을 고려하세요.`, href: '/training' });
  if (pf.slump) alerts.push({ level: 'warn', text: `슬럼프 지속 중 (약 ${pf.slump.daysLeft}일)` });
  for (const e of events) alerts.push({ level: (e.payload as { blocking?: boolean }).blocking ? 'danger' : 'info', text: `${e.title}`, href: '/career' });
  if (ctx.save.liveMatch) alerts.push({ level: 'danger', text: '진행 중인 경기가 있습니다.', href: '/match' });
  return {
    profile: pf, date: dkey(ctx.save.currentDate), season: ctx.save.season, phase: phaseLabel(ctx), cash: ctx.save.meta.cash, status: ctx.save.status,
    today, upcoming, recent, seasonStats, alerts,
    news: news.map((n) => ({ id: n.id, date: dkey(n.date), category: n.category, headline: n.headline, body: n.body, important: n.important })),
    liveMatch: !!ctx.save.liveMatch, lastPlan: ctx.save.meta.lastPlan ?? null,
  };
}

export async function statusView(ctx: Ctx) {
  const p = userPlayer(ctx)!;
  const events = await prisma.careerEvent.count({ where: { saveId: ctx.save.id, resolved: false } });
  const team = ctx.teams.get(p.teamId ?? '');
  return { date: dkey(ctx.save.currentDate), season: ctx.save.season, phase: phaseLabel(ctx), name: p.name, team: team?.short ?? '무소속', teamColor: team?.color ?? '#0b6b3a', levelLabel: profile(ctx, p).levelLabel, position: p.position, cash: ctx.save.meta.cash, pendingEvents: events, liveMatch: !!ctx.save.liveMatch, status: ctx.save.status, ovr: r1(ovrOf(p)) };
}

export async function trainingView(ctx: Ctx) {
  const p = userPlayer(ctx)!;
  const pf = profile(ctx, p);
  const today = dayIdx(ctx.save.currentDate);
  const inj = p.meta.inj && p.meta.inj.until > today ? p.meta.inj : null;
  const blocked = inj ? blockedActions(inj.part as never, inj.sev) : [];
  const logs = await prisma.trainingLog.findMany({ where: { playerId: p.id }, orderBy: { date: 'desc' }, take: 14 });
  const { upcoming } = userGames(ctx, p, 7);
  const todayGame = (ctx.byDate.get(dkey(ctx.save.currentDate)) ?? []).find((g) => !g.played && (g.homeTeamId === p.teamId || g.awayTeamId === p.teamId) && kindLevel(g.kind) === p.level);
  const actions = (Object.keys(ACTION_INFO) as TrainAction[]).map((k) => ({ key: k, label: ACTION_INFO[k].label, desc: ACTION_INFO[k].desc, blocked: blocked.includes(k) || (k === 'LESSON' && ctx.save.meta.cash < LESSON_COST), fatigue: ACTION_INFO[k].fatigue, targets: Object.keys(ACTION_INFO[k].weights) }));
  return {
    profile: pf, actions, cash: ctx.save.meta.cash, lessonCost: LESSON_COST, nutrition: ctx.save.meta.nutrition ?? 'BALANCED', autoGames: !!ctx.save.meta.autoGames,
    gameToday: !!todayGame, upcoming, lastPlan: ctx.save.meta.lastPlan ?? null,
    lessonTargets: (pf.ratings.primary === 'pit' ? [...PIT_KEYS, 'mental'] : [...BAT_KEYS, 'mental']).map((k) => ({ key: k, label: RATING_LABEL[k as RKey] })),
    logs: logs.map((l) => ({ date: dkey(l.date), action: ACTION_INFO[l.action as TrainAction]?.label ?? l.action, intensity: l.intensity, delta: l.delta, note: l.note })),
    hist: (p.meta.hist as { d: string; o: number }[] | undefined) ?? [],
    liveMatch: !!ctx.save.liveMatch, date: dkey(ctx.save.currentDate), phase: phaseLabel(ctx),
  };
}

export async function playerView(ctx: Ctx) {
  const p = userPlayer(ctx)!;
  const injuries = await prisma.injury.findMany({ where: { playerId: p.id }, orderBy: { startDate: 'desc' }, take: 10 });
  return {
    profile: profile(ctx, p), hist: (p.meta.hist as { d: string; o: number }[] | undefined) ?? [],
    injuries: injuries.map((i) => ({ id: i.id, part: PART_LABEL[i.part as keyof typeof PART_LABEL] ?? i.part, severity: SEVERITY_LABEL[i.severity], text: i.description, start: dkey(i.startDate), end: i.endedAt ? dkey(i.endedAt) : null, expected: dkey(i.expectedEnd) })),
    scout: p.level === 'AMATEUR' ? scoutInfo(ctx, p) : null,
  };
}

export function scoutInfo(ctx: Ctx, p: PRow) {
  const pool = [...ctx.players.values()].filter((x) => x.level === 'AMATEUR' && !x.retired && (x.schoolYear ?? 0) >= 3);
  const ranked = pool.map((x) => ({ x, v: scoutValue(ctx, x) })).sort((a, b) => b.v - a.v);
  const rank = ranked.findIndex((r) => r.x.id === p.id) + 1;
  return {
    rank, total: ranked.length, estPick: rank > 100 ? '지명권 밖' : `전체 약 ${rank}순위`, score: r1(scoutValue(ctx, p)),
    top: ranked.slice(0, 20).map((r, i) => ({ rank: i + 1, id: r.x.id, name: r.x.name, pos: r.x.position, team: ctx.teams.get(r.x.teamId ?? '')?.short ?? '-', year: r.x.schoolYear, ovr: r1(ovrOf(r.x)), pot: r1(r.x.ratings.potential), score: r1(r.v), me: r.x.isUser })),
  };
}

export async function recordsView(ctx: Ctx, query: URLSearchParams) {
  const p = userPlayer(ctx)!;
  const all = await prisma.seasonStat.findMany({ where: { playerId: p.id }, orderBy: [{ season: 'asc' }, { scope: 'asc' }] });
  const seasons = all.map((r) => ({ season: r.season, scope: r.scope, team: r.teamName, ...statLines({ ...emptyBat(), ...(r.bat as object) }, { ...emptyPit(), ...(r.pit as object) }) }));
  const car: Record<string, { bat: BatLine; pit: PitLine }> = {};
  for (const r of all) { const c = (car[r.scope] ??= { bat: emptyBat(), pit: emptyPit() }); addInto(c.bat, r.bat as object); addInto(c.pit, r.pit as object); }
  const career = Object.entries(car).map(([scope, v]) => ({ scope, ...statLines(v.bat, v.pit) }));
  const rows = await prisma.game.findMany({ where: { saveId: ctx.save.id, userPlayed: true }, orderBy: { date: 'desc' }, take: 25 });
  const gameLog = rows.map((g) => {
    const box = g.box as { bat?: Record<string, BatLine>; pit?: Record<string, PitLine> } | null;
    const b = box?.bat?.[p.id]; const pt = box?.pit?.[p.id];
    const mine = g.homeTeamId === p.teamId || g.awayTeamId === p.teamId;
    void mine;
    return { id: g.id, date: dkey(g.date), kind: KIND_LABEL[g.kind] ?? g.kind, score: `${g.awayScore}:${g.homeScore}`, bat: b ? `${b.ab}타수 ${b.h}안타${b.hr ? ` ${b.hr}홈런` : ''}${b.rbi ? ` ${b.rbi}타점` : ''}${b.bb ? ` ${b.bb}볼넷` : ''}${b.so ? ` ${b.so}삼진` : ''}` : null, pit: pt ? `${innings(pt.outs)}이닝 ${pt.h}피안타 ${pt.er}자책 ${pt.so}K ${pt.bb}BB${pt.w ? ' 승' : pt.l ? ' 패' : pt.sv ? ' 세' : pt.hd ? ' 홀' : ''}` : null, pos: p.position };
  });
  // 통산 순위(리그 경력자 내 현재 시즌 기록 비교)
  return { profile: profile(ctx, p), seasons, career, gameLog, isPitcher: isPitcherPos(p.position) };
}

function batTable(ctx: Ctx, scope: string, mult: number) {
  return qualifiedBatters(ctx, scope, mult).map((b) => ({ id: b.p.id, name: b.p.name, team: b.team, pos: b.p.position, me: b.p.isUser, ...statLines(b.s, emptyPit()).bat }));
}
function pitTable(ctx: Ctx, scope: string, mult: number) {
  return qualifiedPitchers(ctx, scope, mult).map((b) => ({ id: b.p.id, name: b.p.name, team: b.team, pos: b.p.position, me: b.p.isUser, ...statLines(emptyBat(), b.s).pit }));
}

export async function leagueView(ctx: Ctx, query: URLSearchParams) {
  const p = userPlayer(ctx)!;
  const tab = query.get('tab') ?? 'standings';
  const amateur = p.level === 'AMATEUR';
  const league: 'KBO' | 'HS' | 'UNI' = query.get('league') === 'KBO' ? 'KBO' : amateur ? (ctx.save.meta.hsActive ? 'HS' : 'UNI') : 'KBO';
  const base = { tab, league, amateur, phase: phaseLabel(ctx), season: ctx.save.season, myTeamId: p.teamId, hasAmateur: !!(ctx.save.meta.hsActive || ctx.save.meta.uniActive), amateurLeague: ctx.save.meta.hsActive ? 'HS' : ctx.save.meta.uniActive ? 'UNI' : null };
  if (tab === 'standings') {
    const st = standings(ctx, league);
    const top = st[0];
    return { ...base, standings: st.map((t, i) => ({ rank: i + 1, id: t.id, name: t.name, short: t.short, color: t.color, w: t.wins, l: t.losses, d: t.draws, pct: t.wins + t.losses ? t.wins / (t.wins + t.losses) : 0, gb: top ? ((top.wins - t.wins) + (t.losses - top.losses)) / 2 : 0, rf: t.runsFor, ra: t.runsAg })), post: ctx.save.meta.post ?? null, champion: (ctx.save.meta.post as { champion?: string } | null)?.champion ? ctx.teams.get((ctx.save.meta.post as { champion?: string }).champion!)?.name : null, teamNames: Object.fromEntries([...ctx.teams.values()].map((t) => [t.id, t.short])) };
  }
  if (tab === 'leaders') {
    const scope = league === 'KBO' ? 'KBO' : league;
    const mult = league === 'KBO' ? 3.1 : 0;
    const bats = batTable(ctx, scope, mult);
    const pits = pitTable(ctx, scope, league === 'KBO' ? 1.0 : 0);
    const top = <T,>(a: T[], f: (x: T) => number, n = 10, asc = false) => [...a].sort((x, y) => (asc ? f(x) - f(y) : f(y) - f(x))).slice(0, n);
    return { ...base, batting: { avg: top(bats, (b) => b.avg), hr: top(bats, (b) => b.hr), rbi: top(bats, (b) => b.rbi), sb: top(bats, (b) => b.sb), ops: top(bats, (b) => b.ops) }, pitching: { era: top(pits, (b) => b.era, 10, true), w: top(pits, (b) => b.w), so: top(pits, (b) => b.so), sv: top(pits, (b) => b.sv), hd: top(pits, (b) => b.hd) } };
  }
  if (tab === 'schedule') {
    const from = query.get('from') ?? dkey(ctx.save.currentDate);
    const fromD = new Date(from + 'T00:00:00Z');
    const days: { date: string; games: ReturnType<typeof gameLine>[] }[] = [];
    for (let i = -3; i < 4; i++) {
      const d = new Date(fromD.getTime() + i * 86400000);
      const games = (ctx.byDate.get(dkey(d)) ?? []).filter((g) => (g.kind === 'KBO' || ['WC', 'SPO', 'PO', 'KS'].includes(g.kind)) ? league === 'KBO' : league !== 'KBO' ? ['HS', 'HSTOUR', 'UNI', 'UNITOUR'].includes(g.kind) : false).map((g) => gameLine(ctx, g, p.teamId));
      days.push({ date: dkey(d), games });
    }
    return { ...base, days, from };
  }
  if (tab === 'teams') {
    const teams = [...ctx.teams.values()].filter((t) => t.league === league);
    const tid = query.get('team') ?? p.teamId ?? teams[0].id;
    const t = ctx.teams.get(tid) ?? teams[0];
    const level = query.get('level') === 'TWO' ? 'TWO' : league === 'KBO' ? 'ONE' : 'AMATEUR';
    const players = [...ctx.players.values()].filter((x) => x.teamId === t.id && x.level === level && !x.retired).sort((a, b) => ovrOf(b) - ovrOf(a));
    const today = dayIdx(ctx.save.currentDate);
    return { ...base, teams: teams.map((x) => ({ id: x.id, short: x.short, name: x.name })), team: { id: t.id, name: t.name, color: t.color }, level, roster: players.map((x) => ({ id: x.id, name: x.name, pos: x.position, age: ageOn(x.birthDate, ctx.save.currentDate), ovr: r1(ovrOf(x)), pot: league === 'KBO' ? null : r1(x.ratings.potential), me: x.isUser, jersey: x.jersey, injured: !!x.meta.inj && x.meta.inj.until > today, year: x.schoolYear })) };
  }
  if (tab === 'draft') {
    const done = ctx.save.meta.draftDone === ctx.save.season;
    return { ...base, draftDone: done, results: done ? (ctx.save.meta.draftResults as unknown[] | undefined) ?? [] : [], prospects: amateur ? scoutInfo(ctx, p) : null };
  }
  return base;
}

export async function contractView(ctx: Ctx) {
  const p = userPlayer(ctx)!;
  const contracts = await prisma.contract.findMany({ where: { playerId: p.id }, orderBy: { startYear: 'desc' } });
  const events = await prisma.careerEvent.findMany({ where: { saveId: ctx.save.id, resolved: false, kind: { in: ['SALARY', 'FA_OFFER', 'DRAFT_PICK', 'TRADE', 'OVERSEAS', 'UNDRAFTED', 'RELEASE'] } }, orderBy: { date: 'desc' } });
  const age = ageOn(p.birthDate, ctx.save.currentDate);
  const ovr = ovrOf(p);
  const cur = p.meta.contract as { salary: number; years: number; teamName: string; startYear: number; type: string; bonus: number } | undefined;
  const payroll = proTeams(ctx).map((t) => {
    const pl = [...ctx.players.values()].filter((x) => x.teamId === t.id && x.level === 'ONE');
    return { id: t.id, name: t.short, total: pl.reduce((a, x) => a + marketSalary(ovrOf(x), ageOn(x.birthDate, ctx.save.currentDate)), 0) };
  }).sort((a, b) => b.total - a.total);
  return {
    profile: profile(ctx, p), cash: ctx.save.meta.cash, pro: p.level === 'ONE' || p.level === 'TWO' || p.level === 'ABROAD',
    current: cur ? { ...cur, salaryText: fmtWon(cur.salary), bonusText: fmtWon(cur.bonus ?? 0), endYear: cur.startYear + cur.years - 1 } : null,
    marketValue: marketSalary(ovr, age), marketText: fmtWon(marketSalary(ovr, age)), proYears: (p.meta.proYears as number) ?? 0, faEligibleIn: Math.max(0, 8 - ((p.meta.proYears as number) ?? 0)),
    history: contracts.map((c) => ({ id: c.id, team: c.teamName, year: c.startYear, years: c.years, salary: fmtWon(c.salary), bonus: c.signingBonus ? fmtWon(c.signingBonus) : '-', type: c.type, active: c.active })),
    events: events.map((e) => ({ id: e.id, kind: e.kind, title: e.title, body: e.body, choices: e.choices, date: dkey(e.date) })),
    payroll: payroll.map((x) => ({ ...x, text: fmtWon(x.total) })),
  };
}

export async function newsView(ctx: Ctx, query: URLSearchParams) {
  const cat = query.get('category');
  const page = Math.max(0, Number(query.get('page') ?? 0));
  const where = { saveId: ctx.save.id, ...(cat && cat !== 'ALL' ? { category: cat } : {}) };
  const [rows, total] = await Promise.all([prisma.newsItem.findMany({ where, orderBy: [{ date: 'desc' }, { id: 'desc' }], skip: page * 30, take: 30 }), prisma.newsItem.count({ where })]);
  return { items: rows.map((n) => ({ id: n.id, date: dkey(n.date), category: n.category, headline: n.headline, body: n.body, important: n.important })), total, page };
}

export async function careerView(ctx: Ctx) {
  const p = userPlayer(ctx)!;
  const [logs, pending, done] = await Promise.all([
    prisma.careerLog.findMany({ where: { saveId: ctx.save.id }, orderBy: { season: 'asc' } }),
    prisma.careerEvent.findMany({ where: { saveId: ctx.save.id, resolved: false }, orderBy: { date: 'desc' } }),
    prisma.careerEvent.findMany({ where: { saveId: ctx.save.id, resolved: true }, orderBy: { date: 'desc' }, take: 12 }),
  ]);
  const scout = p.level === 'AMATEUR' ? scoutInfo(ctx, p) : null;
  const all = await prisma.seasonStat.findMany({ where: { playerId: p.id } });
  const totals = { bat: emptyBat(), pit: emptyPit() };
  for (const r of all) if (r.scope !== 'HS' && r.scope !== 'UNI') { addInto(totals.bat, r.bat as object); addInto(totals.pit, r.pit as object); }
  return {
    profile: profile(ctx, p), status: ctx.save.status,
    logs: logs.map((l) => ({ id: l.id, season: l.season, age: l.age, team: l.teamName, level: l.level, summary: l.summary, data: l.data })),
    pending: pending.map((e) => ({ id: e.id, kind: e.kind, title: e.title, body: e.body, choices: e.choices, date: dkey(e.date), blocking: (e.payload as unknown as { blocking?: boolean }).blocking, expiresAt: e.expiresAt ? dkey(e.expiresAt) : null })),
    done: done.map((e) => ({ id: e.id, title: e.title, date: dkey(e.date), result: e.result, choice: (e.choices as { id: string; label: string }[]).find((c) => c.id === e.choiceId)?.label })),
    scout, proTotals: statLines(totals.bat, totals.pit), awards: (ctx.save.meta.awards as { season: number; list: { title: string; name: string; team: string; value: string }[] } | undefined) ?? null,
    canRetire: ctx.save.status === 'ACTIVE',
  };
}

// 실시간 경기 화면
export function matchView(ctx: Ctx) {
  const lm = ctx.save.liveMatch as LiveMatch | null;
  const p = userPlayer(ctx)!;
  if (!lm) {
    const g = (ctx.byDate.get(dkey(ctx.save.currentDate)) ?? []).find((x) => !x.played && (x.homeTeamId === p.teamId || x.awayTeamId === p.teamId) && kindLevel(x.kind) === p.level);
    const { recent } = userGames(ctx, p, 10);
    return { live: false, today: g ? gameLine(ctx, g, p.teamId) : null, recent, date: dkey(ctx.save.currentDate) };
  }
  const st = lm.state;
  const g = ctx.games.get(lm.gameId)!;
  const gl = gameLine(ctx, g, p.teamId);
  const role = userRole(st);
  const bid = currentBatterId(st), pid = currentPitcherId(st);
  const pl = (id: string) => st.players[id];
  const t = st.teams;
  const lineup = (ti: 0 | 1) => t[ti].lineup.map((l) => ({ pid: l.pid, name: pl(l.pid).name, pos: l.pos === 'P' ? '투' : l.pos, me: l.pid === p.id }));
  const bats = (id: string) => { const r = pl(id).r; return { name: pl(id).name, pos: pl(id).pos, me: id === p.id, bats: pl(id).bats, contact: Math.round(r.contact), power: Math.round(r.power), eye: Math.round(r.eye), speed: Math.round(r.speed) }; };
  const pits = (id: string) => { const r = pl(id).r; return { name: pl(id).name, me: id === p.id, throws: pl(id).throws, velocity: velocityKmh(r.velocity), stuff: Math.round(r.stuff), command: Math.round(r.command), breaking: Math.round(r.breaking), pitches: Math.round(st.pcount[id] ?? 0), limit: Math.round(60 + r.stamina * 0.55) }; };
  const boxBat = Object.fromEntries(Object.entries(st.bat).map(([id, b]) => [id, b]));
  return {
    live: true, started: lm.started, finished: st.finished, game: gl, userId: p.id,
    inning: st.inning, half: st.half, outs: st.outs, balls: st.balls, strikes: st.strikes, bases: st.bases.map((b) => (b ? pl(b).name : null)), basesText: basesText(st),
    score: st.score, line: st.line, teams: [{ name: t[0].name, short: t[0].short }, { name: t[1].name, short: t[1].short }],
    batter: bats(bid), pitcher: pits(pid), awaiting: role, lineups: [lineup(0), lineup(1)],
    log: st.log.slice(-90), userLine: { bat: st.bat[p.id] ?? null, pit: st.pit[p.id] ?? null },
    box: finishedBox(st), boxBat,
    userSide: t[0].lineup.some((l) => l.pid === p.id) || t[0].pitcher === p.id ? 0 : 1,
  };
}
function finishedBox(st: GameState) { return st.finished ? { decisions: st.decisions } : null; }

export async function gameDetail(ctx: Ctx, id: string) {
  const g = await prisma.game.findFirst({ where: { id, saveId: ctx.save.id } });
  if (!g) return null;
  return { id: g.id, date: dkey(g.date), kind: KIND_LABEL[g.kind] ?? g.kind, homeId: g.homeTeamId, awayId: g.awayTeamId, home: ctx.teams.get(g.homeTeamId)?.name, away: ctx.teams.get(g.awayTeamId)?.name, homeScore: g.homeScore, awayScore: g.awayScore, log: g.log, box: g.box };
}
void BAT_KEYS;
