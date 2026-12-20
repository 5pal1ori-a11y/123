'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

export async function api<T = unknown>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined' && window.location.pathname !== '/') window.location.href = '/';
    throw new Error((data as { error?: string }).error ?? '요청에 실패했습니다.');
  }
  return data as T;
}

export function useView<T = any>(name: string, query = ''): { data: T | null; error: string | null; loading: boolean; reload: () => Promise<void> } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const my = ++seq.current;
    try {
      const d = await api<T>(`/api/view/${name}${query ? '?' + query : ''}`);
      if (my === seq.current) { setData(d); setError(null); }
    } catch (e) {
      if (my === seq.current) setError(e instanceof Error ? e.message : '오류');
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [name, query]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, loading, reload };
}

export const f3 = (v: number) => (Number.isFinite(v) ? v.toFixed(3).replace(/^0\./, '.') : '.000');
export const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '0.00');
export const POS_KO: Record<string, string> = { SP: '선발투수', RP: '중간계투', CP: '마무리', C: '포수', '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수', LF: '좌익수', CF: '중견수', RF: '우익수' };
export const SCOPE_KO: Record<string, string> = { KBO: '1군', KBO2: '2군', POST: '포스트시즌', HS: '고교', UNI: '대학' };
export const CAT_KO: Record<string, string> = { LEAGUE: '리그', PLAYER: '내 선수', MEDIA: '미디어', TRANSACTION: '이적·계약', DRAFT: '드래프트' };
