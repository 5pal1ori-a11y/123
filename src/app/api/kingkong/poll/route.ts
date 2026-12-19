import { NextResponse } from "next/server";
import { hasInternalSecret } from "@/lib/internal-secret";
import { pollKingkongAll } from "@/lib/kingkong";
import { initStore, persistAsync } from "@/lib/store";

export const dynamic = "force-dynamic";

/** 워커 cron(1분) — 지급 대기 중인 KINGKONG 주문 확인 · 재고 갱신 */
export async function POST(request: Request) {
  if (!(await hasInternalSecret(request))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  await initStore();
  const result = await pollKingkongAll();
  await persistAsync();
  return NextResponse.json(result);
}
