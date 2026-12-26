"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { KeyRound, PlugZap, RefreshCw, Rocket, Search, Sparkles } from "lucide-react";
import { fadeUp, vxTransition } from "@/lib/motion";
import { shopHeaders } from "@/lib/shop-client";

type Link =
  | { kind: "deco"; sku: string }
  | { kind: "nitro"; nitro: "nitro" | "classic" | "basic" }
  | { kind: "boost"; months: 1 | 2 | 3; count: number }
  | { kind: "rdeco"; maxCost: number; category?: "nameplate" | "profile" | "frame" };

type Snapshot = {
  keyHint: string | null;
  configured: boolean;
  pending: { kkId: string; kind: string; productId: string; orders: number; at: string }[];
  products: { id: string; name: string; price: number; active: boolean; thumbnail: string | null; kingkong: Link; stock: number | null }[];
  others?: { id: string; name: string; price: number; active: boolean; category: string | null; suggest: Link | null }[];
};

/** 기존 상품 연결 칸에서 고르는 연동 종류 */
const LINK_OPTIONS: { id: string; label: string; link: Link }[] = [
  { id: "rdeco", label: "랜덤 장식 (공급가 1,900원 이하)", link: { kind: "rdeco", maxCost: 1900 } },
  { id: "nitro", label: "니트로", link: { kind: "nitro", nitro: "nitro" } },
  { id: "b1-2", label: "서버 부스트 2개 (1개월)", link: { kind: "boost", months: 1, count: 2 } },
  { id: "b1-14", label: "서버 부스트 14개 (1개월)", link: { kind: "boost", months: 1, count: 14 } },
  { id: "b3-2", label: "서버 부스트 2개 (3개월)", link: { kind: "boost", months: 3, count: 2 } },
  { id: "b3-14", label: "서버 부스트 14개 (3개월)", link: { kind: "boost", months: 3, count: 14 } },
];
const optionOf = (l: Link | null) => LINK_OPTIONS.find((o) => JSON.stringify(o.link) === JSON.stringify(l))?.id ?? "";

type CatalogItem = { sku: string; name: string; category?: string; price: number; regular_price?: number; image?: string };
type Supply = {
  balance: number;
  boost: { items: { months: number; price: number; stock: number }[]; ordering_paused?: boolean };
  nitro: { items: { kind: string; name: string; price: number; stock: number }[] };
};

const CATEGORIES = [
  { id: "", label: "전체" },
  { id: "deco", label: "프로필 장식" },
  { id: "nameplate", label: "네임플레이트" },
  { id: "profile", label: "프로필 효과" },
  { id: "frame", label: "프레임" },
  { id: "bundle", label: "묶음" },
  { id: "other", label: "기타" },
];

function linkText(l: Link) {
  if (l.kind === "boost") return `부스트 ${l.count}개 ${l.months}개월`;
  if (l.kind === "nitro") return `니트로 (${l.nitro})`;
  if (l.kind === "rdeco") return `${l.category === "nameplate" ? "랜덤 네임플레이트" : l.category === "profile" ? "랜덤 프로필 효과" : l.category === "frame" ? "랜덤 프로필 테두리" : "랜덤 장식"} (공급가 ${l.maxCost.toLocaleString()}원 이하)`;
  return `장식 SKU ${l.sku}`;
}

/** 공급가에 마진을 붙여 100원 단위로 올린 기본 판매가 */
function suggestPrice(cost: number) {
  return Math.max(100, Math.ceil((cost * 1.3) / 100) * 100);
}

export function KingkongPanel({ shopSlug }: { shopSlug: string }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [supply, setSupply] = useState<Supply | null>(null);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [catalog, setCatalog] = useState<{ items: CatalogItem[]; total?: number; offset: number } | null>(null);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [boostForm, setBoostForm] = useState({ months: 1 as 1 | 2 | 3, count: "2", price: "", name: "" });
  const [rdecoForm, setRdecoForm] = useState({ maxCost: "1900", price: "", name: "랜덤 장식" });
  const [nitroForm, setNitroForm] = useState({ nitro: "nitro" as "nitro" | "classic" | "basic", price: "", name: "" });

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/kingkong", { credentials: "include", headers: shopHeaders(shopSlug, false) });
    if (res.ok) setSnap((await res.json()) as Snapshot);
  }, [shopSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/kingkong", {
        method: "POST",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) setMsg({ ok: false, text: String(data.error ?? "요청 실패") });
      return { ok: res.ok, data };
    } finally {
      setBusy(false);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!key.trim()) return;
    const { ok, data } = await post({ action: "save", key: key.trim() });
    if (!ok) return;
    setSnap(data as unknown as Snapshot);
    setKey("");
    setMsg({ ok: true, text: "API 키를 저장했어요." });
  }

  async function removeKey() {
    if (!confirm("저장된 API 키를 지울까요? 연동 상품은 구매할 수 없게 돼요.")) return;
    const { ok, data } = await post({ action: "save", key: null });
    if (ok) setSnap(data as unknown as Snapshot);
  }

  async function test() {
    const { ok, data } = await post({ action: "test" });
    if (ok) setMsg({ ok: true, text: `연결 성공 · 잔액 ${Number(data.balance ?? 0).toLocaleString()}원${data.name ? ` · ${String(data.name)}` : ""}` });
  }

  async function loadSupply() {
    const { ok, data } = await post({ action: "supply" });
    if (ok) setSupply(data as unknown as Supply);
  }

  async function search(offset = 0) {
    const { ok, data } = await post({ action: "catalog", q: q.trim() || undefined, category: category || undefined, offset });
    if (ok) setCatalog({ ...(data as { items: CatalogItem[]; total?: number }), offset });
  }

  async function create(link: Link, name: string, price: number, thumbnail?: string | null) {
    if (!name.trim() || !price || price < 1) return setMsg({ ok: false, text: "상품 이름과 판매가를 넣어 주세요." });
    const { ok, data } = await post({ action: "create", link, name: name.trim(), price, thumbnail: thumbnail || null });
    if (!ok) return;
    setSnap(data as unknown as Snapshot);
    setMsg({ ok: true, text: `「${name.trim()}」 상품을 만들었어요. 상품 관리에서 설명과 카테고리를 다듬을 수 있어요.` });
  }

  const [linkPick, setLinkPick] = useState<Record<string, string>>({});

  async function linkProduct(productId: string, name: string, link: Link | null) {
    if (link && !confirm(`「${name}」을(를) 자동지급으로 바꿀까요? 이름, 가격, 후기는 그대로예요.`)) return;
    if (!link && !confirm(`「${name}」 연결을 풀고 수동 지급으로 돌릴까요?`)) return;
    const { ok, data } = await post({ action: "link", productId, link });
    if (!ok) return;
    setSnap(data as unknown as Snapshot);
    setMsg({ ok: true, text: link ? `「${name}」은(는) 이제 자동지급이에요.` : `「${name}」은(는) 수동 지급으로 돌아갔어요.` });
  }

  async function starter() {
    if (!confirm("랜덤 장식, 니트로, 서버 부스트(2개, 14개) 상품을 한 번에 만들까요? 이미 있는 연동 상품은 건너뛰어요.")) return;
    const { ok, data } = await post({ action: "starter" });
    if (!ok) return;
    setSnap(data as unknown as Snapshot);
    const list = (data.created as { name: string; price: number }[] | undefined) ?? [];
    setMsg({
      ok: true,
      text: list.length
        ? `${list.length}개 상품을 만들었어요: ${list.map((x) => `${x.name} ${x.price.toLocaleString()}P`).join(", ")}. 판매가는 공급가에 30%를 붙인 값이라 상품 관리에서 바꿀 수 있어요.`
        : "이미 모든 기본 상품이 있어요.",
    });
  }

  async function poll() {
    const { ok, data } = await post({ action: "poll" });
    if (ok) {
      setSnap(data as unknown as Snapshot);
      setMsg({ ok: true, text: "지급 대기 주문과 재고를 확인했어요." });
    }
  }

  const boostRow = supply?.boost.items.find((i) => i.months === boostForm.months);
  const boostCount = Math.max(1, Math.min(100, Number(boostForm.count) || 1));
  const nitroRow = supply?.nitro.items.find((i) => i.kind === nitroForm.nitro);

  return (
    <motion.div
      className="toss-admin-panel is-wide px-1"
      initial={fadeUp.initial}
      animate={fadeUp.animate}
      transition={{ ...vxTransition, delay: 0.04 }}
    >
      <div className="mb-5 flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-2xl bg-neutral-500/15 text-neutral-300">
          <Rocket className="size-5" />
        </span>
        <div>
          <h3 className="toss-admin-title text-lg">KINGKONG 연동 (서버 부스트, 장식, 니트로)</h3>
          <p className="toss-admin-hint text-xs">
            연동 상품이 팔리면 KINGKONG 에 바로 주문하고, 지급이 끝나면 구매자 DM과 구매내역에 자동으로 보내요. 지급에 실패하면 포인트를 자동으로 돌려줘요.
          </p>
        </div>
      </div>

      <form onSubmit={save} className="space-y-3">
        <label className="block">
          <span className="mb-1.5 flex items-center gap-1.5 text-xs text-neutral-400">
            <KeyRound className="size-3.5" /> API 키
            {snap?.keyHint ? <span className="text-neutral-500">(저장됨, 끝자리 {snap.keyHint})</span> : null}
          </span>
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={snap?.keyHint ? "바꿀 때만 입력" : "kk_live_…"}
            className="toss-admin-field font-mono text-sm"
            autoComplete="new-password"
          />
        </label>
        <div className="flex flex-wrap gap-2 pt-1">
          <button type="submit" disabled={busy || !key.trim()} className="admin-btn">
            저장
          </button>
          <button type="button" disabled={busy || !snap?.configured} onClick={test} className="toss-admin-ghost">
            <PlugZap className="size-3.5" /> 연결 확인
          </button>
          <button type="button" disabled={busy || !snap?.configured} onClick={loadSupply} className="toss-admin-ghost">
            <Rocket className="size-3.5" /> 부스트와 니트로 재고
          </button>
          <button type="button" disabled={busy || !snap?.configured} onClick={starter} className="admin-btn">
            <Sparkles className="size-3.5" /> 랜장, 니트로, 서버부스트 한 번에 만들기
          </button>
          <button type="button" disabled={busy || !snap?.configured} onClick={poll} className="toss-admin-ghost">
            <RefreshCw className="size-3.5" /> 지급 대기 확인
          </button>
          {snap?.keyHint ? (
            <button type="button" disabled={busy} onClick={removeKey} className="toss-admin-ghost text-red-300">
              키 지우기
            </button>
          ) : null}
        </div>
        {msg ? <p className={`text-xs ${msg.ok ? "text-emerald-400" : "text-red-400"}`}>{msg.text}</p> : null}
      </form>

      {snap?.configured ? (
        <div className="mt-6 rounded-2xl border border-white/10 p-4">
          <p className="mb-1 text-sm font-semibold text-white">랜덤 장식 (랜장) 상품 만들기</p>
          <p className="mb-3 text-xs text-neutral-500">
            살 때마다 공급가가 아래 금액 이하인 프로필 장식 중 하나를 무작위로 골라 자동으로 보내요. 공급처 장식은 대부분 1,900원이에요.
          </p>
          <div className="grid grid-cols-3 gap-2">
            <label className="text-xs text-neutral-400">
              공급가 상한 (원)
              <input
                value={rdecoForm.maxCost}
                onChange={(e) => setRdecoForm((f) => ({ ...f, maxCost: e.target.value.replace(/\D/g, "") }))}
                className="toss-admin-field mt-1 text-sm"
                inputMode="numeric"
              />
            </label>
            <label className="text-xs text-neutral-400">
              판매가 (P)
              <input
                value={rdecoForm.price}
                onChange={(e) => setRdecoForm((f) => ({ ...f, price: e.target.value.replace(/\D/g, "") }))}
                placeholder={String(suggestPrice(Number(rdecoForm.maxCost) || 1900))}
                className="toss-admin-field mt-1 text-sm"
                inputMode="numeric"
              />
            </label>
            <label className="text-xs text-neutral-400">
              상품 이름
              <input
                value={rdecoForm.name}
                onChange={(e) => setRdecoForm((f) => ({ ...f, name: e.target.value }))}
                className="toss-admin-field mt-1 text-sm"
              />
            </label>
          </div>
          <button
            type="button"
            disabled={busy}
            className="admin-btn mt-3"
            onClick={() => {
              const maxCost = Math.min(20000, Math.max(1000, Number(rdecoForm.maxCost) || 1900));
              create({ kind: "rdeco", maxCost }, rdecoForm.name || "랜덤 장식", Number(rdecoForm.price) || suggestPrice(maxCost));
            }}
          >
            랜덤 장식 상품 만들기
          </button>
        </div>
      ) : null}

      {supply ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-white/10 p-4">
            <p className="mb-1 text-sm font-semibold text-white">서버 부스트 상품 만들기</p>
            <p className="mb-3 text-xs text-neutral-500">
              공급처 잔액 {supply.balance.toLocaleString()}원
              {supply.boost.ordering_paused ? " · 지금 공급처 주문이 멈춰 있어요" : ""}
            </p>
            <div className="mb-2 flex flex-wrap gap-2">
              {supply.boost.items.map((i) => (
                <button
                  key={i.months}
                  type="button"
                  onClick={() => setBoostForm((f) => ({ ...f, months: i.months as 1 | 2 | 3 }))}
                  className={boostForm.months === i.months ? "admin-btn" : "toss-admin-ghost"}
                >
                  {i.months}개월 · 개당 {i.price.toLocaleString()}원 · 재고 {i.stock}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-neutral-400">
                상품 1개당 부스트 수
                <input
                  value={boostForm.count}
                  onChange={(e) => setBoostForm((f) => ({ ...f, count: e.target.value.replace(/\D/g, "") }))}
                  className="toss-admin-field mt-1 text-sm"
                  inputMode="numeric"
                />
              </label>
              <label className="text-xs text-neutral-400">
                판매가 (P)
                <input
                  value={boostForm.price}
                  onChange={(e) => setBoostForm((f) => ({ ...f, price: e.target.value.replace(/\D/g, "") }))}
                  placeholder={boostRow ? String(suggestPrice(boostRow.price * boostCount)) : ""}
                  className="toss-admin-field mt-1 text-sm"
                  inputMode="numeric"
                />
              </label>
            </div>
            <label className="mt-2 block text-xs text-neutral-400">
              상품 이름
              <input
                value={boostForm.name}
                onChange={(e) => setBoostForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={`서버 부스트 ${boostCount}개 (${boostForm.months}개월)`}
                className="toss-admin-field mt-1 text-sm"
              />
            </label>
            <p className="mt-2 text-[11px] text-neutral-500">
              공급가 {boostRow ? (boostRow.price * boostCount).toLocaleString() : "-"}원 · 구매할 때 서버 초대 링크를 받아요
            </p>
            <button
              type="button"
              disabled={busy || !boostRow}
              className="admin-btn mt-3"
              onClick={() =>
                create(
                  { kind: "boost", months: boostForm.months, count: boostCount },
                  boostForm.name || `서버 부스트 ${boostCount}개 (${boostForm.months}개월)`,
                  Number(boostForm.price) || (boostRow ? suggestPrice(boostRow.price * boostCount) : 0),
                )
              }
            >
              부스트 상품 만들기
            </button>
          </div>

          <div className="rounded-2xl border border-white/10 p-4">
            <p className="mb-3 text-sm font-semibold text-white">니트로 상품 만들기</p>
            <div className="mb-2 flex flex-wrap gap-2">
              {supply.nitro.items.map((i) => (
                <button
                  key={i.kind}
                  type="button"
                  onClick={() => setNitroForm((f) => ({ ...f, nitro: i.kind as "nitro" | "classic" | "basic" }))}
                  className={nitroForm.nitro === i.kind ? "admin-btn" : "toss-admin-ghost"}
                >
                  {i.name} · {i.price.toLocaleString()}원 · 재고 {i.stock}
                </button>
              ))}
              {supply.nitro.items.length === 0 ? <span className="text-xs text-neutral-500">지금 공급 중인 니트로가 없어요</span> : null}
            </div>
            <label className="block text-xs text-neutral-400">
              판매가 (P)
              <input
                value={nitroForm.price}
                onChange={(e) => setNitroForm((f) => ({ ...f, price: e.target.value.replace(/\D/g, "") }))}
                placeholder={nitroRow ? String(suggestPrice(nitroRow.price)) : ""}
                className="toss-admin-field mt-1 text-sm"
                inputMode="numeric"
              />
            </label>
            <label className="mt-2 block text-xs text-neutral-400">
              상품 이름
              <input
                value={nitroForm.name}
                onChange={(e) => setNitroForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={nitroRow?.name ?? "니트로"}
                className="toss-admin-field mt-1 text-sm"
              />
            </label>
            <button
              type="button"
              disabled={busy || !nitroRow}
              className="admin-btn mt-3"
              onClick={() =>
                create(
                  { kind: "nitro", nitro: nitroForm.nitro },
                  nitroForm.name || nitroRow?.name || "니트로",
                  Number(nitroForm.price) || (nitroRow ? suggestPrice(nitroRow.price) : 0),
                )
              }
            >
              니트로 상품 만들기
            </button>
          </div>
        </div>
      ) : null}

      {snap?.configured ? (
        <div className="mt-6 rounded-2xl border border-white/10 p-4">
          <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-white">
            <Sparkles className="size-4" /> 장식 카탈로그에서 상품 만들기
          </p>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void search(0);
            }}
          >
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름으로 찾기" className="toss-admin-field min-w-0 flex-1 text-sm" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="toss-admin-field w-auto text-sm">
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <button type="submit" disabled={busy} className="admin-btn">
              <Search className="size-3.5" /> 찾기
            </button>
          </form>

          {catalog ? (
            <>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {catalog.items.map((it) => {
                  const linked = snap.products.some((p) => p.kingkong.kind === "deco" && p.kingkong.sku === it.sku);
                  const price = prices[it.sku] ?? String(suggestPrice(it.price));
                  return (
                    <li key={it.sku} className="flex items-center gap-3 rounded-xl border border-white/10 p-2.5">
                      {it.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={it.image} alt="" className="size-12 shrink-0 rounded-lg bg-black/30 object-contain" loading="lazy" />
                      ) : (
                        <span className="size-12 shrink-0 rounded-lg bg-black/30" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-white">{it.name}</p>
                        <p className="text-[11px] text-neutral-500">
                          공급가 {it.price.toLocaleString()}원
                          {it.regular_price ? ` · 정가 ${it.regular_price.toLocaleString()}원` : ""}
                        </p>
                        <div className="mt-1.5 flex gap-1.5">
                          <input
                            value={price}
                            onChange={(e) => setPrices((m) => ({ ...m, [it.sku]: e.target.value.replace(/\D/g, "") }))}
                            className="toss-admin-field h-8 w-24 py-0 text-xs"
                            inputMode="numeric"
                            aria-label="판매가"
                          />
                          <button
                            type="button"
                            disabled={busy || linked}
                            className={linked ? "toss-admin-ghost h-8 text-xs" : "admin-btn h-8 text-xs"}
                            onClick={() => create({ kind: "deco", sku: it.sku }, it.name, Number(price), it.image ?? null)}
                          >
                            {linked ? "등록됨" : "상품 만들기"}
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {catalog.items.length === 0 ? <p className="mt-3 text-xs text-neutral-500">찾는 장식이 없어요.</p> : null}
              <div className="mt-3 flex items-center gap-2 text-xs text-neutral-400">
                <button type="button" className="toss-admin-ghost" disabled={busy || catalog.offset === 0} onClick={() => search(Math.max(0, catalog.offset - 40))}>
                  이전
                </button>
                <span>
                  {catalog.offset + 1}–{catalog.offset + catalog.items.length}
                  {catalog.total ? ` / ${catalog.total}` : ""}
                </span>
                <button
                  type="button"
                  className="toss-admin-ghost"
                  disabled={busy || catalog.items.length < 40}
                  onClick={() => search(catalog.offset + 40)}
                >
                  다음
                </button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      {snap?.pending.length ? (
        <div className="mt-6">
          <p className="mb-2 text-xs text-neutral-400">지급 대기 중 (1분마다 자동 확인)</p>
          <ul className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 text-sm">
            {snap.pending.map((p) => (
              <li key={p.kkId} className="flex justify-between gap-3 px-4 py-2.5">
                <span className="truncate text-white">
                  {snap.products.find((x) => x.id === p.productId)?.name ?? p.productId} × {p.orders}
                </span>
                <span className="shrink-0 font-mono text-xs text-neutral-500">{p.kkId.slice(0, 10)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {snap?.configured && snap.others?.length ? (
        <div className="mt-6 rounded-2xl border border-white/10 p-4">
          <p className="mb-1 text-sm font-semibold text-white">기존 상품을 자동지급으로 바꾸기</p>
          <p className="mb-3 text-xs text-neutral-500">
            이름에 장식, 니트로, 부스트가 들어간 상품은 종류를 미리 골라 뒀어요. 맞는지 보고 바꾸기를 눌러 주세요.
          </p>
          <ul className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 text-sm">
            {[...snap.others]
              .sort((a, b) => Number(Boolean(b.suggest)) - Number(Boolean(a.suggest)))
              .slice(0, 40)
              .map((p) => {
                const pick = linkPick[p.id] ?? optionOf(p.suggest);
                const opt = LINK_OPTIONS.find((o) => o.id === pick);
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate text-white">
                      {p.name}
                      <span className="ml-2 text-xs text-neutral-500">{p.price.toLocaleString()}P{p.active ? "" : " (판매중지)"}</span>
                    </span>
                    <select
                      value={pick}
                      onChange={(e) => setLinkPick((m) => ({ ...m, [p.id]: e.target.value }))}
                      className="toss-admin-field w-auto py-1 text-xs"
                    >
                      <option value="">연동 종류 고르기</option>
                      {LINK_OPTIONS.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <button type="button" disabled={busy || !opt} onClick={() => opt && linkProduct(p.id, p.name, opt.link)} className="admin-btn">
                      자동지급으로 바꾸기
                    </button>
                  </li>
                );
              })}
          </ul>
        </div>
      ) : null}

      <div className="mt-6">
        <p className="mb-2 text-xs text-neutral-400">연동된 상품</p>
        {snap?.products.length ? (
          <ul className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 text-sm">
            {snap.products.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span className="min-w-0 truncate text-white">
                  {p.name}
                  {p.active ? "" : " (판매중지)"}
                </span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-neutral-400">
                  {linkText(p.kingkong)} · {p.price.toLocaleString()}P{p.stock != null ? ` · 재고 ${p.stock}` : ""}
                  <button type="button" disabled={busy} onClick={() => linkProduct(p.id, p.name, null)} className="toss-admin-ghost py-0.5 text-[11px]">
                    연결 풀기
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-white/10 px-4 py-3 text-xs text-neutral-500">
            위에서 부스트, 니트로, 장식 상품을 만들면 여기에 보여요.
          </p>
        )}
      </div>
    </motion.div>
  );
}
