"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy } from "lucide-react";
import { currentAccountUrl } from "@/lib/domain";
import { shopPath, useShopBase } from "@/lib/shop-nav";

export type ParsedCode = { code: string; url: string | null };

const URL_RE = /https?:\/\/[^\s]+/i;

/**
 * 지급 내용을 코드 단위로 나눠요.
 * - MFA 연동 상품: "코드: XXXX\n확인: https://…" → 코드와 적용 주소
 * - 일반 재고: 지급 내용 그대로
 */
export function parseDelivered(raw: string): ParsedCode[] {
  const text = currentAccountUrl(raw).replace(/\r/g, "").trim();
  if (!text) return [];
  if (/^\s*코드\s*:/m.test(text)) {
    const out: ParsedCode[] = [];
    let cur: ParsedCode | null = null;
    for (const line of text.split("\n")) {
      const code = /^\s*코드\s*:\s*(.+)$/.exec(line);
      const link = /^\s*(?:확인|적용|링크)\s*:\s*(\S+)/.exec(line);
      if (code) {
        if (cur) out.push(cur);
        cur = { code: code[1]!.trim(), url: null };
      } else if (link && cur) {
        cur.url = URL_RE.test(link[1]!) ? link[1]! : null;
      }
    }
    if (cur) out.push(cur);
    if (out.length) return out;
  }
  return [{ code: text, url: null }];
}

/** 코드만 보여주고, 복사 · 바로 적용하기 버튼을 붙여요 */
export function DeliveredCodes({ raw, className = "" }: { raw: string; className?: string }) {
  const items = parseDelivered(raw);
  const base = useShopBase();
  const [copied, setCopied] = useState<number | null>(null);

  async function copy(i: number, code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(i);
      setTimeout(() => setCopied((c) => (c === i ? null : c)), 1500);
    } catch {
      /* 복사 실패는 조용히 */
    }
  }

  return (
    <ul className={`dc-list ${className}`}>
      {items.map((it, i) => (
        <li key={`${it.code}-${i}`} className="dc-item">
          <code className="dc-code">{it.code}</code>
          <div className="dc-actions">
            <button type="button" className="dc-btn" onClick={() => void copy(i, it.code)}>
              {copied === i ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied === i ? "복사됨" : "복사"}
            </button>
            {it.url ? (
              <Link
                href={shopPath(base, `/dashboard?tab=verify&code=${encodeURIComponent(it.code)}`)}
                className="dc-btn is-primary"
              >
                코드 바로 적용하기 <ArrowRight className="size-3.5" />
              </Link>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
