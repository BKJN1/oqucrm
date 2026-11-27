"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Tab strip; the content of every tab is rendered on the server and passed in as props. */
export function ContactDetailTabs({
  timeline,
  deals,
  tasks,
  notes,
  groups,
  payments,
  counts,
}: {
  timeline: ReactNode;
  deals: ReactNode;
  tasks: ReactNode;
  notes: ReactNode;
  groups: ReactNode;
  payments: ReactNode;
  counts: { deals: number; tasks: number; notes: number; groups: number; payments: number };
}) {
  const t = useTranslations("contacts.tabs");
  const label = (name: string, count?: number) => (count ? `${t(name)} (${count})` : t(name));

  return (
    <Tabs defaultValue="timeline">
      <div className="overflow-x-auto">
        <TabsList>
          <TabsTrigger value="timeline">{t("timeline")}</TabsTrigger>
          <TabsTrigger value="deals">{label("deals", counts.deals)}</TabsTrigger>
          <TabsTrigger value="tasks">{label("tasks", counts.tasks)}</TabsTrigger>
          <TabsTrigger value="notes">{label("notes", counts.notes)}</TabsTrigger>
          <TabsTrigger value="groups">{label("groups", counts.groups)}</TabsTrigger>
          <TabsTrigger value="payments">{label("payments", counts.payments)}</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="timeline" className="pt-2">{timeline}</TabsContent>
      <TabsContent value="deals" className="pt-2">{deals}</TabsContent>
      <TabsContent value="tasks" className="pt-2">{tasks}</TabsContent>
      <TabsContent value="notes" className="pt-2">{notes}</TabsContent>
      <TabsContent value="groups" className="pt-2">{groups}</TabsContent>
      <TabsContent value="payments" className="pt-2">{payments}</TabsContent>
    </Tabs>
  );
}
