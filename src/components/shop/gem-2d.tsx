"use client";

import { useId } from "react";

/** 다이아 2D 그림 — 면마다 색을 나눠 칠한 평면 보석. 크기에 상관없이 또렷하도록 SVG 로 그린다 */

/** 면 하나하나 (120 x 104 좌표) */
const FACETS: [string, string][] = [
  // 윗면
  ["34,8 60,8 47,36", "#d9fbff"],
  ["60,8 86,8 73,36", "#a6f1fb"],
  ["60,8 73,36 47,36", "#f3feff"],
  ["34,8 47,36 8,36", "#8fe9f6"],
  ["86,8 112,36 73,36", "#5fd3ea"],
  // 아랫면
  ["8,36 47,36 60,98", "#43c6e4"],
  ["47,36 73,36 60,98", "#7fe4f5"],
  ["73,36 112,36 60,98", "#1f9fcb"],
];

export function Gem2D({ size = 132, className, shine = true }: { size?: number; className?: string; shine?: boolean }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 120 104" width={size} height={(size * 104) / 120} className={className} aria-hidden>
      <defs>
        <clipPath id={`${id}c`}>
          <polygon points="34,8 86,8 112,36 60,98 8,36" />
        </clipPath>
        <linearGradient id={`${id}s`} x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {FACETS.map(([points, fill]) => (
        <polygon key={points} points={points} fill={fill} stroke={fill} strokeWidth=".6" strokeLinejoin="round" />
      ))}
      <path d="M34 8 47 36 60 8 73 36 86 8M8 36h104M47 36l13 62 13-62" fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M38 14h12l-6 14z" fill="#fff" opacity=".85" />
      {shine ? (
        <g clipPath={`url(#${id}c)`}>
          <rect className="gem2d-shine" x="-40" y="-10" width="30" height="130" fill={`url(#${id}s)`} transform="skewX(-18)" />
        </g>
      ) : null}
      <polygon points="34,8 86,8 112,36 60,98 8,36" fill="none" stroke="#0b5f86" strokeWidth="3.4" strokeLinejoin="round" />
    </svg>
  );
}

/** 네 갈래 반짝임 */
export function Twinkle({ size = 16, className, style }: { size?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} style={style} aria-hidden>
      <path d="M12 0c1 7.500 4.500 11 12 12-7.500 1-11 4.500-12 12-1-7.500-4.500-11-12-12C7.500 11 11 7.500 12 0z" fill="currentColor" />
    </svg>
  );
}

const CRACKS = ["M70 22 82 46 74 62 88 82", "M88 82 104 90 112 112", "M74 62 52 70 40 62", "M88 82 78 104 86 128", "M104 90 126 78 140 84", "M52 70 44 92 28 98", "M78 104 58 116 52 134", "M112 112 128 124"];

/** 캐기 전 원석 — 바위 속에 보석이 박혀 있고, 캘수록 금이 가며 빛이 샌다 */
export function OreRock2D({ progress, size = 188 }: { progress: number; size?: number }) {
  const open = Math.ceil(progress * CRACKS.length);
  return (
    <svg viewBox="0 0 168 152" width={size} height={(size * 152) / 168} aria-hidden>
      <polygon points="46,12 104,8 144,36 158,88 134,132 74,144 24,126 8,76 20,34" fill="#5b6b80" />
      <polygon points="46,12 104,8 92,40 52,46" fill="#8fa0b6" />
      <polygon points="104,8 144,36 120,62 92,40" fill="#74859c" />
      <polygon points="20,34 46,12 52,46 30,72 8,76" fill="#7d8ea5" />
      <polygon points="144,36 158,88 128,96 120,62" fill="#56667b" />
      <polygon points="8,76 30,72 44,108 24,126" fill="#64748a" />
      <polygon points="24,126 44,108 84,118 74,144" fill="#48566a" />
      <polygon points="74,144 84,118 128,96 134,132" fill="#3f4c5f" />
      <polygon points="128,96 158,88 134,132" fill="#374355" />
      {/* 박혀 있는 보석들 */}
      <g stroke="#0b5f86" strokeWidth="2.400" strokeLinejoin="round">
        <polygon points="66,58 82,46 102,54 104,76 88,90 68,80" fill="#58d3ec" />
        <polygon points="30,86 42,82 48,94 38,102" fill="#7fe4f5" />
        <polygon points="116,102 130,100 130,114 118,116" fill="#36b4d8" />
        <polygon points="114,34 126,38 122,50 112,46" fill="#8fe9f6" />
      </g>
      <polygon points="66,58 82,46 84,64" fill="#e6fdff" />
      <polygon points="82,46 102,54 84,64" fill="#b4f4fc" />
      <polygon points="102,54 104,76 84,64" fill="#36b4d8" />
      <polygon points="104,76 88,90 84,64" fill="#1f9fcb" />
      <polygon points="66,58 84,64 68,80" fill="#8fe9f6" />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {CRACKS.slice(0, open).map((d) => (
          <g key={d}>
            <path d={d} stroke="#1b2533" strokeWidth="5" />
            <path d={d} stroke="#c9f8ff" strokeWidth="1.800" />
          </g>
        ))}
      </g>
      <polygon points="46,12 104,8 144,36 158,88 134,132 74,144 24,126 8,76 20,34" fill="none" stroke="#1b2533" strokeWidth="4" strokeLinejoin="round" />
    </svg>
  );
}

export function Pickaxe2D({ size = 92 }: { size?: number }) {
  return (
    <svg viewBox="0 0 96 96" width={size} height={size} aria-hidden>
      <path d="M14 86 62 34" stroke="#3b2413" strokeWidth="13" strokeLinecap="round" />
      <path d="M14 86 62 34" stroke="#a9693a" strokeWidth="7.500" strokeLinecap="round" />
      <path d="M15 83 60 34" stroke="#d39a63" strokeWidth="2" strokeLinecap="round" />
      <path d="M24 14c24-8 46 0 56 12s14 32 8 52c-6-16-12-26-24-36S40 22 24 14z" fill="#58d3ec" stroke="#0b5f86" strokeWidth="4" strokeLinejoin="round" />
      <path d="M32 14c20-3 34 3 43 13 6 7 9 15 10 25-7-11-13-18-23-25S44 17 32 14z" fill="#c9f8ff" />
    </svg>
  );
}

/** 깨질 때 튀는 조각 */
export const SHARDS = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2;
  const far = 74 + ((i * 37) % 52);
  return {
    x: Math.cos(a) * far,
    y: Math.sin(a) * far * 0.8 - 26,
    r: ((i * 83) % 360) - 180,
    s: 12 + ((i * 5) % 12),
    fill: i % 3 === 0 ? "#7fe4f5" : i % 3 === 1 ? "#64748a" : "#8fa0b6",
    points: i % 2 ? "2,3 17,0 20,14 8,20" : "0,8 11,0 20,11 9,20",
  };
});
