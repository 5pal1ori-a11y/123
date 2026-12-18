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
          <div className="g3d-tri" />
        </div>
      </div>
      <div className="g3d-floor" />
    </div>
  );
}

/** 브랜드 로딩 — 원·사각형·삼각형이 차례로 튀어요 */
export function BrandLoader({ label = "불러오는 중" }: { label?: string }) {
  return (
    <div className="brand-loader" role="status" aria-live="polite">
      <span className="bl-shapes" aria-hidden>
        <i className="bl-circle" />
        <i className="bl-square" />
        <i className="bl-tri" />
      </span>
      <span className="bl-label">{label}</span>
    </div>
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
