import { kvGetJson, kvPutJson } from "@/lib/world/kv";

/** 관리자가 바꾼 AI 지시문 (null 이면 기본 지시문) */
export type AiPrompts = { inquiry: string | null; dosya: string | null };

const key = (shopId: string) => `ai:prompts:${shopId}`;
const cache = new Map<string, { at: number; v: AiPrompts }>();

export async function getAiPrompts(shopId: string): Promise<AiPrompts> {
  const hit = cache.get(shopId);
  if (hit && Date.now() - hit.at < 30_000) return hit.v;
  const raw = await kvGetJson<Partial<AiPrompts>>(key(shopId));
  const v: AiPrompts = { inquiry: raw?.inquiry?.trim() || null, dosya: raw?.dosya?.trim() || null };
  cache.set(shopId, { at: Date.now(), v });
  return v;
}

export async function setAiPrompts(shopId: string, patch: Partial<AiPrompts>) {
  const cur = await getAiPrompts(shopId);
  const next: AiPrompts = {
    inquiry: patch.inquiry === undefined ? cur.inquiry : patch.inquiry?.trim() || null,
    dosya: patch.dosya === undefined ? cur.dosya : patch.dosya?.trim() || null,
  };
  await kvPutJson(key(shopId), next);
  cache.set(shopId, { at: Date.now(), v: next });
  return next;
}
