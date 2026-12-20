'use client';
import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { api, useView } from '@/lib/client';
import { useAdvance } from '@/lib/advance';
import { Badge, Bar, Btn, Card, Empty, ErrorBox, Select, Spinner, Toast, Spark } from '@/components/ui';

const ICON: Record<string, string> = { BATTING: '🏏', PITCHING: '⚾', FIELDING: '🧤', WEIGHT: '🏋️', RUNNING: '🏃', REST: '😴', REHAB: '🩹', LESSON: '👨‍🏫' };
const NUT: [string, string, string][] = [['BALANCED', '균형 식단', '기본'], ['PROTEIN', '고단백 식단', '근력 계열 성장 +15%, 하루 2만원'], ['LIGHT', '가벼운 식단', '회복 +10%, 근력 성장 -7%']];

export default function Training() {
  const { data: d, error, reload } = useView('training');
  const { advance, busy, toast, clearToast } = useAdvance(() => reload());
  const [action, setAction] = useState('BATTING');
  const [intensity, setIntensity] = useState<1 | 2 | 3>(2);
  const [target, setTarget] = useState('contact');
  const [nutrition, setNutrition] = useState('BALANCED');
  const [init, setInit] = useState(false);
  useEffect(() => {
    if (d && !init) {
      setInit(true);
      if (d.lastPlan) { setAction(d.lastPlan.action); setIntensity(d.lastPlan.intensity); setNutrition(d.lastPlan.nutrition ?? 'BALANCED'); }
      else setAction(d.profile.ratings.primary === 'pit' ? 'PITCHING' : 'BATTING');
      setTarget(d.lessonTargets[0]?.key ?? 'contact');
    }
  }, [d, init]);
  if (error) return <ErrorBox message={error} />;
  if (!d) return <Spinner />;
  const p = d.profile;
  const info = d.actions.find((a: any) => a.key === action);
  const fat = info ? info.fatigue[intensity - 1] * (d.gameToday ? 0.6 : 1) : 0;
  const plan = { action, intensity, target: action === 'LESSON' ? target : undefined, nutrition };
  const hist: { d: string; o: number }[] = d.hist ?? [];
  return (
    <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
      <div className="space-y-4">
        <Card title="오늘의 훈련 선택" right={<span className="tnum text-[12px] text-sub">{d.date}</span>}>
          {d.gameToday && <div className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800">⚾ 오늘은 경기가 있습니다. 경기일에는 훈련 효과와 피로가 <b>60%</b>로 줄어듭니다.</div>}
          {p.injury && <div className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-800">🩹 {p.injury.part} {p.injury.text} — 약 {p.injury.daysLeft}일. 부위에 부담이 되는 훈련은 선택할 수 없고, 재활·휴식이 회복을 앞당깁니다.</div>}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {d.actions.map((a: any) => (
              <button key={a.key} disabled={a.blocked} onClick={() => setAction(a.key)} className={clsx('rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-40', action === a.key ? 'border-brand bg-brand-soft ring-2 ring-brand/20' : 'border-line bg-white hover:border-gray-300')}>
                <div className="text-[20px]">{ICON[a.key]}</div>
                <div className="mt-1 text-[13px] font-semibold">{a.label}</div>
                <div className="mt-0.5 text-[11px] leading-snug text-sub">{a.desc}</div>
              </button>
            ))}
          </div>
          {action === 'LESSON' && (
            <div className="mt-3 flex items-center gap-2 text-[13px]"><span className="text-sub">집중 지도 능력치</span><Select value={target} onChange={setTarget}>{d.lessonTargets.map((t: any) => <option key={t.key} value={t.key}>{t.label}</option>)}</Select><span className="text-[12px] text-mute">레슨비 {d.lessonCost}만원 (보유 {d.cash.toLocaleString()}만원)</span></div>
          )}
          {action !== 'REST' && (
            <div className="mt-4">
              <div className="mb-1.5 text-[12px] font-medium text-sub">훈련 강도</div>
              <div className="grid grid-cols-3 gap-2">{([1, 2, 3] as const).map((i) => <button key={i} onClick={() => setIntensity(i)} className={clsx('rounded-lg border py-2 text-[13px] font-medium transition', intensity === i ? 'border-brand bg-brand-soft text-brand' : 'border-line text-sub hover:border-gray-300')}>{['가볍게', '보통', '강하게'][i - 1]}<div className="text-[10.5px] font-normal text-mute">{i === 1 ? '피로 적음 · 효과 65%' : i === 2 ? '기본' : '효과 132% · 부상 위험↑'}</div></button>)}</div>
              <div className="mt-2 text-[12px] text-sub">예상 피로 증가 <b className="tnum text-ink">+{Math.round(fat)}</b> (현재 {p.fatigue} → 오늘 밤 회복 반영 전)</div>
            </div>
          )}
          {action === 'REST' && (
            <div className="mt-4"><div className="mb-1.5 text-[12px] font-medium text-sub">휴식 강도</div><div className="grid grid-cols-3 gap-2">{([1, 2, 3] as const).map((i) => <button key={i} onClick={() => setIntensity(i)} className={clsx('rounded-lg border py-2 text-[13px] font-medium', intensity === i ? 'border-brand bg-brand-soft text-brand' : 'border-line text-sub')}>{['가벼운 휴식', '충분한 휴식', '완전 휴식'][i - 1]}</button>)}</div></div>
          )}
          <div className="mt-4">
            <div className="mb-1.5 text-[12px] font-medium text-sub">영양 관리</div>
            <div className="grid gap-2 sm:grid-cols-3">{NUT.map(([k, l, s]) => <button key={k} onClick={() => setNutrition(k)} className={clsx('rounded-lg border p-2.5 text-left transition', nutrition === k ? 'border-brand bg-brand-soft' : 'border-line hover:border-gray-300')}><div className="text-[12.5px] font-semibold">{l}</div><div className="text-[11px] text-sub">{s}</div></button>)}</div>
          </div>
          <div className="mt-5 grid gap-2 sm:grid-cols-3">
            <Btn size="lg" disabled={busy || d.liveMatch} onClick={() => advance(plan as any, 1)}>{busy ? '진행 중…' : '▶ 하루 진행'}</Btn>
            <Btn size="lg" variant="secondary" disabled={busy || d.liveMatch} onClick={() => advance(plan as any, 7)}>⏩ 같은 계획으로 7일</Btn>
            <Btn size="lg" variant="secondary" disabled={busy || d.liveMatch} onClick={() => advance(plan as any, 30)}>⏭ 30일 (한 달)</Btn>
          </div>
          {d.liveMatch && <p className="mt-2 text-[12px] text-bad">진행 중인 경기를 먼저 끝내야 합니다. (경기 탭)</p>}
          <p className="mt-2 text-[11.5px] text-mute">여러 날 진행 중 경기·결정 이벤트·부상이 생기면 자동으로 멈춥니다. 과도한 훈련은 피로를 쌓아 컨디션을 떨어뜨리고 부상 확률을 높입니다.</p>
        </Card>
        <Card title="최근 훈련 기록">
          {d.logs.length === 0 ? <Empty>아직 훈련 기록이 없습니다.</Empty> : (
            <ul className="divide-y divide-line text-[12.5px]">{d.logs.map((l: any, i: number) => <li key={i} className="flex items-center gap-3 py-2"><span className="tnum w-12 text-mute">{l.date.slice(5)}</span><span className="w-28 font-medium">{l.action}</span><span className="text-mute">강도 {l.intensity}</span><span className="ml-auto flex gap-1.5">{Object.entries(l.delta as Record<string, number>).map(([k, v]) => <Badge key={k} tone="green">{k} +{v.toFixed(2)}</Badge>)}</span></li>)}</ul>
          )}
        </Card>
      </div>
      <div className="space-y-4">
        <Card title="컨디션">
          <div className="space-y-3"><Bar label="컨디션" right={p.condition} value={p.condition} color={p.condition >= 70 ? 'bg-brand' : p.condition >= 45 ? 'bg-amber-500' : 'bg-bad'} /><Bar label="피로도" right={p.fatigue} value={p.fatigue} color={p.fatigue < 40 ? 'bg-brand' : p.fatigue < 70 ? 'bg-amber-500' : 'bg-bad'} /><Bar label="사기" right={p.morale} value={p.morale} color="bg-navy" /></div>
          <p className="mt-3 text-[11.5px] text-mute">피로 40↑부터 경기력이 떨어지고 70↑에서는 부상 위험이 크게 높아집니다.</p>
        </Card>
        <Card title="경기 설정">
          <label className="flex cursor-pointer items-start gap-2 text-[12.5px]"><input type="checkbox" checked={d.autoGames} onChange={async (e) => { await api('/api/act', { op: 'settings', autoGames: e.target.checked }); reload(); }} className="mt-0.5 accent-brand" /><span><b>경기를 자동 진행</b><br /><span className="text-sub">켜면 내 경기도 직접 조작 없이 결과만 처리합니다. 끄면 타석·등판마다 직접 선택합니다.</span></span></label>
        </Card>
        <Card title="종합 능력치 추이">
          {hist.length < 2 ? <Empty>매월 1일에 기록됩니다.</Empty> : <Spark data={hist.map((h) => h.o)} labels={hist.map((h) => h.d.slice(2, 7))} />}
        </Card>
        <Card title="다가오는 경기">{d.upcoming.length === 0 ? <Empty>예정된 경기 없음</Empty> : <ul className="divide-y divide-line text-[12.5px]">{d.upcoming.map((g: any) => <li key={g.id} className="flex justify-between py-1.5"><span className="tnum text-mute">{g.date.slice(5)}</span><span>{g.away} @ {g.home}</span><span className="text-[11px] text-mute">{g.kindLabel}</span></li>)}</ul>}</Card>
      </div>
      {toast && <Toast msg={toast.msg} tone={toast.tone} onClose={clearToast} />}
    </div>
  );
}
