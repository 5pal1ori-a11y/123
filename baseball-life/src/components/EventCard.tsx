'use client';
import { useState } from 'react';
import { api } from '@/lib/client';
import { Badge, Btn, Card } from '@/components/ui';

export interface EventItem { id: string; kind: string; title: string; body: string; choices: { id: string; label: string; hint?: string }[]; date: string; blocking?: boolean; expiresAt?: string | null }

export function EventCard({ e, onDone }: { e: EventItem; onDone: (msg: string) => void }) {
  const [busy, setBusy] = useState(false);
  async function pick(id: string) {
    setBusy(true);
    try {
      const r = await api<{ ok: boolean; message: string }>('/api/act', { op: 'event', id: e.id, choiceId: id });
      window.dispatchEvent(new Event('bl:refresh'));
      onDone(r.message || '선택이 반영되었습니다.');
    } catch (er) { onDone(er instanceof Error ? er.message : '오류'); } finally { setBusy(false); }
  }
  return (
    <Card title={<span className="flex items-center gap-2">{e.title}{e.blocking && <Badge tone="red">결정 필요</Badge>}</span>} right={<span className="text-[11px] text-mute">{e.date}{e.expiresAt ? ` · ~${e.expiresAt.slice(5)}` : ''}</span>}>
      <p className="mb-3 text-[13.5px] leading-relaxed text-ink">{e.body}</p>
      <div className="grid gap-2">{e.choices.map((c) => (
        <button key={c.id} disabled={busy} onClick={() => pick(c.id)} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-white px-3.5 py-2.5 text-left transition hover:border-brand hover:bg-brand-soft/50 disabled:opacity-50">
          <span className="text-[13px] font-semibold">{c.label}</span>{c.hint && <span className="text-right text-[11.5px] text-sub">{c.hint}</span>}
        </button>))}</div>
    </Card>
  );
}
export const _unused = Btn;
