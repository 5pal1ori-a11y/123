import { Rng } from '../src/engine/rng';
import { generatePlayer, PRO_SLOTS, proAge, proQuality } from '../src/engine/generate';
import { buildTeam, RosterPlayer } from '../src/engine/lineup';
import { simulateGame } from '../src/engine/game';
import { ratingsOnly, overall } from '../src/engine/ratings';
import { emptyBat, emptyPit, addInto, avg, obp, slg, era, whip } from '../src/engine/types';

const rng = new Rng(12345);
function makeTeam(id: string, qShift = 0): RosterPlayer[] {
  return PRO_SLOTS.filter((s) => s.level === 'ONE').map((s, i) => {
    const age = proAge(rng, s.level);
    const g = generatePlayer({ rng, age, position: s.pos, quality: proQuality(rng, s.level) + qShift });
    return { id: `${id}-${i}`, name: g.name, pos: s.pos, bats: g.bats, throws: g.throwsHand, ratings: ratingsOnly(g.ratings), form: { condition: 80, fatigue: 10 }, healthy: true, trust: 50 };
  });
}
const N = Number(process.argv[2] ?? 1500);
const teams = Array.from({ length: 10 }, (_, i) => makeTeam('T' + i));
const bat = emptyBat(); const pit = emptyPit();
let runs = 0, innings = 0, ties = 0, pitches = 0;
let ovrH: number[] = [];
for (const t of teams) for (const p of t) ovrH.push(overall(p.ratings, p.pos));
console.log('팀 평균 OVR', teams.map((t) => (t.reduce((a, p) => a + overall(p.ratings, p.pos), 0) / t.length).toFixed(1)).join(' '));
console.log('평균 OVR', (ovrH.reduce((a, b) => a + b) / ovrH.length).toFixed(1));
const wins = new Array(10).fill(0);
const t0 = Date.now();
let hr = 0, sb = 0, cs = 0, e = 0, dp = 0, sf = 0, sh = 0, w = 0, sv = 0, hd = 0, cg = 0, gamesSP = 0, spOuts = 0;
for (let g = 0; g < N; g++) {
  const a = g % 10, h = (g * 3 + 1) % 10 === a ? (a + 1) % 10 : (g * 3 + 1) % 10;
  const A = buildTeam({ id: 'a', name: 'A', short: 'A' }, teams[a], g);
  const H = buildTeam({ id: 'h', name: 'H', short: 'H' }, teams[h], g + 2);
  const s = simulateGame({ away: A.setup, home: H.setup, players: { ...A.players, ...H.players }, seed: 1000 + g, maxInnings: 12 });
  for (const b of Object.values(s.bat)) addInto(bat, b);
  for (const p of Object.values(s.pit)) addInto(pit, p);
  runs += s.score[0] + s.score[1];
  innings += s.inning;
  if (s.score[0] === s.score[1]) ties++;
  if (s.score[0] > s.score[1]) wins[a]++; else if (s.score[1] > s.score[0]) wins[h]++;
  spOuts += s.pit[A.startingPitcher].outs + s.pit[H.startingPitcher].outs;
}
const ms = Date.now() - t0;
const pa = bat.pa;
console.log(`게임 ${N}  ${ms}ms (${(ms / N).toFixed(2)}ms/game)`);
console.log(`R/G(팀) ${(runs / N / 2).toFixed(2)}  AVG ${avg(bat).toFixed(3)} OBP ${obp(bat).toFixed(3)} SLG ${slg(bat).toFixed(3)}`);
console.log(`HR/G ${(bat.hr / N).toFixed(2)}  K% ${(bat.so / pa * 100).toFixed(1)}  BB% ${(bat.bb / pa * 100).toFixed(1)}  HBP/G ${(bat.hbp / N).toFixed(2)}  PA/G ${(pa / N / 2).toFixed(1)}`);
console.log(`2B/G ${(bat.d2 / N).toFixed(2)} 3B/G ${(bat.d3 / N).toFixed(2)}  SB/G ${(bat.sb / N).toFixed(2)} CS/G ${(bat.cs / N).toFixed(2)} 실책/G ${(bat.e / N).toFixed(2)} 병살/G ${(bat.gidp / N).toFixed(2)} SF/G ${(bat.sf / N).toFixed(2)} SH/G ${(bat.sh / N).toFixed(2)}`);
console.log(`ERA ${era(pit).toFixed(2)} WHIP ${whip(pit).toFixed(2)}  투구/타석 ${(pit.np / pa).toFixed(2)}  투구/경기(팀) ${(pit.np / N / 2).toFixed(0)}  선발 평균이닝 ${(spOuts / N / 2 / 3).toFixed(2)}`);
console.log(`연장 평균이닝 ${(innings / N).toFixed(2)}  무승부 ${(ties / N * 100).toFixed(1)}%  W ${pit.w} L ${pit.l} SV/G ${(pit.sv / N).toFixed(2)} HD/G ${(pit.hd / N).toFixed(2)} CG ${pit.cg}`);
console.log('팀 승수', wins.join(' '));
