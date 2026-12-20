'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { Btn, Card, ErrorBox, Field, inputCls, Spinner, Badge } from '@/components/ui';

interface Saves { active: string | null; saves: { id: string; name: string; position?: string; date: string; status: string; stage: string }[] }

export default function Landing() {
  const router = useRouter();
  const [user, setUser] = useState<{ username: string } | null | undefined>(undefined);
  const [saves, setSaves] = useState<Saves | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadSaves = async () => setSaves(await api<Saves>('/api/saves'));
  useEffect(() => {
    api<{ user: { username: string } | null }>('/api/auth').then((r) => { setUser(r.user); if (r.user) loadSaves(); }).catch(() => setUser(null));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { const r = await api<{ user: { username: string } }>('/api/auth', { mode, username, password }); setUser(r.user); await loadSaves(); } catch (er) { setError(er instanceof Error ? er.message : '오류'); } finally { setBusy(false); }
  }
  async function enter(id: string) { await api('/api/saves', { op: 'select', id }); router.push('/home'); }
  async function logout() { await api('/api/auth', { mode: 'logout' }); setUser(null); setSaves(null); }

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col px-5 py-10">
      <div className="grid flex-1 items-center gap-10 md:grid-cols-[1.1fr_1fr]">
        <div className="fade-up">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-[12px] font-medium text-brand">⚾ 현실 야구 인생 시뮬레이션</div>
          <h1 className="text-[40px] font-bold leading-[1.1] tracking-tight md:text-[54px]">BASEBALL<br /><span className="text-brand">LIFE</span></h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-sub">고교 3학년, 드래프트를 앞둔 한 명의 야구선수가 되어 프로 입단, 1군 데뷔, 전성기와 노쇠화, 그리고 은퇴까지. 하루 단위로 훈련하고 타석에 서며 나만의 야구 역사를 만들어 가세요.</p>
          <ul className="mt-6 grid max-w-md grid-cols-2 gap-2 text-[13px] text-sub">
            {['하루 단위 훈련·컨디션 관리', '투구 단위 문자 중계 경기', '고교리그 → 드래프트 → KBO', '부상·재활·FA·트레이드·은퇴'].map((t) => <li key={t} className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-brand" />{t}</li>)}
          </ul>
        </div>
        <div>
          {user === undefined ? <Spinner /> : !user ? (
            <Card title={mode === 'login' ? '로그인' : '계정 만들기'}>
              <form onSubmit={submit} className="space-y-3">
                <Field label="아이디"><input className={inputCls} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" placeholder="3자 이상" /></Field>
                <Field label="비밀번호"><input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="6자 이상" /></Field>
                {error && <ErrorBox message={error} />}
                <Btn type="submit" disabled={busy} className="w-full" size="lg">{mode === 'login' ? '로그인' : '가입하고 시작'}</Btn>
                <button type="button" className="w-full text-center text-[12.5px] text-sub hover:text-ink" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>{mode === 'login' ? '계정이 없으신가요? 새로 만들기' : '이미 계정이 있어요 → 로그인'}</button>
              </form>
            </Card>
          ) : (
            <Card title={`${user.username}님의 야구 인생`} right={<button className="text-[12px] text-mute hover:text-ink" onClick={logout}>로그아웃</button>}>
              {!saves ? <Spinner /> : (
                <div className="space-y-2">
                  {saves.saves.map((s) => (
                    <button key={s.id} onClick={() => enter(s.id)} className="flex w-full items-center justify-between rounded-lg border border-line px-3.5 py-3 text-left transition hover:border-brand hover:bg-brand-soft/40">
                      <div>
                        <div className="text-[14px] font-semibold">{s.name} <span className="text-[12px] font-normal text-sub">{s.position}</span></div>
                        <div className="text-[12px] text-mute">{s.date} · {s.stage === 'PRO' ? '프로' : '아마추어'}</div>
                      </div>
                      {s.status === 'RETIRED' ? <Badge tone="gray">은퇴</Badge> : s.id === saves.active ? <Badge tone="green">최근 플레이</Badge> : <Badge>이어하기</Badge>}
                    </button>
                  ))}
                  {saves.saves.length === 0 && <p className="py-4 text-center text-[13px] text-mute">아직 선수가 없습니다. 첫 선수를 만들어 보세요.</p>}
                  <Btn className="w-full" size="lg" onClick={() => router.push('/new')} disabled={saves.saves.length >= 5}>＋ 새 선수 만들기</Btn>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
      <footer className="mt-10 text-center text-[11.5px] text-mute">모든 구단·학교·선수는 가상의 존재이며 실제 단체와 무관합니다.</footer>
    </main>
  );
}
