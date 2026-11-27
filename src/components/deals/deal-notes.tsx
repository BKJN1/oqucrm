"use client";

import { useState, useTransition } from "react";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { addDealNote, deleteDealNote, updateDealNote } from "@/app/[locale]/(app)/deals/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export type NoteRow = {
  id: string;
  body: string;
  created_at: string;
  author_id: string | null;
  author: { full_name: string } | null;
};

/** Notes attached to a deal: add, edit, delete. Authors (and head/admin) can edit — RLS enforces it. */
export function DealNotes({ dealId, notes, userId, canModerate }: { dealId: string; notes: NoteRow[]; userId: string; canModerate: boolean }) {
  const t = useTranslations("deals");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const format = useFormatter();
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, okMessage: string, after?: () => void) {
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        toast.error(te(res.error ?? "unknown"));
        return;
      }
      toast.success(okMessage);
      after?.();
    });
  }

  return (
    <div className="grid gap-4">
      <form
        className="grid gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) run(() => addDealNote(dealId, draft), t("noteAdded"), () => setDraft(""));
        }}
      >
        <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("notePlaceholder")} />
        <div>
          <Button type="submit" size="sm" disabled={pending || !draft.trim()}>
            {t("addNote")}
          </Button>
        </div>
      </form>

      {notes.length === 0 && <p className="text-sm text-muted-foreground">{t("noNotes")}</p>}
      <ul className="grid gap-3">
        {notes.map((n) => {
          const canEdit = canModerate || n.author_id === userId;
          return (
            <li key={n.id} className="rounded-lg border p-3 text-sm">
              <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {n.author?.full_name ?? "—"} · {format.dateTime(new Date(n.created_at), { dateStyle: "medium", timeStyle: "short" })}
                </span>
                {canEdit && editingId !== n.id && (
                  <span className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={tc("edit")}
                      onClick={() => {
                        setEditingId(n.id);
                        setEditText(n.body);
                      }}
                    >
                      <PencilIcon />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={tc("delete")}
                      disabled={pending}
                      onClick={() => run(() => deleteDealNote(n.id), tc("deleted"))}
                    >
                      <Trash2Icon />
                    </Button>
                  </span>
                )}
              </div>
              {editingId === n.id ? (
                <div className="grid gap-2">
                  <Textarea value={editText} onChange={(e) => setEditText(e.target.value)} />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={pending || !editText.trim()}
                      onClick={() => run(() => updateDealNote(n.id, editText), tc("saved"), () => setEditingId(null))}
                    >
                      {tc("save")}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                      {tc("cancel")}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="whitespace-pre-wrap">{n.body}</p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
