/** 상태 효과 (포션 효과) — /effect 명령어 · 황금 사과 · 기본 야간 투시 */

export type EffectKey =
  | "speed"
  | "slowness"
  | "haste"
  | "mining_fatigue"
  | "strength"
  | "instant_health"
  | "instant_damage"
  | "jump_boost"
  | "nausea"
  | "regeneration"
  | "resistance"
  | "fire_resistance"
  | "water_breathing"
  | "invisibility"
  | "blindness"
  | "night_vision"
  | "hunger"
  | "weakness"
  | "poison"
  | "wither"
  | "health_boost"
  | "absorption"
  | "saturation"
  | "glowing"
  | "levitation"
  | "luck"
  | "unluck"
  | "slow_falling"
  | "conduit_power"
  | "dolphins_grace"
  | "darkness";

export type EffectDef = { key: EffectKey; name: string; color: string; bad?: boolean; instant?: boolean };

export const EFFECTS: EffectDef[] = [
  { key: "speed", name: "신속", color: "#33ebff" },
  { key: "slowness", name: "구속", color: "#8bafe0", bad: true },
  { key: "haste", name: "성급함", color: "#d9c043" },
  { key: "mining_fatigue", name: "채굴 피로", color: "#4a4217", bad: true },
  { key: "strength", name: "힘", color: "#ffc700" },
  { key: "instant_health", name: "즉시 치유", color: "#f82423", instant: true },
  { key: "instant_damage", name: "즉시 피해", color: "#a9656a", bad: true, instant: true },
  { key: "jump_boost", name: "점프 강화", color: "#fdff84" },
  { key: "nausea", name: "멀미", color: "#551d4a", bad: true },
  { key: "regeneration", name: "재생", color: "#cd5cab" },
  { key: "resistance", name: "저항", color: "#9146f0" },
  { key: "fire_resistance", name: "화염 저항", color: "#ff9900" },
  { key: "water_breathing", name: "수중 호흡", color: "#98dac0" },
  { key: "invisibility", name: "투명화", color: "#f6f6f6" },
  { key: "blindness", name: "실명", color: "#1f1f23", bad: true },
  { key: "night_vision", name: "야간 투시", color: "#c2ff66" },
  { key: "hunger", name: "허기", color: "#587653", bad: true },
  { key: "weakness", name: "나약함", color: "#484d48", bad: true },
  { key: "poison", name: "독", color: "#87a363", bad: true },
  { key: "wither", name: "시듦", color: "#736156", bad: true },
  { key: "health_boost", name: "생명력 강화", color: "#f87d23" },
  { key: "absorption", name: "흡수", color: "#2552a5" },
  { key: "saturation", name: "포화", color: "#f82423", instant: true },
  { key: "glowing", name: "발광", color: "#94a061" },
  { key: "levitation", name: "공중 부양", color: "#ceffff", bad: true },
  { key: "luck", name: "행운", color: "#59c106" },
  { key: "unluck", name: "불운", color: "#c0a44d", bad: true },
  { key: "slow_falling", name: "느린 낙하", color: "#f3cfb9" },
  { key: "conduit_power", name: "전달체의 힘", color: "#1dc2d1" },
  { key: "dolphins_grace", name: "돌고래의 우아함", color: "#88a3be" },
  { key: "darkness", name: "어둠", color: "#292721", bad: true },
];

export const EFFECT = new Map(EFFECTS.map((e) => [e.key, e]));
export const isEffect = (k: string): k is EffectKey => EFFECT.has(k as EffectKey);

/** 활성 효과: 남은 초 (Infinity = 무한), 증폭 (0 = I 단계) */
export type Active = { t: number; amp: number };

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
export const roman = (amp: number) => ROMAN[amp] ?? String(amp + 1);

export function fmtEffectTime(t: number) {
  if (!Number.isFinite(t)) return "∞";
  const s = Math.max(0, Math.ceil(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
