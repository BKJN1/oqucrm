import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { downloadFile } from "@/lib/telegram/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Streams a photo / document a client sent in Telegram. RLS decides whether the user may see the message. */
export async function GET(_req: Request, { params }: { params: Promise<{ messageId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("unauthorized", { status: 401 });
  const id = z.uuid().safeParse((await params).messageId);
  if (!id.success) return new NextResponse("not found", { status: 404 });

  const db = await createClient();
  const { data } = await db.from("messages").select("attachment").eq("id", id.data).maybeSingle();
  const att = data?.attachment as { file_id?: string; name?: string | null; mime?: string | null } | null | undefined;
  if (!att?.file_id) return new NextResponse("not found", { status: 404 });

  const file = await downloadFile(att.file_id);
  if (!file?.body) return new NextResponse("file unavailable", { status: 502 });
  const name = (att.name ?? "file").replace(/[^\w.\-]+/g, "_");
  // The client chooses the MIME type: only show safe types inline (never HTML/SVG from our origin).
  const mime = (att.mime ?? "").toLowerCase();
  const inline = /^image\/(jpeg|png|webp|gif)$/.test(mime) || mime === "application/pdf";
  return new NextResponse(file.body, {
    headers: {
      "content-type": inline ? mime : "application/octet-stream",
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`,
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
    },
  });
}
