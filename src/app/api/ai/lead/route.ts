import { z } from "zod";
import { leadTemperature } from "@/lib/ai/features";
import { aiHandler, localeSchema } from "@/lib/ai/route";

export const dynamic = "force-dynamic";

const schema = z.object({ conversationId: z.uuid(), locale: localeSchema, force: z.boolean().optional() });

export async function POST(req: Request) {
  return aiHandler(req, schema, ({ db, input }) => leadTemperature(db, input));
}
