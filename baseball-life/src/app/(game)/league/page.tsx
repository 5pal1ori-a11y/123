'use client';
import { useState } from 'react';
import clsx from 'clsx';
import { useView, f3, f2, POS_KO } from '@/lib/client';
import { Badge, Btn, Card, Empty, ErrorBox, Select, Spinner, Table, Tabs, Td, Tr } from '@/components/ui';

const TABS = [{ id: 'standings', label: '순위' }, { id: 'leaders', label: '개인 순위' }, { id: 'schedule', label: '일정·결과' }, { id: 'teams', label: '팀·로스터' }, { id: 'draft', label: '드래프트' }] as const;
type Tab = (typeof TABS)[number]['id'];

export default function League() {
  const [tab, setTab] = useState<Tab>('standings');
  const [league, setLeague] = useState<'AUTO' | 'KBO'>('AUTO');
  const [team, setTeam] = useState('');
  const [level, setLevel] = useState('ONE');
  const [from, setFrom] = useState('');
  const q = `tab=${tab}${league === 'KBO' ? '&league=KBO' : ''}${team ? `&team=${team}` : ''}${tab === 'teams' ? `&level=${level}` : ''}${from ? `&from=${from}` : ''}`;
  const { data: d, error } = useView('league', q);
  if (error) return <ErrorBox message={error} />;
  const hasAm = d?.hasAmateur;
  const name = (l: string) => (l === 'KBO' ? 'KBO 리그' : l === 'HS' ? '고교야구' : '대학야구');
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-[20px] font-bold tracking-tight">리그 {d && <span className="ml-1 text-[13px] font-normal text-sub">{d.season} · {name(d.league)}</span>}</h1>
        <div className="flex items-center gap-2">{hasAm && <Select value={league} onChange={(v) => { setLeague(v as any); setTeam(''); }}><option value="AUTO">내 리그 ({d?.amateurLeague === 'HS' ? '고교' : '대학'})</option><option value="KBO">KBO 리그</option></Select>}<Tabs tabs={TABS as any} value={tab} onChange={(v: any) => { setTab(v); setTeam(''); }} /></div>
      </div>
      {!d ? <Spinner /> : <>
        {tab === 'standings' && <Standings d={d} />}
        {tab === 'leaders' && <Leaders d={d} />}
        {tab === 'schedule' && <Schedule d={d} setFrom={setFrom} />}
        {tab === 'teams' && <Teams d={d} team={team} setTeam={setTeam} level={level} setLevel={setLevel} />}
        {tab === 'draft' && <Draft d={d} />}
      </>}
    </div>
  );
}

function Standings({ d }: { d: any }) {
  const post = d.post;
  return (
    <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
      <Card title={`${d.league === 'KBO' ? '정규시즌 순위' : '리그 순위'}`} pad={false}>
        <Table head={['순위', '팀', '승', '패', '무', '승률', '게임차', '득점', '실점']}>{d.standings.map((t: any) => <Tr key={t.id} hl={t.id === d.myTeamId}><Td left><span className={clsx('tnum', t.rank <= (d.league === 'KBO' ? 5 : 1) && 'font-bold text-brand')}>{t.rank}</span></Td><Td left><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: t.color }} />{t.name}</Td><Td>{t.w}</Td><Td>{t.l}</Td><Td>{t.d}</Td><Td className="font-semibold">{f3(t.pct)}</Td><Td>{t.gb === 0 ? '-' : t.gb.toFixed(1)}</Td><Td>{t.rf}</Td><Td>{t.ra}</Td></Tr>)}</Table>
        {d.league === 'KBO' && <p className="px-4 pb-3 text-[11.5px] text-mute">상위 5개 팀이 포스트시즌에 진출합니다.</p>}
      </Card>
      {d.league === 'KBO' && (
        <Card title="포스트시즌">
          {d.champion && <div className="mb-3 rounded-lg bg-amber-50 px-3 py-2.5 text-[13px] font-semibold text-amber-800">🏆 우승: {d.champion}</div>}
          {!post || post.stage === 'NONE' ? <Empty>정규시즌 종료 후 시작됩니다.</Empty> : (
            <div className="space-y-2 text-[13px]">{post.series.map((s: any) => <div key={s.key} className="rounded-lg border border-line p-3"><div className="mb-1 text-[11px] font-medium text-mute">{({ WC: '와일드카드', SPO: '준플레이오프', PO: '플레이오프', KS: '한국시리즈' } as any)[s.stage]} (먼저 {s.need}승)</div><div className="flex items-center justify-between"><span>{d.teamNames[s.hi]}</span><b className="tnum">{s.wHi}</b></div><div className="flex items-center justify-between"><span>{d.teamNames[s.lo]}</span><b className="tnum">{s.wLo}</b></div>{s.done && <Badge tone="green">종료</Badge>}</div>)}</div>
          )}
        </Card>
      )}
    </div>
  );
}

function Leaders({ d }: { d: any }) {
  const L = (title: string, rows: any[], val: (r: any) => any) => (
    <Card title={title} pad={false} key={title}>{rows.length === 0 ? <Empty>기록 없음</Empty> : <ul className="divide-y divide-line text-[12.5px]">{rows.map((r, i) => <li key={r.id} className={clsx('flex items-center gap-2 px-4 py-1.5', r.me && 'bg-brand-soft/60 font-semibold')}><span className="tnum w-5 text-mute">{i + 1}</span><span className="flex-1 truncate">{r.name}<span className="ml-1.5 text-[11px] text-mute">{r.team}</span></span><span className="tnum font-semibold">{val(r)}</span></li>)}</ul>}</Card>
  );
  return (
    <div className="space-y-4">
      <h2 className="text-[13px] font-semibold text-sub">타자 부문</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{L('타율', d.batting.avg, (r) => f3(r.avg))}{L('홈런', d.batting.hr, (r) => r.hr)}{L('타점', d.batting.rbi, (r) => r.rbi)}{L('도루', d.batting.sb, (r) => r.sb)}{L('OPS', d.batting.ops, (r) => f3(r.ops))}</div>
      <h2 className="text-[13px] font-semibold text-sub">투수 부문</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{L('평균자책점', d.pitching.era, (r) => f2(r.era))}{L('다승', d.pitching.w, (r) => r.w)}{L('탈삼진', d.pitching.so, (r) => r.so)}{L('세이브', d.pitching.sv, (r) => r.sv)}{L('홀드', d.pitching.hd, (r) => r.hd)}</div>
    </div>
  );
}

function Schedule({ d, setFrom }: { d: any; setFrom: (s: string) => void }) {
  const shift = (n: number) => { const x = new Date(d.from + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); setFrom(x.toISOString().slice(0, 10)); };
  return (
    <Card title="일정·결과" right={<div className="flex gap-1"><Btn size="sm" variant="secondary" onClick={() => shift(-7)}>← 이전 주</Btn><Btn size="sm" variant="secondary" onClick={() => setFrom('')}>오늘</Btn><Btn size="sm" variant="secondary" onClick={() => shift(7)}>다음 주 →</Btn></div>}>
      <div className="space-y-4">{d.days.map((day: any) => <div key={day.date}><div className={clsx('mb-1 text-[12px] font-semibold', day.date === d.from ? 'text-brand' : 'text-sub')}>{day.date}</div>{day.games.length === 0 ? <div className="text-[12px] text-mute">경기 없음</div> : <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">{day.games.map((g: any) => <div key={g.id} className={clsx('flex items-center justify-between rounded-lg border px-3 py-2 text-[13px]', g.mine ? 'border-brand bg-brand-soft/50' : 'border-line')}><span>{g.away}</span><span className="tnum font-bold">{g.played ? `${g.awayScore} : ${g.homeScore}` : 'vs'}</span><span>{g.home}</span></div>)}</div>}</div>)}</div>
    </Card>
  );
}

function Teams({ d, team, setTeam, level, setLevel }: { d: any; team: string; setTeam: (s: string) => void; level: string; setLevel: (s: string) => void }) {
  return (
    <Card title={`${d.team.name} 로스터`} right={<div className="flex gap-2"><Select value={team || d.team.id} onChange={setTeam}>{d.teams.map((t: any) => <option key={t.id} value={t.id}>{t.short}</option>)}</Select>{d.league === 'KBO' && <Select value={level} onChange={setLevel}><option value="ONE">1군</option><option value="TWO">2군</option></Select>}</div>} pad={false}>
      <Table head={['등번호', '이름', '포지션', '나이', '종합', ...(d.league !== 'KBO' ? ['잠재력', '학년'] : []), '상태']}>{d.roster.map((p: any) => <Tr key={p.id} hl={p.me}><Td left>{p.jersey ?? '-'}</Td><Td left>{p.name}{p.me && ' ★'}</Td><Td>{POS_KO[p.pos]}</Td><Td>{p.age}</Td><Td className="font-semibold">{p.ovr}</Td>{d.league !== 'KBO' && <><Td>{p.pot}</Td><Td>{p.year}</Td></>}<Td>{p.injured ? <Badge tone="red">부상</Badge> : ''}</Td></Tr>)}</Table>
    </Card>
  );
}

function Draft({ d }: { d: any }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={d.draftDone ? `${d.season} 신인 드래프트 결과` : '드래프트 (9월 15일 개최)'} pad={false}>
        {!d.draftDone ? <Empty>올해 드래프트가 아직 열리지 않았습니다.</Empty> : <div className="max-h-[520px] overflow-y-auto"><Table head={['라운드', '순번', '구단', '선수', '포지션']}>{d.results.map((r: any, i: number) => <Tr key={i}><Td left>{r.round}R</Td><Td>{r.pick}</Td><Td>{r.team}</Td><Td>{r.name}</Td><Td>{POS_KO[r.pos]}</Td></Tr>)}</Table></div>}
      </Card>
      <Card title="아마추어 유망주 랭킹" pad={false}>
        {!d.prospects ? <Empty>아마추어 선수에게만 표시됩니다.</Empty> : <>
          <div className="px-4 py-3 text-[12.5px] text-sub">내 평가 순위 <b className="text-ink">{d.prospects.rank}</b> / {d.prospects.total} — {d.prospects.estPick}</div>
          <Table head={['순위', '선수', '소속', '포지션', '종합', '잠재', '평가']}>{d.prospects.top.map((s: any) => <Tr key={s.id} hl={s.me}><Td left>{s.rank}</Td><Td left>{s.name}</Td><Td>{s.team}</Td><Td>{POS_KO[s.pos]}</Td><Td>{s.ovr}</Td><Td>{s.pot}</Td><Td className="font-semibold">{s.score}</Td></Tr>)}</Table>
        </>}
      </Card>
    </div>
  );
}
