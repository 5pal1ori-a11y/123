import { z } from 'zod';
import { withCtx, fail } from '@/server/http';
import { advanceDays, matchOp, retireNow } from '@/server/day';
import { resolveEvent } from '@/server/events';
import { markSave } from '@/server/ctx';

const plan = z.object({
  action: z.enum(['BATTING', 'PITCHING', 'FIELDING', 'WEIGHT', 'RUNNING', 'REST', 'REHAB', 'LESSON']),
  intensity: z.union([z.literal(1), z.literal(2), z.literal(3)]), target: z.string().optional(), nutrition: z.enum(['BALANCED', 'PROTEIN', 'LIGHT']).optional(),
});
const body = z.discriminatedUnion('op', [
  z.object({ op: z.literal('day'), plan, days: z.number().int().min(1).max(30) }),
  z.object({ op: z.literal('match'), step: z.enum(['start', 'step', 'auto', 'sim']), decision: z.object({ bat: z.enum(['normal', 'contact', 'power', 'patient', 'bunt']).optional(), pitch: z.enum(['normal', 'attack', 'corner', 'waste', 'power']).optional(), auto: z.enum(['PA', 'GAME']).optional() }).optional() }),
  z.object({ op: z.literal('event'), id: z.string(), choiceId: z.string() }),
  z.object({ op: z.literal('retire') }),
  z.object({ op: z.literal('settings'), autoGames: z.boolean().optional() }),
]);

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('요청 형식이 올바르지 않습니다.');
  const b = parsed.data;
  return withCtx(async (ctx) => {
    if (ctx.save.status === 'RETIRED' && b.op !== 'settings') throw new Error('은퇴한 선수입니다. 새 선수를 만들어 주세요.');
    switch (b.op) {
      case 'day': return advanceDays(ctx, b.plan as never, b.days);
      case 'match': {
        const r = await matchOp(ctx, b.step, b.decision);
        return r;
      }
      case 'event': return resolveEvent(ctx, b.id, b.choiceId);
      case 'retire': await retireNow(ctx); return { ok: true };
      case 'settings': if (b.autoGames !== undefined) ctx.save.meta.autoGames = b.autoGames; markSave(ctx); return { ok: true };
    }
  }, { write: true });
}
