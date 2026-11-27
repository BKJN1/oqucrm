import { z } from "zod";
import { extractDeal } from "@/lib/ai/features";
import { aiHandler } from "@/lib/ai/route";

export const dynamic = "force-dynamic";

const schema = z.object({ conversationId: z.uuid(), force: z.boolean().optional() });

export async function POST(req: Request) {
  return aiHandler(req, schema, ({ user, db, input }) => extractDeal(db, user.orgId, input));
}
