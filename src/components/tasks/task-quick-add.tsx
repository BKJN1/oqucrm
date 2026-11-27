"use client";

import { useState, useTransition } from "react";
import { PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { createTask } from "@/app/[locale]/(app)/tasks/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * One-line "add a task" form. Drop it on any page: <TaskQuickAdd dealId={...} /> or <TaskQuickAdd contactId={...} />.
 * The task is assigned to the current user (the server enforces that managers can only assign to themselves).
 */
export function TaskQuickAdd({ dealId, contactId }: { dealId?: string; contactId?: string }) {
  const t = useTranslations("tasks");
  const te = useTranslations("errors");
  const [title, setTitle] = useState("");
  const [due, setDue] = useState(""); // yyyy-mm-dd
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    start(async () => {
      const res = await createTask({
        title: title.trim(),
        // a date-only value means "by the end of that day" in the user's zone
        due_at: due ? new Date(`${due}T18:00:00`).toISOString() : null,
        priority: "medium",
        deal_id: dealId ?? null,
        contact_id: contactId ?? null,
      });
      if (!res.ok) {
        toast.error(te(res.error));
        return;
      }
      toast.success(t("created"));
      setTitle("");
      setDue("");
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <Input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={t("quickAddPlaceholder")}
        aria-label={t("taskTitle")}
        className="min-w-48 flex-1"
      />
      <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label={t("dueAt")} className="w-40" />
      <Button type="submit" disabled={pending || !title.trim()}>
        <PlusIcon />
        {t("add")}
      </Button>
    </form>
  );
}
