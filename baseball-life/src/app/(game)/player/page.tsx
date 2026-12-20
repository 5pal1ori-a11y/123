'use client';
import { useView, POS_KO } from '@/lib/client';
import { Badge, Bar, Card, Empty, ErrorBox, RatingBar, Spinner, Stat, Table, Td, Tr, Spark } from '@/components/ui';

export default function PlayerPage() {
  const { data: d, error } = useView('player');
  if (error) return <ErrorBox message={error} />;
  if (!d) return <Spinner />;
  const p = d.profile;
  const R = p.ratings;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Card pad={false}>
          <div className="flex flex-wrap items-center gap-5 p-5">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl text-[28px] font-bold text-white" style={{ background: p.team?.color ?? '#0b6b3a' }}>{p.jersey ?? '–'}</div>
            <div className="min-w-0 flex-1"><h1 className="text-[24px] font-bold tracking-tight">{p.name}</h1><div className="mt-1 flex flex-wrap gap-1.5"><Badge tone="green">{p.positionLabel}</Badge><Badge>{p.levelLabel}</Badge><Badge tone="blue">{p.growthType}</Badge><Badge>{p.personalityLabel}</Badge></div><p className="mt-2 text-[12.5px] text-sub">{p.personalityDesc}</p></div>
            <div className="grid grid-cols-3 gap-5"><Stat label="종합" value={p.ovr} sub={`등급 ${p.grade}`} /><Stat label="잠재력" value={Math.round(p.potential)} /><Stat label="성장" value={Math.round(R.common.find((r: any) => r.key === 'growth').value)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 border-t border-line p-5 text-[13px] sm:grid-cols-4">
            <div><span className="text-mute">생년월일</span><div className="font-medium">{p.birth} (만 {p.age}세)</div></div>
            <div><span className="text-mute">신체</span><div className="font-medium">{p.heightCm}cm / {p.weightKg}kg</div></div>
            <div><span className="text-mute">투타</span><div className="font-medium">{p.throws === 'R' ? '우투' : '좌투'} {p.bats === 'R' ? '우타' : p.bats === 'L' ? '좌타' : '양타'}</div></div>
            <div><span className="text-mute">소속</span><div className="font-medium">{p.team?.name ?? '무소속'}</div></div>
            {p.velocityKmh && <div><span className="text-mute">직구 구속</span><div className="font-medium">{p.velocityKmh}km/h</div></div>}
          </div>
        </Card>
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="타자 능력치" right={p.ratings.primary === 'bat' ? <Badge tone="green">주 능력</Badge> : <Badge>참고</Badge>}><div className="space-y-2">{R.bat.map((r: any) => <RatingBar key={r.key} label={r.label} value={r.value} cap={r.cap} dim={R.primary !== 'bat'} />)}</div></Card>
          <Card title="투수 능력치" right={R.primary === 'pit' ? <Badge tone="green">주 능력</Badge> : <Badge>참고</Badge>}><div className="space-y-2">{R.pit.map((r: any) => <RatingBar key={r.key} label={r.label} value={r.value} cap={r.cap} dim={R.primary !== 'pit'} />)}</div></Card>
        </div>
        <Card title="공통 능력치" right={<span className="text-[11px] text-mute">연한 막대 = 성장 한계</span>}>
          <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">{R.common.map((r: any) => <RatingBar key={r.key} label={r.label} value={r.value} cap={r.key === 'potential' || r.key === 'growth' ? undefined : r.cap} />)}</div>
        </Card>
        <Card title="부상 이력">
          {d.injuries.length === 0 ? <Empty>부상 이력이 없습니다. 몸 관리가 잘 되고 있어요.</Empty> : (
            <Table head={['발생일', '부위', '진단', '정도', '복귀']}>{d.injuries.map((i: any) => <Tr key={i.id}><Td left>{i.start}</Td><Td>{i.part}</Td><Td>{i.text}</Td><Td>{i.severity}</Td><Td>{i.end ?? `${i.expected} 예정`}</Td></Tr>)}</Table>
          )}
        </Card>
      </div>
      <div className="space-y-4">
        <Card title="상태">
          <div className="space-y-3"><Bar label="컨디션" right={p.condition} value={p.condition} /><Bar label="피로도" right={p.fatigue} value={p.fatigue} color={p.fatigue < 40 ? 'bg-brand' : p.fatigue < 70 ? 'bg-amber-500' : 'bg-bad'} /><Bar label="사기" right={p.morale} value={p.morale} color="bg-navy" /><Bar label="감독 신뢰" right={p.trust} value={p.trust} color="bg-navy" /><Bar label="인지도" right={p.fame} value={p.fame} color="bg-navy" /></div>
          <div className="mt-3 flex flex-wrap gap-1.5">{p.injury && <Badge tone="red">{p.injury.part} 부상 · {p.injury.daysLeft}일</Badge>}{p.slump && <Badge tone="amber">슬럼프 · {p.slump.daysLeft}일</Badge>}{p.returning && <Badge tone="amber">복귀 후 감각 회복 중</Badge>}{!p.injury && !p.slump && !p.returning && <Badge tone="green">이상 없음</Badge>}</div>
        </Card>
        <Card title="종합 능력치 추이">{d.hist.length < 2 ? <Empty>매월 1일에 기록됩니다.</Empty> : <Spark data={d.hist.map((h: any) => h.o)} labels={d.hist.map((h: any) => h.d.slice(2, 7))} />}</Card>
        {d.scout && (
          <Card title="스카우트 평가">
            <div className="mb-3 grid grid-cols-2 gap-3"><Stat label="드래프트 예상" value={d.scout.estPick} /><Stat label="평가 순위" value={`${d.scout.rank}/${d.scout.total}`} /></div>
            <ul className="divide-y divide-line text-[12.5px]">{d.scout.top.slice(0, 8).map((s: any) => <li key={s.id} className={`flex items-center gap-2 py-1.5 ${s.me ? 'font-semibold text-brand' : ''}`}><span className="tnum w-6 text-mute">{s.rank}</span><span className="flex-1">{s.name}</span><span className="text-sub">{POS_KO[s.pos]}</span><span className="tnum w-10 text-right">{s.score}</span></li>)}</ul>
          </Card>
        )}
      </div>
    </div>
  );
}
