// 경기 시뮬레이션 엔진 (UI/DB 비의존). 투구 단위로 진행하며 상태는 JSON 직렬화 가능하다.
import { Rng, clamp } from './rng';
import { velocityKmh, overall, batValue } from './ratings';
import { BatLine, Hand, PitLine, Position, Ratings, emptyBat, emptyPit, isPitcherPos } from './types';

export interface EPlayer {
  id: string;
  name: string;
  pos: Position;
  bats: Hand;
  throws: 'R' | 'L';
  r: Ratings; // 컨디션/피로/부상 복귀가 이미 반영된 실효 능력치
  isUser?: boolean;
}
export interface LineupSlot { pid: string; pos: Position | 'P' }
export interface TeamSetup {
  id: string;
  name: string;
  short: string;
  lineup: LineupSlot[];
  bench: string[];
  bullpen: string[];
  roles: Record<string, 'SP' | 'RP' | 'CP'>;
}
export interface GameSetup {
  away: TeamSetup;
  home: TeamSetup;
  players: Record<string, EPlayer>;
  maxInnings?: number;
  allowTie?: boolean;
  userId?: string;
  log?: boolean;
  seed: number;
}

export type BatApproach = 'normal' | 'contact' | 'power' | 'patient' | 'bunt';
export type PitchApproach = 'normal' | 'attack' | 'corner' | 'waste' | 'power';
export interface Decision {
  bat?: BatApproach;
  pitch?: PitchApproach;
  auto?: 'PA' | 'GAME';
}

export type LogKind = 'hdr' | 'pitch' | 'res' | 'sub' | 'score' | 'inn' | 'info';
export type LogLine = [LogKind, string];

interface TeamRT {
  id: string; name: string; short: string;
  lineup: LineupSlot[]; bench: string[]; bullpen: string[];
  roles: Record<string, 'SP' | 'RP' | 'CP'>;
  idx: number; pitcher: string; removed: string[];
}
export interface Decisions { w: string | null; l: string | null; sv: string | null; hd: string[] }
export interface GameState {
  rng: number;
  players: Record<string, EPlayer>;
  teams: [TeamRT, TeamRT];
  inning: number; half: 0 | 1;
  outs: number; balls: number; strikes: number;
  bases: (string | null)[]; charged: (string | null)[]; unearned: boolean[];
  score: [number, number];
  line: [number[], number[]];
  bat: Record<string, BatLine>; pit: Record<string, PitLine>;
  used: string[];
  pcount: Record<string, number>;
  entered: Record<string, { inning: number; lead: number; outs: number; role: string }>;
  leftLead: Record<string, boolean>;
  candW: [string | null, string | null]; candL: [string | null, string | null];
  starter: [string, string];
  maxInnings: number; allowTie: boolean;
  userId?: string;
  autoPA: boolean; autoAll: boolean;
  paStarted: boolean;
  pitchNo: number;
  finished: boolean;
  decisions?: Decisions;
  logOn: boolean;
  log: LogLine[];
  inningRuns: number; // 현재 이닝 실점(투수 교체 판단용)
  paPitches: number; // 현재 타석 투구 수
  side: Record<string, 0 | 1>; // 선수 소속(0 원정, 1 홈)
}

// ───────────────────────── 생성 ─────────────────────────
export function newGame(setup: GameSetup): GameState {
  const mk = (t: TeamSetup): TeamRT => ({
    id: t.id, name: t.name, short: t.short, lineup: t.lineup.map((l) => ({ ...l })), bench: [...t.bench],
    bullpen: [...t.bullpen], roles: { ...t.roles }, idx: 0,
    pitcher: t.lineup.find((l) => l.pos === 'P')!.pid, removed: [],
  });
  const s: GameState = {
    rng: setup.seed >>> 0, players: setup.players, teams: [mk(setup.away), mk(setup.home)],
    inning: 1, half: 0, outs: 0, balls: 0, strikes: 0,
    bases: [null, null, null], charged: [null, null, null], unearned: [false, false, false],
    score: [0, 0], line: [[], []], bat: {}, pit: {}, used: [], pcount: {}, entered: {}, leftLead: {},
    candW: [null, null], candL: [null, null], starter: [mkP(setup.away), mkP(setup.home)],
    maxInnings: setup.maxInnings ?? 12, allowTie: setup.allowTie ?? true, userId: setup.userId,
    autoPA: false, autoAll: false, paStarted: false, pitchNo: 0, finished: false,
    logOn: setup.log ?? false, log: [], inningRuns: 0, paPitches: 0, side: {},
  };
  s.teams.forEach((t, ti) => { for (const id of [...t.lineup.map((l) => l.pid), ...t.bench, ...t.bullpen]) s.side[id] = ti as 0 | 1; });
  for (const t of s.teams) {
    for (const l of t.lineup) touch(s, l.pid);
    const sp = t.pitcher;
    s.pit[sp] ??= emptyPit();
    s.pit[sp].gs = 1;
    s.entered[sp] = { inning: 1, lead: 0, outs: 0, role: 'SP' };
  }
  s.line[0].push(0);
  return s;
}
function mkP(t: TeamSetup) { return t.lineup.find((l) => l.pos === 'P')!.pid; }

function touch(s: GameState, id: string) {
  if (!s.used.includes(id)) {
    s.used.push(id);
    s.bat[id] ??= emptyBat();
    s.bat[id].g = 1;
  }
}
function pl(s: GameState, id: string) { return s.players[id]; }
const rng = (s: GameState) => {
  const r = new Rng(s.rng);
  return { r, save: () => { s.rng = r.state; } };
};
function say(s: GameState, k: LogKind, t: string) { if (s.logOn) s.log.push([k, t]); }

// ───────────────────────── 조회 ─────────────────────────
export const battingTeam = (s: GameState) => s.teams[s.half];
export const fieldingTeam = (s: GameState) => s.teams[1 - s.half];
export const currentBatterId = (s: GameState) => battingTeam(s).lineup[battingTeam(s).idx].pid;
export const currentPitcherId = (s: GameState) => fieldingTeam(s).pitcher;
export function basesText(s: GameState) {
  const [a, b, c] = s.bases.map((x) => !!x);
  if (a && b && c) return '만루';
  if (!a && !b && !c) return '주자 없음';
  return [a ? '1' : '', b ? '2' : '', c ? '3' : ''].filter(Boolean).join('·') + '루 주자';
}
export function situationHeader(s: GameState) {
  return `[${s.inning}회 ${s.half === 0 ? '초' : '말'} / ${s.outs}아웃 / ${basesText(s)}]`;
}
function fielderAt(s: GameState, pos: Position): EPlayer {
  const t = fieldingTeam(s);
  const slot = t.lineup.find((l) => l.pos === pos) ?? t.lineup[0];
  return pl(s, slot.pid);
}
function pitchLimit(s: GameState, id: string): number {
  const p = pl(s, id);
  const role = s.entered[id]?.role ?? 'SP';
  if (role === 'SP') return 62 + p.r.stamina * 0.55;
  if (role === 'CP') return 20 + p.r.stamina * 0.35;
  return 24 + p.r.stamina * 0.45;
}
function fadedPitcher(s: GameState, id: string): Ratings {
  const p = pl(s, id).r;
  const over = (s.pcount[id] ?? 0) / pitchLimit(s, id);
  const f = over > 0.7 ? 1 - Math.min(0.3, (over - 0.7) * 0.55) : 1;
  return { ...p, stuff: p.stuff * f, command: p.command * f, velocity: p.velocity * (0.5 + 0.5 * f), breaking: p.breaking * f };
}
function leverage(s: GameState): number {
  const diff = Math.abs(s.score[0] - s.score[1]);
  const late = s.inning >= 7 ? 1 : s.inning >= 5 ? 0.6 : 0.3;
  const close = diff <= 1 ? 1 : diff <= 3 ? 0.6 : 0.15;
  const risp = s.bases[1] || s.bases[2] ? 1 : s.bases[0] ? 0.6 : 0.4;
  return clamp(late * close * risp, 0.05, 1);
}

// ───────────────────────── 사용자 개입 지점 ─────────────────────────
export function userRole(s: GameState): 'BAT' | 'PITCH' | null {
  if (s.finished || !s.userId || s.autoAll || s.autoPA) return null;
  if (currentBatterId(s) === s.userId) return 'BAT';
  if (currentPitcherId(s) === s.userId) return 'PITCH';
  return null;
}

/** autoAll이 아닌 한 사용자 차례에서 멈춘다. 반환: 멈춘 이유 */
export function run(s: GameState, dec?: Decision, stopAtUser = true): 'DECISION' | 'END' {
  if (dec?.auto === 'GAME') s.autoAll = true;
  let first = true;
  let guard = 0;
  while (!s.finished && guard++ < 20000) {
    if (!s.paStarted) startPA(s);
    if (!s.paStarted || s.finished) continue;
    const role = stopAtUser ? userRole(s) : null;
    if (role && !(first && dec && (dec.bat || dec.pitch || dec.auto))) return 'DECISION';
    if (role && first && dec?.auto === 'PA') s.autoPA = true;
    playPitch(s, first ? dec : undefined);
    first = false;
  }
  return s.finished ? 'END' : 'DECISION';
}

// ───────────────────────── 타석 시작: 교체/도루 ─────────────────────────
function startPA(s: GameState) {
  s.paStarted = true;
  s.autoPA = false;
  managerMoves(s);
  const b = pl(s, currentBatterId(s));
  const p = pl(s, currentPitcherId(s));
  say(s, 'hdr', situationHeader(s));
  say(s, 'hdr', `타자: ${b.name}${b.isUser ? ' ★' : ''} (${b.bats === 'S' ? '양타' : b.bats === 'L' ? '좌타' : '우타'})  /  투수: ${p.name}${p.isUser ? ' ★' : ''} (${p.throws === 'L' ? '좌투' : '우투'}) · ${s.pcount[p.id] ?? 0}구`);
  tryStolenBase(s);
}

function bullpenPick(s: GameState, t: TeamRT, high: boolean, closer: boolean): string | null {
  const avail = t.bullpen.filter((id) => !t.removed.includes(id) && id !== t.pitcher);
  if (!avail.length) return null;
  if (closer) {
    const c = avail.find((id) => t.roles[id] === 'CP');
    if (c) return c;
  }
  const scored = avail.map((id) => ({ id, v: overall(pl(s, id).r, 'RP') + (t.roles[id] === 'CP' && !closer ? -8 : 0) }));
  scored.sort((a, b) => b.v - a.v);
  return high ? scored[0].id : scored[scored.length - 1].id;
}

function bringPitcher(s: GameState, t: TeamRT, id: string, reason: string) {
  const old = t.pitcher;
  t.removed.push(old);
  t.bullpen = t.bullpen.filter((x) => x !== id);
  const ti = s.teams.indexOf(t) as 0 | 1;
  const lead = s.score[ti] - s.score[1 - ti];
  s.leftLead[old] = lead > 0;
  t.pitcher = id;
  const slot = t.lineup.find((l) => l.pos === 'P');
  if (slot) slot.pid = id;
  touch(s, id);
  s.pit[id] ??= emptyPit();
  s.pit[id].g += 1;
  const role = t.roles[id] ?? 'RP';
  s.entered[id] = { inning: s.inning, lead, outs: s.outs, role: role === 'SP' ? 'RP' : role };
  say(s, 'sub', `⚾ [투수 교체] ${t.short} — ${pl(s, old).name} → ${pl(s, id).name} (${reason})`);
}

function managerMoves(s: GameState) {
  const ft = fieldingTeam(s);
  const bt = battingTeam(s);
  const fi = (1 - s.half) as 0 | 1;
  const lead = s.score[fi] - s.score[1 - fi];
  const rg = rng(s);
  // 1) 투수 교체
  const cur = ft.pitcher;
  const curPl = pl(s, cur);
  const slotP = ft.lineup.find((l) => l.pos === 'P')!;
  const pc = s.pcount[cur] ?? 0;
  const limit = pitchLimit(s, cur);
  const line = s.pit[cur] ?? emptyPit();
  const role = s.entered[cur]?.role ?? 'SP';
  const startOfInning = s.outs === 0 && s.balls === 0 && s.strikes === 0 && !s.bases.some(Boolean) && s.pitchNo === 0;
  void startOfInning;
  let reason: string | null = null;
  let pick: string | null = null;
  const closeLate = s.inning >= 8 && lead > 0 && lead <= 3;
  const nonPitcherInSlot = !isPitcherPos(pl(s, slotP.pid).pos);
  if (nonPitcherInSlot) {
    reason = '대타 이후 교체';
    pick = bullpenPick(s, ft, Math.abs(lead) <= 2 && s.inning >= 6, s.inning >= 9 && lead > 0 && lead <= 3);
  } else {
    if (pc >= limit) { reason = '투구 수 제한'; }
    else if (role === 'SP' && (line.er >= 6 || (line.er >= 4 && pc > limit * 0.65) || (line.h + line.bb >= 11 && pc > 70))) reason = '난조';
    else if (role !== 'SP' && (s.inningRuns >= 3 || (line.er >= 3 && pc > 10))) reason = '난조';
    else if (role === 'RP' && s.outs === 0 && s.balls === 0 && s.strikes === 0 && s.entered[cur].inning < s.inning && pc > 12) reason = '이닝 교체';
    else if (s.inning >= 9 && role !== 'CP' && lead > 0 && lead <= 3 && ft.bullpen.some((id) => ft.roles[id] === 'CP') && s.outs === 0 && !s.bases.some(Boolean)) reason = '마무리 등판';
    else if (s.inning === 8 && role === 'SP' && lead > 0 && lead <= 3 && pc > limit * 0.82 && s.outs === 0) reason = '불펜 가동';
    if (reason) pick = bullpenPick(s, ft, closeLate || Math.abs(lead) <= 2 || s.inning <= 6, s.inning >= 9 && lead > 0 && lead <= 3 && !s.bases.some(Boolean));
  }
  if (reason && pick) {
    // 사용자가 마운드에 있고 아직 투구 수에 여유가 있으면 교체하지 않는다(난조만 교체)
    if (curPl.isUser && reason === '이닝 교체') { /* 사용자는 유지 */ } else bringPitcher(s, ft, pick, reason);
  }
  // 2) 대타/대주자
  const slot = bt.lineup[bt.idx];
  const bid = slot.pid;
  const bp = pl(s, bid);
  const bi = s.half;
  const battingLead = s.score[bi] - s.score[1 - bi];
  const lateClose = s.inning >= 7 && battingLead <= 1 && battingLead >= -3;
  const benchHit = bt.bench.filter((id) => !isPitcherPos(pl(s, id).pos) && id !== s.userId || (id === s.userId && !isPitcherPos(pl(s, id).pos)));
  if (benchHit.length && !s.autoPA) {
    const best = [...benchHit].sort((a, b) => batValue(pl(s, b).r) - batValue(pl(s, a).r))[0];
    const isP = slot.pos === 'P';
    const curBV = batValue(bp.r);
    const bestBV = batValue(pl(s, best).r);
    const should = (isP && ((s.inning >= 6 && battingLead <= 1) || (s.inning >= 5 && (s.bases[1] || s.bases[2]) && s.outs < 2 && battingLead >= -2 && ft.pitcher !== bid))) && !bp.isUser
      || (!isP && lateClose && bestBV - curBV > 14 && (s.bases[1] || s.bases[2] || s.inning >= 8) && !bp.isUser && rg.r.chance(0.55));
    if (should) {
      bt.bench = bt.bench.filter((x) => x !== best);
      slot.pid = best;
      touch(s, best);
      say(s, 'sub', `🏏 [대타] ${bt.short} — ${bp.name} 대신 ${pl(s, best).name}`);
      bt.removed.push(bid);
    }
  }
  // 대주자
  if (s.inning >= 8 && Math.abs(battingLead) <= 1 && s.outs < 2) {
    const runnerBase = s.bases[1] ? 1 : s.bases[0] ? 0 : -1;
    if (runnerBase >= 0) {
      const rid = s.bases[runnerBase]!;
      const rp = pl(s, rid);
      const cand = bt.bench.filter((id) => !isPitcherPos(pl(s, id).pos) && pl(s, id).pos !== 'C').sort((a, b) => pl(s, b).r.speed - pl(s, a).r.speed)[0];
      if (cand && rp.r.speed < 48 && pl(s, cand).r.speed >= 62 && !rp.isUser && rg.r.chance(0.6)) {
        bt.bench = bt.bench.filter((x) => x !== cand);
        const sl = bt.lineup.find((l) => l.pid === rid);
        if (sl) sl.pid = cand;
        s.bases[runnerBase] = cand;
        touch(s, cand);
        bt.removed.push(rid);
        say(s, 'sub', `🏃 [대주자] ${bt.short} — ${rp.name} 대신 ${pl(s, cand).name}`);
      }
    }
  }
  rg.save();
}

function tryStolenBase(s: GameState) {
  const { r, save } = rng(s);
  const diff = s.score[s.half] - s.score[1 - s.half];
  if (s.inning >= 8 && Math.abs(diff) > 3) { save(); return; }
  let from = -1;
  if (s.bases[0] && !s.bases[1]) from = 0;
  if (from < 0) { save(); return; }
  const rid = s.bases[from]!;
  const runner = pl(s, rid);
  const attempt = clamp((runner.r.speed - 50) * 0.0075, 0, 0.26) * (s.outs === 2 ? 0.8 : 1);
  if (!r.chance(attempt)) { save(); return; }
  const catcher = fielderAt(s, 'C');
  const pit = pl(s, currentPitcherId(s));
  const success = clamp(0.72 + (runner.r.speed - 50) * 0.0045 - (catcher.r.arm - 50) * 0.0042 - (pit.r.command - 50) * 0.0006, 0.35, 0.93);
  const stat = s.bat[rid];
  if (r.chance(success)) {
    s.bases[from + 1] = rid; s.charged[from + 1] = s.charged[from]; s.unearned[from + 1] = s.unearned[from];
    s.bases[from] = null; s.charged[from] = null; s.unearned[from] = false;
    stat.sb++;
    say(s, 'res', `💨 ${runner.name}, ${from + 2}루 도루 성공!`);
  } else {
    s.bases[from] = null; s.charged[from] = null; s.unearned[from] = false;
    stat.cs++;
    s.outs++;
    s.pit[currentPitcherId(s)] ??= emptyPit();
    s.pit[currentPitcherId(s)].outs++;
    say(s, 'res', `🧤 ${runner.name}, ${from + 2}루 도루 실패 — 포수 ${catcher.name}의 정확한 송구로 아웃!`);
    if (s.outs >= 3) endHalf(s, true);
  }
  save();
}

// ───────────────────────── 투구 ─────────────────────────
const PITCH_NAMES = ['직구', '슬라이더', '커브', '체인지업'];
function choosePitch(r: Rng, p: Ratings): { name: string; kmh: number } {
  const fb = clamp(0.58 - (p.breaking - 50) * 0.002, 0.4, 0.7);
  const t = r.next();
  const base = velocityKmh(p.velocity);
  if (t < fb) return { name: PITCH_NAMES[0], kmh: Math.round(base + r.normal(0, 1.4)) };
  const o = r.weighted([1, 2, 3], [0.42, 0.28, 0.3]);
  const off = o === 1 ? 8 : o === 2 ? 17 : 12;
  return { name: PITCH_NAMES[o], kmh: Math.round(base - off + r.normal(0, 1.6)) };
}

function playPitch(s: GameState, dec?: Decision) {
  const { r, save } = rng(s);
  const batter = pl(s, currentBatterId(s));
  const pid = currentPitcherId(s);
  const pitcher = pl(s, pid);
  const P = fadedPitcher(s, pid);
  const B = { ...batter.r };
  const lev = leverage(s);
  // 클러치/위기관리
  const cl = (B.clutch - 50) * 0.1 * lev;
  B.contact += cl; B.power += cl;
  const pr = (P.pressure - 50) * 0.1 * lev;
  P.stuff += pr; P.command += pr * 0.5;
  // 좌우 상성
  const bh: 'L' | 'R' = batter.bats === 'S' ? (pitcher.throws === 'L' ? 'R' : 'L') : batter.bats;
  const platoon = bh !== pitcher.throws ? 2.5 : -2;
  B.contact += platoon; B.eye += platoon * 0.6;
  // 선택
  let ba: BatApproach = 'normal';
  let pa: PitchApproach = 'normal';
  const userBat = batter.isUser && !s.autoAll && !s.autoPA ? dec?.bat : undefined;
  const userPit = pitcher.isUser && !s.autoAll && !s.autoPA ? dec?.pitch : undefined;
  if (userBat) ba = userBat;
  else ba = aiBatApproach(s, batter, r);
  if (userPit) pa = userPit;
  const power = pa === 'power';
  if (power) { P.velocity += 6; P.stuff += 4; P.command -= 6; }
  s.pcount[pid] = (s.pcount[pid] ?? 0) + (power ? 1.0 : 1);
  s.pit[pid] ??= emptyPit();
  s.pit[pid].np++;
  if (power) s.pcount[pid] += 0.4; // 전력투구는 피로 가중
  s.pitchNo++;
  s.paPitches++;

  // 번트
  if (ba === 'bunt') { resolveBunt(s, r, batter, pitcher, P); save(); return; }

  const pt = choosePitch(r, P);
  // 존 투구 확률
  let pz = 0.465 + (P.command - 50) * 0.0017;
  if (s.balls === 3) pz += 0.2; else if (s.balls === 2 && s.strikes < 2) pz += 0.06;
  if (s.strikes === 2 && s.balls <= 1) pz -= 0.13;
  if (s.balls === 0 && s.strikes === 0) pz += 0.04;
  if (pa === 'attack') pz += 0.1; else if (pa === 'waste') pz -= 0.17; else if (pa === 'corner') pz -= 0.04;
  pz = clamp(pz, 0.2, 0.85);
  const inZone = r.chance(pz);
  // 스윙 판단
  const two = s.strikes === 2;
  let swing: number;
  if (inZone) {
    swing = 0.655 + (B.contact - 50) * 0.0006 + (two ? 0.2 : 0) + (s.balls === 3 && s.strikes < 2 ? -0.42 : 0) + (s.balls === 0 && s.strikes === 0 ? -0.06 : 0);
    if (ba === 'patient' && !two) swing -= 0.2; else if (ba === 'contact') swing += 0.04; else if (ba === 'power') swing += 0.02;
  } else {
    swing = 0.265 - (B.eye - 50) * 0.0044 + (P.stuff + P.breaking - 100) * 0.0006 + (two ? 0.11 : 0) + (s.balls === 3 ? -0.2 : 0);
    if (pa === 'waste') swing += 0.06; else if (pa === 'corner') swing += 0.02;
    if (ba === 'patient') swing -= 0.12; else if (ba === 'power') swing += 0.03;
  }
  swing = clamp(swing, 0.02, 0.97);
  const num = s.paPitches;
  const desc = `${pt.name} ${pt.kmh}km/h`;
  const pitchLabel = (txt: string) => say(s, 'pitch', `${num}구: ${desc} — ${txt}`);
  // 폭투/포일
  if (s.bases.some(Boolean) && r.chance(0.0036 * (1.4 - P.command / 100))) {
    pitchLabel('폭투! 공이 뒤로 빠졌다');
    advanceAllOne(s, true);
    ballCount(s, 'ball', true);
    save();
    return;
  }
  if (!r.chance(swing)) {
    if (!inZone && r.chance(0.0035 * (1.3 - P.command / 100) + 0.0015)) { pitchLabel('몸에 맞는 공!'); finishPA(s, { t: 'HBP' }); save(); return; }
    const calledStrike = inZone ? r.chance(0.955 - (B.eye - 50) * 0.0006) : r.chance(0.045 + (P.command - 50) * 0.0006);
    if (calledStrike) { pitchLabel('스트라이크 (루킹)'); strikeCount(s, true); } else { pitchLabel('볼'); ballCount(s, 'ball'); }
    save();
    return;
  }
  // 스윙 → 컨택 여부
  let cp = inZone
    ? 0.845 + (B.contact - 50) * 0.0024 - (P.stuff - 50) * 0.0019 - (P.velocity - 50) * 0.0013 - (P.breaking - 50) * 0.0010
    : 0.605 + (B.contact - 50) * 0.0036 - (P.stuff - 50) * 0.0021 - (P.breaking - 50) * 0.0016;
  if (ba === 'contact') cp += 0.05; else if (ba === 'power') cp -= 0.045;
  if (pa === 'corner') cp -= 0.02; else if (pa === 'power') cp -= 0.025;
  if (two) cp += 0.02;
  cp = clamp(cp, inZone ? 0.55 : 0.22, inZone ? 0.975 : 0.88);
  if (!r.chance(cp)) { pitchLabel('헛스윙'); strikeCount(s, false); save(); return; }
  // 파울
  const foul = 0.43 + (two ? 0.05 : 0) + (inZone ? 0 : 0.12) - (B.contact - 50) * 0.0012;
  if (r.chance(foul)) { pitchLabel('파울'); foulBall(s); save(); return; }
  pitchLabel('타격!');
  resolveInPlay(s, r, batter, pitcher, P, B, inZone, ba);
  save();
}


function aiBatApproach(s: GameState, b: EPlayer, r: Rng): BatApproach {
  const bt = battingTeam(s);
  const lead = s.score[s.half] - s.score[1 - s.half];
  const isP = bt.lineup[bt.idx].pos === 'P';
  if (s.outs < 2 && s.bases[0] && !s.bases[1] && s.balls + s.strikes === 0) {
    if (isP && r.chance(0.55)) return 'bunt';
    if (!isP && s.inning >= 7 && lead <= 0 && lead >= -1 && b.r.contact < 48 && b.r.power < 45 && r.chance(0.45)) return 'bunt';
  }
  if (s.outs < 2 && s.bases[1] && !s.bases[2] && isP && r.chance(0.45) && s.balls + s.strikes === 0) return 'bunt';
  return 'normal';
}

function strikeCount(s: GameState, looking: boolean) {
  s.strikes++;
  if (s.strikes >= 3) {
    const b = currentBatterId(s);
    finishPA(s, { t: 'SO', looking, id: b });
  }
}
function ballCount(s: GameState, _k: 'ball', wild = false) {
  void wild;
  s.balls++;
  if (s.balls >= 4) finishPA(s, { t: 'BB' });
}
function foulBall(s: GameState) {
  if (s.strikes < 2) s.strikes++;
}

function advanceAllOne(s: GameState, safe: boolean) {
  void safe;
  // 3루→홈, 2루→3루, 1루→2루 (순서대로)
  if (s.bases[2]) { scoreRunner(s, 2, null); }
  if (s.bases[1]) { moveRunner(s, 1, 2); }
  if (s.bases[0]) { moveRunner(s, 0, 1); }
}
function moveRunner(s: GameState, from: number, to: number) {
  s.bases[to] = s.bases[from]; s.charged[to] = s.charged[from]; s.unearned[to] = s.unearned[from];
  s.bases[from] = null; s.charged[from] = null; s.unearned[from] = false;
}

// 득점 처리. rbiBy: 타점을 올린 타자 id
function scoreRunner(s: GameState, base: number, rbiBy: string | null) {
  const rid = s.bases[base]!;
  const ch = s.charged[base];
  const un = s.unearned[base];
  s.bases[base] = null; s.charged[base] = null; s.unearned[base] = false;
  const ti = s.half;
  const before = [s.score[0], s.score[1]];
  s.score[ti]++;
  s.line[ti][s.line[ti].length - 1]++;
  s.inningRuns++;
  s.bat[rid].r++;
  if (rbiBy) s.bat[rbiBy].rbi++;
  if (ch) {
    s.pit[ch] ??= emptyPit();
    s.pit[ch].r++;
    if (!un) s.pit[ch].er++;
  }
  // 승패 후보 갱신 (리드를 잡는 순간)
  const wasAhead = before[ti] > before[1 - ti];
  const nowAhead = s.score[ti] > s.score[1 - ti];
  if (nowAhead && !wasAhead) {
    s.candW[ti] = s.teams[ti].pitcher;
    s.candL[1 - ti] = ch ?? s.teams[1 - ti].pitcher;
    s.candW[1 - ti] = null; s.candL[ti] = null;
  } else if (s.score[0] === s.score[1]) {
    s.candW = [null, null]; s.candL = [null, null];
  }
}

function addOut(s: GameState, n = 1) {
  const pid = currentPitcherId(s);
  s.pit[pid] ??= emptyPit();
  s.pit[pid].outs += n;
  s.outs += n;
}

type PAEnd =
  | { t: 'SO'; looking: boolean; id: string }
  | { t: 'BB' } | { t: 'HBP' }
  | { t: 'OUT'; text: string; rbi?: boolean }
  | { t: 'H'; bases: 1 | 2 | 3 | 4; text: string; infield?: boolean }
  | { t: 'E'; text: string }
  | { t: 'SF'; text: string }
  | { t: 'SH'; text: string }
  | { t: 'DP'; text: string };

function finishPA(s: GameState, e: PAEnd) {
  const bt = battingTeam(s);
  const bid = currentBatterId(s);
  const b = pl(s, bid);
  const pid = currentPitcherId(s);
  const bl = s.bat[bid];
  const pl_ = (s.pit[pid] ??= emptyPit());
  bl.pa++; pl_.bf++;
  let forced: boolean[] = [false, false, false];
  void forced;
  const rbiOnScore = (base: number, rbi = true) => scoreRunner(s, base, rbi ? bid : null);
  switch (e.t) {
    case 'SO':
      bl.ab++; bl.so++; pl_.so++;
      say(s, 'res', `결과: ${e.looking ? '루킹 삼진 아웃!' : '헛스윙 삼진 아웃!'} ${b.name} 삼진`);
      addOut(s);
      break;
    case 'BB':
    case 'HBP': {
      if (e.t === 'BB') { bl.bb++; pl_.bb++; } else { bl.hbp++; pl_.hbp++; }
      // 밀어내기 포함 강제 진루
      if (s.bases[0]) {
        if (s.bases[1]) {
          if (s.bases[2]) rbiOnScore(2);
          moveRunner(s, 1, 2);
        }
        moveRunner(s, 0, 1);
      }
      s.bases[0] = bid; s.charged[0] = pid; s.unearned[0] = false;
      say(s, 'res', e.t === 'BB' ? `결과: 볼넷! ${b.name} 출루` : `결과: 몸에 맞는 공 — ${b.name} 1루 출루`);
      break;
    }
    case 'OUT':
      bl.ab++;
      addOut(s);
      say(s, 'res', `결과: ${e.text}`);
      break;
    case 'SF':
      bl.sf++; bl.rbi += 0;
      addOut(s);
      say(s, 'res', `결과: ${e.text}`);
      break;
    case 'SH':
      bl.sh++;
      addOut(s);
      say(s, 'res', `결과: ${e.text}`);
      break;
    case 'DP':
      bl.ab++; bl.gidp++;
      say(s, 'res', `결과: ${e.text}`);
      break;
    case 'E': {
      bl.ab++;
      say(s, 'res', `결과: ${e.text}`);
      break;
    }
    case 'H': {
      bl.ab++; bl.h++; pl_.h++;
      if (e.bases === 2) bl.d2++;
      if (e.bases === 3) bl.d3++;
      if (e.bases === 4) { bl.hr++; pl_.hr++; }
      say(s, 'res', `결과: ${e.text}`);
      break;
    }
  }
  // 이후 처리는 개별 함수에서(주자 이동): 여기서는 마무리만
  endPA(s);
}

function endPA(s: GameState) {
  const bt = battingTeam(s);
  bt.idx = (bt.idx + 1) % 9;
  s.balls = 0; s.strikes = 0; s.paPitches = 0; s.paStarted = false; s.autoPA = false;
  if (s.outs >= 3) { endHalf(s, false); return; }
  checkWalkOff(s);
}

function checkWalkOff(s: GameState) {
  if (s.half === 1 && s.inning >= 9 && s.score[1] > s.score[0]) {
    s.finished = true;
    finalize(s);
  }
}

function endHalf(s: GameState, midPA: boolean) {
  void midPA;
  const t = s.half;
  const pitcher = s.teams[1 - t].pitcher;
  say(s, 'inn', `── ${s.inning}회 ${t === 0 ? '초' : '말'} 종료 · ${s.teams[0].short} ${s.score[0]} : ${s.score[1]} ${s.teams[1].short} ──`);
  s.outs = 0; s.balls = 0; s.strikes = 0; s.paPitches = 0;
  s.bases = [null, null, null]; s.charged = [null, null, null]; s.unearned = [false, false, false];
  s.paStarted = false; s.autoPA = false; s.inningRuns = 0;
  void pitcher;
  if (t === 0) {
    // 9회 이상 초 종료 후 홈팀 리드면 경기 종료
    if (s.inning >= 9 && s.score[1] > s.score[0]) { s.finished = true; finalize(s); return; }
    s.half = 1;
    s.line[1].push(0);
  } else {
    if (s.inning >= 9 && s.score[0] !== s.score[1]) { s.finished = true; finalize(s); return; }
    if (s.inning >= s.maxInnings) {
      if (s.score[0] === s.score[1] && !s.allowTie) {
        // 규정 이닝 후에도 동점이면 계속(최대 +6이닝)
        if (s.inning >= s.maxInnings + 6) { s.finished = true; finalize(s); return; }
      } else { s.finished = true; finalize(s); return; }
    }
    s.inning++;
    s.half = 0;
    s.line[0].push(0);
  }
  s.teams[s.half].idx = s.teams[s.half].idx; // 타순 유지
}

// ───────────────────────── 번트 ─────────────────────────
function resolveBunt(s: GameState, r: Rng, b: EPlayer, p: EPlayer, P: Ratings) {
  const num = s.paPitches;
  void P;
  say(s, 'pitch', `${num}구: 번트 자세!`);
  const skill = clamp(0.68 + (b.r.contact - 40) * 0.0035, 0.45, 0.88);
  const t = r.next();
  if (t < 0.17) { // 번트 파울/헛
    if (s.strikes === 2) { say(s, 'pitch', '   번트 파울 — 스리번트 아웃'); strikeCount(s, false); return; }
    say(s, 'pitch', '   번트 파울'); s.strikes++; return;
  }
  if (t < 0.17 + 0.07 + (b.r.speed - 50) * 0.002 && b.r.speed > 55) {
    // 번트 안타
    const bid = b.id;
    sacAdvance(s, bid);
    // 타자 주자로
    s.bases[0] = bid; s.charged[0] = p.id; s.unearned[0] = false;
    s.bat[bid].ab++; s.bat[bid].h++; s.bat[bid].pa++; s.pit[p.id] ??= emptyPit(); s.pit[p.id].bf++; s.pit[p.id].h++;
    say(s, 'res', `결과: 번트 안타! ${b.name}의 빠른 발`);
    endPA(s);
    return;
  }
  if (r.chance(skill)) {
    const bid = b.id;
    sacAdvance(s, bid);
    finishPA(s, { t: 'SH', text: `희생번트 성공 — ${b.name} 아웃, 주자 진루` });
    return;
  }
  // 실패: 뜬공/포스아웃 시도
  if (s.bases[0] && r.chance(0.35) && s.outs < 2) {
    say(s, 'res', '결과: 번트 병살타성 타구!');
    const rid = s.bases[0]!;
    void rid;
    s.bases[0] = null; s.charged[0] = null; s.unearned[0] = false;
    addOut(s, 2);
    s.bat[b.id].gidp++;
    finishPA(s, { t: 'DP', text: '번트 실패 — 병살!' });
    return;
  }
  finishPA(s, { t: 'OUT', text: `번트 뜬공 — ${b.name} 아웃` });
}
function sacAdvance(s: GameState, bid: string) {
  void bid;
  if (s.bases[2]) { /* 3루 주자는 유지 */ }
  if (s.bases[1] && !s.bases[2]) moveRunner(s, 1, 2);
  if (s.bases[0]) { if (!s.bases[1]) moveRunner(s, 0, 1); }
}

// ───────────────────────── 인플레이 ─────────────────────────
const DIR_LF = ['좌익수', '좌측'];
function resolveInPlay(s: GameState, r: Rng, b: EPlayer, p: EPlayer, P: Ratings, B: Ratings, inZone: boolean, ba: BatApproach) {
  const mod = ba === 'power' ? 1 : 0;
  // 홈런
  let hr = 0.0235 + (B.power - 50) * 0.0017 + mod * 0.013 - (P.stuff - 50) * 0.0006 - (P.velocity - 50) * 0.0003 - (ba === 'contact' ? 0.01 : 0);
  if (!inZone) hr *= 0.55;
  hr = clamp(hr, 0.002, 0.22);
  if (r.chance(hr)) {
    const dir = r.pick(['좌측', '좌중간', '중앙', '우중간', '우측']);
    const n = 1 + s.bases.filter(Boolean).length;
    for (let i = 2; i >= 0; i--) if (s.bases[i]) scoreRunner(s, i, b.id);
    s.bat[b.id].r++;
    s.score[s.half]++;
    s.line[s.half][s.line[s.half].length - 1]++;
    s.inningRuns++;
    s.bat[b.id].rbi++;
    const ch = p.id;
    s.pit[ch].r++; s.pit[ch].er++;
    // 승패 후보(타자 득점)
    const ti = s.half;
    const prevScore = s.score[ti] - 1;
    const wasAhead = prevScore > s.score[1 - ti];
    if (s.score[ti] > s.score[1 - ti] && !wasAhead) {
      s.candW[ti] = s.teams[ti].pitcher; s.candL[1 - ti] = ch; s.candW[1 - ti] = null; s.candL[ti] = null;
    } else if (s.score[0] === s.score[1]) { s.candW = [null, null]; s.candL = [null, null]; }
    finishPA(s, { t: 'H', bases: 4, text: `${dir} 담장을 넘어가는 ${n === 1 ? '솔로' : n === 2 ? '2점' : n === 3 ? '3점' : '만루'} 홈런!! ${b.name}` });
    return;
  }
  // 타구 종류
  const gw = 0.44 - (B.power - 50) * 0.0005 - (ba === 'power' ? 0.04 : 0) + (ba === 'contact' ? 0.03 : 0);
  const lw = 0.21 + (B.contact - 50) * 0.0006;
  const fw = 0.31 + (B.power - 50) * 0.0006 + (ba === 'power' ? 0.05 : 0);
  const type = r.weighted(['G', 'L', 'F', 'P'] as const, [gw, lw, fw, 0.04]);
  const spdMul = B.speed - 50;
  const fieldPos: Position = type === 'G' ? r.weighted(['SS', '2B', '3B', '1B', 'C'] as Position[], [0.29, 0.26, 0.22, 0.2, 0.03]) : type === 'P' ? r.pick(['SS', '2B', '3B', '1B', 'C'] as Position[]) : r.weighted(['LF', 'CF', 'RF'] as Position[], [0.31, 0.38, 0.31]);
  const fielder = fielderAt(s, fieldPos);
  const D = fielder.r.defense;
  const chaseMul = inZone ? 0 : 0.03;
  let hitP: number;
  if (type === 'G') hitP = 0.232 + (B.contact - 50) * 0.0016 + spdMul * 0.0013 - (D - 50) * 0.0016 - (P.stuff - 50) * 0.0008;
  else if (type === 'L') hitP = 0.676 + (B.contact - 50) * 0.0016 - (D - 50) * 0.0006 - (P.stuff - 50) * 0.0006;
  else if (type === 'F') hitP = 0.2 + (B.power - 50) * 0.0016 + (B.contact - 50) * 0.0006 - (D - 50) * 0.0016;
  else hitP = 0.015;
  hitP = clamp(hitP - chaseMul, 0.02, 0.93);
  const place = (() => {
    if (type === 'G') return fieldPos === '1B' ? '1루선상' : fieldPos === '3B' ? '3루선상' : fieldPos === 'SS' ? '유격수 쪽' : fieldPos === '2B' ? '2루수 쪽' : '투수 앞';
    return DIR_LF.includes(fieldPos === 'LF' ? '좌익수' : '') ? '좌익수 쪽' : fieldPos === 'CF' ? '중견수 쪽' : '우익수 쪽';
  })();
  void place;
  const posKo: Record<string, string> = { C: '포수', '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수', LF: '좌익수', CF: '중견수', RF: '우익수' };
  if (r.chance(hitP)) {
    // 안타 종류
    const gap = type === 'F' || type === 'L';
    const speedF = clamp(0.55 + spdMul / 55, 0.15, 1.6);
    let w1: number, w2: number, w3: number;
    if (type === 'G') { w1 = 0.955; w2 = 0.04; w3 = 0.005 * speedF; }
    else if (type === 'L') { w1 = 0.7; w2 = 0.28; w3 = 0.02 * speedF; }
    else { w1 = 0.42; w2 = 0.49; w3 = 0.09 * speedF; }
    const kind = r.weighted([1, 2, 3] as const, [w1, w2, w3]);
    const infield = type === 'G' && kind === 1 && fieldPos !== 'C' && r.chance(0.16 + spdMul * 0.004);
    const text = hitText(r, kind, type, fieldPos, infield, gap, posKo);
    hitAdvance(s, r, b, kind as 1 | 2 | 3, type === 'G' || infield, fieldPos, text, infield);
    return;
  }
  // 아웃 or 실책
  const errP = clamp((type === 'G' ? 0.034 : type === 'L' ? 0.004 : type === 'F' ? 0.009 : 0.01) - (D - 50) * 0.0004, 0.002, 0.07);
  if (r.chance(errP)) {
    s.bat[fielder.id] ??= emptyBat();
    s.bat[fielder.id].e++;
    // 실책 출루: 주자 1루씩 진루
    const runners = s.bases.map((x, i) => (x ? i : -1)).filter((x) => x >= 0).sort((a, c) => c - a);
    for (const base of runners) {
      if (base === 2) { s.unearned[2] = true; scoreRunnerNoRbi(s, 2); }
      else { moveRunner(s, base, base + 1); s.unearned[base + 1] = true; }
    }
    s.bases[0] = b.id; s.charged[0] = p.id; s.unearned[0] = true;
    finishPA(s, { t: 'E', text: `${posKo[fieldPos]} ${fielder.name}의 실책! ${b.name} 출루` });
    return;
  }
  outPlay(s, r, b, type, fieldPos, fielder, posKo[fieldPos]);
}
function hitText(r: Rng, kind: 1 | 2 | 3, type: string, fieldPos: Position, infield: boolean, gap: boolean, posKo: Record<string, string>): string {
  const outfield = fieldPos === 'LF' || fieldPos === 'CF' || fieldPos === 'RF';
  const side = fieldPos === 'LF' ? '좌' : fieldPos === 'RF' ? '우' : '중';
  if (kind === 1) {
    if (infield) return `${posKo[fieldPos]} 앞 내야안타!`;
    if (!outfield) return fieldPos === 'SS' || fieldPos === '3B' ? '좌전 안타!' : '우전 안타!';
    return `${side}전 안타!`;
  }
  if (kind === 2) {
    if (!outfield) return fieldPos === '3B' ? '3루선상을 타고 빠지는 2루타!' : '1루선상을 타고 빠지는 2루타!';
    if (gap && r.chance(0.5)) return `${side === '좌' ? '좌중간' : side === '우' ? '우중간' : r.pick(['좌중간', '우중간'])} 가르는 2루타!`;
    return side === '중' ? '중견수 키를 넘기는 2루타!' : `${side}익선상 2루타!`;
  }
  return `${side === '좌' ? '좌중간' : side === '우' ? '우중간' : '중앙'} 가르는 3루타!! 빠른 발로 3루까지!`;
}
function scoreRunnerNoRbi(s: GameState, base: number) { scoreRunner(s, base, null); }

function hitAdvance(s: GameState, r: Rng, b: EPlayer, kind: 1 | 2 | 3, ground: boolean, fieldPos: Position, text: string, infield: boolean) {
  const arm = fielderAt(s, ground ? 'SS' : (fieldPos === 'C' ? 'CF' : fieldPos)).r.arm;
  const bid = b.id;
  // 3루 주자는 항상 득점
  if (s.bases[2]) scoreRunner(s, 2, bid);
  if (s.bases[1]) {
    const sp = pl(s, s.bases[1]!).r.speed;
    let goHome = kind >= 2 ? true : r.chance(clamp(0.6 + (sp - 50) * 0.004 - (arm - 50) * 0.003, 0.2, 0.92)) && !infield && !ground;
    if (ground && kind === 1) goHome = r.chance(0.35 + (sp - 50) * 0.003);
    if (goHome) {
      // 홈에서 아웃될 가능성
      if (kind === 1 && !ground && r.chance(0.06 + (arm - 50) * 0.0008)) {
        const rid = s.bases[1]!;
        s.bases[1] = null; s.charged[1] = null; s.unearned[1] = false;
        addOut(s);
        say(s, 'res', `🧤 ${pl(s, rid).name}, 홈에서 터치아웃!`);
      } else scoreRunner(s, 1, bid);
    } else moveRunner(s, 1, 2);
  }
  if (s.bases[0]) {
    const sp = pl(s, s.bases[0]!).r.speed;
    if (kind === 3) scoreRunner(s, 0, bid);
    else if (kind === 2) {
      if (r.chance(clamp(0.42 + (sp - 50) * 0.005 - (arm - 50) * 0.003, 0.1, 0.9))) scoreRunner(s, 0, bid);
      else moveRunner(s, 0, 2);
    } else {
      const to3 = !s.bases[2] && !ground && r.chance(clamp(0.27 + (sp - 50) * 0.004 - (arm - 50) * 0.003, 0.05, 0.6));
      if (to3 && !s.bases[2]) moveRunner(s, 0, 2); else if (!s.bases[1]) moveRunner(s, 0, 1);
    }
  }
  // 타자 주자
  const pid = currentPitcherId(s);
  s.bases[kind - 1] = bid; s.charged[kind - 1] = pid; s.unearned[kind - 1] = false;
  finishPA(s, { t: 'H', bases: kind, text, infield });
}

function outPlay(s: GameState, r: Rng, b: EPlayer, type: 'G' | 'L' | 'F' | 'P', fieldPos: Position, fielder: EPlayer, posKo: string) {
  const bid = b.id;
  if (type === 'G') {
    // 병살
    if (s.bases[0] && s.outs < 2) {
      const dp = clamp(0.48 + (fielder.r.defense - 50) * 0.003 - (b.r.speed - 50) * 0.0045 + (fielderAt(s, '2B').r.arm - 50) * 0.001, 0.12, 0.82);
      if (r.chance(dp)) {
        const rid = s.bases[0]!;
        void rid;
        s.bases[0] = null; s.charged[0] = null; s.unearned[0] = false;
        addOut(s, 2);
        // 3루/2루 주자 진루: 2사 아니면 3루 주자 득점 가능(병살시 득점은 인정, 타점 없음)
        if (s.outs < 3) {
          if (s.bases[2]) scoreRunner(s, 2, null);
          if (s.bases[1]) moveRunner(s, 1, 2);
        }
        finishPA(s, { t: 'DP', text: `${posKo} 땅볼 — 병살타! ${b.name}` });
        return;
      }
    }
    // 일반 땅볼 아웃 (진루)
    const name = fieldPos === 'C' ? '투수 앞 땅볼' : `${posKo} 땅볼`;
    let scored = false;
    if (s.outs < 2) {
      if (s.bases[2] && r.chance(0.62 + (pl(s, s.bases[2]!).r.speed - 50) * 0.003)) { scoreRunner(s, 2, bid); scored = true; }
      if (s.bases[1] && !s.bases[2]) moveRunner(s, 1, 2);
      if (s.bases[0] && !s.bases[1]) moveRunner(s, 0, 1);
    }
    void scored;
    finishPA(s, { t: 'OUT', text: `${name} 아웃${scored ? ' (타점)' : ''}` });
    return;
  }
  if (type === 'F') {
    const deep = r.chance(0.4 + (b.r.power - 50) * 0.003);
    if (deep && s.outs < 2 && s.bases[2]) {
      // 희생플라이
      const sfRun = r.chance(clamp(0.88 + (pl(s, s.bases[2]!).r.speed - 50) * 0.002 - (fielder.r.arm - 50) * 0.002, 0.5, 0.97));
      if (sfRun) {
        scoreRunner(s, 2, bid);
        if (s.bases[1] && r.chance(0.3)) moveRunner(s, 1, 2);
        finishPA(s, { t: 'SF', text: `${posKo} 희생플라이! 3루 주자 홈인` });
        return;
      }
      finishPA(s, { t: 'OUT', text: `${posKo} 플라이 아웃 — 3루 주자는 묶였다` });
      return;
    }
    if (deep && s.outs < 2 && s.bases[1] && !s.bases[2] && r.chance(0.35 + (pl(s, s.bases[1]!).r.speed - 50) * 0.004)) moveRunner(s, 1, 2);
    finishPA(s, { t: 'OUT', text: `${posKo} ${deep ? '큼직한 ' : ''}플라이 아웃` });
    return;
  }
  if (type === 'L') { finishPA(s, { t: 'OUT', text: `${posKo} 정면 라인드라이브 아웃` }); return; }
  finishPA(s, { t: 'OUT', text: `${posKo} 쪽 높이 뜬 타구 — 뜬공 아웃` });
}

// ───────────────────────── 종료 처리 ─────────────────────────
function finalize(s: GameState) {
  const [a, h] = s.score;
  const d: Decisions = { w: null, l: null, sv: null, hd: [] };
  say(s, 'inn', `══ 경기 종료 ${s.teams[0].name} ${a} : ${h} ${s.teams[1].name} ══`);
  if (a !== h) {
    const wi = a > h ? 0 : 1;
    let w = s.candW[wi];
    const starter = s.starter[wi];
    if (w === starter) {
      const sp = s.pit[starter];
      if (sp && sp.outs < 15) {
        // 선발 5이닝 미만이면 이후 투수 중 첫 구원
        const order = Object.keys(s.pit).filter((id) => s.teams[wi].removed.includes(id) || s.teams[wi].pitcher === id).filter((id) => id !== starter);
        w = order[0] ?? w;
      }
    }
    d.w = w ?? s.teams[wi].pitcher;
    d.l = s.candL[1 - wi] ?? s.teams[1 - wi].pitcher;
    // 세이브: 마지막 투수
    const last = s.teams[wi].pitcher;
    const en = s.entered[last];
    const margin = Math.abs(a - h);
    if (last !== d.w && last !== starter && en && en.lead > 0 && (en.lead <= 3 || s.pit[last].outs >= 9) && s.pit[last].outs >= 1 && margin >= 1) d.sv = last;
    // 홀드
    for (const id of [...s.teams[wi].removed]) {
      if (id === starter || id === d.w) continue;
      const e = s.entered[id];
      if (e && e.lead > 0 && e.lead <= 3 && s.leftLead[id] && (s.pit[id]?.outs ?? 0) >= 1 && e.inning >= 6 && id !== d.sv) d.hd.push(id);
    }
    if (d.w && s.pit[d.w]) s.pit[d.w].w = 1;
    if (d.l && s.pit[d.l]) s.pit[d.l].l = 1;
    if (d.sv && s.pit[d.sv]) s.pit[d.sv].sv = 1;
    for (const id of d.hd) if (s.pit[id]) s.pit[id].hd = 1;
    const st = s.pit[starter];
    const losingSide = 1 - wi;
    void losingSide;
  }
  for (const wi of [0, 1] as const) {
    const st = s.starter[wi];
    const lastP = s.teams[wi].pitcher;
    if (st === lastP && s.pit[st]) s.pit[st].cg = 1;
  }
  s.decisions = d;
}

export interface BoxResult {
  score: [number, number];
  line: [number[], number[]];
  innings: number;
  bat: Record<string, BatLine>;
  pit: Record<string, PitLine>;
  decisions: Decisions;
  teams: [{ id: string; name: string; short: string }, { id: string; name: string; short: string }];
  names: Record<string, string>;
  pos: Record<string, string>;
  side: Record<string, 0 | 1>;
}
export function boxOf(s: GameState): BoxResult {
  const names: Record<string, string> = {};
  const pos: Record<string, string> = {};
  for (const id of s.used) { names[id] = s.players[id].name; pos[id] = s.players[id].pos; }
  for (const id of Object.keys(s.pit)) { names[id] = s.players[id].name; pos[id] = s.players[id].pos; }
  return {
    score: s.score, line: s.line, innings: s.inning, bat: s.bat, pit: s.pit,
    decisions: s.decisions ?? { w: null, l: null, sv: null, hd: [] },
    teams: [{ id: s.teams[0].id, name: s.teams[0].name, short: s.teams[0].short }, { id: s.teams[1].id, name: s.teams[1].name, short: s.teams[1].short }],
    names, pos, side: s.side,
  };
}

export function simulateGame(setup: GameSetup): GameState {
  const s = newGame(setup);
  s.autoAll = true;
  run(s, undefined, false);
  return s;
}
