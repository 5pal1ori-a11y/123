"use client";

import { useRef } from "react";

/**
 * DOES 브랜드 3D 오브젝트 — CSS 3D로 천천히 도는 큐브 + 궤도 링 + 작은 구.
 * 마우스를 올리면 커서 쪽으로 살짝 기울어요(transform만 사용, 리렌더 없음).
 */
export function Geo3D({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const raf = useRef(0);

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse") return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      el.style.setProperty("--tx", `${(-y * 14).toFixed(2)}deg`);
      el.style.setProperty("--ty", `${(x * 18).toFixed(2)}deg`);
    });
  }
  function onLeave() {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--tx", "0deg");
    el.style.setProperty("--ty", "0deg");
  }

  return (
    <div ref={ref} className={`g3d ${className}`} aria-hidden onPointerMove={onMove} onPointerLeave={onLeave}>
      <div className="g3d-glow" />
      <div className="g3d-stage">
        <div className="g3d-tilt">
          <div className="g3d-ring" />
          <div className="g3d-cube">
            <i className="f1" />
            <i className="f2" />
            <i className="f3" />
            <i className="f4" />
            <i className="f5" />
            <i className="f6" />
          </div>
          <div className="g3d-orb" />
        </div>
      </div>
      <VoxelCube tone="mint" size={26} className="g3d-vox is-a" />
      <VoxelCube tone="lilac" size={18} className="g3d-vox is-b" />
      <VoxelCube tone="ink" size={14} className="g3d-vox is-c" />
      <div className="g3d-floor" />
    </div>
  );
}

const VOXEL_TONES = {
  violet: ["var(--vx-a1)", "var(--vx-a2)", "var(--vx-a3)"],
  ink: ["#5a5a66", "#2a2a33", "#16161c"],
  mint: ["#8fe6c8", "#20b989", "#138763"],
  lilac: ["var(--vx-b1)", "var(--vx-b2)", "var(--vx-b3)"],
} as const;
export type VoxelTone = keyof typeof VOXEL_TONES;

/**
 * 아이소메트릭 복셀 큐브 — 윗면 · 왼면 · 오른면 3톤 + 4×4 픽셀 결.
 * 마인크래프트 블록 느낌의 DOES 브랜드 기본 도형.
 */
export function VoxelCube({ tone = "violet", size = 40, className = "" }: { tone?: VoxelTone; size?: number; className?: string }) {
  const [top, left, right] = VOXEL_TONES[tone];
  // 단위 큐브: 폭 2, 높이 2.3 (아이소메트릭)
  return (
    <svg viewBox="0 0 100 115" width={size} height={size * 1.15} className={`voxel ${className}`} aria-hidden>
      <path d="M50 0 L100 28.75 L50 57.5 L0 28.75 Z" fill={top} />
      <path d="M0 28.75 L50 57.5 L50 115 L0 86.25 Z" fill={left} />
      <path d="M100 28.75 L50 57.5 L50 115 L100 86.25 Z" fill={right} />
      <g stroke="#fff" strokeOpacity="0.16" strokeWidth="1" fill="none">
        <path d="M12.5 21.6 L62.5 50.3 M25 14.4 L75 43.1 M37.5 7.2 L87.5 35.9" />
        <path d="M37.5 50.3 L87.5 21.6 M25 43.1 L75 14.4 M12.5 35.9 L62.5 7.2" />
        <path d="M0 43.1 L50 71.9 M0 57.5 L50 86.25 M0 71.9 L50 100.6 M12.5 36 L12.5 93.4 M25 43.1 L25 100.6 M37.5 50.3 L37.5 107.8" />
        <path d="M100 43.1 L50 71.9 M100 57.5 L50 86.25 M100 71.9 L50 100.6 M87.5 36 L87.5 93.4 M75 43.1 L75 100.6 M62.5 50.3 L62.5 107.8" />
      </g>
      <path d="M50 0 L100 28.75 L50 57.5 L0 28.75 Z" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.2" />
    </svg>
  );
}

/** 브랜드 로딩 — 복셀 큐브 세 개가 차례로 튀어요 */
export function BrandLoader({ label = "불러오는 중" }: { label?: string }) {
  return (
    <div className="brand-loader" role="status" aria-live="polite">
      <span className="bl-voxels" aria-hidden>
        <VoxelCube tone="violet" size={22} />
        <VoxelCube tone="ink" size={22} />
        <VoxelCube tone="mint" size={22} />
      </span>
      <span className="bl-label">{label}</span>
    </div>
  );
}

/** 빈 화면 일러스트 — 쌓인 복셀 + 궤도 */
export function EmptyVoxels() {
  return (
    <span className="empty-voxels" aria-hidden>
      <span className="ev-orbit" />
      <VoxelCube tone="lilac" size={34} className="ev-a" />
      <VoxelCube tone="violet" size={30} className="ev-b" />
      <VoxelCube tone="ink" size={18} className="ev-c" />
    </span>
  );
}

/** 상태 표시 — 점이 숨쉬듯 빛나는 작은 상태 칩 */
export function StatusPill({
  tone = "ok",
  children,
}: {
  tone?: "ok" | "wait" | "bad" | "idle" | "accent";
  children: React.ReactNode;
}) {
  return (
    <span className={`status-pill is-${tone}`}>
      <i aria-hidden />
      {children}
    </span>
  );
}
