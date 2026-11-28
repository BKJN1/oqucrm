"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { must, runAction } from "@/lib/action";
import { createClient } from "@/lib/supabase/server";

const idSchema = z.uuid();

function refresh() {
  revalidatePath("/[locale]/notifications", "page");
}

export async function markNotificationRead(id: string) {
  const user = await requireUser();
  return runAction(async () => {
    const nid = idSchema.parse(id);
    const supabase = await createClient();
    must(await supabase.from("notifications").update({ is_read: true }).eq("id", nid).eq("user_id", user.id).select("id"));
    refresh();
  });
}

export async function markAllNotificationsRead() {
  const user = await requireUser();
  return runAction(async () => {
    const supabase = await createClient();
    must(await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false).select("id"));
    refresh();
  });
}

export async function deleteNotification(id: string) {
  const user = await requireUser();
  return runAction(async () => {
    const nid = idSchema.parse(id);
    const supabase = await createClient();
    must(await supabase.from("notifications").delete().eq("id", nid).eq("user_id", user.id).select("id"));
    refresh();
  });
}

export async function clearReadNotifications() {
  const user = await requireUser();
  return runAction(async () => {
    const supabase = await createClient();
    must(await supabase.from("notifications").delete().eq("user_id", user.id).eq("is_read", true).select("id"));
    refresh();
  });
}
