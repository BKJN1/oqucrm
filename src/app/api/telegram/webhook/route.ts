import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { handleUpdate } from "@/lib/telegram/handle-update";
import type { TgUpdate } from "@/lib/telegram/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Constant-time string comparison (hash both sides so lengths do not leak either). */
const safeEqual = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

const updateSchema =z.object({ update_id: z.number().int() }).loose();

/**
 * Telegram webhook. Rules (docs/RESEARCH.md, section 4):
 *  - 401 when the secret header is wrong,
 *  - 200 for payloads we cannot use (otherwise Telegram retries them for 24h),
 *  - 500 only for real internal failures, so Telegram retries them.
 */
export async function POST(req: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || !safeEqual(req.headers.get("x-telegram-bot-api-secret-token") ?? "", secret)) {
    return new NextResponse("unauthorized", { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    console.warn("[telegram] invalid JSON body");
    return NextResponse.json({ ok: true });
  }
  if (!updateSchema.safeParse(body).success) {
    console.warn("[telegram] payload without update_id");
    return NextResponse.json({ ok: true });
  }

  try {
    const result = await handleUpdate(body as TgUpdate);
    return NextResponse.json({ ok: true, result: result.status });
  } catch (e) {
    console.error("[telegram] handler failed", e);
    return new NextResponse("error", { status: 500 });
  }
}
