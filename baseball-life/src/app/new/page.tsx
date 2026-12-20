'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, POS_KO } from '@/lib/client';
import { Btn, Card, Field, inputCls, RatingBar, Select, ErrorBox, Badge } from '@/components/ui';
import clsx from 'clsx';

const POSITIONS = ['SP', 'RP', 'CP', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const PERS: [string, string, string][] = [['DILIGENT', '성실형', '훈련 효율 +8%'], ['COMPETITIVE', '승부사형', '클러치·위기관리 +4, 슬럼프에 약함'], ['OPTIMISTIC', '낙천형', '회복이 빠르고 슬럼프 탈출이 쉬움'], ['CAREFUL', '신중형', '부상 -15%, 성장 폭 약간 작음'], ['FREE', '자유분방형', '성장 편차 크고 이벤트 잦음'], ['LEADER', '리더형', '감독 신뢰 상승이 빠름']];
const GROW: [string, string, string][] = [['EARLY', '조숙형', '빨리 성장하고 일찍 꺾입니다'], ['NORMAL', '보통형', '평균적인 성장 곡선'], ['LATE', '대기만성형', '늦게까지 성장합니다']];
const HIT_KEYS = [['contact', '컨택'], ['power', '파워'], ['eye', '선구안'], ['speed', '주력'], ['defense', '수비'], ['arm', '송구'], ['clutch', '클러치'], ['mental', '멘탈']];
const PIT_KEYS = [['velocity', '구속'], ['stuff', '구위'], ['command', '제구'], ['breaking', '변화구'], ['stamina', '체력'], ['composure', '경기 운영'], ['pressure', '위기관리'], ['mental', '멘탈']];
const FOCUS = ['현재 기량 극대화', '현재 기량 중시', '균형', '잠재력 중시', '잠재력 극대화'];

export default function NewPlayer() {
  const router = useRouter();
  const [schools, setSchools] = useState<{ index: number; name: string; city: string }[]>([]);
  const [f, setF] = useState({ name: '', birthDate: '2008-08-15', heightCm: 182, weightKg: 80, bats: 'R', throwsHand: 'R', position: 'SS', schoolIndex: 0, personality: 'DILIGENT', growthType: 'NORMAL', focus: 0, seed: Math.floor(Math.random() * 2 ** 31) });
  const [alloc, setAlloc] = useState<Record<string, number>>({});
  const [preview, setPreview] = useState<{ ratings: Record<string, number>; ovr: number } | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const pitcher = ['SP', 'RP', 'CP'].includes(f.position);
  const keys = pitcher ? PIT_KEYS : HIT_KEYS;
  const used = useMemo(() => Object.values(alloc).reduce((a, b) => a + b, 0), [alloc]);

  useEffect(() => { api<{ schools: typeof schools }>('/api/saves').then((r) => setSchools(r.schools)).catch(() => router.push('/')); }, [router]);
  const input = useMemo(() => ({ ...f, alloc }), [f, alloc]);
  const doPreview = useCallback(async () => {
    try { setPreview(await api('/api/saves', { op: 'preview', input })); setErr(''); } catch (e) { setErr(e instanceof Error ? e.message : ''); }
  }, [input]);
  useEffect(() => { if (f.name.trim().length < 2) { /* 이름 없어도 미리보기 가능하도록 임시 이름 */ } const t = setTimeout(() => { api('/api/saves', { op: 'preview', input: { ...input, name: input.name || '선수' } }).then((r) => setPreview(r as never)).catch(() => {}); }, 200); return () => clearTimeout(t); }, [input]);
  void doPreview;

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));
  const bump = (k: string, d: number) => setAlloc((a) => { const cur = a[k] ?? 0; const nx = Math.max(0, Math.min(10, cur + d)); if (d > 0 && used >= 24) return a; return { ...a, [k]: nx }; });

  async function create() {
    setBusy(true); setErr('');
    try { await api('/api/saves', { op: 'create', input }); router.push('/home'); } catch (e) { setErr(e instanceof Error ? e.message : '생성 실패'); setBusy(false); }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div><h1 className="text-[22px] font-bold tracking-tight">선수 생성</h1><p className="text-[13px] text-sub">고교 3학년 · 2027년 3월 시작 — 올가을 드래프트까지 약 6개월.</p></div>
        <Btn variant="ghost" onClick={() => router.push('/')}>← 처음으로</Btn>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Card title="기본 정보">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="선수 이름"><input className={inputCls} value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="2~10자" maxLength={10} /></Field>
              <Field label="생년월일" hint="2008~2009년생"><input className={inputCls} type="date" min="2008-01-01" max="2009-12-31" value={f.birthDate} onChange={(e) => set('birthDate', e.target.value)} /></Field>
              <Field label={`키 ${f.heightCm}cm`}><input type="range" min={165} max={200} value={f.heightCm} onChange={(e) => set('heightCm', +e.target.value)} className="w-full accent-brand" /></Field>
              <Field label={`몸무게 ${f.weightKg}kg`}><input type="range" min={55} max={110} value={f.weightKg} onChange={(e) => set('weightKg', +e.target.value)} className="w-full accent-brand" /></Field>
              <Field label="투구 손"><Select className="w-full" value={f.throwsHand} onChange={(v) => set('throwsHand', v)}><option value="R">우투</option><option value="L">좌투</option></Select></Field>
              <Field label="타석"><Select className="w-full" value={f.bats} onChange={(v) => set('bats', v)}><option value="R">우타</option><option value="L">좌타</option><option value="S">양타</option></Select></Field>
              <Field label="출신 고등학교" hint="가상의 학교입니다."><Select className="w-full" value={String(f.schoolIndex)} onChange={(v) => set('schoolIndex', +v)}>{schools.map((s) => <option key={s.index} value={s.index}>{s.name} ({s.city})</option>)}</Select></Field>
            </div>
          </Card>
          <Card title="포지션">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {POSITIONS.map((p) => <button key={p} onClick={() => { set('position', p); setAlloc({}); }} className={clsx('rounded-lg border px-2 py-2.5 text-[13px] font-medium transition', f.position === p ? 'border-brand bg-brand-soft text-brand' : 'border-line bg-white text-sub hover:border-gray-300')}>{POS_KO[p]}</button>)}
            </div>
          </Card>
          <Card title="성격 · 성장 유형">
            <div className="grid gap-2 sm:grid-cols-2">
              {PERS.map(([k, l, d]) => <button key={k} onClick={() => set('personality', k)} className={clsx('rounded-lg border p-3 text-left transition', f.personality === k ? 'border-brand bg-brand-soft' : 'border-line hover:border-gray-300')}><div className="text-[13px] font-semibold">{l}</div><div className="text-[11.5px] text-sub">{d}</div></button>)}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {GROW.map(([k, l, d]) => <button key={k} onClick={() => set('growthType', k)} className={clsx('rounded-lg border p-3 text-left transition', f.growthType === k ? 'border-brand bg-brand-soft' : 'border-line hover:border-gray-300')}><div className="text-[13px] font-semibold">{l}</div><div className="text-[11.5px] text-sub">{d}</div></button>)}
            </div>
          </Card>
          <Card title="재능 성향" right={<Badge tone="blue">{FOCUS[f.focus + 2]}</Badge>}>
            <input type="range" min={-2} max={2} step={1} value={f.focus} onChange={(e) => set('focus', +e.target.value)} className="w-full accent-brand" />
            <div className="mt-1 flex justify-between text-[11.5px] text-mute"><span>현재 기량 ↑ (즉시 전력)</span><span>잠재력 ↑ (대성 가능성)</span></div>
          </Card>
          <Card title="초기 능력치 배분" right={<span className="tnum text-[12.5px] font-semibold text-brand">{24 - used}P 남음</span>}>
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {keys.map(([k, l]) => (
                <div key={k} className="flex items-center justify-between rounded-lg border border-line px-3 py-1.5">
                  <span className="text-[13px]">{l}</span>
                  <div className="flex items-center gap-2">
                    <button onClick={() => bump(k, -1)} className="h-6 w-6 rounded-md bg-gray-100 text-sub hover:bg-gray-200">−</button>
                    <span className="tnum w-6 text-center text-[13px] font-semibold">+{alloc[k] ?? 0}</span>
                    <button onClick={() => bump(k, 1)} className="h-6 w-6 rounded-md bg-brand-soft text-brand hover:bg-emerald-100">＋</button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
        <div className="lg:sticky lg:top-4 lg:self-start">
          <Card title="능력치 미리보기" right={<Btn size="sm" variant="secondary" onClick={() => set('seed', Math.floor(Math.random() * 2 ** 31))}>🎲 다시 굴리기</Btn>}>
            {preview && (
              <div className="space-y-2">
                <div className="mb-3 flex items-end justify-between"><div><div className="text-[11px] text-mute">종합</div><div className="tnum text-[32px] font-bold leading-none">{preview.ovr}</div></div><div className="text-right"><div className="text-[11px] text-mute">잠재력</div><div className="tnum text-[22px] font-semibold text-brand">{Math.round(preview.ratings.potential)}</div></div></div>
                {keys.map(([k, l]) => <RatingBar key={k} label={l} value={preview.ratings[k]} />)}
                <RatingBar label="내구성" value={preview.ratings.durability} />
                <RatingBar label="성장 속도" value={preview.ratings.growth} />
                <p className="pt-2 text-[11.5px] leading-relaxed text-mute">고교 3학년 평균 종합은 약 39입니다. 같은 설정도 &quot;다시 굴리기&quot;로 재능이 달라집니다.</p>
              </div>
            )}
          </Card>
          {err && <div className="mt-3"><ErrorBox message={err} /></div>}
          <Btn className="mt-3 w-full" size="lg" disabled={busy || f.name.trim().length < 2} onClick={create}>{busy ? '생성 중…' : '야구 인생 시작하기'}</Btn>
          {f.name.trim().length < 2 && <p className="mt-2 text-center text-[12px] text-mute">이름을 입력하면 시작할 수 있습니다.</p>}
        </div>
      </div>
    </main>
  );
}
