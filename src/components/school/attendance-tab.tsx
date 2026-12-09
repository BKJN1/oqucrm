"use client";

import { useMemo, useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { CheckIcon, CheckCheckIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { saveAttendance } from "@/app/[locale]/(app)/groups/actions";
import { cn } from "@/lib/utils";

export type AttendanceRow = { contact_id: string; lesson_date: string; present: boolean };

export function AttendanceTab({
  groupId,
  members,
  rows,
  today,
  canEdit,
}: {
  groupId: string;
  members: { contact_id: string; full_name: string }[];
  /** Recent attendance rows of this group (newest first). */
  rows: AttendanceRow[];
  today: string;
  /** Head/admin only: attendance changes the lessons balance. Others see the history. */
  canEdit: boolean;
}) {
  const t = useTranslations("groups");
  const te = useTranslations("errors");
  const format = useFormatter();
  const [pending, start] = useTransition();
  const [date, setDate] = useState(today);
  // Unsaved edits per date: { [date]: { [contactId]: present } }
  const [edits, setEdits] = useState<Record<string, Record<string, boolean>>>({});

  // Saved marks for the selected date + unsaved edits on top.
  const marks = useMemo(() => {
    const saved: Record<string, boolean> = {};
    for (const r of rows) if (r.lesson_date === date) saved[r.contact_id] = r.present;
    return { ...saved, ...edits[date] };
  }, [rows, edits, date]);

  function mark(contactId: string, present: boolean) {
    setEdits((prev) => ({ ...prev, [date]: { ...prev[date], [contactId]: present } }));
  }

  function markAllPresent() {
    setEdits((prev) => ({ ...prev, [date]: Object.fromEntries(members.map((m) => [m.contact_id, true])) }));
  }

  function save() {
    const payload = members.filter((m) => marks[m.contact_id] !== undefined).map((m) => ({ contactId: m.contact_id, present: marks[m.contact_id] }));
    if (payload.length === 0) return;
    start(async () => {
      const res = await saveAttendance({ groupId, lessonDate: date, marks: payload });
      if (!res.ok) return void toast.error(te(res.error));
      toast.success(t("attendanceSaved"));
      setEdits((prev) => {
        const next = { ...prev };
        delete next[date];
        return next;
      });
    });
  }

  // History grid: the last 8 distinct lesson dates.
  const historyDates = useMemo(() => [...new Set(rows.map((r) => r.lesson_date))].slice(0, 8), [rows]);
  const lookup = useMemo(() => new Map(rows.map((r) => [`${r.contact_id}|${r.lesson_date}`, r.present])), [rows]);

  if (members.length === 0) {
    return <p className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">{t("noMembersForAttendance")}</p>;
  }

  return (
    <div className="grid gap-4">
      {canEdit && <Card>
        <CardHeader>
          <CardTitle>{t("tabs.attendance")}</CardTitle>
          <CardDescription>{t("attendanceHint")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="grid gap-1.5">
              <Label htmlFor="lesson-date">{t("attendanceDate")}</Label>
              <Input id="lesson-date" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-44" />
            </div>
            <Button variant="outline" onClick={markAllPresent}>
              <CheckCheckIcon /> {t("markAllPresent")}
            </Button>
            <Button onClick={save} disabled={pending || Object.keys(marks).length === 0}>
              {t("saveAttendance")}
            </Button>
          </div>

          <ul className="grid gap-2">
            {members.map((m) => {
              const state = marks[m.contact_id];
              return (
                <li key={m.contact_id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
                  <span className="truncate text-sm font-medium">{m.full_name}</span>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      size="sm"
                      variant={state === true ? "default" : "outline"}
                      className={cn(state === true && "bg-emerald-600 text-white hover:bg-emerald-600/90")}
                      onClick={() => mark(m.contact_id, true)}
                      aria-pressed={state === true}
                    >
                      <CheckIcon /> {t("present")}
                    </Button>
                    <Button
                      size="sm"
                      variant={state === false ? "destructive" : "outline"}
                      onClick={() => mark(m.contact_id, false)}
                      aria-pressed={state === false}
                    >
                      <XIcon /> {t("absent")}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>}

      <Card>
        <CardHeader>
          <CardTitle>{t("history")}</CardTitle>
          <CardDescription>{t("historyHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          {historyDates.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">{t("historyEmpty")}</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("student")}</TableHead>
                    {historyDates.map((d) => (
                      <TableHead key={d} className="text-center">
                        {format.dateTime(new Date(`${d}T12:00:00+05:00`), { day: "2-digit", month: "2-digit" })}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {members.map((m) => (
                    <TableRow key={m.contact_id}>
                      <TableCell className="font-medium">{m.full_name}</TableCell>
                      {historyDates.map((d) => {
                        const v = lookup.get(`${m.contact_id}|${d}`);
                        return (
                          <TableCell key={d} className="text-center">
                            {v === undefined ? (
                              <span className="text-muted-foreground">·</span>
                            ) : v ? (
                              <CheckIcon className="mx-auto size-4 text-emerald-600" aria-label={t("present")} />
                            ) : (
                              <XIcon className="mx-auto size-4 text-red-600" aria-label={t("absent")} />
                            )}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
