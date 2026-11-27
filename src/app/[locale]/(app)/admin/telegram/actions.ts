"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action";
import { deleteWebhook, setWebhook } from "@/lib/telegram/api";

const refresh = () => revalidatePath("/[locale]/admin/telegram", "page");

const baseUrlSchema = z.object({
  baseUrl: z
    .url({ protocol: /^https$/ })
    .transform((u) => u.replace(/\/+$/, "")),
});

/** Registers https://<base>/api/telegram/webhook with our secret token. Admin only. */
export async function registerWebhook(input: { baseUrl: string }): Promise<ActionResult<{ url: string; telegramError?: string }>> {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const { baseUrl } = baseUrlSchema.parse(input);
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (!secret) return { url: "", telegramError: "TELEGRAM_WEBHOOK_SECRET is not set" };

    const url = `${baseUrl}/api/telegram/webhook`;
    const res = await setWebhook(url, secret);
    refresh();
    return res.ok ? { url } : { url, telegramError: res.description };
  });
}

export async function removeWebhook(): Promise<ActionResult<{ telegramError?: string }>> {
  return runAction(async () => {
    await requireRole(["admin"], { mode: "throw" });
    const res = await deleteWebhook(true);
    refresh();
    return res.ok ? {} : { telegramError: res.description };
  });
}
