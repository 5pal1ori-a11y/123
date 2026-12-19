import { timingSafeEqual } from "crypto";
import { randomBoxGifSigs, renderIdleBoxGif, renderOpenBoxGif } from "@/lib/random-box-gif";
import { RANDOM_BOX_MAX } from "@/lib/store";
import { serveBrandAsset } from "@/lib/brand-asset";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function gif(bytes: Uint8Array) {
  return new Response(new Blob([bytes as Uint8Array<ArrayBuffer>]), {
    headers: {
      "content-type": "image/gif",
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}

async function card(file: string) {
  const { presetCardData } = await import("@/lib/discord/preset-cards");
  const d = presetCardData(file);
  if (!d) return null;
  const { renderPresetCard } = await import("@/lib/discord/rank-image");
  const res = await renderPresetCard(file, d).catch(() => null);
  return res ? new Response(res.body, { headers: { "content-type": res.headers.get("content-type") || "image/gif", "cache-control": "public, max-age=86400" } }) : null;
}

function sameSig(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export async function GET(_request: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  if (/^idle(-[a-z0-9]+)?\.gif$/.test(file)) return (await card("mine-wait.gif")) ?? (await serveBrandAsset("3d2-mine-idle.gif")) ?? gif(renderIdleBoxGif());

  const m = /^(\d{1,5})-([0-9a-f]{16})\.gif$/.exec(file);
  if (!m) return new Response("not found", { status: 404 });
  const amount = Number(m[1]);
  if (!Number.isInteger(amount) || amount < 0 || amount > RANDOM_BOX_MAX * 4) {
    return new Response("not found", { status: 404 });
  }
  if (!randomBoxGifSigs(amount).some((sig) => sameSig(m[2]!, sig))) return new Response("not found", { status: 404 });
  // 흑백 로그 카드 (못 그리면 예전 그림)
  return (await card(`mine-${amount}.gif`)) ?? (await serveBrandAsset(amount > 0 ? "3d2-mine-win.gif" : "3d2-mine-none.gif")) ?? gif(renderOpenBoxGif(amount));
}
