"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { isFestive } from "@/lib/festive";

/** 눈송이 — 위치, 크기, 속도를 고정해 둬서 그릴 때마다 흔들리지 않는다 */
const FLAKES = Array.from({ length: 26 }, (_, i) => ({
  left: (i * 37.7 + 4) % 100,
  size: 5 + ((i * 7) % 5) * 1.6,
  duration: 13 + ((i * 5) % 9) * 1.7,
  delay: -((i * 11.3) % 28),
}));

/** 관리 화면에서는 장식을 뺀다 (자체 눈이 내리는 대림절 달력은 xmas.css 에서 눈만 숨긴다) */
const NO_DECOR = /^\/(s\/[^/]+\/)?(admin|platform-admin|activity)(\/|$)/;

/** 크리스마스 전구 줄과 눈 (켜지는 기간은 lib/festive) */
export function FestiveDecor() {
  const path = usePathname() ?? "/";
  const [on, setOn] = useState(false);
  useEffect(() => setOn(isFestive()), []);
  if (!on || NO_DECOR.test(path)) return null;
  return (
    <>
      <div className="xm-lights" aria-hidden />
      <div className="xm-snow" aria-hidden>
        {FLAKES.map((f, i) => (
          <i
            key={i}
            style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s` }}
          />
        ))}
      </div>
    </>
  );
}
