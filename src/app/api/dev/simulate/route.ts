import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isHeadOrAdmin } from "@/lib/auth";
import { simulateEnabled, simulateIncoming } from "@/lib/telegram/simulate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  name: z.string().trim().min(1).max(100),
  language: z.enum(["en", "ru", "kk"]).default("ru"),
  text: z.string().trim().min(1).max(4000),
});

/** Demo plan B: pretend a client wrote to the Telegram bot. Admin/head only; off in production unless ALLOW_SIMULATE=1. */
export async function POST(req: Request) {
  if (!simulateEnabled()) return NextResponse.json({ error: "disabled" }, { status: 404 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!isHeadOrAdmin(user)) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "validation" }, { status: 400 });

  try {
    const result = await simulateIncoming({ orgId: user.orgId, ...parsed.data });
    return NextResponse.json({ ok: true, result });
  } catch (e) {
    console.error("[simulate]", e);
    return NextResponse.json({ error: "unknown" }, { status: 500 });
  }
}
