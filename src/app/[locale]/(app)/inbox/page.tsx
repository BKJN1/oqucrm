import { setRequestLocale } from "next-intl/server";
import { requireUser, isHeadOrAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { simulateEnabled } from "@/lib/telegram/simulate";
import { InboxShell } from "@/components/inbox/inbox-shell";
import type { CourseOption, StageRow } from "@/components/deals/types";
import type {
  ContactInfo,
  ConversationItem,
  DealItem,
  GroupOption,
  InvoiceItem,
  ManagerOption,
  MessageItem,
  StartableContact,
  TemplateItem,
} from "@/components/inbox/types";

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped Supabase rows are mapped to typed view models below */

const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

const CONV_COLUMNS =
  "id, contact_id, channel, assignee_id, status, last_message_at, last_message_preview, unread_count, contact:contacts(full_name)";

function toConversation(r: any): ConversationItem {
  return {
    id: r.id,
    contactId: r.contact_id,
    contactName: one<any>(r.contact)?.full_name ?? null,
    channel: r.channel,
    assigneeId: r.assignee_id,
    status: r.status,
    lastMessageAt: r.last_message_at,
    preview: r.last_message_preview,
    unread: r.unread_count,
  };
}

export default async function InboxPage({ params, searchParams }: PageProps<"/[locale]/inbox">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const sp = await searchParams;
  const rawC = Array.isArray(sp.c) ? sp.c[0] : sp.c;
  const selectedId = rawC && /^[0-9a-f-]{36}$/i.test(rawC) ? rawC : null;

  const supabase = await createClient();
  const headOrAdmin = isHeadOrAdmin(user);

  const [convRes, templatesRes, managersRes, startRes, selectedRes] = await Promise.all([
    supabase.from("conversations").select(CONV_COLUMNS).order("last_message_at", { ascending: false }).limit(200),
    supabase.from("message_templates").select("id, title, body, language").order("title"),
    headOrAdmin
      ? supabase.from("profiles").select("id, full_name").eq("is_active", true).in("role", ["manager", "head"]).order("full_name")
      : Promise.resolve({ data: [] as any[] }),
    supabase
      .from("contacts")
      .select("id, full_name, telegram_username")
      .not("telegram_chat_id", "is", null)
      .order("full_name")
      .limit(300),
    selectedId ? supabase.from("conversations").select(CONV_COLUMNS).eq("id", selectedId).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const conversations = (convRes.data ?? []).map(toConversation);
  const selectedRow = selectedRes.data ? toConversation(selectedRes.data) : null;
  if (selectedRow && !conversations.some((c) => c.id === selectedRow.id)) conversations.push(selectedRow);

  // Contacts that have a Telegram chat but no conversation yet (candidates for "New conversation").
  const withConv = new Set(conversations.map((c) => c.contactId));
  const startable: StartableContact[] = (startRes.data ?? [])
    .filter((c: any) => !withConv.has(c.id))
    .map((c: any) => ({ id: c.id, fullName: c.full_name, telegramUsername: c.telegram_username }));

  let messages: MessageItem[] = [];
  let contact: ContactInfo | null = null;
  let deals: DealItem[] = [];
  let invoices: InvoiceItem[] = [];
  let groups: GroupOption[] = [];
  let stages: StageRow[] = [];
  let courses: CourseOption[] = [];
  if (selectedRow) {
    const [msgRes, contactRes, dealsRes, invoicesRes, groupsRes, stagesRes, coursesRes] = await Promise.all([
      supabase
        .from("messages")
        .select("id, direction, body, sender_id, status, error, created_at, is_auto, attachment")
        .eq("conversation_id", selectedRow.id)
        .order("created_at", { ascending: false })
        .limit(300),
      supabase
        .from("contacts")
        .select("id, full_name, phone, source, telegram_username, language_code, owner:profiles(full_name)")
        .eq("id", selectedRow.contactId)
        .maybeSingle(),
      supabase
        .from("deals")
        .select("id, title, amount_kzt, stage:pipeline_stages(code, name)")
        .eq("contact_id", selectedRow.contactId)
        .order("created_at", { ascending: false }),
      supabase
        .from("invoices")
        .select("id, number, description, amount_kzt, lessons, status, method, deal_id, created_at, paid_at")
        .eq("contact_id", selectedRow.contactId)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase.from("groups").select("id, name, course:courses(name, price_kzt)").eq("is_active", true).order("name"),
      supabase.from("pipeline_stages").select("id, code, name, position, color, is_won, is_lost").order("position"),
      supabase.from("courses").select("id, name, price_kzt").eq("is_active", true).order("name"),
    ]);
    stages = (stagesRes.data ?? []) as StageRow[];
    courses = (coursesRes.data ?? []).map((c: any): CourseOption => ({ value: c.id, label: c.name, price: c.price_kzt }));
    invoices = (invoicesRes.data ?? []).map((i: any) => ({
      id: i.id,
      number: i.number,
      description: i.description,
      amountKzt: i.amount_kzt,
      lessons: i.lessons,
      status: i.status,
      method: i.method,
      dealId: i.deal_id,
      createdAt: i.created_at,
      paidAt: i.paid_at,
    }));
    groups = (groupsRes.data ?? []).map((g: any) => ({
      id: g.id,
      name: g.name,
      courseName: one<any>(g.course)?.name ?? "",
      priceKzt: one<any>(g.course)?.price_kzt ?? 0,
    }));
    messages = (msgRes.data ?? [])
      .map((m: any) => ({
        id: m.id,
        direction: m.direction,
        body: m.body,
        senderId: m.sender_id,
        status: m.status,
        error: m.error,
        createdAt: m.created_at,
        isAuto: !!m.is_auto,
        attachment: m.attachment ? { kind: m.attachment.kind, name: m.attachment.name ?? null } : null,
      }))
      .reverse();
    const c: any = contactRes.data;
    if (c) {
      contact = {
        id: c.id,
        fullName: c.full_name,
        phone: c.phone,
        source: c.source,
        telegramUsername: c.telegram_username,
        languageCode: c.language_code,
        ownerName: one<any>(c.owner)?.full_name ?? null,
      };
    }
    deals = (dealsRes.data ?? []).map((d: any) => ({
      id: d.id,
      title: d.title,
      amountKzt: d.amount_kzt,
      stageCode: one<any>(d.stage)?.code ?? null,
      stageName: one<any>(d.stage)?.name ?? "",
    }));
  }

  return (
    <>
      <InboxShell
        viewer={{ id: user.id, role: user.role }}
        conversations={conversations}
        selectedId={selectedRow?.id ?? null}
        messages={messages}
        contact={contact}
        deals={deals}
        invoices={invoices}
        groups={groups}
        stages={stages}
        courses={courses}
        templates={(templatesRes.data ?? []) as TemplateItem[]}
        managers={(managersRes.data ?? []).map((m: any): ManagerOption => ({ id: m.id, fullName: m.full_name }))}
        startable={startable}
        canSimulate={headOrAdmin && simulateEnabled()}
      />
    </>
  );
}
