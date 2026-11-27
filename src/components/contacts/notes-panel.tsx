"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Pencil, StickyNote, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { addNote, deleteNote, updateNote } from "@/app/[locale]/(app)/contacts/detail-actions";
import { ConfirmDialog } from "./confirm-dialog";

export type NoteRow = {
  id: string;
  body: string;
  created_at: string;
  author: string | null;
  /** author or head/admin (RLS enforces the same rule) */
  canManage: boolean;
};

/** Notes tab: add a note, edit / delete existing ones. */
export function NotesPanel({ contactId, notes }: { contactId: string; notes: NoteRow[] }) {
  const t = useTranslations("contacts.notesTab");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const format = useFormatter();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function run(action: () => Promise<{ ok: boolean; error?: string }>, message: string, onOk: () => void) {
    startTransition(async () => {
      const res = await action();
      if (res.ok) {
        toast.success(message);
        onOk();
      } else {
        toast.error(te(res.error ?? "unknown"));
      }
    });
  }

  return (
    <div className="grid gap-4">
      <form
        className="grid gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => addNote(contactId, draft), tc("created"), () => setDraft(""));
        }}
      >
        <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("placeholder")} rows={3} />
        <Button type="submit" className="w-fit" disabled={pending || !draft.trim()}>
          {t("add")}
        </Button>
      </form>

      {notes.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-10 text-muted-foreground">
          <StickyNote className="size-6" />
          <p className="text-sm">{t("empty")}</p>
        </div>
      )}

      <ul className="grid gap-3">
        {notes.map((n) => (
          <li key={n.id} className="rounded-lg border p-3">
            <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {n.author ?? "—"} · {format.dateTime(new Date(n.created_at), { dateStyle: "medium", timeStyle: "short" })}
              </span>
              {n.canManage && editingId !== n.id && (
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
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-xs" aria-label={tc("delete")} onClick={() => setDeletingId(n.id)}>
                    <Trash2 />
                  </Button>
                </span>
              )}
            </div>
            {editingId === n.id ? (
              <div className="grid gap-2">
                <Textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={3} />
                <div className="flex gap-2">
                  <Button size="sm" disabled={pending || !editText.trim()} onClick={() => run(() => updateNote(n.id, editText), tc("saved"), () => setEditingId(null))}>
                    {tc("save")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                    {tc("cancel")}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-sm whitespace-pre-wrap">{n.body}</p>
            )}
          </li>
        ))}
      </ul>

      <ConfirmDialog
        open={deletingId !== null}
        onOpenChange={(open) => !open && setDeletingId(null)}
        pending={pending}
        onConfirm={() => {
          const id = deletingId;
          if (id) run(() => deleteNote(id), tc("deleted"), () => setDeletingId(null));
        }}
      />
    </div>
  );
}
