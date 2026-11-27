import { z } from "zod";
import { contactSummary } from "@/lib/ai/features";
import { aiHandler, localeSchema } from "@/lib/ai/route";

export const dynamic = "force-dynamic";

const schema = z.object({ contactId: z.uuid(), locale: localeSchema, force: z.boolean().optional() });

export async function POST(req: Request) {
  return aiHandler(req, schema, ({ db, input }) => contactSummary(db, input));
}
