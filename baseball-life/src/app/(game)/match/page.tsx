'use client';
import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { api, useView, f2, POS_KO } from '@/lib/client';
import { useAdvance } from '@/lib/advance';
import { Badge, Btn, Card, Empty, ErrorBox, Spinner, Table, Td, Toast, Tr } from '@/components/ui';

const BAT_OPTS = [['normal', '기본 타격', '상황에 맞게 무난하게'], ['contact', '컨택 위주', '삼진↓ 정타↑, 장타력↓'], ['power', '장타 노림', '홈런·장타↑, 삼진↑'], ['patient', '볼 골라내기', '선구안 승부, 볼넷↑'], ['bunt', '번트', '희생번트·번트안타']] as const;
const PIT_OPTS = [['normal', '기본 투구', '밸런스 있게'], ['attack', '존 공략', '스트라이크 위주, 장타 위험↑'], ['corner', '코너워크', '헛스윙↑, 볼넷 위험↑'], ['waste', '유인구', '존 밖으로 유인'], ['power', '전력투구', '구위·구속↑, 제구↓, 체력 소모↑']] as const;

function Diamond({ bases }: { bases: (string | null)[] }) {
  const on = (i: number) => (bases[i] ? '#0b6b3a' : '#e5e7eb');
  return (
    <svg viewBox="0 0 100 100" className="h-20 w-20">
      <rect x="40" y="6" width="20" height="20" transform="rotate(45 50 16)" fill={on(1)} />
      <rect x="68" y="40" width="20" height="20" transform="rotate(45 78 50)" fill={on(0)} />
      <rect x="12" y="40" width="20" height="20" transform="rotate(45 22 50)" fill={on(2)} />
      <rect x="42" y="68" width="16" height="16" transform="rotate(45 50 76)" fill="#fff" stroke="#9ca3af" strokeWidth="2" />
    </svg>
  );
}
const Dots = ({ n, max, color }: { n: number; max: number; color: string }) => <span className="inline-flex gap-1">{Array.from({ length: max }).map((_, i) => <span key={i} className={clsx('h-2.5 w-2.5 rounded-full', i < n ? color : 'bg-gray-200')} />)}</span>;

function LogView({ lines }: { lines: [string, string][] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollTo({ top: ref.current.scrollHeight }); }, [lines.length]);
  return (
    <div ref={ref} className="h-[360px] space-y-0.5 overflow-y-auto rounded-lg bg-gray-50 p-3 font-mono text-[12.5px] leading-relaxed">
      {lines.map(([k, t], i) => (
        <div key={i} className={clsx(k === 'hdr' && (t.startsWith('[') ? 'mt-2 border-t border-line pt-2 font-semibold text-ink' : 'text-sub'), k === 'pitch' && 'pl-3 text-sub', k === 'res' && 'pl-3 font-semibold text-brand', k === 'sub' && 'rounded bg-blue-50 px-2 py-0.5 text-blue-800', k === 'inn' && 'my-1 text-center text-[11.5px] font-semibold text-navy')}>{t}</div>
      ))}
    </div>
  );
}

function LineScore({ line, teams, innings }: { line: [number[], number[]]; teams: { short: string }[]; innings: number }) {
  const n = Math.max(9, innings);
  return (
    <div className="overflow-x-auto"><table className="tnum w-full min-w-max text-center text-[12.5px]"><thead><tr className="text-[11px] text-mute"><th className="px-2 text-left" />{Array.from({ length: n }).map((_, i) => <th key={i} className="w-7 px-1">{i + 1}</th>)}<th className="px-2 font-semibold text-ink">R</th></tr></thead><tbody>{[0, 1].map((t) => <tr key={t} className="border-t border-line"><td className="px-2 py-1.5 text-left font-semibold">{teams[t].short}</td>{Array.from({ length: n }).map((_, i) => <td key={i} className="px-1">{line[t][i] ?? ''}</td>)}<td className="px-2 font-bold">{line[t].reduce((a, b) => a + b, 0)}</td></tr>)}</tbody></table></div>
  );
}

export default function MatchPage() {
  const { data: d, error, reload } = useView('match');
  const { advance, busy: adv, toast, clearToast, setToast } = useAdvance(() => reload());
  const [busy, setBusy] = useState(false);
  const [final, setFinal] = useState<any>(null);
  const [replay, setReplay] = useState<any>(null);
  const [aiMode, setAiMode] = useState<'PA' | null>(null);
  void aiMode; void setAiMode;

  async function op(step: string, decision?: any) {
    setBusy(true);
    try {
      const r = await api<{ done: boolean; gameId?: string }>('/api/act', { op: 'match', step, decision });
      window.dispatchEvent(new Event('bl:refresh'));
      if (r.done && r.gameId) setFinal(await api(`/api/view/game?id=${r.gameId}`));
      await reload();
    } catch (e) { setToast({ msg: e instanceof Error ? e.message : '오류', tone: 'bad' }); } finally { setBusy(false); }
  }
  async function openReplay(id: string) { setReplay(await api(`/api/view/game?id=${id}`)); }

  if (error) return <ErrorBox message={error} />;
  if (!d) return <Spinner />;

  if (final && !d.live) return <FinalView g={final} onClose={() => setFinal(null)} />;
  if (replay) return <FinalView g={replay} onClose={() => setReplay(null)} replay />;

  if (!d.live) {
    return (
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card title="오늘의 경기">
          {d.today ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-brand-soft p-5 text-center"><div className="text-[12px] font-medium text-brand">{d.today.kindLabel} · {d.date}</div><div className="mt-2 text-[22px] font-bold">{d.today.away} <span className="text-mute">vs</span> {d.today.home}</div></div>
              <p className="text-[13px] text-sub">경기일에는 훈련 효과가 60%로 줄어듭니다. 아래 버튼으로 오늘을 진행하면 선발 라인업과 로테이션에 따라 경기가 시작됩니다. 선발이면 직접 플레이 여부를 선택할 수 있습니다.</p>
              <Btn size="lg" className="w-full" disabled={adv} onClick={() => advance({ action: 'REST', intensity: 1, nutrition: 'BALANCED' }, 1)}>{adv ? '준비 중…' : '⚾ 경기 진행 (가벼운 컨디셔닝)'}</Btn>
              <p className="text-center text-[11.5px] text-mute">원하는 훈련을 하고 싶다면 <a href="/training" className="text-brand underline">훈련 탭</a>에서 진행하세요.</p>
            </div>
          ) : <Empty>오늘은 내 팀의 경기가 없습니다.<br /><a href="/training" className="mt-2 inline-block text-brand underline">훈련 탭에서 하루를 보내세요</a></Empty>}
        </Card>
        <Card title="내 경기 기록 (최근)">
          {d.recent.length === 0 ? <Empty>아직 치른 경기가 없습니다.</Empty> : <ul className="divide-y divide-line text-[13px]">{d.recent.map((g: any) => <li key={g.id} className="flex items-center gap-2 py-2"><span className="tnum w-12 text-mute">{g.date.slice(5)}</span><span className="flex-1">{g.away} {g.awayScore} : {g.homeScore} {g.home}</span><span className="text-[11px] text-mute">{g.kindLabel}</span><Btn size="sm" variant="secondary" onClick={() => openReplay(g.id)}>중계</Btn></li>)}</ul>}
        </Card>
        {toast && <Toast msg={toast.msg} tone={toast.tone} onClose={clearToast} />}
      </div>
    );
  }

  const myTeam = d.userSide as 0 | 1;
  const batOpts = BAT_OPTS, pitOpts = PIT_OPTS;
  const sit = d.awaiting === 'BAT' ? `${d.outs}아웃 ${d.basesText} · 볼카운트 ${d.balls}-${d.strikes}` : '';
  const hint = (() => {
    if (d.awaiting !== 'BAT') return '';
    const diff = d.score[d.half] - d.score[1 - d.half];
    if (d.outs < 2 && d.bases[0] && !d.bases[1]) return '무사/1사 1루 — 번트로 주자를 보낼 수도 있습니다.';
    if (d.strikes === 2) return '2스트라이크 — 컨택 위주로 삼진을 피하세요.';
    if (d.balls === 3) return '3볼 — 볼 골라내기가 유리합니다.';
    if (diff < 0 && d.inning >= 8) return '뒤진 상황 — 장타 노림도 고려하세요.';
    return '';
  })();
  return (
    <div className="space-y-4">
      <Card pad={false}>
        <div className="grid items-center gap-4 p-4 md:grid-cols-[1fr_auto_1fr]">
          <div className="text-center md:text-left"><div className="text-[12px] text-mute">원정</div><div className="text-[17px] font-bold">{d.teams[0].name}</div><div className="tnum text-[40px] font-extrabold leading-none">{d.score[0]}</div></div>
          <div className="flex flex-col items-center gap-1.5">
            <Badge tone="blue">{d.game.kindLabel}</Badge>
            <div className="text-[15px] font-bold">{d.finished ? '경기 종료' : `${d.inning}회 ${d.half === 0 ? '초' : '말'}`}</div>
            <Diamond bases={d.bases} />
            <div className="flex items-center gap-3 text-[11px] text-sub"><span>B <Dots n={d.balls} max={3} color="bg-brand" /></span><span>S <Dots n={d.strikes} max={2} color="bg-amber-500" /></span><span>O <Dots n={d.outs} max={2} color="bg-bad" /></span></div>
          </div>
          <div className="text-center md:text-right"><div className="text-[12px] text-mute">홈</div><div className="text-[17px] font-bold">{d.teams[1].name}</div><div className="tnum text-[40px] font-extrabold leading-none">{d.score[1]}</div></div>
        </div>
        <div className="border-t border-line px-4 py-2"><LineScore line={d.line} teams={d.teams} innings={d.inning} /></div>
      </Card>

      {!d.started ? (
        <Card title="경기 시작 전">
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1].map((t) => <div key={t}><div className="mb-1 text-[12px] font-semibold text-sub">{d.teams[t].name} 선발 라인업</div><ol className="space-y-1 text-[13px]">{d.lineups[t].map((l: any, i: number) => <li key={i} className={clsx('flex items-center gap-2 rounded-md px-2 py-1', l.me && 'bg-brand-soft font-semibold text-brand')}><span className="tnum w-4 text-mute">{i + 1}</span><span className="w-8 text-[11px] text-sub">{l.pos}</span>{l.name}{l.me && ' ★'}</li>)}</ol></div>)}
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2"><Btn size="lg" disabled={busy} onClick={() => op('start')}>🎮 직접 플레이로 시작</Btn><Btn size="lg" variant="secondary" disabled={busy} onClick={() => op('auto')}>⏩ 자동 진행 (결과만)</Btn></div>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <Card title="문자 중계" right={<span className="text-[11px] text-mute">{d.log.length}줄</span>}>
            <LogView lines={d.log} />
          </Card>
          <div className="space-y-4">
            <Card title="대결">
              <div className="grid grid-cols-2 gap-3 text-[12.5px]">
                <div className={clsx('rounded-lg p-3', d.batter.me ? 'bg-brand-soft' : 'bg-gray-50')}><div className="text-[11px] text-mute">타자 {d.batter.me && '★ 나'}</div><div className="text-[15px] font-bold">{d.batter.name}</div><div className="tnum mt-1 text-sub">컨택 {d.batter.contact} · 파워 {d.batter.power}<br />선구 {d.batter.eye} · 주력 {d.batter.speed}</div></div>
                <div className={clsx('rounded-lg p-3', d.pitcher.me ? 'bg-brand-soft' : 'bg-gray-50')}><div className="text-[11px] text-mute">투수 {d.pitcher.me && '★ 나'}</div><div className="text-[15px] font-bold">{d.pitcher.name}</div><div className="tnum mt-1 text-sub">{d.pitcher.velocity}km/h · 구위 {d.pitcher.stuff}<br />제구 {d.pitcher.command} · 투구 {d.pitcher.pitches}/{d.pitcher.limit}</div></div>
              </div>
            </Card>
            {!d.finished && d.awaiting && (
              <Card title={d.awaiting === 'BAT' ? '🏏 타석 — 노림수 선택' : '⚾ 마운드 — 투구 방식 선택'} right={sit && <span className="text-[11px] text-sub">{sit}</span>}>
                {hint && <div className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-[12px] text-amber-800">💡 {hint}</div>}
                <div className="grid gap-1.5">
                  {(d.awaiting === 'BAT' ? batOpts : pitOpts).map(([k, l, s]) => <button key={k} disabled={busy} onClick={() => op('step', d.awaiting === 'BAT' ? { bat: k } : { pitch: k })} className="flex items-center justify-between rounded-lg border border-line bg-white px-3 py-2.5 text-left transition hover:border-brand hover:bg-brand-soft/50 disabled:opacity-50"><span className="text-[13px] font-semibold">{l}</span><span className="text-[11.5px] text-sub">{s}</span></button>)}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2"><Btn variant="secondary" size="sm" disabled={busy} onClick={() => op('step', { auto: 'PA' })}>이번 {d.awaiting === 'BAT' ? '타석' : '타자'} 자동</Btn><Btn variant="secondary" size="sm" disabled={busy} onClick={() => op('auto')}>경기 끝까지 자동</Btn></div>
              </Card>
            )}
            <Card title="내 기록 (이번 경기)">
              {d.userLine.bat || d.userLine.pit ? (
                <div className="text-[13px]">{d.userLine.bat && <div>타격: {d.userLine.bat.ab}타수 {d.userLine.bat.h}안타 {d.userLine.bat.hr}홈런 {d.userLine.bat.rbi}타점 {d.userLine.bat.bb}볼넷 {d.userLine.bat.so}삼진</div>}{d.userLine.pit && <div>투구: {Math.floor(d.userLine.pit.outs / 3)}{d.userLine.pit.outs % 3 ? `.${d.userLine.pit.outs % 3}` : ''}이닝 {d.userLine.pit.h}피안타 {d.userLine.pit.er}자책 {d.userLine.pit.so}탈삼진 {d.userLine.pit.bb}볼넷 ({d.userLine.pit.np}구)</div>}</div>
              ) : <Empty>아직 출전 전입니다.</Empty>}
            </Card>
          </div>
        </div>
      )}
      {toast && <Toast msg={toast.msg} tone={toast.tone} onClose={clearToast} />}
    </div>
  );
}

function FinalView({ g, onClose, replay }: { g: any; onClose: () => void; replay?: boolean }) {
  const box = g.box;
  const mine = (id: string) => false && id;
  void mine;
  const lines: [string, string][] = g.log ?? [];
  const side = (t: 0 | 1) => Object.keys(box?.bat ?? {}).filter((id) => box.side?.[id] === t && box.bat[id].pa > 0);
  const pside = (t: 0 | 1) => Object.keys(box?.pit ?? {}).filter((id) => box.side?.[id] === t);
  const ip = (o: number) => `${Math.floor(o / 3)}${o % 3 ? `.${o % 3}` : ''}`;
  return (
    <div className="space-y-4">
      <Card title={`${replay ? '경기 다시보기' : '경기 종료'} · ${g.kind} · ${g.date}`} right={<Btn size="sm" variant="secondary" onClick={onClose}>{replay ? '닫기' : '확인'}</Btn>}>
        <div className="mb-3 text-center text-[20px] font-bold">{g.away} <span className="tnum">{g.awayScore}</span> : <span className="tnum">{g.homeScore}</span> {g.home}</div>
        {box && <LineScore line={box.line} teams={box.teams} innings={box.innings} />}
        {box?.decisions && <div className="mt-2 flex flex-wrap gap-2 text-[12px] text-sub">{box.decisions.w && <Badge tone="green">승 {box.names[box.decisions.w]}</Badge>}{box.decisions.l && <Badge tone="red">패 {box.names[box.decisions.l]}</Badge>}{box.decisions.sv && <Badge tone="blue">세 {box.names[box.decisions.sv]}</Badge>}{box.decisions.hd?.map((h: string) => <Badge key={h}>홀 {box.names[h]}</Badge>)}</div>}
      </Card>
      {box && <div className="grid gap-4 md:grid-cols-2">{[0, 1].map((t) => (
        <Card key={t} title={`${box.teams[t].name} 박스스코어`}>
          <Table head={['타자', '타수', '안타', '타점', '득점', '볼넷', '삼진']}>{side(t as 0 | 1).map((id) => { const b = box.bat[id]; return <Tr key={id}><Td left>{box.names[id]} <span className="text-mute">{box.pos[id]}</span></Td><Td>{b.ab}</Td><Td>{b.h}</Td><Td>{b.rbi}</Td><Td>{b.r}</Td><Td>{b.bb + b.hbp}</Td><Td>{b.so}</Td></Tr>; })}</Table>
          <div className="mt-3"><Table head={['투수', '이닝', '피안타', '실점', '자책', '볼넷', '탈삼진', '투구']}>{pside(t as 0 | 1).map((id) => { const p = box.pit[id]; return <Tr key={id}><Td left>{box.names[id]}</Td><Td>{ip(p.outs)}</Td><Td>{p.h}</Td><Td>{p.r}</Td><Td>{p.er}</Td><Td>{p.bb + p.hbp}</Td><Td>{p.so}</Td><Td>{Math.round(p.np)}</Td></Tr>; })}</Table></div>
        </Card>))}</div>}
      {lines.length > 0 && <Card title="문자 중계 전체"><LogView lines={lines} /></Card>}
    </div>
  );
}
void f2; void POS_KO;
