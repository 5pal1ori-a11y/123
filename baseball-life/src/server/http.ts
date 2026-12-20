import { NextResponse } from 'next/server';
import { activeSaveId, currentUser } from './auth';
import { Ctx, flushCtx, loadCtx } from './ctx';

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function withCtx(handler: (ctx: Ctx) => Promise<unknown>, opts: { write?: boolean } = {}) {
  const user = await currentUser();
  if (!user) return fail('로그인이 필요합니다.', 401);
  const id = await activeSaveId(user.id);
  if (!id) return fail('진행 중인 선수가 없습니다.', 404);
  const ctx = await loadCtx(id, user.id);
  if (!ctx) return fail('세이브를 불러올 수 없습니다.', 404);
  try {
    const out = await handler(ctx);
    if (opts.write) await flushCtx(ctx);
    return json(out);
  } catch (e) {
    console.error(e);
    return fail(e instanceof Error ? e.message : '서버 오류', 500);
  }
}
