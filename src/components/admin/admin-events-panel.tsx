"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { shopHeaders } from "@/lib/shop-client";
import { formatKRW } from "@/lib/utils";
import type { ProductWithStock, ShopEvent, TraderDeal } from "@/lib/types";
import { TraderFace } from "@/components/shop/trader-popup";
import {
  PanelEmpty,
  PanelField,
  PanelFrame,
  PanelPrimaryBtn,
  PanelRow,
  PanelList,
  PanelTabBody,
} from "./admin-panel-ui";

type Tab = "events" | "create-event" | "deal" | "advent" | "quiz" | "winback" | "tutorial" | "ai" | "trader";

type AdminDeal = Omit<TraderDeal, "buyers"> & { buyerCount: number };

const DURATIONS = [10, 27, 60, 180, 720];

function dealStatus(deal: AdminDeal, now: number) {
  const start = new Date(deal.startsAt).getTime();
  const end = new Date(deal.endsAt).getTime();
  if (now < start) return { label: `${Math.ceil((start - now) / 60_000)}분 후 등장`, live: false };
  if (now >= end) return { label: "종료됨", live: false };
  const m = Math.ceil((end - now) / 60_000);
  return { label: m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분 남음` : `${m}분 남음`, live: true };
}

function TraderDealSettings({
  shopSlug,
  products,
  onMessage,
}: {
  shopSlug: string;
  products: ProductWithStock[];
  onMessage: (msg: string) => void;
}) {
  const [deal, setDeal] = useState<AdminDeal | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ productId: "", dealPrice: "", quantity: "1", minutes: "27", startIn: "0" });

  const product = products.find((p) => p.id === form.productId);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/trader", { credentials: "include", headers: shopHeaders(shopSlug), cache: "no-store" });
    if (res.ok) setDeal(((await res.json()) as { deal: AdminDeal | null }).deal);
  }, [shopSlug]);

  useEffect(() => {
    void load();
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/trader", {
        method: "PUT",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({
          productId: form.productId,
          dealPrice: Number(form.dealPrice),
          quantity: Number(form.quantity),
          minutes: Number(form.minutes),
          startInMinutes: Number(form.startIn) || 0,
        }),
      });
      const data = (await res.json()) as { deal?: AdminDeal | null; error?: string };
      if (!res.ok) throw new Error(data.error || "등록 실패");
      setDeal(data.deal ?? null);
      setNow(Date.now());
      onMessage("떠돌이 상인 Deal이 등록됐어요");
    } catch (err) {
      onMessage(err instanceof Error ? err.message : "등록 실패");
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/trader", { method: "DELETE", credentials: "include", headers: shopHeaders(shopSlug) });
      if (res.ok) {
        setDeal(null);
        onMessage("상인을 돌려보냈어요");
      } else onMessage("종료 실패");
    } finally {
      setBusy(false);
    }
  }

  const status = deal ? dealStatus(deal, now) : null;

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
        <span className="shrink-0 overflow-hidden rounded-lg">
          <TraderFace size={40} />
        </span>
        <div className="min-w-0 flex-1 text-sm">
          {deal && status ? (
            <>
              <p className="font-medium text-white">
                {products.find((p) => p.id === deal.productId)?.name ?? "삭제된 상품"} · {formatKRW(deal.originalPrice)} →{" "}
                {formatKRW(deal.dealPrice)}
              </p>
              <p className="mt-1 text-xs text-neutral-500">
                {status.label} · 판매 {deal.sold}/{deal.quantity} · 구매자 {deal.buyerCount}명
              </p>
            </>
          ) : (
            <>
              <p className="font-medium text-white">지금은 상인이 없어요</p>
              <p className="mt-1 text-xs text-neutral-500">
                Deal을 등록하면 손님 화면 오른쪽 아래에 Wandering Trader가 나타나요. 시간이 끝나면 자동으로 사라져요.
              </p>
            </>
          )}
        </div>
        {deal ? (
          <button type="button" className="toss-admin-ghost shrink-0 px-3 py-1.5 text-xs text-red-400" onClick={() => void stop()} disabled={busy}>
            {status?.live ? "지금 종료" : "삭제"}
          </button>
        ) : null}
      </div>

      <form onSubmit={submit} className="space-y-4">
        <PanelField label="할인할 상품">
          <select
            value={form.productId}
            onChange={(e) => {
              const p = products.find((x) => x.id === e.target.value);
              setForm({ ...form, productId: e.target.value, dealPrice: p ? String(Math.floor(p.price * 0.9 / 100) * 100) : "" });
            }}
            className="toss-admin-field"
            required
          >
            <option value="">상품 선택</option>
            {products
              .filter((p) => p.active)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {formatKRW(p.price)}
                </option>
              ))}
          </select>
        </PanelField>
        <div className="grid gap-4 sm:grid-cols-2">
          <PanelField label={product ? `Deal 가격 (원래 ${formatKRW(product.price)})` : "Deal 가격 (원)"}>
            <input
              type="number"
              min={0}
              value={form.dealPrice}
              onChange={(e) => setForm({ ...form, dealPrice: e.target.value })}
              className="toss-admin-field"
              required
            />
          </PanelField>
          <PanelField label="준비 수량 (1인 1회)">
            <input
              type="number"
              min={1}
              max={999}
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              className="toss-admin-field"
              required
            />
          </PanelField>
        </div>
        <PanelField label="머무는 시간 (분)">
          <div className="flex flex-wrap items-center gap-2">
            {DURATIONS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setForm({ ...form, minutes: String(m) })}
                className={`toss-admin-ghost px-3 py-1.5 text-xs ${form.minutes === String(m) ? "!border-white/40 text-white" : ""}`}
              >
                {m >= 60 ? `${m / 60}시간` : `${m}분`}
              </button>
            ))}
            <input
              type="number"
              min={1}
              value={form.minutes}
              onChange={(e) => setForm({ ...form, minutes: e.target.value })}
              className="toss-admin-field w-28"
              required
            />
          </div>
        </PanelField>
        <PanelField label="등장 시점 (몇 분 뒤, 0 = 바로)">
          <input
            type="number"
            min={0}
            value={form.startIn}
            onChange={(e) => setForm({ ...form, startIn: e.target.value })}
            className="toss-admin-field w-32"
          />
        </PanelField>
        <PanelPrimaryBtn type="submit" disabled={busy} className="w-full sm:w-auto sm:min-w-[200px]">
          {deal ? "새 Deal로 교체" : "상인 부르기"}
        </PanelPrimaryBtn>
      </form>
    </div>
  );
}

/** 오늘의 딜 — 상품 하나를 정해서 몇 시간 동안 할인. 고객 홈 맨 위에 카운트다운과 함께 나와요 */
function TodayDealForm({
  shopSlug,
  products,
  onMessage,
  onDone,
}: {
  shopSlug: string;
  products: ProductWithStock[];
  onMessage: (msg: string) => void;
  onDone: () => Promise<void>;
}) {
  const [form, setForm] = useState({ productId: "", discountPercent: "20", hours: "24" });
  const [busy, setBusy] = useState(false);
  const product = products.find((p) => p.id === form.productId);
  const pct = Math.max(0, Math.min(99, Number(form.discountPercent) || 0));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    setBusy(true);
    try {
      const res = await fetch("/api/shop", {
        method: "POST",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({
          type: "event",
          title: "오늘의 딜",
          discountPercent: pct,
          productId: product.id,
          hours: Math.max(1, Math.min(720, Math.floor(Number(form.hours) || 24))),
        }),
      });
      onMessage(res.ok ? "오늘의 딜을 올렸어요" : "등록 실패");
      if (res.ok) {
        setForm({ productId: "", discountPercent: "20", hours: "24" });
        await onDone();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-neutral-400">
        상품과 할인율을 정하면 고객 홈 맨 위에 &lsquo;오늘의 딜&rsquo;로 남은 시간과 함께 보여요. 끝나면 자동으로 원래 가격으로 돌아가요.
        여러 개면 가장 먼저 끝나는 딜이 보여요.
      </p>
      <PanelField label="상품">
        <select
          value={form.productId}
          onChange={(e) => setForm({ ...form, productId: e.target.value })}
          className="toss-admin-field"
          required
        >
          <option value="">상품 선택</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {formatKRW(p.price)} (재고 {p.availableCount})
            </option>
          ))}
        </select>
      </PanelField>
      <div className="grid gap-4 sm:grid-cols-2">
        <PanelField label="할인율 (%)">
          <input
            type="number"
            min={1}
            max={99}
            value={form.discountPercent}
            onChange={(e) => setForm({ ...form, discountPercent: e.target.value })}
            className="toss-admin-field"
            required
          />
        </PanelField>
        <PanelField label="진행 시간 (시간)">
          <div className="flex flex-wrap gap-2">
            <input
              type="number"
              min={1}
              max={720}
              value={form.hours}
              onChange={(e) => setForm({ ...form, hours: e.target.value })}
              className="toss-admin-field w-28"
            />
            {[6, 12, 24, 48].map((h) => (
              <button key={h} type="button" className="toss-admin-ghost" onClick={() => setForm({ ...form, hours: String(h) })}>
                {h}시간
              </button>
            ))}
          </div>
        </PanelField>
      </div>
      {product ? (
        <p className="text-sm text-neutral-300">
          {formatKRW(product.price)} → <b className="text-white">{formatKRW(Math.round(product.price * (1 - pct / 100)))}</b> ({pct}%)
          <span className="ml-1 text-xs text-neutral-500">· 상품 자체 할인·등급 할인은 따로 더해져요</span>
        </p>
      ) : null}
      <PanelPrimaryBtn type="submit" disabled={busy || !product} className="w-full sm:w-auto sm:min-w-[200px]">
        오늘의 딜 올리기
      </PanelPrimaryBtn>
    </form>
  );
}

/** 오늘의 퀴즈 — 문제 · 정답 · 보상. 회원은 웹(멤버십 → 퀴즈)이나 디스코드 /퀴즈 로 풀어요 */
function QuizSettings({ shopSlug, onMessage }: { shopSlug: string; onMessage: (msg: string) => void }) {
  type Cur = { question: string; answers?: string[]; reward: number; dayKey: string } | null;
  const [cur, setCur] = useState<Cur>(null);
  const [stats, setStats] = useState<{ solvers: number; tries: number } | null>(null);
  const [form, setForm] = useState({ question: "", answers: "", reward: "50", announce: true });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/quiz?admin=1", { credentials: "include", headers: shopHeaders(shopSlug, false), cache: "no-store" });
    if (!res.ok) return;
    const d = (await res.json()) as { quiz: Cur; stats?: { solvers: number; tries: number } };
    setCur(d.quiz);
    setStats(d.stats ?? null);
  }, [shopSlug]);
  useEffect(() => {
    void load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/quiz", {
        method: "PUT",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({
          question: form.question.trim(),
          answers: form.answers,
          reward: Math.max(0, Math.floor(Number(form.reward) || 0)),
          announce: form.announce,
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { error?: string; announced?: string | null };
      if (!res.ok) {
        onMessage(d.error ?? "퀴즈를 내지 못했어요");
        return;
      }
      onMessage(
        form.announce
          ? d.announced
            ? "퀴즈를 내고 디스코드에 안내를 올렸어요"
            : "퀴즈를 냈어요 · 디스코드 채널은 /퀴즈출제 를 한 번 쓰면 기억돼요"
          : "퀴즈를 냈어요",
      );
      setForm({ question: "", answers: "", reward: form.reward, announce: form.announce });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function end() {
    if (!window.confirm("지금 퀴즈를 끝낼까요?")) return;
    const res = await fetch("/api/quiz", { method: "DELETE", credentials: "include", headers: shopHeaders(shopSlug) });
    onMessage(res.ok ? "퀴즈를 끝냈어요" : "실패");
    await load();
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-sm">
        {cur ? (
          <>
            <p className="text-xs text-neutral-500">진행 중 · {cur.dayKey}</p>
            <p className="mt-1 font-semibold text-white">{cur.question}</p>
            <p className="mt-1 text-neutral-400">
              정답 {cur.answers?.join(", ")} · 보상 {cur.reward.toLocaleString()}P
              {stats ? ` · 정답 ${stats.solvers}명 / 시도 ${stats.tries}번` : ""}
            </p>
            <button type="button" className="toss-admin-ghost mt-3" onClick={() => void end()}>
              퀴즈 끝내기
            </button>
          </>
        ) : (
          <p className="text-neutral-400">진행 중인 퀴즈가 없어요. 아래에서 오늘의 퀴즈를 내 보세요.</p>
        )}
      </div>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-neutral-400">
          새 퀴즈를 내면 지금 퀴즈는 바뀌어요. 회원 한 명당 기회는 2번, 맞히면 보상 포인트를 한 번 받아요. 디스코드에서는
          <code className="mx-1">/퀴즈출제</code>로도 낼 수 있어요 (명령어가 안 보이면 Discord 설정에서 명령어를 다시 등록해 주세요).
        </p>
        <PanelField label="문제">
          <textarea
            value={form.question}
            onChange={(e) => setForm({ ...form, question: e.target.value })}
            className="toss-admin-field min-h-[90px]"
            maxLength={500}
            required
          />
        </PanelField>
        <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
          <PanelField label="정답 (여러 개면 쉼표로)" hint="띄어쓰기 · 대소문자는 무시해요">
            <input
              value={form.answers}
              onChange={(e) => setForm({ ...form, answers: e.target.value })}
              className="toss-admin-field"
              placeholder="예: 크리퍼, creeper"
              required
            />
          </PanelField>
          <PanelField label="보상 (P)">
            <input type="number" min={0} value={form.reward} onChange={(e) => setForm({ ...form, reward: e.target.value })} className="toss-admin-field" />
          </PanelField>
        </div>
        <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-white/10 px-4 py-3">
          <span className="text-sm text-neutral-300">디스코드 퀴즈 채널에도 올리기</span>
          <input
            type="checkbox"
            checked={form.announce}
            onChange={(e) => setForm({ ...form, announce: e.target.checked })}
            className="size-4 accent-accent"
          />
        </label>
        <PanelPrimaryBtn type="submit" disabled={busy} className="w-full sm:w-auto sm:min-w-[200px]">
          퀴즈 내기
        </PanelPrimaryBtn>
      </form>
    </div>
  );
}

/** 대림절 달력 — 켜기/끄기 · 하루 보상 */
function AdventSettings({ shopSlug, onMessage }: { shopSlug: string; onMessage: (msg: string) => void }) {
  const [cfg, setCfg] = useState<{
    enabled: boolean;
    points: string;
    bonusPoints: string;
    couponDays: string;
    couponPercent: string;
    couponValidDays: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/advent", { credentials: "include", headers: shopHeaders(shopSlug, false), cache: "no-store" });
      if (!res.ok) return;
      const d = (await res.json()) as {
        enabled: boolean;
        points: number;
        bonusPoints: number;
        couponDays: number[];
        couponPercent: number;
        couponValidDays: number;
      };
      setCfg({
        enabled: d.enabled,
        points: String(d.points),
        bonusPoints: String(d.bonusPoints),
        couponDays: (d.couponDays ?? []).join(", "),
        couponPercent: String(d.couponPercent ?? 5),
        couponValidDays: String(d.couponValidDays ?? 14),
      });
    })();
  }, [shopSlug]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!cfg) return;
    setBusy(true);
    try {
      const days = cfg.couponDays
        .split(/[,\s]+/)
        .map((x) => Math.floor(Number(x)))
        .filter((x) => x >= 1 && x <= 24);
      const res = await fetch("/api/advent", {
        method: "PUT",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({
          enabled: cfg.enabled,
          points: Math.max(0, Math.floor(Number(cfg.points) || 0)),
          bonusPoints: Math.max(0, Math.floor(Number(cfg.bonusPoints) || 0)),
          couponDays: [...new Set(days)],
          couponPercent: Math.min(50, Math.max(1, Math.floor(Number(cfg.couponPercent) || 5))),
          couponValidDays: Math.min(60, Math.max(1, Math.floor(Number(cfg.couponValidDays) || 14))),
        }),
      });
      onMessage(res.ok ? "대림절 달력 설정을 저장했어요" : "저장 실패");
    } finally {
      setBusy(false);
    }
  }

  if (!cfg) return <p className="py-6 text-center text-sm text-neutral-500">불러오는 중…</p>;
  return (
    <form onSubmit={save} className="space-y-4">
      <p className="text-sm text-neutral-400">
        크리스마스 기간(12월 1일~25일)에만 첫 화면과 메뉴의 ‘대림절 달력’, 홈 맨 위에 나와요. 문은 24일까지 열 수 있어요. 12월에 결제된 주문이 있는 고객만, 그 달 첫 주문 날부터 매일 그날의 문 하나를
        열 수 있어요. 문을 열면 잔액 충전(포인트) 또는 1회용 할인 쿠폰을 받아요.
      </p>
      <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-white/10 px-4 py-3">
        <span className="text-sm text-neutral-300">대림절 달력 보이기</span>
        <input
          type="checkbox"
          checked={cfg.enabled}
          onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })}
          className="size-4 accent-accent"
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <PanelField label="하루 잔액 충전 (원)">
          <input type="number" min={0} value={cfg.points} onChange={(e) => setCfg({ ...cfg, points: e.target.value })} className="toss-admin-field" />
        </PanelField>
        <PanelField label="24일 잔액 충전 (원)">
          <input type="number" min={0} value={cfg.bonusPoints} onChange={(e) => setCfg({ ...cfg, bonusPoints: e.target.value })} className="toss-admin-field" />
        </PanelField>
        <PanelField label="쿠폰 주는 날 (쉼표로, 예: 6, 13, 20)">
          <input value={cfg.couponDays} onChange={(e) => setCfg({ ...cfg, couponDays: e.target.value })} className="toss-admin-field" />
        </PanelField>
        <PanelField label="쿠폰 할인율 (%)">
          <input type="number" min={1} max={50} value={cfg.couponPercent} onChange={(e) => setCfg({ ...cfg, couponPercent: e.target.value })} className="toss-admin-field" />
        </PanelField>
        <PanelField label="쿠폰 유효 기간 (일)">
          <input type="number" min={1} max={60} value={cfg.couponValidDays} onChange={(e) => setCfg({ ...cfg, couponValidDays: e.target.value })} className="toss-admin-field" />
        </PanelField>
      </div>
      <PanelPrimaryBtn type="submit" disabled={busy} className="w-full sm:w-auto sm:min-w-[200px]">
        저장
      </PanelPrimaryBtn>
    </form>
  );
}

type HolidayPart = { enabled: boolean; points: string; bonusPoints: string };

function HolidaySettings({ shopSlug, onMessage }: { shopSlug: string; onMessage: (msg: string) => void }) {
  const [cfg, setCfg] = useState<{ newyear: HolidayPart; seollal: HolidayPart } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/season?admin=1", { credentials: "include", headers: shopHeaders(shopSlug, false), cache: "no-store" });
      if (!res.ok) return;
      const d = (await res.json()) as { config: Record<"newyear" | "seollal", { enabled: boolean; points: number; bonusPoints: number }> };
      const part = (p: { enabled: boolean; points: number; bonusPoints: number }) => ({ enabled: p.enabled, points: String(p.points), bonusPoints: String(p.bonusPoints) });
      setCfg({ newyear: part(d.config.newyear), seollal: part(d.config.seollal) });
    })();
  }, [shopSlug]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!cfg) return;
    setBusy(true);
    const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
    const out = (p: HolidayPart) => ({ enabled: p.enabled, points: num(p.points), bonusPoints: num(p.bonusPoints) });
    try {
      const res = await fetch("/api/season", {
        method: "PUT",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({ newyear: out(cfg.newyear), seollal: out(cfg.seollal) }),
      });
      onMessage(res.ok ? "새해와 설날 출석 달력 설정을 저장했어요" : "저장 실패");
    } finally {
      setBusy(false);
    }
  }

  if (!cfg) return <p className="py-6 text-center text-sm text-neutral-500">불러오는 중…</p>;
  const rows: { key: "newyear" | "seollal"; title: string; desc: string; bonus: string }[] = [
    { key: "newyear", title: "새해 달력", desc: "1월 1일부터 7일까지 첫 화면과 메뉴에 나와요. 뒤에서 폭죽이 터져요.", bonus: "새해 첫날 보상 (원)" },
    { key: "seollal", title: "설날 출석 달력", desc: "설날 3일 전부터 3일 뒤까지 7일 동안 나와요.", bonus: "설날 당일 세뱃돈 (원)" },
  ];
  return (
    <form onSubmit={save} className="space-y-6">
      <p className="text-sm text-neutral-400">
        새해와 설날에는 주문하지 않아도 로그인한 고객이 하루에 한 번 출석하고 잔액 충전을 받아요. 지난 날은 다시 출석할 수 없어요.
      </p>
      {rows.map((r) => (
        <div key={r.key} className="space-y-3 rounded-2xl border border-white/10 p-4">
          <label className="flex cursor-pointer items-center justify-between">
            <span>
              <b className="text-sm text-white">{r.title}</b>
              <small className="mt-0.5 block text-xs text-neutral-500">{r.desc}</small>
            </span>
            <input
              type="checkbox"
              checked={cfg[r.key].enabled}
              onChange={(e) => setCfg({ ...cfg, [r.key]: { ...cfg[r.key], enabled: e.target.checked } })}
              className="size-4 accent-accent"
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <PanelField label="하루 보상 (원)">
              <input type="number" min={0} value={cfg[r.key].points} onChange={(e) => setCfg({ ...cfg, [r.key]: { ...cfg[r.key], points: e.target.value } })} className="toss-admin-field" />
            </PanelField>
            <PanelField label={r.bonus}>
              <input type="number" min={0} value={cfg[r.key].bonusPoints} onChange={(e) => setCfg({ ...cfg, [r.key]: { ...cfg[r.key], bonusPoints: e.target.value } })} className="toss-admin-field" />
            </PanelField>
          </div>
        </div>
      ))}
      <PanelPrimaryBtn type="submit" disabled={busy} className="w-full sm:w-auto sm:min-w-[200px]">
        저장
      </PanelPrimaryBtn>
    </form>
  );
}

type WinbackForm = {
  wEnabled: boolean;
  days: string;
  percent: string;
  validDays: string;
  cooldownDays: string;
  cEnabled: boolean;
  hours: string;
};

function WinbackSettings({ shopSlug, onMessage }: { shopSlug: string; onMessage: (msg: string) => void }) {
  const [f, setF] = useState<WinbackForm | null>(null);
  const [info, setInfo] = useState<{ candidates: number; winbackSent: number; cartSent: number; lastRunAt: string | null } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/winback", { credentials: "include", headers: shopHeaders(shopSlug, false), cache: "no-store" });
      if (!res.ok) return;
      const d = (await res.json()) as {
        config: { winback: { enabled: boolean; days: number; percent: number; validDays: number; cooldownDays: number }; cart: { enabled: boolean; hours: number } };
        stats: { winbackSent: number; cartSent: number; lastRunAt: string | null };
        candidates: number;
      };
      const w = d.config.winback;
      setF({
        wEnabled: w.enabled,
        days: String(w.days),
        percent: String(w.percent),
        validDays: String(w.validDays),
        cooldownDays: String(w.cooldownDays),
        cEnabled: d.config.cart.enabled,
        hours: String(d.config.cart.hours),
      });
      setInfo({ candidates: d.candidates, ...d.stats });
    })();
  }, [shopSlug]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f) return;
    if (f.wEnabled && info && info.candidates > 0 && !confirm(`지금 대상 회원 ${info.candidates}명에게 한 시간에 최대 20명씩 쿠폰 DM이 나가요. 켤까요?`)) return;
    setBusy(true);
    const n = (v: string, d: number) => Math.floor(Number(v) || d);
    try {
      const res = await fetch("/api/winback", {
        method: "PUT",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({
          winback: {
            enabled: f.wEnabled,
            days: Math.min(365, Math.max(7, n(f.days, 30))),
            percent: Math.min(50, Math.max(1, n(f.percent, 10))),
            validDays: Math.min(60, Math.max(1, n(f.validDays, 7))),
            cooldownDays: Math.min(365, Math.max(14, n(f.cooldownDays, 60))),
          },
          cart: { enabled: f.cEnabled, hours: Math.min(168, Math.max(1, n(f.hours, 24))) },
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { candidates?: number };
      if (res.ok && info && d.candidates !== undefined) setInfo({ ...info, candidates: d.candidates });
      onMessage(res.ok ? "자동 쿠폰 설정을 저장했어요" : "저장 실패");
    } finally {
      setBusy(false);
    }
  }

  if (!f) return <p className="py-6 text-center text-sm text-neutral-500">불러오는 중…</p>;
  const field = (k: keyof WinbackForm, label: string, min: number, max: number) => (
    <PanelField label={label}>
      <input type="number" min={min} max={max} value={f[k] as string} onChange={(e) => setF({ ...f, [k]: e.target.value })} className="toss-admin-field" />
    </PanelField>
  );
  return (
    <form onSubmit={save} className="space-y-6">
      <p className="text-sm text-neutral-400">
        디스코드를 연동한 회원에게 DM으로 보내요. 한 시간에 한 번, 최대 20통씩 나가요. 둘 다 꺼 두면 아무것도 보내지 않아요.
      </p>
      {info ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { k: "지금 쿠폰 대상", v: `${info.candidates.toLocaleString()}명` },
            { k: "보낸 쿠폰", v: `${info.winbackSent.toLocaleString()}통` },
            { k: "보낸 장바구니 알림", v: `${info.cartSent.toLocaleString()}통` },
          ].map((x) => (
            <div key={x.k} className="rounded-2xl border border-white/10 px-4 py-3">
              <p className="text-xs text-neutral-500">{x.k}</p>
              <p className="mt-1 text-lg font-bold text-white">{x.v}</p>
            </div>
          ))}
        </div>
      ) : null}

      <div className="space-y-3 rounded-2xl border border-white/10 p-4">
        <label className="flex cursor-pointer items-center justify-between">
          <span>
            <b className="text-sm text-white">다시 오세요 쿠폰</b>
            <small className="mt-0.5 block text-xs text-neutral-500">
              예전에 산 적이 있지만 한동안 사지 않은 회원에게 1회용 할인 쿠폰을 보내요. 대상 수는 저장한 기간 기준이에요.
            </small>
          </span>
          <input type="checkbox" checked={f.wEnabled} onChange={(e) => setF({ ...f, wEnabled: e.target.checked })} className="size-4 accent-accent" />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("days", "마지막 결제 뒤 며칠이 지나면 (일)", 7, 365)}
          {field("percent", "할인율 (%)", 1, 50)}
          {field("validDays", "쿠폰 유효 기간 (일)", 1, 60)}
          {field("cooldownDays", "같은 회원에게 다시 보내기까지 (일)", 14, 365)}
        </div>
      </div>

      <div className="space-y-3 rounded-2xl border border-white/10 p-4">
        <label className="flex cursor-pointer items-center justify-between">
          <span>
            <b className="text-sm text-white">장바구니 알림</b>
            <small className="mt-0.5 block text-xs text-neutral-500">
              로그인한 회원이 장바구니에 담아 두고 결제하지 않으면 한 번 알려요. 그 사이 결제했으면 보내지 않아요.
            </small>
          </span>
          <input type="checkbox" checked={f.cEnabled} onChange={(e) => setF({ ...f, cEnabled: e.target.checked })} className="size-4 accent-accent" />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">{field("hours", "담아 두고 몇 시간 뒤에 (시간)", 1, 168)}</div>
      </div>

      <PanelPrimaryBtn type="submit" disabled={busy} className="w-full sm:w-auto sm:min-w-[200px]">
        저장
      </PanelPrimaryBtn>
    </form>
  );
}

function TutorialSettings({ shopSlug, onMessage }: { shopSlug: string; onMessage: (msg: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/faq?admin=1", { credentials: "include", headers: shopHeaders(shopSlug, false), cache: "no-store" });
      if (!res.ok) return;
      const d = (await res.json()) as { text?: string };
      setText(d.text ?? "");
    })();
  }, [shopSlug]);

  async function save(next: string | null) {
    setBusy(true);
    try {
      const res = await fetch("/api/faq", {
        method: "PUT",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({ text: next }),
      });
      const d = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (res.ok && d.text !== undefined) {
        setText(d.text);
        onMessage(next === null ? "기본 문서로 되돌렸어요" : "튜토리얼을 저장했어요");
      } else onMessage(d.error ?? "저장 실패");
    } finally {
      setBusy(false);
    }
  }

  if (text === null) return <p className="py-6 text-center text-sm text-neutral-500">불러오는 중…</p>;
  return (
    <div className="space-y-4">
      <p className="text-sm text-neutral-400">
        고객 메뉴의 ‘튜토리얼’에 나오는 자주 묻는 질문이에요. <code># 주제</code> 줄 아래에 <code>Q: 질문</code>, <code>A: 답변</code>을 적어 주세요.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={22}
        spellCheck={false}
        className="toss-admin-field min-h-[420px] font-mono text-[13px] leading-relaxed"
      />
      <div className="flex flex-wrap gap-2">
        <PanelPrimaryBtn type="button" disabled={busy} onClick={() => void save(text)} className="sm:min-w-[200px]">
          저장
        </PanelPrimaryBtn>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (confirm("기본 문서로 되돌릴까요?")) void save(null);
          }}
          className="rounded-xl border border-white/10 px-4 text-sm text-neutral-400 hover:text-white"
        >
          기본 문서로 되돌리기
        </button>
      </div>
    </div>
  );
}

type Learned = { items: { id: string; q: string; a: string; seen: number; manual?: boolean }[]; done: number; total: number; lastRunAt: string | null };

/** 문의 AI가 지난 티켓에서 배운 답 */
function LearnedAnswers({ shopSlug, onMessage }: { shopSlug: string; onMessage: (msg: string) => void }) {
  const [data, setData] = useState<Learned | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [newQ, setNewQ] = useState("");
  const [newA, setNewA] = useState("");

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/ai-learn", { credentials: "include", headers: shopHeaders(shopSlug, false), cache: "no-store" }).catch(() => null);
      if (res?.ok) setData((await res.json()) as Learned);
      else setFailed(true);
    })();
  }, [shopSlug]);

  async function send(body: { op: "learn" | "forget" | "teach"; id?: string; q?: string; a?: string }, ok: (d: Learned & { left?: number; replaced?: boolean }) => string) {
    setBusy(true);
    try {
      const res = await fetch("/api/ai-learn", { method: "POST", credentials: "include", headers: shopHeaders(shopSlug), body: JSON.stringify(body) });
      const d = (await res.json().catch(() => ({}))) as Learned & { error?: string; left?: number; replaced?: boolean };
      if (!res.ok) throw new Error(d.error);
      setData(d);
      onMessage(ok(d));
      return true;
    } catch (e) {
      onMessage((e instanceof Error && e.message) || "처리하지 못했어요. 잠시 후 다시 시도해 주세요");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function teach(e: React.FormEvent) {
    e.preventDefault();
    const done = await send({ op: "teach", q: newQ, a: newA }, (d) => (d.replaced ? "비슷한 질문의 답을 새 답으로 바꿨어요" : "새로 배웠어요"));
    if (done) {
      setNewQ("");
      setNewA("");
    }
  }

  const word = q.trim();
  const list = data?.items.filter((i) => !word || i.q.includes(word) || i.a.includes(word)) ?? [];
  return (
    <div className="space-y-3">
      <div>
        <p className="font-semibold text-white">DOES AI 가르치기</p>
        <p className="text-sm text-neutral-400">
          질문과 답을 적으면 바로 배워요. 도스야, /질문, 사이트 문의가 모두 이 답을 써요. 디스코드에서는 /학습 으로 가르칠 수 있어요.
        </p>
      </div>
      <form onSubmit={(e) => void teach(e)} className="space-y-2">
        <input value={newQ} onChange={(e) => setNewQ(e.target.value)} maxLength={200} required placeholder="질문 (예: 계정 받은 뒤 이메일은 어떻게 바꾸나요?)" aria-label="가르칠 질문" className="toss-admin-field w-full text-[13px]" />
        <textarea value={newA} onChange={(e) => setNewA(e.target.value)} maxLength={600} required rows={3} placeholder="AI가 알려 줄 답" aria-label="가르칠 답" className="toss-admin-field w-full resize-y text-[13px]" />
        <PanelPrimaryBtn type="submit" disabled={busy || !newQ.trim() || !newA.trim()} className="sm:min-w-[160px]">
          {busy ? "처리하는 중…" : "가르치기"}
        </PanelPrimaryBtn>
      </form>
      <div className="pt-3">
        <p className="font-semibold text-white">배운 답</p>
        <p className="text-sm text-neutral-400">
          닫힌 티켓에서 직원이 한 답을 5분마다 스스로 배워요. 개인 정보와 가격은 저장하지 않아요. 틀린 답은 지우면 더는 쓰지 않아요.
        </p>
      </div>
      {failed ? (
        <p className="text-sm text-neutral-500">목록을 불러오지 못했어요.</p>
      ) : !data ? (
        <p className="text-sm text-neutral-500">불러오는 중…</p>
      ) : (
        <>
          <p className="text-sm text-neutral-400">
            상담 {data.total}개 가운데 {data.done}개를 읽고 답 {data.items.length}개를 배웠어요.
          </p>
          <div className="flex flex-wrap gap-2">
            <PanelPrimaryBtn
              type="button"
              disabled={busy}
              onClick={() => void send({ op: "learn" }, (d) => (d.left ? `배웠어요. 상담 ${d.left}개가 남았어요` : "모든 상담을 배웠어요"))}
              className="sm:min-w-[160px]"
            >
              {busy ? "처리하는 중…" : "지금 학습"}
            </PanelPrimaryBtn>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="배운 답 검색" aria-label="배운 답 검색" className="toss-admin-field min-w-0 flex-1 text-[13px]" />
          </div>
          <ul className="max-h-[420px] space-y-2 overflow-y-auto">
            {list.map((i) => (
              <li key={i.id} className="flex items-start gap-3 rounded-xl border border-white/10 p-3 text-[13px]">
                <div className="min-w-0 flex-1 leading-relaxed">
                  <p className="font-semibold text-white">
                    {i.q}
                    {i.manual ? <span className="ml-2 text-[11px] font-medium text-neutral-400">직접 가르침</span> : null}
                  </p>
                  <p className="text-neutral-400">{i.a}</p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`지우기: ${i.q}`}
                  onClick={() => void send({ op: "forget", id: i.id }, () => "지웠어요")}
                  className="grid size-10 shrink-0 place-items-center rounded-lg text-neutral-400 hover:text-white"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
          {!list.length ? <p className="text-sm text-neutral-500">{data.items.length ? "맞는 답이 없어요." : "아직 배운 답이 없어요."}</p> : null}
        </>
      )}
    </div>
  );
}

function AiPromptSettings({ shopSlug, onMessage }: { shopSlug: string; onMessage: (msg: string) => void }) {
  const [data, setData] = useState<{ inquiry: string; dosya: string; defaults: { inquiry: string; dosya: string }; mild: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/ai-prompt", { credentials: "include", headers: shopHeaders(shopSlug, false), cache: "no-store" });
      if (!res.ok) return;
      const d = (await res.json()) as { inquiry: string | null; dosya: string | null; defaults: { inquiry: string; dosya: string }; presets?: { dosyaMild?: string } };
      setData({ inquiry: d.inquiry ?? d.defaults.inquiry, dosya: d.dosya ?? d.defaults.dosya, defaults: d.defaults, mild: d.presets?.dosyaMild ?? "" });
    })();
  }, [shopSlug]);

  async function save(which: "inquiry" | "dosya", value: string | null) {
    if (!data) return;
    setBusy(true);
    try {
      // 기본 문구와 같으면 기본값으로 둔다 (나중에 기본 문구가 바뀌면 따라가게)
      const v = value === null || value.trim() === data.defaults[which].trim() ? null : value;
      const res = await fetch("/api/ai-prompt", {
        method: "PUT",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({ [which]: v }),
      });
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        if (value === null) setData({ ...data, [which]: data.defaults[which] });
        onMessage(value === null ? "기본 문구로 되돌렸어요" : "저장했어요. 다음 답변부터 바로 적용돼요");
      } else onMessage(d.error ?? "저장 실패");
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <p className="py-6 text-center text-sm text-neutral-500">불러오는 중…</p>;
  const block = (which: "inquiry" | "dosya", title: string, desc: string) => (
    <div className="space-y-3">
      <div>
        <p className="font-semibold text-white">{title}</p>
        <p className="text-sm text-neutral-400">{desc}</p>
      </div>
      <textarea
        value={data[which]}
        onChange={(e) => setData({ ...data, [which]: e.target.value })}
        rows={14}
        maxLength={8000}
        className="toss-admin-field min-h-[280px] text-[13px] leading-relaxed"
      />
      <div className="flex flex-wrap gap-2">
        <PanelPrimaryBtn type="button" disabled={busy} onClick={() => void save(which, data[which])} className="sm:min-w-[200px]">
          저장
        </PanelPrimaryBtn>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            if (confirm("기본 문구로 되돌릴까요?")) void save(which, null);
          }}
          className="rounded-xl border border-white/10 px-4 text-sm text-neutral-400 hover:text-white"
        >
          기본 문구로 되돌리기
        </button>
        {which === "dosya" && data.mild ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => setData({ ...data, dosya: data.mild })}
            className="rounded-xl border border-white/10 px-4 text-sm text-neutral-400 hover:text-white"
          >
            순한맛 말투로 채우기
          </button>
        ) : null}
      </div>
    </div>
  );
  return (
    <div className="space-y-8">
      {block("inquiry", "사이트 문의 자동 안내", "사이트 문의 창에서 자동으로 답할 때 쓰는 지시문이에요. {상점이름} 은 상점 이름으로 바뀌고, 상점 소개 정보는 뒤에 자동으로 붙어요.")}
      <LearnedAnswers shopSlug={shopSlug} onMessage={onMessage} />
      {block("dosya", "디스코드 도스 챗봇", "디스코드에서 \"도스야\" 라고 부르면 답하는 말투와 규칙이에요. 상점 소개 정보는 뒤에 자동으로 붙어요.")}
    </div>
  );
}

export function AdminEventsPanel({
  shopSlug,
  events,
  products,
  onReload,
  onMessage,
  onDeleteEvent,
}: {
  shopSlug: string;
  events: ShopEvent[];
  products: ProductWithStock[];
  onReload: () => Promise<void>;
  onMessage: (msg: string) => void;
  onDeleteEvent: (eventId: string, title: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("events");
  const [eventForm, setEventForm] = useState({
    title: "",
    discountPercent: "10",
    productId: "",
    days: "7",
  });

  async function postEvent(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/shop", {
      method: "POST",
      credentials: "include",
      headers: shopHeaders(shopSlug),
      body: JSON.stringify({
        type: "event",
        title: eventForm.title,
        discountPercent: Number(eventForm.discountPercent),
        productId: eventForm.productId || null,
        days: Number(eventForm.days),
      }),
    });
    onMessage(res.ok ? "이벤트 등록됨" : "등록 실패");
    if (res.ok) {
      setEventForm({ title: "", discountPercent: "10", productId: "", days: "7" });
      setTab("events");
      await onReload();
    }
  }

  return (
    <PanelFrame
      stats={[{ label: "이벤트", value: events.length }]}
      tabs={[
        { id: "events", label: "이벤트 목록" },
        { id: "create-event", label: "이벤트 등록" },
        { id: "deal", label: "오늘의 딜" },
        { id: "advent", label: "시즌 달력" },
        { id: "quiz", label: "퀴즈" },
        { id: "winback", label: "자동 쿠폰" },
        { id: "tutorial", label: "튜토리얼" },
        { id: "ai", label: "AI 지시문" },
        { id: "trader", label: "떠돌이 상인" },
      ]}
      activeTab={tab}
      onTabChange={(id) => setTab(id as Tab)}
    >
      {tab === "events" && (
        <PanelTabBody tabKey="events">
          {events.length === 0 ? (
            <PanelEmpty
              message="등록된 이벤트가 없어요"
              action={
                <PanelPrimaryBtn className="px-6" onClick={() => setTab("create-event")}>
                  이벤트 등록
                </PanelPrimaryBtn>
              }
            />
          ) : (
            <PanelList>
              {events.map((ev) => (
                <PanelRow key={ev.id}>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-white">{ev.title}</p>
                    <p className="text-xs text-neutral-500">
                      {ev.discountPercent}% 할인 · {new Date(ev.endsAt).toLocaleString("ko-KR")}까지
                      {ev.productId ? ` · ${products.find((p) => p.id === ev.productId)?.name ?? "삭제된 상품"} (홈 '오늘의 딜'에 표시)` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteEvent(ev.id, ev.title)}
                    className="rounded-lg p-2 text-neutral-500 hover:bg-red-500/10 hover:text-red-400"
                    aria-label="삭제"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </PanelRow>
              ))}
            </PanelList>
          )}
        </PanelTabBody>
      )}

      {tab === "create-event" && (
        <PanelTabBody tabKey="create-event">
          <form onSubmit={postEvent} className="space-y-4">
            <PanelField label="이벤트 제목">
              <input
                value={eventForm.title}
                onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                className="toss-admin-field"
                required
              />
            </PanelField>
            <div className="grid gap-4 sm:grid-cols-2">
              <PanelField label="할인율 (%)">
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={eventForm.discountPercent}
                  onChange={(e) => setEventForm({ ...eventForm, discountPercent: e.target.value })}
                  className="toss-admin-field"
                  required
                />
              </PanelField>
              <PanelField label="기간 (일)">
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={eventForm.days}
                  onChange={(e) => setEventForm({ ...eventForm, days: e.target.value })}
                  className="toss-admin-field"
                />
              </PanelField>
            </div>
            <PanelField label="대상 상품">
              <select
                value={eventForm.productId}
                onChange={(e) => setEventForm({ ...eventForm, productId: e.target.value })}
                className="toss-admin-field"
              >
                <option value="">전체 상품</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </PanelField>
            <PanelPrimaryBtn type="submit" className="w-full sm:w-auto sm:min-w-[200px]">
              이벤트 등록
            </PanelPrimaryBtn>
          </form>
        </PanelTabBody>
      )}

      {tab === "deal" && (
        <PanelTabBody tabKey="deal">
          <TodayDealForm shopSlug={shopSlug} products={products} onMessage={onMessage} onDone={async () => { setTab("events"); await onReload(); }} />
        </PanelTabBody>
      )}

      {tab === "advent" && (
        <PanelTabBody tabKey="advent">
          <AdventSettings shopSlug={shopSlug} onMessage={onMessage} />
          <div className="mt-8 border-t border-white/10 pt-6">
            <HolidaySettings shopSlug={shopSlug} onMessage={onMessage} />
          </div>
        </PanelTabBody>
      )}

      {tab === "quiz" && (
        <PanelTabBody tabKey="quiz">
          <QuizSettings shopSlug={shopSlug} onMessage={onMessage} />
        </PanelTabBody>
      )}

      {tab === "winback" && (
        <PanelTabBody tabKey="winback">
          <WinbackSettings shopSlug={shopSlug} onMessage={onMessage} />
        </PanelTabBody>
      )}

      {tab === "tutorial" && (
        <PanelTabBody tabKey="tutorial">
          <TutorialSettings shopSlug={shopSlug} onMessage={onMessage} />
        </PanelTabBody>
      )}

      {tab === "ai" && (
        <PanelTabBody tabKey="ai">
          <AiPromptSettings shopSlug={shopSlug} onMessage={onMessage} />
        </PanelTabBody>
      )}

      {tab === "trader" && (
        <PanelTabBody tabKey="trader">
          <TraderDealSettings shopSlug={shopSlug} products={products} onMessage={onMessage} />
        </PanelTabBody>
      )}
    </PanelFrame>
  );
}
