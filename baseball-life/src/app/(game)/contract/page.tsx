'use client';
import { useState } from 'react';
import { useView } from '@/lib/client';
import { Badge, Card, Empty, ErrorBox, Spinner, Stat, Table, Td, Toast, Tr } from '@/components/ui';
import { EventCard } from '@/components/EventCard';

const TYPE: Record<string, string> = { ROOKIE: '신인 계약', RENEW: '연봉 협상', FA: 'FA 계약', TRADE: '트레이드', TRAINEE: '입단 테스트' };

export default function Contract() {
  const { data: d, error, reload } = useView('contract');
  const [msg, setMsg] = useState('');
  if (error) return <ErrorBox message={error} />;
  if (!d) return <Spinner />;
  return (
    <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
      <div className="space-y-4">
        {d.events.length > 0 && d.events.map((e: any) => <EventCard key={e.id} e={{ ...e, blocking: true }} onDone={(m) => { setMsg(m); reload(); }} />)}
        <Card title="현재 계약">
          {!d.pro ? (
            <Empty>아마추어 선수는 구단과 계약하지 않습니다.<br />드래프트(9월 15일)에서 지명받으면 신인 계약을 제안받습니다.</Empty>
          ) : d.current ? (
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-4"><Stat label="구단" value={d.current.teamName.split(' ').slice(-1)[0] ?? d.current.teamName} sub={d.current.teamName} /><Stat label="연봉" value={d.current.salaryText} sub={TYPE[d.current.type] ?? d.current.type} /><Stat label="계약금" value={d.current.bonusText} /><Stat label="계약 기간" value={`${d.current.startYear}~${d.current.endYear}`} sub={`${d.current.years}년`} /></div>
          ) : <Empty>활성 계약이 없습니다.</Empty>}
          {d.pro && <div className="mt-5 grid grid-cols-3 gap-4 border-t border-line pt-4"><Stat label="시장 적정 연봉" value={d.marketText} sub="기량·나이 기준" /><Stat label="프로 경력" value={`${d.proYears}시즌`} sub={d.faEligibleIn > 0 ? `FA까지 ${d.faEligibleIn}시즌` : 'FA 자격 보유'} tone={d.faEligibleIn === 0 ? 'good' : undefined} /><Stat label="보유 현금" value={`${d.cash.toLocaleString()}만`} /></div>}
        </Card>
        <Card title="계약 이력" pad={false}>
          {d.history.length === 0 ? <Empty>계약 이력이 없습니다.</Empty> : <Table head={['연도', '구단', '구분', '기간', '연봉', '계약금', '상태']}>{d.history.map((c: any) => <Tr key={c.id}><Td left>{c.year}</Td><Td left>{c.team}</Td><Td>{TYPE[c.type] ?? c.type}</Td><Td>{c.years}년</Td><Td className="font-semibold">{c.salary}</Td><Td>{c.bonus}</Td><Td>{c.active ? <Badge tone="green">유효</Badge> : <Badge>종료</Badge>}</Td></Tr>)}</Table>}
        </Card>
      </div>
      <div className="space-y-4">
        <Card title="연봉 협상·FA 안내">
          <ul className="space-y-2 text-[12.5px] leading-relaxed text-sub">
            <li>• 매년 <b className="text-ink">11월 1일</b> 시즌 결산 후 구단이 다음 시즌 연봉을 제시합니다.</li>
            <li>• 요구액이 높을수록 성사 확률은 낮아지고, 실패하면 감독 신뢰와 사기가 떨어집니다.</li>
            <li>• 프로 <b className="text-ink">8시즌</b>을 채우면 FA 자격을 얻어 여러 구단의 제안을 비교할 수 있습니다.</li>
            <li>• 제시안을 방치하면 12월에 구단 제시안으로 자동 계약됩니다.</li>
          </ul>
        </Card>
        <Card title="구단 연봉 총액 (추정)" pad={false}>
          <Table head={['팀', '총액']}>{d.payroll.map((p: any) => <Tr key={p.id}><Td left>{p.name}</Td><Td>{p.text}</Td></Tr>)}</Table>
        </Card>
      </div>
      {msg && <Toast msg={msg} tone="good" onClose={() => setMsg('')} />}
    </div>
  );
}
