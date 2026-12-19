import { presetCardData } from "@/lib/discord/preset-cards";
import { renderPresetCard } from "@/lib/discord/rank-image";

export const dynamic = "force-dynamic";

/** GET /api/discord/card/<이름>[-숫자].gif → 흑백 로그 카드 GIF (고정 패널 · 결과 그림) */
export async function GET(_request: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const d = presetCardData(file);
  if (!d) return new Response("not found", { status: 404 });
  const res = await renderPresetCard(file, d).catch(() => null);
  if (!res) {
    const { presetCardError } = await import("@/lib/discord/rank-image");
    const why = await presetCardError(d).catch((e: unknown) => String(e).slice(0, 200));
    return new Response(`unavailable: ${why}`, { status: 502 });
  }
  return new Response(res.body, { headers: { "content-type": res.headers.get("content-type") || "image/gif", "cache-control": "public, max-age=604800, s-maxage=604800" } });
}
