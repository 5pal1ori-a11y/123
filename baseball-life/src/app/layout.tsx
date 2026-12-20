import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'BASEBALL LIFE — 현실 야구 인생 시뮬레이션', description: '고교 야구부터 KBO 프로, 은퇴까지. 한 명의 야구선수가 되어 인생을 경험하는 시뮬레이션 웹게임.' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
