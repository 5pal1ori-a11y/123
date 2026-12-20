import { Ctx, GRow, PRow, PostSeries, TRow, addGame, addNews, addPlayer, dayIdx, dkey, markP, markT, markG, statRow, uid, userPlayer, roster, utc, addDays } from './ctx';
import { amateurSchedule, amateurTourneyRoundDate, amateurTourneyStart, proSchedule } from '@/engine/calendar';
import { clamp } from '@/engine/rng';
import { AMATEUR_SLOTS, PRO_SLOTS, amateurQuality, generatePlayer } from '@/engine/generate';
import { overall, ratingsOnly, ageOn } from '@/engine/ratings';
import { PitLine, BatLine, emptyBat, emptyPit, isPitcherPos, avg, obp, slg, ops, era, whip, innings, fmt3 } from '@/engine/types';
import { yearlyDevelopment } from '@/engine/progression';
import { marketSalary, rookieBonus } from '@/engine/contracts';
import { basePlayerRow, birthFor, genAmateurTeam, makeTeamRow } from './create';
import { KIND_LABEL } from './sim';
import { HS_NAMES, UNI_NAMES } from '@/engine/names';

export const proTeams = (ctx: Ctx) => [...ctx.teams.values()].filter((t) => t.league === 'KBO');
export const winPct = (t: TRow) => (t.wins + t.losses > 0 ? t.wins / (t.wins + t.losses) : 0);
export function standings(ctx: Ctx, league: 'KBO' | 'HS' | 'UNI' = 'KBO'): TRow[] {
  return [...ctx.teams.values()].filter((t) => t.league === league).sort((a, b) => winPct(b) - winPct(a) || (b.runsFor - b.runsAg) - (a.runsFor - a.runsAg) || b.wins - a.wins);
}

// ───────────────────────── 일정 ─────────────────────────
export function scheduleSeason(ctx: Ctx) {
  const year = ctx.save.season;
  const kbo = proTeams(ctx);
  for (const f of proSchedule(year, kbo.map((t) => t.id))) {
    addGame(ctx, { date: f.date, season: year, kind: 'KBO', seriesKey: null, homeTeamId: f.home, awayTeamId: f.away });
    addGame(ctx, { date: f.date, season: year, kind: 'KBO2', seriesKey: null, homeTeamId: f.home, awayTeamId: f.away });
  }
  for (const t of ctx.teams.values()) { t.wins = t.losses = t.draws = t.runsFor = t.runsAg = 0; markT(ctx, t.id); }
  const m = ctx.save.meta;
  if (m.hsActive) {
    const hs = [...ctx.teams.values()].filter((t) => t.league === 'HS');
    for (const f of amateurSchedule(year, hs.map((t) => t.id), false)) addGame(ctx, { date: f.date, season: year, kind: 'HS', seriesKey: null, homeTeamId: f.home, awayTeamId: f.away });
  }
  if (m.uniActive) {
    const uni = [...ctx.teams.values()].filter((t) => t.league === 'UNI');
    for (const f of amateurSchedule(year, uni.map((t) => t.id), true)) addGame(ctx, { date: f.date, season: year, kind: 'UNI', seriesKey: null, homeTeamId: f.home, awayTeamId: f.away });
  }
  m.post = null; m.amTour = null;
}

export const regularDone = (ctx: Ctx) => {
  let any = false;
  for (const g of ctx.games.values()) if (g.kind === 'KBO') { any = true; if (!g.played) return false; }
  return any;
};
export function lastRegularDate(ctx: Ctx): Date | null {
  let d: Date | null = null;
  for (const g of ctx.games.values()) if (g.kind === 'KBO' && (!d || g.date > d)) d = g.date;
  return d;
}

// ───────────────────────── 포스트시즌 ─────────────────────────
const NEED: Record<string, number> = { WC: 2, SPO: 3, PO: 3, KS: 4 };
const HOME_PATTERN: Record<number, boolean[]> = {
  2: [true, true, false], 3: [true, true, false, false, true], 4: [true, true, false, false, false, true, true],
};
type PostMeta = NonNullable<import('./ctx').SaveMeta['post']> & { seeds?: string[] };

export function postseasonStartOfDay(ctx: Ctx) {
  const m = ctx.save.meta;
  const today = ctx.save.currentDate;
  const last = lastRegularDate(ctx);
  if (!last) return;
  if ((!m.post || m.post.stage === 'NONE') && regularDone(ctx) && today > last) {
    const top = standings(ctx).slice(0, 5);
    const seeds = top.map((t) => t.id);
    m.post = { stage: 'WC', series: [{ key: 'WC', stage: 'WC', hi: seeds[3], lo: seeds[4], wHi: 0, wLo: 0, need: 2, games: 0, done: false }], startedOn: dkey(today) } as PostMeta;
    (m.post as PostMeta).seeds = seeds;
    addNews(ctx, 'LEAGUE', `정규시즌 종료 — ${top[0].short} 정규시즌 1위, 포스트시즌 진출 5팀 확정`, top.map((t, i) => `${i + 1}위 ${t.name} (${t.wins}승 ${t.losses}패 ${t.draws}무)`).join(' / '), true);
    ctx.save.meta.lastStandings = standings(ctx).map((t) => t.id);
  }
  const post = m.post as PostMeta | null;
  if (!post || post.stage === 'NONE' || post.stage === 'DONE') return;
  for (const s of post.series) {
    if (s.done) continue;
    const has = [...(ctx.byDate.get(dkey(today)) ?? [])].some((g) => g.seriesKey === s.key);
    if (has) continue;
    const homeHi = (HOME_PATTERN[s.need] ?? HOME_PATTERN[3])[s.games] ?? true;
    addGame(ctx, { date: today, season: ctx.save.season, kind: s.stage, seriesKey: s.key, homeTeamId: homeHi ? s.hi : s.lo, awayTeamId: homeHi ? s.lo : s.hi });
  }
}

export function postseasonEndOfDay(ctx: Ctx) {
  const post = ctx.save.meta.post as PostMeta | null | undefined;
  if (!post || post.stage === 'NONE' || post.stage === 'DONE') return;
  const today = dkey(ctx.save.currentDate);
  for (const g of ctx.byDate.get(today) ?? []) {
    if (!g.seriesKey || !g.played) continue;
    const s = post.series.find((x) => x.key === g.seriesKey);
    if (!s || s.done || (g as GRow & { _counted?: boolean })._counted) continue;
    (g as GRow & { _counted?: boolean })._counted = true;
    const winner = g.homeScore > g.awayScore ? g.homeTeamId : g.awayScore > g.homeScore ? g.awayTeamId : null;
    s.games++;
    if (winner === s.hi) s.wHi++; else if (winner === s.lo) s.wLo++;
    if (s.wHi >= s.need || s.wLo >= s.need) {
      s.done = true;
      const w = ctx.teams.get(s.wHi >= s.need ? s.hi : s.lo)!;
      const l = ctx.teams.get(s.wHi >= s.need ? s.lo : s.hi)!;
      const ws = Math.max(s.wHi, s.wLo), ls = Math.min(s.wHi, s.wLo);
      addNews(ctx, 'LEAGUE', `${w.short}, ${l.short} 꺾고 ${KIND_LABEL[s.stage]} 승리 (${ws}승 ${ls}패)`, '', s.stage === 'KS');
      (s as PostSeries & { winner?: string }).winner = w.id;
    }
  }
  if (post.series.every((s) => s.done)) {
    const seeds = post.seeds ?? [];
    const winner = (post.series[0] as PostSeries & { winner?: string }).winner!;
    if (post.stage === 'WC') { post.stage = 'SPO'; post.series = [{ key: 'SPO', stage: 'SPO', hi: seeds[2], lo: winner, wHi: 0, wLo: 0, need: 3, games: 0, done: false }]; }
    else if (post.stage === 'SPO') { post.stage = 'PO'; post.series = [{ key: 'PO', stage: 'PO', hi: seeds[1], lo: winner, wHi: 0, wLo: 0, need: 3, games: 0, done: false }]; }
    else if (post.stage === 'PO') { post.stage = 'KS'; post.series = [{ key: 'KS', stage: 'KS', hi: seeds[0], lo: winner, wHi: 0, wLo: 0, need: 4, games: 0, done: false }]; }
    else if (post.stage === 'KS') {
      post.stage = 'DONE';
      post.champion = winner;
      const champ = ctx.teams.get(winner)!;
      addNews(ctx, 'LEAGUE', `🏆 ${champ.name}, ${ctx.save.season} 한국시리즈 우승!`, `${champ.name}이(가) 올 시즌 최종 우승팀이 되었습니다.`, true);
    }
    ctx.save.meta.post = post;
  }
}

// ───────────────────────── 아마추어 전국대회 ─────────────────────────
const BRACKET16 = [1, 16, 8, 9, 5, 12, 4, 13, 3, 14, 6, 11, 7, 10, 2, 15];
const BRACKET8 = [1, 8, 4, 5, 3, 6, 2, 7];
export function amateurTourneyStartOfDay(ctx: Ctx) {
  const m = ctx.save.meta;
  const kind = m.hsActive ? 'HS' : m.uniActive ? 'UNI' : null;
  if (!kind) return;
  const year = ctx.save.season;
  const n = kind === 'HS' ? 4 : 3;
  for (let r = 0; r < n; r++) {
    if (dkey(amateurTourneyRoundDate(year, r)) !== dkey(ctx.save.currentDate)) continue;
    const tkind = kind === 'HS' ? 'HSTOUR' : 'UNITOUR';
    if (r === 0) {
      const order = standings(ctx, kind).map((t) => t.id);
      const br = kind === 'HS' ? BRACKET16 : BRACKET8;
      const ids = br.map((seed) => order[seed - 1]);
      m.amTour = { rounds: [ids], round: 0 };
      addNews(ctx, 'LEAGUE', `${kind === 'HS' ? '전국 고교야구 대회' : '전국 대학야구 대회'} 개막 — ${ids.length}강 토너먼트`, '', true);
    } else {
      const prev = [...ctx.games.values()].filter((g) => g.kind === tkind && g.seriesKey?.startsWith(`R${r - 1}-`)).sort((a, b) => a.seriesKey!.localeCompare(b.seriesKey!, undefined, { numeric: true }));
      const winners = prev.map((g) => (g.homeScore >= g.awayScore ? g.homeTeamId : g.awayTeamId));
      m.amTour!.rounds[r] = winners;
      m.amTour!.round = r;
    }
    const ids = m.amTour!.rounds[r];
    for (let i = 0; i < ids.length; i += 2) addGame(ctx, { date: ctx.save.currentDate, season: year, kind: tkind, seriesKey: `R${r}-${i / 2}`, homeTeamId: ids[i], awayTeamId: ids[i + 1] });
  }
}
export function amateurTourneyEndOfDay(ctx: Ctx) {
  const m = ctx.save.meta;
  const kind = m.hsActive ? 'HSTOUR' : m.uniActive ? 'UNITOUR' : null;
  if (!kind) return;
  const final = [...ctx.byDate.get(dkey(ctx.save.currentDate)) ?? []].find((g) => g.kind === kind && g.seriesKey?.startsWith(kind === 'HSTOUR' ? 'R3-' : 'R2-') && g.played);
  if (final) {
    const w = ctx.teams.get(final.homeScore >= final.awayScore ? final.homeTeamId : final.awayTeamId)!;
    addNews(ctx, 'LEAGUE', `🏆 ${w.name}, ${kind === 'HSTOUR' ? '전국 고교야구 대회' : '전국 대학야구 대회'} 우승!`, '', true);
    m.amTourChampion = w.id;
  }
}

// ───────────────────────── 기록 헬퍼 ─────────────────────────
export function statsFor(ctx: Ctx, playerId: string, scope: string) { return ctx.stats.get(`${playerId}|${scope}`); }

export interface BatLeader { p: PRow; team: string; s: BatLine }
export function qualifiedBatters(ctx: Ctx, scope: string, minPaPerTeamGame: number): BatLeader[] {
  const games = scope === 'KBO' ? Math.max(1, ...proTeams(ctx).map((t) => t.wins + t.losses + t.draws)) : 1;
  const out: BatLeader[] = [];
  for (const r of ctx.stats.values()) {
    if (r.scope !== scope) continue;
    const p = ctx.players.get(r.playerId);
    if (!p) continue;
    if (r.bat.pa >= Math.floor(minPaPerTeamGame * games) || (minPaPerTeamGame === 0 && r.bat.pa > 0)) out.push({ p, team: r.teamName, s: r.bat });
  }
  return out;
}
export function qualifiedPitchers(ctx: Ctx, scope: string, minIpPerGame: number) {
  const games = scope === 'KBO' ? Math.max(1, ...proTeams(ctx).map((t) => t.wins + t.losses + t.draws)) : 1;
  const out: { p: PRow; team: string; s: PitLine }[] = [];
  for (const r of ctx.stats.values()) {
    if (r.scope !== scope) continue;
    const p = ctx.players.get(r.playerId);
    if (!p) continue;
    if (r.pit.outs >= Math.floor(minIpPerGame * games * 3) && r.pit.outs > 0) out.push({ p, team: r.teamName, s: r.pit });
  }
  return out;
}

// ───────────────────────── 로스터 정비 ─────────────────────────
export function fillRosters(ctx: Ctx, on: Date) {
  for (const t of proTeams(ctx)) {
    const all = roster(ctx, t.id).filter((p) => p.level === 'ONE' || p.level === 'TWO');
    const need: Record<string, number> = {};
    for (const s of PRO_SLOTS) need[`${s.level}|${s.pos}`] = (need[`${s.level}|${s.pos}`] ?? 0) + 1;
    for (const key of Object.keys(need)) {
      const [lv, pos] = key.split('|');
      let cur = all.filter((p) => p.level === lv && p.position === pos);
      // 부족하면 반대 레벨에서 이동 또는 신규 영입
      while (cur.length < need[key]) {
        const otherLv = lv === 'ONE' ? 'TWO' : 'ONE';
        const pool = all.filter((p) => p.level === otherLv && p.position === pos && !p.isUser && (all.filter((x) => x.level === otherLv && x.position === pos).length > (need[`${otherLv}|${pos}`] ?? 0)));
        let cand = pool.sort((a, b) => overall(ratingsOnly(b.ratings), pos as PRow['position']) - overall(ratingsOnly(a.ratings), pos as PRow['position']))[0];
        if (cand) { cand.level = lv as PRow['level']; markP(ctx, cand.id); }
        else {
          const age = lv === 'ONE' ? ctx.rng.int(24, 31) : ctx.rng.int(19, 22);
          const g = generatePlayer({ rng: ctx.rng, age, position: pos as PRow['position'], quality: lv === 'ONE' ? ctx.rng.normal(52, 4) : ctx.rng.normal(46, 4) });
          cand = basePlayerRow(ctx, g, { teamId: t.id, level: lv as PRow['level'], birthDate: birthFor(ctx, age, on), jersey: freeJersey(ctx, t.id), meta: { proYears: Math.max(0, age - 20) } });
          addPlayer(ctx, cand);
          all.push(cand);
        }
        cur = all.filter((p) => p.level === lv && p.position === pos);
      }
      // 초과 → 낮은 레벨로, 2군 초과는 방출
      while (cur.length > need[key]) {
        const worst = [...cur].filter((p) => !p.isUser).sort((a, b) => overall(ratingsOnly(a.ratings), pos as PRow['position']) - overall(ratingsOnly(b.ratings), pos as PRow['position']))[0];
        if (!worst) break;
        if (lv === 'ONE') { worst.level = 'TWO'; markP(ctx, worst.id); }
        else { worst.level = 'FA'; worst.teamId = null; worst.retired = true; markP(ctx, worst.id); }
        cur = all.filter((p) => p.level === lv && p.position === pos && !(p.retired || p.level !== lv));
      }
    }
  }
}
function freeJersey(ctx: Ctx, teamId: string) {
  const used = new Set(roster(ctx, teamId).map((p) => p.jersey));
  for (let i = 1; i < 100; i++) if (!used.has(i)) return i;
  return 99;
}

/** 1군 부상자 말소·복귀, 성적에 따른 승격/강등(월요일 정비) */
export function weeklyRosterMoves(ctx: Ctx) {
  const today = dayIdx(ctx.save.currentDate);
  const user = userPlayer(ctx);
  for (const t of proTeams(ctx)) {
    const all = roster(ctx, t.id).filter((p) => p.level === 'ONE' || p.level === 'TWO');
    const inj = (p: PRow) => !!p.meta.inj && p.meta.inj.until > today;
    // 중상 1군 → 2군(말소)
    for (const p of all.filter((x) => x.level === 'ONE' && inj(x) && (x.meta.inj!.until - today) > 14)) {
      const pit = isPitcherPos(p.position);
      const rep = all.filter((x) => x.level === 'TWO' && !inj(x) && isPitcherPos(x.position) === pit).sort((a, b) => score(b) - score(a))[0];
      p.level = 'TWO'; markP(ctx, p.id);
      if (rep) { rep.level = 'ONE'; markP(ctx, rep.id); callUpNews(ctx, rep, t); }
      if (p.isUser) addNews(ctx, 'TRANSACTION', `${p.name}, 부상으로 1군 엔트리 말소`, '2군에서 재활을 진행합니다.', true);
    }
    // 성적/기량에 의한 교체
    for (const pit of [true, false]) {
      const one = all.filter((x) => x.level === 'ONE' && isPitcherPos(x.position) === pit && !inj(x));
      const two = all.filter((x) => x.level === 'TWO' && isPitcherPos(x.position) === pit && !inj(x));
      if (!one.length || !two.length) continue;
      const worst = [...one].sort((a, b) => score(a) - score(b))[0];
      const best = [...two].sort((a, b) => score(b) - score(a))[0];
      if (score(best) > score(worst) + 3.5 && (pit ? true : (best.position === worst.position || !['C'].includes(worst.position)))) {
        worst.level = 'TWO'; best.level = 'ONE'; markP(ctx, worst.id); markP(ctx, best.id);
        if (best.isUser) { best.trust = clamp(best.trust + 6, 0, 100); callUpNews(ctx, best, t, true); }
        else if (worst.isUser) addNews(ctx, 'TRANSACTION', `${worst.name}, 2군 강등`, '컨디션과 성적, 팀 사정으로 2군으로 내려갑니다. 다시 기회를 잡으세요.', true);
      }
    }
    // 부상 회복 후 복귀: 2군에서 회복한 선수 중 1군 최약체보다 낫다면 승격
    void user;
  }
}
const score = (p: PRow) => overall(ratingsOnly(p.ratings), p.position) + (p.isUser ? (p.trust - 50) * 0.05 : 0) + (p.condition - 70) * 0.04 - Math.max(0, p.fatigue - 50) * 0.05;
function callUpNews(ctx: Ctx, p: PRow, t: TRow, important = false) {
  addNews(ctx, 'TRANSACTION', `${t.short}, ${p.name} 1군 등록`, `${p.position === 'SP' || p.position === 'RP' || p.position === 'CP' ? '투수' : '야수'} ${p.name}이(가) 1군 엔트리에 합류합니다.`, important || p.isUser);
}

// ───────────────────────── 드래프트 ─────────────────────────
export interface DraftPick { round: number; pick: number; teamId: string; playerId: string }
export function perfBonus(ctx: Ctx, p: PRow): number {
  const scope = ctx.save.meta.hsActive ? 'HS' : 'UNI';
  const r = ctx.stats.get(`${p.id}|${scope}`);
  if (!r) return 0;
  if (isPitcherPos(p.position)) {
    if (r.pit.outs < 18) return 0;
    return clamp((3.2 - era(r.pit)) * 1.4 + r.pit.so / Math.max(1, r.pit.outs / 3) * 0.6 - 1, -4, 5);
  }
  if (r.bat.pa < 25) return 0;
  return clamp((ops(r.bat) - 0.72) * 14, -4, 5);
}
export function scoutValue(ctx: Ctx, p: PRow): number {
  const r = ratingsOnly(p.ratings);
  return overall(r, p.position) * 0.45 + p.ratings.potential * 0.38 + perfBonus(ctx, p) + ((p.meta.scout as number) ?? 0) + (p.isUser ? (p.trust - 50) * 0.02 : 0);
}

export function runDraft(ctx: Ctx): { picks: DraftPick[]; userPick?: DraftPick; userEligible: boolean } {
  const year = ctx.save.season;
  const user = userPlayer(ctx);
  const m = ctx.save.meta;
  const pool: PRow[] = [...ctx.players.values()].filter((p) => p.level === 'AMATEUR' && !p.retired && (p.schoolYear ?? 0) >= (m.hsActive ? 3 : 3) && (!p.isUser || true));
  const userEligible = !!(user && user.level === 'AMATEUR' && (user.schoolYear ?? 0) >= 3);
  // 타 리그/학교 출신 가상 지원자
  const need = Math.max(0, 140 - pool.length);
  const on = ctx.save.currentDate;
  for (let i = 0; i < need; i++) {
    const pos = ctx.rng.pick(AMATEUR_SLOTS);
    const g = generatePlayer({ rng: ctx.rng, age: 18, position: pos, quality: amateurQuality(ctx.rng, 'HS') });
    const p = basePlayerRow(ctx, g, { level: 'DRAFT', birthDate: birthFor(ctx, 18, on), schoolYear: 3, draftYear: year });
    addPlayer(ctx, p);
    pool.push(p);
  }
  const prev = m.lastStandings;
  const order = prev ? [...prev].reverse() : ctx.rng.shuffle(proTeams(ctx).map((t) => t.id));
  const picks: DraftPick[] = [];
  const taken = new Set<string>();
  let userPick: DraftPick | undefined;
  const board = (teamId: string) => {
    void teamId;
    return pool.filter((p) => !taken.has(p.id)).map((p) => ({ p, v: scoutValue(ctx, p) + ctx.rng.normal(0, 3.2) })).sort((a, b) => b.v - a.v);
  };
  for (let round = 1; round <= 10; round++) {
    order.forEach((teamId, i) => {
      const cand = board(teamId)[0];
      if (!cand) return;
      taken.add(cand.p.id);
      const pick: DraftPick = { round, pick: i + 1, teamId, playerId: cand.p.id };
      picks.push(pick);
      if (cand.p.isUser) userPick = pick;
    });
  }
  // 지명 선수 입단 (사용자는 계약 선택 전까지 보류)
  for (const pk of picks) {
    const p = ctx.players.get(pk.playerId)!;
    p.draftYear = year;
    p.meta.draft = { round: pk.round, pick: pk.pick, teamId: pk.teamId, overall: (pk.round - 1) * 10 + pk.pick };
    if (p.isUser) continue;
    p.teamId = pk.teamId; p.level = 'TWO'; p.schoolYear = null; p.jersey = freeJersey(ctx, pk.teamId);
    p.meta.proYears = 0;
    markP(ctx, p.id);
  }
  // 미지명 정리
  for (const p of pool) {
    if (taken.has(p.id)) continue;
    if (p.isUser) continue;
    if (p.level === 'DRAFT' || (p.schoolYear ?? 0) >= (m.hsActive ? 3 : 4)) { p.retired = true; p.level = 'RETIRED'; p.teamId = null; markP(ctx, p.id); }
  }
  const top = picks.slice(0, 5).map((pk) => `${pk.pick}순위 ${ctx.teams.get(pk.teamId)!.short} — ${ctx.players.get(pk.playerId)!.name}(${ctx.players.get(pk.playerId)!.position})`);
  addNews(ctx, 'DRAFT', `${year} KBO 신인 드래프트 개최 — 1라운드 1순위는 ${ctx.players.get(picks[0].playerId)!.name}`, top.join(' / '), true);
  for (const pk of picks.slice(0, 10)) {
    const p = ctx.players.get(pk.playerId)!;
    if (!p.isUser) ctx.ins.news.push({ id: uid(), saveId: ctx.save.id, date: ctx.save.currentDate, category: 'DRAFT', headline: `[드래프트 1R ${pk.pick}순위] ${ctx.teams.get(pk.teamId)!.short}, ${p.name}(${p.position}) 지명`, body: `기량 ${overall(ratingsOnly(p.ratings), p.position).toFixed(0)} · 잠재력 ${p.ratings.potential.toFixed(0)}`, important: false });
  }
  m.draftDone = year;
  m.draftResults = picks.map((pk) => ({ ...pk, name: ctx.players.get(pk.playerId)!.name, pos: ctx.players.get(pk.playerId)!.position, team: ctx.teams.get(pk.teamId)!.short }));
  return { picks, userPick, userEligible };
}

// ───────────────────────── 시즌 결산 ─────────────────────────
export function summarizeStat(p: PRow, bat: BatLine, pit: PitLine): string {
  if (isPitcherPos(p.position)) return `${pit.g}경기 ${pit.w}승 ${pit.l}패 ${pit.sv}세 ${pit.hd}홀 ${innings(pit.outs)}이닝 ERA ${era(pit).toFixed(2)} ${pit.so}K`;
  return `${bat.g}경기 타율 ${fmt3(avg(bat))} ${bat.hr}홈런 ${bat.rbi}타점 ${bat.sb}도루 OPS ${fmt3(ops(bat))}`;
}

export function closeSeason(ctx: Ctx) {
  const year = ctx.save.season;
  const user = userPlayer(ctx);
  // 어워드
  const bats = qualifiedBatters(ctx, 'KBO', 3.1);
  const pits = qualifiedPitchers(ctx, 'KBO', 1.0);
  const top = <T,>(arr: T[], f: (x: T) => number) => [...arr].sort((a, b) => f(b) - f(a))[0];
  const awards: { title: string; name: string; team: string; value: string; userWon?: boolean }[] = [];
  const add = (title: string, p: PRow | undefined, team: string, value: string) => { if (p) awards.push({ title, name: p.name, team, value, userWon: p.isUser }); };
  if (bats.length) {
    const t = top(bats, (b) => avg(b.s)); add('타격왕', t.p, t.team, fmt3(avg(t.s)));
    const h = top(bats, (b) => b.s.hr); add('홈런왕', h.p, h.team, `${h.s.hr}개`);
    const r = top(bats, (b) => b.s.rbi); add('타점왕', r.p, r.team, `${r.s.rbi}점`);
    const s = top(bats, (b) => b.s.sb); add('도루왕', s.p, s.team, `${s.s.sb}개`);
  }
  if (pits.length) {
    const e = [...pits].sort((a, b) => era(a.s) - era(b.s))[0]; add('평균자책점 1위', e.p, e.team, era(e.s).toFixed(2));
    const w = top(pits, (b) => b.s.w); add('다승왕', w.p, w.team, `${w.s.w}승`);
    const k = top(pits, (b) => b.s.so); add('탈삼진왕', k.p, k.team, `${k.s.so}개`);
  }
  const svAll = [...ctx.stats.values()].filter((r) => r.scope === 'KBO');
  const sv = svAll.sort((a, b) => b.pit.sv - a.pit.sv)[0];
  if (sv && sv.pit.sv > 0) add('구원왕', ctx.players.get(sv.playerId), sv.teamName, `${sv.pit.sv}세이브`);
  const hd = [...svAll].sort((a, b) => b.pit.hd - a.pit.hd)[0];
  if (hd && hd.pit.hd > 0) add('홀드왕', ctx.players.get(hd.playerId), hd.teamName, `${hd.pit.hd}홀드`);
  // MVP: 타자 OPS*PA / 투수 승리기여 단순 지표
  const mvpC: { p: PRow; v: number; team: string }[] = [];
  for (const b of bats) mvpC.push({ p: b.p, team: b.team, v: (ops(b.s) - 0.7) * b.s.pa / 18 + b.s.hr * 0.05 });
  for (const q of pits) mvpC.push({ p: q.p, team: q.team, v: (4.6 - era(q.s)) * (q.s.outs / 3) / 9 + q.s.w * 0.2 + q.s.sv * 0.1 });
  const mvp = top(mvpC, (x) => x.v);
  if (mvp) add('정규시즌 MVP', mvp.p, mvp.team, '');
  if (awards.length) {
    addNews(ctx, 'LEAGUE', `${year} KBO 시즌 결산 — MVP ${awards.find((a) => a.title.includes('MVP'))?.name ?? ''}`, awards.map((a) => `${a.title}: ${a.name}(${a.team}) ${a.value}`).join(' / '), true);
  }
  ctx.save.meta.awards = { season: year, list: awards };
  // 사용자 시즌 기록
  if (user) {
    const scopes = user.level === 'AMATEUR' ? [ctx.save.meta.hsActive ? 'HS' : 'UNI'] : ['KBO', 'KBO2', 'POST'];
    const lines: string[] = [];
    const total = { bat: emptyBat(), pit: emptyPit() };
    for (const sc of scopes) {
      const r = ctx.stats.get(`${user.id}|${sc}`);
      if (!r) continue;
      if (sc !== 'POST') lines.push(`${sc === 'KBO' ? '1군' : sc === 'KBO2' ? '2군' : sc === 'HS' ? '고교' : '대학'}: ${summarizeStat(user, r.bat, r.pit)}`);
    }
    const myAwards = awards.filter((a) => a.userWon).map((a) => a.title);
    const t = ctx.teams.get(user.teamId ?? '');
    ctx.ins.careerLogs.push({ id: uid(), saveId: ctx.save.id, season: year, age: ageOn(user.birthDate, ctx.save.currentDate), teamName: t?.name ?? '무소속', level: user.level, summary: lines.join(' | ') || '출전 기록 없음', data: { awards: myAwards, ovr: Math.round(overall(ratingsOnly(user.ratings), user.position)) } });
    void total;
    if (myAwards.length) addNews(ctx, 'PLAYER', `${user.name}, ${myAwards.join('·')} 수상!`, '', true);
  }
  ctx.save.meta.closedSeason = year;
}

// ───────────────────────── 새 시즌 ─────────────────────────
export function agePlayersAndRetire(ctx: Ctx) {
  const on = ctx.save.currentDate;
  const rng = ctx.rng;
  for (const p of ctx.players.values()) {
    if (p.retired) continue;
    const age = ageOn(p.birthDate, on);
    // 성장/노화 (AI는 훈련 효과를 포함한 값, 사용자는 일일 훈련이 따로 있어 기본값만)
    p.ratings = yearlyDevelopment(p.ratings, age, p.growthType, p.position, rng, p.isUser ? 0.7 : 1.7);
    markP(ctx, p.id);
    if (p.level === 'ONE' || p.level === 'TWO') p.meta.proYears = ((p.meta.proYears as number) ?? 0) + 1;
    p.meta.oneDays = 0;
    if (p.isUser) continue;
    if (p.level === 'ONE' || p.level === 'TWO') {
      const ovr = overall(ratingsOnly(p.ratings), p.position);
      const retireP = age >= 41 ? 1 : age >= 37 ? 0.45 : age >= 34 ? 0.12 : 0;
      const releaseP = (p.level === 'TWO' && age >= 27 && ovr < 42 ? 0.5 : 0) + (ovr < 38 ? 0.6 : 0);
      if (rng.chance(retireP) || rng.chance(releaseP)) {
        const t = ctx.teams.get(p.teamId ?? '');
        if (ovr >= 62 && age >= 33 && t) addNews(ctx, 'LEAGUE', `${t.short} ${p.name}, 현역 은퇴 선언`, `${age}세의 베테랑 ${p.position}가 정든 그라운드를 떠납니다.`, false, on);
        p.retired = true; p.level = 'RETIRED'; p.teamId = null;
      }
    }
  }
}

export function amateurTurnover(ctx: Ctx) {
  const m = ctx.save.meta;
  const on = ctx.save.currentDate;
  const kind = m.hsActive ? 'HS' : m.uniActive ? 'UNI' : null;
  if (!kind) return;
  const maxYear = kind === 'HS' ? 3 : 4;
  for (const p of ctx.players.values()) {
    if (p.level !== 'AMATEUR' || p.isUser || p.retired) continue;
    p.schoolYear = (p.schoolYear ?? 1) + 1;
    markP(ctx, p.id);
    if ((p.schoolYear ?? 0) > maxYear) { p.retired = true; p.level = 'RETIRED'; p.teamId = null; }
  }
  for (const t of ctx.teams.values()) {
    if (t.league !== kind) continue;
    const cur = [...ctx.players.values()].filter((p) => p.teamId === t.id && p.level === 'AMATEUR' && !p.retired);
    const have = cur.filter((p) => p.schoolYear === 1).length;
    for (let i = have; i < 6; i++) {
      const pos = AMATEUR_SLOTS[ctx.rng.int(0, AMATEUR_SLOTS.length - 1)];
      const age = kind === 'HS' ? 16 : 18;
      const g = generatePlayer({ rng: ctx.rng, age, position: pos, quality: amateurQuality(ctx.rng, kind) });
      addPlayer(ctx, basePlayerRow(ctx, g, { teamId: t.id, level: 'AMATEUR', birthDate: birthFor(ctx, age, on), schoolYear: 1, jersey: freeJersey(ctx, t.id) }));
    }
  }
}

export function createUniversityLeague(ctx: Ctx) {
  const on = ctx.save.currentDate;
  const teams: TRow[] = [];
  UNI_NAMES.forEach((n, i) => {
    const t = makeTeamRow(ctx, 'UNI', `${n}대학교`, '', `${n}대`, ['#1d4ed8', '#16a34a', '#b91c1c', '#7c3aed', '#c2410c', '#0e7490', '#a16207', '#be185d'][i]);
    genAmateurTeam(ctx, t, 'UNI', on);
    teams.push(t);
  });
  return teams;
}
void HS_NAMES; void marketSalary; void rookieBonus; void utc; void addDays; void statRow; void markG;
