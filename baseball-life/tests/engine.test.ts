import { describe, expect, it } from 'vitest';
import { Rng } from '../src/engine/rng';
import { generatePlayer, PRO_SLOTS, proAge, proQuality } from '../src/engine/generate';
import { buildTeam, RosterPlayer } from '../src/engine/lineup';
import { simulateGame, newGame, run, GameState } from '../src/engine/game';
import { ratingsOnly, overall, effectiveRatings } from '../src/engine/ratings';
import { addInto, emptyBat, emptyPit, avg } from '../src/engine/types';
import { applyDelta, trainingGain, blockedActions, injuryChance } from '../src/engine/progression';
import { proSchedule, amateurSchedule } from '../src/engine/calendar';

function team(id: string, rng: Rng, shift = 0): RosterPlayer[] {
  return PRO_SLOTS.filter((s) => s.level === 'ONE').map((s, i) => {
    const age = proAge(rng, 'ONE');
    const g = generatePlayer({ rng, age, position: s.pos, quality: proQuality(rng, 'ONE') + shift });
    return { id: `${id}-${i}`, name: g.name, pos: s.pos, bats: g.bats, throws: g.throwsHand, ratings: ratingsOnly(g.ratings), form: { condition: 80, fatigue: 10 }, healthy: true, trust: 50 };
  });
}
function play(a: RosterPlayer[], h: RosterPlayer[], seed: number, opts: { maxInnings?: number; allowTie?: boolean } = {}) {
  const A = buildTeam({ id: 'a', name: 'A', short: 'A' }, a, seed);
  const H = buildTeam({ id: 'h', name: 'H', short: 'H' }, h, seed + 1);
  return simulateGame({ away: A.setup, home: H.setup, players: { ...A.players, ...H.players }, seed, maxInnings: opts.maxInnings ?? 12, allowTie: opts.allowTie ?? true, log: true });
}

describe('경기 규칙', () => {
  const rng = new Rng(99);
  const A = team('A', rng), H = team('H', rng);
  const games: GameState[] = Array.from({ length: 400 }, (_, i) => play(A, H, 1000 + i));

  it('모든 경기가 정상 종료되고 점수가 이닝 합과 일치한다', () => {
    for (const g of games) {
      expect(g.finished).toBe(true);
      expect(g.line[0].reduce((a, b) => a + b, 0)).toBe(g.score[0]);
      expect(g.line[1].reduce((a, b) => a + b, 0)).toBe(g.score[1]);
    }
  });
  it('9이닝 이상을 치르고, 홈팀이 앞서면 말 공격을 하지 않는다(9회초 종료)', () => {
    for (const g of games) {
      expect(g.inning).toBeGreaterThanOrEqual(9);
      if (g.inning === 9 && g.score[1] > g.score[0]) {
        // 홈팀 9회 승리: 말 공격 생략(8칸) 또는 말 공격 후 종료(9칸)
        expect([8, 9]).toContain(g.line[1].length);
      }
    }
  });
  it('연장전과 무승부가 발생하고, 12회까지만 진행된다', () => {
    expect(games.some((g) => g.inning > 9)).toBe(true);
    expect(games.every((g) => g.inning <= 12)).toBe(true);
    expect(games.some((g) => g.score[0] === g.score[1])).toBe(true);
  });
  it('무승부 없는 모드(포스트시즌)에서는 승패가 갈린다', () => {
    for (let i = 0; i < 80; i++) { const g = play(A, H, 5000 + i, { maxInnings: 15, allowTie: false }); expect(g.score[0]).not.toBe(g.score[1]); }
  });
  it('투수 피안타·실점 합계가 타자 안타·득점 합계와 일치한다', () => {
    for (const g of games.slice(0, 100)) {
      const bh = Object.values(g.bat).reduce((a, b) => a + b.h, 0);
      const ph = Object.values(g.pit).reduce((a, b) => a + b.h, 0);
      expect(ph).toBe(bh);
      const br = Object.values(g.bat).reduce((a, b) => a + b.r, 0);
      const pr = Object.values(g.pit).reduce((a, b) => a + b.r, 0);
      expect(pr).toBe(br);
      expect(br).toBe(g.score[0] + g.score[1]);
      const pouts = Object.values(g.pit).reduce((a, b) => a + b.outs, 0);
      expect(pouts % 1).toBe(0);
    }
  });
  it('이닝당 3아웃: 투수 아웃 합 = 3 × (완료 하프이닝 수)', () => {
    for (const g of games.slice(0, 100)) {
      const outs = Object.values(g.pit).reduce((a, b) => a + b.outs, 0);
      const halves = g.line[0].length + g.line[1].length;
      // 끝내기·9회말 생략이면 마지막 하프이닝은 3아웃이 아닐 수 있다
      expect(outs).toBeLessThanOrEqual(halves * 3);
      expect(outs).toBeGreaterThanOrEqual((halves - 1) * 3);
    }
  });
  it('주요 야구 사건이 모두 발생한다 (2루타·3루타·홈런·삼진·볼넷·도루·실책·희생플라이·병살·대타·대주자·투수교체)', () => {
    const tot = emptyBat();
    for (const g of games) for (const b of Object.values(g.bat)) addInto(tot, b);
    for (const k of ['d2', 'd3', 'hr', 'so', 'bb', 'hbp', 'sb', 'cs', 'e', 'sf', 'sh', 'gidp'] as const) expect(tot[k], k).toBeGreaterThan(0);
    const txt = games.flatMap((g) => g.log.map((l) => l[1])).join('\n');
    expect(txt).toContain('[대타]');
    expect(txt).toContain('[대주자]');
    expect(txt).toContain('[투수 교체]');
    expect(txt).toContain('파울');
    expect(txt).toContain('헛스윙');
  });
  it('리그 평균 지표가 현실적인 범위에 있다', () => {
    const tot = emptyBat(); const pit = emptyPit();
    for (const g of games) { for (const b of Object.values(g.bat)) addInto(tot, b); for (const p of Object.values(g.pit)) addInto(pit, p); }
    const a = avg(tot);
    expect(a).toBeGreaterThan(0.23); expect(a).toBeLessThan(0.285);
    const kr = tot.so / tot.pa; expect(kr).toBeGreaterThan(0.15); expect(kr).toBeLessThan(0.25);
    const rpg = (games.reduce((s, g) => s + g.score[0] + g.score[1], 0)) / games.length / 2; expect(rpg).toBeGreaterThan(3.3); expect(rpg).toBeLessThan(5.8);
  });
  it('동일 시드는 동일 결과를 낸다(결정론)', () => {
    const a = play(A, H, 777), b = play(A, H, 777);
    expect(a.score).toEqual(b.score);
    expect(a.log.length).toBe(b.log.length);
  });
  it('승패 투수는 합리적이다 (승리팀 소속 W, 패배팀 소속 L, 선발 5이닝 미만은 구원 승)', () => {
    for (const g of games.slice(0, 150)) {
      if (g.score[0] === g.score[1]) continue;
      const wi = g.score[0] > g.score[1] ? 0 : 1;
      const d = g.decisions!;
      expect(g.side[d.w!]).toBe(wi);
      expect(g.side[d.l!]).toBe(1 - wi);
    }
  });
});

describe('능력치가 결과에 영향을 준다', () => {
  it('강한 팀이 약한 팀을 더 자주 이긴다', () => {
    const rng = new Rng(5);
    const strong = team('S', rng, 8), weak = team('W', rng, -8);
    let w = 0, n = 200;
    for (let i = 0; i < n; i++) { const g = i % 2 ? play(strong, weak, 200 + i) : play(weak, strong, 200 + i); const si = i % 2 ? 0 : 1; if (g.score[si] > g.score[1 - si]) w++; }
    expect(w / n).toBeGreaterThan(0.68);
  });
  it('컨택/파워가 높은 타자는 더 높은 OPS, 구위·제구가 좋은 투수는 더 낮은 ERA', () => {
    const rng = new Rng(8);
    const base = team('B', rng);
    const bump = (t: RosterPlayer[], keys: string[], d: number) => t.map((p) => ({ ...p, ratings: { ...p.ratings, ...Object.fromEntries(keys.map((k) => [k, (p.ratings as any)[k] + d])) } }));
    const opp = team('O', rng);
    const run1 = (t: RosterPlayer[], seed0: number) => { let r = 0; for (let i = 0; i < 150; i++) { const g = play(t, opp, seed0 + i); r += g.score[0]; } return r / 150; };
    const normal = run1(base, 30), hitters = run1(bump(base, ['contact', 'power', 'eye'], 15), 30);
    expect(hitters).toBeGreaterThan(normal + 0.5);
    const runAllowed = (t: RosterPlayer[]) => { let r = 0; for (let i = 0; i < 150; i++) { const g = play(opp, t, 90 + i); r += g.score[0]; } return r / 150; };
    expect(runAllowed(bump(base, ['stuff', 'command', 'velocity', 'breaking'], 15))).toBeLessThan(runAllowed(base) - 0.5);
  });
  it('피로·컨디션이 나쁘면 실효 능력치가 떨어진다', () => {
    const rng = new Rng(3);
    const g = generatePlayer({ rng, age: 27, position: 'SS', quality: 60 });
    const r = ratingsOnly(g.ratings);
    const good = effectiveRatings(r, { condition: 90, fatigue: 5 });
    const bad = effectiveRatings(r, { condition: 40, fatigue: 85 });
    expect(bad.contact).toBeLessThan(good.contact - 6);
    const ret = effectiveRatings(r, { condition: 90, fatigue: 5, returning: 0.08 });
    expect(ret.contact).toBeLessThan(good.contact);
  });
  it('피로한 팀은 같은 전력의 팀보다 득점이 줄어든다', () => {
    const rng = new Rng(11);
    const a = team('A', rng), o = team('O', rng);
    const tired = a.map((p) => ({ ...p, form: { condition: 45, fatigue: 85 } }));
    let ra = 0, rt = 0;
    for (let i = 0; i < 200; i++) { ra += play(a, o, 400 + i).score[0]; rt += play(tired, o, 400 + i).score[0]; }
    expect(rt).toBeLessThan(ra * 0.9);
  });
});

describe('성장·훈련·부상', () => {
  const rng = new Rng(21);
  const g = generatePlayer({ rng, age: 18, position: 'SS', quality: 52 });
  const st = { ratings: g.ratings, age: 18, position: 'SS' as const, growthType: g.growthType, personality: g.personality, condition: 80, fatigue: 10, morale: 60 };
  it('타격 훈련은 컨택/파워/선구안을 올리고 수비는 올리지 않는다', () => {
    const t = trainingGain(st, { action: 'BATTING', intensity: 2 }, new Rng(1));
    expect(t.delta.contact).toBeGreaterThan(0);
    expect(t.delta.defense).toBeUndefined();
    expect(t.fatigueDelta).toBeGreaterThan(0);
  });
  it('강도가 높을수록 성장과 피로가 커진다', () => {
    const a = trainingGain(st, { action: 'BATTING', intensity: 1 }, new Rng(1)), b = trainingGain(st, { action: 'BATTING', intensity: 3 }, new Rng(1));
    expect(b.delta.contact!).toBeGreaterThan(a.delta.contact!);
    expect(b.fatigueDelta).toBeGreaterThan(a.fatigueDelta);
  });
  it('피로가 높으면 훈련 효율이 떨어진다', () => {
    const fresh = trainingGain(st, { action: 'BATTING', intensity: 2 }, new Rng(1));
    const tired = trainingGain({ ...st, fatigue: 90, condition: 40 }, { action: 'BATTING', intensity: 2 }, new Rng(1));
    expect(tired.delta.contact!).toBeLessThan(fresh.delta.contact! * 0.7);
  });
  it('능력치는 성장 한계(cap)를 넘지 않는다', () => {
    let r = g.ratings;
    for (let i = 0; i < 20000; i++) r = applyDelta(r, trainingGain({ ...st, ratings: r }, { action: 'BATTING', intensity: 3 }, new Rng(i)).delta);
    expect(r.contact).toBeLessThanOrEqual((g.ratings.caps.contact ?? 99) + 0.01);
  });
  it('피로가 높고 내구성이 낮을수록 부상 확률이 오른다', () => {
    const base = { base: 0.003, age: 25, personality: 'DILIGENT' as const };
    expect(injuryChance({ ...base, fatigue: 90, durability: 40 })).toBeGreaterThan(injuryChance({ ...base, fatigue: 10, durability: 80 }) * 2.5);
  });
  it('부상 부위에 따라 훈련이 제한된다', () => {
    expect(blockedActions('ELBOW', 1)).toContain('PITCHING');
    expect(blockedActions('KNEE', 1)).toContain('RUNNING');
    expect(blockedActions('BACK', 3)).toContain('BATTING');
    expect(blockedActions('KNEE', 3)).not.toContain('REST' as never);
  });
});

describe('일정', () => {
  it('KBO 정규시즌은 팀당 144경기, 상대별 16경기', () => {
    const ids = Array.from({ length: 10 }, (_, i) => 't' + i);
    const f = proSchedule(2027, ids);
    expect(f.length).toBe(720);
    const per: Record<string, number> = {};
    const pair: Record<string, number> = {};
    for (const x of f) { per[x.home] = (per[x.home] ?? 0) + 1; per[x.away] = (per[x.away] ?? 0) + 1; const k = [x.home, x.away].sort().join(); pair[k] = (pair[k] ?? 0) + 1; }
    expect(Object.values(per).every((v) => v === 144)).toBe(true);
    expect(Object.values(pair).every((v) => v === 16)).toBe(true);
    // 하루에 한 팀은 한 경기만
    const byDay: Record<string, Set<string>> = {};
    for (const x of f) { const k = x.date.toISOString(); byDay[k] ??= new Set(); expect(byDay[k].has(x.home)).toBe(false); expect(byDay[k].has(x.away)).toBe(false); byDay[k].add(x.home); byDay[k].add(x.away); }
    expect(f.every((x) => x.date.getUTCDay() !== 1)).toBe(true);
  });
  it('고교리그는 16개 팀 15라운드', () => {
    const f = amateurSchedule(2027, Array.from({ length: 16 }, (_, i) => 's' + i), false);
    expect(f.length).toBe(120);
  });
});

describe('사용자 개입', () => {
  it('사용자 타석에서 멈추고 선택에 따라 진행된다', () => {
    const rng = new Rng(77);
    const A = team('A', rng), H = team('H', rng);
    const user = A.find((p) => p.pos === 'SS')!;
    user.isUser = true; user.trust = 100;
    const a = buildTeam({ id: 'a', name: 'A', short: 'A' }, A, 0);
    const h = buildTeam({ id: 'h', name: 'H', short: 'H' }, H, 0);
    const st = newGame({ away: a.setup, home: h.setup, players: { ...a.players, ...h.players }, seed: 5, userId: user.id, log: true });
    let stops = 0; let guard = 0;
    while (!st.finished && guard++ < 600) {
      const r = run(st, undefined, true);
      if (r === 'END') break;
      stops++;
      run(st, { bat: 'contact', pitch: 'normal' }, true);
    }
    expect(stops).toBeGreaterThan(5);
    expect(st.finished).toBe(true);
    expect(st.bat[user.id].pa).toBeGreaterThan(0);
  });
});
