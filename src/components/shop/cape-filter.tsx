"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, LayoutGrid, Search } from "lucide-react";
import { CapeFaceImg } from "@/components/capes/cape-face";
import { CAPE_BY_TYPE } from "@/lib/capes-data";

/** 망토로 찾기 — 지금 파는 계정이 가진 망토만 개수와 함께 고른다 */
export function CapeFilter({
  counts,
  total,
  value,
  onChange,
}: {
  counts: Map<string, number>;
  total: number;
  value: string | null;
  onChange: (type: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  const rows = useMemo(() => {
    const word = q.trim().toLowerCase();
    return [...counts]
      .flatMap(([type, n]) => (CAPE_BY_TYPE[type] ? [{ type, n, cape: CAPE_BY_TYPE[type]! }] : []))
      .filter((r) => !word || r.cape.title.toLowerCase().includes(word) || r.type.includes(word))
      .sort((a, b) => b.n - a.n || a.cape.title.localeCompare(b.cape.title));
  }, [counts, q]);

  const picked = value ? CAPE_BY_TYPE[value] : null;
  const choose = (type: string | null) => {
    onChange(type);
    setOpen(false);
    setQ("");
  };

  return (
    <div className="cf-root" ref={ref}>
      <button type="button" className={`cf-btn ${picked ? "is-on" : ""}`} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {picked ? <CapeFaceImg hash={picked.hash} width={13} alt="" /> : null}
        <span>{picked ? picked.title : "망토로 찾기"}</span>
        <ChevronDown className="size-4" aria-hidden />
      </button>
      {open ? (
        <div className="cf-pop">
          <label className="cf-search">
            <Search className="size-4" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="망토 이름 검색" aria-label="망토 이름 검색" maxLength={40} />
          </label>
          <ul role="listbox" aria-label="망토">
            {!q.trim() ? (
              <li role="option" aria-selected={!value}>
                <button type="button" onClick={() => choose(null)}>
                  <i>
                    <LayoutGrid className="size-4" aria-hidden />
                  </i>
                  <span>전체</span>
                  {!value ? <Check className="size-4" aria-hidden /> : null}
                  <em>{total}</em>
                </button>
              </li>
            ) : null}
            {rows.map((r) => (
              <li key={r.type} role="option" aria-selected={value === r.type}>
                <button type="button" onClick={() => choose(r.type)}>
                  <i>
                    <CapeFaceImg hash={r.cape.hash} width={20} alt="" />
                  </i>
                  <span>{r.cape.title}</span>
                  {value === r.type ? <Check className="size-4" aria-hidden /> : null}
                  <em>{r.n}</em>
                </button>
              </li>
            ))}
          </ul>
          {rows.length === 0 ? <p className="cf-none">{q.trim() ? "그 이름의 망토를 가진 계정이 없어요" : "망토가 있는 계정이 지금은 없어요"}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
