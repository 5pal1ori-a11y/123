'use client';
import Link from 'next/link';
import { useView, f3, f2, POS_KO, CAT_KO } from '@/lib/client';
import { useAdvance } from '@/lib/advance';
import { Badge, Bar, Btn, Card, Empty, ErrorBox, RatingBar, Spinner, Stat, Toast } from '@/components/ui';

export default function Home() {
  const { data: d, error, reload } = useView('dashboard');
  const { advance, busy, toast, clearToast } = useAdvance(() => reload());
  if (error) return <ErrorBox message={error} />;
  if (!d) return <Spinner />;
  const p = d.profile;
  const pitcher = p.ratings.primary === 'pit';
  const plan = d.lastPlan ?? { action: 'REST', intensity: 1, nutrition: 'BALANCED' };
  const retired = d.status === 'RETIRED';
  const todayMine = d.today.find((g: any) => g.mine);
  const ACTION: Record<string, string> = { BATTING: '타격 훈련', PITCHING: '투구 훈련', FIELDING: '수비 훈련', WEIGHT: '웨이트', RUNNING: '러닝', REST: '휴식', REHAB: '재활', LESSON: '개인 레슨' };
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Card pad={false}>
          <div className="flex flex-wrap items-center gap-4 p-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-[22px] font-bold text-white" style={{ background: p.team?.color ?? '#0b6b3a' }}>{p.jersey ?? '–'}</div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><h1 className="text-[20px] font-bold tracking-tight">{p.name}</h1><Badge tone="green">{POS_KO[p.position]}</Badge><Badge>{p.levelLabel}</Badge>{p.injury && <Badge tone="red">부상</Badge>}{p.slump && <Badge tone="amber">슬럼프</Badge>}</div>
              <div className="mt-0.5 text-[12.5px] text-sub">{p.team?.name ?? '무소속'} · 만 {p.age}세 · {p.heightCm}cm/{p.weightKg}kg · {p.throws === 'R' ? '우투' : '좌투'}{p.bats === 'R' ? '우타' : p.bats === 'L' ? '좌타' : '양타'} · {p.personalityLabel}</div>
            </div>
            <div className="flex gap-5"><Stat label="종합" value={p.ovr} sub={`등급 ${p.grade}`} /><Stat label="잠재력" value={Math.round(p.potential)} /><Stat label="인지도" value={p.fame} /></div>
          </div>
          <div className="grid grid-cols-2 gap-4 border-t border-line p-4 sm:grid-cols-4">
            <Bar label="컨디션" right={p.condition} value={p.condition} color={p.condition >= 70 ? 'bg-brand' : p.condition >= 45 ? 'bg-amber-500' : 'bg-bad'} />
            <Bar label="피로도" right={p.fatigue} value={p.fatigue} color={p.fatigue < 40 ? 'bg-brand' : p.fatigue < 70 ? 'bg-amber-500' : 'bg-bad'} />
            <Bar label="사기" right={p.morale} value={p.morale} color="bg-navy" />
            <Bar label="감독 신뢰" right={p.trust} value={p.trust} color="bg-navy" />
          </div>
        </Card>

        <Card title="능력치" right={<Link href="/player" className="text-[12px] text-brand hover:underline">상세 보기 →</Link>}>
          <div className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {(pitcher ? p.ratings.pit : p.ratings.bat).map((r: any) => <RatingBar key={r.key} label={r.label} value={r.value} cap={r.cap} />)}
            {p.ratings.common.filter((r: any) => ['mental', 'durability'].includes(r.key)).map((r: any) => <RatingBar key={r.key} label={r.label} value={r.value} cap={r.cap} />)}
          </div>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card title="최근 경기 결과">
            {d.recent.length === 0 ? <Empty>아직 치른 경기가 없습니다.</Empty> : (
              <ul className="divide-y divide-line">
                {d.recent.map((g: any) => { const my = g.homeId === p.team?.id ? g.homeScore : g.awayScore; const op = g.homeId === p.team?.id ? g.awayScore : g.homeScore; const res = my > op ? '승' : my < op ? '패' : '무'; return (
                  <li key={g.id} className="flex items-center gap-3 py-2 text-[13px]"><span className={`flex h-6 w-6 items-center justify-center rounded-md text-[12px] font-bold text-white ${res === '승' ? 'bg-brand' : res === '패' ? 'bg-bad' : 'bg-gray-400'}`}>{res}</span><span className="tnum text-mute">{g.date.slice(5)}</span><span className="flex-1 truncate">{g.away} <b className="tnum">{g.awayScore}</b> : <b className="tnum">{g.homeScore}</b> {g.home}</span><span className="text-[11px] text-mute">{g.kindLabel}</span></li>); })}
              </ul>
            )}
          </Card>
          <Card title="시즌 기록">
            {d.seasonStats.map((s: any) => (
              <div key={s.scope} className="mb-3 last:mb-0">
                <div className="mb-1 text-[11px] font-medium text-mute">{s.scope === 'KBO' ? '1군' : s.scope === 'KBO2' ? '2군' : s.scope === 'HS' ? '고교리그' : '대학리그'}</div>
                {!pitcher ? (
                  <div className="grid grid-cols-4 gap-2"><Stat label="경기" value={s.bat.g} /><Stat label="타율" value={f3(s.bat.avg)} /><Stat label="홈런" value={s.bat.hr} /><Stat label="타점" value={s.bat.rbi} /><Stat label="안타" value={s.bat.h} /><Stat label="출루율" value={f3(s.bat.obp)} /><Stat label="장타율" value={f3(s.bat.slg)} /><Stat label="OPS" value={f3(s.bat.ops)} /></div>
                ) : (
                  <div className="grid grid-cols-4 gap-2"><Stat label="경기" value={s.pit.g} /><Stat label="승-패" value={`${s.pit.w}-${s.pit.l}`} /><Stat label="이닝" value={s.pit.ip} /><Stat label="ERA" value={f2(s.pit.era)} /><Stat label="탈삼진" value={s.pit.so} /><Stat label="WHIP" value={f2(s.pit.whip)} /><Stat label="세이브" value={s.pit.sv} /><Stat label="홀드" value={s.pit.hd} /></div>
                )}
              </div>
            ))}
          </Card>
        </div>
      </div>

      <div className="space-y-4">
        <Card title="오늘" right={<Badge tone="blue">{d.phase}</Badge>}>
          <div className="mb-3 text-[13px] text-sub"><span className="tnum font-semibold text-ink">{d.date}</span> {todayMine ? '' : '· 내 팀 경기 없음'}</div>
          {todayMine ? (
            <div className="mb-3 rounded-lg bg-brand-soft p-3"><div className="text-[11px] font-medium text-brand">{todayMine.kindLabel}</div><div className="text-[15px] font-semibold">{todayMine.away} vs {todayMine.home}</div></div>
          ) : d.today.length > 0 ? <div className="mb-3 text-[12.5px] text-sub">리그 경기 {d.today.length}건 진행 예정</div> : null}
          {d.liveMatch ? (
            <Link href="/match"><Btn className="w-full" size="lg">⚾ 진행 중인 경기로 이동</Btn></Link>
          ) : retired ? <p className="text-[12.5px] text-mute">은퇴한 선수입니다.</p> : (
            <div className="space-y-2">
              <div className="text-[11.5px] text-mute">마지막 훈련: {ACTION[plan.action]} (강도 {plan.intensity})</div>
              <Btn className="w-full" size="lg" disabled={busy} onClick={() => advance(plan, 1)}>{busy ? '진행 중…' : todayMine ? '▶ 경기일 진행' : '▶ 하루 진행'}</Btn>
              <div className="grid grid-cols-2 gap-2"><Btn variant="secondary" disabled={busy} onClick={() => advance({ action: 'REST', intensity: 2, nutrition: plan.nutrition }, 1)}>😴 휴식하고 진행</Btn><Btn variant="secondary" disabled={busy} onClick={() => advance(plan, 7)}>⏩ 7일 진행</Btn></div>
              <Link href="/training" className="block text-center text-[12px] text-brand hover:underline">훈련 계획 바꾸기 →</Link>
            </div>
          )}
        </Card>

        <Card title="중요 알림">
          {d.alerts.length === 0 ? <Empty>특별한 알림이 없습니다.</Empty> : (
            <ul className="space-y-2">{d.alerts.map((a: any, i: number) => (
              <li key={i}><Link href={a.href ?? '#'} className={`flex items-start gap-2 rounded-lg px-3 py-2 text-[12.5px] ${a.level === 'danger' ? 'bg-red-50 text-red-800' : a.level === 'warn' ? 'bg-amber-50 text-amber-800' : 'bg-blue-50 text-blue-800'}`}><span>{a.level === 'danger' ? '🚨' : a.level === 'warn' ? '⚠️' : 'ℹ️'}</span><span>{a.text}</span></Link></li>
            ))}</ul>
          )}
        </Card>

        <Card title="다가오는 일정">
          {d.upcoming.length === 0 ? <Empty>예정된 경기가 없습니다.</Empty> : <ul className="divide-y divide-line text-[12.5px]">{d.upcoming.map((g: any) => <li key={g.id} className="flex items-center justify-between py-1.5"><span className="tnum text-mute">{g.date.slice(5)}</span><span>{g.away} @ {g.home}</span><span className="text-[11px] text-mute">{g.kindLabel}</span></li>)}</ul>}
        </Card>

        <Card title="최근 뉴스" right={<Link href="/news" className="text-[12px] text-brand hover:underline">더 보기</Link>}>
          <ul className="space-y-2.5">{d.news.map((n: any) => <li key={n.id} className="text-[12.5px] leading-snug"><div className="flex items-center gap-1.5"><span className="text-[10.5px] text-mute">{n.date.slice(5)}</span><Badge tone={n.important ? 'amber' : 'gray'}>{CAT_KO[n.category] ?? n.category}</Badge></div><div className="mt-0.5 font-medium">{n.headline}</div></li>)}</ul>
        </Card>
      </div>
      {toast && <Toast msg={toast.msg} tone={toast.tone} onClose={clearToast} />}
    </div>
  );
}
