import { z } from 'zod';
import { prisma } from '@/server/db';
import { activeSaveId, currentUser, setActiveSave } from '@/server/auth';
import { ALLOC_MAX, ALLOC_TOTAL, buildUserRatings, createSave, schoolList } from '@/server/create';
import { fail, json } from '@/server/http';
import { TRAINABLE } from '@/engine/types';
import { overall } from '@/engine/ratings';
import { ratingsOnly } from '@/engine/ratings';

const POS = ['SP', 'RP', 'CP', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'] as const;
const create = z.object({
  name: z.string().trim().min(2).max(10), birthDate: z.string().regex(/^(2008|2009)-\d{2}-\d{2}$/),
  heightCm: z.number().int().min(165).max(200), weightKg: z.number().int().min(55).max(120),
  bats: z.enum(['R', 'L', 'S']), throwsHand: z.enum(['R', 'L']), position: z.enum(POS), schoolIndex: z.number().int().min(0).max(15),
  personality: z.enum(['DILIGENT', 'COMPETITIVE', 'OPTIMISTIC', 'CAREFUL', 'FREE', 'LEADER']), growthType: z.enum(['EARLY', 'NORMAL', 'LATE']),
  focus: z.number().int().min(-2).max(2), alloc: z.record(z.string(), z.number().int().min(0).max(ALLOC_MAX)), seed: z.number().int(),
});
const body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('create'), input: create }), z.object({ op: z.literal('preview'), input: create }), z.object({ op: z.literal('select'), id: z.string() }),
]);

function clean(i: z.infer<typeof create>) {
  const alloc: Record<string, number> = {};
  let left = ALLOC_TOTAL;
  for (const [k, v] of Object.entries(i.alloc)) if ((TRAINABLE as string[]).includes(k)) { const x = Math.min(v, left); left -= x; if (x > 0) alloc[k] = x; }
  return { ...i, alloc };
}

export async function GET() {
  const u = await currentUser();
  if (!u) return fail('로그인이 필요합니다.', 401);
  const saves = await prisma.save.findMany({ where: { userId: u.id }, orderBy: { updatedAt: 'desc' } });
  const active = await activeSaveId(u.id);
  const players = await prisma.player.findMany({ where: { id: { in: saves.map((s) => s.userPlayerId).filter(Boolean) as string[] } } });
  return json({
    active, schools: schoolList(),
    saves: saves.map((s) => { const p = players.find((x) => x.id === s.userPlayerId); return { id: s.id, name: p?.name ?? '-', position: p?.position, date: s.currentDate.toISOString().slice(0, 10), status: s.status, stage: s.stage }; }),
  });
}
export async function POST(req: Request) {
  const u = await currentUser();
  if (!u) return fail('로그인이 필요합니다.', 401);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('입력값을 확인하세요: ' + parsed.error.issues[0]?.path.join('.'));
  const b = parsed.data;
  if (b.op === 'select') {
    const s = await prisma.save.findFirst({ where: { id: b.id, userId: u.id } });
    if (!s) return fail('세이브가 없습니다.', 404);
    await setActiveSave(s.id);
    return json({ ok: true });
  }
  const input = clean(b.input) as never as Parameters<typeof createSave>[1];
  if (b.op === 'preview') {
    const { ratings, ovr } = buildUserRatings(input);
    const { caps: _c, ...r } = ratings; void _c;
    return json({ ratings: r, ovr: Math.round(ovr * 10) / 10, grade: overall(ratingsOnly(ratings), input.position) });
  }
  const count = await prisma.save.count({ where: { userId: u.id } });
  if (count >= 5) return fail('세이브는 최대 5개까지 만들 수 있습니다.');
  const id = await createSave(u.id, input);
  await setActiveSave(id);
  return json({ id });
}
