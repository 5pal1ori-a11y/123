import { Ctx, GRow, PRow, SRow, addNews, dayIdx, dkey, markG, markP, markT, statRow, userPlayer } from './ctx';
import { BuiltTeam, RosterPlayer, buildTeam } from '@/engine/lineup';
import { GameState, boxOf, newGame, run, simulateGame, BoxResult } from '@/engine/game';
import { Rng, clamp } from '@/engine/rng';
import { addInto, emptyBat, emptyPit, isPitcherPos } from '@/engine/types';
import { injuryChance, rollInjury } from '@/engine/progression';
import { overall } from '@/engine/ratings';
import { uid } from './ctx';

export const kindLevel = (kind: string): 'ONE' | 'TWO' | 'AMATEUR' => (kind === 'KBO2' ? 'TWO' : ['HS', 'HSTOUR', 'UNI', 'UNITOUR'].includes(kind) ? 'AMATEUR' : 'ONE');
export const kindScope = (kind: string) => (kind === 'KBO' ? 'KBO' : kind === 'KBO2' ? 'KBO2' : ['WC', 'SPO', 'PO', 'KS'].includes(kind) ? 'POST' : kind.startsWith('HS') ? 'HS' : 'UNI');
export const isLeagueGame = (kind: string) => ['KBO', 'HS', 'UNI'].includes(kind);
export const isPost = (kind: string) => ['WC', 'SPO', 'PO', 'KS'].includes(kind);
export const KIND_LABEL: Record<string, string> = { KBO: '정규시즌', KBO2: '2군 경기', WC: '와일드카드', SPO: '준플레이오프', PO: '플레이오프', KS: '한국시리즈', HS: '고교리그', HSTOUR: '전국대회', UNI: '대학리그', UNITOUR: '대학 전국대회' };

export function isInjured(p: PRow, today: number) {
  return !!p.meta.inj && p.meta.inj.until > today;
}

export function rosterPlayers(ctx: Ctx, teamId: string, level: 'ONE' | 'TWO' | 'AMATEUR'): RosterPlayer[] {
  const today = dayIdx(ctx.save.currentDate);
  const out: RosterPlayer[] = [];
  for (const p of ctx.players.values()) {
    if (p.teamId !== teamId || p.retired || p.level !== level) continue;
    const injured = isInjured(p, today);
    out.push({
      id: p.id, name: p.name, pos: p.position, bats: p.bats, throws: p.throwsHand, ratings: p.ratings,
      form: { condition: p.condition, fatigue: p.fatigue, returning: p.meta.ret && p.meta.ret.until > today ? p.meta.ret.pen : 0, slump: p.meta.slump && p.meta.slump.until > today ? p.meta.slump.pen : 0 },
      healthy: !injured, trust: p.trust, isUser: p.isUser,
    });
  }
  return out;
}

function teamGameNo(ctx: Ctx, teamId: string, kind: string, date: Date): number {
  let n = 0;
  for (const g of ctx.games.values()) if (g.played && g.kind === kind && (g.homeTeamId === teamId || g.awayTeamId === teamId) && g.date < date) n++;
  return n;
}

export function buildGameSetup(ctx: Ctx, g: GRow, userId?: string, log = false) {
  const level = kindLevel(g.kind);
  const away = ctx.teams.get(g.awayTeamId)!;
  const home = ctx.teams.get(g.homeTeamId)!;
  if (!away || !home) throw new Error(`팀 없음 ${g.kind} ${g.awayTeamId} ${g.homeTeamId}`);
  const rot = level === 'AMATEUR' ? 3 : 5;
  const ra = rosterPlayers(ctx, away.id, level), rh = rosterPlayers(ctx, home.id, level);
  if (ra.length < 9 || rh.length < 9) throw new Error(`로스터 부족 ${g.kind} ${dkey(g.date)} ${away.name}:${ra.length} ${home.name}:${rh.length}`);
  const A = buildTeam(away, ra, teamGameNo(ctx, away.id, g.kind, g.date), rot);
  const H = buildTeam(home, rh, teamGameNo(ctx, home.id, g.kind, g.date), rot);
  const seed = (ctx.rng.next() * 4294967296) >>> 0;
  const post = isPost(g.kind);
  return {
    A, H,
    setup: { away: A.setup, home: H.setup, players: { ...A.players, ...H.players }, maxInnings: post ? 15 : g.kind.startsWith('HS') || g.kind.startsWith('UNI') ? 9 : 12, allowTie: !post && !g.kind.endsWith('TOUR'), userId, log, seed },
  } as { A: BuiltTeam; H: BuiltTeam; setup: Parameters<typeof newGame>[0] };
}

export function simulateAI(ctx: Ctx, g: GRow) {
  const { setup } = buildGameSetup(ctx, g);
  const st = simulateGame(setup);
  applyResult(ctx, g, st);
  return st;
}

export function applyResult(ctx: Ctx, g: GRow, st: GameState, keepLog = false) {
  const box = boxOf(st);
  const scope = kindScope(g.kind);
  const level = kindLevel(g.kind);
  const user = userPlayer(ctx);
  g.homeScore = st.score[1]; g.awayScore = st.score[0]; g.innings = st.inning; g.played = true;
  g.box = box as unknown;
  const involved = user && (box.bat[user.id] || box.pit[user.id]);
  g.userPlayed = !!involved;
  if (keepLog || involved) g.log = st.log; else g.log = undefined;
  markG(ctx, g.id);
  const teamOfPlayer = (id: string) => ctx.players.get(id)?.teamId ?? null;
  const today = dayIdx(ctx.save.currentDate);
  const rng = new Rng((st.rng ^ 0x9e3779b9) >>> 0);
  const ids = new Set([...Object.keys(box.bat), ...Object.keys(box.pit)]);
  for (const id of ids) {
    const p = ctx.players.get(id);
    if (!p) continue;
    const tn = ctx.teams.get(p.teamId ?? '')?.name ?? '';
    const row = statRow(ctx, p, scope, tn);
    const b = box.bat[id];
    const pt = box.pit[id];
    if (b) addInto(row.bat, b);
    if (pt) addInto(row.pit, pt);
    // 피로·부상
    const np = pt?.np ?? 0;
    const played = !!b || !!pt;
    if (!played) continue;
    let add = 0;
    if (pt && pt.gs) add += np * 0.6; else if (pt) add += np * 0.8;
    if (b && !isPitcherPos(p.position)) add += b.pa >= 3 ? 6 : 3;
    p.fatigue = clamp(p.fatigue + add, 0, 100);
    p.meta.fd = today;
    markP(ctx, id);
    const inj = injuryChance({ base: isPitcherPos(p.position) ? 0.0022 + np * 0.00003 : 0.0034, fatigue: p.fatigue, durability: p.ratings.durability, age: ageAt(ctx, p), personality: p.personality });
    if (!p.meta.inj && rng.chance(inj)) giveInjury(ctx, p, rng, np);
    if (b && !isPitcherPos(p.position)) {
      const recent = p.meta.recent ?? [];
      recent.push(b.h > 0 ? 1 : b.ab > 0 ? 0 : 1);
      p.meta.recent = recent.slice(-10);
    }
  }
  // 팀 성적 (리그 경기만)
  if (isLeagueGame(g.kind)) {
    const h = ctx.teams.get(g.homeTeamId)!, a = ctx.teams.get(g.awayTeamId)!;
    h.runsFor += g.homeScore; h.runsAg += g.awayScore; a.runsFor += g.awayScore; a.runsAg += g.homeScore;
    if (g.homeScore > g.awayScore) { h.wins++; a.losses++; } else if (g.homeScore < g.awayScore) { a.wins++; h.losses++; } else { h.draws++; a.draws++; }
    markT(ctx, h.id); markT(ctx, a.id);
  }
  void level; void teamOfPlayer;
  newsFromGame(ctx, g, box, st);
}

export const ageAt = (ctx: Ctx, p: PRow) => {
  const d = ctx.save.currentDate;
  let a = d.getUTCFullYear() - p.birthDate.getUTCFullYear();
  if (d.getUTCMonth() < p.birthDate.getUTCMonth() || (d.getUTCMonth() === p.birthDate.getUTCMonth() && d.getUTCDate() < p.birthDate.getUTCDate())) a--;
  return a;
};

export function giveInjury(ctx: Ctx, p: PRow, rng: Rng, pitches = 0) {
  const roll = rollInjury(rng, p.position, p.fatigue, pitches);
  const today = dayIdx(ctx.save.currentDate);
  const days = Math.round(roll.days * (1.25 - p.ratings.durability / 300) * (p.personality === 'CAREFUL' ? 0.95 : 1));
  const id = uid();
  p.meta.inj = { id, part: roll.part, sev: roll.severity, start: today, until: today + days, text: roll.text };
  markP(ctx, p.id);
  const expected = new Date(ctx.save.currentDate.getTime() + days * 86400000);
  ctx.ins.injuries.push({ id, playerId: p.id, part: roll.part, severity: roll.severity, startDate: ctx.save.currentDate, expectedEnd: expected, endedAt: null, description: roll.text });
  const ovr = overall(p.ratings, p.position);
  const t = ctx.teams.get(p.teamId ?? '');
  if (p.isUser) addNews(ctx, 'PLAYER', `${p.name}, ${roll.text} 진단`, `예상 결장 기간 ${days}일. 재활과 휴식에 집중해야 합니다.`, true);
  else if (p.level === 'ONE' && ovr >= 60 && roll.severity >= 2 && t) addNews(ctx, 'LEAGUE', `${t.short} ${p.name}, ${roll.text}…… 약 ${days}일 이탈`, '', false);
  return { roll, days };
}

function newsFromGame(ctx: Ctx, g: GRow, box: BoxResult, st: GameState) {
  if (!['KBO', 'WC', 'SPO', 'PO', 'KS'].includes(g.kind)) return;
  const home = ctx.teams.get(g.homeTeamId)!, away = ctx.teams.get(g.awayTeamId)!;
  const post = isPost(g.kind);
  for (const [id, b] of Object.entries(box.bat)) {
    const name = box.names[id];
    if (b.hr >= 2) addNews(ctx, 'LEAGUE', `${name}, ${b.hr}홈런 폭발! ${away.short}-${home.short}전`, `${b.ab}타수 ${b.h}안타 ${b.hr}홈런 ${b.rbi}타점`);
    else if (b.h >= 4) addNews(ctx, 'LEAGUE', `${name}, 한 경기 ${b.h}안타 맹타`, `${away.short} ${g.awayScore}:${g.homeScore} ${home.short}`);
  }
  for (const [id, p] of Object.entries(box.pit)) {
    const name = box.names[id];
    if (p.gs && p.cg && p.r === 0) addNews(ctx, 'LEAGUE', `${name}, 완봉승! ${p.so}탈삼진`, `${away.short} ${g.awayScore}:${g.homeScore} ${home.short}`, post);
    else if (p.gs && p.so >= 12) addNews(ctx, 'LEAGUE', `${name}, 탈삼진 ${p.so}개 — ${Math.floor(p.outs / 3)}이닝 ${p.er}자책`, '');
  }
  const last = st.line;
  if (st.inning >= 9 && last[1][last[1].length - 1] > 0 && g.homeScore > g.awayScore && st.half === 1) {
    addNews(ctx, 'LEAGUE', `${home.short}, ${away.short}에 끝내기 승리 (${g.awayScore}:${g.homeScore})`, '');
  }
  if (post) addNews(ctx, 'LEAGUE', `[${KIND_LABEL[g.kind]}] ${away.short} ${g.awayScore}:${g.homeScore} ${home.short}`, '', false);
}
