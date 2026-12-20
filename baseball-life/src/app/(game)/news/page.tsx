'use client';
import { useState } from 'react';
import { useView, CAT_KO } from '@/lib/client';
import { Badge, Btn, Card, Empty, ErrorBox, Spinner, Tabs } from '@/components/ui';

const CATS = [{ id: 'ALL', label: '전체' }, { id: 'PLAYER', label: '내 선수' }, { id: 'LEAGUE', label: '리그' }, { id: 'TRANSACTION', label: '이적·계약' }, { id: 'DRAFT', label: '드래프트' }];

export default function News() {
  const [cat, setCat] = useState('ALL');
  const [page, setPage] = useState(0);
  const { data: d, error } = useView('news', `category=${cat}&page=${page}`);
  if (error) return <ErrorBox message={error} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-[20px] font-bold tracking-tight">뉴스</h1><Tabs tabs={CATS} value={cat} onChange={(v) => { setCat(v); setPage(0); }} /></div>
      {!d ? <Spinner /> : (
        <Card pad={false}>
          {d.items.length === 0 ? <Empty>뉴스가 없습니다.</Empty> : <ul className="divide-y divide-line">{d.items.map((n: any) => (
            <li key={n.id} className="px-4 py-3"><div className="mb-1 flex items-center gap-2"><span className="tnum text-[11.5px] text-mute">{n.date}</span><Badge tone={n.important ? 'amber' : 'gray'}>{CAT_KO[n.category] ?? n.category}</Badge></div><div className="text-[14px] font-semibold leading-snug">{n.headline}</div>{n.body && <p className="mt-0.5 text-[12.5px] leading-relaxed text-sub">{n.body}</p>}</li>))}</ul>}
          <div className="flex items-center justify-between border-t border-line px-4 py-2.5 text-[12px] text-sub"><span>총 {d.total}건</span><div className="flex gap-1"><Btn size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>이전</Btn><Btn size="sm" variant="secondary" disabled={(page + 1) * 30 >= d.total} onClick={() => setPage(page + 1)}>다음</Btn></div></div>
        </Card>
      )}
    </div>
  );
}
