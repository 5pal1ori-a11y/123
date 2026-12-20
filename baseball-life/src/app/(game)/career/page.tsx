'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, useView, f3, f2, POS_KO } from '@/lib/client';
import { Badge, Btn, Card, Empty, ErrorBox, Spinner, Stat, Table, Td, Toast, Tr } from '@/components/ui';
import { EventCard } from '@/components/EventCard';

export default function Career() {
  const router = useRouter();
  const { data: d, error, reload } = useView('career');
  const [msg, setMsg] = useState('');
  const [confirm, setConfirm] = useState(false);
  if (error) return <ErrorBox message={error} />;
  if (!d) return <Spinner />;
  const p = d.profile;
  const t = d.proTotals;
  const pit = p.ratings.primary === 'pit';
  async function retire() { await api('/api/act', { op: 'retire' }); window.dispatchEvent(new Event('bl:refresh')); setConfirm(false); reload(); }
  return (
    <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
      <div className="space-y-4">
        <div>
          <h2 className="mb-2 text-[13px] font-semibold text-sub">결정이 필요한 일 {d.pending.length > 0 && <Badge tone="red">{d.pending.length}</Badge>}</h2>
          {d.pending.length === 0 ? <Card><Empty>지금은 대기 중인 이벤트가 없습니다. 날이 지나면 감독 면담, 스카우트·언론 접촉, 트레이드 제안 등이 찾아옵니다.</Empty></Card> : <div className="space-y-3">{d.pending.map((e: any) => <EventCard key={e.id} e={e} onDone={(m) => { setMsg(m); reload(); }} />)}</div>}
        </div>
        <Card title="커리어 타임라인" pad={false}>
          {d.logs.length === 0 ? <Empty>첫 시즌이 끝나면 시즌 결산이 기록됩니다.</Empty> : <ol className="divide-y divide-line">{[...d.logs].reverse().map((l: any) => <li key={l.id} className="px-4 py-3"><div className="flex items-center gap-2"><span className="tnum text-[15px] font-bold">{l.season}</span><span className="text-[12px] text-sub">만 {l.age}세 · {l.team}</span>{l.data?.awards?.map((a: string) => <Badge key={a} tone="amber">🏅 {a}</Badge>)}<span className="ml-auto text-[11.5px] text-mute">종합 {l.data?.ovr}</span></div><p className="mt-1 text-[12.5px] text-sub">{l.summary}</p></li>)}</ol>}
        </Card>
        {d.awards && d.awards.list.length > 0 && (
          <Card title={`${d.awards.season} KBO 시즌 어워드`} pad={false}><ul className="divide-y divide-line text-[12.5px]">{d.awards.list.map((a: any, i: number) => <li key={i} className="flex items-center gap-3 px-4 py-2"><span className="w-28 font-medium text-sub">{a.title}</span><span className="flex-1 font-semibold">{a.name}</span><span className="text-mute">{a.team}</span><span className="tnum w-16 text-right">{a.value}</span></li>)}</ul></Card>
        )}
        <Card title="최근 선택의 결과" pad={false}>{d.done.length === 0 ? <Empty>아직 내린 결정이 없습니다.</Empty> : <ul className="divide-y divide-line text-[12.5px]">{d.done.map((e: any) => <li key={e.id} className="px-4 py-2.5"><div className="flex items-center gap-2"><span className="tnum text-mute">{e.date.slice(2)}</span><b>{e.title}</b>{e.choice && <Badge>{e.choice}</Badge>}</div>{e.result && <p className="mt-0.5 text-sub">{e.result}</p>}</li>)}</ul>}</Card>
      </div>
      <div className="space-y-4">
        <Card title="프로 통산">
          {t.bat.g + t.pit.g === 0 ? <Empty>프로 데뷔 전입니다.</Empty> : !pit ? <div className="grid grid-cols-3 gap-4"><Stat label="경기" value={t.bat.g} /><Stat label="타율" value={f3(t.bat.avg)} /><Stat label="홈런" value={t.bat.hr} /><Stat label="타점" value={t.bat.rbi} /><Stat label="도루" value={t.bat.sb} /><Stat label="OPS" value={f3(t.bat.ops)} /></div> : <div className="grid grid-cols-3 gap-4"><Stat label="경기" value={t.pit.g} /><Stat label="승-패" value={`${t.pit.w}-${t.pit.l}`} /><Stat label="세이브" value={t.pit.sv} /><Stat label="이닝" value={t.pit.ip} /><Stat label="탈삼진" value={t.pit.so} /><Stat label="ERA" value={f2(t.pit.era)} /></div>}
        </Card>
        {d.scout && <Card title="드래프트 평가"><div className="grid grid-cols-2 gap-4"><Stat label="예상 지명" value={d.scout.estPick} /><Stat label="유망주 순위" value={`${d.scout.rank}위`} sub={`전체 ${d.scout.total}명`} /></div><p className="mt-3 text-[11.5px] leading-relaxed text-mute">종합 기량·잠재력·시즌 성적·스카우트 접촉이 지명 순위에 반영됩니다. 드래프트는 9월 15일입니다.</p></Card>}
        <Card title="선수 생활">
          <div className="space-y-2 text-[13px]"><div className="flex justify-between"><span className="text-sub">나이</span><b>{p.age}세</b></div><div className="flex justify-between"><span className="text-sub">포지션</span><b>{POS_KO[p.position]}</b></div><div className="flex justify-between"><span className="text-sub">소속</span><b>{p.team?.name ?? '-'}</b></div><div className="flex justify-between"><span className="text-sub">종합 / 잠재력</span><b>{p.ovr} / {Math.round(p.potential)}</b></div></div>
          {d.canRetire && <div className="mt-4 border-t border-line pt-4">{!confirm ? <Btn variant="secondary" className="w-full" onClick={() => setConfirm(true)}>은퇴하기</Btn> : <div className="space-y-2"><p className="text-[12.5px] text-bad">정말 은퇴하시겠습니까? 되돌릴 수 없습니다.</p><div className="grid grid-cols-2 gap-2"><Btn variant="danger" onClick={retire}>은퇴 확정</Btn><Btn variant="secondary" onClick={() => setConfirm(false)}>취소</Btn></div></div>}</div>}
          {!d.canRetire && <Btn className="mt-4 w-full" onClick={() => router.push('/new')}>새 선수로 다시 시작</Btn>}
        </Card>
      </div>
      {msg && <Toast msg={msg} tone="good" onClose={() => setMsg('')} />}
    </div>
  );
}
