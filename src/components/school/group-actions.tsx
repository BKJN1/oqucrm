"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { PencilIcon, PowerIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { deleteGroup, toggleGroupActive } from "@/app/[locale]/(app)/groups/actions";
import { ConfirmDialog } from "./confirm-dialog";
import { GroupDialog, type GroupRow } from "./group-dialog";

/** Edit / activate-deactivate / delete buttons for one group (head / admin). */
export function GroupActions({
  group,
  courses,
  redirectAfterDelete,
}: {
  group: GroupRow;
  courses: { id: string; name: string }[];
  redirectAfterDelete?: boolean;
}) {
  const t = useTranslations("groups");
  const te = useTranslations("errors");
  const router = useRouter();
  const [pending, start] = useTransition();

  function toggle() {
    start(async () => {
      const res = await toggleGroupActive(group.id, !group.is_active);
      if (!res.ok) return void toast.error(te(res.error));
      toast.success(group.is_active ? t("deactivatedToast") : t("activatedToast"));
    });
  }

  function remove() {
    start(async () => {
      const res = await deleteGroup(group.id);
      if (!res.ok) return void toast.error(te(res.error));
      toast.success(t("deleted"));
      if (redirectAfterDelete) router.push("/groups");
    });
  }

  const toggleLabel = group.is_active ? t("deactivate") : t("activate");

  return (
    <div className="flex items-center gap-1">
      <GroupDialog
        group={group}
        courses={courses}
        trigger={
          <Button variant="ghost" size="icon-sm" aria-label={t("edit")} title={t("edit")}>
            <PencilIcon />
          </Button>
        }
      />
      <Button variant="ghost" size="icon-sm" onClick={toggle} disabled={pending} aria-label={toggleLabel} title={toggleLabel}>
        <PowerIcon className={group.is_active ? "text-emerald-600" : "text-muted-foreground"} />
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
