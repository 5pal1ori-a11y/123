'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { api } from '@/lib/client';
import { Spinner } from '@/components/ui';

const NAV = [
  { href: '/home', label: '홈', icon: '🏠' }, { href: '/player', label: '내 선수', icon: '👤' }, { href: '/match', label: '경기', icon: '⚾' },
  { href: '/training', label: '훈련', icon: '💪' }, { href: '/records', label: '기록', icon: '📊' }, { href: '/league', label: '리그', icon: '🏆' },
  { href: '/contract', label: '계약', icon: '📝' }, { href: '/news', label: '뉴스', icon: '📰' }, { href: '/career', label: '커리어', icon: '🧭' },
];
interface Status { date: string; season: number; phase: string; name: string; team: string; teamColor: string; levelLabel: string; position: string; cash: number; pendingEvents: number; liveMatch: boolean; status: string; ovr: number }

export default function GameLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [st, setSt] = useState<Status | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => api<Status>('/api/view/status').then((s) => alive && setSt(s)).catch(() => { if (alive) router.push('/'); });
    load();
    const h = () => load();
    window.addEventListener('bl:refresh', h);
    return () => { alive = false; window.removeEventListener('bl:refresh', h); };
  }, [router, path]);
  if (!st) return <Spinner />;
  const badge = (href: string) => (href === '/career' && st.pendingEvents > 0 ? st.pendingEvents : href === '/match' && st.liveMatch ? '●' : 0);
  return (
    <div className="min-h-screen pb-20 md:pb-8">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
          <Link href="/home" className="text-[15px] font-extrabold tracking-tight">BASEBALL<span className="text-brand"> LIFE</span></Link>
          <div className="ml-auto flex min-w-0 items-center gap-2 text-[12px]">
            <span className="hidden rounded-md bg-gray-100 px-2 py-1 font-medium text-sub sm:inline">{st.phase}</span>
            <span className="tnum rounded-md bg-gray-100 px-2 py-1 font-semibold">{st.date}</span>
            <span className="hidden items-center gap-1.5 truncate rounded-md px-2 py-1 font-medium text-white md:inline-flex" style={{ background: st.teamColor }}>{st.team} · {st.levelLabel}</span>
            <span className="tnum hidden rounded-md bg-gray-100 px-2 py-1 text-sub md:inline">💰 {st.cash.toLocaleString()}만</span>
            <button onClick={async () => { await api('/api/auth', { mode: 'logout' }); router.push('/'); }} className="rounded-md px-2 py-1 text-mute hover:bg-gray-100 hover:text-ink">나가기</button>
          </div>
        </div>
        <nav className="mx-auto hidden max-w-6xl gap-1 px-3 md:flex">
          {NAV.map((n) => {
            const b = badge(n.href);
            return (
              <Link key={n.href} href={n.href} className={clsx('relative border-b-2 px-3.5 py-2.5 text-[13px] font-medium transition', path === n.href ? 'border-brand text-brand' : 'border-transparent text-sub hover:text-ink')}>
                {n.label}
                {b ? <span className="ml-1 rounded-full bg-bad px-1.5 py-px text-[10px] font-semibold text-white">{b}</span> : null}
              </Link>
            );
          })}
        </nav>
      </header>
      {st.status === 'RETIRED' && <div className="mx-auto mt-3 max-w-6xl px-4"><div className="rounded-lg bg-gray-900 px-4 py-2.5 text-[13px] text-white">이 선수는 은퇴했습니다. 기록과 커리어는 그대로 열람할 수 있습니다. <Link href="/new" className="ml-2 underline">새 선수 만들기</Link></div></div>}
      <main className="mx-auto max-w-6xl px-4 py-5">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-9 border-t border-line bg-white md:hidden">
        {NAV.map((n) => {
          const b = badge(n.href);
          return (
            <Link key={n.href} href={n.href} className={clsx('relative flex flex-col items-center gap-0.5 py-1.5 text-[10px]', path === n.href ? 'text-brand' : 'text-sub')}>
              <span className="text-[16px] leading-none">{n.icon}</span>{n.label}
              {b ? <span className="absolute right-1.5 top-0.5 rounded-full bg-bad px-1 text-[9px] font-semibold text-white">{b}</span> : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
