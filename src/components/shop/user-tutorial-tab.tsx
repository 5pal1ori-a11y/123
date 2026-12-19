"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, ChevronDown, Gift, LifeBuoy, Package, Search, ShieldCheck, UserRound, Wallet } from "lucide-react";
import { shopHeaders } from "@/lib/shop-client";

type Topic = { id: string; title: string; items: { q: string; a: string }[] };

const ICONS: Record<string, typeof BookOpen> = {
  "계정 문제": UserRound,
  "주문 및 배송": Package,
  "보증 및 교체": ShieldCheck,
  "제품 가이드": BookOpen,
  지급: Wallet,
  "초청 보상": Gift,
};

/** 튜토리얼 — 주제별 자주 묻는 질문 (검색 · 펼치기) */
export function UserTutorialTab({ shopSlug }: { shopSlug: string }) {
  const [topics, setTopics] = useState<Topic[] | null>(null);
  const [topic, setTopic] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [openKey, setOpenKey] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/faq", { credentials: "include", headers: shopHeaders(shopSlug, false), cache: "no-store" });
      const d = res.ok ? ((await res.json()) as { topics: Topic[] }) : { topics: [] };
      setTopics(d.topics);
    })();
  }, [shopSlug]);

  const shown = useMemo(() => {
    if (!topics) return [];
    const q = query.trim().toLowerCase();
    return topics
      .filter((t) => topic === "all" || t.id === topic)
      .map((t) => ({
        ...t,
        items: q ? t.items.filter((i) => `${i.q} ${i.a}`.toLowerCase().includes(q)) : t.items,
      }))
      .filter((t) => t.items.length);
  }, [topics, topic, query]);

  const total = topics?.reduce((n, t) => n + t.items.length, 0) ?? 0;

  return (
    <div className="tut-wrap">
      <div className="tut-hero">
        <h2>무엇을 도와드릴까요?</h2>
        <label className="tut-search">
          <Search className="size-4" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="궁금한 내용을 검색해 보세요" maxLength={60} />
        </label>
      </div>

      <div className="tut-body">
        <nav className="tut-topics" aria-label="주제">
          <button type="button" className={topic === "all" ? "is-on" : ""} onClick={() => setTopic("all")}>
            <LifeBuoy className="size-4" /> 모든 주제 <span>{total}</span>
          </button>
          {topics?.map((t) => {
            const Icon = ICONS[t.title] ?? BookOpen;
            return (
              <button key={t.id} type="button" className={topic === t.id ? "is-on" : ""} onClick={() => setTopic(t.id)}>
                <Icon className="size-4" /> {t.title} <span>{t.items.length}</span>
              </button>
            );
          })}
        </nav>

        <div className="tut-list">
          {!topics ? (
            <p className="tut-empty">불러오는 중…</p>
          ) : shown.length === 0 ? (
            <p className="tut-empty">‘{query}’에 맞는 질문이 없어요. 문의하기로 물어봐 주세요.</p>
          ) : (
            shown.map((t) => (
              <section key={t.id} className="tut-sec">
                <h3>{t.title}</h3>
                {t.items.map((it, i) => {
                  const k = `${t.id}-${i}`;
                  const open = openKey === k || Boolean(query.trim());
                  return (
                    <div key={k} className={`tut-item ${open ? "is-open" : ""}`}>
                      <button type="button" onClick={() => setOpenKey(openKey === k ? null : k)} aria-expanded={open}>
                        <span>{it.q}</span>
                        <ChevronDown className="size-4" />
                      </button>
                      <AnimatePresence initial={false}>
                        {open ? (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.22 }}
                            className="tut-a"
                          >
                            <p>{it.a}</p>
                          </motion.div>
                        ) : null}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
