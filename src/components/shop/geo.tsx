import { VoxelCube } from "./brand";
/**
 * 브랜드 기하학 요소 — 원 · 사각형 · 삼각형 · 가는 선.
 * 장식은 빈 이미지 자리, 홈 환영 영역, 빈 상태에만 쓴다.
 */

const ACCENT = "var(--does)";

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
  const variant = h % 3;
  return (
    <span className={`geo-ph vox-ph is-v${variant} ${className}`} aria-hidden>
      <span className="vox-ph-grid" />
      <span className="vox-ph-stack">
        <VoxelCube tone="violet" size={64} className="vp-a" />
        <VoxelCube tone={variant === 1 ? "mint" : "lilac"} size={40} className="vp-b" />
        <VoxelCube tone="ink" size={26} className="vp-c" />
      </span>
      <span className="vox-ph-floor" />
    </span>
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
