"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ImageOff, Loader2, Search, X } from "lucide-react";
import type { DecoItem } from "@/lib/deco-shop";
import { shopHeaders } from "@/lib/shop-client";
import { formatKRW } from "@/lib/utils";
import { DecoMatch, DecoOnAvatar } from "./deco-match";
import { TERMS_REQUIRED_MESSAGE, TermsConsent } from "./terms-consent";

const CATS = [
  { id: "", label: "전체" },
  { id: "deco", label: "프로필 장식" },
  { id: "nameplate", label: "네임플레이트" },
  { id: "profile", label: "프로필 효과" },
  { id: "frame", label: "프로필 테두리" },
  { id: "bundle", label: "번들" },
];
const catLabel = (id: string) => CATS.find((c) => c.id === id)?.label ?? "장식";

/** 큰 화면에서는 움직이는 그림으로 */
const animated = (url: string) =>
  url.includes("/avatar-decoration-presets/") ? `${url.split("?")[0]}?size=256&passthrough=true` : url;

function DecoArt({ item, big }: { item: DecoItem; big?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (item.layers?.length) {
    return (
      <div className="dc-frame" aria-hidden>
        {[...item.layers]
          .sort((a, b) => Number(b.back) - Number(a.back))
          .map((l, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={l.url} alt="" loading="lazy" className={`is-${l.anchor}`} />
          ))}
      </div>
    );
  }
  if (!item.image || broken) return <ImageOff className="size-6 text-[#A0A0A8]" aria-hidden />;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={big ? animated(item.image) : item.image} alt="" loading={big ? "eager" : "lazy"} onError={() => setBroken(true)} />
  );
}

/** 선택 장식 — 디스코드 프로필 꾸미기를 검색하고 골라서 산다 */
export function UserDecoTab({
  shopSlug,
  points,
  avatar,
  loggedIn,
  onLogin,
  onCharge,
  onBought,
}: {
  shopSlug: string;
  points: number;
  /** 로그인한 회원의 디스코드 프로필 사진 */
  avatar: string | null;
  loggedIn: boolean;
  onLogin: () => void;
  onCharge: () => void;
  onBought: () => void;
}) {
  const [q, setQ] = useState("");
  const [word, setWord] = useState("");
  const [cat, setCat] = useState("");
  const [items, setItems] = useState<DecoItem[]>([]);
  const [total, setTotal] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "error" | "closed">("loading");
  const [more, setMore] = useState(false);
  const offset = useRef(0);
  const seq = useRef(0);

  const [picked, setPicked] = useState<DecoItem | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setWord(q.trim()), 350);
    return () => clearTimeout(id);
  }, [q]);

  const load = useCallback(
    async (append: boolean) => {
      const mine = ++seq.current;
      if (append) setMore(true);
      else {
        offset.current = 0;
        setState("loading");
      }
      try {
        const sp = new URLSearchParams({ offset: String(offset.current) });
        if (word) sp.set("q", word);
        if (cat) sp.set("category", cat);
        const res = await fetch(`/api/deco?${sp}`, { credentials: "include", headers: shopHeaders(shopSlug, false) });
        const data = (await res.json()) as { items?: DecoItem[]; total?: number; closed?: boolean };
        if (mine !== seq.current) return;
        if (!res.ok || !data.items) throw new Error();
        offset.current += 40;
        setItems((prev) => {
          if (!append) return data.items!;
          const seen = new Set(prev.map((i) => i.sku));
          return [...prev, ...data.items!.filter((i) => !seen.has(i.sku))];
        });
        setTotal(data.total ?? 0);
        setState(data.closed ? "closed" : "ready");
      } catch {
        if (mine === seq.current && !append) setState("error");
      } finally {
        if (mine === seq.current) setMore(false);
      }
    },
    [shopSlug, word, cat],
  );
  useEffect(() => void load(false), [load]);

  const close = useCallback(() => {
    if (busy) return;
    setPicked(null);
    setDone(null);
    setErr(null);
    setAgree(false);
  }, [busy]);

  useEffect(() => {
    if (!picked) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked, close]);

  async function buy() {
    if (!picked || busy) return;
    if (!agree) return setErr(TERMS_REQUIRED_MESSAGE);
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/deco", {
        method: "POST",
        credentials: "include",
        headers: { ...shopHeaders(shopSlug), "Content-Type": "application/json" },
        body: JSON.stringify({ sku: picked.sku, price: picked.price, agreeTerms: true }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; price?: number; order?: { orderUuid: string } };
      if (!res.ok || !data.order) {
        if (data.price) setPicked({ ...picked, price: data.price });
        throw new Error(/unauthorized/i.test(data.error ?? "") ? "로그인이 필요해요. 다시 로그인해 주세요." : data.error || "구매하지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
      setDone(data.order.orderUuid);
      onBought();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "구매하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  const short = picked ? picked.price - points : 0;

  return (
    <div className="vf-wrap">
      {avatar && state !== "closed" ? <DecoMatch shopSlug={shopSlug} avatar={avatar} onPick={setPicked} /> : null}
      <form className="vf-search dc-search" onSubmit={(e) => { e.preventDefault(); setWord(q.trim()); }}>
        <Search className="size-4" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="장식 이름으로 검색" maxLength={60} aria-label="장식 검색" />
        {q ? (
          <button type="button" className="dc-clear" onClick={() => setQ("")} aria-label="검색어 지우기">
            <X className="size-4" />
          </button>
        ) : null}
      </form>

      <div className="dc-cats" role="group" aria-label="장식 종류">
        {CATS.map((c) => (
          <button key={c.id} type="button" className={cat === c.id ? "is-on" : ""} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
            {c.label}
          </button>
        ))}
      </div>

      {state === "loading" ? (
        <ul className="dc-grid" aria-busy>
          {Array.from({ length: 10 }, (_, i) => (
            <li key={i} className="dc-skel" />
          ))}
        </ul>
      ) : state === "error" ? (
        <div className="vf-empty">
          <p>장식 목록을 불러오지 못했어요.</p>
          <button type="button" className="dc-more" onClick={() => void load(false)}>
            다시 불러오기
          </button>
        </div>
      ) : state === "closed" ? (
        <div className="vf-empty">
          <p>지금은 선택 장식을 판매하지 않아요.</p>
        </div>
      ) : items.length === 0 ? (
        <div className="vf-empty">
          <p>찾는 장식이 없어요. 다른 이름으로 검색해 보세요.</p>
        </div>
      ) : (
        <>
          <p className="dc-count">{total.toLocaleString("ko-KR")}개</p>
          <ul className="dc-grid">
            {items.map((it) => (
              <li key={it.sku}>
                <button type="button" onClick={() => setPicked(it)}>
                  <span className={`dc-art is-${it.category}`}>
                    <DecoArt item={it} />
                  </span>
                  <span className="dc-kind">{catLabel(it.category)}</span>
                  <b>{it.name}</b>
                  <strong>{formatKRW(it.price)}</strong>
                </button>
              </li>
            ))}
          </ul>
          {offset.current < total ? (
            <button type="button" className="dc-more" disabled={more} onClick={() => void load(true)}>
              {more ? <Loader2 className="size-4 animate-spin" /> : null} 더 보기
            </button>
          ) : null}
        </>
      )}

      {picked
        ? createPortal(
            <div className="dc-dim" onClick={close}>
              <div className="dc-modal" role="dialog" aria-modal="true" aria-label={picked.name} onClick={(e) => e.stopPropagation()}>
                <button type="button" className="dc-x" onClick={close} aria-label="닫기">
                  <X className="size-5" />
                </button>
                <span className={`dc-art is-big is-${picked.category}`}>
                  {avatar && picked.category === "deco" ? (
                    <DecoOnAvatar avatar={avatar} image={picked.image ? animated(picked.image) : null} />
                  ) : (
                    <DecoArt item={picked} big />
                  )}
                </span>
                {done ? (
                  <div className="dc-done">
                    <Check className="size-6" aria-hidden />
                    <b>주문이 접수됐어요</b>
                    <p>
                      {picked.name} 지급이 끝나면 도스봇 디엠으로 알려 드려요. 이용 내역에서도 볼 수 있어요.
                    </p>
                    <code>{done}</code>
                    <button type="button" className="dc-buy" onClick={close}>
                      확인
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="dc-title">
                      <span className="dc-kind">{catLabel(picked.category)}</span>
                      <b>{picked.name}</b>
                    </div>
                    <dl className="dc-sum">
                      <div>
                        <dt>가격</dt>
                        <dd>{formatKRW(picked.price)}</dd>
                      </div>
                      {loggedIn ? (
                        <div>
                          <dt>보유 포인트</dt>
                          <dd>{formatKRW(points)}</dd>
                        </div>
                      ) : null}
                    </dl>
                    {loggedIn && short <= 0 ? <TermsConsent checked={agree} onChange={setAgree} /> : null}
                    {err ? <p className="vf-err">{err}</p> : null}
                    {!loggedIn ? (
                      <button type="button" className="dc-buy" onClick={() => { close(); onLogin(); }}>
                        로그인하고 구매하기
                      </button>
                    ) : short > 0 ? (
                      <button type="button" className="dc-buy" onClick={() => { close(); onCharge(); }}>
                        {formatKRW(short)} 부족해요, 충전하기
                      </button>
                    ) : (
                      <button type="button" className="dc-buy" disabled={busy || !agree} onClick={() => void buy()}>
                        {busy ? <Loader2 className="size-4 animate-spin" /> : null} {formatKRW(picked.price)} 구매하기
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
