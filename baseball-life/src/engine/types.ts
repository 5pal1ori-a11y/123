export type Position = 'SP' | 'RP' | 'CP' | 'C' | '1B' | '2B' | '3B' | 'SS' | 'LF' | 'CF' | 'RF';
export type Hand = 'R' | 'L' | 'S';

export const POSITIONS: Position[] = ['SP', 'RP', 'CP', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
export const POSITION_LABEL: Record<Position, string> = {
  SP: '선발투수', RP: '중간계투', CP: '마무리투수', C: '포수', '1B': '1루수', '2B': '2루수',
  '3B': '3루수', SS: '유격수', LF: '좌익수', CF: '중견수', RF: '우익수',
};
export const POSITION_SHORT: Record<Position, string> = {
  SP: '선발', RP: '중계', CP: '마무리', C: '포수', '1B': '1루', '2B': '2루', '3B': '3루', SS: '유격', LF: '좌익', CF: '중견', RF: '우익',
};
export const isPitcherPos = (p: Position) => p === 'SP' || p === 'RP' || p === 'CP';
export const FIELD_POSITIONS: Position[] = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];

// 모든 선수는 모든 능력치 키를 가진다(투수의 타격, 야수의 투구는 낮은 값).
export interface Ratings {
  contact: number; // 컨택
  power: number; // 파워
  eye: number; // 선구안
  speed: number; // 주력
  defense: number; // 수비
  arm: number; // 송구
  clutch: number; // 클러치
  velocity: number; // 구속
  stuff: number; // 구위
  command: number; // 제구
  breaking: number; // 변화구
  stamina: number; // 체력
  composure: number; // 경기 운영
  pressure: number; // 위기관리
  mental: number; // 멘탈
  durability: number; // 부상 내구성
  potential: number; // 잠재력
  growth: number; // 성장 속도
}
export type RKey = keyof Ratings;

export const RATING_LABEL: Record<RKey, string> = {
  contact: '컨택', power: '파워', eye: '선구안', speed: '주력', defense: '수비', arm: '송구', clutch: '클러치',
  velocity: '구속', stuff: '구위', command: '제구', breaking: '변화구', stamina: '체력', composure: '경기 운영',
  pressure: '위기관리', mental: '멘탈', durability: '내구성', potential: '잠재력', growth: '성장 속도',
};
export const BAT_KEYS: RKey[] = ['contact', 'power', 'eye', 'speed', 'defense', 'arm', 'clutch'];
export const PIT_KEYS: RKey[] = ['velocity', 'stuff', 'command', 'breaking', 'stamina', 'composure', 'pressure'];
export const COMMON_KEYS: RKey[] = ['mental', 'durability'];
// 성장 대상(잠재력/성장속도 제외)
export const TRAINABLE: RKey[] = [...BAT_KEYS, ...PIT_KEYS, ...COMMON_KEYS];

export type GrowthType = 'EARLY' | 'NORMAL' | 'LATE';
export const GROWTH_LABEL: Record<GrowthType, string> = { EARLY: '조숙형', NORMAL: '보통형', LATE: '대기만성형' };

export type Personality = 'DILIGENT' | 'COMPETITIVE' | 'OPTIMISTIC' | 'CAREFUL' | 'FREE' | 'LEADER';
export const PERSONALITY_LABEL: Record<Personality, string> = {
  DILIGENT: '성실형', COMPETITIVE: '승부사형', OPTIMISTIC: '낙천형', CAREFUL: '신중형', FREE: '자유분방형', LEADER: '리더형',
};
export const PERSONALITY_DESC: Record<Personality, string> = {
  DILIGENT: '훈련 효율 +8%, 감독 신뢰를 천천히 꾸준히 쌓는다.',
  COMPETITIVE: '클러치·위기관리 +4, 슬럼프에 약하다.',
  OPTIMISTIC: '컨디션 회복이 빠르고 슬럼프에서 쉽게 벗어난다.',
  CAREFUL: '부상 확률 -15%, 피로 회복이 빠르다. 대신 성장 폭이 다소 작다.',
  FREE: '성장 편차가 크고 언론·팬 이벤트가 잦다.',
  LEADER: '감독 신뢰도 상승이 빠르고 팀 분위기에 강하다.',
};

// DB에 저장되는 능력치 JSON: 능력치 + 키별 성장 한계
export type StoredRatings = Ratings & { caps: Partial<Record<RKey, number>> };

export interface BatLine {
  g: number; pa: number; ab: number; h: number; d2: number; d3: number; hr: number; rbi: number; r: number;
  bb: number; hbp: number; so: number; sb: number; cs: number; sf: number; sh: number; gidp: number; e: number;
}
export interface PitLine {
  g: number; gs: number; w: number; l: number; sv: number; hd: number; outs: number; h: number; r: number; er: number;
  bb: number; hbp: number; so: number; hr: number; bf: number; np: number; cg: number;
}
export const emptyBat = (): BatLine => ({ g: 0, pa: 0, ab: 0, h: 0, d2: 0, d3: 0, hr: 0, rbi: 0, r: 0, bb: 0, hbp: 0, so: 0, sb: 0, cs: 0, sf: 0, sh: 0, gidp: 0, e: 0 });
export const emptyPit = (): PitLine => ({ g: 0, gs: 0, w: 0, l: 0, sv: 0, hd: 0, outs: 0, h: 0, r: 0, er: 0, bb: 0, hbp: 0, so: 0, hr: 0, bf: 0, np: 0, cg: 0 });

export function addInto<T extends object>(target: T, src: Partial<T>): T {
  for (const k of Object.keys(src) as (keyof T)[]) {
    const v = src[k];
    if (typeof v === 'number') (target as Record<keyof T, number>)[k] = ((target[k] as unknown as number) || 0) + v;
  }
  return target;
}

// ---- 파생 기록 ----
export const fmt3 = (v: number) => (Number.isFinite(v) ? v.toFixed(3).replace(/^0\./, '.') : '.000');
export const avg = (b: BatLine) => (b.ab > 0 ? b.h / b.ab : 0);
export const obp = (b: BatLine) => {
  const d = b.ab + b.bb + b.hbp + b.sf;
  return d > 0 ? (b.h + b.bb + b.hbp) / d : 0;
};
export const slg = (b: BatLine) => {
  if (b.ab === 0) return 0;
  const tb = b.h + b.d2 + 2 * b.d3 + 3 * b.hr;
  return tb / b.ab;
};
export const ops = (b: BatLine) => obp(b) + slg(b);
export const innings = (outs: number) => `${Math.floor(outs / 3)}${outs % 3 ? ' ' + (outs % 3) + '/3' : ''}`;
export const era = (p: PitLine) => (p.outs > 0 ? (p.er * 27) / p.outs : p.er > 0 ? 99.99 : 0);
export const whip = (p: PitLine) => (p.outs > 0 ? ((p.h + p.bb) * 3) / p.outs : 0);
