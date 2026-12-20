import { prisma } from '../src/server/db';
import { createSave, CreateInput } from '../src/server/create';
import { loadCtx, flushCtx, userPlayer } from '../src/server/ctx';
import { advanceDays, matchOp } from '../src/server/day';
import { overall, ratingsOnly } from '../src/engine/ratings';

async function main() {
  const u = await prisma.user.create({ data: { username: 'smoke' + Date.now(), passwordHash: 'x' } });
  const inp: CreateInput = { name: '김테스트', birthDate: '2008-07-01', heightCm: 182, weightKg: 80, bats: 'R', throwsHand: 'R', position: process.argv[2] === 'SP' ? 'SP' : 'SS', schoolIndex: 0, personality: 'DILIGENT', growthType: 'NORMAL', focus: 0, alloc: { contact: 8, defense: 8, velocity: 8 }, seed: 42 };
  let t = Date.now();
  const id = await createSave(u.id, inp);
  console.log('create', Date.now() - t, 'ms');
  const days = Number(process.argv[3] ?? 60);
  let total = 0;
  while (total < days) {
    t = Date.now();
    const ctx = (await loadCtx(id))!;
    const plan = { action: 'BATTING' as const, intensity: 2 as const, nutrition: 'BALANCED' as const };
    const r = await advanceDays(ctx, plan, 7);
    if (r.status === 'MATCH') {
      // 자동 진행
      await matchOp(ctx, 'auto');
    }
    await flushCtx(ctx);
    total += Math.max(1, r.days);
    const p = userPlayer(ctx)!;
    console.log(ctx.save.currentDate.toISOString().slice(0, 10), r.status, r.days, r.message ?? '', 'ovr', overall(ratingsOnly(p.ratings), p.position).toFixed(1), 'fat', p.fatigue, 'ms', Date.now() - t);
    if (r.status === 'BLOCKED') break;
  }
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
