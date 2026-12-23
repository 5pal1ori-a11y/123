"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, Check, Copy, KeyRound, Search, ShieldCheck, X } from "lucide-react";
import { currentAccountUrl, MFA_ACCOUNT_HOST } from "@/lib/domain";
import { parseDelivered } from "./delivered-code";
import type { UserOrder } from "./user-dashboard-types";
import { EmptyVoxels } from "./brand";

type Entry = { code: string; url: string; orderId: string; productName: string; createdAt: string };

/** 확인 페이지로 열 수 있는 주소 — 계정 확인 서비스(MFA)만 */
const VERIFY_HOSTS = new Set([MFA_ACCOUNT_HOST]);

function safeVerifyUrl(raw: string): string | null {
  try {
    const u = new URL(currentAccountUrl(raw.trim()));
    if (u.protocol !== "https:") return null;
    if (!VERIFY_HOSTS.has(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function norm(s: string) {
  return s.replace(/[\s-]/g, "").toUpperCase();
}

/**
 * 쇼핑 → 계정확인
 * 구매한 계정 코드를 새 창으로 옮기지 않고 이 화면 안에서 바로 확인 · 적용해요.
 */
export function UserVerifyTab({ orders, loggedIn }: { orders: UserOrder[]; loggedIn: boolean }) {
  const searchParams = useSearchParams();
  const entries = useMemo<Entry[]>(() => {
    const out: Entry[] = [];
    for (const o of orders) {
      if (!o.dispensedCode) continue;
      for (const p of parseDelivered(o.dispensedCode)) {
        const url = p.url ? safeVerifyUrl(p.url) : null;
        if (url) out.push({ code: p.code, url, orderId: o.id, productName: o.productName, createdAt: o.createdAt });
      }
    }
    return out;
  }, [orders]);

  const [query, setQuery] = useState(() => searchParams.get("code") ?? "");
  const [active, setActive] = useState<Entry | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  // ?code= 로 들어오면 그 코드를 바로 열어요
  useEffect(() => {
    const c = searchParams.get("code");
    if (!c) return;
    const hit = entries.find((e) => norm(e.code) === norm(c));
    if (hit) setActive(hit);
  }, [searchParams, entries]);

  function lookup(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const q = query.trim();
    if (!q) return;
    const asUrl = safeVerifyUrl(q);
    if (asUrl) {
      const hit = entries.find((x) => x.url === asUrl);
      setActive(hit ?? { code: "", url: asUrl, orderId: "", productName: "붙여 넣은 확인 링크", createdAt: "" });
      return;
    }
    const hit = entries.find((x) => norm(x.code) === norm(q));
    if (hit) setActive(hit);
    else setErr("내 구매 내역에서 이 코드를 찾지 못했어요. 확인 링크(https://acc.doesmc.xyz/…)를 붙여 넣어도 돼요.");
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      setTimeout(() => setCopied((c) => (c === code ? null : c)), 1500);
    } catch {
      /* 무시 */
    }
  }

  if (!loggedIn) {
    return (
      <div className="vf-empty">
        <EmptyVoxels />
        <p>로그인하면 구매한 계정 코드를 여기서 바로 확인할 수 있어요.</p>
      </div>
    );
  }

  return (
    <div className="vf-wrap">
      <form className="vf-search" onSubmit={lookup}>
        <Search className="size-4" aria-hidden />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="코드 또는 확인 링크를 붙여 넣으세요"
          maxLength={300}
        />
        <button type="submit" disabled={!query.trim()}>
          확인하기
        </button>
      </form>
      {err ? <p className="vf-err">{err}</p> : null}

      {active ? (
        <section className="vf-viewer">
          <header>
            <ShieldCheck className="size-4" />
            <div className="min-w-0">
              <b>{active.productName}</b>
              {active.code ? <code>{active.code}</code> : null}
            </div>
            {active.code ? (
              <button type="button" onClick={() => void copy(active.code)}>
                {copied === active.code ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copied === active.code ? "복사됨" : "코드 복사"}
              </button>
            ) : null}
            <a href={active.url} target="_blank" rel="noopener noreferrer">
              새 창 <ArrowUpRight className="size-3.5" />
            </a>
            <button type="button" className="vf-close" aria-label="닫기" onClick={() => setActive(null)}>
              <X className="size-4" />
            </button>
          </header>
          <iframe
            key={active.url}
            src={active.url}
            title="계정 확인"
            className="vf-frame"
            referrerPolicy="no-referrer"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />
          <p className="vf-note">화면이 비어 보이면 확인 서비스가 다른 사이트 안에서 열리는 걸 막은 경우예요. ‘새 창’으로 열어 주세요.</p>
        </section>
      ) : null}

      <section className="vf-list">
        <h3>
          <KeyRound className="size-4" /> 내 계정 코드 <span>{entries.length}개</span>
        </h3>
        {entries.length === 0 ? (
          <div className="vf-empty is-inline">
            <p>아직 확인할 계정 코드가 없어요. 계정을 구매하면 여기에 모여요.</p>
          </div>
        ) : (
          <ul>
            {entries.map((e) => (
              <li key={`${e.orderId}-${e.code}`} className={active?.url === e.url ? "is-on" : ""}>
                <div className="min-w-0">
                  <b>{e.productName}</b>
                  <code>{e.code}</code>
                  <small>{new Date(e.createdAt).toLocaleDateString("ko-KR")}</small>
                </div>
                <button type="button" onClick={() => void copy(e.code)} aria-label="코드 복사">
                  {copied === e.code ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                </button>
                <button type="button" className="is-primary" onClick={() => setActive(e)}>
                  코드 적용하기
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
