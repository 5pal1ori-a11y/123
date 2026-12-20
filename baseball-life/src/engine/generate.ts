import { Rng, clamp } from './rng';
import { randomName } from './names';
import { overall } from './ratings';
import { Hand, GrowthType, isPitcherPos, Personality, Position, Ratings, RKey, StoredRatings, TRAINABLE } from './types';

type Bias = Partial<Record<RKey, number>>;
export const POS_BIAS: Record<Position, Bias> = {
  C: { eye: 2, speed: -10, defense: 8, arm: 10, mental: 4 },
  '1B': { contact: 2, power: 10, eye: 2, speed: -10, defense: -8, arm: -8 },
  '2B': { contact: 2, power: -6, speed: 4, defense: 6 },
  '3B': { power: 6, speed: -2, defense: 2, arm: 6 },
  SS: { contact: -2, power: -8, eye: -2, speed: 6, defense: 12, arm: 8 },
  LF: { contact: 2, power: 6, defense: -2 },
  CF: { power: -2, speed: 10, defense: 8, arm: 2 },
  RF: { power: 6, arm: 10 },
  SP: { stamina: 10, command: 2, composure: 3 },
  RP: { stamina: -14, velocity: 4, stuff: 3 },
  CP: { stamina: -20, velocity: 8, stuff: 8, pressure: 8 },
};

export interface GenInput {
  rng: Rng;
  age: number;
  position: Position;
  /** 해당 포지션 기준 '전성기 평균 능력' */
  quality: number;
  potential?: number;
  growthType?: GrowthType;
  personality?: Personality;
  spread?: number;
}

export interface GeneratedPlayer {
  name: string;
  heightCm: number;
  weightKg: number;
  bats: Hand;
  throwsHand: 'R' | 'L';
  position: Position;
  personality: Personality;
  growthType: GrowthType;
  ratings: StoredRatings;
}

export function ageDeficit(age: number, growth: GrowthType): number {
  const shift = growth === 'EARLY' ? 1.5 : growth === 'LATE' ? -1.5 : 0;
  const a = age + shift;
  const tbl: [number, number][] = [[17, 18], [18, 16], [19, 14], [20, 11], [21, 8], [22, 6], [23, 4], [24, 2.5], [25, 1.2], [26, 0], [30, 0], [31, 1.5], [32, 3], [33, 4.5], [34, 6], [35, 8], [36, 10.5], [40, 16]];
  if (a <= tbl[0][0]) return tbl[0][1];
  for (let i = 1; i < tbl.length; i++) {
    if (a <= tbl[i][0]) {
      const [x0, y0] = tbl[i - 1];
      const [x1, y1] = tbl[i];
      return y0 + ((y1 - y0) * (a - x0)) / (x1 - x0);
    }
  }
  return 18;
}

const PERSONALITIES: Personality[] = ['DILIGENT', 'COMPETITIVE', 'OPTIMISTIC', 'CAREFUL', 'FREE', 'LEADER'];

export function generatePlayer(inp: GenInput): GeneratedPlayer {
  const { rng, age, position } = inp;
  const growthType = inp.growthType ?? rng.weighted<GrowthType>(['EARLY', 'NORMAL', 'LATE'], [0.25, 0.55, 0.2]);
  const personality = inp.personality ?? rng.pick(PERSONALITIES);
  const pitcher = isPitcherPos(position);
  const q = inp.quality - ageDeficit(age, growthType);
  const sd = inp.spread ?? 8;
  const bias = POS_BIAS[position];
  const r = {} as Ratings;
  const rnd = () => rng.normal(0, sd);
  const hitKeys: RKey[] = ['contact', 'power', 'eye', 'speed', 'defense', 'arm', 'clutch'];
  const pitKeys: RKey[] = ['velocity', 'stuff', 'command', 'breaking', 'stamina', 'composure', 'pressure'];
  // 팀 내 재능의 일관성을 위해 공통 재능 요인 일부 공유
  const talent = rng.normal(0, sd * 0.6);
  for (const k of hitKeys) {
    r[k] = pitcher ? clamp(15 + rng.normal(0, 5) + (k === 'speed' ? 10 : 0) + (k === 'defense' ? 20 : 0) + (k === 'arm' ? 20 : 0), 5, 45) : clamp(q + (bias[k] ?? 0) + talent * 0.5 + rnd(), 10, 99);
  }
  for (const k of pitKeys) {
    r[k] = pitcher ? clamp(q + (bias[k] ?? 0) + talent * 0.5 + rnd(), 10, 99) : clamp(10 + rng.normal(0, 4), 3, 25);
  }
  r.mental = clamp(q + (bias.mental ?? 0) + 4 + rng.normal(0, 10), 15, 99);
  r.durability = clamp(55 + rng.normal(0, 14), 20, 95);
  r.growth = clamp(55 + rng.normal(0, 16), 15, 95);
  if (personality === 'COMPETITIVE') { r.clutch = clamp(r.clutch + 4, 0, 99); r.pressure = clamp(r.pressure + 4, 0, 99); }
  const ovr = overall(r, position);
  const potential = clamp(inp.potential ?? ovr + Math.max(0, ageDeficit(age, growthType)) * 1.1 + rng.normal(3, 5), ovr + 1, 99);
  r.potential = potential;
  const caps: Partial<Record<RKey, number>> = {};
  for (const k of TRAINABLE) {
    const isBat = hitKeys.includes(k);
    const relevant = pitcher ? !isBat || false : isBat || k === 'mental' || k === 'durability';
    if (k === 'mental' || k === 'durability') { caps[k] = clamp(Math.max(r[k] + 4, potential + (k === 'mental' ? 4 : 0) + rng.normal(0, 8)), r[k], 99); continue; }
    caps[k] = relevant ? clamp(Math.max(r[k] + 2, potential + (bias[k] ?? 0) + rng.normal(0, 6)), r[k], 99) : r[k] + 3;
  }
  const hand = rng.chance(0.28) ? 'L' : 'R';
  const bats: Hand = pitcher ? (rng.chance(0.15) ? 'L' : hand === 'L' ? 'L' : 'R') : rng.weighted<Hand>(['R', 'L', 'S'], [0.58, 0.32, 0.1]);
  const h = Math.round(rng.normal(pitcher ? 183 : 179, 5.2));
  const bmi = rng.normal(24.5, 1.8);
  const w = Math.round(bmi * (h / 100) ** 2 + (position === '1B' || position === 'C' ? 5 : 0));
  return {
    name: randomName(rng),
    heightCm: clamp(h, 165, 198),
    weightKg: clamp(w, 62, 120),
    bats,
    throwsHand: pitcher ? hand : rng.chance(0.07) ? 'L' : 'R',
    position,
    personality,
    growthType,
    ratings: { ...r, caps },
  };
}

// 프로 구단 한 팀의 포지션 구성 (1군 28 + 2군 20)
export const PRO_SLOTS: { pos: Position; level: 'ONE' | 'TWO' }[] = [
  ...Array(5).fill({ pos: 'SP', level: 'ONE' }), ...Array(6).fill({ pos: 'RP', level: 'ONE' }), { pos: 'CP', level: 'ONE' },
  { pos: 'C', level: 'ONE' }, { pos: 'C', level: 'ONE' },
  { pos: '1B', level: 'ONE' }, { pos: '1B', level: 'ONE' },
  { pos: '2B', level: 'ONE' }, { pos: '2B', level: 'ONE' }, { pos: '3B', level: 'ONE' }, { pos: '3B', level: 'ONE' },
  { pos: 'SS', level: 'ONE' }, { pos: 'SS', level: 'ONE' }, { pos: 'LF', level: 'ONE' }, { pos: 'LF', level: 'ONE' },
  { pos: 'CF', level: 'ONE' }, { pos: 'CF', level: 'ONE' }, { pos: 'RF', level: 'ONE' }, { pos: 'RF', level: 'ONE' },
  ...Array(5).fill({ pos: 'SP', level: 'TWO' }), ...Array(4).fill({ pos: 'RP', level: 'TWO' }),
  { pos: 'C', level: 'TWO' }, { pos: 'C', level: 'TWO' }, { pos: '1B', level: 'TWO' }, { pos: '2B', level: 'TWO' }, { pos: '3B', level: 'TWO' },
  { pos: 'SS', level: 'TWO' }, { pos: 'LF', level: 'TWO' }, { pos: 'CF', level: 'TWO' }, { pos: 'RF', level: 'TWO' },
];

export function proAge(rng: Rng, level: 'ONE' | 'TWO'): number {
  const t = rng.next();
  if (level === 'TWO') return t < 0.7 ? rng.int(19, 23) : rng.int(24, 29);
  return t < 0.1 ? rng.int(19, 21) : t < 0.38 ? rng.int(22, 25) : t < 0.68 ? rng.int(26, 29) : t < 0.92 ? rng.int(30, 33) : rng.int(34, 38);
}
export function proQuality(rng: Rng, level: 'ONE' | 'TWO'): number {
  return level === 'ONE' ? rng.normal(55, 6.5) : rng.normal(46, 5);
}

/** 아마추어(고교/대학) 선수. 4학년/3학년은 드래프트 대상. */
export function amateurQuality(rng: Rng, kind: 'HS' | 'UNI'): number {
  return kind === 'HS' ? rng.normal(51, 6.5) : rng.normal(54, 6);
}
export const AMATEUR_SLOTS: Position[] = ['SP', 'SP', 'SP', 'RP', 'RP', 'CP', 'C', 'C', '1B', '2B', '2B', '3B', 'SS', 'SS', 'LF', 'CF', 'CF', 'RF'];
