import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";

/**
 * live       - real Anthropic API (ANTHROPIC_API_KEY set)
 * mock       - deterministic offline provider (no key, or AI_DEMO_MODE=mock)
 * cache_only - never call anything, serve only cached ai_insights rows (AI_DEMO_MODE=cache_only)
 */
export type AiMode = "live" | "mock" | "cache_only";

export function aiMode(): AiMode {
  const m = process.env.AI_DEMO_MODE;
  if (m === "cache_only") return "cache_only";
  if (m === "mock" || !process.env.ANTHROPIC_API_KEY) return "mock";
  return "live";
}

export const replyModel = () => process.env.AI_REPLY_MODEL || "claude-sonnet-5-5";
export const fastModel = () => process.env.AI_FAST_MODEL || "claude-haiku-5-5";
/** Model name recorded in the cache key: mock results must never be served as live ones. */
export const effectiveModel = (model: string) => (aiMode() === "live" ? model : "mock");

export class AiRefusalError extends Error {
  constructor() {
    super("model refused");
  }
}

let cached: Anthropic | null = null;
function getClient() {
  cached ??= new Anthropic({ timeout: 15_000, maxRetries: 1 });
  return cached;
}
const overallSignal = () => AbortSignal.timeout(30_000);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Streams plain text. Live: Anthropic streaming. Mock: replays `mockText` word by word.
 * Rules from the API docs: no temperature/top_p/top_k, no assistant prefill, effort "low", check refusal.
 */
export async function* aiTextStream(o: { model: string; system: string; user: string; mockText: string }): AsyncGenerator<string> {
  if (aiMode() !== "live") {
    for (const word of o.mockText.split(/(?<=\s)/)) {
      await sleep(25);
      yield word;
    }
    return;
  }
  const stream = getClient().messages.stream(
    {
      model: o.model,
      max_tokens: 2000,
      system: o.system,
      messages: [{ role: "user", content: o.user }],
      output_config: { effort: "low" },
    },
    { signal: overallSignal() },
  );
  for await (const ev of stream) {
    if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield ev.delta.text;
  }
  const final = await stream.finalMessage();
  if (final.stop_reason === "refusal") throw new AiRefusalError();
}

/** One structured call (messages.parse + zod). In mock mode returns `mock()` without touching the network. */
export async function aiStructured<S extends z.ZodType>(o: {
  schema: S;
  model: string;
  system: string;
  user: string;
  mock: () => z.infer<S>;
}): Promise<z.infer<S>> {
  if (aiMode() !== "live") return o.mock();
  const res = await getClient().messages.parse(
    {
      model: o.model,
      max_tokens: 2000,
      system: o.system,
      messages: [{ role: "user", content: o.user }],
      output_config: { effort: "low", format: zodOutputFormat(o.schema) },
    },
    { signal: overallSignal() },
  );
  if (res.stop_reason === "refusal") throw new AiRefusalError();
  if (!res.parsed_output) throw new Error("model returned no parsable output");
  return res.parsed_output as z.infer<S>;
}
