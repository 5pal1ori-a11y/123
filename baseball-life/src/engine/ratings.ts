import { clamp } from './rng';
import { isPitcherPos, Position, Ratings, RKey, StoredRatings, TRAINABLE } from './types';

type W = Partial<Record<RKey, number>>;
const norm = (w: W): W => {
  const s = Object.values(w).reduce((a, b) => a + (b ?? 0), 0);
  const out: W = {};
  for (const k of Object.keys(w) as RKey[]) out[k] = (w[k] ?? 0) / s;
  return out;
};

const HIT_W: Record<string, W> = {
  DEFAULT: norm({ contact: 0.26, power: 0.22, eye: 0.12, speed: 0.08, defense: 0.16, arm: 0.07, clutch: 0.05, mental: 0.04 }),
  C: norm({ contact: 0.2, power: 0.14, eye: 0.1, speed: 0.02, defense: 0.26, arm: 0.14, clutch: 0.06, mental: 0.08 }),
  '1B': norm({ contact: 0.3, power: 0.3, eye: 0.14, speed: 0.04, defense: 0.1, arm: 0.02, clutch: 0.06, mental: 0.04 }),
  SS: norm({ contact: 0.2, power: 0.12, eye: 0.1, speed: 0.1, defense: 0.26, arm: 0.12, clutch: 0.05, mental: 0.05 }),
  '2B': norm({ contact: 0.22, power: 0.14, eye: 0.1, speed: 0.1, defense: 0.22, arm: 0.08, clutch: 0.06, mental: 0.08 }),
  CF: norm({ contact: 0.22, power: 0.14, eye: 0.1, speed: 0.16, defense: 0.2, arm: 0.08, clutch: 0.05, mental: 0.05 }),
};
const PIT_W: Record<string, W> = {
  SP: norm({ velocity: 0.15, stuff: 0.2, command: 0.18, breaking: 0.15, stamina: 0.14, composure: 0.08, pressure: 0.06, mental: 0.04 }),
  RP: norm({ velocity: 0.2, stuff: 0.24, command: 0.17, breaking: 0.16, stamina: 0.04, composure: 0.06, pressure: 0.09, mental: 0.04 }),
};

function weighted(r: Ratings, w: W): number {
  let s = 0;
  for (const k of Object.keys(w) as RKey[]) s += r[k] * (w[k] ?? 0);
  return s;
}

export function overall(r: Ratings, pos: Position): number {
  if (isPitcherPos(pos)) return weighted(r, pos === 'SP' ? PIT_W.SP : PIT_W.RP);
  return weighted(r, HIT_W[pos] ?? HIT_W.DEFAULT);
}
// 타석 기여도(수비 제외)
export const batValue = (r: Ratings) => r.contact * 0.38 + r.power * 0.32 + r.eye * 0.18 + r.speed * 0.07 + r.clutch * 0.05;

export const velocityKmh = (v: number) => Math.round(126 + v * 0.32);

export interface FormState {
  condition: number; // 0~100 높을수록 좋음
  fatigue: number; // 0~100 높을수록 나쁨
  returning?: number; // 부상 복귀 직후 페널티 0~0.2
  slump?: number; // 슬럼프 페널티 0~0.1 (타격/투구 전반)
}
export function formMultiplier(f: FormState): number {
  const m = 0.88 + f.condition * 0.0014 - Math.max(0, f.fatigue - 35) * 0.003 - (f.returning ?? 0) - (f.slump ?? 0);
  return clamp(m, 0.68, 1.03);
}
const NO_SCALE: RKey[] = ['potential', 'growth', 'durability', 'mental'];
export function effectiveRatings(r: Ratings, f: FormState): Ratings {
  const m = formMultiplier(f);
  const out = { ...r };
  for (const k of TRAINABLE) if (!NO_SCALE.includes(k)) out[k] = r[k] * m;
  return out;
}

export function ratingsOnly(s: StoredRatings): Ratings {
  const { caps: _c, ...r } = s;
  void _c;
  return r;
}

export function grade(v: number): string {
  if (v >= 90) return 'S';
  if (v >= 80) return 'A+';
  if (v >= 72) return 'A';
  if (v >= 65) return 'B+';
  if (v >= 58) return 'B';
  if (v >= 50) return 'C+';
  if (v >= 42) return 'C';
  if (v >= 34) return 'D+';
  if (v >= 26) return 'D';
  return 'E';
}

export function ageOn(birth: Date, on: Date): number {
  let a = on.getUTCFullYear() - birth.getUTCFullYear();
  const m = on.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && on.getUTCDate() < birth.getUTCDate())) a--;
  return a;
}
