"use client";

import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useLayoutEffect, useRef } from "react";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const won = (n: number) => `₩${Math.round(n).toLocaleString("ko-KR")}`;
const plain = (n: number) => Math.round(n).toLocaleString("ko-KR");

export const numberFormats = { won, plain };

/**
 * 숫자 카운트업.
 * - 처음 보일 때만 0(또는 from)에서 실제 값까지 올라가요. intro=false면 바로 실제 값.
 * - 값이 바뀌면 이전 값에서 새 값으로 자연스럽게 이어져요.
 * - 텍스트는 ref로만 갱신해서 프레임마다 리렌더링하지 않아요.
 */
export function AnimatedNumber({
  value,
  format = plain,
  intro = true,
  from = 0,
  duration = 0.9,
  className,
}: {
  value: number;
  format?: (n: number) => string;
  intro?: boolean;
  from?: number;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef<number | null>(null);
  const reduce = useReducedMotion();
  const fmt = useRef(format);
  fmt.current = format;

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const target = Number.isFinite(value) ? value : 0;
    const start = shown.current ?? (intro ? Math.min(from, target) : target);
    if (reduce || start === target) {
      shown.current = target;
      el.textContent = fmt.current(target);
      return;
    }

    el.textContent = fmt.current(start);
    let controls: ReturnType<typeof animate> | null = null;
    const run = () => {
      controls = animate(start, target, {
        duration: shown.current === null ? duration : Math.min(0.6, duration),
        ease: [0.22, 1, 0.36, 1],
        onUpdate: (v) => {
          shown.current = v;
          el.textContent = fmt.current(v);
        },
        onComplete: () => {
          shown.current = target;
          el.textContent = fmt.current(target);
        },
      });
    };

    // 화면에 들어왔을 때 시작
    if (shown.current === null && typeof IntersectionObserver !== "undefined") {
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            io.disconnect();
            run();
          }
        },
        { threshold: 0.2 },
      );
      io.observe(el);
      return () => {
        io.disconnect();
        controls?.stop();
      };
    }
    run();
    return () => controls?.stop();
  }, [value, intro, from, duration, reduce]);

  // 자식 텍스트는 React가 직접 관리하지 않게(innerHTML) 해서 ref 갱신과 충돌하지 않아요.
  return (
    <span
      ref={ref}
      className={`tabular-nums ${className ?? ""}`}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: escapeHtml(format(value)) }}
    />
  );
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
}
