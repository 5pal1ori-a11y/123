"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { shopHeaders } from "@/lib/shop-client";
import type { InventoryItem } from "@/lib/types";

function lines(text: string) {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/**
 * 상품 재고 편집기 — 판매 가능한 재고가 한 줄에 하나씩 들어 있는 입력칸.
 * 줄을 지우면 그 재고가 삭제되고, 줄을 더하면 재고가 추가돼요.
 * 결제 대기·판매된 재고는 기록이라 여기서 건드리지 않아요.
 */
export function AdminStockEditor({
  shopSlug,
  productId,
  refreshKey = 0,
  demoMode,
  label = "제품 재고 (한 줄에 하나)",
  placeholder = "XXXX-XXXX-XXXX\nYYYY-YYYY-YYYY",
  onMessage,
  onChanged,
}: {
  shopSlug: string;
  productId: string;
  refreshKey?: number;
  demoMode?: boolean;
  label?: string;
  placeholder?: string;
  onMessage: (msg: string) => void;
  onChanged: () => Promise<void> | void;
}) {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const available = useMemo(
    () => items.filter((i) => i.status === "available").sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [items],
  );
  const counts = useMemo(() => {
    const c = { locked: 0, sold: 0 };
    for (const i of items) if (i.status !== "available") c[i.status] += 1;
    return c;
  }, [items]);

  const load = useCallback(async () => {
    if (!productId || demoMode) {
      setItems([]);
      setText("");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/inventory?productId=${encodeURIComponent(productId)}`, {
        credentials: "include",
        headers: shopHeaders(shopSlug, false),
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as { inventories?: InventoryItem[]; error?: string };
      if (!res.ok) {
        onMessage(data.error ?? "재고를 불러오지 못했어요");
        return;
      }
      const list = data.inventories ?? [];
      setItems(list);
      setText(
        list
          .filter((i) => i.status === "available")
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .map((i) => i.codeValue)
          .join("\n"),
      );
    } finally {
      setLoading(false);
    }
  }, [productId, shopSlug, demoMode, onMessage]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  /** 지금 입력칸과 저장된 재고의 차이: 지울 재고 id, 더할 코드 */
  const diff = useMemo(() => {
    const want = new Map<string, number>();
    for (const l of lines(text)) want.set(l, (want.get(l) ?? 0) + 1);
    const removeIds: string[] = [];
    for (const i of available) {
      const n = want.get(i.codeValue) ?? 0;
      if (n > 0) want.set(i.codeValue, n - 1);
      else removeIds.push(i.id);
    }
    const add: string[] = [];
    for (const [code, n] of want) for (let k = 0; k < n; k++) add.push(code);
    return { removeIds, add };
  }, [text, available]);

  const dirty = diff.removeIds.length > 0 || diff.add.length > 0;

  async function save() {
    if (demoMode) {
      onMessage("데모에서는 재고가 바뀌지 않아요.");
      return;
    }
    if (!dirty) return;
    if (
      diff.removeIds.length &&
      !window.confirm(`재고 ${diff.removeIds.length}개를 지우고 ${diff.add.length}개를 더할까요?`)
    )
      return;
    setBusy(true);
    try {
      let added = 0;
      let deleted = 0;
      let duplicates = 0;
      if (diff.removeIds.length) {
        const res = await fetch("/api/inventory", {
          method: "DELETE",
          credentials: "include",
          headers: shopHeaders(shopSlug),
          body: JSON.stringify({ ids: diff.removeIds }),
        });
        const data = (await res.json().catch(() => ({}))) as { deleted?: number; error?: string };
        if (!res.ok) {
          onMessage(data.error ?? "재고 삭제 실패");
          return;
        }
        deleted = data.deleted ?? 0;
      }
      if (diff.add.length) {
        const res = await fetch("/api/inventory", {
          method: "POST",
          credentials: "include",
          headers: shopHeaders(shopSlug),
          body: JSON.stringify({ productId, codes: diff.add }),
        });
        const data = (await res.json().catch(() => ({}))) as { added?: number; duplicates?: number; error?: string };
        if (!res.ok) {
          onMessage(data.error ?? "재고 추가 실패");
          await load();
          return;
        }
        added = data.added ?? diff.add.length;
        duplicates = data.duplicates ?? 0;
      }
      const parts = [];
      if (added) parts.push(`${added}개 추가`);
      if (deleted) parts.push(`${deleted}개 삭제`);
      if (duplicates) parts.push(`중복 ${duplicates}개 제외`);
      onMessage(`재고 저장됨 · ${parts.join(" · ") || "변경 없음"}`);
      await load();
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  const lineCount = lines(text).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-white">
          {label} <span className="ml-1 text-xs font-medium text-neutral-500">{lineCount}줄</span>
        </p>
        <button type="button" className="toss-admin-ghost" onClick={() => void load()} disabled={loading || busy}>
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} /> 새로고침
        </button>
      </div>
      <div className="relative">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          disabled={loading && items.length === 0}
          className="toss-admin-field min-h-[220px] resize-y font-mono text-xs leading-relaxed"
        />
        {loading && items.length === 0 ? (
          <span className="absolute inset-0 flex items-center justify-center">
            <Loader2 className="size-5 animate-spin text-neutral-500" />
          </span>
        ) : null}
      </div>
      <p className="text-xs text-neutral-500">
        줄을 지우면 재고가 삭제되고, 새 줄을 쓰면 재고가 추가돼요. 저장을 눌러야 반영돼요.
        {counts.locked || counts.sold
          ? ` (결제 대기 ${counts.locked}개 · 판매됨 ${counts.sold}개는 기록이라 여기 보이지 않아요)`
          : ""}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void save()}
          disabled={!productId || !dirty || busy}
          className="toss-admin-primary vx-btn-press w-full disabled:opacity-35 sm:w-auto sm:min-w-[200px]"
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : null}
          재고 저장
        </button>
        {dirty ? (
          <span className="text-xs text-amber-300">
            저장 안 됨 · {diff.add.length ? `+${diff.add.length}` : ""}
            {diff.add.length && diff.removeIds.length ? " / " : ""}
            {diff.removeIds.length ? `−${diff.removeIds.length}` : ""}
          </span>
        ) : null}
        {dirty ? (
          <button type="button" className="toss-admin-ghost" onClick={() => void load()} disabled={busy}>
            되돌리기
          </button>
        ) : null}
      </div>
    </div>
  );
}
