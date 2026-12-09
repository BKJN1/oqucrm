import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { isHeadOrAdmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AttendanceTab } from "@/components/school/attendance-tab";
import { almatyDate } from "@/components/school/dates";
import { GroupActions } from "@/components/school/group-actions";
import { MembersTab, type MemberRow } from "@/components/school/members-tab";
import { loadPaymentOptions } from "@/components/school/payment-options";
import type { Risk } from "@/components/school/risk-badge";

export default async function GroupDetailPage({ params }: PageProps<"/[locale]/groups/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const user = await requireUser();
  const canManage = isHeadOrAdmin(user);

  const t = await getTranslations("groups");
  const supabase = await createClient();

  const { data: group } = await supabase
    .from("groups")
    .select("id, course_id, name, teacher_name, schedule, capacity, start_date, is_active, courses(name)")
    .eq("id", id)
    .maybeSingle();
  if (!group) notFound();

  const [{ data: memberRows }, { data: riskRows }, { data: attendance }, { data: courses }, { data: allGroups }, paymentOptions] = await Promise.all([
    supabase.from("group_members").select("contact_id, lessons_left, joined_at, contacts(full_name, phone)").eq("group_id", id),
    supabase.from("member_risk").select("contact_id, risk, absences_last3").eq("group_id", id),
    supabase
      .from("attendance")
      .select("contact_id, lesson_date, present")
      .eq("group_id", id)
      .order("lesson_date", { ascending: false })
      .limit(400),
    supabase.from("courses").select("id, name").order("name"),
    supabase.from("groups").select("id, name").neq("id", id).eq("is_active", true).order("name"),
    loadPaymentOptions(),
  ]);

  const riskByContact = new Map((riskRows ?? []).map((r) => [r.contact_id as string, r]));
  const members: MemberRow[] = (memberRows ?? [])
    .map((m) => {
      const c = m.contacts as { full_name: string; phone: string | null } | { full_name: string; phone: string | null }[] | null;
      const contact = Array.isArray(c) ? c[0] : c;
      const r = riskByContact.get(m.contact_id);
      return {
        contact_id: m.contact_id,
        full_name: contact?.full_name ?? "—",
        phone: contact?.phone ?? null,
        lessons_left: m.lessons_left,
        joined_at: m.joined_at,
        risk: (r?.risk ?? "low") as Risk,
        absences_last3: r?.absences_last3 ?? 0,
      };
    })
    .sort((a, b) => a.full_name.localeCompare(b.full_name));

  const course = group.courses as { name: string } | { name: string }[] | null;
  const courseName = Array.isArray(course) ? course[0]?.name : course?.name;

  return (
    <>
      <Button variant="ghost" size="sm" className="mb-2" nativeButton={false} render={<Link href="/groups" />}>
        <ArrowLeftIcon /> {t("backToList")}
      </Button>
      <PageHeader
        title={group.name}
        description={[courseName, group.teacher_name, group.schedule].filter(Boolean).join(" · ")}
        actions={
          <>
            <Badge variant="outline">{t("membersCount", { count: members.length, capacity: group.capacity })}</Badge>
            <Badge variant={group.is_active ? "secondary" : "outline"}>{group.is_active ? t("statusActive") : t("statusInactive")}</Badge>
            {canManage && <GroupActions group={group} courses={courses ?? []} redirectAfterDelete />}
          </>
        }
      />

      <Tabs defaultValue="members">
        <TabsList>
          <TabsTrigger value="members">{t("tabs.members")}</TabsTrigger>
          <TabsTrigger value="attendance">{t("tabs.attendance")}</TabsTrigger>
        </TabsList>
        <TabsContent value="members" className="pt-2">
          <MembersTab
            groupId={id}
            canManage={canManage}
            members={members}
            otherGroups={allGroups ?? []}
            paymentOptions={paymentOptions}
            capacity={group.capacity}
          />
        </TabsContent>
        <TabsContent value="attendance" className="pt-2">
          <AttendanceTab
            groupId={id}
            members={members.map((m) => ({ contact_id: m.contact_id, full_name: m.full_name }))}
            rows={attendance ?? []}
            today={almatyDate()}
            canEdit={canManage}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
