"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { createCourse, updateCourse } from "@/app/[locale]/(app)/courses/actions";

export type CourseRow = {
  id: string;
  name: string;
  level: string | null;
  description: string | null;
  price_kzt: number;
  lessons_per_month: number;
  is_active: boolean;
};

/** Create (no `course`) or edit (with `course`) dialog. `trigger` is the button that opens it. */
export function CourseDialog({ course, trigger }: { course?: CourseRow; trigger: React.ReactElement }) {
  const t = useTranslations("courses");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  const [name, setName] = useState(course?.name ?? "");
  const [level, setLevel] = useState(course?.level ?? "");
  const [description, setDescription] = useState(course?.description ?? "");
  const [price, setPrice] = useState(String(course?.price_kzt ?? 0));
  const [lessons, setLessons] = useState(String(course?.lessons_per_month ?? 8));
  const [active, setActive] = useState(course?.is_active ?? true);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const input = {
        name,
        level,
        description,
        price_kzt: Number(price),
        lessons_per_month: Number(lessons),
        is_active: active,
      };
      const res = course ? await updateCourse(course.id, input) : await createCourse(input);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {});
        toast.error(te(res.error));
        return;
      }
      toast.success(course ? t("updated") : t("created"));
      setErrors({});
      setOpen(false);
      if (!course) {
        setName("");
        setLevel("");
        setDescription("");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{course ? t("edit") : t("new")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="course-name">{t("name")}</Label>
            <Input id="course-name" value={name} onChange={(e) => setName(e.target.value)} required aria-invalid={!!errors.name} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="course-level">{t("level")}</Label>
            <Input id="course-level" value={level} onChange={(e) => setLevel(e.target.value)} placeholder={t("levelPlaceholder")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="course-price">{t("price")}</Label>
              <Input id="course-price" type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} required />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="course-lessons">{t("lessonsPerMonth")}</Label>
              <Input id="course-lessons" type="number" min={0} value={lessons} onChange={(e) => setLessons(e.target.value)} required />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="course-desc">{t("descriptionField")}</Label>
            <Textarea id="course-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
          </div>
          <div className="flex items-center gap-2">
            <Switch id="course-active" checked={active} onCheckedChange={setActive} />
            <Label htmlFor="course-active">{t("active")}</Label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {tc("cancel")}
            </Button>
            <Button type="submit" disabled={pending}>
              {tc("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
