import { prisma } from './db';
import { Ctx, EventNew, PRow, addNews, dayIdx, addDays, markP, markSave, uid, userPlayer, roster } from './ctx';
import { clamp } from '@/engine/rng';
import { overall, ratingsOnly, ageOn } from '@/engine/ratings';
import { RKey, RATING_LABEL, isPitcherPos } from '@/engine/types';
import { marketSalary, rookieBonus, fmtWon, MIN_SALARY } from '@/engine/contracts';
import { proTeams, standings, createUniversityLeague, scheduleSeason } from './season';
import { perfBonus } from './season';

export interface Effect {
  trust?: number; morale?: number; fame?: number; cash?: number; fatigue?: number; condition?: number; scout?: number;
  ratings?: Partial<Record<RKey, number>>;
  action?: string; data?: Record<string, unknown>;
  slumpFactor?: number; retPen?: number;
}
export interface Spec {
  kind: string; title: string; body: string;
  choices: { id: string; label: string; hint?: string }[];
  effects: Record<string, Effect>; results: Record<string, string>;
  blocking?: boolean; expiresInDays?: number; defaultChoice?: string; data?: Record<string, unknown>;
}

export function pushEvent(ctx: Ctx, s: Spec) {
  const e: EventNew = {
    id: uid(), saveId: ctx.save.id, date: ctx.save.currentDate, kind: s.kind, title: s.title, body: s.body, choices: s.choices,
    payload: { effects: s.effects, results: s.results, blocking: !!s.blocking, defaultChoice: s.defaultChoice ?? s.choices[s.choices.length - 1].id, data: s.data ?? {} },
    resolved: false, choiceId: null, result: null, expiresAt: s.expiresInDays ? addDays(ctx.save.currentDate, s.expiresInDays) : null,
  };
  ctx.ins.events.push(e);
  return e;
}
const cool = (ctx: Ctx, kind: string, days: number) => {
  const c = (ctx.save.meta.cool as Record<string, number> | undefined) ?? {};
  const today = dayIdx(ctx.save.currentDate);
  if (c[kind] !== undefined && today - c[kind] < days) return false;
  c[kind] = today;
  ctx.save.meta.cool = c;
  return true;
};
export async function pendingKinds(ctx: Ctx): Promise<Set<string>> {
  const rows = await prisma.careerEvent.findMany({ where: { saveId: ctx.save.id, resolved: false }, select: { kind: true } });
  return new Set([...rows.map((r) => r.kind), ...ctx.ins.events.map((e) => e.kind)]);
}

// ───────────────────────── 사건 명세 ─────────────────────────
export function coachTalk(ctx: Ctx, p: PRow): Spec {
  const low = p.trust < 45;
  return {
    kind: 'COACH_TALK', title: '감독 면담', expiresInDays: 10,
    body: low ? '감독이 훈련 후 당신을 불렀습니다. "요즘 기회를 많이 못 주고 있는 건 알아. 네 생각은 어때?"' : '감독이 당신을 불러 훈련 태도와 팀 내 역할에 대해 이야기를 나눕니다. "잘하고 있다. 앞으로 어떻게 하고 싶나?"',
    choices: [{ id: 'humble', label: '더 열심히 하겠습니다', hint: '신뢰 +, 컨디션 영향 없음' }, { id: 'ask', label: '출전 기회를 더 주십시오', hint: '신뢰 ±, 자신감 +' }, { id: 'advice', label: '조언을 구한다', hint: '약점 보완 힌트(능력치 소폭 성장)' }],
    effects: { humble: { trust: 4, morale: 2 }, ask: p.trust >= 50 ? { trust: 3, morale: 4 } : { trust: -3, morale: 3 }, advice: { trust: 2, ratings: { mental: 0.5, [isPitcherPos(p.position) ? 'command' : 'eye']: 0.4 } as Partial<Record<RKey, number>> } },
    results: { humble: '감독이 고개를 끄덕였습니다. "그래, 꾸준히 해라."', ask: p.trust >= 50 ? '"좋다, 기회를 주겠다. 대신 결과로 보여줘."' : '"기회는 실력으로 얻는 거다." 감독의 표정이 굳었습니다.', advice: '감독의 조언이 도움이 되었습니다. 감각이 한결 나아졌습니다.' },
    defaultChoice: 'humble',
  };
}
export function mediaEvent(ctx: Ctx, p: PRow, why: string): Spec {
  return {
    kind: 'MEDIA', title: '언론 인터뷰 요청', expiresInDays: 7,
    body: `${why} 취재진이 인터뷰를 요청해 왔습니다.`,
    choices: [{ id: 'humble', label: '겸손하게 답한다', hint: '호감 +, 인지도 소폭 +' }, { id: 'bold', label: '자신감 있게 포부를 밝힌다', hint: '인지도 크게 +, 기대 부담' }, { id: 'decline', label: '정중히 사양한다', hint: '변화 없음' }],
    effects: { humble: { fame: 3, morale: 2, trust: 1 }, bold: { fame: 6, morale: 3, trust: p.personality === 'FREE' ? 0 : -1 }, decline: { fame: 0 } },
    results: { humble: '"팀 동료들 덕분입니다." 겸손한 인터뷰가 호평을 받았습니다.', bold: '"올해 목표는 분명합니다." 당찬 발언이 헤드라인을 장식했습니다.', decline: '인터뷰를 정중히 사양했습니다.' },
    defaultChoice: 'decline',
  };
}
export function fanEvent(ctx: Ctx, p: PRow): Spec {
  return {
    kind: 'FAN', title: '팬들의 응원', expiresInDays: 7,
    body: '경기 후 출구 앞에 팬들이 기다리고 있습니다. 응원 현수막과 사인 요청이 이어집니다.',
    choices: [{ id: 'sign', label: '사인회를 한다', hint: '인지도 +, 피로 +' }, { id: 'wave', label: '손을 흔들어 인사한다', hint: '소폭 +' }, { id: 'skip', label: '서둘러 숙소로 간다', hint: '변화 없음' }],
    effects: { sign: { fame: 3, morale: 4, fatigue: 4 }, wave: { fame: 1, morale: 2 }, skip: {} },
    results: { sign: '팬들과 사진도 찍었습니다. 힘이 나는 하루였습니다.', wave: '팬들이 환호했습니다.', skip: '피곤한 몸으로 숙소에 돌아왔습니다.' },
    defaultChoice: 'skip',
  };
}
export function scoutEvent(ctx: Ctx, p: PRow): Spec {
  const teamName = ctx.rng.pick(proTeams(ctx)).name;
  return {
    kind: 'SCOUT', title: '스카우트의 관심', expiresInDays: 10,
    body: `${teamName}의 스카우트가 경기를 지켜봤다는 소식입니다. 개인 면담과 쇼케이스 참가 제안이 들어왔습니다.`,
    choices: [{ id: 'showcase', label: '쇼케이스에 참가한다', hint: '스카우트 평가 ±, 피로 +' }, { id: 'meet', label: '면담만 한다', hint: '스카우트 평가 소폭 +' }, { id: 'focus', label: '시즌에 집중하겠다고 한다', hint: '변화 없음' }],
    effects: { showcase: { action: 'SHOWCASE', fatigue: 10, fame: 2 }, meet: { scout: 1, morale: 2 }, focus: { morale: 1 } },
    results: { showcase: '', meet: '스카우트와 좋은 인상을 주고받았습니다.', focus: '"지금은 팀 성적이 먼저입니다." 스카우트가 고개를 끄덕였습니다.' },
    defaultChoice: 'focus',
  };
}
export function tradeOffer(ctx: Ctx, p: PRow): Spec | null {
  const cur = p.teamId;
  const others = proTeams(ctx).filter((t) => t.id !== cur);
  const t = ctx.rng.pick(others);
  return {
    kind: 'TRADE', title: '트레이드 제안', expiresInDays: 7,
    body: `${t.name}에서 당신을 영입하고 싶다는 트레이드 제안이 도착했습니다. 현재 팀은 반대급부로 유망주를 받는 조건입니다. 새 팀에서는 ${p.trust < 50 ? '더 많은 출전 기회가 기대됩니다.' : '주전급 대우를 약속받았습니다.'}`,
    choices: [{ id: 'accept', label: `${t.short}(으)로 이적한다`, hint: '팀 변경, 신뢰도 새로 시작' }, { id: 'decline', label: '현 소속팀에 남는다', hint: '신뢰 +' }],
    effects: { accept: { action: 'TRADE', data: { teamId: t.id }, morale: 2 }, decline: { trust: 2, morale: -1 } },
    results: { accept: `${t.name} 유니폼을 입게 되었습니다.`, decline: '구단에 남기로 했습니다. 감독이 고마워했습니다.' },
    defaultChoice: 'decline', data: { teamId: t.id },
  };
}
export function overseasEvent(ctx: Ctx, p: PRow): Spec {
  const ovr = overall(ratingsOnly(p.ratings), p.position);
  const chance = clamp(0.35 + (ovr - 72) * 0.04, 0.15, 0.85);
  return {
    kind: 'OVERSEAS', title: '해외 진출 기회', expiresInDays: 25,
    body: `해외 구단 스카우트들이 당신의 활약을 높이 평가합니다. 포스팅 시스템을 통한 해외 진출이 가능합니다. (성공 가능성 약 ${Math.round(chance * 100)}%, 해외 시즌은 요약 기록으로 진행됩니다)`,
    choices: [{ id: 'post', label: '해외 진출에 도전한다', hint: '성공 시 해외 리그로 이적' }, { id: 'stay', label: 'KBO에 남는다', hint: '충성도 +, 연봉 협상 유리' }],
    effects: { post: { action: 'OVERSEAS', data: { chance } }, stay: { trust: 4, morale: 3, fame: 2 } },
    results: { post: '', stay: '"여기서 더 하고 싶습니다." 팬들이 환호했습니다.' },
    defaultChoice: 'stay',
  };
}
export function nationalEvent(ctx: Ctx, p: PRow): Spec {
  return {
    kind: 'NATIONAL', title: '국가대표 선발', expiresInDays: 14,
    body: '국가대표 코칭스태프가 당신을 대표팀 명단에 포함시키고 싶다고 연락해 왔습니다. 대회 일정으로 컨디션 관리가 까다로워질 수 있습니다.',
    choices: [{ id: 'join', label: '국가대표로 참가한다', hint: '인지도 크게 +, 피로 +' }, { id: 'decline', label: '소속팀 사정으로 고사한다', hint: '피로 없음, 신뢰 +' }],
    effects: { join: { action: 'NATIONAL', fame: 8, morale: 6, fatigue: 14, ratings: { mental: 0.8, clutch: 0.6 } }, decline: { trust: 2 } },
    results: { join: '태극마크를 달고 대회를 마쳤습니다. 값진 경험이었습니다.', decline: '"팀에 집중하겠습니다." 감독이 고마워했습니다.' },
    defaultChoice: 'decline',
  };
}
export function retireThought(ctx: Ctx, p: PRow, why: string): Spec {
  return {
    kind: 'RETIRE_THOUGHT', title: '은퇴 고민', expiresInDays: 30,
    body: `${why} 문득 은퇴라는 단어가 떠오릅니다. 가족과 이야기를 나누며 앞으로의 야구 인생을 고민합니다.`,
    choices: [{ id: 'continue', label: '조금 더 도전한다', hint: '의지 회복(멘탈 +)' }, { id: 'retire', label: '현역에서 은퇴한다', hint: '선수 생활을 마무리합니다' }],
    effects: { continue: { morale: 6, ratings: { mental: 0.6 } }, retire: { action: 'RETIRE' } },
    results: { continue: '"아직 끝나지 않았다." 마음을 다잡고 다시 글러브를 들었습니다.', retire: '' },
    defaultChoice: 'continue',
  };
}
export function slumpEvent(ctx: Ctx, p: PRow, days: number): Spec {
  return {
    kind: 'SLUMP', title: '슬럼프', expiresInDays: 5,
    body: `타이밍이 맞지 않고 자신감이 떨어졌습니다. 슬럼프가 약 ${days}일 이어질 전망입니다. (경기력 저하)`,
    choices: [{ id: 'extra', label: '특타·개인 훈련으로 돌파한다', hint: '슬럼프 -40%, 피로 +' }, { id: 'rest', label: '잠시 쉬며 머리를 식힌다', hint: '슬럼프 -25%, 컨디션 +' }, { id: 'talk', label: '코치와 상담한다', hint: '슬럼프 -30%, 신뢰 +' }],
    effects: { extra: { action: 'SLUMP', slumpFactor: 0.6, fatigue: 8 }, rest: { action: 'SLUMP', slumpFactor: 0.75, condition: 6 }, talk: { action: 'SLUMP', slumpFactor: 0.7, trust: 2 } },
    results: { extra: '배트를 수백 번 휘두르며 감각을 찾아가고 있습니다.', rest: '하루를 쉬며 마음을 가다듬었습니다.', talk: '코치가 메커니즘의 작은 문제를 짚어주었습니다.' },
    defaultChoice: 'rest',
  };
}
export function comebackEvent(ctx: Ctx, p: PRow, part: string): Spec {
  return {
    kind: 'COMEBACK', title: '부상 복귀', expiresInDays: 4,
    body: `${part} 부상에서 회복해 복귀할 수 있게 되었습니다. 의료진은 단계적 복귀를 권하지만, 팀은 하루빨리 돌아오길 바랍니다.`,
    choices: [{ id: 'gradual', label: '단계적으로 복귀한다', hint: '복귀 후 경기력 저하 작음' }, { id: 'now', label: '즉시 실전에 복귀한다', hint: '신뢰 +, 경기력 저하·재부상 위험' }],
    effects: { gradual: { action: 'COMEBACK', retPen: 0.015, morale: 1 }, now: { action: 'COMEBACK', retPen: 0.07, trust: 3, fatigue: 8 } },
    results: { gradual: '재활 경기부터 차근차근 감각을 되찾기로 했습니다.', now: '"괜찮습니다, 뛸 수 있습니다." 곧바로 실전에 복귀합니다.' },
    defaultChoice: 'gradual',
  };
}
export function streakEvent(ctx: Ctx, p: PRow, n: number): Spec {
  return {
    kind: 'STREAK', title: `${n}경기 연속 안타!`, expiresInDays: 6,
    body: `${n}경기 연속 안타 행진! 구단과 언론의 관심이 뜨겁습니다. 기록 도전에 대한 질문이 쏟아집니다.`,
    choices: [{ id: 'calm', label: '"평소처럼 하겠습니다"', hint: '컨디션 안정' }, { id: 'goal', label: '"기록에 도전하겠습니다!"', hint: '인지도 +, 부담' }],
    effects: { calm: { fame: 2, morale: 3 }, goal: { fame: 5, morale: 2, fatigue: 3 } },
    results: { calm: '담담한 태도가 오히려 화제가 됐습니다.', goal: '팬들이 기록을 응원하는 현수막을 내걸었습니다.' },
    defaultChoice: 'calm',
  };
}

// ───────────────────────── 계약 관련 ─────────────────────────
export function rookieContractEvent(ctx: Ctx, p: PRow, teamId: string, round: number, pick: number): Spec {
  const t = ctx.teams.get(teamId)!;
  const bonus = rookieBonus(round, pick);
  return {
    kind: 'DRAFT_PICK', title: `신인 드래프트 지명 — ${t.name}`, blocking: true,
    body: `${ctx.save.season} KBO 신인 드래프트에서 ${round}라운드 ${pick}순위로 ${t.name}의 지명을 받았습니다! 계약금 ${fmtWon(bonus)}, 첫해 연봉 ${fmtWon(MIN_SALARY)}의 신인 계약을 제시받았습니다.`,
    choices: [{ id: 'sign', label: '계약하고 프로에 입단한다', hint: '2군에서 시작' }, { id: 'uni', label: '대학에 진학해 다시 도전한다', hint: '4년 후 재지명 기회' }],
    effects: { sign: { action: 'SIGN_ROOKIE', data: { teamId, bonus, round, pick } }, uni: { action: 'GO_UNIVERSITY' } },
    results: { sign: '', uni: '' }, defaultChoice: 'sign', data: { teamId, bonus, round, pick },
  };
}
export function rookieContractEventFor(ctx: Ctx, p: PRow, pk: { round: number; pick: number; teamId: string }): Spec {
  return rookieContractEvent(ctx, p, pk.teamId, pk.round, pk.pick);
}
export function undraftedEvent(ctx: Ctx, p: PRow): Spec {
  const hs = ctx.save.meta.hsActive;
  const last = !hs && (p.schoolYear ?? 0) >= 4;
  if (last) {
    return {
      kind: 'UNDRAFTED', title: '지명받지 못했습니다', blocking: true,
      body: '대학 마지막 해에도 프로 구단의 지명을 받지 못했습니다. 야구를 계속할 수 있는 길은 많지 않습니다.',
      choices: [{ id: 'retire', label: '현역 생활을 마무리한다', hint: '사회인 야구와 지도자의 길' }],
      effects: { retire: { action: 'RETIRE' } }, results: { retire: '' }, defaultChoice: 'retire',
    };
  }
  return {
    kind: 'UNDRAFTED', title: hs ? '드래프트에서 지명받지 못했습니다' : '이번에도 지명받지 못했습니다', blocking: true,
    body: hs ? '프로 10개 구단 중 어느 곳도 당신의 이름을 부르지 않았습니다. 아직 끝난 것이 아닙니다. 대학 야구부에서 4년간 성장해 다시 도전할 수 있습니다.' : '다시 한 번 기회를 노립니다. 올 한 해 더 성장해서 다음 드래프트에 도전하세요.',
    choices: hs ? [{ id: 'uni', label: '대학에 진학해 재도전한다', hint: '대학리그 · 3학년부터 다시 드래프트 대상' }, { id: 'retire', label: '야구를 그만둔다', hint: '선수 생활 종료' }] : [{ id: 'again', label: '다음 드래프트를 노린다', hint: '계속 성장' }, { id: 'retire', label: '야구를 그만둔다', hint: '선수 생활 종료' }],
    effects: hs ? { uni: { action: 'GO_UNIVERSITY' }, retire: { action: 'RETIRE' } } : { again: { morale: 3 }, retire: { action: 'RETIRE' } },
    results: hs ? { uni: '', retire: '' } : { again: '이를 악물고 다시 시작합니다.', retire: '' }, defaultChoice: hs ? 'uni' : 'again',
  };
}

export function perfFor(ctx: Ctx, p: PRow): number {
  const r = ctx.stats.get(`${p.id}|KBO`);
  if (!r) return 0;
  if (isPitcherPos(p.position)) return r.pit.outs >= 60 ? clamp((4.3 - (r.pit.er * 27) / r.pit.outs) * 1.6, -4, 6) : 0;
  const b = r.bat; if (b.pa < 100) return 0;
  const o = (b.h + b.bb + b.hbp) / Math.max(1, b.ab + b.bb + b.hbp + b.sf) + (b.h + b.d2 + 2 * b.d3 + 3 * b.hr) / Math.max(1, b.ab);
  return clamp((o - 0.715) * 18, -4, 6);
}

export function salaryEvent(ctx: Ctx, p: PRow): Spec | null {
  const t = ctx.teams.get(p.teamId ?? '');
  if (!t) return null;
  const age = ageOn(p.birthDate, ctx.save.currentDate);
  const ovr = overall(ratingsOnly(p.ratings), p.position);
  const perf = perfFor(ctx, p);
  const fair = marketSalary(ovr, age, perf);
  const cur = (p.meta.contract as { salary: number } | undefined)?.salary ?? MIN_SALARY;
  const years = (p.meta.proYears as number) ?? 0;
  // 구단 제시: 시장가의 85~95%, 단 경력이 짧으면 인상폭 제한
  let offer = Math.round((fair * (0.86 + ctx.rng.next() * 0.1)) / 100) * 100;
  if (years <= 2) offer = Math.min(offer, Math.round(Math.max(cur * 1.6, MIN_SALARY * 1.2) / 100) * 100);
  offer = Math.max(offer, Math.round(cur * 0.8), MIN_SALARY);
  const high = Math.round((offer * 1.18) / 100) * 100;
  const max = Math.round((offer * 1.4) / 100) * 100;
  const fairness = fair / offer;
  const pHigh = clamp(0.8 - (1.18 - fairness) * 1.1 + (p.trust - 50) * 0.003, 0.15, 0.95);
  const pMax = clamp(0.5 - (1.4 - fairness) * 1.2 + (p.trust - 50) * 0.003, 0.03, 0.8);
  const eligibleFA = years >= 8;
  const choices = [
    { id: 'accept', label: `${fmtWon(offer)}에 도장 찍는다`, hint: '무난한 합의' },
    { id: 'high', label: `${fmtWon(high)}을 요구한다`, hint: `성사 확률 약 ${Math.round(pHigh * 100)}%` },
    { id: 'max', label: `${fmtWon(max)}을 요구한다`, hint: `성사 확률 약 ${Math.round(pMax * 100)}%, 실패 시 관계 악화` },
  ];
  return {
    kind: 'SALARY', title: `${ctx.save.season + 1}시즌 연봉 협상`, blocking: true, expiresInDays: 45,
    body: `${t.name} 구단이 내년 연봉 ${fmtWon(offer)}을 제시했습니다. (현재 ${fmtWon(cur)} / 올 시즌 평가 ${perf >= 2 ? '매우 좋음' : perf >= 0 ? '무난' : '아쉬움'} / 시장 적정가 약 ${fmtWon(fair)})${eligibleFA ? ' 8시즌을 채워 FA 자격을 얻었습니다.' : ''}`,
    choices: eligibleFA ? [...choices, { id: 'fa', label: 'FA 시장에 나간다', hint: '여러 구단의 제안을 비교' }] : choices,
    effects: {
      accept: { action: 'SIGN', data: { salary: offer, years: 1 } },
      high: { action: 'NEGOTIATE', data: { salary: high, fallback: offer, p: pHigh } },
      max: { action: 'NEGOTIATE', data: { salary: max, fallback: offer, p: pMax, harsh: true } },
      fa: { action: 'FA', data: { fair, ovr } },
    },
    results: { accept: '', high: '', max: '', fa: '' }, defaultChoice: 'accept', data: { offer, fair },
  };
}

// ───────────────────────── 해결 ─────────────────────────
export async function resolveEvent(ctx: Ctx, eventId: string, choiceId: string): Promise<{ ok: boolean; message: string }> {
  const ev = await prisma.careerEvent.findFirst({ where: { id: eventId, saveId: ctx.save.id } });
  if (!ev || ev.resolved) return { ok: false, message: '이미 처리되었거나 존재하지 않는 이벤트입니다.' };
  const payload = ev.payload as unknown as { effects: Record<string, Effect>; results: Record<string, string> };
  const choices = ev.choices as { id: string }[];
  if (!choices.some((c) => c.id === choiceId)) return { ok: false, message: '잘못된 선택입니다.' };
  const eff = payload.effects[choiceId] ?? {};
  let msg = payload.results[choiceId] ?? '';
  const p = userPlayer(ctx);
  if (!p) return { ok: false, message: '선수가 없습니다.' };
  if (eff.trust) p.trust = clamp(p.trust + eff.trust * (p.personality === 'LEADER' && eff.trust > 0 ? 1.3 : 1), 0, 100);
  if (eff.morale) p.morale = clamp(p.morale + eff.morale, 0, 100);
  if (eff.fatigue) p.fatigue = clamp(p.fatigue + eff.fatigue, 0, 100);
  if (eff.condition) p.condition = clamp(p.condition + eff.condition, 0, 100);
  if (eff.fame) p.meta.fame = clamp(((p.meta.fame as number) ?? 0) + eff.fame, 0, 100);
  if (eff.scout) p.meta.scout = ((p.meta.scout as number) ?? 0) + eff.scout;
  if (eff.cash) { ctx.save.meta.cash += eff.cash; }
  if (eff.ratings) for (const k of Object.keys(eff.ratings) as RKey[]) {
    const cap = p.ratings.caps[k] ?? 99;
    p.ratings = { ...p.ratings, [k]: Math.min(Math.max(cap, p.ratings[k]), p.ratings[k] + (eff.ratings[k] ?? 0)) };
  }
  if (eff.action) msg = (await runAction(ctx, p, eff, ev.kind, ev.payload as { data?: Record<string, unknown> })) || msg;
  markP(ctx, p.id); markSave(ctx);
  ctx.upd.eventResolve.push({ id: ev.id, choiceId, result: msg });
  return { ok: true, message: msg };
}

export async function resolveExpired(ctx: Ctx) {
  const rows = await prisma.careerEvent.findMany({ where: { saveId: ctx.save.id, resolved: false, expiresAt: { lte: ctx.save.currentDate } } });
  for (const ev of rows) {
    const def = (ev.payload as { defaultChoice?: string }).defaultChoice;
    if (def) await resolveEvent(ctx, ev.id, def);
  }
}

function setContract(ctx: Ctx, p: PRow, c: { teamName: string; years: number; salary: number; bonus: number; type: string }) {
  const old = p.meta.contract as { id: string } | undefined;
  if (old?.id) ctx.upd.contractOff.push(old.id);
  const id = uid();
  p.meta.contract = { id, teamName: c.teamName, startYear: ctx.save.season, years: c.years, salary: c.salary, bonus: c.bonus, type: c.type };
  ctx.ins.contracts.push({ id, playerId: p.id, teamName: c.teamName, startYear: ctx.save.season, years: c.years, salary: c.salary, signingBonus: c.bonus, type: c.type, active: true });
}

async function runAction(ctx: Ctx, p: PRow, eff: Effect, kind: string, payload: { data?: Record<string, unknown> }): Promise<string> {
  const rng = ctx.rng;
  const d = (eff.data ?? {}) as Record<string, number | string>;
  const today = dayIdx(ctx.save.currentDate);
  switch (eff.action) {
    case 'SHOWCASE': {
      const ovr = overall(ratingsOnly(p.ratings), p.position);
      const score = (ovr - 45) * 0.12 + perfBonus(ctx, p) * 0.4 + rng.normal(0, 1.3) + (p.personality === 'COMPETITIVE' ? 0.6 : 0);
      const gain = clamp(score, -2, 3);
      p.meta.scout = ((p.meta.scout as number) ?? 0) + gain;
      addNews(ctx, 'PLAYER', `${p.name}, 프로 스카우트 쇼케이스 ${gain > 1 ? '호평' : gain < -0.5 ? '아쉬운 평가' : '무난'}`, '', gain > 1);
      return gain > 1 ? '쇼케이스에서 스카우트들의 눈도장을 확실히 받았습니다!' : gain < -0.5 ? '긴장한 탓인지 실력을 다 보여주지 못했습니다.' : '무난하게 쇼케이스를 마쳤습니다.';
    }
    case 'TRADE': {
      const t = ctx.teams.get(String(d.teamId ?? (payload.data as { teamId?: string })?.teamId));
      if (!t) return '트레이드가 무산되었습니다.';
      const from = ctx.teams.get(p.teamId ?? '');
      p.teamId = t.id; p.trust = 50; p.jersey = null;
      const c = p.meta.contract as { salary: number; years: number } | undefined;
      setContract(ctx, p, { teamName: t.name, years: c?.years ?? 1, salary: c?.salary ?? MIN_SALARY, bonus: 0, type: 'TRADE' });
      addNews(ctx, 'TRANSACTION', `${p.name}, ${from?.short ?? ''}에서 ${t.short}(으)로 트레이드`, `${t.name}이(가) 선수 ${p.name}을(를) 영입했습니다.`, true);
      return `${t.name}으로 이적했습니다. 새로운 도전이 시작됩니다.`;
    }
    case 'OVERSEAS': {
      const ok = rng.chance(Number(d.chance ?? 0.4));
      if (!ok) { p.morale = clamp(p.morale - 8, 0, 100); addNews(ctx, 'PLAYER', `${p.name}, 해외 진출 협상 결렬`, '', true); return '포스팅 협상이 결렬되었습니다. KBO에 잔류합니다.'; }
      const from = ctx.teams.get(p.teamId ?? '');
      p.level = 'ABROAD'; p.teamId = null; p.meta.abroad = { since: ctx.save.season, team: rng.pick(['LA 마리너스', '뉴욕 해머스', '시카고 파이어버즈', '샌프란시스코 포그', '도쿄 사무라이즈']), years: 0 };
      addNews(ctx, 'PLAYER', `${p.name}, 해외 진출 성공!`, `${from?.name ?? ''}을(를) 떠나 ${(p.meta.abroad as { team: string }).team}와(과) 계약했습니다.`, true);
      return `${(p.meta.abroad as { team: string }).team}와(과) 계약했습니다! 새로운 무대에서 도전합니다.`;
    }
    case 'NATIONAL': {
      addNews(ctx, 'PLAYER', `${p.name}, 국가대표로 출전`, '', true);
      return '';
    }
    case 'SLUMP': {
      if (p.meta.slump) p.meta.slump.until = today + Math.max(1, Math.round((p.meta.slump.until - today) * (eff.slumpFactor ?? 1)));
      return '';
    }
    case 'COMEBACK': {
      p.meta.ret = { until: today + 14, pen: eff.retPen ?? 0.03 };
      return '';
    }
    case 'RETIRE': {
      retireUser(ctx, p);
      return '선수 생활을 마무리했습니다. 그동안의 여정을 커리어 탭에서 돌아볼 수 있습니다.';
    }
    case 'GO_UNIVERSITY': {
      p.meta.goUni = true;
      return '대학 진학을 선택했습니다. 다음 해 3월, 대학 야구부에서 새 출발을 합니다.';
    }
    case 'SIGN_ROOKIE': {
      const t = ctx.teams.get(String(d.teamId))!;
      p.teamId = t.id; p.level = 'TWO'; p.schoolYear = null; p.draftYear = ctx.save.season; p.trust = 45; p.jersey = pickJersey(ctx, t.id);
      p.meta.proYears = 0;
      ctx.save.stage = 'PRO';
      setContract(ctx, p, { teamName: t.name, years: 1, salary: MIN_SALARY, bonus: Number(d.bonus), type: 'ROOKIE' });
      ctx.save.meta.cash += Number(d.bonus);
      addNews(ctx, 'TRANSACTION', `${t.short}, 신인 ${p.name}과 계약 — 계약금 ${fmtWon(Number(d.bonus))}`, '', true);
      return `${t.name}과 계약했습니다! 계약금 ${fmtWon(Number(d.bonus))}. 2군에서 프로 첫걸음을 시작합니다.`;
    }
    case 'SIGN': {
      const t = ctx.teams.get(p.teamId ?? '');
      setContract(ctx, p, { teamName: t?.name ?? '', years: Number(d.years ?? 1), salary: Number(d.salary), bonus: 0, type: 'RENEW' });
      return `${t?.name ?? ''}과 ${ctx.save.season + 1}시즌 연봉 ${fmtWon(Number(d.salary))}에 합의했습니다.`;
    }
    case 'NEGOTIATE': {
      const t = ctx.teams.get(p.teamId ?? '');
      const ok = rng.chance(Number(d.p));
      if (ok) {
        setContract(ctx, p, { teamName: t?.name ?? '', years: 1, salary: Number(d.salary), bonus: 0, type: 'RENEW' });
        p.morale = clamp(p.morale + 4, 0, 100);
        return `협상 성공! 연봉 ${fmtWon(Number(d.salary))}에 합의했습니다.`;
      }
      setContract(ctx, p, { teamName: t?.name ?? '', years: 1, salary: Number(d.fallback), bonus: 0, type: 'RENEW' });
      p.trust = clamp(p.trust - (d.harsh ? 5 : 2), 0, 100); p.morale = clamp(p.morale - (d.harsh ? 6 : 3), 0, 100);
      return `구단이 요구를 받아들이지 않았습니다. 처음 제시안인 ${fmtWon(Number(d.fallback))}에 도장을 찍었습니다.`;
    }
    case 'FA': {
      // FA 시장: 3개 구단의 제안 이벤트 생성
      const teams = rng.shuffle(proTeams(ctx).filter((t) => t.id !== p.teamId)).slice(0, 3);
      const fair = Number(d.fair);
      const cur = ctx.teams.get(p.teamId ?? '');
      const offers = [...(cur ? [cur] : []), ...teams].map((t, i) => ({ t, years: rng.int(2, 4), salary: Math.round((fair * (i === 0 ? 1.0 : 1.05 + rng.next() * 0.35)) / 100) * 100 }));
      pushEvent(ctx, {
        kind: 'FA_OFFER', title: 'FA 시장 — 구단 제안', blocking: true, expiresInDays: 30,
        body: `FA를 선언했습니다. 여러 구단이 제안을 보내왔습니다. 계약 기간·금액·팀 환경을 비교해 결정하세요.`,
        choices: offers.map((o, i) => ({ id: `o${i}`, label: `${o.t.name} — ${o.years}년 연 ${fmtWon(o.salary)}`, hint: i === 0 && cur ? '잔류' : '이적' })),
        effects: Object.fromEntries(offers.map((o, i) => [`o${i}`, { action: 'SIGN_FA', data: { teamId: o.t.id, years: o.years, salary: o.salary } }])),
        results: Object.fromEntries(offers.map((_, i) => [`o${i}`, ''])), defaultChoice: 'o0',
      });
      return 'FA를 선언했습니다. 구단들의 제안이 도착할 때까지 잠시 기다립니다.';
    }
    case 'SIGN_FA': {
      const t = ctx.teams.get(String(d.teamId))!;
      const moved = t.id !== p.teamId;
      if (moved) { const from = ctx.teams.get(p.teamId ?? ''); p.teamId = t.id; p.trust = 50; addNews(ctx, 'TRANSACTION', `[FA] ${p.name}, ${from?.short ?? ''}에서 ${t.short}(으)로 이적`, `${d.years}년 총액 ${fmtWon(Number(d.salary) * Number(d.years))} 계약`, true); }
      else addNews(ctx, 'TRANSACTION', `[FA] ${p.name}, ${t.short} 잔류`, `${d.years}년 연 ${fmtWon(Number(d.salary))}`, true);
      setContract(ctx, p, { teamName: t.name, years: Number(d.years), salary: Number(d.salary), bonus: 0, type: 'FA' });
      return `${t.name}과 ${d.years}년 계약을 체결했습니다. 연봉 ${fmtWon(Number(d.salary))}.`;
    }
    case 'TRYOUT': {
      if (rng.chance(0.4)) {
        const t = rng.pick(proTeams(ctx));
        p.teamId = t.id; p.level = 'TWO'; p.trust = 40; p.jersey = pickJersey(ctx, t.id);
        setContract(ctx, p, { teamName: t.name, years: 1, salary: MIN_SALARY, bonus: 0, type: 'TRAINEE' });
        addNews(ctx, 'TRANSACTION', `${p.name}, ${t.short} 입단 테스트 통과`, '', true);
        return `${t.name} 입단 테스트를 통과해 새 둥지를 틀었습니다.`;
      }
      retireUser(ctx, p);
      return '입단 테스트에서 고배를 마셨습니다. 선수 생활을 마무리합니다.';
    }
    case 'RETURN_KBO': {
      const t = rng.pick(proTeams(ctx));
      p.level = 'ONE'; p.teamId = t.id; p.trust = 60; p.meta.abroad = null;
      const fair = marketSalary(overall(ratingsOnly(p.ratings), p.position), ageOn(p.birthDate, ctx.save.currentDate));
      setContract(ctx, p, { teamName: t.name, years: 2, salary: fair, bonus: 0, type: 'FA' });
      addNews(ctx, 'TRANSACTION', `${p.name}, 해외 생활을 마치고 ${t.short} 복귀`, `연봉 ${fmtWon(fair)}`, true);
      return `${t.name}으로 복귀합니다. 연봉 ${fmtWon(fair)}.`;
    }
    default: return '';
  }
  void kind;
}

function pickJersey(ctx: Ctx, teamId: string) {
  const used = new Set(roster(ctx, teamId).map((p) => p.jersey));
  for (const n of [18, 7, 17, 25, 33, 10, 1, 99]) if (!used.has(n)) return n;
  for (let i = 1; i < 100; i++) if (!used.has(i)) return i;
  return 99;
}

export function retireUser(ctx: Ctx, p: PRow) {
  ctx.save.status = 'RETIRED';
  p.level = 'RETIRED';
  p.meta.retiredOn = ctx.save.currentDate.toISOString().slice(0, 10);
  addNews(ctx, 'PLAYER', `${p.name}, 현역 은퇴 — ${ageOn(p.birthDate, ctx.save.currentDate)}세`, '긴 야구 여정이 마무리되었습니다. 커리어 탭에서 전체 기록을 확인할 수 있습니다.', true);
}
void standings; void createUniversityLeague; void scheduleSeason;
