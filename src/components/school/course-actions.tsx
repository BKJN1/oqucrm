"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { ArchiveIcon, ArchiveRestoreIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { deleteCourse, toggleCourseActive } from "@/app/[locale]/(app)/courses/actions";
import { ConfirmDialog } from "./confirm-dialog";
import { CourseDialog, type CourseRow } from "./course-dialog";

/** Edit / archive-toggle / delete buttons for one course (admin only; the page hides them for others). */
export function CourseActions({ course, redirectAfterDelete }: { course: CourseRow; redirectAfterDelete?: boolean }) {
  const t = useTranslations("courses");
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();

  function toggle() {
    start(async () => {
      const res = await toggleCourseActive(course.id, !course.is_active);
      if (!res.ok) return void toast.error(te(res.error));
      toast.success(course.is_active ? t("archivedToast") : t("restoredToast"));
    });
  }

  function remove() {
    start(async () => {
      const res = await deleteCourse(course.id);
      if (!res.ok) return void toast.error(te(res.error));
      toast.success(t("deleted"));
      if (redirectAfterDelete) router.push("/courses");
    });
  }

  return (
    <div className="flex items-center gap-1">
      <CourseDialog
        course={course}
        trigger={
          <Button variant="ghost" size="icon-sm" aria-label={t("edit")} title={t("edit")}>
            <PencilIcon />
          </Button>
        }
      />
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={toggle}
        disabled={pending}
        aria-label={course.is_active ? t("archive") : t("unarchive")}
        title={course.is_active ? t("archive") : t("unarchive")}
      >
        {course.is_active ? <ArchiveIcon /> : <ArchiveRestoreIcon />}
      </Button>
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="icon-sm" aria-label={t("deleteTitle")} title={t("deleteTitle")}>
            <Trash2Icon className="text-destructive" />
          </Button>
        }
        title={t("deleteTitle")}
        description={t("deleteText")}
        onConfirm={remove}
        pending={pending}
      />
    </div>
  );
}
