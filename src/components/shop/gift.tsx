"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDownLeft, ArrowUpRight, Check, ChevronDown, Gift, Loader2, Search, X } from "lucide-react";
import { placeholderFor } from "@/lib/buyer-input";
import { shopHeaders } from "@/lib/shop-client";
import type { ProductWithStock } from "@/lib/types";
import { formatKRW } from "@/lib/utils";

type Person = { id: string; name: string; avatar: string | null; recent: boolean };
type GiftRow = { id: string; kind: "points" | "product"; sent: boolean; name: string; title: string; message: string | null; at: string; opened: boolean; failed: boolean };

function Face({ p }: { p: Pick<Person, "name" | "avatar"> }) {
  const [bad, setBad] = useState(false);
  return (
    <span className="gf-face" aria-hidden>
      {p.avatar && !bad ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.avatar} alt="" referrerPolicy="no-referrer" onError={() => setBad(true)} />
      ) : (
        p.name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}

/** 받는 사람 고르기 — 디스코드를 연결한 회원만 나온다 */
export function GiftRecipientSelect({ shopSlug, value, onChange }: { shopSlug: string; value: Person | null; onChange: (p: Person | null) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [list, setList] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const ctl = new AbortController();
    const t = window.setTimeout(() => {
      setFailed(false);
      fetch(`/api/gift/recipients?q=${encodeURIComponent(q.trim())}`, { credentials: "include", headers: shopHeaders(shopSlug, false), signal: ctl.signal })
        .then(async (r) => {
          if (!r.ok) throw new Error();
          setList(((await r.json()) as { users: Person[] }).users);
        })
        .catch(() => {
          if (!ctl.signal.aborted) setFailed(true);
        });
    }, q ? 200 : 0);
    return () => {
      window.clearTimeout(t);
      ctl.abort();
    };
  }, [open, q, shopSlug]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  return (
    <div className="gf-pick" ref={box}>
      <button type="button" className={`gf-pick-btn ${open ? "is-open" : ""}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {value ? (
          <>
            <Face key={value.id} p={value} />
            <b>{value.name}</b>
          </>
        ) : (
          <span>받는 사람을 골라 주세요</span>
        )}
        <ChevronDown className="size-4" />
      </button>
      {open ? (
        <div className="gf-drop">
          <div className="gf-search">
            <Search className="size-4" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  setOpen(false);
                }
              }}
              placeholder="디스코드 이름 검색"
              aria-label="받는 사람 검색"
              maxLength={40}
              autoComplete="off"
            />
          </div>
          <ul role="listbox" aria-label="받는 사람">
            {failed ? (
              <li className="gf-none">목록을 불러오지 못했어요. 다시 열어 주세요.</li>
            ) : !list ? (
              <li className="gf-none">
                <Loader2 className="size-4 animate-spin" />
              </li>
            ) : list.length === 0 ? (
              <li className="gf-none">{q ? "찾는 사람이 없어요. 사이트에 디스코드를 연결한 사람만 나와요." : "선물할 수 있는 회원이 아직 없어요."}</li>
            ) : (
              list.map((p) => (
                <li key={p.id} role="option" aria-selected={value?.id === p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(p);
                      setOpen(false);
                      setQ("");
                    }}
                  >
                    <Face p={p} />
                    <b>{p.name}</b>
                    {value?.id === p.id ? <Check className="size-4" /> : p.recent ? <small>최근 선물</small> : null}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function MessageField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="gf-field">
      <span>
        전할 말 (선택) <small>{value.length}/100</small>
      </span>
      <input value={value} onChange={(e) => onChange(e.target.value.slice(0, 100))} placeholder="선물과 함께 보여요" maxLength={100} />
    </label>
  );
}

function Done({ title, lines, onClose, closeLabel }: { title: string; lines: string[]; onClose: () => void; closeLabel: string }) {
  return (
    <div className="gf-done" role="status">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/gift/closed.gif" alt="" width={640} height={320} />
      <h3>{title}</h3>
      {lines.map((l) => (
        <p key={l}>{l}</p>
      ))}
      <button type="button" className="gf-go" onClick={onClose}>
        {closeLabel}
      </button>
    </div>
  );
}

const dmLine = (name: string, ok: boolean) =>
  ok ? `${name}님 디엠으로 선물 상자를 보냈어요.` : `${name}님 디엠이 막혀 있어서 알림은 못 보냈어요. 선물은 잘 들어갔고 사이트에서 볼 수 있어요.`;

/** 상품 선물 창 */
export function GiftModal({
  shopSlug,
  product,
  price,
  points,
  onClose,
  onSent,
}: {
  shopSlug: string;
  product: ProductWithStock;
  price: number;
  points: number;
  onClose: () => void;
  onSent: () => void;
}) {
  const [to, setTo] = useState<Person | null>(null);
  const [message, setMessage] = useState("");
  const [input, setInput] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ toName: string; dmSent: boolean; pending: boolean } | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [busy, onClose]);

  const short = price > points;
  const spec = product.buyerInput ?? null;

  async function send() {
    if (!to || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/purchase/points", {
        method: "POST",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({
          productId: product.id,
          giftTo: to.id,
          giftMessage: message,
          agreeTerms: true,
          ...(spec ? { buyerInputs: { [product.id]: input } } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; gift?: { toName: string; dmSent: boolean; pending: boolean } };
      if (!res.ok || !data.gift) throw new Error(data.error ?? "선물을 보내지 못했어요. 이용 내역을 확인한 뒤 다시 시도해 주세요.");
      setDone(data.gift);
      onSent();
    } catch (err) {
      setError(err instanceof Error ? err.message : "선물을 보내지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  if (!mounted) return null;
  return createPortal(
    <div className="gf-scrim" onClick={() => (busy ? null : onClose())}>
      <div className="gf-panel ux mfa-light" role="dialog" aria-modal="true" aria-label="선물하기" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>
            <Gift className="size-5" /> 선물하기
          </h2>
          <button type="button" className="cx-x" onClick={onClose} disabled={busy} aria-label="닫기">
            <X className="size-4" />
          </button>
        </header>
        {done ? (
          <Done
            title="선물을 보냈어요"
            lines={[dmLine(done.toName, done.dmSent), ...(done.pending ? ["지급 준비가 끝나면 받는 분에게 디엠이 한 번 더 가요."] : [])]}
            closeLabel="확인"
            onClose={onClose}
          />
        ) : (
          <div className="gf-body">
            <div className="gf-item">
              <b>{product.mcMaskedName || product.name}</b>
              <strong>{formatKRW(price)}</strong>
            </div>
            <div className="gf-field">
              <span>받는 사람</span>
              <GiftRecipientSelect shopSlug={shopSlug} value={to} onChange={setTo} />
            </div>
            {spec ? (
              <label className="gf-field">
                <span>{spec.label}</span>
                <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={placeholderFor(spec)} maxLength={300} />
              </label>
            ) : null}
            <MessageField value={message} onChange={setMessage} />
            <dl className="gf-sum">
              <div>
                <dt>내 잔액</dt>
                <dd>{formatKRW(points)}</dd>
              </div>
              <div>
                <dt>선물 후 잔액</dt>
                <dd className={short ? "is-neg" : ""}>{formatKRW(points - price)}</dd>
              </div>
            </dl>
            <label className="gf-agree">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>
                <a href="/terms" target="_blank" rel="noopener noreferrer">이용약관</a>과{" "}
                <a href="/privacy" target="_blank" rel="noopener noreferrer">개인정보 처리방침</a>에 동의하고, 보낸 선물은 취소할 수 없다는 걸 확인했어요
              </span>
            </label>
            {error ? <p className="gf-err">{error}</p> : null}
            <button type="button" className="gf-go" disabled={busy || !to || !agree || short || (Boolean(spec) && !input.trim())} onClick={() => void send()}>
              {busy ? "보내는 중…" : short ? "포인트 부족" : to ? `${to.name}님에게 선물하기` : "받는 사람을 골라 주세요"}
            </button>
            <p className="gf-note">상품 정보는 받는 사람만 볼 수 있어요.</p>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

const QUICK = [1000, 5000, 10000, 30000];
const MIN = 100;
const MAX = 1_000_000;

/** 지갑의 포인트 선물 화면 */
export function UserPointGiftTab({ shopSlug, points, onSent }: { shopSlug: string; points: number; onSent: () => void }) {
  const [to, setTo] = useState<Person | null>(null);
  const [amount, setAmount] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ toName: string; dmSent: boolean; amount: number } | null>(null);
  const [rows, setRows] = useState<GiftRow[] | null>(null);
  const [rowsFailed, setRowsFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/gift/points", { credentials: "include", headers: shopHeaders(shopSlug, false) });
      if (!r.ok) throw new Error();
      setRows(((await r.json()) as { gifts: GiftRow[] }).gifts);
      setRowsFailed(false);
    } catch {
      setRowsFailed(true);
    }
  }, [shopSlug]);
  useEffect(() => void load(), [load]);

  const problem = amount > points ? "포인트가 부족해요." : amount > MAX ? `한 번에 ${formatKRW(MAX)}까지 보낼 수 있어요.` : amount > 0 && amount < MIN ? `${formatKRW(MIN)}부터 보낼 수 있어요.` : null;
  const ready = Boolean(to) && amount >= MIN && !problem;

  async function send() {
    if (!to || !ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/gift/points", {
        method: "POST",
        credentials: "include",
        headers: shopHeaders(shopSlug),
        body: JSON.stringify({ toUserId: to.id, amount, message }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; toName?: string; dmSent?: boolean };
      if (!res.ok || !data.toName) throw new Error(data.error ?? "선물을 보내지 못했어요. 아래 기록을 확인한 뒤 다시 시도해 주세요.");
      setDone({ toName: data.toName, dmSent: Boolean(data.dmSent), amount });
      setAmount(0);
      setMessage("");
      setTo(null);
      onSent();
    } catch (err) {
      setError(err instanceof Error ? err.message : "선물을 보내지 못했어요.");
    } finally {
      setSure(false);
      setBusy(false);
      void load();
    }
  }

  return (
    <div className="gf-page">
      <section className="gf-card">
        {done ? (
          <Done title={`${formatKRW(done.amount)}을 선물했어요`} lines={[dmLine(done.toName, done.dmSent)]} closeLabel="또 선물하기" onClose={() => setDone(null)} />
        ) : (
          <div className="gf-body">
            <div className="gf-item">
              <b>내 포인트</b>
              <strong>{formatKRW(points)}</strong>
            </div>
            <div className="gf-field">
              <span>받는 사람</span>
              <GiftRecipientSelect shopSlug={shopSlug} value={to} onChange={(p) => { setTo(p); setSure(false); }} />
            </div>
            <label className="gf-field">
              <span>선물할 금액</span>
              <input
                inputMode="numeric"
                value={amount ? amount.toLocaleString("ko-KR") : ""}
                onChange={(e) => {
                  setAmount(Number(e.target.value.replace(/\D/g, "").slice(0, 9)) || 0);
                  setSure(false);
                }}
                placeholder="원하는 금액을 적어 주세요"
              />
            </label>
            <div className="gf-quick">
              {QUICK.map((n) => (
                <button key={n} type="button" onClick={() => { setAmount((a) => a + n); setSure(false); }}>
                  +{n.toLocaleString("ko-KR")}
                </button>
              ))}
            </div>
            <MessageField value={message} onChange={setMessage} />
            {problem || error ? <p className="gf-err">{problem ?? error}</p> : null}
            {sure && ready ? (
              <div className="gf-sure">
                <p>
                  <b>{to!.name}</b>님에게 <b>{formatKRW(amount)}</b>을 보낼까요? 보낸 뒤에는 취소할 수 없어요.
                </p>
                <div>
                  <button type="button" onClick={() => setSure(false)} disabled={busy}>
                    아니요
                  </button>
                  <button type="button" className="gf-go" onClick={() => void send()} disabled={busy}>
                    {busy ? "보내는 중…" : "보내기"}
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="gf-go" disabled={!ready} onClick={() => setSure(true)}>
                선물하기
              </button>
            )}
            <p className="gf-note">받는 사람 잔액에 바로 들어가요. 등급에 쓰이는 누적 충전 금액은 오르지 않아요.</p>
          </div>
        )}
      </section>

      <section className="gf-card">
        <h3 className="gf-h">주고받은 선물</h3>
        {rowsFailed ? (
          <p className="gf-none">기록을 불러오지 못했어요.</p>
        ) : !rows ? (
          <p className="gf-none">
            <Loader2 className="size-4 animate-spin" />
          </p>
        ) : rows.length === 0 ? (
          <p className="gf-none">아직 주고받은 선물이 없어요</p>
        ) : (
          <ul className="gf-log">
            {rows.map((r) => (
              <li key={`${r.kind}-${r.id}-${r.sent}`}>
                <span className={`gf-dir ${r.sent ? "" : "is-in"}`}>{r.sent ? <ArrowUpRight className="size-4" /> : <ArrowDownLeft className="size-4" />}</span>
                <div>
                  <b>{r.title}</b>
                  <p>{r.sent ? `${r.name}님에게 보냄` : `${r.name}님에게 받음`}</p>
                  {r.message ? <q>{r.message}</q> : null}
                </div>
                <small>
                  {new Date(r.at).toLocaleDateString("ko-KR", { month: "long", day: "numeric" })}
                  {r.failed ? <em className="is-bad">지급 실패</em> : r.sent ? <em>{r.opened ? "열어 봤어요" : "아직 안 열었어요"}</em> : null}
                </small>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
