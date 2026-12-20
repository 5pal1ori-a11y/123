// 서버 API를 통해 여러 시즌을 자동 진행하는 통합 검증 스크립트 (npx tsx scripts/longrun.ts <base> <years> [pos])
import { PrismaClient } from '@prisma/client';
const base = process.argv[2] ?? 'http://localhost:3100';
const years = Number(process.argv[3] ?? 4);
const pos = process.argv[4] ?? 'SS';
const prisma = new PrismaClient();
let cookie = '';
async function call(path: string, body?: unknown) {
  const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', cookie }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.getSetCookie?.() ?? [];
  if (sc.length) { const m = new Map(cookie.split('; ').filter(Boolean).map((c) => c.split('=') as [string, string])); for (const c of sc) { const [kv] = c.split(';'); const [k, ...v] = kv.split('='); m.set(k, v.join('=')); } cookie = [...m].map(([k, v]) => `${k}=${v}`).join('; '); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${path} ${r.status} ${JSON.stringify(j)}`);
  return j as any;
}
async function main() {
  const U = 'lr' + Math.floor(Math.random() * 1e6);
  await call('/api/auth', { mode: 'register', username: U, password: 'password123' });
  const isP = ['SP', 'RP', 'CP'].includes(pos);
  const { id } = await call('/api/saves', { op: 'create', input: { name: '장기검증', birthDate: '2008-04-02', heightCm: 183, weightKg: 82, bats: 'R', throwsHand: 'R', position: pos, schoolIndex: 1, personality: 'DILIGENT', growthType: 'NORMAL', focus: 0, alloc: isP ? { velocity: 8, stuff: 6, command: 6, breaking: 4 } : { contact: 8, power: 6, speed: 4, defense: 6 }, seed: 7 } });
  const t0 = Date.now();
  const actions = isP ? ['PITCHING', 'WEIGHT', 'PITCHING', 'RUNNING', 'REST'] : ['BATTING', 'WEIGHT', 'FIELDING', 'BATTING', 'REST'];
  let step = 0, guard = 0, lastDate = '';
  const seen = new Set<string>();
  while (guard++ < 5000) {
    const st = await call('/api/view/status');
    if (st.status === 'RETIRED') { console.log('RETIRED', st.date); break; }
    const y = Number(st.date.slice(0, 4));
    if (y >= 2027 + years) break;
    if (st.date.slice(0, 7) !== lastDate) { lastDate = st.date.slice(0, 7); if (lastDate.endsWith('-03') || lastDate.endsWith('-09') || lastDate.endsWith('-12')) console.log(st.date, st.levelLabel, st.team, 'OVR', st.ovr, `${((Date.now() - t0) / 1000).toFixed(0)}s`); }
    const pend = await prisma.careerEvent.findMany({ where: { saveId: id, resolved: false } });
    for (const e of pend) {
      seen.add(e.kind);
      const ch = e.choices as { id: string }[];
      const pick = e.kind === 'UNDRAFTED' ? (ch.find((c) => c.id === 'university') ?? ch[0]) : e.kind === 'RETIRE_THOUGHT' ? ch[ch.length - 1] : ch[0];
      try { await call('/api/act', { op: 'event', id: e.id, choiceId: pick.id }); } catch (err) { console.log('event fail', e.kind, String(err).slice(0, 160)); await call('/api/act', { op: 'event', id: e.id, choiceId: ch[ch.length - 1].id }).catch(() => {}); }
    }
    if (st.liveMatch) { const r = await call('/api/act', { op: 'match', step: 'sim' }); continue; }
    const a = actions[step++ % actions.length];
    const r = await call('/api/act', { op: 'day', plan: { action: a, intensity: 2 }, days: 10 });
    if (r.status === 'MATCH') await call('/api/act', { op: 'match', step: 'sim' });
  }
  console.log('events seen:', [...seen].join(','));
  const car = await call('/api/view/career');
  console.log('career rows:', JSON.stringify(car).length, 'bytes', ((Date.now() - t0) / 1000).toFixed(0) + 's');
  const errs = await Promise.all(['dashboard', 'player', 'training', 'records', 'league', 'contract', 'news', 'career'].map(async (v) => { try { await call('/api/view/' + v); return ''; } catch (e) { return v + ':' + e; } }));
  console.log('view errors:', errs.filter(Boolean));
  await prisma.$disconnect();
}
main().catch((e) => { console.error('FAIL', e); process.exit(1); });
