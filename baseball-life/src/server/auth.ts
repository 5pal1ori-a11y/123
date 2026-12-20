import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { prisma } from './db';

const SESSION_COOKIE = 'bl_session';
const SAVE_COOKIE = 'bl_save';

export function hashPassword(pw: string): string {
  const salt = randomBytes(16).toString('hex');
  const h = scryptSync(pw, salt, 64).toString('hex');
  return `${salt}:${h}`;
}
export function verifyPassword(pw: string, stored: string): boolean {
  const [salt, h] = stored.split(':');
  if (!salt || !h) return false;
  const a = Buffer.from(h, 'hex');
  const b = scryptSync(pw, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function startSession(userId: string) {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 30 * 86400000);
  await prisma.session.create({ data: { token, userId, expiresAt } });
  const c = await cookies();
  c.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', expires: expiresAt, secure: process.env.NODE_ENV === 'production' });
}
export async function endSession() {
  const c = await cookies();
  const token = c.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { token } });
  c.delete(SESSION_COOKIE);
  c.delete(SAVE_COOKIE);
}
export async function currentUser() {
  const c = await cookies();
  const token = c.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const s = await prisma.session.findUnique({ where: { token }, include: { user: true } });
  if (!s || s.expiresAt < new Date()) return null;
  return s.user;
}
export async function setActiveSave(id: string) {
  const c = await cookies();
  c.set(SAVE_COOKIE, id, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 86400 * 365 });
}
export async function activeSaveId(userId: string): Promise<string | null> {
  const c = await cookies();
  const id = c.get(SAVE_COOKIE)?.value;
  if (id) {
    const s = await prisma.save.findFirst({ where: { id, userId }, select: { id: true } });
    if (s) return s.id;
  }
  const latest = await prisma.save.findFirst({ where: { userId }, orderBy: { updatedAt: 'desc' }, select: { id: true } });
  return latest?.id ?? null;
}
