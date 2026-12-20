import { z } from 'zod';
import { prisma } from '@/server/db';
import { currentUser, endSession, hashPassword, startSession, verifyPassword } from '@/server/auth';
import { fail, json } from '@/server/http';

const schema = z.object({ mode: z.enum(['login', 'register', 'logout']), username: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_가-힣]+$/).optional(), password: z.string().min(6).max(72).optional() });

export async function GET() {
  const u = await currentUser();
  return json({ user: u ? { id: u.id, username: u.username } : null });
}
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('아이디는 3~24자(영문·숫자·한글·_), 비밀번호는 6자 이상이어야 합니다.');
  const { mode, username, password } = parsed.data;
  if (mode === 'logout') { await endSession(); return json({ ok: true }); }
  if (!username || !password) return fail('아이디와 비밀번호를 입력하세요.');
  if (mode === 'register') {
    if (await prisma.user.findUnique({ where: { username } })) return fail('이미 사용 중인 아이디입니다.', 409);
    const u = await prisma.user.create({ data: { username, passwordHash: hashPassword(password) } });
    await startSession(u.id);
    return json({ user: { id: u.id, username: u.username } });
  }
  const u = await prisma.user.findUnique({ where: { username } });
  if (!u || !verifyPassword(password, u.passwordHash)) return fail('아이디 또는 비밀번호가 올바르지 않습니다.', 401);
  await startSession(u.id);
  return json({ user: { id: u.id, username: u.username } });
}
