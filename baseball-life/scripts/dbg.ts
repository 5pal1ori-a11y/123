import { buildUserRatings } from '../src/server/create';
import { Rng } from '../src/engine/rng';
import { generatePlayer, amateurQuality } from '../src/engine/generate';
import { overall, ratingsOnly } from '../src/engine/ratings';
const base = { name: 'a', birthDate: '2008-07-01', heightCm: 182, weightKg: 80, bats: 'R', throwsHand: 'R', position: 'SS', schoolIndex: 0, personality: 'DILIGENT', growthType: 'NORMAL', focus: 0, alloc: {}, seed: 42 } as never;
for (const seed of [1, 2, 3, 42, 99]) {
  const r = buildUserRatings({ ...(base as object), seed } as never);
  console.log(seed, r.ovr.toFixed(1), 'pot', r.ratings.potential.toFixed(0), 'contact', r.ratings.contact.toFixed(0), 'def', r.ratings.defense.toFixed(0));
}
const rng = new Rng(5); const xs: number[] = [];
for (let i = 0; i < 300; i++) { const g = generatePlayer({ rng, age: 18, position: 'SS', quality: amateurQuality(rng, 'HS') }); xs.push(overall(ratingsOnly(g.ratings), 'SS')); }
console.log('HS SS 평균', (xs.reduce((a, b) => a + b) / xs.length).toFixed(1));
