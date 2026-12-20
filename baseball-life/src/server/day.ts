import { prisma } from './db';
import { Ctx, GRow, PRow, addNews, dayIdx, dkey, addDays, markP, markSave, flushCtx, uid, userPlayer, utc } from './ctx';
import { GameState, boxOf, newGame, run, Decision } from '@/engine/game';
import { clamp } from '@/engine/rng';
import { ACTION_INFO, LESSON_COST, TrainPlan, applyDelta, blockedActions, injuryChance, nextConditionFatigue, trainingGain } from '@/engine/progression';
import { overall, ratingsOnly, ageOn } from '@/engine/ratings';
import { RKey, RATING_LABEL, isPitcherPos } from '@/engine/types';
import { draftDate, newYearDate, seasonCloseDate, salaryDeadline } from '@/engine/calendar';
import { applyResult, buildGameSetup, giveInjury, isInjured, kindLevel, simulateAI } from './sim';
import { amateurTourneyEndOfDay, amateurTourneyStartOfDay, closeSeason, agePlayersAndRetire, amateurTurnover, createUniversityLeague, fillRosters, postseasonEndOfDay, postseasonStartOfDay, runDraft, scheduleSeason, weeklyRosterMoves, regularDone, lastRegularDate, proTeams } from './season';
import { comebackEvent, coachTalk, fanEvent, mediaEvent, nationalEvent, overseasEvent, pendingKinds, pushEvent, resolveEvent, resolveExpired, retireThought, rookieContractEventFor, salaryEvent, scoutEvent, slumpEvent, streakEvent, tradeOffer, undraftedEvent, retireUser } from './events';

export type DayStatus = 'OK' | 'MATCH' | 'BLOCKED' | 'RETIRED';
export interface AdvanceOut { status: DayStatus; days: number; message?: string; blockedBy?: string }

export const DEFAULT_PLAN: TrainPlan = { action: 'REST', intensity: 1, nutrition: 'BALANCED' };

function userGameToday(ctx: Ctx, user: PRow): GRow | undefined {
  const games = ctx.byDate.get(dkey(ctx.save.currentDate)) ?? [];
  return games.find((g) => !g.played && (g.homeTeamId === user.teamId || g.awayTeamId === user.teamId) && kindLevel(g.kind) === user.level);
}

function sanitizePlan(ctx: Ctx, user: PRow | undefined, plan: TrainPlan): { plan: TrainPlan; note?: string } {
  const p = { ...DEFAULT_PLAN, ...plan };
  if (!user) return { plan: p };
  const today = dayIdx(ctx.save.currentDate);
  if (user.meta.inj && user.meta.inj.until > today) {
    const blocked = blockedActions(user.meta.inj.part as never, user.meta.inj.sev);
    if (blocked.includes(p.action)) return { plan: { ...p, action: 'REHAB', intensity: 2 }, note: `${user.meta.inj.text} 때문에 해당 훈련은 불가능해 재활로 대체되었습니다.` };
  }
  if (p.action === 'LESSON' && ctx.save.meta.cash < LESSON_COST) return { plan: { ...p, action: 'REST', intensity: 1 }, note: '레슨비가 부족해 휴식으로 대체되었습니다.' };
  return { plan: p };
}

function applyUserTraining(ctx: Ctx, user: PRow, plan: TrainPlan, gameDay: boolean) {
  const age = ageOn(user.birthDate, ctx.save.currentDate);
  const today = dayIdx(ctx.save.currentDate);
  const mult = gameDay ? 0.6 : 1;
  const res = trainingGain({ ratings: user.ratings, age, position: user.position, growthType: user.growthType, personality: user.personality, condition: user.condition, fatigue: user.fatigue, morale: user.morale }, plan, ctx.rng);
  const scaled: typeof res.delta = {};
  for (const k of Object.keys(res.delta) as RKey[]) scaled[k] = (res.delta[k] ?? 0) * mult;
  // 부상 중 재활/휴식이 아닌 훈련은 약하게
  const injured = !!user.meta.inj && user.meta.inj.until > today;
  user.ratings = applyDelta(user.ratings, scaled);
  user.fatigue = clamp(user.fatigue + res.fatigueDelta * mult, 0, 100);
  if (plan.action === 'LESSON') ctx.save.meta.cash -= LESSON_COST;
  if (plan.nutrition === 'PROTEIN') ctx.save.meta.cash -= 2;
  // 훈련 중 부상
  if (!injured && plan.action !== 'REST' && plan.action !== 'REHAB') {
    const base = 0.0011 * ACTION_INFO[plan.action].risk * (plan.intensity === 3 ? 1.6 : plan.intensity === 1 ? 0.6 : 1);
    if (ctx.rng.chance(injuryChance({ base, fatigue: user.fatigue, durability: user.ratings.durability, age, personality: user.personality }))) {
      const { roll, days } = giveInjury(ctx, user, ctx.rng);
      void roll; void days;
    }
  }
  if (injured && user.meta.inj) {
    // 재활/휴식이 회복을 앞당긴다
    const speed = plan.action === 'REHAB' ? 0.8 + plan.intensity * 0.15 : plan.action === 'REST' ? 0.3 : 0;
    user.meta.inj.until -= speed;
  }
  const top = (Object.entries(scaled) as [RKey, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
  ctx.ins.training.push({ id: uid(), playerId: user.id, date: ctx.save.currentDate, action: plan.action, intensity: plan.intensity, delta: Object.fromEntries(top.map(([k, v]) => [k, Math.round(v * 1000) / 1000])), note: res.note + (gameDay ? ' (경기일 60%)' : '') });
  markP(ctx, user.id);
}

// ───────────────────────── 경기 처리 ─────────────────────────
function handleUserGame(ctx: Ctx, user: PRow, g: GRow): 'DONE' | 'MATCH' {
  const built = buildGameSetup(ctx, g, user.id, true);
  if (!built.setup.players[user.id]) { simulateAI(ctx, g); return 'DONE'; }
  const st = newGame(built.setup);
  const starts = [...built.setup.away.lineup, ...built.setup.home.lineup].some((l) => l.pid === user.id);
  const auto = !!ctx.save.meta.autoGames;
  if (auto) { st.autoAll = true; run(st, undefined, false); finishUserGame(ctx, g, st); return 'DONE'; }
  if (starts) { ctx.save.liveMatch = { gameId: g.id, state: st, started: false }; return 'MATCH'; }
  const r = run(st, undefined, true);
  if (r === 'END') { finishUserGame(ctx, g, st); return 'DONE'; }
  ctx.save.liveMatch = { gameId: g.id, state: st, started: true };
  return 'MATCH';
}

export function finishUserGame(ctx: Ctx, g: GRow, st: GameState) {
  const user = userPlayer(ctx)!;
  applyResult(ctx, g, st, true);
  const box = boxOf(st);
  const b = box.bat[user.id];
  const pt = box.pit[user.id];
  const post = ['WC', 'SPO', 'PO', 'KS'].includes(g.kind);
  let delta = 0;
  if (b && b.pa > 0) {
    delta = b.h * 1.3 + b.hr * 1.5 + b.rbi * 0.6 + b.bb * 0.4 - (b.ab - b.h) * 0.35 - b.so * 0.3;
    if (b.ab > 0) {
      user.meta.streak = b.h > 0 ? ((user.meta.streak as number) ?? 0) + 1 : 0;
      const sk = user.meta.streak as number;
      if (sk > 0 && sk % 5 === 0 && sk >= 10) { addNews(ctx, 'PLAYER', `${user.name}, ${sk}경기 연속 안타 행진`, '', true); user.meta.streakEvent = sk; }
    }
  }
  if (pt && pt.bf > 0) delta += (pt.outs / 3) * 0.9 + pt.so * 0.35 - pt.er * 1.1 - pt.bb * 0.3 + (pt.w ? 2 : 0) + (pt.sv ? 2 : 0) - (pt.l ? 1 : 0);
  if (b || pt) {
    user.morale = clamp(user.morale + clamp(delta, -6, 7) * 0.7, 0, 100);
    user.trust = clamp(user.trust + clamp(delta, -5, 6) * 0.22 * (user.personality === 'LEADER' ? 1.3 : 1), 0, 100);
    user.meta.fame = clamp(((user.meta.fame as number) ?? 0) + (delta > 4 ? 0.8 : delta > 2 ? 0.3 : 0) + (post ? 0.3 : 0), 0, 100);
    if (user.level === 'ONE') user.meta.oneDays = ((user.meta.oneDays as number) ?? 0) + 1;
  }
  markP(ctx, user.id);
  ctx.save.liveMatch = null;
  markSave(ctx);
}

// ───────────────────────── 날짜 트리거 ─────────────────────────
async function dateTriggers(ctx: Ctx, user: PRow | undefined) {
  const d = ctx.save.currentDate;
  const year = ctx.save.season;
  const m = ctx.save.meta;
  // 드래프트
  if (dkey(d) === dkey(draftDate(year)) && m.draftDone !== year) {
    const r = runDraft(ctx);
    if (user && r.userEligible && user.level === 'AMATEUR') {
      if (r.userPick) pushEvent(ctx, rookieContractEventFor(ctx, user, r.userPick));
      else pushEvent(ctx, undraftedEvent(ctx, user));
    }
  }
  // 시즌 결산
  if (dkey(d) === dkey(seasonCloseDate(year)) && m.closedSeason !== year) {
    if (m.post && m.post.stage !== 'DONE') m.post.stage = 'DONE';
    closeSeason(ctx);
    if (user && (user.level === 'ONE' || user.level === 'TWO')) {
      const age = ageOn(user.birthDate, d);
      const ovr = overall(ratingsOnly(user.ratings), user.position);
      const sal = salaryEvent(ctx, user);
      if (sal) { pushEvent(ctx, sal); }
      const kinds = await pendingKinds(ctx);
      if (ovr >= 74 && age <= 34 && ((user.meta.proYears as number) ?? 0) >= 4 && !kinds.has('OVERSEAS') && ctx.rng.chance(0.5)) pushEvent(ctx, overseasEvent(ctx, user));
      if (ovr >= 62 && user.level === 'ONE' && !kinds.has('NATIONAL') && ctx.rng.chance(0.35)) pushEvent(ctx, nationalEvent(ctx, user));
      if (age >= 35 && ovr < 58 && !kinds.has('RETIRE_THOUGHT')) pushEvent(ctx, retireThought(ctx, user, '나이와 함께 몸이 예전 같지 않습니다.'));
      if (user.level === 'TWO' && ((user.meta.proYears as number) ?? 0) >= 3 && ovr < 44 && ctx.rng.chance(0.5)) {
        pushEvent(ctx, { kind: 'RELEASE', title: '구단의 방출 통보', blocking: true, body: '구단이 전력 외 통보를 해왔습니다. 방출 후 다른 길을 모색해야 합니다.', choices: [{ id: 'retire', label: '은퇴를 선택한다', hint: '선수 생활 종료' }, { id: 'tryout', label: '다른 구단 입단 테스트에 도전한다', hint: '성공률 약 40%' }], effects: { retire: { action: 'RETIRE' }, tryout: { action: 'TRYOUT' } }, results: { retire: '', tryout: '' }, defaultChoice: 'retire' });
      }
    }
  }
  // 해외 진출 선수: 시즌 요약
  if (user?.level === 'ABROAD' && dkey(d) === dkey(seasonCloseDate(year))) abroadSeason(ctx, user);
}

function abroadSeason(ctx: Ctx, user: PRow) {
  const ab = user.meta.abroad as { team: string; years: number; since: number };
  const ovr = overall(ratingsOnly(user.ratings), user.position);
  const q = ovr + ctx.rng.normal(-2, 4);
  const sum = isPitcherPos(user.position) ? `해외 ${ab.team}: ERA ${clamp(5.2 - (q - 50) * 0.075, 1.8, 6.5).toFixed(2)} / ${Math.round(clamp((q - 40) * 0.5, 0, 18))}승` : `해외 ${ab.team}: 타율 ${clamp(0.2 + (q - 45) * 0.0035, 0.18, 0.34).toFixed(3)} / ${Math.round(clamp((q - 45) * 0.8, 0, 38))}홈런`;
  ab.years++;
  ctx.ins.careerLogs.push({ id: uid(), saveId: ctx.save.id, season: ctx.save.season, age: ageOn(user.birthDate, ctx.save.currentDate), teamName: ab.team, level: 'ABROAD', summary: sum, data: { ovr: Math.round(ovr) } });
  addNews(ctx, 'PLAYER', `${user.name}, 해외 ${ab.years}년 차 시즌 마무리`, sum, true);
  pushEvent(ctx, { kind: 'ABROAD_RETURN', title: '해외 생활의 다음 선택', expiresInDays: 40, body: `${ab.years}시즌을 마쳤습니다. 해외에 계속 남을지, KBO로 복귀할지 선택하세요.`, choices: [{ id: 'stay', label: '해외에서 계속 뛴다', hint: '해외 시즌은 요약 기록으로 진행' }, { id: 'return', label: 'KBO로 복귀한다', hint: 'FA 영입으로 1군 합류' }, { id: 'retire', label: '은퇴한다', hint: '' }], effects: { stay: { morale: 2 }, return: { action: 'RETURN_KBO' }, retire: { action: 'RETIRE' } }, results: { stay: '새 시즌도 해외에서 도전합니다.', return: '', retire: '' }, defaultChoice: 'stay' });
  markP(ctx, user.id);
}

// ───────────────────────── 하루 끝 ─────────────────────────
async function closeDay(ctx: Ctx, plan: TrainPlan) {
  const user = userPlayer(ctx);
  const today = dayIdx(ctx.save.currentDate);
  const d = ctx.save.currentDate;
  if (user && user.level !== 'RETIRED') {
    const injured = !!user.meta.inj && user.meta.inj.until > today;
    const n = nextConditionFatigue(user, plan, 0, 0, ctx.rng, injured);
    user.condition = n.condition; user.fatigue = n.fatigue; user.morale = n.morale;
    user.meta.fd = today;
    // 부상 종료
    if (user.meta.inj && user.meta.inj.until <= today) {
      const inj = user.meta.inj;
      ctx.upd.injuryEnd.push({ id: inj.id, endedAt: d });
      user.meta.inj = null;
      if (inj.sev >= 2) { user.meta.ret = { until: today + inj.sev * 5, pen: 0.04 * inj.sev }; pushEvent(ctx, comebackEvent(ctx, user, inj.text)); addNews(ctx, 'PLAYER', `${user.name}, 부상 회복 — 복귀 준비`, inj.text, true); }
      else addNews(ctx, 'PLAYER', `${user.name}, 경미한 부상에서 회복`, inj.text);
    }
    // AI 부상 종료는 지연 평가 (until <= today)
    // 슬럼프 발생
    const lvlOk = user.level === 'ONE' || user.level === 'AMATEUR' || user.level === 'TWO';
    if (lvlOk && !user.meta.slump && ctx.rng.chance(0.0035 * (user.personality === 'COMPETITIVE' ? 1.5 : 1) * (user.personality === 'OPTIMISTIC' ? 0.6 : 1) * (1.4 - user.ratings.mental / 100))) {
      const days = ctx.rng.int(8, 18);
      user.meta.slump = { until: today + days, pen: 0.05 + ctx.rng.next() * 0.03 };
      pushEvent(ctx, slumpEvent(ctx, user, days));
      addNews(ctx, 'PLAYER', `${user.name}, 깊은 슬럼프`, '', false);
    }
    if (user.meta.slump && user.meta.slump.until <= today) user.meta.slump = null;
    if (user.meta.ret && user.meta.ret.until <= today) user.meta.ret = null;
    // 연속 안타 이벤트
    if (user.meta.streakEvent) { pushEvent(ctx, streakEvent(ctx, user, user.meta.streakEvent as number)); user.meta.streakEvent = 0; }
    // 월급
    if (d.getUTCDate() === 25 && (user.level === 'ONE' || user.level === 'TWO')) {
      const c = user.meta.contract as { salary: number } | undefined;
      ctx.save.meta.cash += Math.round((c?.salary ?? 3000) / 12);
    }
    if (d.getUTCDate() === 1 && user.level === 'AMATEUR') ctx.save.meta.cash += 20;
    // 사건 굴림
    const kinds = await pendingKinds(ctx);
    const roll = ctx.rng.next();
    const fame = (user.meta.fame as number) ?? 0;
    const r2 = () => ctx.rng.next();
    const cd = (k: string, days: number) => {
      const c = (ctx.save.meta.cool as Record<string, number> | undefined) ?? {};
      const ok = c[k] === undefined || today - c[k] >= days;
      if (ok) { c[k] = today; ctx.save.meta.cool = c; }
      return ok;
    };
    if (ctx.save.status === 'ACTIVE' && user.level !== 'ABROAD') {
      const m = d.getUTCMonth() + 1;
      if (roll < 0.012 && !kinds.has('COACH_TALK') && cd('COACH_TALK', 40)) pushEvent(ctx, coachTalk(ctx, user));
      else if (roll < 0.02 && fame >= 4 && !kinds.has('MEDIA') && cd('MEDIA', 30)) pushEvent(ctx, mediaEvent(ctx, user, user.level === 'AMATEUR' ? '고교 무대에서 눈에 띄는 활약을 펼치고 있는 당신에게' : '최근 활약으로 주목받는 당신에게'));
      else if (roll < 0.026 && fame >= 6 && !kinds.has('FAN') && cd('FAN', 35)) pushEvent(ctx, fanEvent(ctx, user));
      else if (user.level === 'AMATEUR' && roll < 0.034 && m >= 4 && m <= 8 && !kinds.has('SCOUT') && cd('SCOUT', 30) && overall(ratingsOnly(user.ratings), user.position) >= 36) pushEvent(ctx, scoutEvent(ctx, user));
      else if (user.level === 'ONE' && roll < 0.0305 && m >= 5 && m <= 7 && !kinds.has('TRADE') && cd('TRADE', 120) && r2() < 0.5) pushEvent(ctx, tradeOffer(ctx, user)!);
      else if (user.level !== 'AMATEUR' && ageOn(user.birthDate, d) >= 36 && roll < 0.0305 && !kinds.has('RETIRE_THOUGHT') && cd('RETIRE', 120)) pushEvent(ctx, retireThought(ctx, user, '나이를 먹으며 후배들의 성장 속도를 지켜봅니다.'));
    }
    markP(ctx, user.id);
  }
  // AI: 부상 종료 처리(메모리 상)
  for (const p of ctx.players.values()) if (!p.isUser && p.meta.inj && p.meta.inj.until <= today) { p.meta.inj = null; markP(ctx, p.id); }
  postseasonEndOfDay(ctx);
  amateurTourneyEndOfDay(ctx);
  if (d.getUTCDay() === 1) weeklyRosterMoves(ctx);
  if (user && d.getUTCDate() === 1) {
    const h = (user.meta.hist as { d: string; o: number }[] | undefined) ?? [];
    h.push({ d: dkey(d), o: Math.round(overall(ratingsOnly(user.ratings), user.position) * 10) / 10 });
    user.meta.hist = h.slice(-96);
    markP(ctx, user.id);
  }
  ctx.save.meta.dayPlan = null; ctx.save.meta.dayPhase = null;
  ctx.save.currentDate = addDays(d, 1);
  markSave(ctx);
}

// ───────────────────────── 새해 ─────────────────────────
async function newYear(ctx: Ctx) {
  await flushCtx(ctx);
  const year = ctx.save.currentDate.getUTCFullYear();
  const user = userPlayer(ctx);
  agePlayersAndRetire(ctx);
  // 대학 진학 처리 (1월에 입학 준비)
  const m = ctx.save.meta;
  if (user && user.meta.goUni && user.level === 'AMATEUR') {
    user.meta.goUni = false;
    if (m.hsActive) {
      m.hsActive = false; m.uniActive = true; m.amateurKind = 'UNI';
      const teams = createUniversityLeague(ctx);
      const t = ctx.rng.pick(teams);
      user.teamId = t.id; user.schoolYear = 0; user.jersey = 18; user.trust = 45;
      addNews(ctx, 'PLAYER', `${user.name}, ${t.name} 입학 — 대학 야구부 합류`, '대학리그에서 프로 재도전을 준비합니다.', true);
    }
  }
  // 대학: 학년 진급, 졸업
  if (m.uniActive) {
    amateurTurnover(ctx);
    if (user && user.level === 'AMATEUR') {
      if ((user.schoolYear ?? 0) <= 0) user.schoolYear = 1;
    }
  } else if (m.hsActive) {
    // 고교: 사용자가 졸업하면 고교 리그 종료
    if (user && user.level === 'AMATEUR') { /* 지명 실패 → 대학 진학 이벤트에서 처리 */ }
    m.hsActive = false;
  }
  fillRosters(ctx, ctx.save.currentDate);
  ctx.save.season = year;
  m.rolledYear = year;
  // 새 시즌 메모리 초기화
  ctx.stats = new Map(); ctx.games = new Map(); ctx.byDate = new Map();
  scheduleSeason(ctx);
  if (user && user.level === 'ONE') user.meta.oneDays = 0;
  addNews(ctx, 'LEAGUE', `${year} 시즌 개막 준비 — 스프링캠프 시작`, '새 시즌을 향한 구단들의 담금질이 시작되었습니다.', false);
  // 계약 만료 (사용자 연차 1년 계약은 협상으로 갱신됨)
  if (user) markP(ctx, user.id);
  await flushCtx(ctx);
  // flush 후 stats 재적재(새 시즌 비어있음). ctx.stats는 비어 있으므로 OK
}

// ───────────────────────── 메인 루프 ─────────────────────────
export async function advanceDays(ctx: Ctx, planIn: TrainPlan, n: number): Promise<AdvanceOut> {
  let done = 0;
  let last: AdvanceOut = { status: 'OK', days: 0 };
  for (let i = 0; i < n; i++) {
    if (ctx.save.status === 'RETIRED') return { status: 'RETIRED', days: done };
    if (ctx.save.liveMatch) return { status: 'MATCH', days: done, message: '진행 중인 경기가 있습니다.' };
    await resolveExpired(ctx);
    const pending = await prisma.careerEvent.findFirst({ where: { saveId: ctx.save.id, resolved: false } });
    const blockers = [...ctx.ins.events.filter((e) => (e.payload as { blocking?: boolean }).blocking), ...(await prisma.careerEvent.findMany({ where: { saveId: ctx.save.id, resolved: false } })).filter((e) => (e.payload as unknown as { blocking?: boolean }).blocking)];
    void pending;
    if (blockers.length) return { status: 'BLOCKED', days: done, blockedBy: blockers[0].title, message: `먼저 결정해야 할 일이 있습니다: ${blockers[0].title}` };
    const r = await playDay(ctx, planIn);
    last = r;
    if (r.status === 'MATCH') return { ...r, days: done };
    done++;
    if (r.status === 'RETIRED') return { ...r, days: done };
    // 새로 생긴 중요한 사건이 있으면 멈춘다 (다일 진행 중)
    if (n > 1 && ctx.ins.events.length) return { status: 'OK', days: done, message: '새로운 사건이 발생했습니다.' };
  }
  void last;
  return { status: 'OK', days: done };
}

export async function playDay(ctx: Ctx, planIn: TrainPlan): Promise<AdvanceOut> {
  const user = userPlayer(ctx);
  const d = ctx.save.currentDate;
  if (d.getUTCMonth() === 0 && d.getUTCDate() === 1 && ctx.save.meta.rolledYear !== d.getUTCFullYear()) await newYear(ctx);
  const u = userPlayer(ctx);
  const date = ctx.save.currentDate;
  await dateTriggers(ctx, u);
  postseasonStartOfDay(ctx);
  amateurTourneyStartOfDay(ctx);
  const { plan, note } = sanitizePlan(ctx, u, planIn);
  void note;
  ctx.save.meta.lastPlan = plan;
  ctx.save.meta.nutrition = plan.nutrition ?? 'BALANCED';
  const games = (ctx.byDate.get(dkey(date)) ?? []).filter((g) => !g.played);
  const ug = u && u.level !== 'ABROAD' && u.level !== 'RETIRED' ? userGameToday(ctx, u) : undefined;
  if (u && u.level !== 'RETIRED') applyUserTraining(ctx, u, plan, !!ug);
  for (const g of games) if (g !== ug) simulateAI(ctx, g);
  if (ug && u) {
    ctx.save.meta.dayPlan = plan;
    ctx.save.meta.dayPhase = 'MATCH';
    const r = handleUserGame(ctx, u, ug);
    if (r === 'MATCH') { markSave(ctx); return { status: 'MATCH', days: 0 }; }
  }
  await closeDay(ctx, plan);
  return { status: ctx.save.status === 'RETIRED' ? 'RETIRED' : 'OK', days: 1 };
}

// ───────────────────────── 직접 플레이 ─────────────────────────
export interface LiveMatch { gameId: string; state: GameState; started: boolean }

export async function matchOp(ctx: Ctx, op: 'start' | 'step' | 'auto' | 'sim', dec?: Decision): Promise<{ done: boolean; gameId?: string }> {
  const lm = ctx.save.liveMatch as LiveMatch | null;
  if (!lm) return { done: true };
  const st = lm.state;
  const g = ctx.games.get(lm.gameId)!;
  const user = userPlayer(ctx)!;
  if (op === 'auto') run(st, { auto: 'GAME' }, false);
  else if (op === 'sim') run(st, undefined, false);
  else if (op === 'start') { lm.started = true; run(st, undefined, true); }
  else run(st, dec, true);
  void user;
  if (st.finished) {
    finishUserGame(ctx, g, st);
    const plan = (ctx.save.meta.dayPlan as TrainPlan | null) ?? DEFAULT_PLAN;
    await closeDay(ctx, plan);
    return { done: true, gameId: g.id };
  }
  ctx.save.liveMatch = lm;
  markSave(ctx);
  return { done: false };
}

export async function retireNow(ctx: Ctx) {
  const u = userPlayer(ctx)!;
  retireUser(ctx, u);
  markP(ctx, u.id); markSave(ctx);
}
void utc; void newYearDate; void salaryDeadline; void resolveEvent; void regularDone; void lastRegularDate; void proTeams; void RATING_LABEL; void addNews; void fillRosters; void overseasEvent; void kindLevel; void isInjured;
