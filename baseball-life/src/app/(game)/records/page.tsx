'use client';
import { useState } from 'react';
import { useView, f3, f2, SCOPE_KO } from '@/lib/client';
import { Card, Empty, ErrorBox, Spinner, Table, Td, Tabs, Tr } from '@/components/ui';

export default function Records() {
  const { data: d, error } = useView('records');
  const [tab, setTab] = useState<'season' | 'career' | 'games'>('season');
  if (error) return <ErrorBox message={error} />;
  if (!d) return <Spinner />;
  const pit = d.isPitcher;
  const batHead = ['시즌', '구분', '팀', '경기', '타석', '타수', '안타', '2루타', '3루타', '홈런', '타점', '득점', '도루', '볼넷', '삼진', '타율', '출루율', '장타율', 'OPS'];
  const pitHead = ['시즌', '구분', '팀', '경기', '선발', '승', '패', '세', '홀', '이닝', '피안타', '피홈런', '볼넷', '탈삼진', '자책', 'ERA', 'WHIP'];
  const batRow = (s: any, lead: any[]) => <>{lead}<Td>{s.bat.g}</Td><Td>{s.bat.pa}</Td><Td>{s.bat.ab}</Td><Td>{s.bat.h}</Td><Td>{s.bat.d2}</Td><Td>{s.bat.d3}</Td><Td>{s.bat.hr}</Td><Td>{s.bat.rbi}</Td><Td>{s.bat.r}</Td><Td>{s.bat.sb}</Td><Td>{s.bat.bb}</Td><Td>{s.bat.so}</Td><Td className="font-semibold">{f3(s.bat.avg)}</Td><Td>{f3(s.bat.obp)}</Td><Td>{f3(s.bat.slg)}</Td><Td className="font-semibold">{f3(s.bat.ops)}</Td></>;
  const pitRow = (s: any, lead: any[]) => <>{lead}<Td>{s.pit.g}</Td><Td>{s.pit.gs}</Td><Td>{s.pit.w}</Td><Td>{s.pit.l}</Td><Td>{s.pit.sv}</Td><Td>{s.pit.hd}</Td><Td>{s.pit.ip}</Td><Td>{s.pit.h}</Td><Td>{s.pit.hr}</Td><Td>{s.pit.bb}</Td><Td>{s.pit.so}</Td><Td>{s.pit.er}</Td><Td className="font-semibold">{f2(s.pit.era)}</Td><Td>{f2(s.pit.whip)}</Td></>;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-[20px] font-bold tracking-tight">{d.profile.name} 기록</h1><Tabs tabs={[{ id: 'season', label: '시즌별' }, { id: 'career', label: '통산' }, { id: 'games', label: '경기별' }]} value={tab} onChange={setTab} /></div>
      {tab === 'season' && (
        <Card title={pit ? '투수 시즌 기록' : '타자 시즌 기록'} pad={false}>
          {d.seasons.length === 0 ? <Empty>아직 출전 기록이 없습니다. 경기에 출전하면 여기에 쌓입니다.</Empty> : (
            <Table head={pit ? pitHead : batHead}>{d.seasons.map((s: any, i: number) => <Tr key={i}>{(pit ? pitRow : batRow)(s, [<Td key="a" left>{s.season}</Td>, <Td key="b">{SCOPE_KO[s.scope] ?? s.scope}</Td>, <Td key="c">{s.team}</Td>])}</Tr>)}</Table>
          )}
          {d.seasons.length > 0 && pit === false && d.seasons.some((s: any) => s.pit.g > 0) && <p className="px-4 pb-3 text-[11.5px] text-mute">※ 투구 기록은 투수 포지션일 때 표시됩니다.</p>}
        </Card>
      )}
      {tab === 'career' && (
        <Card title="통산 기록" pad={false}>
          {d.career.length === 0 ? <Empty>통산 기록이 없습니다.</Empty> : <Table head={pit ? pitHead.slice(1) : batHead.slice(1)}>{d.career.map((s: any, i: number) => <Tr key={i}>{(pit ? pitRow : batRow)(s, [<Td key="b" left>{SCOPE_KO[s.scope] ?? s.scope}</Td>, <Td key="c">통산</Td>])}</Tr>)}</Table>}
        </Card>
      )}
      {tab === 'games' && (
        <Card title="최근 출전 경기 (최대 25경기)">
          {d.gameLog.length === 0 ? <Empty>출전한 경기가 없습니다.</Empty> : <ul className="divide-y divide-line text-[13px]">{d.gameLog.map((g: any) => <li key={g.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2"><span className="tnum w-14 text-mute">{g.date.slice(2)}</span><span className="w-20 text-[12px] text-sub">{g.kind}</span><span className="tnum w-14">{g.score}</span><span className="flex-1 font-medium">{g.bat ?? ''}{g.bat && g.pit ? ' / ' : ''}{g.pit ?? ''}</span></li>)}</ul>}
        </Card>
      )}
    </div>
  );
}
