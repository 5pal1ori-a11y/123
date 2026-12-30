"use client";

import { EmptyVoxels } from "@/components/shop/brand";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Crown, Gift, Loader2, Medal, Sparkles, Trophy } from "lucide-react";
import { shopHeaders } from "@/lib/shop-client";
import { formatKRW } from "@/lib/utils";
import { cn } from "@/lib/utils";
import "./leaderboard.css";

type Period = "week" | "month" | "year";
type Row = { rank: number; name: string; amount: number; count: number };

const PERIODS: { id: Period; label: string }[] = [
  { id: "week", label: "주별" },
  { id: "month", label: "달별" },
  { id: "year", label: "년도별" },
];

/** 시상대: 2등이 왼쪽, 1등이 가운데에 가장 높게, 3등이 오른쪽 */
const STAGE = [
  { at: 1, h: 116, tone: "is-2" },
  { at: 0, h: 164, tone: "is-1" },
  { at: 2, h: 84, tone: "is-3" },
];

function Podium({ rows, isMine, reduce }: { rows: Row[]; isMine: (r: Row) => boolean; reduce: boolean }) {
  return (
    <ol className="lb-podium" aria-label="1등부터 3등까지">
      {STAGE.map(({ at, h, tone }) => {
        const row = rows[at];
        if (!row) return <li key={at} aria-hidden />;
        return (
          <li key={at} className={cn("lb-place", tone, isMine(row) && "is-mine")}>
            <motion.div
              className="lb-who"
              initial={reduce ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1], delay: 0.25 + (2 - at) * 0.08 }}
            >
              {row.rank === 1 ? <Crown aria-hidden /> : <Medal aria-hidden />}
              <p title={row.name}>{row.name}</p>
              {isMine(row) ? <i>나</i> : null}
              <b><AnimatedNumber value={row.amount} format={formatKRW} /></b>
              <small>{row.count}건 구매</small>
            </motion.div>
            <motion.div
              className="lb-block"
              style={{ height: h }}
              initial={reduce ? false : { height: 0 }}
              animate={{ height: h }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: (2 - at) * 0.08 }}
            >
              <span>{row.rank}<em>등</em></span>
            </motion.div>
          </li>
        );
      })}
    </ol>
  );
}

export function UserLeaderboardTab({
  shopSlug,
  onOpenAttendance,
}: {
  shopSlug: string;
  onOpenAttendance?: () => void;
}) {
  const reduce = useReducedMotion();
  const [period, setPeriod] = useState<Period>("month");
  const [rows, setRows] = useState<Row[]>([]);
  const [mine, setMine] = useState<Row | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/leaderboard?period=${period}`, {
          credentials: "include",
          headers: shopHeaders(shopSlug),
        });
        const data = (await res.json().catch(() => ({}))) as {
          rows?: Row[];
          mine?: Row | null;
          total?: number;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error ?? "불러오기 실패");
        if (!cancelled) {
          setRows(data.rows ?? []);
          setMine(data.mine ?? null);
          setTotal(data.total ?? data.rows?.length ?? 0);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "불러오기 실패");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [shopSlug, period]);

  const isMine = (row: Row) => Boolean(mine && mine.rank === row.rank && mine.name === row.name);

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.05] via-transparent to-white/[0.02] p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <div className="flex shrink-0 items-center justify-center">
            <Trophy className="size-6 text-amber-300" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500">랭킹</p>
            <h3 className="mt-1 text-lg font-bold tracking-tight text-white">구매 리더보드</h3>
            <p className="mt-1.5 text-sm text-neutral-400">기간별 누적 구매금액 순위입니다.</p>
          </div>
        </div>
        <div className="mt-4 inline-flex gap-1 rounded-full border border-white/10 bg-black/30 p-1">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={cn(
                "relative rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                period === p.id ? "text-black" : "text-neutral-400 hover:text-white",
              )}
            >
              {period === p.id ? (
                <motion.span
                  layoutId="lb-period-pill"
                  className="absolute inset-0 rounded-full bg-white shadow-[0_6px_20px_-6px_rgba(255,255,255,0.6)]"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
              <span className="relative">{p.label}</span>
            </button>
          ))}
        </div>
      </div>

      {onOpenAttendance ? (
        <motion.button
          type="button"
          onClick={onOpenAttendance}
          className="group relative flex w-full items-center gap-4 border-y border-white/10 py-4 text-left"
          whileTap={{ scale: 0.99 }}
        >
          <span className="relative grid shrink-0 place-items-center text-amber-400">
            <Gift className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">오늘의 출석체크</span>
            <span className="mt-0.5 block text-xs text-neutral-400">
              다이아몬드를 캐고 최대 3,000원을 받아요. 연속 출석도 기록돼요
            </span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-neutral-500 transition group-hover:translate-x-1" />
        </motion.button>
      ) : null}

      {mine ? (
        <div className="flex items-center gap-3 rounded-2xl border border-sky-400/25 bg-sky-500/10 px-4 py-3">
          <Sparkles className="size-4 shrink-0 text-sky-200" />
          <p className="min-w-0 flex-1 text-sm text-sky-50">
            이번 {PERIODS.find((p) => p.id === period)?.label} 당신은{" "}
            <span className="font-bold">{mine.rank}등</span>
            {total > 0 ? <span className="text-sky-200/70"> / {total}명</span> : null}
          </p>
          <p className="shrink-0 text-sm font-bold text-white"><AnimatedNumber value={mine.amount} format={formatKRW} /></p>
        </div>
      ) : !loading ? (
        <p className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3 text-sm text-neutral-500">
          이번 기간 구매 기록이 없으면 순위에 안 올라요.
        </p>
      ) : null}

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="size-6 animate-spin text-neutral-500" />
        </div>
      ) : error ? (
        <p className="py-10 text-center text-sm text-red-400">{error}</p>
      ) : rows.length === 0 ? (
        <div className="mf-empty">
          <EmptyVoxels />
          <p>아직 순위 데이터가 없어요</p>
        </div>
      ) : (
        <>
          <Podium key={period} rows={rows.slice(0, 3)} isMine={isMine} reduce={Boolean(reduce)} />
          {rows.length > 3 ? (
            <ol className="lb-list" start={4}>
              {rows.slice(3).map((row, i) => (
                <motion.li
                  key={`${period}-${row.rank}-${row.name}`}
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1], delay: Math.min(0.4, i * 0.03) }}
                  className={isMine(row) ? "is-mine" : undefined}
                >
                  <span>{row.rank}</span>
                  <p>
                    {row.name}
                    {isMine(row) ? " (나)" : ""}
                    <small>{row.count}건 구매</small>
                  </p>
                  <b><AnimatedNumber value={row.amount} format={formatKRW} /></b>
                </motion.li>
              ))}
            </ol>
          ) : null}
        </>
      )}
    </div>
  );
}
