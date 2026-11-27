import { notFound } from "next/navigation";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { isHeadOrAdmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AiContactSummary } from "@/components/ai";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ContactDetailHeader } from "@/components/contacts/detail-header";
import { ContactInfoCard } from "@/components/contacts/info-card";
import { ContactTags } from "@/components/contacts/contact-tags";
import { ContactDetailTabs } from "@/components/contacts/detail-tabs";
import { NotesPanel, type NoteRow } from "@/components/contacts/notes-panel";
import { TasksPanel, type TaskRow } from "@/components/contacts/tasks-panel";
import {
  DealsList,
  GroupsList,
  PaymentsList,
  TimelineList,
  type DealRow,
  type GroupRow,
  type PaymentRow,
  type TimelineItem,
} from "@/components/contacts/detail-lists";
import type { ContactRow, OwnerRow, TagRow } from "@/components/contacts/constants";

const CONTACT_SELECT =
  "id, full_name, phone, email, source, status, telegram_username, birth_date, notes, owner_id, created_at, " +
  "owner:profiles(full_name), contact_tags(tag:tags(id, name, color))";

export default async function ContactDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const isHead = isHeadOrAdmin(user);
  const t = await getTranslations("contacts");

  const supabase = await createClient();
  // an invalid uuid or a contact hidden by RLS both end in 404
  const { data: raw } = await supabase.from("contacts").select(CONTACT_SELECT).eq("id", id).maybeSingle();
  if (!raw) notFound();
  const { contact_tags, ...base } = raw as unknown as Omit<ContactRow, "tags"> & { contact_tags: { tag: TagRow | null }[] };
  const contact: ContactRow = { ...base, tags: contact_tags.map((c) => c.tag).filter((x): x is TagRow => x !== null) };

  const [dealsRes, tasksRes, notesRes, groupsRes, paymentsRes, convRes, tagsRes, ownersRes] = await Promise.all([
    supabase
      .from("deals")
      .select("id, title, amount_kzt, stage:pipeline_stages(code, name)")
      .eq("contact_id", id)
      .order("created_at", { ascending: false }),
    supabase.from("tasks").select("id, title, due_at, priority, done, created_at").eq("contact_id", id).order("done").order("due_at", { nullsFirst: false }),
    supabase.from("notes").select("id, body, created_at, author_id, author:profiles(full_name)").eq("contact_id", id).order("created_at", { ascending: false }),
    supabase
      .from("group_members")
      .select("lessons_left, group:groups(id, name, teacher_name, schedule, course:courses(name))")
      .eq("contact_id", id),
    supabase.from("payments").select("id, amount_kzt, method, lessons_added, paid_at, group:groups(name)").eq("contact_id", id).order("paid_at", { ascending: false }),
    supabase.from("conversations").select("id").eq("contact_id", id).order("last_message_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("tags").select("id, name, color").order("name"),
    isHead ? supabase.from("profiles").select("id, full_name").eq("is_active", true).order("full_name") : Promise.resolve({ data: [] }),
  ]);

  const deals = (dealsRes.data ?? []) as unknown as DealRow[];
  const tasks = (tasksRes.data ?? []) as unknown as (TaskRow & { created_at: string })[];
  const rawNotes = (notesRes.data ?? []) as unknown as { id: string; body: string; created_at: string; author_id: string | null; author: { full_name: string } | null }[];
  const groups = (groupsRes.data ?? []) as unknown as GroupRow[];
  const payments = (paymentsRes.data ?? []) as unknown as PaymentRow[];
  const conversationId = (convRes.data as { id: string } | null)?.id ?? null;
  const allTags = (tagsRes.data ?? []) as TagRow[];
  const owners = (ownersRes.data ?? []) as OwnerRow[];

  const notes: NoteRow[] = rawNotes.map((n) => ({
    id: n.id,
    body: n.body,
    created_at: n.created_at,
    author: n.author?.full_name ?? null,
    canManage: isHead || n.author_id === user.id,
  }));

  // last messages of the conversation (RLS limits them to conversations the user can see)
  let messages: { id: string; direction: "in" | "out"; body: string; created_at: string }[] = [];
  if (conversationId) {
    const { data } = await supabase
      .from("messages")
      .select("id, direction, body, created_at")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: false })
      .limit(5);
    messages = (data ?? []) as typeof messages;
  }

  // Timeline: notes + messages + tasks + payments merged, newest first
  const tc = await getTranslations("common");
  const format = await getFormatter();
  const timeline: TimelineItem[] = [
    ...notes.map((n): TimelineItem => ({ key: `n${n.id}`, kind: "note", at: n.created_at, text: n.body })),
    ...messages.map((m): TimelineItem => ({ key: `m${m.id}`, kind: "message", at: m.created_at, text: m.body.slice(0, 200), direction: m.direction })),
    ...tasks.map((x): TimelineItem => ({ key: `t${x.id}`, kind: "task", at: x.created_at, text: x.title, done: x.done })),
    ...payments.map((p): TimelineItem => ({ key: `p${p.id}`, kind: "payment", at: p.paid_at, text: tc("currency", { amount: format.number(p.amount_kzt) }) })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  return (
    <>
      <ContactDetailHeader contact={contact} owners={owners} isHead={isHead} conversationId={conversationId} />
      <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
        <div className="grid content-start gap-6">
          <ContactInfoCard contact={contact} />
          <Card>
            <CardHeader>
              <CardTitle>{t("tags")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ContactTags contactId={contact.id} current={contact.tags} allTags={allTags} canCreate={isHead} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t("aiSummary")}</CardTitle>
            </CardHeader>
            <CardContent>
              <AiContactSummary contactId={contact.id} />
            </CardContent>
          </Card>
        </div>
        <ContactDetailTabs
          timeline={<TimelineList items={timeline} />}
          deals={<DealsList deals={deals} />}
          tasks={<TasksPanel contactId={contact.id} tasks={tasks} />}
          notes={<NotesPanel contactId={contact.id} notes={notes} />}
          groups={<GroupsList groups={groups} />}
          payments={<PaymentsList payments={payments} />}
          counts={{ deals: deals.length, tasks: tasks.filter((x) => !x.done).length, notes: notes.length, groups: groups.length, payments: payments.length }}
        />
      </div>
    </>
  );
}
