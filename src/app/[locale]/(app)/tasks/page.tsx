import { getTranslations, setRequestLocale } from "next-intl/server";
import { isHeadOrAdmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/shell/page-header";
import { TasksView } from "@/components/tasks/tasks-view";
import { TASK_SELECT, type TaskRow } from "@/components/tasks/types";
import type { Option } from "@/components/deals/types";
import { serverNow } from "../deals/form-options";

export default async function TasksPage({ params }: PageProps<"/[locale]/tasks">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const t = await getTranslations("tasks");
  const supabase = await createClient();
  const headOrAdmin = isHeadOrAdmin(user);

  const [tasksRes, dealsRes, contactsRes, profilesRes] = await Promise.all([
    supabase.from("tasks").select(TASK_SELECT).order("due_at", { ascending: true, nullsFirst: false }).limit(1000),
    supabase.from("deals").select("id, title").order("created_at", { ascending: false }).limit(500),
    supabase.from("contacts").select("id, full_name").order("full_name").limit(1000),
    headOrAdmin
      ? supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name")
      : Promise.resolve({ data: null }),
  ]);

  const deals: Option[] = (dealsRes.data ?? []).map((d) => ({ value: d.id as string, label: d.title as string }));
  const contacts: Option[] = (contactsRes.data ?? []).map((c) => ({ value: c.id as string, label: c.full_name as string }));
  const assignees: Option[] | null = profilesRes.data
    ? profilesRes.data.map((p) => ({ value: p.id as string, label: p.full_name as string }))
    : null;

  return (
    <>
      <PageHeader title={t("title")} description={t("subtitle")} />
      <TasksView
        tasks={(tasksRes.data ?? []) as unknown as TaskRow[]}
        userId={user.id}
        canSeeAll={headOrAdmin}
        assignees={assignees}
        deals={deals}
        contacts={contacts}
        nowMs={serverNow()}
      />
    </>
  );
}
