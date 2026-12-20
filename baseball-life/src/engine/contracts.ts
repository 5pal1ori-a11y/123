import { clamp } from './rng';

export const MIN_SALARY = 3000; // 만원 (3천만원)
export function marketSalary(ovr: number, age: number, perf = 0): number {
  const v = ovr + perf - (age >= 35 ? 4 : age >= 33 ? 2 : 0);
  const s = MIN_SALARY * Math.exp((v - 44) * 0.13);
  return clamp(Math.round(s / 100) * 100, MIN_SALARY, 400000);
}
/** 신인 계약금(만원): 지명 순번이 빠를수록 크다 */
export function rookieBonus(round: number, pickInRound: number): number {
  const overall = (round - 1) * 10 + pickInRound;
  if (overall <= 10) return Math.round((30000 - (overall - 1) * 2200) / 100) * 100;
  if (overall <= 30) return Math.round((9000 - (overall - 11) * 250) / 100) * 100;
  return Math.max(2000, Math.round((4000 - (overall - 31) * 30) / 100) * 100);
}
export const fmtWon = (manwon: number) => {
  if (manwon >= 10000) {
    const eok = manwon / 10000;
    return `${Number.isInteger(eok) ? eok : eok.toFixed(1)}억원`;
  }
  return `${manwon.toLocaleString()}만원`;
};
