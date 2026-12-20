import { Rng } from '../src/engine/rng';
import { generatePlayer, amateurQuality } from '../src/engine/generate';
import { ratingsOnly, overall } from '../src/engine/ratings';
import { applyDelta, nextConditionFatigue, trainingGain, yearlyDevelopment, TrainPlan, ACTION_INFO } from '../src/engine/progression';
import { StoredRatings } from '../src/engine/types';

// 18세 고교 유망주가 주 5일 훈련/2일 휴식 패턴으로 몇 년을 보내는지 확인
const rng = new Rng(7);
for (const [label, pos, schedule] of [
  ['타자(균형)', 'SS', ['BATTING', 'BATTING', 'FIELDING', 'WEIGHT', 'RUNNING', 'REST', 'REST']],
  ['타자(타격집중)', 'LF', ['BATTING', 'BATTING', 'BATTING', 'WEIGHT', 'BATTING', 'REST', 'REST']],
  ['투수(균형)', 'SP', ['PITCHING', 'PITCHING', 'WEIGHT', 'RUNNING', 'PITCHING', 'REST', 'REST']],
  ['나태(훈련없음)', 'SS', ['REST', 'REST', 'REST', 'REST', 'REST', 'REST', 'REST']],
] as const) {
  const res: number[][] = [];
  for (let trial = 0; trial < 60; trial++) {
    const g = generatePlayer({ rng, age: 18, position: pos, quality: amateurQuality(rng, 'HS') + 3 });
    let r: StoredRatings = g.ratings;
    let cond = 80, fat = 10, morale = 60;
    const row = [overall(ratingsOnly(r), pos)];
    for (let year = 0; year < 8; year++) {
      const age = 18 + year;
      for (let d = 0; d < 365; d++) {
        const action = schedule[d % 7];
        const plan: TrainPlan = { action, intensity: 2 };
        const t = trainingGain({ ratings: r, age, position: pos, growthType: g.growthType, personality: g.personality, condition: cond, fatigue: fat, morale }, plan, rng);
        r = applyDelta(r, t.delta);
        const n = nextConditionFatigue({ condition: cond, fatigue: fat, morale, personality: g.personality }, plan, t.fatigueDelta, 0, rng, false);
        cond = n.condition; fat = n.fatigue; morale = n.morale;
      }
      r = yearlyDevelopment(r, age + 1, g.growthType, pos, rng, label.startsWith('나태') ? 0.4 : 0.9);
      row.push(overall(ratingsOnly(r), pos));
    }
    res.push(row);
  }
  const avg = res[0].map((_, i) => res.reduce((a, r) => a + r[i], 0) / res.length);
  console.log(label.padEnd(10), avg.map((v) => v.toFixed(1)).join(' → '), ' (최대', Math.max(...res.map((r) => r[8])).toFixed(1) + ')');
}
void ACTION_INFO;
