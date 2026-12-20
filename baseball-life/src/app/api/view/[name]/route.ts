import { NextRequest } from 'next/server';
import { withCtx, fail } from '@/server/http';
import { careerView, contractView, dashboardView, gameDetail, leagueView, matchView, newsView, playerView, recordsView, statusView, trainingView } from '@/server/views';

export async function GET(req: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const q = req.nextUrl.searchParams;
  return withCtx(async (ctx) => {
    switch (name) {
      case 'status': return statusView(ctx);
      case 'dashboard': return dashboardView(ctx);
      case 'player': return playerView(ctx);
      case 'training': return trainingView(ctx);
      case 'match': return matchView(ctx);
      case 'records': return recordsView(ctx, q);
      case 'league': return leagueView(ctx, q);
      case 'contract': return contractView(ctx);
      case 'news': return newsView(ctx, q);
      case 'career': return careerView(ctx);
      case 'game': { const g = await gameDetail(ctx, q.get('id') ?? ''); if (!g) throw new Error('경기를 찾을 수 없습니다.'); return g; }
      default: throw new Error('알 수 없는 화면');
    }
  }).catch(() => fail('오류', 500));
}
