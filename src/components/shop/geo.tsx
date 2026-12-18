/**
 * 브랜드 기하학 요소 — 원 · 사각형 · 삼각형 · 가는 선.
 * 장식은 빈 이미지 자리, 홈 환영 영역, 빈 상태에만 쓴다.
 */

const ACCENT = "#7257E8";

function hash(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 상품 이미지가 없을 때: 상품마다 조금씩 다른 도형 구성 */
export function GeoPlaceholder({ seed, className = "" }: { seed: string; className?: string }) {
  const h = hash(seed || "x");
  const variant = h % 4;
  const rot = (h >> 3) % 4 * 15;
  return (
    <svg
      viewBox="0 0 120 120"
      className={`geo-ph ${className}`}
      aria-hidden
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <pattern id={`g${h}`} width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="0.45" fill="currentColor" opacity="0.22" />
        </pattern>
      </defs>
      <rect width="120" height="120" fill={`url(#g${h})`} />
      <g transform="translate(15 15) scale(0.75)">
      {variant === 0 ? (
        <>
          <circle cx="52" cy="62" r="22" fill="none" stroke="currentColor" strokeWidth="1.25" opacity="0.5" />
          <rect x="62" y="38" width="22" height="22" rx="3" fill={ACCENT} opacity="0.9" transform={`rotate(${rot} 73 49)`} />
          <circle cx="40" cy="84" r="3" fill="currentColor" opacity="0.7" />
        </>
      ) : variant === 1 ? (
        <>
          <path d="M60 34 L84 76 L36 76 Z" fill="none" stroke="currentColor" strokeWidth="1.25" opacity="0.5" />
          <circle cx="72" cy="46" r="9" fill={ACCENT} opacity="0.9" />
          <line x1="30" y1="86" x2="90" y2="86" stroke="currentColor" strokeWidth="1" opacity="0.35" />
        </>
      ) : variant === 2 ? (
        <>
          <rect x="38" y="40" width="40" height="40" rx="4" fill="none" stroke="currentColor" strokeWidth="1.25" opacity="0.5" transform={`rotate(${rot} 58 60)`} />
          <circle cx="58" cy="60" r="8" fill={ACCENT} opacity="0.9" />
          <circle cx="86" cy="36" r="2.5" fill="currentColor" opacity="0.6" />
        </>
      ) : (
        <>
          <circle cx="48" cy="56" r="16" fill={ACCENT} opacity="0.85" />
          <circle cx="68" cy="64" r="20" fill="none" stroke="currentColor" strokeWidth="1.25" opacity="0.5" />
          <path d="M80 30 l6 10 h-12 z" fill="currentColor" opacity="0.55" />
        </>
      )}
      </g>
    </svg>
  );
}

/** 홈 환영 영역 오른쪽의 절제된 도형 구성 */
export function GeoArt() {
  return (
    <svg viewBox="0 0 220 160" className="geo-art" aria-hidden>
      <line x1="0" y1="120" x2="220" y2="120" stroke="currentColor" strokeWidth="1" opacity="0.12" />
      <line x1="150" y1="0" x2="150" y2="160" stroke="currentColor" strokeWidth="1" opacity="0.12" />
      <g className="ga-orbit">
        <circle cx="150" cy="120" r="54" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.18" />
        <circle cx="150" cy="120" r="30" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.25" strokeDasharray="3 5" />
      </g>
      <g className="ga-hover-sq">
        <g className="ga-float-a">
          <rect x="92" y="34" width="34" height="34" rx="6" fill={ACCENT} transform="rotate(12 109 51)" />
        </g>
      </g>
      <g className="ga-hover-dot">
        <g className="ga-float-b">
          <circle cx="176" cy="54" r="11" fill="currentColor" />
        </g>
      </g>
      <g className="ga-hover-tri">
        <path d="M58 104 l14 24 h-28 z" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.5" />
      </g>
      <circle cx="150" cy="120" r="3.5" fill={ACCENT} />
    </svg>
  );
}

/** 작은 상태 도형: 원(가능) · 마름모(주의) · 사각(종료) */
export function GeoStatus({ tone }: { tone: "ok" | "warn" | "off" | "accent" }) {
  return <i className={`geo-status is-${tone}`} aria-hidden />;
}
