import { prisma } from '../src/server/db';
import { overall, ratingsOnly } from '../src/engine/ratings';
async function main() {
  const save = await prisma.save.findFirst({ orderBy: { createdAt: 'desc' } });
  if (!save) return;
  const players = await prisma.player.findMany({ where: { saveId: save.id } });
  const user = players.find((p) => p.isUser)!;
  const ov = (p: typeof user) => overall(ratingsOnly(p.ratings as never), p.position as never);
  const hs = players.filter((p) => p.level === 'AMATEUR' && !p.isUser);
  const sr = hs.filter((p) => p.schoolYear === 3).map(ov).sort((a, b) => b - a);
  const pro1 = players.filter((p) => p.level === 'ONE').map(ov);
  console.log('user', user.name, ov(user).toFixed(1), JSON.stringify(user.meta));
  console.log('HS 3학년 OVR 상위5', sr.slice(0, 5).map((x) => x.toFixed(1)), '평균', (sr.reduce((a, b) => a + b, 0) / sr.length).toFixed(1));
  console.log('프로1군 평균', (pro1.reduce((a, b) => a + b, 0) / pro1.length).toFixed(1));
  const ev = await prisma.careerEvent.findMany({ where: { saveId: save.id }, orderBy: { date: 'asc' } });
  console.log('events', ev.map((e) => `${e.kind}:${e.resolved}`).join(', '));
  const news = await prisma.newsItem.findMany({ where: { saveId: save.id }, orderBy: { date: 'desc' }, take: 6 });
  console.log(news.map((n) => `${n.date.toISOString().slice(0, 10)} ${n.headline}`).join('\n'));
  const games = await prisma.game.findMany({ where: { saveId: save.id, userPlayed: true } });
  console.log('user games', games.length);
  const st = await prisma.seasonStat.findMany({ where: { playerId: user.id } });
  console.log(JSON.stringify(st.map((s) => [s.scope, s.bat])));
  await prisma.$disconnect();
}
main();
