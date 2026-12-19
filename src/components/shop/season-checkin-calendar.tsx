"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Noto_Serif_KR } from "next/font/google";
import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import { shopHeaders } from "@/lib/shop-client";
import { shopPath, useShopBase } from "@/lib/shop-nav";

const serif = Noto_Serif_KR({ weight: ["500", "700"], display: "swap", preload: false, variable: "--font-serif-kr" });

type Season = {
  kind: "newyear" | "seollal";
  id: string;
  title: string;
  days: string[];
  bonusDate: string;
  enabled: boolean;
  today: string;
  rewards: number[];
  checked: Record<string, number>;
};

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

function label(iso: string) {
  const t = new Date(`${iso}T00:00:00Z`);
  return { md: `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일`, dow: WEEK[t.getUTCDay()]!, day: t.getUTCDate(), month: t.getUTCMonth() + 1 };
}

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

/** 뒤에서 조용히 터지는 폭죽 (새해) */
function Fireworks() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = 0;
    let h = 0;
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const COLORS = ["#F6D58E", "#FFE9B8", "#F3A6B5", "#B9D4FF", "#FFFFFF"];
    type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string };
    type Rocket = { x: number; y: number; vy: number; targetY: number; color: string };
    const sparks: Spark[] = [];
    const rockets: Rocket[] = [];
    let raf = 0;
    let last = performance.now();
    let nextLaunch = 300;

    const burst = (x: number, y: number, color: string) => {
      const n = 46 + Math.floor(Math.random() * 24);
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n + Math.random() * 0.1;
        const sp = (1.4 + Math.random() * 2.2) * Math.max(1, Math.min(2, w / 700));
        sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 60 + Math.random() * 40, color });
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      nextLaunch -= dt;
      if (nextLaunch <= 0 && !document.hidden) {
        rockets.push({
          x: w * (0.12 + Math.random() * 0.76),
          y: h + 10,
          vy: -(5.5 + Math.random() * 2.5),
          targetY: h * (0.12 + Math.random() * 0.33),
          color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
        });
        nextLaunch = 900 + Math.random() * 1300;
      }
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      const k = dt / 16.7;
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i]!;
        r.y += r.vy * k;
        ctx.fillStyle = "rgba(255,236,200,0.8)";
        ctx.fillRect(r.x, r.y, 1.6, Math.abs(r.vy) * k + 3);
        if (r.y <= r.targetY) {
          burst(r.x, r.y, r.color);
          rockets.splice(i, 1);
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]!;
        s.life += k;
        s.vx *= 0.985;
        s.vy = s.vy * 0.985 + 0.035 * k;
        s.x += s.vx * k;
        s.y += s.vy * k;
        const a = Math.max(0, 1 - s.life / s.max);
        if (a <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = a;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);
  return <canvas ref={ref} className="sck-fireworks" aria-hidden />;
}

/** 천천히 떠오르는 등불 (설날) */
function Lanterns() {
  return (
    <div className="sck-lanterns" aria-hidden>
      {Array.from({ length: 14 }).map((_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 61 + 9) % 100}%`,
            animationDelay: `${-(i % 7) * 2.4}s`,
            animationDuration: `${16 + (i % 5) * 3}s`,
            transform: `scale(${0.6 + (i % 4) * 0.18})`,
          }}
        />
      ))}
    </div>
  );
}

/**
 * 새해 · 설날 출석 달력 — 7일 동안 매일 그날의 칸을 열고 잔액 충전을 받아요.
 * 첫 화면(landing)과 메뉴 탭(tab)이 같이 써요.
 */
export function SeasonCheckinCalendar({
  shopSlug,
  variant,
  onPointsChange,
}: {
  shopSlug: string;
  variant: "landing" | "tab";
  onPointsChange?: (balance: number) => void;
}) {
  const base = useShopBase();
  const [data, setData] = useState<{ season: Season | null; loggedIn: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/season", { credentials: "include", headers: shopHeaders(shopSlug, false), cache: "no-store" });
    if (res.ok) setData((await res.json()) as { season: Season | null; loggedIn: boolean });
    else setData({ season: null, loggedIn: false });
  }, [shopSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  async function checkin(date: string) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/season", {
        method: "POST",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({ date }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        error?: string;
        amount?: number;
        already?: boolean;
        checked?: Record<string, number>;
        balance?: number | null;
      };
      if (!res.ok) {
        setNotice({ ok: false, text: d.error ?? "출석하지 못했어요. 잠시 뒤에 다시 시도해 주세요." });
        return;
      }
      setData((cur) =>
        cur?.season ? { ...cur, season: { ...cur.season, checked: d.checked ?? { ...cur.season.checked, [date]: d.amount ?? 0 } } } : cur,
      );
      if (d.balance != null) onPointsChange?.(d.balance);
      setNotice({
        ok: true,
        text: d.already ? "오늘은 이미 출석했어요." : `출석했어요. 잔액에 ${won(d.amount ?? 0)}이 충전되었어요.`,
      });
    } finally {
      setBusy(false);
    }
  }

  const season = data?.season ?? null;
  const kind = season?.kind ?? "newyear";
  const isNY = kind === "newyear";
  const checkedCount = season ? Object.keys(season.checked).length : 0;
  const year = season ? Number(season.days[0]!.slice(0, 4)) : new Date().getFullYear();
  const first = season ? label(season.days[0]!) : null;
  const lastL = season ? label(season.days[season.days.length - 1]!) : null;

  return (
    <div className={`avx sck sck-${kind} avx-${variant} ${serif.variable}`}>
      {isNY ? <Fireworks /> : <Lanterns />}

      <section className="avx-hero">
        <p className="avx-eyebrow">
          <span />
          {first && lastL ? `${year}년 ${first.md}부터 ${lastL.md}까지` : `${year}년`}
          <span />
        </p>
        <h1 className="avx-serif">{isNY ? "새해 달력" : "설날 출석 달력"}</h1>
        <p className="avx-lead">
          {isNY ? (
            <>
              새해 복 많이 받으세요.{" "}
              <br />
              일주일 동안 매일 한 칸씩 출석하고 잔액 충전을 받아 가세요. 새해 첫날에는 더 넉넉히 넣어 드려요.
            </>
          ) : (
            <>
              설 연휴 앞뒤 일주일 동안 매일 출석하고 잔액 충전을 받아 가세요.{" "}
              <br />
              설날 당일에는 세뱃돈을 넉넉히 넣어 드려요. 새해 복 많이 받으세요.
            </>
          )}
        </p>
        {season ? (
          <div className="avx-meter" aria-label={`출석 ${checkedCount}일, 전체 ${season.days.length}일`}>
            <span className="avx-serif">{checkedCount}</span>
            <i />
            <span className="avx-serif">{season.days.length}</span>
            <small>출석한 날</small>
          </div>
        ) : null}
      </section>

      {data && !season ? (
        <div className="avx-status is-info">
          <p>지금은 출석 달력 기간이 아니에요. 새해 첫 주와 설 연휴 앞뒤 일주일에 열려요.</p>
        </div>
      ) : season && !season.enabled ? (
        <div className="avx-status is-info">
          <p>지금은 출석 달력을 잠시 쉬고 있어요.</p>
        </div>
      ) : data && !data.loggedIn ? (
        <div className="avx-status is-info">
          <p>로그인하시면 출석하고 잔액 충전을 받을 수 있어요.</p>
          <Link href={shopPath(base, "/dashboard?tab=holiday")} className="avx-status-btn">
            로그인하기
          </Link>
        </div>
      ) : null}

      <AnimatePresence>
        {notice ? (
          <motion.div className={`avx-notice ${notice.ok ? "" : "is-err"}`} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <p>{notice.text}</p>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {season ? (
        <div className="sck-grid">
          {season.days.map((date, i) => {
            const l = label(date);
            const got = season.checked[date];
            const isToday = date === season.today;
            const missed = date < season.today;
            const canCheck = Boolean(season.enabled && data?.loggedIn && isToday && got === undefined);
            const isBonus = date === season.bonusDate;
            const state = got !== undefined ? "done" : isToday ? "today" : missed ? "missed" : "future";
            return (
              <motion.button
                key={date}
                type="button"
                className={`sck-day is-${state} ${isBonus ? "is-bonus" : ""} ${canCheck ? "can-open" : ""}`}
                disabled={!canCheck || busy}
                onClick={() => void checkin(date)}
                whileHover={canCheck ? { y: -4 } : undefined}
                whileTap={canCheck ? { scale: 0.97 } : undefined}
              >
                <span className="sck-top">
                  <small>{i + 1}일째</small>
                  {isBonus ? <em>{isNY ? "새해 첫날" : "설날"}</em> : null}
                </span>
                <span className="sck-date">
                  <b className="avx-serif">{l.day}</b>
                  <small>
                    {l.month}월 {l.dow}요일
                  </small>
                </span>
                <span className="sck-foot">
                  {state === "done" ? (
                    <>
                      <Check className="size-3.5" /> {won(got!)} 받았어요
                    </>
                  ) : state === "today" ? (
                    busy ? "출석하는 중이에요" : canCheck ? `오늘 출석하고 ${won(season.rewards[i]!)} 받기` : "오늘"
                  ) : state === "missed" ? (
                    "놓쳤습니다"
                  ) : isBonus && !isNY ? (
                    `세뱃돈 ${won(season.rewards[i]!)}`
                  ) : (
                    won(season.rewards[i]!)
                  )}
                </span>
              </motion.button>
            );
          })}
        </div>
      ) : null}

      <section className="avx-how">
        <h2 className="avx-serif">이렇게 출석해요</h2>
        <ol>
          <li>
            <span className="avx-serif">1</span>
            <p>로그인한 뒤 매일 그날의 칸을 눌러 출석해 주세요. 주문하지 않아도 출석할 수 있어요.</p>
          </li>
          <li>
            <span className="avx-serif">2</span>
            <p>출석하면 바로 잔액이 충전돼요. {isNY ? "새해 첫날" : "설날 당일"}에는 더 많이 넣어 드려요.</p>
          </li>
          <li>
            <span className="avx-serif">3</span>
            <p>하루에 한 번만 출석할 수 있고, 지난 날은 다시 출석할 수 없어요.</p>
          </li>
        </ol>
        <Link href={shopPath(base, "/dashboard?tab=products")} className="avx-cta">
          제품 둘러보기
        </Link>
      </section>
    </div>
  );
}
