import { z } from "zod";
import { suggestReply } from "@/lib/ai/features";
import { aiHandler } from "@/lib/ai/route";

export const dynamic = "force-dynamic";

const schema = z.object({ conversationId: z.uuid(), force: z.boolean().optional() });

/** POST { conversationId, force? } -> streams a plain-text draft reply (headers: x-ai-status, x-ai-created-at). */
export async function POST(req: Request) {
  return aiHandler(req, schema, ({ user, db, input }) => suggestReply(db, user.orgId, input));
}
