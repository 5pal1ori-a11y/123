import { Rng, clamp } from './rng';
import { GrowthType, Personality, Position, Ratings, RKey, StoredRatings, TRAINABLE, isPitcherPos } from './types';
import { overall } from './ratings';

export type TrainAction = 'BATTING' | 'PITCHING' | 'FIELDING' | 'WEIGHT' | 'RUNNING' | 'REST' | 'REHAB' | 'LESSON';
export type Nutrition = 'BALANCED' | 'PROTEIN' | 'LIGHT';
export interface TrainPlan { action: TrainAction; intensity: 1 | 2 | 3; target?: RKey; nutrition?: Nutrition }

export const ACTION_INFO: Record<TrainAction, { label: string; desc: string; weights: Partial<Record<RKey, number>>; fatigue: [number, number, number]; risk: number }> = {
  BATTING: { label: '타격 훈련', desc: '컨택·파워·선구안을 키웁니다. (타자 중심)', weights: { contact: 0.42, power: 0.3, eye: 0.22, clutch: 0.06 }, fatigue: [8, 14, 22], risk: 1 },
  PITCHING: { label: '투구 훈련', desc: '구속·구위·제구·변화구를 키웁니다. (투수 중심, 야수는 효과 미미)', weights: { velocity: 0.2, stuff: 0.24, command: 0.24, breaking: 0.22, composure: 0.06, pressure: 0.04 }, fatigue: [10, 17, 27], risk: 1.35 },
  FIELDING: { label: '수비 훈련', desc: '수비와 송구를 키웁니다.', weights: { defense: 0.62, arm: 0.3, speed: 0.08 }, fatigue: [7, 12, 19], risk: 0.9 },
  WEIGHT: { label: '웨이트 트레이닝', desc: '파워·구속·체력·내구성. 피로와 부상 위험이 큽니다.', weights: { power: 0.3, velocity: 0.22, stamina: 0.2, durability: 0.18, speed: 0.1 }, fatigue: [10, 18, 29], risk: 1.5 },
  RUNNING: { label: '러닝', desc: '주력과 체력, 내구성을 키웁니다.', weights: { speed: 0.36, stamina: 0.42, durability: 0.22 }, fatigue: [8, 15, 24], risk: 1.2 },
  REST: { label: '휴식', desc: '피로를 크게 회복하고 컨디션을 끌어올립니다. 능력치는 성장하지 않습니다.', weights: {}, fatigue: [0, 0, 0], risk: 0 },
  REHAB: { label: '재활', desc: '부상 회복을 앞당깁니다. 부상이 없으면 가벼운 회복 훈련입니다.', weights: { durability: 0.5, mental: 0.1 }, fatigue: [2, 4, 7], risk: 0.1 },
  LESSON: { label: '개인 레슨', desc: '선택한 능력치를 집중 지도받습니다. (레슨비 30만원)', weights: {}, fatigue: [8, 12, 17], risk: 0.8 },
};
export const LESSON_COST = 30; // 만원

export interface TrainState {
  ratings: StoredRatings;
  age: number;
  position: Position;
  growthType: GrowthType;
  personality: Personality;
  condition: number;
  fatigue: number;
  morale: number;
}

const INTENSITY = { 1: 0.65, 2: 1, 3: 1.32 } as const;
const PHYSICAL: RKey[] = ['power', 'velocity', 'stamina', 'speed', 'durability'];

export function ageGrowthMult(age: number, g: GrowthType): number {
  const a = age + (g === 'EARLY' ? 2 : g === 'LATE' ? -2 : 0);
  if (a <= 19) return 1.35;
  if (a <= 21) return 1.25;
  if (a <= 23) return 1.1;
  if (a <= 26) return 0.95;
  if (a <= 29) return 0.7;
  if (a <= 32) return 0.45;
  return 0.25;
}
export const declineStart = (g: GrowthType) => (g === 'EARLY' ? 29 : g === 'NORMAL' ? 31 : 33);

export function readiness(condition: number, fatigue: number) {
  return clamp(0.55 + condition * 0.005 - Math.max(0, fatigue - 50) * 0.006, 0.3, 1.1);
}

export interface TrainResult {
  delta: Partial<Record<RKey, number>>;
  fatigueDelta: number;
  note: string;
}
export const GAIN = 0.075;

export function trainingGain(st: TrainState, plan: TrainPlan, rng: Rng): TrainResult {
  const info = ACTION_INFO[plan.action];
  const delta: Partial<Record<RKey, number>> = {};
  const inten = INTENSITY[plan.intensity];
  const fatigueDelta = info.fatigue[plan.intensity - 1] * (st.personality === 'CAREFUL' ? 0.93 : 1);
  if (plan.action === 'REST') return { delta, fatigueDelta: 0, note: '충분한 휴식' };
  let weights = info.weights;
  let lessonBoost = 1;
  if (plan.action === 'LESSON') {
    const t = plan.target ?? 'contact';
    weights = { [t]: 0.8, mental: 0.1 };
    lessonBoost = 2.1;
  }
  const pers = (st.personality === 'DILIGENT' ? 1.08 : 1) * (st.personality === 'CAREFUL' ? 0.95 : 1) * (st.personality === 'FREE' ? rng.range(0.8, 1.25) : 1);
  const nut = plan.nutrition ?? 'BALANCED';
  const ready = readiness(st.condition, st.fatigue);
  const gm = 0.6 + (st.ratings.growth / 100) * 0.8;
  const am = ageGrowthMult(st.age, st.growthType);
  for (const k of Object.keys(weights) as RKey[]) {
    const w = weights[k]!;
    const cur = st.ratings[k];
    const cap = st.ratings.caps[k] ?? cur;
    const room = clamp((cap - cur) / 12, 0, 1);
    if (room <= 0) continue;
    const nutMul = PHYSICAL.includes(k) ? (nut === 'PROTEIN' ? 1.15 : nut === 'LIGHT' ? 0.93 : 1) : 1;
    const g = GAIN * w * inten * lessonBoost * pers * ready * gm * am * room * nutMul * rng.range(0.7, 1.3);
    delta[k] = g;
  }
  const note = plan.action === 'LESSON' ? `개인 레슨 — ${plan.target ?? ''}` : info.label;
  return { delta, fatigueDelta, note };
}

export function applyDelta(r: StoredRatings, delta: Partial<Record<RKey, number>>): StoredRatings {
  const out = { ...r, caps: { ...r.caps } };
  for (const k of Object.keys(delta) as RKey[]) {
    const cap = out.caps[k] ?? 99;
    out[k] = clamp(out[k] + (delta[k] ?? 0), 1, Math.min(99, Math.max(cap, out[k])));
  }
  return out;
}

// 하루 끝 회복/컨디션 갱신
export function nextConditionFatigue(
  st: { condition: number; fatigue: number; morale: number; personality: Personality },
  plan: TrainPlan, addedFatigue: number, extraFatigue: number, rng: Rng, injured: boolean,
): { condition: number; fatigue: number; morale: number } {
  const nut = plan.nutrition ?? 'BALANCED';
  const nutRec = nut === 'LIGHT' ? 1.1 : nut === 'PROTEIN' ? 1.04 : 1;
  const persRec = st.personality === 'CAREFUL' ? 1.12 : st.personality === 'OPTIMISTIC' ? 1.06 : 1;
  const base = plan.action === 'REST' ? (plan.intensity === 1 ? 20 : plan.intensity === 2 ? 26 : 30) : plan.action === 'REHAB' ? 12 : 10.5;
  const rec = base * nutRec * persRec * (injured && plan.action !== 'REST' ? 1 : 1);
  const fatigue = clamp(st.fatigue + addedFatigue + extraFatigue - rec, 0, 100);
  const target = 88 - fatigue * 0.55 + (st.morale - 60) * 0.12 + (plan.action === 'REST' ? 6 : 0) + rng.normal(0, 5);
  const condition = clamp(Math.round(0.5 * st.condition + 0.5 * target), 10, 100);
  let morale = st.morale + (60 - st.morale) * 0.03 + (plan.action === 'REST' ? 0.5 : 0);
  if (st.personality === 'OPTIMISTIC') morale += 0.3;
  return { condition, fatigue: Math.round(fatigue * 10) / 10, morale: clamp(morale, 0, 100) };
}

// ───────────────────── 연간 성장/노화 ─────────────────────
export function yearlyDevelopment(r: StoredRatings, age: number, g: GrowthType, pos: Position, rng: Rng, trainingFactor: number): StoredRatings {
  const out: StoredRatings = { ...r, caps: { ...r.caps } };
  const am = ageGrowthMult(age, g);
  const gm = 0.6 + (r.growth / 100) * 0.8;
  const dec = declineStart(g);
  for (const k of TRAINABLE) {
    const cap = out.caps[k] ?? out[k];
    const cur = out[k];
    if (age < dec) {
      const gain = Math.max(0, cap - cur) * 0.085 * am * gm * trainingFactor * rng.range(0.6, 1.4);
      out[k] = clamp(cur + gain, 1, 99);
    }
    if (age >= dec - 1) {
      const yrs = age - (dec - 1);
      const physical = PHYSICAL.includes(k);
      const base = physical ? 0.55 + yrs * 0.38 : 0.12 + yrs * 0.16;
      const dur = 1.2 - out.durability / 220;
      out[k] = clamp(cur - base * dur * rng.range(0.6, 1.4) * (1.1 - trainingFactor * 0.15), 1, 99);
    }
  }
  // 잠재력은 나이가 들수록 실제 능력에 수렴
  out.potential = clamp(Math.max(overall(out, pos), r.potential - (age >= 24 ? 1.2 : 0.2)), 1, 99);
  return out;
}

// ───────────────────── 부상 ─────────────────────
export type BodyPart = 'SHOULDER' | 'ELBOW' | 'WRIST' | 'BACK' | 'HAMSTRING' | 'KNEE' | 'ANKLE';
export const PART_LABEL: Record<BodyPart, string> = { SHOULDER: '어깨', ELBOW: '팔꿈치', WRIST: '손목', BACK: '허리', HAMSTRING: '햄스트링', KNEE: '무릎', ANKLE: '발목' };
export const SEVERITY_LABEL = ['', '경미', '중간', '중증', '수술'];

const PIT_PARTS: [BodyPart, number][] = [['SHOULDER', 28], ['ELBOW', 28], ['WRIST', 4], ['BACK', 12], ['HAMSTRING', 8], ['KNEE', 8], ['ANKLE', 6]];
const BAT_PARTS: [BodyPart, number][] = [['SHOULDER', 11], ['ELBOW', 6], ['WRIST', 15], ['BACK', 18], ['HAMSTRING', 22], ['KNEE', 14], ['ANKLE', 14]];

export interface InjuryRoll { part: BodyPart; severity: 1 | 2 | 3 | 4; days: number; text: string }

export function injuryChance(args: { base: number; fatigue: number; durability: number; age: number; personality: Personality; injuredAlready?: boolean }): number {
  const fat = 1 + Math.pow(Math.max(0, args.fatigue - 25) / 40, 2) * 2.2;
  const dur = 1.35 - args.durability * 0.0065;
  const age = args.age >= 33 ? 1.35 : args.age >= 30 ? 1.15 : 1;
  const pers = args.personality === 'CAREFUL' ? 0.85 : 1;
  return clamp(args.base * fat * dur * age * pers, 0, 0.25);
}

export function rollInjury(rng: Rng, pos: Position, fatigue: number, pitchesBias = 0): InjuryRoll {
  const pitcher = isPitcherPos(pos);
  const tbl = pitcher ? PIT_PARTS : BAT_PARTS;
  const part = rng.weighted(tbl.map((t) => t[0]), tbl.map((t) => t[1] + (pitchesBias > 0 && (t[0] === 'SHOULDER' || t[0] === 'ELBOW') ? 6 : 0)));
  const sev = clamp(rng.weighted([1, 2, 3, 4], [58, 28, 11, 3]) + (fatigue > 70 && rng.chance(0.35) ? 1 : 0), 1, 4) as 1 | 2 | 3 | 4;
  const days = sev === 1 ? rng.int(3, 10) : sev === 2 ? rng.int(14, 35) : sev === 3 ? rng.int(45, 110) : rng.int(150, 330) + (part === 'ELBOW' && pitcher ? 90 : 0);
  const names: Record<BodyPart, string[]> = {
    SHOULDER: ['어깨 근육 염증', '어깨 회전근개 부분 손상', '어깨 관절와순 손상'],
    ELBOW: ['팔꿈치 염증', '팔꿈치 인대 부분 손상', '팔꿈치 내측측부인대 파열'],
    WRIST: ['손목 통증', '손목 인대 염좌', '손목 골절'],
    BACK: ['허리 근육통', '허리 디스크 증상', '허리 추간판 손상'],
    HAMSTRING: ['햄스트링 뭉침', '햄스트링 부분 파열', '햄스트링 완전 파열'],
    KNEE: ['무릎 염좌', '무릎 연골 손상', '무릎 전방십자인대 파열'],
    ANKLE: ['발목 염좌', '발목 인대 손상', '발목 골절'],
  };
  const text = names[part][Math.min(sev, 3) - 1] ?? names[part][2];
  return { part, severity: sev, days, text: sev === 4 ? `${text} — 수술 필요` : text };
}

/** 부상 부위·정도에 따라 막히는 훈련 */
export function blockedActions(part: BodyPart, severity: number): TrainAction[] {
  if (severity >= 3) return ['BATTING', 'PITCHING', 'FIELDING', 'WEIGHT', 'RUNNING', 'LESSON'];
  const base: Record<BodyPart, TrainAction[]> = {
    SHOULDER: ['PITCHING', 'LESSON'], ELBOW: ['PITCHING', 'LESSON'], WRIST: ['BATTING', 'LESSON'],
    BACK: ['WEIGHT', 'LESSON'], HAMSTRING: ['RUNNING', 'FIELDING', 'LESSON'], KNEE: ['RUNNING', 'WEIGHT', 'LESSON'], ANKLE: ['RUNNING', 'FIELDING', 'LESSON'],
  };
  const b = [...base[part]];
  if (severity >= 2) {
    const extra: Record<BodyPart, TrainAction[]> = {
      SHOULDER: ['WEIGHT', 'BATTING', 'FIELDING'], ELBOW: ['WEIGHT', 'BATTING', 'FIELDING'], WRIST: ['PITCHING', 'FIELDING', 'WEIGHT'],
      BACK: ['BATTING', 'PITCHING', 'RUNNING', 'FIELDING'], HAMSTRING: ['WEIGHT'], KNEE: ['FIELDING'], ANKLE: [],
    };
    b.push(...extra[part]);
  }
  return Array.from(new Set(b));
}
