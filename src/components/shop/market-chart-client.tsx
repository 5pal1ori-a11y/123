"use client";

import { AnimatedNumber } from "@/components/ui/animated-number";
import { BrandLoader } from "./brand";

import { useEffect, useMemo, useState } from "react";
import { TrendingDown, TrendingUp, Minus, LineChart } from "lucide-react";

type SeriesPoint = { date: string; avg: number | null; soldAvg: number | null; count: number };
type Group = {
  id: string;
  label: string;
  kind: "all" | "cape" | "category";
  today: { avg: number; min: number; count: number; soldAvg: number | null; sold: number };
  series: SeriesPoint[];
  forecast: { tomorrow: number | null; changePct: number | null; trend: "up" | "down" | "flat" | "unknown"; basis: number };
};

const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;
const muted = { color: "var(--ad-muted, #94a3b8)" };
const text = { color: "var(--ad-text, #fff)" };

function TrendBadge({ f }: { f: Group["forecast"] }) {
  if (f.trend === "unknown") return <span className="text-xs" style={muted}>데이터 쌓는 중</span>;
  const up = f.trend === "up";
  const down = f.trend === "down";
  const Icon = up ? TrendingUp : down ? TrendingDown : Minus;
  const cls = up ? "text-rose-500" : down ? "text-sky-500" : "text-slate-400";
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-bold ${cls}`}>
      <Icon className="size-3.5" />
      {f.changePct !== null ? `${f.changePct > 0 ? "+" : ""}${f.changePct}%` : ""}
    </span>
  );
}

/** 선 그래프 — 평균 판매가(선) · 실제 판매가(점) · 내일 예상(점선) */
function Chart({ g }: { g: Group }) {
  const W = 640;
  const H = 240;
  const P = { l: 56, r: 16, t: 16, b: 28 };
  const pts = g.series.filter((p) => p.avg && p.avg > 0);
  const tomorrow = g.forecast.tomorrow;
  const values = [...pts.map((p) => p.avg!), ...pts.map((p) => p.soldAvg ?? 0).filter((v) => v > 0), ...(tomorrow ? [tomorrow] : [])];
  if (!values.length) return <p className="py-10 text-center text-sm" style={muted}>아직 시세 데이터가 없어요.</p>;
  const lo = Math.min(...values) * 0.95;
  const hi = Math.max(...values) * 1.05 || 1;
  const n = pts.length + (tomorrow ? 1 : 0);
  const x = (i: number) => P.l + (n <= 1 ? (W - P.l - P.r) / 2 : (i / (n - 1)) * (W - P.l - P.r));
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo || 1)) * (H - P.t - P.b);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.avg!).toFixed(1)}`).join(" ");
  const area = pts.length > 1 ? `${line} L${x(pts.length - 1).toFixed(1)},${H - P.b} L${x(0).toFixed(1)},${H - P.b} Z` : "";
  const ticks = [lo, (lo + hi) / 2, hi];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full">
      <defs>
        <linearGradient id="mkFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--does)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--does)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="currentColor" strokeOpacity="0.08" />
          <text x={P.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="currentColor" fillOpacity="0.5">
            {Math.round(t / 1000).toLocaleString("ko-KR")}천
          </text>
        </g>
      ))}
      {area ? <path key={`a${area}`} className="ux-chart-area" d={area} fill="url(#mkFill)" /> : null}
      <path key={line} className="ux-chart-line" pathLength={1} d={line} fill="none" stroke="var(--does)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {pts.map((p, i) =>
        p.soldAvg ? <circle key={`s${i}`} cx={x(i)} cy={y(p.soldAvg)} r="3.5" fill="#f59e0b" /> : null,
      )}
      {pts.length ? <circle className="ux-chart-dot" cx={x(pts.length - 1)} cy={y(pts[pts.length - 1]!.avg!)} r="4.5" fill="var(--does)" /> : null}
      {tomorrow && pts.length ? (
        <>
          <line x1={x(pts.length - 1)} y1={y(pts[pts.length - 1]!.avg!)} x2={x(pts.length)} y2={y(tomorrow)} stroke="#a78bfa" strokeWidth="2" strokeDasharray="5 5" />
          <circle cx={x(pts.length)} cy={y(tomorrow)} r="4.5" fill="none" stroke="#a78bfa" strokeWidth="2" />
        </>
      ) : null}
      {pts.length ? (
        <>
          {pts.length > 1 ? (
            <text x={x(0)} y={H - 8} fontSize="11" fill="currentColor" fillOpacity="0.5">{pts[0]!.date.slice(5)}</text>
          ) : null}
          <text x={x(pts.length - 1)} y={H - 8} textAnchor={tomorrow || pts.length === 1 ? "middle" : "end"} fontSize="11" fill="currentColor" fillOpacity="0.5">
            {pts[pts.length - 1]!.date.slice(5)}
          </text>
          {tomorrow ? <text x={x(pts.length)} y={H - 8} textAnchor="end" fontSize="11" fill="#a78bfa">내일</text> : null}
        </>
      ) : null}
    </svg>
  );
}

export function MarketChartClient() {
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [sel, setSel] = useState("all");
  const [filter, setFilter] = useState<"all" | "cape" | "category">("all");
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch("/api/market?days=60", { credentials: "include" })
      .then((r) => r.json())
      .then((j: { groups?: Group[]; updatedAt?: string | null; error?: string }) => {
        if (!j.groups) throw new Error(j.error || "시세를 불러오지 못했어요.");
        setGroups(j.groups);
        setUpdatedAt(j.updatedAt ?? null);
        if (!j.groups.some((g) => g.id === "all") && j.groups[0]) setSel(j.groups[0].id);
      })
      .catch((e: Error) => setErr(e.message));
  }, []);

  const current = useMemo(() => groups?.find((g) => g.id === sel) ?? null, [groups, sel]);
  const list = useMemo(() => (groups ?? []).filter((g) => filter === "all" || g.kind === filter || g.kind === "all"), [groups, filter]);

  if (err) return <div className="glass p-6 text-center text-sm text-rose-500">{err}</div>;
  if (!groups) {
    return (
      <div className="mk-loading">
        <BrandLoader label="시세 불러오는 중" />
        <span className="ux-skel h-20" />
        <span className="ux-skel h-56" />
      </div>
    );
  }

  return (
    <div className="mk-page">
      {current ? (
        <section className="mk-kpis" aria-label="오늘 지표">
          <div className="mk-kpi">
            <small>오늘 평균가</small>
            <strong><AnimatedNumber value={current.today.avg} format={won} /></strong>
            <em>{current.label}</em>
          </div>
          <div className="mk-kpi">
            <small>오늘 최저가</small>
            <strong>{current.today.min ? <AnimatedNumber value={current.today.min} format={won} /> : "—"}</strong>
            <em>판매 중 상품 기준</em>
          </div>
          <div className="mk-kpi">
            <small>판매 중</small>
            <strong><AnimatedNumber value={current.today.count} />개</strong>
            <em>지금 살 수 있는 상품</em>
          </div>
          <div className="mk-kpi">
            <small>내일 예상</small>
            <strong>{current.forecast.tomorrow ? <AnimatedNumber value={current.forecast.tomorrow} format={won} /> : "—"}</strong>
            <em><TrendBadge f={current.forecast} /></em>
          </div>
        </section>
      ) : null}
      <div className="mk-grid">
      {current ? (
        <div className="glass mk-chart p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[color:var(--does)]">
                <LineChart className="size-4" /> 계정 차트
              </div>
              <h2 className="mt-1 text-xl font-bold" style={text}>{current.label}</h2>
              <p className="mt-0.5 text-xs" style={muted}>
                판매 중 {current.today.count}개 · 최근 24시간 판매 {current.today.sold}건
              </p>
            </div>
          </div>
          <div className="mt-4" style={muted}>
            <Chart g={current} />
          </div>
          <div className="mt-2 flex flex-wrap gap-4 text-[11px]" style={muted}>
            <span className="flex items-center gap-1.5"><i className="inline-block h-0.5 w-4 bg-[color:var(--does)]" /> 평균 판매가</span>
            <span className="flex items-center gap-1.5"><i className="inline-block size-2 rounded-full bg-amber-500" /> 실제 팔린 값</span>
            <span className="flex items-center gap-1.5"><i className="inline-block h-0 w-4 border-t-2 border-dashed border-violet-400" /> 내일 예상</span>
          </div>
        </div>
      ) : null}

      <aside className="mk-side">
      <div className="flex gap-2">
        {([
          ["all", "전체"],
          ["category", "계정 종류"],
          ["cape", "망토"],
        ] as const).map(([k, l]) => (
          <button
            key={k}
            onClick={() => setFilter(k)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${filter === k ? "bg-[color:var(--does)] text-white" : "bg-white/5 hover:bg-white/10"}`}
            style={filter === k ? undefined : muted}
          >
            {l}
          </button>
        ))}
      </div>

      <div className="glass divide-y overflow-hidden" style={{ borderColor: "var(--ad-border, #222)" }}>
        {list.map((g) => (
          <button
            key={g.id}
            onClick={() => setSel(g.id)}
            className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-white/[0.03] ${sel === g.id ? "bg-[color:var(--does)]/[0.06]" : ""}`}
            style={{ borderColor: "var(--ad-border, #222)" }}
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold" style={text}>{g.label}</p>
              <p className="text-[11px]" style={muted}>판매 중 {g.today.count} · 최저 {g.today.min ? won(g.today.min) : "—"}</p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-bold" style={text}>{won(g.today.avg)}</p>
              <TrendBadge f={g.forecast} />
            </div>
          </button>
        ))}
      </div>
      </aside>
      </div>

      <p className="px-1 text-center text-[11px]" style={muted}>
        판매 중인 상품 가격 · 실제 판매 기록으로 매일 계산해요{updatedAt ? ` · ${new Date(updatedAt).toLocaleString("ko-KR")} 갱신` : ""}. 내일 예상은 최근 흐름으로 계산한 참고용 추정치예요.
      </p>
    </div>
  );
}
