"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createTag, deleteTag, updateTag } from "@/app/[locale]/(app)/admin/tags/actions";
import { ColorPicker } from "./color-picker";
import { badgeClass } from "./colors";
import { ConfirmDialog } from "./confirm-dialog";
import { useAdminAction } from "./use-admin-action";

export type TagRow = { id: string; name: string; color: string };

export function TagsManager({ tags }: { tags: TagRow[] }) {
  const t = useTranslations("admin.tags");
  const tc = useTranslations("common");
  const { run, pending } = useAdminAction();
  const [editing, setEditing] = useState<TagRow | "new" | null>(null);
  const [deleting, setDeleting] = useState<TagRow | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing("new")}>
          <PlusIcon /> {t("add")}
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {tags.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="divide-y">
              {tags.map((tag) => (
                <li key={tag.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <Badge className={badgeClass(tag.color)}>{tag.name}</Badge>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon-sm" title={tc("edit")} onClick={() => setEditing(tag)}>
                      <PencilIcon />
                    </Button>
                    <Button variant="ghost" size="icon-sm" title={tc("delete")} onClick={() => setDeleting(tag)}>
                      <Trash2Icon className="text-destructive" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {editing && (
        <TagDialog key={editing === "new" ? "new" : editing.id} tag={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("deleteTitle", { name: deleting?.name ?? "" })}
        description={t("deleteText")}
        pending={pending}
        onConfirm={() => deleting && run(() => deleteTag(deleting.id), tc("deleted"), () => setDeleting(null))}
      />
    </div>
  );
}

function TagDialog({ tag, onClose }: { tag: TagRow | null; onClose: () => void }) {
  const t = useTranslations("admin.tags");
  const tc = useTranslations("common");
  const { run, pending } = useAdminAction();
  const [name, setName] = useState(tag?.name ?? "");
  const [color, setColor] = useState(tag?.color ?? "blue");

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tag ? t("editTitle") : t("createTitle")}</DialogTitle>
        </DialogHeader>
        <form
          id="tag-form"
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => (tag ? updateTag(tag.id, { name, color }) : createTag({ name, color })), tc("saved"), onClose);
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="tag-name">{tc("name")}</Label>
            <Input id="tag-name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label>{t("color")}</Label>
            <ColorPicker value={color} onChange={setColor} />
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            {t("preview")}: <Badge className={badgeClass(color)}>{name || "…"}</Badge>
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{tc("cancel")}</Button>
          <Button type="submit" form="tag-form" disabled={pending}>{tc("save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
