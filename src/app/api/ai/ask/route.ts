import { askAnalytics, askSchema } from "@/lib/ai/features";
import { aiHandler } from "@/lib/ai/route";

export const dynamic = "force-dynamic";

/** POST { question, locale } -> { mapping:{query_id,from,to}, result:{status,rows,value}, meta } */
export async function POST(req: Request) {
  return aiHandler(req, askSchema, ({ db, input }) => askAnalytics(db, input));
}
