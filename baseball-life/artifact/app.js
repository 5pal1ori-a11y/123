// BASEBALL LIFE 체험판 — 브라우저에서 실제 엔진(engine.js)을 구동한다. 저장: localStorage
'use strict';
const B = window.BL;
const KEY = 'baseball-life-demo-v1';
const $app = document.getElementById('app');
let G = null;          // 게임 상태
let tab = 'home';      // 현재 메뉴
let sub = {};          // 메뉴별 하위 탭
let draftForm = null;  // 선수 생성 폼 상태

// ───────────── 유틸 ─────────────
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = (v) => Math.round(v * 10) / 10;
const f3 = (v) => B.fmt3(v);
const dayN = (iso) => Math.floor(Date.parse(iso + 'T00:00:00Z') / 86400000);
const isoOf = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const addDay = (iso, n = 1) => isoOf(dayN(iso) + n);
const iso = (d) => d.toISOString().slice(0, 10);
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const dateKo = (s) => { const d = new Date(s + 'T00:00:00Z'); return `${d.getUTCFullYear()}.${d.getUTCMonth() + 1}.${d.getUTCDate()} (${DOW[d.getUTCDay()]})`; };
const rng = () => new B.Rng(G.rng);
function withRng(fn) { const r = new B.Rng(G.rng); const out = fn(r); G.rng = r.state; return out; }
function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => (t.style.display = 'none'), 2600); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(G)); } catch (e) { /* 저장 불가 환경: 메모리에서만 진행 */ } }
function load() { try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
const user = () => G.players[G.userId];
const myTeam = () => G.teams[user().teamId];
const isPit = (p) => B.isPitcherPos(p.pos);
const ovr = (p) => B.overall(B.ratingsOnly(p.ratings), p.pos);
const POS_KO = B.POSITION_LABEL;
const RK = B.RATING_LABEL;
const injured = (p) => !!p.inj && p.inj.until > dayN(G.date);
const returning = (p) => p.ret && p.ret.until > dayN(G.date) ? p.ret.pen : 0;
const stat = (id) => (G.stats[id] ??= { bat: B.emptyBat(), pit: B.emptyPit() });
function news(cat, head, body) { G.news.unshift({ d: G.date, cat, head, body: body || '' }); if (G.news.length > 200) G.news.length = 200; }
function clog(text) { G.career.unshift({ d: G.date, text }); }
const grade = (v) => B.grade(v);

// ───────────── 월드 생성 ─────────────
const ALLOC_TOTAL = 24, ALLOC_MAX = 10;
const POS_LIST = ['SP', 'RP', 'CP', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const BAT_ALLOC = ['contact', 'power', 'eye', 'speed', 'defense', 'arm', 'clutch'];
const PIT_ALLOC = ['velocity', 'stuff', 'command', 'breaking', 'stamina', 'composure', 'pressure'];

function userRatings(inp) {
  const r = new B.Rng(inp.seed >>> 0);
  const focus = Math.max(-2, Math.min(2, inp.focus));
  const potential = B.clamp(64 + focus * 5 + r.normal(0, 5), 45, 92);
  const g = B.generatePlayer({ rng: r, age: 18, position: inp.pos, quality: 51.5 - focus * 2.2 + r.normal(0, 1.2), spread: 6, potential, growthType: inp.growth, personality: inp.personality });
  let rt = g.ratings, left = ALLOC_TOTAL;
  for (const k of Object.keys(inp.alloc)) {
    const pts = Math.min(ALLOC_MAX, Math.max(0, inp.alloc[k] | 0), left); left -= pts;
    rt = { ...rt, [k]: Math.min(99, rt[k] + pts), caps: { ...rt.caps, [k]: Math.max(rt.caps[k] ?? 0, rt[k] + pts + 4) } };
  }
  return { g, ratings: rt };
}

function newWorld(inp) {
  const r = new B.Rng((Math.random() * 4294967295) >>> 0);
  const names = r.shuffle([...B.HS_NAMES]).slice(0, 16);
  const cities = [...B.HS_CITIES];
  const teams = {}, players = {}, order = [];
  names.forEach((n, i) => {
    const id = 's' + i;
    teams[id] = { id, name: n + '고등학교', short: n + '고', color: B.HS_COLORS[i % B.HS_COLORS.length], city: cities[i % cities.length], w: 0, l: 0, d: 0, rs: 0, ra: 0 };
    order.push(id);
    B.AMATEUR_SLOTS.forEach((pos, k) => {
      const age = r.chance(0.34) ? 17 : 18;
      const g = B.generatePlayer({ rng: r, age, position: pos, quality: B.amateurQuality(r, 'HS') });
      const pid = `${id}p${k}`;
      players[pid] = { id: pid, name: g.name, pos, bats: g.bats, throws: g.throwsHand, ratings: g.ratings, cond: 80, fat: 8, trust: 50, teamId: id, year: age === 18 ? 3 : 2, personality: g.personality, growth: g.growthType, age, height: g.heightCm, weight: g.weightKg, fame: 0 };
    });
  });
  const ur = userRatings(inp);
  const uid = 'user';
  // 출전 기회가 있는 학교 배정: 같은 포지션에서 자신보다 강한 선수가 1명 이하인 학교 중 무작위
  const uo = B.overall(B.ratingsOnly(ur.ratings), inp.pos);
  const better = (tid) => Object.values(players).filter((p) => p.teamId === tid && (p.pos === inp.pos) && B.overall(B.ratingsOnly(p.ratings), p.pos) > uo).length;
  const cand = order.filter((t) => better(t) <= 1);
  const sid = r.pick(cand.length ? cand : [...order].sort((a, b) => better(a) - better(b)).slice(0, 3));
  players[uid] = { id: uid, name: inp.name, pos: inp.pos, bats: inp.bats, throws: inp.throws, ratings: ur.ratings, cond: 85, fat: 5, trust: 56, teamId: sid, year: 3, personality: inp.personality, growth: inp.growth, age: 18, height: inp.height, weight: inp.weight, fame: 1, isUser: true, morale: 65 };
  const fx = B.amateurSchedule(2027, order, false).map((f) => ({ date: iso(f.date), home: f.home, away: f.away, round: f.round, played: false }));
  G = { v: 1, rng: r.next() * 4294967296 >>> 0, date: '2027-03-01', userId: uid, teams, players, fixtures: fx, stats: {}, news: [], career: [], games: [], events: [], live: null, auto: false, phase: 'SEASON', draft: null, plans: [], log: [] };
  news('PLAYER', `${teams[sid].short} ${inp.name}, 고교 마지막 시즌 시작`, `${teams[sid].name} 3학년 ${inp.name}(${POS_KO[inp.pos]}). 올가을 프로 드래프트를 향한 마지막 도전이 시작됩니다.`);
  news('LEAGUE', '2027 고교야구 주말리그 개막', '16개 학교가 3월 중순부터 토요일마다 경기를 치릅니다.');
  clog(`${teams[sid].name} 3학년으로 마지막 시즌을 시작했다.`);
  save();
}

// ───────────── 로스터/경기 ─────────────
function rosterOf(teamId) {
  const today = dayN(G.date), out = [];
  for (const p of Object.values(G.players)) {
    if (p.teamId !== teamId) continue;
    const inj = p.inj && p.inj.until > today;
    out.push({ id: p.id, name: p.name, pos: p.pos, bats: p.bats, throws: p.throws, ratings: p.ratings, form: { condition: p.cond, fatigue: p.fat, returning: p.ret && p.ret.until > today ? p.ret.pen : 0, slump: 0 }, healthy: !inj, trust: p.trust, isUser: !!p.isUser });
  }
  return out;
}
function gameNoOf(teamId) { return G.fixtures.filter((f) => f.played && (f.home === teamId || f.away === teamId)).length; }
function setupFor(fx, userId, log) {
  const A = G.teams[fx.away], H = G.teams[fx.home];
  const a = B.buildTeam(A, rosterOf(A.id), gameNoOf(A.id), 3);
  const h = B.buildTeam(H, rosterOf(H.id), gameNoOf(H.id), 3);
  const seed = withRng((r) => (r.next() * 4294967296) >>> 0);
  return { a, h, setup: { away: a.setup, home: h.setup, players: { ...a.players, ...h.players }, maxInnings: 9, allowTie: true, userId, log, seed } };
}
function userInGame(built) {
  const u = G.userId;
  return [built.a, built.h].some((t) => t.setup.lineup.some((l) => l.pid === u));
}
function applyResult(fxIdx, st) {
  const fx = G.fixtures[fxIdx], box = B.boxOf(st);
  fx.played = true; fx.score = [box.score[0], box.score[1]]; fx.inn = box.innings;
  const A = G.teams[fx.away], H = G.teams[fx.home];
  A.rs += box.score[0]; A.ra += box.score[1]; H.rs += box.score[1]; H.ra += box.score[0];
  if (box.score[0] > box.score[1]) { A.w++; H.l++; } else if (box.score[0] < box.score[1]) { H.w++; A.l++; } else { A.d++; H.d++; }
  for (const [pid, b] of Object.entries(box.bat)) B.addInto(stat(pid).bat, b);
  for (const [pid, p] of Object.entries(box.pit)) {
    B.addInto(stat(pid).pit, p);
    const pl = G.players[pid]; if (pl && pl.id !== G.userId) pl.fat = Math.min(100, pl.fat + Math.min(60, (p.np || 0) * 0.55));
  }
  const rec = { d: fx.date, home: fx.home, away: fx.away, score: fx.score, box };
  if ([fx.home, fx.away].includes(user().teamId)) {
    G.games.unshift(rec);
    const me = user(), b = box.bat[me.id], p = box.pit[me.id];
    const my = fx.home === me.teamId ? 1 : 0, won = box.score[my] > box.score[1 - my], tie = box.score[0] === box.score[1];
    const opp = G.teams[my ? fx.away : fx.home];
    let line = '';
    if (b && b.pa) line = `${b.ab}타수 ${b.h}안타${b.hr ? ` ${b.hr}홈런` : ''}${b.rbi ? ` ${b.rbi}타점` : ''}`;
    if (p && p.outs) line += `${line ? ', ' : ''}${B.innings(p.outs)}이닝 ${p.so}K ${p.er}자책`;
    news('GAME', `${G.teams[me.teamId].short} ${tie ? '무' : won ? '승' : '패'} ${box.score[my]}:${box.score[1 - my]} ${opp.short}`, line ? `${me.name}: ${line}` : `${me.name} 결장.`);
    if (b && b.hr) clog(`${opp.short}전에서 홈런을 터뜨렸다.`);
    if (b && b.h >= 3) news('PLAYER', `${me.name}, ${b.h}안타 맹타`, `${opp.short}전 ${line}.`);
    if (p && p.outs >= 21 && p.er <= 1) news('PLAYER', `${me.name} 역투`, `${opp.short}전 ${line}.`);
  }
}
function simFixture(i) { const built = setupFor(G.fixtures[i], undefined, false); const st = B.simulateGame(built.setup); applyResult(i, st); }

// ───────────── 일 진행 ─────────────
function planEffect(plan, gameDay) {
  const u = user();
  if (injured(u) && B.blockedActions(u.inj.part, u.inj.sev).includes(plan.action)) plan = { ...plan, action: 'REST', intensity: 2 };
  const st = { ratings: u.ratings, age: u.age, position: u.pos, growthType: u.growth, personality: u.personality, condition: u.cond, fatigue: u.fat, morale: u.morale };
  const res = withRng((r) => {
    const t = B.trainingGain(st, plan, r);
    if (gameDay) { for (const k of Object.keys(t.delta)) t.delta[k] *= 0.6; t.fatigueDelta *= 0.6; }
    return t;
  });
  if (plan.action === 'LESSON') { if (G.cash === undefined) G.cash = 170; if (G.cash < B.LESSON_COST) { toast('레슨비(30만원)가 부족해 휴식으로 대체합니다.'); return planEffect({ action: 'REST', intensity: 2 }, gameDay); } G.cash -= B.LESSON_COST; }
  u.ratings = B.applyDelta(u.ratings, res.delta);
  const isInj = injured(u);
  // 부상 판정
  let extra = 0;
  if (!['REST', 'REHAB'].includes(plan.action)) {
    const info = B.ACTION_INFO[plan.action];
    const p = B.injuryChance({ base: 0.0042 * info.risk * (plan.intensity === 3 ? 1.5 : plan.intensity === 1 ? 0.7 : 1), fatigue: u.fat, durability: u.ratings.durability, age: u.age, personality: u.personality });
    const hit = withRng((r) => !isInj && r.chance(p) ? B.rollInjury(r, u.pos, u.fat) : null);
    if (hit) giveInjury(hit, '훈련 중');
  }
  const nf = withRng((r) => B.nextConditionFatigue({ condition: u.cond, fatigue: u.fat, morale: u.morale, personality: u.personality }, plan, res.fatigueDelta, extra, r, injured(u)));
  u.cond = nf.condition; u.fat = nf.fatigue; u.morale = nf.morale;
  if (plan.action === 'REHAB' && injured(u)) u.inj.until -= 1;
  return { plan, res };
}
function giveInjury(hit, where) {
  const u = user(), today = dayN(G.date);
  u.inj = { part: hit.part, sev: hit.severity, text: hit.text, until: today + hit.days, from: G.date };
  u.ret = { until: today + hit.days + Math.min(14, hit.severity * 4), pen: 0.04 + hit.severity * 0.02 };
  news('INJURY', `${u.name}, ${hit.text}`, `${where} 발생. 예상 복귀까지 약 ${hit.days}일.`);
  clog(`${hit.text} (${B.PART_LABEL[hit.part]}) — 약 ${hit.days}일 결장.`);
}
function playUserGameInjury() {
  const u = user();
  const p = B.injuryChance({ base: 0.006, fatigue: u.fat, durability: u.ratings.durability, age: u.age, personality: u.personality });
  const hit = withRng((r) => !injured(u) && r.chance(p) ? B.rollInjury(r, u.pos, u.fat, isPit(u) ? 1 : 0) : null);
  if (hit) giveInjury(hit, '경기 중');
}
const EVENTS = [
  { kind: 'COACH', title: '감독 면담', body: (u) => `감독이 ${u.name}을(를) 불러 이야기합니다. "요즘 훈련 태도는 좋다. 앞으로 어떻게 하고 싶나?"`, choices: [
    { id: 'humble', label: '더 열심히 하겠습니다', hint: '신뢰 +4', fx: (u) => { u.trust = Math.min(100, u.trust + 4); return '감독이 고개를 끄덕였다.'; } },
    { id: 'ask', label: '선발 기회를 더 주십시오', hint: '신뢰 ±, 사기 +', fx: (u, r) => { if (r.chance(0.5 + (u.trust - 50) / 120)) { u.trust += 5; u.morale = Math.min(100, u.morale + 4); return '"좋다, 기회를 주마."'; } u.trust -= 3; return '"실력으로 보여줘라."'; } },
    { id: 'advice', label: '약점에 대한 조언을 구한다', hint: '약점 능력치 소폭 성장', fx: (u) => { const keys = isPit(u) ? ['command', 'breaking', 'composure'] : ['eye', 'contact', 'defense']; const k = keys.reduce((a, b) => u.ratings[a] < u.ratings[b] ? a : b); u.ratings = B.applyDelta(u.ratings, { [k]: 0.7 }); return `${RK[k]} 보완 조언을 받았다. (${RK[k]} +0.7)`; } },
  ] },
  { kind: 'SCOUT', title: '스카우트 관심', body: (u) => `프로 구단 스카우트가 ${u.name}의 경기를 지켜보고 갔다는 소문이 돕니다.`, choices: [
    { id: 'show', label: '다음 경기부터 더 적극적으로 어필한다', hint: '인지도 +, 피로 +', fx: (u) => { u.fame += 1.5; u.fat = Math.min(100, u.fat + 6); return '스카우트 눈에 띄려 한껏 힘을 줬다.'; } },
    { id: 'calm', label: '평소처럼 한다', hint: '변화 없음', fx: (u) => { u.fame += 0.4; return '평정심을 유지하기로 했다.'; } },
  ] },
  { kind: 'MEDIA', title: '지역 언론 인터뷰', body: (u) => `지역 신문이 ${u.name}의 인터뷰를 요청했습니다.`, choices: [
    { id: 'bold', label: '자신감 있게 포부를 밝힌다', hint: '인지도 크게 +, 사기 ±', fx: (u, r) => { u.fame += 2; u.morale = B.clamp(u.morale + r.range(-4, 5), 0, 100); return '"프로에서 꼭 성공하겠습니다."'; } },
    { id: 'humble', label: '겸손하게 답한다', hint: '인지도 소폭 +, 신뢰 +', fx: (u) => { u.fame += 0.7; u.trust = Math.min(100, u.trust + 2); return '겸손한 태도가 좋은 인상을 남겼다.'; } },
    { id: 'no', label: '정중히 사양한다', hint: '변화 없음', fx: () => '인터뷰를 사양했다.' },
  ] },
  { kind: 'FAN', title: '팬 응원', body: (u) => `후배들이 ${u.name}에게 응원 플래카드를 걸었습니다.`, choices: [
    { id: 'thanks', label: '감사 인사를 전한다', hint: '사기 +', fx: (u) => { u.morale = Math.min(100, u.morale + 5); return '힘이 났다.'; } },
  ] },
];
function maybeEvent() {
  if (G.events.length >= 2) return;
  const u = user(), today = dayN(G.date);
  if (dayN(G.date) % 9 !== 0) return;
  const ok = withRng((r) => r.chance(0.6));
  if (!ok) return;
  const ev = withRng((r) => r.pick(EVENTS));
  G.events.push({ id: 'e' + today, kind: ev.kind, d: G.date, until: today + 8 });
}
function resolveEvent(id, cid) {
  const e = G.events.find((x) => x.id === id); if (!e) return;
  const spec = EVENTS.find((x) => x.kind === e.kind), ch = spec.choices.find((c) => c.id === cid);
  const msg = withRng((r) => ch.fx(user(), r));
  G.events = G.events.filter((x) => x.id !== id);
  news('EVENT', `${spec.title}: ${ch.label}`, msg); clog(`${spec.title} — ${ch.label}`);
  toast(msg); save(); render();
}

// 하루 마무리(경기 이후): AI 회복, 이벤트, 날짜 트리거
function closeDay() {
  const today = dayN(G.date);
  for (const p of Object.values(G.players)) if (!p.isUser) { p.fat = Math.max(0, p.fat - 10.5); p.cond = Math.round(0.5 * p.cond + 0.5 * (88 - p.fat * 0.55)); }
  G.events = G.events.filter((e) => e.until >= today);
  const u = user();
  if (u.inj && u.inj.until <= today) { news('INJURY', `${u.name}, 부상 회복`, `${u.inj.text}에서 회복했습니다. 한동안 경기 감각 저하가 있습니다.`); clog(`${u.inj.text}에서 회복해 복귀했다.`); u.inj = null; }
  maybeEvent();
  G.date = addDay(G.date);
  if (G.date === '2027-09-15') runDraft();
  save();
}

function advanceOneDay(plan) {
  const u = user();
  const todays = G.fixtures.map((f, i) => [f, i]).filter(([f]) => f.date === G.date && !f.played);
  const userFx = todays.find(([f]) => f.home === u.teamId || f.away === u.teamId);
  planEffect(plan, !!userFx);
  for (const [f, i] of todays) {
    if (userFx && i === userFx[1]) continue;
    simFixture(i);
  }
  if (userFx) {
    const [f, i] = userFx;
    const built = setupFor(f, u.id, true);
    const plays = userInGame(built) && !injured(u);
    if (!plays) { const st = B.simulateGame({ ...built.setup, userId: undefined }); applyResult(i, st); if (injured(u)) news('GAME', `${u.name} 부상으로 결장`, ''); }
    else if (G.auto) { const st = B.simulateGame({ ...built.setup, userId: u.id }); applyResult(i, st); playUserGameInjury(); }
    else { const st = B.newGame(built.setup); B.run(st, undefined, true); G.live = { idx: i, st }; save(); return 'MATCH'; }
  }
  closeDay();
  return 'OK';
}
function advance(plan, days) {
  if (G.phase !== 'SEASON') return toast('시즌이 종료되었습니다.');
  if (G.live) { tab = 'match'; return render(); }
  let n = 0, res = 'OK';
  const startEvents = G.events.length;
  while (n < days) {
    res = advanceOneDay(plan); n++;
    if (res === 'MATCH' || G.phase !== 'SEASON') break;
    if (G.events.length > startEvents && days > 1) { toast('새로운 사건이 발생했습니다.'); break; }
  }
  if (res === 'MATCH') { tab = 'match'; toast('오늘은 경기가 있습니다. 직접 지휘하세요.'); }
  render();
}

// 라이브 경기
function matchStep(dec) {
  const L = G.live; if (!L) return;
  const r = B.run(L.st, dec, true);
  if (r === 'END' || L.st.finished) finishLive(); else save();
  render();
}
function finishLive() {
  const L = G.live; if (!L) return;
  applyResult(L.idx, L.st);
  const box = B.boxOf(L.st); G.lastBox = { idx: L.idx };
  G.live = null;
  playUserGameInjury();
  closeDay();
}
function simLive() { matchStep({ auto: 'GAME' }); }

// ───────────── 드래프트 ─────────────
function perfBonus(u) {
  const s = stat(u.id);
  if (isPit(u)) { const ip = s.pit.outs / 3; if (ip < 8) return 0; const e = B.era(s.pit); return B.clamp((4.0 - e) * 1.6, -4, 5); }
  if (s.bat.ab < 25) return 0;
  return B.clamp((B.ops(s.bat) - 0.72) * 14, -4, 6);
}
function runDraft() {
  const u = user();
  const score = (p) => p.isUser ? ovr(p) + perfBonus(p) + (p.fame - 1) * 0.8 + 0.5 * (p.ratings.potential - 60) / 10 : ovr(p) + (p.ratings.potential - 60) / 20 + (stat(p.id).bat.ab >= 25 || stat(p.id).pit.outs >= 24 ? 0.5 : 0);
  const pool = Object.values(G.players).filter((p) => p.year === 3 && p.age >= 18);
  withRng((r) => { pool.forEach((p) => { p._s = score(p) + r.normal(0, 2.6); }); });
  pool.sort((a, b) => b._s - a._s);
  const proOrder = withRng((r) => r.shuffle(B.PRO_TEAMS.map((t) => t.name)));
  const picks = [];
  const N = 60;
  pool.slice(0, N).forEach((p, i) => { const rd = Math.floor(i / 10) + 1, pk = (i % 10) + 1; picks.push({ round: rd, pick: pk, team: proOrder[(rd % 2 ? pk - 1 : 10 - pk) % 10], id: p.id, name: p.name, pos: p.pos, ovr: r1(ovr(p)), school: G.teams[p.teamId].short, bonus: B.rookieBonus(rd, pk) }); });
  const mine = picks.find((x) => x.id === u.id);
  const rank = pool.findIndex((p) => p.id === u.id) + 1;
  G.draft = { picks, mine: mine || null, rank, pool: pool.length, signed: false, score: r1(score(u)), perf: r1(perfBonus(u)) };
  G.phase = 'DRAFT';
  const s = stat(u.id);
  if (mine) { news('DRAFT', `[드래프트] ${mine.round}라운드 ${mine.pick}순위 ${mine.team}, ${u.name} 지명`, `${G.teams[u.teamId].name} ${POS_KO[u.pos]} ${u.name}. 계약금 ${B.fmtWon(mine.bonus)} 제시.`); clog(`${mine.round}라운드 ${mine.pick}순위로 ${mine.team}의 지명을 받았다.`); }
  else { news('DRAFT', `[드래프트] ${u.name}, 지명받지 못했다`, `종합평가 ${r1(score(u))}(고교 3학년 중 ${rank}위). 대학 진학 후 재도전이 가능합니다.`); clog('드래프트에서 지명받지 못했다.'); }
  tab = 'contract';
}

// ───────────── 화면 공통 ─────────────
const TABS = [['home', '홈'], ['player', '내 선수'], ['match', '경기'], ['training', '훈련'], ['records', '기록'], ['league', '리그'], ['contract', '계약'], ['news', '뉴스'], ['career', '커리어']];
function shell(body) {
  const u = user(), t = myTeam(), inj = injured(u);
  return `<header class="top"><div class="in"><span class="logo">⚾ BASEBALL LIFE</span><span class="mut sm">고교 마지막 시즌 체험판</span>
  <div class="chips"><span class="chip">${dateKo(G.date)}</span><span class="chip">${esc(t.short)} · ${POS_KO[u.pos]}</span><span class="chip">OVR ${r1(ovr(u))} (${grade(ovr(u))})</span>${inj ? `<span class="chip d">부상: ${esc(u.inj.text)}</span>` : ''}${G.live ? '<span class="chip d">경기 진행 중</span>' : ''}</div></div>
  <nav class="menu">${TABS.map(([k, n]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}</nav></header><main>${body}</main>`;
}
const bar = (v, cls = '') => `<div class="bar ${cls}"><i style="width:${B.clamp(v, 0, 100)}%"></i></div>`;
function ratingRows(keys) { const u = user(); return keys.map((k) => { const v = u.ratings[k], cap = u.ratings.caps[k]; return `<div class="rt"><span>${RK[k]}</span>${bar(v)}<b>${Math.round(v)}</b></div>`; }).join(''); }
function standings() {
  return Object.values(G.teams).map((t) => ({ ...t, g: t.w + t.l + t.d, pct: t.w + t.l ? t.w / (t.w + t.l) : 0 })).sort((a, b) => b.pct - a.pct || (b.rs - b.ra) - (a.rs - a.ra));
}
function userLine() {
  const u = user(), s = stat(u.id);
  if (isPit(u)) { const p = s.pit; return `${p.g}경기 ${p.w}승 ${p.l}패 ${p.sv}세 · ${B.innings(p.outs)}이닝 · ERA ${p.outs ? B.era(p).toFixed(2) : '-'} · ${p.so}K`; }
  const b = s.bat; return `${b.g}경기 · 타율 ${f3(B.avg(b))} · ${b.hr}홈런 ${b.rbi}타점 · OPS ${f3(B.ops(b))} · ${b.sb}도루`;
}
function nextGame() { return G.fixtures.filter((f) => !f.played && (f.home === user().teamId || f.away === user().teamId))[0]; }
const fxText = (f) => { const me = user().teamId, home = f.home === me, o = G.teams[home ? f.away : f.home]; return `${dateKo(f.date)} vs ${esc(o.short)} (${home ? '홈' : '원정'})`; };

// ───────────── 화면: 홈 ─────────────
function vHome() {
  const u = user(), t = myTeam(), ng = nextGame(), st = standings(), rank = st.findIndex((x) => x.id === t.id) + 1;
  const recent = G.games.slice(0, 5);
  const alerts = [];
  if (injured(u)) alerts.push(`<span class="badge bad">부상</span> ${esc(u.inj.text)} — ${isoOf(u.inj.until)} 복귀 예정`);
  if (u.fat > 70) alerts.push('<span class="badge warn">피로</span> 피로가 높습니다. 휴식을 권장합니다.');
  if (u.cond < 50) alerts.push('<span class="badge warn">컨디션</span> 컨디션이 좋지 않습니다.');
  if (G.live) alerts.push('<span class="badge bad">경기</span> 진행 중인 경기가 있습니다. [경기] 메뉴로 이동하세요.');
  const evs = G.events.map((e) => { const sp = EVENTS.find((x) => x.kind === e.kind); return `<div class="card ev"><h3>${sp.title}</h3><p>${esc(sp.body(u))}</p><div class="row">${sp.choices.map((c) => `<button class="btn o s" data-ev="${e.id}|${c.id}" title="${esc(c.hint)}">${esc(c.label)}</button>`).join('')}</div></div>`; }).join('');
  const last = recent.length ? recent.map((g) => { const my = g.home === u.teamId ? 1 : 0, w = g.score[my] > g.score[1 - my], d = g.score[0] === g.score[1]; return `<tr><td class="l">${g.d.slice(5)}</td><td class="l">${esc(G.teams[my ? g.away : g.home].short)}</td><td><span class="badge ${d ? '' : w ? 'ok' : 'bad'}">${d ? '무' : w ? '승' : '패'}</span></td><td>${g.score[my]}:${g.score[1 - my]}</td></tr>`; }).join('') : '<tr><td class="l mut" colspan="4">아직 치른 경기가 없습니다.</td></tr>';
  return `<div class="grid g2">
  <div class="card"><div class="row"><div><div class="big">${esc(u.name)}</div><div class="mut">${esc(t.name)} 3학년 · ${POS_KO[u.pos]} · ${u.age}세 · ${u.height}cm/${u.weight}kg · ${u.bats === 'S' ? '양' : u.bats === 'L' ? '좌' : '우'}타 ${u.throws === 'L' ? '좌' : '우'}투</div></div></div>
    <div class="grid g3" style="margin-top:10px"><div><div class="sm mut">컨디션 ${Math.round(u.cond)}</div>${bar(u.cond)}</div><div><div class="sm mut">피로 ${Math.round(u.fat)}</div>${bar(u.fat, u.fat > 70 ? 'd' : u.fat > 45 ? 'w' : '')}</div><div><div class="sm mut">사기 ${Math.round(u.morale)}</div>${bar(u.morale)}</div></div>
    <p class="sm" style="margin:10px 0 0"><b>시즌 성적</b> ${userLine()}</p></div>
  <div class="card"><h3>오늘의 일정 · ${dateKo(G.date)}</h3>${G.phase !== 'SEASON' ? '<p>시즌이 끝났습니다. [계약] 메뉴에서 드래프트 결과를 확인하세요.</p>' : (ng ? `<p>다음 경기: <b>${fxText(ng)}</b>${ng.date === G.date ? ' <span class="badge warn">오늘 경기</span>' : ''}</p>` : '<p>리그 일정이 모두 끝났습니다. 가을 드래프트(9/15)까지 훈련하며 기다립니다.</p>')}
    <p class="sm mut">리그 순위 ${rank}위 (${t.w}승 ${t.l}패 ${t.d}무)</p>
    ${G.phase === 'SEASON' ? `<div class="row"><button class="btn" data-quick="1">오늘 진행 (타격·보통)</button><button class="btn o" data-quick="7">7일 진행</button><button class="btn o" data-go="training">훈련 계획</button></div>` : ''}</div>
  </div>${alerts.length ? `<div class="card" style="margin-top:12px"><h3>알림</h3>${alerts.map((a) => `<div class="sm" style="padding:3px 0">${a}</div>`).join('')}</div>` : ''}
  <div class="grid g2" style="margin-top:12px"><div class="card"><h3>최근 경기</h3><div class="tw"><table><tr><th>날짜</th><th class="l">상대</th><th>결과</th><th>점수</th></tr>${last}</table></div></div>
  <div class="card"><h3>최근 뉴스</h3><div class="news"><ul>${G.news.slice(0, 5).map((n) => `<li><b>${esc(n.head)}</b><div class="sm mut">${n.d} · ${esc(n.body)}</div></li>`).join('')}</ul></div></div></div>
  ${evs ? `<div class="grid g2" style="margin-top:12px">${evs}</div>` : ''}`;
}

// ───────────── 화면: 내 선수 ─────────────
function vPlayer() {
  const u = user(), pit = isPit(u);
  const keys1 = pit ? B.PIT_KEYS : B.BAT_KEYS, keys2 = pit ? B.BAT_KEYS.slice(0, 3) : B.PIT_KEYS.slice(0, 3);
  const p = B.PERSONALITY_LABEL[u.personality];
  return `<div class="grid g2"><div class="card"><h3>${pit ? '투수 능력치' : '타자 능력치'}</h3>${ratingRows(keys1)}${pit ? `<div class="sm mut">직구 최고 구속 약 ${B.velocityKmh(u.ratings.velocity)}km/h</div>` : ''}</div>
  <div class="card"><h3>공통·기타</h3>${ratingRows(['mental', 'durability'])}<div class="rt"><span>잠재력</span>${bar(u.ratings.potential)}<b>${Math.round(u.ratings.potential)}</b></div><div class="rt"><span>성장 속도</span>${bar(u.ratings.growth)}<b>${Math.round(u.ratings.growth)}</b></div>
  <p class="sm mut">성격: ${p} · 성장 유형: ${B.GROWTH_LABEL[u.growth]} · 감독 신뢰도 ${Math.round(u.trust)} · 인지도 ${r1(u.fame)}</p></div>
  <div class="card"><h3>종합 평가</h3><div class="big">${r1(ovr(u))} <span class="badge">${grade(ovr(u))}</span></div><p class="sm mut">포지션별 가중치로 계산되는 종합 능력입니다. 드래프트 평가의 기준이 됩니다.</p></div>
  <div class="card"><h3>부상·몸 상태</h3>${injured(u) ? `<p><span class="badge bad">${B.PART_LABEL[u.inj.part]}</span> ${esc(u.inj.text)}<br><span class="sm mut">${u.inj.from} 발생 · ${isoOf(u.inj.until)} 복귀 예정 · 복귀 후 한동안 능력치가 일부 저하됩니다.</span></p>` : '<p><span class="badge ok">정상</span> 현재 부상이 없습니다.</p>'}
  ${returning(u) ? `<p class="sm mut">부상 복귀 직후라 경기 감각이 ${Math.round(returning(u) * 100)}% 저하된 상태입니다.</p>` : ''}</div></div>`;
}

// ───────────── 화면: 훈련 ─────────────
function vTraining() {
  const u = user(), inj = injured(u);
  const blocked = inj ? B.blockedActions(u.inj.part, u.inj.sev) : [];
  const plan = G.planUI ?? (G.planUI = { action: isPit(u) ? 'PITCHING' : 'BATTING', intensity: 2, nutrition: 'BALANCED', target: isPit(u) ? 'command' : 'contact', days: 1 });
  const P = G.planUI;
  if (blocked.includes(P.action)) P.action = 'REST';
  const info = B.ACTION_INFO[P.action];
  const gm = Object.entries(info.weights).filter(([, w]) => w > 0).map(([k]) => RK[k]).join('·');
  const targets = [...B.BAT_KEYS, ...B.PIT_KEYS];
  return `<div class="grid g2"><div class="card"><h3>오늘의 훈련</h3>
  <div class="grid" style="grid-template-columns:repeat(2,1fr);gap:8px">${Object.entries(B.ACTION_INFO).map(([k, a]) => `<button class="act ${P.action === k ? 'on' : ''}" data-act="${k}" ${blocked.includes(k) ? 'disabled title="부상으로 불가"' : ''}><b>${a.label}</b><div class="sm mut">${a.desc}</div></button>`).join('')}</div>
  <div style="margin-top:12px" class="grid g3">
    <label class="f"><span>강도</span><select data-p="intensity">${[1, 2, 3].map((i) => `<option value="${i}" ${P.intensity === i ? 'selected' : ''}>${['', '가볍게', '보통', '강하게'][i]}</option>`).join('')}</select></label>
    <label class="f"><span>영양</span><select data-p="nutrition">${[['BALANCED', '균형'], ['PROTEIN', '단백질 강화(근력↑)'], ['LIGHT', '가볍게(회복↑)']].map(([k, n]) => `<option value="${k}" ${P.nutrition === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="f"><span>진행 일수</span><select data-p="days">${[1, 3, 7, 14].map((i) => `<option value="${i}" ${P.days === i ? 'selected' : ''}>${i}일</option>`).join('')}</select></label>
  </div>
  ${P.action === 'LESSON' ? `<label class="f"><span>레슨 대상 (잔액 ${G.cash ?? 170}만원, 1회 30만원)</span><select data-p="target">${targets.map((k) => `<option value="${k}" ${P.target === k ? 'selected' : ''}>${RK[k]}</option>`).join('')}</select></label>` : ''}
  <p class="sm mut">성장 대상: ${P.action === 'LESSON' ? RK[P.target] : (gm || '없음')} · 피로 +${info.fatigue[P.intensity - 1]}/일 · 부상 위험 ${'●'.repeat(Math.max(1, Math.round(info.risk * 2)))}${P.action === 'REST' ? ' (위험 없음)' : ''}<br>경기가 있는 날은 훈련 효과가 60%로 줄어듭니다. 피로·컨디션이 나쁘면 성장이 둔해집니다.</p>
  <button class="btn" data-run="1" ${G.phase !== 'SEASON' ? 'disabled' : ''}>${P.days}일 진행</button></div>
  <div class="card"><h3>컨디션</h3><div class="rt"><span>컨디션</span>${bar(u.cond)}<b>${Math.round(u.cond)}</b></div><div class="rt"><span>피로</span>${bar(u.fat, u.fat > 70 ? 'd' : u.fat > 45 ? 'w' : '')}<b>${Math.round(u.fat)}</b></div><div class="rt"><span>사기</span>${bar(u.morale)}<b>${Math.round(u.morale)}</b></div>
  <p class="sm mut">피로가 높을수록 부상 확률이 오르고(내구성이 낮으면 더 위험), 경기력과 훈련 효율이 떨어집니다. 휴식은 피로를 가장 크게 줄입니다.</p>
  <h3 style="margin-top:12px">최근 변화</h3>${(G.recentGain ?? []).length ? G.recentGain.map((x) => `<div class="sm">${x}</div>`).join('') : '<div class="sm mut">훈련을 진행하면 이곳에 능력치 변화가 표시됩니다.</div>'}</div></div>`;
}

// ───────────── 화면: 경기 ─────────────
function lineTable(box) {
  const n = Math.max(box.line[0].length, box.line[1].length, 9);
  const row = (i) => { const l = box.line[i]; return `<tr><td class="l"><b>${esc(box.teams[i].short)}</b></td>${Array.from({ length: n }, (_, k) => `<td>${l[k] ?? (i === 1 && k >= l.length && k === n - 1 && box.score[1] > box.score[0] && l.length < n ? 'X' : '')}</td>`).join('')}<td><b>${box.score[i]}</b></td></tr>`; };
  return `<div class="tw"><table class="score-t"><tr><th></th>${Array.from({ length: n }, (_, k) => `<th>${k + 1}</th>`).join('')}<th>R</th></tr>${row(0)}${row(1)}</table></div>`;
}
function vMatch() {
  const L = G.live;
  if (!L) {
    const lb = G.games[0];
    const ng = nextGame();
    return `<div class="card"><h3>경기</h3><p>${G.phase !== 'SEASON' ? '시즌이 종료되었습니다.' : ng ? `다음 경기: <b>${fxText(ng)}</b>. [훈련]에서 날짜를 진행하면 경기일에 직접 지휘할 수 있습니다.` : '예정된 경기가 없습니다.'}</p>
    <label class="f"><span>경기 진행 방식</span><select data-auto="1"><option value="0" ${!G.auto ? 'selected' : ''}>내가 직접 지휘 (내 타석·내 투구마다 선택)</option><option value="1" ${G.auto ? 'selected' : ''}>자동 진행 (결과만 확인)</option></select></label></div>
    ${lb ? `<div class="card" style="margin-top:12px"><h3>직전 경기 · ${lb.d}</h3>${lineTable(lb.box)}${boxTables(lb.box)}</div>` : ''}`;
  }
  const s = L.st, role = B.userRole(s), u = user();
  const bT = s.teams[s.half], me = s.players[G.userId];
  const bat = B.currentBatterId(s), pit = B.currentPitcherId(s);
  const box = B.boxOf(s);
  const logHtml = s.log.slice(-60).map(([k, t]) => `<div class="${k}">${esc(t)}</div>`).join('');
  const dec = role === 'BAT' ? `<h3>내 타석 — 접근 방식</h3><div class="row">${[['normal', '보통'], ['contact', '정확히 맞히기'], ['power', '장타 노리기'], ['patient', '끈질기게(볼 고르기)'], ['bunt', '번트']].map(([k, n]) => `<button class="btn" data-dec="bat:${k}">${n}</button>`).join('')}</div>`
    : role === 'PITCH' ? `<h3>내 투구 — 접근 방식</h3><div class="row">${[['normal', '보통'], ['attack', '정면승부'], ['corner', '코너워크'], ['waste', '유인구'], ['power', '전력투구']].map(([k, n]) => `<button class="btn" data-dec="pit:${k}">${n}</button>`).join('')}</div>`
    : '<p class="mut">내 차례가 아닙니다. 아래 버튼으로 진행하세요.</p>';
  return `<div class="card"><div class="row"><b>${esc(s.teams[0].short)} ${s.score[0]} : ${s.score[1]} ${esc(s.teams[1].short)}</b><span class="badge">${B.situationHeader(s)}</span><span class="sm mut">B${s.balls} S${s.strikes} O${s.outs}</span></div>
  ${lineTable(box)}
  <div class="grid g2" style="margin-top:10px"><div><div class="log" id="log">${logHtml}</div></div>
  <div><div class="dia"><i style="left:44px;top:0" class="${s.bases[1] ? 'on' : ''}"></i><i style="left:84px;top:44px" class="${s.bases[0] ? 'on' : ''}"></i><i style="left:4px;top:44px" class="${s.bases[2] ? 'on' : ''}"></i><i style="left:44px;top:88px;background:#9ca3af"></i></div>
  <div class="dots" style="margin:10px 0"><span class="sm">볼</span>${[0, 1, 2, 3].map((i) => `<span class="dot b ${s.balls > i ? 'on' : ''}"></span>`).join('')}<span class="sm">스트라이크</span>${[0, 1, 2].map((i) => `<span class="dot s ${s.strikes > i ? 'on' : ''}"></span>`).join('')}<span class="sm">아웃</span>${[0, 1, 2].map((i) => `<span class="dot o ${s.outs > i ? 'on' : ''}"></span>`).join('')}</div>
  <div class="sm">타자 <b>${esc(s.players[bat].name)}</b> / 투수 <b>${esc(s.players[pit].name)}</b> (${s.pcount[pit] ?? 0}구)</div>
  <div style="margin-top:10px">${dec}</div>
  <div class="row" style="margin-top:10px"><button class="btn o s" data-dec="auto:PA">이번 타석 자동</button><button class="btn o s" data-dec="auto:GAME">경기 끝까지 자동</button></div></div></div></div>
  ${s.finished ? '' : ''}`;
}
function boxTables(box) {
  const side = (i) => {
    const ids = Object.keys(box.bat).filter((id) => box.side[id] === i && box.bat[id].pa > 0);
    const pids = Object.keys(box.pit).filter((id) => box.side[id] === i && box.pit[id].outs + box.pit[id].bf > 0);
    return `<div class="card"><h3>${esc(box.teams[i].name)}</h3><div class="tw"><table><tr><th class="l">타자</th><th>타수</th><th>안타</th><th>타점</th><th>득점</th><th>볼넷</th><th>삼진</th></tr>${ids.map((id) => { const b = box.bat[id]; return `<tr class="${id === G.userId ? 'me' : ''}"><td class="l">${esc(box.names[id])} <span class="mut sm">${box.pos[id]}</span></td><td>${b.ab}</td><td>${b.h}</td><td>${b.rbi}</td><td>${b.r}</td><td>${b.bb}</td><td>${b.so}</td></tr>`; }).join('')}</table></div>
    <div class="tw" style="margin-top:8px"><table><tr><th class="l">투수</th><th>이닝</th><th>피안타</th><th>실점</th><th>볼넷</th><th>삼진</th><th>투구</th></tr>${pids.map((id) => { const p = box.pit[id]; const dd = box.decisions; const tag = dd.w === id ? ' (승)' : dd.l === id ? ' (패)' : dd.sv === id ? ' (세)' : ''; return `<tr class="${id === G.userId ? 'me' : ''}"><td class="l">${esc(box.names[id])}${tag}</td><td>${B.innings(p.outs)}</td><td>${p.h}</td><td>${p.r}</td><td>${p.bb}</td><td>${p.so}</td><td>${p.np}</td></tr>`; }).join('')}</table></div></div>`;
  };
  return `<div class="grid g2" style="margin-top:10px">${side(0)}${side(1)}</div>`;
}

// ───────────── 화면: 기록 ─────────────
function vRecords() {
  const u = user(), s = stat(u.id), t = sub.rec ?? 'season';
  const tabs = `<div class="tabs">${[['season', '내 시즌 기록'], ['games', '경기별 기록'], ['leaders', '리그 리더']].map(([k, n]) => `<button data-sub="rec:${k}" class="${t === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  if (t === 'games') {
    return tabs + `<div class="card tw"><table><tr><th class="l">날짜</th><th class="l">상대</th><th>결과</th>${isPit(u) ? '<th>이닝</th><th>자책</th><th>삼진</th>' : '<th>타수</th><th>안타</th><th>타점</th>'}</tr>${G.games.map((g) => { const my = g.home === u.teamId ? 1 : 0; const b = g.box.bat[u.id], p = g.box.pit[u.id]; const w = g.score[my] > g.score[1 - my]; return `<tr><td class="l">${g.d}</td><td class="l">${esc(G.teams[my ? g.away : g.home].short)}</td><td>${w ? '승' : g.score[my] === g.score[1 - my] ? '무' : '패'} ${g.score[my]}:${g.score[1 - my]}</td>${isPit(u) ? `<td>${p ? B.innings(p.outs) : '-'}</td><td>${p ? p.er : '-'}</td><td>${p ? p.so : '-'}</td>` : `<td>${b ? b.ab : '-'}</td><td>${b ? b.h : '-'}</td><td>${b ? b.rbi : '-'}</td>`}</tr>`; }).join('') || '<tr><td class="l mut" colspan="6">기록이 없습니다.</td></tr>'}</table></div>`;
  }
  if (t === 'leaders') {
    const all = Object.entries(G.stats).map(([id, v]) => ({ id, ...v, p: G.players[id] })).filter((x) => x.p);
    const hit = all.filter((x) => x.bat.ab >= 20), pit = all.filter((x) => x.pit.outs >= 24);
    const tb = (title, arr, fmt) => `<div class="card"><h3>${title}</h3><table>${arr.slice(0, 8).map((x, i) => `<tr class="${x.id === G.userId ? 'me' : ''}"><td class="l">${i + 1}. ${esc(x.p.name)} <span class="mut sm">${esc(G.teams[x.p.teamId].short)}</span></td><td>${fmt(x)}</td></tr>`).join('') || '<tr><td class="l mut">표본 부족</td></tr>'}</table></div>`;
    return tabs + `<div class="grid g2">${tb('타율 (20타수 이상)', [...hit].sort((a, b) => B.avg(b.bat) - B.avg(a.bat)), (x) => f3(B.avg(x.bat)))}${tb('홈런', all.filter((x) => x.bat.hr).sort((a, b) => b.bat.hr - a.bat.hr), (x) => x.bat.hr)}${tb('타점', all.filter((x) => x.bat.rbi).sort((a, b) => b.bat.rbi - a.bat.rbi), (x) => x.bat.rbi)}${tb('평균자책 (8이닝 이상)', [...pit].sort((a, b) => B.era(a.pit) - B.era(b.pit)), (x) => B.era(x.pit).toFixed(2))}${tb('탈삼진', all.filter((x) => x.pit.so).sort((a, b) => b.pit.so - a.pit.so), (x) => x.pit.so)}${tb('도루', all.filter((x) => x.bat.sb).sort((a, b) => b.bat.sb - a.bat.sb), (x) => x.bat.sb)}</div>`;
  }
  const b = s.bat, p = s.pit;
  return tabs + `<div class="grid g2"><div class="card"><h3>타격</h3><div class="tw"><table><tr><th>경기</th><th>타수</th><th>안타</th><th>2루타</th><th>3루타</th><th>홈런</th><th>타점</th><th>볼넷</th><th>삼진</th><th>도루</th></tr><tr><td>${b.g}</td><td>${b.ab}</td><td>${b.h}</td><td>${b.d2}</td><td>${b.d3}</td><td>${b.hr}</td><td>${b.rbi}</td><td>${b.bb}</td><td>${b.so}</td><td>${b.sb}</td></tr></table></div><p>타율 <b>${f3(B.avg(b))}</b> · 출루율 <b>${f3(B.obp(b))}</b> · 장타율 <b>${f3(B.slg(b))}</b> · OPS <b>${f3(B.ops(b))}</b></p></div>
  <div class="card"><h3>투구</h3><div class="tw"><table><tr><th>경기</th><th>승</th><th>패</th><th>세</th><th>이닝</th><th>피안타</th><th>자책</th><th>볼넷</th><th>삼진</th></tr><tr><td>${p.g}</td><td>${p.w}</td><td>${p.l}</td><td>${p.sv}</td><td>${B.innings(p.outs)}</td><td>${p.h}</td><td>${p.er}</td><td>${p.bb}</td><td>${p.so}</td></tr></table></div><p>평균자책 <b>${p.outs ? B.era(p).toFixed(2) : '-'}</b> · WHIP <b>${p.outs ? B.whip(p).toFixed(2) : '-'}</b></p></div></div>
  <p class="sm mut">체험판은 2027 고교 시즌만 다룹니다. 통산 기록과 역대 순위는 풀 버전(서버 저장)에서 제공됩니다.</p>`;
}

// ───────────── 화면: 리그 ─────────────
function vLeague() {
  const t = sub.lg ?? 'standings', me = user().teamId;
  const tabs = `<div class="tabs">${[['standings', '순위'], ['schedule', '일정·결과'], ['teams', '팀 전력'], ['draft', '드래프트']].map(([k, n]) => `<button data-sub="lg:${k}" class="${t === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
  if (t === 'schedule') {
    const mine = G.fixtures.filter((f) => f.home === me || f.away === me);
    return tabs + `<div class="card tw"><table><tr><th class="l">날짜</th><th class="l">경기</th><th>결과</th></tr>${mine.map((f) => `<tr><td class="l">${f.date.slice(5)}</td><td class="l">${esc(G.teams[f.away].short)} @ ${esc(G.teams[f.home].short)}</td><td>${f.played ? f.score.join(':') : '<span class="mut">예정</span>'}</td></tr>`).join('')}</table></div>`;
  }
  if (t === 'teams') {
    const rows = Object.values(G.teams).map((tm) => { const pl = Object.values(G.players).filter((p) => p.teamId === tm.id); const av = pl.reduce((a, p) => a + ovr(p), 0) / pl.length; const top = [...pl].sort((a, b) => ovr(b) - ovr(a))[0]; return { tm, av, top }; }).sort((a, b) => b.av - a.av);
    return tabs + `<div class="card tw"><table><tr><th class="l">학교</th><th>평균 OVR</th><th class="l">에이스·간판</th></tr>${rows.map((x) => `<tr class="${x.tm.id === me ? 'me' : ''}"><td class="l">${esc(x.tm.name)}</td><td>${r1(x.av)}</td><td class="l">${esc(x.top.name)} (${POS_KO[x.top.pos]} ${r1(ovr(x.top))})</td></tr>`).join('')}</table></div>`;
  }
  if (t === 'draft') {
    if (!G.draft) return tabs + `<div class="card"><p>드래프트는 9월 15일에 열립니다. (현재 ${dateKo(G.date)})</p><p class="sm mut">평가 기준: 종합 능력(OVR)·잠재력·시즌 성적·인지도에 스카우트 평가의 불확실성이 더해집니다.</p></div>`;
    return tabs + draftBoard();
  }
  return tabs + `<div class="card tw"><table><tr><th>순위</th><th class="l">학교</th><th>경기</th><th>승</th><th>패</th><th>무</th><th>승률</th><th>득실</th></tr>${standings().map((x, i) => `<tr class="${x.id === me ? 'me' : ''}"><td>${i + 1}</td><td class="l">${esc(x.name)}</td><td>${x.g}</td><td>${x.w}</td><td>${x.l}</td><td>${x.d}</td><td>${x.w + x.l ? f3(x.pct) : '-'}</td><td>${x.rs - x.ra > 0 ? '+' : ''}${x.rs - x.ra}</td></tr>`).join('')}</table></div>`;
}
function draftBoard() {
  const d = G.draft;
  return `<div class="card tw"><h3>2027 신인 드래프트 (지명 ${d.picks.length}명)</h3><table><tr><th>순번</th><th class="l">구단</th><th class="l">선수</th><th>OVR</th><th class="l">출신</th></tr>${d.picks.map((p) => `<tr class="${p.id === G.userId ? 'me' : ''}"><td>${p.round}R-${p.pick}</td><td class="l">${esc(p.team)}</td><td class="l">${esc(p.name)} <span class="mut sm">${POS_KO[p.pos]}</span></td><td>${p.ovr}</td><td class="l">${esc(p.school)}</td></tr>`).join('')}</table></div>`;
}

// ───────────── 화면: 계약 / 뉴스 / 커리어 ─────────────
function vContract() {
  const u = user(), d = G.draft;
  if (!d) {
    const est = r1(ovr(u) + perfBonus(u) + (u.fame - 1) * 0.8);
    return `<div class="card"><h3>계약 · 드래프트 준비</h3><p>아직 프로 계약은 없습니다. 9월 15일 드래프트에서 지명을 받으면 이곳에서 계약금과 입단 계약을 확인합니다.</p>
    <div class="grid g3"><div><div class="sm mut">현재 종합 평가(추정)</div><div class="big">${est}</div></div><div><div class="sm mut">시즌 성적 보정</div><div class="big">${perfBonus(u) >= 0 ? '+' : ''}${r1(perfBonus(u))}</div></div><div><div class="sm mut">인지도</div><div class="big">${r1(u.fame)}</div></div></div>
    <p class="sm mut">스카우트 관심을 높이려면 시즌 성적과 능력치, 그리고 언론·스카우트 이벤트에서의 선택이 중요합니다. 지난해 비슷한 평가의 고교 3학년은 대략 ${est >= 56 ? '1~2라운드' : est >= 52 ? '3~5라운드' : est >= 48 ? '6라운드 이후' : '미지명'} 수준이었습니다.</p></div>`;
  }
  if (d.mine) return `<div class="card"><h3>🎉 드래프트 지명</h3><p><b>${esc(d.mine.team)}</b>이(가) ${d.mine.round}라운드 ${d.mine.pick}순위로 ${esc(u.name)}을(를) 지명했습니다.</p>
  <div class="grid g3"><div><div class="sm mut">계약금</div><div class="big">${B.fmtWon(d.mine.bonus)}</div></div><div><div class="sm mut">신인 연봉</div><div class="big">${B.fmtWon(B.MIN_SALARY)}</div></div><div><div class="sm mut">평가 점수</div><div class="big">${d.score}</div></div></div>
  ${d.signed ? '<p><span class="badge ok">입단 계약 체결</span> 2028시즌 2군에서 시작합니다. (프로 시즌은 풀 버전에서 이어집니다.)</p>' : '<button class="btn" data-sign="1">입단 계약 체결</button>'}</div>${draftBoard()}`;
  return `<div class="card"><h3>미지명</h3><p>평가 점수 ${d.score} — 고교 3학년 ${d.pool}명 중 ${d.rank}위로, 지명 선(상위 60명)에 들지 못했습니다.</p><p class="sm mut">풀 버전에서는 대학 진학 후 재도전하거나 육성선수 입단 테스트를 볼 수 있습니다.</p></div>${draftBoard()}`;
}
function vNews() {
  const t = sub.nw ?? 'ALL', cats = [['ALL', '전체'], ['GAME', '경기'], ['PLAYER', '선수'], ['INJURY', '부상'], ['EVENT', '사건'], ['LEAGUE', '리그'], ['DRAFT', '드래프트']];
  return `<div class="tabs">${cats.map(([k, n]) => `<button data-sub="nw:${k}" class="${t === k ? 'on' : ''}">${n}</button>`).join('')}</div><div class="card news"><ul>${G.news.filter((n) => t === 'ALL' || n.cat === t).slice(0, 80).map((n) => `<li><b>${esc(n.head)}</b><div class="sm mut">${n.d} · ${esc(n.body)}</div></li>`).join('') || '<li class="mut">뉴스가 없습니다.</li>'}</ul></div>`;
}
function vCareer() {
  const u = user();
  return `<div class="grid g2"><div class="card"><h3>커리어 요약</h3><p>${esc(u.name)} · ${POS_KO[u.pos]} · ${esc(myTeam().name)} 3학년</p><p>${userLine()}</p><p class="sm mut">종합 ${r1(ovr(u))} (${grade(ovr(u))}) · 잠재력 ${Math.round(u.ratings.potential)}</p>
  <button class="btn r s" data-reset="1">새 선수로 다시 시작</button></div>
  <div class="card"><h3>커리어 타임라인</h3><div class="news"><ul>${G.career.map((c) => `<li><span class="mut sm">${c.d}</span> ${esc(c.text)}</li>`).join('')}</ul></div></div></div>`;
}

// ───────────── 선수 생성 화면 ─────────────
function creationView() {
  const f = (draftForm ??= { name: '', pos: 'SS', bats: 'R', throws: 'R', personality: 'DILIGENT', growth: 'NORMAL', focus: 0, height: 180, weight: 78, seed: (Math.random() * 1e9) | 0, alloc: {} });
  const used = Object.values(f.alloc).reduce((a, b) => a + b, 0), keys = B.isPitcherPos(f.pos) ? PIT_ALLOC : BAT_ALLOC;
  const pv = userRatings({ ...f, alloc: f.alloc });
  const ov = B.overall(B.ratingsOnly(pv.ratings), f.pos);
  const saved = load();
  return `<header class="top"><div class="in"><span class="logo">⚾ BASEBALL LIFE</span><span class="mut sm">고교 마지막 시즌 체험판</span></div></header><main>
  <div class="card" style="margin-bottom:12px"><h3>고교 3학년, 마지막 시즌</h3><p>선수를 만들고 3월 1일부터 하루씩 훈련하며 주말리그를 치르고, 9월 15일 프로 드래프트의 결과를 받아 보세요. 경기는 투구 단위 엔진으로 진행되며 내 타석·내 투구에서는 직접 선택합니다. 진행 상황은 이 브라우저에 저장됩니다.</p>${saved ? '<button class="btn o" data-continue="1">이어하기</button>' : ''}</div>
  <div class="grid g2"><div class="card"><h3>기본 정보</h3>
  <label class="f"><span>이름</span><input id="c-name" value="${esc(f.name)}" placeholder="2~10자" maxlength="10"></label>
  <div class="grid g3"><label class="f"><span>포지션</span><select data-c="pos">${POS_LIST.map((p) => `<option value="${p}" ${f.pos === p ? 'selected' : ''}>${POS_KO[p]}</option>`).join('')}</select></label>
  <label class="f"><span>타석</span><select data-c="bats">${[['R', '우타'], ['L', '좌타'], ['S', '양타']].map(([k, n]) => `<option value="${k}" ${f.bats === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <label class="f"><span>투구</span><select data-c="throws">${[['R', '우투'], ['L', '좌투']].map(([k, n]) => `<option value="${k}" ${f.throws === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <label class="f"><span>성격</span><select data-c="personality">${Object.entries(B.PERSONALITY_LABEL).map(([k, n]) => `<option value="${k}" ${f.personality === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <label class="f"><span>성장 유형</span><select data-c="growth">${Object.entries(B.GROWTH_LABEL).map(([k, n]) => `<option value="${k}" ${f.growth === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <label class="f"><span>재능 ↔ 안정</span><select data-c="focus">${[[-2, '재능 위주(잠재력↑ 현재↓)'], [-1, '약간 재능'], [0, '균형'], [1, '약간 완성형'], [2, '완성형(현재↑ 잠재력↓)']].map(([k, n]) => `<option value="${k}" ${f.focus === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <label class="f"><span>키(cm)</span><input type="number" data-c="height" value="${f.height}" min="165" max="200"></label><label class="f"><span>몸무게(kg)</span><input type="number" data-c="weight" value="${f.weight}" min="55" max="120"></label></div>
  <p class="sm mut">미리보기가 마음에 들지 않으면 <b>다시 굴리기</b>로 재능 시드를 바꿉니다.</p><div class="row"><button class="btn o" data-reroll="1">🎲 다시 굴리기</button></div></div>
  <div class="card"><h3>능력치 배분 (${used}/${ALLOC_TOTAL}, 항목당 최대 ${ALLOC_MAX})</h3>${keys.map((k) => `<div class="rt" style="grid-template-columns:70px 1fr 120px"><span>${RK[k]}</span>${bar(pv.ratings[k])}<span class="row"><button class="btn o s" data-al="${k}:-1">−</button><b>${Math.round(pv.ratings[k])}</b> <span class="mut sm">+${f.alloc[k] ?? 0}</span><button class="btn o s" data-al="${k}:1">＋</button></span></div>`).join('')}
  <div class="row" style="margin-top:8px"><div>종합 <span class="big">${r1(ov)}</span> <span class="badge">${grade(ov)}</span></div><span class="sm mut">고교 3학년 평균 약 39</span></div>
  <p class="sm mut">잠재력 ${Math.round(pv.ratings.potential)} · 성장 속도 ${Math.round(pv.ratings.growth)}</p>
  <button class="btn" data-start="1" style="margin-top:6px">시즌 시작</button></div></div></main>`;
}

// ───────────── 렌더링/이벤트 ─────────────
function render() {
  if (!G) { $app.innerHTML = creationView(); bindCreation(); return; }
  const views = { home: vHome, player: vPlayer, match: vMatch, training: vTraining, records: vRecords, league: vLeague, contract: vContract, news: vNews, career: vCareer };
  const keep = document.getElementById('log') ? 0 : null;
  $app.innerHTML = shell(views[tab]());
  const lg = document.getElementById('log'); if (lg) lg.scrollTop = lg.scrollHeight;
  bind();
}
function bind() {
  $app.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; render(); window.scrollTo(0, 0); }));
  $app.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => { tab = b.dataset.go; render(); }));
  $app.querySelectorAll('[data-sub]').forEach((b) => (b.onclick = () => { const [k, v] = b.dataset.sub.split(':'); sub[k] = v; render(); }));
  $app.querySelectorAll('[data-ev]').forEach((b) => (b.onclick = () => { const [id, c] = b.dataset.ev.split('|'); resolveEvent(id, c); }));
  $app.querySelectorAll('[data-quick]').forEach((b) => (b.onclick = () => runPlan({ action: isPit(user()) ? 'PITCHING' : 'BATTING', intensity: 2, nutrition: 'BALANCED' }, Number(b.dataset.quick))));
  $app.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => { G.planUI.action = b.dataset.act; render(); }));
  $app.querySelectorAll('[data-p]').forEach((s) => (s.onchange = () => { const k = s.dataset.p; G.planUI[k] = ['intensity', 'days'].includes(k) ? Number(s.value) : s.value; render(); }));
  $app.querySelectorAll('[data-run]').forEach((b) => (b.onclick = () => { const P = G.planUI; runPlan({ action: P.action, intensity: P.intensity, nutrition: P.nutrition, target: P.target }, P.days); }));
  $app.querySelectorAll('[data-auto]').forEach((s) => (s.onchange = () => { G.auto = s.value === '1'; save(); toast(G.auto ? '다음 경기부터 자동 진행' : '다음 경기부터 직접 지휘'); }));
  $app.querySelectorAll('[data-dec]').forEach((b) => (b.onclick = () => { const [k, v] = b.dataset.dec.split(':'); matchStep(k === 'bat' ? { bat: v } : k === 'pit' ? { pitch: v } : { auto: v }); }));
  $app.querySelectorAll('[data-sign]').forEach((b) => (b.onclick = () => { G.draft.signed = true; clog('프로 입단 계약을 체결했다.'); news('DRAFT', `${user().name}, ${G.draft.mine.team} 입단 계약`, `계약금 ${B.fmtWon(G.draft.mine.bonus)}.`); save(); render(); }));
  $app.querySelectorAll('[data-reset]').forEach((b) => (b.onclick = () => { try { localStorage.removeItem(KEY); } catch (e) {} G = null; draftForm = null; tab = 'home'; render(); }));
}
function runPlan(plan, days) {
  const before = { ...user().ratings };
  advance(plan, days);
  const after = user().ratings, ch = [];
  for (const k of B.TRAINABLE) { const d = after[k] - before[k]; if (Math.abs(d) >= 0.05) ch.push(`${RK[k]} ${d > 0 ? '+' : ''}${d.toFixed(2)}`); }
  if (ch.length) { G.recentGain = [`${days}일간: ${ch.join(', ')}`]; save(); if (tab === 'training') render(); }
}
function bindCreation() {
  const f = draftForm;
  const nm = document.getElementById('c-name'); if (nm) nm.oninput = () => (f.name = nm.value);
  $app.querySelectorAll('[data-c]').forEach((el) => (el.onchange = () => { const k = el.dataset.c; f[k] = ['focus', 'height', 'weight'].includes(k) ? Number(el.value) : el.value; if (k === 'pos') f.alloc = {}; render(); }));
  $app.querySelectorAll('[data-al]').forEach((b) => (b.onclick = () => { const [k, d] = b.dataset.al.split(':'); const used = Object.values(f.alloc).reduce((a, c) => a + c, 0); const cur = f.alloc[k] ?? 0; const n = cur + Number(d); if (n < 0 || n > ALLOC_MAX || (d > 0 && used >= ALLOC_TOTAL)) return; f.alloc[k] = n; render(); }));
  $app.querySelectorAll('[data-reroll]').forEach((b) => (b.onclick = () => { f.seed = (Math.random() * 1e9) | 0; render(); }));
  $app.querySelectorAll('[data-continue]').forEach((b) => (b.onclick = () => { G = load(); tab = G.live ? 'match' : 'home'; render(); }));
  $app.querySelectorAll('[data-start]').forEach((b) => (b.onclick = () => { const name = (document.getElementById('c-name').value || '').trim(); if (name.length < 2) return toast('이름을 2자 이상 입력하세요.'); f.name = name; newWorld(f); tab = 'home'; render(); }));
}

G = load();
if (G && G.v === 1) tab = G.live ? 'match' : 'home'; else G = null;
render();
