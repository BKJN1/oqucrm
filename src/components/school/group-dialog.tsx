"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { createGroup, updateGroup } from "@/app/[locale]/(app)/groups/actions";
import { SimpleSelect } from "./simple-select";

export type GroupRow = {
  id: string;
  course_id: string;
  name: string;
  teacher_name: string | null;
  schedule: string | null;
  capacity: number;
  start_date: string | null;
  is_active: boolean;
};

/** Create (no `group`) or edit (with `group`) dialog. Head / admin only (the page decides who sees it). */
export function GroupDialog({
  group,
  courses,
  trigger,
}: {
  group?: GroupRow;
  courses: { id: string; name: string }[];
  trigger: React.ReactElement;
}) {
  const t = useTranslations("groups");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  const [courseId, setCourseId] = useState(group?.course_id ?? "");
  const [name, setName] = useState(group?.name ?? "");
  const [teacher, setTeacher] = useState(group?.teacher_name ?? "");
  const [schedule, setSchedule] = useState(group?.schedule ?? "");
  const [capacity, setCapacity] = useState(String(group?.capacity ?? 12));
  const [startDate, setStartDate] = useState(group?.start_date ?? "");
  const [active, setActive] = useState(group?.is_active ?? true);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const input = {
        course_id: courseId,
        name,
        teacher_name: teacher,
        schedule,
        capacity: Number(capacity),
        start_date: startDate,
        is_active: active,
      };
      const res = group ? await updateGroup(group.id, input) : await createGroup(input);
      if (!res.ok) return void toast.error(te(res.error));
      toast.success(group ? t("updated") : t("created"));
      setOpen(false);
      if (!group) {
        setName("");
        setTeacher("");
        setSchedule("");
        setStartDate("");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{group ? t("edit") : t("new")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label>{t("course")}</Label>
            <SimpleSelect
              value={courseId}
              onValueChange={setCourseId}
              placeholder={t("selectCourse")}
              options={courses.map((c) => ({ value: c.id, label: c.name }))}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="group-name">{t("name")}</Label>
            <Input id="group-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="group-teacher">{t("teacher")}</Label>
              <Input id="group-teacher" value={teacher} onChange={(e) => setTeacher(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="group-capacity">{t("capacity")}</Label>
              <Input id="group-capacity" type="number" min={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} required />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="group-schedule">{t("schedule")}</Label>
            <Input id="group-schedule" value={schedule} onChange={(e) => setSchedule(e.target.value)} placeholder={t("schedulePlaceholder")} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="group-start">{t("startDate")}</Label>
            <Input id="group-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="flex items-center gap-2">
            <Switch id="group-active" checked={active} onCheckedChange={setActive} />
            <Label htmlFor="group-active">{t("active")}</Label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {tc("cancel")}
            </Button>
            <Button type="submit" disabled={pending || !courseId}>
              {tc("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
