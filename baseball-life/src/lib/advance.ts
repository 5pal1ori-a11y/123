'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from './client';

export interface Plan { action: string; intensity: 1 | 2 | 3; target?: string; nutrition?: string }
export interface AdvanceResult { status: 'OK' | 'MATCH' | 'BLOCKED' | 'RETIRED'; days: number; message?: string; blockedBy?: string }

export function useAdvance(onDone?: () => void) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; tone: 'info' | 'bad' | 'good' } | null>(null);
  async function advance(plan: Plan, days: number) {
    setBusy(true);
    try {
      const r = await api<AdvanceResult>('/api/act', { op: 'day', plan, days });
      window.dispatchEvent(new Event('bl:refresh'));
      if (r.status === 'MATCH') { router.push('/match'); return r; }
      if (r.status === 'BLOCKED') setToast({ msg: r.message ?? '결정해야 할 일이 있습니다.', tone: 'bad' });
      else if (r.message) setToast({ msg: r.message, tone: 'info' });
      onDone?.();
      return r;
    } catch (e) {
      setToast({ msg: e instanceof Error ? e.message : '오류', tone: 'bad' });
    } finally { setBusy(false); }
  }
  return { advance, busy, toast, clearToast: () => setToast(null), setToast };
}
