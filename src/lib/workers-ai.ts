/** Workers AI 호출 — 문의 답변과 상담 학습이 함께 쓴다 */
export type AiBinding = {
  run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
  websearch?: (req: { gatewayId: string; query: string; limit?: number }) => Promise<Response>;
};

/** 앞에서부터 쓰고, 실패하면 다음 모델로 */
export const SUPPORT_MODELS = [
  "@cf/deepseek-ai/deepseek-v4.1-flash-1214",
  "@cf/thinkingmachines/inkling-2-small",
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
];

export async function getAiBinding(): Promise<AiBinding | null> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = await getCloudflareContext({ async: true });
    return (env as unknown as { AI?: AiBinding }).AI ?? null;
  } catch {
    return null;
  }
}

function textOf(result: unknown): string {
  if (typeof result === "string") return result;
  const r = result as { response?: unknown; choices?: { message?: { content?: unknown } }[] } | null;
  const t = typeof r?.response === "string" && r.response ? r.response : r?.choices?.[0]?.message?.content;
  if (r?.response && typeof r.response === "object") return JSON.stringify(r.response);
  return typeof t === "string" ? t : "";
}

export async function runWorkersAi(
  system: string,
  user: string,
  opts: { maxTokens?: number; temperature?: number; timeoutMs?: number; accept?: (text: string) => string | null } = {},
): Promise<string | null> {
  const ai = await getAiBinding();
  if (!ai) return null;
  for (const model of SUPPORT_MODELS) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const raw = await Promise.race([
        ai.run(model, {
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          max_tokens: opts.maxTokens ?? 1500,
          temperature: opts.temperature ?? 0.3,
        }),
        new Promise<never>((_, no) => {
          timer = setTimeout(() => no(new Error("timeout")), opts.timeoutMs ?? 15_000);
        }),
      ]);
      const text = textOf(raw).replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/^[\s\S]*?<\/think>/i, "").trim();
      const ok = opts.accept ? opts.accept(text) : text || null;
      if (ok) return ok;
    } catch (err) {
      console.warn("[ai]", model, String(err).slice(0, 160));
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}
